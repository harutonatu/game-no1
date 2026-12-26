// NL: あおみさき サーキットの計算（Node で games/circuit/ の track・physics・race・cars を直接読む）。約束 docs/circuit-contract.md
//   無いときに合格にしない：読めなければ例外で不合格にする。
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

let mem;
const load = (root) => (mem ||= (async () => {
  const at = (f) => import(pathToFileURL(path.join(root, 'games/circuit', f)).href);
  const [{ track }, { createRace }, cars] = await Promise.all([at('track.js'), at('race.js'), at('cars.js')]);
  if (!track || !createRace || !cars.CARS) throw new Error('games/circuit の track / createRace / CARS が無い');
  return { track, createRace, CARS: cars.CARS, COLORS: cars.COLORS };
})());
const DT = 1 / 120, N0 = { steer: 0, throttle: 0, brake: 0, handbrake: 0 };
const mk = (G, o = {}) => G.createRace({
  track: G.track, laps: o.laps ?? 1, mode: o.mode || 'race', difficulty: o.difficulty ?? 1, env: { wet: o.wet || 0 },
  cars: Array.from({ length: o.n || 1 }, (_, i) => { const c = G.CARS[(i + (o.car || 0)) % G.CARS.length]; return { id: c.id, spec: c.spec, dims: c.dims, isPlayer: i === 0, name: i ? 'あいて' + i : 'あなた', skill: 0.8, color: 0 }; }),
});
// 自動運転で終わるか sec 秒まで進める
function drive(r, sec, each) { const ev = []; r.autopilotPlayer(true); for (let i = 0; i < sec * 120; i++) { r.step(DT, N0); if (r.events) ev.push(...r.events); if (each) each(i); if (r.phase === 'finished') break; } return ev; }
const finite = (s) => [s.x, s.y, s.z, s.yaw, s.speed, s.rpm].every(Number.isFinite);

export const tests = [
  {
    id: 'NL1', tier: 'smoke', title: 'サーキット：コースが 1 周つながっている・車 6 台・10 色・配信するファイルが sw.js の APP_FILES と同じ',
    async run({ check, root }) {
      const G = await load(root), T = G.track;
      let gap = 0; for (let i = 0; i < T.n; i++) { const j = (i + 1) % T.n; gap = Math.max(gap, Math.hypot(T.x[j] - T.x[i], T.y[j] - T.y[i], T.z[j] - T.z[i])); }
      check(`点の間がどこも 3m 以内（最大 ${gap.toFixed(2)}m・${T.n} 点）＝終わりと始まりもつながる`, T.n > 1000 && gap > 0 && gap < 3, gap);
      check('車 6 台の id が gt・mr・tc・ls・dr・tg（保存に使うので変えない）・色 10', G.CARS.map((c) => c.id).join() === 'gt,mr,tc,ls,dr,tg' && G.COLORS.length === 10, G.CARS.map((c) => c.id));
      const dir = path.join(root, 'games/circuit'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
      const listed = [...sw.matchAll(/"\.\/games\/circuit\/([^"]+)"/g)].map((m) => m[1]).sort(), actual = fs.readdirSync(dir).sort();
      check(`games/circuit/ の ${actual.length} ファイルが全部 APP_FILES にある（オフラインで開ける）`, sw.includes('"./games/circuit/"') && JSON.stringify(listed) === JSON.stringify(actual), { listed, actual });
      const miss = []; for (const f of actual.filter((x) => x.endsWith('.js'))) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:from|import)\s*\(?['"](\.[^'"]+)['"]/g)) if (!fs.existsSync(path.join(dir, m[1]))) miss.push(f + '→' + m[1]);
      check('import の先のファイルが全部ある', miss.length === 0, miss);
    },
  },
  {
    id: 'NL2', tier: 'full', title: 'サーキット：6 台とも、晴れと雨で 1 周まわれる（自動運転。90〜160 秒・雨のほうが遅い・数がこわれない）', timeout: 120000,
    async run({ check, root }) {
      const G = await load(root);
      for (let c = 0; c < G.CARS.length; c++) {
        const t = [0, 1].map((wet) => { const r = mk(G, { car: c, wet }); let ok = true; drive(r, 260, (i) => { if (i % 60 === 0 && !finite(r.sims[0].state)) ok = false; }); return { ph: r.phase, t: r.player.lapTimes[0], ok }; });
        check(`${G.CARS[c].name}：晴れ ${t[0].t?.toFixed(1)} 秒・雨 ${t[1].t?.toFixed(1)} 秒`, t.every((x) => x.ok && x.t > 90 && x.t < 170) && t[1].t > t[0].t, t);
      }
    },
  },
  {
    id: 'NL3', tier: 'full', title: 'サーキット：8 台のレースが全員の順位つきで終わる', timeout: 120000,
    async run({ check, root }) {
      const G = await load(root), r = mk(G, { n: 8 }), ev = drive(r, 300), s = r.standings();
      check(`8 台のレースが終わる（${r.time.toFixed(0)} 秒）・finish の知らせがある`, r.phase === 'finished' && ev.some((e) => e.type === 'finish'), { ph: r.phase, ev: [...new Set(ev.map((e) => e.type))] });
      check('順位の表に 8 台が 1 回ずつ', s.length === 8 && new Set(s.map((x) => x.name ?? x.i ?? x.entry)).size === 8, s.map((x) => x.name));
    },
  },
  {
    id: 'NL4', tier: 'full', title: 'サーキット：でたらめな操作を 3 分続けても、数がこわれず、コースの外へ飛んでいかない', timeout: 120000,
    async run({ check, root }) {
      const G = await load(root), r = mk(G, { mode: 'free', laps: 0 }); let a = 7; const rnd = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let inp = N0, bad = null, far = 0, moved = 0;
      for (let i = 0; i < 180 * 120; i++) {
        if (i % 40 === 0) inp = { steer: rnd() * 2 - 1, throttle: rnd() < 0.75 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0, handbrake: rnd() < 0.05 ? 1 : 0 };
        r.step(DT, inp); const s = r.sims[0].state; if (!finite(s)) { bad = i; break; }
        moved = Math.max(moved, Math.abs(s.speed)); if (i % 30 === 0) far = Math.max(far, Math.hypot(s.x - G.track.x[s.i ?? G.track.nearest(s.x, s.z)], s.z - G.track.z[s.i ?? G.track.nearest(s.x, s.z)]));
      }
      check(`数がこわれない・動いた（最高 ${(moved * 3.6).toFixed(0)}km/h）・コースの真ん中から最大 ${far.toFixed(0)}m`, bad === null && moved > 10 && far < 60, { bad, far, moved });
    },
  },
  {
    id: 'NL5', tier: 'full', title: 'サーキット：タイムアタックの走りの記録（ゴースト）ができ、途中の場所を取り出せる', timeout: 120000,
    async run({ check, root }) {
      const G = await load(root), r = mk(G, { mode: 'time', laps: 0 }); const ev = []; r.autopilotPlayer(true);
      for (let i = 0; i < 280 * 120 && !ev.length; i++) { r.step(DT, N0); ev.push(...r.events.filter((e) => e.type === 'lap')); }
      const g = r.ghost && JSON.parse(JSON.stringify(r.ghost)), p = g && r.sampleGhost(g, g.lapTime / 2, {});
      check(`1 周 ${g?.lapTime?.toFixed(2)} 秒の記録が JSON にしても使え、半分の時間の場所が有限の数`, ev.length > 0 && !!g && g.lapTime > 90 && Number.isFinite(p.x) && Number.isFinite(p.z), { ev: ev.length, p });
    },
  },
  {
    id: 'NL6', tier: 'full', title: 'サーキット：左右ボタンだけ・アクセル踏みっぱなしの運転（ブレーキ補助あり）で、壁に当たり続けず、勝手なブレーキが多すぎない（ユーザー「ハンドルを切るとスピードがガックリ下がる」2026-12-26）・切るとすぐ曲がり始める', timeout: 120000,
    async run({ check, root }) {
      const G = await load(root), T = G.track, at = (f) => import(pathToFileURL(path.join(root, 'games/circuit', f)).href);
      const { racePath } = await at('ai.js'), { steerRates } = await at('input.js'), line = racePath(T).lat;
      const toward = (v, t, up, dn) => { const m = (Math.abs(t) > Math.abs(v) && t * v >= 0 ? up : dn) / 120, d = t - v; return Math.abs(d) <= m ? t : v + Math.sign(d) * m; };
      // every：何コマごとにボタンを選び直すか（12＝0.1 秒、30＝0.25 秒＝反応の遅い人）
      const go = (car, every, wet) => {
        const r = mk(G, { car, mode: 'time', laps: 0, wet }), S = r.sims[0].state, q = {}; Object.assign(r.sims[0].assist, { abs: 1, tcs: 1, stability: 1, steerHelp: 1, autoGear: true, brakeHelp: 1 });
        let st = 0, b = 0, hits = 0, last = -9, brk = 0, pv = 0, dec = 0, n = 0;
        for (let i = 0; i < 200 * 120 && !r.player.lapTimes.length; i++) {
          if (i % every === 0) { const s = S.s + 8 + S.speed * 0.45, k = Math.floor((((s % T.length) + T.length) % T.length) / T.ds) % T.n; T.at(s, line[k], q); let d = Math.atan2(q.x - S.x, q.z - S.z) - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); b = d > 0.035 ? -1 : d < -0.035 ? 1 : 0; }
          const w = steerRates(S.speed); st = toward(st, b * w.top, w.up, w.dn); r.step(DT, { steer: st, throttle: 1, brake: 0, handbrake: 0 });
          if (S.hit > 0.04) { if (i - last > 48) hits++; last = i; } else if (S.brake > 0.2 && i > 240) dec = Math.max(dec, (pv - S.speed) * 120 / 9.81);
          if (i > 240) { n++; if (S.brake > 0.2) brk++; } pv = S.speed;
        }
        return { t: r.player.lapTimes[0], hits, brk: brk / n, dec };
      };
      for (let c = 0; c < G.CARS.length; c++) for (const [every, wet, name, maxHits] of [[12, 0, '晴れ', 0], [30, 0, '反応の遅い人', 3], [12, 1, '雨', 1]]) {
        const x = go(c, every, wet);
        check(`${G.CARS[c].name}・${name}：1 周 ${x.t?.toFixed(1)} 秒・壁 ${x.hits} 回・勝手なブレーキ ${(x.brk * 100).toFixed(0)}%（15% 以下。直す前は 29〜42%）・急減速 ${x.dec.toFixed(2)}G`, x.t > 80 && x.hits <= maxHits && x.brk <= 0.15 && x.dec <= 1.05, x);
      }
      const w = steerRates(130 / 3.6); check(`130km/h でボタンを押してから切りきるまで 0.3〜0.4 秒（${(w.top / w.up).toFixed(2)} 秒。0.17 秒からユーザーが 2 倍に決めた 2026-12-26）`, w.top / w.up >= 0.3 && w.top / w.up <= 0.4, w);
    },
  },
];
