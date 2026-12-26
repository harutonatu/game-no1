// 人工物：レール・壁・柵・看板・街灯・ゲート・ピット・観客席・トンネル・橋・町・灯台・風車・ヨット。銘柄はすべて架空
import * as THREE from './three.js';
import {V3,clamp,lerp,sstep,rng,wmat,Builder,canvas} from './world-lib.js';
import {CAPE} from './world-ground.js';
const ADS=[['MINAKAZE OIL','#0b3a6e','#fff','#f2b705','wave'],['TORIDE TYRES','#111','#ffd21f','#ffd21f','bar'],['HAYATE BRAKES','#c4161c','#fff','#fff','slash'],['しおさい珈琲','#f4efe2','#5a3218','#5a3218','sun'],['TSUMUJI AUDIO','#1c1c28','#5fe0d0','#e54b8c','bars'],['蒼岬ソーダ','#e9f7fb','#0a7fa8','#0a7fa8','sun'],['KAGEROU MOTORS','#f5f5f5','#1a1a1a','#d8232a','slash'],['ISHIZUCHI 工具','#f07d00','#fff','#111','bar'],['NAGI ENERGY','#0f7a4a','#fff','#c8f04a','wave'],['ほしかげ銀行','#26215e','#fff','#ffd86b','sun']];
// 縁石の範囲（物理と同じ約束）：|curv|>0.0035 の区間の両側、道の端から外へ 1.1m
export const KERB_K=.0035,KERB_W=1.1;
function makeAtlas(q){const S=q==='low'?1024:2048,[c,g]=canvas(S,S),k=S/2048;g.scale(k,k);g.textBaseline='middle';g.textAlign='center';const F=(z,w='900')=>g.font=`${w} ${z}px "Helvetica Neue",Arial,"Hiragino Sans","Noto Sans CJK JP",sans-serif`;
 const fit=(t,x,y,w,z,wt)=>{F(z,wt);const m=g.measureText(t).width;if(m>w)F(z*w/m,wt);g.fillText(t,x,y);};
 ADS.forEach(([t,bg,fg,ac,st],i)=>{const x=(i%2)*1024,y=(i>>1)*256;g.save();g.beginPath();g.rect(x,y,1024,256);g.clip();g.fillStyle=bg;g.fillRect(x,y,1024,256);g.fillStyle=ac;
  if(st==='wave'){g.beginPath();g.moveTo(x,y+256);for(let a=0;a<=1024;a+=16)g.lineTo(x+a,y+212+16*Math.sin(a*.02));g.lineTo(x+1024,y+256);g.fill();}else if(st==='bar'){g.fillRect(x,y,1024,20);g.fillRect(x,y+236,1024,20);}else if(st==='slash'){for(let a=0;a<3;a++){g.beginPath();g.moveTo(x+40+a*42,y+206);g.lineTo(x+90+a*42,y+50);g.lineTo(x+114+a*42,y+50);g.lineTo(x+64+a*42,y+206);g.fill();}}else if(st==='sun'){g.beginPath();g.arc(x+128,y+128,64,0,7);g.fill();g.fillStyle=bg;g.fillRect(x+50,y+138,160,9);g.fillRect(x+50,y+158,160,12);}else for(let a=0;a<7;a++)g.fillRect(x+48+a*24,y+128-20-60*Math.abs(Math.sin(a*1.7+1)),14,40+120*Math.abs(Math.sin(a*1.7+1)));
  g.fillStyle=fg;const pad=st==='bar'||st==='wave'?60:230;fit(t,x+(pad+1024-50)/2,y+128-(st==='wave'?14:0),1024-pad-60,128);g.restore();});
 // 矢印・残り距離
 g.fillStyle='#d3141a';g.fillRect(0,1280,256,256);g.fillStyle='#fff';g.beginPath();g.moveTo(56,1300);g.lineTo(130,1300);g.lineTo(212,1408);g.lineTo(130,1516);g.lineTo(56,1516);g.lineTo(138,1408);g.fill();
 ['200','150','100','50'].forEach((t,i)=>{const x=256*(i+1);g.fillStyle='#f7f7f4';g.fillRect(x,1280,256,256);g.strokeStyle='#111';g.lineWidth=12;g.strokeRect(x+10,1290,236,236);g.fillStyle='#111';fit(t,x+128,1390,210,130);for(let a=0;a<4-i;a++){g.fillStyle='#d3141a';g.fillRect(x+34+a*50,1466,36,42);}});
 g.fillStyle='#0b2f63';g.fillRect(1280,1280,768,256);g.fillStyle='#fff';fit('潮見トンネル',1664,1375,700,110);F(48,'700');g.fillText('SHIOMI TUNNEL  400m',1664,1475);
 g.fillStyle='#081a33';g.fillRect(0,1536,2048,256);g.fillStyle='#1fb6e0';for(let a=0;a<9;a++){g.beginPath();g.moveTo(a*46,1792);g.lineTo(a*46+90,1536);g.lineTo(a*46+112,1536);g.lineTo(a*46+22,1792);g.fill();g.beginPath();g.moveTo(2048-a*46,1792);g.lineTo(1958-a*46,1536);g.lineTo(1936-a*46,1536);g.lineTo(2026-a*46,1792);g.fill();}g.fillStyle='#fff';fit('AOMISAKI  蒼岬サーキット',1024,1666,1080,130);
 g.fillStyle='#0a6b3c';g.fillRect(1024,1792,512,256);g.fillStyle='#fff';fit('非常口 EXIT ⇄',1280,1920,460,90);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t;}
const uvR=(x,y,w,h)=>[x/2048+.0006,1-(y+h)/2048+.0006,(x+w)/2048-.0006,1-y/2048-.0006];
const AD=i=>{i=((i%10)+10)%10;return uvR((i%2)*1024,(i>>1)*256,1024,256);},CHEV=uvR(0,1280,256,256),CHEVL=[CHEV[2],CHEV[1],CHEV[0],CHEV[3]],BRK=i=>uvR(256*(i+1),1280,256,256),TUN=uvR(1280,1280,768,256),TITLE=uvR(0,1536,2048,256),EXIT=uvR(1024,1792,512,256);
const band=(u,a,b)=>[u[0],lerp(u[1],u[3],a),u[2],lerp(u[1],u[3],b)];
function makePeople(){const[c,g]=canvas(1024,128);const cl=['#d7262b','#1d4fa3','#f2f2ee','#f3c319','#1b1b1f','#2f8f57','#e8792b','#7d4fa8','#7fc4dd','#d9a5b3'];for(let i=0;i<16;i++){const x=i*64+32,sk=['#e8bf9b','#d9a77e','#c48f68'][i%3];g.fillStyle=cl[(i*7+3)%10];g.beginPath();g.moveTo(x-19,128);g.lineTo(x-18,66);g.quadraticCurveTo(x,50,x+18,66);g.lineTo(x+19,128);g.fill();if(i%4===1){g.fillStyle=sk;g.fillRect(x-24,30,8,44);g.fillRect(x+16,30,8,44);}else{g.fillStyle='rgba(0,0,0,.25)';g.fillRect(x-20,74,5,54);g.fillRect(x+15,74,5,54);}
  g.fillStyle=sk;g.beginPath();g.ellipse(x,38,11,14,0,0,7);g.fill();g.fillStyle=i%3===0?cl[(i*3)%10]:'#231a16';g.beginPath();g.ellipse(x,29,12.5,10,0,Math.PI,0);g.fill();g.fillRect(x-12.5,27,25,4);}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;return t;}
export function createProps(W){const{T,U,q,root,H}=W,n=T.n,ds=T.ds,low=q==='low';const atlas=makeAtlas(q),people=makePeople();
 const vp='attribute vec3 aC;attribute vec4 aK;varying vec3 vC;varying vec4 vK;varying vec2 vU;varying vec3 vNw;',v='vC=aC;vK=aK;vU=uv;vNw=normalize(mat3(modelMatrix)*normal);';
 const M=wmat(W,'props',{side:THREE.DoubleSide,roughness:.7},{uniforms:{tAt:{value:atlas}},vp,v,p:'uniform sampler2D tAt;varying vec3 vC;varying vec4 vK;varying vec2 vU;varying vec3 vNw;vec3 pE;float pR,pM;vec2 pN;',
  color:`float k=floor(vK.x+.5);vec2 u=vU;vec3 c=vC;pE=vec3(0.);pR=vK.z;pM=vK.w;pN=vec2(0.);vec3 aN=abs(vNw);vec2 wp=aN.y>.7?vW.xz:aN.x>aN.z?vW.zy:vW.xy;
vec4 n0=texture2D(tNoise,wp*.11),n1=texture2D(tNoise,wp*vec2(.9,.13));vec4 at=texture2D(tAt,u);float gr=.80+.4*n0.r;float drip=smoothstep(.55,.85,n1.r)*.28;if(k>9.5){float ta=u.y<3.?u.y:3.+asin(clamp((u.y-3.)/4.4,0.,1.))*6.;n0=texture2D(tNoise,vec2(u.x,ta)*.09);n1=texture2D(tNoise,vec2(u.x*.7,ta*.10));drip=smoothstep(.55,.85,n1.r)*.30;}
if(k<.5){c*=mix(1.,gr,.45)*(1.-drip*.6);pR=clamp(pR+(n0.g-.5)*.18,.05,1.);pE=vC*(vK.y<0.?-vK.y*uTun:vK.y*uLamp);}
else if(k<1.5){ // 窓の並ぶ壁
 vec2 cs=vec2(2.6,3.2),id=floor(u/cs),f=u/cs-id;float wx=smoothstep(0.,fwidth(f.x)+.004,.34-abs(f.x-.5)),wy=smoothstep(0.,fwidth(f.y)+.004,.27-abs(f.y-.56));float wi=wx*wy;float fr=max(cov((f.x-.5)*cs.x,.07),0.);float hs=h21(id+floor(vC.rg*37.));
 c*=(.86+.28*n0.r)*(1.-drip);vec3 gl=mix(vec3(.022,.030,.036),vec3(.10,.11,.11),step(.62,hs)*.5);c=mix(c,mix(gl,vec3(.45),fr),wi);pR=mix(.85,.07,wi*(1.-fr));float on=step(hs,.52)*uLamp;pE=wi*(1.-fr)*on*mix(vec3(1.,.66,.32),vec3(.86,.95,1.),step(.42,hs))*(.5+hs)*1.5*(.55+.6*n0.g);}
else if(k<2.5){c=at.rgb*vC*(.90+.14*n0.r);pE=at.rgb*vC*(vK.y<0.?-vK.y*uTun:vK.y*uLamp);}
else if(k<3.5){float w=fract(u.x/.30)-.5,h=fract(u.y/.34);float ff=smoothstep(.35,.05,fwidth(u.x/.30));pN.x=-w*1.5*ff;c*=(.72+.5*n0.r)*mix(1.,(.62+.5*(1.-abs(w)*1.6))*(.72+.4*h),ff);pR=.55;}
else if(k<4.5){float b=fract(u.x/3.2);float a=fwidth(u.x/3.2);float s=smoothstep(.5-a,.5+a,b)-smoothstep(1.-a,1.,b)+smoothstep(a,0.,b);c=mix(vec3(.62,.61,.57),vC,clamp(s,0.,1.));vec4 nk=texture2D(tNoise,vW.xz*.6);c*=.62+.5*nk.r;c=mix(c,vec3(.03),smoothstep(.45,.75,nk.b*.4+n0.r*.6)*.55);pR=.62;float rg=fract(u.x/.32);pN.x=(rg<.5?.16:-.16)*smoothstep(30.,8.,wDist);}
else if(k<6.5){float j=min(cov(fract(u.x/3.)*3.-1.5,.03)+cov(u.y-floor(u.y/2.4+.5)*2.4,.02),1.);vec4 n2=texture2D(tNoise,wp*.6);c*=(.70+.5*n0.r)*(.9+.2*n2.b)*(1.-drip)*(1.-j*.45);pR=.88;}
else if(k<7.5){float w=u.x/.26;float ff=smoothstep(.4,.08,fwidth(w));pN.x=cos(w*6.283)*.55*ff;c*=(.8+.3*n0.r)*(1.-drip*.8);pR=.45;}
else if(k<8.5){float f=fract(u.x/.55);float s=step(.08,f)*step(f,.92);c*=.35+.65*s*(.8+.3*n0.r);}
else if(k<9.5){pE=vC*vK.y*uTun;c=vec3(.5);}
else{ // トンネルの内側。vC=(高さの割合, 奥の度合い, 0) u=(距離 s, 高さ)
 float h=vC.r,tv=vC.g,pn=step(h,.42);vec3 tile=vec3(.56,.56,.50);float jx=cov(fract(u.x/2.)*2.-1.,.03),jy=cov(u.y-floor(u.y/.75+.5)*.75,.02);vec3 cc=vec3(.21,.205,.19)*(.6+.8*n0.r)*(1.-drip);float rj=cov(fract(u.x/12.)*12.-6.,.10);cc*=1.-rj*.6;
 c=mix(cc,tile*(1.-.35*max(jx,jy))*(.80+.28*n0.r),pn);float bd=smoothstep(.335,.34,h)*smoothstep(.40,.395,h);c=mix(c,vec3(.05,.22,.42),bd*pn);c*=1.-.55*smoothstep(.10,.0,h);pR=mix(.9,.28,pn);
 wao=mix(1.,.012,tv);wSun=1.-smoothstep(.3,.6,tv);wlm=0.;float ph=cos(u.x*.7854);float fall=mix(mix(.5,1.25,smoothstep(0.,.62,h))*(.72+.42*ph*smoothstep(.1,.6,h)),.62+.30*ph,smoothstep(.70,.97,h));wIrr=vec3(1.,.85,.64)*fall*5.2*tv*uTun*(1.-.3*smoothstep(.86,1.,h));}
c=max(c,vec3(.004));c*=mix(1.,.78,uWet*step(.3,vNw.y));pR=mix(pR,pR*.55,uWet*(k>9.5?0.:1.));diffuseColor.rgb=c;if(k<9.5)wao*=mix(1.,LM.a,.6)*clamp(.90+.45*vNw.y,.45,1.);`,
  rough:'roughnessFactor=pR;',metal:'metalnessFactor=pM;',normal:`{vec3 dx=dFdx(vW),dy=dFdy(vW);vec2 ux=dFdx(vU),uy=dFdy(vU);if(dot(pN,pN)>0.){vec3 Tn=normalize(dx*uy.y-dy*ux.y+1e-6);normal=normalize(normal+(viewMatrix*vec4(Tn*pN.x,0.)).xyz);}}`,emis:'totalEmissiveRadiance+=pE;'});
 // 金網
 const fenceM=wmat(W,'fence',{side:THREE.DoubleSide,transparent:true,depthWrite:false,roughness:.45,metalness:.6},{vp,v,p:'varying vec3 vC;varying vec4 vK;varying vec2 vU;varying vec3 vNw;',
  color:`vec2 fq=vec2(vU.x+vU.y,vU.x-vU.y)/.075;vec2 fw=fwidth(fq);vec2 fd=.5-abs(fract(fq)-.5);vec2 fl=smoothstep(.055+fw*.5,.055-fw*.5,fd);float fa=max(fl.x,fl.y);float fm=max(fw.x,fw.y);fa=mix(fa,.17,smoothstep(.35,.9,fm));float fh=cov(fract(vU.y/1.2)*1.2-.6,.03);diffuseColor=vec4(vC,max(fa,fh)*.85);`});
 const B=new Builder(),Fc=new Builder(),lamps=[],lampPos=[],block=[];W.block=block;const R=rng(77);
 const sec=i=>Math.floor(((i%n+n)%n)/{low:140,mid:100,high:90,ultra:90}[q]);const at=(s,lat)=>T.at(s,lat,{});const hw=i=>T.width[i]/2;
 const inT=(i,m=0)=>i>=T.tunnel[0]-m&&i<=T.tunnel[1]+m,inB=(i,m=0)=>i>=T.bridge[0]-m&&i<=T.bridge[1]+m;
 const iAt=s=>Math.floor((((s/ds)%n)+n)%n);const wallL=i=>{const s=i*ds;return s>300&&s<930;};
 const pt=(i,lat,y=0)=>{i=(i+n)%n;return[T.x[i]+T.rx[i]*lat,T.y[i]-lat*Math.tan(T.bank[i])+y,T.z[i]+T.rz[i]*lat];};
 // ---- レールと壁
 const stp=low?4:2,C=60;for(let a=0;a<n;a+=C){const e=Math.min(n,a+C);for(const sd of[-1,1]){const bar=i=>(sd<0?T.barL:T.barR)[(i+n)%n];
   // どの区間が何か：0=なし(トンネル・橋) 1=レール 2=壁
   const kd=i=>{i%=n;return i>T.tunnel[0]&&i<T.tunnel[1]||i>T.bridge[0]&&i<T.bridge[1]?0:sd<0&&wallL(i)?2:1;};let run=[],cur=0;
   const flush=()=>{if(run.length>1&&cur){B.key='s'+sec(a);B.at(0,0,0);
      if(cur===1){B.mat([.50,.52,.53],0,.42,.75);const pr=[[0,0],[-.075,.05],[-.075,.11],[-.015,.16],[-.075,.21],[-.075,.27],[0,.32]],pp=low?[pr[0],pr[2],pr[4],pr[6]]:pr;for(const y0 of low?[.42]:[.30,.70])B.sweep(run.map(i=>({v:i*ds,pts:pp.map(p=>pt(i,sd*(bar(i)+.05+p[0]),y0+p[1]))})),sd<0);}
      else{B.mat([.50,.49,.46],6,.85);B.sweep(run.map(i=>{const b=bar(i);return{v:i*ds,pts:[[b,-.1],[b+.12,.22],[b+.22,1.02],[b+.5,1.02],[b+.55,-.6]].map(p=>pt(i,sd*p[0],p[1]))};}),sd<0);
       B.mat([.10,.30,.55],0,.5);B.sweep(run.map(i=>({v:i*ds,pts:[pt(i,sd*(bar(i)+.185),.82),pt(i,sd*(bar(i)+.20),.96)]})),sd<0);}}run=[];};
   for(let i=a;i<=e;i+=stp){const k=kd(i);if(k!==cur){if(cur&&run.length)run.push(i);flush();cur=k;}if(k)run.push(i);}flush();
   // 支柱・反射板
   B.key='d'+sec(a);for(let i=a;i<e;i+=low?4:2){if(kd(i)!==1)continue;const p=at(i*ds,sd*(bar(i)+.16));B.at(p.x,p.y-.5,p.z,p.yaw).mat([.36,.37,.37],0,.6,.5).box(0,0,0,.09,1.58,.13);if(i%6===0){B.mat(i%12?[.9,.9,.85]:[1,.42,.05],0,.3,0,1.2);B.quad([sd*.17,1.60,-.05],[sd*.17,1.60,.05],[sd*.17,1.72,.05],[sd*.17,1.72,-.05],null,true);}}
  }}
 // ---- 縁石（両側。前後 6m で低く消える）
 {let run=[];const fl=()=>{if(run.length>6)for(const sd of[-1,1])for(let a=0;a<run.length-1;a+=40){const r=run.slice(a,a+41),L=run.length;B.key='s'+sec(r[0]);B.at(0,0,0).mat(Math.floor(r[0]/240)%2?[.055,.13,.36]:[.44,.022,.020],4,.6);
   B.sweep(r.map((i,j)=>{const h=hw(i%n),w=Math.min(1,(a+j)/3,(L-1-a-j)/3);return{v:i*ds,pts:[[0,.004],[.10,.030],[.55,.052],[1,.040],[1.04,-.10]].map(p=>pt(i,sd*(h-.02+p[0]*KERB_W*(.4+.6*w)),p[1]>0?.004+p[1]*w:p[1]))};}),sd<0);}run=[];};
  for(let i=0;i<=n;i++){if(i<n&&Math.abs(T.curv[i])>KERB_K&&!inT(i,1)&&!inB(i,1))run.push(i);else fl();}}
 // ---- ブレーキの距離・矢印・広告の板
 const corners=[];for(let i=0;i<n;i++){const v=T.speed[i];let ok=true;for(let a=-30;a<=30;a++){const w=T.speed[(i+a+n)%n];if(w<v||(w===v&&a<0))ok=false;}if(!ok)continue;let j=i;while(T.speed[(j-1+n)%n]>T.speed[(j+n)%n]+.02&&i-j<200)j--;const drop=T.speed[(j+n)%n]-v;corners.push({i,drop,v});}
 W.corners=corners;const board=(s,lat,w,h,y,uv,emis=.5,tilt=0)=>{const p=at(s,lat);B.key='s'+sec(iAt(s));B.at(p.x,p.y,p.z,p.yaw+Math.PI+tilt).mat([1,1,1],2,.5,0,emis);B.quad([-w/2,y,0],[w/2,y,0],[w/2,y+h,0],[-w/2,y+h,0],uv);B.mat([.30,.31,.32],0,.6,.4);B.quad([w/2,y,-.04],[-w/2,y,-.04],[-w/2,y+h,-.04],[w/2,y+h,-.04]);for(const x of[-w*.36,w*.36])B.box(x,-.6,-.09,.08,y+h+.55,.08);};
 for(const c of corners){const kk=T.curv[c.i],out=kk>0?-1:1,ic=c.i;if(c.drop>9){const bs=ic*ds-18;[200,150,100,50].forEach((d,k)=>{const s=bs-d,i=iAt(s);if(inT(i,4)||inB(i,4))return;const b=out<0?T.barL[i]:T.barR[i];board(s,out*(b+.9),1.25,1.25,1.25,BRK(k),.6);});}
  if(Math.abs(kk)>.0045)for(let a=-14;a<=26;a+=5){const i=(ic+a+n)%n;if(inT(i,3)||inB(i,3))continue;const b=out<0?T.barL[i]:T.barR[i];board(i*ds,out*(b+.8),1.1,1.1,1.15,kk>0?CHEV:CHEVL,.7,out*.5);}
  // 大きめの広告（外側・正面を向く）
  if(!low||c.drop>12)for(let a=0;a<4;a++){const i=(ic-26-a*7+n)%n;if(inT(i,3)||inB(i,3)||(out<0&&wallL(i)))continue;const b=out<0?T.barL[i]:T.barR[i];board(i*ds,out*(b+3.4),6.2,1.55,1.1,AD(ic+a),.55,out*.55);}}
 // 壁ぎわ・直線の低い広告
 for(let s=310;s<920;s+=9.4){const k=Math.floor(s/9.4);if(k%3===2)continue;const i=iAt(s),b=T.barL[i],p=at(s,-(b+.10));B.key='s'+sec(i);B.at(p.x,p.y,p.z,p.yaw-Math.PI/2).mat([1,1,1],2,.45,0,.35);B.quad([-3.9,.14,.01],[3.9,.14,.01],[3.9,.76,-.07],[-3.9,.76,-.07],band(AD(k),.16,.84));}
 for(let s=560;s<900;s+=26){const i=iAt(s),b=T.barR[i],p=at(s,b+.6);B.key='s'+sec(i);B.at(p.x,p.y,p.z,p.yaw+Math.PI/2).mat([1,1,1],2,.5,0,.4);B.quad([-2.6,-.05,0],[2.6,-.05,0],[2.6,1,0],[-2.6,1,0],AD(Math.floor(s/26)+5),true);}
 // ---- 街灯
 const lampAt=(s,sd,h=9,arm=3.4)=>{const i=iAt(s),b=sd<0?T.barL[i]:T.barR[i],p=at(s,sd*(b+(inB(i)?.4:.75)));B.key='s'+sec(i);B.at(p.x,p.y,p.z,p.yaw).mat([.42,.44,.45],0,.45,.6);const ix=sd*arm;B.rod([0,-1,0],[0,h-.6,0],.11,.07,6);B.rod([0,h-.6,0],[ix*.55,h,0],.07,.05,5);B.rod([ix*.55,h,0],[ix,h+.05,0],.05,.05,5);B.mat([.20,.21,.22],0,.5,.4);B.box(ix,h-.02,0,.85,.13,.34);B.mat([1,.80,.52],0,.4,0,26);B.quad([ix-.36,h-.03,-.13],[ix+.36,h-.03,-.13],[ix+.36,h-.03,.13],[ix-.36,h-.03,.13],null,true);
  const q0=at(s,sd*(b+.75-arm));lampPos.push({x:q0.x,y:q0.y+h-.1,z:q0.z,c:[1,.80,.52],k:1});lamps.push({x:q0.x,z:q0.z,r:15,r2:19,c:[14,10.8,6.9],a:q0.yaw},{x:q0.x,z:q0.z,r:32,r2:36,c:[1.7,1.25,.75],a:q0.yaw});};
 {let k=0;for(let s=20;s<T.length-10;s+=low?46:37){const i=iAt(s);k++;if(inT(i,6))continue;if(s>380&&s<900&&k%2)continue;lampAt(s,inB(i)?1:(k%2?-1:1));}}
 // 直線の照明塔
 for(const[s,sd]of[[330,-1],[470,1],[690,-1],[800,1],[905,-1]]){const i=iAt(s),b=sd<0?T.barL[i]:T.barR[i],p=at(s,sd*(b+(sd<0?6.2:5)));B.key='s'+sec(i);B.at(p.x,p.y-2,p.z,p.yaw).mat([.55,.57,.58],0,.5,.5);B.rod([0,0,0],[0,25,0],.32,.17,8);B.mat([.22,.23,.24],0,.6,.4).box(0,24,0,.5,2.6,4.6);B.mat([.92,.96,1],0,.4,0,30);for(let a=0;a<4;a++)for(let c=0;c<2;c++){const z=-1.7+a*1.13,y=24.35+c*1.15;B.quad([sd*.28,y,z-.42],[sd*.28,y,z+.42],[sd*.28,y+.8,z+.42],[sd*.28,y+.8,z-.42],null,true);}
  const q0=at(s,sd*(b-9));lamps.push({x:q0.x,z:q0.z,r:42,r2:62,c:[14,14.6,15.4],a:q0.yaw});lampPos.push({x:q0.x,y:q0.y+18,z:q0.z,gx:p.x,gz:p.z,c:[.92,.96,1],k:2.4});}
 // ---- スタートのゲート
 const sg=T.startS+1.2;{const i=iAt(sg),p=at(sg,0),bl=T.barL[i]+1.1,br=T.barR[i]+1.1;B.key='s'+sec(i);B.at(p.x,p.y,p.z,p.yaw);B.mat([.16,.17,.19],0,.45,.6);for(const x of[bl,-br]){for(const[a,b]of[[-.45,-.45],[.45,-.45],[-.45,.45],[.45,.45]])B.rod([x+a,-1,b],[x+a,8.2,b],.07,.07,5);for(let y=0;y<8;y+=1.1){B.rod([x-.45,y,-.45],[x+.45,y+1.1,-.45],.035,.035,4);B.rod([x-.45,y,.45],[x+.45,y+1.1,.45],.035,.035,4);B.rod([x-.45,y,-.45],[x-.45,y+1.1,.45],.035,.035,4);B.rod([x+.45,y,.45],[x+.45,y+1.1,-.45],.035,.035,4);}}
  const cx=(bl-br)/2,w=bl+br;B.box(cx,8.2,0,w+1.4,.25,1.2);B.box(cx,6.35,0,w+1.2,.18,1.);B.mat([1,1,1],2,.4,0,.9);B.quad([cx+w/2-.6,6.5,-.56],[cx-w/2+.6,6.5,-.56],[cx-w/2+.6,8.25,-.56],[cx+w/2-.6,8.25,-.56],TITLE);B.quad([cx-w/2+.6,6.5,.56],[cx+w/2-.6,6.5,.56],[cx+w/2-.6,8.25,.56],[cx-w/2+.6,8.25,.56],TITLE);
  B.mat([.02,.02,.022],0,.6).box(cx,5.05,-.35,5.2,1.35,.3);}
 const sigM=new THREE.ShaderMaterial({uniforms:{uN:{value:-1}},vertexShader:'attribute float id;varying float vI;varying vec2 u;void main(){vI=id;u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float uN;varying float vI;varying vec2 u;void main(){float r=length(u)*2.;if(r>1.)discard;float on=step(vI+.5,uN);vec3 c=mix(vec3(.05,.006,.006),vec3(9.,.32,.16)*(1.25-r*.5),on);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 {const i=iAt(sg),p=at(sg,0),cx=(T.barL[i]-T.barR[i])/2,ps=[],uv=[],id=[],ix=[];for(let a=0;a<5;a++)for(let b=0;b<2;b++){const x=cx+2.05-a*1.02,y=5.4+b*.62,r=.27,k=ps.length/3;ps.push(x+r,y-r,-.52,x-r,y-r,-.52,x-r,y+r,-.52,x+r,y+r,-.52);uv.push(0,0,1,0,1,1,0,1);id.push(a,a,a,a);ix.push(k,k+1,k+2,k,k+2,k+3);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('id',new THREE.Float32BufferAttribute(id,1));g.setIndex(ix);const m=new THREE.Mesh(g,sigM);m.position.set(p.x,p.y,p.z);m.rotation.y=p.yaw;m.name='signal';root.add(m);}
 // 門の形の広告アーチ
 for(const[s,a]of[[1545,0],[2525,2],[4420,6]]){const i=iAt(s),p=at(s,0),bl=T.barL[i]+1.2,br=T.barR[i]+1.2,cx=(bl-br)/2,w=bl+br;B.key='s'+sec(i);B.at(p.x,p.y,p.z,p.yaw).mat([.70,.72,.74],0,.4,.5);for(const x of[bl,-br])B.box(x,-1.5,0,.8,8.7,.8);B.box(cx,7.1,0,w+.8,.5,.9);B.box(cx,5.3,0,w+.8,.18,.7);B.mat([1,1,1],2,.45,0,.8);for(const f of[-1,1]){B.quad([cx-f*(w/2-.4),5.48,f*.46],[cx,5.48,f*.46],[cx,7.1,f*.46],[cx-f*(w/2-.4),7.1,f*.46],AD(a));B.quad([cx,5.48,f*.46],[cx+f*(w/2-.4),5.48,f*.46],[cx+f*(w/2-.4),7.1,f*.46],[cx,7.1,f*.46],AD(a+1));}}
 // ---- 道に沿った大きな建物を短い区切りで置く
 const along=(s0,s1,st,f)=>{for(let s=s0,k=0;s<s1-.01;s+=st,k++){const m=s+st/2,p=at(m,0);B.key='s'+sec(iAt(m));f(m,p,k,st);}};
 const bl0=T.barL[iAt(560)];
 along(395,665,15,(m,p,k,st)=>{B.at(p.x,p.y,p.z,p.yaw);const X=x=>bl0+x,z0=-st/2,z1=st/2;
  B.mat([.40,.40,.385],6,.9).box(X(14.4),-6,0,26,6.03,st+.02);           // 土台と舗装
  if(k<1||k>16)return;
  B.mat([.70,.70,.68],6,.8);for(const z of[z0,0])B.box(X(9.3),0,z,.5,4.2,.4);
  B.mat([.05,.055,.06],0,.6);B.quad([X(15),0,z0],[X(15),0,z1],[X(15),4.2,z1],[X(15),4.2,z0],null,true); // ガレージの奥
  B.mat([.42,.43,.44],0,.5).box(X(12.2),3.98,0,6.2,.1,st);B.mat([1,.97,.9],9,.5,0,2.6);for(const z of[-5.6,-1.9,1.9,5.6])B.quad([X(9.7),3.96,z-.9],[X(14.5),3.96,z-.9],[X(14.5),3.96,z-.72],[X(9.7),3.96,z-.72],null,true);
  B.mat([[.55,.05,.05],[.05,.18,.42],[.75,.55,.05],[.10,.36,.22]][k%4],7,.5);if(k%3!==1)B.quad([X(9.36),2.3,z0+.3],[X(9.36),2.3,-.3],[X(9.36),4.1,-.3],[X(9.36),4.1,z0+.3],null,true);if(k%4===2)B.quad([X(9.36),0,.3],[X(9.36),0,z1-.3],[X(9.36),4.1,z1-.3],[X(9.36),4.1,.3],null,true);
  B.mat([.74,.75,.76],0,.45).box(X(14.6),4.2,0,13.2,.55,st);                // 2 階の床
  B.mat([.03,.045,.055],0,.06);B.quad([X(9.4),4.75,z1],[X(9.4),4.75,z0],[X(8.9),7.9,z0],[X(8.9),7.9,z1],null,true);
  B.mat([1,.78,.5],0,.5,0,.7);B.quad([X(9.3),7.0,z0],[X(9.3),7.0,z1],[X(8.95),7.5,z1],[X(8.95),7.5,z0],null,true);
  B.mat([.62,.64,.66],0,.4,.4);for(let z=z0;z<z1;z+=2.5)B.rod([X(9.36),4.75,z],[X(8.84),7.9,z],.05,.05,4);
  B.mat([.80,.81,.82],0,.4).box(X(13.6),7.9,0,14.8,.5,st);B.mat([.75,.75,.72],1,.8).box(X(18),0,0,6.2,7.9,st);
  if(k%2){B.mat([1,1,1],2,.45,0,.9);B.quad([X(6.17),7.93,z0+1],[X(6.17),7.93,z1-1],[X(6.17),8.37,z1-1],[X(6.17),8.37,z0+1],band(AD(k),.3,.7));}
  B.mat([.55,.57,.58],0,.4,.6);for(const h of[.5,1.0])B.rod([X(6.6),8.4+h,z0],[X(6.6),8.4+h,z1],.025,.025,4);});
 {const p=at(668,0);B.key='s'+sec(iAt(668));B.at(p.x,p.y,p.z,p.yaw);const x=bl0+15;B.mat([.76,.77,.77],1,.7).box(x,-6,0,9,23,9);B.mat([.04,.06,.075],0,.05).box(x-.2,17,0,11.4,3.6,11.4);B.mat([.80,.81,.82],0,.4).box(x-.2,20.6,0,12.4,.5,12.4).box(x-.2,16.6,0,12,.4,12);B.mat([.7,.7,.7],0,.4,.5).rod([x,21,0],[x,31,0],.12,.04,6);B.mat([1,1,1],2,.4,0,1);for(const f of[-1,1]){const z=f*4.56;B.quad([x-f*4,9.5,z],[x+f*4,9.5,z],[x+f*4,11.5,z],[x-f*4,11.5,z],AD(6));}block.push([p.x-p.rx*x,p.z-p.rz*x,14]);}
 for(let s=400;s<670;s+=18){const p=at(s,-(bl0+16));block.push([p.x,p.z,17]);}
 // 観客席
 const crowd=[];const stand=(s0,s1,sd,off,rows,roof)=>along(s0,s1,12,(m,p,k,st)=>{const i=iAt(m),b=(sd<0?T.barL[i]:T.barR[i])+off,q0=at(m,sd*b);B.at(q0.x,q0.y,q0.z,q0.yaw+(sd<0?0:Math.PI));const D=.86,rh=.46,col=[[.06,.22,.50],[.62,.64,.66],[.50,.05,.05]][k%3],z0=-st/2,z1=st/2;
   B.mat([.46,.46,.44],6,.9).box(rows*D/2,-7,0,rows*D+1,7.02,st);B.quad([-.4,0,z0],[-.4,0,z1],[-.4,1.3,z1],[-.4,1.3,z0],null,true);
   for(let r=0;r<rows;r++){const x=r*D,y=1.2+r*rh;B.mat([.50,.50,.48],0,.9);B.quad([x,y-rh,z0],[x,y-rh,z1],[x,y,z1],[x,y,z0],null,true);B.quad([x,y,z1],[x+D,y,z1],[x+D,y,z0],[x,y,z0],null,true);if(!low){B.mat(col,8,.5);B.quad([x+.42,y+.42,z0+.6],[x+.42,y+.42,z1-.6],[x+.62,y+.85,z1-.6],[x+.62,y+.85,z0+.6],null,true);B.quad([x+.42,y+.42,z1-.6],[x+.42,y+.42,z0+.6],[x+.08,y+.44,z0+.6],[x+.08,y+.44,z1-.6],null,true);}
    const N=Math.floor(st/.62),dens={low:.24,mid:.5,high:.74,ultra:.84}[q],e=B.M.elements;for(let c=0;c<N;c++)if(R()<dens*(.7+.5*Math.sin(m*.05+r)**2)){const z=z0+.7+c*.6+(R()-.5)*.12,X=x+.35,Y=y+(R()<.12?.32:.1);crowd.push([e[0]*X+e[8]*z+e[12],Y+e[13],e[2]*X+e[10]*z+e[14],Math.floor(R()*16),R()]);}}
   const bx=rows*D+.4,ty=1.2+rows*rh,wy=roof?ty+4.4:ty+1.1;B.mat([.62,.64,.66],7,.5);B.quad([bx,-3,z1],[bx,-3,z0],[bx,wy,z0],[bx,wy,z1],null,true);
   if(roof){B.mat([.86,.87,.88],7,.4,.1);B.quad([-1.5,ty+3.4,z1],[bx+.4,ty+4.4,z1],[bx+.4,ty+4.4,z0],[-1.5,ty+3.4,z0],null,true);B.mat([.80,.81,.82],0,.4,.3).box(-1.5,ty+3.1,0,.3,.55,st);B.rod([bx,ty+1,z0],[-1.2,ty+3.4,z0],.12,.09,5);B.rod([bx,ty+4.2,z0],[bx,-3,z0],.2,.2,6);B.rod([bx*.55,-1,z0],[bx*.55,ty+3.85,z0],.13,.13,6);B.mat([.95,.97,1],0,.4,0,9);for(const z of[-3.5,0,3.5])B.quad([1,ty+3.40,z-.8],[1.5,ty+3.44,z-.8],[1.5,ty+3.44,z+.8],[1,ty+3.40,z+.8],null,true);
    B.mat([1,1,1],2,.4,0,.7);B.quad([-1.67,ty+3.0,z0+.3],[-1.67,ty+3.0,z1-.3],[-1.67,ty+3.75,z1-.3],[-1.67,ty+3.75,z0+.3],band(AD(k+3),.12,.88));}
   block.push([q0.x+q0.rx*sd*bx/2,q0.z+q0.rz*sd*bx/2,rows*D/2+9]);
   // 金網の柵
   const f0=at(m-st/2,sd*(b-off+1.3)),f1=at(m+st/2,sd*(b-off+1.3));Fc.key='s'+sec(i);Fc.at(0,0,0).mat([.42,.44,.45],0,.5,.5);Fc.quad([f0.x,f0.y+.9,f0.z],[f1.x,f1.y+.9,f1.z],[f1.x,f1.y+4.2,f1.z],[f0.x,f0.y+4.2,f0.z],[0,0,st,3.3]);B.at(f0.x,f0.y,f0.z,f0.yaw).mat([.40,.42,.43],0,.5,.6);B.rod([0,-1,0],[0,4.2,0],.055,.055,5);});
 stand(708,876,-1,7,low?10:15,true);stand(975,1047,1,8,9,false);stand(4470,4542,1,8,8,false);
 // 旗
 for(let k=0;k<(low?6:14);k++){const s=690+k*16,i=iAt(s),p=at(s,-(T.barL[i]+3.4));B.key='s'+sec(i);B.at(p.x,p.y,p.z,p.yaw).mat([.75,.76,.77],0,.35,.5);B.rod([0,-1,0],[0,9,0],.05,.035,5);B.mat([[.75,.06,.05],[.05,.22,.6],[.9,.7,.06],[.93,.93,.92],[.05,.42,.24]][k%5],0,.8);const w=.12;for(let a=0;a<4;a++)B.quad([w*Math.sin(a*1.6+k),6.6-a*.05,.05+a*.6],[w*Math.sin((a+1)*1.6+k),6.55-a*.05,.65+a*.6],[w*Math.sin((a+1)*1.6+k),8.8-a*.09,.65+a*.6],[w*Math.sin(a*1.6+k),8.9-a*.09,.05+a*.6],null,true);}
 // ピット前の人・タイヤ・機材
 if(!low)for(let k=0;k<46;k++){const s=415+k*5.3,i=iAt(s),p=at(s,-(T.barL[i]+3+R()*4));crowd.push([p.x,p.y+.45,p.z,Math.floor(R()*16),R()*.7]);if(k%3===0){B.key='d'+sec(i);B.at(p.x+R()*2,p.y,p.z+R(),p.yaw+R()).mat([.025,.025,.026],0,.85);for(let a=0;a<4;a++)B.rod([0,a*.27,0],[0,a*.27+.24,0],.33,.33,10);B.mat([[.6,.05,.04],[.05,.2,.5]][k%2],0,.4).box(1.6,0,.3,.8,1.0,.55);}}
 // タイヤの壁（きついコーナーの外。レールの外側に置く）
 for(const c of corners)if(c.drop>7){const out=T.curv[c.i]>0?-1:1;for(let a=-4;a<34;a++){const s=c.i*ds+a*1.35,i=iAt(s);if(inT(i,3)||inB(i,3))continue;const b=out<0?T.barL[i]:T.barR[i],p=at(s,out*(b+.62));B.key='d'+sec(i);B.at(p.x,p.y,p.z,p.yaw).mat(a%4<2?[.60,.60,.57]:[.42,.03,.03],0,.7).box(0,0,0,.62,1.22,1.34);B.mat([.03,.03,.032],0,.9).box(0,1.22,0,.62,.03,1.34);}}
 // ---- トンネル
 {const t0=T.tunnel[0],t1=T.tunnel[1],prof=i=>{const w=T.barL[i]+.35,P=[[-w,-.1],[-w,1.5],[-w,3.0]];const N=low?6:10;for(let a=1;a<N;a++){const g=Math.PI*(1-a/N);P.push([Math.cos(g)*w,3+Math.sin(g)*4.4]);}P.push([w,3.0],[w,1.5],[w,-.1]);return P;};
  for(let a=t0;a<t1;a+=C){const e=Math.min(t1,a+C);B.key='t'+Math.floor((a-t0)/C);const P=[];for(let i=a;i<=e;i+=2)P.push(i);if(P[P.length-1]!==e)P.push(e);const g=B.cell();
   for(let j=0,m=prof(t0).length-1;j<m;j++)P.forEach((i,r)=>{const pr=prof(i),tv=W.tunV(i);for(const p of[pr[j],pr[j+1]]){const w=pt(i,p[0],p[1]);const ang=p[1]<=3?[p[0]<0?1:-1,0]:[-p[0]/9,-(p[1]-3)/4.4],l=Math.hypot(...ang)||1;B.at(0,0,0);B.c=[clamp(p[1]/7.4,0,1),tv,0];B.k=[10,0,.6,0];B.vert(g,...w,T.rx[i]*ang[0]/l,ang[1]/l,T.rz[i]*ang[0]/l,i*ds,p[1]);}const k=g.p.length/3-2;if(r)g.i.push(k-2,k-1,k,k-1,k+1,k);});
   // 灯り・誘導灯・送風機
   for(let s=Math.ceil(a*ds/8)*8;s<e*ds;s+=8)for(const x of[-3.6,3.6]){const p=at(s,x);B.at(p.x,p.y,p.z,p.yaw).mat([.25,.25,.25],0,.6,0,-.2).box(0,6.62,0,.46,.14,1.9);B.mat([1,.83,.58],9,.4,0,9);B.quad([-.18,6.60,-.85],[.18,6.60,-.85],[.18,6.60,.85],[-.18,6.60,.85],null,true);}
   for(let s=Math.ceil(a*ds/48)*48;s<e*ds;s+=48){for(const sd of[-1,1]){const i=iAt(s),p=at(s,sd*(T.barL[i]+.28));B.at(p.x,p.y,p.z,p.yaw+(sd<0?-Math.PI/2:Math.PI/2)).mat([1,1,1],2,.4,0,-1.1);B.quad([-1,2.35,0],[1,2.35,0],[1,3.1,0],[-1,3.1,0],EXIT);B.mat([.08,.9,.42],9,.4,0,1.4);B.quad([-1.05,3.12,.02],[1.05,3.12,.02],[1.05,3.17,.02],[-1.05,3.17,.02],null,true);}
    if(Math.round(s/48)%2)for(const x of[-1.3,1.3]){const p=at(s,x);B.at(p.x,p.y,p.z,p.yaw).mat([.55,.56,.56],0,.5,.4,-.16).rod([0,6.45,-1.7],[0,6.45,1.7],.46,.46,12);B.mat([.4,.4,.4],0,.6,0,-.12).box(0,6.85,0,.1,.6,.4);}}
   for(let s=Math.ceil(a*ds/6)*6;s<e*ds;s+=6)for(const sd of[-1,1]){const i=iAt(s),p=at(s,sd*(T.barL[i]+.30));B.at(p.x,p.y,p.z,p.yaw).mat(sd<0?[1,.55,.1]:[.8,.95,1],9,.4,0,1.6);B.quad([sd*.02,.85,-.06],[sd*.02,.85,.06],[sd*.02,.97,.06],[sd*.02,.97,-.06],null,true);}
   // 日ざしを止める外の殻
   B.key='shell'+Math.floor((a-t0)/C);B.mat([.2,.2,.2],0,.9);B.at(0,0,0);B.sweep(P.map(i=>{const w=T.barL[i]+1.2;return{v:i,pts:[[-w,-1],[-w,8.4],[w,8.4],[w,-1]].map(p=>pt(i,p[0],p[1]))};}));}
  // 坑口
  [[t0,Math.PI],[t1,0]].forEach(([i,fy],k)=>{const p=at(i*ds,0);B.key='portal'+k;B.at(p.x,p.y,p.z,p.yaw+fy);const pr=prof(i),TY=11.4,m=pr.length;B.mat([.50,.485,.45],6,.9);const w=-pr[0][0];
   for(let j=2;j<m-3;j++){const a=pr[j],b=pr[j+1];B.quad([a[0],a[1],0],[b[0],b[1],0],[b[0],TY,0],[a[0],TY,0]);}
   const xs=[w,13.5,19.5],ys=[TY,TY,7.2];for(let a=0;a<2;a++){B.quad([xs[a],-2.5,0],[xs[a+1],-2.5,0],[xs[a+1],ys[a+1],0],[xs[a],ys[a],0]);B.quad([-xs[a+1],-2.5,0],[-xs[a],-2.5,0],[-xs[a],ys[a],0],[-xs[a+1],ys[a+1],0]);}
   B.mat([.60,.585,.55],6,.9).box(0,TY-.1,.1,27.6,.65,1.3);B.mat([.36,.35,.32],6,.95).box(0,TY-.9,-8.5,27,.7,17);
   // 口のふち
   B.mat([.66,.65,.61],0,.8);const oo=pr.map(([x,y])=>[x*(1+.75/w),y>3?3+(y-3)*(1+.75/4.4):y]);for(let j=0;j<m-1;j++){const a=pr[j],b=pr[j+1],c=oo[j],d=oo[j+1];B.quad([a[0],a[1],1.2],[b[0],b[1],1.2],[d[0],d[1],1.2],[c[0],c[1],1.2],null,true);B.quad([a[0],a[1],1.2],[a[0],a[1],-.3],[b[0],b[1],-.3],[b[0],b[1],1.2],null,true);B.quad([c[0],c[1],1.2],[d[0],d[1],1.2],[d[0],d[1],0],[c[0],c[1],0],null,true);}
   B.mat([1,1,1],2,.5,0,.6);B.quad([-3.6,8.75,.12],[3.6,8.75,.12],[3.6,11.1,.12],[-3.6,11.1,.12],TUN);
   B.mat([1,.83,.58],0,.5,0,16);for(const x of[-11,11])B.quad([x-.4,9.4,.1],[x+.4,9.4,.1],[x+.4,9.7,.1],[x-.4,9.7,.1],null,true);
   const f=at(i*ds+(k?9:-9),0);lamps.push({x:f.x,z:f.z,r:13,r2:16,c:[12,9,5.4]});});
  block.push([T.x[t0],T.z[t0],32],[T.x[t1],T.z[t1],32]);}
 // ---- 橋（斜めの索で吊る）
 {const b0=T.bridge[0],b1=T.bridge[1];for(let a=b0;a<b1;a+=C/2){const e=Math.min(b1,a+C/2);B.key='s'+sec(a);const P=[];for(let i=a;i<=e;i+=2)P.push(i);if(P[P.length-1]!==e)P.push(e);const w=i=>T.barL[i];
   for(const sd of[-1,1]){B.at(0,0,0).mat([.60,.61,.60],6,.8);B.sweep(P.map(i=>({v:i*ds,pts:[[w(i),-.05],[w(i)+.06,.55],[w(i)+.42,.55],[w(i)+.5,-.35],[w(i)+2.1,-.5],[w(i)+2.1,-1.0],[w(i)-1.5,-2.6]].map(p=>pt(i,sd*p[0],p[1]))})),sd<0);
    B.mat([.80,.82,.84],0,.35,.5);for(let r=0;r<P.length-1;r++)for(const h of low?[1.05]:[.80,1.08])B.rod(pt(P[r],sd*(w(P[r])+.24),h),pt(P[r+1],sd*(w(P[r+1])+.24),h),.045,.045,5);for(const i of P){const p=at(i*ds,sd*(w(i)+.24));B.at(p.x,p.y,p.z,p.yaw).box(0,.5,0,.08,.6,.10);}}
   B.at(0,0,0).mat([.42,.43,.43],6,.9);B.sweep(P.map(i=>({v:i*ds,pts:[pt(i,-w(i)+1.5,-2.6),pt(i,w(i)-1.5,-2.6)]})));}
  // 橋台
  for(const i of[b0,b1]){const p=at(i*ds,0);B.key='pyl0';B.at(p.x,p.y,p.z,p.yaw).mat([.46,.455,.43],6,.9).box(0,-12,0,T.barL[i]*2+5,11.4,3.2);}
  const span=b1-b0;[.27,.73].forEach((f,k)=>{const ic=Math.round(b0+span*f),p=at(ic*ds,0),w=T.barL[ic]+1.7;B.key='pyl'+k;B.at(p.x,p.y,p.z,p.yaw).mat([.78,.79,.79],6,.7);const HT=52,leg=(x0,y0,x1,y1,a,b)=>{for(const s of[-1,1]){const P=(e,d,z)=>e?[s*x1+d*b,y1,z*b*1.25]:[s*x0+d*a,y0,z*a*1.25];const f4=(da,za,db,zb)=>B.quad(P(0,da,za),P(0,db,zb),P(1,db,zb),P(1,da,za));f4(-1,1,1,1);f4(1,1,1,-1);f4(1,-1,-1,-1);f4(-1,-1,-1,1);}};
   leg(w+.6,-30,w+.9,0,1.25,1.05);leg(w+.9,0,3.2,HT-10,1.05,.85);leg(3.2,HT-10,2.4,HT,.85,.8);B.box(0,-4.8,0,w*2+2,1.8,2.2);B.box(0,HT-11,0,7,1.6,1.7);B.box(0,HT-1.6,0,6,1.6,1.7);B.mat([.40,.40,.38],6,.95).box(0,-(p.y+3),0,w*2+9,5.2,9);
   B.mat([1,.08,.04],0,.5,0,14).box(2.4,HT,0,.5,.5,.5).box(-2.4,HT,0,.5,.5,.5);const e=[...B.M.elements],top=(sd,y)=>{const x=lerp(w+.9,3.2,clamp(y/(HT-10),0,1))*-sd;return[e[0]*x+e[12],y+e[13],e[2]*x+e[14]];};
   B.at(0,0,0).mat([.90,.91,.92],0,.4,.2);const K=low?6:9;for(const sd of[-1,1])for(const dir of[-1,1])for(let a=1;a<=K;a++){const i=ic+Math.round(dir*a*(low?13:8.6)/ds*1.35);if(i<b0||i>b1)continue;B.rod(top(sd,HT-10-(K-a)*2.4),pt(i,sd*(T.barL[i]+1.8),-.4),.085,.085,low?4:5);}});}
 // ---- 灯台
 {const[x,z]=CAPE,y=H(x,z);B.key='far0';B.at(x,y-1,z).mat([.80,.80,.78],0,.6);B.rod([0,0,0],[0,9,0],3.1,2.7,20);B.mat([.60,.05,.04],0,.5).rod([0,9,0],[0,14,0],2.7,2.42,20);B.mat([.80,.80,.78],0,.6).rod([0,14,0],[0,23,0],2.42,2.0,20);B.mat([.28,.29,.3],0,.5,.4).rod([0,23,0],[0,23.5,0],3.0,3.0,20).rod([0,27.2,0],[0,29.2,0],2.0,.1,16);B.mat([1,.93,.75],0,.1,0,18).rod([0,23.5,0],[0,27.2,0],1.6,1.6,14);B.mat([.78,.77,.74],1,.7).box(9,0,3,9,4.2,7);B.mat([.42,.07,.05],3,.6);B.quad([4,4.2,7],[14,4.2,7],[14,6.8,3],[4,6.8,3]);B.quad([14,4.2,-1],[4,4.2,-1],[4,6.8,3],[14,6.8,3]);block.push([x,z,22]);W.lightPos=V3(x,y+24.5,z);}
 // ---- 町
 const RF=[[.055,.065,.08],[.10,.10,.105],[.24,.075,.045],[.06,.11,.13],[.16,.09,.06],[.05,.05,.055]],WL=[[.70,.68,.62],[.62,.56,.46],[.74,.74,.73],[.50,.44,.37],[.66,.70,.70],[.40,.30,.22],[.72,.62,.50]];const tk=(x,z)=>'town'+Math.round(x/420)+'_'+Math.round(z/420);
 const house=(x,z,yaw,w,d,fl)=>{const c=Math.cos(yaw),s=Math.sin(yaw);let mn=1e9,mx=-1e9;for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]]){const h=H(x+c*a*w/2+s*b*d/2,z-s*a*w/2+c*b*d/2);mn=Math.min(mn,h);mx=Math.max(mx,h);}if(mn<3||mx-mn>5)return false;const y=mx+.1,h=fl*2.8;B.key=tk(x,z);B.at(x,y,z,yaw).mat([.42,.41,.38],6,.9).box(0,mn-y-.5,0,w+.4,y-mn+.6,d+.4,{noTop:true});B.mat(WL[Math.floor(R()*7)],1,.8).box(0,0,0,w,h,d,{noTop:true});
  const rh=d*.28,ov=.55;B.mat(RF[Math.floor(R()*6)],3,.55);const a=-w/2-ov,b=w/2+ov,e=d/2+ov,y0=h-.12,y1=h+rh;B.quad([a,y0,e],[b,y0,e],[b,y1,0],[a,y1,0],null,true);B.quad([b,y0,-e],[a,y0,-e],[a,y1,0],[b,y1,0],null,true);B.mat([.55,.52,.46],0,.8);for(const X of[-w/2,w/2]){const g=B.cell(),f=Math.sign(X);const k=B.vert(g,X,h,d/2,f,0,0,0,0);B.vert(g,X,h,-d/2,f,0,0,0,0);B.vert(g,X,y1-.15,0,f,0,0,0,0);if(f>0)g.i.push(k,k+1,k+2);else g.i.push(k+1,k,k+2);}
  block.push([x,z,Math.max(w,d)*.5+3]);return true;};
 {const NT={low:70,mid:150,high:260,ultra:320}[q];let c=0,g=0;while(c<NT&&g++<NT*12){const z1=R();let x,z,yb;if(z1<.62){x=-420+R()*860;z=-95-Math.pow(R(),1.25)*330;yb=.18;}else if(z1<.86){x=930+R()*520;z=-60-R()*330;yb=-.4;}else{x=-1000+R()*330;z=100-R()*220;yb=.6;}
   const k=T.nearest(x,z,75);if(k>=0&&Math.hypot(T.x[k]-x,T.z[k]-z)<58)continue;if(block.some(b=>Math.hypot(b[0]-x,b[1]-z)<b[2]+6.5))continue;if(R()<.05&&z1<.62){const w=16+R()*12,d=10,y=H(x,z),fl=4+Math.floor(R()*5);if(y<4)continue;B.key=tk(x,z);B.at(x,y-2.5,z,yb+Math.floor(R()*2)*1.571).mat(WL[Math.floor(R()*5)],1,.8).box(0,0,0,w,fl*3.2+2,d,{topKind:6});B.mat([.5,.5,.5],0,.7).box(w*.2,fl*3.2+2,0,3,2.4,3);block.push([x,z,w*.6+3]);c++;}
   else if(house(x,z,yb+Math.floor(R()*4)*1.571+(R()-.5)*.25,7+R()*5,6+R()*2.6,R()<.62?2:1))c++;
   if(c%6===0&&z1<.62)lamps.push({x:x+9,z:z+6,r:17,c:[7,5,2.7]});}}
 // ---- ヨット
 for(let i=0;i<(low?7:16);i++){const x=-700+R()*1700,z=230+R()*R()*900,y=R()*6.28,k=.8+R()*.7;B.key='far'+(1+i%3);B.at(x,-.1,z,y,k,k,k).mat([.80,.80,.79],0,.35);for(const s of[-1,1]){B.quad([s*1.1,1,-3],[s*.5,-.3,-3],[s*.3,-.3,3],[s*1.1,1,2],null,true);B.quad([s*1.1,1,2],[s*.3,-.3,3],[0,-.2,4],[0,1.2,5],null,true);}B.quad([1.1,1,-3],[-1.1,1,-3],[-.5,-.3,-3],[.5,-.3,-3],null,true);B.quad([1.1,1,-3],[1.1,1,2],[-1.1,1,2],[-1.1,1,-3],null,true);B.box(0,.6,-.5,1.7,.9,2.6);B.mat([.7,.7,.7],0,.4,.4).rod([0,1,.6],[0,11.5,.6],.07,.05,5);B.mat([.88,.87,.83],0,.8);B.quad([0,1.9,.45],[0,1.9,-3.1],[.35,6,-1.7],[0,11.2,.5],null,true);B.quad([0,1.6,4.7],[0,1.9,.9],[.3,6,1.2],[0,10.6,.75],null,true);}
 // ---- 風車（塔は固定・羽根は回る）
 const wm=[];for(const[x,z]of[[1050,-380],[1170,-560],[1235,-780],[1160,-1010],[980,-1180],[720,-1290],[430,-1330],[130,-1260]].slice(0,low?5:8)){const y=H(x,z),yaw=.35;B.key='far4';B.at(x,y-1,z).mat([.80,.81,.82],0,.5);B.rod([0,0,0],[0,64,0],2.0,1.15,12);B.at(x,y+63,z,yaw).box(0,0,-1.2,2.3,2.6,7);B.mat([1,.06,.04],0,.5,0,12).box(0,2.6,-2,.5,.5,.5);wm.push([x+Math.sin(yaw)*3,y+64.3,z+Math.cos(yaw)*3,yaw,R()*6]);}
 let rot;{const b2=new Builder();b2.at(0,0,0).mat([.82,.83,.84],0,.45);for(let k=0;k<3;k++){const a=k*2.0944,c=Math.cos(a),s=Math.sin(a),P=(r,w,z)=>[c*r-s*w,s*r+c*w,z];for(const[r0,r1,w0,w1]of[[1,7,.7,1.5],[7,20,1.5,.9],[20,33,.9,.25]])b2.quad(P(r0,-w0*.4,.1),P(r1,-w1*.4,.05),P(r1,w1,-.1),P(r0,w0,-.25),null,true);}b2.rod([0,0,-.8],[0,0,1.3],1.3,.6,10);const g=b2.build(new THREE.Group(),M)[0].geometry;rot=wm.map(w=>{const m=new THREE.Mesh(g,M);m.position.set(w[0],w[1],w[2]);m.rotation.order='YXZ';m.rotation.y=w[3];m.userData.w=w;root.add(m);return m;});}
 // ---- まとめて作る
 const meshes=B.build(root,M),fences=Fc.build(root,fenceM,{cast:false,order:3});for(const m of meshes)if(/^b_(far|town)/.test(m.name))m.castShadow=!low&&/town/.test(m.name);
 const det=meshes.filter(m=>/^b_d/.test(m.name)),sm=meshes.filter(m=>/^b_s\d/.test(m.name)),dD={low:140,mid:260,high:380,ultra:600}[q],sD={low:900,mid:1500,high:2600,ultra:4000}[q];
 // 観客（板 1 枚ずつ。いつもカメラ側を向く）
 {const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.31,0,0,.31,0,0,.31,1.24,0,-.31,1.24,0],3));g.setAttribute('normal',new THREE.Float32BufferAttribute([-.4,.3,1,.4,.3,1,.4,.5,1,-.4,.5,1],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);const a=new Float32Array(crowd.length*3),b=new Float32Array(crowd.length*2);crowd.forEach((c,i)=>{a.set([c[0],c[1],c[2]],i*3);b.set([c[3],c[4]],i*2);});g.setAttribute('aP',new THREE.InstancedBufferAttribute(a,3));g.setAttribute('aQ',new THREE.InstancedBufferAttribute(b,2));g.instanceCount=crowd.length;
  const m=wmat(W,'crowd',{roughness:.85},{uniforms:{tP:{value:people}},vp:'attribute vec3 aP;attribute vec2 aQ;varying vec3 vP;',vn:'{vec2 f=normalize(uCam.xz-aP.xz);objectNormal=normalize(vec3(f.y*objectNormal.x+f.x*objectNormal.z,objectNormal.y,-f.x*objectNormal.x+f.y*objectNormal.z));}',
   v:'{vec2 f=normalize(uCam.xz-aP.xz);float j=max(0.,sin(uT*(5.+aQ.y*4.)+aQ.y*40.))*step(.72,aQ.y)*.16;transformed=vec3(f.y*position.x,position.y+j,-f.x*position.x)+aP;vP=vec3((uv.x+aQ.x)/16.,uv.y,aQ.y);}',p:'uniform sampler2D tP;varying vec3 vP;',color:'vec4 c=texture2D(tP,vP.xy);if(c.a<.45)discard;diffuseColor.rgb=c.rgb*(.65+.5*vP.z);wao=.62;'});
  const me=new THREE.Mesh(g,m);me.frustumCulled=false;me.receiveShadow=true;me.name='crowd';root.add(me);W.crowd=me;}
 // 灯りのにじみ・灯台の光の帯
 const glowG=new THREE.InstancedBufferGeometry();glowG.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));glowG.setIndex([0,1,2,0,2,3]);{const L=lampPos.length,a=new Float32Array((L+1)*4),b=new Float32Array((L+1)*3);lampPos.forEach((l,i)=>{a.set([l.gx??l.x,l.y+(l.k>1?6:0),l.gz??l.z,l.k>1?5.5:2.1],i*4);b.set(l.c,i*3);});a.set([W.lightPos.x,W.lightPos.y,W.lightPos.z,14],L*4);b.set([1,.95,.8],L*3);glowG.setAttribute('a',new THREE.InstancedBufferAttribute(a,4));glowG.setAttribute('b',new THREE.InstancedBufferAttribute(b,3));glowG.instanceCount=L+1;}
 const glowM=new THREE.ShaderMaterial({uniforms:{uLamp:U.uLamp,uWet:U.uWet},vertexShader:'attribute vec4 a;attribute vec3 b;varying vec2 u;varying vec3 c;uniform float uWet;void main(){u=position.xy;vec4 p=viewMatrix*vec4(a.xyz,1.);float d=length(p.xyz);float s=a.w*(1.+uWet*.9)*(1.+d*.0035);p.xy+=position.xy*s;p.xyz*=1.-min(.5,s*.4/d);c=b*smoothstep(3.,25.,d)/(1.+d*.0012);gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec2 u;varying vec3 c;uniform float uLamp;void main(){float r=length(u);float k=pow(max(0.,1.-r),3.)*.55+pow(max(0.,1.-r),14.)*2.2;gl_FragColor=vec4(c*k*uLamp,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false});
 const glow=new THREE.Mesh(glowG,glowM);glow.frustumCulled=false;glow.renderOrder=8;glow.name='glow';root.add(glow);
 const beamG=new THREE.BufferGeometry();{const p=[],a=[];for(const s of[-1,1])for(const y of[0,1]){const L=420,w=15,P=y?[[0,0,0],[s*L,w,0],[s*L,-w,0]]:[[0,0,0],[s*L,0,w],[s*L,0,-w]];P.forEach((v,i)=>{p.push(...v);a.push(i?1:0,i===1?1:i===2?-1:0);});}beamG.setAttribute('position',new THREE.Float32BufferAttribute(p,3));beamG.setAttribute('uv',new THREE.Float32BufferAttribute(a,2));}
 const beam=new THREE.Mesh(beamG,new THREE.ShaderMaterial({vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;void main(){float x=max(u.x,.02);float e=max(0.,1.-abs(u.y/x));gl_FragColor=vec4(vec3(1.,.93,.75)*.16*pow(max(0.,1.-u.x),1.6)*e*e,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,side:THREE.DoubleSide}));beam.position.copy(W.lightPos);beam.frustumCulled=false;beam.name='beam';beam.renderOrder=7;root.add(beam);
 const L2=[{p:V3(),i:0,c:[1,1,1]},{p:V3(),i:0,c:[1,1,1]}],fw=V3(),vis=(m,D,c)=>{const s=m.geometry.boundingSphere;m.visible=s.center.distanceTo(c)-s.radius<D;};
 return{lamps,meshes,
  setEnv(e){glow.visible=U.uLamp.value>.05;beam.visible=e.time==='night';},setLights(k){sigM.uniforms.uN.value=k;},
  update(dt,cam,t){const c=cam.position;for(const m of det)vis(m,dD,c);for(const m of sm)vis(m,sD,c);for(const m of fences)vis(m,500,c);for(const r of rot)r.rotation.z=t*.75+r.userData.w[4];beam.rotation.y=t*.55;W.crowd.visible=Math.hypot(c.x-180,c.z+20)<900||Math.hypot(c.x+560,c.z-60)<500;},
  // 車を照らす近い灯り（夜の街灯・トンネル）
  nearLamps(cam,k,tv){cam.getWorldDirection(fw);const cx=cam.position.x+fw.x*7,cz=cam.position.z+fw.z*7;if(tv>.3){const p=T.project(cx,cz,-1,{});for(let j=0;j<2;j++){const a=T.at(p.s,j?3.6:-3.6,{});L2[j].p.set(a.x,a.y+6.4,a.z);L2[j].i=95*tv*U.uTun.value;L2[j].c=[1,.83,.58];}return L2;}
   if(U.uLamp.value<.5)return[];const o=[];for(const l of lampPos){const d=(l.x-cx)**2+(l.z-cz)**2;if(d<70*70)o.push([d,l]);}o.sort((a,b)=>a[0]-b[0]);for(let j=0;j<k;j++){if(!o[j]){L2[j].i=0;continue;}const l=o[j][1],d=Math.sqrt(o[j][0]);L2[j].p.set(l.x,l.y,l.z);L2[j].i=(l.k>1?900:330)*sstep(48,22,d);L2[j].c=l.c;}return L2;},
  dispose(){atlas.dispose();people.dispose();sigM.dispose();glowM.dispose();beam.material.dispose();}};}
