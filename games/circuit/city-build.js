// 建物：地図の位置・向き・高さの箱に、窓・屋上の設備・看板をつける。窓の灯りはシェーダーで（遠くは平均の色へなめらかに変える）
import * as THREE from './three.js';
import {clamp,wmat} from './world-lib.js';
import {Geo,hash} from './city-lib.js';
import {ADS} from './city-signs.js';
const F=Float32Array,I8=Int8Array,U8=Uint8Array;
// aB=[種,型,灯りの割合,kind]。kind 0=窓の壁 1=屋上 2=塗り(型=光る強さ) 3=看板の絵(型=光る強さ)
const geo=()=>new Geo([['position',3,F],['normal',4,I8,1],['aU',2,F],['aB',4,U8],['aC',4,U8,1]],4096);
// 窓の型：[横の間隔 m, 階の高さ m]
const ST=[[3.2,3.8],[1.6,4.0],[2.3,3.3],[3.6,3.0],[3.4,3.4],[1.9,3.8]];
const WALLC=[[.52,.50,.46],[.42,.40,.37],[.60,.58,.54],[.36,.33,.30],[.48,.43,.36],[.30,.22,.18],[.40,.27,.20],[.55,.53,.52],[.27,.28,.30],[.63,.60,.55],[.44,.46,.47],[.50,.40,.30]];
export function createBuildings(W,data,ways,extra){const{T,q}=W,low=q==='low',n=T.n,lit=[];const q0={};
 // 道の近くを探す升目（走る道 6m ごと・ほかの高速 7m ごと）
 const C=48,G=new Map(),gk=(x,z)=>(Math.floor(x/C)+64)*256+Math.floor(z/C)+128,put=o=>{const k=gk(o.x,o.z);(G.get(k)||G.set(k,[]).get(k)).push(o);};
 const ZN=extra.Z;for(let i=0;i<n;i+=3){if(!ZN){put({x:T.x[i],z:T.z[i],r:10.6,y:T.y[i],m:1});continue;}if(ZN.sec[i]===2&&ZN.sec[(i+4)%n]===2&&ZN.sec[(i-4+n)%n]===2)continue;const o=ZN.op[i];for(const l of o>15?[0,o/2,o]:[0,o])put({x:T.x[i]+T.rx[i]*l,z:T.z[i]+T.rz[i]*l,r:7.9,y:T.y[i],m:1});}for(const w of ways)for(const s of w.S)if(!s.dead)put({x:s.x,z:s.z,r:Math.max(s.l,s.r)+1.6,y:s.y,m:0});
 // 建物が道にかかる分だけ、いちばん少なく済む側を削る。小さく残るなら床より低くする
 const cut=b=>{const c=Math.cos(b.a),s=Math.sin(b.a),R=Math.hypot(b.w,b.d)/2+12;for(let pass=0;pass<3;pass++){let hit=false;for(let gx=Math.floor((b.x-R)/C);gx<=Math.floor((b.x+R)/C);gx++)for(let gz=Math.floor((b.z-R)/C);gz<=Math.floor((b.z+R)/C);gz++){const l=G.get((gx+64)*256+gz+128);if(l)for(const o of l){if(b.h<o.y-3.4)continue;const dx=o.x-b.x,dz=o.z-b.z,u=dx*c+dz*s,v=-dx*s+dz*c,pu=b.w/2+o.r-Math.abs(u),pv=b.d/2+o.r-Math.abs(v);if(pu<=0||pv<=0)continue;hit=true;
    if(Math.min(pu/b.w,pv/b.d)>.72||pu/b.w<pv/b.d&&b.w-pu<4.5||pu/b.w>=pv/b.d&&b.d-pv<4.5){const h=o.y-3.8;if(h<4)return false;b.h=h;b.low=1;continue;}
    if(pu/b.w<pv/b.d){const m=u>0?-pu/2:pu/2;b.w-=pu;b.x+=c*m;b.z+=s*m;}else{const m=v>0?-pv/2:pv/2;b.d-=pv;b.x+=-s*m;b.z+=c*m;}}}if(!hit)break;}return b.w>3&&b.d>3;};
 // ほかの高速の陰になる看板は付けない
 const hidden=(x,z,y)=>{for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const l=G.get((Math.floor(x/C)+a+64)*256+Math.floor(z/C)+b+128);if(l)for(const o of l)if(!o.m&&Math.abs(o.y-y)<8&&Math.hypot(o.x-x,o.z-z)<26)return true;}return false;};
 const cells=new Map(),cs={low:420,mid:340,high:300,ultra:300}[q],cell=(x,z,tall)=>{const s=tall?1000:cs,k=(tall?'T':'N')+Math.floor(x/s)+','+Math.floor(z/s);return cells.get(k)||cells.set(k,geo()).get(k);};
 let g,cr=.5,cg=.5,cb=.5,B0=0,B1=0,B2=0,B3=0;const col=(c,k=1)=>{cr=Math.sqrt(clamp(c[0]*k,0,1))*255;cg=Math.sqrt(clamp(c[1]*k,0,1))*255;cb=Math.sqrt(clamp(c[2]*k,0,1))*255;},bb=(a,b,c,d)=>{B0=a;B1=b;B2=c;B3=d;};
 const wall=(x0,z0,x1,z1,y0,y1,nx,nz,u,v,v0=0)=>{const a=g.v(x0,y0,z0,nx*127,0,nz*127,0,0,v0,B0,B1,B2,B3,cr,cg,cb,255),b=g.v(x1,y0,z1,nx*127,0,nz*127,0,u,v0,B0,B1,B2,B3,cr,cg,cb,255),c=g.v(x1,y1,z1,nx*127,0,nz*127,0,u,v,B0,B1,B2,B3,cr,cg,cb,255),d=g.v(x0,y1,z0,nx*127,0,nz*127,0,0,v,B0,B1,B2,B3,cr,cg,cb,255);g.q(a,b,c,d);};
 // 箱の枠：中心・向き。局所 (u,v) → 世界
 let X=0,Z=0,c=1,s=0;const wx=(u,v)=>X+c*u-s*v,wz=(u,v)=>Z+s*u+c*v;
 const side=(k,w,d,y0,y1,u,v,v0)=>{const a=w/2,b=d/2;if(k===0)wall(wx(-a,b),wz(-a,b),wx(a,b),wz(a,b),y0,y1,-s,c,u,v,v0);else if(k===1)wall(wx(a,-b),wz(a,-b),wx(-a,-b),wz(-a,-b),y0,y1,s,-c,u,v,v0);else if(k===2)wall(wx(a,b),wz(a,b),wx(a,-b),wz(a,-b),y0,y1,c,s,u,v,v0);else wall(wx(-a,-b),wz(-a,-b),wx(-a,b),wz(-a,b),y0,y1,-c,-s,u,v,v0);};
 const roof=(w,d,y)=>{const a=w/2,b=d/2,V=(u,v)=>g.v(wx(u,v),y,wz(u,v),0,127,0,0,u,v,B0,B1,B2,B3,cr,cg,cb,255);g.q(V(-a,b),V(a,b),V(a,-b),V(-a,-b));};
 const box=(u,v,w,d,y0,y1)=>{const x=X,z=Z;X=wx(u,v);Z=wz(u,v);for(let k=0;k<4;k++)side(k,w,d,y0,y1,k<2?w:d,y1-y0);roof(w,d,y1);X=x;Z=z;};
 // 看板 1 枚：中心 (u,v)・外向き法線 (nu,nv)・幅・高さ
 const sign=(u,v,nu,nv,w,h,y,t,e,x0=0,x1=1)=>{const a=ADS.uv(t),tu=nv,tv=-nu,p=k=>[u+tu*k*w/2,v+tv*k*w/2],A=p(-1),B=p(1),nx=c*nu-s*nv,nz=s*nu+c*nv;bb(0,e,0,3);const V=(P,yy,uu,vv)=>g.v(wx(...P),yy,wz(...P),nx*127,0,nz*127,0,uu,vv,B0,B1,B2,B3,255,255,255,255);const U0=a[0]+(a[2]-a[0])*x0,U1=a[0]+(a[2]-a[0])*x1;g.q(V(A,y,U0,a[1]),V(B,y,U1,a[1]),V(B,y+h,U1,a[3]),V(A,y+h,U0,a[3]));};
 let cnt=0,signs=0,mn=0,mx=0;const boxes=[];
 const add=(x,z,w,d,deg,h,id,fill)=>{const b={x,z,w,d,a:deg*Math.PI/180,h};if(extra.keep(b))return;if(!cut(b))return;cnt++;({x,z,w,d,h}=b);boxes.push(b);mn=Math.min(w,d);mx=Math.max(w,d);X=x;Z=z;c=Math.cos(b.a);s=Math.sin(b.a);const r=i=>hash(id*17+i),A=w*d;
  const k=fill?-1:T.nearest(x,z,150),dist=k<0?999:Math.hypot(T.x[k]-x,T.z[k]-z)-mx*.35,near=dist<(low?45:85),tall=h>46;g=cell(x,z,tall);
  let st=h>75?(r(1)<.5?1:r(1)<.8?5:0):h>30?(r(1)<.30?0:r(1)<.48?5:r(1)<.62?1:r(1)<.80&&mn<22?3:2):h>11?(r(1)<.50?2:r(1)<.74?3:r(1)<.9?0:5):(r(1)<.7?2:4);if(A>2600&&h<40)st=r(1)<.5?4:0;
  const wc=WALLC[Math.floor(r(2)*WALLC.length)],kk=.5+.42*r(3);const gc_=[.16+.1*r(4),.21+.08*r(4),.25+.08*r(5)];const lp=[125,120,125,140,50,115][st]*(.5+1.1*r(6))*(fill?.8:1),seed=Math.floor(r(7)*255);
  const blank=h>11&&mn<15&&mx/mn>1.35&&st!==3&&st!==1&&r(8)<.75,par=near&&!low?.9:0;const fh=ST[st][1];
  const body=(w,d,y0,y1,v0,det)=>{const fl=Math.max(1,Math.round((y1-Math.max(0,y0))/fh)),top=y1-par;
   for(let k=0;k<4;k++){const W_=k<2?w:d,long=(k<2)===(w>=d);let t=st;if(blank&&long)t=4;if(st===3&&!long)t=4;const p2=ST[t],nu=Math.max(1,Math.round(W_/p2[0])),fv=t===st?fl:Math.max(1,Math.round((y1-Math.max(0,y0))/p2[1]));col(st===1?gc_:wc,st===1?1:kk);bb((seed+k*61)%256,t,t===4?lp*.5:lp,0);side(k,w,d,y0,y1,nu,v0+fv,v0);
    // 近くの建物の出っぱり：ベランダ・帯・室外機
    const o=k===0?[0,1]:k===1?[0,-1]:k===2?[1,0]:[-1,0];if(det&&((c*o[0]-s*o[1])*fdx+(s*o[0]+c*o[1])*fdz)/fdl>-.25){const hu=w/2,hv=d/2,H=(y1-Math.max(0,y0))/fv,b0=Math.max(0,y0);const slab=(y,out,th,sh,cc,ck)=>{col(cc,ck);bb(0,0,0,2);const a=o[0]?out:W_-sh,b=o[0]?W_-sh:out;box(o[0]*(hu+out/2),o[1]*(hv+out/2),a,b,y,y+th);};
     if(t===3){for(let f=1;f<fv;f++){slab(b0+f*H-.12,1.15,.14,.5,wc,kk*.9);if(f<14){col(wc,kk*(r(90)<.5?1:.6));bb(0,0,0,2);const q=[o[0]*(hu+1.1),o[1]*(hv+1.1)];box(q[0],q[1],o[0]?.08:W_-.5,o[0]?W_-.5:.08,b0+f*H,b0+f*H+1.02);}}}
     else if(t===0||t===5&&r(91)<.5){for(let f=1;f<=fv;f++)slab(b0+f*H-.16,.18,.30,0,wc,kk*1.05);}
     else if(t===2||t===4){const m=Math.min(10,fv);for(let f=1;f<m;f++){if(r(100+f+k*20)<.55){const u=(Math.floor(r(120+f+k*9)*nu)+.12)/nu-.5;col([.6,.61,.6],.7+.4*r(140+f));bb(0,0,0,2);const e=u*W_*.94;box(o[0]*(hu+.2)+(o[0]?0:e),o[1]*(hv+.2)+(o[0]?e:0),o[0]?.4:.85,o[0]?.85:.4,b0+f*H+.15,b0+f*H+.75);}}if(r(92+k)<.5){col([.45,.44,.42]);bb(0,0,0,2);const e=(r(96+k)-.5)*W_*.9;box(o[0]*(hu+.09)+(o[0]?0:e),o[1]*(hv+.09)+(o[0]?e:0),.18,.18,0,y1);}}}}
   bb(seed,0,0,1);roof(w,d,top);if(par){col(wc,kk*.8);bb(0,0,0,2);const a=w/2,e=d/2;wall(wx(a,e),wz(a,e),wx(-a,e),wz(-a,e),top,y1,s,-c,w,.9);wall(wx(-a,-e),wz(-a,-e),wx(a,-e),wz(a,-e),top,y1,-s,c,w,.9);wall(wx(a,-e),wz(a,-e),wx(a,e),wz(a,e),top,y1,-c,-s,d,.9);wall(wx(-a,e),wz(-a,e),wx(-a,-e),wz(-a,-e),top,y1,c,s,d,.9);}return v0+fl;};
  const det=!low&&!b.low&&dist<{mid:42,high:60,ultra:85}[q],fdx=k<0?0:T.x[k]-x,fdz=k<0?0:T.z[k]-z,fdl=Math.hypot(fdx,fdz)||1,top=h-par;
  // 日照の決まりで上の階が引っこんだ形
  let lo=null;const use=o=>{[X,Z,w,d,h]=o;},stp=!b.low&&h>13&&h<62&&mn>7&&r(18)<.38;if(stp){const nf=1+Math.floor(r(19)*3),h1=h-nf*fh,al=d>=w,k2=.62+.2*r(21),sg=r(22)<.5?-1:1,v=body(w,d,-.5,h1,0,det),x_=X,z_=Z,ow=w,od=d;if(al){const e=d*(1-k2)/2*sg;d*=k2;X=wx(0,e);Z=wz(0,e);}else{const e=w*(1-k2)/2*sg;w*=k2;X=wx(e,0);Z=wz(e,0);}lo=[x_,z_,ow,od,h1];body(w,d,h1-par,h,v,false);}
  else body(w,d,-.5,h,0,det);
  // 屋上：階段の小屋・水のタンク・空調
  if(!fill&&mn>6&&h>9&&(!low||dist<200)){col(wc,kk*.9);bb(0,0,0,2);const pw2=Math.min(mn*.42,6+r(9)*6),px=(r(10)-.5)*(w-pw2)*.7,pz=(r(11)-.5)*(d-pw2)*.7,ph=h>60?5+r(12)*6:2.6+r(12)*1.6;box(px,pz,pw2,pw2*(.7+.5*r(13)),top,top+ph);
   if(near&&!low){col([.62,.64,.62]);const tx=-px*.9,tz=-pz*.9;if(r(14)<.5&&mn>8){box(tx,tz,2.4,2.4,top+1.4,top+3.6);col([.3,.3,.3]);box(tx,tz,2.6,.2,top,top+1.4);}const m=Math.min(6,Math.floor(A/60));for(let i=0;i<m;i++){col([.5,.51,.5],.7+.5*r(20+i));box((r(30+i)-.5)*(w-3),(r(40+i)-.5)*(d-3),1.1+r(50+i)*1.4,.9,top,top+1.1+r(60+i)*.8);}
    if(r(15)<.35){col([.5,.12,.08]);box(px,pz,.14,.14,top+ph,top+ph+4+r(16)*5);}}}
  if(h>100&&mn>16){col([.3,.33,.36]);bb(seed,1,lp,0);const u=w*.7,v=d*.7;for(let k=0;k<4;k++)side(k,u,v,h,h+h*.05,Math.round((k<2?u:v)/1.6),2);bb(0,0,0,1);roof(u,v,h*1.05);if(r(17)<.6){col([1,.93,.8]);bb(0,60,0,2);for(let k=0;k<4;k++)side(k,w+.3,d+.3,h-1.3,h-.5,1,1);}}
  if(h>58&&lit.length<900){const a=w/2-.5,b2=d/2-.5,y=h+(h>100&&mn>16?h*.05:0)+1;lit.push([wx(a,b2),y,wz(a,b2)]);lit.push([wx(-a,-b2),y,wz(-a,-b2)]);if(h>110){lit.push([wx(a,b2),h*.55,wz(a,b2)]);lit.push([wx(-a,-b2),h*.55,wz(-a,-b2)]);}}
  // 看板：道に近い建物だけ
  if(k>=0&&dist<70&&h>8&&!b.low){const dx=T.x[k]-x,dz=T.z[k]-z,du=dx*c+dz*s,dv=-dx*s+dz*c,ry=T.y[k],z0=T.s?k*T.ds:0,busy=extra.busy(z0);
   const fu=Math.abs(du)/w>Math.abs(dv)/d,nu=fu?Math.sign(du):0,nv=fu?0:Math.sign(dv),FW=fu?d:w;
   const up=[X,Z,w,d,h];if(lo)use(lo);// 上の階が引っこんだ建物は、下の箱に看板をつける
   // 袖の看板（壁から突き出す縦長）。走る向きから見えるように、道に直角の面へ
   const tan=[T.tx[k]*c+T.tz[k]*s,-T.tx[k]*s+T.tz[k]*c];
   if(r(70)<busy*.95&&h>ry+3&&mn>5){const t=ADS.tall(r(71)),hh=Math.min(h-ry+2,5+r(72)*7),ww=hh*.25,y=Math.max(4,Math.min(h-hh-.4,ry-2+r(73)*Math.max(0,h-hh-ry)));const e=(r(74)<.5?-1:1)*(FW/2-ww*.6-.2),o=(fu?w:d)/2+ww/2+.25;const U0=fu?nu*o:e,V0=fu?e:nv*o;const px=wx(U0,V0),pz=wz(U0,V0),k2=T.nearest(px,pz,40);if(k2<0||Math.hypot(T.x[k2]-px,T.z[k2]-pz)>11+ww/2){const e2=90+r(75)*90;if(fu){sign(U0,V0+.16,0,1,ww,hh,y,t,e2);sign(U0,V0-.16,0,-1,ww,hh,y,t,e2);}else{sign(U0+.16,V0,1,0,ww,hh,y,t,e2);sign(U0-.16,V0,-1,0,ww,hh,y,t,e2);}col([.12,.12,.13]);bb(0,0,0,2);const x_=X,z_=Z;box(U0,V0,fu?ww+.12:.26,fu?.26:ww+.12,y-.1,y+hh+.1);X=x_;Z=z_;signs++;}}
   // 屋上の大きな看板：走ってくる向きへ
   if(r(80)<busy*.55&&up[4]>ry-3&&up[4]<ry+34&&mn>8&&FW>8){use(up);const alongU=Math.abs(tan[0])>Math.abs(tan[1]),nu2=alongU?-Math.sign(tan[0]):0,nv2=alongU?0:-Math.sign(tan[1]);const w2=Math.min((alongU?d:w)-.6,14),h2=w2*.5;const both=r(81)<.5;const sg=(a,b,W2)=>{const H2=W2*.5,t=ADS.wide(r(82)+a*.31),hu=a*(w/2-.35),hv=b*(d/2-.35);sign(hu+a*.16,hv+b*.16,a,b,W2,H2,h+1.0,t,80+r(83)*80);col([.10,.10,.11]);bb(0,0,0,2);box(hu,hv,a?.24:W2+.2,a?W2+.2:.24,h+.9,h+H2+1.1);const st2=W2/2-.5;for(const e of[-st2,0,st2])box(hu+(a?0:e),hv+(a?e:0),.18,.18,top,h+1);};sg(nu2,nv2,w2);if(both&&(fu?d:w)>8)sg(nu,nv,Math.min(FW-.6,14));signs++;}
   // 壁の看板
   else if(r(84)<busy*.45&&h>ry+7&&FW>7){const w2=Math.min(FW-1.2,9+r(85)*4),h2=w2*.5,y=clamp(ry+1+r(86)*6,3,h-h2-.6);if(!hidden(wx(nu*w/2,nv*d/2),wz(nu*w/2,nv*d/2),y+h2/2))sign(nu*(w/2+.22),nv*(d/2+.22),nu,nv,w2,h2,y,ADS.wide(r(87)),70+r(88)*70);signs++;}}};
 for(let i=0,k=0;i<data.length;i+=7,k++)add(data[i],data[i+1],data[i+2],data[i+3],data[i+4],data[i+5],k,false);
 const real=cnt;for(let i=0;i<extra.fill.length;i+=6)add(extra.fill[i],extra.fill[i+1],extra.fill[i+2],extra.fill[i+3],extra.fill[i+4],extra.fill[i+5],90000+i,true);
 // 塔など（同じ箱で作る）
 extra.towers?.({setCell:(x,z)=>{g=cell(x,z,true);X=x;Z=z;},rot:a=>{c=Math.cos(a);s=Math.sin(a);},col,bb,box,side,roof,raw:(p,nr,uv)=>g.v(...p,nr[0]*127,nr[1]*127,nr[2]*127,0,...uv,B0,B1,B2,B3,cr,cg,cb,255),geo:()=>g});
 const HQ=q==='high'||q==='ultra';
 const M=wmat(W,'cbld',{roughness:.8},{uniforms:{tAd:{value:ADS.tex(W)}},vp:'attribute vec2 aU;attribute vec4 aB,aC;varying vec2 vU;varying vec4 vB;varying vec3 vC,vNo;',v:'vU=aU;vB=aB;vC=aC.rgb*aC.rgb;vNo=normal;',
  p:(HQ?'#define HQ\n':'')+(low?'':'#define PAR\n')+`uniform sampler2D tAd;varying vec2 vU;varying vec4 vB;varying vec3 vC,vNo;float bR,bM;vec3 bE,bN;
float bx(float f,float a,float b,float w){return clamp((f-a)/w+.5,0.,1.)*clamp((b-f)/w+.5,0.,1.);}
vec3 lcol(float h,float st){vec3 a=st>2.5&&st<3.5?mix(vec3(1.,.66,.34),vec3(1.,.86,.66),step(.55,h)):(h<.36?vec3(1.,.80,.54):h<.72?vec3(1.,.92,.78):vec3(.82,.94,1.));return mix(a,vec3(1.,.60,.26),step(.93,h));}`,
  color:`float K=floor(vB.w+.5),sty=floor(vB.y+.5);vec3 N0=normalize(vNo);bN=N0;bE=vec3(0.);bM=0.;bR=.85;vec3 c=vC;vec2 fw=max(fwidth(vU),vec2(1e-4));float sd=floor(vB.x+.5);vec4 nz=texture2D(tNoise,vec2(dot(vW.xz,vec2(.7,.71))*.021,vW.y*.013)),nd=texture2D(tNoise,vec2(dot(vW.xz,vec2(.7,.71))*.19,vW.y*.02));
if(K==0.){vec2 uv=vU,ce=floor(uv),f=uv-ce;vec2 sz=sty==0.?vec2(3.2,3.8):sty==1.?vec2(1.6,4.):sty==2.?vec2(2.3,3.3):sty==3.?vec2(3.6,3.):sty==4.?vec2(3.4,3.4):vec2(1.9,3.8);
 vec4 wr=sty==0.?vec4(-.01,1.01,.30,.80):sty==1.?vec4(.03,.97,.16,.97):sty==2.?(sd<90.?vec4(.12,.88,.32,.76):sd<170.?vec4(.27,.73,.30,.78):vec4(.06,.94,.36,.74)):sty==3.?vec4(.02,.98,.36,.93):sty==4.?vec4(.36,.62,.36,.70):vec4(.20,.80,.12,.86);
 if(sty==4.&&h21(vec2(sd,floor(ce.x)))<.62)wr=vec4(2.);
 float lod=max(fw.x*.9,fw.y),mi=smoothstep(.30,.85,lod);float in0=bx(f.x,wr.x,wr.y,fw.x)*bx(f.y,wr.z,wr.w,fw.y);c*=.80+.35*nz.r;c*=1.-.16*smoothstep(.5,.85,nd.g);
 vec3 D=vW-uCam;vec3 Tn=vec3(N0.z,0.,-N0.x);vec3 dl=vec3(dot(D,Tn),D.y,-dot(D,N0));dl.z=max(dl.z,.05*wDist+.01);vec2 fg=f;float dep=sty==3.?1.15:sty==1.?.06:sty==4.?.12:.26,rev=0.;
#ifdef PAR
 if(wDist<220.&&wr.x<1.5){vec2 of=dl.xy/dl.z*dep/sz;fg=f+of;float ing=sty==0.?bx(fg.y,wr.z,wr.w,fw.y):sty==3.?bx(fg.y,wr.z-.36,wr.w,fw.y):bx(fg.x,wr.x,wr.y,fw.x)*bx(fg.y,wr.z,wr.w,fw.y);rev=(1.-ing)*(1.-smoothstep(120.,220.,wDist));}
#endif
 float gl=in0*(1.-rev);vec2 gc=ce;vec2 gu=uv;
 if(sty==3.){float u2=f.x;if(rev<.5){u2=fg.x;gc.x+=floor(u2);u2=fract(u2);}gl*=bx(u2,.10,.86,fw.x)*1.;}
 // 桟
 float mu=0.;vec2 gg=fract(uv+(fg-f));if(sty==0.)mu=max(cov(gg.x-.5,.03),max(cov(gg.x,.05),cov(gg.x-1.,.05)));else if(sty==2.||sty==5.)mu=max(cov(gg.x-.5,.035),cov(gg.y-.62,.02)*step(sty,3.));else if(sty==3.)mu=cov(gg.x-.48,.05);gl*=1.-mu*(1.-mi);
 // 灯り：階ごとのまとまり＋部屋ごと。遠いほど大きなまとまりにして、ちらつかせない
 float p=vB.z/255.;float zone=sty==0.||sty==1.||sty==5.?3.:1.;float lv=clamp(log2(max(lod*2.2,1.)),0.,4.),l0=floor(lv),lf=lv-l0;float Lm=0.;vec3 Lc=vec3(0.);
 for(int k=0;k<2;k++){float s2=exp2(l0+float(k));vec2 cc=floor(vec2(gc.x/(zone*s2),gc.y/s2));float flr=h21(vec2(cc.y+sd*1.7,sd*3.1));float hh=h21(cc+vec2(sd*7.3,sd*2.9)),pp=p*(zone>2.?mix(.35,1.9,step(.55,flr)):1.);float on=step(hh,pp);float br=h21(cc+sd+17.);br=.22+1.2*br*br;float amp=pow(.62,l0+float(k));float wv=k==0?1.-lf:lf;vec3 cl=lcol(h21(vec2(sd,3.)+floor(cc*.5)*(zone>2.?0.:1.)),sty);Lc+=wv*cl*mix(p*.85,on*br,amp);}
 vec3 room=Lc;
#ifdef HQ
 // 部屋の中：天井の灯りと奥の壁
 if(wDist<130.&&dl.z>.01&&sty!=4.){vec3 rd=vec3(dl.xy/sz,dl.z/5.);vec2 p0=gg;vec3 iv=1./max(abs(rd),vec3(1e-3));float tx=(rd.x>0.?1.-p0.x:p0.x)*iv.x,ty=(rd.y>0.?1.-p0.y:p0.y)*iv.y,tz=iv.z,t=min(min(tx,ty),tz);vec3 h=vec3(p0,0.)+rd*t;float sh=t==tz?.62+.25*h.y:(t==ty?(rd.y>0.?1.1+3.2*bx(fract(h.x*zone*.67+.5),.38,.62,.06)*step(.15,h.z)*step(h.z,.85):.30):.55);float cur=step(.62,h21(gc+sd*5.));sh=mix(sh,.55+.25*sin(p0.x*70.)*.4,cur*step(1.5,sty)*step(sty,3.5));room*=mix(sh,.8,smoothstep(70.,130.,wDist));}else
#endif
 {float bh=h21(gc+sd*3.);room*=mix((.55+.75*gg.y)*mix(1.,.45,step(1.-bh*bh*.8,(gg.y-wr.z)/(wr.w-wr.z))),.85,mi);}
 float mean=(wr.y-wr.x)*(wr.w-wr.z)*(sty==3.?.70:.92);if(wr.x>1.5)mean=0.;float g2=mix(gl,mean,mi*step(wr.x,1.5));
 vec3 gcv=mix(vec3(.018,.022,.026),vec3(.09,.09,.085),step(.6,h21(gc+sd*5.))*step(1.5,sty)*.6);if(sty==1.)gcv=vC*.35;
 vec3 wl=c;if(sty==3.){float rl=bx(f.y,.0,.36,fw.y);wl=mix(c*.62,c,rl);wl*=1.-.4*cov(f.y-.37,.03);wl=mix(wl,vec3(.12),rev*0.);}if(sty==0.||sty==5.)wl*=1.-.25*cov(f.y,.03);if(sty==5.)wl*=1.-.2*cov(f.x,.06);if(sty==1.)wl=mix(vC*.6,vec3(.05),.5);
 wl=mix(wl,wl*.45,rev*in0);c=mix(wl,gcv,g2);
 bR=mix(bR,sty==1.?.07:.10,g2);bM=sty==1.?.75*g2:0.;if(sty==1.)c=mix(c,vC*1.3,g2);vec2 tl=(vec2(h21(gc+sd),h21(gc+sd+9.))-.5)*.035*(1.-mi);bN=normalize(N0+(Tn*tl.x+vec3(0.,tl.y,0.))*g2);
 bE=room*g2*uNight*1.5;if(sty==3.)bE+=vec3(1.,.72,.42)*uNight*.10*in0*(1.-g2)*step(h21(gc.yy+sd),.8);
 // 外階段の灯り（階ごとに 1 つ）
 if((sty==2.||sty==4.)&&h21(vec2(ce.x+sd*2.,sd))>.86){float sl=bx(f.x,.40,.60,fw.x*1.)*bx(f.y,.74,.86,fw.y);bE+=vec3(.85,1.,.92)*uNight*mix(sl*2.6,.06,mi);}
 // 1 階の店
 if(vW.y<4.6&&uv.y<1.3){float sh=h21(vec2(floor(uv.x/2.),sd));vec3 sc=.55+.45*cos(6.28*(sh+vec3(0.,.33,.67)));float gb=bx(vW.y,.4,2.7,.1),sb=bx(vW.y,3.0,3.9,.1);float o=step(sh,.78);c=mix(c,vec3(.05),gb);bE=mix(bE,(vec3(1.,.88,.68)*1.5*gb+sc*1.8*sb)*o*uNight,max(gb,sb));}
}else if(K==1.){c=vec3(.23,.235,.225)*(.6+.7*nz.r)*(.8+.4*nd.b);vec2 rp=abs(fract(vU*.33)-.5);c*=1.-.15*step(.47,max(rp.x,rp.y));bR=mix(.92,.35,uWet*smoothstep(.45,.65,nz.g));wlm=0.;}
else if(K==2.){c*=.85+.3*nz.r;bE=vC*vB.y*.05*uNight;bR=.7;}
else{vec4 ad=texture2D(tAd,vU);c=ad.rgb*ad.rgb;bE=c*vB.y/255.*(uNight*${(3.6*(W.cs.adGlow??1)).toFixed(1)});c*=.75;bR=.45;}
diffuseColor.rgb=c;float hg=max(vW.y,0.);wao*=K==1.?1.:.55+.45*smoothstep(0.,16.,hg);wlm*=exp(-hg*.10)*(K==0.?.9:.5);
// 町の灯りの照り返し：地面から・高架から（LM.a）
vec3 cg=vec3(1.,.70,.42);wIrr=uLamp*(cg*(.10+.62*exp(-hg*.06))*(N0.y>.5?.35:1.)+vec3(1.,.74,.46)*LM.a*1.5*smoothstep(3.,11.,hg)*smoothstep(38.,13.,hg)*(N0.y>.5?.5:1.));`,
  rough:'roughnessFactor=bR;',metal:'metalnessFactor=bM;',normal:'normal=normalize((viewMatrix*vec4(bN,0.)).xyz);',emis:'totalEmissiveRadiance+=bE;'});
 const meshes=[];for(const[k,o]of cells){if(!o.n)continue;const m=new THREE.Mesh(o.build(),M);m.name='bld_'+k;m.castShadow=true;m.receiveShadow=true;m.matrixAutoUpdate=false;m.userData.tall=k[0]==='T';W.root.add(m);meshes.push(m);}
 return{meshes,lit,count:real,signs,boxes,M};}
