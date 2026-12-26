// 環状バトルの相手（大阪と東京）。通り名・人物・せりふは全部オリジナル。約束 docs/circuit-battle-contract.md §3（B4・B9）・§7（C3・C4）
//  city：'osaka'（書いていない人）か 'tokyo'。大阪は笑いのある大阪弁、東京は気取った標準語と、都会のせつなさ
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
 // ==== 東京・都心環状線
 // ---- 段 1
 {id:'ringi',city:'tokyo',name:'霞が関の黒い稟議書',yomi:'かすみがせきのくろいりんぎしょ',car:'ls',color:3,area:'霞が関',rank:1,skill:0.35,pace:0.95,quirk:'stamp',tune:T0,spirit:80,prize:240000,traits:{straight:0.1,corner:-0.1,nerve:-0.1},
  line:{meet:'この勝負、承認印があと 14 個いる。走りながら集めよう。',win:'可決。きみの敗北は、全会一致だ。',lose:'差し戻し、か……。慣れているよ。',
   passed:'待て、まだ回覧の途中だ！',half:'印鑑が……かすれてきた……'},bio:'闇より黒い表紙を抱いて走る。中身は、自分の有給の申請書。',hint:'こちらが抜くと、承認がおりるまで 6 秒は勢いが落ちる。そのあとの追い上げに気をつけよう。'},
 {id:'toiki',city:'tokyo',name:'千鳥ヶ淵の白い吐息',yomi:'ちどりがふちのしろいといき',car:'dr',color:4,area:'千鳥ヶ淵',rank:1,skill:0.4,pace:0.95,quirk:'climb',tune:T0,spirit:85,prize:250000,traits:{straight:0.2,corner:0.1,nerve:0},
  line:{meet:'ため息が白いうちは、まだ生きている。……行こうか。',win:'見えたかい。今のが、冬の速さだ。',lose:'はぁ……。きれいに、負けた。',
   passed:'……ひと息、先を越されたか。',half:'吐息まで、透けてきた……'},bio:'お堀の桜が散る夜にだけ泣く、と決めている。花粉症でもある。',hint:'上り坂で息が切れる。坂を上る所で前に出よう。'},
 {id:'guren',city:'tokyo',name:'芝公園の紅蓮少女',yomi:'しばこうえんのぐれんしょうじょ',car:'tg',color:1,area:'芝公園',rank:1,skill:0.45,pace:0.96,quirk:'burn',tune:T0,spirit:90,prize:260000,traits:{straight:-0.1,corner:0.3,nerve:-0.2},
  line:{meet:'この炎、終業のチャイムでは消えないから！',win:'燃えつきたのは、あなたのほうね。',lose:'……火の用心、しておくべきだった。',
   passed:'ふうん。わたしに火をつけたね？',half:'うそ、煙しか出ない……！'},bio:'芝公園の夕焼けから名前をもらった花火職人。名刺の肩書きも「紅蓮」。',hint:'はじめは燃えるように速い。気力が減るほど、火は弱まる。'},
 // ---- 段 2
 {id:'shihatsu',city:'tokyo',name:'始発を待たぬ反逆者',yomi:'しはつをまたぬはんぎゃくしゃ',car:'dr',color:9,area:'京橋',rank:2,skill:0.5,pace:1.065,quirk:'exit',tune:tune(1,0,1,0,0,0,1),spirit:100,prize:420000,traits:{straight:0.4,corner:-0.4,nerve:0.1},
  line:{meet:'始発まで 4 時間。待つくらいなら、世界に逆らう。',win:'朝はまだ来ない。おれが、追い越したからな。',lose:'……始発で帰る。反逆は、また明日だ。',
   passed:'いいだろう。夜は、おれの味方だ。',half:'まずい、朝日が見えてきた……'},bio:'タクシー代がもったいなくて走り始めた。今では車代のほうが高い。',hint:'カーブを出た所でぐっと伸びる。出口で並ばれても、あわてずに。'},
 {id:'zangyo',city:'tokyo',name:'神田橋の無限残業卿',yomi:'かんだばしのむげんざんぎょうきょう',car:'gt',color:3,area:'神田橋',rank:2,skill:0.5,pace:1.045,quirk:'overtime',tune:tune(1,0,1,1,0,0,0),spirit:80,prize:270000,traits:{straight:0.1,corner:0,nerve:0.4},partner:'teiji',
  line:{meet:'夜は終わらぬ。わが執務も、まだ終わらぬ。',win:'よし、これで日報が 1 行書ける。',lose:'きみのせいだ。……今日は、帰れてしまう。',
   passed:'急ぎの案件か。承知した。',half:'眠気ではない。瞑想だ……'},bio:'窓の明かりを「わが星座」と呼ぶ。いちばん明るい星は、自分の机。',hint:'45 秒を過ぎてからが本領。相棒が帰るころに速くなる。'},
 {id:'teiji',city:'tokyo',name:'神田橋の定時退社天使',yomi:'かんだばしのていじたいしゃてんし',car:'ls',color:4,area:'神田橋',rank:2,skill:0.55,pace:1.055,quirk:'clock',tune:tune(1,1,1,1,1,0,0),spirit:80,prize:270000,traits:{straight:0.1,corner:0.3,nerve:0.1},partner:'zangyo',
  line:{meet:'翼は 18 時ちょうどに開く。1 分も、待たない。',win:'お先に失礼します。……永遠に。',lose:'そんな……。定時に、間に合わなかった……',
   passed:'お疲れさまです。すぐ戻ります。',half:'そろそろ、上がりの時間ですね……'},bio:'無限残業卿の同期。ひとりが帰り、ひとりが残る。10 年、それで友だち。',hint:'はじめの 45 秒だけ全力。そのあと、心はもう帰り道。'},
 // ---- 段 3
 {id:'danzai',city:'tokyo',name:'汐留の蒼き断罪者',yomi:'しおどめのあおきだんざいしゃ',car:'gt',color:0,area:'汐留',rank:3,skill:0.65,pace:1.13,quirk:'tunnel',tune:tune(1,1,1,1,1,1,1),spirit:108,prize:660000,traits:{straight:0.2,corner:0.2,nerve:0.3},
  line:{meet:'トンネルの灯が、きみの罪を数えている。',win:'判決。きみは、まぶしい朝に帰りなさい。',lose:'罪を数えすぎて、道を数え忘れた……',
   passed:'罪状がひとつ、増えたな。',half:'ばかな。わたしの蒼が、にじむ……'},bio:'忘れ物の傘を、だまって届ける心優しき断罪者。自分の傘は 3 本なくした。',hint:'トンネルの中だけ別人のように速い。空が見える所で差をつけよう。'},
 {id:'boukoku',city:'tokyo',name:'江戸橋の亡国騎士',yomi:'えどばしのぼうこくきし',car:'tc',color:2,area:'江戸橋',rank:3,skill:0.7,pace:1.165,quirk:'flag',tune:tune(2,1,1,1,1,1,1),spirit:108,prize:700000,traits:{straight:-0.1,corner:0.4,nerve:0.6},
  line:{meet:'国は滅び、席替えで机も消えた。残ったのは、この道だけだ。',win:'わが領土、2 車線。たしかに守った。',lose:'また、国を失ったか。……家賃は払ってある。',
   passed:'なんと。城門を破られたか！',half:'旗が……旗が、重い……！'},bio:'江戸橋の下に、心の祖国がある。国民は 1 名と、猫が 2 匹。',hint:'前では道をゆずらない。5 秒ごとに旗を下ろす。その間に反対側から抜けよう。'},
 // ---- 段 4
 {id:'yasou',city:'tokyo',name:'銀座の硝子仕掛けの夜想公',yomi:'ぎんざのがらすじかけのやそうこう',car:'mr',color:6,area:'銀座',rank:4,skill:0.85,pace:1.255,quirk:'echo',tune:tune(1,1,2,2,1,1,1),spirit:130,prize:1150000,traits:{straight:0.1,corner:0.6,nerve:0.5},
  line:{meet:'飾り窓に映るきみのほうが、少し速そうだ。',win:'映っていたのは、わたしの背中だけだったね。',lose:'ひび割れたか。……ちょうど、月がよく見える。',
   passed:'鏡が、追い越していった……？',half:'指紋をつけないでくれたまえ……！'},bio:'飾り窓を 30 年みがいてきた。だれも見ていない夜ほど、ていねいに光る。',hint:'ぴたりと後ろに付くほど速くなる。15m より離れて油断させ、一気に抜こう。'},
 {id:'gessyoku',city:'tokyo',name:'谷町の月蝕審問官',yomi:'たにまちのげっしょくしんもんかん',car:'dr',color:7,area:'谷町',rank:4,skill:0.85,pace:1.25,quirk:'merge',tune:tune(3,3,3,2,2,2,2),spirit:115,prize:700000,traits:{straight:0.4,corner:-0.2,nerve:0.5},partner:'nissyoku',
  line:{meet:'問う。合流で、きみは何人に頭を下げてきた？',win:'審問は終わりだ。……返事は、急がなくていい。',lose:'月が欠けたのではない。わたしが、雲に隠れたのだ。',
   passed:'異議を認める。ただし、一度だけだ。',half:'質問を……質問を変えよう……'},bio:'どんな答えにも「なるほど」と返す。相談に来た人は、なぜか元気になって帰る。',hint:'合流の手前だけ急に強い。江戸橋・神田橋・三宅坂・谷町・浜崎橋の手前では、抜き返されないように気をつけよう。'},
 {id:'nissyoku',city:'tokyo',name:'飯倉の日蝕代理人',yomi:'いいぐらのにっしょくだいりにん',car:'gt',color:8,area:'飯倉',rank:4,skill:0.8,pace:1.25,quirk:'proxy',tune:tune(2,2,2,2,2,1,2),spirit:115,prize:700000,traits:{straight:0.1,corner:0.3,nerve:-0.2},partner:'gessyoku',
  line:{meet:'太陽は本日、不在です。わたくしが代わりに隠れます。',win:'本日の勝利は、のちほど太陽よりご連絡いたします。',lose:'担当者が不在でして……。負けだけ、お預かりします。',
   passed:'ただいま、席を外しておりました。',half:'折り返し……折り返し、追いかけます……'},bio:'だれの代理なのか、本人も聞かされていない。電話の声は、だれよりやさしい。',hint:'審問官が走っている間だけ強い。先に審問官の気力を 0 にすると、心細くなる。'},
 // ---- 段 5
 {id:'maten',city:'tokyo',name:'摩天を統べし都心環状の主',short:'都心環状の主',yomi:'まてんをすべしとしんかんじょうのぬし',car:'mr',color:4,area:'都心環状線のすべて',rank:5,skill:1,pace:1.295,quirk:'throne',tune:tune(3,3,3,3,3,3,3),spirit:150,prize:3600000,traits:{straight:0.4,corner:0.7,nerve:0.9},boss:true,
  line:{meet:'この街の灯は、すべてわたしの残り火だ。……よく来たね。',win:'急がなくていい。円環に、遅刻はない。',lose:'ようやく、回り終えた。……あとの夜は、きみに頼む。',
   passed:'久しいな。尾灯を見るのは。',half:'まだだ。街が、起きている。'},bio:'百の窓に明かりがつくのを、毎晩ひとりで見届ける。自分の部屋の明かりは、つけ忘れて出てきた。',hint:'トンネルと合流の手前は、主の庭。空の見える、何もない道で離そう。'},
];
for(const r of RIVALS){r.city=r.city||'osaka';r.bio+=r.hint;}   // 紹介カードの文の最後に、攻略のヒントを 1 文
export const rivalOf=id=>RIVALS.find(r=>r.id===id);
export const cityOf=id=>rivalOf(id)?.city||'osaka';
/** 組の一覧 [[先頭, 相棒?]…]（大阪も東京も）。2 人組は先に書いたほうが先頭。都市ごとは teamsOf(city) */
export const TEAMS=RIVALS.filter((r,i)=>!r.partner||RIVALS.findIndex(x=>x.id===r.partner)>i).map(r=>r.partner?[r,rivalOf(r.partner)]:[r]);
export const teamsOf=(city='osaka')=>TEAMS.filter(t=>t[0].city===city);
/** 東京の合流（場所の s m）。癖 merge・throne が使う。江戸橋・神田橋・三宅坂・谷町・浜崎橋 */
export const MERGES=[1700,2950,5900,7900,11350];
