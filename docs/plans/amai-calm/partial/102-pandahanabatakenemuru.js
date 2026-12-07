// node partial.js <map> <mask> <out> [上限=200] [seed=102]
// calm2 と同じ直し（K の点をうめる・花を 2x2 に・のこりを 2 マスの組）を、ぽつんを含む小さなかたまり 1 つずつに、
// 8x8 の区画ごとに種つきで混ぜた順を区画を順に回して（片寄らない）かけ、ぽつんが上限以下になったら止める。
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [mapF,maskF,outF,lim,sd]=process.argv.slice(2);const LIMIT=lim?+lim:200;let seed=sd?+sd:102;
const g=rd(mapF).map(r=>r.split(''));const mk=rd(maskF);const H=g.length,W=g[0].length;const src=rd(mapF);
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]];
const same=(x,y)=>{let n=0;for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]===g[y][x])n++;}return n;};
const isoN=()=>{let n=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]!=='.'&&same(x,y)===0)n++;return n;};
function rnd(){seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;}
function compAt(x,y){const c=g[y][x],cells=[],seen=new Set([y*W+x]),st=[[x,y]];while(st.length){const[a,b]=st.pop();cells.push([a,b]);for(const[dx,dy]of D){const X=a+dx,Y=b+dy;if(ok(X,Y)&&!seen.has(Y*W+X)&&g[Y][X]===c){seen.add(Y*W+X);st.push([X,Y]);}}}return{c,cells};}
function around(cells,except){const cnt={};const set=new Set(cells.map(([x,y])=>y*W+x));
 for(const[x,y]of cells)for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!ok(X,Y)||set.has(Y*W+X)||g[Y][X]==='.'||g[Y][X]===except)continue;cnt[g[Y][X]]=(cnt[g[Y][X]]||0)+1;}
 return Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0]?.[0];}
const taken=new Set();
function pairFix(x,y){const c=g[y][x];
 for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!elig(X,Y)||g[Y][X]===c)continue;const old=g[Y][X];
  let bad=false;for(const[ex,ey]of D){const A=X+ex,B=Y+ey;if(!ok(A,B)||g[B][A]!==old)continue;g[Y][X]=c;const s=same(A,B);g[Y][X]=old;if(s===0)bad=true;}
  if(!bad){g[Y][X]=c;return 'pair';}}
 const cnt={};for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]!=='.')cnt[g[Y][X]]=(cnt[g[Y][X]]||0)+1;}
 const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];if(best){g[y][x]=best[0];return 'absorb';}return null;}
function fixUnit(x,y){ // calm2 の 1 つ分
 const comp=compAt(x,y);
 if(comp.cells.length<=3&&comp.cells.every(([a,b])=>elig(a,b))){const base=around(comp.cells,comp.c);
  if(base&&!'SWB'.includes(base)){
   if(comp.c!=='K'){const[x0,y0]=comp.cells.reduce((p,q)=>q[1]<p[1]||(q[1]===p[1]&&q[0]<p[0])?q:p);
    const blk=[[x0,y0],[x0+1,y0],[x0,y0+1],[x0+1,y0+1]];const ring=[];for(const[a,b]of blk)for(const[dx,dy]of D)ring.push([a+dx,b+dy]);
    const inC=(a,b)=>comp.cells.some(([p,q])=>p===a&&q===b);const inB=(a,b)=>blk.some(([p,q])=>p===a&&q===b);
    const fits=blk.every(([a,b])=>elig(a,b)&&!taken.has(b*W+a)&&(g[b][a]===comp.c||g[b][a]===base||inC(a,b)))
     &&ring.every(([a,b])=>!ok(a,b)||inB(a,b)||g[b][a]!==comp.c||inC(a,b))&&ring.every(([a,b])=>!ok(a,b)||!taken.has(b*W+a));
    if(fits){for(const[a,b]of comp.cells)g[b][a]=base;for(const[a,b]of blk){g[b][a]=comp.c;taken.add(b*W+a);}return 'grow';}}
   for(const[a,b]of comp.cells)g[b][a]=base;return 'fill';}}
 return elig(x,y)?pairFix(x,y):null;}
// 候補：背景のぽつん。8x8 区画ごとに種つきで混ぜ、区画を順に回して 1 つずつ取る
const T=8,tiles={};for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(g[y][x]==='.'||!elig(x,y)||same(x,y))continue;const k=Math.floor(y/T)*100+Math.floor(x/T);(tiles[k]=tiles[k]||[]).push([x,y]);}
const keys=Object.keys(tiles).map(Number).sort((a,b)=>a-b);for(const k of keys){const a=tiles[k];for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}}
for(let i=keys.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[keys[i],keys[j]]=[keys[j],keys[i]];}
const order=[];for(let r=0;;r++){let any=false;for(const k of keys)if(tiles[k][r]){order.push(tiles[k][r]);any=true;}if(!any)break;}
const st={grow:0,fill:0,pair:0,absorb:0,skip:0};let n=isoN();const before=n;
for(const[x,y]of order){if(n<=LIMIT)break;if(same(x,y)>0)continue;const snap=g.map(r=>r.slice());const tk=new Set(taken);const r=fixUnit(x,y);
 const m=isoN();if(!r||m>=n){for(let yy=0;yy<H;yy++)g[yy]=snap[yy];taken.clear();for(const v of tk)taken.add(v);st.skip++;continue;}st[r]++;n=m;}
let diff=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(src[y][x]!==g[y][x])diff++;
const cnt={};for(const r of g)for(const c of r)if(c!=='.')cnt[c]=(cnt[c]||0)+1;
fs.writeFileSync(outF,g.map(r=>r.join('')).join('\n')+'\n');
console.log(JSON.stringify({before,after:n,changed:diff,...st,colors:Object.keys(cnt).length,cnt}));
