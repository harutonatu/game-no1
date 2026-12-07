// node partial.js <map> <mask> <out> [上限=200] [seed=117]
// calm2 と同じ直しを、決まった種で混ぜた順に「背景のぽつん」1 つずつにかけ、ぽつんが上限以下になったら止める。
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [mapF,maskF,outF,lim,sd]=process.argv.slice(2);const LIMIT=lim?+lim:200,SEED=sd?+sd:117;
const g=rd(mapF).map(r=>r.split(''));const mk=rd(maskF);const H=g.length,W=g[0].length;
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]],DV=[[0,1],[0,-1],[1,0],[-1,0]];
const same=(x,y)=>{let n=0;for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]===g[y][x])n++;}return n;};
const isoAll=()=>{const a=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]!=='.'&&same(x,y)===0)a.push([x,y]);return a;};
function around(x,y){const cnt={};for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!ok(X,Y)||g[Y][X]==='.'||g[Y][X]===g[y][x])continue;cnt[g[Y][X]]=(cnt[g[Y][X]]||0)+1;}
 return Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0]?.[0];}
const taken=new Set();
function fix(x,y){const c=g[y][x];const base=around(x,y);const log=[];const set=(X,Y,v)=>{log.push([X,Y,g[Y][X]]);g[Y][X]=v;};
 if(base&&!'SWB'.includes(base)){ // calm2 の 1：黒は うめる、花は 2×2
  if(c!=='K'){const blk=[[x,y],[x+1,y],[x,y+1],[x+1,y+1]];const ring=[];for(const[a,b]of blk)for(const[dx,dy]of D)ring.push([a+dx,b+dy]);
   const inb=(a,b)=>blk.some(([p,q])=>p===a&&q===b);
   const fits=blk.every(([a,b])=>elig(a,b)&&!taken.has(b*W+a)&&(g[b][a]===c||g[b][a]===base))
    &&ring.every(([a,b])=>!ok(a,b)||inb(a,b)||g[b][a]!==c)&&ring.every(([a,b])=>!ok(a,b)||!taken.has(b*W+a));
   if(fits){for(const[a,b]of blk){set(a,b,c);taken.add(b*W+a);}return log;}}
  set(x,y,base);return log;}
 // calm の 2：となり 1 つと組（星は縦を先）
 const order=(y<26)?DV:D;
 for(const[dx,dy]of order){const X=x+dx,Y=y+dy;if(!elig(X,Y)||g[Y][X]===c||taken.has(Y*W+X))continue;const old=g[Y][X];let bad=false;
  for(const[ex,ey]of D){const A=X+ex,B=Y+ey;if(!ok(A,B)||g[B][A]!==old)continue;g[Y][X]=c;const s=same(A,B);g[Y][X]=old;if(s===0)bad=true;}
  if(!bad){set(X,Y,c);taken.add(Y*W+X);taken.add(y*W+x);return log;}}
 if(base){set(x,y,base);return log;}return log;}
function rng(s){let a=s>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
const r=rng(SEED);const cand=isoAll().filter(([x,y])=>elig(x,y));
for(let i=cand.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[cand[i],cand[j]]=[cand[j],cand[i]];}
let n=isoAll().length;const before=n;let applied=0;
for(const[x,y]of cand){if(n<=LIMIT)break;if(same(x,y)>0)continue;const log=fix(x,y);const n2=isoAll().length;
 if(n2<n){n=n2;applied++;}else{for(const[a,b,v]of log.reverse())g[b][a]=v;}}
const src=rd(mapF);let diff=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(src[y][x]!==g[y][x])diff++;
fs.writeFileSync(outF,g.map(r=>r.join('')).join('\n')+'\n');
const cnt={};for(const row of g)for(const c of row)if(c!=='.')cnt[c]=(cnt[c]||0)+1;
console.log(JSON.stringify({before,after:n,applied,changed:diff,colors:Object.keys(cnt).length,minColor:Math.min(...Object.values(cnt))}));
