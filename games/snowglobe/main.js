/* ペンギンの スノードーム：つなぎ（main.js）
 * 約束：docs/snowglobe-contract.md 第 3 版（§4.5〜§4.7・§6.2・§6.3）
 * 使う部品：SnowLogic（中身・logic.js）・SnowRender（3D の絵・render.js〔module〕。`snowrender` の知らせで使えるようになる）・SnowInput（指・input.js）・YubiSfx（音）・YubiDebug（?debug=1）。
 * - 保存は snowglobe.help（"1" だけ有効）の 1 つだけ。壊れていても・書けなくても落ちない。ゲームの中身は保存しない。
 * - 物理は logic が固定刻み（1/120 秒）で回す。ここは dt（0.1 秒まで）を渡すだけ。隠れたら rAF を止め、戻ったら dt を 0 から。
 * - あそびかた・WebGL の案内を開いている間は物理を止める（絵だけ描く）。
 * - WebGL が使えない（webgl2 が作れない・render.js が 8 秒来ない・create が例外・コンテキストが 5 秒戻らない）ときは #noGlCard を出す。
 * - 毎コマ new しない：入力の物・空の events は作り置き。 */
(function () {
  "use strict";

  const KEY_HELP = "snowglobe.help";
  const RENDER_WAIT_MS = 8000;      // render.js がこの時間 `snowrender` を知らせなければ案内を出す
  const CTX_WAIT_MS = 5000;         // コンテキストを失ってから、戻るのを待つ時間
  const DT_MAX = 0.1;
  const EMPTY = [];

  const $ = (id) => document.getElementById(id);
  const safe = (fn, fallback) => { try { return fn(); } catch (e) { return fallback; } };
  const L = window.SnowLogic;
  const calm = !!safe(() => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches, false);

  const el = {
    canvas: $("dome"), stage: $("stage"), shakeBtn: $("shakeBtn"), soundBtn: $("soundBtn"),
    help: $("helpOverlay"), noGl: $("noGlCard")
  };

  // ===== 保存（snowglobe.help だけ） =====
  function readHelpSeen() {
    const raw = safe(() => localStorage.getItem(KEY_HELP), null);
    return safe(() => (L && typeof L.loadHelp === "function") ? !!L.loadHelp(raw) : raw === "1", false);
  }
  function writeHelpSeen() { safe(() => localStorage.setItem(KEY_HELP, "1"), null); }

  // ===== 効果音 =====
  const sfx = window.YubiSfx ? window.YubiSfx.create("snowglobe") : { on: false, unlock() {}, toggle() { return false; }, play() {} };
  function renderSoundBtn() {
    if (!el.soundBtn) return;
    el.soundBtn.setAttribute("aria-pressed", String(!!sfx.on));
    el.soundBtn.setAttribute("aria-label", "こうかおん");   // オン・オフは aria-pressed だけで伝える（X-25）
  }
  function toggleSound() { sfx.unlock(); sfx.toggle(); renderSoundBtn(); }
  renderSoundBtn();
  if (el.soundBtn) el.soundBtn.addEventListener("click", toggleSound);
  document.addEventListener("pointerdown", () => sfx.unlock(), { passive: true });
  document.addEventListener("keydown", () => sfx.unlock());

  // ===== 状態 =====
  let seed = 20261225;
  let state = null;
  let renderer = null;
  let glOk = false;
  let noGlShown = false;
  let helpOpen = false;
  let sleeping = false;
  let rafId = 0;
  let lastTs = 0;
  let frames = 0;
  let lastEvents = EMPTY;
  const inp = { tap: false, tx: 0, ty: 0, tz: 0, shake: false, next: false };   // 作り置き。tap・shake・next は 1 コマだけ true
  const tapPt = { x: 0, y: 0, z: 0 };                          // 受け付けたタップの点（logic の座標）
  let tapPending = false, shakePending = false, nextPending = false;
  let detachInput = null;
  const fpsLog = [];                                           // 1 秒ごとの fps（デバッグ表示用。最大 60 件）
  let fpsCount = 0, fpsSince = 0;
  let bench = null;

  function newState() { const s = L.create(seed, { calm }); s.watching = watching; return s; }

  // ===== ずっと眺めるモード（決定 #94）：表示を消す・Wake Lock・描くのを半分・もどすタップは行き先に使わない =====
  let wakeSeq = 0, accDt = 0, dprSaved = false, hintTimer = 0;
  const accEv = [];                                              // 描くのを飛ばしたコマの出来事（作り置き）
  let watching = false, watchSkips = 0, watchSkipFlag = false, watchGuardUntil = 0, wakeLock = null, noteTimer = 0, noteShown = false;
  const nowMs = () => (window.performance && performance.now) ? performance.now() : Date.now();
  const guarded = () => watching || nowMs() < watchGuardUntil;     // モード中と、入った・出た 0.3 秒は、行き先・ゆらす・つぎへに使わない
  function showWatchNote() {
    const n = $("watchNote");
    if (!n || noteShown) return;
    noteShown = true; n.hidden = false;
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { n.hidden = true; }, 5000);
  }
  function releaseWake() {
    wakeSeq++;
    const w = wakeLock; wakeLock = null;
    if (w) safe(() => { const r = w.release(); if (r && r.catch) r.catch(() => {}); }, null);
  }
  function requestWake() {
    if (!watching || wakeLock) return;
    try {
      if (!navigator.wakeLock || typeof navigator.wakeLock.request !== "function") { showWatchNote(); return; }
      const my = ++wakeSeq;
      const pr = navigator.wakeLock.request("screen");
      if (!pr || typeof pr.then !== "function") { showWatchNote(); return; }
      pr.then((w) => {
        if (my !== wakeSeq || !watching) { safe(() => { const r = w.release(); if (r && r.catch) r.catch(() => {}); }, null); return; }
        wakeLock = w;
        safe(() => w.addEventListener("release", () => { if (wakeLock === w) wakeLock = null; }), null);
      }, () => { if (my === wakeSeq && watching) showWatchNote(); });
    } catch (e) { showWatchNote(); }
  }
  function setWatching(on) {
    on = !!on;
    if (on === watching) return watching;
    watching = on;
    watchGuardUntil = nowMs() + 300;
    tapPending = false; shakePending = false; nextPending = false;
    if (state) state.watching = on;
    document.body.classList.toggle("watching", on);
    ["topBar", "shakeBtn", "watchBtn"].forEach((id) => { const e = $(id); if (!e) return; e.inert = on; if (on) e.setAttribute("aria-hidden", "true"); else e.removeAttribute("aria-hidden"); });
    // 熱を下げるため、モード中だけピクセル比を 2 にする（端末が 2 以下なら何もしない。出るときは端末のままへ戻す）
    if (renderer && typeof renderer.setDpr === "function") {
      if (on && (window.devicePixelRatio || 1) > 2) { safe(() => renderer.setDpr(2), null); dprSaved = true; }
      else if (!on && dprSaved) { safe(() => renderer.setDpr(), null); dprSaved = false; }
    }
    const hint = $("watchHint");
    clearTimeout(hintTimer);
    if (hint) { hint.hidden = !on; if (on) hintTimer = setTimeout(() => { hint.hidden = true; }, 3000); }
    watchSkipFlag = false;
    if (on) requestWake(); else releaseWake();
    return watching;
  }
  document.addEventListener("pointerdown", (e) => {
    if (!watching || e.isTrusted === false) return;
    setWatching(false);
    // その指を離した時刻から 0.3 秒も、行き先に使わない（長く押し続けたタップが行き先になるのを防ぐ）
    const done = () => { watchGuardUntil = nowMs() + 300; document.removeEventListener("pointerup", done, true); document.removeEventListener("pointercancel", done, true); };
    document.addEventListener("pointerup", done, true); document.addEventListener("pointercancel", done, true);
  }, true);
  document.addEventListener("keydown", (e) => { if (watching && e.key === "Escape") setWatching(false); });
  document.addEventListener("click", (e) => { const b = e.target && e.target.closest ? e.target.closest("#watchBtn") : null; if (b && !watching && !paused()) setWatching(true); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) releaseWake(); else if (watching) requestWake(); });

  // ===== 音：logic が返す知らせに合わせて鳴らす（間引きは sfx 側の GAP_SNOW） =====
  function evName(e) {
    if (typeof e === "string") return e;
    if (e && typeof e === "object") return e.type || e.name || e.ev || e.event || "";
    return "";
  }
  function handleEvents(list) {
    for (let i = 0; i < list.length; i++) {
      const e = list[i], n = evName(e);
      switch (n) {
        case "go": sfx.play("swim"); break;
        case "light": sfx.play("light", e.k | 0); break;
        case "kane": sfx.play("kane"); break;
        case "suzu": sfx.play("suzu"); break;
        case "snowman": sfx.play("snowman"); break;
        case "shake": sfx.play("shake"); break;
        default: break;
      }
    }
  }

  // ===== WebGL が使えないとき =====
  let noGlReason = "";               // 案内を出した理由："nogl"（使えない）・"timeout"（render.js が遅い）・"ctx"（コンテキストを失った）
  function showNoGl(reason) {
    if (noGlShown) return;
    noGlShown = true;
    noGlReason = typeof reason === "string" ? reason : "nogl";
    stopLoop();
    if (el.help) el.help.hidden = true;
    helpOpen = false;
    if (el.noGl) el.noGl.hidden = false;
    safe(() => { const b = $("noGlBack"); if (b) b.focus(); }, null);
  }
  function tryGl() {
    return safe(() => {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2");
      if (!gl) return false;
      const lose = gl.getExtension && gl.getExtension("WEBGL_lose_context");
      if (lose && lose.loseContext) lose.loseContext();          // 試しに作った分はすぐ手放す（本番の canvas とは別）
      return true;
    }, false);
  }

  // ===== ループ =====
  let helpDrawn = false;           // 前のコマが あそびかた中で、もう 1 回描いたか
  function size() {
    const w = el.stage.clientWidth || window.innerWidth, h = el.stage.clientHeight || window.innerHeight;
    helpDrawn = false;               // あそびかた中に画面を回したら、もう 1 回描き直す
    if (renderer && w > 0 && h > 0) safe(() => renderer.resize(w, h), null);
  }
  function hideNoGl() {            // 理由が「あとで直るもの」（timeout・ctx）の案内だけ閉じる
    noGlShown = false; noGlReason = "";
    if (el.noGl) el.noGl.hidden = true;
  }
  function paused() { return helpOpen || noGlShown; }

  function consumeInput() {
    inp.tap = tapPending; inp.tx = tapPt.x; inp.ty = tapPt.y; inp.tz = tapPt.z;
    inp.shake = shakePending; inp.next = nextPending;
    tapPending = false; shakePending = false; nextPending = false;
    if (watching) { inp.tap = false; inp.shake = false; inp.next = false; }   // 眺めるモード中は行き先・ゆらす・つぎへを使わない
  }
  function stepOnce(dt) {
    const ev = L.step(state, inp, dt);
    lastEvents = ev || EMPTY;
    handleEvents(lastEvents);
  }
  function tick(ts) {
    rafId = 0;
    if (sleeping || !renderer || noGlShown) return;
    rafId = requestAnimationFrame(tick);
    let dt = lastTs ? (ts - lastTs) / 1000 : 0;
    lastTs = ts;
    if (!(dt > 0)) dt = 0; else if (dt > DT_MAX) dt = DT_MAX;
    if (bench) benchInput(ts);
    else consumeInput();
    const wasHelp = paused();
    if (wasHelp) { inp.tap = false; inp.shake = false; inp.next = false; dt = 0; lastEvents = EMPTY; }
    else stepOnce(dt);
    // あそびかたを開いている間は、最初の 1 回だけ描く（画面は動かないので、あとは描かない）
    watchSkipFlag = watching ? !watchSkipFlag : false;
    const accum = watching || accDt > 0;                        // 飛ばしたコマの出来事と dt をためて、次に描くコマへまとめて渡す
    if (accum) { for (let i = 0; i < lastEvents.length; i++) accEv.push(lastEvents[i]); accDt += dt; }
    if (watchSkipFlag) watchSkips++;                           // 眺めるモードは 1 回おきに描く（step は毎フレーム）
    else if (!(wasHelp && helpDrawn)) {
      if (accum) { const d = Math.min(DT_MAX, accDt); safe(() => renderer.frame(state, accEv, d), null); }
      else safe(() => renderer.frame(state, lastEvents, dt), null);
    }
    if (!watchSkipFlag && accum) { accEv.length = 0; accDt = 0; }
    helpDrawn = wasHelp;
    frames++;
    fpsCount++;
    if (!fpsSince) fpsSince = ts;
    if (ts - fpsSince >= 1000) {
      fpsLog.push(Math.round(fpsCount * 1000 / (ts - fpsSince) * 10) / 10);
      if (fpsLog.length > 60) fpsLog.shift();
      fpsCount = 0; fpsSince = ts;
      if (bench) benchSecond();
    }
  }
  function startLoop() {
    if (rafId || sleeping || !renderer || noGlShown) return;
    helpDrawn = false;
    lastTs = 0; fpsSince = 0; fpsCount = 0;                      // 戻ったら dt を 0 から
    rafId = requestAnimationFrame(tick);
  }
  function stopLoop() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } lastTs = 0; }
  function sleep() { sleeping = true; stopLoop(); }
  function wake() { if (!sleeping) return; sleeping = false; startLoop(); }
  document.addEventListener("visibilitychange", () => { if (document.hidden) sleep(); else wake(); });
  window.addEventListener("pagehide", sleep);
  window.addEventListener("pageshow", () => { if (!document.hidden) wake(); });

  // ===== あそびかた =====
  function openHelp() {
    if (noGlShown || !el.help) return;
    helpOpen = true; el.help.hidden = false;
    safe(() => {
      // はじめるボタンへ合わせるとき、カードの中を下までスクロールしない（見出し「あそびかた」から読めるように）
      const b = el.help.querySelector('[data-cmd="help-ok"]'); if (b) b.focus({ preventScroll: true });
      const card = el.help.querySelector(".card"); if (card) card.scrollTop = 0;
    }, null);
  }
  function closeHelp() {
    if (!el.help) return;
    helpOpen = false; el.help.hidden = true;
    writeHelpSeen();
    sfx.unlock(); sfx.play("start");
  }
  function toggleHelp() { if (helpOpen) closeHelp(); else openHelp(); }
  document.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target.closest("[data-cmd]") : null;
    if (!t) return;
    const c = t.getAttribute("data-cmd");
    if (c === "help") toggleHelp();
    else if (c === "help-ok") closeHelp();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && helpOpen) closeHelp(); });

  // ===== 入力（SnowInput） =====
  function setTap(x, y, z) { tapPt.x = x; tapPt.y = y; tapPt.z = z; tapPending = true; }
  function attachInput() {
    if (!window.SnowInput || typeof window.SnowInput.attach !== "function") return;
    detachInput = safe(() => window.SnowInput.attach(
      { canvas: el.canvas, shakeBtn: el.shakeBtn },
      {
        onTap(cx, cy) {
          if (paused() || guarded() || !renderer || typeof renderer.pick !== "function") return;
          const p = safe(() => renderer.pick(cx, cy), null);
          if (!p || !isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)) return;   // 空・ガラスは何もしない
          setTap(p.x, p.y, p.z);
        },
        onShake() { if (paused() || guarded()) return false; shakePending = true; return true; },
        onNext() { if (!paused() && !guarded()) nextPending = true; },
        onHelp() { if (watching) return; toggleHelp(); }
      }), null);
  }

  // ===== 画面の止め設定（ダブルタップ拡大・長押し・ピンチ） =====
  ["gesturestart", "gesturechange", "gestureend", "dblclick", "contextmenu"].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));

  // ===== デバッグ（?debug=1）・けいそく =====
  function pct(a, q) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; }
  function statsAll() {
    const rs = renderer ? safe(() => renderer.stats(), null) : null;
    const avg = fpsLog.length ? fpsLog.reduce((a, b) => a + b, 0) / fpsLog.length : 0;
    return {
      glOk, noGl: noGlShown, watching, watchSkips, t: state ? state.t : 0, frames, helpOpen, sleeping, calm, render: rs,
      fps: { last: fpsLog.length ? fpsLog[fpsLog.length - 1] : 0, avg: Math.round(avg * 10) / 10, min: fpsLog.length ? Math.min.apply(null, fpsLog) : 0, p5: pct(fpsLog, 0.05) },
      snow: state && state.snow ? state.snow.n : 0
    };
  }
  // けいそく：60 秒。自動の飛び方のまま・5 秒ごとに ゆらす・6 秒ごとに次の 10 点へ順にタップ（pick を通さず logic の座標を直接）
  const BENCH_TAPS = [[1, 1, 0], [-1, 1, 0], [0, 1, 1], [0, 1, -1], [1, 0, 1], [-1, 0, -1], [1, -1, 0], [0, -1, 1], [-1, 0, 1], [1, 0, -1]];
  function benchStart() {
    seed = 1; state = newState(); fpsLog.length = 0;
    bench = { t0: 0, lastShake: -1, lastTap: -1, secs: [], calls: 0, tris: 0 };
    return { started: true, note: "60 秒あと、結果を ログと __snow.benchResult に出します" };
  }
  function benchInput(ts) {
    if (!bench.t0) bench.t0 = ts;
    const sec = (ts - bench.t0) / 1000;
    const k = Math.floor(sec / 5);
    shakePending = k >= 1 && k !== bench.lastShake;
    if (shakePending) bench.lastShake = k;
    const m = Math.floor(sec / 6);
    if (sec >= 6 && m !== bench.lastTap) {
      bench.lastTap = m;
      const q = BENCH_TAPS[(m - 1) % BENCH_TAPS.length], R = (L.CONST && L.CONST.R_P) || 2;
      const len = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) || 1;
      setTap(R * q[0] / len, R * q[1] / len, R * q[2] / len);
    }
    consumeInput();
    if (sec >= 60) benchEnd();
  }
  function benchSecond() {
    const rs = renderer ? safe(() => renderer.stats(), null) : null;
    if (rs) { bench.calls = rs.calls; bench.tris = rs.triangles; }
  }
  function benchEnd() {
    const secs = fpsLog.slice(-60);
    const avg = secs.length ? secs.reduce((a, b) => a + b, 0) / secs.length : 0;
    const low = secs.filter((v) => v < 45).length;
    const rs = renderer ? safe(() => renderer.stats(), null) : null;
    const line = "平均 " + (Math.round(avg * 10) / 10) + "fps・最低 " + Math.round(secs.length ? Math.min.apply(null, secs) : 0) + "・45未満 " + low + "秒・描く " + (rs ? rs.calls : bench.calls) + "回・三角 " + (rs ? rs.triangles : bench.tris) + "・dpr " + (rs ? rs.dpr : "?");
    bench = null; tapPending = false; shakePending = false; nextPending = false;
    window.__snow.benchResult = line;
    safe(() => window.YubiDebug && window.YubiDebug.log && window.YubiDebug.log("info", "けいそく：" + line), null);
  }
  // 物理を進めて 1 回描く（ループを待たない。テスト用）。iPad などの大きい dt も 0.1 秒に切って分けて進める
  function advance(sec) {
    sec = Math.max(0, Math.min(600, Number(sec) || 0));
    consumeInput();
    let left = sec, evs = EMPTY;
    while (left > 1e-9) {
      const d = Math.min(DT_MAX, left);
      stepOnce(d); left -= d;
      if (lastEvents.length) evs = lastEvents;
      inp.tap = false; inp.shake = false; inp.next = false;
    }
    if (renderer) safe(() => renderer.frame(state, evs, 0), null);
    return { t: state.t };
  }
  function registerDebug() {
    const D = window.YubiDebug;
    if (!D || typeof D.command !== "function") return;
    safe(() => {
      D.command("stats", () => statsAll(), { desc: "fps・描く回数・三角形・ピクセル比・雪の数", args: "なし" });
      D.command("bench", () => benchStart(), { desc: "けいそく（60 秒の決まった飛び方）", args: "なし" });
      D.command("dpr", (a) => { if (!renderer || typeof renderer.setDpr !== "function") throw new Error("setDpr が render にない"); renderer.setDpr(Number(a && a.n)); size(); return renderer.stats(); }, { desc: "ピクセル比（測るためだけ）", args: "{ n }" });
      D.command("snow", (a) => { if (typeof L.setSnowCount !== "function") throw new Error("setSnowCount が logic にない"); L.setSnowCount(state, Math.min(3000, Math.max(0, Number(a && a.n) | 0))); return { n: state.snow.n }; }, { desc: "雪の数（測るためだけ。上限 3000）", args: "{ n }" });
      D.command("goto", (a) => {
        if (typeof L.placeChick !== "function") throw new Error("placeChick が logic にない");
        let x = Number(a && a.x), y = Number(a && a.y), z = Number(a && a.z);
        if (a && (a.peak !== undefined || a.hut !== undefined)) {
          // 第 4 版：peak 0〜11（WORLD.peaks[p].n）・hut 0〜9（SCENE の id "hut<i>" の n）。範囲の外・数でないは何もせず false
          let n = null;
          if (a.peak !== undefined) {
            const p = Number(a.peak), pk = L.WORLD && L.WORLD.peaks;
            if (Number.isInteger(p) && pk && p >= 0 && p < pk.length) n = pk[p].n;
          } else {
            const h = Number(a.hut), it = Number.isInteger(h) && h >= 0 && h <= 9 && L.SCENE ? L.SCENE.find((o) => o && o.id === "hut" + h) : null;
            if (it) n = it.n || (it.nx !== undefined ? { x: it.nx, y: it.ny, z: it.nz } : null);   // SCENE の項目は nx,ny,nz
          }
          if (!n) { const c0 = state.chick; return { ok: false, x: c0.x, y: c0.y, z: c0.z }; }
          x = n.x !== undefined ? n.x : n[0]; y = n.y !== undefined ? n.y : n[1]; z = n.z !== undefined ? n.z : n[2];
        }
        const ok = L.placeChick(state, x, y, z);
        const c = state.chick;
        return { ok: !!ok, x: c.x, y: c.y, z: c.z };
      }, { desc: "ペンギンを その向きの上空へ置く", args: "{ x, y, z } か { peak: 0〜11 } か { hut: 0〜9 }" });
      D.command("tour", () => {
        const t = state.tour;
        if (!t) throw new Error("tour が state にない（logic が第 4 版でない）");
        return { lap: t.lap, i: t.i, n: t.n, way: Array.prototype.slice.call(t.way || [], 0, t.n) };
      }, { desc: "今の旅（lap・i・n・way）", args: "なし" });
      D.command("santa", () => {
        if (typeof L.santa !== "function") throw new Error("santa が logic にない");
        const r = L.santa(state), o = {};
        Object.keys(r).forEach((k) => { o[k] = r[k]; });
        o.gifts = state.santa ? state.santa.gifts : 0;
        return o;
      }, { desc: "サンタの今（on・st・位置…）と gifts", args: "なし" });
      D.command("tap", (a) => { setTap(Number(a && a.x) || 0, Number(a && a.y) || 0, Number(a && a.z) || 0); return { ok: true }; }, { desc: "星の その向きの点をタップしたことにする（次のコマで行く）", args: "{ x, y, z }" });
      D.command("cam", (a) => {
        const bk = Number(a && a.back), up = Number(a && a.up), pt = Number(a && a.pitch), cm = state.cam;
        if (isFinite(bk)) cm.back = Math.min(5, Math.max(1.2, bk));
        if (isFinite(up)) cm.up = Math.min(3, Math.max(0.5, up));
        if (isFinite(pt)) cm.pitch = Math.min(70, Math.max(10, pt)) * Math.PI / 180;
        return { back: cm.back, up: cm.up, pitch: Math.round(cm.pitch * 180 / Math.PI * 100) / 100 };
      }, { desc: "カメラの後ろ・上・見下ろす角（度）を変える（測るためだけ）", args: "{ back, up, pitch }" });
      D.command("scale", (a) => {
        if (!renderer || typeof renderer.setScale !== "function") throw new Error("setScale が render にない");
        const k = Math.min(2, Math.max(0.8, Number(a && a.k) || 1));
        renderer.setScale(k); return { k };
      }, { desc: "ペンギンの見た目の倍率（測るためだけ。0.8〜2.0）", args: "{ k }" });
      D.command("watch", (a) => { setWatching(!!(a && a.on)); return { watching, watchSkips }; }, { desc: "ずっと眺めるモードに入る・出る", args: "{ on: true/false }" });
      D.command("lightall", () => { const h = (L.CONST && L.CONST.LIGHT_HOLD) || 30; state.lights.forEach((l) => { l.t = h; }); return { n: state.lights.length }; }, { desc: "灯りを全部つける", args: "なし" });
      D.command("shake", () => { shakePending = true; return { ok: true }; }, { desc: "ゆらす", args: "なし" });
      D.command("seed", (a) => { seed = (Number(a && a.n) | 0) || 1; state = newState(); return { seed }; }, { desc: "種を変えて最初から", args: "{ n }" });
      D.command("advance", (a) => advance(a && a.sec), { desc: "物理を進めて 1 回描く", args: "{ sec }" });
    }, null);
  }

  // 構図の確かめ用：ペンギン（体の真ん中）と、カメラの真正面の地平線の点の画面の位置（NDC）。render.project がまだ無ければ null
  function projectAll() {
    if (!state || !renderer || typeof renderer.project !== "function" || typeof L.camera !== "function") return null;
    const cam = L.camera(state), C = L.CONST || {}, R = C.R_P || 6;
    const c = state.chick, h = 0.5 * (C.CHICK_H || 0.22) * (C.CHICK_SCALE || 1.3);
    const pl = Math.sqrt(cam.x * cam.x + cam.y * cam.y + cam.z * cam.z) || 1;
    const ux = cam.x / pl, uy = cam.y / pl, uz = cam.z / pl;
    let dx = cam.tx - cam.x, dy = cam.ty - cam.y, dz = cam.tz - cam.z;
    const dd = dx * ux + dy * uy + dz * uz;
    dx -= dd * ux; dy -= dd * uy; dz -= dd * uz;
    const fl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= fl; dy /= fl; dz /= fl;
    const th = Math.acos(Math.min(1, R / pl)), ct = Math.cos(th), st = Math.sin(th);
    const P = (x, y, z) => { const q = renderer.project(x, y, z); return { x: q.x, y: q.y }; };
    const pt = (fn) => {
      if (typeof L[fn] !== "function") return null;
      const w = L[fn](state), q = renderer.project(w.x, w.y, w.z), on = isFinite(q.x) && isFinite(q.y) && Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && (q.front === undefined || !!q.front);
      return { x: q.x, y: q.y, on: on, w: w };
    };
    const mo = pt("moon"), sa = pt("santa");
    return {
      chick: P(c.x + c.ux * h, c.y + c.uy * h, c.z + c.uz * h),
      horizon: P(R * (ct * ux + st * dx), R * (ct * uy + st * dy), R * (ct * uz + st * dz)),
      moon: mo ? { x: mo.x, y: mo.y, on: mo.on } : { x: 0, y: 0, on: false },
      santa: sa ? { x: sa.x, y: sa.y, on: sa.on && !!(sa.w && sa.w.on) } : { x: 0, y: 0, on: false }
    };
  }

  // ===== テスト用の窓口（読むだけ。advance は決定的に確かめるためのもの） =====
  window.__snow = {
    state() { return state; },
    input() { return window.SnowInput && window.SnowInput.state ? safe(() => window.SnowInput.state(), null) : null; },
    stats() { const r = renderer ? safe(() => renderer.stats(), null) : null; if (r && typeof r === "object") r.watchSkips = watchSkips; return r; },
    logic: L,
    get glOk() { return glOk; },
    get noGl() { return noGlShown; },
    advance,
    pick(cx, cy) { return renderer && typeof renderer.pick === "function" ? safe(() => renderer.pick(cx, cy), null) : null; },
    project() { return projectAll(); },
    tap(x, y, z) { setTap(Number(x) || 0, Number(y) || 0, Number(z) || 0); return { ok: true }; },
    benchResult: null
  };
  window.SnowTest = window.__snow;

  // ===== 起動 =====
  function boot(r) {
    renderer = r;
    state = newState();
    attachInput();
    size();
    registerDebug();
    if (!readHelpSeen()) openHelp();
    startLoop();
  }
  function onRenderReady() {
    if (renderer) return;
    if (noGlShown && noGlReason !== "timeout") return;
    clearTimeout(waitTimer);
    if (noGlShown) hideNoGl();      // 「時間切れ」で出した案内は、あとで来たら閉じて始める
    let r = null;
    try { r = window.SnowRender.create(el.canvas, { calm }); } catch (e) { r = null; }
    if (!r) { showNoGl(); return; }
    boot(r);
  }
  let waitTimer = 0;
  window.addEventListener("resize", size);
  window.addEventListener("orientationchange", size);
  if (window.ResizeObserver) safe(() => new ResizeObserver(size).observe(el.stage), null);

  // コンテキストを失ったら 1 回だけ戻るのを待つ（戻ったら描き直しは render が受け持つ。ここは案内の出し分け）
  // 待つのは見えているときだけ（隠れている間に失っても案内は出さない。戻ったとき始める）
  let ctxTimer = 0, ctxLost = false;
  function startCtxTimer() {
    clearTimeout(ctxTimer);
    ctxTimer = setTimeout(() => { ctxTimer = 0; showNoGl("ctx"); }, CTX_WAIT_MS);
  }
  el.canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ctxLost = true;
    clearTimeout(ctxTimer); ctxTimer = 0;
    if (!document.hidden) startCtxTimer();
  });
  el.canvas.addEventListener("webglcontextrestored", () => {
    ctxLost = false;
    clearTimeout(ctxTimer); ctxTimer = 0;
    size();
    helpDrawn = false;
    if (noGlShown && noGlReason === "ctx") { hideNoGl(); startLoop(); }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearTimeout(ctxTimer); ctxTimer = 0; }
    else if (ctxLost && !noGlShown) startCtxTimer();
  });

  glOk = L ? tryGl() : false;
  if (!glOk) {
    showNoGl();
    registerDebug();
  } else if (window.SnowRender) {
    onRenderReady();
  } else {
    document.addEventListener("snowrender", onRenderReady, { once: true });
    waitTimer = setTimeout(() => { if (!renderer) showNoGl("timeout"); }, RENDER_WAIT_MS);
  }
})();
