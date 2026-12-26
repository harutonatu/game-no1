// 環状バトルの相手（大阪）。通り名・人物・せりふは全部オリジナル。約束 docs/circuit-battle-contract.md §3（B4・B9）
//  pace：はじめの車（無改造）を 1 としたときの速さの目安。battle.js が、車とチューンの上でこの速さになるように運転の本気度を決める
//  spirit：気力 / prize：はじめて勝ったときの賞金（2 人組は 2 人分をたす）/ traits：まっすぐ・カーブ・度胸（−1..1）
const tune=(engine,turbo,tire,brake,weight,aero,gear)=>({engine,turbo,tire,brake,weight,aero,gear});
const T0=tune(0,0,0,0,0,0,0);
export const RANK_NAME=['','かけだし','顔なじみ','名の知れた走り屋','環状四天王','環状の主'];
export const RIVALS=[
 // ---- 段 1
 {id:'takoyaki',name:'暗黒たこ焼き伯爵',yomi:'あんこくたこやきはくしゃく',car:'tg',color:3,area:'道頓堀',rank:1,skill:.35,pace:0.9,tune:T0,spirit:80,prize:200000,traits:{straight:-.3,corner:.2,nerve:-.4},
  line:{meet:'わが暗黒の鉄板で、くるっと返したるわ！',win:'まだ中がトロトロやな。出直しといで。',lose:'アツッ！…冷ましてから食うんやった…'},bio:'仕込みは夕方の 4 時から。車の中はいつもソースの匂い。'},
 {id:'shoga',name:'紅ショウガの断罪者',yomi:'べにしょうがのだんざいしゃ',car:'ls',color:1,area:'日本橋',rank:1,skill:.4,pace:0.915,tune:T0,spirit:85,prize:220000,traits:{straight:-.1,corner:.1,nerve:0},
  line:{meet:'天かすだけで満足しとる罪、裁いたるで。',win:'判決。ピリッと有罪や。',lose:'くっ…ワイのほうが、添えもんやったんか…'},bio:'何にでも紅ショウガをのせる。車も、もちろん紅い。'},
 {id:'warikan',name:'漆黒の割り勘騎士',yomi:'しっこくのわりかんきし',car:'tc',color:3,area:'本町',rank:1,skill:.45,pace:0.93,tune:T0,spirit:90,prize:240000,traits:{straight:.1,corner:-.2,nerve:.2},
  line:{meet:'勝ちも負けも、きっちり半分こや。…うそや、勝ちは全部もらう。',win:'端数はサービスしといたるわ。',lose:'この悔しさ、だれか割り勘してくれへん？'},bio:'1 円単位まで計算する男。タイムは千分の 1 秒まで気にする。'},
 // ---- 段 2
 {id:'shuden',name:'終電なき孤狼',yomi:'しゅうでんなきころう',car:'dr',color:2,area:'なんば',rank:2,skill:.5,pace:1.025,tune:tune(1,0,1,0,0,0,1),spirit:100,prize:360000,traits:{straight:.5,corner:-.4,nerve:.1},
  line:{meet:'終電？ そんなもん、とっくに見送ったわ。',win:'始発までまだ長いで。ゆっくり帰り。',lose:'…しゃあない。歩いて帰るか…'},bio:'最後の電車を毎晩見送ってから走り出す。じつは定期券を持っている。'},
 {id:'negiri',name:'月下の値切り姫',yomi:'げっかのねぎりひめ',car:'tg',color:8,area:'えびす町',rank:2,skill:.55,pace:1.04,tune:tune(1,1,1,1,1,0,0),spirit:100,prize:380000,traits:{straight:-.4,corner:.6,nerve:.3},
  line:{meet:'その差、もうちょい まからへん？',win:'おおきに！ 端までまけてもろたわ。',lose:'うち、定価で負けてもうた…'},bio:'電器屋の伝説。カーブのたびに、秒を値切ってくる。'},
 {id:'aoki',name:'長堀の蒼き残像',yomi:'ながほりのあおきざんぞう',car:'ls',color:0,area:'長堀',rank:2,skill:.55,pace:1.025,tune:tune(1,0,1,1,1,0,1),spirit:80,prize:240000,traits:{straight:.2,corner:.3,nerve:.2},partner:'akaki',
  line:{meet:'見えとるんは、もう 1 秒前のオレやで。',win:'追いつけたんは、残像だけやったな。',lose:'残像…やのうて、本体が置いてかれた…'},bio:'双子の兄。弟より 1 分早く生まれたのが自慢。'},
 {id:'akaki',name:'長堀の紅き残響',yomi:'ながほりのあかきざんきょう',car:'tg',color:1,area:'長堀',rank:2,skill:.5,pace:1.01,tune:tune(1,1,1,0,1,0,0),spirit:80,prize:240000,traits:{straight:-.1,corner:.3,nerve:-.2},partner:'aoki',
  line:{meet:'あとから効いてくるんが、オレの音や。',win:'耳に残ったやろ？ ほな、また。',lose:'兄ちゃん…オレの音、消えてもうた…'},bio:'双子の弟。兄のあとを走ると、なぜか兄より目立つ。'},
 // ---- 段 3
 {id:'neon',name:'道頓堀ネオンの亡霊',yomi:'どうとんぼりねおんのぼうれい',car:'gt',color:9,area:'湊町',rank:3,skill:.65,pace:1.12,tune:tune(1,1,1,1,1,1,1),spirit:115,prize:560000,traits:{straight:.4,corner:0,nerve:.1},
  line:{meet:'消えかけの看板ほど、よう光るんや…。',win:'ほな消えるわ。電気代、もったいないし。',lose:'まぶし…あんたのほうが、光っとるやん…'},bio:'バックミラーにふっと映り、次の瞬間には前にいる。電気工事士。'},
 {id:'dateni',name:'堺筋の堕天使',yomi:'さかいすじのだてんし',car:'dr',color:4,area:'北浜',rank:3,skill:.7,pace:1.135,tune:tune(2,2,1,1,1,0,2),spirit:120,prize:600000,traits:{straight:.8,corner:-.5,nerve:.4},
  line:{meet:'翼は落としたけど、アクセルは落とさへんで。',win:'地上も、まあまあ速いやろ？',lose:'あかん、また落ちてもうた…'},bio:'白い車でまっすぐを飛ぶ。落としたのは翼ではなく、だいたい財布。'},
 {id:'hyogara',name:'零時のヒョウ柄女帝',yomi:'れいじのひょうがらじょてい',car:'mr',color:5,area:'四つ橋',rank:3,skill:.75,pace:1.15,tune:tune(0,0,1,1,0,1,0),spirit:125,prize:640000,traits:{straight:0,corner:.5,nerve:.8},
  line:{meet:'日付が変わったら、この道はうちの庭やで。',win:'アメちゃんあげるから、元気出し。',lose:'やるやないの。アメちゃん、2 個持って帰り。'},bio:'午前零時に現れる。手袋もハンドルもヒョウ柄。面倒見がいい。'},
 // ---- 段 4
 {id:'senju',name:'環状の千手観音',yomi:'かんじょうのせんじゅかんのん',car:'tc',color:6,area:'信濃橋',rank:4,skill:.85,pace:1.24,tune:tune(3,3,3,3,3,2,3),spirit:145,prize:1000000,traits:{straight:0,corner:.8,nerve:.6},
  line:{meet:'急がんでええ。手ぇは、ぎょうさんあるさかい。',win:'あんたの筋、わるないで。また走ろ。',lose:'お見事。千の手も、あんたには届かんかったわ。'},bio:'舵とギアのさばきが速すぎて、手が千本に見える。だれよりも礼儀正しい。'},
 {id:'raijin',name:'通天の雷神',yomi:'つうてんのらいじん',car:'dr',color:5,area:'えびす町',rank:4,skill:.85,pace:1.21,tune:tune(3,4,2,2,2,1,3),spirit:115,prize:600000,traits:{straight:1,corner:-.3,nerve:.5},partner:'raiun',
  line:{meet:'ゴロゴロ言うとるんは、腹やない。エンジンや！',win:'へそ、隠して帰りや！',lose:'かみなり、落とされたんはワシのほうか…'},bio:'塔のてっぺんより声が大きい。加速の音で、近所の犬が起きる。'},
 {id:'raiun',name:'雷雲の運び屋',yomi:'らいうんのはこびや',car:'gt',color:2,area:'大国町',rank:4,skill:.8,pace:1.19,tune:tune(2,2,2,2,2,1,2),spirit:115,prize:600000,traits:{straight:.3,corner:.2,nerve:0},partner:'raijin',
  line:{meet:'荷物は 1 個。どしゃぶりのお届けや。',win:'はんこ、もらえます？',lose:'…あて先不明で、持ち帰りますわ。'},bio:'雷神の先ぶれ。昼は荷物を、夜は嵐を運ぶ。時間指定は守る。'},
 // ---- 段 5
 {id:'nushi',name:'永劫なる環状の主',yomi:'えいごうなるかんじょうのぬし',car:'mr',color:3,area:'環状線のすべて',rank:5,skill:1,pace:1.31,tune:tune(3,3,3,3,3,3,3),spirit:180,prize:3000000,traits:{straight:.6,corner:.8,nerve:1},boss:true,
  line:{meet:'この輪っかに、終わりはない。…ついて来れるか。',win:'もう 1 周、回っといで。わしは、いつでもここにおる。',lose:'…ええ走りや。今夜から、この輪っかはお前のもんや。'},bio:'何周走ったのか、本人も覚えていない。信号が無いから止まれないだけ、という噂もある。'},
];
export const rivalOf=id=>RIVALS.find(r=>r.id===id);
/** 組の一覧 [[先頭, 相棒?]…]。2 人組は先に書いたほうが先頭 */
export const TEAMS=RIVALS.filter((r,i)=>!r.partner||RIVALS.findIndex(x=>x.id===r.partner)>i).map(r=>r.partner?[r,rivalOf(r.partner)]:[r]);
