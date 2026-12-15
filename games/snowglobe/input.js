/* SnowInput（I 入力）。約束：docs/plans/snowglobe.md §4.4
   attach({zone,base,knob,flapBtn,shakeBtn}, {onStick(sx,sy),onFlap,onShake,onHelp}) → detach
   sx：右が +1 / 左が -1（方向転換）。sy：前進が +1 / 後退が -1。値は SnowLogic.curve で曲げたあと。 */
(function (global) {
  "use strict";

  var KNOB_MAX = 44;        // つまみの最大の動き(px)
  var RETURN_SEC = 0.12;    // 離したあとつまみが中心へ戻る時間
  var KEY_RAMP = 0.15;      // キーボードで 0→1 になる時間
  var FLAP_REPEAT = 0.35;   // ふわっ の押しっぱなしのくり返し
  var SHAKE_LOCK = 1.0;     // ゆらす が効かない時間

  function curve(dx, dy) {
    var L = global.SnowLogic;
    if (L && typeof L.curve === "function") {
      var r = L.curve(dx, dy);
      if (r && isFinite(r.sx) && isFinite(r.sy)) return r;
    }
    return { sx: dx, sy: dy };
  }
  function clamp1(v) { return v > 1 ? 1 : v < -1 ? -1 : v; }
  function now() { return (global.performance && performance.now ? performance.now() : Date.now()) / 1000; }

  var current = null;

  function attach(els, cb) {
    els = els || {};
    cb = cb || {};
    var zone = els.zone || document.getElementById("stickZone");
    var base = els.base || document.getElementById("stickBase");
    var knob = els.knob || document.getElementById("stickKnob");
    var flapBtn = els.flapBtn || document.getElementById("flapBtn");
    var shakeBtn = els.shakeBtn || document.getElementById("shakeBtn");
    var undo = [];
    function on(t, type, fn, opt) { if (!t) return; t.addEventListener(type, fn, opt); undo.push(function () { t.removeEventListener(type, fn, opt); }); }

    var stickPid = null, flapPid = null, shakePid = null;
    var stickDx = 0, stickDy = 0;         // つまみの位置(-1..1。画面の上が +)
    var knobX = 0, knobY = 0;             // 表示するつまみの位置(px)
    var returning = false, returnT = 0, returnFromX = 0, returnFromY = 0;
    var keys = { up: 0, down: 0, left: 0, right: 0 };   // 押している(0/1)
    var kv = { fwd: 0, turn: 0 };                       // なめらかにした値
    var keySpace = false;
    var flapKeyAt = 0, flapPtrAt = 0;
    var shakeUntil = 0;
    var out = { sx: 0, sy: 0 }, sent = { sx: 0, sy: 0 };
    var raf = 0, last = now();
    var alive = true;

    // ---- 見た目と当たり（touch-action など。ほかのゲームと同じ形）
    [zone, base, knob, flapBtn, shakeBtn].forEach(function (e) {
      if (!e) return;
      e.style.touchAction = "none";
      e.style.userSelect = "none";
      e.style.webkitUserSelect = "none";
      e.style.webkitTouchCallout = "none";
      e.style.webkitTapHighlightColor = "transparent";
      on(e, "contextmenu", function (ev) { ev.preventDefault(); });
      on(e, "dblclick", function (ev) { ev.preventDefault(); });
      on(e, "dragstart", function (ev) { ev.preventDefault(); });
    });
    [flapBtn, shakeBtn].forEach(function (b) {
      if (!b) return;
      var r = b.getBoundingClientRect();
      if (!(r.width >= 44 && r.height >= 44)) { b.style.minWidth = "44px"; b.style.minHeight = "44px"; }
    });
    on(document, "gesturestart", function (ev) { ev.preventDefault(); }, { passive: false });
    on(document, "gesturechange", function (ev) { ev.preventDefault(); }, { passive: false });

    function setKnob(x, y) {
      knobX = x; knobY = y;
      if (knob) knob.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
    }

    // ---- スティック
    function stickMove(ev) {
      var r = base.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var x = ev.clientX - cx, y = ev.clientY - cy;
      var len = Math.sqrt(x * x + y * y);
      if (len > KNOB_MAX) { x = x * KNOB_MAX / len; y = y * KNOB_MAX / len; }
      stickDx = x / KNOB_MAX;
      stickDy = y === 0 ? 0 : -y / KNOB_MAX;
      returning = false;
      setKnob(x, y);
    }
    function stickRelease() {
      if (stickPid === null) return;
      var pid = stickPid;
      stickPid = null;
      stickDx = 0; stickDy = 0;
      try { if (zone.hasPointerCapture && zone.hasPointerCapture(pid)) zone.releasePointerCapture(pid); } catch (e) {}
      returning = true; returnT = 0; returnFromX = knobX; returnFromY = knobY;
    }
    function outside(ev) {
      return ev.clientX < 0 || ev.clientY < 0 || ev.clientX > global.innerWidth || ev.clientY > global.innerHeight;
    }
    on(zone, "pointerdown", function (ev) {
      if (stickPid !== null) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault();
      stickPid = ev.pointerId;
      try { zone.setPointerCapture(ev.pointerId); } catch (e) {}
      stickMove(ev);
    });
    on(zone, "pointermove", function (ev) {
      if (ev.pointerId !== stickPid) return;
      if (outside(ev)) { stickRelease(); return; }
      stickMove(ev);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (t) {
      on(zone, t, function (ev) { if (ev.pointerId === stickPid) stickRelease(); });
    });

    // ---- ボタン
    function setPressed(b, v) { if (b) b.classList.toggle("pressed", !!v); }
    function doFlap() { if (cb.onFlap) cb.onFlap(); }
    function doShake() {
      var t = now();
      if (t < shakeUntil) return;
      shakeUntil = t + SHAKE_LOCK;
      if (shakeBtn) { shakeBtn.classList.add("cooling"); shakeBtn.setAttribute("aria-disabled", "true"); }
      if (cb.onShake) cb.onShake();
    }
    function flapRelease() {
      if (flapPid === null) return;
      var pid = flapPid; flapPid = null;
      try { if (flapBtn.hasPointerCapture && flapBtn.hasPointerCapture(pid)) flapBtn.releasePointerCapture(pid); } catch (e) {}
      setPressed(flapBtn, keySpace);
    }
    function shakeRelease() {
      if (shakePid === null) return;
      var pid = shakePid; shakePid = null;
      try { if (shakeBtn.hasPointerCapture && shakeBtn.hasPointerCapture(pid)) shakeBtn.releasePointerCapture(pid); } catch (e) {}
      setPressed(shakeBtn, false);
    }
    on(flapBtn, "pointerdown", function (ev) {
      if (flapPid !== null) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault();
      flapPid = ev.pointerId;
      try { flapBtn.setPointerCapture(ev.pointerId); } catch (e) {}
      setPressed(flapBtn, true);
      flapPtrAt = now();
      doFlap();
    });
    on(shakeBtn, "pointerdown", function (ev) {
      if (shakePid !== null) return;
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      ev.preventDefault();
      shakePid = ev.pointerId;
      try { shakeBtn.setPointerCapture(ev.pointerId); } catch (e) {}
      setPressed(shakeBtn, true);
      doShake();
    });
    // キーボード（Enter）・読み上げの「ダブルタップ」は click だけが来る（detail が 0）。指やマウスは pointerdown で動かし済みなので二重にしない
    on(flapBtn, "click", function (ev) { if (ev.detail === 0) doFlap(); });
    on(shakeBtn, "click", function (ev) { if (ev.detail === 0) doShake(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (t) {
      on(flapBtn, t, function (ev) { if (ev.pointerId === flapPid) flapRelease(); });
      on(shakeBtn, t, function (ev) { if (ev.pointerId === shakePid) shakeRelease(); });
    });

    // ---- キーボード
    function isTyping(ev) {
      var t = ev.target, n = t && t.tagName;
      return n === "INPUT" || n === "TEXTAREA" || n === "SELECT" || (t && t.isContentEditable);
    }
    function keyName(ev) {
      var c = ev.code, k = ev.key;
      if (c === "ArrowUp" || c === "KeyW" || k === "ArrowUp") return "up";
      if (c === "ArrowDown" || c === "KeyS" || k === "ArrowDown") return "down";
      if (c === "ArrowLeft" || c === "KeyA" || k === "ArrowLeft") return "left";
      if (c === "ArrowRight" || c === "KeyD" || k === "ArrowRight") return "right";
      if (c === "Space" || k === " ") return "space";
      if (c === "KeyX" || k === "x" || k === "X") return "shake";
      if (k === "?" || k === "？") return "help";
      return null;
    }
    on(document, "keydown", function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || isTyping(ev)) return;
      var n = keyName(ev);
      if (!n) return;
      if (n === "up" || n === "down" || n === "left" || n === "right") { keys[n] = 1; ev.preventDefault(); }
      else if (n === "space") {
        ev.preventDefault();
        if (!ev.repeat && !keySpace) { keySpace = true; flapKeyAt = now(); setPressed(flapBtn, true); doFlap(); }
      } else if (n === "shake") { ev.preventDefault(); if (!ev.repeat) doShake(); }
      else if (n === "help") { if (!ev.repeat && cb.onHelp) cb.onHelp(); }
    });
    on(document, "keyup", function (ev) {
      var n = keyName(ev);
      if (n === "up" || n === "down" || n === "left" || n === "right") keys[n] = 0;
      else if (n === "space") { keySpace = false; setPressed(flapBtn, flapPid !== null); }
    });

    // ---- 全部はなす（画面が隠れた・窓が外れた）
    function releaseAll() {
      stickRelease(); flapRelease(); shakeRelease();
      keys.up = keys.down = keys.left = keys.right = 0;
      kv.fwd = 0; kv.turn = 0;
      keySpace = false; setPressed(flapBtn, false);
      emit(true);
    }
    on(document, "visibilitychange", function () { if (document.hidden) releaseAll(); });
    on(global, "blur", releaseAll);
    on(global, "pagehide", releaseAll);

    // ---- 出力
    function emit(force) {
      var sx, sy;
      if (stickPid !== null && (stickDx !== 0 || stickDy !== 0)) {
        var c = curve(stickDx, stickDy);
        sx = clamp1(c.sx); sy = clamp1(c.sy);
      } else { sx = 0; sy = 0; }
      // キーボード（なめらか）。スティックと同時なら大きい方
      if (Math.abs(kv.turn) > Math.abs(sx)) sx = kv.turn;
      if (Math.abs(kv.fwd) > Math.abs(sy)) sy = kv.fwd;
      out.sx = sx; out.sy = sy;
      if (force || sx !== sent.sx || sy !== sent.sy) {
        sent.sx = sx; sent.sy = sy;
        if (cb.onStick) cb.onStick(sx, sy);
      }
    }
    function approach(v, target, dt) {
      var d = dt / KEY_RAMP;
      return v < target ? Math.min(target, v + d) : Math.max(target, v - d);
    }
    function tick() {
      if (!alive) return;
      raf = global.requestAnimationFrame(tick);
      var t = now();
      var dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      kv.fwd = approach(kv.fwd, keys.up - keys.down, dt);
      kv.turn = approach(kv.turn, keys.right - keys.left, dt);
      if (returning) {
        returnT += dt;
        var k = Math.min(1, returnT / RETURN_SEC);
        setKnob(returnFromX * (1 - k), returnFromY * (1 - k));
        if (k >= 1) returning = false;
      }
      if (flapPid !== null && t - flapPtrAt >= FLAP_REPEAT) { flapPtrAt += FLAP_REPEAT; doFlap(); }
      if (keySpace && flapPid === null && t - flapKeyAt >= FLAP_REPEAT) { flapKeyAt += FLAP_REPEAT; doFlap(); }
      if (shakeBtn && shakeBtn.classList.contains("cooling") && t >= shakeUntil) {
        shakeBtn.classList.remove("cooling"); shakeBtn.removeAttribute("aria-disabled");
      }
      emit(false);
    }
    raf = global.requestAnimationFrame(tick);

    function detach() {
      if (!alive) return;
      releaseAll();
      alive = false;
      if (raf) global.cancelAnimationFrame(raf);
      undo.forEach(function (f) { f(); });
      undo = [];
      if (current === api) current = null;
    }
    var api = {
      detach: detach,
      state: function () {
        return {
          sx: out.sx, sy: out.sy,
          holding: flapPid !== null || keySpace,
          pointers: (stickPid !== null ? 1 : 0) + (flapPid !== null ? 1 : 0) + (shakePid !== null ? 1 : 0)
        };
      }
    };
    current = api;
    return detach;
  }

  global.SnowInput = {
    attach: attach,
    state: function () { return current ? current.state() : { sx: 0, sy: 0, holding: false, pointers: 0 }; }
  };
})(typeof window !== "undefined" ? window : this);
