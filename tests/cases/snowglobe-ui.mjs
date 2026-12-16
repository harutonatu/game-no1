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
  for (let i = 1; i < 40; i++) for (const dy of [2, 5]) {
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
// タップを受けたとき 星のどこに当たったか（pick）を、同じ作業のうちに記録する（カメラが動く前の値。ゴールとの比べ用）
const hookPick = (p) => p.evaluate(() => {
  const cv = document.getElementById('dome');
  window.__pk = null;
  cv.addEventListener('pointerup', (e) => { window.__pk = { cx: e.clientX, cy: e.clientY, p: window.__snow.pick(e.clientX, e.clientY) }; });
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
    id: 'GW6', tier: 'full', title: 'スノードーム 構図（飛行視点）：iPhone 15・15 Pro Max の縦横で 5・7.3・20・41 秒たったとき（__snow.project() の chick・horizon）、縦は地平線の y が −0.05〜0.35・ペンギンの y が 0.0〜0.6、横は地平線の y が −0.45〜0.15・ペンギンの y が −0.2〜0.55、どれもペンギンの x が −0.95〜0.95・上の行が空の色（地面の雪の白ではない）・下の行の真ん中の半分が地面か物（pick が当たる）',
    async run({ browser, check }) {
      // 範囲は約束 §3.10.5 の計算（縦：地平線 0.06〜0.20・ペンギン 0.22〜0.37／横：地平線 −0.25〜−0.01・ペンギン 0.04〜0.30）に余りを足した物（約束 §8.2 GW6・決定 #36）
      const RANGE = { port: { hor: [-0.05, 0.35], pen: [0.0, 0.6] }, land: { hor: [-0.45, 0.15], pen: [-0.2, 0.55] } };
      for (const v of [...PORTRAITS(), ...LANDSCAPES()]) {
        const portrait = v.h > v.w;
        const R = portrait ? RANGE.port : RANGE.land;
        const { ctx, page } = await openG(browser, 'GW6', { v });
        let tNow = 0;
        for (const T of [5, 7.3, 20, 41]) {
          await page.evaluate((d) => window.__snow.advance(d), T - tNow); tNow = T;
          const lb = `${v.label}（${T} 秒）`;
          const pj = await page.evaluate(() => window.__snow.project());
          check(`${lb}：__snow.project() が { chick, horizon } を返す`, !!pj && ['chick', 'horizon'].every((k) => pj[k] && Number.isFinite(pj[k].x) && Number.isFinite(pj[k].y)), pj);
          if (!pj || !pj.chick || !pj.horizon) break;
          const H = pj.horizon, C = pj.chick;
          check(`${lb}：地平線の y が ${R.hor[0]}〜${R.hor[1]}（${H.y.toFixed(3)}）`, H.y >= R.hor[0] && H.y <= R.hor[1], pj);
          check(`${lb}：ペンギンの y が ${R.pen[0]}〜${R.pen[1]}（${C.y.toFixed(3)}）`, C.y >= R.pen[0] && C.y <= R.pen[1], pj);
          check(`${lb}：ペンギンの x が −0.95〜0.95（${C.x.toFixed(3)}）`, C.x >= -0.95 && C.x <= 0.95, pj);
          const rows = await edgeRows(page);
          check(`${lb}：画面のいちばん上の行が空の色（${rows.top ? rows.top.sky : '?'}/${rows.top ? rows.top.n : '?'} 点。読んだ色 ${JSON.stringify(rows.top && rows.top.seen)}）`, !rows.err && rows.top.sky >= rows.top.n * 0.9, rows);
          check(`${lb}：画面のいちばん下の行の真ん中の半分が地面か物（pick が当たる ${rows.bot ? rows.bot.ground : '?'}/${rows.bot ? rows.bot.n : '?'} 点。外れ ${JSON.stringify(rows.bot && rows.bot.miss)}）`, !rows.err && rows.bot.ground === rows.bot.n, rows);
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
        check('説明に「ペンギン」「iPhone 15」・「しさくちゅう」の札（公開の最初の版）', !!card && /ペンギン/.test(card.text) && /iPhone 15/.test(card.text) && card.tag === 'しさくちゅう', card);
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
    id: 'GW10', tier: 'full', title: 'スノードーム 画面に収まる：iPhone 15（393×852・852×393）・15 Pro Max（430×932・932×430）の縦横で、ゆらす・メニュー・？・♪ が画面内（safe-area の内側）・44px 以上・重ならない・横スクロール無し・canvas が全面・あそびかたの［はじめる］へ届く',
    async run({ browser, check }) {
      for (const v of [...PORTRAITS(), ...LANDSCAPES()]) {
        const { ctx, page } = await openG(browser, 'GW10', { v });
        const sel = '#backBtn, [data-cmd="help"], #soundBtn, #shakeBtn';
        const probe = await layoutProbe(page, sel, v.safe, { overlapSel: '#topBar .btn, #shakeBtn', minSel: sel });
        check(`${v.label}：4 つの操作が見えていて、画面内（safe-area の内側）・44px 以上・重ならない・横スクロールなし（外 ${probe.outside.join('・') || 'なし'}／重なり ${probe.overlaps.join('・') || 'なし'}／小さい ${probe.small.join('・') || 'なし'}）`, probe.n === 4 && probe.outside.length === 0 && probe.overlaps.length === 0 && probe.small.length === 0 && !probe.hscroll, probe);
        const cv = await page.evaluate(() => { const c = document.getElementById('dome').getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(); return { cw: c.width, ch: c.height, sw: s.width, sh: s.height, w: innerWidth, bottom: s.bottom, h: innerHeight }; });
        check(`${v.label}：canvas が #stage いっぱい（${Math.round(cv.cw)}×${Math.round(cv.ch)}）・#stage は画面の幅いっぱいで下端まで`, Math.abs(cv.cw - cv.sw) < 1 && Math.abs(cv.ch - cv.sh) < 1 && Math.abs(cv.sw - cv.w) < 1 && Math.abs(cv.bottom - cv.h) < 1, cv);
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
    id: 'GW11', tier: 'full', title: 'スノードーム 描く数の上限（数で見るので揺れない）：6 つの村の上（goto で ±x・±y・±z）と 2 つの林の上（(1,1,1)・(−1,−1,−1)）で advance(1) のあと、描く回数 16 以下・三角形 2 万以下・半透明 1・光 2（点光源 0）・影なし・雪 3000 以下で既定 2000・movers 18・chunks 12・chunksVisible 6 以下・ピクセル比は端末のまま（2）。ゆらす・タップのあとも超えない。動きを減らす（calm）では雪 800・ゆらしても wobT と cam.shakeT が 0。デバッグの cam・scale は範囲に切る',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW11');
      const pick = async () => page.evaluate(() => { window.__snow.advance(0.2); return window.__snow.stats(); });
      const lim = (s) => s && s.calls > 0 && s.calls <= 16 && s.triangles > 0 && s.triangles <= 20000 && s.transparent <= 1 && s.lights <= 2 && s.pointLights === 0 && s.shadow === false && s.snow <= 3000;
      const a = await pick();
      check(`始め：描く ${a.calls} 回（≦16）・三角形 ${a.triangles}（≦2 万）・半透明 ${a.transparent}（≦1）・光 ${a.lights}（≦2）・点光源 ${a.pointLights}（0）・影 ${a.shadow}（なし）・雪 ${a.snow}（既定 2000）`, lim(a) && a.snow === 2000, a);
      check(`動く小物 movers ${a.movers}（人 18）・区画 chunks ${a.chunks}（12）・見えている区画 chunksVisible ${a.chunksVisible}（≦6）`, a.movers === 18 && a.chunks === 12 && a.chunksVisible <= 6, a);
      check(`ピクセル比は端末のまま（dpr ${a.dpr}。この画面は 2）`, a.dpr === 2, a);
      // 6 つの村・2 つの林の上
      const spots = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, -1, -1]];
      const worst = { calls: 0, triangles: 0, vis: 0 }; let allOk = true; const bad = [];
      for (const [x, y, z] of spots) {
        const s = await page.evaluate(([x, y, z]) => { const ok = window.__snow.logic.placeChick(window.__snow.state(), x, y, z); window.__snow.advance(1); return { ok, st: window.__snow.stats() }; }, [x, y, z]);
        const good = s.ok && lim(s.st) && s.st.movers === 18 && s.st.chunks === 12 && s.st.chunksVisible <= 6;
        if (!good) { allOk = false; bad.push({ at: [x, y, z], s }); }
        worst.calls = Math.max(worst.calls, s.st.calls); worst.triangles = Math.max(worst.triangles, s.st.triangles); worst.vis = Math.max(worst.vis, s.st.chunksVisible);
      }
      check(`8 か所（6 つの村・2 つの林）の上：最大で 描く ${worst.calls} 回・三角形 ${worst.triangles}・見える区画 ${worst.vis}（上限を超えない）`, allOk, bad);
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
        await d.ctx.close();
      }
      // 動きを減らす
      const k = await openG(browser, 'GW11 calm', { opts: { reducedMotion: 'reduce' } });
      const s0 = await st(k.page), cs = await k.page.evaluate(() => { window.__snow.advance(0.2); return window.__snow.stats(); });
      check(`動きを減らす設定では calm が true・雪が 800（${s0.calm}・${cs.snow}）`, s0.calm === true && cs.snow === 800 && s0.snowN === 800, { s0, cs });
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
];
