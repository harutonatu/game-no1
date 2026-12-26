// 環状バトルの相手（大阪）。通り名・人物・せりふは全部オリジナル。約束 docs/circuit-battle-contract.md §3（B4・B9）
//  pace：はじめの車（無改造）を 1 としたときの速さの目安。battle.js が、車とチューンの上でこの速さになるように運転の本気度を決める
//  quirk：ひとりずつの癖（効き方は battle.js の drive）。hint が攻略のヒント（bio の最後にも足す）
//  line：meet 会う・win 相手が勝った・lose 相手が負けた・passed はじめて抜かれた・half 気力が半分を切った
//  spirit：気力 / prize：はじめて勝ったときの賞金（2 人組は 2 人分をたす）/ traits：まっすぐ・カーブ・度胸（−1..1）
const tune=(engine,turbo,tire,brake,weight,aero,gear)=>({engine,turbo,tire,brake,weight,aero,gear});
const T0=tune(0,0,0,0,0,0,0);
export const RANK_NAME=['','かけだし','顔なじみ','名の知れた走り屋','環状四天王','環状の主'];
export const RIVALS=[
 // ---- 段 1
 {id:'takoyaki',name:'暗黒たこ焼き伯爵',yomi:'あんこくたこやきはくしゃく',car:'tg',color:3,area:'道頓堀',rank:1,skill:.35,pace:.95,quirk:'panic',tune:T0,spirit:80,prize:200000,traits:{straight:-.3,corner:.2,nerve:-.4},
  line:{meet:'わが暗黒の鉄板で、くるっと返したるわ！',win:'まだ中がトロトロやな。出直しといで。',lose:'アツッ！…冷ましてから食うんやった…',
   passed:'ああっ、ひっくり返された！',half:'生地が…足りひん…！'},bio:'仕込みは夕方の 4 時から。車の中はいつもソースの匂い。',hint:'後ろにぴったり付かれるとあわてて、カーブで大きくふくらむ。'},
 {id:'shoga',name:'紅ショウガの断罪者',yomi:'べにしょうがのだんざいしゃ',car:'ls',color:1,area:'日本橋',rank:1,skill:.4,pace:.95,quirk:'early',tune:T0,spirit:85,prize:220000,traits:{straight:-.1,corner:.1,nerve:0},
  line:{meet:'天かすだけで満足しとる罪、裁いたるで。',win:'判決。ピリッと有罪や。',lose:'くっ…ワイのほうが、添えもんやったんか…',
   passed:'ワイを よけて食うたな！？',half:'まだや、まだ辛いで…！'},bio:'何にでも紅ショウガをのせる。車も、もちろん紅い。',hint:'はじめの 20 秒だけピリッと速い。あとは味がうすくなる。'},
 {id:'warikan',name:'漆黒の割り勘騎士',yomi:'しっこくのわりかんきし',car:'tc',color:3,area:'本町',rank:1,skill:.45,pace:.96,quirk:'match',tune:T0,spirit:90,prize:240000,traits:{straight:.1,corner:-.2,nerve:.2},
  line:{meet:'勝ちも負けも、きっちり半分こや。…うそや、勝ちは全部もらう。',win:'端数はサービスしといたるわ。',lose:'この悔しさ、だれか割り勘してくれへん？',
   passed:'その前の席、割り勘やぞ！',half:'気力も きっちり半分か…'},bio:'1 円単位まで計算する男。タイムは千分の 1 秒まで気にする。',hint:'離しても近づいても、差を半分こにしてくる。少しずつ けずろう。'},
 // ---- 段 2
 {id:'shuden',name:'終電なき孤狼',yomi:'しゅうでんなきころう',car:'dr',color:2,area:'なんば',rank:2,skill:.5,pace:1.04,quirk:'long',tune:tune(1,0,1,0,0,0,1),spirit:100,prize:360000,traits:{straight:.5,corner:-0.7,nerve:.1},
  line:{meet:'終電？ そんなもん、とっくに見送ったわ。',win:'始発までまだ長いで。ゆっくり帰り。',lose:'…しゃあない。歩いて帰るか…',
   passed:'乗りおくれたんは、オレか…',half:'まだや。夜はこれからやで。'},bio:'最後の電車を毎晩見送ってから走り出す。じつは定期券を持っている。',hint:'勝負が長引くほど元気になる。早めに決めよう。'},
 {id:'negiri',name:'月下の値切り姫',yomi:'げっかのねぎりひめ',car:'tg',color:8,area:'えびす町',rank:2,skill:.55,pace:1.07,quirk:'corner',tune:tune(1,1,1,1,1,0,0),spirit:100,prize:380000,traits:{straight:-.4,corner:.6,nerve:.3},
  line:{meet:'その差、もうちょい まからへん？',win:'おおきに！ 端までまけてもろたわ。',lose:'うち、定価で負けてもうた…',
   passed:'そこ、うちが先に見てた道やで！',half:'もう半額やん…！'},bio:'電器屋の伝説。カーブのたびに、秒を値切ってくる。',hint:'カーブで差をつめてくる。長い直線で引き離そう。'},
 {id:'aoki',name:'長堀の蒼き残像',yomi:'ながほりのあおきざんぞう',car:'ls',color:0,area:'長堀',rank:2,skill:.55,pace:1.045,quirk:'early',tune:tune(1,0,1,1,1,0,1),spirit:80,prize:240000,traits:{straight:.2,corner:.3,nerve:.2},partner:'akaki',
  line:{meet:'見えとるんは、もう 1 秒前のオレやで。',win:'追いつけたんは、残像だけやったな。',lose:'残像…やのうて、本体が置いてかれた…',
   passed:'残像、ふまれた！？',half:'あかん、うすなってきた…'},bio:'双子の兄。弟より 1 分早く生まれたのが自慢。',hint:'兄は出だしが速い。20 秒しのげば落ち着く。'},
 {id:'akaki',name:'長堀の紅き残響',yomi:'ながほりのあかきざんきょう',car:'tg',color:1,area:'長堀',rank:2,skill:.5,pace:1.03,quirk:'late',tune:tune(1,1,1,0,1,0,0),spirit:80,prize:240000,traits:{straight:-.1,corner:.3,nerve:-.2},partner:'aoki',
  line:{meet:'あとから効いてくるんが、オレの音や。',win:'耳に残ったやろ？ ほな、また。',lose:'兄ちゃん…オレの音、消えてもうた…',
   passed:'まだ鳴りやんでへんで！',half:'ここからが、サビや！'},bio:'双子の弟。兄のあとを走ると、なぜか兄より目立つ。',hint:'弟は気力が減るほど速くなる。最後まで気をぬくな。'},
 // ---- 段 3
 {id:'neon',name:'道頓堀ネオンの亡霊',yomi:'どうとんぼりねおんのぼうれい',car:'gt',color:9,area:'湊町',rank:3,skill:.65,pace:1.125,quirk:'blink',tune:tune(1,1,1,1,1,1,1),spirit:115,prize:560000,traits:{straight:.4,corner:0,nerve:.1},
  line:{meet:'消えかけの看板ほど、よう光るんや…。',win:'ほな消えるわ。電気代、もったいないし。',lose:'まぶし…あんたのほうが、光っとるやん…',
   passed:'…おや、電池切れか…',half:'チカ…チカチカ…'},bio:'バックミラーにふっと映り、次の瞬間には前にいる。電気工事士。',hint:'看板のように、速くなったり遅くなったり。弱まったときに抜こう。'},
 {id:'dateni',name:'堺筋の堕天使',yomi:'さかいすじのだてんし',car:'dr',color:4,area:'北浜',rank:3,skill:.7,pace:1.17,quirk:'straight',tune:tune(2,2,1,1,1,0,2),spirit:120,prize:600000,traits:{straight:.8,corner:-1,nerve:.4},
  line:{meet:'翼は落としたけど、アクセルは落とさへんで。',win:'地上も、まあまあ速いやろ？',lose:'あかん、また落ちてもうた…',
   passed:'羽根あるんか、あんた！',half:'高度が…下がっとる…！'},bio:'白い車でまっすぐを飛ぶ。落としたのは翼ではなく、だいたい財布。',hint:'直線はとにかく速い。カーブの手前で詰まるので、そこが抜きどころ。'},
 {id:'hyogara',name:'零時のヒョウ柄女帝',yomi:'れいじのひょうがらじょてい',car:'mr',color:5,area:'四つ橋',rank:3,skill:.75,pace:1.19,quirk:'block',tune:tune(0,0,1,1,0,1,0),spirit:125,prize:640000,traits:{straight:0,corner:.5,nerve:.8},
  line:{meet:'日付が変わったら、この道はうちの庭やで。',win:'アメちゃんあげるから、元気出し。',lose:'やるやないの。アメちゃん、2 個持って帰り。',
   passed:'あら、ええ度胸やないの。',half:'のど かわいたわ。本気出そか。'},bio:'午前零時に現れる。手袋もハンドルもヒョウ柄。面倒見がいい。',hint:'後ろに付くと道をふさいでくる。反対の列から一気に抜こう。'},
 // ---- 段 4
 {id:'senju',name:'環状の千手観音',yomi:'かんじょうのせんじゅかんのん',car:'tc',color:6,area:'信濃橋',rank:4,skill:.85,pace:1.285,quirk:'corner',tune:tune(3,3,3,3,3,2,3),spirit:145,prize:1000000,traits:{straight:0,corner:.8,nerve:.6},
  line:{meet:'急がんでええ。手ぇは、ぎょうさんあるさかい。',win:'あんたの筋、わるないで。また走ろ。',lose:'お見事。千の手も、あんたには届かんかったわ。',
   passed:'見事や。ほな、次の手ぇや。',half:'まだ半分、手は残っとるで。'},bio:'舵とギアのさばきが速すぎて、手が千本に見える。だれよりも礼儀正しい。',hint:'カーブではまず離せない。直線の力で勝負しよう。'},
 {id:'raijin',name:'通天の雷神',yomi:'つうてんのらいじん',car:'dr',color:5,area:'えびす町',rank:4,skill:.85,pace:1.27,quirk:'straight',tune:tune(3,4,2,2,2,1,3),spirit:115,prize:600000,traits:{straight:1,corner:-1,nerve:.5},partner:'raiun',
  line:{meet:'ゴロゴロ言うとるんは、腹やない。エンジンや！',win:'へそ、隠して帰りや！',lose:'かみなり、落とされたんはワシのほうか…',
   passed:'ワシの前で光るなや！',half:'電圧が…足りん…！'},bio:'塔のてっぺんより声が大きい。加速の音で、近所の犬が起きる。',hint:'直線は電光石火、カーブでは大まわり。先にこちらを落とそう。'},
 {id:'raiun',name:'雷雲の運び屋',yomi:'らいうんのはこびや',car:'gt',color:2,area:'大国町',rank:4,skill:.8,pace:1.25,quirk:'alone',tune:tune(2,2,2,2,2,1,2),spirit:115,prize:600000,traits:{straight:.3,corner:.2,nerve:0},partner:'raijin',
  line:{meet:'荷物は 1 個。どしゃぶりのお届けや。',win:'はんこ、もらえます？',lose:'…あて先不明で、持ち帰りますわ。',
   passed:'追い越し便、受け取りました。',half:'こわれもの注意、ですわ…'},bio:'雷神の先ぶれ。昼は荷物を、夜は嵐を運ぶ。時間指定は守る。',hint:'相棒が落ちると荷が軽くなって速くなる。2 人の気力を そろえて けずろう。'},
 // ---- 段 5
 {id:'nushi',name:'永劫なる環状の主',yomi:'えいごうなるかんじょうのぬし',car:'mr',color:3,area:'環状線のすべて',rank:5,skill:1,pace:1.365,quirk:'counter',tune:tune(3,3,3,3,3,3,3),spirit:165,prize:3000000,traits:{straight:.6,corner:.8,nerve:1},boss:true,
  line:{meet:'この輪っかに、終わりはない。…ついて来れるか。',win:'もう 1 周、回っといで。わしは、いつでもここにおる。',lose:'…ええ走りや。今夜から、この輪っかはお前のもんや。',
   passed:'ほう。…久しぶりに、前が見えたわ。',half:'半分、くれてやる。残りは取りに来い。'},bio:'何周走ったのか、本人も覚えていない。信号が無いから止まれないだけ、という噂もある。',hint:'抜かれると 6 秒だけ本気を出す。抜き返されてもあわてず、息をついた所をもう一度。'},
];
for(const r of RIVALS)r.bio+=r.hint;   // 紹介カードの文の最後に、攻略のヒントを 1 文
export const rivalOf=id=>RIVALS.find(r=>r.id===id);
/** 組の一覧 [[先頭, 相棒?]…]。2 人組は先に書いたほうが先頭 */
export const TEAMS=RIVALS.filter((r,i)=>!r.partner||RIVALS.findIndex(x=>x.id===r.partner)>i).map(r=>r.partner?[r,rivalOf(r.partner)]:[r]);
