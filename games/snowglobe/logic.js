/*
 * ペンギンの スノードーム「おおきな ほし」：ロジック（泳ぎ方・高さ・村の配置・歩く人・灯り・雪・ゆらす・飛行視点のカメラ・保存の検証）
 * 約束 docs/snowglobe-contract.md（第 3 版）§3・§4.2。コードの中の名前 chick は主役のペンギンのこと（据え置き）。
 * DOM・three.js・時計に触れない純ロジック。ブラウザでは window.SnowLogic、Node では module.exports。
 *
 * - 固定の刻み STEP = 1/120 秒。step(state, input, dt) は dt を [0, 0.1] に切って state.acc にため、STEP ごとに回す（決定的）。
 * - 乱数は state.rng（mulberry32）だけ。Math.random は使わない。
 * - 時間で近づく量は指数で厳密に：x ← xT + (x − xT)·e^(−STEP/τ)。
 * - 毎刻み new しない（作り置きを書きかえる）。出来事の配列と出来事の物だけは作る。
 * - 座標：星の中心が原点・y が上・右手系。主役（ペンギン）は クォータニオン chick.q（[x,y,z,w]）と高さ alt で持つ。
 *   基準の形は 上＝+Y・前＝+Z・左＝+X（右＝−X）。前へ進む＝ q ⊗ axisAngle(+X, ds/ρ)（go は ρ＝R_P、ほかは R_P＋alt）・向きを変える＝ q ⊗ axisAngle(+Y, yawRate·STEP)。
 *   yawRate > 0 は左へ回る。
 * - 出来事（events）は { type, ... }。type は 'go' 'light' 'kane' 'suzu' 'snowman' 'shake'。
 */
(function (root) {
  'use strict';

  // ---------------- 数値（約束 §3.4。案。第 3 版の全部の表） ----------------
  const STEP = 1 / 120;
  const DEG = Math.PI / 180;
  const CONST = Object.freeze({
    STEP,
    DT_MAX: 0.1,
    R_P: 6.0,
    R_GLASS: 10.0,
    CHICK_SCALE: 1.3, CHICK_H: 0.22,   // chick＝主役のペンギン（名前は据え置き）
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
    V_TAU: 0.6, SLOW_D: 1.0,
    TURN_MAX: 1.3, TURN_TAU: 0.35, K_STEER: 2.5,
    WANDER_A: 0.22,
    CIRC_K: 2.0,
    ARRIVE: 0.45,
    CIRCLE_R: 0.60,
    CIRCLE_T_TAP: 6, CIRCLE_T_POI: Object.freeze([3, 5]),
    POI_RECENT: 4, CHURCH_W: 2,
    POI_FALL_U: 3.0,
    TAP_SNAP: 0.15,
    LIGHT_HOLD: 30,
    LIGHT_FADE: 1.5,
    SOUND_COOL: 3,
    SHAKE_COOL: 0.95,
    SHAKE_SNOW_UP: Object.freeze([1.0, 2.0]), SHAKE_SNOW_SIDE: 0.8,
    HOP_A: 0.25, HOP_T: 0.6,
    P_STOP: 1.0,
    WOB_A: 0.05, WOB_HZ: 2.2, WOB_T: 0.9,
    CAM_BACK: 2.4, CAM_UP: 1.4, CAM_PITCH: 40 * DEG,
    CAM_TAU_UP: 0.5, CAM_TAU_FWD: 1.2, CAM_TAU_ALT: 1.0,
    CAM_SHAKE_T: 0.4, CAM_SHAKE_A: 0.06,
    N_SNOW: 2000, N_SNOW_CALM: 800, N_SNOW_MAX: 3000,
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

  // ---------------- 小さな道具 ----------------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const num = (v) => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? n : 0; };
  const frac = (v) => v - Math.floor(v);
  function rnd(s) {   // mulberry32（state.rng を進める）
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
  const acos1 = (c) => Math.acos(c < -1 ? -1 : c > 1 ? 1 : c);
  function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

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

  // ---------------- 町（§3.6。村 6＋林。距離は u。決まった手順で作り、深く凍らせる） ----------------
  function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const k of Object.keys(o)) deepFreeze(o[k]); }
    return o;
  }
  const KIND = {   // r・h・ayUp・reach・light（§3.6 の表）
    church: { r: 0.45, h: 0.9, ayUp: 0.55, reach: 0.8, light: true },
    tree: { r: 0.40, h: 0.9, ayUp: 0.88, reach: 0.6, light: true },
    snowman: { r: 0.22, h: 0.55, ayUp: 0.42, reach: 0.5, light: true },
    house: { r: 0.32, h: 0.80, ayUp: 0.40, reach: 0.6, light: true },
    lamp: { r: 0.08, h: 0.75, ayUp: 0.70, reach: 0.5, light: true },
    fir: { r: 0.25, h: 0.70, ayUp: 0, reach: 0, light: false },
  };
  function buildWorld() {
    const streets = [
      { n: [1, 0, 0], e1: [0, 1, 0], e2: [0, 0, 1] },
      { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] },
      { n: [0, 1, 0], e1: [0, 0, 1], e2: [1, 0, 0] },
    ];
    const plazas = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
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
    // 4-9. 林：8 つの雪原（三角）の中心ごとに FOREST_N 点（黄金角）
    const signs = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]];
    for (const sg of signs) {
      const m = norm3(sg);
      let b1 = cross3([0, 1, 0], m);
      if (Math.hypot(b1[0], b1[1], b1[2]) < 1e-9) b1 = cross3([1, 0, 0], m);
      b1 = norm3(b1);
      const b2 = cross3(m, b1);
      for (let i = 0; i < C.FOREST_N; i++) {
        const rho = (C.FOREST_RAD_U[0] + (C.FOREST_RAD_U[1] - C.FOREST_RAD_U[0]) * (i + 0.5) / C.FOREST_N) / R_P, th = i * 2.39996;
        const d = [Math.cos(th) * b1[0] + Math.sin(th) * b2[0], Math.cos(th) * b1[1] + Math.sin(th) * b2[1], Math.cos(th) * b1[2] + Math.sin(th) * b2[2]];
        const p = norm3([Math.cos(rho) * m[0] + Math.sin(rho) * d[0], Math.cos(rho) * m[1] + Math.sin(rho) * d[1], Math.cos(rho) * m[2] + Math.sin(rho) * d[2]]);
        if (!canPlace(p, KIND.fir.r)) continue;
        placed.push({ p, r: KIND.fir.r });
        firs.push({ p, vil: -1 });
      }
    }
    // SCENE（並び：教会・大きな木・雪だるま 0〜3・家…・街灯 0〜23・小さな木…）
    const items = [];
    const add = (id, kind, v, n, k, vil) => {
      const K = KIND[kind], f = faceOf(n);
      items.push({ id, kind, v, vil, nx: n[0], ny: n[1], nz: n[2], fx: f[0], fy: f[1], fz: f[2], r: K.r, h: K.h, ayUp: K.ayUp, reach: K.reach, k, light: K.light });
    };
    if (church) add('church', 'church', 0, church, 0, 2);
    if (tree) add('tree', 'tree', 0, tree, 0, 4);
    let si = 0;
    for (const [v, n] of snowmen) if (n) add('snowman' + si++, 'snowman', 0, n, 0, v);
    houses.forEach((h, i) => add('house' + i, 'house', i, h.p, i % 5, h.vil));
    lamps.forEach((l, i) => add('lamp' + i, 'lamp', 0, l.p, i % 5, l.vil));
    firs.forEach((f, i) => add('fir' + i, 'fir', 0, f.p, 0, f.vil));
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
      items, people0,
    });
  }
  const WORLD = buildWorld();
  const SCENE = WORLD.items;
  const NS = SCENE.length;
  // 物ごとの前もって計算する数（cos の境目。acos を毎刻み呼ばないため）
  const I_NX = new Float64Array(NS), I_NY = new Float64Array(NS), I_NZ = new Float64Array(NS);
  const I_COS_ALT = new Float64Array(NS), I_COS_REACH = new Float64Array(NS);
  let CHURCH_I = -1, TREE_I = -1;
  for (let k = 0; k < NS; k++) {
    const o = SCENE[k];
    I_NX[k] = o.nx; I_NY[k] = o.ny; I_NZ[k] = o.nz;
    I_COS_ALT[k] = Math.cos(Math.min(Math.PI, (o.r + Math.max(C.ALT_NEAR, FLOOR_OUT)) / R_P));
    I_COS_REACH[k] = o.light ? Math.cos(o.reach / R_P) : 2;   // 2 は「入らない」
    if (o.kind === 'church') CHURCH_I = k;
    if (o.kind === 'tree') TREE_I = k;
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
  // 雪の粒ごとの性質（番号だけで決まる）
  const S_FALL = new Float32Array(C.N_SNOW_MAX), S_W = new Float32Array(C.N_SNOW_MAX), S_PH = new Float32Array(C.N_SNOW_MAX);
  for (let i = 0; i < C.N_SNOW_MAX; i++) {
    S_FALL[i] = C.SNOW_FALL[0] + (C.SNOW_FALL[1] - C.SNOW_FALL[0]) * frac(i * 0.6180339887 + 0.137);
    S_W[i] = 0.5 + 0.9 * frac(i * 0.7548776662 + 0.311);
    S_PH[i] = TAU * frac(i * 0.5698402910 + 0.071);
  }
  const R_REST = R_P + 0.01;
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
  // 足もとの向き (ux,uy,uz) で lift と floor を求め、altLift・altFloor に入れる（作り置き）
  let altLift = 0, altFloor = 0;
  function liftFloor(ux, uy, uz) {
    let lift = 0, floor = C.ALT_MIN;
    for (let k = 0; k < NS; k++) {
      const d0 = I_NX[k] * ux + I_NY[k] * uy + I_NZ[k] * uz;
      if (d0 <= I_COS_ALT[k]) continue;
      const o = SCENE[k], d = R_P * acos1(d0);
      const l = (o.h + C.ALT_CLEAR) * ramp(d, o.r, o.r + C.ALT_NEAR);
      if (l > lift) lift = l;
      const f = (o.h + C.ALT_FLOOR) * ramp(d, o.r + FLOOR_IN, o.r + FLOOR_OUT);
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
    liftFloor(c.ux, c.uy, c.uz);
    c.alt = clamp(c.altBase + swimOf(c) + hopOf(c), altFloor, C.ALT_MAX);
    writeChick(c);
  }

  // ---------------- 寄り道の選び方（§3.3.1。重みは表面の距離 u） ----------------
  function pushRecent(s, k) {
    const r = s.recent;
    for (let i = r.length - 1; i > 0; i--) r[i] = r[i - 1];
    r[0] = k;
  }
  function isRecent(s, k) { const r = s.recent; for (let i = 0; i < r.length; i++) if (r[i] === k) return true; return false; }
  function poiW(c, k) { return Math.exp(-R_P * acos1(I_NX[k] * c.ux + I_NY[k] * c.uy + I_NZ[k] * c.uz) / C.POI_FALL_U) * (k === CHURCH_I ? C.CHURCH_W : 1); }
  function pickPoi(s) {
    const c = s.chick;
    let sum = 0;
    for (let k = 0; k < NS; k++) {
      if (!SCENE[k].light || isRecent(s, k)) continue;
      sum += poiW(c, k);
    }
    let x = rnd(s) * sum, pick = -1;
    for (let k = 0; k < NS; k++) {
      if (!SCENE[k].light || isRecent(s, k)) continue;
      pick = k;
      x -= poiW(c, k);
      if (x < 0) break;
    }
    if (pick < 0) pick = TREE_I;
    setGoal(s, pick);
    s.mode = 'wander';
    s.goal.t = 0;
  }
  // 目当てを物 k に（R_P の表面の点）。recent に入れる
  function setGoal(s, k) {
    const g = s.goal;
    g.x = I_NX[k] * R_P; g.y = I_NY[k] * R_P; g.z = I_NZ[k] * R_P; g.k = k;
    pushRecent(s, k);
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
  function snowOk(x, y, z) {
    const dx = x - CAMP[0], dy = y - CAMP[1], dz = z - CAMP[2];
    if (dx * dx + dy * dy + dz * dz > C.SNOW_LOCAL * C.SNOW_LOCAL) return false;
    const r2 = x * x + y * y + z * z;
    return r2 >= SNOW_IN * SNOW_IN && r2 <= SNOW_OUT * SNOW_OUT;
  }
  // 粒 i を置く。
  //   ahead が false（create）：カメラのまわりの球の一様な点。8 回で決まらなければ中心から R_GLASS − 0.2 へ写す
  //   ahead が true（置き直し）：カメラの見る向きの半球の、カメラから 4.5〜5.5 の殻の一様な点。8 回で決まらなければ
  //     カメラから水平の前（横へ ±0.6 rad）へ 4.5 の点。それでも置ける所でなければ中心からの半径を [R_P + 0.02, R_GLASS − 0.2] に切る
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
      if (!ok) { const r = Math.hypot(x, y, z) || 1, k = clamp(r, SNOW_IN, SNOW_FALLBACK) / r; x *= k; y *= k; z *= k; }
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
    const sway = C.SNOW_SWAY, RR2 = R_REST * R_REST, RO2 = SNOW_OUT * SNOW_OUT, L2 = C.SNOW_LOCAL * C.SNOW_LOCAL;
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
      if (r2 <= RR2) {   // 表面に着いた：止まる
        const k = R_REST / (Math.sqrt(r2) || 1);
        x *= k; y *= k; z *= k; vx = 0; vy = 0; vz = 0;
        Rr[i] = C.SNOW_REST[0] + (C.SNOW_REST[1] - C.SNOW_REST[0]) * rnd(s);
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

  // ---------------- 作る ----------------
  function resetChick(c) {
    c.q[0] = START_Q[0]; c.q[1] = START_Q[1]; c.q[2] = START_Q[2]; c.q[3] = START_Q[3];
  }
  function camToChick(s) {
    const c = s.chick, m = s.cam;
    m.Ux = c.ux; m.Uy = c.uy; m.Uz = c.uz; m.Fx = c.fx; m.Fy = c.fy; m.Fz = c.fz;
    m.alt = c.altBase;
  }
  function create(seed, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const calm = !!o.calm;
    let n = o.snow !== undefined && o.snow !== null ? Math.floor(num(o.snow)) : (calm ? C.N_SNOW_CALM : C.N_SNOW);
    n = clamp(n, 0, C.N_SNOW_MAX);
    let sd = Math.floor(num(seed)) >>> 0;
    if (sd === 0) sd = 1;
    const s = {
      v: 3, t: 0, acc: 0, rng: sd, calm,
      mode: 'wander',
      goal: { x: 0, y: 0, z: 0, k: -1, t: 0 },
      recent: new Int16Array(C.POI_RECENT).fill(-1),
      wph1: 0, wph2: 0,
      chick: { q: new Float64Array(4), alt: C.ALT_CRUISE, altBase: C.ALT_CRUISE, speed: C.V_CRUISE, yawRate: 0, ph: 0, tiltT: 0, hopT: 0,
        sw: 0, swA: C.SWIM_A_WANDER, swT: C.SWIM_T_WANDER, pitch: 0, glideT: 0, glideNext: 0,
        x: 0, y: 0, z: 0, ux: 0, uy: 0, uz: 0, fx: 0, fy: 0, fz: 0 },
      cam: { Ux: 0, Uy: 1, Uz: 0, Fx: 0, Fy: 0, Fz: 1, alt: C.ALT_CRUISE, shakeT: 0, back: C.CAM_BACK, up: C.CAM_UP, pitch: C.CAM_PITCH },
      snow: null,
      lights: SCENE.map((it) => ({ id: it.id, t: 0, cool: 0 })),
      people: WORLD.people0.map((p) => ({ s: p.s, a: p.a, v: p.v, side: p.side, ph: p.ph, stopT: p.stopT })),
      shakeT: 0, wobT: 0,
    };
    s.wph1 = rnd(s) * TAU; s.wph2 = rnd(s) * TAU;
    s.chick.glideNext = rand2(s, C.GLIDE_EVERY);
    resetChick(s.chick);
    // はじめの目当て：大きな もみの木（recent は 木・教会）
    s.recent[0] = CHURCH_I;
    setGoal(s, TREE_I);
    settleAlt(s);
    camToChick(s);
    makeSnow(s, n);
    return s;
  }

  // ---------------- 泳ぐ（§3.3・§3.3.3） ----------------
  function stepFly(s) {
    const c = s.chick, g = s.goal, q = c.q;
    const altPrev = c.alt;
    const ux = c.ux, uy = c.uy, uz = c.uz, fx = c.fx, fy = c.fy, fz = c.fz;
    // 目当ての向き（単位）
    const gl = Math.hypot(g.x, g.y, g.z) || 1;
    const gx = g.x / gl, gy = g.y / gl, gz = g.z / gl;
    const gu = gx * ux + gy * uy + gz * uz;
    const dist = R_P * acos1(gu);
    // 着いた
    if (s.mode !== 'circle' && gu > COS_ARRIVE) {
      if (s.mode === 'go') g.t = C.CIRCLE_T_TAP;
      else g.t = rand2(s, C.CIRCLE_T_POI);
      s.mode = 'circle';
    } else if (s.mode === 'circle' && g.t <= 0) {
      pickPoi(s);
    }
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
    // 高さ
    writeChick(c);
    liftFloor(c.ux, c.uy, c.uz);
    const altT = clamp(Math.max(C.ALT_CRUISE, altLift), C.ALT_MIN, C.ALT_MAX);
    c.altBase = altT + (c.altBase - altT) * E_ALT;
    c.alt = clamp(c.altBase + swimOf(c) + hopOf(c), altFloor, C.ALT_MAX);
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
  function stepCam(s) {
    const m = s.cam, c = s.chick;
    // U の目当て：circle なら目当ての点の向き、ほかは主役の u
    let tUx = c.ux, tUy = c.uy, tUz = c.uz;
    if (s.mode === 'circle') {
      const g = s.goal, gl = Math.hypot(g.x, g.y, g.z);
      if (gl > 1e-9) { tUx = g.x / gl; tUy = g.y / gl; tUz = g.z / gl; }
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
    const k = Fx * Ux + Fy * Uy + Fz * Uz;
    Fx -= k * Ux; Fy -= k * Uy; Fz -= k * Uz;
    l = Math.hypot(Fx, Fy, Fz);
    if (l < 1e-6) {
      const k2 = c.fx * Ux + c.fy * Uy + c.fz * Uz;
      Fx = c.fx - k2 * Ux; Fy = c.fy - k2 * Uy; Fz = c.fz - k2 * Uz;
      l = Math.hypot(Fx, Fy, Fz) || 1;
    }
    m.Ux = Ux; m.Uy = Uy; m.Uz = Uz; m.Fx = Fx / l; m.Fy = Fy / l; m.Fz = Fz / l;
    // 高さは altBase へ（うねり・hop にはついていかない）
    m.alt = c.altBase + (m.alt - c.altBase) * E_CALT;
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
    c.altBase = clamp(c.altBase, C.ALT_MIN, C.ALT_MAX);
    c.alt = clamp(c.alt, C.ALT_MIN, C.ALT_MAX);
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
    if (s.mode !== 'wander' && s.mode !== 'go' && s.mode !== 'circle') pickPoi(s);
    else if (!(fin(g.x) && fin(g.y) && fin(g.z)) || Math.hypot(g.x, g.y, g.z) < 1e-6) pickPoi(s);
    const m = s.cam;
    if (!(fin(m.Ux) && fin(m.Uy) && fin(m.Uz) && fin(m.Fx) && fin(m.Fy) && fin(m.Fz)) || Math.hypot(m.Ux, m.Uy, m.Uz) < 1e-6) camToChick(s);
    if (!fin(m.alt)) m.alt = c.altBase;
    m.alt = clamp(m.alt, C.ALT_MIN, C.ALT_MAX);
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
    if (inp.next === true) pickPoi(s);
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
  function placeChick(s, x, y, z) {
    if (!s || !s.chick || !s.cam || !(fin(x) && fin(y) && fin(z))) return false;
    const l = Math.hypot(x, y, z);
    if (!(l >= 1e-6) || !Number.isFinite(l)) return false;
    const c = s.chick;
    if (!(c.q instanceof Float64Array) || c.q.length !== 4) c.q = new Float64Array(START_Q);
    const ux = x / l, uy = y / l, uz = z / l;
    const ofx = fin(c.fx) ? c.fx : 0, ofy = fin(c.fy) ? c.fy : 0, ofz = fin(c.fz) ? c.fz : 1;
    quatFromUpFwd(c.q, ux, uy, uz, ofx, ofy, ofz);
    c.altBase = C.ALT_CRUISE;
    c.glideT = 0;
    if (!fin(c.hopT) || c.hopT < 0) c.hopT = 0;
    if (!fin(c.sw)) c.sw = 0;
    if (!fin(c.swA) || c.swA < 0) c.swA = C.SWIM_A_WANDER;
    if (!fin(s.t)) s.t = 0;
    settleAlt(s);
    camToChick(s);
    pickPoi(s);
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

  const api = Object.freeze({ CONST, WORLD, SCENE, create, step, camera, raySphere, personPos, placeChick, loadHelp, setSnowCount });
  if (root) root.SnowLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null);
