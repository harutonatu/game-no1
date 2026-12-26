// 環状バトルの車庫：お金・部品・車・保存（three.js に依存しない）。約束 docs/circuit-battle-contract.md §3
//  保存キー circuit.career（読み書きは main）。career は {v,money,car,owned,beaten,stats}
import {CARS,COLORS} from './car-specs.js';
import {normalizeSpec} from './physics.js';
import {RIVALS,rivalOf,TEAMS,teamsOf} from './rivals.js';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const int=(v,a,b,d)=>typeof v==='number'&&Number.isFinite(v)?Math.round(clamp(v,a,b)):d;

// ---- 数の表（釣り合いはここだけ直す）
export const ECON={
 max:5, step:[1,1.7,2.7,4,5.6],                 // 部品の値段＝base×step[次の段−1]
 again:[1,.5,.4,.35],                          // 同じ相手への 2 回目からの賞金の割合（最後の数が下限）
 loseClose:.1,                               // 負けても、相手の気力をけずった割合だけ上乗せ（あと少しの負けほど多い）
 loseRate:.15, leadBonus:.2, leadFull:250, timeBonus:.1, timeFull:120,   // 負けたときの割合・大差の上乗せ・早い勝ちの上乗せ
 needWins:{2:2,3:2,4:2,5:2},                  // 段を開くのに、前の段で倒す組の数
 moneyMax:9999999999,
};
const price=base=>lv=>lv>=1&&lv<=ECON.max?Math.round(base*ECON.step[Math.floor(lv)-1]/1000)*1000:0;   // 上限の先は 0（買えない）
export const PARTS=[
 {id:'engine',name:'エンジン',desc:'力と回る限界が上がる。どの速さでも伸びる。',max:ECON.max,price:price(160000)},
 {id:'turbo',name:'ターボ',desc:'力がぐっと上がる。まっすぐで差がつく。',max:ECON.max,price:price(200000)},
 {id:'tire',name:'タイヤ',desc:'よくくいつく。カーブを速く曲がれて、立ち上がりも良くなる。',max:ECON.max,price:price(150000)},
 {id:'brake',name:'ブレーキ',desc:'短く止まれる。カーブの手前まで攻められる。',max:ECON.max,price:price(70000)},
 {id:'weight',name:'軽量化',desc:'車が軽くなる。加速・カーブ・ブレーキの全部に効く。',max:ECON.max,price:price(150000)},
 {id:'aero',name:'エアロ',desc:'空気で車を押さえつける。速いカーブで安定する。',max:ECON.max,price:price(100000)},
 {id:'gear',name:'ミッション',desc:'高いギアが伸びて、最高速が上がる。',max:ECON.max,price:price(100000)},
];
export const CAR_PRICE={tg:900000,ls:3300000,tc:5000000,dr:8800000,gt:9600000,mr:18000000};
// まだ無い車は、似た車で動かす
const ALT={tg:'ls',dr:'gt'};
export const carOf=id=>CARS.find(c=>c.id===id)||CARS.find(c=>c.id===ALT[id])||CARS[0];
export const START_CAR=CARS.some(c=>c.id==='tg')?'tg':'ls';

// ---- チューン。元の spec は変えない
const lvOf=(t,k)=>int(obj(t)[k],0,ECON.max,0);
export function tuneSpec(spec,tune){
 const t=k=>lvOf(tune,k),s={...spec},en=t('engine'),tu=t('turbo'),ti=t('tire'),br=t('brake'),we=t('weight'),ae=t('aero'),ge=t('gear');
 const room=clamp(1+(.29-spec.power/(spec.mass||1400))*8,.75,2.3);   // 重さのわりに力の小さい車ほど、のびしろが大きい（はじめの車でも育て切れば主と五分。速い車を買うだけでは終わらない）
 const pw=(1+.045*en*room)*(1+.055*tu*room)*(1+.008*ge),rv=1+.012*en;
 s.power=spec.power*pw;if(spec.torque)s.torque=spec.torque*pw/rv;
 s.redline=Math.round((spec.redline||7200)*rv);s.maxRpm=Math.round((spec.maxRpm||s.redline*1.04)*rv);if(spec.peakRpm)s.peakRpm=spec.peakRpm*rv;
 // physics は 1.17 より大きい grip を「摩擦係数（1.2 倍した数）」と読む。超えたらその形で渡す
 const g=(spec.grip>1.17?spec.grip/1.2:spec.grip??1)*(1+.032*ti);s.grip=g>1.17?g*1.2:g;
 s.brake=Math.min(1.6,(spec.brake??1.18)*(1+.055*br)*(1+.008*ti));
 s.mass=spec.mass*(1-.032*we);if(typeof spec.cg==='number')s.cg=spec.cg-.006*we-.004*ae;
 s.aero=(spec.aero??.4)+.13*ae;s.cda=(spec.cda??.82)*(1-.012*ae);
 // 高いギアほど大きく伸ばす（発進は鈍らない）
 if(Array.isArray(spec.gears)){const n=spec.gears.length-1;s.gears=spec.gears.map((x,i)=>x*(1-.034*Math.min(1.35,Math.max(1,room))*ge*Math.pow(n?i/n:1,1.3)));}
 return s;}
// 最高速の見積もり m/s（力と空気抵抗のつり合いと、いちばん高いギアの限界の小さいほう）
export function topSpeed(spec){const c=normalizeSpec(spec),v=c.redline*.985/9.5493/(c.gears[c.gears.length-1]*c.final)*c.R,P=c.power*1000*.92;let u=40;for(let i=0;i<30;i++)u=Math.cbrt(P/(.6*c.cda+c.mass*9.81*.013/(u*u)));return Math.min(u,v);}
/** 画面の棒用 0..100 */
export function power(spec){const c=normalizeSpec(spec),p=(x,a,b)=>Math.round(clamp((x-a)/(b-a),0,1)*100);
 return {speed:p(topSpeed(spec)*3.6,190,380),accel:p(c.power/c.mass*1000*Math.pow(c.grip,.5)*(c.drive==='AWD'?1.06:c.drive==='FR'?1:1.03),90,660),
  corner:p(c.grip*(1+.6*50*50*c.cla/c.mass/9.81*.6)*Math.pow(1300/c.mass,.12),.85,1.60),brake:p(c.brakeG*Math.pow(c.grip,.6)*Math.pow(1300/c.mass,.15),.95,1.75)};}

// ---- 保存
const zero=()=>Object.fromEntries(PARTS.map(p=>[p.id,0]));
export const newCareer=()=>({v:1,money:200000,car:START_CAR,owned:{[START_CAR]:{color:0,tune:zero()}},beaten:{},best:{},lost:{},stats:{win:0,lose:0,dist:0}});
const goodTime=v=>typeof v==='number'&&v>=1&&v<=600;
export function loadCareer(raw){
 const c=newCareer();try{
  if(typeof raw==='string')raw=JSON.parse(raw);if(!raw||typeof raw!=='object'||Array.isArray(raw))return c;
  c.money=int(raw.money,0,ECON.moneyMax,c.money);
  const ow=obj(raw.owned),own={};
  for(const k of CARS){if(!has(ow,k.id))continue;const o=obj(ow[k.id]),tune=zero();for(const p of PARTS)tune[p.id]=lvOf(o.tune,p.id);own[k.id]={color:int(o.color,0,COLORS.length-1,0),tune};}
  if(Object.keys(own).length)c.owned=own;
  c.car=typeof raw.car==='string'&&has(c.owned,raw.car)?raw.car:has(c.owned,START_CAR)?START_CAR:Object.keys(c.owned)[0];
  const b=obj(raw.beaten);for(const r of RIVALS)if(has(b,r.id)){const n=int(b[r.id],0,99999,0);if(n>0)c.beaten[r.id]=n;}
  // best＝勝った時間の最短（秒）、lost＝その相手に続けて負けている回数。どちらも無くてよい（古い保存）
  const t=obj(raw.best),l=obj(raw.lost);for(const r of RIVALS){const v=has(t,r.id)?t[r.id]:0;if(c.beaten[r.id]&&goodTime(v))c.best[r.id]=v;const n=has(l,r.id)?int(l[r.id],0,99,0):0;if(n>0)c.lost[r.id]=n;}
  const st=obj(raw.stats);c.stats={win:int(st.win,0,1e7,0),lose:int(st.lose,0,1e7,0),dist:int(st.dist,0,1e10,0)};
 }catch{return newCareer();}
 return c;}
export const mySpec=c=>tuneSpec(carOf(c.car).spec,c.owned[c.car]?.tune);

// ---- 買う・選ぶ。reason：'money'（足りない）'max'（上限）'owned'（もう持っている）'none'（持っていない）'unknown'（無い id）
export function buyPart(c,id){const p=PARTS.find(x=>x.id===id),o=c.owned[c.car];if(!p)return{ok:false,reason:'unknown'};if(!o)return{ok:false,reason:'none'};
 const lv=lvOf(o.tune,id);if(lv>=p.max)return{ok:false,reason:'max'};const y=p.price(lv+1);if(c.money<y)return{ok:false,reason:'money',lack:y-c.money};
 c.money-=y;o.tune[id]=lv+1;return{ok:true,level:lv+1,paid:y};}
export function buyCar(c,id,color=0){if(!CARS.some(x=>x.id===id)||!has(CAR_PRICE,id))return{ok:false,reason:'unknown'};if(has(c.owned,id))return{ok:false,reason:'owned'};
 const y=CAR_PRICE[id];if(c.money<y)return{ok:false,reason:'money',lack:y-c.money};c.money-=y;c.owned[id]={color:int(color,0,COLORS.length-1,0),tune:zero()};c.car=id;return{ok:true,paid:y};}
export function selectCar(c,id){if(!CARS.some(x=>x.id===id))return{ok:false,reason:'unknown'};if(!has(c.owned,id))return{ok:false,reason:'none'};c.car=id;return{ok:true};}

// ---- 相手の一覧。2 人組は 1 行（partner に相棒）
//  段は都市ごとに別々に進む。city を書かなければ大阪
const cleared=(c,rank,city)=>teamsOf(city).filter(t=>t[0].rank===rank&&c.beaten[t[0].id]>0).length;
export const rankOpen=(c,rank,city='osaka')=>{for(let r=2;r<=rank;r++)if(cleared(c,r-1,city)<ECON.needWins[r])return false;return true;};
/** 大阪の主を倒した人には、東京の走り屋が本気を出す（はじめから速い車で行っても手ごたえがあるように） */
export const isHard=(c,r)=>r.city==='tokyo'&&c.beaten?.nushi>0;
export const nextRivals=(c,city='osaka')=>teamsOf(city).map(([r,p])=>{const locked=!rankOpen(c,r.rank,city),beaten=c.beaten[r.id]||0;return{rival:r,partner:p||null,locked,beaten,isNew:!locked&&!beaten,best:c.best?.[r.id]||0,hard:isHard(c,r)};});
/** 勝負の精算。career を書き換える。foeLeft＝残った相手の気力の合計（負けのとき）。戻り値の record＝自己最短なら {time,old}（はじめてなら old:0） */
export function settle(c,{win=false,rivals=[],lead=0,time=0,dist=0,foeLeft}={}){
 const rs=[...new Set(rivals)].map(rivalOf).filter(Boolean),open=()=>TEAMS.filter(t=>rankOpen(c,t[0].rank,t[0].city)).flat().map(r=>r.id),was=open();
 const round=v=>Math.max(0,Math.round(v/1000)*1000);let prize=0,first=false,record=null;
 const full=rs.reduce((s,r)=>s+r.spirit,0),cut=Number.isFinite(foeLeft)&&full?clamp(1-foeLeft/full,0,1):0;
 for(const r of rs){const n=c.beaten[r.id]||0;if(win){prize+=r.prize*ECON.again[Math.min(n,ECON.again.length-1)];if(!n)first=true;c.beaten[r.id]=n+1;delete c.lost[r.id];}else{prize+=r.prize*(ECON.loseRate+ECON.loseClose*cut);c.lost[r.id]=Math.min(99,(c.lost[r.id]||0)+1);}}
 if(win&&rs.length){const id=rs[0].id,v=Math.round(time*100)/100,old=c.best[id]||0;if(goodTime(v)&&(!old||v<old)){c.best[id]=v;record={time:v,old};}}
 prize=round(prize);const L=Number.isFinite(lead)?lead:0,t=Number.isFinite(time)&&time>0?time:1e9;
 const bonus=win?round(prize*(ECON.leadBonus*clamp(L/ECON.leadFull,0,1)+ECON.timeBonus*clamp(1-t/ECON.timeFull,0,1)*2)):0,total=prize+bonus;
 c.money=Math.round(clamp(c.money+total,0,ECON.moneyMax));c.stats[win?'win':'lose']++;if(Number.isFinite(dist)&&dist>0)c.stats.dist=Math.round(c.stats.dist+dist);
 return{prize,bonus,total,first,record,best:rs[0]?c.best[rs[0].id]||0:0,unlocked:open().filter(id=>!was.includes(id))};}
