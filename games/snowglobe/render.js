/*
 * ペンギンの スノードーム「やまを こえる たび」：描画（B）。ES module。
 * 約束 docs/snowglobe-contract.md 第 4 版 §4.3・§5.1・§6.2（v99：雪山・山の家・世界に固定の月とオーロラ・サンタ）。
 *
 *   SnowRender.ok / SnowRender.ready / SnowRender.reason   // 読み込み時の判定（WebGL2・three.js・models.js）
 *   const r = SnowRender.create(canvas, { calm });         // 作れないときは throw（main が案内を出す）
 *   r.resize(cssW, cssH)                                   // ピクセル比は端末のまま（第 1 段階）
 *   r.frame(state, events, dt)                             // 毎コマ
 *   r.pick(clientX, clientY) → { x, y, z } | null          // 画面の点 → 地面（山の斜面も。rayGround）の向き × R_P。空・空の雪山・ガラスは null
 *   r.project(x, y, z) → { x, y, z, front }                // logic の座標 → NDC（ゆれ込み。作り置きを返す）。front＝カメラの前
 *   r.stats() → { calls, triangles, points, transparent, lights, pointLights, shadow, dpr, drawMs,
 *                 snow, geometries, textures, chunks, chunksVisible, glows, movers, gifts }
 *   r.setScale(k)                                          // ペンギンの見た目の倍率（0.8〜2.0。測るためだけ。影も合わせる）
 *   r.setDpr(n) / r.dispose()
 *
 * 読み込みが終わると document に `snowrender` の知らせ（detail = { ok, reason }）を出す。
 * WebGL2 が作れない・three.js や models.js が読めないときも例外を外へ投げず、ok: false で知らせる。
 *
 * 軽量化は第 1 段階だけ（§5.1）：
 *  ① 動かない景色は 12 区画（カメラから見て地平線の向こうの区画は描かない＋視錐台カリング）・面の少ない形・雪の上限は logic
 *  ② 灯りは InstancedMesh 1 つ（木の星・トナカイの赤い鼻も）・動く小物（人・ぼうし・鐘・ひれ・サンタ・そり・トナカイ・
 *     プレゼント）も 1 つ・影と光の輪と目印も 1 つ・雪は Points 1 回・
 *     材質は 7 つ（Lambert・地面の Lambert・Basic・Points 2・ガラス・空の球）
 *  ③ 影なし（丸い影の絵）・光 2 個（半球＋月）・半透明はガラス 1 枚・後処理なし・antialias なし・霧なし・Lambert
 * 毎コマ new しない（作り置きの Vector3・Matrix4・Color・配列だけを書きかえる）。
 * 描く回数：空 1・区画（地平線＋CHUNK_PAD の中で、しかも視錐台に入る物）・灯り 1・動く小物 1・ペンギン 1・影と輪 1・
 *           雪 1・夜空 1・ガラス 1 ＝ 8 ＋ 区画（16 以下。約束 決定 #76・#90）。
 */

const DEG = Math.PI / 180;
const NEAR = 0.05;
const FAR = 45;            // 空の球（半径 32）のいちばん遠い所＝32＋カメラの中心からの距離（最大 約 8.8）
const HFOV_PORT = 40 * DEG; // 縦長：横の視野角
const VFOV_LAND = 48 * DEG; // 横長：縦の視野角
const PORT_SHIFT = 0.30;   // 縦長：絵を NDC で上へ（投影行列のレンズのずらし。見る向きは logic のまま）
const LAND_SHIFT = 0.30;   // 横長：同じ（約束 §3.10.5・決定 #35・#95。カメラ 後ろ 2.6・上 2.8 で GW6 に入るよう写真で決めた）
const BANK = 0.6;          // 曲がるとき体を外へ傾ける（tiltT × これ）
const LIGHT_RISE = 0.3;    // 灯りが明るくなるまでの秒
const OFF_K = 0.15;        // 消えている灯りの明るさ（真っ暗にしない）
const HAT_T = 0.6;         // 雪だるまの ぼうし
const BELL_T = 1.5;        // 教会の鐘のゆれ
const MARK_FADE = 2.0;     // タップの目印が着いてから うすくなる秒
const GLIDE_POSE_T = 0.3;  // 滑空の ひれの形へ近づける秒
const SNOW_SIZE = 0.03;    // 雪の粒の大きさ（u）
const SNOW_MAX_PX = 5;     // 雪の粒のいちばん大きい見た目（CSS の px × ピクセル比）
const SNOW_FADE0 = 4.5, SNOW_FADE1 = 5.5; // カメラからの距離：4.5 で そのまま → 5.5 で 0（雪の球のふちで ぱっと消えない）
const STAR_PX = 2.2;       // 夜空の星の点の大きさ（CSS の px。× ピクセル比）
const SKY_R = 32;          // 空の球の半径（中心は原点）
const CHUNK_MAX = 8;       // 描く区画の上限（描く回数 ＝ 8 ＋ 区画 ≦ 16。約束 決定 #95⑤。実測も PAD 67° で最大 8）
const CHUNK_PAD = 67 * DEG; // 区画の半径の余り（地平線の向こうの山・家・木が出入りしない。約束 決定 #78・#90）
const STAR_CUT = 8 * DEG;  // 地平線からこの高さより下の夜空の星は描かない（雪山・オーロラの下）
const MOUNT_MAX = 7 * DEG; // 空の雪山のいちばん高い所（地平線から）
// オーロラ：世界に固定の殻（半径 AURORA_SHELL）の上の輪。北極 AURORA_N（山脈 0 の向こう）からの角 AURORA_BAND（決定 #80）
const AURORA_N = (() => { const l = Math.hypot(1, -0.3, 1); return [1 / l, -0.3 / l, 1 / l]; })();
const AURORA_SHELL = 16;
const AURORA_B0 = 25 * DEG, AURORA_B1 = 50 * DEG;
const MOON_I = 1.9;        // 月の光（位置は logic の月 M・照らす先は星の中心）
const HEMI_I = 1.7, HEMI_ADD = 0.6; // 半球の光 ＝ HEMI_I ＋ HEMI_ADD ×（月が地平線の下ほど 1）（§3.12）
const SKY_HORIZON = 0x1a2a5a; // 夜空：地平線の近く（clear の色も これ）
// 地面の色（sRGB。星の表面はフラグメントで道・広場・池・岩を塗る）
const GROUND_SNOW = 0xeef4fc, GROUND_STREET = 0x8f9ab2, GROUND_PLAZA = 0xd8d3cb, GROUND_POND = 0xa6d6ef;
const GROUND_ROCK = 0x5a6478; // 山の急な斜面（雪線より下）の岩の青灰（決定 #67）
const NOSE_C = 0xff2a2a;      // 先頭のトナカイの赤い鼻（灯りの InstancedMesh。光は足さない）
const GIFT_COLORS = [0xd23a3a, 0x2f9e4f, 0x3a6fd2, 0xe0b84a]; // プレゼントの箱：赤・緑・青・金（gifts.c）
const SANTA_LEN = 0.6;        // そりの後ろからトナカイの先まで（u。SANTA_K を掛ける前）
// そり・サンタ・トナカイの倍率 SANTA_K は logic の CONST.SANTA_K を読む（決定 #99。logic がそりの長さで降りる点をずらすので、数を 1 つにする）
const GIFT_PER_SANTA = 3.0 / 3.2;   // 箱の倍率 ＝ SANTA_K × これ（決定 #95③・#98 の比を保つ）
const GIFT_GLOW = 0.5;        // 箱を置いた家の窓の灯りを (1 ＋ 0.5) 倍に（決定 #95③）
const GIFT_GLOW_S = 3;        // …3 秒でもどる
const DEER_BOB = 0.02;        // fly の間のトナカイの上下
// 決定 #100（v101「感動する サンタ」）：プレゼントのリボンの色と作り・弾み・きらきら・魔法の尾・手を振る
const GIFT_RIBBON = [0xf6f2e8, 0xf2c14e, 0xf6f2e8, 0xc8302c]; // リボン：赤の箱＝白・緑＝金・青＝白・金＝赤
const GIFT_PARTS = [[1, 1, 1], [0, 1, 1], [1, 1, 0], [0, 0, 1]]; // 作り（[帯 x, 帯 z, 蝶結び] の有無）：赤＝十字＋蝶・緑＝帯 1 本＋蝶・青＝十字だけ・金＝蝶だけ
const GIFT_SIZE = [1.0, 0.9, 1.08, 0.94];   // 作りごとの大きさ
const GIFT_POP_T = 0.3;       // 置いたときの小さな弾み（秒）
const SPARK_PER_GIFT = 2;     // 箱 1 つに きらきら 2 つ（3〜4 個で 6〜8 つ）。きらきら 1 つ＝灯りの八面体 2 つを十字に（画面に向けた ✦）
const SPARK_R = 0.04;         // きらきらの大きさ（u。十字の長い方の半分）
const SPARK_C = 0xfff0b8;
const TRAIL_N = 18;           // 魔法の尾の粒の数
const TRAIL_LIFE = 2.4;       // 粒の命（秒。TRAIL_LIFE / TRAIL_N ごとに 1 つ出す）
const TRAIL_R = 0.06;
const TRAIL_C = [0xfff3c4, 0xdfe9ff, 0xffd98a];
const LEG_SWING = 0.6;        // 飛ぶ間の脚の振り（rad）
const WAVE_TURN = [0.0, 0.6, 1.6, 2.2];   // 飛び立つ（takeoff）の経過秒：ペンギンへ向く → 向いたまま → 前へもどる
const WAVE_T0 = 0.6, WAVE_T = 0.8;        // 手を振る（腕の回転だけ）：takeoff の 0.6 秒から 0.8 秒
const CAP_SEG = 10;        // 光の輪・動かない丸い影の円の分け数
const SH_SEG = 16;         // ペンギンの影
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
    if (c && typeof c.penguin === 'function' && typeof c.planet === 'function') return c;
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

// 12 区画の中心の向き（正二十面体の頂点＝正十二面体の面の向き）
function chunkDirs() {
  const p = (1 + Math.sqrt(5)) / 2;
  const raw = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    raw.push([0, a, b * p], [a, b * p, 0], [b * p, 0, a]);
  }
  return raw.map((v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; });
}

const smoothS = (t) => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };

/* ---------------- 本体 ---------------- */

function createRenderer(canvas, opts) {
  const T = THREE;
  const L = window.SnowLogic;
  if (!L || !L.WORLD || !Array.isArray(L.SCENE) || typeof L.camera !== 'function' ||
      typeof L.height !== 'function' || typeof L.rayGround !== 'function') {
    throw new Error('SnowRender: logic');
  }
  const CONST = L.CONST || {};
  const WORLD = L.WORLD;
  const SCENE = L.SCENE;
  const R_P = num(WORLD.R_P, num(CONST.R_P, 6));
  const R_GLASS = num(CONST.R_GLASS, 12);
  const CHICK_SCALE = num(CONST.CHICK_SCALE, 1.5);
  const SANTA_K = num(CONST.SANTA_K, 3.2), GIFT_K = SANTA_K * GIFT_PER_SANTA;
  let santaHalf = 0;   // そりの長さの半分（u。stats で出し、GW15 が CONST.SANTA_HALF_U と比べる）
  const HUT_SCALE = num(CONST.HUT_SCALE, num(M.HUT_SCALE, 0.8));
  const SNOWLINE = num(CONST.MTN_SNOWLINE, 0.75);
  // 地面の高さ・地面へ当てる（logic にだけある。式を写さない。決定 #65・#68）
  const hAt = (x, y, z) => { const v = L.height(x, y, z); return Number.isFinite(v) && v > 0 ? v : 0; };
  const HOP_T = num(CONST.HOP_T, 0.6);
  const LIGHT_FADE = num(CONST.LIGHT_FADE, 1.5);
  const WOB_A = num(CONST.WOB_A, 0.05), WOB_HZ = num(CONST.WOB_HZ, 2.2), WOB_T = num(CONST.WOB_T, 0.9);
  const P_BOB = num(CONST.P_BOB, 0.012);
  const N_PEOPLE = Math.max(0, (num(CONST.N_PEOPLE, Array.isArray(WORLD.people0) ? WORLD.people0.length : 18)) | 0);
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
  renderer.setClearColor(SKY_HORIZON, 1);                // scene.background は使わない（空の球が全部を塗る）

  const scene = new T.Scene();

  const camera = new T.PerspectiveCamera(60, 1, NEAR, FAR);
  camera.position.set(0, R_P + 2.2, 0);

  // ③ 光は 2 個（点光源なし）。半球の光の「上」はカメラに合わせ、月の光は世界の月 M から星の中心へ（毎コマ）
  const hemi = new T.HemisphereLight(0xd2d8f4, 0x50466a, HEMI_I);
  const moon = new T.DirectionalLight(0xfff4e2, MOON_I);
  moon.castShadow = false;
  moon.target.position.set(0, 0, 0);
  scene.add(hemi, moon, moon.target);

  // スノードームぜんたい（ゆらす で星の中心まわりに回す）。空の球・夜空の星・光は scene に直接（ゆれない）
  const world = new T.Group();
  scene.add(world);

  // 材質（7 つ）
  const matLambert = new T.MeshLambertMaterial({ vertexColors: true });
  // 星の地面と影・光の輪：Lambert ＋ フラグメントで道（3 本の大円）・広場・池をくっきり塗る（三角形は増やさない）
  const matGround = new T.MeshLambertMaterial({ vertexColors: true });
  const lin = (hex) => new T.Color(hex);   // three の Color は linear で持つ（uniform も linear）
  const groundU = {
    uSt: { value: [0, 1, 2].map((i) => { const st = WORLD.streets && WORLD.streets[i]; const n = st && st.n; return n ? new T.Vector3(n[0], n[1], n[2]).normalize() : new T.Vector3(0, 0, 0); }) },
    uPl: { value: [0, 1, 2, 3, 4, 5].map((i) => { const q = WORLD.plazas && WORLD.plazas[i]; return q ? new T.Vector3(q[0], q[1], q[2]).normalize() : new T.Vector3(0, 0, 0); }) },
    uPond: { value: new T.Vector4(0, 0, 0, -1) },
    uW: { value: num(CONST.STREET_W_U, 0.16) / R_P },
    uPR: { value: num(CONST.PLAZA_RAD_U, 0.55) / R_P },
    uSinW: { value: 0 },          // sin(uW)（JS で 1 回だけ出す）
    uPlK: { value: new T.Vector2() },   // (1 − cos(uPR), sin(uPR))
    uPondK: { value: new T.Vector2() }, // (1 − cos(池の半径), sin(池の半径))
    uSnowC: { value: lin(GROUND_SNOW) },
    uStreetC: { value: lin(GROUND_STREET) },
    uPlazaC: { value: lin(GROUND_PLAZA) },
    uPondC: { value: lin(GROUND_POND) },
    uRockC: { value: lin(GROUND_ROCK) },
    uRP: { value: R_P },
    uSnowLine: { value: SNOWLINE },
  };
  const pondRad = WORLD.pond ? num(WORLD.pond.rad, num(CONST.POND_RAD_U, 0.8) / R_P) : -1;
  if (WORLD.pond && Array.isArray(WORLD.pond.n)) {
    const pn = new T.Vector3(WORLD.pond.n[0], WORLD.pond.n[1], WORLD.pond.n[2]).normalize();
    groundU.uPond.value.set(pn.x, pn.y, pn.z, pondRad);
  }
  groundU.uSinW.value = Math.sin(groundU.uW.value);
  groundU.uPlK.value.set(1 - Math.cos(groundU.uPR.value), Math.sin(groundU.uPR.value));
  if (pondRad > 0) groundU.uPondK.value.set(1 - Math.cos(pondRad), Math.sin(pondRad));
  matGround.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, groundU);
    sh.vertexShader = 'attribute float aPlanet;\nvarying float vPlanet;\nvarying vec3 vObj;\nvarying vec3 vObjN;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlanet = aPlanet;\nvObj = position;\nvObjN = normal;');
    sh.fragmentShader = GROUND_FS_HEAD + sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n' +
      // ふちのぼかし幅（1 画素ぶんの角度）は分かれ道の前で 1 回だけ出す（fwidth は分かれ道の中で使えない）。
      // 家・木・雪だるま（vPlanet = 0）の画素では地面の色を計算しない
      '{ vec3 gpn = normalize(vObj); float gaa = max(0.64 * (length(dFdx(gpn)) + length(dFdy(gpn))), 1e-6);\n' +
      '  if (vPlanet > 0.001) diffuseColor.rgb = mix(diffuseColor.rgb, groundCol(vObj, vObjN, gaa), vPlanet); }');
  };
  matGround.customProgramCacheKey = () => 'snowGround6';
  const matGlow = new T.MeshBasicMaterial({ color: 0xffffff });
  const dotTex = makeDotTexture(T);
  const matSnow = new T.PointsMaterial({ size: SNOW_SIZE, map: dotTex, alphaTest: 0.5, transparent: false,
    sizeAttenuation: true, color: 0xffffff, depthWrite: true });
  // すぐ前の粒が大きくなりすぎない（上限は CSS の px × ピクセル比）。カメラから遠い粒（雪の球のふち）は小さくして消す
  const snowU = { uMaxPt: { value: SNOW_MAX_PX }, uCam: { value: new T.Vector3() } };
  matSnow.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, snowU);
    sh.vertexShader = 'uniform float uMaxPt;\nuniform vec3 uCam;\n' + sh.vertexShader.replace('#include <logdepthbuf_vertex>',
      `{ vec3 wq = (modelMatrix * vec4(transformed, 1.0)).xyz;
  gl_PointSize *= 1.0 - smoothstep(${SNOW_FADE0.toFixed(2)}, ${SNOW_FADE1.toFixed(2)}, distance(wq, uCam)); }
gl_PointSize = min(gl_PointSize, uMaxPt);
#include <logdepthbuf_vertex>`);
  };
  matSnow.customProgramCacheKey = () => 'snowFade';
  // 夜空の星：カメラから見て地平線から STAR_CUT より下の星は描かない（点を画面の外へ出す）
  const horizonU = { uUp: { value: new T.Vector3(0, 1, 0) }, uDip: { value: 0.7 } };
  const matStar = new T.PointsMaterial({ size: STAR_PX, map: dotTex, alphaTest: 0.5, transparent: false,
    sizeAttenuation: false, color: 0xdfe6ff });
  matStar.onBeforeCompile = (sh) => {
    sh.uniforms.uUp = horizonU.uUp;
    sh.uniforms.uDip = horizonU.uDip;
    sh.vertexShader = 'uniform vec3 uUp;\nuniform float uDip;\n' + sh.vertexShader.replace('#include <logdepthbuf_vertex>',
      `{ vec3 sd = normalize((modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition);
  if (asin(clamp(dot(sd, uUp), -1.0, 1.0)) + uDip < ${STAR_CUT.toFixed(5)}) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
#include <logdepthbuf_vertex>`);
  };
  matStar.customProgramCacheKey = () => 'snowStarCut';
  const skyU = {
    uUp: horizonU.uUp,
    uDip: horizonU.uDip,
    uMoon: { value: new T.Vector3(0, 1, 0) },
    uT: { value: 0 },
  };
  const matSky = new T.ShaderMaterial({
    uniforms: skyU,
    vertexShader: SKY_VS,
    fragmentShader: SKY_FS,
    side: T.BackSide,
    depthWrite: false,
    transparent: false,
  });
  const matGlass = new T.ShaderMaterial({
    vertexShader: GLASS_VS,
    fragmentShader: GLASS_FS,
    side: T.BackSide,      // 中から見る
    transparent: true,
    depthWrite: false,
  });

  const disposables = [matLambert, matGround, matGlow, matSnow, matStar, matSky, matGlass, dotTex];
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
  const eul = new T.Euler();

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

  /* ---- ① 12 区画 ---- */
  const CH_DIR = chunkDirs();
  function chunkOf(x, y, z) {
    let bi = 0, bd = -Infinity;
    for (let i = 0; i < 12; i++) {
      const c = CH_DIR[i];
      const d = c[0] * x + c[1] * y + c[2] * z;
      if (d > bd) { bd = d; bi = i; }
    }
    return bi;
  }
  const chunkB = CH_DIR.map(() => new Bucket());

  /* ---- 星の表面（M.planet）。色は地面の材質がフラグメントで塗る ---- */
  const planetGeo = M.planet({
    R: R_P,
    streets: (WORLD.streets || []).map((s) => s.n),
    width: groundU.uW.value,
    plazas: WORLD.plazas || [],
    plazaRad: groundU.uPR.value,
    pond: WORLD.pond && Array.isArray(WORLD.pond.n) ? { n: WORLD.pond.n, rad: pondRad } : null,
    height: hAt,      // 山：作るときに CPU で 1 回だけ持ち上げる（§4.4・決定 #65）
    refine: true,     // 山の所を 1 段分ける
  });
  // 向き (x,y,z) の地面の色 → out（シェーダーの groundCol と同じ決まり。影の中心・目印の色に使う）
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function groundColorAt(x, y, z, out) {
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= l; y /= l; z /= l;
    out.copy(groundU.uSnowC.value);
    let ds = 10;
    for (const n of groundU.uSt.value) { if (n.lengthSq() > 0) ds = Math.min(ds, Math.asin(Math.min(1, Math.abs(n.x * x + n.y * y + n.z * z)))); }
    const W = groundU.uW.value;
    out.lerp(groundU.uStreetC.value, 1 - smooth(W - 0.001, W + 0.001, ds));
    let dp = 10;
    for (const q of groundU.uPl.value) { if (q.lengthSq() > 0) dp = Math.min(dp, Math.acos(Math.max(-1, Math.min(1, q.x * x + q.y * y + q.z * z)))); }
    const PR = groundU.uPR.value;
    out.lerp(groundU.uPlazaC.value, 1 - smooth(PR - 0.001, PR + 0.001, dp));
    const pd = groundU.uPond.value;
    if (pd.w > 0) {
      const dq = Math.acos(Math.max(-1, Math.min(1, pd.x * x + pd.y * y + pd.z * z)));
      out.lerp(groundU.uPondC.value, 1 - smooth(pd.w - 0.001, pd.w + 0.001, dq));
    }
    return out;
  }

  // 形を区画 ci へ（ci < 0 なら三角形ごとに重心の向きで分ける＝星の表面）
  function addGeo(geo, matrix, ground, ci) {
    const a = asArrays(geo);
    if (matrix) nMat.getNormalMatrix(matrix);
    let B = ci >= 0 ? chunkB[ci] : null;
    for (let i = 0; i < a.n; i++) {
      if (ci < 0 && i % 3 === 0) {
        const x = a.pos.getX(i) + a.pos.getX(i + 1) + a.pos.getX(i + 2);
        const y = a.pos.getY(i) + a.pos.getY(i + 1) + a.pos.getY(i + 2);
        const z = a.pos.getZ(i) + a.pos.getZ(i + 1) + a.pos.getZ(i + 2);
        B = chunkB[chunkOf(x, y, z)];
      }
      tmpV.fromBufferAttribute(a.pos, i); if (matrix) tmpV.applyMatrix4(matrix);
      tmpN.fromBufferAttribute(a.nor, i); if (matrix) tmpN.applyMatrix3(nMat).normalize();
      const r = a.col ? a.col.getX(i) : 1, g = a.col ? a.col.getY(i) : 1, b = a.col ? a.col.getZ(i) : 1;
      B.push(tmpV.x, tmpV.y, tmpV.z, tmpN.x, tmpN.y, tmpN.z, r, g, b, ground ? 1 : 0);
    }
    if (a.g !== geo) a.g.dispose();
  }
  addGeo(planetGeo, null, true, -1);   // 色はシェーダーが塗る（M の頂点の色は使わない）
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
  // 円の点を地面（山の斜面）にそわせる：向きはそのまま、中心からの距離を R_P + h + lift に
  function onGround(p, lift) {
    const l = p.length() || 1;
    return p.multiplyScalar((R_P + hAt(p.x, p.y, p.z) + lift) / l);
  }
  // 地面の法線（向き n の所。高さの差分 ±0.002 u。平らな所は n）→ out。影・光の輪・目印を斜面と同じ明るさにする
  const gnT1 = new T.Vector3(), gnT2 = new T.Vector3(), gnD = new T.Vector3();
  function groundNormal(nx, ny, nz, out) {
    gnD.set(nx, ny, nz).normalize();
    const h0 = hAt(gnD.x, gnD.y, gnD.z);
    out.copy(gnD);
    if (!(h0 > 0)) return out;
    gnT1.set(Math.abs(gnD.y) < 0.9 ? 0 : 1, Math.abs(gnD.y) < 0.9 ? 1 : 0, 0);
    gnT1.addScaledVector(gnD, -gnT1.dot(gnD)).normalize();
    gnT2.crossVectors(gnD, gnT1);
    const e = 0.002 / R_P, k = R_P / (R_P + h0) / (2 * 0.002);
    const g1 = (hAt(gnD.x + gnT1.x * e, gnD.y + gnT1.y * e, gnD.z + gnT1.z * e) - hAt(gnD.x - gnT1.x * e, gnD.y - gnT1.y * e, gnD.z - gnT1.z * e)) * k;
    const g2 = (hAt(gnD.x + gnT2.x * e, gnD.y + gnT2.y * e, gnD.z + gnT2.z * e) - hAt(gnD.x - gnT2.x * e, gnD.y - gnT2.y * e, gnD.z - gnT2.z * e)) * k;
    return out.addScaledVector(gnT1, -g1).addScaledVector(gnT2, -g2).normalize();
  }
  const capNrm = new T.Vector3();
  function pushCap(B, nx, ny, nz, rad, cr, cg, cb, er, eg, eb, lift, seg) {
    const gn = groundNormal(nx, ny, nz, capNrm);
    const n = tangents(nx, ny, nz);
    const ang = rad / R_P;
    onGround(capC.copy(n), lift);
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
      B.push(capC.x, capC.y, capC.z, gn.x, gn.y, gn.z, cr, cg, cb);
      for (const a of [a0, a1]) {
        onGround(capPoint(n, ang, a, 1), lift);
        B.push(capP.x, capP.y, capP.z, gn.x, gn.y, gn.z, er, eg, eb, 1);
      }
    }
  }

  const glowList = [];   // { si, kind, m: Matrix4, off: Color, on: Color, delay }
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
  const itemCi = new Int8Array(SCENE.length);   // 物の区画（灯り・ぼうし・鐘を区画といっしょに隠す）

  SCENE.forEach((it, si) => {
    const nx = num(it.nx, 0), ny = num(it.ny, 1), nz = num(it.nz, 0);
    const fx = num(it.fx, 0), fy = num(it.fy, 0), fz = num(it.fz, 1);
    const rr = num(it.r, 0.3);
    const g0 = Math.max(0, num(it.g, 0));   // 足もとの地面の高さ（第 4 版。村・道の物は 0）
    const ci = chunkOf(nx, ny, nz);
    itemCi[si] = ci;
    const itemM = new T.Matrix4();
    const place = (geo, k) => basis(itemM, nx, ny, nz, fx, fy, fz, (k || 1) * fitScale(geo, it.h / (k || 1)), g0);
    const shadow = (k) => {
      groundColorAt(nx, ny, nz, edgeC);
      shadeC.copy(edgeC).multiplyScalar(0.7);
      pushCap(chunkB[ci], nx, ny, nz, rr * k, shadeC.r, shadeC.g, shadeC.b, edgeC.r, edgeC.g, edgeC.b, 0.008, CAP_SEG);
    };

    if (it.kind === 'house' || it.kind === 'hut') {
      // 山の家：家の形の HUT_SCALE 倍（M.hut があればそれ、無ければ house を render が縮める。決定 #74）
      const hut = it.kind === 'hut';
      const hasHut = hut && typeof M.hut === 'function';
      const geo = hasHut ? M.hut(num(it.v, 0) | 0) : M.house(num(it.v, 0) | 0);
      const k = hut && !hasHut ? HUT_SCALE : 1;
      place(geo, k);
      addGeo(geo, itemM, false, ci);
      windowsOf(si, itemM, geo.userData && geo.userData.windows);
      geo.dispose();
      // 前の光の輪（家の前＝道の方へ r＋0.12）
      tmpV.set(nx, ny, nz).normalize();
      const a = (rr + 0.12) / R_P;
      vF.set(fx, fy, fz).normalize();
      tmpW.copy(tmpV).multiplyScalar(Math.cos(a)).addScaledVector(vF, Math.sin(a)).normalize();
      ringList.push({ si, nx: tmpW.x, ny: tmpW.y, nz: tmpW.z, rad: hut ? 0.24 * HUT_SCALE : 0.24 });
    } else if (it.kind === 'church') {
      const c = M.church();
      place(c.body);
      addGeo(c.body, itemM, false, ci);
      windowsOf(si, itemM, c.windows);
      c.body.dispose();
      if (c.bell && c.bell.geo) {
        const b = c.bell;
        const base = new T.Matrix4().makeTranslation(num(b.x, 0), num(b.y, 0.6), num(b.z, 0)).premultiply(itemM);
        bell = { base, t: 0, geo: b.geo, ci };
        const br = num(b.r, 0.05);
        glowAt(si, 'bell', itemM, { x: num(b.x, 0), y: num(b.y, 0.6) - br * 0.9, z: num(b.z, 0) },
          br * 0.55, br * 0.55, br * 0.55, 0, BELL_ON, BELL_OFF, 0);
      }
      shadow(1.15);
    } else if (it.kind === 'tree') {
      const t = M.tree();
      const s = fitScale(t.body, it.h);
      basis(itemM, nx, ny, nz, fx, fy, fz, s, g0);
      addGeo(t.body, itemM, false, ci);
      t.body.dispose();
      const orns = (t.ornaments || []).slice().sort((a, b) => a.y - b.y);
      orns.forEach((o, k) => {
        glowAt(si, 'ornament', itemM, o, 0.045, 0.045, 0.045, 0, new T.Color(ORN_ON[k % 5]), new T.Color(ORN_OFF[k % 5]),
          0.12 + k * 0.09);
      });
      if (t.star) {
        // 木の星は灯りの InstancedMesh へ（8 面を星の大きさに。描く回数 −1。決定 #76）
        const m = new T.Matrix4().makeTranslation(t.star.x, t.star.y, t.star.z).premultiply(itemM);
        glowList.push({ si, kind: 'star', m: m.scale(tmpW.set(0.075, 0.075, 0.04)), on: STAR_ON, off: STAR_OFF, delay: 0 });
      }
      shadow(1.0);
    } else if (it.kind === 'lamp') {
      const l = M.lamp();
      place(l.body);
      addGeo(l.body, itemM, false, ci);
      l.body.dispose();
      if (l.bulb) {
        const br = num(l.bulb.r, 0.05);
        glowAt(si, 'bulb', itemM, l.bulb, br, br, br, 0, BULB_ON, BULB_OFF, 0);
      }
      ringList.push({ si, nx, ny, nz, rad: 0.32 });
    } else if (it.kind === 'snowman') {
      const s = M.snowman();
      place(s.body);
      addGeo(s.body, itemM, false, ci);
      if (s.hat) {
        let hb = s.hatBase;
        if (!hb || !Number.isFinite(hb.y)) {
          s.body.computeBoundingBox();
          hb = { x: 0, y: s.body.boundingBox.max.y, z: 0 };
        }
        const base = new T.Matrix4().makeTranslation(num(hb.x, 0), hb.y, num(hb.z, 0)).premultiply(itemM);
        snowIndex.set(it.id, hats.length);
        hats.push({ id: it.id, base, t: 0, geo: s.hat, ci });
      }
      s.body.dispose();
      shadow(1.2);
    } else if (it.kind === 'fir') {
      const g = typeof M.fir === 'function' ? M.fir() : null;
      if (g) {
        place(g);
        addGeo(g, itemM, false, ci);
        g.dispose();
        shadow(1.1);
      }
    }
  });

  // 区画ごとの Mesh（boundingSphere は区画の頂点から作る＝three.js の視錐台カリングが後ろを省く）
  const chunks = [];
  const chunkC = [];
  const chunkOn = new Uint8Array(12).fill(1);   // 区画の向き i が見えるか（ぼうし・鐘を区画といっしょに隠す）
  const chunkDir = [];
  chunkB.forEach((B, i) => {
    if (B.count === 0) return;
    const m = new T.Mesh(own(B.build()), matGround);
    m.matrixAutoUpdate = false;
    world.add(m);
    chunks.push(m);
    chunkC.push(CH_DIR[i]);
    chunkDir.push(i);
  });
  chunkB.length = 0;

  /* ---- ② 灯り：InstancedMesh 1 つ（形は 8 面。窓・電球・飾り・木の星、最後に トナカイの赤い鼻 1 つ） ---- */
  const glowGeo = own(new T.OctahedronGeometry(1, 0));
  const NOSE_I = glowList.length;   // 赤い鼻の番号（区画では隠さない。決定 #100 から鼻はトナカイの丸い球なので、ここは 0 に縮めたまま）
  // 決定 #100：箱のきらきら（12 × SPARK_PER_GIFT）と魔法の尾（TRAIL_N）も同じ灯りの八面体に（描く回数 +0）。サンタが出ていない間は 0 に縮める
  const SPARK_I = NOSE_I + 1, TRAIL_I = SPARK_I + 12 * SPARK_PER_GIFT * 2;
  const GLOW_N = TRAIL_I + TRAIL_N * 2;
  const glow = new T.InstancedMesh(glowGeo, matGlow, GLOW_N);
  glow.count = GLOW_N;
  glowList.forEach((g, i) => { glow.setMatrixAt(i, g.m); glow.setColorAt(i, g.off); });
  for (let i = NOSE_I; i < GLOW_N; i++) glow.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0));
  glow.setColorAt(NOSE_I, new T.Color(NOSE_C));
  for (let i = 0; i < 12 * SPARK_PER_GIFT; i++) for (let h = 0; h < 2; h++) glow.setColorAt(SPARK_I + i * 2 + h, new T.Color(i % 2 ? 0xffffff : SPARK_C));
  for (let i = 0; i < TRAIL_N; i++) for (let h = 0; h < 2; h++) glow.setColorAt(TRAIL_I + i * 2 + h, new T.Color(TRAIL_C[i % TRAIL_C.length]));
  glow.instanceMatrix.needsUpdate = true;
  if (glow.instanceColor) glow.instanceColor.needsUpdate = true;
  glow.boundingSphere = new T.Sphere(new T.Vector3(), R_GLASS);   // 鼻は星の上を飛び回るので、ガラスの球ぜんたい
  world.add(glow);

  /* ---- ② 動く小物：人・ぼうし・鐘・ペンギンのひれを 1 つの形に（毎コマ頂点を書きかえる） ---- */
  const pieces = [];   // { pos: Float32Array（元の形）, n, at（頂点の始まり） }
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

  /* ---- ペンギン（体の Mesh 1 つ＋ひれ 2 枚は動く小物） ---- */
  const pg = M.penguin();
  const pivot = (pv, sx) => new T.Vector3(num(pv && pv.x, sx * 0.11), num(pv && pv.y, 0.12), num(pv && pv.z, 0.06));
  const flips = [
    { pc: addPiece(pg.flipL), piv: pivot(pg.flipPivotL, 1), side: 1 },
    { pc: addPiece(pg.flipR), piv: pivot(pg.flipPivotR, -1), side: -1 },
  ];
  const penguin = new T.Mesh(own(pg.body), matLambert);
  penguin.matrixAutoUpdate = false;
  world.add(penguin);
  let scaleK = CHICK_SCALE;
  let glideK = 0;          // 滑空の ひれの形へ 0..1

  /* ---- サンタ（そり・サンタ・トナカイ 6・プレゼント 12）も動く小物に（描く回数 +0。決定 #85） ---- */
  // 並べ方（そりの座標。原点＝そりの底の真ん中・前＝+z）：そりの前にトナカイ 2 列×3 頭、そりの後ろから先頭の鼻まで SANTA_LEN
  // 決定 #100：トナカイの脚 4 本・サンタの右腕は別の小物（付け根で回す。毎コマの行列だけ）
  const canSanta = !calm && typeof M.sleigh === 'function' &&
    typeof M.santaMan === 'function' && typeof M.reindeer === 'function';
  const santa = canSanta ? (() => {
    const bb = (g) => { g.computeBoundingBox(); return g.boundingBox.clone(); };
    const sg = M.sleigh(), sb = bb(sg);
    const deer = [];
    let db = null;
    for (let j = 0; j < 6; j++) {
      const g = M.reindeer(j === 4);   // 先頭の列の左（j＝4）が赤い鼻
      if (!db) db = bb(g);
      deer.push(g);
    }
    const Ls = sb.max.z - sb.min.z, Lr = db.max.z - db.min.z, gap = 0.03;
    let pitch = (SANTA_LEN - Ls - gap - Lr) / 2;
    let k = 1;
    if (pitch < Lr * 1.1) { pitch = Lr * 1.1; k = SANTA_LEN / (Ls + gap + 2 * pitch + Lr); }
    const colX = Math.max(0.045, (db.max.x - db.min.x) * 0.75);
    const deerAt = [];
    for (let j = 0; j < 6; j++) {
      const row = j >> 1, side = j & 1 ? -1 : 1;
      deerAt.push(new T.Vector3(side * colX, 0, sb.max.z + gap - db.min.z + row * pitch));
    }
    // 鼻：先頭の左のトナカイの userData.nose（丸い球の中心）。無ければ いちばん前の頂点
    const nose = new T.Vector3(0, 0, -Infinity);
    const nd = deer[4].userData && deer[4].userData.nose;
    if (nd && Number.isFinite(nd.x + nd.y + nd.z)) nose.set(nd.x, nd.y, nd.z);
    else {
      const dp = deer[4].getAttribute('position');
      for (let v = 0; v < dp.count; v++) if (dp.getZ(v) > nose.z) nose.set(dp.getX(v), dp.getY(v), dp.getZ(v));
    }
    nose.add(deerAt[4]);
    const man = M.santaMan();
    const armD = man.userData && man.userData.arm;
    const o = {
      k: k * SANTA_K, deerAt, nose, half: (santaHalf = (sb.max.z - sb.min.z) / 2 * k * SANTA_K),
      sleigh: addPiece(sg),
      man: null,
      arm: null,
      deer: [],
      legs: [],     // [頭][脚] { pc, piv, front, side }
      gifts: [],
      giftC: new Int8Array(12).fill(-1),
      giftU: null,  // 箱の形の区切り（M.gift().userData）
      out: { on: false, st: 'fly', x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 1, ux: 0, uy: 1, uz: 0, mx: 0, my: 0, mz: 0, ms: 0 },
      shown: 0,
    };
    for (const g of deer) {
      const ls = (g.userData && Array.isArray(g.userData.legs)) ? g.userData.legs : [];
      o.deer.push(addPiece(g));
      o.legs.push(ls.map((l) => ({
        pc: addPiece(l.geo), piv: new T.Vector3(num(l.pivot && l.pivot.x, 0), num(l.pivot && l.pivot.y, 0), num(l.pivot && l.pivot.z, 0)),
        front: !!l.front, side: num(l.pivot && l.pivot.x, 0) >= 0 ? 1 : -1, name: l.name,
      })));
    }
    if (armD && armD.geo) o.arm = { pc: addPiece(armD.geo), piv: new T.Vector3(num(armD.pivot && armD.pivot.x, 0), num(armD.pivot && armD.pivot.y, 0), num(armD.pivot && armD.pivot.z, 0)) };
    o.man = addPiece(man);
    if (typeof M.gift === 'function') {
      for (let i = 0; i < 12; i++) {
        const g = M.gift();
        if (!o.giftU && g.userData && g.userData.box) o.giftU = g.userData;
        o.gifts.push(addPiece(g));
      }
    }
    return o;
  })() : null;
  const GIFT_LIN = GIFT_COLORS.map((h) => new T.Color(h));

  const moverGeo = own(moverB.build());
  moverGeo.getAttribute('position').setUsage(T.DynamicDrawUsage);
  moverGeo.getAttribute('normal').setUsage(T.DynamicDrawUsage);
  moverGeo.getAttribute('color').setUsage(T.DynamicDrawUsage);
  moverGeo.boundingSphere = new T.Sphere(new T.Vector3(), R_GLASS);
  const movers = new T.Mesh(moverGeo, matLambert);
  movers.frustumCulled = false;
  movers.matrixAutoUpdate = false;
  world.add(movers);
  const moverPos = moverGeo.getAttribute('position');
  const moverNor = moverGeo.getAttribute('normal');
  const moverCol = moverGeo.getAttribute('color');
  const GIFT_RIB_LIN = GIFT_RIBBON.map((h) => new T.Color(h));

  // 元の形を行列 m で置く（法線は m の 3×3 で回して長さ 1 に。大きさが一様なので正しい向き）
  function writePiece(pc, m) {
    const e = m.elements, src = pc.pos, sn = pc.nor, dst = moverPos.array, dn = moverNor.array;
    let o = pc.at * 3;
    for (let i = 0, k = 0; i < pc.n; i++, k += 3, o += 3) {
      const x = src[k], y = src[k + 1], z = src[k + 2];
      dst[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
      dst[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      dst[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = sn[k], b = sn[k + 1], c = sn[k + 2];
      const nx = e[0] * a + e[4] * b + e[8] * c;
      const ny = e[1] * a + e[5] * b + e[9] * c;
      const nz = e[2] * a + e[6] * b + e[10] * c;
      const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      dn[o] = nx * l; dn[o + 1] = ny * l; dn[o + 2] = nz * l;
    }
  }

  /* ---- 影・光の輪・タップの目印：1 つの形（頂点の位置と色を書きかえる） ---- */
  // 並び：[ペンギンの影 SH_SEG 三角] [目印 MK_SEG×4 三角] [光の輪 CAP_SEG 三角 × ringList]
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

  // 書き込み用の円（毎コマ。at は頂点の始まり）
  const decalN = new T.Vector3(0, 1, 0);   // 書いている円の法線（地面の法線。円ごとに 1 つ）
  function writeVert(at, p, c) {
    dPos.array[at * 3] = p.x; dPos.array[at * 3 + 1] = p.y; dPos.array[at * 3 + 2] = p.z;
    dNor.array[at * 3] = decalN.x; dNor.array[at * 3 + 1] = decalN.y; dNor.array[at * 3 + 2] = decalN.z;
    dCol.array[at * 3] = c.r; dCol.array[at * 3 + 1] = c.g; dCol.array[at * 3 + 2] = c.b;
  }
  const cCenter = new T.Color(), cEdge = new T.Color(), cMark = new T.Color();
  const MARK_C = new T.Color(1.0, 0.86, 0.35).multiplyScalar(1.6);
  const capQ = new T.Vector3(), capR = new T.Vector3(), capS = new T.Vector3();
  const markRadii = new Float64Array(3);
  // 地面（山の斜面）にそう円。ふちの点は 1 回だけ出して使い回す（seg ＋ 1 回の高さ）
  const discRim = [];
  function writeDisc(at, nx, ny, nz, rad, lift, seg, cc, ce) {
    groundNormal(nx, ny, nz, decalN);
    const n = tangents(nx, ny, nz);
    const ang = rad / R_P;
    while (discRim.length < seg) discRim.push(new T.Vector3());
    for (let s = 0; s < seg; s++) discRim[s].copy(onGround(capPoint(n, ang, (s / seg) * Math.PI * 2, 1), lift));
    onGround(capC.copy(n), lift);
    let v = at;
    for (let s = 0; s < seg; s++) {
      writeVert(v++, capC, cc);
      writeVert(v++, discRim[s], ce);
      writeVert(v++, discRim[(s + 1) % seg], ce);
    }
  }
  // 目印の輪：内のふち（地面の色）→ 真ん中（目印の色）→ 外のふち（地面の色）
  function writeMark(nx, ny, nz, r0, r1, r2, lift, cm, cg) {
    groundNormal(nx, ny, nz, decalN);
    const n = tangents(nx, ny, nz);
    let v = MK_AT;
    const radii = markRadii;
    radii[0] = r0; radii[1] = r1; radii[2] = r2;
    for (let band = 0; band < 2; band++) {
      const ia = radii[band] / R_P, ib = radii[band + 1] / R_P;
      const ca = band === 0 ? cg : cm, cb = band === 0 ? cm : cg;
      for (let s = 0; s < MK_SEG; s++) {
        const a0 = (s / MK_SEG) * Math.PI * 2, a1 = ((s + 1) / MK_SEG) * Math.PI * 2;
        capQ.copy(onGround(capPoint(n, ia, a0, 1), lift));     // 地面（山の斜面）にそわせる
        capR.copy(onGround(capPoint(n, ib, a0, 1), lift));
        capS.copy(onGround(capPoint(n, ib, a1, 1), lift));
        onGround(capPoint(n, ia, a1, 1), lift);
        writeVert(v++, capQ, ca);
        writeVert(v++, capR, cb);
        writeVert(v++, capS, cb);
        writeVert(v++, capQ, ca);
        writeVert(v++, capS, cb);
        writeVert(v++, capP, ca);
      }
    }
  }
  function hideRange(at, count) {
    const a = dPos.array;
    for (let i = 0; i < count; i++) { a[(at + i) * 3] = 0; a[(at + i) * 3 + 1] = 0; a[(at + i) * 3 + 2] = 0; }
  }
  hideRange(SH_AT, SH_SEG * 3);
  hideRange(MK_AT, MK_SEG * 12);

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

  /* ---- 空の球（不透明・1 回。夜空のグラデーション・雪山・オーロラ・三日月）。scene に直接・中心は原点 ---- */
  const skyGeo = own(new T.SphereGeometry(SKY_R, 24, 12));
  const sky = new T.Mesh(skyGeo, matSky);
  sky.renderOrder = 5;   // 不透明の最後（深さの判定はそのまま。ガラスは半透明列で必ずあと）
  sky.frustumCulled = false;
  sky.matrixAutoUpdate = false;
  scene.add(sky);

  /* ---- 夜空の星（全方向・動かない。scene に直接） ---- */
  let starArr = null;
  try { starArr = M.sky(220); } catch (e) { starArr = null; }
  if (!(starArr instanceof Float32Array)) starArr = new Float32Array(0);
  const starGeo = own(new T.BufferGeometry());
  starGeo.setAttribute('position', new T.BufferAttribute(starArr, 3));
  starGeo.computeBoundingSphere();
  const skyStars = new T.Points(starGeo, matStar);
  skyStars.matrixAutoUpdate = false;
  skyStars.frustumCulled = false;
  scene.add(skyStars);

  /* ---- ③ ガラス：半透明 1 枚・中から見る・最後に描く ---- */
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
  let fovAspect = -1;
  let disposed = false;
  let markA = 0;           // 目印の濃さ 0..1
  let markR = 0.10;        // 目印の輪の内側の半径（表面の距離）
  let markWas = false;
  let tNow = 0;
  let chunksVisible = 0;
  let camDip = 0.8;
  const markP = new T.Vector3();
  const camOut = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, ux: 0, uy: 1, uz: 0 };
  const camUc = new T.Vector3(), camUpV = new T.Vector3();
  const moonDir = skyU.uMoon.value;
  const wobAxis = new T.Vector3();
  const projOut = { x: 0, y: 0, z: 0, front: true };
  const invWorld = new T.Matrix4();
  const ray = new T.Ray();
  const ndc = new T.Vector3();

  // 視野角：縦長は横の視野角 HFOV_PORT（＋絵を上へ PORT_SHIFT）、横長は縦の視野角 VFOV_LAND（＋LAND_SHIFT）
  function fitFov() {
    const aspect = cssW / cssH;
    if (aspect === fovAspect) return;
    fovAspect = aspect;
    const port = aspect < 1;
    const vfov = port ? 2 * Math.atan(Math.tan(HFOV_PORT / 2) / aspect) : VFOV_LAND;
    camera.fov = Math.min(120, vfov / DEG);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const shift = port ? PORT_SHIFT : LAND_SHIFT;
    if (shift !== 0) {
      // y_ndc に +shift（pick の unproject・project も同じ行列を使う）
      camera.projectionMatrix.elements[9] = -shift;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
  }

  function resize(w, h) {
    if (disposed) return;
    cssW = Math.max(1, Math.floor(Number(w) || canvas.clientWidth || 1));
    cssH = Math.max(1, Math.floor(Number(h) || canvas.clientHeight || 1));
    renderer.setSize(cssW, cssH, false);
    fovAspect = -1;
    fitFov();
    snowU.uMaxPt.value = SNOW_MAX_PX * renderer.getPixelRatio();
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
    for (let i = 0; i < SCENE.length; i++) if (giftGlow[i] > 0) giftGlow[i] = Math.max(0, giftGlow[i] - dt / GIFT_GLOW_S);
    let dirty = false;
    for (let i = 0; i < glowList.length; i++) {
      const g = glowList[i];
      let k = lightShown[g.si];
      if (g.kind === 'ornament' && lightAge[g.si] < g.delay && k > 0) k = 0; // 下から順に
      if (g.kind === 'window' && giftGlow[g.si] > 0) k *= 1 + GIFT_GLOW * smoothS(giftGlow[g.si]); // 箱を置いた家（1 より上＝明るい方へ伸ばす）
      k = Math.round(k * 32) / 32;
      if (k !== glowShown[i]) {
        glowShown[i] = k;
        tmpC.copy(g.off).lerp(g.on, k);
        glow.setColorAt(i, tmpC);
        dirty = true;
      }
    }
    if (dirty && glow.instanceColor) glow.instanceColor.needsUpdate = true;
    // 光の輪（中心の頂点の色。消えている輪は 1 点につぶす）
    let pdirty = false, cdirty = false;
    for (let r = 0; r < ringList.length; r++) {
      const gg = giftGlow[ringList[r].si];
      const k = Math.round(lightShown[ringList[r].si] * (gg > 0 ? 1 + GIFT_GLOW * smoothS(gg) : 1) * 32) / 32;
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

  // ペンギン：足もと → ピッチ（+X まわりに −pitch）→ バンク（+Z まわりに tiltT×BANK）→ ゆらすの 1 回転 → 大きさ
  function updatePenguin(state, dt) {
    const k = state.chick;
    if (!k) return;
    const ux = num(k.ux, 0), uy = num(k.uy, 1), uz = num(k.uz, 0);
    const pm = penguin.matrix;
    basis(pm, ux, uy, uz, num(k.fx, 0), num(k.fy, 0), num(k.fz, 1), 1, 0);
    const ra = R_P + num(k.alt, 0.8);
    pm.setPosition(num(k.x, ux * ra), num(k.y, uy * ra), num(k.z, uz * ra));
    const pitch = Math.max(-0.6, Math.min(0.6, num(k.pitch, 0)));
    if (pitch !== 0) pm.multiply(mtx2.makeRotationX(-pitch));
    const bank = Math.max(-1, Math.min(1, num(k.tiltT, 0))) * BANK;
    if (bank !== 0) pm.multiply(mtx2.makeRotationZ(bank));
    const hopT = num(k.hopT, 0);
    if (!calm && hopT > 0 && HOP_T > 0) pm.multiply(mtx2.makeRotationZ(2 * Math.PI * (1 - Math.min(1, hopT / HOP_T))));
    pm.scale(tmpW.set(scaleK, scaleK, scaleK));
    penguin.matrixWorldNeedsUpdate = true;
    // ひれ：かきの位相 ph。滑空中は後ろへ流して少し下げる（0.3 秒で近づける）
    const gl = num(k.glideT, 0) > 0 ? 1 : 0;
    glideK += (gl - glideK) * Math.min(1, dt / GLIDE_POSE_T);
    if (Math.abs(gl - glideK) < 1e-3) glideK = gl;
    const ph = num(k.ph, 0);
    const a = (0.85 * Math.sin(ph) + 0.25 * Math.sin(2 * ph)) * (1 - glideK) + (-0.2) * glideK;
    const b = 0.3 * Math.cos(ph) * (1 - glideK) + 0.5 * glideK;
    for (let i = 0; i < 2; i++) {
      const f = flips[i];
      eul.set(0, b * f.side, a * f.side);
      mtx3.makeRotationFromEuler(eul);
      mtx.makeTranslation(f.piv.x, f.piv.y, f.piv.z).multiply(mtx3).premultiply(pm);
      writePiece(f.pc, mtx);
    }
    // 丸い影：足もとの星の表面。高いほど小さく・うすく
    const alt = Math.max(0, num(k.alt, 0.8) - hAt(ux, uy, uz));   // 足もとの地面からの高さ
    const s = Math.max(0.4, 1 - alt * 0.4);
    groundColorAt(ux, uy, uz, cEdge);
    cCenter.copy(cEdge).multiplyScalar(0.55 + 0.25 * (1 - s));
    writeDisc(SH_AT, ux, uy, uz, 0.2 * scaleK * s, 0.02, SH_SEG, cCenter, cEdge);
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
      if (!chunkOn[h.ci]) { writePiece(h.pc, mtx.makeScale(0, 0, 0)); continue; }   // 雪だるまの区画が隠れているときは ぼうしも隠す
      const p = h.t > 0 ? Math.sin((1 - h.t / HAT_T) * Math.PI) : 0;
      mtx.copy(h.base).multiply(mtx2.makeTranslation(0, 0.07 * p, 0)).multiply(mtx3.makeRotationX(-0.35 * p));
      writePiece(h.pc, mtx);
    }
    // 教会の鐘
    if (bell) {
      if (bell.t > 0) bell.t = Math.max(0, bell.t - dt);
      const tau = BELL_T - bell.t;
      const a = bell.t > 0 ? 0.4 * Math.sin(2 * Math.PI * 1.6 * tau) * (bell.t / BELL_T) : 0;
      if (!chunkOn[bell.ci]) mtx.makeScale(0, 0, 0);   // 教会の区画が隠れているときは鐘も隠す
      else mtx.copy(bell.base).multiply(mtx2.makeRotationX(a));
      writePiece(bell.pc, mtx);
    }
    moverPos.needsUpdate = true;
    moverNor.needsUpdate = true;
  }

  // サンタ：logic の santa(state) の そりの場所・前・上と、サンタ（人）の場所・大きさ。箱は state.santa.gifts をそのまま読む
  const santaM = new T.Matrix4();
  const noseP = new T.Vector3();
  const deerM = new T.Matrix4();
  const sv1 = new T.Vector3(), sv2 = new T.Vector3(), sv3 = new T.Vector3(), sv4 = new T.Vector3();
  let giftsShown = 0;
  let giftsSeen = -1;                                   // 前のコマの gifts.n（-1＝まだ見ていない）
  const giftGlow = new Float32Array(SCENE.length);     // 箱を置いた家の灯りの強め 1→0（GIFT_GLOW_S 秒）
  // 魔法の尾（決定 #100）：粒の場所（世界）と生まれた時刻。TRAIL_LIFE / TRAIL_N ごとに そりの後ろから 1 つ出す
  const trailP = new Float32Array(TRAIL_N * 3), trailV = new Float32Array(TRAIL_N * 3), trailB = new Float64Array(TRAIL_N).fill(-1e9);
  const camR = new T.Vector3(), camU2 = new T.Vector3(), camF2 = new T.Vector3();
  // きらきら 1 つ（灯りの id と id+1）：画面に向けた細い八面体 2 つの十字（縦長と横長）。r ≦ 0 なら隠す
  function star(id, x, y, z, r) {
    if (!(r > 1e-4)) { glow.setMatrixAt(id, ZERO_M); glow.setMatrixAt(id + 1, ZERO_M); return false; }
    for (let h = 0; h < 2; h++) {
      const a = h ? r : r * 0.2, b = h ? r * 0.2 : r, c = r * 0.2;
      mtx.set(camR.x * a, camU2.x * b, camF2.x * c, x, camR.y * a, camU2.y * b, camF2.y * c, y, camR.z * a, camU2.z * b, camF2.z * c, z, 0, 0, 0, 1);
      glow.setMatrixAt(id + h, mtx);
    }
    return true;
  }
  let trailNext = 0, trailLast = -1e9, trailSeq = 0;
  const fx = { legs: 0, trail: 0, sparks: 0, wave: 0, waveMax: 0, noseR: 0 };   // stats().santaFx（GW18）
  const GIFT_T_S = num(CONST.GIFT_T, 90), UP_T_S = num(CONST.SANTA_UP_T, 3);
  function hideSanta() {
    writePiece(santa.sleigh, ZERO_M);
    writePiece(santa.man, ZERO_M);
    if (santa.arm) writePiece(santa.arm.pc, ZERO_M);
    for (const d of santa.deer) writePiece(d, ZERO_M);
    for (const ls of santa.legs) for (const l of ls) writePiece(l.pc, ZERO_M);
    for (const g of santa.gifts) writePiece(g, ZERO_M);
    for (let i = NOSE_I; i < GLOW_N; i++) glow.setMatrixAt(i, ZERO_M);
    glow.instanceMatrix.needsUpdate = true;
    trailB.fill(-1e9); trailLast = -1e9;
    giftsShown = 0;
    fx.trail = 0; fx.sparks = 0; fx.wave = 0;
  }
  // 箱 pc の頂点 [at, at+n) を 1 点（箱の足もと）につぶす（その作りに無い帯・蝶結び）
  function collapse(pc, part, e) {
    if (!part || !(part.n > 0)) return;
    const a = moverPos.array, x = e[12], y = e[13], z = e[14];
    for (let v = part.at, end = Math.min(pc.n, part.at + part.n); v < end; v++) { const o3 = (pc.at + v) * 3; a[o3] = x; a[o3 + 1] = y; a[o3 + 2] = z; }
  }
  function updateSanta(state) {
    if (!santa) return;
    const o = santa.out;
    let on = false;
    if (typeof L.santa === 'function' && state.santa) {
      const r = L.santa(state, o);
      on = !!(r && r.on) && Number.isFinite(o.x + o.y + o.z + o.fx + o.fy + o.fz + o.ux + o.uy + o.uz);
    }
    if (!on) {
      if (santa.shown) { hideSanta(); santa.shown = 0; }
      giftsSeen = -1;   // 次に出たときの箱は「増えた」と数えない（数え直し）
      return;
    }
    santa.shown = 1;
    basis(santaM, o.ux, o.uy, o.uz, o.fx, o.fy, o.fz, santa.k, 0);
    santaM.setPosition(o.x, o.y, o.z);
    writePiece(santa.sleigh, santaM);
    const flying = o.st === 'fly';
    const airborne = flying || o.st === 'takeoff';
    let nLegs = 0;
    for (let j = 0; j < 6; j++) {
      const at = santa.deerAt[j];
      const ph = tNow * 5.5 + j * 1.1;
      const bob = flying ? DEER_BOB * Math.sin(ph) : 0;
      deerM.copy(santaM).multiply(mtx2.makeTranslation(at.x, at.y + bob, at.z));
      writePiece(santa.deer[j], deerM);
      if (j === 4) noseP.copy(santa.nose).setY(santa.nose.y + bob).applyMatrix4(santaM);
      // 脚：飛ぶ間は前後に振る（前脚と後ろ脚は逆・左右は少しずらす・頭ごとに位相をずらす）。屋根の上では まっすぐ
      for (const l of santa.legs[j]) {
        const a = flying ? LEG_SWING * Math.sin(ph + (l.front ? 0 : Math.PI) + (l.side > 0 ? 0 : 0.5)) : 0;
        mtx.copy(deerM).multiply(mtx2.makeTranslation(l.piv.x, l.piv.y, l.piv.z)).multiply(mtx3.makeRotationX(a));
        writePiece(l.pc, mtx);
        nLegs++;
      }
    }
    fx.legs = nLegs;
    fx.noseR = santa.nose ? 1 : 0;
    // サンタ（人）：大きさ ms（0 で消える＝煙突の中）。飛び立つときに一度だけ、ペンギンの方へ ゆっくり向いて右手を振る（決定 #100）
    const ms = Math.max(0, Math.min(1, num(o.ms, 0)));
    let wave = 0;
    if (ms > 0 && Number.isFinite(o.mx + o.my + o.mz)) {
      let ffx = o.fx, ffy = o.fy, ffz = o.fz, armA = 0;
      const ck = state.chick, sT = state.santa ? num(state.santa.T, 0) : 0;
      if (o.st === 'takeoff' && ck && Number.isFinite(ck.x + ck.y + ck.z)) {
        const el = UP_T_S - sT;
        const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
        const w = sm(WAVE_TURN[0], WAVE_TURN[1], el) * (1 - sm(WAVE_TURN[2], WAVE_TURN[3], el));
        if (w > 0) {
          // ペンギンへの向きを、人の足もとの接平面へ写して、前 f から u のまわりに回す角
          sv1.set(o.ux, o.uy, o.uz);
          sv2.set(ck.x - o.mx, ck.y - o.my, ck.z - o.mz);
          sv2.addScaledVector(sv1, -sv2.dot(sv1));
          sv3.set(o.fx, o.fy, o.fz);
          if (sv2.lengthSq() > 1e-8) {
            sv4.crossVectors(sv3, sv2);
            const yaw = Math.atan2(sv4.dot(sv1), sv3.dot(sv2)) * w;
            sv3.applyAxisAngle(sv1, yaw);
            ffx = sv3.x; ffy = sv3.y; ffz = sv3.z;
          }
        }
        const we = el - WAVE_T0;
        if (we > 0 && we < WAVE_T) {
          const env = sm(0, 0.15, we) * (1 - sm(WAVE_T - 0.15, WAVE_T, we));
          armA = -(2.1 + 0.4 * Math.sin(2 * Math.PI * 2.5 * we)) * env;   // 外へ上げて、小さく 2 回振る
          wave = env;
        }
      }
      basis(mtx, o.mx, o.my, o.mz, ffx, ffy, ffz, santa.k * ms, 0);
      mtx.setPosition(o.mx, o.my, o.mz);
      writePiece(santa.man, mtx);
      if (santa.arm) {
        mtx.multiply(mtx2.makeTranslation(santa.arm.piv.x, santa.arm.piv.y, santa.arm.piv.z)).multiply(mtx3.makeRotationZ(armA));
        writePiece(santa.arm.pc, mtx);
      }
    } else {
      writePiece(santa.man, ZERO_M);
      if (santa.arm) writePiece(santa.arm.pc, ZERO_M);
    }
    fx.wave = wave;
    if (wave > fx.waveMax) fx.waveMax = wave;
    // 魔法の尾：飛ぶ間（fly・takeoff）、そりの後ろから粒を出す。粒は少し下へ流れ、小さくなって消える（無音）
    // 時計は state.t（物理の時刻）。advance（テスト）は dt 0 で描くので tNow では進まない。時刻が戻ったら出し直す
    const tS = Number.isFinite(state.t) ? state.t : tNow;
    if (tS < trailLast) { trailB.fill(-1e9); trailLast = -1e9; }
    if (airborne && tS - trailLast >= TRAIL_LIFE / TRAIL_N) {
      trailLast = tS;
      const q = trailSeq++;
      const jx = ((q * 0.618034) % 1 - 0.5), jy = ((q * 0.414214) % 1);
      sv1.set(jx * 0.05, 0.02 + jy * 0.04, -0.1).applyMatrix4(santaM);
      trailP[trailNext * 3] = sv1.x; trailP[trailNext * 3 + 1] = sv1.y; trailP[trailNext * 3 + 2] = sv1.z;
      // 広がる向き（そりの横と上へ少し。u/s）
      sv2.set(o.fx, o.fy, o.fz).cross(sv3.set(o.ux, o.uy, o.uz));
      trailV[trailNext * 3] = sv2.x * jx * 0.35 + o.ux * (jy - 0.5) * 0.12;
      trailV[trailNext * 3 + 1] = sv2.y * jx * 0.35 + o.uy * (jy - 0.5) * 0.12;
      trailV[trailNext * 3 + 2] = sv2.z * jx * 0.35 + o.uz * (jy - 0.5) * 0.12;
      trailB[trailNext] = tS;
      trailNext = (trailNext + 1) % TRAIL_N;
    }
    camera.updateMatrixWorld();
    camR.setFromMatrixColumn(camera.matrixWorld, 0); camU2.setFromMatrixColumn(camera.matrixWorld, 1); camF2.setFromMatrixColumn(camera.matrixWorld, 2);
    let nTrail = 0;
    for (let i = 0; i < TRAIL_N; i++) {
      const age = tS - trailB[i];
      if (!(age >= 0 && age < TRAIL_LIFE)) { star(TRAIL_I + i * 2, 0, 0, 0, 0); continue; }
      const px = trailP[i * 3], py = trailP[i * 3 + 1], pz = trailP[i * 3 + 2];
      const pl = Math.hypot(px, py, pz) || 1, drop = 0.14 * age;
      const r = TRAIL_R * (1 - age / TRAIL_LIFE) * (0.6 + 0.4 * Math.sin(tNow * 9 + i * 2.3));
      if (star(TRAIL_I + i * 2, px - px / pl * drop + trailV[i * 3] * age, py - py / pl * drop + trailV[i * 3 + 1] * age, pz - pz / pl * drop + trailV[i * 3 + 2] * age, r)) nTrail++;
    }
    fx.trail = nTrail;
    glow.setMatrixAt(NOSE_I, ZERO_M);   // 鼻はトナカイの形の丸い球（決定 #100）
    // プレゼント：gifts の先頭 n 個（玄関の前の段のすぐ前。色は c・作りは c で リボンの有無もちがう）
    const gs = state.santa.gifts;
    const n = gs && Number.isFinite(gs.n) ? Math.max(0, Math.min(santa.gifts.length, gs.n | 0)) : 0;
    // 箱が増えたら、その家の窓の灯りを一時的に強める（calm ではサンタを作らないので強めない）
    if (n > giftsSeen && giftsSeen >= 0) {
      for (let i = giftsSeen; i < n; i++) {
        const hk = gs.k ? gs.k[i] : -1;
        if (hk >= 0 && hk < SCENE.length) giftGlow[hk] = 1;
      }
    }
    giftsSeen = n;
    let cnt = 0, cdirty = false, nSp = 0;
    const GU = santa.giftU;
    for (let i = 0; i < santa.gifts.length; i++) {
      const pc = santa.gifts[i];
      const gx = i < n && gs.x ? gs.x[i] : NaN, gy = i < n && gs.y ? gs.y[i] : NaN, gz = i < n && gs.z ? gs.z[i] : NaN;
      if (!Number.isFinite(gx + gy + gz) || gx * gx + gy * gy + gz * gz < 1) {
        writePiece(pc, ZERO_M);
        for (let j = 0; j < SPARK_PER_GIFT; j++) star(SPARK_I + (i * SPARK_PER_GIFT + j) * 2, 0, 0, 0, 0);
        continue;
      }
      const hk = gs.k ? gs.k[i] : -1;
      const hi = hk >= 0 && hk < SCENE.length ? SCENE[hk] : null;
      const c = gs.c ? ((gs.c[i] % 4) + 4) % 4 : i % 4;
      const age = gs.t && Number.isFinite(gs.t[i]) ? Math.max(0, GIFT_T_S - gs.t[i]) : 1;
      // ぽんと置かれる弾み（GIFT_POP_T 秒）：小さく出て少し大きくなり、もとへ。少し跳ねる
      const e = Math.min(1, age / GIFT_POP_T);
      const pop = e < 1 ? Math.min(1, 0.45 + 0.75 * e) + 0.14 * Math.sin(Math.PI * e) : 1;
      const hop = e < 1 ? 0.05 * Math.sin(Math.PI * e) : 0;
      const gl = Math.hypot(gx, gy, gz), ux = gx / gl, uy = gy / gl, uz = gz / gl;
      basis(mtx, ux, uy, uz, hi ? num(hi.fx, 1) : 1, hi ? num(hi.fy, 0) : 0, hi ? num(hi.fz, 0) : 0, GIFT_K * GIFT_SIZE[c] * pop, 0);
      mtx.setPosition(gx + ux * hop, gy + uy * hop, gz + uz * hop).multiply(mtx2.makeRotationY((i * 0.7) % 0.9 - 0.45));
      writePiece(pc, mtx);
      if (GU) {
        const pt = GIFT_PARTS[c];
        if (!pt[0]) collapse(pc, GU.bandX, mtx.elements);
        if (!pt[1]) collapse(pc, GU.bandZ, mtx.elements);
        if (!pt[2]) collapse(pc, GU.bow, mtx.elements);
      }
      cnt++;
      if (c !== santa.giftC[i]) {
        santa.giftC[i] = c;
        const col = GIFT_LIN[c], rib = GIFT_RIB_LIN[c], arr = moverCol.array, nb = GU ? GU.box.n : pc.n;
        for (let v = 0; v < pc.n; v++) {
          const o3 = (pc.at + v) * 3, cc = v < nb ? col : rib;
          arr[o3] = cc.r; arr[o3 + 1] = cc.g; arr[o3 + 2] = cc.b;
        }
        cdirty = true;
      }
      // きらきら：箱のまわりの上で ゆっくり瞬く星の粒（置いて 0.3 秒から。はじめの 6 秒は少し大きく）
      const fade = Math.max(0, Math.min(1, (age - GIFT_POP_T) / 0.7));
      const fL = hi ? sv3.set(num(hi.fx, 1), num(hi.fy, 0), num(hi.fz, 0)) : sv3.set(1, 0, 0);
      sv1.set(ux, uy, uz);
      fL.addScaledVector(sv1, -fL.dot(sv1)).normalize();
      sv2.crossVectors(sv1, fL);
      for (let j = 0; j < SPARK_PER_GIFT; j++) {
        const id = SPARK_I + (i * SPARK_PER_GIFT + j) * 2;
        const tw = 0.5 + 0.5 * Math.sin(tNow * 2.2 + i * 1.7 + j * 2.9);
        const r = SPARK_R * fade * (0.15 + 0.85 * tw * tw) * (1 + 0.5 * Math.max(0, 1 - age / 6));
        const an = tNow * 0.45 + i * 2.1 + j * Math.PI, rad = 0.075 + 0.02 * j;
        const up = 0.10 + 0.07 * j + 0.025 * Math.sin(tNow * 0.8 + i + j);
        const ca = Math.cos(an) * rad, sa = Math.sin(an) * rad;
        if (star(id, gx + sv1.x * up + fL.x * ca + sv2.x * sa, gy + sv1.y * up + fL.y * ca + sv2.y * sa, gz + sv1.z * up + fL.z * ca + sv2.z * sa, r)) nSp++;
      }
    }
    fx.sparks = nSp;
    glow.instanceMatrix.needsUpdate = true;
    if (cdirty) moverCol.needsUpdate = true;
    giftsShown = cnt;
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
    fitFov();
    // カメラの場所の上 Ûc（地平線の高さ・区画・半球の光）
    const dist = camera.position.length() || 1;
    camUc.copy(camera.position).divideScalar(dist);
    const dip = Math.acos(Math.min(1, R_P / Math.max(R_P, dist)));
    horizonU.uUp.value.copy(camUc);
    horizonU.uDip.value = dip;
    camDip = dip;
    // 月：世界の 1 点 M（logic の moon）。空の uMoon ＝ M − カメラの向き・月の光は M から星の中心へ（決定 #82）
    moonOf(state, moonW);
    moonDir.copy(moonW).sub(camera.position).normalize();
    moon.position.copy(moonW);
    const mh = moonW.lengthSq() > 0 ? moonW.dot(camUc) / moonW.length() : 0;
    hemi.intensity = HEMI_I + HEMI_ADD * (1 - smoothS((mh + 0.1) / 0.35));   // 月が地平線の下ほど半球の光を強く
    camUpV.setFromMatrixColumn(camera.matrixWorld, 1);
    hemi.position.copy(camUpV);
    snowU.uCam.value.copy(camera.position);
    if (!calm) skyU.uT.value = tNow;
  }

  // 月の世界の位置（logic の moon。§3.12）。読めないコマは前の位置のまま
  const moonW = new T.Vector3(0, 26, 0);
  const moonOut = { x: 0, y: 0, z: 0 };
  function moonOf(state, out) {
    const m = typeof L.moon === 'function' ? L.moon(state, moonOut) : null;
    if (m && Number.isFinite(m.x + m.y + m.z)) out.set(m.x, m.y, m.z);
    return out;
  }

  // 区画 d の灯り・木の星を出す／隠す（InstancedMesh 1 つのまま。隠すときは大きさ 0 の行列）
  const ZERO_M = new T.Matrix4().makeScale(0, 0, 0);
  function showGlows(d, vis) {
    let a = false;
    for (let i = 0; i < glowList.length; i++) {
      if (itemCi[glowList[i].si] !== d) continue;
      glow.setMatrixAt(i, vis ? glowList[i].m : ZERO_M); a = true;
    }
    if (a) glow.instanceMatrix.needsUpdate = true;
  }

  // 地平線の向こう（カメラの足もとの向きから 地平線の角＋CHUNK_PAD より外）の区画と、視錐台の外の区画は描かない
  // （visible にする区画の数 ＝ 区画を描く回数。描く回数 ＝ 8 ＋ chunksVisible ≦ 16）
  const frustum = new T.Frustum();
  const projScreen = new T.Matrix4();
  const chSphere = new T.Sphere();
  const chunkDot = new Float64Array(12), chunkSort = new Float64Array(12);
  function updateChunks() {
    const lim = Math.cos(Math.min(Math.PI, camDip + CHUNK_PAD));
    const u = camUc;
    world.updateMatrixWorld();
    projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    // ① 地平線＋PAD の中で視錐台に入る区画を、カメラの足もとに近い順に CHUNK_MAX まで（描く回数 16 以下を必ず守る）
    let cand = 0;
    chunkDot.fill(-9);
    for (let i = 0; i < chunks.length; i++) {
      const c = chunkC[i];
      const dd = c[0] * u.x + c[1] * u.y + c[2] * u.z;
      chunkDot[i] = dd >= lim && frustum.intersectsSphere(chSphere.copy(chunks[i].geometry.boundingSphere).applyMatrix4(world.matrixWorld)) ? dd : -9;
      if (chunkDot[i] > -9) cand++;
    }
    let cut = -9;   // 多すぎるときは、遠い方から外す（CHUNK_MAX 番目の内積より小さい物）
    if (cand > CHUNK_MAX) { chunkSort.set(chunkDot); chunkSort.sort(); cut = chunkSort[chunkSort.length - CHUNK_MAX]; }
    let n = 0;
    for (let i = 0; i < chunks.length; i++) {
      const vis = chunkDot[i] > -9 && chunkDot[i] >= cut && n < CHUNK_MAX;
      chunks[i].visible = vis;
      const d = chunkDir[i], on = vis ? 1 : 0;
      if (chunkOn[d] !== on) { chunkOn[d] = on; showGlows(d, vis); }
      if (vis) n++;
    }
    chunksVisible = n;
  }

  function updateWobble(state) {
    const wobT = num(state.wobT, 0);
    if (calm || !(wobT > 0)) {
      if (world.quaternion.w !== 1) { world.quaternion.identity(); }
      return;
    }
    const ang = WOB_A * (wobT / WOB_T) * Math.sin(2 * Math.PI * WOB_HZ * (WOB_T - wobT));
    // 軸はカメラの見る向き（約束 §4.3）
    wobAxis.setFromMatrixColumn(camera.matrixWorld, 2).negate();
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
          // タップを受け付けた：ペンギンの真下で すぐ circle になっても目印を出す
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
    updateChunks();
    updatePenguin(state, dt);
    updateLights(state, dt);
    updateMark(state, dt);
    updateMovers(state, dt);
    updateSanta(state);
    updateSnow(state);
    const t0 = performance.now();
    renderer.render(scene, camera);
    drawMs = performance.now() - t0;
  }

  // 画面の点 → 星の表面の点（logic の座標。ゆれを除く）。空・山・ガラスは null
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
    const tg = L.rayGround(o.x, o.y, o.z, d.x, d.y, d.z);   // 地面（山の斜面も。決定 #68）
    // 物（家・教会・木など）の球：中心 n·(R_P + g + h/2)・半径 max(r, h/2)。地面より手前で当たったら その物の足もと
    let best = tg >= 0 ? tg : Infinity, bk = -1;
    for (let k = 0; k < SCENE.length; k++) {
      if (!chunkOn[itemCi[k]]) continue;   // 隠れている区画の物は当たらない（見えない家へ向かわない）
      const it = SCENE[k];
      const h = num(it.h, 0), rr = Math.max(num(it.r, 0), h / 2);
      if (!(rr > 0)) continue;
      const nx = num(it.nx, 0), ny = num(it.ny, 0), nz = num(it.nz, 0);
      const cr = R_P + Math.max(0, num(it.g, 0)) + h / 2;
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
    tmpW.set(num(x, 0), num(y, 0), num(z, 0)).applyMatrix4(world.matrixWorld);
    // カメラの前か（見る向きとの内積が正）。後ろの点の NDC は裏返るので、画面の中かどうかは front と合わせて見る
    tmpV.copy(tmpW).sub(camera.position);
    camUpV.setFromMatrixColumn(camera.matrixWorld, 2);   // カメラの +z（見る向きの逆）
    projOut.front = tmpV.dot(camUpV) < 0;
    tmpW.project(camera);
    projOut.x = tmpW.x; projOut.y = tmpW.y; projOut.z = tmpW.z;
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
      chunks: chunks.length,
      chunksVisible,
      glows: glowList.length,
      movers: people.length,
      gifts: giftsShown,
      santaHalf,
      santaFx: santa ? { legs: fx.legs, trail: fx.trail, sparks: fx.sparks, wave: fx.wave, waveMax: fx.waveMax, deer: santa.deer.length, legPieces: santa.legs.reduce((a, l) => a + l.length, 0), arm: santa.arm ? 1 : 0 } : null,
    };
  }

  // ペンギンの見た目の倍率（0.8〜2.0 に切る。測るためだけ。影も合わせる）
  function setScale(k) {
    const v = Number(k);
    scaleK = Number.isFinite(v) ? Math.max(0.8, Math.min(2.0, v)) : CHICK_SCALE;
    return scaleK;
  }

  function setDpr(n) {
    if (disposed) return;
    const v = Number(n);
    renderer.setPixelRatio(Number.isFinite(v) && v > 0 ? Math.min(4, v) : (window.devicePixelRatio || 1));
    renderer.setSize(cssW, cssH, false);
    snowU.uMaxPt.value = SNOW_MAX_PX * renderer.getPixelRatio();
    matStar.size = STAR_PX * renderer.getPixelRatio();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (snowGeo) snowGeo.dispose();
    for (const d of disposables) { try { d.dispose(); } catch (e) { /* 続ける */ } }
    glow.dispose();
    renderer.dispose();
  }

  resize(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height);

  return { resize, frame, pick, project, stats, setScale, setDpr, dispose, renderer, scene, camera };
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
uniform float uSinW;
uniform vec2 uPlK;
uniform vec2 uPondK;
uniform vec3 uSnowC;
uniform vec3 uStreetC;
uniform vec3 uPlazaC;
uniform vec3 uPondC;
uniform vec3 uRockC;
uniform float uRP;
uniform float uSnowLine;
varying vec3 vObjN;
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 groundCol(vec3 q, vec3 qn, float aa) {
  // 角度の比べを内積の比べに置きかえ（asin・acos を使わない。見た目は同じ）
  //   道：|p·n| < sin(W)。広場・池：1 − p·n < 1 − cos(R)（ふちの傾きは sin(R) 倍 → ぼかし幅も sin(R) 倍）
  vec3 p = normalize(q);
  float ds = 10.0;
  for (int i = 0; i < 3; i++) {
    if (dot(uSt[i], uSt[i]) > 0.5) ds = min(ds, abs(dot(p, uSt[i])));
  }
  float dp = 10.0;
  for (int i = 0; i < 6; i++) {
    if (dot(uPl[i], uPl[i]) > 0.5) dp = min(dp, 1.0 - dot(p, uPl[i]));
  }
  vec3 c = mix(uSnowC, uStreetC, 1.0 - smoothstep(uSinW - aa, uSinW + aa, ds));
  float ap = max(aa * uPlK.y, 1e-7);
  c = mix(c, uPlazaC, 1.0 - smoothstep(uPlK.x - ap, uPlK.x + ap, dp));
  if (uPond.w > 0.0) {
    float aq = max(aa * uPondK.y, 1e-7);
    c = mix(c, uPondC, 1.0 - smoothstep(uPondK.x - aq, uPondK.x + aq, 1.0 - dot(p, uPond.xyz)));
  }
  // 山（第 4 版・PM 決定）：岩は輪でなく「ノイズのすじ」。坂の急な所（k < 0.8）に、落ちる向き（下り坂の向き g）に
  // 沿った不規則な縦すじで出す。g が同じ線（谷・尾根の筋）では模様が同じ → 縦に伸びる。雪線より上は白のまま
  float hh = length(q) - uRP;
  if (hh > 0.02) {
    vec3 n = normalize(qn);
    float k = dot(n, p);
    float steep = 1.0 - smoothstep(0.72, 0.82, k);
    if (steep > 0.0) {
      vec3 g = normalize(n - p * k);
      float s = vnoise(g * 9.0 + p * 6.0) * 0.7 + vnoise(g * 17.0 + p * 14.0) * 0.3;
      float streak = smoothstep(0.58, 0.68, s);
      float rock = steep * streak * (1.0 - smoothstep(uSnowLine - 0.12, uSnowLine - 0.02, hh))
                 * smoothstep(0.04, 0.12, hh);
      c = mix(c, uRockC, rock * 0.9);
    }
  }
  return c;
}
`;

/* 空の球：カメラからの向き d で塗る（不透明・1 回）。色は sRGB のまま出す（ShaderMaterial は色の変換をしない） */
const SKY_VS = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SKY_FS = /* glsl */`
uniform vec3 uUp;
uniform float uDip;
uniform vec3 uMoon;
uniform float uT;
varying vec3 vWorld;
const vec3 C_HOR = vec3(0.102, 0.165, 0.353);   // #1a2a5a
const vec3 C_TOP = vec3(0.027, 0.051, 0.141);   // #070d24
const vec3 C_SNOW = vec3(0.875, 0.902, 0.949);  // #dfe6f2
const vec3 C_ROCK = vec3(0.165, 0.208, 0.314);  // #2a3550
const vec3 C_AUR = vec3(0.302, 1.0, 0.659);     // #4dffa8
const vec3 C_AUR2 = vec3(0.62, 0.42, 1.0);      // うすい紫（帯の上のふち）
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  float e = asin(clamp(dot(d, uUp), -1.0, 1.0)) + uDip;   // 地平線からの高さ（rad）
  // 夜空：地平線の近くは少し明るい紺 → 上は こい紺
  vec3 col = mix(C_HOR, C_TOP, smoothstep(0.0, 0.75, e));
  // オーロラ（第 4 版：世界に固定。決定 #80）：原点中心・半径 ${AURORA_SHELL} の殻とカメラからの光線の交点 X。
  // X と北極 AURORA_N の角が ${(AURORA_B0 / DEG).toFixed(0)}〜${(AURORA_B1 / DEG).toFixed(0)}° の輪に、世界の向き X の波 3 つ。空の色に足す（不透明のまま）
  {
    float b = dot(cameraPosition, d);
    float c = dot(cameraPosition, cameraPosition) - ${(AURORA_SHELL * AURORA_SHELL).toFixed(1)};
    float disc = b * b - c;
    if (disc > 0.0) {
      vec3 X = normalize(cameraPosition + (-b + sqrt(disc)) * d);   // カメラは殻の中なので遠い方の根
      float ang = acos(clamp(dot(X, vec3(${AURORA_N.map((v) => v.toFixed(6)).join(', ')})), -1.0, 1.0));
      float h = (ang - ${AURORA_B0.toFixed(5)}) / ${(AURORA_B1 - AURORA_B0).toFixed(5)};
      if (h > -0.05 && h < 1.05) {
        float band = smoothstep(0.0, 0.25, h) * (1.0 - smoothstep(0.7, 1.0, h));
        float w = sin(dot(X, vec3(4.1, 1.3, -2.2)) * 2.0 + 0.03 * uT) * sin(dot(X, vec3(-1.2, 2.3, 5.1)) * 2.0)
                + 0.8 * sin(dot(X, vec3(-3.3, 2.0, 3.6)) * 2.0 + 0.03 * uT) * sin(dot(X, vec3(2.6, -4.4, 0.9)) * 2.0)
                + 0.6 * sin(dot(X, vec3(1.7, -2.9, -4.0)) * 2.0 + 0.03 * uT) * sin(dot(X, vec3(-5.0, -0.8, 2.1)) * 2.0);
        float a = band * (0.3 + 0.7 * smoothstep(-0.3, 1.2, w));
        a *= 0.75 + 0.25 * sin(dot(X, vec3(23.0, 9.0, -17.0)) * 2.0);   // 縦の すじ
        a *= smoothstep(-0.02, 0.06, e);                                // 地平線の下（空の雪山の裏）には出さない
        col += mix(C_AUR, C_AUR2, smoothstep(0.6, 0.95, h)) * a * 0.45;   // 北極から遠いふちだけ うすい紫
      }
    }
  }
  // 三日月：光る円 − 少しずらした円。まわりに うすい光
  float cm = dot(d, uMoon);
  if (cm > 0.9) {
    vec3 q = d - uMoon * cm;
    vec3 tu = normalize(uUp - uMoon * dot(uUp, uMoon));
    vec3 tl = cross(uMoon, tu);
    float rm = 0.040;
    float aa = max(fwidth(length(q)), 1e-4);
    float r1 = length(q);
    float r2 = length(q - (tu * 0.55 + tl * 0.62) * rm);
    float lit = (1.0 - smoothstep(rm - aa, rm + aa, r1)) * smoothstep(rm * 0.92 - aa, rm * 0.92 + aa, r2);
    col += vec3(0.85, 0.85, 0.75) * 0.22 * exp(-r1 / 0.07);
    col = mix(col, vec3(1.0, 0.97, 0.86), lit);
  }
  // 雪山（地平線から ${(7).toFixed(0)}° まで）：決まった向きの波 4 つ（低い周波数 3〜9 で山なみの高さ、高い周波数で峰）。上 3 割は雪の白
  float m = 0.5 + 0.5 * (0.45 * sin(dot(d, vec3(3.0, 1.2, -2.1)) + 0.3)
                       + 0.25 * sin(dot(d, vec3(-4.4, 2.9, 3.3)) + 1.7));
  float rg = 0.6 * (1.0 - abs(sin(dot(d, vec3(11.0, -7.0, 9.0)) + 2.9)))
           + 0.4 * (1.0 - abs(sin(dot(d, vec3(-13.0, -15.0, 8.0)) + 4.1)));
  m = clamp(0.15 + 0.85 * m * (0.35 + 0.65 * rg), 0.0, 1.0);
  float top = m * ${MOUNT_MAX.toFixed(5)};
  float ae = max(fwidth(e), 1e-5);
  float mt = (1.0 - smoothstep(top - ae, top + ae, e)) * step(-0.02, e);
  if (mt > 0.0) {
    float sl = max(0.70 * top, ${(0.4 * MOUNT_MAX).toFixed(5)});   // 高い峰の上だけ白く（低い尾根は青灰のまま）
    float sn = smoothstep(sl - ae, sl + ae, e);
    vec3 mc = mix(C_ROCK, C_SNOW, sn);
    mc *= 0.85 + 0.15 * clamp(e / max(top, 1e-4), 0.0, 1.0);
    col = mix(col, mc, mt);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/* ガラス：中から見る球（BackSide）。斜めほど白く＋世界に固定の光の弧 2 本 */
const GLASS_VS = /* glsl */`
varying vec3 vN;
varying vec3 vW;
varying vec3 vObj;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vObj = normalize(position);
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const GLASS_FS = /* glsl */`
varying vec3 vN;
varying vec3 vW;
varying vec3 vObj;
const vec3 G1 = vec3(0.6, 0.8, 0.0);
const vec3 G2 = vec3(-0.30151134, 0.50251891, 0.80403025);
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  float a = 0.01 + 0.22 * pow(1.0 - abs(dot(n, v)), 3.0);
  vec3 p = normalize(vObj);
  float d1 = abs(dot(p, G1)), d2 = abs(dot(p, G2));
  float w1 = max(fwidth(d1), 1e-4), w2 = max(fwidth(d2), 1e-4);
  float arc = max(1.0 - smoothstep(0.009 - w1, 0.009 + w1, d1), 1.0 - smoothstep(0.009 - w2, 0.009 + w2, d2));
  arc *= smoothstep(0.45, 0.9, 1.0 - abs(dot(n, v)));   // ふちに寄せる（画面の中ほどは出さない）
  a += 0.12 * arc;
  vec3 col = mix(vec3(0.72, 0.82, 1.0), vec3(1.0), clamp(arc + 0.5 * a, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(a, 0.0, 0.6));
}`;
