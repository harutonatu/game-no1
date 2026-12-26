// NB: サーキットの「環状バトル」の計算（Node で games/circuit/ の rivals・garage・battle を直接読む）。約束 docs/circuit-battle-contract.md §3
//   無いときに合格にしない：読めなければ例外で不合格にする。
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let mem;
const load = (root) => (mem ||= (async () => {
  const at = (f) => import(pathToFileURL(path.join(root, 'games/circuit', f)).href);
  const [R, G, B, race, osaka, ai, inp, specs, tokyo] = await Promise.all(['rivals.js', 'garage.js', 'battle.js', 'race.js', 'track-osaka.js', 'ai.js', 'input.js', 'car-specs.js', 'track-tokyo.js'].map(at));
  if (!R.RIVALS || !G.settle || !B.createBattle || !osaka.track) throw new Error('games/circuit の RIVALS / settle / createBattle / 大阪の track が無い');
  if (!tokyo.track || !R.teamsOf || !R.cityOf) throw new Error('東京のコース・teamsOf・cityOf が無い');
  return { ...R, ...G, ...B, createRace: race.createRace, T: osaka.track, line: ai.racePath(osaka.track).lat, TK: tokyo.track, tkLine: ai.racePath(tokyo.track).lat, rates: inp.steerRates, CARS: specs.CARS, COLORS: specs.COLORS };
})());
// 東京で走るときの G（コースと走りの線だけ入れかえる）
const tokyoOf = (G) => ({ ...G, T: G.TK, line: G.tkLine });
const DT = 1 / 120, N0 = { steer: 0, throttle: 0, brake: 0, handbrake: 0 };
const ASSIST = { abs: 1, tcs: 1, stability: 1, steerHelp: 1, autoGear: true, brakeHelp: 1 };
const finite = (s) => [s.x, s.y, s.z, s.yaw, s.speed, s.rpm].every(Number.isFinite);
const careerOf = (G, lv, car = G.START_CAR) => { const c = G.newCareer(); c.car = car; c.owned[car] = { color: 0, tune: Object.fromEntries(G.PARTS.map((p) => [p.id, lv])) }; return c; };
const mk = (G, career, ids, seed = 1, startS) => {
  const rs = ids.map(G.rivalOf), race = G.createRace({ track: G.T, mode: 'free', laps: 0, difficulty: 2, seed, env: { wet: 0 }, cars: G.battleCars(career, rs, { assist: ASSIST }) });
  return { race, b: G.createBattle({ track: G.T, race, rivals: rs, seed, startS }) };
};
// 左右ボタンだけ・アクセル踏みっぱなしの人。every：何コマごとにボタンを選び直すか（12＝0.1 秒、30＝0.25 秒＝反応の遅い人）
function pilot(G, race, every) {
  const T = G.T, S = race.player.sim.state, q = {}; let st = 0, b = 0, i = 0;
  return () => {
    if (i++ % every === 0) { const s = S.s + 8 + S.speed * 0.45, k = Math.floor((((s % T.length) + T.length) % T.length) / T.ds) % T.n; T.at(s, G.line[k], q); let d = Math.atan2(q.x - S.x, q.z - S.z) - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); b = d > 0.035 ? -1 : d < -0.035 ? 1 : 0; }
    const w = G.rates(S.speed), t = b * w.top, m = (Math.abs(t) > Math.abs(st) && t * st >= 0 ? w.up : w.dn) / 120, d = t - st; st = Math.abs(d) <= m ? t : st + Math.sign(d) * m;
    return { steer: st, throttle: 1, brake: 0, handbrake: 0 };
  };
}
function fight(G, career, ids, { every = 12, seed = 1, drive, sec = 360, each, startS } = {}) {
  const { race, b } = mk(G, career, ids, seed, startS), p = drive || pilot(G, race, every), ev = []; let bad = 0;
  for (let i = 0; i < sec * 120 && b.phase !== 'end'; i++) {
    race.step(DT, p(i, race)); b.step(DT, { passing: b.canPass >= 0 && i % 60 < 5 }); for (const e of b.events) ev.push({ ...e, at: b.time });
    if (![b.me.spirit, b.lead, b.time, ...b.foes.flatMap((f) => [f.spirit, f.gap])].every(Number.isFinite) || b.me.spirit < 0 || b.foes.some((f) => f.spirit < 0 || f.spirit > f.max) || !race.sims.every((s) => finite(s.state))) bad++;
    if (each) each(b, race, i);
  }
  return { b, race, ev, bad, win: b.winner === 'me', time: b.time, order: ev.map((e) => e.type).filter((t) => !['drain', 'hit', 'canpass', 'say'].includes(t)).join() };
}
// 勝負の途中（battle）まで進めた物を作る。あとは車を手で動かして、減り方だけを見る
function inBattle(G, ids) {
  const { race, b } = mk(G, careerOf(G, 0), ids), p = pilot(G, race, 12);
  for (let i = 0; i < 120 * 60 && b.phase !== 'battle'; i++) { race.step(DT, p()); b.step(DT, { passing: b.canPass >= 0 && i % 60 < 5 }); }
  const base = race.player.progress, foe = race.entries.slice(1).map((e, i) => e.progress - b.foes[i].gap - base); race.events.length = 0;
  return { race, b, // gaps：相手が前にいる距離
    hold: (gaps, sec) => { const ev = []; for (let i = 0; i < sec * 120 && b.phase === 'battle'; i++) { race.entries.slice(1).forEach((e, k) => { e.progress = race.player.progress + foe[k] + gaps[k]; }); race.sims.forEach((s) => { s.state.hit = 0; }); b.step(DT, {}); ev.push(...b.events.map((e) => ({ ...e }))); } return ev; } };
}

// 五分になる強さ（はじめの車の部品の数 0..35）。相手の強さを変えたら、ここも合わせる
const LEVEL = [[['negiri'], 1], [['aoki', 'akaki'], 1], [['neon'], 5], [['dateni'], 8], [['senju'], 25], [['raijin', 'raiun'], 16], [['nushi'], 31]];
const LEVEL_T = [[['shihatsu'], 0], [['danzai'], 8], [['boukoku'], 13], [['gessyoku', 'nissyoku'], 21], [['yasou'], 28], [['maten'], 33]];

export const tests = [
  {
    id: 'NB1', tier: 'smoke', title: '環状バトル：相手の一覧が正しい（id・通り名の重なり無し・相棒が互いを指す・気力と賞金の範囲・車とチューン・せりふ）',
    async run({ check, root }) {
      const G = await load(root), R = G.RIVALS.filter((r) => r.city === 'osaka'), TM = G.teamsOf(), uniq = (f) => new Set(R.map(f)).size === R.length;
      check(`大阪 ${TM.length} 組 ${R.length} 人。id・通り名・読みに重なりが無い`, TM.length === 12 && R.length === 14 && TM.flat().length === 14 && uniq((r) => r.id) && uniq((r) => r.name) && uniq((r) => r.yomi));
      const need = ['零時のヒョウ柄女帝', '通天の雷神', '道頓堀ネオンの亡霊', '堺筋の堕天使', '環状の千手観音', '暗黒たこ焼き伯爵'];
      check('ユーザーに見せた 6 つの通り名が全部いる', need.every((n) => R.some((r) => r.name === n)), need.filter((n) => !R.some((r) => r.name === n)));
      const pairs = R.filter((r) => r.partner); check(`2 人組は ${pairs.length / 2} 組。相棒が互いを指し、段が同じ`, pairs.length >= 4 && pairs.length <= 6 && pairs.every((r) => G.rivalOf(r.partner)?.partner === r.id && r.partner !== r.id && G.rivalOf(r.partner).rank === r.rank));
      const QUIRK = ['panic', 'early', 'match', 'long', 'corner', 'late', 'blink', 'straight', 'block', 'alone', 'counter'], ids = ['gt', 'mr', 'tc', 'ls', 'dr', 'tg'], bad = R.filter((r) => !(ids.includes(r.car) && G.carOf(r.car)?.spec && r.rank >= 1 && r.rank <= 5 && r.skill >= 0 && r.skill <= 1 && r.spirit >= 80 && r.spirit <= 200 && r.prize > 0 && Number.isInteger(r.prize) && Number.isInteger(r.color) && G.COLORS[r.color]
        && G.PARTS.every((p) => Number.isInteger(r.tune[p.id]) && r.tune[p.id] >= 0 && r.tune[p.id] <= p.max) && ['straight', 'corner', 'nerve'].every((k) => Math.abs(r.traits[k]) <= 1) && ['meet', 'win', 'lose', 'passed', 'half'].every((k) => r.line[k] && r.line[k].length <= (/passed|half/.test(k) ? 22 : 40)) && QUIRK.includes(r.quirk) && r.hint && r.hint.length <= 50 && r.bio.endsWith(r.hint) && r.area && r.bio && r.pace > 0.8 && r.pace < 1.6));
      check('車・段・気力（80〜200）・賞金・色・チューン・せりふ（40 字まで。走りながら出る 2 つは 22 字まで）・癖と攻略のヒントが全員正しい', bad.length === 0, bad.map((r) => r.id));
      const top = R.filter((r) => r.rank === 5); check('段 5 は「環状の主」ひとりだけ。段が上がるほど速い', top.length === 1 && top[0].boss && top[0].name.includes('環状の主') && [2, 3, 4, 5].every((k) => Math.min(...R.filter((r) => r.rank === k).map((r) => r.pace)) > Math.max(...R.filter((r) => r.rank === k - 1).map((r) => r.pace))));
    },
  },
  {
    id: 'NB2', tier: 'smoke', title: '環状バトル：部品と車を買う（足りない・上限・持っていない・無い id）。お金が負の数にならない・チューンは元の車を変えず、段ごとに強くなる',
    async run({ check, root }) {
      const G = await load(root), c = G.newCareer(), other = G.CARS.find((x) => x.id !== c.car && G.CAR_PRICE[x.id]).id;
      c.money = 0; const poor = [G.buyPart(c, 'engine'), G.buyCar(c, other, 1), G.selectCar(c, other)];
      check('お金が足りないと買えない（money）・持っていない車は選べない（none）。何も変わらない', poor[0].reason === 'money' && poor[1].reason === 'money' && poor[2].reason === 'none' && c.money === 0 && c.owned[c.car].tune.engine === 0 && !c.owned[other], poor);
      const p1 = G.PARTS[0].price(1); c.money = p1; check('ちょうどの値段で買えて 0 円になる', G.buyPart(c, G.PARTS[0].id).ok && c.money === 0 && c.owned[c.car].tune[G.PARTS[0].id] === 1, c.money);
      c.money = 1e9; const up = G.PARTS.every((p) => { let last = 0; while (c.owned[c.car].tune[p.id] < p.max) { const y = p.price(c.owned[c.car].tune[p.id] + 1); if (!(y > last)) return false; last = y; if (!G.buyPart(c, p.id).ok) return false; } return G.buyPart(c, p.id).reason === 'max'; });
      check('7 種の部品を 5 まで上げられ、値段は段ごとに高くなり、その先は max', G.PARTS.length === 7 && up);
      check('無い部品・無い車は unknown', G.buyPart(c, 'nitro').reason === 'unknown' && G.buyCar(c, 'zz').reason === 'unknown' && G.selectCar(c, '__proto__').reason === 'unknown');
      check('車を買うとその車に乗り換わる・2 回は買えない', G.buyCar(c, other, 99).ok && c.car === other && c.owned[other].color < G.COLORS.length && G.buyCar(c, other).reason === 'owned' && G.selectCar(c, G.START_CAR).ok);
      const all = (n) => Object.fromEntries(G.PARTS.map((p) => [p.id, n]));
      for (const car of G.CARS) {
        const was = JSON.stringify(car.spec), pw = [0, 1, 2, 3, 4, 5].map((n) => G.power(G.tuneSpec(car.spec, all(n)))), ks = ['speed', 'accel', 'corner', 'brake'];
        const top = [0, 5].map((n) => G.topSpeed(G.tuneSpec(car.spec, all(n))) * 3.6);
        check(`${car.name}：段ごとに 4 つの棒が下がらず、最大で 25 以上のびる（最高速の見積もり ${top.map((x) => x.toFixed(0)).join('→')}km/h）・元の spec は変わらない`, JSON.stringify(car.spec) === was && ks.every((k) => pw.every((x, i) => x[k] >= 0 && x[k] <= 100 && (!i || x[k] >= pw[i - 1][k])) && pw[5][k] - pw[0][k] >= 25) && top[1] > top[0] * 1.15, pw);
      }
    },
  },
  {
    id: 'NB3', tier: 'smoke', title: '環状バトル：精算（賞金・2 回目から減る・負けても少しもらえる）と、段が順に開く',
    async run({ check, root }) {
      const G = await load(root), c = G.newCareer(), open = () => G.nextRivals(c).filter((x) => !x.locked).map((x) => x.rival.rank), w = (id, o) => G.settle(c, { win: true, rivals: [id], lead: 100, time: 60, ...o });
      check('一覧は 12 行（2 人組は 1 行で partner つき）・はじめは段 1 だけ開いている', G.nextRivals(c).length === 12 && G.nextRivals(c).filter((x) => x.partner).length >= 2 && open().every((r) => r === 1) && open().length === 3);
      const m0 = c.money, l = G.settle(c, { win: false, rivals: ['takoyaki'], lead: -300, time: 30 });
      check('負けても賞金は減らず、少しもらえる', l.total > 0 && c.money === m0 + l.total && !c.beaten.takoyaki && c.stats.lose === 1, l);
      const a = [w('takoyaki'), w('takoyaki'), w('takoyaki'), w('takoyaki'), w('takoyaki')];
      check(`同じ相手への賞金：${a.map((x) => x.prize / 1e4).join('→')} 万円（減るが 0 にはならない）`, a[0].first && !a[1].first && a[1].prize < a[0].prize && a[4].prize > l.prize && a[4].prize === a[3].prize && a[0].unlocked.length === 0, a.map((x) => x.prize));
      const u = w('shoga'); check('段 1 を 2 組倒すと段 2 が開き、開いた人の id が返る', u.unlocked.length === G.teamsOf().flat().filter((r) => r.rank === 2).length && u.unlocked.every((id) => G.rivalOf(id).rank === 2), u.unlocked);
      const pair = G.settle(c, { win: true, rivals: ['aoki', 'akaki'], lead: 100, time: 60 }), one = G.rivalOf('aoki').prize + G.rivalOf('akaki').prize; check('2 人組は 2 人分もらえる', pair.prize === one && c.beaten.aoki === 1 && c.beaten.akaki === 1, pair);
      const got = [w('negiri').unlocked, w('neon').unlocked, w('dateni').unlocked, w('senju').unlocked, G.settle(c, { win: true, rivals: ['raijin', 'raiun'] }).unlocked].map((x) => x[0] && G.rivalOf(x[0]).rank);
      check('段 3・4・5 も順に開く（段 5 は段 4 の 2 組とも）', got[0] === 3 && !got[1] && got[2] === 4 && !got[3] && got[4] === 5, got);
      const rich = G.newCareer(); rich.money = G.ECON.moneyMax; G.settle(rich, { win: true, rivals: ['nushi'], lead: Infinity, time: -5 }); const odd = [G.settle(rich, { win: true, rivals: ['zzz'], lead: NaN, time: NaN }), G.settle(rich, {}), G.settle(rich)];
      check('おかしな数・無い id を渡しても、お金は 0〜上限の整数のまま', rich.money === G.ECON.moneyMax && odd.every((x) => x.total >= 0 && Number.isFinite(x.total)), odd);
      const q = G.newCareer(), at = (o) => G.settle(q, { rivals: ['takoyaki'], ...o }), t = [at({ win: false, foeLeft: 80, time: 20 }), at({ win: false, foeLeft: 8, time: 90 })], lost = q.lost.takoyaki;
      check(`負け：相手の気力をけずったほど多くもらえる（${t.map((x) => x.prize / 1e4).join('→')} 万円）・続けて負けた回数 ${lost}・最短には入らない`, t[1].prize > t[0].prize && t[1].prize < G.rivalOf('takoyaki').prize * 0.3 && lost === 2 && !q.best.takoyaki && !t[1].record, t);
      const b1 = [70.456, 80, 60.2, NaN, -1, 1e9].map((v) => at({ win: true, time: v })); check('最短の時間：はじめ・縮めたときだけ記録（前の値つき）・おかしな時間は入らない・勝つと負けの続きは消える', b1.map((x) => x.record?.old ?? '-').join() === '0,-,70.46,-,-,-' && q.best.takoyaki === 60.2 && b1.at(-1).best === 60.2 && !q.lost.takoyaki && G.nextRivals(q)[0].best === 60.2, b1.map((x) => x.record));
      // くり返しで次のチューン代がたまるか：段 r の相手に 10 回勝てば、7 つの部品の次の 1 段ぶんが買える
      const cost = (lv) => G.PARTS.reduce((s, p) => s + p.price(lv), 0), late = G.ECON.again.at(-1), wins = [1, 2, 3, 4].map((r) => Math.ceil(cost(r) / (Math.max(...G.teamsOf().filter((t) => t[0].rank === r).map((t) => t.reduce((s, x) => s + x.prize, 0))) * late)));
      check(`同じ相手だけでも、全部の部品の次の 1 段ぶんがたまる勝ちの数：${wins.join('・')}（12 以下）`, wins.every((n) => n >= 2 && n <= 12), wins);
    },
  },
  {
    id: 'NB4', tier: 'smoke', title: '環状バトル：保存の読み込みは、どんなこわれ方でも落ちず、正しい形になる',
    async run({ check, root }) {
      const G = await load(root), S = G.START_CAR, ok = (c) => c.v === 1 && Number.isInteger(c.money) && c.money >= 0 && c.money <= G.ECON.moneyMax && c.owned[c.car] && Object.entries(c.owned).every(([k, o]) => G.CARS.some((x) => x.id === k) && Number.isInteger(o.color) && G.COLORS[o.color] && Object.keys(o.tune).length === G.PARTS.length && G.PARTS.every((p) => Number.isInteger(o.tune[p.id]) && o.tune[p.id] >= 0 && o.tune[p.id] <= p.max))
        && Object.entries(c.beaten).every(([k, n]) => G.rivalOf(k) && Number.isInteger(n) && n > 0) && Object.entries(c.best).every(([k, v]) => G.rivalOf(k) && c.beaten[k] && v >= 1 && v <= 600) && Object.entries(c.lost).every(([k, v]) => G.rivalOf(k) && Number.isInteger(v) && v > 0 && v < 100) && ['win', 'lose', 'dist'].every((k) => Number.isInteger(c.stats[k]) && c.stats[k] >= 0) && G.nextRivals(c).length === 12;
      const junk = [undefined, null, [], [1, 2], '', 'abc', '{', 'null', 0, NaN, true, () => 1, {}, { v: 9 }, ...[null, [], 'x', -5, NaN, Infinity, 1e300, {}, true].flatMap((v) => [{ money: v }, { car: v }, { owned: v }, { beaten: v }, { stats: v }, { owned: { [S]: v } }, { owned: { [S]: { color: v, tune: v } } }, { owned: { [S]: { color: 1, tune: { engine: v, turbo: 6, zzz: 3 } } } }, { beaten: { takoyaki: v, zzz: 3 } }, { best: v }, { lost: v }, { beaten: { takoyaki: 1 }, best: { takoyaki: v, zzz: 30 }, lost: { takoyaki: v, zzz: 2 } }, { stats: { win: v } }]), { car: 'zzz', owned: { zzz: { color: 1, tune: {} } } }, { car: '__proto__' }, JSON.parse('{"owned":{"__proto__":{"color":1}},"beaten":{"constructor":4}}'), { get money() { throw new Error('x'); } }];
      const bad = junk.map((j, i) => { try { return ok(G.loadCareer(j)) ? null : i; } catch (e) { return i + ':' + e.message; } }).filter((x) => x !== null);
      check(`${junk.length} 通りのこわれた保存が全部、正しい形で読める`, bad.length === 0, bad);
      const c = G.loadCareer({ money: -5, car: 'zzz', owned: { [S]: { color: 3, tune: { engine: 6, tire: 2.4, brake: -1 } } }, beaten: { takoyaki: 2 } });
      check('直せる所は直す（段 6→5・2.4→2・−1→0・負のお金→0・色と勝った回数は残る）', c.car === S && c.money === 0 && c.owned[S].color === 3 && c.owned[S].tune.engine === 5 && c.owned[S].tune.tire === 2 && c.owned[S].tune.brake === 0 && c.beaten.takoyaki === 2, c);
      const g = careerOf(G, 2); g.money = 123456; g.beaten.shoga = 3; g.stats.win = 3; g.best.shoga = 61.25; g.lost.warikan = 2; const back = [G.loadCareer(JSON.parse(JSON.stringify(g))), G.loadCareer(JSON.stringify(g))];
      check('正しい保存は、そのまま戻る（文字の形でも）', back.every((b) => JSON.stringify(b) === JSON.stringify(g)), back[0]);
    },
  },
  {
    id: 'NB5', tier: 'full', title: '環状バトル：気力の減り方（横並びでは減らない・離されたほうだけ減る・離れるほど早い・すぐ後ろに付くあおり・壁で少し減る・必ず決着）',
    async run({ check, root }) {
      const G = await load(root), K = G.BATTLE;
      let x = inBattle(G, ['takoyaki']); const m0 = x.b.me.spirit, f0 = x.b.foes[0].spirit; x.hold([1], 20); check('横並び（1m 差）で 20 秒走っても、どちらも減らない', x.b.phase === 'battle' && x.b.me.spirit === m0 && x.b.foes[0].spirit === f0, x.b.me);
      x.hold([14], 4); const f2 = x.b.foes[0].spirit; check(`あおり：相手のすぐ後ろ 14m に付くと、相手の気力が減る（4 秒で ${(f0 - f2).toFixed(1)}。自分は少しだけ ${(m0 - x.b.me.spirit).toFixed(1)}）`, f0 - f2 > 4 && f0 - f2 < 12 && m0 - x.b.me.spirit < 1);
      { const y = inBattle(G, ['takoyaki']); y.hold([-8], 4); check(`あおられると自分も減る（${(m0 - y.b.me.spirit).toFixed(1)}）・度胸のある相手には効きにくい・遠い 26m と横並び 1m では効かない`, y.b.me.spirit < m0 - 2 && G.pressRate(14, 1) < G.pressRate(14, 0) && G.pressRate(14, 0) < G.pressRate(14, -0.4) && G.pressRate(14, 1) > 0 && !G.pressRate(26) && !G.pressRate(1) && !G.pressRate(-14)); }
      x = inBattle(G, ['takoyaki']); x.hold([-60], 5); check('60m 離すと、相手だけ減る・lead は +60', x.b.foes[0].spirit < f0 && x.b.me.spirit === m0 && Math.abs(x.b.lead - 60) < 0.5, x.b);
      const f1 = x.b.foes[0].spirit; x.hold([60], 5); check('60m 離されると、自分だけ減る', x.b.me.spirit < m0 && x.b.foes[0].spirit === f1);
      const r = [20, 60, 120, 300, 600].map((m) => G.drainRate(m, 40)); check(`差が大きいほど早く減る（毎秒 ${r.map((v) => v.toFixed(1)).join('・')}）・長引くともっと早い・始まってすぐは減らない`, r.every((v, i) => v > 0 && (!i || v > r[i - 1])) && G.drainRate(60, 200) > r[1] * 2 && G.drainRate(500, 1) === 0, r);
      const out = [[-150], [150]].map((g) => { const y = inBattle(G, ['takoyaki']); y.hold(g, 200); return [y.b.winner, y.b.time]; }); check(`150m 離れたままなら必ず決着（${out.map((o) => o[1].toFixed(0) + ' 秒').join('・')}。25〜60 秒）`, out[0][0] === 'me' && out[1][0] === 'foe' && out.every((o) => o[1] > 25 && o[1] < 60), out);
      const even = inBattle(G, ['takoyaki']); even.hold([0], 400); check(`ずっと横並びでも ${K.limit} 秒で決着する`, ['win', 'lose'].includes(even.b.phase) && Math.abs(even.b.time - K.limit) < 0.1, even.b.time);
      // 壁：道の端で強く当たったことにする
      const y = inBattle(G, ['takoyaki']), S = y.race.player.sim.state, knock = (h, wall, n) => { const was = y.b.me.spirit; let hits = 0; for (let k = 0; k < n; k++) for (let i = 0; i < 150; i++) { S.hit = i < 5 ? h : 0; S.trackPos.lateral = wall ? S.trackPos.barR - 1 : 0; y.b.step(DT, {}); hits += y.b.events.filter((e) => e.type === 'hit' && e.who === 'me').length; } return { d: was - y.b.me.spirit, hits }; };
      y.race.entries[1].progress = y.race.player.progress + (y.race.entries[1].progress - y.race.player.progress - y.b.foes[0].gap);
      const soft = knock(0.03, true, 3), car = knock(0.5, false, 3), hard = knock(0.5, true, 1), many = knock(0.12, true, 10), all = knock(1, true, 60);
      check(`壁：軽いこすれと車どうしは減らない・強く当たると ${hard.d.toFixed(1)}・軽い接触 10 回で ${many.d.toFixed(1)}（半分より少ない）・壁だけでは負けない`, soft.d === 0 && car.d === 0 && hard.hits === 1 && hard.d > 2 && hard.d < 10 && many.hits === 10 && many.d < K.me / 2 && y.b.me.spirit >= 1 && all.d > 0 && y.b.phase === 'battle', { soft, car, hard, many, all });
    },
  },
  {
    id: 'NB6', tier: 'full', title: '環状バトル：無改造のはじめの車と左右ボタンだけで、段 1 の全員に勝てる（反応の遅い人も）・流れの順番・秒数',
    async run({ check, root }) {
      const G = await load(root);
      for (const r of G.teamsOf().flat().filter((x) => x.rank === 1)) for (const [every, name] of [[12, 'ふつう'], [30, '反応の遅い人']]) {
        const x = [1, 2, 3].map((seed) => fight(G, careerOf(G, 0), [r.id], { every, seed }));
        check(`${r.name}・${name}：3 回とも勝つが無傷ではない（${x.map((y) => y.time.toFixed(0)).join('・')} 秒・残り ${x.map((y) => Math.round((y.b.me.spirit / y.b.me.max) * 100)).join('・')}%）・passing→ready→go→foeout→win の順`, x.every((y) => y.win && !y.bad && y.b.phase === 'end' && y.time > 20 && y.time < 150 && y.order === 'passing,ready,go,foeout,win') && x.some((y) => y.b.me.spirit < y.b.me.max * 0.95), x.map((y) => [y.win, y.time, y.order]));
      }
    },
  },
  {
    id: 'NB7', tier: 'full', title: '環状バトル：無改造では段 4 以上に勝てない・強くすると上の段に勝てる（チューンに意味がある）・2 人組は両方を抜いたら勝ち',
    async run({ check, root }) {
      const G = await load(root), rate = (lv, ids, every = 12) => [1, 2, 3, 4].map((seed) => fight(G, careerOf(G, lv), ids, { every, seed }));
      for (const ids of [['senju'], ['nushi']]) { const x = rate(0, ids); check(`無改造で ${G.rivalOf(ids[0]).name}：4 回とも負ける（${x.map((y) => y.time.toFixed(0)).join('・')} 秒）・lose が 1 回だけ`, x.every((y) => !y.win && !y.bad && y.time < 150 && y.order.endsWith('go,lose')), x.map((y) => y.order)); }
      const wins = (lv, id) => rate(lv, [id]).filter((y) => y.win).length, a = [wins(0, 'hyogara'), wins(3, 'hyogara')], b = [wins(2, 'senju'), wins(5, 'senju')];
      check(`段 3 の女帝：無改造 ${a[0]}/4 勝 → チューン 3 で ${a[1]}/4 勝。段 4 の千手観音：チューン 2 で ${b[0]}/4 勝 → 5 で ${b[1]}/4 勝`, a[0] === 0 && a[1] >= 2 && b[0] === 0 && b[1] >= 2, { a, b });
      let one = false; const x = fight(G, careerOf(G, 3), ['aoki', 'akaki'], { seed: 2, each: (q) => { if (q.phase === 'battle' && q.foes.filter((f) => f.out).length === 1) one = true; } });
      check(`2 人組：foeout が 2 回（1 人ずつ）で勝ち（${x.time.toFixed(0)} 秒）・片方だけでは終わらない`, x.win && one && x.order === 'passing,ready,go,foeout,foeout,win' && x.b.foes.every((f) => f.out), x.order);
    },
  },
  {
    id: 'NB8', tier: 'full', title: '環状バトル：何もしない・追い越して逃げる・3 分でたらめに操作しても、数がこわれず、相手が近くに戻ってくる',
    async run({ check, root }) {
      const G = await load(root), T = G.T;
      { const { race, b } = mk(G, careerOf(G, 0), ['aoki', 'akaki']), p = pilot(G, race, 12); let near = 0, pass = 0; for (let i = 0; i < 100 * 120; i++) { race.step(DT, p()); b.step(DT, {}); if (i > 40 * 120) { near = Math.max(near, Math.abs(b.foes[0].gap)); if (b.canPass >= 0) pass++; } } check(`申し込まずに走り続けても cruise のまま・気力は減らない・追い越した相手がついて来る（40 秒からあと最大 ${near.toFixed(0)}m・パッシングが届く時間 ${(pass / 72).toFixed(0)}%）`, b.phase === 'cruise' && b.me.spirit === b.me.max && b.time === 0 && near < 200 && pass > 1000, { near, pass }); }
      { const x = fight(G, careerOf(G, 0), ['takoyaki'], { sec: 200, drive: (i) => (i < 12 * 120 ? { ...N0, throttle: 0.6 } : N0) }); check(`勝負の途中で止まってしまったら、${x.time.toFixed(0)} 秒で負けて終わる（だらだら続かない）`, !x.bad && (x.b.phase === 'end' ? !x.win && x.time < 90 : x.b.phase === 'cruise'), [x.b.phase, x.time, x.order]); }
      for (const [ids, seed] of [[['raijin', 'raiun'], 5], [['takoyaki'], 6]]) {
        let a = seed * 7919; const rnd = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296); const { race, b } = mk(G, careerOf(G, 5), ids, seed); let inp = N0, bad = 0, far = 0; const seen = new Set();
        for (let i = 0; i < 180 * 120; i++) { if (i % 40 === 0) inp = { steer: rnd() * 2 - 1, throttle: rnd() < 0.75 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0, handbrake: rnd() < 0.05 ? 1 : 0, passing: rnd() < 0.5 }; if (i % 2400 === 2399) race.resetPlayer(); race.step(DT, inp); b.step(DT, inp); seen.add(b.phase);
          if (!race.sims.every((s) => finite(s.state)) || ![b.me.spirit, b.lead, b.time, ...b.foes.flatMap((f) => [f.spirit, f.gap])].every(Number.isFinite) || b.me.spirit < 0 || b.me.spirit > b.me.max) bad++; const p = race.sims[0].state.trackPos; far = Math.max(far, Math.abs(p.lateral) - p.barR); }
        check(`3 分でたらめ（${ids.join('＋')}）：数がこわれない・道の外へ出ない（壁から ${far.toFixed(1)}m）・通った場面 ${[...seen].join('→')}`, bad === 0 && far < 1 && seen.has('ready'), { bad, far });
      }
      check('大阪のコースで確かめた', T.id === 'osaka');
    },
  },
  {
    id: 'NB9', tier: 'full', title: '環状バトル：最大まで強くしても、補助ありで大阪を 1 周走れる（壁に刺さり続けない・無改造よりはっきり速い）',
    async run({ check, root }) {
      const G = await load(root), lap = (car, lv, every) => {
        const race = G.createRace({ track: G.T, mode: 'time', laps: 0, seed: 1, env: { wet: 0 }, cars: G.battleCars(careerOf(G, lv, car), [], { assist: ASSIST }) }), p = pilot(G, race, every), S = race.sims[0].state; let hits = 0, last = -99, top = 0;
        for (let i = 0; i < 260 * 120 && !race.player.lapTimes.length; i++) { race.step(DT, p()); top = Math.max(top, S.speed * 3.6); if (S.hit > 0.04) { if (i - last > 48) hits++; last = i; } } return { t: race.player.lapTimes[0] || 999, hits, top };
      };
      for (const c of G.CARS) { const a = lap(c.id, 0, 12), b = lap(c.id, 5, 12), s = lap(c.id, 5, 30); check(`${c.name}：1 周 ${a.t.toFixed(0)}→${b.t.toFixed(0)} 秒・最高 ${a.top.toFixed(0)}→${b.top.toFixed(0)}km/h・壁 ${b.hits} 回（反応の遅い人 ${s.t.toFixed(0)} 秒・${s.hits} 回）`, b.t < a.t * 0.88 && b.top > a.top * 1.12 && b.hits === 0 && s.hits <= 8 && s.t < a.t * 0.9, { a, b, s }); }
    },
  },
  {
    id: 'NB10', tier: 'full', title: '環状バトル：五分の相手とは接戦になる（22m ほど前から始まる・抜き返しがある・惜しい負けと苦しい勝ち・せりふは 1 人 2 回まで）',
    async run({ check, root }) {
      const G = await load(root), n = (k) => { const c = careerOf(G, Math.floor(k / 7)); G.PARTS.slice(0, k % 7).forEach((p) => c.owned[c.car].tune[p.id]++); return c; };
      const all = [], gap = []; for (const [ids, k] of LEVEL) for (const seed of [1, 2]) for (const every of [12, 30]) { let g0 = null; const x = fight(G, n(k), ids, { every, seed, each: (b) => { if (g0 === null && b.phase === 'battle') { g0 = b.foes[0].gap; gap.push(g0); } } }); all.push({ id: ids[0], ...x }); }
      const pc = (a, f) => Math.round((a.filter(f).length / Math.max(1, a.length)) * 100), lose = all.filter((x) => !x.win), win = all.filter((x) => x.win), left = (x) => x.b.foes.reduce((s, f) => s + f.spirit, 0) / x.b.foes.reduce((s, f) => s + f.max, 0), md = all.map((x) => x.time).sort((a, b) => a - b)[all.length >> 1];
      const v = { 勝ち: win.length, 負け: lose.length, 抜き返し: pc(all, (x) => x.b.swaps >= 2), 惜敗: pc(lose, (x) => left(x) <= 0.35), 苦勝: pc(win, (x) => x.b.me.spirit <= x.b.me.max * 0.7), 秒: Math.round(md) };
      check(`始まりは相手が ${Math.min(...gap).toFixed(0)}〜${Math.max(...gap).toFixed(0)}m 前（抜く場面が必ずある）`, gap.length === all.length && gap.every((g) => g > 14 && g < 34), gap);
      check(`${all.length} 戦：${JSON.stringify(v)}（抜き返し 40% 以上・惜敗 25% 以上・苦しい勝ち 30% 以上・まんなかの時間 40〜130 秒・勝ちも負けもある）`, v.抜き返し >= 40 && v.惜敗 >= 25 && v.苦勝 >= 30 && md >= 40 && md <= 130 && win.length >= 4 && lose.length >= 4, all.map((x) => [x.id, x.win, x.b.swaps, Math.round(x.time)].join()));
      const says = all.map((x) => x.ev.filter((e) => e.type === 'say')); check(`せりふ：全部で ${says.flat().length} 回。どの勝負でも、同じ人の同じせりふは 1 回だけ・その人の「抜かれた」か「半分」`, says.flat().length >= all.length && says.every((l, i) => { const k = l.map((e) => e.foe + e.text); return new Set(k).size === k.length && l.every((e) => { const q = G.rivalOf(i >= 0 && all[i].b.foes[e.foe].rival.id).line; return e.text === q.passed || e.text === q.half; }); }), says.flat());
    },
  },
  {
    id: 'NB11', tier: 'smoke', title: '環状バトル：東京の相手の一覧が正しい（10 組 12 人・見せた通り名・大阪と名前も癖も重ならない・言葉の長さ）',
    async run({ check, root }) {
      const G = await load(root), TM = G.teamsOf('tokyo'), R = TM.flat(), all = G.RIVALS, uniq = (f) => new Set(all.map(f)).size === all.length, osakaQ = new Set(G.teamsOf('osaka').flat().map((r) => r.quirk));
      check(`東京 ${TM.length} 組 ${R.length} 人（2 人組 ${TM.filter((t) => t[1]).length}）・大阪と合わせて全員に city・id と名前と読みの重なり無し`, TM.length === 10 && R.length === 12 && TM.filter((t) => t[1]).length === 2 && all.length === 26 && all.every((r) => ['osaka', 'tokyo'].includes(r.city)) && uniq((r) => r.id) && uniq((r) => r.name) && uniq((r) => r.yomi));
      const need = ['霞が関の黒い稟議書', '千鳥ヶ淵の白い吐息', '汐留の蒼き断罪者', '江戸橋の亡国騎士', '芝公園の紅蓮少女']; check('ユーザーに見せた通り名がいる・主の名に「都心環状の主」', need.every((n) => R.some((r) => r.name === n)) && R.find((r) => r.boss)?.name.includes('都心環状の主'));
      check('cityOf / teamsOf：無い id は大阪・書かなければ大阪', G.cityOf('maten') === 'tokyo' && G.cityOf('nushi') === 'osaka' && G.cityOf('zzz') === 'osaka' && G.teamsOf().every((t) => t[0].city === 'osaka'));
      const bad = R.filter((r) => !(G.CARS.some((c) => c.id === r.car) && G.COLORS[r.color] && r.spirit >= 80 && r.spirit <= 200 && Number.isInteger(r.prize) && G.PARTS.every((p) => Number.isInteger(r.tune[p.id]) && r.tune[p.id] >= 0 && r.tune[p.id] <= p.max) && ['straight', 'corner', 'nerve'].every((k) => Math.abs(r.traits[k]) <= 1) && ['meet', 'win', 'lose', 'passed', 'half'].every((k) => r.line[k] && r.line[k].length <= (/passed|half/.test(k) ? 22 : 40)) && r.hint.length <= 50 && r.bio.endsWith(r.hint) && r.bio.length <= 110 && r.area));
      check('車・色・気力・賞金・チューン・せりふ・ヒントが全員正しい', !bad.length, bad.map((r) => r.id)); const qs = R.map((r) => r.quirk); check(`癖は全員ちがう（${new Set(qs).size} 種）・大阪に無い癖だけ`, new Set(qs).size === R.length && qs.every((q) => !osakaQ.has(q)), qs);
      const top = R.filter((r) => r.rank === 5); check('段 5 は 1 人。どの段も 2 組以上・段が上がるほど速い・段ごとのいちばん高い賞金は大阪より多い', top.length === 1 && [1, 2, 3, 4].every((k) => TM.filter((t) => t[0].rank === k).length >= 2) && [2, 3, 4, 5].every((k) => Math.min(...R.filter((r) => r.rank === k).map((r) => r.pace)) > Math.max(...R.filter((r) => r.rank === k - 1).map((r) => r.pace))) && [1, 2, 3, 4, 5].every((k) => { const s = (c) => Math.max(...G.teamsOf(c).filter((t) => t[0].rank === k).map((t) => t.reduce((a, r) => a + r.prize, 0))); return s('tokyo') > s('osaka'); }));
      check('合流の場所はコースの中', G.MERGES.every((s) => s > 0 && s < G.TK.length));
    },
  },
  {
    id: 'NB12', tier: 'smoke', title: '環状バトル：段は大阪と東京で別々に進む・お金と車は共通・v106 の保存を読んで何も失わない・大阪の主を倒すと東京が本気になる',
    async run({ check, root }) {
      const sort = (v) => (v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => k + ':' + sort(v[k])).join()}}` : JSON.stringify(v));
      const G = await load(root), c = G.newCareer(), w = (...ids) => G.settle(c, { win: true, rivals: ids, lead: 50, time: 60 });
      check('はじめから東京の段 1 が開いている・10 行', G.nextRivals(c, 'tokyo').length === 10 && G.nextRivals(c, 'tokyo').filter((x) => !x.locked).every((x) => x.rival.rank === 1) && G.nextRivals(c).length === 12);
      const a = [w('ringi'), w('toiki')]; check('東京の段 1 を 2 組倒すと、東京の段 2 だけが開く（大阪は開かない）', !a[0].unlocked.length && a[1].unlocked.join() === 'shihatsu,zangyo,teiji' && G.rankOpen(c, 2, 'tokyo') && !G.rankOpen(c, 2) && !G.rankOpen(c, 2, 'osaka'), a[1].unlocked);
      const m = c.money; w('takoyaki'); const o = w('shoga'); check('大阪も自分の段で開く・お金は共通', o.unlocked.every((id) => G.cityOf(id) === 'osaka') && o.unlocked.length === 4 && c.money > m, o.unlocked);
      for (const t of ['tokyo']) { w('shihatsu'); w('zangyo', 'teiji'); w('danzai'); w('boukoku'); w('yasou'); const l = w('gessyoku', 'nissyoku'); check('東京の段 5 まで順に開く', l.unlocked.join() === 'maten' && G.rankOpen(c, 5, t), l.unlocked); }
      // v106 の保存：city の無い頃の形。東京の分が無いだけ
      const old = { v: 1, money: 3456000, car: 'ls', owned: { tg: { color: 2, tune: { engine: 5, turbo: 4, tire: 3, brake: 2, weight: 1, aero: 0, gear: 5 } }, ls: { color: 1, tune: { engine: 1, turbo: 0, tire: 0, brake: 0, weight: 0, aero: 0, gear: 0 } } }, beaten: { takoyaki: 3, shoga: 1, shuden: 1, aoki: 2, akaki: 2 }, best: { takoyaki: 55.12, aoki: 88.4 }, lost: { neon: 3 }, stats: { win: 9, lose: 4, dist: 123456 } };
      const n = G.loadCareer(JSON.stringify(old)); check('v106 の保存がそのまま戻り、段 3 が開いたまま', sort(n) === sort(old) && G.rankOpen(n, 3) && !G.rankOpen(n, 2, 'tokyo'), n);
      const back = G.loadCareer(JSON.stringify(c)); check('新しい保存も、書いて読んで同じ', sort(back) === sort(c)); check('保存の形は v106 と同じ項目だけ（前の版の画面が読んでも落ちない）', Object.keys(back).join() === Object.keys(old).join() && back.v === 1, Object.keys(back));
      const soft = G.battleCars(n, ['ringi', 'takoyaki']), n2 = G.loadCareer({ ...old, beaten: { ...old.beaten, nushi: 1 } }), hard = G.battleCars(n2, ['ringi', 'takoyaki']); check('大阪の主を倒すと、東京の相手だけ本気（車も育つ）', !soft[1].hard && hard[1].hard && !hard[2].hard && hard[1].spec.power > soft[1].spec.power && hard[2].spec.power === soft[2].spec.power && G.nextRivals(n2, 'tokyo').every((x) => x.hard) && G.nextRivals(n2).every((x) => !x.hard) && G.rivalOf('ringi').tune.engine === 0);
    },
  },
  {
    id: 'NB13', tier: 'full', title: '環状バトル：東京（2 車線・13.8km）で、無改造でも段 1 に勝てる・五分の相手とは抜き返しのある接戦・本気の相手にも育てた車で手ごたえがある',
    async run({ check, root }) {
      const G = tokyoOf(await load(root)), n = (k) => { const c = careerOf(G, Math.floor(k / 7)); G.PARTS.slice(0, k % 7).forEach((p) => c.owned[c.car].tune[p.id]++); return c; };
      for (const r of G.teamsOf('tokyo').filter((t) => t[0].rank === 1).flat()) { const x = [[12, 1], [30, 1], [30, 2]].map(([every, seed]) => fight(G, careerOf(G, 0), [r.id], { every, seed })); check(`${r.name}：無改造で 3 回とも勝つ（${x.map((y) => y.time.toFixed(0)).join('・')} 秒）`, x.every((y) => y.win && !y.bad && y.time > 20 && y.time < 150 && y.order === 'passing,ready,go,foeout,win'), x.map((y) => [y.win, y.order])); }
      const all = []; for (const [ids, k] of LEVEL_T) for (const [every, seed] of [[12, 1], [30, 1], [12, 2], [30, 2]]) all.push({ id: ids[0], ...fight(G, n(k), ids, { every, seed }) });
      const pc = (a, f) => Math.round((a.filter(f).length / Math.max(1, a.length)) * 100), lose = all.filter((x) => !x.win), win = all.filter((x) => x.win), left = (x) => x.b.foes.reduce((s, f) => s + f.spirit, 0) / x.b.foes.reduce((s, f) => s + f.max, 0), md = all.map((x) => x.time).sort((a, b) => a - b)[all.length >> 1];
      const v = { 勝ち: win.length, 負け: lose.length, 抜き返し: pc(all, (x) => x.b.swaps >= 2), 惜敗: pc(lose, (x) => left(x) <= 0.35), 苦勝: pc(win, (x) => x.b.me.spirit <= x.b.me.max * 0.7), 秒: Math.round(md) };
      check(`${all.length} 戦：${JSON.stringify(v)}（抜き返し 40% 以上・惜敗 25% 以上・苦しい勝ち 30% 以上・まんなか 40〜150 秒・勝ちも負けもある）`, v.抜き返し >= 40 && v.惜敗 >= 25 && v.苦勝 >= 30 && md >= 40 && md <= 150 && win.length >= 4 && lose.length >= 4 && all.every((x) => !x.bad), all.map((x) => [x.id, x.win, x.b.swaps, Math.round(x.time)].join()));
      const lap = (lv, city) => { const c = careerOf(G, lv); if (city) c.beaten.nushi = 1; return [1, 2].map((seed) => fight(G, c, ['danzai'], { seed })); }, s = lap(5), h = lap(5, 1), t = (a) => a.reduce((q, y) => q + y.b.me.spirit, 0) / a.length;
      check(`最大まで育てた車で段 3：ふつうは残り ${t(s).toFixed(0)}、本気だと ${t(h).toFixed(0)}（本気のほうが手ごわい）`, s.every((y) => y.win) && t(h) < t(s) - 5);
      const zero = [1, 2].map((seed) => fight(G, careerOf(G, 0), ['maten'], { seed })); check('無改造では、東京の主に勝てない', zero.every((y) => !y.win));
    },
  },
  {
    id: 'NB14', tier: 'full', title: '環状バトル：東京のせまい道で、何もしない・止まる・壁に刺さる・後ろ向き・トンネルの中で始める、でも壊れない・ふさがれ続けない',
    async run({ check, root }) {
      const G = tokyoOf(await load(root)), T = G.T, ids = ['zangyo', 'teiji'], ok = (x) => !x.bad && x.race.sims.every((s) => Math.abs(s.state.trackPos.lateral) < s.state.trackPos.barR);
      const drv = (t, inp) => { let p; return (i, race) => (i < t * 120 ? (p ||= pilot(G, race, 12))(i) : inp); };
      const go = (o) => { const { race, b } = mk(G, careerOf(G, o.lv ?? 1), o.ids || ids, o.seed || 3, o.startS), d = drv(o.t ?? 999, o.inp || N0); let bad = 0, out = -99, side = -99, far = 0; const seen = []; for (let i = 0; i < (o.sec || 150) * 120 && b.phase !== 'end'; i++) { race.step(DT, d(i, race)); b.step(DT, { passing: o.pass !== false && b.canPass >= 0 && i % 60 < 5 }); if (seen.at(-1) !== b.phase) { seen.push(b.phase); if (b.phase === 'battle') side = Math.max(...race.sims.map((s) => Math.abs(s.state.trackPos.lateral) + s.c.width / 2 - s.state.trackPos.width / 2)); } if (b.phase === 'cruise') far = Math.max(far, ...b.foes.map((f) => Math.abs(f.gap))); for (const s of race.sims) { const p = s.state.trackPos; out = Math.max(out, Math.abs(p.lateral) - p.barR); if (!finite(s.state)) bad++; } if (b.me.spirit < 0 || !Number.isFinite(b.lead)) bad++; } return { b, bad, out, side, far, seen: seen.join('→') }; };
      const idle = go({ t: 0, pass: false, sec: 90 }), park = go({ t: 25, inp: { ...N0, brake: 0.6 }, pass: false, sec: 90 }); check(`何もしない・追い越して止まる：流しのまま・相手は ${Math.max(idle.far, park.far).toFixed(0)}m より遠くへ行かない`, [idle, park].every((x) => !x.bad && x.out < 0 && x.seen === 'cruise' && x.far < 620 && x.b.me.spirit === x.b.me.max), [idle.seen, park.seen, idle.far, park.far]);
      for (const [name, inp] of [['止まる', N0], ['壁に刺さり続ける', { ...N0, steer: 1, throttle: 1 }], ['後ろ向きに走る', { ...N0, brake: 1 }]]) { const x = go({ t: 14, inp }); check(`勝負中に${name}：${x.b.time.toFixed(0)} 秒で負けて終わる・道の外へ出ない`, !x.bad && x.out < 0 && x.seen === 'cruise→ready→battle→lose→end', [x.seen, x.out]); }
      const tun = []; for (let i = 0; i < T.n; i += 60) if (T.inTunnel(i)) tun.push(i * T.ds); const st = [tun[2], tun[tun.length >> 1], tun.at(-3), 1400, 11200].map((startS) => go({ startS, sec: 200 }));
      check(`トンネルの中とカーブの手前で始めても、道からはみ出さずに並び（車の端は道の端から ${(-Math.max(...st.map((x) => x.side))).toFixed(1)}m 内側）、最後まで進む`, tun.length > 10 && st.every((x) => !x.bad && x.out < 0 && x.side < 0.3 && x.seen.endsWith('end')), st.map((x) => [x.seen, x.side.toFixed(1)]));
      const block = [1, 2, 3].map((seed) => go({ ids: ['boukoku'], lv: 4, seed, sec: 200 })); check(`道をゆずらない亡国騎士も、速い車なら抜ける（${block.map((x) => x.b.time.toFixed(0)).join('・')} 秒で勝ち）`, block.every((x) => x.b.winner === 'me' && x.b.time < 130), block.map((x) => x.seen));
    },
  },
];
