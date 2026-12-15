// GL: ひよこの スノードーム「ちいさな ほし」の計算ロジック（Node で games/snowglobe/logic.js を直接読む。ブラウザ不要）
//   約束 docs/snowglobe-contract.md（第 2 版）§3・§4.2・§8.1。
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
// ひよこを その場に止めておく（毎回 q を戻す。stepLights は 1 刻みぶんだけ進んだ所で測る）
const holdAt = (s) => { const Q = Float64Array.from(s.chick.q); return (q) => { q.chick.q.set(Q); return {}; }; };
const tapIn = (p) => ({ tap: true, tx: p[0], ty: p[1], tz: p[2] });

export const tests = [
  {
    id: 'GL1', tier: 'smoke', node: true, title: 'スノードーム：API 11 個と状態の形（§4.2）・決定的（同じ種と入力で state が全部同じ・dt の分け方で同じ・ちがう種でちがう雪）・Math.random を呼ばない',
    run({ check, root }) {
      const L = load(root);
      const names = ['CONST', 'WORLD', 'SCENE', 'camera', 'create', 'loadHelp', 'personPos', 'placeChick', 'raySphere', 'setSnowCount', 'step'];
      check('公開する物が §4.2 の 11 個だけ・凍っている・WORLD.items === SCENE（curve・ground は無い）', Object.keys(L).sort().join() === names.slice().sort().join() && Object.isFrozen(L) && Object.isFrozen(L.CONST) && Object.isFrozen(L.WORLD) && Object.isFrozen(L.SCENE) && L.SCENE.every(Object.isFrozen) && L.WORLD.items === L.SCENE && Object.isFrozen(L.WORLD.streets[0].n) && Object.isFrozen(L.WORLD.people0[0]), Object.keys(L));
      const s = L.create(1, {});
      const keys = (o) => Object.keys(o).sort().join(',');
      check('state の形が §4.2 のとおり（v:2・mode・goal・recent・chick・cam・snow・lights・people・shakeT・wobT）',
        s.v === 2 && keys(s) === 'acc,calm,cam,chick,goal,lights,mode,people,recent,rng,shakeT,snow,t,v,wobT,wph1,wph2' &&
        keys(s.goal) === 'k,t,x,y,z' && s.recent instanceof Int16Array && s.recent.length === 4 &&
        keys(s.chick) === 'alt,altBase,fx,fy,fz,hopT,ph,q,speed,tiltT,ux,uy,uz,x,y,yawRate,z' && s.chick.q instanceof Float64Array && s.chick.q.length === 4 &&
        keys(s.cam) === 'Fx,Fy,Fz,Ux,Uy,Uz,beta,d,shakeT' &&
        s.snow.pos instanceof Float32Array && s.snow.vel instanceof Float32Array && s.snow.rest instanceof Float32Array && s.snow.pos.length === 3 * s.snow.n && s.snow.rest.length === s.snow.n &&
        s.lights.length === L.SCENE.length && s.lights.every((x, i) => x.id === L.SCENE[i].id && x.t === 0 && x.cool === 0) &&
        s.people.length === 8 && s.people.every((p) => keys(p) === 'a,ph,s,side,stopT,v') && badNums(s).length === 0,
      [keys(s), keys(s.chick), keys(s.cam), keys(s.goal)]);
      const ch = L.SCENE.find((o) => o.kind === 'church'), tr = L.SCENE.find((o) => o.kind === 'tree');
      const left = cross(U(s.chick), F(s.chick));
      check('始め：教会の上空・前は大きな もみの木の方・alt 基準は ALT_CRUISE・速さ V_CRUISE・wander・目当ては木・STEP＝1/120',
        ang(U(s.chick), nOf(ch)) < 1e-9 && dot(F(s.chick), nOf(tr)) > 0 && Math.abs(dot(left, nOf(tr))) < 1e-9 && s.chick.altBase === L.CONST.ALT_CRUISE && s.chick.speed === L.CONST.V_CRUISE &&
        s.mode === 'wander' && s.goal.k === L.SCENE.indexOf(tr) && L.CONST.STEP === 1 / 120, [s.chick, s.goal]);
      // 同じ種・同じ入力の列（タップ・つぎへ・ゆらす）なら全部同じ
      const play = (seed) => { const r = lcg(99); const st = L.create(seed, {}); run(L, st, 12, (q, i) => (i % 97 === 5 ? tapIn(randDir(r)) : { next: i % 211 === 50, shake: i % 290 === 100 })); return st; };
      const a = play(7), b = play(7), c = play(8);
      check('同じ種・同じ入力なら 12 秒後の state が全部同じ（雪の配列も）', snap(a) === snap(b), null);
      check('ちがう種なら雪がちがう', J(Array.from(c.snow.pos.slice(0, 30))) !== J(Array.from(a.snow.pos.slice(0, 30))), null);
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
      check('t は STEP の刻みで進む（1/60 で 60 回＝1 秒・acc は STEP 未満）', (() => { const z = L.create(1, {}); run(L, z, 1); return near(z.t, 1, 1e-9) && z.acc >= 0 && z.acc < L.CONST.STEP; })(), null);
      const orig = Math.random; let called = 0;
      Math.random = () => { called++; return orig(); };
      try { play(5); L.create(9, { calm: true }); } finally { Math.random = orig; }
      check('Math.random を 1 回も呼ばない（乱数は state.rng だけ）', called === 0, called);
    },
  },
  {
    id: 'GL2', tier: 'smoke', node: true, title: 'スノードーム：自動で飛ぶ（入力なし 120 秒：alt が [ALT_MIN, ALT_MAX]・速さ ≧ 0.3・寄り道 4 か所以上で同じ所へ続けて行かない・40 秒以上 着かないことが無い・どの 3 秒でも alt の幅 ≧ 0.1・はねが進み続ける）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const bad = { alt: [], speed: [], visits: [], repeat: [], gap: [], bob: [], ph: [] };
      let church = 0, total = 0;
      for (let sd0 = 1; sd0 <= 6; sd0++) {
        const s = L.create(sd0, { snow: 0 });
        const alts = [], arrive = [];
        let prevMode = s.mode, prevPh = s.chick.ph, lastArr = 0, maxGap = 0;
        run(L, s, 120, {}, 1 / 60, (q) => {
          const c = q.chick;
          if (!(c.alt >= C.ALT_MIN - 1e-12 && c.alt <= C.ALT_MAX + 1e-12)) bad.alt.length < 3 && bad.alt.push([sd0, q.t, c.alt]);
          if (!(c.speed >= 0.3)) bad.speed.length < 3 && bad.speed.push([sd0, q.t, c.speed]);
          alts.push(c.alt);
          if (q.mode === 'circle' && prevMode !== 'circle') { arrive.push(q.goal.k); maxGap = Math.max(maxGap, q.t - lastArr); lastArr = q.t; }
          prevMode = q.mode;
          let dph = c.ph - prevPh; if (dph < 0) dph += 2 * Math.PI;
          if (!(dph > 0.1 && c.ph >= 0 && c.ph < 2 * Math.PI)) bad.ph.length < 3 && bad.ph.push([sd0, q.t, dph]);
          prevPh = c.ph;
        });
        maxGap = Math.max(maxGap, s.t - lastArr);
        if (arrive.length < 4) bad.visits.push([sd0, arrive]);
        for (let i = 1; i < arrive.length; i++) if (arrive.slice(Math.max(0, i - 4), i).includes(arrive[i])) bad.repeat.push([sd0, arrive]);
        if (maxGap > 40) bad.gap.push([sd0, maxGap]);
        for (let i = 0; i + 180 <= alts.length; i += 30) { const w = alts.slice(i, i + 180); const span = Math.max(...w) - Math.min(...w); if (span < 0.1) { bad.bob.length < 3 && bad.bob.push([sd0, i / 60, span]); } }
        church += arrive.filter((k) => L.SCENE[k].kind === 'church').length; total += arrive.length;
      }
      check('① alt はいつも [ALT_MIN 0.45, ALT_MAX 1.30]', bad.alt.length === 0, bad.alt);
      check('② 速さ ≧ 0.3（止まらない）', bad.speed.length === 0, bad.speed);
      check('③ 120 秒で寄り道 4 か所以上', bad.visits.length === 0, bad.visits);
      check('③ 同じ所へ続けて行かない（直前 4 か所は選ばない）', bad.repeat.length === 0, bad.repeat);
      check('④ 40 秒以上 着かないことが無い', bad.gap.length === 0, bad.gap);
      check('⑤ どの 3 秒でも alt の幅 ≧ 0.1（ゆらゆら）', bad.bob.length === 0, bad.bob);
      check('⑥ はねの位相 ph が刻みごとに進み続ける（[0, 2π)）', bad.ph.length === 0, bad.ph);
      check('寄り道が着いた所はどれも灯りのある物（空振りでない：6 種×120 秒で 30 か所以上）', total >= 30, { total, church });
      // 寄り道の選び方：教会は重み 2 倍・近い所ほど選ばれやすい（next で 600 回選ばせる）
      const s = L.create(11, { snow: 0 });
      const cnt = new Map(); let nearSum = 0;
      for (let i = 0; i < 600; i++) { L.step(s, { next: true }, 0); cnt.set(s.goal.k, (cnt.get(s.goal.k) || 0) + 1); nearSum += ang(U(s.chick), goalV(s)); }
      const meanAng = nearSum / 600;
      check('next で選ぶ目当ては灯りのある物だけ・近い所が多い（平均の角 < 1.4 rad）', [...cnt.keys()].every((k) => k >= 0 && L.SCENE[k].light) && meanAng < 1.4, { meanAng, kinds: cnt.size });
    },
  },
  {
    id: 'GL3', tier: 'smoke', node: true, title: 'スノードーム：球面の決まり（10 分で |q|＝1・|足もと|＝R_P＋alt・u·f≈0・極を通っても数が飛ばない・yawRate > 0 で左へ回る）',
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
      check('1/60 秒で 0.1 より飛ばない（とびはねない。物へ近づくときの floor の上がりは 0.05 前後）', bad.jump.length === 0, bad.jump);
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
        if (minA < 0.2) passed++;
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
    id: 'GL4', tier: 'smoke', node: true, title: 'スノードーム：タップ（go 1 回・表面の距離÷V_GO＋5 秒以内に着く・6 秒 circle で目当てから 0.6 以内・そのあと wander・途中のタップで上書き・真下ならすぐ circle・NaN と長さ 0 は無視・家の吸い付き・種 50 通りで全部着く・next で目当てが変わる）',
    run({ check, root, tier }) {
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
      check('① go が 1 回（目当ての点＝R_P の表面・k＝−1）・mode go', go.length === 1 && go[0].k === -1 && near(len(go[0].x, go[0].y, go[0].z), C.R_P, 1e-9) && ang([go[0].x, go[0].y, go[0].z], P) < 1e-9 && s.mode === 'go', [go, s.mode]);
      let arrT = null, inCircle = [], circleEnd = null;
      const t0 = s.t;
      run(L, s, 40, {}, 1 / 60, (q) => {
        const same = ang(goalV(q), P) < 1e-9;
        if (arrT === null && q.mode === 'circle' && same) arrT = q.t - t0;
        if (arrT !== null && circleEnd === null) { if (q.mode === 'circle' && same) inCircle.push(sd(L, U(q.chick), P)); else circleEnd = q.t - t0 - arrT; }
      });
      check(`② 表面の距離 ÷ V_GO ＋ 5 秒以内に着く（距離 ${D.toFixed(2)}）`, arrT !== null && arrT <= D / C.V_GO + 5, { arrT, lim: D / C.V_GO + 5 });
      check('③ 着いたら 6 秒 circle・その間 目当てから 0.6 以内', circleEnd !== null && near(circleEnd, 6, 0.03) && Math.max(...inCircle) <= 0.6, { circleEnd, max: Math.max(...inCircle) });
      check('④ そのあと wander（次の寄り道へ・目当ては灯りのある物）', circleEnd !== null && s.goal.k >= 0 && L.SCENE[s.goal.k].light, [s.mode, s.goal.k]);
      // ⑤ 途中のタップで目当てが変わる
      const m = L.create(2, { snow: 0 });
      const A = freePoint(r), B = freePoint(r);
      L.step(m, tapIn(A), 1 / 60); run(L, m, 1);
      const e5 = L.step(m, tapIn(B), 1 / 60);
      check('⑤ go の途中のタップで目当てが変わる（go がまた出る）', ofType(e5, 'go').length === 1 && ang(goalV(m), B) < 1e-9 && m.mode === 'go', [m.mode, goalV(m)]);
      // ⑥ 真下ならすぐ circle（go も出る）
      const b = L.create(3, { snow: 0 });
      L.placeChick(b, ...freePoint(r));
      const e6 = L.step(b, tapIn(U(b.chick)), 0);
      check('⑥ ひよこの真下のタップ：go が出て すぐ circle（goal.t＝6）', ofType(e6, 'go').length === 1 && b.mode === 'circle' && b.goal.t === C.CIRCLE_T_TAP, [b.mode, b.goal.t]);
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
      const inK = w.goal.k, inPt = ang(goalV(w), hn) < 1e-9, inRecent = Array.from(w.recent).includes(hi), goK = e8[0] && e8[0].k;
      // 外：家から十分はなれ、どの灯りの物の吸い付きにも入らない点
      let outP = null;
      for (let dd = h.r + C.TAP_SNAP + 0.02; dd < 1.5 && !outP; dd += 0.02) for (const sg of [1, -1]) { const a = dd / C.R_P * sg; const p = unit([Math.cos(a) * hn[0] + Math.sin(a) * hf[0], Math.cos(a) * hn[1] + Math.sin(a) * hf[1], Math.cos(a) * hn[2] + Math.sin(a) * hf[2]]); if (L.SCENE.every((o) => !o.light || sd(L, p, nOf(o)) >= o.r + C.TAP_SNAP)) { outP = p; break; } }
      L.step(w, tapIn(outP), 0);
      check('⑧ 家の r ＋ TAP_SNAP の中のタップは その家が目当て（goal.k・家の点・recent・go の k）・外なら k＝−1 でタップの点', inK === hi && inPt && inRecent && goK === hi && outP && w.goal.k === -1 && ang(goalV(w), outP) < 1e-9, { inK, hi, inPt, inRecent, goK, k: w.goal.k });
      // ⑨ 種 50 通り×ランダムな点で全部着く
      check('⑨ 回れる半径の保証：V_CIRCLE ÷ TURN_MAX ≦ ARRIVE', C.V_CIRCLE / C.TURN_MAX <= C.ARRIVE, C.V_CIRCLE / C.TURN_MAX);
      const miss = [], never = [];
      let worst = 0;
      const N = tier === 'full' ? 50 : 50;
      for (let k = 1; k <= N; k++) {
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
    id: 'GL5', tier: 'smoke', node: true, title: 'スノードーム：raySphere（当たる・外れる・後ろ・接する・原点が中・NaN・d の長さ 0。近い方の交点）',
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
        const o = randDir(r).map((v) => v * (3 + r() * 6)), d = randDir(r), R = 1 + r() * 1.5, t = rs(...o, ...d, R);
        if (t >= 0) { const p = o.map((v, k) => v + d[k] * t); if (!near(len(...p), R, 1e-9)) ok = false; for (let k = 1; k < 20; k++) { const s2 = t * k / 20; if (len(...o.map((v, j) => v + d[j] * s2)) < R - 1e-9) ok = false; } }
      }
      check('当たった点は球の上・それより手前に球の中の点が無い（近い方。300 本）', ok, null);
    },
  },
  {
    id: 'GL6', tier: 'smoke', node: true, title: 'スノードーム：境界（種 20〔full は 200〕× 60 秒・でたらめなタップ・ゆらす・next：頭がいつも中心から 3.85 以内・物のふち＋0.10 の中では alt ≧ h＋0.2・数が有限）',
    run({ check, root, tier }) {
      const L = load(root);
      const C = L.CONST;
      const seeds = tier === 'full' ? 200 : 20;
      const bad = { head: [], obj: [], nan: [] };
      let over = 0, maxHead = 0;
      const objs = L.SCENE.map((o) => ({ n: nOf(o), r: o.r, h: o.h, id: o.id }));
      for (let s0 = 1; s0 <= seeds; s0++) {
        const s = L.create(s0, { snow: 8 });
        const r = lcg(s0 * 7919);
        run(L, s, 60, (q, i) => (r() < 0.01 ? tapIn(randDir(r)) : { shake: r() < 0.01, next: r() < 0.003 }), 1 / 60, (q) => {
          const c = q.chick;
          if (badNums(q).length) { bad.nan.length < 3 && bad.nan.push([s0, q.t, badNums(q)]); return; }
          const head = len(c.x, c.y, c.z) + C.CHICK_H * C.CHICK_SCALE;
          maxHead = Math.max(maxHead, head);
          if (head > 3.85 + 1e-9) bad.head.length < 3 && bad.head.push([s0, q.t, head]);
          const u = U(c);
          for (const o of objs) {
            const d = sd(L, u, o.n);
            if (d < o.r + 0.10) { over++; if (c.alt < o.h + 0.2 - 1e-9) bad.obj.length < 3 && bad.obj.push([s0, q.t, o.id, d, c.alt]); }
          }
        });
      }
      check('数がいつも有限', bad.nan.length === 0, bad.nan);
      check(`頭（足もと＋0.32×1.6）がいつも中心から 3.85 以内（最大 ${maxHead.toFixed(3)}）`, bad.head.length === 0, bad.head);
      check('物のふち＋0.10 の中では alt ≧ h ＋ 0.2', bad.obj.length === 0, bad.obj);
      check('空振りでない：物のふち＋0.10 の中を通った刻みがある', over > 100, over);
    },
  },
  {
    id: 'GL7', tier: 'smoke', node: true, title: 'スノードーム：カメラ（中心から CAM_DIST ± 0.2・ひよこへの向きと見る向き ≦ 25°・見る向きの回る速さ ≦ 0.9 rad/s・circle の 6 秒で F の変わり ≦ 20°・ゆらす で 0.4 秒ゆれる・calm はゆれない・上は見る向きに直交で長さ 1・out を返す）',
    run({ check, root, tier }) {
      const L = load(root);
      const C = L.CONST;
      const bad = { r: [], a: [], w: [], up: [], nan: [] };
      let maxA = 0, maxW = 0;
      const seeds = tier === 'full' ? 20 : 6;
      const out = {};
      for (let s0 = 1; s0 <= seeds; s0++) {
        const s = L.create(s0, { snow: 8 });
        const r = lcg(s0 * 31);
        let pv = null;
        run(L, s, 60, (q, i) => (r() < 0.006 ? tapIn(randDir(r)) : { shake: r() < 0.005, next: r() < 0.003 }), 1 / 60, (q) => {
          const k = L.camera(q, out);
          if (badNums(k).length) { bad.nan.length < 3 && bad.nan.push([s0, q.t]); return; }
          const R = len(k.x, k.y, k.z);
          if (Math.abs(R - C.CAM_DIST) > 0.2) bad.r.length < 3 && bad.r.push([s0, q.t, R]);
          const v = unit([k.tx - k.x, k.ty - k.y, k.tz - k.z]), c = q.chick;
          const a = ang([c.x - k.x, c.y - k.y, c.z - k.z], v);
          maxA = Math.max(maxA, a);
          if (a > 25 * DEG) bad.a.length < 3 && bad.a.push([s0, q.t, a / DEG]);
          if (Math.abs(dot(v, [k.ux, k.uy, k.uz])) > 1e-9 || !near(len(k.ux, k.uy, k.uz), 1, 1e-9)) bad.up.length < 3 && bad.up.push([s0, q.t]);
          if (pv && q.cam.shakeT === 0) { const w = ang(pv, v) * 60; maxW = Math.max(maxW, w); if (w > 0.9) bad.w.length < 3 && bad.w.push([s0, q.t, w]); }
          pv = v;
        });
      }
      check('数がいつも有限', bad.nan.length === 0, bad.nan);
      check('① カメラはいつも中心から CAM_DIST（8.5）± 0.2', bad.r.length === 0, bad.r);
      check(`② ひよこへの向きと見る向きの角 ≦ 25°（最大 ${(maxA / DEG).toFixed(1)}°）`, bad.a.length === 0, bad.a);
      check(`③ 見る向きの回る速さ ≦ 0.9 rad/s（ゆれていない刻み・最大 ${maxW.toFixed(3)}）`, bad.w.length === 0 && maxW > 0.01, bad.w);
      check('⑥ 上の向きは見る向きに直交・長さ 1', bad.up.length === 0, bad.up);
      // ④ circle の 6 秒で F の変わり ≦ 20°
      const c4 = L.create(3, { snow: 0 });
      run(L, c4, 2);
      L.step(c4, tapIn(U(c4.chick)), 0);
      const F0 = [c4.cam.Fx, c4.cam.Fy, c4.cam.Fz];
      let maxF = 0;
      run(L, c4, 5.9, {}, 1 / 60, (q) => { if (q.mode === 'circle') maxF = Math.max(maxF, ang(F0, [q.cam.Fx, q.cam.Fy, q.cam.Fz])); });
      check(`④ circle の 6 秒でカメラの F の変わり ≦ 20°（${(maxF / DEG).toFixed(1)}°）・その間 ひよこは回る`, c4.mode === 'circle' && maxF <= 20 * DEG, maxF / DEG);
      // wander では F が ひよこの f を追う（④ の空振り防止）
      const c5 = L.create(3, { snow: 0 });
      c5.cam.Fx = -c5.chick.fx; c5.cam.Fy = -c5.chick.fy; c5.cam.Fz = -c5.chick.fz;
      const tl = cross(U(c5.chick), F(c5.chick));
      c5.cam.Fx += 0.3 * tl[0]; c5.cam.Fy += 0.3 * tl[1]; c5.cam.Fz += 0.3 * tl[2];
      run(L, c5, 6);
      check('wander の間は F が ひよこの f を追う（6 秒で 30° 以内へ）', c5.mode !== 'circle' && ang([c5.cam.Fx, c5.cam.Fy, c5.cam.Fz], F(c5.chick)) < 30 * DEG, ang([c5.cam.Fx, c5.cam.Fy, c5.cam.Fz], F(c5.chick)) / DEG);
      // 止まったカメラ：位置 ＝ d·(cos β·U − sin β·F)・見る点 ＝ LOOK_K·足もと
      const z = L.create(1, { snow: 0 });
      const k = L.camera(z), m = z.cam, cb = Math.cos(C.CAM_BETA), sb = Math.sin(C.CAM_BETA);
      check('位置 ＝ d·(cos β·U − sin β·F)・見る点 ＝ LOOK_K·足もと', near(k.x, C.CAM_DIST * (cb * m.Ux - sb * m.Fx), 1e-12) && near(k.y, C.CAM_DIST * (cb * m.Uy - sb * m.Fy), 1e-12) && near(k.tx, C.LOOK_K * z.chick.x, 1e-12) && near(k.tz, C.LOOK_K * z.chick.z, 1e-12), k);
      // ⑤ ゆらす
      const a = L.create(1, { snow: 0 }), b = L.create(1, { snow: 0, calm: true });
      run(L, a, 1); run(L, b, 1);
      L.step(a, { shake: true }, 1 / 60); L.step(b, { shake: true }, 1 / 60);
      const base = (q) => { const cb2 = Math.cos(q.cam.beta), sb2 = Math.sin(q.cam.beta), d = q.cam.d; return [d * (cb2 * q.cam.Ux - sb2 * q.cam.Fx), d * (cb2 * q.cam.Uy - sb2 * q.cam.Fy), d * (cb2 * q.cam.Uz - sb2 * q.cam.Fz)]; };
      const ka = L.camera(a), kb = L.camera(b), ba = base(a), bb = base(b);
      const da = len(ka.x - ba[0], ka.y - ba[1], ka.z - ba[2]), db = len(kb.x - bb[0], kb.y - bb[1], kb.z - bb[2]);
      check('⑤ ゆらす でカメラが 0.4 秒ゆれる（ずれ 0 < d ≦ 0.1√3）・calm はゆれない（cam.shakeT 0・ずれ 0）', a.cam.shakeT > 0.35 && a.cam.shakeT <= 0.4 && da > 1e-4 && da <= 0.1 * Math.sqrt(3) + 1e-9 && b.cam.shakeT === 0 && db < 1e-12, [a.cam.shakeT, da, b.cam.shakeT, db]);
      run(L, a, 0.5);
      const ka2 = L.camera(a), ba2 = base(a);
      check('0.4 秒でゆれが止まる', a.cam.shakeT === 0 && len(ka2.x - ba2[0], ka2.y - ba2[1], ka2.z - ba2[2]) < 1e-12, a.cam.shakeT);
      // ⑦ out
      const o = {};
      const ret = L.camera(z, o), fresh = L.camera(z);
      check('⑦ camera(state, out) は out を書きかえて返す・省くと新しく作る（x,y,z,tx,ty,tz,ux,uy,uz）', ret === o && fresh !== o && Object.keys(fresh).sort().join() === 'tx,ty,tz,ux,uy,uz,x,y,z' && J(ret) === J(fresh), Object.keys(fresh));
    },
  },
  {
    id: 'GL8', tier: 'smoke', node: true, title: 'スノードーム：数値が暴れない（dt＝NaN・負・Infinity・10 秒・文字、入力＝NaN・文字・null・±1e9 でも全部有限・時間は 1 回 0.1 秒まで・壊れた q・alt・mode・cam を直す）',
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
      // 壊れた数を直す
      const br = L.create(1, {});
      br.chick.q[0] = NaN; br.chick.alt = Infinity; br.chick.altBase = NaN; br.chick.speed = NaN; br.chick.yawRate = -Infinity; br.mode = 'fly'; br.cam.Ux = NaN; br.cam.d = NaN; br.t = NaN; br.acc = -5; br.goal.x = NaN;
      let ok = true;
      try { L.step(br, {}, 1 / 60); } catch (e) { ok = false; }
      check('外から壊された q・alt・speed・yawRate・mode・cam・t でも落ちず、有限に戻す（mode は wander）', ok && badNums(br).length === 0 && br.mode === 'wander' && near(Math.hypot(...br.chick.q), 1, 1e-9) && br.chick.alt >= C.ALT_MIN && br.chick.alt <= C.ALT_MAX && br.cam.d === C.CAM_DIST, badNums(br));
      const z0 = L.create(1, {}); z0.chick.q.fill(0);
      L.step(z0, {}, 1 / 60);
      check('q の長さが 0（0.5 未満）なら始めの形（教会の上）に戻す', near(Math.hypot(...z0.chick.q), 1, 1e-9) && ang(U(z0.chick), nOf(L.SCENE[0])) < 0.05, Array.from(z0.chick.q));
      const ev = L.step(null, {}, 1 / 60), ev2 = L.step({}, {}, 1 / 60);
      check('state が null・空でも落ちず、空の出来事を返す', Array.isArray(ev) && ev.length === 0 && Array.isArray(ev2) && ev2.length === 0, null);
      check('camera() の出す物は有限', badNums(L.camera(L.create(1, {}))).length === 0, null);
      check('placeChick：数でない・長さ 0 なら false で何もしない・数なら true でその向きの上空（alt 基準 ALT_CRUISE・カメラも合わせる）', (() => {
        const p = L.create(1, { snow: 0 }), before = snap(p);
        const f = [L.placeChick(p, NaN, 0, 1), L.placeChick(p, 0, 0, 0), L.placeChick(p, 'a', 1, 0), L.placeChick(null, 1, 0, 0)];
        const same = snap(p) === before;
        const okT = L.placeChick(p, 0, -3, 0.01);
        return f.every((x) => x === false) && same && okT === true && ang(U(p.chick), [0, -1, 0.0033]) < 1e-3 && p.chick.altBase === C.ALT_CRUISE && near(p.cam.Uy, p.chick.uy, 1e-12) && p.mode === 'wander' && badNums(p).length === 0;
      })(), null);
    },
  },
  {
    id: 'GL9', tier: 'smoke', node: true, title: 'スノードーム：雪（数が変わらない・既定 2000・calm 800・上限 3000・全部 R_P ≦ r ≦ 3.92・中心へ降りる・着いた粒は 3〜6 秒で [3.3, 3.9] から降り直す・ゆらす で止まっていた粒の 80% 以上が外へ舞う）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      check('既定 2000・calm 800・上限 3000（99999 でも 3000）・負は 0', L.create(1, {}).snow.n === 2000 && L.create(1, { calm: true }).snow.n === 800 && L.create(1, { snow: 99999 }).snow.n === 3000 && L.create(1, { snow: 3000 }).snow.n === 3000 && L.create(1, { snow: -5 }).snow.n === 0 && L.create(1, { snow: 'x' }).snow.n === 0 && L.create(1, { calm: true }).calm === true, null);
      const q0 = L.create(2, {}); const arr0 = q0.snow.pos;
      check('setSnowCount：0〜3000 に切って雪の配列を作り直す（配列の長さも合う・中は全部有限）', (() => {
        const r = [L.setSnowCount(q0, 1000), q0.snow.n, q0.snow.pos.length, q0.snow.pos !== arr0, Array.from(q0.snow.pos).every(Number.isFinite), L.setSnowCount(q0, 99999), q0.snow.n, L.setSnowCount(q0, -5), q0.snow.n, q0.snow.pos.length, L.setSnowCount(q0, 'x'), L.setSnowCount(null, 5)];
        return r.join() === '1000,1000,3000,true,true,3000,3000,0,0,0,0,0';
      })(), null);
      const s = L.create(4, {});
      const out = [];
      const inside = (q) => {
        const P = q.snow.pos;
        for (let i = 0; i < q.snow.n; i++) {
          const r = Math.hypot(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
          if (!(r >= C.R_P - 1e-4 && r <= C.SNOW_R_OUT + 1e-4)) { out.push([q.t, i, r]); return; }
        }
      };
      const meanR = (q) => { let m = 0; const P = q.snow.pos; for (let i = 0; i < q.snow.n; i++) m += Math.hypot(P[3 * i], P[3 * i + 1], P[3 * i + 2]); return m / q.snow.n; };
      inside(s);
      const r0 = meanR(s);
      run(L, s, 10, {}, 1 / 60, (q, i) => { if (i % 10 === 0) inside(q); });
      const r10 = meanR(s);
      check('中心へ降りる（10 秒で平均の r が減る）', r10 < r0 - 0.2, { r0, r10 });
      run(L, s, 20, (q, i) => (i % 600 === 0 ? { shake: true } : i % 200 === 5 ? tapIn([1, 0.3, 0]) : {}), 1 / 60, (q, i) => { if (i % 10 === 0) inside(q); });
      check('30 秒（飛ぶ・タップ・ゆらす）でも全部の粒が R_P ≦ r ≦ 3.92・有限', out.length === 0, out.slice(0, 3));
      check('粒の数は変わらない（配列の長さも）', s.snow.n === 2000 && s.snow.pos.length === 6000 && s.snow.vel.length === 6000 && s.snow.rest.length === 2000, null);
      // 降る速さ 0.12〜0.30（中心向き）
      const v = L.create(9, { snow: 500 });
      run(L, v, 6);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < v.snow.n; i++) if (v.snow.rest[i] === 0) { const P = v.snow.pos, V = v.snow.vel, r = Math.hypot(P[3 * i], P[3 * i + 1], P[3 * i + 2]); const vin = -(V[3 * i] * P[3 * i] + V[3 * i + 1] * P[3 * i + 1] + V[3 * i + 2] * P[3 * i + 2]) / r; lo = Math.min(lo, vin); hi = Math.max(hi, vin); }
      check('降る速さ（中心向き）は粒ごとに 0.12〜0.30 u/s', lo >= 0.12 - 0.02 && hi <= 0.30 + 0.02 && hi - lo > 0.1, [lo, hi]);
      // 着いた粒は 3〜6 秒で [3.3, 3.9] から降り直す
      const h = L.create(8, { snow: 300 });
      let landedAt = null, idx = -1, re = null, restMax = 0, restR = null;
      run(L, h, 40, {}, 1 / 120, (q) => {
        for (let i = 0; i < q.snow.n; i++) restMax = Math.max(restMax, q.snow.rest[i]);
        if (idx < 0) { for (let i = 0; i < q.snow.n; i++) if (q.snow.rest[i] > 0) { idx = i; landedAt = q.t; restR = Math.hypot(q.snow.pos[3 * i], q.snow.pos[3 * i + 1], q.snow.pos[3 * i + 2]); break; } }
        else if (re === null && q.snow.rest[idx] === 0) re = [q.t - landedAt, Math.hypot(q.snow.pos[3 * idx], q.snow.pos[3 * idx + 1], q.snow.pos[3 * idx + 2])];
      });
      check('表面に着いた粒は r＝R_P＋0.01 で 3〜6 秒止まり、[3.3, 3.9] から降り直す', idx >= 0 && near(restR, C.R_P + 0.01, 1e-4) && re && re[0] >= 3 - 0.02 && re[0] <= 6 + 0.02 && re[1] >= 3.3 - 0.01 && re[1] <= 3.9 + 0.01 && restMax <= 6, { idx, restR, re, restMax });
      // ゆらす：止まっていた粒が外へ舞う
      const g = L.create(6, {});
      run(L, g, 25);
      const rest = []; for (let i = 0; i < g.snow.n; i++) if (g.snow.rest[i] > 0) rest.push(i);
      const rad = (i) => Math.hypot(g.snow.pos[3 * i], g.snow.pos[3 * i + 1], g.snow.pos[3 * i + 2]);
      const rb = rest.map(rad);
      const e = L.step(g, { shake: true }, 1 / 60);
      run(L, g, 0.1);
      const up = rest.filter((i, k) => rad(i) > rb[k] + 0.05).length;
      check('ゆらす：shake の出来事・止まっていた粒の 80% 以上が外へ舞い上がる', ofType(e, 'shake').length === 1 && rest.length >= 50 && up >= 0.8 * rest.length, { rest: rest.length, up });
      const e2 = L.step(g, { shake: true }, 1 / 60);
      check('ゆらす は 0.95 秒に 1 回（SHAKE_COOL）', ofType(e2, 'shake').length === 0 && g.shakeT > 0, g.shakeT);
      run(L, g, 1);
      check('1 秒たてば また効く', ofType(L.step(g, { shake: true }, 0), 'shake').length === 1, null);
      // ゆらす：ひよこが跳ねる・人が止まる・calm でも雪は舞う（ゆれは無し）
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
    id: 'GL10', tier: 'full', node: true, solo: true, flaky: { why: 'Node で step の時間を測る', checks: /ms/ }, title: 'スノードーム：重さ（雪 2000＋人 8＋灯り 30・Node で step(1/60) の中央 0.5ms 以内・1 刻み（1/120）の中央 0.25ms 以内）',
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
      check('灯り 30 前後・人 8・雪 2000', s.lights.length >= 30 && s.people.length === 8 && s.snow.n === 2000, s.lights.length);
    },
  },
  {
    id: 'GL11', tier: 'smoke', node: true, title: 'スノードーム：灯り（家に近づくと light 1 回・30 秒で消える・3 秒以内のくり返しは音なし・街灯で light・木で suzu・雪だるまで snowman・教会で kane（light は出ない）・小さな木は何も出さない）',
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
      check('近さは表面の距離 < reach（高さは見ない）', ins.lights[hi].t === C.LIGHT_HOLD && outS.lights[hi].t === 0, [ins.lights[hi].t, outS.lights[hi].t]);
      // 街灯・木・雪だるま・教会
      const one = (id) => { const z = L.create(1, { snow: 0 }); const o = S[idx(id)]; at(z, o); const e = mine(L.step(z, holdAt(z)(z), 1 / 120), id); return { e, t: z.lights[idx(id)].t, all: e }; };
      const lp = one('lamp3');
      check('街灯に近づくと light（kind lamp・k）', lp.e.length === 1 && lp.e[0].type === 'light' && lp.e[0].kind === 'lamp' && lp.e[0].k === S[idx('lamp3')].k && lp.t === C.LIGHT_HOLD, lp.e);
      const tr = one('tree');
      check('大きな もみの木で suzu（light ではない）', tr.e.length === 1 && tr.e[0].type === 'suzu' && tr.t === C.LIGHT_HOLD, tr.e);
      const sm = one('snowman0');
      check('雪だるまで snowman', sm.e.length === 1 && sm.e[0].type === 'snowman' && sm.t === C.LIGHT_HOLD, sm.e);
      const ch = one('church');
      check('教会で kane（light は出ない）', ch.e.length === 1 && ch.e[0].type === 'kane' && ch.t === C.LIGHT_HOLD, ch.e);
      const fi = S.findIndex((o) => o.kind === 'fir');
      const fz = L.create(1, { snow: 0 }); at(fz, S[fi]);
      const ef = run(L, fz, 1, holdAt(fz));
      check('小さな もみの木は何も出さない（灯りも 0 のまま）', fi >= 0 && mine(ef, S[fi].id).length === 0 && fz.lights[fi].t === 0, S[fi] && S[fi].id);
      check('出来事の種類は go・light・kane・suzu・snowman・shake だけ（bump・land は無い）', (() => { const z = L.create(2, {}); const rr = lcg(2); const ev = run(L, z, 60, (q, i) => (i % 300 === 0 ? tapIn(randDir(rr)) : { shake: i % 400 === 9 })); return ev.length > 10 && ev.every((e) => ['go', 'light', 'kane', 'suzu', 'snowman', 'shake'].includes(e.type)); })(), null);
    },
  },
  {
    id: 'GL12', tier: 'smoke', node: true, title: 'スノードーム：保存の検証（loadHelp は "1" だけ true・壊れた値でも落ちない）・町の決まり（教会 1・木 1・雪だるま 2・家 ≦ 14・街灯 12・道 3・広場 6・池 1・道と広場と物どうしの はなれ・n と f が単位・並び）',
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
      check('教会 1・木 1・雪だるま 2・家 1〜14・街灯 12・小さな木 ≧ 0・道 3・広場 6・池 1', cnt.church === 1 && cnt.tree === 1 && cnt.snowman === 2 && cnt.house >= 1 && cnt.house <= C.MAX_HOUSES && cnt.lamp === 12 && W.streets.length === 3 && W.plazas.length === 6 && W.pond && W.pond.rad === C.POND_RAD && near(len(...W.pond.n), 1, 1e-9), cnt);
      const order = ['church', 'tree', 'snowman', 'house', 'lamp', 'fir'];
      check('並び：教会→木→雪だるま→家→街灯→小さな木・id（church・tree・snowman0・house0…・lamp0〜11・fir0…）・家の v は番号・k は番号 % 5', S.every((o, i) => i === 0 || order.indexOf(S[i - 1].kind) <= order.indexOf(o.kind)) && new Set(S.map((o) => o.id)).size === S.length &&
        ['house', 'lamp', 'fir', 'snowman'].every((k) => S.filter((o) => o.kind === k).every((o, i) => o.id === k + i)) && S.filter((o) => o.kind === 'house').every((o, i) => o.v === i && o.k === i % 5) && S.filter((o) => o.kind === 'lamp').every((o, i) => o.k === i % 5), S.map((o) => o.id).join());
      check('物の形：{ id, kind, v, nx..fz, r, h, ayUp, reach, k, light }・n が単位・f が接平面の単位・r／h／reach が表のとおり', S.every((o) => Object.keys(o).sort().join() === 'ayUp,fx,fy,fz,h,id,k,kind,light,nx,ny,nz,r,reach,v' && near(len(o.nx, o.ny, o.nz), 1, 1e-9) && near(len(o.fx, o.fy, o.fz), 1, 1e-9) && Math.abs(dot(nOf(o), [o.fx, o.fy, o.fz])) < 1e-9) &&
        J(S.find((o) => o.kind === 'church')) .includes('"r":0.45,"h":0.9') && S.filter((o) => o.kind === 'house').every((o) => o.r === 0.32 && o.h === 0.8 && o.reach === 0.6 && o.light) && S.filter((o) => o.kind === 'fir').every((o) => !o.light && o.reach === 0), null);
      const lights = L.create(1, {}).lights;
      check('lights と SCENE の並びが同じ', lights.length === S.length && lights.every((x, i) => x.id === S[i].id), null);
      // はなれ
      const bad = [];
      const streetAng = (p) => Math.min(...W.streets.map((s) => Math.asin(Math.min(1, Math.abs(dot(p, s.n))))));
      for (const o of S) {
        if (o.kind === 'lamp') { if (!near(streetAng(nOf(o)), C.LAMP_OFF, 1e-9)) bad.push(['街灯', o.id]); continue; }
        if (streetAng(nOf(o)) < Math.max(C.STREET_CLEAR, (o.r + C.ROAD_GAP) / C.R_P) - 1e-9) bad.push(['道', o.id, streetAng(nOf(o))]);
      }
      for (const o of S) for (const p of W.plazas) if (o.kind !== 'lamp' && ang(nOf(o), p) < C.PLAZA_CLEAR - 1e-9) bad.push(['広場', o.id]);
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (sd(L, nOf(S[i]), nOf(S[j])) < S[i].r + S[j].r + C.ITEM_GAP - 1e-9) bad.push(['重なり', S[i].id, S[j].id]);
      for (const o of S) if (sd(L, nOf(o), W.pond.n) < o.r + C.POND_RAD * C.R_P - 1e-9) bad.push(['池', o.id]);
      check('どの建物も道から max(0.26, (r+0.20)/R_P) rad 以上・広場から 0.40 rad 以上・どの 2 つも表面の距離 ≧ r の和＋0.05・池に重ならない・街灯は道から LAMP_OFF', bad.length === 0, bad.slice(0, 5));
      check('道は §3.6 の 3 本（n・e1・e2 が直交で e1 × e2 ＝ n）・広場は ±x・±y・±z', W.streets.every((s) => near(dot(cross(s.e1, s.e2), s.n), 1, 1e-12)) && J(W.streets.map((s) => s.n)) === J([[1, 0, 0], [0, 0, 1], [0, 1, 0]]) && W.plazas.length === 6 && W.plazas.every((p) => near(len(...p), 1, 1e-12) && p.filter((x) => x !== 0).length === 1), null);
      const ch = S[0], tr = S[1];
      check('教会は (0.30, 0.95, 0.10) の方・大きな木は (−0.30, 0.95, −0.10) の方（上の半球）', ch.kind === 'church' && ch.ny > 0.3 && dot(nOf(ch), unit([0.3, 0.95, 0.1])) > 0.6 && tr.kind === 'tree' && tr.ny > 0.3 && dot(nOf(tr), unit([-0.3, 0.95, -0.1])) > 0.6, [nOf(ch), nOf(tr)]);
      check('物の向き f は いちばん近い道の方', S.filter((o) => o.kind !== 'lamp').every((o) => { const n = nOf(o), f = [o.fx, o.fy, o.fz]; const a = (1e-3) / 1; const p = unit([n[0] + a * f[0], n[1] + a * f[1], n[2] + a * f[2]]); return streetAng(p) < streetAng(n); }), null);
      check('WORLD は決まった手順（2 回読んでも同じ・凍っている）', Object.isFrozen(W.pond.n) && Object.isFrozen(W.plazas[0]) && J(W) === J(load(root).WORLD), null);
    },
  },
  {
    id: 'GL13', tier: 'smoke', node: true, title: 'スノードーム：歩く人（120 秒でいつも表面の上・自分の道から 0.05 ± 0.01 rad・右側通行・どの建物とも r＋0.05 以上・速さが範囲の中・前が接平面・ゆらす で 1 秒止まる・personPos が out を返す）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST, W = L.WORLD, S = L.SCENE;
      const s = L.create(1, { snow: 0 });
      check('8 人・始めの値は WORLD.people0（道 i % 3・角 i·2π/8＋0.4・偶数は +）', s.people.length === 8 && W.people0.length === 8 && s.people.every((p, i) => p.s === i % 3 && near(p.a, i * 2 * Math.PI / 8 + 0.4, 1e-12) && (i % 2 === 0 ? p.v > 0 : p.v < 0) && J(p) === J(W.people0[i])), s.people);
      check('速さが範囲の中（|v|·R_P ∈ [0.10, 0.16] u/s）', s.people.every((p) => Math.abs(p.v) * C.R_P >= C.P_SPEED[0] - 1e-12 && Math.abs(p.v) * C.R_P <= C.P_SPEED[1] + 1e-12), s.people.map((p) => p.v * C.R_P));
      const bad = { surf: [], side: [], right: [], obj: [], fwd: [], move: [] };
      const out = {};
      const prev = s.people.map((p, i) => { const o = L.personPos(s, i, {}); return [o.x, o.y, o.z]; });
      let minGap = Infinity;
      run(L, s, 120, {}, 1 / 60, (q) => {
        for (let i = 0; i < 8; i++) {
          const o = L.personPos(q, i, out), p = q.people[i], st = W.streets[p.s];
          const P = [o.x, o.y, o.z], u = unit(P);
          if (!near(len(...P), C.R_P, 1e-9) || ang(u, [o.ux, o.uy, o.uz]) > 1e-7) bad.surf.length < 3 && bad.surf.push([i, q.t]);
          const sa = Math.asin(Math.abs(dot(u, st.n)));
          if (!near(sa, 0.05, 0.01)) bad.side.length < 3 && bad.side.push([i, sa]);
          const f = [o.fx, o.fy, o.fz], right = cross(f, u);   // 右 ＝ f × u
          if (!(dot(right, st.n) * dot(u, st.n) > 0)) bad.right.length < 3 && bad.right.push([i, q.t]);
          if (Math.abs(dot(f, u)) > 1e-9 || !near(len(...f), 1, 1e-9)) bad.fwd.length < 3 && bad.fwd.push([i]);
          for (const b of S) { const g = sd(L, u, nOf(b)) - b.r; minGap = Math.min(minGap, g); if (g < 0.05) bad.obj.length < 3 && bad.obj.push([i, b.id, g]); }
          const v = len(P[0] - prev[i][0], P[1] - prev[i][1], P[2] - prev[i][2]) * 60;
          if (v > C.P_SPEED[1] + 1e-6 || v < C.P_SPEED[0] * 0.95) bad.move.length < 3 && bad.move.push([i, v]);
          prev[i] = P;
        }
      });
      check('いつも表面の上（|位置|＝R_P・上は表面の向き）', bad.surf.length === 0, bad.surf);
      check('自分の道から 0.05 ± 0.01 rad', bad.side.length === 0, bad.side);
      check('右側通行（進む向きの右側に いる）', bad.right.length === 0, bad.right);
      check('前は接平面の単位', bad.fwd.length === 0, bad.fwd);
      check(`どの建物とも r＋0.05 以上はなれる（最小のすきま ${minGap.toFixed(3)}）`, bad.obj.length === 0, bad.obj);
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
      const ph = s.people[0].ph;
      check('歩きの位相 ph は [0, 2π)', s.people.every((p) => p.ph >= 0 && p.ph < 2 * Math.PI) && Number.isFinite(ph), null);
      const o = {};
      check('personPos(state, i, out) は out を書きかえて返す（x,y,z,fx,fy,fz,ux,uy,uz,ph,stop）', L.personPos(s, 3, o) === o && Object.keys(o).sort().join() === 'fx,fy,fz,ph,stop,ux,uy,uz,x,y,z', Object.keys(o));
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
