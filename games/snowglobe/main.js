/* ひよこの スノードーム：つなぎ（main.js）
 * 約束：docs/snowglobe-contract.md（§4.5・§4.6・§6.2・§6.3）／計画書 docs/plans/snowglobe.md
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
    canvas: $("dome"), stage: $("stage"), zone: $("stickZone"), base: $("stickBase"), knob: $("stickKnob"),
    flapBtn: $("flapBtn"), shakeBtn: $("shakeBtn"), soundBtn: $("soundBtn"),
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
  const inp = { sx: 0, sy: 0, flap: false, shake: false };   // 作り置き。flap・shake は 1 コマだけ true
  let flapPending = false, shakePending = false;
  let stickX = 0, stickY = 0;
  let detachInput = null;
  const fpsLog = [];                                           // 1 秒ごとの fps（デバッグ表示用。最大 60 件）
  let fpsCount = 0, fpsSince = 0;
  let bench = null;

  function newState() { return L.create(seed, { calm }); }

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
        case "flap": sfx.play("flap"); break;
        case "light": sfx.play("light", e.k | 0); break;
        case "suzu": sfx.play("suzu"); break;
        case "snowman": sfx.play("snowman"); break;
        case "bump": sfx.play("bump"); break;
        case "land": sfx.play("land"); break;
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
    if (renderer && w > 0 && h > 0) safe(() => renderer.resize(w, h), null);
  }
  function hideNoGl() {            // 理由が「あとで直るもの」（timeout・ctx）の案内だけ閉じる
    noGlShown = false; noGlReason = "";
    if (el.noGl) el.noGl.hidden = true;
  }
  function paused() { return helpOpen || noGlShown; }

  function consumeInput() {
    inp.sx = stickX; inp.sy = stickY;
    inp.flap = flapPending; inp.shake = shakePending;
    flapPending = false; shakePending = false;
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
    if (wasHelp) { inp.flap = false; inp.shake = false; dt = 0; lastEvents = EMPTY; }
    else stepOnce(dt);
    // あそびかたを開いている間は、最初の 1 回だけ描く（画面は動かないので、あとは描かない）
    if (!(wasHelp && helpDrawn)) safe(() => renderer.frame(state, lastEvents, dt), null);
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
  function attachInput() {
    if (!window.SnowInput || typeof window.SnowInput.attach !== "function") return;
    detachInput = safe(() => window.SnowInput.attach(
      { zone: el.zone, base: el.base, knob: el.knob, flapBtn: el.flapBtn, shakeBtn: el.shakeBtn },
      {
        onStick(sx, sy) { stickX = Number(sx) || 0; stickY = Number(sy) || 0; },
        onFlap() { if (!paused()) flapPending = true; },
        onShake() { if (!paused()) shakePending = true; },
        onHelp() { toggleHelp(); }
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
      glOk, noGl: noGlShown, t: state ? state.t : 0, frames, helpOpen, sleeping, calm, render: rs,
      fps: { last: fpsLog.length ? fpsLog[fpsLog.length - 1] : 0, avg: Math.round(avg * 10) / 10, min: fpsLog.length ? Math.min.apply(null, fpsLog) : 0, p5: pct(fpsLog, 0.05) },
      snow: state && state.snow ? state.snow.n : 0
    };
  }
  // けいそく：60 秒の決まった飛び方（ぐるっと 2 周＝1 周 30 秒・5 秒ごとに ゆらす）を、画面のコマで自動で流す
  function benchStart() {
    seed = 1; state = newState(); fpsLog.length = 0;
    bench = { t0: 0, lastShake: -1, secs: [], calls: 0, tris: 0 };
    return { started: true, note: "60 秒あと、結果を ログと __snow.benchResult に出します" };
  }
  function benchInput(ts) {
    if (!bench.t0) bench.t0 = ts;
    const sec = (ts - bench.t0) / 1000;
    stickX = 0.35; stickY = 0.9;                                  // 前へ進みながら ゆっくり右へ曲がる
    flapPending = (Math.floor(sec * 2) % 3 === 0) && Math.floor(sec * 2) !== bench.lastFlap;
    if (flapPending) bench.lastFlap = Math.floor(sec * 2);
    const k = Math.floor(sec / 5);
    shakePending = k >= 1 && k !== bench.lastShake;
    if (shakePending) bench.lastShake = k;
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
    bench = null; stickX = 0; stickY = 0; flapPending = false; shakePending = false;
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
      inp.flap = false; inp.shake = false;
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
        const c = state.chick;
        c.x = Number(a && a.x) || 0; c.y = Number(a && a.y) || 0; c.z = Number(a && a.z) || 0; c.vx = 0; c.vy = 0; c.vz = 0;
        return { x: c.x, y: c.y, z: c.z };
      }, { desc: "ひよこを置く", args: "{ x, y, z }" });
      D.command("lightall", () => { const h = (L.CONST && L.CONST.LIGHT_HOLD) || 10; state.lights.forEach((l) => { l.t = h; }); return { n: state.lights.length }; }, { desc: "灯りを全部つける", args: "なし" });
      D.command("shake", () => { shakePending = true; return { ok: true }; }, { desc: "ゆらす", args: "なし" });
      D.command("seed", (a) => { seed = (Number(a && a.n) | 0) || 1; state = newState(); return { seed }; }, { desc: "種を変えて最初から", args: "{ n }" });
      D.command("advance", (a) => advance(a && a.sec), { desc: "物理を進めて 1 回描く", args: "{ sec }" });
    }, null);
  }

  // ===== テスト用の窓口（読むだけ。advance は決定的に確かめるためのもの） =====
  window.__snow = {
    state() { return state; },
    input() { return window.SnowInput && window.SnowInput.state ? safe(() => window.SnowInput.state(), null) : null; },
    stats() { return renderer ? safe(() => renderer.stats(), null) : null; },
    logic: L,
    get glOk() { return glOk; },
    get noGl() { return noGlShown; },
    advance,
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
