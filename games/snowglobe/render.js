/*
 * ひよこの スノードーム「ちいさな ほし」：描画（B）。ES module。
 * 約束 docs/snowglobe-contract.md 第 2 版 §4.3・§5.1・§6.2。
 *
 *   SnowRender.ok / SnowRender.ready / SnowRender.reason   // 読み込み時の判定（WebGL2・three.js・models.js）
 *   const r = SnowRender.create(canvas, { calm });         // 作れないときは throw（main が案内を出す）
 *   r.resize(cssW, cssH)                                   // ピクセル比は端末のまま（第 1 段階）
 *   r.frame(state, events, dt)                             // 毎コマ
 *   r.pick(clientX, clientY) → { x, y, z } | null          // 画面の点 → 星の表面の点（logic の座標）。空・ガラスは null
 *   r.project(x, y, z) → { x, y }                          // logic の座標 → NDC（ゆれ込み。作り置きを返す）
 *   r.stats() → { calls, triangles, points, transparent, lights, pointLights, shadow, dpr, drawMs,
 *                 snow, geometries, textures, chunks, glows, movers }
 *   r.setDpr(n) / r.dispose()
 *
 * 読み込みが終わると document に `snowrender` の知らせ（detail = { ok, reason }）を出す。
 * WebGL2 が作れない・three.js や models.js が読めないときも例外を外へ投げず、ok: false で知らせる。
 *
 * 軽量化は第 1 段階だけ（§5.1）：
 *  ① 視錐台カリング（既定）・far = 35・面の少ない形・雪の上限は logic
 *  ② 動かない景色は 1 つに結合・灯りは InstancedMesh 1 つ・動く小物（人・ぼうし・鐘）も 1 つ・
 *     影と光の輪と目印も 1 つ・雪は Points 1 回・材質は 6 つ（Lambert・地面の Lambert・Basic・Points 2・ガラス）
 *  ③ 影なし（丸い影の絵）・光 2 個（半球＋月）・半透明はガラス 1 枚・後処理なし・antialias なし・霧なし・Lambert
 * 毎コマ new しない（作り置きの Vector3・Matrix4・Color・配列だけを書きかえる）。
 * 描く回数：景色 1・灯り 1・木の星 1・動く小物 1・ひよこ 3・影と輪 1・雪 1・夜空 1・ガラス 1 ＝ 11。
 */

const R_GLASS = 4.0;       // ガラスの球の半径
const NEAR = 0.1;
const FAR = 35;            // 夜空の星（中心から 20〜24）がカメラ（8.5）の反対側で 32.5 まで離れる
const SKY = 0x0b1533;      // 夜空の色（ずっと夜）
const LIGHT_RISE = 0.3;    // 灯りが明るくなるまでの秒
const OFF_K = 0.15;        // 消えている灯りの明るさ（真っ暗にしない）
const HAT_T = 0.6;         // 雪だるまの ぼうし
const BELL_T = 1.5;        // 教会の鐘のゆれ
const MARK_FADE = 2.0;     // タップの目印が着いてから うすくなる秒
const SNOW_SIZE = 0.038;   // 雪の粒の大きさ（u。PM 決定 0.07 → 0.05 → 0.038：ゆらしても星・人・灯りが隠れない）
const SNOW_MAX_PX = 5;     // 雪の粒のいちばん大きい見た目（CSS の px。カメラのすぐ前の粒が大きくなりすぎない）
const STAR_PX = 2.2;       // 夜空の星の点の大きさ（CSS の px。× ピクセル比）
const PORT_FILL = 0.88;    // 縦長：星（半径 R_P）の幅を画面の横幅の約 88% に（PM 決定。星の左右は切れない）
const PORT_SHIFT = 0.12;   // 縦長：絵を NDC で 0.12 上へずらす（上の空きを減らす。レンズのずらし＝見る向きは logic のまま）
const LAND_FILL = 0.57;    // 横長：星（半径 R_P）の直径を画面の高さの約 57% に（PM 決定。下限 58° をやめた）
const BOTTOM_FIT = 0.91;   // ただし 星の中心 − R_P×(カメラの上)（星そのものの下の端）が画面の下の端より内に入る広さは保つ（GW6。ゆらゆら・カメラの遅れの余り込み）
// 地面の色（sRGB。星の表面はフラグメントで道・広場・池を塗る）
const GROUND_SNOW = 0xeef4fc, GROUND_STREET = 0x8f9ab2, GROUND_PLAZA = 0xb39a80, GROUND_POND = 0xa6d6ef;
const CAP_SEG = 14;        // 光の輪・動かない丸い影の円の分け数
const SH_SEG = 16;         // ひよこの影
const MK_SEG = 20;         // タップの目印

let THREE = null;
let M = null;

function announce(ok, reason) {
  const api = window.SnowRender;
  api.ok = ok;
  api.reason = reason;
  api.ready = true;
  try {
    document.dispatchEvent(new CustomEvent('snowrender', { detail: { ok, reason } }));
  } catch (e) { /* 知らせを出せなくても落とさない */ }
}

function probeWebGL2() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return true;
  } catch (e) {
    return false;
  }
}

function pickModels(ns) {
  const cand = [ns && ns.SnowModels, ns && ns.default, ns, window.SnowModels];
  for (const c of cand) {
    if (c && typeof c.chick === 'function' && typeof c.planet === 'function') return c;
  }
  return null;
}

window.SnowRender = {
  ok: false,
  ready: false,
  reason: 'loading',
  create(canvas, opts) {
    if (!this.ok) throw new Error('SnowRender: ' + this.reason);
    return createRenderer(canvas, opts || {});
  },
};

(async function init() {
  if (!probeWebGL2()) { announce(false, 'webgl2'); return; }
  try {
    THREE = await import('./vendor/three.module.min.js');
  } catch (e) { announce(false, 'three'); return; }
  let ns = null;
  try { ns = await import('./models.js'); } catch (e) { ns = null; }
  M = pickModels(ns);
  if (!M) { announce(false, 'models'); return; }
  announce(true, '');
})();

/* ---------------- 形の組み立ての小道具（作るときだけ。毎コマは使わない） ---------------- */

function asArrays(geo) {
  // index なし・position/normal/color の 3 つにそろえる
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.getAttribute('normal')) { if (g === geo) g = g.clone(); g.computeVertexNormals(); }
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color');
  return { g, pos, nor, col, n: pos.count };
}

// 頂点を集めて 1 つの BufferGeometry にする
class Bucket {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; }
  // a＝星の地面の色を使う割合（1＝地面そのもの。光の輪・影のふちを地面になじませる）
  push(px, py, pz, nx, ny, nz, r, g, b, a) {
    this.p.push(px, py, pz); this.n.push(nx, ny, nz); this.c.push(r, g, b); this.a.push(a || 0);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aPlanet', new THREE.Float32BufferAttribute(this.a, 1));
    g.computeBoundingSphere();
    return g;
  }
  get count() { return this.p.length / 3; }
}

const num = (v, d) => (Number.isFinite(v) ? v : d);

/* ---------------- 本体 ---------------- */

function createRenderer(canvas, opts) {
  const T = THREE;
  const L = window.SnowLogic;
  if (!L || !L.WORLD || !Array.isArray(L.SCENE) || typeof L.camera !== 'function') {
    throw new Error('SnowRender: logic');
  }
  const CONST = L.CONST || {};
  const WORLD = L.WORLD;
  const SCENE = L.SCENE;
  const R_P = num(WORLD.R_P, num(CONST.R_P, 2));
  const CHICK_SCALE = num(CONST.CHICK_SCALE, 1.6);
  const LIGHT_FADE = num(CONST.LIGHT_FADE, 1.5);
  const WOB_A = num(CONST.WOB_A, 0.05), WOB_HZ = num(CONST.WOB_HZ, 2.2), WOB_T = num(CONST.WOB_T, 0.9);
  const P_BOB = num(CONST.P_BOB, 0.012);
  const N_PEOPLE = Math.max(0, (num(CONST.N_PEOPLE, Array.isArray(WORLD.people0) ? WORLD.people0.length : 8)) | 0);
  const calm = !!opts.calm;

  // WebGL2 を自分で作る（作れないとき three.js は console.error を出すので、先に確かめて throw）
  const attrs = { alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true,
    preserveDrawingBuffer: false, powerPreference: 'high-performance' };
  let gl = null;
  try { gl = canvas.getContext('webgl2', attrs); } catch (e) { gl = null; }
  if (!gl) throw new Error('SnowRender: webgl2');

  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: false });
  renderer.setPixelRatio(window.devicePixelRatio || 1); // 第 1 段階：端末のまま（上限は第 2 段階）
  renderer.shadowMap.enabled = false;                    // ③ 影は使わない
  renderer.info.autoReset = true;
  renderer.setClearColor(SKY, 1);

  const scene = new T.Scene();
  scene.background = new T.Color(SKY);

  const camera = new T.PerspectiveCamera(70, 1, NEAR, FAR);
  camera.position.set(0, 0, 8.5);

  // ③ 光は 2 個（点光源なし）。半球の光の「上」と月の向きは、毎コマ カメラに合わせる
  const hemi = new T.HemisphereLight(0xd2d8f4, 0x50466a, 1.7);
  const moon = new T.DirectionalLight(0xfff4e2, 1.7);
  moon.castShadow = false;
  moon.target.position.set(0, 0, 0);
  scene.add(hemi, moon, moon.target);

  // スノードームぜんたい（ゆらす で星の中心まわりに回す）。夜空の星と光は scene に直接
  const world = new T.Group();
  scene.add(world);

  // 材質（5 つ）
  const matLambert = new T.MeshLambertMaterial({ vertexColors: true });
  // 星の地面と影・光の輪：Lambert ＋ フラグメントで道（3 本の大円）・広場・池をくっきり塗る（三角形は増やさない）
  const matGround = new T.MeshLambertMaterial({ vertexColors: true });
  const lin = (hex) => new T.Color(hex);   // three の Color は linear で持つ（uniform も linear）
  const groundU = {
    uSt: { value: [0, 1, 2].map((i) => { const st = WORLD.streets && WORLD.streets[i]; const n = st && st.n; return n ? new T.Vector3(n[0], n[1], n[2]).normalize() : new T.Vector3(0, 0, 0); }) },
    uPl: { value: [0, 1, 2, 3, 4, 5].map((i) => { const q = WORLD.plazas && WORLD.plazas[i]; return q ? new T.Vector3(q[0], q[1], q[2]).normalize() : new T.Vector3(0, 0, 0); }) },
    uPond: { value: new T.Vector4(0, 0, 0, -1) },
    uW: { value: num(CONST.STREET_W, 0.07) },
    uPR: { value: num(CONST.PLAZA_RAD, 0.16) },
    uSnowC: { value: lin(GROUND_SNOW) },
    uStreetC: { value: lin(GROUND_STREET) },
    uPlazaC: { value: lin(GROUND_PLAZA) },
    uPondC: { value: lin(GROUND_POND) },
  };
  if (WORLD.pond && Array.isArray(WORLD.pond.n)) {
    const pn = new T.Vector3(WORLD.pond.n[0], WORLD.pond.n[1], WORLD.pond.n[2]).normalize();
    groundU.uPond.value.set(pn.x, pn.y, pn.z, num(WORLD.pond.rad, num(CONST.POND_RAD, 0.18)));
  }
  matGround.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, groundU);
    sh.vertexShader = 'attribute float aPlanet;\nvarying float vPlanet;\nvarying vec3 vObj;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlanet = aPlanet;\nvObj = position;');
    sh.fragmentShader = GROUND_FS_HEAD + sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, groundCol(normalize(vObj)), vPlanet);');
  };
  matGround.customProgramCacheKey = () => 'snowGround';
  const matGlow = new T.MeshBasicMaterial({ color: 0xffffff });
  const dotTex = makeDotTexture(T);
  const matSnow = new T.PointsMaterial({ size: SNOW_SIZE, map: dotTex, alphaTest: 0.5, transparent: false,
    sizeAttenuation: true, color: 0xffffff, depthWrite: true });
  // すぐ前の粒が大きくなりすぎない（塗る画素も減る＝③）。上限は CSS の px × ピクセル比
  const snowMaxPt = { value: SNOW_MAX_PX };
  matSnow.onBeforeCompile = (sh) => {
    sh.uniforms.uMaxPt = snowMaxPt;
    sh.vertexShader = 'uniform float uMaxPt;\n' + sh.vertexShader.replace('#include <logdepthbuf_vertex>',
      'gl_PointSize = min(gl_PointSize, uMaxPt);\n#include <logdepthbuf_vertex>');
  };
  matSnow.customProgramCacheKey = () => 'snowMaxPt';
  const matStar = new T.PointsMaterial({ size: STAR_PX, map: dotTex, alphaTest: 0.5, transparent: false,
    sizeAttenuation: false, color: 0xdfe6ff });
  const matGlass = new T.ShaderMaterial({
    vertexShader: GLASS_VS,
    fragmentShader: GLASS_FS,
    side: T.FrontSide,     // 外から見る
    transparent: true,
    depthWrite: false,
  });

  const disposables = [matLambert, matGround, matGlow, matSnow, matStar, matGlass, dotTex];
  const own = (g) => { disposables.push(g); return g; };

  /* ---- 作り置きの道具 ---- */
  const tmpV = new T.Vector3();
  const tmpW = new T.Vector3();
  const tmpN = new T.Vector3();
  const vN = new T.Vector3();
  const vF = new T.Vector3();
  const vL = new T.Vector3();
  const mtx = new T.Matrix4();
  const mtx2 = new T.Matrix4();
  const mtx3 = new T.Matrix4();
  const nMat = new T.Matrix3();
  const quat = new T.Quaternion();

  // 上＝n・前＝f（・左＝n×f）・足もと＝n·(R_P + lift)・大きさ s の行列を out に
  function basis(out, nx, ny, nz, fx, fy, fz, s, lift) {
    vN.set(nx, ny, nz).normalize();
    vF.set(fx, fy, fz);
    vF.addScaledVector(vN, -vF.dot(vN));
    if (vF.lengthSq() < 1e-12) { vF.set(Math.abs(vN.y) < 0.9 ? 0 : 1, Math.abs(vN.y) < 0.9 ? 1 : 0, 0); vF.addScaledVector(vN, -vF.dot(vN)); }
    vF.normalize();
    vL.crossVectors(vN, vF);
    out.makeBasis(vL, vN, vF);
    if (s !== 1) out.scale(tmpW.set(s, s, s));
    const r = R_P + (lift || 0);
    out.setPosition(vN.x * r, vN.y * r, vN.z * r);
    return out;
  }

  /* ---- 星の表面（M.planet）：色を引けるように、向きと色を取っておく ---- */
  const planetGeo = M.planet({
    R: R_P,
    streets: (WORLD.streets || []).map((s) => s.n),
    width: num(CONST.STREET_W, 0.07),
    plazas: WORLD.plazas || [],
    plazaRad: num(CONST.PLAZA_RAD, 0.16),
    pond: WORLD.pond || null,
  });
  const pArr = asArrays(planetGeo);
  // 向き (x,y,z) の地面の色 → out（シェーダーの groundCol と同じ決まり。影の中心・目印の色に使う）
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function groundColorAt(x, y, z, out) {
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= l; y /= l; z /= l;
    out.copy(groundU.uSnowC.value);
    let ds = 10;
    for (const n of groundU.uSt.value) { if (n.lengthSq() > 0) ds = Math.min(ds, Math.asin(Math.min(1, Math.abs(n.x * x + n.y * y + n.z * z)))); }
    const W = groundU.uW.value;
    out.lerp(groundU.uStreetC.value, 1 - smooth(W - 0.004, W + 0.004, ds));
    let dp = 10;
    for (const q of groundU.uPl.value) { if (q.lengthSq() > 0) dp = Math.min(dp, Math.acos(Math.max(-1, Math.min(1, q.x * x + q.y * y + q.z * z)))); }
    const PR = groundU.uPR.value;
    out.lerp(groundU.uPlazaC.value, 1 - smooth(PR - 0.004, PR + 0.004, dp));
    const pd = groundU.uPond.value;
    if (pd.w > 0) {
      const dq = Math.acos(Math.max(-1, Math.min(1, pd.x * x + pd.y * y + pd.z * z)));
      out.lerp(groundU.uPondC.value, 1 - smooth(pd.w - 0.004, pd.w + 0.004, dq));
    }
    return out;
  }

  /* ---- ② 動かない景色：1 つにまとめる ---- */
  const chunkB = new Bucket();
  function addGeo(geo, matrix, ground) {
    const a = asArrays(geo);
    if (matrix) nMat.getNormalMatrix(matrix);
    for (let i = 0; i < a.n; i++) {
      tmpV.fromBufferAttribute(a.pos, i); if (matrix) tmpV.applyMatrix4(matrix);
      tmpN.fromBufferAttribute(a.nor, i); if (matrix) tmpN.applyMatrix3(nMat).normalize();
      const r = a.col ? a.col.getX(i) : 1, g = a.col ? a.col.getY(i) : 1, b = a.col ? a.col.getZ(i) : 1;
      chunkB.push(tmpV.x, tmpV.y, tmpV.z, tmpN.x, tmpN.y, tmpN.z, r, g, b, ground ? 1 : 0);
    }
    if (a.g !== geo) a.g.dispose();
  }
  addGeo(planetGeo, null, true);   // 色はシェーダーが塗る（M の頂点の色は使わない）
  if (pArr.g !== planetGeo) pArr.g.dispose();
  planetGeo.dispose();

  // 星の表面に沿う円（中心の色 → ふちの色）。B は Bucket（作るとき）
  const capT1 = new T.Vector3(), capT2 = new T.Vector3(), capC = new T.Vector3(), capP = new T.Vector3();
  function tangents(nx, ny, nz) {
    vN.set(nx, ny, nz).normalize();
    capT1.set(Math.abs(vN.y) < 0.9 ? 0 : 1, Math.abs(vN.y) < 0.9 ? 1 : 0, 0);
    capT1.addScaledVector(vN, -capT1.dot(vN)).normalize();
    capT2.crossVectors(vN, capT1); // t1 × t2 = n
    return vN;
  }
  function capPoint(n, ang, a, rr) {
    const c = Math.cos(ang), s = Math.sin(ang);
    capP.copy(n).multiplyScalar(c)
      .addScaledVector(capT1, s * Math.cos(a))
      .addScaledVector(capT2, s * Math.sin(a))
      .multiplyScalar(rr);
    return capP;
  }
  function pushCap(B, nx, ny, nz, rad, cr, cg, cb, er, eg, eb, lift, seg) {
    const n = tangents(nx, ny, nz);
    const rr = R_P + lift, ang = rad / R_P;
    capC.copy(n).multiplyScalar(rr);
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
      B.push(capC.x, capC.y, capC.z, n.x, n.y, n.z, cr, cg, cb);
      capPoint(n, ang, a0, rr); B.push(capP.x, capP.y, capP.z, capP.x / rr, capP.y / rr, capP.z / rr, er, eg, eb, 1);
      capPoint(n, ang, a1, rr); B.push(capP.x, capP.y, capP.z, capP.x / rr, capP.y / rr, capP.z / rr, er, eg, eb, 1);
    }
  }

  const glowList = [];   // { si, kind, m: Matrix4, off: Color, on: Color, delay }
  const starList = [];   // 木の星 { si, m, off, on, shown }
  const ringList = [];   // 光の輪 { si, nx,ny,nz, rad, edge: Color }
  const hats = [];       // { id, base: Matrix4（ぼうしの付け根）, t }
  let bell = null;       // { base: Matrix4, t, geo }
  const edgeC = new T.Color();
  const shadeC = new T.Color();

  const WIN_ON = new T.Color(0xffd36a);
  const winOff = WIN_ON.clone().multiplyScalar(OFF_K);
  function glowAt(si, kind, itemM, p, sx, sy, sz, rotY, on, off, delay) {
    const m = new T.Matrix4();
    quat.setFromAxisAngle(tmpW.set(0, 1, 0), rotY || 0);
    m.compose(tmpV.set(p.x, p.y, p.z), quat, tmpN.set(sx, sy, sz));
    m.premultiply(itemM);
    glowList.push({ si, kind, m, on, off, delay: delay || 0 });
  }
  function windowsOf(si, itemM, wins) {
    for (const w of wins || []) {
      if (!w || !Number.isFinite(w.x)) continue;
      const half = num(w.size, 0.1) * 0.55;
      const side = w.side === true || (w.side === undefined && Math.abs(w.x) > Math.abs(w.z) + 1e-6);
      glowAt(si, 'window', itemM, w, half, half, 0.014, side ? Math.PI / 2 : 0, WIN_ON, winOff, 0);
    }
  }
  // 形の高さが約束の h を超えるときだけ縮める（models が約束どおりなら 1）
  function fitScale(geo, h) {
    if (!Number.isFinite(h) || h <= 0) return 1;
    geo.computeBoundingBox();
    const top = geo.boundingBox.max.y;
    return top > h * 1.02 ? h / top : 1;
  }

  const ORN_ON = [0xff5a5a, 0x6ad1ff, 0xffd84a, 0xff8ad8, 0x8aff8a];
  const ORN_OFF = [0x6a2a2a, 0x2a4a5a, 0x5a4a1a, 0x5a2a4a, 0x2a5a2a];
  const BULB_ON = new T.Color(0xfff0b0), BULB_OFF = new T.Color(0x5a5a52);
  const BELL_ON = new T.Color(0xffe08a), BELL_OFF = new T.Color(0xffe08a).multiplyScalar(OFF_K);
  const STAR_ON = new T.Color(0xfff2a0), STAR_OFF = new T.Color(0x8a7a3a);
  const snowIndex = new Map();

  SCENE.forEach((it, si) => {
    const nx = num(it.nx, 0), ny = num(it.ny, 1), nz = num(it.nz, 0);
    const fx = num(it.fx, 0), fy = num(it.fy, 0), fz = num(it.fz, 1);
    const rr = num(it.r, 0.3);
    const itemM = new T.Matrix4();
    const place = (geo) => basis(itemM, nx, ny, nz, fx, fy, fz, fitScale(geo, it.h), 0);
    const shadow = (k) => {
      groundColorAt(nx, ny, nz, edgeC);
      shadeC.copy(edgeC).multiplyScalar(0.7);
      pushCap(chunkB, nx, ny, nz, rr * k, shadeC.r, shadeC.g, shadeC.b, edgeC.r, edgeC.g, edgeC.b, 0.008, CAP_SEG);
    };

    if (it.kind === 'house') {
      const geo = M.house(num(it.v, 0) | 0);
      place(geo);
      addGeo(geo, itemM);
      windowsOf(si, itemM, geo.userData && geo.userData.windows);
      geo.dispose();
      // 前の光の輪（家の前＝道の方へ r＋0.12）
      tmpV.set(nx, ny, nz).normalize();
      const a = (rr + 0.12) / R_P;
      vF.set(fx, fy, fz).normalize();
      tmpW.copy(tmpV).multiplyScalar(Math.cos(a)).addScaledVector(vF, Math.sin(a)).normalize();
      ringList.push({ si, nx: tmpW.x, ny: tmpW.y, nz: tmpW.z, rad: 0.24 });
    } else if (it.kind === 'church') {
      const c = M.church();
      place(c.body);
      addGeo(c.body, itemM);
      windowsOf(si, itemM, c.windows);
      c.body.dispose();
      if (c.bell && c.bell.geo) {
        const b = c.bell;
        const base = new T.Matrix4().makeTranslation(num(b.x, 0), num(b.y, 0.6), num(b.z, 0)).premultiply(itemM);
        bell = { base, t: 0, geo: b.geo };
        const br = num(b.r, 0.05);
        glowAt(si, 'bell', itemM, { x: num(b.x, 0), y: num(b.y, 0.6) - br * 0.9, z: num(b.z, 0) },
          br * 0.55, br * 0.55, br * 0.55, 0, BELL_ON, BELL_OFF, 0);
      }
      shadow(1.15);
    } else if (it.kind === 'tree') {
      const t = M.tree();
      const s = fitScale(t.body, it.h);
      basis(itemM, nx, ny, nz, fx, fy, fz, s, 0);
      addGeo(t.body, itemM);
      t.body.dispose();
      const orns = (t.ornaments || []).slice().sort((a, b) => a.y - b.y);
      orns.forEach((o, k) => {
        glowAt(si, 'ornament', itemM, o, 0.045, 0.045, 0.045, 0, new T.Color(ORN_ON[k % 5]), new T.Color(ORN_OFF[k % 5]),
          0.12 + k * 0.09);
      });
      if (t.star) {
        const m = new T.Matrix4().makeTranslation(t.star.x, t.star.y, t.star.z).premultiply(itemM);
        if (typeof M.star === 'function') starList.push({ si, m, off: STAR_OFF, on: STAR_ON, shown: -1 });
        else { glowList.push({ si, kind: 'star', m: m.scale(tmpW.set(0.075, 0.075, 0.04)), on: STAR_ON, off: STAR_OFF, delay: 0 }); }
      }
      shadow(1.0);
    } else if (it.kind === 'lamp') {
      const l = M.lamp();
      place(l.body);
      addGeo(l.body, itemM);
      l.body.dispose();
      if (l.bulb) {
        const br = num(l.bulb.r, 0.05);
        glowAt(si, 'bulb', itemM, l.bulb, br, br, br, 0, BULB_ON, BULB_OFF, 0);
      }
      ringList.push({ si, nx, ny, nz, rad: 0.32 });
    } else if (it.kind === 'snowman') {
      const s = M.snowman();
      place(s.body);
      addGeo(s.body, itemM);
      if (s.hat) {
        let hb = s.hatBase;
        if (!hb || !Number.isFinite(hb.y)) {
          s.body.computeBoundingBox();
          hb = { x: 0, y: s.body.boundingBox.max.y, z: 0 };
        }
        const base = new T.Matrix4().makeTranslation(num(hb.x, 0), hb.y, num(hb.z, 0)).premultiply(itemM);
        snowIndex.set(it.id, hats.length);
        hats.push({ id: it.id, base, t: 0, geo: s.hat });
      }
      s.body.dispose();
      shadow(1.2);
    } else if (it.kind === 'fir') {
      const g = typeof M.fir === 'function' ? M.fir() : null;
      if (g) {
        place(g);
        addGeo(g, itemM);
        g.dispose();
        shadow(1.1);
      }
    }
  });

  const chunkGeo = own(chunkB.build());
  const chunk = new T.Mesh(chunkGeo, matGround);
  chunk.matrixAutoUpdate = false;
  world.add(chunk);

  /* ---- ② 灯り：InstancedMesh 1 つ（形は 20 面） ---- */
  const glowGeo = own(new T.IcosahedronGeometry(1, 0));
  const glow = new T.InstancedMesh(glowGeo, matGlow, Math.max(1, glowList.length));
  glow.count = glowList.length;
  glowList.forEach((g, i) => { glow.setMatrixAt(i, g.m); glow.setColorAt(i, g.off); });
  glow.instanceMatrix.needsUpdate = true;
  if (glow.instanceColor) glow.instanceColor.needsUpdate = true;
  glow.computeBoundingSphere();
  world.add(glow);
  let starMesh = null;
  if (starList.length) {
    const sg = own(M.star());
    starMesh = new T.InstancedMesh(sg, matGlow, starList.length);
    starList.forEach((g, i) => { starMesh.setMatrixAt(i, g.m); starMesh.setColorAt(i, g.off); });
    starMesh.instanceMatrix.needsUpdate = true;
    starMesh.instanceColor.needsUpdate = true;
    starMesh.computeBoundingSphere();
    world.add(starMesh);
  }

  /* ---- ② 動く小物：人・ぼうし・鐘を 1 つの形に（毎コマ頂点を書きかえる） ---- */
  const pieces = [];   // { pos: Float32Array（元の形）, n, at（頂点の始まり）, m: Matrix4 }
  const moverB = new Bucket();
  function addPiece(geo) {
    const a = asArrays(geo);
    const src = new Float32Array(a.n * 3);
    const srcN = new Float32Array(a.n * 3);
    for (let i = 0; i < a.n; i++) {
      src[i * 3] = a.pos.getX(i); src[i * 3 + 1] = a.pos.getY(i); src[i * 3 + 2] = a.pos.getZ(i);
      srcN[i * 3] = a.nor.getX(i); srcN[i * 3 + 1] = a.nor.getY(i); srcN[i * 3 + 2] = a.nor.getZ(i);
      const r = a.col ? a.col.getX(i) : 1, g = a.col ? a.col.getY(i) : 1, b = a.col ? a.col.getZ(i) : 1;
      moverB.push(0, 0, 0, a.nor.getX(i), a.nor.getY(i), a.nor.getZ(i), r, g, b);
    }
    const pc = { pos: src, nor: srcN, n: a.n, at: moverB.count - a.n };
    pieces.push(pc);
    if (a.g !== geo) a.g.dispose();
    geo.dispose();
    return pc;
  }
  const people = [];
  const canPerson = typeof M.person === 'function' && typeof L.personPos === 'function';
  for (let i = 0; canPerson && i < N_PEOPLE; i++) {
    const p = M.person(i);
    const leg = (g, pv) => {
      const piv = new T.Vector3(num(pv && pv.x, 0), num(pv && pv.y, 0.08), num(pv && pv.z, 0));
      g.computeBoundingBox();
      // 付け根が原点の形（下へ垂れる）か、体の座標の形か
      const atOrigin = g.boundingBox.max.y <= piv.y * 0.5;
      return { pc: addPiece(g), piv, atOrigin };
    };
    people.push({
      body: addPiece(p.body),
      legL: leg(p.legL, p.legPivotL),
      legR: leg(p.legR, p.legPivotR),
      look: 0,
      out: { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0, ph: 0, stop: false },
    });
  }
  hats.forEach((h) => { h.pc = addPiece(h.geo); h.geo = null; });
  if (bell) { bell.pc = addPiece(bell.geo); bell.geo = null; }
  const moverGeo = own(moverB.build());
  moverGeo.getAttribute('position').setUsage(T.DynamicDrawUsage);
  moverGeo.getAttribute('normal').setUsage(T.DynamicDrawUsage);
  moverGeo.boundingSphere = new T.Sphere(new T.Vector3(), R_GLASS);
  const movers = new T.Mesh(moverGeo, matLambert);
  movers.frustumCulled = false;
  movers.matrixAutoUpdate = false;
  world.add(movers);
  const moverPos = moverGeo.getAttribute('position');
  const moverNor = moverGeo.getAttribute('normal');

  // 元の形を行列 m で置く（回転と平行移動だけ＝法線も同じ 3×3 で回す）
  function writePiece(pc, m) {
    const e = m.elements, src = pc.pos, sn = pc.nor, dst = moverPos.array, dn = moverNor.array;
    let o = pc.at * 3;
    for (let i = 0, k = 0; i < pc.n; i++, k += 3, o += 3) {
      const x = src[k], y = src[k + 1], z = src[k + 2];
      dst[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
      dst[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      dst[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = sn[k], b = sn[k + 1], c = sn[k + 2];
      dn[o] = e[0] * a + e[4] * b + e[8] * c;
      dn[o + 1] = e[1] * a + e[5] * b + e[9] * c;
      dn[o + 2] = e[2] * a + e[6] * b + e[10] * c;
    }
  }

  /* ---- 影・光の輪・タップの目印：1 つの形（頂点の位置と色を書きかえる） ---- */
  // 並び：[ひよこの影 SH_SEG 三角] [目印 MK_SEG×4 三角] [光の輪 CAP_SEG 三角 × ringList]
  const decalB = new Bucket();
  const SH_AT = 0;
  for (let i = 0; i < SH_SEG * 3; i++) decalB.push(0, 0, 0, 0, 1, 0, 1, 1, 1, i % 3 === 0 ? 0 : 1);   // 中心 0・ふち 1
  const MK_AT = decalB.count;
  // 目印：内のふち・外のふちは地面（1）、真ん中の輪は目印の色（0）。writeMark の頂点の順と同じ
  const MK_PAT = [1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0];
  for (let i = 0; i < MK_SEG * 12; i++) {
    const band = Math.floor(i / (MK_SEG * 6)), j = i % 6;
    decalB.push(0, 0, 0, 0, 1, 0, 1, 1, 1, MK_PAT[band * 6 + j]);
  }
  const RING_AT = decalB.count;
  const WARM = new T.Color(1.0, 0.72, 0.34).multiplyScalar(1.9);
  ringList.forEach((r) => {
    r.edge = groundColorAt(r.nx, r.ny, r.nz, new T.Color());
    pushCap(decalB, r.nx, r.ny, r.nz, r.rad, r.edge.r, r.edge.g, r.edge.b, r.edge.r, r.edge.g, r.edge.b, 0.014, CAP_SEG);
  });
  const decalGeo = own(decalB.build());
  decalGeo.getAttribute('position').setUsage(T.DynamicDrawUsage);
  decalGeo.getAttribute('color').setUsage(T.DynamicDrawUsage);
  decalGeo.getAttribute('normal').setUsage(T.DynamicDrawUsage);
  decalGeo.boundingSphere = new T.Sphere(new T.Vector3(), R_GLASS);
  const decal = new T.Mesh(decalGeo, matGround);
  decal.frustumCulled = false;
  decal.matrixAutoUpdate = false;
  world.add(decal);
  const dPos = decalGeo.getAttribute('position');
  const dCol = decalGeo.getAttribute('color');
  const dNor = decalGeo.getAttribute('normal');
  const ringOrig = dPos.array.slice(RING_AT * 3);
  const ringShown = new Float32Array(ringList.length).fill(-1);

  // 書き込み用の円（毎コマ。a は Float32Array、at は頂点の始まり）
  function writeVert(at, p, c) {
    dPos.array[at * 3] = p.x; dPos.array[at * 3 + 1] = p.y; dPos.array[at * 3 + 2] = p.z;
    const l = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) || 1;
    dNor.array[at * 3] = p.x / l; dNor.array[at * 3 + 1] = p.y / l; dNor.array[at * 3 + 2] = p.z / l;
    dCol.array[at * 3] = c.r; dCol.array[at * 3 + 1] = c.g; dCol.array[at * 3 + 2] = c.b;
  }
  const cCenter = new T.Color(), cEdge = new T.Color(), cMark = new T.Color();
  const MARK_C = new T.Color(1.0, 0.86, 0.35).multiplyScalar(1.6);
  const capQ = new T.Vector3();
  const markRadii = new Float64Array(3);
  function writeDisc(at, nx, ny, nz, rad, lift, seg, cc, ce) {
    const n = tangents(nx, ny, nz);
    const rr = R_P + lift, ang = rad / R_P;
    capC.copy(n).multiplyScalar(rr);
    let v = at;
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
      writeVert(v++, capC, cc);
      writeVert(v++, capPoint(n, ang, a0, rr), ce);
      writeVert(v++, capPoint(n, ang, a1, rr), ce);
    }
  }
  // 目印の輪：内のふち（地面の色）→ 真ん中（目印の色）→ 外のふち（地面の色）
  function writeMark(nx, ny, nz, r0, r1, r2, lift, cm, cg) {
    const n = tangents(nx, ny, nz);
    const rr = R_P + lift;
    let v = MK_AT;
    const radii = markRadii;
    radii[0] = r0; radii[1] = r1; radii[2] = r2;
    for (let band = 0; band < 2; band++) {
      const ia = radii[band] / R_P, ib = radii[band + 1] / R_P;
      const ca = band === 0 ? cg : cm, cb = band === 0 ? cm : cg;
      for (let s = 0; s < MK_SEG; s++) {
        const a0 = (s / MK_SEG) * Math.PI * 2, a1 = ((s + 1) / MK_SEG) * Math.PI * 2;
        capPoint(n, ia, a0, rr); capQ.copy(capP);
        writeVert(v++, capQ, ca);
        writeVert(v++, capPoint(n, ib, a0, rr), cb);
        writeVert(v++, capPoint(n, ib, a1, rr), cb);
        writeVert(v++, capQ, ca);
        writeVert(v++, capPoint(n, ib, a1, rr), cb);
        writeVert(v++, capPoint(n, ia, a1, rr), ca);
      }
    }
  }
  function hideRange(at, count) {
    const a = dPos.array;
    for (let i = 0; i < count; i++) { a[(at + i) * 3] = 0; a[(at + i) * 3 + 1] = 0; a[(at + i) * 3 + 2] = 0; }
  }
  hideRange(SH_AT, SH_SEG * 3);
  hideRange(MK_AT, MK_SEG * 12);

  /* ---- ひよこ（体＋はね 2 枚） ---- */
  const ch = M.chick();
  const chick = new T.Group();
  const chickBody = new T.Mesh(own(ch.body), matLambert);
  chick.add(chickBody);
  // はね：付け根で回す。models の pivotL/pivotR（形の原点＝付け根）。無ければ形の箱の内側の端
  function wing(geo, pv) {
    let root;
    if (pv && Number.isFinite(pv.x)) {
      root = new T.Vector3(pv.x, pv.y, pv.z);
    } else {
      geo.computeBoundingBox();
      const b = geo.boundingBox;
      const cx = (b.min.x + b.max.x) / 2;
      root = new T.Vector3(cx < 0 ? b.max.x : b.min.x, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
      geo.translate(-root.x, -root.y, -root.z);
    }
    const pivot = new T.Group();
    pivot.userData.side = root.x < 0 ? -1 : 1; // +x 側は +角度で外へ上がる
    pivot.position.copy(root);
    pivot.add(new T.Mesh(own(geo), matLambert));
    chick.add(pivot);
    return pivot;
  }
  const wingL = wing(ch.wingL, ch.pivotL);
  const wingR = wing(ch.wingR, ch.pivotR);
  chick.scale.setScalar(CHICK_SCALE);
  world.add(chick);
  const rollQ = new T.Quaternion();
  const AX_Z = new T.Vector3(0, 0, 1);

  /* ---- ② 雪：Points 1 回（logic の Float32Array をそのまま使う） ---- */
  let snowGeo = null;
  let snowArr = null;
  const snow = new T.Points(undefined, matSnow);
  snow.frustumCulled = false;
  snow.matrixAutoUpdate = false;
  function bindSnow(arr, n) {
    if (snowGeo) snowGeo.dispose();
    snowGeo = new T.BufferGeometry();
    const at = new T.BufferAttribute(arr, 3);
    at.setUsage(T.DynamicDrawUsage);
    snowGeo.setAttribute('position', at);
    snowGeo.boundingSphere = new T.Sphere(new T.Vector3(), R_GLASS);
    snowGeo.setDrawRange(0, n);
    snow.geometry = snowGeo;
    snowArr = arr;
  }
  bindSnow(new Float32Array(3), 0);
  world.add(snow);

  /* ---- 夜空の星（全方向・動かない。scene に直接） ---- */
  let starArr = null;
  try { starArr = M.sky(220); } catch (e) { starArr = null; }
  if (!(starArr instanceof Float32Array)) starArr = new Float32Array(0);
  const skyGeo = own(new T.BufferGeometry());
  skyGeo.setAttribute('position', new T.BufferAttribute(starArr, 3));
  skyGeo.computeBoundingSphere();
  const skyStars = new T.Points(skyGeo, matStar);
  skyStars.matrixAutoUpdate = false;
  scene.add(skyStars);

  /* ---- ③ ガラス：半透明 1 枚・外から見る・最後に描く ---- */
  const glassGeo = own(new T.SphereGeometry(R_GLASS, 32, 24));
  const glass = new T.Mesh(glassGeo, matGlass);
  glass.renderOrder = 10;
  glass.frustumCulled = false;
  glass.matrixAutoUpdate = false;
  world.add(glass);

  /* ---- 毎コマの状態（作り置き） ---- */
  const lightShown = new Float32Array(SCENE.length);  // 0..1
  const lightAge = new Float32Array(SCENE.length);    // ついてからの秒（木の飾りを順に）
  const glowShown = new Float32Array(glowList.length).fill(-1);
  const tmpC = new T.Color();
  let drawMs = 0;
  let cssW = 1, cssH = 1;
  let fovD = -1, fovAspect = -1, fovBeta = -1;
  let fovDist = num(CONST.CAM_DIST, 8.5);
  let disposed = false;
  let markA = 0;           // 目印の濃さ 0..1
  let markR = 0.10;        // 目印の輪の内側の半径（表面の距離）
  let markWas = false;
  let tNow = 0;
  const markP = new T.Vector3();
  const camOut = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, ux: 0, uy: 1, uz: 0 };
  const camRight = new T.Vector3(), camUpV = new T.Vector3(), camFwd = new T.Vector3();
  const wobAxis = new T.Vector3();
  const projOut = { x: 0, y: 0 };
  const invWorld = new T.Matrix4();
  const ray = new T.Ray();
  const ndc = new T.Vector3();

  // 視野角：縦長は「星の幅が横幅の約 88%」（＋絵を上へ 0.12）、横長は「星の直径が画面の高さの約 57%」。
  // どちらも 星の中心 − R_P×(カメラの上) が画面の下の端より内に入る広さは保つ（星そのものが切れない。家の下は少し切れてよい）。
  function bottomTan(d, beta) {
    // カメラ・見る点・星の中心は同じ面（U と F の面）にある。その面の 2 次元で数える
    const k = num(CONST.LOOK_K, 0.6) * (R_P + num(CONST.ALT_CRUISE, 0.8));
    const cu = d * Math.cos(beta), cf = -d * Math.sin(beta);
    let vu = k - cu, vf = -cf;
    const vl = Math.hypot(vu, vf) || 1; vu /= vl; vf /= vl;
    let uu = Math.sin(beta), uf = Math.cos(beta);
    const dv = uu * vu + uf * vf; uu -= dv * vu; uf -= dv * vf;
    const ul = Math.hypot(uu, uf) || 1; uu /= ul; uf /= ul;
    const bu = -R_P * uu - cu, bf = -R_P * uf - cf;   // 星の下の端 − カメラ
    const z = bu * vu + bf * vf, y = bu * uu + bf * uf;
    return z > 1e-6 ? Math.max(0, -y / z) : 1;
  }
  function fitFov(d, beta) {
    const aspect = cssW / cssH;
    if (!Number.isFinite(beta)) beta = num(CONST.CAM_BETA, 35 * Math.PI / 180);
    if (Math.abs(d - fovD) < 1e-4 && aspect === fovAspect && beta === fovBeta) return;
    fovD = d; fovAspect = aspect; fovBeta = beta;
    const tPort = Math.tan(Math.asin(Math.min(0.999, R_P / Math.max(R_P + 0.01, d)))) / (PORT_FILL * aspect);
    const tLand = Math.tan(Math.asin(Math.min(0.999, R_P / Math.max(R_P + 0.01, d)))) / LAND_FILL;
    const tBot = bottomTan(d, beta) / BOTTOM_FIT;
    const t = Math.max(tPort, tLand, tBot);
    camera.fov = Math.min(120, 2 * Math.atan(t) * 180 / Math.PI);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    if (aspect < 1) {
      // 縦長だけ絵を上へ（y_ndc に +PORT_SHIFT。pick の unproject も同じ行列を使う）
      camera.projectionMatrix.elements[9] = -PORT_SHIFT;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
  }

  function resize(w, h) {
    if (disposed) return;
    cssW = Math.max(1, Math.floor(Number(w) || canvas.clientWidth || 1));
    cssH = Math.max(1, Math.floor(Number(h) || canvas.clientHeight || 1));
    renderer.setSize(cssW, cssH, false);
    fovD = -1;
    fitFov(fovDist, fovBeta >= 0 ? fovBeta : NaN);
    snowMaxPt.value = SNOW_MAX_PX * renderer.getPixelRatio();
    matStar.size = STAR_PX * renderer.getPixelRatio();
  }

  function updateLights(state, dt) {
    const ls = state && Array.isArray(state.lights) ? state.lights : null;
    for (let i = 0; i < SCENE.length; i++) {
      const t = ls && ls[i] && Number.isFinite(ls[i].t) ? ls[i].t : 0;
      const target = Math.max(0, Math.min(1, t / LIGHT_FADE));
      if (target > lightShown[i]) lightShown[i] = Math.min(target, lightShown[i] + dt / LIGHT_RISE);
      else lightShown[i] = target;
      lightAge[i] = t > 0 ? lightAge[i] + dt : 0;
    }
    let dirty = false;
    for (let i = 0; i < glowList.length; i++) {
      const g = glowList[i];
      let k = lightShown[g.si];
      if (g.kind === 'ornament' && lightAge[g.si] < g.delay && k > 0) k = 0; // 下から順に
      k = Math.round(k * 32) / 32;
      if (k !== glowShown[i]) {
        glowShown[i] = k;
        tmpC.copy(g.off).lerp(g.on, k);
        glow.setColorAt(i, tmpC);
        dirty = true;
      }
    }
    if (dirty && glow.instanceColor) glow.instanceColor.needsUpdate = true;
    for (let i = 0; i < starList.length; i++) {
      const g = starList[i];
      const k = Math.round(lightShown[g.si] * 32) / 32;
      if (k === g.shown) continue;
      g.shown = k;
      tmpC.copy(g.off).lerp(g.on, k);
      starMesh.setColorAt(i, tmpC);
      starMesh.instanceColor.needsUpdate = true;
    }
    // 光の輪（中心の頂点の色。消えている輪は 1 点につぶす）
    let pdirty = false, cdirty = false;
    for (let r = 0; r < ringList.length; r++) {
      const k = Math.round(lightShown[ringList[r].si] * 32) / 32;
      if (k === ringShown[r]) continue;
      const was = ringShown[r];
      ringShown[r] = k;
      const base = RING_AT + r * CAP_SEG * 3;
      tmpC.copy(ringList[r].edge).lerp(WARM, k);
      for (let s = 0; s < CAP_SEG; s++) dCol.setXYZ(base + s * 3, tmpC.r, tmpC.g, tmpC.b);
      cdirty = true;
      if (was < 0 || (k > 0) !== (was > 0)) {
        const o = r * CAP_SEG * 9;
        for (let i = 0; i < CAP_SEG * 3; i++) {
          const j = k > 0 ? o + i * 3 : o; // つぶすときは中心（各三角形の 1 つ目＝中心の頂点）
          dPos.setXYZ(base + i, ringOrig[j], ringOrig[j + 1], ringOrig[j + 2]);
        }
        pdirty = true;
      }
    }
    if (cdirty) dCol.needsUpdate = true;
    if (pdirty) dPos.needsUpdate = true;
  }

  function updateChick(state) {
    const k = state.chick;
    if (!k) return;
    const ux = num(k.ux, 0), uy = num(k.uy, 1), uz = num(k.uz, 0);
    basis(mtx, ux, uy, uz, num(k.fx, 0), num(k.fy, 0), num(k.fz, 1), 1, 0);
    chick.quaternion.setFromRotationMatrix(mtx);
    // 回る側へ少し傾ける（tiltT が正＝右へ）
    rollQ.setFromAxisAngle(AX_Z, Math.max(-1, Math.min(1, num(k.tiltT, 0))) * 0.35);
    chick.quaternion.multiply(rollQ);
    chick.position.set(num(k.x, ux * 2.8), num(k.y, uy * 2.8), num(k.z, uz * 2.8));
    // はね：ずっとパタパタ（logic の ph）
    const a = 0.55 * Math.sin(num(k.ph, 0));
    wingL.rotation.z = a * wingL.userData.side;
    wingR.rotation.z = a * wingR.userData.side;
    // 丸い影：足もとの星の表面。高いほど小さく・うすく
    const alt = Math.max(0, num(k.alt, 0.8));
    const s = Math.max(0.4, 1 - alt * 0.4);
    groundColorAt(ux, uy, uz, cEdge);
    cCenter.copy(cEdge).multiplyScalar(0.55 + 0.25 * (1 - s));
    writeDisc(SH_AT, ux, uy, uz, 0.16 * CHICK_SCALE * s, 0.02, SH_SEG, cCenter, cEdge);
    dPos.needsUpdate = true;
    dCol.needsUpdate = true;
    dNor.needsUpdate = true;
  }

  function updateMark(state, dt) {
    const g = state.goal;
    const going = state.mode === 'go' && g && Number.isFinite(g.x) && Number.isFinite(g.y) && Number.isFinite(g.z);
    if (going) {
      markP.set(g.x, g.y, g.z);
      if (markP.lengthSq() < 1e-12) markP.set(0, 1, 0);
      markP.normalize();
      markA = 1;
      // 物に吸い付いたときは、その物のまわりに出す（物の下に隠れない）
      const k = g.k | 0;
      markR = k >= 0 && k < SCENE.length && Number.isFinite(SCENE[k].r) ? SCENE[k].r + 0.04 : 0.10;
    } else if (markA > 0) {
      markA = Math.max(0, markA - dt / MARK_FADE);
    }
    if (markA > 0) {
      const pulse = calm ? 1 : 1 + 0.12 * Math.sin(tNow * 5);
      groundColorAt(markP.x, markP.y, markP.z, cEdge);
      cMark.copy(cEdge).lerp(MARK_C, markA);
      writeMark(markP.x, markP.y, markP.z, markR * pulse, (markR + 0.05) * pulse, (markR + 0.10) * pulse, 0.022, cMark, cEdge);
      markWas = true;
      dPos.needsUpdate = true;
      dCol.needsUpdate = true;
      dNor.needsUpdate = true;
    } else if (markWas) {
      hideRange(MK_AT, MK_SEG * 12);
      markWas = false;
      dPos.needsUpdate = true;
    }
  }

  function updateMovers(state, dt) {
    // 人
    if (Array.isArray(state.people)) {
      for (let i = 0; i < people.length; i++) {
        const P = people[i];
        const o = L.personPos(state, i, P.out);
        if (!o || !Number.isFinite(o.x)) continue;
        const want = o.stop ? 1 : 0;
        P.look += (want - P.look) * Math.min(1, dt * 8);
        const ph = num(o.ph, 0);
        const bob = P_BOB * Math.abs(Math.sin(ph));
        basis(mtx, o.ux, o.uy, o.uz, o.fx, o.fy, o.fz, 1, 0);
        mtx.setPosition(o.x + o.ux * bob, o.y + o.uy * bob, o.z + o.uz * bob);
        if (P.look > 0.001) mtx.multiply(mtx2.makeRotationX(-0.32 * P.look));
        writePiece(P.body, mtx);
        const sw = o.stop ? 0 : 0.5 * Math.sin(ph);
        for (let side = 0; side < 2; side++) {
          const lg = side === 0 ? P.legL : P.legR;
          const ang = side === 0 ? sw : -sw;
          mtx3.makeRotationX(ang);
          mtx2.makeTranslation(lg.piv.x, lg.piv.y, lg.piv.z).multiply(mtx3);
          if (!lg.atOrigin) mtx2.multiply(mtx3.makeTranslation(-lg.piv.x, -lg.piv.y, -lg.piv.z));
          mtx2.premultiply(mtx);
          writePiece(lg.pc, mtx2);
        }
      }
    }
    // 雪だるまの ぼうし
    for (let i = 0; i < hats.length; i++) {
      const h = hats[i];
      if (h.t > 0) h.t = Math.max(0, h.t - dt);
      const p = h.t > 0 ? Math.sin((1 - h.t / HAT_T) * Math.PI) : 0;
      mtx.copy(h.base).multiply(mtx2.makeTranslation(0, 0.07 * p, 0)).multiply(mtx3.makeRotationX(-0.35 * p));
      writePiece(h.pc, mtx);
    }
    // 教会の鐘
    if (bell) {
      if (bell.t > 0) bell.t = Math.max(0, bell.t - dt);
      const tau = BELL_T - bell.t;
      const a = bell.t > 0 ? 0.4 * Math.sin(2 * Math.PI * 1.6 * tau) * (bell.t / BELL_T) : 0;
      mtx.copy(bell.base).multiply(mtx2.makeRotationX(a));
      writePiece(bell.pc, mtx);
    }
    moverPos.needsUpdate = true;
    moverNor.needsUpdate = true;
  }

  function updateSnow(state) {
    const sn = state.snow;
    if (!sn || !(sn.pos instanceof Float32Array)) { snow.visible = false; return; }
    snow.visible = true;
    const n = Math.max(0, Math.min(sn.n | 0, (sn.pos.length / 3) | 0));
    if (sn.pos !== snowArr) bindSnow(sn.pos, n);
    else {
      snowGeo.setDrawRange(0, n);
      snowGeo.getAttribute('position').needsUpdate = true;
    }
  }

  function updateCamera(state) {
    const c = L.camera(state, camOut);
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.tx)) return;
    camera.position.set(c.x, c.y, c.z);
    camera.up.set(num(c.ux, 0), num(c.uy, 1), num(c.uz, 0));
    camera.lookAt(c.tx, c.ty, c.tz);
    camera.updateMatrixWorld();
    // 視野角は logic のカメラの距離 d で決める（ゆれ込みの位置の長さは使わない＝ゆらしても絵の大きさが変わらない）
    fovDist = num(state.cam && state.cam.d, num(CONST.CAM_DIST, 8.5));
    fitFov(fovDist, state.cam ? Number(state.cam.beta) : NaN);
    // カメラの 右・上・前（月と半球の光の向き・ゆれの軸）
    camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    camUpV.setFromMatrixColumn(camera.matrixWorld, 1);
    camFwd.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    // 月：カメラの左上から星の中心を照らす
    moon.position.copy(camera.position).addScaledVector(camUpV, 7).addScaledVector(camRight, -6);
    hemi.position.copy(camUpV);
  }

  function updateWobble(state) {
    const wobT = num(state.wobT, 0);
    if (calm || !(wobT > 0)) {
      if (world.quaternion.w !== 1) { world.quaternion.identity(); }
      return;
    }
    const ang = WOB_A * (wobT / WOB_T) * Math.sin(2 * Math.PI * WOB_HZ * (WOB_T - wobT));
    wobAxis.copy(camera.position).negate();
    if (wobAxis.lengthSq() < 1e-9) wobAxis.set(0, 0, -1);
    wobAxis.normalize();
    world.quaternion.setFromAxisAngle(wobAxis, ang);
  }

  function frame(state, events, dt) {
    if (disposed || !state) return;
    dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    tNow += dt;
    if (events && events.length) {
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        const type = typeof e === 'string' ? e : e && e.type;
        if (type === 'snowman') {
          const k = e && snowIndex.has(e.id) ? snowIndex.get(e.id) : -1;
          if (k >= 0) hats[k].t = HAT_T; else hats.forEach((h) => { h.t = HAT_T; });
        } else if (type === 'kane' && bell) {
          bell.t = BELL_T;
        } else if (type === 'go' && e && Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.z)) {
          // タップを受け付けた：ひよこの真下で すぐ circle になっても目印を出す
          markP.set(e.x, e.y, e.z);
          if (markP.lengthSq() > 1e-12) {
            markP.normalize();
            markA = 1;
            const k = e.k | 0;
            markR = k >= 0 && k < SCENE.length && Number.isFinite(SCENE[k].r) ? SCENE[k].r + 0.04 : 0.10;
          }
        }
      }
    }
    updateCamera(state);
    updateWobble(state);
    updateChick(state);
    updateLights(state, dt);
    updateMark(state, dt);
    updateMovers(state, dt);
    updateSnow(state);
    const t0 = performance.now();
    renderer.render(scene, camera);
    drawMs = performance.now() - t0;
  }

  // 画面の点 → 星の表面の点（logic の座標。ゆれを除く）
  function pick(clientX, clientY) {
    if (disposed) return null;
    const x = Number(clientX), y = Number(clientY);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return null;
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -(((y - rect.top) / rect.height) * 2 - 1), 0.5);
    camera.updateMatrixWorld();
    ray.origin.setFromMatrixPosition(camera.matrixWorld);
    ray.direction.copy(ndc).unproject(camera).sub(ray.origin).normalize();
    world.updateMatrixWorld();
    invWorld.copy(world.matrixWorld).invert();
    ray.applyMatrix4(invWorld);
    const o = ray.origin, d = ray.direction;
    if (typeof L.raySphere !== 'function') return null;
    const tg = L.raySphere(o.x, o.y, o.z, d.x, d.y, d.z, R_P + 0.02);
    // 物（家・教会・木など）の球：中心 n·(R_P + h/2)・半径 max(r, h/2)。地面より手前で当たったら その物の足もと
    let best = tg >= 0 ? tg : Infinity, bk = -1;
    for (let k = 0; k < SCENE.length; k++) {
      const it = SCENE[k];
      const h = num(it.h, 0), rr = Math.max(num(it.r, 0), h / 2);
      if (!(rr > 0)) continue;
      const nx = num(it.nx, 0), ny = num(it.ny, 0), nz = num(it.nz, 0);
      const cr = R_P + h / 2;
      const t = L.raySphere(o.x - nx * cr, o.y - ny * cr, o.z - nz * cr, d.x, d.y, d.z, rr);
      if (t >= 0 && t < best) { best = t; bk = k; }
    }
    if (bk >= 0) {
      const it = SCENE[bk];
      tmpV.set(num(it.nx, 0), num(it.ny, 0), num(it.nz, 0));
    } else if (tg >= 0) {
      tmpV.copy(d).multiplyScalar(tg).add(o);
    } else {
      return null;
    }
    const len = tmpV.length();
    if (!(len > 1e-6)) return null;
    return { x: tmpV.x / len * R_P, y: tmpV.y / len * R_P, z: tmpV.z / len * R_P };
  }

  // logic の座標 → NDC（ゆれ込み）
  function project(x, y, z) {
    world.updateMatrixWorld();
    camera.updateMatrixWorld();
    tmpW.set(num(x, 0), num(y, 0), num(z, 0)).applyMatrix4(world.matrixWorld).project(camera);
    projOut.x = tmpW.x; projOut.y = tmpW.y;
    return projOut;
  }

  function stats() {
    const info = renderer.info;
    let transparent = 0, lights = 0, pointLights = 0;
    scene.traverseVisible((o) => {
      if (o.isLight) { lights++; if (o.isPointLight || o.isSpotLight) pointLights++; }
      if (o.material && o.material.transparent) transparent++;
    });
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      points: info.render.points,
      transparent,
      lights,
      pointLights,
      shadow: !!renderer.shadowMap.enabled,
      dpr: renderer.getPixelRatio(),
      drawMs,
      snow: snowGeo ? snowGeo.drawRange.count : 0,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      chunks: 1,
      glows: glowList.length,
      movers: people.length,
    };
  }

  function setDpr(n) {
    if (disposed) return;
    const v = Number(n);
    renderer.setPixelRatio(Number.isFinite(v) && v > 0 ? Math.min(4, v) : (window.devicePixelRatio || 1));
    renderer.setSize(cssW, cssH, false);
    snowMaxPt.value = SNOW_MAX_PX * renderer.getPixelRatio();
    matStar.size = STAR_PX * renderer.getPixelRatio();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (snowGeo) snowGeo.dispose();
    for (const d of disposables) { try { d.dispose(); } catch (e) { /* 続ける */ } }
    glow.dispose();
    if (starMesh) starMesh.dispose();
    renderer.dispose();
  }

  resize(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);

  return { resize, frame, pick, project, stats, setDpr, dispose, renderer, scene, camera };
}

function makeDotTexture(T) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 32);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = T.LinearFilter;
  return t;
}

/* 星の地面：道（3 本の大円の帯）・広場・池を、球面上の角度の距離で塗る。ふちは 1 画素ぶんだけぼかす（くっきり） */
const GROUND_FS_HEAD = /* glsl */`
varying float vPlanet;
varying vec3 vObj;
uniform vec3 uSt[3];
uniform vec3 uPl[6];
uniform vec4 uPond;
uniform float uW;
uniform float uPR;
uniform vec3 uSnowC;
uniform vec3 uStreetC;
uniform vec3 uPlazaC;
uniform vec3 uPondC;
vec3 groundCol(vec3 p) {
  float ds = 10.0;
  for (int i = 0; i < 3; i++) {
    if (dot(uSt[i], uSt[i]) > 0.5) ds = min(ds, asin(clamp(abs(dot(p, uSt[i])), 0.0, 1.0)));
  }
  float dp = 10.0;
  for (int i = 0; i < 6; i++) {
    if (dot(uPl[i], uPl[i]) > 0.5) dp = min(dp, acos(clamp(dot(p, uPl[i]), -1.0, 1.0)));
  }
  float dq = uPond.w > 0.0 ? acos(clamp(dot(p, uPond.xyz), -1.0, 1.0)) : 10.0;
  float as = max(fwidth(ds), 1e-4), ap = max(fwidth(dp), 1e-4), aq = max(fwidth(dq), 1e-4);
  vec3 c = mix(uSnowC, uStreetC, 1.0 - smoothstep(uW - as, uW + as, ds));
  c = mix(c, uPlazaC, 1.0 - smoothstep(uPR - ap, uPR + ap, dp));
  if (uPond.w > 0.0) c = mix(c, uPondC, 1.0 - smoothstep(uPond.w - aq, uPond.w + aq, dq));
  return c;
}
`;

/* ガラス：外から見る球。ふちほど白く（フレネル風）＋光の筋 2 本（画面に固定＝見る向きの法線で） */
const GLASS_VS = /* glsl */`
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const GLASS_FS = /* glsl */`
varying vec3 vN;
varying vec3 vV;
// 球のふちに沿う弧（見る向きの法線 n の、画面の角 a0〜a1・ふちからの近さ r0〜r1）
float arc(vec3 n, float a0, float a1, float r0, float r1) {
  float a = atan(n.y, n.x);
  float r = length(n.xy);
  float wa = smoothstep(a0, a0 + 0.25, a) * smoothstep(a1, a1 - 0.25, a);
  float wr = smoothstep(r0, r0 + 0.03, r) * smoothstep(r1, r1 - 0.03, r);
  return wa * wr;
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 2.5);
  // 光の筋 2 本：左上の太い弧と、右下の細い弧（画面に固定）
  float s1 = arc(n, 1.75, 2.75, 0.78, 0.90);
  float s2 = arc(n, -1.25, -0.45, 0.84, 0.91) * 0.6;
  float streak = max(s1, s2);
  float a = 0.03 + 0.42 * fres + 0.30 * streak;
  vec3 col = mix(vec3(0.70, 0.80, 1.0), vec3(1.0), clamp(streak + 0.3 * fres, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.75));
}`;
