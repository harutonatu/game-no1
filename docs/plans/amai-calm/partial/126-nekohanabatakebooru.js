// 使い方: node partial.js <map> <mask> <out> <上限> <seed>
// 背景（mask '.'/'b'）のぽつんだけを、決まった種で混ぜた順に 1 つずつ直し、ぽつんが上限以下になったら止める。
//  くろ K の点 → まわりで一番多い色にうめる／ほかの色 → となりの背景のマス 1 つを同じ色にして 2 マスの組（calm.js と同じ条件。だめならうめる）
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [mapF,maskF,outF,lim,seed]=process.argv.slice(2);const LIMIT=+lim;
const g=rd(mapF).map(r=>r.split(''));const mk=rd(maskF);const H=g.length,W=g[0].length;
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]];
const same=(x,y)=>{let n=0;for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]===g[y][x])n++;}return n;};
const isoAll=()=>{const a=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]!=='.'&&same(x,y)===0)a.push([x,y]);return a;};
let a=+seed>>>0;const rnd=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
function absorb(x,y){const cnt={};for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]!=='.')cnt[g[Y][X]]=(cnt[g[Y][X]]||0)+1;}
 const b=Object.entries(cnt).sort((p,q)=>q[1]-p[1])[0];if(b){g[y][x]=b[0];return 'absorb';}return null;}
function fix(x,y){const c=g[y][x];if(c==='K')return absorb(x,y);
 for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!elig(X,Y)||g[Y][X]===c)continue;const old=g[Y][X];
  let bad=false;for(const[ex,ey]of D){const A=X+ex,B=Y+ey;if(!ok(A,B)||g[B][A]!==old)continue;g[Y][X]=c;const s=same(A,B);g[Y][X]=old;if(s===0)bad=true;}
  if(!bad){g[Y][X]=c;return 'pair';}}
 return absorb(x,y);}
const before=isoAll().length;const st={pair:0,absorb:0};
const cand=isoAll().filter(([x,y])=>elig(x,y));for(let i=cand.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[cand[i],cand[j]]=[cand[j],cand[i]];}
let n=before;for(const[x,y]of cand){if(n<=LIMIT)break;if(same(x,y)>0)continue;const r=fix(x,y);if(r){st[r]++;n=isoAll().length;}}
fs.writeFileSync(outF,g.map(r=>r.join('')).join('\n')+'\n');console.log(JSON.stringify({before,after:n,...st}));
