// node part.js <map> <mask> <out> <limit> <seed> : 背景のぽつんを、決まった種の並びで散らして 1 つずつ直し、ぽつんが limit 以下で止める
// 黒い点（K のぽつん）→ まわりの K 以外で一番多い色にうめる／ほか → となりの背景 1 マスを同じ色にして 2 マスの組（組にできなければ、うめる）
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
const[mf,kf,of,lim,sd]=process.argv.slice(2);const g=rd(mf).map(r=>r.split(''));const mk=rd(kf);const H=g.length,W=g[0].length;const LIMIT=+lim;
const ok=(x,y)=>x>=0&&y>=0&&x<W&&y<H;const elig=(x,y)=>ok(x,y)&&(mk[y][x]==='.'||mk[y][x]==='b')&&g[y][x]!=='.';
const D=[[1,0],[-1,0],[0,1],[0,-1]];const same=(x,y)=>D.filter(([dx,dy])=>ok(x+dx,y+dy)&&g[y+dy][x+dx]===g[y][x]).length;
const isoN=()=>{let n=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]!=='.'&&!same(x,y))n++;return n;};
let a=sd>>>0;const rnd=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
const cand=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(elig(x,y)&&!same(x,y))cand.push([x,y]);
for(let i=cand.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[cand[i],cand[j]]=[cand[j],cand[i]];}
const most=(x,y,noK)=>{const c={};for(const[dx,dy]of D){const v=g[y+dy]?.[x+dx];if(v&&v!=='.'&&!(noK&&v==='K'))c[v]=(c[v]||0)+1;}return Object.entries(c).sort((p,q)=>q[1]-p[1])[0]?.[0];};
const st={fillK:0,pair:0,fill:0};let n=isoN();
for(const[x,y]of cand){if(n<=LIMIT)break;if(same(x,y))continue;const c=g[y][x];let done=false;
 if(c==='K'){const b=most(x,y,true);if(b){g[y][x]=b;st.fillK++;done=true;}}
 if(!done)for(const[dx,dy]of D){const X=x+dx,Y=y+dy;if(!elig(X,Y)||g[Y][X]===c||g[Y][X]==='K')continue;const old=g[Y][X];g[Y][X]=c;
  const bad=D.some(([ex,ey])=>{const A=X+ex,B=Y+ey;return ok(A,B)&&g[B][A]===old&&!same(A,B)&&!(A===x&&B===y);})||isoN()>=n;
  if(bad){g[Y][X]=old;continue;}st.pair++;done=true;break;}
 if(!done){const b=most(x,y,true);if(b){const old=g[y][x];g[y][x]=b;if(isoN()>=n)g[y][x]=old;else{st.fill++;done=true;}}}
 n=isoN();}
fs.writeFileSync(of,g.map(r=>r.join('')).join('\n')+'\n');
const o=rd(mf);let ch=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(o[y][x]!==g[y][x])ch++;console.log(JSON.stringify({...st,iso:n,changed:ch}));
