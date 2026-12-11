// Headless checks: odds calibration, determinism (fast-forward safety), timeout rule.
// Run: node tests/calibration.js [matches]
const S = require('../public/js/sim.js');
const N = S.ROSTER.length, MATCHES = +(process.argv[2] || 6000), MC = 400;
const sysRng = S.makeRng(Date.now() >>> 0);
const seed = () => (sysRng() * 4294967296) >>> 0;
let fail = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fail++; };

// 1) game-style odds for every pairing (400-sim Monte Carlo, same as the browser)
const pairs = [];
for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) pairs.push({ i, j, est: S.estimate(i, j, MC, seed), n: 0, w: 0 });
// 2) thousands of fresh matches with fresh seeds
const buckets = Array.from({ length: 10 }, () => ({ n: 0, w: 0, pSum: 0 }));
let staked = 0, returned = 0, timeRounds = 0, timeOk = 0, koRounds = 0;
for (let k = 0; k < MATCHES; k++) {
  const pr = pairs[Math.floor(sysRng() * pairs.length)];
  const m = S.simulateMatch(pr.i, pr.j, seed());
  pr.n++; if (m.winner === 0) pr.w++;
  for (const side of [0, 1]) { // 1-coin bet on each side
    const p = pr.est.p[side], b = buckets[Math.min(9, Math.floor(p * 10))];
    b.n++; b.pSum += p; if (m.winner === side) { b.w++; returned += pr.est.odds[side]; } staked++;
  }
  for (const r of m.roundLog) {
    if (r.how === 'time') { timeRounds++; if (r.hp[r.winner] > r.hp[1 - r.winner]) timeOk++; }
    if (r.how === 'ko') koRounds++;
  }
}
console.log('\nCalibration by implied win chance (Monte Carlo p vs actual):');
console.log('bucket    bets   predicted  actual');
for (let i = 0; i < 10; i++) { const b = buckets[i]; if (!b.n) continue; console.log(`${(i * 10 + '-' + (i * 10 + 10) + '%').padEnd(9)} ${String(b.n).padStart(5)}   ${(b.pSum / b.n * 100).toFixed(1).padStart(6)}%   ${(b.w / b.n * 100).toFixed(1).padStart(6)}%`); }
let maxZ = 0, out3 = 0, brier = 0, cnt = 0;
for (const pr of pairs) {
  if (!pr.n) continue; const p = pr.est.p[0], act = pr.w / pr.n, se = Math.sqrt(p * (1 - p) / pr.n + p * (1 - p) / MC);
  const z = Math.abs(act - p) / se; maxZ = Math.max(maxZ, z); if (z > 3) out3++;
}
const rtp = returned / staked;
console.log(`\n${MATCHES} matches, ${pairs.length} pairings; rounds: ${koRounds} KO, ${timeRounds} time-outs`);
console.log(`Return to player (betting 1 coin on every fighter): ${(rtp * 100).toFixed(1)}% (target ~95% with a 5% house edge)`);
console.log(`Largest pairing deviation: z=${maxZ.toFixed(2)}; pairings beyond 3 sigma: ${out3}`);
ok(out3 <= 1, 'pair win rates match their odds (<=1 of 28 pairings beyond 3 sigma)');
ok(rtp > 0.9 && rtp < 1.0, 'payout return sits just under 100% (house edge ~5%)');
ok(timeRounds > 0 && timeOk === timeRounds, `time-outs always go to the higher HP% (${timeOk}/${timeRounds})`);

// 3) determinism: a visual (non-headless) run gives the same result as a headless run with the same seed,
//    regardless of how many sim steps run per frame (fast-forward only changes steps per frame).
let det = 0;
for (let k = 0; k < 200; k++) {
  const i = k % N, j = (k * 3 + 1) % N === i ? (i + 1) % N : (k * 3 + 1) % N, sd = seed();
  const h = S.simulateMatch(i, j, sd); const v = S.createMatch(i, j, sd);
  let g = 0; while (v.phase !== 'over' && g++ < 300000) { S.step(v); v.events.length = 0; }
  if (h.winner === v.winner && JSON.stringify(h.roundLog) === JSON.stringify(v.roundLog)) det++;
}
ok(det === 200, `same seed => same fight in headless and on-screen modes (${det}/200)`);
process.exit(fail ? 1 : 0);
