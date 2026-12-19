/* Brawl Bets v0.9.2 - Build-a-Brawler Duel: uncapped point-buy builder, 12 quirks, tiered weapon costs, UF brain/tactics, Round 3 Signature Forge, Extreme Mode (200 pts). */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' && module.exports ? require('./sim.js') : root.BBSim,
    typeof module === 'object' && module.exports ? null : root.BBChamp,
    typeof module === 'object' && module.exports ? null : root.BBUF
  );
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BBDuel = api;
})(typeof self !== 'undefined' ? self : this, function (Sim, Champ, UF) {
  'use strict';

  const START_PTS = 100;
  const EXTREME_PTS = 200;
  const SHIFT_LIMIT = 10;
  const LOSER_BONUS = 10;
  const WINS_NEEDED = 3; // Best of 5

  // Weapon tier costs (None = 0, Common = 8, Rare = 16, Legendary = 24)
  const WEAPON_COST = { '': 0, C: 8, R: 16, L: 24 };

  // 12 original silly + mechanical quirks (plus optional None for 0 pts)
  const QUIRKS = [
    { id: 'none',    icon: '⚪', name: 'No Quirk',       cost: 0,  col: '#9aa3b5', desc: 'Pure fundamentals — keep every point for stats & gear', fx: {} },
    { id: 'giant',   icon: '🦣', name: 'Giant',          cost: 14, col: '#ff9a2a', desc: '1.28× size, +28% max HP, +12% dmg, −15% walk speed', fx: { hpMul: 1.28, dmgMul: 1.12, walkMul: 0.85, scaleH: 1.28, scaleB: 1.26 } },
    { id: 'tiny',    icon: '🐭', name: 'Tiny',           cost: 12, col: '#7fdfff', desc: '0.72× size, +18% dodge chance, +15% speed, −16% max HP', fx: { hpMul: 0.84, dodgeAdd: 0.18, walkMul: 1.15, scaleH: 0.72, scaleB: 0.76 } },
    { id: 'clone',   icon: '👥', name: 'Clone Double',   cost: 16, col: '#c98bff', desc: 'A mini clone dashes in every 6s to smack your foe', fx: { clone: true } },
    { id: 'banana',  icon: '🍌', name: 'Banana Thrower', cost: 12, col: '#ffd23d', desc: 'Tosses banana peels that make your foe slip & fall (+6% speed)', fx: { banana: true, walkMul: 1.06 } },
    { id: 'glass',   icon: '💥', name: 'Glass Cannon',   cost: 12, col: '#ff4d6d', desc: '+42% damage dealt, but −24% max HP', fx: { dmgMul: 1.42, hpMul: 0.76 } },
    { id: 'tank',    icon: '🏰', name: 'Living Tank',    cost: 15, col: '#52d681', desc: '+20% max HP, −16% dmg taken, no knockback, −10% speed', fx: { hpMul: 1.20, takeMul: 0.84, noKnock: true, walkMul: 0.90 } },
    { id: 'vampire', icon: '🧛', name: 'Vampire',        cost: 12, col: '#e8204a', desc: 'Heal 24% of all damage dealt, −6% max HP', fx: { lifesteal: 0.24, hpMul: 0.94 } },
    { id: 'lucky',   icon: '🍀', name: 'Lucky Clover',   cost: 12, col: '#7dff9a', desc: '+18% crit chance & +10% lucky dodge', fx: { critAdd: 0.18, dodgeAdd: 0.10 } },
    { id: 'spring',  icon: '🦘', name: 'Bouncy Boots',   cost: 10, col: '#3dfcff', desc: 'Higher jumps, +16% speed, +60% knockback & +8% dodge', fx: { doubleJump: true, walkMul: 1.16, knockMul: 1.60, dodgeAdd: 0.08 } },
    { id: 'cactus',  icon: '🌵', name: 'Spiky Cactus',   cost: 12, col: '#8be86b', desc: 'Melee attackers take 24% of their damage back', fx: { thorns: 0.24 } },
    { id: 'party',   icon: '🎉', name: 'Party Animal',   cost: 12, col: '#ff5aa8', desc: 'Start with 50% super & charge super 35% faster', fx: { startMeter: 50, meterMul: 1.35 } },
    { id: 'berserk', icon: '🌶️', name: 'Chilli Rage',    cost: 12, col: '#ff5232', desc: '+36% damage and 18% faster recovery below 45% HP', fx: { rageDmg: 0.36, rageRec: 0.82 } },
  ];
  const QUIRK_MAP = {};
  QUIRKS.forEach((q) => { QUIRK_MAP[q.id] = q; });

  const getC = () => Champ || (typeof window !== 'undefined' && window.BBChamp);
  const getU = () => UF || (typeof window !== 'undefined' && window.BBUF);

  function weaponCost(wid) {
    const C = getC();
    if (!wid || !C || !C.WEAPON[wid]) return 0;
    return WEAPON_COST[C.WEAPON[wid].r] || 0;
  }

  function quirkCost(qid) {
    const q = QUIRK_MAP[qid];
    return q ? q.cost : 0;
  }

  function spentPoints(b) {
    const st = b && b.stats ? b.stats : {};
    let s = 0;
    ['power', 'speed', 'defence', 'hp', 'special'].forEach((k) => { s += Math.max(0, Math.floor(Number(st[k]) || 0)); });
    return s + weaponCost(b && b.weapon) + quirkCost(b && b.quirk);
  }

  // Points shifted out between rounds (capped at SHIFT_LIMIT = 10)
  function shiftUsed(prev, cur) {
    if (!prev) return 0;
    let sh = 0;
    ['power', 'speed', 'defence', 'hp', 'special'].forEach((k) => {
      const a = Math.max(0, Math.floor(Number(prev.stats && prev.stats[k]) || 0));
      const b = Math.max(0, Math.floor(Number(cur.stats && cur.stats[k]) || 0));
      if (b < a) sh += (a - b);
    });
    const pw = prev.weapon || '', cw = cur.weapon || '';
    if (pw !== cw) {
      const pwc = weaponCost(pw), cwc = weaponCost(cw);
      sh += pwc > cwc ? (pwc - cwc) : (pw ? 4 : 0);
    }
    const pq = prev.quirk || 'none', cq = cur.quirk || 'none';
    if (pq !== cq) {
      const pqc = quirkCost(pq), cqc = quirkCost(cq);
      sh += pqc > cqc ? (pqc - cqc) : (pq !== 'none' ? 4 : 0);
    }
    return sh;
  }

  function defaultBuild(nick, extreme) {
    const C = getC();
    const budget = typeof extreme === 'number' ? extreme : extreme ? EXTREME_PTS : START_PTS;
    const each = Math.max(0, Math.floor((budget - 20) / 5)); // leaves 20 pts for a weapon/quirk or extra stats
    return {
      name: (nick ? nick.slice(0, 10) + '\'s ' : '') + 'Brawler',
      style: 'brawler',
      weapon: '',
      quirk: 'none',
      stats: { power: each, speed: each, defence: each, hp: each, special: each },
      stance: 'tiger',
      pers: 'calm',
      tactic: 'counter',
      ag: 55,
      far: 45,
      risk: 50,
      rules: [],
      look: {
        skin: C ? C.SKINS[0] : '#f6d3b0',
        hairCol: C ? C.HAIRS[0] : '#1b1430',
        hair: 'spiky',
        face: 'determined',
        top: 'gi',
        bottom: 'trousers',
        weapon: '',
        main: '#d93030',
        accent: '#ffd23d',
        acc: { band: true },
      },
      sig: null,
    };
  }

  function cleanBuild(raw, budget, prev, requireSig) {
    const C = getC(), U = getU();
    raw = raw && typeof raw === 'object' ? raw : {};
    const styles = C ? C.STYLES.filter((s) => !s.legacy).map((s) => s.k) : ['brawler'];
    const pick = (v, list, d) => (list.indexOf(v) >= 0 ? v : d);
    const L0 = raw.look && typeof raw.look === 'object' ? raw.look : {};
    const acc0 = L0.acc && typeof L0.acc === 'object' ? L0.acc : {};
    const acc = {};
    if (C) C.LOOK.acc.forEach((a) => { if (acc0[a[0]]) acc[a[0]] = true; });
    const stats = {};
    ['power', 'speed', 'defence', 'hp', 'special'].forEach((k) => {
      stats[k] = Math.max(0, Math.min(budget, Math.floor(Number(raw.stats && raw.stats[k]) || 0)));
    });
    const weapon = (raw.weapon && C && C.WEAPON[raw.weapon]) ? raw.weapon : '';
    const quirk = (raw.quirk && QUIRK_MAP[raw.quirk]) ? raw.quirk : 'none';
    const ifs = U ? U.IFS.map((x) => x[0]) : [];
    const thens = U ? U.THENS.map((x) => x[0]) : [];
    const rules = (Array.isArray(raw.rules) ? raw.rules : []).slice(0, 4)
      .filter((r) => r && ifs.indexOf(r.if) >= 0 && thens.indexOf(r.then) >= 0)
      .map((r) => ({ if: r.if, then: r.then }));
    const out = {
      name: String(raw.name || '').replace(/[^\w '\-.!]/g, '').trim().slice(0, 16) || 'Brawler',
      style: pick(raw.style, styles, 'brawler'),
      weapon,
      quirk,
      stats,
      stance: U && U.STANCES[raw.stance] ? raw.stance : 'tiger',
      pers: U && U.PERS[raw.pers] ? raw.pers : 'calm',
      tactic: U && U.TACTICS[raw.tactic] ? raw.tactic : 'counter',
      ag: Math.max(0, Math.min(100, Math.round(Number(raw.ag) || 55))),
      far: Math.max(0, Math.min(100, Math.round(Number(raw.far) || 45))),
      risk: Math.max(0, Math.min(100, Math.round(Number(raw.risk) || 50))),
      rules,
      look: C ? {
        skin: pick(L0.skin, C.SKINS, C.SKINS[0]),
        hairCol: pick(L0.hairCol, C.HAIRS, C.HAIRS[0]),
        hair: pick(L0.hair, C.LOOK.hair.map((x) => x[0]), 'spiky'),
        face: pick(L0.face, C.LOOK.face.map((x) => x[0]), 'determined'),
        top: pick(L0.top, C.LOOK.top.map((x) => x[0]), 'gi'),
        bottom: pick(L0.bottom, C.LOOK.bottom.map((x) => x[0]), 'trousers'),
        weapon: pick(L0.weapon || '', C.LOOK.weapon.map((x) => x[0]), ''),
        main: pick(L0.main, C.COLOURS, C.COLOURS[0]),
        accent: pick(L0.accent, C.COLOURS, C.COLOURS[2]),
        acc,
      } : L0,
      sig: raw.sig && C ? C.cleanSig(raw.sig, 0) : null,
    };
    if (requireSig && !out.sig && C) {
      out.sig = C.cleanSig({ name: out.name.split(' ')[0] + ' Blast', shape: 'beam', trigger: 'bar', element: 'fire', pp: { dmg: 4, spd: 2, rng: 2, hits: 1, cd: 1 }, riders: ['stun'], cos: { trail: 'sparks', flash: 'colour' } }, 0);
    }
    return out;
  }

  // v0.9.3 Match Settings (Duel only). time = 0 means Off (KO only); shift = -1 means unlimited.
  const SETTINGS_DEF = { start: null, perRound: 10, time: 0, bestOf: 5, shift: 10, sigRound: 3 };
  const START_PRESETS = [50, 100, 150, 200, 300], PER_PRESETS = [0, 5, 10, 15, 20], TIME_PRESETS = [0, 30, 60, 90, 120], BO_PRESETS = [1, 3, 5, 7], SHIFT_PRESETS = [0, 5, 10, 20, -1];
  function cleanSettings(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const num = (v) => (v === null || v === undefined || v === '' ? null : Math.round(Number(v)));
    const one = (v, list, d) => (list.indexOf(v) >= 0 ? v : d);
    let start = num(raw.start);
    if (start !== null && !(start >= 10 && start <= 500)) start = null;
    const bestOf = one(num(raw.bestOf), BO_PRESETS, 5);
    let sigRound = num(raw.sigRound);
    if (sigRound === null || !(sigRound >= 1)) sigRound = 3;
    sigRound = Math.max(1, Math.min(bestOf, sigRound));
    return { start, perRound: one(num(raw.perRound), PER_PRESETS, 10), time: one(num(raw.time), TIME_PRESETS, 0), bestOf,
      shift: one(num(raw.shift), SHIFT_PRESETS, 10), sigRound };
  }
  const startPoints = (st, extreme) => (st && st.start !== null && st.start !== undefined ? st.start : extreme ? EXTREME_PTS : START_PTS);
  const winsNeeded = (st) => Math.ceil(((st && st.bestOf) || 5) / 2);
  function settingsSummary(st, extreme) {
    st = cleanSettings(st);
    return [startPoints(st, extreme) + ' start pts' + (extreme ? ' ⚡' : ''), 'Best of ' + st.bestOf, st.time ? st.time + 's rounds' : 'KO only',
      '+' + st.perRound + ' winner / +' + st.perRound * 2 + ' loser per round', 'Shift ' + (st.shift < 0 ? 'unlimited' : '≤' + st.shift), '🌟 from R' + st.sigRound].join(' · ');
  }

  function validateBuild(b, budget, prev, requireSig, shiftLimit) {
    const lim = shiftLimit === undefined || shiftLimit === null ? SHIFT_LIMIT : shiftLimit;
    const sp = spentPoints(b);
    if (sp > budget) return { ok: false, msg: 'Over budget by ' + (sp - budget) + ' pts' };
    if (prev) {
      const sh = shiftUsed(prev, b);
      if (lim >= 0 && sh > lim) return { ok: false, msg: 'Shift limit exceeded (' + sh + '/' + lim + ')' };
    }
    if (requireSig && (!b.sig || !String(b.sig.name || '').trim())) {
      return { ok: false, msg: 'Forge your signature move to ready up (🌟 Sig tab)!' };
    }
    return { ok: true, spent: sp, left: budget - sp, shift: prev ? shiftUsed(prev, b) : 0 };
  }

  function buildDuelDef(raw, nick, extreme, oppTend) {
    const C = getC(), U = getU();
    const b = cleanBuild(raw, extreme ? EXTREME_PTS + 60 : START_PTS + 60, null, false);
    const stObj = C.STYLES.find((s) => s.k === b.style) || C.STYLES[0];
    const base = Sim.ROSTER[stObj.a];
    const W = b.weapon && C.WEAPON[b.weapon];
    const Q = QUIRK_MAP[b.quirk] || QUIRK_MAP.none;
    const uf = U.ufBlock(b, b.tactic, oppTend || null);
    const P = U.PERS[b.pers] || U.PERS.calm;
    const stats = {};
    C.STAT_KEYS.forEach((k) => {
      // Weapon stat bonus scales gently (+2 per weapon stat point in Duel, +4 in Extreme)
      const wb = W && W.st[k] ? W.st[k] * (extreme ? 4 : 2) : 0;
      stats[k] = Math.max(0, (b.stats[k] || 0) + wb);
    });
    const look = C.lookOf(b);
    if (Q.fx.scaleH) look.height = (look.height || 1) * Q.fx.scaleH;
    if (Q.fx.scaleB) look.build = (look.build || 1) * Q.fx.scaleB;
    if (extreme && !look.aura) look.aura = look.accent || '#ffd23d';
    const sg = b.sig ? C.sigDefs({ sigs: [b.sig] }) : null;
    return {
      id: 'duel',
      idx: -1,
      duel: true,
      extreme: !!extreme,
      name: b.name,
      title: (nick ? nick + ' · ' : '') + stObj.n,
      style: base.style,
      magic: base.magic,
      behave: uf.far > 0.62 ? 'keepaway' : uf.ag > 0.75 ? 'aggressive' : uf.ag < 0.45 ? 'defensive' : 'balanced',
      aggr: uf.ag,
      stats,
      light: base.light,
      heavy: base.heavy,
      sp: (sg && sg.sp) || base.sp,
      sigs: sg && sg.sigs && sg.sigs.length ? sg.sigs : undefined,
      extra: (base.extra || []).concat(W ? [C.weaponMove(W)] : []),
      perks: {},
      wp: W ? C.wpOf(W) : undefined,
      quirk: Q.id,
      quirkFx: Object.assign({}, Q.fx),
      look,
      uf,
      winPose: P.pose,
      taunts: P.taunts,
    };
  }

  return {
    START_PTS, EXTREME_PTS, SHIFT_LIMIT, LOSER_BONUS, WINS_NEEDED,
    SETTINGS_DEF, START_PRESETS, PER_PRESETS, TIME_PRESETS, BO_PRESETS, SHIFT_PRESETS, cleanSettings, startPoints, winsNeeded, settingsSummary,
    WEAPON_COST, QUIRKS, QUIRK_MAP,
    weaponCost, quirkCost, spentPoints, shiftUsed,
    defaultBuild, cleanBuild, validateBuild, buildDuelDef,
  };
});
