// node part.js <in> <mask> <out> [target=200] [seed=58] : 背景のぽつんを決まった種の順に一部だけ 2 マスの組にして、ぽつんが target 以下で止める
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const [inF,mkF,outF,T='200',SEED='58']=process.argv.slice(2);const g=rd(inF).map(r=>r.split(''));const mk=rd(mkF);const H=g.length,W=g[0].length;
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]];
const isoAt=(x,y)=>{const c=g[y][x];if(c==='.')return false;return !D.some(([dx,dy])=>ok(x+dx,y+dy)&&g[y+dy][x+dx]===c);};
const isoN=()=>{let n=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(isoAt(x,y))n++;return n;};
let a=+SEED>>>0;const rnd=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
const list=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(elig(x,y)&&isoAt(x,y))list.push([x,y]);
for(let i=list.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
let n=isoN();const start=n;let changed=0;
for(const[x,y]of list){if(n<=+T)break;if(!isoAt(x,y))continue;const c=g[y][x];
 for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!elig(X,Y))continue;const old=g[Y][X];g[Y][X]=c;const m=isoN();
  if(m<n){n=m;changed++;break;}g[Y][X]=old;}}
fs.writeFileSync(outF,g.map(r=>r.join('')).join('\n')+'\n');console.log(JSON.stringify({start,after:n,changed,candidates:list.length}));
