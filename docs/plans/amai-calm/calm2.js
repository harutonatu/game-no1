// 使い方: node calm2.js <map.txt> <mask.txt> <out.txt>
// 背景（mask '.'/'b'）の 3 マス以下の小さなかたまりを直す：
//  くろ K の点・すじ → まわりで一番多い色にうめる／花の色（K 以外）→ 2×2 の花にそろえる（そろえられない・となりの花とくっつくときは うめる）
//  最後に calm.js と同じ「組にする」で のこりの ぽつんを減らす
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [mapF,maskF,outF]=process.argv.slice(2);const g=rd(mapF).map(r=>r.split(''));const mk=rd(maskF);const H=g.length,W=g[0].length;
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]];
function comps(){const id=Array.from({length:H},()=>Array(W).fill(-1));const cs=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(id[y][x]>=0||g[y][x]==='.')continue;const c=g[y][x],cells=[],st=[[x,y]];id[y][x]=cs.length;
  while(st.length){const[a,b]=st.pop();cells.push([a,b]);for(const[dx,dy]of D){const X=a+dx,Y=b+dy;if(ok(X,Y)&&id[Y][X]<0&&g[Y][X]===c){id[Y][X]=cs.length;st.push([X,Y]);}}}
  cs.push({c,cells});}return{cs,id};}
function around(cells,except){const cnt={};const set=new Set(cells.map(([x,y])=>y*W+x));
 for(const[x,y]of cells)for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!ok(X,Y)||set.has(Y*W+X)||g[Y][X]==='.'||g[Y][X]===except)continue;cnt[g[Y][X]]=(cnt[g[Y][X]]||0)+1;}
 return Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0]?.[0];}
const before=g.map(r=>r.join(''));
let {cs}=comps();const taken=new Set();let grown=0,filled=0;
// 地の色（背景で一番多い色）
for(const comp of cs){if(comp.cells.length>3||!comp.cells.every(([x,y])=>elig(x,y)))continue;
 const base=around(comp.cells,comp.c);if(!base||'SWB'.includes(base))continue;   // 空と雲（S・W・B が地）は組にするだけ
 if(comp.c!=='K'){const[x0,y0]=comp.cells.reduce((p,q)=>q[1]<p[1]||(q[1]===p[1]&&q[0]<p[0])?q:p);
  const blk=[[x0,y0],[x0+1,y0],[x0,y0+1],[x0+1,y0+1]];
  const ring=[];for(const[x,y]of blk)for(const[dx,dy]of D)ring.push([x+dx,y+dy]);
  const fits=blk.every(([x,y])=>elig(x,y)&&!taken.has(y*W+x)&&(g[y][x]===comp.c||g[y][x]===base||comp.cells.some(([a,b])=>a===x&&b===y)))
   &&ring.every(([x,y])=>!ok(x,y)||blk.some(([a,b])=>a===x&&b===y)||g[y][x]!==comp.c||comp.cells.some(([a,b])=>a===x&&b===y))
   &&ring.every(([x,y])=>!ok(x,y)||!taken.has(y*W+x));
  if(fits){for(const[x,y]of comp.cells)g[y][x]=base;for(const[x,y]of blk){g[y][x]=comp.c;taken.add(y*W+x);}grown++;continue;}}
 for(const[x,y]of comp.cells)g[y][x]=base;filled++;}
fs.writeFileSync(outF+'.tmp',g.map(r=>r.join('')).join('\n')+'\n');
require('child_process').execFileSync('node',[__dirname+'/calm.js',outF+'.tmp',maskF,outF],{stdio:'inherit'});
fs.unlinkSync(outF+'.tmp');
const after=rd(outF);let diff=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(after[y][x]!==before[y][x])diff++;
console.log(JSON.stringify({grown,filled,changedTotal:diff}));
