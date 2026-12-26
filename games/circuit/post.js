// 画面の仕上げ：HDR で描く → にじむ光(bloom) → 隅の影(AO, ultra) → 速さのぶれ → トーン(ACES 風) → 色と周辺減光。
// low は後処理なし（renderer の tone mapping と MSAA を直接使う）。
import * as THREE from './three.js';
const VS=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const mat=(fs,uniforms,o={})=>new THREE.ShaderMaterial({vertexShader:VS,fragmentShader:fs,uniforms,depthTest:false,depthWrite:false,toneMapped:false,...o});
const U=v=>({value:v});
export function createPost(renderer,quality){
 const direct=quality==='low';const samples=quality==='ultra'?4:quality==='high'?4:2,levels=quality==='mid'?4:6,ao=quality==='ultra'||quality==='high';
 renderer.toneMapping=direct?THREE.ACESFilmicToneMapping:THREE.NoToneMapping;renderer.toneMappingExposure=1;
 const cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1),scn=new THREE.Scene(),quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));quad.frustumCulled=false;scn.add(quad);
 const pass=(m,rt)=>{quad.material=m;renderer.setRenderTarget(rt);renderer.render(scn,cam);};
 let main=null,mips=[],aoA=null,aoB=null,W=0,H=0;
 const HF={type:THREE.HalfFloatType,format:THREE.RGBAFormat,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
 const down=mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float first;
vec3 s(vec2 o){vec3 c=texture2D(t,vUv+o*px).rgb;c=min(c,vec3(60.));return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c;}
void main(){vec3 a=s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2));vec3 b=s(vec2(0,-2))+s(vec2(0,2))+s(vec2(-2,0))+s(vec2(2,0));vec3 d=s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1));
vec3 c=a*.03125+b*.0625+d*.125+s(vec2(0))*.125;if(first>.5){float l=dot(c,vec3(.3,.6,.1));c*=smoothstep(.75,2.4,l);}gl_FragColor=vec4(max(c,0.),1.);}`,{t:U(null),px:U(new THREE.Vector2()),first:U(0)});
 const up=mat(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=w*texture2D(t,vUv+vec2(float(x),float(y))*px).rgb;}gl_FragColor=vec4(c/16.*k,1.);}`,{t:U(null),px:U(new THREE.Vector2()),k:U(1)},{blending:THREE.AdditiveBlending,transparent:true});
 const lin=`float vz(float d){float n=nf.x,f=nf.y;return n*f/(f-d*(f-n));}vec3 vp(vec2 uv){float z=vz(texture2D(tD,uv).r);return vec3((uv*2.-1.)*pr*z,-z);}`;
 const aoM=mat(`varying vec2 vUv;uniform sampler2D tD;uniform vec2 nf,pr,px;${lin}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec3 p=vp(vUv);if(-p.z>140.){gl_FragColor=vec4(1);return;}
vec3 l=vp(vUv-vec2(px.x,0)),r=vp(vUv+vec2(px.x,0)),u=vp(vUv+vec2(0,px.y)),d=vp(vUv-vec2(0,px.y));vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(u.z-p.z)<abs(p.z-d.z)?u-p:p-d;vec3 n=normalize(cross(dx,dy));
float R=.9,a0=ign(gl_FragCoord.xy)*6.2831,o=0.;float sc=min(R/(-p.z)/pr.y*.5,.12);for(int i=0;i<12;i++){float fi=(float(i)+.5)/12.;float a=a0+float(i)*2.39996;vec2 q=vUv+vec2(cos(a)*pr.y/pr.x,sin(a))*sc*fi;vec3 v=vp(q)-p;float dd=dot(v,v);o+=max(0.,dot(v,n)/sqrt(dd+1e-4)-.16-.003*-p.z)*smoothstep(R*R*1.6,0.,dd);}
gl_FragColor=vec4(vec3(clamp(1.-o/12.*2.3*smoothstep(1.2,3.,-p.z),0.,1.)),1.);}`,{tD:U(null),nf:U(new THREE.Vector2()),pr:U(new THREE.Vector2()),px:U(new THREE.Vector2())});
 const aoBl=mat(`varying vec2 vUv;uniform sampler2D t,tD;uniform vec2 px,nf,pr;${lin}void main(){float z=vz(texture2D(tD,vUv).r),s=0.,w=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 q=vUv+vec2(float(x),float(y))*px;float k=exp(-abs(vz(texture2D(tD,q).r)-z)*3./max(1.,z*.1));s+=texture2D(t,q).r*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`,{t:U(null),tD:U(null),nf:aoM.uniforms.nf,pr:aoM.uniforms.pr,px:U(new THREE.Vector2())});
 const comp=mat(`varying vec2 vUv;uniform sampler2D t,tD,tB,tA;uniform vec2 nf,pr;uniform mat4 inv,prev;uniform float mb,bloom,expo,useAO,time,near0,fade,sat;uniform vec3 lift;${lin}
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 c;float d=texture2D(tD,vUv).r;float z=vz(d);
if(mb>.001){vec4 w=inv*vec4(vUv*2.-1.,d*2.-1.,1.);w/=w.w;vec4 q=prev*w;vec2 vel=q.w>0.?(vUv-(q.xy/q.w*.5+.5)):vec2(0);vel*=mb*smoothstep(near0,near0*2.2,z);float L=length(vel);if(L>.034)vel*=.034/L;
float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588*floor(mod(time*60.,32.)),vec2(.06711056,.00583715))))-.5;c=vec3(0);float W=0.;for(int i=0;i<12;i++){vec2 uv=vUv+vel*((float(i)+j)/11.-.5);float zs=vz(texture2D(tD,uv).r);float k=zs>near0*1.2||z<near0*1.2?1.:.0;vec3 q3=texture2D(t,uv).rgb;k/=1.+max(q3.r,max(q3.g,q3.b));c+=q3*k;W+=k;}c=W>0.?c/W:texture2D(t,vUv).rgb;}else c=texture2D(t,vUv).rgb;
if(useAO>.5)c*=mix(1.,texture2D(tA,vUv).r,.8);
c+=texture2D(tB,vUv).rgb*bloom;vec2 e=vUv-.5;c*=1.-dot(e,e)*.55;c=aces(c*expo);float g=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(g),c,sat);c=c+lift*(1.-c)*.02;
c=mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));c+=(hash(gl_FragCoord.xy+fract(time)*91.)-.5)*.012;gl_FragColor=vec4(c*fade,1.);}`,
 {t:U(null),tD:U(null),tB:U(null),tA:U(null),nf:aoM.uniforms.nf,pr:aoM.uniforms.pr,inv:U(new THREE.Matrix4()),prev:U(new THREE.Matrix4()),mb:U(0),bloom:U(.09),expo:U(1),useAO:U(ao?1:0),time:U(0),near0:U(6.5),fade:U(1),sat:U(1.06),lift:U(new THREE.Vector3(.1,.2,.4))});
 const vpM=new THREE.Matrix4();let has=false;
 function resize(w,h){w=Math.max(8,w|0);h=Math.max(8,h|0);if(direct||(w===W&&h===H))return;W=w;H=h;main?.dispose();main?.depthTexture?.dispose();mips.forEach(m=>m.dispose());aoA?.dispose();aoB?.dispose();
  main=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});main.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);
  mips=[];for(let i=0,a=w,b=h;i<levels;i++){a=Math.max(2,a>>1);b=Math.max(2,b>>1);mips.push(new THREE.WebGLRenderTarget(a,b,HF));}
  if(ao){const o={depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};aoA=new THREE.WebGLRenderTarget(w>>1,h>>1,o);aoB=new THREE.WebGLRenderTarget(w>>1,h>>1,o);}}
 return {resize,direct,params:{motionBlur:1,exposure:1,bloom:.09,near:6.5,fade:1},cut(){has=false;},
  render(scene,camera,dt,t){const P=this.params;
   if(direct){renderer.toneMappingExposure=P.exposure;renderer.setRenderTarget(null);renderer.render(scene,camera);return;}
   renderer.setRenderTarget(main);renderer.clear();renderer.render(scene,camera);const info={calls:renderer.info.render.calls,tris:renderer.info.render.triangles};this.info=info;
   aoM.uniforms.nf.value.set(camera.near,camera.far);const ty=Math.tan(camera.fov*Math.PI/360);aoM.uniforms.pr.value.set(ty*camera.aspect,ty);
   const ac=renderer.autoClear;renderer.autoClear=false;
   for(let i=0;i<levels;i++){const s=i?mips[i-1]:main;down.uniforms.t.value=s.texture;down.uniforms.px.value.set(1/s.width,1/s.height);down.uniforms.first.value=i?0:1;pass(down,mips[i]);}
   for(let i=levels-1;i>0;i--){up.uniforms.t.value=mips[i].texture;up.uniforms.px.value.set(1/mips[i].width,1/mips[i].height);pass(up,mips[i-1]);}
   if(ao){aoM.uniforms.tD.value=main.depthTexture;aoM.uniforms.px.value.set(1/W,1/H);pass(aoM,aoA);aoBl.uniforms.t.value=aoA.texture;aoBl.uniforms.tD.value=main.depthTexture;aoBl.uniforms.px.value.set(1/aoA.width,1/aoA.height);pass(aoBl,aoB);comp.uniforms.tA.value=aoB.texture;}
   vpM.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);const c=comp.uniforms;if(!has)c.prev.value.copy(vpM);c.inv.value.copy(vpM).invert();c.t.value=main.texture;c.tD.value=main.depthTexture;c.tB.value=mips[0].texture;
   c.mb.value=has?P.motionBlur*Math.min(1.6,(1/60)/Math.max(dt,1/240))*.55:0;c.bloom.value=P.bloom;c.expo.value=P.exposure;c.near0.value=P.near;c.fade.value=P.fade;c.time.value=t%100;
   pass(comp,null);c.prev.value.copy(vpM);has=true;renderer.autoClear=ac;},
  get target(){return main;},
  dispose(){main?.dispose();main?.depthTexture?.dispose();mips.forEach(m=>m.dispose());aoA?.dispose();aoB?.dispose();}};}
