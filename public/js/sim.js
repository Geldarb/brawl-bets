/* Brawl Bets - deterministic fight simulation (shared by the game and the headless tests).
   The result is never decided in advance: every tick both AIs make decisions using a seeded RNG
   that is generated fresh for each match. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BBSim = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FPS = 60, ROUND_TICKS = 30 * FPS, WALL_L = 70, WALL_R = 730, MIN_GAP = 54;
  const INTRO_T = 120, ROUND_END_T = 170, MAX_ROUNDS = 7;

  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const L = (o) => Object.assign({ startup: 6, active: 3, recovery: 10, dmg: 5, stun: 15, knock: 5, range: 72 }, o);
  const H = (o) => Object.assign({ startup: 12, active: 4, recovery: 19, dmg: 10, stun: 22, knock: 14, range: 88 }, o);
  const SP = {
    projectile: { startup: 16, active: 2, recovery: 24, dmg: 12, speed: 7.5, range: 9999, stun: 22, knock: 12 },
    spin:       { startup: 8, active: 33, recovery: 18, dmg: 5, every: 11, range: 84, move: 2.6, stun: 14, knock: 5 },
    grab:       { startup: 6, active: 4, recovery: 18, dmg: 21, range: 74, throwT: 52, unblockable: true, stun: 0, knock: 0 },
    teleport:   { startup: 20, active: 5, recovery: 18, dmg: 14, range: 9999, reach: 86, stun: 24, knock: 16 },
    shock:      { startup: 10, active: 36, recovery: 20, dmg: 5.5, every: 12, range: 104, stun: 14, knock: 6 },
    dash:       { startup: 10, active: 30, recovery: 22, dmg: 15, range: 340, move: 9, reach: 74, stun: 24, knock: 18 },
    flip:       { startup: 4, active: 16, recovery: 26, dmg: 16, range: 86, stun: 26, knock: 16 },
    flame:      { startup: 14, active: 30, recovery: 20, dmg: 5, every: 10, range: 158, stun: 14, knock: 4 },
  };
  const S = (type, name, colour) => Object.assign({ type, name, colour }, SP[type]);

  // Original characters (parody archetypes, original names and looks).
  const ROSTER = [
    { id: 'hiro', name: 'Hiro Kaze', title: 'Wandering Karate Master', blurb: 'Balanced karate wanderer who hurls a blazing Ki Orb.',
      stats: { power: 7, speed: 6, defence: 6, hp: 7, special: 7 }, aggr: 0.62,
      light: L({ name: 'Straight Jab', anim: 'punch' }), heavy: H({ name: 'Roundhouse', anim: 'kick' }),
      sp: S('projectile', 'Ki Orb', '#4fd2ff'),
      look: { skin: '#f2c48d', hair: '#2a1a0e', hairStyle: 'spiky', top: '#f7f4ea', sleeve: '#f7f4ea', pants: '#f7f4ea', shin: 'pants', feet: 'skin', glove: '#d93030', belt: '#1d1d1d', band: '#d93030', build: 1, height: 1 } },
    { id: 'lin', name: 'Lin Feng', title: 'Lightning-Legged Kicker', blurb: 'Speedy kicker whose Whirlwind Heel spins like a top.',
      stats: { power: 5, speed: 9, defence: 4, hp: 5, special: 6 }, aggr: 0.7,
      light: L({ name: 'Snap Kick', anim: 'kick', range: 76, dmg: 4.5 }), heavy: H({ name: 'Axe Heel', anim: 'highkick', range: 92 }),
      sp: S('spin', 'Whirlwind Heel', '#ffd84f'),
      look: { skin: '#f6cfa0', hair: '#1b1430', hairStyle: 'buns', top: '#2d6fe0', sleeve: 'skin', pants: '#2d6fe0', shin: '#ffffff', feet: '#ffffff', glove: '#f6cfa0', belt: '#ffd84f', band: '#ffffff', build: 0.9, height: 0.95 } },
    { id: 'borya', name: 'Borya Bearhug', title: 'Mountain Grappler', blurb: 'Huge, slow wrestler. If he grabs you, the Avalanche Slam hurts.',
      stats: { power: 8, speed: 3, defence: 6, hp: 7, special: 5 }, aggr: 0.55,
      light: L({ name: 'Bear Paw', anim: 'chop', dmg: 6, range: 76 }), heavy: H({ name: 'Big Boot', anim: 'kick', dmg: 12, range: 90 }),
      sp: S('grab', 'Avalanche Slam', '#ff7b3a'),
      look: { skin: '#f0b98a', hair: '#7a2e12', hairStyle: 'beard', top: 'skin', sleeve: 'skin', pants: '#cc2a2a', shin: 'skin', feet: '#3a2a20', glove: '#f0b98a', belt: '#ffcf3a', band: null, build: 1.35, height: 1.12 } },
    { id: 'vex', name: 'Vex Shadowstep', title: 'Smoke Ninja', blurb: 'Tricky ninja who vanishes in smoke and strikes from behind.',
      stats: { power: 7, speed: 8, defence: 5, hp: 5, special: 7 }, aggr: 0.66,
      light: L({ name: 'Knife Hand', anim: 'chop' }), heavy: H({ name: 'Crescent Kick', anim: 'highkick' }),
      sp: S('teleport', 'Smoke Step', '#b27cff'),
      look: { skin: '#e9b98c', hair: '#1c1c28', hairStyle: 'ninja', top: '#2a2a3c', sleeve: '#2a2a3c', pants: '#2a2a3c', shin: '#2a2a3c', feet: '#1c1c28', glove: '#2a2a3c', belt: '#9b5cff', band: '#9b5cff', build: 0.92, height: 1 } },
    { id: 'gnarl', name: 'Gnarl', title: 'Jungle Storm Beast', blurb: 'Wild green beast that crackles with Thunder Hide.',
      stats: { power: 7, speed: 7, defence: 6, hp: 7, special: 7 }, aggr: 0.72,
      light: L({ name: 'Claw Swipe', anim: 'chop', range: 74 }), heavy: H({ name: 'Head Butt', anim: 'uppercut', range: 80, dmg: 11 }),
      sp: S('shock', 'Thunder Hide', '#fff04a'),
      look: { skin: '#58c24a', hair: '#ff8a1e', hairStyle: 'mane', top: 'skin', sleeve: 'skin', pants: '#8a5a2b', shin: 'skin', feet: 'skin', glove: '#58c24a', belt: null, band: null, build: 1.12, height: 1.02 } },
    { id: 'knuckles', name: 'Knuckles McGraw', title: 'Heavyweight Brawler', blurb: 'Hard-hitting boxer who charges in with the Freight Train.',
      stats: { power: 8, speed: 6, defence: 6, hp: 7, special: 6 }, aggr: 0.75,
      light: L({ name: 'Quick Jab', anim: 'punch', startup: 5 }), heavy: H({ name: 'Uppercut', anim: 'uppercut', dmg: 11, range: 80 }),
      sp: S('dash', 'Freight Train', '#ff4a4a'),
      look: { skin: '#8d5a3b', hair: '#1a1210', hairStyle: 'bald', top: 'skin', sleeve: 'skin', pants: '#2a4fd6', shin: 'skin', feet: '#f2f2f2', glove: '#e02626', belt: '#ffffff', band: null, build: 1.18, height: 1.03, bigGloves: true } },
    { id: 'flint', name: 'Major Flint', title: 'Army Drill Sergeant', blurb: 'Disciplined soldier with a sky-high Crescent Flip.',
      stats: { power: 6, speed: 5, defence: 7, hp: 8, special: 6 }, aggr: 0.5,
      light: L({ name: 'Drill Punch', anim: 'punch' }), heavy: H({ name: 'Sweep Kick', anim: 'sweep', range: 94 }),
      sp: S('flip', 'Crescent Flip', '#7dff9a'),
      look: { skin: '#f0c08e', hair: '#f1d24a', hairStyle: 'flattop', top: '#6b7d3a', sleeve: 'skin', pants: '#4f5f2a', shin: '#4f5f2a', feet: '#2b2b2b', glove: '#f0c08e', belt: '#2b2b2b', band: null, build: 1.08, height: 1.05 } },
    { id: 'guru', name: 'Guru Noodle', title: 'Stretchy Fire Mystic', blurb: 'Long-limbed mystic who keeps you away with Dragon Breath.',
      stats: { power: 5, speed: 5, defence: 6, hp: 5, special: 9 }, aggr: 0.5,
      light: L({ name: 'Long Jab', anim: 'punch', range: 88, startup: 8 }), heavy: H({ name: 'Reach Kick', anim: 'kick', range: 104, startup: 14 }),
      sp: S('flame', 'Dragon Breath', '#ff9a2a'),
      look: { skin: '#b9783f', hair: '#222', hairStyle: 'monk', top: 'skin', sleeve: 'skin', pants: '#ff9f1c', shin: 'skin', feet: 'skin', glove: '#b9783f', belt: '#e8e2d0', band: null, build: 0.82, height: 1.06, stretchy: true } },
  ];

  const maxHpOf = (d) => 70 + d.stats.hp * 8;
  const frameScale = (d) => 1.25 - d.stats.speed * 0.05;

  function newFighter(idx, side) {
    const def = ROSTER[idx];
    return { idx, def, side, x: side === 0 ? 300 : 500, y: 0, vx: 0, face: side === 0 ? 1 : -1,
      hp: maxHpOf(def), maxHp: maxHpOf(def), meter: 0, state: 'idle', phase: '', t: 0, pd: [0, 0, 0], move: null, kind: '',
      hitDone: false, think: 20, walkDir: 1, blockT: 0, invuln: 0, alpha: 1, wins: 0, atkId: 0, seenAtk: -1, walked: 0,
      walkSpd: 1.6 + def.stats.speed * 0.22, dmgDealt: 0 };
  }

  function createMatch(i, j, seed, opts) {
    opts = opts || {};
    const m = { ids: [i, j], seed: seed >>> 0, rng: makeRng(seed), headless: !!opts.headless, events: [],
      f: [newFighter(i, 0), newFighter(j, 1)], projectiles: [], round: 1, clock: 0, phase: 'intro', phaseT: 0,
      tick: 0, atkCounter: 0, winner: -1, roundLog: [] };
    m.phaseT = m.headless ? 0 : INTRO_T;
    emit(m, { type: 'round', round: 1 });
    return m;
  }

  function emit(m, e) { if (!m.headless) m.events.push(e); }

  function resetRound(m) {
    for (const f of m.f) {
      Object.assign(f, { x: f.side === 0 ? 300 : 500, y: 0, vx: 0, face: f.side === 0 ? 1 : -1, hp: f.maxHp, meter: 0,
        state: 'idle', phase: '', t: 0, move: null, kind: '', hitDone: false, think: 20, blockT: 0, invuln: 0, alpha: 1, seenAtk: -1 });
    }
    m.projectiles.length = 0; m.clock = 0;
  }

  const actionable = (f) => f.state === 'idle' || f.state === 'walk' || f.state === 'block';

  function pick(r, weights) {
    let tot = 0; for (const w of weights) tot += w[1];
    let x = r() * tot;
    for (const w of weights) { x -= w[1]; if (x <= 0) return w[0]; }
    return weights[weights.length - 1][0];
  }

  function threatens(o, f, d) {
    if (o.state !== 'attack' || o.phase !== 'startup') return false;
    const mv = o.move; const reach = mv.reach || mv.range;
    return reach > 1000 || d < reach + 30;
  }

  function startAttack(m, f, kind) {
    const mv = kind === 'special' ? f.def.sp : f.def[kind];
    const fs = frameScale(f.def);
    f.state = 'attack'; f.kind = kind; f.move = mv; f.phase = 'startup'; f.t = 0; f.hitDone = false;
    f.pd = [Math.max(3, Math.round(mv.startup * fs)), mv.active, Math.max(6, Math.round(mv.recovery * fs))];
    f.atkId = ++m.atkCounter;
    if (kind === 'special') { f.meter = 0; emit(m, { type: 'special', who: f.side, name: mv.name }); }
  }

  function ai(m, f, o) {
    if (!actionable(f)) return;
    const r = m.rng, d = Math.abs(o.x - f.x), st = f.def.stats;
    if (threatens(o, f, d) && o.atkId !== f.seenAtk) {
      f.seenAtk = o.atkId;
      if (r() < 0.1 + st.defence * 0.055) { f.state = 'block'; f.blockT = 14 + Math.floor(r() * 12); return; }
    }
    if (f.state === 'block') { if (--f.blockT > 0) return; f.state = 'idle'; }
    if (--f.think > 0) return;
    f.think = Math.round((16 - st.speed) * 0.9 + r() * 10);
    const sp = f.def.sp, lr = f.def.light.range, hr = f.def.heavy.range, ag = f.def.aggr;
    if (f.meter >= 100 && d <= sp.range && r() < 0.6) return startAttack(m, f, 'special');
    let act;
    if (d <= lr + 4) act = pick(r, [['light', 3 * ag], ['heavy', 2.2 * ag], ['block', 0.16 * st.defence], ['back', 0.7], ['wait', 0.5]]);
    else if (d <= hr + 4) act = pick(r, [['heavy', 2 * ag], ['in', 1.8], ['wait', 0.7], ['back', 0.35]]);
    else act = pick(r, [['in', 3 * ag + 1], ['wait', 0.7], ['back', 0.35]]);
    if (act === 'light' || act === 'heavy') startAttack(m, f, act);
    else if (act === 'block') { f.state = 'block'; f.blockT = 10 + Math.floor(r() * 14); }
    else if (act === 'in' || act === 'back') { f.state = 'walk'; f.walkDir = act === 'in' ? 1 : -1; }
    else f.state = 'idle';
  }

  function advance(m, f, o) {
    if (f.invuln > 0) f.invuln--;
    switch (f.state) {
      case 'walk': {
        if (f.walkDir > 0 && Math.abs(o.x - f.x) <= MIN_GAP + 2) { f.state = 'idle'; break; } // already touching: stop, don't shove
        const dx = f.face * f.walkDir * f.walkSpd * (f.walkDir < 0 ? 0.75 : 1);
        f.x += dx; f.walked += Math.abs(dx);
        break;
      }
      case 'hit': case 'blockstun': if (--f.t <= 0) { f.state = 'idle'; f.think = 4; } break;
      case 'down': if (--f.t <= 0) { f.state = 'idle'; f.invuln = 12; f.think = 6; } break;
      case 'attack': advanceAttack(m, f, o); break;
    }
  }

  function advanceAttack(m, f, o) {
    const mv = f.move, type = f.kind === 'special' ? mv.type : '';
    f.t++;
    if (f.phase === 'startup') {
      if (type === 'teleport') { f.invuln = 2; f.alpha = Math.max(0, 1 - f.t / f.pd[0]); }
      if (f.t >= f.pd[0]) {
        f.phase = 'active'; f.t = 0;
        if (type === 'projectile') {
          m.projectiles.push({ owner: f.side, x: f.x + f.face * 50, y: 104, dir: f.face, speed: mv.speed, mv, life: 140 });
          emit(m, { type: 'proj', who: f.side });
        } else if (type === 'teleport') {
          const side = o.x > f.x ? 1 : -1;
          let nx = o.x + side * 64;
          if (nx < WALL_L || nx > WALL_R) nx = o.x - side * 64;
          emit(m, { type: 'smoke', x: f.x }); f.x = nx; f.face = o.x > f.x ? 1 : -1; f.alpha = 1; emit(m, { type: 'smoke', x: f.x });
        }
      }
      return;
    }
    if (f.phase === 'active') {
      if (type === 'spin') f.x += f.face * mv.move;
      if (type === 'dash') f.x += f.face * mv.move;
      if (type === 'flip') f.y = Math.sin(Math.PI * Math.min(1, f.t / f.pd[1])) * 95;
      if (f.t >= f.pd[1]) { f.phase = 'recovery'; f.t = 0; f.y = 0; }
      return;
    }
    if (f.phase === 'throw') {
      const tt = mv.throwT, k = f.t / tt;
      if (o.state === 'thrown') {
        const lift = k < 0.55 ? Math.sin((k / 0.55) * Math.PI / 2) * 120 : 120 * (1 - (k - 0.55) / 0.45);
        o.x = f.x + f.face * (k < 0.55 ? 18 : 18 + (k - 0.55) / 0.45 * 52);
        o.y = Math.max(0, lift);
      }
      if (f.t === Math.round(tt * 0.95)) {
        const dmg = mv.dmg * powerMul(f) * defMul(o) * specialMul(f) * (0.9 + m.rng() * 0.2);
        o.hp -= dmg; o.y = 0; o.state = 'down'; o.t = 46; f.dmgDealt += dmg;
        o.meter = Math.min(100, o.meter + dmg * 0.8);
        emit(m, { type: 'hit', x: o.x, y: 10, big: true, slam: true, blocked: false, dmg, who: f.side });
      }
      if (f.t >= tt) { f.phase = 'recovery'; f.t = 0; }
      return;
    }
    if (f.phase === 'recovery') { f.y = 0; if (f.t >= f.pd[2]) { f.state = 'idle'; f.phase = ''; f.think = 3; } }
  }

  const powerMul = (f) => 0.55 + f.def.stats.power * 0.09;
  const defMul = (o) => 1.3 - o.def.stats.defence * 0.06;
  const specialMul = (f) => 0.7 + f.def.stats.special * 0.06;
  const untouchable = (o) => o.state === 'ko' || o.state === 'down' || o.state === 'thrown' || o.invuln > 0;

  function collectHits(m, f, o, hits) {
    if (f.state !== 'attack' || f.phase !== 'active' || untouchable(o)) return;
    const mv = f.move, type = f.kind === 'special' ? mv.type : '';
    if (type === 'projectile') return;
    if (mv.every) { if (f.t % mv.every !== 0) return; }
    else if (f.hitDone) return;
    const d = Math.abs(o.x - f.x), reach = mv.reach || mv.range;
    if (d > reach || (o.x - f.x) * f.face < -12) return;
    if (type === 'grab' && o.y > 20) return;
    if (!mv.every) f.hitDone = true;
    hits.push({ att: f, def: o, mv, special: f.kind === 'special', grab: type === 'grab', heavy: f.kind !== 'light' });
  }

  function applyHit(m, h) {
    const f = h.att, o = h.def, mv = h.mv;
    if (h.grab) {
      if (o.state === 'thrown' || o.state === 'ko') return;
      f.phase = 'throw'; f.t = 0; o.state = 'thrown'; o.t = 0; o.vx = 0;
      emit(m, { type: 'grab', who: f.side });
      return;
    }
    const blocked = (o.state === 'block' || o.state === 'blockstun') && !mv.unblockable;
    let dmg = mv.dmg * powerMul(f) * defMul(o) * (h.special ? specialMul(f) : 1) * (0.9 + m.rng() * 0.2);
    if (blocked) {
      dmg *= 0.15; o.hp -= dmg; o.state = 'blockstun'; o.t = 10; o.vx = f.face * 3;
      o.meter = Math.min(100, o.meter + 3); f.meter = Math.min(100, f.meter + 2);
    } else {
      o.hp -= dmg; o.state = 'hit'; o.t = mv.stun; o.vx = f.face * mv.knock * 0.35; o.y = 0; o.alpha = 1;
      o.phase = ''; o.move = null;
      f.meter = Math.min(100, f.meter + dmg * 1.2 * (0.6 + f.def.stats.special * 0.08));
      o.meter = Math.min(100, o.meter + dmg * 0.8);
      if (mv.type === 'dash' && f.state === 'attack') { f.phase = 'recovery'; f.t = 0; }
    }
    f.dmgDealt += dmg;
    emit(m, { type: 'hit', x: h.proj ? h.px : o.x - f.face * 8, y: mv.anim === 'sweep' ? 30 : 115, blocked, big: h.heavy && !blocked, dmg, who: f.side });
  }

  function projectileTick(m, hits) {
    const ps = m.projectiles;
    for (const p of ps) { p.x += p.dir * p.speed; p.life--; }
    for (let i = 0; i < ps.length; i++) for (let k = i + 1; k < ps.length; k++) {
      if (ps[i].owner !== ps[k].owner && Math.abs(ps[i].x - ps[k].x) < 30) { ps[i].life = 0; ps[k].life = 0; emit(m, { type: 'clash', x: ps[i].x }); }
    }
    for (const p of ps) {
      if (p.life <= 0) continue;
      const o = m.f[1 - p.owner];
      if (untouchable(o) || o.y > 40) continue;
      if (Math.abs(o.x - p.x) < 34) {
        p.life = 0;
        hits.push({ att: m.f[p.owner], def: o, mv: p.mv, special: true, proj: true, heavy: true, px: p.x });
      }
    }
    m.projectiles = ps.filter((p) => p.life > 0 && p.x > 0 && p.x < 800);
  }

  function physics(m) {
    for (const f of m.f) {
      if (f.state !== 'thrown') { f.x += f.vx; f.vx *= 0.82; if (Math.abs(f.vx) < 0.05) f.vx = 0; }
    }
    const [a, b] = m.f;
    const sep = a.state !== 'thrown' && b.state !== 'thrown' && a.y < 30 && b.y < 30 && a.alpha > 0.5 && b.alpha > 0.5;
    if (sep) {
      const gap = Math.abs(a.x - b.x);
      if (gap < MIN_GAP) {
        const dir = a.x < b.x ? -1 : (a.x > b.x ? 1 : -a.face);
        const push = (MIN_GAP - gap) / 2;
        a.x += dir * push; b.x -= dir * push;
      }
    }
    for (const f of m.f) {
      const o = m.f[1 - f.side];
      if (f.x < WALL_L) { f.x = WALL_L; if (sep && Math.abs(o.x - f.x) < MIN_GAP) o.x = f.x + MIN_GAP; }
      if (f.x > WALL_R) { f.x = WALL_R; if (sep && Math.abs(o.x - f.x) < MIN_GAP) o.x = f.x - MIN_GAP; }
    }
  }

  function endRound(m, winner, how) {
    const [a, b] = m.f;
    m.f[winner].wins++;
    const hpPct = [Math.max(0, a.hp) / a.maxHp, Math.max(0, b.hp) / b.maxHp];
    m.roundLog.push({ round: m.round, winner, how, hp: hpPct, clock: m.clock });
    m.phase = 'roundEnd'; m.phaseT = m.headless ? 0 : ROUND_END_T;
    m.projectiles.length = 0;
    emit(m, { type: how, winner, round: m.round });
  }

  function fightTick(m) {
    const [a, b] = m.f;
    for (const f of m.f) {
      const o = m.f[1 - f.side];
      const busy = f.state === 'thrown' || f.state === 'down' || f.state === 'ko' || (f.state === 'attack' && f.phase !== 'recovery');
      if (!busy && Math.abs(o.x - f.x) > 2) f.face = o.x > f.x ? 1 : -1;
    }
    if (m.clock & 1) { ai(m, b, a); ai(m, a, b); } else { ai(m, a, b); ai(m, b, a); }
    advance(m, a, b); advance(m, b, a);
    const hits = [];
    collectHits(m, a, b, hits); collectHits(m, b, a, hits);
    projectileTick(m, hits);
    for (const h of hits) applyHit(m, h);
    physics(m);
    m.clock++;
    const aDead = a.hp <= 0, bDead = b.hp <= 0;
    if (aDead || bDead) {
      let w;
      if (aDead && bDead) w = a.hp === b.hp ? (m.rng() < 0.5 ? 0 : 1) : (a.hp > b.hp ? 0 : 1);
      else w = aDead ? 1 : 0;
      const loser = m.f[1 - w];
      loser.state = 'ko'; loser.t = 0; loser.y = 0; loser.vx = -loser.face * 4; loser.alpha = 1;
      if (m.f[w].state === 'thrown') { m.f[w].state = 'idle'; m.f[w].y = 0; }
      endRound(m, w, 'ko');
      return;
    }
    if (m.clock >= ROUND_TICKS) {
      const pa = a.hp / a.maxHp, pb = b.hp / b.maxHp;
      let w, how = 'time';
      if (Math.abs(pa - pb) < 1e-9) { w = m.rng() < 0.5 ? 0 : 1; how = 'decision'; } else w = pa > pb ? 0 : 1;
      endRound(m, w, how);
    }
  }

  function step(m) {
    m.tick++;
    if (m.phase === 'intro') {
      if (--m.phaseT <= 0) { m.phase = 'fight'; emit(m, { type: 'fight' }); }
      return;
    }
    if (m.phase === 'fight') { fightTick(m); return; }
    if (m.phase === 'roundEnd') {
      for (const f of m.f) {
        if (f.state === 'ko') { f.t++; f.x += f.vx; f.vx *= 0.9; f.x = Math.min(WALL_R, Math.max(WALL_L, f.x)); }
        else {
          if (f.state === 'attack' || f.state === 'hit' || f.state === 'blockstun' || f.state === 'walk' || f.state === 'block') { f.state = 'idle'; f.phase = ''; }
          if (f.state === 'thrown') { f.state = 'down'; f.t = 40; f.y = 0; }
          if (f.state === 'down' && --f.t <= 0) f.state = 'idle';
          f.y = 0; f.alpha = 1; f.x += f.vx; f.vx *= 0.82;
        }
      }
      const last = m.roundLog[m.roundLog.length - 1];
      if (m.f[last.winner].state === 'idle') m.f[last.winner].state = 'win';
      if (--m.phaseT <= 0) {
        if (m.f[0].wins >= 2 || m.f[1].wins >= 2 || m.round >= MAX_ROUNDS) {
          m.winner = m.f[0].wins > m.f[1].wins ? 0 : 1; m.phase = 'over'; emit(m, { type: 'over', winner: m.winner });
        } else {
          m.round++; resetRound(m); m.phase = 'intro'; m.phaseT = m.headless ? 0 : INTRO_T; emit(m, { type: 'round', round: m.round });
        }
      }
    }
  }

  function simulateMatch(i, j, seed) {
    const m = createMatch(i, j, seed, { headless: true });
    let guard = 0;
    while (m.phase !== 'over' && guard++ < 200000) step(m);
    return m;
  }

  const HOUSE_EDGE = 0.05;
  function oddsFromProb(p) {
    const pc = Math.min(0.97, Math.max(0.03, p));
    return Math.max(1.05, Math.floor((1 / pc) * (1 - HOUSE_EDGE) * 100) / 100);
  }
  function estimate(i, j, n, seedFn) {
    let w0 = 0;
    for (let k = 0; k < n; k++) if (simulateMatch(i, j, seedFn()).winner === 0) w0++;
    const p0 = (w0 + 1) / (n + 2);
    return { p: [p0, 1 - p0], odds: [oddsFromProb(p0), oddsFromProb(1 - p0)], n };
  }

  return { ROSTER, FPS, ROUND_TICKS, WALL_L, WALL_R, HOUSE_EDGE, makeRng, createMatch, step, simulateMatch, estimate, oddsFromProb, maxHpOf };
});
