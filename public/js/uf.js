/* Brawl Bets v0.7 - Ultimate Fighter career rules: brain, stances, personalities, evolution, rankings, rival, training. Pure logic, no DOM. */
(function () {
  'use strict';
  const Sim = window.BBSim, C = window.BBChamp, R = Sim.ROSTER;
  const STAT_KEYS = C.STAT_KEYS;
  // sim-safety caps: speed and defence formulas break past these, the rest can grow forever
  const CAPS = { speed: 13, defence: 15, special: 30 };
  const START_PTS = 25;
  const STANCES = {
    tiger: { n: 'Tiger', icon: '🐯', d: '+10% damage dealt, +4% damage taken, −6% block chance, +5% walk speed', dmgMul: 1.1, takeMul: 1.04, blockAdd: -0.06, walkMul: 1.05, recMul: 1 },
    turtle: { n: 'Turtle', icon: '🐢', d: '−8% damage dealt, −12% damage taken, +12% block chance, −12% walk speed', dmgMul: 0.92, takeMul: 0.88, blockAdd: 0.12, walkMul: 0.88, recMul: 1.05 },
    snake: { n: 'Snake', icon: '🐍', d: '−5% damage dealt, +15% walk speed, recovers from attacks 12% faster', dmgMul: 0.95, takeMul: 1, blockAdd: 0, walkMul: 1.15, recMul: 0.88 },
  };
  const PERS = {
    hothead: { n: 'Hothead', icon: '🔥', pose: 'flex', quirk: 'After losing a quarter of their HP in a round, gets angrier: more aggressive and riskier.', taunts: ['Come here!', 'Is that IT?!', "I'm just warming up!", 'Who\'s next?!'] },
    showboat: { n: 'Showboat', icon: '🌟', pose: 'hooray', quirk: 'Fires the special the moment it\'s ready, and earns +20% coins from wins.', taunts: ['Did you see that?!', 'Smile for the camera!', 'Too easy!', 'Autographs later!'] },
    calm: { n: 'Calm', icon: '🧘', pose: 'bow', quirk: 'Steady guard: +5% block chance, and never tilts.', taunts: ['Breathe.', 'Balance in all things.', 'A good fight.', 'Patience wins.'] },
    tactician: { n: 'Tactician', icon: '🧠', pose: 'win', quirk: 'Pre-fight counter-plans give 60% more edge, and you always know the best counter.', taunts: ['As planned.', 'Predictable.', 'Checkmate.', 'All in the numbers.'] },
  };
  const IFS = [['hpLow', 'My HP < 30%'], ['hpHigh', 'My HP > 70%'], ['manaFull', 'Super is full'], ['oppRanged', 'Foe is ranged'], ['oppLow', 'Foe HP < 30%'], ['losing', 'Losing on HP'], ['cornered', 'Someone cornered'], ['oppClose', 'Foe is close']];
  const THENS = [['defensive', 'Defensive'], ['aggressive', 'Aggressive'], ['special', 'Special ASAP'], ['rush', 'Rush in'], ['away', 'Keep away'], ['risky', 'Take risks'], ['safe', 'Play safe']];
  const TACTICS = {
    counter: { n: 'Bait & counter', d: 'Guard up and punish. Beats Rushers.', beats: 'rusher', adj: { ag: -0.05, guard: 0.04 } },
    rush: { n: 'Rush them down', d: 'Close the gap fast. Beats Zoners.', beats: 'zoner', adj: { far: -0.15, ag: 0.06 } },
    pressure: { n: 'Break the guard', d: 'Heavy, risky pressure. Beats Turtles.', beats: 'turtle', adj: { risk: 0.15 } },
    patient: { n: 'Stay patient', d: 'Safe, steady trades. Beats All-rounders.', beats: 'allround', adj: { risk: -0.12 } },
  };
  const TEND = { rusher: ['Rusher', 'charges in and swings'], zoner: ['Zoner', 'keeps away and shoots'], turtle: ['Turtle', 'blocks and waits'], allround: ['All-rounder', 'a bit of everything'] };
  const EDGE = { dmg: 1.035, take: 0.97 }; // a good counter: +3.5% damage, −3% damage taken (×1.6 for a Tactician)
  const EVO_AT = [8, 25];
  const EVO = {
    brawler: ['Street King', 'Iron Bruiser'], kicker: ['Storm Kicker', 'Crane Dancer'], grappler: ['Titan Thrower', 'Iron Wall'], ninja: ['Shadow Blade', 'Mist Walker'],
    beast: ['Feral Alpha', 'Stone Hide'], boxer: ['Knockout Artist', 'Counter Puncher'], archer: ['Eagle Eye', 'Wind Ranger'], mage: ['Arcane Blaster', 'Rune Warden'],
    summoner: ['Spirit Caller', 'Totem Keeper'], staff: ['Thunder Staff', 'Monk Master'], blade: ['Storm Blade', 'Silk Dancer'], storm: ['Tempest Queen', 'Calm Eye'],
    necro: ['Grave Lord', 'Bone Warden'], warlord: ['Conqueror', 'Iron Marshal'],
    sumo: ['Yokozuna', 'Mountain Wall'], robot: ['War Machine', 'Fortress Unit'], pirate: ['Dread Captain', 'Sea Dog'], luchador: ['High Flyer', 'Ring General'],
    frost: ['Blizzard Queen', 'Glacier Ward'], capoeira: ['Berimbau Storm', 'Ginga Ghost'], drunken: ['Wine Dragon', 'Swaying Willow'], wrangler: ['Rodeo Star', 'Ranch Hand'],
  };
  const EVO_BONUS = [{ power: 2, speed: 1, dmg: 0.05 }, { defence: 2, hp: 2, take: 0.05 }];
  function evoOptions(c) {
    const tier = (c.evo || []).length; if (tier >= EVO_AT.length || c.wins < EVO_AT[tier]) return null;
    const names = EVO[c.style] || ['Striker', 'Guardian'];
    return names.map((n, i) => ({ i, name: (tier ? ['Legendary ', 'Mythic '][i] : '') + (tier ? names[(c.evo[0] || 0)] : n), tier, bonus: EVO_BONUS[i],
      d: i === 0 ? '+2 Power, +1 Speed, +5% damage' : '+2 Defence, +2 HP, −5% damage taken' }));
  }
  const evoTitle = (c) => { const e = c.evo || []; if (!e.length) return C.STYLES.find((s) => s.k === c.style).n; const names = EVO[c.style] || ['Striker', 'Guardian']; return (e.length > 1 ? ['Legendary ', 'Mythic '][e[1]] : '') + names[e[0]]; };
  // live stats: base + evolution - fatigue - injury (never below 1)
  function effStats(c, now) {
    const st = Object.assign({}, c.stats);
    (c.evo || []).forEach((i) => { const b = EVO_BONUS[i]; STAT_KEYS.forEach((k) => { if (b[k]) st[k] += b[k]; }); });
    const fat = fatigueOf(c, now);
    if (fat) { st.speed -= fat; st.power -= fat; }
    if (c.injury) st[c.injury.stat] -= c.injury.amt;
    STAT_KEYS.forEach((k) => { st[k] = Math.max(1, st[k]); });
    return st;
  }
  // fatigue fades by itself: one level per 30 real minutes
  const FATIGUE_MS = 30 * 60 * 1000;
  function fatigueOf(c, now) { if (!c.fatigue) return 0; const gone = Math.floor(((now || Date.now()) - (c.fatigueT || 0)) / FATIGUE_MS); return Math.max(0, c.fatigue - gone); }
  function capped(st) { const s = {}; STAT_KEYS.forEach((k) => { s[k] = CAPS[k] ? Math.min(CAPS[k], st[k]) : st[k]; }); return s; }
  function sliders(c) { return { ag: 0.25 + (c.ag / 100) * 0.8, far: c.far / 100, risk: c.risk / 100 }; }
  function ufBlock(c, tacticKey, oppTend) {
    const s = STANCES[c.stance] || STANCES.tiger, sl = sliders(c), t = TACTICS[tacticKey];
    const ev = c.evo || [], dmgEvo = ev.reduce((m, i) => m * (1 + (EVO_BONUS[i].dmg || 0)), 1), takeEvo = ev.reduce((m, i) => m * (1 - (EVO_BONUS[i].take || 0)), 1);
    let dmgMul = s.dmgMul * dmgEvo, takeMul = s.takeMul * takeEvo, guard = s.blockAdd;
    const good = !!(t && oppTend && t.beats === oppTend), x = c.pers === 'tactician' ? 1.6 : 1;
    if (good) { if (t.adj.ag) sl.ag = Math.max(0.15, Math.min(1.15, sl.ag + t.adj.ag)); if (t.adj.far) sl.far = Math.max(0, Math.min(1, sl.far + t.adj.far)); if (t.adj.risk) sl.risk = Math.max(0, Math.min(1, sl.risk + t.adj.risk)); if (t.adj.guard) guard += t.adj.guard; }
    if (good) { dmgMul *= 1 + (EDGE.dmg - 1) * x; takeMul *= 1 - (1 - EDGE.take) * x; }
    return { ag: sl.ag, far: sl.far, risk: sl.risk, rules: (c.rules || []).slice(0, 4), pers: c.pers, dmgMul, takeMul, blockAdd: guard, walkMul: s.walkMul, recMul: s.recMul, good };
  }
  function buildDef(c, tacticKey, oppTend, now) {
    const base = R[C.STYLES.find((s) => s.k === c.style).a], uf = ufBlock(c, tacticKey, oppTend), P = PERS[c.pers] || PERS.calm;
    return { id: 'uf', idx: -1, name: c.name, title: evoTitle(c), style: base.style, magic: base.magic, behave: uf.far > 0.62 ? 'keepaway' : uf.ag > 0.75 ? 'aggressive' : uf.ag < 0.45 ? 'defensive' : 'balanced',
      aggr: uf.ag, stats: capped(effStats(c, now)), light: base.light, heavy: base.heavy, sp: base.sp, extra: [], perks: {}, look: C.lookOf(c), uf, winPose: P.pose, taunts: P.taunts };
  }
  // ---- opponents ----
  const tendOf = (d) => (Sim.isRanged(d) ? 'zoner' : d.aggr >= 0.68 ? 'rusher' : d.aggr <= 0.56 ? 'turtle' : 'allround');
  // stat budget of a ranked opponent: rises as the rank number falls and keeps creeping up forever with title defences
  const budgetFor = (rank, c) => 23 + (100 - rank) * 0.42 + (c.defences || 0) * 1.2;
  // per-style handicap so every style starts around a 60% win chance (tuned by simulation, like Champion Mode)
  const STYLE_K = { brawler: 0.78, kicker: 0.89, grappler: 0.99, ninja: 0.84, beast: 0.69, boxer: 0.67, archer: 1.11, mage: 1.1, summoner: 1.07, staff: 1.15, blade: 0.82, storm: 1.14, sumo: 0.78, robot: 0.86, pirate: 1, luchador: 0.86, frost: 1.1, capoeira: 0.97, drunken: 0.89, wrangler: 1.04, necro: 1, warlord: 1 };
  const kOf = (c) => STYLE_K[c.style] || 1;
  function scaleStats(base, total) {
    const keys = STAT_KEYS, sum = keys.reduce((t, k) => t + base[k], 0), st = {};
    keys.forEach((k) => { st[k] = Math.max(1, Math.round(base[k] * total / sum)); });
    for (const k of ['speed', 'defence']) if (st[k] > CAPS[k]) { const over = st[k] - CAPS[k]; st[k] = CAPS[k]; st.power += Math.ceil(over / 2); st.hp += Math.floor(over / 2); }
    return st;
  }
  function rankedOpp(c, rnd) {
    const rank = c.rank === 1 ? 2 + Math.floor(rnd() * 3) : Math.max(1, c.rank - 1 - Math.floor(rnd() * Math.min(5, c.rank - 1)));
    const idx = Math.floor(rnd() * Sim.BOSS_IDX);
    return { idx, rank, total: Math.round(budgetFor(rank, c) * kOf(c) * 10) / 10, rival: false };
  }
  function rivalOpp(c) { const rv = c.rival; return { idx: rv.idx, rank: rv.rank, total: rv.total, rival: true, name: rv.name }; }
  function scheduleNext(c, rnd) { c.opp = (c.fights + 1) % 5 === 0 ? rivalOpp(c) : rankedOpp(c, rnd); c.tactic = null; return c.opp; }
  function oppDef(o) {
    const b = R[o.idx], st = scaleStats(b.stats, o.total);
    return Object.assign({}, b, { idx: -1, id: b.id, name: o.rival ? o.name : b.name, stats: capped(st), look: b.look, perks: {}, extra: [] });
  }
  const RIVAL_NAMES = ['Dex Vortex', 'Kira Blaze', 'Juno Storm', 'Rex Hammer', 'Vera Spike', 'Taro Flint', 'Mila Fang', 'Ozzy Crane'];
  function newRival(c, rnd) { const idx = Math.floor(rnd() * Sim.BOSS_IDX); return { name: RIVAL_NAMES[Math.floor(rnd() * RIVAL_NAMES.length)], idx, rank: Math.max(1, c.rank - 4), total: Math.round((budgetFor(c.rank, c) + 1) * kOf(c) * 10) / 10, met: 0, w: 0, l: 0 }; }
  // the rival climbs alongside you: drifts towards just above your rank and keeps pace with your power
  function rivalTick(c, myTotal, rnd) {
    const rv = c.rival; rv.rank = Math.max(1, Math.min(100, Math.round(rv.rank * 0.5 + (c.rank - 3) * 0.5 + (rnd() * 4 - 2))));
    if (rv.rank === c.rank) rv.rank = Math.max(1, c.rank - 1);
    rv.total = Math.max(rv.total, Math.round((myTotal + rv.met * 0.6) * kOf(c) * 1.04 * 10) / 10);
  }
  const statTotal = (st) => STAT_KEYS.reduce((t, k) => t + st[k], 0);
  // ---- results ----
  function coinsFor(c, opp, won) {
    if (!won) return 5;
    let p = 20 + Math.floor((101 - opp.rank) / 2); if (opp.rival) p = Math.round(p * 1.5); if (c.pers === 'showboat') p = Math.round(p * 1.2); return p;
  }
  function rankAfter(c, opp, won, rnd) {
    if (won) { if (c.rank === 1) return 1; const jump = 2 + Math.ceil(c.rank / 10) + (opp.rival ? 3 : 0); return Math.max(1, Math.min(opp.rank, c.rank - jump)); }
    return Math.min(100, c.rank + 3 + Math.floor(rnd() * 3));
  }
  const scoreOf = (c) => c.wins * 100 + Math.max(0, 101 - c.best) * 30 + (c.defences || 0) * 250 + (c.rivalWins || 0) * 150;
  // gentle wear and tear: +1 fatigue each fight (max 3), small injury chance (8% on a loss, 3% on a win)
  function wear(c, won, rnd, now) {
    const fat = fatigueOf(c, now); c.fatigue = Math.min(3, fat + 1); c.fatigueT = now;
    if (!c.injury && rnd() < (won ? 0.03 : 0.08)) { const k = ['power', 'speed', 'defence'][Math.floor(rnd() * 3)]; c.injury = { stat: k, amt: 2 }; return k; }
    return null;
  }
  function applyResult(c, won, rnd, now) {
    const opp = c.opp, pay = coinsFor(c, opp, won), before = c.rank;
    c.fights++;
    if (won) { c.wins++; c.pts += 2; c.streak = (c.streak || 0) + 1; if (c.rank === 1) c.defences = (c.defences || 0) + 1; } else { c.losses++; c.streak = 0; }
    if (opp.rival) { c.rival.met++; if (won) { c.rivalWins = (c.rivalWins || 0) + 1; c.rival.l++; c.rival.rank = Math.min(100, c.rival.rank + 5); } else c.rival.w++; }
    c.rank = rankAfter(c, opp, won, rnd); c.best = Math.min(c.best, c.rank);
    const inj = wear(c, won, rnd, now);
    rivalTick(c, statTotal(effStats(c, now)), rnd);
    c.earned = (c.earned || 0) + pay; c.score = scoreOf(c);
    scheduleNext(c, rnd);
    return { pay, before, after: c.rank, inj, rival: !!opp.rival };
  }
  function newCareer(d, rnd, now) {
    const c = { name: d.name, style: d.style, look: JSON.parse(JSON.stringify(d.look)), stats: Object.assign({}, d.stats), ag: d.ag, far: d.far, risk: d.risk, rules: d.rules.slice(0, 4).map((r) => ({ if: r.if, then: r.then })),
      stance: d.stance, pers: d.pers, evo: [], rank: 100, best: 100, wins: 0, losses: 0, fights: 0, streak: 0, defences: 0, rivalWins: 0, pts: 0, earned: 0, score: 0, fatigue: 0, fatigueT: now, injury: null, train: null, opp: null, tactic: null, pending: null, started: now, id: now.toString(36) };
    c.rival = newRival(c, rnd); scheduleNext(c, rnd); return c;
  }
  // ---- training camp (real time, stored as timestamps) ----
  const CAMP = {
    quick: { n: 'Quick session', t: '30 sec', icon: '⏱', ms: 30 * 1000, cost: 30, d: '+1 to a stat of your choice, −1 fatigue' },
    rest: { n: 'Rest day', t: '2 min', icon: '🛌', ms: 2 * 60 * 1000, cost: 0, d: 'Clears all fatigue and any injury. Free.' },
    afk: { n: '8-hour camp', t: '8 hours', icon: '🏕', ms: 8 * 3600 * 1000, cost: 150, d: '+4 stat points, clears fatigue and injury' },
  };
  // v0.7 gym: one-off coin upgrades that make camp faster and bigger (tier is kept across careers)
  const GYM = [
    { n: 'Back-alley gym', icon: '🥊', price: 0, quickMs: 30e3, quickGain: 1, afkMs: 8 * 3600e3, afkPts: 4 },
    { n: 'Iron dumbbells', icon: '🏋', price: 250, quickMs: 20e3, quickGain: 1, afkMs: 6 * 3600e3, afkPts: 5 },
    { n: 'Sparring robots', icon: '🤖', price: 750, quickMs: 15e3, quickGain: 2, afkMs: 5 * 3600e3, afkPts: 6 },
    { n: 'Champion\'s complex', icon: '🏟', price: 2000, quickMs: 10e3, quickGain: 2, afkMs: 4 * 3600e3, afkPts: 8 },
  ];
  const gymOf = (tier) => GYM[Math.max(0, Math.min(GYM.length - 1, tier | 0))];
  const campMs = (kind, tier) => kind === 'quick' ? gymOf(tier).quickMs : kind === 'afk' ? gymOf(tier).afkMs : CAMP[kind].ms;
  function startTrain(c, kind, stat, now, tier) { c.train = { kind, stat: stat || null, start: now, end: now + campMs(kind, tier), gym: tier | 0 }; }
  function finishTrain(c, now) {
    const t = c.train; if (!t || now < t.end) return null;
    c.train = null; const out = { kind: t.kind };
    if (t.kind === 'quick') { const k = t.stat || 'power', g = gymOf(t.gym).quickGain; c.stats[k] += g; out.n = g; c.fatigue = Math.max(0, fatigueOf(c, now) - 1); c.fatigueT = now; out.gain = k; }
    else { c.fatigue = 0; c.injury = null; if (t.kind === 'afk') { const p = gymOf(t.gym).afkPts; c.pts += p; out.pts = p; } }
    c.trained = (c.trained || 0) + 1;
    return out;
  }
  window.BBUF = { CAPS, START_PTS, STANCES, PERS, IFS, THENS, TACTICS, TEND, EDGE, EVO_AT, EVO, evoOptions, evoTitle, effStats, fatigueOf, capped, buildDef, ufBlock, tendOf, budgetFor,
    STYLE_K, applyResult, newCareer, rankedOpp, rivalOpp, scheduleNext, oppDef, newRival, rivalTick, statTotal, coinsFor, rankAfter, scoreOf, wear, CAMP, GYM, gymOf, campMs, startTrain, finishTrain, FATIGUE_MS };
})();
