// レースの進行（three.js に依存しない）。main は 1/120 秒ごとに race.step(dt, playerInput) を呼び、そのたびに race.events を読む（次の step で消える）。
//
// createRace({track, cars, laps, mode, difficulty, env, seed, ghost, gridTime, autoStart, falseStart, startS})
//  balance:0..1 相手の車の性能をプレイヤーの車の速さへ寄せる度合い（既定 .75。mode 'race' だけ）
//  cars[i] = {spec, dims, isPlayer, name, skill:0..1, aggression:0..1, assist, color, …}（並び順＝グリッドの順。前から）
//  mode 'race'：グリッド→信号→レース / 'time'：走りながら計測線へ入る（laps=0 で終わりなし）/ 'free'：自由に走る
// 戻り値（約束から足した物も）
//  sims[], entries[], phase, lights, time, step(), standings(), events[], resetPlayer(), autopilotPlayer(b), ghost
//  player（プレイヤーの entry）, startCountdown()（グリッドの見せ場を飛ばして信号へ）, goTime, results()（全員の結果。走り終えていない車は見込み estimated:true）
//  line（走りの線の横位置 Float64Array(n)）, lineSpeed（プレイヤーの車でその線を走れる速さ m/s。ライン表示の色分け用）, profile(entry)
//  refGhost（くらべる相手のゴースト）, setGhost(g), sampleGhost(g, t, out)→{x,y,z,yaw,pitch,roll,steer,speed}
//  placeCar(entry, s, lateral, speed)（置き直す）、entry.ctl（相手への指図。ai.js の ctx.ctl。無ければ今までどおり）
//  lapTime（いまの周の時間）, lapDelta（refGhost との差 秒。+=遅い。無ければ null）, wrongWay
// entry = {index,name,isPlayer,color,sim,progress(m),lap(1..),position,finished,finishTime,lapTimes[],bestLap,lastLap,sectors[](いまの周),bestSectors[],
//   penalty(秒),gapAhead,gapLeader(秒),lapValid,offTime,ghosted(ぶつからない間),autopilot,cuts, …cars[i] の中身}
// events：go / light{n} / lap{entry,time,lap,valid} / best{entry,time,delta} / sector{entry,sector:1..3,time,delta} / finish{entry,position,time} / overtake{by,of,isPlayer,position} /
//   wrongway{on} / penalty{entry,seconds,reason:'cut'|'jump'} / warning{entry,reason:'cut',count} / collision{a,b,strength,x,y,z} / reset{entry} / finallap{entry} / raceover
import {CarSim} from './physics.js';
import {AIDriver,racePath,speedMap,lapEstimate} from './ai.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, G=9.81;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const CP=50;                       // 差（秒）を測る区切り m
const GN=6;                        // ゴーストの 1 こま：x,z,yaw,steer,speed,周の中の距離
export function sampleGhost(track,g,t,out={}){
 const D=g&&g.data;if(!D||D.length<GN*2)return null;const n=D.length/GN,q=clamp(t/g.dt,0,n-1.0001),i=Math.floor(q),f=q-i,a=i*GN,b=a+GN;
 out.x=lerp(D[a],D[b],f);out.z=lerp(D[a+1],D[b+1],f);let dy=D[b+2]-D[a+2];if(dy>Math.PI)dy-=2*Math.PI;if(dy<-Math.PI)dy+=2*Math.PI;out.yaw=D[a+2]+dy*f;out.steer=lerp(D[a+3],D[b+3],f);out.speed=lerp(D[a+4],D[b+4],f);out.dist=lerp(D[a+5],D[b+5],f);
 const p=out._p=track.project(out.x,out.z,out._p&&out._p.i!==undefined?out._p.i:-1,out._p||{}),s=Math.sin(out.yaw),c=Math.cos(out.yaw),tb=Math.tan(p.bank);out.y=p.y;
 out.pitch=-Math.atan(p.grade*(s*p.tx+c*p.tz)-tb*(s*p.rx+c*p.rz));out.roll=-Math.atan(p.grade*(-c*p.tx+s*p.tz)-tb*(-c*p.rx+s*p.rz));out.done=t>g.lapTime;return out;}
export function createRace(o){
 const T=o.track,L=T.n*T.ds,mode=o.mode||'race',laps=mode==='race'?Math.max(1,o.laps||3):(o.laps||0),diff=clamp(o.difficulty??1,0,3)|0,env=o.env||{wet:0},rand=rng((o.seed??Math.floor(Math.random()*1e9))|0);
 const path=racePath(T),N=o.cars.length,wet=()=>env.wet?clamp(+env.wet,0,1):0,lineAt=s=>path.lat[Math.floor((((s%L)+L)%L)/T.ds)%T.n];
 const race={sims:[],entries:[],phase:'grid',lights:0,time:0,events:[],ghost:null,refGhost:null,mode,laps,difficulty:diff,env,track:T,line:path.lat,wrongWay:false,lapTime:0,lapDelta:null,goTime:0,player:null};
 const ev=(type,d)=>race.events.push({type,...d});
 // ---- 性能の調整（実際のレースにもある、車の種類ごとの重り・出力の調整）。相手の車をプレイヤーの車の速さへ寄せる。
 //      走っている間は変えない。balance:0 で無し、1 で同じ速さ（既定 .75）
 const bal=mode==='race'?clamp(o.balance??.75,0,1):0,memo=new Map();
 const balance=(c,ref)=>{const k=JSON.stringify(c.spec);if(memo.has(k))return memo.get(k);const sc=new CarSim(c.spec,T,{dims:c.dims}).c,own=lapEstimate(T,sc,{line:path}),goal=lerp(own,ref,bal);let x=0,r={mu:1,pw:1};
  for(let it=0;it<4;it++){const t=lapEstimate(T,sc,{line:path,mus:r.mu,pws:r.pw});x+=(t/goal-1);r={mu:clamp(1+x*1.05,.90,1.12),pw:clamp(1+x*1.9,.78,1.30)};}memo.set(k,r);return r;};
 const pc=o.cars.find(c=>c.isPlayer),refT=bal&&pc?lapEstimate(T,new CarSim(pc.spec,T,{dims:pc.dims}).c,{line:path}):0;
 // ---- 車を並べる
 o.cars.forEach((c,i)=>{const sim=new CarSim(c.spec,T,{dims:c.dims});const isP=!!c.isPlayer;if(refT&&!isP){const r=balance(c,refT);sim.muScale=r.mu;sim.powerScale=r.pw;}if(isP)Object.assign(sim.assist,c.assist||o.assist||{});else Object.assign(sim.assist,{abs:1,tcs:1,stability:.4,autoGear:true});
  const e={...c,index:i,name:c.name||('CAR '+(i+1)),isPlayer:isP,sim,progress:0,lap:0,position:i+1,finished:false,finishTime:0,lapTimes:[],bestLap:0,lastLap:0,sectors:[],bestSectors:[0,0,0],penalty:0,gapAhead:0,gapLeader:0,lapValid:true,offTime:0,ghosted:0,cuts:0,autopilot:false,
   _s:0,_lapT0:0,_secT0:0,_sec:0,_cp:[],_cpN:-1,_cut:0,_cutT:0,_wrong:0,_ot:-9,_stuckT:0,_react:0};
  e.ai=new AIDriver(sim,T,{path,difficulty:isP?1:diff,skill:c.skill??(.55+.4*rand()),aggression:c.aggression??(.25+.6*rand()),seed:i+1+Math.floor(rand()*1e4),wet:wet()});
  race.entries.push(e);race.sims.push(sim);if(isP&&!race.player)race.player=e;});
 const E=race.entries,P=race.player;let hold=true,seq=0,lightT=0,offAt=0,autoP=false,gridT=o.gridTime??1.5,started=false,order=E.slice(),posT=0;
 const place=(e,s,lat,v)=>{e.sim.reset(((s%L)+L)%L,lat,v);e._s=e.sim.state.s;let d=(e._s-T.startS)/1;d=((d%L)+L)%L;return d;};
 if(mode==='race'){E.forEach((e,i)=>{const back=9+i*8;place(e,T.startS-back,(i%2?1:-1)*Math.min(3.1,T.width[T.startIndex]/4),0);e.progress=-back;e.sim.state.gear=1;});}
 else{const s0=o.startS??(mode==='time'?T.startS-420:T.startS-40);
  E.forEach((e,i)=>{const s=s0-i*14,j=Math.floor((((s%L)+L)%L)/T.ds)%T.n,v=mode==='time'?e.ai.map[j]*.82:0;place(e,s,lineAt(s),v);e.progress=T.delta(e.sim.state.s,T.startS);if(e.progress>0)e.progress-=0;e._neg=true;});
  race.phase='racing';hold=false;started=true;race.time=0;}
 race.profile=e=>e._prof||(e._prof=speedMap(T,e.sim.c,{wet:wet(),use:.93,line:path}));
 if(P)race.lineSpeed=race.profile(P);
 race.startCountdown=()=>{if(race.phase==='grid'){race.phase='countdown';seq=0;lightT=0;offAt=0;}};
 race.autopilotPlayer=b=>{autoP=!!b;if(P)P.autopilot=autoP;};
 // 車を置き直す（環状バトルで相手をプレイヤーの前へ並べる・遠くへ離れた相手を戻す）
 race.placeCar=(e,s,lat=0,v=0)=>{e.sim.reset(((s%L)+L)%L,lat,v);e._s=e.sim.state.s;e.progress=T.delta(e._s,T.startS);e._stuckT=0;e.ai.stuck=e.ai.back=0;e.ai.lo=-20;e.ai.hi=20;};
 race.setGhost=g=>{race.refGhost=g&&g.data&&g.data.length>GN*4&&isFinite(g.lapTime)?g:null;gi=0;race.lapDelta=null;};
 race.sampleGhost=(g,t,out)=>sampleGhost(T,g,t,out);
 // ---- ゴーストの記録（プレイヤーだけ・10Hz・小さな JSON）
 let rec=null,gi=0;const r2=(v,k)=>Math.round(v*k)/k;
 const recStart=()=>{rec={v:1,dt:.1,car:P.id||P.name,lapTime:0,sectors:[],data:[]};gi=0;};
 const recPush=()=>{const S=P.sim.state;rec.data.push(r2(S.x,100),r2(S.z,100),r2(S.yaw,1000),r2(S.steer,100),r2(S.speed,10),r2(((P.progress%L)+L)%L,10));};
 race.setGhost(o.ghost);
 // ---- リセット：線の上・ほかの車のいない所へ
 const resetCar=e=>{const S=e.sim.state;let s=S.s,k=0;const clear=q=>E.every(f=>f===e||Math.abs(T.delta(f.sim.state.s,q))>9||f.sim.state.speed>8&&0);while(!clear(s)&&k++<12)s-=6;
  const back=T.delta(S.s,s);e.sim.reset(((s%L)+L)%L,lineAt(s),9);e.progress-=back;e._s=e.sim.state.s;e.ghosted=2.5;e._stuckT=0;e.ai.stuck=e.ai.back=0;e.lapValid=mode==='race'?e.lapValid:false;if(e.isPlayer){setWrong(false);e._wrong=0;}ev('reset',{entry:e});};
 race.resetPlayer=()=>{if(P&&race.phase!=='grid'&&race.phase!=='countdown')resetCar(P);};
 const setWrong=b=>{if(race.wrongWay!==b){race.wrongWay=b;ev('wrongway',{on:b});}};
 // ---- 周・区間
 const crossed=(e,p0,p1,t0,dt)=>{
  // 計測線を越えた時刻は step の中で割って求める
  const tAt=q=>t0+dt*clamp((q-p0)/Math.max(1e-6,p1-p0),0,1);
  const cp=Math.floor(p1/CP);if(cp>e._cpN&&cp>=0){for(let k=Math.max(0,e._cpN+1);k<=cp;k++)e._cp[k]=tAt(k*CP);e._cpN=cp;}
  if(e.finished&&mode==='race')return;
  if(p1<0)return;
  if(e.lap===0){e.lap=1;const t=mode==='race'?race.goTime:tAt(0);e._lapT0=e._secT0=t;e._sec=0;e.sectors=[];e.lapValid=true;if(e===P)recStart();if(mode==='race'&&laps===1&&e===P)ev('finallap',{entry:e});return;}
  const base=(e.lap-1)*L,next=base+(e._sec+1)*L/3;
  if(p0<next&&p1>=next){const t=tAt(next),st=t-e._secT0,tot=t-e._lapT0,k=e._sec;e.sectors.push(st);const ref=e===P&&race.refGhost&&race.refGhost.sectors,delta=ref&&ref.length===3?tot-ref.slice(0,k+1).reduce((a,b)=>a+b,0):(e._bestSplit?tot-e._bestSplit[k]:null);
   ev('sector',{entry:e,sector:k+1,time:st,total:tot,delta,best:!e.bestSectors[k]||st<e.bestSectors[k],isPlayer:e.isPlayer});if(e.lapValid&&(!e.bestSectors[k]||st<e.bestSectors[k]))e.bestSectors[k]=st;e._secT0=t;e._sec++;
   if(e._sec===3){const lt=tot,old=e.bestLap;e.lastLap=lt;e.lapTimes.push(lt);ev('lap',{entry:e,time:lt,lap:e.lap,valid:e.lapValid,isPlayer:e.isPlayer});
    if(e.lapValid&&(!old||lt<old)){e.bestLap=lt;let a=0;e._bestSplit=e.sectors.map(x=>a+=x);ev('best',{entry:e,time:lt,delta:old?lt-old:null,isPlayer:e.isPlayer});
     const g=e===P&&rec;if(g){recPush();g.lapTime=lt;g.sectors=e.sectors.slice();if(!race.ghost||lt<race.ghost.lapTime)race.ghost=g;if(!race.refGhost||lt<race.refGhost.lapTime)race.refGhost=g;}}
    e._lapT0=t;e._sec=0;e.sectors=[];e.lap++;e.lapValid=true;e.cutLap=0;if(e===P)recStart();
    if(laps&&e.lap>laps){e.lap=laps;e.finished=true;e.finishTime=t-race.goTime;e._doneOrder=t;
     if(mode==='race'){rank();const pos=1+E.filter(f=>f!==e&&f.finished&&f.finishTime+f.penalty<e.finishTime+e.penalty).length;e.position=pos;ev('finish',{entry:e,position:pos,time:e.finishTime+e.penalty,isPlayer:e.isPlayer});}
     else ev('finish',{entry:e,position:1,time:e.finishTime,isPlayer:e.isPlayer});
     if(e===P||(!P&&E.every(f=>f.finished)))race.phase='finished';if(E.every(f=>f.finished))ev('raceover',{});}
    else if(laps&&e.lap===laps&&mode==='race')ev('finallap',{entry:e,isPlayer:e.isPlayer});}}
 };
 // ---- 順位
 const rank=()=>{order.sort((a,b)=>a.finished&&b.finished?(a.finishTime+a.penalty)-(b.finishTime+b.penalty):a.finished?-1:b.finished?1:b.progress-a.progress);
  order.forEach((e,i)=>{const was=e.position;e.position=i+1;if(started&&mode==='race'&&!e.finished&&i+1<was&&race.time-race.goTime>4&&race.time-e._ot>1.5){const of=order[i+1];if(of){e._ot=race.time;ev('overtake',{by:e,of,position:i+1,isPlayer:e.isPlayer||of.isPlayer});}}});
  const gap=(a,b)=>{const k=Math.min(b._cpN,a._cpN);if(k<0)return Math.max(0,(a.progress-b.progress)/20);const t=b._cp[k]-a._cp[k];return Math.max(0,t);};
  for(let i=0;i<order.length;i++){const e=order[i];if(e.finished&&order[0].finished){e.gapLeader=e.finishTime+e.penalty-order[0].finishTime-order[0].penalty;e.gapAhead=i?e.finishTime+e.penalty-order[i-1].finishTime-order[i-1].penalty:0;}else{e.gapLeader=i?gap(order[0],e):0;e.gapAhead=i?gap(order[i-1],e):0;}}};
 race.standings=()=>order;
 race.results=()=>{const v=e=>{if(e.finished)return e.finishTime+e.penalty;const el=Math.max(1,race.time-race.goTime),left=Math.max(0,laps*L-e.progress);const pace=e.progress>L*.3?e.progress/el:46;return el+left/Math.max(15,pace)+e.penalty;};
  const a=E.map(e=>({entry:e,name:e.name,isPlayer:e.isPlayer,time:v(e),estimated:!e.finished,bestLap:e.bestLap,lapTimes:e.lapTimes.slice(),penalty:e.penalty})).sort((x,y)=>x.time-y.time);a.forEach((r,i)=>{r.position=i+1;r.gap=r.time-a[0].time;});return a;};
 // ---- 近道と道の外
 const limits=(e,dt)=>{const S=e.sim.state,p=S.trackPos;if(!race.trackLimits&&race.trackLimits!==undefined)return;
  if(S.offroad){e.offTime+=dt;e._cutT+=dt;const ref=e.ai.map[p.i],al=S.vx*p.tx+S.vz*p.tz;e._cut+=(al-ref*.80)*dt;if(e._cutT>.35&&e.isPlayer&&mode!=='race')e.lapValid=false;}
  else if(e._cutT>0){if(e.isPlayer&&mode==='race'&&!e.autopilot&&e._cut>7&&e._cutT>.8){e.cuts++;if(e.cuts%3===0){e.penalty+=3;ev('penalty',{entry:e,seconds:3,reason:'cut',isPlayer:true});}else ev('warning',{entry:e,reason:'cut',count:e.cuts,isPlayer:true});}
   e._cutT=0;e._cut=0;}};
 // ---- 車どうし
 const hw=E.map(e=>e.sim.c.width/2),hl=E.map(e=>e.sim.c.length/2);
 const collide=(a,b,dt)=>{const A=E[a],B=E[b];if(A.ghosted>0||B.ghosted>0)return;const S=A.sim.state,Q=B.sim.state,dx=Q.x-S.x,dz=Q.z-S.z,rs=Math.hypot(hw[a],hl[a])+Math.hypot(hw[b],hl[b]);if(dx*dx+dz*dz>rs*rs)return;
  const sa=Math.sin(S.yaw),ca=Math.cos(S.yaw),sb=Math.sin(Q.yaw),cb=Math.cos(Q.yaw);
  // 分離軸：重なりがいちばん小さい向きへ離す
  let best=1e9,nx=0,nz=0;const cfr=ca*cb+sa*sb,crs=Math.abs(sa*cb-ca*sb),ac=Math.abs(cfr);
  const test=(ax,az,ra,rb)=>{const d=dx*ax+dz*az,o=ra+rb-Math.abs(d);if(o<=0)return false;if(o<best){best=o;const s=d<0?-1:1;nx=ax*s;nz=az*s;}return true;};
  if(!test(sa,ca,hl[a],hl[b]*ac+hw[b]*crs)||!test(-ca,sa,hw[a],hw[b]*ac+hl[b]*crs)||!test(sb,cb,hl[a]*ac+hw[a]*crs,hl[b])||!test(-cb,sb,hw[a]*ac+hl[a]*crs,hw[b]))return;
  // 触れている点：中に入っている角の平均
  let px=0,pz=0,m=0;const cor=(X,Z,s,c,w,l,X2,Z2,s2,c2,w2,l2)=>{for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2){const x=X+s*l*i-c*w*j,z=Z+c*l*i+s*w*j,u=x-X2,v=z-Z2;if(Math.abs(u*s2+v*c2)<=l2+.05&&Math.abs(-u*c2+v*s2)<=w2+.05){px+=x;pz+=z;m++;}}};
  cor(S.x,S.z,sa,ca,hw[a],hl[a],Q.x,Q.z,sb,cb,hw[b],hl[b]);cor(Q.x,Q.z,sb,cb,hw[b],hl[b],S.x,S.z,sa,ca,hw[a],hl[a]);if(m){px/=m;pz/=m;}else{px=(S.x+Q.x)/2;pz=(S.z+Q.z)/2;}
  const ma=1/A.sim.c.mass,mb=1/B.sim.c.mass,ia=1/A.sim.c.Iz,ib=1/B.sim.c.Iz,sh=Math.min(best,.25)*.7/(ma+mb);S.x-=nx*sh*ma;S.z-=nz*sh*ma;Q.x+=nx*sh*mb;Q.z+=nz*sh*mb;
  const K=.6,rax=(px-S.x)*K,raz=(pz-S.z)*K,rbx=(px-Q.x)*K,rbz=(pz-Q.z)*K;   // 腕を短めに見て、軽い接触でスピンしにくくする
  const vx=Q.vx+Q.yawRate*rbz-S.vx-S.yawRate*raz,vz=Q.vz-Q.yawRate*rbx-S.vz+S.yawRate*rax,vn=vx*nx+vz*nz;if(vn>=0)return;
  const ca1=raz*nx-rax*nz,cb1=rbz*nx-rbx*nz,J=Math.min(-(1+(vn<-3?.12:.02))*vn/(ma+mb+ca1*ca1*ia+cb1*cb1*ib),16/(ma+mb));
  const tx=-nz,tz=nx,vt=vx*tx+vz*tz,ca2=raz*tx-rax*tz,cb2=rbz*tx-rbx*tz,Jt=clamp(-vt/(ma+mb+ca2*ca2*ia+cb2*cb2*ib),-.22*J,.22*J),jx=nx*J+tx*Jt,jz=nz*J+tz*Jt;
  S.vx-=jx*ma;S.vz-=jz*ma;S.yawRate=clamp(S.yawRate-(raz*jx-rax*jz)*ia,-3,3);Q.vx+=jx*mb;Q.vz+=jz*mb;Q.yawRate=clamp(Q.yawRate+(rbz*jx-rbx*jz)*ib,-3,3);
  const h=clamp((-vn-.4)/10,0,1),y=S.y+.5;for(const X of[S,Q]){if(h>X.hit){X.hit=h;X.hitX=px;X.hitY=y;X.hitZ=pz;}else if(Math.abs(vt)>2){X.scrape=Math.max(X.scrape,.3);if(X.hit<.05){X.hitX=px;X.hitY=y;X.hitZ=pz;}}}
  const key=a*64+b;if(h>.03&&race.time-(lastHit.get(key)??-9)>.5){lastHit.set(key,race.time);ev('collision',{a:A,b:B,strength:h,x:px,y,z:pz,isPlayer:A.isPlayer||B.isPlayer});}};
 const lastHit=new Map(),view=E.map(()=>E.map(()=>({ds:0,lat:0,v:0,len:4.5}))),lists=E.map(()=>[]),ctx={wet:0,cars:null,go:true,pace:1,cool:false,blocked:false},hin={steer:0,throttle:0,brake:0,handbrake:0,hold:true},helpI={};let tick=0,recT=0;
 // ---- 1 歩
 race.step=(dt,input)=>{
  race.events.length=0;race.time+=dt;tick++;const w=wet();
  if(race.phase==='grid'){gridT-=dt;if(gridT<=0&&o.autoStart!==false)race.startCountdown();}
  if(race.phase==='countdown'){lightT+=dt;const n=Math.min(5,Math.floor(lightT/.95));if(n!==race.lights&&n>0){race.lights=n;ev('light',{n});if(n===5)offAt=lightT+.7+rand()*1.7;}
   if(offAt&&lightT>=offAt){race.phase='racing';race.lights=-1;race.goTime=race.time;hold=false;started=true;ev('go',{});}}
  // ほかの車の見え方（相手の AI とスリップストリーム）…30Hz
  if(tick%4===1){for(let i=0;i<N;i++){const li=lists[i];li.length=0;const a=E[i].sim.state;let dr=0;for(let j=0;j<N;j++){if(i===j)continue;const b=E[j].sim.state,ds=T.delta(b.s,a.s);if(ds>95||ds<-30||E[j].ghosted>0)continue;const v=view[i][j];v.ds=ds;v.lat=b.trackPos.lateral;v.v=b.speed;v.len=E[j].sim.c.length;li.push(v);
     if(ds>4&&ds<48){const dl=Math.abs(v.lat-a.trackPos.lateral);dr=Math.max(dr,(1-(ds-4)/44)*clamp(1.35-dl/(1.5+.02*ds),0,1)*clamp((b.speed-22)/25,0,1));}}E[i]._draft=Math.min(1,dr);}
   rank();}
  const lead=P?P.progress:order[0].progress;
  for(let i=0;i<N;i++){const e=E[i],sim=e.sim,S=sim.state;if(e.ghosted>0)e.ghosted-=dt;sim.draft+=((e._draft||0)-sim.draft)*Math.min(1,dt*3);let I;
   const cool=e.finished&&mode!=='free',autoNow=!e.isPlayer||autoP||cool;
   if(autoNow){ctx.wet=w;ctx.cars=lists[i];ctx.cool=cool;ctx.go=!hold&&(race.time-race.goTime>e.ai.react||mode!=='race');ctx.blocked=false;ctx.ctl=e.ctl||null;ctx.launch=mode==='race'&&!hold&&race.time-race.goTime<4.5+i*.35;
    // ごく弱い調整：プレイヤーとの差が大きいときだけ ±3% まで
    ctx.pace=(!e.isPlayer&&mode==='race'&&P&&!P.finished)?1-clamp((e.progress-lead)/420,-1,1)*.03*(diff===3?.4:1):1;I=e.ai.drive(dt,ctx);
    if(hold){hin.throttle=I.throttle;hin.steer=0;hin.brake=0;hin.hold=true;I=hin;}
    // 長く動けない相手はコースへ戻す
    if(!hold&&!cool){if(Math.abs(S.speed)<2.5)e._stuckT+=dt;else e._stuckT=Math.max(0,e._stuckT-dt*.5);if(e._stuckT>7)resetCar(e);}
   }else{I=input||{};
    if(hold){if(o.falseStart&&(+I.throttle||0)>.2&&race.phase==='countdown'&&S.speed>.8&&!e._jump){e._jump=true;e.penalty+=5;ev('penalty',{entry:e,seconds:5,reason:'jump',isPlayer:true});}
     if(!o.falseStart){hin.throttle=I.throttle||0;hin.steer=I.steer||0;hin.brake=0;hin.hold=true;I=hin;}}
    else if(sim.assist.brakeHelp)I=brakeHelp(e,I,w);}
   sim.step(dt,I,env);}
  // ぶつかり合い（2 回くり返して多重衝突をほどく）
  if(N>1)for(let k=0;k<2;k++)for(let a=0;a<N;a++)for(let b=a+1;b<N;b++)collide(a,b,dt);
  for(let i=0;i<N;i++){const e=E[i],S=e.sim.state;const d=T.delta(S.s,e._s);e._s=S.s;const p0=e.progress;if(Math.abs(d)<60)e.progress+=d;S.lap=e.lap;if(started)crossed(e,p0,e.progress,race.time-dt,dt);limits(e,dt);}
  if(P){const S=P.sim.state,p=S.trackPos,al=S.vx*p.tx+S.vz*p.tz;
   if(started&&!P.finished&&!autoP){if(al<-4)P._wrong+=dt;else if(al>1.5||Math.abs(al)<.5)P._wrong=Math.max(0,P._wrong-dt*3);if(P._wrong>.8&&S.gear>0)setWrong(true);else if(P._wrong>2.5)setWrong(true);else if(P._wrong<=0)setWrong(false);}else if(race.wrongWay)setWrong(false);
   if(started&&P.lap>0&&!(P.finished&&mode==='race')){race.lapTime=race.time-P._lapT0;if(rec){recT=race.lapTime/rec.dt;const have=rec.data.length/GN;if(recT>=have&&have<6000)recPush();}
    const g=race.refGhost;if(g&&tick%6===0){const D=g.data,n=D.length/GN,q=((P.progress%L)+L)%L;while(gi<n-2&&D[(gi+1)*GN+5]<q&&D[(gi+1)*GN+5]<L-1)gi++;const a=D[gi*GN+5],b=D[(gi+1)*GN+5];if(b>a)race.lapDelta=race.lapTime-(gi+clamp((q-a)/(b-a),0,1.5))*g.dt;}}
   else if(!P.finished){race.lapTime=mode==='race'&&started?race.time-race.goTime:0;}}
 };
 // ブレーキの手助け：曲がりに対して速すぎるときだけ、なめらかに減速を足す
 const FIXED=1/120,HELP={look:.6,use:.92,lift:5,b0:2,b1:12,max:.8};   // 何秒先の速さを見るか・目安の割合・アクセルを戻しきる差・踏み始める差・踏みきるまでの幅（m/s）・いちばん強い踏み方
 const brakeHelp=(e,I,w)=>{const S=e.sim.state,m=race.profile(e),v=S.speed,h=clamp(+e.sim.assist.brakeHelp,0,1),i=S.trackPos.i;if(e._profWet!==w){e._profWet=w;e._prof=null;race.lineSpeed=race.profile(e);}
  // 少し速いだけならアクセルをゆるめ、ずっと速いときだけ踏む。どちらも急に変えない（切ったとたんにガクンと落ちるのを防ぐ）
  const P=race.profile(e),ov=v-P[(i+Math.round((3+v*HELP.look)/T.ds))%T.n]*HELP.use,on=v>12?1:0;
  const lift=on*clamp(ov/HELP.lift,0,1)*h,brk=on*clamp((ov-HELP.b0)/HELP.b1,0,1)*HELP.max*h*Math.sqrt(Math.max(.1,1-Math.min(1,Math.abs(S.az)/1.3)**2*.8));
  e._lift=(e._lift||0)+clamp(lift-(e._lift||0),-5*FIXED,4*FIXED);e._hb=(e._hb||0)+clamp(brk-(e._hb||0),-5*FIXED,2.6*FIXED);
  Object.assign(helpI,I);helpI.throttle=(+I.throttle||0)*(1-e._lift);helpI.brake=Math.max(+I.brake||0,e._hb);return helpI;};
 rank();return race;
}
