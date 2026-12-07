// 使い方: node part.js <map> <mask> <out> [上限=200] [seed=176]
// 背景（mask '.'/'b'）のぽつんの一部だけを、決まった種の並び（絵全体に散らばる）で直す。上限以下になったら止める。
// くろ K の点 → まわりで一番多い色にうめる／ほかの色 → となりの背景 1 マスを同じ色にして 2 マスの組（できなければうめる）
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [mapF,maskF,outF,lim,sd]=process.argv.slice(2);const LIMIT=lim?+lim:200;let seed=sd?+sd:176;
const g=rd(mapF).map(r=>r.split(''));const mk=rd(maskF);const H=g.length,W=g[0].length;
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]];
const same=(x,y)=>{let n=0;for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]===g[y][x])n++;}return n;};
const isoAll=()=>{const a=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]!=='.'&&same(x,y)===0)a.push([x,y]);return a;};
function rng(){seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;}
function absorb(x,y){const cnt={};for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]!=='.'&&g[Y][X]!==g[y][x])cnt[g[Y][X]]=(cnt[g[Y][X]]||0)+1;}
 const b=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];if(b){g[y][x]=b[0];return true;}return false;}
function pair(x,y){const c=g[y][x];for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!elig(X,Y)||g[Y][X]===c)continue;const old=g[Y][X];let bad=false;
  for(const[ex,ey]of D){const A=X+ex,B=Y+ey;if(!ok(A,B)||g[B][A]!==old)continue;g[Y][X]=c;const s=same(A,B);g[Y][X]=old;if(s===0)bad=true;}
  if(!bad){g[Y][X]=c;return true;}}return false;}
const before=isoAll().length;
// 直す候補を種で並べかえる（片寄らない）
const cand=isoAll().filter(([x,y])=>elig(x,y));for(let i=cand.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[cand[i],cand[j]]=[cand[j],cand[i]];}
let n=before,fixed=0;
for(const[x,y]of cand){if(n<=LIMIT)break;if(same(x,y)>0)continue;const prev=g.map(r=>r.slice());
 const okk=g[y][x]==='K'?absorb(x,y):(pair(x,y)||absorb(x,y));if(!okk)continue;
 const m=isoAll().length;if(m>=n){for(let k=0;k<H;k++)g[k]=prev[k];continue;}n=m;fixed++;}
fs.writeFileSync(outF,g.map(r=>r.join('')).join('\n')+'\n');console.log(JSON.stringify({before,after:n,fixed}));
