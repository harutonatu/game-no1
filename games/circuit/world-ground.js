// 地面：地形・道・路肩・縁石・海。模様は GPU で焼いたタイルと、道の座標（距離 s・横 lateral）で描く
import * as THREE from './three.js';
import {fbm} from './track.js';
import {V3,clamp,lerp,sstep,bake,wmat,canvas,rng} from './world-lib.js';
export const CAPE=[830,175];
// 見た目用の高さ。T.terrainHeight をもとに、トンネルの口・橋のたもと・岬・遠い山なみを自然な形にする（レールの近くは同じ高さ）
export function makeHeight(T){const q={},tp=T.tunnel,br=T.bridge,ds=T.ds;const ridge=(x,z,o)=>{let a=.5,f=1,s=0;for(let i=0;i<o;i++){const n=1-Math.abs(fbm(x*f+i*9,z*f,1)*2);s+=a*n*n;a*=.5;f*=2.1;}return s;};
 const nat2=(x,z)=>{let h=T.natural(x,z);const cd=Math.hypot(x-CAPE[0],(z-CAPE[1])*.85);
  if(cd<330){const e=cd+38*fbm(x*.013+3,z*.013,3);h=Math.max(h,lerp(-22,34+7*fbm(x*.02,z*.02,2),sstep(165,95,e)))+(e>95&&e<165?5*fbm(x*.05,z*.05,2):0);}
  // 沖の島
  for(const[a,b,r,H]of[[-420,2300,330,130],[330,2900,260,90],[1900,1700,420,170]]){const d=Math.hypot(x-a,z-b);if(d<r*1.5)h=Math.max(h,-22+(H+22)*sstep(r*1.25,r*.1,d+r*.35*fbm(x*.006,z*.006,3)));}
  // 遠い山なみ（北と東）
  const far=sstep(1500,4200,-z)*1+sstep(1700,4300,x)*sstep(500,-700,z)*.8+sstep(-1900,-4300,x)*sstep(-500,-1600,z)*.8;if(far>0)h+=Math.min(1,far)*(170+720*ridge(x*.00042,z*.00042,5));return h;};
 const H=(x,z,o)=>{const nat=nat2(x,z),k=T.nearest(x,z,150);if(o){o.d=400;o.i=-1;}if(k<0)return nat;T.project(x,z,k,q);const d=Math.abs(q.lateral),f=q.i+q.f,bar=q.lateral<0?q.barL:q.barR;if(o){o.d=d-bar;o.i=q.i;o.lat=q.lateral;o.f=f;}
  const eT=Math.min(f-tp[0],tp[1]-f)*ds,eB=Math.min(f-br[0],br[1]-f)*ds,x0=Math.max(0,d-bar-1.5),edge=q.roadY-clamp(q.lateral,-q.barL-2,q.barR+2)*Math.tan(q.bank)-.06;
  if(eT>=6){const top=q.roadY+10.6;let h=Math.min(nat,q.roadY-.1+10.7*(1-sstep(bar+5,bar+22,d))+.95*Math.hypot(eT-6,x0));return Math.max(h,top-Math.max(0,d-bar-7)*.8-Math.max(0,3-eT)*0);}
  if(eB>=0){let h=Math.min(nat,q.roadY-6+Math.max(0,d-14)*.6);return Math.max(h,q.roadY-1.1-.62*Math.hypot(eB,x0));}
  let h=lerp(edge,nat,sstep(bar+1.5,bar+(nat>edge?48:58),d));
  if(eT>-90){const p=1-sstep(0,90,Math.max(0,-eT));h=lerp(h,nat>edge?Math.min(nat,edge+.95*x0):h,p);}
  if(eB>-60){const p=1-sstep(0,60,-eB);h=lerp(h,nat<edge?Math.max(nat,edge-.62*x0):h,p);}
  return h;};return H;}
export function makeTextures(W){const{renderer,q}=W,S={low:512,mid:1024,high:1024,ultra:2048}[q],an=Math.min(renderer.capabilities.getMaxAnisotropy(),{low:4,mid:8,high:16,ultra:16}[q]);const o={aniso:an};const Tx={};
 Tx.noise=bake(renderer,256,256,`void main(){gl_FragColor=vec4(fb(vUv,4.,5),fb(vUv+.37,9.,4),fb(vUv+.71,24.,3),hh(floor(vUv*256.)));gl_FragColor.rgb=clamp((gl_FragColor.rgb-.48)*1.75+.5,0.,1.);}`,{},{aniso:4});
 // アスファルト：R=色の濃淡 GB=法線 A=くぼみ
 Tx.asp=bake(renderer,S,S,`float H(vec2 u){vec3 a=wor(u,150.),b=wor(u+.31,74.);float f=fb(u,40.,4);return max(smoothstep(.62,.12,a.x)*(.45+.55*a.z),smoothstep(.5,.1,b.x)*step(.55,b.z)*(.7+.3*b.z))*.8+f*.35;}
void main(){float e=1./1024.;float h=H(vUv),x=H(vUv+vec2(e,0.)),y=H(vUv+vec2(0.,e));vec3 a=wor(vUv,150.),b=wor(vUv+.31,74.);float st=.35+.5*a.z*smoothstep(.6,.3,a.x)+.35*step(.55,b.z)*(b.z-.4)*smoothstep(.5,.3,b.x);st*=.55+.6*h;st+=.12*(fb(vUv,12.,5)-.5);
 vec2 n=vec2(h-x,h-y)*1.1;gl_FragColor=vec4(clamp(st,0.,1.),clamp(n*.5+.5,0.,1.),clamp(h,0.,1.));}`,{},o);
 // 草：CPU の canvas に葉を 1 本ずつ引く
 {const n=q==='low'?512:1024,[c,g]=canvas(n,n),R=rng(3);g.fillStyle='#39401d';g.fillRect(0,0,n,n);g.lineCap='round';const N=q==='low'?5000:15000;for(let i=0;i<N;i++){const k=i/N,x=R()*n,y=R()*n,a=R()*6.28,L=(.012+R()*.028)*n,b=.35+.65*k,hue=62+R()*38+(R()<.12?-20:0),sat=30+R()*22,li=(12+R()*24)*b;g.strokeStyle=`hsl(${hue},${sat}%,${li}%)`;g.lineWidth=(.0012+R()*.0018)*n;const dx=Math.cos(a)*L,dy=Math.sin(a)*L,bx=(R()-.5)*L*.7,by=(R()-.5)*L*.7;
   for(const ox of x<L?[0,n]:x>n-L?[0,-n]:[0])for(const oy of y<L?[0,n]:y>n-L?[0,-n]:[0]){g.beginPath();g.moveTo(x+ox,y+oy);g.quadraticCurveTo(x+ox+dx*.5+bx,y+oy+dy*.5+by,x+ox+dx,y+oy+dy);g.stroke();}}
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=an;t.colorSpace=THREE.NoColorSpace;Tx.grass=t;}
 const RS=q==='low'?512:1024;
 // 岩と砂利：rgb=色(平方根) a=高さ
 Tx.rock=bake(renderer,RS,RS,`float rid(vec2 u,float p,int o){float s=0.,a=.5;for(int i=0;i<6;i++){if(i>=o)break;s+=a*(1.-abs(vn(u*p+3.*float(i),p)*2.-1.));a*=.5;p*=2.;}return s;}
void main(){vec2 u=vUv+.035*vec2(fb(vUv,6.,3),fb(vUv+.5,6.,3));float r=rid(u,5.,6);vec3 w=wor(u*vec2(1.,1.),7.),w2=wor(u+.2,19.);float cr=mix(1.,smoothstep(.0,.16,w.y-w.x),smoothstep(.35,.65,fb(vUv+.2,5.,3)))*mix(1.,smoothstep(.0,.2,w2.y-w2.x),.35);float lay=fb(vec2(vUv.x*1.+.1*r,vUv.y),3.,2)+.0;lay=.5+.5*sin(vUv.y*6.28318*9.+r*7.+fb(vUv,3.,4)*9.);float h=r*.62+lay*.20+w.z*.10+.1*fb(vUv,40.,3);h*=.72+.28*cr;float st=fb(vec2(vUv.x,vUv.y*1.),16.,4);
 vec3 c=mix(vec3(.12,.105,.088),vec3(.33,.30,.255),clamp(h*1.3-.25,0.,1.));c=mix(c,vec3(.24,.19,.13),smoothstep(.45,.7,st)*.45);c*=.74+.26*cr;c=mix(c,vec3(.09,.105,.05),smoothstep(.58,.72,fb(vUv+.3,8.,5))*.5);gl_FragColor=vec4(sqrt(c),clamp(h,0.,1.));}`,{},o);
 Tx.grav=bake(renderer,RS,RS,`void main(){vec3 a=wor(vUv,64.),b=wor(vUv+.4,120.);float h=max(smoothstep(.7,.1,a.x)*(.5+.5*a.z),smoothstep(.7,.1,b.x)*.5);float f=fb(vUv,6.,5);vec3 c=mix(vec3(.17,.145,.11),vec3(.42,.38,.31),h*(.4+.6*a.z))*(.75+.5*f);gl_FragColor=vec4(sqrt(c),h);}`,{},o);
 // 法線：RG=草 BA=岩 / 砂利は別
 const NF=`uniform sampler2D a,b;float g(vec2 u){return dot(textureLod(a,u,0.).rgb,vec3(.6,1.2,.3));}float r(vec2 u){return textureLod(b,u,0.).a;}
void main(){float e=1./1024.;vec2 x=vec2(e,0.),y=vec2(0.,e);gl_FragColor=vec4(clamp(vec2(g(vUv-x)-g(vUv+x),g(vUv-y)-g(vUv+y))*1.6*.5+.5,0.,1.),clamp(vec2(r(vUv-x)-r(vUv+x),r(vUv-y)-r(vUv+y))*4.*.5+.5,0.,1.));}`;
 Tx.nrm=bake(renderer,RS,RS,NF,{a:{value:Tx.grass},b:{value:Tx.rock.texture}},o);
 Tx.wat=bake(renderer,512,512,`float H(vec2 u){float s=0.;for(int i=0;i<4;i++){float p=5.*pow(2.,float(i));float n=vn(u*p+vec2(vn(u*p*.5+3.,p*.5)*1.6,0.),p);s+=(1.-abs(n*2.-1.))*pow(.5,float(i));}return s*.5;}
void main(){float e=1./512.;float h=H(vUv);gl_FragColor=vec4(clamp(vec2(H(vUv-vec2(e,0.))-H(vUv+vec2(e,0.)),H(vUv-vec2(0.,e))-H(vUv+vec2(0.,e)))*4.+.5,0.,1.),h,fb(vUv,12.,5));}`,{},{aniso:an});
 Tx.dispose=()=>{for(const k in Tx)Tx[k].dispose?.();};return Tx;}
const GP=`uniform sampler2D tGrass,tRock,tNrm,tGrav;varying vec3 vNw;varying vec4 vG;vec3 gN;float gR,gWet;
vec3 dec(vec4 c){return c.rgb*c.rgb;}
void ground(inout vec3 col,inout float ao){vec3 N=normalize(vNw);vec2 p=vW.xz;vec4 m0=texture2D(tNoise,p*.0023),m1=texture2D(tNoise,p*.019),m2=texture2D(tNoise,p*.13);float dist=wDist_;
 vec4 g1=texture2D(tGrass,p*.80),g2=texture2D(tGrass,p.yx*.23+.3);vec3 g=mix(dec(g1),dec(g2),.35+.3*m2.r);g*=1.22;g=mix(vec3(dot(g,vec3(.4,.5,.1))),g,.80);
 float dry=smoothstep(.45,.85,m1.r*.55+m0.g*.55);g=mix(g,g*vec3(1.75,1.28,.95),dry*.62);g*=.72+.55*m1.g;g=mix(g,g*vec3(.72,.92,.75),smoothstep(.5,.8,m0.r)*.6);
 vec4 nt=texture2D(tNrm,p*.80);vec2 nn=(nt.xy-.5)*1.1;gR=.93;
 float sh=1.-LM_.a;vec3 floorC=dec(texture2D(tGrav,p*.21))*vec3(.36,.30,.20)+g*.28;g=mix(g,floorC,clamp(sh*1.25-.12+(m2.g-.5)*.5,0.,.85));
#ifdef VERGE
 // 刈った芝の縞・道ぎわの土ぼこり・砂利の逃げ場
 float st=smoothstep(-.12,.12,sin(vG.y*.3927))*2.-1.;g*=1.12+st*.10;float e=vG.z;vec3 gv=dec(texture2D(tGrav,p*.5));
 float dirt=smoothstep(1.25,.0,e+(m2.r-.5)*1.7+(m1.b-.5)*.6);g=mix(g,gv*vec3(.72,.66,.56),dirt*.92);
 float bed=vG.w*smoothstep(1.9,2.3,e+(m2.g-.5)*.5)*smoothstep(.2,-.5,vG.x+(m2.r-.5)*.6);g=mix(g,gv*(.95+.25*sin(vG.x*9.+m1.r*5.)*smoothstep(60.,20.,dist)),bed);nn=mix(nn,vec2(0.),max(bed,dirt)*.5);
 float bt=smoothstep(-.9,.3,vG.x+(m2.b-.5)*.8);g=mix(g,g*.62+vec3(.012,.012,.004),bt*.55);
#endif
 float slope=1.-N.y;float rk=smoothstep(.20,.34,slope+(m1.r-.5)*.20+(m2.r-.5)*.10);
 vec3 c=g;
 if(rk>.0){vec2 ru=abs(N.x)>abs(N.z)?vW.zy:vW.xy;if(slope<.22)ru=p;vec4 r1=texture2D(tRock,ru*.085),r2=texture2D(tRock,ru*.021+.4);vec3 r=dec(r1)*(.45+1.3*r2.a)*1.02;r=mix(r,dec(r2),.3);r*=.66+.25*m0.b;c=mix(c,r,rk);vec4 rn=texture2D(tNrm,ru*.085),rn2=texture2D(tNrm,ru*.021+.4);nn=mix(nn,(rn.zw-.5)*2.+(rn2.zw-.5)*1.4,rk);gR=mix(gR,.82,rk);}
 float bh=vW.y+(m1.r-.5)*2.2+(m2.r-.5)*.5;float sd=smoothstep(3.1,2.2,bh)*(1.-rk*.75);vec3 sand=mix(vec3(.40,.335,.235),vec3(.46,.40,.30),m2.g)*(.85+.25*m1.b);float ws=smoothstep(1.1,.35,vW.y+(m1.g-.5)*.5);sand*=mix(1.,.45,ws);gR=mix(gR,mix(.95,.42,ws),sd);c=mix(c,sand,sd);nn*=1.-sd*.6;
 gWet=uWet;c*=mix(1.,.62,uWet);gR=mix(gR,gR*.72,uWet);
 ao*=mix(1.,.42,sh);c=mix(c,vec3(dot(c,vec3(.35,.5,.15))),uLamp*.35*(1.-uWet*.2));col=c;
 vec3 T=normalize(cross(vec3(0.,0.,1.),N)+vec3(1e-4,0.,0.)),B=cross(N,T);gN=normalize(N+(T*nn.x-B*nn.y)*mix(1.,.35,smoothstep(20.,160.,dist)));}
`;
const GV='attribute vec4 aG;varying vec4 vG;varying vec3 vNw;';
export function createGround(W){const{T,Tx,U,q,root,H}=W,n=T.n,ds=T.ds;const P={tGrass:{value:Tx.grass},tRock:{value:Tx.rock.texture},tNrm:{value:Tx.nrm.texture},tGrav:{value:Tx.grav.texture}};
 const gh=(verge)=>({uniforms:P,vp:GV,v:'vG=aG;vNw=normal;',p:(verge?'#define VERGE\n':'')+'float wDist_;vec4 LM_;\n'+GP+(verge?'':'uniform vec4 uPort[2];uniform vec4 uPortY;'),
  color:(verge?'':`for(int i=0;i<2;i++){vec2 e=vW.xz-uPort[i].xy;float a=dot(e,uPort[i].zw),b=abs(dot(e,vec2(-uPort[i].w,uPort[i].z)));if(b<13.4&&a>-2.5&&a<15.&&vW.y<(i==0?uPortY.x:uPortY.y)+10.2)discard;}
`)+`wDist_=wDist;LM_=LM;vec3 gc;ground(gc,wao);diffuseColor.rgb=gc;`+(verge?'':'wSun*=1.;'),
  rough:'roughnessFactor=gR;',normal:'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);'});
 // --- 地形：道に近いほど細かい四分木。升目は 1 枚ごとに同じ数、継ぎ目は垂れ下がりで隠す
 const N={low:13,mid:22,high:36,ultra:40}[q],pp=[0,1].map(k=>{const i=T.tunnel[k];return[T.x[i],T.z[i],T.tx[i]*(k?-1:1),T.tz[i]*(k?-1:1)];});
 P.uPort={value:pp.map(p=>new THREE.Vector4(...p))};P.uPortY={value:new THREE.Vector4(T.y[T.tunnel[0]],T.y[T.tunnel[1]],0,0)};
 const terrM=wmat(W,'terrain',{roughness:1,metalness:0},gh(false));terrM.shadowSide=THREE.FrontSide;const terr=new THREE.Group();terr.name='terrain';root.add(terr);let tiles=0;const grp=new Map();
 const o={};const mk=(x0,z0,sz)=>{const m=N+3,c=sz/N,h=new Float32Array(m*m),D=new Float32Array(m*m);let mx=-99;for(let j=0;j<m;j++)for(let i=0;i<m;i++){const x=x0+(i-1)*c,z=z0+(j-1)*c;let y=H(x,z,o);D[j*m+i]=o.d;if(o.i>=0&&o.d<6.4&&!(o.f>T.tunnel[0]+3&&o.f<T.tunnel[1]-3)&&!(o.f>T.bridge[0]+1&&o.f<T.bridge[1]-1))y-=.45*sstep(6.4,5.2,o.d);h[j*m+i]=y;if(y>mx)mx=y;}
  if(mx<-4)return;const M=N+1,V=M*M+4*M,p=new Float32Array(V*3),nn=new Float32Array(V*3),g=new Float32Array(V*4);let v=0;const put=(i,j,dy)=>{const k=(j+1)*m+i+1;p[v*3]=i*c;p[v*3+1]=h[k]-dy;p[v*3+2]=j*c;let a=(h[k-1]-h[k+1])/(2*c),b=(h[k-m]-h[k+m])/(2*c);const l=Math.hypot(a,1,b);nn[v*3]=a/l;nn[v*3+1]=1/l;nn[v*3+2]=b/l;g[v*4]=D[k];g[v*4+2]=999;return v++;};
  for(let j=0;j<M;j++)for(let i=0;i<M;i++)put(i,j,0);const id=[];for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*M+i,b=a+1,c2=a+M,d=c2+1;if(Math.abs(p[a*3+1]-p[d*3+1])<Math.abs(p[b*3+1]-p[c2*3+1]))id.push(a,c2,d,a,d,b);else id.push(a,c2,b,b,c2,d);}
  const sk=c*.5+.6;for(let e=0;e<4;e++){const f=v;for(let i=0;i<M;i++){const a=e===0?[i,0]:e===1?[i,N]:e===2?[0,i]:[N,i];put(a[0],a[1],sk);}for(let i=0;i<N;i++){const t=e===0?i:e===1?N*M+i:e===2?i*M:i*M+N,u=e<2?t+1:t+M,s=f+i;if(e===0||e===3)id.push(t,u,s,u,s+1,s);else id.push(t,s,u,u,s,s+1);}}
  for(let i=0;i<v;i++){p[i*3]+=x0;p[i*3+2]+=z0;}
  // 描画回数を減らすため、近くの升をまとめる（携帯ほど大きくまとめる）
  const G=Math.max(sz,{low:640,mid:640,high:320,ultra:160}[q]),key=G+'_'+Math.floor((x0+5170)/G)+'_'+Math.floor((z0+5620)/G)+(sz<=640);(grp.get(key)||grp.set(key,[]).get(key)).push([p,nn,g,id,sz,v]);tiles++;};
 const near=(x,z,r)=>{const k=T.nearest(x,z,r+60);return k<0?1e4:Math.hypot(T.x[k]-x,T.z[k]-z);};
 const split=(x,z,s)=>{const cx=x+s/2,cz=z+s/2,d=s>1500?0:near(cx,cz,s*1.6),dp=Math.min(...pp.map(p=>Math.hypot(p[0]-cx,p[1]-cz)));
  if(s>1300||s>160&&d<s*1.02||s>80&&dp<s*.7+18){const h=s/2;split(x,z,h);split(x+h,z,h);split(x,z+h,h);split(x+h,z+h,h);}else mk(x,z,s);};split(-5170,-5620,10240);
 for(const l of grp.values()){let V=0,I=0;for(const t of l){V+=t[5];I+=t[3].length;}const P0=new Float32Array(V*3),N0=new Float32Array(V*3),G0=new Float32Array(V*4),X=new Uint32Array(I);let a=0,b=0;for(const[p,nn,g,id,,v]of l){P0.set(p.subarray(0,v*3),a*3);N0.set(nn.subarray(0,v*3),a*3);G0.set(g.subarray(0,v*4),a*4);for(let i=0;i<id.length;i++)X[b+i]=id[i]+a;a+=v;b+=id.length;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P0,3));g.setAttribute('normal',new THREE.BufferAttribute(N0,3));g.setAttribute('aG',new THREE.BufferAttribute(G0,4));g.setIndex(new THREE.BufferAttribute(X,1));g.computeBoundingSphere();const m=new THREE.Mesh(g,terrM);m.receiveShadow=true;m.castShadow=l[0][4]<=640;terr.add(m);}
 // --- 道と路肩
 const RA=`attribute vec4 aR;attribute vec4 aS;attribute vec2 aT;varying vec4 vR,vS;varying vec2 vT;`;
 const brk=new Float32Array(n);for(let i=0;i<n;i++)brk[i]=clamp((T.speed[i]-T.speed[(i+3)%n])*.9,0,1)+clamp(Math.abs(T.lineCurv[i])*55-.15,0,.55);
 const inT=i=>i>=T.tunnel[0]&&i<=T.tunnel[1],inB=i=>i>=T.bridge[0]&&i<=T.bridge[1],tunV=i=>{const e=Math.min(i-T.tunnel[0],T.tunnel[1]-i)*ds;return e<=-6?0:1-.94*Math.exp(-Math.max(0,e+4)/11);};
 const ex=(i,s)=>{const hw=T.width[i]/2,b=s<0?T.barL[i]:T.barR[i];return inT(i)||inB(i)?b+.35:hw+.55;};W.edge=ex;W.tunV=tunV;
 const roadM=wmat(W,'road'+(W.refl?'R':''),{roughness:.9,metalness:0},{uniforms:{tAsp:{value:Tx.asp.texture},tGrav:P.tGrav,tWat:{value:Tx.wat.texture},uSt:{value:T.startIndex*ds},tRefl:U.tRefl,uReflOn:U.uReflOn,uRM:W.reflM},
  vp:RA,v:'vR=aR;vS=aS;vT=aT;',p:(W.refl?'#define REFL\nuniform sampler2D tRefl;uniform float uReflOn;uniform mat4 uRM;\n':'')+`uniform sampler2D tAsp,tGrav,tWat;uniform float uSt;varying vec4 vR,vS;varying vec2 vT;vec3 rN;float rR,rPud,rWet;`,
  color:`float s=vR.x,lat=vR.y,hw=vR.z,al=abs(lat),tun=vS.x;vec2 uv=vec2(lat,s);
vec4 n0=texture2D(tNoise,uv*vec2(.027,.019)),n1=texture2D(tNoise,uv*.15+.3),ns=texture2D(tNoise,vec2(lat*.37,s*.0045)),nf=texture2D(tNoise,vec2(lat*1.7,s*.021)+.5);
vec4 A=texture2D(tAsp,uv*.5),A2=texture2D(tAsp,vec2(uv.y,-uv.x)*.183+.2);float nearK=smoothstep(55.,8.,wDist);
float st=mix(A.r,A2.r,.34);vec3 c=mix(vec3(.030,.030,.032),vec3(.150,.147,.141),st);
// 舗装の区切り（打ち継ぎ）と色ちがい
float lane=floor((lat+hw)/max(hw*.6667,.1)),blk=floor(s/118.);c*=.86+.26*h21(vec2(lane,blk))*step(.4,h11(blk+.5))+.0;c*=.70+.60*n0.r;c*=.90+.2*n1.g;
float seam=cov(abs(lat+hw-hw*.6667*floor((lat+hw)/(hw*.6667)+.5)),.022)*.6;float bj=s-118.*floor(s/118.+.5);seam=max(seam,cov(bj,.03)*.6);
// 補修の継ぎはぎ
float cs=floor(s/41.),hs=h11(cs*1.7+3.),pe=0.;if(hs>.74){vec2 pc=vec2((h11(cs+9.)-.5)*hw*1.1,(cs+.5)*41.+(h11(cs+5.)-.5)*16.),ph=vec2(.9+h11(cs+2.)*1.1,1.5+7.*h11(cs+4.)*h11(cs+7.));vec2 pd=abs(uv-pc)-ph;float pm=max(pd.x,pd.y);float w=fwidth(pm)+.004;float in_=smoothstep(w,-w,pm);c=mix(c,c*(hs>.87?.72:1.14),in_);pe=cov(pm,.022);seam=max(seam,pe*.55);}
// ひび（黒い充てん材）
float ck=abs(n1.r-.5+(n0.b-.5)*.12);float fk=fwidth(ck);float cr=smoothstep(.0035+fk,.0015,ck)*min(1.,.006/max(fk,1e-4))*smoothstep(.82,.90,n0.g)*smoothstep(45.,15.,wDist);seam=max(seam,cr*.55);
c=mix(c,vec3(.018),seam*.8);
// 走行ラインのタイヤの跡
float dl=lat-vS.y,rb=exp(-pow((abs(dl)-.78)/.42,2.))*.62+exp(-dl*dl/7.)*.62;rb*=(.74+.50*vS.z)*(.62+.62*ns.r)*(.78+.44*nf.g);rb=clamp(rb,0.,.93);
float sk=smoothstep(.70,.80,nf.r)*vS.z*exp(-dl*dl/9.)*.55;rb=max(rb,sk);c=mix(c,vec3(.017,.017,.018),rb*.80);
// 油のしみ・ほこり
c*=1.-.22*smoothstep(.76,.92,n1.b*.6+n0.b*.45);
float ed=al-hw;float dust=smoothstep(-1.0,.40,ed+(n1.r-.5)*1.1+(n0.r-.5)*.5)*(1.-tun);vec3 dc=texture2D(tGrav,uv.yx*.31).rgb;dc*=dc;c=mix(c,dc*vec3(.62,.56,.46),dust*.50);
rR=.80-rb*.19+(A.a-.5)*.10+dust*.12;
// 白線：両端・スタート・グリッド
float wn=.72+.4*n1.g-.25*A.a;float ln=cov(al-(hw-.22),.16);
float sd=s-uSt;if(sd>-150.&&sd<4.){if(al<hw-.3){ln=max(ln,cov(sd,.5));if(sd>.35&&sd<2.0){vec2 ck2=floor(vec2(lat,sd-.35)/.55);ln=max(ln,mod(ck2.x+ck2.y,2.)*step(sd,2.0));}
 float g=-sd-6.;float r=floor(g/8.);if(g>-.6&&r<14.){float gx=mod(r,2.)<.5?-3.1:3.1;float ly=g-r*8.,lx=lat-gx;if(r>=0.){ln=max(ln,cov(ly-.1,.14)*step(abs(lx),1.25));ln=max(ln,cov(abs(lx)-1.2,.12)*step(ly,1.6)*step(.1,ly));}}}}
ln*=clamp(wn,.0,1.)*(1.-rb*.45);c=mix(c,vec3(.60,.60,.57),ln*.92);rR=mix(rR,.55,ln);
// ぬれた路面：くぼみに水たまり
rWet=uWet*(1.-smoothstep(.25,.75,tun));float low=n0.g*.55+n1.r*.27+n0.b*.18+.075*exp(-pow((abs(dl)-.78)/.5,2.))+.10*smoothstep(-1.6,.2,ed);rPud=smoothstep(.60,.665,low)*rWet;
c*=mix(1.,.62,rWet);c*=1.-rPud*.45;rR=mix(rR,mix(.36+.12*A.a,.045,rPud),rWet);
vec2 nn=(A.gb*2.-1.)*.62+(A2.gb*2.-1.)*.40;nn*=1.-rb*.45;nn*=mix(1.,.30,rWet);nn*=1.-rPud*.97;
if(rWet>.01){vec2 wv=texture2D(tWat,vW.xz*.55+vec2(uT*.05,uT*.03)).xy-.5+texture2D(tWat,vW.zx*.9-vec2(uT*.04,uT*.06)).xy-.5;nn+=wv*.035*rWet;
 // 雨つぶの波紋
 if(wDist<26.){for(int k=0;k<2;k++){vec2 rp=vW.xz*(k==0?2.2:3.1)+float(k)*7.3,ri=floor(rp);float rh=h21(ri+float(k)*31.);float tt=fract(uT*1.35+rh);vec2 rc=rp-ri-.5-(vec2(h21(ri+3.),h21(ri+8.))-.5)*.4;float rd=length(rc);float rg=sin((rd-tt*.42)*46.)*smoothstep(.09,.0,abs(rd-tt*.42))*(1.-tt);nn+=rc/max(rd,.02)*rg*.22*smoothstep(26.,10.,wDist)*(.3+.7*rPud);}}}
vec3 r_=vec3(-vT.y,0.,vT.x),t_=vec3(vT.x,0.,vT.y);vec3 Nw=transformDirectionByInverseViewMatrix(normalize(vNormal),viewMatrix);rN=normalize(Nw+r_*nn.x+t_*nn.y);
diffuseColor.rgb=c;wao*=mix(1.,.62,(1.-LM.a))*mix(1.,.015,tun);wSun=1.-smoothstep(.35,.7,tun);wlm=1.-tun;
wIrr=vec3(1.,.86,.66)*tun*7.4*uTun*(.72+.42*cos(s*.7854))*(1.-.25*pow(al/hw,2.));`,
  rough:'roughnessFactor=rR;',normal:'normal=normalize((viewMatrix*vec4(rN,0.)).xyz);',
  light:`reflectedLight.indirectSpecular*=mix(.42,1.,rWet);reflectedLight.directSpecular*=mix(.40,1.,rWet);
#ifdef REFL
if(uReflOn>.5&&rWet>.01){vec4 rc=uRM*vec4(vW,1.);vec2 ru=rc.xy/rc.w+vec2(dot(rN.xz,vec2(viewMatrix[0][0],viewMatrix[2][0])),0.)*.12;ru.y+=(rN.x*vT.x+rN.z*vT.y)*.10;
 float lod=mix(3.6,.6,rPud);vec3 rf=vec3(0.);float stp=mix(.030,.004,rPud);for(int i=-2;i<=2;i++)rf+=min(textureLod(tRefl,clamp(ru+vec2(0.,float(i)*stp),.002,.998),lod).rgb,vec3(12.));rf/=5.;
 float nv=max(dot(normalize(vViewPosition),normal),0.);float F=.02+.98*pow(1.-nv,5.);F=mix(F*.55+.012,F,rPud);reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,rf*F,rWet*smoothstep(0.,.04,min(min(rc.x/rc.w,1.-rc.x/rc.w),min(rc.y/rc.w,1.-rc.y/rc.w))));}
#endif
// トンネルの灯りの照り返し
if(tun>.3){float nv=max(dot(normalize(vViewPosition),normal),0.);reflectedLight.indirectSpecular+=vec3(1.,.84,.62)*uTun*tun*pow(1.-nv,4.)*(.35+.65*smoothstep(-.2,1.,cos(s*.7854)))*.38*exp(-pow((abs(lat)-3.4)/2.2,2.));}`});
 const vergeM=wmat(W,'verge',{roughness:1,metalness:0},gh(true));const chunk={low:120,mid:80,high:40,ultra:40}[q],st=q==='low'?2:1;W.roadChunks=[];
 const pt=(i,lat)=>[T.x[i]+T.rx[i]*lat,T.y[i]-lat*Math.tan(T.bank[i]),T.z[i]+T.rz[i]*lat];
 for(let a=0;a<n;a+=chunk){const e=Math.min(n,a+chunk),row=[];for(let i=a;i<e;i+=st)row.push(i);row.push(e);
  {const cols=5,p=[],nr=[],R=[],S=[],D=[],id=[];row.forEach((ii,r)=>{const i=ii%n,l=ex(i,-1),rr=ex(i,1),hw=T.width[i]/2;for(let c=0;c<cols;c++){const la=lerp(-l,rr,c/(cols-1)),v=pt(i,la);p.push(...v);const g=T.grade[i],b=Math.tan(T.bank[i]);const nx=-g*T.tx[i]+b*T.rx[i],nz=-g*T.tz[i]+b*T.rz[i],L=Math.hypot(nx,1,nz);nr.push(nx/L,1/L,nz/L);R.push(ii*ds,la,hw,T.curv[i]);S.push(tunV(i),T.line[i],brk[i],0);D.push(T.tx[i],T.tz[i]);if(r&&c<cols-1){const k=r*cols+c;id.push(k-cols,k-cols+1,k,k,k-cols+1,k+1);}}});
   const b=new THREE.BufferGeometry(),f=(k,x,s)=>b.setAttribute(k,new THREE.Float32BufferAttribute(x,s));f('position',p,3);f('normal',nr,3);f('aR',R,4);f('aS',S,4);f('aT',D,2);b.setIndex(id);b.computeBoundingSphere();const m=new THREE.Mesh(b,roadM);m.receiveShadow=true;m.name='road';m.userData.noRefl=true;root.add(m);W.roadChunks.push(m);}
  {const C=7,p=[],nr=[],G=[],id=[];let v=0;for(const sd of[-1,1]){let prev=-1;for(const ii of row){const i=ii%n;if((i>T.tunnel[0]&&i<T.tunnel[1])||(i>T.bridge[0]&&i<T.bridge[1])){prev=-1;continue;}const bar=sd<0?T.barL[i]:T.barR[i],e0=ex(i,sd),hw=T.width[i]/2,wd=clamp((bar-hw-7)/5,0,1);const lats=[e0,lerp(e0,bar,.33),lerp(e0,bar,.66),bar,bar+1.5,bar+4,bar+6.9,bar+7];const base=v;
    lats.forEach((l,c)=>{const q0=pt(i,l*sd);let y=q0[1];if(c>=5)y=H(q0[0],q0[2],o);if(c>0&&c<5)y-=.03;if(c===7)y-=1.6;p.push(q0[0],y,q0[2]);const g=T.grade[i],b=Math.tan(T.bank[i]),nx=-g*T.tx[i]+b*T.rx[i],nz=-g*T.tz[i]+b*T.rz[i];let sl=0;if(c>=5){const a1=p[(v-1)*3+1],dl=l-lats[c-1];sl=c<7?-(y-a1)/dl*sd:0;}const X=nx+sl*T.rx[i],Z=nz+sl*T.rz[i],L=Math.hypot(X,1,Z);nr.push(X/L,1/L,Z/L);G.push(l-bar,ii*ds,l-e0,wd);v++;});
    if(prev>=0)for(let c=0;c<C;c++){const k=base+c,j=prev+c;if(sd>0)id.push(j,j+1,k,k,j+1,k+1);else id.push(j,k,j+1,k,k+1,j+1);}prev=base;}}
   if(!id.length)continue;const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(p,3));b.setAttribute('normal',new THREE.Float32BufferAttribute(nr,3));b.setAttribute('aG',new THREE.Float32BufferAttribute(G,4));b.setIndex(id);b.computeBoundingSphere();const m=new THREE.Mesh(b,vergeM);m.receiveShadow=true;m.name='verge';m.userData.noRefl=true;root.add(m);}}
 // --- 海
 {const cell=q==='low'?40:24,x0=-2300,z0=-1500,X=Math.ceil(4600/cell),Z=Math.ceil(3600/cell);const p=[],d=[],id=[];const idx=new Int32Array((X+1)*(Z+1)).fill(-1),h=new Float32Array((X+1)*(Z+1));for(let j=0;j<=Z;j++)for(let i=0;i<=X;i++)h[j*(X+1)+i]=H(x0+i*cell,z0+j*cell);
  const vv=(i,j)=>{const k=j*(X+1)+i;if(idx[k]<0){idx[k]=p.length/3;p.push(x0+i*cell,0,z0+j*cell);d.push(-h[k]);}return idx[k];};for(let j=0;j<Z;j++)for(let i=0;i<X;i++){const k=j*(X+1)+i;if(Math.min(h[k],h[k+1],h[k+X+1],h[k+X+2])>1.5)continue;const a=vv(i,j),b=vv(i+1,j),c=vv(i,j+1),e=vv(i+1,j+1);id.push(a,c,b,b,c,e);}
  // 沖：大きな枠
  const F=11000,x1=x0+X*cell,z1=z0+Z*cell,add=(a,b,c,e)=>{const k=p.length/3;for(const[x,z]of[[a,b],[c,b],[a,e],[c,e]]){p.push(x,0,z);d.push(22);}id.push(k,k+2,k+1,k+1,k+2,k+3);};add(-F,z1,F,F);add(-F,-1500,x0,z1);add(x1,-300,F,z1);
  const b=new THREE.BufferGeometry();b.setAttribute('position',new THREE.Float32BufferAttribute(p,3));b.setAttribute('normal',new THREE.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));b.setAttribute('aD',new THREE.Float32BufferAttribute(d,1));b.setIndex(id);
  const seaM=wmat(W,'sea',{roughness:.12,metalness:0},{uniforms:{tWat:{value:Tx.wat.texture}},vp:'attribute float aD;varying float vD;',v:'vD=aD;',p:'uniform sampler2D tWat;varying float vD;vec3 sN;float sR;',
   color:`vec2 p=vW.xz;vec4 a=texture2D(tWat,p*.0125+vec2(uT*.010,uT*.014)),b=texture2D(tWat,p.yx*.034-vec2(uT*.021,-uT*.013)),e=texture2D(tWat,p*.13+vec2(-uT*.05,uT*.04)),g=texture2D(tWat,p*.0031+vec2(uT*.002,uT*.003));
float fd=smoothstep(60.,1500.,wDist);vec2 nn=(a.xy-.5)*.55+(b.xy-.5)*.42*(1.-fd*.4)+(e.xy-.5)*.34*(1.-smoothstep(30.,400.,wDist))+(g.xy-.5)*.42;nn*=mix(1.,.55,fd)*(1.+uWet*.4);sN=normalize(vec3(nn.x,1.,nn.y));
float dp=max(vD,0.);vec3 deep=vec3(.003,.030,.066),sh=vec3(.022,.150,.160);vec3 c=mix(vec3(.16,.21,.16),mix(deep,sh,exp(-dp*.20)),1.-exp(-dp*.85));c+=vec3(.0,.012,.012)*smoothstep(.45,.9,a.z);
float sw=sin(dp*2.6-uT*.9+a.w*7.)*.5+.5;float fo=smoothstep(2.2,.0,dp)*smoothstep(.40,.72,e.w*.55+b.w*.35+sw*.28);fo=max(fo,smoothstep(.45,.05,dp));float cap=smoothstep(.70,.84,g.w*.35+a.z*.42+b.z*.35)*smoothstep(.5,.72,e.w)*.7*(1.-smoothstep(900.,2600.,wDist));fo=clamp(max(fo*.9,cap),0.,1.);
c=mix(c,vec3(.62,.66,.66),fo);diffuseColor.rgb=c*mix(vec3(1.),vec3(.6,.62,.62),uWet);sR=mix(mix(.10,.26,fd),.8,fo);`,
   rough:'roughnessFactor=sR;',normal:'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);'});
  const m=new THREE.Mesh(b,seaM);m.frustumCulled=false;m.receiveShadow=q!=='low';m.name='sea';m.matrixAutoUpdate=false;root.add(m);}
 return{tiles};}
// 光の地図：街灯の明るさ(rgb)と、木の下の暗さ(a) を真上から焼く
export function bakeLightMap(W,lamps,trees){const{renderer,q}=W,w=q==='low'?1024:2048,h=q==='low'?600:1200,[X,Z]=[-1050,-1020];const rt=new THREE.WebGLRenderTarget(w,h,{depthBuffer:false,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
 const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
 const mk=(L,fs,o)=>{const gg=g.clone(),a=new Float32Array(L.length*4),b=new Float32Array(L.length*4);L.forEach((l,i)=>{a.set([l.x,l.z,l.r,l.r2||l.r],i*4);b.set([...(l.c||[0,0,0]),l.a||0],i*4);});gg.setAttribute('a',new THREE.InstancedBufferAttribute(a,4));gg.setAttribute('b',new THREE.InstancedBufferAttribute(b,4));gg.instanceCount=L.length;
  const m=new THREE.Mesh(gg,new THREE.ShaderMaterial({vertexShader:`attribute vec4 a,b;varying vec2 u;varying vec4 c;void main(){u=position.xy;c=b;float k=cos(b.w),s=sin(b.w);vec2 p=position.xy*a.zw;p=vec2(p.x*k+p.y*s,-p.x*s+p.y*k);vec2 q=(a.xy+p-vec2(${X}.,${Z}.))/vec2(2048.,1200.);gl_Position=vec4(q*2.-1.,0.,1.);}`,fragmentShader:'varying vec2 u;varying vec4 c;void main(){float r=length(u);'+fs+'}',depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,toneMapped:false,side:THREE.DoubleSide,...o}));m.frustumCulled=false;return m;};
 const s=new THREE.Scene(),C=THREE;if(lamps.length)s.add(mk(lamps,'float k=pow(max(0.,1.-r),1.6)*.75+.25*max(0.,1.-r*r*4.);gl_FragColor=vec4(c.rgb/24.*k,1.);',{blendSrc:C.OneFactor,blendDst:C.OneFactor,blendSrcAlpha:C.ZeroFactor,blendDstAlpha:C.OneFactor}));
 if(trees.length)s.add(mk(trees,'float k=smoothstep(1.,.15,r)*.55;gl_FragColor=vec4(0.,0.,0.,1.-k);',{blendSrc:C.ZeroFactor,blendDst:C.OneFactor,blendSrcAlpha:C.ZeroFactor,blendDstAlpha:C.SrcAlphaFactor}));
 const old=renderer.getRenderTarget(),cc=new THREE.Color();renderer.getClearColor(cc);const ca=renderer.getClearAlpha();renderer.setRenderTarget(rt);renderer.setClearColor(0,1);renderer.clear();const ac=renderer.autoClear;renderer.autoClear=false;renderer.render(s,new THREE.Camera());renderer.autoClear=ac;renderer.setRenderTarget(old);renderer.setClearColor(cc,ca);s.traverse(m=>{m.geometry?.dispose();m.material?.dispose();});g.dispose();
 W.U.tLM.value=rt.texture;return rt;}
