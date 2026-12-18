/* Brawl Bets v0.9.0 - PvP Draft Tournament: fighter & relic generation, team-wide relic buffs, Extreme Mode stats. */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' && module.exports ? require('./sim.js') : root.BBSim,
    typeof module === 'object' && module.exports ? null : root.BBChamp
  );
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BBDraft = api;
})(typeof self !== 'undefined' ? self : this, function (Sim, Champ) {
  'use strict';

  const TEAM_SIZE = 5;
  const RELIC_COUNT = 3; // 5 fighters + 3 relics = 8 snappy phone picks (~35s total) with clean HUD readability
  const TOTAL_STEPS = TEAM_SIZE + RELIC_COUNT;
  const EXTREME_MIN = 55, EXTREME_MAX = 99, EXTREME_CAP = 120;

  // 14 original team-wide relics (clear icon, colour accent, one-line description, deterministic sim effect)
  const RELICS = [
    { id: 'titan_heart',     icon: '❤️', name: 'Titan Heart',       col: '#ff4d6d', desc: '+18% max HP for your whole squad',           fx: { hpMul: 1.18 } },
    { id: 'fury_fang',       icon: '⚔️', name: 'Fury Fang',         col: '#ff7a1a', desc: '+15% damage dealt by all attacks',           fx: { dmgMul: 1.15 } },
    { id: 'iron_bastion',    icon: '🛡️', name: 'Iron Bastion',      col: '#52d681', desc: 'Take 14% less damage from every hit',        fx: { takeMul: 0.86 } },
    { id: 'storm_core',      icon: '⚡', name: 'Storm Core',        col: '#3dfcff', desc: 'Super & mana bar charges 40% faster',        fx: { meterMul: 1.40 } },
    { id: 'blood_chalice',   icon: '🩸', name: 'Blood Chalice',     col: '#e8204a', desc: 'Heal 12% of all damage dealt',               fx: { lifesteal: 0.12 } },
    { id: 'eagle_eye',       icon: '🎯', name: 'Eagle Eye',         col: '#ffd23d', desc: '+15% critical hit chance (1.6x dmg)',        fx: { critAdd: 0.15 } },
    { id: 'gale_boots',      icon: '💨', name: 'Gale Boots',        col: '#7fdfff', desc: '+20% walk speed & +8% lucky dodge',          fx: { walkMul: 1.20, dodgeAdd: 0.08 } },
    { id: 'berserk_totem',   icon: '🔥', name: 'Berserk Totem',     col: '#ff5232', desc: '+28% damage while below 40% HP',             fx: { rageDmg: 0.28 } },
    { id: 'thorn_crown',     icon: '🌵', name: 'Thorn Crown',       col: '#7dff9a', desc: 'Melee attackers take 18% damage back',       fx: { thorns: 0.18 } },
    { id: 'thunder_orb',     icon: '🌩️', name: 'Thunder Orb',       col: '#a98bff', desc: '20% of hits zap for bonus lightning dmg',    fx: { chainChance: 0.20 } },
    { id: 'focus_bell',      icon: '🔔', name: 'Focus Bell',        col: '#ffd966', desc: 'Every fighter enters with 50% super meter',  fx: { startMeter: 50 } },
    { id: 'crusher_gloves',  icon: '🥊', name: 'Crusher Gloves',    col: '#ff8f3d', desc: 'Heavy & special attacks deal +22% damage',   fx: { bigMul: 1.22 } },
    { id: 'quicksilver',     icon: '⏱️', name: 'Quicksilver Charm', col: '#9fe8ff', desc: 'Recover 20% faster after attacks',           fx: { recMul: 0.80 } },
    { id: 'phoenix_feather', icon: '🪶', name: 'Phoenix Feather',   col: '#ffb84d', desc: 'Regenerate 1.5% max HP every second',        fx: { regen: 0.015 } },
  ];
  const RELIC_MAP = {};
  RELICS.forEach((r) => { RELIC_MAP[r.id] = r; });

  const FIRST_NAMES = [
    'Blaze', 'Turbo', 'Vortex', 'Krag', 'Nova', 'Zappy', 'Rocco', 'Mochi', 'Spike', 'Fury',
    'Biff', 'Tango', 'Koda', 'Jinx', 'Sable', 'Dash', 'Cinder', 'Crank', 'Milo', 'Rumble',
    'Vex', 'Bongo', 'Grit', 'Zuzu', 'Kip', 'Rexx', 'Bolt', 'Sarge', 'Pebble', 'Fizz',
    'Bram', 'Nyx', 'Chomp', 'Yuki', 'Toby', 'Babs',
  ];
  const LAST_NAMES = [
    'McKick', 'Knuckles', 'Vance', 'Smash', 'Fury', 'Storm', 'Crunch', 'Fang', 'Blitz', 'Boom',
    'Slam', 'Whirl', 'Sparks', 'Brawler', 'Kickz', 'Torque', 'Hammer', 'Flash', 'Rumble', 'Drift',
    'Tornado', 'Stomp', 'Rocket', 'Quake', 'Jolt', 'Snap', 'Claw', 'Zinger', 'Bash', 'Dash',
  ];

  const pick = (arr, r) => arr[Math.floor(r() * arr.length)];

  function getChamp() {
    if (Champ) return Champ;
    if (typeof window !== 'undefined' && window.BBChamp) return window.BBChamp;
    return null;
  }

  function rollWeapon(C, r, extreme) {
    const x = r();
    const tier = extreme
      ? (x < 0.25 ? 'C' : x < 0.65 ? 'R' : 'L')
      : (x < 0.55 ? 'C' : x < 0.85 ? 'R' : 'L');
    const pool = C.WEAPONS.filter((w) => w.r === tier);
    return pick(pool.length ? pool : C.WEAPONS, r);
  }

  function rollStats(r, extreme) {
    const keys = ['power', 'speed', 'defence', 'hp', 'special'];
    const st = {};
    if (extreme) {
      // Insane max stats: 55..99 per stat, with at least one stat guaranteed 85..99
      const peak = Math.floor(r() * keys.length);
      keys.forEach((k, i) => {
        st[k] = i === peak
          ? 85 + Math.floor(r() * (EXTREME_MAX - 85 + 1))
          : EXTREME_MIN + Math.floor(r() * (EXTREME_MAX - EXTREME_MIN + 1));
      });
      return st;
    }
    // Normal mode: balanced Champion-style spread (3..9 per stat, total ~26..32)
    keys.forEach((k) => { st[k] = 3; });
    let pts = 11 + Math.floor(r() * 7); // total 26..32
    let guard = 0;
    while (pts > 0 && guard++ < 200) {
      const k = keys[Math.floor(r() * keys.length)];
      if (st[k] < 9) { st[k]++; pts--; }
    }
    return st;
  }

  function rollLook(C, r, extreme) {
    const L = C.LOOK;
    const hairPool = L.hair.filter((h) => !h[2]);
    const main = pick(C.COLOURS, r);
    let accent = pick(C.COLOURS, r);
    if (accent === main) accent = C.COLOURS[(C.COLOURS.indexOf(main) + 3) % C.COLOURS.length];
    const acc = {};
    if (r() < 0.45) acc.band = true;
    if (r() < 0.30) acc.cape = true;
    if (r() < 0.50) acc.belt = true;
    if (r() < 0.40) acc.gloves = true;
    if (r() < 0.15) acc.patch = true;
    if (extreme || r() < 0.18) acc.aura = true;
    return {
      skin: pick(C.SKINS, r),
      hairCol: pick(C.HAIRS, r),
      hair: pick(hairPool, r)[0],
      face: pick(L.face, r)[0],
      top: pick(L.top, r)[0],
      bottom: pick(L.bottom, r)[0],
      weapon: '',
      main,
      accent,
      acc,
    };
  }

  function genFighterOffer(seed, extreme) {
    const C = getChamp();
    if (!C) throw new Error('BBChamp required for genFighterOffer');
    const r = Sim.makeRng(seed >>> 0);
    const styles = C.STYLES.filter((s) => !s.legacy);
    const behaves = C.BEHAVES;
    const usedStyles = new Set();
    const usedNames = new Set();
    const out = [];
    for (let i = 0; i < 3; i++) {
      let stObj = pick(styles, r), guard = 0;
      while (usedStyles.has(stObj.k) && guard++ < 40) stObj = pick(styles, r);
      usedStyles.add(stObj.k);
      let name = pick(FIRST_NAMES, r) + ' ' + pick(LAST_NAMES, r);
      guard = 0;
      while (usedNames.has(name) && guard++ < 40) name = pick(FIRST_NAMES, r) + ' ' + pick(LAST_NAMES, r);
      usedNames.add(name);
      const wpn = rollWeapon(C, r, !!extreme);
      const behave = pick(behaves, r).k;
      const stats = rollStats(r, !!extreme);
      const look = rollLook(C, r, !!extreme);
      out.push({
        name,
        style: stObj.k,
        styleName: stObj.n,
        behave,
        weapon: wpn.id,
        stats,
        look,
        extreme: !!extreme,
      });
    }
    return out;
  }

  function genRelicOffer(seed, pickedIds) {
    const r = Sim.makeRng(seed >>> 0);
    const picked = new Set(pickedIds || []);
    const pool = RELICS.filter((x) => !picked.has(x.id));
    const copy = pool.slice();
    const out = [];
    for (let i = 0; i < 3 && copy.length; i++) {
      const idx = Math.floor(r() * copy.length);
      out.push(copy.splice(idx, 1)[0]);
    }
    return out;
  }

  function aggregateRelics(relicIds) {
    const agg = {
      hpMul: 1, dmgMul: 1, takeMul: 1, meterMul: 1, lifesteal: 0,
      critAdd: 0, walkMul: 1, dodgeAdd: 0, rageDmg: 0, thorns: 0,
      chainChance: 0, startMeter: 0, bigMul: 1, recMul: 1, regen: 0,
    };
    (relicIds || []).forEach((id) => {
      const rel = RELIC_MAP[id];
      if (!rel || !rel.fx) return;
      const f = rel.fx;
      if (f.hpMul) agg.hpMul *= f.hpMul;
      if (f.dmgMul) agg.dmgMul *= f.dmgMul;
      if (f.takeMul) agg.takeMul *= f.takeMul;
      if (f.meterMul) agg.meterMul *= f.meterMul;
      if (f.lifesteal) agg.lifesteal += f.lifesteal;
      if (f.critAdd) agg.critAdd += f.critAdd;
      if (f.walkMul) agg.walkMul *= f.walkMul;
      if (f.dodgeAdd) agg.dodgeAdd += f.dodgeAdd;
      if (f.rageDmg) agg.rageDmg += f.rageDmg;
      if (f.thorns) agg.thorns += f.thorns;
      if (f.chainChance) agg.chainChance = Math.min(0.6, agg.chainChance + f.chainChance);
      if (f.startMeter) agg.startMeter = Math.min(100, agg.startMeter + f.startMeter);
      if (f.bigMul) agg.bigMul *= f.bigMul;
      if (f.recMul) agg.recMul *= f.recMul;
      if (f.regen) agg.regen += f.regen;
    });
    return agg;
  }

  function buildDraftDef(spec, relicIds, nick) {
    const C = getChamp();
    if (!C) throw new Error('BBChamp required for buildDraftDef');
    const d = C.buildDef(spec);
    if (spec.extreme) {
      const W = spec.weapon && C.WEAPON[spec.weapon];
      d.stats = {};
      C.STAT_KEYS.forEach((k) => {
        d.stats[k] = Math.min(EXTREME_CAP, spec.stats[k] + (W && W.st[k] ? W.st[k] * 4 : 0));
      });
      d.extreme = true;
    }
    d.relicFx = aggregateRelics(relicIds);
    d.relicIds = (relicIds || []).slice();
    d.draftOwner = nick || 'Player';
    d.title = (nick ? nick + ' · ' : '') + (spec.styleName || d.title);
    return d;
  }

  // Reconstruct a player's full 5-fighter team + 3 relics deterministically from server offerSeeds + choices
  function reconstructSide(side, extreme) {
    const fighters = [];
    const relics = [];
    for (let i = 0; i < TEAM_SIZE; i++) {
      const offer = genFighterOffer(side.offerSeeds[i], extreme);
      const ch = side.fighterChoices[i];
      const spec = offer[ch >= 0 && ch < offer.length ? ch : 0];
      fighters.push(spec);
    }
    for (let i = 0; i < RELIC_COUNT; i++) {
      const offer = genRelicOffer(side.offerSeeds[TEAM_SIZE + i], relics);
      const ch = side.relicChoices[i];
      const rel = offer[ch >= 0 && ch < offer.length ? ch : 0];
      if (rel) relics.push(rel.id);
    }
    const defs = fighters.map((sp) => buildDraftDef(sp, relics, side.nick));
    return { pid: side.pid, nick: side.nick, specs: fighters, relics, defs };
  }

  return {
    TEAM_SIZE, RELIC_COUNT, TOTAL_STEPS, EXTREME_MIN, EXTREME_MAX, EXTREME_CAP,
    RELICS, RELIC_MAP,
    genFighterOffer, genRelicOffer, aggregateRelics, buildDraftDef, reconstructSide,
  };
});
