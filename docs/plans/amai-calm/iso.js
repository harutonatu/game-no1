// node iso.js <map.txt> [mask.txt] … ぽつんとしたマスの数（全体・マスクの中 M）
const fs=require('fs');const rd=f=>fs.readFileSync(f,'utf8').split('\n').map(s=>s.trimEnd()).filter(s=>s.length);
function iso(rows){const H=rows.length,W=rows[0].length,out=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=rows[y][x];if(c==='.')continue;let s=0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const r=rows[y+dy];if(r&&r[x+dx]===c)s++;}if(!s)out.push([x,y]);}return out;}
module.exports={iso,rd};
if(require.main===module){const m=rd(process.argv[2]);const k=process.argv[3]?rd(process.argv[3]):null;const a=iso(m);console.log(m[0].length+'x'+m.length,'iso',a.length,k?'inMask '+a.filter(([x,y])=>k[y][x]!=='.').length:'');}
