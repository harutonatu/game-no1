/*
 * ひよこの スノードーム：描画（B）。ES module。
 * 約束 docs/snowglobe-contract.md §4.3・§5.1・§6.2。
 *
 *   SnowRender.ok / SnowRender.reason              // 読み込み時の判定（WebGL2・three.js・models.js）
 *   const r = SnowRender.create(canvas, { calm }); // 作れないときは throw（main が案内を出す）
 *   r.resize(cssW, cssH)                           // ピクセル比は端末のまま（第 1 段階）
 *   r.frame(state, events, dt)                     // 毎コマ
 *   r.stats() → { calls, triangles, points, transparent, lights, shadow, dpr, drawMs, ... }
 *   r.setDpr(n)                                    // デバッグの dpr(n) 用（測るためだけ）
 *   r.dispose()
 *
 * 読み込みが終わると document に `snowrender` の知らせ（detail = { ok, reason }）を出す。
 * WebGL2 が作れない・three.js や models.js が読めないときも例外を外へ投げず、ok: false で知らせる。
 *
 * 軽量化は第 1 段階だけ（§5.1）：
 *  ① 動かない景色は四方 4 区画にまとめて視錐台カリング・far = 12・面の少ない形・雪の上限は logic
 *  ② 灯り（窓・電球・飾り・星）は InstancedMesh 1 つ・景色は区画ごとに結合・材質は少なく・雪は Points 1 回
 *  ③ 影なし（丸い影の絵）・光 2 個（点光源なし）・半透明はガラス 1 枚・後処理なし・antialias なし・霧なし
 * 毎コマ new しない（作り置きの Color・配列だけを書きかえる）。
 */

const R_GLASS = 4.0;       // ガラスの球の半径（内側 R_IN 3.95 より少し外）
const FAR = 12;            // 距離で省く（ドームの直径 8＋余り）
const NEAR = 0.05;
const SKY = 0x0b1533;      // 夜空の色（scene.background）
const LIGHT_HOLD_DEF = 10; // 灯りがつく秒（logic の CONST が無いときの値）
const LIGHT_FADE = 1.5;    // 消えるまでの秒
const LIGHT_RISE = 0.3;    // 明るくなるまでの秒
const HIT_T_DEF = 0.6;     // ガラスの光の輪の秒（logic の CONST が無いときの値）
const HAT_T = 0.6;         // 雪だるまの ぼうし
const SNOW_MAX_PX = 9;     // 雪の粒のいちばん大きい見た目（CSS の px）
const LOOK_SHIFT = 0.34;   // ひよこ（見る点）を画面の下の方へ（縦長のとき。画面の高さの 17%＝上から 67%＝下 1/3）
// 高く飛んでいるとき、画面のいちばん下が これより浅い角度（下向き）なら、レンズのずらしを減らして下を広く写す
// （ガラスのそばで高いとカメラが上に回れず俯角が浅くなる。空だけが写らないように、家や地面を画面の下に入れる）
const BOTTOM_HI = 72 * Math.PI / 180;
const SHIFT_MIN = -0.35;   // ずらしの下限（ひよこは画面の上から 32% まで）
const SHIFT_TAU = 0.3;     // ずらしが目当てに近づく時間（秒。ぴくっ と動かない）
const SHIFT_H0 = 0.8, SHIFT_H1 = 2.0;   // 地面からの高さがこの間で、ずらしを減らす（ふわっ 1〜2 回の高さでは ひよこは下 1/3 のまま）

// logic.js が無いとき（単体の確かめ用）の景色の置き場所。§3.5 の案と同じ。
const FALLBACK_SCENE = [
  { id: 'house0', kind: 'house', x: -1.8, z: 0.6, r: 0.5, h: 0.9 },
  { id: 'house1', kind: 'house', x: 1.7, z: 0.9, r: 0.5, h: 0.9 },
  { id: 'house2', kind: 'house', x: -0.5, z: 2.3, r: 0.5, h: 0.9 },
  { id: 'tree', kind: 'tree', x: 0, z: -1.2, r: 0.55, h: 1.8 },
  { id: 'snowman', kind: 'snowman', x: 1.0, z: -0.2, r: 0.25, h: 0.7 },
  { id: 'lamp0', kind: 'lamp', x: -0.9, z: -0.4, r: 0.08, h: 1.0 },
  { id: 'lamp1', kind: 'lamp', x: 0.6, z: 1.9, r: 0.08, h: 1.0 },
];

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
  if (!ns) return null;
  const cand = [ns.SnowModels, ns.default, ns, window.SnowModels];
  for (const c of cand) {
    if (c && typeof c.chick === 'function' && typeof c.ground === 'function') return c;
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
  try {
    M = pickModels(await import('./models.js'));
  } catch (e) { M = null; }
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

// 頂点を集めて区画ごとの BufferGeometry にする
class Bucket {
  constructor() { this.p = []; this.n = []; this.c = []; }
  push(px, py, pz, nx, ny, nz, r, g, b) {
    this.p.push(px, py, pz); this.n.push(nx, ny, nz); this.c.push(r, g, b);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  get count() { return this.p.length / 3; }
}

function quadrantOf(x, z) {
  // 0:+z（手前）1:+x 2:−z（奥）3:−x。45° ずらした四方
  const a = Math.atan2(x, z); // −π..π、0 が +z
  return ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4;
}

/* ---------------- 本体 ---------------- */

function createRenderer(canvas, opts) {
  const T = THREE;
  const logic = window.SnowLogic || null;
  const SCENE = (logic && Array.isArray(logic.SCENE) && logic.SCENE.length) ? logic.SCENE : FALLBACK_SCENE;
  const CONST = (logic && logic.CONST) || {};
  const ground = (logic && typeof logic.ground === 'function')
    ? logic.ground
    : (x, z) => -1.6 + 0.08 * Math.cos(0.9 * x) * Math.cos(0.9 * z);
  const LIGHT_HOLD = Number.isFinite(CONST.LIGHT_HOLD) ? CONST.LIGHT_HOLD : LIGHT_HOLD_DEF;
  const HIT_T = Number.isFinite(CONST.HIT_T) ? CONST.HIT_T : HIT_T_DEF;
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
  scene.matrixWorldAutoUpdate = true;

  const camera = new T.PerspectiveCamera(60, 1, NEAR, FAR);
  camera.position.set(0, 0.24, 3.3);

  // ③ 光は 2 個（点光源なし）
  const hemi = new T.HemisphereLight(0xc9d0ee, 0x564a66, 1.6);
  const moon = new T.DirectionalLight(0xfff6e8, 1.25);
  moon.position.set(-3, 6, 4);
  moon.castShadow = false;
  scene.add(hemi, moon, moon.target);

  // 材質（少なく）
  const matLambert = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const matGlow = new T.MeshBasicMaterial({ color: 0xffffff });
  const dotTex = makeDotTexture(T);
  const matSnow = new T.PointsMaterial({ size: 0.04, map: dotTex, alphaTest: 0.5, transparent: false,
    sizeAttenuation: true, color: 0xffffff, depthWrite: true });
  // すぐ前の粒が大きくなりすぎない（塗る画素も減る＝③）。上限は CSS の px × ピクセル比
  const snowMaxPt = { value: SNOW_MAX_PX };
  matSnow.onBeforeCompile = (sh) => {
    sh.uniforms.uMaxPt = snowMaxPt;
    sh.vertexShader = 'uniform float uMaxPt;\n' + sh.vertexShader.replace('#include <logdepthbuf_vertex>',
      'gl_PointSize = min(gl_PointSize, uMaxPt);\n#include <logdepthbuf_vertex>');
  };
  matSnow.customProgramCacheKey = () => 'snowMaxPt';
  const matStar = new T.PointsMaterial({ size: 2.2, map: dotTex, alphaTest: 0.5, transparent: false,
    sizeAttenuation: false, color: 0xdfe6ff });
  const glassUniforms = {
    uHit: { value: new T.Vector3(0, 1, 0) },
    uHitK: { value: 0 },
    uHitR: { value: 0 },
  };
  const matGlass = new T.ShaderMaterial({
    uniforms: glassUniforms,
    vertexShader: GLASS_VS,
    fragmentShader: GLASS_FS,
    side: T.BackSide,
    transparent: true,
    depthWrite: false,
  });

  const disposables = [matLambert, matGlow, matSnow, matStar, matGlass, dotTex];
  const own = (g) => { disposables.push(g); return g; };

  /* ---- 地面の色（丸い影・光の輪のふちを地面に合わせる） ---- */
  const groundGeo = M.ground();
  const gArr = asArrays(groundGeo);
  const groundCol = new T.Color(0.9, 0.93, 1.0);
  if (gArr.col) {
    // 雪の面（上向き・台より上）の頂点の色の平均。台や縁の色は入れない
    let r = 0, g = 0, b = 0, c = 0;
    for (let i = 0; i < gArr.n; i++) {
      if (gArr.nor.getY(i) < 0.8 || gArr.pos.getY(i) < -1.69) continue;
      r += gArr.col.getX(i); g += gArr.col.getY(i); b += gArr.col.getZ(i); c++;
    }
    if (c) groundCol.setRGB(r / c, g / c, b / c);
  }

  /* ---- ② 動かない景色：四方 4 区画にまとめる ---- */
  const buckets = [new Bucket(), new Bucket(), new Bucket(), new Bucket()];
  const tmpV = new T.Vector3();
  const tmpN = new T.Vector3();
  const nMat = new T.Matrix3();

  function addGeo(geo, matrix, quadrant) {
    const a = asArrays(geo);
    if (matrix) nMat.getNormalMatrix(matrix);
    for (let t = 0; t + 2 < a.n; t += 3) {
      let q = quadrant;
      if (q === undefined) {
        // 地面など大きな形は三角形ごとに振り分ける
        let cx = 0, cz = 0;
        for (let k = 0; k < 3; k++) {
          tmpV.fromBufferAttribute(a.pos, t + k); if (matrix) tmpV.applyMatrix4(matrix);
          cx += tmpV.x; cz += tmpV.z;
        }
        q = quadrantOf(cx / 3, cz / 3);
      }
      const B = buckets[q];
      for (let k = 0; k < 3; k++) {
        const i = t + k;
        tmpV.fromBufferAttribute(a.pos, i); if (matrix) tmpV.applyMatrix4(matrix);
        tmpN.fromBufferAttribute(a.nor, i); if (matrix) tmpN.applyMatrix3(nMat).normalize();
        const r = a.col ? a.col.getX(i) : 1, g = a.col ? a.col.getY(i) : 1, b = a.col ? a.col.getZ(i) : 1;
        B.push(tmpV.x, tmpV.y, tmpV.z, tmpN.x, tmpN.y, tmpN.z, r, g, b);
      }
    }
    if (a.g !== geo) a.g.dispose();
  }

  // 丸い影・光の輪の円（地面に沿わせる）。中心の色 → ふちは地面の色（不透明）
  const DISC_SEG = 14;
  function pushDisc(B, cx, cz, rad, cr, cg, cb, lift) {
    const er = groundCol.r, eg = groundCol.g, eb = groundCol.b;
    const cy = ground(cx, cz) + lift;
    for (let s = 0; s < DISC_SEG; s++) {
      const a0 = (s / DISC_SEG) * Math.PI * 2, a1 = ((s + 1) / DISC_SEG) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * rad, z0 = cz + Math.sin(a0) * rad;
      const x1 = cx + Math.cos(a1) * rad, z1 = cz + Math.sin(a1) * rad;
      // 上から見て反時計回り（法線 +y）
      B.push(cx, cy, cz, 0, 1, 0, cr, cg, cb);
      B.push(x1, ground(x1, z1) + lift, z1, 0, 1, 0, er, eg, eb);
      B.push(x0, ground(x0, z0) + lift, z0, 0, 1, 0, er, eg, eb);
    }
  }

  addGeo(groundGeo, null, undefined);
  if (gArr.g !== groundGeo) gArr.g.dispose();
  groundGeo.dispose();

  const mtx = new T.Matrix4();
  const quat = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0);
  const one = new T.Vector3(1, 1, 1);
  const glowList = [];   // { si, kind, x,y,z, sx,sy,sz, yaw, off: Color, on: Color, delay }
  const starList = [];   // 木の星（models.star() の形があるとき。同じ材質の InstancedMesh をもう 1 つ）
  const ringList = [];   // 光の輪 { sceneIndex, x, z, rad }
  let snowmanHat = null; // { mesh, base: Vector3, sceneIndex }
  const shadowDark = groundCol.clone().multiplyScalar(0.55);

  SCENE.forEach((it, si) => {
    const gy = ground(it.x, it.z);
    const yaw = Math.atan2(-it.x, -it.z); // 前（+z）を真ん中へ向ける
    quat.setFromAxisAngle(up, yaw);
    mtx.compose(tmpV.set(it.x, gy, it.z), quat, one);
    const q = quadrantOf(it.x, it.z);
    const local = (p) => tmpV.set(p.x, p.y, p.z).applyMatrix4(mtx);
    const rr = Number.isFinite(it.r) ? it.r : 0.4;
    // 丸い影（動かないので区画にまとめる）
    pushDisc(buckets[q], it.x, it.z, rr * 1.35, shadowDark.r, shadowDark.g, shadowDark.b, 0.012);

    if (it.kind === 'house') {
      const idx = SCENE.slice(0, si).filter((s) => s.kind === 'house').length;
      const geo = M.house(idx);
      geo.computeBoundingBox();
      const bb = geo.boundingBox;
      addGeo(geo, mtx, q);
      geo.dispose();
      // 窓：models の userData.windows（無ければ家の箱から前の壁に 2 つ）
      let wins = geo.userData && Array.isArray(geo.userData.windows) ? geo.userData.windows : null;
      if (!wins) {
        const hw = (bb.max.x - bb.min.x) / 2, h = bb.max.y - bb.min.y;
        wins = [-0.58, 0.58].map((sx) => ({ x: sx * hw, y: bb.min.y + h * 0.32, z: bb.max.z + 0.004, size: hw * 0.4 }));
      }
      for (const w of wins) {
        const p = local(w);
        const half = (Number.isFinite(w.size) ? w.size : 0.1) * 0.55;
        glowList.push({ si, kind: 'window', x: p.x, y: p.y, z: p.z, sx: half, sy: half, sz: 0.012,
          yaw: yaw + (w.side ? Math.PI / 2 : 0),
          off: new T.Color(0x3a2c22), on: new T.Color(0xffd36a), delay: 0 });
      }
      ringList.push({ si, x: it.x + Math.sin(yaw) * (rr + 0.25), z: it.z + Math.cos(yaw) * (rr + 0.25), rad: 0.55 });
    } else if (it.kind === 'tree') {
      const t = M.tree();
      addGeo(t.body, mtx, q);
      t.body.dispose();
      const orns = (t.ornaments || []).slice().sort((a, b) => a.y - b.y);
      const palette = [0xff5a5a, 0x6ad1ff, 0xffd84a, 0xff8ad8, 0x8aff8a];
      const offPal = [0x6a2a2a, 0x2a4a5a, 0x5a4a1a, 0x5a2a4a, 0x2a5a2a];
      orns.forEach((o, k) => {
        const p = local(o);
        glowList.push({ si, kind: 'ornament', x: p.x, y: p.y, z: p.z, sx: 0.045, sy: 0.045, sz: 0.045, yaw: 0,
          off: new T.Color(offPal[k % 5]), on: new T.Color(palette[k % 5]), delay: 0.12 + k * 0.09 });
      });
      if (t.star) {
        const p = local(t.star);
        const g = { si, kind: 'star', x: p.x, y: p.y, z: p.z, sx: 0.075, sy: 0.075, sz: 0.04, yaw,
          off: new T.Color(0x8a7a3a), on: new T.Color(0xfff2a0), delay: 0 };
        if (typeof M.star === 'function') { g.sx = g.sy = g.sz = 1; starList.push(g); } else glowList.push(g);
      }
    } else if (it.kind === 'lamp') {
      const l = M.lamp();
      addGeo(l.body, mtx, q);
      l.body.dispose();
      if (l.bulb) {
        const p = local(l.bulb);
        const br = Number.isFinite(l.bulb.r) ? l.bulb.r : 0.07;
        glowList.push({ si, kind: 'bulb', x: p.x, y: p.y, z: p.z, sx: br, sy: br, sz: br, yaw: 0,
          off: new T.Color(0x5a5a52), on: new T.Color(0xfff0b0), delay: 0 });
      }
      ringList.push({ si, x: it.x, z: it.z, rad: 0.6 });
    } else if (it.kind === 'snowman') {
      const s = M.snowman();
      addGeo(s.body, mtx, q);
      s.body.dispose();
      if (s.hat) {
        // ぼうしは動く部品：つばの下を回す点にする（models の hatBase。無ければ形の箱から）
        let pivot;
        if (s.hatBase && Number.isFinite(s.hatBase.y)) {
          pivot = new T.Vector3(s.hatBase.x || 0, s.hatBase.y, s.hatBase.z || 0);
        } else {
          s.hat.computeBoundingBox();
          const hb = s.hat.boundingBox;
          pivot = new T.Vector3((hb.min.x + hb.max.x) / 2, hb.min.y, (hb.min.z + hb.max.z) / 2);
          s.hat.translate(-pivot.x, -pivot.y, -pivot.z);
        }
        const mesh = new T.Mesh(own(s.hat), matLambert);
        const base = pivot.clone().applyMatrix4(mtx);
        mesh.position.copy(base);
        mesh.rotation.set(0, yaw, 0, 'YXZ');
        scene.add(mesh);
        snowmanHat = { mesh, base, yaw, si };
      }
    }
  });

  const chunks = buckets.map((B) => {
    const g = own(B.build());
    const m = new T.Mesh(g, matLambert);
    m.frustumCulled = true; // ① 後ろの区画は描かない
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    scene.add(m);
    return m;
  });

  /* ---- ② 灯り：InstancedMesh 1 つ ---- */
  const glowGeo = own(new T.IcosahedronGeometry(1, 1));
  const glowCount = Math.max(1, glowList.length);
  const glow = new T.InstancedMesh(glowGeo, matGlow, glowCount);
  glow.count = glowList.length;
  glowList.forEach((g, i) => {
    quat.setFromAxisAngle(up, g.yaw);
    mtx.compose(tmpV.set(g.x, g.y, g.z), quat, tmpN.set(g.sx, g.sy, g.sz));
    glow.setMatrixAt(i, mtx);
    glow.setColorAt(i, g.off);
  });
  glow.instanceMatrix.needsUpdate = true;
  if (glow.instanceColor) glow.instanceColor.needsUpdate = true;
  glow.computeBoundingSphere();
  scene.add(glow);
  let starMesh = null;
  if (starList.length) {
    const sg = own(M.star());
    starMesh = new T.InstancedMesh(sg, matGlow, starList.length);
    starList.forEach((g, i) => {
      quat.setFromAxisAngle(up, g.yaw);
      mtx.compose(tmpV.set(g.x, g.y, g.z), quat, one);
      starMesh.setMatrixAt(i, mtx);
      starMesh.setColorAt(i, g.off);
    });
    starMesh.instanceMatrix.needsUpdate = true;
    starMesh.instanceColor.needsUpdate = true;
    starMesh.computeBoundingSphere();
    scene.add(starMesh);
  }

  /* ---- 光の輪と ひよこの丸い影：動く円 1 つの形（頂点の色・位置だけ書きかえる） ---- */
  const decalB = new Bucket();
  // 0 番は ひよこの影（位置を毎コマ書きかえる）
  pushDisc(decalB, 0, 0, 0.17, shadowDark.r, shadowDark.g, shadowDark.b, 0.02);
  ringList.forEach((r) => pushDisc(decalB, r.x, r.z, r.rad, groundCol.r, groundCol.g, groundCol.b, 0.016));
  const decalGeo = own(decalB.build());
  decalGeo.getAttribute('position').setUsage(T.DynamicDrawUsage);
  decalGeo.getAttribute('color').setUsage(T.DynamicDrawUsage);
  decalGeo.boundingSphere = new T.Sphere(new T.Vector3(0, -1.5, 0), R_GLASS + 0.5);
  const decal = new T.Mesh(decalGeo, matLambert);
  decal.matrixAutoUpdate = false;
  scene.add(decal);
  const VPD = DISC_SEG * 3; // 円 1 つの頂点の数
  const shadowLocal = new Float32Array(VPD * 2); // ひよこの影の (dx, dz)
  {
    const p = decalGeo.getAttribute('position');
    for (let i = 0; i < VPD; i++) { shadowLocal[i * 2] = p.getX(i); shadowLocal[i * 2 + 1] = p.getZ(i); }
  }
  const ringShown = new Float32Array(ringList.length).fill(-1);
  // 消えている輪は 1 点につぶして見えなくする（地面の色の差が出ないように）。元の位置を取っておく
  const ringOrig = decalGeo.getAttribute('position').array.slice(VPD * 3);
  const warm = new T.Color(1.0, 0.7, 0.3).multiplyScalar(2.0);

  /* ---- ひよこ（体＋はね 2 枚） ---- */
  const ch = M.chick();
  const chick = new T.Group();
  chick.rotation.order = 'YXZ';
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
    const m = new T.Mesh(own(geo), matLambert);
    pivot.add(m);
    chick.add(pivot);
    return pivot;
  }
  const wingL = wing(ch.wingL, ch.pivotL);
  const wingR = wing(ch.wingR, ch.pivotR);
  scene.add(chick);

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
  scene.add(snow);

  /* ---- 夜空の星（ドームの外。動かない） ---- */
  let starArr = null;
  try { starArr = M.sky(); } catch (e) { starArr = null; }
  if (!(starArr instanceof Float32Array)) starArr = new Float32Array(0);
  const starGeo = own(new T.BufferGeometry());
  starGeo.setAttribute('position', new T.BufferAttribute(starArr, 3));
  starGeo.computeBoundingSphere();
  const stars = new T.Points(starGeo, matStar);
  stars.matrixAutoUpdate = false;
  scene.add(stars);

  /* ---- ③ ガラス：半透明 1 枚・最後に描く ---- */
  const glassGeo = own(new T.SphereGeometry(R_GLASS, 32, 24));
  const glass = new T.Mesh(glassGeo, matGlass);
  glass.renderOrder = 10;
  glass.frustumCulled = false;
  glass.matrixAutoUpdate = false;
  scene.add(glass);

  /* ---- 毎コマの状態（作り置き） ---- */
  const lightShown = new Float32Array(SCENE.length);  // 0..1
  const lightAge = new Float32Array(SCENE.length);    // ついてからの秒（木の飾りを順に）
  const glowShown = new Float32Array(glowList.length).fill(-1);
  const tmpC = new T.Color();
  let hatT = 0;
  let wingPhase = 0;
  let drawMs = 0;
  let cssW = 1, cssH = 1;
  let baseShift = LOOK_SHIFT, tanHalf = Math.tan(36 * Math.PI / 180), shiftCur = null;
  let disposed = false;
  const camOut = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 };

  function readCamera(state) {
    if (logic && typeof logic.camera === 'function') {
      const c = logic.camera(state);
      if (c && Number.isFinite(c.x) && Number.isFinite(c.tx)) return c;
    }
    // logic が無いとき：ひよこの後ろ 2.2・俯角 17°
    const k = state && state.chick;
    if (!k) return null;
    const fx = Math.sin(k.yaw || 0), fz = Math.cos(k.yaw || 0);
    camOut.x = k.x - fx * 2.10; camOut.y = k.y + 0.64; camOut.z = k.z - fz * 2.10;
    camOut.tx = k.x; camOut.ty = k.y + 0.12; camOut.tz = k.z;
    return camOut;
  }

  function fit() {
    const aspect = cssW / cssH;
    // 縦長でも横がせまくなりすぎないように（横の見える角度 約 50° を目安・縦は 55〜72°）
    const wantH = 50 * Math.PI / 180;
    let v = 2 * Math.atan(Math.tan(wantH / 2) / aspect) * 180 / Math.PI;
    v = Math.min(72, Math.max(55, v));
    camera.fov = v;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    // レンズを上へずらす（向きは logic の camera() のまま、ひよこが画面の下 1/3 あたりに来る）
    baseShift = aspect < 1 ? LOOK_SHIFT : LOOK_SHIFT * 0.6;
    tanHalf = Math.tan(v * Math.PI / 360);
    applyShift(shiftCur === null ? baseShift : Math.min(shiftCur, baseShift));
    snowMaxPt.value = SNOW_MAX_PX * renderer.getPixelRatio();
  }
  function applyShift(s) {
    shiftCur = s;
    camera.projectionMatrix.elements[9] = s;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  // 高さ（地面から）とカメラの実際の俯角から、レンズのずらしを決める（ふだんは baseShift のまま）
  function updateShift(state, c, dt) {
    const k = state && state.chick;
    let target = baseShift;
    if (k && c) {
      let q = ((k.y - ground(k.x, k.z)) - SHIFT_H0) / (SHIFT_H1 - SHIFT_H0);
      q = q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q);
      const D = Math.hypot(c.x - c.tx, c.y - c.ty, c.z - c.tz);
      if (q > 0 && D > 1e-6) {
        const pa = Math.asin(Math.max(-1, Math.min(1, (c.y - c.ty) / D)));   // 実際の俯角（下向きが +）
        const want = BOTTOM_HI - pa;                                          // 軸から画面の下までに要る角度
        let s = want <= 0 ? baseShift : want >= Math.PI / 2 - 0.01 ? SHIFT_MIN : 1 - Math.tan(want) / tanHalf;
        s = Math.max(SHIFT_MIN, Math.min(baseShift, s));
        target = baseShift + (s - baseShift) * q;
      }
    }
    const cur = shiftCur === null ? baseShift : shiftCur;
    const next = dt > 0 ? target + (cur - target) * Math.exp(-dt / SHIFT_TAU) : (shiftCur === null ? target : cur);
    if (Math.abs(next - cur) > 1e-5 || shiftCur === null) applyShift(next);
  }

  function resize(w, h) {
    if (disposed) return;
    cssW = Math.max(1, Math.floor(Number(w) || canvas.clientWidth || 1));
    cssH = Math.max(1, Math.floor(Number(h) || canvas.clientHeight || 1));
    renderer.setSize(cssW, cssH, false);
    fit();
  }

  function updateLights(state, dt) {
    const ls = state && Array.isArray(state.lights) ? state.lights : null;
    for (let i = 0; i < SCENE.length; i++) {
      const t = ls && ls[i] && Number.isFinite(ls[i].t) ? ls[i].t : 0;
      const target = Math.max(0, Math.min(1, t / LIGHT_FADE));
      if (target > lightShown[i]) lightShown[i] = Math.min(target, lightShown[i] + dt / LIGHT_RISE);
      else lightShown[i] = target;
      lightAge[i] = t > 0 ? Math.max(0, LIGHT_HOLD - t) : 0;
    }
    // 灯り（InstancedMesh の色）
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
    // 光の輪（中心の頂点の色だけ）
    const col = decalGeo.getAttribute('color');
    let cdirty = false;
    for (let r = 0; r < ringList.length; r++) {
      const k = Math.round(lightShown[ringList[r].si] * 32) / 32;
      if (k === ringShown[r]) continue;
      const first = ringShown[r] < 0;
      const wasOn = ringShown[r] > 0;
      ringShown[r] = k;
      tmpC.copy(groundCol).lerp(warm, k);
      const base = (r + 1) * VPD;
      for (let s = 0; s < DISC_SEG; s++) col.setXYZ(base + s * 3, tmpC.r, tmpC.g, tmpC.b);
      cdirty = true;
      if (first || (k > 0) !== wasOn) {
        const pos = decalGeo.getAttribute('position');
        const o = r * VPD * 3;
        for (let i = 0; i < VPD; i++) {
          const j = k > 0 ? o + i * 3 : o; // つぶすときは中心（各三角形の 1 つ目＝中心の頂点）
          pos.setXYZ(base + i, ringOrig[j], ringOrig[j + 1], ringOrig[j + 2]);
        }
        pos.needsUpdate = true;
      }
    }
    if (cdirty) col.needsUpdate = true;
  }

  function updateChick(state, dt) {
    const k = state.chick;
    if (!k) return;
    chick.position.set(k.x, k.y, k.z);
    chick.rotation.y = k.yaw || 0;
    // 回る側へ少し傾ける（右へ回る＝yawRate が負 → 右＝−x 側へ倒す）
    const yr = Number.isFinite(k.yawRate) ? k.yawRate : 0;
    let roll = Math.max(-0.35, Math.min(0.35, -yr * 0.14));
    // すわって首をかしげる（体ごと少し）
    if (k.tiltT > 0) roll += 0.18 * Math.sin(Math.min(1, k.tiltT / 0.8) * Math.PI);
    chick.rotation.z = roll;
    chick.rotation.x = 0;
    // はね：ふわっ の 0.25 秒は大きく・飛んでいる間は小さく ぱたぱた・すわっていると たたむ
    let a;
    if (k.flapT > 0) {
      const p = 1 - Math.min(1, k.flapT / 0.25);
      a = 0.9 * Math.sin(p * Math.PI * 2);
    } else if (!k.landed) {
      wingPhase += dt * (calm ? 6 : 9);
      a = 0.18 * Math.sin(wingPhase);
    } else {
      a = 0;
    }
    wingL.rotation.z = a * wingL.userData.side;
    wingR.rotation.z = a * wingR.userData.side;
    // 丸い影：地面の上。高いほど小さく
    const gy = ground(k.x, k.z);
    const hgt = Math.max(0, k.y - gy);
    const s = Math.max(0.45, 1 - hgt * 0.18);
    const pos = decalGeo.getAttribute('position');
    for (let i = 0; i < VPD; i++) {
      const x = k.x + shadowLocal[i * 2] * s, z = k.z + shadowLocal[i * 2 + 1] * s;
      pos.setXYZ(i, x, gy + 0.02, z);
    }
    pos.needsUpdate = true;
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

  function updateGlass(state) {
    const h = state.hit;
    if (h && Number.isFinite(h.t) && h.t > 0) {
      const p = Math.max(0, Math.min(1, h.t / HIT_T)); // 1 → 0
      const len = Math.hypot(h.x, h.y, h.z) || 1;
      glassUniforms.uHit.value.set(h.x / len, h.y / len, h.z / len);
      glassUniforms.uHitK.value = p;
      glassUniforms.uHitR.value = 0.03 + (1 - p) * 0.13;   // 広がりは ひよこ 2〜3 羽ぶんまで（大きいと ひよこの まわりの白い輪に見える）
    } else {
      glassUniforms.uHitK.value = 0;
    }
  }

  function updateHat(dt) {
    if (!snowmanHat) return;
    if (hatT > 0) hatT = Math.max(0, hatT - dt);
    const p = hatT > 0 ? Math.sin((1 - hatT / HAT_T) * Math.PI) : 0;
    snowmanHat.mesh.position.y = snowmanHat.base.y + 0.09 * p;
    snowmanHat.mesh.rotation.x = -0.35 * p;
  }

  function frame(state, events, dt) {
    if (disposed || !state) return;
    dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    if (events && events.length) {
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        const type = typeof e === 'string' ? e : e && e.type;
        if (type === 'snowman') hatT = HAT_T;
      }
    }
    updateChick(state, dt);
    updateLights(state, dt);
    updateSnow(state);
    updateGlass(state);
    updateHat(dt);
    const c = readCamera(state);
    if (c) {
      camera.position.set(c.x, c.y, c.z);
      camera.lookAt(c.tx, c.ty, c.tz);
    }
    updateShift(state, c, dt);
    const t0 = performance.now();
    renderer.render(scene, camera);
    drawMs = performance.now() - t0;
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
      chunks: chunks.length,
      glows: glowList.length,
    };
  }

  function setDpr(n) {
    if (disposed) return;
    const v = Number(n);
    renderer.setPixelRatio(Number.isFinite(v) && v > 0 ? Math.min(4, v) : (window.devicePixelRatio || 1));
    renderer.setSize(cssW, cssH, false);
    fit();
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

  return { resize, frame, stats, setDpr, dispose, renderer, scene, camera };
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

/* ガラス：ふちほど白く（フレネル風）＋光の筋 2 本＋当たった所の光の輪。1 枚のシェーダーで */
const GLASS_VS = /* glsl */`
varying vec3 vPos;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const GLASS_FS = /* glsl */`
uniform vec3 uHit;
uniform float uHitK;
uniform float uHitR;
varying vec3 vPos;
// 経線の形の光の筋（d の向きの側だけ・上の方だけ）
float meridian(vec3 n, vec2 d, float w) {
  vec2 h = n.xz;
  float side = dot(h, d);
  float off = abs(h.x * d.y - h.y * d.x);          // 経線の面からの距離
  return smoothstep(w, 0.0, off) * step(0.0, side) * smoothstep(0.05, 0.3, n.y) * smoothstep(0.92, 0.6, n.y);
}
void main() {
  vec3 n = normalize(vPos);
  vec3 v = normalize(cameraPosition - vPos);
  float ndv = abs(dot(n, v));
  float fres = pow(1.0 - ndv, 2.5);
  // 光の筋 2 本（世界に固定。始めの向き（奥）の左と右）
  float s1 = meridian(n, normalize(vec2(-0.5, -0.87)), 0.03);
  float s2 = meridian(n, normalize(vec2(0.42, -0.91)), 0.014) * 0.7;
  float streak = max(s1, s2);
  // 雪の地面とガラスの境目の うすい光（ガラスがあると分かる）
  float rim = smoothstep(0.07, 0.0, abs(n.y + 0.36)) * 0.22;
  // 当たった所の光の輪
  float ang = acos(clamp(dot(n, uHit), -1.0, 1.0));
  float ring = smoothstep(0.022, 0.0, abs(ang - uHitR)) * uHitK;
  float a = 0.04 + 0.38 * fres + 0.32 * streak + rim + 0.3 * ring;   // 光の輪は うすく（白い輪っかが目立たない）
  vec3 col = mix(vec3(0.72, 0.82, 1.0), vec3(1.0), clamp(streak + 0.5 * ring, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.8));
}`;
