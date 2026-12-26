// 効果：タイヤの煙・土ぼこり・水しぶき（1 回の描画）、火花（1 回）、スキッドマーク（1 回）
// 粒の動きは頂点シェーダーで計算し、CPU は「生まれた粒」だけを書きこむ（毎フレームの転送が少ない）
import * as THREE from './three.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
let puff;function puffTex(){if(puff)return puff;const N=128,c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d'),I=g.createImageData(N,N);
 const h=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);},n=(x,y)=>{const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return(h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v;};
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const x=(i+.5)/N*2-1,y=(j+.5)/N*2-1;let f=0,a=.5,s=3.1;for(let k=0;k<5;k++){f+=a*n((x+3)*s,(y+7)*s);a*=.5;s*=2.05;}const r=Math.hypot(x,y);let d=clamp((1-r)*1.5+(f-.5)*1.5-.12,0,1);d*=clamp((1-r)*4,0,1);d=d*d*(3-2*d);const o=(j*N+i)*4;I.data[o]=I.data[o+1]=I.data[o+2]=130+125*clamp(f*1.25,0,1);I.data[o+3]=d*255;}
 g.putImageData(I,0,0);puff=new THREE.CanvasTexture(c);puff.generateMipmaps=true;return puff;}
class Ring{ // 粒の輪：古いものから上書き
 constructor(n,names,mat){this.n=n;this.i=0;const q=new THREE.PlaneGeometry(2,2),g=new THREE.InstancedBufferGeometry();g.index=q.index;g.setAttribute('position',q.attributes.position);g.setAttribute('uv',q.attributes.uv);this.a=names.map(k=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(k,a);return a;});g.instanceCount=n;g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e6);this.lo=n;this.hi=-1;this.mesh=new THREE.Mesh(g,mat);this.mesh.frustumCulled=false;this.last=-1e9;this.clear();}
 clear(){for(let i=0;i<this.n;i++)this.a[0].array[i*4+3]=-1e6;this.lo=0;this.hi=this.n-1;this.i=0;}
 add(...v){const i=this.i;this.i=(i+1)%this.n;v.forEach((q,k)=>this.a[k].array.set(q,i*4));this.lo=Math.min(this.lo,i);this.hi=Math.max(this.hi,i);}
 flush(){if(this.hi<0)return;for(const a of this.a){a.clearUpdateRanges();a.addUpdateRange(this.lo*4,(this.hi-this.lo+1)*4);a.needsUpdate=true;}this.lo=this.n;this.hi=-1;}
}
export function createEffects({scene,quality='high',track=null}={}){
 const Q=Math.max(0,['low','mid','high','ultra'].indexOf(quality)),NP=[140,320,800,1400][Q],NS=[60,120,260,400][Q],NK=[400,1000,2600,4200][Q];
 const U={uT:{value:0},uLit:{value:new THREE.Color(1,1,1)},uTex:{value:puffTex()}};
 // --- 煙・ほこり・しぶき。A=(位置,生まれた時刻) B=(速さ,寿命) C=(始めの大きさ,終わりの大きさ,濃さ,地面の高さ) D=(色,上向きの力)
 const mSmoke=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:U,vertexShader:`attribute vec4 aA,aB,aC,aD;uniform float uT;varying vec2 vUv;varying vec4 vC;varying float vH;
 void main(){float t=uT-aA.w,k=t/aB.w;if(t<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float dr=2.2;vec3 p=aA.xyz+aB.xyz*(1.-exp(-dr*t))/dr;p.y+=aD.w*t*t*.5;float s=mix(aC.x,aC.y,1.-exp(-3.2*k));p.y=max(p.y,aC.w+s*.35);
  float sd=fract(aA.w*17.31+aA.x*3.7),a=sd*6.283+t*(sd-.5)*1.4;vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy;
  vec4 m=viewMatrix*vec4(p,1.);m.xy+=q*s;
  float wy=p.y+(viewMatrix[1][0]*q.x+viewMatrix[1][1]*q.y)*s;vH=(wy-aC.w)/max(.12,s*.5);
  vUv=uv;float f=aC.z*smoothstep(0.,.04,k)*pow(1.-k,1.5)*smoothstep(aC.y<.1?1.8:.5,aC.y<.1?4.:2.4,-m.z);vC=vec4(aD.rgb*(.80+.25*(q.y*.5+.5)),f);gl_Position=projectionMatrix*m;}`,
 fragmentShader:`uniform sampler2D uTex;uniform vec3 uLit;varying vec2 vUv;varying vec4 vC;varying float vH;void main(){vec4 t=texture2D(uTex,vUv);float a=t.a*vC.a*smoothstep(0.,1.,vH);if(a<.004)discard;gl_FragColor=vec4(vC.rgb*uLit*(.62+.42*t.r),a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const smoke=new Ring(NP,['aA','aB','aC','aD'],mSmoke);smoke.mesh.renderOrder=5;
 // --- 火花。A=(位置,時刻) B=(速さ,寿命) C=(色,太さ)
 const mSpark=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{uT:U.uT},vertexShader:`attribute vec4 aA,aB,aC;uniform float uT;varying vec4 vC;varying vec2 vUv;
 void main(){float t=uT-aA.w,k=t/aB.w;if(t<0.||k>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 v=aB.xyz-vec3(0.,9.8*t,0.),p=aA.xyz+aB.xyz*t-vec3(0.,4.9*t*t,0.);
  vec4 a=viewMatrix*vec4(p,1.),b=viewMatrix*vec4(p-v*.022,1.);vec2 d=normalize(a.xy-b.xy+vec2(1e-5));vec2 n=vec2(-d.y,d.x);vec4 m=mix(b,a,uv.y);float w=max(aC.w,-m.z*.0012);m.xy+=n*position.x*w;vUv=uv;vC=vec4(aC.rgb*mix(1.,.35,k),1.-k*k);gl_Position=projectionMatrix*m;}`,
 fragmentShader:`varying vec4 vC;varying vec2 vUv;void main(){float x=abs(vUv.x*2.-1.);gl_FragColor=vec4(vC.rgb*(1.-x*x)*vUv.y*vC.a*9.,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const spark=new Ring(NS,['aA','aB','aC'],mSpark);spark.mesh.renderOrder=7;
 // --- スキッドマーク：四角をつないだ帯。1 個 4 頂点。aK=(横 -1..1, 濃さ, 時刻, 種類 0=ゴム 1=土)
 const g=new THREE.BufferGeometry(),kp=new THREE.BufferAttribute(new Float32Array(NK*12),3),kk=new THREE.BufferAttribute(new Float32Array(NK*16),4);kp.setUsage(THREE.DynamicDrawUsage);kk.setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',kp);g.setAttribute('aK',kk);{const I=new Uint32Array(NK*6);for(let i=0;i<NK;i++)I.set([0,1,2,1,3,2].map(v=>v+i*4),i*6);g.setIndex(new THREE.BufferAttribute(I,1));}g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e6);
 const mSkid=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6,uniforms:{uT:U.uT,uLit:U.uLit},vertexShader:`attribute vec4 aK;varying vec4 vK;varying vec3 vP;void main(){vK=aK;vP=position;vec4 m=viewMatrix*vec4(position,1.);m.xyz*=.9992;gl_Position=projectionMatrix*m;}`,
 fragmentShader:`uniform float uT;uniform vec3 uLit;varying vec4 vK;varying vec3 vP;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5);}void main(){float x=abs(vK.x),e=1.-smoothstep(.72,1.,x);float g=.93+.07*sin(vK.x*19.);g*=.86+.14*h(floor(vP.xz*28.));float a=vK.y*e*g*(1.-smoothstep(45.,80.,uT-vK.z));if(a<.01)discard;gl_FragColor=vec4(mix(vec3(.007),vec3(.055,.036,.018),vK.w)*uLit,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const skid=new THREE.Mesh(g,mSkid);skid.frustumCulled=false;skid.renderOrder=0;let ki=0,kn=0,klo=NK,khi=-1;g.setDrawRange(0,0);
 scene.add(skid,smoke.mesh,spark.mesh);
 let T=0,mem=[];const R=(a=1)=>(Math.random()*2-1)*a;
 function mark(m,w,dx,dz,str,kind,y){ // m={x,y,z,l,r} 前の点
  const l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l,hw=.125;let ty=0;if(track){const p=track.project(w.x,w.z,m.hint??-1,m.o||(m.o={}));m.hint=p.i;ty=Math.tan(p.bank)*-(nx*p.rx+nz*p.rz)*hw;}
  const L=[w.x+nx*hw,y+ty,w.z+nz*hw],Rr=[w.x-nx*hw,y-ty,w.z-nz*hw];
  if(m.l&&m.s>0){const P=kp.array,K=kk.array,b=ki*12,c=ki*16;P.set(m.l,b);P.set(m.r,b+3);P.set(L,b+6);P.set(Rr,b+9);K.set([-1,m.s,T,kind,1,m.s,T,kind,-1,str,T,kind,1,str,T,kind],c);klo=Math.min(klo,ki);khi=Math.max(khi,ki);ki=(ki+1)%NK;kn=Math.min(NK,kn+1);}
  m.l=L;m.r=Rr;m.s=str;}
 const api={
  /** states=車の state の配列（順番は自由。カメラに近い車ほど粒が多い）。env={time,wet} */
  update(dt,camera,states,env={}){if(!(dt>0))dt=0;T+=dt;U.uT.value=T;const wet=env.wet?1:0,tm=env.time||'day';const L=U.uLit.value;tm==='night'?L.setRGB(.075,.085,.12):tm==='sunset'?L.setRGB(1.0,.70,.50):L.setRGB(1.0,1.0,1.02);if(wet)L.multiplyScalar(tm==='night'?1:.62);
   const c=camera?camera.position:null;
   for(let ci=0;ci<states.length;ci++){const s=states[ci];if(!s||!s.wheels)continue;const dist=c?Math.hypot(s.x-c.x,s.z-c.z):0;const M=mem[ci]||(mem[ci]=[{},{},{},{},{}]);const near=dist<(Q?130:70);const v=Math.hypot(s.vx||0,s.vz||0),vx=s.vx||0,vz=s.vz||0,mine=dist<16,k=mine?1:.6;
    for(let i=0;i<4;i++){const w=s.wheels[i],m=M[i];if(!w)continue;if(w.x===undefined||!near){m.l=null;continue;}
     const slip=w.slip||0,grass=w.surface==='grass',on=(w.load??1)>50;
     // 帯：進んだ距離ごとに 1 枚
     const st=on?(grass?(v>3?.42:0):wet?0:clamp((slip-.50)*1.8,0,.92)*(w.surface==='kerb'?.5:1)):0;
     if(st>0||m.s>0){const dx=w.x-(m.x??w.x),dz=w.z-(m.z??w.z),d=Math.hypot(dx,dz);if(m.x===undefined||d>6){m.x=w.x;m.z=w.z;m.l=null;m.s=0;}else if(d>(mine?.28:.5)){mark(m,w,dx,dz,st,grass?1:0,(w.y??s.y)+.012);m.x=w.x;m.z=w.z;if(st<=0){m.l=null;m.x=undefined;}}}else{m.x=undefined;m.l=null;}
     // 粒
     let rate=0,kind=0;if(on){if(grass&&v>4){rate=clamp(v/20,.2,1.6)*36;kind=1;}else if(wet&&v>7){rate=clamp((v-6)/30,.1,1.6)*(i>1?44:20);kind=2;}else if(slip>.52&&(v>1.5||(s.throttle||0)>.5)){rate=clamp((slip-.45)*1.8,.10,1.4)*46;kind=0;}}
     m.a=(m.a||0)+rate*k*dt*[.35,.6,1,1.35][Q];let n=0;while(m.a>=1&&n++<4){m.a-=1;const y=(w.y??s.y),px=w.x-vx*dt*Math.random()+R(.10),pz=w.z-vz*dt*Math.random()+R(.10),t=T-Math.random()*dt;
      if(kind===0){const q=clamp((slip-.45)*1.3,.2,1);smoke.add([px,y+.12,pz,t],[vx*.55+R(.9),.5+Math.random()*.7,vz*.55+R(.9),1.3+Math.random()*1.5*(.6+q)],[.36,1.4+q*1.6+Math.random()*.6,.20+.36*q,y],[.86,.87,.89,.30]);}
      else if(kind===1){const b=Math.random();smoke.add([px,y+.10,pz,t],[vx*.62+R(1.6),1.2+Math.random()*2.2,vz*.62+R(1.6),b<.3?.55:1.0+Math.random()*1.1],b<.3?[.025,.045,.8,y-.3]:[.30,1.2+Math.random()*1.2,.46,y],b<.3?[.10,.085,.04,-9.8]:[.46,.36,.23,-.1]);}
      else{const f=clamp(v/45,.2,1.2);smoke.add([px,y+.10,pz,t],[vx*.50+R(1.0),.9+Math.random()*2.0*f,vz*.50+R(1.0),.45+Math.random()*.75],[.18,.80+1.5*f+Math.random()*.4,.10+.17*f,y],[.84,.88,.94,-1.2]);}}}
    // 火花：ぶつかった・こすった・底を打った
    const hit=s.hit||0,scr=(typeof s.scrape==='number'?s.scrape:s.scrape?1:0);let ns=0;if(near){if(hit>.12)ns+=Math.round(hit*34*[.4,.7,1,1.3][Q]);if(scr>0&&v>5){const m=M[4];m.a=(m.a||0)+scr*90*dt*clamp(v/30,.2,1.3);while(m.a>=1){m.a-=1;ns++;}}}
    const hx=s.hitX??s.x,hy=s.hitY??(s.y+.35),hz=s.hitZ??s.z;for(let n=0;n<Math.min(ns,50);n++){const a=Math.random();spark.add([hx+R(.12),hy+R(.14),hz+R(.12),T-Math.random()*dt],[vx*(.45+Math.random()*.4)+R(3.2),1+Math.random()*4.2,vz*(.45+Math.random()*.4)+R(3.2),.25+Math.random()*.65],[1,.55+.3*a,.15+.35*a*a,.004+Math.random()*.004]);}
    if(hit>.35&&near)for(let n=0;n<4;n++)smoke.add([hx+R(.2),hy+R(.2),hz+R(.2),T],[vx*.3+R(1),.6,vz*.3+R(1),.9],[.15,.9,.16,s.y-.2],[.55,.55,.56,.1]);}
   smoke.flush();spark.flush();if(khi>=0){for(const[a,n]of[[kp,12],[kk,16]]){a.clearUpdateRanges();a.addUpdateRange(klo*n,(khi-klo+1)*n);a.needsUpdate=true;}klo=NK;khi=-1;g.setDrawRange(0,kn*6);}},
  reset(){smoke.clear();spark.clear();smoke.flush();spark.flush();mem=[];ki=kn=0;g.setDrawRange(0,0);},
  dispose(){for(const m of[skid,smoke.mesh,spark.mesh]){m.removeFromParent();m.geometry.dispose();m.material.dispose();}}};
 return api;}
