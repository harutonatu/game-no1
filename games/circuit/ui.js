// 画面の文字と操作（メニュー全部・走行中の表示）。three.js に依存しない。CSS もここで差し込む。
// ------------------------------------------------------------------
// const ui = createUI({ root, cars, colors, track, onAction, exitHref?, exitLabel? })
//   cars=CARS / colors=COLORS / track=src/track.js の T。exitHref があるときだけ「メニューへ戻る」のリンクを出す
// ui.show(screen, data)   画面を出す（同じ 'loading'・'replay' をもう一度呼ぶと中身だけ更新。毎フレーム呼んでよい）
//   'title' {} / 'home' {} / 'car' {} / 'setup' {} / 'records' {} / 'settings' {from?}   … この行き来は ui が自分で行う
//   'loading' { progress:0..1, text? }
//   'pause'   { mode?, pos?, lap?, laps? }
//   'result'  { mode:'race'|'time'|'free', pos, total, newBest?, bestLap(秒), totalTime?, topSpeed?(m/s),
//               rows:[{pos,name,car?,color?,time?(秒),gap?(秒),best?(秒),isPlayer?,dnf?}]   … レースの順位表
//               laps:[秒,...] }                                                             … 自分の周の時間
//   'replay'  { time, duration, speed, paused, camera?(文字), target?(文字) }
// ui.hide()               画面を閉じる（走り出すとき）。window に 'circuit:ui-hide' を出す（input が受ける）
// ui.screen               今の画面の名前（無ければ null）
// onAction(type, data)
//   'screen'  {screen}                 画面が変わった（背景のカメラを変える用）
//   'preview' {car,color,carDef,colorDef}  車か色を変えた
//   'env'     {time,weather,wet}       時間帯・天気を変えた（背景に映す用）
//   'course'  {course}                 コースを変えた（準備の画面。main は setTrack を呼ぶか、'start' まで待ってよい）
//   'start'   {course,mode:'race'|'time'|'free',car,color,laps,opponents,difficulty:0..3,time:'day'|'sunset'|'night',weather:'dry'|'wet',wet:0|1}
//             （car・color は id と COLORS の番号）→ main は show('loading') → 準備 → hide()
//   'resume' 'restart' 'replay'        pause/result から
//   'quit'                             → main が片づけて show('home') を呼ぶ
//   'replayCtl' {cmd:'toggle'|'speed'|'seek'|'camera'|'target'|'hide'|'exit', value?}   speed は倍率、seek は秒、target は ±1
//   'setting' {key,value,settings}     設定が変わった
//   'sfx'     {name}                   audio.sfx(name) へそのまま渡す
// ui.settings   設定（この object を読むだけ。書くときは ui.set(key,value)）。既定値は DEFAULTS
// ui.setTrack(T)          コースを替える（小さな地図・背景の絵・記録の行き先 T.id）。大阪・東京は縦長
// ui.extend(x)            ほかのファイルの画面を足す（ui-battle.js 用）。x={views,run(a,node),back(scr),home(),onNav(node),shown(scr)}
// ui.rerender() / ui.focus(node) / ui.sfx(name) / ui.hudEl / ui.goCourse(id)   ui-battle.js 用
// ui.hud.setBattle(b)     走行中の表示を環状バトルの並びにする（順位・周の時間を隠す）
// ui.choice     {course:'aomisaki'|'osaka'|'tokyo',mode,car,color,laps,opponents,difficulty,time,weather}（前回の選び）
// ui.assist()   物理の assist の形 { abs, tcs, stability, autoGear, steerHelp, brakeHelp, line }
// ui.records    { laps[], stats, best(carId?, course?=いまのコース) → 記録 or null, addLap({time,car,color,timeOfDay,weather,course?=いまのコース}) → {isBest,rank}, addRace({pos,total,distance}) }
// ui.hud.show(b) / ui.hud.update(d) 毎フレーム。d（無いものは出ない）
//   { mode, speed(m/s), gear(-1,0,1..), rpm, redline, maxRpm, throttle, brake, limiter, boost?(0..1.2),
//     pos, total, lap, laps(0=無制限), time(全体の秒), lapTime, bestLap, lastLap, delta(自己最高との差 秒|null),
//     sectors:[{time,diff}|null ×3], cars:[{x,z,isPlayer,color}], order:[{pos,name,color,gap(自分との差 秒。前が −),isPlayer}],
//     ahead:{name,gap}|null, behind:{name,gap}|null, lights(-1..5。-1=出さない), wrongWay, slip(0..1 スリップストリーム), abs, tcs, handbrake, invalid(この周は無効) }
// ui.message(text, sub='', kind='info'|'good'|'bad'|'go', ms=1800)   画面の中ほどの大きな知らせ
// ui.toast(text, ms=2600)   小さな知らせ
// ui.set(key, value) / ui.dispose()
// 保存：localStorage 'circuit.settings' 'circuit.choice' 'circuit.records'（壊れていても・使えなくても動く）
export const DEFAULTS = {
  quality: 'auto', motionBlur: true, line: 'corner',               // auto|low|mid|high|ultra ／ line: off|corner|full
  volMaster: .8, volEngine: .8, volMusic: .5, volSfx: .8,
  abs: true, tcs: true, stability: .5, autoGear: true, steerHelp: .5, brakeHelp: true, passAuto: false, // stability/steerHelp は 0 | .5 | 1 ／ passAuto=環状バトルで届いて 1 秒で自動で申し込む（main が読む）
  camera: 'chase', unit: 'kmh', vibration: true,                    // chase|far|hood|cockpit|bumper ／ kmh|mph
  touchSteer: 'buttons', touchAccel: 'manual', steerSens: 1,        // buttons|drag ／ manual|auto ／ .7|1|1.3
};
// 指で遊ぶ端末では補助を強めに始める（左右ボタンは切りすぎやすい）。動きを減らす設定の端末では、ぶれを出さない。どれも設定で変えられる
const mq = (q) => typeof matchMedia !== 'undefined' && matchMedia(q).matches;
const TOUCH = mq('(pointer:coarse)') || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1 && !mq('(pointer:fine)'));
if (TOUCH) Object.assign(DEFAULTS, { steerHelp: 1, stability: 1 }); if (mq('(prefers-reduced-motion:reduce)')) DEFAULTS.motionBlur = false;
const CHOICE = { course: 'aomisaki', mode: 'race', car: '', color: 0, laps: 1, opponents: 5, difficulty: 1, time: 'day', weather: 'dry' };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = (c) => typeof c === 'number' ? '#' + (c & 0xffffff).toString(16).padStart(6, '0') : /^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#9aa5ad';
export const fmtTime = (t) => { if (!(t >= 0) || !isFinite(t)) return '-:--.---'; const ms = Math.round(t * 1000), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60; return m + ':' + String(s).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0'); };
const fmtGap = (g, d = 3) => (g < 0 ? '−' : '+') + Math.abs(g).toFixed(d);
const store = { get(k) { try { return JSON.parse(localStorage.getItem('circuit.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('circuit.' + k, JSON.stringify(v)); } catch { /* 使えなくても遊べる */ } } };
const NUM = '"DIN Alternate","Bahnschrift","Avenir Next","Helvetica Neue","Segoe UI",system-ui,sans-serif';
const JP = 'system-ui,-apple-system,"Hiragino Sans","Yu Gothic UI","Noto Sans JP",sans-serif';
const LAMP = '#f7e14b', PAPER = '#f1f4f2', GOOD = '#5fe0a0', BAD = '#ff6552';

const CSS = `
.cr{position:absolute;inset:0;overflow:hidden;font-family:${JP};font-size:clamp(15px,.5vw + .74vh,24px);line-height:1.5;color:${PAPER};-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation;pointer-events:none;
 --ink:10,16,22;--lamp:${LAMP};--dim:rgba(241,244,242,.7);--line:rgba(241,244,242,.2);--good:${GOOD};--bad:${BAD};
 --t:calc(var(--cr-st,env(safe-area-inset-top,0px)) + 1.5em);--b:calc(var(--cr-sb,env(safe-area-inset-bottom,0px)) + 1.4em);--l:calc(var(--cr-sl,env(safe-area-inset-left,0px)) + 2.4em);--r:calc(var(--cr-sr,env(safe-area-inset-right,0px)) + 2.4em)}
.cr *{box-sizing:border-box;margin:0}.cr button,.cr a{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;text-decoration:none;touch-action:manipulation;cursor:pointer;-webkit-appearance:none;appearance:none;border-radius:0}
.cr .n{font-family:${NUM};font-variant-numeric:tabular-nums;font-feature-settings:"tnum"}
.cr .scr{position:absolute;inset:0;padding:var(--t) var(--r) var(--b) var(--l);display:flex;flex-direction:column;animation:crin .26s cubic-bezier(.2,.8,.2,1)}
@keyframes crin{from{opacity:0;transform:translateX(-14px)}}
.cr .scr::before{content:"";position:absolute;inset:0 -14px;z-index:-1;background:linear-gradient(90deg,rgba(var(--ink),.9),rgba(var(--ink),.76) 32%,rgba(var(--ink),.16) 62%,rgba(var(--ink),0) 80%)}
.cr .scr.full::before{background:rgba(var(--ink),.8)}
.cr .scr>*{position:relative}.cr .scr button,.cr .scr a,.cr .pan{pointer-events:auto}
.cr .hd{display:flex;align-items:center;gap:1em;min-height:44px;flex:none}.cr .hd h2{white-space:nowrap;font-size:1.5em;font-weight:600;letter-spacing:.04em}.cr .hd .bk{flex:none;width:44px;height:44px;margin-left:-12px;display:grid;place-items:center}.cr .hd .bk svg{width:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cr [data-f]{outline:0;scroll-margin:12px}.cr [data-f]:focus-visible,.cr [data-f]:focus{outline:0}
.cr .bk:focus{background:var(--lamp);color:#0a1016;border-radius:50%}
.cr .ft{flex:none;margin-top:auto;padding-top:.9em;display:flex;gap:1.6em;font-size:max(12px,.78em);color:var(--dim);align-items:center;min-height:2.6em}.cr .ft b{font-weight:600;color:${PAPER};border:1px solid var(--line);border-radius:4px;padding:.1em .5em;margin-right:.5em}
.cr.touch .ft .k{display:none}
/* 縦長のコース（大阪・東京）・地図の表示 */
.cr .crs.tall{width:auto!important;height:min(58vh,30em);max-width:100%}.cr .title .crs.tall{height:74vh;max-width:calc(100% - var(--l) - var(--r))}.cr .load .crs.tall{height:min(62vh,40em)}.cr .crs.tall .c1{stroke-width:2.2px}.cr .crs.tall .c2{stroke-width:46}
.cr .course.tl{display:grid;grid-template-columns:auto 1fr;gap:1.6em;align-items:center;width:min(100%,26em)}.cr .course.tl .crs{height:min(50vh,24em)}.cr .course .nt{color:var(--dim);font-size:max(12px,.86em)}
.cr .osm{display:inline-flex;align-items:center;min-height:44px;min-width:44px;font-size:12px!important;color:var(--dim)!important;text-decoration:underline!important;text-underline-offset:3px;align-self:flex-start}.cr .osm:focus{color:#0a1016!important;background:var(--lamp);box-shadow:0 0 0 4px var(--lamp)}
/* 大きな一覧（ホーム・一時停止） */
.cr .menu{display:flex;flex-direction:column;align-items:flex-start;gap:.1em;margin:auto 0 0}
.cr .menu button{white-space:nowrap;position:relative;min-height:44px;padding:.12em 1.4em .12em 0;font-size:1.72em;font-weight:500;letter-spacing:.03em;color:rgba(241,244,242,.74);transition:color .12s,transform .18s cubic-bezier(.2,.8,.2,1)}
.cr .menu button.sm{font-size:1.2em;min-height:max(44px,2.2em)}
.cr .menu button::before{content:"";position:absolute;left:-1.1em;top:22%;bottom:22%;width:4px;background:var(--lamp);transform:scaleY(0);transition:transform .16s}
.cr .menu button:focus{color:#fff;transform:translateX(.5em)}.cr .menu button:focus::before{transform:none}.cr .menu hr{width:9em;border:0;border-top:1px solid var(--line);margin:.6em 0}
.cr .hint{min-height:3em;margin:1.1em 0 auto;color:var(--dim);max-width:27em;font-size:.95em}
/* 決める押しボタン */
.cr .go{white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;min-height:max(48px,3em);padding:0 2.2em!important;background:rgba(241,244,242,.14)!important;font-weight:600;letter-spacing:.06em;transition:background .12s,color .12s}
.cr .go.pri{background:var(--lamp)!important;color:#0a1016!important}.cr .go:focus{box-shadow:0 0 0 2px #0a1016,0 0 0 4px ${PAPER}}.cr .go:active{opacity:.8}
.cr .btns{display:flex;flex-wrap:wrap;gap:.7em}
/* 行（選ぶ・動かす） */
.cr .pan{overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
.cr .row{display:grid;grid-template-columns:8.6em 1fr;align-items:center;min-height:max(48px,3em);border-bottom:1px solid var(--line);position:relative;padding:2px 0 2px .9em;transition:background .12s}
.cr .row::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--lamp);transform:scaleY(0);transition:transform .14s}
.cr .row:focus{background:rgba(241,244,242,.09)}.cr .row:focus::before{transform:none}.cr .row>span{font-size:.95em}
.cr .seg{display:flex;gap:2px}.cr .seg button{flex:1 1 0;min-width:44px;min-height:44px;text-align:center;font-size:.92em;color:var(--dim);position:relative;white-space:nowrap;padding:0 .3em}
.cr .seg button::after{content:"";position:absolute;left:12%;right:12%;bottom:6px;height:2px;background:currentColor;opacity:0}.cr .seg button.on{color:#fff;font-weight:600}.cr .seg button.on::after{opacity:1;background:var(--lamp)}
.cr .sld{display:grid;grid-template-columns:1fr 3em;align-items:center;gap:.8em;min-height:44px;touch-action:none;cursor:pointer}.cr .sld .tr{height:44px;display:grid;align-items:center;position:relative}.cr .sld .tr::before{content:"";height:2px;background:var(--line)}.cr .sld i{position:absolute;left:0;top:21px;height:2px;width:100%;background:var(--lamp);transform-origin:0 0}.cr .sld u{position:absolute;top:13px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:${PAPER}}.cr .sld .n{text-align:right}
/* タイトル */
.cr .title{cursor:pointer;pointer-events:auto;justify-content:flex-end}.cr .title::before{background:linear-gradient(0deg,rgba(var(--ink),.86),rgba(var(--ink),.3) 48%,rgba(var(--ink),.12))!important}
.cr .title h1{font-family:${NUM};font-weight:700;font-size:min(17.6vw,19vh,11em);line-height:.84;letter-spacing:.035em;margin-left:-.05em;white-space:nowrap}
.cr .title .jp{display:flex;align-items:center;gap:1em;font-size:2em;letter-spacing:.4em;margin:.5em 0 0}.cr .title .jp::after{content:"";flex:none;width:3.4em;height:1px;background:var(--lamp)}
.cr .title .btns{margin-top:1.8em;align-items:center}
.cr .title .crs{position:absolute;right:var(--r);top:var(--t);width:min(52vw,96vh);opacity:.95}
.cr .crs path{fill:none;stroke:${PAPER};stroke-width:5;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}.cr .crs .c0{stroke:rgba(10,16,22,.5);stroke-width:5px}.cr .crs .c1{stroke-width:1.6px}.cr .crs .c2{stroke:var(--lamp);stroke-width:9;vector-effect:none;stroke-linecap:butt}.cr .crs circle{fill:var(--lamp)}
/* 車 */
.cr .side{width:min(27em,46vw);display:flex;flex-direction:column;flex:1;min-height:0;justify-content:center;gap:1.1em}
.cr .cyc{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;margin-left:-12px;transition:background .12s}.cr .cyc:focus{background:rgba(241,244,242,.09);box-shadow:inset 0 -2px 0 var(--lamp)}.cr .cyc button{height:100%;min-height:64px;display:grid;place-items:center}.cr .cyc svg{width:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cr .cyc small{display:block;font-size:max(12px,.8em);color:var(--dim);letter-spacing:.06em}.cr .cyc strong{display:block;font-size:2.1em;line-height:1.12;font-weight:600;letter-spacing:.01em}
.cr .desc{color:var(--dim);font-size:.93em;max-width:30em}.cr .facts{display:flex;gap:1.8em}.cr .facts div{line-height:1.2}.cr .facts b{font-size:1.7em;font-weight:600}.cr .facts small{font-size:max(12px,.78em);color:var(--dim);margin-left:.25em}
.cr .bars{display:grid;gap:.5em}.cr .bars div{display:grid;grid-template-columns:6.4em 1fr;align-items:center;font-size:.9em}.cr .bars i{display:block;height:3px;background:var(--line);position:relative;overflow:hidden}.cr .bars i::after{content:"";position:absolute;inset:0;background:${PAPER};transform-origin:0 0;transform:scaleX(var(--v));transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.cr .cols{display:grid;grid-template-columns:repeat(5,44px);width:max-content;margin-left:-9px;transition:background .12s}.cr .cols:focus{background:rgba(241,244,242,.09);box-shadow:inset 0 -2px 0 var(--lamp)}.cr .cols button{width:44px;height:44px;display:grid;place-items:center}.cr .cols i{width:24px;height:24px;border-radius:50%;box-shadow:0 0 0 1px rgba(241,244,242,.4)}.cr .cols .on i{box-shadow:0 0 0 3px #0a1016,0 0 0 5px var(--lamp)}.cr .cname{font-size:.9em;color:var(--dim);margin-bottom:-.8em}
/* 準備 */
.cr .two{display:grid;grid-template-columns:minmax(0,36em) minmax(0,1fr);gap:3em;grid-template-rows:minmax(0,1fr);flex:1;min-height:0;align-items:center}.cr .two>div:first-child{max-height:100%;min-height:0;display:flex;flex-direction:column}.cr .two .pan{min-height:0}
.cr .course{justify-self:end;width:min(100%,30em);background:rgba(var(--ink),.55);padding:1.4em}.cr .course h3{font-size:1.25em;font-weight:600;display:flex;align-items:baseline;gap:.7em;margin:.9em 0 .3em}.cr .course h3 small{font-weight:400;color:var(--dim);font-size:.72em}.cr .course svg{display:block;width:100%;height:auto;overflow:visible}.cr .elev path{fill:none;stroke:${PAPER};stroke-width:1.4px;vector-effect:non-scaling-stroke}.cr .elev .fill{fill:rgba(241,244,242,.12);stroke:none}
.cr .act{flex:none;display:flex;gap:.8em;padding-top:1em;align-items:center}
.cr .pan.more{-webkit-mask-image:linear-gradient(0deg,transparent,#000 3em);mask-image:linear-gradient(0deg,transparent,#000 3em)}
/* 設定 */
.cr .tabs{display:flex;gap:.2em;border-bottom:1px solid var(--line);flex:none;margin:.6em 0 .2em;overflow-x:auto;scrollbar-width:none}.cr .tabs button{min-height:46px;min-width:46px;text-align:center;padding:0 1.2em;color:var(--dim);position:relative;white-space:nowrap}.cr .tabs button.on{color:#fff;font-weight:600}.cr .tabs button.on::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--lamp)}.cr .tabs button:focus{background:rgba(241,244,242,.12)}
.cr .set{max-width:52em;flex:1;min-height:0}.cr .set .row{grid-template-columns:12em 1fr}
.cr .keys{display:grid;grid-template-columns:auto 1fr;gap:.35em 1.6em;font-size:.95em;padding:1em 0}.cr .keys dt{color:var(--dim)}.cr .keys h4{grid-column:1/-1;font-size:1em;font-weight:600;margin-top:.8em;border-bottom:1px solid var(--line);padding-bottom:.3em}
/* 結果・記録 */
.cr .big{display:flex;align-items:baseline;gap:.35em;line-height:1;margin:.3em 0 .5em}.cr .big b{font-size:5em;font-weight:700;letter-spacing:-.01em}.cr .big span{font-size:1.5em;white-space:nowrap}.cr .big .s1{font-size:1em;color:var(--dim)}.cr .big em{font-style:normal;color:#0a1016;background:var(--lamp);font-weight:600;font-size:.95em;padding:.35em .8em;margin-left:1em;align-self:center;line-height:1.2}
.cr table{border-collapse:collapse;width:100%}.cr th{white-space:nowrap;font-weight:400;color:var(--dim);font-size:max(12px,.8em);text-align:right;padding:.3em .7em}.cr td{padding:.46em .7em;border-top:1px solid var(--line);text-align:right;white-space:nowrap}.cr th:nth-child(2),.cr td:nth-child(2){text-align:left;width:99%;overflow:hidden;text-overflow:ellipsis;max-width:0}.cr td i{display:inline-block;width:3px;height:1em;margin-right:.7em;vertical-align:-.12em}.cr tr.me td{background:rgba(247,225,75,.16);font-weight:600}.cr tr.me td:first-child{box-shadow:inset 3px 0 0 var(--lamp)}
.cr .res{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,19em);gap:3em;flex:1;min-height:0}.cr .res .pan{min-height:0}.cr dl.st{display:grid;grid-template-columns:auto auto;gap:.45em 1.2em;align-content:start}.cr dl.st dt{color:var(--dim);font-size:.9em}.cr dl.st dd{text-align:right}.cr dl.st dd.hi{color:var(--lamp)}
.cr .empty{color:var(--dim);padding:2em 0}
/* 読み込み */
.cr .load{justify-content:flex-end}.cr .load .crs{width:min(76vw,120vh,60em);margin:auto;display:block}.cr .load .ln{display:flex;justify-content:space-between;align-items:baseline;gap:1em}.cr .load .tip{font-size:1.2em;max-width:34em}.cr .load .ln b{font-size:2.6em;font-weight:600;line-height:1}
/* リプレイ */
.cr .rep{justify-content:space-between}.cr .rep::before{background:linear-gradient(0deg,rgba(var(--ink),.8),rgba(var(--ink),0) 34%)!important}.cr .rep .bar{display:flex;align-items:center;gap:.4em;flex-wrap:wrap}.cr .rep .bar button{min-width:48px;min-height:48px;padding:0 .9em;text-align:center;background:rgba(var(--ink),.5)}.cr .rep .bar button.on{color:var(--lamp)}.cr .rep .bar button:focus{background:var(--lamp);color:#0a1016}.cr .rep .tl{display:grid;grid-template-columns:auto 1fr auto;gap:1em;align-items:center}.cr .rep .sld{grid-template-columns:1fr}.cr .rep .sld:focus u{box-shadow:0 0 0 4px var(--lamp)}.cr .rep .live{font-size:1.1em;letter-spacing:.08em;display:flex;align-items:center;gap:.6em;text-shadow:0 1px 6px rgba(0,0,0,.6)}.cr .rep .live::before{content:"";width:.6em;height:.6em;border-radius:50%;background:var(--bad)}.cr .rep.min>*{opacity:0}
/* 走行中 */
.cr .hud{position:absolute;inset:0;display:none;text-shadow:0 1px 2px rgba(0,0,0,.55),0 0 10px rgba(0,0,0,.35);--hk:1}.cr .hud.on{display:block}.cr.open .hud{display:none}.cr.open~.crt{display:none!important}.cr .hud>*{position:absolute;contain:layout}
.cr .hud::before,.cr .hud::after{content:"";position:absolute;left:0;right:0;pointer-events:none}.cr .hud::before{top:0;height:26%;background:linear-gradient(180deg,rgba(var(--ink),.5),rgba(var(--ink),0))}.cr .hud::after{bottom:0;height:24%;background:linear-gradient(0deg,rgba(var(--ink),.44),rgba(var(--ink),0))}
.cr .hud canvas{display:block}.cr .hud>*{z-index:1}
.cr .pl{left:var(--l);top:var(--t);display:flex;gap:1.5em;align-items:flex-start}.cr .pl .pos,.cr .pl .lap{line-height:1}.cr .pl b{font-size:4.1em;font-weight:700;letter-spacing:-.02em}.cr .pl .lap b{font-size:2.3em}.cr .pl i{font-style:normal;font-size:1.35em;opacity:.85}.cr .pl small{display:block;font-size:max(12px,.82em);margin-bottom:.3em;opacity:.9}
.cr .ord{left:var(--l);top:calc(var(--t) + 7.2em);width:15.5em;height:17em}.cr .ord div{position:absolute;left:0;top:0;width:100%;height:2em;display:grid;grid-template-columns:1.6em 4px 1fr auto;gap:.6em;align-items:center;font-size:.92em;padding:0 .6em 0 .4em;background:rgba(var(--ink),.34);transition:transform .3s cubic-bezier(.2,.8,.2,1);contain:strict;will-change:transform}.cr .ord div.me{background:rgba(var(--ink),.72);font-weight:600;box-shadow:inset 3px 0 0 var(--lamp)}.cr .ord span:first-child{text-align:right}.cr .ord i{height:1.1em}.cr .ord em{font-style:normal;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cr .near{left:var(--l);top:calc(var(--t) + 5.6em);display:none;font-size:max(12px,.86em);width:11em}.cr .near div{display:flex;justify-content:space-between;height:1.6em;line-height:1.6em}.cr .near em{font-style:normal;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cr .tm{right:var(--r);top:var(--t);text-align:right}.cr .tm .sub{display:grid;grid-template-columns:auto 8.2ch;gap:.1em .8em;justify-content:end;font-size:.98em}.cr .tm small{font-size:max(12px,.82em);opacity:.9}.cr .hud.ph .tm .sub{background:rgba(var(--ink),.45);border-radius:6px;padding:.2em .5em}
.cr .sec{display:flex;gap:4px;justify-content:flex-end;margin-top:.5em}.cr .sec span{min-width:5.2em;text-align:center;font-size:max(12px,.84em);padding:.16em .3em;background:rgba(var(--ink),.46);border-bottom:2px solid var(--line)}.cr .sec .g{border-color:var(--good);color:var(--good)}.cr .sec .b{border-color:var(--bad);color:#ff9d90}
.cr .map{left:var(--l);bottom:var(--b)}.cr .gg{right:calc(var(--r) - .6em);bottom:calc(var(--b) - 1.9em)}
.cr .lamps{right:calc(var(--r) + 1em);bottom:calc(var(--b) + var(--gh,240px) - 1.1em);display:flex;gap:.5em;font-size:max(12px,.8em)}.cr .lamps span{padding:.1em .6em;background:rgba(var(--ink),.55);opacity:0;transition:opacity .12s}.cr .lamps .on{opacity:1}.cr .lamps .a,.cr .lamps .t{color:var(--lamp)}.cr .lamps .s{color:#9fe3ff}.cr .lamps .h{color:#ff9d90}
.cr .ctr{left:0;right:0;top:calc(var(--t) + 5em);display:grid;justify-items:center;text-align:center;gap:.7em}
.cr .lts{display:none;gap:.55em;padding:.6em .8em;background:rgba(var(--ink),.72)}.cr .lts.on{display:flex}.cr .lts i{width:2.3em;height:2.3em;border-radius:50%;background:rgba(241,244,242,.13);box-shadow:inset 0 0 0 1px rgba(241,244,242,.2)}.cr .lts i.r{background:radial-gradient(circle at 42% 38%,#ff9a86,#ff2d18 55%,#d01505);box-shadow:0 0 1.4em rgba(255,60,30,.65)}
.cr .msg{opacity:0;padding:.15em 2.4em;background:linear-gradient(90deg,rgba(var(--ink),0),rgba(var(--ink),.62) 18%,rgba(var(--ink),.62) 82%,rgba(var(--ink),0))}.cr .msg b{display:block;font-size:2.5em;font-weight:700;line-height:1.3;letter-spacing:.03em}.cr .msg small{display:block;font-size:1.1em;min-height:0}.cr .msg.on{animation:crmsg var(--ms,1.8s) both}.cr .msg.good b{color:var(--good)}.cr .msg.bad b{color:#ff9d90}.cr .msg.go b{font-size:4.6em;color:var(--lamp);line-height:1.1}
@keyframes crmsg{0%{opacity:0;transform:scale(1.12)}8%{opacity:1;transform:none}85%{opacity:1}100%{opacity:0;transform:translateY(-8px)}}
.cr .ww{display:none;align-items:center;gap:.7em;font-size:1.7em;font-weight:700;background:#ff4a36;color:#fff;padding:.35em 1.1em;text-shadow:none;animation:crbl .9s steps(1) infinite}.cr .ww.on{display:flex}@keyframes crbl{70%{opacity:.35}}.cr .ww svg{width:1.2em;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.cr .toasts{position:absolute;left:50%;bottom:calc(var(--b) + 3em);transform:translateX(-50%);display:grid;justify-items:center;gap:.4em;z-index:40}.cr-touch .cr .toasts{bottom:auto;top:32%;width:max-content;max-width:86%}.cr .toasts div{background:rgba(var(--ink),.88);border-left:3px solid var(--lamp);padding:.55em 1.1em;font-size:.95em;animation:crin .2s;max-width:86vw}
/* 知らせは 1 つだけ。メニューでは見出しのすぐ下、環状バトルでは中ほどの合図の場所（合図はそのあいだ隠す） */
.cr.open>.toasts{bottom:auto;top:calc(var(--t) + 46px);width:max-content;max-width:86%}.cr .ctr>.toasts{position:static;transform:none;width:auto;max-width:min(100%,24em)}.cr .hud.bt .ctr>.toasts:not(:empty)~.bq{display:none}
/* 指で走る大きい画面（タブレット） */
.cr .hud.pad .gg{bottom:4px;right:auto;left:50%;transform:translateX(-50%)}.cr .hud.pad .lamps{right:auto;left:50%;transform:translateX(-50%)}.cr .hud.pad .map{bottom:auto;top:calc(var(--t) + 14.5em);left:auto;right:var(--r)}.cr .hud.pad .tm{top:calc(var(--t) + 3em)}
/* スマホ */
.cr .hud.ph{--l:calc(var(--cr-sl,env(safe-area-inset-left,0px)) + 14px);--r:calc(var(--cr-sr,env(safe-area-inset-right,0px)) + 12px);--t:calc(var(--cr-st,env(safe-area-inset-top,0px)) + 10px);--b:calc(var(--cr-sb,env(safe-area-inset-bottom,0px)) + 10px)}
.cr .hud.ph .ord{display:none}.cr .hud.ph .near{display:block;top:calc(var(--t) + 50px)}.cr .hud.ph .pl{gap:14px}.cr .hud.ph .pl b{font-size:34px}.cr .hud.ph .pl .lap b{font-size:22px}.cr .hud.ph .pl i{font-size:14px}.cr .hud.ph .pl small{margin-bottom:2px}.cr .hud.ph .pl .lap{padding-top:1px}
.cr .hud.ph .gg{right:auto;left:50%;transform:translateX(-50%);bottom:calc(var(--b))}.cr .hud.ph .lamps{right:auto;left:50%;transform:translateX(-50%);bottom:calc(var(--b) + 88px);white-space:nowrap}
.cr .hud.ph .ctr{top:calc(var(--t) + 78px);gap:6px}.cr .hud.ph .msg{padding:.1em 1.8em}.cr .hud.ph .msg b{font-size:23px}.cr .hud.ph .msg small{font-size:13px}.cr .hud.ph .msg.go b{font-size:44px}.cr .hud.ph .lts i{width:26px;height:26px}.cr .hud.ph .ww{font-size:18px}
.cr .hud.ph .sec{display:none}.cr .hud.ph.lnd .tm{right:auto;left:50%;transform:translateX(-50%);text-align:center}.cr .hud.ph.lnd .tm .sub{display:none}
.cr .hud.ph .map{bottom:auto;left:auto;right:var(--r);top:calc(var(--t) + 52px)}
.cr .hud.ph.por .tm{left:var(--l);right:auto;top:calc(var(--t) + 104px);text-align:left}.cr .hud.ph.por .tm .sub{justify-content:start;font-size:12px}.cr .hud.ph.por .ctr{top:calc(var(--t) + 218px)}
.cr.touch .hud.ph.por .gg{bottom:calc(var(--b) + 4px + clamp(62px,20.2vw,84px)*1.3 + 10px)}.cr.touch .hud.ph.por .lamps{bottom:calc(var(--b) + 4px + clamp(62px,20.2vw,84px)*1.3 + 98px)}
.cr-man .cr.touch .hud.ph.por .gg{bottom:calc(var(--b) + 4px + clamp(62px,20.2vw,84px)*1.3 + 66px)}.cr-man .cr.touch .hud.ph.por .lamps{bottom:calc(var(--b) + 4px + clamp(62px,20.2vw,84px)*1.3 + 154px)}
/* 環状バトルの並び：順位と周の時間を隠し、上に気力の棒（ui-battle.js）を置く */
.cr .hud.bt .pl,.cr .hud.bt .near,.cr .hud.bt .ord,.cr .hud.bt .tm{display:none!important}
.cr .hud.ph.lnd.tall .map{right:auto;left:var(--l);top:calc(var(--t) + 96px)}.cr .hud.ph.lnd.bt .map{right:auto;left:var(--l);top:calc(var(--t) + 78px)}.cr .hud.ph.por.bt .map{top:calc(var(--t) + 144px)}.cr .hud.pad.bt .map{top:calc(var(--t) + 11em)}
.cr .hud.bt .ctr{top:calc(var(--t) + 12em)}.cr .hud.ph.lnd.bt .ctr{top:calc(var(--t) + 76px)}.cr .hud.ph.por.bt .ctr{top:calc(var(--t) + 200px)}
/* 小さい画面のメニュー */
@media (max-height:520px){.cr{--t:calc(var(--cr-st,env(safe-area-inset-top,0px)) + 8px);--b:calc(var(--cr-sb,env(safe-area-inset-bottom,0px)) + 10px);--l:calc(var(--cr-sl,env(safe-area-inset-left,0px)) + 24px);--r:calc(var(--cr-sr,env(safe-area-inset-right,0px)) + 20px)}
 .cr .ft{display:none}.cr .hd h2{font-size:1.2em}.cr .menu{gap:0}.cr .menu button{font-size:1.3em;padding-top:0;padding-bottom:0}.cr .menu button.sm{font-size:1.05em}.cr .menu hr{margin:2px 0}.cr .menu.g2{display:grid;grid-auto-flow:column;grid-template-rows:repeat(3,auto);column-gap:3em;justify-content:start}.cr .menu.g2 hr{display:none}.cr .hint{min-height:1.6em}
 .cr .side{gap:.45em;width:min(27em,50vw);justify-content:flex-start}.cr .cyc strong{font-size:1.5em}.cr .cyc button{min-height:48px}.cr .desc{display:none}.cr .bars{grid-template-columns:1fr 1fr;gap:.2em 1.4em}.cr .bars div{grid-template-columns:5.4em 1fr}.cr .facts b{font-size:1.25em}.cr .two{gap:1.6em;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)}.cr .course{padding:.8em}.cr .course h3{margin:.3em 0 0;display:block;font-size:1em}.cr .course h3 small{display:block;font-size:12px}.cr .cname{display:none}.cr .elev{display:none!important}.cr .course.tl{grid-template-columns:auto 1fr;gap:.8em}.cr .course.tl .crs{height:min(56vh,13em)}.cr .load .crs.tall{height:56vh}.cr .big{margin:0 0 .2em}.cr .big b{font-size:2.8em}.cr .res{gap:1.6em;grid-template-columns:minmax(0,1fr) minmax(0,14em)}.cr td{padding:.3em .5em}.cr .act{padding-top:.5em}.cr .tabs{margin-top:0}.cr .row{grid-template-columns:6.6em 1fr}.cr .title .btns{margin-top:1em}.cr .title .jp{margin-top:.6em}.cr .set .row{grid-template-columns:11em 1fr}.cr .go{min-height:46px}}
@media (orientation:portrait) and (max-width:900px){
 .cr{--l:calc(var(--cr-sl,env(safe-area-inset-left,0px)) + 20px);--r:calc(var(--cr-sr,env(safe-area-inset-right,0px)) + 20px)}
 .cr .scr::before{background:linear-gradient(0deg,rgba(var(--ink),.93),rgba(var(--ink),.8) 46%,rgba(var(--ink),.12) 74%,rgba(var(--ink),.3))}
 .cr .menu{margin:auto 0 0}.cr .hint{margin:.8em 0 0}.cr .ft{display:none}.cr .seg.many{flex-wrap:wrap}.cr .seg.many button{flex:1 1 22%}.cr .side{width:100%;justify-content:flex-end}.cr .two{grid-template-columns:minmax(0,1fr);gap:1em;align-items:end;grid-template-rows:auto minmax(0,auto);align-content:space-between}.cr .course{order:-1;justify-self:center;width:min(100%,24em)}.cr .course .elev{display:none}.cr .course.tl .crs{height:min(24vh,13em)}.cr .setup .btns,.cr .car .btns{width:100%}.cr .wide{flex:1}
 .cr .row{grid-template-columns:5.2em 1fr}.cr .set .row{grid-template-columns:1fr;padding-top:.6em}.cr .set .row .seg{margin-left:-.4em}.cr .tabs button{padding:0 .85em}
 .cr .res{grid-template-columns:minmax(0,1fr);gap:1em;grid-template-rows:minmax(0,1fr) auto}.cr dl.st{grid-template-columns:auto auto auto auto}.cr .o1{display:none}.cr .act{flex-wrap:wrap}.cr .act .go{flex:1 1 40%;padding:0 .6em!important}
 .cr .title h1{font-size:15.6vw}.cr .title .crs{width:auto;left:var(--l);top:calc(var(--t) + 3em)}.cr .big b{font-size:3.6em}.cr .rep .bar button{flex:1 1 auto;padding:0 .5em}}
@media (max-height:520px){.cr .seg.many{flex-wrap:wrap}.cr .seg.many button{flex:1 1 22%}}
/* 幅のある縦長のコース（東京）：絵の下に文 */
@media (orientation:landscape){.cr .course.tl.sq{display:block}.cr .course.tl.sq .crs{height:min(44vh,22em);margin:0 auto}}@media (orientation:landscape) and (max-height:520px){.cr .course.tl.sq .crs{height:32vh}}@media (orientation:portrait){.cr .course.tl.sq h3{display:block}.cr .course.tl.sq h3 small{display:block}}
@media (max-width:700px){.cr .seg.many{flex-wrap:wrap}.cr .seg.many button{flex:1 1 22%}.cr .res .o1{display:none}}
@media (max-width:700px) and (max-height:520px){.cr .two .row{grid-template-columns:5.2em 1fr;padding-left:.5em}.cr .two .row>span{font-size:13px}.cr .two .seg button{padding:0;font-size:13px}.cr .act .go{padding:0 1.1em!important}.cr .side{width:52vw}}
@media (max-height:350px){.cr .facts{display:none}.cr .side{gap:.3em}.cr .hint{font-size:12px}}
@media (max-width:360px){.cr .bars{grid-template-columns:1fr 1fr;gap:.2em 1em}.cr .bars div{grid-template-columns:5.3em 1fr;font-size:12px}.cr .desc{display:none}.cr .side{gap:.6em}.cr .cyc strong{font-size:1.5em}.cr .seg button{font-size:12px;min-width:0;padding:0}.cr .row{grid-template-columns:4.6em 1fr;padding-left:.5em}.cr .course{width:62%}.cr .course h3{font-size:1em;margin:.2em 0;display:block}.cr .course h3 small{display:block;font-size:12px}.cr .course{padding:.6em}.cr td,.cr th{padding-left:.35em;padding-right:.35em}.cr dl.st{font-size:12px;gap:.3em .8em}.cr dl.st dt{font-size:12px}.cr .menu button{font-size:1.5em}.cr .row>span{font-size:12.5px;white-space:nowrap}}
@media (prefers-reduced-motion:reduce){.cr *,.cr .scr{animation-duration:.01s!important;transition:none!important}.cr .msg.on{animation-duration:var(--ms,1.8s)!important}}
`;
const IC = { back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', prev: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>', uturn: '<svg viewBox="0 0 24 24"><path d="M7 20V9a5 5 0 0 1 10 0v4M13 10l4 4 4-4"/></svg>' };
const onoff = [[true, 'あり'], [false, 'なし']];
const lv3 = [[0, 'なし'], [.5, '弱め'], [1, '強め']];
const SET = [
  ['補助', [
    ['autoGear', '変速', [[true, '自動'], [false, '手動']], '手動は E・Q、パッドは RB・LB、指は ＋・− で変えます'],
    ['steerHelp', 'ハンドル補助', lv3, '切りすぎや、すべったときの向きの乱れをおさえます'],
    ['brakeHelp', 'ブレーキ補助', onoff, 'カーブに速すぎるとき、自動で減速します'],
    ['stability', '横すべり防止', lv3, '車の向きが乱れる前に、おさえます'],
    ['abs', 'ABS', onoff, '強くブレーキを踏んでもタイヤが止まりきらず、曲がれます'],
    ['tcs', '空転防止', onoff, '踏みすぎによるタイヤの空回りをおさえます（TCS）'],
    ['line', '走る線の案内', [['off', 'なし'], ['corner', 'カーブだけ'], ['full', 'いつも']], '路面に、走る道すじと減速する場所を出します'],
    ['passAuto', 'パッシング自動', onoff, '環状バトルで相手に近づくと、1 秒で自動で勝負を申し込みます']]],
  ['表示', [
    ['quality', '画質', [['auto', '自動'], ['low', '低'], ['mid', '中'], ['high', '高'], ['ultra', '最高']], '自動は、端末に合わせてなめらかに動く所を選びます'],
    ['motionBlur', '速さのぶれ', onoff, '速いとき、まわりの景色が流れて見えます'],
    ['camera', '視点', [['chase', '後ろ'], ['far', '遠く'], ['hood', '前'], ['cockpit', '運転席'], ['bumper', '低い']], '走っているときも C・パッドの Y・カメラの印で変えられます'],
    ['unit', '速さの単位', [['kmh', 'km/h'], ['mph', 'mph']], '']]],
  ['音', [['volMaster', '全体', 0, ''], ['volEngine', 'エンジン', 0, ''], ['volMusic', '音楽', 0, ''], ['volSfx', '効果音', 0, 'タイヤ・風・ぶつかる音・画面の音']]],
  ['操作', [
    ['touchSteer', '指のハンドル', [['buttons', '左右ボタン'], ['drag', 'なぞる']], 'なぞるは、置いた所から左右へずらした分だけ曲がります'],
    ['touchAccel', '指のアクセル', [['manual', '自分で踏む'], ['auto', '自動で踏む']], '自動は、ブレーキを離しているあいだ踏み続けます'],
    ['steerSens', 'ハンドルの速さ', [[.7, 'ゆっくり'], [1, 'ふつう'], [1.3, 'はやい']], ''],
    ['vibration', '振動', onoff, 'パッドの振動']]],
  ['操作の説明', null],
];
const TIPS = ['ブレーキは、まっすぐなうちに。曲がりながら踏むと外へふくらみます。', '前の車のすぐ後ろは風が弱く、直線で追いつけます。', 'トンネルの先は右の高速カーブ。出口の明るさに目を慣らして。', 'タイヤが鳴きはじめる少し手前が、いちばん速く曲がれます。', '橋の上は道幅がせまくなります。並ぶなら、その前で。', '縁石は使えます。草に落ちると、すぐには止まれません。'];
const MODES = { race: ['レース', '相手と順位を争います。'], time: ['タイムアタック', 'ひとりで、1 周の速さだけを追います。'], free: ['フリー走行', '周回も時間も気にせず、好きなだけ走れます。'] };

// コース。outline は形だけの絵（地図のデータを読む前でも出せるように、osaka-data.js・tokyo-data.js の道を 9m のずれまで間引いたもの）。
// city＝街のコース（1 周が長い・地図の権利の文を出す）。short＝狭い所の名前
export const COURSES = {
  aomisaki: { name: '蒼岬サーキット', short: '蒼岬' },
  osaka: { city: true, name: '大阪・環状線', short: '大阪', km: 10.32, note: '実際と同じ長さ。時速 60 km なら 1 周 約 10 分',
    outline: [491,-1250,500,-882,561,-713,573,-638,578,125,509,1257,414,1884,357,2137,320,2181,260,2192,-241,2126,-313,2086,-338,2032,-383,1791,-324,1341,-454,1101,-665,708,-682,645,-626,-45,-594,-772,-599,-1310,-637,-1840,-616,-2005,-620,-2155,-571,-2202,-430,-2221,-70,-2196,8,-2170,409,-1967,448,-1910,478,-1768] },
  tokyo: { city: true, name: '東京・都心環状線', short: '東京', km: 13.8, note: '実際と同じ長さ。時速 60 km なら 1 周 約 14 分',
    outline: [1303,-232,1361,-439,1376,-570,1869,-1551,1868,-1620,1812,-1644,1527,-1605,1275,-1660,1221,-1705,1156,-1866,1079,-1980,985,-2070,877,-2123,611,-2196,506,-2285,306,-2392,115,-2401,-81,-2432,-145,-2420,-382,-2317,-616,-2196,-675,-2188,-872,-2203,-1029,-2166,-1084,-2114,-1198,-1549,-1214,-1424,-1207,-1353,-1121,-1175,-1068,-1128,-898,-1029,-763,-845,-742,-783,-749,-718,-773,-657,-878,-461,-953,-367,-1025,-305,-1214,-249,-1266,-219,-1470,16,-1631,233,-1666,322,-1773,906,-1871,1091,-1903,1267,-1825,1455,-1762,1525,-1538,1563,-1394,1605,-1097,1642,-1045,1671,-940,1785,-771,1820,-718,1815,-574,1759,-291,1813,-11,1844,151,1845,205,1822,228,1762,234,1336,225,1283,176,1174,190,1105,462,696,503,661,608,619,660,578,751,459,891,319,936,185,1205,-89] },
};
export const OSM = '<a class="osm" data-f href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
// 街のコースの、読み込み中のコツ
const CTIPS = { osaka: ['ブレーキは、まっすぐなうちに。曲がりながら踏むと外へふくらみます。', '環状線は 4 車線の一方通行。前が詰まったら、早めに車線を変えます。', '壁に当たると、速さも気力も減ります。', '南の端のカーブは急です。看板が見えたら、もう減速。', '前の車のすぐ後ろは風が弱く、直線で追いつけます。', '勝負は、カーブの出口で前へ出るのが近道です。'],
  tokyo: ['都心環状線は 2 車線。横に並べるのは 1 台だけなので、抜く場所を先に決めて。', 'トンネルの出口は、先のカーブが見えにくい所です。出る前に少し速さを落として。', '江戸橋と浜崎橋のカーブはきつめです。看板が見えたら、もう減速。', '壁に当たると、速さも気力も減ります。', 'お堀のそばは、長いカーブがつづきます。アクセルを少しもどして、線をなめらかに。', '前の車のすぐ後ろは風が弱く、直線で追いつけます。'] };

export function createUI({ root, cars = [], colors = [], track: T, onAction = () => {}, exitHref, exitLabel = 'メニューへ戻る' } = {}) {
  root = root || document.body; const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const el = document.createElement('div'); el.className = 'cr'; root.appendChild(el);
  // ---- 保存と設定（知らない値・壊れた値は既定に戻す） ----
  const settings = { ...DEFAULTS }; { const s = store.get('settings') || {}; for (const k in DEFAULTS) { const d = DEFAULTS[k], v = s[k]; if (typeof v !== typeof d) continue; if (/^vol/.test(k)) { if (v >= 0 && v <= 1) settings[k] = v; continue; } const row = SET.flatMap((g) => g[1] || []).find((r) => r[0] === k); if (!row || row[2].some((o) => o[0] === v)) settings[k] = v; } }
  const ROWS = { course: Object.keys(COURSES).map((k) => [k, COURSES[k].short]), laps: [[1, '1'], [3, '3'], [5, '5'], [10, '10']], opponents: [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n, String(n)]), difficulty: [[0, 'やさしい'], [1, 'ふつう'], [2, '強い'], [3, '達人']], time: [['day', '昼'], ['sunset', '夕'], ['night', '夜']], weather: [['dry', '晴れ'], ['wet', '雨']] };
  // 街のコースは 1 周が長いので周回は 3 まで、いっしょに走る相手は 1〜2 台（約束 B2）
  const CITY = { laps: [[1, '1'], [2, '2'], [3, '3']], opponents: [[1, '1'], [2, '2']] }, isCity = (id) => !!COURSES[id]?.city, optsOf = (key) => (isCity(choice.course) && CITY[key]) || ROWS[key];
  // 周回と相手の数は、蒼岬と街で別々に覚える（大阪 → 東京 → 蒼岬と替えても、蒼岬の選びが戻る）
  const kept = {}, fitCourse = () => { for (const k of ['laps', 'opponents']) { const o = optsOf(k), v = choice[k]; if (!o.some((x) => x[0] === v)) { choice[k] = o.some((x) => x[0] === CHOICE[k]) ? CHOICE[k] : o[0][0]; } } };
  const keep = (from) => { const a = isCity(from), b = isCity(choice.course); if (a !== b) { kept[a] = { laps: choice.laps, opponents: choice.opponents }; Object.assign(choice, kept[b]); } fitCourse(); };
  const choice = { ...CHOICE, car: cars[0]?.id || '' }; { const c = store.get('choice') || {}; for (const k in ROWS) if ((CITY[k] || []).concat(ROWS[k]).some((o) => o[0] === c[k])) choice[k] = c[k]; if (MODES[c.mode]) choice.mode = c.mode; if (cars.some((x) => x.id === c.car)) choice.car = c.car; if (Number.isInteger(c.color) && colors[c.color]) choice.color = c.color; fitCourse(); }
  const saveChoice = () => store.set('choice', choice);
  const act = (t, d = {}) => { try { onAction(t, d); } catch (e) { console.error(e); } }, snd = (name) => act('sfx', { name });
  const carDef = () => cars.find((c) => c.id === choice.car) || cars[0] || { name: '-', spec: {} };
  const preview = () => act('preview', { car: choice.car, color: choice.color, carDef: carDef(), colorDef: colors[choice.color] });
  // 記録
  const courseId = () => T?.id || 'aomisaki', trim = (a) => { const n = {}; return a.filter((l) => (n[l.course] = (n[l.course] || 0) + 1) <= 30); };   // コースごとに 30 件。course の無い古い記録は蒼岬
  const readRec = () => { const r = store.get('records') || {}, ok = (l) => l && typeof l.time === 'number' && l.time > 5 && l.time < 36000; const st = r.stats || {}; const n = (v) => (typeof v === 'number' && v >= 0 && isFinite(v) ? v : 0);
    return { laps: trim((Array.isArray(r.laps) ? r.laps.filter(ok) : []).map((l) => ({ ...l, course: typeof l.course === 'string' && l.course ? l.course : 'aomisaki' })).sort((a, b) => a.time - b.time)), stats: { races: n(st.races), wins: n(st.wins), podiums: n(st.podiums), laps: n(st.laps), distance: n(st.distance) } }; };
  // ほかのタブで増えた記録を消さないよう、書く直前に読み直す（保存が使えない・無いときは手元の物のまま）
  const rec = readRec(), syncRec = () => { const r = store.get('records'); if (r && typeof r === 'object' && Array.isArray(r.laps)) Object.assign(rec, readRec()); };
  const saveRec = () => store.set('records', { laps: rec.laps, stats: rec.stats });
  const records = { get laps() { return rec.laps; }, get stats() { return rec.stats; }, best: (car, course = courseId()) => rec.laps.find((l) => l.course === course && (!car || l.car === car)) || null,
    addLap(l) { if (!(l && l.time > 5)) return { isBest: false, rank: 0 }; syncRec(); const course = l.course || courseId(), e = { course, time: l.time, car: l.car || choice.car, color: l.color ?? choice.color, timeOfDay: l.timeOfDay || choice.time, weather: l.weather || choice.weather, at: Date.now() }; const o = records.best('', course); rec.laps.push(e); rec.laps.sort((a, b) => a.time - b.time); const rank = rec.laps.filter((x) => x.course === course).indexOf(e) + 1; rec.laps = trim(rec.laps); rec.stats.laps++; saveRec(); return { isBest: !o || e.time < o.time, rank }; },
    addRace(r) { syncRec(); rec.stats.races++; if (r && r.pos === 1) rec.stats.wins++; if (r && r.pos <= 3) rec.stats.podiums++; if (r && r.distance > 0) rec.stats.distance += r.distance; saveRec(); } };

  // ---- コースの絵 ----
  const geos = {}, mkGeo = (T) => { if (!T) return null; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.x[i]); x1 = Math.max(x1, T.x[i]); z0 = Math.min(z0, T.z[i]); z1 = Math.max(z1, T.z[i]); }
    const st = T.startIndex || 0; let p = ''; for (let k = 0; k < T.n; k += T.step || 4) { const i = (st + k) % T.n; p += (k ? 'L' : 'M') + (T.x[i] - x0).toFixed(0) + ' ' + (T.z[i] - z0).toFixed(0); } let y0 = 1e9, y1 = -1e9; for (const y of T.y) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    let e = ''; for (let k = 0; k <= 200; k++) { const i = (st + Math.floor(k / 200 * (T.n - 1))) % T.n; e += (k ? 'L' : 'M') + (k * 2) + ' ' + (58 - (T.y[i] - y0) / (y1 - y0 || 1) * 52).toFixed(1); } return { x0, z0, w: x1 - x0, h: z1 - z0, path: p + 'Z', open: p, elev: e, up: y1 - y0, sx: T.x[st] - x0, sz: T.z[st] - z0, len: T.length, tall: z1 - z0 > x1 - x0 }; };
  let geo = mkGeo(T), goId = ''; if (geo) geos[courseId()] = geo;
  const geoOf = (id) => { if (geos[id]) return geos[id]; const o = COURSES[id]?.outline; if (!o) return null; const n = o.length / 2; return (geos[id] = { ...mkGeo({ n, x: o.filter((_, i) => !(i & 1)), z: o.filter((_, i) => i & 1), y: Array(n).fill(0), startIndex: 0, length: COURSES[id].km * 1000, step: 1 }), rough: true }); };
  const courseSVG = (extra = '', g = geo) => g ? `<svg class="crs${g.tall ? ' tall' : ''}" viewBox="-20 -20 ${(g.w + 40).toFixed(0)} ${(g.h + 40).toFixed(0)}" aria-hidden="true"><path class="c0" d="${g.path}"/><path class="c1" d="${g.path}"/>${extra}</svg>` : '';

  // ---- 部品 ----
  const SC = document.createElement('div'); let scr = null, data = {}, hist = {}, from = 'home', tab = 0, armed = 0, setBack = null, recC = choice.course, X = {};
  SC.style.cssText = 'position:absolute;inset:0;pointer-events:none'; 
  const head = (t, back = 1) => `<div class="hd">${back ? `<button class="bk" data-f data-act="back" aria-label="もどる">${IC.back}</button>` : ''}<h2>${t}</h2></div>`;
  const foot = (a = '決定') => `<div class="ft"><span class="k"><b>↑↓←→</b>えらぶ</span><span class="k"><b>Enter</b>${a}</span><span class="k"><b>Esc</b>もどる</span></div>`;
  const seg = (key, label, opts, val, hint = '', kind = 'c') => `<div class="row" data-f tabindex="0" data-row="${key}" data-kind="${kind}" data-hint="${esc(hint)}" role="group" aria-label="${label}"><span>${label}</span><div class="seg${opts.length > 5 ? ' many' : ''}">${opts.map((o, i) => `<button tabindex="-1" data-opt="${i}" class="${o[0] === val ? 'on' : ''}" aria-pressed="${o[0] === val}">${o[1]}</button>`).join('')}</div></div>`;
  const sld = (v, txt = '') => `<i style="transform:scaleX(${v})"></i><u style="left:${v * 100}%"></u>`;
  const slider = (key, label, v, hint) => `<div class="row" data-f tabindex="0" data-row="${key}" data-kind="v" data-hint="${esc(hint)}" role="slider" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v * 100)}"><span>${label}</span><div class="sld" data-sld="${key}"><div class="tr">${sld(v)}</div><span class="n">${Math.round(v * 100)}</span></div></div>`;
  const menu = (items, cls = '') => `<div class="menu ${cls}">${items.map((i) => i ? `<button data-f data-act="${i[0]}" class="${i[3] || ''}" data-hint="${esc(i[2] || '')}">${i[1]}</button>` : '<hr>').join('')}</div>`;
  const rel = (f, v) => { const a = cars.map((c) => f(c.spec || {})), lo = Math.min(...a), hi = Math.max(...a); return hi > lo ? .42 + .53 * (v - lo) / (hi - lo) : .7; };
  const BAR = [['加速', (s) => (s.power || 1) / (s.mass || 1) * (s.drive === 'AWD' ? 1.08 : 1)], ['最高速', (s) => Math.cbrt(s.power || 1) - (s.aero || 0) * .15], ['コーナー', (s) => (s.grip || 1) + (s.aero || 0) * .1 - (s.mass || 1200) / 9000], ['扱いやすさ', (s) => ({ AWD: 3, FR: 2, MR: 1.4 }[s.drive] || 2) - (s.power || 0) / 500]];
  const bars = (s) => BAR.map(([n, f]) => `<div><span>${n}</span><i style="--v:${rel(f, f(s)).toFixed(3)}"></i></div>`).join('');
  const drv = { FR: '後輪駆動', MR: '中央エンジン', AWD: '四輪駆動' };
  const carInner = () => { const c = carDef(), s = c.spec || {}, i = cars.indexOf(c); return { name: `<small>${esc(c.maker || '')}　${i + 1} / ${cars.length}</small><strong>${esc(c.name)}</strong>`, facts: `<div><b class="n">${Math.round((s.power || 0) * 1.35962)}</b><small>PS</small></div><div><b class="n">${Math.round(s.mass || 0)}</b><small>kg</small></div><div><b style="font-size:1.2em">${drv[s.drive] || esc(s.drive || '')}</b></div>`, bars: bars(s), desc: esc(c.desc || '') }; };
  const keysHTML = () => `<dl class="keys"><h4>キーボード</h4><dt>ハンドル・アクセル・ブレーキ</dt><dd>矢印 または WASD</dd><dt>サイドブレーキ</dt><dd>Space</dd><dt>変速（手動のとき）</dt><dd>E 上げる／Q 下げる</dd><dt>視点・後ろを見る</dt><dd>C／B</dd><dt>コースへ戻す・止める</dt><dd>R／Esc</dd><dt>パッシング（環状バトル）</dt><dd>F</dd>
<h4>パッド</h4><dt>ハンドル</dt><dd>左スティック</dd><dt>アクセル・ブレーキ</dt><dd>RT／LT</dd><dt>サイドブレーキ</dt><dd>A</dd><dt>変速（手動のとき）</dt><dd>RB 上げる／LB 下げる</dd><dt>視点・後ろを見る</dt><dd>Y／B</dd><dt>コースへ戻す・止める</dt><dd>View／Menu</dd><dt>パッシング（環状バトル）</dt><dd>X</dd>
<h4>指</h4><dt>ハンドル</dt><dd>画面の左下の左右ボタン</dd><dt>アクセル・ブレーキ</dt><dd>画面の右下。押しているあいだ効きます</dd><dt>止める・視点・コースへ戻す</dt><dd>画面の右上</dd><dt>パッシング（環状バトル）</dt><dd>画面の右側。勝負のときだけ出ます</dd></dl>`;
  const carName = (id) => cars.find((c) => c.id === id)?.name || id || '';
  const TOD = { day: '昼', sunset: '夕', night: '夜' };

  const VIEW = {
    title: () => `<div class="scr title" data-act="home">${courseSVG(geo ? `<circle r="11"><animateMotion dur="26s" repeatCount="indefinite" path="${geo.path}"/></circle>` : '')}<h1>AOMISAKI</h1><p class="jp">蒼岬</p><div class="btns"><button class="go pri" data-f data-act="home">はじめる</button>${exitHref ? `<a class="go" data-f href="${esc(exitHref)}">${esc(exitLabel)}</a>` : ''}</div></div>`,
    home: () => { const b = records.best('', choice.course); return `<div class="scr home">${head('AOMISAKI', 1)}${X.home ? X.home() : ''}${menu([['m:race', 'レース', MODES.race[1]], ['m:time', 'タイムアタック', MODES.time[1]], ['m:free', 'フリー走行', MODES.free[1]], 0, ['records', '記録', b ? `${COURSES[choice.course].name}の自己最高 ${fmtTime(b.time)}（${carName(b.car)}）` : 'まだ記録はありません。', 'sm'], ['settings', '設定', '補助・画質・音・操作を変えます。', 'sm'], ...(exitHref ? [['exit', esc(exitLabel), '', 'sm']] : [])], 'g2')}<p class="hint"></p>${foot()}</div>`; },
    car: () => { const c = carInner(); return `<div class="scr car">${head('車をえらぶ')}<div class="side"><div class="cyc" data-f tabindex="0" data-cyc="car" role="group" aria-label="車"><button tabindex="-1" data-step="-1" aria-label="前の車">${IC.prev}</button><div class="cn">${c.name}</div><button tabindex="-1" data-step="1" aria-label="次の車">${IC.next}</button></div><p class="desc">${c.desc}</p><div class="facts">${c.facts}</div><div class="bars">${c.bars}</div><p class="cname">${esc(colors[choice.color]?.name || '')}</p><div class="cols" data-f tabindex="0" data-cyc="color" role="group" aria-label="色">${colors.map((k, i) => `<button tabindex="-1" data-col="${i}" class="${i === choice.color ? 'on' : ''}" aria-label="${esc(k.name)}"><i style="background:${hex(k.hex)}"></i></button>`).join('')}</div><div class="btns"><button class="go pri wide" data-f data-main data-act="setup">この車にする</button></div></div>${foot()}</div>`; },
    setup: () => { const race = choice.mode === 'race', cid = choice.course, C = COURSES[cid], g = geoOf(cid); return `<div class="scr setup">${head(MODES[choice.mode][0])}<div class="two"><div><div class="pan">${seg('course', 'コース', ROWS.course, cid)}${race ? seg('laps', '周回', optsOf('laps'), choice.laps) + seg('opponents', '相手の数', optsOf('opponents'), choice.opponents) + seg('difficulty', '相手の強さ', ROWS.difficulty, choice.difficulty) : ''}${seg('time', '時間帯', ROWS.time, choice.time)}${seg('weather', '天気', ROWS.weather, choice.weather)}${TOUCH ? seg('touchAccel', 'アクセル', [['manual', '自分で踏む'], ['auto', '自動']], settings.touchAccel, '', 's') : ''}</div><div class="act btns"><button class="go pri wide" data-f data-main data-act="start">走る</button></div></div>
<div class="course${g?.tall ? ' tl' + (g.h < g.w * 1.6 ? ' sq' : '') : ''}">${courseSVG(g ? `<circle cx="${g.sx.toFixed(0)}" cy="${g.sz.toFixed(0)}" r="${g.tall ? 60 : 13}"/>` : '', g)}<div><h3>${C.name}<small class="n">${g ? (g.len / 1000).toFixed(2) : '-'} km${g && !C.note ? `　高低差 ${Math.round(g.up)} m` : ''}</small></h3>${C.note ? `<p class="nt">${C.note}</p>${OSM}` : g ? `<svg class="elev" viewBox="0 0 400 60" preserveAspectRatio="none" style="height:3.6em" aria-hidden="true"><path class="fill" d="${g.elev}L400 60L0 60Z"/><path d="${g.elev}"/></svg>` : ''}</div></div></div>${foot()}</div>`; },
    records: () => { const s = rec.stats, laps = rec.laps.filter((l) => l.course === recC); return `<div class="scr full">${head('記録')}<div class="tabs" role="tablist">${Object.keys(COURSES).map((k) => `<button data-f data-rec="${k}" role="tab" aria-selected="${k === recC}" class="${k === recC ? 'on' : ''}" aria-label="${COURSES[k].name}">${COURSES[k].short}</button>`).join('')}</div><div class="res"><div class="pan" tabindex="-1">${laps.length ? `<table><thead><tr><th></th><th>車</th><th class="o1">条件</th><th>1 周</th></tr></thead><tbody>${laps.slice(0, 10).map((l, i) => `<tr class="${i ? '' : 'me'}"><td class="n">${i + 1}</td><td><i style="background:${hex(colors[l.color]?.hex)}"></i>${esc(carName(l.car))}</td><td class="o1">${TOD[l.timeOfDay] || ''}・${l.weather === 'wet' ? '雨' : '晴れ'}</td><td class="n">${fmtTime(l.time)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">まだ記録はありません。1 周走ると、ここに残ります。</p>'}</div>
<dl class="st"><dt>レース</dt><dd class="n">${s.races} 回</dd><dt>優勝</dt><dd class="n">${s.wins} 回</dd><dt>3 位まで</dt><dd class="n">${s.podiums} 回</dd><dt>走った周</dt><dd class="n">${s.laps} 周</dd></dl></div><div class="act"><button class="go pri" data-f data-main data-act="back">もどる</button>${laps.length ? '<button class="go" data-f data-act="wipe">このコースの記録を消す</button>' : ''}</div></div>`; },
    settings: () => `<div class="scr full">${head('設定')}<div class="tabs" role="tablist">${SET.map((g, i) => `<button data-f data-tab="${i}" role="tab" aria-selected="${i === tab}" class="${i === tab ? 'on' : ''}">${g[0]}</button>`).join('')}</div><div class="set pan">${SET[tab][1] ? SET[tab][1].map((r) => r[2] ? seg(r[0], r[1], r[2], settings[r[0]], r[3], 's') : slider(r[0], r[1], settings[r[0]], r[3])).join('') : `<div data-f tabindex="0" style="outline:0">${keysHTML()}</div>`}</div><p class="hint"></p>${foot('変える')}</div>`,
    loading: () => { const id = COURSES[goId] ? goId : courseId(), g = geoOf(id) || geo, tips = CTIPS[id] || TIPS; return `<div class="scr full load">${courseSVG(g ? `<path class="c2" pathLength="1" stroke-dasharray="0 2" d="${g.open}"/>` : '', g)}<div class="ln"><p class="tip">${tips[Math.floor(Math.random() * tips.length)]}</p><b class="n">0</b></div><p class="hint" style="min-height:1.6em"></p>${isCity(id) ? OSM.replace(' data-f', '') : ''}</div>`; },
    pause: () => `<div class="scr">${head('一時停止', 0)}<div>${data.pos && (data.mode || 'race') === 'race' ? `<span class="n">${data.pos}</span> 位　` : ''}${data.lap ? `<span class="n">${data.lap}${data.laps ? ' / ' + data.laps : ''}</span> 周目` : ''}</div>${menu(data.mode === 'battle' ? [['resume', '続ける', ''], ['restart', '最初から', '相手をさがす所からやり直します。'], ['settings', '設定', ''], 0, ['quit', 'やめる', '相手をえらぶ画面へ戻ります。お金は減りません。', 'sm']] : [['resume', '続ける', ''], ['restart', '最初から', 'スタートからやり直します。'], ['settings', '設定', ''], ['replay', 'ここまでをリプレイ', ''], 0, ['quit', 'やめる', 'ホームへ戻ります。', 'sm']])}<p class="hint"></p>${foot()}</div>`,
    result: () => { const d = data, race = d.mode === 'race' && d.rows?.length; const laps = d.laps || [], bl = d.bestLap ?? (laps.length ? Math.min(...laps) : null); return `<div class="scr full">${head(race ? 'レース結果' : MODES[d.mode]?.[0] || '結果', 0)}<div class="big">${race ? (d.pos === 1 ? '<b style="font-size:3.4em;letter-spacing:.06em">優勝</b>' : `<b class="n">${d.pos ?? '-'}</b><span>位 / ${d.total ?? d.rows.length} 台</span>`) : `<b class="n" style="font-size:3.6em">${fmtTime(bl)}</b><span class="s1">最速の周</span>`}${d.newBest ? '<em>自己最高</em>' : ''}</div>
<div class="res"><div class="pan">${race ? `<table><thead><tr><th></th><th>ドライバー</th><th class="o1">車</th><th class="o1">最速の周</th><th>タイム</th></tr></thead><tbody>${d.rows.map((r, i) => `<tr class="${r.isPlayer ? 'me' : ''}"><td class="n">${r.pos ?? i + 1}</td><td><i style="background:${hex(r.color)}"></i>${esc(r.name)}</td><td class="o1">${esc(r.car || '')}</td><td class="n o1">${fmtTime(r.best)}</td><td class="n">${r.dnf ? '完走せず' : i === 0 || r.gap == null ? fmtTime(r.time) : fmtGap(r.gap)}</td></tr>`).join('')}</tbody></table>` : laps.length ? `<table><thead><tr><th>周</th><th></th><th>最速との差</th><th>時間</th></tr></thead><tbody>${laps.map((l, i) => `<tr class="${l === bl ? 'me' : ''}"><td class="n">${i + 1}</td><td></td><td class="n">${l === bl ? '' : fmtGap(l - bl)}</td><td class="n">${fmtTime(l)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">1 周走りきると、時間が残ります。</p>'}</div>
<dl class="st">${race ? `<dt>最速の周</dt><dd class="n ${d.newBest ? 'hi' : ''}">${fmtTime(bl)}</dd>` : ''}<dt>自己最高</dt><dd class="n">${fmtTime(records.best()?.time)}</dd>${d.totalTime ? `<dt>合計</dt><dd class="n">${fmtTime(d.totalTime)}</dd>` : ''}${d.topSpeed ? `<dt>最高速</dt><dd class="n">${Math.round(d.topSpeed * (settings.unit === 'mph' ? 2.23694 : 3.6))} ${settings.unit === 'mph' ? 'mph' : 'km/h'}</dd>` : ''}</dl></div>
<div class="act"><button class="go pri" data-f data-main data-act="restart">もう一度</button><button class="go" data-f data-act="replay">リプレイ</button><button class="go" data-f data-act="setup">条件を変える</button><button class="go" data-f data-act="quit">ホーム</button></div></div>`; },
    replay: () => `<div class="scr rep"><div class="live">リプレイ</div><div class="ctl"><div class="tl"><span class="n t0"></span><div class="sld" data-f tabindex="0" data-sld="seek" role="slider" aria-label="時間"><div class="tr">${sld(0)}</div></div><span class="n t1"></span></div><div class="bar"><button data-f data-main data-rc="toggle"></button>${[.25, .5, 1, 2].map((s) => `<button data-f data-rc="speed" data-v="${s}" class="n">×${s}</button>`).join('')}<button data-f data-rc="camera">視点</button><button data-f data-rc="target" data-v="1">車</button><button data-f data-rc="hide">隠す</button><button data-f data-rc="exit">終わる</button></div></div></div>`,
  };
  const q = (s) => SC.querySelector(s), qa = (s) => [...SC.querySelectorAll(s)];
  function patch() {
    if (scr === 'loading') { const p = clamp(+data.progress || 0, 0, 1), c = q('.c2'); if (c) c.setAttribute('stroke-dasharray', `${p.toFixed(4)} 2`); setT(q('.ln b'), Math.round(p * 100)); setT(q('.hint'), data.text || '準備しています'); }
    if (scr === 'replay') { const d = data.duration || 1, p = clamp((data.time || 0) / d, 0, 1); if (!dragging) { q('.sld i').style.transform = `scaleX(${p})`; q('.sld u').style.left = p * 100 + '%'; } setT(q('.t0'), fmtTime(data.time || 0).slice(0, -2)); setT(q('.t1'), fmtTime(d).slice(0, -2)); setT(q('[data-rc=toggle]'), data.paused ? '再生' : '止める'); qa('[data-rc=speed]').forEach((b) => b.classList.toggle('on', +b.dataset.v === (data.speed || 1))); setT(q('[data-rc=camera]'), data.camera ? '視点 ' + data.camera : '視点'); setT(q('[data-rc=target]'), data.target || '車'); }
  }
  const setT = (n, v) => { v = String(v); if (n && n._t !== v) { n._t = v; n.textContent = v; } };

  function more() { const p = q('.pan'); if (p) p.classList.toggle('more', p.scrollHeight - p.clientHeight - p.scrollTop > 6); }
  SC.addEventListener('scroll', more, true); window.addEventListener('resize', more);
  function show(name, d) {
    if (!VIEW[name]) return; if (name === scr && (name === 'loading' || name === 'replay')) { Object.assign(data, d); patch(); return; }
    const a = document.activeElement; if (scr && SC.contains(a)) hist[scr] = qa('[data-f]').indexOf(a);
    if (name === 'settings') { setBack = d?.from ? { s: d.from, d: d.data } : scr && scr !== 'settings' ? { s: scr, d: data } : { s: 'home' }; }
    if (name !== scr) toasts.replaceChildren(); if (name === 'records' && scr !== 'records') recC = choice.course; if (name === 'home' || name === 'title') goId = ''; scr = name; data = d || {}; armed = 0; SC.innerHTML = VIEW[name](data); setTimeout(more, 0); if (!SC.parentNode) el.appendChild(SC); el.classList.add('open'); prime = false; min(false); patch();
    const f = qa('[data-f]'), h = hist[name]; const t = name === 'home' || name === 'settings' ? f[h] || q('.menu [data-f]') || f.find((x) => !x.matches('.bk')) : name === 'setup' || name === 'car' || name === 'pause' || name === 'title' ? q('[data-main]') || f[0] : q('[data-main]') || f[0]; focus(t);
    if (name === 'car') preview(); X.shown && X.shown(name); act('screen', { screen: name }); loopOn();
  }
  function hide() { if (!scr) return; toasts.replaceChildren(); hist = { home: hist.home }; scr = null; if (SC.contains(document.activeElement)) document.activeElement.blur(); SC.innerHTML = ''; SC.remove(); el.classList.remove('open'); try { window.dispatchEvent(new Event('circuit:ui-hide')); } catch { /* */ } }
  function focus(n) { if (!n) return; try { n.focus({ preventScroll: true }); } catch { n.focus(); } const p = n.closest('.pan,.tabs'); if (p) n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const h = q('.hint'); if (h && scr !== 'loading') h.textContent = n.dataset.hint || ''; }
  const cur = () => { const a = document.activeElement; return SC.contains(a) ? a.closest('[data-f]') : null; };
  function rerender() { const i = qa('[data-f]').indexOf(cur()), st = q('.pan')?.scrollTop || 0; SC.innerHTML = VIEW[scr](data); SC.firstElementChild.style.animation = 'none'; const p = q('.pan'); if (p) p.scrollTop = st; more(); patch(); focus(qa('[data-f]')[i]); }

  // ---- 値を変える ----
  function set(key, value) { if (!(key in DEFAULTS)) return; settings[key] = value; store.set('settings', settings); act('setting', { key, value, settings }); if (key === 'unit') gaugeKey = ''; }
  function pick(row, idx) { const key = row.dataset.row, sys = row.dataset.kind === 's', opts = sys ? SET.flatMap((g) => g[1] || []).find((r) => r[0] === key)[2] : optsOf(key); idx = clamp(idx, 0, opts.length - 1); const v = opts[idx][0]; if ((sys ? settings : choice)[key] === v) return false; [...row.querySelectorAll('.seg button')].forEach((b, i) => { b.classList.toggle('on', i === idx); b.setAttribute('aria-pressed', i === idx); });
    if (sys) set(key, v); else { const from = choice.course; choice[key] = v; if (key === 'course') keep(from); saveChoice(); if (key === 'course') { rerender(); act('course', { course: v }); } if (key === 'time' || key === 'weather') act('env', { time: choice.time, weather: choice.weather, wet: choice.weather === 'wet' ? 1 : 0 }); } snd('uiMove'); return true; }
  function setVol(node, v) { v = Math.round(clamp(v, 0, 1) * 20) / 20; const row = node.closest('.row'), key = row.dataset.row; if (settings[key] === v) return; row.querySelector('i').style.transform = `scaleX(${v})`; row.querySelector('u').style.left = v * 100 + '%'; row.querySelector('.sld .n').textContent = Math.round(v * 100); row.setAttribute('aria-valuenow', Math.round(v * 100)); set(key, v); snd('uiMove'); }
  function cycle(kind, dir, abs) { if (kind === 'car') { const i = cars.indexOf(carDef()); choice.car = cars[(i + dir + cars.length) % cars.length].id; const c = carInner(); q('.cn').innerHTML = c.name; q('.desc').innerHTML = c.desc; q('.facts').innerHTML = c.facts; const nb = c.bars.match(/--v:[\d.]+/g); qa('.bars i').forEach((b, k) => b.style.setProperty('--v', nb[k].slice(4))); } else { choice.color = abs ?? (choice.color + dir + colors.length) % colors.length; qa('[data-col]').forEach((b, k) => b.classList.toggle('on', k === choice.color)); q('.cname').textContent = colors[choice.color]?.name || ''; } saveChoice(); snd('uiMove'); preview(); }
  const env = () => act('env', { time: choice.time, weather: choice.weather, wet: choice.weather === 'wet' ? 1 : 0 });
  function run(a, node) {
    if (a === 'back') return back(); if (a === 'exit') { location.href = exitHref; return; }
    if (a === 'quit' && scr === 'pause' || a === 'wipe') { if (armed !== a) { armed = a; node.textContent = a === 'wipe' ? 'もう一度押すと消えます' : 'もう一度押すと、やめます'; snd('uiNo'); return; } if (a === 'wipe') { syncRec(); rec.laps = rec.laps.filter((l) => l.course !== recC); saveRec(); snd('uiBack'); show('records'); return; } }
    if (X.run && X.run(a, node)) return;
    snd(a === 'start' ? 'uiStart' : a === 'quit' ? 'uiBack' : 'uiOk');
    if (a.startsWith('m:')) { choice.mode = a.slice(2); saveChoice(); show('car'); }
    else if (a === 'setup') { from = scr === 'result' ? 'result' : 'car'; if (from === 'result') resultData = data; show('setup'); env(); }
    else if (VIEW[a] && a !== 'replay') show(a, a === 'home' ? {} : undefined);
    else if (a === 'start') { goId = choice.course; act('start', { ...choice, wet: choice.weather === 'wet' ? 1 : 0 }); } else act(a);
  }
  let resultData = null;
  function back() {
    if (scr === 'title' || scr === 'loading' || scr === 'result') return; if (X.back && X.back(scr)) return; snd('uiBack');
    if (scr === 'pause') return act('resume'); if (scr === 'replay') return act('replayCtl', { cmd: 'exit' });
    if (scr === 'settings') { const b = setBack || { s: 'home' }; return show(b.s, b.d); } if (scr === 'setup') return from === 'result' ? show('result', resultData) : show('car'); show(scr === 'home' ? 'title' : 'home');
  }
  // ---- 動かす（キー・パッド共通） ----
  function nav(dx, dy) {
    if (scr === 'replay') min(false); const c = cur(), all = qa('[data-f]').filter((n) => n.offsetParent !== null || n.getClientRects().length); if (!all.length) return; if (!c) return focus(all[0]);
    if (dx) { if (c.dataset.kind === 'v') return setVol(c, settings[c.dataset.row] + dx * .05); if (c.dataset.row) { const b = [...c.querySelectorAll('.seg button')]; return void pick(c, b.findIndex((x) => x.classList.contains('on')) + dx); } if (c.dataset.cyc) return cycle(c.dataset.cyc, dx); if (c.dataset.sld === 'seek') return act('replayCtl', { cmd: 'seek', value: clamp((data.time || 0) + dx * 3, 0, data.duration || 0) }); }
    const r = c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bd = 1e9;
    for (const n of all) { if (n === c) continue; const b = n.getBoundingClientRect(); const ax = dx ? (dx > 0 ? b.left - r.right : r.left - b.right) : Math.max(0, b.left - r.right, r.left - b.right), ay = dy ? (dy > 0 ? b.top - r.bottom : r.top - b.bottom) : Math.max(0, b.top - r.bottom, r.top - b.bottom); const main = dx ? ax : ay, off = dx ? ay : ax; if (main < -6) continue; const s = Math.max(0, main) + off * 2.4 + (dx ? Math.abs(b.top + b.height / 2 - cy) : Math.abs(b.left - r.left)) * .06; if (s < bd) { bd = s; best = n; } }
    if (!best && dy) { const p = q('.pan'); if (p && p.scrollHeight > p.clientHeight) p.scrollTop += dy * 80; } if (best) { focus(best); X.onNav && X.onNav(best); snd('uiMove'); } else if (dy) { const p = c.closest('.pan'); if (p) p.scrollTop += dy * 80; }
  }
  function ok() { const c = cur(); if (scr === 'replay') min(false); if (!c) return focus(qa('[data-f]')[0]); if (c.dataset.row && c.dataset.kind !== 'v') { const b = [...c.querySelectorAll('.seg button')]; const i = b.findIndex((x) => x.classList.contains('on')); pick(c, (i + 1) % b.length); return; } if (c.dataset.cyc) { const m = q('[data-main]'); return focus(m); } if (c.tagName === 'BUTTON' || c.tagName === 'A') c.click(); }
  const tabTo = (d) => { if (X.tab && X.tab(d, scr)) return; if (scr === 'records') { const b = qa('[data-rec]'); b[(b.findIndex((x) => x.classList.contains('on')) + d + b.length) % b.length].click(); return; } if (scr !== 'settings') return; tab = (tab + d + SET.length) % SET.length; hist.settings = undefined; rerender(); focus(qa('.set [data-f]')[0]); snd('uiMove'); };
  let minimal = false; function min(b) { minimal = b; const r = q('.rep'); if (r) r.classList.toggle('min', b); }
  const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  const onKey = (e) => { if (!scr || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (k === 'Tab') return; let used = true; el.classList.remove('touch');
    if (KEYS[k]) nav(...KEYS[k]); else if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') { if (!e.repeat) ok(); } else if (k === 'Escape' || k === 'Backspace' || (k === 'KeyP' && scr === 'pause')) { if (!e.repeat) back(); } else if (k === 'KeyQ' || k === 'PageUp') tabTo(-1); else if (k === 'KeyE' || k === 'PageDown') tabTo(1); else if (scr === 'title' && !e.repeat && !/^(F\d|Shift|Caps|Num|Kana|Conv|NonC|Lang|Meta|Alt|Control)/.test(k)) run('home'); else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); } };
  // クリック・指
  let dragging = null, lastTouch = 0;
  SC.addEventListener('click', (e) => { const t = e.target; if (minimal) { min(false); return; } const s = t.closest('[data-step]'); if (s) { focus(s.closest('.cyc')); return cycle('car', +s.dataset.step); } const c = t.closest('[data-col]'); if (c) { focus(c.parentNode); return cycle('color', 0, +c.dataset.col); } const o = t.closest('[data-opt]'); if (o) { const r = o.closest('.row'); focus(r); return void pick(r, +o.dataset.opt); } const b = t.closest('[data-tab]'); if (b) { tab = +b.dataset.tab; rerender(); focus(q(`[data-tab="${tab}"]`)); snd('uiMove'); return; }
    const rt = t.closest('[data-rec]'); if (rt) { recC = rt.dataset.rec; rerender(); focus(q(`[data-rec="${recC}"]`)); snd('uiMove'); return; }
    const rc = t.closest('[data-rc]'); if (rc) { snd('uiMove'); if (rc.dataset.rc === 'hide') { min(true); ui.toast('画面にさわると、もどります'); } return act('replayCtl', { cmd: rc.dataset.rc, value: rc.dataset.v ? +rc.dataset.v : undefined }); } const a = t.closest('[data-act]'); if (a) run(a.dataset.act, a); });
  const sldAt = (e) => { const r = dragging.querySelector('.tr').getBoundingClientRect(), v = clamp((e.clientX - r.left) / r.width, 0, 1); if (dragging.dataset.sld === 'seek') { dragging.querySelector('i').style.transform = `scaleX(${v})`; dragging.querySelector('u').style.left = v * 100 + '%'; act('replayCtl', { cmd: 'seek', value: v * (data.duration || 0) }); } else setVol(dragging, v); };
  SC.addEventListener('pointerdown', (e) => { el.classList.toggle('touch', e.pointerType === 'touch' || document.documentElement.classList.contains('cr-touch')); const s = e.target.closest('[data-sld]'); if (s && !minimal) { dragging = s; focus(s.closest('[data-f]')); try { s.setPointerCapture(e.pointerId); } catch { /* */ } sldAt(e); e.preventDefault(); } });
  SC.addEventListener('pointermove', (e) => { if (dragging) return sldAt(e); if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) { const n = e.target.closest('[data-f]'); if (n && n !== cur()) focus(n); } });
  const endDrag = () => { dragging = null; }; SC.addEventListener('pointerup', endDrag); SC.addEventListener('pointercancel', endDrag);
  const noZoom = (e) => e.preventDefault(); document.addEventListener('gesturestart', noZoom); el.addEventListener('dblclick', noZoom);
  // パッド
  let raf = 0, prime = false, pprev = {}, rep = 0, repDir = '';
  function loopOn() { if (!raf) raf = requestAnimationFrame(padLoop); }
  function padLoop(t) { raf = 0; if (!scr) return; raf = requestAnimationFrame(padLoop); let ps; try { ps = navigator.getGamepads(); } catch { return; } const now = {}; let dx = 0, dy = 0, any = false; for (const p of ps || []) { if (!p) continue; any = true; const b = (i) => !!p.buttons[i]?.pressed; for (const i of [0, 1, 4, 5, 9]) if (b(i)) now[i] = true; if (b(12) || p.axes[1] < -.6) dy = -1; if (b(13) || p.axes[1] > .6) dy = 1; if (b(14) || p.axes[0] < -.6) dx = -1; if (b(15) || p.axes[0] > .6) dx = 1; }
    if (!any) return; const dir = dy ? 'y' + dy : dx ? 'x' + dx : ''; if (!prime) { prime = true; pprev = now; repDir = dir; rep = t + 450; return; } const hit = (i) => now[i] && !pprev[i]; const P = pprev; pprev = now;
    if (dir && (dir !== repDir || t > rep)) { rep = t + (dir !== repDir ? 380 : 110); repDir = dir; nav(dy ? 0 : dx, dy); } else if (!dir) repDir = ''; if (now[0] && !P[0]) ok(); else if (now[1] && !P[1]) back(); else if (now[9] && !P[9]) { if (scr === 'pause') back(); else ok(); } else if (now[4] && !P[4]) tabTo(-1); else if (now[5] && !P[5]) tabTo(1); }

  // ==== 走行中の表示 ====
  const H = document.createElement('div'); H.className = 'hud';
  H.innerHTML = `<div class="pl"><div class="pos"><small>順位</small><b class="n"></b><i class="n"></i></div><div class="lap"><small>周回</small><b class="n"></b><i class="n"></i></div></div><div class="near"><div><em></em><span class="n"></span></div><div><em></em><span class="n"></span></div></div><div class="ord"></div>
<div class="tm"><canvas></canvas><div class="sub"><small>自己最高</small><span class="n"></span><small>前の周</small><span class="n"></span></div><div class="sec n"><span></span><span></span><span></span></div></div><canvas class="map"></canvas><canvas class="gg"></canvas><div class="lamps"><span class="s">スリップ</span><span class="a">ABS</span><span class="t">TCS</span><span class="h">サイド</span></div>
<div class="ctr"><div class="lts"><i></i><i></i><i></i><i></i><i></i></div><div class="ww">${IC.uturn}逆走しています</div><div class="msg" role="status"><b></b><small></small></div></div>`;
  el.appendChild(H); const h = (s) => H.querySelector(s), D = { pos: h('.pos'), posN: h('.pos b'), posT: h('.pos i'), lap: h('.lap'), lapN: h('.lap b'), lapT: h('.lap i'), lapS: h('.lap small'), near: h('.near'), nr: [...H.querySelectorAll('.near div')], ord: h('.ord'), tc: h('.tm canvas'), sub: [...H.querySelectorAll('.sub span')], sec: [...H.querySelectorAll('.sec span')], secB: h('.sec'), map: h('.map'), gg: h('.gg'), lamps: [...H.querySelectorAll('.lamps span')], lts: h('.lts'), li: [...H.querySelectorAll('.lts i')], ww: h('.ww'), msg: h('.msg'), mb: h('.msg b'), ms: h('.msg small') };
  const toasts = document.createElement('div'); toasts.className = 'toasts'; el.appendChild(toasts);
  const cls = (n, c, b) => { b = !!b; const k = '_c' + c; if (n[k] !== b) { n[k] = b; n.classList.toggle(c, b); } }, vis = (n, b) => { b = !!b; if (n._v !== b) { n._v = b; n.style.visibility = b ? '' : 'hidden'; } };
  let hudOn = false, lay = '', gs = 1, dpr = 1, gaugeKey = '', gaugeBg = null, mapBg = null, mapS = null, ordN = [], W = 0, Hh = 0, bt = false;
  const ctxOf = (c, w, hh) => { c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr); c.style.width = w + 'px'; c.style.height = hh + 'px'; const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return g; };
  let gG, gT, gM, lastD = null;
  // 縦長の地図（大阪・東京）の高さの上限：指のボタン（input.js の並び）と速度計にかからない所まで
  function tallMax(small, por, tch) {
    if (!small && !tch) return Math.min(330 * gs, Hh * .44); D.map.style.height = '1px'; const top = D.map.getBoundingClientRect().top - el.getBoundingClientRect().top, sb = small && !por ? Hh - (D.gg.getBoundingClientRect().bottom - el.getBoundingClientRect().top) - 10 : 0, m = Math.min(W, Hh), k = small && por ? clamp(.202 * W, 62, 84) : clamp(.194 * m, 62, 104), man = settings.autoGear === false;
    if (small && !por) return clamp(Hh - sb - 14 - k * 1.22 - (man ? 56 : 0) - 10 - top, 70, 190);
    return clamp(Hh - (por && small ? sbOf() : 0) - 14 - k * (small ? 1.3 : 1.42) - 24 - 48 - (por && small ? 24 + 56 + (man ? 64 : 0) : 0) - 10 - top, 90, small ? 190 : 330);
  }
  const sbOf = () => { const n = document.createElement('i'); n.style.cssText = 'position:absolute;visibility:hidden;height:var(--cr-sb,env(safe-area-inset-bottom,0px))'; H.appendChild(n); const v = n.offsetHeight; n.remove(); return v; };
  function layout() {
    W = el.clientWidth || innerWidth; Hh = el.clientHeight || innerHeight; const tch = document.documentElement.classList.contains('cr-touch'), small = Math.min(W, Hh) < 560, por = Hh > W; el.classList.toggle('touch', tch || (el.classList.contains('touch') && !hudOn));
    lay = small ? 'ph' : tch ? 'pad' : 'pc'; H.className = 'hud' + (hudOn ? ' on' : '') + ' ' + lay + (small ? (por ? ' por' : ' lnd') : '') + (bt ? ' bt' : '') + (geo?.tall ? ' tall' : ''); dpr = Math.min(2, window.devicePixelRatio || 1); const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
    gs = small ? 1 : fs / 16 * (tch ? .9 : 1.04); const gw = small ? clamp(Math.min(por ? W - 160 : W - 4 * clamp(.194 * Hh, 62, 104) - 100, 250), 176, 250) : 290 * gs, gh = small ? 80 : 276 * gs; H.style.setProperty('--gh', gh + 'px'); gG = ctxOf(D.gg, gw, gh); gG._w = gw; gG._h = gh;
    const tw = small ? 150 : 260 * gs, th = small ? 58 : 74 * gs; gT = ctxOf(D.tc, tw, th); gT._w = tw; gT._h = th; D.tc.style.marginLeft = small ? '0' : 'auto'; if (small && !por) D.tc.style.margin = '0 auto';
    if (geo) { let mw = small ? (por ? (bt ? (W < 360 ? 64 : 88) : 118) : 124) : 218 * gs, pad = 9, k = (mw - pad * 2) / geo.w, mh = geo.h * k + pad * 2; if (geo.tall) { const lim = tallMax(small, por, tch); if (mh > lim) { mh = lim; k = (mh - pad * 2) / geo.h; mw = geo.w * k + pad * 2; } } gM = ctxOf(D.map, mw, mh); mapS = { k, pad, mw, mh }; const c = document.createElement('canvas'); c.width = D.map.width; c.height = D.map.height; const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < T.n; i += 4) g.lineTo(pad + (T.x[i] - geo.x0) * k, pad + (T.z[i] - geo.z0) * k); g.closePath(); g.strokeStyle = 'rgba(10,16,22,.6)'; g.lineWidth = small ? 5 : 6.5 * gs; g.stroke(); g.strokeStyle = PAPER; g.lineWidth = small ? 1.7 : 2.2 * gs; g.stroke(); const i = T.startIndex, x = pad + (T.x[i] - geo.x0) * k, y = pad + (T.z[i] - geo.z0) * k; g.strokeStyle = LAMP; g.lineWidth = 2; g.beginPath(); g.moveTo(x - T.rx[i] * 5, y - T.rz[i] * 5); g.lineTo(x + T.rx[i] * 5, y + T.rz[i] * 5); g.stroke(); mapBg = c; }
    gaugeKey = ''; last.g = last.t = last.m = ''; if (hudOn && lastD) hud.update(lastD);
  }
  const last = {}, A0 = Math.PI * .8, A1 = Math.PI * 2.2;
  function gauge(d) {
    const g = gG, w = g._w, hh = g._h, red = d.redline || 7500, mx = Math.max(d.maxRpm || red * 1.06, red * 1.03), rp = clamp((d.rpm || 0) / mx, 0, 1), rr = red / mx, un = settings.unit === 'mph' ? 2.23694 : 3.6, sp = Math.round(Math.abs(d.speed || 0) * un), blink = d.limiter || rp > rr * .985 ? (performance.now() / 70 & 1) : 0, near = rp > rr * .93, gear = d.gear < 0 ? 'R' : d.gear === 0 ? 'N' : d.gear ?? 1, th = clamp(d.throttle || 0, 0, 1), br = clamp(d.brake || 0, 0, 1);
    const key = [(rp * 400) | 0, sp, gear, (th * 40) | 0, (br * 40) | 0, blink, near, (d.boost || 0) * 20 | 0].join(); if (key === last.g) return; last.g = key;
    const k2 = lay + w + red + '|' + mx + settings.unit; if (k2 !== gaugeKey) { gaugeKey = k2; gaugeBg = document.createElement('canvas'); gaugeBg.width = D.gg.width; gaugeBg.height = D.gg.height; const b = gaugeBg.getContext('2d'); b.setTransform(dpr, 0, 0, dpr, 0, 0); b.lineCap = 'butt';
      if (lay === 'ph') { b.fillStyle = 'rgba(10,16,22,.52)'; b.beginPath(); b.roundRect ? b.roundRect(0, 0, w, hh, 10) : b.rect(0, 0, w, hh); b.fill(); }
      else { const s = gs, cx = w / 2, cy = 142 * s, R = 116 * s; const gr = b.createRadialGradient(cx, cy, 0, cx, cy, R * 1.16); gr.addColorStop(0, 'rgba(10,16,22,.66)'); gr.addColorStop(.72, 'rgba(10,16,22,.5)'); gr.addColorStop(1, 'rgba(10,16,22,0)'); b.fillStyle = gr; b.fillRect(0, 0, w, hh); b.lineWidth = 1.5 * s; b.strokeStyle = 'rgba(241,244,242,.4)'; b.beginPath(); b.arc(cx, cy, R + 7 * s, A0, A0 + (A1 - A0) * rr); b.stroke(); b.strokeStyle = '#ff5a45'; b.lineWidth = 4 * s; b.beginPath(); b.arc(cx, cy, R + 6 * s, A0 + (A1 - A0) * rr, A1); b.stroke();
        b.textAlign = 'center'; b.textBaseline = 'middle'; b.font = `600 ${13 * s}px ${NUM}`; for (let r = 0; r <= mx + 1; r += 500) { const a = A0 + (A1 - A0) * r / mx, big = r % 1000 === 0, c = Math.cos(a), si = Math.sin(a), hot = r >= red; b.strokeStyle = b.fillStyle = hot ? '#ff8a78' : 'rgba(241,244,242,.8)'; b.lineWidth = (big ? 1.8 : 1) * s; b.beginPath(); b.moveTo(cx + c * (R - 9 * s), cy + si * (R - 9 * s)); b.lineTo(cx + c * (R - (big ? 17 : 13) * s), cy + si * (R - (big ? 17 : 13) * s)); b.stroke(); if (big) b.fillText(r / 1000, cx + c * (R - 28 * s), cy + si * (R - 28 * s)); }
        b.strokeStyle = 'rgba(241,244,242,.2)'; b.lineWidth = 9 * s; b.beginPath(); b.arc(cx, cy, R, A0, A1); b.stroke(); b.font = `500 ${13 * s}px ${NUM}`; b.fillStyle = 'rgba(241,244,242,.85)'; b.fillText(settings.unit === 'mph' ? 'mph' : 'km/h', cx, cy + 34 * s); } }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, D.gg.width, D.gg.height); g.drawImage(gaugeBg, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); const col = blink ? '#fff' : near ? '#ff5a45' : rp > rr * .8 ? LAMP : PAPER; g.textBaseline = 'middle';
    if (lay === 'ph') { const x0 = 12, x1 = w - 12, n = 26; for (let i = 0; i < n; i++) { const u = (i + 1) / n, on = u <= rp + .5 / n, hot = u > rr; g.fillStyle = on ? (hot && !blink ? '#ff5a45' : col) : hot ? 'rgba(255,90,69,.4)' : 'rgba(241,244,242,.24)'; g.fillRect(x0 + (x1 - x0) * i / n, 9, (x1 - x0) / n - 1.5, 8); }
      g.textAlign = 'center'; g.fillStyle = near ? '#ff7a66' : LAMP; g.font = `700 38px ${NUM}`; g.fillText(gear, x0 + 17, 50); g.fillStyle = '#fff'; g.font = `700 48px ${NUM}`; g.textAlign = 'right'; g.fillText(sp, w / 2 + 46, 50); g.font = `500 12px ${NUM}`; g.fillStyle = 'rgba(241,244,242,.85)'; g.textAlign = 'left'; if (w > 190) g.fillText(settings.unit === 'mph' ? 'mph' : 'km/h', w / 2 + 51, 61);
      const by = 26, bh = 44; g.fillStyle = 'rgba(241,244,242,.22)'; g.fillRect(x1 - 14, by, 5, bh); g.fillRect(x1 - 5, by, 5, bh); g.fillStyle = '#ff6552'; g.fillRect(x1 - 14, by + bh * (1 - br), 5, bh * br); g.fillStyle = GOOD; g.fillRect(x1 - 5, by + bh * (1 - th), 5, bh * th); return; }
    const s = gs, cx = w / 2, cy = 142 * s, R = 116 * s; g.lineCap = 'butt'; g.strokeStyle = col; g.lineWidth = 9 * s; if (rp > .002) { g.beginPath(); g.arc(cx, cy, R, A0, A0 + (A1 - A0) * rp); g.stroke(); const a = A0 + (A1 - A0) * rp; g.strokeStyle = '#fff'; g.lineWidth = 2.5 * s; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 12 * s), cy + Math.sin(a) * (R - 12 * s)); g.lineTo(cx + Math.cos(a) * (R + 9 * s), cy + Math.sin(a) * (R + 9 * s)); g.stroke(); }
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `700 ${66 * s}px ${NUM}`; g.fillText(sp, cx, cy - 8 * s); g.fillStyle = near ? (blink ? '#fff' : '#ff7a66') : LAMP; g.font = `700 ${44 * s}px ${NUM}`; g.fillText(gear, cx, cy + 74 * s);
    const bar = (x, v, c) => { const y = cy + 52 * s, l = 40 * s, bw = 6 * s; g.fillStyle = 'rgba(241,244,242,.24)'; g.fillRect(x, y, bw, l); g.fillStyle = c; g.fillRect(x, y + l * (1 - v), bw, l * v); }; bar(cx - 46 * s, br, '#ff6552'); bar(cx + 40 * s, th, GOOD);
    if (d.boost != null) { g.fillStyle = 'rgba(241,244,242,.24)'; g.fillRect(cx - 26 * s, cy + 102 * s, 52 * s, 3 * s); g.fillStyle = PAPER; g.fillRect(cx - 26 * s, cy + 102 * s, 52 * s * clamp(d.boost / 1.2, 0, 1), 3 * s); }
  }
  function times(d) { const t = Math.floor((d.lapTime || 0) * 50), dl = d.delta == null ? null : Math.round(d.delta * 100), key = t + '|' + dl + d.invalid; if (key === last.t) return; last.t = key; const g = gT, w = g._w, small = lay === 'ph', s = small ? .74 : gs, lft = small && Hh > W, ctr = small && !lft; g.clearRect(0, 0, w, g._h); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 5 * dpr; const x = lft ? 0 : ctr ? w / 2 : w; g.textAlign = lft ? 'left' : ctr ? 'center' : 'right'; g.textBaseline = 'middle'; g.fillStyle = d.invalid ? '#ff9d90' : '#fff'; g.font = `600 ${37 * s}px ${NUM}`; g.fillText(fmtTime((d.lapTime || 0)).slice(0, -1), x, 21 * s);
    if (dl != null) { const v = dl / 100, c = v <= 0 ? GOOD : BAD, tx = fmtGap(v, 2); g.font = `600 ${22 * s}px ${NUM}`; g.fillStyle = c; g.fillText(tx, x, 54 * s); if (!small) { const L = 96 * s, bx = w - 84 * s - L; g.shadowBlur = 0; g.fillStyle = 'rgba(241,244,242,.28)'; g.fillRect(bx, 53 * s, L, 2 * s); g.fillStyle = c; const p = clamp(v / 1.5, -1, 1) * L / 2; g.fillRect(bx + L / 2 + Math.min(0, p), 50 * s, Math.abs(p), 8 * s); g.fillStyle = '#fff'; g.fillRect(bx + L / 2 - 1, 48 * s, 2, 12 * s); } } g.shadowBlur = 0; }
  function map(d) { if (!gM || !d.cars) return; let key = ''; for (const c of d.cars) key += (c.x * mapS.k * 2 | 0) + ',' + (c.z * mapS.k * 2 | 0) + ';'; if (key === last.m) return; last.m = key; const g = gM; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, D.map.width, D.map.height); g.drawImage(mapBg, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); const r = lay === 'ph' ? 3.2 : 4 * gs; for (let p = 0; p < 2; p++) for (const c of d.cars) { if (!!c.isPlayer !== !!p) continue; g.beginPath(); g.arc(mapS.pad + (c.x - geo.x0) * mapS.k, mapS.pad + (c.z - geo.z0) * mapS.k, p ? r * 1.4 : r, 0, 7); g.fillStyle = p ? LAMP : hex(c.color); g.fill(); g.strokeStyle = p ? '#0a1016' : 'rgba(255,255,255,.85)'; g.lineWidth = p ? 2 : 1; g.stroke(); } }
  let ordT = 0;
  function order(l) { const n = performance.now(), sig = l.length; if (n - ordT < 160 && ordN.length === sig) return; ordT = n; while (ordN.length < l.length) { const r = document.createElement('div'); r.innerHTML = '<span class="n"></span><i></i><em></em><span class="n"></span>'; D.ord.appendChild(r); ordN.push(r); } while (ordN.length > l.length) ordN.pop().remove();
    if (!D.ord._m) D.ord._m = new Map(); l.forEach((o, i) => { const id = o.id ?? o.name; let r = ordN.find((x) => x._id === id); if (!r) { r = ordN.find((x) => x._id == null || !l.some((y) => (y.id ?? y.name) === x._id)); if (!r) return; r._id = id; r.children[1].style.background = hex(o.color); r.children[2].textContent = o.name; r.classList.toggle('me', !!o.isPlayer); } if (r._i !== i) { r._i = i; r.style.transform = `translateY(${i * 2.1}em)`; } setT(r.children[0], o.pos ?? i + 1); setT(r.children[3], o.isPlayer ? '' : o.out ? '—' : o.gap == null ? '' : fmtGap(o.gap, 1)); }); }
  const hud = {
    setBattle(b) { b = !!b; if (b !== bt) { bt = b; if (hudOn) layout(); else H.classList.toggle('bt', b); } },
    show(b) { hudOn = !!b; if (b) layout(); else H.classList.remove('on'); D.msg.classList.remove('on'); },
    update(d) {
      if (!hudOn || !d) return; lastD = d; const race = d.mode === 'race' || (d.mode == null && d.total > 1);
      cls(D.pos, 'x', 0); if (D.pos._d !== race) { D.pos._d = race; D.pos.style.display = race ? '' : 'none'; D.ord.style.visibility = race ? '' : 'hidden'; } if (race) { setT(D.posN, d.pos ?? '-'); setT(D.posT, '/' + (d.total ?? '-')); }
      setT(D.lapN, Math.max(1, d.lap ?? 1)); setT(D.lapT, d.laps ? '/' + d.laps : ''); gauge(d); times(d); map(d);
      setT(D.sub[0], fmtTime(d.bestLap)); setT(D.sub[1], fmtTime(d.lastLap)); if (d.sectors) for (let i = 0; i < 3; i++) { const s = d.sectors[i], n = D.sec[i]; setT(n, s ? (s.diff != null ? fmtGap(s.diff, 2) : (s.time ?? 0).toFixed(2)) : 'S' + (i + 1)); cls(n, 'g', s && s.diff <= 0); cls(n, 'b', s && s.diff > 0); } vis(D.secB, !!d.sectors);
      if (lay === 'ph') { const nr = [d.ahead, d.behind]; if (race) for (let i = 0; i < 2; i++) { const o = nr[i]; vis(D.nr[i], o); if (o) { setT(D.nr[i].children[0], (i ? '後 ' : '前 ') + o.name); setT(D.nr[i].children[1], Math.abs(o.gap).toFixed(1)); } } vis(D.near, race); } else if (race && d.order) order(d.order);
      cls(D.lamps[0], 'on', d.slip > .12); cls(D.lamps[1], 'on', d.abs); cls(D.lamps[2], 'on', d.tcs); cls(D.lamps[3], 'on', d.handbrake > .3);
      const L = d.lights ?? -1; cls(D.lts, 'on', L >= 0); if (L >= 0) for (let i = 0; i < 5; i++) cls(D.li[i], 'r', i < L); cls(D.ww, 'on', d.wrongWay);
    },
  };
  const rs = () => { if (hudOn) layout(); }; const mo = new MutationObserver(rs); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  let ro = null; if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(rs); ro.observe(el); } window.addEventListener('resize', rs); window.addEventListener('keydown', onKey, true);
  const gpOn = () => ui.toast('コントローラーをつなぎました'), gpOff = () => ui.toast('コントローラーがはずれました'); window.addEventListener('gamepadconnected', gpOn); window.addEventListener('gamepaddisconnected', gpOff);
  if (typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches) el.classList.add('touch');
  let msgT = 0;
  const ui = {
    setTrack(t) { if (!t || t === T) return; T = t; geo = mkGeo(T); geos[courseId()] = geo; mapBg = gM = null; last.m = ''; if (hudOn) layout(); if (scr === 'title' || scr === 'setup' || scr === 'home') rerender(); },
    extend(x) { X = x || {}; Object.assign(VIEW, X.views); if (scr === 'home') rerender(); }, rerender: () => scr && rerender(), focus, sfx: snd, hudEl: H, goCourse(id) { goId = id; }, svg: (id, extra) => courseSVG(extra, geoOf(id)), head, foot, IC,
    show, hide, hud, settings, choice, records, set, get screen() { return scr; }, el,
    assist: () => ({ abs: settings.abs, tcs: settings.tcs, stability: settings.stability, autoGear: settings.autoGear, steerHelp: settings.steerHelp, brakeHelp: settings.brakeHelp, line: settings.line }),
    message(text, sub = '', kind = 'info', ms = 1800) { D.mb.textContent = text; D.ms.textContent = sub; D.ms.style.display = sub ? '' : 'none'; D.msg.className = 'msg ' + kind; D.msg.style.setProperty('--ms', ms + 'ms'); void D.msg.offsetWidth; D.msg.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => D.msg.classList.remove('on'), ms + 60); },
    toast(text, ms = 2600) { const to = bt && hudOn && !scr ? h('.ctr') : el; if (toasts.parentNode !== to) to.prepend(toasts); const t = document.createElement('div'); t.textContent = text; toasts.replaceChildren(t); setTimeout(() => t.remove(), ms); },
    dispose() { scr = null; cancelAnimationFrame(raf); mo.disconnect(); ro && ro.disconnect(); window.removeEventListener('resize', rs); window.removeEventListener('resize', more); window.removeEventListener('keydown', onKey, true); window.removeEventListener('gamepadconnected', gpOn); window.removeEventListener('gamepaddisconnected', gpOff); document.removeEventListener('gesturestart', noZoom); el.remove(); css.remove(); },
  };
  return ui;
}
