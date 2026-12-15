// models.js（ひよこの スノードーム）部品の形。外部のモデルは使わず、球・円錐・箱・円柱の組み立て。
// 約束：docs/snowglobe-contract.md §4.3。BufferGeometry は position・normal・color の 3 つだけ・index なし。
// 向き：前＝+z、y が上。単位は logic.js の SCENE（§3.5）と同じ u。
// 物の原点は足もと（y=0）。ただし ground() だけはドームの中心が原点（地面 y ≈ −1.6）。
import * as THREE from "./vendor/three.module.min.js";

// ---- 色（あまいものあつめの ひよこ：Y #F2D13A・O #F28C28・P #F29BC2・K #2B2B33） ----
const C = {
  Y: 0xf2d13a, Yd: 0xd9b52a, O: 0xf28c28, P: 0xf29bc2, K: 0x2b2b33,
  W: 0xf4f8ff, snow: 0xeef4fc, wall: 0xf3e3c3, wood: 0x8a5a33, woodD: 0x5e3b20,
  glass: 0x3a4a6e, green: 0x2f7a4a, greenD: 0x266440, greenL: 0x3c8f58,
  red: 0xc8483f, blue: 0x4a74b8, grn: 0x4e9a58, stone: 0x9a8f86, coal: 0x24242c,
  carrot: 0xee7a1c, scarf: 0xd6453d, iron: 0x3c4150, lampTop: 0x2f3442,
  base: 0x7b4b2a, baseBand: 0xd9b45a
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

// ---------------------------------------------------------------- ひよこ
// 足もと＝原点・前＝+z。はね 2 枚は別の形（付け根が原点。pivotL/pivotR に付け根の位置）。
export function chick() {
  const parts = [];
  // 体：半径 0.15・y 0.95 倍
  parts.push(part(sphere(0.15, 16, 12), C.Y, { pos: [0, 0.15, 0], scale: [1, 0.95, 1] }));
  // 頭
  parts.push(part(sphere(0.11, 16, 12), C.Y, { pos: [0, 0.30, 0.05] }));
  // 頭の毛 3 本（少しずつ傾けて）
  const tuft = [[-0.03, -0.35, 0.02], [0.0, 0.0, 0.0], [0.03, 0.35, -0.02]];
  for (const t of tuft) {
    parts.push(part(cone(0.02, 0.06, 6), C.Y, { pos: [t[0] * 0.8, 0.41, 0.05 + t[2]], rot: [t[2] * 5, 0, -t[1]] }));
  }
  // くちばし（前向き。円錐の先を +z へ）
  parts.push(part(cone(0.03, 0.06, 6), C.O, { pos: [0, 0.29, 0.16], rot: [Math.PI / 2, 0, 0] }));
  // 目
  for (const sx of [-1, 1]) {
    parts.push(part(sphere(0.018, 8, 6), C.K, { pos: [sx * 0.05, 0.33, 0.14] }));
    // ほっぺ（平たく）
    parts.push(part(sphere(0.025, 8, 6), C.P, { pos: [sx * 0.08, 0.28, 0.11], scale: [1, 0.8, 0.5] }));
    // 足
    parts.push(part(box(0.04, 0.02, 0.06), C.O, { pos: [sx * 0.05, 0.01, 0.03] }));
  }
  // しっぽ（後ろ上向き）
  parts.push(part(cone(0.04, 0.07, 6), C.Y, { pos: [0, 0.2, -0.2], rot: [-(Math.PI / 2 - 0.5), 0, 0] }));

  // はね：付け根が原点。外側へ少しずらした平たい球
  const wing = (sx) => part(sphere(0.09, 10, 8), C.Yd, { pos: [sx * 0.015, -0.02, 0], scale: [0.3, 0.9, 1.0] });
  return {
    body: merge(parts),
    wingL: wing(-1),
    wingR: wing(1),
    pivotL: { x: -0.14, y: 0.17, z: -0.01 },
    pivotR: { x: 0.14, y: 0.17, z: -0.01 }
  };
}

// ---------------------------------------------------------------- 家
// i＝0・1・2：屋根が 赤・青・緑。原点＝足もとの中心・前＝+z。窓の灯り（InstancedMesh）の位置は geometry.userData.windows。
const HOUSES = [
  { roof: C.red, w: 0.62, h: 0.42, d: 0.48, rh: 0.36, chim: -0.2 },
  { roof: C.blue, w: 0.55, h: 0.50, d: 0.46, rh: 0.40, chim: 0.17 },
  { roof: C.grn, w: 0.66, h: 0.40, d: 0.50, rh: 0.34, chim: 0.2 }
];
export function house(i) {
  const H = HOUSES[((i % 3) + 3) % 3];
  const { w, h, d, rh } = H;
  const parts = [];
  parts.push(part(box(w, h, d), C.wall, { pos: [0, h / 2, 0] }));
  // 屋根（三角柱）と、屋根の雪
  parts.push(prism(d + 0.14, rh, w + 0.12, H.roof, [0, h, 0]));
  parts.push(prism((d + 0.14) * 0.3, rh * 0.3, w + 0.16, C.snow, [0, h + rh * 0.7 + 0.012, 0]));
  // えんとつ
  parts.push(part(box(0.09, 0.2, 0.09), C.stone, { pos: [H.chim, h + rh * 0.62, -0.06] }));
  parts.push(part(box(0.1, 0.025, 0.1), C.snow, { pos: [H.chim, h + rh * 0.62 + 0.11, -0.06] }));
  // ドア（正面の真ん中）
  parts.push(part(box(0.11, 0.22, 0.02), C.woodD, { pos: [0, 0.11, d / 2 + 0.005] }));
  // 窓：暗い枠＋あとで灯りが前に重なる
  const wx = w * 0.3, wy = h * 0.58, ws = 0.1;
  const windows = [];
  for (const sx of [-1, 1]) {
    parts.push(part(box(ws + 0.025, ws + 0.025, 0.02), C.woodD, { pos: [sx * wx, wy, d / 2 + 0.003] }));
    parts.push(part(box(ws, ws, 0.02), C.glass, { pos: [sx * wx, wy, d / 2 + 0.008] }));
    windows.push({ x: sx * wx, y: wy, z: d / 2 + 0.02, size: ws });
  }
  // 横の窓（1 つ）
  parts.push(part(box(0.02, ws + 0.025, ws + 0.025), C.woodD, { pos: [w / 2 + 0.003, wy, 0] }));
  parts.push(part(box(0.02, ws, ws), C.glass, { pos: [w / 2 + 0.008, wy, 0] }));
  windows.push({ x: w / 2 + 0.02, y: wy, z: 0, size: ws, side: true });
  const g = merge(parts);
  g.userData.windows = windows;
  g.userData.height = h + rh;
  return g;
}

// ---------------------------------------------------------------- もみの木
// 円錐 3 段＋幹。高さ 約 1.8（星を入れて）。飾りの球と星は光る（InstancedMesh）ので位置だけ返す。
export function tree() {
  const parts = [];
  parts.push(part(cyl(0.08, 0.1, 0.3, 6), C.woodD, { pos: [0, 0.15, 0] }));
  parts.push(part(cone(0.58, 0.72, 8), C.greenD, { pos: [0, 0.58, 0] }));
  parts.push(part(cone(0.44, 0.66, 8), C.green, { pos: [0, 1.0, 0] }));
  parts.push(part(cone(0.3, 0.6, 8), C.greenL, { pos: [0, 1.36, 0] }));
  // 雪のふち（段の縁に ちょっと）
  parts.push(part(cone(0.115, 0.19, 8), C.snow, { pos: [0, 1.6, 0] }));
  const ornaments = [];
  const rings = [{ y: 0.42, r: 0.52, n: 5 }, { y: 0.86, r: 0.38, n: 4 }, { y: 1.22, r: 0.25, n: 3 }];
  rings.forEach((rg, k) => {
    for (let j = 0; j < rg.n; j++) {
      const a = (j / rg.n) * Math.PI * 2 + k * 0.7;
      ornaments.push({ x: Math.sin(a) * rg.r, y: rg.y, z: Math.cos(a) * rg.r });
    }
  });
  return { body: merge(parts), ornaments, star: { x: 0, y: 1.74, z: 0 } };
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
// 細い柱＋電球（光る球は InstancedMesh なので位置だけ）。高さ 1.0。
export function lamp() {
  const parts = [];
  parts.push(part(cyl(0.05, 0.065, 0.08, 8), C.iron, { pos: [0, 0.04, 0] }));
  parts.push(part(cyl(0.022, 0.028, 0.86, 8), C.iron, { pos: [0, 0.47, 0] }));
  // ランタンの枠（下の台・上のかさ）
  parts.push(part(cyl(0.05, 0.035, 0.03, 8), C.lampTop, { pos: [0, 0.895, 0] }));
  parts.push(part(cone(0.09, 0.07, 8), C.lampTop, { pos: [0, 1.0, 0] }));
  parts.push(part(sphere(0.03, 8, 6), C.snow, { pos: [0, 1.04, 0], scale: [1, 0.5, 1] }));
  return { body: merge(parts), bulb: { x: 0, y: 0.95, z: 0, r: 0.06 } };
}

// ---------------------------------------------------------------- 雪だるま
// 体：球 3 つ・炭の目・にんじんの鼻・マフラー・腕。ぼうしだけ別（原点＝ぼうしの下。hatBase に置いて持ち上げる）。高さ 約 0.72。
export function snowman() {
  const parts = [];
  parts.push(part(sphere(0.17, 12, 9), C.W, { pos: [0, 0.17, 0] }));
  parts.push(part(sphere(0.125, 12, 9), C.W, { pos: [0, 0.40, 0] }));
  parts.push(part(sphere(0.09, 12, 9), C.W, { pos: [0, 0.57, 0] }));
  // 目・口の炭
  for (const sx of [-1, 1]) parts.push(part(sphere(0.012, 6, 5), C.coal, { pos: [sx * 0.035, 0.595, 0.08] }));
  // ボタン
  for (const y of [0.37, 0.43]) parts.push(part(sphere(0.012, 6, 5), C.coal, { pos: [0, y, 0.123] }));
  // にんじんの鼻（前向き）
  parts.push(part(cone(0.016, 0.07, 6), C.carrot, { pos: [0, 0.568, 0.115], rot: [Math.PI / 2, 0, 0] }));
  // マフラー（つぶした輪）と 垂れ
  parts.push(part(new THREE.TorusGeometry(0.085, 0.02, 6, 12), C.scarf, { pos: [0, 0.495, 0], rot: [Math.PI / 2, 0, 0] }));
  parts.push(part(box(0.035, 0.1, 0.02), C.scarf, { pos: [0.05, 0.43, 0.085], rot: [0, 0, 0.1] }));
  // 腕（細い棒）
  for (const sx of [-1, 1]) parts.push(part(cyl(0.01, 0.01, 0.2, 5), C.woodD, { pos: [sx * 0.19, 0.44, 0], rot: [0, 0, -sx * 1.0] }));
  // ぼうし：原点が つばの下
  const hat = merge([
    part(cyl(0.1, 0.1, 0.016, 10), C.K, { pos: [0, 0.008, 0] }),
    part(cyl(0.06, 0.062, 0.1, 10), C.K, { pos: [0, 0.066, 0] }),
    part(cyl(0.063, 0.063, 0.02, 10), C.scarf, { pos: [0, 0.03, 0] })
  ]);
  return { body: merge(parts), hat, hatBase: { x: 0, y: 0.63, z: 0 } };
}

// ---------------------------------------------------------------- 地面（ドームの台と雪の地面）
// ドームの中心が原点。雪の地面は y = −1.6 ＋ 0.08·cos(0.9x)·cos(0.9z)（logic.js の GROUND と同じ）、半径 3.67。
function groundY(x, z) { return -1.6 + 0.08 * Math.cos(0.9 * x) * Math.cos(0.9 * z); }
export function ground() {
  const R = 3.67, rings = 14, seg = 48;
  const pos = [], col = [];
  const snow = new THREE.Color(C.snow), edge = new THREE.Color(0xd5e2f2);
  const tmp = new THREE.Color();
  const vert = (r, a) => {
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    return [x, groundY(x, z), z, r];
  };
  const push = (v) => {
    pos.push(v[0], v[1], v[2]);
    // ふちほど少し青く（雪の陰）
    tmp.copy(snow).lerp(edge, Math.pow(v[3] / R, 3));
    col.push(tmp.r, tmp.g, tmp.b);
  };
  for (let i = 0; i < rings; i++) {
    const r0 = (i / rings) * R, r1 = ((i + 1) / rings) * R;
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      const A = vert(r0, a0), B = vert(r0, a1), Cc = vert(r1, a0), D = vert(r1, a1);
      if (i === 0) { push(A); push(Cc); push(D); } // 中心は 1 点（上向き）
      else { push(A); push(Cc); push(D); push(A); push(D); push(B); }
    }
  }
  const snowG = new THREE.BufferGeometry();
  snowG.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  snowG.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  snowG.computeVertexNormals();
  // 巻き順が 下向きなら 反転（上向きにそろえる）
  const n = snowG.attributes.normal;
  if (n.getY(0) < 0) {
    const p = snowG.attributes.position.array;
    for (let k = 0; k < p.length; k += 9) {
      for (let t = 0; t < 3; t++) { const tmpv = p[k + 3 + t]; p[k + 3 + t] = p[k + 6 + t]; p[k + 6 + t] = tmpv; }
      const c = snowG.attributes.color.array;
      for (let t = 0; t < 3; t++) { const tmpv = c[k + 3 + t]; c[k + 3 + t] = c[k + 6 + t]; c[k + 6 + t] = tmpv; }
    }
    snowG.computeVertexNormals();
  }
  // 台：雪の地面の外側（輪）と、木の台座、金のおび
  const baseTop = -1.7; // 雪の地面のいちばん低い所（−1.68）より下
  const ringG = new THREE.RingGeometry(R - 0.02, 4.05, 48, 1);
  ringG.rotateX(-Math.PI / 2);
  const parts = [
    snowG,
    part(ringG, C.base, { pos: [0, baseTop, 0] }),
    part(cyl(4.05, 4.2, 0.55, 48), C.base, { pos: [0, baseTop - 0.275, 0] }),
    part(cyl(4.08, 4.08, 0.06, 48), C.baseBand, { pos: [0, baseTop - 0.1, 0] }),
    part(cyl(4.25, 4.35, 0.12, 48), C.woodD, { pos: [0, baseTop - 0.61, 0] })
  ];
  return merge(parts);
}

// ---------------------------------------------------------------- 夜空の星
// ドームの外の遠い星の位置（x, y, z の並び）。半径 8〜10（far=12 の内）。いつも同じ並び。
export function sky(n) {
  n = n || 140;
  const out = new Float32Array(n * 3);
  let s = 12345;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const y = -0.15 + rnd() * 1.15; // 上の方を多く（下は台で隠れる）
    const rr = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    const R = 8 + rnd() * 2;
    out[i * 3] = Math.sin(a) * rr * R;
    out[i * 3 + 1] = y * R;
    out[i * 3 + 2] = Math.cos(a) * rr * R;
  }
  return out;
}
