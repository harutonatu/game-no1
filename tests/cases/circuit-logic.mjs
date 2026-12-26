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
    id: 'NL1', tier: 'smoke', title: 'サーキット：コースが 1 周つながっている・車 4 台・10 色・配信するファイルが sw.js の APP_FILES と同じ',
    async run({ check, root }) {
      const G = await load(root), T = G.track;
      let gap = 0; for (let i = 0; i < T.n; i++) { const j = (i + 1) % T.n; gap = Math.max(gap, Math.hypot(T.x[j] - T.x[i], T.y[j] - T.y[i], T.z[j] - T.z[i])); }
      check(`点の間がどこも 3m 以内（最大 ${gap.toFixed(2)}m・${T.n} 点）＝終わりと始まりもつながる`, T.n > 1000 && gap > 0 && gap < 3, gap);
      check('車 4 台の id が gt・mr・tc・ls（保存に使うので変えない）・色 10', G.CARS.map((c) => c.id).join() === 'gt,mr,tc,ls' && G.COLORS.length === 10, G.CARS.map((c) => c.id));
      const dir = path.join(root, 'games/circuit'), sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
      const listed = [...sw.matchAll(/"\.\/games\/circuit\/([^"]+)"/g)].map((m) => m[1]).sort(), actual = fs.readdirSync(dir).sort();
      check(`games/circuit/ の ${actual.length} ファイルが全部 APP_FILES にある（オフラインで開ける）`, sw.includes('"./games/circuit/"') && JSON.stringify(listed) === JSON.stringify(actual), { listed, actual });
      const miss = []; for (const f of actual.filter((x) => x.endsWith('.js'))) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:from|import)\s*\(?['"](\.[^'"]+)['"]/g)) if (!fs.existsSync(path.join(dir, m[1]))) miss.push(f + '→' + m[1]);
      check('import の先のファイルが全部ある', miss.length === 0, miss);
    },
  },
  {
    id: 'NL2', tier: 'full', title: 'サーキット：4 台とも、晴れと雨で 1 周まわれる（自動運転。90〜160 秒・雨のほうが遅い・数がこわれない）', timeout: 120000,
    async run({ check, root }) {
      const G = await load(root);
      for (let c = 0; c < 4; c++) {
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
];
