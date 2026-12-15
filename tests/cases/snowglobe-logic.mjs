// GL: ひよこの スノードーム の計算ロジック（Node で games/snowglobe/logic.js を直接読む。ブラウザ不要）
//   約束 docs/snowglobe-contract.md §3・§4.2、項目は計画書 docs/plans/snowglobe.md §8.1。
//   無いときに合格にしない：logic.js が無い・SnowLogic を公開していなければ例外で不合格にする。
//   空振りにしない：境界（GL6）はガラス・地面・物に実際に当たった回数も確かめる。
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
// 状態をまるごと比べられる形に（Float32Array は配列に）
const snap = (s) => J({ ...s, snow: { n: s.snow.n, pos: Array.from(s.snow.pos), vel: Array.from(s.snow.vel), rest: Array.from(s.snow.rest) } });
// 状態の中の数が全部有限か（Float32Array も見る）。有限でない所の名前を返す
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
const fwdSpeed = (c) => c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw);
const hspeed = (c) => Math.hypot(c.vx, c.vz);
// ひよこを空の高い所に置く（地面・物に当たらない所）
function inAir(L, s, x = 0, y = 1.5, z = 0, yaw = 0) { Object.assign(s.chick, { x, y, z, yaw, yawRate: 0, vx: 0, vy: 0, vz: 0, landed: false }); return s; }

export const tests = [
  {
    id: 'GL1', tier: 'smoke', node: true, title: 'スノードーム：API と状態の形（§4.2）・決定的（同じ種と入力で state が全部同じ・dt の分け方で同じ・ちがう種でちがう雪）・Math.random を呼ばない',
    run({ check, root }) {
      const L = load(root);
      const fns = ['create', 'step', 'camera', 'curve', 'ground', 'loadHelp'];
      check('§4.2 の関数が全部ある・SCENE と CONST がある・API／SCENE／CONST が凍っている', fns.every((f) => typeof L[f] === 'function') && Array.isArray(L.SCENE) && L.CONST && Object.isFrozen(L) && Object.isFrozen(L.SCENE) && L.SCENE.every(Object.isFrozen) && Object.isFrozen(L.CONST), fns.filter((f) => typeof L[f] !== 'function'));
      const s = L.create(1, {});
      const keys = (o) => Object.keys(o).sort().join(',');
      check('state の形が §4.2 のとおり（v:1・chick・cam・snow・lights・hit・shakeT・flapCool・calm）',
        s.v === 1 && keys(s) === 'acc,calm,cam,chick,flapCool,hit,lights,rng,shakeT,snow,t,v' &&
        keys(s.chick) === 'flapT,landed,sitT,tiltT,vx,vy,vz,x,y,yaw,yawRate,z' && keys(s.cam) === 'shakeT,x,y,yaw,z' && keys(s.hit) === 't,x,y,z' &&
        s.snow.pos instanceof Float32Array && s.snow.vel instanceof Float32Array && s.snow.rest instanceof Float32Array && s.snow.pos.length === 3 * s.snow.n && s.snow.rest.length === s.snow.n &&
        s.lights.length === L.SCENE.length && s.lights.every((x, i) => x.id === L.SCENE[i].id && x.t === 0 && x.cool === 0), [keys(s), keys(s.chick), keys(s.cam)]);
      check('始めは ひよこ (0, ground(0,1.2), 1.2)・yaw＝π・STEP＝1/120', s.chick.x === 0 && s.chick.y === L.ground(0, 1.2) && s.chick.z === 1.2 && s.chick.yaw === Math.PI && L.CONST.STEP === 1 / 120, s.chick);
      // 同じ種・同じ入力の列（スティック・ふわっ・ゆらす）なら全部同じ
      const play = (seed) => { const r = lcg(99); let sx = 0, sy = 0; const st = L.create(seed, {}); run(L, st, 12, (q, i) => { if (i % 30 === 0) { sx = r() * 2 - 1; sy = r() * 2 - 1; } return { sx, sy, flap: i % 47 === 3, shake: i % 290 === 100 }; }); return st; };
      const a = play(7), b = play(7), c = play(8);
      check('同じ種・同じ入力なら 12 秒後の state が全部同じ（雪の配列も）', snap(a) === snap(b), null);
      check('ちがう種なら雪がちがう', J(Array.from(c.snow.pos.slice(0, 30))) !== J(Array.from(a.snow.pos.slice(0, 30))), null);
      // dt の分け方：1/30 で 1 回 と 1/60 で 2 回（スティックを倒したまま）
      const p = L.create(3, {}), q = L.create(3, {});
      for (let i = 0; i < 240; i++) { const inp = { sx: Math.sin(i / 20), sy: 0.8 }; L.step(p, inp, 1 / 30); L.step(q, inp, 1 / 60); L.step(q, inp, 1 / 60); }
      check('dt を 1/30 で 1 回と 1/60 で 2 回に分けても、8 秒後の state が全部同じ', snap(p) === snap(q), [p.t, q.t, p.chick.x, q.chick.x]);
      const u = L.create(3, {}), w = L.create(3, {});
      for (let i = 0; i < 90; i++) { L.step(u, { sy: 1, sx: 0.4 }, 1 / 30); for (let k = 0; k < 3; k++) L.step(w, { sy: 1, sx: 0.4 }, 1 / 90); }
      check('1/90 で 3 回でも、同じ刻みの数で同じ位置（時間のあまりは acc にためる）', u.chick.x === w.chick.x && u.chick.z === w.chick.z && near(u.t, w.t, 1e-9) && near(u.acc, w.acc, 1e-9), [u.chick.x, w.chick.x, u.acc, w.acc]);
      check('t は STEP の刻みで進む（1/60 で 60 回＝1 秒・acc は STEP 未満）', (() => { const z = L.create(1, {}); run(L, z, 1); return near(z.t, 1, 1e-9) && z.acc >= 0 && z.acc < L.CONST.STEP; })(), null);
      const orig = Math.random; let called = 0;
      Math.random = () => { called++; return orig(); };
      try { play(5); L.create(9, { calm: true }); } finally { Math.random = orig; }
      check('Math.random を 1 回も呼ばない（乱数は state.rng だけ）', called === 0, called);
    },
  },
  {
    id: 'GL2', tier: 'smoke', node: true, title: 'スノードーム：何もしないと ふわふわ沈む（1 秒後の |vy| ≦ 0.25・5〜20 秒で地面・地面を抜けない・land が 1 回・すわる）',
    run({ check, root }) {
      const L = load(root);
      // 始めは地面にすわっているので、空中（y＝−0.4）から落とし始める
      const s = inAir(L, L.create(1, {}), 0, -0.4, 1.2);
      let vy1 = null, below = 0, minGap = Infinity;
      const evs = run(L, s, 20, {}, 1 / 60, (q, i) => { if (i === 59) vy1 = q.chick.vy; const g = q.chick.y - L.ground(q.chick.x, q.chick.z); if (g < -1e-9) below++; minGap = Math.min(minGap, g); });
      const lands = ofType(evs, 'land');
      check('1 秒後の |vy| ≦ 0.25（ゆっくり沈む）・下向き', Math.abs(vy1) <= 0.25 && vy1 < 0, vy1);
      check('5〜20 秒で地面に着き、land が 1 回だけ', lands.length === 1 && lands[0].at >= 5 && lands[0].at <= 20, lands);
      check('地面を抜けない（いつも ground(x,z) 以上）', below === 0, { below, minGap });
      check('着いたら landed・すわっている時間（sitT）が増える・速さ 0・同じ場所', s.chick.landed === true && s.chick.sitT > 5 && s.chick.vy === 0 && hspeed(s.chick) < 1e-9 && near(s.chick.x, 0, 1e-9) && near(s.chick.z, 1.2, 1e-9), s.chick);
      // 始めは地面にすわっている（約束 §3.3）・ふわっ を連打しても足もとの y は CEIL_Y を こえず、天井にくっつかない
      const z0 = L.create(1, {});
      let mx = -Infinity;
      run(L, z0, 20, (q, i) => ({ sx: 0, sy: 0, flap: i % 20 === 0 }), 1 / 60, (q) => { mx = Math.max(mx, q.chick.y); });
      check('始めは地面にすわっている（landed 前でも y＝ground）・ふわっ 連打でも y ≦ CEIL_Y(2.5)・上限近くまで上がる', z0.chick.y <= 2.5 + 1e-9 && mx <= 2.5 + 1e-9 && mx > 2.0 && L.create(1, {}).chick.y === L.ground(0, 1.2), { mx });
      // 飛んでいる間は ふわふわ ゆらぐ（vy が上下する）
      const h = inAir(L, L.create(1, {}), 0, 1.5, 0);
      run(L, h, 4);
      const vys = []; run(L, h, 1.6, {}, 1 / 60, (q) => vys.push(q.chick.vy));
      const sw = Math.max(...vys) - Math.min(...vys);
      check('飛んでいる間は ゆらぐ（終速のまわりで vy が 0.05 以上上下する）・平均は終速 −0.2 くらい', sw > 0.05 && sw < 0.3 && near(vys.reduce((a, b) => a + b) / vys.length, -0.2, 0.03), { sw });
    },
  },
  {
    id: 'GL3', tier: 'smoke', node: true, title: 'スノードーム：慣性と前進（上いっぱい 4 秒で前向き 1.6±0.1・向きの方へ進む・離して 0.46±0.05 秒で半分・後退は半分の力）',
    run({ check, root }) {
      const L = load(root);
      const s = inAir(L, L.create(1, {}), 0, 1.5, 3.0, Math.PI);   // −z を向く（もみの木の上を通る）
      const z0 = s.chick.z;
      run(L, s, 4, { sy: 1 });
      check('4 秒で前向きの速さ 1.6 ± 0.1', near(fwdSpeed(s.chick), 1.6, 0.1), fwdSpeed(s.chick));
      check('向き（−z）の方へ進む・横にそれない', s.chick.z < z0 - 4 && Math.abs(s.chick.x) < 1e-6, s.chick);
      const v0 = hspeed(s.chick); let half = null;
      run(L, s, 1.5, {}, 1 / 120, (q) => { if (half === null && hspeed(q.chick) <= v0 / 2) half = q.t; });
      const t0 = s.t - 1.5;
      check('離すと 0.46 ± 0.05 秒で横の速さが半分（ゆっくりの慣性。すぐ 0 にならない）', half !== null && near(half - t0, 0.46, 0.05), half && half - t0);
      const b = inAir(L, L.create(1, {}), 0, 1.5, -1.5, Math.PI);
      run(L, b, 4, { sy: -1 });
      check('下いっぱい（後退）は 4 秒で後ろ向き 0.8 ± 0.06（前進の半分）', near(fwdSpeed(b.chick), -0.8, 0.06), fwdSpeed(b.chick));
      const h = inAir(L, L.create(1, {}), 0, 1.5, 3.0, Math.PI);
      run(L, h, 4, { sy: 0.5 });
      check('半分倒すと 半分の速さ（0.8 ± 0.06）', near(fwdSpeed(h.chick), 0.8, 0.06), fwdSpeed(h.chick));
    },
  },
  {
    id: 'GL4', tier: 'smoke', node: true, title: 'スノードーム：旋回（右いっぱいで yaw が減る向き・速さ ≦ TURN_MAX・0.12 秒の遅れ・止まったままでも回れる・体を回る側へ傾ける・前進しながら曲がる）',
    run({ check, root }) {
      const L = load(root);
      const s = inAir(L, L.create(1, {}), 0, 1.5, 0, 0);
      let rate12 = null, maxRate = 0;
      run(L, s, 0.12, { sx: 1 }, 1 / 120, (q) => { maxRate = Math.max(maxRate, Math.abs(q.chick.yawRate)); });
      rate12 = s.chick.yawRate;
      check('右いっぱいで yaw が減る（後ろから見て右へ曲がる）', s.chick.yaw < 0, s.chick.yaw);
      check('0.12 秒で回る速さが目当ての 63%（−2.0 × 0.632 ± 0.05。ぴくっ と回らない）', near(rate12, -2 * (1 - Math.exp(-1)), 0.05), rate12);
      run(L, s, 2, { sx: 1 }, 1 / 120, (q) => { maxRate = Math.max(maxRate, Math.abs(q.chick.yawRate)); });
      check('回る速さは TURN_MAX（2.0）をこえない・2 秒で 2.0 に近い', maxRate <= 2 + 1e-9 && near(s.chick.yawRate, -2, 0.01), maxRate);
      check('止まったまま左右だけなら、その場で向きを変える（動かない）', hspeed(s.chick) < 1e-9 && near(s.chick.x, 0, 1e-9) && near(s.chick.z, 0, 1e-9), s.chick);
      check('右へ回るとき tiltT が +（回る側へ傾ける。−1〜1）', s.chick.tiltT > 0.9 && s.chick.tiltT <= 1, s.chick.tiltT);
      const l = inAir(L, L.create(1, {}), 0, 1.5, 0, 0);
      run(L, l, 1, { sx: -1 });
      check('左いっぱいで yaw が増え、tiltT が −', l.chick.yaw > 0 && l.chick.tiltT < -0.9, [l.chick.yaw, l.chick.tiltT]);
      const yawWrap = inAir(L, L.create(1, {}), 0, 1.5, 0, 0);
      run(L, yawWrap, 5, { sx: 1 });
      check('yaw は −π〜π に収まる（何周しても）', yawWrap.chick.yaw > -Math.PI && yawWrap.chick.yaw <= Math.PI, yawWrap.chick.yaw);
      // 前進しながら右へ：向きが変わり、進む向きもついてくる（円をえがく）
      const m = inAir(L, L.create(1, {}), 0, 2.0, -1.0, 0);
      run(L, m, 1.5, { sx: 0.5, sy: 1 });
      check('前進しながら右へ倒すと、曲がりながら進む（−x の方へ・前向きの速さがある）', m.chick.x < -0.2 && m.chick.z > -1.0 && fwdSpeed(m.chick) > 0.8, m.chick);
    },
  },
  {
    id: 'GL5', tier: 'smoke', node: true, title: 'スノードーム：ふわっ（vy が +1.0・VMAX で切る・0.25 秒以内の 2 回目は効かない・flap の出来事・はねの動き flapT・地面から飛び立つ）',
    run({ check, root }) {
      const L = load(root);
      const s = inAir(L, L.create(1, {}), 0, 1.0, 0);
      s.chick.vy = -0.2;
      const e1 = L.step(s, { flap: true }, 0);
      check('ふわっ で vy が +1.0（dt 0 でも押した瞬間に効く）・flap の出来事 1 つ・flapT＝0.25', near(s.chick.vy, 0.8, 1e-12) && J(e1.map((e) => e.type)) === J(['flap']) && s.chick.flapT === 0.25 && s.flapCool === 0.25, [s.chick.vy, e1]);
      const vyA = s.chick.vy;
      run(L, s, 0.2, {}, 1 / 60);
      const vyB = s.chick.vy;
      const e2 = L.step(s, { flap: true }, 1 / 60);
      check('0.25 秒以内の 2 回目は効かない（出来事なし・上向きに足されない）', ofType(e2, 'flap').length === 0 && s.chick.vy < vyB, [vyA, vyB, s.chick.vy]);
      run(L, s, 0.1, {}, 1 / 60);
      const vyC = s.chick.vy;
      const e3 = L.step(s, { flap: true }, 0);
      check('0.25 秒たてば また効く', ofType(e3, 'flap').length === 1 && near(s.chick.vy, vyC + 1, 1e-12), [vyC, s.chick.vy]);
      const f = inAir(L, L.create(1, {}), 0, 1.0, 0);
      f.chick.vy = 2.3; f.chick.vx = 0.8;
      L.step(f, { flap: true }, 0);
      check('速さの上限 VMAX 2.6 で切る', Math.hypot(f.chick.vx, f.chick.vy, f.chick.vz) <= 2.6 + 1e-9, Math.hypot(f.chick.vx, f.chick.vy));
      check('flap は true のときだけ（"1"・1 は押したことにしない）', (() => { const z = inAir(L, L.create(1, {})); return L.step(z, { flap: 1 }, 0).length === 0 && L.step(z, { flap: '1' }, 0).length === 0; })(), null);
      // 地面にすわっている所から飛び立つ
      const g = L.create(1, {});
      run(L, g, 10);
      const y0 = g.chick.y;
      const landedBefore = g.chick.landed;
      L.step(g, { flap: true }, 1 / 60);
      run(L, g, 0.3);
      check('すわっている所から ふわっ で飛び立つ（landed が外れ、上へ）', landedBefore && !g.chick.landed && g.chick.y > y0 + 0.15, [y0, g.chick.y]);
      run(L, g, 0.3);
      check('はねの動き flapT は 0.25 秒で 0 に戻る', g.chick.flapT === 0, g.chick.flapT);
    },
  },
  {
    id: 'GL6', tier: 'smoke', node: true, title: 'スノードーム：境界（でたらめな入力で、いつもガラスの内側・地面より上・物の円柱の中に入らない・速さ ≦ VMAX。smoke は種 20 通り、full は 200 通り × 60 秒）。ガラス・地面・物に実際に当たる',
    run({ check, root, tier }) {
      const L = load(root);
      const C = L.CONST, RM = C.R_IN - C.R_CHICK;
      const seeds = tier === 'full' ? 200 : 20;
      const bad = { glass: [], ground: [], obj: [], speed: [], nan: [] };
      const hits = { glass: 0, ground: 0, obj: 0, top: 0 };
      for (let sd = 1; sd <= seeds; sd++) {
        const s = L.create(sd, { snow: 8 });
        const r = lcg(sd * 7919);
        let sx = 0, sy = 0, fp = 0;
        run(L, s, 60, (q, i) => {
          if (i % 30 === 0) { sx = r() * 2 - 1; sy = r() < 0.7 ? r() : -r(); if (r() < 0.1) { sx = 0; sy = 1; } fp = i % 1200 < 720 ? 0 : r() < 0.6 ? 0.06 : 0.01; }   // 12 秒は ふわっ なし（沈んで地面へ）、8 秒は ふわっ が多い
          return { sx, sy, flap: r() < fp, shake: r() < 0.004 };
        }, 1 / 60, (q) => {
          const c = q.chick;
          if (badNums(c).length) { if (bad.nan.length < 3) bad.nan.push([sd, q.t]); return; }
          const rc = Math.hypot(c.x, c.y + C.R_CHICK, c.z);
          if (rc > RM + 1e-9) bad.glass.length < 3 && bad.glass.push([sd, q.t, rc]);
          if (rc > RM - 1e-6) hits.glass++;
          const g = L.ground(c.x, c.z);
          if (c.y < g - 1e-9) bad.ground.length < 3 && bad.ground.push([sd, q.t, c.y - g]);
          if (c.y < g + 1e-6) hits.ground++;
          for (const o of L.SCENE) {
            const d = Math.hypot(c.x - o.x, c.z - o.z), rr = o.r + C.R_CHICK, top = o.base + o.h;
            if (d < rr - 1e-6 && c.y < top - 1e-6) bad.obj.length < 3 && bad.obj.push([sd, q.t, o.id, d, c.y - top]);
            if (d < rr + 1e-6 && c.y < top - 1e-6) hits.obj++;
            if (d < rr && near(c.y, top, 1e-9)) hits.top++;
          }
          const v = Math.hypot(c.vx, c.vy, c.vz);
          if (v > C.VMAX + 1e-9) bad.speed.length < 3 && bad.speed.push([sd, q.t, v]);
        });
      }
      check('数がいつも有限', bad.nan.length === 0, bad.nan);
      check('いつもガラスの内側（中心が R_IN − R_CHICK 以内）', bad.glass.length === 0, bad.glass);
      check('いつも地面より上', bad.ground.length === 0, bad.ground);
      check('家・木・雪だるま・街灯の円柱の中に入らない（上に のるのはよい）', bad.obj.length === 0, bad.obj);
      check('速さ ≦ VMAX', bad.speed.length === 0, bad.speed);
      check('空振りでない：ガラス・地面・物の横に当たった刻みがある', hits.glass > 0 && hits.ground > 0 && hits.obj > 0, hits);
      // 屋根の上に のる（上から降りる）
      const h = L.SCENE.find((o) => o.id === 'house1');
      const s = inAir(L, L.create(1, { snow: 0 }), h.x, h.base + h.h + 0.4, h.z);
      const ev = run(L, s, 4);
      check('屋根の上には すわれる（上の面で landed・land の出来事）', s.chick.landed && near(s.chick.y, h.base + h.h, 1e-9) && ofType(ev, 'land').length === 1, [s.chick.y, h.base + h.h]);
      run(L, s, 3, { sy: 1 });
      check('屋根から前へ進むと、ふちから落ちて また飛ぶ', s.chick.y < h.base + h.h - 0.05, s.chick.y);
      // 横から家へ進むと、押し戻されて中に入らない（はね返り 0）
      const w = inAir(L, L.create(1, { snow: 0 }), h.x - 1.5, h.base + 0.3, h.z, Math.PI / 2);   // +x を向く
      let inside = 0;
      run(L, w, 3, { sy: 1 }, 1 / 60, (q) => { if (Math.hypot(q.chick.x - h.x, q.chick.z - h.z) < h.r + C.R_CHICK - 1e-6 && q.chick.y < h.base + h.h) inside++; });
      check('横から家へ進んでも 壁で止まる（中に入らない・前へ進まない）', inside === 0 && w.chick.x <= h.x - h.r - C.R_CHICK + 1e-6, [w.chick.x, inside]);
    },
  },
  {
    id: 'GL7', tier: 'smoke', node: true, title: 'スノードーム：カメラ（いつも中心から R_CAM 以内・地面＋0.3 より上・見る点との距離 0.7〜2.7・止まると 2 秒で後ろ 2.2・俯角 17°±1°・向きは 0.35 秒で 63% 追う・ゆらす で 0.4 秒ゆれる・calm ではゆれない）',
    run({ check, root, tier }) {
      const L = load(root);
      const C = L.CONST;
      const bad = { r: [], g: [], d: [], nan: [] };
      let near0 = 0;
      const seeds = tier === 'full' ? 60 : 12;
      const look = (s) => [s.chick.x, s.chick.y + C.LOOK_UP, s.chick.z];
      const chk = (s, sd) => {
        const k = L.camera(s);
        if (badNums(k).length) { bad.nan.length < 3 && bad.nan.push([sd, s.t]); return; }
        const r = Math.hypot(k.x, k.y, k.z);
        if (r > C.R_CAM + 1e-9) bad.r.length < 3 && bad.r.push([sd, s.t, r]);
        if (r > C.R_CAM - 1e-3) near0++;
        const g = L.ground(k.x, k.z) + C.CAM_GROUND;
        if (k.y < g - 1e-9) bad.g.length < 3 && bad.g.push([sd, s.t, k.y - g]);
        const [lx, ly, lz] = look(s);
        const d = Math.hypot(k.x - lx, k.y - ly, k.z - lz);
        if (d < C.CAM_MIN - 1e-6 || d > C.CAM_MAX + 1e-6) bad.d.length < 3 && bad.d.push([sd, s.t, d]);
        if (!(k.tx === lx && k.ty === ly && k.tz === lz)) bad.d.length < 3 && bad.d.push(['見る点', k]);
      };
      for (let sd = 1; sd <= seeds; sd++) {
        const s = L.create(sd, { snow: 8 });
        const r = lcg(sd * 31);
        let sx = 0, sy = 0;
        run(L, s, 40, (q, i) => { if (i % 40 === 0) { sx = r() * 2 - 1; sy = r() < 0.8 ? 1 : -1; } return { sx, sy, flap: r() < 0.06, shake: r() < 0.01 }; }, 1 / 60, (q) => chk(q, sd));
      }
      // ガラスのそばで内側を向く（後ろのカメラはガラスの外になる所）・ガラスの下のふち
      const cases = [[3.55, 0, 0, -Math.PI / 2], [0, 3.5, 0, 0], [-3.4, -1.0, 0.5, Math.PI / 2], [0, -1.2, 3.2, Math.PI], [2.4, -1.5, 2.4, -3 * Math.PI / 4]];
      for (const [x, y, z, yaw] of cases) {
        const s = inAir(L, L.create(1, { snow: 0 }), x, Math.max(y, L.ground(x, z)), z, yaw);
        s.cam.yaw = yaw; s.cam.x = x - Math.sin(yaw) * 2.1; s.cam.y = y + 0.76; s.cam.z = z - Math.cos(yaw) * 2.1;   // ガラスの外に置いてから
        run(L, s, 1.5, {}, 1 / 60, (q) => chk(q, 'case'));
      }
      check('数がいつも有限', bad.nan.length === 0, bad.nan);
      check('カメラはいつも中心から R_CAM（3.7）以内（ガラスの外へ出ない）', bad.r.length === 0, bad.r);
      check('空振りでない：カメラがガラスの近く（R_CAM）まで来て押し戻された刻みがある', near0 > 0, near0);
      check('カメラはいつも 地面＋0.3 より上', bad.g.length === 0, bad.g);
      check('見る点（ひよこ＋0.12 上）との距離 0.7〜2.7・見る点が tx,ty,tz', bad.d.length === 0, bad.d);
      // 外から押し込まれたカメラ：1 刻みで内側・地面の上に戻る
      const o = inAir(L, L.create(1, { snow: 0 }), 0, -1.2, 2.0, Math.PI);
      o.cam.x = 9; o.cam.y = 0; o.cam.z = 9;
      L.step(o, {}, 1 / 120);
      check('ガラスの外へ置かれたカメラは、次の刻みで内側に入る', Math.hypot(o.cam.x, o.cam.y, o.cam.z) <= C.R_CAM + 1e-9, o.cam);
      o.cam.x = 0; o.cam.y = -3; o.cam.z = 2.8;
      L.step(o, {}, 1 / 120);
      check('地面の下へ置かれたカメラは、次の刻みで 地面＋0.3 の上に上がる', o.cam.y >= L.ground(o.cam.x, o.cam.z) + 0.3 - 1e-9, o.cam);
      // 止まったひよこ：2 秒で目当てに落ち着く
      const s = L.create(1, { snow: 0 });
      Object.assign(s.chick, { x: 0, y: L.ground(0, 0), z: 0, yaw: 0.7, vx: 0, vy: 0, vz: 0, landed: true });
      s.cam.x = 1; s.cam.y = 0.5; s.cam.z = 1; s.cam.yaw = -0.5;
      run(L, s, 2);
      const k = L.camera(s), [lx, ly, lz] = look(s);
      const D = Math.hypot(k.x - lx, k.y - ly, k.z - lz), pitch = Math.asin((k.y - ly) / D) / DEG;
      const back = -((k.x - lx) * Math.sin(0.7) + (k.z - lz) * Math.cos(0.7));
      check('動かないと 2 秒で目当てに落ち着く（距離 2.2 ± 0.03・俯角 17° ± 1°・真後ろ）', near(D, 2.2, 0.03) && near(pitch, 17, 1) && back > 2.0 && near(s.cam.yaw, 0.7, 0.01), { D, pitch, back, yaw: s.cam.yaw });
      // 向きを急に変える：0.35 秒で 63%
      s.chick.yaw = 0.7 + 1.0;
      run(L, s, 0.35, {}, 1 / 120);
      const frac = (s.cam.yaw - 0.7) / 1.0;
      check('ひよこの向きが変わると、カメラは遅れて追う（0.35 秒で 63% ± 3%）', near(frac, 1 - Math.exp(-1), 0.03), frac);
      const wrapS = L.create(1, { snow: 0 });
      Object.assign(wrapS.chick, { x: 0, y: L.ground(0, 0), z: 0, yaw: 3.0, landed: true }); wrapS.cam.yaw = -3.0;
      L.step(wrapS, {}, 1 / 120);
      check('π をまたぐときは近い向きへ回る（−3.0 → 3.0 は 0.28 rad の差。大回りしない）', wrapS.cam.yaw < -3.0 || wrapS.cam.yaw > 3.0, wrapS.cam.yaw);
      // ゆらす：カメラのゆれ（calm では無し）
      const a = L.create(1, { snow: 0 }), b = L.create(1, { snow: 0, calm: true });
      for (const q of [a, b]) { Object.assign(q.chick, { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0 }); run(L, q, 2); }
      L.step(a, { shake: true }, 1 / 60); L.step(b, { shake: true }, 1 / 60);
      const ka = L.camera(a), kb = L.camera(b);
      check('ゆらす でカメラが 0.4 秒ゆれる（camera() が cam から 0.04 以内でずれる）・calm ではゆれない', a.cam.shakeT > 0.35 && a.cam.shakeT <= 0.4 && Math.hypot(ka.x - a.cam.x, ka.y - a.cam.y, ka.z - a.cam.z) > 1e-4 && Math.hypot(ka.x - a.cam.x, ka.y - a.cam.y, ka.z - a.cam.z) <= 0.04 * Math.sqrt(3) + 1e-9 && b.cam.shakeT === 0 && kb.x === b.cam.x && kb.y === b.cam.y && kb.z === b.cam.z, [a.cam.shakeT, b.cam.shakeT]);
      run(L, a, 0.5);
      const ka2 = L.camera(a);
      check('0.4 秒でゆれが止まる', a.cam.shakeT === 0 && ka2.x === a.cam.x && ka2.y === a.cam.y, a.cam.shakeT);
    },
  },
  {
    id: 'GL8', tier: 'smoke', node: true, title: 'スノードーム：数値が暴れない（dt＝NaN・負・Infinity・10 秒・文字、入力＝NaN・±1e9・文字・null でも全部有限・時間は 1 回 0.1 秒まで・壊れた数を直す）',
    run({ check, root }) {
      const L = load(root);
      const s = L.create(1, {});
      const ts = [];
      for (const dt of [NaN, -1, Infinity, -Infinity, '0.1', null, undefined, {}, 0]) { const t0 = s.t; L.step(s, { sy: 1 }, dt); ts.push(s.t - t0); }
      check('dt が数でない・負・無限・文字なら時間は進まない', ts.every((d) => d === 0), ts);
      const t0 = s.t; L.step(s, { sy: 1 }, 10);
      check('dt＝10 秒でも 0.1 秒までしか進まない', s.t - t0 <= 0.1 + 1e-9 && s.t - t0 >= 0.1 - L.CONST.STEP, s.t - t0);
      const inputs = [{ sx: NaN, sy: NaN }, { sx: 1e9, sy: -1e9 }, { sx: -1e9, sy: 1e9 }, { sx: 'abc', sy: '0.5' }, null, undefined, 'x', 7, { sx: Infinity, sy: -Infinity, flap: 'yes', shake: {} }, { sx: { a: 1 }, sy: [] }];
      let bad = [];
      for (let k = 0; k < 400; k++) { L.step(s, inputs[k % inputs.length], [1 / 60, 10, NaN, 1 / 7][k % 4]); const b = badNums(s); if (b.length) { bad = b; break; } }
      check('でたらめな入力と dt を 400 回でも state の数は全部有限', bad.length === 0, bad);
      const big = L.create(1, {}); inAir(L, big, 0, 1.0, 0);
      L.step(big, { sx: 1e9, sy: 1e9 }, 1);
      check('±1e9 の入力は長さ 1 に切る（速さ ≦ VMAX）', Math.hypot(big.chick.vx, big.chick.vy, big.chick.vz) <= L.CONST.VMAX + 1e-9 && Math.abs(big.chick.yawRate) <= L.CONST.TURN_MAX + 1e-9, big.chick);
      const br = L.create(1, {});
      br.chick.x = NaN; br.chick.vy = Infinity; br.cam.y = NaN; br.t = NaN; br.acc = -5;
      let ok = true;
      try { L.step(br, { sy: 1 }, 1 / 60); } catch (e) { ok = false; }
      check('外から壊された数（NaN・Infinity）でも落ちず、有限に戻す', ok && badNums(br).length === 0, badNums(br));
      const ev = L.step(null, {}, 1 / 60), ev2 = L.step({}, {}, 1 / 60);
      check('state が null・空でも落ちず、空の出来事を返す', Array.isArray(ev) && ev.length === 0 && Array.isArray(ev2), null);
      const c = L.camera(L.create(1, {}));
      check('camera() の出す物は { x, y, z, tx, ty, tz } で有限', Object.keys(c).sort().join(',') === 'tx,ty,tz,x,y,z' &&badNums(c).length === 0, c);
      check('ground() は数でない入力でも有限', [NaN, Infinity, 'a', undefined].every((v) => Number.isFinite(L.ground(v, 0))) && near(L.ground(0, 0), -1.52, 1e-12), null);
    },
  },
  {
    id: 'GL9', tier: 'smoke', node: true, title: 'スノードーム：雪（数が変わらない・既定 2000・calm 800・上限 3000・全部内側で地面より上・ふわっ で 0.8 以内の粒が外へ・ゆらす で止まっていた粒の 80% 以上が舞う・20 秒で 70% 以上がまた降りる・着いた粒は 3〜6 秒で上から降り直す）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      check('既定 2000・calm 800・上限 3000（99999 でも 3000）・負は 0', L.create(1, {}).snow.n === 2000 && L.create(1, { calm: true }).snow.n === 800 && L.create(1, { snow: 99999 }).snow.n === 3000 && L.create(1, { snow: 3000 }).snow.n === 3000 && L.create(1, { snow: -5 }).snow.n === 0 && L.create(1, { snow: 'x' }).snow.n === 0 && L.create(1, { calm: true }).calm === true, null);
      const q0 = L.create(2, {}); const arr0 = q0.snow.pos;
      check('setSnowCount：0〜3000 に切って雪の配列を作り直す（99999→3000・−5→0・文字→0・1000→1000。配列の長さも合う・中は全部有限）', (() => {
        const r = [L.setSnowCount(q0, 1000), q0.snow.n, q0.snow.pos.length, q0.snow.pos !== arr0, Array.from(q0.snow.pos).every(Number.isFinite), L.setSnowCount(q0, 99999), q0.snow.n, L.setSnowCount(q0, -5), q0.snow.n, q0.snow.pos.length, L.setSnowCount(q0, 'x'), L.setSnowCount(null, 5)];
        return r.join() === '1000,1000,3000,true,true,3000,3000,0,0,0,0,0';
      })(), null);
      const s = L.create(4, {});
      const out = [];
      const inside = (q) => {
        const P = q.snow.pos;
        for (let i = 0; i < q.snow.n; i++) {
          const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
          if (Math.hypot(x, y, z) > C.R_IN + 1e-4 || y < L.ground(x, z) - 1e-4 || !Number.isFinite(x + y + z)) { out.push([q.t, i, x, y, z]); return; }
        }
      };
      inside(s);
      run(L, s, 30, (q, i) => ({ sx: 0.6, sy: 1, flap: i % 50 === 0, shake: i % 600 === 0 }), 1 / 60, (q, i) => { if (i % 10 === 0) inside(q); });
      check('30 秒（飛ぶ・ふわっ・ゆらす）でも全部の粒がガラスの内側・地面より上・有限', out.length === 0, out.slice(0, 3));
      check('粒の数は変わらない（配列の長さも）', s.snow.n === 2000 && s.snow.pos.length === 6000 && s.snow.vel.length === 6000 && s.snow.rest.length === 2000, null);
      // ふわっ：0.8 以内の粒が外へ
      const f = L.create(5, {});
      inAir(L, f, 0, 0.5, 0);
      const cx = 0, cy = 0.5 + C.R_CHICK, cz = 0;
      const P = f.snow.pos, V = f.snow.vel;
      const radial = (i) => { const dx = P[3 * i] - cx, dy = P[3 * i + 1] - cy, dz = P[3 * i + 2] - cz, d = Math.hypot(dx, dy, dz); return (V[3 * i] * dx + V[3 * i + 1] * dy + V[3 * i + 2] * dz) / d; };
      const ids = [], far = [];
      for (let i = 0; i < f.snow.n; i++) { const d = Math.hypot(P[3 * i] - cx, P[3 * i + 1] - cy, P[3 * i + 2] - cz); if (d < 0.6 && d > 0.05) ids.push(i); else if (d > 1.0 && far.length < 50) far.push(i); }
      const before = ids.map(radial), farV = far.map((i) => V[3 * i + 1]);
      L.step(f, { flap: true }, 0);
      const after = ids.map(radial);
      check('ふわっ で ひよこから 0.8 以内の粒が外へ押される（外向きの速さが 1.2·(1 − d/0.8) 増える）・遠い粒は変わらない', ids.length >= 3 && ids.every((i, k) => near(after[k] - before[k], C.FLAP_SNOW_V * (1 - Math.hypot(P[3 * i] - cx, P[3 * i + 1] - cy, P[3 * i + 2] - cz) / 0.8), 1e-3)) && far.every((i, k) => V[3 * i + 1] === farV[k]), { n: ids.length });
      // ゆらす：止まっていた粒が舞う
      const g = L.create(6, {});
      inAir(L, g, 0, 2.5, 0);
      run(L, g, 25, (q) => ({ flap: q.chick.y < 2 }));
      const rest = []; for (let i = 0; i < g.snow.n; i++) if (g.snow.rest[i] > 0) rest.push(i);
      const y0 = rest.map((i) => g.snow.pos[3 * i + 1]);
      const e = L.step(g, { shake: true }, 1 / 60);
      run(L, g, 0.1);
      const up = rest.filter((i, k) => g.snow.vel[3 * i + 1] > 0 && g.snow.pos[3 * i + 1] > y0[k] + 0.02).length;
      check('ゆらす：shake の出来事・止まっていた粒（地面）の 80% 以上が舞い上がる', ofType(e, 'shake').length === 1 && rest.length >= 50 && up >= 0.8 * rest.length, { rest: rest.length, up });
      const e2 = L.step(g, { shake: true }, 1 / 60);
      check('ゆらす は 1 秒に 1 回（SHAKE_COOL）', ofType(e2, 'shake').length === 0 && g.shakeT > 0, g.shakeT);
      run(L, g, 20);
      let down = 0; for (let i = 0; i < g.snow.n; i++) if (g.snow.rest[i] > 0 || g.snow.vel[3 * i + 1] < 0) down++;
      check('20 秒で 70% 以上の粒がまた降りてくる（下向き・地面で止まっている）', down >= 0.7 * g.snow.n, down);
      // 地面に着いた粒は 3〜6 秒で上（y > 1.5）から降り直す
      const h = L.create(8, { snow: 300 });
      let landedAt = null, idx = -1, respawnY = null, restMax = 0;
      run(L, h, 40, {}, 1 / 120, (q) => {
        for (let i = 0; i < q.snow.n; i++) restMax = Math.max(restMax, q.snow.rest[i]);
        if (idx < 0) { for (let i = 0; i < q.snow.n; i++) if (q.snow.rest[i] > 0) { idx = i; landedAt = q.t; break; } }
        else if (respawnY === null && q.snow.rest[idx] === 0) respawnY = [q.t - landedAt, q.snow.pos[3 * idx + 1]];
      });
      check('地面に着いた粒は 3〜6 秒止まり、ドームの上の方（y > 1.5）から降り直す', idx >= 0 && respawnY && respawnY[0] >= 3 - 0.02 && respawnY[0] <= 6 + 0.02 && respawnY[1] > 1.4 && restMax <= 6, { idx, respawnY, restMax });
      // 降る速さ 0.12〜0.30
      const v = L.create(9, { snow: 500 });
      run(L, v, 6);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < v.snow.n; i++) if (v.snow.rest[i] === 0) { lo = Math.min(lo, -v.snow.vel[3 * i + 1]); hi = Math.max(hi, -v.snow.vel[3 * i + 1]); }
      check('降る速さは粒ごとに 0.12〜0.30 u/s', lo >= 0.12 - 0.01 && hi <= 0.30 + 0.01 && hi - lo > 0.1, [lo, hi]);
    },
  },
  {
    id: 'GL10', tier: 'full', node: true, solo: true, flaky: { why: 'Node で step の時間を測る', checks: /ms/ }, title: 'スノードーム：重さ（雪 2000・Node で step(1/60) の中央 0.5ms 以内・1 刻み（1/120）の中央 0.25ms 以内・ふわっ と ゆらす を含む 95% 1ms 以内）',
    run({ check, root }) {
      const L = load(root);
      const s = L.create(1, {});
      const r = lcg(5);
      const inp = (i) => ({ sx: Math.sin(i / 37), sy: 0.8, flap: i % 40 === 0, shake: i % 300 === 7 });
      for (let i = 0; i < 300; i++) L.step(s, inp(i), 1 / 60);
      const ms = [];
      for (let i = 0; i < 1200; i++) { const q = inp(i + r()); const t0 = process.hrtime.bigint(); L.step(s, q, 1 / 60); ms.push(Number(process.hrtime.bigint() - t0) / 1e6); }
      ms.sort((a, b) => a - b);
      const one = [];
      for (let i = 0; i < 600; i++) { const t0 = process.hrtime.bigint(); L.step(s, { sx: 0.3, sy: 1 }, 1 / 120); one.push(Number(process.hrtime.bigint() - t0) / 1e6); }
      one.sort((a, b) => a - b);
      const med = ms[600], p95 = ms[1140], med1 = one[300];
      check(`step(1/60) の中央 ≦ 0.5ms（${med.toFixed(3)}ms）`, med <= 0.5, med);
      check(`1 刻み（1/120）の中央 ≦ 0.25ms（${med1.toFixed(3)}ms）`, med1 <= 0.25, med1);
      check(`step(1/60) の 95% ≦ 1ms（${p95.toFixed(3)}ms）`, p95 <= 1, p95);
    },
  },
  {
    id: 'GL11', tier: 'smoke', node: true, title: 'スノードーム：反応（家に近づくと light 1 回・10 秒で消える・3 秒以内のくり返しは音なし・街灯・木の星で suzu・雪だるまで snowman・ガラスに速く当たると bump と光の輪・ゆっくりなら音なし）',
    run({ check, root }) {
      const L = load(root);
      const C = L.CONST;
      const S = Object.fromEntries(L.SCENE.map((o, i) => [o.id, { ...o, i }]));
      // 近さの点のそばに ひよこ（中心＝足もと＋R_CHICK）を置く
      const put = (s, o, dx, dy = 0) => Object.assign(s.chick, { x: o.x + dx, y: o.ay + dy - C.R_CHICK, z: o.z, vx: 0, vy: 0, vz: 0, landed: false });
      const away = (s) => Object.assign(s.chick, { x: 0, y: 2.5, z: 3.0, vx: 0, vy: 0, vz: 0, landed: false });
      const h = S.house0;
      const s = L.create(1, { snow: 0 });
      check('始めは どの灯りも消えている・入った所が無ければ出来事なし', s.lights.every((x) => x.t === 0) && run(L, s, 0.5).filter((e) => e.type !== 'land').length === 0, null);
      put(s, h, 0.75);
      const e1 = run(L, s, 2, (q) => { q.chick.vy = 0; return {}; });
      const l1 = ofType(e1, 'light');
      check('家に近づくと light 1 回（id・kind house・k＝0〜4）・灯りは LIGHT_HOLD（10）', l1.length === 1 && l1[0].id === 'house0' && l1[0].kind === 'house' && l1[0].k === h.k && l1[0].k >= 0 && l1[0].k <= 4 && s.lights[h.i].t === C.LIGHT_HOLD, [l1, s.lights[h.i]]);
      away(s);
      const tl = s.t;
      let off = null;
      run(L, s, 11, {}, 1 / 60, (q) => { if (off === null && q.lights[h.i].t === 0) off = q.t - tl; });
      check('離れても灯りは 10 秒ついていて（t が減る）、10 秒＋α で消える', off !== null && near(off, 10, 0.05), off);
      // 3 秒以内のくり返しは音なし（灯りは またつく）
      const r = L.create(1, { snow: 0 });
      put(r, h, 0.75); const a1 = ofType(run(L, r, 0.3, (q) => { q.chick.vy = 0; return {}; }), 'light').length;
      away(r); run(L, r, 0.5);
      put(r, h, 0.75); const a2 = ofType(run(L, r, 0.3, (q) => { q.chick.vy = 0; return {}; }), 'light').length;
      const t2 = r.lights[h.i].t;
      away(r); run(L, r, 2.5);
      put(r, h, 0.75); const a3 = ofType(run(L, r, 0.3, (q) => { q.chick.vy = 0; return {}; }), 'light').length;
      check('3 秒以内に入り直しても音（light）は出ない・灯りは またつく・3 秒たてば また出る', a1 === 1 && a2 === 0 && t2 === C.LIGHT_HOLD && a3 === 1, [a1, a2, t2, a3]);
      // 中にいる間は くり返さない
      const stay = L.create(1, { snow: 0 });
      put(stay, h, 0.75);
      const es = run(L, stay, 8, (q) => { q.chick.vy = 0; q.chick.vx = 0; q.chick.vz = 0; return {}; });
      check('近くにいる間（8 秒）は light が 1 回だけ（3 秒ごとに鳴らない）', ofType(es, 'light').length === 1, ofType(es, 'light').length);
      // 街灯
      const lp = S.lamp1, ls = L.create(1, { snow: 0 });
      put(ls, lp, 0.4);
      const el = ofType(L.step(ls, {}, 1 / 60), 'light');
      check('街灯に近づくと light（kind lamp・k）・電球がともる', el.length === 1 && el[0].id === 'lamp1' && el[0].kind === 'lamp' && el[0].k === lp.k && ls.lights[lp.i].t === C.LIGHT_HOLD, el);
      // 木の星
      const tr = S.tree, ts = L.create(1, { snow: 0 });
      put(ts, tr, 0, 0.2);
      const et = L.step(ts, {}, 1 / 60);
      check('もみの木の星にさわると suzu（light ではない）・木の灯りがつく', ofType(et, 'suzu').length === 1 && ofType(et, 'light').length === 0 && ts.lights[tr.i].t === C.LIGHT_HOLD, et);
      // 雪だるま
      const sm = S.snowman, ss = L.create(1, { snow: 0 });
      put(ss, sm, 0.5);
      const em = L.step(ss, {}, 1 / 60);
      check('雪だるまに近づくと snowman', ofType(em, 'snowman').length === 1 && ss.lights[sm.i].t === C.LIGHT_HOLD, em);
      check('灯りの数の外れ：遠い所では何も起きない（木・雪だるま・街灯・家）', (() => { const z = L.create(1, { snow: 0 }); away(z); return run(L, z, 1).length === 0; })(), null);
      // ガラス
      const gb = inAir(L, L.create(1, { snow: 0 }), 3.3, 0, 0);
      gb.chick.vx = 2.0;
      const eb = run(L, gb, 0.5);
      const bb = ofType(eb, 'bump');
      check('ガラスに速く当たると bump 1 回（speed ≧ 0.5）・はね返る（外向きの速さ −0.3 倍）・光の輪（hit.t > 0・ガラスの上）', bb.length === 1 && bb[0].speed >= 0.5 && gb.chick.vx < 0 && near(Math.hypot(gb.hit.x, gb.hit.y, gb.hit.z), C.R_DOME, 1e-9) && gb.hit.x > 3.5, [bb, gb.chick.vx, gb.hit]);
      check('はね返りの強さは 0.3（当たった直後の速さが 当たる前の 0.3 倍くらい）', near(-gb.chick.vx, bb[0].speed * 0.3, 0.15), [gb.chick.vx, bb[0] && bb[0].speed]);
      run(L, gb, 1);
      check('光の輪は 0.6 秒で消える', gb.hit.t === 0, gb.hit.t);
      const gs = inAir(L, L.create(1, { snow: 0 }), 3.5, 0, 0);
      gs.chick.vx = 0.3;
      check('ゆっくり当たるときは bump なし（音なし）', ofType(run(L, gs, 1), 'bump').length === 0, null);
    },
  },
  {
    id: 'GL12', tier: 'smoke', node: true, title: 'スノードーム：スティックの曲がり（遊び 0.12 未満は 0・長さ ≦ 1・向きはそのまま・NaN は 0）・保存の検証（loadHelp は "1" だけ true・壊れた値でも落ちない）・景色の置き場所 SCENE',
    run({ check, root }) {
      const L = load(root);
      const c = (x, y) => L.curve(x, y);
      check('遊び：長さ 0.12 未満は 0', [[0, 0], [0.1, 0], [0, -0.119], [0.08, 0.08]].every(([x, y]) => { const r = c(x, y); return r.sx === 0 && r.sy === 0; }), null);
      const r1 = c(1, 0), r2 = c(0, -1), r3 = c(0.56, 0), r4 = c(5, 5);
      check('いっぱい（1）で 1・((0.56−0.12)/0.88)^1.5＝0.3536・長さは 1 をこえない（5,5 → 長さ 1・45°）',
        near(r1.sx, 1, 1e-12) && r1.sy === 0 && near(r2.sy, -1, 1e-12) && near(r3.sx, Math.pow(0.5, 1.5), 1e-9) && near(Math.hypot(r4.sx, r4.sy), 1, 1e-12) && near(r4.sx, r4.sy, 1e-12), [r1, r2, r3, r4]);
      let mono = true, prev = -1;
      for (let d = 0; d <= 1.5; d += 0.01) { const m = Math.hypot(c(d * 0.6, d * 0.8).sx, c(d * 0.6, d * 0.8).sy); if (m < prev - 1e-12 || m > 1 + 1e-12) mono = false; prev = m; }
      check('倒すほど大きく（へらない）・いつも ≦ 1', mono, null);
      check('NaN・Infinity・文字・null でも有限（数でない所は 0）', [[NaN, NaN], [Infinity, 0], ['a', 'b'], [null, undefined], [{}, []]].every(([x, y]) => { const r = c(x, y); return Number.isFinite(r.sx) && Number.isFinite(r.sy) && r.sx === 0 && r.sy === 0; }) && near(c(NaN, 1).sy, 1, 1e-12), null);
      const vals = ['1', 1, true, '0', '', ' 1', '1 ', 'true', '01', null, undefined, {}, [1], '{"v":1}', 'x'.repeat(1e5)];
      let threw = false; const got = [];
      for (const v of vals) { try { got.push(L.loadHelp(v)); } catch (e) { threw = true; } }
      check('loadHelp は文字の "1" だけ true（ほかは「見ていない」＝false）・落ちない', !threw && got[0] === true && got.slice(1).every((x) => x === false), got);
      check('保存キーは snowglobe.help の 1 つ', L.CONST.HELP_KEY === 'snowglobe.help', L.CONST.HELP_KEY);
      // SCENE
      const S = L.SCENE, kinds = S.map((o) => o.kind).sort().join(',');
      check('SCENE は 家 3・街灯 2・もみの木 1・雪だるま 1（{ id, kind, x, z, r, h, reach } と base・ay・k）・id がちがう',
        kinds === 'house,house,house,lamp,lamp,snowman,tree' && new Set(S.map((o) => o.id)).size === S.length &&
        S.every((o) => ['x', 'z', 'r', 'h', 'reach', 'base', 'ay', 'k'].every((k) => Number.isFinite(o[k])) && o.r > 0 && o.h > 0 && o.reach > 0 && near(o.base, L.ground(o.x, o.z), 1e-12)), S.map((o) => o.id));
      const rIn = L.CONST.R_IN - L.CONST.R_CHICK;
      check('物はどれもドームの中（地面の円の内側）・始めの ひよこ と重ならない・近さの点に ひよこが届く（円柱の外か上から）',
        S.every((o) => Math.hypot(o.x, o.z) + o.r < 3.2 && Math.hypot(o.x, o.z, o.base + o.h) < rIn) &&
        S.every((o) => Math.hypot(o.x - 0, o.z - 1.2) > o.r + L.CONST.R_CHICK) &&
        S.every((o) => o.ay >= o.base + o.h || o.r + L.CONST.R_CHICK < o.reach), null);
      check('家と街灯の音の高さ k は 0〜4 の整数', S.filter((o) => o.kind === 'house' || o.kind === 'lamp').every((o) => Number.isInteger(o.k) && o.k >= 0 && o.k <= 4), S.map((o) => o.k));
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
