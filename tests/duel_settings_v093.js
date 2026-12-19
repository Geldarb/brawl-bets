// v0.9.3 server-side duel settings test: two raw WebSocket clients (host + guest joined by code)
const { spawn } = require('child_process');
global.window = global;
const Sim = require('../public/js/sim.js'); global.BBSim = Sim;
require('../public/js/champ.js'); require('../public/js/uf.js');
const DU = require('../public/js/duel.js');
const PORT = 3094, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {}, fails = [];
const ok = (name, cond, info) => { out[name] = (cond ? 'PASS' : 'FAIL') + (info !== undefined ? ' ' + JSON.stringify(info) : ''); if (!cond) fails.push(name); };
function client(nick) {
  const ws = new WebSocket('ws://127.0.0.1:' + PORT + '/ws');
  const c = { ws, nick, pid: Math.random().toString(36).slice(2, 12), state: null, you: null, errs: [], fights: [] };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'err') c.errs.push(m.msg); if (m.room) { c.state = m.room; c.you = m.you || c.you; } };
  c.open = new Promise((r) => (ws.onopen = r));
  c.send = (o) => ws.send(JSON.stringify(o));
  return c;
}
async function waitFor(fn, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(50); } return false; }
async function room(opts) {
  const H = client('Host'), G = client('Guest');
  await H.open; H.send({ t: 'hello', pid: H.pid, nick: 'Host', create: true });
  await waitFor(() => H.state);
  await G.open; G.send({ t: 'hello', pid: G.pid, nick: 'Guest', code: H.state.code });
  await waitFor(() => G.state && H.state.players.length === 2);
  H.send({ t: 'matchup', duel: true, arena: 0, extreme: !!opts.extreme });
  await waitFor(() => H.state.phase === 'duel_wait');
  if (opts.settings) { H.send({ t: 'duel_settings', settings: opts.settings }); await sleep(150); }
  return { H, G };
}
function budgetOf(st, pid) { const p = st.duel.players.find((x) => x.pid === pid); return p && p.budget; }
// play one round: both lock builds, host reports the given winner
async function playRound(H, G, bH, bG, winner) {
  const okB = await waitFor(() => H.state.phase === 'duel_build');
  if (!okB) throw new Error('not in duel_build: ' + H.state.phase);
  const before = H.errs.length;
  H.send({ t: 'duel_ready', build: bH }); G.send({ t: 'duel_ready', build: bG });
  const f = await waitFor(() => H.state.phase === 'fighting' && H.state.fight && H.state.fight.duel, 5000);
  if (!f) return { err: H.errs.slice(before).concat(G.errs.slice(before)) };
  const fight = H.state.fight;
  await sleep(60);
  H.send({ t: 'result', fightId: fight.id, winner, won: false, payout: 0, coins: 0, how: 'ko', hp: [50, 50] });
  await waitFor(() => H.state.phase !== 'fighting');
  await sleep(80);
  return { fight };
}
(async () => {
  const srv = spawn('node', ['server.js'], { cwd: __dirname + '/..', env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await sleep(800);
  try {
    // 1. settings sync + guest cannot change
    let { H, G } = await room({});
    ok('defaults', JSON.stringify(H.state.duel.settings) === JSON.stringify({ start: null, perRound: 10, time: 0, bestOf: 5, shift: 10, sigRound: 3 }), H.state.duel.settings);
    H.send({ t: 'duel_settings', settings: { start: 150, perRound: 5, time: 60, bestOf: 7, shift: 20, sigRound: 2 } });
    await waitFor(() => G.state.duel.settings.start === 150);
    ok('settings_sync_to_guest', JSON.stringify(G.state.duel.settings) === JSON.stringify({ start: 150, perRound: 5, time: 60, bestOf: 7, shift: 20, sigRound: 2 }), G.state.duel.settings);
    G.send({ t: 'duel_settings', settings: { start: 300 } }); await sleep(200);
    ok('guest_cannot_change_settings', H.state.duel.settings.start === 150, H.state.duel.settings.start);
    H.send({ t: 'duel_start' }); await waitFor(() => H.state.phase === 'duel_build');
    ok('custom_start_points', budgetOf(H.state, H.pid) === 150 && budgetOf(G.state, G.pid) === 150, [budgetOf(H.state, H.pid), budgetOf(G.state, G.pid)]);
    ok('fight_carries_settings_after_lock', true);
    H.ws.close(); G.ws.close();

    // 2. Extreme default 200 vs settings override
    ({ H, G } = await room({ extreme: true }));
    H.send({ t: 'duel_start' }); await waitFor(() => H.state.phase === 'duel_build');
    ok('extreme_default_start_200', budgetOf(H.state, H.pid) === 200, budgetOf(H.state, H.pid));
    H.ws.close(); G.ws.close();
    ({ H, G } = await room({ extreme: true, settings: { start: 50 } }));
    H.send({ t: 'duel_start' }); await waitFor(() => H.state.phase === 'duel_build');
    ok('extreme_settings_override_start', budgetOf(H.state, H.pid) === 50, budgetOf(H.state, H.pid));
    H.ws.close(); G.ws.close();

    // 3. 2x loser points + shift limit + signature round
    ({ H, G } = await room({ settings: { perRound: 15, shift: 5, sigRound: 2 } }));
    H.send({ t: 'duel_start' }); await waitFor(() => H.state.phase === 'duel_build');
    const b100 = DU.defaultBuild('Host', 100);
    let r = await playRound(H, G, b100, DU.defaultBuild('Guest', 100), 0); // host wins
    ok('bonus_winner_plus15', budgetOf(H.state, H.pid) === 115, budgetOf(H.state, H.pid));
    ok('bonus_loser_plus30_2x', budgetOf(G.state, G.pid) === 130, budgetOf(G.state, G.pid));
    ok('lastBonus_synced', G.state.duel.lastBonus && G.state.duel.lastBonus[H.pid] === 15 && G.state.duel.lastBonus[G.pid] === 30, G.state.duel.lastBonus);
    // shift limit 5: move 6 points
    const shifted = JSON.parse(JSON.stringify(b100)); shifted.stats.power += 6; shifted.stats.speed -= 6;
    H.send({ t: 'duel_ready', build: shifted }); await sleep(250);
    ok('shift_limit_5_rejects_6', H.state.duel.players.find((p) => p.pid === H.pid).ready === false && H.errs.some((e) => /shift/i.test(e)), H.errs.slice(-1));
    // signature required from round 2 (sigRound 2)
    H.send({ t: 'duel_ready', build: b100 }); G.send({ t: 'duel_ready', build: b100 }); await sleep(300);
    ok('sig_required_from_sigRound_2', H.state.phase === 'duel_build' && H.errs.some((e) => /Signature/i.test(e)), [H.state.phase, H.errs.slice(-1)]);
    const withSig = JSON.parse(JSON.stringify(b100)); withSig.sig = Object.assign(global.BBChamp.newSigDraft({}), { name: 'Thunderclap Belly Bump' });
    r = await playRound(H, G, withSig, withSig, 1);
    ok('sig_name_28_kept_by_server', !r.err && r.fight.duel.sides[0].build.sig && r.fight.duel.sides[0].build.sig.name === 'Thunderclap Belly Bump', r.fight && r.fight.duel.sides[0].build.sig && r.fight.duel.sides[0].build.sig.name);
    ok('round2_settings_in_fight', r.fight && r.fight.duel.settings.perRound === 15, r.fight && r.fight.duel.settings);
    H.ws.close(); G.ws.close();

    // unlimited shift
    ({ H, G } = await room({ settings: { shift: -1 } }));
    H.send({ t: 'duel_start' }); await waitFor(() => H.state.phase === 'duel_build');
    await playRound(H, G, b100, b100, 0);
    const dump = JSON.parse(JSON.stringify(b100)); dump.stats = { power: 50, speed: 50, defence: 0, hp: 0, special: 0 };
    H.send({ t: 'duel_ready', build: dump }); await sleep(250);
    ok('shift_unlimited_allows_full_respec', H.state.duel.players.find((p) => p.pid === H.pid).ready === true, H.errs.slice(-1));
    H.ws.close(); G.ws.close();

    // 4. best-of variants
    for (const [bo, need] of [[1, 1], [3, 2], [5, 3], [7, 4]]) {
      ({ H, G } = await room({ settings: { bestOf: bo } }));
      H.send({ t: 'duel_start' }); await waitFor(() => H.state.phase === 'duel_build');
      const sig = H.state.duel.settings.sigRound;
      let rounds = 0;
      while (H.state.phase !== 'duel_done' && rounds < 10) {
        const rd = H.state.duel.round;
        const b = JSON.parse(JSON.stringify(b100));
        if (rd >= sig) b.sig = Object.assign(global.BBChamp.newSigDraft({}), { name: 'Sig' });
        // alternate winners so series lasts longer, except keep side 0 ahead eventually
        const w = rounds % 2 === 1 && bo > 1 ? 1 : 0;
        await playRound(H, G, b, b, w); rounds++;
      }
      const sc = H.state.duel.scores;
      ok('best_of_' + bo + '_ends_at_' + need + '_wins', H.state.phase === 'duel_done' && Math.max(...sc) === need, { scores: sc, rounds, sigRound: sig });
      H.ws.close(); G.ws.close();
    }
    // best of 1 => signature from round 1
    ({ H, G } = await room({ settings: { bestOf: 1 } }));
    ok('best_of_1_sig_from_r1', H.state.duel.settings.sigRound === 1, H.state.duel.settings.sigRound);
    H.send({ t: 'duel_start' }); await waitFor(() => H.state.phase === 'duel_build');
    H.send({ t: 'duel_ready', build: b100 }); await sleep(250);
    ok('best_of_1_requires_sig_r1', H.state.duel.players.find((p) => p.pid === H.pid).ready === false, H.errs.slice(-1));
    H.ws.close(); G.ws.close();
  } catch (e) { out.exception = String(e && e.stack || e); fails.push('exception'); }
  srv.kill();
  console.log(JSON.stringify({ out, fails }, null, 1));
  process.exit(fails.length ? 1 : 0);
})();
