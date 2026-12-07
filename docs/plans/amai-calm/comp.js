const {rd}=require('./iso.js');
for(const f of process.argv.slice(2)){const g=rd(f),H=g.length,W=g[0].length,seen=new Set();const sz=[];
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const k=y*W+x;if(seen.has(k)||g[y][x]==='.')continue;let st=[[x,y]],n=0;seen.add(k);
while(st.length){const[a,b]=st.pop();n++;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=a+dx,Y=b+dy;if(X<0||Y<0||X>=W||Y>=H)continue;const kk=Y*W+X;if(!seen.has(kk)&&g[Y][X]===g[y][x]){seen.add(kk);st.push([X,Y]);}}}sz.push(n);}
console.log(f.split('/').pop(),'regions',sz.length,'<=3:',sz.filter(n=>n<=3).length,'iso',sz.filter(n=>n==1).length);}
