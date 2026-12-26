// 環状バトルの画面（相手えらび・紹介・ガレージ・勝負の結果・走行中の気力の表示）。three.js に依存しない。約束 docs/circuit-battle-contract.md §4
// ------------------------------------------------------------------
// const bui = createBattleUI({ ui, root, cars, colors, rivals, garage, onAction, career?, places? })
//   ui=createUI の戻り値 / rivals=RIVALS / garage=garage.js の中身（import * as garage）/ places=PLACES（任意）
//   作ると ui のホームに［環状バトル］が出る。画面は ui.show(名前, data) で出す（キー・パッド・指は ui.js の仕組みがそのまま動く）
//   'battle' {}            相手の一覧      'rival' {id}   紹介カード（時間帯・天気・［勝負に行く］）
//   'garage' {tab?:'part'|'car', back?}    'battleResult' は bui.finish が出す（じかに出すなら {win,rivals:[id…],lead,time,result:settle の戻り値}）
//   'battleNote' {next}    はじめの注意（B8）。まだ見ていないときだけ自動で挟まる（保存 circuit.battleNote）
// onAction(type,data)
//   'battleStart' {rivals:[id…],time,weather,wet,car,color,tune,course:'osaka'|'tokyo'}   ［勝負に行く］（course＝相手の city）
//   'battleAgain' {}                         ［もう一度］（同じ相手・同じ条件）
//   'career' {career}                        変わったので circuit.career に保存する
//   'preview' {car,color,carDef,colorDef}    ガレージで見せる車（後ろの 3D 用。ui.js の preview と同じ形）
// bui.career             いまの career（読む・入れ替える）
// bui.settle({win,rivals:[id…],lead,time,dist?,best?（いちばん離した m）,foeLeft?（残った相手の気力）}) → 精算の戻り値。賞金をわたして 'career' を出す（画面は出さない）。決着の瞬間（B.events の win/lose）に呼ぶ。
//   1 回の勝負で何度呼んでも、精算は 1 回だけ（次の battleStart/battleAgain か finish のあとで、また新しく数える）
// bui.finish(同じ形) → 結果の画面を出す。settle が済んでいればその結果を使い（二重に払わない）、まだならここで精算もする
// bui.hud.show(b)        走行中の気力の表示。ui.hud.show(b) と両方呼ぶ（ui 側の順位・周の時間はこのあいだ隠れる）
// bui.hud.update({me,foes,lead,phase,canPass,count?,place?|x,z,device?})   毎フレーム。me/foes/lead/phase/canPass は createBattle の B のまま
//   count＝「3・2・1」の残り（0 は「ならんでいる途中」。無ければ phase が ready になってから自分で数える）。place＝地名（無ければ places と x,z から近い所）
//   foes[i].sx, sy＝相手の車の屋根の上の点（画面の px。画面の外・後ろなら null）・dist＝m。▼ と短い名前をそこへ出す（無ければ出さない）
// bui.hud.event(ev, B)   B.events の 1 つずつ（go・foeout・win・lose・hit の知らせと、say＝相手のひとことの帯を出す）
// bui.dispose()
import { OSM, COURSES } from './ui.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yen = (n) => (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('ja-JP') + ' 円';
const sec = (t) => (Math.floor(t * 10) / 10).toFixed(1) + ' 秒';   // 勝負の時間（1 分を超えても秒で）
const KEY_NOTE = 'circuit.battleNote', KEY_CAREER = 'circuit.career', KEY_CITY = 'circuit.battleCity', KEY_TOKYO = 'circuit.tokyoSeen';   // KEY_TOKYO：新しい道の印。1＝一覧を見た（ホームの印を消す）、2＝東京の一覧を見た
const RANK = ['', 'かけだし', '顔なじみ', '名の知れた走り屋', '環状四天王', '環状の主'];
const POWER = [['speed', '最高速'], ['accel', '加速'], ['corner', 'カーブ'], ['brake', '止まる力']];
const HOW = ['相手の後ろに近づいて<b>パッシング</b>（ライトをチカッと光らせる合図）。3 つ数えて勝負が始まります', '<b>前に出て、引き離す</b>。離すほど相手の気力が減ります。すぐ後ろに付いてあおるのも効きます', '相手の気力が <b>0</b> になれば勝ち。壁に当たると自分の気力が減ります'];
/** いちばん近い地名。places=[名前,x,z][] */
export const placeAt = (places, x, z) => { let b = '', d = 1e18; for (const p of places || []) { const q = (p[1] - x) ** 2 + (p[2] - z) ** 2; if (q < d) { d = q; b = p[0]; } } return b; };

const MIN = '"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif CJK JP","Noto Serif JP",serif';
const CSS = `
.cr{--tail:#ff5340;--sod:#ffa24a;--foe:#ff6a55}
.cr .tn{font-family:${MIN};font-weight:800;letter-spacing:.05em;line-height:1.2;overflow-wrap:anywhere;word-break:auto-phrase}
.cr .money{margin-left:auto;font-size:1.25em;font-weight:600;color:var(--lamp);white-space:nowrap}.cr .money small{font-size:max(12px,.62em);color:var(--dim);font-weight:400;margin-right:.6em}
@media (max-width:560px){.cr .money small{display:none}}
/* ホームの入口：夜の道路の帯 */
.cr .bent{flex:none;display:grid;grid-template-columns:1fr auto;align-items:center;gap:0 1.4em;width:min(34em,100%);min-height:72px;margin:auto 0 1em;padding:.7em 1.3em!important;position:relative;overflow:hidden;background:linear-gradient(100deg,#2a0d10,#151119 55%,rgba(16,20,30,.86))!important;border-left:4px solid var(--tail)!important;transition:transform .18s cubic-bezier(.2,.8,.2,1)}
.cr .home .bent+.menu{margin-top:0}.cr .bent::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:linear-gradient(90deg,var(--tail),var(--sod) 60%,transparent)}
.cr .bent .tn{font-size:2em;display:block}.cr .bent small{display:block;font-size:max(13px,.86em);color:rgba(241,244,242,.82)}.cr .bent .rt{text-align:right;white-space:nowrap}.cr .bent .rt b{display:block;color:var(--lamp);font-size:1.1em}
.cr .bent:focus{box-shadow:0 0 0 2px var(--lamp);transform:translateX(.3em)}
/* 一覧 */
.cr .bvg{display:grid;grid-template-columns:minmax(15em,20em) minmax(0,1fr);gap:2.4em;flex:1;min-height:0;padding-top:.8em}.cr .bvr{display:flex;flex-direction:column;min-height:0;min-width:0}.cr .bvr>.pan{flex:1;min-height:0;padding:3px 6px 1em 3px}
/* 都市の切り替え */
.cr .cts{flex:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;margin:0 6px .8em 3px}.cr .cts button{min-height:max(46px,3em);padding:.2em .9em;display:flex;align-items:center;gap:.7em;background:rgba(241,244,242,.08);color:var(--dim);border-bottom:3px solid transparent;white-space:nowrap;text-align:left}.cr .cts .tn{font-size:1.3em}.cr .cts small{font-size:max(12px,.82em);margin-left:auto}.cr .cts .on{background:linear-gradient(100deg,#3a1216,#1c1720);color:#f1f4f2;border-bottom-color:var(--tail)}.cr .cts button:focus{box-shadow:0 0 0 2px var(--lamp)}
.cr .nw{flex:none;display:inline-block;color:var(--sod);border:1px solid var(--sod);border-radius:3px;padding:0 .45em;font-size:max(12px,.76em);line-height:1.6;font-weight:600}.cr .bent .nw{margin:.35em 0 .15em}.cr .tk{color:var(--dim);font-size:max(14px,.95em);margin:0 0 .9em}
.cr .myc{display:flex;flex-direction:column;gap:.8em;min-height:0;align-self:start}.cr .myc small{color:var(--dim);font-size:max(12px,.82em)}.cr .myc strong{display:flex;align-items:center;gap:.5em;font-size:1.35em;font-weight:600;line-height:1.25}.cr .sw{flex:none;width:.8em;height:.8em;border-radius:50%;box-shadow:0 0 0 1px rgba(241,244,242,.5)}
.cr .rec2{display:flex;gap:1.4em;font-size:max(14px,.95em)}.cr .rec2 b{font-size:1.5em;font-weight:600;margin-right:.15em}
.cr .how{list-style:none;padding:.9em 1.1em;display:grid;gap:.45em;background:rgba(255,162,74,.11);border-left:3px solid var(--sod);font-size:max(14px,.92em);line-height:1.5;counter-reset:h;margin-bottom:1em}.cr .how li{display:grid;grid-template-columns:1.5em 1fr;counter-increment:h}.cr .how li::before{content:counter(h);color:var(--sod);font-weight:700}.cr .how b{color:#ffd9ae}
.cr .rk{display:flex;align-items:baseline;gap:.8em;margin:1.2em 0 .5em;font-size:1em;font-weight:600}.cr .rk:first-child,.cr .how+.rk{margin-top:0}.cr .rk small{font-weight:400;font-size:max(12px,.84em);color:var(--dim)}.cr .rk::after{content:"";flex:1;height:1px;background:var(--line)}
.cr .rvs{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,20em),1fr));gap:.6em}
.cr .rv{display:grid;grid-template-columns:1fr auto;gap:.1em .8em;align-content:start;padding:.75em .9em .7em 1.1em!important;min-height:92px;background:rgba(24,28,38,.92)!important;border-left:4px solid var(--c,#888)!important;position:relative}
.cr .rv{scroll-margin:3.4em 0!important}.cr .rv:focus{box-shadow:0 0 0 2px var(--lamp);background:rgba(44,40,46,.96)!important}.cr .rv .yo{font-size:12px;color:var(--dim);letter-spacing:.08em}.cr .rv .tn{font-size:1.42em;grid-column:1/-1}.cr .rv .yo{grid-column:1}.cr .rv .bd{grid-column:2;grid-row:1}
.cr .rv .wh{grid-column:1/-1;font-size:max(13px,.86em);color:rgba(241,244,242,.8)}.cr .rv .sp{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:0 1.2em;font-size:max(13px,.88em);margin-top:.2em}.cr .rv .sp b{font-weight:600}.cr .rv .sp .pz{color:var(--lamp);margin-left:auto}
.cr .rv .qt{grid-column:1/-1;font-size:max(13px,.88em);color:#ffd9ae}
.cr .bd{font-size:12px;font-weight:600;padding:.1em .6em;white-space:nowrap;border:1px solid currentColor;border-radius:3px;align-self:start}.cr .bd.w{color:var(--good)}.cr .bd.n{color:#0a1016;background:var(--lamp);border-color:var(--lamp)}.cr .bd.l{color:var(--dim)}
.cr .rv.lk{opacity:.72;border-left-color:rgba(241,244,242,.25)!important;min-height:64px}.cr .rv.lk .tn{color:rgba(241,244,242,.75)}
.cr .rv.bt .tn{color:rgba(241,244,242,.78)}
/* 紹介カード */
.cr .rcd{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:2.6em;flex:1;min-height:0;align-items:center}.cr .rcd .pan{max-height:100%;min-height:0;padding-right:6px}
.cr .who{border-left:6px solid var(--c);padding:.2em 0 .2em 1.4em}.cr .who+.who{margin-top:1.4em}.cr .who .yo{font-size:max(13px,.95em);color:var(--dim);letter-spacing:.16em}.cr .who .tn{font-size:min(3.5em,9.4vw);display:block;margin:.05em 0 .15em}.cr .who.p2 .tn{font-size:2em}
.cr .who .ar{font-size:max(14px,1em)}.cr .who .q{font-size:max(14px,1.15em);color:#ffd9ae;margin:.7em 0}.cr .who .bio{font-size:max(14px,.95em);color:rgba(241,244,242,.82);max-width:34em}
.cr .chips{display:flex;flex-wrap:wrap;gap:.4em;margin-top:.7em}.cr .chips span{font-size:max(12px,.84em);padding:.15em .7em;background:rgba(241,244,242,.12);border-radius:3px}
.cr .spv{display:flex;flex-wrap:wrap;gap:.3em 2em;margin:.7em 0 0;font-size:max(14px,1em)}.cr .spv b{font-size:1.5em;font-weight:600}.cr .spv .pz b{color:var(--lamp)}
.cr .both{font-size:max(14px,.95em);color:#ffd9ae;font-weight:600;margin:.3em 0}.cr .scale{font-size:12px;color:var(--dim);margin-top:.7em}
.cr .rcd .go,.cr .gdt .go,.cr .bres .go{padding:0 1.4em!important}
/* ガレージ */
.cr .grg{display:flex;flex-direction:column;flex:1;min-height:0;gap:.9em;width:min(36em,54vw)}.cr .grg .tabs{margin:.2em 0 0}.cr .grg .gg2{display:flex;flex-direction:column;gap:.9em;flex:1;min-height:0}.cr .grg .pan{flex:0 1 auto;min-height:0}
.cr .pr{display:grid!important;grid-template-columns:8.4em 1fr auto;align-items:center;gap:.8em;width:100%;min-height:max(48px,2.9em);padding:.1em .7em .1em .9em!important;border-bottom:1px solid var(--line)!important;position:relative}.cr .pr:focus{background:rgba(241,244,242,.12)!important}.cr .pr.on{background:rgba(247,225,75,.14)!important}.cr .pr.on::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--lamp)}
.cr .pr .nm{font-weight:600;font-size:max(14px,1em)}.cr .pr .pc{font-size:max(13px,.92em);white-space:nowrap}.cr .pr .pc.no{color:var(--dim)}.cr .pr .pc{text-align:right;line-height:1.2}.cr .pr .pc small{display:block;font-size:12px;color:#ffb3a6}.cr .pr.car{grid-template-columns:1fr auto}
.cr .pips{display:flex;gap:4px;align-items:center}.cr .pips i{width:1.25em;height:8px;background:rgba(241,244,242,.2);transform:skewX(-18deg)}.cr .pips i.f{background:var(--lamp)}.cr .pips i.nx{background:none;box-shadow:inset 0 0 0 1.5px var(--lamp)}.cr .pips span{font-size:12px;color:var(--dim);margin-left:.5em;white-space:nowrap}
.cr .gdt{flex:none;background:rgba(14,18,26,.9);border-top:2px solid var(--sod);padding:1em 1.2em;display:grid;gap:.75em}.cr .gdt h3{font-size:1.15em;font-weight:600;display:flex;gap:.8em;align-items:baseline;flex-wrap:wrap}.cr .gdt h3 small{font-weight:400;color:var(--dim);font-size:max(13px,.8em)}.cr .gdt p{font-size:max(14px,.92em);color:rgba(241,244,242,.82)}
.cr .pw{display:grid;gap:.4em}.cr .pw div{display:grid;grid-template-columns:5em 1fr 6.4em;gap:.7em;align-items:center;font-size:max(13px,.9em)}.cr .pw i{display:block;height:8px;background:rgba(241,244,242,.16);position:relative;overflow:hidden}.cr .pw i::before,.cr .pw i::after{content:"";position:absolute;inset:0;transform-origin:0 0;transform:scaleX(var(--a))}.cr .pw i::after{background:${'#f1f4f2'};transform:scaleX(var(--m))}.cr .pw .up i::before{background:repeating-linear-gradient(115deg,var(--good) 0 5px,#2c8a60 5px 8px)}.cr .pw .dn i::before{background:repeating-linear-gradient(115deg,#ff9d90 0 5px,#8a3a30 5px 8px)}.cr .pw span:last-child{white-space:nowrap;text-align:right}.cr .pw .up span:last-child b{color:var(--good)}.cr .pw .dn span:last-child b{color:#ff9d90}.cr .pw span b{font-weight:600}
.cr .buy{display:flex;align-items:center;gap:1em;flex-wrap:wrap}.cr .buy .go.off{text-wrap:balance;white-space:normal;text-align:center;line-height:1.35;font-size:max(13px,.95em);letter-spacing:.02em}.cr .go.off{background:rgba(241,244,242,.1)!important;color:rgba(241,244,242,.75)!important}
.cr .clr{display:flex;align-items:center;gap:.4em}.cr .clr button{width:44px;height:44px;display:grid;place-items:center}.cr .clr button svg{width:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.cr .clr button:focus{background:var(--lamp);color:#0a1016;border-radius:50%}.cr .clr span{display:flex;align-items:center;gap:.5em;font-size:max(13px,.9em);min-width:9.4em;justify-content:center}.cr .clr em{font-style:normal}.cr .clr .sw{width:20px;height:20px}
/* 結果 */
.cr .bres{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:1.2em 3em;flex:1;min-height:0;align-items:center}.cr .bres .pan{min-height:0;max-height:100%}
.cr .wl{font-size:5.4em;line-height:1.1;display:block}.cr .win .wl{color:var(--lamp)}.cr .lose .wl{color:#aeb8c4}.cr .bres .q{font-size:max(14px,1.15em);color:#ffd9ae;margin:.3em 0 0;border-left:4px solid var(--c);padding-left:.9em}.cr .bres .q small{display:block;color:var(--dim);font-size:max(12px,.76em)}
.cr .left{font-size:max(14px,1.1em);margin-top:.2em}.cr .left b{color:var(--lamp)}
.cr dl.pz{display:grid;grid-template-columns:1fr auto;gap:.4em 1em;font-size:max(14px,1em);margin:0}.cr dl.pz dd{text-align:right}.cr dl.pz .t{border-top:1px solid var(--line);padding-top:.4em;font-weight:600;font-size:1.25em}.cr dl.pz dd.t{color:var(--lamp)}
.cr .unl{margin-top:1.2em;background:rgba(247,225,75,.12);border-left:3px solid var(--lamp);padding:.7em 1em;font-size:max(14px,.95em)}.cr .unl .tn{font-size:1.15em}
/* はじめの注意 */
.cr .note{margin:auto;max-width:34em;display:grid;gap:1.1em;padding:1.6em;background:rgba(14,18,26,.94);border-top:3px solid var(--sod)}.cr .note h2{font-size:1.4em;font-weight:600;line-height:1.5}.cr .note p{font-size:max(14px,1em)}
/* 走行中 */
.cr .bsy{display:none}.cr .hud.bt .bsy.on{display:block;font-size:max(13px,.95em);line-height:1.35;padding:.25em 1em .3em;background:rgba(var(--ink),.74);border-left:4px solid var(--foe);max-width:min(26em,64vw);text-align:left;text-wrap:balance;word-break:auto-phrase;animation:crin .2s}.cr .bsy small{display:block;font-size:12px;color:#ffc2b6}
.cr .hud>.fm{inset:0;z-index:0;pointer-events:none;overflow:hidden}.cr .fm>div{position:absolute;left:0;top:0;visibility:hidden;text-align:center;line-height:1.1;white-space:nowrap;will-change:transform;contain:layout style}.cr .fm>.on{visibility:visible}.cr .fm .q{display:block;font-size:max(12px,.86em);font-weight:700;padding:.18em .5em;background:rgba(var(--ink),.66);border-bottom:2px solid var(--foe)}.cr .fm .q b{display:inline-block;background:var(--foe);color:#0a1016;text-shadow:none;padding:0 .35em;margin-right:.35em}.cr .fm .q b:empty{display:none}.cr .fm .q i{font-style:normal;display:inline-block;min-width:3.6em;text-align:right}.cr .fm u{display:block;text-decoration:none;color:var(--foe);font-size:14px;line-height:1}
.cr .hud.bt .bq.miss{border-color:#ff9d90;color:#ffd0c8}
.cr .hud>.bh{display:none;grid-template-columns:1fr 8.6em 1fr;gap:0 1.2em;align-items:start;top:var(--t);left:50%;width:min(62em,64vw);transform:translateX(-50%)}.cr .hud.bt>.bh{display:grid}
.cr .bg{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.1em .6em;align-items:baseline}.cr .bg+.bg{margin-top:.55em}.cr .bg .nm{font-size:1.02em;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cr .bg .nm.tn{font-size:1.12em}.cr .bg .v{font-size:1.25em;font-weight:700;line-height:1.1}.cr .bg .v small{font-family:${'system-ui,sans-serif'};font-size:12px;font-weight:600;margin-right:.35em}
.cr .bg .br{grid-column:1/-1;height:16px;background:rgba(8,12,18,.72);transform:skewX(-20deg);position:relative;overflow:hidden;box-shadow:0 0 0 1.5px rgba(241,244,242,.55)}.cr .bg .br i,.cr .bg .br u{position:absolute;inset:2px;transform-origin:0 0;transform:scaleX(var(--v,1))}.cr .bg .br u{background:#fff;opacity:.8;transition:transform .5s .25s linear}.cr .bg .br i{background:linear-gradient(180deg,#fff3a0,#f7e14b 45%,#d9a916)}
.cr .bg.f .br i{background:linear-gradient(180deg,#ffb09f,#ff5a45 45%,#c92214)}.cr .bg.f .br i,.cr .bg.f .br u{transform-origin:100% 0}
.cr .bg.low .v{color:#ff9d90}.cr .bg.low .br{animation:crlow .5s steps(2) infinite}@keyframes crlow{50%{box-shadow:0 0 0 3px #ff5a45}}
.cr .bg.dr .br{animation:crsh .12s linear infinite}@keyframes crsh{0%{transform:skewX(-20deg) translate(0,0)}25%{transform:skewX(-20deg) translate(2px,-1px)}50%{transform:skewX(-20deg) translate(-2px,1px)}75%{transform:skewX(-20deg) translate(1px,1px)}}
.cr .bg.out{opacity:.6}.cr .bg.out .nm{text-decoration:line-through}
.cr .ld{text-align:center;line-height:1.15;font-weight:700}.cr .ld small{display:block;font-size:max(12px,.84em);font-weight:600}.cr .ld b{font-size:1.9em;white-space:nowrap}.cr .ld b span{font-size:.6em;margin-left:.1em}.cr .ld.a{color:var(--good)}.cr .ld.z{color:#ffb3a6}
.cr .hud>.bp{display:none;left:var(--l);top:var(--t);font-size:max(14px,1.15em);font-weight:600;align-items:center;gap:.45em;white-space:nowrap}.cr .hud.bt>.bp.on{display:flex}.cr .bp::before{content:"";width:.55em;height:.55em;border-radius:50%;border:2px solid var(--lamp);flex:none}
.cr .bq,.cr .bc{display:none}.cr .hud.bt .bq.on{display:block;font-size:max(14px,1.15em);font-weight:600;padding:.35em 1.2em;background:rgba(var(--ink),.72);max-width:min(30em,72vw);border-bottom:2px solid var(--line)}.cr .hud.bt .bq.hot{word-break:keep-all;overflow-wrap:anywhere;background:var(--lamp);color:#0a1016;text-shadow:none;border-color:#fff;animation:crhot .7s ease-in-out infinite alternate}@keyframes crhot{to{box-shadow:0 0 24px rgba(247,225,75,.7)}}
.cr .hud.bt .bc.on{display:block;font-size:7em;font-weight:800;line-height:1;color:var(--lamp);animation:crcnt .9s cubic-bezier(.2,.8,.2,1)}@keyframes crcnt{from{transform:scale(1.7);opacity:0}30%{opacity:1}}
.cr .hud.pad>.bh{left:var(--l);right:calc(var(--cr-sr,env(safe-area-inset-right,0px)) + 176px);width:auto;transform:none}.cr .hud.pad>.bp{top:calc(var(--t) + 6.4em)}
.cr .hud.ph>.bh{gap:0 10px;width:auto;transform:none}.cr .hud.ph .bg .nm,.cr .hud.ph .bg .nm.tn{font-size:13px}.cr .hud.ph .bg .v{font-size:16px}.cr .hud.ph .bg .br{height:11px}.cr .hud.ph .bg+.bg{margin-top:3px}.cr .hud.ph .ld b{font-size:20px}.cr .hud.ph>.bp{font-size:14px}
.cr .hud.ph.lnd>.bh{left:var(--l);right:calc(var(--cr-sr,env(safe-area-inset-right,0px)) + 168px);grid-template-columns:1fr 66px 1fr}.cr .hud.ph.lnd>.bp{top:calc(var(--t) + 40px)}
.cr .hud.ph.por>.bh{left:var(--l);right:var(--r);top:calc(var(--t) + 54px);grid-template-columns:1fr 1.25fr;gap:4px 14px}.cr .hud.ph .bg.f .v small,.cr .hud.ph .bg.out .v small{display:none}.cr .hud.ph.por .ld{grid-column:1;grid-row:2;text-align:left;display:flex;gap:.5em;align-items:baseline}.cr .hud.ph.por .bfs{grid-column:2;grid-row:1/3}.cr .hud.ph.por>.bp{height:44px;max-width:calc(100% - 190px)}
.cr .hud.ph .bc.on{font-size:64px}.cr .hud.ph .bq.on{max-width:min(56vw,340px);padding:.3em .9em;line-height:1.35}.cr .bq{text-wrap:balance;word-break:auto-phrase}.cr .hud.ph.por.bt .ctr{left:var(--l);right:82px;top:calc(var(--t) + 180px)}.cr .hud.ph.lnd.bt .bq.on{font-size:14px;max-width:62vw}.cr .hud.ph.por.bt .msg{padding:.1em .6em}.cr .hud.ph.por.bt .bq.on{max-width:100%;font-size:14px;padding:.4em .3em}.cr .hud.ph.por.bt .lamps{left:var(--l);transform:none;gap:3px}.cr .hud.ph.por.bt .lamps span{padding:.1em .4em}
@media (min-width:1000px) and (min-height:691px){.cr .hud.pc>.bh{width:min(56em,58vw)}}
@media (max-height:690px) and (orientation:landscape){.cr .grg{width:100%}.cr .grg .gg2{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:2em;align-items:start;grid-template-rows:minmax(0,1fr)}.cr .grg .pan{max-height:100%}.cr .gdt{max-height:100%;overflow-y:auto}.cr .garage::before{background:rgba(var(--ink),.8)!important}}
@media (max-height:520px){
 .cr .bent{min-height:56px;padding:.25em 1em!important;margin:auto 0 .3em;width:min(32em,100%)}.cr .bent .tn{font-size:1.45em}.cr .bvg{gap:1.2em;padding-top:.2em;grid-template-columns:minmax(0,13em) minmax(0,1fr)}.cr .myc{gap:.35em}.cr .myc .pw{gap:.1em}.cr .myc .pw div{grid-template-columns:4.6em 1fr 2em;gap:.4em}.cr .rk{margin:.6em 0 .3em}
 .cr .rcd{gap:1.4em}.cr .who .tn{font-size:2.1em}.cr .who.p2 .tn{font-size:1.4em}.cr .who{padding-left:.9em;border-left-width:4px}.cr .who+.who{margin-top:.7em}.cr .who .q{margin:.35em 0}.cr .chips,.cr .spv{margin-top:.35em}
 .cr .grg{gap:.3em}.cr .grg .tabs{margin:-44px 0 0 9em;width:max-content;border:0}.cr .grg .gdt p{display:none}.cr .grg .gg2{gap:1.2em}.cr .gdt{padding:.6em .8em;gap:.4em}.cr .pw{gap:.2em}.cr .wl{font-size:2.8em}.cr .bres{gap:.4em 1.6em}.cr .unl{margin-top:.5em;padding:.4em .8em}.cr .note{padding:1em 1.4em;gap:.6em;max-width:38em}.cr .pr{gap:.5em;grid-template-columns:7.4em 1fr auto}.cr .bres dl.pz{gap:.15em 1em}}
@media (max-width:700px) and (orientation:landscape){.cr .pr{grid-template-columns:5.6em 1fr auto;gap:.4em}.cr .pips i{width:.8em}.cr .pr .pips span{display:none}.cr .pw div{grid-template-columns:4.6em 1fr 5.6em;gap:.4em}.cr .bvg{grid-template-columns:minmax(0,11.6em) minmax(0,1fr)}.cr .rcd .row{grid-template-columns:4em 1fr}.cr .bres .btns .go,.cr .rcd .btns .go{flex:1 1 auto;padding:0 .7em!important}}
@media (max-width:600px) and (orientation:landscape){.cr .clr span{min-width:0}.cr .clr em{display:none}}
@media (orientation:portrait) and (max-width:900px){
 .cr .bent{width:100%;margin:auto 0 .8em;grid-template-columns:1fr}.cr .bent .rt{display:flex;gap:1em;align-items:baseline;text-align:left;margin-top:.2em}.cr .home .menu{margin-top:0}
 .cr .bvg{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:.8em}.cr .myc{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.2em 1em;align-items:center;width:100%;background:rgba(241,244,242,.07);padding:.6em .8em}.cr .myc .pw{display:none}.cr .myc .go{grid-column:2;grid-row:1/3;padding:0 1.1em!important}.cr .myc .rec2{grid-column:1}
 .cr .rcd,.cr .bres{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;gap:1em;align-items:end}.cr .rcd .pan,.cr .bres .pan{align-self:center}.cr .who .tn{font-size:min(2.6em,9vw)}.cr .wl{font-size:3.6em}
 .cr .bres{display:block;overflow-y:auto;margin-top:auto;flex:0 1 auto}.cr .bres .pan{overflow:visible;margin-top:1em}.cr .bres .btns .go{flex:1 1 26%;padding:0 .3em!important}
 .cr .grg{width:100%}.cr .grg .gg2{justify-content:space-between}.cr .garage::before{background:rgba(var(--ink),.82)!important}.cr .rcd .btns .go,.cr .buy .go{flex:1 1 auto}.cr .bres .btns .go.pri{flex-basis:100%}}
@media (max-width:440px){.cr .pr .pips span{display:none}.cr .pr{grid-template-columns:7em 1fr auto}.cr .pips i{width:1em}}
@media (max-width:360px){.cr .who .tn{font-size:1.7em}.cr .wl{font-size:2.8em!important}.cr .hd h2{font-size:1.2em}.cr .money{font-size:1.05em}.cr .pr{grid-template-columns:6.8em 1fr auto;gap:.4em;padding-left:.6em!important;padding-right:.3em!important}.cr .pips i{width:.6em;height:7px}.cr .pips{gap:3px}.cr .gdt{padding:.7em .8em;gap:.5em}.cr .grg .gdt p{display:none}.cr .grg{gap:.4em}.cr .grg .gg2{gap:.5em}.cr .bent{padding:.5em .9em!important}.cr .bent .tn{font-size:1.6em}.cr .home .bent+.menu button{font-size:1.3em}.cr .bent .rt b{font-size:14px}}
@media (prefers-reduced-motion:reduce){.cr .bg .br{animation:none!important}.cr .bg.dr .br{box-shadow:0 0 0 3px #ff9d90}.cr .bg.low .br{box-shadow:0 0 0 3px #ff5a45}.cr .bq.hot,.cr .bc.on{animation:none!important}}
`;

export function createBattleUI({ ui, root, cars = [], colors = [], rivals = [], garage, onAction = () => {}, career, places } = {}) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const act = (t, d = {}) => { try { onAction(t, d); } catch (e) { console.error(e); } };
  let C = career || garage.loadCareer(read(KEY_CAREER)), noteOk = !!read(KEY_NOTE), how = false;
  const save = () => { act('career', { career: C }); try { seen = localStorage.getItem(KEY_CAREER); } catch { /* 使えなくても遊べる */ } };
  // ほかのタブで進んでいたら、そちらを使う（古い中身で上書きしない）。保存が無い・使えない・こわれているときは、いまの物のまま
  let seen = null; try { seen = localStorage.getItem(KEY_CAREER); } catch { /* 同じ */ }
  const refresh = () => { let raw = null; try { raw = localStorage.getItem(KEY_CAREER); } catch { return false; } if (!raw || raw === seen) return false; const o = read(KEY_CAREER); seen = raw; if (!o || typeof o !== 'object' || Array.isArray(o)) return false; C = garage.loadCareer(o); return true; };
  const resync = () => { if (refresh() && (ui.screen === 'home' || ['battle', 'rival', 'garage'].includes(ui.screen))) ui.rerender(); };
  const onStore = (e) => { if (!e.key || e.key === KEY_CAREER) resync(); }, onShow = () => { if (!document.hidden) resync(); };
  window.addEventListener('storage', onStore); window.addEventListener('pageshow', onShow); document.addEventListener('visibilitychange', onShow);
  const carOf = (id) => cars.find((c) => c.id === id) || cars[0] || { id: '', name: '-', spec: {} };
  const rOf = (id) => rivals.find((r) => r.id === id);
  const hex = (c) => { const v = typeof c === 'number' ? colors[c]?.hex : c; return /^#[0-9a-f]{3,8}$/i.test(v || '') ? v : '#9aa5ad'; };
  // 相手の色は暗い色もあるので、縁の線に使うときは明るめに寄せる
  const edge = (c) => { const h = hex(c), f = h.length < 7 ? '#9aa5ad' : h; return 'rgb(' + [1, 3, 5].map((i) => Math.round(parseInt(f.slice(i, i + 2), 16) * .62 + 97)).join() + ')'; };
  const mine = (id = C.car) => C.owned[id] || { color: 0, tune: {} };
  const powerOf = (id, tune) => garage.power(garage.tuneSpec(carOf(id).spec, tune || mine(id).tune || {}));
  // 都市：段も一覧も都市ごと（お金・車・部品は共通）。相手がいる街だけを出す
  const cityOf = (r) => (COURSES[r?.city]?.city ? r.city : 'osaka'), CITIES = Object.keys(COURSES).filter((k) => COURSES[k].city && rivals.some((r) => cityOf(r) === k));
  let city = read(KEY_CITY), tokyoSeen = +read(KEY_TOKYO) || 0; if (!CITIES.includes(city)) city = CITIES[0] || 'osaka';
  const setCity = (c) => { if (c === city || !CITIES.includes(c)) return; city = c; try { localStorage.setItem(KEY_CITY, JSON.stringify(c)); } catch { /* 使えなくても遊べる */ } };
  const markSeen = (n) => { if (n <= tokyoSeen || !CITIES.includes('tokyo')) return; tokyoSeen = n; try { localStorage.setItem(KEY_TOKYO, String(n)); } catch { /* 同じ */ } };
  const list = (c = city) => (garage.nextRivals(C, c) || []).filter((e) => cityOf(e.rival) === c);
  const scale = (c) => { const o = COURSES[c]; return `<p class="scale">実際の${o.name.split('・')[1]}と同じ ${o.km.toFixed(1)} km。時速 60 km なら 1 周 約 ${Math.round(o.km)} 分</p>`; };
  const entry = (id) => list(cityOf(rOf(id))).find((e) => e.rival.id === id);
  const fought = () => (C.stats?.win || 0) + (C.stats?.lose || 0);
  const partner = (r) => (r?.partner ? rOf(r.partner) : null);
  // 賞金：同じ相手への 2 回目からは減る（garage.js の ECON.again。無ければそのまま）
  const prizeOf = (r) => [r, partner(r)].reduce((t, x) => { const a = garage.ECON?.again, n = C.beaten?.[x?.id] || 0; return t + (x ? x.prize * (a ? a[Math.min(n, a.length - 1)] : 1) : 0); }, 0);
  const money = () => `<span class="money n"><small>持っているお金</small>${yen(C.money)}</span>`;
  const howTo = () => `<ol class="how">${HOW.map((h) => `<li><span>${h}</span></li>`).join('')}</ol>`;
  const pw = (a, b) => `<div class="pw">${POWER.map(([k, n]) => { const x = clamp(a[k] || 0, 0, 100), y = b ? clamp(b[k] || 0, 0, 100) : x, d = Math.round(y) - Math.round(x), lo = Math.min(x, y), hi = Math.max(x, y); return `<div class="${d > 0 ? 'up' : d < 0 ? 'dn' : ''}"><span>${n}</span><i style="--m:${(lo / 100).toFixed(3)};--a:${(d ? hi / 100 : lo / 100).toFixed(3)}"></i><span class="n">${Math.round(x)}${b && d ? ` → <b>${Math.round(y)}</b>` : ''}</span></div>`; }).join('')}</div>`;

  // ==== 相手の一覧 ====
  // 「あと何人で開くか」：開いていないいちばん手前の段について数える
  const lockText = (rank) => { const all = list(); let k = rank; while (k > 2 && all.some((e) => e.rival.rank === k - 1 && e.locked)) k--; const n = (garage.ECON?.needWins?.[k] ?? 0) - all.filter((e) => e.rival.rank === k - 1 && e.beaten).length; return n > 0 ? `段 ${k - 1} で、あと ${n} 組たおすと${k < rank ? `段 ${k} が` : ''}開く` : '前の段の走り屋をたおすと開く'; };
  const frontLock = (all) => Math.min(...all.filter((e) => e.locked).map((e) => e.rival.rank));
  function battle() {
    const all = list(), me = carOf(C.car), next = suggest(all), front = frontLock(all); let h = '';
    for (let k = 1; k <= 5; k++) { const g = all.filter((e) => e.rival.rank === k); if (!g.length) continue; const done = g.filter((e) => e.beaten).length, locked = g.every((e) => e.locked);
      h += `<h3 class="rk">段 ${k}　${k === 4 && city === 'tokyo' ? '環状の幹部' : RANK[k]}<small>${locked ? (k === front ? lockText(k) : 'まだ先') : `${done} / ${g.length} 組たおした`}</small></h3><div class="rvs">${g.map((e) => { const r = e.rival;
        return e.locked ? `<button class="rv lk" data-f data-act="lock:${esc(r.id)}"><span class="yo">${esc(r.area)}</span><span class="bd l">まだ</span><span class="tn">${esc(r.name)}</span></button>`
          : `<button class="rv${e.beaten ? ' bt' : ''}" data-f ${e === next ? 'data-main' : ''} data-act="rv:${esc(r.id)}" style="--c:${edge(r.color)}"><span class="yo">${esc(r.yomi)}</span>${e.beaten ? '<span class="bd w">たおした</span>' : e.isNew ? '<span class="bd n">新しい</span>' : ''}<span class="tn">${esc(r.name)}</span><span class="wh">${esc(r.area)}　${esc(carOf(r.car).name)}${partner(r) ? '　2 台で来る' : ''}</span><span class="qt">「${esc(r.line?.meet)}」</span><span class="sp"><span>気力 <b class="n">${Math.round(r.spirit)}</b></span>${e.best > 0 ? `<span>最短 <b class="n">${sec(e.best)}</b></span>` : ''}<span class="pz">賞金 <b class="n">${yen(prizeOf(r))}</b></span></span></button>`; }).join('')}</div>`; }
    const st = C.stats || {};
    return `<div class="scr full bv"><div class="hd"><button class="bk" data-f data-act="back" aria-label="もどる">${ui.IC.back}</button><h2 class="tn">環状バトル</h2>${money()}</div><div class="bvg"><div class="myc"><small>自分の車</small><strong><i class="sw" style="background:${hex(mine().color)}"></i>${esc(me.name)}</strong>${pw(powerOf(C.car))}<div class="rec2 n"><span><b>${st.win || 0}</b>勝</span><span><b>${st.lose || 0}</b>敗</span></div><button class="go" data-f data-act="garage">ガレージ</button></div>
<div class="bvr">${cts()}<div class="pan">${city === 'tokyo' && !all.some((e) => e.beaten) ? '<p class="tk">東京は 2 車線で、トンネルやきついカーブがつづきます。大阪より少し手ごわい相手がそろっています。お金・車・部品は大阪と共通で、段は東京の 1 から始まります。<br><b>抜き方</b>：後ろに付くと、相手は片側へ寄ります。あいた側から抜きましょう（道をゆずらない相手もいます）。</p>' : ''}${all.some((e) => e.hard) ? '<p class="tk">大阪の主をたおしたあなたには、東京の全員が<b>本気</b>で来ます。</p>' : ''}${!fought() || how ? howTo() : ''}${h}<div class="btns" style="margin-top:1em;align-items:center">${fought() && !how ? '<button class="go" data-f data-act="how">遊び方を見る</button>' : ''}${OSM}</div>${scale(city)}</div></div></div>${ui.foot()}</div>`;
  }
  const cts = () => (CITIES.length < 2 ? '' : `<div class="cts" role="tablist" aria-label="走る街">${CITIES.map((c) => { const l = list(c); return `<button data-f data-act="city:${c}" role="tab" aria-selected="${c === city}" class="${c === city ? 'on' : ''}"><span class="tn">${COURSES[c].short}</span>${c === 'tokyo' && tokyoSeen < 2 && c !== city ? '<span class="nw">新しい道</span>' : `<small class="n">${l.filter((e) => e.beaten).length} / ${l.length} 組</small>`}</button>`; }).join('')}</div>`);
  const suggest = (all) => { const o = all.filter((e) => !e.locked); return o.find((e) => !e.beaten) || o[o.length - 1]; };

  // ==== 紹介カード ====
  const traits = (r) => { const t = r.traits || {}, o = []; if (t.straight >= .25) o.push('直線がとくい'); if (t.straight <= -.25) o.push('直線はにがて'); if (t.corner >= .25) o.push('カーブがとくい'); if (t.corner <= -.25) o.push('カーブはにがて'); if (t.nerve >= .25) o.push('あわてない'); if (t.nerve <= -.25) o.push('後ろにつかれるとあせる'); return o; };
  const who = (r, sub) => `<div class="who${sub ? ' p2' : ''}" style="--c:${edge(r.color)}"><div class="yo">${esc(r.yomi)}</div><strong class="tn">${esc(r.name)}</strong><div class="ar">${esc(r.area)}　／　${esc(carOf(r.car).name)}</div>${sub ? '' : `<p class="q">「${esc(r.line?.meet)}」</p><p class="bio">${esc(r.bio)}</p>`}${sub && r.hint ? `<p class="bio">${esc(r.hint)}</p>` : ''}<div class="chips">${entry(r.id)?.hard ? '<span><b>本気</b>（前より速い）</span>' : ''}${traits(r).map((t) => `<span>${t}</span>`).join('')}</div></div>`;
  function rival(d) {
    const r = rOf(d.id) || rivals[0], p = partner(r), ch = ui.choice; if (!d.env) d.env = { time: 'night', weather: 'dry' }; env = d.env; cardId = r.id; setCity(cityOf(r));
    const seg = (key, label, o) => `<div class="row"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${o.map(([v, n]) => `<button data-f data-act="env:${key}:${v}" class="${env[key] === v ? 'on' : ''}" aria-pressed="${env[key] === v}">${n}</button>`).join('')}</div></div>`;
    return `<div class="scr full rvw"><div class="hd"><button class="bk" data-f data-act="back" aria-label="もどる">${ui.IC.back}</button><h2>${p ? '相手は 2 台' : r.boss ? '環状の主' : '相手'}</h2>${money()}</div><div class="rcd"><div class="pan">${who(r)}${p ? who(p, 1) : ''}${scale(cityOf(r))}</div>
<div><div class="spv"><span>気力 <b class="n">${Math.round(r.spirit)}${p ? ' ＋ ' + Math.round(p.spirit) : ''}</b></span><span class="pz">賞金 <b class="n">${yen(prizeOf(r))}</b></span></div>${p ? '<p class="both">2 台とも気力を 0 にすれば勝ち</p>' : ''}${seg('time', '時間帯', [['night', '夜'], ['sunset', '夕'], ['day', '昼']])}${seg('weather', '天気', [['dry', '晴れ'], ['wet', '雨']])}<div class="act btns"><button class="go pri wide" data-f data-main data-act="fight">勝負に行く</button><button class="go" data-f data-act="garage">ガレージ</button></div></div></div></div>`;
  }
  let env = { time: 'night', weather: 'dry' }, cardId = '';

  // ==== ガレージ ====
  const gar = { tab: 'part', part: '', car: '', color: 0, back: { s: 'battle' } };
  const need = (price) => Math.max(0, price - C.money);
  const partOf = (id) => garage.PARTS.find((p) => p.id === id) || garage.PARTS[0];
  function detail() {
    if (gar.tab === 'part') { const p = partOf(gar.part), lv = mine().tune?.[p.id] || 0, mx = lv >= p.max, price = mx ? 0 : p.price(lv + 1), now = powerOf(C.car), aft = mx ? null : powerOf(C.car, { ...mine().tune, [p.id]: lv + 1 }), n = need(price);
      return `<h3>${esc(p.name)}<small>${mx ? `${lv} 段（最大）` : `${lv} 段 → ${lv + 1} 段`}</small></h3><p>${esc(p.desc)}</p>${pw(now, aft)}<div class="buy">${mx ? '<button class="go off" data-f data-main data-act="nop" aria-disabled="true">これ以上は強くできません</button>' : n ? `<button class="go off" data-f data-main data-act="poor" aria-disabled="true">お金が あと ${yen(n)} 足りません</button>` : `<button class="go pri" data-f data-main data-act="buy">強くする　${yen(price)}</button>`}</div>`; }
    const c = carOf(gar.car), own = C.owned[c.id], use = C.car === c.id, price = garage.CAR_PRICE[c.id] || 0, n = need(price), col = own ? own.color : gar.color;
    return `<h3>${esc(c.name)}<small>${esc(c.maker || '')}</small></h3><p>${esc(c.desc || '')}</p>${pw(powerOf(C.car), use ? null : powerOf(c.id, own ? own.tune : {}))}<div class="buy"><div class="clr"><button data-f data-act="col:-1" aria-label="前の色">${ui.IC.prev}</button><span><i class="sw" style="background:${hex(col)}"></i><em>${esc(colors[col]?.name || '')}</em></span><button data-f data-act="col:1" aria-label="次の色">${ui.IC.next}</button></div>${use ? '<button class="go off" data-f data-main data-act="nop" aria-disabled="true">いま乗っています</button>' : own ? '<button class="go pri" data-f data-main data-act="ride">この車に乗る</button>' : n ? `<button class="go off" data-f data-main data-act="poor" aria-disabled="true">お金が あと ${yen(n)} 足りません</button>` : `<button class="go pri" data-f data-main data-act="buyCar">買う　${yen(price)}</button>`}</div>`;
  }
  function rows() {
    if (gar.tab === 'part') return garage.PARTS.map((p) => { const lv = mine().tune?.[p.id] || 0, mx = lv >= p.max, price = mx ? 0 : p.price(lv + 1); return `<button class="pr${p.id === gar.part ? ' on' : ''}" data-f data-sel="${p.id}" data-act="sel:${p.id}" aria-pressed="${p.id === gar.part}"><span class="nm">${esc(p.name)}</span><span class="pips">${Array.from({ length: p.max }, (_, i) => `<i class="${i < lv ? 'f' : i === lv ? 'nx' : ''}"></i>`).join('')}<span class="n">${lv}/${p.max}</span></span><span class="pc n${mx || need(price) ? ' no' : ''}">${mx ? '最大' : yen(price)}${!mx && need(price) ? '<small>不足</small>' : ''}</span></button>`; }).join('');
    return cars.map((c) => { const own = C.owned[c.id], price = garage.CAR_PRICE[c.id] || 0; return `<button class="pr car${c.id === gar.car ? ' on' : ''}" data-f data-sel="${c.id}" data-act="sel:${c.id}" aria-pressed="${c.id === gar.car}"><span class="nm">${esc(c.name)}</span><span class="pc n${!own && need(price) ? ' no' : ''}">${C.car === c.id ? 'いま乗っている' : own ? '持っている' : yen(price)}${!own && need(price) ? '<small>不足</small>' : ''}</span></button>`; }).join('');
  }
  function garageV(d) {
    if (d.tab) { gar.tab = d.tab; delete d.tab; } if (!garage.PARTS.some((p) => p.id === gar.part)) gar.part = garage.PARTS[0].id; if (!cars.some((c) => c.id === gar.car)) gar.car = C.car;
    return `<div class="scr garage"><div class="hd"><button class="bk" data-f data-act="back" aria-label="もどる">${ui.IC.back}</button><h2>ガレージ</h2>${money()}</div><div class="grg"><div class="tabs" role="tablist">${[['part', '部品'], ['car', '車']].map(([k, n]) => `<button data-f data-act="tab:${k}" role="tab" aria-selected="${k === gar.tab}" class="${k === gar.tab ? 'on' : ''}">${n}</button>`).join('')}</div><div class="gg2"><div class="pan">${rows()}</div><div class="gdt">${detail()}</div></div></div></div>`;
  }
  const pvw = () => { const id = gar.tab === 'car' ? carOf(gar.car).id : C.car, color = C.owned[id]?.color ?? gar.color; act('preview', { car: id, color, carDef: carOf(id), colorDef: colors[color] }); };
  // 行を選ぶ（中身だけ描き直す。焦点はそのまま）
  function select(id) { const k = gar.tab === 'part' ? 'part' : 'car'; if (gar[k] === id) return; gar[k] = id; const E = ui.el; E.querySelector('.gdt').innerHTML = detail(); E.querySelectorAll('[data-sel]').forEach((b) => { const on = b.dataset.sel === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); if (k === 'car') pvw(); }

  // ==== 結果 ====
  // 負けたとき：いまのお金で買えるいちばん高い部品。無ければ、いちばん安い部品と足りない額
  const advice = () => { const o = garage.PARTS.map((p) => { const lv = mine().tune?.[p.id] || 0; return lv < p.max ? { p, y: p.price(lv + 1) } : null; }).filter(Boolean).sort((a, b) => a.y - b.y), can = o.filter((x) => x.y <= C.money).pop(); return can ? { ...can, can: 1 } : o[0]; };
  function battleResult(d) {
    const rs = (d.rivals || []).map(rOf).filter(Boolean), r = rs[0] || {}, s = d.result || {}, first = (s.first === true || s.first > 0), fb = typeof s.first === 'number' ? s.first : 0, un = (s.unlocked || []).map(rOf).filter(Boolean), nx = suggest(list(cityOf(r))), ad = d.win ? null : advice(), gm1 = ad?.can;
    const btn = (a, n, m) => `<button class="go${m ? ' pri' : ''}" data-f ${m ? 'data-main' : ''} data-act="${a}">${n}</button>`, again = (m) => btn('again', 'もう一度', m), grg = (m) => btn('garage', 'ガレージ', m);
    const line = (n, v) => (v > 0 ? `<dt>${n}</dt><dd class="n">＋ ${yen(v)}</dd>` : '');
    return `<div class="scr full ${d.win ? 'win' : 'lose'}"><div class="hd"><h2 style="white-space:normal">${rs.map((x) => `<span class="tn">${esc(x.name)}</span>`).join('・')}　との勝負</h2></div><div class="bres"><div><strong class="wl tn">${d.win ? 'ぶっちぎり' : '気力切れ'}</strong><p>${d.win ? 'あなたの勝ちです。' + (first ? 'この相手には、はじめての勝ち！' : '') : 'あなたの負けです。お金は減りません。'}</p>${!d.win && d.foeLeft > 0 ? `<p class="left">相手の気力 <b class="n">あと ${Math.ceil(d.foeLeft)}</b>${d.foeLeft <= rs.reduce((t, x) => t + (x.spirit || 0), 0) * .35 ? '　おしい！' : ''}</p>` : ''}${s.record?.old > 0 ? `<p class="left">自己最短！ <b class="n">${sec(s.record.old)} → ${sec(s.record.time)}</b></p>` : ''}<p class="q" style="--c:${edge(r.color)}">「${esc(d.win ? r.line?.lose : r.line?.win)}」<small>${esc(r.name)}</small></p></div>
<div class="pan"><dl class="pz">${line(d.win ? '賞金' : '参加のお礼', s.prize)}${line('大差・早さのごほうび', s.bonus)}${line('はじめて勝ったごほうび', fb)}<dt class="t">もらったお金</dt><dd class="n t">${yen(s.total)}</dd><dt>持っているお金</dt><dd class="n">${yen(C.money)}</dd>${d.time > 0 ? `<dt>勝負の時間</dt><dd class="n">${sec(d.time)}</dd>` : ''}${s.best > 0 ? `<dt>この相手の最短</dt><dd class="n">${sec(s.best)}</dd>` : ''}${d.best > 0 ? `<dt>いちばん離した距離</dt><dd class="n">${Math.round(d.best)} m</dd>` : ''}</dl>${d.win && first && r.id === 'nushi' && CITIES.includes('tokyo') ? '<div class="unl">東京の走り屋が、<b>本気</b>になりました。<br>一覧の［東京］で待っています。</div>' : ''}${un.length ? `<div class="unl">新しい相手があらわれた<br>${un.slice(0, 4).map((x) => `<span class="tn">${esc(x.name)}</span>`).join('、')}${un.length > 4 ? `　ほか ${un.length - 4} 人` : ''}</div>` : ''}${ad ? `<div class="unl">${gm1 ? `<b>${esc(ad.p.name)}（${yen(ad.y)}）</b>が買えます` : `あと ${yen(ad.y - C.money)}で <b>${esc(ad.p.name)}</b> が買えます。負けても少しずつたまります`}</div>` : ''}</div></div>
<div class="bres" style="display:block;flex:none"><div class="act btns">${d.win && nx ? `<button class="go pri" data-f data-main data-act="rv:${esc(nx.rival.id)}">次の相手</button>${again()}${grg()}` : gm1 ? grg(1) + again() : again(1) + grg()}<button class="go" data-f data-act="battle">一覧</button></div></div></div>`;
  }
  // ==== はじめの注意（B8） ====
  const battleNote = () => `<div class="scr full"><div class="note"><h2>はじめに</h2><p>このゲームの道は、本物の地図をもとにした作り物です。実際の道路では交通ルールを守り、安全に運転してください。</p><p style="color:var(--dim)">出てくる車・人物・通り名は、すべて架空のものです。</p>${OSM}<div class="btns"><button class="go pri" data-f data-main data-act="noteOk">わかりました</button></div></div></div>`;

  // ==== ui.js へ足す ====
  let noteNext = null;
  const withNote = (fn) => { if (noteOk) return fn(); noteNext = fn; ui.show('battleNote', {}); };
  const goBack = (b) => ui.show(b.s, b.d);
  // 街を替える：一覧を描き直して上から見せる。焦点は押した街に残す（いまの街なら、相手の一覧の上へ戻るだけ）
  const toCity = (c) => { if (c !== city) { setCity(c); ui.sfx('uiMove'); ui.rerender(); const p = ui.el.querySelector('.bv .pan'); if (p) p.scrollTop = 0; markSeen(c === 'tokyo' ? 2 : 1); } ui.focus(ui.el.querySelector(`[data-act="city:${city}"]`)); };
  const X = {
    views: { battle, rival, garage: garageV, battleResult, battleNote },
    home: () => { const two = CITIES.length > 1, all = CITIES.flatMap((c) => list(c)), n = all.filter((e) => e.beaten).length; return `<button class="bent" data-f data-act="battle" data-hint="通り名を持つ走り屋と、気力をけずり合う勝負です。勝つと賞金で車を強くできます。"><span><strong class="tn">環状バトル</strong><small>${two ? '夜の大阪と東京で' : '夜の大阪で'}、走り屋を引き離せ</small>${two && !tokyoSeen ? '<span class="nw">新しい道　東京・都心環状線</span>' : ''}</span><span class="rt n"><b>${yen(C.money)}</b><small>${fought() ? `${n} / ${all.length} 組たおした` : 'はじめての勝負へ'}</small></span></button>`; },
    shown: (s) => { if (s === 'battle') markSeen(city === 'tokyo' ? 2 : 1); if (s === 'battle' && !fought()) { const p = ui.el.querySelector('.bv .pan'); if (p) p.scrollTop = 0; } if (s === 'garage') pvw(); if (s === 'rival') act('env', { ...env, wet: env.weather === 'wet' ? 1 : 0 }); },
    onNav: (n) => { if (ui.screen === 'garage' && n.dataset.sel) select(n.dataset.sel); },
    tab: (d, s) => { if (s === 'battle' && CITIES.length > 1) { toCity(CITIES[(CITIES.indexOf(city) + d + CITIES.length) % CITIES.length]); return true; } if (s !== 'garage') return false; gar.tab = gar.tab === 'part' ? 'car' : 'part'; ui.sfx('uiMove'); ui.rerender(); ui.focus(ui.el.querySelector('[data-sel].on')); pvw(); return true; },
    back: (s) => {
      if (!X.views[s]) return false; if (s === 'battleResult') return true; ui.sfx('uiBack');
      if (s === 'garage') goBack(gar.back); else if (s === 'rival') ui.show('battle'); else if (s === 'battleNote') { noteNext = null; ui.show('home'); } else ui.show('home'); return true;
    },
    run: (a, node) => {
      const s = ui.screen, [k, v, w] = a.split(':');
      if (a === 'start' && COURSES[ui.choice.course]?.city && !noteOk) { withNote(() => { ui.show('setup'); ui.el.querySelector('[data-act=start]')?.click(); }); return true; }
      if (a === 'battle') { ui.sfx('uiOk'); withNote(() => ui.show('battle')); return true; }
      if (a === 'garage') { ui.sfx('uiOk'); gar.back = s === 'rival' ? { s, d: { id: cardId, env } } : s === 'battleResult' ? { s, d: resData } : { s: 'battle' }; if (s === 'battleResult' && !resData?.win) gar.part = advice()?.p.id || gar.part; ui.show('garage', { tab: 'part' }); return true; }
      if (!X.views[s]) return false;
      if (a === 'noteOk') { noteOk = true; try { localStorage.setItem(KEY_NOTE, '1'); } catch { /* 使えなくても遊べる */ } ui.sfx('uiOk'); const f = noteNext || (() => ui.show('home')); noteNext = null; f(); return true; }
      if (a === 'how') { how = true; ui.sfx('uiOk'); ui.show('battle'); const p = ui.el.querySelector('.bv .pan'); if (p) p.scrollTop = 0; return true; }
      if (k === 'lock') { ui.sfx('uiNo'); const e = entry(v); const f = frontLock(list()); ui.toast(e ? (e.rival.rank > f ? 'まだ先の相手です。' : '') + lockText(f) : 'まだ勝負できません'); return true; }
      if (k === 'city') { toCity(v); return true; }
      if (k === 'rv') { ui.sfx('uiOk'); ui.show('rival', { id: v, env }); return true; }
      if (k === 'env') { if (env[v] === w) return true; env = { ...env, [v]: w }; const b = [...ui.el.querySelectorAll(`[data-act^="env:${v}:"]`)]; b.forEach((x) => { const on = x === node; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); ui.sfx('uiMove'); act('env', { ...env, wet: env.weather === 'wet' ? 1 : 0 }); return true; }
      if (a === 'fight') { const r = rOf(cardId), p = partner(r), m = mine(); ui.sfx('uiStart'); ui.goCourse(cityOf(r)); done = null; act('battleStart', { rivals: p ? [r.id, p.id] : [r.id], ...env, wet: env.weather === 'wet' ? 1 : 0, car: C.car, color: m.color, tune: { ...m.tune }, course: cityOf(r) }); return true; }
      if (a === 'again') { ui.sfx('uiStart'); ui.goCourse(cityOf(rOf(resData?.rivals?.[0]))); done = null; act('battleAgain'); return true; }
      if (k === 'tab') { if (v !== gar.tab) { gar.tab = v; ui.sfx('uiMove'); ui.rerender(); ui.focus(ui.el.querySelector(`[data-act="tab:${v}"]`)); pvw(); } return true; }
      if (k === 'sel') { ui.sfx('uiMove'); select(v); if (node.matches(':focus') && !ui.el.classList.contains('touch')) ui.focus(ui.el.querySelector('.gdt [data-main]')); return true; }
      if (a === 'poor') { ui.sfx('uiNo'); ui.toast('お金が足りません。勝負に勝つと賞金がもらえます'); return true; }
      if (a === 'nop') { ui.sfx('uiNo'); return true; }
      if (a === 'buy' || a === 'buyCar' || a === 'ride') {
        const lv0 = mine().tune?.[gar.part], car0 = C.car; if (refresh() && a === 'buy' && (C.car !== car0 || mine().tune?.[gar.part] !== lv0)) { ui.sfx('uiNo'); redraw(); ui.toast('ほかの画面で変わっていたので、読み直しました'); return true; }   // 見ていた値段とちがう物は買わない
        const p = partOf(gar.part), c = carOf(gar.car), r = a === 'buy' ? garage.buyPart(C, p.id) : a === 'ride' ? garage.selectCar(C, c.id) : garage.buyCar(C, c.id, gar.color);
        if (!r?.ok) { ui.sfx('uiNo'); ui.toast(r?.reason === 'max' ? 'これ以上は強くできません' : 'お金が足りません'); return true; }
        if (a === 'buyCar') garage.selectCar(C, c.id); ui.sfx(a === 'ride' ? 'uiOk' : 'uiStart'); save(); redraw(); pvw(); return true;
      }
      if (k === 'col') { refresh(); const id = carOf(gar.car).id, o = C.owned[id], n = colors.length || 1; if (o) { o.color = ((o.color | 0) + +v + n) % n; save(); } else gar.color = (gar.color + +v + n) % n; ui.sfx('uiMove'); redraw(`[data-act="col:${v}"]`); pvw(); return true; }
      return false;
    },
  };
  let resData = null, done = null;
  const redraw = (f = '.gdt [data-main]') => { ui.rerender(); ui.focus(ui.el.querySelector(f)); };
  ui.extend(X);

  // ==== 走行中の表示 ====
  const H = ui.hudEl, B = document.createElement('div'); B.className = 'bh'; B.innerHTML = '<div class="bms"></div><div class="ld"><small></small><b class="n"></b></div><div class="bfs"></div>'; H.appendChild(B);
  const P = document.createElement('div'); P.className = 'bp'; H.appendChild(P);
  const ctr = H.querySelector('.ctr'), Q = document.createElement('div'), N = document.createElement('div'); Q.className = 'bq'; Q.setAttribute('role', 'status'); N.className = 'bc n'; const Y = document.createElement('div'); Y.className = 'bsy'; Y.setAttribute('role', 'status'); Y.innerHTML = '<small></small><span></span>'; ctr.prepend(Y, Q, N); let sayT = 0;
  // 相手のひとこと（抜かれた・気力が半分）。気力の表示のすぐ下に 2.5 秒
  const say = (name, text) => { setT(Y.children[0], name); setT(Y.children[1], `「${text}」`); cls(Y, 'on', true); wallAt = -1e9; clearTimeout(sayT); sayT = setTimeout(() => cls(Y, 'on', false), 2500); };
  const ldS = B.querySelector('.ld small'), ldB = B.querySelector('.ld b'), LD = B.querySelector('.ld');
  const mk = (f) => { const n = document.createElement('div'); n.className = 'bg' + (f ? ' f' : ''); n.innerHTML = '<span class="nm"></span><span class="v n"><small></small><span></span></span><div class="br"><u></u><i></i></div>'; B.querySelector(f ? '.bfs' : '.bms').appendChild(n); return { n, nm: n.children[0], tag: n.querySelector('small'), v: n.querySelector('.v span'), br: n.children[2], val: -1, at: -1e9 }; };
  const setT = (n, v) => { if (n._t !== v) { n._t = v; n.textContent = v; } }, cls = (n, c, b) => { b = !!b; const k = '_c' + c; if (n[k] !== b) { n[k] = b; n.classList.toggle(c, b); } };
  const gm = mk(0); let gf = [], on = false, cnt0 = 0, cntN = -1, now = 0, hitAt = [];
  setT(gm.nm, 'あなた');
  function gauge(g, o) { const max = o.max || 1, s = clamp(o.spirit || 0, 0, max), r = Math.round(s / max * 500) / 500; if (g.val >= 0 && s < g.val - 1e-4) g.at = now; g.val = s; if (g._r !== r) { g._r = r; g.br.style.setProperty('--v', r); } setT(g.v, String(Math.ceil(s))); const low = s > 0 && s / max < .25, out = !!o.out || s <= 0; cls(g.n, 'low', low); cls(g.n, 'out', out); cls(g.n, 'dr', !out && now - g.at < 220); setT(g.tag, out ? '気力切れ' : low ? 'ピンチ' : ''); }
  // 相手の車の上の ▼ と短い名前。transform だけで動かす。上の表示・指のボタン・合図にかかるときは隠す（場所は 0.3 秒ごとに測る）
  const F = document.createElement('div'); F.className = 'fm'; F.setAttribute('aria-hidden', 'true'); H.prepend(F);
  const short = (n) => { const w = rivals.find((x) => x.name === n)?.short; if (w) return w; const k = String(n).lastIndexOf('の'); return k > 0 && n.length - k > 2 ? n.slice(k + 1) : String(n); };
  let marks = [], walls = [], wallAt = -1e9, VW = 0, VH = 0;
  const measure = () => { wallAt = now; const o = F.getBoundingClientRect(); VW = o.width; VH = o.height; walls = []; for (const e of root.querySelectorAll('.crt.on .b,.bh .bms,.bh .bfs,.bh .ld,.hud .bp.on,.hud .map,.hud .gg,.hud .lamps .on,.ctr .bq.on,.ctr .bsy.on,.ctr .bc.on,.ctr .msg.on,.ctr .ww.on,.ctr .toasts>div')) { const q = e.getBoundingClientRect(); if (q.width) walls.push([q.left - o.left - 3, q.top - o.top - 3, q.right - o.left + 3, q.bottom - o.top + 3]); } for (const m of marks) { m.w = m.n.offsetWidth; m.h = m.n.offsetHeight; } };
  function mark(foes) {
    while (marks.length > foes.length) marks.pop().n.remove(); while (marks.length < foes.length) { const n = document.createElement('div'); n.innerHTML = '<span class="q"><b></b><span></span><i class="n"></i></span><u>▼</u>'; F.appendChild(n); marks.push({ n, no: n.querySelector('b'), nm: n.querySelector('.q span'), d: n.querySelector('i'), w: 0, h: 0 }); wallAt = -1e9; }
    let any = false; foes.forEach((f, i) => { const m = marks[i], t = short(f.rival?.name || '相手'); if (m.nm._t !== t) { setT(m.nm, t); wallAt = -1e9; } const no = foes.length > 1 ? String(i + 1) : ''; if (m.no._t !== no) { setT(m.no, no); wallAt = -1e9; } if (f.sx != null && f.sy != null && !f.out) any = true; });
    if (any && now - wallAt > 300) measure();
    const put = []; foes.forEach((f, i) => { const m = marks[i]; let ok = f.sx != null && f.sy != null && !f.out && Number.isFinite(f.sx + f.sy); if (ok) { const x = f.sx - m.w / 2, y = f.sy - m.h, b = [x, y, x + m.w, y + m.h], hit = (q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]; ok = x >= 0 && y >= 0 && b[2] <= VW && b[3] <= VH && !walls.some(hit) && !put.some(hit); if (ok) { put.push(b); setT(m.d, f.dist != null ? Math.round(f.dist) + ' m' : ''); m.n.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; } } cls(m.n, 'on', ok); });
  }
  let missT = -1e9, cueK = ''; const onMiss = () => { missT = performance.now(); }; window.addEventListener('circuit:passing-miss', onMiss);
  const HINT = { key: '（F キー）', pad: '（X ボタン）', touch: '' };
  const hud = {
    show(b) { on = !!b; ui.hud.setBattle(on); cnt0 = 0; cntN = -1; gm.val = -1; for (const g of gf) g.val = -1; cls(N, 'on', false); cls(Q, 'on', false); cls(Y, 'on', false); clearTimeout(sayT); },
    update(d) {
      if (!on || !d) return; now = performance.now(); const foes = d.foes || [];
      if (gf.length !== foes.length) { for (const g of gf) g.n.remove(); gf = foes.map(() => mk(1)); for (const g of gf) g.nm.classList.add('tn'); }
      gauge(gm, d.me || {}); foes.forEach((f, i) => { setT(gf[i].nm, (foes.length > 1 ? `${i + 1} ` : '') + (Math.min(innerWidth, innerHeight) < 360 ? short(f.rival?.name || '相手') : f.rival?.name || '相手')); gauge(gf[i], f); });
      // 差：勝負の前は相手までの道のり、勝負の間は前か後ろか
      const ph = d.phase, alive = foes.filter((f) => !f.out); let a = '', m = 0, k = '', back = false;
      if (ph === 'cruise' || ph === 'ready') { const g = alive.length ? alive.reduce((p, f) => (Math.abs(f.gap) < Math.abs(p.gap) ? f : p)) : null; m = g ? Math.round(g.gap) : 0; back = m < 0; a = m >= 0 ? '相手まで' : '相手は後ろ'; m = Math.abs(m); }
      else { m = Math.round(d.lead || 0); k = m > 0 ? 'a' : m < 0 ? 'z' : ''; a = m > 0 ? '▲ 前' : m < 0 ? '▼ 後ろ' : 'ならんだ'; m = Math.abs(m); }
      setT(ldS, a); if (ldB._m !== m) { ldB._m = m; ldB.innerHTML = m + '<span>m</span>'; } cls(LD, 'a', k === 'a'); cls(LD, 'z', k === 'z');
      const pl = d.place ?? (places && d.x != null ? placeAt(typeof places === 'function' ? places() : places, d.x, d.z) : ''); setT(P, pl || ''); cls(P, 'on', !!pl);
      // パッシングの合図
      const can = ph === 'cruise' && d.canPass != null && d.canPass >= 0; cls(Q, 'hot', can); if (ph !== 'cruise') cls(Q, 'miss', false); const wait = ph === 'ready' && d.count === 0; cls(Q, 'on', ph === 'cruise' || wait); if (wait) setT(Q, '相手のすぐ後ろにならびます。まっすぐ走って');
      if (ph === 'cruise') { const miss = !can && !back && now - missT < 2000; cls(Q, 'miss', miss); setT(Q, can ? (ui.settings.passAuto ? 'いまだ！ 自動でパッシングします' : d.device === 'touch' ? 'いまだ！右の［パッシング］を押す' : `いまだ、パッシング！${HINT[d.device] ?? ''}`) : back ? '相手を追いこしました。ゆっくり走って待とう' : miss ? 'まだ遠い。60 m まで近づこう' : '前の車に近づこう（60 m まで）'); }
      { const k = Q._t + (Q._con ? 1 : 0) + ph; if (k !== cueK) { cueK = k; wallAt = -1e9; } } mark(foes);
      // 3・2・1
      let c = -1; if (ph === 'ready') { if (!cnt0) cnt0 = now; c = Math.ceil(d.count ?? Math.max(.1, 3 - (now - cnt0) / 1000)); c = c > 0 ? Math.min(c, 3) : -1; } else cnt0 = 0;
      if (c !== cntN) { cntN = c; N.classList.remove('on'); N._con = false; if (c > 0) { N.textContent = c; void N.offsetWidth; cls(N, 'on', true); } }
    },
    event(e, S) {
      if (!on || !e) return; const nm = (i) => S?.foes?.[i]?.rival?.name || '相手';
      if (e.type === 'say') { if (e.text) say(short(nm(e.foe)), e.text); }
      else if (e.type === 'go') ui.message('勝負！', '', 'go', 1000);
      else if (e.type === 'foeout') { if (S?.foes?.some((f) => !f.out)) ui.message('気力切れ！', `${nm(e.foe)}。のこり 1 台`, 'good', 1800); }
      else if (e.type === 'win') ui.message('ぶっちぎり！', '相手の気力が 0 になりました', 'good', 3200);
      else if (e.type === 'lose') ui.message('気力切れ', 'あなたの気力が 0 になりました', 'bad', 3200);
      else if (e.type === 'hit' && (e.who === 'me' || e.who === 0 || e.who == null)) { const t = performance.now(); if (!(t - (hitAt[0] || -1e9) < 2500)) { hitAt[0] = t; ui.message('壁！', '気力が減りました', 'bad', 1000); } }
    },
  };
  // 精算は 1 回の勝負に 1 回だけ
  const settleOnce = ({ win, rivals: ids = [], lead = 0, time = 0, dist = 0, best, foeLeft } = {}) => { if (!done) { refresh(); done = { win: !!win, rivals: ids, lead, time, best, foeLeft, result: garage.settle(C, { win: !!win, rivals: ids, lead, time, dist, foeLeft }) }; save(); } return done; };
  return {
    hud, get career() { return C; }, set career(c) { C = c; if (ui.screen === 'home' || X.views[ui.screen]) ui.rerender(); },
    settle(d) { return settleOnce(d).result; },
    fresh() { done = null; },   // 新しい勝負の始まり（どこから始めても main が呼ぶ）。前の精算を忘れる
    finish(d = {}) { const r = settleOnce(d); done = null; hud.show(false); ui.show('battleResult', resData = r); return r.result; },
    dispose() { ui.extend(null); window.removeEventListener('circuit:passing-miss', onMiss); window.removeEventListener('storage', onStore); window.removeEventListener('pageshow', onShow); document.removeEventListener('visibilitychange', onShow); F.remove(); B.remove(); P.remove(); Q.remove(); N.remove(); Y.remove(); clearTimeout(sayT); css.remove(); },
  };
}
