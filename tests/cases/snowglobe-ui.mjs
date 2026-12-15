// GW: ひよこの スノードーム の画面（games/snowglobe/）。約束は docs/snowglobe-contract.md（§4.5・§4.6・§6）、項目は計画書 docs/plans/snowglobe.md §8.2。
//   画面の DOM：a#backBtn・[data-cmd="help"]・#soundBtn・#stage・canvas#dome・#stickZone・#stickBase・#stickKnob・#flapBtn・#shakeBtn・
//     #helpOverlay（[data-cmd="help-ok"]）・#noGlCard（a#noGlBack）
//   テスト用の窓口：window.__snow（= SnowTest）＝ { state(), input(), stats(), logic, glOk, noGl, advance(sec) }。無ければ例外で不合格にする（無いときに合格にしない）
//   保存は snowglobe.help（"1" だけ有効）の 1 つだけ。ゲームの中身は保存しない。
//   Chromium では WebGL が swiftshader（ソフトウェア）で動く。性能の時間は見ない（数の上限だけ。GW11）。物理は決まった刻みなので advance で決定的に確かめ、
//   実時間のループを待つ確かめは「実時間：」で始めて flaky の checks に当てる。
//   番号：GW1 開く（smoke）・GW2 WebGL なし（smoke）・GW3 ボタン・GW4 スティック（CDP のタッチ）・GW5 キーボード・GW6 上がれる高さの上限・GW7 メニューへ戻る・
//     GW8 保存・GW9 中断・GW10 画面内（4 つの大きさ）・GW11 描く数の上限・GW12 render.js が来ないとき・GW13 コンテキストを失う／render.js が遅い。
//   計画書の 動きを減らす設定・オフライン（sw）・コンテキストを失う は、このファイルではまだ（本作の段で足す）。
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
  const s = window.__snow.state(), c = s.chick;
  return { t: s.t, x: c.x, y: c.y, z: c.z, yaw: c.yaw, vx: c.vx, vy: c.vy, vz: c.vz, landed: c.landed, shakeT: s.shakeT, flapCool: s.flapCool, calm: s.calm, snowN: s.snow.n };
});
const inputOf = (p) => p.evaluate(() => window.__snow.input());
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0; }, sel);
const storedKeys = (p) => p.evaluate(() => { try { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; } catch { return null; } });
const knobShift = (p) => p.evaluate(() => { const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px/.exec(document.getElementById('stickKnob').style.transform || ''); return m ? Math.hypot(Number(m[1]), Number(m[2])) : 0; });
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
const fwdMove = (a, b) => (b.x - a.x) * Math.sin(a.yaw) + (b.z - a.z) * Math.cos(a.yaw);   // a のときの向きへ進んだ長さ
const wrapDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export const tests = [
  {
    id: 'GW1', tier: 'smoke', title: 'スノードーム 開く：はじめてなら あそびかた（物理は止まる）→［はじめる］で閉じて始まる・snowglobe.help=1 だけが書かれる・WebGL2 で描けている（描く回数 > 0・画面の点が 4 色以上）・2 回目はカードなし・保存は snowglobe.help の 1 つだけ',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW1', { help: false });
      check('はじめは あそびかた（#helpOverlay）が出ていて、WebGL の案内（#noGlCard）は出ない・glOk', (await vis(page, '#helpOverlay')) && !(await vis(page, '#noGlCard')) && (await page.evaluate(() => window.__snow.glOk === true && window.__snow.noGl === false)), null);
      check('あそびかたの見出しと［はじめる］がある', (await page.evaluate(() => /あそびかた/.test(document.getElementById('helpTitle').textContent) && !!document.querySelector('#helpOverlay [data-cmd="help-ok"]'))), null);
      await sleep(700);
      const a = await st(page);
      check(`あそびかたを開いている間は物理が止まる（t = ${a.t}）・まだ保存は無い`, a.t === 0 && (await storedKeys(page))['snowglobe.help'] === undefined, a);
      const stats = await page.evaluate(() => window.__snow.stats());
      check(`絵は描かれている（描く回数 ${stats && stats.calls}・三角形 ${stats && stats.triangles}）`, !!stats && stats.calls > 0 && stats.triangles > 0, stats);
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
    id: 'GW3', tier: 'full', title: 'スノードーム ボタン：スティックの台・ふわっ・ゆらす・← メニュー・？・♪ が 44px 以上・［ふわっ］を押すと浮く（flap の音・上向きの速さ）・［ゆらす］で雪が舞い（shake の音・押せない間は aria-disabled・すぐの 2 回目は効かない）・♪ でオン・オフ',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW3', { opts: { initScript: SFX_SPY } });
      const probe = await layoutProbe(page, '#backBtn, [data-cmd="help"], #soundBtn, #flapBtn, #shakeBtn, #stickBase', SMOKE_V().safe, { minSel: '#backBtn, [data-cmd="help"], #soundBtn, #flapBtn, #shakeBtn, #stickBase' });
      check(`6 つの操作（スティック・ふわっ・ゆらす・メニュー・？・♪）が見えていて、すべて 44px 以上（小さい物 ${probe.small.join('・') || 'なし'}）`, probe.n === 6 && probe.small.length === 0, probe);
      const names = await page.evaluate(() => ['#flapBtn', '#shakeBtn', '[data-cmd="help"]', '#soundBtn'].map((s) => document.querySelector(s).getAttribute('aria-label')));
      check(`ボタンに読み上げの名前がある（${names.join('・')}）`, names.every((n) => n && n.length > 0), names);
      const a = await st(page);
      await page.tap('#flapBtn');
      check('［ふわっ］を押すと 浮く（上向きの速さが出て、すわった状態でなくなる）', await until(page, () => { const c = window.__snow.state().chick; return c.landed === false && c.y > -1.55; }, null, 8000), { before: a, after: await st(page) });
      const p1 = await plays(page);
      check(`flap の音が鳴る（${p1.map((x) => x.n).join('・')}）。音の名前は sfx.js の表にある`, p1.some((x) => x.n === 'flap') && p1.filter((x) => x.n === 'flap').every((x) => x.known), p1);
      const snow0 = await page.evaluate(() => Array.from(window.__snow.state().snow.vel.slice(0, 300)));
      await page.tap('#shakeBtn');
      const p2 = await plays(page);
      const dis = await page.evaluate(() => document.getElementById('shakeBtn').getAttribute('aria-disabled'));
      check(`［ゆらす］で shake の音が 1 回・押せない間は aria-disabled="true"（${dis}）`, p2.filter((x) => x.n === 'shake').length === 1 && dis === 'true', p2);
      await page.tap('#shakeBtn', { force: true });   // aria-disabled の間は Playwright が待ってしまうので、待たずに押す
      const p3 = await plays(page);
      check('ゆらす の すぐの 2 回目は効かない（shake の音は 1 回のまま）', p3.filter((x) => x.n === 'shake').length === 1, p3);
      check('実時間：ゆらすと雪の速さが変わる（舞い上がる）', await until(page, (s0) => { const v = window.__snow.state().snow.vel; for (let i = 0; i < s0.length; i++) if (Math.abs(v[i] - s0[i]) > 0.3) return true; return false; }, snow0, 8000), null);
      check('実時間：約 1 秒たつと ゆらす がまた押せる（aria-disabled が外れる）', await until(page, () => !document.getElementById('shakeBtn').hasAttribute('aria-disabled'), null, 8000), null);
      // キーボード・読み上げ（click の detail が 0）でも効く。指（detail が 1 以上）は pointerdown で動かし済みなので click では二重に動かさない
      await page.evaluate(() => window.__snow.advance(0.6));
      const cf = async () => (await plays(page)).filter((x) => x.n === 'flap').length;
      const f0 = await cf();
      await page.evaluate(() => { document.getElementById('flapBtn').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); window.__snow.advance(0.3); });
      const f1 = await cf();
      await page.evaluate(() => { document.getElementById('flapBtn').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); window.__snow.advance(0.3); });
      const f2 = await cf();
      check(`click（detail=0。キーボード・読み上げ）で ［ふわっ］が効く・detail=1（指）では二重に動かない（flap の音 ${f0} → ${f1} → ${f2}）`, f1 === f0 && f2 === f0 + 1, { f0, f1, f2 });
      await page.evaluate(() => window.__snow.advance(1.2));
      const s0 = (await plays(page)).filter((x) => x.n === 'shake').length;
      await page.evaluate(() => { document.getElementById('shakeBtn').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); window.__snow.advance(0.1); });
      const s1 = (await plays(page)).filter((x) => x.n === 'shake').length;
      check(`click（detail=0）で ［ゆらす］も効く（shake の音 ${s0} → ${s1}）`, s1 === s0 + 1, { s0, s1 });
      const pressed0 = await page.getAttribute('#soundBtn', 'aria-pressed');
      await page.tap('#soundBtn');
      const pressed1 = await page.getAttribute('#soundBtn', 'aria-pressed');
      check(`♪ でオン・オフが切り替わる（aria-pressed ${pressed0} → ${pressed1}）`, pressed0 !== pressed1, null);
      await ctx.close();
    },
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
  },
  {
    id: 'GW4', tier: 'full', cdp: 'CDP のタッチ操作（スティック・マルチタッチ・pointercancel）', title: 'スノードーム スティック（タッチ）：つまみを上へ倒すと前へ進む・右へ倒すと向きが変わる（yaw が減る）・離すとつまみが中心へ戻り入力が 0・スティックを倒したまま［ふわっ］も効く（2 本の指）・pointercancel で戻る',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW4', { opts: { initScript: SFX_SPY } });
      const t = await touch(ctx, page);
      const [cx, cy] = await t.center('#stickBase');
      // 上へ
      const a = await st(page);
      await t.send('touchStart', [{ x: cx, y: cy, id: 1 }]);
      await t.send('touchMove', [{ x: cx, y: cy - 20, id: 1 }]);
      await t.send('touchMove', [{ x: cx, y: cy - 40, id: 1 }]);
      check('つまみを上へ倒すと 入力の sy が 0.5 より大きい・つまみが動く', await until(page, () => { const i = window.__snow.input(); return !!i && i.sy > 0.5; }, null, 5000) && (await knobShift(page)) > 20, { input: await inputOf(page), knob: await knobShift(page) });
      check('実時間：前へ進む（始めの向きの方へ 0.2u 以上）', await until(page, (a) => { const c = window.__snow.state().chick; return (c.x - a.x) * Math.sin(a.yaw) + (c.z - a.z) * Math.cos(a.yaw) > 0.2; }, a, 12000), { a, now: await st(page) });
      // 倒したまま ふわっ（2 本目の指）
      const [fx, fy] = await t.center('#flapBtn');
      await t.send('touchStart', [{ x: cx, y: cy - 40, id: 1 }, { x: fx, y: fy, id: 2 }]);
      const two = await until(page, () => { const i = window.__snow.input(); return !!i && i.pointers === 2; }, null, 5000);
      const i2 = await inputOf(page);
      check(`スティックを倒したまま ［ふわっ］を押せる（指 ${i2 && i2.pointers} 本・sy ${i2 && i2.sy.toFixed(2)}・flap の音 ${(await plays(page)).filter((x) => x.n === 'flap').length} 回）`, two && i2.sy > 0.5 && (await plays(page)).some((x) => x.n === 'flap'), { i2, plays: await plays(page) });
      // 離す
      await t.send('touchEnd', []);
      check('離すと 入力が 0（sx・sy・指 0 本）になり、つまみが中心へ戻る', await until(page, () => { const i = window.__snow.input(); return !!i && i.sx === 0 && i.sy === 0 && i.pointers === 0; }, null, 5000) && (await until(page, () => { const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px/.exec(document.getElementById('stickKnob').style.transform || ''); return !m || Math.hypot(Number(m[1]), Number(m[2])) < 1; }, null, 5000)), { input: await inputOf(page), knob: await knobShift(page) });
      check('実時間：離したあと速さが減っていく（水平の速さ 0.15 以下）', await until(page, () => { const c = window.__snow.state().chick; return Math.hypot(c.vx, c.vz) < 0.15; }, null, 15000), await st(page));
      // 右へ（向きが変わる）
      await until(page, () => window.__snow.state().chick.landed === true, null, 15000);
      const b = await st(page);
      await t.send('touchStart', [{ x: cx, y: cy, id: 1 }]);
      await t.send('touchMove', [{ x: cx + 20, y: cy, id: 1 }]);
      await t.send('touchMove', [{ x: cx + 40, y: cy, id: 1 }]);
      const turned = await until(page, (yaw0) => { let d = window.__snow.state().chick.yaw - yaw0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d < -0.3; }, b.yaw, 12000);
      const bi = await inputOf(page);
      check(`実時間：右へ倒すと向きが変わる（yaw が減る方向。sx ${bi && bi.sx.toFixed(2)}・yaw ${b.yaw.toFixed(2)} → ${(await st(page)).yaw.toFixed(2)}）`, turned && bi.sx > 0.5, { b, bi });
      await t.send('touchEnd', []);
      // pointercancel
      await t.send('touchStart', [{ x: cx, y: cy, id: 1 }]);
      await t.send('touchMove', [{ x: cx, y: cy - 40, id: 1 }]);
      const down = await until(page, () => { const i = window.__snow.input(); return !!i && i.sy > 0.5; }, null, 5000);
      await t.send('touchCancel', []).catch(() => t.send('touchEnd', []));
      check('pointercancel でも 入力が 0 に戻り、つまみが中心へ戻る（倒しっぱなしにならない）', down && (await until(page, () => { const i = window.__snow.input(); return !!i && i.sx === 0 && i.sy === 0 && i.pointers === 0; }, null, 5000)) && (await until(page, () => { const m = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px/.exec(document.getElementById('stickKnob').style.transform || ''); return !m || Math.hypot(Number(m[1]), Number(m[2])) < 1; }, null, 5000)), { input: await inputOf(page), knob: await knobShift(page) });
      await ctx.close();
    },
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
  },
  {
    id: 'GW5', tier: 'full', title: 'スノードーム キーボード：↑（W）で前へ・→ で向きが変わる（yaw が減る）・← で逆・スペースで ふわっ（flap の音）・X で ゆらす（shake の音）。入力欄に打っても動かない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW5', { opts: { initScript: SFX_SPY } });
      await page.evaluate(() => { document.body.focus(); });
      const a = await st(page);
      await page.keyboard.down('ArrowUp');
      const fwd = await until(page, (a) => { const c = window.__snow.state().chick; return (c.x - a.x) * Math.sin(a.yaw) + (c.z - a.z) * Math.cos(a.yaw) > 0.25; }, a, 12000);
      const iUp = await inputOf(page);
      await page.keyboard.up('ArrowUp');
      check(`実時間：↑ を押している間 前へ進む（入力 sy ${iUp && iUp.sy.toFixed(2)}・進んだ ${fwdMove(a, await st(page)).toFixed(2)}u）`, fwd && iUp.sy > 0.5, { a, now: await st(page) });
      check('↑ を離すと入力が 0 に戻る', await until(page, () => { const i = window.__snow.input(); return !!i && i.sx === 0 && i.sy === 0; }, null, 5000), await inputOf(page));
      await until(page, () => Math.hypot(window.__snow.state().chick.vx, window.__snow.state().chick.vz) < 0.2, null, 15000);
      const b = await st(page);
      await page.keyboard.down('ArrowRight');
      const right = await until(page, (yaw0) => { let d = window.__snow.state().chick.yaw - yaw0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d < -0.3; }, b.yaw, 12000);
      await page.keyboard.up('ArrowRight');
      check('実時間：→ で向きが変わる（yaw が減る）', right, { b, now: await st(page) });
      const c = await st(page);
      await page.keyboard.down('ArrowLeft');
      const left = await until(page, (yaw0) => { let d = window.__snow.state().chick.yaw - yaw0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d > 0.3; }, c.yaw, 12000);
      await page.keyboard.up('ArrowLeft');
      check('実時間：← で逆へ向きが変わる（yaw が増える）', left, { c, now: await st(page) });
      // W
      const w0 = await st(page);
      await page.keyboard.down('w');
      const wOk = await until(page, (a) => { const c = window.__snow.state().chick; return (c.x - a.x) * Math.sin(a.yaw) + (c.z - a.z) * Math.cos(a.yaw) > 0.2; }, w0, 12000);
      await page.keyboard.up('w');
      check('実時間：W でも前へ進む', wOk, { w0, now: await st(page) });
      // スペース・X
      await page.keyboard.press('Space');
      check('スペースで ふわっ（flap の音が鳴る）', (await plays(page)).some((x) => x.n === 'flap'), await plays(page));
      check('実時間：浮く（すわった状態でなくなる・高さが上がる）', await until(page, () => window.__snow.state().chick.landed === false, null, 8000), await st(page));
      await sleep(1100);
      await page.keyboard.press('x');
      check('X で ゆらす（shake の音が鳴る）', (await plays(page)).some((x) => x.n === 'shake'), await plays(page));
      // 入力欄に打っても動かない（入力欄を足してから）
      await page.evaluate(() => { const i = document.createElement('input'); i.id = 'tmpIn'; i.style.cssText = 'position:fixed;left:0;top:60px;z-index:99'; document.body.appendChild(i); i.focus(); });
      const f0 = (await plays(page)).filter((x) => x.n === 'flap').length;
      await page.keyboard.press('Space'); await page.keyboard.press('Space');
      const i3 = await inputOf(page);
      check('入力欄に打っているときは スペースで ふわっ しない', (await plays(page)).filter((x) => x.n === 'flap').length === f0 && i3.sy === 0, { f0, plays: await plays(page) });
      await ctx.close();
    },
    flaky: { why: '実時間のループ（ソフトウェア描画）の進みを待つ', checks: /実時間/ },
  },
  {
    id: 'GW6', tier: 'full', title: 'スノードーム 上がれる高さの上限：ふわっ を何度も押しても足もとの y が CEIL_Y（2.5）を超えない（画面から押す 24 回・別の状態で 40 秒ぶんの連打）。しっかり上がる（2.0 以上）',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW6');
      const C = await page.evaluate(() => window.__snow.logic.CONST);
      check(`上限は約束どおり CEIL_Y = 2.5（${C.CEIL_Y}）`, C.CEIL_Y === 2.5, C.CEIL_Y);
      // 画面のボタンから押す。押すたびに物理を 0.3 秒進める（実時間のループにも依らず決定的）
      let maxY = -Infinity, bad = 0;
      for (let i = 0; i < 24; i++) {
        await page.tap('#flapBtn');
        const r = await page.evaluate(() => { window.__snow.advance(0.3); const c = window.__snow.state().chick; return { y: c.y, ok: Number.isFinite(c.y) && Number.isFinite(c.vy) }; });
        maxY = Math.max(maxY, r.y); if (!r.ok) bad++;
      }
      check(`画面から ふわっ を 24 回：最高 ${maxY.toFixed(3)} ≦ 2.5・2.0 以上に上がった・数が壊れない`, maxY <= C.CEIL_Y + 1e-6 && maxY >= 2.0 && bad === 0, { maxY, bad });
      // 別の状態（連打・前進つき）を 40 秒ぶん
      const r2 = await page.evaluate(() => {
        const L = window.__snow.logic, s = L.create(7, {});
        let maxY = -Infinity, over = 0, finite = true;
        for (let i = 0; i < 60 * 40; i++) {
          L.step(s, { flap: true, sx: i % 400 < 200 ? 0.5 : -0.5, sy: i % 600 < 300 ? 0.8 : 0 }, 1 / 60);
          const y = s.chick.y;
          if (!Number.isFinite(y) || !Number.isFinite(s.chick.vy)) finite = false;
          if (y > maxY) maxY = y;
          if (y > L.CONST.CEIL_Y + 1e-6) over++;
        }
        return { maxY, over, finite };
      });
      check(`40 秒の連打：最高 ${r2.maxY.toFixed(3)} ≦ 2.5（超えた刻み ${r2.over}）・2.0 以上に上がる`, r2.over === 0 && r2.finite && r2.maxY >= 2.0, r2);
      await ctx.close();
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
        await page.keyboard.down('ArrowUp'); await sleep(400); await page.keyboard.up('ArrowUp');
        await page.tap('#flapBtn');
        await page.click('#backBtn');
        await page.waitForURL(BASE, { timeout: 10000 }).catch(() => {});
        check('遊んでいる途中でも ← メニュー でメニューへ戻れる', page.url() === BASE && (await page.evaluate(() => !!document.querySelector('a.game'))), page.url());
        // メニューのカード
        const card = await page.evaluate(() => {
          const a = document.querySelector('a.game[href$="games/snowglobe/"]');
          if (!a) return null;
          return { text: a.textContent.replace(/\s+/g, ' ').trim(), best: !!a.querySelector('.best'), tag: (a.querySelector('.tag') || {}).textContent || '', aria: a.getAttribute('aria-label') || '', art: !!a.querySelector('canvas') };
        });
        check(`メニューにスノードームのカードがある（${card && card.text}）`, !!card && /スノードーム/.test(card.text) && card.art, card);
        check('カードに Best の行（.best・「ベスト」「まだ記録なし」）が無い', !!card && !card.best && !/ベスト|Best|記録/.test(card.text + card.aria), card);
        check('説明に「iPhone 15」・「しさくちゅう」の札（公開の最初の版）', !!card && /iPhone 15/.test(card.text) && card.tag === 'しさくちゅう', card);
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
        await page.keyboard.down('ArrowUp'); await sleep(300); await page.keyboard.up('ArrowUp');
        await page.keyboard.press('Space'); await sleep(200); await page.keyboard.press('x');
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
    id: 'GW10', tier: 'full', title: 'スノードーム 画面に収まる：iPhone 15（393×852・852×393）・15 Pro Max（430×932・932×430）の縦横で、スティック・ふわっ・ゆらす・メニュー・？・♪ が画面内（safe-area の内側）・44px 以上・重ならない・横スクロール無し・canvas が全面・あそびかたの［はじめる］へ届く',
    async run({ browser, check }) {
      for (const v of [...PORTRAITS(), ...LANDSCAPES()]) {
        const { ctx, page } = await openG(browser, 'GW10', { v });
        const sel = '#backBtn, [data-cmd="help"], #soundBtn, #flapBtn, #shakeBtn, #stickBase';
        const probe = await layoutProbe(page, sel, v.safe, { overlapSel: '#topBar .btn, #flapBtn, #shakeBtn, #stickBase', minSel: sel });
        check(`${v.label}：6 つの操作が見えていて、画面内（safe-area の内側）・44px 以上・重ならない・横スクロールなし（外 ${probe.outside.join('・') || 'なし'}／重なり ${probe.overlaps.join('・') || 'なし'}／小さい ${probe.small.join('・') || 'なし'}）`, probe.n === 6 && probe.outside.length === 0 && probe.overlaps.length === 0 && probe.small.length === 0 && !probe.hscroll, probe);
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
    id: 'GW11', tier: 'full', title: 'スノードーム 描く数の上限（計画書 §5.1。数で見るので揺れない）：描く回数 16 以下・三角形 2 万以下・半透明 1・光 2（点光源 0）・影なし・雪 3000 以下で既定 2000・ピクセル比は端末のまま（2）。物理を進めて ゆらす・ふわっ をしても超えない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'GW11');
      const pick = async () => page.evaluate(() => { window.__snow.advance(0.2); return window.__snow.stats(); });
      const a = await pick();
      const lim = (s) => s && s.calls > 0 && s.calls <= 16 && s.triangles > 0 && s.triangles <= 20000 && s.transparent <= 1 && s.lights <= 2 && s.pointLights === 0 && s.shadow === false && s.snow <= 3000;
      check(`始め：描く ${a.calls} 回（≦16）・三角形 ${a.triangles}（≦2 万）・半透明 ${a.transparent}（≦1）・光 ${a.lights}（≦2）・点光源 ${a.pointLights}（0）・影 ${a.shadow}（なし）・雪 ${a.snow}（既定 2000）`, lim(a) && a.snow === 2000, a);
      check(`ピクセル比は端末のまま（dpr ${a.dpr}。この画面は 2）`, a.dpr === 2, a);
      await page.tap('#shakeBtn');
      await page.tap('#flapBtn');
      const b = await pick();
      await page.keyboard.down('ArrowUp'); await sleep(500); await page.keyboard.up('ArrowUp');
      const c = await pick();
      check(`ゆらす・ふわっ・前進のあとも超えない（描く ${b.calls}/${c.calls}・三角形 ${b.triangles}/${c.triangles}）`, lim(b) && lim(c), { b, c });
      await ctx.close();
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
