// Headless checks: odds calibration (winner + bonus bets, incl. new fighters and the boss),
// determinism (fast-forward safety), timeout rule. Run: node tests/calibration.js [matches]
const S = require('../public/js/sim.js');
const N = S.ROSTER.length, MATCHES = +(process.argv[2] || 8000), MC = 400;
const sysRng = S.makeRng(Date.now() >>> 0);
const seed = () => (sysRng() * 4294967296) >>> 0;
let fail = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fail++; };
const TYPES = Object.keys(S.BET_TYPES);

// matchups as the game makes them: any two of the 16 fighters, plus the boss crashing ~10%
const pairs = new Map();
function pairFor(i, j) { const k = i + '-' + j; if (!pairs.has(k)) pairs.set(k, { i, j, est: S.estimate(i, j, MC, seed), n: 0, w: 0 }); return pairs.get(k); }
const t0 = Date.now();
const per = {}; TYPES.forEach((t) => (per[t] = { staked: 0, returned: 0, bets: 0, wins: 0, pSum: 0 }));
const buckets = Array.from({ length: 10 }, () => ({ n: 0, w: 0, pSum: 0 }));
let timeRounds = 0, timeOk = 0, bossMatches = 0, bossWins = 0;
// reuse pairings so each gets several real matches (same as Bradley seeing the same matchup again)
const pool = []; for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) if (i !== j) pool.push([i, j]);
const chosen = []; for (let k = 0; k < 90; k++) chosen.push(pool[Math.floor(sysRng() * pool.length)]);
for (let k = 0; k < 18; k++) { const o = Math.floor(sysRng() * (N - 1)); chosen.push(sysRng() < 0.5 ? [S.BOSS_IDX, o] : [o, S.BOSS_IDX]); }
for (let k = 0; k < MATCHES; k++) {
  const [i, j] = chosen[k % chosen.length], pr = pairFor(i, j);
  const m = S.simulateMatch(i, j, seed()), rec = S.recordOf(m);
  pr.n++; if (rec.w === 0) pr.w++;
  if (i === S.BOSS_IDX || j === S.BOSS_IDX) { bossMatches++; if ((rec.w === 0 ? i : j) === S.BOSS_IDX) bossWins++; }
  for (const t of TYPES) for (const side of (t === 'time' ? [0] : [0, 1])) {
    const b = pr.est.bets[t][side], won = S.betWins(t, side, rec), P = per[t];
    if (!b.avail) continue; // not offered in the game
    P.staked++; P.bets++; P.pSum += b.p; if (won) { P.returned += b.odds; P.wins++; }
    if (t === 'win') { const bk = buckets[Math.min(9, Math.floor(b.p * 10))]; bk.n++; bk.pSum += b.p; if (won) bk.w++; }
  }
  for (const r of m.roundLog) if (r.how === 'time') { timeRounds++; if (r.hp[r.winner] > r.hp[1 - r.winner]) timeOk++; }
}
console.log(`\n${MATCHES} matches over ${pairs.size} matchups (incl. boss), ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('Winner bets by implied chance:  bets  predicted  actual');
for (let i = 0; i < 10; i++) { const b = buckets[i]; if (b.n) console.log(`  ${(i * 10 + '-' + (i * 10 + 10) + '%').padEnd(8)} ${String(b.n).padStart(12)}   ${(b.pSum / b.n * 100).toFixed(1).padStart(6)}%  ${(b.w / b.n * 100).toFixed(1).padStart(6)}%`); }
console.log('\nBet type        bets   predicted hit  actual hit   return');
let allS = 0, allR = 0;
for (const t of TYPES) { const P = per[t]; allS += P.staked; allR += P.returned; console.log(`  ${S.BET_TYPES[t].name.padEnd(15)} ${String(P.bets).padStart(5)}   ${(P.pSum / P.bets * 100).toFixed(1).padStart(6)}%      ${(P.wins / P.bets * 100).toFixed(1).padStart(6)}%    ${(P.returned / P.staked * 100).toFixed(1)}%`); }
console.log(`  All bet types: return ${(allR / allS * 100).toFixed(1)}%`);
let out3 = 0, maxZ = 0;
for (const pr of pairs.values()) { const p = pr.est.p[0], se = Math.sqrt(p * (1 - p) / pr.n + p * (1 - p) / MC) + 1e-9, z = Math.abs(pr.w / pr.n - p) / se; maxZ = Math.max(maxZ, z); if (z > 3) out3++; }
console.log(`Largest matchup deviation z=${maxZ.toFixed(2)}; beyond 3 sigma: ${out3}/${pairs.size}. Boss won ${bossWins}/${bossMatches} (${(bossWins / bossMatches * 100).toFixed(0)}%).`);
ok(out3 <= Math.ceil(pairs.size * 0.01) + 1, 'matchup win rates match their odds');
const rw = per.win.returned / per.win.staked;
ok(rw > 0.91 && rw < 0.99, `winner-bet return ~95% (${(rw * 100).toFixed(1)}%)`);
ok(allR / allS > 0.88 && allR / allS < 1.0, `all-bet-type return under 100% and near 95% (${(allR / allS * 100).toFixed(1)}%)`);
ok(timeRounds > 0 && timeOk === timeRounds, `time-outs always go to the higher HP% (${timeOk}/${timeRounds})`);
let det = 0;
for (let k = 0; k < 150; k++) {
  const i = k % N, j = (k * 5 + 3) % N === i ? (i + 1) % N : (k * 5 + 3) % N, sd = seed();
  const h = S.simulateMatch(i, j, sd); const v = S.createMatch(i, j, sd);
  let g = 0; while (v.phase !== 'over' && g++ < 300000) { S.step(v); v.events.length = 0; }
  if (h.winner === v.winner && JSON.stringify(h.roundLog) === JSON.stringify(v.roundLog)) det++;
}
ok(det === 150, `same seed => same fight in headless and on-screen modes (${det}/150)`);
process.exit(fail ? 1 : 0);
