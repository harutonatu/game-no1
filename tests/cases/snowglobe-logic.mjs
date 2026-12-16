// GL: ペンギンの スノードーム「おおきな ほし」の計算ロジック（Node で games/snowglobe/logic.js を直接読む。ブラウザ不要）
//   約束 docs/snowglobe-contract.md（第 3 版）§3・§4.2・§8.1。コードの中の chick は主役のペンギン。
//   無いときに合格にしない：logic.js が無い・SnowLogic を公開していなければ例外で不合格にする。
//   空振りにしない：境界（GL6）は物の上を実際に通った回数も確かめる。
//   単体でも流せる：node tests/cases/snowglobe-logic.mjs [ID...]
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

function load(root) {
  const f = path.join(root, 'games/snowglobe/logic.js');
  if (!fs.existsSync(f)) throw new Error('games/snowglobe/logic.js が無い（ロジックのテストができない）');
  const L = createRequire(f)(f);
  if (!L || typeof L.create !== 'function' || typeof L.step !== 'function' || typeof L.camera !== 'function') throw new Error('logic.js が SnowLogic を module.exports していない');
  return L;
}
const J = (x) => JSON.stringify(x);
const DEG = Math.PI / 180;
const near = (a, b, eps) => Math.abs(a - b) <= eps;
// 状態をまるごと比べられる形に（型つき配列は配列に）
const snap = (s) => J(s, (k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v));
// 状態の中の数が全部有限か（型つき配列も見る）。有限でない所の名前を返す
function badNums(o, p = '', out = []) {
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(p); return out; }
  if (ArrayBuffer.isView(o)) { for (let i = 0; i < o.length; i++) if (!Number.isFinite(o[i])) { out.push(p + '[' + i + ']'); break; } return out; }
  if (o && typeof o === 'object') for (const k of Object.keys(o)) badNums(o[k], p + '.' + k, out);
  return out;
}
// テストの中の決まった乱数（ロジックの乱数とは別）
function lcg(seed) { let a = seed >>> 0 || 1; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; }
// sec 秒ぶん dt ごとに回し、出来事を集める。inp は入力か (s, i) => 入力。each は毎回呼ぶ
function run(L, s, sec, inp = {}, dt = 1 / 60, each = null) {
  const evs = [];
  const n = Math.round(sec / dt);
  for (let i = 0; i < n; i++) {
    const e = L.step(s, typeof inp === 'function' ? inp(s, i) : inp, dt);
    for (const x of e) evs.push({ ...x, at: s.t });
    if (each) each(s, i, e);
  }
  return evs;
}
const ofType = (evs, t) => evs.filter((e) => e.type === t);
// ベクトルの小道具
const len = (x, y, z) => Math.hypot(x, y, z);
const unit = (v) => { const l = len(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))));
const U = (c) => [c.ux, c.uy, c.uz];
const F = (c) => [c.fx, c.fy, c.fz];
const nOf = (o) => [o.nx, o.ny, o.nz];
const sd = (L, a, b) => L.CONST.R_P * ang(a, b);   // 表面の距離
const goalV = (s) => [s.goal.x, s.goal.y, s.goal.z];
// でたらめな向き（テストの乱数）
const randDir = (r) => { const z = r() * 2 - 1, p = r() * 2 * Math.PI, q = Math.sqrt(1 - z * z); return [q * Math.cos(p), z, q * Math.sin(p)]; };
// ペンギンを その場に止めておく（毎回 q を戻す。stepLights は 1 刻みぶんだけ進んだ所で測る）
const holdAt = (s) => { const Q = Float64Array.from(s.chick.q); return (q) => { q.chick.q.set(Q); return {}; }; };
const tapIn = (p) => ({ tap: true, tx: p[0], ty: p[1], tz: p[2] });
// §3.10.3 の式（ゆれなし）をテストの側で計算する：{ P, v, up }
function camRef(L, s) {
  const C = L.CONST, m = s.cam;
  const ra = C.R_P + m.alt, k = m.back / ra, rc = C.R_P + m.alt + m.up, ck = Math.cos(k), sk = Math.sin(k);
  const Uc = [ck * m.Ux - sk * m.Fx, ck * m.Uy - sk * m.Fy, ck * m.Uz - sk * m.Fz];
  const Fh = [sk * m.Ux + ck * m.Fx, sk * m.Uy + ck * m.Fy, sk * m.Uz + ck * m.Fz];
  const cp = Math.cos(m.pitch), sp = Math.sin(m.pitch);
  return { P: Uc.map((x) => rc * x), v: [0, 1, 2].map((i) => cp * Fh[i] - sp * Uc[i]), up: [0, 1, 2].map((i) => sp * Fh[i] + cp * Uc[i]) };
}
const swimOf = (c) => c.swA * Math.sin(c.sw);

export const tests = [
  {
    id: 'GL1', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：API 11 個と状態の形（§4.2・v 3）・決定的（同じ種と入力で state が全部同じ・dt の分け方で同じ・ちがう種でちがう雪）・Math.random を呼ばない',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const names = ['CONST', 'WORLD', 'SCENE', 'camera', 'create', 'loadHelp', 'personPos', 'placeChick', 'raySphere', 'setSnowCount', 'step'];
      check('公開する物が §4.2 の 11 個だけ・凍っている・WORLD.items === SCENE', Object.keys(L).sort().join() === names.slice().sort().join() && Object.isFrozen(L) && Object.isFrozen(L.CONST) && Object.isFrozen(L.WORLD) && Object.isFrozen(L.SCENE) && L.SCENE.every(Object.isFrozen) && L.WORLD.items === L.SCENE && Object.isFrozen(L.WORLD.streets[0].n) && Object.isFrozen(L.WORLD.people0[0]) && Object.isFrozen(L.WORLD.villages[0].n), Object.keys(L));
      const s = L.create(1, {});
      const keys = (o) => Object.keys(o).sort().join(',');
      check('state の形が §4.2 のとおり（v:3・chick に sw swA swT pitch glideT glideNext・cam に alt back up pitch・d と beta は無い・人 18）',
        s.v === 3 && keys(s) === 'acc,calm,cam,chick,goal,lights,mode,people,recent,rng,shakeT,snow,t,v,wobT,wph1,wph2' &&
        keys(s.goal) === 'k,t,x,y,z' && s.recent instanceof Int16Array && s.recent.length === 4 &&
        keys(s.chick) === 'alt,altBase,fx,fy,fz,glideNext,glideT,hopT,ph,pitch,q,speed,sw,swA,swT,tiltT,ux,uy,uz,x,y,yawRate,z' && s.chick.q instanceof Float64Array && s.chick.q.length === 4 &&
        keys(s.cam) === 'Fx,Fy,Fz,Ux,Uy,Uz,alt,back,pitch,shakeT,up' && !('d' in s.cam) && !('beta' in s.cam) &&
        s.snow.pos instanceof Float32Array && s.snow.vel instanceof Float32Array && s.snow.rest instanceof Float32Array && s.snow.pos.length === 3 * s.snow.n && s.snow.rest.length === s.snow.n &&
        s.lights.length === L.SCENE.length && s.lights.every((x, i) => x.id === L.SCENE[i].id && x.t === 0 && x.cool === 0) &&
        s.people.length === 18 && s.people.every((p) => keys(p) === 'a,ph,s,side,stopT,v') && badNums(s).length === 0,
      [keys(s), keys(s.chick), keys(s.cam), keys(s.goal)]);
      const c = s.chick;
      check('はじめの値：sw 0・swA SWIM_A_WANDER・swT SWIM_T_WANDER・pitch 0・glideT 0・glideNext ∈ GLIDE_EVERY・cam.alt＝altBase・cam.back/up/pitch＝CONST',
        c.sw === 0 && c.swA === C.SWIM_A_WANDER && c.swT === C.SWIM_T_WANDER && c.pitch === 0 && c.glideT === 0 && c.glideNext >= C.GLIDE_EVERY[0] && c.glideNext <= C.GLIDE_EVERY[1] &&
        s.cam.alt === c.altBase && s.cam.back === C.CAM_BACK && s.cam.up === C.CAM_UP && s.cam.pitch === C.CAM_PITCH, [c, s.cam]);
      const ch = L.SCENE.find((o) => o.kind === 'church'), tr = L.SCENE.find((o) => o.kind === 'tree');
      const left = cross(U(c), F(c));
      check('始め：教会の上空・前は大きな もみの木の方・alt 基準は ALT_CRUISE・速さ V_CRUISE・wander・目当ては木・recent ＝ [木, 教会, −1, −1]・STEP＝1/120',
        ang(U(c), nOf(ch)) < 1e-9 && dot(F(c), nOf(tr)) > 0 && Math.abs(dot(left, nOf(tr))) < 1e-9 && c.altBase === C.ALT_CRUISE && c.speed === C.V_CRUISE &&
        s.mode === 'wander' && s.goal.k === L.SCENE.indexOf(tr) && J(Array.from(s.recent)) === J([L.SCENE.indexOf(tr), L.SCENE.indexOf(ch), -1, -1]) && C.STEP === 1 / 120, [s.goal, Array.from(s.recent)]);
      // 同じ種・同じ入力の列（タップ・つぎへ・ゆらす）なら全部同じ
      const play = (seed) => { const r = lcg(99); const st = L.create(seed, {}); run(L, st, 12, (q, i) => (i % 97 === 5 ? tapIn(randDir(r)) : { next: i % 211 === 50, shake: i % 290 === 100 })); return st; };
      const a = play(7), b = play(7), c2 = play(8);
      check('同じ種・同じ入力なら 12 秒後の state が全部同じ（雪の配列も）', snap(a) === snap(b), null);
      check('ちがう種なら雪がちがう', J(Array.from(c2.snow.pos.slice(0, 30))) !== J(Array.from(a.snow.pos.slice(0, 30))) && J(Array.from(L.create(1, {}).snow.pos.slice(0, 30))) !== J(Array.from(L.create(2, {}).snow.pos.slice(0, 30))), null);
      // dt の分け方：1/30 で 1 回 と 1/60 で 2 回（押された操作は最初の 1 回にだけ渡す）
      const p = L.create(3, {}), q = L.create(3, {});
      const r2 = lcg(4);
      for (let i = 0; i < 240; i++) {
        const inp = i % 40 === 7 ? tapIn(randDir(r2)) : { shake: i % 70 === 3, next: i % 90 === 20 };
        L.step(p, inp, 1 / 30); L.step(q, inp, 1 / 60); L.step(q, {}, 1 / 60);
      }
      check('dt を 1/30 で 1 回と 1/60 で 2 回に分けても、8 秒後の state が全部同じ', snap(p) === snap(q), [p.t, q.t, p.chick.x, q.chick.x]);
      const u = L.create(3, {}), w = L.create(3, {});
      for (let i = 0; i < 90; i++) { L.step(u, {}, 1 / 30); for (let k = 0; k < 3; k++) L.step(w, {}, 1 / 90); }
      check('1/90 で 3 回でも同じ刻みの数で同じ位置（時間のあまりは acc にためる）', u.chick.x === w.chick.x && u.chick.z === w.chick.z && near(u.t, w.t, 1e-9) && near(u.acc, w.acc, 1e-9), [u.chick.x, w.chick.x, u.acc, w.acc]);
      check('t は STEP の刻みで進む（1/60 で 60 回＝1 秒・acc は STEP 未満）', (() => { const z = L.create(1, {}); run(L, z, 1); return near(z.t, 1, 1e-9) && z.acc >= 0 && z.acc < C.STEP; })(), null);
      const orig = Math.random; let called = 0;
      Math.random = () => { called++; return orig(); };
      try { play(5); L.create(9, { calm: true }); } finally { Math.random = orig; }
      check('Math.random を 1 回も呼ばない（乱数は state.rng だけ）', called === 0, called);
    },
  },
  {
    id: 'GL2', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：自動で泳ぐ（入力なし 120 秒：alt が [ALT_MIN, ALT_MAX]・速さ ≧ 0.3・寄り道 4 か所以上で同じ所へ続けて行かない・40 秒以上 着かないことが無い・どの 3 秒でも alt − altBase の幅 ≧ 0.1〔滑空とそのあと 1 秒を含む 3 秒は除く〕・ひれが進む〔滑空中の止まりは 1 回 2.5 秒以下〕）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const bad = { alt: [], speed: [], visits: [], repeat: [], gap: [], bob: [], ph: [], stop: [] };
      let church = 0, total = 0, windows = 0, skipped = 0, glides = 0;
      for (let sd0 = 1; sd0 <= 6; sd0++) {
        const s = L.create(sd0, { snow: 0 });
        const alts = [], noBob = [], arrive = [];
        let prevMode = s.mode, prevPh = s.chick.ph, lastArr = 0, maxGap = 0, sinceGlide = 99, stopT = 0;
        run(L, s, 120, {}, 1 / 120, (q) => {
          const c = q.chick;
          if (!(c.alt >= C.ALT_MIN - 1e-12 && c.alt <= C.ALT_MAX + 1e-12)) bad.alt.length < 3 && bad.alt.push([sd0, q.t, c.alt]);
          if (!(c.speed >= 0.3)) bad.speed.length < 3 && bad.speed.push([sd0, q.t, c.speed]);
          alts.push(c.alt - c.altBase);   // うねりそのもの（alt − altBase。カメラは altBase についていく）
          sinceGlide = c.glideT > 0 ? 0 : sinceGlide + 1 / 120;
          noBob.push(sinceGlide <= 1 + 1e-9);   // 滑空中、または滑空が終わって 1 秒以内
          if (q.mode === 'circle' && prevMode !== 'circle') { arrive.push(q.goal.k); maxGap = Math.max(maxGap, q.t - lastArr); lastArr = q.t; }
          prevMode = q.mode;
          let dph = c.ph - prevPh; if (dph < 0) dph += 2 * Math.PI;
          if (!(c.ph >= 0 && c.ph < 2 * Math.PI)) bad.ph.length < 3 && bad.ph.push([sd0, q.t, c.ph]);
          if (dph > 0) { stopT = 0; if (c.glideT > 0) bad.ph.length < 3 && bad.ph.push([sd0, q.t, dph, 'gliding']); }
          else { stopT += 1 / 120; if (c.glideT <= 0) bad.ph.length < 3 && bad.ph.push([sd0, q.t, dph, 'not gliding']); if (stopT > 2.5 + 1e-9) bad.stop.length < 3 && bad.stop.push([sd0, q.t, stopT]); }
          prevPh = c.ph;
        });
        maxGap = Math.max(maxGap, s.t - lastArr);
        if (arrive.length < 4) bad.visits.push([sd0, arrive]);
        for (let i = 1; i < arrive.length; i++) if (arrive.slice(Math.max(0, i - 4), i).includes(arrive[i])) bad.repeat.push([sd0, arrive]);
        if (maxGap > 40) bad.gap.push([sd0, maxGap]);
        for (let i = 0; i + 360 <= alts.length; i += 60) {
          if (noBob.slice(i, i + 360).some(Boolean)) { skipped++; continue; }
          windows++;
          const w = alts.slice(i, i + 360); const span = Math.max(...w) - Math.min(...w);
          if (span < 0.1) bad.bob.length < 3 && bad.bob.push([sd0, i / 120, span]);
        }
        for (let i = 1; i < noBob.length; i++) if (noBob[i] && !noBob[i - 1]) glides++;
        church += arrive.filter((k) => L.SCENE[k].kind === 'church').length; total += arrive.length;
      }
      check('① alt はいつも [ALT_MIN 0.45, ALT_MAX 1.30]', bad.alt.length === 0, bad.alt);
      check('② 速さ ≧ 0.3（止まらない。滑空中も）', bad.speed.length === 0, bad.speed);
      check('③ 120 秒で寄り道 4 か所以上', bad.visits.length === 0, bad.visits);
      check('③ 同じ所へ続けて行かない（直前 4 か所は選ばない）', bad.repeat.length === 0, bad.repeat);
      check('④ 40 秒以上 着かないことが無い', bad.gap.length === 0, bad.gap);
      check(`⑤ どの 3 秒でも alt − altBase（うねりそのもの）の幅 ≧ 0.1（滑空中・滑空のあと 1 秒を含む 3 秒は除く。測った窓 ${windows}・除いた窓 ${skipped}）`, bad.bob.length === 0 && windows >= 100, { bad: bad.bob, windows, skipped });
      check('⑥ ひれの位相 ph は [0, 2π) で、滑空中のほかは刻みごとに進む（滑空中は止まる）', bad.ph.length === 0, bad.ph);
      check(`⑥ 滑空中の止まりは 1 回 2.5 秒以下（滑空 ${glides} 回）`, bad.stop.length === 0 && glides >= 6, { stop: bad.stop, glides });
      check('寄り道が着いた所はどれも灯りのある物（空振りでない：6 種×120 秒で 30 か所以上）', total >= 30, { total, church });
      // 寄り道の選び方：近い所ほど選ばれやすい（next で 600 回選ばせる）
      const s = L.create(11, { snow: 0 });
      const cnt = new Map(); let nearSum = 0;
      for (let i = 0; i < 600; i++) { L.step(s, { next: true }, 0); cnt.set(s.goal.k, (cnt.get(s.goal.k) || 0) + 1); nearSum += sd(L, U(s.chick), goalV(s)); }
      const mean = nearSum / 600;
      check(`next で選ぶ目当ては灯りのある物だけ・近い所が多い（表面の距離の平均 ${mean.toFixed(2)} < 6 u）`, [...cnt.keys()].every((k) => k >= 0 && L.SCENE[k].light) && mean < 6, { mean, kinds: cnt.size });
    },
  },
  {
    id: 'GL3', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：球面の決まり（10 分で |q|＝1・|足もと|＝R_P＋alt・u·f≈0・極を通っても数が飛ばない・yawRate > 0 で左へ回る）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const s = L.create(2, { snow: 0 });
      const r = lcg(3);
      const bad = { q: [], r: [], uf: [], jump: [] };
      let prev = [s.chick.x, s.chick.y, s.chick.z];
      run(L, s, 600, (q, i) => (i % 600 === 0 ? tapIn(randDir(r)) : {}), 1 / 60, (q) => {
        const c = q.chick, ql = len(c.q[0], c.q[1], c.q[2]) ** 2 + c.q[3] ** 2;
        if (!near(Math.sqrt(ql), 1, 1e-9)) bad.q.length < 3 && bad.q.push([q.t, ql]);
        if (!near(len(c.x, c.y, c.z), C.R_P + c.alt, 1e-6)) bad.r.length < 3 && bad.r.push([q.t, len(c.x, c.y, c.z), c.alt]);
        if (Math.abs(dot(U(c), F(c))) > 1e-9 || !near(len(...U(c)), 1, 1e-9) || !near(len(...F(c)), 1, 1e-9)) bad.uf.length < 3 && bad.uf.push([q.t]);
        const p = [c.x, c.y, c.z];
        if (len(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) > 0.1) bad.jump.length < 3 && bad.jump.push([q.t]);
        prev = p;
      });
      check('10 分で |q| ＝ 1 ± 1e-9', bad.q.length === 0, bad.q);
      check('|足もと| ＝ R_P ＋ alt（± 1e-6）', bad.r.length === 0, bad.r);
      check('u・f は単位で直交', bad.uf.length === 0, bad.uf);
      check('1/60 秒で 0.1 より飛ばない（とびはねない）', bad.jump.length === 0, bad.jump);
      // 極（±x・±y・±z の上）を通る：その点へ行かせ、真上を通る
      const poles = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      const pb = [];
      let passed = 0;
      for (const P of poles) {
        const z = L.create(1, { snow: 0 });
        L.placeChick(z, -P[0] + 0.3 * P[1], -P[1] + 0.3 * P[2], -P[2] + 0.3 * P[0]);   // 反対側の近くから
        let minA = 9;
        let pv = [z.chick.x, z.chick.y, z.chick.z];
        run(L, z, 25, (q, i) => (i === 0 ? tapIn(P) : {}), 1 / 60, (q) => {
          const c = q.chick;
          minA = Math.min(minA, ang(U(c), P));
          if (badNums(c).length || len(c.x - pv[0], c.y - pv[1], c.z - pv[2]) > 0.1) pb.length < 3 && pb.push([P, q.t]);
          pv = [c.x, c.y, c.z];
        });
        if (minA * C.R_P < 0.7) passed++;
      }
      check('極（±x・±y・±z）の上を通っても数が飛ばない・有限（6 つとも通った）', pb.length === 0 && passed === 6, { pb, passed });
      // yawRate > 0 は左へ回る：目当てを左に置くと yawRate > 0 になり、前が左の方へ動く
      const y = L.create(1, { snow: 0 });
      const c = y.chick, u0 = U(c), f0 = F(c), l0 = cross(u0, f0);
      const tgt = unit([u0[0] + 0.5 * l0[0], u0[1] + 0.5 * l0[1], u0[2] + 0.5 * l0[2]]);
      L.step(y, tapIn(tgt), 0);
      run(L, y, 0.5, {}, 1 / 120);
      check('目当てが左 → yawRate > 0・前が左へ（f·左 > 0）・tiltT < 0（左へ傾く）', y.chick.yawRate > 0 && dot(F(y.chick), l0) > 0.05 && y.chick.tiltT < 0, [y.chick.yawRate, dot(F(y.chick), l0), y.chick.tiltT]);
      const yr = L.create(1, { snow: 0 });
      const tr = unit([u0[0] - 0.5 * l0[0], u0[1] - 0.5 * l0[1], u0[2] - 0.5 * l0[2]]);
      L.step(yr, tapIn(tr), 0);
      run(L, yr, 0.5, {}, 1 / 120);
      check('目当てが右 → yawRate < 0・前が右へ・tiltT > 0', yr.chick.yawRate < 0 && dot(F(yr.chick), l0) < -0.05 && yr.chick.tiltT > 0, [yr.chick.yawRate, yr.chick.tiltT]);
      check('回る速さは TURN_MAX（1.3）をこえない', (() => { const z = L.create(4, { snow: 0 }); const rr = lcg(8); let m = 0; run(L, z, 60, (q, i) => (i % 120 === 0 ? tapIn(randDir(rr)) : {}), 1 / 60, (q) => { m = Math.max(m, Math.abs(q.chick.yawRate)); }); return m <= C.TURN_MAX + 1e-9 && m > 1.0; })(), null);
    },
  },
  {
    id: 'GL4', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：タップ（go 1 回・表面の距離÷V_GO＋5 秒以内に着く・6 秒 circle で目当てから 1.25 以内・そのあと wander・途中のタップで上書き・真下ならすぐ circle・NaN と長さ 0 は無視・家の吸い付き・種 50 通りで全部着く・next で目当てが変わる）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      // 灯りのある物から離れた点（吸い付かない）を探す
      const freePoint = (r) => { for (;;) { const p = randDir(r); if (L.SCENE.every((o) => !o.light || sd(L, p, nOf(o)) > o.r + C.TAP_SNAP + 0.05)) return p; } };
      const r = lcg(21);
      const s = L.create(1, { snow: 0 });
      run(L, s, 3);
      const P = freePoint(r);
      const D = sd(L, U(s.chick), P);
      const e1 = L.step(s, tapIn([P[0] * 5, P[1] * 5, P[2] * 5]), 1 / 60);
      const go = ofType(e1, 'go');
      check('① go が 1 回（目当ての点＝R_P の表面・k＝−1）・mode go', go.length === 1 && go[0].k === -1 && near(len(go[0].x, go[0].y, go[0].z), C.R_P, 1e-9) && ang([go[0].x, go[0].y, go[0].z], P) < 1e-7 && s.mode === 'go', [go, s.mode]);
      let arrT = null, inCircle = [], circleEnd = null;
      const t0 = s.t;
      run(L, s, 40, {}, 1 / 60, (q) => {
        const same = ang(goalV(q), P) < 1e-7;
        if (arrT === null && q.mode === 'circle' && same) arrT = q.t - t0;
        if (arrT !== null && circleEnd === null) { if (q.mode === 'circle' && same) inCircle.push(sd(L, U(q.chick), P)); else circleEnd = q.t - t0 - arrT; }
      });
      check(`② 表面の距離 ÷ V_GO ＋ 5 秒以内に着く（距離 ${D.toFixed(2)}）`, arrT !== null && arrT <= D / C.V_GO + 5, { arrT, lim: D / C.V_GO + 5 });
      check(`③ 着いたら 6 秒 circle・その間 目当てから 1.25 以内（最大 ${Math.max(...inCircle).toFixed(3)}）`, circleEnd !== null && near(circleEnd, 6, 0.03) && Math.max(...inCircle) <= 1.25, { circleEnd, max: Math.max(...inCircle) });
      check('④ そのあと wander（次の寄り道へ・目当ては灯りのある物）', circleEnd !== null && s.goal.k >= 0 && L.SCENE[s.goal.k].light, [s.mode, s.goal.k]);
      // ⑤ 途中のタップで目当てが変わる
      const m = L.create(2, { snow: 0 });
      const A = freePoint(r), B = freePoint(r);
      L.step(m, tapIn(A), 1 / 60); run(L, m, 1);
      const e5 = L.step(m, tapIn(B), 1 / 60);
      check('⑤ go の途中のタップで目当てが変わる（go がまた出る）', ofType(e5, 'go').length === 1 && ang(goalV(m), B) < 1e-7 && m.mode === 'go', [m.mode, goalV(m)]);
      // ⑥ 真下ならすぐ circle（go も出る）
      const b = L.create(3, { snow: 0 });
      L.placeChick(b, ...freePoint(r));
      const e6 = L.step(b, tapIn(U(b.chick)), 0);
      check('⑥ ペンギンの真下のタップ：go が出て すぐ circle（goal.t＝6）', ofType(e6, 'go').length === 1 && b.mode === 'circle' && b.goal.t === C.CIRCLE_T_TAP, [b.mode, b.goal.t]);
      // ⑦ NaN・長さ 0 の点は無視
      const z = L.create(4, { snow: 0 });
      const g0 = J(z.goal), m0 = z.mode;
      const bads = [{ tap: true, tx: NaN, ty: 1, tz: 0 }, { tap: true, tx: 0, ty: 0, tz: 0 }, { tap: true, tx: 1e-9, ty: 0, tz: 0 }, { tap: true, tx: '1', ty: 0, tz: 0 }, { tap: true }, { tap: 1, tx: 1, ty: 0, tz: 0 }, { tap: 'true', tx: 1, ty: 0, tz: 0 }, { tap: true, tx: Infinity, ty: 0, tz: 0 }];
      const e7 = bads.flatMap((x) => L.step(z, x, 0));
      check('⑦ NaN・長さ 0・文字・tap が true でない ときは無視（出来事なし・目当てそのまま）', e7.length === 0 && J(z.goal) === g0 && z.mode === m0, e7);
      // ⑧ 家の吸い付き
      const hi = L.SCENE.findIndex((o) => o.kind === 'house'), h = L.SCENE[hi];
      const hn = nOf(h), hf = [h.fx, h.fy, h.fz];
      const off = (dd) => { const a = dd / C.R_P; return unit([Math.cos(a) * hn[0] + Math.sin(a) * hf[0], Math.cos(a) * hn[1] + Math.sin(a) * hf[1], Math.cos(a) * hn[2] + Math.sin(a) * hf[2]]); };
      const w = L.create(5, { snow: 0 });
      L.placeChick(w, -hn[0], -hn[1], -hn[2]);
      const e8 = L.step(w, tapIn(off(h.r + C.TAP_SNAP - 0.03)), 0);
      const inK = w.goal.k, inPt = ang(goalV(w), hn) < 1e-7, inRecent = Array.from(w.recent).includes(hi), goK = e8[0] && e8[0].k;
      // 外：家から十分はなれ、どの灯りの物の吸い付きにも入らない点
      let outP = null;
      for (let dd = h.r + C.TAP_SNAP + 0.02; dd < 1.5 && !outP; dd += 0.02) for (const sg of [1, -1]) { const a = dd / C.R_P * sg; const p = unit([Math.cos(a) * hn[0] + Math.sin(a) * hf[0], Math.cos(a) * hn[1] + Math.sin(a) * hf[1], Math.cos(a) * hn[2] + Math.sin(a) * hf[2]]); if (L.SCENE.every((o) => !o.light || sd(L, p, nOf(o)) >= o.r + C.TAP_SNAP)) { outP = p; break; } }
      L.step(w, tapIn(outP), 0);
      check('⑧ 家の r ＋ TAP_SNAP の中のタップは その家が目当て（goal.k・家の点・recent・go の k）・外なら k＝−1 でタップの点', inK === hi && inPt && inRecent && goK === hi && outP && w.goal.k === -1 && ang(goalV(w), outP) < 1e-7, { inK, hi, inPt, inRecent, goK, k: w.goal.k });
      // ⑨ 種 50 通り×ランダムな点で全部着く
      check(`⑨ 回れる半径の保証：V_CIRCLE ÷ TURN_MAX（${(C.V_CIRCLE / C.TURN_MAX).toFixed(3)}）≦ ARRIVE（${C.ARRIVE}）`, C.V_CIRCLE / C.TURN_MAX <= C.ARRIVE, C.V_CIRCLE / C.TURN_MAX);
      const miss = [], never = [];
      let worst = 0;
      for (let k = 1; k <= 50; k++) {
        const q = L.create(k, { snow: 0 });
        const rr = lcg(k * 131);
        run(L, q, rr() * 20);
        const p = randDir(rr), dd = sd(L, U(q.chick), p);
        L.step(q, tapIn(p), 0);
        const tt = q.t;
        let at = null;
        if (q.mode === 'circle') at = 0;
        else run(L, q, 40, {}, 1 / 60, (x) => { if (at === null && x.mode === 'circle') at = x.t - tt; });
        const lim = dd / C.V_GO + 5;
        if (at === null) never.push([k, dd]);
        else { worst = Math.max(worst, at - dd / C.V_GO); if (at > lim) miss.push([k, +dd.toFixed(2), +at.toFixed(2), +lim.toFixed(2)]); }
      }
      check('⑨ 種 50 通り × ランダムな点：全部着く（40 秒以内。つかまらない回りが無い）', never.length === 0, never);
      check(`⑨ ② そのどれも 表面の距離 ÷ V_GO ＋ 5 秒以内に着く（いちばん遅れた分 ${worst.toFixed(2)} 秒）`, miss.length === 0, { miss: miss.slice(0, 5), worst });
      // ⑩ next
      const n = L.create(6, { snow: 0 });
      L.step(n, tapIn(freePoint(r)), 0);
      const k0 = n.goal.k;
      const e10 = L.step(n, { next: true }, 0);
      check('⑩ next で目当てが変わり wander（出来事なし・灯りのある物）', e10.length === 0 && n.mode === 'wander' && n.goal.k !== k0 && n.goal.k >= 0 && L.SCENE[n.goal.k].light, [n.mode, k0, n.goal.k]);
    },
  },
  {
    id: 'GL5', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：raySphere（当たる・外れる・後ろ・接する・原点が中・NaN・d の長さ 0。近い方の交点）',
    run({ check, root }) {
      const L = load(root);
      const rs = L.raySphere;
      check('当たる：(0,0,10) から −z へ R 2 → 8（近い方）', near(rs(0, 0, 10, 0, 0, -1, 2), 8, 1e-12), rs(0, 0, 10, 0, 0, -1, 2));
      check('d は単位でなくてよい（長さ 1 とした距離で返す）', near(rs(0, 0, 10, 0, 0, -5, 2), 8, 1e-12), rs(0, 0, 10, 0, 0, -5, 2));
      check('斜め：(5,0,5) から中心へ → 5√2 − 2', near(rs(5, 0, 5, -1, 0, -1, 2), 5 * Math.SQRT2 - 2, 1e-12), rs(5, 0, 5, -1, 0, -1, 2));
      check('外れる → −1', rs(0, 3, 10, 0, 0, -1, 2) === -1, rs(0, 3, 10, 0, 0, -1, 2));
      check('後ろ（遠ざかる向き）→ −1', rs(0, 0, 10, 0, 0, 1, 2) === -1, rs(0, 0, 10, 0, 0, 1, 2));
      check('接する → その 1 点（(0,2,10) から −z へ → 10）', near(rs(0, 2, 10, 0, 0, -1, 2), 10, 1e-6), rs(0, 2, 10, 0, 0, -1, 2));
      check('原点（o）が球の中 → −1', rs(0, 0, 0, 1, 0, 0, 2) === -1 && rs(0, 1, 0.5, 0, 0, 1, 2) === -1, null);
      check('NaN・Infinity・文字・d の長さ 0 → −1', [rs(NaN, 0, 10, 0, 0, -1, 2), rs(0, 0, 10, 0, 0, 0, 2), rs(0, 0, Infinity, 0, 0, -1, 2), rs(0, 0, 10, 0, 0, -1, NaN), rs('0', 0, 10, 0, 0, -1, 2), rs(0, 0, 10, 0, 0, -1, -2)].every((v) => v === -1), null);
      const r = lcg(5); let ok = true;
      for (let i = 0; i < 300; i++) {
        const o = randDir(r).map((v) => v * (7 + r() * 6)), d = randDir(r), R = 4 + r() * 2.5, t = rs(...o, ...d, R);
        if (t >= 0) { const p = o.map((v, k) => v + d[k] * t); if (!near(len(...p), R, 1e-9)) ok = false; for (let k = 1; k < 20; k++) { const s2 = t * k / 20; if (len(...o.map((v, j) => v + d[j] * s2)) < R - 1e-9) ok = false; } }
      }
      check('当たった点は球の上・それより手前に球の中の点が無い（近い方。300 本）', ok, null);
      check('星（R_P 6）を外から当てる：カメラの高さ (0, 8.2, 0) から真下 → 2.2', near(rs(0, 8.2, 0, 0, -1, 0, L.CONST.R_P), 2.2, 1e-12), rs(0, 8.2, 0, 0, -1, 0, L.CONST.R_P));
    },
  },
  {
    id: 'GL6', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：境界（種 20〔full は 200〕× 60 秒・でたらめなタップ・ゆらす・next：頭がいつも中心から 9.85 以内・物のふち＋0.10 の中では alt ≧ h＋0.2・数が有限）',
    run({ check, root, tier }) {
      const L = load(root);
      const C = L.CONST;
      const seeds = tier === 'full' ? 200 : 20;
      const bad = { head: [], obj: [], nan: [] };
      let over = 0, maxHead = 0;
      const lim = C.R_GLASS - 0.15;
      const objs = L.SCENE.map((o) => ({ n: nOf(o), r: o.r, h: o.h, id: o.id, c: Math.cos((o.r + 0.10) / C.R_P) }));
      for (let s0 = 1; s0 <= seeds; s0++) {
        const s = L.create(s0, { snow: 8 });
        const r = lcg(s0 * 7919);
        run(L, s, 60, (q, i) => (r() < 0.01 ? tapIn(randDir(r)) : { shake: r() < 0.01, next: r() < 0.003 }), 1 / 60, (q) => {
          const c = q.chick;
          if (badNums(q).length) { bad.nan.length < 3 && bad.nan.push([s0, q.t, badNums(q)]); return; }
          const head = len(c.x, c.y, c.z) + C.CHICK_H * C.CHICK_SCALE;
          maxHead = Math.max(maxHead, head);
          if (head > lim + 1e-9) bad.head.length < 3 && bad.head.push([s0, q.t, head]);
          const u = U(c);
          for (const o of objs) {
            if (dot(u, o.n) <= o.c) continue;   // 物のふち＋0.10 の外
            over++;
            if (c.alt < o.h + 0.2 - 1e-9) bad.obj.length < 3 && bad.obj.push([s0, q.t, o.id, sd(L, u, o.n), c.alt]);
          }
        });
      }
      check('数がいつも有限', bad.nan.length === 0, bad.nan);
      check(`頭（足もと＋CHICK_H·CHICK_SCALE）がいつも中心から R_GLASS − 0.15（9.85）以内（最大 ${maxHead.toFixed(3)}）`, bad.head.length === 0, bad.head);
      check('物のふち＋0.10 の中では alt ≧ h ＋ 0.2', bad.obj.length === 0, bad.obj);
      check('空振りでない：物のふち＋0.10 の中を通った刻みがある', over > 100, over);
    },
  },
  {
    id: 'GL7', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：カメラ（飛行視点：中心からの距離が [R_P+ALT_MIN+CAM_UP−0.15, R_P+ALT_MAX+CAM_UP+0.15]・R_GLASS−1 より内・家にめり込まない・ペンギンへの向きと見る向き ≦ 30°・見る向きの回る速さ ≦ 0.9 rad/s・circle の 6 秒で見る向きの変わり ≦ 20°・ゆらす で 0.4 秒ゆれる・calm はゆれない・上は直交で長さ 1・out を返す・星の裏でも同じ）',
    run({ check, root, tier }) {
      const L = load(root);
      const C = L.CONST;
      const S = L.SCENE;
      const rLo = C.R_P + C.ALT_MIN + C.CAM_UP - 0.15, rHi = C.R_P + C.ALT_MAX + C.CAM_UP + 0.15;
      const out = {};
      // ①〜④・⑦ をまとめて測る（far＝星の裏から始めて、裏の半分だけをタップする）
      const measure = (seeds, far) => {
        const bad = { r: [], bury: [], a: [], w: [], up: [], nan: [] };
        let maxA = 0, maxW = 0, near0 = 0, minR = Infinity, maxR = 0, lowSide = 0, ticks = 0;
        for (let s0 = 1; s0 <= seeds; s0++) {
          const s = L.create(s0, { snow: 8 });
          const r = lcg(s0 * 31 + (far ? 7 : 0));
          if (far) L.placeChick(s, 0.01, -1, 0.02);
          let pv = null;
          const tap = () => { const d = randDir(r); if (far && d[1] > 0) d[1] = -d[1]; return tapIn(d); };
          run(L, s, far ? 30 : 60, (q, i) => (r() < 0.006 ? tap() : { shake: !far && r() < 0.005, next: !far && r() < 0.003 }), 1 / 60, (q) => {
            const k = L.camera(q, out);
            if (badNums(k).length) { bad.nan.length < 3 && bad.nan.push([s0, q.t]); return; }
            ticks++;
            if (q.chick.uy < 0) lowSide++;
            const P = [k.x, k.y, k.z], R = len(...P);
            minR = Math.min(minR, R); maxR = Math.max(maxR, R);
            if (!(R >= rLo && R <= rHi && R < C.R_GLASS - 1)) bad.r.length < 3 && bad.r.push([s0, q.t, R]);
            const g = unit(P);
            for (const o of S) {
              if (sd(L, g, nOf(o)) > o.r + 0.3) continue;
              near0++;
              if (R - C.R_P - o.h < 0.5) bad.bury.length < 3 && bad.bury.push([s0, q.t, o.id, R - C.R_P - o.h]);
            }
            const v = unit([k.tx - k.x, k.ty - k.y, k.tz - k.z]), c = q.chick;
            const a = ang([c.x - k.x, c.y - k.y, c.z - k.z], v);
            maxA = Math.max(maxA, a);
            if (a > 30 * DEG) bad.a.length < 3 && bad.a.push([s0, q.t, a / DEG]);
            if (Math.abs(dot(v, [k.ux, k.uy, k.uz])) > 1e-9 || !near(len(k.ux, k.uy, k.uz), 1, 1e-9)) bad.up.length < 3 && bad.up.push([s0, q.t]);
            if (pv && q.cam.shakeT === 0) { const w = ang(pv, v) * 60; maxW = Math.max(maxW, w); if (w > 0.9) bad.w.length < 3 && bad.w.push([s0, q.t, w]); }
            pv = v;
          });
        }
        return { bad, maxA, maxW, near0, minR, maxR, lowSide, ticks };
      };
      const m = measure(tier === 'full' ? 20 : 6, false);
      check('数がいつも有限', m.bad.nan.length === 0, m.bad.nan);
      check(`① カメラの中心からの距離が [${rLo.toFixed(2)}, ${rHi.toFixed(2)}]・${C.R_GLASS - 1} より内（${m.minR.toFixed(3)}〜${m.maxR.toFixed(3)}）`, m.bad.r.length === 0, m.bad.r);
      check(`② カメラの足もとから r＋0.3 以内の物の上では |P| − R_P − h ≧ 0.5（家にめり込まない。物の上を通った刻み ${m.near0}）`, m.bad.bury.length === 0 && m.near0 > 50, { bad: m.bad.bury, n: m.near0 });
      check(`③ ペンギンへの向きと見る向きの角 ≦ 30°（最大 ${(m.maxA / DEG).toFixed(1)}°）`, m.bad.a.length === 0, m.bad.a);
      check(`④ 見る向きの回る速さ ≦ 0.9 rad/s（ゆれていない刻み・最大 ${m.maxW.toFixed(3)}）`, m.bad.w.length === 0 && m.maxW > 0.01, m.bad.w);
      check('⑦ 上の向きは見る向きに直交・長さ 1', m.bad.up.length === 0, m.bad.up);
      // ⑧ 星の裏（−y の上に placeChick）でも ①〜④
      const f = measure(tier === 'full' ? 10 : 4, true);
      check(`⑧ 星の裏でも ①〜④・⑦（裏にいた刻み ${f.lowSide}/${f.ticks}・距離 ${f.minR.toFixed(3)}〜${f.maxR.toFixed(3)}・角 最大 ${(f.maxA / DEG).toFixed(1)}°・回る速さ 最大 ${f.maxW.toFixed(3)}）`,
        Object.values(f.bad).every((b) => b.length === 0) && f.lowSide > 0.8 * f.ticks, f.bad);
      // ⑤ circle の 6 秒で見る向きの変わり ≦ 20°
      const c4 = L.create(3, { snow: 0 });
      run(L, c4, 2);
      L.step(c4, tapIn(U(c4.chick)), 0);
      const k0 = L.camera(c4), v0 = unit([k0.tx - k0.x, k0.ty - k0.y, k0.tz - k0.z]);
      let maxV = 0, inC = 0;
      run(L, c4, 5.9, {}, 1 / 60, (q) => { if (q.mode !== 'circle') return; inC++; const k = L.camera(q, out); maxV = Math.max(maxV, ang(v0, [k.tx - k.x, k.ty - k.y, k.tz - k.z])); });
      check(`⑤ circle の 6 秒で見る向きの変わり ≦ 20°（${(maxV / DEG).toFixed(1)}°）`, c4.mode === 'circle' && inC > 300 && maxV <= 20 * DEG, maxV / DEG);
      // wander では F が ペンギンの f を追う（⑤ の空振り防止）
      const c5 = L.create(3, { snow: 0 });
      c5.cam.Fx = -c5.chick.fx; c5.cam.Fy = -c5.chick.fy; c5.cam.Fz = -c5.chick.fz;
      const tl = cross(U(c5.chick), F(c5.chick));
      c5.cam.Fx += 0.3 * tl[0]; c5.cam.Fy += 0.3 * tl[1]; c5.cam.Fz += 0.3 * tl[2];
      run(L, c5, 6);
      check('wander の間は F が ペンギンの f を追う（6 秒で 30° 以内へ）', c5.mode !== 'circle' && ang([c5.cam.Fx, c5.cam.Fy, c5.cam.Fz], F(c5.chick)) < 30 * DEG, ang([c5.cam.Fx, c5.cam.Fy, c5.cam.Fz], F(c5.chick)) / DEG);
      check('cam.alt は altBase へ近づく（うねりにはついていかない）', (() => { const z = L.create(4, { snow: 0 }); let m2 = 0; run(L, z, 20, {}, 1 / 60, (q) => { m2 = Math.max(m2, Math.abs(q.cam.alt - q.chick.altBase)); }); return m2 < 0.4 && Math.abs(z.cam.alt - z.chick.alt) > 0 && near(z.cam.alt, z.chick.altBase, 0.4); })(), null);
      // §3.10.3 の式
      const z = L.create(1, { snow: 0 });
      run(L, z, 3);
      const k = L.camera(z), ref = camRef(L, z);
      check('位置・見る点・上が §3.10.3 の式のとおり（P＝rc·Ûc・T＝P＋5v・up）', near(k.x, ref.P[0], 1e-12) && near(k.y, ref.P[1], 1e-12) && near(k.z, ref.P[2], 1e-12) && near(k.tx, ref.P[0] + 5 * ref.v[0], 1e-12) && near(k.tz, ref.P[2] + 5 * ref.v[2], 1e-12) && near(k.ux, ref.up[0], 1e-12) && near(k.uy, ref.up[1], 1e-12), [k, ref]);
      const z2 = L.create(1, { snow: 0 }); z2.cam.back = 1.5; z2.cam.up = 0.9; z2.cam.pitch = 0.5;
      const kz = L.camera(z2), rz = camRef(L, z2);
      check('cam.back・up・pitch を変えると式どおりに変わる（デバッグの cam 用）', near(kz.x, rz.P[0], 1e-12) && near(kz.ty, rz.P[1] + 5 * rz.v[1], 1e-12) && near(len(kz.x, kz.y, kz.z), C.R_P + z2.cam.alt + 0.9, 1e-12), [kz, rz]);
      // ⑥ ゆらす
      const a = L.create(1, { snow: 0 }), b = L.create(1, { snow: 0, calm: true });
      run(L, a, 1); run(L, b, 1);
      L.step(a, { shake: true }, 1 / 60); L.step(b, { shake: true }, 1 / 60);
      const ka = L.camera(a), kb = L.camera(b), ba = camRef(L, a).P, bb = camRef(L, b).P;
      const da = len(ka.x - ba[0], ka.y - ba[1], ka.z - ba[2]), db = len(kb.x - bb[0], kb.y - bb[1], kb.z - bb[2]);
      const ta = camRef(L, a), tsh = [ka.tx - ka.x - 5 * ta.v[0], ka.ty - ka.y - 5 * ta.v[1], ka.tz - ka.z - 5 * ta.v[2]];
      check('⑥ ゆらす でカメラが 0.4 秒ゆれる（ずれ 0 < d ≦ CAM_SHAKE_A·√3・見る点も同じだけずれる）・calm はゆれない（cam.shakeT 0・ずれ 0）', a.cam.shakeT > 0.35 && a.cam.shakeT <= 0.4 && da > 1e-4 && da <= C.CAM_SHAKE_A * Math.sqrt(3) + 1e-9 && len(...tsh) < 1e-9 && b.cam.shakeT === 0 && db < 1e-12, [a.cam.shakeT, da, b.cam.shakeT, db]);
      run(L, a, 0.5);
      const ka2 = L.camera(a), ba2 = camRef(L, a).P;
      check('0.4 秒でゆれが止まる', a.cam.shakeT === 0 && len(ka2.x - ba2[0], ka2.y - ba2[1], ka2.z - ba2[2]) < 1e-12, a.cam.shakeT);
      // ⑦ out
      const o = {};
      const ret = L.camera(z, o), fresh = L.camera(z);
      check('⑦ camera(state, out) は out を書きかえて返す・省くと新しく作る（x,y,z,tx,ty,tz,ux,uy,uz）', ret === o && fresh !== o && Object.keys(fresh).sort().join() === 'tx,ty,tz,ux,uy,uz,x,y,z' && J(ret) === J(fresh), Object.keys(fresh));
    },
  },
  {
    id: 'GL8', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：数値が暴れない（dt＝NaN・負・Infinity・10 秒・文字、入力＝NaN・文字・null・±1e9 でも全部有限・時間は 1 回 0.1 秒まで・壊れた q・alt・泳ぎ・mode・cam を §4.2 の値に直す）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const s = L.create(1, {});
      const ts = [];
      for (const dt of [NaN, -1, Infinity, -Infinity, '0.1', null, undefined, {}, 0]) { const t0 = s.t; L.step(s, {}, dt); ts.push(s.t - t0); }
      check('dt が数でない・負・無限・文字なら時間は進まない', ts.every((d) => d === 0), ts);
      const t0 = s.t; L.step(s, {}, 10);
      check('dt＝10 秒でも 0.1 秒までしか進まない', s.t - t0 <= 0.1 + 1e-9 && s.t - t0 >= 0.1 - C.STEP, s.t - t0);
      const inputs = [{ tap: true, tx: NaN, ty: NaN, tz: NaN }, { tap: true, tx: 1e9, ty: -1e9, tz: 1e9 }, { tap: true, tx: -1e9, ty: 1e9, tz: 0 }, { tap: true, tx: 'abc', ty: '0.5', tz: null }, null, undefined, 'x', 7,
        { tap: true, tx: Infinity, ty: -Infinity, tz: 0, shake: 'yes', next: {} }, { tx: { a: 1 }, ty: [], shake: true, next: true }, { sx: 1, sy: 1, flap: true }];
      let bad = [];
      for (let k = 0; k < 400; k++) { L.step(s, inputs[k % inputs.length], [1 / 60, 10, NaN, 1 / 7][k % 4]); const b = badNums(s); if (b.length) { bad = b; break; } }
      check('でたらめな入力と dt を 400 回でも state の数は全部有限', bad.length === 0, bad);
      const big = L.create(1, {});
      L.step(big, { tap: true, tx: 1e9, ty: 1e9, tz: -1e9 }, 1);
      check('±1e9 のタップは向きだけ使う（目当ては R_P の表面）', near(len(big.goal.x, big.goal.y, big.goal.z), C.R_P, 1e-9) && big.mode === 'go', big.goal);
      const v96 = L.create(1, { snow: 0 }), ref = L.create(1, { snow: 0 });
      run(L, v96, 2, { sx: 1, sy: 1, flap: true }); run(L, ref, 2, {});
      check('v96 の sx・sy・flap は読まない（来ても無視）', snap(v96) === snap(ref), null);
      // 壊れた数を直す（v97 の項目）
      const br = L.create(1, {});
      br.chick.q[0] = NaN; br.chick.alt = Infinity; br.chick.altBase = NaN; br.chick.speed = NaN; br.chick.yawRate = -Infinity; br.mode = 'fly'; br.cam.Ux = NaN; br.t = NaN; br.acc = -5; br.goal.x = NaN;
      let ok = true;
      try { L.step(br, {}, 1 / 60); } catch (e) { ok = false; }
      check('外から壊された q・alt・speed・yawRate・mode・cam・t でも落ちず、有限に戻す（mode は wander）', ok && badNums(br).length === 0 && br.mode === 'wander' && near(Math.hypot(...br.chick.q), 1, 1e-9) && br.chick.alt >= C.ALT_MIN && br.chick.alt <= C.ALT_MAX, badNums(br));
      // 第 3 版で増えた項目（dt 0 で repair だけ通す）
      const fx = (set) => { const z = L.create(1, { snow: 0 }); set(z); let thr = false; try { L.step(z, {}, 0); } catch (e) { thr = true; } return thr ? null : z; };
      const r1 = fx((z) => { const c = z.chick; c.sw = NaN; c.swA = NaN; c.swT = NaN; c.pitch = NaN; c.glideT = NaN; c.glideNext = NaN; z.cam.alt = NaN; z.cam.back = NaN; z.cam.up = 'x'; z.cam.pitch = Infinity; });
      check('数でない sw → 0・swA → SWIM_A_WANDER・swT → SWIM_T_WANDER・pitch → 0・glideT → 0・glideNext → GLIDE_EVERY[0]・cam.alt → altBase・cam.back/up/pitch → CONST',
        r1 && r1.chick.sw === 0 && r1.chick.swA === C.SWIM_A_WANDER && r1.chick.swT === C.SWIM_T_WANDER && r1.chick.pitch === 0 && r1.chick.glideT === 0 && r1.chick.glideNext === C.GLIDE_EVERY[0] &&
        r1.cam.alt === r1.chick.altBase && r1.cam.back === C.CAM_BACK && r1.cam.up === C.CAM_UP && r1.cam.pitch === C.CAM_PITCH, r1 && [r1.chick, r1.cam]);
      const r2 = fx((z) => { const c = z.chick; c.swA = -1; c.swT = 0.2; c.pitch = 5; c.glideT = -3; c.glideNext = -1; z.cam.alt = 99; });
      check('負の swA → SWIM_A_WANDER・swT ≦ 0.2 → SWIM_T_WANDER・pitch は ±PITCH_MAX に切る・負の glideT → 0・負の glideNext → GLIDE_EVERY[0]・cam.alt は [ALT_MIN, ALT_MAX] に切る',
        r2 && r2.chick.swA === C.SWIM_A_WANDER && r2.chick.swT === C.SWIM_T_WANDER && r2.chick.pitch === C.PITCH_MAX && r2.chick.glideT === 0 && r2.chick.glideNext === C.GLIDE_EVERY[0] && r2.cam.alt === C.ALT_MAX, r2 && [r2.chick, r2.cam]);
      const r5 = fx((z) => { z.cam.back = 1e6; z.cam.up = 1e6; z.cam.pitch = 1e6; }), r6 = fx((z) => { z.cam.back = -1e6; z.cam.up = 0; z.cam.pitch = -1; });
      check('大きすぎる・小さすぎる cam.back は 1.2〜5・up は 0.5〜3・pitch は 10〜70° に切る（1e6・−1e6 でも）', r5 && r5.cam.back === 5 && r5.cam.up === 3 && near(r5.cam.pitch, 70 * DEG, 1e-12) && r6 && r6.cam.back === 1.2 && r6.cam.up === 0.5 && near(r6.cam.pitch, 10 * DEG, 1e-12) && badNums(L.camera(r5)).length === 0, r5 && [r5.cam, r6 && r6.cam]);
      const r3 = fx((z) => { z.chick.pitch = -9; z.chick.sw = Infinity; });
      check('pitch −9 → −PITCH_MAX・sw Infinity → 0', r3 && r3.chick.pitch === -C.PITCH_MAX && r3.chick.sw === 0, r3 && r3.chick);
      const r4 = fx((z) => { const c = z.chick; c.sw = NaN; c.swA = NaN; c.swT = -1; c.pitch = NaN; c.glideT = NaN; c.glideNext = NaN; z.cam.alt = NaN; z.cam.back = null; z.cam.up = undefined; z.cam.pitch = '1'; });
      run(L, r4, 30, (q, i) => (i % 97 === 3 ? { shake: true } : {}));
      check('壊れた泳ぎ・カメラの項目のまま 30 秒回しても全部有限', r4 && badNums(r4).length === 0 && badNums(L.camera(r4)).length === 0, r4 && badNums(r4));
      const z0 = L.create(1, {}); z0.chick.q.fill(0);
      L.step(z0, {}, 1 / 60);
      check('q の長さが 0（0.5 未満）なら始めの形（教会の上）に戻す', near(Math.hypot(...z0.chick.q), 1, 1e-9) && ang(U(z0.chick), nOf(L.SCENE[0])) < 0.05, Array.from(z0.chick.q));
      const ev = L.step(null, {}, 1 / 60), ev2 = L.step({}, {}, 1 / 60);
      check('state が null・空でも落ちず、空の出来事を返す', Array.isArray(ev) && ev.length === 0 && Array.isArray(ev2) && ev2.length === 0, null);
      check('camera() の出す物は有限', badNums(L.camera(L.create(1, {}))).length === 0, null);
      check('placeChick：数でない・長さ 0 なら false で何もしない・数なら true でその向きの上空（alt 基準 ALT_CRUISE・glideT 0・カメラの U・F・alt も合わせる）', (() => {
        const p = L.create(1, { snow: 0 }), before = snap(p);
        const f = [L.placeChick(p, NaN, 0, 1), L.placeChick(p, 0, 0, 0), L.placeChick(p, 'a', 1, 0), L.placeChick(null, 1, 0, 0)];
        const same = snap(p) === before;
        p.chick.glideT = 1; p.cam.alt = 1.2;
        const okT = L.placeChick(p, 0, -3, 0.01);
        return f.every((x) => x === false) && same && okT === true && ang(U(p.chick), [0, -1, 0.0033]) < 1e-3 && p.chick.altBase === C.ALT_CRUISE && p.chick.glideT === 0 && p.cam.alt === C.ALT_CRUISE && near(p.cam.Uy, p.chick.uy, 1e-12) && p.mode === 'wander' && badNums(p).length === 0;
      })(), null);
    },
  },
  {
    id: 'GL9', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：雪（数が変わらない・既定 2000・calm 800・上限 3000・毎刻みのあと全部の粒がカメラ〔ゆれなし〕から SNOW_LOCAL＋0.2 以内・R_P ≦ r ≦ R_GLASS − 0.1・中心へ降りる・30 秒飛んでもカメラから 5.7 以内が 95% 以上・縦長の視野に入る粒が 100 以上・置き直しは見る向きの前の 4.5〜5.5 の殻・ゆらす で止まっていた粒の 80% 以上が外へ舞う）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      check('既定 2000・calm 800・上限 3000（99999 でも 3000）・負は 0', L.create(1, {}).snow.n === 2000 && L.create(1, { calm: true }).snow.n === 800 && L.create(1, { snow: 99999 }).snow.n === 3000 && L.create(1, { snow: 3000 }).snow.n === 3000 && L.create(1, { snow: -5 }).snow.n === 0 && L.create(1, { snow: 'x' }).snow.n === 0 && L.create(1, { calm: true }).calm === true, null);
      const q0 = L.create(2, {}); const arr0 = q0.snow.pos;
      check('setSnowCount：0〜3000 に切って雪の配列を作り直す（配列の長さも合う・中は全部有限）', (() => {
        const r = [L.setSnowCount(q0, 1000), q0.snow.n, q0.snow.pos.length, q0.snow.pos !== arr0, Array.from(q0.snow.pos).every(Number.isFinite), L.setSnowCount(q0, 99999), q0.snow.n, L.setSnowCount(q0, -5), q0.snow.n, q0.snow.pos.length, L.setSnowCount(q0, 'x'), L.setSnowCount(null, 5)];
        return r.join() === '1000,1000,3000,true,true,3000,3000,0,0,0,0,0';
      })(), null);
      const LIM = C.SNOW_LOCAL + 0.2, RIN = C.R_P - 1e-4, ROUT = C.R_GLASS - 0.1 + 1e-4;
      // 毎刻みのあと：全部の粒がカメラ（ゆれなし）から SNOW_LOCAL＋0.2 以内・R_P ≦ r ≦ R_GLASS − 0.1
      const bad = { far: [], r: [] };
      let maxD = 0, ticks = 0;
      const inspect = (q, tag) => {
        const c = camRef(L, q).P, P = q.snow.pos;
        for (let i = 0; i < q.snow.n; i++) {
          const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
          const d = len(x - c[0], y - c[1], z - c[2]), r = len(x, y, z);
          if (d > maxD) maxD = d;
          if (d > LIM) { bad.far.length < 3 && bad.far.push([tag, q.t, i, d]); }
          if (!(r >= RIN && r <= ROUT)) { bad.r.length < 3 && bad.r.push([tag, q.t, i, r]); }
        }
      };
      const s = L.create(4, {});
      inspect(s, 'create');
      const fall = { sum: 0, n: 0 };
      let prevR = null;
      const near57 = [];
      const r9 = lcg(9);
      run(L, s, 40, (q, i) => (i % 1200 === 600 ? { shake: true } : i % 400 === 5 ? tapIn(randDir(r9)) : {}), 1 / 120, (q) => {
        ticks++;
        inspect(q, 'step');
        const P = q.snow.pos, R = new Float64Array(q.snow.n);
        for (let i = 0; i < q.snow.n; i++) R[i] = len(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
        // 中心へ降りる：はじめの 10 秒、止まっていない・置き直されていない粒の 1 刻みの r の変わり
        if (prevR && q.t <= 10 + 1e-9) for (let i = 0; i < q.snow.n; i++) { const dr = R[i] - prevR[i]; if (q.snow.rest[i] === 0 && Math.abs(dr) < 0.05) { fall.sum += dr; fall.n++; } }
        prevR = R;
        if (Math.abs(q.t - 30) < 1 / 240 || Math.abs(q.t - 40) < 1 / 240) {
          const c = camRef(L, q).P; let k = 0;
          for (let i = 0; i < q.snow.n; i++) if (len(P[3 * i] - c[0], P[3 * i + 1] - c[1], P[3 * i + 2] - c[2]) <= 5.7) k++;
          near57.push(k / q.snow.n);
        }
      });
      check(`毎刻みのあと 全部の粒がカメラ（ゆれなし）から SNOW_LOCAL＋0.2（${LIM}）以内（${ticks} 刻み・最大 ${maxD.toFixed(3)}）`, bad.far.length === 0 && ticks >= 4800, bad.far);
      check('全部の粒が R_P ≦ r ≦ R_GLASS − 0.1・有限', bad.r.length === 0 && Array.from(s.snow.pos).every(Number.isFinite), bad.r);
      const vIn = -fall.sum / Math.max(1, fall.n) * 120;
      check(`中心へ降りる（止まっていない粒の 10 秒の r の変わりの平均が負：中心向き ${vIn.toFixed(3)} u/s）`, fall.n > 100000 && vIn > 0.1 && vIn < 0.35, { vIn, n: fall.n });
      check(`ペンギンが 30 秒飛んでも、カメラから 5.7 以内の粒が 95% 以上（30 秒・40 秒：${near57.map((x) => (x * 100).toFixed(1) + '%').join('・')}）`, near57.length === 2 && near57.every((x) => x >= 0.95), near57);
      check('粒の数は変わらない（配列の長さも）', s.snow.n === 2000 && s.snow.pos.length === 6000 && s.snow.vel.length === 6000 && s.snow.rest.length === 2000, null);
      // 星の裏・calm・3000 粒でも カメラのまわり
      const far = L.create(5, { snow: 3000 }); L.placeChick(far, 0.02, -1, 0.01);
      maxD = 0; bad.far.length = 0; bad.r.length = 0;
      run(L, far, 15, (q, i) => (i % 300 === 7 ? tapIn([0.3 * Math.sin(i), -1, 0.3 * Math.cos(i)]) : {}), 1 / 120, (q) => inspect(q, 'far'));
      check(`星の裏（3000 粒）でも全部の粒がカメラから ${LIM} 以内・r の範囲の中（最大 ${maxD.toFixed(3)}）`, bad.far.length === 0 && bad.r.length === 0, [bad.far, bad.r]);
      // 降る速さ 0.12〜0.30（中心向き）
      const v = L.create(9, { snow: 500 });
      run(L, v, 6);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < v.snow.n; i++) if (v.snow.rest[i] === 0) { const P = v.snow.pos, V = v.snow.vel, r = Math.hypot(P[3 * i], P[3 * i + 1], P[3 * i + 2]); const vin = -(V[3 * i] * P[3 * i] + V[3 * i + 1] * P[3 * i + 1] + V[3 * i + 2] * P[3 * i + 2]) / r; lo = Math.min(lo, vin); hi = Math.max(hi, vin); }
      check('降る速さ（中心向き）は粒ごとに 0.12〜0.30 u/s', lo >= 0.12 - 0.02 && hi <= 0.30 + 0.02 && hi - lo > 0.1, [lo, hi]);
      // 着いた粒は R_P＋0.01 で止まり、3〜6 秒で（または カメラから遠くなって）カメラの見る向きの前の殻へ置き直す
      const h = L.create(8, { snow: 600 });
      let restR = null, restMax = 0, done = 0, upper = 0, early = 0;
      const landed = new Map();
      run(L, h, 30, {}, 1 / 120, (q) => {
        const P = q.snow.pos, kr = camRef(L, q), cP = kr.P;
        for (let i = 0; i < q.snow.n; i++) {
          restMax = Math.max(restMax, q.snow.rest[i]);
          if (q.snow.rest[i] > 0 && !landed.has(i)) { landed.set(i, q.t); if (restR === null) restR = len(P[3 * i], P[3 * i + 1], P[3 * i + 2]); }
          else if (q.snow.rest[i] === 0 && landed.has(i)) {
            const dt0 = q.t - landed.get(i); landed.delete(i); done++;
            if (dt0 < 3 - 0.02) early++;
            const d = [P[3 * i] - cP[0], P[3 * i + 1] - cP[1], P[3 * i + 2] - cP[2]];
            const dl = len(...d);
            if (dl >= 4.5 - 1e-4 && dl <= C.SNOW_LOCAL + 1e-4 && dot(d, kr.v) >= -1e-6) upper++;
          }
        }
      });
      check(`表面に着いた粒は r＝R_P＋0.01 で止まり（止まる時間 ≦ 6 秒）、置き直すときはカメラの見る向きの前の 4.5〜5.5 の殻へ（置き直し ${done}・殻の中 ${upper}・3 秒前にカメラから遠くなった ${early}）`, restR !== null && near(restR, C.R_P + 0.01, 1e-4) && restMax <= 6 && done >= 50 && upper === done, { restR, restMax, done, upper, early });
      // 縦長の視野（横の視野角 40°・393×852 の四角すい）に入る粒：wander 中の 10〜30 秒で 100 粒以上（置き直しは見る向きの前へ）
      const TX = Math.tan(20 * DEG), TY = TX * 852 / 393;
      const inView = (q) => {
        const k = L.camera(q), v = [(k.tx - k.x) / 5, (k.ty - k.y) / 5, (k.tz - k.z) / 5], u = [k.ux, k.uy, k.uz], rt = cross(v, u), P = q.snow.pos;
        let n = 0;
        for (let i = 0; i < q.snow.n; i++) { const d = [P[3 * i] - k.x, P[3 * i + 1] - k.y, P[3 * i + 2] - k.z], zz = dot(d, v); if (zz >= 0.1 && Math.abs(dot(d, rt)) <= TX * zz && Math.abs(dot(d, u)) <= TY * zz) n++; }
        return n;
      };
      const views = [];
      for (const sd0 of [7, 11, 23]) {
        const w = L.create(sd0, {});
        let mn = Infinity, cnt = 0;
        run(L, w, 30, {}, 1 / 120, (q, i) => { if (q.t >= 10 && i % 60 === 0 && q.mode === 'wander') { mn = Math.min(mn, inView(q)); cnt++; } });
        views.push([sd0, mn, cnt]);
      }
      check(`縦長の視野（横 40°）に入る粒が wander 中の 10〜30 秒で 100 粒以上（種 7・11・23 の最小：${views.map((x) => x[1]).join('・')}）`, views.every((x) => x[1] >= 100 && x[2] >= 10), views);
      // 置き直しは カメラの見る向きの半球・カメラから 4.5〜5.5 の殻（決まらなければ水平の前 4.5）
      const h2 = L.create(12, { snow: 2000 });
      let reN = 0, reBad = [];
      const prevP = Float32Array.from(h2.snow.pos);
      run(L, h2, 10, {}, 1 / 120, (q) => {
        const k = camRef(L, q), P = q.snow.pos;
        for (let i = 0; i < q.snow.n; i++) {
          const j = 3 * i, jump = len(P[j] - prevP[j], P[j + 1] - prevP[j + 1], P[j + 2] - prevP[j + 2]);
          if (jump > 0.5) { reN++; const d = [P[j] - k.P[0], P[j + 1] - k.P[1], P[j + 2] - k.P[2]], dl = len(...d); if (!(dl >= 4.5 - 1e-4 && dl <= C.SNOW_LOCAL + 1e-4 && dot(d, k.v) >= -1e-6)) reBad.length < 3 && reBad.push([q.t, i, dl, dot(d, k.v)]); }
          prevP[j] = P[j]; prevP[j + 1] = P[j + 1]; prevP[j + 2] = P[j + 2];
        }
      });
      check(`置き直した粒は カメラの見る向きの半球で、カメラから 4.5〜SNOW_LOCAL の所（10 秒で ${reN} 粒）`, reN > 500 && reBad.length === 0, reBad);
      // ゆらす：止まっていた粒が外へ舞う
      const g = L.create(6, {});
      run(L, g, 25);
      const rest = []; for (let i = 0; i < g.snow.n; i++) if (g.snow.rest[i] > 0) rest.push(i);
      const rad = (i) => Math.hypot(g.snow.pos[3 * i], g.snow.pos[3 * i + 1], g.snow.pos[3 * i + 2]);
      const rb = rest.map(rad);
      const e = L.step(g, { shake: true }, 1 / 60);
      run(L, g, 0.1);
      const up = rest.filter((i, k) => rad(i) > rb[k] + 0.05).length;
      check(`ゆらす：shake の出来事・止まっていた粒の 80% 以上が外へ舞い上がる（${up}/${rest.length}）`, ofType(e, 'shake').length === 1 && rest.length >= 50 && up >= 0.8 * rest.length, { rest: rest.length, up });
      const e2 = L.step(g, { shake: true }, 1 / 60);
      check('ゆらす は 0.95 秒に 1 回（SHAKE_COOL）', ofType(e2, 'shake').length === 0 && g.shakeT > 0, g.shakeT);
      run(L, g, 1);
      check('1 秒たてば また効く', ofType(L.step(g, { shake: true }, 0), 'shake').length === 1, null);
      // ゆらす：ペンギンが跳ねる・人が止まる・calm でも雪は舞う（ゆれは無し）
      const k = L.create(3, { snow: 0, calm: true });
      run(L, k, 1);
      L.step(k, { shake: true }, 0);
      check('calm の ゆらす：跳ねる（hopT＝0.6）・人が止まる（stopT＝1）・wobT と cam.shakeT は 0', k.chick.hopT === C.HOP_T && k.people.every((p) => p.stopT === C.P_STOP) && k.wobT === 0 && k.cam.shakeT === 0, [k.chick.hopT, k.wobT]);
      const k2 = L.create(3, { snow: 0 });
      run(L, k2, 1);
      L.step(k2, { shake: true }, 0);
      check('calm でない ゆらす：wobT＝WOB_T（0.9）・cam.shakeT＝0.4', k2.wobT === C.WOB_T && k2.cam.shakeT === C.CAM_SHAKE_T, [k2.wobT, k2.cam.shakeT]);
    },
  },
  {
    id: 'GL10', tier: 'full', node: true, solo: true, flaky: { why: 'Node で step の時間を測る', checks: /ms/ }, title: 'ペンギンの スノードーム：重さ（雪 2000＋人 18＋灯り 78・Node で step(1/60) の中央 0.5ms 以内・1 刻み（1/120）の中央 0.25ms 以内）',
    run({ check, root }) {
      const L = load(root);
      const s = L.create(1, {});
      const r = lcg(5);
      const inp = (i) => (i % 240 === 3 ? tapIn(randDir(r)) : { shake: i % 300 === 7, next: i % 500 === 9 });
      for (let i = 0; i < 300; i++) L.step(s, inp(i), 1 / 60);
      const ms = [];
      for (let i = 0; i < 1200; i++) { const q = inp(i); const t0 = process.hrtime.bigint(); L.step(s, q, 1 / 60); ms.push(Number(process.hrtime.bigint() - t0) / 1e6); }
      ms.sort((a, b) => a - b);
      const one = [];
      for (let i = 0; i < 600; i++) { const t0 = process.hrtime.bigint(); L.step(s, {}, 1 / 120); one.push(Number(process.hrtime.bigint() - t0) / 1e6); }
      one.sort((a, b) => a - b);
      const med = ms[600], med1 = one[300];
      check(`step(1/60) の中央 ≦ 0.5ms（${med.toFixed(3)}ms）`, med <= 0.5, med);
      check(`1 刻み（1/120）の中央 ≦ 0.25ms（${med1.toFixed(3)}ms）`, med1 <= 0.25, med1);
      const nl = L.SCENE.filter((o) => o.light).length;
      check(`灯りのある物 78（${nl}）・人 18・雪 2000`, nl === 78 && s.people.length === 18 && s.snow.n === 2000, nl);
    },
  },
  {
    id: 'GL11', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：灯り（家に近づくと light 1 回・30 秒で消える・3 秒以内のくり返しは音なし・街灯で light・木で suzu・雪だるまで snowman・教会で kane（light は出ない）・小さな木は何も出さない）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const S = L.SCENE;
      const idx = (id) => S.findIndex((o) => o.id === id);
      const at = (s, o) => L.placeChick(s, o.nx, o.ny, o.nz);
      const away = (s, o) => L.placeChick(s, -o.nx, -o.ny, -o.nz);   // 反対側
      const mine = (evs, id) => evs.filter((e) => e.id === id);
      const hi = idx('house0'), h = S[hi];
      const s = L.create(1, { snow: 0 });
      check('始めは どの灯りも消えている', s.lights.every((x) => x.t === 0 && x.cool === 0), null);
      at(s, h);
      const e1 = run(L, s, 2, holdAt(s));
      const l1 = mine(e1, 'house0');
      check('家に近づくと light 1 回（kind house・k＝0〜4）・灯りは LIGHT_HOLD（30）', l1.length === 1 && l1[0].type === 'light' && l1[0].kind === 'house' && l1[0].k === h.k && l1[0].k >= 0 && l1[0].k <= 4 && s.lights[hi].t === C.LIGHT_HOLD, [l1, s.lights[hi]]);
      away(s, h);
      const tl = s.t;
      let off = null;
      run(L, s, 31, holdAt(s), 1 / 60, (q) => { if (off === null && q.lights[hi].t === 0) off = q.t - tl; });
      check('離れても灯りは 30 秒ついていて、30 秒＋α で消える', off !== null && near(off, 30, 0.05), off);
      // 3 秒以内のくり返しは音なし
      const r = L.create(1, { snow: 0 });
      at(r, h); const a1 = mine(run(L, r, 0.3, holdAt(r)), 'house0').length;
      away(r, h); run(L, r, 0.5, holdAt(r));
      at(r, h); const a2 = mine(run(L, r, 0.3, holdAt(r)), 'house0').length;
      const t2 = r.lights[hi].t;
      away(r, h); run(L, r, 2.5, holdAt(r));
      at(r, h); const a3 = mine(run(L, r, 0.3, holdAt(r)), 'house0').length;
      check('3 秒以内に入り直しても音（light）は出ない・灯りは またつく・3 秒たてば また出る', a1 === 1 && a2 === 0 && t2 === C.LIGHT_HOLD && a3 === 1, [a1, a2, t2, a3]);
      const stay = L.create(1, { snow: 0 });
      at(stay, h);
      check('近くにいる間（8 秒）は light が 1 回だけ', mine(run(L, stay, 8, holdAt(stay)), 'house0').length === 1, null);
      // 近さは表面の距離（reach）：reach の少し外では つかない・少し中で つく
      const edge = (o, dd) => { const n = nOf(o), f = [o.fx, o.fy, o.fz], a = dd / C.R_P; return [Math.cos(a) * n[0] - Math.sin(a) * f[0], Math.cos(a) * n[1] - Math.sin(a) * f[1], Math.cos(a) * n[2] - Math.sin(a) * f[2]]; };
      const ins = L.create(1, { snow: 0 }), outS = L.create(1, { snow: 0 });
      L.placeChick(ins, ...edge(h, h.reach - 0.03)); L.placeChick(outS, ...edge(h, h.reach + 0.03));
      run(L, ins, 0.02, holdAt(ins)); run(L, outS, 0.02, holdAt(outS));
      check('近さは表面の距離 < reach（u。高さは見ない）', ins.lights[hi].t === C.LIGHT_HOLD && outS.lights[hi].t === 0, [ins.lights[hi].t, outS.lights[hi].t]);
      // 街灯・木・雪だるま・教会
      const one = (id) => { const z = L.create(1, { snow: 0 }); const o = S[idx(id)]; at(z, o); const e = mine(L.step(z, holdAt(z)(z), 1 / 120), id); return { e, t: z.lights[idx(id)].t }; };
      const lp = one('lamp3');
      check('街灯に近づくと light（kind lamp・k）', lp.e.length === 1 && lp.e[0].type === 'light' && lp.e[0].kind === 'lamp' && lp.e[0].k === S[idx('lamp3')].k && lp.t === C.LIGHT_HOLD, lp.e);
      const tr = one('tree');
      check('大きな もみの木で suzu（light ではない）', tr.e.length === 1 && tr.e[0].type === 'suzu' && tr.t === C.LIGHT_HOLD, tr.e);
      const sms = ['snowman0', 'snowman1', 'snowman2', 'snowman3'].map(one);
      check('雪だるま 4 つ とも snowman', sms.every((sm) => sm.e.length === 1 && sm.e[0].type === 'snowman' && sm.t === C.LIGHT_HOLD), sms.map((x) => x.e));
      const ch = one('church');
      check('教会で kane（light は出ない）', ch.e.length === 1 && ch.e[0].type === 'kane' && ch.t === C.LIGHT_HOLD, ch.e);
      const fi = S.findIndex((o) => o.kind === 'fir');
      const fz = L.create(1, { snow: 0 }); at(fz, S[fi]);
      const ef = run(L, fz, 1, holdAt(fz));
      check('小さな もみの木は何も出さない（灯りも 0 のまま）', fi >= 0 && mine(ef, S[fi].id).length === 0 && fz.lights[fi].t === 0, S[fi] && S[fi].id);
      check('出来事の種類は go・light・kane・suzu・snowman・shake だけ', (() => { const z = L.create(2, {}); const rr = lcg(2); const ev = run(L, z, 60, (q, i) => (i % 300 === 0 ? tapIn(randDir(rr)) : { shake: i % 400 === 9 })); return ev.length > 10 && ev.every((e) => ['go', 'light', 'kane', 'suzu', 'snowman', 'shake'].includes(e.type)); })(), null);
    },
  },
  {
    id: 'GL12', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：保存の検証（loadHelp は "1" だけ true）・町の決まり（村 6・教会 1・木 1・雪だるま 4・家 ≦ 48・街灯 24・小さな木 ≧ 60・道 3・広場 6・池 1・道と広場と物どうしの はなれ〔u〕・n と f が単位・vil・並び）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const vals = ['1', 1, true, '0', '', ' 1', '1 ', 'true', '01', null, undefined, {}, [1], '{"v":1}', 'x'.repeat(1e5)];
      let threw = false; const got = [];
      for (const v of vals) { try { got.push(L.loadHelp(v)); } catch (e) { threw = true; } }
      check('loadHelp は文字の "1" だけ true（ほかは false）・落ちない', !threw && got[0] === true && got.slice(1).every((x) => x === false), got);
      check('保存キーは snowglobe.help の 1 つ', C.HELP_KEY === 'snowglobe.help', C.HELP_KEY);
      const W = L.WORLD, S = L.SCENE;
      const cnt = {}; S.forEach((o) => { cnt[o.kind] = (cnt[o.kind] || 0) + 1; });
      check(`村 6・教会 1・木 1・雪だるま 4・家 1〜48・街灯 24・小さな木 ≧ 60・道 3・広場 6・池 1（${J(cnt)}）`,
        W.villages.length === 6 && cnt.church === 1 && cnt.tree === 1 && cnt.snowman === 4 && cnt.house >= 1 && cnt.house <= C.MAX_HOUSES && cnt.lamp === 24 && cnt.fir >= 60 &&
        W.streets.length === 3 && W.plazas.length === 6 && W.pond && near(W.pond.radU, C.POND_RAD_U, 1e-12) && near(W.pond.rad, C.POND_RAD_U / C.R_P, 1e-12) && near(len(...W.pond.n), 1, 1e-9), cnt);
      const order = ['church', 'tree', 'snowman', 'house', 'lamp', 'fir'];
      check('並び：教会→木→雪だるま→家→街灯→小さな木・id（church・tree・snowman0〜3・house0…・lamp0〜23・fir0…）・家の v は番号・k は番号 % 5', S.every((o, i) => i === 0 || order.indexOf(S[i - 1].kind) <= order.indexOf(o.kind)) && new Set(S.map((o) => o.id)).size === S.length &&
        ['house', 'lamp', 'fir', 'snowman'].every((k) => S.filter((o) => o.kind === k).every((o, i) => o.id === k + i)) && S.filter((o) => o.kind === 'house').every((o, i) => o.v === i && o.k === i % 5) && S.filter((o) => o.kind === 'lamp').every((o, i) => o.k === i % 5), S.map((o) => o.id).join());
      check('物の形：{ id, kind, v, vil, nx..fz, r, h, ayUp, reach, k, light }・n が単位・f が接平面の単位・r／h／reach が表のとおり', S.every((o) => Object.keys(o).sort().join() === 'ayUp,fx,fy,fz,h,id,k,kind,light,nx,ny,nz,r,reach,v,vil' && near(len(o.nx, o.ny, o.nz), 1, 1e-9) && near(len(o.fx, o.fy, o.fz), 1, 1e-9) && Math.abs(dot(nOf(o), [o.fx, o.fy, o.fz])) < 1e-9) &&
        J(S.find((o) => o.kind === 'church')).includes('"r":0.45,"h":0.9') && S.filter((o) => o.kind === 'house').every((o) => o.r === 0.32 && o.h === 0.8 && o.reach === 0.6 && o.light) && S.filter((o) => o.kind === 'lamp').every((o) => o.r === 0.08 && o.light) && S.filter((o) => o.kind === 'fir').every((o) => !o.light && o.reach === 0), null);
      check('灯りのある物 78（教会 1＋木 1＋雪だるま 4＋家 48＋街灯 24）', S.filter((o) => o.light).length === 78, S.filter((o) => o.light).length);
      const lights = L.create(1, {}).lights;
      check('lights と SCENE の並びが同じ', lights.length === S.length && lights.every((x, i) => x.id === S[i].id), null);
      // 村：広場 c を通る道は 2 本（k1 < k2）
      check('村 v は広場 v（[+x, −x, +y, −y, +z, −z]）・通る道 2 本（k1 < k2・c·n＝0）', W.villages.every((V, v) => J(V.n) === J(W.plazas[v]) && V.s.length === 2 && V.s[0] < V.s[1] && V.s.every((k) => Math.abs(dot(V.n, W.streets[k].n)) < 1e-12)) && J(W.plazas) === J([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]), W.villages);
      // はなれ（u）
      const bad = [];
      const streetD = (p) => Math.min(...W.streets.map((s) => C.R_P * Math.asin(Math.min(1, Math.abs(dot(p, s.n))))));
      const plazaD = (p) => Math.min(...W.plazas.map((q) => sd(L, p, q)));
      for (const o of S) {
        const n = nOf(o);
        if (o.kind === 'lamp') {
          if (!near(streetD(n), C.LAMP_OFF_U, 1e-9)) bad.push(['街灯と道', o.id, streetD(n)]);
          if (plazaD(n) < C.PLAZA_RAD_U + o.r - 1e-9) bad.push(['街灯と広場', o.id, plazaD(n)]);
          continue;
        }
        if (streetD(n) < Math.max(C.STREET_CLEAR_U, o.r + C.ROAD_GAP) - 1e-9) bad.push(['道', o.id, streetD(n)]);
        if (plazaD(n) < C.PLAZA_RAD_U + C.PLAZA_KEEP_U - 1e-9) bad.push(['広場', o.id, plazaD(n)]);
      }
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (sd(L, nOf(S[i]), nOf(S[j])) < S[i].r + S[j].r + C.ITEM_GAP - 1e-9) bad.push(['重なり', S[i].id, S[j].id]);
      for (const o of S) if (sd(L, nOf(o), W.pond.n) < o.r + C.POND_RAD_U + C.ITEM_GAP - 1e-9) bad.push(['池', o.id]);
      check('街灯を除くどの建物も道から max(STREET_CLEAR_U, r＋ROAD_GAP) 以上・広場の中心から PLAZA_RAD_U＋PLAZA_KEEP_U 以上（u）・街灯は道から LAMP_OFF_U・広場から PLAZA_RAD_U＋r 以上・どの 2 つも r の和＋0.05 以上・池に重ならない', bad.length === 0, bad.slice(0, 5));
      check(`池は村 3（−y）の広場から POND_S_U（${sd(L, W.pond.n, W.plazas[3]).toFixed(3)}）・道から ≧ STREET_CLEAR_U＋POND_RAD_U（${streetD(W.pond.n).toFixed(3)}）`, near(sd(L, W.pond.n, W.plazas[3]), C.POND_S_U, 1e-9) && streetD(W.pond.n) >= C.STREET_CLEAR_U + C.POND_RAD_U, null);
      // vil
      const vilBad = S.filter((o) => { if (!(Number.isInteger(o.vil) && o.vil >= -1 && o.vil <= 5)) return true; if (o.vil < 0) return o.kind !== 'fir'; const n = nOf(o); const ds = W.plazas.map((q) => sd(L, n, q)); return ds.indexOf(Math.min(...ds)) !== o.vil; });
      const vk = (k) => S.filter((o) => o.kind === k).map((o) => o.vil);
      check('vil は −1〜5・村の物は自分の広場がいちばん近い・林の木だけ −1・教会は村 2・木は村 4・雪だるまは村 1 に 2・村 5 に 2・街灯は村ごと 4', vilBad.length === 0 && J(vk('church')) === '[2]' && J(vk('tree')) === '[4]' && J(vk('snowman')) === '[1,1,5,5]' && [0, 1, 2, 3, 4, 5].every((v) => vk('lamp').filter((x) => x === v).length === 4) && vk('house').every((x) => x >= 0) && vk('fir').includes(-1), vilBad.map((o) => o.id).slice(0, 5));
      const perVil = [0, 1, 2, 3, 4, 5].map((v) => S.filter((o) => o.kind === 'house' && o.vil === v).length);
      check(`家は村ごと HOUSES_PER_VIL（8）まで（${perVil.join('・')}）`, perVil.every((x) => x <= C.HOUSES_PER_VIL), perVil);
      check('道は §3.6 の 3 本（n・e1・e2 が直交で e1 × e2 ＝ n）', W.streets.every((s) => near(dot(cross(s.e1, s.e2), s.n), 1, 1e-12)) && J(W.streets.map((s) => s.n)) === J([[1, 0, 0], [0, 0, 1], [0, 1, 0]]), null);
      check('物の向き f は いちばん近い道の方', S.filter((o) => o.kind !== 'lamp').every((o) => { const n = nOf(o), f = [o.fx, o.fy, o.fz]; const p = unit([n[0] + 1e-3 * f[0], n[1] + 1e-3 * f[1], n[2] + 1e-3 * f[2]]); return streetD(p) < streetD(n); }), null);
      check('WORLD は決まった手順（2 回読んでも同じ・凍っている）', Object.isFrozen(W.pond.n) && Object.isFrozen(W.plazas[0]) && Object.isFrozen(W.villages[0].s) && J(W) === J(load(root).WORLD), null);
    },
  },
  {
    id: 'GL13', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：歩く人（18 人・120 秒でいつも表面の上・自分の道から P_SIDE_U ± 0.02 u・右側通行・どの建物とも r＋0.05 以上・速さが範囲の中・前が接平面・ゆらす で 1 秒止まる・personPos が out を返す）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST, W = L.WORLD, S = L.SCENE;
      const s = L.create(1, { snow: 0 });
      const N = C.N_PEOPLE;
      const startOk = s.people.every((p, i) => {
        const v = Math.floor(i / 3), j = i % 3, V = W.villages[v], sk = j === 1 ? V.s[1] : V.s[0], st = W.streets[sk];
        let a = Math.atan2(dot(V.n, st.e2), dot(V.n, st.e1)) + (j === 2 ? -1 : 1) * C.P_START_U / C.R_P;
        a -= 2 * Math.PI * Math.floor(a / (2 * Math.PI));
        return p.s === sk && near(p.a, a, 1e-12) && (i % 2 === 0 ? p.v > 0 : p.v < 0) && near(p.side, -Math.sign(p.v) * C.P_SIDE_U / C.R_P, 1e-15) && J(p) === J(W.people0[i]);
      });
      check('18 人・始めの値は WORLD.people0（§3.7：村 floor(i/3)・道 j が 0・2 なら k1、1 なら k2・角 a_c ± P_START_U/R_P・偶数は +・side ＝ −sign(v)·P_SIDE_U/R_P）', N === 18 && s.people.length === 18 && W.people0.length === 18 && startOk, s.people.slice(0, 3));
      check('速さが範囲の中（|v|·R_P ∈ [0.10, 0.16] u/s）', s.people.every((p) => Math.abs(p.v) * C.R_P >= C.P_SPEED[0] - 1e-12 && Math.abs(p.v) * C.R_P <= C.P_SPEED[1] + 1e-12), s.people.map((p) => p.v * C.R_P));
      const bad = { surf: [], side: [], right: [], obj: [], fwd: [], move: [] };
      const out = {};
      const prev = s.people.map((p, i) => { const o = L.personPos(s, i, {}); return [o.x, o.y, o.z]; });
      let minGap = Infinity;
      const objs = S.map((b) => ({ n: nOf(b), r: b.r, id: b.id, c: Math.cos((b.r + 0.3) / C.R_P) }));
      run(L, s, 120, {}, 1 / 60, (q) => {
        for (let i = 0; i < N; i++) {
          const o = L.personPos(q, i, out), p = q.people[i], st = W.streets[p.s];
          const P = [o.x, o.y, o.z], u = unit(P);
          if (!near(len(...P), C.R_P, 1e-9) || ang(u, [o.ux, o.uy, o.uz]) > 1e-6) bad.surf.length < 3 && bad.surf.push([i, q.t]);
          const sideU = C.R_P * Math.asin(Math.abs(dot(u, st.n)));
          if (!near(sideU, C.P_SIDE_U, 0.02)) bad.side.length < 3 && bad.side.push([i, sideU]);
          const f = [o.fx, o.fy, o.fz], right = cross(f, u);   // 右 ＝ f × u
          if (!(dot(right, st.n) * dot(u, st.n) > 0)) bad.right.length < 3 && bad.right.push([i, q.t]);
          if (Math.abs(dot(f, u)) > 1e-9 || !near(len(...f), 1, 1e-9)) bad.fwd.length < 3 && bad.fwd.push([i]);
          for (const b of objs) { if (dot(u, b.n) < b.c) continue; const g = sd(L, u, b.n) - b.r; minGap = Math.min(minGap, g); if (g < 0.05) bad.obj.length < 3 && bad.obj.push([i, b.id, g]); }
          const v = len(P[0] - prev[i][0], P[1] - prev[i][1], P[2] - prev[i][2]) * 60;
          if (v > C.P_SPEED[1] + 1e-6 || v < C.P_SPEED[0] * 0.95) bad.move.length < 3 && bad.move.push([i, v]);
          prev[i] = P;
        }
      });
      check('いつも表面の上（|位置|＝R_P・上は表面の向き）', bad.surf.length === 0, bad.surf);
      check('自分の道から P_SIDE_U ± 0.02（u）', bad.side.length === 0, bad.side);
      check('右側通行（進む向きの右側に いる）', bad.right.length === 0, bad.right);
      check('前は接平面の単位', bad.fwd.length === 0, bad.fwd);
      check(`どの建物とも r＋0.05 以上はなれる（近くを通ったときの最小のすきま ${minGap.toFixed(3)}）`, bad.obj.length === 0 && minGap < 1, bad.obj);
      check('歩く速さ（1/60 秒ごと）が範囲の中', bad.move.length === 0, bad.move);
      // ゆらす で 1 秒止まる・顔を上げる（stop）
      const z = L.create(1, { snow: 0 });
      run(L, z, 1);
      L.step(z, { shake: true }, 0);
      const a0 = z.people.map((p) => p.a), ph0 = z.people.map((p) => p.ph);
      const stop = L.personPos(z, 0, {}).stop;
      run(L, z, 0.95);
      const still = z.people.every((p, i) => p.a === a0[i] && p.ph === ph0[i]);
      run(L, z, 0.2);
      check('ゆらす で全員 1 秒止まる（stop が true・角も歩きの位相も変わらない）・そのあと また歩く', stop === true && still && z.people.every((p, i) => p.a !== a0[i] && p.stopT === 0) && L.personPos(z, 0, {}).stop === false, null);
      check('歩きの位相 ph は [0, 2π)', s.people.every((p) => p.ph >= 0 && p.ph < 2 * Math.PI && Number.isFinite(p.ph)), null);
      const o = {};
      check('personPos(state, i, out) は out を書きかえて返す（x,y,z,fx,fy,fz,ux,uy,uz,ph,stop）', L.personPos(s, 17, o) === o && Object.keys(o).sort().join() === 'fx,fy,fz,ph,stop,ux,uy,uz,x,y,z', Object.keys(o));
    },
  },
  {
    id: 'GL14', tier: 'smoke', node: true, title: 'ペンギンの スノードーム：泳ぎ（go の ひれ は wander の 1.2 倍以上・入力なし 120 秒で滑空 3 回以上〔1 回 1.5〜2.5 秒・go の間は 0 回〕・上るときは pitch > 0・下るときは < 0・いつも |pitch| ≦ PITCH_MAX・mode が変わっても alt がとびはねない）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const dPh = (a, b) => { let d = b - a; if (d < 0) d += 2 * Math.PI; return d; };
      // ① go の間の ph の進みが wander の 1.2 倍以上（滑空していない刻みで比べる）
      const rate = (mode) => {
        const z = L.create(3, { snow: 0 });
        let sum = 0, n = 0;
        const far = [-z.chick.ux, -z.chick.uy, -z.chick.uz];
        if (mode === 'go') L.step(z, tapIn(unit([far[0] + 0.2, far[1] + 0.1, far[2]])), 0);
        run(L, z, 1);   // 速さが落ち着くまで
        let pv = z.chick.ph;
        run(L, z, 8, {}, 1 / 120, (q) => { if (q.mode === mode && q.chick.glideT === 0) { sum += dPh(pv, q.chick.ph); n++; } pv = q.chick.ph; });
        return n > 300 ? sum / n * 120 / (2 * Math.PI) : NaN;
      };
      const rg = rate('go'), rw = rate('wander');
      check(`① go の間の ひれの進み（${rg.toFixed(2)} 回/秒）が wander（${rw.toFixed(2)} 回/秒）の 1.2 倍以上`, rg >= 1.2 * rw && rw > 0.5, { rg, rw });
      check('① calm は ひれが STROKE_CALM 倍', (() => { const a = L.create(3, { snow: 0 }), b = L.create(3, { snow: 0, calm: true }); a.chick.glideNext = b.chick.glideNext = 99; let pa = a.chick.ph, pb = b.chick.ph, sa = 0, sb = 0; for (let i = 0; i < 120; i++) { L.step(a, {}, 1 / 120); L.step(b, {}, 1 / 120); sa += dPh(pa, a.chick.ph); sb += dPh(pb, b.chick.ph); pa = a.chick.ph; pb = b.chick.ph; } return near(sb / sa, C.STROKE_CALM, 0.02); })(), null);
      // ② 入力なし 120 秒：滑空 3 回以上・1 回 1.5〜2.5 秒
      const gl = { few: [], dur: [], swim: [] };
      let total = 0;
      for (let sd0 = 1; sd0 <= 6; sd0++) {
        const z = L.create(sd0, { snow: 0 });
        let k = 0, startT = null, minSpeedG = Infinity;
        run(L, z, 120, {}, 1 / 120, (q) => {
          const g = q.chick.glideT > 0;
          if (g && startT === null) { startT = q.t; k++; }
          if (g) minSpeedG = Math.min(minSpeedG, q.chick.speed);
          if (!g && startT !== null) { const d = q.t - startT; if (d < C.GLIDE_T[0] - 0.02 || d > C.GLIDE_T[1] + 0.02) gl.dur.push([sd0, startT, d]); startT = null; }
        });
        total += k;
        if (k < 3) gl.few.push([sd0, k]);
      }
      check(`② 入力なし 120 秒で滑空が 3 回以上（6 種で ${total} 回）・1 回 GLIDE_T（1.5〜2.5 秒）`, gl.few.length === 0 && gl.dur.length === 0, gl);
      // ② go の間は 滑空しない（30 秒 go を続ける）
      const g2 = L.create(2, { snow: 0 });
      g2.chick.glideNext = 0.01;
      let goT = 0, glideInGo = 0, nextFrozen = true;
      const r2 = lcg(17);
      run(L, g2, 30, (q, i) => (q.mode !== 'go' || i % 300 === 0 ? tapIn(randDir(r2)) : {}), 1 / 120, (q) => { if (q.mode === 'go') { goT++; if (q.chick.glideT > 0) glideInGo++; } });
      const g3 = L.create(2, { snow: 0 });
      L.step(g3, tapIn([-g3.chick.ux, -g3.chick.uy + 0.3, -g3.chick.uz]), 0);
      const gn0 = g3.chick.glideNext;
      run(L, g3, 5, {}, 1 / 120, (q) => { if (q.mode === 'go' && q.chick.glideNext !== gn0) nextFrozen = false; });
      check(`② go の間は 滑空しない（go の刻み ${goT}・その間の滑空 ${glideInGo}）・glideNext も減らさない`, goT > 2000 && glideInGo === 0 && nextFrozen, { goT, glideInGo, nextFrozen });
      // ③ うねりで上る所 pitch > 0・下る所 < 0 ／ ④ |pitch| ≦ PITCH_MAX ／ ⑤ mode が変わっても alt がとびはねない
      const W = Math.round(0.3 * 120);
      const p3 = { up: [], down: [] }, p4 = [], p5 = [];
      let nUp = 0, nDown = 0, nMode = 0, max5 = 0;
      for (let sd0 = 1; sd0 <= 8; sd0++) {
        const z = L.create(sd0, { snow: 0 });
        const r = lcg(sd0 * 53);
        const rates = [];
        let prevAlt = z.chick.alt, prevMode = z.mode, sinceMode = 99, hopRecent = 99, prevFree = true;
        const shakeOn = sd0 > 4;   // 半分は ゆらす（hop）も入れる
        run(L, z, 60, (q, i) => (r() < 0.003 ? tapIn(randDir(r)) : { next: r() < 0.002, shake: shakeOn && r() < 0.004 }), 1 / 120, (q) => {
          const c = q.chick, d = c.alt - prevAlt;
          hopRecent = c.hopT > 0 ? 0 : hopRecent + 1;
          rates.push(hopRecent === 0 ? NaN : d * 120);
          if (rates.length > W) rates.shift();
          if (Math.abs(c.pitch) > C.PITCH_MAX + 1e-12 || !Number.isFinite(c.pitch)) p4.length < 3 && p4.push([sd0, q.t, c.pitch]);
          if (rates.length === W && hopRecent > W) {
            if (rates.every((x) => x > 0.03)) { nUp++; if (!(c.pitch > 0)) p3.up.length < 3 && p3.up.push([sd0, q.t, c.pitch]); }
            if (rates.every((x) => x < -0.03)) { nDown++; if (!(c.pitch < 0)) p3.down.length < 3 && p3.down.push([sd0, q.t, c.pitch]); }
          }
          if (q.mode !== prevMode) { sinceMode = 0; nMode++; } else sinceMode++;
          // mode が変わってから 0.5 秒：hop の間と、floor（物のそば）で押し上げられている刻みは除く
          const free = Math.abs(c.alt - Math.min(c.altBase + swimOf(c), C.ALT_MAX)) < 1e-12;
          if (sinceMode <= 60 && c.hopT <= 0 && hopRecent > 0 && free && prevFree) {
            max5 = Math.max(max5, Math.abs(d));
            if (Math.abs(d) > 0.02) p5.length < 3 && p5.push([sd0, q.t, q.mode, d]);
          }
          prevFree = free;
          prevAlt = c.alt; prevMode = q.mode;
        });
      }
      check(`③ 上る所（alt の増え方 > 0.03 u/s が 0.3 秒以上・hop の間を除く）では pitch > 0（${nUp} 刻み）`, p3.up.length === 0 && nUp > 500, p3.up);
      check(`③ 下る所（< −0.03 u/s が 0.3 秒以上）では pitch < 0（${nDown} 刻み）`, p3.down.length === 0 && nDown > 500, p3.down);
      check('④ いつも |pitch| ≦ PITCH_MAX（ゆらす・タップ込み）', p4.length === 0, p4);
      check(`⑤ mode が変わっても alt がとびはねない（変わってから 0.5 秒の 1 刻みの差 ≦ 0.02・最大 ${max5.toFixed(4)}・hop の間と 物のそばの floor で押し上げられている刻みは除く・mode の変わり ${nMode} 回）`, p5.length === 0 && nMode >= 40, p5);
    },
  },
];

// ---- 単体で流す：node tests/cases/snowglobe-logic.mjs [ID...] ----
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const only = process.argv.slice(2);
  let ng = 0;
  for (const t of tests) {
    if (only.length && !only.includes(t.id)) continue;
    const fails = [];
    let n = 0;
    const t0 = Date.now();
    try { await t.run({ root, tier: 'full', check: (name, ok, detail) => { n++; if (!ok) fails.push({ name, detail }); return !!ok; } }); } catch (e) { fails.push({ name: '例外', detail: e.stack }); }
    console.log(`${fails.length ? 'NG' : 'OK'} ${t.id}（${n} 件・${Date.now() - t0}ms）`);
    for (const f of fails) console.log('   × ' + f.name + '\n     ' + JSON.stringify(f.detail).slice(0, 1500));
    if (fails.length) ng++;
  }
  process.exit(ng ? 1 : 0);
}
