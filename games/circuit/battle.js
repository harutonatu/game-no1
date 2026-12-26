// 環状バトルの勝負（three.js に依存しない）。約束 docs/circuit-battle-contract.md §3
//  cars=battleCars(career,[相手…],{assist}) → createRace({mode:'free',cars}) → createBattle({track,race,rivals,seed}) → 毎回 race.step のあとに B.step(dt,{passing})
//  B.phase：cruise（流し）→ ready（並んで 3 つ数える。B.count）→ battle → win / lose →（BATTLE.after 秒）→ end
//  drain / hit の who：'me'（自分）か 'foe'（相手。foe＝B.foes の番号）
import {lapEstimate,racePath} from './ai.js';
import {CarSim} from './physics.js';
import {carOf,tuneSpec,START_CAR} from './garage.js';
import {rivalOf} from './rivals.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};

// ---- 数の表（釣り合いはここだけ直す。m・秒・気力）
export const BATTLE={
 me:110,                          // 自分の気力
 dead:10, deadLate:5,             // この差までは横並びとみなして減らない（長引いたら狭くする）
 rate:.036, rateMax:4, warm:40,      // 1m・1 秒あたりの減り方と、その上限（毎秒）。始まりは 3 割から warm 秒かけて本来の強さへ
 far:260, farRate:.10, farMax:30, // 離れすぎ：ここから先は 1m ごとに毎秒さらに減る（決着を早める）
 late:75, lateSpan:45,            // この秒を過ぎると、減り方が lateSpan 秒ごとに 1 倍ずつ増える
 grace:3,                         // 始まってすぐは減らない秒
 limit:240,                       // これより長い勝負は、残りの気力の割合で決める
 hitBase:1.2, hitK:7, hitMin:.05, hitCool:1,   // 壁：ぶつかる強さ 0..1 → 減る量。壁だけでは 0 にならない（1 残る）
 passBack:60, passFront:20,       // パッシングが届く距離（相手の後ろ / 相手を追い越したあと）
 cruise:[25.5,30],                // 相手が流す速さ m/s（92〜108km/h）
 readyV:33.5,                     // 並ぶ間の自分の速さの上限 m/s（約 120km/h。ここから上はアクセルが効かない）
 approach:5, count:3, after:4,    // 並ぶのを待つ最長・数える秒・決着のあと end までの秒
};
/** 毎秒の減り方。m＝離された距離、t＝勝負の時間 */
export function drainRate(m,t=10){const K=BATTLE,d=m-lerp(K.dead,K.deadLate,clamp((t-90)/40,0,1));if(!(d>0)||t<K.grace)return 0;
 return (Math.min(K.rateMax,d*K.rate)+clamp((m-K.far)*K.farRate,0,K.farMax))*lerp(.3,1,clamp(t/K.warm,0,1))*(1+Math.max(0,t-K.late)/K.lateSpan);}

/** createRace の cars。[0]=自分、[1..]=相手 */
export function battleCars(career,rivals,{assist,name='あなた'}={}){
 const o=career.owned[career.car]||{color:0},me=carOf(career.car);
 return[{...me,spec:tuneSpec(me.spec,o.tune),isPlayer:true,name,color:o.color,assist},
  ...rivals.map(x=>{const r=typeof x==='string'?rivalOf(x):x,c=carOf(r.car);return{...c,spec:tuneSpec(c.spec,r.tune),isPlayer:false,name:r.name,color:r.color,skill:r.skill,aggression:clamp(.4+.35*r.traits.nerve,.1,.9),rivalId:r.id};})];}

export function createBattle({track:T,race,rivals,seed=1,startS}){
 const K=BATTLE,rand=rng(seed|0),E=race.entries,me=race.player||E[0],line=racePath(T),wet=clamp(+race.env?.wet||0,0,1),D=T.delta;
 rivals=rivals.map(r=>typeof r==='string'?rivalOf(r):r);
 const B={phase:'cruise',time:0,count:0,lead:0,canPass:-1,events:[],me:{spirit:K.me,max:K.me},foes:[],winner:null,dist:0};
 const ev=(type,d)=>B.events.push({type,...d});
 // ---- 相手の強さ：はじめの車で走ったときの見込みの時間 ÷ pace になるように、運転の本気度 x を探す
 const sc=carOf(START_CAR),ref=lapEstimate(T,new CarSim(sc.spec,T,{dims:sc.dims}).c,{line,use:.80,wet});
 const F=E.filter(e=>e!==me).slice(0,rivals.length).map((e,i)=>{const r=rivals[i],goal=ref/(r.pace||1),tr=r.traits||{};let lo=0,hi=1;
  const at=x=>({use:.56+.42*x,pw:(.36+.72*x)*(1+.03*(tr.straight||0)),mu:1+.02*(tr.corner||0)});
  for(let k=0;k<9;k++){const x=(lo+hi)/2,q=at(x);if(lapEstimate(T,e.sim.c,{line,wet,use:q.use,mus:q.mu,pws:q.pw})>goal)lo=x;else hi=x;}
  const q=at((lo+hi)/2);e.sim.powerScale=q.pw;e.sim.muScale=q.mu;e.ai.setUse(q.use,1);
  const f={spirit:r.spirit,max:r.spirit,out:false,gap:0,rival:r};B.foes.push(f);
  f.x=(lo+hi)/2;return{e,f,r,q,off:0,cruise:lerp(K.cruise[0],K.cruise[1],rand()),lane:0,cool:0,hitP:0,weak:false};});
 const meP={cool:0,hitP:0},P0=me.sim.powerScale;
 // ---- はじめの置き場所：長いまっすぐのどこか。相手は前を流している
 if(startS===undefined){let best=0,bs=T.startS;for(let k=0;k<24;k++){const s=rand()*T.length;let c=0;for(let d=-20;d<420;d+=12)c=Math.max(c,Math.abs(T.curv[Math.floor((((s+d)%T.length)+T.length)%T.length/T.ds)%T.n]));const g=1/(c+.0006);if(g>best*1.05){best=g;bs=s;}}startS=bs;}
 const side0=rand()<.5?-1:1;race.placeCar(me,startS,-1.9*side0,24);
 F.forEach((o,i)=>{o.lane=(i?-1:1)*1.9*side0;race.placeCar(o.e,startS+75+i*16,o.lane,o.cruise);o.e.ctl={cap:o.cruise,lane:o.lane,block:0};});
 const gapOf=o=>B.phase==='cruise'||B.phase==='ready'?D(o.e.sim.state.s,me.sim.state.s):o.e.progress-me.progress+o.off;
 const live=()=>F.filter(o=>!o.f.out);
 let t0=0,near=false,drT=0,passP=false,p0=me.progress;
 const finish=win=>{B.phase=win?'win':'lose';B.winner=win?'me':'foe';t0=0;me.sim.powerScale=P0;ev(win?'win':'lose',{});for(const o of F)o.e.ctl={cap:win||o.f.out?24:0,lane:win||o.f.out?-3.8:undefined,block:0};};
 // ---- 壁：強く当たった瞬間だけ数える。車どうしの当たりは数えない
 const wall=(e,m,touch,dt)=>{m.cool-=dt;if(touch)m.touch=.3;else m.touch=(m.touch||0)-dt;const S=e.sim.state,p=S.trackPos,up=S.hit>m.hitP+.02&&S.hit>K.hitMin,h=S.hit;m.hitP=S.hit;
  const room=(p.lateral>0?p.barR-p.lateral:p.barL+p.lateral);if(!up||m.cool>0||m.touch>0||room>e.sim.c.length/2+e.sim.c.width/2+.3)return 0;m.cool=K.hitCool;return K.hitBase+K.hitK*h;};
 B.step=(dt,inp)=>{
  B.events.length=0;if(!(dt>0)||B.phase==='end')return;const V=me.sim.state,now=!!(inp&&inp.passing),press=now&&!passP;passP=now;t0+=dt;
  {const d=me.progress-p0;p0=me.progress;if(d>0&&d<5)B.dist+=d;}
  for(const o of F)o.f.gap=gapOf(o);
  if(B.phase==='cruise'){
   let c=-1;F.forEach((o,i)=>{const g=o.f.gap;if(g<K.passBack&&g>-K.passFront&&(c<0||Math.abs(g)<Math.abs(F[c].f.gap)))c=i;
    // 追い越されたらついて行く・離れたら待つ・見えないほど離れたら前へ置き直す
    let cap=o.cruise+(i?clamp((F[0].f.gap-14-g)*.3,-4,4):0);if(g<-12)cap=Math.max(cap,V.speed+clamp((-g-12)*.25,0,12));else if(g>45)cap=clamp(V.speed-4,6,cap);
    if((g<-25)!==!!o.chase&&(g<-25||g>-5)){o.chase=g<-25;o.e.sim.powerScale=o.chase?Math.max(1.35,o.q.pw):o.q.pw;o.e.ai.setUse(o.chase?.97:o.q.use);}   // ついて行く間だけ速く
    if(g>600||g<-250){const s=V.s+380+i*16;race.placeCar(o.e,s,o.lane,o.cruise);}
    o.e.ctl.cap=cap;});
   if(c>=0&&!near)ev('canpass',{foe:c});near=c>=0;B.canPass=c;B.lead=-Math.max(...F.map(o=>o.f.gap));
   if(press&&c>=0){ev('passing',{foe:c});B.phase='ready';B.canPass=-1;B.count=0;t0=0;const sd=V.trackPos.lateral>0?-1:1;for(const o of F){o.lane=2.3*sd;if(o.chase){o.chase=false;o.e.sim.powerScale=o.q.pw;o.e.ai.setUse(o.q.use);}}}
   return;}
  if(B.phase==='ready'){
   // 並ぶ：相手が自分の横へ速さを合わせる。自分は約 120km/h より上へは伸びない（公平な走り出し）
   me.sim.powerScale=P0*clamp((K.readyV-V.speed)/3,0,1);
   F.forEach((o,i)=>{const want=i?-9:2;o.e.sim.powerScale=o.q.pw*1.5;o.e.ctl.lane=o.lane;o.e.ctl.cap=clamp(V.speed+clamp((want-o.f.gap)*.55,-13,15),12,75);});
   B.lead=-Math.max(...F.map(o=>o.f.gap));
   if(!B.count){if(Math.abs(F[0].f.gap-2)<10||t0>K.approach){B.count=K.count;t0=0;ev('ready',{count:K.count});}return;}
   B.count=Math.max(1,Math.ceil(K.count-t0));
   if(t0>=K.count){B.phase='battle';B.count=0;t0=0;B.time=0;me.sim.powerScale=P0;ev('go',{});
    F.forEach((o,i)=>{o.e.sim.powerScale=o.q.pw;o.off=D(o.e.sim.state.s,V.s)-(o.e.progress-me.progress);o.e.ctl={block:clamp(.35+.3*(o.r.traits?.nerve||0),0,.7),bias:F.length>1?(i?-.9:.9):0};});}
   return;}
  if(B.phase==='battle'){
   B.time+=dt;const L=live(),mt=race.events.some(e=>e.type==='collision'&&(e.a===me||e.b===me));let g=-1e9;for(const o of L)g=Math.max(g,o.f.gap);B.lead=-g;
   const tick=(drT-=dt)<=0;if(tick)drT=.5;
   const a=drainRate(g,B.time);if(a>0){B.me.spirit=Math.max(0,B.me.spirit-a*dt);if(tick)ev('drain',{who:'me',rate:a});}
   let h=wall(me,meP,mt,dt);if(h){B.me.spirit=Math.max(Math.min(1,B.me.spirit),B.me.spirit-h);ev('hit',{who:'me',amount:h});}
   for(const o of L){const i=F.indexOf(o),d=drainRate(-o.f.gap,B.time);if(d>0){o.f.spirit=Math.max(0,o.f.spirit-d*dt);if(tick)ev('drain',{who:'foe',foe:i,rate:d});}
    h=wall(o.e,o,race.events.some(e=>e.type==='collision'&&(e.a===o.e||e.b===o.e)),dt);if(h){o.f.spirit=Math.max(Math.min(1,o.f.spirit),o.f.spirit-h);ev('hit',{who:'foe',foe:i,amount:h});}
    // 気力が残り少ない：度胸のある人は粘り、無い人は乱れる
    if(!o.weak&&o.f.spirit<o.f.max*.35){o.weak=true;o.e.ai.setUse(o.q.use*(1+.02*(o.r.traits?.nerve||0)));}
    if(o.f.spirit<=0){o.f.out=true;o.e.ctl={cap:24,lane:-3.8,block:0};ev('foeout',{foe:i});}}
   if(!live().length)finish(true);else if(B.me.spirit<=0)finish(false);
   else if(B.time>=K.limit){const l=live(),q=l.reduce((s,o)=>s+o.f.spirit/o.f.max,0)/l.length,m=B.me.spirit/B.me.max;finish(m>q||(m===q&&B.lead>0));}
   return;}
  if(t0>=K.after)B.phase='end';
 };
 return B;
}
