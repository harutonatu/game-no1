// 蒼岬サーキット：コースの形・地形・レコードライン（描画にも物理にも使う唯一の正。three.js に依存しない）。大阪は track-osaka.js
// 座標: x=東, y=上, z=南（海は +z 側）。単位 m。s=コースに沿った距離。lateral=進行方向に向かって右が +。
const CP=[ // x,z,y,幅
[-420,20,8,15],[-200,10,8,16],[50,0,8,16],[300,-5,9,16],[500,-22,11,15],[618,-95,14,14],[640,-210,20,13],[572,-318,27,13],[596,-430,34,13],
[715,-520,42,13],[762,-655,50,13],[668,-768,57,14],[520,-742,62,13],[440,-620,64,13],[330,-566,64,13],[222,-640,62,13],[146,-775,58,13],
[0,-850,52,13],[-180,-832,46,13],[-360,-764,40,13],[-520,-684,34,13],[-690,-636,30,13],[-842,-555,27,13],[-898,-405,25,13],[-822,-280,21,14],
[-694,-255,17,13],[-622,-160,12,13],[-676,-48,9,14],[-612,34,8,15]];
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// 決定的なノイズ（-1..1）
function h2(ix,iz){let h=Math.imul(ix,374761393)+Math.imul(iz,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
export function noise2(x,z){const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
 return lerp(lerp(h2(ix,iz),h2(ix+1,iz),u),lerp(h2(ix,iz+1),h2(ix+1,iz+1),u),v)*2-1;}
export function fbm(x,z,o=4){let a=.5,f=1,s=0;for(let i=0;i<o;i++){s+=a*noise2(x*f,z*f);a*=.5;f*=2.03;}return s;}
// コースを作る。D={id,name,cp:制御点[x,z,y,幅], step:1 区間の分け数, blur:[横の幅,回数,高さの幅,回数], bar:路肩の幅, tunnel?, bridge?, start:[x,z], natural?, city?:大阪など高架の街}
export function buildTrack(D){const CP=D.cp;
 // 1) Catmull-Rom → 2) 等間隔(約2m) → 3) なめらかに
 const M=CP.length,P=i=>CP[(i+M)%M],raw=[];
 for(let i=0;i<M;i++){const a=P(i-1),b=P(i),c=P(i+1),d=P(i+2);
  const tj=(p,q)=>Math.pow(Math.hypot(q[0]-p[0],q[1]-p[1]),.5);const t0=0,t1=t0+tj(a,b),t2=t1+tj(b,c),t3=t2+tj(c,d);
  for(let k=0;k<D.step;k++){const t=lerp(t1,t2,k/D.step),o=[];for(let j=0;j<4;j++){
   const A1=(t1-t)/(t1-t0)*a[j]+(t-t0)/(t1-t0)*b[j],A2=(t2-t)/(t2-t1)*b[j]+(t-t1)/(t2-t1)*c[j],A3=(t3-t)/(t3-t2)*c[j]+(t-t2)/(t3-t2)*d[j];
   const B1=(t2-t)/(t2-t0)*A1+(t-t0)/(t2-t0)*A2,B2=(t3-t)/(t3-t1)*A2+(t-t1)/(t3-t1)*A3;o.push((t2-t)/(t2-t1)*B1+(t-t1)/(t2-t1)*B2);}raw.push(o);}}
 const cum=[0];for(let i=1;i<=raw.length;i++){const a=raw[i-1],b=raw[i%raw.length];cum.push(cum[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]));}
 let L=cum[raw.length];const n=Math.round(L/2);let x=new Float64Array(n),y=new Float64Array(n),z=new Float64Array(n),w=new Float64Array(n);
 for(let i=0,j=0;i<n;i++){const s=i*L/n;while(cum[j+1]<s)j++;const t=(s-cum[j])/(cum[j+1]-cum[j]),a=raw[j],b=raw[(j+1)%raw.length];x[i]=lerp(a[0],b[0],t);z[i]=lerp(a[1],b[1],t);y[i]=lerp(a[2],b[2],t);w[i]=lerp(a[3],b[3],t);}
 const blur=(a,r,it)=>{for(let k=0;k<it;k++){const o=new Float64Array(n);let sum=0;for(let j=-r;j<=r;j++)sum+=a[(j+n)%n];for(let i=0;i<n;i++){o[i]=sum/(2*r+1);sum+=a[(i+r+1)%n]-a[(i-r+n)%n];}a=o;}return a;};
 {const[a,b,c,d]=D.blur;x=blur(x,a,b);z=blur(z,a,b);y=blur(y,c,d);w=blur(w,16,2);}
 const T={id:D.id,name:D.name,city:!!D.city,n,x,y,z,width:w};
 T.s=new Float64Array(n+1);for(let i=0;i<n;i++){const j=(i+1)%n;T.s[i+1]=T.s[i]+Math.hypot(x[j]-x[i],y[j]-y[i],z[j]-z[i]);}
 T.length=T.s[n];T.ds=T.length/n;
 // 接線 t(水平), 右 r(水平), 曲率 k(+=右曲がり), 勾配 g(dy/ds), 横傾き bank(rad,+=右が下がる)
 for(const k of['tx','tz','rx','rz','curv','grade','bank','barL','barR','line','lineCurv','speed'])T[k]=new Float64Array(n);
 for(let i=0;i<n;i++){const a=(i-1+n)%n,b=(i+1)%n,dx=x[b]-x[a],dz=z[b]-z[a],l=Math.hypot(dx,dz);T.tx[i]=dx/l;T.tz[i]=dz/l;T.rx[i]=-dz/l;T.rz[i]=dx/l;T.grade[i]=(y[b]-y[a])/l;}
 for(let i=0;i<n;i++){const a=(i-1+n)%n,b=(i+1)%n;T.curv[i]=(T.tx[a]*T.tz[b]-T.tz[a]*T.tx[b])/(2*T.ds);}
 T.curv=blur(T.curv,5,2);T.bank=blur(T.curv.map(k=>clamp(k*5,-.085,.085)),12,2);
 const near=(px,pz)=>{let b=0,d=1e9;for(let i=0;i<n;i++){const q=(x[i]-px)**2+(z[i]-pz)**2;if(q<d){d=q;b=i;}}return b;};
 // トンネル・橋の [はじめ, 終わり]。無いコースは、どの i とも重ならない値
 T.tunnel=D.tunnel?D.tunnel.map(p=>near(...p)):[-1e6,-1e6-1];T.bridge=D.bridge?D.bridge.map(p=>near(...p)):[-1e6,-1e6-1];
 // 街のコースの区間：kind[i] 0 高架・1 掘割・2 トンネル（トンネルが何本もあるコースは sections で渡す）
 T.kind=new Uint8Array(n);if(D.sections)for(const[k,a,l]of D.sections)if(k)for(let i=0;i<n;i++){const c=i/n*D.cp.length;if(c>=a&&c<a+l)T.kind[i]=k;}
 T.inTunnel=D.sections?i=>T.kind[i]===2:i=>i>=T.tunnel[0]&&i<=T.tunnel[1];T.inBridge=i=>i>=T.bridge[0]&&i<=T.bridge[1];
 // ガードレールまでの距離（中心線から）
 for(let i=0;i<n;i++){const h=w[i]/2,k=T.curv[i];if(D.bar){T.barL[i]=T.barR[i]=h+D.bar;continue;}let l=h+4.5,r=h+4.5;const e=clamp(Math.abs(k)*900,0,9);if(k>0)l+=e;else r+=e;if(i>=T.tunnel[0]-14&&i<=T.tunnel[1]+14||i>=T.bridge[0]-14&&i<=T.bridge[1]+14)l=r=h+1.4;T.barL[i]=l;T.barR[i]=r;}
 T.barL=blur(T.barL,8,2);T.barR=blur(T.barR,8,2);
 T.startIndex=near(...D.start);T.startS=T.s[T.startIndex]; // スタート／ゴール線
 T.sectors=[T.startS,(T.startS+T.length/3)%T.length,(T.startS+2*T.length/3)%T.length];
 // 空間ハッシュ
 const C=40,G=new Map(),key=(a,b)=>a*4096+b;const cell=v=>Math.floor(v/C)+1000;
 for(let i=0;i<n;i++){const k=key(cell(x[i]),cell(z[i]));(G.get(k)||G.set(k,[]).get(k)).push(i);}
 T.nearest=(px,pz,maxD=1e9)=>{const cx=cell(px),cz=cell(pz);let b=-1,d=1e18;for(let r=0;r<60;r++){if(b>=0&&(r-1)*C>Math.sqrt(d))break;if((r-1)*C>maxD)break;
   for(let a=-r;a<=r;a++)for(let e=-r;e<=r;e++){if(Math.max(Math.abs(a),Math.abs(e))!==r)continue;const g=G.get(key(cx+a,cz+e));if(g)for(const i of g){const q=(x[i]-px)**2+(z[i]-pz)**2;if(q<d){d=q;b=i;}}}}return b;};
 // 点→コース座標。hint=前の idx（あれば近所だけ調べて速い）。返す {i,f,s,lateral,y,width,...}。out を渡すと使い回す
 T.project=(px,pz,hint=-1,out={})=>{let b;if(hint>=0){b=hint;let d=1e18;for(let k=-14;k<=14;k++){const i=(hint+k+n)%n,q=(x[i]-px)**2+(z[i]-pz)**2;if(q<d){d=q;b=i;}}if(d>3600)b=T.nearest(px,pz);}else b=T.nearest(px,pz);
  let f=((px-x[b])*T.tx[b]+(pz-z[b])*T.tz[b])/T.ds;if(f<0){b=(b-1+n)%n;f+=1;}f=clamp(f,0,1);const j=(b+1)%n,m=(a)=>a[b]+(a[j]-a[b])*f;
  const rx=m(T.rx),rz=m(T.rz);out.i=b;out.f=f;out.s=(b+f)*T.ds;out.lateral=(px-m(x))*rx+(pz-m(z))*rz;out.width=m(w);out.roadY=m(y);out.bank=m(T.bank);out.grade=m(T.grade);out.curv=m(T.curv);out.tx=m(T.tx);out.tz=m(T.tz);out.rx=rx;out.rz=rz;out.barL=m(T.barL);out.barR=m(T.barR);
  out.y=out.roadY-out.lateral*Math.tan(out.bank);return out;};
 // s と横位置 → ワールド座標
 T.at=(s,lat=0,out={})=>{s=((s%T.length)+T.length)%T.length;const q=s/T.ds,b=Math.floor(q)%n,f=q-Math.floor(q),j=(b+1)%n,m=a=>a[b]+(a[j]-a[b])*f;out.i=b;out.x=m(x)+m(T.rx)*lat;out.z=m(z)+m(T.rz)*lat;out.y=m(y)-lat*Math.tan(m(T.bank));out.tx=m(T.tx);out.tz=m(T.tz);out.rx=m(T.rx);out.rz=m(T.rz);out.yaw=Math.atan2(out.tx,out.tz);out.grade=m(T.grade);out.bank=m(T.bank);out.width=m(w);return out;};
 T.delta=(a,b)=>{let d=(a-b)%T.length;if(d>T.length/2)d-=T.length;if(d<-T.length/2)d+=T.length;return d;};
 // レコードライン：曲率の二乗和を反復で小さくする
 {const o=new Float64Array(n),lim=i=>w[i]/2-1.6;for(const st of[16,8,4,2])for(let it=0;it<260;it++)for(let i=0;i<n;i++){const a=(i-st+n)%n,b=(i+st)%n;const ax=x[a]+T.rx[a]*o[a],az=z[a]+T.rz[a]*o[a],bx=x[b]+T.rx[b]*o[b],bz=z[b]+T.rz[b]*o[b];
   const tgt=((ax+bx)/2-x[i])*T.rx[i]+((az+bz)/2-z[i])*T.rz[i];o[i]=clamp(o[i]+(tgt-o[i])*.6,-lim(i),lim(i));}
  T.line=blur(o,4,2);const X=x.map((v,i)=>v+T.rx[i]*T.line[i]),Z=z.map((v,i)=>v+T.rz[i]*T.line[i]);let c=new Float64Array(n);
  for(let i=0;i<n;i++){const a=(i-4+n)%n,b=(i+4)%n,d1x=X[i]-X[a],d1z=Z[i]-Z[a],d2x=X[b]-X[i],d2z=Z[b]-Z[i];c[i]=(d1x*d2z-d1z*d2x)/(Math.hypot(d1x,d1z)*Math.hypot(d2x,d2z)*Math.hypot(X[b]-X[a],Z[b]-Z[a])/2);}T.lineCurv=blur(c,4,2);}
 // 速度の目安（mu=横G, brake=減速G, acc(v)=加速 m/s²）→ m/s の配列
 T.speedProfile=(mu=1.15,brake=1.0,power=6200,vmax=82)=>{const v=new Float64Array(n);for(let i=0;i<n;i++)v[i]=Math.min(vmax,Math.sqrt(mu*9.81/Math.max(1e-4,Math.abs(T.lineCurv[i]))));
  for(let k=0;k<2;k++)for(let i=n-1;i>=0;i--){const j=(i+1)%n;v[i]=Math.min(v[i],Math.sqrt(v[j]**2+2*brake*9.81*T.ds));}
  for(let k=0;k<2;k++)for(let i=0;i<n;i++){const j=(i-1+n)%n;v[i]=Math.min(v[i],Math.sqrt(v[j]**2+2*Math.min(9,power/20/Math.max(8,v[j]))*T.ds));}return v;};
 T.speed=T.speedProfile();
 // 自然の地形（道の影響なし）。海面は y=0
 T.natural=D.natural||((px,pz)=>{const shore=95+40*fbm(px*.004,3.3,3),land=shore-pz;let h=land<0?Math.max(-22,land*.16):5*smooth(0,60,land);
  const inland=smooth(120,900,land);h+=inland*(52+46*fbm(px*.0022+5,pz*.0022,5))+smooth(40,300,land)*7*fbm(px*.011,pz*.011,3);
  h+=150*Math.exp(-(((px+330)/210)**2+((pz+815)/190)**2));h+=95*smooth(900,1700,land)*(1+fbm(px*.0014,pz*.0014,4));h+=70*smooth(850,1500,px)*smooth(0,300,land);
  const bay=Math.exp(-(((px+885)/150)**2+((pz+590)/175)**2))+smooth(-820,-1100,px)*smooth(-60,-180,pz)*smooth(-1150,-760,pz);h=lerp(h,-16,clamp(bay*1.9,0,1));return h;});
 // 見える地形の高さ。道の近くは道に合わせて削る/盛る。トンネルの上は山のまま・橋の下は自然のまま
 const q={};T.terrainHeight=(px,pz)=>{const nat=T.natural(px,pz);if(D.city)return nat;const k=T.nearest(px,pz,130);if(k<0)return nat;T.project(px,pz,k,q);const d=Math.abs(q.lateral),i=q.i;
  if(T.inTunnel(i))return Math.max(nat,q.roadY+13+4*fbm(px*.03,pz*.03,2));if(T.inBridge(i))return Math.min(nat,q.roadY-6);
  const bar=(q.lateral<0?q.barL:q.barR),edge=q.roadY-clamp(q.lateral,-q.barL-2,q.barR+2)*Math.tan(q.bank)-.06;return lerp(edge,nat,smooth(bar+1.5,bar+(nat>edge?48:58),d));};
 return T;}
export const track=buildTrack({id:'aomisaki',name:'蒼岬サーキット',cp:CP,step:120,blur:[8,3,24,3],start:[120,0],tunnel:[[-150,-840],[-505,-692]],bridge:[[-665,-642],[-896,-420]]});
