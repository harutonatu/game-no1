// 看板の絵（すべて架空の店・会社）と、案内標識・矢印板・電光板・スタートの灯り
import * as THREE from './three.js';
import {canvas,wmat} from './world-lib.js';
import {Geo} from './city-lib.js';
const JP='"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Noto Sans JP","Yu Gothic",sans-serif';
const fit=(g,t,w,h,wt=800)=>{let s=h;g.font=`${wt} ${s}px ${JP}`;const m=g.measureText(t).width;if(m>w){s*=w/m;g.font=`${wt} ${s}px ${JP}`;}return s;};
function drawAds(S,{WIDE,TALL,TC}){const[c,g]=canvas(1024*S,1024*S);g.scale(S,S);g.textAlign='center';g.textBaseline='middle';g.lineCap='round';
 WIDE.forEach(([a,b,bg,fg,ac,d],i)=>{const x=i%4*256,y=(i>>2)*128;g.save();g.beginPath();g.rect(x,y,256,128);g.clip();g.translate(x,y);g.fillStyle=bg;g.fillRect(0,0,256,128);g.strokeStyle=g.fillStyle=ac;g.lineWidth=5;
  if(d==='arc'){for(let k=0;k<4;k++){g.beginPath();g.arc(128,150,60+k*16,3.3,6.1);g.stroke();}}else if(d==='bowl'){g.beginPath();g.arc(42,58,24,0,3.14);g.fill();for(let k=0;k<3;k++){g.beginPath();g.moveTo(32+k*10,48);g.quadraticCurveTo(38+k*10,36,32+k*10,24);g.stroke();}}else if(d==='wave'){for(let k=0;k<2;k++){g.beginPath();for(let q=0;q<=256;q+=6)g.lineTo(q,112+k*9-Math.sin(q*.06+k)*7);g.stroke();}}else if(d==='cross'){g.fillRect(24,30,12,40);g.fillRect(10,44,40,12);}else if(d==='drop'){g.beginPath();g.arc(36,62,18,0,7);g.fill();g.beginPath();g.moveTo(20,54);g.lineTo(36,22);g.lineTo(52,54);g.fill();}else if(d==='fire'){for(let k=0;k<9;k++){g.beginPath();g.moveTo(k*30,128);g.quadraticCurveTo(k*30+4,104,k*30+16,92-k%3*9);g.quadraticCurveTo(k*30+20,108,k*30+30,128);g.fill();}}else if(d==='ring'){g.lineWidth=3;g.strokeRect(9,9,238,110);}else if(d==='dots'){for(let k=0;k<6;k++){g.beginPath();g.arc(28+k*40,108,11,0,7);g.fill();}}else if(d==='sun'){for(let k=0;k<9;k++){g.beginPath();g.moveTo(224,24);g.lineTo(224+60*Math.cos(k*.7),24+60*Math.sin(k*.7));g.stroke();}g.beginPath();g.arc(224,24,17,0,7);g.fill();}else if(d==='bar'){g.fillRect(0,106,256,22);}else if(d==='glass'){g.beginPath();g.arc(100,108,12,0,7);g.moveTo(152,108);g.arc(140,108,12,0,7);g.stroke();}else if(d==='star'){for(let k=0;k<22;k++)g.fillRect(k*53%250,k*37%122,3,3);}
  const lx=d==='bowl'||d==='cross'||d==='drop'?30:0;g.fillStyle=fg;fit(g,a,220-lx,52,900);g.fillText(a,128+lx/2,52);g.fillStyle=d==='bar'&&bg!=='#e85a10'?'#ffffff':fg;const by=d==='wave'||d==='dots'||d==='fire'?88:94;fit(g,b,210-lx,17,700);if(d==='bar')g.fillText(b,128,117);else g.fillText(b,128+lx/2,by);g.restore();});
 TALL.forEach((t,i)=>{const x=i%16*64,y=512+(i>>4)*256,[bg,fg]=TC[(i*5+(i>>4)*3)%TC.length];g.fillStyle=bg;g.fillRect(x,y,64,256);g.strokeStyle=fg;g.lineWidth=2;g.strokeRect(x+4,y+4,56,248);g.fillStyle=fg;const L=[...t],h=Math.min(48,236/L.length);g.font=`900 ${h*.94}px ${JP}`;L.forEach((ch,k)=>{const yy=y+128+(k-(L.length-1)/2)*h;if(ch==='ー'){g.save();g.translate(x+32,yy);g.rotate(1.571);g.fillText(ch,0,0);g.restore();}else g.fillText(ch,x+32,yy);});});return c;}
export const ADS={tall:r=>16+Math.floor(r*32)%32,wide:r=>Math.floor(((r%1)+1)%1*16),
 uv(t){const e=.0015;if(t<16){const x=t%4/4,y=(t>>2)/8;return[x+e,1-y-.125+e,x+.25-e,1-y-e];}t-=16;const x=t%16/16,y=.5+(t>>4)/4;return[x+e,1-y-.25+e,x+.0625-e,1-y-e];},
 tex(W){if(W.adTex)return W.adTex;const t=new THREE.CanvasTexture(drawAds(W.q==='low'||W.q==='mid'?1:2,W.cs.ads));t.colorSpace=THREE.NoColorSpace;t.anisotropy=W.Tx.an;return W.adTex=t;}};
// 小さい札 256×64
function drawGuide(S,places,{ROMA,SUB,EXT}){const[c,g]=canvas(1024*S,1024*S);g.scale(S,S);g.textAlign='center';g.textBaseline='middle';const GR='#0b6b3a';places.forEach(([n],i)=>{const x=i%4*256,y=(i>>2)*128;g.fillStyle=GR;g.fillRect(x,y,256,128);g.fillStyle='#fff';fit(g,n,206,62,700);g.fillText(n,x+128,y+52);g.font=`600 24px ${JP}`;g.fillText(ROMA[n]||'',x+128,y+103);});
 SUB.forEach(([t,k],i)=>{const x=i%4*256,y=512+(i>>2)*64;g.fillStyle=k===1?'#050403':k===2?'#101c50':GR;g.fillRect(x,y,256,64);if(k===1){fit(g,t,236,46,800);g.fillStyle='#ff9a18';g.fillText(t,x+128,y+34);g.fillStyle='rgba(0,0,0,.42)';for(let q=0;q<256;q+=4)g.fillRect(x+q,y,1.3,64);for(let q=0;q<64;q+=4)g.fillRect(x,y+q,256,1.3);}else{g.fillStyle='#fff';fit(g,t,226,40,700);g.fillText(t,x+128,y+34);}});
 if(EXT)EXT.forEach(([t,bg,fg],i)=>{const x=i%4*256,y=832+(i>>2)*64;g.fillStyle=bg;g.fillRect(x,y,256,64);g.strokeStyle=fg;g.lineWidth=2.5;g.strokeRect(x+4,y+4,248,56);g.fillStyle=fg;fit(g,t,222,38,700);g.fillText(t,x+128,y+34);});
 for(let i=0;i<4;i++){const x=i*128,y=704;g.save();g.translate(x+64,y+64);if(i%2)g.scale(-1,1);if(i<2){g.fillStyle='#120c02';g.fillRect(-64,-64,128,128);g.strokeStyle='#ffb400';g.lineWidth=26;g.lineJoin='miter';g.beginPath();g.moveTo(-26,-46);g.lineTo(24,0);g.lineTo(-26,46);g.stroke();}
  else{g.fillStyle='#2b2f33';g.fillRect(-64,-64,128,128);g.fillStyle='#f6b400';g.beginPath();g.moveTo(0,-60);g.lineTo(60,0);g.lineTo(0,60);g.lineTo(-60,0);g.fill();g.strokeStyle='#111';g.lineWidth=4;g.beginPath();g.moveTo(0,-52);g.lineTo(52,0);g.lineTo(0,52);g.lineTo(-52,0);g.closePath();g.stroke();g.lineWidth=10;g.beginPath();g.moveTo(-10,30);g.quadraticCurveTo(-12,-6,14,-10);g.stroke();g.fillStyle='#111';g.beginPath();g.moveTo(12,-24);g.lineTo(32,-10);g.lineTo(12,5);g.fill();}g.restore();}
 return c;}
export function createSigns(W,roads,ways,places){const{T,q,E,Z,cs}=W,n=T.n,ds=T.ds,{box,fr}=W.deck,PX=8.98+E,tex=new THREE.CanvasTexture(drawGuide(q==='low'?1:2,places,W.cs));tex.colorSpace=THREE.NoColorSpace;tex.anisotropy=W.Tx.an;
 const g=new Geo([['position',3,Float32Array],['normal',4,Int8Array,1],['uv',2,Float32Array],['aE',2,Float32Array]],256);
 const at=s=>{s=(s%T.length+T.length)%T.length;return fr(Math.floor(s/ds)%n);},dg=f=>W.deckG.find(d=>f.i>=d.a&&f.i<d.e).g;
 const quad=(f,l0,l1,h0,h1,uv,e,ph=0,dz=-.08)=>{const V=(l,h,u,v)=>g.v(f.x+f.rx*l+f.tx*dz,f.y+h,f.z+f.rz*l+f.tz*dz,-f.tx*127,0,-f.tz*127,0,u,v,e,ph);g.q(V(l0,h0,uv[0],uv[1]),V(l1,h0,uv[2],uv[1]),V(l1,h1,uv[2],uv[3]),V(l0,h1,uv[0],uv[3]));};
 // 壁に貼る札（S=1 右の壁、-1 左の壁）
 const wq=(f,S,la,len,h0,h1,uv,e,ph=0)=>{const V=(d,h,u,v)=>g.v(f.x+f.rx*la*S-f.tx*d*S,f.y-la*S*f.bt+h,f.z+f.rz*la*S-f.tz*d*S,-S*f.rx*127,0,-S*f.rz*127,0,u,v,e,ph),l=len/2;g.q(V(-l,h0,uv[0],uv[1]),V(l,h0,uv[2],uv[1]),V(l,h1,uv[2],uv[3]),V(-l,h1,uv[0],uv[3]));};
 const px=(x,y,w,h)=>[(x+1)/1024,1-(y+h-1)/1024,(x+w-1)/1024,1-(y+1)/1024],pl=i=>px(i%4*256,(i>>2)*128,256,128),sub=i=>px(i%4*256,512+(i>>2)*64,256,64),sq=i=>px(i*128,704,128,128);
 const B=(f,...a)=>box(dg(f),f,...a),post=(f,l,h)=>B(f,l-.16,l+.16,-1,h,-.16,.16,2);
 // 上を横切る高速の近くには置かない
 const over=new Uint8Array(n);if(Z)for(let i=0;i<n;i++)if(Z.sec[i]===2||Z.br.some(b=>Math.abs(T.delta(b.s,i*ds))<b.hw+22))for(let j=-14;j<=3;j++)over[(i+j+n)%n]=1;for(const w of ways)for(const s of w.S)if(!s.dead&&s.lat!==undefined&&Math.abs(s.lat)<16&&s.y>s.ry+3){const k=T.nearest(s.x,s.z,40);for(let j=-22;j<=22;j++)over[(k+j+n)%n]=1;}
 const used=[],pick=(s,gap=70)=>{for(let t=0;t<(Z?34:16);t++){let v=((s-t*roads.sp)%T.length+T.length)%T.length;v=Math.round(v/roads.sp)*roads.sp%T.length;if(over[Math.floor(v/ds)%n]||used.some(u=>Math.abs(T.delta(u,v))<gap))continue;used.push(v);return at(v);}return null;};
 const board=(f,l,w,h,top,bot)=>{const hs=w/2,h1=top.length?w/2:0;B(f,l-hs-.08,l+hs+.08,h-.08,h+w/4+(top.length?w/2:0)+.08,-.05,.10,2,0,true);if(bot>=0)quad(f,l-hs,l+hs,h,h+w/4,sub(bot),bot>=4&&bot<=7||bot===10?2.4:.62);if(top.length)quad(f,l-hs,l+hs,h+w/4,h+w/4+h1,top[0],.62);};
 const gantry=(f,h)=>{post(f,-PX,h+.4);post(f,PX,h+.4);for(const y of[h-.75,h+.25])B(f,-PX,PX,y-.07,y+.07,-.07+.35,.07+.35,2,0,true);for(let l=-8-E;l<8.5+E;l+=2)B(f,l-.04,l+.04,h-.75,h+.25,.32,.38,2);};
 const order=places.map((p,i)=>({i,s:T.project(p[1],p[2]).s})).sort((a,b)=>a.s-b.s);
 order.forEach((o,k)=>{const nx=order[(k+1)%order.length],a=pick(o.s-330),b=pick(o.s-60);
  if(a){const e=Z?-.6:-3.0;post(a,-PX,10.4);B(a,-PX,e,7.1,7.3,-.1+.25,.1+.25,2,0,true);B(a,-PX,e,9.1,9.3,-.1+.25,.1+.25,2,0,true);board(a,Z?-2.6:-5.4,Z?4.4:5,5.9,[pl(o.i)],0);}
  if(b){gantry(b,8.4);board(b,Z?-2.35:-5.0,Z?4.4:5,5.9,[pl(o.i)],2);board(b,Z?2.35:2.4,Z?4.4:5,5.9,[pl(nx.i)],11);}});
 // 急カーブ：手前の警戒標識・電光板と、外側の矢印板
 const cv=[];for(let i=0;i<n;i++){if(Math.abs(T.curv[i])<1/150)continue;let j=i,m=0;while(j<n&&Math.abs(T.curv[j])>=1/200){if(Math.abs(T.curv[j])>Math.abs(m))m=T.curv[j];j++;}cv.push([i*ds,j*ds,m]);i=j;}
 for(const[a,b,m]of cv){const R=m>0,out=R?-1:1,L=pick(a-150,40);if(L){gantry(L,7.6);B(L,-3.7,3.7,5.75,7.65,-.12,.25,2,0,true);quad(L,-3.6,3.6,5.8,7.6,sub(4),2.6,0,-.14);const w=Z?1.4:1.7;for(const l of Z?[-4.6,4.6]:[-6.3,6.3])quad(L,l-w/2,l+w/2,5.8,5.8+w,sq(R?2:3),.7);}
  let k=0;for(let s=a-24;s<b+16;s+=low(q)?12:9){const f=at(s);if(Z&&(Z.sec[f.i]===2||Z.sec[f.i]&&out<0)){wq(f,out,Z.sec[f.i]===2?5.90:6.03,1.5,1.35,2.75,sq(R?0:1),1.9,1+k++);continue;}const o0=out>0?(Z?5.66:8.5):-9.7-E,o1=out>0?(Z?6.62:9.7):-8.5-E;quad(f,o0,o1,1.25,Z&&out>0?2.21:2.45,sq(R?0:1),1.9,1+k++);B(f,o0,o1,1.2,Z&&out>0?2.26:2.5,-.04,.02,2);}}
 for(const s of cs.led){const f=pick(s,60);if(f){gantry(f,7.5);B(f,-3.7,3.7,5.75,7.65,-.12,.25,2,0,true);quad(f,-3.6,3.6,5.8,7.6,sub(cs.ledT[Math.floor(s/100)%4]),2.4,0,-.14);}}
 // トンネル：坑門の名札・天井からの案内・非常口と非常電話の札
 if(Z){const ex=i=>px(i%4*256,832+(i>>2)*64,256,64);Z.tun.forEach(([a,b],k)=>{const f=fr(a),C=Z.C[f.i];quad(f,-2.9,2.9,C+.25,C+1.7,ex(k),.8,0,-.06);
   for(let u=95,j=0;u<(b-a)*ds-70;u+=115,j++){const f=fr(a+Math.round(u/ds));if(j%2===0){wq(f,-1,5.84,1.7,3.1,3.52,ex(j%4?3:6),2.6);quad(f,-5.80,-4.7,4.62,4.9,ex(j%4?3:6),2.6);}else wq(f,-1,5.90,1.6,2.2,2.6,ex(4),2.2);if(j%3===1)wq(f,1,5.90,1.6,2.2,2.6,ex(5),1.6);}});
  for(const o of order){const k=Math.floor((((o.s-230)%T.length+T.length)%T.length)/ds),f=fr(k);if(Z.sec[k]!==2)continue;const h=4.62;quad(f,-3.0,-1.3,h,h+.85,pl(o.i),1.3);quad(f,-1.2,2.2,h,h+.85,sub(0),1.3);B(f,-3.05,2.25,h-.04,h+.89,-.05,.08,2,0,true);}}
 // スタート・ゴール
 {const f=at(T.startS+2);gantry(f,8.6);B(f,-5.2,5.2,6.0,8.65,-.12,.25,2,0,true);quad(f,-5,5,6.1,8.55,sub(9),1.0,0,-.14);for(let i=0;i<5;i++)quad(f,-2.9+i*1.2,-1.9+i*1.2,5.75-.55,5.75+.45,[0,0,1,1],10+i,0,-.2);}
 const uN={value:-1},M=wmat(W,'csign',{roughness:.45},{uniforms:{tG:{value:tex},uN},vp:'attribute vec2 aE;varying vec2 vU,vE;',v:'vU=uv;vE=aE;',p:'uniform sampler2D tG;uniform float uN;varying vec2 vU,vE;vec3 sE;',
  color:`if(vE.x>9.5){float r=length(vU-.5)*2.;if(r>1.)discard;float on=step(vE.x-9.5,uN);diffuseColor.rgb=vec3(.02);sE=mix(vec3(.04,.006,.006),vec3(2.6,.012,.006)*(1.25-r*.5),on);}
else{vec4 t=texture2D(tG,vU);vec3 c=t.rgb*t.rgb;diffuseColor.rgb=c*.85;float k=vE.y<.5?1.:.35+.65*smoothstep(.55,1.,fract(vE.y*.2-uT*1.1));float led=step(1.5,vE.x);sE=c*vE.x*k*mix(uNight,.35+.65*uNight,led);wIrr=vec3(1.,.8,.6)*uLamp*.5;}wlm=0.;`,emis:'totalEmissiveRadiance+=sE;'});
 const m=new THREE.Mesh(g.build(),M);m.name='csigns';m.receiveShadow=true;m.matrixAutoUpdate=false;W.root.add(m);
 return{uN,curves:cv,dispose(){tex.dispose();}};}
const low=q=>q==='low';
