// ほかの高速・出入口の形：高さをつなぎ、走る道や互いに重なる所を持ち上げる・削る・消す（three.js に依存しない）
const LV=[0,6,10.5,16,21.5,26.5],clamp=(v,a,b)=>v<a?a:v>b?b:v;
export const CLEAR=7.3;const WALL0=8.72; // 走る道の上を横切る高さ（床の厚さ 1.6m を引いて 5.7m あく）・外の壁の位置
// Z（city-tunnel.js の区間）があるコース：走る道と対向車線をまとめて 1 本の帯として避ける・地面の下の道は出さない
export function makeWays(T,highways,E=0,Z=null){const WALL=WALL0+E,lv_=l=>l<0?-7:LV[l],off=(la,i)=>!Z?Math.abs(la):la<0?-la:Math.max(0,la-Z.op[i]);const nodes=new Map(),key=(x,z)=>x+','+z,W=[];const q={};
 for(const h of highways){const[lv,ex,y0,y1]=h;let P=[];for(let i=4;i<h.length;i+=2)P.push([h[i],h[i+1]]);const a=key(...P[0]),b=key(...P[P.length-1]);
  for(const[k,y]of[[a,y0],[b,y1]]){const n=nodes.get(k)||{y:-1,l:[],e:ex};if(y>0)n.y=y;n.l.push(lv);if(!ex)n.e=0;nodes.set(k,n);}
  for(let k=0;k<2;k++){const o=[P[0]];for(let i=0;i<P.length-1;i++){const A=P[i],B=P[i+1];o.push([A[0]*.75+B[0]*.25,A[1]*.75+B[1]*.25],[A[0]*.25+B[0]*.75,A[1]*.25+B[1]*.75]);}o.push(P[P.length-1]);P=o;}
  let L=0;const cu=[0];for(let i=1;i<P.length;i++)cu.push(L+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));if(L<12)continue;const n=Math.max(2,Math.round(L/7)),S=[];
  for(let i=0,j=0;i<=n;i++){const s=L*i/n;while(j<P.length-2&&cu[j+1]<s)j++;const f=(s-cu[j])/Math.max(1e-6,cu[j+1]-cu[j]);S.push({s,x:P[j][0]+(P[j+1][0]-P[j][0])*f,z:P[j][1]+(P[j+1][1]-P[j][1])*f});}
  W.push({lv,ex,a,b,L,S,w:ex?3.1:4.3});}
 for(const n of nodes.values())if(n.y<0){const m=n.l.reduce((a,b)=>a+lv_(b),0)/n.l.length;n.y=m;n.free=1;if(n.l.length===1&&n.e)n.down=1;}
 const G=new Map(),gk=(x,z)=>Math.floor(x/16)*8192+Math.floor(z/16);const near=(s,f)=>{for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const l=G.get(gk(s.x+a*16,s.z+b*16));if(l)for(const o of l)f(o);}};
 W.sort((a,b)=>a.ex-b.ex||a.lv-b.lv);
 for(const w of W){const S=w.S,n=S.length,A=nodes.get(w.a),B=nodes.get(w.b);let y0=A.y,y1=B.y;const edge=s=>Z?T.nearest(s.x,s.z,470)<0:Math.abs(s.x)>1200||Math.abs(s.z)>2560;
  if(A.down&&!edge(S[0]))y0=Math.max(.3,y1-w.L*.13);if(B.down&&!edge(S[n-1]))y1=Math.max(.3,y0-w.L*.13);
  S.forEach((s,i)=>{const p=S[Math.max(0,i-1)],e=S[Math.min(n-1,i+1)],l=Math.hypot(e.x-p.x,e.z-p.z)||1;s.tx=(e.x-p.x)/l;s.tz=(e.z-p.z)/l;s.rx=-s.tz;s.rz=s.tx;s.l=s.r=w.w;s.ol=s.or=0;s.w=w;s.i=i;});
  const g=.065,short=w.L<260&&(!A.free||!B.free),lo=new Float64Array(n).fill(-99);for(const s of S){const f=s.s/w.L,t=short?y0+(y1-y0)*f:lv_(w.lv),d0=s.s,d1=w.L-s.s,sl=Math.max(g,Math.abs(y1-y0)/w.L);s.y=clamp(t,Math.max(y0-sl*d0,y1-sl*d1),Math.min(y0+sl*d0,y1+sl*d1));}
  // 走る道との重なり
  S.forEach((s,i)=>{const k=T.nearest(s.x,s.z,40);if(k<0)return;T.project(s.x,s.z,k,q);const la=off(q.lateral,q.i);s.lat=q.lateral;s.la=la;s.ry=q.roadY-q.lateral*Math.tan(q.bank);if(la>WALL+w.w+.6)return;const par=Math.abs(s.tx*q.tx+s.tz*q.tz);if(Z&&par>.9&&Math.abs(q.lateral-Z.op[q.i])<6){s.dead=1;return;}/* 対向車線そのものの線は、city-tunnel.js が描く */
   if(la>6.8+E&&par>.93&&Math.abs(s.y-s.ry)<4){s.y=s.ry;s.at=1;}else if(s.y>s.ry-1)lo[i]=s.ry+CLEAR;else s.y=Math.min(s.y,s.ry-4.4);});
  S.forEach((s,i)=>near(s,o=>{if(o.dead||Math.hypot(o.x-s.x,o.z-s.z)>o.w.w+w.w)return;if(Math.abs(o.tx*s.tx+o.tz*s.tz)<.8&&Math.abs(o.y-s.y)<6.4&&w.lv>=o.w.lv)lo[i]=Math.max(lo[i],o.y+6.6);}));
  if(!A.free)lo[0]=-99;if(!B.free)lo[n-1]=-99;for(let i=0;i<n;i++)if(lo[i]>0)for(const s of S){if(s.at)continue;const v=lo[i]-.075*Math.abs(s.s-S[i].s);if(v>s.y)s.y=v;}
  for(let k=0;k<6;k++)for(let i=1;i<n-1;i++)if(!S[i].at)S[i].y=(S[i-1].y+S[i].y*2+S[i+1].y)/4;
  // 走る道に並ぶ所は内側を削る・かぶる所は消す
  for(const s of S){if(s.lat===undefined)continue;const la=s.la,dy=s.y-s.ry;if(la-w.w<WALL&&dy<CLEAR-.6&&dy>-3.9){T.project(s.x,s.z,T.nearest(s.x,s.z,40),q);if(la>WALL-w.w+1.5&&Math.abs(s.tx*q.tx+s.tz*q.tz)>.9){const dir=(s.tx*q.tx+s.tz*q.tz>0?1:-1)*(s.lat>0?-1:1),c=la-WALL;if(dir>0){s.r=c;s.or=1;}else{s.l=c;s.ol=1;}s.mg=s.lat>0?1:-1;}else s.dead=1;}}
  // ほかの高速との重なり
  for(const s of S){if(s.dead)continue;near(s,o=>{if(s.dead||o.dead)return;const dx=o.x-s.x,dz=o.z-s.z;if(Math.abs(o.y-s.y)>5.4)return;const lat=dx*s.rx+dz*s.rz,al=dx*s.tx+dz*s.tz,dt=s.tx*o.tx+s.tz*o.tz;if(Math.abs(al)>4.5||Math.abs(lat)>9)return;
    if(Math.abs(dt)>.8){const d=Math.abs(lat);if(d<3.2){s.dead=1;return;}const h=d/2,me=lat>0?'r':'l',ot=(lat>0?-1:1)*(dt>0?1:-1)>0?'r':'l',lv=Math.abs(o.y-s.y)<.9?1:0;if(s[me]>h){s[me]=h;s['o'+me]=lv;}if(o[ot]>h){o[ot]=h;o['o'+ot]=lv;}}else if(d2(s,o)<w.w+o.w.w)s.dead=1;});}
  for(const s of S){if(s.l+s.r<2||Z&&(s.y<.3||s.y<3&&Z.inHole(s.x,s.z,5)))s.dead=1;if(!s.dead){const k=gk(s.x,s.z);(G.get(k)||G.set(k,[]).get(k)).push(s);}}}
 if(Z)for(const w of W){const S=w.S;for(let i=0;i<S.length;){if(S[i].dead){i++;continue;}let j=i;while(j<S.length&&!S[j].dead)j++;const cutA=i>0,cutB=j<S.length;if((cutA||cutB)&&j-i<(cutA&&cutB?9:5))for(let k=i;k<j;k++)S[k].dead=1;i=j;}} // 途中で消えた道の、短い切れはしは出さない
 return W;}
const d2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
