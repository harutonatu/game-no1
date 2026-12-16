// models.js（ペンギンの スノードーム）部品の形。外部のモデルは使わず、球・円錐・箱・円柱の組み立て。
// 約束：docs/snowglobe-contract.md §4.4（第 3 版）。BufferGeometry は position・normal・color の 3 つだけ・index なし。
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
  const BK = 0x34466e, EY = 0x1d2330, WH = 0xf4f6fb, OR = 0xf39a2b, GR = 0x5a6070;
  const recolor = (g, fn) => {
    const p = g.attributes.position, c = g.attributes.color;
    for (let v = 0; v < p.count; v++) {
      const hex = fn(p.getX(v), p.getY(v), p.getZ(v), v);
      if (hex != null) { _c.setHex(hex); c.setXYZ(v, _c.r, _c.g, _c.b); }
    }
  };
  // 体：のびた楕円の球。お腹（y < 0.10）とほおは白
  const body = part(sphere(1, 12, 8), BK, { pos: [0, 0.11, 0], scale: [0.12, 0.11, 0.2] });
  recolor(body, (x, y, z) => (y < 0.10 || (z > 0.10 && Math.abs(x) > 0.04 && y > 0.10 && y < 0.17)) ? WH : null);
  const parts = [body];
  // 頭（前の上）
  const head = part(sphere(0.075, 8, 6), BK, { pos: [0, 0.14, 0.12] });
  recolor(head, (x, y, z) => (z > 0.145 && Math.abs(x) > 0.045 && y < 0.15) ? WH : null);
  parts.push(head);
  // 頭の上の白い目の斑点（後ろからも見える。小さな 2 つ）
  for (const sx of [-1, 1]) parts.push(part(sphere(0.012, 4, 3), WH, { pos: [sx * 0.05, 0.18, 0.09] }));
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
    return o;
  };
  return {
    body: merge(parts),
    flipL: flip(1),
    flipR: flip(-1),
    flipPivotL: { x: 0.11, y: 0.12, z: 0.06 },
    flipPivotR: { x: -0.11, y: 0.12, z: 0.06 }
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
  parts.push(part(box(0.09, 0.2, 0.09), C.stone, { pos: [H.chim, h + rh * 0.62, -0.06] }));
  parts.push(part(box(0.1, 0.025, 0.1), C.snow, { pos: [H.chim, h + rh * 0.62 + 0.11, -0.06] }));
  parts.push(part(box(0.11, 0.22, 0.02), C.woodD, { pos: [0, 0.11, d / 2 + 0.005] }));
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
  g.userData.height = (h + rh) * K;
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
  let g = new THREE.IcosahedronGeometry(R, 14);
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute("uv");
  const pa = g.attributes.position.array;
  const n = g.attributes.position.count;
  const nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const snow = new THREE.Color(C.snow), street = new THREE.Color(C.street), plaza = new THREE.Color(C.plaza), pondC = new THREE.Color(C.pond);
  const tmp = new THREE.Color();
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const sn = streets.map((s) => { const l = Math.hypot(s[0], s[1], s[2]) || 1; return [s[0] / l, s[1] / l, s[2] / l]; });
  const pl = plazas.map((s) => { const l = Math.hypot(s[0], s[1], s[2]) || 1; return [s[0] / l, s[1] / l, s[2] / l]; });
  let pn = null;
  if (pond && pond.n) { const l = Math.hypot(pond.n[0], pond.n[1], pond.n[2]) || 1; pn = [pond.n[0] / l, pond.n[1] / l, pond.n[2] / l]; }
  for (let v = 0; v < n; v++) {
    const x = pa[v * 3], y = pa[v * 3 + 1], z = pa[v * 3 + 2];
    const l = Math.hypot(x, y, z) || 1;
    const ux = x / l, uy = y / l, uz = z / l;
    nor[v * 3] = ux; nor[v * 3 + 1] = uy; nor[v * 3 + 2] = uz;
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
