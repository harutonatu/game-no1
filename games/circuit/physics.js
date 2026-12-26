// 車の物理（three.js に依存しない）。固定 1/120 秒で step を呼ぶ。
// 座標は約束のとおり：前=(sin yaw, cos yaw)、右=(-cos yaw, sin yaw)、yaw は + で左へ回る。
//
// new CarSim(spec, track, {dims}) → sim.step(dt, input, env) / sim.reset(s, lateral, speed) / sim.state / sim.assist
// 約束から足した物：
//  state.bodyPitch（+=前が沈む）, state.bodyRoll（+=車体が右へ傾く）… バネの上（車体）だけの傾き。
//    state.pitch / state.roll は「路面に沿った車全体の傾き」で、three の rotation.set(pitch, yaw, roll, 'YXZ') にそのまま入る向き。
//  state.heave（車体の上下 m、+=沈む）, state.beta（横すべり角 rad、+=右へ流れる）, state.offroad（4 輪とも道の外）, state.driftAngle
//  state.shake（縁石・芝のゆれ 0..1）, state.slipF/slipR（前後の滑り量）, state.absOn/tcsOn/escOn（補助が働いた量 0..1）
//  wheels[i].omega（rad/s）, wheels[i].sx / sy（縦・横の滑り。1=いちばんグリップする所）, wheels[i].locked
//  input.steerAngle（あれば舵角 rad を直接。+=右。AI 用）, input.hold（true=スタート前の止め。空ぶかしだけできる）
//  sim.steerLimit(v) … input.steer=1 のときの舵角、sim.muScale / sim.powerScale（レース側の弱い調整）、sim.draft（0..1 スリップストリーム）
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const G=9.81, RPM=60/(2*Math.PI);
export const FIXED_DT=1/120;
// タイヤの特性：rho=1 で最大。C が小さいほど、滑ったあとも粘る
const TC=1.40, TB=Math.tan(Math.PI/(2*TC));
const curve=r=>Math.sin(TC*Math.atan(TB*r));
const SLOPE0=TC*TB;                       // 原点の傾き
const KP=0.105, AP=0.142, APR=0.114;      // いちばんグリップする縦すべり率・横すべり角の tan（前 約 8°・後ろ 約 6.5°。後ろを硬くして高速でどっしりさせる）
export const DEFAULT_ASSIST={abs:1,tcs:1,stability:.6,autoGear:true,steerHelp:1,line:true,brakeHelp:0};
const num=(v,d)=>typeof v==='number'&&isFinite(v)?v:d;
const onoff=v=>v===true?1:v?clamp(+v,0,1):0;

// 縁石：曲がりの強い所の道の端 1.1m（ai / race からも使う）
export const KERB_W=1.1;
export function kerbSide(track,i){const k=track.curv[i];return Math.abs(k)>.0035?1:0;}

// spec を物理の数へ直す。値が抜けていても動く
export function normalizeSpec(sp={},dims={}){
 const drive=sp.drive==='MR'||sp.drive==='AWD'||sp.drive==='RR'?sp.drive:'FR';
 const mass=clamp(num(sp.mass,1400),500,3000), power=clamp(num(sp.power,300),60,1200);
 const L=clamp(num(sp.wheelbase,num(dims.wheelbase,2.6)),2,3.6), track=clamp(num(sp.track,num(dims.trackF,1.6)),1.2,2);
 // cg：数なら重心の高さ。{h,front} でもよい。wf=前輪の静荷重の割合、df=前輪への駆動の割合
 const cg=sp.cg, h=clamp(num(cg&&cg.h,num(cg,.47)),.25,.75);
 const front=clamp(num(sp.wf,num(cg&&cg.front,{FR:.52,MR:.44,RR:.40,AWD:.55}[drive])),.35,.65);
 const g0=num(sp.grip,1),grip=clamp(g0>1.17?g0/1.2:g0,.6,1.6), aero=clamp(num(sp.aero,.4),0,2.5);   // grip：1.0 が標準（1.17 より大きければ摩擦係数とみなす）。aero：0.3〜0.8 が目安
 let gears=Array.isArray(sp.gears)?sp.gears.filter(g=>g>0):[];if(!gears.length)gears=[3.4,2.2,1.6,1.24,1,.82];
 const maxRpm=Math.max(num(sp.maxRpm,0),num(sp.redline,7200)), redline=Math.min(num(sp.redline,7200),maxRpm);
 return {mass,power,drive,L,track,h,front,grip,aero,gears,final:num(sp.final,3.7),redline,maxRpm,idle:num(sp.idle,redline>8200?1100:900),
  R:clamp(num(sp.wheelR,num(dims.wheelR,.335)),.26,.42),width:num(dims.width,1.88),length:num(dims.length,4.45),
  cda:num(sp.cda,.82)*1.22,cla:aero*2.2,df:clamp(num(sp.df,drive==='AWD'?.4:0),0,1),peak:clamp(num(sp.peakRpm,redline*.65)/redline,.3,.9),torque:num(sp.torque,0),brakeG:clamp(num(sp.brake,1.18),.8,1.6),lock:clamp(num(sp.steerLock,.58),.4,.75)};
}

export class CarSim{
 constructor(spec,track,opt={}){spec=spec||{};
  this.track=track;this.spec=spec;const c=this.c=normalizeSpec(spec,opt.dims||spec.dims||{});
  this.assist={...DEFAULT_ASSIST};
  c.a=c.L*(1-c.front);c.b=c.L*c.front;                       // 重心から前輪軸・後輪軸まで
  c.Iz=c.mass*(c.a*c.b*({FR:1.04,MR:.92,RR:.98,AWD:1.06}[c.drive])+.05);
  c.Iw=1.5;c.Ie=.11+c.power*.00016;                           // 車輪・エンジンの回りにくさ
  c.driveF=c.drive==='AWD'?(c.df||.4):0;                      // 前輪へ送る割合
  c.muF=1.20*c.grip*({FR:1.0,MR:.985,RR:.985,AWD:.985}[c.drive]);  // 後ろを少しだけ粘らせて、限界で前から逃げる車にする
  c.muR=1.20*c.grip*({FR:1.045,MR:1.07,RR:1.09,AWD:1.03}[c.drive]);
  c.rollF=c.drive==='FR'?.56:c.drive==='AWD'?.53:.60;            // 横の荷重移動のうち前輪が受ける割合
  c.bias=clamp(c.front+.205*(c.h/.47),.58,.78);             // ブレーキの前の割合（理想より少し前）
  c.brakeT=c.mass*G*1.32*c.brakeG*c.R;                          // 全輪ぶんの最大ブレーキトルク
  // トルク曲線：最高出力が power になるように合わせる
  // （最大トルクと回転が分かれば、低中速の太さもそれに合わせる）
  const x0=c.peak,Tp=c.power*1000/(c.redline*.95/RPM),r1=clamp(c.torque?Tp/c.torque:.86,.45,.98),k2=(1-r1)/Math.max(.02,(.95-x0)**2);
  const shape=c.shape=x=>{if(x<=0)return .3;const y=x<x0?1-.42*((x0-x)/x0)**2:Math.max(1-k2*(x-x0)**2,r1*.95/x*1.0*(x>.95?1-(x-.95)*1.6:0)||0);return Math.max(.05,Math.min(1,y));};
  let pk=0;for(let x=.3;x<=1;x+=.005)pk=Math.max(pk,shape(x)*x*c.redline/RPM);
  c.Tk=c.power*1000/pk;c.Tmax=0;for(let x=.2;x<1;x+=.01)c.Tmax=Math.max(c.Tmax,c.Tk*shape(x));
  // 変速点：次のギアのほうが強くなる速さ
  const g=c.gears,F=(v,k)=>{const rpm=v/c.R*g[k]*c.final*RPM;return rpm>c.redline*.992?0:c.Tk*shape(rpm/c.redline)*g[k];};
  c.vUp=g.map((_,k)=>{if(k===g.length-1)return 1e9;const vmax=c.redline*.985/RPM/(g[k]*c.final)*c.R;let v=vmax*.55;while(v<vmax&&F(v,k)>=F(v,k+1))v+=.1;return Math.min(v,vmax);});
  c.eff=.92;
  // 車輪の位置（前・右）
  const w=c.track/2;this.ox=[c.a,c.a,-c.b,-c.b];this.oy=[-w,w,-w,w];
  this.w=new Float64Array(4);this.sy=new Float64Array(4);this.load=new Float64Array(4);this.fx=new Float64Array(4);this.fy=new Float64Array(4);
  const wh=()=>({spin:0,susp:0,slip:0,load:0,surface:'road',x:0,y:0,z:0,omega:0,sx:0,sy:0,locked:false});
  this.state={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vz:0,speed:0,yawRate:0,ax:0,az:0,steer:0,throttle:0,brake:0,handbrake:0,gear:1,rpm:c.idle,limiter:false,shifting:false,boost:0,
   wheels:[wh(),wh(),wh(),wh()],hit:0,hitX:0,hitY:0,hitZ:0,scrape:0,trackPos:{},s:0,lap:0,wet:0,bodyPitch:0,bodyRoll:0,heave:0,beta:0,driftAngle:0,offroad:false,shake:0,slipF:0,slipR:0,absOn:0,tcsOn:0,escOn:0};
  this.muScale=1;this.powerScale=1;this.draft=0;this._up=false;this._dn=false;
  this.reset(track.startS-20,0,0);
 }
 reset(s,lateral=0,speed=0){
  const T=this.track,c=this.c,q=T.at(s,lateral),S=this.state;
  S.x=q.x;S.z=q.z;S.y=q.y;S.yaw=q.yaw;S.vx=q.tx*speed;S.vz=q.tz*speed;S.speed=speed;S.yawRate=0;S.ax=S.az=0;
  S.trackPos=T.project(q.x,q.z,-1,{});S.s=S.trackPos.s;
  this.w.fill(speed/c.R);this.sy.fill(0);this.axF=this.ayF=this.axD=this.ayD=0;this.steer=0;this.stIn=0;this.stS=0;this.thr=0;this.brk=0;this.hb=0;
  this.tcsK=1;this.absK=[1,1,1,1];this.shiftT=0;this.shiftWait=0;this.revT=0;this.drift=0;this.vert=1;this.susp=[0,0,0,0];this.bumpPh=0;this.escS=0;
  this.launch=0;S.gear=1;if(speed>1){while(S.gear<c.gears.length&&speed>c.vUp[S.gear-1]*.95)S.gear++;}
  S.rpm=clamp(speed/c.R*this.ratio()*RPM,c.idle,c.redline);S.steer=S.throttle=S.brake=S.handbrake=0;S.limiter=S.shifting=false;S.hit=S.scrape=0;S.bodyPitch=S.bodyRoll=S.heave=S.beta=0;
  this._attitude();
 }
 ratio(){const g=this.state.gear;return g>0?this.c.gears[g-1]*this.c.final:g<0?this.c.gears[0]*1.02*this.c.final:0;}
 // 舵の上限：その速さで曲がれる円の舵角 ＋ 前輪がいちばんグリップする角の少し先
 steerLimit(v,mu=1.2){const c=this.c;v=Math.max(Math.abs(v),1);const geo=Math.min(c.lock,c.L*mu*c.grip*(this.gripNow||1)*G/(v*v));return Math.min(c.lock,geo+AP*(this.assist.steerHelp?1.0:1.45)*(v>45?1-(Math.min(v,85)-45)*.006:1));}
 step(dt,input,env){
  const S=this.state,c=this.c,T=this.track,A=this.assist,p=S.trackPos,wet=env&&env.wet?clamp(+env.wet,0,1):0;S.wet=wet;
  let inS=num(input.steer,0),inT=clamp(num(input.throttle,0),0,1),inB=clamp(num(input.brake,0),0,1),inH=clamp(num(+input.handbrake,0),0,1);inS=clamp(inS,-1,1);
  S.hit*=Math.max(0,1-dt*30);if(S.hit<.01)S.hit=0;S.scrape*=Math.max(0,1-dt*9);if(S.scrape<.01)S.scrape=0;
  const sn=Math.sin(S.yaw),cs=Math.cos(S.yaw);let vf=S.vx*sn+S.vz*cs,vr=-S.vx*cs+S.vz*sn;const rr=-S.yawRate,sp=Math.hypot(vf,vr);
  const gripS=this.gripNow=(1-.28*wet)*this.muScale;
  // ---- 後退：止まった所でブレーキを押し続けると R、アクセルで 1 速へ戻る
  if(input.hold){this.revT=0;}
  else if(S.gear>=0){if(inB>.3&&inT<.1&&vf<.6){this.revT+=dt;if(this.revT>.32){S.gear=-1;this.revT=0;}}else this.revT=0;}
  else{if(inT>.1&&vf>-.8){S.gear=1;}else{const t=inT;inT=inB;inB=t;}}
  if(S.gear<0&&inT>0&&inB>0&&vf<-.8)inT=0;
  // ---- ペダルと舵のなめらかさ（キー 0/1 でも急にならない。パッドの細かい動きには遅れない）
  this.thr+=clamp(inT-this.thr,-dt*14,dt*(A.tcs?6.5:9));this.brk+=clamp(inB-this.brk,-dt*14,dt*(A.abs?8:10));this.hb+=clamp(inH-this.hb,-dt*12,dt*14);
  S.throttle=this.thr;S.brake=this.brk;S.handbrake=this.hb;
  {const back=inS*this.stIn<0||Math.abs(inS)<Math.abs(this.stIn),hi=clamp((sp-15)/55,0,1);const rate=back?lerp(9,7,hi):lerp(6.2,3.6,hi);
   this.stIn+=clamp(inS-this.stIn,-rate*dt,rate*dt);}
  // 横に流れているときの前輪の向き（ここへ舵を寄せるとカウンターになる）
  const vrF=vr+c.a*rr,dirF=sp>2?Math.atan2(vrF,Math.max(Math.abs(vf),1.5)):0,help=onoff(A.steerHelp);
  const fw=clamp((sp-3)/5,0,1)*(vf>0?1:0);
  let dT;
  if(input.steerAngle!==undefined&&isFinite(input.steerAngle)){dT=clamp(input.steerAngle,-.6,.6);const lim=AP*1.05;dT=lerp(dT,clamp(dT,dirF-lim,dirF+lim),fw);}
  else{const lim=this.steerLimit(sp);dT=this.stIn*lim;
   // 前輪の滑り角を、いちばんグリップする所の少し先までに抑える（補助ありは手前で止める）
   const aL=AP*lerp(1.65,1.12,help)*(this.drift>0?1.35:1);dT=lerp(dT,clamp(dT,dirF-aL,dirF+aL),fw*lerp(.55,1,help));
   // 尻が流れたとき、手を離しても少しだけカウンターが当たる（本物のハンドルの戻る力）
   const b=Math.atan2(vr,Math.max(Math.abs(vf),2)),dz=.05+(this.drift>0&&this.stIn*b<0?.30*Math.abs(this.stIn):0),ex=Math.sign(b)*Math.max(0,Math.abs(b)-dz);   // ドリフト中は舵を入れた分だけ角を残す
   dT+=fw*ex*lerp(.35,.75,help)*(this.drift>0?.7:1);}
  dT=clamp(dT,-c.lock-.04,c.lock+.04);{const r=lerp(7.5,3.2,clamp(sp/70,0,1))*(input.steerAngle!==undefined?1.3:1);this.steer+=clamp(dT-this.steer,-r*dt,r*dt);}
  const de=this.steer,cd=Math.cos(de),sd=Math.sin(de);S.steer=-de;
  // ---- 変速
  this._gears(dt,input,vf,inT,inB);
  // ---- 荷重：加速・ブレーキ・横 G をバネとダンパーの遅れで
  {const kw=15.5*15.5,z=2*.72*15.5;this.axD+=((this.axT||0)-this.axF)*kw*dt-this.axD*z*dt;this.axF+=this.axD*dt;this.ayD+=((this.ayT||0)-this.ayF)*kw*dt-this.ayD*z*dt;this.ayF+=this.ayD*dt;}
  const i=p.i,n=T.n,v2=sp*sp,q=.6*v2,df=q*c.cla*(1-.12*this.draft);
  {const j=(i+1)%n,h=(i-1+n)%n,k=(i+2)%n,k0=(T.grade[j]-T.grade[h])/(2*T.ds),k1=(T.grade[k]-T.grade[i])/(2*T.ds),kv=lerp(k0,k1,p.f);const al=p.tx*(S.vx)+p.tz*(S.vz);
   this.vert+=(clamp(1+kv*al*al/G+Math.abs(p.bank)*0,.35,1.7)-this.vert)*Math.min(1,dt*14);}
  const W=c.mass*G*this.vert,tx=c.mass*this.axF*c.h/c.L*.5,ty=c.mass*this.ayF*c.h/c.track;
  const lF=(W*c.b/c.L+df*.46)*.5,lR=(W*c.a/c.L+df*.54)*.5,L=this.load;
  L[0]=lF-tx+ty*c.rollF;L[1]=lF-tx-ty*c.rollF;L[2]=lR+tx+ty*(1-c.rollF);L[3]=lR+tx-ty*(1-c.rollF);
  for(let k=0;k<4;k+=2){for(let e=0;e<2;e++)if(L[k+e]<0){L[k+1-e]+=L[k+e];L[k+e]=0;}}
  // ---- 路面
  const offR=(sn*p.rx+cs*p.rz),offRr=(-cs*p.rx+sn*p.rz),offT=(sn*p.tx+cs*p.tz),offTr=(-cs*p.tx+sn*p.tz),hw=p.width/2,kerb=Math.abs(p.curv)>.0035,barHard=Math.min(p.barL,p.barR)<hw+2.2;
  let rolling=0,nOff=0,rough=0;const mu=this._mu||(this._mu=[1,1,1,1]),ap=this._ap||(this._ap=[AP,AP,APR,APR]),   // 荷重が増えるほど、いちばんグリップする角は大きくなる（硬さは荷重ほどには増えない）
   W4=S.wheels,tb=Math.tan(p.bank);
  for(let k=0;k<4;k++){const la=p.lateral+this.ox[k]*offR+this.oy[k]*offRr,al=Math.abs(la),w=W4[k];let m,rr0;
   if(al<=hw||(!kerb&&al<=hw+.5)){w.surface='road';m=1-.28*wet;rr0=.013;}
   else if(kerb&&al<=hw+KERB_W){w.surface='kerb';m=.95-.30*wet;rr0=.018;rough+=.16;}
   else if(barHard){w.surface='road';m=.94-.28*wet;rr0=.018;nOff++;}
   else{w.surface='grass';m=.56-.17*wet;rr0=.085+.03*wet;nOff++;rough+=.2;}
   const nl=L[k]/(c.mass*G*.25);ap[k]=(k<2?AP:APR)*clamp(Math.pow(L[k]/(c.mass*G*.5*(k<2?c.front:1-c.front)),.45),.6,1.45);mu[k]=m*this.muScale*(k<2?c.muF:c.muR)*clamp(1-.075*(nl-1),.72,1.08);
   rolling+=rr0*L[k];const ds=this.ox[k]*offT+this.oy[k]*offTr;w.x=S.x+sn*this.ox[k]-cs*this.oy[k];w.z=S.z+cs*this.ox[k]+sn*this.oy[k];w.y=p.roadY+p.grade*ds-la*tb;}
  S.offroad=nOff===4;S.shake=clamp(rough*clamp(sp/25,0,1),0,1);
  // ---- エンジン → 車輪のトルク
  const R=c.R,w=this.w,ratio=this.ratio(),dF=c.driveF,wd=dF?((w[0]+w[1])*.5*dF+(w[2]+w[3])*.5*(1-dF)):(w[2]+w[3])*.5;
  const thr=input.hold?0:this.thr,rpmW=Math.abs(wd*ratio)*RPM;let Te=0,Ieff=0;S.limiter=false;
  const inGear=S.gear!==0&&this.shiftT<=0&&!input.hold&&this.hb<.3;
  if(inGear){
   const bite=lerp(c.idle,Math.min(c.redline*.62,5200),thr),locked=rpmW>=bite*.98;let rpm=Math.max(rpmW,bite);
   S.rpm+=(rpm-S.rpm)*Math.min(1,dt*(locked?45:14));
   const cut=rpm>c.maxRpm*.998;if(cut||(this.limT>0)){S.limiter=true;this.limT=cut?.05:this.limT-dt;}else this.limT=0;
   this.boostV=(this.boostV||0)+((thr*clamp(rpm/c.redline*1.7,0,1))-(this.boostV||0))*Math.min(1,dt*(thr>.1?4.5:9));
   Te=S.limiter?-c.Tmax*.10:c.Tk*c.shape(rpm/c.redline)*thr*this.powerScale;
   if(rpmW>c.idle*1.15)Te-=c.Tmax*(.035+.13*rpmW/c.redline)*(1-thr);
   if(S.gear<0&&vf<-11)Te=Math.min(Te,0);
   Te*=ratio*c.eff*Math.sign(S.gear);if(locked)Ieff=c.Ie*ratio*ratio;
   if(Te*Math.sign(S.gear)<0&&Math.abs(wd)<1)Te=0;
  }else{const tgt=this.shiftT>0?clamp(sp/R*ratio*RPM,c.idle,c.redline*.99):lerp(c.idle,c.maxRpm,this.thr);S.rpm+=(tgt-S.rpm)*Math.min(1,dt*(this.shiftT>0?16:tgt>S.rpm?6:3.5));
   this.boostV=(this.boostV||0)*(1-dt*4);if(S.rpm>c.maxRpm*.985){S.limiter=true;S.rpm-=c.redline*.04;}}
  S.boost=clamp(this.boostV,0,1);S.rpm=clamp(S.rpm+(S.gear===0||input.hold?0:0),c.idle*.9,c.maxRpm*1.02);
  // TCS：駆動輪が受けられる力を見積もって、超えた分のトルクをなめらかに抜く
  const tcs=onoff(A.tcs),abs=onoff(A.abs);let cap=0,over=0;
  for(let k=dF?0:2;k<4;k++){const sy=clamp(Math.abs(this.sy[k]),0,1.6);cap+=mu[k]*L[k]*R*Math.sqrt(Math.max(.10,1-sy*sy*.62));over=Math.max(over,Math.abs(W4[k].sx));}
  S.tcsOn*=1-Math.min(1,dt*8);
  if(tcs&&Te*Math.sign(S.gear||1)>0){const lim=cap*(this.drift>0?2.4:1.0)*lerp(1.6,.99,tcs),aT=Math.abs(Te);const tgt=clamp(1-(over-1.05)*.8,.25,1);this.tcsK+=(tgt-this.tcsK)*Math.min(1,dt*(tgt<this.tcsK?28:9));
   const kk=lerp(1,this.drift>0?Math.max(this.tcsK,.92):this.tcsK,tcs),out=Math.min(aT,lim)*kk;if(out<aT*.97)S.tcsOn=Math.min(1,S.tcsOn+dt*20);Te=Math.sign(Te)*out;}else this.tcsK=1;
  // 差動と LSD
  const tq=this._tq||(this._tq=[0,0,0,0]);{const TF=Te*dF,TR=Te-TF;const lsd=(l,r,t)=>{const d=clamp((w[l]-w[r])*42,-1,1),lk=clamp(Math.abs(w[l]-w[r])*30,0,70+.32*Math.abs(t));tq[l]=t*.5-d*lk*.5;tq[r]=t*.5+d*lk*.5;};
   if(dF){lsd(0,1,TF);const d=(w[0]+w[1]-w[2]-w[3])*.5,x=clamp(d*40,-Math.abs(Te)*.45-120,Math.abs(Te)*.45+120);tq[0]-=x*.5;tq[1]-=x*.5;lsd(2,3,TR);tq[2]+=x*.5;tq[3]+=x*.5;}else{tq[0]=tq[1]=0;lsd(2,3,TR);}}
  // ---- タイヤ
  let Ff=0,Fr=0,Mz=0,sF=0,sR=0;S.absOn*=1-Math.min(1,dt*8);const bT=c.brakeT*(input.hold?1:this.brk)*(1+clamp(sp/80,0,1)*.15);
  for(let k=0;k<4;k++){
   const ox=this.ox[k],oy=this.oy[k],cf=vf-rr*oy,cr=vr+rr*ox,fr=k<2;
   const vx=fr?cf*cd+cr*sd:cf,vy=fr?-cf*sd+cr*cd:cr,vref=Math.max(Math.abs(vx),3.2),Fz=L[k];
   // 横すべり：少し遅れて力が出る（緩和長）
   this.sy[k]+=((vy/vref)/ap[k]-this.sy[k])*Math.min(1,dt*(Math.abs(vx)+16)/.32);const sy=clamp(this.sy[k],-12,12);
   const kv=KP*vref;let om=w[k],sx=(om*R-vx)/kv;const rho=Math.max(.02,Math.hypot(sx,sy));
   const Sg=mu[k]*Fz*curve(rho)/rho;
   // 車輪の回転（力を陰に入れて発散しない）
   const Iw=c.Iw+(fr?(dF?Ieff*dF*.5:0):Ieff*(1-dF)*.5),K=Sg/kv,den=1+dt/Iw*R*R*K;om=(om+dt/Iw*(tq[k]+R*K*vx))/den;
   let tb0=bT*(fr?c.bias:1-c.bias)*.5;
   if(abs&&tb0>0&&sp>2.5){const lim=mu[k]*Fz*R*Math.sqrt(Math.max(.10,1-Math.min(1.1,sy*sy)*(fr?.72:.88)))*(fr?1:.86),t2=clamp(1+(sx+1.05)*1.3,.15,1);this.absK[k]+=(t2-this.absK[k])*Math.min(1,dt*(t2<this.absK[k]?45:16));
    const o=Math.min(tb0,lim)*this.absK[k];if(o<tb0*.93)S.absOn=Math.min(1,S.absOn+dt*8);tb0=lerp(tb0,o,abs);}
   if(!fr&&this.hb>0)tb0+=this.hb*c.mass*G*.62*R;
   const dec=tb0*dt/Iw/den;if(Math.abs(om)<=dec)om=0;else om-=Math.sign(om)*dec;
   if(!isFinite(om))om=vx/R;w[k]=om;sx=(om*R-vx)/kv;
   let Fx=Sg*sx,Fy=-Sg*sy;const mx=mu[k]*Fz,Fm=Math.hypot(Fx,Fy);if(Fm>mx){Fx*=mx/Fm;Fy*=mx/Fm;}
   const bx=fr?Fx*cd-Fy*sd:Fx,by=fr?Fx*sd+Fy*cd:Fy;Ff+=bx;Fr+=by;Mz+=ox*by-oy*bx;   // Mz：右回りが +
   const o=W4[k];o.omega=om;o.spin+=om*dt;if(o.spin>1e5)o.spin-=1e5;o.sx=sx;o.sy=sy;o.locked=om===0&&sp>2;o.load=Fz;
   const vis=clamp((Math.hypot(sx*(Math.abs(vx)<3.2?.5:1),sy)-.75)/2.2,0,1.5)*clamp(Math.hypot(om*R-vx,vy)/2.5,0,1);o.slip+=(vis-o.slip)*Math.min(1,dt*18);if(o.slip<.004)o.slip=0;
   if(fr)sF=Math.max(sF,Math.abs(sy));else sR=Math.max(sR,Math.hypot(sx,sy)*.999);}
  S.slipF=sF;S.slipR=sR;
  // ---- 空気・転がり・坂
  const drag=q*c.cda*(1-.38*this.draft);
  if(sp>.01){const d=(drag+rolling*clamp(sp/1.5,0,1))/sp;Ff-=d*vf;Fr-=d*vr;}
  this.axT=Ff/c.mass;this.ayT=Fr/c.mass;
  // ---- 安定の補助
  const beta=S.beta=sp>1.5?Math.atan2(vr,Math.abs(vf)):0,stab=onoff(A.stability);S.driftAngle=Math.abs(beta);
  if(this.hb>.3)this.drift=.9;else if(this.drift>0){const keep=this.stIn*beta<0&&Math.abs(this.stIn)>.25&&this.thr>.35&&vf>7;this.drift-=dt*(keep?(Math.abs(beta)<.10?.9:0):Math.abs(beta)<.15?3:.9);}   // 舵とアクセルを保つ間はドリフトのまま
  if(sp>4&&vf>0){const fade=clamp((sp-4)/8,0,1),kk=stab*(this.drift>0?.10:1)*fade;
   const want=clamp(vf*(this.stIn*this.steerLimit(sp)||0)/(c.L*(1+(vf/26)**2)),-1.05*G*c.grip*gripS/vf,1.05*G*c.grip*gripS/vf);
   const ref=input.steerAngle!==undefined?clamp(vf*de/(c.L*(1+(vf/30)**2)),-1.1*G*gripS/vf,1.1*G*gripS/vf):want,e=rr-ref,overS=(rr*ref<0&&Math.abs(rr)>.08)||Math.abs(rr)>Math.abs(ref);
   let M=-(overS?5.2:1.3)*c.Iz*e*kk;if(Math.abs(beta)>.07)M+=c.Iz*(beta-Math.sign(beta)*.07)*11*kk;   // 車体の向きを進む向きへ戻す
   const mM=c.mass*G*.22*c.L*stab*fade;M=clamp(M,-mM,mM);Mz+=M;S.escOn+=(clamp(Math.abs(M)/mM*1.3-.45,0,1)-S.escOn)*Math.min(1,dt*10);
   // すべりすぎた車がコマのように回り続けないための、ごく弱い回りの抵抗（補助なしでも）
   Mz-=c.Iz*rr*(.35+(Math.abs(beta)>.6?1.6:0))*fade;}
  else {S.escOn*=.9;if(vf<-1)Mz-=c.Iz*rr*1.6;}
  // ---- 積分
  let aX=Ff/c.mass,aY=Fr/c.mass;const gT=-G*p.grade/(1+p.grade*p.grade),gR=G*tb/(1+tb*tb);   // 坂と横傾きの重力
  S.vx+=(sn*aX-cs*aY+p.tx*gT+p.rx*gR)*dt;S.vz+=(cs*aX+sn*aY+p.tz*gT+p.rz*gR)*dt;S.yawRate-=Mz/c.Iz*dt;S.yawRate=clamp(S.yawRate,-7,7);
  // 止まる：ブレーキ・止め・ほぼ停止
  const v=Math.hypot(S.vx,S.vz);if(v<.7&&(input.hold||(this.brk>.05&&S.gear>0)||this.hb>.3||(this.thr<.03))){const k=input.hold?0:Math.max(0,1-dt*18);S.vx*=k;S.vz*=k;S.yawRate*=k;if(v<.03)S.vx=S.vz=0;}
  S.x+=S.vx*dt;S.z+=S.vz*dt;S.yaw+=S.yawRate*dt;if(S.yaw>Math.PI)S.yaw-=2*Math.PI;else if(S.yaw<-Math.PI)S.yaw+=2*Math.PI;
  if(!(isFinite(S.x)&&isFinite(S.z)&&isFinite(S.vx)&&isFinite(S.vz)&&isFinite(S.yaw)&&isFinite(S.yawRate))){const s0=isFinite(S.s)?S.s:T.startS;this.reset(s0,0,0);return;}
  T.project(S.x,S.z,p.i,p);this._walls(dt);S.s=p.s;
  const s2=Math.sin(S.yaw),c2=Math.cos(S.yaw);S.speed=S.vx*s2+S.vz*c2;
  // ---- 見た目：サス・車体の傾き
  S.ax+=(this.axT/G-S.ax)*Math.min(1,dt*30);S.az+=(this.ayT/G-S.az)*Math.min(1,dt*30);
  this.bumpPh+=sp*dt;const kW=c.mass*G*.25/.055;for(let k=0;k<4;k++){const sf=W4[k].surface;let t=(L[k]-(k<2?c.front:1-c.front)*c.mass*G*.5)/kW;
   if(sf==='kerb')t+=.016*Math.sin((this.bumpPh+this.ox[k])*4.2)*clamp(sp/10,0,1);else if(sf==='grass')t+=.014*(Math.sin((this.bumpPh+this.ox[k])*1.9+k)+.6*Math.sin((this.bumpPh+this.ox[k])*3.7+k*2))*clamp(sp/8,0,1);
   else t+=.0016*Math.sin((this.bumpPh+this.ox[k])*2.3+k)*clamp(sp/30,0,1);
   this.susp[k]+=(clamp(t,-.075,.085)-this.susp[k])*Math.min(1,dt*32);W4[k].susp=this.susp[k];}
  S.heave=(this.susp[0]+this.susp[1]+this.susp[2]+this.susp[3])/4;S.bodyPitch=(this.susp[0]+this.susp[1]-this.susp[2]-this.susp[3])/2/c.L;S.bodyRoll=(this.susp[1]+this.susp[3]-this.susp[0]-this.susp[2])/2/c.track;
  this._attitude();
 }
 _attitude(){const S=this.state,p=S.trackPos,sn=Math.sin(S.yaw),cs=Math.cos(S.yaw),tb=Math.tan(p.bank);S.y=p.y;
  const df=p.grade*(sn*p.tx+cs*p.tz)-tb*(sn*p.rx+cs*p.rz),dr=p.grade*(-cs*p.tx+sn*p.tz)-tb*(-cs*p.rx+sn*p.rz);S.pitch=-Math.atan(df);S.roll=-Math.atan(dr);}
 _gears(dt,input,vf,inT,inB){const S=this.state,c=this.c,N=c.gears.length;
  if(this.shiftT>0){this.shiftT-=dt;S.shifting=true;}else S.shifting=false;this.shiftWait-=dt;
  const up=!!input.shiftUp&&!this._up,dn=!!input.shiftDown&&!this._dn;this._up=!!input.shiftUp;this._dn=!!input.shiftDown;
  if(input.hold||S.gear<1)return;const go=(g,t)=>{S.gear=g;this.shiftT=t;S.shifting=true;this.shiftWait=.32;};
  if(!this.assist.autoGear){if(up&&S.gear<N)go(S.gear+1,.09);else if(dn&&S.gear>1&&Math.abs(vf)/c.R*c.gears[S.gear-2]*c.final*RPM<c.maxRpm*1.03)go(S.gear-1,.11);return;}
  if(up&&S.gear<N){go(S.gear+1,.09);this.shiftWait=1.6;return;}
  if(dn&&S.gear>1&&vf<c.vUp[S.gear-2]){go(S.gear-1,.11);this.shiftWait=1.6;return;}
  if(this.shiftWait>0)return;
  const wv=(c.driveF?(this.w[0]+this.w[1]+this.w[2]+this.w[3])/4:(this.w[2]+this.w[3])/2)*c.R,ve=Math.max(vf,0);
  if(S.gear<N&&(ve>c.vUp[S.gear-1]*(inT>.7?1:lerp(.72,1,inT/.7))||(wv>c.vUp[S.gear-1]*1.0&&ve>c.vUp[S.gear-1]*.72))&&!(inB>.2)&&this.drift<=0){go(S.gear+1,.10);return;}
  if(S.gear>1){const lo=c.vUp[S.gear-2]*(inB>.2?.90:inT>.7?.86:.60);if(ve<lo&&Math.max(wv,ve*.9)<c.vUp[S.gear-2]*.97)go(S.gear-1,inB>.2?.10:.12);}
 }
 // レール：四隅ごとに押し戻しと撃力。浅く当たれば擦って滑り、深く当たれば大きく失う
 _walls(dt){const S=this.state,c=this.c,T=this.track,p=S.trackPos,hl=c.length*.5,hw=c.width*.5;
  const ext=hl+hw;if(p.lateral+ext<p.barR&&p.lateral-ext>-p.barL)return;
  const j=(p.i+1)%T.n;let hitN=0;
  for(let it=0;it<2;it++)for(let side=-1;side<=1;side+=2){
   const sn=Math.sin(S.yaw),cs=Math.cos(S.yaw),bar=side>0?p.barR:p.barL,A=side>0?T.barR:T.barL,db=(A[j]-A[p.i])/T.ds;
   let nx=side*p.rx-db*p.tx,nz=side*p.rz-db*p.tz;const nl=Math.hypot(nx,nz);nx/=nl;nz/=nl;    // 壁へ向かう向き
   const lat=(S.x-0)*0+p.lateral;let best=0,bx=0,bz=0,cnt=0,ax=0,az=0,maxPen=0;
   for(let a=-1;a<=1;a+=2)for(let b=-1;b<=1;b+=2){const ox=sn*hl*a-cs*hw*b,oz=cs*hl*a+sn*hw*b;const pen=side*(lat)+ (ox*nx+oz*nz)-bar;if(pen>0){cnt++;ax+=ox*pen;az+=oz*pen;best+=pen;if(pen>maxPen){maxPen=pen;bx=ox;bz=oz;}}}
   if(!cnt)continue;const px=ax/best,pz=az/best;
   S.x-=nx*maxPen;S.z-=nz*maxPen;p.lateral-=side*maxPen;
   const vx=S.vx+S.yawRate*pz,vz=S.vz-S.yawRate*px,vn=vx*nx+vz*nz;
   if(vn>0){const rn=(pz*nx-px*nz)*.5,inv=1/c.mass+rn*rn/c.Iz,e=vn>2?.16:0,Jn=(1+e)*vn/inv,tx=-nz,tz=nx,vt=vx*tx+vz*tz,rt=(pz*tx-px*tz)*.5,invt=1/c.mass+rt*rt/c.Iz;
    const Jt=clamp(-vt/invt*.9,-.16*Jn,.16*Jn);const jx=-nx*Jn+tx*Jt,jz=-nz*Jn+tz*Jt;S.vx+=jx/c.mass;S.vz+=jz/c.mass;S.yawRate=clamp(S.yawRate+(pz*jx-px*jz)*.5/c.Iz,-2.2,2.2);   // 腕を短めに見て、当たっただけでコマにならないようにする
    if(vn>hitN)hitN=vn;const h=clamp((vn-.6)/13,0,1);if(h>S.hit){S.hit=h;S.hitX=S.x+px;S.hitZ=S.z+pz;S.hitY=S.y+.45;}}
   const vt=Math.abs(S.vx*nz-S.vz*nx);if(vt>1.5){S.scrape=Math.max(S.scrape,clamp(vt/30,.15,1));if(S.hit<.05){S.hitX=S.x+px;S.hitZ=S.z+pz;S.hitY=S.y+.45;}}
   // 擦っている間：車を壁と平行へ向ける（刺さって止まり続けない）
   if(it===0){let al=Math.atan2(nx*cs-nz*sn,nx*sn+nz*cs);   // 壁の向きと車の前の角（+=壁が左前）
    const into=Math.cos(al);if(into>-.2&&into<.93&&S.speed>-1){const t=-Math.sign(al)*(into+.05);S.yawRate+=clamp(t*1.1-S.yawRate*.35,-1.4,1.4)*Math.min(1,dt*9);}
    else if(into>=.93&&Math.abs(S.speed)<4&&this.thr>.2){const want=(this.stIn?-Math.sign(this.stIn):(sn*p.tx+cs*p.tz>=0?1:-1)*side);S.yawRate+=(want*1.1-S.yawRate)*Math.min(1,dt*9);this.noseT=(this.noseT||0)+dt;if(this.noseT>.35){this.noseT=0;S.vx-=nx*2.4;S.vz-=nz*2.4;S.yawRate=want*1.5;}}  // 正面から刺さったとき：舵の側（なければ進む向き）へ鼻先を逃がす
    const k=Math.max(0,1-dt*.10);S.vx*=k;S.vz*=k;}
  }
  if(hitN>0||Math.abs(p.lateral)>1)T.project(S.x,S.z,p.i,p);
  // 念のため：どうやってもレールの外へは出さない
  const lim=p.lateral>0?p.barR-.4:-(p.barL-.4);if(p.lateral>0&&p.lateral>p.barR-.4||p.lateral<0&&p.lateral<lim){const d=p.lateral-lim;S.x-=p.rx*d;S.z-=p.rz*d;T.project(S.x,S.z,p.i,p);}
 }
}
export {AP,APR,KP,SLOPE0};
