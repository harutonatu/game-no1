// あまいものあつめ：1〜250 面の「目印の表」を作る台本（計画書 docs/plans/amai-more3.md §3.1 の 1・関門 G0）
//   v89 の games/amai/logic.js と pictures-a〜f.js を Node で読み、面ごとに
//   絵の id・段・paramsFor の値・picSig・絵の地図の FNV・createLevel の盤と答えの FNV（ふつう・ちょうせん）を JSON に書き出す。
//   あわせて 251〜350 面にいる人の保存の見本（255・299・320・349 面）の盤の FNV も書く（計画書 §3.2）。
//   乱数・時計を使わない（決定的）。使い方：node tests/ref/make-amai-ref.mjs [出力先（省略時 tests/ref/amai-1-250-v89.json）] [--levels 58,102,...] [--out 出力先]
//   --levels を付けると、その面だけの表（見本 4 つは無し。version は v93）を作る。ぽつんを直した 6 面の表は：
//   node tests/ref/make-amai-ref.mjs --levels 58,102,117,126,176,188 --out tests/ref/amai-calm6-v93.json（絵を書き出したあとに流す）
//   ※ 絵のファイルを増やしたあとに流すと目印が変わりうるので、表は v89 のまま作り直さない（AL29 が比べる物差し）。
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const logicFile = path.join(root, 'games/amai/logic.js');
const L = createRequire(logicFile)(logicFile);
const P = globalThis.AmaiPictures;
if (!P) throw new Error('AmaiPictures が無い（絵のファイルが読めていない）');

function fnv(str) {
  let h = 0x811c9dc5;
  const b = Buffer.from(str, 'utf8');
  for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return (h >>> 0).toString(16).padStart(8, '0');
}
const J = (x) => JSON.stringify(x);

function rawOf(id) {
  const d = typeof P.byId === 'function' ? P.byId(id) : P.byId[id];
  return d || null;
}
function mapFnv(id) {
  const d = rawOf(id);
  if (!d) return null;
  return fnv(J([d.id, d.name, d.season, d.map]));
}
function boardFnv(r) {
  const s = r.state;
  const board = { W: s.W, H: s.H, cells: s.cells, cols: s.cols, slots: s.slots, total: s.total, left: s.left, level: s.level, picture: s.picture, mirror: s.mirror, repeat: s.repeat };
  return { board: fnv(J(board)), solution: fnv(J(r.info.solution)), boxes: s.cols.reduce((a, c) => a + c.length, 0), sugar: s.total, solLen: r.info.solution.length, fallback: !!r.info.fallback };
}
function make(level, pick, challenge) {
  try {
    return boardFnv(L.createLevel(level, pick, challenge ? { challenge: true } : undefined));
  } catch (e) { return { error: String(e && e.message || e) }; }
}

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const onlyArg = flag('--levels');
const only = onlyArg ? onlyArg.split(',').map((x) => parseInt(x, 10)) : null;
if (only && only.some((n) => !Number.isInteger(n) || n < 1 || n > 250)) throw new Error('--levels は 1〜250 の面の番号をカンマで区切る');
const outArg = flag('--out');
if (only && !outArg) throw new Error('--levels のときは --out が要る（v89 の表を上書きしないため）');
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')))[0] || null;

const ORDER = L.PICTURE_ORDER;
const BASE = 250;
const levels = [];
for (let lv = 1; lv <= BASE; lv++) {
  if (only && !only.includes(lv)) continue;
  const pick = L.pickPicture(lv, null);
  const params = L.paramsFor(lv, pick);
  const e = {
    level: lv,
    id: pick.id,
    tier: ORDER[lv - 1].tier,
    pick: { id: pick.id, mirror: pick.mirror, repeat: pick.repeat },
    params,
    picSig: L.pictureSig(pick),
    mapFnv: mapFnv(pick.id),
    normal: make(lv, pick, false),
  };
  // ちょうせんは 3〜BASE_PICTURES 面で、反転でもくり返しでもない絵だけ（約束 §2.9）
  e.challenge = lv >= 3 ? make(lv, pick, true) : null;
  levels.push(e);
}

// 251〜350 面にいる人の保存の見本（計画書 §3.2）。ずかんの形 { got: { id: 回数 } } を決まった形で作り、pickPicture が選ぶ絵を保存の pick とする
const allIds = ORDER.map((o) => o.id);
const bookAll = (f) => { const got = {}; allIds.forEach((id, i) => { got[id] = f(i); }); return { got }; };
const samples = [];
function addSample(name, level, book) {
  const pk = L.pickPicture(level, book);
  const pick = { id: pk.id, mirror: pk.mirror, repeat: pk.repeat };
  samples.push({
    name, level, pick,
    bookRule: name,
    params: L.paramsFor(level, pick),
    picSig: L.pictureSig(pick),
    mapFnv: mapFnv(pick.id),
    normal: make(level, pick, false),
    challenge: make(level, pick, true),
  });
}
if (!only) {
addSample('255-repeat-all1', 255, bookAll(() => 1));                 // 全部 1 回 → 9 枚目の反転くり返し
addSample('299-fresh-one-missing', 299, bookAll((i) => (i === 120 ? 0 : 1)));   // 121 枚目だけ 0 回 → 反転なしで先に出る絵
addSample('320-repeat-mixed', 320, bookAll((i) => (i % 3) + 1));     // 回数がまばら → 一番少ない絵のうち先頭
addSample('349-repeat-late', 349, bookAll((i) => (i < 200 ? 3 : 2))); // 後ろの絵が少ない → 201 枚目以降のくり返し
}

const out = only ? {
  note: 'ぽつんを直した 6 面（' + only.join('・') + '）の v93 の目印の表（計画書 docs/plans/amai-calm.md）。AL29 が v89 の表のかわりに比べる。作り直さない。台本：tests/ref/make-amai-ref.mjs --levels',
  version: 'v93',
  count: levels.length,
  pictureCount: ORDER.length,
  levels,
  samples: [],
} : {
  note: 'v89 の master で作った 1〜250 面の目印の表（計画書 docs/plans/amai-more3.md §3.1）。作り直さない。台本：tests/ref/make-amai-ref.mjs',
  version: 'v89',
  count: levels.length,
  pictureCount: ORDER.length,
  levels,
  samples,
};
const dest = (outArg || positional) ? path.resolve(outArg || positional) : path.join(here, 'amai-1-250-v89.json');
fs.writeFileSync(dest, J(out) + '\n');
console.log(`wrote ${dest}: ${levels.length} levels, ${samples.length} samples`);
