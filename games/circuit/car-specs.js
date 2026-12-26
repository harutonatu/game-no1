// 車の諸元と色（three.js に依存しない。物理・メニューからも読める）
// spec: mass kg / power kW / cg=重心の高さ m / wheelbase,track,wheelR m / wf=前輪の静的な荷重の割合 / df=前輪への駆動の割合
//   grip=タイヤの効き(1.0 が標準) / aero=ダウンフォースの強さ(0.3〜0.8) / cda=空気抵抗(Cd·A m²) / torque=最大トルク N·m（peakRpm で出る）
//   gears=1..N 段, final=最終減速, redline=変速の目安, maxRpm=リミッター, idle
export const CARS=[
 {id:'gt',name:'ソラフネ GT',maker:'TENRO 天狼',cls:'GT',desc:'長いボンネットの大排気量 FR。高速の伸びと安定感。アクセルで向きを変える大人の一台。',
  spec:{mass:1430,power:405,torque:640,peakRpm:4200,drive:'FR',cg:.46,wheelbase:2.72,track:1.64,wheelR:.345,wf:.51,df:0,grip:1.0,aero:.45,cda:.80,brake:1.18,steerLock:.56,
   gears:[2.92,2.06,1.58,1.26,1.03,.86],final:3.62,redline:7200,maxRpm:7500,idle:850,cyl:8},
  dims:{length:4.62,width:1.95,height:1.27,wheelbase:2.72,trackF:1.63,trackR:1.64,wheelR:.345}},
 {id:'mr',name:'ネリーネ R',maker:'VELARCA ヴェラルカ',cls:'SUPER',desc:'低くて幅広いミッドシップ。鋭く曲がり、立ち上がりが速い。ぎりぎりの所は少し神経質。',
  spec:{mass:1310,power:450,torque:590,peakRpm:6200,drive:'MR',cg:.40,wheelbase:2.68,track:1.68,wheelR:.348,wf:.42,df:0,grip:1.06,aero:.80,cda:.86,brake:1.28,steerLock:.54,
   gears:[3.10,2.26,1.76,1.42,1.18,1.00,.86],final:4.02,redline:8500,maxRpm:8800,idle:950,cyl:10},
  dims:{length:4.52,width:2.00,height:1.15,wheelbase:2.68,trackF:1.68,trackR:1.67,wheelR:.348}},
 {id:'tc',name:'ターン 4X',maker:'KESTRAD ケストラッド',cls:'TOURING',desc:'角ばった 4 輪駆動のツーリングカー。雨でも安心。立ち上がりで前に引っぱってくれる。',
  spec:{mass:1480,power:330,torque:560,peakRpm:3600,drive:'AWD',cg:.50,wheelbase:2.64,track:1.62,wheelR:.338,wf:.55,df:.4,grip:1.01,aero:.45,cda:.86,brake:1.18,steerLock:.58,
   gears:[3.36,2.30,1.70,1.32,1.06,.87],final:3.70,redline:7000,maxRpm:7300,idle:850,cyl:5},
  dims:{length:4.42,width:1.93,height:1.38,wheelbase:2.64,trackF:1.62,trackR:1.62,wheelR:.338}},
 {id:'ls',name:'コハク S',maker:'MINATO 湊工房',cls:'LIGHT',desc:'軽さで勝負する小さなスポーツカー。曲がるのが得意で、はじめての人にもおすすめ。',
  spec:{mass:1050,power:225,torque:285,peakRpm:5600,drive:'FR',cg:.42,wheelbase:2.42,track:1.50,wheelR:.315,wf:.50,df:0,grip:.99,aero:.30,cda:.70,brake:1.16,steerLock:.60,
   gears:[3.05,2.15,1.64,1.31,1.09,.93],final:3.98,redline:8000,maxRpm:8300,idle:950,cyl:4},
  dims:{length:3.96,width:1.78,height:1.20,wheelbase:2.42,trackF:1.50,trackR:1.50,wheelR:.315}},
 {id:'dr',name:'ライゴウ T6',maker:'KUROMINE 黒嶺',cls:'TURBO',desc:'90 年代生まれの大きな 2 ドア・ターボ。まっすぐならどこまでも伸びる直線番長。重いので、曲がる前は早めのブレーキを。',
  spec:{mass:1560,power:440,torque:690,peakRpm:4500,drive:'FR',cg:.49,wheelbase:2.72,track:1.60,wheelR:.342,wf:.55,df:0,grip:.985,aero:.40,cda:.76,brake:1.17,steerLock:.55,
   gears:[3.10,2.08,1.52,1.18,.95,.78],final:3.62,redline:7600,maxRpm:7900,idle:900,cyl:6,turbo:true},
  dims:{length:4.66,width:1.92,height:1.35,wheelbase:2.72,trackF:1.60,trackR:1.61,wheelR:.342}},
 {id:'tg',name:'コマドリ H',maker:'SAWANE 沢音',cls:'TOUGE',desc:'80 年代の峠で育った、軽いハッチバックの FR。力はひかえめでも、ひらりと曲がる。腕の見せどころが多い一台。',
  spec:{mass:950,power:130,torque:158,peakRpm:5400,drive:'FR',cg:.42,wheelbase:2.38,track:1.44,wheelR:.300,wf:.52,df:0,grip:.97,aero:.18,cda:.66,brake:1.12,steerLock:.62,
   gears:[3.40,2.22,1.62,1.26,1.03],final:3.92,redline:7700,maxRpm:8000,idle:950,cyl:4},
  dims:{length:4.06,width:1.72,height:1.27,wheelbase:2.38,trackF:1.44,trackR:1.45,wheelR:.300}},
];
// metal=金属粉の量 0..1, flake=粒のきらめき 0..1, a/b=塗り分けの色
export const COLORS=[
 {name:'蒼岬ブルー',hex:'#0b3f9e',metal:.55,flake:.8,a:'#f2f4f6',b:'#ff7a1a'},
 {name:'緋色',hex:'#b80a12',metal:.25,flake:.45,a:'#f4f1ea',b:'#15171a'},
 {name:'銀砂',hex:'#a9aeb4',metal:.85,flake:1,a:'#14181d',b:'#d8141c'},
 {name:'夜霧ブラック',hex:'#0b0d11',metal:.5,flake:.9,a:'#c9a24a',b:'#e8e8e8'},
 {name:'白波',hex:'#e9ecee',metal:.0,flake:.2,a:'#0c3c8c',b:'#d8141c'},
 {name:'菜の花イエロー',hex:'#f0b400',metal:.05,flake:.3,a:'#111417',b:'#ffffff'},
 {name:'若竹グリーン',hex:'#0c5a3a',metal:.55,flake:.8,a:'#e9dfb8',b:'#f0b400'},
 {name:'夕焼けオレンジ',hex:'#e2480a',metal:.35,flake:.7,a:'#15181c',b:'#f4f4f4'},
 {name:'藤紫',hex:'#43246e',metal:.6,flake:1,a:'#d9d3e6',b:'#33d6c0'},
 {name:'氷河シアン',hex:'#3fa7bd',metal:.45,flake:.7,a:'#0f1a22',b:'#f5f5f5'},
];
