/* Brawl Bets v0.3 - Champion Mode rules: styles, looks, perks, move offers, opponents. Pure logic, no DOM. */
(function () {
  'use strict';
  const Sim = window.BBSim, R = Sim.ROSTER;
  const STYLES = [
    ['brawler', 'Brawler', 0], ['kicker', 'Kicker', 1], ['grappler', 'Grappler', 2], ['ninja', 'Ninja', 3], ['beast', 'Beast', 4], ['boxer', 'Boxer', 5],
    ['archer', 'Archer', 8], ['mage', 'Mage', 9], ['summoner', 'Summoner', 10], ['staff', 'Staff Fighter', 12], ['blade', 'Blade Dancer', 13], ['storm', 'Storm Witch', 14],
  ].map(([k, n, a]) => ({ k, n, a }));
  const BEHAVES = [['aggressive', 'Aggressive', 'Charges in and keeps swinging'], ['defensive', 'Defensive', 'Blocks a lot, punishes mistakes'], ['keepaway', 'Keep-away', 'Backs off and fights at range']].map(([k, n, d]) => ({ k, n, d }));
  const STAT_KEYS = ['power', 'speed', 'defence', 'hp', 'special'];
  const CAPS = { power: 20, speed: 14, defence: 14, hp: 30, special: 20 };
  const LOOK = {
    face: [['determined', 'Determined'], ['smile', 'Grinning'], ['angry', 'Fierce'], ['shades', 'Shades'], ['scar', 'Scarred']],
    hair: [['spiky', 'Spiky'], ['ponytail', 'Ponytail'], ['topknot', 'Topknot'], ['flattop', 'Flat-top'], ['mane', 'Wild mane'], ['buns', 'Buns'], ['bald', 'Bald'], ['beard', 'Beard'], ['ninja', 'Ninja mask'], ['hood', 'Hood'], ['wizard', 'Wizard hat'], ['cowboy', 'Cowboy hat'], ['witch', 'Witch hat']],
    top: [['gi', 'Gi'], ['tank', 'Vest'], ['bare', 'Bare'], ['robe', 'Robe']],
    bottom: [['trousers', 'Trousers'], ['shorts', 'Shorts'], ['boots', 'Boots']],
    weapon: [['', 'None'], ['staff', 'Staff'], ['blades', 'Twin blades'], ['bow', 'Bow'], ['wand', 'Wand'], ['scythe', 'Scythe']],
    acc: [['band', 'Headband'], ['cape', 'Cape'], ['belt', 'Belt'], ['gloves', 'Big gloves']],
  };
  const SKINS = ['#f6d3b0', '#f0b98a', '#c98a5a', '#8d5a3a', '#5a3a26', '#9be37d', '#9fc3ff'];
  const COLOURS = ['#d93030', '#ff7a1a', '#ffd23d', '#3ec46d', '#2d6fe0', '#7a3dd8', '#ff5aa8', '#f7f4ea', '#2a2a33', '#16a0a0'];
  const HAIRS = ['#1b1430', '#5a3416', '#c8742a', '#f2d36b', '#e8e8f0', '#d93030', '#3d7ef0', '#ff5aa8'];

  function lookOf(c) {
    const L = c.look, main = L.main, acc = L.accent, a = L.acc || {};
    const lk = { skin: L.skin, hair: L.hairCol, hairStyle: L.hair, face: L.face, build: 1, height: 1, glove: a.gloves ? acc : L.skin, bigGloves: !!a.gloves,
      belt: a.belt ? acc : null, band: a.band ? acc : null, bandAll: !!a.band, cape: a.cape ? acc : null, weapon: L.weapon || null };
    if (L.top === 'gi') { lk.top = main; lk.sleeve = main; } else if (L.top === 'tank') { lk.top = main; lk.sleeve = 'skin'; } else if (L.top === 'bare') { lk.top = 'skin'; lk.sleeve = 'skin'; } else { lk.top = main; lk.sleeve = main; lk.robe = main; }
    if (L.bottom === 'trousers') { lk.pants = main; lk.shin = 'pants'; lk.feet = 'skin'; } else if (L.bottom === 'shorts') { lk.pants = main; lk.shin = 'skin'; lk.feet = '#2a2a33'; } else { lk.pants = main; lk.shin = '#3a2a20'; lk.feet = '#3a2a20'; }
    if (L.top === 'bare' && L.bottom === 'trousers') lk.pants = main;
    if (['wizard', 'cowboy', 'witch', 'hood'].indexOf(L.hair) >= 0) lk.hat = acc;
    return lk;
  }
  // a champion record -> a sim fighter def (stats capped so formulas stay sane)
  function buildDef(c) {
    const base = R[STYLES.find((s) => s.k === c.style).a], stats = {};
    STAT_KEYS.forEach((k) => { stats[k] = Math.min(CAPS[k], c.stats[k]); });
    const perks = {}; (c.perks || []).forEach((p) => { perks[p] = true; });
    return { id: 'champ', idx: -1, name: c.name, title: STYLES.find((s) => s.k === c.style).n, style: base.style, magic: base.magic, behave: c.behave,
      aggr: c.behave === 'aggressive' ? 0.85 : c.behave === 'defensive' ? 0.45 : base.aggr, stats, light: base.light, heavy: base.heavy, sp: base.sp,
      extra: (c.moves || []).map(moveOf), perks, look: lookOf(c) };
  }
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
  function perkOffer(c, rnd) { return pickN(Object.keys(Sim.PERKS).filter((p) => (c.perks || []).indexOf(p) < 0), 3, rnd); }
  function pickN(arr, n, rnd) { const a = arr.slice(), out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; }
  // opponents scale with the champion's own stat budget and the streak; every 10th fight is the boss
  const STYLE_ADJ = { brawler: 0.88, beast: 0.91, boxer: 0.91, kicker: 0.97, blade: 0.96, ninja: 0.99, grappler: 1.02, archer: 1.03, mage: 1.03, summoner: 1.08, storm: 1.06, staff: 1.12 };
  const statTotal = (st) => STAT_KEYS.reduce((t, k) => t + st[k], 0);
  function nextOpponent(c, rnd) {
    const n = c.wins + 1, boss = n % 10 === 0;
    const idx = boss ? Sim.BOSS_IDX : Math.floor(rnd() * Sim.BOSS_IDX);
    const ratio = statTotal(c.stats) / statTotal(R[idx].stats);
    // per-style handicap so every style gets a similar opening fight (measured with 1,440 sims per style)
    const adj = STYLE_ADJ[c.style] || 1;
    return { idx, mult: +(ratio * adj * (0.9 + 0.05 * c.wins) * (boss ? 0.97 : 1)).toFixed(3), boss };
  }
  function oppDef(o) {
    const d = R[o.idx], stats = {};
    STAT_KEYS.forEach((k) => { stats[k] = Math.max(1, Math.min(CAPS[k], +(d.stats[k] * o.mult).toFixed(1))); });
    return Object.assign({}, d, { idx: o.idx, stats });
  }
  const coinsFor = (streak) => 10 + 5 * streak;
  window.BBChamp = { STYLES, BEHAVES, STAT_KEYS, LOOK, SKINS, COLOURS, HAIRS, CAPS, buildDef, lookOf, moveOffer, perkOffer, moveInfo, nextOpponent, oppDef, coinsFor, MOVES };
})();
