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
// コースを替えると描く部品（post）が作り直されるので、「描かない」を付け直す（忘れると何百枚もたまって、頁が返事をしなくなる）
const mute = (p) => p.evaluate(() => { const g = window.__circuit; if (g.post.render !== g.none) { g.render = g.post.render; g.post.render = g.none = () => {}; } });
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
  {
    id: 'NW9', tier: 'full', title: 'サーキット：環状バトル：ホーム → 注意 → 相手 → 勝負に行く → パッシング → 決着 → 賞金が保存される・もう一度・やめると一覧へ戻る・記録が蒼岬と混ざらない', timeout: 240000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW9', { v: PHONES()[1], touch: true });
      const act = (a) => page.evaluate((x) => { const e = document.querySelector(`.cr [data-act="${x}"]`); if (!e) throw new Error('ボタンが無い：' + x + '／画面 ' + window.__circuit.ui.screen); e.click(); return window.__circuit.ui.screen; }, a);
      await page.evaluate(() => { window.__circuit.stop(); window.__circuit.ui.show('home'); });
      check('はじめは「交通ルールを守って」の注意', (await act('battle')) === 'battleNote' && await page.evaluate(() => /交通ルール/.test(document.querySelector('.cr').textContent)));
      await page.evaluate(() => { document.querySelector('.cr [data-main]').click(); }); check('相手の一覧に 12 組・© OpenStreetMap', await page.evaluate(() => document.querySelectorAll('.cr .rv').length === 12 && !!document.querySelector('.cr a[href="https://www.openstreetmap.org/copyright"]')));
      await act('rv:takoyaki');
      const go = async (f) => { await f(); await page.evaluate(async () => { const g = window.__circuit; for (let i = 0; i < 900 && (g.G.kind !== 'race' || g.G.building); i++) await new Promise((r) => setTimeout(r, 50)); if (!g.G.B) throw new Error('勝負が始まらない'); }); await mute(page); };
      await go(() => act('fight'));
      const st = await page.evaluate(() => ({ t: window.__circuit.T.id, n: window.__circuit.race.sims.length, night: window.__circuit.ui.choice.time }));
      check('大阪・自分と相手の 2 台', st.t === 'osaka' && st.n === 2, st);
      // 自動運転と、届いたら押すパッシングで決着まで
      const fight = (sec) => page.evaluate((s) => { const g = window.__circuit, P = g.input.poll, seen = new Set(); g.race.autopilotPlayer(true); g.world.update = () => {}; let btn = false; g.input.poll = () => ({ steer: 0, throttle: 1, brake: 0, handbrake: 0, passing: g.G.B?.canPass >= 0 });
        for (let i = 0; i < s * 15 && !(g.G.done); i++) { g.advance(1 / 15); if (g.G.B) { seen.add(g.G.B.phase); if (g.G.B.canPass >= 0) btn = btn || document.querySelector('.crt .F').getBoundingClientRect().width >= 44; } } g.input.poll = P; return { seen: [...seen], btn, done: g.G.done, scr: g.ui.screen, win: g.G.B?.winner }; }, sec);
      const r = await fight(240);
      check('流し走り → 用意 → 勝負 → 決着・結果の画面', ['cruise', 'ready', 'battle', 'end'].every((x) => r.seen.includes(x)) && r.scr === 'battleResult', r); check('近づくとパッシングのボタンが出る', r.btn, r);
      const c1 = await page.evaluate(() => JSON.parse(localStorage.getItem('circuit.career'))); check(`勝って賞金が 1 回だけ入り、保存される（${c1.money} 円）`, r.win === 'me' && c1.money >= 400000 && c1.money < 700000 && c1.beaten.takoyaki === 1 && c1.stats.win === 1, c1);
      const rec = await page.evaluate(() => { const g = window.__circuit, n = () => (JSON.parse(localStorage.getItem('circuit.records') || 'null')?.laps || []).length, a = n(); g.race.sims[0].reset(g.T.startS - 60, 0, 40); for (let i = 0; i < 15 * 600 && g.race.player.lapTimes.length < 1; i++) g.advance(1 / 15); return { a, b: n(), laps: g.race.player.lapTimes.length }; });
      check('決着のあと後ろで走る車の 1 周は、記録に入らない', rec.laps >= 1 && rec.a === rec.b, rec);
      await go(() => act('again')); check('もう一度', await page.evaluate(() => window.__circuit.G.B.phase === 'cruise'));
      await page.evaluate(() => { const g = window.__circuit; for (let i = 0; i < 10; i++) g.advance(1 / 15); }); await page.keyboard.press('Escape'); await page.evaluate(() => window.__circuit.advance(1 / 30)); check('一時停止', await page.evaluate(() => window.__circuit.ui.screen) === 'pause');
      await act('quit'); await act('quit');   // 押しまちがい防止で、2 回押すとやめる
      const q = await page.evaluate(() => ({ s: window.__circuit.ui.screen, b: !!window.__circuit.G.B, f: document.querySelector('.crt .F').getBoundingClientRect().width })); check('やめると一覧へ戻り、パッシングのボタンが残らない', q.s === 'battle' && !q.b && q.f === 0, q);
      // 勝った瞬間（結果が出る前）にやめても、賞金が残る
      await act('rv:shoga'); await go(() => act('fight'));
      const w = await page.evaluate(() => { const g = window.__circuit, P = g.input.poll, m0 = g.bui.career.money; g.race.autopilotPlayer(true); g.world.update = () => {}; g.input.poll = () => ({ steer: 0, throttle: 1, brake: 0, handbrake: 0, passing: g.G.B?.canPass >= 0 }); for (let i = 0; i < 3600 && !['win', 'lose', 'end'].includes(g.G.B.phase); i++) g.advance(1 / 15); g.input.poll = P; return { ph: g.G.B.phase, m0 }; });
      await page.keyboard.press('Escape'); await page.evaluate(() => window.__circuit.advance(1 / 30)); await act('quit'); await act('quit');
      const m1 = await page.evaluate(() => JSON.parse(localStorage.getItem('circuit.career')).money); check(`勝った直後にやめても賞金が残る（${w.m0} → ${m1}）`, w.ph === 'win' && m1 > w.m0 + 100000, { w, m1 });
      const m2 = await page.evaluate(() => { const g = window.__circuit, o = { win: true, rivals: ['takoyaki'], lead: 200, time: 60 }, a = g.bui.career.money; g.bui.fresh(); g.bui.settle(o); const b = g.bui.career.money; g.bui.settle(o); const c = g.bui.career.money; g.bui.fresh(); g.bui.settle(o); const d = g.bui.career.money; g.bui.fresh(); return [b > a, c === b, d > c]; }); check('賞金は 1 つの勝負に 1 回だけ。次の勝負ではまた入る', m2.every(Boolean), m2);
      await page.evaluate(() => window.__circuit.ui.show('garage')); check('ガレージで自分の車が出る', await page.evaluate(() => window.__circuit.G.kind === 'show' && window.__circuit.models[0].def.id === window.__circuit.bui.career.car));
      await page.evaluate(() => { const g = window.__circuit; g.ui.records.addLap({ time: 60, car: 'mr', color: 0, weather: 'dry', timeOfDay: 'day', course: 'osaka' }); g.ui.records.addLap({ time: 100, car: 'mr', color: 0, weather: 'dry', timeOfDay: 'day', course: 'aomisaki' }); });
      await startRace(page, { mode: 'time', course: 'aomisaki', laps: 0, opponents: 0 }); await mute(page); check('蒼岬に戻れる・気力の表示が残らない', await page.evaluate(() => window.__circuit.T.id === 'aomisaki' && !window.__circuit.G.B));
      check('ページのエラーなし', errs.length === 0, errs); await page.goto(BASE); check('メニューのベストは蒼岬の記録だけ', await page.evaluate(() => document.querySelector('a.game[href*="circuit"]').textContent.includes('1:40.000'))); await ctx.close();
    },
  },
  {
    id: 'NW10', tier: 'full', title: 'サーキット：環状バトル：iPhone 15 縦横で画面のボタンが 44px 以上・はみ出さない・走る画面の気力の表示と指のボタンが重ならない・こわれた保存でも開ける', timeout: 240000,
    async run({ browser, check }) {
      for (const [k, v] of PHONES().entries()) {
        const { ctx, page, errs } = await openC(browser, 'NW10 ' + v.label, { v, touch: true, store: { 'circuit.battleNote': '1', 'circuit.career': k ? '{"money":-5,"car":"zz","owned":[1],"beaten":"x"}' : '[1,2' } });
        await page.evaluate(() => window.__circuit.stop());
        for (const [s, d] of [['battle', {}], ['rival', { id: 'aoki' }], ['garage', { tab: 'part' }], ['garage', { tab: 'car' }]]) {
          const r = await page.evaluate(async ([n, q]) => { const g = window.__circuit; g.ui.show(n, q); await new Promise((x) => setTimeout(x, 250)); const sc = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return true; return false; }, bad = [];
            const bs = [...document.querySelectorAll('.cr button')].filter((e) => e.getBoundingClientRect().width && getComputedStyle(e).visibility !== 'hidden'); for (const e of bs) { const b = e.getBoundingClientRect(); if (b.width < 43.5 || b.height < 43.5 || b.left < -1 || b.right > innerWidth + 1 || (!sc(e) && (b.top < -1 || b.bottom > innerHeight + 1))) bad.push([e.textContent.slice(0, 12), Math.round(b.width), Math.round(b.height)]); } return { n: bs.length, bad, sw: document.documentElement.scrollWidth <= innerWidth }; }, [s, d]);
          check(`${v.label} ${s} ${d.tab || ''}：ボタン ${r.n} 個`, r.n > 1 && !r.bad.length && r.sw, r.bad.slice(0, 5));
        }
        await startRace(page, { mode: 'battle', course: 'osaka', rivals: ['aoki', 'akaki'], time: 'night' }); await mute(page);
        const o = await page.evaluate(() => { const g = window.__circuit; g.world.update = () => {}; const P = g.input.poll; for (let i = 0; i < 20; i++) g.advance(1 / 15); g.bui.hud.event({ type: 'say', foe: 0, text: '見えとるんは、もう 1 秒前のオレやで。' }, g.G.B); g.input.setPassingVisible(true, true); const vis = (e) => { const b = e.getBoundingClientRect(); return b.width && getComputedStyle(e).visibility !== 'hidden' ? b : null; }, bs = [...document.querySelectorAll('.crt .b')].map((e) => [e.className, vis(e)]).filter((x) => x[1]);
          const hit = [], ov = (a, b, m = 0) => a.left < b.right + m && b.left < a.right + m && a.top < b.bottom + m && b.top < a.bottom + m; for (let i = 0; i < bs.length; i++) { if (bs[i][1].left < 0 || bs[i][1].right > innerWidth || bs[i][1].bottom > innerHeight) hit.push(['外', bs[i][0]]); for (let j = i + 1; j < bs.length; j++) if (ov(bs[i][1], bs[j][1])) hit.push([bs[i][0], bs[j][0]]); }
          const w = document.createTreeWalker(document.querySelector('.cr'), NodeFilter.SHOW_TEXT), small = []; while (w.nextNode()) { const e = w.currentNode.parentElement; if (!w.currentNode.nodeValue.trim() || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden' || +getComputedStyle(e).opacity === 0) continue; const b = e.getBoundingClientRect(); if (parseFloat(getComputedStyle(e).fontSize) < 11.99) small.push(w.currentNode.nodeValue.trim()); for (const [n, q] of bs) if (ov(b, q) && !e.closest('.crt')) hit.push([w.currentNode.nodeValue.trim().slice(0, 10), n]); } return { n: bs.length, hit, small, txt: document.querySelector('.cr').textContent.includes('長堀の蒼き残像') }; });
        check(`${v.label} 走る画面：指のボタン ${o.n} 個どうし・文字と重ならない・画面の中・通り名が出る`, o.n >= 5 && !o.hit.length && o.txt, o.hit.slice(0, 6)); check(`${v.label} 走る画面：文字がすべて 12px 以上`, !o.small.length, o.small.slice(0, 5)); check('ページのエラーなし', !errs.length, errs); await ctx.close();
      }
    },
  },
  {
    id: 'NW11', tier: 'smoke', title: 'サーキット：大阪の環状線が夜と雨で描ける・描く回数が上限内・道の上に物が出ていない', timeout: 150000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW11');
      await startRace(page, { mode: 'free', course: 'osaka', opponents: 0, laps: 0, time: 'night' }); await mute(page);
      const r = await page.evaluate(() => { const g = window.__circuit, T = g.T, out = []; let calls = 0, tris = 0; g.post.render = g.render;
        for (const [k, s] of [200, 3000, 5400, 8300].entries()) { g.race.sims[0].reset(s, 0, 20); g.advance(1 / 60); g.advance(1 / 60); const gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(4), c = new Set(); g.renderer.setRenderTarget(null); g.advance(1 / 60); for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { gl.readPixels((w * i / 10) | 0, (h * j / 10) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); c.add(b.join()); } out.push(c.size); calls = Math.max(calls, g.G.info.calls); tris = Math.max(tris, g.G.info.tris); }
        // 道の中（中心から 8.2m・路面から 0.4〜4.8m）に、動かない物の頂点が無い
        const q = {}; let bad = 0, n = 0, eg = null; g.scene.getObjectByName('world').traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position || o.geometry.isInstancedBufferGeometry || o.name === 'sky') return; const p = o.geometry.attributes.position; if (p.count > 400000) return; o.updateWorldMatrix(true, false); const m = o.matrixWorld.elements; for (let i = 0; i < p.count; i += 3) { const a = p.getX(i), y = p.getY(i), z = p.getZ(i), X = m[0] * a + m[4] * y + m[8] * z + m[12], Y = m[1] * a + m[5] * y + m[9] * z + m[13], Z = m[2] * a + m[6] * y + m[10] * z + m[14], k = T.nearest(X, Z, 30); if (k < 0) continue; T.project(X, Z, k, q); n++; if (Math.abs(q.lateral) < 8.2 && Y > q.roadY + 0.4 && Y < q.roadY + 4.8) { bad++; eg = eg || [o.name, o.material?.name, Math.round(q.s), +q.lateral.toFixed(1), +(Y - q.roadY).toFixed(1)]; } } });
        return { out, calls, tris, bad, n, eg }; });
      check(`4 か所で街が描けている（ちがう色 ${r.out.join('・')}）`, r.out.every((x) => x > 12), r.out); check(`描く回数 ${r.calls}（180 以下）・三角形 ${r.tris}（45 万以下）`, r.calls > 20 && r.calls <= 180 && r.tris <= 450000, r); check(`道の中に物の頂点が無い（調べた点 ${r.n}）`, r.n > 1000 && r.bad === 0, r); check('ページのエラーなし', errs.length === 0, errs); await ctx.close();
    },
  },
  {
<<<<<<< HEAD
    id: 'NW13', tier: 'full', title: 'サーキット：東京・都心環状線の画面：新しい道の印が 1 回で消える・［大阪］［東京］の切り替えを覚える・東京の相手は東京のコースへ・準備と記録に東京が出る・4 つの大きさではみ出さない', timeout: 240000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW13', { v: PHONES()[1], touch: true, store: { 'circuit.battleNote': '1' } });
      const ev = (f, a) => page.evaluate(f, a), ids = await ev(async () => { window.__circuit.stop(); return (await import('./rivals.js')).RIVALS.filter((r) => r.city === 'tokyo').map((r) => r.id); });
      check(`東京の相手がいる（${ids.length} 人）`, ids.length >= 8, ids); if (!ids.length) { await ctx.close(); return; }
      const mark = () => ev(() => { window.__circuit.ui.show('home'); return /東京/.test(document.querySelector('.bent .nw')?.textContent || ''); });
      check('ホームに新しい道の印', await mark());
      const a = await ev(() => { const g = window.__circuit, q = (s) => document.querySelector(s); q('.cr [data-act=battle]').click(); const t0 = q('.cts .on').textContent, m = !!q('.cts .nw'), n0 = document.querySelectorAll('.cr .rv').length; q('[data-act="city:tokyo"]').click(); return { t0, m, n0, on: q('.cts .on').textContent, n: document.querySelectorAll('.cr .rv').length, open: document.querySelectorAll('.cr .rv:not(.lk)').length, foc: document.activeElement.dataset.act, km: q('.cr .scale').textContent, sel: q('.cts [aria-selected=true]').dataset.act, osm: !!q('.bv .osm') }; });
      check('はじめは大阪の 12 組。東京に替えると東京の組だけが出て、段 1 から選べる', /大阪/.test(a.t0) && a.m && a.n0 === 12 && /東京/.test(a.on) && a.n >= 8 && a.open >= 1 && a.open < a.n && a.foc === 'city:tokyo' && a.sel === 'city:tokyo' && /13\.8 km.*14 分/.test(a.km) && a.osm, a);
      check('印は 1 回見たら消える', !(await mark()));
      await page.keyboard.press('Escape'); const k = await ev(() => { const g = window.__circuit, on = () => document.querySelector('.cts .on').dataset.act, key = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c, bubbles: true })); g.ui.show('battle'); const o = [on()]; key('KeyQ'); o.push(on()); key('KeyE'); o.push(on()); return o; });
      check('Q・E（LB・RB）でも街を替えられる', k.join() === 'city:tokyo,city:osaka,city:tokyo', k);
      // 大きさごとの確かめ
      for (const v of [...PHONES(), custom(320, 568, [0, 0, 0, 0], 'SE 縦'), custom(568, 320, [0, 0, 0, 0], 'SE 横')]) {
        await page.setViewportSize({ width: v.w, height: v.h }); const bad = await ev(async (id) => {
          const g = window.__circuit, out = [], q = (s) => document.querySelector(s), sc = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY + getComputedStyle(p).overflowX)) return true; return false; };
          for (const [n, d, f] of [['home'], ['battle'], ['rival', { id }], ['setup', {}, () => q('[data-row=course] button:last-child').click()], ['setup', {}, () => q('[data-row=course] button').click()], ['records', {}, () => q('[data-rec=tokyo]').click()]]) {
            g.ui.show(n, d || {}); f?.(); await new Promise((x) => setTimeout(x, 100)); for (const m of document.getAnimations()) try { m.finish(); } catch { /* 終わりの無い動き */ } if (document.documentElement.scrollWidth > innerWidth) out.push([n, '横に動く']);
            for (const e of document.querySelectorAll('.cr .scr button,.cr .scr a')) { const b = e.getBoundingClientRect(); if (!b.width || getComputedStyle(e).visibility === 'hidden') continue; if (b.width < 43.5 || b.height < 43.5 || b.left < -1 || b.right > innerWidth + 1 || (!sc(e) && (b.top < -1 || b.bottom > innerHeight + 1))) out.push([n, e.textContent.slice(0, 10), Math.round(b.width), Math.round(b.height), Math.round(b.right)]); }
            const w = document.createTreeWalker(q('.cr .scr'), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (w.currentNode.nodeValue.trim() && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 11.99) out.push([n, w.currentNode.nodeValue.trim().slice(0, 8), '小さい文字']); } }
          return out; }, ids[0]);
        check(`${v.label}：ホーム・一覧・紹介・準備・記録のボタンが 44px 以上・はみ出さない・文字 12px 以上`, !bad.length, bad.slice(0, 6)); }
      // 蒼岬の選びは、大阪 → 東京と回っても戻る
      const s = await ev(() => { const g = window.__circuit, q = (x) => document.querySelector(x), c = (i) => q(`[data-row=course] button:nth-child(${i})`).click(), n = () => document.querySelectorAll('[data-row=opponents] button').length; g.ui.choice.mode = 'race'; g.ui.show('setup'); c(1); q('[data-row=opponents] button:last-child').click(); const o = [g.ui.choice.opponents]; c(2); o.push(n()); c(3); o.push(n(), g.ui.choice.course, q('.cr .course').textContent, !!q('.cr .course .osm')); c(1); o.push(g.ui.choice.opponents, n()); return o; });
      check('準備：東京は相手 1〜2 台・長さと権利の文。蒼岬に戻すと相手 7 台のまま', s[0] === 7 && s[1] === 2 && s[2] === 2 && s[3] === 'tokyo' && /都心環状線.*13\.80 km.*14 分/.test(s[4]) && s[5] && s[6] === 7 && s[7] === 8, s);
      // 開き直しても東京のまま → 紹介 → 東京で勝負
      await page.setViewportSize({ width: 852, height: 393 }); await page.reload(); await page.waitForFunction(() => window.__circuit?.ui.screen === 'title', null, { timeout: 70000, polling: 200 }); await mute(page);
      const f = await ev(async (id) => { const g = window.__circuit; g.stop(); g.ui.show('battle'); const on = document.querySelector('.cts .on').dataset.act; document.querySelector(`[data-act="rv:${id}"]`).click(); document.querySelector('[data-act=fight]').click(); for (let i = 0; i < 900 && (g.G.kind !== 'race' || g.G.building); i++) await new Promise((r) => setTimeout(r, 50)); return { on, id: g.T.id, foe: g.G.B?.foes?.[0]?.rival?.id }; }, ids[0]);
      check('切り替えを覚えている・東京の相手とは東京で勝負', f.on === 'city:tokyo' && f.id === 'tokyo' && f.foe === ids[0], f); await mute(page);
      const h = await ev(() => { const g = window.__circuit; g.world.update = () => {}; for (let i = 0; i < 6; i++) g.advance(1 / 15); const m = document.querySelector('.hud .map').getBoundingClientRect(), hit = [...document.querySelectorAll('.crt .b,.hud .gg,.hud .bms,.hud .bfs')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.left < m.right && m.left < b.right && b.top < m.bottom && m.top < b.bottom; }).map((e) => e.className); return { hit, w: m.width, pl: document.querySelector('.hud .bp').textContent, names: g.T.places.map((p) => p[0]) }; });
      check('走る画面：地図がボタン・速度計・気力の表示と重ならず、東京の地名が出る', !h.hit.length && h.w > 30 && h.names.includes(h.pl), h);
      check('ページのエラーなし', errs.length === 0, errs); await ctx.close();
=======
    id: 'NW12', tier: 'smoke', title: 'サーキット：東京の都心環状線（掘割・トンネル・高架）が描ける・描く回数が上限内・走る道と対向車線の上に物が出ていない', timeout: 150000,
    async run({ browser, check }) {
      const { ctx, page, errs } = await openC(browser, 'NW12');
      await startRace(page, { mode: 'free', course: 'tokyo', opponents: 0, laps: 0, time: 'night' }); await mute(page);
      const r = await page.evaluate(async () => { const g = window.__circuit, T = g.T, { oppo } = await import('./tokyo-data.js'), out = [], tun = []; let calls = 0, tris = 0; g.post.render = g.render; const W = g.scene.getObjectByName('world'), gr = W.getObjectByName('cground');
        for (const s of [300, 3450, 5000, 6200, 9300, 12600]) { g.race.sims[0].reset(s, 0, 20); g.advance(1 / 60); g.advance(1 / 60); const gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, b = new Uint8Array(4), c = new Set(); g.renderer.setRenderTarget(null); g.advance(1 / 60); let lum = 0; for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { gl.readPixels((w * i / 10) | 0, (h * j / 10) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); c.add(b.join()); lum += b[0] + b[1] + b[2]; } out.push(c.size); tun.push([T.inTunnel(Math.floor(s / T.ds)), gr.visible, Math.round(lum / 243)]); calls = Math.max(calls, g.G.info.calls); tris = Math.max(tris, g.G.info.tris); }
        // 走る道（中心から 5.4m）と対向車線（中心から 4.2m。トンネルの中は別の筒なので見ない）の、路面から 0.4〜4.5m に、動かない物の頂点が無い
        const q = {}, at = (i) => oppo[Math.floor(i / T.n * oppo.length)] / 10; let bad = 0, n = 0, eg = null; W.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position || o.geometry.isInstancedBufferGeometry || o.name === 'sky') return; const p = o.geometry.attributes.position; o.updateWorldMatrix(true, false); const m = o.matrixWorld.elements; for (let i = 0; i < p.count; i += 2) { const a = p.getX(i), y = p.getY(i), z = p.getZ(i), X = m[0] * a + m[4] * y + m[8] * z + m[12], Y = m[1] * a + m[5] * y + m[9] * z + m[13], Z = m[2] * a + m[6] * y + m[10] * z + m[14], k = T.nearest(X, Z, 30); if (k < 0) continue; T.project(X, Z, k, q); n++; const op = at(q.i), hit = Math.abs(q.lateral) < 5.4 || (!T.inTunnel(q.i) && Math.abs(q.lateral - op) < 4.2); if (hit && Y > q.y + 0.4 && Y < q.y + 4.5) { bad++; eg = eg || [o.name, o.material?.name, Math.round(q.s), +q.lateral.toFixed(1), +(Y - q.y).toFixed(1)]; } } });
        return { out, tun, calls, tris, bad, n, eg }; });
      check(`6 か所で街が描けている（ちがう色 ${r.out.join('・')}）`, r.out.every((x) => x > 12), r.out); check(`トンネルの中では外の地面を描かず、暗すぎない（${r.tun.map((x) => x.join('/')).join(' ')}）`, r.tun.filter((x) => x[0]).length === 2 && r.tun.every((x) => x[0] !== x[1] && (!x[0] || x[2] > 25)), r.tun);
      check(`描く回数 ${r.calls}（180 以下）・三角形 ${r.tris}（45 万以下）`, r.calls > 20 && r.calls <= 180 && r.tris <= 450000, r); check(`道の中に物の頂点が無い（調べた点 ${r.n}）`, r.n > 1000 && r.bad === 0, r); check('ページのエラーなし', errs.length === 0, errs); await ctx.close();
>>>>>>> c1-city
    },
  },
];
