/* SnowInput（入力）。約束：docs/snowglobe-contract.md §4.5（第 2 版）
   attach({canvas, shakeBtn}, {onTap(clientX, clientY), onShake, onHelp, onNext}) → detach
   - canvas のタップ：1 本の指で、動き TAP_SLOP 未満・時間 TAP_MS 未満。2 本目が来たら取り消し。ドラッグは何もしない。
   - #shakeBtn：ゆらす（SHAKE_LOCK の間は効かない）。
   - キーボード：X＝ゆらす・？＝あそびかた・Enter＝つぎの ばしょへ。矢印・WASD・スペースは何もしない。 */
(function (global) {
  "use strict";

  var TAP_SLOP = 12;        // これ未満(px)の動きならタップ
  var TAP_MS = 600;         // これ未満(ms)ならタップ
  var SHAKE_LOCK = 1.0;     // ゆらす が効かない時間(秒)

  function now() { return (global.performance && performance.now ? performance.now() : Date.now()) / 1000; }

  var current = null;

  function attach(els, cb) {
    els = els || {};
    cb = cb || {};
    var canvas = els.canvas || document.getElementById("dome");
    var shakeBtn = els.shakeBtn || document.getElementById("shakeBtn");
    var undo = [];
    function on(t, type, fn, opt) { if (!t) return; t.addEventListener(type, fn, opt); undo.push(function () { t.removeEventListener(type, fn, opt); }); }

    var tapId = null, tapX = 0, tapY = 0, tapAt = 0, tapDead = false;   // いま見ているタップ
    var touching = {};                                                  // 触れている指（pointerId → true）
    var nTouch = 0;
    var taps = 0, lastTap = { x: 0, y: 0 };
    var shakePid = null, shakeUntil = 0;
    var raf = 0, alive = true;

    // ---- 見た目と当たり（touch-action など。ほかのゲームと同じ形）
    [canvas, shakeBtn].forEach(function (e) {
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
    if (shakeBtn) {
      var r = shakeBtn.getBoundingClientRect();
      if (!(r.width >= 44 && r.height >= 44)) { shakeBtn.style.minWidth = "44px"; shakeBtn.style.minHeight = "44px"; }
    }
    on(document, "gesturestart", function (ev) { ev.preventDefault(); }, { passive: false });
    on(document, "gesturechange", function (ev) { ev.preventDefault(); }, { passive: false });

    // ---- canvas のタップ
    function addTouch(id) { if (!touching[id]) { touching[id] = true; nTouch++; } }
    function delTouch(id) { if (touching[id]) { delete touching[id]; nTouch--; } }
    function cancelTap() { tapId = null; tapDead = false; }
    function outside(ev) {
      return ev.clientX < 0 || ev.clientY < 0 || ev.clientX > global.innerWidth || ev.clientY > global.innerHeight;
    }
    on(canvas, "pointerdown", function (ev) {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      addTouch(ev.pointerId);
      if (nTouch > 1) { tapDead = true; return; }          // 2 本目：取り消し（指が全部はなれるまで無効）
      tapId = ev.pointerId; tapX = ev.clientX; tapY = ev.clientY; tapAt = now(); tapDead = false;
    });
    on(canvas, "pointermove", function (ev) {
      if (ev.pointerId !== tapId || tapDead) return;
      var dx = ev.clientX - tapX, dy = ev.clientY - tapY;
      if (dx * dx + dy * dy >= TAP_SLOP * TAP_SLOP || outside(ev)) tapDead = true;   // ドラッグ
    });
    on(canvas, "pointerup", function (ev) {
      var was = ev.pointerId === tapId;
      delTouch(ev.pointerId);
      if (!was) { if (nTouch === 0) cancelTap(); return; }
      var ok = !tapDead && nTouch === 0 && !outside(ev) && (now() - tapAt) * 1000 < TAP_MS;
      var dx = ev.clientX - tapX, dy = ev.clientY - tapY;
      if (dx * dx + dy * dy >= TAP_SLOP * TAP_SLOP) ok = false;
      tapId = null; tapDead = false;
      if (ok) {
        taps++; lastTap = { x: ev.clientX, y: ev.clientY };
        if (cb.onTap) cb.onTap(ev.clientX, ev.clientY);
      }
    });
    on(canvas, "pointercancel", function (ev) { delTouch(ev.pointerId); cancelTap(); });
    on(canvas, "lostpointercapture", function (ev) { delTouch(ev.pointerId); if (ev.pointerId === tapId) cancelTap(); });

    // ---- ゆらす ボタン
    function setPressed(b, v) { if (b) b.classList.toggle("pressed", !!v); }
    function doShake() {
      var t = now();
      if (t < shakeUntil) return;
      // 止まっている間（あそびかた中など）は onShake が false を返す：待ちにも灰色にもしない
      if (cb.onShake && cb.onShake() === false) return;
      shakeUntil = t + SHAKE_LOCK;
      if (shakeBtn) { shakeBtn.classList.add("cooling"); shakeBtn.setAttribute("aria-disabled", "true"); }
    }
    function shakeRelease() {
      if (shakePid === null) return;
      var pid = shakePid; shakePid = null;
      try { if (shakeBtn.hasPointerCapture && shakeBtn.hasPointerCapture(pid)) shakeBtn.releasePointerCapture(pid); } catch (e) {}
      setPressed(shakeBtn, false);
    }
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
    on(shakeBtn, "click", function (ev) { if (ev.detail === 0) doShake(); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (t) {
      on(shakeBtn, t, function (ev) { if (ev.pointerId === shakePid) shakeRelease(); });
    });

    // ---- キーボード
    function isTyping(ev) {
      var t = ev.target, n = t && t.tagName;
      return n === "INPUT" || n === "TEXTAREA" || n === "SELECT" || (t && t.isContentEditable);
    }
    function onButtonOrLink(ev) {
      var t = ev.target, n = t && t.tagName;
      return n === "BUTTON" || n === "A";
    }
    function keyName(ev) {
      var c = ev.code, k = ev.key;
      if (c === "KeyX" || k === "x" || k === "X") return "shake";
      if (k === "?" || k === "？") return "help";
      if (c === "Enter" || c === "NumpadEnter" || k === "Enter") return "next";
      return null;
    }
    on(document, "keydown", function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || isTyping(ev)) return;
      var n = keyName(ev);
      if (!n) return;
      if (n === "shake") { ev.preventDefault(); if (!ev.repeat) doShake(); }
      else if (n === "help") { if (!ev.repeat && cb.onHelp) cb.onHelp(); }
      else if (n === "next") {
        if (onButtonOrLink(ev)) return;                    // ボタン・リンクの Enter は そのもののもの
        ev.preventDefault();
        if (!ev.repeat && cb.onNext) cb.onNext();
      }
    });

    // ---- 全部はなす（画面が隠れた・窓が外れた）
    function releaseAll() {
      shakeRelease();
      touching = {}; nTouch = 0; cancelTap();
    }
    on(document, "visibilitychange", function () { if (document.hidden) releaseAll(); });
    on(global, "blur", releaseAll);
    on(global, "pagehide", releaseAll);

    // ---- ゆらす の待ちの見た目を戻す
    function tick() {
      if (!alive) return;
      raf = global.requestAnimationFrame(tick);
      if (shakeBtn && shakeBtn.classList.contains("cooling") && now() >= shakeUntil) {
        shakeBtn.classList.remove("cooling"); shakeBtn.removeAttribute("aria-disabled");
      }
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
        return { taps: taps, pointers: nTouch + (shakePid !== null ? 1 : 0), lastTap: { x: lastTap.x, y: lastTap.y } };
      }
    };
    current = api;
    return detach;
  }

  global.SnowInput = {
    attach: attach,
    state: function () { return current ? current.state() : { taps: 0, pointers: 0, lastTap: { x: 0, y: 0 } }; }
  };
})(typeof window !== "undefined" ? window : this);
