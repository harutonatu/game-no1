// node protect.js <map> <mask> <outMask> <minLen> : くきのある花（背景の K のくき＋上の花びら）を 'p' にして守る
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [mf,kf,of,ml]=process.argv.slice(2);const g=rd(mf),mk=rd(kf).map(r=>r.split(''));const H=g.length,W=g[0].length;const minLen=+ml;
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const bg=(x,y)=>ok(x,y)&&(mk[y][x]==='b'||mk[y][x]==='.');
const seen=new Set();let n=0,cells=0;
for(let y=27;y<H;y++)for(let x=0;x<W;x++){if(seen.has(y*W+x)||g[y][x]!=='K'||!bg(x,y))continue;
 const comp=[],st=[[x,y]];seen.add(y*W+x);
 while(st.length){const[a,b]=st.pop();comp.push([a,b]);for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=a+dx,Y=b+dy;if(bg(X,Y)&&!seen.has(Y*W+X)&&g[Y][X]==='K'){seen.add(Y*W+X);st.push([X,Y]);}}}
 const ys=comp.map(c=>c[1]);const top=Math.min(...ys),ext=Math.max(...ys)-top+1;if(ext<minLen||comp.length>12)continue;
 const tx=comp.find(c=>c[1]===top)[0];
 // 花びら：くきの上 1〜3 行、左右 2 マスの窓で、くきの真上から G 以外をたどる
 const head=[],hs=new Set(),q=[];if(ok(tx,top-1)&&g[top-1][tx]!=='G'&&g[top-1][tx]!=='K'&&bg(tx,top-1)){q.push([tx,top-1]);hs.add((top-1)*W+tx);}
 while(q.length){const[a,b]=q.pop();head.push([a,b]);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=a+dx,Y=b+dy;if(!bg(X,Y)||hs.has(Y*W+X))continue;if(Y<top-3||Y>top-1||Math.abs(X-tx)>2)continue;if(g[Y][X]==='G'||g[Y][X]==='K')continue;hs.add(Y*W+X);q.push([X,Y]);}}
 if(!head.length)continue;n++;for(const[a,b]of [...comp,...head]){mk[b][a]='p';cells++;}}
fs.writeFileSync(of,mk.map(r=>r.join('')).join('\n')+'\n');console.log(JSON.stringify({flowers:n,cells}));
