// GW: ペンギンの スノードーム「おおきな ほし」の画面（games/snowglobe/）。約束は docs/snowglobe-contract.md 第 3 版（§4.5・§4.6・§4.7・§6・§8.2）。
//   画面の DOM：a#backBtn・[data-cmd="help"]・#soundBtn・#stage・canvas#dome・#shakeBtn（右下・64px）・#helpOverlay（[data-cmd="help-ok"]）・#noGlCard（a#noGlBack）
//   スティック（#stickZone など）・#flapBtn・移動のキーは無い（GW1 で「無いこと」を確かめる）。
//   テスト用の窓口：window.__snow（= SnowTest）＝ { state(), input(), stats(), logic, glOk, noGl, advance(sec), pick(cx,cy), project()＝{ chick, horizon }, tap(x,y,z) }。無ければ例外で不合格にする（無いときに合格にしない）
//   保存は snowglobe.help（"1" だけ有効）の 1 つだけ。ゲームの中身は保存しない。
//   Chromium では WebGL が swiftshader（ソフトウェア）で動く。性能の時間は見ない（数の上限だけ。GW11）。物理は決まった刻みなので advance で決定的に確かめ、
//   実時間のループを待つ確かめは「実時間：」で始めて flaky の checks に当てる。
//   番号：GW1 開く（smoke）・GW2 WebGL なし（smoke）・GW3 ボタン（ゆらす）・GW4 タップで行き先（CDP のタッチ）・GW5 キーボード・GW6 構図・GW7 メニューへ戻る・
//     GW8 保存・GW9 中断・GW10 画面内（4 つの大きさ）・GW11 描く数の上限＋動きを減らす・GW12 render.js が来ないとき・GW13 コンテキストを失う／render.js が遅い。
import { BASE, custom, newPage, seed, wait, sleep, layoutProbe, touch, SFX_SPY, plays } from '../lib.mjs';

const SG = BASE + 'games/snowglobe/';
const SMOKE_V = () => custom(393, 852, [59, 0, 34, 0], 'iPhone 15 縦 393×852');
const PORTRAITS = () => [
  custom(393, 852, [59, 0, 34, 0], 'iPhone 15 縦 393×852'),
  custom(430, 932, [59, 0, 34, 0], 'iPhone 15 Pro Max 縦 430×932'),
];
const LANDSCAPES = () => [
  custom(852, 393, [0, 59, 21, 59], 'iPhone 15 横 852×393'),
  custom(932, 430, [0, 59, 21, 59], 'iPhone 15 Pro Max 横 932×430'),
];
const NO_WEBGL = () => {   // getContext('webgl2' / 'webgl' …) を null にする（WebGL が使えない端末のまね）
  const o = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) { if (/webgl/i.test(String(t))) return null; return o.call(this, t, ...a); };
};

// ---------- 開く ----------
async function readyG(page) {
  try {
    await page.waitForFunction(() => !!window.__snow && window.__snow.glOk === true && !!window.__snow.state(), null, { timeout: 20000, polling: 100 });
  } catch (e) {
    const info = await page.evaluate(() => ({ snow: !!window.__snow, glOk: window.__snow && window.__snow.glOk, noGl: window.__snow && window.__snow.noGl })).catch(() => null);
    throw new Error('window.__snow が無い、または WebGL で始まらない（games/snowglobe/main.js・render.js が読まれていないか、窓口が未実装）：' + JSON.stringify(info));
  }
}
// help: true なら あそびかたは見たことにして始める（false なら出る状態で始める）
async function openG(browser, label, { v = SMOKE_V(), help = true, extra = {}, opts = {} } = {}) {
  const { ctx, page } = await newPage(browser, v, label, opts);
  await seed(page, { ...(help ? { 'snowglobe.help': '1' } : {}), ...extra });
  await page.goto(SG);
  await readyG(page);
  return { ctx, page };
}

// ---------- 読む ----------
const st = (p) => p.evaluate(() => {
  const s = window.__snow.state(), c = s.chick, g = s.goal;
  return { t: s.t, x: c.x, y: c.y, z: c.z, ux: c.ux, uy: c.uy, uz: c.uz, mode: s.mode, goal: { x: g.x, y: g.y, z: g.z, k: g.k }, shakeT: s.shakeT, wobT: s.wobT, camShakeT: s.cam.shakeT, calm: s.calm, snowN: s.snow.n };
});
const inputOf = (p) => p.evaluate(() => window.__snow.input());
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0; }, sel);
const storedKeys = (p) => p.evaluate(() => { try { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; } catch { return null; } });
// 条件がそろうまで（実時間で）待つ。そろえば true
async function until(page, fn, arg = null, ms = 8000) {
  try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); return true; } catch { return false; }
}
// 隠れる・戻る（visibilitychange を再現する）
const setHidden = (p, hidden) => p.evaluate((h) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
// いま描けているか：物理を進めて 1 回描き、同じ作業のうちに画面の点を読む（描いたあとの絵は次のコマで消えるので、同じ作業の中で読む）。ちがう色の数を返す
const pixelKinds = (p) => p.evaluate(() => {
  window.__snow.advance(0.2);
  const cv = document.getElementById('dome'), gl = cv.getContext('webgl2');
  if (!gl) return { err: 'webgl2 の文脈が取れない' };
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = new Uint8Array(4), set = new Set();
  for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
    gl.readPixels(Math.floor(w * i / 10), Math.floor(h * j / 10), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    set.add([buf[0] >> 3, buf[1] >> 3, buf[2] >> 3].join(','));
  }
  return { n: set.size, w, h };
});
// GW6：画面のいちばん上の行の色と、いちばん下の行が地面か物か（物理を 0.2 秒進めて 1 回描き、同じ作業のうちに読む）
//   上の行は空（夜の紺〜オーロラの緑。青 > 赤）で、地面の雪の白（明るさ 0.85 以上）ではない。
//   下の行は地面か物：色では近くの家の青い屋根と夜空の紺が見分けられないので、__snow.pick（星の表面か物に当たれば点が返る）で見る。
//   横長は星が丸いので下の角に空が出る（約束 §3.10.5 の構図）。下の行は真ん中の半分だけ見る。
const edgeRows = (p) => p.evaluate(() => {
  window.__snow.advance(0.2);
  const cv = document.getElementById('dome');
  const gl = cv.getContext('webgl2');
  if (!gl) return { err: 'webgl2 の文脈が取れない' };
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = new Uint8Array(4);
  const top = { sky: 0, n: 0, seen: [] }, bot = { ground: 0, n: 0, miss: [] };
  const pj = window.__snow.project(), near = (o, nx, ny) => !!o && o.on && Math.hypot(o.x - nx, o.y - ny) < 0.08;   // 月・サンタの点の近くは、空の色の確かめから除く
  for (let i = 1; i < 40; i++) for (const dy of [2, 5]) {
    if (pj && (near(pj.moon, i / 20 - 1, 1 - 2 * (dy + 0.5) / h) || near(pj.santa, i / 20 - 1, 1 - 2 * (dy + 0.5) / h))) continue;
    gl.readPixels(Math.floor(w * i / 40), h - 1 - dy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); top.n++;
    const mx = Math.max(buf[0], buf[1], buf[2]);
    if (mx < 0.85 * 255 && buf[2] > buf[0]) top.sky++;
    if (top.seen.length < 4) top.seen.push([buf[0], buf[1], buf[2]]);
  }
  const r = cv.getBoundingClientRect();
  for (let i = 10; i <= 30; i++) {
    const cx = r.left + r.width * i / 40, cy = r.bottom - 3;
    bot.n++;
    if (window.__snow.pick(cx, cy)) bot.ground++; else if (bot.miss.length < 4) bot.miss.push([Math.round(cx), Math.round(cy)]);
  }
  return { top, bot };
});
// GW14（決定 #101）：地平線のすぐ上（0.3°・0.6°・0.9°）の空の色。空の雪山（青灰の帯・雪の白）を消したので、ここは夜空の紺（青 − 赤 ≧ 50・明るさ 0.85 未満）。
//   向きは project() の 2 点（ペンギンの体の真ん中・地平線の点）で画面の NDC と合わせる（slopePoint と同じ）。地面・物に当たる点（pick）は除く
const skyBand = (p) => p.evaluate(() => {
  const S = window.__snow, L = S.logic, R = L.CONST.R_P, r = document.getElementById('dome').getBoundingClientRect();
  S.advance(0.1);
  const st = S.state(), cm = L.camera(st), P = [cm.x, cm.y, cm.z], c = st.chick, pj = S.project();
  const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const fwd = nrm([cm.tx - P[0], cm.ty - P[1], cm.tz - P[2]]), right = nrm(crs(fwd, [cm.ux, cm.uy, cm.uz])), up = crs(right, fwd);
  const C = L.CONST, hh = 0.5 * C.CHICK_H * C.CHICK_SCALE, B = [c.x + c.ux * hh, c.y + c.uy * hh, c.z + c.uz * hh];
  const pl = Math.hypot(P[0], P[1], P[2]), U0 = P.map((v) => v / pl), F = nrm(fwd.map((v, i) => v - dot(fwd, U0) * U0[i])), Rt = crs(F, U0);
  const th = Math.acos(Math.min(1, R / pl));
  const hor = (phi) => { const Fp = F.map((v, i) => Math.cos(phi) * v + Math.sin(phi) * Rt[i]); return U0.map((u, i) => R * (Math.cos(th) * u + Math.sin(th) * Fp[i])); };
  const yz = (D) => [dot(D, right) / dot(D, fwd), dot(D, up) / dot(D, fwd)];
  const q1 = yz(B.map((v, i) => v - P[i])), q2 = yz(hor(0).map((v, i) => v - P[i])), aspect = r.width / r.height;
  const bY = (pj.chick.y - pj.horizon.y) / (q1[1] - q2[1]), sY = pj.chick.y - bY * q1[1], aX = bY / aspect;
  const gl = document.getElementById('dome').getContext('webgl2');
  if (!gl) return { err: 'webgl2 の文脈が取れない', n: 0, sky: 0 };
  const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, buf = new Uint8Array(4);
  let n = 0, sky = 0; const bad = [];
  for (let k = -12; k <= 12; k++) for (const e of [0.3, 0.6, 0.9]) {   // 地平線にそって ±18°（1.5° ごと）× 高さ 3 つ
    const dH = nrm(hor(k * 1.5 * Math.PI / 180).map((v, i) => v - P[i])), nn = nrm(U0.map((u, i) => u - dot(U0, dH) * dH[i]));
    const ER = e * Math.PI / 180, q = yz(dH.map((v, i) => Math.cos(ER) * v + Math.sin(ER) * nn[i]));
    const nx = q[0] * aX, ny = sY + bY * q[1];
    if (Math.abs(nx) > 0.95 || Math.abs(ny) > 0.95) continue;
    if (S.pick(r.left + (nx + 1) / 2 * r.width, r.top + (1 - ny) / 2 * r.height)) continue;   // 地面・山・物の前
    gl.readPixels(Math.floor((nx + 1) / 2 * W), Math.floor((ny + 1) / 2 * H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); n++;
    if (buf[2] - buf[0] >= 50 && Math.max(buf[0], buf[1], buf[2]) < 0.85 * 255) sky++; else if (bad.length < 4) bad.push([e, buf[0], buf[1], buf[2]]);
  }
  return { n, sky, bad };
});
// タップを受けたとき 星のどこに当たったか（pick）を、同じ作業のうちに記録する（カメラが動く前の値。ゴールとの比べ用）
const hookPick = (p) => p.evaluate(() => {
  const cv = document.getElementById('dome');
  window.__pk = null;
  cv.addEventListener('pointerup', (e) => { const cm = window.__snow.logic.camera(window.__snow.state()); window.__pk = { cx: e.clientX, cy: e.clientY, p: window.__snow.pick(e.clientX, e.clientY), cam: [cm.x, cm.y, cm.z] }; });
});
// 星の見えている所のタップの候補（画面の座標）。地平線より下の地面で、ペンギンから表面の距離がいちばん遠い点を選ぶ
async function farTapPoint(page) {
  return page.evaluate(() => {
    const S = window.__snow, s = S.state(), c = s.chick, R = S.logic.CONST.R_P, pj = S.project(), r = document.getElementById('dome').getBoundingClientRect();
    if (!pj) return null;
    let best = null;
    for (const ny of [pj.horizon.y - 0.08, pj.horizon.y - 0.25, -0.3, -0.5, -0.65]) for (const nx of [0, -0.55, 0.55]) {
      if (ny > pj.horizon.y - 0.03) continue;
      const cx = r.left + (nx + 1) / 2 * r.width, cy = r.top + (1 - ny) / 2 * r.height;
      if (cy < 120 || cy > r.bottom - 100 || cy > r.bottom - 90) continue;   // 上の帯・ゆらすボタンをさける
      const p = S.pick(cx, cy);
      if (!p) continue;
      const l = Math.hypot(p.x, p.y, p.z);
      const d = R * Math.acos(Math.max(-1, Math.min(1, (p.x * c.ux + p.y * c.uy + p.z * c.uz) / l)));
      if (!best || d > best.d) best = { cx, cy, d };
    }
    return best;
  });
}
// 空（pick が null の所）の画面の点
const skyPoint = (page) => page.evaluate(() => {
  const S = window.__snow, r = document.getElementById('dome').getBoundingClientRect();
  for (const [fx, fy] of [[0.06, 0.2], [0.94, 0.2], [0.5, 0.3], [0.06, 0.35], [0.94, 0.35], [0.06, 0.5], [0.94, 0.5]]) {
    const cx = r.left + fx * r.width, cy = r.top + fy * r.height;
    if (cy < 100) continue;
    const el = document.elementFromPoint(cx, cy);
    if (S.pick(cx, cy) === null && el && el.id === 'dome') return { cx, cy };
  }
  return null;
});
// 峰の上から見える斜面の点：画面の格子で pick を取り、その向きの地面の高さ（logic.height）が高い点を選ぶ（平らな球に当てただけなら h はほぼ 0）
const slopePoint = (page) => page.evaluate(() => {
  const S = window.__snow, L = S.logic, C = L.CONST, R = C.R_P, r = document.getElementById('dome').getBoundingClientRect();
  S.advance(0.01);
  const st = S.state(), cm = L.camera(st), P = [cm.x, cm.y, cm.z], c = st.chick, pj = S.project();
  // カメラの向き（右・上・前）。画面の NDC と 世界の点の対応を、project() の 2 点（ペンギンの体の真ん中・地平線の点）から合わせる（独立の確かめ：pick・rayGround を使わない）
  const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const fwd = nrm([cm.tx - P[0], cm.ty - P[1], cm.tz - P[2]]), right = nrm(crs(fwd, [cm.ux, cm.uy, cm.uz])), up = crs(right, fwd);
  const hh = 0.5 * C.CHICK_H * C.CHICK_SCALE, B = [c.x + c.ux * hh, c.y + c.uy * hh, c.z + c.uz * hh];
  const pl = Math.hypot(P[0], P[1], P[2]), U0 = [P[0] / pl, P[1] / pl, P[2] / pl];
  let F = [fwd[0] - dot(fwd, U0) * U0[0], fwd[1] - dot(fwd, U0) * U0[1], fwd[2] - dot(fwd, U0) * U0[2]]; F = nrm(F);
  const th = Math.acos(Math.min(1, R / pl)), Hp = [R * (Math.cos(th) * U0[0] + Math.sin(th) * F[0]), R * (Math.cos(th) * U0[1] + Math.sin(th) * F[1]), R * (Math.cos(th) * U0[2] + Math.sin(th) * F[2])];
  const yz = (W) => { const v = [W[0] - P[0], W[1] - P[1], W[2] - P[2]]; return [dot(v, right) / dot(v, fwd), dot(v, up) / dot(v, fwd)]; };
  const q1 = yz(B), q2 = yz(Hp), aspect = r.width / r.height;
  const bY = (pj.chick.y - pj.horizon.y) / (q1[1] - q2[1]), sY = pj.chick.y - bY * q1[1], aX = bY / aspect;
  const ray = (nx, ny) => nrm([fwd[0] + right[0] * (nx / aX) + up[0] * ((ny - sY) / bY), fwd[1] + right[1] * (nx / aX) + up[1] * ((ny - sY) / bY), fwd[2] + right[2] * (nx / aX) + up[2] * ((ny - sY) / bY)]);
  const ownHit = (D) => {   // 自分で進める：logic.height だけを使う
    for (let t = 1; t < 40; t += 0.02) {
      const x = P[0] + D[0] * t, y = P[1] + D[1] * t, z = P[2] + D[2] * t, rr = Math.hypot(x, y, z);
      if (rr - (R + L.height(x / rr, y / rr, z / rr)) <= 0) return [x / rr * R, y / rr * R, z / rr * R];
    }
    return null;
  };
  let best = null, count = 0, total = 0, dev = 0, devAt = null, nHit = 0, nBad = 0;
  for (let fy = 0.45; fy <= 0.86; fy += 0.04) for (let fx = 0.08; fx <= 0.92; fx += 0.06) {
    const cx = r.left + fx * r.width, cy = r.top + fy * r.height;
    if (cy > r.bottom - 110 && cx > r.right - 110) continue;   // ゆらすボタン
    const p = S.pick(cx, cy);
    total++;
    if (!p) continue;
    const l = Math.hypot(p.x, p.y, p.z), h = L.height(p.x / l, p.y / l, p.z / l);
    if (h >= 0.3) { count++; if (!best || h > best.h) best = { cx, cy, h }; }
    const e = ownHit(ray(fx * 2 - 1, 1 - fy * 2));
    if (e) { const d = Math.hypot(e[0] - p.x, e[1] - p.y, e[2] - p.z); nHit++; if (d > 0.3) nBad++; if (d > dev) { dev = d; devAt = { fx, fy, d }; } }
  }
  return { best, count, total, dev, devAt, nHit, nBad, cal: { bY, sY, aX } };
});
// ゴールが タップの点（pick）に合っているか：pick の点から 0.1 以内、または吸い付いた物（goal.k ≥ 0）の r + TAP_SNAP の中
const goalMatches = (page) => page.evaluate(() => {
  const S = window.__snow, s = S.state(), g = s.goal, pk = window.__pk && window.__pk.p, C = S.logic.CONST;
  if (!pk) return { ok: false, why: 'pick が無い' };
  const d3 = Math.hypot(g.x - pk.x, g.y - pk.y, g.z - pk.z);
  if (g.k < 0) return { ok: d3 <= 0.1, d3, k: g.k };
  const o = S.logic.SCENE[g.k], l = Math.hypot(pk.x, pk.y, pk.z) || 1;
  const sd = C.R_P * Math.acos(Math.max(-1, Math.min(1, (o.nx * pk.x + o.ny * pk.y + o.nz * pk.z) / l)));
  return { ok: sd < o.r + C.TAP_SNAP + 1e-6, sd, r: o.r, k: g.k };
});
// 物理を進めて「何かへ飛んでいる最中」でない（wander）状態にする（決定的）
const toWander = (page) => page.evaluate(() => { for (let i = 0; i < 20 && window.__snow.state().mode !== 'wander'; i++) window.__snow.advance(3); return window.__snow.state().mode; });
const cnt = async (page, n) => (await plays(page)).filter((x) => x.n === n).length;

export const tests = [
  {
    id: 'GW1', tier: 'smoke', title: 'スノードーム 開く：はじめてなら あそびかた（物理は止まる）→［はじめる］で閉じて始まる・snowglobe.help=1 だけが書かれる・スティックと［ふわっ］が無い・WebGL2 で描けている（描く回数 > 0・画面の点が 4 色以上）・2 回目はカードなし・保存は snowglobe.help の 1 つだけ',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW1', { help: false });
      check('はじめは あそびかた（#helpOverlay）が出ていて、WebGL の案内（#noGlCard）は出ない・glOk', (await vis(page, '#helpOverlay')) && !(await vis(page, '#noGlCard')) && (await page.evaluate(() => window.__snow.glOk === true && window.__snow.noGl === false)), null);
      check('あそびかたの見出しと［はじめる］がある', (await page.evaluate(() => /あそびかた/.test(document.getElementById('helpTitle').textContent) && !!document.querySelector('#helpOverlay [data-cmd="help-ok"]'))), null);
      await sleep(700);
      const a = await st(page);
      check(`あそびかたを開いている間は物理が止まる（t = ${a.t}）・まだ保存は無い`, a.t === 0 && (await storedKeys(page))['snowglobe.help'] === undefined, a);
      const stats = await page.evaluate(() => window.__snow.stats());
      check(`絵は描かれている（描く回数 ${stats && stats.calls}・三角形 ${stats && stats.triangles}）`, !!stats && stats.calls > 0 && stats.triangles > 0, stats);
      check('第 1 版の #stickZone・#stickBase・#stickKnob・#flapBtn が無い（#shakeBtn はある）', (await page.evaluate(() => ['#stickZone', '#stickBase', '#stickKnob', '#flapBtn'].every((s) => !document.querySelector(s)) && !!document.getElementById('shakeBtn'))), null);
      const names = await page.evaluate(() => ({ title: document.title, h1: document.querySelector('#topBar h1').textContent.trim(), aria: document.getElementById('dome').getAttribute('aria-label') }));
      check(`題名・h1 が「ペンギンの スノードーム」・canvas の aria-label が「ゆきの ほしの スノードームと ペンギン」（${JSON.stringify(names)}）`, /ペンギンの スノードーム/.test(names.title) && names.h1 === 'ペンギンの スノードーム' && names.aria === 'ゆきの ほしの スノードームと ペンギン', names);
      await page.click('[data-cmd="help-ok"]');
      check('［はじめる］で あそびかたが閉じ、snowglobe.help が "1" になる', !(await vis(page, '#helpOverlay')) && (await storedKeys(page))['snowglobe.help'] === '1', await storedKeys(page));
      check('実時間：閉じると物理が進む（t が増える）', await until(page, () => window.__snow.state().t > 0.2, null, 10000), await st(page));
      const px = await pixelKinds(page);
      check(`画面に絵がある（読んだ点のちがう色 ${px.n} 種類・4 以上。空の 1 色だけではない）`, !px.err && px.n >= 4, px);
      const all = await storedKeys(page);
      check('保存は snowglobe.help の 1 つだけ（あそんだあとも）', JSON.stringify(Object.keys(all || {}).filter((k) => /snowglobe/i.test(k))) === '["snowglobe.help"]', all);
      // 2 回目：カードなしですぐ始まる
      await page.goto(BASE + 'manifest.webmanifest');
      await page.goto(SG); await readyG(page);
      check('2 回目はカードなしで始まる（あそびかたが出ない・t が進む）', !(await vis(page, '#helpOverlay')) && (await until(page, () => window.__snow.state().t > 0.1, null, 10000)), await st(page));
      // ？ボタンでいつでも開ける・閉じられる
      await page.click('[data-cmd="help"]');
      const opened = await vis(page, '#helpOverlay');
      const t0 = (await st(page)).t; await sleep(500); const t1 = (await st(page)).t;
      check(`？で あそびかたをいつでも開ける（開いている間は t が進まない ${t0} → ${t1}）`, opened && t0 === t1, null);
      await page.click('[data-cmd="help-ok"]');
      check('［はじめる］で閉じる', !(await vis(page, '#helpOverlay')), null);
      await ctx.close();
    },
  },
  {
    id: 'GW2', tier: 'smoke', title: 'スノードーム WebGL が使えない（getContext が null）：あそびかたでなく「うごかないみたい」の案内（#noGlCard）が出て、［メニューへ もどる］で戻れる・ゲームのループは始まらない・snowglobe.help は書かない',
    async run({ browser, check }) {
      const { ctx, page } = await newPage(browser, SMOKE_V(), 'GW2', { initScript: NO_WEBGL });
      await seed(page, {});
      await page.goto(SG);
      const ok = await until(page, () => !document.getElementById('noGlCard').hidden, null, 10000);
      check('案内（#noGlCard）が出る', ok, null);
      const info = await page.evaluate(() => ({
        help: !document.getElementById('helpOverlay').hidden, noGl: window.__snow && window.__snow.noGl, glOk: window.__snow && window.__snow.glOk,
        state: window.__snow ? window.__snow.state() : 'no-api', text: document.getElementById('noGlCard').textContent.replace(/\s+/g, ' ').trim(),
        back: (() => { const b = document.getElementById('noGlBack'), r = b.getBoundingClientRect(); return { tag: b.tagName, w: r.width, h: r.height, href: b.href, focus: document.activeElement === b, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; })(),
      }));
      check('あそびかたは出ない・ゲームは始まらない（state なし）・案内にメニューへ もどると書いてある', !info.help && info.noGl === true && info.glOk === false && info.state === null && /メニューへ/.test(info.text), info);
      check(`［メニューへ もどる］は 44px 以上・画面内・メニューへのリンク（${info.back.href}）`, info.back.tag === 'A' && info.back.w >= 44 && info.back.h >= 44 && info.back.inside && info.back.href === BASE, info.back);
      check('snowglobe.help は書かれない', (await storedKeys(page))['snowglobe.help'] === undefined, await storedKeys(page));
      await page.click('#noGlBack');
      await page.waitForURL(BASE, { timeout: 10000 }).catch(() => {});
      check('［メニューへ もどる］でメニュー（ゲーム一覧）へ戻れる', page.url() === BASE && (await page.evaluate(() => !!document.querySelector('a.game'))), page.url());
      await ctx.close();
    },
  },
  {
    id: 'GW3', tier: 'full', title: 'スノードーム ボタン：← メニュー・？・♪・［ゆらす］が 44px 以上・［ゆらす］は右下の 64px・押すと雪が舞い（shake の音・押せない間は aria-disabled・1 秒のロック・すぐの 2 回目は効かない）・click（detail=0）でも効く・♪ でオン・オフ',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW3', { opts: { initScript: SFX_SPY } });
      const sel = '#backBtn, [data-cmd="help"], #soundBtn, #shakeBtn';
      const probe = await layoutProbe(page, sel, SMOKE_V().safe, { minSel: sel });
      check(`4 つの操作（ゆらす・メニュー・？・♪）が見えていて、すべて 44px 以上（小さい物 ${probe.small.join('・') || 'なし'}）`, probe.n === 4 && probe.small.length === 0, probe);
      const sh = await page.evaluate(() => { const r = document.getElementById('shakeBtn').getBoundingClientRect(); return { w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, W: innerWidth, H: innerHeight }; });
      check(`［ゆらす］は右下の丸（直径 64px。実際 ${sh.w.toFixed(0)}×${sh.h.toFixed(0)}）`, Math.abs(sh.w - 64) <= 1 && Math.abs(sh.h - 64) <= 1 && sh.cx > sh.W / 2 && sh.cy > sh.H / 2, sh);
      const names = await page.evaluate(() => ['#shakeBtn', '[data-cmd="help"]', '#soundBtn'].map((s) => document.querySelector(s).getAttribute('aria-label')));
      check(`ボタンに読み上げの名前がある（${names.join('・')}）`, names.every((n) => n && n.length > 0), names);
      const snow0 = await page.evaluate(() => Array.from(window.__snow.state().snow.vel.slice(0, 300)));
      await page.tap('#shakeBtn');
      const p2 = await plays(page);
      const dis = await page.evaluate(() => document.getElementById('shakeBtn').getAttribute('aria-disabled'));
      check(`［ゆらす］で shake の音が 1 回・押せない間は aria-disabled="true"（${dis}）。音の名前は sfx.js の表にある`, p2.filter((x) => x.n === 'shake').length === 1 && p2.filter((x) => x.n === 'shake').every((x) => x.known) && dis === 'true', p2);
      check('実時間：ゆらすと雪の速さが変わる（舞い上がる）', await until(page, (s0) => { const v = window.__snow.state().snow.vel; for (let i = 0; i < s0.length; i++) if (Math.abs(v[i] - s0[i]) > 0.3) return true; return false; }, snow0, 8000), null);
      check('実時間：約 1 秒たつと ゆらす がまた押せる（aria-disabled が外れる）', await until(page, () => !document.getElementById('shakeBtn').hasAttribute('aria-disabled'), null, 8000), null);
      // ロックの確かめは 1 回の作業のうちに続けて 2 回押す（実時間の遅れに左右されない）。押せるようになってから
      const q0 = await cnt(page, 'shake');
      await page.evaluate(() => { const b = document.getElementById('shakeBtn'); for (let i = 0; i < 2; i++) { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9, pointerType: 'touch', isPrimary: true })); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9, pointerType: 'touch', isPrimary: true })); } window.__snow.advance(0.1); });
      const q1 = await cnt(page, 'shake');
      check(`ゆらす の すぐの 2 回目は効かない（続けて 2 回押して shake の音は 1 回だけ。${q0} → ${q1}）`, q1 === q0 + 1, await plays(page));
      await until(page, () => !document.getElementById('shakeBtn').hasAttribute('aria-disabled'), null, 8000);
      // click：detail が 1 以上（指・マウス）は pointerdown で動かし済みなので二重に動かさない・0（キーボード・読み上げ）は効く
      const s0 = await cnt(page, 'shake');
      await page.evaluate(() => { document.getElementById('shakeBtn').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); window.__snow.advance(0.1); });
      const s1 = await cnt(page, 'shake');
      await page.evaluate(() => { document.getElementById('shakeBtn').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); window.__snow.advance(0.1); });
      const s2 = await cnt(page, 'shake');
      check(`click（detail=0。キーボード・読み上げ）で ［ゆらす］が効く・detail=1（指）では二重に動かない（shake の音 ${s0} → ${s1} → ${s2}）`, s1 === s0 && s2 === s0 + 1, { s0, s1, s2 });
      const pressed0 = await page.getAttribute('#soundBtn', 'aria-pressed');
      await page.tap('#soundBtn');
      const pressed1 = await page.getAttribute('#soundBtn', 'aria-pressed');
      check(`♪ でオン・オフが切り替わる（aria-pressed ${pressed0} → ${pressed1}）`, pressed0 !== pressed1, null);
      await ctx.close();
    },
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
  },
  {
    id: 'GW4', tier: 'full', cdp: 'CDP のタッチ操作（タップ・ドラッグ・2 本指・pointercancel）', title: 'スノードーム タップで行き先：星をタップ → go（目当てが pick の点、または吸い付いた物）・swim の音／40px のドラッグ・2 本指・空・pointercancel では変わらない／キャンセルのあとも次のタップが効く',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW4', { opts: { initScript: SFX_SPY } });
      await hookPick(page);
      const t = await touch(ctx, page);
      // 1) 星のタップ
      const pt = await farTapPoint(page);
      check(`星の上に、ペンギンから遠い（${pt && pt.d.toFixed(2)}u）タップの点がある`, !!pt && pt.d > 1.0, pt);
      const f0 = await cnt(page, 'swim');
      await t.tap(pt.cx, pt.cy);
      check('実時間：星をタップすると mode が go になる', await until(page, () => window.__snow.state().mode === 'go', null, 5000), await st(page));
      const gm = await goalMatches(page);
      check(`目当てがタップの点から 0.1 以内、または吸い付いた物（goal.k ≥ 0 で r + TAP_SNAP の中）`, gm.ok, { gm, pk: await page.evaluate(() => window.__pk) });
      check('swim の音が鳴る', (await cnt(page, 'swim')) === f0 + 1, await plays(page));
      // 2) 変わらない操作（wander の状態から）
      await toWander(page);
      const base = await st(page), tapsBase = (await inputOf(page)).taps, fl = await cnt(page, 'swim');
      // 目当ては wander の間に自然に替わる（着いて次の寄り道）ので比べない。go にならない・swim の音なしだけ見る
      const quiet = async (what) => {
        await sleep(500);
        const s = await st(page);
        return s.mode !== 'go' && (await cnt(page, 'swim')) === fl;
      };
      // 負荷で CDP が遅れても TAP_MS（600 ms）で「時間切れ」にならないよう、ドラッグの間だけページの時計（performance.now）を止める。TAP_SLOP の確かめにする
      await page.evaluate(() => { window.__pn = performance.now.bind(performance); const t0 = window.__pn(); performance.now = () => t0; });
      await t.swipe(pt.cx, pt.cy, -40, 0, 4, 0);
      await page.evaluate(() => { performance.now = window.__pn; });
      check('40px のドラッグでは行き先が変わらない（タップに数えない・go にならない・swim の音なし）', (await inputOf(page)).taps === tapsBase && (await quiet()), { s: await st(page), base });
      await t.send('touchStart', [{ x: pt.cx, y: pt.cy, id: 1 }, { x: pt.cx + 60, y: pt.cy, id: 2 }]);
      await t.send('touchEnd', []);
      check('2 本指では行き先が変わらない', (await inputOf(page)).taps === tapsBase && (await quiet()), { s: await st(page), base });
      const sky = await skyPoint(page);
      check('空（pick が null の所）がある', !!sky, null);
      if (sky) {
        await t.tap(sky.cx, sky.cy);
        check('空をタップしても行き先が変わらない（go にならない・swim の音なし）', await quiet(), { s: await st(page), base });
      }
      await t.send('touchStart', [{ x: pt.cx, y: pt.cy, id: 1 }]);
      await t.send('touchCancel', []).catch(() => t.send('touchEnd', []));
      check('pointercancel では行き先が変わらない', await quiet(), { s: await st(page), base });
      // 3) キャンセルのあとも次のタップが効く
      await sleep(100);
      const pt2 = await farTapPoint(page);
      await t.tap(pt2.cx, pt2.cy);
      check('実時間：キャンセルのあとの次のタップで go になる', await until(page, () => window.__snow.state().mode === 'go', null, 5000), await st(page));
      // 4) 山の斜面（第 4 版）：峰の上へ行き、斜面の点をタップ → pick は地面（山の面）に当たり、目当てがその点の向き（R_P）から 0.1 以内
      await toWander(page);
      await page.evaluate(() => { const S = window.__snow, L = S.logic, n = L.WORLD.peaks[0].n; L.placeChick(S.state(), n.x !== undefined ? n.x : n[0], n.y !== undefined ? n.y : n[1], n.z !== undefined ? n.z : n[2]); S.advance(2); });
      const sl = await slopePoint(page);
      check(`峰の上から見える斜面の点がある（高さ h ≧ 0.3 の点が ${sl.count}／${sl.total} 個。いちばん高い所 h=${sl.best ? sl.best.h.toFixed(2) : '?'}）`, !!sl.best && sl.count >= 4, sl);
      if (sl.best) {
        await t.tap(sl.best.cx, sl.best.cy);
        check('実時間：山の斜面をタップすると mode が go になる', await until(page, () => window.__snow.state().mode === 'go' || window.__snow.state().mode === 'circle', null, 5000), await st(page));
        const gm2 = await goalMatches(page);
        check(`見える画面の点（格子 ${sl.total} 個）の pick が、自分で進めた「最初に地面に当たる点」と 9 割以上が 0.3 以内（ずれた点 ${sl.nBad}／${sl.nHit}。物〔家・木〕の球に当たる点は地面と別なので数点は許す）・目当ては pick の点から 0.1 以内`, gm2.ok && sl.nHit >= 50 && sl.nBad <= sl.nHit * 0.1, { sl, gm2 });
      }
      await ctx.close();
    },
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
  },
  {
    id: 'GW5', tier: 'full', title: 'スノードーム キーボード：X＝ゆらす（shake の音）・？＝あそびかた・Enter＝つぎの ばしょへ（目当てが変わる）・矢印・スペース・WASD では何も変わらない（mode・goal・shakeT・音）・入力欄に打っても動かない・ボタンにいるときの Enter は つぎへ にならない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW5', { opts: { initScript: SFX_SPY } });
      await page.evaluate(() => { document.body.focus(); });
      await toWander(page);
      // 矢印・スペース・WASD は何もしない
      const a = await st(page), fl = await cnt(page, 'swim'), sh = await cnt(page, 'shake');
      for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'w', 'a', 's', 'd']) await page.keyboard.press(k);
      const b = await st(page);
      check('矢印・スペース・WASD では 何も変わらない（mode・goal・shakeT・swim/shake の音）', b.mode === a.mode && b.goal.k === a.goal.k && Math.abs(b.goal.x - a.goal.x) < 1e-9 && Math.abs(b.goal.z - a.goal.z) < 1e-9 && b.shakeT === 0 && (await cnt(page, 'swim')) === fl && (await cnt(page, 'shake')) === sh, { a, b });
      // Enter
      for (let i = 0; i < 2; i++) {
        const before = await st(page);
        await page.keyboard.press('Enter');
        await page.evaluate(() => window.__snow.advance(0.1));
        const after = await st(page);
        const changed = after.goal.k !== before.goal.k || Math.hypot(after.goal.x - before.goal.x, after.goal.y - before.goal.y, after.goal.z - before.goal.z) > 1e-6;
        check(`Enter で つぎの ばしょへ（${i + 1} 回目：目当て k ${before.goal.k} → ${after.goal.k}・mode ${after.mode}。近い所なら すぐ circle）`, changed && (after.mode === 'wander' || after.mode === 'circle'), { before, after });
      }
      // X
      await page.keyboard.press('x');
      check('X で ゆらす（shake の音が鳴る・shakeT が立つ）', (await cnt(page, 'shake')) === sh + 1 && (await st(page)).shakeT > 0, await plays(page));
      // ？
      await page.keyboard.press('?');
      check('？ で あそびかたが開く', await vis(page, '#helpOverlay'), null);
      await page.click('[data-cmd="help-ok"]');
      // ボタンにいるとき：Enter は そのボタンのもの（つぎへ にしない）
      await page.focus('#soundBtn');
      const c0 = await st(page);
      await page.keyboard.press('Enter');
      await page.evaluate(() => window.__snow.advance(0.1));
      const c1 = await st(page);
      check('ボタン（♪）にいるときの Enter は つぎへ にならない（目当てが変わらない）', c1.goal.k === c0.goal.k && Math.abs(c1.goal.x - c0.goal.x) < 1e-9, { c0, c1 });
      // 入力欄
      await page.evaluate(() => { const i = document.createElement('input'); i.id = 'tmpIn'; i.style.cssText = 'position:fixed;left:0;top:60px;z-index:99'; document.body.appendChild(i); i.focus(); });
      const d0 = await st(page), sh2 = await cnt(page, 'shake');
      await page.keyboard.type('xX?'); await page.keyboard.press('Enter');
      await page.evaluate(() => window.__snow.advance(0.1));
      const d1 = await st(page);
      check('入力欄に打っているときは X・？・Enter が効かない（shake の音なし・あそびかたが開かない・目当てが変わらない）', (await cnt(page, 'shake')) === sh2 && !(await vis(page, '#helpOverlay')) && d1.goal.k === d0.goal.k && Math.abs(d1.goal.x - d0.goal.x) < 1e-9, { d0, d1 });
      await ctx.close();
    },
  },
  {
    id: 'GW6', tier: 'full', title: 'スノードーム 構図（飛行視点）：iPhone 15・15 Pro Max の縦横で、ループを止めて時刻を決め（5・7.3・20・41 秒）、さらに峰の上（goto { peak: 0 }・advance(2)）で __snow.project() の chick・horizon：地平線とペンギンの y・x が B の実測に余りを足した範囲・ペンギンの頭が上の帯（44px＋safe-area）より下（決定 #101）・上の行が空の色（月とサンタの点は除く）・下の行が地面か物',
    async run({ browser, check }) {
      // v102（決定 #101。canvas を画面の上端から全面に。レンズ 0.30 のまま。同じ時点の実測：縦 地平線 −0.063〜0.046・ペンギン x −0.232〜0.144・y 0.043〜0.155・頭のてっぺん 最大 0.204〔上の帯の下端 NDC 0.758〕／横 地平線 −0.343〜−0.150・ペンギン x −0.088〜0.054・y −0.155〜0.043・頭 最大 0.131〔帯 0.776〕）も下の範囲の中。
      // v99 レビュー後（決定 #96。PORT_SHIFT・LAND_SHIFT 0.30。start・5・7.3・20・41 秒・峰 0・3・6・9 の実測：縦 地平線 −0.112〜0.014・ペンギン x −0.075〜0.236・y −0.022〜0.166／横 地平線 −0.342〜−0.150・ペンギン y −0.201〜0.089）に余りを足した。以前の B の実測（縦：地平線 y −0.122〜0.002・ペンギン x −0.074〜0.269・y 0.026〜0.237／横：地平線 −0.391〜−0.185・ペンギン y −0.143〜0.212）に余りを足した物。
      // 約束 §8.2 の第 4 版の外枠（縦の地平線 [−0.2, 0.35]・ペンギン y [0.0, 0.6]・横の地平線 [−0.45, 0.15]・ペンギン y [−0.2, 0.55]）の内側に収める
      const RANGE = {
        port: { hor: [-0.2, 0.1], penY: [-0.1, 0.4], penX: [-0.4, 0.5] },
        land: { hor: [-0.45, -0.1], penY: [-0.35, 0.3], penX: [-0.5, 0.5] },
      };
      for (const v of [...PORTRAITS(), ...LANDSCAPES()]) {
        const portrait = v.h > v.w;
        const R = portrait ? RANGE.port : RANGE.land;
        const { ctx, page } = await openG(browser, 'GW6', { v });
        await setHidden(page, true);   // 実時間のループを止める（時刻を決めて測る。巡回の極端な瞬間は範囲の外に出うるので、時刻は決める）
        const measure = async (lb) => {
          const pj = await page.evaluate(() => window.__snow.project());
          check(`${lb}：__snow.project() が { chick, horizon, moon, santa } を返す`, !!pj && ['chick', 'horizon'].every((k) => pj[k] && Number.isFinite(pj[k].x) && Number.isFinite(pj[k].y)), pj);
          if (!pj || !pj.chick || !pj.horizon) return;
          const H = pj.horizon, C = pj.chick;
          check(`${lb}：地平線の y が ${R.hor[0]}〜${R.hor[1]}（${H.y.toFixed(3)}）`, H.y >= R.hor[0] && H.y <= R.hor[1], pj);
          check(`${lb}：ペンギンの y が ${R.penY[0]}〜${R.penY[1]}（${C.y.toFixed(3)}）・x が ${R.penX[0]}〜${R.penX[1]}（${C.x.toFixed(3)}）`, C.y >= R.penY[0] && C.y <= R.penY[1] && C.x >= R.penX[0] && C.x <= R.penX[1], pj);
          // 決定 #101：canvas が上の帯（44px＋safe-area）の下にも広がるので、ペンギンの頭のてっぺん（体の真ん中＋高さの半分）が帯より 0.1（NDC）以上 下
          const hd = await page.evaluate(() => {
            const S = window.__snow, Cn = S.logic.CONST, c = S.state().chick, hh = 0.5 * Cn.CHICK_H * Cn.CHICK_SCALE, o = [c.x, c.y, c.z];
            c.x += c.ux * hh; c.y += c.uy * hh; c.z += c.uz * hh;
            const top = S.project().chick.y; c.x = o[0]; c.y = o[1]; c.z = o[2];
            const cv = document.getElementById('dome').getBoundingClientRect(), tb = document.getElementById('topBar').getBoundingClientRect();
            return { top, bar: 1 - 2 * (tb.bottom - cv.top) / cv.height };
          });
          check(`${lb}：ペンギンの頭（${hd.top.toFixed(3)}）が上の帯（メニュー・？・♪。下端 NDC ${hd.bar.toFixed(3)}）より 0.1 以上 下（ボタンに隠れない）`, hd.top <= hd.bar - 0.1, hd);
          const rows = await edgeRows(page);
          check(`${lb}：画面のいちばん上の行が空の色（${rows.top ? rows.top.sky : '?'}/${rows.top ? rows.top.n : '?'} 点。月・サンタの近くは除く。読んだ色 ${JSON.stringify(rows.top && rows.top.seen)}）`, !rows.err && rows.top.sky >= rows.top.n * 0.9, rows);
          check(`${lb}：画面のいちばん下の行の真ん中の半分が地面か物（pick が当たる ${rows.bot ? rows.bot.ground : '?'}/${rows.bot ? rows.bot.n : '?'} 点。外れ ${JSON.stringify(rows.bot && rows.bot.miss)}）`, !rows.err && rows.bot.ground === rows.bot.n, rows);
        };
        await measure(`${v.label}（はじめ）`);
        for (const T of [5, 7.3, 20, 41]) {
          await page.evaluate((T) => { const s = window.__snow.state(); window.__snow.advance(Math.max(0, T - s.t)); }, T);
          await measure(`${v.label}（${T} 秒）`);
        }
        // 峰の上（山脈 0・3・6・9 の主峰）
        for (const pk of [0, 3, 6, 9]) {
          await page.evaluate((pk) => { const S = window.__snow, L = S.logic, n = L.WORLD.peaks[pk].n; L.placeChick(S.state(), n.x !== undefined ? n.x : n[0], n.y !== undefined ? n.y : n[1], n.z !== undefined ? n.z : n[2]); S.advance(2); }, pk);
          await measure(`${v.label}（峰 ${pk} の上）`);
        }
        await ctx.close();
      }
    },
  },
  {
    id: 'GW7', tier: 'full', title: 'スノードーム メニューへ戻る：はじめの あそびかたのカードを出したままでも・遊んでいる途中でも ← メニュー で戻れる（href は ../../）・メニューのカードに Best の行が無く「iPhone 15」の説明と しさくちゅう の札がある',
    async run({ browser, check }) {
      // はじめのカード
      {
        const { ctx, page } = await openG(browser, 'GW7a', { help: false });
        const shown = await vis(page, '#helpOverlay');
        const howto = await page.evaluate(() => [...document.querySelectorAll('#helpOverlay dl.howto > div')].map((d) => { const t = d.querySelector('dt'); return t ? t.textContent.trim() : ''; }));
        check(`あそびかたに「やま」の行がある（見出し：${howto.join('・')}）`, howto.includes('やま') && howto.includes('ペンギン'), howto);
        const reach = await page.evaluate(() => { const e = document.getElementById('backBtn'), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ok: !!t && (t === e || e.contains(t)), href: e.href, w: r.width, h: r.height }; });
        check(`あそびかたのカードを出したままでも ← メニュー が押せる（覆われない・44px 以上・href ${reach.href}）`, shown && reach.ok && reach.href === BASE && reach.w >= 44 && reach.h >= 44, reach);
        await page.click('#backBtn');
        await page.waitForURL(BASE, { timeout: 10000 }).catch(() => {});
        check('カードのまま ← メニュー でメニューへ戻れる', page.url() === BASE && (await page.evaluate(() => !!document.querySelector('a.game'))), page.url());
        await ctx.close();
      }
      // 遊んでいる途中
      {
        const { ctx, page } = await openG(browser, 'GW7b');
        await page.keyboard.press('x'); await page.touchscreen.tap(200, 450);
        await page.click('#backBtn');
        await page.waitForURL(BASE, { timeout: 10000 }).catch(() => {});
        check('遊んでいる途中でも ← メニュー でメニューへ戻れる', page.url() === BASE && (await page.evaluate(() => !!document.querySelector('a.game'))), page.url());
        // メニューのカード
        const card = await page.evaluate(() => {
          const a = document.querySelector('a.game[href$="games/snowglobe/"]');
          if (!a) return null;
          return { text: a.textContent.replace(/\s+/g, ' ').trim(), best: !!a.querySelector('.best'), tag: (a.querySelector('.tag') || {}).textContent || '', aria: a.getAttribute('aria-label') || '', art: !!a.querySelector('canvas') };
        });
        check(`メニューにスノードームのカードがある（${card && card.text}）`, !!card && /スノードーム/.test(card.text) && /ペンギン/.test(card.text) && card.art, card);
        check('カードに Best の行（.best・「ベスト」「まだ記録なし」）が無い', !!card && !card.best && !/ベスト|Best|記録/.test(card.text + card.aria), card);
        check('説明に「ペンギン」「やま」「iPhone 15」・「しさくちゅう」の札（v99 までは札がある。v100 で外すときは、ここを「札が無い」に直す）', !!card && /ペンギン/.test(card.text) && /やま/.test(card.text) && /iPhone 15/.test(card.text) && card.tag === 'しさくちゅう', card);
        await ctx.close();
      }
    },
  },
  {
    id: 'GW8', tier: 'full', title: 'スノードーム 保存：保存は snowglobe.help（"1" だけ有効）の 1 つだけ（遊んだあとも）・壊れた値（空・0・true・文字・JSON・長い文字）でも落ちず あそびかたから始まる・localStorage が使えなくても遊べる',
    async run({ browser, check }) {
      const odd = [['空の文字', ''], ['0', '0'], ['true', 'true'], ['ごみ', 'ゴミ garbage'], ['JSON', '{"v":1,"seen":true}'], ['1 の後ろに空白', '1 '], ['長い文字', 'x'.repeat(20000)], ['NUL 入り', 'a\u0000b']];
      for (const [name, val] of odd) {
        const { ctx, page } = await openG(browser, 'GW8', { help: false, extra: { 'snowglobe.help': val } });
        const shown = await vis(page, '#helpOverlay');
        const okNow = await page.evaluate(() => window.__snow.glOk === true && window.__snow.noGl === false && !!window.__snow.state());
        check(`壊れた保存（${name}）でも落ちず、あそびかたから始まる`, shown && okNow, { shown, okNow });
        await page.click('[data-cmd="help-ok"]');
        check(`壊れた保存（${name}）のあと［はじめる］で "1" に直り、物理が進む`, (await storedKeys(page))['snowglobe.help'] === '1' && (await until(page, () => window.__snow.state().t > 0.1, null, 10000)), await storedKeys(page));
        await ctx.close();
      }
      // "1" は有効
      {
        const { ctx, page } = await openG(browser, 'GW8', { help: true });
        check('"1" なら あそびかたは出ない', !(await vis(page, '#helpOverlay')), null);
        await page.touchscreen.tap(200, 450); await sleep(200); await page.keyboard.press('x');
        await page.tap('#soundBtn');
        await page.evaluate(() => window.__snow.advance(3));
        const all = await storedKeys(page);
        const mine = Object.keys(all || {}).filter((k) => /snowglobe/i.test(k));
        const others = Object.keys(all || {}).filter((k) => !/snowglobe/i.test(k));
        check(`遊んだあとも snowglobe の保存は snowglobe.help の 1 つだけ（${mine.join(',')}）。ほかは共通の効果音の設定だけ（${others.join(',') || 'なし'}）`, JSON.stringify(mine) === '["snowglobe.help"]' && others.every((k) => k === 'blockpuzzle.sound'), all);
        await ctx.close();
      }
      // localStorage が使えない
      {
        const { ctx, page } = await newPage(browser, SMOKE_V(), 'GW8', { initScript: () => {
          const boom = () => { throw new DOMException('denied', 'SecurityError'); };
          try { Storage.prototype.getItem = boom; Storage.prototype.setItem = boom; Storage.prototype.removeItem = boom; Storage.prototype.clear = boom; } catch (e) { /* 書き換えられないときは何もしない */ }
        } });
        await page.goto(SG);
        await readyG(page);
        check('localStorage が使えなくても開く（あそびかたが出る）', await vis(page, '#helpOverlay'), null);
        await page.click('[data-cmd="help-ok"]');
        check('［はじめる］で閉じて物理が進む（保存できなくても遊べる）', !(await vis(page, '#helpOverlay')) && (await until(page, () => window.__snow.state().t > 0.1, null, 10000)), await st(page));
        await ctx.close();
      }
    },
  },
  {
    id: 'GW9', tier: 'full', title: 'スノードーム 中断：画面が隠れる（visibilitychange・pagehide）と物理もループも止まり（t が進まない）、戻ると続く。あそびかたを開いている間も止まる',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW9');
      check('実時間：はじめは物理が進んでいる', await until(page, () => window.__snow.state().t > 0.3, null, 10000), await st(page));
      await setHidden(page, true);
      await sleep(300);
      const h0 = await st(page); await sleep(900); const h1 = await st(page);
      check(`隠れている間は t が進まない（${h0.t.toFixed(3)} → ${h1.t.toFixed(3)}）`, h1.t === h0.t, { h0, h1 });
      await setHidden(page, false);
      check('実時間：戻ると続きから進む（t が増える）', await until(page, (t0) => window.__snow.state().t > t0 + 0.2, h1.t, 10000), await st(page));
      // 戻った直後に時間が飛ばない（隠れていた分の時間をまとめて進めない）
      const back = await st(page);
      check(`隠れていた間の時間（約 1.2 秒）を まとめて進めない（t の増え ${(back.t - h1.t).toFixed(2)} 秒）`, back.t - h1.t < 1.0, { h1, back });
      // pagehide・pageshow
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      await sleep(300);
      const p0 = await st(page); await sleep(700); const p1 = await st(page);
      check(`pagehide でも止まる（${p0.t.toFixed(3)} → ${p1.t.toFixed(3)}）`, p1.t === p0.t, { p0, p1 });
      await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
      check('実時間：pageshow で続きから進む', await until(page, (t0) => window.__snow.state().t > t0 + 0.2, p1.t, 10000), await st(page));
      // あそびかたを開いている間
      await page.click('[data-cmd="help"]');
      await sleep(300);
      const q0 = await st(page); await sleep(700); const q1 = await st(page);
      check(`あそびかたを開いている間も止まる（${q0.t.toFixed(3)} → ${q1.t.toFixed(3)}）`, q1.t === q0.t, { q0, q1 });
      await page.click('[data-cmd="help-ok"]');
      check('実時間：閉じると続きから進む', await until(page, (t0) => window.__snow.state().t > t0 + 0.2, q1.t, 10000), await st(page));
      await ctx.close();
    },
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
  },
  {
    id: 'GW10', tier: 'full', title: 'スノードーム 画面に収まる：iPhone 15（393×852・852×393）・15 Pro Max（430×932・932×430）の縦横で、ゆらす・メニュー・？・♪ が画面内（safe-area の内側）・44px 以上・重ならない・横スクロール無し・canvas が画面の上端から下端まで全面（上の帯は背景なしで重なる。決定 #101）・あそびかたの［はじめる］へ届く',
    async run({ browser, check }) {
      for (const v of [...PORTRAITS(), ...LANDSCAPES()]) {
        const { ctx, page } = await openG(browser, 'GW10', { v });
        const sel = '#backBtn, [data-cmd="help"], #soundBtn, #shakeBtn';
        const probe = await layoutProbe(page, sel, v.safe, { overlapSel: '#topBar .btn, #shakeBtn', minSel: sel });
        check(`${v.label}：4 つの操作が見えていて、画面内（safe-area の内側）・44px 以上・重ならない・横スクロールなし（外 ${probe.outside.join('・') || 'なし'}／重なり ${probe.overlaps.join('・') || 'なし'}／小さい ${probe.small.join('・') || 'なし'}）`, probe.n === 4 && probe.outside.length === 0 && probe.overlaps.length === 0 && probe.small.length === 0 && !probe.hscroll, probe);
        const cv = await page.evaluate(() => { const c = document.getElementById('dome').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(), tb = getComputedStyle(document.getElementById('topBar')); return { cw: c.width, ch: c.height, ctop: c.top, sw: s.width, sh: s.height, stop: s.top, w: innerWidth, bottom: s.bottom, h: innerHeight, barBg: tb.backgroundColor, barImg: tb.backgroundImage }; });
        check(`${v.label}：canvas が #stage いっぱい（${Math.round(cv.cw)}×${Math.round(cv.ch)}）・#stage は画面の幅いっぱいで上端（${Math.round(cv.stop)}px）から下端まで（決定 #101）`, Math.abs(cv.cw - cv.sw) < 1 && Math.abs(cv.ch - cv.sh) < 1 && Math.abs(cv.sw - cv.w) < 1 && Math.abs(cv.bottom - cv.h) < 1 && Math.abs(cv.stop) < 1 && Math.abs(cv.ctop) < 1 && Math.abs(cv.ch - cv.h) < 1, cv);
        check(`${v.label}：上の帯（#topBar）は背景なしで canvas の上に重なる（背景 ${cv.barBg}・${cv.barImg}）`, /rgba\(0, 0, 0, 0\)|transparent/.test(cv.barBg) && cv.barImg === 'none', cv);
        const titleBox = await page.evaluate(() => { const h = document.querySelector('#topBar h1').getBoundingClientRect(); const bs = [...document.querySelectorAll('#topBar .btn')].map((b) => b.getBoundingClientRect()); return { ok: bs.every((b) => b.right <= h.left + 0.5 || b.left >= h.right - 0.5), h: [h.left, h.right], bs: bs.map((b) => [b.left, b.right]) }; });
        check(`${v.label}：上の帯の題名がボタンと重ならない`, titleBox.ok, titleBox);
        // あそびかたを開いて、［はじめる］へ届く
        await page.click('[data-cmd="help"]');
        const card = await page.evaluate(() => {
          const ov = document.getElementById('helpOverlay'), card = ov.querySelector('.card'), b = ov.querySelector('[data-cmd="help-ok"]');
          b.scrollIntoView({ block: 'nearest' });
          const r = b.getBoundingClientRect(), c = card.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { reach: !!t && (t === b || b.contains(t)), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, w: r.width, h: r.height, cardInside: c.left >= 0 && c.right <= innerWidth, hscroll: document.documentElement.scrollWidth > innerWidth };
        });
        check(`${v.label}：あそびかたの［はじめる］へ届く（画面内・44px 以上・横にはみ出さない）`, card.reach && card.inside && card.w >= 44 && card.h >= 44 && card.cardInside && !card.hscroll, card);
        await ctx.close();
      }
    },
  },
  {
    id: 'GW11', tier: 'full', title: 'スノードーム 描く数の上限（数で見るので揺れない）：6 つの村・2 つの林・峰 4（0・3・6・9）・山の家 1 の上で advance(1) のあと、描く回数 16 以下・三角形 5 万以下（最大は 46,500 以下＝余裕 7% 以上）・半透明 1・光 2（点光源 0）・影なし・雪 3000 以下で既定 1400・movers 18・chunks 12・chunksVisible 10 以下・gifts 12 以下・ピクセル比は端末のまま（2）。ゆらす・タップのあとも超えない。動きを減らす（calm）では雪 560・ゆらしても wobT と cam.shakeT が 0。デバッグの cam・scale は範囲に切る',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW11');
      await setHidden(page, true);   // 実時間のループを止める（測る時刻を決める）
      const pick = async () => page.evaluate(() => { window.__snow.advance(0.2); return window.__snow.stats(); });
      const lim = (s) => s && s.calls > 0 && s.calls <= 16 && s.triangles > 0 && s.triangles <= 50000 && s.transparent <= 1 && s.lights <= 2 && s.pointLights === 0 && s.shadow === false && s.snow <= 3000 && s.gifts <= 12;
      const a = await pick();
      check(`始め：描く ${a.calls} 回（≦16）・三角形 ${a.triangles}（≦5 万）・半透明 ${a.transparent}（≦1）・光 ${a.lights}（≦2）・点光源 ${a.pointLights}（0）・影 ${a.shadow}（なし）・雪 ${a.snow}（既定 1400）`, lim(a) && a.snow === 1400, a);
      check(`動く小物 movers ${a.movers}（人 18）・区画 chunks ${a.chunks}（12）・見えている区画 chunksVisible ${a.chunksVisible}（≦8）・gifts ${a.gifts}（≦12）`, a.movers === 18 && a.chunks === 12 && a.chunksVisible <= 8 && a.gifts <= 12, a);
      check(`ピクセル比は端末のまま（dpr ${a.dpr}。この画面は 2）`, a.dpr === 2, a);
      // 6 つの村・2 つの林・峰 4・山の家 1 の上
      const spots = [['村 +x', [1, 0, 0]], ['村 −x', [-1, 0, 0]], ['村 +y', [0, 1, 0]], ['村 −y', [0, -1, 0]], ['村 +z', [0, 0, 1]], ['村 −z', [0, 0, -1]],
        ['林 (1,−1,1)', [1, -1, 1]], ['林 (−1,−1,−1)', [-1, -1, -1]], ['峰 0', { peak: 0 }], ['峰 3', { peak: 3 }], ['峰 6', { peak: 6 }], ['峰 9', { peak: 9 }], ['山の家 0', { hut: 0 }]];
      const worst = { calls: 0, triangles: 0, vis: 0 }; const bad = []; const per = [];
      for (const [name, at] of spots) {
        const s = await page.evaluate((at) => {
          const S = window.__snow, L = S.logic;
          let n = at;
          if (!Array.isArray(at)) {
            if (at.peak !== undefined) n = L.WORLD.peaks[at.peak].n; else { const o = L.SCENE.find((o) => o.id === 'hut' + at.hut); n = [o.nx, o.ny, o.nz]; }
            n = [n.x !== undefined ? n.x : n[0], n.y !== undefined ? n.y : n[1], n.z !== undefined ? n.z : n[2]];
          }
          const ok = L.placeChick(S.state(), n[0], n[1], n[2]); S.advance(1); return { ok, st: S.stats() };
        }, at);
        const good = s.ok && lim(s.st) && s.st.movers === 18 && s.st.chunks === 12 && s.st.chunksVisible <= 8;
        per.push(`${name} ${s.st.calls}/${s.st.triangles}/${s.st.chunksVisible}`);
        if (!good) bad.push({ name, s });
        worst.calls = Math.max(worst.calls, s.st.calls); worst.triangles = Math.max(worst.triangles, s.st.triangles); worst.vis = Math.max(worst.vis, s.st.chunksVisible);
      }
      check(`13 か所（村 6・林 2・峰 4・山の家 1）の上：最大で 描く ${worst.calls} 回（≦16）・三角形 ${worst.triangles}（≦ 46,500＝上限 5 万に余裕 7% 以上）・見える区画 ${worst.vis}（≦10）`, bad.length === 0 && worst.triangles <= 46500, { bad, per });
      await page.tap('#shakeBtn');
      const b = await pick();
      const pt = await farTapPoint(page);
      if (pt) await page.touchscreen.tap(pt.cx, pt.cy);
      await sleep(300);
      const c = await pick();
      check(`ゆらす・タップのあとも超えない（描く ${b.calls}/${c.calls}・三角形 ${b.triangles}/${c.triangles}）`, lim(b) && lim(c) && c.movers === 18 && c.chunks === 12, { b, c });
      await ctx.close();
      // デバッグの命令 cam・scale は範囲に切る（?debug=1）
      {
        const d = await newPage(browser, SMOKE_V(), 'GW11 debug', {});
        await seed(d.page, { 'snowglobe.help': '1' });
        await d.page.goto(SG + '?debug=1');
        await readyG(d.page);
        const r = await d.page.evaluate(async () => { const D = window.YubiDebug; const u = async (n, a) => { const v = await D.run(n, a); return v && v.ok ? v.result : { error: v && v.error }; }; return { lo: await u('cam', { back: 0, up: 0, pitch: 0 }), hi: await u('cam', { back: 99, up: 99, pitch: 99 }), sc: await u('scale', { k: 99 }), sc0: await u('scale', { k: 0.1 }) }; });
        check(`デバッグの cam は back 1.2〜5・up 0.5〜3・pitch 10〜70 度に切る（${JSON.stringify(r.lo)}／${JSON.stringify(r.hi)}）`, r.lo && r.hi && r.lo.back === 1.2 && r.lo.up === 0.5 && Math.abs(r.lo.pitch - 10) < 0.01 && r.hi.back === 5 && r.hi.up === 3 && Math.abs(r.hi.pitch - 70) < 0.01, r);
        check(`デバッグの scale は 0.8〜2.0 に切る（${JSON.stringify(r.sc0)}／${JSON.stringify(r.sc)}）`, r.sc && r.sc0 && r.sc.k === 2 && r.sc0.k === 0.8, r);
        // いちばん遠く・低く見渡すカメラ（back 5・up 3・pitch 10 度）でも、見える区画は 8 以下・描く回数 16 以下（CHUNK_MAX 8）
        const wide = await d.page.evaluate(async () => {
          const S = window.__snow, L = S.logic, D = window.YubiDebug;
          await D.run('cam', { back: 5, up: 3, pitch: 10 });
          let vis = 0, calls = 0;
          for (const v of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [1, -1, 1], [-1, -1, -1], [0, 0, -1]]) { L.placeChick(S.state(), v[0], v[1], v[2]); S.advance(1); const t = S.stats(); vis = Math.max(vis, t.chunksVisible); calls = Math.max(calls, t.calls); }
          return { vis, calls };
        });
        check(`いちばん広いカメラでも chunksVisible ${wide.vis} が 8 以下・描く回数 ${wide.calls} が 16 以下`, wide.vis <= 8 && wide.calls <= 16, wide);
        await d.ctx.close();
      }
      // 動きを減らす
      const k = await openG(browser, 'GW11 calm', { opts: { reducedMotion: 'reduce' } });
      const s0 = await st(k.page), cs = await k.page.evaluate(() => { window.__snow.advance(0.2); return window.__snow.stats(); });
      check(`動きを減らす設定では calm が true・雪が 560（${s0.calm}・${cs.snow}）`, s0.calm === true && cs.snow === 560 && s0.snowN === 560, { s0, cs });
      await k.page.tap('#shakeBtn');
      await k.page.evaluate(() => window.__snow.advance(0.3));
      const s1 = await st(k.page);
      check(`calm ではゆらしても wobT・cam.shakeT が 0 のまま（${s1.wobT}・${s1.camShakeT}）。ゆらす の shakeT は立つ（${s1.shakeT}）`, s1.wobT === 0 && s1.camShakeT === 0 && s1.shakeT > 0, s1);
      await k.ctx.close();
      // 動きを減らさない（比べ）：ゆらすと wobT・cam.shakeT が立つ
      const n = await openG(browser, 'GW11 normal');
      // 実時間の流れ（約 0.46 秒）で cam.shakeT（0.4 秒）が切れないよう、ゆらす → advance → 読むを 1 回の evaluate で行う
      await n.page.evaluate(() => { document.getElementById('shakeBtn').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); });
      const s2 = await n.page.evaluate(() => { window.__snow.advance(0.1); const s = window.__snow.state(); return { calm: s.calm, wobT: s.wobT, camShakeT: s.cam.shakeT, shakeT: s.shakeT }; });
      check(`通常はゆらすと wobT・cam.shakeT が立つ（${s2.wobT.toFixed(2)}・${s2.camShakeT.toFixed(2)}）`, s2.calm === false && s2.wobT > 0 && s2.camShakeT > 0, s2);
      await n.ctx.close();
    },
  },
  {
    id: 'GW12', tier: 'full', title: 'スノードーム 3D の部品（render.js）が来ないとき：8 秒たつと「うごかないみたい」の案内（#noGlCard）が出て、［メニューへ もどる］で戻れる（あそびかたは出ない・ゲームは始まらない）。待っている間は案内を出さない',
    async run({ browser, check }) {
      const { ctx, page } = await newPage(browser, SMOKE_V(), 'GW12', { clock: true, allowNetErrors: true });
      await ctx.route(/\/games\/snowglobe\/render\.js/, (r) => r.abort());
      await seed(page, {});
      await page.goto(SG);
      await wait(page, 3000);
      check('3 秒のうちは まだ案内を出さない（待っている）', !(await vis(page, '#noGlCard')), null);
      await wait(page, 7000);
      const info = await page.evaluate(() => ({ noGl: window.__snow && window.__snow.noGl, state: window.__snow ? window.__snow.state() : 'no-api', help: !document.getElementById('helpOverlay').hidden, card: !document.getElementById('noGlCard').hidden }));
      check('8 秒たつと案内（#noGlCard）が出る・あそびかたは出ない・ゲームは始まらない（state なし）', info.card && !info.help && info.noGl === true && info.state === null, info);
      await page.click('#noGlBack');
      await page.waitForURL(BASE, { timeout: 10000 }).catch(() => {});
      check('［メニューへ もどる］でメニューへ戻れる', page.url() === BASE, page.url());
      await ctx.close();
    },
  },
  {
    id: 'GW13', tier: 'full', timeout: 120000, title: 'スノードーム コンテキストを失う・render.js が遅い：隠れている間に失っても 5 秒で案内を出さず、戻ればループが動く／見えている間に失って 5 秒で出た案内は、戻ったら閉じて続く／8 秒の案内も、あとで render.js が来たら閉じて始まる',
    async run({ browser, check }) {
      const lose = (p, what) => p.evaluate((w) => { const gl = document.getElementById('dome').getContext('webgl2'); if (w === 'lose') window.__loseExt = gl && gl.getExtension('WEBGL_lose_context'); const e = window.__loseExt; if (!e) return false; if (w === 'lose') e.loseContext(); else e.restoreContext(); return true; }, what);
      const cardShown = (p) => vis(p, '#noGlCard');
      // (a) 隠れている間に失う → 5.6 秒たっても案内なし → 戻る → 復帰 → 5.6 秒たっても案内なし・ループが動く
      {
        const { ctx, page } = await openG(browser, 'GW13a');
        check('実時間：はじめは物理が進んでいる', await until(page, () => window.__snow.state().t > 0.3, null, 10000), await st(page));
        await setHidden(page, true);
        check('コンテキストを失わせられる（WEBGL_lose_context がある）', await lose(page, 'lose'), null);
        await sleep(5600);
        check('隠れている間に失った：5 秒たっても案内（#noGlCard）を出さない', !(await cardShown(page)) && (await page.evaluate(() => window.__snow.noGl)) === false, null);
        await setHidden(page, false);
        await lose(page, 'restore');
        await sleep(5600);
        const t0 = (await st(page)).t;
        check('戻って復帰したあと 5 秒たっても案内が出ない', !(await cardShown(page)) && (await page.evaluate(() => window.__snow.noGl)) === false, null);
        check('実時間：ループが動いている（t が増える）', await until(page, (t) => window.__snow.state().t > t + 0.3, t0, 10000), await st(page));
        await ctx.close();
      }
      // (b) 見えている間に失う → 5 秒で案内 → 復帰で案内が閉じて続く
      {
        const { ctx, page } = await openG(browser, 'GW13b');
        await lose(page, 'lose');
        await sleep(2000);
        check('失って 2 秒では まだ案内を出さない', !(await cardShown(page)), null);
        check('実時間：5 秒たつと案内が出る', await until(page, () => window.__snow.noGl === true, null, 8000) && (await cardShown(page)), null);
        await lose(page, 'restore');
        check('実時間：復帰（webglcontextrestored）で案内が閉じる', await until(page, () => window.__snow.noGl === false, null, 8000) && !(await cardShown(page)), null);
        const t0 = (await st(page)).t;
        check('実時間：ループが続く（t が増える）', await until(page, (t) => window.__snow.state().t > t + 0.3, t0, 10000), await st(page));
        await ctx.close();
      }
      // (c) render.js が遅い：8 秒で案内 → あとで来たら閉じて始まる
      {
        const { ctx, page } = await newPage(browser, SMOKE_V(), 'GW13c', {});
        let open = null; const gate = new Promise((r) => { open = r; });
        await ctx.route(/\/games\/snowglobe\/render\.js/, async (r) => { await gate; await r.continue(); });
        await seed(page, { 'snowglobe.help': '1' });
        await page.goto(SG, { waitUntil: 'commit' });
        await sleep(8800);
        check('実時間：8 秒たつと案内が出る（render.js がまだ）', (await cardShown(page)) && (await page.evaluate(() => window.__snow.noGl)) === true, null);
        open();
        check('実時間：あとで render.js が来ると案内が閉じてゲームが始まる（state あり・t が増える）', await until(page, () => window.__snow.noGl === false && !!window.__snow.state() && window.__snow.state().t > 0.2, null, 20000) && !(await cardShown(page)), await page.evaluate(() => ({ noGl: window.__snow.noGl, st: !!window.__snow.state() })));
        await ctx.close();
      }
    },
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
  },
  {
    id: 'GW14', tier: 'full', title: 'スノードーム 空（オーロラと月が世界に固定・空の雪山なし）：はじめ・5・20・41 秒で地平線のすぐ上（0.3〜0.9°）が夜空の紺（空の雪山の青灰・白の帯が無い。決定 #101）／峰の上で北（AURORA_N）を向くと上のほうにオーロラの緑の点がある／反対側（−AURORA_N の上空）では無い・ペンギンが向きを変えると project().moon が画面の中を動く（月がカメラに付いていない）',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW14');
      await setHidden(page, true);   // 実時間のループを止める（向きと時刻を決めて測る）
      const AN = (() => { const l = Math.hypot(1, -0.3, 1); return [1 / l, -0.3 / l, 1 / l]; })();   // オーロラの北極（約束 §4.3・決定 #80）
      // 空の雪山なし（決定 #101。v101 までは地平線から 1〜7° に青灰の帯〔読む色 約 (39, 49, 73)〕と雪の白があり、小さな星のふちの輪＝雲に見えた）
      //   はじめ・5・20・41 秒（GW6 と同じ時点。地平線の先が開けていて、空の点が多い）で読む。雪・星・遠くの物の点が混じるので 8 割以上
      const bands = [];
      for (const T of [0, 5, 20, 41]) {
        await page.evaluate((T) => { const s = window.__snow.state(); window.__snow.advance(Math.max(0, T - s.t)); }, T);
        bands.push(await skyBand(page));
      }
      const bn = bands.reduce((a, x) => a + x.n, 0), bs = bands.reduce((a, x) => a + x.sky, 0);
      check(`はじめ・5・20・41 秒で、地平線のすぐ上（0.3・0.6・0.9°）の空が夜空の紺（${bs}／${bn} 点が 青−赤 ≧ 50。空の雪山の帯が無い。外れ ${JSON.stringify(bands.map((x) => x.bad))}）`, bn >= 20 && bs >= bn * 0.8, bands);
      // ペンギンを at の向きの上空へ置き、前を want（接平面へ直す）へ向けて、1 回描いた画面の緑の点（オーロラ）を数える。placeChick は今の前を残すので、前を先に書く
      const look = (at, want) => page.evaluate(([at, want]) => {
        const S = window.__snow, L = S.logic, s = S.state(), c = s.chick;
        const l = Math.hypot(at[0], at[1], at[2]), u = [at[0] / l, at[1] / l, at[2] / l], d = u[0] * want[0] + u[1] * want[1] + u[2] * want[2];
        let f = [want[0] - d * u[0], want[1] - d * u[1], want[2] - d * u[2]]; const fl = Math.hypot(f[0], f[1], f[2]) || 1; f = f.map((v) => v / fl);
        c.fx = f[0]; c.fy = f[1]; c.fz = f[2];
        L.placeChick(s, at[0], at[1], at[2]);
        S.advance(0.1);
        const gl = document.getElementById('dome').getContext('webgl2'), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = new Uint8Array(4);
        let green = 0, n = 0; const seen = [];
        const hy = S.project().horizon.y;   // 地平線（の少し上）より上だけ（下は木・地面の緑）
        for (let i = 1; i < 48; i++) for (let j = 1; j < 24; j++) {
          gl.readPixels(Math.floor(w * i / 48), h - 1 - Math.floor(h * (1 - (hy + 0.05)) / 2 * j / 24), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf); n++;
          if (buf[1] >= 50 && buf[1] > buf[0] + 25 && buf[1] >= buf[2] * 0.9) { green++; if (seen.length < 3) seen.push([buf[0], buf[1], buf[2]]); }
        }
        return { green, n, seen, moon: S.project().moon };
      }, [at, want]);
      const peak0 = await page.evaluate(() => { const n = window.__snow.logic.WORLD.peaks[0].n; return [n.x !== undefined ? n.x : n[0], n.y !== undefined ? n.y : n[1], n.z !== undefined ? n.z : n[2]]; });
      const north = await look(peak0, AN);
      check(`山脈 0 の主峰の上で北（AURORA_N）を向くと、地平線より上の空にオーロラの緑の点がある（${north.green}／${north.n} 点。例 ${JSON.stringify(north.seen)}）`, north.green >= 5, north);
      const south = await look(AN.map((v) => -v), [0, 1, 0]);
      check(`反対（−AURORA_N の上空）では緑の点が無い（${south.green}／${south.n} 点）`, south.green === 0, south);
      // 月：同じ場所で向きだけ 3 とおり（0°・90°・180°）にして、project().moon の画面の位置が動く（カメラに付いていれば動かない）
      const dirs = [];
      for (const ang of [0, Math.PI / 2, Math.PI]) {
        const l = Math.hypot(...peak0), u = peak0.map((v) => v / l);
        const e1 = [-u[1], u[0], 0], el = Math.hypot(...e1), a = e1.map((v) => v / el), b = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
        dirs.push([0, 1, 2].map((i) => Math.cos(ang) * a[i] + Math.sin(ang) * b[i]));
      }
      const ms = [];
      for (const d of dirs) ms.push((await look(peak0, d)).moon);
      const spread = Math.max(...[[0, 1], [0, 2], [1, 2]].map(([i, j]) => Math.hypot(ms[i].x - ms[j].x, ms[i].y - ms[j].y)));
      check(`ペンギンの向きを 0°・90°・180° に変えると project().moon が画面の中を動く（最大の動き ${spread.toFixed(2)}・≧0.3。月はカメラでなく世界に固定）`, ms.every((m) => Number.isFinite(m.x) && Number.isFinite(m.y)) && spread >= 0.3, ms);
      await ctx.close();
    },
  },
  {
    id: 'GW15', tier: 'full', title: 'スノードーム サンタ：飛ぶ → 降りる → 入る → 中 → 出る → 飛び立つ の順・中の間は人の大きさ 0・出たあとにプレゼント 3〜4 個（stats().gifts）・その家の窓が灯る・描く回数 16 以下・そりの長さの半分が CONST.SANTA_HALF_U と同じ／動きを減らす（calm）では出ない・gifts 0',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW15');
      await setHidden(page, true);   // 実時間のループを止め、advance だけで進める（決定的）
      const r = await page.evaluate(() => {
        const S = window.__snow, L = S.logic;
        let prev = L.santa(S.state()), seq = [prev.st], insideMs = [], maxCalls = 0, done = null, flyY = [];
        const t0 = S.state().t;
        for (let i = 0; i < 1000 && !done; i++) {
          S.advance(0.25);
          const sa = L.santa(S.state()), stt = S.stats();
          maxCalls = Math.max(maxCalls, stt.calls);
          if (sa.st === 'inside') insideMs.push(sa.ms);
          if (sa.st !== prev.st) {
            seq.push(sa.st);
            if (prev.st === 'exit' && sa.st === 'takeoff') {
              const ss = S.state(), k = ss.santa.k;
              done = { gifts: stt.gifts, n: ss.santa.gifts.n, k, lightT: ss.lights[k].t, hold: L.CONST.LIGHT_HOLD, t: ss.t - t0 };
            }
          }
          prev = sa;
        }
        const st2 = S.stats();
        return { seq, insideMs, maxCalls, done, on: L.santa(S.state()).on, half: st2 && st2.santaHalf, halfU: L.CONST.SANTA_HALF_U };
      });
      const want = ['fly', 'land', 'enter', 'inside', 'exit', 'takeoff'];
      check(`状態の順が ${want.join(' → ')}（見えた順：${r.seq.join(' → ')}）・はじめから on`, r.on !== false && want.every((w, i) => r.seq[i] === w), r);
      check(`inside の間（${r.insideMs.length} 回見た）サンタ（人）の大きさ ms が 0（描かれない）`, r.insideMs.length >= 4 && r.insideMs.every((m) => m === 0), r.insideMs);
      check(`exit の終わりに、プレゼントが 3〜4 個（stats().gifts ${r.done && r.done.gifts}・state ${r.done && r.done.n}）`, !!r.done && r.done.gifts >= 3 && r.done.gifts <= 4 && r.done.n >= 3 && r.done.n <= 4, r.done);
      check(`その家（k ${r.done && r.done.k}）の窓が灯る（lights.t ${r.done && r.done.lightT.toFixed(2)} が LIGHT_HOLD ${r.done && r.done.hold} の近く）`, !!r.done && r.done.lightT >= r.done.hold - 1, r.done);
      check(`配達のあいだ描く回数が 16 以下（最大 ${r.maxCalls}）`, r.maxCalls > 0 && r.maxCalls <= 16, r);
      // そりの長さの半分：render が描く大きさ（CONST.SANTA_K から）と、logic が降りる点をずらすのに使う CONST.SANTA_HALF_U が同じ（決定 #99。SANTA_K だけ変えて HALF を忘れると落ちる）
      check(`そりの長さの半分 stats().santaHalf（${r.half}）が CONST.SANTA_HALF_U（${r.halfU}）と 0.003 以内`, typeof r.half === 'number' && Math.abs(r.half - r.halfU) <= 0.003, [r.half, r.halfU]);
      await ctx.close();
      // 動きを減らす
      const k = await openG(browser, 'GW15 calm', { opts: { reducedMotion: 'reduce' } });
      await setHidden(k.page, true);
      const c = await k.page.evaluate(() => { const S = window.__snow; S.advance(60); return { on: S.logic.santa(S.state()).on, gifts: S.stats().gifts, calm: S.state().calm }; });
      check(`calm ではサンタが出ない（on ${c.on}）・gifts 0（${c.gifts}）`, c.calm === true && c.on === false && c.gifts === 0, c);
      await k.ctx.close();
    },
  },
  {
    id: 'GW16', tier: 'full', title: 'スノードーム 煙突と玄関：models の house(0〜2) の userData.ridge・chimney・front が CONST.HOUSE_TOP と 0.005 以内で同じ（棟・煙突のてっぺん・横の位置・玄関の面〔決定 #100〕）・煙突のてっぺんが棟より上',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW16');
      const r = await page.evaluate(async () => {
        const M = await import('./models.js'), HT = window.__snow.logic.CONST.HOUSE_TOP, out = [];
        for (let i = 0; i < 3; i++) {
          const u = M.house(i).userData, t = HT[i];
          out.push({ i, ridge: u.ridge.y, chimY: u.chimney.y, chimX: u.chimney.x, chimZ: u.chimney.z, tRidge: t.ridge, tCtop: t.ctop, tCx: t.cx, tCz: t.cz, front: u.front, tFront: t.front, hutFront: M.hut(i).userData.front });
        }
        return out;
      });
      for (const o of r) {
        check(`house(${o.i})：棟 ${o.ridge.toFixed(3)} が HOUSE_TOP の ridge ${o.tRidge} と 0.005 以内`, Math.abs(o.ridge - o.tRidge) <= 0.005, o);
        check(`house(${o.i})：煙突のてっぺん ${o.chimY.toFixed(3)} が ctop ${o.tCtop}・横 ${o.chimX.toFixed(3)} が cx ${o.tCx}・奥行き ${o.chimZ.toFixed(3)} が cz ${o.tCz} と 0.005 以内`, Math.abs(o.chimY - o.tCtop) <= 0.005 && Math.abs(o.chimX - o.tCx) <= 0.005 && Math.abs(o.chimZ - o.tCz) <= 0.005, o);
        check(`house(${o.i})：煙突のてっぺんが棟より上（${o.chimY.toFixed(3)} > ${o.ridge.toFixed(3)}）`, o.chimY > o.ridge, o);
        check(`house(${o.i})：玄関の面 userData.front ${Number(o.front).toFixed(3)} が HOUSE_TOP の front ${o.tFront} と 0.005 以内・山の家は × HUT_SCALE（決定 #100。箱はこの前に置く）`, Math.abs(o.front - o.tFront) <= 0.005 && Math.abs(o.hutFront - o.tFront * 0.8) <= 0.005, o);
      }
      await ctx.close();
    },
  },
  {
    id: 'GW17', tier: 'full', cdp: 'CDP のタッチ操作（もどすタップ）', title: 'スノードーム ずっと眺めるモード（決定 #94）：［ながめる］44px 以上 → body.watching・state().watching・メニュー・？・♪・ゆらすが見えない・上端に帯が残らない（決定 #101）・旅が進む・タップでもどる（そのタップは行き先にしない。0.3 秒あとは使える）・Wake Lock を取る・離す・無い／断られても #watchNote を出して落ちない・モード中は描くのが半分（watchSkips）',
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
    async run({ browser, check }) {
      const WL = () => {   // navigator.wakeLock の差し替え（呼ばれた回数と離した回数を記録）
        window.__wl = { req: [], rel: 0 };
        Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: (t) => { window.__wl.req.push(t); return Promise.resolve({ release() { window.__wl.rel++; return Promise.resolve(); }, addEventListener() {} }); } } });
      };
      const { ctx, page } = await openG(browser, 'GW17', { opts: { initScript: WL } });
      const t = await touch(ctx, page);
      const btn = await page.evaluate(() => { const b = document.getElementById('watchBtn'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x, y: r.y, label: b.getAttribute('aria-label') }; });
      check(`#watchBtn があり 44px 以上（${btn && btn.w.toFixed(0)}×${btn && btn.h.toFixed(0)}）・aria-label「ずっと ながめる」`, !!btn && btn.w >= 44 && btn.h >= 44 && /ずっと\s*ながめる/.test(btn.label || ''), btn);
      check('はじめは眺めていない（body.watching なし・state().watching が false）', await page.evaluate(() => !document.body.classList.contains('watching') && window.__snow.state().watching !== true));
      const s0 = await page.evaluate(() => { const T = window.__snow.state().tour; return { i: T.i, x: window.__snow.state().chick.x, y: window.__snow.state().chick.y, z: window.__snow.state().chick.z }; });
      await t.tap(btn.x + btn.w / 2, btn.y + btn.h / 2);
      check('［ながめる］を押すと body.watching・state().watching が true', await until(page, () => document.body.classList.contains('watching') && window.__snow.state().watching === true, null, 3000), await page.evaluate(() => ({ cls: document.body.className, w: window.__snow.state().watching })));
      await sleep(600);   // 0.4 秒の消える動きのあと
      const hid = await page.evaluate(() => ['topBar', 'shakeBtn', 'watchBtn'].map((id) => { const e = document.getElementById(id); const cs = getComputedStyle(e); return { id, op: +cs.opacity, pe: cs.pointerEvents, aria: e.getAttribute('aria-hidden') }; }));
      check('メニュー・？・♪（topBar）・ゆらす・ながめるが見えない（opacity 0・pointer-events none・aria-hidden）', hid.every((h) => h.op < 0.05 && h.pe === 'none' && h.aria === 'true'), hid);
      // 決定 #101：上端に暗い帯が残らない（canvas が画面の上端から。上端の行の点がどこも canvas）
      const topEdge = await page.evaluate(() => { const c = document.getElementById('dome').getBoundingClientRect(), xs = [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => innerWidth * f), hits = xs.map((x) => { const e = document.elementFromPoint(x, 1); return e ? e.id || e.tagName : null; }); return { ctop: c.top, ch: c.height, h: innerHeight, hits }; });
      check(`眺めるモードで上端に帯が残らない：canvas が画面の上端から下端まで（top ${topEdge.ctop}・高さ ${Math.round(topEdge.ch)}／${topEdge.h}）・上端の点がどこも canvas（${topEdge.hits.join('・')}）`, Math.abs(topEdge.ctop) < 1 && Math.abs(topEdge.ch - topEdge.h) < 1 && topEdge.hits.every((x) => x === 'dome'), topEdge);
      check('実時間：Wake Lock が screen で取られた（navigator.wakeLock.request が呼ばれた）', await until(page, () => window.__wl.req.length >= 1 && window.__wl.req[0] === 'screen', null, 3000), await page.evaluate(() => window.__wl));
      // 旅が進み続ける
      const adv = await page.evaluate(() => { const S = window.__snow; const T0 = S.state().tour.i, c0 = { ...S.state().chick }; S.advance(40); const s = S.state(), c = s.chick; return { i0: T0, i1: s.tour.i, moved: Math.hypot(c.x - c0.x, c.y - c0.y, c.z - c0.z), watching: s.watching }; });
      check(`旅が進み続ける（tour.i ${adv.i0} → ${adv.i1}・動いた距離 ${adv.moved.toFixed(2)}）・まだ眺めている`, (adv.i1 !== adv.i0 || adv.moved > 0.3) && adv.watching === true, adv);
      // 描くのが半分
      const k0 = await page.evaluate(() => ({ f: window.__snow.stats().watchSkips, fr: window.__snow.state().t }));
      await sleep(1500);
      const k1 = await page.evaluate(() => window.__snow.stats().watchSkips);
      check(`実時間：モード中は描くのを飛ばす（watchSkips ${k0.f} → ${k1}）`, k1 > k0.f, { k0, k1 });
      // タップでもどる：行き先にしない
      const pt = await farTapPoint(page);
      check('もどすタップに使える、星の上の点がある', !!pt, pt);
      await page.evaluate(() => { window.__snow.state().tour.tap = 0; });
      await t.tap(pt.cx, pt.cy);
      check('実時間：画面のどこかをタップするともどる（body.watching が消え state().watching が false）', await until(page, () => !document.body.classList.contains('watching') && window.__snow.state().watching === false, null, 3000), await page.evaluate(() => ({ cls: document.body.className, w: window.__snow.state().watching })));
      await sleep(250);
      const back = await page.evaluate(() => { const s = window.__snow.state(); return { tap: s.tour.tap, mode: s.mode, shakeT: s.shakeT, hid: ['topBar', 'shakeBtn', 'watchBtn'].map((id) => document.getElementById(id).getAttribute('aria-hidden')), rel: window.__wl.rel }; });
      check(`もどしたタップは行き先にならない（tour.tap ${back.tap}）・ゆらさない（shakeT ${back.shakeT.toFixed ? back.shakeT.toFixed(2) : back.shakeT}）`, back.tap === 0 && !(back.shakeT > 0), back);
      check('もどしたら表示が戻る（aria-hidden なし）・Wake Lock を離した', back.hid.every((a) => a === null) && back.rel >= 1, back);
      await sleep(500);   // 0.3 秒の守りが明けたあとは、ふつうにタップで行き先になる
      const pt2 = await farTapPoint(page);
      await t.tap(pt2.cx, pt2.cy);
      check('実時間：0.3 秒あとのタップは行き先になる（tour.tap 1・mode go）', await until(page, () => window.__snow.state().tour.tap === 1, null, 5000), await st(page));
      // ---- v99 レビューの直し（決定 #95④）----
      await page.evaluate(() => { window.__snow.state().tour.tap = 0; });
      const fs = await page.evaluate(() => getComputedStyle(document.getElementById('watchBtn')).fontSize);
      check(`［ながめる］の文字が 16px（${fs}）`, fs === '16px', fs);
      await page.keyboard.press('?');   // あそびかたを開く（眺めていないとき。次の「眺め中は開かない」の対）
      const hp = await until(page, () => !document.getElementById('helpOverlay').hidden, null, 3000);
      const dts = await page.evaluate(() => [...document.querySelectorAll('dl.howto dt')].map((e) => e.textContent.trim()));
      check(`あそびかたに「ながめる」の行がある（${dts.join('・')}）`, hp && dts.some((x) => /ながめる/.test(x)), dts);
      await page.keyboard.press('?');
      await until(page, () => document.getElementById('helpOverlay').hidden, null, 3000);
      if (!(await page.evaluate(() => document.getElementById('helpOverlay').hidden))) await page.evaluate(() => { const b = document.getElementById('helpClose') || document.querySelector('#helpOverlay button'); if (b) b.click(); });
      await sleep(300);
      await page.evaluate(() => document.getElementById('watchBtn').click());
      check('実時間：入った直後に #watchHint が出ている（role=status）', await until(page, () => { const h = document.getElementById('watchHint'); return !!h && !h.hidden && h.getAttribute('role') === 'status'; }, null, 2000), await page.evaluate(() => document.getElementById('watchHint') && document.getElementById('watchHint').outerHTML));
      const inert = await page.evaluate(() => ['topBar', 'shakeBtn', 'watchBtn'].map((id) => document.getElementById(id).inert));
      check(`モード中、消したボタン（topBar・ゆらす・ながめる）が inert（${inert.join(',')}）`, inert.every((x) => x === true), inert);
      await page.keyboard.press('?');
      await sleep(300);
      const helpHid = await page.evaluate(() => ({ hid: document.getElementById('helpOverlay').hidden, w: window.__snow.state().watching }));
      check('モード中に「？」キー（Shift+/）を押してもあそびかたは開かない・眺めるままのこと', helpHid.hid === true && helpHid.w === true, helpHid);
      check('実時間：#watchHint は 3 秒ほどで消える', await until(page, () => document.getElementById('watchHint').hidden, null, 6000), await page.evaluate(() => document.getElementById('watchHint').hidden));
      // もどすタップを 450ms 押し続けて離す：行き先にならない
      const pt3 = await farTapPoint(page);
      await page.evaluate(() => { window.__snow.state().tour.tap = 0; });
      await t.tap(pt3.cx, pt3.cy, 450);
      await sleep(200);
      const hold = await page.evaluate(() => { const s = window.__snow.state(); return { tap: s.tour.tap, mode: s.mode, w: s.watching, cls: document.body.classList.contains('watching') }; });
      check(`実時間：モードを出るタップを 450ms 押し続けて離しても行き先にならない（tour.tap ${hold.tap}・mode ${hold.mode}）・もどっている`, hold.w === false && hold.cls === false && hold.tap === 0, hold);
      const inert2 = await page.evaluate(() => ['topBar', 'shakeBtn', 'watchBtn'].map((id) => document.getElementById(id).inert));
      check(`もどしたら inert が外れる（${inert2.join(',')}）`, inert2.every((x) => x === false), inert2);
      await ctx.close();
      // wakeLock が無い
      const n = await openG(browser, 'GW17 no wakeLock', { opts: { initScript: () => { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }); } } });
      const errs = []; n.page.on('pageerror', (e) => errs.push(String(e)));
      await n.page.evaluate(() => document.getElementById('watchBtn').click());
      check('wakeLock が無くても眺めるモードに入れ、#watchNote が出る', await until(n.page, () => window.__snow.state().watching === true && !document.getElementById('watchNote').hidden, null, 3000), await n.page.evaluate(() => ({ w: window.__snow.state().watching, h: document.getElementById('watchNote').hidden })));
      check('案内は「画面が きえることが あります」の文言・落ちない（pageerror 0）', await n.page.evaluate(() => /きえる/.test(document.getElementById('watchNote').textContent)) && errs.length === 0, errs);
      await n.ctx.close();
      // wakeLock が断られる
      const d = await openG(browser, 'GW17 denied', { opts: { initScript: () => { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => Promise.reject(new Error('NotAllowedError')) } }); } } });
      const errs2 = []; d.page.on('pageerror', (e) => errs2.push(String(e)));
      await d.page.evaluate(() => document.getElementById('watchBtn').click());
      check('wakeLock が断られても #watchNote が出て、眺めるモードのまま・落ちない', await until(d.page, () => window.__snow.state().watching === true && !document.getElementById('watchNote').hidden, null, 3000) && errs2.length === 0, errs2);
      await d.ctx.close();
    },
  },
  {
    id: 'GW18', tier: 'full', title: 'スノードーム サンタの形と演出（決定 #100）：トナカイの脚 4 本（名前付きの部品 FL・FR・BL・BR）・先頭だけ丸い光る鼻・サンタの右腕（別の部品）・プレゼントの箱に帯 2 本と蝶結び・そりの長さ ±0.1・サンタ一式の三角形 ≦ 6,000／描くと：脚 24 本・飛ぶ間は魔法の尾の粒・飛び立つときに一度手を振る・置いた箱のまわりにきらきら（箱 1 つに 2 つ）・描く回数 16 以下／動きを減らす（calm）ではサンタの物を作らない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW18');
      await setHidden(page, true);
      const m = await page.evaluate(async () => {
        const M = await import('./models.js');
        const tri = (g) => (g && g.attributes && g.attributes.position ? g.attributes.position.count / 3 : 0);
        const d = M.reindeer(false), d4 = M.reindeer(true), man = M.santaMan(), sg = M.sleigh(), gf = M.gift();
        const legs = (d.userData.legs || []).map((l) => ({ name: l.name, tri: tri(l.geo), py: l.pivot && l.pivot.y }));
        const col = d4.getAttribute('color').array; let bright = 0; for (let i = 0; i < col.length; i += 3) if (col[i] > 1.2) bright++;
        sg.computeBoundingBox();
        const gu = gf.userData || {}, parts = ['box', 'bandX', 'bandZ', 'bow'].map((k) => (gu[k] && gu[k].n) || 0);
        const legTri = (d.userData.legs || []).reduce((a, l) => a + tri(l.geo), 0);
        const total = tri(sg) + tri(man) + tri(man.userData.arm && man.userData.arm.geo) + 5 * tri(d) + tri(d4) + 6 * legTri + 12 * tri(gf);
        return { legs, lead: !!d4.userData.nose, nonLeadNose: !!d.userData.nose, bright, arm: man.userData.arm ? { tri: tri(man.userData.arm.geo), piv: man.userData.arm.pivot } : null,
          zMin: sg.boundingBox.min.z, zMax: sg.boundingBox.max.z, parts, gVerts: gf.getAttribute('position').count, total };
      });
      check(`トナカイの脚が 4 本（${m.legs.map((l) => l.name).join('・')}）・どれも形がある（三角形 ${m.legs.map((l) => l.tri).join('・')}）・付け根が足もとより上`, m.legs.length === 4 && m.legs.map((l) => l.name).sort().join() === 'BL,BR,FL,FR' && m.legs.every((l) => l.tri >= 8 && l.py > 0.02), m.legs);
      check(`先頭のトナカイだけ丸い鼻（userData.nose）・頂点の色が 1 より明るい（光って見える。${m.bright} 頂点）`, m.lead && !m.nonLeadNose && m.bright >= 12, m);
      check('サンタの右腕が別の部品（形と付け根がある）', !!m.arm && m.arm.tri >= 8 && Number.isFinite(m.arm.piv.x + m.arm.piv.y + m.arm.piv.z), m.arm);
      check(`プレゼントの箱に 箱・帯 x・帯 z・蝶結び の 4 つの部分（頂点 ${m.parts.join('・')}・合計 ${m.gVerts}）`, m.parts.every((n) => n > 0) && m.parts.reduce((a, b) => a + b, 0) === m.gVerts, m.parts);
      check(`そりの前後の端が z ±0.1（${m.zMin.toFixed(4)}〜${m.zMax.toFixed(4)}。トナカイの並べ方と GW15 のそりの長さの半分が変わらない）`, Math.abs(m.zMin + 0.1) <= 0.002 && Math.abs(m.zMax - 0.1) <= 0.002, m);
      check(`サンタ一式（そり・人・腕・トナカイ 6・脚 24・箱 12）の三角形 ${m.total} ≦ 6,000（前の版 339 から +8,000 以内）`, m.total > 1000 && m.total <= 6000, m.total);
      // 描く：飛ぶ → 屋根 → 飛び立つ（手を振る）→ 箱のきらきら
      const r = await page.evaluate(() => {
        const S = window.__snow, L = S.logic, out = { fly: null, maxCalls: 0, waveMax: 0, waveAt: [], spark: null, trailTake: 0 };
        let prev = L.santa(S.state()).st;
        for (let i = 0; i < 1400; i++) {
          const sa = L.santa(S.state());
          S.advance(sa.st === 'takeoff' || sa.st === 'exit' ? 0.05 : 0.25);
          const s2 = L.santa(S.state()), st = S.stats(), fx = st.santaFx || {};
          out.maxCalls = Math.max(out.maxCalls, st.calls);
          if (s2.st === 'fly' && !out.fly && S.state().t > 4) out.fly = { legs: fx.legs, legPieces: fx.legPieces, trail: fx.trail, arm: fx.arm, deer: fx.deer };
          if (s2.st === 'takeoff') { out.waveMax = Math.max(out.waveMax, fx.wave || 0); if (fx.wave > 0) out.waveAt.push(+(L.CONST.SANTA_UP_T - S.state().santa.T).toFixed(2)); out.trailTake = Math.max(out.trailTake, fx.trail || 0); }
          if (prev === 'takeoff' && s2.st === 'fly') { S.advance(1.0); const f2 = S.stats(); out.spark = { sparks: f2.santaFx.sparks, gifts: f2.gifts, n: S.state().santa.gifts.n }; break; }
          prev = s2.st;
        }
        out.fxAfter = S.stats().santaFx;
        return out;
      });
      check(`飛ぶ間：トナカイ ${r.fly && r.fly.deer} 頭・脚の部品 ${r.fly && r.fly.legPieces}（24）を毎コマ置く・魔法の尾の粒 ${r.fly && r.fly.trail}（≧ 4）・腕 ${r.fly && r.fly.arm}`, !!r.fly && r.fly.deer === 6 && r.fly.legPieces === 24 && r.fly.legs === 24 && r.fly.trail >= 4 && r.fly.arm === 1, r.fly);
      check(`飛び立つ（takeoff）で一度だけ手を振る（腕の振りの強さ 最大 ${r.waveMax.toFixed(2)}・振っていた時刻 ${r.waveAt.length ? r.waveAt[0] + '〜' + r.waveAt[r.waveAt.length - 1] : '-'} 秒。0.6〜1.4 秒の中）・飛び立つ間も尾が出る（${r.trailTake}）`, r.waveMax > 0.9 && r.waveAt.length >= 3 && r.waveAt.every((t) => t >= 0.55 && t <= 1.45) && r.trailTake >= 2, r);
      check(`置いた箱のまわりにきらきら（箱 ${r.spark && r.spark.gifts}・きらきら ${r.spark && r.spark.sparks}＝箱 1 つに 2 つ）`, !!r.spark && r.spark.gifts >= 3 && r.spark.sparks === 2 * r.spark.gifts, r.spark);
      check(`配達のあいだ描く回数が 16 以下（最大 ${r.maxCalls}）`, r.maxCalls > 0 && r.maxCalls <= 16, r.maxCalls);
      await ctx.close();
      const k = await openG(browser, 'GW18 calm', { opts: { reducedMotion: 'reduce' } });
      await setHidden(k.page, true);
      const c = await k.page.evaluate(() => { const S = window.__snow; S.advance(30); const st = S.stats(); return { fx: st.santaFx, calm: S.state().calm }; });
      check(`calm ではサンタの物（脚・尾・きらきら）を作らない（santaFx ${JSON.stringify(c.fx)}）`, c.calm === true && c.fx === null, c);
      await k.ctx.close();
    },
  },
];
