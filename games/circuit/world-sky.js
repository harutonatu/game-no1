// 空：大気の散乱を計算して 1 枚の絵に焼く＋立体の雲。環境光(PMREM)・かすみの色もここから取る
import * as THREE from './three.js';
import {V3,bake,rng} from './world-lib.js';
// 時間帯ごとの光。el=高さ(度) az=向き。sunI は直射の強さ
export const TIMES={
 day:{dir:[.50,.80,.44],sky:[.50,.80,.44],sun:[1,.925,.79],sunI:13.5,skyE:16.5,cover:.235,fogD:.00015,mie:.55,exp:1.2,env:1.0},
 sunset:{dir:[.80,.175,.57],sky:[.80,.072,.57],sun:[1,.50,.20],sunI:10,skyE:30,cover:.29,fogD:.00034,mie:1.1,exp:1.28,env:1.35},
 night:{dir:[-.45,.62,.55],sky:[-.45,.62,.55],sun:[.55,.70,1],sunI:.55,skyE:.0,cover:.30,fogD:.00030,mie:1,exp:1.8,env:2.1}};
const ATM=`
const float RP=6371e3,RA=6451e3;const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6);const vec3 OZ=vec3(.65e-6,1.88e-6,.085e-6)*1.8;
float sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
vec3 atmos(vec3 d,vec3 S,float mie,float E){vec3 o=vec3(0.,RP+120.,0.);float L=sph(o,d,RA),ds=L/18.;float g=.78,mu=dot(d,S),pR=.0597*(1.+mu*mu),pM=.1194*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(max(1e-3,1.+g*g-2.*g*mu),1.5));
 vec3 sR=vec3(0.),sM=vec3(0.),ms=vec3(0.);float oR=0.,oM=0.;float BM=9e-6*mie;float t=0.;
 for(int i=0;i<18;i++){float a=float(i)/18.,b=float(i+1)/18.;float t0=L*a*a,t1=L*b*b;ds=t1-t0;vec3 p=o+d*(t0+t1)*.5;float h=max(0.,length(p)-RP);float hR=exp(-h/8000.)*ds,hM=exp(-h/1200.)*ds;oR+=hR;oM+=hM;
  float l=sph(p,S,RA)/7.,lR=0.,lM=0.;for(int j=0;j<7;j++){vec3 q=p+S*(float(j)+.5)*l;float hh1=max(0.,length(q)-RP);lR+=exp(-hh1/8000.)*l;lM+=exp(-hh1/1200.)*l;}
  vec3 T=exp(-(BR+OZ)*(oR+lR)-BM*1.1*(oM+lM));sR+=T*hR;sM+=T*hM;ms+=exp(-(BR+OZ)*(oR+lR*.35)-BM*(oM+lM*.35))*(hR*BR+hM*BM)*.045;}
 return E*(sR*BR*pR+sM*BM*pM+ms);}
`;
const BAKE=`uniform vec3 S,sunC,zen,amb;uniform float E,mie,cover,wet,night,steps;uniform mediump sampler3D tV;
${ATM}
float n3(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture(tV,(i+f+.5)/32.).r;}
float fbm3(vec3 p,int o){float s=0.,a=.5;for(int i=0;i<6;i++){if(i>=o)break;s+=a*n3(p);p=p*2.13+vec3(3.1,1.7,5.3);a*=.5;}return s;}
float dens(vec3 p,int o){float h=(p.y-1300.)/1500.;if(h<0.||h>1.)return 0.;float big=n3(vec3(p.x,0.,p.z)*.00021+7.)*.6+n3(vec3(p.x,40.,p.z)*.00055)*.4;float c=cover+(big-.5)*.55;float f0=fbm3(p*.00105,2);if(f0+.25<(1.-c)*.92-.02)return 0.;float f=o>2?f0+.25*fbm3(p*.00105*4.5369+vec3(9.703,5.321,16.589),o-2):f0;
 float prof=smoothstep(0.,.10,h)*smoothstep(1.,.25,h);return clamp((f-(1.-c)*.92+.02)*6.*prof-(1.-prof)*.35,0.,1.);}
vec3 gradNight(vec3 d){float h=max(d.y,0.);return mix(vec3(.022,.026,.040),vec3(.0028,.0045,.012),pow(h,.42))+vec3(.05,.030,.014)*exp(-h*13.)*(.35+.65*smoothstep(.2,1.,dot(normalize(d.xz+1e-5),normalize(vec2(-.25,-1.)))));}
void main(){float el=1.5708*pow(vUv.y,1.7),az=vUv.x*6.28318;vec3 d=vec3(cos(el)*sin(az),sin(el),cos(el)*cos(az));
 vec3 c;float tr=1.;
 if(night>.5)c=gradNight(d);else c=atmos(d,S,mie,E);
 if(wet>.5){ // 雨雲：低い灰色の天井
  vec3 base=night>.5?vec3(.020,.023,.030):(S.y<.3?vec3(.36,.33,.37):vec3(.60,.66,.72));vec2 q=d.xz/(d.y+.16);float f=fbm3(vec3(q*1.3,2.),6),g=fbm3(vec3(q*3.1+4.,7.),5);float k=.55+.95*smoothstep(.25,.75,f)*(.65+.7*g);
  float hz=exp(-d.y*7.);c=base*mix(k*(.62+.25*d.y),1.0,hz);if(night<.5&&S.y<.3)c+=vec3(.55,.24,.10)*exp(-d.y*9.)*pow(max(0.,dot(d,S)),3.);if(night>.5)c+=vec3(.06,.036,.018)*hz;tr=0.;
 }else{
  // 巻雲
  vec2 q=d.xz/(d.y+.09);float cs=fbm3(vec3(q.x*.9+q.y*.3,q.y*3.2-q.x*.5,1.)*1.2,5)*n3(vec3(q*.7,9.));float cir=smoothstep(.20,.62,cs)*.42*smoothstep(.02,.22,d.y);float mu=max(0.,dot(d,S));
  c=mix(c,(night>.5?vec3(.02,.025,.035):sunC*(.13+.30*pow(mu,6.))+amb*.9),cir*(night>.5?.4:.8));tr*=1.-cir*.4;
  if(d.y>.008){float t0=1300./d.y,t1=min(2800./d.y,70000.);if(t0<70000.){float N=steps,ds=(t1-t0)/N,T=1.;vec3 L=vec3(0.);float ph=mix(.6+.9*pow(mu,3.),2.6*pow(mu,24.)+1.3*pow(mu,6.),.42);float j=.25+.5*hh(gl_FragCoord.xy);float tm=0.,tw=0.;
   for(float i=0.;i<60.;i++){if(i>=N||T<.02)break;float t=t0+(i+j)*ds;vec3 p=d*t;p.y+=t*t*7.8e-8;float D=dens(p,6);if(D>.003){float sh=0.;float sl=90.;vec3 lp=p;for(int k=0;k<5;k++){lp+=S*sl;sh+=dens(lp,4)*sl;sl*=1.7;}
     float a=1.-exp(-D*ds*.0062);float hgt=clamp((p.y-1300.)/1500.,0.,1.);float bl=exp(-sh*.0052)+.30*exp(-sh*.0012);float pw=1.-.55*exp(-D*5.);vec3 l=sunC*bl*pw*ph*.27+amb*(.55+.85*hgt);if(night>.5)l=vec3(.032,.040,.058)*(bl*.9+.25)+vec3(.030,.019,.010)*(1.-hgt);L+=T*a*l;tm+=T*a*t;tw+=T*a;T*=1.-a;}}
   float hz=exp(-(tw>0.?tm/tw:t0)*3.6e-5);c=mix(c,c*T+L,hz);tr*=mix(1.,T,hz);}}
 }
 gl_FragColor=vec4(max(c,0.),tr);}`;
export function createSky(W){const{renderer,scene,q}=W;const size={low:[1024,256],mid:[2048,512],high:[3072,768],ultra:[4096,1024]}[q];
 const R=rng(7),vd=new Uint8Array(32768);for(let i=0;i<vd.length;i++)vd[i]=R()*255;const tV=new THREE.Data3DTexture(vd,32,32,32);tV.format=THREE.RedFormat;tV.minFilter=tV.magFilter=THREE.LinearFilter;tV.wrapS=tV.wrapT=tV.wrapR=THREE.RepeatWrapping;tV.unpackAlignment=1;tV.needsUpdate=true;
 const skyU={t:{value:null},S:{value:V3()},sunC:{value:V3()},night:{value:0},uT:W.U.uT,gnd:{value:V3(.1,.1,.08)},wet:{value:0}};
 const LOOK=`uniform sampler2D t;uniform vec3 S,sunC,gnd;uniform float night,uT,wet;varying vec3 vD;
vec4 sky(vec3 d){float el=asin(clamp(d.y,0.,1.));float u=atan(d.x,d.z)/6.28318;vec2 p=vec2(fract(u),pow(el/1.5708,1./1.7));p.y=clamp(p.y,.002,.998);vec2 e=1./vec2(textureSize(t,0));return (textureLod(t,p,0.)*2.+textureLod(t,p+e*vec2(.9,.4),0.)+textureLod(t,p+e*vec2(-.4,.9),0.)+textureLod(t,p-e*vec2(.9,.4),0.)+textureLod(t,p-e*vec2(-.4,.9),0.))/6.;}`;
 const domeM=new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,depthTest:true,vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;\n#ifdef USE_REVERSED_DEPTH_BUFFER\ngl_Position.z=0.;\n#endif\n}',
  fragmentShader:LOOK+`
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
void main(){vec3 d=normalize(vD);vec4 s=sky(d);vec3 c=s.rgb;float mu=dot(d,S);
 if(night<.5&&wet<.5){float disc=smoothstep(.99994,.99997,mu);c+=sunC*(disc*22.+pow(max(mu,0.),900.)*.55+pow(max(mu,0.),90.)*.05)*s.a*smoothstep(-.012,.004,d.y);}
 if(night>.5&&wet<.5&&d.y>0.){vec3 a=abs(d);vec3 g=d*190.;vec3 i=floor(g);float h=h3(i);vec3 o=vec3(h3(i+1.),h3(i+2.),h3(i+3.))*.6+.2;float r=length(g-i-o);float b=pow(h3(i+5.),7.);float st=step(.86,h)*b*smoothstep(.22,.04,r)*(.75+.25*sin(uT*3.+h*400.));c+=vec3(.8,.9,1.)*st*1.1*s.a*smoothstep(0.,.25,d.y);
  float m=smoothstep(.99985,.99990,mu);vec3 q=(d-S)*90.;float mar=.75+.25*sin(q.x*5.+sin(q.y*7.)*1.4)*sin(q.y*4.+1.);c=mix(c,vec3(1.6,1.65,1.6)*mar,m*s.a);c+=vec3(.10,.13,.18)*(pow(max(mu,0.),700.)*.9+pow(max(mu,0.),60.)*.10)*(.3+.7*s.a);}
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`});
 const dome=new THREE.Mesh(new THREE.SphereGeometry(10,48,24),domeM);dome.frustumCulled=false;dome.renderOrder=5;dome.name='sky';scene.add(dome);
 // 環境光を作るための小さな場面（空＋地面の照り返し）
 const eScene=new THREE.Scene(),eM=new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:LOOK+`void main(){vec3 d=normalize(vD);vec3 h=min(sky(normalize(vec3(d.x,max(d.y,.012),d.z))).rgb,vec3(9.));gl_FragColor=vec4(d.y<0.?mix(h*.7,gnd,smoothstep(0.,-.10,d.y)):h,1.);}`});
 eScene.add(new THREE.Mesh(new THREE.SphereGeometry(5,32,16),eM));
 const pm=new THREE.PMREMGenerator(renderer);let rt=null,envRT=null;const avg=(fs,u,n)=>{const r=bake(renderer,n,1,fs,u,{mip:false}),b=new Uint8Array(n*4);renderer.readRenderTargetPixels(r,0,0,n,1,b);r.dispose();const o=[];for(let i=0;i<n;i++)o.push([0,1,2].map(k=>(b[i*4+k]/255)**2*12));return o;};
 return{dome,set(env){const P=TIMES[env.time],wet=!!env.wet,night=env.time==='night'?1:0;const S=V3(...P.sky).normalize(),sun=V3(...P.sun).multiplyScalar(P.sunI);
   const amb=night?V3(.03,.035,.05):env.time==='sunset'?V3(.40,.36,.48):V3(.62,.80,1.08);
   const u={S:{value:S},sunC:{value:sun},zen:{value:V3()},amb:{value:amb},E:{value:P.skyE},mie:{value:P.mie},cover:{value:P.cover},wet:{value:wet?1:0},night:{value:night},steps:{value:q==='low'?16:q==='mid'?24:q==='high'?48:60},tV:{value:tV}};
   const old=rt;rt=bake(renderer,...size,BAKE,u,{type:THREE.HalfFloatType,mip:false,wrap:THREE.ClampToEdgeWrapping,strips:q==='low'?4:12});rt.texture.wrapS=THREE.RepeatWrapping;old?.dispose();
   skyU.t.value=rt.texture;skyU.S.value.copy(night?V3(...P.dir).normalize():S);skyU.sunC.value.copy(sun);skyU.night.value=night;skyU.wet.value=wet?1:0;
   // 地平線の色（太陽と反対側・全体の平均）と空全体の明るさ
   const o=avg(`uniform sampler2D t;void main(){vec3 s=vec3(0.);float i=floor(gl_FragCoord.x);if(i<4.){for(int k=0;k<16;k++)s+=textureLod(t,vec2((i*16.+float(k)+.5)/64.,.10+.10*fract(float(k)*.37)),0.).rgb;s/=16.;}else{float w=0.;for(int y=0;y<8;y++)for(int x=0;x<16;x++){float v=(float(y)+.5)/8.;float el=1.5708*pow(v,1.7);float k=cos(el)*sin(el)*pow(v,.7);s+=textureLod(t,vec2((float(x)+.5)/16.,v),0.).rgb*k;w+=k;}s/=w;}gl_FragColor=vec4(sqrt(s/12.),1.);}`,{t:{value:rt.texture}},8);
   let hz=o.slice(0,4).sort((a,b)=>(a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));hz=[0,1,2].map(k=>(hz[0][k]+hz[1][k]+hz[2][k])/3);const sk=o[5];
   // 地面の照り返し＝緑っぽい地面 × (直射＋空)
   const cy=Math.max(0,V3(...P.dir).normalize().y),dim=wet?.0:1,al=[.085,.095,.055];skyU.gnd.value.set(...al.map((a,k)=>a*(sun.getComponent(k)*cy/Math.PI*dim+sk[k])));
   envRT?.dispose();envRT=pm.fromScene(eScene,0,.1,20);
   return{env:envRT.texture,fog:hz,sky:sk};},
  dispose(){rt?.dispose();envRT?.dispose();pm.dispose();tV.dispose();domeM.dispose();eM.dispose();dome.geometry.dispose();eScene.children[0].geometry.dispose();scene.remove(dome);}};}
