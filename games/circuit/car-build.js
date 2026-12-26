// 車体の組み立て：なめらかな面 → 切り分け（窓・灯り・吸気口・車輪の穴）→ 奥行き・部品・車内
import * as THREE from './three.js';
import {Parts,mat4,lerp,clamp,sstep,sdPoly} from './car-mesh.js';
import {shape,skin} from './car-shape.js';
import {DETAIL} from './car-detail.js';
import {uvTop,uvSideL,uvSideR,uvSpot} from './car-livery.js';
import {buildWheel,buildCaliper} from './car-wheel.js';
// 段階：0=遠い相手 1=近い相手(low のプレイヤーも) 2=mid 3=high 4=ultra
const LV=[{st:.18,nt:14,ne:7,w:0},{st:.080,nt:27,ne:12,w:1},{st:.042,nt:48,ne:22,w:2},{st:.029,nt:66,ne:30,w:2},{st:.026,nt:72,ne:34,w:3}];
const DK={c:'#0a0b0c',r:.55,m:0},BLK={c:'#08090a',r:.30,m:.0},MAT={c:'#050506',r:.92,m:0},CARB={c:'#111316',r:.26,m:.35},CHR={c:'#c4c7ca',r:.14,m:1},INT={c:'#131416',r:.85,m:0},CAGE={c:'#b9bcc0',r:.4,m:.2},FLOOR={c:'#060607',r:.95,m:0,o:.4};
const cache=new Map();
export function buildCar(id,level){const key=id+level;let g=cache.get(key);if(!g)cache.set(key,g=build(id,level));return g;}
export const levelInfo=l=>LV[l];
function build(id,level){const S=shape(id),D=DETAIL[id],{d,c,F,P,R}=S,L=LV[level],car=S.car,dm=car.dims;const M=skin(S,L.st,L.nt,L.ne);
 const paint=new Parts(true),glass=new Parts(),part=new Parts();const near=level>0,fine=level>1;
 const V={front:(x,y,z)=>[x,y],rear:(x,y,z)=>[x,y],side:(x,y,z)=>[z,y],top:(x,y,z)=>[x,z]};
 const SEL={front:(x,y,z,a,b,n)=>z>dm.length/2-.72&&n>-.02,rear:(x,y,z,a,b,n)=>z<-dm.length/2+.32&&n<.02&&(n<-.12||x>.6),side:(x,y,z,a)=>a>.12&&x>.3,top:(x,y,z,a,b)=>b>.25&&y>.4};
 const PT={front:(a,b,o)=>[a,b,S.zF(a,b)-o],rear:(a,b,o)=>[a,b,S.zR(a,b)+o],side:(a,b,o)=>[S.xS(b,a)-o,b,a],top:(a,b,o)=>[a,S.yT(a,b)-o,b]};
 const DIR={front:[0,0,-1],rear:[0,0,1],side:[-1,0,0],top:[0,-1,0]};
 // --- 1) 車輪の穴
 const hub=[[d.fa,d.ar],[d.ra,d.ar]],xin=dm.width/2-.40;
 for(const[za,ar]of hub)M.cut((x,y,z)=>Math.min(ar-Math.hypot(z-za,y-R-.008),x-xin),'p','arch',(x,y,z)=>Math.abs(z-za)<ar+.15);
 // --- 2) 窓
 const dl=D.dlo,ln=dl.rear,rl=Math.hypot(ln[1][0]-ln[0][0],ln[1][1]-ln[0][1]),rn=[(ln[1][1]-ln[0][1])/rl,-(ln[1][0]-ln[0][0])/rl];
 const gSide=(x,y,z)=>{F(x,y,z);const back=(z-ln[0][0])*rn[0]+(y-ln[0][1])*rn[1];return Math.min(.022-P.cs,-P.ws-dl.pillar,-P.roof-dl.head,P.body-dl.belt,back,d.ws[0]-.07-d.wsBow*x*x-z);};
 const gFront=(x,y,z)=>{F(x,y,z);return Math.min(.022-P.ws,-P.cs-(dl.fp||.042),-P.roof-.03,P.body-.003,d.ws[0]+.005-d.wsBow*x*x-z,z+.2);};
 const rg=D.rearGlass,gRear=(x,y,z)=>{F(x,y,z);if(d.rg)return Math.min(.022-P.rg,-P.cs-.06,-P.roof-.045,P.body-.03,-.6-z);return Math.min(.022-P.roof,-P.cs-rg[2],rg[0]-z,z-rg[1],P.body-.03);};
 const cab=(x,y,z)=>y>d.ws[1]-.12;
 for(const[f,s,n]of[[gSide,()=>true,'gS'],[gFront,()=>true,'gF'],[gRear,()=>true,'gR']]){const nr=(x,y,z,a,b,n)=>cab(x,y,z)&&s(a,b,n);const tr=n==='gF'?.022:.016;M.cut((...q)=>f(...q)+tr,'p','trim',nr);if(level>0)M.cut(f,'trim',n,nr);else M.cut(f,'trim',n,nr);}
 if(dl.b<5)M.cut((x,y,z)=>.030-Math.abs(z-dl.b-(y-1)*.12),'gS','trim');
 // --- 3) 灯り・網・吸気口など
 D.cuts.forEach((q,i)=>{if(!near&&q.kind==='vent')return;q.f=sdPoly(q.poly,q.r||0);const sel=SEL[q.view],to=V[q.view];M.cut((x,y,z)=>{const a=to(x,y,z);return-q.f(a[0],a[1]);},g=>g==='p'||g==='blk',q.kind==='blk'?'blk':'c'+i,(x,y,z,a,b,n)=>sel(x,y,z,a,b,n));});
 // --- 4) 裾の黒い帯と床
 M.cut((x,y,z)=>c.yb(z)+.075-y,'p','blk',(x,y,z)=>y<.6&&z>d.ra&&z<d.fa);
 M.cut((x,y,z,a,b,n)=>-b-.55,g=>g==='p'||g==='blk','floor',(x,y)=>y<.45);
 // --- 5) 塗装の絵の貼り分け（上から／横から）
 M.cut((x,y,z)=>{F(x,y,z);if(P.body<P.cab)return Math.min(P.side-P.top,P.side-P.front,P.side-P.rear);return P.cs-Math.max(P.ws,P.roof,P.rg);},'p','pS');
 const ao=(x,y,z,a,b,n)=>({c:'#fff',r:clamp(.42+.58*sstep(.12,.55,y),0,1)*(b<-.2?.6:1)});
 paint.surf(M,'p',ao,{uv:(x,y,z)=>uvTop(x,z)});paint.surf(M,'pS',ao,{uv:(x,y,z)=>x>=0?uvSideL(y,z):uvSideR(y,z)});
 part.surf(M,'trim',{c:'#060607',r:.12,m:0});part.surf(M,'blk',{c:'#101113',r:.40,m:0,o:.9});part.surf(M,'floor',FLOOR);
 const GL={c:'#05080a',a:.60,r:.03,m:0},GD={c:'#030405',a:.86,r:.03,m:0};
 if(near){glass.surf(M,'gF',GL);glass.surf(M,g=>g==='gS'||g==='gR',{...GL,a:.70});}else{for(const t of['gF','gS','gR'])part.surf(M,t,{c:'#06090b',r:.05,m:.2});}
 // 車輪の穴の縁と奥
 const HM={c:'#040405',r:.95,m:0,o:.35};
 paint.wall(M,'arch',(x,y,z)=>[x-.022,y,z],{c:'#fff',r:.35,u:uvSpot[0],w:uvSpot[1]},{filter:a=>a[0]>xin+.05});for(let i=0;i<0;i++);
 part.wall(M,'arch',(x,y,z)=>[Math.max(xin,x-.4),y,z],HM,{filter:a=>a[0]>xin+.05,from:(x,y,z)=>[x-.022,y,z]});
 for(const[za,ar]of hub)for(const s of[1,-1]){const n=near?20:8;for(let i=0;i<n;i++){const a0=-.35+(Math.PI+.7)*i/n,a1=-.35+(Math.PI+.7)*(i+1)/n,q=a=>[xin*s,Math.max(.12,R+Math.sin(a)*(ar+.01)),za+Math.cos(a)*(ar+.01)];const A=q(a0),B=q(a1),C=[xin*s,R*.9,za];part.quad(C,A,B,C,HM,true);const e=dm.width/2-.09;part.quad(A,B,[e*s,B[1],B[2]],[e*s,A[1],A[2]],HM,true);}}
 // 屋根と柱の内張り（窓ごしと運転席から見える裏側）
 if(near)part.surf(M,g=>g==='p'||g==='pS'||g==='trim',{c:'#222327',r:.9,m:0,o:.9},{flip:true,off:(x,y,z,a,b,n)=>[Math.max(0,x-a*.016),y-b*.016,z-n*.016],filter:(x,y,z)=>{F(x,y,z);return P.body>.022&&y>d.ws[1]-.06;}});
 // --- 6) くぼみの中
 D.cuts.forEach((q,i)=>{const tag='c'+i;if(q.kind==='blk')return;const dr=DIR[q.view],dp=q.depth||.05,off=(k)=>(x,y,z)=>[Math.max(0,x+dr[0]*k),y+dr[1]*k,z+dr[2]*k];
  const lamp=q.kind==='lamp',tail=q.kind==='tail';if(!near){part.surf(M,tag,lamp?{c:'#7c8794',r:.18,m:.5,l:0}:tail?{c:'#7a0508',r:.2,m:0,l:2}:MAT);return;}
  part.surf(M,tag,lamp?{c:'#0b0c0e',r:.28,m:.6}:tail?{c:'#ff0a06',r:.35,m:0,l:7}:MAT,{off:off(dp)});
  part.wall(M,tag,off(dp),lamp?{c:'#15171a',r:.25,m:.7}:tail?{c:'#1a0304',r:.3,m:.3}:{c:'#060607',r:.7,m:0,o:.7});
  if(lamp)glass.surf(M,tag,{c:'#0c1014',a:.10,r:.02,m:0});if(tail)glass.surf(M,tag,{c:'#3a0204',a:.30,r:.04,m:0});
  const pt=PT[q.view],[bx0,bx1,by0,by1]=[0,1,2,3].map(k=>q.poly.reduce((m,p)=>k%2?Math.max(m,p[k>>1]):Math.min(m,p[k>>1]),k%2?-9:9));
  // 網・羽板
  const bar=(horiz,v,w,t,o,mat)=>{let run=[];const a0=horiz?Math.max(q.view==='side'?-9:0,bx0):by0,a1=horiz?bx1:by1,n=Math.ceil((a1-a0)/(fine?.034:.085));const flush=()=>{if(run.length>1)for(const s of[1,-1]){part.loft(run.length,fine?[[-t,w],[-t,-w],[t,-w],[t,w]]:[[-t,-w],[t,-w],[t,w]],k=>{const p=run[k];const dir=horiz?(q.view==='side'?[0,1,0]:q.view==='top'?[0,0,1]:[0,1,0]):(q.view==='side'?[0,0,1]:[s,0,0]);return{o:[p[0]*s,p[1],p[2]],u:dir,v:dr};},mat,{caps:false,closed:false});}run=[];};
   for(let k=0;k<=n;k++){const a=a0+(a1-a0)*k/n,A=horiz?a:v,B=horiz?v:a;if(q.f(A,B)<.004)run.push(pt(A,B,o));else flush();}flush();};
  if(q.mesh&&near){const[h,vv]=q.mesh,gm={c:'#0d0e10',r:.38,m:.3,o:.8};if(h)for(let y=by0+h*.6;y<by1;y+=h*(fine?1:1.35))bar(true,y,.012,.0032,.030,gm);if(vv&&fine)for(let x=vv*.5;x<bx1;x+=vv)bar(false,x,.010,.0026,.034,gm);}
  if(q.slat)for(let y=by0+q.slat*.6;y<by1-.01;y+=q.slat)bar(true,y,.018,.006,.018,{c:'#101113',r:.34,m:.2});
  // 光る線とレンズ
  if(q.led)for(const l of q.led){const pts=[];for(let k=0;k<l.length-1;k++){const A=l[k],B=l[k+1],n=Math.max(2,Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1])/(fine?.03:.07)));for(let j=k?1:0;j<=n;j++)pts.push(pt(Math.max(0,lerp(A[0],B[0],j/n)),lerp(A[1],B[1],j/n),lamp?.016:.012));}
   for(const s of[1,-1])part.tube(pts.map(p=>[p[0]*s,p[1],p[2]]),lamp?.0058:.0115,lamp?{c:'#eef4ff',r:.3,m:0,l:1}:{c:'#ff0a08',r:.3,m:0,l:2},fine?8:4,false);}
  if(q.lens)for(const[a,b,r]of q.lens){const o=pt(a,b,.036+r*.9);for(const s of[1,-1]){part.geo(new THREE.CylinderGeometry(r*1.18,r*1.05,r*1.5,fine?28:12,1,true),{c:'#101216',r:.3,m:.7},mat4(o[0]*s,o[1],o[2]-r*.75,Math.PI/2));part.geo(new THREE.CylinderGeometry(r*1.02,r*1.0,r*1.5,fine?28:12,1,false),{c:'#1a1d22',r:.15,m:.9},mat4(o[0]*s,o[1],o[2]-r*.75,Math.PI/2));
    part.geo(new THREE.SphereGeometry(r*.98,fine?24:10,fine?12:6,0,6.3,0,1.35),{c:'#dfe9ff',r:.05,m:.25,l:5},mat4(o[0]*s,o[1],o[2]-r*.62,Math.PI/2,0,0,1,.75,1));part.geo(new THREE.TorusGeometry(r*1.08,r*.07,6,fine?28:12),{c:'#b9bfc6',r:.15,m:1},mat4(o[0]*s,o[1],o[2]));}}
 });
 if(near)details(S,D,{paint,glass,part,fine,level});else{wing(S,D,part,paint,false);}
 if(D.popup)popup(S,D,part,paint,near,fine);
 const wW=[.265,.305].map(w=>w*(id==='ls'?.86:id==='tg'?.80:id==='tc'?.93:1));
 return{paint:paint.build(),glass:near?glass.build():null,part:part.build(),wheel:buildWheel(R,.28,D,L.w),caliper:near?buildCaliper(R,.28,D,L.w):null,R,wW,
  hubs:[[dm.width/2-.018,d.fa],[dm.width/2-.010,d.ra]],D,S,tris:0};
}
// 起き上がった前照灯：ボンネットから生えた、ふたが車体の色の箱。前の面に四角い灯り
function popup(S,D,part,paint,near,fine){const{x,z,w,h,d}=D.popup,yb=(a,b)=>S.yT(a,b)-.012,top=S.yT(x,z)+h,f=z+d*.5,r=z-d*.5;
 for(const s of[1,-1]){const F=i=>{const t=i?1:-1,X=x+t*w/2;return{o:[X*s,0,0],u:[0,0,1],v:[0,1,0],sec:[[r,yb(X,r)],[r+.05,top-.022],[f-.02,top],[f,top-.012],[f-.014,yb(X,f)]]};};
  const b=paint.count;paint.loft(2,F(0).sec,F,{c:'#fff',r:1});for(let i=b;i<paint.count;i++){paint.uv[i*2]=uvSpot[0];paint.uv[i*2+1]=uvSpot[1];}
  const y0=yb(x,f)+.026,y1=top-.020,cy=(y0+y1)/2,H=y1-y0;if(H<.02)continue;
  part.box(w*.90,H,.008,{c:'#0b0c0e',r:.3,m:.4},x*s,cy,f-.004);if(!near)part.box(w*.8,H*.72,.004,{c:'#8c97a4',r:.18,m:.5,l:0},x*s,cy,f+.003);
  else{part.box(w*.80,H*.76,.006,{c:'#dfe9ff',r:.06,m:.25,l:5},x*s,cy,f+.002);for(const k of fine?[-.3,-.1,.1,.3]:[0])part.box(.004,H*.76,.004,{c:'#8f98a3',r:.2,m:.8},(x+k*w)*s,cy,f+.006);
   part.box(w*.84,.006,.012,{c:'#b9bfc6',r:.15,m:1},x*s,y1-.004,f+.002);part.box(w*.84,.006,.012,{c:'#b9bfc6',r:.15,m:1},x*s,y0+.004,f+.002);}}}
function wing(S,D,part,paint,near){const w=D.wing;const chord=t=>w.chord*(1-.12*t*t);const af=[[0,0],[.06,.040],[.18,.070],[.38,.080],[.62,.064],[.85,.036],[1,.014],[.85,.002],[.6,.012],[.35,.016],[.12,-.006],[.03,-.012]];const n=near?25:5;
 const sec=t=>{const c=chord(t),a=.27+.05*(1-t*t);return af.map(([u,v])=>{const z=-(u-.4)*c,y=v*c*.95;return[z*Math.cos(a)-y*Math.sin(a)*0+0,-z*Math.sin(a)*1+y];});};
 if(w.duck){// 跳ね上がったトランクの端：車体に沿う低い羽
  const F=i=>{const x=lerp(-w.span,w.span,i/(n-1)),t=Math.abs(x)/w.span,y0=S.yT(Math.abs(x)*.98,w.z+.06),h=.052*(1-.55*Math.pow(t,3));return{o:[x,y0,w.z+.05*t*t],u:[0,0,1],v:[0,1,0],sec:[[.15,-.01],[.06,.008],[-.04,h*.62],[-.095,h],[-.105,h-.004],[-.085,-.02]]};};
  const spot={c:'#fff',r:.9,u:uvSpot[0],w:uvSpot[1]};const b=paint.count;paint.loft(n,F(0).sec,F,CARB2(spot),{smooth:false});for(let i=b;i<paint.count;i++){paint.uv[i*2]=uvSpot[0];paint.uv[i*2+1]=uvSpot[1];}return;}
 part.loft(n,af,i=>{const x=lerp(-w.span,w.span,i/(n-1)),t=Math.abs(x)/w.span;return{o:[x,w.y-.018*t*t,w.z],u:[0,0,1],v:[0,1,0],sec:sec(t)};},CARB,{smooth:near});
 // 後ろの縁の立ち上がり（車体の色。真後ろからも羽が読める）
 {const b=paint.count,F=i=>{const x=lerp(-w.span,w.span,i/(n-1)),t=Math.abs(x)/w.span,c=chord(t),a=.27+.05*(1-t*t);return{o:[x,w.y-.018*t*t+.6*c*Math.sin(a)+.004,w.z-.6*c*Math.cos(a)],u:[0,0,1],v:[0,1,0]};};paint.loft(n,[[.010,-.012],[.004,.034],[-.004,.034],[-.004,-.012]],F,{c:'#fff',r:1});for(let i=b;i<paint.count;i++){paint.uv[i*2]=uvSpot[0];paint.uv[i*2+1]=uvSpot[1];}}
 // 翼端板
 for(const s of[1,-1]){const x=(w.span+.006)*s,t=w.tip,b=[[.125,-.035],[.150,.012],[.135,.040],[-.10,.068],[-.165,.074],[-.176,.05],[-.170,-t*.42],[-.150,-t*.55],[-.06,-t*.60],[.03,-t*.44]];part.loft(2,b,i=>({o:[x+(i?.006:-.006),w.y,w.z],u:[0,0,1],v:[0,1,0]}),CARB);
  // 支柱（根もとが太い白鳥の首）
  const px=w.px*s,yb=S.yT(w.px,w.pz)-.01,m=near?8:2;part.loft(m,[[-1,-1],[1,-1],[1,1],[-1,1]],i=>{const k=i/(m-1),z=lerp(w.pz,w.z+.03,k*k*(3-2*k)),y=lerp(yb,w.y+.004,k),h=lerp(.085,.045,k);return{o:[px,y,z],u:[.006,0,0],v:[0,0,h]};},CARB,{caps:true});}}
const CARB2=m=>m;
function details(S,D,{paint,glass,part,fine,level}){const{d,c,F,P,R,car,id}=S,dm=car.dims,PI=Math.PI,L=dm.length/2;const spot=M=>({c:'#fff',r:1,u:uvSpot[0],w:uvSpot[1],...M});
 wing(S,D,part,paint,fine);
 const loop=(n,f)=>{for(let i=0;i<n;i++)f(i,i/(n-1));};
 // 前の羽（床板の先）
 {const n=fine?28:12,y=c.yb(d.fa+.5)-.012,pts=[];const z1=d.fa+.42;loop(n,(i,t)=>{const a=t*1.38,dx=Math.sin(a),dz=Math.cos(a);const h=S.hit(0,.19,z1-.35,dx,0,dz,1.7);pts.push([dx*h,dz*h+z1-.35,dx,dz]);});for(const s of[1,-1])part.loft(n,[[-.22,0],[.030,0],[.042,.006],[.030,.013],[-.22,.013]],i=>{const p=pts[i];return{o:[p[0]*s,y,p[1]],u:[p[2]*s,0,p[3]],v:[0,1,0]};},{c:'#0a0b0c',r:.55,m:0});}
 // 裾の羽
 {const za=d.fa-d.ar-.015,zb=d.ra+d.ar+.015,n=fine?16:6;for(const s of[1,-1])part.loft(n,[[-.12,0],[.030,0],[.036,.028],[.026,.030],[.018,.013],[-.12,.013]],i=>{const z=lerp(za,zb,i/(n-1)),x=S.xS(.21,z);return{o:[x*s,.082,z],u:[s,0,0],v:[0,1,0]};},{c:'#0a0b0c',r:.55,m:0});}
 // 後ろの整流板
 const zr=S.zR(0,.30);for(const x of D.fins)for(const s of[1,-1])part.loft(2,[[.42,.012],[-.045,.17],[-.045,.02],[.0,-.0]],i=>({o:[(x+(i?.007:-.007))*s,.115,zr],u:[0,0,1],v:[0,1,0]}),CARB);
 // 排気管
 for(const[x,y,r]of D.exh){const z=S.zR(Math.abs(x),y);for(const s of D.exh1||x*((D.exh.find(e=>e[0]===-x)||[0])[0])<0?[1]:[1,-1]){const sg=fine?24:12;const g=new THREE.LatheGeometry([[r*.86,-.10],[r*.86,.030],[r*.93,.038],[r,.030],[r,-.10]].map(p=>new THREE.Vector2(...p)).reverse(),sg);part.geo(g,{c:'#8d8a86',r:.22,m:1},mat4(x*s,y,z-.012,-PI/2));part.geo(new THREE.LatheGeometry([[r*.86,.034],[r*.84,-.10],[.001,-.10]].map(p=>new THREE.Vector2(...p)),sg),{c:'#0b0a0a',r:.8,m:.3},mat4(x*s,y,z-.012,-PI/2));}}
 // 後ろの赤い灯り（中央の高い所・雨の日の灯り）
 {const y=id==='tc'?1.315:id==='ls'?.90:.0;const zc=S.zR(0,.27);part.box(.16,.042,.02,{c:'#ff0a08',r:.3,m:0,l:3},0,.27,zc-.004);}
 // ドアミラー：なめらかな殻＋鏡＋支え
 {const[mx,my,mz]=D.mirror,sg=fine?26:12;for(const s of[1,-1]){const g=new THREE.SphereGeometry(1,sg,sg*.6|0),a=g.attributes.position;for(let i=0;i<a.count;i++){let x=a.getX(i),y=a.getY(i),z=a.getZ(i);const q=v=>Math.sign(v)*Math.pow(Math.abs(v),.78);x=q(x);y=q(y);if(z<-.28)z=-.28-(z+.28)*.05;y*=1-.12*x;a.setXYZ(i,x*.112,y*.062,z*.095);}g.computeVertexNormals();const m=mat4(mx*s,my,mz,0,-.10*s,0,s,1,1);paint.geo(g,spot({r:.95}),m);
   part.geo(new THREE.CircleGeometry(1,20),{c:'#33404d',r:.22,m:0},mat4(mx*s,my,mz-.038,0,PI-.10*s,0,.094,.047,1));
   const bx=S.xS(my-.085,mz+.02)-.03;part.tube([[bx*s,my-.085,mz+.02],[lerp(bx,mx,.5)*s,my-.070,mz+.02],[(mx-.03)*s,my-.045,mz+.015]],.013,{c:'#0c0d0e',r:.35,m:.1},6);}}
 // 扉の取っ手
 {const z=D.door.z1+.12,y=c.lineY(z)-.030;for(const s of[1,-1]){const n=8;part.loft(n,[[-.004,-.010],[.010,-.008],[.012,.006],[-.004,.010]],i=>{const q=z+.075-.15*i/(n-1),t=i/(n-1);const x=S.xS(y,q)-.004+Math.sin(t*PI)*.004;return{o:[x*s,y,q],u:[s,0,0],v:[0,1,0]};},{c:'#101214',r:.2,m:.3});}}
 // ワイパー
 {const W=(x0,z0,x1,z1)=>{const n=8,pts=[];for(let i=0;i<n;i++){const t=i/(n-1),x=lerp(x0,x1,t),z=lerp(z0,z1,t);pts.push([x,S.yT(Math.abs(x),z)+.012,z]);}part.tube(pts,.0055,{c:'#070707',r:.5,m:0},5);};const z=d.ws[0]-.10;W(-.52,z-.13,.02,z-.10);W(.02,z-.02,.56,z-.17);}
 // けん引の輪
 part.geo(new THREE.TorusGeometry(.026,.006,6,16),{c:'#d01010',r:.5,m:0},mat4(.30,id==='mr'?.30:.52,S.zF(.30,id==='mr'?.30:.52)+.012,0,PI/2,0));
 // 屋根の小さなアンテナ
 if(id==='tc'||id==='ls'||D.ant){const z=D.ant||(id==='tc'?-.95:-.62),y=S.yT(0,z);part.loft(2,[[.07,-.005],[-.06,-.005],[-.06,.045],[-.03,.045]],i=>({o:[i?.008:-.008,y,z],u:[0,0,1],v:[0,1,0]}),{c:'#0b0c0d',r:.3,m:0});}
 // ---- 車内
 const zc=d.ws[0],yB=z=>c.bw(z),z0=zc-.12,z1=D.back?D.back:id==='gt'?-1.05:id==='mr'?-.52:id==='tc'?-1.35:-.85,n=8,belt=d.ws[1]-.02;
 for(let i=0;i<n;i++){const a=lerp(z0,z1,i/n),b=lerp(z0,z1,(i+1)/n);for(const s of[1,-1]){const xa=yB(a)-.0,xb=yB(b)-.0;const q=[[xa*s,belt+.005,a],[xb*s,belt+.005,b],[(xb+.02)*s,.2,b],[(xa+.02)*s,.2,a]];part.quad(...q,INT,true);}}
 {const w=D.back?c.W(0)-.14:.9;part.quad([-w,.2,z0],[w,.2,z0],[w,.2,z1],[-w,.2,z1],INT,true);}
 {const w=yB(z1),r=id==='mr'?S.yT(0,z1)-.09:belt+.0;part.quad([-w,.2,z1],[w,.2,z1],[w*.92,r,z1-.03],[-w*.92,r,z1-.03],INT,true);if(D.back||id==='gt'||id==='ls'||id==='tc'){const z2=D.shelf||z1-.7,kw=D.shelf?.95:.7;part.quad([-w,belt-.03,z1],[w,belt-.03,z1],[w*kw,belt-.03,z2],[-w*kw,belt-.03,z2],INT,true);}}
 // ダッシュボード
 const dx=-.36,dy=belt;const zd=zc-.62+(id==='mr'?-.06:0);S.dash={x:dx,z:zd,y:dy};
 {const m=fine?22:10,wd=yB(zd)-.01;part.loft(m,Array(9).fill([0,0]),i=>{const x=lerp(-wd,wd,i/(m-1)),h=.055*Math.exp(-Math.pow((x-dx)/.19,4)),y=dy-.045+h;return{o:[x,y,zd],u:[0,0,1],v:[0,1,0],sec:[[.52,-.02],[.30,-.004-h*.8],[.10,.0],[.02,-.002],[-.012,-.016],[-.004,-.05],[.03,-.10-h],[.02,-.26-h],[.5,-.3-h]]};},{c:'#0e0f10',r:.8,m:0},{smooth:true});
  // 計器盤の先と窓の下端をつなぐ板
  for(let i=0;i<m-1;i++){const q=(x,k)=>{const zb=zc-d.wsBow*x*x-.01;return k?[x,S.yT(Math.abs(x),zb+.06)-.007,zb+.06]:[x,dy-.085,Math.min(zd+.42,zb-.03)];};const a=lerp(-wd,wd,i/(m-1)),b=lerp(-wd,wd,(i+1)/(m-1));part.quad(q(a,0),q(a,1),q(b,1),q(b,0),{c:'#0a0a0b',r:.9,m:0},true);}}
 // ルームミラー
 {const z=d.ws[2]+.10,y=S.yT(0,z)-.075;part.box(.23,.058,.018,{c:'#0c0d0f',r:.5,m:0},0,y,z,-.12,.12);part.geo(new THREE.PlaneGeometry(.215,.046),{c:'#33404d',r:.22,m:0},mat4(0,y,z-.0105,.12,Math.PI+.12,0));part.box(.014,.07,.014,{c:'#0c0d0f',r:.5,m:0},0,y+.045,z+.01);}
 // 座席（肩の張った競技用）と運転手
 const sy=.20,sz=D.seat;const seat=(x)=>{const m=fine?10:5;const F=i=>{const t=i/(m-1),w=lerp(.20,.17,t)+.055*Math.exp(-Math.pow((t-.62)/.16,2)),y=sy+.12+t*.68*(dm.height/1.27),z=sz-.10-t*.20;const b=.10*(1-t*.5);return{o:[x,y,z],u:[1,0,0],v:[0,.25,1],sec:[[-w,b],[-w*.8,.01],[0,-.015],[w*.8,.01],[w,b],[w*1.02,b*.4],[w*.9,-.06],[-w*.9,-.06],[-w*1.02,b*.4]]};};part.loft(m,F(0).sec,F,{c:'#17181b',r:.8,m:0},{smooth:true});part.box(.42,.12,.46,{c:'#17181b',r:.85,m:0},x,sy+.06,sz+.14,-.12);for(const s of[1,-1])part.box(.045,.46,.006,{c:'#b01218',r:.7,m:0},x+s*.075,sy+.44*(dm.height/1.27),sz-.085,-.28);};
 seat(dx);seat(-dx);
 // ロールケージ
 const roofY=(x,z)=>S.yT(x,z)-.07;const zh=sz-.30;const cx=.47,cg=(p,r=.019)=>part.tube(p,r,CAGE,fine?10:6);
 const wx=(z,y)=>c.bw(z)-d.tum*(y-.86)-.07;const hy=roofY(.3,zh);
 cg([[-wx(zh,.5)+.1,.2,zh],[-wx(zh,.8),.8,zh],[-(wx(zh,hy)),hy-.05,zh],[-(wx(zh,hy)-.07),hy,zh],[wx(zh,hy)-.07,hy,zh],[wx(zh,hy),hy-.05,zh],[wx(zh,.8),.8,zh],[wx(zh,.5)-.1,.2,zh]],.021);
 cg([[-.55,.35,zh],[.42,hy-.04,zh]]);for(const s of[1,-1])cg([[(wx(zh,hy)-.05)*s,hy-.02,zh],[.55*s,belt-.05,z1-.02]]);
 for(const s of[1,-1]){const q=z=>{const y=roofY(.40,z);return[(wx(z,y)-.02)*s,y-.015,z];};cg([q(zh),q(lerp(zh,sz+.10,.5)),q(sz+.10)],.016);}
}
/** 運転手だけの形（コクピット視点では消す） */
export function buildDriver(id){const S=shape(id),D=DETAIL[id],P=new Parts(),sz=D.seat,h=S.car.dims.height/1.27,x=-.36,hy=Math.min(.96*h,S.yT(.3,sz-.02)-.20);
 P.geo(new THREE.SphereGeometry(.132,20,14),(a,y,z)=>({c:y>hy+.055&&Math.abs(a-x)<.035?'#e03a18':'#eceef0',r:.2,m:0}),mat4(x,hy,sz-.02,0,0,0,.95,1.03,1.12));
 P.geo(new THREE.SphereGeometry(.134,16,8,PI2(.06),PI2(.38),1.18,.52),{c:'#0a0d12',r:.05,m:.5},mat4(x,hy,sz-.018,0,0,0,.97,1.03,1.13));
 P.loft(6,Array(8).fill(0).map((_,i)=>[Math.cos(i/8*6.283),Math.sin(i/8*6.283)]),i=>{const t=i/5,w=[.17,.18,.20,.215,.17,.06][i],q=[.12,.12,.125,.12,.09,.055][i];return{o:[x,.30+t*(hy-.42),sz+.0-t*.02],u:[w,0,0],v:[0,0,q]};},{c:'#1c2638',r:.8,m:0},{smooth:true});
 const dz=S.d.ws[0]-.62-.14;for(const s of[1,-1])P.tube([[x+.20*s,hy-.22,sz+.02],[x+.24*s,hy-.38,sz+.20],[x+.15*s,wheelY(S)+.01,wheelZ(S)-.03]],t=>.052-.018*t,{c:'#1c2638',r:.8,m:0},8);
 return P.build();}
const PI2=f=>f*Math.PI*2;
export const wheelY=S=>S.d.ws[1]-.165,wheelZ=S=>S.d.ws[0]-.62-.13+(S.id==='mr'?-.06:0);
/** ハンドル */
export function buildSteer(){const P=new Parts(),K={c:'#0e0f10',r:.75,m:0};P.geo(new THREE.TorusGeometry(.165,.0155,10,40),(x,y)=>({c:y>.155&&Math.abs(x)<.012?'#d8141c':'#0e0f10',r:.75,m:0}));P.box(.30,.032,.012,{c:'#1c1e21',r:.4,m:.6},0,0,-.004);P.box(.034,.15,.012,{c:'#1c1e21',r:.4,m:.6},0,-.08,-.004);P.geo(new THREE.CylinderGeometry(.045,.05,.03,20),K,mat4(0,0,-.004,Math.PI/2));for(const[x,y,c]of[[-.075,.0,'#2fae4a'],[.075,.0,'#c02020'],[-.055,-.02,'#d0a020'],[.055,-.02,'#2060c0']])P.geo(new THREE.CylinderGeometry(.008,.008,.012,10),{c,r:.4,m:0},mat4(x,y,-.014,Math.PI/2));return P.build();}
