// 東京・都心環状線の街だけの決めごと：看板の言葉（すべて架空）・地名のローマ字・灯りの色の区間・トンネルの色・目印の塔と湾の橋（どれも実物とは別の形）
import {V3} from './world-lib.js';
const TOWER=[-1092,1209];
// 看板 [主, 副, 地の色, 字の色, 飾りの色, 飾り]。会社の名前はすべて架空
const WIDE=[['アサナギ証券','ひと呼吸おいて、考える。','#0b1f3c','#ffffff','#5aa0d8','wave'],['KASUMI NOTE','文具と手帳','#f2efe8','#22303c','#b08a4a','ring'],['ミナモ銀行','','#0a5a6c','#ffffff','#7fd8e0','drop'],['ヒバリ製薬','よく眠れる国へ','#f4f8f6','#0c6a50','#58b890','sun'],['CORRIDOR 7','HOTEL & LOUNGE','#141416','#e8dcc0','#9a7c48','ring'],['シロガネ通信','遠い声ほど、近くに。','#1c2f78','#ffffff','#9ab4ff','arc'],['ゆきのした出版','本は、夜にひらく。','#ffffff','#7a1420','#c84050','bar'],['ツバメ計測','0.1ミリの仕事','#e8ecef','#20242a','#2a78c0','bar'],['オリガミ航空','あしたの空へ','#0f3f8c','#ffffff','#ffffff','sun'],['TSUKUMO','LIGHTING','#0c0c10','#fff0c8','#e0a840','star'],['マルノキ建設','つくって、まもる。','#20502c','#ffffff','#a8d080','bar'],['ハナミズキ生命','','#f8eef0','#9c2c50','#e890a8','drop'],['カワセミ時計店','創業 昭和のはじめ','#0a2c34','#e8f4f0','#40c0b0','ring'],['アオイソラ飲料','ひとくちめが、朝。','#e8f6ff','#1060a8','#60b8f0','wave'],['シズク','JAPANESE WHISKY BAR','#1a0f08','#f0c880','#b87830','ring'],['コトノハ学院','夜間・週末コース','#ffffff','#1c3c7c','#c02020','bar']];
const TALL=['貸会議室','税理士事務所','ビジネスホテル灯','喫茶ミモザ','立喰そば小径','歯科しらかば','法律事務所','鮨ひとしずく','印刷くろがね','診療所みどり','英会話ポルカ','地酒つきしろ','珈琲ランタン','会計しおり','天ぷら羽衣','旅行トキワ','画廊ひなた','洋食シャンテ','鍼灸やすらぎ','眼科あさひ丘','焼鳥とまりぎ','理容アオヤギ','古書ふくろう','貸画廊','定食ひるどき','薬局すずらん','洋服直し','酒場ネオン坂','ホテル渚','写真館オボロ','語学サロン','割烹みやび野'];
const TC=[['#f2f2ee','#1c2c4c'],['#122a58','#ffffff'],['#e8e4d8','#5a2018'],['#1a1c20','#e8d8b0'],['#0e5040','#ffffff'],['#ffffff','#a01c1c'],['#8c1418','#ffffff'],['#dfe8ee','#104c7c'],['#282420','#ffb060'],['#ffffff','#1c5c34'],['#101418','#a8e0ff'],['#f0d060','#3c2408']];
const ROMA={銀座:'Ginza',京橋:'Kyobashi',江戸橋:'Edobashi',日本橋:'Nihombashi',神田橋:'Kandabashi',竹橋:'Takebashi',北の丸:'Kitanomaru',千鳥ヶ淵:'Chidorigafuchi',三宅坂:'Miyakezaka',霞が関:'Kasumigaseki',谷町:'Tanimachi',飯倉:'Iikura',芝公園:'Shibakoen',浜崎橋:'Hamazakibashi',汐留:'Shiodome'};
const SUB=[['出口  300m',0],['出口  500m',0],['出口  ↖',0],['出口  ↗',0],['この先 急カーブ',1],['速度をおとせ',1],['合流に注意',1],['車間距離をとろう',1],['都心環状  内回り',0],['スタート ・ ゴール',2],['トンネル内 点灯',1],['直進  ↑  環状線',0]];
// トンネルの名札・非常口など（256×64）。[言葉, 地の色, 字の色]
const EXT=[['千代田トンネル','#0b6b3a','#ffffff'],['霞が関トンネル','#0b6b3a','#ffffff'],['汐留トンネル','#0b6b3a','#ffffff'],['非常口  →','#0a8a48','#ffffff'],['非常電話','#0c4aa0','#ffffff'],['消火器','#b01410','#ffffff'],['←  非常口','#0a8a48','#ffffff'],['点灯','#050403','#ff9a18']];
export const STYLE={lane:[3.25,2],LR:[-2700,-3200,5400,6400],ext:[-2600,-3100,5200,6200],sodium:[[8000,9100],[10900,11850]],tunLc:[.94,.10,.72],ads:{WIDE,TALL,TC},ROMA,SUB,EXT,
 marks:[[...TOWER,62],[430,2150,300],[860,1960,280]],outX:'-100.,0.',outH:'2550.,3150.',shore:(x,z)=>x>-1500&&x<2100&&z>-2700&&z<2900,mt:0,
 // お堀の内がわの森（地図では「公園」になっていない所）
 woods:[[-1010,-1890,-700,-1960,-420,-1900,-330,-1500,-370,-1010,-690,-930,-980,-1070,-1080,-1500,-1010,-1890]],
 out:(x,z)=>x<-2250||x>2150||Math.abs(z)>2650,tall:(x,z,r,r2)=>x>250&&x<1250&&z<-450&&z>-1900?(r<.5?45+r2*80:24+r2*20):r<.10?34+r2*70:10+r2*r2*30,
 // 塔のまわりは低い町（塔が見えるように）
 keep:b=>{const r=Math.hypot(b.x-TOWER[0],b.z-TOWER[1]);if(r<66)return true;if(r<390&&b.h>18&&b.z>1100)b.h=12+b.h*.14;return false;},
 busy:z0=>.10+.26*Math.max(0,1-Math.abs(z0-1350)/650,1-Math.abs(z0-11800)/350,1-Math.abs(z0-2900)/600),adGlow:.55,led:[700,1500,2750,3500,7600,8500,9900,10900,11700],ledT:[7,6,5,10],towers};
export function towers(k,tips){
 // 2 点をつなぐ角材
 const beamer=(x,z)=>(p,q0,r,c,e=13)=>{k.col(c);k.bb(0,e,0,2);const d=V3(q0[0]-p[0],q0[1]-p[1],q0[2]-p[2]).normalize(),a=Math.abs(d.y)>.9?V3(1,0,0):V3(0,1,0),s=V3().crossVectors(a,d).normalize(),t=V3().crossVectors(d,s),g=k.geo(),C=[[1,1],[-1,1],[-1,-1],[1,-1]];for(let i=0;i<4;i++){const A=C[i],B=C[(i+1)%4],n=[(s.x*(A[0]+B[0])+t.x*(A[1]+B[1]))/2,(s.y*(A[0]+B[0])+t.y*(A[1]+B[1]))/2,(s.z*(A[0]+B[0])+t.z*(A[1]+B[1]))/2],P=(o,e2)=>[x+o[0]+(s.x*e2[0]+t.x*e2[1])*r,o[1]+(s.y*e2[0]+t.y*e2[1])*r,z+o[2]+(s.z*e2[0]+t.z*e2[1])*r];g.q(k.raw(P(p,A),n,[0,0]),k.raw(P(p,B),n,[1,0]),k.raw(P(q0,B),n,[1,1]),k.raw(P(q0,A),n,[0,1]));}};
 // ---- 赤と白の塔（高さ 330m）：まっすぐな細い 3 本足・宙に浮く大きな輪の展望台 1 つ・上は音叉のように 2 本に分かれる
 {const[x,z]=TOWER;k.setCell(x,z);k.rot(0);const beam=beamer(x,z),RED=[.80,.10,.035],WH=[.82,.78,.70],ax=.755,az=.656,WY=176,L=[0,1,2].map(i=>i*2.0944+.5),P=(j,y)=>{const r=58-51*y/WY;return[Math.cos(L[j%3])*r,y,Math.sin(L[j%3])*r];};
  // 足：太い帯で塗り分ける。足どうしは斜めの材で編む
  const ys=[0,30,60,90,118,146,WY];for(let j=0;j<3;j++)for(let i=0;i<6;i++){const a=ys[i],b=ys[i+1];beam(P(j,a),P(j,b),3.0-.2*i,(i+j)%2?WH:RED,16);if(i>1){beam(P(j,a),P(j+1,b),.42,WH,20);beam(P(j+1,a),P(j,b),.42,RED,20);}}
  // 2 本の柱：ふくらんでから寄る。間は斜めの格子。長さをそろえない
  const wd=y=>{const t=(y-WY)/154;return 5+13*Math.sin(Math.PI*Math.min(1,t*1.02+.06));},F=(s2,y)=>[ax*wd(y)*s2,y,az*wd(y)*s2],N=9,top=[330,292];
  for(const e of[0,1]){const s2=e?-1:1,H=top[e];for(let i=0;i<N;i++){const a=WY+(H-WY)*i/N,b=WY+(H-WY)*(i+1)/N;beam(F(s2,a),F(s2,b),2.5-1.7*i/N,(i+e)%2?RED:WH,18);}tips.push([x+F(s2,H)[0],H+1,z+F(s2,H)[2]]);}
  for(let i=0;i<8;i++){const a=WY+i*13,b=a+13;beam(F(1,a),F(-1,b),.45,WH,22);beam(F(-1,a),F(1,b),.45,RED,22);}
  // 輪の展望台：外と内の窓・上下の面・光る帯、つなぐ 6 本の腕
  const y0=150,y1=159,Ro=43,Ri=35,M=30,g=k.geo(),ringW=(r,ya,yb,sg,e,c,w)=>{k.col(c);k.bb(20,e,w,w?0:2);for(let i=0;i<M;i++){const a=i/M*6.2832,b=(i+1)/M*6.2832,n=[Math.cos((a+b)/2)*sg,0,Math.sin((a+b)/2)*sg],V=(q,y,u,v)=>k.raw([x+Math.cos(q)*r,y,z+Math.sin(q)*r],n,[u,v]);if(sg>0)g.q(V(b,ya,0,0),V(a,ya,3,0),V(a,yb,3,2),V(b,yb,0,2));else g.q(V(a,ya,0,0),V(b,ya,3,0),V(b,yb,3,2),V(a,yb,0,2));}},
   flat=(y,sg,c,e)=>{k.col(c);k.bb(0,e,0,2);for(let i=0;i<M;i++){const a=i/M*6.2832,b=(i+1)/M*6.2832,V=(q,r)=>k.raw([x+Math.cos(q)*r,y,z+Math.sin(q)*r],[0,sg,0],[0,0]);if(sg>0)g.q(V(b,Ri),V(b,Ro),V(a,Ro),V(a,Ri));else g.q(V(a,Ri),V(a,Ro),V(b,Ro),V(b,Ri));}};
  ringW(Ro,y0,y1,1,0,[.62,.64,.64],235);ringW(Ri,y0,y1,-1,0,[.62,.64,.64],200);ringW(Ro+.5,y0-2.2,y0,1,150,[1,.42,.22],0);ringW(Ro+.5,y1,y1+2.2,1,150,[1,.90,.74],0);ringW(Ri-.5,y0-2.2,y1+2.2,-1,40,WH,0);flat(y0-2.2,-1,[.80,.30,.16],36);flat(y1+2.2,1,WH,14);
  for(let i=0;i<6;i++){const a=i*1.0472+.5,c=Math.cos(a),q=Math.sin(a),r=58-51*154/WY;beam([c*r*.6,154,q*r*.6],[c*(Ri+1),154,q*(Ri+1)],1.1,WH,24);}
  for(let j=0;j<3;j++){const p=P(j,118);tips.push([x+p[0],118,z+p[2]]);}k.col([.4,.39,.37]);k.bb(40,0,110,0);k.box(0,0,46,34,-.5,17);}
 // ---- 湾の遠くの白いつり橋（2 本の門の形の柱）
 {const A=[620,3080],B=[1290,2790],l=Math.hypot(B[0]-A[0],B[1]-A[1]),ux=(B[0]-A[0])/l,uz=(B[1]-A[1])/l;k.setCell(...A);k.rot(0);const beam=beamer(0,0),W1=[.80,.82,.84],p=(u,y,v=0)=>[A[0]+ux*u-uz*v,y,A[1]+uz*u+ux*v],e=30;
  for(const u of[0,l]){for(const v of[-13,13])beam(p(u,-1,v),p(u,122,v*.8),2.4,W1,e);for(const y of[48,86,119])beam(p(u,y,-12),p(u,y,12),1.9,W1,e);tips.push(p(u,124,10),p(u,124,-10));}
  beam(p(-260,50),p(l+260,50),3.2,[.5,.52,.54],10);for(const v of[-11,11]){const N=14,cb=t=>54+66*Math.pow(Math.abs(2*t-1),2);for(let i=0;i<N;i++)beam(p(l*i/N,cb(i/N),v),p(l*(i+1)/N,cb((i+1)/N),v),.7,W1,46);beam(p(0,120,v),p(-255,52,v),.7,W1,46);beam(p(l,120,v),p(l+255,52,v),.7,W1,46);}}}
