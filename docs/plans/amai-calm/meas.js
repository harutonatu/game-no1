// 使い方: node meas.js <dir> <id>=<map.txt>… … games/amai を <dir> に写し、絵を差しかえて all.js と同じ遊ばせ方で測る
const path=require('path'),fs=require('fs');let [dir,...pairs]=process.argv.slice(2);dir=path.resolve(dir);
fs.rmSync(dir,{recursive:true,force:true});fs.cpSync(path.join(__dirname,'..','..','..','games','amai'),dir,{recursive:true});
const rep={};for(const p of pairs){const[id,f]=p.split('=');rep[id]=fs.readFileSync(f,'utf8').split('\n').filter(s=>s.trim());}
for(const x of 'abcdefgh'){const f=path.join(dir,`pictures-${x}.js`);let s=fs.readFileSync(f,'utf8');
 for(const id in rep){const i=s.indexOf(`id: "${id}"`);if(i<0)continue;const a=s.indexOf('map: [',i)+6;const b=s.indexOf(']',a);
  s=s.slice(0,a)+'\n'+rep[id].map(r=>`      "${r}",`).join('\n')+'\n    '+s.slice(b);}
 fs.writeFileSync(f,s);require(f);}
const L=require(path.join(dir,'logic.js'));
function rngOf(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
function play(c,seed,pGood){const rnd=rngOf(seed);let s=c.state,wait=2+Math.floor(rnd()*6);
for(let g=0;g<40000;g++){if(s.won)return 1;if(L.isStuck(s))return 0;
if(wait<=0||L.isStable(s)){const can=[0,1,2,3].filter(k=>L.canPress(s,k)===null);
if(can.length){const good=can.filter(k=>L.edgeCells(s,s.cols[k][0].color).length>0);const pool=good.length&&rnd()<pGood?good:can;s=L.press(s,pool[Math.floor(rnd()*pool.length)]).state;}
wait=2+Math.floor(rnd()*6);}const r=L.step(s);if(r.moved)s=r.state;wait--;}return 0;}
for(const lv of [102,126,188,176,58,117]){const pk=L.pickPicture(lv,null);if(!rep[pk.id])continue;
 for(const ch of [false,true]){const c=L.createLevel(lv,pk,ch?{challenge:true}:undefined);let w=0,l=0;
 for(let k=0;k<40;k++){w+=play(c,lv*7919+k*31+1,0.3);l+=play(c,lv*131+k,0.8);}
 const bs=c.state.cols.flat();console.log(JSON.stringify({lv,id:pk.id,mode:ch?'chal':'norm',boxes:bs.length,small:bs.filter(b=>b.count<=16).length,fb:c.info.fallback,rand7:w,loose:l}));}}
