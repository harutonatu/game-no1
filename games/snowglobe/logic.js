/*
 * ひよこの スノードーム：ロジック（物理・雪・カメラ・反応・景色の置き場所・保存の検証）
 * 約束 docs/snowglobe-contract.md §3・§4.2（計画書 docs/plans/snowglobe.md §3・§4.2）。
 * DOM・three.js・時計に触れない純ロジック。ブラウザでは window.SnowLogic、Node では module.exports。
 *
 * - 固定の刻み STEP = 1/120 秒。step(state, input, dt) は dt を [0, 0.1] に切って state.acc にため、STEP ごとに回す（決定的）。
 * - 乱数は state.rng（mulberry32）だけ。Math.random は使わない。
 * - 速さは指数の減衰で厳密に更新する：v ← v·e^(−K·STEP) + a·(1 − e^(−K·STEP))/K。
 * - 毎刻み new しない（雪は Float32Array を書きかえる）。
 * - 出来事（events）は { type, ... }。type は 'flap' 'bump' 'land' 'light' 'suzu' 'snowman' 'shake'
 *   （light の kind は景色の種類 'house'|'lamp'。出来事の種類は type で見る）。
 * - 座標：ドームの中心が (0,0,0)、y が上。ひよこの (x,y,z) は足もと。前＝(sin yaw, 0, cos yaw)。
 *   右へ回る（sx > 0）と yaw が減る（後ろから見て画面の右へ曲がる）。
 */
(function (root) {
  'use strict';

  // ---------------- 数値（約束 §3.3。試作で触って直す） ----------------
  const STEP = 1 / 120;
  const DEG = Math.PI / 180;
  const CONST = Object.freeze({
    STEP,
    DT_MAX: 0.1,            // 1 回の step で進める時間の上限（秒）
    R_DOME: 4.0,            // ガラスの内側の半径（見た目）
    R_IN: 3.95,             // ガラスの内側（当たり）
    R_CHICK: 0.16,          // ひよこの当たりの半径（中心は足もと＋R_CHICK）
    A_FWD: 2.4,             // 前進の力（u/s²）
    BACK: 0.5,              // 後退は前進の半分
    TURN_MAX: 2.0,          // 回る速さの上限（rad/s）
    TURN_TAU: 0.12,         // 回る速さが目当てに近づく時間（秒）
    K: 1.5,                 // 空気の抵抗（/s）
    B_NET: -0.3,            // 重さ − 浮く力（u/s²）
    HOVER_A: 0.3,           // ふわふわ（飛んでいる間の上下のゆらぎ。u/s²。案 0.16 では 0.01u しか動かず見えないので 0.3＝上下 約 0.02u）
    HOVER_T: 1.6,           // その周期（秒）
    FLAP_V: 1.0,            // ふわっ 1 回で上向きに足す速さ（u/s）
    FLAP_COOL: 0.25,        // ふわっ の間の最短（秒）
    FLAP_ANIM: 0.25,        // はねが動く長さ（chick.flapT の始まりの値）
    VMAX: 2.6,              // 速さの上限
    GROUND_Y: -1.6, GROUND_A: 0.08, GROUND_F: 0.9,   // 地面 y = GROUND_Y + GROUND_A·cos(F·x)·cos(F·z)
    GROUND_FRICTION: 6,     // 地面・屋根の上で横の速さを e^(−6·STEP) 倍
    SNAP: 0.03,             // すわっているとき、これより低い段差は離れない（ゆるい坂でぴょこぴょこしない）
    TOP_EPS: 0.06,          // 前の刻みで屋根の高さ − これ 以上にいたら、屋根の上に のる
    BOUNCE: 0.3,            // ガラスのはね返り
    BUMP_MIN: 0.5,          // bump の出来事を出す速さ（ガラスへ向かう速さ）
    HIT_MIN: 0.25,          // ガラスの光の輪を出す速さ
    HIT_T: 0.6,             // 光の輪の長さ（秒。hit.t の始まりの値）
    DEAD: 0.12,             // スティックの遊び
    CURVE_POW: 1.5,         // スティックの曲がり
    LIGHT_HOLD: 10,         // 灯り：近くにいる間 lights[i].t = 10、離れると減る（0 で消える）
    LIGHT_FADE: 1.5,        // 灯りが消えていく長さ（render：明るさ = min(1, t / LIGHT_FADE)）
    SOUND_COOL: 3,          // 同じ物の音は 3 秒に 1 回まで
    SHAKE_COOL: 1.0,        // ゆらす の間の最短（秒。state.shakeT）
    SHAKE_SNOW_UP: [1.0, 2.0], SHAKE_SNOW_SIDE: 0.8, SHAKE_CHICK: 0.4,
    N_SNOW: 2000, N_SNOW_CALM: 800, N_SNOW_MAX: 3000,
    SNOW_FALL: [0.12, 0.30], SNOW_SWAY: 0.05, K_SNOW: 1.2, SNOW_REST: [3, 6], SNOW_TOP: 1.5,
    FLAP_SNOW_R: 0.8, FLAP_SNOW_V: 1.2,
    SIT_TILT: 8,            // （使わない。首をかしげる動きは作らないと決めた。約束 §4.2）
    CAM_D: 2.2, CAM_PITCH: 17 * DEG, LOOK_UP: 0.12,
    // 高く飛ぶほど見下ろす（地面から CAM_H0 までは 17°、CAM_H1 で CAM_PITCH_HI。間はなめらかに。空だけが写らない）
    CAM_PITCH_HI: 52 * DEG, CAM_H0: 0.25, CAM_H1: 1.6,
    CAM_TAU_YAW: 0.35, CAM_TAU_POS: 0.20,
    R_CAM: 3.7, CAM_MIN: 0.7, CAM_MAX: 2.7, CAM_GROUND: 0.3,
    CAM_SHAKE_T: 0.4, CAM_SHAKE_A: 0.04,
    // 始めは地面にすわった状態：y ＝ ground(0, 1.2) ＝ GROUND_Y + GROUND_A·cos(0)·cos(GROUND_F·1.2)
    START: Object.freeze({ x: 0, y: -1.6 + 0.08 * Math.cos(0.9 * 1.2), z: 1.2, yaw: Math.PI }),
    CEIL_Y: 2.5,            // ひよこが上がれる高さの上限（足もとの y。ここで止まる。ガラス天井にくっつかない）
    CEIL_SOFT: 2.0,         // この高さから上は、上向きの速さが弱まる（上限の手前でふわっと止まる）
    CEIL_K: 8,              // 弱まりの強さ（上限で e^(−8·STEP) 倍／刻み）
    HELP_KEY: 'snowglobe.help',
  });
  const C = CONST;

  function ground(x, z) {
    if (!(Number.isFinite(x) && Number.isFinite(z))) return C.GROUND_Y;
    return C.GROUND_Y + C.GROUND_A * Math.cos(C.GROUND_F * x) * Math.cos(C.GROUND_F * z);
  }

  // ---------------- 景色の置き場所（§3.5。r・h は縦の円柱の当たり、ay・reach は近さの判定の点と半径） ----------------
  // base＝その場所の地面の高さ。ay＝近さを測る点の高さ（家は窓・街灯は電球・木は星・雪だるまは顔のあたり）。k＝音の高さ（五音音階の 0〜4）
  function item(id, kind, x, z, r, h, ayUp, reach, k) {
    const base = ground(x, z);
    return Object.freeze({ id, kind, x, z, r, h, reach, base, ay: base + ayUp, k });
  }
  const SCENE = Object.freeze([
    item('house0', 'house', -1.8, 0.6, 0.5, 0.95, 0.45, 1.0, 0),
    item('house1', 'house', 1.7, 0.9, 0.5, 0.9, 0.45, 1.0, 2),
    item('house2', 'house', -0.5, 2.3, 0.5, 1.0, 0.45, 1.0, 4),
    item('tree', 'tree', 0, -1.2, 0.42, 1.6, 1.85, 0.65, 0),
    item('snowman', 'snowman', 1.0, -0.2, 0.28, 0.7, 0.45, 0.85, 0),
    item('lamp0', 'lamp', -0.9, -0.4, 0.1, 1.0, 1.0, 0.75, 1),
    item('lamp1', 'lamp', 0.6, 1.9, 0.1, 1.0, 1.0, 0.75, 3),
  ]);

  // ---------------- 前もって計算する数 ----------------
  const E_K = Math.exp(-C.K * STEP), F_K = (1 - E_K) / C.K;
  const E_TURN = Math.exp(-STEP / C.TURN_TAU);
  const E_FRIC = Math.exp(-C.GROUND_FRICTION * STEP);
  const E_SNOW = Math.exp(-C.K_SNOW * STEP);
  const E_CYAW = Math.exp(-STEP / C.CAM_TAU_YAW);
  const E_CPOS = Math.exp(-STEP / C.CAM_TAU_POS);
  const W_HOVER = 2 * Math.PI / C.HOVER_T;
  const R_MAXC = C.R_IN - C.R_CHICK;           // ひよこの中心が入れる半径
  const R_SNOW = C.R_IN - 0.03;                // 雪が入れる半径
  const CAM_UP = C.CAM_D * Math.sin(C.CAM_PITCH);   // fitCam の壊れた数のときの戻し先
  // 雪の粒ごとの性質（番号だけで決まる。落ちる速さ・ゆれの速さ・ゆれの始まり）
  const frac = (v) => v - Math.floor(v);
  const S_FALL = new Float32Array(C.N_SNOW_MAX), S_W = new Float32Array(C.N_SNOW_MAX), S_PH = new Float32Array(C.N_SNOW_MAX);
  for (let i = 0; i < C.N_SNOW_MAX; i++) {
    S_FALL[i] = C.SNOW_FALL[0] + (C.SNOW_FALL[1] - C.SNOW_FALL[0]) * frac(i * 0.6180339887 + 0.137);
    S_W[i] = 0.5 + 0.9 * frac(i * 0.7548776662 + 0.311);
    S_PH[i] = 2 * Math.PI * frac(i * 0.5698402910 + 0.071);
  }

  // ---------------- 小さな道具 ----------------
  function rnd(s) {   // mulberry32（state.rng を進める）
    let a = (s.rng + 0x6D2B79F5) | 0;
    s.rng = a >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function wrap(a) {   // (−π, π]
    if (!Number.isFinite(a)) return 0;
    a = a % (2 * Math.PI);
    if (a > Math.PI) a -= 2 * Math.PI; else if (a <= -Math.PI) a += 2 * Math.PI;
    return a;
  }
  const num = (v) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? n : 0; };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // スティックの曲がり：遊び 0.12 未満は 0、出力 ＝ 向き × ((|d| − 0.12)/(1 − 0.12))^1.5、長さは 1 をこえない
  function curve(dx, dy) {
    const x = num(dx), y = num(dy);
    const d = Math.hypot(x, y);
    if (!(d >= C.DEAD) || !Number.isFinite(d)) return { sx: 0, sy: 0 };
    const m = Math.pow((Math.min(d, 1) - C.DEAD) / (1 - C.DEAD), C.CURVE_POW);
    return { sx: (x / d) * m, sy: (y / d) * m };
  }

  function loadHelp(raw) { return raw === '1'; }

  // ---------------- 作る ----------------
  function create(seed, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const calm = !!o.calm;
    let n = o.snow !== undefined && o.snow !== null ? Math.floor(num(o.snow)) : (calm ? C.N_SNOW_CALM : C.N_SNOW);
    n = clamp(n, 0, C.N_SNOW_MAX);
    let sd = Math.floor(num(seed)) >>> 0;
    if (sd === 0) sd = 1;
    const st = C.START;
    const s = {
      v: 1, t: 0, acc: 0, rng: sd,
      chick: { x: st.x, y: st.y, z: st.z, yaw: st.yaw, yawRate: 0, vx: 0, vy: 0, vz: 0, flapT: 0, landed: false, sitT: 0, tiltT: 0 },
      cam: { x: 0, y: 0, z: 0, yaw: st.yaw, shakeT: 0 },
      snow: { n, pos: new Float32Array(3 * n), vel: new Float32Array(3 * n), rest: new Float32Array(n) },
      lights: SCENE.map((it) => ({ id: it.id, t: 0, cool: 0 })),
      hit: { x: 0, y: 0, z: 0, t: 0 },
      shakeT: 0, flapCool: 0, calm,
    };
    // 雪：ドームの中（地面より上）にばらまく
    const P = s.snow.pos, V = s.snow.vel;
    for (let i = 0; i < n; i++) {
      let x = 0, y = 1, z = 0;
      for (let k = 0; k < 12; k++) {
        x = (rnd(s) * 2 - 1) * R_SNOW; z = (rnd(s) * 2 - 1) * R_SNOW; y = -1.5 + rnd(s) * (R_SNOW + 1.5);
        if (x * x + y * y + z * z < R_SNOW * R_SNOW && y > ground(x, z) + 0.02) break;
        x = 0; y = 1; z = 0;
      }
      P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = z;
      V[3 * i] = 0; V[3 * i + 1] = -S_FALL[i]; V[3 * i + 2] = 0;
    }
    camTarget(s);
    s.cam.x = camT.x; s.cam.y = camT.y; s.cam.z = camT.z;
    fitCam(s.cam, s.chick.x, s.chick.y + C.LOOK_UP, s.chick.z);
    return s;
  }

  // ---------------- カメラ ----------------
  const camT = { x: 0, y: 0, z: 0 };   // 作り置き（毎刻み new しない）
  // 俯角：地面からの高さ h で 17°→40°（smoothstep）。すわっているときは 17°
  function camPitch(c) {
    const h = c.y - ground(c.x, c.z);
    let k = (h - C.CAM_H0) / (C.CAM_H1 - C.CAM_H0);
    k = k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
    return C.CAM_PITCH + (C.CAM_PITCH_HI - C.CAM_PITCH) * k;
  }
  function camTarget(s) {
    const c = s.chick;
    const fx = Math.sin(s.cam.yaw), fz = Math.cos(s.cam.yaw);
    const p = camPitch(c), back = C.CAM_D * Math.cos(p), up = C.CAM_D * Math.sin(p);
    camT.x = c.x - fx * back;
    camT.y = c.y + C.LOOK_UP + up;
    camT.z = c.z - fz * back;
  }
  // (x,y,z) を中心からの半径 R へまっすぐ戻した所を rfit に入れ、見る点からの距離を返す
  const rfit = { x: 0, y: 0, z: 0 };
  function radialFit(x, y, z, lx, ly, lz, R) {
    const r = Math.hypot(x, y, z);
    if (!(r > 1e-9)) return -1;
    const k = R / r;
    rfit.x = x * k; rfit.y = y * k; rfit.z = z * k;
    return Math.hypot(rfit.x - lx, rfit.y - ly, rfit.z - lz);
  }
  // p（x,y,z を持つ物）を、見る点 L から離れすぎず（CAM_MAX）・ガラスの内側（R_CAM）・地面＋0.3 の上に入れる
  function fitCam(p, lx, ly, lz) {
    let dx = p.x - lx, dy = p.y - ly, dz = p.z - lz;
    let D = Math.hypot(dx, dy, dz);
    if (!Number.isFinite(D)) { p.x = lx; p.y = ly + CAM_UP; p.z = lz; dx = 0; dy = CAM_UP; dz = 0; D = CAM_UP; }
    if (D > C.CAM_MAX) { const k = C.CAM_MAX / D; dx *= k; dy *= k; dz *= k; D = C.CAM_MAX; }
    else if (D < C.CAM_MIN && D > 1e-9) { const k = C.CAM_MIN / D; dx *= k; dy *= k; dz *= k; D = C.CAM_MIN; }
    const R = C.R_CAM;
    let x = lx + dx, y = ly + dy, z = lz + dz;
    if (x * x + y * y + z * z > R * R) {
      // 見る点からカメラへの線の上を、見る点の方へ縮める
      const L2 = lx * lx + ly * ly + lz * lz;
      let s = -1;
      if (L2 < R * R && D > 1e-9) {
        const a = D * D, b = 2 * (lx * dx + ly * dy + lz * dz), c = L2 - R * R;
        s = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
      }
      let rd = -1;
      if (s >= 0 && s * D >= C.CAM_MIN) { x = lx + dx * s; y = ly + dy * s; z = lz + dz * s; }
      else if ((rd = radialFit(x, y, z, lx, ly, lz, R)) >= C.CAM_MIN && rd <= C.CAM_MAX) {
        // 線の上では近すぎる（天井・ガラスのそば）：目当ての所をガラスの内側へ まっすぐ（中心の方へ）戻す。
        // 線の上で縮めるより ひよこから離れ、下から見上げにくい（大きく写りすぎない）
        x = rfit.x; y = rfit.y; z = rfit.z;
      } else {
        // 線の上では短くなりすぎる（ひよこがガラスのそば）：向きを中心の方へ少しずつ曲げ、見る点から CAM_MIN 離れた所に置く
        const Ln = Math.sqrt(L2) || 1, ux0 = D > 1e-9 ? dx / D : 0, uy0 = D > 1e-9 ? dy / D : 1, uz0 = D > 1e-9 ? dz / D : 0;
        let ok = false;
        for (let lam = 0.25; lam <= 16; lam *= 2) {
          let ux = ux0 - lam * lx / Ln, uy = uy0 - lam * ly / Ln, uz = uz0 - lam * lz / Ln;
          const un = Math.hypot(ux, uy, uz) || 1; ux /= un; uy /= un; uz /= un;
          x = lx + ux * C.CAM_MIN; y = ly + uy * C.CAM_MIN; z = lz + uz * C.CAM_MIN;
          if (x * x + y * y + z * z <= R * R) { ok = true; break; }
        }
        if (!ok) { x = lx * (1 - C.CAM_MIN / Ln); y = ly * (1 - C.CAM_MIN / Ln); z = lz * (1 - C.CAM_MIN / Ln); }
      }
      const r2 = x * x + y * y + z * z;
      if (r2 > R * R) { const k = R / Math.sqrt(r2); x *= k; y *= k; z *= k; }
    }
    // 地面にめり込まない（下の方では y を上げると中心に近づくので、ガラスの内側のまま）
    const gy = ground(x, z) + C.CAM_GROUND;
    if (y < gy) y = gy;
    p.x = x; p.y = y; p.z = z;
  }
  function camera(s) {
    const c = s.chick, m = s.cam;
    const out = { x: m.x, y: m.y, z: m.z, tx: c.x, ty: c.y + C.LOOK_UP, tz: c.z };
    if (m.shakeT > 0 && !s.calm) {
      const a = C.CAM_SHAKE_A * Math.min(1, m.shakeT / C.CAM_SHAKE_T), t = s.t;
      out.x += a * Math.sin(t * 53); out.y += a * Math.sin(t * 41 + 1); out.z += a * Math.sin(t * 47 + 2);
      fitCam(out, out.tx, out.ty, out.tz);
    }
    return out;
  }

  // ---------------- 雪 ----------------
  function respawn(s, i) {
    const P = s.snow.pos, V = s.snow.vel;
    let x = 0, y = 2.5, z = 0;
    const top = C.SNOW_TOP;
    for (let k = 0; k < 10; k++) {
      const ax = (rnd(s) * 2 - 1) * R_SNOW, az = (rnd(s) * 2 - 1) * R_SNOW, ay = top + rnd(s) * (R_SNOW - top);
      if (ax * ax + ay * ay + az * az < R_SNOW * R_SNOW) { x = ax; y = ay; z = az; break; }
    }
    P[3 * i] = x; P[3 * i + 1] = y; P[3 * i + 2] = z;
    V[3 * i] = 0; V[3 * i + 1] = -S_FALL[i]; V[3 * i + 2] = 0;
    s.snow.rest[i] = 0;
  }
  function stepSnow(s) {
    const sn = s.snow, n = sn.n, P = sn.pos, V = sn.vel, Rr = sn.rest, t = s.t;
    const R2 = R_SNOW * R_SNOW, sway = C.SNOW_SWAY, GT = C.GROUND_Y + C.GROUND_A;
    for (let i = 0; i < n; i++) {
      if (Rr[i] > 0) { Rr[i] -= STEP; if (Rr[i] <= 0) respawn(s, i); continue; }
      const j = 3 * i;
      const a = t * S_W[i] + S_PH[i];
      const tx = sway * Math.sin(a), tz = sway * Math.cos(a), ty = -S_FALL[i];
      let vx = tx + (V[j] - tx) * E_SNOW, vy = ty + (V[j + 1] - ty) * E_SNOW, vz = tz + (V[j + 2] - tz) * E_SNOW;
      let x = P[j] + vx * STEP, y = P[j + 1] + vy * STEP, z = P[j + 2] + vz * STEP;
      const r2 = x * x + y * y + z * z;
      if (r2 > R2) {
        const r = Math.sqrt(r2), k = R_SNOW / r;
        x *= k; y *= k; z *= k;
        const vn = (vx * x + vy * y + vz * z) / R_SNOW;
        if (vn > 0) { vx -= vn * x / R_SNOW; vy -= vn * y / R_SNOW; vz -= vn * z / R_SNOW; }
      }
      if (y < GT) {
        const g = ground(x, z);
        if (y <= g) { y = g; vx = 0; vy = 0; vz = 0; Rr[i] = C.SNOW_REST[0] + (C.SNOW_REST[1] - C.SNOW_REST[0]) * rnd(s); }
      }
      P[j] = x; P[j + 1] = y; P[j + 2] = z; V[j] = vx; V[j + 1] = vy; V[j + 2] = vz;
    }
  }
  function flapSnow(s) {
    const c = s.chick, sn = s.snow, P = sn.pos, V = sn.vel;
    const cx = c.x, cy = c.y + C.R_CHICK, cz = c.z, R = C.FLAP_SNOW_R, R2 = R * R;
    for (let i = 0; i < sn.n; i++) {
      const j = 3 * i;
      const dx = P[j] - cx, dy = P[j + 1] - cy, dz = P[j + 2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= R2) continue;
      const d = Math.sqrt(d2), p = C.FLAP_SNOW_V * (1 - d / R);
      if (d > 1e-6) { V[j] += dx / d * p; V[j + 1] += dy / d * p; V[j + 2] += dz / d * p; } else V[j + 1] += p;
      sn.rest[i] = 0;
    }
  }
  function shakeSnow(s) {
    const sn = s.snow, V = sn.vel, up = C.SHAKE_SNOW_UP, side = C.SHAKE_SNOW_SIDE;
    for (let i = 0; i < sn.n; i++) {
      const j = 3 * i;
      if (sn.rest[i] > 0) { sn.rest[i] = 0; sn.pos[j + 1] += 0.01; }
      V[j] += (rnd(s) * 2 - 1) * side;
      V[j + 1] += up[0] + (up[1] - up[0]) * rnd(s);
      V[j + 2] += (rnd(s) * 2 - 1) * side;
    }
  }

  // ---------------- ひよこ 1 刻み ----------------
  function capSpeed(c) {
    const v2 = c.vx * c.vx + c.vy * c.vy + c.vz * c.vz;
    if (v2 > C.VMAX * C.VMAX) { const k = C.VMAX / Math.sqrt(v2); c.vx *= k; c.vy *= k; c.vz *= k; }
  }
  function stepChick(s, sx, sy, events) {
    const c = s.chick;
    // 向き
    const target = -sx * C.TURN_MAX;
    c.yawRate = target + (c.yawRate - target) * E_TURN;
    c.yaw = wrap(c.yaw + c.yawRate * STEP);
    c.tiltT = clamp(-c.yawRate / C.TURN_MAX, -1, 1);
    // 力
    const thr = sy >= 0 ? sy * C.A_FWD : sy * C.A_FWD * C.BACK;
    const ax = Math.sin(c.yaw) * thr, az = Math.cos(c.yaw) * thr;
    const ay = C.B_NET + (c.landed ? 0 : C.HOVER_A * Math.sin(W_HOVER * s.t));
    c.vx = c.vx * E_K + ax * F_K;
    c.vy = c.vy * E_K + ay * F_K;
    c.vz = c.vz * E_K + az * F_K;
    // 高さの上限：CEIL_SOFT から上は上向きの速さが弱まり、CEIL_Y で止まる
    if (c.vy > 0 && c.y > C.CEIL_SOFT) c.vy *= Math.exp(-C.CEIL_K * clamp((c.y - C.CEIL_SOFT) / (C.CEIL_Y - C.CEIL_SOFT), 0, 1) * STEP);
    capSpeed(c);
    const py = c.y;
    let x = c.x + c.vx * STEP, y = c.y + c.vy * STEP, z = c.z + c.vz * STEP;
    if (y > C.CEIL_Y) { y = C.CEIL_Y; if (c.vy > 0) c.vy = 0; }
    // 物（縦の円柱）：上から来たら屋根の上に のる、横から来たら外へ押し戻す（はね返り 0）
    let sup = -Infinity;
    for (let k = 0; k < SCENE.length; k++) {
      const o = SCENE[k];
      const dx = x - o.x, dz = z - o.z, rr = o.r + C.R_CHICK, d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      const top = o.base + o.h;
      if (py >= top - C.TOP_EPS) { if (top > sup) sup = top; continue; }
      if (y >= top) continue;
      const d = Math.sqrt(d2);
      const nx = d > 1e-9 ? dx / d : 1, nz = d > 1e-9 ? dz / d : 0;
      x = o.x + nx * rr; z = o.z + nz * rr;
      const vn = c.vx * nx + c.vz * nz;
      if (vn < 0) { c.vx -= vn * nx; c.vz -= vn * nz; }
    }
    // ガラス：中心（足もと＋R_CHICK）が R_IN − R_CHICK の中。外向きの速さを −0.3 倍
    let cy = y + C.R_CHICK;
    const r2 = x * x + cy * cy + z * z;
    if (r2 > R_MAXC * R_MAXC) {
      const r = Math.sqrt(r2), nx = x / r, ny = cy / r, nz = z / r;
      x = nx * R_MAXC; cy = ny * R_MAXC; z = nz * R_MAXC; y = cy - C.R_CHICK;
      const vn = c.vx * nx + c.vy * ny + c.vz * nz;
      if (vn > 0) {
        const k = (1 + C.BOUNCE) * vn;
        c.vx -= k * nx; c.vy -= k * ny; c.vz -= k * nz;
        if (vn >= C.HIT_MIN) { const h = s.hit; h.x = nx * C.R_DOME; h.y = ny * C.R_DOME; h.z = nz * C.R_DOME; h.t = C.HIT_T; }
        if (vn >= C.BUMP_MIN) events.push({ type: 'bump', speed: vn, x: nx * C.R_DOME, y: ny * C.R_DOME, z: nz * C.R_DOME });
      }
    }
    // 地面・屋根の上
    const g = ground(x, z);
    if (g > sup) sup = g;
    let contact = false;
    if (y < sup || (c.landed && c.vy <= 0 && y - sup < C.SNAP)) {
      y = sup; contact = true;
      if (c.vy < 0) c.vy = 0;
      c.vx *= E_FRIC; c.vz *= E_FRIC;
    }
    c.x = x; c.y = y; c.z = z;
    if (contact) {
      if (!c.landed) { c.landed = true; c.sitT = 0; events.push({ type: 'land', x, y, z }); }
      else c.sitT += STEP;
    } else { c.landed = false; c.sitT = 0; }
    if (c.flapT > 0) c.flapT = Math.max(0, c.flapT - STEP);
  }

  // ---------------- 近さの判定と反応 ----------------
  function stepLights(s, events) {
    const c = s.chick, cx = c.x, cy = c.y + C.R_CHICK, cz = c.z;
    for (let k = 0; k < SCENE.length; k++) {
      const o = SCENE[k], L = s.lights[k];
      if (L.cool > 0) L.cool = Math.max(0, L.cool - STEP);
      const dx = cx - o.x, dy = cy - o.ay, dz = cz - o.z;
      if (dx * dx + dy * dy + dz * dz < o.reach * o.reach) {
        if (L.t < C.LIGHT_HOLD && L.cool <= 0) {   // 入った瞬間だけ（中にいる間は t が LIGHT_HOLD のまま）
          L.cool = C.SOUND_COOL;
          if (o.kind === 'tree') events.push({ type: 'suzu', id: o.id });
          else if (o.kind === 'snowman') events.push({ type: 'snowman', id: o.id });
          else events.push({ type: 'light', id: o.id, kind: o.kind, k: o.k });
        }
        L.t = C.LIGHT_HOLD;
      } else if (L.t > 0) L.t = Math.max(0, L.t - STEP);
    }
  }

  // ---------------- カメラ 1 刻み ----------------
  function stepCam(s) {
    const m = s.cam, c = s.chick;
    m.yaw = wrap(m.yaw + wrap(c.yaw - m.yaw) * (1 - E_CYAW));
    camTarget(s);
    m.x = camT.x + (m.x - camT.x) * E_CPOS;
    m.y = camT.y + (m.y - camT.y) * E_CPOS;
    m.z = camT.z + (m.z - camT.z) * E_CPOS;
    fitCam(m, c.x, c.y + C.LOOK_UP, c.z);
    if (m.shakeT > 0) m.shakeT = Math.max(0, m.shakeT - STEP);
  }

  // 壊れた数（外から書きかえられた等）を始めの形に戻す（落ちない）
  function repair(s) {
    const c = s.chick, m = s.cam;
    if (![c.x, c.y, c.z, c.vx, c.vy, c.vz, c.yaw, c.yawRate].every(Number.isFinite)) {
      Object.assign(c, { x: C.START.x, y: C.START.y, z: C.START.z, yaw: C.START.yaw, yawRate: 0, vx: 0, vy: 0, vz: 0 });
    }
    if (![m.x, m.y, m.z, m.yaw].every(Number.isFinite)) { m.yaw = c.yaw; camTarget(s); m.x = camT.x; m.y = camT.y; m.z = camT.z; }
    if (!Number.isFinite(s.t)) s.t = 0;
    if (!Number.isFinite(s.acc) || s.acc < 0) s.acc = 0;
    if (!(s.rng >= 0 && s.rng <= 0xFFFFFFFF)) s.rng = 1;
  }

  // ---------------- step ----------------
  function step(s, input, dt) {
    const events = [];
    if (!s || !s.chick) return events;
    repair(s);
    const inp = input && typeof input === 'object' ? input : {};
    let sx = clamp(num(inp.sx), -1, 1), sy = clamp(num(inp.sy), -1, 1);
    const len = Math.hypot(sx, sy);
    if (len > 1) { sx /= len; sy /= len; }
    let d = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (d > C.DT_MAX) d = C.DT_MAX;
    const c = s.chick;
    // 押された瞬間の操作（刻みの数によらず 1 回）
    if (inp.flap === true && s.flapCool <= 0) {
      c.vy += C.FLAP_V; capSpeed(c);
      c.landed = false; c.sitT = 0; c.flapT = C.FLAP_ANIM; s.flapCool = C.FLAP_COOL;
      flapSnow(s);
      events.push({ type: 'flap' });
    }
    if (inp.shake === true && s.shakeT <= 0) {
      s.shakeT = C.SHAKE_COOL;
      if (!s.calm) s.cam.shakeT = C.CAM_SHAKE_T;
      c.vx += (rnd(s) * 2 - 1) * C.SHAKE_CHICK; c.vz += (rnd(s) * 2 - 1) * C.SHAKE_CHICK; capSpeed(c);
      shakeSnow(s);
      events.push({ type: 'shake' });
    }
    s.acc += d;
    let n = Math.floor(s.acc / STEP + 1e-6);
    s.acc -= n * STEP;
    s.acc = s.acc < 1e-9 ? 0 : Math.round(s.acc * 1e12) / 1e12;
    while (n-- > 0) {
      stepChick(s, sx, sy, events);
      stepLights(s, events);
      stepCam(s);
      stepSnow(s);
      if (s.flapCool > 0) s.flapCool = Math.max(0, s.flapCool - STEP);
      if (s.shakeT > 0) s.shakeT = Math.max(0, s.shakeT - STEP);
      if (s.hit.t > 0) s.hit.t = Math.max(0, s.hit.t - STEP);
      s.t += STEP;
    }
    return events;
  }

  // 雪の数を変える（0〜3000 に切る。雪の配列を作り直す＝render は pos の入れ替わりを見て付け直す）
  function setSnowCount(s, n) {
    if (!s || !s.snow) return 0;
    let k = Math.floor(num(n));
    k = clamp(k, 0, C.N_SNOW_MAX);
    const fresh = create(s.rng, { snow: k });
    s.snow = fresh.snow;
    s.rng = fresh.rng;
    return k;
  }

  const api = Object.freeze({ CONST, SCENE, create, step, camera, curve, ground, loadHelp, setSnowCount });
  if (root) root.SnowLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
