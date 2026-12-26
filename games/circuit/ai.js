// 相手の車の運転手（three.js に依存しない）。プレイヤーと同じ CarSim を、同じ input で動かす。
// buildLine(track) … 外→内→外の走りの線 {lat, curv, slope}。racePath(track) は 1 度だけ作って使い回す。
// speedMap(track, simC, {wet, use, line}) … その車で走れる速さ（各点 m/s）
// new AIDriver(sim, track, {skill:0..1, aggression:0..1, difficulty:0..3, seed}) → drive(dt, ctx) → input
import {AP,APR,SLOPE0} from './physics.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, G=9.81;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
function curvOf(T,o){const n=T.n,X=new Float64Array(n),Z=new Float64Array(n),c=new Float64Array(n);for(let i=0;i<n;i++){X[i]=T.x[i]+T.rx[i]*o[i];Z[i]=T.z[i]+T.rz[i]*o[i];}
 const m=3;for(let i=0;i<n;i++){const a=(i-m+n)%n,b=(i+m)%n,ax=X[i]-X[a],az=Z[i]-Z[a],bx=X[b]-X[i],bz=Z[b]-Z[i];c[i]=2*(ax*bz-az*bx)/(Math.hypot(ax,az)*Math.hypot(bx,bz)*Math.hypot(X[b]-X[a],Z[b]-Z[a]));}
 return blur(c,3,2);}
function blur(a,r,it){const n=a.length;for(let k=0;k<it;k++){const o=new Float64Array(n);let s=0;for(let j=-r;j<=r;j++)s+=a[(j+n)%n];for(let i=0;i<n;i++){o[i]=s/(2*r+1);s+=a[(i+r+1)%n]-a[(i-r+n)%n];}a=o;}return a;}
const slopeOf=(T,o)=>o.map((_,i)=>(o[(i+2)%T.n]-o[(i-2+T.n)%T.n])/(4*T.ds));
// 曲がりの二乗の和がいちばん小さい線（T.line は「いちばん短い線」に近く内側へ張りつくので、走りの線はここで作る）
export function buildLine(T,margin=1.45){
 const n=T.n;let K=0,o=null,prev=0;
 for(const st of[32,16,8,4]){K=Math.round(n/st);const id=new Int32Array(K);for(let k=0;k<K;k++)id[k]=Math.round(k*n/K)%n;
  const v=new Float64Array(K);if(o)for(let k=0;k<K;k++){const q=k*prev/K,a=Math.floor(q);v[k]=lerp(o[a%prev],o[(a+1)%prev],q-a);}
  const X=id.map?Float64Array.from(id,i=>T.x[i]):0,Z=Float64Array.from(id,i=>T.z[i]),RX=Float64Array.from(id,i=>T.rx[i]),RZ=Float64Array.from(id,i=>T.rz[i]),lim=Float64Array.from(id,i=>T.width[i]/2-margin);
  const its={32:600,16:900,8:700,4:350}[st],px=Float64Array.from(X,(x,k)=>x+RX[k]*v[k]),pz=Float64Array.from(Z,(z,k)=>z+RZ[k]*v[k]);
  for(let it=0;it<its;it++)for(let k=0;k<K;k++){const a=(k-1+K)%K,b=(k+1)%K,aa=(k-2+K)%K,bb=(k+2)%K;
   // d/dv Σ|P(k-1)-2P(k)+P(k+1)|² = 0 → P(k) の理想の位置
   const gx=(4*(px[a]+px[b])-px[aa]-px[bb])/6,gz=(4*(pz[a]+pz[b])-pz[aa]-pz[bb])/6;const t=(gx-X[k])*RX[k]+(gz-Z[k])*RZ[k];
   v[k]=clamp(v[k]+(t-v[k])*1.5,-lim[k],lim[k]);px[k]=X[k]+RX[k]*v[k];pz[k]=Z[k]+RZ[k]*v[k];}
  o=v;prev=K;}
 let lat=new Float64Array(n);for(let i=0;i<n;i++){const q=i*prev/n,a=Math.floor(q),f=q-a,g=k=>o[((k%prev)+prev)%prev];const p0=g(a-1),p1=g(a),p2=g(a+1),p3=g(a+2);lat[i]=p1+.5*f*(p2-p0+f*(2*p0-5*p1+4*p2-p3+f*(3*(p1-p2)+p3-p0)));}
 lat=blur(lat,3,2);for(let i=0;i<n;i++)lat[i]=clamp(lat[i],-(T.width[i]/2-margin),T.width[i]/2-margin);
 return {lat,curv:curvOf(T,lat),slope:slopeOf(T,lat)};
}
const paths=new WeakMap();
export function racePath(T){let p=paths.get(T);if(!p)paths.set(T,p=buildLine(T));return p;}
export const lineOf=(T,lat)=>({lat,curv:curvOf(T,lat),slope:slopeOf(T,lat)});
// 横 G の余裕（m/s²）：路面・空力・横傾き・坂の頂上
const latA=(c,mu,v)=>mu*(G+.6*v*v*c.cla/c.mass);
export function speedMap(T,c,{wet=0,use=.95,line=racePath(T),mus=1,pws=1}={}){
 const n=T.n,v=new Float64Array(n),mu=1.055*c.grip*(1-.28*wet)*use*mus,ds=T.ds,k=line.curv;
 for(let i=0;i<n;i++){const ka=Math.max(1e-5,Math.abs(k[i])),bk=G*Math.tan(T.bank[i])*Math.sign(k[i]),kv=(T.grade[(i+5)%n]-T.grade[(i-5+n)%n])/(10*ds);
  const den=ka-mu*(.6*c.cla/c.mass+Math.min(0,kv));v[i]=den<=1e-5?120:Math.min(120,Math.sqrt(Math.max(9,(mu*G+bk)/den)));}
 const P=c.power*1000*c.eff*.96*pws;
 const comb=(i,u)=>{const a=latA(c,mu,u),y=Math.min(1,1.08*u*u*Math.abs(k[i])/a);return a*Math.sqrt(Math.max(.02,1-y*y));};
 for(let r=0;r<2;r++)for(let i=n-1;i>=0;i--){const j=(i+1)%n;if(v[j]<v[i]){const d=comb(i,v[j])*.93+.6*c.cda*v[j]**2/c.mass+G*T.grade[i];v[i]=Math.min(v[i],Math.sqrt(v[j]**2+2*Math.max(2,d)*ds));}}
 const dr=c.drive==='AWD'?.98:c.drive==='FR'?.60:.72;
 for(let r=0;r<2;r++)for(let i=0;i<n;i++){const j=(i-1+n)%n,u=v[j],a=Math.min(P/c.mass/Math.max(6,u),comb(j,u)*dr)-.6*c.cda*u*u/c.mass-.13-G*T.grade[i];v[i]=Math.min(v[i],Math.sqrt(Math.max(9,u*u+2*a*ds)));}
 return v;}
// その車の理論上の 1 周（秒）
export const lapEstimate=(T,c,o)=>{const v=speedMap(T,c,o);let t=0;for(let i=0;i<v.length;i++)t+=T.ds/v[i];return t;};
export const LEVEL=[{use:.70,thr:.80,miss:1.5,name:'やさしい'},{use:.80,thr:.90,miss:1.0,name:'ふつう'},{use:.89,thr:.97,miss:.6,name:'むずかしい'},{use:.965,thr:1,miss:.25,name:'達人'}];
export class AIDriver{
 constructor(sim,track,o={}){
  this.sim=sim;this.T=track;this.path=o.path||racePath(track);const D=LEVEL[clamp(o.difficulty??2,0,3)|0];
  this.skill=clamp(o.skill??.7,0,1);this.agg=clamp(o.aggression??.5,0,1);this.rand=rng((o.seed??1)*7919+13);this.D=D;
  this.use=D.use*(1+(this.skill-.7)*.07);this.thrCap=Math.min(1,D.thr+(this.skill-.7)*.06);
  this.wet=-1;this.setWet(o.wet||0);this.pace=1;this.lo=-20;this.hi=20;this.side=0;this.sideT=0;this.missT=8+this.rand()*20;this.missK=0;this.missV=0;this.wob=0;this.ei=0;
  this.stuck=0;this.back=0;this.backS=1;this.tick=(o.seed||0)%4;this.cool=0;this.react=.09+this.rand()*.12+(1-this.skill)*.10;this.phase=this.rand()*6.28;this.follow=1e9;this.time=0;this.lane=0;
  this.input={steer:0,steerAngle:0,throttle:0,brake:0,handbrake:0,shiftUp:false,shiftDown:false};
 }
 setWet(w){if(Math.abs(w-this.wet)<.05)return;this.wet=w;this.map=speedMap(this.T,this.sim.c,{wet:w,use:this.use,line:this.path,mus:this.sim.muScale,pws:this.sim.powerScale});}
 // 走る強さを変える（use=限界のどこまで使うか、thr=アクセルの上限）。sim.muScale / powerScale を変えたあとにも呼ぶ
 setUse(use,thr=this.thrCap){this.use=clamp(use,.4,1.02);this.thrCap=clamp(thr,.3,1);const w=this.wet;this.wet=-1;this.setWet(w);}
 // ctx={ wet, cars:[{ds:前後 m(+=前), lat, v, len}…], go:bool, pace:弱い調整, cool:ゴール後の流し,
 //       ctl:外からの指図（battle.js 用。無ければ今までどおり）{cap:速さの上限 m/s, lane:走る列 m, bias:走りの線をずらす m, block:0..1 前をふさぐ度合い（0=守らない）, pace:目標の速さの倍率, push:せまい道で追い抜きをしかける} }
 drive(dt,ctx){
  const sim=this.sim,S=sim.state,T=this.T,p=S.trackPos,I=this.input,c=sim.c,P=this.path,n=T.n,v=Math.max(0,S.speed),sp=Math.hypot(S.vx,S.vz);this.time+=dt;
  const hw=p.width/2;this.setWet(ctx.wet||0);
  if((this.tick=(this.tick+1)%4)===0)this._think(dt*4,ctx,p,v);
  // 走る線：レコードラインを、ほかの車で狭まった幅 [lo,hi] の中に収める
  const at=(d)=>{const j=(p.i+Math.round(d/T.ds)+n*2)%n;return j;};
  const lat=j=>{const l=P.lat[j]+this.wob,m=T.width[j]/2-1.15;return clamp(clamp(l,this.lo,this.hi),-m,m);};
  const pathK=j=>{const l=P.lat[j]+this.wob,o=lat(j),t=clamp(Math.abs(o-l)/1.2,0,1),k=T.curv[j];return t<=0?P.curv[j]:lerp(P.curv[j],k/Math.max(.3,1-k*o),t);};
  const off=S.vx*p.rx+S.vz*p.rz,al=S.vx*p.tx+S.vz*p.tz,head=Math.atan2(-Math.cos(S.yaw)*p.tx+Math.sin(S.yaw)*p.tz,Math.sin(S.yaw)*p.tx+Math.cos(S.yaw)*p.tz); // 進む向きから見た右ベクトルの傾き
  const hdg=-head;    // 車の向き（+=右へ向く）
  const j0=at(v*.05),j1=at(v*.14+2),Lp=9+.75*v,jl=at(Lp*.5);
  const e=lat(jl)-(p.lateral+0)-0, dir=sp>2?Math.atan2(off,Math.max(.5,al)):hdg;
  const slope=(lat(at(Lp*.5+3))-lat(at(Lp*.5-3)))/6;
  // 前を見た横のずれ＋向きのずれ → 曲がりの強さ
  const eM=Lp*(v>12?.045*(1-.25*this.wet):.2),ex=clamp(e,-eM,eM)-Math.tan(clamp(dir,-1,1))*Lp*.5;   // 大きく離れていても、浅い角度で寄る（行きすぎてふらつかない）
  this.ei=clamp(this.ei+ex*dt*.25,-.6,.6);if(v<12)this.ei*=.98;
  let k=pathK(j1)+2.6*(ex+this.ei)/(Lp*Lp)*1.6+1.1*(slope-Math.tan(clamp(dir,-1,1)))/Lp;
  const aMax=latA(c,1.055*c.grip*sim.muScale*(1-.28*this.wet),v),kLim=aMax*1.03/Math.max(16,v*v);k=clamp(k,-kLim,kLim);
  const rrNow=-S.yawRate,u=clamp(v*v*Math.abs(k)/aMax,0,1);
  // 舵角：円の舵角＋前後のタイヤのすべり角の差＋実際の回り方とのずれの直し（速いほど強く）
  let st=c.L*k+Math.sign(k)*((AP-APR)*u/SLOPE0*1.25+AP*.16*u*u*u)+(v>6?(1)*c.L*clamp(k-rrNow/v,-.03,.03)*clamp(v/18,.5,3.5):0);
  if(v<14){st=lerp(clamp((slope+ex/12-Math.tan(clamp(hdg,-1.3,1.3)))*.9,-.55,.55),st,clamp((v-5)/9,0,1));}
  // 速さ：地図の速さ・狭い線での限界・前の車
  const b=9.0*c.grip*sim.muScale*(1-.28*this.wet)*this.use;let vt=this.map[j0]*this.pace*(ctx.pace||1)*(1+this.missV)*(ctx.ctl&&ctx.ctl.pace||1);
  if(this.lo>-9||this.hi<9)for(let d=0;d<=120;d+=15){const j=at(d+3),kp=Math.abs(pathK(j)),kl=Math.abs(P.curv[j]);if(kp>kl*1.03+2e-4){const va=Math.sqrt(latA(c,1.055*c.grip*sim.muScale*(1-.28*this.wet)*this.use*.97,v)/kp);vt=Math.min(vt,Math.sqrt(va*va+2*b*.8*d));}}
  {const out=-Math.sign(pathK(j1))*(p.lateral-lat(at(2)));if(out>.8&&Math.abs(pathK(j1))>.0012)vt*=1-Math.min(.16,(out-.8)*.028);}   // 外へふくらんだら速さを落として戻る
  vt=Math.min(vt,this.follow);if(ctx.ctl&&ctx.ctl.cap)vt=Math.min(vt,ctx.ctl.cap);if(ctx.cool)vt=Math.min(vt*.74,46);
  const m0=this.map[j0],mA=this.map[at(v*.05+12)],aff=clamp((mA*mA-m0*m0)/24,-14,12);
  const ac=(vt<m0*.97?0:aff)+(vt-v)*2.4,drag=.6*c.cda*v*v/c.mass+.15+G*p.grade,F=Math.min(c.power*1000*c.eff/Math.max(7,v),c.mass*11)/c.mass;
  let th=0,br=0;if(vt>95||vt>v+3)th=1;else{const need=ac+drag;if(need>0)th=clamp(need/F,0,1);else if(need<-.7)br=clamp(-need/(15.2*c.grip),0,1);}
  if(v<4)th=Math.max(th,vt>v?.6:0);
  br=Math.min(br,Math.sqrt(Math.max(.03,1-(S.az*G/aMax)**2))*1.05);   // 曲がりながらのブレーキは控えめに
  // 曲がっている間は踏み込みを加減（尻が流れたら抜く）
  th=Math.min(th,this.thrCap,clamp(1.25-(Math.max(S.slipR,Math.abs(S.beta)*6)-1.0)*.9,.25,1));if(S.offroad&&v>8)th=Math.min(th,.6);
  if(Math.abs(S.beta)>.35&&v>8){th=Math.min(th,.3);}
  I.handbrake=0;
  // 止まってしまった・逆を向いた
  if(ctx.go&&!ctx.blocked){if(sp<1.6)this.stuck+=dt;else if(sp>4)this.stuck=Math.max(0,this.stuck-dt*2);}else this.stuck=0;
  if(this.back<=0&&(this.stuck>1.3)){this.back=1.7;this.backS=hdg>0?1:-1;this.stuck=.2;}
  if(this.back>0){this.back-=dt;th=0;br=.9;st=.45*this.backS*(v<.5||S.speed<0?1:0);}
  else if(Math.abs(hdg)>1.4){st=-Math.sign(hdg)*.55;th=Math.min(Math.max(th,.45),.55);br=v>14?.5:0;if(S.speed<-.5)th=.6;}
  if(!ctx.go){th=.55+.2*Math.sin(this.time*5+this.phase);br=0;st=0;}
  I.steerAngle=st;I.steer=clamp(st/.3,-1,1);I.throttle=th;I.brake=br;return I;
 }
 // 1 秒に 30 回：ほかの車との位置どり・小さなミス
 _think(dt,ctx,p,v){
  // nar：せまい 2 車線の勝負（東京）。真ん中を走る車も横から抜けるように、空ける幅を詰める
  const S=this.sim.state,T=this.T,P=this.path,n=T.n,hw=p.width/2-1.15,lat=p.lateral,nar=ctx.ctl&&p.width<11,me=nar?2.15:2.52-.22*this.agg;let lo=-20,hi=20,fol=1e9,threat=null;
  const jn=(d)=>(p.i+Math.round(d/T.ds))%n;const kA=T.curv[jn(30+v*1.4)],kB=T.curv[jn(15+v*.5)],kN=Math.abs(kB)>.002?kB:kA;   // 次の曲がり（+=右）
  this.sideT-=dt;let near=null;
  for(const o of ctx.cars||[]){const ds=o.ds,dl=o.lat-lat,len=(o.len+this.sim.c.length)/2,rel=v-o.v;
   if(ds>-len-1.2&&ds<len+1.0&&Math.abs(dl)>.2){ // 並んでいる：相手の幅を空ける
    if(dl>0)hi=Math.min(hi,o.lat-me);else lo=Math.max(lo,o.lat+me);continue;}
   if(ds>0&&ds<12+v*.55+Math.max(0,rel)*2.2&&(!near||ds<near.ds)&&o.v>-2)near=o;
   if(ds<0&&ds>-14&&o.v>v-1.5&&(!threat||ds>threat.ds))threat=o;}
  if(near){const o=near,gap=o.ds-(o.len+this.sim.c.length)/2,rel=v-o.v,mine=this.map[jn(20)]*this.pace,quick=nar&&ctx.ctl.push||mine>o.v+.8-this.agg*1.2||rel>.6||(this.sim.draft>.35&&v>40);
   // どちらから抜くか：内側・広い側・いまいる側
   const rl=o.lat+hw,rr=hw-o.lat,need=nar?2.2:2.35+me-1.3;
   if(quick&&gap<8+v*.42+Math.max(0,rel)*2){
    if(!this.side||this.sideT<=0){let a=rl>need?rl*.12-Math.sign(kN)*.9*Math.min(1,Math.abs(kN)*300)+(lat<o.lat?.7:0):-9,b=rr>need?rr*.12+Math.sign(kN)*.9*Math.min(1,Math.abs(kN)*300)+(lat>o.lat?.7:0):-9;
     const s=a<-5&&b<-5?0:a>b?-1:1;if(s!==this.side){this.side=s;}this.sideT=1.4;}
    if(this.side>0)lo=Math.max(lo,o.lat+me);else if(this.side<0)hi=Math.min(hi,o.lat-me);
   }else if(this.sideT<=0)this.side=0;
   // ぶつかる向きなら車間を取る
   const dl=Math.abs(o.lat-lat);if(dl<(nar?1.95:2.3)){const want=1.6+(.05+.10*(1-this.agg))*v*(this.side?.5:1);fol=Math.max(1.5,o.v+(gap-want)*(gap<want?1.5:.9+.4*this.agg));if(rel>0)fol=Math.min(fol,Math.sqrt(Math.max(0,o.v)**2+2*(nar&&ctx.ctl.push?11:4.5)*(1-.28*this.wet)*Math.max(0,gap-1.4)));}
  }else if(this.sideT<=0)this.side=0;
  // 後ろから来たら、曲がりの手前で内側を 1 回だけ守る（攻撃的な人だけ）
  const ctl=ctx.ctl;this.defT=(this.defT||0)-dt;if(!(ctl&&ctl.block===0)&&threat&&this.agg>.45&&Math.abs(kA)>.004&&Math.abs(kB)<.003&&this.defT<-6&&Math.abs(threat.lat-lat)<4)this.defT=2.2;
  if(this.defT>0){if(kA>0)lo=Math.max(lo,Math.min(hw*.25,hi));else hi=Math.min(hi,Math.max(-hw*.25,lo));}
  // 指図の列を保つ（近くに車がいるときは、よける動きを先にする）
  if(ctl&&isFinite(ctl.lane)&&!near&&lo<-19&&hi>19){lo=ctl.lane-.4;hi=ctl.lane+.4;}
  // 前をふさぐ：まっすぐで後ろから詰められたら、相手の列へ少しだけ寄る。2.5 秒だけ・続けてはしない（必ず抜ける道を残す）
  if(ctl){this.blkT=(this.blkT??-9)-dt;if(ctl.block>0&&this.blkT<-4&&Math.abs(kA)<.002&&Math.abs(kB)<.002)for(const o of ctx.cars||[])if(o.ds<-5&&o.ds>-28&&o.v>v+.4){this.blkL=clamp(o.lat-P.lat[p.i],-2.2,2.2)*ctl.block;this.blkT=2.5;break;}
   const to=(ctl.bias||0)+(this.blkT>0?this.blkL:0);this.shift=(this.shift||0)+clamp(to-(this.shift||0),-1.3*dt,1.3*dt);}
  // 譲る：道の幅を超えない・両側からはさまれたら真ん中
  if(lo>hi){lo=hi=(lo+hi)/2;for(const o of ctx.cars)if(o.ds>.5&&o.ds<6&&Math.abs(o.lat-lat)<3.5)fol=Math.min(fol,Math.max(o.v-1,v-2));}
  // スタート直後は自分の列をまっすぐ加速する
  if(ctx.launch){lo=Math.max(lo,Math.min(hi,this.lane-.6));hi=Math.min(hi,Math.max(lo,this.lane+.6));}else this.lane=lat;
  lo=Math.min(lo,hw);hi=Math.max(hi,-hw);
  const r=(3.6+1.4*this.agg)*(1-.35*this.wet)*dt,mv=(cur,to,far)=>{if(Math.abs(to)>=20){cur=Math.abs(cur)>9?far:cur+Math.sign(far)*r*.8;}else{const c0=Math.abs(cur)>9?clamp(lat,-hw,hw)+Math.sign(far)*.1:cur;cur=c0+clamp(to-c0,-r,r);}return cur;};
  this.lo=mv(this.lo,lo,-20);this.hi=mv(this.hi,hi,20);if(this.lo>this.hi){const m=(this.lo+this.hi)/2;this.lo=this.hi=m;}
  this.follow=fol;
  // 小さなミス：止まるのが少し遅い・線がふらつく
  this.missT-=dt;if(this.missT<0){if(this.missK>0){this.missK=0;this.missV=0;this.missT=(14+this.rand()*30)/(this.D.miss*(1.35-this.skill*.6));}else{this.missK=1;this.missV=(this.rand()<.6?1:-1.6)*.022*(1.2-this.skill*.5);this.missT=1.2+this.rand()*1.5;}}
  this.wob=(Math.sin(this.time*.31+this.phase)*.22+Math.sin(this.time*.83+this.phase*2)*.12)*(1.3-this.skill*.8)+(ctl?this.shift:0);
 }
}
