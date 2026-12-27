/*
 * あまいものあつめ — つなぎ込み・1 はこびの回し方・保存・画面遷移・テスト用 API
 * 契約：docs/ari-contract.md §3.5（カード）・§3.6（進行）・§4（保存・X-20）
 * 担当 D（画面と進行）だけが編集する。
 *
 * 読み込み順：../../common/notice.js → ../../common/sfx.js → pictures-a.js → pictures-b.js → logic.js → render.js → input.js → main.js
 * - ルールは logic.js（AmaiLogic）だけが知っている。ここは手を当てて、結果を render に渡すだけ
 * - 画面の数は hud() の値をそのまま出す（UI で ±1 しない）
 * - 1 はこびは rAF で回す。1 フレームに最大 1 回、あまりは捨てる（止まっていた間を早送りしない）
 * - タイマーは later() だけで作る。clearLater() で片付ける。runId が違う回の続きは動かない
 */
(() => {
  "use strict";

  const L = window.AmaiLogic;
  const R = window.AmaiRender;
  const I = window.AmaiInput;
  if (!L || typeof L.createLevel !== "function") throw new Error("あまいものあつめ: AmaiLogic が読み込まれていません（logic.js）");
  if (!R || typeof R.create !== "function") throw new Error("あまいものあつめ: AmaiRender が読み込まれていません（render.js）");

  const NAME = typeof L.NAME === "string" && L.NAME ? L.NAME : "あまいものあつめ";
  const KEY_SAVE = L.SAVE_KEY_SAVE || "amai.save";
  const KEY_BEST = L.SAVE_KEY_BEST || "amai.best";
  const KEY_BOOK = L.SAVE_KEY_BOOK || "amai.book";
  const KEY_HELP = L.SAVE_KEY_HELP || "amai.help";
  const KEY_FAST = L.SAVE_KEY_FAST || "amai.fast";
  const KEY_CLEAN = L.SAVE_KEY_CLEAN || "amai.clean";   // 1手もどし なしで クリアした絵（logic.js の validateClean・addClean・hasClean）
  const KEY_GOLD = L.SAVE_KEY_GOLD || "amai.gold";      // ちょうせんで クリアした絵（金の花輪。logic.js の validateGold・addGold・hasGold）
  const KEY_CHAL = L.SAVE_KEY_CHAL || "amai.chal";      // ちょうせんの途中（2026-11-22。logic.js の validateChal・makeChal。約束 §4.2）
  const KEY_TICKET = L.SAVE_KEY_TICKET || "amai.ticket";   // ヒントけん（2026-12-07。計画書 docs/plans/amai-hint-ticket.md §2・§5。約束 §1.15）
  // 「今遊んでいる人」（けんを 1 枚から）：amai.ticket は無いが、このどれかがある人（計画書 §9 の 3）
  const PLAYED_KEYS = [KEY_BEST, KEY_BOOK, KEY_SAVE, KEY_CHAL, KEY_CLEAN, KEY_GOLD, KEY_HELP];
  const TICK_MS = Number(L.TICK_MS) > 0 ? Number(L.TICK_MS) : 500;
  const FAST_MS = Number(L.FAST_MS) > 0 ? Number(L.FAST_MS) : 250;
  const CARD_LOCK_MS = 400;     // クリア・うごかせないのカードを出してから押せない時間
  const BOARD_BLOCK_MS = 300;   // カードを閉じた直後、箱の押下を受けない時間
  const SAVE_EVERY = 10;        // 動いている間は 10 はこびごとに保存
  const SETTLE_MAX = 2000;      // settle() で進める上限
  const HINT_FADE_MS = 3500;    // 案内は少したったら薄くする（文字は残す）
  const POLL_MS = 100;          // ありんこが全部巣に入るのを待つ間の見回り
  // だいじょうぶな ところまで もどす（計画書 docs/plans/amai-rescue.md・約束 §1.13）
  // 予備軍は「とける みち」が ちょうど 0 と言い切れたとき（2026-11-26。前は makeRescue の上限 150 で dead のとき）
  const SLICE_MS = 8;           // 調べる処理を 1 回に進める時間の目安（画面を止めない。1 回の長い処理 50ms 以内。2026-11-26 に 12 から）
  const SLICE_NODES = 40;       // 1 回に開く局面の上限（時計を止めたテストの画面でも進むように、数でも区切る）
  // とける みち の数（2026-11-26。計画書 docs/plans/amai-count.md・約束 §0.13・§1.14）
  const COUNT_SHOW_MS = 250;    // 数え始めて これより長くかかったら「かぞえてるよ…」を出す（すぐ出る数のたびに ちらつかせない）
  // 数える・戻し先の調べは Web Worker（count-worker.js）で回す（2026-11-26。計画書 docs/plans/amai-worker.md・約束 §1.14 N11）。
  // Worker が使えない・作れない・落ちた・答えが来ないときは、今までの「画面のスレッドで区切って回す」作りに戻る
  const CW_URL = "count-worker.js";
  const CW_SILENT_MS = 8000;    // 調べている間に Worker から これより長く何も来なければ、落ちたとみなす（Worker は約 0.25 秒ごとに知らせる）
  const CW_WATCH_MS = 1000;     // 見張りの間隔
  // ヒントけん（計画書 §1）：1 枚で HINT_STEPS（10）手先まで案内。5 秒で打ち切り、出来た手まで案内（1 手も出来ていなければ取りやめ。けんは へらさない。計画書 amai-hint-10.md §3.3）
  const TICKET_CAP = Number.isInteger(L.TICKET_CAP) && L.TICKET_CAP > 0 ? L.TICKET_CAP : 3;
  const HINT_STEPS = Number.isInteger(L.HINT_STEPS) && L.HINT_STEPS > 0 ? L.HINT_STEPS : 10;
  const HINT_GIVEUP_MS = 5000;

  // 案内は絵と わくの間に 1 行で出す（SE 縦の幅 288px に 12px で入る長さ。入らなければ 11px に縮める）
  const HINT_FIRST = "はこを おすと、ありんこが はこぶよ";
  const HINT_IDLE = "てまえの はこを おしてね";
  const HINT_STUCK = "うごかせないよ。したの ボタンを えらんでね";
  // ちょうせんの 1手もどすは 2026-11-10 から何回でも（約束 §0.11。前は 3 回まで）。もどすと金の花輪が付かないことを はじめに知らせる
  const hintChal = () => "ちょうせん！ わくは 2つ・もどすと きんの わは つかないよ";
  const HINT_CALM = "「うごきを へらす」せってい なので、ありんこは でないよ。でも ちゃんと はこんでるよ";
  let resumeNote = "";   // 開き直した ちょうせんの続きの案内（落ち着いたときの案内より先に出す。押す・もどす・面を始めるで消える）
  let calmTold = false;   // 動きを減らす設定の案内は、1 回だけ出す
  const HINT_CARRY = "ありんこが はこんでるよ";   // 待っているだけのとき（押せる箱が無い・わくが いっぱい）に うすく出す
  const HINT_OPEN = "ふたが あいたよ";
  const HINT_THAW = "こおりが とけたよ";
  const HINT_DOOMED = "この ままだと ぜんぶは はこべないかも";   // 言い切らない（運んでいる途中に押すと助かる局面が約 6% ある。約束 §1.13 R3）
  const HINT_CHAL_LOST = "もどしたので きんの わは つかないよ";   // ちょうせんで はじめて もどしたときに 1 回だけ（約束 §0.11）
  const HINT_SEARCH = "だいじょうぶな ところを さがしてるよ";
  const HINT_REWOUND = "ここからなら ぜんぶ はこべるよ";
  // ヒントけんの言葉（計画書 §4.3。急かさない）
  const HINT_TICKET_ZERO = "ヒントけんは あさ 6じはんに 1まい ふえるよ";
  const HINT_THINK = "ヒントを かんがえてるよ…";
  const HINT_THINK2 = "ヒントを かんがえなおしてるよ…";
  const HINT_CUT = "ここまで ひかったよ。つづきは もうすこし まってね";   // 5 秒で 10 手に届かず、出来た手まで案内するとき 1 回だけ（急かさない）
  const hintGuideText = (n) => `ヒント あと ${n}て：ひかっている はこを おしてね`;   // ボタンの「のこり N まい」（けんの数）と分ける（v91 UX U2）
  const HINT_GUIDE_END = "ヒントは ここまで。がんばってね";
  const HINT_NOT_FOUND = "いまは ヒントが みつからなかったよ。けんは へって いないよ";
  const HINT_NOT_FOUND2 = "ここからは ヒントが みつからなかったよ";
  const HINT_GUIDING = "いまは ヒントの あんないちゅうだよ";
  const MARK_WORD = { circle: "まる", triangle: "さんかく", star: "ほし", diamond: "ひしがた", plus: "じゅうじ", cross: "ばつ", heart: "ハート", bars: "よこせん", ring: "わ", stripes: "たてせん", moon: "つき", drop: "しずく" };
  const SEASON_WORD = { haru: "はる", natsu: "なつ", aki: "あき", fuyu: "ふゆ" };

  const now = () => performance.now();
  const $ = (id) => document.getElementById(id);
  const el = {
    head: document.querySelector(".head"), title: $("gameTitle"), level: $("level"), levelBox: $("levelBox"), left: $("left"),
    helpBtn: $("helpBtn"), soundBtn: $("soundBtn"), playView: $("playView"), picBox: $("picBox"), pic: $("pic"), nest: $("nest"),
    slots: $("slots"), grid: $("grid"), fx: $("fx"), hint: $("hint"),
    undoBtn: $("undoBtn"), restartBtn: $("restartBtn"), fastBtn: $("fastBtn"), bookBtn: $("bookBtn"), selectBtn: $("selectBtn"),
    overlay: $("overlay"), card: $("card"),
    paths: $("paths"), pathsLab: $("pathsLab"), pathsVal: $("pathsVal")
  };
  const missing = Object.keys(el).filter((k) => !el[k]);
  if (missing.length) throw new Error("あまいものあつめ: 画面の部品が見つかりません：" + missing.join(", "));
  el.ticketBtn = $("ticketBtn");   // ヒントけんのボタン（無くても遊べる）

  function safeCall(fn, fallback) { try { return fn(); } catch (e) { console.error("あまいものあつめ:", e); return fallback; } }

  // 表示名は logic.js の定数 1 か所から
  document.title = NAME;
  el.title.textContent = NAME;
  // 名前は 16px。入らなければ 14・13・12px に縮める（2 行にしない。SE 縦では 12px まで下がる）
  function fitTitle() {
    el.title.style.fontSize = "";
    for (const px of [14, 13, 12]) {
      if (el.title.scrollWidth <= el.title.clientWidth + 1) break;
      el.title.style.fontSize = px + "px";
    }
  }

  // ===== 効果音（sfx.js が無くても音なしで遊べる） =====
  const sfx = window.YubiSfx && typeof window.YubiSfx.create === "function" ? window.YubiSfx.create("amai")
    : { on: false, unlock() {}, toggle() { return false; }, play() {}, buzz() {} };
  document.addEventListener("pointerdown", () => sfx.unlock(), { capture: true });
  document.addEventListener("touchend", () => sfx.unlock(), { capture: true });
  function renderSoundBtn() {
    el.soundBtn.setAttribute("aria-pressed", String(!!sfx.on));
    el.soundBtn.setAttribute("aria-label", "効果音");   // オン・オフは aria-pressed だけで伝える（X-25）
  }
  function toggleSound() { sfx.unlock(); sfx.toggle(); renderSoundBtn(); }
  el.soundBtn.addEventListener("click", toggleSound);
  renderSoundBtn();

  // ===== 保存（保存できなくても遊べる） =====
  function readKey(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function writeKey(key, val) {
    if (stale) return false;   // G3：古いページは書かない（amai.book・amai.best も）
    try { localStorage.setItem(key, val); noteSaved(key); return true; } catch (e) { return false; }
  }
  function removeKey(key) {
    if (stale) return false;   // G3：古いページは消さない
    try { if (localStorage.getItem(key) !== null) localStorage.removeItem(key); noteSaved(key); return true; } catch (e) { return false; }
  }

  // ===== 古いページから書き戻さない（契約 §4.4・X-20。いろびん §18 と同じ形） =====
  // G1：見張るのは途中の保存（amai.save）と ちょうせんの途中（amai.chal。2026-11-22）。このページが最後に読んだ・書いた生の文字と比べる
  const WATCH_KEYS = [KEY_SAVE, KEY_CHAL];
  const seenRaw = new Map(WATCH_KEYS.map((k) => [k, readKey(k)]));
  let stale = false;                     // true：このページはもう保存しない（開き直す前）
  let reloading = false;                 // true：開き直しをもう頼んだ（1 回だけ）
  function noteSaved(key) { if (seenRaw.has(key)) seenRaw.set(key, readKey(key)); }
  // X-22：比べるのは保存の生の文字。どちらも保存なし（null）なら「変わっていない」と見なす。メモリの値から書く保存を足すときは、書くたびに増やす印（書き込みの回数）で比べる形に変える
  const changedElsewhere = () => WATCH_KEYS.some((k) => readKey(k) !== seenRaw.get(k));
  // G2：表に戻ったとき（visible・pageshow）：ほかで変わっていたら書かずに開き直す（true なら、ほかの処理はしない）
  function reloadIfStale() {
    if (!stale && !changedElsewhere()) return false;
    stale = true;
    if (reloading) return true;
    reloading = true;
    if (self.YubiNotice) self.YubiNotice.markReload();   // G6：開き直したあとに「ほかの タブの つづきから はじめました」を 1 回出す（X-24）
    try { location.reload(); } catch (e) { console.error("あまいものあつめ: 開き直せませんでした", e); }
    return true;
  }
  // 裏へ回る（hidden）・閉じる（pagehide）ときの保存の前に比べ直す
  function staleOnHide() {
    if (!stale && changedElsewhere()) stale = true;
    return stale;
  }
  // G4：裏にいる間にほかのタブが同じ保存を書いたら、このページの保存を止める（表に戻ったら開き直す）
  window.addEventListener("storage", (e) => { if (document.hidden && (e.key === null || seenRaw.has(e.key))) stale = true; });

  let best = safeCall(() => L.validateBest(readKey(KEY_BEST)), 0) || 0;
  const readBook = () => safeCall(() => L.validateBook(readKey(KEY_BOOK)), null) || { got: {} };
  // ベストを読み直す：メモリ・保存・ずかんのうち一番先（下げない）。長く開いたままの古いページでも、進んだぶんを見落とさない・上書きで戻さない
  function syncBest() {
    const kept = safeCall(() => L.validateBest(readKey(KEY_BEST)), 0) || 0;
    best = safeCall(() => L.healBest(Math.max(best, kept), readBook()), best) || 0;
  }
  syncBest();
  const bookCountNow = () => safeCall(() => L.bookCount(readKey(KEY_BOOK)), 0) || 0;
  const ORDER = Array.isArray(L.PICTURE_ORDER) ? L.PICTURE_ORDER : [];
  const inOrder = (id) => ORDER.some((p) => p && p.id === id);

  // ===== タイマー（later / clearLater / runId） =====
  let runId = 0;
  const timers = new Set();
  function later(fn, ms) {
    const myRun = runId;
    const id = setTimeout(() => { timers.delete(id); if (myRun !== runId) return; fn(); }, ms);
    timers.add(id);
    return id;
  }
  function clearLater() { timers.forEach((id) => clearTimeout(id)); timers.clear(); }

  // ===== 状態 =====
  let level = 1;
  let pick = { id: "", mirror: false, repeat: false };   // この面の絵（§2.7）
  let picture = null;           // L.pictureById(pick.id, pick.mirror)
  let info = null;              // createLevel の info（solution）
  let state = null;             // AmaiLogic の state（イミュータブル）
  let presses = [];             // 押した手 [[押したときの t, 列], …]
  let custom = null;            // setState で入れた最初の局面（テスト用。保存しない）
  let customHist = [];          // setState の局面での 1手もどす用（押す前の state の列）
  let trial = false;            // ?debug=1 の［その面で あそぶ］で入れた面（custom と同じく記録を書かない。クリアの［つぎ］は ふつうの続きへ戻る）
  let phase = "play";           // play | stuck | clear
  let overlay = null;           // null | help | book | select | clear | stuck | confirm
  let hiddenNow = !!document.hidden;
  let stable = false;           // 落ち着いた（1 はこびを進めても何も運べない）
  let fast = false;
  let sinceSave = 0;
  let lastClear = null;
  let cardShownAt = -Infinity;
  let blockUntil = -Infinity;
  let bookFrom = "play";        // ずかんを開いた所（play | clear）
  let confirmFrom = "play";     // やりなおし・面えらびの確認を開いた所（play | stuck | select）
  let selectTarget = 0;         // 面えらびの確認で「はじめる」を押したら始める面
  let hintFadeId = 0;
  // ちょうせんモード（計画書 docs/plans/amai-challenge.md §1）：わく 2 つ。1手もどすは何回でも（2026-11-10。もどすと金の花輪は付かない）。
  // 途中は amai.chal に保存する（2026-11-22。計画書 docs/plans/amai-chal-save.md。ふつうの amai.save は書き換えない）
  let chal = false;             // いま ちょうせんで遊んでいる
  let noUndo = null;            // この面で 1手もどすを使っていない：true／使った：false／分からない（途中から再開・テストの局面）：null。保存しない
  // だいじょうぶな ところまで もどす（§1.13）。どれも保存しない
  let hist = [];                // 押す直前の局面（hist[k]＝k 番目の手の直前）。途中から再開した面は null（使うときに replayStates で作る）
  let doomed = false;           // 予備軍（この先どう押しても全部は運べない、と言い切れた）
  let doomTold = false;         // 予備軍のカードを出した（予備軍になった最初の 1 回だけ）
  let doomAsk = false;          // 箱を押した：次に落ち着いたら予備軍か調べる
  let rescuing = false;         // 戻し先を探している間（箱・1手もどす・やりなおしを受けない）
  let chalUsed = false;         // ちょうせんで 1手もどす・だいじょうぶな ところまで もどすを使った（金の花輪を付けない。やりなおしで消える）
  let job = null;               // 区切って進める調べ（{ run, searcher, check, finish, abort }）
  // とける みち（§1.14）。どれも保存しない
  let countMemo = null;         // L.makeCountMemo()：調べた局面の数の覚え（同じ面・絵・ちょうせんの間だけ。戻し先にも使う）
  let countFor = "";            // countMemo の面の印
  let countSeq = 0;             // 局面が変わる（押す・もどす・やりなおし・面を始める）たびに 1 増やす
  let countRes = null;          // { result, n }。数えている間は null
  let countSlow = false;        // 数えるのに COUNT_SHOW_MS より長くかかっている（「かぞえてるよ…」を出す）
  let countDeep = null;         // Worker が深く数えている頼みの番号（seq。COUNT_LIMIT で「わからない」のあと COUNT_DEEP_LIMIT まで。約束 §1.14 N15）。無ければ null
  let boxBase = 0;              // 面の最初の列の箱の合計（とける みち の棒の長さの元。2026-11-27。計画書 docs/plans/amai-paths-bar.md・§1.14 N7）
  let memoGen = 0;              // setState のたびに 1 増やす（Worker の覚えを作り直す印）
  // Worker（§1.14 N11）。cw＝Worker（使えないときは null）・cwSeq＝頼みの番号（古い答えを捨てる）・cwHeard＝最後に何か来た時刻
  // 見張りの時計は now()（performance.now）。テストの早送り（page.clock）は performance.now も Event の時刻も進めるので、早送りで 8 秒を超えると
  // 答えないとみなして画面の中の作りに戻る（答えは同じ）。cwMemoSize＝Worker の覚えの件数（数え終えたときの知らせ。テスト用）
  let cw = null, cwSeq = 0, cwHeard = 0, cwWatchId = 0, cwMemoSize = null;
  // ヒントけん（計画書 §1.4・§2）。ticket＝{ n, day }（保存から読み直した最後の値。保存できない端末ではページの中だけの数）。
  // guide＝案内（保存しない）：{ left 残りの手数, cols 今の計算の手, keys 各手のあとの局面の鍵（keys[0]＝計算を始めた局面）, at 次に光らせる手,
  //   lit 光っている列か null, paid けんを使ったか（1 手目が光ったとき）, thinking 考えている, token 頼みの番号, giveup, resolve テスト用 }
  let ticket = null;
  let guide = null;
  let hintTok = 0;

  // 1 はこびを回すのは、表に出ていて・古いページでなく・カードが無く・落ち着いていないときだけ（変異 MA14 の置換元。1 行の式のまま）
  const running = () => !hiddenNow && !stale && overlay === null && !stable;

  const reduceMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  let calm = !!reduceMotion.matches;
  const render = R.create({ pic: el.pic, fx: el.fx, slots: el.slots, grid: el.grid, nest: el.nest }, { calm, sfx });
  const onMotion = () => { calm = !!reduceMotion.matches; safeCall(() => render.setCalm(calm)); };
  if (reduceMotion.addEventListener) reduceMotion.addEventListener("change", onMotion);
  else if (reduceMotion.addListener) reduceMotion.addListener(onMotion);

  const shownPhase = () => (hiddenNow ? "paused" : phase);
  function syncPhase() { el.playView.dataset.phase = shownPhase(); }
  function setPhase(p) { phase = p; syncPhase(); renderTools(); }
  // 案内は絵と わくの間に 1 行（高さ固定）。長い文言は字を 12・11px に縮めて収める。少したったら薄くする（文字は残す）
  function fitHint() {
    el.hint.style.fontSize = "";
    delete el.hint.dataset.wrap;
    if (!el.hint.textContent) return;
    for (const px of [12, 11]) {
      if (el.hint.scrollWidth <= el.hint.clientWidth + 1) return;
      el.hint.style.fontSize = px + "px";
    }
    if (el.hint.scrollWidth > el.hint.clientWidth + 1 && el.hint.clientHeight >= 20) {   // 11px でも入らない：2 行に折り返す（字は CSS の 10px）
      el.hint.style.fontSize = "";
      el.hint.dataset.wrap = "1";
    }
  }
  function setHint(text, keep, warn) {
    const t = text || "";
    if (hintFadeId) { clearTimeout(hintFadeId); timers.delete(hintFadeId); hintFadeId = 0; }
    el.hint.dataset.fade = "0";
    el.hint.dataset.soft = "0";
    el.hint.dataset.warn = warn ? "1" : "0";
    if (el.hint.textContent !== t) { el.hint.textContent = t; fitHint(); }
    if (t && !keep) hintFadeId = later(() => { hintFadeId = 0; el.hint.dataset.fade = "1"; }, HINT_FADE_MS);
  }
  // 待っているだけのとき（運んでいる間で、押せる箱が無い・わくが いっぱい）は「ありんこが はこんでるよ」を うすく出す。
  // ほかの案内が出ている（薄くなる前）ときは上書きしない
  function waitingOnly() {
    if (!state || state.won || stable || phase !== "play") return false;
    const cols = Array.isArray(state.cols) ? state.cols : [];
    const slots = Array.isArray(state.slots) ? state.slots : [];
    const noBox = !cols.some((c) => Array.isArray(c) && c.length > 0);
    const full = slots.length > 0 && slots.every((b) => b);
    return noBox || full;
  }
  function softHint() {
    const soft = el.hint.dataset.soft === "1";
    if (waitingOnly()) {
      if (soft) return;
      if (el.hint.textContent && el.hint.dataset.fade !== "1") return;
      setHint(HINT_CARRY, true);
      el.hint.dataset.soft = "1";
    } else if (soft) setHint("", true);
  }
  const colorName = (c) => safeCall(() => L.colorName(c), "") || "";
  const colorMark = (c) => {
    const col = Array.isArray(L.COLORS) ? L.COLORS[c] : null;
    const w = col && MARK_WORD[col.mark];
    return w ? `${colorName(c)}（${w}）` : colorName(c);
  };
  const isStuckNow = () => !!(state && !state.won && safeCall(() => L.isStuck(state), false));
  // 今ふちに出ている色（＝いま運べる色）。state は logic が作った本物の局面をそのまま渡す
  function edgeColors() {
    if (!state) return [];
    const list = safeCall(() => L.edgeCells(state), []) || [];
    const set = new Set();
    for (const i of list) { const v = state.cells[i]; if (v >= 0) set.add(v); }
    return [...set].sort((a, z) => a - z);
  }
  const edgeNames = () => edgeColors().map((c) => colorName(c)).filter(Boolean);

  // ===== 表示：ロジックの値をそのまま出す =====
  // 面の番号の字の大きさ：6 桁まで s、10 桁まで m、それより長いと l（16 桁でもはみ出さない。「…」で切らない）
  const sizeOf = (text) => (text.length <= 6 ? "s" : text.length <= 10 ? "m" : "l");
  function hud() {
    if (!state) return;
    const h = safeCall(() => L.hud(state), null);
    if (!h) return;
    const lv = String(h.level);
    if (el.level.textContent !== lv) el.level.textContent = lv;
    el.levelBox.dataset.size = sizeOf(lv);
    const left = String(h.left);
    if (el.left.textContent !== left) el.left.textContent = left;
    const nm = picture && picture.name ? picture.name : "";
    el.pic.setAttribute("aria-label", `${nm ? nm + " の え。" : ""}のこり ${h.left} こ`);
    renderTools();
  }
  function renderTools() {
    const n = presses.length;
    el.undoBtn.disabled = !(n > 0) || phase === "clear" || rescuing;
    el.restartBtn.disabled = !(n > 0) || phase === "clear" || rescuing;   // 押した数 0 なら押しても何も起きない（いろびん IB-13）
    // 戻し先を探している間は「？」「ずかん」「めん」も押せない（開くと探しが取りやめになり、ヒントだけ残るため）
    el.helpBtn.disabled = rescuing;
    el.bookBtn.disabled = rescuing;
    el.selectBtn.disabled = rescuing;
    if (el.ticketBtn) el.ticketBtn.disabled = rescuing;
    // うごかせないとき：押して意味のある方を目立たせる
    const need = phase === "stuck";
    el.undoBtn.dataset.attention = need && !el.undoBtn.disabled ? "1" : "0";
    el.restartBtn.dataset.attention = need && !el.restartBtn.disabled ? "1" : "0";
    el.fastBtn.setAttribute("aria-pressed", String(!!fast));
  }
  function save() {
    if (custom || !state || state.won) return;   // クリアした面は、onWon が次の面を書く（ちょうせんは amai.chal を消す）
    if (chal) { safeCall(() => writeKey(KEY_CHAL, L.makeChal(level, pick, presses, state.t, chalUsed)), false); return; }   // ちょうせんの途中は amai.chal だけ（amai.save は ふつうの続きのまま）
    safeCall(() => writeKey(KEY_SAVE, L.makeSave(level, pick, presses, state.t)), false);
  }
  // 押せる手前の箱（列の先頭）・こおりの残り・いま運べる色の名前の文
  const frontBoxes = () => (Array.isArray(state && state.cols) ? state.cols : []).map((c) => (Array.isArray(c) ? c[0] : null)).filter((f) => !!f);
  const iceRest = (f) => (f && Number.isSafeInteger(f.ice) && f.ice > 0 ? Math.max(0, f.ice - (Number(state.presses) || 0)) : 0);
  function edgeText() {
    const all = edgeNames();
    return all.length > 2 ? `${all.slice(0, 2).join("と ")} など` : all.join("と ");
  }
  // 落ち着いたときの案内：わくの箱が待っていれば「○いろの おさとうが…」、わくが空なら「てまえの はこを おしてね」
  function stableHint() {
    if (!state || state.won) return "";
    const slots = Array.isArray(state.slots) ? state.slots : [];
    const boxes = slots.filter((b) => b);
    const edge = edgeColors();
    // わくが空のとき（面を開いた直後・箱が全部消えたあと）：押せる手前の箱に 運べない色が混ざっていれば、
    // 運べる色を名前で出す（運べない箱を押すと ありんこが 1 匹も出ないため。ユーザー報告 2026-11-01「アリンコは出ません」）
    if (!boxes.length) {
      if (presses.length === 0 && level <= 2 && !custom) return HINT_FIRST;
      if (presses.length === 0 && chal && !custom) return hintChal();
      const fronts = frontBoxes().filter((f) => !f.lid && iceRest(f) === 0);
      if (fronts.length && !fronts.every((f) => edge.includes(f.color))) {
        const txt = edgeText();
        if (txt) return `${txt}が はこべるよ。したの はこを おして`;
      }
      return HINT_IDLE;
    }
    const waiting = boxes.find((b) => !edge.includes(b.color));
    if (!waiting) return "";
    // 1 匹も運べない（わくの箱が全部 待っている）ときは、いま運べる色を名前で出す
    if (boxes.every((b) => !edge.includes(b.color))) {
      const txt = edgeText();
      if (txt) return `${txt}が はこべるよ。したの はこを おして`;
    }
    return `${colorMark(waiting.color)}が ふちに でるのを まってるよ`;
  }

  // ===== 演出の続き（ありんこを待つ・Promise から、または flush から同期で） =====
  let pending = null, pendSeq = 0;
  function setPending(fn) {
    const token = ++pendSeq;
    const myRun = runId;
    const p = { done: false, run() { if (p.done || myRun !== runId || token !== pendSeq) return; p.done = true; if (pending === p) pending = null; fn(); } };
    pending = p;
    return p;
  }
  function cancelPending() { pending = null; pendSeq += 1; }
  // ありんこが全部巣に入るのを待ってから fn（待つ間は POLL_MS ごとに見回る。flush なら今すぐ）。
  // 裏にいる間は見回らない（表に戻ったとき・pageshow で resumePending が始め直す）
  function waitAnts(fn) {
    const p = setPending(fn);
    p.poll = () => { if (p.done || pending !== p || hiddenNow) return; if (render.busy) { later(p.poll, POLL_MS); return; } p.run(); };
    p.poll();
  }
  // pagehide の clearLater・裏にいる間で止まった見回りを始め直す（クリア・うごかせないのカードが出ないままにしない）。
  // 絵の演出（celebrate の Promise）を待つ続きは、Promise が来なくても演出が終われば出す
  function resumePending() {
    const p = pending;
    if (!p || p.done || hiddenNow || stale || overlay !== null) return;
    if (typeof p.poll === "function") { p.poll(); return; }
    const chk = () => { if (p.done || pending !== p || hiddenNow) return; if (render.busy) { later(chk, POLL_MS); return; } p.run(); };
    later(chk, POLL_MS);
  }
  // 演出を終わらせ、続きの処理も今すぐ済ませる
  function flush() {
    let guard = 0;
    while (guard++ < 4) {
      safeCall(() => render.finishAll());
      if (!pending) break;
      pending.run();
    }
  }

  // ===== 1 はこびの回し方（rAF） =====
  let rafId = 0, lastTs = -1, acc = 0;
  function kick() {
    if (rafId || !running()) return;
    lastTs = -1;
    rafId = requestAnimationFrame(frame);
  }
  function frame(ts) {
    rafId = 0;
    if (!running()) return;   // 止まる：落ち着いた・カード・裏・古いページ（rAF も回さない）
    if (lastTs >= 0) acc += Math.max(0, ts - lastTs);
    lastTs = ts;
    if (acc >= (fast ? FAST_MS : TICK_MS)) { acc = 0; doStep(); }   // 1 フレームに最大 1 回。あまりは捨てる
    if (running()) rafId = requestAnimationFrame(frame);
  }
  // 1 はこび進める。動いたら true
  function doStep() {
    if (!state || state.won) return false;
    const r = safeCall(() => L.step(state), null);
    if (!r || !r.moved) { stable = true; afterStable(); return false; }
    state = r.state;
    safeCall(() => render.carry(r, state));
    hud();
    if (r.won || state.won) { onWon(false); return true; }
    if (++sinceSave >= SAVE_EVERY) { sinceSave = 0; save(); }
    // 次の 1 はこびで何も運べないなら、ここで落ち着いたとする（待つ案内・うごかせないを 1 はこび早く出す）
    if (safeCall(() => L.isStable(state), false)) { stable = true; afterStable(); }
    else softHint();
    return true;
  }
  function afterStable() {
    if (!state || state.won) return;
    save();
    renderTools();
    if (isStuckNow()) { if (el.hint.dataset.soft === "1") setHint("", true); waitAnts(enterStuck); return; }
    ticketNow();   // けんの見直し（6:30 をまたいで遊び続けていても、落ち着いたときに増える。§2.1）
    if (guide && guideStable()) { checkDoom(); return; }   // ヒントの案内（光らせる・計算し直す・おわり）が #hint を受け持つ
    if (resumeNote) { if (el.hint.textContent !== resumeNote) setHint(resumeNote); checkDoom(); return; }   // 押す・もどすまでは、落ち着くたびに同じ案内（上書きしない）
    const h = stableHint();
    if (h) setHint(h, true, h.indexOf("が はこべるよ。") > 0);
    else if (el.hint.dataset.soft === "1") setHint("", true);
    checkDoom();
  }

  // ===== だいじょうぶな ところまで もどす（計画書 docs/plans/amai-rescue.md・約束 §1.13） =====
  // 調べる処理は logic の makeRescue・makeRewind（手間の数で区切れる）。ここでは later(…, 0) で少しずつ進め、画面を止めない
  // j.remote（2026-11-26。§1.14 N11）：Worker に頼む調べ。j.msg()（頼みの中身。null なら取りやめ）を送り、答えで j.finish(答え)。
  //   Worker が落ちた・答えが来ないときは j.fallback()（画面のスレッドで区切って回す作りで やり直す）
  function startJob(j) {
    if (job && job !== j) {
      const old = job;
      job = null;   // 先に外してから取りやめる（取りやめの中で次の調べを頼んでも、入れ子で同じ取りやめをくり返さない）
      if (old.remote && !j.remote) cwPost({ t: "stop" });
      if (typeof old.abort === "function") safeCall(() => old.abort());
    }
    j.run = runId;
    job = j;
    if (j.remote) later(() => sendRemote(j), 0);   // 先に「さがしてるよ」などを出してから（局面の履歴づくりが重いことがある）
    else later(pumpJob, 0);
  }
  function stopJob() {
    const j = job;
    job = null;
    if (j && j.remote) cwPost({ t: "stop" });
    if (j && typeof j.abort === "function") safeCall(() => j.abort());
  }
  // 局面を変えたので、今の調べを黙って捨てる（取りやめの処理はしない）
  function dropJob() {
    if (job && job.remote) cwPost({ t: "stop" });
    job = null;
  }
  function pumpJob() {
    const j = job;
    if (!j || j.remote) return;
    if (j.run !== runId || (j.check && !j.check())) { stopJob(); return; }
    const t0 = now();
    let n = 0, r = null;
    do {
      r = safeCall(() => j.searcher.run(1), null);
      n += 1;
      if (!r || r.done) break;
    } while (n < SLICE_NODES && now() - t0 < SLICE_MS);
    if (!r) { stopJob(); return; }
    if (r.done) { job = null; safeCall(() => j.finish(r)); return; }
    later(pumpJob, 0);
  }
  // pagehide の clearLater で止まった調べを始め直す
  function resumeJob() { if (job && job.remote) { cwHeard = now(); if (job.sent) armWatch(); else { const j = job; later(() => sendRemote(j), 0); } } else if (job) later(pumpJob, 0); if (state && !state.won && phase !== "clear" && countRes === null && job && !rescuing) { countSlow = true; renderPaths(); } }   // 数えている途中なら、0.25 秒の予約も消えているので「かぞえてるよ…」にする
  // ===== Worker（count-worker.js。2026-11-26。計画書 docs/plans/amai-worker.md・約束 §1.14 N11） =====
  // 数える計算と覚え（countMemo の代わり）は Worker の中に置く。画面のスレッドは局面を送り、番号（seq）の合う答えだけ使う
  function cwStart() {
    if (typeof window.Worker !== "function") return;
    try {
      const w = new window.Worker(CW_URL);
      w.onmessage = (ev) => cwOnMessage(w, ev && ev.data);
      w.onerror = (ev) => { if (ev && typeof ev.preventDefault === "function") ev.preventDefault(); cwFail(w, "error"); };
      w.onmessageerror = () => cwFail(w, "messageerror");
      cw = w;
    } catch (e) { cw = null; }
  }
  function cwPost(m, transfer) {
    if (!cw) return false;
    try { if (transfer && transfer.length) cw.postMessage(m, transfer); else cw.postMessage(m); return true; } catch (e) { cwFail(cw, "post"); return false; }
  }
  // 送る局面の cells は型付き配列（Int8Array）にして、中身（buffer）を渡す（写さない）。普通の配列のまま送ると、
  // 長い並び（もどす先の調べ）の写しが画面のスレッドの長い処理になる（性能レビュー 中1）。Worker の側で普通の配列に戻してから確かめる
  function packState(st, transfer) {
    const cells = Int8Array.from(st.cells);
    transfer.push(cells.buffer);
    return { ...st, cells };
  }
  // Worker をやめて、今までの作りに戻る（調べている途中なら、画面のスレッドで やり直す）
  function cwFail(w, why) {
    if (!w || w !== cw) return;
    console.warn("あまいものあつめ: 数える Worker が使えないので、画面の中で数えます（" + why + "）");   // 遊びは続けられるので error にしない
    cw = null;
    try { w.terminate(); } catch (e) { /* 何もしない */ }
    const j = job;
    if (j && j.remote) { job = null; if (j.run === runId) safeCall(() => j.fallback()); }
  }
  function cwOnMessage(w, m) {
    if (w !== cw || !m || typeof m !== "object") return;
    cwHeard = now();
    if (m.t === "fail") { cwFail(w, "fail:" + m.why); return; }
    if (m.t === "ready") { if (window.YubiDebug && typeof window.YubiDebug.log === "function") safeCall(() => window.YubiDebug.log("info", "あまいものあつめ: とける みち は Worker で数えます")); return; }   // ?debug=1 の実機確認用
    if (m.t === "count" && Number.isSafeInteger(m.size)) cwMemoSize = m.size;
    if (m.t === "count" && m.deep === true) { onDeep(m); return; }   // 深く数えた答え（job とは別。seq が今の数えと同じときだけ使う）
    if (m.t !== "count" && m.t !== "rewind" && m.t !== "hint") return;
    const j = job;
    if (!j || !j.remote || j.seq !== m.seq || j.kind !== m.t) return;   // 古い頼みの答え：捨てる
    if (j.run !== runId || (j.check && !j.check())) { stopJob(); return; }
    if (m.part === true) { if (typeof j.part === "function") safeCall(() => j.part(m)); return; }   // ヒントの途中の答え（仕事は続く。計画書 amai-hint-10.md §3.3）
    job = null;
    safeCall(() => j.finish(m));
  }
  function sendRemote(j) {
    if (job !== j || j.sent) return;
    if (!cw) { job = null; safeCall(() => j.fallback()); return; }
    const transfer = [];
    const m = safeCall(() => j.msg(transfer), null);
    if (!m) { stopJob(); return; }
    j.seq = m.seq = ++cwSeq;
    m.mk = memoTag();
    cwHeard = now();
    if (!cwPost(m, transfer)) return;   // 送れない：cwFail が やり直す
    j.sent = true;
    armWatch();
  }
  function armWatch() {
    if (cwWatchId) { clearTimeout(cwWatchId); timers.delete(cwWatchId); }
    cwWatchId = later(cwWatch, CW_WATCH_MS);
  }
  // 見張り：調べている間に Worker から CW_SILENT_MS 何も来なければ落ちたとみなす
  function cwWatch() {
    cwWatchId = 0;
    const j = job;
    if (!j || !j.remote || !cw) return;
    if (hiddenNow || document.hidden) { cwHeard = now(); armWatch(); return; }   // 裏にいる間は判定しない（Worker も止まることがある。表に戻ったら resumeJob も cwHeard を今にしてから見張る。UX レビュー 1・技術レビュー 中-2）
    if (now() - cwHeard > CW_SILENT_MS) { cwFail(cw, "timeout"); return; }
    armWatch();
  }
  // 予備軍のカードは、箱を押したあとに「とける みち」が ちょうど 0 と言い切れたとき（onCounted）。落ち着いたら出す（1手もどす・やりなおし・開き直しのあとは出さない。いろびん R1）
  function checkDoom() {
    if (doomed && !doomTold) waitAnts(showRescueCard);
  }
  // ===== とける みち の数（2026-11-26。計画書 docs/plans/amai-count.md・約束 §1.14） =====
  // 局面が変わるたびに、落ち着く先の局面から数え始める（logic の makeCount。調べた局面は countMemo に覚える）
  // 覚えの印（面・絵・ちょうせん・テストの局面。Worker の覚えも、この印が変わったら作り直す）
  function memoTag() { return `${level}|${pick.id}|${pick.mirror ? 1 : 0}|${pick.repeat ? 1 : 0}|${chal ? 1 : 0}|${custom ? "c" + memoGen : ""}`; }
  function memoNow() {
    const k = memoTag();
    if (!countMemo || countFor !== k) { countMemo = safeCall(() => L.makeCountMemo(), null) || new Map(); countFor = k; }
    return countMemo;
  }
  // 道しるべ：押した手が面の答え（info.solution）の頭と同じなら、その続き（先に試すだけ。ちがっても数は変わらない）
  function solHint() {
    const sol = !custom && info && Array.isArray(info.solution) ? info.solution : null;
    if (!sol || presses.length > sol.length) return null;
    for (let i = 0; i < presses.length; i++) if (presses[i][1] !== sol[i]) return null;
    return sol.slice(presses.length);
  }
  // とける みち の棒（2026-11-27。計画書 docs/plans/amai-paths-bar.md・§1.14 N7）：「100 いじょう」のとき、右の欄を棒にする。
  // 長さ＝まだ押していない箱（列の箱の合計）÷ 面の最初の列の箱の合計。押すたびに 1 箱へるので縮むだけ（1手もどす・もどす では伸びる）
  function boxesNow(s) {
    let n = 0;
    if (s && Array.isArray(s.cols)) for (const c of s.cols) n += Array.isArray(c) ? c.length : 0;
    return n;
  }
  function pathsBar() {
    const n = boxesNow(state);
    return boxBase > 0 ? Math.max(1, Math.min(100, Math.round(100 * n / boxBase))) : 100;
  }
  function renderPaths() {
    const r = countRes;
    // 数え始めて COUNT_SHOW_MS までは前の見た目のまま（左右とも・棒も。「とける みち とけないよ」のように混ぜない）
    const was = el.paths.dataset.bar;
    let st = "counting", lab = el.pathsLab.textContent, val = el.pathsVal.textContent, bar = was === "" || was === undefined ? null : Number(was);
    if (!state || state.won || phase === "clear") { st = "none"; lab = ""; val = ""; bar = null; }
    else if (!r) { if (countSlow || (!val && bar === null)) { lab = "とける みち"; val = "かぞえてるよ…"; bar = null; } }
    else if (r.result === "exact" && r.n === 0) { st = "zero"; lab = "この ままだと"; val = "とけないよ"; bar = null; }
    else if (r.result === "exact") { st = "exact"; lab = "とける みち"; val = `${r.n} とおり`; bar = null; }
    else if (r.result === "many") { st = "many"; lab = "とける みち"; val = ""; bar = pathsBar(); }
    else if (r.result === "some") { st = "some"; lab = "とける みち"; val = `${r.n} いじょう`; bar = null; }
    else { st = "unknown"; lab = "とける みち"; val = "まだ わからない"; bar = null; }
    el.paths.dataset.state = st;
    el.paths.dataset.n = r && st !== "counting" && st !== "none" ? String(r.n) : "";
    el.paths.dataset.bar = bar === null ? "" : String(bar);
    if (el.pathsLab.textContent !== lab) el.pathsLab.textContent = lab;
    let box = el.pathsVal.querySelector(".bar");
    if (bar === null) {
      if (box || el.pathsVal.textContent !== val) el.pathsVal.textContent = val;
      return;
    }
    if (!box) {
      el.pathsVal.textContent = "";
      box = document.createElement("span");
      box.className = "bar";
      box.setAttribute("role", "img");
      box.setAttribute("aria-label", "たくさん");   // 読み上げ：「とける みち たくさん」
      box.appendChild(document.createElement("i"));
      el.pathsVal.appendChild(box);
    }
    const fill = box.firstChild, w = bar + "%";   // 見た目は CSS の min-width で 4px より細くしない（data-bar は 1〜100 のまま。レビュー UX-5）
    if (fill.style.width !== w) fill.style.width = w;
  }
  // 深く数えるのをやめる（Worker が今それをしているとき＝ほかの頼みが無いときだけ stop を送る。ほかの頼みがあれば、それが深い数えを取りやめている）
  function dropDeep() {
    if (countDeep === null) return;
    countDeep = null;
    if (!job) cwPost({ t: "stop" });
  }
  // 数えを頼み直すか：答えが無い・深く数えている途中で取りやめられた（ヒント・もどす先の調べ・裏に回った。予備軍のカードを出したあとは要らない）
  function countWant() { return !countRes || (countDeep !== null && !doomed); }
  // again：今の答え（わからない）を消さずに頼み直す（深く数えるのを再開する。覚えは Worker に残っている）
  function startCount(again) {
    countSeq += 1;
    const seq = countSeq;
    dropDeep();
    const keep = again === true && !!countRes && countRes.result === "unknown";
    if (!keep) {
      countRes = null;
      countSlow = false;
      renderPaths();
    }
    if (!state || state.won || rescuing) return;
    if (!keep) later(() => { if (seq === countSeq && !countRes) { countSlow = true; renderPaths(); } }, COUNT_SHOW_MS);
    const st = state, path = solHint();
    const check = () => seq === countSeq && !rescuing;
    const finish = (r) => {
      if (seq !== countSeq) return;
      const ok = r && (r.result === "exact" || r.result === "many" || r.result === "some" || r.result === "unknown");
      countRes = { result: ok ? r.result : "unknown", n: ok && Number.isSafeInteger(r.n) ? r.n : 0 };
      renderPaths();
      onCounted();
    };
    // 画面のスレッドで区切って回す（Worker が使えないとき・落ちたとき）
    const local = () => {
      const searcher = safeCall(() => L.makeCount(st, { memo: memoNow(), path }), null);
      if (!searcher) { countRes = { result: "unknown", n: 0 }; renderPaths(); return; }
      startJob({ searcher, check, finish });
    };
    if (!cw) { local(); return; }
    // Worker には deep:true（わからないときは続けて深く数える。答えに more:true が付いたら、その seq の deep の答えを待つ）
    const done = (m) => {
      finish(m);
      if (seq === countSeq && m && m.more === true && Number.isSafeInteger(m.seq) && countRes && countRes.result === "unknown" && !doomed) countDeep = m.seq;
    };
    startJob({ remote: true, kind: "count", msg: (tr) => ({ t: "count", state: packState(st, tr), path, deep: true }), check, finish: done, fallback: () => { if (check()) local(); } });
  }
  // 深く数えた答え：今の数えの頼み（countDeep）と同じ seq のときだけ使う（押した・もどした あとの古い答えは捨てる）
  function onDeep(m) {
    if (countDeep === null || m.seq !== countDeep) return;
    countDeep = null;
    if (!state || state.won || phase === "clear" || rescuing) return;
    const ok = m.result === "exact" || m.result === "many" || m.result === "some" || m.result === "unknown";
    if (!ok) return;
    countRes = { result: m.result, n: Number.isSafeInteger(m.n) ? m.n : 0 };
    renderPaths();
    onCounted();
  }
  // 箱を押したあとに ちょうど 0 と言い切れた：予備軍（カードは落ち着いてから 1 回だけ）
  function onCounted() {
    if (!countRes || countRes.result !== "exact" || countRes.n !== 0) return;   // 言い切れた 0 のときだけ（わからない・N いじょう は知らせない）
    if (!doomAsk || custom || !state || state.won || !presses.length || rescuing || doomed) return;
    doomAsk = false;
    doomed = true;
    dropDeep();
    if (stable) checkDoom();
  }
  function showRescueCard() {
    if (!doomed || doomTold || overlay !== null || hiddenNow || stale || rescuing || !state || state.won || phase !== "play" || isStuckNow()) return;
    doomTold = true;
    safeCall(() => render.pause());
    setHint(HINT_DOOMED, true);
    sfx.play("stuck");
    showCard(`
      <h2 id="cardTitle">この ままだと ぜんぶは はこべないかも</h2>
      <p>だいじょうぶな ところまで もどす？</p>
      <div class="btns">
        <button class="cta primary" type="button" data-cmd="rewindYes">だいじょうぶな ところまで もどす</button>
        <button class="cta" type="button" data-cmd="close">このまま つづける</button>
      </div>`, {}, "rescue");
    cardShownAt = now();
    el.card.querySelectorAll(".btns button").forEach((btn) => btn.setAttribute("aria-disabled", "true"));
    later(unlockCard, CARD_LOCK_MS);
  }
  // 押す直前の局面の並び（presses と同じ長さ）。途中から再開した面は 1 回だけ再生して作る
  function histStates() {
    if (custom) return customHist.length === presses.length ? customHist.slice() : null;
    if (!hist || hist.length !== presses.length) {
      const r = safeCall(() => (chal ? L.replayStates(level, pick, presses, { challenge: true }) : L.replayStates(level, pick, presses)), null);
      hist = r && r.ok && Array.isArray(r.states) && r.states.length === presses.length ? r.states.slice() : null;
    }
    return hist ? hist.slice() : null;
  }
  // 探しが取りやめになったとき：「さがしてるよ」を消し、うごかせないならカードを出し直す（黙って残さない）
  function dropSearchHint() {
    if (el.hint.textContent === HINT_SEARCH) setHint("");
    if (state && !state.won && stable && overlay === null && phase !== "clear" && isStuckNow()) enterStuck();
  }
  function doRewind() {
    if (!state || state.won || phase === "clear" || rescuing || !presses.length) return false;
    if (overlay !== "stuck" && overlay !== "rescue") return false;
    cancelPending();   // うごかせないの待ちは取りやめ
    hideOverlay();
    flush();
    if (state.won || overlay !== null) return false;
    const np = presses.length, run = runId;
    rescuing = true;
    setHint(HINT_SEARCH, true);   // 先に出す（途中から再開した面の局面の再生は重いので、次の処理の中でする）
    renderTools();
    // 局面の履歴づくり（途中から再開した面は再生が重い）も、調べの最初の 1 歩の中でする（調べと同じく pagehide のあと続きから進む）
    let states = null;
    const base0Sure = !custom;
    const check = () => presses.length === np && !!state && !state.won;
    const abort = () => {   // 取りやめ・局面を作れなかった：何も変えずに戻し、カードを出し直す
      rescuing = false; renderTools();
      if (run !== runId) return;
      dropSearchHint(); if (countWant()) startCount(true);
      const g = guide;   // 探す間 待たせたヒントの案内を、落ち着いたままなら今 続ける（もどせなかったので局面は同じ）
      if (g && g.paid && !g.thinking && g.lit === null) later(() => { if (guide === g && !g.thinking && g.lit === null && stable && overlay === null && !hiddenNow && !rescuing) guideStable(); }, 0);
    };
    const getStates = () => { if (!states) states = histStates(); return states && states.length ? states : null; };
    // 画面のスレッドで区切って回す（Worker が使えないとき・落ちたとき・Worker が局面を読めなかったとき）
    const local = () => {
      let inner = null;
      startJob({
        searcher: {
          run(n) {
            if (!inner) {
              inner = getStates() ? L.makeRewind(states, { base0Sure, memo: memoNow() }) : null;   // 覚えている「とける」局面より前へは戻らない（§1.14）
              if (!inner) { console.error("あまいものあつめ: もどす先を さがせませんでした"); return null; }
              return { done: false };
            }
            return inner.run(n);
          },
        },
        check,
        finish(r) { rescuing = false; applyRewind(states, r.k, r.sure); },
        abort,
      });
    };
    if (!cw) { local(); return true; }
    startJob({
      remote: true, kind: "rewind", check, abort,
      msg(tr) {
        if (!getStates()) { console.error("あまいものあつめ: もどす先を さがせませんでした"); return null; }
        return { t: "rewind", states: states.map((x) => packState(x, tr)), base0Sure };
      },
      finish(m) {
        if (m.bad || !Number.isSafeInteger(m.k)) { local(); return; }   // Worker が局面を読めなかった：画面の中で探し直す
        rescuing = false;
        applyRewind(states, m.k, m.sure === true);
      },
      fallback() { if (check()) local(); else abort(); },
    });
    return true;
  }
  function applyRewind(states, k, sure) {
    const st = Number.isSafeInteger(k) && k >= 0 && k < states.length ? states[k] : null;
    if (!st || !state || state.won || phase === "clear") { renderTools(); dropSearchHint(); if (countWant()) startCount(true); return; }
    cancelPending();
    flush();
    if (state.won || overlay !== null) { renderTools(); dropSearchHint(); if (countWant()) startCount(true); return; }
    presses.length = k;
    if (custom) customHist.length = k;
    else hist = states.slice(0, k);
    if (noUndo === true) noUndo = false;   // もどした面には 1手もどし なし の花輪を付けない（§0.11）
    const firstLost = chal && !chalUsed;   // ちょうせんで はじめて もどした：金の花輪が付かないことを 1 回だけ知らせる
    if (chal) chalUsed = true;             // ちょうせんで もどした：金の花輪は付けない（§0.11）
    guideRewound();                        // ヒントの案内：残りの手数は へらさず、落ち着いたら計算し直す（§1.4）
    doomed = false; doomTold = false; doomAsk = false;
    state = st;
    stable = false;
    safeCall(() => render.update(state));
    save();
    hud();
    sfx.play("undo");
    setPhase("play");
    setHint("");
    startCount();
    if (safeCall(() => L.isStable(state), false)) { stable = true; afterStable(); }
    else softHint();
    if (firstLost) setHint(HINT_CHAL_LOST);
    else if (sure) setHint(HINT_REWOUND);
    blockUntil = now() + BOARD_BLOCK_MS;   // 探し終えた直後の 2 回目のタップを受けない（いろびん IB-46）
    kick();
  }
  function enterStuck() {
    if (!state || state.won || !stable || !isStuckNow() || overlay !== null) return;
    setPhase("stuck");
    setHint(HINT_STUCK, true);
    sfx.play("stuck");
    showStuckCard();
  }

  // ===== ヒントけん（2026-12-07。計画書 docs/plans/amai-hint-ticket.md §1〜§5。約束 §1.15） =====
  // けんの数え方は logic（validateTicket・refreshTicket・makeTicket）。ここは今の時刻を渡し、保存から読み直してから書く（X-20：stale の間は writeKey が書かない）
  function ticketDayNow() {
    const p = safeCall(() => (typeof L.localParts === "function" ? L.localParts(new Date()) : null), null);
    return p ? safeCall(() => L.ticketDay(p.y, p.mo, p.d, p.h, p.mi), null) : null;
  }
  const playedNow = () => PLAYED_KEYS.some((k) => readKey(k) !== null);
  // けんを見直す（開いたとき・表に戻ったとき・面を始めるとき・落ち着いたとき・押す直前）。保存を読み直し、日の数え直しで増えた・作り直したときは書く
  function ticketNow() {
    if (typeof L.validateTicket !== "function" || typeof L.refreshTicket !== "function" || typeof L.makeTicket !== "function") return ticket || { n: 0, day: null };
    const day = ticketDayNow();
    const raw = readKey(KEY_TICKET);
    let t;
    if (raw === null && ticket) t = { n: ticket.n, day: ticket.day, fixed: false };   // 保存できない端末：ページの中だけの数（使えば へる）
    else t = safeCall(() => L.validateTicket(raw, day, playedNow()), null) || { n: 0, day, fixed: true };
    const r = safeCall(() => L.refreshTicket(t, day), null) || { n: t.n, day: t.day, added: 0 };
    const n = Number.isInteger(r.n) ? Math.max(0, Math.min(TICKET_CAP, r.n)) : 0;
    const okDay = !!safeCall(() => L.isDateStr(r.day), false);
    const d = okDay ? r.day : t.day;
    if (okDay && (raw === null || t.fixed || r.added > 0 || r.day !== t.day)) safeCall(() => writeKey(KEY_TICKET, L.makeTicket(n, d)), false);
    ticket = { n, day: d };
    renderTicket();
    return ticket;
  }
  // 1 手目が光るときだけ 1 枚へらす（使う直前に保存から読み直す。古いページ（stale）は使えない）
  function payTicket() {
    if (stale) return false;
    const t = ticketNow();
    if (!t || t.n < 1) return false;
    const n = t.n - 1;
    safeCall(() => writeKey(KEY_TICKET, L.makeTicket(n, t.day)), false);   // 書けない端末でもページの中の数は へらす
    ticket = { n, day: t.day };
    renderTicket();
    return true;
  }
  function renderTicket() {
    const b = el.ticketBtn;
    if (!b) return;
    const n = ticket ? ticket.n : 0;
    const busy = !!guide;
    b.dataset.empty = !busy && n === 0 ? "1" : "0";
    b.dataset.busy = busy ? "1" : "0";
    const label = `ヒント のこり ${n} まい`;
    if (b.getAttribute("aria-label") !== label) b.setAttribute("aria-label", label);
    const rest = b.querySelector(".trest");
    if (!rest) return;
    // 2 行目：「のこり N」。0 枚は「あさ」、案内の間（考えている間も）は「あんない」（§4.2）
    const word = busy ? "あんない" : n === 0 ? "あさ" : "";
    if (word) { if (rest.textContent !== word) rest.textContent = word; return; }
    const tn = rest.querySelector(".tn");
    if (tn && rest.textContent === "のこり" + n) return;
    rest.textContent = "のこり";
    const bn = document.createElement("b");
    bn.className = "tn";
    bn.textContent = String(n);
    rest.appendChild(bn);
  }
  // 光る箱（.box.front[data-guide="1"]。読み上げは終わりに「（ヒント）」）
  function markGuide() {
    const col = guide && guide.lit !== null ? guide.lit : null;
    el.grid.querySelectorAll('.box.front[data-guide="1"]').forEach((b) => {
      if (col !== null && Number(b.dataset.col) === col) return;
      delete b.dataset.guide;
      const lb = b.getAttribute("aria-label") || "";
      if (lb.endsWith("（ヒント）")) b.setAttribute("aria-label", lb.slice(0, -"（ヒント）".length));
    });
    if (col === null) return;
    const box = el.grid.querySelector(`.box.front[data-col="${col}"]`);
    if (!box) return;
    box.dataset.guide = "1";
    const lb = box.getAttribute("aria-label") || "";
    if (!lb.endsWith("（ヒント）")) box.setAttribute("aria-label", lb + "（ヒント）");
  }
  // 案内おわり（msg があれば #hint に出す）。やりなおし・面を変えた・クリアは何も言わない
  function endGuide(msg, why) {
    const g = guide;
    if (!g) return;
    guide = null;
    hintTok += 1;
    if (g.thinking && job && job.kind === "hint") {
      dropJob();   // 考えている途中の取りやめ：取りやめた数えを頼み直す（§1.6）
      later(() => { if (!job && countWant() && state && !state.won && phase !== "clear") startCount(true); }, 0);
    }
    g.lit = null;
    markGuide();
    renderTicket();
    if (typeof msg === "string") setHint(msg, true);
    else if (el.hint.textContent === HINT_THINK || el.hint.textContent === HINT_THINK2) setHint("");
    hintDone(g, why || "end");
  }
  // テスト用 hint() の答え（1 回だけ）
  function hintDone(g, why) {
    const f = g && g.resolve;
    if (!f) return;
    g.resolve = null;
    safeCall(() => f({ ok: why === "ok", why, ticket: ticket ? ticket.n : 0 }));
  }
  // まだ けんを使っていない（1 手目が光る前）案内の取りやめ：局面が変わった・カードが開いた・裏に回った（けんは へらない）
  function cancelFirst() {
    if (guide && !guide.paid) endGuide(undefined, "cancel");
  }
  // ヒントのボタン（押す → けんを見直す → 0 枚なら理由、あれば確かめのカード）
  function onTicket() {
    sfx.unlock();
    if (stale || !state || overlay !== null || rescuing) return;
    if (guide) { setHint(HINT_GUIDING); return; }
    if (state.won || phase !== "play") return;
    const t = ticketNow();
    if (!t || t.n < 1) { sfx.play("deny"); setHint(HINT_TICKET_ZERO); return; }
    flush();
    if (overlay !== null || state.won || phase !== "play") return;
    safeCall(() => render.pause());
    showCard(`
      <h2 id="cardTitle">ヒントけんを つかう？</h2>
      <p data-f="p"></p>
      <div class="btns">
        <button class="cta primary" type="button" data-cmd="ticketYes">つかう</button>
        <button class="cta" type="button" data-cmd="close">やめる</button>
      </div>`, { p: `${HINT_STEPS}かい はこぶ ところまで ひかるよ（のこり ${t.n} まい）` }, "ticket");
    cardShownAt = now();
    el.card.querySelectorAll(".btns button").forEach((btn) => btn.setAttribute("aria-disabled", "true"));
    later(unlockCard, CARD_LOCK_MS);
  }
  // ［つかう］：考え始める（けんは 1 手目が光ったときに へらす）。resolve はテスト用
  function beginHint(resolve) {
    const fail = (why) => { if (resolve) safeCall(() => resolve({ ok: false, why, ticket: ticket ? ticket.n : 0 })); return false; };
    if (stale) return fail("stale");
    if (!state || state.won || phase !== "play" || rescuing || overlay !== null) return fail("busy");
    if (guide) { setHint(HINT_GUIDING); return fail("guiding"); }
    const t = ticketNow();
    if (!t || t.n < 1) { sfx.play("deny"); setHint(HINT_TICKET_ZERO); return fail("empty"); }
    guide = { left: HINT_STEPS, cols: [], keys: [], at: 0, lit: null, paid: false, thinking: false, off: false, token: 0, giveup: false, resolve: resolve || null };
    renderTicket();
    hintThink(guide);
    return true;
  }
  // 今の局面から案内を計算する（はじめて・計算し直し。Worker か、使えなければ画面のスレッドで区切って）。
  // 頼み { t: "hint", seq, mk, state, steps, part: true } → 答え { t: "hint", seq, why, plan: [{ c, key, v, x }], key0 }（計画書 §1.6）。
  // 途中の答え { t: "hint", seq, part: true, plan, key0 } は g.part に覚え、5 秒で打ち切ったとき 1 手以上あれば そこまで案内（計画書 amai-hint-10.md §3.3）
  function hintThink(g) {
    if (guide !== g || rescuing) return false;   // もどす先を探している間は計算しない（もどしたあと落ち着いたら計算し直す）
    if (!state || state.won) { endGuide(undefined, "cancel"); return; }
    const token = ++hintTok;
    g.token = token;
    g.thinking = true;
    g.giveup = false;
    g.off = false;
    g.lit = null;
    g.part = null;   // 途中の答え（出来た手まで）。5 秒の打ち切りで使う
    markGuide();
    renderTicket();
    setHint(g.paid ? HINT_THINK2 : HINT_THINK, true);
    const st = state, steps = Math.max(1, g.left);
    const live = () => guide === g && g.token === token && g.thinking;
    const check = () => live() && (g.paid || (overlay === null && !hiddenNow));
    const restartCount = () => later(() => { if (!job && countWant() && state && !state.won && phase !== "clear") startCount(true); }, 0);
    // 取りやめ（ほかの調べに替わった・局面が変わった・5 秒たった・カードが開いた）
    const abort = () => {
      if (!live()) return;
      g.thinking = false;
      if (g.giveup) endGuide(g.paid ? HINT_NOT_FOUND2 : HINT_NOT_FOUND, "notfound");
      else if (!g.paid) endGuide(undefined, "cancel");
      // けんを使ったあとの計算し直しは、次に落ち着いたとき（afterStable）にもう一度。局面が変わらず落ち着いたままなら今
      else later(() => { if (guide === g && !g.thinking && g.lit === null && stable && overlay === null && !hiddenNow && !rescuing && !job) guideStable(); }, 0);   // もどす先を探している間・ほかの調べの間は待つ
      restartCount();
    };
    const finish = (r) => {
      if (!live()) return;
      g.thinking = false;
      const raw = r && r.why === "ok" && Array.isArray(r.plan) ? r.plan : [];
      const plan = [];
      for (const p of raw) { if (!p || !Number.isInteger(p.c) || p.c < 0 || p.c > 3 || typeof p.key !== "string") break; plan.push(p); }
      if (plan.length && typeof r.key0 === "string") {
        g.cols = plan.map((p) => p.c);
        g.keys = [r.key0].concat(plan.map((p) => p.key));
        g.at = 0;
        g.cutNote = !!(r && r.cut);
        if (stable) guideStable();   // 落ち着いていれば今すぐ光らせる（運んでいる途中なら、落ち着いたとき）
      } else if (r && r.why === "zero") {
        // ちょうど 0（予備軍）：ヒントは出さず、今の予備軍のカード（けんは へらない／計算し直しなら案内おわり）
        endGuide(undefined, "zero");
        if (state && !state.won) {
          if (!doomed || !g.paid) doomTold = false;   // 使う前（けんを押した）なら予備軍のカードを出し直す（§1.15 H2）。計算し直しで、もう予備軍と知らせたあとなら出し直さない（「このまま つづける」を選んだ人に くり返さない）
          doomed = true; doomAsk = false; dropDeep();
          if (stable) checkDoom();
        }
      } else {
        endGuide(g.paid ? HINT_NOT_FOUND2 : HINT_NOT_FOUND, "notfound");
      }
      if (countWant() && state && !state.won && phase !== "clear") startCount(true);   // ヒントの間 取りやめた数え（深く数えるのも）を頼み直す（§1.6・§1.14 N15）
    };
    // 途中の答えを覚える（手が増えたときだけ。前に出来た手は変わらない）
    const keepPart = (r) => {
      if (!live() || !r || !Array.isArray(r.plan) || typeof r.key0 !== "string") return;
      if (g.part && g.part.plan.length >= r.plan.length) return;
      g.part = { plan: r.plan, key0: r.key0 };
    };
    later(() => {
      if (!live()) return;
      const p = g.part;
      if (p && p.plan.length >= 1 && check()) {
        // 5 秒で打ち切り：出来た手まで案内する（仕事は黙って止める。取りやめの処理はしない）
        if (job && job.kind === "hint" && job.hintTok === token) dropJob();
        finish({ why: "ok", plan: p.plan, key0: p.key0, cut: p.plan.length < steps });
        return;
      }
      g.giveup = true;
      if (job && job.kind === "hint" && job.hintTok === token) stopJob();
      else abort();
    }, HINT_GIVEUP_MS);
    // 画面のスレッドで区切って回す（Worker が使えないとき・落ちたとき）
    const local = () => {
      if (!live()) return;
      if (typeof L.makeHintPlan !== "function") { finish({ why: "unknown" }); return; }
      const o = { steps, memo: memoNow() };
      if (Number.isInteger(L.HINT_CHILD_LIMIT)) o.childLimit = L.HINT_CHILD_LIMIT;
      if (Number.isInteger(L.HINT_BUDGET)) o.budget = L.HINT_BUDGET;
      const inner = safeCall(() => L.makeHintPlan(st, o), null);
      if (!inner || typeof inner.run !== "function") { finish({ why: "bad" }); return; }
      const searcher = { run: (n) => { const r = inner.run(n); if (r && !r.done) keepPart(r); return r; } };
      startJob({ kind: "hint", hintTok: token, searcher, check, finish, abort });
    };
    if (!cw || typeof L.makeHintPlan !== "function") { local(); return; }
    startJob({ remote: true, kind: "hint", hintTok: token, msg: (tr) => ({ t: "hint", state: packState(st, tr), steps, part: true }), part: keepPart, check, finish, abort, fallback: () => { if (check()) local(); else abort(); } });
  }
  // 落ち着いたとき：計算どおりの局面なら次の手を光らせる。ちがえば計算し直す。残り 0・手が尽きたら おわり。
  // 案内が #hint を受け持ったら true
  function guideStable() {
    const g = guide;
    if (rescuing) return false;   // もどす先を探している間は案内しない（もどす を取り消さない）
    if (!g || !state || state.won || phase !== "play" || isStuckNow()) return false;
    if (g.thinking) { const t = g.paid ? HINT_THINK2 : HINT_THINK; if (el.hint.textContent !== t) setHint(t, true); return true; }
    if (g.lit !== null) { markGuide(); const t = g.note ? HINT_CUT : hintGuideText(g.left); if (el.hint.textContent !== t) setHint(t, true); return true; }
    if (g.left <= 0) { endGuide(HINT_GUIDE_END, "end"); return true; }
    const key = g.keys.length && !g.off ? safeCall(() => L.countKey(state), null) : null;
    if (g.at < g.cols.length && key !== null && key === g.keys[g.at]) {
      if (!g.paid) {
        if (!payTicket()) { endGuide(HINT_TICKET_ZERO, "empty"); return true; }
        g.paid = true;
      }
      g.lit = g.cols[g.at];
      if (g.cutNote) { g.note = true; g.cutNote = false; }   // 打ち切りの一言は 1 回だけ（1 手目が光ったとき）
      markGuide();
      sfx.play("hint");
      setHint(g.note ? HINT_CUT : hintGuideText(g.left), true);
      renderTicket();
      hintDone(g, "ok");
      return true;
    }
    if (g.cols.length && g.at >= g.cols.length && key !== null && key === g.keys[g.cols.length]) {
      // 計算した手が尽きた（予算で計画が縮んだ）：残りがあれば ここから計算し直す（見つからなければ「みつからなかった」）
      if (g.left > 0) { hintThink(g); return true; }
      endGuide(HINT_GUIDE_END, "end");
      return true;
    }
    if (!g.paid) { endGuide(HINT_NOT_FOUND, "notfound"); return true; }   // 1 手目の前に局面がずれた（ふつうは起きない）
    hintThink(g);   // 計算とちがう局面：ここから計算し直す（けんは同じ）
    return true;
  }
  // 箱を押した（案内の手数を数える）。光った箱なら次へ、ちがう箱（運んでいる途中に押した箱も）なら 1 へって、落ち着いたら計算し直す
  function guidePressed(col) {
    const g = guide;
    if (!g) return;
    if (!g.paid) { cancelFirst(); return; }
    const hit = g.lit !== null && g.lit === col;
    g.lit = null;
    g.note = false;
    markGuide();
    g.left -= 1;
    if (hit) g.at += 1;
    if (!hit) g.off = true;   // 計算とちがう手：次に落ち着いたら計算し直す
    // 残りが 0 でも、ここでは終えない（落ち着いたら「ここまで」。途中でクリアしたら そのままクリア。§1.1 の 5）
  }
  // 1手もどす・だいじょうぶな ところまで もどす：残りの手数は へらさず、落ち着いたら計算し直す
  function guideRewound() {
    const g = guide;
    if (!g) return;
    if (!g.paid) { cancelFirst(); return; }
    g.lit = null;
    markGuide();
    g.off = true;
  }

  // ===== 面を始める =====
  // pk：{ id, mirror, repeat }（無い・PICTURE_ORDER に無い絵なら pickPicture で選ぶ）。pr・t：保存の押した手と t（再開）
  // mode：{ challenge: true } なら ちょうせん（わく 2 つ）。{ challenge: true, resume: true, used } は amai.chal の続き（押した手を再生できなければ false を返し、何も始めない）
  function startLevel(lv, pk, pr, t, mode) {
    clearLater();
    runId += 1;
    cancelPending();
    safeCall(() => render.finishAll());
    const n = Number.isSafeInteger(lv) && lv >= 1 ? lv : 1;
    let pk2 = pk && typeof pk.id === "string" && inOrder(pk.id) ? { id: pk.id, mirror: !!pk.mirror, repeat: !!pk.repeat } : null;
    let created, st, prs = [];
    const ch = !!(mode && mode.challenge === true);
    try {
      if (!pk2) pk2 = L.pickPicture(n, readBook());
      created = ch ? L.createLevel(n, pk2, { challenge: true }) : L.createLevel(n, pk2);
      st = created && created.state;
      if (!st) throw new Error("面を作れませんでした");
      if (Array.isArray(pr) && pr.length) {
        const rp = safeCall(() => (ch ? L.replay(n, pk2, pr, t, { challenge: true }) : L.replay(n, pk2, pr, t)), null);
        if (rp && rp.ok && rp.state) { st = rp.state; prs = pr.map((m) => [m[0], m[1]]); }
        else if (ch && mode.resume === true) return false;   // ちょうせんの続きが再生できない：呼んだ側が amai.chal を消して ふつうの続きへ
      }
    } catch (e) {
      console.error("あまいものあつめ: 面を始められませんでした", e);
      setHint("よみこみに しっぱいしました。ひらきなおしてね", true);
      return false;
    }
    level = n;
    pick = pk2;
    chal = ch;
    el.playView.dataset.mode = chal ? "chal" : "normal";
    info = created.info || null;
    boxBase = boxesNow(created.state);   // 途中から再開した面も、作った面の最初の局面から（棒の長さの元）
    // 絵がまだ無い面（予備 2 のりんごで作った面）は、作った局面の絵の名前を出す
    picture = safeCall(() => L.pictureById(pick.id, pick.mirror), null) || safeCall(() => L.pictureById(st.picture, st.mirror), null);
    state = st;
    presses = prs;
    noUndo = prs.length === 0 ? true : null;   // 途中から再開した面は、もどしたか分からないので出さない
    custom = null;
    customHist = [];
    trial = false;
    hist = prs.length === 0 ? [] : null;   // 途中から再開した面は、使うときに replayStates で作る
    endGuide(undefined, "cancel");   // 面を始めた：案内おわり（何も言わない。案内は保存しない）
    dropJob(); rescuing = false; doomed = false; doomTold = false; doomAsk = false; chalUsed = false;
    if (ch && mode.used === true) chalUsed = true;   // ちょうせんの続き：もどした印も戻す（金の花輪を付けない）
    resumeNote = ch && mode.resume === true ? `ちょうせんの つづきから${chalUsed ? "・もどしたので きんの わは つかないよ" : ""}` : "";   // 続きだけ 1 回（v84 レビュー L-2）
    if (!ch) removeKey(KEY_CHAL);   // ふつうの面を始めた：ちょうせんの途中は消す（ちょうせんをやめた）
    stable = false;
    sinceSave = 0;
    acc = 0;
    lastClear = null;
    ticketNow();   // 面を始めるとき：けんの見直し
    safeCall(() => render.build(state, picture));
    hud();
    setPhase("play");
    if (state.won) { onWon(true); return true; }   // 最後まで運んだ所で閉じていた：クリアから続ける
    save();
    setHint(chal ? hintChal() : presses.length === 0 && level <= 2 ? HINT_FIRST : "");
    startCount();
    if (safeCall(() => L.isStable(state), false)) { stable = true; afterStable(); }
    else softHint();
    // 「うごきを へらす」設定ではありんこを描かない（契約 §3.8）。何も出ないので、1 回だけ理由を知らせる。
    // runId を進めた後・面を始められると決まった後に予約する（前に置くと later の中で必ず取りやめになっていた。v84 レビュー L-4）
    if (calm && !calmTold) { calmTold = true; later(() => setHint(HINT_CALM, true), 400); }
    kick();
    return true;
  }

  // ===== 箱を押す =====
  function denyHint(o) {
    if (!o) return "";
    if (o.reason === "full") return "わくが いっぱいだよ";
    if (o.reason === "empty") return "その れつには もう はこが ないよ";
    if (o.reason === "frozen") {
      const b = state && state.cols && state.cols[o.col] ? state.cols[o.col][0] : null;
      const k = b ? Math.max(1, (Number(b.ice) || 0) - (Number(state.presses) || 0)) : 1;
      return `こおって いるよ。ほかを あと ${k} かい おしてね`;
    }
    return "";
  }
  function onPress(col, via) {
    if (!state || overlay !== null || hiddenNow || stale || rescuing) return null;
    if (phase === "clear" || state.won) return "invalid";
    const res = safeCall(() => L.press(state, col), null);
    const o = res && res.outcome;
    if (!o) return null;
    if (o.kind !== "press") {
      safeCall(() => render.deny(col, o.reason));
      sfx.play("deny");
      const h = denyHint(o);
      if (h) setHint(h);
      return o.kind || "invalid";
    }
    cancelPending();   // うごかせないの待ちは取りやめ（局面が変わった）
    resumeNote = "";
    if (custom) customHist.push(state);
    else if (hist) hist.push(state);
    doomAsk = true;
    presses.push([Number(state.t) || 0, col]);
    state = res.state;
    stable = false;
    guidePressed(col);   // ヒントの案内：光った箱なら次へ、ちがう箱なら残りの手数を 1 へらす（§1.4）
    if (phase === "stuck") setPhase("play");
    save();
    hud();
    startCount();
    sfx.play("place");
    safeCall(() => render.place(o, state));
    const opened = Array.isArray(o.opened) && o.opened.length > 0;
    const thawed = Array.isArray(o.thawed) && o.thawed.length > 0;
    if (opened) sfx.play("open");
    if (thawed) sfx.play("thaw");
    setHint(opened ? HINT_OPEN : thawed ? HINT_THAW : "");
    softHint();
    if (via === "key" && input) input.focusCol(col);
    kick();
    return "press";
  }

  // ===== 1手もどす・やりなおし =====
  function undo() {
    if (overlay !== null || !state || state.won || phase === "clear" || rescuing) return false;
    if (!presses.length) return false;
    cancelPending();   // 先に うごかせないの待ちを取りやめる（flush がその続きでカードを出さないように）
    resumeNote = "";
    flush();
    if (state.won || overlay !== null) return false;
    const last = presses[presses.length - 1];
    let st = null;
    if (custom) st = customHist[customHist.length - 1] || null;
    else {
      const rest = presses.slice(0, -1);
      const rp = safeCall(() => (chal ? L.replay(level, pick, rest, last[0], { challenge: true }) : L.replay(level, pick, rest, last[0])), null);
      st = rp && rp.ok && rp.state ? rp.state : null;
    }
    if (!st) { console.error("あまいものあつめ: 1手もどせませんでした"); return false; }
    presses.pop();
    if (custom) customHist.pop();
    else if (hist) hist.pop();
    doomed = false; doomTold = false; doomAsk = false;
    guideRewound();   // ヒントの案内：残りの手数は へらさず、落ち着いたら計算し直す（§1.4）
    const firstLost = chal && !chalUsed;   // ちょうせんで はじめて もどした：金の花輪が付かないことを 1 回だけ知らせる
    if (chal) chalUsed = true;   // ちょうせんで 1手もどすを使った面は、金の花輪を付けない（§0.11）
    if (noUndo === true) noUndo = false;
    state = st;
    stable = false;
    safeCall(() => render.update(state));
    save();
    hud();
    sfx.play("undo");
    setPhase("play");
    setHint("");
    startCount();
    if (safeCall(() => L.isStable(state), false)) { stable = true; afterStable(); }
    else softHint();
    if (firstLost) setHint(HINT_CHAL_LOST);
    kick();
    return true;
  }
  function askRestart(from) {
    if (!state || phase === "clear" || rescuing) return;
    if (overlay !== null && overlay !== "stuck") return;
    if (!presses.length) return;
    const before = overlay;
    flush();
    if (overlay !== before) return;   // 待っていた続きがクリア・うごかせないのカードを出した：その上に重ねない
    confirmFrom = from === "stuck" ? "stuck" : "play";
    safeCall(() => render.pause());
    showCard(`
      <h2 id="cardTitle">さいしょから やりなおす？</h2>
      <p>この めんの はじめに もどるよ</p>
      <div class="btns">
        <button class="cta primary" type="button" data-cmd="restartYes">やりなおす</button>
        <button class="cta" type="button" data-cmd="close">やめる</button>
      </div>`, {}, "confirm");
  }
  function doRestart() {
    hideOverlay();
    if (custom) {
      const base = custom;
      clearLater(); runId += 1; cancelPending(); safeCall(() => render.finishAll());
      state = base; presses = []; customHist = []; stable = false;
      endGuide(undefined, "cancel");
      dropJob(); rescuing = false; doomed = false; doomTold = false; doomAsk = false; chalUsed = false;
      safeCall(() => render.build(state, picture));
      hud(); setPhase("play"); setHint("");
      startCount();
      if (safeCall(() => L.isStable(state), false)) { stable = true; afterStable(); }
      kick();
      return;
    }
    startLevel(level, pick, [], 0, chal ? { challenge: true } : null);   // ちょうせんの やりなおしは もどしの回数も戻る
    sfx.play("start");
  }

  // ===== はやく =====
  function toggleFast() {
    fast = !fast;
    acc = 0;
    writeKey(KEY_FAST, fast ? "1" : "0");
    safeCall(() => render.setFast(fast));
    renderTools();
  }

  // ===== クリア =====
  // 記録（best・book・次の面の save）はその場で先に書く（演出の途中で閉じても残す。いろびん IB-22）
  function onWon(restored) {
    stable = true;
    cancelPending();
    setPhase("clear");
    countSeq += 1; dropDeep(); countRes = null; renderPaths();   // クリア：とける みち は出さない
    endGuide(undefined, guide && guide.paid ? "end" : "cancel");   // クリア：案内おわり（ヒントの言葉は出さない）
    if (job && !rescuing) dropJob();   // クリアしたら要らない数えを回さない（技術レビュー 低）
    const id = state.picture || pick.id;
    let count = 1, got = 0, nextPick = null, improved = false;
    const next = level < Number.MAX_SAFE_INTEGER ? level + 1 : level;
    const clean = !custom && !chal && !restored && noUndo === true;
    const gold = !custom && chal;
    if (gold) {
      // ちょうせんの クリア：amai.gold に入れ、ずかんの回数を 1 増やす。ベスト・amai.clean・途中の保存（amai.save）は書かない
      // （ちょうせんは クリアしたことのある面だけなのでベストは変わらない。amai.save は ふつう の続きのまま）
      // 1手もどす・だいじょうぶな ところまで もどすを使った ちょうせんは、金の花輪を付けない（ずかんの回数は増やす。2026-11-10。約束 §0.11）
      const rg = chalUsed ? null : safeCall(() => L.addGold(readKey(KEY_GOLD), id), null);
      if (typeof rg === "string") writeKey(KEY_GOLD, rg);
      removeKey(KEY_CHAL);   // ちょうせんの途中の保存は クリアで消す（開き直すと ふつうの続き）
      const raw = safeCall(() => L.addToBook(readKey(KEY_BOOK), id), null);
      if (typeof raw === "string") writeKey(KEY_BOOK, raw);
      const book = safeCall(() => L.validateBook(raw), null) || readBook();
      count = book && book.got && Number(book.got[id]) > 0 ? Number(book.got[id]) : 1;
      got = safeCall(() => L.bookCount(raw), 0) || 0;
      nextPick = safeCall(() => L.pickPicture(next, book), null);
    } else if (!custom) {
      // テストの局面（setState）では amai.best・amai.book・amai.clean を書かない
      syncBest();
      const r = safeCall(() => L.recordBest(best, level), null) || { best, improved: false };
      improved = !!r.improved;
      best = r.best;
      writeKey(KEY_BEST, String(best));
      if (clean && typeof L.addClean === "function") {
        const rc = safeCall(() => L.addClean(readKey(KEY_CLEAN), id), null);
        if (typeof rc === "string") writeKey(KEY_CLEAN, rc);
      }
      const raw = safeCall(() => L.addToBook(readKey(KEY_BOOK), id), null);
      if (typeof raw === "string") writeKey(KEY_BOOK, raw);
      const book = safeCall(() => L.validateBook(raw), null) || readBook();
      count = book && book.got && Number(book.got[id]) > 0 ? Number(book.got[id]) : 1;
      got = safeCall(() => L.bookCount(raw), 0) || 0;
      nextPick = safeCall(() => L.pickPicture(next, book), null);
      if (nextPick) safeCall(() => writeKey(KEY_SAVE, L.makeSave(next, nextPick, [], 0)), false);
    } else {
      got = bookCountNow();
    }
    // クリアのカードから ちょうせんへ（2026-11-10。約束 §0.11）：ふつうのクリアは［この めんを ちょうせん］、ちょうせんのクリアは［つぎも ちょうせん］
    const chalThis = !custom && !chal && canChallenge(level);
    const nextChal = gold ? nextChalLevel(level) : 0;
    const resume = gold ? normalResume() : null;   // ちょうせんのクリアの［つぎの めんへ］は ふつうの続き（無ければ今までどおり 次の面）
    lastClear = { trial: !!(custom && trial), resume, level, id, name: picture && picture.name ? picture.name : "", mirror: !!pick.mirror, repeat: !!pick.repeat, count, got, improved, next, nextPick, restored: !!restored, clean, gold, goldLost: !!(gold && chalUsed), chalThis, nextChal, cleanToo: !!(gold && typeof L.hasClean === "function" && safeCall(() => L.hasClean(readKey(KEY_CLEAN), id), false)) };
    renderTools();
    setHint(`${level} めん クリア！`, true);
    sfx.play("clear");
    // ありんこが全部巣に入るのを待つ → 完成した絵 → カード
    waitAnts(() => {
      const p = setPending(() => showClearCard());
      Promise.resolve(safeCall(() => render.celebrate(picture), null)).then(() => p.run(), () => p.run());
    });
  }
  function showClearCard(o) {
    const again = !!(o && o.again);
    const c = lastClear || { level, name: "", count: 1, got: 0, repeat: false, improved: false };
    const total = ORDER.length;
    const nextLabel = c.trial ? "ふつうの つづきへ" : c.gold && c.resume ? `ふつうの つづき（${c.resume.level} めん）` : "つぎの めんへ";
    const countText = c.repeat ? `はんたいむき・${c.count} かいめ` : c.count > 1 ? `${c.count} かいめ` : "ずかんに はいったよ";
    showCard(`
      <h2 id="cardTitle" data-f="h"></h2>
      <div class="clearpic"></div>
      <p class="picname" data-f="n"></p>${c.gold ? `\n      <p class="clean gold">${c.cleanToo ? '<span class="wreath inline" aria-hidden="true"></span>' : ""}${c.goldLost ? "" : '<span class="wreath inline gold" aria-hidden="true"></span>'}<span data-f="o"></span></p>${c.goldLost ? '\n      <p class="note lost" data-f="l"></p>' : ""}` : c.clean ? '\n      <p class="clean" data-f="k"></p>' : ""}
      <p data-f="c"></p>
      <p class="count" data-f="g"></p>
      <div class="btns">
        <p class="share-note" aria-live="polite"></p>${c.nextChal ? `
        <button class="cta primary" type="button" data-cmd="chalNext">つぎも ちょうせん</button>` : `
        <button class="cta primary" type="button" data-cmd="next">${nextLabel}</button>`}
        <button class="cta half" type="button" data-cmd="book">ずかん</button>
        <button class="cta half" type="button" data-cmd="menu">メニューへ</button>${c.nextChal ? `
        <button class="cta half two" type="button" data-cmd="next">${nextLabel}</button>` : c.chalThis ? `
        <button class="cta chal half two" type="button" data-cmd="chalThis">この めんを ちょうせん</button>` : ""}
        <button class="cta share${c.nextChal || c.chalThis ? " half two" : ""}" type="button" data-cmd="share">ともだちに おくる</button>
      </div>`, { h: `${c.level} めん クリア！`, n: c.name, k: "1手もどし なし！", o: "ちょうせん クリア！", l: "もどしたので きんの わは つかないよ", c: countText, g: total ? `ずかん ${c.got} / ${total}` : "" }, "clear");
    sharing = false;   // 送る画面の返事が来ない端末でも、次のカードでは押せるように戻す
    const box = el.card.querySelector(".clearpic");
    if (box && picture) box.appendChild(pictureCanvas(picture, 120, { mono: false, marks: false }));
    if (lastClear) safeCall(() => prepareShareFile(lastClear));
    if (again) {
      const bk = el.card.querySelector('button[data-cmd="book"]');
      if (bk) { try { bk.focus({ preventScroll: true }); } catch (e) { bk.focus(); } }
      return;
    }
    cardShownAt = now();
    el.card.querySelectorAll(".btns button").forEach((btn) => btn.setAttribute("aria-disabled", "true"));
    later(unlockCard, CARD_LOCK_MS);
    if (c.improved && !c.restored) later(() => sfx.play("best"), 450);
  }
  const unlockCard = () => el.card.querySelectorAll(".btns button[aria-disabled]").forEach((btn) => btn.removeAttribute("aria-disabled"));
  // ふつうの続き（amai.save）。読めて面が正しければ { level, pick, presses, t }（絵の目印が合わないときは押した手を使わず同じ面の最初から。起動と同じ決め）。無ければ null
  function normalResume() {
    const sv = safeCall(() => L.validateSave(readKey(KEY_SAVE)), null);
    if (!sv || !Number.isSafeInteger(sv.level) || sv.level < 1) return null;
    const known = !!(sv.pick && inOrder(sv.pick.id));
    const fits = known && !!safeCall(() => L.saveFits(sv), false);
    return { level: sv.level, pick: known ? sv.pick : null, presses: fits ? sv.presses : [], t: fits ? sv.t : 0 };
  }
  function goNext() {
    sfx.unlock();
    const c = lastClear;
    hideOverlay();
    // ?debug=1 の［その面で あそぶ］の面をクリアした：保存どおりの続き（起動と同じ決め）へ戻る（記録は書いていない）
    if (c && c.trial) {
      setHint("つぎの えを つくっているよ");
      requestAnimationFrame(() => { startSaved(); sfx.play("start"); });
      return;
    }
    // ちょうせんでクリアしたカードの［つぎの めんへ］は ふつうの続き（amai.save）から（約束 §0.12 の 7。ユーザーが選んだ「ちょうせんをやめたら ふつうの続きへ戻る」）
    if (c && c.gold && c.resume) {
      const rs = c.resume;
      setHint("つぎの えを つくっているよ");
      requestAnimationFrame(() => {
        startLevel(rs.level, rs.pick, rs.presses, rs.t);
        sfx.play("start");
      });
      return;
    }
    const next = c ? c.next : level + 1;
    // 絵が大きい面は作るのに時間がかかる（実機で最大 1 秒ほど）。先に一言を出し、1 フレーム後に作る（v53 の技術レビュー T-5）
    setHint("つぎの えを つくっているよ");
    requestAnimationFrame(() => {
      startLevel(next, c && c.nextPick ? c.nextPick : null, [], 0);
      sfx.play("start");
    });
  }
  function goMenu() {
    clearLater();
    save();
    location.href = "../../";
  }

  // ===== うごかせない =====
  function showStuckCard() {
    safeCall(() => render.pause());
    // 手詰まりの理由：わくの箱が待っている色（ふちにまだ出ていない色）を名前で言う。盤面は隠さない（下に出す小さなカード）
    const names = [];
    const slots = state && Array.isArray(state.slots) ? state.slots : [];
    for (const b of slots) {
      if (!b || names.includes(colorName(b.color))) continue;
      if (!(safeCall(() => L.edgeCells(state, b.color), []) || []).length) names.push(colorName(b.color));
    }
    const why = names.length ? `${names.join("と ")}は まだ ふちに ないよ。そとの いろを さきに はこぶと みちが あくよ。` : "わくが いっぱいだよ。";
    showCard(`
      <h2 id="cardTitle">うごかせないよ</h2>
      <p>${why}したの ボタンを えらんでね。</p>
      <div class="btns">${presses.length ? `
        <button class="cta primary" type="button" data-cmd="rewindYes">だいじょうぶな ところまで もどす</button>` : ""}
        <button class="cta${presses.length ? "" : " primary"} half" type="button" data-cmd="undo">1手もどす</button>
        <button class="cta half" type="button" data-cmd="restart">やりなおし</button>
      </div>`, {}, "stuck");
    cardShownAt = now();
    el.card.querySelectorAll(".btns button").forEach((btn) => btn.setAttribute("aria-disabled", "true"));
    later(unlockCard, CARD_LOCK_MS);
  }

  // ===== 絵を小さな canvas に（遊び方・クリア・ずかん） =====
  // 描いた絵は覚えておく（同じ絵・反転・影・大きさ・印を 2 回目に開いたときは、描き直さずに中身を写す）。上限を超えたら古いものから捨てる
  const PIC_CACHE_MAX = 240;
  const picCache = new Map();
  // 絵（id と左右反転で 1 つに決まる cells の配列）ごとの番号。同じ絵なら同じ番号、反転した絵は別の番号
  const picSerial = new WeakMap();
  let picSerialN = 0;
  function serialOf(p) {
    const c = p && p.cells;
    if (!c || typeof c !== "object") return 0;
    if (!picSerial.has(c)) picSerial.set(c, ++picSerialN);
    return picSerial.get(c);
  }
  const PAINT_BATCH = 12;   // IntersectionObserver が無いとき、1 コマに描く枚数
  function paintCanvas(cv, p, cell, opt) {
    try {
      const ctx = cv.getContext("2d");
      if (!ctx || typeof R.drawPicture !== "function") return;
      const o = opt || {};
      const key = [serialOf(p), cell, o.mono ? 1 : 0, o.marks === false ? 0 : 1, cv.width, cv.height].join("|");
      const hit = serialOf(p) ? picCache.get(key) : null;
      if (hit) { ctx.drawImage(hit, 0, 0); picCache.delete(key); picCache.set(key, hit); return; }   // 使ったものを一番新しくする
      R.drawPicture(ctx, p, Object.assign({ cell }, o));
      if (serialOf(p)) {
        const copy = document.createElement("canvas");
        copy.width = cv.width; copy.height = cv.height;
        const cc = copy.getContext("2d");
        if (cc) {
          cc.drawImage(cv, 0, 0);
          picCache.set(key, copy);
          while (picCache.size > PIC_CACHE_MAX) picCache.delete(picCache.keys().next().value);
        }
      }
    } catch (e) { /* 絵が描けなくても続ける */ }
  }
  // defer: true のときは、大きさだけ決めた空の canvas を返す（絵は paintLazy が見えてきた順に描く。大きさは描いても変わらないのでレイアウトが動かない）
  const lazyJobs = new WeakMap();
  function pictureCanvas(p, size, opt, defer) {
    const cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    const W = Math.max(1, Number(p && p.W) || 1), H = Math.max(1, Number(p && p.H) || 1);
    const dpr = Math.min(2, Math.max(1, Number(window.devicePixelRatio) || 1));
    const cell = Math.max(1, Math.floor((size * dpr) / Math.max(W, H)));
    cv.width = W * cell;
    cv.height = H * cell;
    cv.style.width = Math.round((W * cell) / dpr) + "px";
    cv.style.height = Math.round((H * cell) / dpr) + "px";
    if (defer) { cv.dataset.lazy = "1"; lazyJobs.set(cv, () => paintCanvas(cv, p, cell, opt)); }
    else paintCanvas(cv, p, cell, opt);
    return cv;
  }
  let lazyObs = null, lazyToken = 0;
  function runLazy(cv) {
    const job = lazyJobs.get(cv);
    if (!job) return;
    lazyJobs.delete(cv);
    job();
    cv.dataset.lazy = "0";
  }
  // 一覧の空の canvas を、見えてきた順（1 画面ぶん先まで）に描く。IntersectionObserver が無いときは 12 枚ずつ requestAnimationFrame で
  function paintLazy(list) {
    if (lazyObs) { lazyObs.disconnect(); lazyObs = null; }
    const token = ++lazyToken;
    const cvs = [...list.querySelectorAll('canvas[data-lazy="1"]')];
    if (!cvs.length) return;
    if (typeof IntersectionObserver === "function") {
      try {
        // 一覧はスクロールするカードの中：root を そのスクロール枠にしないと rootMargin が効かない（見つからなければ画面全体のまま）
        let root = null;
        for (let n = list.parentElement; n && n !== document.body; n = n.parentElement) {
          if (/auto|scroll/.test(getComputedStyle(n).overflowY)) { root = n; break; }
        }
        const opt = { rootMargin: `${Math.max(200, window.innerHeight || 600)}px 0px` };
        if (root) opt.root = root;
        const obs = new IntersectionObserver((entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            obs.unobserve(e.target);
            runLazy(e.target);
          }
        }, opt);
        lazyObs = obs;
        cvs.forEach((c) => obs.observe(c));
        return;
      } catch (e) { /* 下の分けて描くへ */ }
    }
    let i = 0;
    const step = () => {
      if (token !== lazyToken) return;
      for (let k = 0; k < PAINT_BATCH && i < cvs.length; k++, i++) if (cvs[i].isConnected) runLazy(cvs[i]);
      if (i < cvs.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ===== 遊び方 =====
  function showHelp() {
    if (overlay !== null || rescuing) return;   // ほかのカードの上には重ねない
    flush();
    if (overlay !== null) return;   // 待っていた続きがクリア・うごかせないのカードを出した：その上に重ねない
    safeCall(() => render.pause());
    showCard(`
      <h2 id="cardTitle">あそびかた</h2>
      <div class="sample"></div>
      <ol class="rules">
        <li>てまえの はこを おすと、<b>わく</b>（したの ${chal ? 2 : 3}つの しかく）に はいって ありんこが でてくるよ。</li>
        <li>はこべるのは <b>おなじ いろ</b>で、<b>ふち</b>（えの そとがわ）に ある おさとうだけ。</li>
        <li><b>なかの いろ</b>は、そとの いろを さきに はこんで <b>みちを あけて</b> ね。</li>
        <li>えの したの <b>とける みち</b> は、ここから クリアできる やりかたの かず。たくさん あるときは ぼうで みせるよ。みじかく なるのは ふつうだよ。</li>
        <li>うごけなくなったら<span style="white-space:nowrap">『1手もどす』</span>。こまったら『ヒント』。ヒントけんは まいあさ 1まい（3まいまで）。${HINT_STEPS}かい はこぶ ところまで ひかるよ。なんども やりなおして いいよ。えを ぜんぶ はこぶと <b>ずかん</b>に はいるよ。${chal ? "ちょうせんで もどすと きんの わは つかないよ。" : ""}</li>
      </ol>
      <div class="btns"><button class="cta primary" type="button" data-cmd="close">わかった</button></div>`, {}, "help");
    const box = el.card.querySelector(".sample");
    if (box && picture) {
      const cv = pictureCanvas(picture, 72, { mono: false, marks: true });
      cv.style.width = ""; cv.style.height = "";   // 大きさは CSS（SE は小さく）
      cv.style.objectFit = "contain";
      box.appendChild(cv);
    }
  }

  // ===== ずかん =====
  function showBook(from) {
    if (rescuing || (overlay !== null && overlay !== "clear")) return;
    bookFrom = from === "clear" ? "clear" : "play";
    if (overlay === null) {
      flush();
      if (overlay !== null) return;   // 待っていた続きがクリア・うごかせないのカードを出した：その上に重ねない
      safeCall(() => render.pause());
    }
    const book = readBook();   // いつも保存から読む（メモリの値を出さない）
    const got = bookCountNow();
    const rawClean = readKey(KEY_CLEAN);
    const isClean = (id) => typeof L.hasClean === "function" && !!safeCall(() => L.hasClean(rawClean, id), false);
    const rawGold = readKey(KEY_GOLD);
    const isGold = (id) => typeof L.hasGold === "function" && !!safeCall(() => L.hasGold(rawGold, id), false);
    showCard(`
      <div class="bookhead">
        <h2 id="cardTitle">ずかん</h2>
        <p class="got"><span data-f="g"></span><span class="rest" data-f="r"></span></p>
        <button class="primary" type="button" data-cmd="close">とじる</button>
      </div>
      <p class="selnote wnote"><span class="wreath inline" aria-hidden="true"></span><span data-f="w"></span></p>
      <p class="selnote wnote gnote"><span class="wreath inline gold" aria-hidden="true"></span><span data-f="o"></span></p>
      <ul class="book"></ul>`, { w: "＝ 1手もどし なしで クリア", o: "きんの わ ＝ ちょうせん クリア", g: `${got} / ${ORDER.length}`, r: got < ORDER.length ? `あと ${ORDER.length - got} まい` : "ぜんぶ そろったよ" }, "book");
    const ul = el.card.querySelector("ul.book");
    if (!ul) return;
    for (const item of ORDER) {
      const id = item && item.id;
      const p = safeCall(() => L.pictureById(id, false), null);
      const n = book.got && Number.isSafeInteger(book.got[id]) && book.got[id] > 0 ? book.got[id] : 0;
      const li = document.createElement("li");
      li.dataset.id = String(id);
      li.dataset.got = n > 0 ? "1" : "0";
      if (p) li.appendChild(pictureCanvas(p, 64, { mono: n === 0, marks: false }, true));
      const nm = document.createElement("span"); nm.className = "nm"; const nmText = n > 0 && p ? String(p.name) : "？？？";
      nmText.split(/(\s+)/).forEach((part) => {   // 名前は言葉ごと（空白で区切る）に折り返す。言葉の途中では切らない
        if (part === "") return;
        if (/^\s+$/.test(part)) { nm.appendChild(document.createTextNode(part)); return; }
        const w = document.createElement("span"); w.className = "w"; w.textContent = part; nm.appendChild(w);
      });
      // 花輪：1 回でも 1手もどし なしで クリアした絵はふつうの花輪、ちょうせんで クリアした絵は金の花輪。両方なら 1 つずつ並べる（左＝ふつう・右＝金。読み上げは .sr）
      const gold = !!(n > 0 && p && isGold(id));
      const clean = !!(n > 0 && p && isClean(id));
      if (gold || clean) { const sr = document.createElement("span"); sr.className = "sr"; sr.textContent = gold && clean ? "（1手もどし なし・ちょうせん クリア）" : gold ? "（ちょうせん クリア）" : "（1手もどし なし）"; nm.appendChild(sr); }
      li.appendChild(nm);
      if (gold && clean) li.classList.add("pair");
      if (clean) { li.dataset.clean = "1"; li.appendChild(wreath()); }
      if (gold) { li.dataset.gold = "1"; li.appendChild(wreath(true)); }
      if (n > 0) { const cnt = document.createElement("span"); cnt.className = "cnt"; cnt.textContent = `${n} かい`; li.appendChild(cnt); }
      const season = p && SEASON_WORD[p.season];
      if (season) { const s = document.createElement("span"); s.className = "season"; s.dataset.season = p.season; s.textContent = season; li.appendChild(s); }
      ul.appendChild(li);
    }
    paintLazy(ul);
  }

  // ===== 花輪（1手もどし なしで クリアした印。面えらびとずかん。形は 20×20 マスのドット絵の輪＝色だけに頼らない） =====
  // WREATH_ROWS の文字（p ピンク・y きいろ・w しろ・g 葉・l 明るい葉・o オレンジ）を、色の表で塗る。表を変えれば別の色の花輪（金など）を作れる
  const WREATH_ROWS = [
    "....................",
    ".........ppp........",
    ".......lppypp.......",
    ".....glgpyyypgg.....",
    "..yyylggppyppglwww..",
    ".yyoyyg..ppp.lwwyww.",
    ".yoooy........wyyyw.",
    ".yyoyy........wwyww.",
    "..yyy..........www..",
    "..gl............gg..",
    "..lg............gl..",
    "..www..........yyy..",
    ".wwyww........yyoyy.",
    ".wyyyw........yoooy.",
    ".wwywwg......lyyoyy.",
    "..wwwglggppplggyyy..",
    ".....lggppyppgl.....",
    ".......lpyyyp.......",
    "........ppypp.......",
    ".........ppp........"
  ];
  const WREATH_PALETTE = { p: "#F29BC2", y: "#F2D13A", w: "#F5F2EA", g: "#3E9E4F", l: "#7DCB6B", o: "#F28C28" };
  function wreathUri(palette) {
    const paths = {};
    WREATH_ROWS.forEach((row, y) => {
      for (let x = 0; x < row.length;) {
        const ch = row[x];
        let e = x; while (e < row.length && row[e] === ch) e++;
        if (palette[ch]) (paths[ch] = paths[ch] || []).push("M" + x + " " + y + "h" + (e - x) + "v1h-" + (e - x) + "z");
        x = e;
      }
    });
    let svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' shape-rendering='crispEdges'>";
    for (const ch in paths) svg += "<path fill='" + palette[ch] + "' d='" + paths[ch].join("") + "'/>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg + "</svg>") + '")';
  }
  // 金の花輪（ちょうせんで クリアした印）：同じ形を、金・きいろ・しろの表で塗る（葉も金に）
  const WREATH_GOLD = { p: "#E0A526", y: "#F7E27A", w: "#FFF8E6", g: "#A8780F", l: "#E3BC3C", o: "#C27F0C" };
  safeCall(() => document.documentElement.style.setProperty("--wreath-img", wreathUri(WREATH_PALETTE)));
  safeCall(() => document.documentElement.style.setProperty("--wreath-gold-img", wreathUri(WREATH_GOLD)));
  function wreath(gold) {
    const w = document.createElement("span");
    w.className = gold ? "wreath gold" : "wreath";
    w.setAttribute("aria-hidden", "true");
    return w;
  }

  // ===== 面えらび（計画書 docs/plans/amai-select.md §1。契約 §3.5） =====
  // 選べるのは 1〜ベスト＋1 面（L.levelChoices）。一覧は 1〜350 面（その先は鍵つき）。ベスト＋1 が 351 面より先なら「つづき」を 1 つ
  const choices = () => safeCall(() => L.levelChoices(best), null) || { top: 1, list: Math.min(Number(L.BASE_PICTURES) || 350, ORDER.length || 1), open: 1, more: 0 };
  function showSelect() {
    if (overlay !== null || rescuing) return;
    flush();
    if (overlay !== null) return;   // 待っていた続きがクリア・うごかせないのカードを出した：その上に重ねない
    syncBest();
    safeCall(() => render.pause());
    const ch = choices();
    const book = readBook();
    const rawClean = readKey(KEY_CLEAN);
    const isClean = (id) => typeof L.hasClean === "function" && !!safeCall(() => L.hasClean(rawClean, id), false);
    const rawGold = readKey(KEY_GOLD);
    const isGold = (id) => typeof L.hasGold === "function" && !!safeCall(() => L.hasGold(rawGold, id), false);
    showCard(`
      <div class="bookhead">
        <h2 id="cardTitle">めんを えらぶ</h2>
        <button class="primary" type="button" data-cmd="close">とじる</button>
      </div>
      <p class="selnote"><span class="best" data-f="g"></span><span data-f="n"></span></p>
      <p class="selnote wnote"><span class="wreath inline" aria-hidden="true"></span><span data-f="w"></span></p>
      <p class="selnote wnote gnote"><span class="wreath inline gold" aria-hidden="true"></span><span data-f="o"></span></p>
      <ul class="levels"></ul>`, { g: best > 0 ? `ここまで ${best} めん。` : "", n: "あそんだ めんと、つぎの めんを えらべるよ", w: "＝ 1手もどし なしで クリア", o: "きんの わ ＝ ちょうせん クリア（クリアした めんで あそべるよ）" }, "select");
    const ul = el.card.querySelector("ul.levels");
    if (!ul) return;
    const item = (n, opt) => {
      const li = document.createElement("li");
      li.dataset.level = String(n);
      const open = n <= ch.top;
      li.dataset.open = open ? "1" : "0";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.cmd = "level";
      btn.dataset.level = String(n);
      let label = `${n} めん`;
      if (opt && opt.more) { li.classList.add("more"); const t = document.createElement("span"); t.className = "lb"; t.textContent = "つづき"; btn.appendChild(t); label = `つづき ${n} めん`; }
      if (open && !(opt && opt.more)) {
        const pk = safeCall(() => L.pickPicture(n, book), null);
        const p = pk ? safeCall(() => L.pictureById(pk.id, false), null) : null;
        const got = !!(p && book.got && Number.isSafeInteger(book.got[p.id]) && book.got[p.id] > 0);
        if (p) { const cv = pictureCanvas(p, 48, { mono: !got, marks: false }, true); cv.style.width = ""; cv.style.height = ""; btn.appendChild(cv); }   // 大きさは CSS（48×36 に収める）
        if (p && got) li.dataset.got = "1";   // クリアしたことのある面：ちょうせんも選べる
        const wClean = !!(p && got && isClean(p.id));   // 両方なら 1 つずつ並べる（左＝ふつう・右＝金）
        let wGold = false;
        if (wClean) { li.dataset.clean = "1"; btn.appendChild(wreath()); }
        if (p && got && isGold(p.id)) { wGold = true; li.dataset.gold = "1"; btn.appendChild(wreath(true)); }
        if (wGold && wClean) li.classList.add("pair");
        if (wGold || wClean) label += wGold && wClean ? "（1手もどし なし・ちょうせん クリア）" : wGold ? "（ちょうせん クリア）" : "（1手もどし なし）";
      } else if (!open) {
        const q = document.createElement("span"); q.className = "q"; q.textContent = "？"; q.setAttribute("aria-hidden", "true"); btn.appendChild(q);
        btn.disabled = true;
        label += "（まだ）";
      }
      const no = document.createElement("span"); no.className = "no"; no.textContent = opt && opt.more ? `${n} めん` : String(n); btn.appendChild(no);
      btn.setAttribute("aria-label", label);
      if (n === level) {
        li.dataset.current = "1"; btn.setAttribute("aria-current", "true");
        const now_ = document.createElement("span"); now_.className = "here"; now_.textContent = "いま"; btn.appendChild(now_);   // 色だけに頼らない（E-4）
        label += "（いま）";
      }
      li.appendChild(btn);
      return li;
    };
    if (ch.more) ul.appendChild(item(ch.more, { more: true }));
    for (let n = 1; n <= ch.list; n++) ul.appendChild(item(n));
    paintLazy(ul);
    // いまの面（無ければ選べる一番先）が見えるように、カードの中だけをスクロールする
    const cur = ul.querySelector('li[data-current="1"]') || ul.querySelector(`li[data-level="${ch.open}"]`);
    if (cur) {
      const head = el.card.querySelector(".bookhead");
      const top = cur.offsetTop - (head ? head.offsetHeight : 0) - 8;
      if (top > 0) el.card.scrollTop = top;
    }
  }
  // 面を選んだ：押した数が 1 以上なら確かめる（やりなおしの確かめと同じ形）。同じ面で押した数 0 なら閉じるだけ
  function chooseLevel(n) {
    if (overlay !== "select") return false;
    if (!safeCall(() => L.canSelect(best, n), false)) return false;
    // クリアしたことのある 1〜350 面は、ふつう か ちょうせん かを選ぶカード（途中なら「とちゅうは きえるよ」も）
    if (canChallenge(n)) {
      selectTarget = n;
      confirmFrom = "select";
      const mid = presses.length > 0 && phase !== "clear";
      // ちょうせんの途中：ちょうせんの とちゅう（押した数 1 以上）と、［ふつうで あそぶ］で消える ふつうの とちゅう（amai.save の押した数 1 以上）を 2 つとも知らせる（v84 レビュー M-1）
      const sv = chal ? safeCall(() => L.validateSave(readKey(KEY_SAVE)), null) : null;
      const normalMid = !!(sv && Array.isArray(sv.presses) && sv.presses.length > 0);
      const chalMid = !!(chal && mid);
      const warn = chal ? [chalMid ? "ちょうせんの とちゅうは きえるよ。" : "", normalMid ? "ふつうで あそぶと ふつうの とちゅうも きえるよ" : ""].join("") : mid ? "ふつうで あそぶと いまの めんの とちゅうは きえるよ（ちょうせんなら ふつうの とちゅうは のこるよ）" : "";
      showCard(`
      <h2 id="cardTitle" data-f="h"></h2>
      <p class="modenote" data-f="m"></p>${warn ? '\n      <p class="modenote warn" data-f="w"></p>' : ""}
      <div class="btns">
        <button class="cta primary" type="button" data-cmd="playNormal">ふつうで あそぶ</button>
        <button class="cta chal" type="button" data-cmd="playChal">ちょうせん</button>
        <button class="cta" type="button" data-cmd="close">やめる</button>
      </div>`, { h: `${n} めんを あそぶ`, m: "ちょうせんは わくが 2つ。もどさずに クリアすると きんの わ", w: warn }, "confirm");
      el.card.dataset.mode = "pick";
      return true;
    }
    if (n === level && !presses.length && phase !== "clear" && !custom && !chal) { hideOverlay(); return true; }
    if (presses.length && phase !== "clear") {
      selectTarget = n;
      confirmFrom = "select";
      showCard(`
      <h2 id="cardTitle" data-f="h"></h2>
      <p>いまの めんの とちゅうは きえるよ</p>
      <div class="btns">
        <button class="cta primary" type="button" data-cmd="selectYes">はじめる</button>
        <button class="cta" type="button" data-cmd="close">やめる</button>
      </div>`, { h: `${n} めんを はじめる？` }, "confirm");
      return true;
    }
    return startChosen(n);
  }
  // ちょうせんで遊べる面：1〜350 面（絵が 1 枚ずつ決まっている面）で、その面の絵がずかんにある（＝クリアしたことがある）
  function canChallenge(n, bk) {
    if (!Number.isSafeInteger(n) || n < 3 || n > Math.min(Number(L.BASE_PICTURES) || 350, ORDER.length)) return false;
    if (!safeCall(() => L.canSelect(best, n), false)) return false;
    const pk = safeCall(() => L.pickPicture(n, null), null);
    const book = bk || readBook();   // bk：まとめて調べるとき、ずかんを 1 回だけ読んで渡す
    return !!(pk && book.got && Number.isSafeInteger(book.got[pk.id]) && book.got[pk.id] > 0);
  }
  // ［つぎも ちょうせん］の面：まだ金の花輪が無い・ちょうせんできる（クリアしたことのある）面のうち、from より後でいちばん近い面。
  // 無ければ 1 面から from まで（from も、もどして金が付かなかったなら候補）。1 つも無ければ 0（ボタンを出さない）
  function nextChalLevel(from) {
    const max = Math.min(Number(L.BASE_PICTURES) || 350, ORDER.length);
    const book = readBook();   // ずかんと金の花輪は 1 回だけ読んで解く（1 面ごとに読むと最大 400 回になる）
    const gold = new Set(safeCall(() => L.validateGold(readKey(KEY_GOLD)).ids, []) || []);
    const ok = (n) => canChallenge(n, book) && !gold.has(safeCall(() => L.pickPicture(n, null).id, ""));
    for (let n = from + 1; n <= max; n++) if (ok(n)) return n;
    for (let n = 1; n <= Math.min(from, max); n++) if (ok(n)) return n;
    return 0;
  }
  // 選んだ面を最初から始める。ベスト（amai.best）は下げない（書かない）。絵の作りは 1 フレーム後（goNext と同じ）
  // challenge：ちょうせんで始める（クリアしたことのある面だけ）
  function startChosen(n, challenge) {
    if (!safeCall(() => L.canSelect(best, n), false)) return false;
    const ch = !!challenge && canChallenge(n);
    if (challenge && !ch) return false;
    sfx.unlock();
    hideOverlay();
    const pk = safeCall(() => L.pickPicture(n, readBook()), null);
    setHint("えを つくっているよ");
    requestAnimationFrame(() => {
      startLevel(n, pk, [], 0, ch ? { challenge: true } : null);
      sfx.play("start");
    });
    return true;
  }

  // ===== ともだちに おくる（計画書 §3。いろびんの共有と同じ形。課題 IB-60・IB-61 の教訓） =====
  const SHARE_URL = "https://harutonatu.github.io/game-no1/games/amai/";   // 個人の情報は入れない
  const NOTE_FAIL_SHARE = "ともだちに おくれなかったよ。したの あどれすを ながおしして「コピー」を えらんでね";
  const NOTE_FAIL_COPY = "コピーできなかったよ。したの あどれすを ながおしして「コピー」を えらんでね";
  const NOTE_COPIED = "コピーしたよ。LINE などの にゅうりょくらんに はりつけてね";
  const SHARE_LABEL = "ともだちに おくる";
  let sharing = false;
  function shareText(c) {
    const total = ORDER.length;
    return `${NAME} ${c.level}めん ${c.gold ? "ちょうせん " : ""}クリア！${c.clean ? " もどしなし" : ""}${total ? ` ずかん ${c.got}/${total}` : ""}`;
  }
  // クリアした絵の PNG（ドットをくっきり拡大・背景つき）。カードを出したときに作っておく（押したときに待たない。share は押した直後に呼ぶ）
  function prepareShareFile(c) {
    if (!c || c.file !== undefined || !picture) return;
    c.file = null;
    try {
      const W = Math.max(1, Number(picture.W) || 1), H = Math.max(1, Number(picture.H) || 1);
      const cell = Math.max(4, Math.floor(480 / Math.max(W, H)));
      const pad = cell * 4;
      const cv = document.createElement("canvas");
      cv.width = W * cell + pad * 2;
      cv.height = H * cell + pad * 2;
      const ctx = cv.getContext("2d");
      if (!ctx || typeof R.drawPicture !== "function" || typeof cv.toBlob !== "function" || typeof File !== "function") return;
      ctx.fillStyle = "#1b1f2e";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.imageSmoothingEnabled = false;
      R.drawPicture(ctx, picture, { cell, x: pad, y: pad, mono: false, marks: false });
      cv.toBlob((blob) => {
        if (!blob) return;
        try { c.file = new File([blob], `amai-${String(c.level).slice(0, 20)}.png`, { type: "image/png" }); } catch (e) { /* 画像なしで送る */ }
      }, "image/png");
    } catch (e) { c.file = null; }
  }
  function setShareNote(text, url) {
    const n = el.card.querySelector(".share-note");
    if (!n) return;
    n.textContent = text;
    if (url) { const u = document.createElement("span"); u.className = "url"; u.textContent = SHARE_URL; n.appendChild(u); }
  }
  function doShare() {
    if (sharing || overlay !== "clear") return;
    const c = lastClear;
    if (!c) return;
    const text = shareText(c);
    const myRun = runId;
    try {
      if (typeof navigator.share === "function") {
        const data = { title: NAME, text, url: SHARE_URL };
        // 画像を送れる端末だけ画像つき。送れなければ文と URL だけ
        if (c.file && typeof navigator.canShare === "function" && safeCall(() => navigator.canShare({ files: [c.file] }), false) === true) data.files = [c.file];
        sharing = true;
        let pr;
        try { pr = navigator.share(data); } catch (e) { pr = Promise.reject(e); }
        Promise.resolve(pr).then(() => {}, (e) => {
          const name = e && e.name;
          if (name === "AbortError" || myRun !== runId || overlay !== "clear") return;   // やめた：何も出さない
          setShareNote(NOTE_FAIL_SHARE, true);
        }).then(() => { sharing = false; });
      } else if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        sharing = true;
        Promise.resolve().then(() => navigator.clipboard.writeText(`${text}\n${SHARE_URL}`)).then(() => {
          sharing = false;
          if (overlay !== "clear" || myRun !== runId) return;
          const btn = el.card.querySelector("button.share");
          if (btn) {
            btn.textContent = "コピーしたよ";
            later(() => { const b = el.card.querySelector("button.share"); if (b) b.textContent = SHARE_LABEL; setShareNote("", false); }, 3000);
          }
          setShareNote(NOTE_COPIED, false);
        }, () => { sharing = false; if (overlay === "clear" && myRun === runId) setShareNote(NOTE_FAIL_COPY, true); });
      } else {
        setShareNote(NOTE_FAIL_COPY, true);
      }
    } catch (e) {
      sharing = false;
      setShareNote(NOTE_FAIL_COPY, true);
    }
  }

  // ===== カード =====
  let focusBack = null;
  function showCard(html, fields, kind) {
    cancelFirst();   // 1 手目が光る前にカードが開いた：ヒントは取りやめ（けんは へらない。§1.3）
    const keepFocus = overlay !== null ? focusBack : null;   // カードからカードへ移るときは、最初の戻り先を残す
    focusBack = keepFocus || document.activeElement;
    // カードの間は、うしろのプレイ画面を Tab・読み上げ・押す対象から外す（a#back・？・♪ はカードからも使えるので外さない。はし HS-07 と同じ）
    el.playView.setAttribute("inert", "");
    if (lazyObs) { lazyObs.disconnect(); lazyObs = null; }
    lazyToken++;
    el.card.innerHTML = html;
    el.card.dataset.kind = kind;
    delete el.card.dataset.mode;
    el.overlay.dataset.kind = kind;
    el.card.scrollTop = 0;
    el.card.querySelectorAll("[data-f]").forEach((n) => { n.textContent = fields[n.dataset.f] ?? ""; });
    el.overlay.hidden = false;
    el.overlay.scrollTop = 0;
    overlay = kind;
    const primary = el.card.querySelector(".primary");
    if (primary) { try { primary.focus({ preventScroll: true }); } catch (e) { primary.focus(); } }
  }
  function hideOverlay() {
    if (overlay === null && el.overlay.hidden) return;
    el.overlay.hidden = true;
    if (lazyObs) { lazyObs.disconnect(); lazyObs = null; }
    lazyToken++;
    el.card.innerHTML = "";
    el.card.dataset.kind = "";
    el.overlay.dataset.kind = "";
    overlay = null;
    el.playView.removeAttribute("inert");
    blockUntil = now() + BOARD_BLOCK_MS;
    const fb = focusBack; focusBack = null;
    if (fb && fb.isConnected && fb !== document.body) { try { fb.focus({ preventScroll: true }); } catch (e) { /* 無視 */ } }
    if (!hiddenNow) safeCall(() => render.resume());
    kick();
  }
  // Esc・「とじる」「わかった」「やめる」。クリアとうごかせないのカードは閉じない（どちらかを選ぶ）
  function closeCard() {
    if (overlay === "help") { writeKey(KEY_HELP, "1"); hideOverlay(); return; }
    if (overlay === "book") {
      if (bookFrom === "clear") { overlay = "clear"; showClearCard({ again: true }); return; }
      hideOverlay();
      return;
    }
    if (overlay === "select") { hideOverlay(); return; }
    if (overlay === "rescue") { hideOverlay(); return; }   // このまま つづける（ヒントは HINT_DOOMED のまま）
    if (overlay === "ticket") { hideOverlay(); return; }   // ヒントけんを つかう？ の［やめる］
    if (overlay === "confirm") {
      if (confirmFrom === "stuck" && isStuckNow()) { overlay = null; showStuckCard(); return; }
      if (confirmFrom === "select") { overlay = null; showSelect(); return; }   // 確かめで「やめる」：面えらびの一覧に戻る（E-5）
      hideOverlay();
    }
  }
  el.overlay.addEventListener("click", (e) => {
    const note = e.target && e.target.closest ? e.target.closest(".share-note") : null;
    if (note) { if (!(e.target.closest && e.target.closest(".url"))) note.textContent = ""; return; }   // 吹き出しは押すと閉じる。あどれすを長おしして選ぶ途中では閉じない（IB-60）
    const btn = e.target && e.target.closest ? e.target.closest("[data-cmd]") : null;
    if (!btn) return;
    if ((overlay === "clear" || overlay === "stuck" || overlay === "rescue" || overlay === "ticket") && now() - cardShownAt < CARD_LOCK_MS) return;   // 出た直後の連打で押し間違えない
    const cmd = btn.dataset.cmd;
    if (cmd === "next") goNext();
    else if (cmd === "menu") goMenu();
    else if (cmd === "close") closeCard();
    else if (cmd === "restartYes") doRestart();
    else if (cmd === "level") chooseLevel(Number(btn.dataset.level));
    else if (cmd === "selectYes") { if (overlay === "confirm" && confirmFrom === "select") startChosen(selectTarget); }
    else if (cmd === "playNormal") {
      if (overlay !== "confirm" || confirmFrom !== "select") return;
      // 同じ面を ふつう で、押した数 0 のまま（ちょうせんでもない）なら閉じるだけ
      if (selectTarget === level && !presses.length && phase !== "clear" && !custom && !chal) { hideOverlay(); return; }
      startChosen(selectTarget);
    }
    else if (cmd === "playChal") { if (overlay === "confirm" && confirmFrom === "select") startChosen(selectTarget, true); }
    else if (cmd === "share") doShare();
    else if (cmd === "book") showBook("clear");
    else if (cmd === "undo") { if (overlay === "stuck" && presses.length) { hideOverlay(); undo(); } }
    else if (cmd === "restart") { if (overlay === "stuck") askRestart("stuck"); }
    else if (cmd === "rewindYes") doRewind();
    else if (cmd === "ticketYes") { if (overlay === "ticket") { hideOverlay(); beginHint(null); } }
    else if (cmd === "chalThis") { if (overlay === "clear" && lastClear && lastClear.chalThis) startChosen(lastClear.level, true); }
    else if (cmd === "chalNext") { if (overlay === "clear" && lastClear && lastClear.nextChal) startChosen(lastClear.nextChal, true); }
  });
  el.helpBtn.addEventListener("click", () => { sfx.unlock(); showHelp(); });
  el.undoBtn.addEventListener("click", () => undo());
  el.restartBtn.addEventListener("click", () => askRestart("play"));
  el.fastBtn.addEventListener("click", () => toggleFast());
  el.bookBtn.addEventListener("click", () => showBook("play"));
  el.selectBtn.addEventListener("click", () => showSelect());
  if (el.ticketBtn) el.ticketBtn.addEventListener("click", () => onTicket());
  // 演出の途中で絵を押したら、演出を終わらせる（待たせない）
  el.picBox.addEventListener("pointerdown", () => { if (render.busy && overlay === null && !hiddenNow && phase === "clear") flush(); });

  // ===== 入力 =====
  function onCommand(cmd) {
    switch (cmd) {
      case "undo": undo(); break;
      case "restart": askRestart("play"); break;
      case "fast": if (overlay === null) toggleFast(); break;
      case "book": if (overlay === null) showBook("play"); break;
      case "select": if (overlay === null) showSelect(); break;
      case "sound": toggleSound(); break;
      case "help": showHelp(); break;
      case "ticket": onTicket(); break;
      case "close": closeCard(); break;
      default: break;
    }
  }
  const input = I && typeof I.attach === "function"
    ? I.attach({ grid: el.grid, root: document }, { onPress, onCommand }, { isBlocked: () => overlay !== null || hiddenNow || now() < blockUntil })
    : null;
  if (!input) console.error("あまいものあつめ: AmaiInput が読み込まれていません（input.js）。キーボードとタップの一部が使えません");

  // ===== 中断 =====
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      hiddenNow = true;
      cancelFirst();   // 1 手目が光る前に裏に回った：ヒントは取りやめ（けんは へらない）
      safeCall(() => render.pause());
      syncPhase();
      staleOnHide();   // 裏へ回る前に、保存がほかで変わっていないか比べ直す（X-20）
      save();
      if (countDeep !== null && !job) cwPost({ t: "stop" });   // 深く数えるのは裏では止める（countDeep は残し、表に戻ったら頼み直す。§1.14 N15）
    } else {
      if (reloadIfStale()) return;
      hiddenNow = false;
      ticketNow();   // 表に戻った：けんの見直し（6:30 をまたいだ）
      if (overlay === null) safeCall(() => render.resume());
      syncPhase();
      resumePending();   // 裏にいる間に止まった見回り（ありんこを待ってカードを出す）を始め直す
      resumeJob();
      if (countDeep !== null && !job && !doomed && state && !state.won && phase !== "clear") startCount(true);   // 裏で止めた深い数えを頼み直す（覚えは Worker に残っている）
      kick();
    }
  });
  window.addEventListener("pagehide", () => { staleOnHide(); save(); clearLater(); });
  // pagehide の clearLater で消えた続き（押せない時間を外す・ありんこを待ってカードを出す）を、戻ったときにやり直す
  window.addEventListener("pageshow", () => {
    if (reloadIfStale()) return;
    hiddenNow = !!document.hidden;
    syncPhase();
    ticketNow();   // けんの見直し
    resumeJob();   // pagehide の clearLater で止まった調べ（予備軍・戻し先）を始め直す
    if (overlay === "clear" || overlay === "stuck" || overlay === "rescue" || overlay === "ticket") {
      const left = CARD_LOCK_MS - (now() - cardShownAt);
      if (left > 0) later(unlockCard, left); else unlockCard();
    } else if (overlay === null && state) {
      if (pending) resumePending();   // pagehide の clearLater で消えた見回りを始め直す（演出中に離れて bfcache から戻った）
      else if (state.won && phase === "clear") waitAnts(() => { const p = setPending(() => showClearCard()); Promise.resolve(safeCall(() => render.celebrate(picture), null)).then(() => p.run(), () => p.run()); });
      else if (stable) afterStable();
      kick();
    }
  });

  // ===== 大きさが変わったら並べ直す =====
  let layoutQueued = false;
  function relayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(() => { layoutQueued = false; safeCall(() => render.layout()); fitTitle(); markGuide(); });
  }
  window.addEventListener("resize", relayout);
  window.addEventListener("orientationchange", relayout);
  if (window.ResizeObserver) {
    let lastW = 0, lastH = 0;
    new ResizeObserver(() => {
      const r = el.picBox.getBoundingClientRect();
      if (Math.abs(r.width - lastW) < 1 && Math.abs(r.height - lastH) < 1) return;
      lastW = r.width; lastH = r.height;
      relayout();
    }).observe(el.picBox, { box: "border-box" });
  }

  // ===== 拡大・長押しメニューを止める（格子・わく・ボタン・絵のダブルタップは input.js） =====
  document.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });
  document.addEventListener("touchmove", (e) => { if (e.cancelable && !(e.target.closest && e.target.closest(".overlay"))) e.preventDefault(); }, { passive: false });

  // ===== ヒントの計測（?debug=1 のときだけ。計画書 docs/plans/amai-hint-10.md §5.3） =====
  // 3 つの面で 10 手の計算を画面のスレッドで小分けに回し、計算の時間と歩（落ち着かせた回数）を文字にして返す。
  // 遊んでいる面・state・保存・Worker・countMemo には触らない（新しく作った局面と覚えだけ）
  const BENCH_SETS = [[117, true, "117ちょうせん"], [117, false, "117ふつう"], [58, true, "58ちょうせん"]];
  const benchPause = () => new Promise((res) => setTimeout(res, 0));   // later は面を変えると消えるので使わない
  // run(40) を 8ms ごとに休みながら回す。ms は run の中の時間だけを足す。each(r, ms) は run のたびに呼ぶ
  async function benchDrive(r, each) {
    let ms = 0, out = null;
    for (;;) {
      const t0 = performance.now();
      do {
        const a = performance.now();
        out = r.run(40);
        ms += performance.now() - a;
        if (each) each(out, ms);
      } while (!out.done && performance.now() - t0 < SLICE_MS);
      if (out.done) return { out, ms };
      await benchPause();
    }
  }
  // 面の最初の局面を落ち着かせ、道しるべつきで覚えを温める（ゲームの面の最初と同じ）
  async function benchStart(lv, ch) {
    const created = ch ? L.createLevel(lv, L.pickPicture(lv, null), { challenge: true }) : L.createLevel(lv, L.pickPicture(lv, null));
    let s = L.validateState(created.state);
    if (!s) throw new Error("面を作れなかった");
    for (let i = 0; i < SETTLE_MAX && !s.won; i++) { const r = L.step(s); if (!r || !r.moved) break; s = r.state; }
    const memo = L.makeCountMemo();
    const sol = created.info && Array.isArray(created.info.solution) ? created.info.solution : undefined;
    await benchDrive(L.makeCount(s, { memo, path: sol }));
    return { s, memo };
  }
  // 1 回の計算：手が 1 つ増えるたびに、その時点の計算時間を記録
  async function benchPlan(lv, ch, budget) {
    const { s, memo } = await benchStart(lv, ch);
    const o = { steps: HINT_STEPS, memo };
    if (budget !== undefined) o.budget = budget;
    const at = [];
    const { out, ms } = await benchDrive(L.makeHintPlan(s, o), (r, t) => { const n = Array.isArray(r.plan) ? r.plan.length : 0; while (at.length < n) at.push(t); });
    const n = out.plan.length;
    while (at.length < n) at.push(ms);
    return { n, why: out.why, steps: out.steps, ms, at };
  }
  async function benchVersion() {
    try {
      const res = await fetch(new URL("../../common/version.js", location.href).href);
      const t = res.ok ? await res.text() : "";
      const v = /version:\s*"([^"]*)"/.exec(t), d = /date:\s*"([^"]*)"/.exec(t);
      return v ? v[1] + "・" + (d ? d[1] : "?") : "版?";
    } catch (e) { return "版?"; }
  }
  async function benchHead() {
    return [
      "ヒントの けいそく " + await benchVersion(),
      "端末: " + navigator.userAgent,
      `HINT_STEPS ${L.HINT_STEPS}・HINT_BUDGET ${L.HINT_BUDGET}・HINT_CHILD_LIMIT ${L.HINT_CHILD_LIMIT}・HINT_LOOK_DEPTH ${L.HINT_LOOK_DEPTH}`,
    ];
  }
  // 1 面を 予算なし・既定の予算 の 2 回 測って 1 行にする
  async function benchLine(lv, ch, name) {
    try {
      const a = await benchPlan(lv, ch, 1e9);         // 予算なし
      const b = await benchPlan(lv, ch, undefined);   // 既定の予算（HINT_BUDGET）
      const marks = [1, 5, HINT_STEPS].filter((k, j, arr) => k <= a.n && arr.indexOf(k) === j).map((k) => `${k}て ${Math.round(a.at[k - 1])}`);
      const perSec = a.ms > 0 ? Math.round(a.steps / (a.ms / 1000)) : 0;
      return `${name} 予算なし: ${a.n}て ${a.why} 歩 ${a.steps} 計算 ${Math.round(a.ms)}ms（${marks.join("・")}）1びょう ${perSec}歩 / 予算: ${b.n}て 歩 ${b.steps} 計算 ${Math.round(b.ms)}ms`;
    } catch (e) {
      return `${name} しっぱい: ${e && e.message ? e.message : e}`;
    }
  }
  async function benchHint(progress) {
    const say = typeof progress === "function" ? progress : () => {};
    const lines = await benchHead();
    for (let i = 0; i < BENCH_SETS.length; i++) {
      const [lv, ch, name] = BENCH_SETS[i];
      say(`${i + 1}/${BENCH_SETS.length}…`);
      lines.push(await benchLine(lv, ch, name));
    }
    return lines.join("\n");
  }
  // 入力欄の面とちょうせんを確かめる。よければ { n, ch, name }、だめなら { err: 結果の文字 }
  // 面は 1〜BASE_PICTURES（絵が 1 枚ずつ決まっている面）。ちょうせんは CHAL_FROM（3）面から（解放＝クリアしたことがあるか は見ない）
  function debugPick(v) {
    const max = Math.min(Number(L.BASE_PICTURES) || 350, ORDER.length);
    const min = v && v.challenge ? (Number.isSafeInteger(L.CHAL_FROM) ? L.CHAL_FROM : 3) : 1;
    const n = v ? v.level : undefined;
    const ch = !!(v && v.challenge === true);
    if (typeof n !== "number" || !Number.isSafeInteger(n)) return { err: `めんが すうじ ではないよ（${n === undefined || n === "" ? "からっぽ" : n}）。${min}〜${max} の せいすうを いれてね` };
    if (n < min || n > max) return { err: `${n} めん${ch ? "（ちょうせん）" : ""} は えらべないよ。${min}〜${max} の めんを いれてね` };
    return { n, ch, name: `${n}${ch ? "ちょうせん" : "ふつう"}` };
  }
  const DEBUG_FIELDS = () => [
    { id: "level", label: "めん", type: "number", value: 117, min: 1 },
    { id: "challenge", label: "ちょうせん", type: "checkbox", value: true },
  ];
  // 選んだ 1 面だけを測る（benchHint と同じ作り。遊んでいる面・保存には触らない）
  async function benchHintOne(progress, values) {
    const p = debugPick(values);
    if (p.err) return "ヒントの けいそく（めんを えらぶ）: " + p.err;
    if (typeof progress === "function") progress(`${p.name}…`);
    const lines = await benchHead();
    lines.push(await benchLine(p.n, p.ch, p.name));
    return lines.join("\n");
  }
  // 選んだ面を記録を書かずに始める（テストの setState と同じ道。amai.save・amai.chal・amai.best・amai.book・amai.ticket を書かない・解放は見ない）。
  // ヒントけんは今の持ち枚数のまま（使えば本人のけんが へる）。面を抜けたら保存どおりの続きへ戻る
  function debugPlay(progress, values) {
    const p = debugPick(values);
    if (p.err) return "その面で あそぶ: " + p.err;
    let created = null;
    try {
      created = p.ch ? L.createLevel(p.n, L.pickPicture(p.n, null), { challenge: true }) : L.createLevel(p.n, L.pickPicture(p.n, null));
    } catch (e) { created = null; }
    if (!created || !created.state) return `その面で あそぶ: ${p.name} を つくれなかったよ`;
    const ok = enterCustom(created.state, { challenge: p.ch, trial: true });
    if (!ok) return `その面で あそぶ: ${p.name} を はじめられなかったよ`;
    return `その面で あそぶ: ${p.n} めん${p.ch ? " ちょうせん（わく 2つ）" : " ふつう"} を はじめたよ。きろく（とちゅう・ずかん・さいこう・ヒントけん）は かかないよ。` +
      `ヒントけんは いまの ${ticket ? ticket.n : 0} まいを つかうよ。パネルを とじて あそんでね。クリアの［ふつうの つづきへ］か ひらきなおしで いつもの つづきに もどるよ`;
  }
  if (window.YubiDebug && typeof window.YubiDebug.tool === "function") {
    safeCall(() => window.YubiDebug.tool("hintbench", { label: "ヒントの けいそく", run: benchHint }));
    safeCall(() => window.YubiDebug.tool("hintpick", { label: "ヒントの けいそく（面を えらぶ）", fields: DEBUG_FIELDS(), run: benchHintOne }));
    safeCall(() => window.YubiDebug.tool("playpick", { label: "その面で あそぶ", fields: DEBUG_FIELDS(), run: debugPlay }));
  }

  // ===== テスト用（§3.6） =====
  const clone = (x) => (x === undefined || x === null ? null : JSON.parse(JSON.stringify(x)));
  function runSteps(max) {
    let moved = 0;
    for (let i = 0; i < max; i++) {
      if (overlay !== null || !state || state.won || stable) break;
      if (doStep()) moved += 1; else break;
    }
    flush();
    return moved;
  }
  // 局面を入れる（テストの setState と ?debug=1 の［その面で あそぶ］が使う）。記録（amai.save・amai.chal・amai.best・amai.book・amai.clean・amai.gold）は書かない（custom）
  function enterCustom(s, opt) {
    const st = safeCall(() => L.validateState(s), null);
    if (!st) return false;
    if (overlay !== null) hideOverlay();
    clearLater();
    runId += 1;
    cancelPending();
    safeCall(() => render.finishAll());
    custom = st;
    boxBase = boxesNow(st);   // テストの局面は、その局面を面の最初として棒の長さを出す
    chal = !!(opt && opt.challenge === true);
    trial = !!(opt && opt.trial === true);   // ［その面で あそぶ］（?debug=1）だけ true
    el.playView.dataset.mode = chal ? "chal" : "normal";
    customHist = [];
    presses = [];
    noUndo = null;
    info = null;
    hist = [];
    endGuide(undefined, "cancel");
    dropJob(); rescuing = false; doomed = false; doomTold = false; doomAsk = false; chalUsed = false;
    countMemo = null; memoGen += 1;   // テストの局面は毎回 覚えを作り直す（Worker の覚えも、印が変わるので作り直す）
    level = Number.isSafeInteger(st.level) && st.level >= 1 ? st.level : level;
    pick = { id: typeof st.picture === "string" ? st.picture : "", mirror: !!st.mirror, repeat: !!st.repeat };
    picture = safeCall(() => L.pictureById(pick.id, pick.mirror), null) || { id: pick.id, name: "", season: "", W: st.W, H: st.H, cells: st.cells };
    state = st;
    stable = false;
    lastClear = null;
    safeCall(() => render.build(state, picture));
    if (!hiddenNow) safeCall(() => render.resume());
    hud();
    setPhase("play");
    setHint("");
    startCount();
    if (state.won) { onWon(false); return true; }
    if (safeCall(() => L.isStable(state), false)) { stable = true; afterStable(); }
    kick();
    return true;
  }

  window.AmaiGame = Object.freeze({
    getState() {
      const h = state ? safeCall(() => L.hud(state), null) : null;
      const st = safeCall(() => render.stats(), null);
      return {
        phase: shownPhase(), level, best,
        left: h ? h.left : 0, total: h ? h.total : 0, t: state ? state.t : 0, presses: presses.length,
        stable, stuck: isStuckNow(), won: !!(state && state.won),
        slots: state ? clone(state.slots) : [], cols: state ? clone(state.cols) : [],
        overlay, busy: !!render.busy, paused: hiddenNow, stale, fast, calm,
        timers: timers.size, runId, ants: st && Number.isFinite(st.ants) ? st.ants : 0,
        canUndo: presses.length > 0, book: bookCountNow(),
        doomed, rescuing, chalUsed, counter: cw ? "worker" : "main", deep: countDeep !== null, memoSize: cw ? cwMemoSize : (countMemo ? countMemo.size : null),   // とける みち を どこで数えているか（§1.14 N11。テスト用）
        paths: { state: el.paths.dataset.state || "", n: el.paths.dataset.n === "" || el.paths.dataset.n === undefined ? null : Number(el.paths.dataset.n), text: (el.pathsLab.textContent + " " + el.pathsVal.textContent).trim(), bar: el.paths.dataset.bar === "" || el.paths.dataset.bar === undefined ? null : Number(el.paths.dataset.bar) },   // とける みち（2026-11-26。§1.14）
        challenge: chal, slotCount: state && Array.isArray(state.slots) ? state.slots.length : 0,
        picture: pick.id, mirror: !!pick.mirror, repeat: !!pick.repeat, custom: !!custom,
        pressList: clone(presses), hint: el.hint.textContent, edge: edgeColors(),
        stats: st ? clone(st) : null,   // render.stats()（{ ants, frameMs, redraws }。テスト AW19 用）
        // ヒントけん（計画書 §6.1）：ticket＝{ n, day }・guide＝{ left, cols, at, lit, thinking, paid } か null
        ticket: ticket ? { n: ticket.n, day: ticket.day } : null,
        guide: guide ? { left: guide.left, cols: guide.cols.slice(), at: guide.at, lit: guide.lit, thinking: !!guide.thinking, paid: !!guide.paid } : null
      };
    },
    press(col) { const k = onPress(col, "tap"); return k; },
    // 今ふちに出ている色の一覧（小さい順）。getState() の写しは logic が受け付けないので、ここで本物の局面から取る
    edgeColors() { return edgeColors(); },
    tick(n) {
      const k = Math.max(0, Math.min(SETTLE_MAX, Math.floor(Number(n) || 0)));
      return runSteps(k);
    },
    settle() { return runSteps(SETTLE_MAX); },
    solution() {
      if (custom || !info || !Array.isArray(info.solution) || presses.length || !state || state.t !== 0) return null;
      return info.solution.slice();
    },
    skip() { flush(); },
    // opt.challenge：ちょうせんで始める（テスト用。クリアしたことがあるかは見ない）
    setLevel(n, opt) {
      const v = Number(n);
      if (!Number.isSafeInteger(v) || v < 1) return false;
      if (overlay !== null) hideOverlay();
      const ok = startLevel(v, null, [], 0, opt && opt.challenge === true ? { challenge: true } : null);
      if (ok && !hiddenNow) safeCall(() => render.resume());
      return ok;
    },
    // opt.challenge：ちょうせんの見た目で入れる（テスト用）。記録は書かない（custom）
    setState(s, opt) { return enterCustom(s, opt); },
    logic() { return clone(state); },
    // ［つかう］と同じ（カードは出さない）。答え：{ ok（1 手目が光った）, why: ok|empty|zero|notfound|cancel|guiding|busy|stale|end, ticket（のこり） }
    hint() { return new Promise((resolve) => { beginHint(resolve); }); }
  });

  // 保存どおりの続きから始める（起動と、［その面で あそぶ］の面を抜けたとき）
  function startSaved() {
    let ok = false;
    // ちょうせんの途中（amai.chal。2026-11-22）：形が正しく・絵の目印が合い・ちょうせんできる面で・押した手を再生できれば、その局面から続ける。
    // どれかがだめなら落ちずに消して、下の ふつうの続きへ
    const rawChal = readKey(KEY_CHAL);
    if (rawChal !== null) {
      const cv = safeCall(() => L.validateChal(rawChal), null);
      const fitsC = !!cv && inOrder(cv.pick.id) && !!safeCall(() => L.saveFits(cv), false) && canChallenge(cv.level)
        && cv.pick.id === safeCall(() => L.pickPicture(cv.level, null).id, "");   // その面の絵か（v84 レビュー L-1）
      if (fitsC) ok = startLevel(cv.level, cv.pick, cv.presses, cv.t, { challenge: true, resume: true, used: cv.used });
      if (!ok) removeKey(KEY_CHAL);
    }
    const sv = ok ? null : safeCall(() => L.validateSave(readKey(KEY_SAVE)), null);
    if (sv && Number.isSafeInteger(sv.level) && sv.level >= 1) {
      // 保存の絵が PICTURE_ORDER に無い：pickPicture で選び直してその面の最初から
      // 絵の目印（picSig）が今の絵と合わない（絵が変わった・決まりが変わった（v67 までの保存）・目印の無い古い保存）：押した手を使わず同じ絵でその面の最初から（課題 AM-18・amai-route.md）
      const known = sv.pick && inOrder(sv.pick.id);
      const fits = known && !!safeCall(() => L.saveFits(sv), false);
      ok = startLevel(sv.level, known ? sv.pick : null, fits ? sv.presses : [], fits ? sv.t : 0);
    }
    if (!ok) ok = startLevel(Math.min(Number.MAX_SAFE_INTEGER, (Number(best) || 0) + 1), null, [], 0);
    if (!ok) ok = startLevel(1, null, [], 0);
    return ok;
  }

  // ===== 起動 =====
  (function boot() {
    cwStart();   // 数える Worker（使えなければ null のまま＝画面の中で数える）
    ticketNow();   // けん：面を始める（amai.save を書く）前に。はじめての人 0 枚・今遊んでいる人 1 枚（§2.1）
    fast = !!safeCall(() => L.validateFlag(readKey(KEY_FAST)), false);
    safeCall(() => render.setFast(fast));
    startSaved();
    requestAnimationFrame(() => { safeCall(() => render.layout()); fitTitle(); });
    fitTitle();
    syncPhase();
    if (!safeCall(() => L.validateFlag(readKey(KEY_HELP)), false)) showHelp();
  })();
})();

// オフラインでも遊べるようにする（https か localhost のときだけ有効）
if ("serviceWorker" in navigator && window.isSecureContext && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("../../sw.js").catch(() => { /* 登録できなくてもゲームは遊べる */ });
  });
}
