// AW: あまいものあつめの画面（games/amai/）。契約は docs/ari-contract.md（§3 画面・§3.4 DOM・§3.6 進行とテスト用 API・§4 保存・§5 効果音と色・§7.3 テスト・§9.2 教訓）。
//   画面の DOM は契約 §3.4 だけに頼る：a#back・#helpBtn・#soundBtn・#playView[data-phase]・#level・#left・#pic・#slots .slot[data-slot/color/count/wait]・
//     #grid .col[data-col/rest]・.box.front / .box.back [data-id/color/mark/count/lid/ice]・#hint・#undoBtn・#restartBtn・#fastBtn[aria-pressed]・#bookBtn・#selectBtn・
//     #overlay・#card・.overlay [data-cmd=next/menu/book/close/restartYes/undo/restart]
//   テスト用の公開 API（契約 §3.6）：window.AmaiGame = { getState, press, tick, settle, solution, skip, setLevel, setState, logic }
//   計算ロジックは AL（amai-logic.mjs）で確かめる。ここでは Node で読んだ logic.js（同じ root）と、画面の中の AmaiLogic を「期待値の計算機」として使う。
//   無いときに合格にしない（空振りの合格を作らない。契約 §7.1・§9.2 の 8）：AmaiGame が無ければ例外で不合格にする。探す対象（ふた・こおり・詰み）が見つからないときも不合格にする。
//   smoke：AW1〜AW4。full：AW5〜AW20（AW15 は CDP のタッチ操作なので Chromium だけ）。
//   ヒントけん（2026-12-07。計画書 docs/plans/amai-hint-ticket.md）：AW49（smoke。ボタン・光る→押す→次が光る・画面）・AW50（日付）・AW51（使ったときの扱い）・AW52（重さ。Chromium だけ）・AW53（X-20）。
//   手詰まりを深く数える（2026-12-07。約束 §1.14 N15）：AW54（full。まず わからない → 深く数えて予備軍のカード・Worker なし・古い深い答え・見張り・ヒントが先）。
//   ゲーム本体ができる前は、ほとんどの項目が不合格になる（正しい）。本体ができたら流して、契約とずれた所を本体かここで直す。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { BASE, view, custom, newPage, seed, wait, frozen, layoutProbe, swInfo, sleep, touch, SFX_SPY, plays, IS_CHROMIUM, x20Run, x20Text, zonedTime, TIMEZONES } from '../lib.mjs';

const AM = BASE + 'games/amai/';
const SMOKE_V = () => view('SE', 'p', 'app');
const STD_V = () => view('i13', 'p', 'app');
const CDP = 'CDP のタッチ操作（連続タップ）';
const MAX16 = '9007199254740991';
const J = (x) => JSON.stringify(x);

// Node で logic.js を読む（期待値の計算機・絵の一覧）。無ければ例外
function loadLogic(root) {
  const f = path.join(root, 'games/amai/logic.js');
  if (!fs.existsSync(f)) throw new Error('games/amai/logic.js が無い');
  return createRequire(f)(f);
}

// ---------- 開く ----------
async function openG(browser, label, { v = STD_V(), opts = {}, extra = {}, help = true } = {}) {
  const { ctx, page } = await newPage(browser, v, label, { clock: true, ...opts });
  await gotoG(page, extra, { help });
  return { ctx, page };
}
// 初回だけ出る遊び方は、見たことにして始める（help: false なら出る状態で始める）
async function gotoG(page, extra = {}, { help = true } = {}) {
  await seed(page, { ...(help ? { 'amai.help': '1' } : {}), ...extra });
  await page.goto(AM); await wait(page, 300);
  const has = await page.evaluate(() => !!window.AmaiGame && typeof window.AmaiGame.getState === 'function');
  if (!has) throw new Error('window.AmaiGame.getState が無い（games/amai/main.js が読まれていないか、テスト用 API が未実装）');
}

// ---------- 読む ----------
const gs = (p) => p.evaluate(() => window.AmaiGame.getState());
const lg = (p) => p.evaluate(() => window.AmaiGame.logic());
const stored = (p, k) => p.evaluate((k) => { try { return localStorage.getItem(k); } catch { return 'ERR'; } }, k);
const phaseAttr = (p) => p.evaluate(() => document.querySelector('#playView')?.dataset.phase);
const hintText = (p) => p.evaluate(() => document.querySelector('#hint')?.textContent.trim() ?? null);
const domNums = (p) => p.evaluate(() => {
  const n = (id) => { const e = document.querySelector('#' + id); if (!e) return null; const t = e.textContent.replace(/[^\d]/g, ''); return t === '' ? null : Number(t); };
  return { level: n('level'), left: n('left') };
});
// 画面のわく・箱
const domBoard = (p) => p.evaluate(() => {
  const box = (e) => ({ id: e.dataset.id, color: e.dataset.color, mark: e.dataset.mark, count: e.dataset.count, lid: e.dataset.lid, ice: e.dataset.ice, label: e.getAttribute('aria-label') || '', text: e.textContent.replace(/\s+/g, '') });
  return {
    slots: [...document.querySelectorAll('#slots .slot')].map((e) => ({ i: Number(e.dataset.slot), color: e.dataset.color, count: e.dataset.count, wait: e.dataset.wait, sr: e.querySelector('.sr')?.textContent.trim() ?? '' })),
    // 描画は箱の要素を使い回し、箱の無い所は hidden にする（§3.8 の性能）。見えている箱だけを数える
    cols: [...document.querySelectorAll('#grid .col')].map((c) => ({ col: Number(c.dataset.col), rest: c.dataset.rest, front: [...c.querySelectorAll('.box.front')].filter((e) => !e.closest('[hidden]')).map(box), back: [...c.querySelectorAll('.box.back')].filter((e) => !e.closest('[hidden]')).map(box) })),
  };
});
// わくの数（契約：3。段 0 で 5→3。logic.js の SLOTS と同じでなければ AW1 などが不合格にする）
const SLOTS_N = 3;
// getState()（slots・cols は logic の state の写し）と画面の食い違いを文にして返す（空なら一致）
function boardDiff(st, dom) {
  const bad = [];
  if (dom.slots.length !== SLOTS_N) bad.push(`.slot が ${dom.slots.length} 個（わくは ${SLOTS_N} 個）`);
  for (let i = 0; i < SLOTS_N; i++) {
    const a = st.slots[i], d = dom.slots[i];
    if (!d) continue;
    const wantC = a ? String(a.color) : '', wantN = a ? String(a.count) : '';
    if (d.color !== wantC || d.count !== wantN) bad.push(`わく ${i}: 画面 ${d.color}/${d.count}、state ${wantC}/${wantN}`);
  }
  if (dom.cols.length !== 4) bad.push(`.col が ${dom.cols.length} 個`);
  for (let c = 0; c < 4; c++) {
    const a = st.cols[c] || [], d = dom.cols[c];
    if (!d) continue;
    if (d.rest !== String(Math.max(0, a.length - 3))) bad.push(`列 ${c}: data-rest ${d.rest}（箱 ${a.length} 個なら ${Math.max(0, a.length - 3)}）`);
    if (d.front.length !== (a.length > 0 ? 1 : 0)) bad.push(`列 ${c}: 手前の箱 ${d.front.length} 個`);
    if (d.back.length !== Math.max(0, Math.min(2, a.length - 1))) bad.push(`列 ${c}: 奥の箱 ${d.back.length} 個`);
    [...d.front, ...d.back].forEach((x, k) => {
      const b = a[k];
      if (!b) return;
      const want = b.lid ? { id: String(b.id), color: '', mark: '', count: '', lid: '1', ice: '0' }
        : { id: String(b.id), color: String(b.color), mark: x.mark, count: String(b.count), lid: '0', ice: String(Math.max(0, (b.ice || 0) - st.presses)) };
      for (const key of Object.keys(want)) if (x[key] !== want[key]) bad.push(`列 ${c}-${k}: ${key} 画面 "${x[key]}"、期待 "${want[key]}"`);
      if (!b.lid && !x.mark) bad.push(`列 ${c}-${k}: data-mark が空`);
    });
  }
  return bad;
}
const overlayInfo = (p) => p.evaluate(() => {
  const ov = document.querySelector('#overlay');
  const shown = !!ov && !ov.hidden && getComputedStyle(ov).display !== 'none';
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]') && getComputedStyle(e).display !== 'none'; };
  const cmds = shown ? [...ov.querySelectorAll('[data-cmd]')].filter(vis).map((b) => b.dataset.cmd) : [];
  return { shown, cmds, text: shown ? (ov.querySelector('#card')?.textContent || '').replace(/\s+/g, ' ').trim() : '', active: document.activeElement?.dataset?.cmd ?? null };
});
const reachable = (p, sel) => p.evaluate((s) => {
  const e = document.querySelector(s); if (!e) return false;
  const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
  const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!t && (t === e || e.contains(t));
}, sel);
const clickCmd = (p, cmd) => p.evaluate((c) => { const b = document.querySelector(`#overlay:not([hidden]) [data-cmd="${c}"]`); if (!b) return false; b.click(); return true; }, cmd);
const isDisabled = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && (e.disabled === true || e.getAttribute('aria-disabled') === 'true'); }, sel);
// 隠れる・戻る（visibilitychange を再現する）
const setHidden = (p, hidden) => p.evaluate((h) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

// だいじょうぶな ところまで もどす（AW39・AW40）：Node の logic で「落ち着いてから押す」遊び方をまね、
// want＝'stuck'（うごかせない）か 'dead'（予備軍：うごかせないでなく、rescueSearch が上限 150 で dead）になる押す列を探す（4 回に 1 回 でたらめ）
function findPath(L, lv, want, { chal = false, seed = 3, tries = 40, pick = null } = {}) {
  const settle = (s) => { for (let i = 0; i < 20000; i++) { const r = L.step(s); if (!r.moved) return s; s = r.state; } return s; };
  const pk = pick || L.pickPicture(lv, null);
  const s0 = (chal ? L.createLevel(lv, pk, { challenge: true }) : L.createLevel(lv, pk)).state;
  let sd = seed;
  const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
  for (let g = 0; g < tries; g++) {
    let s = settle(s0);
    const seq = [];
    for (let mv = 0; mv < 300; mv++) {
      const o = [0, 1, 2, 3].filter((c) => L.canPress(s, c) === null);
      if (!o.length) break;
      let c;
      if (rnd() < 0.3) c = o[Math.floor(rnd() * o.length)];
      else { const r = L.rescueSearch(s, { limit: 30 }); c = r.result === 'solved' && r.path.length ? r.path[0] : o[0]; }
      seq.push(c);
      s = settle(L.press(s, c).state);
      if (s.won) break;
      if (L.isStuck(s)) { if (want === 'stuck') return seq; break; }
      if (want === 'dead' && L.rescueSearch(s, { limit: 150 }).result === 'dead') return seq;
    }
  }
  return null;
}
// 押す列を「落ち着くまで進める → 押す」で入れる（最後の手のあとも落ち着かせる）
async function pressSeq(p, seq) {
  for (const c of seq) { await settleG(p); const k = await pressCol(p, c); if (k !== 'press') throw new Error(`列 ${c} が押せない（${k}）`); await skipG(p); }
  await settleG(p); await skipG(p);
}
// 戻し先を探し終えるまで待つ（時計を進める）
async function waitRescue(p, max = 200) {
  for (let i = 0; i < max; i++) { const g = await gs(p); if (!g.rescuing) return g; await wait(p, 50); }
  return gs(p);
}
// カードのボタンの大きさと、画面に収まるか
const cardBtns = (p) => p.evaluate(() => [...document.querySelectorAll('#overlay:not([hidden]) #card .btns button')].map((b) => { const r = b.getBoundingClientRect(); return { cmd: b.dataset.cmd, text: b.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), in: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5, primary: b.classList.contains('primary') }; }));
// とける みち（AW45・AW46。2026-11-26）
// 数え終わるまで待つ（時計を進める）
async function waitCount(p, max = 400) {
  for (let i = 0; i < max; i++) { const g = await gs(p); if (!g.paths || g.paths.state !== 'counting') return g; await wait(p, 50); }
  return gs(p);
}
// #paths の置き場所：巣をはさんで左に .pl・右に .pv、絵の箱の下の行（絵の canvas の下）、はみ出さない、字 12px 以上
const pathsBox = (p) => p.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const P = q('#paths'), A = q('#pathsLab'), B = q('#pathsVal'), N = q('#nest'), box = q('#picBox'), pic = q('#pic');
  if (!P || !A || !B || !N || !box || !pic) return { ok: false, why: '部品が無い' };
  const r = (e) => e.getBoundingClientRect();
  const rp = r(P), ra = r(A), rb = r(B), rn = r(N), rx = r(box), rc = r(pic);
  const font = Math.min(parseFloat(getComputedStyle(A).fontSize), parseFloat(getComputedStyle(B).fontSize));
  const fitA = A.scrollWidth <= A.clientWidth + 1, fitB = B.scrollWidth <= B.clientWidth + 1;
  const inBox = rp.left >= rx.left - 0.5 && rp.right <= rx.right + 0.5 && rp.top >= rx.top - 0.5 && rp.bottom <= rx.bottom + 0.5;
  const sides = ra.right <= rn.left + 0.5 && rb.left >= rn.right - 0.5;
  const below = rc.bottom <= rp.top + 0.5;
  const inView = rp.left >= 0 && rp.right <= innerWidth + 0.5 && rp.bottom <= innerHeight + 0.5;
  return { ok: fitA && fitB && inBox && sides && below && inView && font >= 12, font, fitA, fitB, inBox, sides, below, inView, a: A.textContent, b: B.textContent, w: [A.scrollWidth, A.clientWidth, B.scrollWidth, B.clientWidth] };
});
// 手で組む局面（setState に渡す形。色は数：0＝あか R・5＝あお B）
function mkState(L, map, { cols = [[], [], [], []], slots = [] } = {}) {
  const LETS = { R: 0, B: 5 };
  let id = 500;
  const cells = [];
  for (const row of map) for (const ch of row) cells.push(ch === '.' ? -1 : LETS[ch]);
  const left = cells.filter((v) => v >= 0).length;
  return { level: 7, W: map[0].length, H: map.length, picture: 'test', mirror: false, repeat: false, cells, total: left, left,
    cols: cols.map((c) => c.map((b) => ({ id: id++, color: b.c, count: b.n, lid: false, ice: 0 }))),
    slots: Array.from({ length: L.SLOTS }, (_, i) => (slots[i] ? { id: id++, color: slots[i].c, count: slots[i].n } : null)), t: 0, presses: 0, won: left === 0 };
}
// Node で、解の 1 手目を押してから 決まった手（押せる列の (i×7) 番目）で詰ませ、押すたびに数え（画面と同じ覚え・道しるべ）、
// 覚えあり（画面と同じ）・覚えなし（2026-11-26 まで）の戻し先を返す
function rewindPlan(L, lv, { chal = false, pick = null } = {}) {
  const settle = (s) => { for (let i = 0; i < 20000; i++) { const r = L.step(s); if (!r.moved) return s; s = r.state; } return s; };
  const pk = pick || L.pickPicture(lv, null);
  const c = chal ? L.createLevel(lv, pk, { challenge: true }) : L.createLevel(lv, pk);
  const memo = L.makeCountMemo();
  const sol = c.info.solution;
  let s = c.state;
  L.countSearch(s, { memo, path: sol });
  const hist = [], seq = [];
  s = settle(s); hist.push(s); seq.push(sol[0]); s = L.press(s, sol[0]).state;
  L.countSearch(s, { memo, path: sol.slice(1) });
  s = settle(s);
  for (let i = 0; i < 200 && !s.won && !L.isStuck(s); i++) {
    const cols = [0, 1, 2, 3].filter((k) => L.canPress(s, k) === null);
    if (!cols.length) break;
    const col = cols[(i * 7) % cols.length];
    hist.push(s); seq.push(col); s = L.press(s, col).state;
    L.countSearch(s, { memo });
    s = settle(s);
  }
  const stuck = !s.won && L.isStuck(s);
  const a = L.makeRewind(hist, { base0Sure: true, memo }).run();
  const b = L.makeRewind(hist, { base0Sure: true }).run();
  return { seq, stuck, memoK: a.k, oldK: b.k };
}
// 押す列を入れる（押すたびに数え終わるまで待つ。予備軍のカードが出たら［このまま つづける］）→ うごかせないのカードで［だいじょうぶな ところまで もどす］
async function playAndRewind(p, seq) {
  for (const c of seq) {
    await settleG(p); await skipG(p);
    let g = await gs(p);
    if (g.overlay === 'rescue') { await wait(p, 450); await clickCmd(p, 'close'); }
    const k = await pressCol(p, c);
    if (k !== 'press') throw new Error(`列 ${c} が押せない（${k}）`);
    await skipG(p);
    await waitCount(p);
  }
  await settleG(p); await skipG(p); await wait(p, 600);
  const card = (await gs(p)).overlay;
  if (card === 'stuck' || card === 'rescue') { await wait(p, 450); await clickCmd(p, 'rewindYes'); }
  await waitRescue(p);
  await skipG(p); await wait(p, 100);
  const g = await waitCount(p);
  return { card, g };
}
// 今の表示が、その局面を Node と同じ logic で数え直した数と同じか（数え直しが ちょうど・100 いじょう のときだけ比べる）
async function sameAsFresh(p) {
  const g = await waitCount(p);
  const fresh = await p.evaluate(() => { const L = window.AmaiLogic; const r = L.countSearch(L.validateState(window.AmaiGame.logic())); return { result: r.result, n: r.n }; });
  const want = fresh.result === 'exact' ? (fresh.n === 0 ? 'zero' : 'exact') : fresh.result === 'many' ? 'many' : null;
  return { ok: want === null || (g.paths.state === want && g.paths.n === fresh.n), shown: g.paths, fresh, presses: g.presses };
}


// ---------- 遊ぶ ----------
const solutionOf = (p) => p.evaluate(() => window.AmaiGame.solution());
const pressCol = (p, c) => p.evaluate((c) => window.AmaiGame.press(c), c);
const settleG = (p) => p.evaluate(() => window.AmaiGame.settle());
const skipG = (p) => p.evaluate(() => window.AmaiGame.skip());
const setLevel = async (p, n) => { await p.evaluate((n) => window.AmaiGame.setLevel(n), n); await wait(p, 150); };
// 2026-11-10 に並べ替える前のその面の絵（OLD_PIC）で面を始める：途中の保存（押した手 0）を書いて開き直す。
// 並べ替えた面の古い保存は前と同じ盤になる（約束 §2.1・§2.7）ので、局面の形に頼る確かめ（AW25・AW27・AW40）を前と同じ盤で続ける
// 40 面は 2026-11-11 に 37 面からを散らす並びに変えたときに足した（AW40 の①②。v77 までの 40 面の絵）
const OLD_PIC = { 9: 'inuyukiyamanemuru', 14: 'kumayukiyamaoyatsu', 39: 'usagiyukiyamaoyatsu', 40: 'inumoribooru', 80: 'inumorioekaki' };
const setOldLevel = async (p, n) => {
  // ゲームの画面は離れるとき（pagehide）に保存を書くので、保存の文字をここで作り、中立のページで書いてから開く（seed）
  const sv = await p.evaluate(([n, id]) => window.AmaiLogic.makeSave(n, { id, mirror: false, repeat: false }, [], 0), [n, OLD_PIC[n]]);
  await seed(p, { 'amai.save': sv }, { clear: false });
  await p.goto(AM); await wait(p, 300);
};
// 解の順に「落ち着くまで進める → 押す」。n 個目まで（既定は全部）。押せなければ例外
async function playSolution(p, n = Infinity) {
  const sol = await solutionOf(p);
  if (!Array.isArray(sol) || !sol.length) throw new Error('solution() が配列でない（今の面が解けない／API が未実装／途中の面）');
  for (const c of sol.slice(0, n)) {
    await settleG(p);
    const k = await pressCol(p, c);
    if (k !== 'press') throw new Error(`solution() の列 ${c} が押せない（${k}）`);
    await skipG(p);
  }
  return sol;
}
// クリアのカードが出るまで進める
async function toClear(p, maxSteps = 80) {
  for (let i = 0; i < maxSteps; i++) {
    const s = await gs(p);
    if (s.overlay === 'clear') return s;
    await settleG(p); await skipG(p); await wait(p, 100);
  }
  return gs(p);
}
// クリアの演出中（won で、カードはまだ）まで進める。つかまえられなければ null
async function toCelebrating(p) {
  await playSolution(p);
  for (let i = 0; i < 400; i++) {
    const s = await gs(p);
    if (s.won && s.overlay === null) return s;
    if (s.overlay === 'clear') return null;
    await wait(p, 50);
  }
  return null;
}
async function solveToClear(p) {
  const sol = await playSolution(p);
  return { sol, s: await toClear(p) };
}
// ---------- ヒントけん（AW49〜AW53。2026-12-07）の道具 ----------
// 手前の箱で光っている列（.box.front[data-guide="1"] のある .col の番号）
const litNow = (p) => p.evaluate(() => [...document.querySelectorAll('.box.front[data-guide="1"]')].filter((e) => !e.closest('[hidden]')).map((e) => Number(e.closest('.col')?.dataset.col)));
// 光るか、見つからない・案内おわりの言葉が出るまで待つ（時計を進める。Worker の計算は実時間なので 1 回ごとに少し待つ）
async function waitLit(p, max = 500) {
  let cols = [];
  for (let i = 0; i < max; i++) {
    cols = await litNow(p);
    if (cols.length) break;
    const h = (await hintText(p)) || '';
    if (/みつからなかった|ここまで/.test(h)) break;
    // 計算中（guide.thinking）は時計を早送りしない（実時間で待つ。page.clock は止めていないので実時間どおりに進む）。
    // 早送りすると Worker の計算（実時間）より先に 5 秒の打ち切りが来て、遅いブラウザ（WebKit）で 10 手に届かず「ここまで ひかったよ」になる（2026-12-13 WebKit の AW49 ③）
    const th = await p.evaluate(() => !!window.AmaiGame.getState().guide?.thinking);
    if (th) await sleep(50); else await wait(p, 50);
  }
  return { cols, hint: await hintText(p) };
}
// ［ヒント］→（出て 400ms 待つ）→［つかう］→ 光るまで
async function useHint(p) {
  await p.evaluate(() => document.querySelector('#ticketBtn').click());
  await wait(p, 500);
  await clickCmd(p, 'ticketYes');
  return waitLit(p);
}
// 今の局面から、とける手を 1 つずつ押してクリアまで進める（カードが出ていれば閉じる）。クリアのカードの state を返す
async function finishPlay(p, max = 400) {
  for (let i = 0; i < max; i++) {
    const s = await gs(p);
    if (s.overlay === 'clear') return s;
    if (s.overlay) { await wait(p, 450); await clickCmd(p, 'close'); }
    await settleG(p); await skipG(p);
    const c = await p.evaluate(() => {
      const L = window.AmaiLogic, G = window.AmaiGame, st = L.validateState(G.logic());
      if (!st || st.won) return -2;
      const r = L.rescueSearch(st, { limit: 200 });
      return r.result === 'solved' && r.path.length ? r.path[0] : -1;
    });
    if (c >= 0) { await pressCol(p, c); await skipG(p); } else await wait(p, 100);
  }
  return toClear(p);
}

// 落ち着くまで、実際の時間（またはページの時計）で待つ
async function playOut(p, maxMs = 60000) {
  for (let t = 0; t < maxMs; t += 250) { const s = await gs(p); if (s.stable && !s.busy) return s; await wait(p, 250); }
  return gs(p);
}
// 「うごかせない」の局面（絵はそのままで、内側のマスだけ色 1 にして、わく全部（SLOTS 個）を色 1 の箱で埋める。色 1 は内側にしか無く、ふちに出ない）
const makeStuckState = (p, opt) => p.evaluate((opt) => {
  const G = window.AmaiGame, s = G.logic();
  const { W, H } = s, cells = s.cells.slice();
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? -2 : s.cells[y * W + x]);
  const inner = [], all = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (s.cells[y * W + x] < 0) continue;
    all.push(y * W + x);
    if (at(x - 1, y) >= 0 && at(x + 1, y) >= 0 && at(x, y - 1) >= 0 && at(x, y + 1) >= 0) inner.push(y * W + x);
  }
  const N = s.slots.length;   // わくの数
  if (inner.length < N) return { ok: false, why: `内側のマスが ${inner.length} 個しかない` };
  // 手直し（2026-10-30）：絵を 2×2 に割ると内側のマスが 500 個を超え、箱の持ち玉の上限 99 を越える。
  // 色 1 にするのは内側のうち わく N 個 × 50 個まで（残りの内側は色 0 のまま。まわりが全部角砂糖なので ふちには出ない）
  const k1 = Math.min(inner.length, N * 50);
  for (const i of all) cells[i] = 0;
  for (const i of inner.slice(0, k1)) cells[i] = 1;
  const base = Math.floor(k1 / N), extra = k1 % N;
  const slots = Array.from({ length: N }, (_, i) => i).map((i) => ({ id: 1 + i, color: 1, count: base + (i < extra ? 1 : 0) }));
  const outer = all.length - k1;
  const cols = [[], [], [], []]; let left = outer, id = 100;
  while (left > 0) { const n = Math.min(left, 50); cols[id % 4].push({ id: id++, color: 0, count: n, lid: false, ice: 0 }); left -= n; }
  const ns = { ...s, cells, total: all.length, left: all.length, cols, slots, won: false };
  return { ok: G.setState(ns, opt || undefined) === true, why: 'setState が false を返した', inner: inner.length };
}, opt || null);
// 自然に「うごかせない」になる押し方を、画面の中の AmaiLogic で探す（決まった乱数。見つからなければ null）
const findNaturalStuck = (p) => p.evaluate(() => {
  const L = window.AmaiLogic, book = L.validateBook(null);
  let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let lv = 37; lv >= 13; lv -= 3) {
    for (let tr = 0; tr < 12; tr++) {
      let st = L.createLevel(lv, L.pickPicture(lv, book)).state; const ops = [];
      for (let k = 0; k < 120 && !st.won; k++) {
        const cols = [0, 1, 2, 3].filter((c) => L.canPress(st, c) === null);
        if (!cols.length) { const r = L.step(st); if (!r.moved) break; st = r.state; ops.push({ c: -1, n: 1 }); }
        else {
          const c = cols[Math.floor(rnd() * cols.length)];
          st = L.press(st, c).state;
          const n = Math.floor(rnd() * 3); let used = 0;
          for (let i = 0; i < n; i++) { const r = L.step(st); if (!r.moved) break; st = r.state; used++; }
          ops.push({ c, n: used });
        }
        if (L.isStuck(st)) return { lv, ops };
      }
    }
  }
  return null;
});
async function replayOps(p, found) {
  await setLevel(p, found.lv);
  for (const op of found.ops) {
    if (op.c >= 0) await pressCol(p, op.c);
    if (op.n > 0) await p.evaluate((n) => window.AmaiGame.tick(n), op.n);
  }
  await skipG(p);
}
// ms の間、解の順に箱を出し続けて（わくが空いたら次を押す）1 はこびの数を数える。実時間（clock: false のページ用）
async function driveFor(p, ms, sol) {
  const t0 = (await gs(p)).t; let idx = 0, maxAnts = 0; const end = Date.now() + ms;
  while (Date.now() < end) {
    idx = await p.evaluate(([sol, i]) => {
      const G = window.AmaiGame, s = G.getState();
      if (i < sol.length && !s.overlay && s.slots.some((x) => x === null)) return G.press(sol[i]) === 'press' ? i + 1 : i;
      return i;
    }, [sol, idx]);
    const s = await gs(p); if (s.ants > maxAnts) maxAnts = s.ants;
    await sleep(100);
  }
  const s1 = await gs(p);
  return { dt: s1.t - t0, pressed: idx, maxAnts, s1 };
}

// 舞台のカード：見出しが切れず、全ボタンに届き 44px 以上
async function overlayProbe(page, safe) {
  return page.evaluate((safe) => {
    const [t, r, b, l] = safe || [0, 0, 0, 0];
    const ov = document.querySelector('#overlay'), card = document.querySelector('#card');
    const head = card.querySelector('#cardTitle') || card.querySelector('h1, h2, h3');
    // fit：カードの中身が見える高さに収まる（スクロールしなくても全部のボタンが押せる。2026-11-10 技術 H-3・UX M1）
    const res = { btns: [], oy: getComputedStyle(ov).overflowY, head: !!head, fit: card.scrollHeight <= card.clientHeight + 0.5, sh: card.scrollHeight, ch: card.clientHeight };
    ov.scrollTop = 0;
    if (head) res.headTop = Math.round(head.getBoundingClientRect().top);
    for (const x of card.querySelectorAll('button')) {
      if (x.closest('[hidden]') || !x.getBoundingClientRect().width) continue;
      x.scrollIntoView({ block: 'center' });
      const q = x.getBoundingClientRect();
      res.btns.push({ cmd: x.dataset.cmd || x.textContent.trim(), w: Math.round(q.width), h: Math.round(q.height), inside: q.top >= t - 0.5 && q.bottom <= innerHeight - b + 0.5 && q.left >= l - 0.5 && q.right <= innerWidth - r + 0.5 });
    }
    ov.scrollTop = 0;
    res.hscroll = document.documentElement.scrollWidth > innerWidth;
    return res;
  }, safe);
}
const overlayOk = (o) => o.head && o.btns.length > 0 && o.headTop >= 0 && !o.hscroll && o.btns.every((b) => b.inside && b.h >= 43.5 && b.w >= 43.5);

export const tests = [
  // ================= smoke =================
  {
    id: 'AW1', tier: 'smoke', title: 'あまいもの：手前の箱を押すと一番左の空きわくに入り列が詰まる、.slot・.box の data-* が getState() と一致、#level・#left が hud と一致し、tick(n) で #left が減る',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW1', { v: SMOKE_V() });
      const api = await page.evaluate(() => ({ keys: Object.keys(window.AmaiGame).sort(), frozen: Object.isFrozen(window.AmaiGame), L: typeof window.AmaiLogic?.step }));
      const need = ['getState', 'press', 'tick', 'settle', 'solution', 'skip', 'setLevel', 'setState', 'logic'];
      check(`window.AmaiGame に ${need.join('・')} があり凍結されている、AmaiLogic が読める`, need.every((k) => api.keys.includes(k)) && api.frozen && api.L === 'function', api);
      const s0 = await gs(page), d0 = await domNums(page);
      check(`はじめ：level ${s0.level}・presses 0・t 0・phase play、#level ${d0.level}・#left ${d0.left} が state（level ${s0.level}・left ${s0.left}）と同じ`,
        s0.level === 1 && s0.presses === 0 && s0.t === 0 && s0.phase === 'play' && d0.level === s0.level && d0.left === s0.left && s0.left === s0.total, { s0, d0 });
      check(`#playView[data-phase] が getState().phase と同じ（${await phaseAttr(page)}）`, (await phaseAttr(page)) === s0.phase);
      const title = await page.evaluate(() => ({ t: document.title, h: document.getElementById('gameTitle')?.textContent.trim(), n: window.AmaiLogic.NAME }));
      check(`タイトルと見出しが AmaiLogic.NAME（${title.n}）と同じ`, title.t.includes(title.n) && title.h === title.n, title);
      const slotsLogic = await page.evaluate(() => window.AmaiLogic.SLOTS);
      check(`わくの数：AmaiLogic.SLOTS（${slotsLogic}）・state のわく（${s0.slots.length}）・画面の .slot が すべて ${SLOTS_N}`, slotsLogic === SLOTS_N && s0.slots.length === SLOTS_N && (await domBoard(page)).slots.length === SLOTS_N, { slotsLogic, st: s0.slots.length });
      const dom0 = await domBoard(page);
      const diff0 = boardDiff(s0, dom0);
      check(`押す前：わく ${SLOTS_N} つ・列 4 つの data-* が getState() と一致（食い違い ${diff0.length} 件）`, diff0.length === 0 && s0.slots.every((x) => x === null), diff0.slice(0, 4));
      const sol = await solutionOf(page);
      check('solution() が列の番号の並びを返す（1 面は解ける）', Array.isArray(sol) && sol.length > 0 && sol.every((c) => Number.isInteger(c) && c >= 0 && c <= 3), sol);
      // 1 箱押す
      const c0 = sol[0], front = s0.cols[c0][0];
      const kind = await pressCol(page, c0);
      await skipG(page); await wait(page, 50);
      // 状態と画面を読む間に 1 はこび入ると食い違って見えるので、時計を止めて読む（課題 T-43。2026-11-28）
      let s1 = null, dom1 = null;
      await frozen(page, async () => { s1 = await gs(page); dom1 = await domBoard(page); });
      check(`列 ${c0} の手前を押す（${kind}）：一番左のわく 0 に入り（id ${front.id}・色 ${front.color}・数 ${front.count}）、列が 1 つ詰まり、presses 1`,
        kind === 'press' && s1.slots[0] && s1.slots[0].id === front.id && s1.slots[0].color === front.color && s1.cols[c0].length === s0.cols[c0].length - 1
        && (s1.cols[c0].length === 0 || s1.cols[c0][0].id === s0.cols[c0][1].id) && s1.presses === 1, { slots: s1.slots, col: s1.cols[c0].map((b) => b.id), was: s0.cols[c0].map((b) => b.id) });
      const diff1 = boardDiff(s1, dom1);
      check(`押した後：画面の data-*（わく・手前・奥・data-rest）が getState() と一致（食い違い ${diff1.length} 件）`, diff1.length === 0, diff1.slice(0, 4));
      // 2 つめは次の空きわく（左から）
      const c1 = sol.length > 1 ? sol[1] : null;
      if (c1 !== null) {
        await settleG(page);
        const k2 = await pressCol(page, c1); await skipG(page);
        const s2 = await gs(page);
        const empties = s2.slots.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0);
        check(`2 つめを押すと、いちばん左の空きわくに入る（${k2}。空き ${empties.join(',') || 'なし'}）`, k2 === 'press' && s2.slots.filter(Boolean).length >= 1 && s2.presses === 2, s2.slots);
      }
      // 運ぶと #left が減る（画面の数は hud の値そのまま）
      // はこびの間隔が 120ms になったので、読み取りの間に 1 はこび入らないよう時計を止めて測る（v53）
      let sA = null, n = 0, sB = null, dB = null;
      await frozen(page, async () => {
        sA = await gs(page);
        n = await page.evaluate(() => window.AmaiGame.tick(3));
        await skipG(page);
        sB = await gs(page); dB = await domNums(page);
      });
      check(`tick(3) で ${n} はこび進み、#left が減る（${sA.left} → ${sB.left}）。#left ${dB.left}・#level ${dB.level} は state と同じ（表示の 1 ずれなし）`,
        n >= 1 && sB.left < sA.left && dB.left === sB.left && dB.level === sB.level && sB.left === sB.total - (sB.total - sB.left), { n, sA: sA.left, sB: sB.left, dB });
      // state と画面は「同じ瞬間」に読む（別々に読むと、WebKit では読み取りの間に 1 はこび進んでずれる。v55）
      const pair = await page.evaluate(() => {
        const st = window.AmaiGame.getState();
        const box = (e) => ({ id: e.dataset.id, color: e.dataset.color, mark: e.dataset.mark, count: e.dataset.count, lid: e.dataset.lid, ice: e.dataset.ice, label: e.getAttribute('aria-label') || '', text: e.textContent.replace(/\s+/g, '') });
        const dom = {
          slots: [...document.querySelectorAll('#slots .slot')].map((e) => ({ i: Number(e.dataset.slot), color: e.dataset.color, count: e.dataset.count, wait: e.dataset.wait, sr: e.querySelector('.sr') ? e.querySelector('.sr').textContent.trim() : '' })),
          cols: [...document.querySelectorAll('#grid .col')].map((c) => ({ col: Number(c.dataset.col), rest: c.dataset.rest, front: [...c.querySelectorAll('.box.front')].filter((e) => !e.closest('[hidden]')).map(box), back: [...c.querySelectorAll('.box.back')].filter((e) => !e.closest('[hidden]')).map(box) })),
        };
        return { st, dom };
      });
      const diffB = boardDiff(pair.st, pair.dom);
      check(`運んだ後も、わくの数が state と一致（食い違い ${diffB.length} 件）`, diffB.length === 0, diffB.slice(0, 4));
      await ctx.close();
    },
  },
  {
    id: 'AW2', tier: 'smoke', title: 'あまいもの：solution() の順に「settle() → press」で進めるとクリアのカード（next・book・menu）、amai.best・amai.book が増え、next で面 +1・押した数 0（カードの直後 400ms は押せない）',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW2', { v: SMOKE_V() });
      await frozen(page, async () => {
        const { sol, s } = await solveToClear(page);
        const ov = await overlayInfo(page);
        check(`解 ${sol.length} 手でクリア：overlay "clear"・won・left 0（${s.left}）・phase ${s.phase}`, s.overlay === 'clear' && s.won === true && s.left === 0 && s.phase === 'clear', s);
        check(`クリアのカードに「つぎの めんへ」(next)「ずかん」(book)「メニューへ」(menu)・「クリア」の文字（${ov.cmds.join(',')}）`, ov.shown && ['next', 'book', 'menu'].every((c) => ov.cmds.includes(c)) && /クリア/.test(ov.text), ov);
        const best = await stored(page, 'amai.best'), bk = await stored(page, 'amai.book'), sv = await stored(page, 'amai.save');
        let bkObj = null; try { bkObj = JSON.parse(bk); } catch { /* 下で不合格 */ }
        const got = bkObj && bkObj.got ? Object.values(bkObj.got) : [];
        check(`クリア後の保存：amai.best が "1"（${best}）、amai.book に絵が 1 枚（${bk}）、amai.save は次の面（${sv}）`,
          best === '1' && got.length === 1 && got[0] >= 1 && /"level":\s*2/.test(sv || ''), { best, bk, sv });
        await clickCmd(page, 'next'); await wait(page, 50);
        const early = await gs(page);
        check('カードを出した直後の next は効かない（誤タップ防止 400ms）', early.level === 1 && early.overlay === 'clear', early);
      });
      await wait(page, 600);
      const fo = await overlayInfo(page);
      check(`しばらくたつと next が押せる（フォーカスは ${fo.active}）`, fo.shown && fo.active === 'next', fo);
      await clickCmd(page, 'next'); await wait(page, 200);
      const s2 = await gs(page), d2 = await domNums(page);
      check(`next で面 2・押した数 0・カードが閉じる、#level ${d2.level} も 2`, s2.level === 2 && s2.presses === 0 && s2.t === 0 && s2.overlay === null && s2.phase === 'play' && d2.level === 2 && s2.left === s2.total, s2);
      const sol2 = await solutionOf(page);
      const k = await pressCol(page, sol2[0]);
      check('次の面でも遊べる（1 箱押せる）', k === 'press' && (await gs(page)).presses === 1, k);
      await ctx.close();
    },
  },
  {
    id: 'AW3', tier: 'smoke', title: 'あまいもの データ：2 回押して何はこびか進め再読み込みすると同じ局面（t・left・わく・列・絵）、301 面（足した絵）と 351 面（くり返し）でも同じ、壊れた amai.save・amai.best・amai.book でも落ちない、ほかのゲームの保存キーを変えない',
    async run({ browser, check, root }) {
      const others = { 'blockpuzzle.best': '777', 'tile2048.best': '888', 'hashi.best': '55', 'zenmai.progress': '{"stars":{"z01":3}}', 'pikatto.bestSolo': '321', 'kiritori.best': '99', 'irobin.best': '4' };
      const { ctx, page } = await openG(browser, 'AW3', { v: SMOKE_V(), extra: others });
      const s0 = await gs(page);
      check(`保存が無ければ 1 面から（level ${s0.level}・best ${s0.best}）`, s0.level === 1 && s0.best === 0, s0);
      const same = async (label, a, aLogic, extraChk = null) => {
        await page.reload(); await wait(page, 300);
        const b = await gs(page), bLogic = await lg(page), dom = await domBoard(page);
        const pic = await page.evaluate(() => document.querySelector('#pic')?.getAttribute('aria-label') ?? '');
        const diff = boardDiff(b, dom);
        check(`${label}：再読み込みで同じ局面（level ${b.level}・t ${b.t}・left ${b.left}・presses ${b.presses}・わく・列・cells）、画面も一致、絵の説明に「のこり ${b.left} こ」`,
          b.level === a.level && b.t === a.t && b.left === a.left && b.presses === a.presses && J(b.slots) === J(a.slots) && J(b.cols) === J(a.cols) && J(bLogic.cells) === J(aLogic.cells)
          && diff.length === 0 && pic.includes(`のこり ${b.left}`) && (!extraChk || extraChk(bLogic)), { a: { t: a.t, left: a.left, presses: a.presses }, b: { t: b.t, left: b.left, presses: b.presses }, diff: diff.slice(0, 3), pic });
      };
      // 1 面：2 回押して進める
      const sol = await solutionOf(page);
      await settleG(page); await pressCol(page, sol[0]); await page.evaluate(() => window.AmaiGame.tick(2));
      await settleG(page); await pressCol(page, sol[1] ?? sol[0]); await page.evaluate(() => window.AmaiGame.tick(2)); await settleG(page); await skipG(page);
      const a1 = await gs(page), a1l = await lg(page);
      const save = await stored(page, 'amai.save');
      check(`2 回押すと presses 2・amai.save に v:1・面 1・押した手 2 つ（${save}）`, a1.presses === 2 && /"level":\s*1/.test(save || '') && (() => { try { const o = JSON.parse(save); return o.v === 1 && o.presses.length === 2; } catch { return false; } })(), { a1: a1.presses, save });
      await same('1 面', a1, a1l);
      const after = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
      const changed = Object.entries(others).filter(([k, v]) => after[k] !== v).map(([k]) => k);
      const extraKeys = Object.keys(after).filter((k) => !(k in others) && !k.startsWith('amai.') && k !== 'blockpuzzle.sound');
      check(`ほかのゲームの保存キーは変わらず、新しいキーは amai.* だけ（変化 ${changed.join(',') || 'なし'}・余分 ${extraKeys.join(',') || 'なし'}）`, changed.length === 0 && extraKeys.length === 0, { changed, extraKeys });
      // 301 面（2026-12-07 に足した絵。ずかんに関係なく決まった絵・反転なし・くり返しでない）
      await setLevel(page, 301);
      const sol301 = await solutionOf(page);
      await settleG(page); await pressCol(page, sol301[0]); await page.evaluate(() => window.AmaiGame.tick(2)); await settleG(page); await skipG(page);
      const a301 = await gs(page), a301l = await lg(page);
      check(`301 面は足した絵の面（repeat ${a301l.repeat}・mirror ${a301l.mirror}・presses ${a301.presses}）`, a301.level === 301 && a301l.repeat === false && a301l.mirror === false && a301.presses === 1, { level: a301.level, repeat: a301l.repeat, mirror: a301l.mirror });
      await same('301 面（足した絵）', a301, a301l, (b) => b.repeat === false && b.mirror === false && b.picture === a301l.picture);
      // 351 面（くり返し。49〜100 面は 2026-11-03、101〜150 面は 2026-11-04、151〜200 面は 2026-11-09、201〜250 面は 2026-11-10、251〜350 面は 2026-12-07 に足した絵）。ずかんに 350 枚そろえてから（空のずかんだと 3 枚目からの 0 回の絵が反転せずに先に出る。約束 §2.7）
      await page.evaluate(() => { const L = window.AmaiLogic; localStorage.setItem(L.SAVE_KEY_BOOK, JSON.stringify({ v: 1, got: Object.fromEntries(L.PICTURE_ORDER.map((p) => [p.id, 1])) })); });
      await setLevel(page, 351);
      const sol49 = await solutionOf(page);
      await settleG(page); await pressCol(page, sol49[0]); await page.evaluate(() => window.AmaiGame.tick(2)); await settleG(page); await skipG(page);
      const a49 = await gs(page), a49l = await lg(page);
      check(`351 面はくり返しの面（repeat ${a49l.repeat}・mirror ${a49l.mirror}・presses ${a49.presses}）`, a49.level === 351 && a49l.repeat === true && a49l.mirror === true && a49.presses === 1, { level: a49.level, repeat: a49l.repeat, mirror: a49l.mirror });
      await same('351 面（くり返し）', a49, a49l, (b) => b.repeat === true && b.mirror === true && b.picture === a49l.picture);
      // 壊れた amai.save（使えない形は 1 面から。形が正しく絵の id だけ知らない保存は、その面の最初か 1 面）
      const BAD_SAVE = ['{not json', '', 'null', '[]', '{"v":2,"level":3,"pic":"ringo","mirror":false,"rep":false,"presses":[],"t":0}',
        '{"v":1,"level":0,"pic":"ringo","mirror":false,"rep":false,"presses":[],"t":0}', '{"v":1,"level":-2,"pic":"ringo","mirror":false,"rep":false,"presses":[],"t":0}',
        '{"v":1,"level":"3","pic":"ringo","mirror":false,"rep":false,"presses":[],"t":0}', '{"v":1,"level":3,"pic":"RINGO","mirror":false,"rep":false,"presses":[],"t":0}',
        '{"v":1,"level":3,"pic":"ringo","mirror":"x","rep":false,"presses":[],"t":0}', '{"v":1,"level":3,"pic":"ringo","mirror":false,"rep":false,"presses":"x","t":0}',
        '{"v":1,"level":3,"pic":"ringo","mirror":false,"rep":false,"presses":[[0]],"t":0}', '{"v":1,"level":3,"pic":"ringo","mirror":false,"rep":false,"presses":[[0,4]],"t":0}',
        '{"v":1,"level":3,"pic":"ringo","mirror":false,"rep":false,"presses":[[0,1.5]],"t":0}', '{"v":1,"level":3,"pic":"ringo","mirror":false,"rep":false,"presses":[[5,0],[2,1]],"t":9}',
        '{"v":1,"level":3,"pic":"ringo","mirror":false,"rep":false,"presses":[[0,0]],"t":99999}', '{"v":1,"level":3,"pic":"zzzz","mirror":false,"rep":false,"presses":[],"t":0}'];
      const bad = [];
      for (const raw of BAD_SAVE) {
        await seed(page, { 'amai.help': '1', 'amai.save': raw });
        await page.goto(AM); await wait(page, 250);
        const ok = await page.evaluate(() => !!window.AmaiGame).catch(() => false);
        if (!ok) { bad.push(`${raw}: ゲームが起動しない`); continue; }
        const s = await gs(page);
        if (!((s.level === 1 || s.level === 3) && s.presses === 0 && s.t === 0 && s.phase === 'play')) bad.push(`${raw}: level ${s.level} presses ${s.presses} t ${s.t} phase ${s.phase}`);
      }
      check(`壊れた amai.save（${BAD_SAVE.length} 通り）でも落ちず、面の最初（または 1 面）から始まる`, bad.length === 0, bad);
      // 描き直す前の古い絵の id（計画書 amai-redraw.md §7.1）：途中の保存の絵が古い id でも落ちず、同じ面の番号で新しい絵の面を最初から。
      // ずかんの古い id は消さないが「M / 350」に数えない
      const PO = loadLogic(root).PICTURE_ORDER;
      const oldBook = J({ v: 1, got: { kinoko: 4, sakura: 2, kanransha: 1, [PO[0].id]: 1 } });
      const oldRows = [];
      for (const [lv, id] of [[5, 'kinoko'], [25, 'basu'], [43, 'oshiro']]) {
        await seed(page, { 'amai.help': '1', 'amai.best': String(lv - 1), 'amai.book': oldBook, 'amai.clean': J({ v: 1, ids: ['sakura'] }),
          'amai.save': J({ v: 1, level: lv, pic: id, mirror: false, rep: false, presses: [[0, 1], [4, 2]], t: 9 }) });
        await page.goto(AM); await wait(page, 300);
        const ok = await page.evaluate(() => !!window.AmaiGame).catch(() => false);
        if (!ok) { oldRows.push(`${id}: 起動しない`); continue; }
        const s = await gs(page), lgS = await lg(page), d = await domNums(page);
        const sv = JSON.parse((await stored(page, 'amai.save')) || '{}');
        if (!(s.level === lv && d.level === lv && lgS.picture === PO[lv - 1].id && s.presses === 0 && s.t === 0 && s.phase === 'play' && sv.level === lv && sv.pic === PO[lv - 1].id)) {
          oldRows.push(`${lv} 面 ${id}: level ${s.level}/${d.level} 絵 ${lgS.picture} presses ${s.presses} t ${s.t} phase ${s.phase} 保存 ${sv.level}/${sv.pic}`);
        }
      }
      check('古い絵の id の amai.save（5 面 kinoko・25 面 basu・43 面 oshiro）でも落ちず、同じ面の番号で新しい絵の面を最初から始め、保存も新しい絵になる', oldRows.length === 0, oldRows);
      await page.click('#bookBtn'); await wait(page, 150);
      const ob = await overlayInfo(page);
      check(`ずかん：古い id（kinoko・sakura・kanransha）は数えず「1 / ${PO.length}」（${ob.text.slice(0, 40)}）`, ob.shown && new RegExp(`(^|\\D)1\\s*/\\s*${PO.length}`).test(ob.text), ob.text.slice(0, 80));
      check('ずかん・もどしなしの印の古い id は消さない（amai.book・amai.clean がそのまま）', (await stored(page, 'amai.book')) === oldBook && (await stored(page, 'amai.clean')) === J({ v: 1, ids: ['sakura'] }), { book: await stored(page, 'amai.book'), clean: await stored(page, 'amai.clean') });
      const BAD_BEST = ['abc', '-5', '1e400', '{}', '1.5', 'NaN', 'Infinity', '', '9007199254740992'];
      const bad2 = [];
      for (const raw of BAD_BEST) {
        await seed(page, { 'amai.help': '1', 'amai.best': raw });
        await page.goto(AM); await wait(page, 250);
        const ok = await page.evaluate(() => !!window.AmaiGame).catch(() => false);
        if (!ok) { bad2.push(`${raw}: 起動しない`); continue; }
        const s = await gs(page), d = await domNums(page);
        if (!(s.level === 1 && s.best === 0 && d.level === 1)) bad2.push(`${raw}: level ${s.level} best ${s.best}`);
      }
      check(`壊れた amai.best（${BAD_BEST.join(' ')}）でも落ちず、ベスト 0・面 1 から`, bad2.length === 0, bad2);
      const BAD_BOOK = ['{not json', '', 'null', '[]', '{"v":1,"got":5}', '{"v":1,"got":[]}', '{"v":2,"got":{"ringo":1}}', '{"v":1,"got":{"ringo":"x","sakura":-1,"ume":1.5}}'];
      const bad3 = [];
      for (const raw of BAD_BOOK) {
        await seed(page, { 'amai.help': '1', 'amai.book': raw });
        await page.goto(AM); await wait(page, 250);
        const ok = await page.evaluate(() => !!window.AmaiGame).catch(() => false);
        if (!ok) { bad3.push(`${raw}: 起動しない`); continue; }
        await page.click('#bookBtn'); await wait(page, 150);
        const o = await overlayInfo(page);
        if (!(o.shown && o.cmds.includes('close'))) bad3.push(`${raw}: ずかんが開かない`);
      }
      check(`壊れた amai.book（${BAD_BOOK.length} 通り）でも落ちず、ずかんが開く`, bad3.length === 0, bad3);
      // 保存できない環境
      const { ctx: c2, page: p2 } = await newPage(browser, SMOKE_V(), 'AW3 保存不可', { clock: true, initScript: () => { Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('denied'); } }); } });
      await p2.goto(AM); await wait(p2, 300);
      const noStore = await p2.evaluate(() => !!window.AmaiGame && window.AmaiGame.getState().level === 1).catch(() => false);
      check('localStorage にさわると例外になる環境でも起動して 1 面が遊べる', noStore, null);
      await c2.close();
      await ctx.close();
    },
  },
  {
    id: 'AW4', tier: 'smoke', title: 'あまいもの：遊び方・プレイ中・ずかん・うごかせない・やりなおしの確認・クリアのカードのどこからでも a#back でメニューへ戻れる',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW4', { v: SMOKE_V(), help: false });
      check('a#back の href は ../../ でメニュー（BASE）を指す', await page.evaluate(() => document.querySelector('a#back')?.href) === BASE, await page.evaluate(() => document.querySelector('a#back')?.getAttribute('href')));
      const r = {};
      const goBack = async (key) => { await page.click('a#back'); await page.waitForURL(BASE, { timeout: 5000 }).catch(() => {}); r[key + 'Nav'] = page.url() === BASE; };
      const h = await overlayInfo(page);
      check(`初回は遊び方が自動で出る（close がある。${h.cmds.join(',')}）`, h.shown && h.cmds.includes('close'), h);
      r.help = await reachable(page, 'a#back'); await goBack('help');
      await gotoG(page);
      r.play = await reachable(page, 'a#back'); await goBack('play');
      await gotoG(page);
      await page.click('#bookBtn'); await wait(page, 150);
      r.book = (await overlayInfo(page)).shown && await reachable(page, 'a#back'); await goBack('book');
      await gotoG(page);
      await playSolution(page, 1);
      await page.click('#restartBtn'); await wait(page, 100);
      const cf = await overlayInfo(page);
      r.confirm = cf.shown && cf.cmds.includes('restartYes') && cf.cmds.includes('close') && await reachable(page, 'a#back'); await goBack('confirm');
      await gotoG(page);
      const st = await makeStuckState(page);
      for (let i = 0; i < 30 && (await gs(page)).overlay !== 'stuck'; i++) { await skipG(page); await wait(page, 100); }
      r.stuck = st.ok && (await gs(page)).overlay === 'stuck' && await reachable(page, 'a#back'); await goBack('stuck');
      await gotoG(page, { 'amai.save': null });
      await solveToClear(page);
      r.clear = (await overlayInfo(page)).cmds.includes('menu') && await reachable(page, 'a#back'); await goBack('clear');
      check('どの状態でも a#back が見えて押せる（遊び方・プレイ中・ずかん・やりなおしの確認・うごかせない・クリアのカード）', r.help && r.play && r.book && r.confirm && r.stuck && r.clear, r);
      check('どの状態からも a#back で実際にメニューが開く', r.helpNav && r.playNav && r.bookNav && r.confirmNav && r.stuckNav && r.clearNav, r);
      await gotoG(page, { 'amai.save': null });
      await solveToClear(page);
      await wait(page, 600);
      await page.click('#overlay [data-cmd="menu"]'); await page.waitForURL(BASE, { timeout: 5000 }).catch(() => {});
      check('クリアのカードの「メニューへ」（data-cmd=menu）でメニューが開く', page.url() === BASE && await page.locator('a.game').count() >= 2, page.url());
      await ctx.close();
    },
  },

  // ================= full =================
  {
    id: 'AW5', tier: 'full', title: 'あまいもの 画面内：SE 縦・SE 縦 Safari（320×454）・SE 横・568×270・667×375・13 横・iPad 縦横で、1 面と 48 面（32×24 の絵）でも手前の箱・わく・ボタンが 44×44 以上で safe-area の中、.head・#picBox・#slots・#grid・#tools が重ならずはみ出さない、16 桁の面番号、遊び方の「わかった」がスクロールなしで押せる',
    async run({ browser, check }) {
      const VS = [view('SE', 'p', 'app'), view('SE', 'p', 'safari'), view('SE', 'l', 'app'), custom(568, 270, null, 'SE Safari 横 568×270'), custom(667, 375, [0, 0, 0, 0], 'SE相当 横 667×375'), view('i13', 'l', 'app'), view('iPad', 'p', 'app'), view('iPad', 'l', 'app')];
      const SEL = 'a#back, #helpBtn, #soundBtn, .box.front, .slot, #undoBtn, #restartBtn, #fastBtn, #bookBtn, #selectBtn, .head, #picBox, #hint, #slots, #grid, #tools';
      const MIN = 'a#back, #helpBtn, #soundBtn, .box.front, .slot, #undoBtn, #restartBtn, #fastBtn, #bookBtn, #selectBtn';
      for (const v of VS) {
        for (const lv of [1, 48]) {
          const { ctx, page } = await openG(browser, `AW5 ${v.label} ${lv}`, { v });
          if (lv !== 1) await setLevel(page, lv);
          await wait(page, 150);
          const s = await gs(page);
          const r = await layoutProbe(page, SEL, v.safe, { overlapSel: '.head, #picBox, #hint, #slots, #grid, #tools', minSel: MIN });
          check(`${v.label} ${v.w}×${v.h}｜${lv} 面（箱 ${s.cols.reduce((a, c) => a + c.length, 0)} 個）：${r.n} 要素が画面内・重なりなし（案内 #hint は絵に重ねない）・ボタン／手前の箱／わくが 44px 以上・横スクロールなし`, s.level === lv && r.n > 0 && r.outside.length === 0 && r.overlaps.length === 0 && r.small.length === 0 && !r.hscroll, { level: s.level, ...r });
          await ctx.close();
        }
      }
      // 16 桁の面番号
      for (const v of [view('SE', 'p', 'app'), view('SE', 'l', 'app')]) {
        const { ctx, page } = await openG(browser, `AW5 16桁 ${v.label}`, { v });
        await page.evaluate((n) => window.AmaiGame.setLevel(n), Number(MAX16)); await wait(page, 200);
        const lvl = await page.evaluate(() => {
          const e = document.querySelector('#levelBox'), b = document.querySelector('#picBox').getBoundingClientRect(), q = e.getBoundingClientRect(), lf = document.querySelector('.leftbox').getBoundingClientRect();
          return { t: document.querySelector('#level').textContent, fit: e.scrollWidth <= e.clientWidth + 0.5, inBox: q.right <= b.right + 0.5 && q.left >= b.left - 0.5, apart: q.right <= lf.left + 0.5, hs: document.documentElement.scrollWidth > innerWidth };
        });
        check(`${v.label}：16 桁の面番号（${lvl.t}）が「のこり」と重ならず、はみ出さず、横スクロールなし`, lvl.t === MAX16 && lvl.fit && lvl.inBox && lvl.apart && !lvl.hs, lvl);
        await ctx.close();
      }
      // 遊び方・うごかせない・クリアのカード
      for (const v of [view('SE', 'p', 'app'), view('SE', 'p', 'safari'), view('SE', 'l', 'app'), custom(568, 270, null, 'SE Safari 横 568×270')]) {
        const { ctx, page } = await openG(browser, `AW5 カード ${v.label}`, { v, help: false });
        const o = await overlayInfo(page);
        const noScroll = await page.evaluate((safe) => {
          const [t, r, b, l] = safe || [0, 0, 0, 0];
          const ov = document.querySelector('#overlay'); ov.scrollTop = 0;
          const x = ov.querySelector('[data-cmd="close"]'); if (!x) return null;
          const q = x.getBoundingClientRect();
          return { w: Math.round(q.width), h: Math.round(q.height), inside: q.top >= t - 0.5 && q.bottom <= innerHeight - b + 0.5 && q.left >= l - 0.5 && q.right <= innerWidth - r + 0.5 };
        }, v.safe);
        check(`${v.label}：遊び方の「わかった」(close) がスクロールなしで画面内にあり 44px 以上（${J(noScroll)}）`, o.shown && noScroll && noScroll.inside && noScroll.h >= 43.5 && noScroll.w >= 43.5, { o, noScroll });
        const hp = await overlayProbe(page, v.safe);
        check(`${v.label}：遊び方のカード：見出しが切れず、全ボタンに届き 44px 以上`, overlayOk(hp), hp);
        // 遊び方の文（2026-10-30 UX レビューで差し替え）：「わく」「おなじ いろ」「ふち」と、いちばん大事な核
        // 「なかの いろは、そとの いろを さきに はこんで みちを あけて」が入っていること。古い文（ありの おうちへ など）は無い
        const ht = o.text.replace(/\s+/g, ' ');
        check(`${v.label}：遊び方の文に核「なかの いろは、そとの いろを さきに はこんで みちを あけて」と「わく」（したの ${SLOTS_N}つの しかく）「おなじ いろ」「ふち」（えの そとがわ）「ずかん」がある`,
          [`わく（したの ${SLOTS_N}つの しかく）`, 'おなじ いろ', 'ふち（えの そとがわ）', 'なかの いろは、そとの いろを さきに はこんで みちを あけて', 'ずかん'].every((w) => ht.includes(w)), ht);
        await clickCmd(page, 'close'); await wait(page, 100);
        const st = await makeStuckState(page);
        for (let i = 0; i < 30 && (await gs(page)).overlay !== 'stuck'; i++) { await skipG(page); await wait(page, 100); }
        const sp = await overlayProbe(page, v.safe);
        check(`${v.label}：うごかせないのカード：見出しが切れず、全ボタンに届き 44px 以上（setState ${st.ok}）`, st.ok && overlayOk(sp), { st, sp });
        // 手詰まりのカードが わくを隠さない（2026-10-30 UX レビュー。カードを低く小さくした）：わく（#slots の箱）がカードと重ならず見えている
        const cover = await page.evaluate(() => {
          const c = document.querySelector('.overlay .card'); if (!c) return null;
          const cr = c.getBoundingClientRect();
          const boxes = [...document.querySelectorAll('#slots > *')].map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0);
          const hit = boxes.filter((q) => q.left < cr.right && q.right > cr.left && q.top < cr.bottom && q.bottom > cr.top).length;
          return { n: boxes.length, hit, cardTop: Math.round(cr.top), cardH: Math.round(cr.height), slotsBottom: Math.round(Math.max(...boxes.map((q) => q.bottom))) };
        });
        check(`${v.label}：うごかせないのカードが出ていても わくの箱が全部見える（重なり ${cover && cover.hit}／${cover && cover.n}）`, !!cover && cover.n >= SLOTS_N && cover.hit === 0, cover);
        const hf = await page.evaluate(() => { const h = document.querySelector('#hint'); const q = h.getBoundingClientRect(), b = document.querySelector('#picBox').getBoundingClientRect(); return { t: h.textContent, fit: h.scrollWidth <= h.clientWidth + 1, oneLine: q.height <= 30, onPic: q.left < b.right - 0.5 && b.left < q.right - 0.5 && q.top < b.bottom - 0.5 && b.top < q.bottom - 0.5 }; });
        check(`${v.label}：うごかせないときの案内（${hf.t}）が 1 行で はみ出さず、絵に重ならない`, hf.t.length > 0 && hf.fit && hf.oneLine && !hf.onPic, hf);
        await gotoG(page, { 'amai.save': null });
        await solveToClear(page);
        const cp = await overlayProbe(page, v.safe);
        check(`${v.label}：クリアのカード：見出しが切れず、全ボタンに届き 44px 以上`, overlayOk(cp), cp);
        await ctx.close();
      }
    },
  },
  {
    id: 'AW6', tier: 'full', title: 'あまいもの お助け：押して運ばせてから 1手もどすと押す前と同じ（cells・わく・列・t）を何回でも、最初は disabled。やりなおしは確認カード → restartYes で最初から（押した数 0 では disabled）',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW6');
      const initial = await lg(page);
      check('はじめは 1手もどす・やりなおしが disabled', (await isDisabled(page, '#undoBtn')) && (await isDisabled(page, '#restartBtn')), null);
      const sol = await solutionOf(page);
      const snaps = [];
      // 解の最後の箱まで押すとクリアして面が終わる（§3.6。クリアの後は 1手もどす を使わない）ので、最後の 1 手は残す
      const N = Math.min(sol.length - 1, 4);
      if (N < 1) throw new Error(`1 面の解が ${sol.length} 手しかない（1手もどす を試せない）`);
      for (let i = 0; i < N; i++) {
        await settleG(page); await skipG(page);
        snaps.push(await lg(page));
        const k = await pressCol(page, sol[i]); if (k !== 'press') throw new Error(`解の ${i} 手目が押せない（${k}）`);
        await skipG(page);
      }
      await settleG(page); await skipG(page); await wait(page, 100);
      const sN = await gs(page);
      check(`${N} 回押して運ばせた（presses ${sN.presses}・t ${sN.t}）。1手もどす・やりなおしが押せる`, sN.presses === N && sN.t > 0 && !(await isDisabled(page, '#undoBtn')) && !(await isDisabled(page, '#restartBtn')) && sN.canUndo === true, sN);
      for (let i = N - 1; i >= 0; i--) {
        await page.click('#undoBtn'); await skipG(page); await wait(page, 50);
        const now = await lg(page), s = await gs(page), diff = boardDiff(s, await domBoard(page));
        check(`1手もどす（残り ${i} 手）：押す直前と同じ（cells・わく・列・t・presses）、画面も一致`, J(now) === J(snaps[i]) && s.presses === i && diff.length === 0, { want: { t: snaps[i].t, presses: snaps[i].presses, left: snaps[i].left }, got: { t: now.t, presses: now.presses, left: now.left }, diff: diff.slice(0, 3) });
      }
      check('全部戻すと面の最初と同じ、1手もどす・やりなおしが disabled に戻る', J(await lg(page)) === J(initial) && (await isDisabled(page, '#undoBtn')) && (await isDisabled(page, '#restartBtn')), null);
      // やりなおし
      await playSolution(page, 2); await wait(page, 100);
      const mid = await lg(page);
      await page.click('#restartBtn'); await wait(page, 100);
      const cf = await overlayInfo(page);
      check(`やりなおしで確認カード（restartYes・close。${cf.cmds.join(',')}）、「さいしょから」の文字、遊びは進まない`, cf.shown && cf.cmds.includes('restartYes') && cf.cmds.includes('close') && /さいしょから/.test(cf.text), cf);
      await clickCmd(page, 'close'); await wait(page, 100);
      // 手直し（2026-10-30）：1 はこびが 120ms になり、カードを閉じて待つ間にも運びが進む（前は 500ms で進まなかった）。
      // 「そのまま」＝やりなおされていない（押した数が同じ・t は戻らない・left は増えない）に確かめ方を変えた
      const aft = await lg(page);
      check('「やめる」(close) で閉じると局面はそのまま（押した数が同じ・t が戻らない・left が増えない＝やりなおされていない）', aft.presses === mid.presses && aft.t >= mid.t && aft.left <= mid.left && (await gs(page)).overlay === null, { mid: { t: mid.t, presses: mid.presses, left: mid.left }, aft: { t: aft.t, presses: aft.presses, left: aft.left } });
      await page.click('#restartBtn'); await wait(page, 100);
      await clickCmd(page, 'restartYes'); await wait(page, 150);
      const re = await lg(page), rs = await gs(page);
      check(`「やりなおす」(restartYes) で最初から（t 0・presses 0・cells が面の最初と同じ）、カードが閉じ、やりなおしは disabled`, J(re) === J(initial) && rs.overlay === null && rs.phase === 'play' && (await isDisabled(page, '#restartBtn')), { rs });
      await ctx.close();
    },
  },
  {
    id: 'AW7', tier: 'full', title: 'あまいもの うごかせない：setState で「わく全部が埋まり・運べない」局面を作ると stuck・カード（undo・restart）・data-attention="1"、保存は消えない。自然に詰ませた局面では undo で戻れる',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW7');
      await playSolution(page, 1);
      const saveBefore = await stored(page, 'amai.save');
      const st = await makeStuckState(page);
      check(`詰みの局面を setState で入れられる（${st.ok ? `内側 ${st.inner} マス` : st.why}）`, st.ok, st);
      for (let i = 0; i < 30 && (await gs(page)).overlay !== 'stuck'; i++) { await skipG(page); await wait(page, 100); }
      const s = await gs(page), ov = await overlayInfo(page);
      check(`phase "stuck"（data-phase ${await phaseAttr(page)}）・stuck true・カード（undo・restart。${ov.cmds.join(',')}）、負けの言葉が無い`,
        s.phase === 'stuck' && s.stuck === true && (await phaseAttr(page)) === 'stuck' && s.overlay === 'stuck' && ov.cmds.includes('undo') && ov.cmds.includes('restart') && /うごかせないよ/.test(ov.text) && /したの ボタンを えらんでね/.test(ov.text) && /まだ ふちに ないよ|わくが いっぱいだよ/.test(ov.text) && !/しっぱい|まけ/.test(ov.text), { s: s.phase, ov });
      const saveAfter = await stored(page, 'amai.save');
      check('うごかせないでも保存は消えない（amai.save が残っている）', saveBefore !== null && saveAfter !== null, { saveBefore, saveAfter });
      // 自然に詰ませる
      const { ctx: c2, page: p2 } = await openG(browser, 'AW7 自然');
      const found = await findNaturalStuck(p2);
      check(`ふつうに押していって「うごかせない」になる押し方が見つかる（${found ? `${found.lv} 面・${found.ops.length} 操作` : 'なし'}）`, !!found, found);
      if (found) {
        await replayOps(p2, found);
        for (let i = 0; i < 40 && (await gs(p2)).overlay !== 'stuck'; i++) { await settleG(p2); await skipG(p2); await wait(p2, 100); }
        const s2 = await gs(p2);
        check(`その押し方で画面も stuck（phase ${s2.phase}・overlay ${s2.overlay}）`, s2.phase === 'stuck' && s2.overlay === 'stuck', s2);
        if (s2.phase === 'stuck') {
          // data-attention は押した数のある局面で確かめる（setState の局面は押した数 0 で、どちらも disabled。PM の決定）
          const att = await p2.evaluate(() => ['#undoBtn', '#restartBtn'].map((q) => document.querySelector(q)?.getAttribute('data-attention') ?? null));
          check(`押して意味のある方に data-attention="1"（undo ${att[0]}・restart ${att[1]}）`, att.includes('1'), att);
          const before = s2.presses;
          await wait(p2, 450);   // うごかせないのカードも出した直後 400ms は押せない（誤タップ防止）
          await clickCmd(p2, 'undo'); await skipG(p2); await wait(p2, 100);
          const s3 = await gs(p2);
          check(`1手もどす(undo) で戻れる（presses ${before} → ${s3.presses}）。カードが閉じて phase play・stuck false`, s3.presses === before - 1 && s3.overlay === null && s3.phase === 'play' && s3.stuck === false, s3);
          // もう一度詰ませて、やりなおし → 確認カード
          await replayOps(p2, found);
          for (let i = 0; i < 40 && (await gs(p2)).overlay !== 'stuck'; i++) { await settleG(p2); await skipG(p2); await wait(p2, 100); }
          await wait(p2, 450);
          await clickCmd(p2, 'restart'); await wait(p2, 100);
          const cf = await overlayInfo(p2);
          check(`うごかせないのカードの「やりなおし」(restart) は確認カードへ（${cf.cmds.join(',')}）`, cf.shown && cf.cmds.includes('restartYes') && cf.cmds.includes('close'), cf);
        }
      }
      await c2.close();
      await ctx.close();
    },
  },
  {
    id: 'AW8', tier: 'full', title: 'あまいもの はやく：#fastBtn を押すと aria-pressed="true"・amai.fast が "1"・1 はこびの間が半分（実時間 3 秒あたりの t の増え方が 1.5 倍以上）。もう一度で "0"。再読み込みしても続く',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW8', { opts: { clock: false } });
      const s0 = await gs(page);
      check(`はじめは fast false・aria-pressed false（${await page.evaluate(() => document.querySelector('#fastBtn').getAttribute('aria-pressed'))}）`, s0.fast === false && (await page.evaluate(() => document.querySelector('#fastBtn').getAttribute('aria-pressed'))) === 'false', s0.fast);
      await setLevel(page, 25);
      const sol = await solutionOf(page);
      const normal = await driveFor(page, 3000, sol);
      // 手直し（2026-10-30）：1 はこびの間隔 500 → 120ms。3 秒で約 25 はこび（実測 23）。0.5 秒に戻すと 6 で落ちる
      check(`ふつうの速さ：3 秒で ${normal.dt} はこび（15〜30 を期待。0.12 秒に 1 はこび）`, normal.dt >= 15 && normal.dt <= 30, normal);
      await page.click('#fastBtn'); await sleep(100);
      const pr = await page.evaluate(() => document.querySelector('#fastBtn').getAttribute('aria-pressed'));
      check(`はやくを押すと aria-pressed "true"・getState().fast true・amai.fast が "1"（${pr}・${await stored(page, 'amai.fast')}）`, pr === 'true' && (await gs(page)).fast === true && (await stored(page, 'amai.fast')) === '1', pr);
      await setLevel(page, 25);
      const fast = await driveFor(page, 3000, sol);
      check(`はやく：3 秒で ${fast.dt} はこび（ふつうの ${normal.dt} の 1.5 倍以上）`, normal.dt > 0 && fast.dt >= normal.dt * 1.5, { normal: normal.dt, fast: fast.dt });
      await page.reload(); await sleep(400);
      const rl = await gs(page), pr2 = await page.evaluate(() => document.querySelector('#fastBtn').getAttribute('aria-pressed'));
      check(`再読み込みしても はやく のまま（fast ${rl.fast}・aria-pressed ${pr2}）`, rl.fast === true && pr2 === 'true', { rl: rl.fast, pr2 });
      await page.click('#fastBtn'); await sleep(100);
      check(`もう一度押すと戻る（aria-pressed ${await page.evaluate(() => document.querySelector('#fastBtn').getAttribute('aria-pressed'))}・amai.fast ${await stored(page, 'amai.fast')}）`, (await stored(page, 'amai.fast')) === '0' && (await gs(page)).fast === false, null);
      await ctx.close();
    },
  },
  {
    id: 'AW9', tier: 'full', title: 'あまいもの 中断：hidden で t が進まない・timers が増えない・paused、visible で続き。遊び方・ずかん・確認のカードの間も t が進まない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW9');
      await setLevel(page, 25);
      const sol = await solutionOf(page);
      await pressCol(page, sol[0]);
      await wait(page, 1600);
      const r0 = await gs(page);
      check(`動いている（押して 1.6 秒で t ${r0.t} ≥ 2）。これが動かないと中断の確認が意味を持たない`, r0.t >= 2 && r0.phase === 'play', r0);
      await setHidden(page, true); await wait(page, 100);
      const h1 = await gs(page);
      check(`hidden で paused true・phase paused（data-phase ${await phaseAttr(page)}）`, h1.paused === true && h1.phase === 'paused' && (await phaseAttr(page)) === 'paused', h1);
      await wait(page, 3000);
      const h2 = await gs(page);
      check(`隠れている間は進まない（3 秒後も t ${h1.t} → ${h2.t}・timers ${h1.timers} → ${h2.timers}）`, h2.t === h1.t && h2.timers <= h1.timers && h2.paused === true, { h1: h1.t, h2: h2.t, t1: h1.timers, t2: h2.timers });
      await setHidden(page, false); await wait(page, 1600);
      const h3 = await gs(page);
      check(`visible に戻ると続きから進む（t ${h2.t} → ${h3.t}）・paused false・phase play`, h3.t > h2.t && h3.paused === false && h3.phase === 'play', h3);
      // カードの間は進まない
      for (const [btn, ov, label] of [['#helpBtn', 'help', '遊び方'], ['#bookBtn', 'book', 'ずかん'], ['#restartBtn', 'confirm', 'やりなおしの確認']]) {
        await page.click(btn); await wait(page, 150);
        const a = await gs(page);
        await wait(page, 2000);
        const b = await gs(page);
        check(`${label}を開いている間は t が進まない（overlay ${a.overlay}・t ${a.t} → ${b.t}・timers ${a.timers} → ${b.timers}）`, a.overlay === ov && b.t === a.t && b.timers <= a.timers, { a: a.overlay, at: a.t, bt: b.t });
        await clickCmd(page, 'close'); await wait(page, 1600);
        const c = await gs(page);
        check(`${label}を閉じると続きから進む（t ${b.t} → ${c.t}）`, c.overlay === null && (c.t > b.t || c.stable), c);
      }
      await ctx.close();
    },
  },
  {
    id: 'AW10', tier: 'full', title: 'あまいもの キーボード：1〜4 で押せる・矢印でフォーカス・Enter で押す・U／Backspace で戻る・F で はやく・Z で ずかん・? で遊び方・M で音・R で確認・Esc で閉じる。カードが開いているとき数字キーで押せない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW10', { opts: { touch: false } });
      // 14 面（2026-11-05 に 13 → 14。背景をうめた絵で 13 面の 4 列目の手前が 1 個の箱になり、押すとすぐ運ばれてわくから消えるため）
      await setLevel(page, 14);
      const key = async (k) => { await page.keyboard.press(k); await wait(page, 60); };
      const col = () => page.evaluate(() => { const a = document.activeElement; return a && a.classList.contains('box') ? Number(a.dataset.col) : null; });
      const s0 = await gs(page);
      check(`14 面：4 つの列すべてに箱がある（${s0.cols.map((c) => c.length).join(',')}）`, s0.cols.every((c) => c.length > 0), s0.cols.map((c) => c.length));
      await key('1');
      const k1 = await gs(page);
      check(`1 キーで 1 列目の手前の箱が一番左のわくへ（presses ${k1.presses}・わく 0 の id ${k1.slots[0] && k1.slots[0].id}／期待 ${s0.cols[0][0].id}）`, k1.presses === 1 && k1.slots[0] && k1.slots[0].id === s0.cols[0][0].id, k1.slots);
      await key('4');
      const k4 = await gs(page);
      check(`4 キーで 4 列目の手前の箱が次のわくへ（presses ${k4.presses}・わく 1 の id ${k4.slots[1] && k4.slots[1].id}／期待 ${s0.cols[3][0].id}）`, k4.presses === 2 && k4.slots[1] && k4.slots[1].id === s0.cols[3][0].id, k4.slots);
      // 矢印
      await page.evaluate(() => document.querySelector('.box.front[data-col="0"]').focus());
      check('0 列目の手前の箱にフォーカスできる', (await col()) === 0, await col());
      await key('ArrowRight'); const r1 = await col();
      await key('ArrowLeft'); const r0 = await col();
      await key('ArrowLeft'); const rEdge = await col();
      check(`→ で 1 列目、← で 0 列目、はし（0 列目）で ← は動かない（${r1}・${r0}・${rEdge}）`, r1 === 1 && r0 === 0 && rEdge === 0, { r1, r0, rEdge });
      // 1・4 キーで押した後なので、箱の残っている一番右の列で止まる（ふつうは 3 列目。箱の無い列にはフォーカスしない）
      const lastCol = (await gs(page)).cols.reduce((m, c, i) => (c.length > 0 ? i : m), -1);
      await key('ArrowRight'); await key('ArrowRight'); await key('ArrowRight'); const e3 = await col();
      await key('ArrowRight'); const e3b = await col();
      check(`→ を続けると箱のある一番右の列（${lastCol} 列目）で止まる（${e3}・${e3b}）`, lastCol >= 2 && e3 === lastCol && e3b === lastCol, { e3, e3b, lastCol });
      // Enter
      await page.evaluate(() => document.querySelector('.box.front[data-col="2"]').focus());
      const pB = (await gs(page)).presses;
      await key('Enter');
      const en = await gs(page);
      check(`Enter でフォーカスのある 2 列目の箱が押せる（presses ${pB} → ${en.presses}）`, en.presses === pB + 1, en);
      // U で戻る・Backspace
      await key('u'); const u1 = await gs(page);
      check(`U で 1手もどす（presses ${en.presses} → ${u1.presses}）`, u1.presses === en.presses - 1, u1);
      await key('Backspace'); const u2 = await gs(page);
      check(`Backspace でも 1手もどす（presses ${u1.presses} → ${u2.presses}）`, u2.presses === u1.presses - 1, u2);
      // F・M
      await key('f');
      check(`F で はやく（aria-pressed ${await page.evaluate(() => document.querySelector('#fastBtn').getAttribute('aria-pressed'))}・fast ${(await gs(page)).fast}）`, (await gs(page)).fast === true && (await page.evaluate(() => document.querySelector('#fastBtn').getAttribute('aria-pressed'))) === 'true', null);
      await key('f');
      const m0 = await page.evaluate(() => document.querySelector('#soundBtn').getAttribute('aria-pressed'));
      await key('m');
      const m1 = await page.evaluate(() => document.querySelector('#soundBtn').getAttribute('aria-pressed'));
      check(`M で音のオン/オフ（aria-pressed ${m0} → ${m1}）`, m0 !== m1, { m0, m1 });
      await key('m');
      // Z・?・R・Esc
      const opened = {};
      for (const [k, ov] of [['z', 'book'], ['?', 'help'], ['r', 'confirm']]) {
        await key(k); opened[k] = (await gs(page)).overlay;
        if (k === 'z' || k === '?') { const before = (await gs(page)).presses; await key('1'); opened[k + 'num'] = (await gs(page)).presses === before; }
        await key('Escape'); opened[k + 'esc'] = (await gs(page)).overlay;
        void ov;
      }
      check(`Z でずかん（${opened.z}）・? で遊び方（${opened['?']}）・R で確認（${opened.r}）が開き、Esc で閉じる（${opened.zesc}・${opened['?esc']}・${opened.resc}）`,
        opened.z === 'book' && opened['?'] === 'help' && opened.r === 'confirm' && opened.zesc === null && opened['?esc'] === null && opened.resc === null, opened);
      check('カード（ずかん・遊び方）が開いているとき、数字キーで箱は押せない', opened.znum === true && opened['?num'] === true, opened);
      await ctx.close();
    },
  },
  {
    id: 'AW11', tier: 'full', flaky: { why: '音を実時間で待つ。WebKit の画面ありで時間切れになる（T-39）' }, audio: true, title: 'あまいもの 効果音：place・nest・empty・clear が起きた順に鳴り、実際に音の部品が動く。使う音の名前がすべて sfx.js の amai の表にある。♪でオフにすると鳴らない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW11', { opts: { initScript: SFX_SPY, touch: false, reducedMotion: 'reduce' } });
      const names = await page.evaluate(() => YubiSfx.create('amai').names);
      const want = ['place', 'nest', 'empty', 'clear', 'open', 'thaw', 'deny', 'undo', 'stuck', 'start', 'best', 'toggle'];
      check(`sfx.js の "amai" に契約の音名 ${want.length} 個がある`, want.every((n) => names.includes(n)), want.filter((n) => !names.includes(n)));
      const sol = await solutionOf(page);
      // 最初の 1 箱だけ本物のクリック（音の準備 unlock を通す）、あとは API で、落ち着くまで待ちながら
      await page.click(`.box.front[data-col="${sol[0]}"]`);
      await playOut(page); await sleep(600);
      for (const c of sol.slice(1)) {
        await pressCol(page, c);
        await playOut(page); await sleep(300);
      }
      for (let i = 0; i < 60 && (await gs(page)).overlay !== 'clear'; i++) { await sleep(40); await wait(page, 100); }
      await sleep(400);
      const s = await gs(page);
      const pl = await plays(page), seq = pl.map((p) => p.n);
      const first = (n) => seq.indexOf(n), last = (n) => seq.lastIndexOf(n);
      const cnt = (n) => seq.filter((x) => x === n).length;
      check(`クリアまで進んだ（overlay ${s.overlay}）`, s.overlay === 'clear', s);
      check(`鳴った順：place → nest → empty、最後に clear（${seq.filter((n, i) => n !== seq[i - 1]).slice(0, 12).join(',')}…）`,
        first('place') >= 0 && first('place') < first('nest') && first('nest') < first('empty') && last('empty') < last('clear') && first('clear') >= 0, seq.slice(0, 30));
      check(`place は箱の数（${cnt('place')}／${sol.length}）、empty は箱の数（${cnt('empty')}）、clear は 1 回（${cnt('clear')}）、nest は 1 回以上（${cnt('nest')}）`,
        cnt('place') === sol.length && cnt('empty') === sol.length && cnt('clear') === 1 && cnt('nest') >= sol.length, { place: cnt('place'), empty: cnt('empty'), clear: cnt('clear'), nest: cnt('nest') });
      const unknown = pl.filter((p) => !p.known);
      check('どの呼び出しも sfx.js の amai の表にある音の名前', pl.length > 0 && unknown.length === 0, unknown.slice(0, 5));
      const silent = ['place', 'empty', 'clear'].filter((n) => !pl.some((p) => p.n === n && p.d > 0));
      const nestOk = pl.some((p) => p.n === 'nest' && p.d > 0);
      check(`place・empty・clear・nest が実際に音の部品を start した（鳴らなかった：${silent.join(',') || 'なし'}・nest ${nestOk}）`, silent.length === 0 && nestOk, { silent, nestOk });
      // 音をオフ（クリアのカードが ♪ を覆っているので、先に 2 面へ進めてから押す）
      await setLevel(page, 2);
      await page.click('#soundBtn'); await wait(page, 100);
      const pressed = await page.evaluate(() => document.querySelector('#soundBtn').getAttribute('aria-pressed'));
      const st0 = await page.evaluate(() => window.__starts);
      const sol2 = await solutionOf(page);
      await pressCol(page, sol2[0]); await playOut(page); await sleep(300);
      const st1 = await page.evaluate(() => window.__starts);
      check(`♪でオフ（aria-pressed ${pressed}）にすると、運んでも音が鳴らない（start ${st1 - st0}）`, pressed === 'false' && st1 - st0 === 0, { st0, st1, pressed });
      await ctx.close();
    },
  },
  {
    id: 'AW12', tier: 'full', title: 'あまいもの 色覚：手前・奥・わくの箱に data-mark、色ごとに印がちがい AmaiLogic.COLORS と同じ、aria-label に色の名前と印。ふたの箱は DOM に色・印・数を出さない',
    async run({ browser, check, root }) {
      const LG = loadLogic(root);
      const { ctx, page } = await openG(browser, 'AW12');
      const colors = LG.COLORS;
      check(`COLORS が 12 色で、印がすべてちがう（${colors.map((c) => c.mark).join(',')}）`, colors.length === 12 && new Set(colors.map((c) => c.mark)).size === 12, colors.map((c) => c.mark));
      const seen = new Map(), bad = [];
      let boxes = 0;
      for (const lv of [1, 13, 25, 37, 48]) {
        await setLevel(page, lv);
        // 序盤の数手を進めて、わくにも箱を入れる
        const sol = await solutionOf(page);
        for (let i = 0; i < Math.min(3, sol.length); i++) { await settleG(page); await pressCol(page, sol[i]); await skipG(page); }
        const dom = await domBoard(page);
        for (const c of dom.cols) for (const x of [...c.front.map((b) => ({ ...b, isFront: true })), ...c.back]) {
          if (x.lid === '1') continue;
          boxes++;
          const k = Number(x.color), want = colors[k];
          if (!want) { bad.push(`${lv}: 色 ${x.color} が COLORS に無い`); continue; }
          if (x.mark !== want.mark) bad.push(`${lv}: 色 ${k} の印 ${x.mark}（期待 ${want.mark}）`);
          seen.set(k, x.mark);
          // 奥の箱は見るだけ（aria-hidden。契約 §3.4）なので、aria-label は手前の箱だけで見る
          if (x.isFront && (!x.label.includes(want.name) || !/[（(].+[）)]/.test(x.label))) bad.push(`${lv}: aria-label「${x.label}」に色の名前「${want.name}」と（印）が無い`);
        }
        for (const sl of dom.slots) if (sl.color !== '') { const k = Number(sl.color); if (!sl.sr.includes(colors[k].name)) bad.push(`${lv}: わく ${sl.i} の説明「${sl.sr}」に色の名前が無い`); }
      }
      check(`手前・奥・わくの箱（${boxes} 個）の印と aria-label が COLORS と一致（色 ${[...seen.keys()].sort().join(',')}）`, bad.length === 0 && boxes > 0 && seen.size >= 5, bad.slice(0, 5));
      check('見えた色ごとに印がちがう', new Set([...seen.values()]).size === seen.size, [...seen]);
      // ふたの箱（奥に見える）は色・印・数を DOM に出さない
      let lid = null;
      for (const lv of [9, 13, 19, 25, 31, 37, 43]) {
        await setLevel(page, lv);
        const sol = await solutionOf(page);
        for (let i = 0; i <= Math.min(12, sol.length) && !lid; i++) {
          const l = await page.evaluate(() => { const e = document.querySelector('.box[data-lid="1"]'); return e ? { html: e.outerHTML, id: e.dataset.id, color: e.dataset.color, mark: e.dataset.mark, count: e.dataset.count, label: e.getAttribute('aria-label') || '', text: e.textContent.replace(/\s+/g, ''), front: e.classList.contains('front') } : null; });
          if (l) { lid = { lv, ...l }; break; }
          if (i < sol.length) { await settleG(page); await pressCol(page, sol[i]); await skipG(page); }
        }
        if (lid) break;
      }
      check(`ふたの箱が見つかる（${lid ? `${lid.lv} 面` : 'なし'}）`, !!lid, lid);
      if (lid) {
        const L = await lg(page);
        const real = L.cols.flat().find((b) => String(b.id) === lid.id);
        const names = colors.map((c) => c.name), marks = colors.map((c) => c.mark);
        const leak = [...names, ...marks].filter((w) => lid.html.includes(w));
        check(`ふたの箱（id ${lid.id}）：data-color・data-mark・data-count が空、aria-label は手前なら「ふた」・奥（aria-hidden）なら無し、文字に数字が無い、HTML に色の名前・印の名前が無い（漏れ：${leak.join(',') || 'なし'}）`,
          lid.color === '' && lid.mark === '' && lid.count === '' && (lid.front ? /ふた/.test(lid.label) : lid.label === '') && !/\d/.test(lid.text) && leak.length === 0 && !!real && real.lid === true, lid);
      }
      await ctx.close();
    },
  },
  {
    id: 'AW13', tier: 'full', title: 'あまいもの 動きを減らす：reducedMotion: reduce で calm が true、押したあとの絵が 0.5 秒以内に終わる（busy が false）。通常は calm false',
    async run({ browser, check }) {
      const normal = await openG(browser, 'AW13 通常', { opts: { clock: false } });
      check('通常は calm false', (await gs(normal.page)).calm === false, await gs(normal.page));
      await normal.ctx.close();
      const { ctx, page } = await openG(browser, 'AW13 calm', { opts: { clock: false, reducedMotion: 'reduce' } });
      const s0 = await gs(page);
      check('reducedMotion: reduce で calm true', s0.calm === true, s0);
      await sleep(900);
      const ch0 = await hintText(page);
      check(`動きを減らす設定の案内「うごきを へらす」が 1 面の始めに出る（${ch0}。v84 レビュー L-4）`, /うごきを へらす/.test(ch0 || ''), ch0);
      const sol = await solutionOf(page);
      const ms = await page.evaluate((c) => new Promise((ok) => {
        const g = window.AmaiGame, a = performance.now();
        g.press(c);
        const tick = () => { const s = g.getState(); if (!s.busy) ok(performance.now() - a); else if (performance.now() - a > 4000) ok(9999); else requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      }), sol[0]);
      const s1 = await gs(page);
      check(`押したあとの絵が 0.15 秒ほどで終わる（${Math.round(ms)}ms。計測の余裕を見て 500ms 未満）・箱が入った（presses ${s1.presses}）`, ms < 500 && s1.presses === 1, ms);
      await settleG(page); await skipG(page); await sleep(300);
      const anim = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
      const ants = (await gs(page)).ants;
      check(`落ち着いた後に動き続けるアニメーションがなく（${anim} 個）、ありんこが歩いていない（ants ${ants}）`, anim === 0 && ants === 0, { anim, ants });
      await ctx.close();
    },
  },
  {
    id: 'AW14', tier: 'full', title: 'あまいもの オフライン：sw.js の APP_FILES に games/amai/* がすべて入り（無ければ不合格）、接続を切っても開いて遊べ、部品は Service Worker から読まれ、メニューに戻れる',
    async run({ browser, check, srv, root }) {
      const info = swInfo(root);
      const dir = path.join(root, 'games/amai');
      const actual = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile()) : [];
      const required = ['index.html', 'pictures-a.js', 'pictures-b.js', 'pictures-c.js', 'pictures-d.js', 'pictures-e.js', 'pictures-f.js', 'pictures-g.js', 'pictures-h.js', 'logic.js', 'render.js', 'input.js', 'main.js', 'count-worker.js'];
      const want = ['./games/amai/', ...required.map((f) => `./games/amai/${f}`), ...actual.map((f) => `./games/amai/${f}`)];
      const uniq = [...new Set(want)];
      const missing = uniq.filter((f) => !info.files.includes(f));
      check(`sw.js の APP_FILES に games/amai/ の ${uniq.length} 件がすべてある（足りない：${missing.join(' / ') || 'なし'}）`, missing.length === 0 && required.every((f) => actual.includes(f)), { missing, actual });
      const exist = uniq.filter((f) => !f.endsWith('/')).filter((f) => !fs.existsSync(path.join(root, f)));
      check('APP_FILES に足すファイルが実際にある', exist.length === 0, exist);
      if (missing.length || exist.length) return;
      srv.reset();
      const { ctx, page } = await newPage(browser, custom(390, 844, null, 'iPhone 13'), 'AW14', { sw: true, allowNetErrors: true });
      await page.goto(BASE);
      const ok = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]));
      if (!ok) throw new Error('Service Worker が 8 秒以内に有効にならない（事前キャッシュの install 失敗の可能性）');
      if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload(); await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 }); }
      await page.evaluate(() => localStorage.setItem('amai.help', '1'));
      await sleep(200);
      await srv.ctl('offline=1');
      const resp = [];
      page.on('response', (r) => { if (/\/games\/amai\/|\/common\/sfx\.js/.test(r.url())) resp.push({ f: r.url().split('/').slice(-2).join('/'), status: r.status(), sw: r.fromServiceWorker() }); });
      await page.goto(AM, { timeout: 10000 }); await sleep(500);
      const libs = await page.evaluate(() => ({ L: typeof window.AmaiLogic?.step, R: typeof window.AmaiRender?.create, I: typeof window.AmaiInput?.attach, P: typeof window.AmaiPictures?.add, Y: typeof window.YubiSfx?.create, G: typeof window.AmaiGame?.getState }));
      check('オフラインで開き、AmaiLogic・AmaiRender・AmaiInput・AmaiPictures・YubiSfx・AmaiGame が使える', Object.values(libs).every((x) => x === 'function'), libs);
      const js = ['pictures-a.js', 'pictures-b.js', 'pictures-c.js', 'pictures-d.js', 'pictures-e.js', 'pictures-f.js', 'pictures-g.js', 'pictures-h.js', 'logic.js', 'render.js', 'input.js', 'main.js', 'common/sfx.js'].map((f) => ({ f, hit: resp.find((r) => r.f.endsWith(f)) }));
      check('pictures-a.js〜pictures-h.js（8 ファイル）・logic.js・render.js・input.js・main.js・sfx.js を Service Worker から 200 で読んだ', js.every((x) => x.hit && x.hit.sw && x.hit.status === 200), { js, resp });
      if (libs.G === 'function') {
        const sol = await page.evaluate(() => window.AmaiGame.solution());
        await page.evaluate((m) => { for (const c of m.slice(0, 2)) { window.AmaiGame.settle(); window.AmaiGame.press(c); window.AmaiGame.skip(); } }, sol);
        const s = await gs(page);
        check(`オフラインで遊べる（2 箱出せた。presses ${s.presses}）`, s.presses === 2, s);
        // 数える Worker（count-worker.js。2026-11-26・§1.14 N11）もオフラインで読めて、Worker で数える
        let w = null;
        for (let i = 0; i < 100; i++) { w = await gs(page); if (w.paths.state !== 'counting') break; await sleep(100); }
        check(`オフラインでも Worker（count-worker.js）で数える（${w.counter}・${J(w.paths)}）`, w.counter === 'worker' && w.paths.state !== 'counting' && w.paths.n !== null, w.paths);
      }
      await page.click('a#back'); await page.waitForURL(BASE, { timeout: 5000 }).catch(() => {});
      check('オフラインのまま、メニューに戻れる', page.url() === BASE && await page.locator('a.game').count() >= 2, page.url());
      await srv.ctl('offline=0');
      await ctx.close();
    },
  },
  {
    id: 'AW15', tier: 'full', cdp: CDP, title: 'あまいもの タッチ：#grid・#slots・#tools・#picBox のダブルタップで拡大しない（dblclick・gesture・2 回目の touchend を止める）',
    async run({ browser, check }) {
      const TE_SPY = () => { window.__te = []; window.addEventListener('touchend', (e) => window.__te.push({ p: e.defaultPrevented })); };
      const { ctx, page } = await newPage(browser, custom(390, 664, null, 'iPhone 13 Safari'), 'AW15', { device: 'iPhone 13', initScript: TE_SPY, clock: true });
      await gotoG(page);
      const t = await touch(ctx, page);
      for (const sel of ['#grid', '#slots', '#tools', '#picBox']) {
        const g = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          const d = el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
          const gsv = ['gesturestart', 'gesturechange'].map((n) => el.dispatchEvent(new Event(n, { bubbles: true, cancelable: true })));
          return { dbl: !d, gesture: gsv.every((x) => !x), ta: getComputedStyle(document.body).touchAction };
        }, sel);
        check(`${sel}：dblclick・gesturestart/change を止め、touch-action ${g.ta}（manipulation か none）`, g.dbl && g.gesture && /manipulation|none/.test(g.ta), g);
        await page.evaluate(() => window.__te.splice(0));
        await t.doubleTap(sel); await wait(page, 300);
        const ev = await page.evaluate(() => window.__te.splice(0));
        const sc = await page.evaluate(() => window.visualViewport.scale);
        check(`${sel}：素早い 2 回タップで 2 回目の touchend が止められ（${ev.map((e) => e.p).join(',')}）、拡大しない（scale ${sc}）`, ev.length === 2 && ev[1].p === true && sc === 1, { ev, sc });
      }
      await ctx.close();
    },
  },
  {
    id: 'AW16', tier: 'full', title: 'あまいもの メニュー：カードの名前が AmaiLogic.NAME と一致し、amai.best 3 で「3 めん クリア」、ずかん 2 枚で「ずかん 2」、壊れた値で出ない',
    async run({ browser, check, root }) {
      const LG = loadLogic(root);
      const ids = LG.PICTURE_ORDER.slice(0, 2).map((p) => p.id);
      const { ctx, page } = await newPage(browser, STD_V(), 'AW16', { clock: true });
      const card = () => page.evaluate(() => {
        const a = document.querySelector('a.game[href="games/amai/"]');
        if (!a) return null;
        const b = a.querySelector('.best b');
        const q = a.getBoundingClientRect(), cv = a.querySelector('canvas.art');
        return { name: a.querySelector('.name')?.textContent.trim(), best: b?.textContent.trim(), bestAll: a.querySelector('.best')?.textContent.replace(/\s+/g, ' ').trim(), none: b?.classList.contains('none'), aria: a.getAttribute('aria-label'), w: q.width, h: q.height, right: q.right, iw: innerWidth, hs: document.documentElement.scrollWidth > innerWidth, art: !!cv && cv.width > 0 };
      });
      await seed(page, {});
      await page.goto(BASE); await wait(page, 200);
      const c0 = await card();
      check(`メニューにあまいものあつめのカードがあり、名前（${c0 && c0.name}）が AmaiLogic.NAME（${LG.NAME}）と一致し、44px 以上で絵がある`, !!c0 && c0.name === LG.NAME && c0.h >= 44 && c0.art, c0);
      check(`記録が無いときは「めん クリア」「ずかん」が出ない（${c0 && c0.bestAll}）`, c0 && !/めん クリア|ずかん/.test(c0.bestAll || ''), c0);
      await seed(page, { 'amai.best': '3' });
      await page.goto(BASE); await wait(page, 200);
      const c3 = await card();
      check(`amai.best が 3 なら「3 めん クリア」（${c3 && c3.bestAll}）、aria-label にも出る`, c3 && /3 めん クリア/.test(c3.bestAll) && /3 めん クリア/.test(c3.aria), c3);
      await seed(page, { 'amai.best': '3', 'amai.book': J({ v: 1, got: { [ids[0]]: 1, [ids[1]]: 4 } }) });
      await page.goto(BASE); await wait(page, 200);
      const cb = await card();
      check(`ずかんに 2 枚なら「3 めん クリア」に「ずかん 2」が付く（${cb && cb.bestAll}）`, cb && /3 めん クリア/.test(cb.bestAll) && /ずかん\s*2/.test(cb.bestAll), cb);
      // 描き直す前の古い id（sakura・kinoko …）は amai.book に残っていても数えない（ずかんの「M / 250」と同じ。計画書 amai-redraw.md §7.1）
      const menuSrc = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
      const mIds = (() => { const m = /const AMAI_IDS = \[([\s\S]*?)\];/.exec(menuSrc); return m ? [...m[1].matchAll(/"([a-z]+)"/g)].map((x) => x[1]) : null; })();
      check(`メニューの AMAI_IDS（${mIds && mIds.length} 枚・350 枚）が logic.js の PICTURE_ORDER の id と同じ並び`, !!mIds && mIds.length === 350 && J(mIds) === J(LG.PICTURE_ORDER.map((p) => p.id)), mIds);
      await seed(page, { 'amai.best': '30', 'amai.book': J({ v: 1, got: { sakura: 3, kinoko: 1, kanransha: 9, [ids[0]]: 1, [ids[1]]: 2 } }) });
      await page.goto(BASE); await wait(page, 200);
      const co = await card();
      check(`古い id が 3 枚・新しい絵が 2 枚のずかんなら「ずかん 2」（${co && co.bestAll}）`, co && /30 めん クリア/.test(co.bestAll) && /ずかん\s*2(?!\d)/.test(co.bestAll), co);
      const oldOnly = J({ v: 1, got: { sakura: 3, kinoko: 1 } });
      await seed(page, { 'amai.best': '30', 'amai.book': oldOnly });
      await page.goto(BASE); await wait(page, 200);
      const co2 = await card();
      check(`古い id だけのずかんなら「ずかん」を出さない（${co2 && co2.bestAll}）・amai.book は消さない`, co2 && /30 めん クリア/.test(co2.bestAll) && !/ずかん/.test(co2.bestAll) && (await stored(page, 'amai.book')) === oldOnly, co2);
      const bad = [];
      for (const [best, book] of [['abc', '{not json'], ['-1', 'null'], ['1.5', '[]'], ['', '{"v":1,"got":5}'], ['0', '{"v":1,"got":{"x":"y"}}'], ['NaN', ''], ['Infinity', '{}'], ['1e400', '{"v":1,"got":[]}'], ['{}', '{"v":9}'], ['9007199254740992', '{"v":1,"got":{"zzz":1}}']]) {
        await seed(page, { 'amai.best': best, 'amai.book': book });
        await page.goto(BASE); await wait(page, 150);
        const c = await card();
        if (!c || /めん クリア|ずかん\s*[1-9]/.test(c.bestAll || '')) bad.push(`${best} / ${book}: ${c && c.bestAll}`);
      }
      check('壊れた値・0（abc・負・小数・空・NaN・Infinity・1e400・{}・2^53 と壊れたずかん）では記録を出さず、メニューが落ちない', bad.length === 0, bad);
      await seed(page, { 'amai.best': MAX16 });
      await page.goto(BASE); await wait(page, 150);
      const cm = await card();
      check(`16 桁の記録（${cm && cm.bestAll}）でもカードが画面からはみ出さない`, cm && cm.right <= cm.iw + 0.5 && !cm.hs, cm);
      check('メニューのあまいものあつめのカードを押すとゲームが開く', await (async () => { await page.click('a.game[href="games/amai/"]'); await page.waitForURL('**/games/amai/', { timeout: 5000 }).catch(() => {}); return page.url() === AM; })(), page.url());
      await ctx.close();
    },
  },
  {
    id: 'AW17', tier: 'full', title: 'あまいもの ずかん：クリアした絵は色つきの小さな絵と名前と回数、まだの絵は「？？？」、上に「M / 350」・季節の札・350 枚がスクロールで全部見えて「とじる」がいつも押せる。開いている間 t は進まず、閉じると続き',
    async run({ browser, check, root }) {
      const LG = loadLogic(root);
      const order = LG.PICTURE_ORDER, total = order.length;
      const names = order.map((p) => LG.pictureById(p.id, false).name);
      const got = { [order[0].id]: 1, [order[2].id]: 3 };
      for (const v of [view('SE', 'p', 'app'), view('SE', 'l', 'app'), view('iPad', 'p', 'app')]) {
        const { ctx, page } = await openG(browser, `AW17 ${v.label}`, { v, extra: { 'amai.book': J({ v: 1, got }) } });
        await page.click('#bookBtn'); await wait(page, 200);
        const o = await overlayInfo(page);
        check(`${v.label}：ずかんのカードが開く（close がある。${o.cmds.join(',')}）`, o.shown && o.cmds.includes('close') && (await gs(page)).overlay === 'book', o);
        const text = o.text;
        const notYet = (text.match(/？？？/g) || []).length;
        check(`${v.label}：「2 / ${total}」、クリアした絵の名前（${names[0]}・${names[2]}）と「1 かい」「3 かい」、まだの絵は「？？？」が ${total - 2} 個（${notYet}）`,
          new RegExp(`2\\s*/\\s*${total}`).test(text) && text.includes(names[0]) && text.includes(names[2]) && /1\s*かい/.test(text) && /3\s*かい/.test(text) && notYet === total - 2, { text: text.slice(0, 200), notYet });
        // 季節の札：3〜48 面を場面の絵に描き直し、季節は うみべ＝なつ・ゆきやま＝ふゆ だけになった（計画書 amai-redraw.md §4）。101〜150 面で はなばたけ＝はる が増えた（151〜250 面の まち・ゆうえんち・ほしぞら は季節なし）
        const seasonsIn = [...new Set(order.map((p) => LG.pictureById(p.id, false).season).filter(Boolean))];
        const SW = { haru: 'はる', natsu: 'なつ', aki: 'あき', fuyu: 'ふゆ' };
        check(`${v.label}：まだの絵の名前は出ない（例：${names[10]}）・季節の札（${seasonsIn.map((x) => SW[x]).join('・')}）が出る`, !text.includes(names[10]) && seasonsIn.length >= 2 && seasonsIn.every((x) => text.includes(SW[x])), text.slice(0, 160));
        const sc = await page.evaluate(() => {
          const card = document.querySelector('#card'), ov = document.querySelector('#overlay');
          const els = [ov, card, ...card.querySelectorAll('*')];
          const sc = els.find((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY));
          const imgs = card.querySelectorAll('canvas, img, svg').length;
          const reach = () => { const b = card.querySelector('[data-cmd="close"]'); if (!b) return false; const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width >= 43.5 && r.height >= 43.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5 && !!t && (t === b || b.contains(t)); };
          const r0 = reach(); let r1 = r0;
          if (sc) { sc.scrollTop = sc.scrollHeight; r1 = reach(); sc.scrollTop = 0; }
          // 大きな画面（iPad 縦）で全部が収まるならスクロールは要らない：最後の小さな絵が画面内に見えていればよい
          const all = card.querySelectorAll('canvas, img, svg'), last = all[all.length - 1];
          const lr = last ? last.getBoundingClientRect() : null;
          const fits = !sc && !!lr && lr.top >= 0 && lr.bottom <= innerHeight + 0.5;
          return { scrolls: !!sc, fits, imgs, top: r0, bottom: r1 };
        });
        check(`${v.label}：${total} 枚はカードの中をスクロールできるか全部が画面に収まり（${sc.scrolls}・${sc.fits}）、「とじる」が上でも一番下までスクロールしても画面内で押せる（${sc.top}・${sc.bottom}）、小さな絵が ${sc.imgs} 個`, (sc.scrolls || sc.fits) && sc.top && sc.bottom && sc.imgs >= total, sc);
        await ctx.close();
      }
      // 開いている間は t が進まない
      const { ctx, page } = await openG(browser, 'AW17 進行');
      await setLevel(page, 25);
      const sol = await solutionOf(page);
      await pressCol(page, sol[0]); await wait(page, 1600);
      await page.click('#bookBtn'); await wait(page, 150);
      const a = await gs(page); await wait(page, 2000); const b = await gs(page);
      check(`ずかんを開いている間は t が進まない（${a.t} → ${b.t}）`, a.overlay === 'book' && a.t >= 1 && b.t === a.t, { a: a.t, b: b.t });
      await clickCmd(page, 'close'); await wait(page, 1600);
      const c = await gs(page);
      check(`閉じると続きから進む（t ${b.t} → ${c.t}）`, c.overlay === null && c.t > b.t, c);
      // クリアするとずかんに入って回数が増える
      await gotoG(page, { 'amai.save': null, 'amai.book': J({ v: 1, got: { [order[0].id]: 1 } }) });
      const s2 = await gs(page); check(`ベストも途中も無く 1 面の絵だけクリア済みなら、続きの 2 面から始まる（v108。${s2.level}）`, s2.level === 2, s2.level);
      await page.evaluate(() => window.AmaiGame.setLevel(1));
      await solveToClear(page);
      const bk = JSON.parse((await stored(page, 'amai.book')) || '{}');
      check(`1 面をクリアすると、ほかの絵を消さずに ${order[0].id} の回数が 2 になる（${J(bk)}）`, bk.got && bk.got[order[0].id] === 2, bk);
      await ctx.close();
    },
  },
  {
    id: 'AW18', tier: 'full', title: 'あまいもの 古いページから書き戻さない（契約 §4.4・X-20）：bfcache から戻ったとき・裏にいる間に別のタブが amai.save を書いたとき、古い面・手を書き戻さず開き直して今の保存から続ける。変わっていなければ開き直さない。storage イベントが届かないまま閉じても書き戻さない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW18');
      const mk = (lv) => page.evaluate((n) => { const L = window.AmaiLogic; return L.makeSave(n, L.pickPicture(n, L.validateBook(null)), [], 0); }, lv);
      const fp = (raw) => { try { const s = JSON.parse(raw); return `${s.level}:${(s.presses || []).length}`; } catch { return 'ERR'; } };
      const hiddenWrite = (p) => p.evaluate(() => { const G = window.AmaiGame, s = G.solution(); G.press(s ? s[0] : 0); });
      const r = await x20Run(page, ctx, { key: 'amai.save', newer: [await mk(7), await mk(12), await mk(15), await mk(18)], fp, hiddenWrite });
      check(`あまいものあつめ：${x20Text(r)}`, r.ok, r);
      await ctx.close();
    },
  },
  {
    id: 'AW19', tier: 'full', title: 'あまいもの 性能：48 面（大きい絵の面のひとつ）を はやくで 10 秒動かし、ありんこの数が 48 以下、絵の描き直しが消えたマスの数と同じくらい（全体を毎回描き直していない）、落ち着いた後は rAF が止まる',
    async run({ browser, check }) {
      const RAF = () => { window.__raf = 0; const r = window.requestAnimationFrame; window.requestAnimationFrame = function (f) { window.__raf++; return r.call(this, f); }; };
      const { ctx, page } = await openG(browser, 'AW19', { opts: { clock: false, initScript: RAF }, extra: { 'amai.fast': '1' } });
      await setLevel(page, 48);
      const s0 = await gs(page);
      check(`48 面・はやく（level ${s0.level}・fast ${s0.fast}・絵の角砂糖 ${s0.total} 個）`, s0.level === 48 && s0.fast === true && s0.total >= 300, s0);
      const sol = await solutionOf(page);
      const st0 = await page.evaluate(() => window.AmaiGame.getState().left);
      const redraws0 = ((await gs(page)).stats || {}).redraws ?? 0;
      const run = await driveFor(page, 10000, sol);
      const s1 = await gs(page);
      const removed = st0 - s1.left;
      check(`10 秒で ${run.dt} はこび進み、角砂糖が ${removed} 個消えた（動いていないと測れない）`, run.dt > 20 && removed > 0, { dt: run.dt, removed });
      check(`ありんこの数は 48 以下（最大 ${run.maxAnts}・いま ${s1.ants}）`, run.maxAnts <= 48 && s1.ants <= 48, { max: run.maxAnts, now: s1.ants });
      // 描画の統計（契約 §3.8 の render.stats()）は getState().stats に入っている前提（契約 §3.6 には書かれていない。本体ができたら PM に確かめる）
      const stat = await page.evaluate(() => { const s = window.AmaiGame.getState(); return s.stats || s.render || null; });
      if (stat && typeof stat.redraws === 'number') {
        const dRedraw = stat.redraws - (redraws0 || 0);
        check(`絵の描き直し ${dRedraw} 回が、消えたマス ${removed} 個の 1.5 倍＋5 以下（全体を毎回描き直していない）`, dRedraw <= removed * 1.5 + 5, { dRedraw, removed, stat });
      } else {
        check('描画の統計（getState().stats.redraws。契約 §3.8 の stats()）が読める', false, { keys: Object.keys(await gs(page)), hint: 'getState() に stats: render.stats() を入れるか、契約に公開の窓口を足す（PM に報告）' });
      }
      // 落ち着いた後は rAF が止まる
      await settleG(page); await skipG(page); await sleep(800);
      const s2 = await gs(page);
      const rafA = await page.evaluate(() => window.__raf);
      await sleep(1000);
      const rafB = await page.evaluate(() => window.__raf);
      check(`落ち着いた後（stable ${s2.stable}・overlay ${s2.overlay}・ants ${s2.ants}）は rAF がほとんど回らない（1 秒で ${rafB - rafA} 回。5 回以下）`, (s2.stable || s2.overlay !== null) && s2.ants === 0 && rafB - rafA <= 5, { rafA, rafB, s2: { stable: s2.stable, overlay: s2.overlay, ants: s2.ants } });
      await ctx.close();
    },
  },
  {
    id: 'AW20', tier: 'full', title: 'あまいもの 仕掛け：ふたの箱は手前に来るまで DOM に色が無く、来たら開く（音 open）。こおりの手前の箱を押すと #hint に「こおって いるよ」・音 deny・わくに入らない。ほかを押すと残りが減り、0 でとける（音 thaw）',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW20', { opts: { initScript: SFX_SPY } });
      // ---- ふた ----
      let found = null;
      for (const lv of [12, 11, 10, 9, 13, 14, 25]) {
        await setLevel(page, lv);
        const s = await lg(page);
        const hit = s.cols.map((c, ci) => ({ col: ci, idx: c.findIndex((b, i) => i > 0 && b.lid) })).find((h) => h.idx > 0);
        if (hit) { found = { lv, col: hit.col, idx: hit.idx, box: s.cols[hit.col][hit.idx] }; break; }
      }
      check(`ふたの箱のある面が見つかる（${found ? `${found.lv} 面・列 ${found.col}・${found.idx} 番目` : 'なし'}）`, !!found, found);
      if (found) {
        const X = String(found.box.id);
        if (found.idx <= 2) {
          const back = await page.evaluate((id) => { const e = document.querySelector(`.box[data-id="${id}"]`); return e ? { lid: e.dataset.lid, color: e.dataset.color, count: e.dataset.count, mark: e.dataset.mark, cls: e.className } : null; }, X);
          check(`奥のふたの箱（id ${X}）は data-lid "1"・色・印・数が空（DOM から答えが見えない）`, back && back.lid === '1' && back.color === '' && back.count === '' && back.mark === '', back);
        }
        const sol = await solutionOf(page);
        await page.evaluate(() => window.__plays.splice(0));
        let front = null;
        for (let i = 0; i < sol.length; i++) {
          await settleG(page); await pressCol(page, sol[i]); await skipG(page);
          const s = await lg(page);
          if (s.cols[found.col][0] && String(s.cols[found.col][0].id) === X) { front = s; break; }
        }
        check('解の順に押していくと、ふたの箱が手前に来る', !!front, null);
        if (front) {
          await wait(page, 200);
          const d = await page.evaluate((id) => { const e = document.querySelector(`.box.front[data-id="${id}"]`); return e ? { lid: e.dataset.lid, color: e.dataset.color, count: e.dataset.count, mark: e.dataset.mark } : null; }, X);
          const pl = (await plays(page)).map((p) => p.n);
          check(`手前に来たら開く：data-lid "0"・色 ${found.box.color}・数 ${found.box.count} が見える（${J(d)}）、音 open が鳴る（${pl.filter((n) => n === 'open').length} 回）`,
            d && d.lid === '0' && d.color === String(found.box.color) && d.count === String(found.box.count) && d.mark !== '' && pl.includes('open'), { d, pl });
        }
      }
      // ---- こおり ----
      await setLevel(page, 19);
      const base = await lg(page);
      for (const c of base.cols) for (const b of c) { b.ice = 0; b.lid = false; }
      base.cols[0][0].ice = base.presses + 3;
      const okSet = await page.evaluate((s) => window.AmaiGame.setState(s), base);
      check('こおりの手前の箱（残り 3）の局面を setState で入れられる', okSet === true, okSet);
      await wait(page, 150);
      const iceOf = () => page.evaluate(() => document.querySelector('.box.front[data-col="0"]')?.dataset.ice ?? null);
      check(`こおりの手前の箱の data-ice が "3"（${await iceOf()}）、aria-label に「こおり」「あと 3」`, (await iceOf()) === '3' && await page.evaluate(() => /こおり/.test(document.querySelector('.box.front[data-col="0"]').getAttribute('aria-label')) && /3/.test(document.querySelector('.box.front[data-col="0"]').getAttribute('aria-label'))), null);
      await page.evaluate(() => window.__plays.splice(0));
      await page.click('.box.front[data-col="0"]'); await wait(page, 150);
      const dn = await gs(page), hint = await hintText(page), pl1 = (await plays(page)).map((p) => p.n);
      check(`こおりの箱を押すと、わくに入らず（わく ${dn.slots.filter(Boolean).length} 個）、#hint に「こおって いるよ」（${hint}）、音 deny（${pl1.join(',')}）`,
        dn.slots.every((x) => x === null) && dn.presses === base.presses && /こおって いるよ/.test(hint || '') && pl1.includes('deny') && (await iceOf()) === '3', { slots: dn.slots, hint, pl1 });
      const reasons = [];
      for (const [i, c] of [1, 2, 3].entries()) {
        const k = await pressCol(page, c); await skipG(page); await wait(page, 100);
        reasons.push(k);
        const left = 3 - (i + 1);
        const ice = await iceOf();
        const thawed = (await plays(page)).some((p) => p.n === 'thaw');
        check(`ほかの列 ${c} を押す（${k}）：こおりの残りが ${left}（data-ice ${ice}）${left === 0 ? '、音 thaw が鳴る（' + thawed + '）' : ''}`, k === 'press' && ice === String(left) && (left === 0 ? thawed : !thawed), { k, ice, thawed });
      }
      // わくは 3 つ：3 回押すと埋まるので、アリが運んでわくが空くまで待ってから押す
      // （2026-11-03：箱を大きく（KSET 80〜99）したので、待つだけでは間に合わない。tick ではこびを進める）
      for (let i = 0; i < 60 && (await gs(page)).slots.every((x) => x !== null); i++) { await page.evaluate(() => window.AmaiGame.tick(10)); await skipG(page); await wait(page, 50); }
      const k0 = await pressCol(page, 0); await skipG(page);
      const fin = await gs(page);
      check(`とけたあとは押せて、わくに入る（${k0}・わくの箱 ${fin.slots.filter(Boolean).length} 個）`, k0 === 'press' && fin.slots.filter(Boolean).length >= 1, fin.slots);
      await ctx.close();
    },
  },
  {
    id: 'AW21', tier: 'full', title: 'あまいもの クリアの演出中：？・ずかん・やりなおし（R）を押しても、そのカードを重ねずクリアのカードが残り、つぎの めんへ が押せる',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW21', { opts: { touch: false } });
      for (const how of ['help', 'book', 'restart']) {
        await gotoG(page, { 'amai.save': null });
        const s0 = await toCelebrating(page);
        check(`${how}：クリアの演出中（won・カードまだ）を つかまえた`, !!s0, s0);
        if (!s0) continue;
        if (how === 'help') await page.click('#helpBtn');
        else if (how === 'book') await page.click('#bookBtn');
        else await page.keyboard.press('r');
        // 押したものは開かない。カードは演出が終わってから出る（3 秒まで待つ。その間に別のカードが出たら不合格）
        let other = null;
        for (let i = 0; i < 60; i++) { const ov = (await gs(page)).overlay; if (ov !== null) { if (ov !== 'clear') other = ov; break; } await wait(page, 50); }
        check(`${how}：押したもののカード（help・book・confirm）を出さない（${other}）`, other === null, other);
        const s1 = await gs(page), o1 = await overlayInfo(page);
        check(`${how}：押したあと overlay "clear"（${s1.overlay}）で、クリアのカード（${o1.cmds.join(',')}）が出ている`, s1.overlay === 'clear' && s1.phase === 'clear' && o1.shown && o1.cmds.includes('next'), { s1: s1.overlay, o1 });
        await wait(page, 600);
        await clickCmd(page, 'next'); await wait(page, 200);
        const s2 = await gs(page);
        check(`${how}：つぎの めんへ で 2 面が始まる（面 ${s2.level}・overlay ${s2.overlay}・phase ${s2.phase}）`, s2.level === 2 && s2.overlay === null && s2.phase === 'play', s2);
      }
      await ctx.close();
    },
  },
  {
    id: 'AW22', tier: 'full', title: 'あまいもの 演出中に離れて戻る：クリアの演出中に pagehide → pageshow（bfcache）でも、裏（hidden）→ 表でも、戻ったあとクリアのカードが出る',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW22');
      await gotoG(page, { 'amai.save': null });
      const s0 = await toCelebrating(page);
      check('クリアの演出中（won・カードまだ）を つかまえた', !!s0, s0);
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
      await wait(page, 2000);
      const mid = (await gs(page)).overlay;
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
      await wait(page, 3000);
      const s1 = await gs(page), o1 = await overlayInfo(page);
      check(`pagehide → pageshow（persisted）のあと、クリアのカードが出る（離れている間 ${mid}・戻ったあと ${s1.overlay}・${o1.cmds.join(',')}）`, s1.overlay === 'clear' && o1.cmds.includes('next') && !s1.stale, { mid, s1 });
      await gotoG(page, { 'amai.save': null });
      const s2 = await toCelebrating(page);
      check('（裏）クリアの演出中を つかまえた', !!s2, s2);
      await setHidden(page, true); await wait(page, 3000);
      const h = await gs(page);
      // 戻ったあとは、残りのありんこが巣へ帰ってからクリアの演出になる。v54 で歩く速さに上限（600px/秒）を
      // 付けたぶん長くかかるので、待ちを 3 秒 → 6 秒にした（カードが出ること自体は変えていない）
      await setHidden(page, false); await wait(page, 6000);
      const s3 = await gs(page);
      check(`裏 → 表に戻ったあと、クリアのカードが出る（裏の間 ${h.overlay}・戻ったあと ${s3.overlay}）`, s3.overlay === 'clear' && !s3.paused, { h: h.overlay, s3 });
      await ctx.close();
    },
  },
  {
    id: 'AW23', tier: 'full', title: 'あまいもの 1手もどし なし：1手もどすを使わずにクリアするとカードに「1手もどし なし！」・amai.clean に入り・ずかんの絵に花輪（.wreath。2026-11-03 に ★ から置き換え）。もどした面・途中から再開した面では出さない。壊れた amai.clean でも落ちない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW23');
      const WORD = '1手もどし なし！';
      const hasClean = (raw, id) => page.evaluate(([raw, id]) => { const L = window.AmaiLogic; return typeof L.hasClean === 'function' ? L.hasClean(raw, id) : 'no hasClean'; }, [raw, id]);
      const starOf = (id) => page.evaluate((id) => { const li = document.querySelector(`#card ul.book li[data-id="${id}"]`); return li ? { star: !!li.querySelector('.wreath') && li.dataset.clean === '1' && !li.textContent.includes('★'), text: li.textContent } : null; }, id);
      // (a) もどさずにクリア
      await gotoG(page, { 'amai.save': null });
      const { s } = await solveToClear(page);
      const o = await overlayInfo(page), raw = await stored(page, 'amai.clean');
      check(`もどさずにクリア：カードに「${WORD}」（${o.text.slice(0, 60)}）`, s.overlay === 'clear' && o.text.includes(WORD), o.text);
      check(`amai.clean に ${s.picture} が入る（${raw}・hasClean ${await hasClean(raw, s.picture)}）`, typeof raw === 'string' && (await hasClean(raw, s.picture)) === true, raw);
      await wait(page, 600);
      await clickCmd(page, 'book'); await wait(page, 150);
      const st = await starOf(s.picture);
      check(`ずかんで ${s.picture} に花輪（${J(st)}）`, !!st && st.star, st);
      // (b) 1手もどしてからクリア
      await gotoG(page, { 'amai.save': null });
      const sol = await solutionOf(page);
      await pressCol(page, sol[0]); await skipG(page);
      await page.click('#undoBtn'); await wait(page, 100);
      const sb = await gs(page);
      check(`1手もどして押した数 0・t 0（${sb.presses}・${sb.t}）`, sb.presses === 0 && sb.t === 0, sb);
      const { s: s4 } = await solveToClear(page);
      const o4 = await overlayInfo(page), raw4 = await stored(page, 'amai.clean');
      check(`もどしてからクリア：カードに「もどし」の文が出ない・責める言葉も無い（${o4.text.slice(0, 60)}）、amai.clean は書かない（${raw4}）`, s4.overlay === 'clear' && !o4.text.includes('もどし') && raw4 === null, { t: o4.text, raw4 });
      // (c) 途中から再開した面
      await gotoG(page, { 'amai.save': null });
      const sol5 = await solutionOf(page);
      await settleG(page); await pressCol(page, sol5[0]); await skipG(page); await wait(page, 200);
      await page.reload(); await wait(page, 300);
      for (const c of sol5.slice(1)) { await settleG(page); const k = await pressCol(page, c); if (k !== 'press') break; await skipG(page); }
      const s5 = await toClear(page), o5 = await overlayInfo(page);
      check(`途中から再開してクリア：「もどし」の文を出さない（${s5.overlay}・${o5.text.slice(0, 60)}）`, s5.overlay === 'clear' && !o5.text.includes('もどし'), o5.text);
      // (d) 壊れた amai.clean
      for (const bad of ['{bad', '{"ids":5}', '[1,2]', '{"ids":[null,{},"ringo","ringo"]}']) {
        await gotoG(page, { 'amai.save': null, 'amai.clean': bad });
        const { s: s6 } = await solveToClear(page);
        const o6 = await overlayInfo(page), raw6 = await stored(page, 'amai.clean');
        await wait(page, 600);
        await clickCmd(page, 'book'); await wait(page, 150);
        const st6 = await starOf(s6.picture);
        check(`壊れた amai.clean（${bad}）でも落ちず、カードに「${WORD}」・ずかんに花輪（保存 ${raw6}）`, s6.overlay === 'clear' && o6.text.includes(WORD) && !!st6 && st6.star && (await hasClean(raw6, s6.picture)) === true, { raw6, st6 });
      }
      await ctx.close();
    },
  },
  {
    id: 'AW24', tier: 'full', title: 'あまいもの カードとフォーカス：カードを開いている間は #playView が inert で、Tab は a#back・？・♪・カードの中だけを回り、遊びの箱・わく・下のボタンに行かない。閉じたら inert が外れ、Tab で遊びの部品に戻る',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW24', { help: false, opts: { touch: false } });
      const where = () => page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return 'body'; if (a.closest('#playView')) return 'play:' + (a.id || a.className); if (a.closest('#card')) return 'card'; if (a.closest('.head')) return 'head:' + (a.id || a.textContent.trim()); return 'other:' + a.tagName; });
      const tabs = async (n) => { const r = []; for (let i = 0; i < n; i++) { await page.keyboard.press('Tab'); r.push(await where()); } return r; };
      for (const kind of ['help', 'book']) {
        if (kind === 'book') { await page.click('#bookBtn'); await wait(page, 150); }
        const inert = await page.evaluate(() => document.querySelector('#playView').hasAttribute('inert'));
        const r = await tabs(12);
        const bad = r.filter((x) => x.startsWith('play:') || x.startsWith('other:'));
        check(`${kind} のカード：#playView が inert（${inert}）、Tab 12 回で遊びの部品に行かず（${r.join(' ')}）、a#back とカードの中を通る`, inert && bad.length === 0 && r.includes('card') && r.includes('head:back'), r);
        await page.keyboard.press('Escape'); await wait(page, 150);
        const after = await page.evaluate(() => ({ inert: document.querySelector('#playView').hasAttribute('inert'), ov: window.AmaiGame.getState().overlay }));
        const r2 = await tabs(12);
        check(`${kind} を閉じると inert が外れ（${after.inert}）、Tab で遊びの部品に行ける（${r2.join(' ')}）`, after.ov === null && !after.inert && r2.some((x) => x.startsWith('play:')), { after, r2 });
      }
      await ctx.close();
    },
  },
  {
    id: 'AW25', tier: 'full', title: 'あまいもの 待っているのが分かる：ふちに無い色の箱をわくに入れると、ありんこが 0 匹でも .slot に data-wait="1"・「まってる」の札が出て、#hint に いま運べる色の名前（data-warn="1"）、今すぐ運べる手前の箱に data-ready="1" が付く（data-ready は いま運べる色の箱と一致する）',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW25');
      // 9 面（2026-11-05 に 3 → 12、2026-11-06 に 12 → 9。取る順を道のりにして面の作りが変わり、12 面の手前の箱がみな ふちに出ている色になったため。ふちに無い色の手前の箱がある面）
      // 2026-11-10 の並べ替えで 9 面の絵が変わったので、並べ替える前の 9 面の絵で始める（setOldLevel）
      await setOldLevel(page, 9);
      await wait(page, 300);
      const edge0 = await page.evaluate(() => window.AmaiGame.edgeColors());
      check(`edgeColors() が 今ふちに出ている色を返す（${JSON.stringify(edge0)}）`, Array.isArray(edge0) && edge0.length > 0, edge0);
      // ふちに無い色（＝待っている色）の手前の箱を押す
      const pressed = await page.evaluate(() => {
        const g = window.AmaiGame.getState();
        const f = g.cols.map((c, i) => ({ i, color: c[0] ? c[0].color : null })).find((x) => x.color !== null && !g.edge.includes(x.color));
        if (!f) return null;
        window.AmaiGame.press(f.i);
        return f;
      });
      await wait(page, 1500);
      const g1 = await gs(page);
      const dom = await page.evaluate(() => ({
        wait: [...document.querySelectorAll('.slot')].map((x) => x.dataset.wait),
        label: [...document.querySelectorAll('.slot[data-wait="1"] .wlabel')].map((x) => [x.textContent, getComputedStyle(x).display]),
        warn: document.querySelector('#hint').dataset.warn,
        ready: [...document.querySelectorAll('.box.front')].map((x) => x.dataset.ready),
      }));
      check(`ふちに無い色（${JSON.stringify(pressed)}）を入れると ありんこ 0 匹・のこりが減らない（ants ${g1.ants}・left ${g1.left}）`, !!pressed && g1.ants === 0 && g1.stable, { pressed, g1: { ants: g1.ants, left: g1.left, stable: g1.stable } });
      check(`わくに data-wait="1"（${dom.wait.join(',')}）と「まってる」の札（${JSON.stringify(dom.label)}）が出る`, dom.wait.includes('1') && dom.label.length > 0 && dom.label.every(([t, d]) => t === 'まってる' && d !== 'none'), dom);
      check(`#hint に いま運べる色の名前が出て 薄くしない（data-warn ${dom.warn}）：「${g1.hint}」`, dom.warn === '1' && /が はこべるよ。したの はこを おして$/.test(g1.hint), { hint: g1.hint, warn: dom.warn });
      check(`今すぐ運べる手前の箱に data-ready="1"（${dom.ready.join(',')}）`, dom.ready.includes('1'), dom);
      // 運べる色だけのわくに戻すと 印は消える
      await page.click('#undoBtn');
      await wait(page, 500);
      await page.evaluate(() => { const g = window.AmaiGame.getState();
        const f = g.cols.map((c, i) => ({ i, color: c[0] ? c[0].color : null })).find((x) => x.color !== null && g.edge.includes(x.color));
        if (f) window.AmaiGame.press(f.i); });
      await wait(page, 600);
      const dom2 = await page.evaluate(() => ({
        wait: [...document.querySelectorAll('.slot')].map((x) => x.dataset.wait),
        ready: [...document.querySelectorAll('.box.front')].map((x) => x.dataset.ready),
      }));
      check(`運べる色だけのときは data-wait が付かない（wait ${dom2.wait.join(',')}）`, !dom2.wait.includes('1'), dom2);
      // data-ready は「いま運べる色の 押せる手前の箱」と一致する（わくが待っているかに関わらず付く。v57 の直し）
      const rd = await page.evaluate(() => {
        const g = window.AmaiGame.getState();
        const edge = window.AmaiGame.edgeColors();
        return [...document.querySelectorAll('#grid .col')].map((c) => {
          const f = document.querySelector(`#grid .col[data-col="${c.dataset.col}"] .box.front`);
          const b = (g.cols[Number(c.dataset.col)] || [])[0] || null;
          const can = !!b && !b.lid && Math.max(0, (Number(b.ice) || 0) - (Number(g.presses) || 0)) === 0 && edge.includes(b.color);
          return { col: c.dataset.col, ready: f ? f.dataset.ready : null, can };
        });
      });
      check(`data-ready が いま運べる色の手前の箱と一致する（${J(rd)}）`, rd.length > 0 && rd.every((x) => (x.ready === '1') === x.can), rd);
      await ctx.close();
    },
  },
  {
    id: 'AW26', tier: 'smoke', title: 'あまいもの ページ自身の更新だけで運ぶ：tick() を使わず、面を開いて data-ready="1" の手前の箱を実際にタップするだけで、ページの rAF が回って のこりが減り ありんこが出る（WebKit の回帰）',
    async run({ browser, check }) {
      // 時計は本物（clock: false）。tick()・settle() は一度も呼ばない
      const { ctx, page } = await openG(browser, 'AW26', { opts: { clock: false } });
      await page.evaluate(() => { window.__tickN = 0; const t = window.AmaiGame.tick; window.AmaiGame.tick = (...a) => { window.__tickN++; return t(...a); }; });
      await page.evaluate(() => window.AmaiGame.setLevel(3));
      await sleep(500);   // カードを閉じた直後の 300ms は箱を押せない（BOARD_BLOCK_MS）
      const g0 = await gs(page);
      const marked = await page.evaluate(() => [...document.querySelectorAll('#grid .col .box.front')].map((f) => f.dataset.ready));
      check(`面を開いた直後（わくが空）でも、運べる色の手前の箱に data-ready="1" が付く（${marked.join(',')}）`, marked.includes('1'), { marked, edge: g0.edge });
      // 運べる色の箱を、本物のタップで押す（印が無ければ 0 列目を押す。その場合は上の確認が不合格になっている）
      const col = marked.indexOf('1') >= 0 ? marked.indexOf('1') : 0;
      await page.click(`#grid .col[data-col="${col}"] .box.front`);
      await sleep(1500);
      const g1 = await gs(page);
      const tickN = await page.evaluate(() => window.__tickN);
      check(`tick() を一度も呼んでいない（${tickN} 回）`, tickN === 0, { tickN });
      check(`ページ自身の更新だけで のこりが減る（${g0.left} → ${g1.left}）`, g1.left < g0.left, { left0: g0.left, left1: g1.left, slots: g1.slots });
      check(`ありんこが出ている（ants ${g1.ants}）`, g1.ants > 0 || g1.calm === true, { ants: g1.ants, calm: g1.calm });
      // そのまま待っても止まらない（1 はこびが回り続ける）
      await sleep(1500);
      const g2 = await gs(page);
      check(`そのまま待つと さらに減る、または運び切って落ち着く（${g1.left} → ${g2.left}・stable ${g2.stable}）`, g2.left < g1.left || g2.stable === true, { left1: g1.left, left2: g2.left, stable: g2.stable });
      await ctx.close();
    },
  },
  {
    id: 'AW27', tier: 'full', title: 'あまいもの 小さい画面（SE 縦 320×568）：①9・14・39 面などの長い案内が切れない（幅・折り返したときは高さも）②ずかんの名前が言葉の途中で折り返されない（各 span が 1 行）③48 枚そろっても見出し「ずかん」が 1 行',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW27 案内', { v: SMOKE_V() });
      // 9・14・39 面（2026-11-05 に 3・13・40 から 12・18・41、2026-11-06 に取る順を道のりにして面の作りが変わったので 9・14・39。ふちに無い色の手前の箱がある M・L・XXL の面）
      for (const lv of [9, 14, 39]) {
        await page.goto(AM); await wait(page, 300);
        await setOldLevel(page, lv);   // 2026-11-10 の並べ替えの前の その面の絵（前と同じ盤）
        await wait(page, 500);
        const pr = await page.evaluate(() => {
          const g = window.AmaiGame.getState();
          const f = g.cols.map((c, i) => ({ i, color: c[0] ? c[0].color : null })).find((x) => x.color !== null && !g.edge.includes(x.color));
          if (!f) return null;
          window.AmaiGame.press(f.i);
          return f;
        });
        await wait(page, 1200);
        const h = await page.evaluate(() => { const e = document.querySelector('#hint'); return { t: e.textContent, wrap: e.dataset.wrap || '', fw: e.scrollWidth <= e.clientWidth + 1, fh: e.scrollHeight <= e.clientHeight + 1, w: e.clientWidth }; });
        check(`${lv} 面の案内「${h.t}」が切れない（折り返し ${h.wrap || 'なし'}・幅 ${h.w}px）`, !!pr && /はこべるよ/.test(h.t) && h.fw && h.fh, { pr, ...h });
      }
      // ずかん（48 枚そろえる）
      const ids = await page.evaluate(() => window.AmaiLogic.PICTURE_ORDER.map((x) => x.id));
      const got = {}; ids.forEach((id, i) => { got[id] = 1 + (i % 3); });
      await seed(page, { 'amai.help': '1', 'amai.book': J({ v: 1, got }) });
      await page.goto(AM); await wait(page, 300);
      await page.click('#bookBtn'); await wait(page, 300);
      const bk = await page.evaluate(() => {
        const h2 = document.querySelector('.bookhead h2');
        const lh = parseFloat(getComputedStyle(h2).lineHeight) || (parseFloat(getComputedStyle(h2).fontSize) * 1.3);
        const spans = [...document.querySelectorAll('ul.book .nm .w')];
        const bad = spans.filter((s) => s.getBoundingClientRect().height > parseFloat(getComputedStyle(s).fontSize) * 1.25 * 1.5);
        const cols = getComputedStyle(document.querySelector('ul.book')).gridTemplateColumns.split(' ').length;
        return { h2h: h2.getBoundingClientRect().height, lh, h2w: h2.getBoundingClientRect().width, spans: spans.length, bad: bad.map((s) => s.textContent), cols, hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth };
      });
      check(`ずかんの名前（${bk.spans} 語）が言葉の途中で折り返されない（崩れた ${J(bk.bad)}）・3 列（${bk.cols}）`, bk.spans >= 48 && bk.bad.length === 0 && bk.cols === 3, bk);
      check(`48 枚そろっても見出し「ずかん」が 1 行（高さ ${Math.round(bk.h2h)}px・幅 ${Math.round(bk.h2w)}px）・横スクロールなし`, bk.h2h <= bk.lh * 1.5 && bk.h2w > 40 && !bk.hscroll, bk);
      await ctx.close();
    },
  },

  // ================= 面えらび・花輪・ともだちに おくる（2026-11-03。計画書 docs/plans/amai-select.md §1・§3） =================
  {
    id: 'AW28', tier: 'full', title: 'あまいもの 面えらび：「めん」で一覧（1〜350 面）・選べるのは 1〜ベスト＋1 面（その先は押せない「？」）・選ぶと最初から・押した数 1 以上なら確かめ（やめる／はじめる）・ベスト（amai.best）は下がらない・クリアの「つぎの めんへ」は選んだ面の次・ベスト 350 以上は「つづき」（ベスト 250〜349 は 251〜350 面まで一覧で選べる）・壊れた amai.best でも落ちない',
    async run({ browser, check }) {
      const PO = await (async () => { const { ctx, page } = await openG(browser, 'AW28 絵'); const ids = await page.evaluate(() => window.AmaiLogic.PICTURE_ORDER.map((x) => x.id)); await ctx.close(); return ids; })();
      const { ctx, page } = await openG(browser, 'AW28', { extra: { 'amai.best': '5', 'amai.save': null } });
      const list = () => page.evaluate(() => {
        const lis = [...document.querySelectorAll('#card ul.levels li')];
        return { kind: document.querySelector('#overlay:not([hidden]) #card')?.dataset.kind || null, n: lis.length, open: lis.filter((l) => l.dataset.open === '1').map((l) => Number(l.dataset.level)), more: lis.filter((l) => l.classList.contains('more')).map((l) => Number(l.dataset.level)), dis: lis.filter((l) => l.querySelector('button').disabled).map((l) => Number(l.dataset.level)), cur: lis.filter((l) => l.dataset.current === '1').map((l) => Number(l.dataset.level)), q: lis.filter((l) => l.dataset.open === '0' && l.querySelector('.q') && !l.querySelector('canvas')).length };
      });
      const pickLv = async (n) => { const ok = await page.evaluate((n) => { const b = document.querySelector(`#card ul.levels button[data-level="${n}"]`); if (!b) return false; b.click(); return true; }, n); await wait(page, 200); return ok; };
      const s0 = await gs(page);
      check(`ベスト 5・保存なしで開くと 6 面（${s0.level}）`, s0.level === 6, s0.level);
      await page.click('#selectBtn'); await wait(page, 150);
      const l1 = await list();
      check(`「めん」で面えらびのカード（${l1.kind}）・1〜350 面（${l1.n} 個）・選べるのは 1〜6 面（${J(l1.open)}）・7 面から先は押せない「？」（${l1.dis.length} 個・「？」${l1.q} 個）・いまの面 6 に印（${J(l1.cur)}）・「つづき」なし`, l1.kind === 'select' && l1.n === 350 && J(l1.open) === J([1, 2, 3, 4, 5, 6]) && l1.dis.length === 344 && l1.dis[0] === 7 && l1.q === 344 && J(l1.cur) === J([6]) && l1.more.length === 0, l1);
      await pickLv(7);
      const s7 = await gs(page);
      check(`押せない 7 面を押しても何も起きない（面 ${s7.level}・カード ${s7.overlay}）`, s7.level === 6 && s7.overlay === 'select', s7);
      // 押した数 0：すぐ始まる
      await pickLv(3);
      const s3 = await gs(page);
      check(`押した数 0 で 3 面を選ぶと、確かめなしで 3 面の最初から（面 ${s3.level}・押した ${s3.presses}・絵 ${s3.picture}・カード ${s3.overlay}）`, s3.level === 3 && s3.presses === 0 && s3.t === 0 && s3.picture === PO[2] && s3.overlay === null, s3);
      const sv3 = JSON.parse((await stored(page, 'amai.save')) || '{}');
      check(`ベストは 5 のまま（${await stored(page, 'amai.best')}）・途中の保存は 3 面（${sv3.level}）`, (await stored(page, 'amai.best')) === '5' && sv3.level === 3, sv3);
      // 押した数 1：確かめ
      const sol = await solutionOf(page);
      await settleG(page); await pressCol(page, sol[0]); await skipG(page);
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(2);
      const oc = await overlayInfo(page);
      check(`押した数 1 で 2 面を選ぶと確かめ（${oc.text}）：「はじめる」「やめる」`, (await gs(page)).overlay === 'confirm' && /2 めんを はじめる？/.test(oc.text) && /とちゅうは きえる/.test(oc.text) && oc.cmds.includes('selectYes') && oc.cmds.includes('close'), oc);
      await clickCmd(page, 'close'); await wait(page, 150);
      const sc = await gs(page);
      const lc = await list();
      const here = await page.evaluate(() => [...document.querySelectorAll('#card ul.levels li[data-current="1"] .here')].map((e) => e.textContent));
      check(`「やめる」で 3 面のまま・押した数 1 のまま（${sc.level}・${sc.presses}）・面えらびの一覧に戻る（カード ${sc.overlay}・${lc.kind}・${lc.n} 個）（E-5）・いまの面に文字「いま」（${J(here)}）（E-4）`, sc.level === 3 && sc.presses === 1 && sc.overlay === 'select' && lc.kind === 'select' && lc.n === 350 && J(here) === J(['いま']), { sc, lc, here });
      const wn = await page.evaluate(() => { const n = document.querySelector('#card p.wnote'); return { t: n ? n.textContent.trim() : null, w: !!(n && n.querySelector('.wreath')) }; });
      check(`面えらびの上に花輪の説明の行（${J(wn.t)}）（E-3）`, wn.w && /1手もどし なしで クリア/.test(wn.t || ''), wn);
      await pickLv(2);
      await clickCmd(page, 'selectYes'); await wait(page, 200);
      const s2 = await gs(page);
      check(`「はじめる」で 2 面の最初から（${s2.level}・押した ${s2.presses}・t ${s2.t}）`, s2.level === 2 && s2.presses === 0 && s2.t === 0 && s2.overlay === null, s2);
      // 選んだ面をクリア：ベストは下がらない・つぎは 3 面
      const { s: c2 } = await solveToClear(page);
      check(`選んだ 2 面をクリアしてもベストは 5 のまま（${await stored(page, 'amai.best')}・state ${c2.best}）`, c2.overlay === 'clear' && (await stored(page, 'amai.best')) === '5' && c2.best === 5, c2);
      await wait(page, 600);
      await clickCmd(page, 'next'); await wait(page, 250);
      const n3 = await gs(page);
      check(`「つぎの めんへ」は選んだ面の次（3 面。${n3.level}）`, n3.level === 3 && n3.presses === 0, n3);
      // Esc で閉じる・どの画面からもメニューへ
      await page.click('#selectBtn'); await wait(page, 150);
      const back = await reachable(page, 'a#back');
      await page.keyboard.press('Escape'); await wait(page, 150);
      check(`面えらびの間も「← メニュー」が押せる（${back}）・Esc で閉じる（${(await gs(page)).overlay}）`, back && (await gs(page)).overlay === null, back);
      // ベスト 150（151〜200 面を足す前に一覧の最後まで進んでいた人）：一覧は 350 面・選べるのは 1〜151 面・「つづき」なし（2026-11-09。一覧は 2026-12-07 に 250 → 350 面）
      await gotoG(page, { 'amai.best': '150', 'amai.save': null });
      await page.click('#selectBtn'); await wait(page, 150);
      const l15 = await list();
      check(`ベスト 150：一覧 ${l15.n} 個（1〜350 面）・選べるのは 1〜151 面（${l15.open.length}）・「つづき」なし（${J(l15.more)}）・いまの面 151 に印（${J(l15.cur)}）`, l15.n === 350 && l15.open.length === 151 && l15.open[150] === 151 && l15.more.length === 0 && l15.dis.length === 199 && J(l15.cur) === J([151]), l15);
      await page.keyboard.press('Escape'); await wait(page, 150);
      // ベスト 200（201〜250 面を足す前に一覧の最後まで進んでいた人）：一覧は 350 面・選べるのは 1〜201 面・「つづき」なし（2026-11-10）
      await gotoG(page, { 'amai.best': '200', 'amai.save': null });
      await page.click('#selectBtn'); await wait(page, 150);
      const l20 = await list();
      check(`ベスト 200：一覧 ${l20.n} 個（1〜350 面）・選べるのは 1〜201 面（${l20.open.length}）・「つづき」なし（${J(l20.more)}）・いまの面 201 に印（${J(l20.cur)}）`, l20.n === 350 && l20.open.length === 201 && l20.open[200] === 201 && l20.more.length === 0 && l20.dis.length === 149 && J(l20.cur) === J([201]), l20);
      await page.keyboard.press('Escape'); await wait(page, 150);
      // ベスト 250・280・320・349（251〜350 面を足す前に 250 面までクリアしていた人。v89 のベスト 250〜349）：一覧は 350 面・選べるのは 1〜ベスト＋1 面・「つづき」なし。251 面からは新しい絵（まだ見ていないので「？？？」ではなく小さな白黒の絵）で選べる（2026-12-07）
      for (const [best, nOpen] of [[250, 251], [280, 281], [320, 321], [349, 350]]) {
        await gotoG(page, { 'amai.best': String(best), 'amai.save': null });
        await page.click('#selectBtn'); await wait(page, 150);
        const lb2 = await list();
        check(`ベスト ${best}：一覧 ${lb2.n} 個（1〜350 面）・選べるのは 1〜${nOpen} 面（${lb2.open.length}）・「つづき」なし（${J(lb2.more)}）・押せない面 ${lb2.dis.length} 個・いまの面 ${nOpen} に印（${J(lb2.cur)}）`, lb2.n === 350 && lb2.open.length === nOpen && lb2.open[nOpen - 1] === nOpen && lb2.more.length === 0 && lb2.dis.length === 350 - nOpen && J(lb2.cur) === J([nOpen]), lb2);
        if (best === 250) {
          await pickLv(251);
          const s251 = await gs(page);
          check(`ベスト 250 で 251 面（足した絵）を選べる（${s251.level}・絵 ${s251.picture}）・ベストは 250 のまま`, s251.level === 251 && s251.picture === PO[250] && s251.presses === 0 && (await stored(page, 'amai.best')) === '250', s251);
        } else await page.keyboard.press('Escape');
        await wait(page, 150);
      }
      // ベスト 350・360：一覧は 350 面まで＋「つづき（351 めん・361 めん）」
      for (const [best, cont] of [[350, 351], [360, 361]]) {
        await gotoG(page, { 'amai.best': String(best), 'amai.save': null });
        await page.click('#selectBtn'); await wait(page, 150);
        const l2 = await list();
        check(`ベスト ${best}：一覧 ${l2.n} 個（1〜350 面＋つづき）・つづきは ${cont} 面（${J(l2.more)}）・1〜350 面は全部選べる（${l2.open.length - 1}）・いまの面 ${cont} に印（${J(l2.cur)}）`, l2.n === 351 && J(l2.more) === J([cont]) && l2.open.length === 351 && l2.dis.length === 0 && J(l2.cur) === J([cont]), l2);
        await pickLv(350);
        const s100 = await gs(page);
        check(`ベスト ${best} で 350 面を選べる（${s100.level}・絵 ${s100.picture}）・ベストは ${best} のまま`, s100.level === 350 && s100.picture === PO[349] && (await stored(page, 'amai.best')) === String(best), s100);
        await page.click('#selectBtn'); await wait(page, 150);
        await pickLv(cont);
        const s151 = await gs(page);
        check(`「つづき」で ${cont} 面（${s151.level}）`, s151.level === cont && s151.presses === 0, s151);
      }
      // 壊れた amai.best
      for (const bad of ['abc', '-1', '{', '1.5', '']) {
        await gotoG(page, { 'amai.best': bad, 'amai.save': null });
        await page.click('#selectBtn'); await wait(page, 150);
        const lb = await list();
        check(`壊れた amai.best（${J(bad)}）でも落ちず、選べるのは 1 面だけ（${J(lb.open)}）`, lb.kind === 'select' && J(lb.open) === J([1]) && lb.n === 350, lb);
      }
      await ctx.close();
    },
  },
  {
    id: 'AW55', tier: 'full', title: 'あまいもの ベストの見直し（2026-12-27。ユーザー「ふつうモードで221面が選べません」）：①ベスト 219 でも 220 面の絵がクリア済みなら 221 面を選べる ②開いたまま記録が進んでも、面えらびで気づく ③前の面をクリアしても、進んだベストを古い数で上書きしない',
    async run({ browser, check }) {
      const PO = await (async () => { const { ctx, page } = await openG(browser, 'AW55 絵'); const ids = await page.evaluate(() => window.AmaiLogic.PICTURE_ORDER.map((x) => x.id)); await ctx.close(); return ids; })();
      const book = (n) => J({ v: 1, got: Object.fromEntries(PO.slice(0, n).map((id) => [id, 1])) });
      const { ctx, page } = await openG(browser, 'AW55', { extra: { 'amai.best': '219', 'amai.book': book(220), 'amai.save': null } });
      const top = async () => { await page.click('#selectBtn'); await wait(page, 150); const r = await page.evaluate(() => Math.max(...[...document.querySelectorAll('#card ul.levels li')].filter((l) => l.dataset.open === '1').map((l) => Number(l.dataset.level)))); await clickCmd(page, 'close'); await wait(page, 150); return r; };
      const t1 = await top(); check(`① 221 面まで選べる（${t1}）`, t1 === 221, t1);
      await page.evaluate(() => localStorage.setItem('amai.best', '230'));
      const t2 = await top(); check(`② 開いたまま記録が 230 に進んだら 231 面まで選べる（${t2}）`, t2 === 231, t2);
      await page.evaluate(() => { localStorage.setItem('amai.best', '240'); window.AmaiGame.setLevel(1); });
      const sol = await solutionOf(page); for (const c of sol) { await settleG(page); await pressCol(page, c); } await skipG(page); await wait(page, 300);
      const b3 = await stored(page, 'amai.best'); check(`③ 1 面をクリアしてもベストは 240 のまま（${b3}）`, b3 === '240', [b3, (await gs(page)).phase]);
      await ctx.close();
    },
  },
  {
    id: 'AW29', tier: 'full', title: 'あまいもの 花輪：1手もどし なしでクリアした面（amai.clean。さかのぼって付く）にだけ、面えらびの一覧とずかんの両方で花輪（.wreath・読み上げ「1手もどし なし」）。ずかんに無い絵・鍵つきの面には付けない。もどさずにクリアするとその面に付く。壊れた amai.clean・amai.book でも落ちない',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW29');
      const PO = await page.evaluate(() => window.AmaiLogic.PICTURE_ORDER.map((x) => x.id));
      const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
      const clean = [PO[1], PO[4], 'nanika', PO[20], PO[50]];
      await gotoG(page, { 'amai.best': '30', 'amai.save': null, 'amai.book': J({ v: 1, got }), 'amai.clean': J({ v: 1, ids: clean }) });
      const marks = () => page.evaluate(() => {
        const sel = [...document.querySelectorAll('#card ul.levels li')].filter((l) => l.querySelector('.wreath') || l.dataset.clean === '1').map((l) => ({ lv: Number(l.dataset.level), w: !!l.querySelector('.wreath'), c: l.dataset.clean === '1', label: l.querySelector('button').getAttribute('aria-label') || '' }));
        const book = [...document.querySelectorAll('#card ul.book li')].filter((l) => l.querySelector('.wreath') || l.dataset.clean === '1').map((l) => ({ id: l.dataset.id, w: !!l.querySelector('.wreath'), c: l.dataset.clean === '1', sr: l.querySelector('.sr')?.textContent || '', star: l.textContent.includes('★'), hid: l.querySelector('.wreath')?.getAttribute('aria-hidden') }));
        return { sel, book };
      });
      await page.click('#selectBtn'); await wait(page, 150);
      const m1 = await marks();
      check(`面えらび：花輪は 2・5 面だけ（${J(m1.sel.map((x) => x.lv))}）・読み上げに「1手もどし なし」・ずかんに無い 21 面と鍵つきの 51 面には付けない`, J(m1.sel.map((x) => x.lv)) === J([2, 5]) && m1.sel.every((x) => x.w && x.c && x.label.includes('1手もどし なし')), m1.sel);
      const ws = await page.evaluate(() => { const w = document.querySelector('#card ul.levels li[data-clean="1"] .wreath'); const r = w && w.getBoundingClientRect(); return r ? Math.round(r.width) : 0; });
      check(`面えらびの花輪が 32px 以上（${ws}px）（E-3）`, ws >= 32, ws);
      await page.keyboard.press('Escape'); await wait(page, 150);
      await page.click('#bookBtn'); await wait(page, 150);
      const bn = await page.evaluate(() => { const n = document.querySelector('#card p.wnote'); return n ? n.textContent.trim() : null; });
      check(`ずかんの上にも花輪の説明の行（${J(bn)}）（E-3）`, /1手もどし なしで クリア/.test(bn || ''), bn);
      const m2 = await marks();
      check(`ずかん：花輪は ${PO[1]}・${PO[4]} だけ（${J(m2.book.map((x) => x.id))}）・★ は出さない・花輪は aria-hidden で .sr に「1手もどし なし」`, J(m2.book.map((x) => x.id)) === J([PO[1], PO[4]]) && m2.book.every((x) => x.w && x.c && !x.star && x.hid === 'true' && x.sr.includes('1手もどし なし')), m2.book);
      await page.keyboard.press('Escape'); await wait(page, 150);
      // もどさずにクリアすると、その面に付く（ベスト 30 → 31 面）
      const s0 = await gs(page);
      const { s } = await solveToClear(page);
      await wait(page, 600);
      await clickCmd(page, 'next'); await wait(page, 250);
      await page.click('#selectBtn'); await wait(page, 150);
      const m3 = await marks();
      check(`${s0.level} 面をもどさずにクリア（${s.overlay}）すると、面えらびのその面に花輪（${J(m3.sel.map((x) => x.lv))}）`, s.overlay === 'clear' && m3.sel.some((x) => x.lv === s0.level), m3.sel);
      await page.keyboard.press('Escape'); await wait(page, 150);
      // 壊れた amai.clean・amai.book
      for (const [bk, cl] of [['{', '{'], [J({ v: 1, got: 5 }), J({ v: 1, ids: 'x' })], ['[1]', J({ v: 1, ids: [null, 5, {}, PO[0]] })]]) {
        await gotoG(page, { 'amai.best': '10', 'amai.save': null, 'amai.book': bk, 'amai.clean': cl });
        await page.click('#selectBtn'); await wait(page, 150);
        const a = await marks();
        const kind = await page.evaluate(() => document.querySelector('#card')?.dataset.kind);
        await page.keyboard.press('Escape'); await wait(page, 150);
        await page.click('#bookBtn'); await wait(page, 150);
        const b = await marks();
        const kind2 = await page.evaluate(() => document.querySelector('#card')?.dataset.kind);
        check(`壊れた amai.book（${bk}）・amai.clean（${cl}）でも面えらび（${kind}）・ずかん（${kind2}）が開き、ずかんに無い絵に花輪を付けない（${a.sel.length}・${b.book.length}）`, kind === 'select' && kind2 === 'book' && a.sel.length === 0 && b.book.length === 0, { a, b });
        await page.keyboard.press('Escape'); await wait(page, 150);
      }
      await ctx.close();
    },
  },
  {
    id: 'AW30', tier: 'full', title: 'あまいもの ともだちに おくる：クリアのカードのボタンで navigator.share に 文（「N めん クリア！」・もどしなし・ずかん M/350）・URL・クリアした絵の PNG（canShare が true のときだけ）を渡す。canShare が無い・false なら文と URL だけ。やめた（AbortError）ら何も出さない・失敗したら あどれすの吹き出し（あどれすを押しても閉じない・ほかを押すと閉じる）。share が無ければ文と URL をコピー。落ちない',
    async run({ browser, check }) {
      const URL0 = 'https://harutonatu.github.io/game-no1/games/amai/';
      const { ctx, page } = await openG(browser, 'AW30');
      // share・canShare・clipboard を差し替える（mode：ok / abort / fail / throw / none）
      const stub = (mode, can, clip) => page.evaluate(([mode, can, clip]) => {
        window.__sh = [];
        const def = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true, writable: true });
        if (mode === 'none') def(navigator, 'share', undefined);
        else def(navigator, 'share', (d) => {
          const f = d && d.files ? [...d.files].map((x) => ({ name: x.name, type: x.type, size: x.size })) : null;
          window.__sh.push({ title: d.title, text: d.text, url: d.url, files: f });
          if (d && d.files && d.files[0]) window.__file = d.files[0];
          if (mode === 'throw') throw new TypeError('x');
          if (mode === 'abort') return Promise.reject(new DOMException('a', 'AbortError'));
          if (mode === 'fail') return Promise.reject(new DOMException('n', 'NotAllowedError'));
          return Promise.resolve();
        });
        if (can === 'none') def(navigator, 'canShare', undefined);
        else def(navigator, 'canShare', (d) => can === 'yes' && !!(d && d.files && d.files.length));
        if (clip === 'ok') def(navigator, 'clipboard', { writeText: (t) => { window.__sh.push({ clip: t }); return Promise.resolve(); } });
        else if (clip === 'ng') def(navigator, 'clipboard', { writeText: () => Promise.reject(new Error('ng')) });
        else if (clip === 'none') def(navigator, 'clipboard', undefined);
      }, [mode, can, clip]);
      const toCard = async (undo) => {
        await gotoG(page, { 'amai.save': null, 'amai.best': '3', 'amai.book': null, 'amai.clean': null });
        if (undo) { const sol = await solutionOf(page); await settleG(page); await pressCol(page, sol[0]); await skipG(page); await page.click('#undoBtn'); await wait(page, 100); }
        const { s } = await solveToClear(page);
        await wait(page, 700);   // 押せない時間（400ms）と、PNG を作る間
        return s;
      };
      const note = () => page.evaluate(() => { const n = document.querySelector('#card .share-note'); return n ? { t: n.textContent, url: n.querySelector('.url')?.textContent || '' } : null; });
      const share = async () => { await page.click('#card [data-cmd="share"]'); await wait(page, 150); return page.evaluate(() => window.__sh); };
      // (a) 画像を送れる
      const s = await toCard(false);
      check(`クリアのカードに「ともだちに おくる」（${(await overlayInfo(page)).cmds.join(',')}）`, s.overlay === 'clear' && (await overlayInfo(page)).cmds.includes('share'), null);
      await stub('ok', 'yes', 'keep');
      const a = await share();
      const a0 = a[0] || {};
      const NPIC = await page.evaluate(() => window.AmaiLogic.PICTURE_ORDER.length);
      check(`share に文「${a0.text}」（${s.level}めん クリア！・もどしなし・ずかん ${s.book}/${NPIC}）・URL（${a0.url}）・PNG（${J(a0.files)}）`, a.length === 1 && a0.text.includes(`${s.level}めん クリア！`) && a0.text.includes('もどしなし') && NPIC === 350 && a0.text.includes(`ずかん ${s.book}/${NPIC}`) && a0.url === URL0 && Array.isArray(a0.files) && a0.files.length === 1 && a0.files[0].type === 'image/png' && /\.png$/.test(a0.files[0].name) && a0.files[0].size > 200, a);
      const png = await page.evaluate(async () => { try { const b = await createImageBitmap(window.__file); return { w: b.width, h: b.height }; } catch (e) { return { err: String(e) }; } });
      check(`PNG は読める画像で、ドットを拡大している（${J(png)}。一番小さい絵でも 1 マス 4px 以上）`, png.w >= 200 && png.h >= 100, png);
      const n1 = await note();
      check(`送れたら吹き出しは出ない（${J(n1)}）・カードはそのまま`, !!n1 && n1.t === '' && (await gs(page)).overlay === 'clear', { n1, png });
      // (b) canShare が false・無い：文と URL だけ
      for (const can of ['no', 'none']) {
        await stub('ok', can, 'keep');
        const b = await share();
        check(`canShare ${can}：画像なしで文と URL（${J(b)}）`, b.length === 1 && !b[0].files && b[0].url === URL0 && b[0].text.includes('クリア！'), b);
      }
      // (c) やめた・失敗・投げる
      await stub('abort', 'yes', 'keep'); await share();
      check(`やめた（AbortError）：吹き出しを出さない（${J(await note())}）`, (await note()).t === '' && (await gs(page)).overlay === 'clear', null);
      for (const mode of ['fail', 'throw']) {
        await stub(mode, 'yes', 'keep'); await share();
        const n = await note();
        check(`失敗（${mode}）：落ちずに あどれすの吹き出し（${n.t.slice(0, 30)}…・${n.url}）`, /おくれなかった|コピーできなかった/.test(n.t) && n.url === URL0 && (await gs(page)).overlay === 'clear', n);
        await page.click('#card .share-note .url'); await wait(page, 100);
        const k = await note();
        check(`吹き出しの あどれすを押しても閉じない（${mode}。長おしで選ぶ途中に消さない IB-60）`, k.url === URL0, k);
        await page.evaluate(() => { const n = document.querySelector('#card .share-note'); n.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await wait(page, 100);
        check(`吹き出しの ほかの所を押すと閉じる（${mode}）`, (await note()).t === '', null);
      }
      // (d) share が無い：コピー
      await stub('none', 'none', 'ok');
      const d = await share();
      const btnT = () => page.evaluate(() => document.querySelector('#card [data-cmd="share"]')?.textContent.trim());
      check(`share が無いと 文と URL をコピー（${J(d)}）・ボタン「${await btnT()}」・吹き出し「${(await note()).t}」`, d.length === 1 && d[0].clip === `${a0.text}\n${URL0}` && /コピーしたよ/.test(await btnT()) && /はりつけて/.test((await note()).t), d);
      await wait(page, 3100);
      check(`3 秒でボタンの文字が戻り、吹き出しが消える（${await btnT()}）`, (await btnT()) === 'ともだちに おくる' && (await note()).t === '', null);
      for (const clip of ['ng', 'none']) {
        await stub('none', 'none', clip); await share();
        const n = await note();
        check(`コピーできない（${clip}）：落ちずに あどれすの吹き出し（${n.t.slice(0, 20)}…）`, /コピーできなかった/.test(n.t) && n.url === URL0 && (await gs(page)).overlay === 'clear', n);
      }
      // (e) もどした面は「もどしなし」を書かない
      await toCard(true);
      await stub('ok', 'yes', 'keep');
      const e = await share();
      check(`1手もどした面の文に「もどしなし」が無い（${e[0] && e[0].text}）`, e.length === 1 && !e[0].text.includes('もどしなし') && e[0].text.includes('クリア！'), e);
      await ctx.close();
    },
  },
  {
    id: 'AW31', tier: 'full', title: 'あまいもの 小さい画面（SE 縦 320×568・SE 横）：面えらび（ベスト 37・250・350・16 桁）とクリアのカード（ともだちに おくる）が崩れない：見出しが 1 行・ボタン 44px 以上で届く・面の番号がはみ出さない・横スクロールなし',
    async run({ browser, check }) {
      for (const v of [view('SE', 'p', 'app'), view('SE', 'l', 'app')]) {
        const { ctx, page } = await openG(browser, `AW31 ${v.label}`, { v });
        for (const best of ['37', '250', '350', '9007199254740990']) {   // 250・350：一覧の最後（251〜350 面と「つづき」）
          await gotoG(page, { 'amai.best': best, 'amai.save': null });
          await page.click('#selectBtn'); await wait(page, 200);
          const r = await page.evaluate(() => {
            const h2 = document.querySelector('#card .bookhead h2'), cs = getComputedStyle(h2);
            const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
            const btns = [...document.querySelectorAll('#card button')].map((b) => { const q = b.getBoundingClientRect(); return { w: q.width, h: q.height }; });
            const over = [...document.querySelectorAll('#card ul.levels .no, #card ul.levels .lb')].filter((x) => { const a = x.getBoundingClientRect(), b = x.closest('button').getBoundingClientRect(); return a.right > b.right + 0.5 || a.left < b.left - 0.5 || a.bottom > b.bottom + 0.5; }).map((x) => x.textContent);
            const close = document.querySelector('#card [data-cmd="close"]').getBoundingClientRect();
            return { h2h: h2.getBoundingClientRect().height, lh, small: btns.filter((b) => b.w < 43.5 || b.h < 43.5).length, n: btns.length, over, hs: document.documentElement.scrollWidth > innerWidth, closeIn: close.top >= 0 && close.bottom <= innerHeight && close.right <= innerWidth };
          });
          check(`${v.label}・ベスト ${best}：面えらびの見出しが 1 行（${Math.round(r.h2h)}px）・ボタン ${r.n} 個が 44px 以上（小さい ${r.small}）・番号がはみ出さない（${J(r.over)}）・「とじる」が画面内・横スクロールなし`, r.h2h <= r.lh * 1.5 && r.small === 0 && r.over.length === 0 && r.closeIn && !r.hs, r);
          await page.keyboard.press('Escape'); await wait(page, 150);
        }
        await gotoG(page, { 'amai.save': null, 'amai.best': '3' });
        const { s } = await solveToClear(page);
        await wait(page, 600);
        const cp = await overlayProbe(page, v.safe);
        check(`${v.label}：クリアのカード（ともだちに おくる 付き）の見出しが切れず、全ボタンに届き 44px 以上（${J(cp.btns.map((b) => b.cmd))}）`, s.overlay === 'clear' && overlayOk(cp) && cp.btns.some((b) => b.cmd === 'share'), cp);
        const cta = await page.evaluate(() => [...document.querySelectorAll('.tools .cta')].map((b) => ({ id: b.id, sw: b.scrollWidth, cw: b.clientWidth, fs: parseFloat(getComputedStyle(b).fontSize), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })));
        check(`${v.label}：下のボタン（${cta.length} 個）の字がはみ出さず 12px 以上・44px 以上（E-1）`, cta.length >= 5 && cta.every((b) => b.sw <= b.cw && b.fs >= 12 && b.w >= 43.5 && b.h >= 43.5), cta);
        const sw = await page.evaluate(() => { const b = document.querySelector('#card [data-cmd="share"]'); return { sw: b.scrollWidth, cw: b.clientWidth, sh: b.scrollHeight, ch: b.clientHeight }; });
        check(`${v.label}：「ともだちに おくる」の文字がボタンに収まる（${J(sw)}）`, sw.sw <= sw.cw + 1 && sw.sh <= sw.ch + 1, sw);
        await ctx.close();
      }
      // E-2：横向きで背が低い（568×270）でも、クリアのカードの中をスクロールして全ボタンに届く
      const v2 = custom(568, 270, null, 'SE Safari 横 568×270');
      const { ctx: c2, page: p2 } = await openG(browser, 'AW31 568×270', { v: v2, extra: { 'amai.save': null, 'amai.best': '3' } });
      await solveToClear(p2);
      await wait(p2, 600);
      const sc = await p2.evaluate(() => {
        const card = document.querySelector('#card'), sh = card.querySelector('[data-cmd="share"]');
        card.scrollTop = card.scrollHeight; const q = sh.getBoundingClientRect(), cr = card.getBoundingClientRect();
        return { scrollable: card.scrollHeight > card.clientHeight, ovScroll: document.querySelector('#overlay').scrollHeight > document.querySelector('#overlay').clientHeight + 1, shBottom: q.bottom, cardBottom: cr.bottom, ih: innerHeight };
      });
      check(`568×270：クリアのカードの中をスクロールして「ともだちに おくる」まで届く（下 ${Math.round(sc.shBottom)} ≤ 画面 ${sc.ih}）・カード自身がスクロール（${sc.scrollable}）（E-2）`, sc.shBottom <= sc.ih + 0.5 && sc.cardBottom <= sc.ih + 0.5, sc);
      await c2.close();
    },
  },
  // ---------- v64：ずかん・面えらびを軽くする（課題 AM-19・AM-22。計画書 docs/plans/amai-perf.md） ----------
  {
    id: 'AW32', tier: 'full', title: 'あまいもの ずかん・面えらびの絵は見えてきた枚から描く：開いた直後は一部だけ（data-lazy）・空のわくは描いたあとと同じ大きさでレイアウトが動かない・スクロールすると最後のマスにも絵が入る・2 回目に開いても同じ絵',
    async run({ browser, check, root }) {
      const LG = loadLogic(root);
      const got = {}; for (const p of LG.PICTURE_ORDER) got[p.id] = 1;
      const v = custom(375, 667, null, 'iPhone 8 375×667');
      const { ctx, page } = await openG(browser, 'AW32', { v, extra: { 'amai.book': J({ v: 1, got }), 'amai.best': '350' } });
      // いま開いているカードの絵（canvas）の状態を読む
      const probe = (sel) => page.evaluate((sel) => {
        const card = document.querySelector('#card');
        const cvs = [...card.querySelectorAll(`${sel} canvas`)];
        const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10]; };
        const lis = [...card.querySelectorAll(`${sel} > li`)];
        return { n: cvs.length, painted: cvs.filter((c) => c.dataset.lazy === '0').length, unpainted: cvs.filter((c) => c.dataset.lazy === '1').length, sizes: cvs.map(r), lis: lis.map((e) => Math.round(e.getBoundingClientRect().height * 10) / 10) };
      }, sel);
      // 少しずつ下までスクロールする。IntersectionObserver は描画のコマごとに見えている所を調べるので、実時間で間を空ける（早送りの時計の中では間が 0 になり、途中の絵を飛ばしてしまう）
      const scrollAll = async () => {
        const h = await page.evaluate(() => {
          const card = document.querySelector('#card');
          const sc = [document.querySelector('#overlay'), card, ...card.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY));
          if (!sc) return 0;
          sc.dataset.scAll = '1';
          return sc.scrollHeight;
        });
        if (!h) return false;
        // 一歩ごとに、いま画面に見えている絵が描かれるまで待つ（画面の描画が遅れている間に先へ進むと、途中の絵を飛ばしてしまう。人が止まって見るのと同じ）
        const visibleUnpainted = () => page.evaluate(() => [...document.querySelectorAll('#card canvas[data-lazy="1"]')].filter((c) => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length);
        for (let y = 0; y <= h; y += 250) {
          await page.evaluate((y) => { document.querySelector('[data-sc-all]').scrollTop = y; }, y);
          for (let i = 0; i < 40; i++) { await sleep(50); if ((await visibleUnpainted()) === 0) break; }
        }
        await page.evaluate(() => { const e = document.querySelector('[data-sc-all]'); e.scrollTop = e.scrollHeight; delete e.dataset.scAll; });
        return true;
      };
      // スクロールのあと、描き終わるまで待つ（IntersectionObserver の知らせは実際の描画のコマごとに来る。早送りの時計では進まないので、実時間で待つ）
      const settleAll = async (sel) => { for (let i = 0; i < 40; i++) { await sleep(100); const q = await probe(sel); if (q.unpainted === 0) break; } };
      const lastInk = (sel) => page.evaluate((sel) => {
        const cvs = [...document.querySelectorAll(`#card ${sel} canvas`)], c = cvs[cvs.length - 1];
        if (!c) return -1;
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) k++;
        return k;
      }, sel);
      for (const [name, btn, sel, total] of [['ずかん', '#bookBtn', 'ul.book', LG.PICTURE_ORDER.length], ['面えらび', '#selectBtn', 'ul.levels', 350]]) {
        await page.click(btn); await wait(page, 100);
        let a = await probe(sel);
        for (let i = 0; i < 40 && a.painted < 1; i++) { await sleep(50); a = await probe(sel); }   // 最初の 1 枚が描かれるまで実時間で待つ（最大 2 秒）
        const ahead = await page.evaluate((sel) => [...document.querySelectorAll(`#card ${sel} canvas`)].filter((c) => c.dataset.lazy === '0' && c.getBoundingClientRect().top > innerHeight).length, sel);
        check(`${name}：開いた直後、見えている所より下にも描かれたマスがある（先読みが効いている。${ahead} 枚）`, ahead > 0, ahead);
        check(`${name}：開いた直後は絵が ${a.n} 個のうち一部だけ描かれている（描いた ${a.painted}・まだ ${a.unpainted}）。最初の 1 枚は描かれている`, a.n === total && a.painted >= 1 && a.unpainted > 0 && a.painted < a.n, { n: a.n, painted: a.painted });
        const d0 = await page.evaluate((sel) => { const c = document.querySelector(`#card ${sel} canvas[data-lazy="0"]`); return c ? c.toDataURL() : ''; }, sel);
        check(`${name}：描いた絵が空でない（最初の 1 枚）`, d0.length > 500, d0.length);
        const sc = await scrollAll(); await settleAll(sel);
        const b = await probe(sel);
        check(`${name}：下までスクロールすると全部（${b.n}）の絵が描かれる（まだ ${b.unpainted}）・最後のマスの絵に色が入る（${await lastInk(sel)} ドット）`, sc && b.painted === b.n && b.unpainted === 0 && (await lastInk(sel)) > 0, { b: [b.n, b.painted], sc });
        const same = JSON.stringify(a.sizes) === JSON.stringify(b.sizes) && JSON.stringify(a.lis) === JSON.stringify(b.lis);
        check(`${name}：空のわくは描いたあとと同じ大きさ（絵 ${b.n} 個・マス ${b.lis.length} 個）でレイアウトが動かない`, same, { sizesSame: JSON.stringify(a.sizes) === JSON.stringify(b.sizes), lisSame: JSON.stringify(a.lis) === JSON.stringify(b.lis) });
        const lastUrl = await page.evaluate((sel) => { const c = [...document.querySelectorAll(`#card ${sel} canvas`)].pop(); return c.toDataURL(); }, sel);
        await page.click('#card [data-cmd="close"]'); await wait(page, 200);
        await page.click(btn); await wait(page, 100);
        await scrollAll(); await settleAll(sel);
        const lastUrl2 = await page.evaluate((sel) => { const c = [...document.querySelectorAll(`#card ${sel} canvas`)].pop(); return c.toDataURL(); }, sel);
        const b2 = await probe(sel);
        check(`${name}：閉じて開き直しても（覚えた絵を使い回して）全部描かれ、同じ絵になる`, b2.painted === b2.n && lastUrl === lastUrl2, { painted: b2.painted, n: b2.n });
        await page.click('#card [data-cmd="close"]'); await wait(page, 200);
      }
      await ctx.close();
    },
  },
  {
    id: 'AW33', tier: 'full', flaky: { why: 'CPU 6 倍遅くで開く時間（実時間）を測る', checks: /CPU 6 倍遅くで開くのに/ }, title: 'あまいもの ずかん・面えらびを開く時間：CPU 6 倍遅く（iPhone SE 相当）・375×667 で、350 枚そろいのずかんと、ベスト 350 の面えらびを開いて 2 コマ描き終わるまでが 1.8 秒以内（v63 までは約 3〜5 秒。目標は 1 秒。性能は揺れるので余裕を持つ）。Chromium だけ',
    async run({ browser, check, root }) {
      if (!IS_CHROMIUM) { check('対象外（CDP の CPU 制限は Chromium だけ）', true); return; }
      const LG = loadLogic(root);
      const got = {}; for (const p of LG.PICTURE_ORDER) got[p.id] = 1;
      const v = custom(375, 667, null, 'iPhone 8 375×667');
      for (const [name, btn] of [['ずかん', '#bookBtn'], ['面えらび', '#selectBtn']]) {
        const ms = [];
        for (let i = 0; i < 3; i++) {
          const { ctx, page } = await newPage(browser, v, `AW33 ${name} ${i}`);   // 実時間で測るので clock は使わない
          await gotoG(page, { 'amai.book': J({ v: 1, got }), 'amai.best': '350' });
          const cdp = await ctx.newCDPSession(page);
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
          ms.push(Math.round(await page.evaluate(async (btn) => {
            const t0 = performance.now();
            document.querySelector(btn).click();
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            return performance.now() - t0;
          }, btn)));
          await ctx.close();
        }
        const best = Math.min(...ms);
        check(`${name}：CPU 6 倍遅くで開くのに ${ms.join('・')} ms（3 回のうち一番速い ${best} ms が 1800 ms 以内）`, best <= 1800, ms);
      }
    },
  },
  // ---------- ちょうせんモード（2026-11-05。計画書 docs/plans/amai-challenge.md §1・契約 §3.5） ----------
  {
    id: 'AW34', tier: 'full', title: 'あまいもの ちょうせん：クリアした 1〜350 面を押すと［ふつうで あそぶ］［ちょうせん］のカード（まだの面はふつうだけ）。ちょうせんは わく 2 つ・1手もどすは何回でも（2026-11-10 から。前は 3 回まで）でボタンは「1手もどす」だけ・はじめのヒントに「もどすと きんの わは つかないよ」。途中は amai.chal に保存し、開き直すと ちょうせんの続き（2026-11-22 から。前は途中の保存なし）・amai.save は書き換えない。クリアで「ちょうせん クリア！」・amai.gold に入り、面えらびとずかんに金の花輪（ふつうの花輪もあれば ふつうと金を1つずつ並べる）・ベストは変わらない・つぎの めんへ はふつうの次の面。ふつうで遊ぶ面の進み方は今までどおり。壊れた amai.gold でも落ちない',
    async run({ browser, check }) {
      // 途中の保存は、ページの AmaiLogic.makeSave で今の絵の目印（picSig。課題 AM-18）つきで作る（目印が無いと 3 面からは最初から始まる）
      const { PO, save0 } = await (async () => { const { ctx, page } = await openG(browser, 'AW34 絵'); const r = await page.evaluate(() => { const L = window.AmaiLogic; const ids = L.PICTURE_ORDER.map((x) => x.id); return { PO: ids, save0: L.makeSave(11, { id: ids[10], mirror: false, repeat: false }, [[0, 0]], 3) }; }); await ctx.close(); return r; })();
      const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
      const base = { 'amai.best': '10', 'amai.book': J({ v: 1, got }), 'amai.clean': J({ v: 1, ids: [PO[4], PO[6]] }), 'amai.gold': J({ v: 1, ids: [PO[2]] }), 'amai.save': save0 };   // 3 面の絵は金だけ（clean に無い）
      const { ctx, page } = await openG(browser, 'AW34', { extra: base });
      const pickLv = async (n) => { await page.evaluate((n) => document.querySelector(`#card ul.levels button[data-level="${n}"]`)?.click(), n); await wait(page, 200); };
      const visSlots = () => page.evaluate(() => [...document.querySelectorAll('#slots .slot')].filter((e) => !e.hidden && e.getBoundingClientRect().width > 0).length);
      const undoInfo = () => page.evaluate(() => { const b = document.querySelector('#undoBtn'); return { dis: b.disabled, text: b.textContent.replace(/\s+/g, ''), label: b.getAttribute('aria-label') || '' }; });
      const s0 = await gs(page);
      check(`保存の続き（11 面・押した 1）から始まる（${s0.level}・${s0.presses}）・ちょうせんでない・わく 3`, s0.level === 11 && s0.presses === 1 && s0.challenge === false && s0.slotCount === 3, s0);
      // まだクリアしていない面（11 面＝ベスト＋1）は ふつうだけ（今までの確かめ）
      await page.click('#selectBtn'); await wait(page, 150);
      const gotLis = await page.evaluate(() => [...document.querySelectorAll('#card ul.levels li[data-got="1"]')].map((l) => Number(l.dataset.level)));
      check(`クリアしたことのある面に data-got（${J(gotLis)}）`, J(gotLis) === J([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), gotLis);
      const gn = await page.evaluate(() => { const n = document.querySelector('#card p.gnote'); return n ? { t: n.textContent.trim(), gold: !!n.querySelector('.wreath.gold') } : null; });
      check(`面えらびに金の花輪の説明の行（${J(gn)}）`, !!gn && gn.gold && /ちょうせん クリア/.test(gn.t), gn);
      await pickLv(5);
      const oc = await overlayInfo(page);
      check(`クリアした 5 面を押すと［ふつうで あそぶ］［ちょうせん］［やめる］のカード（${oc.text}）・途中なら「とちゅうは きえるよ」`, oc.cmds.includes('playNormal') && oc.cmds.includes('playChal') && oc.cmds.includes('close') && /5 めんを あそぶ/.test(oc.text) && /わくが 2つ/.test(oc.text) && /とちゅうは きえる/.test(oc.text) && !/ほぞんは ないよ/.test(oc.text) && /ふつうの とちゅうは のこる/.test(oc.text), oc);
      const btnH = await page.evaluate(() => [...document.querySelectorAll('#card [data-cmd="playNormal"], #card [data-cmd="playChal"]')].map((b) => Math.round(b.getBoundingClientRect().height)));
      check(`2 つのボタンが 44px 以上（${J(btnH)}）`, btnH.length === 2 && btnH.every((h) => h >= 44), btnH);
      await clickCmd(page, 'close'); await wait(page, 150);
      check('「やめる」で面えらびの一覧に戻る', (await gs(page)).overlay === 'select', null);
      // F-5：1・2 面は ちょうせんの選びが出ない（3 面から）
      for (const lv of [1, 2, 3]) {
        await pickLv(lv);
        const oc12 = await overlayInfo(page);
        const hasChal = oc12.cmds.includes('playChal');
        check(`${lv} 面を押すと［ちょうせん］は ${lv >= 3 ? '出る' : '出ない'}（${J(oc12.cmds)}）`, hasChal === (lv >= 3), oc12);
        if (oc12.cmds.includes('close')) { await clickCmd(page, 'close'); await wait(page, 150); }
        else { await page.click('#selectBtn'); await wait(page, 150); }
        if ((await gs(page)).overlay !== 'select') { await page.click('#selectBtn'); await wait(page, 150); }
      }
      await page.keyboard.press('Escape'); await wait(page, 150);
      // 251〜350 面も ちょうせんできる（2026-12-07。クリアして ずかんにある面だけ）：ベスト 300・ずかんに 260 面の絵があり 280 面の絵は無い
      await gotoG(page, { ...base, 'amai.best': '300', 'amai.book': J({ v: 1, got: { ...got, [PO[259]]: 1 } }), 'amai.save': null });
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(260);
      const oc260 = await overlayInfo(page);
      check(`クリアした 260 面（251〜350 面の中）を押すと［ふつうで あそぶ］［ちょうせん］のカード（${J(oc260.cmds)}）`, oc260.cmds.includes('playNormal') && oc260.cmds.includes('playChal'), oc260);
      await clickCmd(page, 'playChal'); await wait(page, 300);
      const c260 = await gs(page);
      check(`ちょうせんの 260 面（${c260.level}・challenge ${c260.challenge}）：わく 2 つ（${c260.slotCount}）・絵 ${c260.picture}`, c260.level === 260 && c260.challenge === true && c260.slotCount === 2 && c260.picture === PO[259], c260);
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(280);
      const oc280 = await overlayInfo(page);
      check(`まだクリアしていない 280 面を押しても ちょうせんは出ない（${J(oc280.cmds)}）`, !oc280.cmds.includes('playChal'), oc280);
      await gotoG(page, base);
      // ちょうせんで始める
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(5);
      await clickCmd(page, 'playChal'); await wait(page, 300);
      const c0 = await gs(page);
      const u0 = await undoInfo(page);
      check(`ちょうせんの 5 面（${c0.level}・challenge ${c0.challenge}）：わく 2 つ（state ${c0.slotCount}・見えている .slot ${await visSlots()}）・ボタンは「1手もどす」だけ（${u0.text}・のこりの回数なし）・押した数 0 なので押せない・ヒント「${c0.hint}」`, c0.level === 5 && c0.challenge === true && c0.slotCount === 2 && (await visSlots()) === 2 && u0.text === '1手もどす' && !('chalUndo' in c0) && u0.dis && c0.overlay === null && /もどすと きんの わは つかないよ/.test(c0.hint), { c0, u0 });
      const tag = await page.evaluate(() => { const t = document.querySelector('.hud .chaltag'); return t ? getComputedStyle(t).display !== 'none' : false; });
      check(`上の行に「ちょうせん」の札が出る（${tag}）`, tag, null);
      check(`ちょうせんを始めても途中の保存（amai.save）は ふつうの 11 面のまま`, (await stored(page, 'amai.save')) === save0, await stored(page, 'amai.save'));
      // 1手もどすは何回でも（2026-11-10 から。前は 3 回まで）。使うと chalUsed（金の花輪は付かない）
      const sol = await solutionOf(page);
      const counts = [], hints = [];
      for (let k = 0; k < 4; k++) {
        await settleG(page); await pressCol(page, sol[0]); await skipG(page);
        await page.click('#undoBtn'); await wait(page, 150);
        const g = await gs(page); counts.push(g.presses);
        hints.push(await hintText(page));
      }
      check(`はじめて もどした 1 回だけヒントが「もどしたので きんの わは つかないよ」になる（2 回目からは出さない。${J(hints)}）`, /もどしたので きんの わは つかないよ/.test(hints[0] || '') && hints.slice(1).every((h) => !/もどしたので/.test(h || '')), hints);
      await settleG(page); await pressCol(page, sol[0]); await skipG(page);
      const g4 = await gs(page);
      const u4 = await undoInfo(page);
      await page.keyboard.press('u'); await wait(page, 150);
      const g5 = await gs(page);
      check(`押す→もどすを 4 回（押した数 ${J(counts)}）・5 回目も押せて（disabled ${u4.dis}・${u4.text}）キーの U で戻る（${g5.presses}）・もどした印 chalUsed（${g5.chalUsed}）`, J(counts) === J([0, 0, 0, 0]) && g4.presses === 1 && !u4.dis && u4.text === '1手もどす' && g5.presses === 0 && g4.canUndo && g5.chalUsed === true, { counts, g4, u4, g5 });
      check('ちょうせんの間は押しても amai.save を書かない', (await stored(page, 'amai.save')) === save0, await stored(page, 'amai.save'));
      // やりなおしで もどした印が消える（押した数 1 にしてから）
      await settleG(page); await pressCol(page, sol[0]); await skipG(page);
      await page.click('#restartBtn'); await wait(page, 150);
      await clickCmd(page, 'restartYes'); await wait(page, 300);
      const r0 = await gs(page);
      check(`やりなおしで もどした印が消え（chalUsed ${r0.chalUsed}）、ちょうせんのまま（${r0.challenge}・わく ${r0.slotCount}）・押した数 0`, r0.chalUsed === false && r0.challenge === true && r0.slotCount === 2 && r0.presses === 0 && r0.level === 5, r0);
      // 途中で開き直すと ちょうせんの続き（2026-11-22 から。前は ふつうの続き）。amai.save は ふつうの 11 面のまま
      await settleG(page); await pressCol(page, sol[0]); await skipG(page);
      await page.reload(); await wait(page, 300);
      const rl = await gs(page);
      check(`ちょうせんの途中で開き直すと ちょうせんの続き（${rl.level} 面・押した ${rl.presses}・challenge ${rl.challenge}・わく ${rl.slotCount}）・amai.save は 11 面のまま`, rl.level === 5 && rl.presses === 1 && rl.challenge === true && rl.slotCount === 2 && (await stored(page, 'amai.save')) === save0, rl);
      // ちょうせんでクリア
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(5);
      await clickCmd(page, 'playChal'); await wait(page, 300);
      await page.evaluate(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d; return Promise.resolve(); }; navigator.canShare = () => false; });
      const { s: cl } = await solveToClear(page);
      await wait(page, 600);
      const cc = await overlayInfo(page);
      const cardW = await page.evaluate(() => [...document.querySelectorAll('#card p.clean.gold .wreath')].map((w) => w.classList.contains('gold')));
      check(`クリアのカード：5 面の絵は amai.clean にもあるので 小さな花輪が 2 つ（ふつう→金。${J(cardW)}）`, J(cardW) === J([false, true]), cardW);
      const gold = JSON.parse((await stored(page, 'amai.gold')) || 'null');
      const book = JSON.parse((await stored(page, 'amai.book')) || '{}');
      check(`ちょうせんでクリア（${cl.overlay}）：カードに「ちょうせん クリア！」・「1手もどし なし！」は出さない（${cc.text}）`, cl.overlay === 'clear' && /5 めん クリア！/.test(cc.text) && /ちょうせん クリア！/.test(cc.text) && !/1手もどし なし！/.test(cc.text), cc);
      check(`amai.gold に 5 面の絵（${J(gold)}）・ずかんの回数が 2（${book.got && book.got[PO[4]]}）・ベストは 10 のまま（${await stored(page, 'amai.best')}）・amai.clean は変えない・amai.save は 11 面のまま`, J(gold) === J({ v: 1, ids: [PO[2], PO[4]] }) && book.got[PO[4]] === 2 && (await stored(page, 'amai.best')) === '10' && (await stored(page, 'amai.clean')) === base['amai.clean'] && (await stored(page, 'amai.save')) === save0, { gold, book });
      await clickCmd(page, 'share'); await wait(page, 200);
      const sh = await page.evaluate(() => window.__shared && window.__shared.text);
      check(`ともだちに おくる の文に「ちょうせん」（${sh}）`, /5めん ちょうせん クリア！/.test(sh || ''), sh);
      await page.evaluate(() => document.querySelector('.share-note')?.click());
      // ずかん：金の花輪
      await clickCmd(page, 'book'); await wait(page, 200);
      const bk = await page.evaluate(() => [...document.querySelectorAll('#card ul.book li')].filter((l) => l.querySelector('.wreath')).map((l) => ({ id: l.dataset.id, gold: l.dataset.gold === '1', clean: l.dataset.clean === '1', g: !!l.querySelector('.wreath.gold'), n: l.querySelectorAll('.wreath').length, lr: (() => { const c = l.querySelector('.wreath:not(.gold)'), g = l.querySelector('.wreath.gold'); return c && g ? c.getBoundingClientRect().left < g.getBoundingClientRect().left : null; })(), sr: l.querySelector('.sr')?.textContent || '' })));
      const bgn = await page.evaluate(() => !!document.querySelector('#card p.gnote .wreath.gold'));
      check(`ずかん：3 面の絵は金だけ（n:1）、5 面の絵は ふつう＋金の 2 つ（左がふつう・右が金・読み上げ「1手もどし なし・ちょうせん クリア」）、7 面の絵はふつう 1 つ（${J(bk)}）・金の説明の行（${bgn}）`, bgn && J(bk) === J([{ id: PO[2], gold: true, clean: false, g: true, n: 1, lr: null, sr: '（ちょうせん クリア）' }, { id: PO[4], gold: true, clean: true, g: true, n: 2, lr: true, sr: '（1手もどし なし・ちょうせん クリア）' }, { id: PO[6], gold: false, clean: true, g: false, n: 1, lr: null, sr: '（1手もどし なし）' }]), bk);
      await clickCmd(page, 'close'); await wait(page, 150);
      // つぎの めんへ（2026-11-22 から［ふつうの つづき］＝amai.save の面。ここでは amai.save（起動で書いた 11 面）の続き。保存が無いときの 6 面は AW44 ②）
      await clickCmd(page, 'next'); await wait(page, 300);
      const n6 = await gs(page);
      check(`［ふつうの つづき］は ふつうの 11 面（${n6.level}・challenge ${n6.challenge}・わく ${n6.slotCount}・見えている .slot ${await visSlots()}）・ボタンは「1手もどす」だけ`, n6.level === 11 && n6.challenge === false && n6.slotCount === 3 && (await visSlots()) === 3 && (await undoInfo(page)).text === '1手もどす', n6);
      // 面えらび：金の花輪が先
      await page.click('#selectBtn'); await wait(page, 150);
      const sl = await page.evaluate(() => [...document.querySelectorAll('#card ul.levels li')].filter((l) => l.querySelector('.wreath')).map((l) => ({ lv: Number(l.dataset.level), gold: l.dataset.gold === '1', clean: l.dataset.clean === '1', g: !!l.querySelector('.wreath.gold'), n: l.querySelectorAll('.wreath').length, lr: (() => { const c = l.querySelector('.wreath:not(.gold)'), g = l.querySelector('.wreath.gold'); return c && g ? c.getBoundingClientRect().left < g.getBoundingClientRect().left : null; })(), label: l.querySelector('button').getAttribute('aria-label') })));
      check(`面えらび：3 面は金だけ（n:1）、5 面は ふつう＋金の 2 つ（左がふつう・右が金。「1手もどし なし」「ちょうせん クリア」）、7 面はふつう 1 つ（${J(sl)}）`, sl.length === 3 && sl[0].lv === 3 && sl[0].gold && sl[0].g && !sl[0].clean && sl[0].n === 1 && sl[1].lv === 5 && sl[1].n === 2 && sl[1].gold && sl[1].clean && sl[1].g && sl[1].lr === true && /ちょうせん クリア/.test(sl[1].label) && /1手もどし なし/.test(sl[1].label) && sl[2].lv === 7 && sl[2].clean && !sl[2].g && sl[2].n === 1, sl);
      // ふつうで あそぶ：今までどおりの進み方（ベストは変わらず、つぎは選んだ面の次）
      await pickLv(3);
      await clickCmd(page, 'playNormal'); await wait(page, 300);
      const p3 = await gs(page);
      check(`［ふつうで あそぶ］で 3 面のふつう（${p3.level}・challenge ${p3.challenge}・わく ${p3.slotCount}）・途中の保存は 3 面`, p3.level === 3 && !p3.challenge && p3.slotCount === 3 && JSON.parse(await stored(page, 'amai.save')).level === 3, p3);
      const { s: c3 } = await solveToClear(page);
      await wait(page, 600);
      await clickCmd(page, 'next'); await wait(page, 300);
      const n4 = await gs(page);
      check(`ふつうの 3 面クリア（${c3.overlay}）でベストは 10 のまま・「つぎの めんへ」は 4 面のふつう（${n4.level}・${n4.challenge}）・amai.gold は変わらない`, c3.overlay === 'clear' && (await stored(page, 'amai.best')) === '10' && n4.level === 4 && !n4.challenge && J(JSON.parse(await stored(page, 'amai.gold'))) === J({ v: 1, ids: [PO[2], PO[4]] }), n4);
      // まだの面（ベスト＋1）は確かめのカードなしで ふつう（押した数 0）
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(11);
      const s11 = await gs(page);
      check(`まだクリアしていない 11 面は ふつうだけ（カードなしで始まる。${s11.level}・${s11.overlay}・${s11.challenge}）`, s11.level === 11 && s11.overlay === null && !s11.challenge, s11);
      // 壊れた amai.gold
      for (const bad of ['{', '[1]', J({ v: 1, ids: 'x' }), J({ v: 1, ids: [null, 5, 'Bad', PO[8]] })]) {
        await gotoG(page, { ...base, 'amai.gold': bad, 'amai.save': null });
        await page.click('#selectBtn'); await wait(page, 150);
        const a = await page.evaluate(() => ({ kind: document.querySelector('#card')?.dataset.kind, gold: [...document.querySelectorAll('#card ul.levels li[data-gold="1"]')].map((l) => Number(l.dataset.level)) }));
        await page.keyboard.press('Escape'); await wait(page, 150);
        await page.click('#bookBtn'); await wait(page, 150);
        const b = await page.evaluate(() => ({ kind: document.querySelector('#card')?.dataset.kind, gold: [...document.querySelectorAll('#card ul.book li[data-gold="1"]')].map((l) => l.dataset.id) }));
        await page.keyboard.press('Escape'); await wait(page, 150);
        const want = bad.includes(PO[8]) ? [9] : [];
        check(`壊れた amai.gold（${bad}）でも面えらび（${a.kind}）・ずかん（${b.kind}）が開き、金の花輪は読める id だけ（${J(a.gold)}・${J(b.gold)}）`, a.kind === 'select' && b.kind === 'book' && J(a.gold) === J(want) && b.gold.length === want.length, { a, b });
      }
      await ctx.close();
    },
  },
  {
    id: 'AW35', tier: 'full', title: 'あまいもの ちょうせんの小さい画面（SE 縦 320×568・SE 横）：わく 2 つ・「1手もどす」のボタン（2026-11-10 から のこりの回数なし）・「ちょうせん」の札・選ぶカード・クリアのカード（［つぎも ちょうせん］つき）・ちょうせんの うごかせないのカードが崩れない（44px 以上・12px 以上・はみ出さない・横スクロールなし）',
    async run({ browser, check }) {
      const PO = await (async () => { const { ctx, page } = await openG(browser, 'AW35 絵'); const ids = await page.evaluate(() => window.AmaiLogic.PICTURE_ORDER.map((x) => x.id)); await ctx.close(); return ids; })();
      const got = {}; PO.slice(0, 40).forEach((id) => { got[id] = 1; });
      for (const v of [view('SE', 'p', 'app'), view('SE', 'l', 'app')]) {
        const extra = { 'amai.best': '40', 'amai.book': J({ v: 1, got }), 'amai.save': null };
        const { ctx, page } = await openG(browser, `AW35 ${v.label}`, { v, extra });
        await page.click('#selectBtn'); await wait(page, 150);
        await page.evaluate(() => document.querySelector('#card ul.levels button[data-level="37"]')?.click()); await wait(page, 200);
        const pc = await overlayProbe(page, v.safe);
        const mn = await page.evaluate(() => { const n = document.querySelector('#card p.modenote'); return n ? { sw: n.scrollWidth, cw: n.clientWidth, fs: parseFloat(getComputedStyle(n).fontSize) } : null; });
        check(`${v.label}：選ぶカード（${J(pc.btns.map((b) => b.cmd))}）の見出しが切れず、全ボタンに届き 44px 以上・説明の字が 12px 以上ではみ出さない`, overlayOk(pc) && pc.btns.some((b) => b.cmd === 'playChal') && !!mn && mn.fs >= 12 && mn.sw <= mn.cw + 1, { pc, mn });
        await clickCmd(page, 'playChal'); await wait(page, 300);
        const sol = await solutionOf(page);
        await settleG(page); await pressCol(page, sol[0]); await skipG(page);
        await page.click('#undoBtn'); await wait(page, 150);
        const lay = await page.evaluate((safe) => {
          const [t, r, b, l] = safe || [0, 0, 0, 0];
          const R = (e) => e.getBoundingClientRect();
          const slots = [...document.querySelectorAll('#slots .slot')].filter((e) => !e.hidden).map((e) => { const q = R(e); return { w: q.width, h: q.height, l: q.left, r: q.right, t: q.top, b: q.bottom }; });
          const grid = R(document.querySelector('#grid')), pic = R(document.querySelector('#picBox')), tools = R(document.querySelector('#tools'));
          const u = document.querySelector('#undoBtn'), uq = R(u);
          const hud = document.querySelector('.hud'), tag = document.querySelector('.hud .chaltag'), tq = R(tag), hq = R(hud);
          const fsAll = [u, tag].map((e) => parseFloat(getComputedStyle(e).fontSize));
          return {
            slots, overlapGrid: slots.some((s) => s.b > grid.top + 0.5), inside: slots.every((s) => s.l >= l - 0.5 && s.r <= innerWidth - r + 0.5 && s.t >= t - 0.5),
            undo: { w: uq.width, h: uq.height, sw: u.scrollWidth, cw: u.clientWidth, sh: u.scrollHeight, ch: u.clientHeight, text: u.textContent.replace(/\s+/g, '') },
            tagIn: tq.left >= hq.left - 0.5 && tq.right <= hq.right + 0.5 && tq.width > 0, hudOver: hud.scrollWidth > hud.clientWidth + 1, fs: fsAll,
            toolsIn: tools.bottom <= innerHeight - b + 0.5, picIn: pic.top >= 0, hs: document.documentElement.scrollWidth > innerWidth,
          };
        }, v.safe);
        check(`${v.label}：わく 2 つ（${J(lay.slots.map((s) => [Math.round(s.w), Math.round(s.h)]))}）が 44px 以上・画面内・格子と重ならない`, lay.slots.length === 2 && lay.slots.every((s) => s.w >= 43.5 && s.h >= 43.5) && lay.inside && !lay.overlapGrid, lay);
        check(`${v.label}：「1手もどす」（${lay.undo.text}。のこりの回数なし）が 44px 以上でボタンに収まり、字が 12px 以上（${J(lay.fs)}）・「ちょうせん」の札が上の行に収まる・横スクロールなし`, lay.undo.text === '1手もどす' && lay.undo.w >= 43.5 && lay.undo.h >= 43.5 && lay.undo.sw <= lay.undo.cw + 1 && lay.undo.sh <= lay.undo.ch + 1 && lay.fs.every((f) => f >= 12) && lay.tagIn && !lay.hudOver && lay.toolsIn && !lay.hs, lay);
        // もどしは何回でも（3 回もどしても押せる）
        for (let k = 0; k < 3; k++) { await settleG(page); await pressCol(page, sol[0]); await skipG(page); await page.click('#undoBtn'); await wait(page, 150); }
        await settleG(page); await pressCol(page, sol[0]); await skipG(page);
        const g0 = await gs(page);
        check(`${v.label}：4 回もどしても（押した数 ${g0.presses}・わく ${g0.slotCount}）1手もどすは押せる`, g0.presses === 1 && g0.slotCount === 2 && !(await page.evaluate(() => document.querySelector('#undoBtn').disabled)), g0);
        // うごかせないのカード：ちょうせんでも ふつうと同じ［1手もどす］［やりなおし］（わく 2 つを待つ箱で埋めた局面を setState で入れる。押した数 0 なので［だいじょうぶな ところまで もどす］は出ない）
        const ms = await makeStuckState(page, { challenge: true });
        for (let i = 0; i < 30 && (await gs(page)).overlay !== 'stuck'; i++) { await skipG(page); await wait(page, 100); }
        const gs0 = await gs(page);
        const sp = await overlayProbe(page, v.safe);
        const oi = await overlayInfo(page);
        const hint = await hintText(page);
        check(`${v.label}：ちょうせんの うごかせないカード（${oi.text}）は［1手もどす］［やりなおし］・44px 以上で届く・案内は「したの ボタンを えらんでね」（${hint}）`, ms.ok && gs0.overlay === 'stuck' && gs0.slotCount === 2 && gs0.challenge && overlayOk(sp) && J(oi.cmds) === J(['undo', 'restart']) && /したの ボタンを えらんでね/.test(oi.text) && /したの ボタンを えらんでね/.test(hint || ''), { ms, sp, oi, hint });
        // もとの ちょうせんの面へ（setState の局面のやりなおしは、入れた局面に戻るだけなので、開き直して面えらびから選び直す）
        await gotoG(page, extra);
        await page.click('#selectBtn'); await wait(page, 150);
        await page.evaluate(() => document.querySelector('#card ul.levels button[data-level="37"]')?.click()); await wait(page, 200);
        await clickCmd(page, 'playChal'); await wait(page, 300);
        const { s } = await solveToClear(page);
        await wait(page, 600);
        const cp = await overlayProbe(page, v.safe);
        const gl = await page.evaluate(() => { const g = document.querySelector('#card p.clean.gold'); return g ? { sw: g.scrollWidth, cw: g.clientWidth, fs: parseFloat(getComputedStyle(g).fontSize) } : null; });
        check(`${v.label}：ちょうせんのクリアのカード（${J(cp.btns.map((b) => b.cmd))}）が崩れず、「ちょうせん クリア！」がはみ出さない（${J(gl)}）`, s.overlay === 'clear' && overlayOk(cp) && !!gl && gl.fs >= 12 && gl.sw <= gl.cw + 1, { cp, gl });
        await ctx.close();
      }
      // 名前のいちばん長い 198 面（はなばたけで ぺんぎんが じてんしゃに のる 22 字・3 行。2026-11-10 の並べ替えと足した絵の前は 161 面の 21 字）の もどした ちょうせんのクリア：SE 縦と Safari（320×454）で全部のボタンがスクロールなしで押せる（2026-11-10 技術 H-3・UX M1・L4）
      const gotAll = {}; PO.slice(0, 200).forEach((id) => { gotAll[id] = 1; });
      for (const v of [view('SE', 'p', 'app'), view('SE', 'p', 'safari')]) {
        const extra = { 'amai.best': '200', 'amai.book': J({ v: 1, got: gotAll }), 'amai.save': null };
        const { ctx, page } = await openG(browser, `AW35 198 面 ${v.label}`, { v, extra });
        await page.evaluate(() => window.AmaiGame.setLevel(198, { challenge: true })); await wait(page, 300);
        const sol = await solutionOf(page);
        await settleG(page); await pressCol(page, sol[0]); await skipG(page);
        await page.click('#undoBtn'); await wait(page, 150);
        const { s } = await solveToClear(page);
        await wait(page, 600);
        const cp = await overlayProbe(page, v.safe);
        const oi = await overlayInfo(page);
        check(`${v.label}：198 面（名前が 3 行）の もどした ちょうせんのクリアのカード（${J(cp.btns.map((b) => b.cmd))}・card ${cp.sh}/${cp.ch}）で、全部のボタンがスクロールなしで押せる・「もどしたので きんの わは つかないよ」あり`, s.overlay === 'clear' && overlayOk(cp) && cp.fit && /もどしたので きんの わは つかないよ/.test(oi.text), { cp, oi });
        await ctx.close();
      }
    },
  },
  {
    id: 'AW36', tier: 'smoke', title: 'あまいもの 12 色（2026-11-05 に足した こいみどり D・むらさき V）：setState で D・V の絵と箱を入れると、手前・奥・わくの箱に印（つき・しずく）の SVG が描かれ、aria-label・わくの説明に色の名前と印、絵の canvas に D・V の色が出る。押して運ぶと減る',
    async run({ browser, check, root }) {
      const LG = loadLogic(root);
      const D = LG.COLORS.findIndex((c) => c.letter === 'D'), V = LG.COLORS.findIndex((c) => c.letter === 'V');
      check(`COLORS に D（${D}）・V（${V}）がある`, D === 10 && V === 11 && LG.COLORS[D].mark === 'moon' && LG.COLORS[V].mark === 'drop', LG.COLORS.slice(10));
      const { ctx, page } = await openG(browser, 'AW36', { v: SMOKE_V() });
      // 5×3 の絵：まわりが D（12 個）、まん中が V（3 個）。箱：1 列目 手前 D4・奥 V3、2 列目 D4、わく D4
      const map = ['DDDDD', 'DVVVD', 'DDDDD'];
      const put = await page.evaluate(({ map, D, V }) => {
        const G = window.AmaiGame, W = map[0].length, H = map.length;
        const cells = map.join('').split('').map((ch) => (ch === 'D' ? D : V));
        const s = { level: 7, W, H, picture: 'test', mirror: false, repeat: false, cells, total: cells.length, left: cells.length,
          cols: [[{ id: 1, color: D, count: 4, lid: false, ice: 0 }, { id: 2, color: V, count: 3, lid: false, ice: 0 }], [{ id: 3, color: D, count: 4, lid: false, ice: 0 }], [], []],
          slots: [{ id: 4, color: D, count: 4 }, null, null], t: 0, presses: 0, won: false };
        return G.setState(s) === true;
      }, { map, D, V });
      check('D・V の局面を setState で入れられる（validateState が色 10・11 を受け付ける）', put, null);
      await skipG(page); await wait(page, 150);
      const dom = await page.evaluate(() => {
        const one = (e) => { const sv = e.querySelector('svg.bmark'); const pa = sv && sv.querySelector('path'); return { color: e.dataset.color, mark: e.dataset.mark, svg: sv ? sv.dataset.mark : null, d: pa ? pa.getAttribute('d') : '', fill: pa ? pa.getAttribute('fill') : '', label: e.getAttribute('aria-label') || '', w: sv ? sv.getBoundingClientRect().width : 0 }; };
        return {
          front: [...document.querySelectorAll('#grid .box.front')].filter((e) => !e.closest('[hidden]') && e.dataset.color !== '').map(one),
          back: [...document.querySelectorAll('#grid .box.back')].filter((e) => !e.closest('[hidden]') && e.dataset.color !== '').map(one),
          slot: (() => { const e = document.querySelector('#slots .slot[data-slot="0"]'); const b = e && e.querySelector('.sbox, .box'); return { color: e ? e.dataset.color : '', sr: e?.querySelector('.sr')?.textContent.trim() ?? '', svg: b?.querySelector('svg.bmark')?.dataset.mark ?? null }; })(),
        };
      });
      const MD = await page.evaluate(() => window.AmaiRender && window.AmaiRender.MARK_D);
      const fD = dom.front.find((x) => x.color === String(D)), bV = dom.back.find((x) => x.color === String(V));
      check(`手前の D の箱：印 moon の SVG（白い印・幅 ${fD && Math.round(fD.w)}px）・aria-label「${fD && fD.label}」に「こいみどり（つき）」`, !!fD && fD.mark === 'moon' && fD.svg === 'moon' && fD.d === MD.moon && fD.fill === '#ffffff' && fD.w > 4 && fD.label.includes('こいみどり（つき）'), dom.front);
      check(`奥の V の箱：印 drop の SVG（白い印）`, !!bV && bV.mark === 'drop' && bV.svg === 'drop' && bV.d === MD.drop && bV.fill === '#ffffff', dom.back);
      check(`わくの D の箱：data-color ${dom.slot.color}・印 ${dom.slot.svg}・説明「${dom.slot.sr}」に こいみどり`, dom.slot.color === String(D) && dom.slot.svg === 'moon' && dom.slot.sr.includes('こいみどり'), dom.slot);
      check('印の形（moon・drop）は ほかの 10 色の形と重ならない', MD && MD.moon && MD.drop && Object.entries(MD).filter(([k]) => k !== 'moon').every(([, d]) => d !== MD.moon) && Object.entries(MD).filter(([k]) => k !== 'drop').every(([, d]) => d !== MD.drop), Object.keys(MD || {}));
      // 絵の canvas に D と V の色（陰影がつくので近い色）が出る
      const px = await page.evaluate(({ D, V }) => {
        const c = document.getElementById('pic'), L = window.AmaiLogic;
        const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
        const want = [hex(L.COLORS[D].hex), hex(L.COLORS[V].hex)];
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        const near = [0, 0];
        for (let i = 0; i < d.length; i += 4) want.forEach((w, k) => { if (Math.abs(d[i] - w[0]) + Math.abs(d[i + 1] - w[1]) + Math.abs(d[i + 2] - w[2]) < 60) near[k]++; });
        return { near, w: c.width, h: c.height };
      }, { D, V });
      check(`絵の canvas（${px.w}×${px.h}）に こいみどり（${px.near[0]} 点）・むらさき（${px.near[1]} 点）が描かれる`, px.near[0] > 20 && px.near[1] > 5, px);
      // 押して運ぶ：わくの D が減っていく（ふちの D を運べる）
      const left0 = (await gs(page)).left;
      await page.evaluate(() => window.AmaiGame.tick(6)); await skipG(page);
      const s1 = await gs(page);
      check(`はこぶと角砂糖が減る（${left0} → ${s1.left}）`, s1.left < left0, { left0, left1: s1.left });
      await ctx.close();
    },
  },
  {
    id: 'AW37', tier: 'smoke', title: 'あまいもの 途中の保存の絵の目印（picSig。課題 AM-18）：①目印が合う保存は開き直すと続きから ②目印が合わない保存は同じ面の最初から（押した数 0・t 0。保存は今の目印に直る）③目印の無い古い保存（v66 の形）は 5 面も 1 面も最初から（2026-11-06 から）・決まりの版を混ぜる前の目印（v67 の形）も最初から ④壊れた picSig（数・長すぎる・形ちがい）でも落ちずに同じ面の最初から。ベスト・ずかん・花輪は変わらない',
    async run({ browser, check }) {
      const keep = { 'amai.best': '7', 'amai.book': J({ v: 1, got: { ringo: 2 } }), 'amai.clean': J({ v: 1, ids: ['ringo'] }), 'amai.gold': J({ v: 1, ids: ['ringo'] }) };
      const { ctx, page } = await openG(browser, 'AW37', { v: SMOKE_V(), extra: keep });
      const pressOnce = async () => { const sol = await solutionOf(page); await settleG(page); await pressCol(page, sol[0]); await page.evaluate(() => window.AmaiGame.tick(2)); await settleG(page); await skipG(page); };
      const open = async (raw) => { await seed(page, { 'amai.help': '1', ...keep, 'amai.save': raw }); await page.goto(AM); await wait(page, 300); return page.evaluate(() => (window.AmaiGame ? window.AmaiGame.getState() : null)).catch(() => null); };
      // 1 面で 1 回押した保存（ベスト 7 なので開くと 8 面。1 面にする）
      await setLevel(page, 1); await pressOnce();
      const save1 = JSON.parse(await stored(page, 'amai.save'));
      // 5 面で 1 回押した保存
      await setLevel(page, 5); await pressOnce();
      const save5 = JSON.parse(await stored(page, 'amai.save'));
      const sig5 = save5.picSig;
      check(`保存に picSig（8 桁の 16 進。1 面 ${save1.picSig}・5 面 ${sig5}）と押した手`, /^[0-9a-f]{8}$/.test(sig5 || '') && /^[0-9a-f]{8}$/.test(save1.picSig || '') && save5.level === 5 && save5.presses.length === 1 && save1.level === 1 && save1.presses.length === 1, { save1, save5 });
      const s1 = await open(J(save5));
      check(`①目印が合う：5 面の続きから（level ${s1 && s1.level}・押した数 ${s1 && s1.presses}）`, !!s1 && s1.level === 5 && s1.presses === 1, s1);
      const wrong = sig5 === '00000000' ? '11111111' : '00000000';
      const s2 = await open(J({ ...save5, picSig: wrong }));
      const re2 = JSON.parse((await stored(page, 'amai.save')) || '{}');
      check(`②目印が合わない：5 面の最初から（押した数 ${s2 && s2.presses}・t ${s2 && s2.t}）・保存は今の目印（${re2.picSig}）・押した手なし`, !!s2 && s2.level === 5 && s2.presses === 0 && s2.t === 0 && s2.phase === 'play' && re2.level === 5 && re2.picSig === sig5 && re2.presses.length === 0, { s2, re2 });
      const { picSig: _a, ...old5 } = save5, { picSig: _b, ...old1 } = save1;
      const s3 = await open(J(old5));
      const s3b = await open(J(old1));
      check(`③目印の無い古い保存：5 面も（押した数 ${s3 && s3.presses}）1 面も（押した数 ${s3b && s3b.presses}）最初から（決まりが変わった。amai-route.md）`, !!s3 && s3.level === 5 && s3.presses === 0 && s3.t === 0 && !!s3b && s3b.level === 1 && s3b.presses === 0 && s3b.t === 0, { s3, s3b });
      // v67 の形の目印（決まりの版を混ぜる前。絵の地図と mirror だけの FNV-1a）：ページの絵から作る
      const sig67 = await page.evaluate((lv) => { const L = window.AmaiLogic; const pk = L.pickPicture(lv, null); const pic = L.pictureById(pk.id, false); let h = 0x811c9dc5; const mx = (v) => { h ^= v & 0xff; h = Math.imul(h, 0x01000193) >>> 0; }; mx(pic.W); mx(pic.H); mx(0); for (const c of pic.cells) mx(c + 1); return (h >>> 0).toString(16).padStart(8, '0'); }, 5);
      const s67 = await open(J({ ...save5, picSig: sig67 }));
      const re67 = JSON.parse((await stored(page, 'amai.save')) || '{}');
      check(`v67 の形の目印（${sig67}・今は ${sig5}）の保存：5 面の最初から（押した数 ${s67 && s67.presses}・t ${s67 && s67.t}）・保存は今の目印に直る`, sig67 !== sig5 && !!s67 && s67.level === 5 && s67.presses === 0 && s67.t === 0 && re67.picSig === sig5, { s67, re67 });
      const bad = [];
      for (const [k, v] of Object.entries({ '数': 12345678, '長すぎる': 'a'.repeat(50000), '形ちがい': 'XYZ', 'null': null, 'オブジェクト': { a: 1 } })) {
        const s = await open(J({ ...save5, picSig: v }));
        if (!(s && s.level === 5 && s.presses === 0 && s.t === 0 && s.phase === 'play')) bad.push(`${k}: ${J(s && { level: s.level, presses: s.presses, t: s.t, phase: s.phase })}`);
      }
      check('④壊れた picSig（5 通り）でも落ちず、5 面の最初から', bad.length === 0, bad);
      const after = {}; for (const k of Object.keys(keep)) after[k] = await stored(page, k);
      check('ベスト・ずかん・花輪（amai.best・amai.book・amai.clean・amai.gold）は変わらない', J(after) === J(keep), after);
      await ctx.close();
    },
  },
  {
    id: 'AW38', tier: 'full', title: 'あまいもの ありんこは見えている角砂糖の上を歩かない（2026-11-06。ユーザー「角砂糖の上を歩いてる？」。amai-route.md §2 A）：①#fx の位置が layout の後にずれても、運ぶたびに測り直して描く位置がそろう（録画の 84 面では ありんこと道が左へ約 108pt ずれていた）②84 面を はやくで 8 秒・解の順にどんどん押して、ありんこの中心が見えている角砂糖の上にいたコマ 0・予備の道（絵の外から手を伸ばす）0',
    async run({ browser, check }) {
      const { ctx, page } = await openG(browser, 'AW38', { opts: { clock: false }, extra: { 'amai.fast': '1' } });
      await setLevel(page, 84);
      await sleep(400);
      // ① layout() のときに #fx がずれていた（の再現）：ずらして resize → layout が測る → ずれを戻す（resize は起きない）
      await page.evaluate(() => { document.querySelector('#fx').style.transform = 'translate(108px, 8px)'; window.dispatchEvent(new Event('resize')); });
      await sleep(300);
      const fx0 = (await gs(page)).stats.fx;
      await page.evaluate(() => { document.querySelector('#fx').style.transform = ''; });
      const sol = await solutionOf(page);
      const run = await driveFor(page, 8000, sol);
      const g = await gs(page);
      const live = await page.evaluate(() => { const r = document.querySelector('#fx').getBoundingClientRect(); return [r.left, r.top]; });
      check(`①ずれた #fx を layout が測った（${J(fx0)}）あとでも、運ぶときに測り直す（今 ${J(g.stats.fx)}・本当の位置 ${J(live)}）`, Math.abs(fx0[0] - 108) < 1 && Math.abs(g.stats.fx[0] - live[0]) < 1 && Math.abs(g.stats.fx[1] - live[1]) < 1, { fx0, now: g.stats.fx, live });
      const w = g.stats.walk;
      check(`②8 秒で ${run.dt} はこび・ありんこ ${w.routes + w.noRoute} 匹（待って出た ${w.waited} 匹）`, run.dt > 30 && w.routes >= 30, { dt: run.dt, w });
      check(`②ありんこの中心が見えている角砂糖の上にいたコマ ${w.onSugar}／${w.antFrames}（0 であること）・予備の道 ${w.noRoute}（0 であること）`, w.antFrames > 500 && w.onSugar === 0 && w.noRoute === 0, w);
      // ③ 遊んでいる途中で画面の大きさを変える → 次の運びを待たずに、覚えている #fx の位置が本当の位置に戻る
      await page.evaluate(() => { document.querySelector('#fx').style.transform = 'translate(37px, 5px)'; });
      await page.setViewportSize({ width: 360, height: 700 });
      await sleep(500);
      await page.evaluate(() => { document.querySelector('#fx').style.transform = ''; });
      await page.setViewportSize({ width: 402, height: 874 });
      await sleep(500);
      const g3 = await gs(page);
      const live3 = await page.evaluate(() => { const r = document.querySelector('#fx').getBoundingClientRect(); return [r.left, r.top]; });
      check(`③画面の大きさを変えたあと、次の運びを待たずに #fx の位置が本当の位置にそろう（覚えた ${J(g3.stats.fx)}・本当 ${J(live3)}）`, Math.abs(g3.stats.fx[0] - live3[0]) < 1 && Math.abs(g3.stats.fx[1] - live3[1]) < 1, { fx: g3.stats.fx, live3 });
      await ctx.close();
    },
  },
  {
    id: 'AW39', tier: 'smoke', title: 'あまいもの だいじょうぶな ところまで もどす（2026-11-10。計画書 amai-rescue.md・約束 §1.13）：40 面で まちがえて うごかせなくなると、うごかせないのカードの先頭に主ボタン［だいじょうぶな ところまで もどす］（44px 以上・SE 縦に収まる）。押すとカードが消えて「さがしてるよ」→ 押した数が減り（保存も同じ数）・ヒント「ここからなら ぜんぶ はこべるよ」・その局面は rescueSearch で solved・1 つ新しい局面（戻した手のつぎ）は solved でない',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const seq = findPath(L, 40, 'stuck');
      check(`40 面で うごかせなくなる押す列が見つかる（${seq ? seq.length : '-'} 手）`, !!seq);
      if (!seq) return;
      const { ctx, page } = await openG(browser, 'AW39', { v: SMOKE_V() });
      await setLevel(page, 40);
      await pressSeq(page, seq);
      await wait(page, 300);
      const g0 = await gs(page);
      const b0 = await cardBtns(page);
      check(`うごかせないのカード（${g0.overlay}・押した数 ${g0.presses}）の先頭に主ボタン［だいじょうぶな ところまで もどす］・ボタンはどれも 44px 以上で SE 縦に収まる（${J(b0)}）`, g0.overlay === 'stuck' && g0.stuck && b0.length >= 2 && b0[0].cmd === 'rewindYes' && b0[0].primary && /だいじょうぶな ところまで もどす/.test(b0[0].text) && b0.every((b) => b.h >= 44 && b.in) && b0.some((b) => b.cmd === 'undo') && b0.some((b) => b.cmd === 'restart'), b0);
      await wait(page, 450);
      // ［だいじょうぶな ところまで もどす］を押した直後（調べが進む前。同じ 1 回の中で）に、探している間は押せないボタンを押してみる（技術 H-1）
      const probe = await page.evaluate(() => {
        document.querySelector('#card [data-cmd="rewindYes"]').click();
        const G = window.AmaiGame;
        const rescuing = G.getState().rescuing;
        const dis = ['helpBtn', 'bookBtn', 'selectBtn', 'undoBtn', 'restartBtn'].map((id) => document.getElementById(id).disabled);
        for (const id of ['helpBtn', 'bookBtn', 'selectBtn']) document.getElementById(id).click();
        return { rescuing, dis, overlay: G.getState().overlay, hint: document.querySelector('#hint').textContent.trim() };
      });
      const mid = { ...(await gs(page)), overlay: probe.overlay };
      check(`探している間（rescuing ${probe.rescuing}）は「？」「ずかん」「めん」「1手もどす」「やりなおし」が押せない見た目（disabled ${J(probe.dis)}）で、押してもカードは開かず（${probe.overlay}）、ヒントは「だいじょうぶな ところを さがしてるよ」（${probe.hint}）`, probe.rescuing === true && probe.dis.every((d) => d === true) && probe.overlay === null && /だいじょうぶな ところを さがしてるよ/.test(probe.hint), probe);
      const g1 = await waitRescue(page);
      const dis2 = await page.evaluate(() => ['helpBtn', 'bookBtn', 'selectBtn'].map((id) => document.getElementById(id).disabled));
      check(`探し終えると「？」「ずかん」「めん」はまた押せる（disabled ${J(dis2)}）`, dis2.every((d) => d === false), dis2);
      await skipG(page);
      const g = await gs(page);
      const sv = JSON.parse((await stored(page, 'amai.save')) || 'null');
      const solv = await page.evaluate(() => { const L = window.AmaiLogic; const st = L.validateState(window.AmaiGame.logic()); return L.rescueSearch(st, { limit: 400 }).result; });
      // 1 つ新しい局面（戻した手を押した直後に落ち着いた局面）
      const k = g.presses;
      const newer = await page.evaluate(([lv, seq, k]) => { const L = window.AmaiLogic; const pk = L.pickPicture(lv, null); let s = L.createLevel(lv, pk).state; const st = (x) => { for (let i = 0; i < 20000; i++) { const r = L.step(x); if (!r.moved) return x; x = r.state; } return x; }; for (const c of seq.slice(0, k + 1)) s = L.press(st(s), c).state; return L.rescueSearch(s, { limit: 60 }).result; }, [40, seq, k]);
      check(`押すとカードが消えて探す（overlay ${mid.overlay}・rescuing ${mid.rescuing}）→ 押した数 ${seq.length} → ${g.presses}（保存も ${sv && sv.presses.length}）・ヒント「${g.hint}」`, mid.overlay === null && g1.rescuing === false && g.presses < seq.length && !!sv && sv.presses.length === g.presses && /ここからなら ぜんぶ はこべるよ/.test(g.hint) && g.overlay === null, { mid, g });
      check(`戻した局面は とける（${solv}）・1 つ新しい局面は とける と言い切れない（${newer}）＝とける いちばん新しい局面`, solv === 'solved' && newer !== 'solved');
      await ctx.close();
    },
  },
  {
    id: 'AW40', tier: 'full', title: 'あまいもの 予備軍の知らせ（2026-11-10。計画書 amai-rescue.md・約束 §1.13）：①40 面で、あと少しで必ず うごかせなくなる局面（dead）になると、落ち着いたあとに下の小さなカード「この ままだと ぜんぶは はこべないかも」［だいじょうぶな ところまで もどす］［このまま つづける］（44px 以上・SE 縦に収まる）②このまま つづける で閉じ、ヒントが残る・次に押して落ち着いても 2 回目は出ない ③80 面の 1 手目を まちがえた局面（言い切れない）では出ない ④80 面を詰ませて［だいじょうぶな ところまで もどす］で面の最初（押した数 0）へ戻り、そこから解の順で押せる ⑤ちょうせんでも出て、もどすと chalUsed（金の花輪は付かない）',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      // 40 面は v77 までの 40 面の絵（OLD_PIC。前と同じ盤）で
      const seq = findPath(L, 40, 'dead', { pick: { id: OLD_PIC[40], mirror: false, repeat: false } });
      check(`40 面で予備軍になる押す列が見つかる（${seq ? seq.length : '-'} 手）`, !!seq);
      if (!seq) return;
      const { ctx, page } = await openG(browser, 'AW40', { v: SMOKE_V() });
      await setOldLevel(page, 40);
      await pressSeq(page, seq);
      await wait(page, 600); await skipG(page); await wait(page, 300);
      const g0 = await gs(page);
      const b0 = await cardBtns(page);
      const ov0 = await overlayInfo(page);
      check(`①予備軍のカード（overlay ${g0.overlay}・doomed ${g0.doomed}・stuck ${g0.stuck}）「${ov0.text}」・ボタン ${J(b0)}`, g0.overlay === 'rescue' && g0.doomed && !g0.stuck && /この ままだと ぜんぶは はこべないかも/.test(ov0.text) && /だいじょうぶな ところまで もどす？/.test(ov0.text) && b0.length === 2 && b0[0].cmd === 'rewindYes' && b0[0].primary && b0[1].cmd === 'close' && /このまま つづける/.test(b0[1].text) && b0.every((b) => b.h >= 44 && b.in), { g0, b0 });
      await wait(page, 450);
      await clickCmd(page, 'close');
      const g1 = await gs(page);
      // 押せる列を 1 つ押して落ち着かせる（うごかせないでなければ）
      const col = (await page.evaluate(() => [0, 1, 2, 3].filter((c) => window.AmaiLogic.canPress(window.AmaiLogic.validateState(window.AmaiGame.logic()), c) === null)))[0];
      if (col !== undefined) { await pressCol(page, col); await settleG(page); await skipG(page); await wait(page, 600); }
      const g2 = await gs(page);
      check(`②このまま つづける で閉じる（overlay ${g1.overlay}・ヒント「${g1.hint}」）・次に押しても 2 回目は出ない（overlay ${g2.overlay}）`, g1.overlay === null && /この ままだと ぜんぶは はこべないかも/.test(g1.hint) && g2.overlay !== 'rescue', { g1, g2 });
      // ③ 80 面の 1 手目を まちがえる（言い切れない局面）。2026-11-10 の並べ替えの前の 80 面の絵 inumorioekaki で（前と同じ盤。AL24 と同じ）
      await setOldLevel(page, 80);
      const sol80 = await solutionOf(page);
      const st80 = await page.evaluate(() => window.AmaiGame.logic());
      const wrong = await page.evaluate(([s, first]) => { const L = window.AmaiLogic; const st = L.validateState(s); for (let c = 0; c < 4; c++) { if (c === first || L.canPress(st, c) !== null) continue; return c; } return -1; }, [st80, sol80[0]]);
      await pressCol(page, wrong); await settleG(page); await skipG(page); await wait(page, 3000);
      const g3 = await gs(page);
      check(`③80 面の 1 手目を まちがえた局面（列 ${wrong}。解は列 ${sol80[0]}）では知らせない（overlay ${g3.overlay}・doomed ${g3.doomed}）`, wrong >= 0 && g3.overlay === null && !g3.doomed, g3);
      // ④ 80 面を詰ませて もどす
      const seq80 = findPath(L, 80, 'stuck', { pick: { id: OLD_PIC[80], mirror: false, repeat: false } });
      await setOldLevel(page, 80);
      let g4 = null;
      if (seq80) {
        await pressSeq(page, seq80); await wait(page, 600);
        g4 = await gs(page);
        if (g4.overlay === 'rescue' || g4.overlay === 'stuck') { await wait(page, 450); await clickCmd(page, 'rewindYes'); }
      }
      const g5 = await waitRescue(page, 600);
      let replayOk = false;
      if (g5.presses === 0) { try { await playSolution(page); const c = await toClear(page); replayOk = c.overlay === 'clear'; } catch (e) { replayOk = false; } }
      check(`④80 面を詰ませて（${seq80 ? seq80.length : '-'} 手・${g4 && g4.overlay}）もどすと面の最初（押した数 ${g5.presses}・ヒント「${g5.hint}」）・そこから解の順でクリア（${replayOk}）`, !!seq80 && !!g4 && (g4.overlay === 'stuck' || g4.overlay === 'rescue') && g5.presses === 0 && /ここからなら/.test(g5.hint) && replayOk, { g4, g5 });
      // ⑤ ちょうせん（ちょうせんは途中の保存を使わないので今の絵で。2026-11-11 に 37 面からを散らす並びにしたとき、40 面〔今の絵〕は
      // 予備軍になる押す列が見つからなくなったので、すぐ見つかる 43 面にした）
      const seqC = findPath(L, 43, 'dead', { chal: true });
      let gc = null, gd = null;
      if (seqC) {
        await page.evaluate(() => window.AmaiGame.setLevel(43, { challenge: true })); await wait(page, 150);
        await pressSeq(page, seqC); await wait(page, 600); await skipG(page); await wait(page, 300);
        gc = await gs(page);
        if (gc.overlay === 'rescue' || gc.overlay === 'stuck') { await wait(page, 450); await clickCmd(page, 'rewindYes'); }
        gd = await waitRescue(page);
      }
      check(`⑤ちょうせんでも知らせる（${seqC ? seqC.length : '-'} 手・overlay ${gc && gc.overlay}・わく ${gc && gc.slotCount}）→ もどすと押した数が減り chalUsed（${gd && gd.presses}・${gd && gd.chalUsed}）`, !!seqC && !!gc && gc.challenge && (gc.overlay === 'rescue' || gc.overlay === 'stuck') && !!gd && gd.presses < seqC.length && gd.chalUsed === true, { gc, gd });
      await ctx.close();
    },
  },
  {
    id: 'AW41', tier: 'full', title: 'あまいもの クリアのカードから ちょうせんへ・もどしと花輪（2026-11-10。約束 §0.11）：①ふつうでクリアしたカードに［この めんを ちょうせん］（44px 以上・SE 縦で崩れない）→ 押すとその面を ちょうせん（わく 2・押した数 0・途中の保存は変えない）②ちょうせんでクリアしたカードの主ボタンは［つぎも ちょうせん］＝まだ金の花輪が無い・クリアしたことのある面のうち、いまより後でいちばん近い面（［つぎの めんへ］も残る）③もどした ちょうせんのクリアは「ちょうせん クリア！」のまま「もどしたので きんの わは つかないよ」・amai.gold に書かない・ずかんの回数は増える ④後ろに無ければ 1 面から探す ⑤1 つも無ければ［つぎも ちょうせん］を出さない ⑥ふつうで［だいじょうぶな ところまで もどす］を使った面は「1手もどし なし！」が出ず amai.clean に書かない',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const PO = L.PICTURE_ORDER.map((x) => x.id);
      const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
      const v = SMOKE_V();
      const base = { 'amai.best': '10', 'amai.book': J({ v: 1, got }), 'amai.gold': J({ v: 1, ids: [PO[5], PO[6]] }), 'amai.save': null };
      const { ctx, page } = await openG(browser, 'AW41', { v, extra: base });
      const btns = async () => (await cardBtns(page)).map((b) => b.cmd + (b.primary ? '*' : ''));
      // ① ふつうの 5 面をクリア
      await setLevel(page, 5);
      const { s: c5 } = await solveToClear(page); await wait(page, 600);
      const b5 = await btns();
      const p5 = await overlayProbe(page, v.safe);
      const save5 = await stored(page, 'amai.save');
      check(`①ふつうのクリア（${c5.overlay}）：ボタン ${J(b5)}（主は［つぎの めんへ］・［この めんを ちょうせん］あり）・SE 縦で 44px 以上・崩れない`, c5.overlay === 'clear' && b5[0] === 'next*' && b5.includes('chalThis') && b5.includes('share') && b5.includes('book') && b5.includes('menu') && overlayOk(p5), { b5, p5 });
      await wait(page, 450);
      await clickCmd(page, 'chalThis'); await wait(page, 300);
      const g1 = await gs(page);
      check(`①［この めんを ちょうせん］で 5 面の ちょうせん（${g1.level}・${g1.challenge}・わく ${g1.slotCount}・押した数 ${g1.presses}）・途中の保存は変わらない`, g1.level === 5 && g1.challenge && g1.slotCount === 2 && g1.presses === 0 && g1.overlay === null && (await stored(page, 'amai.save')) === save5, g1);
      // ② ちょうせんの 5 面をもどさずにクリア → つぎも ちょうせん は 8 面（6・7 面は金がある）
      const { s: cc5 } = await solveToClear(page); await wait(page, 600);
      const bc5 = await btns();
      const pc5 = await overlayProbe(page, v.safe);
      const gold1 = JSON.parse(await stored(page, 'amai.gold'));
      check(`②ちょうせんのクリア（${cc5.overlay}）：amai.gold に 5 面の絵（${J(gold1.ids)}）・主ボタンは［つぎも ちょうせん］・［つぎの めんへ］も残る（${J(bc5)}）・崩れない`, cc5.overlay === 'clear' && gold1.ids.includes(PO[4]) && bc5[0] === 'chalNext*' && bc5.includes('next') && !bc5.includes('next*') && !bc5.includes('chalThis') && overlayOk(pc5), { bc5, pc5 });
      await wait(page, 450);
      await clickCmd(page, 'chalNext'); await wait(page, 300);
      const g2 = await gs(page);
      check(`②［つぎも ちょうせん］で 8 面の ちょうせん（${g2.level}・${g2.challenge}）`, g2.level === 8 && g2.challenge && g2.presses === 0, g2);
      // ③ 8 面で 1 回もどしてからクリア
      const sol8 = await solutionOf(page);
      await settleG(page); await pressCol(page, sol8[0]); await skipG(page);
      await page.click('#undoBtn'); await wait(page, 150);
      const bookB = JSON.parse(await stored(page, 'amai.book')).got[PO[7]];
      const { s: c8 } = await solveToClear(page); await wait(page, 600);
      const o8 = await overlayInfo(page);
      const gold2 = JSON.parse(await stored(page, 'amai.gold'));
      const bookA = JSON.parse(await stored(page, 'amai.book')).got[PO[7]];
      const w8 = await page.evaluate(() => document.querySelectorAll('#card p.clean.gold .wreath.gold').length);
      const b8 = await btns();
      const pc8 = await overlayProbe(page, v.safe);
      check(`③b 名前が 3 行になる 8 面の もどした ちょうせんのクリアのカード（${J(b8)}）：SE 縦で全部のボタンがスクロールなしで押せる（card ${pc8.sh}/${pc8.ch}）`, overlayOk(pc8) && pc8.fit, pc8);
      check(`③もどした ちょうせんのクリア（${c8.overlay}）：「${o8.text}」に「ちょうせん クリア！」と「もどしたので きんの わは つかないよ」・金の花輪の絵なし（${w8}）・amai.gold に 8 面の絵なし（${J(gold2.ids)}）・ずかんの回数 ${bookB}→${bookA}・つぎも ちょうせん は出る（${J(b8)}）`, c8.overlay === 'clear' && /ちょうせん クリア！/.test(o8.text) && /もどしたので きんの わは つかないよ/.test(o8.text) && w8 === 0 && !gold2.ids.includes(PO[7]) && bookA === bookB + 1 && b8[0] === 'chalNext*', { o8, gold2, b8 });
      // ④ 後ろに無ければ 1 面から：金は 3〜10 面のうち 4・10 面以外 → 10 面の ちょうせんをクリアすると つぎは 4 面
      const allBut = (skip) => PO.slice(2, 10).filter((id, i) => !skip.includes(i + 3));
      await gotoG(page, { ...base, 'amai.gold': J({ v: 1, ids: allBut([4, 10]) }) });
      await page.evaluate(() => window.AmaiGame.setLevel(10, { challenge: true })); await wait(page, 300);
      const { s: c10 } = await solveToClear(page); await wait(page, 600);
      const b10 = await btns();
      await wait(page, 450);
      await clickCmd(page, 'chalNext'); await wait(page, 300);
      const g4 = await gs(page);
      check(`④10 面の ちょうせんのクリア（${c10.overlay}）→［つぎも ちょうせん］（${J(b10)}）は 1 面から探して 4 面（${g4.level}・${g4.challenge}）`, c10.overlay === 'clear' && b10[0] === 'chalNext*' && g4.level === 4 && g4.challenge, { b10, g4 });
      // ⑤ 4 面もクリアすると 1 つも無い → 出さない
      const { s: c4 } = await solveToClear(page); await wait(page, 600);
      const b4 = await btns();
      check(`⑤金の無い面が 1 つも無いと［つぎも ちょうせん］を出さない（${c4.overlay}・${J(b4)}）・主は［つぎの めんへ］`, c4.overlay === 'clear' && !b4.some((b) => b.startsWith('chalNext')) && b4[0] === 'next*', b4);
      // ⑥ ふつうで だいじょうぶな ところまで もどす を使ってクリア（9 面）
      const seq = findPath(L, 9, 'stuck');
      await gotoG(page, base);
      await setLevel(page, 9);
      let c9 = null, o9 = null;
      if (seq) {
        await pressSeq(page, seq); await wait(page, 600);
        await wait(page, 450);
        await clickCmd(page, 'rewindYes');
        await waitRescue(page); await skipG(page);
        const path9 = await page.evaluate(() => { const L = window.AmaiLogic; const r = L.rescueSearch(L.validateState(window.AmaiGame.logic()), { limit: 400 }); return r.result === 'solved' ? r.path : null; });
        if (path9) { await pressSeq(page, path9); c9 = await toClear(page); await wait(page, 600); o9 = await overlayInfo(page); }
      }
      const clean = JSON.parse((await stored(page, 'amai.clean')) || 'null');
      check(`⑥ふつうで だいじょうぶな ところまで もどす を使った 9 面のクリア（${seq ? seq.length : '-'} 手で詰む・${c9 && c9.overlay}）：「1手もどし なし！」が出ない（${o9 && o9.text}）・amai.clean に 9 面の絵なし（${J(clean)}）`, !!seq && !!c9 && c9.overlay === 'clear' && !!o9 && !/1手もどし なし/.test(o9.text) && !(clean && Array.isArray(clean.ids) && clean.ids.includes(PO[8])), { o9, clean });
      await ctx.close();
    },
  },
  // ---------- ちょうせんの途中の保存（2026-11-22。約束 §0.12・§3.6・§4.2・計画書 docs/plans/amai-chal-save.md） ----------
  {
    id: 'AW42', tier: 'full', title: 'あまいもの ちょうせんの途中の保存（amai.chal）：①ちょうせんの途中で開き直すと ちょうせんのその局面から続く（わく 2・押した手・t・局面が同じ）・amai.save は ふつうの続きのまま ②もどした印も残る（開き直しても金の花輪は付かない・押した数 0 まで戻しても）③クリアで amai.chal が消え、開き直すと ふつうの続き ④面えらびで ふつうを選ぶと消え（カードに「ちょうせんの とちゅうは きえるよ。ふつうで あそぶと ふつうの とちゅうも きえるよ」）、開き直すと その ふつうの面 ⑤やりなおしでは消えない（押した数 0・もどした印なしで残る）⑥壊れた amai.chal（JSON でない・used ちがい・目印ちがい・クリアしていない面・再生できない手）でも落ちずに消して ふつうの続き',
    async run({ browser, check }) {
      const { PO, save0, mkC } = await (async () => { const { ctx, page } = await openG(browser, 'AW42 絵'); const r = await page.evaluate(() => { const L = window.AmaiLogic; const ids = L.PICTURE_ORDER.map((x) => x.id); return { PO: ids, save0: L.makeSave(11, { id: ids[10], mirror: false, repeat: false }, [[0, 0]], 3), mkC: L.makeChal(5, { id: ids[4], mirror: false, repeat: false }, [], 0, false) }; }); await ctx.close(); return r; })();
      const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
      const base = { 'amai.best': '10', 'amai.book': J({ v: 1, got }), 'amai.save': save0 };
      const { ctx, page } = await openG(browser, 'AW42', { extra: base });
      const pickLv = async (n) => { await page.evaluate((n) => document.querySelector(`#card ul.levels button[data-level="${n}"]`)?.click(), n); await wait(page, 200); };
      const chalOf = async () => { const raw = await stored(page, 'amai.chal'); try { return raw === null ? null : JSON.parse(raw); } catch { return 'ERR'; } };
      // ① ちょうせんの 5 面で 2 手押す → 開き直すと続き
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(5);
      await clickCmd(page, 'playChal'); await wait(page, 300);
      const c0 = await chalOf();
      check(`ちょうせんを始めると amai.chal（5 面・押した 0・used false）・amai.save は 11 面のまま`, c0 && c0.level === 5 && c0.presses.length === 0 && c0.used === false && (await stored(page, 'amai.save')) === save0, c0);
      const sol = await solutionOf(page);
      await settleG(page); await pressCol(page, sol[0]); await skipG(page);
      await settleG(page); await pressCol(page, sol[1]); await skipG(page);
      await settleG(page); await skipG(page);
      const before = await lg(page);
      await page.reload(); await wait(page, 300);
      const r1 = await gs(page), after = await lg(page);
      check(`①開き直すと ちょうせんの続き（${r1.level} 面・challenge ${r1.challenge}・わく ${r1.slotCount}・押した ${r1.presses}・t ${r1.t}）・局面が同じ・札とわく 2 つが見える`, r1.level === 5 && r1.challenge === true && r1.slotCount === 2 && r1.presses === 2 && r1.chalUsed === false && J(after) === J(before)
        && (await page.evaluate(() => document.querySelector('#playView').dataset.mode)) === 'chal', { r1, same: J(after) === J(before) });
      check('①amai.save は ふつうの 11 面のまま', (await stored(page, 'amai.save')) === save0, await stored(page, 'amai.save'));
      // ② もどした印
      await page.click('#undoBtn'); await wait(page, 150);
      const c1 = await chalOf();
      check(`②1手もどすと amai.chal の used が true（押した ${c1 && c1.presses.length}）`, c1 && c1.used === true && c1.presses.length === 1, c1);
      await page.reload(); await wait(page, 300);
      const r2 = await gs(page);
      check(`②開き直しても もどした印が残る（chalUsed ${r2.chalUsed}・押した ${r2.presses}・challenge ${r2.challenge}）`, r2.chalUsed === true && r2.presses === 1 && r2.challenge === true && r2.level === 5, r2);
      await page.click('#undoBtn'); await wait(page, 150);
      await page.reload(); await wait(page, 300);
      const r3 = await gs(page);
      check(`②押した数 0 まで戻して開き直しても印が残る（chalUsed ${r3.chalUsed}・押した ${r3.presses}）`, r3.chalUsed === true && r3.presses === 0 && r3.challenge === true, r3);
      // ③ クリアで消える
      const { s: cl } = await solveToClear(page);
      await wait(page, 600);
      const cc = await overlayInfo(page);
      const gold = JSON.parse((await stored(page, 'amai.gold')) || 'null');
      check(`③もどした印のまま クリア（${cl.overlay}）：「もどしたので きんの わは つかないよ」・amai.gold に書かない（${J(gold)}）・amai.chal が消える（${await stored(page, 'amai.chal')}）・amai.save は 11 面のまま`, cl.overlay === 'clear' && /ちょうせん クリア！/.test(cc.text) && /もどしたので きんの わは つかないよ/.test(cc.text) && (gold === null || !gold.ids.includes(PO[4])) && (await stored(page, 'amai.chal')) === null && (await stored(page, 'amai.save')) === save0, cc);
      await page.reload(); await wait(page, 300);
      const r4 = await gs(page);
      check(`③クリアのあと開き直すと ふつうの続き（${r4.level} 面・押した ${r4.presses}・challenge ${r4.challenge}）`, r4.level === 11 && r4.presses === 1 && r4.challenge === false && r4.slotCount === 3, r4);
      // ⑤ やりなおしでは消えない
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(6);
      await clickCmd(page, 'playChal'); await wait(page, 300);
      const sol6 = await solutionOf(page);
      await settleG(page); await pressCol(page, sol6[0]); await skipG(page);
      await page.click('#undoBtn'); await wait(page, 150);
      await settleG(page); await pressCol(page, sol6[0]); await skipG(page);
      await page.click('#restartBtn'); await wait(page, 150);
      await clickCmd(page, 'restartYes'); await wait(page, 300);
      const c5 = await chalOf();
      check(`⑤やりなおしでは amai.chal は消えず、6 面・押した 0・used false（${J(c5 && { level: c5.level, n: c5.presses.length, used: c5.used })}）`, c5 && c5.level === 6 && c5.presses.length === 0 && c5.used === false, c5);
      // ④ 面えらびで ふつうを選ぶと消える
      await settleG(page); await pressCol(page, sol6[0]); await skipG(page);
      await page.click('#selectBtn'); await wait(page, 150);
      await pickLv(7);
      const oc = await overlayInfo(page);
      check(`④ちょうせんの途中（ふつうの 11 面の途中も ある）で面を選ぶカードに「ちょうせんの とちゅうは きえるよ。ふつうで あそぶと ふつうの とちゅうも きえるよ」・「ほぞんは ないよ」は出さない（${oc.text}）`, /ちょうせんの とちゅうは きえるよ。ふつうで あそぶと ふつうの とちゅうも きえるよ/.test(oc.text) && !/ほぞんは ないよ/.test(oc.text), oc);
      await clickCmd(page, 'playNormal'); await wait(page, 300);
      const p7 = await gs(page);
      check(`④［ふつうで あそぶ］で 7 面のふつう（${p7.level}・${p7.challenge}）・amai.chal が消える（${await stored(page, 'amai.chal')}）`, p7.level === 7 && p7.challenge === false && (await stored(page, 'amai.chal')) === null, p7);
      await page.reload(); await wait(page, 300);
      const r5 = await gs(page);
      check(`④開き直すと ふつうの 7 面（${r5.level}・${r5.challenge}）`, r5.level === 7 && r5.challenge === false, r5);
      // ⑥ 壊れた amai.chal
      const good = JSON.parse(mkC);
      const bads = [
        ['JSON でない', '{'],
        ['used が文字', J({ ...good, used: 'yes' })],
        ['目印ちがい（絵・決まりの版が変わった）', J({ ...good, picSig: '00000000' })],
        ['目印なし', J({ ...good, picSig: undefined })],
        ['クリアしていない 11 面', J({ ...good, level: 11, pic: PO[10] })],
        ['再生できない手', J({ ...good, presses: [[999, 0]], t: 999 })],
        ['1 面', J({ ...good, level: 1, pic: PO[0] })],
      ];
      const res = [];
      for (const [name, raw] of bads) {
        await gotoG(page, { ...base, 'amai.chal': raw });
        const g = await gs(page);
        res.push({ name, level: g.level, presses: g.presses, challenge: g.challenge, chal: await stored(page, 'amai.chal') });
      }
      check(`⑥壊れた amai.chal ${bads.length} 通りは落ちずに消して ふつうの続き（11 面・押した 1）`, res.every((r) => r.level === 11 && r.presses === 1 && r.challenge === false && r.chal === null), res);
      await gotoG(page, { ...base, 'amai.chal': mkC });
      const g7 = await gs(page);
      check(`⑥正しい amai.chal（5 面・押した 0）なら ちょうせんの 5 面から（${g7.level}・${g7.challenge}・わく ${g7.slotCount}）`, g7.level === 5 && g7.challenge === true && g7.slotCount === 2 && g7.presses === 0, g7);
      await ctx.close();
    },
  },
  {
    id: 'AW43', tier: 'full', title: 'あまいもの ちょうせんの途中の保存も 古いページから書き戻さない（契約 §4.4・X-20。2026-11-22）：ちょうせん中に bfcache から戻ったとき・裏にいる間に別のタブが amai.chal を書いたとき、古い局面を書き戻さず開き直して今の amai.chal から続ける。変わっていなければ開き直さない',
    async run({ browser, check }) {
      const { PO } = await (async () => { const { ctx, page } = await openG(browser, 'AW43 絵'); const r = await page.evaluate(() => ({ PO: window.AmaiLogic.PICTURE_ORDER.map((x) => x.id) })); await ctx.close(); return r; })();
      const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
      const { ctx, page } = await openG(browser, 'AW43', { extra: { 'amai.best': '10', 'amai.book': J({ v: 1, got }) } });
      const mk = (lv) => page.evaluate((n) => { const L = window.AmaiLogic; return L.makeChal(n, L.pickPicture(n, null), [], 0, false); }, lv);
      await page.evaluate(() => window.AmaiGame.setLevel(5, { challenge: true })); await wait(page, 200);
      const s0 = await gs(page);
      check(`ちょうせんの 5 面から（${s0.level}・${s0.challenge}）・amai.chal がある`, s0.level === 5 && s0.challenge === true && (await stored(page, 'amai.chal')) !== null, s0);
      const fp = (raw) => { try { const s = JSON.parse(raw); return `${s.level}:${(s.presses || []).length}`; } catch { return 'ERR'; } };
      const hiddenWrite = (p) => p.evaluate(() => { const G = window.AmaiGame, s = G.solution(); G.press(s ? s[0] : 0); });
      const r = await x20Run(page, ctx, { key: 'amai.chal', newer: [await mk(3), await mk(4), await mk(6), await mk(7)], fp, hiddenWrite });
      check(`ちょうせん（amai.chal）：${x20Text(r)}`, r.ok, r);
      const s1 = await gs(page);
      check(`開き直したあとも ちょうせんのまま（${s1.level} 面・${s1.challenge}）`, s1.level === 7 && s1.challenge === true, s1);
      await ctx.close();
    },
  },
  // ---------- v84 レビューの直し（M-1・M-2・L-1・L-2。2026-11-22。計画書 docs/plans/amai-chal-save.md §6） ----------
  {
    id: 'AW44', tier: 'full', title: 'あまいもの ちょうせんの途中の保存の直し：①ちょうせんの途中（押した数 0 でも）で面を選ぶカードは、ちょうせんの とちゅう・ふつうの とちゅう（amai.save）のどちらが消えるかを言い、ふつうの とちゅうが無ければ言わず、SE 縦で言葉の途中で行が分かれない ②ちょうせんのクリアのカードの［つぎの めんへ］は「ふつうの つづき（11 めん）」で、押すと amai.save の続き（その局面）から始まる（保存が無ければ「つぎの めんへ」で次の面）③amai.chal の絵が その面の絵でないと消して ふつうの続き ④開き直した ちょうせんの続きだけ「ちょうせんの つづきから」（もどした印があれば「もどしたので きんの わは つかないよ」も）',
    async run({ browser, check }) {
      const { PO, save0, saveEmpty } = await (async () => { const { ctx, page } = await openG(browser, 'AW44 絵'); const r = await page.evaluate(() => { const L = window.AmaiLogic; const ids = L.PICTURE_ORDER.map((x) => x.id); const pk = { id: ids[10], mirror: false, repeat: false }; return { PO: ids, save0: L.makeSave(11, pk, [[0, 0]], 3), saveEmpty: L.makeSave(11, pk, [], 0) }; }); await ctx.close(); return r; })();
      const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
      const base = { 'amai.best': '10', 'amai.book': J({ v: 1, got }) };
      const seV = view('SE', 'p', 'app');
      // 行が分かれる所が、空白か「。」の直後だけか（言葉の途中で分かれていないか）
      const breaksOk = (page) => page.evaluate(() => {
        const p = document.querySelector('#card p.warn'); if (!p || !p.firstChild) return { none: true };
        const node = p.firstChild, txt = node.textContent, bad = [];
        let prevTop = null;
        for (let i = 0; i < txt.length; i++) {
          const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1);
          const q = r.getClientRects()[0]; if (!q) continue;
          if (prevTop !== null && q.top > prevTop + 4 && i > 0 && !/[ 。]/.test(txt[i - 1])) bad.push(txt.slice(Math.max(0, i - 3), i + 3));
          prevTop = q.top;
        }
        return { bad, lines: Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight || '20')), sw: p.scrollWidth, cw: p.clientWidth };
      });
      const warnText = (page) => page.evaluate(() => document.querySelector('#card p.warn')?.textContent ?? null);
      const pickLv = async (page, n) => { await page.click('#selectBtn'); await wait(page, 150); await page.evaluate((n) => document.querySelector(`#card ul.levels button[data-level="${n}"]`)?.click(), n); await wait(page, 200); };
      // ① カードの文
      {
        const { ctx, page } = await openG(browser, 'AW44 ①', { v: seV, extra: { ...base, 'amai.save': save0 } });
        await page.evaluate(() => window.AmaiGame.setLevel(5, { challenge: true })); await wait(page, 300);
        await pickLv(page, 7);
        const w0 = await warnText(page);
        check(`①押した数 0 でも ふつうの とちゅうが消えるなら知らせる（${w0}）。ちょうせんの とちゅうは言わない`, w0 === 'ふつうで あそぶと ふつうの とちゅうも きえるよ', w0);
        await clickCmd(page, 'close'); await wait(page, 150); await page.keyboard.press('Escape'); await wait(page, 150);
        const sol = await solutionOf(page);
        await settleG(page); await pressCol(page, sol[0]); await skipG(page); await settleG(page);
        await pickLv(page, 7);
        const w1 = await warnText(page), b1 = await breaksOk(page);
        check(`①ちょうせんの途中は 2 つとも（${w1}）・SE 縦で言葉の途中で行が分かれない（${J(b1)}）`, w1 === 'ちょうせんの とちゅうは きえるよ。ふつうで あそぶと ふつうの とちゅうも きえるよ' && Array.isArray(b1.bad) && b1.bad.length === 0 && b1.sw <= b1.cw + 1, { w1, b1 });
        await ctx.close();
      }
      {
        const { ctx, page } = await openG(browser, 'AW44 ①b', { extra: { ...base, 'amai.save': saveEmpty } });
        await page.evaluate(() => window.AmaiGame.setLevel(5, { challenge: true })); await wait(page, 300);
        await pickLv(page, 7);
        const w2 = await warnText(page);
        check(`①ちょうせんの押した数 0・ふつうの途中も無い（11 面の最初）なら何も言わない（${w2}）`, w2 === null, w2);
        await clickCmd(page, 'close'); await wait(page, 150); await page.keyboard.press('Escape'); await wait(page, 150);
        const sol = await solutionOf(page);
        await settleG(page); await pressCol(page, sol[0]); await skipG(page); await settleG(page);
        await pickLv(page, 7);
        const w3 = await warnText(page);
        check(`①ちょうせんの途中・ふつうの途中は無いなら ちょうせんだけ（${w3}）`, w3 === 'ちょうせんの とちゅうは きえるよ。', w3);
        await ctx.close();
      }
      // ② ちょうせんのクリアのあと
      for (const withSave of [true, false]) {
        const { ctx, page } = await openG(browser, `AW44 ② ${withSave}`, { v: withSave ? seV : STD_V(), extra: { ...base, ...(withSave ? { 'amai.save': save0 } : {}) } });
        await page.evaluate(() => window.AmaiGame.setLevel(5, { challenge: true })); await wait(page, 300);
        if (!withSave) await page.evaluate(() => localStorage.removeItem('amai.save'));   // 起動で書かれる amai.save も消す
        const { s } = await solveToClear(page);
        await wait(page, 700);
        const oi = await overlayInfo(page);
        const want = withSave ? 'ふつうの つづき（11 めん）' : 'つぎの めんへ';
        check(`②（amai.save ${withSave ? 'あり' : 'なし'}）クリアのカード（${s.overlay}）に［${want}］（${oi.text}）`, s.overlay === 'clear' && oi.text.includes(want) && (withSave || !/ふつうの つづき/.test(oi.text)), oi);
        if (withSave) {
          const pc = await overlayProbe(page, seV.safe);
          check(`②SE 縦：［ふつうの つづき（11 めん）］つきのクリアのカードが崩れない（${J(pc.btns.map((b) => b.cmd))}）`, overlayOk(pc), pc);
        }
        await clickCmd(page, 'next'); await wait(page, 500);
        const g = await gs(page);
        if (withSave) check(`②［ふつうの つづき］で ふつうの 11 面・押した 1・t 3（${g.level}・${g.presses}・${g.t}・challenge ${g.challenge}）・amai.save は同じ局面のまま・amai.chal なし`, g.level === 11 && g.presses === 1 && g.challenge === false && g.slotCount === 3 && (await stored(page, 'amai.chal')) === null && (await stored(page, 'amai.save')) !== null && JSON.parse(await stored(page, 'amai.save')).presses.length === 1, g);
        else check(`②保存が無ければ今までどおり ふつうの 6 面（${g.level}・challenge ${g.challenge}）`, g.level === 6 && g.challenge === false, g);
        await ctx.close();
      }
      // ③ 絵がその面の絵でない amai.chal
      {
        const wrong = await (async () => { const { ctx, page } = await openG(browser, 'AW44 ③絵'); const r = await page.evaluate(() => { const L = window.AmaiLogic; const ids = L.PICTURE_ORDER.map((x) => x.id); return L.makeChal(5, { id: ids[2], mirror: false, repeat: false }, [], 0, false); }); await ctx.close(); return r; })();
        const { ctx, page } = await openG(browser, 'AW44 ③', { extra: { ...base, 'amai.save': save0, 'amai.chal': wrong } });
        const g = await gs(page);
        check(`③5 面に 3 面の絵の amai.chal は消して ふつうの続き（${g.level} 面・challenge ${g.challenge}・amai.chal ${await stored(page, 'amai.chal')}）`, g.level === 11 && g.challenge === false && (await stored(page, 'amai.chal')) === null, g);
        await ctx.close();
      }
      // ④ 続きの 1 回の案内
      {
        const { ctx, page } = await openG(browser, 'AW44 ④', { extra: base });
        const h0 = await hintText(page);
        check(`④ふつうの開始では「ちょうせんの つづきから」は出ない（${h0}）`, !/つづきから/.test(h0 || ''), h0);
        await page.evaluate(() => window.AmaiGame.setLevel(5, { challenge: true })); await wait(page, 300);
        const sol = await solutionOf(page);
        await settleG(page); await pressCol(page, sol[0]); await skipG(page); await settleG(page);
        await page.reload(); await wait(page, 300);
        const h1 = await hintText(page);
        check(`④もどしていない ちょうせんの続き：「ちょうせんの つづきから」だけ（${h1}）`, /ちょうせんの つづきから/.test(h1 || '') && !/もどしたので/.test(h1 || ''), h1);
        await page.click('#undoBtn'); await wait(page, 150);
        await page.reload(); await wait(page, 300);
        const h2 = await hintText(page);
        check(`④もどした ちょうせんの続き：「もどしたので きんの わは つかないよ」も（${h2}）`, /ちょうせんの つづきから/.test(h2 || '') && /もどしたので きんの わは つかないよ/.test(h2 || ''), h2);
        await ctx.close();
      }
    },
  },
  // ---------- とける みち（2026-11-26。約束 §0.13・§1.14・計画書 docs/plans/amai-count.md） ----------
  {
    id: 'AW45', tier: 'smoke', title: 'あまいもの とける みち の表示（2026-11-26。約束 §1.14）：①1 面の最初は「とける みち ／ N とおり」（N＝Node の countSearch のちょうどの数）・巣をはさんで左に「とける みち」、右に数（絵の箱の下の行・絵に重ならない・SE 縦に収まる・字 12px 以上）②3 面の最初（100 いじょう）は棒（長さ 100・読み上げ「たくさん」）③押した直後は数えている（data-state counting）→ 数え終わると数 ④とけない局面（あと 1 手で必ず うごかせない・うごかせない）は「この ままだと とけないよ」（zero）⑤クリアしたら出さない',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const { ctx, page } = await openG(browser, 'AW45', { v: SMOKE_V() });
      // ① 1 面
      await setLevel(page, 1);
      const g1 = await waitCount(page);
      const c1 = L.createLevel(1, L.pickPicture(1, null));
      const n1 = L.countSearch(c1.state, { path: c1.info.solution });
      const box1 = await pathsBox(page);
      check(`①1 面の最初：${J(g1.paths)}（Node ${n1.result} ${n1.n}）`, g1.paths.state === 'exact' && g1.paths.n === n1.n && n1.result === 'exact' && g1.paths.text === `とける みち ${n1.n} とおり`, { paths: g1.paths, n1 });
      check(`①巣をはさんで左に「とける みち」・右に数、絵の箱の下の行で絵に重ならず、はみ出さない・字 ${box1.font}px（${J(box1)}）`, box1.ok, box1);
      // ② 3 面
      await setLevel(page, 3);
      const g3 = await waitCount(page);
      const bar3 = await page.evaluate(() => { const b = document.querySelector('#pathsVal .bar'); return b ? { role: b.getAttribute('role'), label: b.getAttribute('aria-label'), w: b.firstElementChild && b.firstElementChild.style.width } : null; });
      check(`②3 面の最初（100 いじょう）は棒 100（${J(g3.paths)}・${J(bar3)}。2026-11-27 に「100 いじょう」の文字から棒へ）`, g3.paths.state === 'many' && g3.paths.n === 100 && g3.paths.bar === 100 && g3.paths.text === 'とける みち' && !!bar3 && bar3.role === 'img' && bar3.label === 'たくさん' && /(^|\D)100%/.test(bar3.w), { paths: g3.paths, bar3 });
      // ③ 押した直後
      const sol3 = await solutionOf(page);
      const right = await page.evaluate((c) => { window.AmaiGame.press(c); return window.AmaiGame.getState().paths; }, sol3[0]);
      await settleG(page); await skipG(page);
      const g3b = await waitCount(page);
      check(`③押した直後は数えている（${J(right)}）→ 数え終わると数（${J(g3b.paths)}）`, right.state === 'counting' && right.n === null && (g3b.paths.state === 'many' || g3b.paths.state === 'exact') && g3b.paths.n >= 1, { right, after: g3b.paths });
      // ④ とけない局面（手で組む。R が外、B は R に囲まれた内側）
      const map = ['RRRRR', 'RBBBR', 'RRRRR'];
      const near = mkState(L, map, { slots: [{ c: 5, n: 1 }, { c: 5, n: 1 }], cols: [[{ c: 5, n: 1 }, { c: 0, n: 12 }], [], [], []] });
      await page.evaluate((s) => window.AmaiGame.setState(s), near); await wait(page, 100);
      const gn = await waitCount(page);
      const zbox = await pathsBox(page);
      const stuck = mkState(L, map, { slots: [{ c: 5, n: 1 }, { c: 5, n: 1 }, { c: 5, n: 1 }], cols: [[{ c: 0, n: 12 }], [], [], []] });
      await page.evaluate((s) => window.AmaiGame.setState(s), stuck); await wait(page, 300);
      const gs2 = await waitCount(page);
      check(`④あと 1 手で うごかせない局面（${J(gn.paths)}・stuck ${gn.stuck}）・うごかせない局面（${J(gs2.paths)}・${gs2.overlay}）は「この ままだと とけないよ」・はみ出さない（${zbox.ok}）`, gn.paths.state === 'zero' && gn.paths.n === 0 && gn.paths.text === 'この ままだと とけないよ' && !gn.stuck && gs2.paths.state === 'zero' && zbox.ok, { gn: gn.paths, gs2: gs2.paths, zbox });
      // ⑤ クリア
      await setLevel(page, 1);
      await playSolution(page);
      const c = await toClear(page);
      const gw = await gs(page);
      const vis = await page.evaluate(() => getComputedStyle(document.querySelector('#paths')).visibility);
      check(`⑤クリアしたら出さない（${c.overlay}・${J(gw.paths)}・visibility ${vis}）`, c.overlay === 'clear' && gw.paths.state === 'none' && vis === 'hidden', { paths: gw.paths, vis });
      await ctx.close();
    },
  },
  {
    id: 'AW46', tier: 'full', title: 'あまいもの とける みち と もどす先（2026-11-26。約束 §1.14）：①80 面（前の絵）で解の 1 手目を押してから まちがえて うごかせなくなると、［だいじょうぶな ところまで もどす］は覚えている「とける」いちばん新しい局面へ（面の最初まで戻らない。Node で同じ手を数えた戻し先と同じ）・戻ったら数が 1 とおり いじょう ②ちょうせん（43 面）でも同じ ③1手もどす・やりなおし・開き直し（途中から再開）のあとも、その局面の数（Node で数え直した数と同じ） ④実時間で数えるのに長くかかる局面（80 面の 1 手目の まちがい。Worker の答えを 0.6 秒 おくらせて長くする。課題 AM-41）では「かぞえてるよ…」を出してから「わからない」か数 ⑤SE 縦・Safari 縦・SE 横・Safari 横で、どの言葉と 100 いじょう の棒も巣をはさんで はみ出さない',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const { ctx, page } = await openG(browser, 'AW46', { v: SMOKE_V() });
      // ① 80 面（2026-11-10 に並べ替える前の絵。AL24・AW40 と同じ盤）
      const e80 = rewindPlan(L, 80, { pick: { id: OLD_PIC[80], mirror: false, repeat: false } });
      check(`①Node：解の 1 手目のあと まちがえて ${e80.seq.length} 手で うごかせない・覚えありの戻し先 k＝${e80.memoK}（覚えなしなら ${e80.oldK}）`, e80.stuck && e80.memoK > 0 && e80.oldK < e80.memoK, e80);
      await setOldLevel(page, 80);
      const r80 = await playAndRewind(page, e80.seq);
      check(`①画面：うごかせない（${r80.card}）→ もどすと押した数 ${e80.seq.length} → ${r80.g.presses}（Node の戻し先 ${e80.memoK}・面の最初へ戻らない）・ヒント「${r80.g.hint}」・とける みち ${J(r80.g.paths)}`, r80.card === 'stuck' && r80.g.presses === e80.memoK && r80.g.presses > 0 && /ここからなら/.test(r80.g.hint) && r80.g.paths.n >= 1 && ['exact', 'many', 'some'].includes(r80.g.paths.state), r80);
      // ② ちょうせん（43 面・今の絵）
      const e43 = rewindPlan(L, 43, { chal: true });
      await page.evaluate(() => window.AmaiGame.setLevel(43, { challenge: true })); await wait(page, 150);
      const r43 = await playAndRewind(page, e43.seq);
      check(`②ちょうせん 43 面：Node の戻し先 ${e43.memoK}（覚えなし ${e43.oldK}）→ 画面 ${r43.g.presses}（${r43.card}・わく ${r43.g.slotCount}・chalUsed ${r43.g.chalUsed}）・${J(r43.g.paths)}`, e43.stuck && e43.memoK > 0 && r43.card === 'stuck' && r43.g.presses === e43.memoK && r43.g.slotCount === 2 && r43.g.chalUsed === true && r43.g.paths.n >= 1, { e43, r43 });
      // ③ 1手もどす・やりなおし・開き直し
      await setLevel(page, 5);
      const sol5 = await solutionOf(page);
      for (const c of sol5.slice(0, 3)) { await settleG(page); await pressCol(page, c); await skipG(page); await wait(page, 100); }
      await settleG(page); await skipG(page);
      await page.evaluate(() => window.AmaiGame.press([0, 1, 2, 3].find((c) => window.AmaiLogic.canPress(window.AmaiLogic.validateState(window.AmaiGame.logic()), c) === null)));
      await settleG(page); await skipG(page); await waitCount(page);
      await page.click('#undoBtn'); await wait(page, 100); await settleG(page); await skipG(page);
      const u = await sameAsFresh(page);
      await page.click('#restartBtn'); await wait(page, 450); await clickCmd(page, 'restartYes'); await wait(page, 150);
      const rs = await sameAsFresh(page);
      for (const c of sol5.slice(0, 4)) { await settleG(page); await pressCol(page, c); await skipG(page); await wait(page, 100); }
      await settleG(page); await skipG(page);
      const before = await sameAsFresh(page);
      await page.reload(); await wait(page, 300);
      const re = await sameAsFresh(page);
      check(`③1手もどす（${J(u)}）・やりなおし（${J(rs)}）・開き直し（前 ${J(before.shown)} → ${J(re)}）のあとも その局面の数`, u.ok && rs.ok && re.ok && before.ok && re.presses === 4 && re.shown.state === before.shown.state && re.shown.n === before.shown.n, { u, rs, before, re });
      await ctx.close();
      // ④ 実時間（早送りなし）で「かぞえてるよ…」
      //   Worker の答えを 0.6 秒 おくらせて「数えるのに長くかかる」を作る（v95。課題 AM-41：80 面の 1 手目の まちがいの数えは、
      //   このクラウドでは 1 回目の答え（わからない）まで約 0.2 秒で、出すまでの待ち COUNT_SHOW_MS 0.25 秒より短い。単独では毎回、
      //   full では重さしだいで「かぞえてるよ…」が出なかった。局面の速さに頼らない。見張りの 8 秒よりずっと短い）
      {
        const SLOW_WORKER = () => {
          const W = window.Worker;
          if (typeof W !== 'function') return;
          window.Worker = class extends W {
            get onmessage() { return super.onmessage; }
            set onmessage(f) { super.onmessage = typeof f === 'function' ? (ev) => setTimeout(() => f.call(this, ev), 600) : f; }
          };
        };
        const { ctx: c2, page: p2 } = await newPage(browser, SMOKE_V(), 'AW46-実時間', { initScript: SLOW_WORKER });
        await gotoG(p2);
        await setOldLevel(p2, 80);
        await sleep(300);
        const sol80 = await solutionOf(p2);
        const seen = await p2.evaluate(async (first) => {
          const G = window.AmaiGame, L = window.AmaiLogic;
          const st = L.validateState(G.logic());
          const wrong = [0, 1, 2, 3].find((c) => c !== first && L.canPress(st, c) === null);
          const texts = [];
          const ob = new MutationObserver(() => texts.push(document.querySelector('#paths').dataset.state + ':' + document.querySelector('#pathsVal').textContent));
          ob.observe(document.querySelector('#paths'), { subtree: true, childList: true, characterData: true, attributes: true });
          G.press(wrong);
          const t0 = performance.now();
          while (performance.now() - t0 < 20000) { await new Promise((r) => setTimeout(r, 100)); if (G.getState().paths.state !== 'counting') break; }
          ob.disconnect();
          return { wrong, texts, end: G.getState().paths, ms: Math.round(performance.now() - t0) };
        }, sol80[0]);
        check(`④実時間で長くかかる局面（Worker の答えを 0.6 秒 おくらせる・列 ${seen.wrong}・${seen.ms}ms）は「かぞえてるよ…」を出してから（${J([...new Set(seen.texts)].slice(0, 6))}）→ ${J(seen.end)}`, seen.texts.includes('counting:かぞえてるよ…') && ['unknown', 'some', 'many', 'exact'].includes(seen.end.state) && (seen.end.state !== 'unknown' || seen.end.text === 'とける みち まだ わからない'), seen);
        await c2.close();
      }
      // ⑤ 画面の大きさ：どの言葉も はみ出さない
      const BAR = '<span class="bar" role="img" aria-label="たくさん"><i style="width:100%"></i></span>';   // 100 いじょう の棒（2026-11-27）
      const WORDS = [['とける みち', 'かぞえてるよ…'], ['とける みち', '99 とおり'], ['とける みち', BAR], ['とける みち', '99 いじょう'], ['とける みち', 'まだ わからない'], ['この ままだと', 'とけないよ'], ['とける みち', '100 いじょう']];
      const bad = [];
      for (const v of [view('SE', 'p', 'app'), view('SE', 'p', 'safari'), view('SE', 'l', 'app'), custom(568, 270, null, 'SE Safari 横 568×270')]) {
        const { ctx: c3, page: p3 } = await openG(browser, 'AW46-' + v.label, { v });
        await setLevel(p3, 80); await wait(p3, 300);
        for (const [a, b] of WORDS) {
          await p3.evaluate(([a, b]) => { document.querySelector('#pathsLab').textContent = a; const v = document.querySelector('#pathsVal'); if (b.startsWith('<')) v.innerHTML = b; else v.textContent = b; }, [a, b]);
          const bx = await pathsBox(p3);
          if (!bx.ok) bad.push({ v: v.label, a, b, bx });
        }
        await c3.close();
      }
      check(`⑤SE 縦・Safari 縦・SE 横・Safari 横で 6 つの言葉と棒が どれも巣をはさんで収まる（だめ ${bad.length}）`, bad.length === 0, bad);
    },
  },
  {
    id: 'AW47', tier: 'full', solo: true, flaky: { why: 'iPhone XS 相当（CPU 4 倍遅く）で長い処理と実時間を測る（⑤）', checks: /XS 相当：(数えている間|もどすを押してから答えまで)/ }, title: 'あまいもの とける みち を Worker で数える（2026-11-26。約束 §1.14 N11・計画書 amai-worker.md）：①ふつうは Worker（counter worker）で、1 面・3 面の数が Node と同じ・ちょうせん 43 面の［だいじょうぶな ところまで もどす］の戻し先が Node と同じ ②Worker を消したページ（window.Worker なし）は画面の中で数え（counter main）、同じ数・同じ戻し先 ③Worker のファイルが読めない（404）・Worker が頼みの途中で落ちる・答えない（8 秒）ときは画面の中に戻って数が出る（落ちない）④Worker でも 押す・1手もどす のたびに古い答えを捨てて、今の局面の数（Node で数え直した数と同じ）⑥数えている途中に裏へ回して 8 秒より長くたってから戻っても Worker を使い続ける ⑦古い頼みの答えは捨てる ⑧面を変えたら Worker の覚えを作り直す ⑤iPhone XS 相当（Chromium・CPU 4 倍遅く・375×812・実時間）で 80 面の 1 手目の まちがいを Worker で数えている間、画面のスレッドに 50ms を超える長い処理が無い・30 面で 59 手のあと［だいじょうぶな ところまで もどす］を押してから答えまでの長い処理が 100ms 以下',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const e43 = rewindPlan(L, 43, { chal: true });
      const n1 = (() => { const c = L.createLevel(1, L.pickPicture(1, null)); return L.countSearch(c.state, { path: c.info.solution }); })();
      // ①② Worker あり・なし で、同じ数・同じ戻し先
      const noWorker = () => { try { delete window.Worker; } catch (e) { /* 何もしない */ } try { window.Worker = undefined; } catch (e) { /* 何もしない */ } };
      for (const [tag, opts, want] of [['①Worker', {}, 'worker'], ['②Worker なし', { initScript: noWorker }, 'main']]) {
        const { ctx, page } = await openG(browser, 'AW47 ' + tag, { v: SMOKE_V(), opts });
        await setLevel(page, 1);
        const g1 = await waitCount(page);
        await setLevel(page, 3);
        const g3 = await waitCount(page);
        await setLevel(page, 60);   // 道しるべ（solution）が無いと 1,500 局面でも「わからない」面（約束 §1.14 N5）
        const g60 = await waitCount(page);
        check(`${tag}：数える所 ${g1.counter}（${want}）・1 面 ${J(g1.paths)}（Node ${n1.result} ${n1.n}）・3 面 ${J(g3.paths)}・60 面（道しるべ）${J(g60.paths)}`, g1.counter === want && g3.counter === want && g60.counter === want && g1.paths.state === 'exact' && g1.paths.n === n1.n && g3.paths.state === 'many' && g60.paths.state === 'many', { g1: g1.paths, g3: g3.paths, g60: g60.paths, c: g1.counter });
        await page.evaluate(() => window.AmaiGame.setLevel(43, { challenge: true })); await wait(page, 150);
        const r43 = await playAndRewind(page, e43.seq);
        check(`${tag}：ちょうせん 43 面の戻し先 ${r43.g.presses}（Node ${e43.memoK}）・${J(r43.g.paths)}・数える所 ${r43.g.counter}`, r43.card === 'stuck' && r43.g.presses === e43.memoK && r43.g.paths.n >= 1 && r43.g.counter === want, { r43, e43: e43.memoK });
        if (want === 'worker') {
          // ④ 押す・1手もどす を続けても、今の局面の数（古い答えは捨てる）
          await setLevel(page, 5);
          const sol5 = await solutionOf(page);
          await page.evaluate((m) => { for (const c of m.slice(0, 3)) { window.AmaiGame.settle(); window.AmaiGame.press(c); } }, sol5);   // 数え終わる前に次々押す
          await settleG(page); await skipG(page);
          const a = await sameAsFresh(page);
          await page.click('#undoBtn'); await wait(page, 50); await page.click('#undoBtn'); await wait(page, 100); await settleG(page); await skipG(page);
          const b = await sameAsFresh(page);
          check(`④Worker で 次々に押す（${J(a)}）・1手もどす 2 回（${J(b)}）のあとも今の局面の数`, a.ok && b.ok && a.presses === 3 && b.presses === 1 && a.shown.n !== null && b.shown.n !== null && (await gs(page)).counter === 'worker', { a, b });
        }
        await ctx.close();
      }
      // ③ Worker が使えないとき（読めない・途中で落ちる・答えない）は画面の中に戻る
      const BAD = {
        '404': (r) => r.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }),
        '途中で落ちる': (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'self.postMessage({ t: "ready" }); self.onmessage = () => { throw new Error("わざと落とす"); };' }),
        '答えない': (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'self.postMessage({ t: "ready" }); self.onmessage = () => {};' }),
      };
      for (const [tag, fn] of Object.entries(BAD)) {
        const { ctx, page } = await openG(browser, 'AW47 ③' + tag, { v: SMOKE_V(), opts: { allowNetErrors: true } });
        await page.route(/\/games\/amai\/count-worker\.js/, fn);
        await page.reload(); await wait(page, 300);
        await setLevel(page, 1);
        let g = null;
        const t0 = Date.now();
        for (;;) { g = await gs(page); if ((g.paths.state !== 'counting' && g.counter === 'main') || Date.now() - t0 > 20000) break; await sleep(200); await wait(page, 1000); }
        const ms = Date.now() - t0;
        check(`③${tag}：画面の中に戻って（${g.counter}・${ms}ms）1 面の数 ${J(g.paths)}（Node ${n1.n}）`, g.counter === 'main' && g.paths.state === 'exact' && g.paths.n === n1.n, { g: g.paths, c: g.counter, ms });
        await ctx.close();
      }
      // ⑦ 古い頼みの答えは捨てる（技術レビュー 中-3 a）：2 つめの頼み（1 面）には 0.3 秒で「11 とおり」、ほかの頼みには 1.5 秒で「7 とおり」と答える Worker に替え、
      //   1 面を始めてすぐ押す（3 つめの頼み）。先に来る 2 つめの答え（11）は古いので捨て、3 つめの答え（7）を出す
      {
        const { ctx, page } = await openG(browser, 'AW47 ⑦古い答え', { v: SMOKE_V() });
        await page.route(/\/games\/amai\/count-worker\.js/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'let i = 0; self.postMessage({ t: "ready" }); self.onmessage = (e) => { const m = e.data; if (!m || m.t !== "count") return; i += 1; const k = i; setTimeout(() => self.postMessage({ t: "count", seq: m.seq, result: "exact", n: k === 2 ? 11 : 7, size: 0 }), k === 2 ? 300 : 1500); };' }));
        await page.reload(); await wait(page, 300);
        await setLevel(page, 1);
        const sol1 = await solutionOf(page);
        await pressCol(page, sol1[0]); await wait(page, 10);
        let g = null;
        for (let i = 0; i < 30; i++) { await sleep(200); g = await gs(page); if (g.paths.state !== 'counting') break; }
        await sleep(400); g = await gs(page);
        check(`⑦先に来た古い頼みの答え（11 とおり）は捨て、今の頼みの答え（7 とおり）を出す（${J(g.paths)}・${g.counter}）`, g.counter === 'worker' && g.paths.state === 'exact' && g.paths.n === 7, { g: g.paths, c: g.counter });
        await ctx.close();
      }
      // ⑧ 面を変えたら Worker の覚えを作り直す（技術レビュー 中-3 c）：1 面のあとに 3 面を数えた覚えの件数が、Node で 3 面だけを数えた覚えの件数と同じ（1 面の分が残っていない）
      {
        const { ctx, page } = await openG(browser, 'AW47 ⑧覚え', { v: SMOKE_V() });
        await setLevel(page, 1); await waitCount(page);
        await setLevel(page, 3); const a = await waitCount(page);
        await setLevel(page, 1); await waitCount(page);
        await setLevel(page, 3); const b = await waitCount(page);
        const c3 = L.createLevel(3, L.pickPicture(3, null)), m3 = L.makeCountMemo();
        L.countSearch(c3.state, { memo: m3, path: c3.info.solution });
        check(`⑧面を変えたら Worker の覚えを作り直す（1 面のあとの 3 面の覚え ${a.memoSize} 件・1 面→3 面とやり直して ${b.memoSize} 件＝Node で 3 面だけを数えた覚え ${m3.size} 件・${b.counter}）`, a.counter === 'worker' && a.memoSize === m3.size && b.memoSize === m3.size && m3.size > 0, { a: a.memoSize, b: b.memoSize, node: m3.size });
        await ctx.close();
      }
      // ⑥ 裏へ回っている間（8 秒より長く）は見張らない：戻っても Worker を使い続け、Worker の答えを出す（UX レビュー 1。2026-11-26）
      //   答えを 3 秒（本当の時間）遅らせる Worker に替え、数えている途中で裏へ回して 20 秒（早送り）待ってから戻す
      {
        const { ctx, page } = await openG(browser, 'AW47 ⑥裏', { v: SMOKE_V() });
        await page.route(/\/games\/amai\/count-worker\.js/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'self.postMessage({ t: "ready" }); self.onmessage = (e) => { const m = e.data; if (m && m.t === "count") setTimeout(() => self.postMessage({ t: "count", seq: m.seq, result: "exact", n: 7 }), 3000); };' }));
        await page.reload(); await wait(page, 300);
        await setLevel(page, 1);
        const before = await gs(page);
        await setHidden(page, true); await wait(page, 20000);
        const hid = await gs(page);
        await setHidden(page, false);
        let g = null;
        for (let i = 0; i < 40; i++) { await sleep(200); g = await gs(page); if (g.paths.state !== 'counting') break; }
        check(`⑥数えている途中（${before.paths.state}）に裏へ回して 20 秒たってから戻っても Worker のまま（裏 ${hid.counter} → ${g.counter}）・Worker の答え（7 とおり）を出す（${J(g.paths)}）`, before.paths.state === 'counting' && hid.counter === 'worker' && g.counter === 'worker' && g.paths.state === 'exact' && g.paths.n === 7, { before: before.paths, hid: hid.counter, g: g.paths, c: g.counter });
        await ctx.close();
      }
      // ⑤ 性能（iPhone XS 相当＝CPU 4 倍遅く・375×812・実時間。§0.14・§7.5）：重い局面を Worker で数えている間、画面のスレッドに 50ms を超える長い処理が出ない
      //   （CDP の CPU 遅くは Worker には効かないので、数が出るまでの時間は目安だけ見る。押したときの描き＝最初の 0.3 秒は数えない）
      if (IS_CHROMIUM) {
        const { ctx, page } = await newPage(browser, custom(375, 812, null, 'iPhone XS 375×812'), 'AW47 ⑤XS', {});
        await gotoG(page);
        await setOldLevel(page, 80);
        await sleep(300);
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const sol80 = await solutionOf(page);
        const r = await page.evaluate(async (first) => {
          const G = window.AmaiGame, L = window.AmaiLogic;
          const st = L.validateState(G.logic());
          const wrong = [0, 1, 2, 3].find((c) => c !== first && L.canPress(st, c) === null);
          const lt = [];
          const ob = new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push({ d: e.duration, t: e.startTime }); });
          ob.observe({ type: 'longtask' });
          const t0 = performance.now();
          G.press(wrong);
          while (performance.now() - t0 < 30000) { await new Promise((res) => setTimeout(res, 50)); if (G.getState().paths.state !== 'counting') break; }
          const t1 = performance.now();
          await new Promise((res) => setTimeout(res, 100));
          ob.disconnect();
          const late = lt.filter((e) => e.t > t0 + 300 && e.t < t1 && e.d > 50);
          return { wrong, ms: Math.round(t1 - t0), counter: G.getState().counter, end: G.getState().paths, lt: lt.map((e) => Math.round(e.d)), late: late.length, lateMax: Math.round(late.reduce((a, e) => Math.max(a, e.d), 0)) };
        }, sol80[0]);
        check(`⑤XS 相当（CPU 4 倍遅く・375×812）：80 面の 1 手目の まちがい（列 ${r.wrong}）を Worker で数え終える（${r.counter}・${J(r.end)}）`, r.counter === 'worker' && r.end.state !== 'counting', r);
        check(`⑤XS 相当：数えている間（押して 0.3 秒より後）に 50ms を超える長い処理が ${r.late} 回（最大 ${r.lateMax}ms）で 0 回・数が出るまで ${r.ms}ms（15 秒以内）`, r.late === 0 && r.ms <= 15000, r);
        await ctx.close();
      }
      // ⑤b 長い並びの［だいじょうぶな ところまで もどす］（30 面・64×48 の絵で 59 手。途中から再開していない面）：押した瞬間から Worker の答えが来るまでの長い処理の最大（性能レビュー 中3）
      //   局面の並びを Worker へ送る写しが画面のスレッドを止めないこと（cells は Int8Array で渡す。§1.14 N11）。答えが来たあとの描き直し（applyRewind）は数えない
      if (IS_CHROMIUM) {
        const e30 = rewindPlan(L, 30);
        const { ctx, page } = await newPage(browser, custom(375, 812, null, 'iPhone XS 375×812'), 'AW47 ⑤bXS', {});
        await gotoG(page);
        await setLevel(page, 30);
        for (const c of e30.seq) {
          await settleG(page); await skipG(page);
          if ((await gs(page)).overlay === 'rescue') { await sleep(450); await clickCmd(page, 'close'); }
          const k = await pressCol(page, c);
          if (k !== 'press') throw new Error(`⑤b 列 ${c} が押せない（${k}）`);
          await skipG(page);
          await waitCount(page);   // 押すたびに数え終わるまで待つ（覚えが Node と同じになる）
        }
        await settleG(page); await skipG(page); await sleep(600);
        let g0 = await gs(page);
        for (let i = 0; i < 50 && g0.paths.state === 'counting'; i++) { await sleep(100); g0 = await gs(page); }
        await sleep(500); g0 = await gs(page);
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const r = await page.evaluate(async () => {
          const lt = [];
          const ob = new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push({ d: e.duration, t: e.startTime }); });
          ob.observe({ type: 'longtask' });
          const b = document.querySelector('#overlay:not([hidden]) [data-cmd="rewindYes"]');
          if (!b) { ob.disconnect(); return { none: true }; }
          const t0 = performance.now();
          b.click();
          let last = t0;
          while (performance.now() - t0 < 20000) { await new Promise((res) => setTimeout(res, 5)); if (!window.AmaiGame.getState().rescuing) break; last = performance.now(); }
          await new Promise((res) => setTimeout(res, 200));
          ob.disconnect();
          const before = lt.filter((e) => e.t >= t0 - 1 && e.t < last);
          return { ms: Math.round(last - t0), max: Math.round(before.reduce((a, e) => Math.max(a, e.d), 0)), n: before.length, all: lt.map((e) => Math.round(e.d)), presses: window.AmaiGame.getState().presses, counter: window.AmaiGame.getState().counter };
        });
        check(`⑤bXS 相当：30 面 ${e30.seq.length} 手（${g0.overlay}）で［だいじょうぶな ところまで もどす］→ 押した数 ${r.presses}（Node ${e30.memoK}）・Worker（${r.counter}）`, !r.none && g0.overlay === 'stuck' && r.presses === e30.memoK && r.counter === 'worker', { r, g0: g0.overlay, k: e30.memoK });
        check(`⑤bXS 相当：もどすを押してから答えまで（${r.ms}ms）の長い処理の最大 ${r.max}ms（100ms 以下。ユーザー「100ms以下であれば課題ではありません」）`, !r.none && r.max <= 100, r);
        await ctx.close();
      }
    },
  },
  {
    id: 'AW48', tier: 'smoke', title: 'あまいもの とける みち の棒（2026-11-27。約束 §1.14 N7・計画書 amai-paths-bar.md）：①3 面の最初（100 いじょう）は棒 100（role=img・aria-label「たくさん」）②解の順に押して数え終わるたび、棒＝round(100 × まだ押していない箱 ÷ 面の最初の箱) で前より短い（増えない）③1手もどす で前の長さに戻る ④setState の局面は その局面を面の最初として棒 100 ⑤棒の中身と溝・絵の箱の下の地のコントラストが 3:1 以上 ⑥SE 縦・Safari 縦・SE 横・Safari 横 568×270・XS 375×812・iPad 縦（96px より長い）で棒が巣をはさんで右の欄に収まる ⑦途中から再開した面（3 面を 3 手押して開き直す）も面の最初の箱の数で割った長さ',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const boxes = (g) => g.cols.reduce((a, c) => a + c.length, 0);
      const want = (n, base) => Math.max(1, Math.min(100, Math.round(100 * n / base)));
      const { ctx, page } = await openG(browser, 'AW48', { v: SMOKE_V() });
      // ① 3 面の最初
      await setLevel(page, 3);
      const g0 = await waitCount(page);
      const base = boxes(g0);
      const dom = await page.evaluate(() => { const b = document.querySelector('#pathsVal .bar'); return b ? { role: b.getAttribute('role'), label: b.getAttribute('aria-label'), w: b.firstElementChild.style.width, data: document.querySelector('#paths').dataset.bar } : null; });
      check(`①3 面の最初は棒 100（${J(g0.paths)}・${J(dom)}）`, g0.paths.state === 'many' && g0.paths.bar === 100 && !!dom && dom.role === 'img' && dom.label === 'たくさん' && /(^|\D)100%/.test(dom.w) && dom.data === '100', { paths: g0.paths, dom });
      // ② 解の順に押す
      const sol = await solutionOf(page);
      const seen = [];
      let prev = 100, ok2 = true;
      for (const c of sol.slice(0, 6)) {
        await settleG(page); await skipG(page);
        await pressCol(page, c); await skipG(page);
        const g = await waitCount(page);
        if (g.paths.state !== 'many') { seen.push({ st: g.paths.state }); continue; }
        const w = want(boxes(g), base);
        const dw = await page.evaluate(() => { const i = document.querySelector('#pathsVal .bar i'); return i ? i.style.width : null; });   // 画面の棒の長さ（data-bar だけでなく）
        seen.push({ bar: g.paths.bar, dom: dw, want: w, boxes: boxes(g) });
        if (g.paths.bar !== w || !new RegExp(`(^|\\D)${w}%`).test(dw || '') || !(g.paths.bar < prev)) ok2 = false;
        prev = g.paths.bar;
      }
      check(`②押すたびに棒が縮む（${J(seen)}・面の最初の箱 ${base}）`, ok2 && seen.filter((x) => x.bar !== undefined).length >= 4, seen);
      // ③ 1手もどす
      const before = (await gs(page)).paths.bar;
      await page.click('#undoBtn'); await wait(page, 100); await settleG(page); await skipG(page);
      const gu = await waitCount(page);
      check(`③1手もどす で棒が伸びる（${before} → ${gu.paths.bar}・のぞむ ${want(boxes(gu), base)}）`, gu.paths.state === 'many' && gu.paths.bar === want(boxes(gu), base) && gu.paths.bar > before, { before, after: gu.paths });
      // ④ setState の局面（前の面は箱の多い 30 面にしておく：覚え直さないと 30 面の箱の数で割って 100 より短くなる）
      await setLevel(page, 30); await waitCount(page);
      const c5 = L.createLevel(5, L.pickPicture(5, null));
      let s5 = c5.state;
      for (const c of c5.info.solution.slice(0, 2)) { for (;;) { const r = L.step(s5); if (!r.moved) break; s5 = r.state; } s5 = L.press(s5, c).state; }
      await page.evaluate((s) => window.AmaiGame.setState(s), JSON.parse(JSON.stringify(s5))); await wait(page, 100);
      const g5 = await waitCount(page);
      const dom5 = await page.evaluate(() => { const i = document.querySelector('#pathsVal .bar i'); return i ? i.style.width : null; });
      check(`④setState の局面（30 面のあと、5 面を 2 手進めた局面）は その局面を面の最初として棒 100（${J(g5.paths)}・画面 ${dom5}）`, g5.paths.state === 'many' && g5.paths.bar === 100 && /(^|\D)100%/.test(dom5 || ''), { paths: g5.paths, dom5 });
      // ⑤ コントラスト（中身と溝・中身と絵の箱の下の地）
      await setLevel(page, 3); await waitCount(page);
      const cc = await page.evaluate(() => {
        const rgb = (t) => (t.match(/[\d.]+/g) || []).map(Number);
        const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
        const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const b = document.querySelector('#pathsVal .bar'), i = b.firstElementChild;
        const ground = rgb(getComputedStyle(document.documentElement).getPropertyValue('--wood-dark').trim().replace(/^#(..)(..)(..)$/, (m, r, g, bb) => `${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(bb, 16)}`));
        const fill = rgb(getComputedStyle(i).backgroundColor);
        const t = rgb(getComputedStyle(b).backgroundColor), a = t.length > 3 ? t[3] : 1;
        const track = [0, 1, 2].map((k) => t[k] * a + ground[k] * (1 - a));
        return { fillTrack: Math.round(100 * cr(fill, track)) / 100, fillGround: Math.round(100 * cr(fill, ground)) / 100, fill, track, ground };
      });
      check(`⑤棒の中身と溝 ${cc.fillTrack}:1・中身と絵の箱の下の地 ${cc.fillGround}:1（どちらも 3:1 以上）`, cc.fillTrack >= 3 && cc.fillGround >= 3, cc);
      // ⑦ 途中から再開した面：3 面で解の順に 3 手押して開き直すと、面の最初の箱の数で割った長さ（100 より短い。技術レビュー M-1）
      {
        const sol3 = await solutionOf(page);
        for (const c of sol3.slice(0, 3)) { await settleG(page); await skipG(page); await pressCol(page, c); await skipG(page); await waitCount(page); }
        await settleG(page); await skipG(page); await wait(page, 100);
        await page.reload(); await wait(page, 300);
        const gr = await waitCount(page);
        const wr = want(boxes(gr), base);
        check(`⑦3 面を 3 手押して開き直すと（押した数 ${gr.presses}）、棒 ${gr.paths.bar}＝round(100 × ${boxes(gr)} ÷ 面の最初の ${base})＝${wr} で 100 より短い`, gr.level === 3 && gr.presses === 3 && gr.paths.state === 'many' && gr.paths.bar === wr && wr < 100, { paths: gr.paths, presses: gr.presses, level: gr.level, boxes: boxes(gr), base });
      }
      await ctx.close();
      // ⑥ 画面の大きさ
      const bad = [];
      for (const v of [view('SE', 'p', 'app'), view('SE', 'p', 'safari'), view('SE', 'l', 'app'), custom(568, 270, null, 'SE Safari 横 568×270'), custom(375, 812, null, 'iPhone XS 375×812'), view('iPad', 'p', 'app')]) {
        const { ctx: c2, page: p2 } = await openG(browser, 'AW48-' + v.label, { v });
        await setLevel(p2, 3);
        const g = await waitCount(p2);
        const bx = await pathsBox(p2);
        const wide = /iPad/.test(v.label);   // iPad の大きな画面は棒を 120px まで（96px より長い。技術レビュー L-2）
        const inCell = await p2.evaluate((wide) => { const b = document.querySelector('#pathsVal .bar'), v2 = document.querySelector('#pathsVal'); if (!b) return false; const r = b.getBoundingClientRect(), q = v2.getBoundingClientRect(); return r.width >= (wide ? 96.5 : 24) && r.left >= q.left - 0.5 && r.right <= q.right + 0.5; }, wide);
        if (!(g.paths.bar === 100 && bx.ok && inCell)) bad.push({ v: v.label, paths: g.paths, bx, inCell });
        await c2.close();
      }
      check(`⑥SE 縦・Safari 縦・SE 横・568×270・XS・iPad 縦（96px より長い）で棒が巣をはさんで右の欄に収まる（だめ ${bad.length}）`, bad.length === 0, bad);
    },
  },
  // ---------- ヒントけん（2026-12-07。計画書 docs/plans/amai-hint-ticket.md §4・§5・§6。AW49〜AW53） ----------
  // 画面の DOM：#ticketBtn[data-cmd=ticket]（2 行：「ヒント」と .trest「のこり N」。0 枚は「あさ」・data-empty=1・案内の間は「あんない」）・
  //   カードの［つかう］data-cmd=ticketYes・光る箱 .box.front[data-guide="1"]・#hint の言葉。テスト用 API：getState().ticket（{ n, day }）・getState().guide（{ left, cols, at } か null）・hint()（［つかう］と同じ）
  {
    id: 'AW49', tier: 'smoke', title: 'あまいもの ヒントけん（2026-12-07。計画書 amai-hint-ticket.md §4・§6）：①#ticketBtn がある・44px 以上・「のこり N」と aria-label・保存なし（はじめて）は 0 枚で「あさ」、amai.best がある人は 1 枚 ②0 枚で押すと「あさ 6じはんに 1まい ふえるよ」・保存は変わらない ③押すと［つかう］［やめる］のカード（出て 400ms は押せない）、［つかう］で手前の箱に data-guide="1"・保存の n が 1 へる・音 hint ④光った箱を押して落ち着くと次が光り guide.left が 1 ずつへる・5 手で「ここまで」 ⑤SE 縦・Safari 縦・SE 横・568×270・iPad 縦横（ふつう・ちょうせん）でボタンが 44px 以上で画面内・わく・格子・ほかと重ならない',
    async run({ browser, check }) {
      const TZ = 'Asia/Tokyo';
      const NOW = { clockTime: zonedTime(TZ, 2026, 12, 7, 12, 0, 0), timezoneId: TZ };
      const btn = (p) => p.evaluate(() => { const b = document.querySelector('#ticketBtn'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), text: b.textContent.replace(/\s+/g, ''), label: b.getAttribute('aria-label') || '', empty: b.dataset.empty || '', cmd: b.dataset.cmd || '' }; });
      // ① はじめての人（amai.help も無い）：0 枚
      {
        const { ctx, page } = await openG(browser, 'AW49 はじめて', { v: SMOKE_V(), opts: NOW, help: false });
        const b0 = await btn(page), t0 = (await gs(page)).ticket;
        check(`①はじめての人（保存なし）は 0 枚（ticket ${J(t0)}）・ボタンは「あさ」で うすい（data-empty=1。${J(b0)}）`, !!b0 && !!t0 && t0.n === 0 && b0.text.includes('あさ') && b0.empty === '1', { b0, t0 });
        await clickCmd(page, 'close'); await wait(page, 100);
        const before = await stored(page, 'amai.ticket');
        await page.evaluate(() => document.querySelector('#ticketBtn').click()); await wait(page, 150);
        const h0 = await hintText(page), ov = await overlayInfo(page), after = await stored(page, 'amai.ticket');
        check(`②0 枚で押すと「ヒントけんは あさ 6じはんに 1まい ふえるよ」（${h0}）・カードは出ない（${J(ov.cmds)}）・保存は変わらない（${before} → ${after}）`, !!h0 && h0.replace(/\s+/g, ' ').includes('あさ 6じはんに 1まい ふえるよ') && !ov.cmds.includes('ticketYes') && before === after, { h0, ov, before, after });
        await ctx.close();
      }
      // ① 今遊んでいる人（amai.best）：1 枚。ボタンの中身・大きさ
      const { ctx, page } = await openG(browser, 'AW49', { v: SMOKE_V(), opts: { ...NOW, initScript: SFX_SPY }, extra: { 'amai.best': '10' } });
      const HS = await page.evaluate(() => window.AmaiLogic.HINT_STEPS);   // 10 手（計画書 amai-hint-10.md。定数を読む）
      const b1 = await btn(page), t1 = (await gs(page)).ticket;
      check(`①amai.best がある人は 1 枚（ticket ${J(t1)}）・ボタン「ヒント」「のこり 1」・aria-label に「ヒント」と 1・data-cmd=ticket・44px 以上（${J(b1)}）`, !!b1 && !!t1 && t1.n === 1 && /ヒント/.test(b1.text) && /のこり1/.test(b1.text) && /ヒント/.test(b1.label) && /1/.test(b1.label) && b1.cmd === 'ticket' && b1.w >= 44 && b1.h >= 44 && b1.empty !== '1', { b1, t1 });
      // ③ 押す → カード
      await page.evaluate(() => document.querySelector('#ticketBtn').click()); await wait(page, 100);
      const ov1 = await overlayInfo(page);
      check(`③押すとカード［つかう］［やめる］（${J(ov1.cmds)}）・本文に「${HS}かい はこぶ ところまで ひかるよ」と「のこり 1」（${ov1.text}）`, ov1.shown && ov1.cmds.includes('ticketYes') && ov1.cmds.includes('close') && new RegExp(HS + 'かい はこぶ ところまで ひかるよ').test(ov1.text) && /のこり ?1/.test(ov1.text), ov1);
      await clickCmd(page, 'ticketYes'); await wait(page, 50);   // 出て 400ms は押せない
      const early = await gs(page), ovE = await overlayInfo(page);
      check(`出て 100ms で［つかう］は押せない（けんは へらない：${J(early.ticket)}・カード ${ovE.shown}）`, early.ticket.n === 1 && ovE.shown && !early.guide, { early: early.ticket, ovE });
      await wait(page, 500);
      await clickCmd(page, 'ticketYes');
      const lit0 = await waitLit(page);
      const g0 = await gs(page), raw0 = await stored(page, 'amai.ticket');
      const tk0 = (() => { try { return JSON.parse(raw0); } catch { return null; } })();
      const lab = await page.evaluate(() => document.querySelector('.box.front[data-guide="1"]')?.getAttribute('aria-label') || '');
      check(`③［つかう］で手前の箱 1 つが光る（列 ${J(lit0.cols)}）・guide.left ${HS}（${J(g0.guide)}）・けん 1 → 0（state ${J(g0.ticket)}・保存 ${raw0}）・aria-label の終わりに「（ヒント）」（${lab}）・#hint「ヒント あと ${HS}て：ひかっている…」（「のこり」は使わない：${lit0.hint}）`, lit0.cols.length === 1 && !!g0.guide && g0.guide.left === HS && g0.ticket.n === 0 && !!tk0 && tk0.n === 0 && /（ヒント）$/.test(lab) && new RegExp('ヒント あと ' + HS + 'て：ひかっている').test(lit0.hint) && !/のこり/.test(lit0.hint), { lit0, g0: g0.guide, tk0, lab });
      const b2 = await btn(page);
      check(`案内の間のボタン「あんない」（${J(b2)}）`, !!b2 && b2.text.includes('あんない'), b2);
      const pl = (await plays(page)).map((x) => x.n);
      check(`箱が光ったとき音 hint（${J(pl)}）`, pl.includes('hint'), pl);
      // ④ 光った箱を押す → 次が光る
      const lefts = [g0.guide.left];
      let okOrder = true;
      for (let i = 0; i < HS; i++) {
        const lit = await litNow(page);
        if (lit.length !== 1) { okOrder = false; break; }
        await settleG(page);
        const k = await pressCol(page, lit[0]);
        if (k !== 'press') { okOrder = false; break; }
        await skipG(page); await settleG(page); await skipG(page);
        if (i < HS - 1) { const nx = await waitLit(page); lefts.push((await gs(page)).guide?.left ?? null); if (nx.cols.length !== 1) { okOrder = false; break; } }
      }
      await wait(page, 300);
      const gEnd = await gs(page), hEnd = await hintText(page);
      check(`④押すたびに次が 1 つ光り、残りが ${HS} → 1 と へる（${J(lefts)}）`, okOrder && J(lefts) === J(Array.from({ length: HS }, (_, i) => HS - i)), { lefts });
      check(`${HS} 手目を押したあと案内おわり：guide なし（${J(gEnd.guide)}）・光る箱なし・「${hEnd}」に「ここまで」`, !gEnd.guide && (await litNow(page)).length === 0 && /ここまで/.test(hEnd || ''), { g: gEnd.guide, hEnd });
      await ctx.close();
      // ⑤ 画面の大きさ（ふつう・ちょうせん）
      const SEL = '#ticketBtn, .slot, #grid, #picBox, #hint, #tools, .head, .box.front';
      const OV = '.head, #picBox, #hint, .slot, #grid, #tools, #ticketBtn';
      const VS = [view('SE', 'p', 'app'), view('SE', 'p', 'safari'), view('SE', 'l', 'app'), custom(568, 270, null, 'SE Safari 横 568×270'), view('iPad', 'p', 'app'), view('iPad', 'l', 'app')];
      for (const v of VS) {
        for (const chal of [false, true]) {
          const PO = await (async () => { const { ctx: c0, page: p0 } = await openG(browser, 'AW49 絵', {}); const r = await p0.evaluate(() => window.AmaiLogic.PICTURE_ORDER.map((x) => x.id)); await c0.close(); return r; })();
          const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
          const { ctx: c2, page: p2 } = await openG(browser, `AW49 ${v.label}${chal ? ' ちょうせん' : ''}`, { v, opts: NOW, extra: { 'amai.best': '10', 'amai.book': J({ v: 1, got }), 'amai.ticket': J({ v: 1, n: 3, day: '2026-12-07' }) } });
          if (chal) await p2.evaluate(() => window.AmaiGame.setLevel(5, { challenge: true }));
          await wait(p2, 200);
          const r = await layoutProbe(p2, SEL, v.safe, { overlapSel: OV, minSel: '#ticketBtn, .slot, .box.front' });
          const bb = await btn(p2);
          check(`${v.label}${chal ? '・ちょうせん' : ''}：#ticketBtn が 44px 以上（${bb ? bb.w + '×' + bb.h : '無い'}）・画面内・ほかと重ならない・横スクロールなし（${r.n} 要素）`, !!bb && bb.w >= 44 && bb.h >= 44 && r.n > 0 && r.outside.length === 0 && r.overlaps.length === 0 && r.small.length === 0 && !r.hscroll, { bb, r });
          await c2.close();
        }
      }
    },
  },
  {
    id: 'AW50', tier: 'full', title: 'あまいもの ヒントけんの日付（2026-12-07。計画書 amai-hint-ticket.md §2・§6。README「日付・時計」の 3 つ。Asia/Tokyo と America/Los_Angeles）：①0 時またぎ：6:29:50 に開き 11 秒進めて hidden→visible で 1 枚ふえる・23:59:50→0:00 をまたいでも ふえない（切り替わりは 6:30）・カード（あそびかた）を出したまま 6:30 をまたいでも閉じて押すと ふえている・案内の途中でまたいでも案内は続く ②時計が戻る：前の日に戻しても ふえず n はへらない・day が今になり、正しい日に戻すと 1 日分だけ ③保存が壊れている 6 通りで落ちず n が 0〜3 ④はじめての人は 7:00 に開くと次の日の 6:30 まで 0・5:00 に開くと同じ日の 6:30 に 1・2 日あけて 2 枚・5 日あけても 3 枚',
    async run({ browser, check }) {
      const tkOf = async (p) => (await gs(p)).ticket;
      const back = async (p) => { await setHidden(p, true); await wait(p, 50); await setHidden(p, false); await wait(p, 100); };
      const at = (p, tz, y, mo, d, h, mi, s = 0) => p.clock.setSystemTime(zonedTime(tz, y, mo, d, h, mi, s));
      for (const tz of TIMEZONES) {
        const T = (y, mo, d, h, mi, s = 0) => ({ clockTime: zonedTime(tz, y, mo, d, h, mi, s), timezoneId: tz });
        const played = (n, day) => ({ 'amai.best': '10', ...(n === null ? {} : { 'amai.ticket': J({ v: 1, n, day }) }) });
        // ① またぐ
        {
          const { ctx, page } = await openG(browser, `AW50 ①a ${tz}`, { opts: T(2026, 12, 7, 6, 29, 50), extra: played(0, '2026-12-06') });
          const a0 = await tkOf(page);
          await wait(page, 11000); await back(page);
          const a1 = await tkOf(page), raw = await stored(page, 'amai.ticket');
          check(`${tz} 6:29:50 に 0 枚で開き、6:30:01 に戻ると 1 枚（${J(a0)} → ${J(a1)}・保存 ${raw}）`, a0.n === 0 && a0.day === '2026-12-06' && a1.n === 1 && a1.day === '2026-12-07', { a0, a1, raw });
          await ctx.close();
        }
        {
          const { ctx, page } = await openG(browser, `AW50 ①b ${tz}`, { opts: T(2026, 12, 7, 23, 59, 50), extra: played(0, '2026-12-07') });
          await wait(page, 15000); await back(page);
          const b1 = await tkOf(page);
          check(`${tz} 23:59:50 → 0:00:05（0 時またぎ）では ふえない（${J(b1)}）`, b1.n === 0 && b1.day === '2026-12-07', b1);
          await ctx.close();
        }
        {
          const { ctx, page } = await openG(browser, `AW50 ①c ${tz}`, { opts: T(2026, 12, 7, 6, 29, 50), extra: played(0, '2026-12-06'), help: false });
          await wait(page, 11000);
          await clickCmd(page, 'close'); await wait(page, 100);
          await page.evaluate(() => document.querySelector('#ticketBtn').click()); await wait(page, 150);
          const c1 = await tkOf(page), ov = await overlayInfo(page);
          check(`${tz} あそびかたを出したまま 6:30 をまたぎ、閉じて押すと ふえている（${J(c1)}・カード ${J(ov.cmds)}）`, c1.n === 1 && ov.cmds.includes('ticketYes'), { c1, ov });
          await ctx.close();
        }
        {
          const { ctx, page } = await openG(browser, `AW50 ①d ${tz}`, { opts: T(2026, 12, 7, 6, 29, 50), extra: played(1, '2026-12-06') });
          await useHint(page);
          const d0 = await gs(page), l0 = await litNow(page);
          await wait(page, 11000); await back(page); await wait(page, 200);
          const d1 = await gs(page), l1 = await litNow(page);
          check(`${tz} 案内の途中で 6:30 をまたぐ：けんが 1 ふえ（${d0.ticket.n} → ${d1.ticket.n}）、案内は続く（left ${d0.guide?.left} → ${d1.guide?.left}・光る列 ${J(l0)} → ${J(l1)}）`, d0.ticket.n === 0 && d1.ticket.n === 1 && !!d1.guide && d1.guide.left === d0.guide.left && l1.length === 1 && J(l0) === J(l1), { d0: d0.ticket, d1: d1.ticket, l0, l1 });
          await ctx.close();
        }
        // ② 時計が戻る
        {
          const { ctx, page } = await openG(browser, `AW50 ② ${tz}`, { opts: T(2026, 12, 7, 12, 0), extra: played(1, '2026-12-07') });
          await at(page, tz, 2026, 12, 6, 12, 0); await back(page);
          const r1 = await tkOf(page);
          check(`${tz} 時計を前の日に戻しても ふえず、n はへらない・day が今（12-06）になる（${J(r1)}）`, r1.n === 1 && r1.day === '2026-12-06', r1);
          await at(page, tz, 2026, 12, 7, 12, 0); await back(page);
          const r2 = await tkOf(page);
          check(`${tz} 正しい日（12-07）に戻すと 1 日分だけ ふえる（${J(r2)}）`, r2.n === 2 && r2.day === '2026-12-07', r2);
          await at(page, tz, 2026, 12, 3, 12, 0); await back(page);
          const r3 = await tkOf(page);
          check(`${tz} 4 日戻しても（${J(r3)}）n はへらず、増えもしない`, r3.n === 2 && r3.day === '2026-12-03', r3);
          await ctx.close();
        }
        // ③ 保存が壊れている
        {
          const BAD = [
            ['JSON でない', 'notjson', 1], ['n が 99', J({ v: 1, n: 99, day: '2026-12-07' }), 3], ['n が −1', J({ v: 1, n: -1, day: '2026-12-07' }), 1],
            ['day が未来', J({ v: 1, n: 2, day: '2099-01-01' }), 2], ['day が 2026-02-30', J({ v: 1, n: 2, day: '2026-02-30' }), 2], ['day が数', J({ v: 1, n: 2, day: 5 }), 2],
          ];
          for (const [name, raw, want] of BAD) {
            const { ctx, page } = await openG(browser, `AW50 ③ ${tz} ${name}`, { opts: T(2026, 12, 7, 12, 0), extra: { 'amai.best': '10', 'amai.ticket': raw } });
            const t = await tkOf(page), b = await page.evaluate(() => !!document.querySelector('#ticketBtn'));
            check(`${tz} 壊れた amai.ticket（${name}）でも落ちず、n は ${want}（${J(t)}）・ボタンがある`, !!t && t.n === want && b, { t, b });
            await ctx.close();
          }
        }
        // ④ はじめての人・あけた日数
        {
          const { ctx, page } = await openG(browser, `AW50 ④a ${tz}`, { opts: T(2026, 12, 7, 7, 0), help: false });
          const f0 = await tkOf(page);
          await at(page, tz, 2026, 12, 8, 6, 29); await back(page); const f1 = await tkOf(page);
          await at(page, tz, 2026, 12, 8, 6, 31); await back(page); const f2 = await tkOf(page);
          check(`${tz} はじめての人が 7:00 に開く：0 → 次の日の 6:29 でも 0 → 6:31 で 1（${f0.n} → ${f1.n} → ${f2.n}）`, f0.n === 0 && f1.n === 0 && f2.n === 1, { f0, f1, f2 });
          await ctx.close();
        }
        {
          const { ctx, page } = await openG(browser, `AW50 ④b ${tz}`, { opts: T(2026, 12, 7, 5, 0), help: false });
          const f0 = await tkOf(page);
          await at(page, tz, 2026, 12, 7, 6, 29); await back(page); const f1 = await tkOf(page);
          await at(page, tz, 2026, 12, 7, 6, 31); await back(page); const f2 = await tkOf(page);
          check(`${tz} はじめての人が 5:00 に開く：0 → 6:29 でも 0 → 同じ日の 6:31 で 1（${f0.n} → ${f1.n} → ${f2.n}）`, f0.n === 0 && f1.n === 0 && f2.n === 1, { f0, f1, f2 });
          await ctx.close();
        }
        for (const [gap, day, want] of [[2, '2026-12-05', 2], [5, '2026-12-02', 3]]) {
          const { ctx, page } = await openG(browser, `AW50 ④ ${gap}日 ${tz}`, { opts: T(2026, 12, 7, 12, 0), extra: played(0, day) });
          const t = await tkOf(page);
          check(`${tz} ${gap} 日あけて開くと ${want} 枚（${J(t)}）`, t.n === want && t.day === '2026-12-07', t);
          await ctx.close();
        }
      }
    },
  },
  {
    id: 'AW51', tier: 'full', title: 'あまいもの ヒントを使ったときの扱い（2026-12-07。計画書 amai-hint-ticket.md §1・§3・§6）：①ヒントを使ってもどさずにクリアすると「1手もどし なし！」・amai.clean に入る ②案内の途中で 1手もどす と、もどした局面から計算し直して left はへらない・クリアしても花輪なし ③光っていない箱を押すと計算し直して left が 1 へる ④left 1 でちがう箱を押すと案内おわり ⑤運んでいる途中は光らない ⑥ちょうせんで使っても amai.gold に入り amai.chal の used は false のまま ⑦予備軍の局面で使うと けんがへらず予備軍のカード ⑧開き直すと案内は消え、けんはへったまま ⑨計算し直しの途中（2 回目のヒントの頼みに答えない Worker）に予備軍のカード→［もどす］で もどせる（もどした局面になる）・コンソールエラー 0（v91 技術レビュー 直すべき：もどすが取り消され、取りやめが入れ子でくり返した）',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const TZ = 'Asia/Tokyo';
      const NOW = { clockTime: zonedTime(TZ, 2026, 12, 7, 12, 0, 0), timezoneId: TZ };
      const TK = { 'amai.best': '10', 'amai.ticket': J({ v: 1, n: 3, day: '2026-12-07' }) };
      const start = (label, extra = {}, v = SMOKE_V()) => openG(browser, label, { v, opts: NOW, extra: { ...TK, ...extra } });
      const WORD = '1手もどし なし！';
      const otherCol = (p, lit) => p.evaluate((lit) => { const Lg = window.AmaiLogic, G = window.AmaiGame; const st = Lg.validateState(G.logic()); return [0, 1, 2, 3].find((c) => c !== lit && Lg.canPress(st, c) === null); }, lit);
      // ① ヒントを使ってクリア
      {
        const { ctx, page } = await start('AW51 ①');
        await useHint(page);
        const lit = await litNow(page);
        await settleG(page); await pressCol(page, lit[0]); await skipG(page); await settleG(page);
        const s = await finishPlay(page), o = await overlayInfo(page), raw = await stored(page, 'amai.clean');
        const has = await page.evaluate(([raw, id]) => window.AmaiLogic.hasClean(raw, id), [raw, s.picture]);
        check(`①ヒントを使って（光った箱を 1 つ押して）もどさずにクリア：カードに「${WORD}」（${o.text.slice(0, 60)}）・amai.clean に ${s.picture} が入る（${raw}）`, s.overlay === 'clear' && o.text.includes(WORD) && has === true, { o: o.text, raw });
        await ctx.close();
      }
      // ② 途中で 1手もどす
      {
        const { ctx, page } = await start('AW51 ②');
        const HS = await page.evaluate(() => window.AmaiLogic.HINT_STEPS);
        await useHint(page);
        const lit = await litNow(page);
        await settleG(page); await pressCol(page, lit[0]); await skipG(page); await wait(page, 100);
        const l1 = { cols: await litNow(page) }; const g1 = await gs(page);
        const undoDis = await isDisabled(page, '#undoBtn');
        await page.evaluate(() => document.querySelector('#undoBtn').click()); await wait(page, 100); await settleG(page); await skipG(page);
        const l2 = await waitLit(page); const g2 = await gs(page);
        check(`②案内の途中で 1手もどす：もどした局面から計算し直して光る（光る列 ${J(l2.cols)}）・left は へらない（${g1.guide?.left} → ${g2.guide?.left}）・押した数 ${g2.presses}`, !!g1.guide && !!g2.guide && g1.guide.left === HS - 1 && g2.guide.left === HS - 1 && l2.cols.length === 1 && g2.presses === 0 && !undoDis, { undoDis, l1, g1: g1.guide, g2: g2.guide, l2 });
        const s = await finishPlay(page), o = await overlayInfo(page), raw = await stored(page, 'amai.clean');
        check(`②1手もどしたあとクリア：「もどし」の文が出ない（${o.text.slice(0, 50)}）・amai.clean は書かない（${raw}）`, s.overlay === 'clear' && !o.text.includes('もどし') && raw === null, { o: o.text, raw });
        await ctx.close();
      }
      // ③ ちがう箱 ④ left 1 でちがう箱 ⑤ 運んでいる途中
      {
        const { ctx, page } = await start('AW51 ③');
        const HS = await page.evaluate(() => window.AmaiLogic.HINT_STEPS);
        await useHint(page);
        const lit = await litNow(page), oc = await otherCol(page, lit[0]);
        check(`③ちがう箱にできる列がある（光る ${lit[0]}・ほか ${oc}）`, oc !== undefined, { lit, oc });
        if (oc !== undefined) {
          await settleG(page); await pressCol(page, oc); await skipG(page); await settleG(page); await skipG(page);
          const l1 = await waitLit(page), g1 = await gs(page);
          check(`③光っていない箱を押すと、落ち着いてから計算し直して光り、left が ${HS} → ${HS - 1}（${J(g1.guide)}・光る列 ${J(l1.cols)}・「${l1.hint}」）・けんは もう へらない（${g1.ticket.n}）`, !!g1.guide && g1.guide.left === HS - 1 && l1.cols.length === 1 && g1.ticket.n === 2, { g1: g1.guide, l1, t: g1.ticket });
        }
        await ctx.close();
      }
      {
        const { ctx, page } = await start('AW51 ④⑤');
        const HS = await page.evaluate(() => window.AmaiLogic.HINT_STEPS);
        await useHint(page);
        let ok = true, motionLit = null;
        for (let i = 0; i < HS - 1; i++) {
          const lit = await litNow(page);
          if (lit.length !== 1) { ok = false; break; }
          await settleG(page); await pressCol(page, lit[0]);
          if (i === 0) { const mid = await gs(page); motionLit = { stable: mid.stable, lit: await litNow(page) }; }
          await skipG(page); await settleG(page); await skipG(page);
          await waitLit(page);
        }
        const g4 = await gs(page);
        check(`⑤運んでいる途中は光らない（押した直後 stable ${motionLit?.stable}・光る ${J(motionLit?.lit)}）`, !!motionLit && motionLit.stable === false && motionLit.lit.length === 0, motionLit);
        check(`④光る箱を ${HS - 1} 個押すと left 1（${J(g4.guide)}）`, ok && !!g4.guide && g4.guide.left === 1, { ok, g: g4.guide });
        const lit = await litNow(page), oc = await otherCol(page, lit[0]);
        if (oc !== undefined) {
          await settleG(page); await pressCol(page, oc); await skipG(page); await settleG(page); await skipG(page); await wait(page, 300);
          const g5 = await gs(page), h5 = await hintText(page);
          check(`④left 1 でちがう箱を押すと案内おわり（guide ${J(g5.guide)}・光る箱 ${(await litNow(page)).length}・「${h5}」）`, !g5.guide && (await litNow(page)).length === 0 && /ここまで/.test(h5 || ''), { g5: g5.guide, h5 });
        } else check('④left 1 のときちがう箱にできる列がある', false, { lit });
        await ctx.close();
      }
      // ⑥ ちょうせん
      {
        const PO = await (async () => { const { ctx: c0, page: p0 } = await openG(browser, 'AW51 絵'); const r = await p0.evaluate(() => window.AmaiLogic.PICTURE_ORDER.map((x) => x.id)); await c0.close(); return r; })();
        const got = {}; PO.slice(0, 10).forEach((id) => { got[id] = 1; });
        const { ctx, page } = await start('AW51 ⑥', { 'amai.book': J({ v: 1, got }) });
        await page.evaluate(() => window.AmaiGame.setLevel(5, { challenge: true })); await wait(page, 200);
        const s0 = await gs(page);
        await useHint(page);
        const g1 = await gs(page), chalRaw = await stored(page, 'amai.chal'), chal = (() => { try { return JSON.parse(chalRaw); } catch { return null; } })();
        check(`⑥ちょうせんでも使える（challenge ${s0.challenge}・光る ${J((await litNow(page)))}・けん ${g1.ticket.n}）・amai.chal の used は true にならない（${chalRaw && chalRaw.slice(0, 80)}）`, s0.challenge === true && !!g1.guide && g1.ticket.n === 2 && !!chal && chal.used !== true, { s0: s0.challenge, g1: g1.guide, chalRaw });
        const s = await finishPlay(page), raw = await stored(page, 'amai.gold');
        const has = await page.evaluate(([raw, id]) => window.AmaiLogic.hasGold(raw, id), [raw, s.picture]);
        check(`⑥ヒントを使ってちょうせんをクリアすると amai.gold に ${s.picture} が入る（${raw}）`, s.overlay === 'clear' && has === true, { raw, ov: s.overlay });
        await ctx.close();
      }
      // ⑦ 予備軍
      {
        const seq = findPath(L, 40, 'dead', { pick: { id: OLD_PIC[40], mirror: false, repeat: false } });
        check(`⑦40 面で予備軍になる押す列が見つかる（${seq ? seq.length : '-'} 手）`, !!seq);
        if (seq) {
          const { ctx, page } = await start('AW51 ⑦');
          await setOldLevel(page, 40);
          await pressSeq(page, seq);
          await wait(page, 600); await skipG(page); await wait(page, 300);
          const g0 = await gs(page);
          if (g0.overlay === 'rescue') { await wait(page, 450); await clickCmd(page, 'close'); await wait(page, 100); }
          const n0 = (await gs(page)).ticket.n, raw0 = await stored(page, 'amai.ticket');
          await page.evaluate(() => document.querySelector('#ticketBtn').click()); await wait(page, 600);
          if ((await gs(page)).overlay === 'ticket') { await clickCmd(page, 'ticketYes'); await wait(page, 700); }   // 確かめのカードが先に出る作りなら［つかう］まで（予備軍だと分かったら けんは へらさず予備軍のカード）
          const g1 = await gs(page), ov = await overlayInfo(page);
          check(`⑦予備軍の局面で押すと けんがへらず（${n0} → ${g1.ticket.n}・保存 ${raw0} → ${await stored(page, 'amai.ticket')}）、予備軍のカード（overlay ${g1.overlay}）・光る箱なし・案内なし（${J(g1.guide)}）`, g0.doomed === true && g1.ticket.n === n0 && g1.overlay === 'rescue' && !ov.cmds.includes('ticketYes') && !g1.guide, { g0: g0.doomed, g1: g1.overlay, ov });
          await ctx.close();
        }
      }
      // ⑧ 開き直す
      {
        const { ctx, page } = await start('AW51 ⑧');
        await useHint(page);
        await wait(page, 200); await page.reload(); await wait(page, 400);
        const g = await gs(page);
        check(`⑧開き直すと案内は消え（guide ${J(g.guide)}・光る箱 ${(await litNow(page)).length}）、けんは へったまま（${g.ticket.n}）`, !g.guide && (await litNow(page)).length === 0 && g.ticket.n === 2, g);
        await ctx.close();
      }
      // ⑨ 計算し直しの途中に予備軍のカード→［もどす］（本物の Worker に、2 回目からのヒントの頼みだけ答えず beat を送り続ける包みを足す）
      {
        const seq = findPath(L, 40, 'dead', { pick: { id: OLD_PIC[40], mirror: false, repeat: false } });
        check(`⑨40 面で予備軍になる押す列が見つかる（${seq ? seq.length : '-'} 手）`, !!seq && seq.length >= 2);
        if (seq && seq.length >= 2) {
          const WRAP = '\n;(function () { const orig = self.onmessage; let h = 0; self.onmessage = (ev) => { const m = ev && ev.data; if (m && m.t === "hint" && ++h >= 2) { const seq = m.seq; const id = setInterval(() => self.postMessage({ t: "beat", seq }), 200); setTimeout(() => clearInterval(id), 20000); return; } orig(ev); }; })();\n';
          const { ctx, page } = await start('AW51 ⑨');
          const errs = [];
          page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
          page.on('pageerror', (e) => errs.push(e.message));
          await page.route(/\/games\/amai\/count-worker\.js/, async (r) => { const res = await r.fetch(); r.fulfill({ status: 200, contentType: 'text/javascript', body: (await res.text()) + WRAP }); });
          await setOldLevel(page, 40);
          await pressSeq(page, seq.slice(0, -1));
          const g0 = await gs(page);
          if (g0.overlay) { await wait(page, 450); await clickCmd(page, 'close'); await wait(page, 100); }
          const l0 = await useHint(page);
          const last = seq[seq.length - 1];
          check(`⑨ひとつ前の局面でヒントが光り、予備軍になる手（列 ${last}）とちがう（光る ${J(l0.cols)}・counter ${g0.counter}・doomed ${g0.doomed}）`, l0.cols.length === 1 && l0.cols[0] !== last && g0.counter === 'worker', { l0, g0: { counter: g0.counter, doomed: g0.doomed, overlay: g0.overlay } });
          if (l0.cols.length === 1 && l0.cols[0] !== last) {
            await settleG(page); await pressCol(page, last);
            for (let i = 0; i < 100; i++) { if ((await gs(page)).doomed) break; await sleep(50); }
            await settleG(page); await skipG(page); await wait(page, 100); await skipG(page);
            let g1 = await gs(page);
            for (let i = 0; i < 40 && g1.overlay !== 'rescue'; i++) { await sleep(20); await wait(page, 50); await skipG(page); g1 = await gs(page); }
            const n1 = g1.presses;
            check(`⑨計算し直しの途中（thinking ${g1.guide && g1.guide.thinking}）に予備軍のカード（overlay ${g1.overlay}・doomed ${g1.doomed}）`, g1.overlay === 'rescue' && g1.doomed === true && !!g1.guide && g1.guide.thinking === true, { g1: { overlay: g1.overlay, doomed: g1.doomed, guide: g1.guide } });
            await wait(page, 450);
            const yes = await clickCmd(page, 'rewindYes');
            let g2 = await gs(page);
            for (let i = 0; i < 100; i++) { await sleep(30); await wait(page, 20); g2 = await gs(page); if (!g2.rescuing) break; }
            await settleG(page); await skipG(page); await wait(page, 100);
            const g3 = await gs(page), h3 = await hintText(page);
            const want = g3.presses < n1 && J(g3.pressList) === J(g1.pressList.slice(0, g3.presses));   // もどした局面：押した手が前の手の頭と同じ
            check(`⑨［もどす］（${yes}）で もどせる：押した数 ${n1} → ${g3.presses}・rescuing ${g3.rescuing}・doomed ${g3.doomed}・overlay ${g3.overlay}・「${h3}」・押した手が前の頭と同じ ${want}`, yes && want && g3.rescuing === false && g3.doomed === false && g3.overlay === null && h3 !== 'だいじょうぶな ところを さがしてるよ', { yes, n1, g3: { presses: g3.presses, rescuing: g3.rescuing, doomed: g3.doomed, overlay: g3.overlay }, h3, want });
            check(`⑨コンソールエラー 0（${errs.length} 件：${errs.slice(0, 2).join(' / ').slice(0, 160)}）`, errs.length === 0, errs.slice(0, 5));
          }
          await ctx.close();
        }
      }
    },
  },
  {
    id: 'AW52', tier: 'full', solo: true, cdp: 'CDP の CPU 遅くとタスクの計測', flaky: { why: 'iPhone XS 相当（CPU 4 倍遅く）で長い処理と実時間を測る', checks: /XS 相当：/ }, title: 'あまいもの ヒントの重さ（2026-12-07。計画書 amai-hint-ticket.md §6）：iPhone XS 相当（CPU 4 倍遅く・375×812・実時間）で、80 面の途中の局面から［つかう］→ 1 手目が光るまで 6 秒以下（2026-12-13 に 3 秒から。10 手・5 秒の打ち切り＋光らせる処理。計画書 amai-hint-10.md §3.3）で、その間の画面の長い処理が 100ms 以下・ちがう箱を押した計算し直しも同じ・Worker を消した予備の作り（画面の中で計算）でも長い処理 100ms 以下・6 秒以下・guide.left は HINT_STEPS・5 秒の打ち切り（Worker の終わりの答えを捨てて）5〜6 秒に 1 手以上光り 10 手より短く けんが 1 へる',
    async run({ browser, check }) {
      if (!IS_CHROMIUM) return;
      const noWorker = () => { try { delete window.Worker; } catch (e) { /* 何もしない */ } try { window.Worker = undefined; } catch (e) { /* 何もしない */ } };
      for (const [tag, opts, limit] of [['Worker', {}, 6000], ['Worker なし', { initScript: noWorker }, 6000]]) {
        const { ctx, page } = await newPage(browser, custom(375, 812, null, 'iPhone XS 375×812'), `AW52 ${tag}`, opts);
        // けんは未来の日付にして（時計に頼らず）3 枚から。今の日に直され n はそのまま
        await seed(page, { 'amai.help': '1', 'amai.best': '90', 'amai.ticket': J({ v: 1, n: 3, day: '2099-12-31' }) });
        await page.goto(AM); await sleep(400);
        if (!(await page.evaluate(() => !!window.AmaiGame))) throw new Error('window.AmaiGame が無い');
        const HS = await page.evaluate(() => window.AmaiLogic.HINT_STEPS);
        await setOldLevel(page, 80);
        await sleep(300);
        const sol = await solutionOf(page);
        for (const c of sol.slice(0, 3)) { await settleG(page); await pressCol(page, c); await skipG(page); await settleG(page); await skipG(page); }
        await sleep(500);
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const run = (wrongFirst) => page.evaluate(async (wrongFirst) => {
          const G = window.AmaiGame, L = window.AmaiLogic;
          const lit = () => [...document.querySelectorAll('.box.front[data-guide="1"]')].length;
          const lt = [];
          const ob = new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push({ d: e.duration, t: e.startTime }); });
          ob.observe({ type: 'longtask' });
          const t0 = performance.now();
          if (wrongFirst) {
            const c = [...document.querySelectorAll('.box.front[data-guide="1"]')][0]?.closest('.col')?.dataset.col;
            const st = L.validateState(G.logic());
            const wrong = [0, 1, 2, 3].find((k) => String(k) !== String(c) && L.canPress(st, k) === null);
            G.press(wrong); G.skip(); G.settle(); G.skip();
          } else { await G.hint(); }
          let t1 = null;
          while (performance.now() - t0 < 20000) { await new Promise((res) => setTimeout(res, 20)); if (lit() > 0) { t1 = performance.now(); break; } }
          await new Promise((res) => setTimeout(res, 150));
          ob.disconnect();
          const during = lt.filter((e) => e.t >= t0 - 1 && e.t < (t1 ?? performance.now()));
          return { ms: t1 === null ? null : Math.round(t1 - t0), lit: lit(), max: Math.round(during.reduce((a, e) => Math.max(a, e.d), 0)), n: during.length, left: G.getState().guide?.left ?? null, counter: G.getState().counter };
        }, wrongFirst);
        const r1 = await run(false);
        check(`XS 相当（${tag}）：80 面の途中から［つかう］→ 1 手目が光るまで ${r1.ms}ms（${limit / 1000} 秒以下）・長い処理の最大 ${r1.max}ms（100ms 以下・${r1.n} 回）`, r1.ms !== null && r1.ms <= limit && r1.max <= 100 && r1.left === HS, r1);
        const r2 = await run(true);
        check(`XS 相当（${tag}）：ちがう箱を押した計算し直しで光るまで ${r2.ms}ms（${limit / 1000} 秒以下）・長い処理の最大 ${r2.max}ms（100ms 以下・left ${r2.left}）`, r2.ms !== null && r2.ms <= limit && r2.max <= 100 && r2.left === HS - 1, r2);
        await ctx.close();
      }
      // 5 秒の打ち切り（計画書 amai-hint-10.md §3.3。変異 MA146）：CDP の CPU 遅くは Worker に効かないので、Worker の「終わりの答え」（part なしの hint）を捨てる（途中の答え part だけ届く）。
      //   5 秒で 1 手でも出来ていればそこまで案内（10 手より短い・けんは 1 へる）。0 手なら取りやめ（このテストは落ちる）
      {
        const { ctx, page } = await newPage(browser, custom(375, 812, null, 'iPhone XS 375×812'), 'AW52 打ち切り', { initScript: () => {
          const Orig = window.Worker, d = Object.getOwnPropertyDescriptor(Orig.prototype, 'onmessage') || Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage');
          window.Worker = class extends Orig {
            constructor(...a) {
              super(...a);
              Object.defineProperty(this, 'onmessage', { configurable: true, get() { return d.get.call(this); }, set(fn) { d.set.call(this, typeof fn === 'function' ? (ev) => { const m = ev && ev.data; if (m && m.t === 'hint' && !m.part) return; fn.call(this, ev); } : fn); } });
            }
          };
        } });
        await seed(page, { 'amai.help': '1', 'amai.best': '90', 'amai.ticket': J({ v: 1, n: 3, day: '2099-12-31' }) });
        await page.goto(AM); await sleep(400);
        if (!(await page.evaluate(() => !!window.AmaiGame))) throw new Error('window.AmaiGame が無い');
        const HS = await page.evaluate(() => window.AmaiLogic.HINT_STEPS);
        await setOldLevel(page, 80);
        await sleep(300);
        const sol = await solutionOf(page);
        for (const c of sol.slice(0, 3)) { await settleG(page); await pressCol(page, c); await skipG(page); await settleG(page); await skipG(page); }
        await sleep(500);
        const r = await page.evaluate(async () => {
          const G = window.AmaiGame;
          const lit = () => [...document.querySelectorAll('.box.front[data-guide="1"]')].length;
          const t0 = performance.now();
          await G.hint();
          let t1 = null;
          while (performance.now() - t0 < 15000) { await new Promise((res) => setTimeout(res, 20)); if (lit() > 0) { t1 = performance.now(); break; } }
          const st = G.getState();
          return { ms: t1 === null ? null : Math.round(t1 - t0), cols: st.guide ? st.guide.cols.length : null, left: st.guide ? st.guide.left : null, tickets: st.ticket.n };
        });
        const note = await page.evaluate(() => (document.querySelector('#hint') || {}).textContent || '');
        check(`XS 相当：5 秒の打ち切りで #hint に「ここまで ひかったよ。つづきは もうすこし まってね」が出る（${note}）`, /ここまで ひかったよ。つづきは もうすこし まってね/.test(note), note);
        check(`XS 相当：5 秒の打ち切り（Worker の終わりの答えを捨てる）：［つかう］から ${r.ms}ms で 1 手目が光る（5〜6 秒＝4.8〜6.5 秒）・案内の手は ${r.cols} 手（1 以上 ${HS} より短い）・けん 3 → ${r.tickets}（1 へる）`,
          r.ms !== null && r.ms >= 4800 && r.ms <= 6500 && r.cols >= 1 && r.cols < HS && r.tickets === 2, r);
        await ctx.close();
      }
    },
  },
  {
    id: 'AW53', tier: 'full', title: 'あまいもの ヒントけんと 古いページ（X-20。2026-12-07。計画書 amai-hint-ticket.md §5.2）：①タブ A で使ったあと、裏にいたタブ B で使うと保存の n は 2 回へる（もどらない）②開き直しを待つ間（stale）は けんを使えず amai.ticket を書かない ③ほかのゲームのキーにさわらない ④保存できない（setItem が失敗する）ときも落ちずに 1 回使える',
    async run({ browser, check }) {
      const FUT = J({ v: 1, n: 3, day: '2099-12-31' });
      // ① 2 つのタブ
      {
        const { ctx, page } = await openG(browser, 'AW53 A', { extra: { 'amai.best': '10', 'amai.ticket': FUT, 'hashi.stage': '3', 'blocks.best': '77' } });
        const other0 = await page.evaluate(() => [localStorage.getItem('hashi.stage'), localStorage.getItem('blocks.best')].join('|'));
        const pb = await ctx.newPage();
        await pb.goto(AM); await wait(pb, 300);
        const nB0 = (await gs(pb)).ticket.n;
        const rb = await pb.evaluate(() => window.AmaiGame.hint());
        const afterB = JSON.parse((await stored(pb, 'amai.ticket')) || 'null');
        // A（古い数 3 を持ったまま）で使う：保存の 2 を読み直して 1 を書く
        const rawBefore = await stored(page, 'amai.ticket');
        const ra = await page.evaluate(() => window.AmaiGame.hint());
        await wait(page, 200);
        const afterA = JSON.parse((await stored(page, 'amai.ticket')) || 'null');
        const sA = await gs(page).catch(() => null);
        check(`①タブ B で使うと 3 → ${afterB && afterB.n}（B の画面 ${nB0}）・そのあとタブ A（古い 3 を持つ）で使うと保存の n は 1（${afterA && afterA.n}。A の保存の読み直し前 ${rawBefore}）・もどらない（A の画面 ${sA && sA.ticket && sA.ticket.n}）`, nB0 === 3 && !!afterB && afterB.n === 2 && !!afterA && afterA.n === 1 && (!sA || !sA.ticket || sA.ticket.n === 1), { nB0, afterB, afterA, sA: sA && sA.ticket, rb, ra });
        const other1 = await page.evaluate(() => [localStorage.getItem('hashi.stage'), localStorage.getItem('blocks.best')].join('|'));
        check(`③ほかのゲームのキー（hashi.stage・blocks.best）は変わらない（${other0} → ${other1}）`, other0 === '3|77' && other1 === other0, { other0, other1 });
        await pb.close(); await ctx.close();
      }
      // ② stale の間は使えない
      {
        const { ctx, page } = await openG(browser, 'AW53 stale', { extra: { 'amai.best': '10', 'amai.ticket': FUT } });
        const mk = await page.evaluate(() => { const L = window.AmaiLogic; return L.makeSave(7, L.pickPicture(7, null), [], 0); });
        const before = await stored(page, 'amai.ticket');
        await setHidden(page, true); await wait(page, 50);
        const pb = await ctx.newPage();
        await pb.goto(BASE + 'manifest.webmanifest');
        await pb.evaluate(([k, raw]) => localStorage.setItem(k, raw), ['amai.save', mk]);
        await pb.close();
        await page.waitForTimeout(300);
        const used = await page.evaluate(async () => { try { return await window.AmaiGame.hint(); } catch (e) { return 'ERR ' + e.message; } });
        const after = await stored(page, 'amai.ticket'), g = await gs(page).catch(() => null);
        check(`②ほかのタブが amai.save を書いた（stale）あと、裏の A で使おうとしても けんは へらず amai.ticket を書かない（${before} → ${after}・guide ${J(g && g.guide)}・hint() の答え ${J(used)}）`, after === before && (!g || !g.guide), { before, after, g: g && g.guide, used });
        await ctx.close();
      }
      // ④ 保存できない
      {
        const { ctx, page } = await openG(browser, 'AW53 保存不可', { extra: { 'amai.best': '10', 'amai.ticket': FUT } });
        await page.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException('quota', 'QuotaExceededError'); }; });
        const r = await page.evaluate(async () => { try { await window.AmaiGame.hint(); return 'ok'; } catch (e) { return 'ERR ' + e.message; } });
        const lit = await waitLit(page);
        const HS = await page.evaluate(() => window.AmaiLogic.HINT_STEPS);
        const g = await gs(page);
        check(`④保存できなくても落ちず（${r}）、1 回使える（けん 3 → ${g.ticket.n}・光る列 ${J(lit.cols)}・left ${g.guide && g.guide.left}）`, r === 'ok' && g.ticket.n === 2 && lit.cols.length === 1 && !!g.guide && g.guide.left === HS, { r, t: g.ticket, lit, guide: g.guide });
        await ctx.close();
      }
    },
  },
  {
    id: 'AW54', tier: 'full', title: 'あまいもの 手詰まりを深く数える（2026-12-07。約束 §1.14 N15）：①300 面で [[0,2],[0,2],[2,1]] と押すと、まず「まだ わからない」（Worker の答えに more）、押さずに待つと Worker が同じ覚えで深く数えて ちょうど 0 → 予備軍のカード（doomed・「この ままだと とけないよ」）②画面のスレッドの予備の作り（Worker なし）では深く数えない（わからないのまま・カードなし）③深く数えている途中に押すと、前の局面の深い答え（0）は使わない（答えを遅らせる偽の Worker）④深く数えている間にページの時計が 8 秒より長く進んでも counter は worker のまま・深い答えで予備軍のカード ⑤深く数えている途中にヒントを頼むと、深い数えを取りやめてヒントが先に答え、そのあと数えを頼み直して深く数え、予備軍のカード',
    async run({ browser, check, root }) {
      const L = loadLogic(root);
      const MV = [[0, 2], [0, 2], [2, 1]];
      const rp = L.replay(300, L.pickPicture(300, null), MV, 2);
      const key300 = rp.ok ? L.countKey(rp.state) : null;
      // Worker に送った頼み・来た答え（beat は除く）を記録する
      const spy = () => {
        const W = window.Worker;
        if (typeof W !== 'function') return;
        window.__cw = [];
        window.Worker = function (u, o) {
          const w = new W(u, o);
          const post = w.postMessage.bind(w);
          w.postMessage = (m, tr) => { try { window.__cw.push({ d: 'out', t: m && m.t, seq: m && m.seq, deep: !!(m && m.deep === true) }); } catch (e) { /* 何もしない */ } return tr ? post(m, tr) : post(m); };
          w.addEventListener('message', (ev) => { const m = ev.data || {}; if (m.t !== 'beat') window.__cw.push({ d: 'in', t: m.t, seq: m.seq, deep: m.deep === true, more: m.more === true, result: m.result, n: m.n, why: m.why }); });
          return w;
        };
      };
      // #paths の data-state の移り変わり
      const watchPaths = (p) => p.evaluate(() => { window.__ps = []; const e = document.querySelector('#paths'); new MutationObserver(() => { const v = e.dataset.state; if (window.__ps[window.__ps.length - 1] !== v) window.__ps.push(v); }).observe(e, { attributes: true, attributeFilter: ['data-state'] }); });
      // 300 面で MV と押す（Node の replay と同じ局面か、鍵で比べる）
      const press300 = (p) => p.evaluate(() => { const G = window.AmaiGame; const a = G.press(2); const b = G.press(2); G.tick(2); const c = G.press(1); return { ks: [a, b, c], key: window.AmaiLogic.countKey(G.logic()) }; });
      // 予備軍のカードが出るまで（実時間 maxMs。ページの時計は 1 回 step ずつ進める）
      const untilCard = async (p, maxMs, step = 100) => {
        const t0 = Date.now();
        let g = await gs(p), sawDeep = false;
        while (Date.now() - t0 < maxMs) { g = await gs(p); if (g.deep) sawDeep = true; if (g.overlay === 'rescue') break; await sleep(100); await wait(p, step); }
        return { g, sawDeep, ms: Date.now() - t0 };
      };
      // ① 本物の Worker：まず わからない → 待つと深く数えて 0 → 予備軍のカード
      {
        const { ctx, page } = await openG(browser, 'AW54 ①', { v: SMOKE_V(), opts: { initScript: spy } });
        await setLevel(page, 300); await waitCount(page);
        await watchPaths(page);
        const pr = await press300(page);
        await settleG(page); await skipG(page);
        const r = await untilCard(page, 60000);
        const ps = await page.evaluate(() => window.__ps.slice());
        const log = await page.evaluate(() => window.__cw.slice());
        const outC = log.filter((x) => x.d === 'out' && x.t === 'count').pop();
        const first = outC && log.find((x) => x.d === 'in' && x.t === 'count' && x.seq === outC.seq && !x.deep);
        const deep = outC && log.find((x) => x.d === 'in' && x.t === 'count' && x.seq === outC.seq && x.deep);
        check(`①300 面の局面が Node と同じ（${J(pr.ks)}・鍵 ${pr.key === key300}）`, rp.ok && pr.ks.every((k) => k === 'press') && pr.key === key300, { pr, rp: rp.ok });
        check(`①まず「まだ わからない」（paths の移り変わり ${J(ps)}・頼み deep ${outC && outC.deep}・最初の答え ${J(first)}）`, !!outC && outC.deep && !!first && first.result === 'unknown' && first.more && ps.indexOf('unknown') >= 0 && ps.indexOf('unknown') < ps.indexOf('zero') && r.sawDeep, { ps, outC, first, sawDeep: r.sawDeep });
        check(`①押さずに待つと 深く数えて ちょうど 0（${J(deep)}）→ 予備軍のカード（overlay ${r.g.overlay}・doomed ${r.g.doomed}・${J(r.g.paths)}・${r.g.counter}・${r.ms}ms）`, !!deep && deep.result === 'exact' && deep.n === 0 && r.g.doomed === true && r.g.overlay === 'rescue' && r.g.paths.state === 'zero' && r.g.counter === 'worker' && r.g.deep === false, { deep, g: { overlay: r.g.overlay, doomed: r.g.doomed, paths: r.g.paths, counter: r.g.counter }, ms: r.ms });
        await ctx.close();
      }
      // ② Worker なし：画面のスレッドでは深く数えない
      {
        const noWorker = () => { try { delete window.Worker; } catch (e) { /* 何もしない */ } try { window.Worker = undefined; } catch (e) { /* 何もしない */ } };
        const { ctx, page } = await openG(browser, 'AW54 ②', { v: SMOKE_V(), opts: { initScript: noWorker } });
        await setLevel(page, 300); await waitCount(page);
        const pr = await press300(page);
        await settleG(page); await skipG(page);
        const g1 = await waitCount(page, 2000);
        await wait(page, 5000);
        const g = await gs(page);
        check(`②Worker なし（${g.counter}）は深く数えない：${J(g1.paths)} → ${J(g.paths)}・doomed ${g.doomed}・overlay ${g.overlay}`, pr.key === key300 && g.counter === 'main' && g1.paths.state === 'unknown' && g.paths.state === 'unknown' && g.doomed === false && g.overlay === null && g.deep === false, { g1: g1.paths, g: g.paths, doomed: g.doomed, overlay: g.overlay });
        await ctx.close();
      }
      // ③④ 答えを遅らせる偽の Worker：数えの頼みには すぐ「わからない」（deep の頼みなら more）、3 つめの頼み（開き直した面・5 面のあと、1 手目を押した局面）にだけ 2.5 秒（実時間）あとに「深く数えて 0」
      const FAKE = 'let i = 0; self.postMessage({ t: "ready" }); self.onmessage = (e) => { const m = e.data; if (!m || m.t !== "count") return; i += 1; const k = i; self.postMessage({ t: "count", seq: m.seq, result: "unknown", n: 0, size: 0, more: m.deep === true }); if (k === 3) setTimeout(() => self.postMessage({ t: "count", seq: m.seq, deep: true, result: "exact", n: 0, size: 0 }), 2500); };';
      for (const tag of ['③', '④']) {
        const { ctx, page } = await openG(browser, 'AW54 ' + tag, { v: SMOKE_V(), opts: { initScript: spy } });
        await page.route(/\/games\/amai\/count-worker\.js/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
        await page.reload(); await wait(page, 300);
        await setLevel(page, 5); await waitCount(page);
        const sol = await solutionOf(page);
        await pressCol(page, sol[0]); await wait(page, 50); await settleG(page); await skipG(page);
        const g0 = await gs(page);
        if (tag === '③') {
          await pressCol(page, sol[1]); await wait(page, 50); await settleG(page); await skipG(page);
          await sleep(3500); await wait(page, 2000);
          const g = await gs(page);
          const old = (await page.evaluate(() => window.__cw)).find((x) => x.d === 'in' && x.deep);   // 前の局面の深い答えは届いている
          check(`③深く数えている途中（${g0.deep}・${J(g0.paths)}）に押すと、前の局面の深い答え（${J(old)}）は使わない（押した数 ${g.presses}・doomed ${g.doomed}・overlay ${g.overlay}・${J(g.paths)}）`, g0.deep === true && g0.paths.state === 'unknown' && !!old && old.result === 'exact' && g.presses === 2 && g.doomed === false && g.overlay === null && g.paths.state === 'unknown', { g0: { deep: g0.deep, paths: g0.paths }, old, g: { presses: g.presses, doomed: g.doomed, overlay: g.overlay, paths: g.paths } });
        } else {
          await wait(page, 9000);
          const g1 = await gs(page);
          const r = await untilCard(page, 10000, 300);
          check(`④深く数えている間にページの時計が 9 秒進んでも Worker のまま（${g1.counter}・deep ${g1.deep}・${J(g1.paths)}）`, g0.deep === true && g1.counter === 'worker' && g1.deep === true && g1.paths.state === 'unknown' && g1.doomed === false, { g0: g0.deep, g1: { counter: g1.counter, deep: g1.deep, paths: g1.paths } });
          check(`④深い答え（0）で予備軍のカード（overlay ${r.g.overlay}・doomed ${r.g.doomed}・${J(r.g.paths)}・${r.g.counter}）`, r.g.overlay === 'rescue' && r.g.doomed === true && r.g.paths.state === 'zero' && r.g.counter === 'worker', { overlay: r.g.overlay, doomed: r.g.doomed, paths: r.g.paths, counter: r.g.counter, log: await page.evaluate(() => window.__cw) });
        }
        await ctx.close();
      }
      // ⑤ ヒントが先：深く数えている途中にヒント → ヒントの答え → 数えを頼み直して深く数える → 予備軍のカード
      {
        const FUT = J({ v: 1, n: 3, day: '2099-12-31' });
        const { ctx, page } = await openG(browser, 'AW54 ⑤', { v: SMOKE_V(), opts: { initScript: spy }, extra: { 'amai.best': '10', 'amai.ticket': FUT } });
        await setLevel(page, 300); await waitCount(page);
        const pr = await press300(page);
        await settleG(page); await skipG(page);
        let g = null;
        for (let i = 0; i < 400; i++) { g = await gs(page); if (g.deep || g.doomed) break; await sleep(10); await wait(page, 10); }
        const before = g.deep;
        await page.evaluate(() => document.querySelector('#ticketBtn').click());
        await wait(page, 500);
        const yes = await clickCmd(page, 'ticketYes');
        const r = await untilCard(page, 60000);
        const log = await page.evaluate(() => window.__cw.slice());
        const iH = log.findIndex((x) => x.d === 'out' && x.t === 'hint');
        const hOut = log[iH];
        const cA = log.slice(0, iH).filter((x) => x.d === 'out' && x.t === 'count').pop();
        const iHin = hOut ? log.findIndex((x) => x.d === 'in' && x.t === 'hint' && x.seq === hOut.seq) : -1;
        const deepA = cA ? log.findIndex((x) => x.d === 'in' && x.deep && x.seq === cA.seq) : -1;
        const cC = iHin >= 0 ? log.slice(iHin).find((x) => x.d === 'out' && x.t === 'count') : null;
        const deepC = cC ? log.find((x) => x.d === 'in' && x.deep && x.seq === cC.seq) : null;
        check(`⑤深く数えている途中（${before}・鍵 ${pr.key === key300}）にヒント（${yes}）：ヒントの答え（${hOut && J(log[iHin])}）が先・前の深い数えは取りやめ（答え ${deepA}）`, pr.key === key300 && before === true && yes && !!cA && cA.deep && iH >= 0 && iHin > iH && deepA === -1, { before, yes, iH, iHin, deepA, cA, log: log.slice(-12) });
        check(`⑤ヒントのあと 数えを頼み直して深く数え（${J(cC)} → ${J(deepC)}）、予備軍のカード（overlay ${r.g.overlay}・doomed ${r.g.doomed}・けん ${r.g.ticket && r.g.ticket.n}）`, !!cC && cC.deep && !!deepC && deepC.result === 'exact' && deepC.n === 0 && r.g.overlay === 'rescue' && r.g.doomed === true && r.g.counter === 'worker', { cC, deepC, overlay: r.g.overlay, doomed: r.g.doomed, log: log.slice(-12) });
        await ctx.close();
      }
    },
  },
];
