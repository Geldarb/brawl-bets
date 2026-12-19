// v0.9.3 time-limit: duel rounds end at the limit with the higher HP% winning; Off = KO only. Also Extreme bout lengths.
global.window = global;
const Sim = require('../public/js/sim.js'); global.BBSim = Sim;
require('../public/js/champ.js'); require('../public/js/uf.js');
const DU = require('../public/js/duel.js');
const mk = (o, ex) => Object.assign(DU.defaultBuild('X', ex), o);
const out = {}, fails = [];
const ok = (n, c, i) => { out[n] = (c ? 'PASS' : 'FAIL') + (i !== undefined ? ' ' + JSON.stringify(i) : ''); if (!c) fails.push(n); };
function run(a, b, ex, n, ticks) {
  const A = DU.buildDuelDef(a, 'A', ex), B = DU.buildDuelDef(b, 'B', ex);
  const res = [];
  for (let k = 0; k < n; k++) {
    const m = Sim.createDuelMatch(A, B, 777 + k * 31, { headless: true, extreme: ex, roundTicks: ticks });
    let g = 0; while (m.phase !== 'over' && g++ < 200000) Sim.step(m);
    const l = m.roundLog[m.roundLog.length - 1];
    res.push({ t: l.clock / 60, how: l.how, w: m.winner, hp: l.hp, over: m.phase === 'over' });
  }
  return res;
}
const med = (xs) => { const s = xs.slice().sort((a, b) => a - b); return +s[Math.floor(s.length / 2)].toFixed(1); };
const bal = mk({ style: 'brawler', weapon: 'storm_spear' }, false);
const tankA = mk({ style: 'brawler', quirk: 'tank', stats: { power: 0, speed: 0, defence: 40, hp: 40, special: 0 } }, false);
const tankB = mk({ style: 'brawler', quirk: 'tank', stats: { power: 0, speed: 0, defence: 38, hp: 42, special: 0 } }, false);
for (const lim of [30, 60, 90, 120]) {
  const rs = run(tankA, tankB, false, 40, lim);
  const timed = rs.filter((r) => r.t >= lim - 0.05);
  const badWinner = timed.filter((r) => Math.abs(r.hp[0] - r.hp[1]) > 1e-9 && r.w !== (r.hp[0] > r.hp[1] ? 0 : 1));
  const over = rs.filter((r) => r.t > lim + 0.05);
  ok('limit_' + lim + 's', rs.every((r) => r.over) && over.length === 0 && badWinner.length === 0 && timed.every((r) => r.how === 'time' || r.how === 'decision'), { finished: rs.filter((r) => r.over).length + '/40', went_to_limit: timed.length, max_len: Math.max(...rs.map((r) => r.t)).toFixed(1), wrong_hp_winner: badWinner.length });
}
const off = run(tankA, tankB, false, 30, 0);
ok('limit_off_is_ko_only', off.every((r) => r.over && r.how !== 'time' && r.how !== 'decision'), { hows: off.reduce((o, r) => ((o[r.how] = (o[r.how] || 0) + 1), o), {}), median_len: med(off.map((r) => r.t)), max_len: Math.max(...off.map((r) => r.t)).toFixed(1), over_45s: off.filter((r) => r.t > 45).length });
// Extreme bout lengths with default (KO only)
const ebal = mk({ style: 'brawler', weapon: 'storm_spear' }, true);
const brad = mk({ style: 'kicker', weapon: 'thunder_wheelchair', quirk: 'vampire', stats: { power: 30, speed: 87, defence: 30, hp: 29, special: 0 } }, true);
const spd = mk({ style: 'kicker', weapon: 'dragon_fangs', quirk: 'none', stats: { power: 10, speed: 150, defence: 5, hp: 5, special: 6 } }, true);
const pow = mk({ style: 'brawler', stats: { power: 200, speed: 0, defence: 0, hp: 0, special: 0 } }, true);
for (const [lab, a, b] of [['EXT bal vs bal', ebal, ebal], ['EXT brad vs bal', brad, ebal], ['EXT speed150fangs vs bal', spd, ebal], ['EXT power200 vs bal', pow, ebal]]) {
  const rs = run(a, b, true, 120, 0);
  out[lab + ' (KO only)'] = { median: med(rs.map((r) => r.t)), min: Math.min(...rs.map((r) => r.t)).toFixed(1), max: Math.max(...rs.map((r) => r.t)).toFixed(1), finished: rs.filter((r) => r.over).length + '/120' };
  const rs30 = run(a, b, true, 120, 30);
  out[lab + ' (30s limit)'] = { median: med(rs30.map((r) => r.t)), max: Math.max(...rs30.map((r) => r.t)).toFixed(1) };
}
console.log(JSON.stringify({ out, fails }, null, 1));
process.exit(fails.length ? 1 : 0);
