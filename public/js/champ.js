/* Brawl Bets v0.7 - Champion Mode rules: styles, looks, perks, move offers, opponents. Pure logic, no DOM. */
(function () {
  'use strict';
  const Sim = window.BBSim, R = Sim.ROSTER;
  const STYLES = [
    ['brawler', 'Brawler', 0], ['kicker', 'Kicker', 1], ['grappler', 'Grappler', 2], ['ninja', 'Ninja', 3], ['beast', 'Beast', 4], ['boxer', 'Boxer', 5],
    ['archer', 'Archer', 8], ['mage', 'Mage', 9], ['summoner', 'Summoner', 10], ['staff', 'Staff Fighter', 12], ['blade', 'Blade Dancer', 13], ['storm', 'Storm Witch', 14],
    ['sumo', 'Sumo', 16], ['robot', 'Battle Robot', 17], ['pirate', 'Pirate', 18], ['luchador', 'Luchador', 19], ['frost', 'Frost Mage', 20], ['capoeira', 'Capoeira', 21], ['demo', 'Demolition', 24], ['handstand', 'Handstand Fighter', 25], ['minigunner', 'Minigunner', 26], ['drunken', 'Drunken Master', 22], ['wrangler', 'Wrangler', 23],
    ['necro', 'Necromancer', 15, true], ['warlord', 'Warlord', Sim.BOSS_IDX, true],
  ].map(([k, n, a, legacy]) => ({ k, n, a, legacy: !!legacy }));
  const BEHAVES = [['aggressive', 'Aggressive', 'Charges in and keeps swinging'], ['defensive', 'Defensive', 'Blocks a lot, punishes mistakes'], ['keepaway', 'Keep-away', 'Backs off and fights at range']].map(([k, n, d]) => ({ k, n, d }));
  const STAT_KEYS = ['power', 'speed', 'defence', 'hp', 'special'];
  const CAPS = { power: 20, speed: 14, defence: 14, hp: 30, special: 20 };
  const LOOK = {
    face: [['determined', 'Determined'], ['smile', 'Grinning'], ['angry', 'Fierce'], ['shades', 'Shades'], ['scar', 'Scarred']],
    hair: [['skullhood', 'Skull hood', 1], ['helm', 'Visor helm', 1], ['monk', 'Monk', 1], ['spiky', 'Spiky'], ['ponytail', 'Ponytail'], ['topknot', 'Topknot'], ['flattop', 'Flat-top'], ['mane', 'Wild mane'], ['buns', 'Buns'], ['bald', 'Bald'], ['beard', 'Beard'], ['ninja', 'Ninja mask'], ['hood', 'Hood'], ['wizard', 'Wizard hat'], ['cowboy', 'Cowboy hat'], ['witch', 'Witch hat'], ['mask', 'Luchador mask'], ['robot', 'Robot head'], ['tricorn', 'Pirate hat']],
    top: [['gi', 'Gi'], ['tank', 'Vest'], ['bare', 'Bare'], ['robe', 'Robe']],
    bottom: [['trousers', 'Trousers'], ['shorts', 'Shorts'], ['boots', 'Boots']],
    weapon: [['', 'None'], ['staff', 'Staff'], ['blades', 'Twin blades'], ['bow', 'Bow'], ['wand', 'Wand'], ['scythe', 'Scythe']],
    acc: [['band', 'Headband'], ['cape', 'Cape'], ['belt', 'Belt'], ['gloves', 'Big gloves'], ['aura', 'Glowing aura', 1], ['patch', 'Eyepatch']],
  };
  const SKINS = ['#f6d3b0', '#f0b98a', '#c98a5a', '#8d5a3a', '#5a3a26', '#9be37d', '#9fc3ff'];
  const COLOURS = ['#d93030', '#ff7a1a', '#ffd23d', '#3ec46d', '#2d6fe0', '#7a3dd8', '#ff5aa8', '#f7f4ea', '#2a2a33', '#16a0a0'];
  const HAIRS = ['#1b1430', '#5a3416', '#c8742a', '#f2d36b', '#e8e8f0', '#d93030', '#3d7ef0', '#ff5aa8'];

  function lookOf(c) {
    const L = c.look, main = L.main, acc = L.accent, a = L.acc || {};
    const lk = { skin: L.skin, hair: L.hairCol, hairStyle: L.hair, face: L.face, build: 1, height: 1, glove: a.gloves ? acc : L.skin, bigGloves: !!a.gloves,
      belt: a.belt ? acc : null, band: a.band ? acc : null, bandAll: !!a.band, cape: a.cape ? acc : null, weapon: L.weapon || null, aura: a.aura ? acc : null, patch: !!a.patch };
    if (L.hair === 'mask') lk.band = main;
    const W = c.weapon && WEAPON[c.weapon]; if (W) { lk.weapon = W.look; lk.wid = W.id; lk.wglow = null; }
    // v0.8.3 style traits
    if (c.style === 'demo') { lk.goggles = true; lk.bombBelt = true; }
    if (c.style === 'handstand') lk.handstand = true;
    if (c.style === 'minigunner') { lk.wheelchair = true; lk.shades = true; }
    if (L.top === 'gi') { lk.top = main; lk.sleeve = main; } else if (L.top === 'tank') { lk.top = main; lk.sleeve = 'skin'; } else if (L.top === 'bare') { lk.top = 'skin'; lk.sleeve = 'skin'; } else { lk.top = main; lk.sleeve = main; lk.robe = main; }
    if (L.bottom === 'trousers') { lk.pants = main; lk.shin = 'pants'; lk.feet = 'skin'; } else if (L.bottom === 'shorts') { lk.pants = main; lk.shin = 'skin'; lk.feet = '#2a2a33'; } else { lk.pants = main; lk.shin = '#3a2a20'; lk.feet = '#3a2a20'; }
    if (L.top === 'bare' && L.bottom === 'trousers') lk.pants = main;
    if (['wizard', 'cowboy', 'witch', 'hood', 'skullhood', 'tricorn', 'mask'].indexOf(L.hair) >= 0) lk.hat = acc;
    return lk;
  }
  // a champion record -> a sim fighter def (stats capped so formulas stay sane)
  function buildDef(c) {
    const base = R[STYLES.find((s) => s.k === c.style).a], stats = {};
    const W = c.weapon && WEAPON[c.weapon];
    STAT_KEYS.forEach((k) => { stats[k] = Math.min(CAPS[k], c.stats[k] + (W && W.st[k] ? W.st[k] : 0)); });
    const perks = {}; (c.perks || []).forEach((p) => { perks[p] = true; });
    const SG = c.sigs && c.sigs.length ? sigDefs(c) : null;
    return { id: 'champ', idx: -1, name: c.name, title: STYLES.find((s) => s.k === c.style).n, style: base.style, magic: base.magic, behave: c.behave,
      aggr: c.behave === 'aggressive' ? 0.85 : c.behave === 'defensive' ? 0.45 : base.aggr, stats, light: base.light, heavy: base.heavy,
      extra: (base.extra || []).concat((c.moves || []).map(moveOf)).concat(W ? [weaponMove(W)] : []), perks, wp: W ? wpOf(W) : undefined, look: lookOf(c), sp: (SG && SG.sp) || (c.sig ? sigMove(c.sig) : base.sp), sigs: SG && SG.sigs.length ? SG.sigs : undefined };
  }
  // ---- v0.7 weapons: stats, a new look and a unique special (a cooldown move), in three rarities ----
  // v0.8: every weapon has its own perks (more and stronger at higher rarity). spd = walk speed, crit = crit chance (x1.6), ls = lifesteal, reach = melee reach, brk = armour break (blocked hits hurt more), stn = extra hit-stun
  const W_PERKS = {"oak_staff": {"stn": 0.15}, "iron_hammer": {"brk": 0.06}, "hunting_bow": {"crit": 0.08}, "twin_daggers": {"spd": 0.1}, "apprentice_wand": {"reach": 14}, "boarding_cutlass": {"ls": 0.08}, "storm_spear": {"reach": 16, "stn": 0.2}, "frost_scythe": {"ls": 0.1, "spd": 0.08}, "titan_maul": {"brk": 0.1, "stn": 0.25}, "gale_bow": {"crit": 0.12, "spd": 0.1}, "dragon_fangs": {"spd": 0.15, "crit": 0.15, "ls": 0.08}, "sun_staff": {"reach": 20, "stn": 0.3, "brk": 0.12}, "void_scythe": {"ls": 0.15, "crit": 0.12, "brk": 0.1}, "thunder_hammer": {"brk": 0.15, "stn": 0.35, "crit": 0.1}, "wheelchair": {"spd": 0.1}, "minigun": {"crit": 0.08}, "racing_wheelchair": {"spd": 0.1, "stn": 0.2}, "heavy_minigun": {"crit": 0.12, "brk": 0.08}, "thunder_wheelchair": {"spd": 0.15, "stn": 0.3, "brk": 0.12}, "dragon_minigun": {"crit": 0.15, "ls": 0.08, "spd": 0.1}};
  const WEAPONS = [
    ['oak_staff', 'Oak Staff', 'C', 'staff', { defence: 1 }, ['stun', 'wind', 'slam', 'Timber Slam']],
    ['iron_hammer', 'Iron Hammer', 'C', 'hammer', { power: 1 }, ['big', 'fire', 'slam', 'Anvil Drop']],
    ['hunting_bow', 'Hunting Bow', 'C', 'bow', { speed: 1 }, ['multi', 'wind', 'rain', 'Arrow Shower']],
    ['twin_daggers', 'Twin Daggers', 'C', 'blades', { speed: 1 }, ['stun', 'shadow', 'dash', 'Shadow Step']],
    ['apprentice_wand', 'Apprentice Wand', 'C', 'wand', { special: 1 }, ['multi', 'ice', 'beam', 'Frost Barrage']],
    ['boarding_cutlass', 'Boarding Cutlass', 'C', 'cutlass', { power: 1 }, ['lifesteal', 'shadow', 'dash', 'Plunder Rush']],
    ['storm_spear', 'Storm Spear', 'R', 'spear', { power: 1, speed: 1 }, ['stun', 'lightning', 'dash', 'Thunder Lance']],
    ['frost_scythe', 'Frost Scythe', 'R', 'scythe', { special: 2 }, ['lifesteal', 'ice', 'slam', 'Winter Reaping']],
    ['titan_maul', 'Titan Maul', 'R', 'hammer', { power: 2 }, ['stun', 'fire', 'slam', 'Quake Smash']],
    ['gale_bow', 'Gale Bow', 'R', 'bow', { speed: 1, special: 1 }, ['big', 'wind', 'beam', 'Piercing Gale']],
    ['dragon_fangs', 'Dragon Fangs', 'L', 'blades', { power: 2, speed: 2 }, ['multi', 'fire', 'dash', 'Dragon Rush']],
    ['sun_staff', 'Staff of the Sun', 'L', 'staff', { defence: 2, special: 2 }, ['big', 'fire', 'beam', 'Solar Flare']],
    ['void_scythe', 'Void Scythe', 'L', 'scythe', { power: 2, special: 2 }, ['lifesteal', 'shadow', 'rain', 'Void Harvest']],
    ['thunder_hammer', 'Thundergod Hammer', 'L', 'hammer', { power: 3, hp: 1 }, ['stun', 'lightning', 'rain', 'Heaven Splitter']],
    // v0.8.5
    ['wheelchair', 'Wheelchair', 'C', 'chairw', { defence: 1 }, ['stun', 'wind', 'dash', 'Flip Swing']],
    ['minigun', 'Minigun', 'C', 'minigun', { speed: 1 }, ['multi', 'fire', 'beam', 'Bullet Storm']],
    ['racing_wheelchair', 'Racing Wheelchair', 'R', 'chairw', { defence: 1, speed: 1 }, ['big', 'wind', 'dash', 'Turbo Flip Swing']],
    ['heavy_minigun', 'Heavy Minigun', 'R', 'minigun', { power: 1, speed: 1 }, ['multi', 'fire', 'beam', 'Lead Hail']],
    ['thunder_wheelchair', 'Thunderwheel Chair', 'L', 'chairw', { defence: 2, speed: 2 }, ['stun', 'lightning', 'dash', 'Thunder Wheel Flip']],
    ['dragon_minigun', 'Dragon Minigun', 'L', 'minigun', { power: 2, special: 2 }, ['multi', 'fire', 'beam', 'Dragon Breath Barrage']],
  ].map(([id, name, r, look, st, sp]) => ({ id, name, r, look, st, sp: { effect: sp[0], element: sp[1], anim: sp[2], name: sp[3] }, pk: W_PERKS[id] || {} }));
  const WEAPON = {}; WEAPONS.forEach((w) => { WEAPON[w.id] = w; });
  // weapon damage scales with rarity: Rare +25% and Legendary +50% over Common, on the weapon special and on every normal hit
  const W_DMG = { C: 0.45, R: 0.5625, L: 0.675 }, W_HIT = { C: 0.08, R: 0.10, L: 0.12 };
  const wpOf = (W) => Object.assign({ dmg: 1 + W_HIT[W.r] }, W.pk);
  const W_OPP_ID = {"oak_staff": 1.111, "iron_hammer": 1.111, "hunting_bow": 1.142, "twin_daggers": 1.127, "apprentice_wand": 1.158, "boarding_cutlass": 1.142, "storm_spear": 1.252, "frost_scythe": 1.08, "titan_maul": 1.158, "gale_bow": 1.127, "dragon_fangs": 1.345, "sun_staff": 1.283, "void_scythe": 1.189, "thunder_hammer": 1.252, "wheelchair": 1.14, "minigun": 1.13, "racing_wheelchair": 1.19, "heavy_minigun": 1.20, "thunder_wheelchair": 1.36, "dragon_minigun": 1.24}; // per-weapon opponent scaling, tuned so the opener with each weapon lands around 66% (Common), 74% (Rare), 80% (Legendary)
  const W_OPP = { C: 1.13, R: 1.15, L: 1.27 }; // opponents scale a little with your weapon so openers stay ~55-75% // weapon specials are cooldown moves on top of your super, so they hit softer
  function weaponMove(W) { const mv = sigMove(W.sp); mv.dmg = +(mv.dmg * W_DMG[W.r]).toFixed(2); mv.weapon = W.id; if (/minigun$/.test(W.id) && mv.proj) { mv.proj = 'bullet'; mv.noClash = true; if (W.r !== 'C') mv.shots = W.r === 'R' ? [1, 4, 7, 10, 13] : [1, 3, 5, 7, 9, 11, 13]; } return mv; }
  const PK_TXT = { spd: (v) => ['💨', 'Swift', '+' + Math.round(v * 100) + '% walk speed'], crit: (v) => ['🎯', 'Keen edge', Math.round(v * 100) + '% crit chance (×1.6)'], ls: (v) => ['🩸', 'Leech', 'heal ' + Math.round(v * 100) + '% of damage dealt'],
    reach: (v) => ['📏', 'Long reach', '+' + v + ' melee reach'], brk: (v) => ['🛡', 'Armour break', 'blocked hits do +' + Math.round(v * 100) + '% more'], stn: (v) => ['💫', 'Stagger', '+' + Math.round(v * 100) + '% hit-stun'] };
  const weaponPerks = (W) => Object.keys(W.pk).map((k) => PK_TXT[k](W.pk[k]));
  const weaponInfo = (W) => ({ hit: Math.round(W_HIT[W.r] * 100), sp: Math.round(W_DMG[W.r] / W_DMG.C * 100), perks: weaponPerks(W), opp: Math.round((W_OPP[W.r] - 1) * 100) });
  const weaponStatText = (W) => Object.keys(W.st).map((k) => '+' + W.st[k] + ' ' + k[0].toUpperCase() + k.slice(1)).join(', ');
  // a drop after a win: 30% normally, +20% on a Tough path, always on a boss win; 70/25/5 rarity (Tough/boss: Rare or better)
  function weaponDrop(c, rnd, opts) {
    opts = opts || {};
    if (!opts.boss && rnd() >= (opts.tough ? 0.5 : 0.3)) return null;
    const x = rnd(), r = opts.boss || opts.tough ? (x < 0.8 ? 'R' : 'L') : x < 0.7 ? 'C' : x < 0.95 ? 'R' : 'L';
    const have = [c.weapon].concat(c.bag || []), pool = WEAPONS.filter((w) => w.r === r && have.indexOf(w.id) < 0);
    return pool.length ? pool[Math.floor(rnd() * pool.length)].id : null;
  }
  const starterWeapons = () => WEAPONS.filter((w) => w.r === 'C');
  // learnable moves: light/heavy/special of every roster fighter (not the boss)
  const MOVES = [];
  for (let i = 0; i < Sim.BOSS_IDX; i++) ['light', 'heavy', 'sp'].forEach((k) => MOVES.push({ id: R[i].id + ':' + k, from: i, k, name: R[i][k].name || (k === 'light' ? R[i].name.split(' ')[0] + "'s jab" : R[i].name.split(' ')[0] + "'s heavy") }));
  function moveOf(id) { const m = MOVES.find((x) => x.id === id); return Object.assign({}, R[m.from][m.k], { name: m.name }); }
  function moveInfo(id) { const m = MOVES.find((x) => x.id === id), mv = R[m.from][m.k]; return { name: m.name, from: R[m.from].name, kind: m.k === 'sp' ? 'special' : m.k, ranged: mv.range > 1000 || !!mv.strike, dmg: mv.dmg }; }
  function moveOffer(c, rnd) {
    const own = STYLES.find((s) => s.k === c.style).a;
    const pool = MOVES.filter((m) => m.from !== own && (c.moves || []).indexOf(m.id) < 0);
    return pickN(pool, 3, rnd).map((m) => m.id);
  }
  // rarity: Common 70% / Rare 25% / Legendary 5%; a Tough path guarantees Rare or better (75/25)
  const RARITY = { C: ['Common', '#9aa3b5'], R: ['Rare', '#3d8bff'], L: ['Legendary', '#ffc21a'] };
  function perkOffer(c, rnd, opts) {
    opts = opts || {}; const lg = opts.legacyPerks;
    const avail = Object.keys(Sim.PERKS).filter((p) => (c.perks || []).indexOf(p) < 0 && (!Sim.PERKS[p].legacy || lg) && (!opts.noLegend || Sim.PERKS[p].r !== 'L'));
    const w = opts.rare ? { C: 0, R: 0.75, L: 0.25 } : opts.noLegend ? { C: 0.72, R: 0.28, L: 0 } : { C: 0.7, R: 0.25, L: 0.05 };
    const out = [];
    for (let i = 0; i < 3; i++) {
      let x = rnd(), tier = x < w.C ? 'C' : x < w.C + w.R ? 'R' : 'L';
      let pool = avail.filter((p) => Sim.PERKS[p].r === tier && out.indexOf(p) < 0);
      if (!pool.length) pool = avail.filter((p) => out.indexOf(p) < 0 && (!opts.rare || Sim.PERKS[p].r !== 'C'));
      if (!pool.length) pool = avail.filter((p) => out.indexOf(p) < 0);
      if (!pool.length) break;
      out.push(pool[Math.floor(rnd() * pool.length)]);
    }
    return out;
  }
  function pickN(arr, n, rnd) { const a = arr.slice(), out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; }
  // opponents scale with the champion's own stat budget and the streak; every 10th fight is the boss
  const STYLE_ADJ = { brawler: 0.86, kicker: 0.97, grappler: 1.05, ninja: 0.93, beast: 0.78, boxer: 0.81, archer: 1, mage: 1.04, summoner: 1.21, staff: 1.25, blade: 0.92, storm: 1.11, sumo: 0.91, robot: 0.99, pirate: 1.1, luchador: 1.07, frost: 1.02, capoeira: 1.09, drunken: 1.03, wrangler: 1.14, necro: 1.17, warlord: 1.17 };
  const statTotal = (st) => STAT_KEYS.reduce((t, k) => t + st[k], 0);
  function nextOpponent(c, rnd, tierMul) {
    const n = c.wins + 1, boss = n % 10 === 0;
    const idx = boss ? Sim.BOSS_IDX : Math.floor(rnd() * Sim.BOSS_IDX);
    const ratio = statTotal(c.stats) / statTotal(R[idx].stats);
    // per-style handicap so every style gets a similar opening fight (measured with 1,440 sims per style)
    const adj = (STYLE_ADJ[c.style] || 1) * (c.weapon && WEAPON[c.weapon] ? (W_OPP_ID[c.weapon] || W_OPP[WEAPON[c.weapon].r]) : 1);
    return { idx, mult: +(ratio * adj * (0.9 + 0.05 * c.wins) * (boss ? 0.97 : 1) * (tierMul || 1) * (c.dojo ? 1.12 : 1) * (1 + 0.03 * Math.max(0, (c.sigs || []).length - 1) + 0.015 * (c.sigs || []).reduce((t, g) => t + ((g.ups || []).length), 0))).toFixed(3), boss };
  }
  function oppDef(o) {
    const d = R[o.idx], stats = {};
    STAT_KEYS.forEach((k) => { stats[k] = Math.max(1, Math.min(CAPS[k], +(d.stats[k] * o.mult).toFixed(1))); });
    return Object.assign({}, d, { idx: o.idx, stats });
  }
  const coinsFor = (streak) => 10 + 5 * streak;
  // ---- v0.5 signature move: effect x element x animation, unlocked at 10 wins ----
  const SIG = {
    effect: [['big', 'Big damage', '+35% damage'], ['stun', 'Stun', 'Long stun, foe can\'t act'], ['lifesteal', 'Lifesteal', 'Heals you 50% of the damage'], ['multi', 'Multi-hit', 'Several smaller hits']],
    element: [['fire', 'Fire', '#ff6a1a', '+8% damage'], ['ice', 'Ice', '#8fe6ff', '+25% stun'], ['lightning', 'Lightning', '#fff04a', 'Starts 3 frames faster'], ['shadow', 'Shadow', '#a24aff', '+40% knockback'], ['wind', 'Wind', '#9dffb0', '+20% reach']],
    anim: [['beam', 'Beam', 'Fires a huge energy blast'], ['dash', 'Dash', 'Rockets across the arena'], ['slam', 'Slam', 'Smashes down from the sky'], ['rain', 'Rain', 'Calls down a storm of hits']],
  };
  function sigMove(g) {
    const SP = Sim.SP, el = SIG.element.find((e) => e[0] === g.element), col = el ? el[2] : '#fff';
    let base;
    if (g.anim === 'beam') base = g.effect === 'multi' ? Object.assign({}, SP.barrage, { type: 'barrage', dmg: 4.2, speed: 12, size: 34 }) : Object.assign({}, SP.projectile, { type: 'projectile', dmg: 11, speed: 9.5, size: 52 });
    else if (g.anim === 'dash') base = g.effect === 'multi' ? Object.assign({}, SP.spin, { type: 'spin', dmg: 5.5, every: 9, move: 5.5, range: 220 }) : Object.assign({}, SP.dash, { type: 'dash', dmg: 18 });
    else if (g.anim === 'slam') base = Object.assign({}, SP.meteor, { type: 'meteor', dmg: g.effect === 'multi' ? 11 : 18, strike: g.effect === 'multi' ? [22, 29] : [28], radius: g.effect === 'multi' ? 95 : 78 });
    else base = Object.assign({}, SP.volley, { type: 'volley', dmg: g.effect === 'multi' ? 4.6 : 5.8, strike: g.effect === 'multi' ? [18, 23, 28, 33, 38] : [22, 30, 38] });
    const mv = Object.assign(base, { name: g.name || 'Signature Move', colour: col, sig: g.element, sigAnim: g.anim, proj: base.proj ? 'sig' : base.proj });
    if (g.effect === 'big') mv.dmg *= 1.35;
    if (g.effect === 'stun') { mv.stun = Math.round(mv.stun * 2); mv.knock *= 0.5; }
    if (g.effect === 'lifesteal') mv.sigHeal = 0.5;
    if (g.element === 'fire') mv.dmg *= 1.08;
    if (g.element === 'ice') mv.stun = Math.round(mv.stun * 1.25);
    if (g.element === 'lightning') mv.startup = Math.max(4, mv.startup - 3);
    if (g.element === 'shadow') mv.knock *= 1.4;
    if (g.element === 'wind') { if (mv.range < 1000) mv.range = Math.round(mv.range * 1.2); if (mv.radius) mv.radius = Math.round(mv.radius * 1.2); if (mv.reach) mv.reach = Math.round(mv.reach * 1.2); }
    mv.dmg = +mv.dmg.toFixed(2);
    return mv;
  }
  function sigSummary(g) { const mv = sigMove(g), hits = mv.strike ? mv.strike.length : mv.type === 'spin' ? Math.floor(mv.active / mv.every) : mv.type === 'barrage' ? 3 : 1; return { dmg: Math.round(mv.dmg * hits), hits, stun: mv.stun, heal: !!mv.sigHeal }; }
  // ---- v0.8.1 Signature Forge: up to 3 signatures, each with a trigger, a 10-point budget, riders, a shape, mastery and cosmetics ----
  const FORGE = {
    shapes: [['beam', 'Beam', 'One huge energy blast across the arena'], ['projectile', 'Projectile', 'A volley of fast shots'], ['dash', 'Dash strike', 'Rockets across the arena into the foe'], ['slam', 'Ground slam', 'Smashes down on the foe from above'],
      ['uppercut', 'Uppercut combo', 'Close-range flurry of rising hits'], ['burst', 'Area burst', 'Pulses of energy all around you'], ['trap', 'Trap', 'A delayed blast where the foe is standing, long stun'], ['counter', 'Counter stance', 'Guard up (take 40% less) and zap anyone close']],
    triggers: [['bar', 'Full bar', 'Fires when your super bar is full'], ['lowhp', 'Low HP', 'Once a round, when your HP drops low'], ['combo', '5-hit combo', 'After you land 5 hits in a row']],
    pp: [['dmg', 'Damage', '+10% damage a point'], ['spd', 'Speed', 'Starts faster, recovers faster, flies faster'], ['rng', 'Range', '+10% range and area a point'], ['hits', 'Hits', '+1 hit a point (damage spread out, +9% total)'], ['cd', 'Cooldown', 'Bar: needs 5% less a point. Low HP: fires 3% sooner. Combo: 1 hit fewer per 2 points']],
    riders: [['lifesteal', 'Lifesteal', 'Heal 35% of the damage'], ['stun', 'Stun', '+60% stun'], ['knock', 'Knockback', '+80% knockback'], ['burn', 'Burn', 'Burns for 35% more over 3 s'], ['slow', 'Slow', 'Foe walks 30% slower, recovers 20% slower for 2.5 s'], ['brk', 'Armour break', 'Foe takes 20% more for 4 s'], ['shield', 'Self-shield', 'You take 40% less for 2.5 s']],
    pairs: { 'fire+wind': ['Firestorm', '+15% damage'], 'ice+lightning': ['Superconductor', '+40% stun'], 'fire+shadow': ['Hellfire', 'Adds a burn (or doubles it)'], 'ice+wind': ['Blizzard', '+25% range and area'], 'lightning+shadow': ['Black Thunder', 'Starts 3 frames faster, +25% knockback'], 'fire+ice': ['Steam Burst', '+10% damage, +20% stun'] },
    ups: [['dmg', 'More damage', '+10% damage'], ['hits', 'Extra hits', '+1 hit (single hits: +8% damage)'], ['area', 'Bigger area', '+15% range and area']],
    trails: [['none', 'None'], ['sparks', 'Sparks'], ['smoke', 'Smoke'], ['stars', 'Stars']],
    flashes: [['colour', 'Colour flash'], ['white', 'White flash'], ['ring', 'Shock ring'], ['none', 'None']],
    colours: ['#ff6a1a', '#8fe6ff', '#fff04a', '#a24aff', '#9dffb0', '#ff5aa8', '#ffffff', '#ff3030'],
  };
  const BUDGET = 10, PP_MAX = 5, RIDER2 = 2, SLOTS = 3, SIG_NAME_MAX = 28, MULTI = { projectile: 3, slam: 1, uppercut: 3, burst: 4, trap: 1, counter: 3 };
  const TRIG_MUL = { bar: 1, lowhp: 1, combo: 0.7 };
  const ids = (a) => a.map((x) => x[0]);
  const ppUsed = (g) => ids(FORGE.pp).reduce((t, k) => t + (g.pp[k] | 0), 0) + ((g.riders || []).length > 1 ? RIDER2 : 0);
  const sigLvl = (g) => Math.min(5, 1 + Math.floor((g.xp || 0) / 4));
  const upsDue = (g) => (sigLvl(g) >= 5 ? 2 : sigLvl(g) >= 3 ? 1 : 0) - (g.ups || []).length;
  const cleanShout = (s) => String(s || '').replace(/<[^>]*>?/g, '').replace(/[^A-Za-z0-9 '\-!.?,]/g, '').replace(/\s+/g, ' ').slice(0, 18);
  // every field checked, so a hand-edited save or a remote FvF build can't break the fight
  function cleanSig(g, i) {
    g = g && typeof g === 'object' ? g : {}; const pick = (v, list, d) => (list.indexOf(v) >= 0 ? v : d), num = (v) => Math.max(0, Math.min(PP_MAX, Math.round(+v || 0)));
    const out = { name: String(g.name || '').replace(/[^A-Za-z0-9 '\-!.]/g, '').slice(0, SIG_NAME_MAX) || 'Signature', shape: pick(g.shape, ids(FORGE.shapes), 'beam'), trigger: pick(g.trigger, ids(FORGE.triggers), 'bar'),
      element: pick(g.element, ids(SIG.element), 'fire'), element2: g.element2 ? pick(g.element2, ids(SIG.element), null) : null, pp: {}, riders: [...new Set((Array.isArray(g.riders) ? g.riders : []).filter((r) => ids(FORGE.riders).indexOf(r) >= 0))].slice(0, 2),
      chain: Number.isInteger(g.chain) && g.chain >= 0 && g.chain < SLOTS && g.chain !== i ? g.chain : null, xp: Math.max(0, Math.min(999, g.xp | 0)), ups: (Array.isArray(g.ups) ? g.ups : []).filter((u) => ids(FORGE.ups).indexOf(u) >= 0).slice(0, 2),
      cos: { col: FORGE.colours.indexOf(g.cos && g.cos.col) >= 0 ? g.cos.col : null, trail: pick(g.cos && g.cos.trail, ids(FORGE.trails), 'sparks'), flash: pick(g.cos && g.cos.flash, ids(FORGE.flashes), 'colour'), shout: cleanShout(g.cos && g.cos.shout) } };
    if (out.element2 === out.element) out.element2 = null;
    ids(FORGE.pp).forEach((k) => { out.pp[k] = num(g.pp && g.pp[k]); });
    while (ppUsed(out) > BUDGET) { const k = ids(FORGE.pp).reduce((a, b) => (out.pp[a] >= out.pp[b] ? a : b)); if (!out.pp[k]) { out.riders = out.riders.slice(0, 1); break; } out.pp[k]--; }
    out.ups = out.ups.slice(0, Math.max(0, (sigLvl(out) >= 5 ? 2 : sigLvl(out) >= 3 ? 1 : 0)));
    return out;
  }
  function cleanSigs(list) { const a = (Array.isArray(list) ? list : []).slice(0, SLOTS).map(cleanSig); const seen = {}; a.forEach((g, i) => { if (seen[g.trigger]) g.trigger = ids(FORGE.triggers).find((t) => !a.some((x, j) => j !== i && x.trigger === t)) || g.trigger; seen[g.trigger] = 1; if (g.chain !== null && g.chain >= a.length) g.chain = null; }); return a; }
  const newSigDraft = (c) => { const used = (c.sigs || []).map((g) => g.trigger); return cleanSig({ name: '', shape: 'beam', trigger: ids(FORGE.triggers).find((t) => used.indexOf(t) < 0) || 'bar', element: 'fire', pp: { dmg: 4, spd: 2, rng: 2, hits: 1, cd: 1 }, riders: ['stun'], cos: { trail: 'sparks', flash: 'colour' } }); };
  // old v0.5 single signature -> a Forge signature on the full bar
  function migrateSig(o) {
    const shape = { beam: 'beam', dash: 'dash', slam: 'slam', rain: 'slam' }[o.anim] || 'beam';
    const pp = o.effect === 'big' ? { dmg: 6, spd: 2, rng: 2, hits: 0, cd: 0 } : o.effect === 'multi' ? { dmg: 3, spd: 1, rng: 2, hits: 4, cd: 0 } : { dmg: 4, spd: 2, rng: 2, hits: o.anim === 'rain' ? 2 : 0, cd: 0 };
    if (o.anim === 'rain' && o.effect !== 'multi') { pp.hits = 2; pp.rng = 0; }
    return cleanSig({ name: o.name, shape, trigger: 'bar', element: o.element, pp, riders: o.effect === 'stun' ? ['stun'] : o.effect === 'lifesteal' ? ['lifesteal'] : [], cos: { trail: 'sparks', flash: 'colour' } });
  }
  function pairOf(g) { if (!g.element2) return null; const k = [g.element, g.element2].sort().join('+'); return FORGE.pairs[k] ? [k].concat(FORGE.pairs[k]) : null; }
  function forgeMove(g, slot) {
    const SP = Sim.SP, P = g.pp, el = SIG.element.find((e) => e[0] === g.element), base = {
      beam: () => Object.assign({}, SP.projectile, { type: 'projectile', dmg: 9.5, speed: 9.5, size: 50 }),
      projectile: () => Object.assign({}, SP.barrage, { type: 'barrage', dmg: 3.5, speed: 12, size: 30 }),
      dash: () => Object.assign({}, SP.dash, { type: 'dash', dmg: 14.5 }),
      slam: () => Object.assign({}, SP.meteor, { type: 'meteor', dmg: 14.5, strike: [28], radius: 80 }),
      uppercut: () => Object.assign({}, SP.spin, { type: 'spin', dmg: 4.6, every: 9, active: 27, move: 1.6, range: 92 }),
      burst: () => Object.assign({}, SP.nova, { type: 'nova', dmg: 3.7, every: 10, active: 40, range: 140, radial: true }),
      trap: () => Object.assign({}, SP.volley, { type: 'volley', dmg: 12.5, strike: [44], radius: 70, stun: 40, startup: 12 }),
      counter: () => Object.assign({}, SP.shock, { type: 'shock', dmg: 4.4, every: 12, active: 36, range: 104 }),
    }[g.shape]();
    const ups = g.ups || [], upN = (u) => ups.filter((x) => x === u).length;
    const mv = Object.assign(base, { name: g.name || 'Signature', colour: (g.cos && g.cos.col) || (el ? el[2] : '#fff'), sig: g.element, sig2: g.element2 || null, sigAnim: g.shape, proj: base.proj ? 'sig' : base.proj, slot, rd: {}, cos: g.cos || {} });
    let dm = (1 + 0.1 * P.dmg) * TRIG_MUL[g.trigger] * Math.pow(1.1, upN('dmg'));
    // hits: multi-hit shapes gain hits and spread the damage; single-hit shapes just get +9%
    const nBase = MULTI[g.shape] || 1, extra = (P.hits | 0) + upN('hits'), n = nBase + extra;
    if (MULTI[g.shape]) {
      const tot = mv.dmg * nBase * (1 + 0.09 * P.hits) * (upN('hits') ? 1.08 : 1);
      if (g.shape === 'projectile') { mv.shots = Array.from({ length: n }, (_, i) => 1 + i * 6); mv.active = Math.max(mv.active, 2 + n * 6); }
      else if (g.shape === 'slam' || g.shape === 'trap') { const s0 = mv.strike[0]; mv.strike = Array.from({ length: n }, (_, i) => s0 + i * 7); mv.active = Math.max(mv.active, s0 + n * 7 + 2); }
      else mv.active = mv.every * n;
      mv.dmg = tot / n;
    } else dm *= (1 + 0.09 * P.hits) * (upN('hits') ? 1.08 : 1);
    mv.dmg *= dm;
    mv.startup = Math.max(4, Math.round(mv.startup - 1.2 * P.spd)); mv.recovery = Math.round(mv.recovery * (1 - 0.05 * P.spd));
    if (mv.speed) mv.speed = +(mv.speed * (1 + 0.08 * P.spd)).toFixed(2); if (mv.move) mv.move = +(mv.move * (1 + 0.06 * P.spd)).toFixed(2);
    const area = (1 + 0.1 * P.rng) * Math.pow(1.15, upN('area'));
    if (mv.range < 1000) mv.range = Math.round(mv.range * area); if (mv.radius) mv.radius = Math.round(mv.radius * area); if (mv.reach) mv.reach = Math.round(mv.reach * area); if (mv.size) mv.size = Math.round(mv.size + 4 * P.rng);
    const els = [g.element].concat(g.element2 ? [g.element2] : []);
    els.forEach((e, i) => { const k = i ? 0.5 : 1;
      if (e === 'fire') mv.dmg *= 1 + 0.08 * k; if (e === 'ice') mv.stun = Math.round(mv.stun * (1 + 0.25 * k)); if (e === 'lightning') mv.startup = Math.max(4, mv.startup - Math.round(3 * k));
      if (e === 'shadow') mv.knock *= 1 + 0.4 * k; if (e === 'wind') { const w = 1 + 0.2 * k; if (mv.range < 1000) mv.range = Math.round(mv.range * w); if (mv.radius) mv.radius = Math.round(mv.radius * w); } });
    const pr = pairOf(g);
    if (pr) { const k = pr[0];
      if (k === 'fire+wind') mv.dmg *= 1.15; if (k === 'ice+lightning') mv.stun = Math.round(mv.stun * 1.4); if (k === 'fire+shadow') mv.rd.burn = (mv.rd.burn || 0) + 0.25;
      if (k === 'ice+wind') { if (mv.range < 1000) mv.range = Math.round(mv.range * 1.25); if (mv.radius) mv.radius = Math.round(mv.radius * 1.25); }
      if (k === 'lightning+shadow') { mv.startup = Math.max(4, mv.startup - 3); mv.knock *= 1.25; } if (k === 'fire+ice') { mv.dmg *= 1.1; mv.stun = Math.round(mv.stun * 1.2); } }
    (g.riders || []).forEach((r) => { if (r === 'lifesteal') mv.sigHeal = 0.35; if (r === 'stun') mv.stun = Math.round(mv.stun * 1.6); if (r === 'knock') mv.knock *= 1.8; if (r === 'burn') mv.rd.burn = (mv.rd.burn || 0) + 0.35; if (r === 'slow') mv.rd.slow = 1; if (r === 'brk') mv.rd.brk = 1; if (r === 'shield') mv.rd.shield = 1; });
    if (g.shape === 'counter') mv.rd.shield = 1;
    if (g.trigger === 'bar') mv.need = 100 - 5 * P.cd;
    mv.dmg = +mv.dmg.toFixed(2); mv.knock = +mv.knock.toFixed(1);
    return mv;
  }
  const trigNeed = (g) => (g.trigger === 'lowhp' ? 0.3 + 0.03 * g.pp.cd : g.trigger === 'combo' ? Math.max(3, 5 - Math.floor(g.pp.cd / 2)) : 100 - 5 * g.pp.cd);
  function forgeSummary(g, slot) { const mv = forgeMove(g, slot || 0), hits = mv.strike ? mv.strike.length : mv.shots ? mv.shots.length : mv.every ? Math.max(1, Math.floor(mv.active / mv.every)) : 1;
    return { dmg: Math.round(mv.dmg * hits), hits, stun: mv.stun, used: ppUsed(g), left: BUDGET - ppUsed(g), lvl: sigLvl(g), pair: pairOf(g), need: trigNeed(g) }; }
  // all signatures -> the fighter def: the full-bar one becomes the super, the others ride their own triggers; chains link a follow-up at 50%
  function sigDefs(c) {
    const list = c.sigs || []; if (!list.length) return null;
    const mvs = list.map((g, i) => forgeMove(g, i));
    list.forEach((g, i) => { if (g.chain !== null && g.chain !== undefined && mvs[g.chain] && list.length >= 2) { const t = Object.assign({}, mvs[g.chain]); t.dmg = +(t.dmg * 0.5).toFixed(2); t.chained = true; delete t.need; mvs[i].chainMv = t; } });
    const out = { sp: null, sigs: [] };
    list.forEach((g, i) => { if (g.trigger === 'bar') out.sp = mvs[i]; else out.sigs.push({ mv: mvs[i], trig: g.trigger, need: trigNeed(g) }); });
    return out;
  }
  // ---- path choices after each win ----
  const TIERS = { easy: { n: 'Easy', mul: 0.82, coin: 0.6, d: 'Weaker opponent' }, normal: { n: 'Normal', mul: 1, coin: 1, d: 'A fair fight' },
    tough: { n: 'Tough', mul: 1.18, coin: 1.6, d: 'Stronger foe. Next perk offer is Rare or better' }, mystery: { n: 'Mystery', mul: 1, coin: 1.3, d: 'Hidden opponent and a random twist' }, boss: { n: 'BOSS', mul: 1, coin: 1, d: 'Every 10th fight. No way round it!' } };
  const TWISTS = [['giant', 'Giant: they hit and soak harder', 1.15, 1.6], ['weak', 'Off day: they are weakened', 0.85, 1.0], ['jackpot', 'Jackpot: triple coins', 1.05, 3.0], ['sharp', 'Sharp: they are faster and stronger', 1.1, 1.5]];
  const EVENTS = {
    merchant: { n: 'Travelling Merchant', icon: '🧳', d: 'Spend coins on a perk or stat point' },
    dojo: { n: 'Training Dojo', icon: '🥋', d: '+1 stat point, but your next fight is tougher' },
    shrine: { n: 'Shrine', icon: '⛩', d: 'Trade one stat for another' },
    chest: { n: 'Gamble Chest', icon: '🎁', d: 'Open it for a random reward or a curse' },
    rest: { n: 'Healer\'s Rest', icon: '🍵', d: 'A small permanent boost to your weakest stat' },
    sparring: { n: 'Sparring Partner', icon: '🤼', d: 'Learn 1 of 3 new moves' },
    oracle: { n: 'Oracle', icon: '🔮', d: 'Swap a perk you own for a fresh offer' },
  };
  function fightCard(c, tier, rnd) {
    const t = TIERS[tier]; let mul = t.mul, coin = t.coin, twist = null;
    if (tier === 'mystery') { twist = TWISTS[Math.floor(rnd() * TWISTS.length)]; mul = twist[2]; coin = twist[3]; }
    const opp = nextOpponent(c, rnd, mul);
    return { kind: 'fight', tier, opp, coinMul: coin, twist: twist && twist[1], hidden: tier === 'mystery', rareNext: tier === 'tough' };
  }
  function genPaths(c, rnd, noEvent) {
    if ((c.wins + 1) % 10 === 0) return [fightCard(c, 'boss', rnd)];
    const cards = [fightCard(c, 'easy', rnd), fightCard(c, 'normal', rnd), fightCard(c, 'tough', rnd)];
    if (rnd() < 0.25) cards[1] = fightCard(c, 'mystery', rnd);
    if (!noEvent && rnd() < 0.45) { const ks = Object.keys(EVENTS); cards[rnd() < 0.5 ? 0 : 2] = { kind: 'event', ev: ks[Math.floor(rnd() * ks.length)] }; }
    return cards;
  }
  // ---- Legacy meta progression ----
  const lpFor = (streak, retired) => Math.round(streak * 3 + Math.floor(streak / 5) * 5 + (retired ? 2 + streak * 0.3 : 0));
  const LEGACY = [
    { k: 'stat1', n: '+1 starting stat point', cost: 15 }, { k: 'stat2', n: '+2 starting stat points', cost: 30, need: 'stat1' }, { k: 'stat3', n: '+3 starting stat points', cost: 50, need: 'stat2' },
    { k: 'reroll1', n: '1 perk reroll per run', cost: 20 }, { k: 'reroll2', n: '2 perk rerolls per run', cost: 35, need: 'reroll1' }, { k: 'reroll3', n: '3 perk rerolls per run', cost: 55, need: 'reroll2' },
    { k: 'startPerk', n: 'Pick a starting perk', cost: 40 },
    { k: 'newPerks', n: 'New perks: Counterpunch + Adrenaline', cost: 30 },
    { k: 'looks', n: 'Extra looks: skull hood, visor helm, monk, glowing aura', cost: 20 },
    { k: 'necro', n: 'Legacy style: Necromancer', cost: 40 }, { k: 'warlord', n: 'Legacy style: Warlord (the boss\'s moves!)', cost: 60 },
  ];
  const startBonus = (lg) => (lg.stat3 ? 3 : lg.stat2 ? 2 : lg.stat1 ? 1 : 0);
  const rerollsOf = (lg) => (lg.reroll3 ? 3 : lg.reroll2 ? 2 : lg.reroll1 ? 1 : 0);
  window.BBChamp = { FORGE, BUDGET, PP_MAX, RIDER2, SLOTS, SIG_NAME_MAX, ppUsed, sigLvl, upsDue, cleanShout, cleanSig, cleanSigs, newSigDraft, migrateSig, pairOf, forgeMove, forgeSummary, sigDefs, trigNeed, WEAPONS, WEAPON, weaponMove, weaponDrop, weaponStatText, weaponInfo, wpOf, W_HIT, W_DMG, W_OPP, W_OPP_ID, starterWeapons, STYLE_ADJ, SIG, sigMove, sigSummary, RARITY, TIERS, EVENTS, LEGACY, genPaths, fightCard, lpFor, startBonus, rerollsOf, STYLES, BEHAVES, STAT_KEYS, LOOK, SKINS, COLOURS, HAIRS, CAPS, buildDef, lookOf, moveOffer, perkOffer, moveInfo, nextOpponent, oppDef, coinsFor, MOVES };
})();
