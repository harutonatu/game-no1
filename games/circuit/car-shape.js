// 車体の形：4 台の曲線の表と、そこから作る 1 つのなめらかな距離のような関数 F(x,y,z)（中が負）
import {curve,clamp,smin,smax,sstep,Surf} from './car-mesh.js';
import {CARS} from './car-specs.js';
// 曲線はすべて [前後位置 z, 値]。z は前が +。車体の中心が 0
//  yc=中心線の高さ(ボンネット→車室の下→トランク) yf=フェンダーの峰の高さ xf=峰の横位置 W=横幅の半分
//  hb=ボンネットの盛り上がり bw=窓の下端の半幅 roof=屋根の線 ws=[下端 z,y, 上端 z,y] tum=横窓の傾き
//  zn/zr=前後の面の横顔 [高さ y, z] ins=横の面の引っ込み [高さ y, 引っ込み] lineY=横の折れ目の高さ
export const SHAPES={
 gt:{fa:1.42,ra:-1.30,ar:.374,fl:[.022,.03],
  yc:[[2.35,.60],[2.1,.675],[1.7,.765],[1.2,.835],[.7,.885],[.2,.90],[-.5,.90],[-1.2,.90],[-1.8,.905],[-2.15,.935],[-2.35,.955]],
  yf:[[2.35,.59],[2.05,.70],[1.75,.80],[1.42,.855],[1.0,.852],[.5,.838],[0,.835],[-.5,.85],[-.9,.885],[-1.28,.925],[-1.7,.93],[-2.35,.915]],
  xf:[[2.3,.66],[1.42,.77],[.7,.79],[0,.80],[-.8,.79],[-1.3,.79],[-2.3,.72]],cf:.9,
  W:[[2.35,.90],[1.9,.945],[1.42,.955],[.95,.925],[.2,.912],[-.4,.925],[-.9,.962],[-1.3,.972],[-1.8,.95],[-2.35,.90]],
  hb:[[2.2,0],[1.7,.022],[.8,.03],[.5,.02],[.3,0]],xb:.40,
  ws:[.74,.865,-.10,1.235],wsBow:.24,roof:[[.4,1.16],[-.1,1.245],[-.45,1.27],[-.9,1.235],[-1.4,1.125],[-1.9,.975],[-2.3,.83]],rc:.10,
  bw:[[.9,.72],[.4,.765],[-.4,.775],[-1.0,.735],[-1.6,.62],[-2.2,.50]],tum:.47,tc:.18,k:[[.7,.03],[-.2,.03],[-.9,.12],[-1.6,.20],[-2.2,.16]],rCab:.16,
  zn:[[.08,2.20],[.2,2.27],[.38,2.31],[.55,2.29],[.66,2.23],[.8,2.10]],nsw:.46,nsp:2.4,
  zr:[[.1,-2.12],[.25,-2.22],[.45,-2.29],[.62,-2.265],[.80,-2.265],[.92,-2.32],[1.05,-2.34]],rsw:.20,rsp:3,
  ins:[[.08,.075],[.2,.035],[.36,.018],[.52,.004],[.64,0],[.76,.022],[.9,.09]],ledge:.016,lineY:[[2.2,.66],[1,.665],[0,.69],[-1,.725],[-2.2,.77]],
  scal:[.045,.40,.14,-.75,.95],rs:.16,rf:.14,rr:.07,yb:[[2.35,.14],[1.9,.115],[0,.115],[-1.6,.13],[-2.35,.30]]},
 mr:{fa:1.36,ra:-1.32,ar:.374,fl:[.02,.028],
  yc:[[2.35,.45],[2.1,.53],[1.7,.615],[1.3,.68],[.9,.75],[.3,.80],[-.6,.84],[-1.2,.86],[-1.8,.885],[-2.35,.93]],
  yf:[[2.35,.47],[2.0,.63],[1.7,.755],[1.36,.812],[1.0,.79],[.5,.745],[0,.77],[-.5,.82],[-.9,.875],[-1.32,.915],[-1.8,.915],[-2.35,.90]],
  xf:[[2.3,.66],[1.36,.80],[.7,.82],[0,.80],[-.8,.80],[-1.3,.81],[-2.3,.74]],cf:1.0,
  W:[[2.35,.92],[1.9,.965],[1.36,.975],[.9,.94],[.3,.915],[-.3,.93],[-.8,.975],[-1.32,.995],[-1.8,.975],[-2.35,.92]],
  hb:[[2.0,0],[1.7,-.012],[1.2,-.012],[.95,0]],xb:.46,
  ws:[1.20,.725,.20,1.11],wsBow:.27,roof:[[.7,1.03],[.3,1.115],[-.05,1.15],[-.5,1.125],[-1.0,1.045],[-1.5,.955],[-2.0,.88],[-2.4,.82]],rc:.13,
  bw:[[1.3,.62],[.8,.735],[.2,.775],[-.4,.745],[-.9,.64],[-1.5,.52],[-2.2,.44]],tum:.50,tc:.25,k:[[1.2,.03],[.2,.03],[-.5,.08],[-1.2,.16],[-2,.14]],rCab:.17,
  zn:[[.06,2.17],[.16,2.24],[.28,2.27],[.40,2.245],[.52,2.16],[.65,2.09],[.8,2.02]],nsw:.50,nsp:2.2,
  zr:[[.1,-2.05],[.3,-2.14],[.5,-2.20],[.66,-2.19],[.80,-2.19],[.90,-2.24],[1.05,-2.27]],rsw:.22,rsp:3,
  ins:[[.06,.06],[.18,.018],[.32,.01],[.46,.004],[.58,0],[.72,.02],[.9,.10]],ledge:.018,lineY:[[2.2,.50],[1,.565],[0,.62],[-1,.70],[-2.2,.76]],
  scal:[.085,.47,.15,-.78,.62],rs:.125,rf:.13,rr:.06,yb:[[2.35,.12],[1.9,.095],[0,.095],[-1.5,.11],[-2.35,.33]]},
 tc:{fa:1.36,ra:-1.28,ar:.366,fl:[.045,.05],
  yc:[[2.3,.76],[2.1,.835],[1.8,.875],[1.3,.915],[.85,.95],[.2,.95],[-.6,.96],[-1.4,.985],[-1.8,.99],[-2.05,1.0],[-2.3,1.01]],
  yf:[[2.3,.74],[2.05,.825],[1.75,.872],[1.36,.895],[.8,.905],[.2,.915],[-.6,.935],[-1.28,.955],[-1.8,.962],[-2.3,.96]],
  xf:[[2.3,.72],[1.36,.80],[.5,.81],[-1.3,.81],[-2.3,.78]],cf:1.4,
  W:[[2.3,.885],[1.9,.90],[1.36,.905],[.6,.895],[-.6,.90],[-1.28,.912],[-1.8,.90],[-2.3,.875]],
  hb:[[2.0,0],[1.7,.018],[.9,.022],[.6,0]],xb:.44,
  ws:[.88,.935,.10,1.335],wsBow:.20,roof:[[.4,1.31],[.05,1.36],[-.4,1.38],[-.9,1.36],[-1.4,1.30],[-1.8,1.22]],rc:.07,
  bw:[[1.0,.72],[.5,.765],[-.4,.785],[-1.0,.765],[-1.5,.70],[-1.9,.62]],tum:.36,tc:.12,k:[[.8,.03],[-.8,.03],[-1.3,.06],[-1.8,.06]],rCab:.12,
  rg:[-1.72,1.00,-1.10,1.36],rgBow:.12,
  zn:[[.08,2.12],[.2,2.18],[.45,2.21],[.66,2.205],[.78,2.18],[.9,2.10]],nsw:.36,nsp:2.8,
  zr:[[.1,-2.08],[.25,-2.17],[.5,-2.20],[.62,-2.16],[.85,-2.15],[.97,-2.19],[1.1,-2.20]],rsw:.15,rsp:3.4,
  ins:[[.08,.05],[.2,.022],[.38,.012],[.6,.006],[.70,0],[.82,.014],[.96,.055]],ledge:.022,lineY:[[2.2,.745],[1,.75],[0,.765],[-1,.785],[-2.2,.80]],
  scal:[.035,.42,.13,-.70,.90],rs:.10,dr:.055,rf:.10,rr:.06,yb:[[2.3,.15],[1.9,.125],[0,.125],[-1.6,.14],[-2.3,.28]]},
 ls:{fa:1.24,ra:-1.18,ar:.342,fl:[.022,.03],
  yc:[[2.0,.56],[1.8,.64],[1.5,.715],[1.1,.77],[.7,.81],[.1,.83],[-.8,.83],[-1.3,.835],[-1.7,.86],[-2.0,.89]],
  yf:[[2.0,.56],[1.75,.69],[1.5,.77],[1.24,.812],[.9,.80],[.4,.775],[0,.775],[-.5,.80],[-.85,.835],[-1.18,.86],[-1.5,.855],[-2.0,.82]],
  xf:[[2.0,.58],[1.24,.69],[.5,.71],[-.5,.71],[-1.2,.70],[-2.0,.62]],cf:1.1,
  W:[[2.0,.80],[1.6,.855],[1.24,.868],[.8,.838],[.2,.825],[-.4,.838],[-.85,.868],[-1.18,.878],[-1.6,.855],[-2.0,.80]],
  hb:[[1.7,0],[1.4,.018],[.8,.022],[.5,0]],xb:.34,
  ws:[.72,.79,.02,1.15],wsBow:.22,roof:[[.4,1.10],[.0,1.17],[-.32,1.20],[-.7,1.165],[-1.1,1.06],[-1.5,.92],[-1.9,.78]],rc:.12,
  bw:[[.9,.62],[.4,.675],[-.3,.685],[-.8,.64],[-1.3,.53],[-1.8,.42]],tum:.46,tc:.2,k:[[.7,.03],[-.2,.03],[-.7,.10],[-1.3,.18],[-1.9,.14]],rCab:.17,
  zn:[[.08,1.86],[.2,1.93],[.36,1.965],[.52,1.94],[.64,1.86],[.78,1.7]],nsw:.46,nsp:2.3,
  zr:[[.1,-1.80],[.25,-1.90],[.42,-1.96],[.6,-1.935],[.76,-1.93],[.87,-1.97],[1.0,-1.99]],rsw:.24,rsp:2.6,
  ins:[[.08,.06],[.2,.028],[.34,.014],[.48,.003],[.58,0],[.70,.022],[.84,.09]],ledge:.012,lineY:[[2,.58],[1,.59],[0,.61],[-1,.65],[-2,.70]],
  scal:[.05,.40,.13,-.62,.85],rs:.17,rf:.16,rr:.09,yb:[[2.0,.14],[1.7,.115],[0,.115],[-1.4,.13],[-2.0,.27]]},
};
const cache={};
export function shape(id){if(cache[id])return cache[id];const d=SHAPES[id],car=CARS.find(c=>c.id===id),R=car.dims.wheelR;
 const c={};for(const k of['yc','yf','xf','W','hb','bw','roof','k','yb'])c[k]=curve(d[k],k==='roof'?.09:.07);c.zn=curve(d.zn,.025);c.zr=curve(d.zr,.018);c.ins=curve(d.ins,.04);c.lineY=curve(d.lineY,.1);
 const[zc,yc0,zh,yh]=d.ws,wl=Math.hypot(zc-zh,yh-yc0),wny=(zc-zh)/wl,wnz=(yh-yc0)/wl;let gz,gny,gnz;if(d.rg){const[a,b,e,f]=d.rg,l=Math.hypot(e-a,f-b);gny=(e-a)/l;gnz=-(f-b)/l;}
 const P={ws:0,roof:0,cs:0,rg:-9,body:0,cab:0,top:0,side:0,front:0,rear:0,bot:0},st=Math.sqrt(1+d.tum*d.tum),T=1/Math.sqrt(1+.2);
 function F(x,y,z){x=Math.abs(x);
  // --- 下の車体
  const xf=c.xf(z),yc=c.yc(z),yf=c.yf(z);let yT;if(x<xf){const t=x/xf;yT=yc+(yf-yc)*t*t*(3-2*t);}else yT=yf-d.cf*(x-xf)*(x-xf);
  yT+=c.hb(z)*(1-sstep(d.xb-.075,d.xb+.05,x));
  P.top=(y-yT)*.95;
  let w=c.W(z)-c.ins(y);const ly=c.lineY(z);w-=d.ledge*(sstep(ly-.012,ly+.022,y)-sstep(ly+.02,ly+.20,y)*.8);
  const sc=d.scal;if(z>sc[3]-.5&&z<sc[4]+.5){const e=(y-sc[1])/sc[2];w-=sc[0]*Math.exp(-e*e)*sstep(sc[3]-.30,sc[3]+.12,z)*(1-sstep(sc[4]-.55,sc[4]+.05,z));}
  if(id==='mr'){ // 横の吸気口へ続くえぐれ（後輪の前で最も深い）
   const q=sstep(.75,-.62,z)*(1-sstep(-.72,-.88,-(-z))*0);if(z>-.86&&z<.9){const m=sstep(.8,-.55,z)*sstep(-.84,-.70,z),e=(y-(.545+.02*z))/.105;w-=.085*m*Math.exp(-e*e*e*e);}}
  for(let i=0;i<2;i++){const za=i?d.ra:d.fa,dd=Math.hypot(z-za,y-R);if(dd<d.ar+.35){const o=Math.max(0,dd-d.ar);const g=Math.exp(-Math.pow(o/(id==='tc'?.105:.085),id==='tc'?6:2));w+=d.fl[i]*g*sstep(R-.55,R-.12,y);}}
  P.side=x-w;
  const u=x/.95;P.front=(z-(c.zn(y)-d.nsw*Math.pow(u,d.nsp)))*.82;P.rear=(c.zr(y)+d.rsw*Math.pow(u,d.rsp)-z)*.92;P.bot=c.yb(z)-y;
  let b=smax(P.top,P.side,d.rs*1.7);
  // 車輪の上の張り出し（車輪と同じ軸の丸い筒をなめらかに足す。穴の上に必ず板が残る）
  for(let i=0;i<2;i++){const za=i?d.ra:d.fa,dz=z-za;if(Math.abs(dz)<.75){const dd=Math.hypot(dz,y-R-.008)-(d.ar+.052)+Math.max(0,R-y)*.25;b=smin(b,smax(dd,x-(c.W(z)+d.fl[i]*.9-.45*Math.max(0,y-R-.22)*Math.max(0,y-R-.22)),d.dr||.10),.13);}}b=smax(b,P.front,d.rf*1.7);b=smax(b,P.rear,d.rr*1.7);b=smax(b,P.bot,.07);P.body=b;
  // --- 上の車室
  P.ws=(z-zh+d.wsBow*x*x)*wnz+(y-yh)*wny;P.roof=(y-c.roof(z)+d.rc*x*x)*.95;const dy=y-.86;P.cs=(x-(c.bw(z)-d.tum*dy-d.tc*dy*dy))/st;
  let k=smax(P.ws,P.roof,.16);if(d.rg){P.rg=(z-d.rg[2]-d.rgBow*x*x)*gnz+(y-d.rg[3])*gny;k=smax(k,P.rg,.12);}k=smax(k,P.cs,d.rCab*1.15);k=smax(k,yf-.085-y,.04);k=smax(k,P.rear+.03,.06);P.cab=k;
  return smin(b,k,c.k(z)*1.8);}
 const N=(x,y,z,o)=>{const e=.0016;let a=x<1e-6?0:F(x+e,y,z)-F(x-e,y,z),b=F(x,y+e,z)-F(x,y-e,z),g=F(x,y,z+e)-F(x,y,z-e);const l=Math.hypot(a,b,g)||1;o[0]=a/l;o[1]=b/l;o[2]=g/l;return o;};
 // 外から内へ光線を飛ばして最初の面を見つける（o + d*t, t は t0 から減らす）
 const hit=(ox,oy,oz,dx,dy,dz,t0)=>{let t=t0;for(let i=0;i<60;i++){const f=F(ox+dx*t,oy+dy*t,oz+dz*t);if(Math.abs(f)<4e-5)break;t-=Math.max(-.05,Math.min(.35,f*.82));if(t<0)return 0;if(t>t0+.01)t=t0;}return t;};
 const S={id,d,c,F,N,P,hit,R,car,
  zF:(x,y)=>3.2-0+0-(3.2-hit(x,y,0,0,0,1,3.2)),zR:(x,y)=>-hit(x,y,0,0,0,-1,3.2),xS:(y,z)=>hit(0,y,z,1,0,0,1.3),yT:(x,z)=>hit(x,.3,z,0,1,0,1.6)+.3};
 return cache[id]=S;}
/** 車体の面を作る。step=前後の刻み(m)、nt=半周の分割、nEnd=前後の端の分割。中ほどは輪切り、両端は経線ごとに折れ目へ点を寄せる */
export function skin(S,step,nt,nEnd){const{d,hit,N}=S,zn=d.zn.reduce((m,p)=>Math.max(m,p[1]),-9),zr=d.zr.reduce((m,p)=>Math.min(m,p[1]),9);
 const oy=z=>.44-.06*sstep(1.2,1.9,Math.abs(z)),z1=zn-.74,z0=zr+.62,H=Math.PI/2,ND=Math.max(110,nt*2),o=[0,0,0],q=[0,0,0];
 const ray=(z,ph,th)=>{const c=Math.cos(ph),y0=oy(z),dx=Math.sin(th)*c,dy=Math.cos(th)*c,dz=Math.sin(ph);const t=hit(0,y0,z,dx,dy,dz,2.3);return[dx*t,y0+dy*t,z+dz*t];};
 // 線に沿った重み（長さ＋曲がり）の累計
 const weigh=(n,at,kc,base=.0012)=>{const w=new Float64Array(n+1);let p=at(0);N(Math.max(p[0],1e-5),p[1],p[2],o);let a=[o[0],o[1],o[2]];for(let j=1;j<=n;j++){const r=at(j/n);N(Math.max(r[0],1e-5),r[1],r[2],q);const ds=Math.hypot(r[0]-p[0],r[1]-p[1],r[2]-p[2]),dn=Math.hypot(q[0]-a[0],q[1]-a[1],q[2]-a[2]);w[j]=ds*(r[1]<.16&&q[1]<-.8?.25:1)+Math.min(dn,.7)*kc+base;p=r;a=[q[0],q[1],q[2]];}return w;};
 const cum=w=>{let t=0;for(let j=0;j<w.length;j++){t+=w[j];w[j]=t;}for(let j=0;j<w.length;j++)w[j]/=t;return w;};
 const inv=(w,f)=>{let a=0,b=w.length-1;while(b-a>1){const m=(a+b)>>1;w[m]<=f?a=m:b=m;}return(a+clamp((f-w[a])/(w[b]-w[a]||1),0,1))/(w.length-1);};
 const mix=(L)=>{const w=new Float64Array(L[0][0].length);for(const[c,g]of L){let t=0;for(const v of c)t+=v;for(let j=0;j<w.length;j++)w[j]+=g*c[j]/t;}return cum(w);};
 // 中ほどの輪切りの位置：中心線と肩の曲がりを見て、窓の下端や屋根の折れ目に寄せる
 const nm=Math.round((z1-z0)/step),pf=Math.max(90,nm);const zc=mix([.02,.35,.75,1.25].map(th=>[weigh(pf,t=>ray(z1+(z0-z1)*t,0,th),.09,.004),1]));
 const zs=[];for(let i=0;i<=nm;i++)zs.push(z1+(z0-z1)*inv(zc,i/nm));
 const raw=zs.map(z=>weigh(ND,t=>ray(z,0,Math.PI*t),.16)),rad=nt>40?3:2;
 const mid=zs.map((z,i)=>{const L=[];for(let k=-rad;k<=rad;k++)L.push([raw[clamp(i+k,0,nm)],Math.exp(-k*k/5)]);return mix(L);});
 const M=new Surf(),rows=[],zero=(p,ax)=>{if(ax)p[0]=0;N(p[0],p[1],p[2],q);if(ax){q[0]=0;const l=Math.hypot(q[1],q[2]);q[1]/=l;q[2]/=l;}return M.v(p[0],p[1],p[2],q[0],q[1],q[2]);};
 const end=(z,sg)=>{const e=mix([0,.25,.5,.8].map(f=>[weigh(ND,t=>ray(z,sg*H*f,Math.PI*t),.16),1])),th=[];for(let k=0;k<=nt;k++)th.push(Math.PI*inv(e,k/nt));const nf=Math.max(48,nEnd*3);
  let W=th.map(a=>weigh(nf,t=>ray(z,sg*H*t,a),.13));W=W.map((_,k)=>{const L=[];for(let j=-2;j<=2;j++)L.push([W[clamp(k+j,0,nt)],Math.exp(-j*j/2.5)]);return mix(L);});
  const R=[];for(let i=1;i<=nEnd;i++){const row=[];for(let k=0;k<=nt;k++){if(i===nEnd){row.push(k?row[0]:zero(ray(z,sg*H,0),true));continue;}row.push(zero(ray(z,sg*H*inv(W[k],i/nEnd),th[k]),k===0||k===nt));}R.push(row);}return{th,R};};
 const A=end(zs[0],1),B=end(zs[nm],-1),nb=Math.max(2,Math.round(.35/step));
 for(let i=0;i<=nm;i++){const row=[],fa=1-sstep(0,nb,i),fb=sstep(nm-nb,nm,i);for(let k=0;k<=nt;k++){let a=Math.PI*inv(mid[i],k/nt);a+=(A.th[k]-a)*fa;a+=(B.th[k]-a)*fb;row.push(zero(ray(zs[i],0,a),k===0||k===nt));}rows.push(row);}
 const id=[...A.R.reverse(),...rows,...B.R];
 const P=M.p,Q=M.n;const tri=(a,b,c)=>{if(a===b||b===c||a===c)return;const g=i=>[P[i*3],P[i*3+1],P[i*3+2]],A=g(a),B=g(b),C=g(c);const u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],v=[C[0]-A[0],C[1]-A[1],C[2]-A[2]];const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];if(Math.hypot(x,y,z)<1e-10)return;const dt=x*(Q[a*3]+Q[b*3]+Q[c*3])+y*(Q[a*3+1]+Q[b*3+1]+Q[c*3+1])+z*(Q[a*3+2]+Q[b*3+2]+Q[c*3+2]);dt<0?M.tri(a,c,b,'p'):M.tri(a,b,c,'p');};
 // 対角線は法線のそろう方を選ぶ（折れ目がぎざぎざにならない）
 const D=(i,j)=>{const n=1-(Q[i*3]*Q[j*3]+Q[i*3+1]*Q[j*3+1]+Q[i*3+2]*Q[j*3+2]);return n+.02*Math.hypot(P[i*3]-P[j*3],P[i*3+1]-P[j*3+1],P[i*3+2]-P[j*3+2]);};
 for(let i=0;i<id.length-1;i++)for(let k=0;k<nt;k++){const a=id[i][k],b=id[i][k+1],c=id[i+1][k],e=id[i+1][k+1];if(D(a,e)<D(b,c)){tri(a,b,e);tri(a,e,c);}else{tri(a,b,c);tri(b,e,c);}}
 return M;}
