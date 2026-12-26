// 環状バトルの勝負（three.js に依存しない）。約束 docs/circuit-battle-contract.md §3
//  cars=battleCars(career,[相手…],{assist}) → createRace({mode:'free',cars}) → createBattle({track,race,rivals,seed}) → 毎回 race.step のあとに B.step(dt,{passing})
//  B.phase：cruise（流し）→ ready（並んで 3 つ数える。B.count）→ battle → win / lose →（BATTLE.after 秒）→ end
//  drain / hit の who：'me'（自分）か 'foe'（相手。foe＝B.foes の番号）
import {lapEstimate,racePath} from './ai.js';
import {CarSim} from './physics.js';
import {carOf,tuneSpec,START_CAR,isHard} from './garage.js';
import {rivalOf,MERGES} from './rivals.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};

// ---- 数の表（釣り合いはここだけ直す。m・秒・気力）
export const BATTLE={
 me:110,                          // 自分の気力
 gap0:[22,32],                    // 「勝負！」のとき、相手が何 m 前にいるか（1 人目・2 人目）
 // 追いつ追われつ（勝負の間だけ）：bandAt m から bandLen m かけて、離された相手はねばり、大きく前に出た相手はゆるむ
 bandAt:12, bandLen:50, pwUp:.30, pwDn:.30, vUp:.045, vDn:.075, muUp:.04,
 waitAt:20, waitEven:50,         // 前を走る相手は、waitEven m より先へは自分から離さない（まっすぐの速さだけで終わらない）
 cornerK:1.8,                     // カーブの多い道（東京）では、ねばり・仕掛け・息つぎを、力よりカーブの速さで効かせる倍率
 yield:1.3,                       // せまい道で、後ろに付かれた相手が片側へ寄る m
 trPw:.12, trV:.055,              // 個性（traits）：まっすぐの力・カーブの速さの効き方
 push:12, pushPw:.8, pushV:.09, pushMu:.05, pushFrom:90,      // 仕掛け：抜かれてしばらくすると、最長 push 秒だけ本気で追う（この距離より離れていたらしない）
 tire:8, tirePw:.3, tireV:.06, rest:2, lead:5, // 息つぎ：仕掛けのあとと、lead 秒前を走ったあとは、tire 秒だけゆるむ。次の仕掛けまで rest〜rest×2 秒
 press:1.6, pressAt:25, pressMin:2, pressNerve:.6,   // あおり：この距離まで後ろに付かれた車の減り方（毎秒）と、相手の度胸での変わり方
 bite:[0,.7,.85,1,1,1],           // 段ごとの、自分の気力の減り方（段 1・2 は手加減。壁も同じ）
 hard:[1.285,.13], hardTune:[0,3,3,4,4,5],   // 東京の「本気」（大阪の主を倒した人だけ）：pace を [0]+[1]×(pace−1) に上げ、相手の車も段ごとにこの段まで育てる
 ease:.012, easeMax:8,            // 続けて負けた回数だけ、相手が少し油断する（pace を下げる割合・回数の上限）
 dead:10, deadLate:5,             // この差までは横並びとみなして減らない（長引いたら狭くする）
 rate:.052, rateMax:4, warm:25,      // 1m・1 秒あたりの減り方と、その上限（毎秒）。始まりは 3 割から warm 秒かけて本来の強さへ
 far:260, farRate:.10, farMax:30, // 離れすぎ：ここから先は 1m ごとに毎秒さらに減る（決着を早める）
 late:75, lateSpan:45,            // この秒を過ぎると、減り方が lateSpan 秒ごとに 1 倍ずつ増える
 grace:3,                         // 始まってすぐは減らない秒
 limit:240,                       // これより長い勝負は、残りの気力の割合で決める
 hitBase:1.2, hitK:7, hitMin:.05, hitCool:1, hitNarrow:.65,   // 壁：ぶつかる強さ 0..1 → 減る量。壁だけでは 0 にならない（1 残る）。せまい道では当たりやすいので割り引く
 passBack:60, passFront:20,       // パッシングが届く距離（相手の後ろ / 相手を追い越したあと）
 cruise:[25.5,30],                // 相手が流す速さ m/s（92〜108km/h）
 readyV:33.5,                     // 並ぶ間の自分の速さの上限 m/s（約 120km/h。ここから上はアクセルが効かない）
 approach:5, count:3, after:4,    // 並ぶのを待つ最長・数える秒・決着のあと end までの秒
};
/** 毎秒の減り方。m＝離された距離、t＝勝負の時間 */
export function drainRate(m,t=10){const K=BATTLE,d=m-lerp(K.dead,K.deadLate,clamp((t-90)/40,0,1));if(!(d>0)||t<K.grace)return 0;
 return (Math.min(K.rateMax,d*K.rate)+clamp((m-K.far)*K.farRate,0,K.farMax))*lerp(.3,1,clamp(t/K.warm,0,1))*(1+Math.max(0,t-K.late)/K.lateSpan);}

/** あおり：すぐ後ろ d m に付かれた車の、毎秒の減り方 */
export const pressRate=(d,nerve=0)=>d>=BATTLE.pressMin&&d<=BATTLE.pressAt?BATTLE.press*(1-BATTLE.pressNerve*nerve):0;

/** createRace の cars。[0]=自分、[1..]=相手 */
export function battleCars(career,rivals,{assist,name='あなた'}={}){
 const o=career.owned[career.car]||{color:0},me=carOf(career.car);
 return[{...me,spec:tuneSpec(me.spec,o.tune),isPlayer:true,name,color:o.color,assist},
  ...rivals.map(x=>{const r=typeof x==='string'?rivalOf(x):x,c=carOf(r.car),h=isHard(career,r),tu=h?Object.fromEntries(Object.keys(r.tune).map(k=>[k,Math.max(r.tune[k],BATTLE.hardTune[r.rank])])):r.tune;return{...c,spec:tuneSpec(c.spec,tu),isPlayer:false,name:r.name,color:r.color,skill:r.skill,aggression:clamp(.4+.35*r.traits.nerve,.1,.9),rivalId:r.id,ease:career.lost?.[r.id]||0,hard:h};})];}

export function createBattle({track:T,race,rivals,seed=1,startS}){
 const K=BATTLE,rand=rng(seed|0),E=race.entries,me=race.player||E[0],line=racePath(T),wet=clamp(+race.env?.wet||0,0,1),D=T.delta;
 rivals=rivals.map(r=>typeof r==='string'?rivalOf(r):r);
 const B={phase:'cruise',time:0,count:0,lead:0,canPass:-1,best:0,swaps:0,events:[],me:{spirit:K.me,max:K.me},foes:[],winner:null,dist:0};
 const ev=(type,d)=>B.events.push({type,...d});
 // ---- 相手の強さ：はじめの車で走ったときの見込みの時間 ÷ pace になるように、運転の本気度 x を探す
 const sc=carOf(START_CAR),ref=lapEstimate(T,new CarSim(sc.spec,T,{dims:sc.dims}).c,{line,use:.80,wet});
 const F=E.filter(e=>e!==me).slice(0,rivals.length).map((e,i)=>{const r=rivals[i],goal=ref/((e.hard?K.hard[0]+K.hard[1]*((r.pace||1)-1):r.pace||1)*(1-K.ease*clamp(+e.ease||0,0,K.easeMax))),tr=r.traits||{};let lo=0,hi=1;
  const at=x=>({use:.56+.42*x,pw:(.36+.72*x),mu:1});
  for(let k=0;k<9;k++){const x=(lo+hi)/2,q=at(x);if(lapEstimate(T,e.sim.c,{line,wet,use:q.use,mus:q.mu,pws:q.pw})>goal)lo=x;else hi=x;}
  const q=at((lo+hi)/2);e.sim.powerScale=q.pw;e.sim.muScale=q.mu;e.ai.setUse(q.use,1);
  const f={spirit:r.spirit,max:r.spirit,out:false,gap:0,rival:r};B.foes.push(f);
  f.x=(lo+hi)/2;return{e,f,r,q,off:0,cruise:lerp(K.cruise[0],K.cruise[1],rand()),lane:0,cool:0,hitP:0,m:{pw:1,v:1,mu:1},turn:0,ph:rand()*6.28,ahead:true,said:{},panic:0,panicCd:0,rush:0,tail:0,st:'tire',led:true,stT:K.tire};});
 const bite=K.bite[rivals[0]?.rank]??1;
 const meP={cool:0,hitP:0},P0=me.sim.powerScale;
 // ---- はじめの置き場所：長いまっすぐのどこか。相手は前を流している
 if(startS===undefined){let best=0,bs=T.startS;for(let k=0;k<24;k++){const s=rand()*T.length;let c=0;for(let d=-20;d<420;d+=12)c=Math.max(c,Math.abs(T.curv[Math.floor((((s+d)%T.length)+T.length)%T.length/T.ds)%T.n]));const g=1/(c+.0006);if(g>best*1.05){best=g;bs=s;}}startS=bs;}
 const side0=rand()<.5?-1:1;race.placeCar(me,startS,-1.9*side0,24);
 F.forEach((o,i)=>{o.lane=(i?-1:1)*1.9*side0;race.placeCar(o.e,startS+75+i*16,o.lane,o.cruise);o.e.ctl={cap:o.cruise,lane:o.lane,block:0};});
 const gapOf=o=>B.phase==='cruise'||B.phase==='ready'?D(o.e.sim.state.s,me.sim.state.s):o.e.progress-me.progress+o.off;
 const narrow=T.width[0]<11,cw=narrow?K.cornerK:1,sideL=Math.min(3.8,T.width[0]/2-1.25);   // 決着のついた車が寄る列（せまい道でもはみ出さない）
 const live=()=>F.filter(o=>!o.f.out);
 let t0=0,side=-1,near=false,drT=0,passP=false,p0=me.progress;
 const finish=win=>{B.phase=win?'win':'lose';B.winner=win?'me':'foe';t0=0;me.sim.powerScale=P0;for(const o of F){o.e.sim.powerScale=o.q.pw;o.e.sim.muScale=o.q.mu;}ev(win?'win':'lose',{});for(const o of F)o.e.ctl={cap:win||o.f.out?24:0,lane:win||o.f.out?-sideL:undefined,block:0};};
 // ---- 壁：強く当たった瞬間だけ数える。車どうしの当たりは数えない
 const wall=(e,m,touch,dt)=>{m.cool-=dt;if(touch)m.touch=.3;else m.touch=(m.touch||0)-dt;const S=e.sim.state,p=S.trackPos,up=S.hit>m.hitP+.02&&S.hit>K.hitMin,h=S.hit;m.hitP=S.hit;
  const room=(p.lateral>0?p.barR-p.lateral:p.barL+p.lateral);if(!up||m.cool>0||m.touch>0||room>e.sim.c.length/2+e.sim.c.width/2+.3)return 0;m.cool=K.hitCool;return(K.hitBase+K.hitK*h)*(narrow?K.hitNarrow:1);};
 const say=(i,k)=>{const t=F[i].r.line?.[k];if(t)ev('say',{foe:i,text:t});};
 // ---- 勝負の間の走り方：追いつ追われつ・得意と苦手・ひとりずつの癖（quirk）。少しずつ変えるので、急には動かない
 const drive=(o,i,dt)=>{const V=me.sim.state;
  const g=o.f.gap,tr=o.r.traits||{},Q=o.r.quirk,S=o.e.sim.state,n=T.n,t=B.time,sp=o.f.spirit/o.f.max,c=o.e.ctl;
  let cv=0;for(let d=-10;d<50;d+=6)cv=Math.max(cv,Math.abs(T.curv[(S.trackPos.i+Math.round(d/T.ds)+n)%n]));o.turn+=(clamp((cv-.0012)/.0025,0,1)-o.turn)*Math.min(1,dt*2);
  const kk=Q==='match'?1.5:1,b=clamp((-g-K.bandAt)/K.bandLen,0,1)*kk,a=clamp((g-K.bandAt)/K.bandLen,0,1)*kk;
  let pw=(1+K.pwUp*b-K.pwDn*a)*(1+K.trPw*(tr.straight||0)*(1-o.turn)),v=(1+K.vUp*cw*b-K.vDn*a)*(1+K.trV*(tr.corner||0)*o.turn),bias=o.bias||0;
  // 仕掛けと息つぎ：抜かれる → 少し待つ → 追う → 息をつく、のくり返し。速い車で離していれば届かない
  o.stT-=dt;{const x=F.find(y=>y!==o&&!y.f.out);if(x&&x.st==='tire'&&x.led&&g>0&&o.st!=='tire'){o.st='tire';o.led=true;o.stT=x.stT;}}   // 2 人組は、いっしょに息をつく
  if(o.st==='rest'){if(o.stT<=0){if(g<-6&&g>-K.pushFrom){o.st='push';o.stT=K.push;}else if(g>-6){o.lead=(o.lead||0)+dt;if(o.lead>K.lead){o.st=g<6&&rand()<.5?'push':'tire';o.led=true;o.stT=o.st==='push'?K.push:K.tire*1.7;}}}}
  else if(o.stT<=0||(o.st==='push'&&g>12)||(o.st==='tire'&&o.led&&g<-12)){o.lead=0;if(o.st==='push'){o.st='tire';o.led=g>0;o.stT=o.led?K.tire*1.7:K.tire*.7;}else{o.st='rest';o.stT=K.rest*(1+rand());}}
  c.cap=g>K.waitAt?Math.max(14,V.speed+(K.waitEven-g)*.12):0;c.push=o.st==='push';if(o.st==='push'){c.cap=V.speed+8;pw*=1+K.pushPw;v*=1+K.pushV*cw;}else if(o.st==='tire'){pw*=1-K.tirePw;v*=1-K.tireV*cw;}
  // せまい 2 車線（東京）：後ろに付かれたら片側へ寄って、反対の列をあける（ふさぐ癖の人は別）
  if(narrow&&Q!=='flag'){if(g>1&&g<32){if(!o.side)o.side=V.trackPos.lateral>S.trackPos.lateral?-1:1;bias+=o.side*K.yield;}else o.side=0;}
  // 抜かれた・抜いた
  const was=o.ahead;if(g>4)o.ahead=true;else if(g<-5)o.ahead=false;if(was&&!o.ahead){if(!o.said.passed){o.said.passed=true;say(i,'passed');}o.rush=6;}o.rush-=dt;
  o.tail=g>K.pressMin&&g<K.pressAt?o.tail+dt:0;o.panic-=dt;o.panicCd-=dt;
  if(Q==='panic'){if(o.tail>1.5&&o.panicCd<0&&o.turn>.3){o.panic=2.6;o.panicCd=9;}if(o.panic>0){v*=.94;bias+=-Math.sign(T.curv[S.trackPos.i])*2.4;}}   // あおられると、カーブで外へふくらむ
  else if(Q==='early'){pw*=t<18?1.12:.97;v*=t<18?1.02:.995;}
  else if(Q==='late'){if(sp<.45){pw*=1.12;v*=1.025;}}
  else if(Q==='long'){const k=clamp((t-20)/60,0,1);pw*=.95+.17*k;v*=.99+.03*k;}
  else if(Q==='blink'){const k=Math.sin(t*2*Math.PI/18+o.ph);pw*=1+.16*k;v*=1+.03*k;}
  else if(Q==='alone'){if(F.some(x=>x!==o&&x.f.out)){pw*=1.12;v*=1.025;}}
  else if(Q==='counter'){if(o.rush>0){pw*=1.18;v*=1.03;}else{pw*=.98;}}
  // 東京の癖
  else if(Q==='stamp'){if(was&&!o.ahead)o.wait=6;o.wait=(o.wait||0)-dt;if(o.wait>0){pw*=.86;v*=.975;}else if(o.wait>-6){pw*=1.14;v*=1.02;}}   // 承認待ち：抜かれて 6 秒は動けず、そのあと 6 秒がんばる
  else if(Q==='climb'){const k=clamp(S.trackPos.grade/.03,-1,1);pw*=1-.22*Math.max(0,k)+.05*Math.max(0,-k);v*=1-.04*Math.max(0,k);}   // 上り坂で息が切れる
  else if(Q==='burn'){pw*=.84+.26*sp;v*=.965+.05*sp;}   // 気力が減るほど弱まる
  else if(Q==='exit'){o.out=o.turn>.5?3:(o.out||0)-dt;if(o.out>0&&o.turn<.5){pw*=1.22;v*=1.02;}else pw*=.97;}   // カーブの出口で伸びる
  else if(Q==='overtime'||Q==='clock'){const k=(Q==='clock'?-1:1)*clamp((t-45)/6,-1,1);pw*=1+.09*k;v*=1+.02*k;}   // 45 秒で強さが入れかわる
  else if(Q==='tunnel'){const k=T.inTunnel(S.trackPos.i);pw*=k?1.22:.97;v*=k?1.05:.99;}
  else if(Q==='flag'){const on=(t+o.ph)%10<5;c.block=on?1:0;if(on&&g>3&&g<28)bias+=clamp(V.trackPos.lateral-line.lat[S.trackPos.i],-1.6,1.6);}   // 5 秒ふさいで、5 秒あける
  else if(Q==='echo'){const k=g>1&&g<15?1:g>15&&g<45?-1:0;pw*=1+.12*k;v*=1+.02*k;}   // 近いほど速い
  else if(Q==='merge'||Q==='throne'){const k=MERGES.some(x=>{const d=D(x,S.s);return d>-40&&d<320;})||(Q==='throne'&&T.inTunnel(S.trackPos.i));pw*=k?1.16:.97;v*=k?1.035:.992;}
  else if(Q==='proxy'){const k=F.some(x=>x!==o&&x.f.out);pw*=k?.88:1.05;v*=k?.975:1.01;}
  const r=Math.min(1,dt*2),m=o.m;m.pw+=(pw-m.pw)*r;m.v+=(v-m.v)*r;m.mu+=(1+K.muUp*b+(o.st==='push'?K.pushMu:0)-m.mu)*r;
  o.e.sim.powerScale=o.q.pw*m.pw;o.e.sim.muScale=o.q.mu*m.mu;c.pace=Math.min(m.v,Math.sqrt(.99/o.q.use));c.bias=bias;};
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
   F.forEach((o,i)=>{const want=K.gap0[i]??K.gap0[1];o.e.sim.powerScale=o.q.pw*1.5;o.e.ctl.lane=o.lane;o.e.ctl.cap=clamp(V.speed+clamp((want-o.f.gap)*.55,-13,15),12,75);});
   B.lead=-Math.max(...F.map(o=>o.f.gap));
   if(!B.count){if(Math.abs(F[0].f.gap-K.gap0[0])<8||t0>K.approach){B.count=K.count;t0=0;ev('ready',{count:K.count});}return;}
   B.count=Math.max(1,Math.ceil(K.count-t0));
   if(t0>=K.count){B.phase='battle';B.count=0;t0=0;B.time=0;me.sim.powerScale=P0;ev('go',{});
    F.forEach((o,i)=>{o.e.sim.powerScale=o.q.pw;o.off=D(o.e.sim.state.s,V.s)-(o.e.progress-me.progress);o.bias=F.length>1?(i?-.9:.9):0;o.e.ctl={block:o.r.quirk==='block'?1:narrow?0:clamp(.35+.3*(o.r.traits?.nerve||0),0,.7),bias:o.bias,pace:1};});}
   return;}
  if(B.phase==='battle'){
   B.time+=dt;const L=live(),mt=race.events.some(e=>e.type==='collision'&&(e.a===me||e.b===me));let g=-1e9;for(const o of L)g=Math.max(g,o.f.gap);B.lead=-g;
   B.best=Math.max(B.best,B.lead);{const f=B.lead>5?1:B.lead<-5?-1:0;if(f&&f!==side){side=f;B.swaps++;}}
   F.forEach((o,i)=>{if(!o.f.out)drive(o,i,dt);});
   const tick=(drT-=dt)<=0;if(tick)drT=.5;
   const a=drainRate(g,B.time)+pressRate(L.reduce((m,o)=>-o.f.gap>K.pressMin?Math.min(m,-o.f.gap):m,1e9),0);if(a>0){B.me.spirit=Math.max(0,B.me.spirit-a*bite*dt);if(tick)ev('drain',{who:'me',rate:a});}
   let h=wall(me,meP,mt,dt)*bite;if(h){B.me.spirit=Math.max(Math.min(1,B.me.spirit),B.me.spirit-h);ev('hit',{who:'me',amount:h});}
   for(const o of L){const i=F.indexOf(o),d=drainRate(-o.f.gap,B.time)+pressRate(o.f.gap,o.r.traits?.nerve||0);if(d>0){o.f.spirit=Math.max(0,o.f.spirit-d*dt);if(tick)ev('drain',{who:'foe',foe:i,rate:d});}
    h=wall(o.e,o,race.events.some(e=>e.type==='collision'&&(e.a===o.e||e.b===o.e)),dt);if(h){o.f.spirit=Math.max(Math.min(1,o.f.spirit),o.f.spirit-h);ev('hit',{who:'foe',foe:i,amount:h});}
    if(!o.said.half&&o.f.spirit<o.f.max*.5&&o.f.spirit>0){o.said.half=true;say(i,'half');}
    if(o.f.spirit<=0){o.f.out=true;o.e.sim.muScale=o.q.mu;o.e.sim.powerScale=o.q.pw;o.e.ctl={cap:24,lane:-sideL,block:0};ev('foeout',{foe:i});}}
   if(!live().length)finish(true);else if(B.me.spirit<=0)finish(false);
   else if(B.time>=K.limit){const l=live(),q=l.reduce((s,o)=>s+o.f.spirit/o.f.max,0)/l.length,m=B.me.spirit/B.me.max;finish(m>q||(m===q&&B.lead>0));}
   return;}
  if(t0>=K.after)B.phase='end';
 };
 return B;
}
