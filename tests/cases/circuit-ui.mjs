// NW: あおみさき サーキットの画面（games/circuit/）。約束 docs/circuit-contract.md
//   窓口 window.__circuit（G・ui・race・rs・post・advance(秒)・start(cfg)・stop()・run()）。無ければ例外で不合格にする。
//   クラウドは GPU が無い（ソフトウェアで描く）ので、いちばん軽い画質（?q=low&fixed=1）で、長く走る所は描かずに進める。なめらかさは見ない。
import { BASE, custom, newPage, seed, sleep, layoutProbe } from '../lib.mjs';

const URL_ = BASE + 'games/circuit/';
const PC = () => custom(640, 360, [0, 0, 0, 0], 'PC 640×360');
const PHONES = () => [custom(393, 852, [59, 0, 34, 0], 'iPhone 15 縦 393×852'), custom(852, 393, [0, 59, 21, 59], 'iPhone 15 横 852×393')];
async function openC(browser, label, { v = PC(), store = {}, touch = false } = {}) {
  const { ctx, page } = await newPage(browser, v, label, { touch });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await seed(page, store); await page.goto(URL_ + '?q=low&fixed=1');
  await page.waitForFunction(() => !!window.__circuit && window.__circuit.ui.screen === 'title', null, { timeout: 70000, polling: 200 });
  await page.evaluate(() => { const g = window.__circuit; g.render = g.post.render; g.post.render = () => {}; });   // 描くのを止めて速く（描く確かめのときだけ戻す）
  return { ctx, page, errs };
}
const startRace = (p, cfg) => p.evaluate(async (c) => {
  const g = window.__circuit; g.stop();
  g.start({ mode: 'race', car: 'gt', color: 1, laps: 1, opponents: 1, difficulty: 1, time: 'day', weather: 'dry', wet: 0, ...c });
  for (let i = 0; i < 900 && (g.G.kind !== 'race' || g.G.building); i++) await new Promise((r) => setTimeout(r, 50));
  if (g.G.kind !== 'race') throw new Error('レースが始まらない');
}, cfg);
const live = (p, sec) => p.evaluate((s) => { const g = window.__circuit; for (let i = 0; i < s * 15; i++) g.advance(1 / 15); return { ph: g.race?.phase, scr: g.ui.screen, t: g.race?.time }; }, sec);

export const tests = [
  {
    id: 'NW1', tier: 'smoke', title: 'サーキット：開くとタイトルが出て 3D が描ける・キーだけでレースが始まり、アクセルで走り、Esc で止まる', timeout: 150000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW1');
      const n = await page.evaluate(() => { const g = window.__circuit; g.stop(); g.post.render = g.render; g.advance(1 / 30); const gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(4), s = new Set(); for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { gl.readPixels(w * i / 10 | 0, h * j / 10 | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); s.add([b[0] >> 3, b[1] >> 3, b[2] >> 3].join()); } g.post.render = () => {}; g.run(); return s.size; });
      check(`タイトルの後ろの 3D が描けている（ちがう色 ${n}）`, n >= 12, n);
      for (let i = 0; i < 8; i++) { if (await page.evaluate(() => window.__circuit.G.kind === 'race' || !window.__circuit.ui.screen || window.__circuit.ui.screen === 'loading')) break; await page.keyboard.press('Enter'); await sleep(500); }
      const on = await page.waitForFunction(() => window.__circuit.G.kind === 'race' && !window.__circuit.G.building, null, { timeout: 60000, polling: 100 }).then(() => true, () => false);
      check('Enter だけでレースまで進める', on);
      await page.keyboard.down('ArrowUp');
      const go = await page.waitForFunction(() => window.__circuit.race.player.sim.state.speed > 8, null, { timeout: 40000, polling: 100 }).then(() => true, () => false);
      check('↑ で走り出す', go); await page.keyboard.up('ArrowUp');
      await page.keyboard.press('Escape'); await sleep(400);
      check('Esc で一時停止の画面', await page.evaluate(() => window.__circuit.ui.screen === 'pause' && window.__circuit.G.paused === true));
      check('ページのエラーなし', errs.length === 0, errs); await ctx.close();
    },
  },
  {
    id: 'NW2', tier: 'smoke', title: 'サーキット：WebGL が使えない・部品が来ないとき、文とメニューへ戻るボタンが出る',
    async run({ browser, check }) {
      const a = await newPage(browser, PC(), 'NW2 WebGL なし');
      await a.page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/i.test(String(t)) ? null : o.call(this, t, ...r); }; });
      await a.page.goto(URL_); await a.page.waitForSelector('#failBack', { timeout: 20000 });
      const box = await a.page.locator('#failBack').boundingBox(); check('WebGL なし：説明とボタン（44px 以上）', box.height >= 44 && /3D/.test(await a.page.evaluate(() => document.body.innerText)), box);
      await a.page.click('#failBack'); await a.page.waitForURL(BASE, { timeout: 10000 }); check('メニューへ戻れる', true); await a.ctx.close();
      const b = await newPage(browser, PC(), 'NW2 部品なし', { allowNetErrors: true }); await b.page.route('**/games/circuit/physics.js', (r) => r.abort());
      await b.page.goto(URL_); const ok = await b.page.waitForFunction(() => /よみこめませんでした/.test(document.getElementById('bootText')?.textContent || ''), null, { timeout: 15000 }).then(() => true, () => false);
      check('部品が来ない：「うまく よみこめませんでした」とメニューへの線', ok && (await b.page.locator('#boot a').boundingBox()).height >= 44); await b.ctx.close();
    },
  },
  {
    id: 'NW3', tier: 'full', title: 'サーキット：タイムアタックの 1 周で記録とゴーストが保存され、メニューのベストに出る', timeout: 240000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW3');
      await startRace(page, { mode: 'time', car: 'mr', laps: 0, opponents: 0 });
      await page.evaluate(() => { const g = window.__circuit; g.race.autopilotPlayer(true); g.world.update = () => {}; });
      for (let i = 0; i < 9 && !(await page.evaluate(() => window.__circuit.race.player.lapTimes.length)); i++) await live(page, 20);
      const r = await page.evaluate(() => { const j = (k) => JSON.parse(localStorage.getItem(k) || 'null'); return { laps: j('circuit.records')?.laps?.length, t: j('circuit.records')?.laps?.[0]?.time, g: j('circuit.ghost.mr.dry')?.lapTime }; });
      check(`記録 1 件・ゴーストの時間が同じ（${r.t}・${r.g}）`, r.laps === 1 && r.t > 90 && Math.abs(r.t - r.g) < 0.01, r);
      check('ページのエラーなし', errs.length === 0, errs);
      await page.goto(BASE); const card = await page.evaluate(() => document.querySelector('a.game[href*="circuit"]').textContent);
      const ms = Math.round(r.t * 1000), want = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
      check(`メニューのカードに ${want}`, card.includes(want), card); await ctx.close();
    },
  },
  {
    id: 'NW4', tier: 'full', title: 'サーキット：レースを最後まで走ると結果が出て、リプレイが動く', timeout: 240000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW4');
      await startRace(page, { opponents: 3 }); await page.evaluate(() => { const g = window.__circuit; g.race.autopilotPlayer(true); g.world.update = () => {}; });
      let s; for (let i = 0; i < 12; i++) { s = await live(page, 20); if (s.scr === 'result') break; }
      check('結果の画面', s.scr === 'result', s);
      const b = page.locator('button', { hasText: 'リプレイ' }).first(); await b.click(); const t = await live(page, 5);
      check('リプレイが始まる', await page.evaluate(() => !!window.__circuit.G.replay), t); check('ページのエラーなし', errs.length === 0, errs); await ctx.close();
    },
  },
  {
    id: 'NW5', tier: 'full', title: 'サーキット：保存がこわれていても開ける・メニューのベストもこわれない', timeout: 150000,
    async run({ browser, check }) {
      const bad = { 'circuit.settings': '{', 'circuit.choice': '{"car":"x","color":99,"mode":5}', 'circuit.records': '{"laps":[{"time":"a"},{"time":-1},null],"stats":3}', 'circuit.ghost.mr.dry': '{"lapTime":100}' };
      const { ctx, page, errs } = await openC(browser, 'NW5', { store: bad });
      check('開ける・知らない車は既定に戻る', await page.evaluate(() => window.__circuit.ui.choice.car === 'gt'));
      await startRace(page, { mode: 'time', car: 'mr', laps: 0, opponents: 0 }); await live(page, 12);
      check('こわれたゴーストでもタイムアタックが走る', (await page.evaluate(() => window.__circuit.race.time)) > 3);
      await page.evaluate(() => { const g = window.__circuit; g.race.autopilotPlayer(true); g.world.update = () => {}; });
      for (let i = 0; i < 9 && !(await page.evaluate(() => window.__circuit.race.player.lapTimes.length)); i++) await live(page, 20);
      const g2 = await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('circuit.ghost.mr.dry')); return { t: g.lapTime, n: g.data?.length }; });
      check('こわれた保存より遅い周でも、新しいゴーストに書き直される', g2.t > 90 && g2.n > 1000, g2); check('ページのエラーなし', errs.length === 0, errs);
      await page.goto(BASE); check('メニューが開き、カードがある', (await page.locator('a.game[href*="circuit"]').count()) === 1 && !/NaN|undefined/.test(await page.evaluate(() => document.body.innerText))); await ctx.close();
    },
  },
  {
    id: 'NW6', tier: 'full', title: 'サーキット：iPhone 15 縦横で、全部の画面のボタンが 44px 以上・画面の中・横にはみ出さない・指のボタンが出る・メニューへ戻れる', timeout: 240000,
    async run({ browser, check }) {
      for (const v of PHONES()) {
        const { ctx, page, errs } = await openC(browser, 'NW6 ' + v.label, { v, touch: true });
        for (const s of ['title', 'home', 'car', 'setup', 'settings', 'records']) {
          const r = await page.evaluate(async (n) => { const g = window.__circuit; g.ui.show(n); await new Promise((q) => setTimeout(q, 250)); const bad = [], scroll = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY + getComputedStyle(p).overflowX)) return true; return false; };
            const bs = [...document.querySelectorAll('.cr button,.cr a')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && getComputedStyle(e).visibility !== 'hidden'; });
            for (const e of bs) { const q = e.getBoundingClientRect(); if (q.height < 43.5 || q.width < 43.5 || q.left < -1 || q.right > innerWidth + 1 || (!scroll(e) && (q.top < -1 || q.bottom > innerHeight + 1))) bad.push([e.textContent.slice(0, 10) || e.getAttribute('aria-label'), Math.round(q.width), Math.round(q.height), Math.round(q.left), Math.round(q.top)]); } return { n: bs.length, bad, sw: document.documentElement.scrollWidth <= innerWidth }; }, s);
          if (s === 'setup') check(`${v.label}：準備の画面でアクセルを自動にできる・ブレーキ補助ははじめから あり`, await page.evaluate(() => { const g = window.__circuit, b = [...document.querySelectorAll('[data-row=touchAccel] button')].pop(); b.click(); const ok = g.ui.settings.touchAccel === 'auto' && g.ui.settings.brakeHelp === true; b.previousElementSibling.click(); return ok && g.ui.settings.touchAccel === 'manual'; }));
          check(`${v.label} ${s}：ボタン ${r.n} 個`, r.n > 0 && r.bad.length === 0 && r.sw, r.bad.slice(0, 6));
        }
        await startRace(page, {}); await live(page, 1);
        const tb = await page.evaluate(() => [...document.querySelectorAll('.b')].map((e) => { const q = e.getBoundingClientRect(); return { c: e.className, w: q.width, h: q.height, in: q.left >= 0 && q.top >= 0 && q.right <= innerWidth + 1 && q.bottom <= innerHeight + 1 }; }).filter((x) => x.w));
        const gap = await page.evaluate(() => { const r = (c) => document.querySelector('.crt .' + c).getBoundingClientRect(); return r('A').top - r('H').bottom; });
        check(`${v.label}：サイドブレーキとアクセルの間が 24px 以上（押しまちがい防止）`, gap >= 23.5, gap);
        check(`${v.label} 走る画面：指のボタン ${tb.length} 個が 44px 以上・画面の中`, tb.length >= 4 && tb.every((b) => b.w >= 43.5 && b.h >= 43.5 && b.in), tb);
        const small = await page.evaluate(() => { const bad = []; for (const root of document.querySelectorAll('.crt,.hud')) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (w.currentNode.nodeValue.trim() && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 11.99) bad.push([w.currentNode.nodeValue.trim(), getComputedStyle(e).fontSize]); } } return bad; });
        check(`${v.label} 走る画面：文字がすべて 12px 以上`, small.length === 0, small);
        check('ページのエラーなし', errs.length === 0, errs);
        await page.evaluate(() => { window.__circuit.ui.show('title'); }); await page.locator('a[href="../../"]').first().click({ force: true }); await page.waitForURL(BASE, { timeout: 15000 }); check('タイトルからメニューへ戻れる', true); await ctx.close();
      }
    },
  },
  {
    id: 'NW7', tier: 'full', title: 'サーキット：一時停止 → ここまでをリプレイ → 終わる で一時停止に戻り、続きを走れる（レース・タイムアタック）・次のレースに前の結果や印や影が残らない', timeout: 240000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW7');
      for (const mode of ['time', 'race']) {
        await startRace(page, { mode, laps: mode === 'race' ? 1 : 0, opponents: mode === 'race' ? 2 : 0 });
        await page.evaluate(() => window.__circuit.race.autopilotPlayer(true)); await live(page, 12);
        const press = (t) => page.evaluate((x) => { const b = [...document.querySelectorAll('.cr button')].find((e) => e.textContent.trim().startsWith(x) || e.getAttribute('aria-label') === x); if (!b) throw new Error('ボタンが無い：' + x); b.click(); }, t);
        await page.keyboard.press('Escape'); await page.evaluate(() => window.__circuit.advance(1 / 30));
        const t0 = await page.evaluate(() => window.__circuit.race.time);
        await press('ここまでをリプレイ'); await live(page, 2);
        const a = await page.evaluate(() => { const g = window.__circuit; return { rep: g.G.replay?.time, paused: g.G.paused, scr: g.ui.screen }; });
        check(`${mode}：リプレイが進む`, a.rep > 1 && !a.paused && a.scr === 'replay', a);
        await page.keyboard.press('Escape');
        const b = await page.evaluate(() => { const g = window.__circuit; return { scr: g.ui.screen, paused: g.G.paused, rep: g.G.replay, t: g.race.time }; });
        check(`${mode}：終わると一時停止の画面に戻る（時間は進んでいない）`, b.scr === 'pause' && b.paused && !b.rep && b.t === t0, b);
        await press('続ける'); await live(page, 1);
        check(`${mode}：続けるのあと、3 つ数えるあいだは止まっている`, (await page.evaluate(() => window.__circuit.race.time)) === t0);
        await live(page, 4);
        const c = await page.evaluate(() => { const g = window.__circuit; return { scr: g.ui.screen, t: g.race.time }; });
        check(`${mode}：続きを走れる`, !c.scr && c.t > t0 + 1, c);
      }
      const o = await page.evaluate(() => { const v = []; for (const m of window.__circuit.models) m.group.traverse((e) => { if (e.userData.blob) v.push(e.material.opacity); }); return v; });
      check('タイムアタックのあとも、車の下の影の濃さがそのまま', o.length === 3 && o.every((x) => x === 1), o);
      await page.evaluate(() => { window.__circuit.G.newBest = true; }); await startRace(page, {});
      check('「自己最高」の印は次のレースに残らない', await page.evaluate(() => window.__circuit.G.newBest === false));
      check('ページのエラーなし', errs.length === 0, errs); await ctx.close();
    },
  },
  {
    id: 'NW8', tier: 'full', title: 'サーキット：走っている間に 3D の準備が失われたら、音が止まり、［開き直す］で遊べる状態に戻る', timeout: 150000,
    async run({ browser, check }) {
      const { ctx, page } = await openC(browser, 'NW8'); await startRace(page, {});
      await page.evaluate(() => window.__circuit.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
      await page.waitForSelector('#failReload', { timeout: 10000 }); const q = await page.locator('#failReload').boundingBox();
      check('［開き直す］が 44px 以上', q.height >= 44 && q.width >= 44, q);
      await page.click('#failReload'); check('開き直すとタイトルに戻る', await page.waitForFunction(() => window.__circuit?.ui.screen === 'title', null, { timeout: 70000 }).then(() => true, () => false)); await ctx.close();
    },
  },
];
