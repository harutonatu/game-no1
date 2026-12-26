// 車輪：タイヤ・リム・スポーク・ディスク・ナット（回る）、キャリパー（舵だけ）。軸は x、外側が +x、中心が原点、半径 R・幅 1 本ぶん
import * as THREE from './three.js';
import {Parts,mat4,lerp} from './car-mesh.js';
const RUB={c:'#0c0c0d',r:.82,m:0},GR={c:'#030303',r:.95,m:0};
/** 側面の文字の絵（下半分が帯、左上が白） */
let tyreTex;export function tyreMap(){if(tyreTex)return tyreTex;const c=document.createElement('canvas');c.width=1024;c.height=128;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,1024,128);g.fillStyle='#fff';g.font='900 58px "Arial Black",Arial,sans-serif';g.textBaseline='middle';g.textAlign='center';
 g.fillStyle='#5c5c5c';g.fillRect(0,64,1024,64);g.fillStyle='#fff';
 for(const x of[256,768]){g.save();g.translate(x,97);g.scale(1.05,.86);g.fillText('AOMI  SPORT',0,0);g.restore();}
 tyreTex=new THREE.CanvasTexture(c);tyreTex.colorSpace=THREE.SRGBColorSpace;tyreTex.anisotropy=8;tyreTex.wrapS=THREE.RepeatWrapping;return tyreTex;}
export function buildWheel(R,W,D,lv){ // lv 3..0
 const P=new Parts(true),seg=[10,18,44,56][lv],hw=W/2,r0=R*.735;const wh={u:.02,w:.98};const X=mat4(0,0,0,0,0,-Math.PI/2);// lathe の軸 y → x
 const lathe=(pts,M,uvFn,s=seg)=>P.geo(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),s),M,X,uvFn);
 const w=()=>[.02,.98];
 // タイヤ：y=軸方向（+が外）。Lathe は y が上がる向きに並べると外向き
 const sh=[[r0-.004,-hw*.80],[r0+.012,-hw*.90],[lerp(r0,R,.35),-hw*1.0],[lerp(r0,R,.62),-hw*.995],[R-.022,-hw*.93],[R-.007,-hw*.82],[R-.001,-hw*.66]];
 const tread=[];if(lv>1)for(const g of[-.42,-.14,.14,.42]){const a=g*hw*1.2,e=.0045;tread.push([R,a-e-.0015],[R-.007,a-e],[R-.007,a+e],[R,a+e+.0015]);}
 const out=sh.map(p=>[p[0],-p[1]]).reverse();const side=out.slice(1);
 lathe([...sh,...tread,out[0],out[1]],RUB,w);
 // 外の側面は文字つき（半径で v、角度で u）
 {const a=side;lathe(a,{c:'#26272a',r:.72,m:0},(u,v,x,y,z)=>{const r=Math.hypot(y,z),t=(r-lerp(r0,R,.16))/(R*.265*.62);const an=Math.atan2(z,y)/6.283185;return[-u,Math.max(.03,Math.min(.47,(1-(1-t))*.5))];});}
 const rim={c:D.rim,r:.24,m:.92},rimD={c:'#0d0e10',r:.5,m:.6},lip={c:'#c9ccd0',r:.16,m:1};
 // リムの縁と奥の筒
 lathe([[r0-.030,hw*.50],[r0-.020,hw*.72],[r0-.008,hw*.80],[r0-.002,hw*.86]].reverse(),rim,w);lathe([[r0-.002,hw*.86],[r0+.004,hw*.893],[r0+.011,hw*.875]].reverse(),lip,w);
 lathe([[r0-.028,-hw*.85],[r0-.045,-hw*.2],[r0-.034,hw*.52]],rimD,w);// 内側の筒は裏が見えるので下で反転
 {const n=P.i.length,cnt=(seg*2)*3;for(let i=n-cnt;i<n;i+=3){const t=P.i[i+1];P.i[i+1]=P.i[i+2];P.i[i+2]=t;}const vs=(seg+1)*3;for(let i=P.count-vs;i<P.count;i++){P.n[i*3]*=-1;P.n[i*3+1]*=-1;P.n[i*3+2]*=-1;}}
 // ブレーキの円盤と裏のふた
 const rd=R*.56;if(lv>0){P.geo(new THREE.CylinderGeometry(rd,rd,.026,seg),(x,y,z)=>({c:Math.hypot(y,z)<rd*.62?'#141416':'#a6a8ab',r:.38,m:.55,l:Math.hypot(y,z)>rd*.6?6:0}),mat4(-hw*.02,0,0,0,0,-Math.PI/2),w);
  P.geo(new THREE.CylinderGeometry(rd*.55,rd*.58,.05,Math.max(12,seg/2|0)),{c:'#1b1c1e',r:.5,m:.7},mat4(hw*.12,0,0,0,0,-Math.PI/2),w);
  if(lv>2)for(let i=0;i<30;i++){const a=i/30*6.283,r=rd*(.70+.09*(i%3));P.geo(new THREE.CylinderGeometry(.0045,.0045,.0275,6),{c:'#050505',r:.9,m:0},mat4(-hw*.02,Math.cos(a)*r,Math.sin(a)*r,0,0,-Math.PI/2),w);}}
 P.geo(new THREE.CircleGeometry(r0-.03,seg),{c:'#050506',r:.9,m:0},mat4(-hw*.35,0,0,0,Math.PI/2,0),w);
 // スポーク：中心(奥)→縁(手前)へ反った梁。k=2 の印は回転が速いときに消える
 const spoke=(a0,a1,w0,w1,Rm=r0-.006,M=rim)=>{const n=lv>2?12:lv>1?9:lv?4:2;const xs=t=>lerp(hw*.42,hw*.78,Math.pow(t,1.7))+(-.018)*Math.sin(t*Math.PI);
  const F=i=>{const t=1-Math.pow(1-i/(n-1),1.5),r=lerp(R*.105,Rm,t),a=lerp(a0,a1,t*t*(3-2*t)),ww=lerp(w0,w1,t)/2*(1+1.1*Math.pow(Math.max(0,(t-.72)/.28),2.4)+.5*Math.pow(Math.max(0,1-t/.25),2)),dp=lerp(.040,.026,t),c=Math.cos(a),s=Math.sin(a),b=.004;
   return{o:[xs(t),c*r,s*r],u:[0,-s,c],v:[1,0,0],sec:lv>1?[[-ww,-dp],[-ww,-b],[-ww+b*1.3,0],[ww-b*1.3,0],[ww,-b],[ww,-dp]]:[[-ww,-dp],[-ww,0],[ww,0],[ww,-dp]]};};
  const b=P.count;P.loft(n,F(0).sec,F,M,{caps:false});for(let i=b;i<P.count;i++)P.q[i*4+3]=2;P.fix=b;};
 const T=6.283185;const S=D.spoke;
 if(lv===0){for(let i=0;i<5;i++)spoke(i/5*T,i/5*T,.05,.055);}
 else if(S==='v10')for(let i=0;i<5;i++){const a=i/5*T;spoke(a-.10,a-.20,.026,.022);spoke(a+.10,a+.20,.026,.022);}
 else if(S==='y5')for(let i=0;i<5;i++){const a=i/5*T;spoke(a,a+.02,.052,.026);spoke(a+.05,a+.40,.024,.020);spoke(a-.05,a-.30,.020,.016);}
 else if(S==='s7')for(let i=0;i<7;i++){const a=i/7*T;spoke(a,a,.046,.034);}
 else if(S==='s6')for(let i=0;i<6;i++){const a=i/6*T;spoke(a,a,.060,.040);}
 else if(S==='d8')for(let i=0;i<8;i++){const a=i/8*T;spoke(a,a,.030,.036);}
 else for(let i=0;i<8;i++){const a=i/8*T;spoke(a+.03,a+.24,.021,.017);spoke(a-.03,a-.24,.021,.017);}
 // 中心のふたとナット
 const hs=lv>1?28:12;P.geo(new THREE.CylinderGeometry(R*.155,R*.175,.05,hs),rim,mat4(hw*.42-.030,0,0,0,0,-Math.PI/2),w);
 P.geo(new THREE.CylinderGeometry(R*.066,R*.075,.022,lv>1?20:8),{c:'#111215',r:.3,m:.8},mat4(hw*.42+.004,0,0,0,0,-Math.PI/2),w);
 if(lv>0)for(let i=0;i<5;i++){const a=(i+.5)/5*T;P.geo(new THREE.CylinderGeometry(.0105,.0115,.022,6),{c:'#b9bcc0',r:.25,m:1},mat4(hw*.42+.001,Math.cos(a)*R*.118,Math.sin(a)*R*.118,0,0,-Math.PI/2),w);}
 // 速く回るとき：スポークの代わりの、角度でならした円盤（印 3）
 {const b=P.count,rr=[R*.15,R*.3,r0*.62,r0*.82,r0-.03],xs=t=>lerp(hw*.42,hw*.72,Math.pow(t,1.7))-.006;const base=new THREE.Color(D.rim),dk=new THREE.Color('#0a0a0b');
  const col=rr.map((r,i)=>{const cov=[.8,.34,.16,.13,.30][i];return'#'+dk.clone().lerp(base,cov*.75).getHexString();});
  const pts=rr.map(r=>[r,xs((r-R*.105)/(r0-.022-R*.105))]);P.geo(new THREE.LatheGeometry(pts.slice().reverse().map(p=>new THREE.Vector2(p[0],p[1])),seg),(x,y,z)=>{const r=Math.hypot(y,z);let k=0;for(let i=0;i<rr.length;i++)if(Math.abs(rr[i]-r)<Math.abs(rr[k]-r))k=i;return{c:col[k],r:.5,m:.6};},X,w);for(let i=b;i<P.count;i++)P.q[i*4+3]=3;}
 return P.build();}
/** キャリパー（回らない） */
export function buildCaliper(R,W,D,lv){const P=new Parts(true),rd=R*.56,n=lv>1?10:5;const M={c:D.cal,r:.32,m:.15,u:.02,w:.98};
 const F=i=>{const t=i/(n-1),a=lerp(-.52,.52,t),c=-Math.cos(a),s=Math.sin(a),e=.9+.1*Math.sin(t*Math.PI);const r0=rd*.62,r1=rd*1.10*e;return{o:[W*.02,0,0],u:[1,0,0],v:[0,s,c],sec:[[-.05,r0],[-.05,r1],[.048,r1],[.058,r1-.012],[.058,r0+.012],[.05,r0]]};};P.loft(n,F(0).sec,F,M);
 for(let i=0;i<P.count;i++)P.uv[i*2]=.02,P.uv[i*2+1]=.98;return P.build();}
