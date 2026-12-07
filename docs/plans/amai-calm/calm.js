// 使い方: node calm.js <map.txt> <mask.txt> <out.txt> [上限]
// ぽつんとしたマス（上下左右に同じ色が無い）を、背景のマス（mask が '.' か 'b'）だけで減らす。主役 M・場所の物 o・かげ s は変えない。
//  1) となりの背景のマス q を同じ色にして 2 マスの組にする（q の元の色の仲間をぽつんにしない q だけ。右→左→下→上）
//  2) 組にできないときは、そのマスをまわりで一番多い色にする
//  ぽつんの数が上限以下になったら止める（上から順ではなく、ぽつんが密な行から先に直す）
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [mapF,maskF,outF,lim]=process.argv.slice(2);const LIMIT=lim?+lim:0;
const g=rd(mapF).map(r=>r.split(''));const mk=rd(maskF);const H=g.length,W=g[0].length;
if(mk.length!==H||mk[0].length!==W)throw new Error('mask size');
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]];
const same=(x,y)=>{let n=0;for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]===g[y][x])n++;}return n;};
const isoAll=()=>{const a=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]!=='.'&&same(x,y)===0)a.push([x,y]);return a;};
const before=isoAll().length;
function fix(x,y){const c=g[y][x];
 for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!elig(X,Y)||g[Y][X]===c)continue;const old=g[Y][X];
  let bad=false;for(const[ex,ey]of D){const A=X+ex,B=Y+ey;if(!ok(A,B)||g[B][A]!==old)continue;g[Y][X]=c;const s=same(A,B);g[Y][X]=old;if(s===0)bad=true;}
  if(!bad){g[Y][X]=c;return 'pair';}}
 const cnt={};for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(ok(X,Y)&&g[Y][X]!=='.')cnt[g[Y][X]]=(cnt[g[Y][X]]||0)+1;}
 const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];if(best){g[y][x]=best[0];return 'absorb';}return null;}
let st={pair:0,absorb:0};
for(let pass=0;pass<20;pass++){let a=isoAll();if(LIMIT&&a.length<=LIMIT)break;
 // 行ごとのぽつんの数が多い行から
 const rowN={};for(const[x,y]of a)rowN[y]=(rowN[y]||0)+1;
 const cand=a.filter(([x,y])=>elig(x,y)).sort((p,q)=>rowN[q[1]]-rowN[p[1]]||p[1]-q[1]||p[0]-q[0]);
 if(!cand.length)break;let n=a.length,changed=0;
 for(const[x,y]of cand){if(LIMIT&&n<=LIMIT)break;if(same(x,y)>0)continue;const r=fix(x,y);if(r){st[r]++;changed++;n=isoAll().length;}}
 if(!changed)break;}
const after=isoAll().length;
// 色ごとの数（3 個以上）と色の数
const cnt={};for(const r of g)for(const c of r)if(c!=='.')cnt[c]=(cnt[c]||0)+1;
let diff=0;const src=rd(mapF);for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(src[y][x]!==g[y][x])diff++;
fs.writeFileSync(outF,g.map(r=>r.join('')).join('\n')+'\n');
console.log(JSON.stringify({before,after,changed:diff,pair:st.pair,absorb:st.absorb,colors:Object.keys(cnt).length,minColor:Math.min(...Object.values(cnt))}));
