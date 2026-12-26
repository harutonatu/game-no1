// 塗装の 1 枚絵：上から見た面・左の面・右の面を 1 枚に並べる。地の色＋塗り分け＋車番＋架空のロゴ＋パネルの溝（溝は絵の不透明度 0。シェーダーが読む）
import * as THREE from './three.js';
export const LSPAN=4.8,TOP=2.1,SIDE=1.35; // m。横 4.8m・縦 2.1+1.35*2=4.8m → 正方形
export const uvTop=(x,z)=>[.5+z/LSPAN,1-(TOP/2-x)/LSPAN];                // 絵の右が前、上が左(+x)
export const uvSideL=(y,z)=>[.5-z/LSPAN,1-(TOP+SIDE-y)/LSPAN];           // 左の面：絵の左が前
export const uvSideR=(y,z)=>[.5+z/LSPAN,1-(TOP+2*SIDE-y)/LSPAN];         // 右の面：絵の右が前
export const uvSpot=[.004,1-(TOP+SIDE-.012)/LSPAN];                      // 地の色だけの所（鏡のカバーなど）
const TEAM=['蒼岬','KAIRYU','NAGI OIL','HOKUTO','TIDE','AOMI TYRE','SORA','MINAMO'];
export function drawLivery(cv,{id,S,D,color:C,number=7,style=0}){
 const N=cv.width,g=cv.getContext('2d'),k=N/LSPAN;const d=D;g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.fillStyle=C.hex;g.fillRect(0,0,N,N);
 const face=(o,fn)=>{g.save();if(o==='T'){g.beginPath();g.rect(0,0,N,TOP*k);g.clip();g.setTransform(k,0,0,-k,N/2,TOP/2*k);}else{const y0=o==='L'?TOP+SIDE:TOP+2*SIDE;g.beginPath();g.rect(0,(y0-SIDE)*k,N,SIDE*k);g.clip();g.setTransform(o==='L'?-k:k,0,0,-k,N/2,y0*k);}fn(o);g.restore();};
 const poly=(p,c)=>{g.fillStyle=c;g.beginPath();p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.fill();};
 const text=(o,s,x,y,h,c,{w=900,sk=0,al='center',st,mw=0}={})=>{g.save();g.translate(x,y);g.scale(o==='L'?-1:1,-1);if(o==='T')g.rotate(0);g.transform(1,0,sk,1,0,0);g.font=`${w} 100px "Arial Black","Helvetica Neue",Arial,"Noto Sans CJK JP",sans-serif`;{let q=h/100;if(mw){const u=g.measureText(s).width*q;if(u>mw)q*=mw/u;}g.scale(q,q);}g.textAlign=al;g.textBaseline='middle';if(st){g.strokeStyle=st;g.lineWidth=14;g.lineJoin='round';g.strokeText(s,0,4);}g.fillStyle=c;g.fillText(s,0,4);g.restore();};
 const L=S.car.dims.length/2,a=C.a,b=C.b;
 // --- 上の面
 face('T',()=>{
  if(id==='gt'){poly([[-L,.10],[L,.10],[L,.33],[-L,.33]],a);poly([[-L,.355],[L,.355],[L,.375],[-L,.375]],b);poly([[-L,-.33],[L,-.33],[L,-.10],[-L,-.10]],a);poly([[-L,-.375],[L,-.375],[L,-.355],[-L,-.355]],b);}
  if(id==='mr'){for(const s of[1,-1]){poly([[L,.02*s],[1.2,.26*s],[.2,.30*s],[-.6,.28*s],[-L,.40*s],[-L,.54*s],[-.6,.42*s],[.2,.44*s],[1.3,.42*s],[L,.22*s]],a);poly([[L,.25*s],[1.3,.45*s],[.2,.465*s],[-.6,.445*s],[-L,.57*s],[-L,.59*s],[-.6,.465*s],[.2,.485*s],[1.3,.475*s],[L,.28*s]],b);}}
  if(id==='tc'){poly([[.95,-1.1],[1.50,-1.1],[1.16,1.1],[.61,1.1]],a);poly([[1.56,-1.1],[1.68,-1.1],[1.34,1.1],[1.22,1.1]],b);poly([[-1.25,-1.1],[-1.0,-1.1],[-1.34,1.1],[-1.59,1.1]],a);poly([[-1.72,-1.1],[-1.62,-1.1],[-1.96,1.1],[-2.06,1.1]],b);}
  if(id==='ls'){poly([[-L,-.17],[L,-.17],[L,.17],[-L,.17]],a);poly([[-L,.19],[L,.19],[L,.205],[-L,.205]],a);poly([[-L,-.205],[L,-.205],[L,-.19],[-L,-.19]],a);}
  if(id==='dr'){poly([[-L,.24],[L,.24],[L,.52],[-L,.52]],a);poly([[-L,.545],[L,.545],[L,.565],[-L,.565]],b);poly([[-L,.195],[L,.195],[L,.215],[-L,.215]],b);}
  if(id==='tg'){poly([[-L,-1.1],[-.86,-1.1],[-.86,1.1],[-L,1.1]],a);poly([[-.81,-1.1],[-.765,-1.1],[-.765,1.1],[-.81,1.1]],b);}
  // ボンネットの車番の丸
  const z=d.hoodNum;const rr=id==='mr'?.17:.20,x0=id==='ls'?0:id==='gt'?-.0:0;g.fillStyle='#f3f4f5';g.beginPath();g.arc(z,x0,rr,0,7);g.fill();g.save();g.translate(z,x0);g.rotate(Math.PI/2);text('T',String(number),0,0,rr*1.18,'#101215');g.restore();
  g.save();g.translate(d.roofNum,0);g.rotate(-Math.PI/2);text('T',String(number),0,0,.36,id==='gt'||id==='ls'?C.hex:'#f3f4f5',id==='gt'||id==='ls'?{}:{st:'#101215'});g.restore();
  // 溝：ボンネット・トランク
  gap([d.hood.x.map(p=>[p[1],p[0]]),d.hood.x.map(p=>[p[1],-p[0]])]);gap([[[d.hood.x[0][1],-d.hood.x[0][0]],[d.hood.x[0][1]-.03,0],[d.hood.x[0][1],d.hood.x[0][0]]]]);
  const t=d.trunk.x;gap([t.map(p=>[p[1],p[0]]),t.map(p=>[p[1],-p[0]]),[[t[0][1],-t[0][0]],[t[0][1],t[0][0]]]]);
 });
 function gap(ls,w=.0065){g.lineJoin='round';g.lineCap='round';g.globalCompositeOperation='destination-out';for(const[ww,al]of[[w*2.6,.18],[w,1]]){g.strokeStyle=`rgba(0,0,0,${al})`;g.lineWidth=Math.max(ww,al<1?0:1.15/k);for(const l of ls){g.beginPath();smoothPath(l);g.stroke();}}g.globalCompositeOperation='source-over';}
 function smoothPath(l){g.moveTo(l[0][0],l[0][1]);if(l.length<3){for(const q of l)g.lineTo(q[0],q[1]);return;}for(let i=1;i<l.length-1;i++){const e=i===l.length-2,m=e?l[i+1]:[(l[i][0]+l[i+1][0])/2,(l[i][1]+l[i+1][1])/2];g.quadraticCurveTo(l[i][0],l[i][1],m[0],m[1]);}}
 // --- 横の面
 const ly=S.c.lineY,q=d.door;
 for(const o of['L','R'])face(o,()=>{
  if(id==='gt'){poly([[-.9,.20],[.95,.20],[.95,.235],[-.9,.285]],a);poly([[-.9,.30],[.95,.25],[.95,.262],[-.9,.322]],b);}
  if(id==='mr'){poly([[-L,.66],[-.9,.70],[.2,.46],[1.0,.30],[1.0,.2],[.1,.33],[-.8,.52],[-L,.50]],a);poly([[-L,.47],[-.8,.49],[.1,.30],[1.0,.175],[1.0,.15],[.1,.27],[-.8,.455],[-L,.44]],b);}
  if(id==='tc'){poly([[.45,0],[1.0,0],[1.6,1.35],[1.05,1.35]],a);poly([[1.08,0],[1.2,0],[1.8,1.35],[1.68,1.35]],b);poly([[-1.75,0],[-1.5,0],[-.9,1.35],[-1.15,1.35]],a);poly([[-L,.0],[L,.0],[L,.19],[-L,.23]],b);}
  if(id==='ls'){poly([[-.86,.17],[.88,.17],[.88,.30],[-.86,.30]],a);poly([[-.86,.315],[.88,.315],[.88,.33],[-.86,.33]],a);}
  if(id==='dr'){poly([[-L,.66],[-.5,.58],[.95,.30],[1.0,.10],[-L,.10]],a);poly([[-L,.70],[-.5,.62],[.95,.335],[.95,.315],[-.5,.595],[-L,.675]],b);}
  if(id==='tg'){poly([[-L,0],[-L,1.35],[-.86,1.35],[-.86,.87],[-.40,.40],[.2,.28],[1.0,.26],[1.0,0]],a);poly([[-.81,1.35],[-.765,1.35],[-.765,.875],[-.355,.445],[.21,.335],[1.0,.315],[1.0,.285],[.205,.305],[-.375,.415],[-.81,.87]],b);}
  // 車番の板とロゴ
  const[nz,ny]=d.num;g.fillStyle='#f3f4f5';if(id==='ls'||id==='gt'){g.beginPath();g.arc(nz,ny,.165,0,7);g.fill();}else{const w=.21,h=.15,sk=.05;poly([[nz-w-sk-.014,ny-h-.012],[nz+w-sk+.010,ny-h-.012],[nz+w+sk+.014,ny+h+.012],[nz-w+sk-.010,ny+h+.012]],'#101215');poly([[nz-w-sk,ny-h],[nz+w-sk,ny-h],[nz+w+sk,ny+h],[nz-w+sk,ny+h]],'#f3f4f5');}
  text(o,String(number),nz,ny,.215,'#101215',{sk:id==='tc'||id==='mr'?-.15:0});
  const f=S.d.fa,r=S.d.ra,n=(number*7+style)%TEAM.length,T=i=>TEAM[(n+i)%TEAM.length];const dark=id==='mr'?'#101215':a;
  const re=-L+(id==='mr'?.40:.26),rq=(r-S.d.ar-.05+re)/2,rw=(r-S.d.ar-.05-re),yq=id==='mr'?.585:id==='tc'?.60:.56;
  const on=id==='dr'||id==='tg';text(o,T(2),rq,id==='tg'?.44:id==='dr'?.475:yq,id==='tg'?.055:.075,on||id==='mr'?C.hex:a,{mw:rw});text(o,S.car.name.split(' ').pop(),rq,(id==='tg'?.45:id==='dr'?.49:yq)-.10,.05,id==='mr'?a:on?C.hex:b,{mw:rw});
  text(o,T(1),q.z0-.20,id==='tc'?.50:id==='dr'?.265:.42,.05,id==='tc'||id==='dr'?C.hex:id==='mr'?a:a,{mw:.30});text(o,T(0),q.z1+.24,id==='mr'?.30:on?.31:.40,.05,on?C.hex:a,{mw:.36});
  // 溝：扉・燃料口・前後のつなぎ
  const zt=z=>Math.min(1.3,S.c.yf(z)+.03),R=q.r;
  gap([[[q.z0-.02,zt(q.z0)],[q.z0+.015,.62],[q.z0,.40],[q.z0-.02,q.y0+R],[q.z0-.03,q.y0+.005],[q.z0-R-.05,q.y0],[0,q.y0],[q.z1+R+.05,q.y0+.01],[q.z1,q.y0+.03],[q.z1-.03,q.y0+R+.05],[q.z1-.10,.55],[q.z1-.09,.72],[q.z1-.05,zt(q.z1)]]]);
  gap([[[f+.02,S.R+S.d.ar],[f+.03,.80],[f+.08,.95]].map(p=>p)].slice(0,0));
  gap([[[f+S.d.ar*.80,S.R+S.d.ar*.62],[L-.28,S.R+S.d.ar*.62+.03]],[[r-S.d.ar*.86,S.R+S.d.ar*.5],[-L+.05,S.R+S.d.ar*.5+.03]]]);
  g.globalCompositeOperation='destination-out';g.strokeStyle='#000';g.lineWidth=.006;g.beginPath();g.arc(d.fuel[0],d.fuel[1],.062,0,7);g.stroke();
  // 扉の取っ手（落とし込み）
  const hz=q.z1+.12,hy=ly(hz)-.035;g.fillStyle='rgba(0,0,0,.6)';g.beginPath();g.ellipse(hz,hy,.085,.016,0,0,7);g.fill();
 });
}
export function liveryTexture(size,opt){const cv=document.createElement('canvas');cv.width=cv.height=size;const fix=o=>drawLivery(cv,o);fix(opt);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.redraw=o=>{drawLivery(cv,o);t.needsUpdate=true;};return t;}
