/* Brawl Bets - deterministic fight simulation (shared by the game and the headless tests).
   The result is never decided in advance: every tick both AIs make decisions using a seeded RNG
   that is generated fresh for each match. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BBSim = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SIM_VERSION = 9;
  const FPS = 60, ROUND_TICKS = 30 * FPS, WALL_L = 70, WALL_R = 730, MIN_GAP = 54;
  const INTRO_T = 120, ROUND_END_T = 170, MAX_ROUNDS = 7, FAR = 220;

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
  // ranged normal: fires a projectile at the end of startup
  const PR = (o) => Object.assign({ startup: 10, active: 2, recovery: 16, dmg: 6, stun: 16, knock: 8, range: 9999, speed: 9, py: 104, size: 30 }, o);
  const SP = {
    projectile: { startup: 16, active: 2, recovery: 24, dmg: 12, speed: 7.5, range: 9999, stun: 22, knock: 12, proj: 'ki', size: 34 },
    spin:       { startup: 8, active: 33, recovery: 18, dmg: 5, every: 11, range: 84, move: 2.6, stun: 14, knock: 5 },
    grab:       { startup: 6, active: 4, recovery: 18, dmg: 21, range: 74, throwT: 52, unblockable: true, stun: 0, knock: 0 },
    teleport:   { startup: 20, active: 5, recovery: 18, dmg: 14, range: 9999, reach: 86, stun: 24, knock: 16 },
    shock:      { startup: 10, active: 36, recovery: 20, dmg: 5.5, every: 12, range: 104, stun: 14, knock: 6 },
    dash:       { startup: 10, active: 30, recovery: 22, dmg: 15, range: 340, move: 9, reach: 74, stun: 24, knock: 18 },
    flip:       { startup: 4, active: 16, recovery: 26, dmg: 16, range: 86, stun: 26, knock: 16 },
    flame:      { startup: 14, active: 30, recovery: 20, dmg: 5, every: 10, range: 158, stun: 14, knock: 4 },
    // v0.2 spells and ranged specials
    volley:     { startup: 14, active: 40, recovery: 18, dmg: 6, strike: [22, 30, 38], radius: 70, range: 9999, stun: 16, knock: 4 },
    meteor:     { startup: 18, active: 30, recovery: 20, dmg: 19, strike: [28], radius: 78, range: 9999, stun: 30, knock: 14 },
    lightning:  { startup: 14, active: 22, recovery: 18, dmg: 8, strike: [16, 20], radius: 62, range: 9999, stun: 22, knock: 6 },
    summon:     { startup: 18, active: 4, recovery: 20, dmg: 17, speed: 4.2, range: 9999, stun: 28, knock: 14, proj: 'spirit', py: 40, size: 46 },
    barrage:    { startup: 10, active: 16, recovery: 20, dmg: 6, speed: 13, range: 9999, stun: 14, knock: 6, proj: 'bullet', size: 26 },
    drain:      { startup: 14, active: 40, recovery: 20, dmg: 4, every: 10, range: 210, stun: 14, knock: 2 },
    nova:       { startup: 16, active: 40, recovery: 22, dmg: 5, every: 10, range: 140, radial: true, stun: 18, knock: 10 },
  };
  const S = (type, name, colour) => Object.assign({ type, name, colour }, SP[type]);

  // Original characters (parody archetypes, original names and looks).
  const ROSTER = [
    { id: 'hiro', name: 'Hiro Kaze', title: 'Wandering Karate Master', blurb: 'Balanced karate wanderer who hurls a blazing Ki Orb.',
      stats: { power: 7, speed: 6, defence: 6, hp: 8, special: 7 }, aggr: 0.62,
      light: L({ name: 'Straight Jab', anim: 'punch' }), heavy: H({ name: 'Roundhouse', anim: 'kick' }),
      sp: S('projectile', 'Ki Orb', '#4fd2ff'),
      look: { skin: '#f2c48d', hair: '#2a1a0e', hairStyle: 'spiky', top: '#f7f4ea', sleeve: '#f7f4ea', pants: '#f7f4ea', shin: 'pants', feet: 'skin', glove: '#d93030', belt: '#1d1d1d', band: '#d93030', build: 1, height: 1 } },
    { id: 'lin', name: 'Lin Feng', title: 'Lightning-Legged Kicker', blurb: 'Speedy kicker whose Whirlwind Heel spins like a top.',
      stats: { power: 5, speed: 9, defence: 4, hp: 5, special: 6 }, aggr: 0.7,
      light: L({ name: 'Snap Kick', anim: 'kick', range: 76, dmg: 4.5 }), heavy: H({ name: 'Axe Heel', anim: 'highkick', range: 92 }),
      sp: S('spin', 'Whirlwind Heel', '#ffd84f'),
      look: { skin: '#f6cfa0', hair: '#1b1430', hairStyle: 'buns', top: '#2d6fe0', sleeve: 'skin', pants: '#2d6fe0', shin: '#ffffff', feet: '#ffffff', glove: '#f6cfa0', belt: '#ffd84f', band: '#ffffff', build: 0.9, height: 0.95 } },
    { id: 'borya', name: 'Borya Bearhug', title: 'Mountain Grappler', blurb: 'Huge, slow wrestler. If he grabs you, the Avalanche Slam hurts.',
      stats: { power: 8, speed: 3, defence: 6, hp: 8, special: 5 }, aggr: 0.55,
      light: L({ name: 'Bear Paw', anim: 'chop', dmg: 6, range: 76 }), heavy: H({ name: 'Big Boot', anim: 'kick', dmg: 12, range: 90 }),
      sp: S('grab', 'Avalanche Slam', '#ff7b3a'),
      look: { skin: '#f0b98a', hair: '#7a2e12', hairStyle: 'beard', top: 'skin', sleeve: 'skin', pants: '#cc2a2a', shin: 'skin', feet: '#3a2a20', glove: '#f0b98a', belt: '#ffcf3a', band: null, build: 1.35, height: 1.12 } },
    { id: 'vex', name: 'Vex Shadowstep', title: 'Smoke Ninja', blurb: 'Tricky ninja who vanishes in smoke and strikes from behind.',
      stats: { power: 6, speed: 8, defence: 5, hp: 5, special: 7 }, aggr: 0.66,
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
      stats: { power: 5, speed: 5, defence: 7, hp: 5, special: 9 }, aggr: 0.5,
      light: L({ name: 'Long Jab', anim: 'punch', range: 88, startup: 8 }), heavy: H({ name: 'Reach Kick', anim: 'kick', range: 104, startup: 14 }),
      sp: S('flame', 'Dragon Breath', '#ff9a2a'),
      look: { skin: '#b9783f', hair: '#222', hairStyle: 'monk', top: 'skin', sleeve: 'skin', pants: '#ff9f1c', shin: 'skin', feet: 'skin', glove: '#b9783f', belt: '#e8e2d0', band: null, build: 0.82, height: 1.06, stretchy: true } },
    // ---- v0.2: ranged, magic and mixed styles (unlocked in the shop) ----
    { id: 'wren', name: 'Wren Fletcher', title: 'Treetop Archer', style: 'ranged', blurb: 'Keeps her distance and peppers you with arrows. Fragile up close.',
      stats: { power: 4, speed: 7, defence: 3, hp: 4, special: 6 }, aggr: 0.6,
      light: PR({ name: 'Quick Arrow', anim: 'bow', proj: 'arrow', dmg: 4.5, speed: 11 }), heavy: PR({ name: 'Power Shot', anim: 'bow', proj: 'arrow', dmg: 9, speed: 13, startup: 16, recovery: 20 }),
      sp: S('volley', 'Arrow Rain', '#9cff6a'),
      look: { skin: '#f3c7a0', hair: '#c4622d', hairStyle: 'ponytail', top: '#3f8f3a', sleeve: '#3f8f3a', pants: '#6b4a2a', shin: '#4a3220', feet: '#4a3220', glove: '#8a5a32', belt: '#c9a24a', band: null, build: 0.88, height: 0.98, weapon: 'bow', cape: '#2f6b2a' } },
    { id: 'pyra', name: 'Pyra Frostbloom', title: 'Fire & Ice Mage', style: 'magic', magic: true, blurb: 'Ice shards, fireballs and a meteor when her mana is full.',
      stats: { power: 6, speed: 6, defence: 3, hp: 5, special: 8 }, aggr: 0.55,
      light: PR({ name: 'Ice Shard', anim: 'cast', proj: 'ice', dmg: 5, speed: 10 }), heavy: PR({ name: 'Fireball', anim: 'cast', proj: 'fire', dmg: 9, speed: 8, startup: 16, recovery: 22, size: 36 }),
      sp: S('meteor', 'Meteor Fall', '#ff7a2a'),
      look: { skin: '#f6d2b8', hair: '#e9f3ff', hairStyle: 'wizard', hat: '#d8402a', top: '#2a6fd6', sleeve: '#2a6fd6', pants: '#2a6fd6', shin: '#2a6fd6', feet: '#5a2a1a', glove: '#f6d2b8', belt: '#ffcf3a', band: null, build: 0.86, height: 1, robe: '#2a6fd6', weapon: 'wand' } },
    { id: 'pell', name: 'Pell Spiritcaller', title: 'Forest Summoner', style: 'magic', magic: true, blurb: 'Calls a spirit wolf that charges across the arena.',
      stats: { power: 6, speed: 5, defence: 4, hp: 6, special: 8 }, aggr: 0.55,
      light: L({ name: 'Staff Poke', anim: 'punch', range: 86 }), heavy: PR({ name: 'Wisp Orb', anim: 'cast', proj: 'wisp', dmg: 8, speed: 7, startup: 14, recovery: 20 }),
      sp: S('summon', 'Spirit Wolf', '#7ff7ff'),
      look: { skin: '#d9a77c', hair: '#3c6e3a', hairStyle: 'hood', hat: '#4f8a4a', top: '#4f8a4a', sleeve: '#4f8a4a', pants: '#6b5a3a', shin: '#6b5a3a', feet: '#3a2a1a', glove: '#d9a77c', belt: '#c9e86a', band: null, build: 0.95, height: 1, robe: '#4f8a4a', weapon: 'staff' } },
    { id: 'rook', name: 'Rook Calloway', title: 'Dust-Town Sharpshooter', style: 'ranged', blurb: 'Fastest draw in the desert. Empties the chamber with Six-Shot.',
      stats: { power: 5, speed: 6, defence: 3, hp: 5, special: 5 }, aggr: 0.62,
      light: PR({ name: 'Quick Draw', anim: 'aim', proj: 'bullet', dmg: 4, speed: 14, startup: 8, size: 24 }), heavy: PR({ name: 'Big Iron', anim: 'aim', proj: 'bullet', dmg: 7.5, speed: 15, startup: 15, recovery: 22, size: 26 }),
      sp: S('barrage', 'Six-Shot', '#ffd23d'),
      look: { skin: '#e8b48a', hair: '#5a3a1a', hairStyle: 'cowboy', hat: '#8a5a2a', top: '#c24a2a', sleeve: '#c24a2a', pants: '#3a4a7a', shin: '#3a4a7a', feet: '#5a3a1a', glove: '#e8b48a', belt: '#5a3a1a', band: '#ffd23d', build: 1, height: 1.02, weapon: 'gun' } },
    { id: 'shiro', name: 'Shiro Bo', title: 'Mountain Staff Monk', style: 'mixed', blurb: 'Long staff, long reach. Spins it like a helicopter blade.',
      stats: { power: 5, speed: 5, defence: 4, hp: 6, special: 5 }, aggr: 0.6,
      light: L({ name: 'Staff Jab', anim: 'punch', range: 88 }), heavy: H({ name: 'Low Sweep', anim: 'sweep', range: 108 }),
      sp: Object.assign(S('spin', 'Cyclone Staff', '#ffe6a0'), { range: 100 }),
      look: { skin: '#e9be8f', hair: '#222', hairStyle: 'topknot', top: '#e0a020', sleeve: '#e0a020', pants: '#8a3a1a', shin: '#8a3a1a', feet: '#3a2a1a', glove: '#e9be8f', belt: '#8a3a1a', band: null, build: 0.98, height: 1.02, weapon: 'staff' } },
    { id: 'saffi', name: 'Saffi Silkblade', title: 'Desert Blade Dancer', style: 'mixed', blurb: 'Twin blades and a thrown chakram. Dashes in with Petal Rush.',
      stats: { power: 7, speed: 8, defence: 4, hp: 5, special: 6 }, aggr: 0.68,
      light: L({ name: 'Twin Slash', anim: 'chop', range: 80 }), heavy: PR({ name: 'Chakram', anim: 'cast', proj: 'chakram', dmg: 6, speed: 9, startup: 13, recovery: 18 }),
      sp: Object.assign(S('dash', 'Petal Rush', '#ff8ad8'), { dmg: 14 }),
      look: { skin: '#c98a5a', hair: '#1a1020', hairStyle: 'ponytail', top: '#d23a8a', sleeve: 'skin', pants: '#f2d27a', shin: 'skin', feet: '#d23a8a', glove: '#c98a5a', belt: '#ffd23d', band: '#d23a8a', build: 0.88, height: 0.98, weapon: 'blades' } },
    { id: 'nimbra', name: 'Nimbra Stormcall', title: 'Storm Witch', style: 'magic', magic: true, blurb: 'Zaps from range and calls lightning down from the clouds.',
      stats: { power: 6, speed: 6, defence: 3, hp: 4, special: 9 }, aggr: 0.58,
      light: PR({ name: 'Spark Bolt', anim: 'cast', proj: 'spark', dmg: 5, speed: 12 }), heavy: H({ name: 'Gale Push', anim: 'push', range: 92, dmg: 9, knock: 22 }),
      sp: S('lightning', 'Thunderclap', '#b6f0ff'),
      look: { skin: '#e2d0ff', hair: '#3a2a8a', hairStyle: 'witch', hat: '#2a1a5a', top: '#5a3ab8', sleeve: '#5a3ab8', pants: '#5a3ab8', shin: '#2a1a5a', feet: '#2a1a5a', glove: '#e2d0ff', belt: '#b6f0ff', band: null, build: 0.84, height: 1, robe: '#5a3ab8', weapon: 'wand' } },
    { id: 'mortis', name: 'Mortis Grimbell', title: 'Bone-Rattle Necromancer', style: 'mixed', magic: true, blurb: 'Tosses bones, then drains your life force to heal himself.',
      stats: { power: 5, speed: 6, defence: 5, hp: 5, special: 7 }, aggr: 0.55,
      light: PR({ name: 'Bone Toss', anim: 'cast', proj: 'bone', dmg: 5, speed: 9 }), heavy: H({ name: 'Grave Claw', anim: 'chop', range: 84 }),
      sp: S('drain', 'Soul Drain', '#9dff6a'),
      look: { skin: '#b8c4a8', hair: '#1a1a1a', hairStyle: 'skullhood', hat: '#2a2430', top: '#2a2430', sleeve: '#2a2430', pants: '#2a2430', shin: '#2a2430', feet: '#1a1a1a', glove: '#b8c4a8', belt: '#9dff6a', band: null, build: 0.9, height: 1.04, robe: '#2a2430', weapon: 'scythe', cape: '#4a1a3a' } },
    // ---- v0.7: eight new free fighters ----
    { id: 'gantetsu', name: 'Gantetsu Oyama', title: 'Mountain Sumo', blurb: 'An immovable wall of a man. Slaps faster than you can blink.',
      stats: { power: 8, speed: 4, defence: 7, hp: 9, special: 5 }, aggr: 0.6,
      light: L({ name: 'Palm Thrust', anim: 'punch', range: 76, dmg: 5.5 }), heavy: H({ name: 'Belly Bump', anim: 'push', range: 84, dmg: 11, knock: 22 }),
      sp: Object.assign(S('shock', 'Hundred-Palm Slap', '#ffcf6a'), { range: 100 }),
      look: { skin: '#f0c49a', hair: '#1b1430', hairStyle: 'topknot', top: 'skin', sleeve: 'skin', pants: '#2a3a8a', shin: 'skin', feet: 'skin', glove: '#f0c49a', belt: '#2a3a8a', band: null, build: 1.5, height: 1.04 } },
    { id: 'volt', name: 'MK-Volt', title: 'Rogue Battle Robot', style: 'mixed', blurb: 'Piston punches up close, rocket fists from afar, missiles when charged.',
      stats: { power: 6, speed: 5, defence: 7, hp: 7, special: 6 }, aggr: 0.62,
      light: L({ name: 'Piston Jab', anim: 'punch', range: 78 }), heavy: PR({ name: 'Rocket Fist', anim: 'aim', proj: 'bullet', dmg: 8, speed: 11, startup: 14, recovery: 20, size: 30 }),
      sp: S('barrage', 'Missile Storm', '#ff7a2a'),
      look: { skin: '#a8b4c4', hair: '#555', hairStyle: 'robot', top: '#3a4a5a', sleeve: '#a8b4c4', pants: '#3a4a5a', shin: '#a8b4c4', feet: '#2a3440', glove: '#5a6a7a', belt: '#ffd23d', band: '#3dfcff', build: 1.15, height: 1.06 } },
    { id: 'barrow', name: 'Redd Barrow', title: 'Cutlass Corsair', style: 'mixed', blurb: 'Swashbuckling pirate. Cutlass up close, a flintlock volley when it counts.',
      stats: { power: 6, speed: 6, defence: 4, hp: 6, special: 5 }, aggr: 0.66,
      light: L({ name: 'Cutlass Slash', anim: 'chop', range: 84 }), heavy: H({ name: 'Boot to the Gut', anim: 'kick', range: 90 }),
      sp: S('barrage', 'Flintlock Volley', '#ffd23d'),
      look: { skin: '#e0a878', hair: '#3a1a0a', hairStyle: 'tricorn', hat: '#2a1a1a', top: '#b82a2a', sleeve: '#f7f4ea', pants: '#2a2a4a', shin: '#3a2a1a', feet: '#3a2a1a', glove: '#e0a878', belt: '#ffd23d', band: null, build: 1.02, height: 1.02, patch: true, weapon: 'cutlass' } },
    { id: 'condor', name: 'El Cóndor Rojo', title: 'Masked High-Flyer', blurb: 'Lucha libre star. Dropkicks, chops and a sky-high moonsault slam.',
      stats: { power: 5, speed: 8, defence: 4, hp: 5, special: 5 }, aggr: 0.72,
      light: L({ name: 'Knife-Edge Chop', anim: 'chop', range: 74 }), heavy: H({ name: 'Dropkick', anim: 'kick', range: 96, dmg: 10 }),
      sp: S('grab', 'Moonsault Slam', '#ff3d6a'),
      look: { skin: '#c98a5a', hair: '#111', hairStyle: 'mask', hat: '#d93030', band: '#ffd23d', top: 'skin', sleeve: 'skin', pants: '#d93030', shin: '#ffd23d', feet: '#d93030', glove: '#c98a5a', belt: '#ffd23d', build: 1.05, height: 1, cape: '#ffd23d' } },
    { id: 'frostine', name: 'Frostine Vale', title: 'Glacier Sorceress', style: 'magic', magic: true, blurb: 'Freezes the air with frost darts and buries foes in a hailstorm.',
      stats: { power: 5, speed: 6.5, defence: 5, hp: 5, special: 9 }, aggr: 0.52,
      light: PR({ name: 'Frost Dart', anim: 'cast', proj: 'ice', dmg: 4.5, speed: 11 , stun: 10 , knock: 4 }), heavy: PR({ name: 'Glacier Shard', anim: 'cast', proj: 'ice', dmg: 9, speed: 8, startup: 16, recovery: 22, size: 38 , stun: 10 , knock: 4 }),
      sp: S('volley', 'Hailstorm', '#8fe6ff'),
      look: { skin: '#f4e4f0', hair: '#e8f6ff', hairStyle: 'ponytail', top: '#3a8ad8', sleeve: '#bfe8ff', pants: '#3a8ad8', shin: '#3a8ad8', feet: '#1a3a6a', glove: '#bfe8ff', belt: '#ffffff', band: null, build: 0.86, height: 1, robe: '#3a8ad8', weapon: 'wand', aura: '#8fe6ff' } },
    { id: 'bento', name: 'Bento Ginga', title: 'Capoeira Spinner', blurb: 'Never stops moving. Cartwheels in with a crescent-kick rush.',
      stats: { power: 6, speed: 7, defence: 4, hp: 5, special: 5 }, aggr: 0.68,
      light: L({ name: 'Martelo', anim: 'kick', range: 80, dmg: 4.5 }), heavy: H({ name: 'Armada', anim: 'highkick', range: 98 }),
      sp: Object.assign(S('dash', 'Meia-Lua Rush', '#3ec46d'), { dmg: 14 }),
      look: { skin: '#8d5a3a', hair: '#1b1430', hairStyle: 'bald', top: 'skin', sleeve: 'skin', pants: '#f7f4ea', shin: 'pants', feet: 'skin', glove: '#8d5a3a', belt: '#3ec46d', band: '#3ec46d', bandAll: true, build: 0.9, height: 1.02 } },
    { id: 'pao', name: 'Old Pao', title: 'Tipsy Kung-Fu Master', blurb: 'Looks wobbly. Isn\'t. Vanishes and reappears behind you.',
      stats: { power: 6, speed: 6, defence: 5, hp: 6, special: 6 }, aggr: 0.58,
      light: L({ name: 'Wobble Palm', anim: 'punch' }), heavy: H({ name: 'Tumbling Heel', anim: 'sweep', range: 100 }),
      sp: S('teleport', 'Stumble Step', '#ffcf6a'),
      look: { skin: '#e8c49a', hair: '#e8e8f0', hairStyle: 'beard', top: '#8a5a2a', sleeve: '#8a5a2a', pants: '#5a3a1a', shin: '#5a3a1a', feet: '#2a1a0a', glove: '#e8c49a', belt: '#d93030', band: null, build: 0.92, height: 0.95 } },
    { id: 'tess', name: 'Tess Thunderhoof', title: 'Rodeo Wrangler', blurb: 'Lassos from long range and hogties anyone who gets close.',
      stats: { power: 6, speed: 6, defence: 5, hp: 5, special: 5 }, aggr: 0.64,
      light: L({ name: 'Spur Kick', anim: 'kick' }), heavy: H({ name: 'Lasso Lash', anim: 'chop', range: 118, dmg: 9 }),
      sp: Object.assign(S('grab', 'Hogtie Throw', '#c8742a'), { range: 96 }),
      look: { skin: '#f0b98a', hair: '#c8742a', hairStyle: 'cowboy', hat: '#f7f4ea', top: '#3a7ad8', sleeve: '#3a7ad8', pants: '#3a4a7a', shin: '#5a3a1a', feet: '#5a3a1a', glove: '#8a5a32', belt: '#ffd23d', band: '#d93030', build: 0.95, height: 1 } },
    // ---- v0.8.3 ----
    { id: 'kaboom', name: 'Sparky Kaboom', title: 'Cartoon Demolition Maniac', style: 'ranged', blurb: 'Goggled lunatic who lobs fizzing bombs. Fires an RPG rocket, and once a round sets off a huge self-destruct blast, then falls over singed and smoking.',
      stats: { power: 5.5, speed: 5.5, defence: 5, hp: 5.5, special: 6.5 }, aggr: 0.55,
      light: PR({ name: 'Lobbed Bomb', anim: 'cast', proj: 'bomb', noClash: true, dmg: 4.5, speed: 8, startup: 12 }), heavy: PR({ name: 'Dynamite Bundle', anim: 'cast', proj: 'bomb', noClash: true, dmg: 8, speed: 6.5, startup: 18, recovery: 22, size: 38 }),
      sp: Object.assign(S('projectile', 'RPG Rocket', '#ff5a2a'), { proj: 'rocket', speed: 10, dmg: 14 }),
      extra: [Object.assign(S('nova', 'Self-Destruct', '#ffb02a'), { selfDestruct: true, dmg: 7, range: 150 })],
      look: { skin: '#f0b98a', hair: '#3a2a1a', hairStyle: 'bald', hat: '#d93030', top: '#ff8a1a', sleeve: '#ff8a1a', pants: '#3a4a7a', shin: '#3a4a7a', feet: '#5a3a1a', glove: '#f7f4ea', belt: '#5a3a1a', band: null, build: 1.08, height: 0.98, goggles: true, bombBelt: true } },
    { id: 'lotus', name: 'Lotus Moreno', title: 'Upside-Down Handstand Fighter', blurb: 'Fights entirely on her hands. Every attack is a leg kick or spin, finished with the Whirlwind Lotus.',
      stats: { power: 4.5, speed: 7.5, defence: 4, hp: 4.5, special: 5 }, aggr: 0.74,
      light: L({ name: 'Handstand Kick', anim: 'kick', range: 82, dmg: 4.5 }), heavy: H({ name: 'Inverted Spin Heel', anim: 'highkick', range: 100 }),
      sp: S('spin', 'Whirlwind Lotus', '#ff4fd8'),
      look: { skin: '#b5764a', hair: '#1b1430', hairStyle: 'ponytail', top: '#ff4fd8', sleeve: 'skin', pants: '#2ad4c8', shin: '#2ad4c8', feet: 'skin', glove: '#b5764a', belt: '#ffd23d', band: '#ffd23d', build: 0.88, height: 1, handstand: true } },
    { id: 'ironside', name: 'Steven Swifty', title: 'Wheelchair Minigunner', style: 'ranged', blurb: 'Unstoppable minigunner. Bursts of fire from the chair, and a special that hurls the wheelchair itself. Then he fights on with his fists from the floor until it rolls back.',
      stats: { power: 5.5, speed: 5, defence: 6, hp: 6, special: 5.5 }, aggr: 0.6,
      light: Object.assign(S('barrage', 'Minigun Burst', '#ffd23d'), { type: undefined, proj: 'bullet', noClash: true, dmg: 1.7, startup: 8, active: 16, recovery: 18, shots: [1, 6, 11], size: 20 }), heavy: Object.assign(S('barrage', 'Heavy Minigun Volley', '#ffd23d'), { type: undefined, proj: 'bullet', noClash: true, dmg: 2.2, startup: 12, active: 22, recovery: 24, shots: [1, 6, 11, 16], size: 22 }),
      sp: Object.assign(S('projectile', 'Wheelchair Toss', '#9fd8ff'), { proj: 'chair', dmg: 16, speed: 8, size: 44, chairThrow: true }),
      look: { skin: '#8a5a3a', hair: '#111', hairStyle: 'bald', top: '#3f5a3a', sleeve: 'skin', pants: '#4a4a55', shin: '#4a4a55', feet: '#1a1a22', glove: '#2a2a33', belt: '#2a2a33', band: '#d93030', build: 1.2, height: 1, wheelchair: true, shades: true } },
    // ---- secret boss ----
    { id: 'kaiser', name: 'Eclipse Kaiser', title: 'Tyrant of the Black Sun', style: 'mixed', boss: true, blurb: 'Secret boss. Armoured, enormous and wreathed in dark fire.',
      stats: { power: 6, speed: 6, defence: 6, hp: 7, special: 6 }, aggr: 0.7,
      light: L({ name: 'Gauntlet Strike', anim: 'punch', range: 82, dmg: 6 }), heavy: PR({ name: 'Dark Orb', anim: 'cast', proj: 'dark', dmg: 10, speed: 9, startup: 14, size: 38 }),
      sp: S('nova', 'Eclipse Nova', '#c04aff'),
      look: { skin: '#6a5a7a', hair: '#ffd23d', hairStyle: 'helm', hat: '#2a2236', top: '#2a2236', sleeve: '#3a2e4a', pants: '#2a2236', shin: '#3a2e4a', feet: '#ffd23d', glove: '#ffd23d', belt: '#ffd23d', band: null, build: 1.3, height: 1.15, cape: '#8a1a3a', aura: '#c04aff' } },
  ];
  ROSTER.forEach((d, i) => { d.idx = i; if (!d.style) d.style = 'melee'; });
  const BASE_COUNT = 8, BOSS_IDX = ROSTER.length - 1, FREE_FROM = 16; // v0.7 fighters (16..BOSS_IDX-1) are free for everyone
  const isFree = (i) => i < BASE_COUNT || (i >= FREE_FROM && i < BOSS_IDX);

  // v0.9.2 Build-a-Brawler Duel smooth diminishing-returns curves (strictly isolated to d.duel)
  const duelCurve = (v, k) => { const x = Math.max(0, Number(v) || 0); return x / (x + k); };
  const maxHpOf = (d) => d.duel
    ? Math.round((d.extreme ? 150 : 85) + duelCurve(d.stats.hp, d.extreme ? 90 : 45) * (d.extreme ? 280 : 125))
    : (d.extreme ? Math.round(120 + d.stats.hp * 8) : K.hpBase + d.stats.hp * K.hpPer);
  // Every stat effect lives here so the in-game Stats Info screen can quote the real numbers.
  const K = { powBase: 0.55, powPer: 0.09, defBase: 1.3, defPer: 0.06, hpBase: 70, hpPer: 8, spBase: 0.7, spPer: 0.06, meterBase: 0.6, meterPer: 0.08,
    walkBase: 1.6, walkPer: 0.22, frameBase: 1.25, framePer: 0.05, blockBase: 0.1, blockPer: 0.055, pBlockBase: 0.06, pBlockPer: 0.045, jumpBase: 0.08, jumpPer: 0.035,
    dodgeBase: 0.025, dodgePer: 0.0045, critBase: 0.03, critPer: 0.004, critMul: 1.5, critMulPer: 0.04, agiFrom: 5, agiTo: 10, mana: 0.13, blockTaken: 0.15 };
  const frameScale = (d) => d.duel
    ? Math.max(0.48, (d.extreme ? 1.12 : 1.18) - duelCurve(d.stats.speed, d.extreme ? 85 : 42) * (d.extreme ? 0.60 : 0.52))
    : (d.extreme ? Math.max(0.48, 0.72 - (d.stats.speed - 50) * 0.0045) : K.frameBase - d.stats.speed * K.framePer);
  const hasProj = (d) => d.light.range > 1000 || d.heavy.range > 1000 || (d.extra || []).some((x) => x.range > 1000);
  const isRanged = (d) => (d.behave === 'keepaway' && hasProj(d)) || ((d.style === 'ranged' || d.style === 'magic') && d.behave !== 'aggressive');

  // Champion Mode perks (only custom champions carry these; roster fighters have none)
  const PERKS = {
    lifesteal: { r: 'R', name: 'Vampire Fists', desc: 'Heal 15% of damage you deal' },
    doubleJump: { r: 'R', name: 'Double Jump', desc: 'Higher jumps, dodges projectiles far more often' },
    projDmg: { r: 'R', name: 'Sharpshooter', desc: '+30% projectile damage' },
    thorns: { r: 'R', name: 'Thorns', desc: 'Melee attackers take 20% of their damage back' },
    fastMana: { r: 'C', name: 'Quick Mana', desc: 'Super/mana bar fills much faster' },
    secondWind: { r: 'R', name: 'Second Wind', desc: 'Once a round, heal 25% when below 25% HP' },
    crit: { r: 'R', name: 'Critical Eye', desc: '12% chance to deal 1.6x damage' },
    knockback: { r: 'C', name: 'Heavyweight', desc: '+60% knockback' },
    ironSkin: { r: 'C', name: 'Iron Skin', desc: 'Take 12% less damage' },
    quickRecovery: { r: 'C', name: 'Quick Recovery', desc: 'Recover from attacks 25% faster' },
    longReach: { r: 'C', name: 'Long Reach', desc: '+14 reach on melee attacks' },
    heavyHands: { r: 'C', name: 'Heavy Hands', desc: 'Heavy attacks deal +25% damage' },
    rage: { r: 'R', name: 'Berserker', desc: '+30% damage while below 40% HP' },
    fleet: { r: 'C', name: 'Fleet Foot', desc: 'Walk 25% faster' },
    sixthSense: { r: 'C', name: 'Sixth Sense', desc: 'Much more likely to block in time' },
    battleFocus: { r: 'C', name: 'Battle Focus', desc: 'Start every round with 40% super/mana' },
    manaBurn: { r: 'R', name: 'Mana Burn', desc: 'Your hits drain 15% of the foe\'s super/mana' },
    ironWill: { r: 'R', name: 'Iron Will', desc: 'Hit stun on you is 30% shorter' },
    counter: { r: 'R', legacy: true, name: 'Counterpunch', desc: 'Blocking a melee hit stings the attacker' },
    adrenaline: { r: 'R', legacy: true, name: 'Adrenaline', desc: '+20% damage and faster recovery below 50% HP' },
    revive: { r: 'L', name: 'Second Life', desc: 'Once a fight, get back up at 30% HP instead of losing' },
    chain: { r: 'L', name: 'Chain Lightning', desc: '25% of your hits zap for bonus damage' },
    doubleSpecial: { r: 'L', name: 'Double Special', desc: 'Specials deal double damage' },
    phoenix: { r: 'L', name: 'Phoenix Aura', desc: 'Regenerate about 2% HP every second' },
    glassCannon: { r: 'L', name: 'Glass Cannon', desc: '+50% damage, but −30% max HP' },
    colossus: { r: 'L', name: 'Colossus', desc: '+30% max HP and you can\'t be knocked back' },
  };

  function newFighter(spec, side) {
    const def = typeof spec === 'number' ? ROSTER[spec] : spec, idx = typeof spec === 'number' ? spec : (def.idx === undefined ? -1 : def.idx);
    const pk = def.perks || {}, rf = def.relicFx || null, qf = def.quirkFx || null;
    const hpMul = (pk.glassCannon ? 0.7 : 1) * (pk.colossus ? 1.3 : 1) * (rf && rf.hpMul ? rf.hpMul : 1) * (qf && qf.hpMul ? qf.hpMul : 1);
    const baseWalk = def.duel
      ? ((def.extreme ? 2.5 : 2.1) + duelCurve(def.stats.speed, def.extreme ? 85 : 42) * (def.extreme ? 3.5 : 2.4))
      : (def.extreme ? Math.min(5.8, 3.4 + Math.max(0, def.stats.speed - 50) * 0.045) : (K.walkBase + def.stats.speed * K.walkPer));
    const startM = Math.max(pk.battleFocus ? 40 : 0, rf && rf.startMeter ? rf.startMeter : 0, qf && qf.startMeter ? qf.startMeter : 0);
    return { revUsed: false, idx, def, pk, rf, qf, side, cd: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], swUsed: false, x: side === 0 ? 300 : 500, y: 0, vx: 0, face: side === 0 ? 1 : -1,
      hp: maxHpOf(def) * hpMul, maxHp: maxHpOf(def) * hpMul, meter: startM, state: 'idle', phase: '', t: 0, pd: [0, 0, 0], move: null, kind: '',
      hitDone: false, think: 20, walkDir: 1, blockT: 0, invuln: 0, alpha: 1, wins: 0, atkId: 0, seenAtk: -1, seenProj: -1, walked: 0,
      walkSpd: baseWalk * (pk.fleet ? 1.25 : 1) * (def.wp && def.wp.spd ? 1 + def.wp.spd : 1) * (def.uf ? def.uf.walkMul : 1) * (rf && rf.walkMul ? rf.walkMul : 1) * (qf && qf.walkMul ? qf.walkMul : 1), brain: null, dmgDealt: 0, jvx: 0, jumpT: 0, strikeX: 0, roundDmgTaken: 0, combo: 0, lowUsed: false, chainQ: null, burnT: 0, burnD: 0, slowT: 0, brkT: 0, shieldT: 0, sigUses: [0, 0, 0],
      bananaCd: qf && qf.banana ? 150 : 0, cloneCd: qf && qf.clone ? 210 : 0 };
  }

  function createMatch(i, j, seed, opts) {
    opts = opts || {};
    const m = { ids: [i, j], seed: seed >>> 0, rng: makeRng(seed), headless: !!opts.headless, events: [],
      f: [newFighter(i, 0), newFighter(j, 1)], projectiles: [], projId: 0, round: 1, clock: 0, phase: 'intro', phaseT: 0,
      tick: 0, atkCounter: 0, winner: -1, roundLog: [], farTicks: 0, fightTicks: 0 };
    for (const f of m.f) if (f.pk.battleFocus) f.meter = 40;
    m.phaseT = m.headless ? 0 : INTRO_T;
    emit(m, { type: 'round', round: 1 });
    return m;
  }

  function createDraftMatch(teamA, teamB, seed, opts) {
    opts = opts || {};
    const m = { ids: [-1, -1], seed: seed >>> 0, rng: makeRng(seed), headless: !!opts.headless, events: [],
      f: [newFighter(teamA[0], 0), newFighter(teamB[0], 1)], projectiles: [], projId: 0, round: 1, clock: 0, phase: 'intro', phaseT: 0,
      tick: 0, atkCounter: 0, winner: -1, roundLog: [], farTicks: 0, fightTicks: 0,
      draft: { teams: [teamA, teamB], idx: [0, 0], extreme: !!opts.extreme, bout: 1, boutLog: [],
        // v0.9.1: draft bouts have no round timer; instead a draw vote after every voteTicks of fight time in a bout
        voteTicks: opts.voteTicks > 0 ? opts.voteTicks : 180 * FPS, boutTicks: 0, nextVoteAt: opts.voteTicks > 0 ? opts.voteTicks : 180 * FPS, votes: [], voteN: 0, draw: false } };
    m.phaseT = m.headless ? 0 : INTRO_T;
    emit(m, { type: 'bout', bout: 1, names: [teamA[0].name, teamB[0].name] });
    return m;
  }

  function createDuelMatch(defA, defB, seed, opts) {
    opts = opts || {};
    const m = { ids: [-1, -1], seed: seed >>> 0, rng: makeRng(seed), headless: !!opts.headless, events: [],
      f: [newFighter(defA, 0), newFighter(defB, 1)], projectiles: [], hazards: [], clones: [], projId: 0,
      round: opts.roundNum || 1, clock: 0, phase: 'intro', phaseT: 0, tick: 0, atkCounter: 0, winner: -1,
      roundLog: [], farTicks: 0, fightTicks: 0,
      duel: { roundNum: opts.roundNum || 1, extreme: !!opts.extreme, roundTicks: opts.roundTicks > 0 ? opts.roundTicks * FPS : Infinity } };
    m.phaseT = m.headless ? 0 : INTRO_T;
    emit(m, { type: 'round', round: m.round });
    return m;
  }

  function emit(m, e) { if (!m.headless) m.events.push(e); }

  function resetRound(m) {
    for (const f of m.f) {
      Object.assign(f, { x: f.side === 0 ? 300 : 500, y: 0, vx: 0, face: f.side === 0 ? 1 : -1, hp: f.maxHp, meter: 0,
        state: 'idle', phase: '', t: 0, move: null, kind: '', hitDone: false, think: 20, blockT: 0, invuln: 0, alpha: 1, seenAtk: -1, seenProj: -1, roundDmgTaken: 0, swUsed: false, cd: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], combo: 0, lowUsed: false, chainQ: null, burnT: 0, slowT: 0, brkT: 0, shieldT: 0, sdUsed: false, noChair: false, chairT: 0, singed: false });
      if (f.pk.battleFocus) f.meter = 40;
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
    const mv = o.move; if (mv.proj || mv.strike) return false;
    const reach = mv.reach || mv.range;
    return reach < 1000 && d < reach + 30;
  }

  function startAttack(m, f, kind, xi) {
    const mv = kind === 'special' ? f.def.sp : kind === 'extra' ? f.def.extra[xi] : kind === 'sig' ? f.def.sigs[xi].mv : kind === 'chain' ? xi : f.def[kind];
    if (kind === 'sig' || kind === 'chain') emit(m, { type: 'special', who: f.side, name: mv.name, slot: mv.slot, chain: kind === 'chain' });
    if (mv.slot !== undefined) { f.sigUses[mv.slot]++; if (mv.rd && mv.rd.shield) f.shieldT = 150; }
    if (kind === 'extra') { f.cd[xi] = mv.type ? 420 : 150; if (mv.selfDestruct) f.sdUsed = true; emit(m, { type: 'special', who: f.side, name: mv.name }); }
    const fs = frameScale(f.def);
    f.state = 'attack'; f.kind = kind; f.move = mv; f.phase = 'startup'; f.t = 0; f.hitDone = false;
    f.pd = [Math.max(3, Math.round(mv.startup * fs)), mv.active, Math.max(6, Math.round(mv.recovery * fs * (f.def.uf ? f.def.uf.recMul : 1) * (f.pk.quickRecovery ? 0.75 : 1) * (f.rf && f.rf.recMul ? f.rf.recMul : 1) * (f.qf && f.qf.rageRec && f.hp < f.maxHp * 0.45 ? f.qf.rageRec : 1) * (f.pk.adrenaline && f.hp < f.maxHp * 0.5 ? 0.8 : 1) * (f.slowT > 0 ? 1.2 : 1)))];
    f.atkId = ++m.atkCounter;
    if (mv.chairThrow) { f.noChair = true; f.chairT = 300; }
    if (kind === 'special') { f.meter = 0; emit(m, { type: 'special', who: f.side, name: mv.name }); }
  }

  function startJump(f, fwd) {
    const dj = f.pk.doubleJump || (f.qf && f.qf.doubleJump);
    f.state = 'jump'; f.t = 0; f.jumpT = dj ? 44 : 36; f.jvx = f.face * fwd;
  }

  // v0.6 Ultimate Fighter brain: sliders + battle plan + personality. Only defs with .uf use it, so roster and champion fights are unchanged.
  const UF_IF = { hpLow: (f) => f.hp < f.maxHp * 0.3, hpHigh: (f) => f.hp > f.maxHp * 0.7, manaFull: (f) => f.meter >= 100, oppRanged: (f, o) => isRanged(o.def),
    oppLow: (f, o) => o.hp < o.maxHp * 0.3, losing: (f, o) => f.hp / f.maxHp < o.hp / o.maxHp - 0.15, cornered: (f) => f.x < WALL_L + 80 || f.x > WALL_R - 80, oppClose: (f, o, d) => d < 120 };
  function ufBrain(f, o, d) {
    const u = f.def.uf, b = { ag: u.ag, far: u.far, risk: u.risk, spAny: u.pers === 'showboat', rush: false, away: false, guard: u.blockAdd + (u.pers === 'calm' ? 0.05 : 0), fired: [] };
    for (let i = 0; i < u.rules.length; i++) {
      const rl = u.rules[i], test = UF_IF[rl.if]; if (!test || !test(f, o, d)) continue;
      b.fired.push(i);
      if (rl.then === 'defensive') { b.ag = Math.max(0.15, b.ag - 0.4); b.guard += 0.15; b.far = Math.min(1, b.far + 0.25); }
      else if (rl.then === 'aggressive') { b.ag = Math.min(1.15, b.ag + 0.4); b.far = Math.max(0, b.far - 0.25); }
      else if (rl.then === 'special') b.spAny = true;
      else if (rl.then === 'rush') { b.rush = true; b.away = false; b.far = 0; }
      else if (rl.then === 'away') { b.away = true; b.rush = false; b.far = 1; }
      else if (rl.then === 'risky') b.risk = 1;
      else if (rl.then === 'safe') { b.risk = 0; b.guard += 0.1; }
    }
    if (u.pers === 'hothead' && f.roundDmgTaken > f.maxHp * 0.25) { b.ag = Math.min(1.15, b.ag + 0.2); b.risk = Math.min(1, b.risk + 0.3); }
    b.guard += (0.5 - b.risk) * 0.16;
    return b;
  }

  function ai(m, f, o) {
    if (!actionable(f)) return;
    const r = m.rng, d = Math.abs(o.x - f.x), st = f.def.stats, b = f.def.uf ? (f.brain || (f.brain = ufBrain(f, o, d))) : null;
    let ranged = isRanged(f.def);
    if (b) ranged = b.rush ? false : b.far > 0.62 && hasProj(f.def) ? true : b.far < 0.38 ? false : ranged;
    if (threatens(o, f, d) && o.atkId !== f.seenAtk) {
      f.seenAtk = o.atkId;
      const defEff = f.def.duel ? duelCurve(st.defence, f.def.extreme ? 90 : 45) * 8.5 : st.defence;
      const blkP = K.blockBase + defEff * K.blockPer + (f.pk.sixthSense ? 0.2 : 0) + (f.def.behave === 'defensive' ? 0.12 : 0) + (b ? b.guard : 0);
      if (r() < (f.def.duel || f.def.extreme ? Math.min(0.52, blkP) : blkP)) { f.state = 'block'; f.blockT = 14 + Math.floor(r() * 12); return; }
    }
    // incoming projectile: block it, jump it, or eat it
    for (const p of m.projectiles) {
      if (p.owner === f.side || p.id <= f.seenProj) continue;
      const gap = (f.x - p.x) * p.dir;
      if (gap > 0 && gap < 170) {
        f.seenProj = p.id;
        const dE = f.def.duel ? duelCurve(st.defence, f.def.extreme ? 90 : 45) * 8.5 : st.defence;
        const sE = f.def.duel ? duelCurve(st.speed, f.def.extreme ? 85 : 42) * 8.5 : st.speed;
        const x = r(), pb0 = K.pBlockBase + dE * K.pBlockPer + (f.pk.sixthSense ? 0.15 : 0), pj0 = K.jumpBase + sE * K.jumpPer + (f.pk.doubleJump || (f.qf && f.qf.doubleJump) ? 0.25 : 0), pb = (f.def.duel || f.def.extreme) ? Math.min(0.42, pb0) : pb0, pj = (f.def.duel || f.def.extreme) ? Math.min(0.38, pj0) : pj0;
        if (x < pb) { f.state = 'block'; f.blockT = 16 + Math.floor(r() * 10); return; }
        if (x < pb + pj && f.state !== 'block') { startJump(f, ranged ? 0 : 2.6); return; }
        break;
      }
    }
    // spell marker under my feet: try to step out
    if (o.state === 'attack' && o.move && o.move.strike && o.phase === 'active' && o.atkId !== f.seenAtk && Math.abs(f.x - o.strikeX) < o.move.radius + 10) {
      f.seenAtk = o.atkId;
      if (r() < 0.25 + st.speed * 0.04) { const away = f.x >= o.strikeX ? 1 : -1; f.state = 'walk'; f.walkDir = away * f.face; f.think = 22; return; }
    }
    if (f.state === 'block') { if (--f.blockT > 0) return; f.state = 'idle'; }
    for (let xi = 0; xi < f.cd.length; xi++) if (f.cd[xi] > 0) f.cd[xi]--;
    if (f.chainQ) { const q = f.chainQ; f.chainQ = null; return startAttack(m, f, 'chain', q); }
    if (f.def.sigs) for (let xi = 0; xi < f.def.sigs.length; xi++) { const g = f.def.sigs[xi], gr = g.mv.reach || g.mv.range;
      if (g.trig === 'lowhp' && !f.lowUsed && f.hp < f.maxHp * g.need && d <= gr) { f.lowUsed = true; return startAttack(m, f, 'sig', xi); }
      if (g.trig === 'combo' && f.combo >= g.need && d <= gr) { f.combo = 0; return startAttack(m, f, 'sig', xi); } }
    if (--f.think > 0) return;
    const spT = f.def.duel ? duelCurve(st.speed, f.def.extreme ? 85 : 42) * 10 : st.speed;
    f.think = Math.max(4, Math.round((16 - spT) * 0.9 + r() * 10));
    if (b) { f.brain = ufBrain(f, o, d); Object.assign(b, f.brain); }
    const sp = f.def.sp, lr = f.def.light.range, hr = f.def.heavy.range, ag = b ? b.ag : f.def.aggr;
    if (!f.noChair && f.meter >= (sp.need || 100) && d <= sp.range && r() < (b && b.spAny ? 0.95 : 0.6)) return startAttack(m, f, 'special');
    if (b && b.spAny && f.meter >= 100 && d > sp.range) { f.state = 'walk'; f.walkDir = 1; return; }
    if (f.def.extra) for (let xi = 0; xi < f.def.extra.length; xi++) { const xm = f.def.extra[xi]; if (xm.selfDestruct && f.sdUsed) continue; if (f.cd[xi] <= 0 && (xm.reach || xm.range) >= d && r() < 0.3) return startAttack(m, f, 'extra', xi); }
    const wallBehind = (f.face === 1 && f.x < WALL_L + 60) || (f.face === -1 && f.x > WALL_R - 60);
    let act;
    if (ranged) {
      const meleeL = lr < 1000, meleeH = hr < 1000;
      if (d < 150) {
        if (wallBehind && r() < 0.5) { startJump(f, 4.6); return; } // hop over to escape the corner
        act = pick(r, [['back', wallBehind ? 0.15 : 2.4], ['light', meleeL && d <= lr + 4 ? 1.6 : 0.6], ['heavy', meleeH && d <= hr + 4 ? 1.4 : 0.4], ['block', 0.14 * st.defence]]);
      } else if (d < 480) act = pick(r, [['light', 2 * ag * (meleeL ? 0.2 : 1)], ['heavy', 1.4 * ag * (meleeH ? 0.2 : 1) * (b ? 0.6 + 0.8 * b.risk : 1)], ['back', (d < 240 && !wallBehind ? 1.2 : 0.15) * (b ? 0.4 + b.far * 1.2 : 1)], ['in', (meleeL && meleeH ? 0.2 : 0.1) * (b ? 0.3 + (1 - b.far) * 1.7 : 1)], ['wait', 0.5]]);
      else act = pick(r, [['in', 1.4 * (b ? 0.5 + (1 - b.far) : 1)], ['light', meleeL ? 0 : 1], ['heavy', meleeH ? 0 : 0.6]]);
    } else {
      const chase = isRanged(o.def);
      const hm = hr < 1000, lm = lr < 1000;
      const far = b ? b.far : 0.5, rk = b ? b.risk : 0.5, inM = b ? 1.6 - far * 1.3 : 1;
      if (lm && d <= lr + 4) act = pick(r, [['light', 3 * ag], ['heavy', hm ? 2.2 * ag * (b ? 0.6 + 0.8 * rk : 1) : 0], ['block', 0.16 * st.defence * (b ? 1.5 - rk : 1)], ['back', (chase ? 0.2 : 0.7) + (f.def.behave === 'keepaway' ? 1.2 : 0) + (b ? far * far * 3.2 : 0)], ['wait', 0.5]]);
      else if (hm && d <= hr + 4) act = pick(r, [['heavy', 2 * ag * (b ? 0.6 + 0.8 * rk : 1)], ['in', 1.8 * inM], ['wait', 0.7], ['back', 0.35 + (b ? far * 1.2 : 0)], ['light', lm ? 0 : 0.6]]);
      else act = pick(r, [['in', (3 * ag + 1 + (chase ? 1.2 : 0)) * inM], ['jumpin', (chase && d > 200 ? 0.5 : 0) + (b && d > 200 ? rk * 0.4 : 0)], ['wait', 0.7 + (b ? far * 1.2 : 0)], ['back', (chase ? 0 : 0.35) + (b && d < 260 ? far * 1.4 : 0)],
        ['light', lr > 1000 ? 1.2 : 0], ['heavy', hr > 1000 ? 0.8 : 0]]);
    }
    if (b && b.rush && d > lr + 4 && lr < 1000 && (act === 'back' || act === 'wait')) act = 'in';
    if (b && b.away && d < 220 && (act === 'in' || act === 'wait')) act = wallBehind ? act : 'back';
    if (act === 'light' || act === 'heavy') startAttack(m, f, act);
    else if (act === 'block') { f.state = 'block'; f.blockT = 10 + Math.floor(r() * 14); }
    else if (act === 'in' || act === 'back') { f.state = 'walk'; f.walkDir = act === 'in' ? 1 : -1; }
    else if (act === 'jumpin') startJump(f, 3.6);
    else f.state = 'idle';
  }

  function advance(m, f, o) {
    if (f.invuln > 0) f.invuln--;
    if (f.noChair && --f.chairT <= 0) { f.noChair = false; emit(m, { type: 'smoke', x: f.x }); }
    switch (f.state) {
      case 'walk': {
        if (f.walkDir > 0 && Math.abs(o.x - f.x) <= MIN_GAP + 2) { f.state = 'idle'; break; } // already touching: stop, don't shove
        const dx = f.face * f.walkDir * f.walkSpd * (f.walkDir < 0 ? 0.75 : 1) * (f.slowT > 0 ? 0.7 : 1) * (f.noChair ? 0.45 : 1);
        f.x += dx; f.walked += Math.abs(dx);
        break;
      }
      case 'jump': {
        f.t++; f.x += f.jvx; f.y = Math.sin(Math.PI * Math.min(1, f.t / f.jumpT)) * (f.pk.doubleJump || (f.qf && f.qf.doubleJump) ? 150 : 110);
        if (f.t >= f.jumpT) { f.y = 0; f.state = 'idle'; f.think = 3; }
        break;
      }
      case 'hit': case 'blockstun': if (--f.t <= 0) { f.state = 'idle'; f.think = 4; } if (f.y > 0) f.y = Math.max(0, f.y - 6); break;
      case 'down': if (--f.t <= 0) { f.state = 'idle'; f.invuln = 12; f.think = 6; } break;
      case 'attack': advanceAttack(m, f, o); break;
    }
  }

  function spawnProj(m, f, mv, kind) {
    m.projectiles.push({ id: ++m.projId, owner: f.side, x: f.x + f.face * 46, y: mv.py || 104, dir: f.face, speed: mv.speed, mv, kind, size: mv.size || 30, life: 160, special: !!mv.type });
    emit(m, { type: 'proj', who: f.side, kind });
  }

  function advanceAttack(m, f, o) {
    const mv = f.move, type = mv.type || '';
    f.t++;
    if (f.phase === 'startup') {
      if (type === 'teleport') { f.invuln = 2; f.alpha = Math.max(0, 1 - f.t / f.pd[0]); }
      if (f.t >= f.pd[0]) {
        f.phase = 'active'; f.t = 0;
        if (mv.proj && type !== 'barrage' && !mv.shots) spawnProj(m, f, mv, mv.proj);
        else if (mv.strike) { f.strikeX = o.x; emit(m, { type: 'mark', who: f.side, x: o.x, kind: type }); }
        else if (type === 'teleport') {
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
      if ((type === 'barrage' || mv.shots) && (mv.shots ? mv.shots.indexOf(f.t) >= 0 : (f.t === 1 || f.t === 7 || f.t === 13))) spawnProj(m, f, mv, 'bullet');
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
        o.hp -= dmg; o.roundDmgTaken += dmg; o.y = 0; o.state = 'down'; o.t = 46; f.dmgDealt += dmg;
        o.meter = Math.min(100, o.meter + dmg * 0.8);
        emit(m, { type: 'hit', x: o.x, y: 10, big: true, slam: true, blocked: false, dmg, who: f.side });
      }
      if (f.t >= tt) { f.phase = 'recovery'; f.t = 0; }
      return;
    }
    if (f.phase === 'recovery') { f.y = 0; if (f.t >= f.pd[2]) { if (mv.selfDestruct) { f.state = 'down'; f.t = 70; f.phase = ''; f.singed = true; emit(m, { type: 'smoke', x: f.x }); } else { f.state = 'idle'; f.phase = ''; f.think = 3; } } }
  }

  const powerMul = (f) => f.def.duel
    ? ((f.def.extreme ? 0.95 : 0.72) + duelCurve(f.def.stats.power, f.def.extreme ? 90 : 45) * (f.def.extreme ? 1.65 : 1.08))
    : (f.def.extreme ? (1.55 + f.def.stats.power * 0.04) : (K.powBase + f.def.stats.power * K.powPer));
  const defMul = (o) => o.def.duel
    ? Math.max(0.46, (o.def.extreme ? 1.18 : 1.16) - duelCurve(o.def.stats.defence, o.def.extreme ? 95 : 48) * 0.62)
    : (o.def.extreme ? Math.max(0.45, 0.92 - Math.max(0, o.def.stats.defence - 50) * 0.008) : (K.defBase - o.def.stats.defence * K.defPer));
  const specialMul = (f) => f.def.duel
    ? ((f.def.extreme ? 0.90 : 0.80) + duelCurve(f.def.stats.special, f.def.extreme ? 85 : 42) * (f.def.extreme ? 1.25 : 0.85))
    : (f.def.extreme ? (1.1 + f.def.stats.special * 0.014) : (K.spBase + f.def.stats.special * K.spPer));
  const untouchable = (o) => o.state === 'ko' || o.state === 'down' || o.state === 'thrown' || o.invuln > 0;

  function collectHits(m, f, o, hits) {
    if (f.state !== 'attack' || f.phase !== 'active' || untouchable(o)) return;
    const mv = f.move, type = mv.type || '';
    if (mv.proj) return;
    if (mv.strike) {
      if (mv.strike.indexOf(f.t) < 0) return;
      emit(m, { type: 'strike', who: f.side, x: f.strikeX, kind: type });
      if (Math.abs(o.x - f.strikeX) < mv.radius && o.y < 60) hits.push({ att: f, def: o, mv, special: true, heavy: true });
      return;
    }
    if (mv.every) { if (f.t % mv.every !== 0) return; }
    else if (f.hitDone) return;
    const d = Math.abs(o.x - f.x), reach = (mv.reach || mv.range) + (f.pk.longReach && !mv.type ? 14 : 0) + (f.def.wp && f.def.wp.reach && !mv.type ? f.def.wp.reach : 0);
    if (d > reach || (!mv.radial && (o.x - f.x) * f.face < -12)) return;
    if (type === 'grab' && o.y > 20) return;
    if (!mv.every) f.hitDone = true;
    hits.push({ att: f, def: o, mv, special: !!mv.type, grab: type === 'grab', heavy: f.kind !== 'light', heavyNormal: f.kind === 'heavy' });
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
    // v0.5: rare lucky dodges and critical hits; agile (high-speed) fighters get slightly bigger swings
    const agi = (x) => Math.max(0, Math.min(K.agiTo, x.def.stats.speed) - K.agiFrom);
    const qDodge = o.qf && o.qf.dodgeAdd ? o.qf.dodgeAdd : 0;
    const dodgeP = Math.min(0.40, K.dodgeBase + agi(o) * K.dodgePer + (o.rf && o.rf.dodgeAdd ? o.rf.dodgeAdd : 0) + qDodge);
    if (!blocked && !mv.strike && !mv.unblockable && m.rng() < dodgeP) {
      o.invuln = Math.max(o.invuln, 8);
      emit(m, { type: 'dodge', x: o.x, who: o.side });
      return;
    }
    const qCrit = f.qf && f.qf.critAdd ? f.qf.critAdd : 0;
    let isCrit = !blocked && m.rng() < Math.min(0.45, K.critBase + agi(f) * K.critPer + (f.rf && f.rf.critAdd ? f.rf.critAdd : 0) + qCrit);
    const wp = f.def.wp || null;
    let dmg = mv.dmg * powerMul(f) * defMul(o) * (h.special ? specialMul(f) : 1) * (0.9 + m.rng() * 0.2);
    const fp = f.pk, op = o.pk;
    if (isCrit) dmg *= K.critMul + agi(f) * K.critMulPer;
    if (f.def.uf) dmg *= f.def.uf.dmgMul; if (o.def.uf) dmg *= o.def.uf.takeMul;
    if (fp.crit && m.rng() < 0.12) dmg *= 1.6;
    if (wp) { if (wp.dmg) dmg *= wp.dmg; if (wp.crit && !blocked && m.rng() < wp.crit) { dmg *= 1.6; isCrit = true; } }
    if (fp.projDmg && h.proj) dmg *= 1.3;
    if (fp.heavyHands && h.heavyNormal) dmg *= 1.25;
    if (fp.rage && f.hp < f.maxHp * 0.4) dmg *= 1.3;
    if (op.ironSkin) dmg *= 0.88;
    if (fp.glassCannon) dmg *= 1.5;
    if (fp.doubleSpecial && h.special) dmg *= 2;
    if (fp.adrenaline && f.hp < f.maxHp * 0.5) dmg *= 1.2;
    if (fp.chain && !blocked && m.rng() < 0.25) dmg += 4 * powerMul(f);
    if (o.brkT > 0) dmg *= 1.2;
    if (o.shieldT > 0) dmg *= 0.6;
    if (f.rf) {
      if (f.rf.dmgMul && f.rf.dmgMul !== 1) dmg *= f.rf.dmgMul;
      if (f.rf.bigMul && f.rf.bigMul !== 1 && (h.heavyNormal || h.special)) dmg *= f.rf.bigMul;
      if (f.rf.rageDmg && f.hp < f.maxHp * 0.4) dmg *= (1 + f.rf.rageDmg);
      if (f.rf.chainChance && !blocked && m.rng() < f.rf.chainChance) dmg += 4 * powerMul(f);
    }
    if (o.rf && o.rf.takeMul && o.rf.takeMul !== 1) dmg *= o.rf.takeMul;
    if (f.qf) {
      if (f.qf.dmgMul && f.qf.dmgMul !== 1) dmg *= f.qf.dmgMul;
      if (f.qf.rageDmg && f.hp < f.maxHp * 0.45) dmg *= (1 + f.qf.rageDmg);
    }
    if (o.qf && o.qf.takeMul && o.qf.takeMul !== 1) dmg *= o.qf.takeMul;
    const dir = mv.radial || mv.strike ? (o.x >= (mv.strike ? f.strikeX : f.x) ? 1 : -1) : h.proj ? h.dir : f.face;
    if (blocked) {
      if (op.counter && !h.proj && !mv.strike) { f.hp -= dmg * 0.25; o.dmgDealt += dmg * 0.25; }
      dmg *= K.blockTaken + (wp && wp.brk ? wp.brk : 0) + (o.brkT > 0 ? 0.15 : 0); o.hp -= dmg; o.state = 'blockstun'; o.t = 10; o.vx = dir * 3;
      o.meter = Math.min(100, o.meter + 3); f.meter = Math.min(100, f.meter + 2);
    } else {
      const noKb = op.colossus || (o.qf && o.qf.noKnock);
      const kbMul = (fp.knockback ? 1.6 : 1) * (f.qf && f.qf.knockMul ? f.qf.knockMul : 1);
      o.hp -= dmg; o.state = 'hit'; o.t = Math.round(mv.stun * (op.ironWill ? 0.7 : 1) * (wp && wp.stn ? 1 + wp.stn : 1)); o.vx = noKb ? 0 : dir * mv.knock * 0.35 * kbMul; o.alpha = 1;
      o.phase = ''; o.move = null;
      const mRate = f.def.duel
        ? (0.72 + duelCurve(f.def.stats.special, f.def.extreme ? 85 : 42) * 1.15)
        : (f.def.extreme ? (1.3 + Math.max(0, f.def.stats.special - 50) * 0.018) : (K.meterBase + f.def.stats.special * K.meterPer));
      f.meter = Math.min(100, f.meter + dmg * (f.def.duel ? (f.def.extreme ? 0.55 : 0.95) : (f.def.extreme ? 0.35 : 1.2)) * mRate * (f.rf && f.rf.meterMul ? f.rf.meterMul : 1) * (f.qf && f.qf.meterMul ? f.qf.meterMul : 1));
      if (mv.sigHeal) f.hp = Math.min(f.maxHp, f.hp + dmg * mv.sigHeal);
      o.meter = Math.min(100, o.meter + dmg * (o.def.duel ? (o.def.extreme ? 0.38 : 0.68) : (o.def.extreme ? 0.25 : 0.8)) * (o.rf && o.rf.meterMul ? o.rf.meterMul : 1) * (o.qf && o.qf.meterMul ? o.qf.meterMul : 1));
      if (mv.type === 'dash' && f.state === 'attack') { f.phase = 'recovery'; f.t = 0; }
      if (mv.type === 'drain') f.hp = Math.min(f.maxHp, f.hp + dmg * 0.4);
      if (fp.lifesteal) f.hp = Math.min(f.maxHp, f.hp + dmg * 0.15);
      if (f.rf && f.rf.lifesteal) f.hp = Math.min(f.maxHp, f.hp + dmg * f.rf.lifesteal);
      if (f.qf && f.qf.lifesteal) f.hp = Math.min(f.maxHp, f.hp + dmg * f.qf.lifesteal);
      if (wp && wp.ls) f.hp = Math.min(f.maxHp, f.hp + dmg * wp.ls);
      f.combo++; o.combo = 0;
      const rd = mv.rd; if (rd) { if (rd.burn) { o.burnT = 180; o.burnD = dmg * rd.burn / 180; o.burnBy = f.side; } if (rd.slow) o.slowT = 150; if (rd.brk) o.brkT = 240; }
      if (mv.chainMv && !f.chainQ && f.chainAtk !== f.atkId) { f.chainAtk = f.atkId; f.chainQ = mv.chainMv; }
      if (fp.manaBurn) o.meter = Math.max(0, o.meter - 15);
      if (op.thorns && !h.proj && !mv.strike) { f.hp -= dmg * 0.2; o.dmgDealt += dmg * 0.2; }
      if (o.rf && o.rf.thorns && !h.proj && !mv.strike) { f.hp -= dmg * o.rf.thorns; o.dmgDealt += dmg * o.rf.thorns; }
      if (o.qf && o.qf.thorns && !h.proj && !mv.strike) { f.hp -= dmg * o.qf.thorns; o.dmgDealt += dmg * o.qf.thorns; }
    }
    o.roundDmgTaken += dmg;
    f.dmgDealt += dmg;
    emit(m, { type: 'hit', x: h.proj ? h.px : mv.strike ? o.x : o.x - dir * 8, y: mv.anim === 'sweep' ? 30 : mv.strike ? 90 : 115, blocked, big: (h.heavy || isCrit) && !blocked, crit: isCrit, dmg, who: f.side, kind: h.kind });
  }

  function projectileTick(m, hits) {
    const ps = m.projectiles;
    for (const p of ps) { p.x += p.dir * p.speed; p.life--; }
    for (let i = 0; i < ps.length; i++) for (let k = i + 1; k < ps.length; k++) {
      if (ps[i].life > 0 && ps[k].life > 0 && ps[i].owner !== ps[k].owner && Math.abs(ps[i].x - ps[k].x) < 30) {
        if (ps[i].mv.noClash || ps[k].mv.noClash) continue; // v0.8.3 bombs and minigun rounds fly through other shots
        if (ps[i].kind !== 'spirit' && !ps[i].mv.noClash) ps[i].life = 0; if (ps[k].kind !== 'spirit' && !ps[k].mv.noClash) ps[k].life = 0;
        emit(m, { type: 'clash', x: ps[i].x });
      }
    }
    for (const p of ps) {
      if (p.life <= 0) continue;
      const o = m.f[1 - p.owner];
      if (untouchable(o) || o.y > 40) continue;
      if (Math.abs(o.x - p.x) < p.size) {
        p.life = 0;
        hits.push({ att: m.f[p.owner], def: o, mv: p.mv, special: p.special, proj: true, heavy: p.special || p.mv.dmg >= 8, px: p.x, dir: p.dir, kind: p.kind });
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
    m.roundLog.push({ round: m.round, winner, how, hp: hpPct, clock: m.clock, flawless: m.f[winner].roundDmgTaken === 0 });
    m.phase = 'roundEnd'; m.phaseT = m.headless ? 0 : ROUND_END_T;
    m.projectiles.length = 0;
    emit(m, { type: how, winner, round: m.round, flawless: m.f[winner].roundDmgTaken === 0 });
  }

  function fightTick(m) {
    const [a, b] = m.f;
    for (const f of m.f) {
      const o = m.f[1 - f.side];
      const busy = f.state === 'thrown' || f.state === 'down' || f.state === 'ko' || f.state === 'jump' || (f.state === 'attack' && f.phase !== 'recovery');
      if (!busy && Math.abs(o.x - f.x) > 2) f.face = o.x > f.x ? 1 : -1;
      if (f.def.magic && f.meter < 100) f.meter = Math.min(100, f.meter + K.mana * (f.rf && f.rf.meterMul ? f.rf.meterMul : 1));
      if (f.pk.phoenix && f.hp > 0 && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.02 / 60);
      if (f.rf && f.rf.regen && f.hp > 0 && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * f.rf.regen / 60);
      if (f.pk.fastMana && f.meter < 100) f.meter = Math.min(100, f.meter + 0.12);
    }
    if (m.clock & 1) { ai(m, b, a); ai(m, a, b); } else { ai(m, a, b); ai(m, b, a); }
    advance(m, a, b); advance(m, b, a);
    const hits = [];
    collectHits(m, a, b, hits); collectHits(m, b, a, hits);
    projectileTick(m, hits);
    for (const h of hits) applyHit(m, h);
    if (m.duel) {
      // Quirk: Banana Thrower & Clone Double
      for (const f of m.f) {
        if (!f.qf || f.hp <= 0) continue;
        const o = m.f[1 - f.side];
        if (f.qf.banana) {
          if (--f.bananaCd <= 0) {
            f.bananaCd = 280 + Math.floor(m.rng() * 90);
            const bx = Math.max(WALL_L + 35, Math.min(WALL_R - 35, f.x + f.face * (85 + m.rng() * 95)));
            if (m.hazards.length < 4) {
              m.hazards.push({ type: 'banana', owner: f.side, x: bx, life: 360 });
              emit(m, { type: 'banana', x: bx, who: f.side });
            }
          }
        }
        if (f.qf.clone) {
          if (--f.cloneCd <= 0) {
            f.cloneCd = 340 + Math.floor(m.rng() * 70);
            m.clones.push({ owner: f.side, x: f.x, dir: f.face, speed: 6.4, life: 60, hit: false, col: (f.def.look && f.def.look.main) || '#c98bff' });
            emit(m, { type: 'clone', x: f.x, who: f.side });
          }
        }
      }
      for (const hz of m.hazards) {
        hz.life--;
        const o = m.f[1 - hz.owner];
        if (hz.life > 0 && !untouchable(o) && o.y < 14 && Math.abs(o.x - hz.x) < 26) {
          hz.life = 0;
          const slipDmg = 4.5 * defMul(o);
          o.hp -= slipDmg; o.roundDmgTaken += slipDmg; m.f[hz.owner].dmgDealt += slipDmg;
          o.state = 'down'; o.t = 34; o.vx = -o.face * 4.5; o.phase = ''; o.move = null;
          emit(m, { type: 'slip', x: o.x, who: o.side, dmg: slipDmg });
        }
      }
      m.hazards = m.hazards.filter((hz) => hz.life > 0);
      for (const cl of m.clones) {
        cl.x += cl.dir * cl.speed; cl.life--;
        const o = m.f[1 - cl.owner];
        if (!cl.hit && cl.life > 0 && !untouchable(o) && o.y < 40 && Math.abs(o.x - cl.x) < 36) {
          cl.hit = true; cl.life = 8;
          const att = m.f[cl.owner];
          const blocked = (o.state === 'block' || o.state === 'blockstun');
          let cdmg = 7.5 * powerMul(att) * defMul(o) * (blocked ? 0.2 : 1);
          o.hp -= cdmg; o.roundDmgTaken += cdmg; att.dmgDealt += cdmg;
          if (!blocked) { o.state = 'hit'; o.t = 12; o.vx = cl.dir * 3.2; o.phase = ''; o.move = null; }
          emit(m, { type: 'hit', x: o.x, y: 100, blocked, big: false, dmg: cdmg, who: cl.owner, kind: 'clone' });
        }
      }
      m.clones = m.clones.filter((cl) => cl.life > 0 && cl.x > 0 && cl.x < 800);
    }
    physics(m);
    for (const f of m.f) { if (f.slowT > 0) f.slowT--; if (f.brkT > 0) f.brkT--; if (f.shieldT > 0) f.shieldT--; if (f.burnT > 0 && f.hp > 0) { f.burnT--; f.hp -= f.burnD; f.roundDmgTaken += f.burnD; m.f[1 - f.side].dmgDealt += f.burnD; } }
    for (const f of m.f) if (f.pk.secondWind && !f.swUsed && f.hp > 0 && f.hp < f.maxHp * 0.25) { f.swUsed = true; f.hp += f.maxHp * 0.25; emit(m, { type: 'special', who: f.side, name: 'Second Wind' }); }
    m.clock++; m.fightTicks++; if (Math.abs(a.x - b.x) > FAR) m.farTicks++;
    for (const f of [a, b]) if (f.hp <= 0 && f.pk.revive && !f.revUsed) { f.revUsed = true; f.hp = f.maxHp * 0.3; emit(m, { type: 'special', who: f.side, name: 'Second Life' }); }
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
    if (m.draft) {
      const d = m.draft;
      d.boutTicks++;
      if (d.boutTicks >= d.nextVoteAt && a.hp > 0 && b.hp > 0) {
        d.nextVoteAt = d.boutTicks + d.voteTicks; // if continued, ask again after another full interval
        d.voteN++;
        m.phase = 'vote';
        emit(m, { type: 'vote', n: d.voteN, bout: d.bout });
      }
      return;
    }
    const limitTicks = m.duel ? m.duel.roundTicks : ROUND_TICKS;
    if (m.clock >= limitTicks) {
      const pa = a.hp / a.maxHp, pb = b.hp / b.maxHp;
      let w, how = 'time';
      if (Math.abs(pa - pb) < 1e-9) { w = m.rng() < 0.5 ? 0 : 1; how = 'decision'; } else w = pa > pb ? 0 : 1;
      endRound(m, w, how);
    }
  }

  // both players voted draw: both current fighters are eliminated; each side sends its next fighter (fresh)
  function applyDraw(m) {
    const d = m.draft, a = m.f[0], b = m.f[1];
    d.boutLog.push({ bout: d.bout, draw: true, winnerSide: -1, aName: a.def.name, bName: b.def.name, aHp: Math.round(Math.max(0, a.hp)), aMaxHp: Math.round(a.maxHp), bHp: Math.round(Math.max(0, b.hp)), bMaxHp: Math.round(b.maxHp) });
    d.idx[0]++; d.idx[1]++;
    const aOut = d.idx[0] >= d.teams[0].length, bOut = d.idx[1] >= d.teams[1].length;
    m.projectiles.length = 0;
    emit(m, { type: 'voteEnd', n: d.voteN, outcome: 'draw' });
    if (aOut || bOut) {
      d.draw = aOut && bOut; m.winner = d.draw ? -1 : aOut ? 1 : 0; m.phase = 'over';
      emit(m, { type: 'over', winner: m.winner, draw: d.draw });
      return;
    }
    d.bout++; m.round++;
    m.f[0] = newFighter(d.teams[0][d.idx[0]], 0); m.f[1] = newFighter(d.teams[1][d.idx[1]], 1);
    m.clock = 0; d.boutTicks = 0; d.nextVoteAt = d.voteTicks;
    m.phase = 'intro'; m.phaseT = m.headless ? 0 : 95;
    emit(m, { type: 'bout', bout: d.bout, draw: true, names: [m.f[0].def.name, m.f[1].def.name] });
  }
  // record a draw-vote decision (index = vote number - 1). Decisions are applied by step() at the paused tick.
  function setVote(m, idx, outcome) { if (m.draft && (outcome === 'draw' || outcome === 'continue')) m.draft.votes[idx] = outcome; }

  function step(m) {
    m.tick++;
    if (m.phase === 'intro') {
      if (--m.phaseT <= 0) { m.phase = 'fight'; emit(m, { type: 'fight' }); }
      return;
    }
    if (m.phase === 'fight') { fightTick(m); return; }
    if (m.phase === 'vote') {
      // paused for the draw vote: only a recorded decision for this vote moves the sim on
      const d = m.draft, dec = d && d.votes[d.voteN - 1];
      if (!dec) return;
      if (dec === 'draw') applyDraw(m); else { m.phase = 'fight'; emit(m, { type: 'voteEnd', n: d.voteN, outcome: 'continue' }); }
      return;
    }
    if (m.phase === 'roundEnd') {
      for (const f of m.f) {
        if (f.state === 'ko') { f.t++; f.x += f.vx; f.vx *= 0.9; f.x = Math.min(WALL_R, Math.max(WALL_L, f.x)); }
        else {
          if (f.state === 'attack' || f.state === 'hit' || f.state === 'blockstun' || f.state === 'walk' || f.state === 'block' || f.state === 'jump') { f.state = 'idle'; f.phase = ''; }
          if (f.state === 'thrown') { f.state = 'down'; f.t = 40; f.y = 0; }
          if (f.state === 'down' && --f.t <= 0) f.state = 'idle';
          f.y = 0; f.alpha = 1; f.x += f.vx; f.vx *= 0.82;
        }
      }
      const last = m.roundLog[m.roundLog.length - 1];
      if (m.f[last.winner].state === 'idle') m.f[last.winner].state = 'win';
      if (--m.phaseT <= 0) {
        if (m.draft) {
          const w = last.winner, l = 1 - w, wf = m.f[w], lf = m.f[l];
          const keepHp = Math.max(1, wf.hp);
          m.draft.boutLog.push({ bout: m.draft.bout, winnerSide: w, winnerName: wf.def.name, loserName: lf.def.name, how: last.how, winnerHp: Math.round(keepHp), winnerMaxHp: Math.round(wf.maxHp) });
          m.draft.idx[l]++;
          if (m.draft.idx[l] >= m.draft.teams[l].length) {
            m.winner = w; m.phase = 'over'; emit(m, { type: 'over', winner: w });
          } else {
            m.draft.bout++; m.round++;
            const keepMeter = wf.meter;
            Object.assign(wf, { x: w === 0 ? 300 : 500, y: 0, vx: 0, face: w === 0 ? 1 : -1, hp: keepHp, meter: keepMeter,
              state: 'idle', phase: '', t: 0, move: null, kind: '', hitDone: false, think: 20, blockT: 0, invuln: 0, alpha: 1,
              seenAtk: -1, seenProj: -1, roundDmgTaken: 0, cd: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], combo: 0, chainQ: null,
              burnT: 0, slowT: 0, brkT: 0, shieldT: 0, noChair: false, chairT: 0, singed: false });
            m.f[l] = newFighter(m.draft.teams[l][m.draft.idx[l]], l);
            m.projectiles.length = 0; m.clock = 0; m.draft.boutTicks = 0; m.draft.nextVoteAt = m.draft.voteTicks;
            m.phase = 'intro'; m.phaseT = m.headless ? 0 : 95;
            emit(m, { type: 'bout', bout: m.draft.bout, winnerSide: w, stayHp: Math.round(keepHp), nextSide: l, nextName: m.f[l].def.name, names: [m.f[0].def.name, m.f[1].def.name] });
          }
        } else if (m.duel) {
          m.winner = last.winner; m.phase = 'over'; emit(m, { type: 'over', winner: m.winner });
        } else if (m.f[0].wins >= 2 || m.f[1].wins >= 2 || m.round >= MAX_ROUNDS) {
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

  // ---------- odds, bonus bets and scout insights (all from the same simulation) ----------
  const HOUSE_EDGE = 0.05, MIN_BONUS_P = 0.04; // bonus bets are only offered when the sims give them a real chance
  function oddsFromProb(p) {
    const pc = Math.min(0.99, Math.max(0.02, p));
    return Math.max(1.01, Math.floor((1 / pc) * (1 - HOUSE_EDGE) * 100) / 100);
  }
  // compact record of one finished match
  function recordOf(m) {
    const last = m.roundLog[m.roundLog.length - 1];
    return { w: m.winner, ko: last.how === 'ko', time: m.roundLog.some((r) => r.how !== 'ko'),
      flaw: [m.roundLog.some((r) => r.winner === 0 && r.flawless), m.roundLog.some((r) => r.winner === 1 && r.flawless)],
      far: m.fightTicks ? m.farTicks / m.fightTicks : 0, r1: m.roundLog[0].winner, rounds: m.roundLog.length };
  }
  const BET_TYPES = {
    win: { name: 'Winner', desc: (n) => n + ' wins the match' },
    ko: { name: 'Wins by K.O.', desc: (n) => n + ' wins and the final round ends in a K.O.' },
    flawless: { name: 'Flawless round', desc: (n) => n + ' wins a round without taking any damage' },
    time: { name: 'Goes to time', desc: () => 'At least one round goes the full 30 seconds' },
  };
  function betWins(type, pick, rec) {
    if (type === 'win') return rec.w === pick;
    if (type === 'ko') return rec.w === pick && rec.ko;
    if (type === 'flawless') return rec.flaw[pick];
    if (type === 'time') return rec.time;
    return false;
  }
  function summarise(recs, names) {
    const n = recs.length, cnt = (fn) => recs.reduce((s, r) => s + (fn(r) ? 1 : 0), 0);
    const prob = (k) => (k + 1) / (n + 2);
    const out = { n, p: [], odds: [], bets: {} };
    const w0 = cnt((r) => r.w === 0);
    out.p = [prob(w0), 1 - prob(w0)]; out.odds = [oddsFromProb(out.p[0]), oddsFromProb(out.p[1])];
    for (const type of Object.keys(BET_TYPES)) {
      out.bets[type] = [0, 1].map((side) => { const p = prob(cnt((r) => betWins(type, side, r))); return { p, odds: oddsFromProb(p), avail: type === 'win' || (p >= MIN_BONUS_P && p <= 0.96) }; });
    }
    // scout insights: true statements taken straight from these simulations
    const ins = [];
    const pct = (a, b) => Math.round((a / b) * 100);
    const far = recs.filter((r) => r.far > 0.5), close = recs.filter((r) => r.far < 0.2);
    if (far.length >= 30) { const w = far.filter((r) => r.w === 0).length, lead = w * 2 >= far.length ? 0 : 1; ins.push(`Fights that stay at long range (${far.length} of ${n} sims): ${names[lead]} wins ${pct(lead === 0 ? w : far.length - w, far.length)}%.`); }
    if (close.length >= 30) { const w = close.filter((r) => r.w === 0).length, lead = w * 2 >= close.length ? 0 : 1; ins.push(`Fights that stay up close (${close.length} of ${n} sims): ${names[lead]} wins ${pct(lead === 0 ? w : close.length - w, close.length)}%.`); }
    for (const s of [0, 1]) { const r1 = recs.filter((r) => r.r1 === s); if (r1.length >= 30) ins.push(`When ${names[s]} takes round 1 (${r1.length} sims), they win the match ${pct(r1.filter((r) => r.w === s).length, r1.length)}% of the time.`); }
    ins.push(`${pct(cnt((r) => r.time), n)}% of sims had a round go to the timer; ${pct(cnt((r) => r.rounds === 3), n)}% went to a deciding round 3.`);
    for (const s of [0, 1]) { const wins = recs.filter((r) => r.w === s); if (wins.length >= 30) ins.push(`When ${names[s]} wins, ${pct(wins.filter((r) => r.ko).length, wins.length)}% of the time they finish with a K.O.`); }
    out.insights = ins;
    return out;
  }
  function estimate(i, j, n, seedFn) {
    const recs = []; for (let k = 0; k < n; k++) recs.push(recordOf(simulateMatch(i, j, seedFn())));
    const nm = (x) => (typeof x === 'number' ? ROSTER[x] : x).name;
    return summarise(recs, [nm(i), nm(j)]);
  }

  return { FREE_FROM, isFree, K, SP, SIM_VERSION, PERKS, ROSTER, BASE_COUNT, BOSS_IDX, FPS, ROUND_TICKS, WALL_L, WALL_R, HOUSE_EDGE, BET_TYPES, makeRng, createMatch, createDraftMatch, createDuelMatch, setVote, step, simulateMatch, estimate, summarise, recordOf, betWins, oddsFromProb, maxHpOf, isRanged };
});
