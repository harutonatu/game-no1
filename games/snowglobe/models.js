// models.js（ペンギンの スノードーム）部品の形。外部のモデルは使わず、球・円錐・箱・円柱の組み立て。
// 約束：docs/snowglobe-contract.md §4.4（第 4 版）。BufferGeometry は position・normal・color の 3 つだけ・index なし。
// 向き：前＝+z、y が上。単位は logic.js の SCENE（§3.5）と同じ u。
// 物の原点は足もと（y=0）。planet() だけは星の中心が原点。
import * as THREE from "./vendor/three.module.min.js";

// ---- 色（あまいものあつめの ひよこ：Y #F2D13A・O #F28C28・P #F29BC2・K #2B2B33） ----
const C = {
  Y: 0xf2d13a, Yd: 0xd9b52a, O: 0xf28c28, P: 0xf29bc2, K: 0x2b2b33,
  W: 0xf4f8ff, snow: 0xeef4fc, wall: 0xf3e3c3, wood: 0x8a5a33, woodD: 0x5e3b20,
  glass: 0x3a4a6e, green: 0x2f7a4a, greenD: 0x266440, greenL: 0x3c8f58,
  red: 0xc8483f, blue: 0x4a74b8, grn: 0x4e9a58, stone: 0x9a8f86, coal: 0x24242c,
  carrot: 0xee7a1c, scarf: 0xd6453d, iron: 0x3c4150, lampTop: 0x2f3442,
  brown: 0x6b4630, purple: 0x7b5aa6, redD: 0x9c2f33, peach: 0xf3cfc0, sky: 0xcfe4f0,
  street: 0xa9b2c4, plaza: 0xa39d96, pond: 0xb4dcf0, gold: 0xf2c14e, bellC: 0xd9a63a, yellowL: 0xffe6a0
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// 1 つの形を「色・位置・回転・拡大」つきの 非 index の形にする。
function part(geo, color, o) {
  o = o || {};
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute("uv");
  const pos = o.pos || [0, 0, 0], rot = o.rot || [0, 0, 0], sc = o.scale || [1, 1, 1];
  _p.set(pos[0], pos[1], pos[2]);
  _e.set(rot[0], rot[1], rot[2], "YXZ");
  _q.setFromEuler(_e);
  _s.set(sc[0], sc[1], sc[2]);
  _m.compose(_p, _q, _s);
  g.applyMatrix4(_m);
  const n = g.attributes.position.count;
  _c.setHex(color);
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// 形を 1 つにまとめる（頂点の色ごと）。list の中身は position・normal・color を持つ形。
export function merge(list) {
  let total = 0;
  const gs = list.map((g) => {
    const x = g.index ? g.toNonIndexed() : g;
    total += x.attributes.position.count;
    return x;
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let at = 0;
  for (const g of gs) {
    pos.set(g.attributes.position.array, at * 3);
    nor.set(g.attributes.normal.array, at * 3);
    col.set(g.attributes.color.array, at * 3);
    at += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return out;
}

const sphere = (r, w, h) => new THREE.SphereGeometry(r, w, h);
const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s);

// 三角柱（棟が x 方向、頂点が上）。底の幅 w・高さ h・長さ len。底面の中心が原点、下から上へ。
function prism(w, h, len, color, pos) {
  // 円柱 3 面を寝かせる：外接円の半径 r、頂点が上、底の辺は y=−r/2、半幅 0.866 r
  const r = 1;
  const g = cyl(r, r, len, 3);
  g.rotateZ(Math.PI / 2);
  g.rotateX(-Math.PI / 2);
  g.rotateY(0);
  // いま 頂点 y=+r・底 y=−r/2・半幅 0.866 r・長さ x 方向。拡大して w×h に合わせる
  g.scale(1, h / 1.5, (w / 2) / 0.866);
  g.translate(0, h / 3, 0); // 底（y=−h/3）を y=0 に
  return part(g, color, { pos });
}

// ---------------------------------------------------------------- ペンギン（泳ぐ姿勢）
// 原点＝お腹のいちばん下・前＝+z・背＝+y・左＝+x。ひれ 2 枚は別の形（付け根が原点。flipL は +x・flipR は −x へ伸びる）。
export function penguin() {
  const BK = 0x34405c, EY = 0x1d2330, WH = 0xf4f6fb, OR = 0xf39a2b, GR = 0x5a6070;
  const recolor = (g, fn) => {
    const p = g.attributes.position, c = g.attributes.color;
    for (let v = 0; v < p.count; v++) {
      const hex = fn(p.getX(v), p.getY(v), p.getZ(v), v);
      if (hex != null) { _c.setHex(hex); c.setXYZ(v, _c.r, _c.g, _c.b); }
    }
  };
  // 体：のびた楕円の球。お腹（y < 0.10）とほおは白
  const body = part(sphere(1, 12, 8), BK, { pos: [0, 0.11, 0], scale: [0.12, 0.11, 0.2] });
  recolor(body, (x, y, z) => (y < 0.115 || (z > 0.10 && Math.abs(x) > 0.04 && y > 0.10 && y < 0.17)) ? WH : null);
  const parts = [body];
  // 頭（前の上）
  const head = part(sphere(0.075, 8, 6), BK, { pos: [0, 0.14, 0.12] });
  recolor(head, (x, y, z) => (z > 0.145 && Math.abs(x) > 0.045 && y < 0.15) ? WH : null);
  parts.push(head);
  // 頭の上の白い目の斑点（後ろからも見える。小さな 2 つ）
  for (const sx of [-1, 1]) parts.push(part(sphere(0.018, 4, 3), WH, { pos: [sx * 0.05, 0.18, 0.09] }));
  parts.push(part(cone(0.025, 0.06, 6), OR, { pos: [0, 0.13, 0.22], rot: [Math.PI / 2, 0, 0] }));
  for (const sx of [-1, 1]) {
    parts.push(part(sphere(0.018, 6, 4), WH, { pos: [sx * 0.06, 0.16, 0.15] }));
    parts.push(part(sphere(0.010, 6, 4), EY, { pos: [sx * 0.068, 0.162, 0.164] }));
    // 足：後ろへ流した小さな三角（体に結合）
    parts.push(part(cone(0.025, 0.06, 3), OR, { pos: [sx * 0.04, 0.05, -0.23], rot: [-Math.PI / 2, 0, 0], scale: [1, 1, 0.4] }));
  }
  // ひれ：先細の平たい箱。付け根が原点
  const flip = (sx) => {
    const g = new THREE.BoxGeometry(0.16, 0.04, 0.07).toNonIndexed();
    g.deleteAttribute("uv");
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const t = (p.getX(v) + 0.08) / 0.16; // 0＝付け根・1＝先
      p.setZ(v, p.getZ(v) * (1 - 0.6 * t));
      p.setY(v, p.getY(v) * (1 - 0.3 * t));
      p.setX(v, p.getX(v) * sx + sx * 0.08);
    }
    g.computeVertexNormals();
    const o = part(g, BK);
    const nr = o.attributes.normal;
    recolor(o, (x, y, z, v) => nr.getY(v) < -0.5 ? GR : null);
    recolor(o, (x) => Math.abs(x) > 0.13 ? WH : null);   // ひれの先を少し白く
    o.rotateZ(-sx * 0.5);   // 休めの形：体に沿って斜め下へ（約 29 度。render が付け根で回す）
    return o;
  };
  return {
    body: merge(parts),
    flipL: flip(1),
    flipR: flip(-1),
    flipPivotL: { x: 0.105, y: 0.10, z: 0.06 },
    flipPivotR: { x: -0.105, y: 0.10, z: 0.06 }
  };
}

// 一様に拡大する（法線はそのまま）。
function scaled(g, k) { g.scale(k, k, k); return g; }
const sc3 = (o, k) => { const r = {}; for (const key in o) r[key] = typeof o[key] === "number" ? o[key] * k : o[key]; return r; };

// ---------------------------------------------------------------- 家
// i % 6 で屋根の色（赤・青・緑・こげ茶・むらさき・こい赤）、i % 3 で壁の色（クリーム・うすもも・うす水色）と大きさ。
// 原点＝足もとの中心・前＝+z。v96 の 0.8 倍（高さ 0.72 以下）。窓の灯りの位置は geometry.userData.windows。
const ROOFS = [C.red, C.blue, C.grn, C.brown, C.purple, C.redD];
const WALLS = [C.wall, C.peach, C.sky];
const HOUSES = [
  { w: 0.62, h: 0.42, d: 0.48, rh: 0.36, chim: -0.2 },
  { w: 0.55, h: 0.50, d: 0.46, rh: 0.40, chim: 0.17 },
  { w: 0.66, h: 0.40, d: 0.50, rh: 0.34, chim: 0.2 }
];
export function house(i) {
  const k6 = ((i % 6) + 6) % 6, k3 = k6 % 3;
  const H = HOUSES[k3];
  const { w, h, d, rh } = H;
  const parts = [];
  parts.push(part(box(w, h, d), WALLS[k3], { pos: [0, h / 2, 0] }));
  parts.push(prism(d + 0.14, rh, w + 0.12, ROOFS[k6], [0, h, 0]));
  parts.push(prism((d + 0.14) * 0.3, rh * 0.3, w + 0.16, C.snow, [0, h + rh * 0.7 + 0.012, 0]));
  // 屋根の雪の板（両面の斜面に白い薄い板）
  {
    const hw = (d + 0.14) / 2, ang = Math.atan2(rh, hw), L = Math.hypot(hw, rh);
    for (const sg of [1, -1]) {
      const pl = new THREE.PlaneGeometry(w + 0.08, L * 0.42);
      const cy = rh * 0.45 + Math.cos(ang) * 0.01, cz = sg * (hw * (1 - 0.45) + Math.sin(ang) * 0.01);
      parts.push(part(pl, C.snow, { pos: [0, h + cy, cz], rot: [sg > 0 ? -(Math.PI / 2 - ang) : -(Math.PI / 2 + ang), 0, 0] }));
    }
  }
  // 煙突（第 4 版）：箱 0.11×0.26×0.11・てっぺん ＝ 棟より 0.06 上・雪の板 0.12×0.025×0.12。煙は作らない。
  const CZ = -0.08, ctopBox = h + rh + 0.06;
  parts.push(part(box(0.11, 0.26, 0.11), C.stone, { pos: [H.chim, ctopBox - 0.13, CZ] }));
  parts.push(part(box(0.12, 0.025, 0.12), C.snow, { pos: [H.chim, ctopBox + 0.0125, CZ] }));
  parts.push(part(box(0.11, 0.22, 0.02), C.woodD, { pos: [0, 0.11, d / 2 + 0.005] }));
  // 玄関の前の段（石。底なし。決定 #100：プレゼントはこの段のすぐ前に置く）
  parts.push(part(boxU(0.2, 0.025, 0.07), C.stone, { pos: [0, 0.0125, d / 2 + 0.035] }));
  const wx = w * 0.3, wy = h * 0.58, ws = 0.1;
  const windows = [];
  for (const sx of [-1, 1]) {
    parts.push(part(box(ws + 0.025, ws + 0.025, 0.02), C.woodD, { pos: [sx * wx, wy, d / 2 + 0.003] }));
    parts.push(part(box(ws, ws, 0.02), C.glass, { pos: [sx * wx, wy, d / 2 + 0.008] }));
    windows.push({ x: sx * wx, y: wy, z: d / 2 + 0.02, size: ws });
  }
  parts.push(part(box(0.02, ws + 0.025, ws + 0.025), C.woodD, { pos: [w / 2 + 0.003, wy, 0] }));
  parts.push(part(box(0.02, ws, ws), C.glass, { pos: [w / 2 + 0.008, wy, 0] }));
  windows.push({ x: w / 2 + 0.02, y: wy, z: 0, size: ws, side: true });
  const K = 0.8;
  const g = scaled(merge(parts), K);
  g.userData.windows = windows.map((q) => Object.assign(sc3(q, K), q.side ? { side: true } : {}));
  g.userData.height = (ctopBox + 0.025) * K; // 煙突の雪の板のてっぺんまで
  g.userData.ridge = { y: (h + rh) * K };
  g.userData.chimney = { x: H.chim * K, y: (ctopBox + 0.025) * K, z: CZ * K };
  g.userData.front = (d / 2) * K;   // 玄関の面（家の中心から前へ。logic の HOUSE_TOP の front と同じ。GW16）
  return g;
}

// 山の家：家の形の 0.8 倍（約束 HUT_SCALE）。userData（窓・高さ・棟・煙突）も 0.8 倍。
export const HUT_SCALE = 0.8;
export function hut(i) {
  const g = house(i), u = g.userData, k = HUT_SCALE;
  g.scale(k, k, k);
  g.userData = {
    windows: u.windows.map((q) => Object.assign(sc3(q, k), q.side ? { side: true } : {})),
    height: u.height * k,
    ridge: { y: u.ridge.y * k },
    chimney: sc3(u.chimney, k),
    front: u.front * k
  };
  return g;
}

// ---------------------------------------------------------------- サンタ（約束 §4.4・第 4 版）
// 底なしの箱（下の面を省く。見えないので三角形を 12 → 10）。
function boxU(x, y, z) {
  const g = new THREE.BoxGeometry(x, y, z).toNonIndexed();
  const p = g.attributes.position, nr = g.attributes.normal;
  const keep = [];
  for (let t = 0; t < p.count / 3; t++) if (nr.getY(t * 3) > -0.5) keep.push(t);
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal"]) {
    const a = g.attributes[name].array, b = new Float32Array(keep.length * 9);
    keep.forEach((t, j) => b.set(a.subarray(t * 9, t * 9 + 9), j * 9));
    out.setAttribute(name, new THREE.BufferAttribute(b, 3));
  }
  return out;
}
const santaCol = {
  red: 0xc8302c, redD: 0x8e2424, gold: 0xe8b84a, skin: 0xf3cdb0, white: 0xfaf7f0, black: 0x26232a, pink: 0xf0a090,
  deer: 0x8a5a36, deerL: 0xa77a52, chest: 0xf1e6d2, antler: 0xd2b07e, hoof: 0x2e2420, harness: 0xc0302a,
  sack: 0x8c5a3a, nose: 0xff2a2a
};
const NOSE_GLOW = 2.4;   // 先頭のトナカイの鼻：頂点の色を 2.4 倍（Lambert でも暗い所で赤く光って見える。決定 #100）

// 2 点 A → B の円柱（先細。rA は A の側・rB は B の側の半径。open で ふたなし）
function limb(A, B, rA, rB, color, seg, open) {
  const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], len = Math.hypot(dx, dy, dz) || 1e-6;
  const g = part(new THREE.CylinderGeometry(rB, rA, len, seg || 5, 1, open !== false), color);
  _q.setFromUnitVectors(_p.set(0, 1, 0), _s.set(dx / len, dy / len, dz / len));
  _m.compose(_p.set((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2), _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m);
  return g;
}
// 軸 axis（'x'・'y'・'z'）まわりの輪（ふたなしの短い円柱）。中心 c・半径 r・幅 h
function ring(c, r, h, color, axis, seg) {
  const rot = axis === 'z' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, 0, Math.PI / 2] : [0, 0, 0];
  return part(new THREE.CylinderGeometry(r, r, h, seg || 8, 1, true), color, { pos: c, rot });
}
// 楕円の球（中心 c・半径 rx, ry, rz）
const blob = (c, rx, ry, rz, color, w, h) => part(sphere(1, w || 6, h || 4), color, { pos: c, scale: [rx, ry, rz] });
// 頂点の色を k 倍（1 より大きくてよい。光って見せる）
function brighten(g, k) { const c = g.attributes.color.array; for (let i = 0; i < c.length; i++) c[i] *= k; return g; }
// 前（+z）の頂点だけ z を k 倍（ふっくらしたおなか）
function bulge(g, k) { const p = g.attributes.position; for (let v = 0; v < p.count; v++) if (p.getZ(v) > 0) p.setZ(v, p.getZ(v) * k); return g; }
// 頂点の色を、条件 fn(x, y, z, nx, ny, nz) が真の所だけ hex に
function paint(g, hex, fn) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
  _c.setHex(hex);
  for (let v = 0; v < p.count; v++) if (fn(p.getX(v), p.getY(v), p.getZ(v), n.getX(v), n.getY(v), n.getZ(v))) c.setXYZ(v, _c.r, _c.g, _c.b);
  return g;
}

// そり：原点＝底の真ん中・前＝+z・前後の端は z ±0.1 の中（render がこの長さでトナカイを並べ、GW15 が そりの長さの半分を見る）。
// 横から見た形（座席・背もたれ・前が上へ巻いた板・後ろの荷台）を x の向きに押し出した赤い車体＋金のふち、
// 前が上へ反るランナー 2 本（金）と支え、荷台のプレゼントの袋と箱。約 470 三角形。
export function sleigh() {
  const p = [];
  const sh = new THREE.Shape();
  sh.moveTo(-0.090, 0.020);
  sh.lineTo(0.048, 0.020);
  sh.quadraticCurveTo(0.080, 0.020, 0.082, 0.050);
  sh.quadraticCurveTo(0.094, 0.088, 0.072, 0.086);
  sh.quadraticCurveTo(0.062, 0.080, 0.056, 0.068);
  sh.lineTo(0.040, 0.054);
  sh.lineTo(-0.030, 0.054);
  sh.quadraticCurveTo(-0.036, 0.100, -0.050, 0.100);
  sh.lineTo(-0.058, 0.094);
  sh.lineTo(-0.058, 0.050);
  sh.lineTo(-0.090, 0.050);
  sh.quadraticCurveTo(-0.096, 0.036, -0.090, 0.020);
  const W = 0.11;
  const ex = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 4 });
  ex.rotateY(-Math.PI / 2);
  ex.translate(W / 2, 0, 0);
  const body = part(ex, santaCol.red);
  // 横の大きな面は赤・ふち（上の面と前の巻き）は金・座席と荷台の床は こい赤
  paint(body, santaCol.gold, (x, y, z, nx) => Math.abs(nx) < 0.5);
  paint(body, santaCol.redD, (x, y, z, nx, ny) => Math.abs(nx) < 0.5 && ny > 0.7 && y < 0.06);
  p.push(body);
  // 横の金の帯（下のふち）
  for (const sx of [-1, 1]) p.push(part(boxU(0.003, 0.007, 0.13), santaCol.gold, { pos: [sx * (W / 2 + 0.0012), 0.024, -0.02] }));
  // ランナー：前が上へ反って巻く（管 12 区切り×4 面）。前後の端は z ±0.1
  const run = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.010, -0.0992), new THREE.Vector3(0, 0.004, -0.06), new THREE.Vector3(0, 0.004, 0.02),
    new THREE.Vector3(0, 0.008, 0.068), new THREE.Vector3(0, 0.030, 0.0963), new THREE.Vector3(0, 0.056, 0.0925), new THREE.Vector3(0, 0.060, 0.077)
  ]);
  for (const sx of [-1, 1]) {
    const tube = new THREE.TubeGeometry(run, 11, 0.0045, 4, false);
    tube.translate(sx * 0.044, 0, 0);
    p.push(part(tube, santaCol.gold));
    for (const z of [-0.055, 0.03]) p.push(part(boxU(0.005, 0.016, 0.006), santaCol.gold, { pos: [sx * 0.044, 0.012, z] }));
  }
  // 荷台：プレゼントの袋（白い口ひも）と箱 3 つ
  p.push(blob([0, 0.080, -0.077], 0.033, 0.030, 0.019, santaCol.sack, 8, 6));
  p.push(part(cone(0.012, 0.016, 6), santaCol.sack, { pos: [0, 0.114, -0.077] }));
  p.push(ring([0, 0.106, -0.077], 0.010, 0.004, santaCol.white, 'y', 6));
  const bx = (s, c, rb, pos, ry) => {
    p.push(part(boxU(s, s, s), c, { pos: [pos[0], pos[1] + s / 2, pos[2]], rot: [0, ry, 0] }));
    p.push(part(boxU(s + 0.002, s + 0.002, s * 0.25), rb, { pos: [pos[0], pos[1] + s / 2 + 0.0005, pos[2]], rot: [0, ry, 0] }));
  };
  bx(0.026, 0x2f9e4f, santaCol.gold, [0.038, 0.050, -0.080], 0.3);
  bx(0.022, 0x3a6fd2, santaCol.white, [-0.040, 0.050, -0.082], -0.4);
  bx(0.020, santaCol.red, santaCol.gold, [-0.012, 0.100, -0.072], 0.7);
  return merge(p);
}

// サンタ（人）：原点＝足もと・前＝+z・高さ約 0.14。赤い服（ふっくらしたおなか）・白いふち・黒いベルトと金の留め金・
// 白いひげと口ひげ・帽子の白いぼんぼり・黒い長靴・白い手袋。右手（−x）は別の形 userData.arm（付け根が原点）で、
// render が付け根 userData.armPivot で回して手を振る。約 560 三角形（腕を含む）。
export function santaMan() {
  const p = [];
  for (const sx of [-1, 1]) {
    p.push(part(boxU(0.013, 0.012, 0.021), santaCol.black, { pos: [sx * 0.0095, 0.006, 0.003] }));
    p.push(limb([sx * 0.0095, 0.011, 0], [sx * 0.0095, 0.032, 0], 0.0075, 0.0085, santaCol.red, 6));
  }
  // 服（回転体）・すその白いふち・ベルト・前の白い合わせ（前だけ 1.15 倍にふくらませる）
  const pts = [[0, 0.024], [0.024, 0.026], [0.031, 0.040], [0.032, 0.056], [0.027, 0.072], [0.017, 0.083], [0.006, 0.088], [0, 0.089]]
    .map((q) => new THREE.Vector2(q[0], q[1]));
  const coat = [part(new THREE.LatheGeometry(pts, 10), santaCol.red)];
  coat.push(ring([0, 0.029, 0], 0.0262, 0.008, santaCol.white, 'y', 10));
  coat.push(ring([0, 0.057, 0], 0.0326, 0.007, santaCol.black, 'y', 10));
  for (const g of coat) p.push(bulge(g, 1.15));
  p.push(part(boxU(0.011, 0.009, 0.004), santaCol.gold, { pos: [0, 0.057, 0.0378] }));
  // 左腕（+x。体に結合）と白い手袋
  p.push(limb([0.026, 0.076, 0], [0.037, 0.050, 0.012], 0.008, 0.0065, santaCol.red, 6));
  p.push(ring([0.0375, 0.049, 0.0125], 0.0068, 0.004, santaCol.white, 'y', 6));
  p.push(blob([0.039, 0.044, 0.014], 0.0065, 0.0065, 0.0065, santaCol.white, 6, 4));
  // 頭・目・鼻・ひげ・口ひげ
  p.push(blob([0, 0.097, 0.004], 0.0155, 0.0155, 0.0155, santaCol.skin, 8, 6));
  for (const sx of [-1, 1]) p.push(blob([sx * 0.0056, 0.1005, 0.0182], 0.0022, 0.0022, 0.0018, santaCol.black, 4, 3));
  p.push(blob([0, 0.0965, 0.0198], 0.0032, 0.003, 0.003, santaCol.pink, 5, 3));
  p.push(blob([0, 0.0842, 0.0115], 0.016, 0.016, 0.011, santaCol.white, 8, 6));
  p.push(blob([0, 0.0928, 0.0185], 0.0095, 0.0036, 0.0042, santaCol.white, 6, 3));
  // 帽子：白いつば・先がたれた赤い円錐・白いぼんぼり
  p.push(ring([0, 0.1065, 0.002], 0.0168, 0.0068, santaCol.white, 'y', 10));
  const tip = [0.013, 0.131, -0.012];
  p.push(limb([0, 0.108, 0.002], tip, 0.0158, 0.0015, santaCol.red, 8));
  p.push(blob(tip, 0.0058, 0.0058, 0.0058, santaCol.white, 6, 4));
  const g = merge(p);
  // 右腕（−x）：付け根が原点・下へ垂れる。白い手袋つき
  const arm = merge([
    limb([0, 0, 0], [-0.011, -0.026, 0.012], 0.008, 0.0065, santaCol.red, 6),
    ring([-0.0115, -0.027, 0.0125], 0.0068, 0.004, santaCol.white, 'y', 6),
    blob([-0.013, -0.032, 0.014], 0.0065, 0.0065, 0.0065, santaCol.white, 6, 4)
  ]);
  g.userData.arm = { geo: arm, pivot: { x: -0.026, y: 0.076, z: 0 } };
  return g;
}

// トナカイ：原点＝足もと・前＝+z。体（前が太い楕円の球）・首・頭と鼻先・枝分かれした角・耳・目・白いしっぽ・白い胸毛・
// 赤い首輪と胴の帯（ハーネス）・金の鈴。前後の端は z −0.055〜0.100（render がこの長さで並べる）。約 330 三角形。
// 脚 4 本は別の形 userData.legs（名前 FL・FR・BL・BR。付け根が原点・下へ垂れる。render が付け根で前後に振る）。
// lead が真なら、鼻を丸い赤い球（頂点の色を NOSE_GLOW 倍）にし、その場所を userData.nose に入れる。
export function reindeer(lead) {
  const p = [];
  const BC = [0, 0.056, -0.004], BR = [0.019, 0.018, 0.042];
  const body = blob(BC, BR[0], BR[1], BR[2], santaCol.deer, 8, 6);
  {
    const q = body.attributes.position;
    for (let v = 0; v < q.count; v++) {   // 胸（前）を太く、おしりを細く
      const zn = (q.getZ(v) - BC[2]) / BR[2], k = 1 + 0.13 * zn;
      q.setX(v, q.getX(v) * k); q.setY(v, BC[1] + (q.getY(v) - BC[1]) * k);
    }
    body.computeVertexNormals();
    paint(body, santaCol.deerL, (x, y) => y < BC[1] - 0.012);
    paint(body, santaCol.chest, (x, y, z) => (z - BC[2]) / BR[2] > 0.5 && y < BC[1] + 0.006);
  }
  p.push(body);
  p.push(limb([0, 0.062, 0.026], [0, 0.088, 0.054], 0.0115, 0.0082, santaCol.deer, 6));
  p.push(blob([0, 0.093, 0.062], 0.0112, 0.0112, 0.0165, santaCol.deer, 6, 4));
  p.push(blob([0, 0.088, 0.084], 0.0078, 0.0074, 0.0118, santaCol.deerL, 5, 3));
  for (const sx of [-1, 1]) {
    p.push(blob([sx * 0.0086, 0.0975, 0.0705], 0.0022, 0.0024, 0.002, santaCol.black, 4, 2));
    p.push(part(cone(0.0042, 0.013, 4), santaCol.deer, { pos: [sx * 0.0125, 0.1005, 0.056], rot: [0, 0, -sx * 1.1] }));
    // 角：幹（2 本の区切りで後ろへ反る）と枝 2 本
    const a0 = [sx * 0.0055, 0.1015, 0.058], a1 = [sx * 0.0175, 0.1225, 0.050], a2 = [sx * 0.0225, 0.1435, 0.036];
    p.push(limb(a0, a1, 0.0029, 0.0025, santaCol.antler, 4));
    p.push(limb(a1, a2, 0.0025, 0.0016, santaCol.antler, 4));
    p.push(limb(a1, [sx * 0.0125, 0.137, 0.063], 0.0021, 0.0013, santaCol.antler, 4));
    p.push(limb([sx * 0.0205, 0.134, 0.043], [sx * 0.034, 0.1465, 0.047], 0.0019, 0.0012, santaCol.antler, 4));
  }
  p.push(blob([0, 0.066, -0.0502], 0.0058, 0.0062, 0.0055, santaCol.chest, 5, 3));
  // ハーネス：首輪・胴の帯（赤）・胸の金の鈴
  p.push(part(new THREE.CylinderGeometry(0.0128, 0.0128, 0.0062, 8, 1, true), santaCol.harness, { pos: [0, 0.067, 0.033], rot: [0.75, 0, 0] }));
  p.push(part(new THREE.CylinderGeometry(0.0202, 0.0202, 0.0065, 8, 1, true), santaCol.harness, { pos: [0, 0.0565, 0.010], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.97] }));
  p.push(blob([0, 0.0585, 0.0445], 0.0046, 0.0046, 0.0046, santaCol.gold, 5, 3));
  let nose = null;
  if (lead) {
    nose = { x: 0, y: 0.0885, z: 0.0965, r: 0.0078 };
    p.push(brighten(blob([nose.x, nose.y, nose.z], nose.r, nose.r, nose.r, santaCol.nose, 8, 6), NOSE_GLOW));
  } else p.push(blob([0, 0.0885, 0.097], 0.0042, 0.0038, 0.004, santaCol.black, 5, 3));
  const g = merge(p);
  // 脚：付け根が原点・下へ（腿は太め）・黒いひづめ
  const leg = (back) => merge([
    limb([0, 0.002, 0], [0, -0.039, 0.001], back ? 0.0072 : 0.006, 0.0036, santaCol.deer, 5),
    part(new THREE.CylinderGeometry(0.0038, 0.0044, 0.006, 4, 1, true), santaCol.hoof, { pos: [0, -0.0415, 0.0012] })
  ]);
  g.userData.legs = [
    { name: 'FL', geo: leg(false), pivot: { x: 0.0105, y: 0.045, z: 0.022 }, front: true },
    { name: 'FR', geo: leg(false), pivot: { x: -0.0105, y: 0.045, z: 0.022 }, front: true },
    { name: 'BL', geo: leg(true), pivot: { x: 0.0105, y: 0.045, z: -0.029 }, front: false },
    { name: 'BR', geo: leg(true), pivot: { x: -0.0105, y: 0.045, z: -0.029 }, front: false }
  ];
  if (nose) g.userData.nose = nose;
  return g;
}

// プレゼントの箱：原点＝底の真ん中・一辺 GIFT_BOX。箱（白で作り、render が赤・緑・青・金に塗る）・リボンの帯 2 本（x と z）・蝶結び。
// 頂点の並び：[箱][帯 x][帯 z][蝶結び]。区切りは userData（render が色と「リボンの有無」を作りごとに分ける）。72 三角形。
export const GIFT_BOX = 0.031;
export function gift() {
  const b = GIFT_BOX, w = 0.0075;
  const boxG = part(box(b, b, b), santaCol.white, { pos: [0, b / 2, 0] });
  const bandX = part(box(b + 0.0024, b + 0.0024, w), santaCol.white, { pos: [0, b / 2, 0] });
  const bandZ = part(box(w, b + 0.0024, b + 0.0024), santaCol.white, { pos: [0, b / 2, 0] });
  const bow = merge([   // 輪 2 つ（ななめに立てた平たい箱）と結び目
    part(box(0.012, 0.0085, 0.004), santaCol.white, { pos: [0.0062, b + 0.0045, 0], rot: [0, 0, -0.55] }),
    part(box(0.012, 0.0085, 0.004), santaCol.white, { pos: [-0.0062, b + 0.0045, 0], rot: [0, 0, 0.55] }),
    part(box(0.005, 0.005, 0.0055), santaCol.white, { pos: [0, b + 0.0025, 0] })
  ]);
  const list = [boxG, bandX, bandZ, bow], n = list.map((g) => g.attributes.position.count);
  const g = merge(list);
  g.userData = {
    box: { at: 0, n: n[0] },
    bandX: { at: n[0], n: n[1] },
    bandZ: { at: n[0] + n[1], n: n[2] },
    bow: { at: n[0] + n[1] + n[2], n: n[3] },
    size: b
  };
  return g;
}

// ---------------------------------------------------------------- 教会
// 本体（箱 0.5×0.45×0.7・三角屋根）・前の塔（箱＋四本柱の鐘つき部屋＋円錐の屋根）・十字・丸窓。高さ 0.9（十字まで）。
// 窓の灯り 4（長い壁の左右 2 つずつ）と、鐘（付け根が原点・下へ垂れる形）。前＝+z（塔が前）。
export function church() {
  const parts = [];
  const W = 0.5, H = 0.45, D = 0.7;
  parts.push(part(box(W, H, D), C.wall, { pos: [0, H / 2, 0] }));
  // 屋根：棟が前後（z）に走る三角柱。prism は棟が x なので 90 度回す
  const roof = (w, h, len, color, y) => {
    const g = prism(w, h, len, color, [0, 0, 0]);
    g.rotateY(Math.PI / 2);
    g.translate(0, y, 0);
    return g;
  };
  parts.push(roof(W + 0.1, 0.22, D + 0.06, C.brown, H));
  parts.push(roof((W + 0.1) * 0.3, 0.066, D + 0.1, C.snow, H + 0.22 * 0.7 + 0.012));
  // 塔
  const tz = D / 2 - 0.02, tw = 0.2;
  parts.push(part(box(tw, 0.42, tw), C.wall, { pos: [0, 0.21, tz] }));
  parts.push(part(box(tw + 0.03, 0.03, tw + 0.03), C.stone, { pos: [0, 0.425, tz] }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(part(box(0.035, 0.14, 0.035), C.wall, { pos: [sx * (tw / 2 - 0.0175), 0.51, tz + sz * (tw / 2 - 0.0175)] }));
  }
  parts.push(part(box(tw + 0.04, 0.02, tw + 0.04), C.woodD, { pos: [0, 0.59, tz] }));
  parts.push(part(cone(0.16, 0.19, 8), C.brown, { pos: [0, 0.685, tz] }));
  parts.push(part(cone(0.06, 0.05, 8), C.snow, { pos: [0, 0.745, tz], rot: [0, 0, 0] }));
  // 十字
  parts.push(part(box(0.03, 0.12, 0.03), C.gold, { pos: [0, 0.84, tz] }));
  parts.push(part(box(0.085, 0.028, 0.03), C.gold, { pos: [0, 0.855, tz] }));
  // ドアと丸窓（塔の前）
  parts.push(part(box(0.09, 0.17, 0.02), C.woodD, { pos: [0, 0.085, tz + tw / 2 + 0.003] }));
  parts.push(part(cyl(0.04, 0.04, 0.02, 8), C.glass, { pos: [0, 0.29, tz + tw / 2 + 0.003], rot: [Math.PI / 2, 0, 0] }));
  // 横の窓 4（暗い窓の板。灯りは render が重ねる）
  const windows = [];
  for (const sx of [-1, 1]) for (const zz of [-0.14, 0.1]) {
    parts.push(part(box(0.02, 0.15, 0.09), C.woodD, { pos: [sx * (W / 2 + 0.003), 0.26, zz] }));
    parts.push(part(box(0.02, 0.13, 0.07), C.glass, { pos: [sx * (W / 2 + 0.008), 0.26, zz] }));
    windows.push({ x: sx * (W / 2 + 0.02), y: 0.26, z: zz, size: 0.09 });
  }
  // 鐘：付け根が原点、下へ垂れる
  const bell = merge([
    part(cyl(0.02, 0.05, 0.07, 6), C.bellC, { pos: [0, -0.045, 0] }),
    part(sphere(0.02, 6, 2), C.bellC, { pos: [0, -0.01, 0], scale: [1, 0.6, 1] })
  ]);
  return { body: merge(parts), windows, bell: { x: 0, y: 0.575, z: tz, r: 0.05, geo: bell } };
}

// ---------------------------------------------------------------- 大きなもみの木（広場）
// v96 の 0.5 倍（高さ 0.9）。飾りの球と星は光る（InstancedMesh）ので位置だけ返す。
export function tree() {
  const parts = [];
  parts.push(part(cyl(0.08, 0.1, 0.3, 6), C.woodD, { pos: [0, 0.15, 0] }));
  parts.push(part(cone(0.58, 0.72, 8), C.greenD, { pos: [0, 0.58, 0] }));
  parts.push(part(cone(0.44, 0.66, 8), C.green, { pos: [0, 1.0, 0] }));
  parts.push(part(cone(0.3, 0.6, 8), C.greenL, { pos: [0, 1.36, 0] }));
  parts.push(part(cone(0.115, 0.19, 8), C.snow, { pos: [0, 1.6, 0] }));
  const ornaments = [];
  const rings = [{ y: 0.42, r: 0.52, n: 5 }, { y: 0.86, r: 0.38, n: 4 }, { y: 1.22, r: 0.25, n: 3 }];
  rings.forEach((rg, k) => {
    for (let j = 0; j < rg.n; j++) {
      const a = (j / rg.n) * Math.PI * 2 + k * 0.7;
      ornaments.push({ x: Math.sin(a) * rg.r, y: rg.y, z: Math.cos(a) * rg.r });
    }
  });
  const K = 0.5;
  return { body: scaled(merge(parts), K), ornaments: ornaments.map((o) => sc3(o, K)), star: sc3({ x: 0, y: 1.74, z: 0 }, K) };
}

// ---------------------------------------------------------------- 小さなもみの木
// 円錐 2 段（6 面）＋幹。高さ 0.70。三角形 40（幹と雪の帽子は底なし。余裕づくり）。
export function fir() {
  return merge([
    part(new THREE.CylinderGeometry(0.035, 0.045, 0.14, 5, 1, true), C.woodD, { pos: [0, 0.07, 0] }),
    part(cone(0.20, 0.36, 6), C.greenD, { pos: [0, 0.27, 0] }),
    part(cone(0.14, 0.34, 6), C.greenL, { pos: [0, 0.53, 0] }),
    part(new THREE.ConeGeometry(0.05, 0.1, 6, 1, true), C.snow, { pos: [0, 0.65, 0] })
  ]);
}

// 木の星の形（押し出し 5 角）。星の原点は星の中心。render が InstancedMesh に使う。
export function star() {
  const sh = new THREE.Shape();
  const ro = 0.1, ri = 0.045;
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? ro : ri, a = Math.PI / 2 + (k * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (k === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  const ex = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false });
  ex.translate(0, 0, -0.02);
  return part(ex, 0xffffff);
}

// ---------------------------------------------------------------- 街灯
// 細い柱＋電球（光る球は InstancedMesh なので位置だけ）。v96 の 0.75 倍（高さ 0.75）。
export function lamp() {
  const parts = [];
  parts.push(part(cyl(0.05, 0.065, 0.08, 8), C.iron, { pos: [0, 0.04, 0] }));
  parts.push(part(cyl(0.022, 0.028, 0.86, 8), C.iron, { pos: [0, 0.47, 0] }));
  parts.push(part(cyl(0.05, 0.035, 0.03, 8), C.lampTop, { pos: [0, 0.895, 0] }));
  parts.push(part(cone(0.09, 0.07, 8), C.lampTop, { pos: [0, 1.0, 0] }));
  parts.push(part(sphere(0.03, 8, 6), C.snow, { pos: [0, 1.04, 0], scale: [1, 0.5, 1] }));
  const K = 0.75;
  return { body: scaled(merge(parts), K), bulb: sc3({ x: 0, y: 0.95, z: 0, r: 0.06 }, K) };
}

// ---------------------------------------------------------------- 雪だるま
// v96 の 0.75 倍（高さ 0.55）・球の分割 8×6。ぼうしだけ別（原点＝つばの下。hatBase に置く）。
export function snowman() {
  const parts = [];
  parts.push(part(sphere(0.17, 8, 6), C.W, { pos: [0, 0.17, 0] }));
  parts.push(part(sphere(0.125, 8, 6), C.W, { pos: [0, 0.40, 0] }));
  parts.push(part(sphere(0.09, 8, 6), C.W, { pos: [0, 0.57, 0] }));
  for (const sx of [-1, 1]) parts.push(part(box(0.022, 0.022, 0.022), C.coal, { pos: [sx * 0.035, 0.595, 0.08] }));
  for (const y of [0.37, 0.43]) parts.push(part(box(0.022, 0.022, 0.022), C.coal, { pos: [0, y, 0.123] }));
  parts.push(part(cone(0.016, 0.07, 6), C.carrot, { pos: [0, 0.568, 0.115], rot: [Math.PI / 2, 0, 0] }));
  parts.push(part(cyl(0.092, 0.1, 0.04, 8), C.scarf, { pos: [0, 0.495, 0] }));
  parts.push(part(box(0.035, 0.1, 0.02), C.scarf, { pos: [0.05, 0.43, 0.085], rot: [0, 0, 0.1] }));
  for (const sx of [-1, 1]) parts.push(part(cyl(0.01, 0.01, 0.2, 4), C.woodD, { pos: [sx * 0.19, 0.44, 0], rot: [0, 0, -sx * 1.0] }));
  const K = 0.75;
  const hat = merge([
    part(cyl(0.1, 0.1, 0.016, 10), C.K, { pos: [0, 0.008, 0] }),
    part(cyl(0.06, 0.062, 0.1, 10), C.K, { pos: [0, 0.066, 0] }),
    part(cyl(0.063, 0.063, 0.02, 10), C.scarf, { pos: [0, 0.03, 0] })
  ]);
  return { body: scaled(merge(parts), K), hat: scaled(hat, K), hatBase: sc3({ x: 0, y: 0.63, z: 0 }, K) };
}

// ---------------------------------------------------------------- 人
// コート（円錐 8 面。i % 4 で 赤・青・緑・からし色）・頭（球 8×5）・毛糸のぼうし・マフラー・足 2 本。
// 高さ 0.28・足もと原点・前 +z。足は付け根（腰）が原点の別の形で、render が legPivot で前後に振る。
export function person(i) {
  const coat = [C.red, C.blue, C.grn, 0xd9a22b][((i % 4) + 4) % 4];
  const hatC = [C.W, C.scarf, C.yellowL, C.P][((i % 4) + 4) % 4];
  const body = merge([
    part(cone(0.075, 0.17, 8), coat, { pos: [0, 0.165, 0] }),
    part(cyl(0.05, 0.05, 0.025, 8), C.scarf, { pos: [0, 0.225, 0] }),
    part(sphere(0.042, 8, 5), 0xf3cdb0, { pos: [0, 0.24, 0.002] }),
    part(cone(0.046, 0.06, 8), hatC, { pos: [0, 0.263, 0], rot: [0.15, 0, 0] }),
    part(box(0.03, 0.02, 0.02), C.scarf, { pos: [0, 0.2, 0.062] })
  ]);
  const leg = (sx) => part(box(0.035, 0.09, 0.04), C.K, { pos: [0, -0.045, 0.004] });
  return {
    body,
    legL: leg(-1),
    legR: leg(1),
    legPivotL: { x: -0.028, y: 0.09, z: 0 },
    legPivotR: { x: 0.028, y: 0.09, z: 0 }
  };
}

// ---------------------------------------------------------------- 星（小さな丸い世界）の表面
// IcosahedronGeometry(R, 16)（4500 三角形。16 から減らした余裕づくり）を非 index に。頂点の色：雪／道の帯／広場／池。
// streets＝道（大円）の法線 [[x,y,z]…]、width＝帯の半幅（rad）、plazas＝広場の向き、plazaRad＝広場の半径（rad）、pond＝{ n, rad }。
export function planet(o) {
  o = o || {};
  const R = o.R || 6;
  const streets = o.streets || [], plazas = o.plazas || [];
  const width = o.width != null ? o.width : 0.07, plazaRad = o.plazaRad != null ? o.plazaRad : 0.2;
  const pond = o.pond || null;
  const height = typeof o.height === "function" ? o.height : null;
  let g = new THREE.IcosahedronGeometry(R, 16);
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute("uv");
  const pa0 = g.attributes.position.array;
  // 頂点 ＝ { x, y, z（球の向きを決める点）, fix（使わない。null）}
  const verts = [];
  const hOf = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return height ? height(x / l, y / l, z / l) : 0; };
  const dispOf = (v) => {
    if (v.fix) return v.fix;
    const l = Math.hypot(v.x, v.y, v.z) || 1, r = R + hOf(v.x, v.y, v.z);
    return [v.x / l * r, v.y / l * r, v.z / l * r];
  };
  if (height && o.refine) {
    // 山の所（3 頂点のどれかで h > 0）の三角形の辺を全部「分ける辺」にする。分けない側の三角形も、
    // 分ける辺をもつなら中点を頂点に足して 2〜3 つに分け、境目で頂点を共有する（T 字の割れ目なし）。
    const key = (a, b) => { const f = (v) => v.x.toFixed(4) + "," + v.y.toFixed(4) + "," + v.z.toFixed(4); const A = f(a), B = f(b); return A < B ? A + "|" + B : B + "|" + A; };
    const nt = pa0.length / 9, tris = [], split = new Set(), mids = new Map();
    for (let t = 0; t < nt; t++) {
      const V = [0, 1, 2].map((k) => ({ x: pa0[t * 9 + k * 3], y: pa0[t * 9 + k * 3 + 1], z: pa0[t * 9 + k * 3 + 2], fix: null }));
      tris.push(V);
      if (V.some((v) => hOf(v.x, v.y, v.z) > 0)) for (let k = 0; k < 3; k++) split.add(key(V[k], V[(k + 1) % 3]));
    }
    const mid = (a, b) => {
      const k = key(a, b);
      if (!split.has(k)) return null;
      let m = mids.get(k);
      if (!m) {
        m = { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z, fix: null };   // 中点は球へ写し、R＋h(中点) へ持ち上げる
        const l = Math.hypot(m.x, m.y, m.z) || 1; m.x *= R / l; m.y *= R / l; m.z *= R / l;
        mids.set(k, m);
      }
      return m;
    };
    for (const V of tris) {
      const M = [mid(V[0], V[1]), mid(V[1], V[2]), mid(V[2], V[0])];
      const cnt = M.filter(Boolean).length;
      if (cnt === 0) verts.push(V[0], V[1], V[2]);
      else if (cnt === 3) verts.push(V[0], M[0], M[2], M[0], V[1], M[1], M[2], M[1], V[2], M[0], M[1], M[2]);
      else {
        for (let k = 0; k < 3; k++) {
          const A = V[k], B = V[(k + 1) % 3], Cc = V[(k + 2) % 3], mAB = M[k], mBC = M[(k + 1) % 3], mCA = M[(k + 2) % 3];
          if (cnt === 1 && mAB) { verts.push(A, mAB, Cc, mAB, B, Cc); break; }
          if (cnt === 2 && mAB && mBC && !mCA) { verts.push(mAB, B, mBC, A, mAB, mBC, A, mBC, Cc); break; }
        }
      }
    }
  } else for (let i = 0; i < pa0.length; i += 3) verts.push({ x: pa0[i], y: pa0[i + 1], z: pa0[i + 2], fix: null });
  const n = verts.length;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const snow = new THREE.Color(C.snow), street = new THREE.Color(C.street), plaza = new THREE.Color(C.plaza), pondC = new THREE.Color(C.pond);
  const tmp = new THREE.Color();
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const sn = streets.map((s) => { const l = Math.hypot(s[0], s[1], s[2]) || 1; return [s[0] / l, s[1] / l, s[2] / l]; });
  const pl = plazas.map((s) => { const l = Math.hypot(s[0], s[1], s[2]) || 1; return [s[0] / l, s[1] / l, s[2] / l]; });
  let pn = null;
  if (pond && pond.n) { const l = Math.hypot(pond.n[0], pond.n[1], pond.n[2]) || 1; pn = [pond.n[0] / l, pond.n[1] / l, pond.n[2] / l]; }
  // 表面の位置 P(d) ＝ (R + h(d))·d
  const surf = (x, y, z, out) => {
    const l = Math.hypot(x, y, z) || 1, ux = x / l, uy = y / l, uz = z / l, r = R + height(ux, uy, uz);
    out[0] = ux * r; out[1] = uy * r; out[2] = uz * r;
  };
  const EPS = 0.002, P1 = [0, 0, 0], P2 = [0, 0, 0], P3 = [0, 0, 0], P4 = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const vt = verts[v], x = vt.x, y = vt.y, z = vt.z;
    const l = Math.hypot(x, y, z) || 1;
    const ux = x / l, uy = y / l, uz = z / l;
    let nx = ux, ny = uy, nz = uz, hh = 0;
    if (height) {
      hh = height(ux, uy, uz);
      if (hh > 0 || o.refine) {
        // 表面にそった ±0.002 u の差分で法線（山の無い所は球と同じ向き）
        const ax = Math.abs(ux) < 0.9 ? 1 : 0, ay = ax ? 0 : 1;
        let t1x = ay * uz - 0 * uy, t1y = 0 * ux - ax * uz, t1z = ax * uy - ay * ux; // a × u
        const tl = Math.hypot(t1x, t1y, t1z) || 1; t1x /= tl; t1y /= tl; t1z /= tl;
        const t2x = uy * t1z - uz * t1y, t2y = uz * t1x - ux * t1z, t2z = ux * t1y - uy * t1x;
        const e = EPS / (R + hh);
        surf(ux + t1x * e, uy + t1y * e, uz + t1z * e, P1); surf(ux - t1x * e, uy - t1y * e, uz - t1z * e, P2);
        surf(ux + t2x * e, uy + t2y * e, uz + t2z * e, P3); surf(ux - t2x * e, uy - t2y * e, uz - t2z * e, P4);
        const d1x = P1[0] - P2[0], d1y = P1[1] - P2[1], d1z = P1[2] - P2[2];
        const d2x = P3[0] - P4[0], d2y = P3[1] - P4[1], d2z = P3[2] - P4[2];
        let cx = d1y * d2z - d1z * d2y, cy = d1z * d2x - d1x * d2z, cz = d1x * d2y - d1y * d2x;
        if (cx * ux + cy * uy + cz * uz < 0) { cx = -cx; cy = -cy; cz = -cz; }
        const cl = Math.hypot(cx, cy, cz);
        if (cl > 0) { nx = cx / cl; ny = cy / cl; nz = cz / cl; }
      }
    }
    if (vt.fix) { pos[v * 3] = vt.fix[0]; pos[v * 3 + 1] = vt.fix[1]; pos[v * 3 + 2] = vt.fix[2]; }
    else { pos[v * 3] = ux * (R + hh); pos[v * 3 + 1] = uy * (R + hh); pos[v * 3 + 2] = uz * (R + hh); }
    nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    tmp.copy(snow);
    let sw = 0;
    for (const s of sn) {
      const d = Math.abs(Math.asin(Math.max(-1, Math.min(1, ux * s[0] + uy * s[1] + uz * s[2]))));
      sw = Math.max(sw, 1 - sm(width * 0.8, width * 1.5, d));
    }
    if (sw > 0) tmp.lerp(street, sw);
    let pw = 0;
    for (const p of pl) {
      const d = Math.acos(Math.max(-1, Math.min(1, ux * p[0] + uy * p[1] + uz * p[2])));
      pw = Math.max(pw, 1 - sm(plazaRad * 0.9, plazaRad * 1.15, d));
    }
    if (pw > 0) tmp.lerp(plaza, pw);
    if (pn) {
      const d = Math.acos(Math.max(-1, Math.min(1, ux * pn[0] + uy * pn[1] + uz * pn[2])));
      const w = 1 - sm(pond.rad * 0.8, pond.rad * 1.0, d);
      if (w > 0) tmp.lerp(pondC, w);
    }
    col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b;
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// ---------------------------------------------------------------- 夜空の星
// 全方向（球の上に一様）・半径 20〜24。x, y, z の並び。いつも同じ並び。
export function sky(n) {
  n = n || 220;
  const out = new Float32Array(n * 3);
  let s = 12345;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const y = rnd() * 2 - 1;
    const rr = Math.sqrt(Math.max(0, 1 - y * y));
    const R = 20 + rnd() * 4;
    out[i * 3] = Math.sin(a) * rr * R;
    out[i * 3 + 1] = y * R;
    out[i * 3 + 2] = Math.cos(a) * rr * R;
  }
  return out;
}
