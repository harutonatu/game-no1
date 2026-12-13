/*
 * あまいものあつめ — とける みち を数える Web Worker（2026-11-26。計画書 docs/plans/amai-worker.md・約束 §1.14 N11）
 * 数える計算（logic の makeCount）と覚え（makeCountMemo）、戻し先の調べ（makeRewind）を画面のスレッドの外で回す。
 * 数え方の中身は logic.js のまま（同じ関数を importScripts で読む）。ここでは細かく区切らず続けて回し、
 * 新しい頼み（局面が変わった）が来たら前の調べを取りやめるため、約 30ms ごとに 1 回だけ休む（届いた頼みを受け取る）。
 *
 * 頼み（画面 → ここ）：
 *   { t: "count", seq, mk, state, path, deep }    … state から数える。mk＝覚えの印（面・絵・ちょうせん・テストの局面。変わったら覚えを作り直す）
 *                                                   deep：true なら、COUNT_LIMIT で「わからない」のとき、その答えを送ってから同じ覚えで
 *                                                   COUNT_DEEP_LIMIT 局面まで数え続ける（2026-12-07。約束 §1.14 N15。新しい頼み・stop で取りやめ）
 *   { t: "rewind", seq, mk, states, base0Sure }   … 戻し先を探す（覚えを使う）
 *   { t: "hint", seq, mk, state, steps }          … ヒントの手を決める（logic の makeHintPlan。覚えを使う。2026-12-07・計画書 amai-hint-ticket.md §1.6）
 *                                                   part：true なら、手が 1 つ増えるたびに途中の答え（part: true）も送る（2026-12-13。計画書 amai-hint-10.md §3.3）
 *   { t: "stop" }                                 … 今の調べをやめる
 *   （state・states の cells は Int8Array で来る。写さずに渡すため。ここで普通の配列に戻してから validateState に通す）
 * 答え（ここ → 画面）：
 *   { t: "ready" }                                … 読み込めた
 *   { t: "beat", seq }                            … 調べている（約 0.25 秒ごと。答えが来ないときの見張り用）
 *   { t: "count", seq, result, n, size, more }    … 数え終えた（size＝覚えの件数。テスト用。more＝true なら続けて深く数える）
 *   { t: "count", seq, deep: true, result, n, size } … 深く数え終えた（seq は もとの頼みと同じ）
 *   { t: "rewind", seq, k, sure } / { t: "rewind", seq, bad: true }   … 戻し先（bad＝局面が壊れていた：画面のスレッドで探し直す）
 *   { t: "hint", seq, why, plan, key0 }           … ヒントの手（why＝ok・zero・unknown・bad。plan＝[{ c, key, v, x, d, look }]。key0＝計算を始めた局面の鍵）
 *   { t: "hint", seq, part: true, plan, key0 }    … 途中の答え（頼みに part: true のときだけ。plan＝出来た手まで。前に送った手は変わらず、後ろに足されるだけ。終わりの答えは上の形で part なし）
 *   { t: "fail", why }                            … logic.js が読めない・落ちた（画面は今までの区切って回す作りに戻る）
 */
"use strict";
(function () {
  let L = null;
  try {
    importScripts("logic.js");
    L = self.AmaiLogic;
  } catch (e) { L = null; }
  if (!L || typeof L.makeCount !== "function" || typeof L.makeRewind !== "function" || typeof L.makeHintPlan !== "function") {
    try { self.postMessage({ t: "fail", why: "logic" }); } catch (e) { /* 何もしない */ }
    return;
  }
  const SLICE_MS = 30;     // 続けて回す時間（新しい頼みを受け取るため、これごとに 1 回休む）
  const SLICE_STEPS = 64;  // run(n) 1 回の歩数（時計を見る回数を減らす）
  const BEAT_MS = 250;
  const now = () => (self.performance && typeof self.performance.now === "function" ? self.performance.now() : Date.now());
  let memo = null, memoKey = null;
  let job = null;          // { t, seq, r, states }
  let looping = false, lastBeat = 0;
  function memoFor(mk) {
    const k = typeof mk === "string" ? mk : "";
    if (!memo || memoKey !== k) { memo = L.makeCountMemo(); memoKey = k; }
    return memo;
  }
  // 画面は cells を Int8Array で送る（写さずに渡すため）。普通の配列に戻してから validateState に通す（中身・確かめ方は今までと同じ）
  function unpack(st) {
    if (st && typeof st === "object" && ArrayBuffer.isView(st.cells)) return Object.assign({}, st, { cells: Array.from(st.cells) });
    return st;
  }
  function post(m) { try { self.postMessage(m); } catch (e) { /* 何もしない */ } }
  function start(m) {
    const seq = m.seq;
    if (m.t === "count") {
      const st = L.validateState(unpack(m.state));
      if (!st) { job = null; post({ t: "count", seq, result: "unknown", n: 0 }); return; }
      const path = Array.isArray(m.path) ? m.path : null;
      const deep = m.deep === true && Number.isSafeInteger(L.COUNT_DEEP_LIMIT) ? { st, path } : null;   // 深く数える（わからないときだけ続ける）
      job = { t: "count", seq, r: L.makeCount(st, { memo: memoFor(m.mk), path }), deep };
    } else if (m.t === "rewind") {
      const raw = Array.isArray(m.states) ? m.states : [];
      const list = raw.map((s) => L.validateState(unpack(s)));
      if (!list.length || list.some((s) => !s)) { job = null; post({ t: "rewind", seq, bad: true }); return; }
      job = { t: "rewind", seq, r: L.makeRewind(list, { base0Sure: m.base0Sure === true, memo: memoFor(m.mk) }) };
    } else if (m.t === "hint") {
      const st = L.validateState(unpack(m.state));
      if (!st) { job = null; post({ t: "hint", seq, why: "bad", plan: [], key0: null }); return; }
      const steps = Number.isSafeInteger(m.steps) ? m.steps : undefined;   // 無ければ HINT_STEPS（10）
      job = { t: "hint", seq, r: L.makeHintPlan(st, { steps, memo: memoFor(m.mk) }), part: m.part === true, sent: 0 };
    }
    lastBeat = now();
    if (!looping) { looping = true; setTimeout(loop, 0); }
  }
  function loop() {
    const j = job;
    if (!j) { looping = false; return; }
    const t0 = now();
    let r = null;
    try {
      do {
        r = j.r.run(SLICE_STEPS);
        // 途中の答え（hint の part）：手が増えたら送る（終わったときは下の終わりの答えだけ）
        if (j.part && !r.done && Array.isArray(r.plan) && r.plan.length > j.sent) {
          j.sent = r.plan.length;
          post({ t: "hint", seq: j.seq, part: true, plan: r.plan, key0: r.key0 });
        }
      } while (!r.done && now() - t0 < SLICE_MS);
    } catch (e) { job = null; looping = false; post({ t: "fail", why: "run" }); return; }
    if (job !== j) { setTimeout(loop, 0); return; }
    if (r.done) {
      job = null; looping = false;
      if (j.t === "count") {
        const n = Number.isSafeInteger(r.n) ? r.n : 0, size = memo ? memo.size : 0;   // size：覚えの件数（テスト用）
        if (j.deepRun) { post({ t: "count", seq: j.seq, deep: true, result: r.result, n, size }); return; }
        const more = !!j.deep && r.result === "unknown";
        post({ t: "count", seq: j.seq, result: r.result, n, size, more });
        if (more) {
          // わからない：同じ覚えで COUNT_DEEP_LIMIT 局面まで数え続ける（beat は続く。新しい頼み・stop が来たら取りやめ）
          job = { t: "count", seq: j.seq, deepRun: true, r: L.makeCount(j.deep.st, { memo, path: j.deep.path, limit: L.COUNT_DEEP_LIMIT }) };
          lastBeat = now();
          looping = true;
          setTimeout(loop, 0);
        }
      }
      else if (j.t === "hint") post({ t: "hint", seq: j.seq, why: r.why, plan: r.plan, key0: r.key0 });
      else post({ t: "rewind", seq: j.seq, k: r.k, sure: r.sure === true });
      return;
    }
    if (now() - lastBeat >= BEAT_MS) { lastBeat = now(); post({ t: "beat", seq: j.seq }); }
    setTimeout(loop, 0);   // 休む：この間に届いた頼み（新しい局面・やめる）を受け取る
  }
  self.onmessage = (ev) => {
    const m = ev && ev.data;
    if (!m || typeof m !== "object") return;
    try {
      if (m.t === "stop") { job = null; return; }
      if (m.t === "count" || m.t === "rewind" || m.t === "hint") start(m);
    } catch (e) { job = null; post({ t: "fail", why: "start" }); }
  };
  post({ t: "ready" });
})();
