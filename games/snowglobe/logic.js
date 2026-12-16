/*
 * ペンギンの スノードーム「やまを こえる たび」：ロジック（泳ぎ方・高さ・山・村の配置・旅の道すじ・歩く人・灯り・雪・ゆらす・飛行視点のカメラ・月・サンタ・保存の検証）
 * 約束 docs/snowglobe-contract.md（第 4 版）§3・§4.2。コードの中の名前 chick は主役のペンギンのこと（据え置き）。
 * DOM・three.js・時計に触れない純ロジック。ブラウザでは window.SnowLogic、Node では module.exports。
 *
 * - 固定の刻み STEP = 1/120 秒。step(state, input, dt) は dt を [0, 0.1] に切って state.acc にため、STEP ごとに回す（決定的）。
 * - 乱数は state.rng（mulberry32）と、サンタ専用の state.santa.rng だけ。Math.random は使わない。
 * - 時間で近づく量は指数で厳密に：x ← xT + (x − xT)·e^(−STEP/τ)。
 * - 毎刻み new しない（作り置きを書きかえる）。出来事の配列と出来事の物だけは作る。
 * - 座標：星の中心が原点・y が上・右手系。主役（ペンギン）は クォータニオン chick.q（[x,y,z,w]）と高さ alt で持つ。
 *   基準の形は 上＝+Y・前＝+Z・左＝+X（右＝−X）。前へ進む＝ q ⊗ axisAngle(+X, ds/ρ)（go は ρ＝R_P、ほかは R_P＋alt）・向きを変える＝ q ⊗ axisAngle(+Y, yawRate·STEP)。
 *   yawRate > 0 は左へ回る。
 * - 地面の高さ height(d)（山。§3.6.1）は logic にだけ置く。render・models はこれを呼ぶ（式を写さない）。
 * - 出来事（events）は { type, ... }。type は 'go' 'light' 'kane' 'suzu' 'snowman' 'shake'（サンタは出来事を出さない）。
 */
(function (root) {
  'use strict';

  // ---------------- 数値（約束 §3.4。案。第 4 版の全部の表） ----------------
  const STEP = 1 / 120;
  const DEG = Math.PI / 180;
  const CONST = Object.freeze({
    STEP,
    DT_MAX: 0.1,
    R_P: 6.0,
    R_GLASS: 12.0,
    CHICK_SCALE: 1.5, CHICK_H: 0.22,   // chick＝主役のペンギン（名前は据え置き）
    ALT_CRUISE: 0.80,
    ALT_MIN: 0.45, ALT_MAX: 1.30,
    ALT_CLEAR: 0.35,
    ALT_NEAR: 0.6,
    ALT_FLOOR: 0.20,
    ALT_TAU: 0.6,
    SWIM_A_WANDER: 0.12, SWIM_T_WANDER: 2.4,
    SWIM_A_GO: 0.07, SWIM_T_GO: 1.6,
    SWIM_A_CIRCLE: 0.09, SWIM_T_CIRCLE: 3.0,
    SWIM_TAU: 0.5,
    STROKE_BASE: 0.4,
    STROKE_K: 0.9,
    STROKE_MIN: 0.6, STROKE_MAX: 1.6, STROKE_CALM: 0.7,
    GLIDE_EVERY: Object.freeze([6, 11]),
    GLIDE_T: Object.freeze([1.5, 2.5]),
    GLIDE_V: 0.85, GLIDE_SWIM: 0.3,
    PITCH_MAX: 0.35, PITCH_TAU: 0.15,
    V_CRUISE: 0.75, V_GO: 1.25, V_CIRCLE: 0.55,
    V_TAU: 0.6, SLOW_D: 1.8,
    TURN_MAX: 0.78, TURN_TAU: 0.5, K_STEER: 1.5,   // v100：回る速さを約 6 割に（乗り物酔い対策。約束 決定 #98）
    WANDER_A: 0.13,
    CIRC_K: 2.0,
    ARRIVE: 0.75,
    CIRCLE_R: 1.0,
    CIRCLE_T_TAP: 6, CIRCLE_T_POI: Object.freeze([3, 5]),
    CIRCLE_T_PEAK: Object.freeze([9, 11]),
    POI_RECENT: 4,
    TOUR_MAX: 8,
    TAP_SNAP: 0.15,
    // 山（§3.6.1）
    MTN_H: Object.freeze([1.5, 1.1]), MTN_W: Object.freeze([2.2, 1.6]),
    MTN_SUB_U: 1.6,
    FLAT_IN_U: 0.9,
    FLAT_OUT_U: 1.6,
    MTN_SNOWLINE: 0.75,
    MTN_LOOK_U: 0.4,
    MTN_CLEAR: 0.55,
    CAM_GCLEAR: 1.0,
    MTN_HOUSES: 10,
    HUT_SCALE: 0.8,
    HUT_RHO_U: Object.freeze([1.8, 2.3, 2.8, 3.3]), HUT_RHO_MAX_U: 3.8, HUT_DIRS: 12,
    HUT_H: Object.freeze([0.10, 0.80]), HUT_SLOPE: 0.65, HUT_PEAK_U: 0.9, HUT_ROAD_U: 1.0, HUT_GAP_U: 1.2,
    FIR_SLOPE: 0.8, FIR_H: 1.0,
    // 月（§3.12）。ψ(t) = MOON_W·t + MOON_PH0 + MOON_SWAY·sin(MOON_W·t + MOON_PH1)。A が GL17 で選んだ：低め（−25°）・t＝0 ごろ（ψ≒110°〔v99 は 140°。v100 で道すじとカメラが変わり選び直した。決定 #98〕＝−x−z の空。山脈 0 からの帰り道・山脈 2 への行き道の前）でゆっくり
    MOON_R: 26, MOON_W: 0.01,
    MOON_AXIS: Object.freeze([0, 1, 0]), MOON_LAT: -25 * DEG, MOON_PH0: 110 * DEG, MOON_SWAY: 0.7, MOON_PH1: 180 * DEG,
    // サンタ（§3.13）
    SANTA_V: 0.35, SANTA_ALT: 1.6, SANTA_CLEAR: 1.0,
    SANTA_LAND_T: 3, SANTA_ENTER_T: 1.5, SANTA_INSIDE_T: Object.freeze([3, 5]), SANTA_EXIT_T: 1.5, SANTA_UP_T: 3,
    SANTA_WALK_T: 0.9, SANTA_SHRINK_T: 0.6,
    SANTA_DIST_U: Object.freeze([11, 20]), SANTA_AWAY_U: 4, SANTA_TURN_U: 1.5,
    SANTA_RECENT: 6, SANTA_SEED: 0x5A17A,
    // そりの大きさ（render も SANTA_K を読む）・そりの長さの半分（u。render の stats().santaHalf と GW15 が比べる）・煙突とそりの後ろのすき間（決定 #99）
    SANTA_K: 3.2, SANTA_HALF_U: 0.2645, SANTA_CHIM_GAP: 0.06,
    GIFT_MAX: 12, GIFT_T: 90, GIFT_N: Object.freeze([3, 4]),
    // 箱は玄関の前の段のすぐ前（玄関の面から GIFT_FRONT。家の側。決定 #100）・左右に GIFT_SIDE ずつ
    GIFT_FRONT: 0.11, GIFT_SIDE: 0.12,
    // 家の棟と煙突のてっぺん・玄関の面（front。中心から前へ。決定 #100）（作り 0〜2。×0.8 済み。models の userData と同じ数。§4.4）
    HOUSE_TOP: Object.freeze([
      Object.freeze({ ridge: 0.624, cx: -0.16, cz: -0.064, ctop: 0.692, front: 0.192 }),
      Object.freeze({ ridge: 0.72, cx: 0.136, cz: -0.064, ctop: 0.788, front: 0.184 }),
      Object.freeze({ ridge: 0.592, cx: 0.16, cz: -0.064, ctop: 0.66, front: 0.2 }),
    ]),
    LIGHT_HOLD: 30,
    LIGHT_FADE: 1.5,
    SOUND_COOL: 3,
    SHAKE_COOL: 0.95,
    SHAKE_SNOW_UP: Object.freeze([1.0, 2.0]), SHAKE_SNOW_SIDE: 0.8,
    HOP_A: 0.25, HOP_T: 0.6,
    P_STOP: 1.0,
    WOB_A: 0.05, WOB_HZ: 2.2, WOB_T: 0.9,
    CAM_BACK: 2.6, CAM_UP: 2.8, CAM_PITCH: 40 * DEG,
    CAM_TAU_UP: 0.5, CAM_TAU_FWD: 4.8, CAM_TAU_ALT: 1.0,
    CAM_LAG_MAX: 90 * DEG, CAM_LAG_W: 0.5,   // カメラの前とペンギンの前のずれの上限・こえた分を戻す速さ rad/s（circle 以外。決定 #98）
    CAM_YAW_MAX: 0.25, CAM_YAW_ACC: 0.4,   // カメラの前 F が U のまわりに回る速さの上限 rad/s・その速さの変わり方の上限 rad/s²（どのモードでも。乗り物酔い対策。決定 #102）
    CAM_CIRC_MIX: 0.4,   // circle のカメラの U の目当てを、目当ての点から主役の方へ寄せる割合（決定 #98）
    CAM_SHAKE_T: 0.4, CAM_SHAKE_A: 0.06,
    N_SNOW: 1400, N_SNOW_CALM: 560, N_SNOW_MAX: 3000,
    SNOW_FALL: Object.freeze([0.12, 0.30]), SNOW_SWAY: 0.05, K_SNOW: 1.2, SNOW_REST: Object.freeze([3, 6]),
    SNOW_LOCAL: 5.5,
    N_VIL: 6, HOUSES_PER_VIL: 8, MAX_HOUSES: 48,
    HOUSE_S_U: Object.freeze([1.2, 2.2]),
    LAMP_S_U: 0.90, LAMP_OFF_U: 0.28,
    VIL_FIRS: 3,
    FOREST_N: 10, FOREST_RAD_U: Object.freeze([1.5, 3.5]),
    POND_S_U: 2.0,
    STREET_CLEAR_U: 0.52,
    ROAD_GAP: 0.20,
    PLAZA_KEEP_U: 0.75, ITEM_GAP: 0.05,
    STREET_W_U: 0.16, PLAZA_RAD_U: 0.55, POND_RAD_U: 0.8,
    N_PEOPLE: 18, PEOPLE_PER_VIL: 3,
    P_SPEED: Object.freeze([0.10, 0.16]), P_SIDE_U: 0.10, P_START_U: 1.5, P_STEP_HZ: 1.8, P_BOB: 0.012,
    HELP_KEY: 'snowglobe.help',
  });
  const C = CONST;
  const R_P = C.R_P;
  const TAU = 2 * Math.PI;
  // §3.3.2 の floor の ramp の境目（物のふち＋0.10 で 1・＋0.40 で 0）
  const FLOOR_IN = 0.10, FLOOR_OUT = 0.40;
  // 高さ（alt）の上限（山の上：主峰＋ALT_MAX）。repair で切る
  const ALT_TOP = C.MTN_H[0] + C.ALT_MAX;

  // ---------------- 小さな道具 ----------------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const num = (v) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? n : 0; };
  const frac = (v) => v - Math.floor(v);
  function rnd(s) {   // mulberry32（s.rng を進める。s は state か state.santa）
    let a = (s.rng + 0x6D2B79F5) | 0;
    s.rng = a >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // ramp(d; a, b)：d ≦ a で 1・d ≧ b で 0・間は smoothstep
  function ramp(d, a, b) {
    if (d <= a) return 1;
    if (d >= b) return 0;
    const x = (b - d) / (b - a);
    return x * x * (3 - 2 * x);
  }
  // smoothstep（3t² − 2t³。[0,1] に切る）
  function sstep(t) { if (t <= 0) return 0; if (t >= 1) return 1; return t * t * (3 - 2 * t); }
  const acos1 = (c) => Math.acos(c < -1 ? -1 : c > 1 ? 1 : c);
  function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // 向き m から接線 t の方へ表面の距離 sU（u）進んだ向き
  const along = (m, t, sU) => { const a = sU / R_P; return norm3([Math.cos(a) * m[0] + Math.sin(a) * t[0], Math.cos(a) * m[1] + Math.sin(a) * t[1], Math.cos(a) * m[2] + Math.sin(a) * t[2]]); };
  // m から c の方への接線（単位）
  const towards = (m, c) => { const k = dot3(c, m); return norm3([c[0] - k * m[0], c[1] - k * m[1], c[2] - k * m[2]]); };

  // ---------------- クォータニオン（[x, y, z, w]） ----------------
  // 左 L・上 U・前 F（正規直交・右手系：L × U = F）を列にした回転からクォータニオンを作り q へ入れる
  function quatFromBasis(q, Lx, Ly, Lz, Ux, Uy, Uz, Fx, Fy, Fz) {
    const m00 = Lx, m01 = Ux, m02 = Fx, m10 = Ly, m11 = Uy, m12 = Fy, m20 = Lz, m21 = Uz, m22 = Fz;
    const tr = m00 + m11 + m22;
    let x, y, z, w;
    if (tr > 0) {
      const s = 0.5 / Math.sqrt(tr + 1);
      w = 0.25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s;
    } else if (m00 > m11 && m00 > m22) {
      const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
      w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s;
    } else if (m11 > m22) {
      const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
      w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s;
    } else {
      const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
      w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s;
    }
    const l = Math.hypot(x, y, z, w) || 1;
    q[0] = x / l; q[1] = y / l; q[2] = z / l; q[3] = w / l;
    return q;
  }
  // 上 u と前の候補 (fx,fy,fz) から q を作る（前は接平面へ写す。だめなら任意の接線）
  function quatFromUpFwd(q, ux, uy, uz, fx, fy, fz) {
    const k = fx * ux + fy * uy + fz * uz;
    fx -= k * ux; fy -= k * uy; fz -= k * uz;
    let l = Math.hypot(fx, fy, fz);
    if (!(l > 1e-6)) {   // 任意の接線：u といちばん直交に近い軸から
      const ax = Math.abs(ux), ay = Math.abs(uy), az = Math.abs(uz);
      let tx = 0, ty = 0, tz = 0;
      if (ax <= ay && ax <= az) tx = 1; else if (ay <= az) ty = 1; else tz = 1;
      const k2 = tx * ux + ty * uy + tz * uz;
      fx = tx - k2 * ux; fy = ty - k2 * uy; fz = tz - k2 * uz;
      l = Math.hypot(fx, fy, fz);
    }
    fx /= l; fy /= l; fz /= l;
    // 左 = u × f
    const Lx = uy * fz - uz * fy, Ly = uz * fx - ux * fz, Lz = ux * fy - uy * fx;
    return quatFromBasis(q, Lx, Ly, Lz, ux, uy, uz, fx, fy, fz);
  }

  // ---------------- 道・広場（§3.6 の 1・2。山の式が使うので先に決める） ----------------
  const STREETS = [
    { n: [1, 0, 0], e1: [0, 1, 0], e2: [0, 0, 1] },
    { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] },
    { n: [0, 1, 0], e1: [0, 0, 1], e2: [1, 0, 0] },
  ];
  const PLAZAS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const S0X = STREETS[0].n[0], S0Y = STREETS[0].n[1], S0Z = STREETS[0].n[2];
  const S1X = STREETS[1].n[0], S1Y = STREETS[1].n[1], S1Z = STREETS[1].n[2];
  const S2X = STREETS[2].n[0], S2Y = STREETS[2].n[1], S2Z = STREETS[2].n[2];

  // ---------------- 山（§3.6.1。山脈 4・峰 12。決まった手順） ----------------
  const RANGE_SIGNS = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  const RANGES = [], PEAKS = [];
  RANGE_SIGNS.forEach((sg, r) => {
    const m = norm3(sg);
    // となりの広場 3 つ（m との内積が正）のうち番号の小さい 2 つ（a が小さい方）
    const adj = PLAZAS.map((c, i) => [i, dot3(c, m)]).filter((x) => x[1] > 1e-9).map((x) => x[0]).sort((a, b) => a - b).slice(0, 2);
    RANGES.push({ m, peaks: [3 * r, 3 * r + 1, 3 * r + 2] });
    PEAKS.push({ n: m, H: C.MTN_H[0], W: C.MTN_W[0], range: r });
    for (const pi of adj) PEAKS.push({ n: along(m, towards(m, PLAZAS[pi]), C.MTN_SUB_U), H: C.MTN_H[1], W: C.MTN_W[1], range: r });
  });
  const NPK = PEAKS.length;
  const PK_X = new Float64Array(NPK), PK_Y = new Float64Array(NPK), PK_Z = new Float64Array(NPK);
  const PK_H = new Float64Array(NPK), PK_W = new Float64Array(NPK), PK_COS = new Float64Array(NPK);
  PEAKS.forEach((p, i) => { PK_X[i] = p.n[0]; PK_Y[i] = p.n[1]; PK_Z[i] = p.n[2]; PK_H[i] = p.H; PK_W[i] = p.W; PK_COS[i] = Math.cos(p.W / R_P); });
  const RG_X = RANGES.map((r) => r.m[0]), RG_Y = RANGES.map((r) => r.m[1]), RG_Z = RANGES.map((r) => r.m[2]);
  // 山脈の峰の届く範囲（中心から）：主峰の W と 副峰のずれ＋W の大きい方
  const RG_COS = Math.cos((Math.max(C.MTN_W[0], C.MTN_SUB_U + C.MTN_W[1]) + 1e-6) / R_P);
  const FLAT_SIN_IN = Math.sin(C.FLAT_IN_U / R_P);
  const FLAT_SPAN = C.FLAT_OUT_U - C.FLAT_IN_U;
  // 単位の向き (x,y,z) の地面の高さ（u）
  function heightN(x, y, z) {
    // 3 本の道からの表面の距離のいちばん小さい物（|p·n| の最小 → asin）
    let m = Math.abs(x * S0X + y * S0Y + z * S0Z);
    const m1 = Math.abs(x * S1X + y * S1Y + z * S1Z), m2 = Math.abs(x * S2X + y * S2Y + z * S2Z);
    if (m1 < m) m = m1;
    if (m2 < m) m = m2;
    if (m <= FLAT_SIN_IN) return 0;   // 道から FLAT_IN_U の中は平ら
    let raw = 0;
    for (let r = 0; r < 4; r++) {
      if (x * RG_X[r] + y * RG_Y[r] + z * RG_Z[r] <= RG_COS) continue;
      for (let i = 3 * r; i < 3 * r + 3; i++) {
        const d = x * PK_X[i] + y * PK_Y[i] + z * PK_Z[i];
        if (d <= PK_COS[i]) continue;
        const v = PK_H[i] * sstep(1 - R_P * acos1(d) / PK_W[i]);
        if (v > raw) raw = v;   // 和でなく最大（峰の間に谷と鞍部）
      }
    }
    if (raw <= 0) return 0;
    const dR = R_P * Math.asin(m > 1 ? 1 : m);
    return raw * sstep((dR - C.FLAT_IN_U) / FLAT_SPAN);
  }
  // 公開：height(x, y, z) → h（長さで割ってから測る。数でない・長さ 0 は 0）
  function height(x, y, z) {
    if (!(fin(x) && fin(y) && fin(z))) return 0;
    const l = Math.hypot(x, y, z);
    if (!(l > 0) || !Number.isFinite(l)) return 0;
    return heightN(x / l, y / l, z / l);
  }
  // 坂 |∇h|（表面にそって ±0.002 u の差分）
  const SLOPE_D = 0.002;
  function slopeN(p) {
    let b1 = cross3([0, 1, 0], p);
    if (Math.hypot(b1[0], b1[1], b1[2]) < 1e-6) b1 = cross3([1, 0, 0], p);
    b1 = norm3(b1);
    const b2 = cross3(p, b1);
    const dh = (t) => { const a = along(p, t, SLOPE_D), b = along(p, t.map((v) => -v), SLOPE_D); return (heightN(a[0], a[1], a[2]) - heightN(b[0], b[1], b[2])) / (2 * SLOPE_D); };
    return Math.hypot(dh(b1), dh(b2));
  }

  // ---------------- 町（§3.6。村 6＋山の家 10＋林。距離は u。決まった手順で作り、深く凍らせる） ----------------
  function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) deepFreeze(o[k]); }
    return o;
  }
  const KIND = {   // r・h・ayUp・reach・light（§3.6 の表）
    church: { r: 0.45, h: 0.9, ayUp: 0.55, reach: 0.8, light: true },
    tree: { r: 0.40, h: 0.9, ayUp: 0.88, reach: 0.6, light: true },
    snowman: { r: 0.22, h: 0.55, ayUp: 0.42, reach: 0.5, light: true },
    house: { r: 0.32, h: 0.80, ayUp: 0.40, reach: 0.6, light: true },
    hut: { r: 0.26, h: 0.64, ayUp: 0.32, reach: 0.6, light: true },
    lamp: { r: 0.08, h: 0.75, ayUp: 0.70, reach: 0.5, light: true },
    fir: { r: 0.25, h: 0.70, ayUp: 0, reach: 0, light: false },
  };
  function buildWorld() {
    const streets = STREETS, plazas = PLAZAS;
    const sdist = (a, b) => R_P * acos1(dot3(a, b));
    const streetDist = (p) => { let m = Infinity; for (const s of streets) m = Math.min(m, R_P * Math.asin(Math.min(1, Math.abs(dot3(p, s.n))))); return m; };
    // 前＝いちばん近い道の上の点の方への接線（v97 のまま）
    const faceOf = (p) => {
      let best = streets[0], bd = Infinity;
      for (const s of streets) { const d = Math.abs(dot3(p, s.n)); if (d < bd) { bd = d; best = s; } }
      const sg = dot3(p, best.n) >= 0 ? -1 : 1;
      const k = dot3(best.n, p);
      return norm3([sg * (best.n[0] - k * p[0]), sg * (best.n[1] - k * p[1]), sg * (best.n[2] - k * p[2])]);
    };
    const placed = [];   // { p, r }（街灯・池も含む）
    const plazaKeep = C.PLAZA_RAD_U + C.PLAZA_KEEP_U;
    const streetKeep = (r) => Math.max(C.STREET_CLEAR_U, r + C.ROAD_GAP);
    // 置ける条件（§3.6 の 3。街灯の他のすべて）
    const canPlace = (p, r) => {
      if (streetDist(p) < streetKeep(r)) return false;
      for (const q of plazas) if (sdist(p, q) < plazaKeep) return false;
      for (const o of placed) if (sdist(p, o.p) < r + o.r + C.ITEM_GAP) return false;
      return true;
    };
    // 村（§3.6 の 2）：広場 c・通る道 k1 < k2・腕 4 本の接線
    const villages = plazas.map((c) => {
      const ks = [0, 1, 2].filter((k) => Math.abs(dot3(c, streets[k].n)) < 1e-12);
      const tOf = (k) => { const s = streets[k], a = Math.atan2(dot3(c, s.e2), dot3(c, s.e1)); return [-Math.sin(a) * s.e1[0] + Math.cos(a) * s.e2[0], -Math.sin(a) * s.e1[1] + Math.cos(a) * s.e2[1], -Math.sin(a) * s.e1[2] + Math.cos(a) * s.e2[2]]; };
      const t1 = tOf(ks[0]), t2 = tOf(ks[1]);
      const arms = [{ k: ks[0], t: t1 }, { k: ks[1], t: t2 }, { k: ks[0], t: t1.map((v) => -v) }, { k: ks[1], t: t2.map((v) => -v) }];
      return { c, ks, arms };
    });
    // 腕 j の上の、広場から表面の距離 s・道から横へ o（+n 側を正）の点
    const armPoint = (V, j, sU, oU) => {
      const A = V.arms[j], n = streets[A.k].n, a = sU / R_P, b = oU / R_P;
      const q = [Math.cos(a) * V.c[0] + Math.sin(a) * A.t[0], Math.cos(a) * V.c[1] + Math.sin(a) * A.t[1], Math.cos(a) * V.c[2] + Math.sin(a) * A.t[2]];
      return norm3([Math.cos(b) * q[0] + Math.sin(b) * n[0], Math.cos(b) * q[1] + Math.sin(b) * n[1], Math.cos(b) * q[2] + Math.sin(b) * n[2]]);
    };
    // 4-1. 街灯 24（条件なしで先に置く）
    const lamps = [];
    for (let v = 0; v < C.N_VIL; v++) {
      for (let j = 0; j < 4; j++) {
        const p = armPoint(villages[v], j, C.LAMP_S_U, j % 2 === 0 ? C.LAMP_OFF_U : -C.LAMP_OFF_U);
        lamps.push({ p, vil: v });
        placed.push({ p, r: KIND.lamp.r });
      }
    }
    // 4-2. 村の候補（村ごと 16：内外 → 側 → 腕 の順）。点は種類（r）ごとに道からの はなれを変える
    const NC = 16;
    const used = villages.map(() => new Array(NC).fill(false));
    const candPoint = (v, i, r) => {
      const si = Math.floor(i / 8), side = Math.floor(i / 4) % 2, j = i % 4;
      const o = (streetKeep(r) + 0.02) * (side === 0 ? 1 : -1);
      return armPoint(villages[v], j, C.HOUSE_S_U[si], o);
    };
    // 村 v の候補を番号順に試し、置ける最初の物を置く
    const placeIn = (v, kind) => {
      const r = KIND[kind].r;
      for (let i = 0; i < NC; i++) {
        if (used[v][i]) continue;
        const p = candPoint(v, i, r);
        if (!canPlace(p, r)) continue;
        used[v][i] = true;
        placed.push({ p, r });
        return p;
      }
      return null;
    };
    const church = placeIn(2, 'church');
    const tree = placeIn(4, 'tree');
    const snowmen = [[1, placeIn(1, 'snowman')], [1, placeIn(1, 'snowman')], [5, placeIn(5, 'snowman')], [5, placeIn(5, 'snowman')]];
    // 4-6. こおった池：村 3（−y）の広場から、腕 0 と腕 1 の間へ POND_S_U（条件を確かめず置く）
    const V3 = villages[3], pd = norm3([V3.arms[0].t[0] + V3.arms[1].t[0], V3.arms[0].t[1] + V3.arms[1].t[1], V3.arms[0].t[2] + V3.arms[1].t[2]]);
    const pa = C.POND_S_U / R_P;
    const pondN = norm3([Math.cos(pa) * V3.c[0] + Math.sin(pa) * pd[0], Math.cos(pa) * V3.c[1] + Math.sin(pa) * pd[1], Math.cos(pa) * V3.c[2] + Math.sin(pa) * pd[2]]);
    placed.push({ p: pondN, r: C.POND_RAD_U });
    // 4-7. 家：村 0〜5 の順に HOUSES_PER_VIL まで（全部で MAX_HOUSES まで）
    const houses = [];
    for (let v = 0; v < C.N_VIL; v++) {
      let nv = 0;
      while (nv < C.HOUSES_PER_VIL && houses.length < C.MAX_HOUSES) {
        const p = placeIn(v, 'house');
        if (!p) break;
        houses.push({ p, vil: v }); nv++;
      }
    }
    // 4-8. 村の小さな もみの木：残りの候補を番号順に VIL_FIRS まで
    const firs = [];
    for (let v = 0; v < C.N_VIL; v++) {
      for (let nv = 0; nv < C.VIL_FIRS; nv++) {
        const p = placeIn(v, 'fir');
        if (!p) break;
        firs.push({ p, vil: v });
      }
    }
    // 接平面の基底（林・山の家）：b1 = normalize(n_y × m)（m に平行なら n_x × m）・b2 = m × b1
    const basisOf = (m) => {
      let b1 = cross3([0, 1, 0], m);
      if (Math.hypot(b1[0], b1[1], b1[2]) < 1e-9) b1 = cross3([1, 0, 0], m);
      b1 = norm3(b1);
      return [b1, cross3(m, b1)];
    };
    const disk = (m, b1, b2, rhoU, th) => {
      const rho = rhoU / R_P;
      const d = [Math.cos(th) * b1[0] + Math.sin(th) * b2[0], Math.cos(th) * b1[1] + Math.sin(th) * b2[1], Math.cos(th) * b1[2] + Math.sin(th) * b2[2]];
      return norm3([Math.cos(rho) * m[0] + Math.sin(rho) * d[0], Math.cos(rho) * m[1] + Math.sin(rho) * d[1], Math.cos(rho) * m[2] + Math.sin(rho) * d[2]]);
    };
    // 4-9. 山の家 10 軒（山脈 0〜3 の順。3・2・3・2 軒）
    const huts = [];
    const HUT_PER = [3, 2, 3, 2];
    const rhos = C.HUT_RHO_U.slice();
    for (let rr = rhos[rhos.length - 1] + 0.5; rr <= C.HUT_RHO_MAX_U + 1e-9; rr += 0.5) rhos.push(rr);
    for (let r = 0; r < RANGES.length; r++) {
      const m = RANGES[r].m, [b1, b2] = basisOf(m);
      let got = 0;
      // 足りなければ ρ を足す（はじめは HUT_RHO_U の 4 つ。だめなら 0.5 u おきに HUT_RHO_MAX_U まで）
      for (let nr = C.HUT_RHO_U.length; nr <= rhos.length && got < HUT_PER[r]; nr++) {
        const cands = [];
        for (let ri = 0; ri < nr; ri++) {
          for (let j = 0; j < C.HUT_DIRS; j++) {
            const p = disk(m, b1, b2, rhos[ri], j * TAU / C.HUT_DIRS);
            const h = heightN(p[0], p[1], p[2]);
            if (h < C.HUT_H[0] || h > C.HUT_H[1]) continue;
            if (slopeN(p) > C.HUT_SLOPE) continue;
            if (PEAKS.some((q) => sdist(p, q.n) < C.HUT_PEAK_U)) continue;
            if (streetDist(p) < C.HUT_ROAD_U) continue;
            cands.push({ p, h, idx: ri * C.HUT_DIRS + j });
          }
        }
        cands.sort((a, b) => a.h - b.h || a.idx - b.idx);
        for (const cd of cands) {
          if (got >= HUT_PER[r]) break;
          if (huts.some((u) => sdist(cd.p, u.p) < C.HUT_GAP_U)) continue;
          if (!canPlace(cd.p, KIND.hut.r)) continue;
          placed.push({ p: cd.p, r: KIND.hut.r });
          huts.push({ p: cd.p, range: r });
          got++;
        }
      }
    }
    // 4-10. 林：8 つの雪原（三角）の中心ごとに FOREST_N 点（黄金角）。山の坂 > FIR_SLOPE か h > FIR_H には置かない
    const signs = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]];
    for (const sg of signs) {
      const m = norm3(sg), [b1, b2] = basisOf(m);
      for (let i = 0; i < C.FOREST_N; i++) {
        const rhoU = C.FOREST_RAD_U[0] + (C.FOREST_RAD_U[1] - C.FOREST_RAD_U[0]) * (i + 0.5) / C.FOREST_N, th = i * 2.39996;
        const p = disk(m, b1, b2, rhoU, th);
        if (!canPlace(p, KIND.fir.r)) continue;
        const h = heightN(p[0], p[1], p[2]);
        if (h > C.FIR_H || (h > 0 && slopeN(p) > C.FIR_SLOPE)) continue;
        placed.push({ p, r: KIND.fir.r });
        firs.push({ p, vil: -1 });
      }
    }
    // SCENE（並び：教会・大きな木・雪だるま 0〜3・家…・山の家 0〜9・街灯 0〜23・小さな木…）
    const items = [];
    const add = (id, kind, v, n, k, vil, range) => {
      const K = KIND[kind], f = faceOf(n), L = cross3(n, f);   // 左 ＝ n × f
      // 足もとの地面の高さ g ＝ 中心と 前後左右へ r の 4 点の h の最小（§3.6 の 7）
      let g = heightN(n[0], n[1], n[2]);
      for (const t of [f, L, f.map((x) => -x), L.map((x) => -x)]) { const q = along(n, t, K.r); g = Math.min(g, heightN(q[0], q[1], q[2])); }
      let chim = null, roof = null, rl = null;
      if (kind === 'house' || kind === 'hut') {
        const T = C.HOUSE_TOP[v % 3], sc = kind === 'hut' ? C.HUT_SCALE : 1, b = R_P + g;
        chim = [0, 1, 2].map((i) => b * n[i] + T.ctop * sc * n[i] + T.cx * sc * L[i] + T.cz * sc * f[i]);
        roof = [0, 1, 2].map((i) => (b + T.ridge * sc) * n[i]);
        rl = L.slice();
      }
      items.push({ id, kind, v, vil, range, nx: n[0], ny: n[1], nz: n[2], fx: f[0], fy: f[1], fz: f[2], r: K.r, h: K.h, ayUp: K.ayUp, reach: K.reach, k, light: K.light, g, chim, roof, rl });
    };
    if (church) add('church', 'church', 0, church, 0, 2, -1);
    if (tree) add('tree', 'tree', 0, tree, 0, 4, -1);
    let si = 0;
    for (const [v, n] of snowmen) if (n) add('snowman' + si++, 'snowman', 0, n, 0, v, -1);
    houses.forEach((h, i) => add('house' + i, 'house', i, h.p, i % 5, h.vil, -1));
    huts.forEach((h, i) => add('hut' + i, 'hut', i, h.p, i % 5, -1, h.range));
    lamps.forEach((l, i) => add('lamp' + i, 'lamp', 0, l.p, i % 5, l.vil, -1));
    firs.forEach((f, i) => add('fir' + i, 'fir', 0, f.p, 0, f.vil, -1));
    // 歩く人の始めの値（§3.7。18 人）
    const people0 = [];
    for (let i = 0; i < C.N_PEOPLE; i++) {
      const v = Math.floor(i / C.PEOPLE_PER_VIL), j = i % C.PEOPLE_PER_VIL, V = villages[v];
      const sk = j === 1 ? V.ks[1] : V.ks[0], st = streets[sk];
      const ac = Math.atan2(dot3(V.c, st.e2), dot3(V.c, st.e1));
      let a = ac + (j === 2 ? -1 : 1) * C.P_START_U / R_P;
      a -= TAU * Math.floor(a / TAU);
      const sp = (C.P_SPEED[0] + (C.P_SPEED[1] - C.P_SPEED[0]) * frac(i * 0.618)) / R_P;
      const vv = i % 2 === 0 ? sp : -sp;
      people0.push({ s: sk, a, v: vv, side: -Math.sign(vv) * C.P_SIDE_U / R_P, ph: 0, stopT: 0 });
    }
    return deepFreeze({
      R_P, streets, plazas,
      villages: villages.map((V) => ({ n: V.c, s: V.ks })),
      pond: { n: pondN, rad: C.POND_RAD_U / R_P, radU: C.POND_RAD_U },
      ranges: RANGES, peaks: PEAKS,
      items, people0,
    });
  }
  const WORLD = buildWorld();
  const SCENE = WORLD.items;
  const NS = SCENE.length;
  // 物ごとの前もって計算する数（cos の境目。acos を毎刻み呼ばないため）
  const I_NX = new Float64Array(NS), I_NY = new Float64Array(NS), I_NZ = new Float64Array(NS), I_G = new Float64Array(NS);
  const I_COS_ALT = new Float64Array(NS), I_COS_REACH = new Float64Array(NS);
  let CHURCH_I = -1, TREE_I = -1;
  const HOME_LIGHTS = [], HOME_HOUSES = [], HUTS_OF = [[], [], [], []], SANTA_HOUSES = [];
  for (let k = 0; k < NS; k++) {
    const o = SCENE[k];
    I_NX[k] = o.nx; I_NY[k] = o.ny; I_NZ[k] = o.nz; I_G[k] = o.g;
    I_COS_ALT[k] = Math.cos(Math.min(Math.PI, (o.r + Math.max(C.ALT_NEAR, FLOOR_OUT)) / R_P));
    I_COS_REACH[k] = o.light ? Math.cos(o.reach / R_P) : 2;   // 2 は「入らない」
    if (o.kind === 'church') CHURCH_I = k;
    if (o.kind === 'tree') TREE_I = k;
    if (o.vil === 2 && o.light && o.kind !== 'church') HOME_LIGHTS.push(k);
    if (o.vil === 2 && o.kind === 'house') HOME_HOUSES.push(k);
    if (o.kind === 'hut') HUTS_OF[o.range].push(k);
    if (o.kind === 'house' || o.kind === 'hut') SANTA_HOUSES.push(k);
  }
  // そりの降りる向き（家ごと。決定 #99）：棟の真ん中から棟にそって煙突と反対の側へ
  // ずらす量 ＝ max(0, SANTA_HALF_U ＋ SANTA_CHIM_GAP − 煙突までの棟にそった距離)。前（そりの向き）も煙突と反対＝煙突はそりの後ろ
  const SANTA_LN = new Float64Array(NS * 3), SANTA_LF = new Float64Array(NS * 3), SANTA_SHIFT = new Float64Array(NS);
  for (const k of SANTA_HOUSES) {
    const o = SCENE[k], n = [o.nx, o.ny, o.nz], L = o.rl;
    const cx = o.chim[0] * L[0] + o.chim[1] * L[1] + o.chim[2] * L[2];   // 煙突の棟にそった位置（符号つき）
    const away = cx >= 0 ? L.map((x) => -x) : L.slice();
    const sh = Math.max(0, C.SANTA_HALF_U + C.SANTA_CHIM_GAP - Math.abs(cx));
    const p = along(n, away, sh);
    // 前 ＝ 降りる点での away の向き（接平面へ写す）
    const d = away[0] * p[0] + away[1] * p[1] + away[2] * p[2];
    let fx = away[0] - d * p[0], fy = away[1] - d * p[1], fz = away[2] - d * p[2];
    const fl = Math.hypot(fx, fy, fz);
    SANTA_LN.set(p, k * 3); SANTA_LF.set([fx / fl, fy / fl, fz / fl], k * 3); SANTA_SHIFT[k] = sh;
  }
  const STREET_N = WORLD.streets.map((s) => s.n), STREET_E1 = WORLD.streets.map((s) => s.e1), STREET_E2 = WORLD.streets.map((s) => s.e2);

  // 主役の始めの形：教会の上空・前は大きな もみの木の方へ
  const START_Q = new Float64Array(4);
  (function () {
    const c = SCENE[CHURCH_I], t = SCENE[TREE_I];
    quatFromUpFwd(START_Q, c.nx, c.ny, c.nz, t.nx, t.ny, t.nz);
  })();

  // ---------------- 前もって計算する数 ----------------
  const E_ALT = Math.exp(-STEP / C.ALT_TAU);
  const E_V = Math.exp(-STEP / C.V_TAU);
  const E_TURN = Math.exp(-STEP / C.TURN_TAU);
  const E_SNOW = Math.exp(-C.K_SNOW * STEP);
  const E_SWIM = Math.exp(-STEP / C.SWIM_TAU);
  const E_PITCH = Math.exp(-STEP / C.PITCH_TAU);
  const E_CALT = Math.exp(-STEP / C.CAM_TAU_ALT);
  const A_UP = 1 - Math.exp(-STEP / C.CAM_TAU_UP);
  const A_FWD = 1 - Math.exp(-STEP / C.CAM_TAU_FWD);
  const COS_ARRIVE = Math.cos(C.ARRIVE / R_P);
  const COS_LAG = Math.cos(C.CAM_LAG_MAX), LAG_STEP = C.CAM_LAG_W * STEP;
  const YAW_DW = C.CAM_YAW_ACC * STEP;
  // 先読みの点（前へ j·MTN_LOOK_U。j = 0〜4）
  const LOOK_C = new Float64Array(5), LOOK_S = new Float64Array(5);
  for (let j = 0; j < 5; j++) { LOOK_C[j] = Math.cos(j * C.MTN_LOOK_U / R_P); LOOK_S[j] = Math.sin(j * C.MTN_LOOK_U / R_P); }
  // 雪の粒ごとの性質（番号だけで決まる）
  const S_FALL = new Float32Array(C.N_SNOW_MAX), S_W = new Float32Array(C.N_SNOW_MAX), S_PH = new Float32Array(C.N_SNOW_MAX);
  for (let i = 0; i < C.N_SNOW_MAX; i++) {
    S_FALL[i] = C.SNOW_FALL[0] + (C.SNOW_FALL[1] - C.SNOW_FALL[0]) * frac(i * 0.6180339887 + 0.137);
    S_W[i] = 0.5 + 0.9 * frac(i * 0.7548776662 + 0.311);
    S_PH[i] = TAU * frac(i * 0.5698402910 + 0.071);
  }
  // 雪：この半径より内の粒だけ地面の高さを測る（ほかは h ＝ 0 と見る）
  const R_MTN = R_P + C.MTN_H[0] + 0.02;
  // cam.back・up・pitch の範囲（repair で切る）
  const CAM_BACK_LIM = [1.2, 5], CAM_UP_LIM = [0.5, 3], CAM_PITCH_LIM = [10 * DEG, 70 * DEG];
  const SNOW_IN = R_P + 0.02, SNOW_OUT = C.R_GLASS - 0.1, SNOW_FALLBACK = C.R_GLASS - 0.2;
  const rand2 = (s, ab) => ab[0] + (ab[1] - ab[0]) * rnd(s);

  function loadHelp(raw) { return raw === '1'; }

  // ---------------- 主役（chick＝ペンギン）の書き出し（q と alt から x,y,z・u・f） ----------------
  function writeChick(c) {
    const q = c.q, x = q[0], y = q[1], z = q[2], w = q[3];
    const ux = 2 * (x * y - w * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + w * x);
    const fx = 2 * (x * z + w * y), fy = 2 * (y * z - w * x), fz = 1 - 2 * (x * x + y * y);
    const rr = R_P + c.alt;
    c.ux = ux; c.uy = uy; c.uz = uz; c.fx = fx; c.fy = fy; c.fz = fz;
    c.x = rr * ux; c.y = rr * uy; c.z = rr * uz;
  }
  function normQ(q) {
    const l = Math.hypot(q[0], q[1], q[2], q[3]);
    q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
  }

  // ---------------- 高さ（§3.3.2） ----------------
  // 先読み Gq：足もと u から前 f の方へ表面の距離 j·MTN_LOOK_U（j = 0〜4）の点の height の最大。gFoot に足もとの h（作り置き）
  let gFoot = 0;
  function lookAhead(ux, uy, uz, fx, fy, fz) {
    let m = 0;
    for (let j = 0; j < 5; j++) {
      const c = LOOK_C[j], sn = LOOK_S[j];
      const h = heightN(c * ux + sn * fx, c * uy + sn * fy, c * uz + sn * fz);
      if (j === 0) gFoot = h;
      if (h > m) m = h;
    }
    return m;
  }
  // 足もとの向き (ux,uy,uz) で lift と floor を求め、altLift・altFloor に入れる（作り置き）。hf は足もとの h
  let altLift = 0, altFloor = 0;
  function liftFloor(ux, uy, uz, hf) {
    let lift = 0, floor = hf + C.ALT_MIN;
    for (let k = 0; k < NS; k++) {
      const d0 = I_NX[k] * ux + I_NY[k] * uy + I_NZ[k] * uz;
      if (d0 <= I_COS_ALT[k]) continue;
      const o = SCENE[k], d = R_P * acos1(d0), g = I_G[k];
      const l = g + (o.h + C.ALT_CLEAR) * ramp(d, o.r, o.r + C.ALT_NEAR);
      if (l > lift) lift = l;
      const f = g + (o.h + C.ALT_FLOOR) * ramp(d, o.r + FLOOR_IN, o.r + FLOOR_OUT);
      if (f > floor) floor = f;
    }
    altLift = lift; altFloor = floor;
  }
  function swimOf(c) { return c.swA * Math.sin(c.sw); }
  function hopOf(c) { return c.hopT > 0 ? C.HOP_A * Math.sin(Math.PI * (1 - c.hopT / C.HOP_T)) : 0; }
  // altBase は変えず、今の位置で alt を決める
  function settleAlt(s) {
    const c = s.chick;
    writeChick(c);
    const gq = lookAhead(c.ux, c.uy, c.uz, c.fx, c.fy, c.fz);
    liftFloor(c.ux, c.uy, c.uz, gFoot);
    c.alt = clamp(c.altBase + swimOf(c) + hopOf(c), altFloor, gq + C.ALT_MAX);
    writeChick(c);
  }

  // ---------------- 旅の道すじ（§3.3.4。tour・nextWay・makeLap） ----------------
  function pushRecent(s, k) {
    const r = s.recent;
    for (let i = r.length - 1; i > 0; i--) r[i] = r[i - 1];
    r[0] = k;
  }
  const isPeakWay = (v) => v <= -2 && v >= -1 - NPK;
  const isMainPeak = (v) => isPeakWay(v) && (-2 - v) % 3 === 0;
  const validWay = (v) => Number.isInteger(v) && ((v >= 0 && v < NS && SCENE[v].light) || isPeakWay(v));
  // 目当てを経由点 v に（v ≧ 0：SCENE の物・v ≦ −2：峰）。物なら recent に入れる
  function setGoal(s, v) {
    const g = s.goal;
    if (v <= -2) {
      const p = PEAKS[-2 - v].n;
      g.x = p[0] * R_P; g.y = p[1] * R_P; g.z = p[2] * R_P; g.k = -1;
      return;
    }
    g.x = I_NX[v] * R_P; g.y = I_NY[v] * R_P; g.z = I_NZ[v] * R_P; g.k = v;
    pushRecent(s, v);
  }
  // 配列 list から乱数で 1 つ（ex に入っている物は除く。全部だめなら list の先頭）
  function pickFrom(s, list, ex) {
    let n = 0;
    for (const k of list) if (!ex.includes(k)) n++;
    if (n === 0) return list[0];
    let x = Math.floor(rnd(s) * n);
    for (const k of list) { if (ex.includes(k)) continue; if (x-- === 0) return k; }
    return list[0];
  }
  // 1 周を作る（§3.3.4 の表）。lap が偶数なら山脈 0、奇数なら山脈 2
  function makeLap(s) {
    const T = s.tour, way = T.way;
    const rg = T.lap % 2 === 0 ? 0 : 2;
    const prev = [way[5], way[6]].filter((v) => v >= 0);
    let n = 0;
    way[n++] = pickFrom(s, HOME_LIGHTS, prev);                       // 0：元の街の灯りのある物（教会と直前の周の 5・6 番を除く）
    way[n++] = -2 - 3 * rg;                                           // 1：主峰
    way[n++] = -2 - (3 * rg + 1 + (rnd(s) < 0.5 ? 0 : 1));            // 2：副峰 a か b（稜線を越える）
    const h1 = pickFrom(s, HUTS_OF[rg], []);
    way[n++] = h1;                                                    // 3：山の家
    if (HUTS_OF[rg].length > 1) way[n++] = pickFrom(s, HUTS_OF[rg], [h1]);   // 4：同じ山脈のもう 1 軒
    way[n++] = pickFrom(s, HOME_HOUSES, [way[0]]);                   // 5：元の街の家（0 番とちがう物）
    way[n++] = CHURCH_I;
    T.n = n;
    for (let i = n; i < way.length; i++) way[i] = -1;
    T.i = 0;
  }
  // 今の経由点へ向かう（i は進めない）
  function backToWay(s) {
    const T = s.tour;
    const pick = T.way[T.i];
    setGoal(s, pick);
    s.mode = 'wander';
    s.goal.t = 0;
  }
  // 次の経由点へ（周の終わりなら次の周を作る）
  function nextWay(s) {
    const T = s.tour;
    T.i += 1;
    if (T.i >= T.n) { T.lap += 1; makeLap(s); }
    T.tap = 0;
    const pick = T.way[T.i];
    setGoal(s, pick);
    s.mode = 'wander';
    s.goal.t = 0;
  }

  // ---------------- 雪（§3.5。カメラのまわりだけ） ----------------
  // 雪のためのカメラの位置・見る向き v・水平の前 Fh・横 S（ゆれなし）。stepCam のあと毎刻み・create で出す（作り置き）
  const CAMP = new Float64Array(3), CAMV = new Float64Array(3), CAMH = new Float64Array(3), CAMS = new Float64Array(3);
  const camTmp = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, ux: 0, uy: 0, uz: 0 };
  // 置き直す殻（カメラからの距離）：render の SNOW_FADE（4.5 → 5.5 で粒が小さくなる）の範囲なので、急に現れない
  const SNOW_RE_IN = 4.5, SNOW_RE_IN3 = SNOW_RE_IN * SNOW_RE_IN * SNOW_RE_IN;
  function updateCamP(s) {
    camPose(s, camTmp, false);
    CAMP[0] = camTmp.x; CAMP[1] = camTmp.y; CAMP[2] = camTmp.z;
    const vx = (camTmp.tx - camTmp.x) / 5, vy = (camTmp.ty - camTmp.y) / 5, vz = (camTmp.tz - camTmp.z) / 5;
    const p = s.cam.pitch, cp = Math.cos(p), sp = Math.sin(p);
    CAMV[0] = vx; CAMV[1] = vy; CAMV[2] = vz;
    CAMH[0] = cp * vx + sp * camTmp.ux; CAMH[1] = cp * vy + sp * camTmp.uy; CAMH[2] = cp * vz + sp * camTmp.uz;   // Fh
    CAMS[0] = vy * camTmp.uz - vz * camTmp.uy; CAMS[1] = vz * camTmp.ux - vx * camTmp.uz; CAMS[2] = vx * camTmp.uy - vy * camTmp.ux;   // v × up（右）
  }
  // 半径 r の点 (x,y,z) の地面の半径（R_P + h。R_MTN より外の粒は h ＝ 0 と見る）
  function groundR(x, y, z, r) { return r < R_MTN ? R_P + heightN(x / r, y / r, z / r) : R_P; }
  function snowOk(x, y, z) {
    const dx = x - CAMP[0], dy = y - CAMP[1], dz = z - CAMP[2];
    if (dx * dx + dy * dy + dz * dz > C.SNOW_LOCAL * C.SNOW_LOCAL) return false;
    const r = Math.sqrt(x * x + y * y + z * z);
    if (!(r > 0) || r > SNOW_OUT) return false;
    return r >= groundR(x, y, z, r) + 0.02;
  }
  // 粒 i を置く。
  //   ahead が false（create）：カメラのまわりの球の一様な点。8 回で決まらなければ中心から R_GLASS − 0.2 へ写す
  //   ahead が true（置き直し）：カメラの見る向きの半球の、カメラから 4.5〜5.5 の殻の一様な点。8 回で決まらなければ
  //     カメラから水平の前（横へ ±0.6 rad）へ 4.5 の点。それでも置ける所でなければ中心からの半径を [地面 + 0.02, R_GLASS − 0.2] に切る
  function placeSnow(s, i, ahead) {
    const P = s.snow.pos, V = s.snow.vel, R = C.SNOW_LOCAL;
    let x = 0, y = 0, z = 0, ok = false;
    for (let t = 0; t < 8 && !ok; t++) {
      let ax, ay, az, l2;
      do { ax = rnd(s) * 2 - 1; ay = rnd(s) * 2 - 1; az = rnd(s) * 2 - 1; l2 = ax * ax + ay * ay + az * az; } while (l2 > 1 || l2 < 1e-6);
      let d = R;
      if (ahead) {
        const l = Math.sqrt(l2);
        ax /= l; ay /= l; az /= l;
        if (ax * CAMV[0] + ay * CAMV[1] + az * CAMV[2] < 0) { ax = -ax; ay = -ay; az = -az; }
        d = Math.cbrt(SNOW_RE_IN3 + (R * R * R - SNOW_RE_IN3) * rnd(s));
      }
      x = CAMP[0] + ax * d; y = CAMP[1] + ay * d; z = CAMP[2] + az * d;
      ok = snowOk(x, y, z);
    }
    if (!ok && ahead) {
      const a = (rnd(s) * 2 - 1) * 0.6, ca = Math.cos(a), sa = Math.sin(a);
      x = CAMP[0] + SNOW_RE_IN * (ca * CAMH[0] + sa * CAMS[0]);
      y = CAMP[1] + SNOW_RE_IN * (ca * CAMH[1] + sa * CAMS[1]);
      z = CAMP[2] + SNOW_RE_IN * (ca * CAMH[2] + sa * CAMS[2]);
      ok = snowOk(x, y, z);
      if (!ok) { const r = Math.hypot(x, y, z) || 1, k = clamp(r, groundR(x, y, z, r) + 0.02, SNOW_FALLBACK) / r; x *= k; y *= k; z *= k; }
    } else if (!ok) { const r = Math.hypot(x, y, z) || 1, k = SNOW_FALLBACK / r; x *= k; y *= k; z *= k; }
    const r = Math.hypot(x, y, z) || 1, j = 3 * i;
    P[j] = x; P[j + 1] = y; P[j + 2] = z;
    V[j] = -x / r * S_FALL[i]; V[j + 1] = -y / r * S_FALL[i]; V[j + 2] = -z / r * S_FALL[i];
    s.snow.rest[i] = 0;
  }
  function makeSnow(s, n) {
    s.snow = { n, pos: new Float32Array(3 * n), vel: new Float32Array(3 * n), rest: new Float32Array(n) };
    updateCamP(s);
    for (let i = 0; i < n; i++) placeSnow(s, i, false);
    return s.snow;
  }
  function stepSnow(s) {
    const sn = s.snow, n = sn.n, P = sn.pos, V = sn.vel, Rr = sn.rest, t = s.t;
    const sway = C.SNOW_SWAY, RM2 = R_MTN * R_MTN, RO2 = SNOW_OUT * SNOW_OUT, L2 = C.SNOW_LOCAL * C.SNOW_LOCAL;
    const qx = CAMP[0], qy = CAMP[1], qz = CAMP[2];
    for (let i = 0; i < n; i++) {
      const j = 3 * i;
      let x = P[j], y = P[j + 1], z = P[j + 2];
      const ex = x - qx, ey = y - qy, ez = z - qz;
      const far = ex * ex + ey * ey + ez * ez > L2;
      if (far) { placeSnow(s, i, true); continue; }   // ② カメラから SNOW_LOCAL より遠い（止まっている粒も）
      if (Rr[i] > 0) { Rr[i] -= STEP; if (Rr[i] <= 0) placeSnow(s, i, true); continue; }   // ① 止まっている時間が尽きた
      const r0 = Math.sqrt(x * x + y * y + z * z) || 1;
      const nx = x / r0, ny = y / r0, nz = z / r0;
      // 目当ての速さ：中心向き＋横のゆれ（接平面へ写す）
      const a = t * S_W[i] + S_PH[i];
      let wx = sway * Math.sin(a), wz = sway * Math.cos(a);
      const wn = wx * nx + wz * nz;
      wx -= wn * nx; const wy = -wn * ny; wz -= wn * nz;
      const f = S_FALL[i];
      const tvx = wx - f * nx, tvy = wy - f * ny, tvz = wz - f * nz;
      let vx = tvx + (V[j] - tvx) * E_SNOW, vy = tvy + (V[j + 1] - tvy) * E_SNOW, vz = tvz + (V[j + 2] - tvz) * E_SNOW;
      x += vx * STEP; y += vy * STEP; z += vz * STEP;
      const r2 = x * x + y * y + z * z;
      if (r2 > RO2) { placeSnow(s, i, true); continue; }   // ③ ガラスのそば
      if (r2 < RM2) {   // 地面（山）の近く：地面に着いたら止まる（R_P + h + 0.01）
        const r = Math.sqrt(r2) || 1;
        const rest = R_P + heightN(x / r, y / r, z / r) + 0.01;
        if (r <= rest) {
          const k = rest / r;
          x *= k; y *= k; z *= k; vx = 0; vy = 0; vz = 0;
          Rr[i] = C.SNOW_REST[0] + (C.SNOW_REST[1] - C.SNOW_REST[0]) * rnd(s);
        }
      }
      P[j] = x; P[j + 1] = y; P[j + 2] = z; V[j] = vx; V[j + 1] = vy; V[j + 2] = vz;
    }
  }
  function shakeSnow(s) {
    const sn = s.snow, P = sn.pos, V = sn.vel, up = C.SHAKE_SNOW_UP, side = C.SHAKE_SNOW_SIDE;
    for (let i = 0; i < sn.n; i++) {
      const j = 3 * i;
      const r = Math.hypot(P[j], P[j + 1], P[j + 2]) || 1;
      const nx = P[j] / r, ny = P[j + 1] / r, nz = P[j + 2] / r;
      if (sn.rest[i] > 0) { sn.rest[i] = 0; P[j] += nx * 0.01; P[j + 1] += ny * 0.01; P[j + 2] += nz * 0.01; }
      let wx = (rnd(s) * 2 - 1) * side, wy = (rnd(s) * 2 - 1) * side, wz = (rnd(s) * 2 - 1) * side;
      const wn = wx * nx + wy * ny + wz * nz;
      wx -= wn * nx; wy -= wn * ny; wz -= wn * nz;
      const o = up[0] + (up[1] - up[0]) * rnd(s);
      V[j] += o * nx + wx; V[j + 1] += o * ny + wy; V[j + 2] += o * nz + wz;
    }
  }

  // ---------------- サンタ（§3.13。専用の乱数 santa.rng） ----------------
  const santaRnd = (s) => rnd(s.santa);
  const SANTA_STS = ['fly', 'land', 'enter', 'inside', 'exit', 'takeoff'];
  const SANTA_STEP_A = C.SANTA_V * STEP / R_P;   // 1 刻みに進む角（表面の速さ SANTA_V）
  const COS_SANTA_LAND = Math.cos(0.02 / R_P);
  const isSantaHouse = (k) => Number.isInteger(k) && k >= 0 && k < NS && (SCENE[k].kind === 'house' || SCENE[k].kind === 'hut');
  // 屋根（棟の真ん中）の R_P からの高さ
  const roofAlt = (k) => Math.hypot(SCENE[k].roof[0], SCENE[k].roof[1], SCENE[k].roof[2]) - R_P;
  // ペンギンの今の目当て（way[i]）の向き
  function wayDir(s, out) {
    const T = s.tour, v = T && T.way ? T.way[T.i] : -1;
    if (validWay(v)) { if (v <= -2) { const p = PEAKS[-2 - v].n; out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; } else { out[0] = I_NX[v]; out[1] = I_NY[v]; out[2] = I_NZ[v]; } return true; }
    return false;
  }
  const WD = [0, 0, 0];
  // 次の家を選ぶ（recent を除き、サンタから 7〜14 u・ペンギンの目当てから 4 u 以上。無ければ距離の条件を外す）
  function santaPick(s) {
    const sa = s.santa, u = sa.u;
    const hasW = wayDir(s, WD);
    const cosAway = Math.cos(C.SANTA_AWAY_U / R_P), cLo = Math.cos(C.SANTA_DIST_U[1] / R_P), cHi = Math.cos(C.SANTA_DIST_U[0] / R_P);
    const recent = (k) => { for (let i = 0; i < sa.recent.length; i++) if (sa.recent[i] === k) return true; return false; };
    const ok = (k, strict) => {
      if (recent(k)) return false;
      if (!strict) return true;
      const d = I_NX[k] * u[0] + I_NY[k] * u[1] + I_NZ[k] * u[2];
      if (d > cHi || d < cLo) return false;
      if (hasW && I_NX[k] * WD[0] + I_NY[k] * WD[1] + I_NZ[k] * WD[2] > cosAway) return false;
      return true;
    };
    let pick = -1;
    for (const strict of [true, false]) {
      let n = 0;
      for (const k of SANTA_HOUSES) if (ok(k, strict)) n++;
      if (n === 0) continue;
      let x = Math.floor(santaRnd(s) * n);
      for (const k of SANTA_HOUSES) { if (!ok(k, strict)) continue; if (x-- === 0) { pick = k; break; } }
      break;
    }
    if (pick < 0) pick = SANTA_HOUSES[0];
    const r = sa.recent;
    for (let i = r.length - 1; i > 0; i--) r[i] = r[i - 1];
    r[0] = pick;
    sa.k = pick;
  }
  // そりの席（そりの位置＋上 0.06）と、煙突のふち（chim＋上 0.02）
  function seatInto(sa, o) { const rr = R_P + sa.alt + 0.06; o[0] = rr * sa.u[0]; o[1] = rr * sa.u[1]; o[2] = rr * sa.u[2]; }
  function chimInto(k, o) { const c = SCENE[k].chim; o[0] = c[0] + 0.02 * I_NX[k]; o[1] = c[1] + 0.02 * I_NY[k]; o[2] = c[2] + 0.02 * I_NZ[k]; }
  const SEAT = [0, 0, 0], CHIM = [0, 0, 0];
  function setMan(sa, a, b, w, sc) {   // a → b へ w（0〜1。smoothstep）・大きさ sc
    const e = sstep(w), m = sa.man;
    m.x = a[0] + (b[0] - a[0]) * e; m.y = a[1] + (b[1] - a[1]) * e; m.z = a[2] + (b[2] - a[2]) * e; m.s = sc;
  }
  // 先読み（サンタの前 f の方）
  function santaAhead(sa) { return lookAhead(sa.u[0], sa.u[1], sa.u[2], sa.f[0], sa.f[1], sa.f[2]); }
  // 箱を置く（家 k の玄関の前の段のすぐ前。玄関の面 front×大きさ ＋ GIFT_FRONT。決定 #100。古い順に並べる。いっぱいなら古い物を消す）
  function addGifts(s, k) {
    const sa = s.santa, G = sa.gifts, o = SCENE[k];
    const cnt = C.GIFT_N[0] + Math.floor(santaRnd(s) * (C.GIFT_N[1] - C.GIFT_N[0] + 1));
    const n = [o.nx, o.ny, o.nz], f = [o.fx, o.fy, o.fz], L = o.rl;
    const front = C.HOUSE_TOP[o.v % 3].front * (o.kind === 'hut' ? C.HUT_SCALE : 1);
    const base = along(n, f, front + C.GIFT_FRONT), rr = R_P + o.g;
    const c0 = Math.floor(santaRnd(s) * 4);   // 色（作り）は c0 から順に 1 つずつ＝1 軒の箱はどれも色と作りがちがう（決定 #100）
    for (let j = 0; j < cnt; j++) {
      if (G.n >= C.GIFT_MAX) dropGift(G, 0);
      const off = (j - (cnt - 1) / 2) * C.GIFT_SIDE / R_P;
      const p = norm3([base[0] + off * L[0], base[1] + off * L[1], base[2] + off * L[2]]);
      const i = G.n++;
      G.k[i] = k; G.t[i] = C.GIFT_T; G.x[i] = rr * p[0]; G.y[i] = rr * p[1]; G.z[i] = rr * p[2];
      G.c[i] = (c0 + j) % 4;
    }
  }
  function dropGift(G, i) {
    for (let j = i; j < G.n - 1; j++) { G.k[j] = G.k[j + 1]; G.t[j] = G.t[j + 1]; G.x[j] = G.x[j + 1]; G.y[j] = G.y[j + 1]; G.z[j] = G.z[j + 1]; G.c[j] = G.c[j + 1]; }
    G.n--;
    G.k[G.n] = -1; G.t[G.n] = 0; G.x[G.n] = 0; G.y[G.n] = 0; G.z[G.n] = 0; G.c[G.n] = 0;
  }
  function stepSanta(s) {
    const sa = s.santa, G = sa.gifts, u = sa.u, f = sa.f, k = sa.k;
    // 箱の時間（GIFT_T 秒で消える）
    for (let i = G.n - 1; i >= 0; i--) { G.t[i] -= STEP; if (G.t[i] <= 0) dropGift(G, i); }
    const nx = SANTA_LN[k * 3], ny = SANTA_LN[k * 3 + 1], nz = SANTA_LN[k * 3 + 2];   // 降りる向き（棟の真ん中から煙突と反対へずらした点。決定 #99）
    const lfx = SANTA_LF[k * 3], lfy = SANTA_LF[k * 3 + 1], lfz = SANTA_LF[k * 3 + 2];
    if (sa.st === 'fly') {
      // 屋根（棟の真ん中＝家の n の向き）の真上へ大円で進む
      const d = u[0] * nx + u[1] * ny + u[2] * nz;
      let tx = nx - d * u[0], ty = ny - d * u[1], tz = nz - d * u[2];
      const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-9) { tx /= tl; ty /= tl; tz /= tl; } else { tx = f[0]; ty = f[1]; tz = f[2]; }
      const ang = Math.acos(d > 1 ? 1 : d < -1 ? -1 : d), a = Math.min(ang, SANTA_STEP_A);
      const ca = Math.cos(a), sn = Math.sin(a);
      // 進む向き（新しい場所での大円の接線）
      let mx = -sn * u[0] + ca * tx, my = -sn * u[1] + ca * ty, mz = -sn * u[2] + ca * tz;
      const ux = ca * u[0] + sn * tx, uy = ca * u[1] + sn * ty, uz = ca * u[2] + sn * tz;
      const ul = Math.hypot(ux, uy, uz);
      u[0] = ux / ul; u[1] = uy / ul; u[2] = uz / ul;
      // 着く SANTA_TURN_U 手前から、前を降りる向き LF（棟にそって煙突と反対。決定 #99）へ、u のまわりに回す
      const km = mx * u[0] + my * u[1] + mz * u[2];
      mx -= km * u[0]; my -= km * u[1]; mz -= km * u[2];
      const ml = Math.hypot(mx, my, mz) || 1;
      mx /= ml; my /= ml; mz /= ml;
      const left = (ang - a) * R_P;
      const w = sstep(1 - left / C.SANTA_TURN_U);
      // b ＝ u × m（m の左）。目当て LF の角 th ＝ atan2(LF·b, LF·m)
      const bx = u[1] * mz - u[2] * my, by = u[2] * mx - u[0] * mz, bz = u[0] * my - u[1] * mx;
      const th = Math.atan2(lfx * bx + lfy * by + lfz * bz, lfx * mx + lfy * my + lfz * mz) * w, ct = Math.cos(th), st = Math.sin(th);
      let fx = ct * mx + st * bx, fy = ct * my + st * by, fz = ct * mz + st * bz;
      const kf = fx * u[0] + fy * u[1] + fz * u[2];
      fx -= kf * u[0]; fy -= kf * u[1]; fz -= kf * u[2];
      const fl = Math.hypot(fx, fy, fz);
      if (fl > 1e-6) { f[0] = fx / fl; f[1] = fy / fl; f[2] = fz / fl; }
      // 高さ：先読みの Gq + SANTA_CLEAR 以上・ふだん SANTA_ALT（ALT_TAU で近づく）
      const gq = lookAhead(u[0], u[1], u[2], mx, my, mz);
      const aT = Math.max(C.SANTA_ALT, gq + C.SANTA_CLEAR);
      sa.alt = aT + (sa.alt - aT) * E_ALT;
      seatInto(sa, SEAT); setMan(sa, SEAT, SEAT, 0, 1);
      if (u[0] * nx + u[1] * ny + u[2] * nz >= COS_SANTA_LAND) {   // 真上から 0.02 以内 → 屋根へ降りる
        sa.st = 'land'; sa.T = C.SANTA_LAND_T;
        f[0] = lfx; f[1] = lfy; f[2] = lfz;
      }
      return;
    }
    const T0 = sa.T;
    sa.T = T0 - STEP;
    const end = sa.T <= 1e-9;
    if (sa.st === 'land') {
      // 屋根へ着地：高さを roof の高さ＋0.02 へ・場所を roof の向きへ（残りの時間で割って寄せる）
      const aEnd = roofAlt(k) + 0.02;
      const w = end ? 1 : STEP / T0;
      sa.alt += (aEnd - sa.alt) * w;
      u[0] += (nx - u[0]) * w; u[1] += (ny - u[1]) * w; u[2] += (nz - u[2]) * w;
      const ul = Math.hypot(u[0], u[1], u[2]); u[0] /= ul; u[1] /= ul; u[2] /= ul;
      seatInto(sa, SEAT); setMan(sa, SEAT, SEAT, 0, 1);
      if (end) { sa.st = 'enter'; sa.T = C.SANTA_ENTER_T; }
    } else if (sa.st === 'enter') {
      // 席から煙突のふちへ歩く（はじめの SANTA_WALK_T）→ 大きさ 1 → 0（SANTA_SHRINK_T）
      const el = C.SANTA_ENTER_T - sa.T;
      seatInto(sa, SEAT); chimInto(k, CHIM);
      if (el <= C.SANTA_WALK_T) setMan(sa, SEAT, CHIM, el / C.SANTA_WALK_T, 1);
      else setMan(sa, CHIM, CHIM, 0, end ? 0 : Math.max(0, 1 - (el - C.SANTA_WALK_T) / C.SANTA_SHRINK_T));
      if (end) { sa.man.s = 0; sa.st = 'inside'; sa.T = rand2(s.santa, C.SANTA_INSIDE_T); }
    } else if (sa.st === 'inside') {
      chimInto(k, CHIM); setMan(sa, CHIM, CHIM, 0, 0);
      if (end) { sa.st = 'exit'; sa.T = C.SANTA_EXIT_T; }
    } else if (sa.st === 'exit') {
      // 煙突のふちで 大きさ 0 → 1（SANTA_SHRINK_T）→ 席へ歩いて戻る（SANTA_WALK_T）
      const el = C.SANTA_EXIT_T - sa.T;
      seatInto(sa, SEAT); chimInto(k, CHIM);
      if (el <= C.SANTA_SHRINK_T) setMan(sa, CHIM, CHIM, 0, Math.min(1, el / C.SANTA_SHRINK_T));
      else setMan(sa, CHIM, SEAT, end ? 1 : (el - C.SANTA_SHRINK_T) / C.SANTA_WALK_T, 1);
      if (end) {
        s.lights[k].t = C.LIGHT_HOLD;   // 窓が灯る（cool と出来事は触らない＝音は出ない）
        addGifts(s, k);
        sa.st = 'takeoff'; sa.T = C.SANTA_UP_T;
      }
    } else if (sa.st === 'takeoff') {
      // 高さを SANTA_ALT（先読みの Gq + SANTA_CLEAR 以上）へ上げる
      const aT = Math.max(C.SANTA_ALT, santaAhead(sa) + C.SANTA_CLEAR);
      sa.alt += (aT - sa.alt) * (end ? 1 : STEP / T0);
      seatInto(sa, SEAT); setMan(sa, SEAT, SEAT, 0, 1);
      if (end) { sa.T = 0; santaPick(s); sa.st = 'fly'; }
    }
  }
  function makeSanta(s, seed) {
    const sa = {
      on: !s.calm, st: 'fly', T: 0,
      u: new Float64Array([0, -1, 0]), f: new Float64Array([1, 0, 0]), alt: C.SANTA_ALT, k: -1,
      rng: (seed ^ C.SANTA_SEED) >>> 0,
      recent: new Int16Array(C.SANTA_RECENT).fill(-1),
      man: { x: 0, y: 0, z: 0, s: 1 },
      gifts: { n: 0, k: new Int16Array(C.GIFT_MAX).fill(-1), t: new Float32Array(C.GIFT_MAX), x: new Float32Array(C.GIFT_MAX), y: new Float32Array(C.GIFT_MAX), z: new Float32Array(C.GIFT_MAX), c: new Uint8Array(C.GIFT_MAX) },
    };
    if (sa.rng === 0) sa.rng = C.SANTA_SEED;
    s.santa = sa;
    santaResetPos(sa);
    santaPick(s);
    return sa;
  }
  // 村 3（−y）の上空・高さ SANTA_ALT
  function santaResetPos(sa) {
    const p = WORLD.plazas[3];
    sa.u[0] = p[0]; sa.u[1] = p[1]; sa.u[2] = p[2];
    sa.f[0] = 1; sa.f[1] = 0; sa.f[2] = 0;
    sa.alt = C.SANTA_ALT;
    seatInto(sa, SEAT); sa.man.x = SEAT[0]; sa.man.y = SEAT[1]; sa.man.z = SEAT[2]; sa.man.s = 1;
  }
  function santa(s, out) {
    const o = out && typeof out === 'object' ? out : {};
    const sa = s && s.santa;
    if (!sa || !sa.u || !sa.f || !sa.man) {
      o.on = false; o.st = 'fly'; o.x = 0; o.y = 0; o.z = 0; o.fx = 0; o.fy = 0; o.fz = 1; o.ux = 0; o.uy = 1; o.uz = 0; o.mx = 0; o.my = 0; o.mz = 0; o.ms = 0;
      return o;
    }
    const on = sa.on === true && !s.calm, rr = R_P + (fin(sa.alt) ? sa.alt : C.SANTA_ALT);
    o.on = on; o.st = sa.st;
    o.x = rr * sa.u[0]; o.y = rr * sa.u[1]; o.z = rr * sa.u[2];
    o.fx = sa.f[0]; o.fy = sa.f[1]; o.fz = sa.f[2];
    o.ux = sa.u[0]; o.uy = sa.u[1]; o.uz = sa.u[2];
    o.mx = sa.man.x; o.my = sa.man.y; o.mz = sa.man.z; o.ms = on ? sa.man.s : 0;
    return o;
  }

  // ---------------- 月（§3.12。世界の 1 点。時計 state.t だけで決まる） ----------------
  const MOON_E1 = [1, 0, 0], MOON_E2 = [0, 0, -1];
  function moon(s, out) {
    const o = out && typeof out === 'object' ? out : {};
    const tm = s && fin(s.t) ? s.t : 0;
    const wt = C.MOON_W * tm;
    const psi = wt + C.MOON_PH0 + C.MOON_SWAY * Math.sin(wt + C.MOON_PH1);
    const cb = Math.cos(C.MOON_LAT), sb = Math.sin(C.MOON_LAT), cp = Math.cos(psi), sp = Math.sin(psi), A = C.MOON_AXIS, R = C.MOON_R;
    o.x = R * (cb * (cp * MOON_E1[0] + sp * MOON_E2[0]) + sb * A[0]);
    o.y = R * (cb * (cp * MOON_E1[1] + sp * MOON_E2[1]) + sb * A[1]);
    o.z = R * (cb * (cp * MOON_E1[2] + sp * MOON_E2[2]) + sb * A[2]);
    return o;
  }

  // ---------------- 作る ----------------
  function resetChick(c) {
    c.q[0] = START_Q[0]; c.q[1] = START_Q[1]; c.q[2] = START_Q[2]; c.q[3] = START_Q[3];
  }
  function camToChick(s) {
    const c = s.chick, m = s.cam;
    m.Ux = c.ux; m.Uy = c.uy; m.Uz = c.uz; m.Fx = c.fx; m.Fy = c.fy; m.Fz = c.fz; m.yw = 0;
    m.alt = c.altBase;
  }
  function newTour() { return { lap: 0, i: 0, n: 0, home: 2, tap: 0, way: new Int16Array(C.TOUR_MAX).fill(-1) }; }
  function create(seed, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const calm = !!o.calm;
    let n = o.snow !== undefined && o.snow !== null ? Math.floor(num(o.snow)) : (calm ? C.N_SNOW_CALM : C.N_SNOW);
    n = clamp(n, 0, C.N_SNOW_MAX);
    let sd = Math.floor(num(seed)) >>> 0;
    if (sd === 0) sd = 1;
    const s = {
      v: 4, t: 0, acc: 0, rng: sd, calm,
      mode: 'wander',
      goal: { x: 0, y: 0, z: 0, k: -1, t: 0 },
      recent: new Int16Array(C.POI_RECENT).fill(-1),
      tour: newTour(),
      santa: null,
      wph1: 0, wph2: 0,
      chick: { q: new Float64Array(4), alt: C.ALT_CRUISE, altBase: C.ALT_CRUISE, speed: C.V_CRUISE, yawRate: 0, ph: 0, tiltT: 0, hopT: 0,
        sw: 0, swA: C.SWIM_A_WANDER, swT: C.SWIM_T_WANDER, pitch: 0, glideT: 0, glideNext: 0,
        x: 0, y: 0, z: 0, ux: 0, uy: 0, uz: 0, fx: 0, fy: 0, fz: 0 },
      cam: { Ux: 0, Uy: 1, Uz: 0, Fx: 0, Fy: 0, Fz: 1, yw: 0, alt: C.ALT_CRUISE, shakeT: 0, back: C.CAM_BACK, up: C.CAM_UP, pitch: C.CAM_PITCH },
      snow: null,
      lights: SCENE.map((it) => ({ id: it.id, t: 0, cool: 0 })),
      people: WORLD.people0.map((p) => ({ s: p.s, a: p.a, v: p.v, side: p.side, ph: p.ph, stopT: p.stopT })),
      shakeT: 0, wobT: 0,
    };
    s.wph1 = rnd(s) * TAU; s.wph2 = rnd(s) * TAU;
    s.chick.glideNext = rand2(s, C.GLIDE_EVERY);
    resetChick(s.chick);
    // 旅：lap 0 を作り、はじめの目当て ＝ way[0]（recent は [way[0], 教会, −1, −1]）
    makeLap(s);
    s.recent[0] = CHURCH_I;
    setGoal(s, s.tour.way[0]);
    settleAlt(s);
    camToChick(s);
    makeSanta(s, sd);
    makeSnow(s, n);
    return s;
  }

  // ---------------- 泳ぐ（§3.3・§3.3.3） ----------------
  function stepFly(s) {
    const c = s.chick, g = s.goal, q = c.q;
    const altPrev = c.alt;
    const ux = c.ux, uy = c.uy, uz = c.uz, fx = c.fx, fy = c.fy, fz = c.fz;
    // 着いた・回り終えた（目当ての向き）
    let gl = Math.hypot(g.x, g.y, g.z) || 1;
    let gu = (g.x * ux + g.y * uy + g.z * uz) / gl;
    if (s.mode !== 'circle' && gu > COS_ARRIVE) {
      if (s.mode === 'go') { g.t = C.CIRCLE_T_TAP; s.mode = 'circle'; }
      else {
        const w = s.tour.way[s.tour.i];
        if (isPeakWay(w) && !isMainPeak(w)) nextWay(s);   // 副峰：回らずすぐ次へ（稜線を越える）
        else { g.t = rand2(s, isMainPeak(w) ? C.CIRCLE_T_PEAK : C.CIRCLE_T_POI); s.mode = 'circle'; }
      }
    } else if (s.mode === 'circle' && g.t <= 0) {
      if (s.tour.tap === 1) { s.tour.tap = 0; backToWay(s); }   // タップから来た circle：途中の経由点へ戻る
      else nextWay(s);
    }
    // 目当ての向き（単位）
    gl = Math.hypot(g.x, g.y, g.z) || 1;
    const gx = g.x / gl, gy = g.y / gl, gz = g.z / gl;
    gu = gx * ux + gy * uy + gz * uz;
    const dist = R_P * acos1(gu);
    // ① 滑空（wander・circle の間だけ）
    if (s.mode === 'go') c.glideT = 0;
    else if (c.glideT > 0) { c.glideT -= STEP; if (c.glideT <= 0) { c.glideT = 0; c.glideNext = rand2(s, C.GLIDE_EVERY); } }
    else { c.glideNext -= STEP; if (c.glideNext <= 0) { c.glideNext = 0; c.glideT = rand2(s, C.GLIDE_T); } }
    const gliding = c.glideT > 0;
    // 接平面の中の、目当てへの向き
    let tx = gx - gu * ux, ty = gy - gu * uy, tz = gz - gu * uz;
    const tl = Math.hypot(tx, ty, tz);
    let dx, dy, dz;
    if (tl < 1e-9) { dx = fx; dy = fy; dz = fz; }
    else {
      tx /= tl; ty /= tl; tz /= tl;
      if (s.mode === 'circle') {
        // 左回り：接線 = ĝ × u（目当てが左）＋ 半径のずれの補正（目当ての方へ）
        const k = C.CIRC_K * (dist - C.CIRCLE_R);
        dx = (ty * uz - tz * uy) + k * tx; dy = (tz * ux - tx * uz) + k * ty; dz = (tx * uy - ty * ux) + k * tz;
      } else { dx = tx; dy = ty; dz = tz; }
    }
    // かじ取り：e = atan2((f × d)·u, f·d)（左が正）
    const cx = fy * dz - fz * dy, cy = fz * dx - fx * dz, cz = fx * dy - fy * dx;
    const e = Math.atan2(cx * ux + cy * uy + cz * uz, fx * dx + fy * dy + fz * dz);
    let psi = C.K_STEER * e;
    if (s.mode === 'wander') psi += C.WANDER_A * (Math.sin(0.31 * s.t + s.wph1) + 0.6 * Math.sin(0.73 * s.t + s.wph2));
    psi = clamp(psi, -C.TURN_MAX, C.TURN_MAX);
    c.yawRate = psi + (c.yawRate - psi) * E_TURN;
    c.tiltT = clamp(-c.yawRate / C.TURN_MAX, -1, 1);
    // 速さ（滑空中は ×GLIDE_V）
    let vT = s.mode === 'go' ? C.V_GO : s.mode === 'circle' ? C.V_CIRCLE : C.V_CRUISE;
    if (s.mode !== 'circle' && dist < C.SLOW_D) vT = Math.max(C.V_CIRCLE, dist / C.SLOW_D * vT);
    if (gliding) vT *= C.GLIDE_V;
    c.speed = vT + (c.speed - vT) * E_V;
    // 進む：q ← q ⊗ axisAngle(+X, ds/ρ)（go は ρ＝R_P、ほかは R_P＋alt）、向きを変える：q ← q ⊗ axisAngle(+Y, yawRate·STEP)
    let x = q[0], y = q[1], z = q[2], w = q[3];
    const hx = 0.5 * c.speed * STEP / (s.mode === 'go' ? R_P : R_P + c.alt),
          sx = Math.sin(hx), cxh = Math.cos(hx);
    let nw = w * cxh - x * sx, nx = w * sx + x * cxh, ny = y * cxh + z * sx, nz = z * cxh - y * sx;
    x = nx; y = ny; z = nz; w = nw;
    const hy = 0.5 * c.yawRate * STEP, sy = Math.sin(hy), cyh = Math.cos(hy);
    nw = w * cyh - y * sy; nx = x * cyh - z * sy; ny = w * sy + y * cyh; nz = x * sy + z * cyh;
    q[0] = nx; q[1] = ny; q[2] = nz; q[3] = nw;
    normQ(q);
    // ② うねりの振幅と周期（mode で目当てが変わる。位相は続ける）
    let aT = s.mode === 'go' ? C.SWIM_A_GO : s.mode === 'circle' ? C.SWIM_A_CIRCLE : C.SWIM_A_WANDER;
    const tT = s.mode === 'go' ? C.SWIM_T_GO : s.mode === 'circle' ? C.SWIM_T_CIRCLE : C.SWIM_T_WANDER;
    if (gliding) aT *= C.GLIDE_SWIM;
    c.swA = aT + (c.swA - aT) * E_SWIM;
    c.swT = tT + (c.swT - tT) * E_SWIM;
    c.sw += TAU / c.swT * STEP;
    if (c.sw >= TAU) c.sw -= TAU * Math.floor(c.sw / TAU);
    // ③ ひれ（chick.ph＝かきの位相。滑空中は止める）
    const hz = clamp(C.STROKE_BASE + C.STROKE_K * c.speed, C.STROKE_MIN, C.STROKE_MAX) * (s.calm ? C.STROKE_CALM : 1);
    if (!gliding) {
      c.ph += TAU * hz * STEP;
      if (c.ph >= TAU) c.ph -= TAU * Math.floor(c.ph / TAU);
    }
    // 高さ（§3.3.2：先読み Gq・地面 g）
    writeChick(c);
    const gq = lookAhead(c.ux, c.uy, c.uz, c.fx, c.fy, c.fz);
    liftFloor(c.ux, c.uy, c.uz, gFoot);
    const altT = clamp(Math.max(C.ALT_CRUISE, gq + C.MTN_CLEAR, altLift), gq + C.ALT_MIN, gq + C.ALT_MAX);
    c.altBase = altT + (c.altBase - altT) * E_ALT;
    c.alt = clamp(c.altBase + swimOf(c) + hopOf(c), altFloor, gq + C.ALT_MAX);
    writeChick(c);
    // ④ 体の上下の向き（正＝頭が上）
    const pT = Math.atan2(c.alt - altPrev, Math.max(c.speed, 0.3) * STEP);
    c.pitch = clamp(pT + (c.pitch - pT) * E_PITCH, -C.PITCH_MAX, C.PITCH_MAX);
  }

  // ---------------- タップ・つぎへ ----------------
  function tapTo(s, tx, ty, tz, events) {
    if (!(fin(tx) && fin(ty) && fin(tz))) return;
    const l = Math.hypot(tx, ty, tz);
    if (!(l >= 1e-6) || !Number.isFinite(l)) return;
    const px = tx / l, py = ty / l, pz = tz / l;
    // 吸い付き：灯りのある物の r + TAP_SNAP の中で いちばん近い物
    let best = -1, bd = Infinity;
    for (let k = 0; k < NS; k++) {
      const o = SCENE[k];
      if (!o.light) continue;
      const d = R_P * acos1(I_NX[k] * px + I_NY[k] * py + I_NZ[k] * pz);
      if (d < o.r + C.TAP_SNAP && d < bd) { bd = d; best = k; }
    }
    const g = s.goal;
    if (best >= 0) setGoal(s, best);
    else { g.x = px * R_P; g.y = py * R_P; g.z = pz * R_P; g.k = -1; }
    s.mode = 'go';
    s.tour.tap = 1;
    g.t = 0;
    events.push({ type: 'go', x: g.x, y: g.y, z: g.z, k: g.k });
    const c = s.chick;
    if ((g.x * c.ux + g.y * c.uy + g.z * c.uz) / R_P > COS_ARRIVE) { s.mode = 'circle'; g.t = C.CIRCLE_T_TAP; }
  }

  // ---------------- 近づくと灯り（§3.8） ----------------
  function stepLights(s, events) {
    const c = s.chick, ux = c.ux, uy = c.uy, uz = c.uz;
    for (let k = 0; k < NS; k++) {
      const L = s.lights[k];
      if (L.cool > 0) L.cool = Math.max(0, L.cool - STEP);
      if (I_NX[k] * ux + I_NY[k] * uy + I_NZ[k] * uz > I_COS_REACH[k]) {
        if (L.t < C.LIGHT_HOLD && L.cool <= 0) {   // 入った瞬間だけ（中にいる間は t が LIGHT_HOLD のまま）
          L.cool = C.SOUND_COOL;
          const o = SCENE[k];
          if (o.kind === 'church') events.push({ type: 'kane', id: o.id });
          else if (o.kind === 'tree') events.push({ type: 'suzu', id: o.id });
          else if (o.kind === 'snowman') events.push({ type: 'snowman', id: o.id });
          else events.push({ type: 'light', id: o.id, kind: o.kind, k: o.k });
        }
        L.t = C.LIGHT_HOLD;
      } else if (L.t > 0) L.t = Math.max(0, L.t - STEP);
    }
  }

  // ---------------- 歩く人（§3.7） ----------------
  function stepPeople(s) {
    const P = s.people, w = TAU * (C.P_STEP_HZ / 2) * STEP;
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.stopT > 0) { p.stopT = Math.max(0, p.stopT - STEP); continue; }
      p.a += p.v * STEP;
      if (p.a >= TAU || p.a < 0) p.a -= TAU * Math.floor(p.a / TAU);
      p.ph += w;
      if (p.ph >= TAU) p.ph -= TAU;
    }
  }
  function personPos(s, i, out) {
    const o = out && typeof out === 'object' ? out : {};
    const p = s && s.people && s.people[i];
    if (!p) { o.x = 0; o.y = R_P; o.z = 0; o.fx = 0; o.fy = 0; o.fz = 1; o.ux = 0; o.uy = 1; o.uz = 0; o.ph = 0; o.stop = false; return o; }
    const k = ((p.s % 3) + 3) % 3, n = STREET_N[k], e1 = STREET_E1[k], e2 = STREET_E2[k];
    const ca = Math.cos(p.a), sa = Math.sin(p.a), cs = Math.cos(p.side), ss = Math.sin(p.side);
    const px = ca * e1[0] + sa * e2[0], py = ca * e1[1] + sa * e2[1], pz = ca * e1[2] + sa * e2[2];
    const qx = cs * px + ss * n[0], qy = cs * py + ss * n[1], qz = cs * pz + ss * n[2];
    const sg = p.v < 0 ? -1 : 1;
    o.ux = qx; o.uy = qy; o.uz = qz;
    o.x = R_P * qx; o.y = R_P * qy; o.z = R_P * qz;
    o.fx = sg * (-sa * e1[0] + ca * e2[0]); o.fy = sg * (-sa * e1[1] + ca * e2[1]); o.fz = sg * (-sa * e1[2] + ca * e2[2]);
    o.ph = p.ph; o.stop = p.stopT > 0;
    return o;
  }

  // ---------------- カメラ（§3.10。飛行視点） ----------------
  // カメラの前 F を、主役の前（U に直交させた物）から CAM_LAG_MAX 以内へ寄せる（結果は camF。決定 #98）
  const camF = new Float64Array(3);
  function capLag(s, Ux, Uy, Uz, Fx, Fy, Fz) {
    const c = s.chick;
    let px = c.fx, py = c.fy, pz = c.fz;
    const k = px * Ux + py * Uy + pz * Uz;
    px -= k * Ux; py -= k * Uy; pz -= k * Uz;
    let pl = Math.hypot(px, py, pz);
    camF[0] = Fx; camF[1] = Fy; camF[2] = Fz;
    if (pl < 1e-9) return;
    px /= pl; py /= pl; pz /= pl;
    const k2 = Fx * Ux + Fy * Uy + Fz * Uz;
    let qx = Fx - k2 * Ux, qy = Fy - k2 * Uy, qz = Fz - k2 * Uz;
    const ql = Math.hypot(qx, qy, qz);
    if (ql < 1e-9) return;
    qx /= ql; qy /= ql; qz /= ql;
    const cth = px * qx + py * qy + pz * qz;
    if (cth >= COS_LAG) return;
    // 上限をこえた分を、1 刻みに LAG_STEP（CAM_LAG_W rad/s）までだけ戻す（急に向きを変えない）
    const th = Math.acos(cth < -1 ? -1 : cth), tn = Math.max(C.CAM_LAG_MAX, th - LAG_STEP), ct = Math.cos(tn), st = Math.sin(tn);
    // 横の向き w：F の側（F が真後ろなら U × p の向き）
    let wx = qx - cth * px, wy = qy - cth * py, wz = qz - cth * pz;
    let wl = Math.hypot(wx, wy, wz);
    if (wl < 1e-6) { wx = Uy * pz - Uz * py; wy = Uz * px - Ux * pz; wz = Ux * py - Uy * px; wl = Math.hypot(wx, wy, wz) || 1; }
    wx /= wl; wy /= wl; wz /= wl;
    camF[0] = ct * px + st * wx; camF[1] = ct * py + st * wy; camF[2] = ct * pz + st * wz;
  }
  function stepCam(s) {
    const m = s.cam, c = s.chick;
    // 前の刻みのカメラの足もとの向き Ûc（§3.10.3 の式。ゆれなし）
    const back = fin(m.back) ? m.back : C.CAM_BACK, up = fin(m.up) ? m.up : C.CAM_UP;
    const kap = back / (R_P + m.alt), ck = Math.cos(kap), sk = Math.sin(kap);
    let ax = ck * m.Ux - sk * m.Fx, ay = ck * m.Uy - sk * m.Fy, az = ck * m.Uz - sk * m.Fz;
    // Hc：Ûc と、Ûc から主役の u までを 4 等分した 3 点の、合わせて 4 点の height の最大
    let Hc = heightN(ax, ay, az);
    for (let j = 1; j < 4; j++) {
      const w = j / 4;
      const px = ax + (c.ux - ax) * w, py = ay + (c.uy - ay) * w, pz = az + (c.uz - az) * w;
      const pl = Math.hypot(px, py, pz);
      if (pl > 1e-9) { const h = heightN(px / pl, py / pl, pz / pl); if (h > Hc) Hc = h; }
    }
    // U の目当て：circle なら目当ての点の向き、ほかは主役の u
    let tUx = c.ux, tUy = c.uy, tUz = c.uz;
    if (s.mode === 'circle') {
      const g = s.goal, gl = Math.hypot(g.x, g.y, g.z);
      if (gl > 1e-9) {
        // 目当ての点から主役の方へ CAM_CIRC_MIX だけ寄せる（回る半径が大きいので、ペンギンが画面のふちへ行かない。決定 #98）
        const w = C.CAM_CIRC_MIX;
        tUx = g.x / gl + (c.ux - g.x / gl) * w; tUy = g.y / gl + (c.uy - g.y / gl) * w; tUz = g.z / gl + (c.uz - g.z / gl) * w;
        const tl = Math.hypot(tUx, tUy, tUz);
        if (tl > 1e-9) { tUx /= tl; tUy /= tl; tUz /= tl; } else { tUx = c.ux; tUy = c.uy; tUz = c.uz; }
      }
    }
    let Ux = m.Ux + (tUx - m.Ux) * A_UP, Uy = m.Uy + (tUy - m.Uy) * A_UP, Uz = m.Uz + (tUz - m.Uz) * A_UP;
    let l = Math.hypot(Ux, Uy, Uz);
    if (l < 1e-9) { Ux = c.ux; Uy = c.uy; Uz = c.uz; } else { Ux /= l; Uy /= l; Uz /= l; }
    let Fx = m.Fx, Fy = m.Fy, Fz = m.Fz;
    if (s.mode !== 'circle') {
      Fx += (c.fx - Fx) * A_FWD; Fy += (c.fy - Fy) * A_FWD; Fz += (c.fz - Fz) * A_FWD;
      l = Math.hypot(Fx, Fy, Fz);
      if (l < 1e-9) { Fx = c.fx; Fy = c.fy; Fz = c.fz; } else { Fx /= l; Fy /= l; Fz /= l; }
    }
    if (s.mode !== 'circle') { capLag(s, Ux, Uy, Uz, Fx, Fy, Fz); Fx = camF[0]; Fy = camF[1]; Fz = camF[2]; }
    const k = Fx * Ux + Fy * Uy + Fz * Uz;
    Fx -= k * Ux; Fy -= k * Uy; Fz -= k * Uz;
    l = Math.hypot(Fx, Fy, Fz);
    if (l < 1e-6) {
      const k2 = c.fx * Ux + c.fy * Uy + c.fz * Uz;
      Fx = c.fx - k2 * Ux; Fy = c.fy - k2 * Uy; Fz = c.fz - k2 * Uz;
      l = Math.hypot(Fx, Fy, Fz) || 1;
    }
    Fx /= l; Fy /= l; Fz /= l;
    // 回る速さの上限（決定 #102）：前の F を今の U に直交させた向き o から、上で出した F までの U のまわりの角 δ を、
    // 速さ yw（rad/s）で回す分だけにする。yw は δ/STEP へ 1 刻みに CAM_YAW_ACC·STEP までだけ近づき、|yw| ≦ CAM_YAW_MAX
    {
      const ko = m.Fx * Ux + m.Fy * Uy + m.Fz * Uz;
      let ox = m.Fx - ko * Ux, oy = m.Fy - ko * Uy, oz = m.Fz - ko * Uz;
      const ol = Math.hypot(ox, oy, oz);
      if (ol > 1e-6) {
        ox /= ol; oy /= ol; oz /= ol;
        // w ＝ U × o（o から U のまわりに +90° の向き）
        const wx = Uy * oz - Uz * oy, wy = Uz * ox - Ux * oz, wz = Ux * oy - Uy * ox;
        const d = Math.atan2(Fx * wx + Fy * wy + Fz * wz, Fx * ox + Fy * oy + Fz * oz);
        const yw0 = fin(m.yw) ? m.yw : 0;
        const yw = clamp(clamp(d / STEP, yw0 - YAW_DW, yw0 + YAW_DW), -C.CAM_YAW_MAX, C.CAM_YAW_MAX);
        const a = yw * STEP, ca = Math.cos(a), sa = Math.sin(a);
        Fx = ca * ox + sa * wx; Fy = ca * oy + sa * wy; Fz = ca * oz + sa * wz;
        m.yw = yw;
      } else m.yw = 0;
    }
    m.Ux = Ux; m.Uy = Uy; m.Uz = Uz; m.Fx = Fx; m.Fy = Fy; m.Fz = Fz;
    // 高さは max(altBase, Hc − up + CAM_GCLEAR) へ（うねり・hop にはついていかない。山を越えた後ろの斜面でめり込まない）
    const aT = Math.max(c.altBase, Hc - up + C.CAM_GCLEAR);
    m.alt = aT + (m.alt - aT) * E_CALT;
    if (m.shakeT > 0) m.shakeT = Math.max(0, m.shakeT - STEP);
    updateCamP(s);
  }
  // §3.10.3 の式。shake が true なら ゆれを P と T の両方に足す
  function camPose(s, o, shake) {
    const m = s.cam;
    const back = fin(m.back) ? m.back : C.CAM_BACK, up = fin(m.up) ? m.up : C.CAM_UP, pitch = fin(m.pitch) ? m.pitch : C.CAM_PITCH;
    const alt = fin(m.alt) ? m.alt : C.ALT_CRUISE;
    const ra = R_P + alt, kap = back / ra;
    const rc = R_P + alt + up;
    const ck = Math.cos(kap), sk = Math.sin(kap);
    const Cx = ck * m.Ux - sk * m.Fx, Cy = ck * m.Uy - sk * m.Fy, Cz = ck * m.Uz - sk * m.Fz;   // Ûc
    const Hx = sk * m.Ux + ck * m.Fx, Hy = sk * m.Uy + ck * m.Fy, Hz = sk * m.Uz + ck * m.Fz;   // Fh
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    let x = rc * Cx, y = rc * Cy, z = rc * Cz;
    const vx = cp * Hx - sp * Cx, vy = cp * Hy - sp * Cy, vz = cp * Hz - sp * Cz;
    let tx = x + 5 * vx, ty = y + 5 * vy, tz = z + 5 * vz;
    if (shake && m.shakeT > 0 && !s.calm) {
      const a = C.CAM_SHAKE_A * Math.min(1, m.shakeT / C.CAM_SHAKE_T), t = s.t;
      const ox = a * Math.sin(t * 53), oy = a * Math.sin(t * 41 + 1), oz = a * Math.sin(t * 47 + 2);
      x += ox; y += oy; z += oz; tx += ox; ty += oy; tz += oz;
    }
    o.x = x; o.y = y; o.z = z; o.tx = tx; o.ty = ty; o.tz = tz;
    o.ux = sp * Hx + cp * Cx; o.uy = sp * Hy + cp * Cy; o.uz = sp * Hz + cp * Cz;
    return o;
  }
  function camera(s, out) {
    const o = out && typeof out === 'object' ? out : {};
    return camPose(s, o, true);
  }

  // ---------------- 壊れた数を直す（step のはじめ） ----------------
  function repairTour(s) {
    let T = s.tour;
    if (!T || typeof T !== 'object') T = s.tour = newTour();
    if (!(T.way instanceof Int16Array) || T.way.length !== C.TOUR_MAX) T.way = new Int16Array(C.TOUR_MAX).fill(-1);
    const lapOk = Number.isInteger(T.lap) && T.lap >= 0;
    let bad = !lapOk || !(Number.isInteger(T.n) && T.n >= 1 && T.n <= C.TOUR_MAX) || !(Number.isInteger(T.i) && T.i >= 0 && T.i < T.n);
    if (!bad) for (let i = 0; i < T.n; i++) if (!validWay(T.way[i])) { bad = true; break; }
    T.home = 2;
    if (T.tap !== 0 && T.tap !== 1) T.tap = 0;
    if (bad) {
      if (!lapOk) T.lap = 0;
      T.tap = 0;
      makeLap(s);
      return true;
    }
    return false;
  }
  const GIFT_F32 = ['t', 'x', 'y', 'z'];   // 箱の Float32Array の名前（repair で毎刻み作らない）
  function repairSanta(s) {
    let sa = s.santa;
    if (!sa || typeof sa !== 'object') { makeSanta(s, s.rng >>> 0); sa = s.santa; }
    if (!(sa.u instanceof Float64Array) || sa.u.length !== 3) sa.u = new Float64Array(3);
    if (!(sa.f instanceof Float64Array) || sa.f.length !== 3) sa.f = new Float64Array([1, 0, 0]);
    if (!sa.man || typeof sa.man !== 'object') sa.man = { x: 0, y: 0, z: 0, s: 1 };
    if (!(sa.recent instanceof Int16Array) || sa.recent.length !== C.SANTA_RECENT) sa.recent = new Int16Array(C.SANTA_RECENT).fill(-1);
    if (!(fin(sa.rng) && sa.rng >= 0 && sa.rng <= 0xFFFFFFFF)) sa.rng = C.SANTA_SEED;
    if (typeof sa.on !== 'boolean') sa.on = !s.calm;
    const G = sa.gifts && typeof sa.gifts === 'object' ? sa.gifts : (sa.gifts = {});
    if (!(G.k instanceof Int16Array) || G.k.length !== C.GIFT_MAX) G.k = new Int16Array(C.GIFT_MAX).fill(-1);
    for (const key of GIFT_F32) if (!(G[key] instanceof Float32Array) || G[key].length !== C.GIFT_MAX) G[key] = new Float32Array(C.GIFT_MAX);
    if (!(G.c instanceof Uint8Array) || G.c.length !== C.GIFT_MAX) G.c = new Uint8Array(C.GIFT_MAX);
    if (!(Number.isInteger(G.n) && G.n >= 0 && G.n <= C.GIFT_MAX)) G.n = 0;
    for (let i = 0; i < G.n; i++) if (!(fin(G.t[i]) && fin(G.x[i]) && fin(G.y[i]) && fin(G.z[i]))) { G.n = 0; break; }
    const ul = Math.hypot(sa.u[0], sa.u[1], sa.u[2]);
    const uBad = !(Number.isFinite(ul) && ul > 0.5);
    let reset = uBad || !SANTA_STS.includes(sa.st) || !fin(sa.alt) || !fin(sa.T) || !(fin(sa.f[0]) && fin(sa.f[1]) && fin(sa.f[2]));
    if (uBad) santaResetPos(sa);
    else if (Math.abs(ul - 1) > 1e-9) { sa.u[0] /= ul; sa.u[1] /= ul; sa.u[2] /= ul; }
    if (!isSantaHouse(sa.k)) reset = true;
    if (reset) {
      sa.st = 'fly'; sa.T = 0;
      if (!fin(sa.alt)) sa.alt = C.SANTA_ALT;
      if (!(fin(sa.f[0]) && fin(sa.f[1]) && fin(sa.f[2]))) { sa.f[0] = 1; sa.f[1] = 0; sa.f[2] = 0; }
      santaPick(s);
    }
    sa.alt = clamp(sa.alt, 0, C.MTN_H[0] + C.SANTA_ALT + C.SANTA_CLEAR);
    sa.T = clamp(sa.T, 0, 10);
    const m = sa.man;
    if (!(fin(m.x) && fin(m.y) && fin(m.z))) { seatInto(sa, SEAT); m.x = SEAT[0]; m.y = SEAT[1]; m.z = SEAT[2]; }
    m.s = fin(m.s) ? clamp(m.s, 0, 1) : 1;
    if (s.calm) { sa.on = false; G.n = 0; }
  }
  function repair(s) {
    const c = s.chick;
    if (!(c.q instanceof Float64Array) || c.q.length !== 4) c.q = new Float64Array(4);
    const q = c.q;
    const ql = Math.hypot(q[0], q[1], q[2], q[3]);
    if (!Number.isFinite(ql) || ql < 0.5) resetChick(c); else if (Math.abs(ql - 1) > 1e-9) normQ(q);   // 刻みの終わりで正規化してあるので、ずれたときだけ（dt の分け方で結果を変えない）
    if (!fin(c.alt)) c.alt = C.ALT_CRUISE;
    if (!fin(c.altBase)) c.altBase = C.ALT_CRUISE;
    if (!fin(c.speed)) c.speed = C.V_CRUISE;
    if (!fin(c.yawRate)) c.yawRate = 0;
    if (!fin(c.ph)) c.ph = 0;
    if (!fin(c.tiltT)) c.tiltT = 0;
    if (!fin(c.hopT) || c.hopT < 0) c.hopT = 0;
    if (!fin(c.sw)) c.sw = 0;
    if (!fin(c.swA) || c.swA < 0) c.swA = C.SWIM_A_WANDER;
    if (!fin(c.swT) || c.swT <= 0.2) c.swT = C.SWIM_T_WANDER;
    if (!fin(c.pitch)) c.pitch = 0;
    c.pitch = clamp(c.pitch, -C.PITCH_MAX, C.PITCH_MAX);
    if (!fin(c.glideT) || c.glideT < 0) c.glideT = 0;
    if (!fin(c.glideNext) || c.glideNext < 0) c.glideNext = C.GLIDE_EVERY[0];
    c.altBase = clamp(c.altBase, C.ALT_MIN, ALT_TOP);
    c.alt = clamp(c.alt, C.ALT_MIN, ALT_TOP);
    c.speed = clamp(c.speed, 0, C.V_GO);
    c.yawRate = clamp(c.yawRate, -C.TURN_MAX, C.TURN_MAX);
    writeChick(c);
    if (!fin(s.t)) s.t = 0;
    if (!fin(s.acc) || s.acc < 0) s.acc = 0;
    if (!(s.rng >= 0 && s.rng <= 0xFFFFFFFF)) s.rng = 1;
    if (!fin(s.wph1)) s.wph1 = 0;
    if (!fin(s.wph2)) s.wph2 = 0;
    if (!fin(s.shakeT) || s.shakeT < 0) s.shakeT = 0;
    if (!fin(s.wobT) || s.wobT < 0) s.wobT = 0;
    if (!(s.recent instanceof Int16Array) || s.recent.length !== C.POI_RECENT) s.recent = new Int16Array(C.POI_RECENT).fill(-1);
    const g = s.goal && typeof s.goal === 'object' ? s.goal : (s.goal = { x: 0, y: 0, z: 0, k: -1, t: 0 });
    if (!fin(g.t)) g.t = 0;
    if (!(fin(g.k) && g.k >= -1 && g.k < NS)) g.k = -1;
    g.k = Math.floor(g.k);
    // 旅が壊れていたら作り直し、目当てを way[0] に
    if (repairTour(s)) backToWay(s);
    else if (s.mode !== 'wander' && s.mode !== 'go' && s.mode !== 'circle') backToWay(s);
    else if (!(fin(g.x) && fin(g.y) && fin(g.z)) || Math.hypot(g.x, g.y, g.z) < 1e-6) backToWay(s);
    const m = s.cam;
    if (!(fin(m.Ux) && fin(m.Uy) && fin(m.Uz) && fin(m.Fx) && fin(m.Fy) && fin(m.Fz)) || Math.hypot(m.Ux, m.Uy, m.Uz) < 1e-6) camToChick(s);
    if (!fin(m.yw)) m.yw = 0;
    m.yw = clamp(m.yw, -C.CAM_YAW_MAX, C.CAM_YAW_MAX);
    if (!fin(m.alt)) m.alt = c.altBase;
    m.alt = clamp(m.alt, C.ALT_MIN, ALT_TOP);
    if (!fin(m.shakeT) || m.shakeT < 0) m.shakeT = 0;
    if (!fin(m.back)) m.back = C.CAM_BACK;
    if (!fin(m.up)) m.up = C.CAM_UP;
    if (!fin(m.pitch)) m.pitch = C.CAM_PITCH;
    m.back = clamp(m.back, CAM_BACK_LIM[0], CAM_BACK_LIM[1]);   // 大きすぎる数も直す（デバッグの cam の範囲）
    m.up = clamp(m.up, CAM_UP_LIM[0], CAM_UP_LIM[1]);
    m.pitch = clamp(m.pitch, CAM_PITCH_LIM[0], CAM_PITCH_LIM[1]);
    for (let k = 0; k < s.lights.length; k++) { const L = s.lights[k]; if (!fin(L.t) || L.t < 0) L.t = 0; if (!fin(L.cool) || L.cool < 0) L.cool = 0; }
    for (let i = 0; i < s.people.length; i++) {
      const p = s.people[i], p0 = WORLD.people0[i % WORLD.people0.length];
      if (!(fin(p.s) && fin(p.a) && fin(p.v) && fin(p.side) && fin(p.ph) && fin(p.stopT))) { p.s = p0.s; p.a = p0.a; p.v = p0.v; p.side = p0.side; p.ph = 0; p.stopT = 0; }
    }
    repairSanta(s);
  }

  // ---------------- step ----------------
  function step(s, input, dt) {
    const events = [];
    if (!s || !s.chick || !s.snow || !s.cam || !Array.isArray(s.lights) || !Array.isArray(s.people)) return events;
    repair(s);
    const inp = input && typeof input === 'object' ? input : {};
    let d = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (d > C.DT_MAX) d = C.DT_MAX;
    const c = s.chick;
    // ① 押された瞬間の操作（tap → next → shake。刻みの数によらず 1 回）
    if (inp.tap === true) tapTo(s, inp.tx, inp.ty, inp.tz, events);
    if (inp.next === true) nextWay(s);
    if (inp.shake === true && s.shakeT <= 0) {
      s.shakeT = C.SHAKE_COOL;
      if (!s.calm) { s.cam.shakeT = C.CAM_SHAKE_T; s.wobT = C.WOB_T; }
      c.hopT = C.HOP_T;
      for (let i = 0; i < s.people.length; i++) s.people[i].stopT = C.P_STOP;
      shakeSnow(s);
      events.push({ type: 'shake' });
    }
    s.acc += d;
    let n = Math.floor(s.acc / STEP + 1e-6);
    s.acc -= n * STEP;
    s.acc = s.acc < 1e-9 ? 0 : Math.round(s.acc * 1e12) / 1e12;
    // ② 刻みごと
    while (n-- > 0) {
      stepFly(s);
      stepLights(s, events);
      stepPeople(s);
      if (s.santa.on && !s.calm) stepSanta(s);
      stepCam(s);
      stepSnow(s);
      if (s.shakeT > 0) s.shakeT = Math.max(0, s.shakeT - STEP);
      if (s.wobT > 0) s.wobT = Math.max(0, s.wobT - STEP);
      if (c.hopT > 0) c.hopT = Math.max(0, c.hopT - STEP);
      if (s.mode === 'circle' && s.goal.t > 0) s.goal.t = Math.max(0, s.goal.t - STEP);
      s.t += STEP;
    }
    return events;
  }

  // ---------------- 純ロジックの道具（§3.11） ----------------
  function raySphere(ox, oy, oz, dx, dy, dz, R) {
    if (!(fin(ox) && fin(oy) && fin(oz) && fin(dx) && fin(dy) && fin(dz) && fin(R)) || !(R > 0)) return -1;
    const dl = Math.hypot(dx, dy, dz);
    if (!(dl > 0) || !Number.isFinite(dl)) return -1;
    dx /= dl; dy /= dl; dz /= dl;
    const c = ox * ox + oy * oy + oz * oz - R * R;
    if (c < 0) return -1;   // o が球の中
    const b = ox * dx + oy * dy + oz * dz;
    const disc = b * b - c;
    if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc);   // 近い方の交点
    return t >= 0 ? t : -1;
  }
  // 地面（山の斜面を含む）へ当てる（§3.6.1）：外殻から入り 0.05 u 刻みで進め、地面の下に入った所を 2 分法 8 回。最長 25 u
  const RAY_SHELL = R_P + C.MTN_H[0] + 0.05, RAY_STEP = 0.05, RAY_MAX = 25;
  function rayGround(ox, oy, oz, dx, dy, dz) {
    if (!(fin(ox) && fin(oy) && fin(oz) && fin(dx) && fin(dy) && fin(dz))) return -1;
    const dl = Math.hypot(dx, dy, dz);
    if (!(dl > 0) || !Number.isFinite(dl)) return -1;
    dx /= dl; dy /= dl; dz /= dl;
    const below = (t) => { const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, r = Math.hypot(x, y, z); return r <= 0 ? -1 : r - R_P - heightN(x / r, y / r, z / r); };
    let t0 = 0;
    if (ox * ox + oy * oy + oz * oz > RAY_SHELL * RAY_SHELL) { t0 = raySphere(ox, oy, oz, dx, dy, dz, RAY_SHELL); if (t0 < 0) return -1; }
    if (below(t0) < 0) return t0;
    let a = t0;
    for (let t = t0 + RAY_STEP; t <= RAY_MAX + 1e-9; t += RAY_STEP) {
      if (below(t) < 0) {
        let lo = a, hi = t;
        for (let i = 0; i < 8; i++) { const mid = 0.5 * (lo + hi); if (below(mid) < 0) hi = mid; else lo = mid; }
        return 0.5 * (lo + hi);
      }
      a = t;
      // 外殻の外へ出て遠ざかるなら外れ
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (x * x + y * y + z * z > RAY_SHELL * RAY_SHELL && x * dx + y * dy + z * dz > 0) return -1;
    }
    return -1;
  }
  function placeChick(s, x, y, z) {
    if (!s || !s.chick || !s.cam || !(fin(x) && fin(y) && fin(z))) return false;
    const l = Math.hypot(x, y, z);
    if (!(l >= 1e-6) || !Number.isFinite(l)) return false;
    const c = s.chick;
    if (!(c.q instanceof Float64Array) || c.q.length !== 4) c.q = new Float64Array(START_Q);
    const ux = x / l, uy = y / l, uz = z / l;
    const ofx = fin(c.fx) ? c.fx : 0, ofy = fin(c.fy) ? c.fy : 0, ofz = fin(c.fz) ? c.fz : 1;
    quatFromUpFwd(c.q, ux, uy, uz, ofx, ofy, ofz);
    c.altBase = Math.max(C.ALT_CRUISE, heightN(ux, uy, uz) + C.MTN_CLEAR);
    c.glideT = 0;
    if (!fin(c.hopT) || c.hopT < 0) c.hopT = 0;
    if (!fin(c.sw)) c.sw = 0;
    if (!fin(c.swA) || c.swA < 0) c.swA = C.SWIM_A_WANDER;
    if (!fin(s.t)) s.t = 0;
    settleAlt(s);
    camToChick(s);
    if (!s.tour || typeof s.tour !== 'object' || !(s.tour.way instanceof Int16Array)) s.tour = newTour();
    if (!s.goal || typeof s.goal !== 'object') s.goal = { x: 0, y: 0, z: 0, k: -1, t: 0 };
    if (!(s.recent instanceof Int16Array) || s.recent.length !== C.POI_RECENT) s.recent = new Int16Array(C.POI_RECENT).fill(-1);
    repairTour(s);
    s.tour.tap = 0;
    backToWay(s);   // 目当ては今の周の way[i]
    return true;
  }
  // 雪の数を変える（0〜3000 に切る。雪の配列を作り直す。置き方は create と同じ）
  function setSnowCount(s, n) {
    if (!s || !s.snow || !s.cam || !s.chick) return 0;
    let k = Math.floor(num(n));
    k = clamp(k, 0, C.N_SNOW_MAX);
    if (!(s.rng >= 0 && s.rng <= 0xFFFFFFFF)) s.rng = 1;
    makeSnow(s, k);
    return k;
  }

  const api = Object.freeze({ CONST, WORLD, SCENE, create, step, camera, raySphere, personPos, placeChick, loadHelp, setSnowCount, height, rayGround, moon, santa });
  if (root) root.SnowLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
