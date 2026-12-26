// 入力（キーボード・パッド・指）。three.js に依存しない。
// ------------------------------------------------------------------
// const input = createInput({ el, getSettings })
//   el           … 指の操作ボタンを入れる要素（画面いっぱいの要素。ui の root と同じでよい）
//   getSettings  … () => ui.settings（読むのは touchSteer / touchAccel / autoGear / vibration / steerSens）
// input.poll(dt, speed /*m/s*/) → 毎フレーム 1 回。戻り値（同じ object を使い回す）
//   { steer:-1..1(+=右), throttle:0..1, brake:0..1, handbrake:0..1, shiftUp, shiftDown,      … 物理へそのまま渡せる
//     camera, pause, reset,   … 押した瞬間だけ true
//     passing,                … ［パッシング］を押した瞬間だけ true（setPassingVisible(true) のあいだだけ）
//     lookBack,               … 押しているあいだ true
//     any }                   … 何か押した瞬間 true（リプレイを止める等）
// input.device          'key'|'pad'|'touch'（最後に使ったもの）
// input.rumble(strong 0..1, weak 0..1, ms)   パッドの振動（Android は本体の振動）。設定 vibration=false なら何もしない
// input.setTouchVisible(b)  指のボタンを出す/消す。html に class "cr-touch" が付き、HUD の並びも指用になる
// input.setPassingVisible(b, hot?)  環状バトルの［パッシング］を出す/消す（はじめは消えている。キー・パッドもこのあいだだけ効く）。hot=true で光って「いま届く」を知らせる。毎フレーム呼んでよい
//                       hot でないとき（まだ届かない）は薄く見せ、押すと window に 'circuit:passing-miss' を出す（ui-battle.js が受けて「まだ遠い」を出す。poll の passing は今までどおり true）
// input.touchCapable    指で遊ぶ端末らしいとき true（main は setTouchVisible(input.touchCapable && レース中) でよい）
// input.flush()         たまった「押した瞬間」を捨て、押しっぱなしを離す（ui の画面が閉じたときは自動で呼ばれる）
// input.dispose()
// キー：WASD/矢印=ハンドル・アクセル・ブレーキ  Space=サイド  Q/E=変速  C=カメラ  R=復帰  Esc/P=止める  B=後ろ  F=パッシング
// パッド(standard)：左スティック/十字=ハンドル RT=アクセル LT=ブレーキ A=サイド LB/RB=変速 Y=カメラ B=後ろ X=パッシング View=復帰 Menu=止める
// 決めごと：フォーカスを失う・タブが隠れる・パッドが抜けると全部離す（パッドが抜けたときは pause も出す）。
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const KEY = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'hand', KeyB: 'look', KeyE: 'shiftUp', KeyQ: 'shiftDown', KeyC: 'camera', KeyR: 'reset', Escape: 'pause', KeyP: 'pause', KeyF: 'passing',
};
const EDGE = { shiftUp: 1, shiftDown: 1, camera: 1, reset: 1, pause: 1, passing: 1 };

const CSS = `
.crt{position:absolute;inset:0;z-index:30;display:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;
 --sl:var(--cr-sl,env(safe-area-inset-left,0px));--sr:var(--cr-sr,env(safe-area-inset-right,0px));--sb:var(--cr-sb,env(safe-area-inset-bottom,0px));--st:var(--cr-st,env(safe-area-inset-top,0px));
 --k:clamp(62px,19.4vmin,104px);--g:8px;color:#f3f5f4}
.crt.on{display:block}
.crt .b{position:absolute;box-sizing:border-box;display:grid;place-items:center;border-radius:14px;background:rgba(9,15,21,.34);border:1px solid rgba(243,245,244,.3);transition:background .08s,border-color .08s,transform .08s;pointer-events:none}
.crt .b svg{width:44%;max-width:40px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;overflow:visible}
.crt .b.d{background:rgba(247,225,75,.86);border-color:#f7e14b;color:#0b1118;transform:scale(.965)}
.crt .b i{font:600 12px/1.1 system-ui,-apple-system,"Hiragino Sans","Yu Gothic UI",sans-serif;font-style:normal;letter-spacing:.04em}
.crt .D i,.crt .U i{font-size:22px}
.crt .L,.crt .R{width:var(--k);height:calc(var(--k)*1.22);bottom:calc(var(--sb) + 14px)}
.crt .L{left:calc(var(--sl) + 12px)}.crt .R{left:calc(var(--sl) + 12px + var(--k) + var(--g))}
.crt .A,.crt .B{width:var(--k);bottom:calc(var(--sb) + 14px)}
.crt .A{right:calc(var(--sr) + 12px);height:calc(var(--k)*1.42)}.crt .B{right:calc(var(--sr) + 12px + var(--k) + var(--g));height:calc(var(--k)*1.22)}
.crt.auto .A{display:none}.crt.auto .B{right:calc(var(--sr) + 12px);width:calc(var(--k)*1.5);height:calc(var(--k)*1.42)}
.crt .H{right:calc(var(--sr) + 12px);bottom:calc(var(--sb) + 14px + var(--k)*1.42 + 24px);width:max(60px,calc(var(--k)*.72));height:48px;border-radius:12px}
.crt .D,.crt .U{display:none;bottom:calc(var(--sb) + 14px + var(--k)*1.22 + var(--g));width:max(48px,calc(var(--k)*.72));height:48px;border-radius:12px}
.crt.man .D,.crt.man .U{display:grid}.crt .D{left:calc(var(--sl) + 12px)}.crt .U{left:calc(var(--sl) + 12px + max(48px,var(--k)*.72) + var(--g))}
/* パッシング（環状バトルだけ）。ほかのボタンと 24px あける */
.crt .F{display:none;right:calc(var(--sr) + 12px + max(60px,var(--k)*.72) + 24px);bottom:calc(var(--sb) + 14px + var(--k)*1.42 + 24px);width:92px;height:56px;border-radius:12px;align-content:center;gap:1px}.crt.fight .F{display:grid}.crt .F:not(.hot){opacity:.62;border-style:dashed}.crt .F svg{width:24px}.crt .F i{font-size:12px;letter-spacing:0}
.crt .F.hot:not(.d){background:rgba(247,225,75,.92);border-color:#fff;color:#0b1118;animation:crtf .7s ease-in-out infinite alternate}@keyframes crtf{to{box-shadow:0 0 0 5px rgba(247,225,75,.35),0 0 22px rgba(247,225,75,.7)}}
@media (prefers-reduced-motion:reduce){.crt .F.hot:not(.d){animation:none;box-shadow:0 0 0 4px rgba(247,225,75,.45)}}
.crt .P,.crt .C,.crt .X{top:calc(var(--st) + 8px);width:44px;height:44px;border-radius:12px}.crt .P svg,.crt .C svg,.crt .X svg{width:20px}
.crt .X{align-content:center;gap:1px}.crt .X i{font-size:12px;letter-spacing:0}
.crt .P{right:calc(var(--sr) + 10px)}.crt .C{right:calc(var(--sr) + 60px)}.crt .X{right:calc(var(--sr) + 110px)}
.crt.drag .L,.crt.drag .R{display:none}
.crt .W{display:none;left:calc(var(--sl) + 12px);bottom:calc(var(--sb) + 22px);width:calc(var(--k)*2 + 8px);height:calc(var(--k)*.86);border-radius:999px}
.crt.drag .W{display:block}
.crt .W u{position:absolute;left:50%;top:50%;width:calc(var(--k)*.72);height:calc(var(--k)*.72);margin:calc(var(--k)*-.36) 0 0 calc(var(--k)*-.36);border-radius:50%;background:rgba(243,245,244,.9);box-shadow:0 2px 10px rgba(0,0,0,.35);will-change:transform}
.crt .W::before{content:"";position:absolute;left:50%;top:22%;bottom:22%;width:1px;background:rgba(243,245,244,.45)}
@media (orientation:portrait) and (max-width:600px){.crt{--k:clamp(62px,20.2vw,84px);--g:6px}.crt .A,.crt.auto .B{height:calc(var(--k)*1.3)}.crt .H{bottom:calc(var(--sb) + 14px + var(--k)*1.3 + 24px)}.crt .F{right:calc(var(--sr) + 12px);bottom:calc(var(--sb) + 14px + var(--k)*1.3 + 96px)}.crt.man .F{bottom:calc(var(--sb) + 14px + var(--k)*1.3 + 160px)}}
`;
const I = {
  pass: '<svg viewBox="0 0 24 24"><path d="M13 5c5 0 8 3 8 7s-3 7-8 7c-2-4-2-10 0-14ZM9 7 3 6M8.4 12H2.5M9 17l-6 1"/></svg>',
  l: '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg>', r: '<svg viewBox="0 0 24 24"><path d="m9 4 8 8-8 8"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  cam: '<svg viewBox="0 0 24 24"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4.4h4.4"/></svg>',
};

// 左右ボタン・キーのハンドル（v は m/s）：top＝切れる上限、up＝切る速さ、dn＝戻す速さ（1 秒あたり）。速いほどゆっくり切る
export const steerRates = (v) => ({ top: 1 - .34 * clamp((v - 12) / 58, 0, 1), up: 1.3 + 3 / (1 + v * v / 900), dn: 6 + 3 / (1 + v / 25) });

export function createInput({ el, getSettings } = {}) {
  el = el || document.body;
  const S = () => (getSettings && getSettings()) || {};
  const held = new Set(), edges = {}, sm = { steer: 0, thr: 0, brk: 0, hand: 0 };
  const out = { steer: 0, throttle: 0, brake: 0, handbrake: 0, shiftUp: false, shiftDown: false, camera: false, pause: false, reset: false, passing: false, lookBack: false, any: false, device: 'key' };
  let any = false, visible = false, disposed = false, fight = false;
  const touchCapable = typeof matchMedia !== 'undefined' && (matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 1 && !matchMedia('(pointer:fine)').matches));
  const api = { device: touchCapable ? 'touch' : 'key', touchCapable };
  const setDev = (d) => { api.device = out.device = d; };

  // ---- キーボード（e.code を使うので日本語入力中でも同じに動く） ----
  const typing = (t) => t && (t.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range'));
  const onDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = KEY[e.code]; if (!k || typing(e.target)) return;
    if (visible || !e.target.closest || !e.target.closest('button,a')) e.preventDefault();
    if (e.repeat || held.has(e.code)) return;                          // 自動くり返しは無視
    held.add(e.code); setDev('key'); any = true; if (EDGE[k]) edges[k] = true;
  };
  const onUp = (e) => { held.delete(e.code); if (e.key === 'Meta') held.clear(); }; // mac は Cmd 中の keyup が来ない
  const down = (k) => { for (const c of held) if (KEY[c] === k) return true; return false; };

  // ---- 指 ----
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const tl = document.createElement('div'); tl.className = 'crt'; tl.setAttribute('aria-hidden', 'true');
  tl.innerHTML = `<div class="b L">${I.l}</div><div class="b R">${I.r}</div><div class="b W"><u></u></div><div class="b A"><i>アクセル</i></div><div class="b B"><i>ブレーキ</i></div>
<div class="b H"><i>サイド<br>ブレーキ</i></div><div class="b D"><i>−</i></div><div class="b U"><i>＋</i></div><div class="b P">${I.pause}</div><div class="b C">${I.cam}</div><div class="b X">${I.reset}<i>戻す</i></div><div class="b F">${I.pass}<i>パッシング</i></div>`;
  el.appendChild(tl);
  const E = {}; for (const c of 'LRWABHDUPCXF') E[c] = tl.querySelector('.' + c); const knob = E.W.firstElementChild;
  const ptr = new Map(); let rects = null;                              // id → {zone, x0, x}
  const layout = () => { rects = {}; for (const c in E) { const r = E[c].getBoundingClientRect(); if (r.width) rects[c] = r; } };
  const inR = (r, x, y, p) => r && x > r.left - p && x < r.right + p && y > r.top - p && y < r.bottom + p;
  const TAP = { P: 'pause', C: 'camera', X: 'reset', D: 'shiftDown', U: 'shiftUp', F: 'passing' };
  // 押した所の役目を決める。目に見えるボタンより広く受ける（親指がずれても離れない）
  const zoneAt = (x, y) => {
    if (!rects) layout();
    for (const c of 'PCX') if (inR(rects[c], x, y, 4)) return c;
    if (inR(rects.F, x, y, 8)) return 'F';
    for (const c of 'DUH') if (inR(rects[c], x, y, c === 'H' ? 0 : 4)) return c;
    if (y < innerHeight * .3) return '';
    return x < innerWidth * .5 ? 'steer' : 'pedal';
  };
  const mid = (a, b) => (a.right + b.left) / 2;
  const roleOf = (p) => {
    if (p.zone === 'steer') return S().touchSteer === 'drag' ? 'W' : (p.x < mid(rects.L || { right: 0 }, rects.R || { left: 0 }) ? 'L' : 'R');
    if (p.zone === 'pedal') return (!rects.A || !rects.B) ? 'B' : (p.x < mid(rects.B, rects.A) ? 'B' : 'A');
    return p.zone;
  };
  const pd = (e) => {
    if (!visible) return; e.preventDefault(); e.stopPropagation();
    const z = zoneAt(e.clientX, e.clientY); if (!z) return;
    any = true; setDev('touch'); ptr.set(e.pointerId, { zone: z, x0: e.clientX, x: e.clientX });
    try { tl.setPointerCapture(e.pointerId); } catch { /* 合成イベントなど */ }
    if (TAP[z]) edges[TAP[z]] = true; paint();
  };
  const pm = (e) => { const p = ptr.get(e.pointerId); if (!p) return; e.preventDefault(); p.x = e.clientX;
    if (p.zone === 'steer') { const R = dragR(); if (p.x > p.x0 + R) p.x0 = p.x - R; else if (p.x < p.x0 - R) p.x0 = p.x + R; } paint(); };
  const pu = (e) => { if (ptr.delete(e.pointerId)) paint(); };
  const dragR = () => clamp(innerWidth * .11, 44, 80);
  const active = () => { const a = {}; for (const p of ptr.values()) { const r = roleOf(p); a[r] = p; } return a; };
  let painted = '', knobX = null;
  const paint = () => { const a = active(), k = Object.keys(a).sort().join(''); if (k !== painted) { painted = k; for (const c in E) if (c !== 'W') E[c].classList.toggle('d', !!a[c]); }
    const x = a.W ? clamp((a.W.x - a.W.x0) / dragR(), -1, 1) : 0; if (x !== knobX) { knobX = x; const half = rects && rects.W ? (rects.W.width - rects.W.height * .84) / 2 - 3 : 40; knob.style.transform = `translateX(${(x * half).toFixed(1)}px)`; } };
  const stop = (e) => { if (visible && e.cancelable) e.preventDefault(); };   // iOS の拡大鏡・ダブルタップ拡大を止める
  tl.addEventListener('pointerdown', pd); tl.addEventListener('pointermove', pm); tl.addEventListener('pointerup', pu); tl.addEventListener('pointercancel', pu); tl.addEventListener('lostpointercapture', pu);
  tl.addEventListener('touchstart', stop, { passive: false }); tl.addEventListener('touchmove', stop, { passive: false }); tl.addEventListener('contextmenu', (e) => e.preventDefault());
  let mode = '';
  const syncMode = () => { const s = S(), m = (s.touchSteer === 'drag' ? ' drag' : '') + (s.touchAccel === 'auto' ? ' auto' : '') + (s.autoGear === false ? ' man' : '') + (fight ? ' fight' : '');
    if (m !== mode) { mode = m; tl.className = 'crt' + (visible ? ' on' : '') + m; document.documentElement.classList.toggle('cr-man', s.autoGear === false); layout(); } };

  // ---- パッド ----
  let padIdx = -1, prev = [], padPrimed = false;
  const pads = () => { try { return [...navigator.getGamepads()].filter(Boolean); } catch { return []; } };
  const live = (p) => p.buttons.some((b) => b.pressed || b.value > .3) || p.axes.slice(0, 2).some((a) => Math.abs(a) > .4);
  const getPad = () => { const l = pads(); if (!l.length) return null; let p = l.find((q) => q.index === padIdx); const n = l.find((q) => q.index !== padIdx && q.connected !== false && live(q));
    if (n && (!p || !live(p))) { p = n; padIdx = n.index; padPrimed = false; } return p || (padIdx = l[0].index, padPrimed = false, l[0]); };
  const curve = (v, dz = .09) => { const a = Math.abs(v); if (a < dz) return 0; const t = Math.min(1, (a - dz) / (.97 - dz)); return Math.sign(v) * (t * .45 + t * t * t * .55); };
  const trig = (b) => { const v = b ? (b.value || (b.pressed ? 1 : 0)) : 0; return v < .04 ? 0 : Math.min(1, (v - .04) / .92); };
  const onPadOff = (e) => { if (e.gamepad.index === padIdx) { padIdx = -1; prev = []; if (api.device === 'pad') { edges.pause = true; any = true; setDev(touchCapable ? 'touch' : 'key'); } } };

  // ---- 共通 ----
  const release = () => { held.clear(); ptr.clear(); paint(); };
  const flush = () => { for (const k in edges) edges[k] = false; any = false; padPrimed = false; ptr.clear(); paint(); };
  const onVis = () => { if (document.hidden) release(); };
  const relayout = () => { rects = null; };
  window.addEventListener('keydown', onDown); window.addEventListener('keyup', onUp); window.addEventListener('blur', release); window.addEventListener('pagehide', release);
  document.addEventListener('visibilitychange', onVis); window.addEventListener('gamepaddisconnected', onPadOff); window.addEventListener('resize', relayout); window.addEventListener('circuit:ui-hide', flush);

  const toward = (v, t, up, dn, dt) => { const r = Math.abs(t) > Math.abs(v) && t * v >= 0 ? up : dn; const d = t - v, m = r * dt; return Math.abs(d) <= m ? t : v + Math.sign(d) * m; };

  api.poll = (dt, speed = 0) => {
    dt = clamp(dt || 0, 0, .1); const s = S(), v = Math.abs(speed) || 0, sens = clamp(s.steerSens ?? 1, .5, 1.5);
    syncMode();
    let pSteer = 0, pThr = 0, pBrk = 0, pHand = 0, look = false; const e = { ...edges }; for (const k in edges) edges[k] = false;
    // パッド
    const p = getPad();
    if (p) {
      const b = p.buttons, on = (i) => !!(b[i] && (b[i].pressed || b[i].value > .5)), hit = (i) => { const o = on(i), r = o && padPrimed && !prev[i]; prev[i] = o; return r; };
      pSteer = clamp(curve(p.axes[0] || 0) * (.85 + .15 * sens), -1, 1); pThr = trig(b[7]); pBrk = trig(b[6]); pHand = on(0) ? 1 : 0; look = on(1);
      if (hit(5)) e.shiftUp = any = true; if (hit(4)) e.shiftDown = any = true; if (hit(3)) e.camera = any = true; if (hit(8)) e.reset = any = true; if (hit(9)) e.pause = any = true; if (hit(2)) e.passing = any = true; if (hit(0) | hit(1)) any = true;
      if (pSteer || pThr || pBrk || pHand || look) { setDev('pad'); } padPrimed = true;
    }
    // キーと指（0/1 → なめらか）
    const a = active(); let t = (down('right') ? 1 : 0) - (down('left') ? 1 : 0);
    if (p) t = clamp(t + (p.buttons[15]?.pressed ? 1 : 0) - (p.buttons[14]?.pressed ? 1 : 0), -1, 1);
    if (visible) t = clamp(t + (a.R ? 1 : 0) - (a.L ? 1 : 0), -1, 1);
    const w = steerRates(v); sm.steer = toward(sm.steer, t * w.top, sens * w.up, w.dn, dt); let steer = sm.steer;
    if (visible && a.W) { const x = clamp((a.W.x - a.W.x0) / dragR(), -1, 1); steer = Math.sign(x) * Math.pow(Math.abs(x), 1.35) * (1 - .3 * clamp((v - 12) / 58, 0, 1)); sm.steer = steer; }
    if (Math.abs(pSteer) > Math.abs(steer)) steer = pSteer;
    const autoAcc = visible && s.touchAccel === 'auto', kb = down('down') || (visible && a.B), ka = down('up') || (visible && a.A) || (autoAcc && !kb && !a.H);
    sm.thr = toward(sm.thr, ka ? 1 : 0, 5.5, 9, dt); sm.brk = toward(sm.brk, kb ? 1 : 0, 4.6, 10, dt); sm.hand = toward(sm.hand, down('hand') || (visible && a.H) ? 1 : 0, 12, 14, dt);
    out.steer = steer; out.throttle = Math.max(sm.thr, pThr); out.brake = Math.max(sm.brk, pBrk); out.handbrake = Math.max(sm.hand, pHand);
    out.shiftUp = !!e.shiftUp; out.shiftDown = !!e.shiftDown; out.camera = !!e.camera; out.pause = !!e.pause; out.reset = !!e.reset; out.passing = fight && !!e.passing; if (out.passing && !E.F._hot) window.dispatchEvent(new Event('circuit:passing-miss')); out.lookBack = look || down('look'); out.any = any; any = false; out.device = api.device;
    return out;
  };
  let lastR = 0;
  api.rumble = (strong = 0, weak = 0, ms = 80) => {
    if (S().vibration === false) return; const now = performance.now(); if (now - lastR < 45 && strong < .6) return; lastR = now;
    try {
      if (api.device === 'pad') { const p = getPad(), v = p && p.vibrationActuator; if (v && v.playEffect) { const r = v.playEffect('dual-rumble', { startDelay: 0, duration: clamp(ms, 1, 1000), strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }); r && r.catch && r.catch(() => {}); } }
      else if (api.device === 'touch' && navigator.vibrate && strong > .35) navigator.vibrate(Math.min(60, ms * strong));
    } catch { /* 振動は無くても困らない */ }
  };
  api.setTouchVisible = (b) => { b = !!b; if (b === visible) return; visible = b; mode = ' '; syncMode(); ptr.clear(); rects = null; paint(); document.documentElement.classList.toggle('cr-touch', b); };
  api.setPassingVisible = (b, hot = false) => { b = !!b; hot = b && !!hot; if (b !== fight) { fight = b; mode = ' '; syncMode(); rects = null; } if (E.F._hot !== hot) { E.F._hot = hot; E.F.classList.toggle('hot', hot); } };
  api.flush = flush;
  api.dispose = () => { if (disposed) return; disposed = true; release(); document.documentElement.classList.remove('cr-touch', 'cr-man'); tl.remove(); css.remove();
    window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); window.removeEventListener('blur', release); window.removeEventListener('pagehide', release);
    document.removeEventListener('visibilitychange', onVis); window.removeEventListener('gamepaddisconnected', onPadOff); window.removeEventListener('resize', relayout); window.removeEventListener('circuit:ui-hide', flush); };
  return api;
}
