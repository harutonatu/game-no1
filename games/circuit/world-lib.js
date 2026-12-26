// 世界の描画の土台：乱数・共通の uniform・three のシェーダーの部品の差し替え（空気のかすみ・2 段の影）・材質の作り方・形をためる箱
import * as THREE from './three.js';
export const V3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// 全部の材質で共有する値（参照を渡すので 1 か所を変えれば全部に効く）
export function makeUniforms(){const u=v=>({value:v});return{uT:u(0),uWet:u(0),uLamp:u(0),uTun:u(1),uNight:u(0),tLM:u(null),uLR:u(new THREE.Vector4(-1050,-1020,1/2048,1/1200)),tNoise:u(null),
 uCam:u(V3()),uTree:u(new THREE.Vector2(80,110)),uGrassR:u(70),uSunW:u(V3(0,1,0)),uSunC:u(V3(1,1,1)),tRefl:u(null),uRes:u(new THREE.Vector2(1,1)),uReflOn:u(0),uSkyTint:u(V3(1,1,1))};}
let patched=false;
// three の部品を差し替える。車など他の材質にも同じ空気と影が効く
export function patchChunks(){if(patched)return;patched=true;const C=THREE.ShaderChunk;
 // かすみ：距離で空気の色に近づく＋太陽の方向は明るい。トーンの前（線形）で混ぜる
 const fog=`
#if defined( USE_FOG ) && defined( FOG_EXP2 )
#define FOG_DONE
{
 #ifdef STANDARD
 float fD=length(vViewPosition);
 #else
 float fD=vFogDepth;
 #endif
 float fF=1.-exp(-fogDensity*fD);vec3 fC=fogColor;
 #if defined( STANDARD ) && NUM_DIR_LIGHTS > 0
 float fM=max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction));float fM2=fM*fM;float fM8=fM2*fM2*fM2*fM2;
 fC+=directionalLights[0].color*(fM8*.022+fM8*fM8*fM8*fM8*.035);
 #endif
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fC,fF);
}
#endif
`;
 C.opaque_fragment+=fog;C.fog_fragment='#ifndef FOG_DONE\n'+C.fog_fragment.replace('fogDensity * fogDensity * vFogDepth * vFogDepth','fogDensity * vFogDepth')+'\n#endif';
 // 影：平行光 0=近い影, 1=遠い影（色は 0）。1 本だけなら端をぼかして消す
 let L=C.lights_fragment_begin;const a=L.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'),b=L.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');let D=L.slice(a,b);
 D=D.replace(/directLight\.color \*= \( directLight\.visible[^\n]*directionalShadowMap[^\n]*\n/,`
 #if UNROLLED_LOOP_INDEX == 0
 if(receiveShadow){vec2 sc=abs(vDirectionalShadowCoord[0].xy-.5);float se=smoothstep(.40,.49,max(sc.x,sc.y));sunVis=1.;
  if(se<1.)sunVis=getShadow(directionalShadowMap[0],directionalLightShadow.shadowMapSize,directionalLightShadow.shadowIntensity,directionalLightShadow.shadowBias,directionalLightShadow.shadowRadius,vDirectionalShadowCoord[0]);
  #if NUM_DIR_LIGHT_SHADOWS > 1
  if(se>0.){vec2 s2=abs(vDirectionalShadowCoord[1].xy-.5);float f1=getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowIntensity,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]);
   f1=mix(f1,1.,smoothstep(.42,.5,max(s2.x,s2.y)));sunVis=mix(sunVis,f1,se);}
  #else
  sunVis=mix(sunVis,1.,se);
  #endif
  directLight.color*=sunVis;}
 #endif
`);
 D=D.replace(/RE_Direct\( directLight[^\n]*\n/,m=>`#ifdef WORLD_MAT
 directLight.color*=wSun;
 #endif
 #if UNROLLED_LOOP_INDEX != 1 || NUM_DIR_LIGHT_SHADOWS < 2
 ${m}
 #endif
`);
 L=L.slice(0,a)+'float sunVis=1.;\n'+D+L.slice(b);
 // 街灯の点光源（decay=1.99 の印）は、車などだけを照らす。世界の材質は光の地図（tLM）で照らすので二重にしない
 L=L.replace('getPointLightInfo( pointLight, geometryPosition, directLight );','getPointLightInfo( pointLight, geometryPosition, directLight );\n#ifdef WORLD_MAT\nif(pointLight.decay>1.985&&pointLight.decay<1.995)directLight.color=vec3(0.);\n#endif\n');
 C.lights_fragment_begin=L;}
export const NOISE_GLSL=`
uniform sampler2D tNoise,tLM;uniform vec4 uLR;uniform float uT,uWet,uLamp,uNight,uTun;uniform vec3 uCam,uSunW,uSunC;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float cov(float x,float w){float a=max(fwidth(x),1e-4);return clamp((w*.5-abs(x))/a+.5,0.,1.)*min(1.,w/a);}
`;
// 世界の材質：MeshStandardMaterial に、世界座標・光の地図・足し込みの口をつけたもの
export function wmat(W,name,params,h={}){const m=new THREE.MeshStandardMaterial(params);m.name=name;m.envMap=W.env;W.mats.push(m);
 m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,W.U,h.uniforms||{});
  sh.vertexShader='#define WORLD_MAT\nvarying vec3 vW;uniform float uT;uniform vec3 uCam;\n'+(h.vp||'')+'\n'+sh.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n'+(h.vn||''))
   .replace('#include <begin_vertex>','#include <begin_vertex>\n'+(h.v||'')+`
{vec4 wP=vec4(transformed,1.);
#ifdef USE_INSTANCING
wP=instanceMatrix*wP;
#endif
vW=(modelMatrix*wP).xyz;}`);
  sh.fragmentShader='#define WORLD_MAT\nvarying vec3 vW;\n'+sh.fragmentShader.replace('#include <common>','#include <common>\n'+NOISE_GLSL+(h.p||'')+'\n')
   .replace('#include <map_fragment>',`#include <map_fragment>
float wao=1.,wlm=1.,wSun=1.;vec3 wIrr=vec3(0.);vec4 LM=texture2D(tLM,(vW.xz-uLR.xy)*uLR.zw);float wDist=length(vW-uCam);
`+(h.color||''))
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+(h.rough||''))
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n'+(h.metal||''))
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+(h.normal||''))
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+(h.emis||''))
   .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
reflectedLight.indirectDiffuse*=wao;reflectedLight.indirectSpecular*=wao;
reflectedLight.indirectDiffuse+=diffuseColor.rgb*RECIPROCAL_PI*(LM.rgb*24.*uLamp*wlm*(1.-metalnessFactor*.93)+wIrr);
`+(h.light||''));};
 m.customProgramCacheKey=()=>'w_'+name;return m;}
// GPU で模様を焼く（CPU を使わないので携帯でも速い）
export function bake(renderer,w,h,fs,uniforms={},o={}){const rt=o.rt||new THREE.WebGLRenderTarget(w,h,{type:o.type||THREE.UnsignedByteType,depthBuffer:false,wrapS:o.wrap??THREE.RepeatWrapping,wrapT:o.wrap??THREE.RepeatWrapping,
  generateMipmaps:o.mip!==false,minFilter:o.mip!==false?THREE.LinearMipmapLinearFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,anisotropy:o.aniso||1});
 const m=new THREE.ShaderMaterial({vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 vUv;\n'+GN+fs,uniforms,depthTest:false,depthWrite:false,toneMapped:false,blending:THREE.NoBlending});
 const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m);q.frustumCulled=false;const s=new THREE.Scene();s.add(q);const c=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 const old=renderer.getRenderTarget(),st=o.strips||1,ac=renderer.autoClear;renderer.autoClear=false;
 // 重い焼き込みは帯に分ける（1 回の描画が長すぎて止められるのを防ぐ）
 for(let i=0;i<st;i++){rt.scissorTest=st>1;rt.scissor.set(0,Math.floor(h*i/st),w,Math.ceil(h/st)+1);rt.viewport.set(0,0,w,h);renderer.setRenderTarget(rt);if(i<st-1)rt.texture.generateMipmaps=false;else rt.texture.generateMipmaps=o.mip!==false;renderer.render(s,c);if(st>1)renderer.getContext().flush();}
 rt.scissorTest=false;renderer.setRenderTarget(old);renderer.autoClear=ac;q.geometry.dispose();m.dispose();return rt;}
const GN=`
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hh2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p,float per){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);vec2 a=mod(i,per),b=mod(i+1.,per);return mix(mix(hh(a),hh(vec2(b.x,a.y)),f.x),mix(hh(vec2(a.x,b.y)),hh(b),f.x),f.y);}
float fb(vec2 u,float per,int oct){float s=0.,a=.5;for(int i=0;i<8;i++){if(i>=oct)break;s+=a*vn(u*per+float(i)*7.,per);a*=.5;per*=2.;}return s;}
vec3 wor(vec2 u,float per){vec2 p=u*per,i=floor(p),f=p-i;float d1=9.,d2=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),c=mod(i+g,per);vec2 r=g+hh2(c+.7)*.86+.07-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;id=hh(c+3.3);}else if(d<d2)d2=d;}return vec3(sqrt(d1),sqrt(d2),id);}
`;
export function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')];}
// 人工物の形をためる箱。区画ごとに 1 つのメッシュにまとめる（描画回数を減らす）
// kind: 0=塗り 1=窓の並ぶ壁 2=看板の絵(atlas) 3=屋根瓦 4=縁石 5=金属の柵(すける) 6=コンクリート 7=波板 8=座席
export class Builder{
 constructor(){this.cells=new Map();this.key=0;this.M=new THREE.Matrix4();this.c=[1,1,1];this.k=[0,0,.7,0];this.v=V3();this.nm=new THREE.Matrix3();}
 at(x,y,z,yaw=0,sx=1,sy=1,sz=1){this.M.makeRotationY(yaw);this.M.scale(this.v.set(sx,sy,sz));this.M.setPosition(x,y,z);this.nm.setFromMatrix4(this.M).invert().transpose();return this;}
 // 進行方向 t・右 r・上 で決まる枠（道に沿った物）
 mat(col,kind=0,rough=.7,metal=0,emis=0){const h=typeof col==='number'?new THREE.Color(col):null;this.c=h?[h.r,h.g,h.b]:col;this.k=[kind,emis,rough,metal];return this;}
 cell(){let g=this.cells.get(this.key);if(!g)this.cells.set(this.key,g={p:[],n:[],u:[],c:[],k:[],i:[]});return g;}
 vert(g,x,y,z,nx,ny,nz,u,v){const e=this.M.elements,n=this.nm.elements;g.p.push(e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]);
  let a=n[0]*nx+n[3]*ny+n[6]*nz,b=n[1]*nx+n[4]*ny+n[7]*nz,c=n[2]*nx+n[5]*ny+n[8]*nz;const l=Math.hypot(a,b,c)||1;g.n.push(a/l,b/l,c/l);g.u.push(u,v);const C=this.c,K=this.k;g.c.push(C[0],C[1],C[2]);g.k.push(K[0],K[1],K[2],K[3]);return g.p.length/3-1;}
 // 四角（a,b,c,d は左下から反時計回り。uv は m 単位か [u0,v0,u1,v1]）
 quad(a,b,c,d,uv=null,two=false){const g=this.cell(),ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;
  const w=Math.hypot(ux,uy,uz),h=Math.hypot(vx,vy,vz),U=uv||[0,0,w,h];
  for(let s=0;s<(two?2:1);s++){const q=s?-1:1,i=this.vert(g,...a,nx*q,ny*q,nz*q,U[0],U[1]);this.vert(g,...b,nx*q,ny*q,nz*q,U[2],U[1]);this.vert(g,...c,nx*q,ny*q,nz*q,U[2],U[3]);this.vert(g,...d,nx*q,ny*q,nz*q,U[0],U[3]);if(s)g.i.push(i,i+2,i+1,i,i+3,i+2);else g.i.push(i,i+1,i+2,i,i+2,i+3);}return this;}
 // 箱（中心の底が原点。w=x, h=y, d=z）
 box(x,y,z,w,h,d,o={}){const a=x-w/2,b=x+w/2,c=y,e=y+h,f=z-d/2,g=z+d/2;if(!o.noSide){this.quad([a,c,g],[b,c,g],[b,e,g],[a,e,g]);this.quad([b,c,f],[a,c,f],[a,e,f],[b,e,f]);this.quad([b,c,g],[b,c,f],[b,e,f],[b,e,g]);this.quad([a,c,f],[a,c,g],[a,e,g],[a,e,f]);}
  if(!o.noTop){const K=this.k;if(o.topKind!==undefined)this.k=[o.topKind,0,.85,0];this.quad([a,e,g],[b,e,g],[b,e,f],[a,e,f]);this.k=K;}if(o.bottom)this.quad([a,c,f],[b,c,f],[b,c,g],[a,c,g]);return this;}
 // 2 点の間の丸い棒
 rod(a,b,r0,r1=r0,seg=6){const g=this.cell(),d=V3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),L=d.length();d.normalize();const p=Math.abs(d.y)>.9?V3(1,0,0):V3(0,1,0),s=V3().crossVectors(p,d).normalize(),t=V3().crossVectors(d,s);let f=-1;
  for(let i=0;i<=seg;i++){const q=i/seg*6.28318,c=Math.cos(q),e=Math.sin(q),nx=s.x*c+t.x*e,ny=s.y*c+t.y*e,nz=s.z*c+t.z*e;const k=this.vert(g,a[0]+nx*r0,a[1]+ny*r0,a[2]+nz*r0,nx,ny,nz,i/seg,0);this.vert(g,b[0]+nx*r1,b[1]+ny*r1,b[2]+nz*r1,nx,ny,nz,i/seg,L);if(f<0)f=k;if(i<seg)g.i.push(k,k+2,k+3,k,k+3,k+1);}return this;}
 // 断面を道に沿って引き伸ばす。rings=[{pts:[[x,y,z],...], v}]、prof=[{n 方向は自動}]。法線は断面の折れ目ごとに分ける
 sweep(rings,flip=false){const g=this.cell(),m=rings[0].pts.length;for(let j=0;j<m-1;j++){let base=-1,uu=0;for(let r=0;r<rings.length;r++){const A=rings[r].pts[j],B=rings[r].pts[j+1],N=rings[Math.min(r+1,rings.length-1)].pts[j],P=rings[Math.max(r-1,0)].pts[j];
    const tx=N[0]-P[0],ty=N[1]-P[1],tz=N[2]-P[2],bx=B[0]-A[0],by=B[1]-A[1],bz=B[2]-A[2];let nx=by*tz-bz*ty,ny=bz*tx-bx*tz,nz=bx*ty-by*tx;if(flip){nx=-nx;ny=-ny;nz=-nz;}const w=Math.hypot(bx,by,bz);
    const k=this.vert(g,...A,nx,ny,nz,rings[r].v,rings[r].u?rings[r].u[j]:0);this.vert(g,...B,nx,ny,nz,rings[r].v,rings[r].u?rings[r].u[j+1]:w);if(base<0)base=k;if(r<rings.length-1){if(flip)g.i.push(k,k+2,k+1,k+1,k+2,k+3);else g.i.push(k,k+1,k+2,k+1,k+3,k+2);}}}return this;}
 build(parent,mat,o={}){const out=[];for(const[k,g]of this.cells){const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(g.p,3));b.setAttribute('normal',new THREE.Float32BufferAttribute(g.n,3));b.setAttribute('uv',new THREE.Float32BufferAttribute(g.u,2));b.setAttribute('aC',new THREE.Float32BufferAttribute(g.c,3));b.setAttribute('aK',new THREE.Float32BufferAttribute(g.k,4));b.setIndex(g.i);b.computeBoundingSphere();
   const m=new THREE.Mesh(b,mat);m.name='b_'+k;m.castShadow=o.cast!==false;m.receiveShadow=true;m.matrixAutoUpdate=false;m.renderOrder=o.order||0;parent.add(m);out.push(m);}this.cells.clear();return out;}}
