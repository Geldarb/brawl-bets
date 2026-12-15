/* Brawl Bets - cartoon fighter rendering (skeletal poses with easing) and arenas. */
(function () {
  'use strict';
  const OUT = '#16121f';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = {
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    outBack: (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    outQuad: (t) => 1 - (1 - t) * (1 - t),
  };

  // Pose: lean, head, armF[upper,fore], armB, legF[thigh,shin], legB, rot, spin
  const P = (o) => Object.assign({ lean: 0.08, head: 0, armF: [0.9, 1.7], armB: [0.5, 2.0], legF: [0.38, -0.3], legB: [-0.32, -0.18], rot: 0 }, o);
  const POSES = {
    idle: P({}),
    block: P({ lean: -0.12, head: 0.15, armF: [1.95, 2.45], armB: [1.7, 2.5], legF: [0.42, -0.45], legB: [-0.38, -0.3] }),
    hit: P({ lean: -0.45, head: -0.45, armF: [-0.5, 0.7], armB: [0.7, 1.1], legF: [0.2, -0.15], legB: [-0.45, -0.35] }),
    win: P({ lean: -0.04, head: -0.15, armF: [3.0, 0.15], armB: [0.35, 2.1], legF: [0.25, -0.1], legB: [-0.25, -0.05] }),
    lose: P({ lean: 0.35, head: 0.5, armF: [0.1, 0.3], armB: [-0.1, 0.3], legF: [0.2, -0.3], legB: [-0.2, -0.3] }),
    punchW: P({ lean: -0.06, armF: [0.45, 2.45], armB: [1.0, 1.6], legF: [0.42, -0.35], legB: [-0.36, -0.2] }),
    punchH: P({ lean: 0.24, head: 0.05, armF: [1.57, 0.02], armB: [0.25, 2.2], legF: [0.55, -0.3], legB: [-0.55, -0.02] }),
    chopW: P({ lean: -0.1, armF: [2.9, 0.5], armB: [0.6, 1.8], legF: [0.4, -0.3], legB: [-0.35, -0.2] }),
    chopH: P({ lean: 0.3, armF: [1.25, 0.15], armB: [0.2, 2.0], legF: [0.55, -0.35], legB: [-0.5, -0.05] }),
    kickW: P({ lean: -0.18, armF: [0.75, 1.9], armB: [0.15, 1.5], legF: [1.15, -1.9], legB: [-0.12, -0.08] }),
    kickH: P({ lean: -0.38, head: 0.15, armF: [0.35, 1.8], armB: [-0.45, 1.0], legF: [1.62, -0.04], legB: [-0.12, -0.04] }),
    hkickH: P({ lean: -0.62, head: 0.3, armF: [0.3, 1.6], armB: [-0.7, 0.9], legF: [2.35, -0.02], legB: [-0.05, -0.02] }),
    sweepW: P({ lean: 0.25, armF: [0.7, 1.4], armB: [0.2, 1.2], legF: [0.95, -1.9], legB: [-0.7, -1.7] }),
    sweepH: P({ lean: 0.5, head: -0.2, armF: [0.2, 0.5], armB: [-0.15, 0.3], legF: [1.5, -0.02], legB: [-1.0, -1.9] }),
    upperW: P({ lean: 0.2, armF: [0.3, 2.6], armB: [0.9, 1.7], legF: [0.75, -1.3], legB: [-0.6, -0.9] }),
    upperH: P({ lean: -0.05, head: -0.2, armF: [2.85, 0.25], armB: [0.4, 2.2], legF: [0.3, -0.05], legB: [-0.35, -0.05] }),
    pushW: P({ lean: -0.1, armF: [0.2, 2.5], armB: [0.15, 2.6], legF: [0.6, -0.8], legB: [-0.5, -0.4] }),
    pushH: P({ lean: 0.2, head: 0.05, armF: [1.55, 0.05], armB: [1.45, 0.12], legF: [0.62, -0.35], legB: [-0.62, -0.02] }),
    spin: P({ lean: -0.15, armF: [2.0, 0.1], armB: [-2.0, -0.1], legF: [1.6, 0], legB: [-0.3, -0.2] }),
    grabW: P({ lean: 0.25, armF: [1.35, 0.6], armB: [1.25, 0.7], legF: [0.55, -0.5], legB: [-0.5, -0.2] }),
    lift: P({ lean: -0.2, head: -0.3, armF: [2.95, 0.2], armB: [2.85, 0.25], legF: [0.4, -0.3], legB: [-0.4, -0.2] }),
    slam: P({ lean: 0.55, head: 0.3, armF: [1.4, 0.05], armB: [1.3, 0.05], legF: [0.75, -0.9], legB: [-0.55, -0.3] }),
    crouch: P({ lean: 0.4, armF: [0.6, 2.2], armB: [0.4, 2.2], legF: [0.9, -1.8], legB: [-0.5, -1.6] }),
    shock: P({ lean: 0.05, head: -0.25, armF: [2.2, -0.4], armB: [-2.0, 0.4], legF: [0.65, -0.6], legB: [-0.65, -0.4] }),
    dash: P({ lean: 0.45, head: 0.1, armF: [1.57, 0.02], armB: [-0.6, 0.9], legF: [0.9, -0.6], legB: [-0.9, -0.2] }),
    flip: P({ lean: -0.4, armF: [-0.6, 0.6], armB: [-0.9, 0.5], legF: [2.6, 0], legB: [0.6, -1.4] }),
    breathW: P({ lean: -0.25, head: -0.35, armF: [0.4, 2.3], armB: [0.2, 2.4], legF: [0.45, -0.4], legB: [-0.4, -0.2] }),
    breathH: P({ lean: 0.3, head: 0.2, armF: [0.6, 1.5], armB: [0.35, 1.7], legF: [0.55, -0.4], legB: [-0.55, -0.05] }),
    bowW: P({ lean: -0.05, armF: [1.62, 0.0], armB: [1.45, 2.75], legF: [0.5, -0.3], legB: [-0.45, -0.1] }),
    bowH: P({ lean: -0.1, armF: [1.62, 0.0], armB: [0.9, 1.4], legF: [0.5, -0.3], legB: [-0.45, -0.1] }),
    skyW: P({ lean: -0.3, head: -0.4, armF: [2.4, 0.0], armB: [2.2, 2.6], legF: [0.45, -0.3], legB: [-0.45, -0.1] }),
    skyH: P({ lean: -0.35, head: -0.4, armF: [2.45, 0.0], armB: [1.6, 1.2], legF: [0.45, -0.3], legB: [-0.45, -0.1] }),
    aimW: P({ lean: 0.0, armF: [0.7, 0.6], armB: [0.4, 1.8], legF: [0.45, -0.25], legB: [-0.45, -0.1] }),
    aimH: P({ lean: -0.05, head: 0.05, armF: [1.62, 0.0], armB: [0.35, 1.9], legF: [0.5, -0.25], legB: [-0.5, -0.05] }),
    castW: P({ lean: -0.15, head: -0.15, armF: [2.8, 0.35], armB: [0.6, 1.6], legF: [0.4, -0.3], legB: [-0.4, -0.15] }),
    castH: P({ lean: 0.18, armF: [1.6, 0.0], armB: [0.25, 1.4], legF: [0.55, -0.3], legB: [-0.55, -0.03] }),
    castUp: P({ lean: -0.2, head: -0.45, armF: [2.95, 0.1], armB: [2.75, 0.2], legF: [0.35, -0.2], legB: [-0.35, -0.1] }),
    jump: P({ lean: 0.05, armF: [1.6, 1.6], armB: [1.2, 1.9], legF: [1.3, -2.0], legB: [0.5, -1.8] }),
    flex: P({ lean: -0.05, head: -0.1, armF: [1.9, 2.4], armB: [1.7, 2.5], legF: [0.35, -0.1], legB: [-0.35, -0.05] }),
    bow: P({ lean: 0.85, head: 0.3, armF: [0.1, 0.3], armB: [-0.2, 0.6], legF: [0.15, -0.05], legB: [-0.15, -0.05] }),
    hooray: P({ lean: -0.1, head: -0.3, armF: [2.8, 0.2], armB: [2.6, 0.25], legF: [0.6, -1.2], legB: [-0.3, -1.0] }),
    thrown: P({ lean: -0.9, head: -0.5, armF: [2.4, 0.4], armB: [2.0, 0.6], legF: [1.4, -0.5], legB: [0.8, -0.8] }),
  };
  const ANIM = { punch: ['punchW', 'punchH'], chop: ['chopW', 'chopH'], kick: ['kickW', 'kickH'], highkick: ['kickW', 'hkickH'], sweep: ['sweepW', 'sweepH'], uppercut: ['upperW', 'upperH'], bow: ['bowW', 'bowH'], aim: ['aimW', 'aimH'], cast: ['castW', 'castH'], push: ['pushW', 'pushH'] };
  const SPECIAL_ANIM = { projectile: ['pushW', 'pushH'], spin: ['crouch', 'spin'], grab: ['grabW', 'grabW'], teleport: ['crouch', 'kickH'], shock: ['crouch', 'shock'], dash: ['punchW', 'dash'], flip: ['crouch', 'flip'], flame: ['breathW', 'breathH'], volley: ['skyW', 'skyH'], meteor: ['castW', 'castUp'], lightning: ['castW', 'castUp'], summon: ['crouch', 'castH'], barrage: ['aimW', 'aimH'], drain: ['castW', 'castH'], nova: ['crouch', 'shock'] };

  function lerpPose(a, b, t) {
    return { lean: lerp(a.lean, b.lean, t), head: lerp(a.head, b.head, t), rot: lerp(a.rot, b.rot, t), lift: lerp(a.lift || 0, b.lift || 0, t),
      armF: [lerp(a.armF[0], b.armF[0], t), lerp(a.armF[1], b.armF[1], t)], armB: [lerp(a.armB[0], b.armB[0], t), lerp(a.armB[1], b.armB[1], t)],
      legF: [lerp(a.legF[0], b.legF[0], t), lerp(a.legF[1], b.legF[1], t)], legB: [lerp(a.legB[0], b.legB[0], t), lerp(a.legB[1], b.legB[1], t)], flip: lerp(a.flip || 0, b.flip || 0, t) };
  }
  function copyPose(p) { return lerpPose(p, p, 0); }

  // Target pose from simulation state. sub = fractional tick (0..1) for interpolation.
  function targetPose(f, time, sub, matchOver) {
    const p0 = targetPose0(f, time, sub, matchOver);
    if (f.def && f.def.look && (f.def.look.wheelchair || isChairW(f.def.look) || isGunW(f.def.look))) return chairPose(f, p0, time);
    return p0;
  }
  // v0.8.4: seated in the chair while mounted; sitting low on the floor after the chair is thrown
  const isChairW = (lk) => !!(lk && lk.wid && /wheelchair$/.test(lk.wid));
  const isGunW = (lk) => !!(lk && lk.wid && /minigun$/.test(lk.wid));
  function chairPose(f, p, time) {
    const st = f.state;
    if (st === 'ko' || (st === 'down' && !f.noChair)) return p;
    p = copyPose(p); delete p.spin;
    const cw = isChairW(f.def.look);
    if (cw && st === 'attack' && f.move) {
      const su = f.pd[0]; let k = 0;
      if (f.phase === 'startup') k = Math.min(1, f.t / Math.max(1, su));
      else if (f.phase === 'active' || f.phase === 'throw') k = 1;
      else if (f.phase === 'recovery') k = 1 - Math.min(1, f.t / Math.max(1, f.pd[2]));
      p.rot = Math.PI * k; p.flip = k;
      p.armF = [3.0, 0.1]; p.armB = [3.2, 0.1];
    }
    if (isGunW(f.def.look)) { if (st === 'idle' || st === 'walk' || st === 'attack' || st === 'block') { p.armF = [1.45, 0.25]; p.armB = [1.2, 0.55]; } return p; }
    if (!f.noChair || (f.state === 'attack' && f.move && f.move.chairThrow && f.phase === 'startup')) {
      p.legF = [1.42, -1.36]; p.legB = [1.26, -1.3]; p.lift = 0;
      if (st === 'walk') { const w = Math.sin((f.walked || 0) * 0.08); p.armB = [0.9 + w * 0.5, 0.9]; }
      if (st === 'down') { p.lean = -0.25; }
      if (st === 'jump') { p.legF = [1.5, -1.5]; p.legB = [1.35, -1.45]; }
    } else {
      if (st === 'down' || st === 'thrown') return p;
      p.legF = [1.62, -0.12]; p.legB = [1.5, -0.1]; p.lift = -13; p.lean = (p.lean || 0) * 0.4;
      if (st === 'walk') { const w = Math.sin((f.walked || 0) * 0.12); p.armB = [-0.6 + w * 0.35, 0.5]; p.lean += w * 0.05; }
      if (st === 'jump') p.lift = 0;
    }
    return p;
  }
  function targetPose0(f, time, sub, matchOver) {
    const st = f.state;
    const breathe = Math.sin(time * 4.2 + f.side * 1.3);
    let p;
    if (st === 'idle' || st === 'win' || st === 'block') {
      const vp = (typeof matchOver === 'string' && matchOver.indexOf('win') === 0) ? (POSES[matchOver.split(':')[1]] || POSES.win) : POSES.win;
      p = copyPose(st === 'win' ? (matchOver && matchOver.indexOf('win') === 0 ? vp : POSES.idle) : st === 'block' ? POSES.block : POSES.idle);
      if (matchOver === 'lose' && st !== 'ko') p = copyPose(POSES.lose);
      p.legF[1] -= 0.08 + breathe * 0.07; p.legB[1] -= 0.06 + breathe * 0.06; p.legF[0] += 0.03 + breathe * 0.025; p.legB[0] -= 0.02 + breathe * 0.02;
      p.armF[1] += breathe * 0.06; p.armB[1] += breathe * 0.05;
      if (st === 'win' && vp === POSES.win && matchOver && matchOver.indexOf('win') === 0) { p.armF[0] = 2.9 + Math.sin(time * 6) * 0.12; }
      if (st === 'win' && vp === POSES.hooray) p.lift = Math.abs(Math.sin(time * 5)) * 18;
      if (st === 'win' && vp === POSES.flex) { p.armF[1] += Math.sin(time * 5) * 0.15; p.armB[1] += Math.sin(time * 5 + 1) * 0.15; }
      return p;
    }
    if (st === 'walk') {
      const w = (f.walked + 0) * 0.075 * (f.walkDir || 1);
      p = copyPose(POSES.idle);
      p.legF[0] = 0.15 + Math.sin(w) * 0.42; p.legF[1] = -0.35 - Math.max(0, Math.cos(w)) * 0.5;
      p.legB[0] = -0.05 - Math.sin(w) * 0.42; p.legB[1] = -0.35 - Math.max(0, -Math.cos(w)) * 0.5;
      p.armF[1] += Math.sin(w) * 0.1; p.armB[1] -= Math.sin(w) * 0.1;
      return p;
    }
    if (st === 'hit' || st === 'blockstun') {
      if (st === 'blockstun') return copyPose(POSES.block);
      const k = clamp((f.t - sub) / 20, 0, 1);
      return lerpPose(POSES.idle, POSES.hit, ease.outCubic(Math.min(1, k * 1.6)));
    }
    if (st === 'thrown') return copyPose(POSES.thrown);
    if (st === 'jump') { const k = clamp((f.t + sub) / (f.jumpT || 36), 0, 1); return lerpPose(POSES.jump, POSES.idle, k < 0.8 ? 0 : (k - 0.8) / 0.2); }
    if (st === 'ko' || st === 'down') {
      const k = st === 'ko' ? clamp((f.t + sub) / 36, 0, 1) : 1;
      p = lerpPose(POSES.hit, POSES.thrown, ease.outCubic(k));
      p.rot = -1.45 * ease.outBack(k);
      if (st === 'down' && f.t < 14) { const g = 1 - f.t / 14; p = lerpPose(p, POSES.crouch, g); p.rot = -1.45 * (1 - g); }
      return p;
    }
    if (st === 'attack') {
      const mv = f.move; if (!mv) return copyPose(POSES.idle);
      const pair = (mv.type && SPECIAL_ANIM[mv.type]) || ANIM[mv.anim] || ANIM.punch;
      const W = POSES[pair[0]], Hh = POSES[pair[1]];
      const [su, ac, rc] = f.pd;
      if (f.phase === 'startup') return lerpPose(POSES.idle, W, ease.outCubic(clamp((f.t + sub) / su, 0, 1)));
      if (f.phase === 'active') {
        p = lerpPose(W, Hh, ease.outQuad(clamp((f.t + sub) / Math.min(3, ac), 0, 1)));
        if (mv.type && mv.type === 'flip') p.rot = -TAU * ease.inOutCubic(clamp((f.t + sub) / ac, 0, 1));
        if (mv.type && mv.type === 'spin') p.spin = (f.t + sub) * 0.55;
        if (mv.type && mv.type === 'shock') { p.armF[0] += Math.sin(time * 40) * 0.1; p.armB[0] -= Math.sin(time * 37) * 0.1; }
        return p;
      }
      if (f.phase === 'throw') {
        const k = clamp((f.t + sub) / mv.throwT, 0, 1);
        return k < 0.55 ? lerpPose(POSES.grabW, POSES.lift, ease.inOutCubic(k / 0.55)) : lerpPose(POSES.lift, POSES.slam, ease.outCubic((k - 0.55) / 0.45));
      }
      if (f.phase === 'recovery') return lerpPose(mv.type && mv.type === 'grab' ? POSES.slam : Hh, POSES.idle, ease.inOutCubic(clamp((f.t + sub) / rc, 0, 1)));
    }
    return copyPose(POSES.idle);
  }

  // Smoothly blend the displayed pose toward the target (handles state switches without popping).
  function smoothPose(cur, tgt, dt) {
    if (!cur) return copyPose(tgt);
    const k = 1 - Math.exp(-dt * 28);
    const out = lerpPose(cur, tgt, k);
    out.rot = Math.abs(tgt.rot - cur.rot) > 2 ? tgt.rot : out.rot; // flips/full spins snap through
    if (tgt.spin !== undefined) out.spin = tgt.spin;
    return out;
  }

  const shade = (hex, amt) => {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = clamp(Math.round(r * (1 + amt)), 0, 255); g = clamp(Math.round(g * (1 + amt)), 0, 255); b = clamp(Math.round(b * (1 + amt)), 0, 255);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  };
  function seg(ctx, x1, y1, x2, y2, w, col) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUT; ctx.lineWidth = w + 6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  function ball(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke(); }
  const dir = (a) => [Math.sin(a), Math.cos(a)];

  function colourOf(look, key) { const v = look[key]; return v === 'skin' ? look.skin : v === 'pants' ? look.pants : v; }

  // Draw a fighter facing right in local space; origin = feet on ground. Units ~ world units.
  function drawFighterLocal(ctx, def, pose, time, opts) {
    opts = opts || {};
    const lk = def.look, h = lk.height || 1, b = lk.build || 1, str = lk.stretchy ? 1.18 : 1;
    const TH = 44 * h, SH = 44 * h, TOR = 56 * h, UA = 31 * h * str, FA = 29 * h * str, HR = 19 * Math.sqrt(h);
    const ext = (l) => TH * Math.cos(l[0]) + SH * Math.cos(l[0] + l[1]);
    const hipY = -Math.max(ext(pose.legF), ext(pose.legB), 30) - (pose.lift || 0);
    const hip = [0, hipY];
    const ld = dir(pose.lean);
    const neck = [hip[0] + ld[0] * TOR, hip[1] - ld[1] * TOR];
    const sh = [lerp(hip[0], neck[0], 0.88), lerp(hip[1], neck[1], 0.88)];
    const limb = (root, ang, l1, l2, back) => {
      const d1 = dir(ang[0] + (back ? 0 : 0)), j = [root[0] + d1[0] * l1, root[1] + d1[1] * l1];
      const d2 = dir(ang[0] + ang[1]), e = [j[0] + d2[0] * l2, j[1] + d2[1] * l2];
      return [j, e, ang[0] + ang[1]];
    };
    // arm angles are measured from "down" rotating toward the facing direction, offset by the body lean
    const armAng = (a) => [a[0] + pose.lean * 0.6, a[1]];
    const [aBj, aBe, aBa] = limb(sh, armAng(pose.armB), UA, FA);
    const [aFj, aFe, aFa] = limb(sh, armAng(pose.armF), UA, FA);
    const [lBj, lBe, lBa] = limb(hip, pose.legB, TH, SH);
    const [lFj, lFe, lFa] = limb(hip, pose.legF, TH, SH);
    const skin = lk.skin, top = colourOf(lk, 'top'), sleeve = colourOf(lk, 'sleeve'), pants = lk.pants, shin = colourOf(lk, 'shin'), feet = colourOf(lk, 'feet');
    const gloveR = (lk.bigGloves ? 11 : 7.5) * b;
    const armW = 12.5 * b, legW = 15 * b, torW = 32 * b;
    const foot = (e, a, col) => {
      const fx = e[0] + Math.cos(a) * 0, fy = e[1];
      ctx.save(); ctx.translate(fx, fy); ctx.rotate(-a + 0);
      ctx.fillStyle = col; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(6 * b, 1, 12 * b, 6.5 * b, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
    };
    const drawArm = (j, e, back) => {
      const k = back ? -0.18 : 0;
      seg(ctx, sh[0], sh[1], j[0], j[1], armW, shade(sleeve, k));
      seg(ctx, j[0], j[1], e[0], e[1], armW * 0.92, shade(skin, k));
      ball(ctx, e[0], e[1], gloveR, shade(lk.glove, k));
    };
    const drawLeg = (j, e, a, back) => {
      const k = back ? -0.18 : 0;
      seg(ctx, hip[0], hip[1], j[0], j[1], legW, shade(pants, k));
      seg(ctx, j[0], j[1], e[0], e[1], legW * 0.88, shade(shin, k));
      foot(e, a, shade(feet, k));
    };
    const fs = opts.fs || {};
    if (lk.cape) { const fl = Math.sin(time * 4) * 6; ctx.fillStyle = lk.cape; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sh[0] - 4, sh[1] - 4); ctx.quadraticCurveTo(sh[0] - 34 - fl, (sh[1] + hip[1]) / 2, -40 - fl * 1.5, -8); ctx.lineTo(-6, -14); ctx.quadraticCurveTo(hip[0] - 8, hip[1], sh[0] + 6, sh[1]); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (lk.weapon === 'blades' && !(lk.wid && drawWeaponArt(ctx, lk.wid, aBe, aBa, b, time, true))) drawWeapon(ctx, 'blade', aBe, aBa, b, true);
    drawArm(aBj, aBe, true);
    drawLeg(lBj, lBe, lBa, true);
    // torso
    seg(ctx, hip[0], hip[1] + 4, neck[0], neck[1] + 6, torW, top);
    if (lk.top === 'skin' && b > 1.05) { // chest line for muscly fighters
      ctx.strokeStyle = shade(skin, -0.25); ctx.lineWidth = 2.5; ctx.beginPath();
      const mx = lerp(hip[0], neck[0], 0.68), my = lerp(hip[1], neck[1], 0.68);
      ctx.arc(mx + 4, my, 9 * b, 0.2, 2.6); ctx.stroke();
    }
    if (lk.id === undefined && def.id === 'hiro') { // gi lapel
      ctx.strokeStyle = '#c9c4b3'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(neck[0] - 4, neck[1] + 6); ctx.lineTo(lerp(hip[0], neck[0], 0.35) + 6, lerp(hip[1], neck[1], 0.35)); ctx.stroke();
    }
    // shorts / pants top
    seg(ctx, hip[0] - 3, hip[1] - 2, hip[0] + 3, hip[1] + 2, torW * 0.95, pants);
    if (lk.belt) { ctx.strokeStyle = OUT; ctx.lineWidth = 9; ctx.beginPath(); const bx = lerp(hip[0], neck[0], 0.12), by = lerp(hip[1], neck[1], 0.12); ctx.moveTo(bx - torW * 0.5, by); ctx.lineTo(bx + torW * 0.5, by); ctx.stroke(); ctx.strokeStyle = lk.belt; ctx.lineWidth = 5; ctx.stroke(); }
    if (def.id === 'gnarl') { // fur tufts on shoulders
      ctx.fillStyle = lk.hair; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); const tx = sh[0] - 12 + i * 8, ty = sh[1] - 2; ctx.moveTo(tx - 5, ty); ctx.lineTo(tx, ty - 11); ctx.lineTo(tx + 5, ty); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
    drawLeg(lFj, lFe, lFa, false);
    if (lk.robe) { const rw = torW * 0.55; ctx.fillStyle = lk.robe; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hip[0] - rw, hip[1] - 6); ctx.lineTo(hip[0] + rw, hip[1] - 6); ctx.lineTo(hip[0] + rw * 1.9 + pose.legF[0] * 10, hip[1] + 52 * h); ctx.lineTo(hip[0] - rw * 1.9 + pose.legB[0] * 10, hip[1] + 52 * h); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (lk.belt) { ctx.strokeStyle = lk.belt; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hip[0] - rw * 1.7 + pose.legB[0] * 10, hip[1] + 44 * h); ctx.lineTo(hip[0] + rw * 1.7 + pose.legF[0] * 10, hip[1] + 44 * h); ctx.stroke(); } }
    // head
    const hd = dir(pose.lean + pose.head);
    const head = [neck[0] + hd[0] * (HR + 2), neck[1] - hd[1] * (HR + 2)];
    drawHead(ctx, def, head, HR, pose.lean + pose.head, time);
    if (lk.weapon && lk.weapon !== 'blades' && lk.wid && WSPEC[lk.wid] && !/(wheelchair|minigun)$/.test(lk.wid)) drawWeaponArt(ctx, lk.wid, aFe, aFa, b, time, false);
    else if (lk.weapon && lk.weapon !== 'blades') { if (lk.wglow && aFe && aFa && isFinite(aFe[0] + aFe[1] + aFa[0] + aFa[1])) { ctx.save(); const gr = 34 * b * (1.25 + 0.12 * Math.sin((time || 0) * 5)), gx = (aFe[0] + aFa[0]) / 2 + (aFa[0] - aFe[0]) * 0.9, gy = (aFe[1] + aFa[1]) / 2 + (aFa[1] - aFe[1]) * 0.9; const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, gr); gg.addColorStop(0, lk.wglow + 'aa'); gg.addColorStop(1, lk.wglow + '00'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill(); } drawWeapon(ctx, lk.weapon, aFe, aFa, b, false, time); if (lk.wglow) ctx.restore(); }
    drawArm(aFj, aFe, false);
    if (lk.weapon === 'blades' && !(lk.wid && drawWeaponArt(ctx, lk.wid, aFe, aFa, b, time, false))) drawWeapon(ctx, 'blade', aFe, aFa, b, false);
    return { head, hip, handF: aFe, footF: lFe };
  }

  function drawWeapon(ctx, w, e, a, b, back, time) {
    const d = dir(a); // forearm direction
    ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(-a + Math.PI / 2); // +x now points along forearm
    ctx.lineCap = 'round'; ctx.strokeStyle = OUT;
    if (w === 'bow') { ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(-6, 0, 30, -1.25, 1.25); ctx.stroke(); ctx.strokeStyle = '#a0622a'; ctx.lineWidth = 4.5; ctx.stroke(); ctx.strokeStyle = '#eee'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6 + Math.cos(-1.25) * 30, Math.sin(-1.25) * 30); ctx.lineTo(-6 + Math.cos(1.25) * 30, Math.sin(1.25) * 30); ctx.stroke(); }
    else if (w === 'staff' || w === 'scythe') { ctx.rotate(Math.PI / 2); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, -62); ctx.lineTo(0, 58); ctx.stroke(); ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 5; ctx.stroke();
      if (w === 'scythe') { ctx.fillStyle = '#cfd6e0'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -60); ctx.quadraticCurveTo(-40, -70, -56, -40); ctx.quadraticCurveTo(-34, -56, 0, -48); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else { ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(0, -62, 5, 0, TAU); ctx.fill(); ctx.stroke(); } }
    else if (w === 'gun') { ctx.fillStyle = '#5a5a66'; ctx.lineWidth = 3; ctx.fillRect(2, -4, 26, 8); ctx.strokeRect(2, -4, 26, 8); ctx.fillStyle = '#7a4a22'; ctx.fillRect(-2, -2, 8, 14); ctx.strokeRect(-2, -2, 8, 14); }
    else if (w === 'wand') { ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(26, 0); ctx.stroke(); ctx.strokeStyle = '#6a3a1a'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#fff6a0'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin((time || 0) * 8); ctx.beginPath(); ctx.arc(28, 0, 5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    else if (w === 'blade') { ctx.fillStyle = back ? '#aab4c4' : '#e6ecf5'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(4, -3); ctx.quadraticCurveTo(26, -14, 40, -2); ctx.quadraticCurveTo(24, -2, 4, 4); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (w === 'hammer') { ctx.rotate(Math.PI / 2); ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, 30); ctx.stroke(); ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 4.5; ctx.stroke(); ctx.fillStyle = '#8a94a8'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.fillRect(-20, -64, 40, 22); ctx.strokeRect(-20, -64, 40, 22); ctx.fillStyle = '#ffd23d'; ctx.fillRect(-4, -64, 8, 22); }
    else if (w === 'spear') { ctx.rotate(Math.PI / 2); ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, -60); ctx.lineTo(0, 56); ctx.stroke(); ctx.strokeStyle = '#a0622a'; ctx.lineWidth = 4.5; ctx.stroke(); ctx.fillStyle = '#e6ecf5'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -86); ctx.lineTo(9, -58); ctx.lineTo(-9, -58); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#d93030'; ctx.fillRect(-6, -58, 12, 6); }
    else if (w === 'cutlass') { ctx.fillStyle = '#e6ecf5'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(6, -4); ctx.quadraticCurveTo(34, -10, 50, 6); ctx.quadraticCurveTo(30, 4, 6, 4); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(4, 0, 6, 0, TAU); ctx.fill(); ctx.stroke(); }
    void d; ctx.restore();
  }

  // ---- v0.8.1 weapon art: Common = chunky cartoon, Rare = glossy arcade, Legendary = elemental + gold trim ----
  // Each weapon is drawn once into an offscreen sprite (grip at the origin, pointing up) and then just stamped with drawImage,
  // so a fight costs one drawImage per weapon per frame. Legendary auras are baked as 6 frames, Rare sparkles as 2. No shadowBlur.
  const WSPEC = {
    oak_staff: { look: 'staff', r: 'C', head: [0, -64, 12] }, iron_hammer: { look: 'hammer', r: 'C', head: [0, -48, 16] }, hunting_bow: { look: 'bow', r: 'C', head: [0, -18, 26] },
    twin_daggers: { look: 'dagger', r: 'C', head: [0, -22, 12] }, apprentice_wand: { look: 'wand', r: 'C', head: [0, -32, 8] }, boarding_cutlass: { look: 'cutlass', r: 'C', head: [6, -30, 16] },
    storm_spear: { look: 'spear', r: 'R', head: [0, -74, 14] }, frost_scythe: { look: 'scythe', r: 'R', head: [-20, -60, 22], ice: true }, titan_maul: { look: 'mace', r: 'R', head: [0, -52, 18] }, gale_bow: { look: 'bow', r: 'R', head: [0, -18, 19] },
    dragon_fangs: { look: 'fang', r: 'L', head: [0, -26, 10], el: 'fire' }, sun_staff: { look: 'sunstaff', r: 'L', head: [0, -72, 16], el: 'sun' }, void_scythe: { look: 'scythe', r: 'L', head: [-20, -60, 22], el: 'runes' }, thunder_hammer: { look: 'thammer', r: 'L', head: [0, -50, 20], el: 'lightning' },
    wheelchair: { look: 'chairw', r: 'C', head: [0, -30, 24], el: 'wind' }, minigun: { look: 'minigun', r: 'C', head: [10, -20, 16], el: 'fire' },
    racing_wheelchair: { look: 'chairw', r: 'R', head: [0, -30, 24], el: 'wind' }, heavy_minigun: { look: 'minigun', r: 'R', head: [10, -20, 16], el: 'fire' },
    thunder_wheelchair: { look: 'chairw', r: 'L', head: [0, -30, 26], el: 'lightning' }, dragon_minigun: { look: 'minigun', r: 'L', head: [10, -20, 18], el: 'fire' },
  };
  const WICON = { chairw: [1.15, 0], minigun: [1.3, -20], staff: [1, -10], sunstaff: [1, -18], hammer: [1.25, -14], mace: [1.1, -22], thammer: [1.15, -18], bow: [1.7, -10], dagger: [2.3, -13], fang: [2, -17], wand: [2.3, -17], cutlass: [1.7, -18], spear: [0.95, -19], scythe: [0.95, -10] };
  const GOLD = '#ffc21a', GOLD_D = '#b07a00';
  const lin = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
  // tiered fill: flat for Common, shiny gradient for Rare/Legendary
  const tf = (c, T, base, x0, y0, x1, y1) => (T === 'C' ? base : lin(c, x0, y0, x1, y1, [shade(base, 0.45), base, shade(base, -0.35)]));
  const olw = (T) => (T === 'C' ? 4.5 : 3);
  function pathFill(c, T, fill, draw) { c.beginPath(); draw(); c.fillStyle = fill; c.fill(); c.strokeStyle = OUT; c.lineWidth = olw(T); c.lineJoin = 'round'; c.stroke(); }
  function shaft(c, T, y0, y1, w, col) { pathFill(c, T, tf(c, T, col, -w / 2, 0, w / 2, 0), () => { c.rect(-w / 2, y1, w, y0 - y1); }); if (T === 'C') { c.fillStyle = shade(col, 0.25); c.fillRect(-w / 2 + 1.5, y1 + 2, 2, y0 - y1 - 4); } }
  function band(c, T, y, w, h) { pathFill(c, T, T === 'C' ? '#e8d9a8' : lin(c, -w / 2, 0, w / 2, 0, ['#fff1a8', GOLD, GOLD_D]), () => { c.rect(-w / 2, y - h / 2, w, h); }); }
  function gem(c, x, y, r, col) { c.fillStyle = col; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 0.8, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.8, y); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.fillRect(x - r * 0.3, y - r * 0.5, r * 0.3, r * 0.35); }
  function shine(c, x0, y0, x1, y1) { c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2.5; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function blade(c, T, pts, col) { pathFill(c, T, tf(c, T, col, -10, 0, 12, 0), () => { c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p.length === 4) c.quadraticCurveTo(p[0], p[1], p[2], p[3]); else c.lineTo(p[0], p[1]); } c.closePath(); }); }
  const WDRAW = {
    // v0.8.5 icons
    chairw(c, T) {
      const R = T === 'C';
      c.save(); c.translate(-4, 14); c.scale(0.78, 0.78); c.lineJoin = 'round'; c.strokeStyle = OUT;
      if (T === 'L') { c.strokeStyle = GOLD; c.lineWidth = 7; c.beginPath(); c.arc(0, -50, 62, 0, TAU); c.stroke(); c.strokeStyle = OUT; }
      c.lineWidth = R ? 5 : 3;
      const seat = T === 'R' ? '#2f6fd6' : T === 'L' ? '#d9a21b' : '#d9483b', frame = T === 'C' ? '#9aa4b8' : T === 'R' ? '#e6f0ff' : GOLD;
      c.strokeStyle = '#8e2a22'; c.lineWidth = R ? 9 : 7; c.beginPath(); c.moveTo(-30, -70); c.lineTo(-40, -112); c.stroke(); c.strokeStyle = OUT; c.lineWidth = R ? 5 : 3;
      pathFill(c, T, seat, () => { c.moveTo(-34, -108); c.lineTo(-20, -106); c.lineTo(-16, -62); c.lineTo(-32, -62); c.closePath(); });
      c.fillStyle = '#23232c'; c.beginPath(); c.arc(-22, -28, 28, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = frame; c.lineWidth = 3; c.beginPath(); c.arc(-22, -28, 21, 0, TAU); c.stroke(); c.strokeStyle = OUT; c.lineWidth = R ? 5 : 3;
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; c.beginPath(); c.moveTo(-22, -28); c.lineTo(-22 + Math.cos(a) * 20, -28 + Math.sin(a) * 20); c.stroke(); }
      c.fillStyle = '#23232c'; c.beginPath(); c.arc(40, -10, 10, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = frame; c.lineWidth = 4; c.beginPath(); c.moveTo(-22, -28); c.lineTo(-24, -60); c.lineTo(30, -58); c.lineTo(38, -20); c.stroke(); c.strokeStyle = OUT; c.lineWidth = R ? 5 : 3;
      pathFill(c, T, seat, () => { c.rect(-28, -64, 58, 12); });
      c.strokeStyle = frame; c.lineWidth = 4; c.beginPath(); c.moveTo(30, -56); c.lineTo(44, -22); c.stroke(); c.strokeStyle = OUT;
      pathFill(c, T, '#3a3a46', () => { c.rect(36, -20, 20, 6); });
      if (T === 'R') shine(c, -10, -60, 10, 3);
      c.restore();
    },
    minigun(c, T) {
      const R = T === 'C', body = T === 'C' ? '#3c4250' : T === 'R' ? '#2f6fd6' : '#8a1f1f';
      c.save(); c.translate(-6, -22); c.rotate(-Math.PI / 4 + 0.5); c.scale(1.25, 1.25); c.lineJoin = 'round'; c.strokeStyle = OUT; c.lineWidth = R ? 5 : 3;
      if (T === 'L') { c.strokeStyle = GOLD; c.lineWidth = 7; c.strokeRect(-30, -22, 40, 40); c.strokeStyle = OUT; c.lineWidth = 3; }
      pathFill(c, T, body, () => { c.rect(-30, -20, 40, 36); });
      pathFill(c, T, '#23232c', () => { c.rect(-22, 14, 14, 22); });
      const n = T === 'C' ? 5 : 6;
      for (let i = 0; i < n; i++) { const y = -16 + 32 * i / (n - 1); pathFill(c, T, T === 'L' ? '#c9a24a' : '#6b7384', () => { c.rect(10, y - 2.4, 44, 4.8); }); }
      pathFill(c, T, '#1b1b22', () => { c.rect(50, -18, 7, 36); });
      pathFill(c, T, '#23232c', () => { c.rect(-40, -8, 12, 12); });
      if (T === 'R') shine(c, -14, -12, 12, 3);
      if (T === 'L') { c.fillStyle = GOLD; c.beginPath(); c.arc(-10, -2, 5, 0, TAU); c.fill(); }
      c.restore();
    },
    staff(c, T) { shaft(c, T, 52, -58, 7, '#8a5a2a'); band(c, T, 30, 9, 8); band(c, T, -40, 9, 6); pathFill(c, T, '#5aa83a', () => { c.ellipse(-9, -62, 9, 5, -0.5, 0, TAU); }); pathFill(c, T, '#9a6a3a', () => { c.arc(0, -64, 9, 0, TAU); }); c.fillStyle = '#c08a4a'; c.beginPath(); c.arc(-2, -66, 3.5, 0, TAU); c.fill(); },
    sunstaff(c, T) { shaft(c, T, 54, -56, 7, '#b06a2a'); band(c, T, 34, 10, 9); band(c, T, -48, 11, 8);
      for (const s of [-1, 1]) pathFill(c, T, lin(c, 0, -50, 0, -80, ['#fff1a8', GOLD, GOLD_D]), () => { c.moveTo(s * 3, -50); c.quadraticCurveTo(s * 18, -62, s * 10, -84); c.quadraticCurveTo(s * 8, -66, s * 2, -58); });
      const g = c.createRadialGradient(-4, -76, 2, 0, -72, 16); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.5, '#ffd23d'); g.addColorStop(1, '#ff8a1a'); pathFill(c, T, g, () => { c.arc(0, -72, 14, 0, TAU); }); gem(c, 0, -46, 5, '#ff4a1a'); },
    hammer(c, T) { shaft(c, T, 32, -40, 7, '#7a4a22'); band(c, T, 24, 9, 7); pathFill(c, T, tf(c, T, '#8a94a8', 0, -62, 0, -36), () => { c.rect(-22, -60, 44, 24); }); c.fillStyle = '#b8c2d4'; c.fillRect(-18, -57, 36, 5); pathFill(c, T, '#6a7488', () => { c.rect(-26, -58, 5, 20); c.rect(21, -58, 5, 20); }); },
    mace(c, T) { shaft(c, T, 34, -38, 7, '#7a4a22'); band(c, T, 26, 10, 8); band(c, T, -36, 10, 6);
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; pathFill(c, T, lin(c, 0, -52, Math.cos(a) * 26, -52 + Math.sin(a) * 26, ['#fff6c0', GOLD]), () => { c.moveTo(Math.cos(a - 0.3) * 15, -52 + Math.sin(a - 0.3) * 15); c.lineTo(Math.cos(a) * 27, -52 + Math.sin(a) * 27); c.lineTo(Math.cos(a + 0.3) * 15, -52 + Math.sin(a + 0.3) * 15); }); }
      const g = c.createRadialGradient(-6, -58, 2, 0, -52, 17); g.addColorStop(0, '#e8f0ff'); g.addColorStop(0.45, '#8a9ab8'); g.addColorStop(1, '#3a4660'); pathFill(c, T, g, () => { c.arc(0, -52, 16, 0, TAU); }); },
    thammer(c, T) { shaft(c, T, 34, -40, 8, '#4a3a5a'); for (let y = 20; y > -30; y -= 12) band(c, T, y, 10, 4); band(c, T, -40, 13, 8);
      pathFill(c, T, lin(c, 0, -66, 0, -36, ['#c8d4ea', '#6a7a9a', '#2e3850']), () => { c.moveTo(-26, -64); c.lineTo(26, -64); c.lineTo(30, -50); c.lineTo(26, -36); c.lineTo(-26, -36); c.lineTo(-30, -50); c.closePath(); });
      pathFill(c, T, lin(c, -26, 0, 26, 0, ['#fff1a8', GOLD, GOLD_D]), () => { c.rect(-28, -54, 56, 7); }); gem(c, 0, -50, 6, '#7ad8ff');
      c.strokeStyle = '#e8fbff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-18, -60); c.lineTo(-13, -56); c.lineTo(-17, -52); c.moveTo(18, -60); c.lineTo(13, -56); c.lineTo(17, -52); c.stroke(); },
    bow(c, T) { const wood = T === 'C' ? '#a0622a' : '#2d8bc8';
      c.lineCap = 'round'; c.strokeStyle = OUT; c.lineWidth = T === 'C' ? 10 : 9; c.beginPath(); c.arc(0, 14, 34, -Math.PI + 0.45, -0.45); c.stroke();
      c.strokeStyle = T === 'C' ? wood : lin(c, -34, 0, 34, 0, ['#9fe8ff', wood, '#1a4a8a']); c.lineWidth = 5.5; c.stroke();
      if (T !== 'C') { c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 14, 36, -Math.PI + 0.8, -1.4); c.stroke(); }
      const ex = Math.cos(0.45) * 34, ey = 14 - Math.sin(0.45) * 34; c.strokeStyle = '#f2f2f2'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-ex, ey); c.lineTo(ex, ey); c.stroke();
      pathFill(c, T, T === 'C' ? '#5a3416' : lin(c, -5, 0, 5, 0, ['#fff1a8', GOLD, GOLD_D]), () => { c.rect(-5, -24, 10, 14); });
      if (T !== 'C') { gem(c, -ex, ey, 4, '#9fe8ff'); gem(c, ex, ey, 4, '#9fe8ff'); }
      c.strokeStyle = OUT; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, ey + 2); c.lineTo(0, -34); c.stroke(); c.fillStyle = T === 'C' ? '#cfd6e0' : '#e8fbff'; c.beginPath(); c.moveTo(-4, -32); c.lineTo(0, -40); c.lineTo(4, -32); c.closePath(); c.fill(); c.stroke(); },
    dagger(c, T) { pathFill(c, T, '#5a3416', () => { c.rect(-3.5, 0, 7, 12); }); pathFill(c, T, '#9aa3b5', () => { c.rect(-9, -4, 18, 5); }); blade(c, T, [[-4, -4], [0, -38], [4, -4]], '#dfe6f0'); shine(c, -1, -8, -0.5, -28); },
    fang(c, T) { pathFill(c, T, '#5a1a1a', () => { c.rect(-3.5, 0, 7, 12); }); band(c, T, 6, 9, 3); pathFill(c, T, lin(c, -12, 0, 12, 0, ['#fff1a8', GOLD, GOLD_D]), () => { c.moveTo(-12, -2); c.quadraticCurveTo(0, -8, 12, -2); c.lineTo(10, 2); c.lineTo(-10, 2); c.closePath(); });
      blade(c, T, [[-5, -5], [-14, -26, 2, -44], [-2, -24, 5, -5]], '#ff5a3a'); c.fillStyle = '#ffd23d'; c.beginPath(); c.moveTo(-3, -10); c.quadraticCurveTo(-8, -26, 0, -38); c.quadraticCurveTo(-4, -24, 1, -10); c.fill(); gem(c, 0, -1, 3.5, '#ff2a2a'); },
    wand(c, T) { shaft(c, T, 6, -26, 5, '#6a3a1a'); band(c, T, 2, 7, 5); const st = (r) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * rr, -32 + Math.sin(a) * rr); } c.closePath(); };
      st(10); c.fillStyle = '#ffe14a'; c.fill(); c.strokeStyle = OUT; c.lineWidth = olw(T); c.stroke(); c.fillStyle = '#fff6b0'; c.beginPath(); c.arc(-2, -34, 2.5, 0, TAU); c.fill(); },
    cutlass(c, T) { pathFill(c, T, '#c0392b', () => { c.rect(-3.5, 0, 7, 13); }); pathFill(c, T, '#ffd23d', () => { c.arc(0, 15, 4, 0, TAU); });
      pathFill(c, T, '#ffd23d', () => { c.moveTo(-12, -2); c.quadraticCurveTo(0, -7, 12, -2); c.lineTo(12, 3); c.quadraticCurveTo(0, 0, -12, 3); c.closePath(); });
      blade(c, T, [[-5, -3], [-6, -30, 8, -54], [12, -30, 5, -3]], '#e6ecf5'); c.fillStyle = '#b8c2d4'; c.beginPath(); c.moveTo(3, -5); c.quadraticCurveTo(8, -28, 8, -50); c.quadraticCurveTo(5, -26, 1, -5); c.fill(); },
    spear(c, T) { shaft(c, T, 56, -60, 6, '#a0622a'); band(c, T, -58, 10, 6); band(c, T, 20, 8, 5);
      blade(c, T, [[-7, -60], [-10, -74, 0, -94], [10, -74, 7, -60]], '#e6ecf5'); shine(c, -2, -64, -1, -86);
      c.fillStyle = '#3d8bff'; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, -56); c.quadraticCurveTo(-14, -46, -10, -34); c.lineTo(-4, -44); c.closePath(); c.fill(); c.stroke(); },
    scythe(c, T, S) { const L = T === 'L'; shaft(c, T, 56, -60, 7, L ? '#2a1a3a' : '#8a5a2a'); band(c, T, -58, 11, 7); band(c, T, 18, 9, 6);
      blade(c, T, [[2, -62], [-40, -76, -60, -42], [-36, -60, 2, -50]], L ? '#5a2a8a' : '#bfefff');
      if (L) { c.strokeStyle = GOLD; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -60); c.quadraticCurveTo(-38, -72, -56, -44); c.stroke(); gem(c, 0, -56, 5, '#c98bff'); }
      else { shine(c, -6, -62, -38, -64); c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(-50, -44); c.lineTo(-44, -50); c.lineTo(-46, -42); c.fill(); } },
  };
  function auraFrame(c, sp, k, n) {
    const [hx, hy, hr] = sp.head; let sd = 97 + k * 31; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const ph = (k / n) * TAU;
    if (sp.el === 'fire' || sp.el === 'sun') {
      const cols = sp.el === 'sun' ? ['#ff9a1a', '#ffd23d', '#fff6c0'] : ['#ff3a1a', '#ff8a1a', '#ffe14a'];
      for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.42, L = hr * (1 + 0.6 * (0.5 + 0.5 * Math.sin(ph + i * 1.7))), bx = hx + Math.cos(a) * hr * 0.7, by = hy + Math.sin(a) * hr * 0.7, tx = bx + Math.cos(a) * L + Math.sin(ph + i) * 3, ty = by + Math.sin(a) * L;
        for (let j = 0; j < 3; j++) { const w = hr * 0.42 * (1 - j * 0.3), l = 1 - j * 0.25; c.fillStyle = cols[j]; c.globalAlpha = 0.85; c.beginPath(); c.moveTo(bx - Math.sin(a) * w, by + Math.cos(a) * w); c.quadraticCurveTo(bx + Math.cos(a) * L * 0.5 * l - Math.sin(a) * w, by + Math.sin(a) * L * 0.5 * l + Math.cos(a) * w, bx + (tx - bx) * l, by + (ty - by) * l); c.quadraticCurveTo(bx + Math.cos(a) * L * 0.5 * l + Math.sin(a) * w, by + Math.sin(a) * L * 0.5 * l - Math.cos(a) * w, bx + Math.sin(a) * w, by - Math.cos(a) * w); c.closePath(); c.fill(); } }
      c.globalAlpha = 1; for (let i = 0; i < 5; i++) { c.fillStyle = cols[2]; c.beginPath(); c.arc(hx + (rnd() - 0.5) * hr * 3, hy - hr - rnd() * hr * 1.6, 1.5 + rnd() * 1.5, 0, TAU); c.fill(); }
    } else if (sp.el === 'lightning') {
      for (let i = 0; i < 4; i++) { const a = rnd() * TAU; let x = hx + Math.cos(a) * hr * 0.9, y = hy + Math.sin(a) * hr * 0.9; const pts = [[x, y]];
        for (let j = 0; j < 4; j++) { x += Math.cos(a) * hr * 0.45 + (rnd() - 0.5) * hr * 0.7; y += Math.sin(a) * hr * 0.45 + (rnd() - 0.5) * hr * 0.7; pts.push([x, y]); }
        for (const [w, col] of [[7, 'rgba(122,216,255,0.35)'], [3.2, '#9fe8ff'], [1.4, '#ffffff']]) { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'miter'; c.beginPath(); pts.forEach((p, q) => (q ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); } }
      let x = 4, y = 20; c.strokeStyle = '#c98bff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); for (let j = 0; j < 5; j++) { x = 4 + (rnd() - 0.5) * 12; y -= 10; c.lineTo(x, y); } c.stroke();
    } else if (sp.el === 'runes') {
      const G = [[[0, -1, 0, 1], [0, -1, 0.7, -0.4], [0.7, -0.4, 0, 0.1]], [[-0.6, -1, -0.6, 1], [-0.6, -0.3, 0.6, -1], [-0.6, -0.3, 0.6, 1]], [[-0.6, -1, 0.6, 1], [0.6, -1, -0.6, 1]], [[0, -1, 0, 1], [-0.6, -0.5, 0.6, -0.5], [-0.6, 0.3, 0.6, 0.3]], [[-0.5, -1, 0.5, -0.2], [0.5, -0.2, -0.5, 0.6], [-0.5, 0.6, 0.5, 1]]];
      for (let i = 0; i < 5; i++) { const a = ph * 0.5 + i * TAU / 5, rx = hx + Math.cos(a) * hr * 1.8, ry = hy + Math.sin(a) * hr * 1.5, s = hr * 0.32, al = 0.55 + 0.45 * Math.sin(ph + i * 1.3);
        for (const [w, col] of [[5, 'rgba(180,107,255,0.35)'], [2, '#e9d2ff']]) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); G[i].forEach((l) => { c.moveTo(rx + l[0] * s, ry + l[1] * s); c.lineTo(rx + l[2] * s, ry + l[3] * s); }); c.stroke(); } }
      c.globalAlpha = 1;
    }
  }
  function sparkleFrame(c, sp, k) { const [hx, hy, hr] = sp.head, pos = k ? [[1.4, -0.9], [-1.3, 0.4], [0.3, 1.5]] : [[-1.2, -1.1], [1.3, 0.6], [-0.2, -1.8]];
    pos.forEach(([dx, dy], i) => { const x = hx + dx * hr, y = hy + dy * hr, s = (i ? 4 : 6); c.fillStyle = i === 1 ? '#c98bff' : '#ffffff'; c.beginPath(); for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, r = j % 2 ? s * 0.28 : s; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); }); }
  function glowUnder(c, sp) { const [hx, hy, hr] = sp.head, col = sp.r === 'R' ? '61,139,255' : sp.el === 'runes' ? '180,107,255' : sp.el === 'lightning' ? '122,216,255' : '255,150,30', R = hr * (sp.r === 'R' ? 2.3 : 2.8);
    const g = c.createRadialGradient(hx, hy, 1, hx, hy, R); g.addColorStop(0, 'rgba(' + col + ',0.75)'); g.addColorStop(0.5, 'rgba(' + col + ',0.28)'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.beginPath(); c.arc(hx, hy, R, 0, TAU); c.fill(); }
  const WBOX = [-75, -115, 75, 70], WRES = 2;
  const wCache = {};
  function weaponFrames(id) {
    if (wCache[id]) return wCache[id];
    const sp = WSPEC[id]; if (!sp || typeof document === 'undefined') return null;
    const n = sp.r === 'L' ? 6 : sp.r === 'R' ? 2 : 1, frames = [];
    for (let k = 0; k < n; k++) {
      const cv = document.createElement('canvas'); cv.width = (WBOX[2] - WBOX[0]) * WRES; cv.height = (WBOX[3] - WBOX[1]) * WRES;
      const c = cv.getContext('2d'); c.scale(WRES, WRES); c.translate(-WBOX[0], -WBOX[1]);
      if (sp.r !== 'C') glowUnder(c, sp);
      if (sp.r === 'L') { c.save(); c.globalAlpha = 0.9; auraFrame(c, sp, k, n); c.restore(); }
      c.save(); WDRAW[sp.look](c, sp.r, sp); c.restore();
      if (sp.r === 'R') sparkleFrame(c, sp, k);
      if (sp.r === 'L' && (sp.el === 'lightning' || sp.el === 'runes')) { c.save(); c.globalAlpha = 0.6; auraFrame(c, sp, (k + 3) % n, n); c.restore(); }
      frames.push(cv);
    }
    return (wCache[id] = { frames, fps: sp.r === 'L' ? 10 : 3 });
  }
  // stamp in the hand (same frame of reference as the older drawWeapon)
  function drawWeaponArt(ctx, id, e, a, b, time, back) {
    const W = weaponFrames(id); if (!W) return false;
    const f = W.frames[Math.floor((time || 0) * W.fps) % W.frames.length];
    ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(-a + Math.PI); const s = 0.9; ctx.scale(s, s);
    if (back) ctx.globalAlpha *= 0.82;
    ctx.drawImage(f, WBOX[0], WBOX[1], WBOX[2] - WBOX[0], WBOX[3] - WBOX[1]); ctx.restore(); return true;
  }
  // card icon: diagonal, fitted, cached as a data URL
  const iconCache = {};
  function weaponIcon(id, px) {
    px = px || 96; const key = id + px; if (iconCache[key]) return iconCache[key];
    const W = weaponFrames(id); if (!W) return '';
    const cv = document.createElement('canvas'); cv.width = cv.height = px; const c = cv.getContext('2d');
    const ic = WICON[WSPEC[id].look] || [1, 0], k = px / 175 * ic[0]; c.translate(px / 2, px / 2); c.rotate(Math.PI / 4); c.scale(k, k); c.translate(0, -ic[1]);
    c.drawImage(W.frames[0], WBOX[0], WBOX[1], WBOX[2] - WBOX[0], WBOX[3] - WBOX[1]);
    return (iconCache[key] = cv.toDataURL());
  }

  function drawHat(ctx, lk, r) {
    const st = lk.hairStyle, hat = lk.hat; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.fillStyle = hat;
    if (st === 'wizard') { ctx.beginPath(); ctx.moveTo(-r * 1.2, -r * 0.45); ctx.lineTo(r * 1.1, -r * 0.55); ctx.lineTo(-r * 0.8, -r * 2.6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 1.2, 3, 0, TAU); ctx.fill(); }
    else if (st === 'witch') { ctx.beginPath(); ctx.ellipse(0, -r * 0.55, r * 1.7, r * 0.3, -0.08, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.6); ctx.lineTo(r * 0.7, -r * 0.65); ctx.quadraticCurveTo(0, -r * 1.6, -r * 1.3, -r * 2.3); ctx.quadraticCurveTo(-r * 0.6, -r * 1.5, -r * 0.8, -r * 0.6); ctx.fill(); ctx.stroke(); }
    else if (st === 'cowboy') { ctx.beginPath(); ctx.ellipse(0, -r * 0.6, r * 1.6, r * 0.32, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.65); ctx.quadraticCurveTo(-r * 0.9, -r * 1.6, 0, -r * 1.45); ctx.quadraticCurveTo(r * 0.9, -r * 1.6, r * 0.8, -r * 0.65); ctx.closePath(); ctx.fill(); ctx.stroke(); if (lk.band) { ctx.fillStyle = lk.band; ctx.fillRect(-r * 0.8, -r * 0.92, r * 1.6, r * 0.2); } }
    else if (st === 'tricorn') { ctx.beginPath(); ctx.moveTo(-r * 1.5, -r * 0.55); ctx.quadraticCurveTo(0, -r * 0.2, r * 1.45, -r * 0.6); ctx.quadraticCurveTo(r * 0.9, -r * 1.75, 0, -r * 1.55); ctx.quadraticCurveTo(-r * 1.0, -r * 1.8, -r * 1.5, -r * 0.55); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-r * 1.3, -r * 0.6); ctx.quadraticCurveTo(0, -r * 0.3, r * 1.3, -r * 0.65); ctx.stroke(); ctx.fillStyle = '#f7f4ea'; ctx.beginPath(); ctx.arc(0, -r * 1.05, r * 0.2, 0, TAU); ctx.fill(); }
    else if (st === 'helm') { ctx.fillStyle = hat; ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 1.12, Math.PI, 0); ctx.lineTo(r * 1.12, r * 0.3); ctx.lineTo(-r * 1.12, r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = lk.hair; for (let i = 0; i < 5; i++) { const x = -r * 0.9 + i * r * 0.45; ctx.beginPath(); ctx.moveTo(x - 5, -r * 0.95); ctx.lineTo(x, -r * 1.75 + (i === 2 ? -6 : 0)); ctx.lineTo(x + 5, -r * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke(); } }
  }

  function drawHead(ctx, def, c, r, tilt, time) {
    const lk = def.look, st = lk.hairStyle;
    ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(tilt * 0.5);
    // back hair elements
    if (st === 'mane') { ctx.fillStyle = lk.hair; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = -2.6 + i * 0.55, rr = r * (i % 2 ? 1.25 : 1.75); ctx.lineTo(Math.cos(a) * rr - 4, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (st === 'buns') { ball(ctx, -r * 0.7, -r * 0.75, r * 0.5, lk.hair); ball(ctx, r * 0.55, -r * 0.85, r * 0.45, lk.hair); ctx.fillStyle = '#fff'; ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.fillRect(-r * 1.05, -r * 0.6, r * 0.7, r * 0.22); }
    if (lk.band && (st === 'spiky' || st === 'ninja' || lk.bandAll)) { // headband tails flutter smoothly
      ctx.strokeStyle = OUT; ctx.lineWidth = 8; ctx.lineCap = 'round';
      const w1 = Math.sin(time * 9) * 5, w2 = Math.sin(time * 9 + 1.4) * 7;
      ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.35); ctx.quadraticCurveTo(-r * 1.6, -r * 0.3 + w1, -r * 2.3, -r * 0.1 + w2); ctx.stroke();
      ctx.strokeStyle = lk.band; ctx.lineWidth = 4.5; ctx.stroke();
    }
    if (st === 'hood' || st === 'skullhood') ball(ctx, -r * 0.15, -r * 0.05, r * 1.32, lk.hat);
    if (st === 'ponytail') { ctx.strokeStyle = OUT; ctx.lineWidth = 11; ctx.lineCap = 'round'; const w = Math.sin(time * 6) * 4; ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.5); ctx.quadraticCurveTo(-r * 1.6, -r * 0.2 + w, -r * 1.7, r * 0.9 + w); ctx.stroke(); ctx.strokeStyle = lk.hair; ctx.lineWidth = 6.5; ctx.stroke(); }
    // face
    const skin = st === 'ninja' ? lk.top : st === 'skullhood' ? '#ecebe0' : st === 'mask' ? lk.hat : lk.skin;
    ball(ctx, 0, 0, r, skin);
    if (st === 'ninja') { ctx.fillStyle = lk.skin; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 0.18, r * 0.62, r * 0.28, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
    if (st === 'mask') { // luchador mask: crest stripe + flame trim round the eye
      ctx.fillStyle = lk.band || '#ffd23d'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-r * 0.25, -r * 0.98); ctx.quadraticCurveTo(r * 0.1, -r * 0.2, r * 0.05, r * 0.1); ctx.lineTo(-r * 0.2, r * 0.05); ctx.quadraticCurveTo(-r * 0.1, -r * 0.3, -r * 0.55, -r * 0.85); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.12, -r * 0.2); ctx.lineTo(r * 0.3, -r * 0.62); ctx.lineTo(r * 0.45, -r * 0.4); ctx.lineTo(r * 0.62, -r * 0.7); ctx.lineTo(r * 0.85, -r * 0.2); ctx.lineTo(r * 0.5, r * 0.08); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (st === 'robot') { // antenna, bolt and a glowing visor
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.95); ctx.lineTo(-r * 0.2, -r * 1.6); ctx.stroke(); ctx.fillStyle = '#ff3d6a'; ctx.beginPath(); ctx.arc(-r * 0.2, -r * 1.65, 5, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(lk.skin, -0.25); ctx.beginPath(); ctx.arc(-r * 0.45, r * 0.05, r * 0.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#16121f'; ctx.beginPath(); ctx.rect(-r * 0.05, -r * 0.42, r * 1.0, r * 0.38); ctx.fill(); ctx.stroke();
      ctx.fillStyle = lk.band || '#3dfcff'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10; ctx.fillRect(r * 0.05, -r * 0.33, r * 0.8, r * 0.18); ctx.shadowBlur = 0;
      ctx.strokeStyle = OUT; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(r * (0.3 + i * 0.18), r * 0.35); ctx.lineTo(r * (0.3 + i * 0.18), r * 0.6); ctx.stroke(); }
      ctx.restore(); return;
    }
    // hair on top
    ctx.fillStyle = lk.hair; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    if (st === 'spiky') { ctx.beginPath(); ctx.moveTo(-r * 1.05, -r * 0.1); for (let i = 0; i < 6; i++) { const a = Math.PI + 0.2 + i * 0.48; ctx.lineTo(Math.cos(a) * r * 1.55 - 2, Math.sin(a) * r * 1.45 - 2); ctx.lineTo(Math.cos(a + 0.24) * r * 0.95, Math.sin(a + 0.24) * r * 0.95); } ctx.lineTo(r * 0.9, -r * 0.35); ctx.quadraticCurveTo(0, -r * 0.55, -r * 1.05, -r * 0.1); ctx.fill(); ctx.stroke(); }
    else if (st === 'ponytail' || st === 'wizard' || st === 'cowboy' || st === 'witch' || st === 'tricorn') { ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 1.0, Math.PI * 1.95); ctx.quadraticCurveTo(-r * 0.2, -r * 0.35, -r, r * 0.1); ctx.fill(); ctx.stroke(); }
    else if (st === 'topknot') { ball(ctx, -r * 0.2, -r * 1.05, r * 0.35, lk.hair); }
    else if (st === 'buns' || st === 'ninja' || st === 'monk') { if (st !== 'monk') { ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(0, -r * 0.4, -r, -r * 0.05); ctx.fill(); ctx.stroke(); } }
    else if (st === 'flattop') { ctx.beginPath(); ctx.rect(-r * 0.95, -r * 1.55, r * 1.85, r * 1.0); ctx.fill(); ctx.stroke(); }
    else if (st === 'mane') { ctx.beginPath(); ctx.moveTo(-r, -r * 0.3); ctx.lineTo(-r * 0.3, -r * 1.35); ctx.lineTo(0, -r * 0.7); ctx.lineTo(r * 0.45, -r * 1.3); ctx.lineTo(r * 0.7, -r * 0.55); ctx.quadraticCurveTo(0, -r * 0.6, -r, -r * 0.3); ctx.fill(); ctx.stroke(); }
    else if (st === 'beard') { ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.2); ctx.quadraticCurveTo(r * 0.5, r * 1.6, r * 1.0, r * 0.25); ctx.quadraticCurveTo(r * 0.4, r * 0.55, -r * 0.2, r * 0.2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(-r * 0.1, -r * 0.85, r * 0.5, r * 0.2, -0.2, 0, TAU); ctx.fill(); ctx.stroke(); }
    else if (st === 'bald') { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-r * 0.2, -r * 0.55, r * 0.35, r * 0.18, -0.4, 0, TAU); ctx.fill(); }
    if (st === 'monk') { ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(r * 0.1, -r * 0.55, 3, 0, TAU); ctx.fill(); ctx.strokeStyle = shade(lk.skin, -0.3); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.3); ctx.lineTo(-r * 0.1, -r * 0.3); ctx.stroke(); }
    if (lk.band && (st === 'spiky' || (lk.bandAll && st !== 'ninja'))) { ctx.strokeStyle = OUT; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, r * 0.98, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); ctx.strokeStyle = lk.band; ctx.lineWidth = 4.5; ctx.stroke(); }
    if (lk.hat) drawHat(ctx, lk, r);
    if (lk.goggles) { ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-r * 1.0, -r * 0.3); ctx.lineTo(r * 1.0, -r * 0.35); ctx.stroke(); for (const gx of [r * 0.05, r * 0.62]) { ctx.fillStyle = '#9fe8ff'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(gx, -r * 0.32, r * 0.27, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(gx - r * 0.08, -r * 0.4, r * 0.08, 0, TAU); ctx.fill(); } }
    if (lk.shades) { ctx.fillStyle = '#16121f'; ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.42); ctx.lineTo(r * 0.95, -r * 0.45); ctx.lineTo(r * 0.9, -r * 0.12); ctx.lineTo(r * 0.05, -r * 0.1); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(r * 0.55, -r * 0.4, r * 0.18, r * 0.08); }
    if (lk.bombBelt) { /* drawn on body by caller hook */ }
    if (st === 'hood' || st === 'skullhood') { ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-r * 0.15, -r * 0.05, r * 1.32, -1.2, 1.3); ctx.stroke(); }
    if (st === 'skullhood') { ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.15, r * 0.26, 0, TAU); ctx.fill(); ctx.fillStyle = '#9dff6a'; ctx.beginPath(); ctx.arc(r * 0.48, -r * 0.15, r * 0.09, 0, TAU); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(r * (0.2 + i * 0.18), r * 0.35); ctx.lineTo(r * (0.2 + i * 0.18), r * 0.6); ctx.stroke(); } ctx.restore(); return; }
    if (st === 'helm') { ctx.fillStyle = '#ff3d6a'; ctx.shadowColor = '#ff3d6a'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.ellipse(r * 0.5, -r * 0.05, r * 0.25, r * 0.1, 0, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; ctx.restore(); return; }
    // eye + brow + mouth (facing right); champions can pick a face
    const fc = lk.face || 'determined';
    ctx.fillStyle = '#fff'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    if (fc === 'shades') { ctx.fillStyle = '#16121f'; ctx.beginPath(); ctx.moveTo(r * 0.05, -r * 0.35); ctx.lineTo(r * 0.98, -r * 0.35); ctx.lineTo(r * 0.85, -r * 0.02); ctx.lineTo(r * 0.25, -r * 0.02); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(r * 0.55, -r * 0.3, r * 0.15, r * 0.08); }
    else {
      ctx.beginPath(); ctx.ellipse(r * 0.45, -r * 0.15, r * 0.22, fc === 'angry' ? r * 0.18 : r * 0.26, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(r * 0.53, -r * 0.13, r * 0.11, 0, TAU); ctx.fill();
      ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath();
      if (fc === 'angry') { ctx.moveTo(r * 0.15, -r * 0.6); ctx.lineTo(r * 0.75, -r * 0.3); } else if (fc === 'smile') { ctx.moveTo(r * 0.2, -r * 0.45); ctx.quadraticCurveTo(r * 0.45, -r * 0.62, r * 0.75, -r * 0.48); } else { ctx.moveTo(r * 0.18, -r * 0.5); ctx.lineTo(r * 0.75, -r * 0.36); }
      ctx.stroke();
    }
    if (fc === 'scar') { ctx.strokeStyle = '#b8323a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 0.6); ctx.lineTo(r * 0.62, r * 0.25); ctx.stroke(); ctx.lineWidth = 1.5; for (let i = 0; i < 3; i++) { const t = 0.25 + i * 0.25, x = r * (0.3 + 0.32 * t), y = r * (-0.6 + 0.85 * t); ctx.beginPath(); ctx.moveTo(x - r * 0.1, y); ctx.lineTo(x + r * 0.1, y - r * 0.03); ctx.stroke(); } ctx.strokeStyle = OUT; }
    if (lk.patch) { ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(r * 0.48, -r * 0.15, r * 0.3, r * 0.3, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.55); ctx.lineTo(r * 0.98, -r * 0.05); ctx.stroke(); }
    if (st !== 'ninja' && st !== 'beard') { ctx.lineWidth = 2.5; ctx.beginPath(); if (fc === 'smile') { ctx.moveTo(r * 0.3, r * 0.35); ctx.quadraticCurveTo(r * 0.55, r * 0.62, r * 0.8, r * 0.3); } else if (fc === 'angry') { ctx.moveTo(r * 0.35, r * 0.5); ctx.quadraticCurveTo(r * 0.55, r * 0.35, r * 0.78, r * 0.48); } else { ctx.moveTo(r * 0.35, r * 0.45); ctx.lineTo(r * 0.75, r * 0.38); } ctx.stroke(); }
    if (st === 'mane') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(r * 0.45, r * 0.4); ctx.lineTo(r * 0.55, r * 0.68); ctx.lineTo(r * 0.65, r * 0.38); ctx.fill(); }
    ctx.restore();
  }


  // v0.8.3 wheelchair (drawn behind the fighter)
  function drawChair(ctx, lk, time, floor) {
    ctx.save(); ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    const wheel = (x, y, r) => { ctx.fillStyle = '#2a2a33'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#b9c3d6'; ctx.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + time * 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85); ctx.stroke(); } ctx.strokeStyle = OUT; ctx.lineWidth = 3; ball(ctx, x, y, r * 0.2, '#d9dee8'); };
    wheel(-30, -27, 27); wheel(24, -12, 12);
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(-34, -52); ctx.lineTo(22, -52); ctx.lineTo(24, -38); ctx.lineTo(-34, -40); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8e2a22'; ctx.fillRect(-40, -92, 8, 44); ctx.strokeRect(-40, -92, 8, 44);
    ctx.restore();
  }
  // v0.8.3 extras drawn in front: bomb belt, minigun, singe smoke, loose chair
  function drawV83Front(ctx, def, opts, time) {
    const lk = def.look, fs = opts.fs || {};
    ctx.save(); ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    if (lk.bombBelt) {
      ctx.fillStyle = '#4a3020'; ctx.fillRect(-22, -104, 44, 9); ctx.strokeRect(-22, -104, 44, 9);
      for (let i = 0; i < 3; i++) { const x = -14 + i * 14; ctx.fillStyle = '#d93030'; ctx.fillRect(x - 4, -100, 8, 18); ctx.strokeRect(x - 4, -100, 8, 18); ctx.strokeStyle = '#ffd23d'; ctx.beginPath(); ctx.moveTo(x, -100); ctx.quadraticCurveTo(x + 4, -106, x + 1, -110); ctx.stroke(); ctx.strokeStyle = OUT; }
    }
    if (fs.singed) { ctx.fillStyle = 'rgba(90,90,100,0.55)'; for (let i = 0; i < 3; i++) { const t = (time * 0.8 + i * 0.33) % 1; ctx.beginPath(); ctx.arc(-10 + i * 12 + Math.sin(time * 3 + i) * 4, -150 - t * 40, 7 + t * 8, 0, TAU); ctx.fill(); } ctx.fillStyle = 'rgba(30,30,30,0.35)'; ctx.beginPath(); ctx.ellipse(0, -120, 26, 40, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
  }


  // v0.8.4 wheelchair drawn in front of the body so it is fully visible; a loose chair rolls in from behind when returning
  // still seated while winding up the Wheelchair Toss (the chair leaves when it is thrown)
  const nc = (fs) => !!fs.noChair && !(fs.state === 'attack' && fs.move && fs.move.chairThrow && fs.phase === 'startup');
  function drawChairFront(ctx, def, opts, time) {
    const fs = opts.fs || {};
    ctx.save(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    if (nc(fs)) {
      // returning chair rolls in during the last second
      if (fs.chairT !== undefined && fs.chairT > 0 && fs.chairT < 60) {
        const k = fs.chairT / 60, x = -150 * k - 10;
        ctx.translate(x, 0); drawChairShape(ctx, time, 0.9); 
      }
      ctx.restore(); return;
    }
    drawChairShape(ctx, time, 1);
    // minigun mounted on the side
    if (!(def.look.wid && /wheelchair$/.test(def.look.wid))) { ctx.fillStyle = '#4b5566'; ctx.fillRect(16, -66, 44, 11); ctx.strokeRect(16, -66, 44, 11);
    ctx.fillStyle = '#2a2a33'; for (let i = 0; i < 3; i++) ctx.fillRect(58, -65 + i * 3.6, 9, 2.2); }
    else { chairRarity(ctx, def.look.wid, time); if (/^thunder_/.test(def.look.wid)) { ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-22, -28, 23, 0, TAU); ctx.stroke(); } }
    ctx.fillStyle = '#2a2a33'; for (let i = 0; i < 3; i++) ctx.fillRect(58, -65 + i * 3.6, 9, 2.2);
    ctx.restore();
  }
  // v0.8.5: Wheelchair weapon held overhead while flipped upside down (swung toward the enemy)
  function drawHeldChair(ctx, def, pts, pose, time) {
    const a = pts.handF || [20, -60];
    ctx.save(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.translate(a[0], a[1]); ctx.rotate(Math.PI + 0.35 * pose.flip); ctx.translate(-6, 70);
    drawChairShape(ctx, time, 0.85);
    chairRarity(ctx, def.look.wid, time);
    ctx.restore();
  }
  function chairRarity(ctx, id, time) {
    if (/^racing_/.test(id)) { ctx.fillStyle = 'rgba(120,200,255,0.95)'; for (let i = 0; i < 4; i++) { const a = time * 3 + i * 1.57; ctx.fillRect(-30 + Math.cos(a) * 46 - 2, -50 + Math.sin(a) * 36 - 2, 4, 4); } }
    else if (/^thunder_/.test(id)) { ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-2, -50, 58 + 3 * Math.sin(time * 9), 0, TAU); ctx.stroke(); ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-20, -110); ctx.lineTo(-8, -90); ctx.lineTo(-18, -88); ctx.lineTo(-4, -66); ctx.stroke(); }
  }
  // v0.8.5: Minigun weapon held in both hands, barrels spin while attacking
  function drawHeldGun(ctx, def, pts, opts) {
    const fs = opts.fs || {}, time = opts.time || 0, firing = fs.state === 'attack';
    const a = pts.handF || [20, -80], id = def.look.wid, L = /^dragon_/.test(id), R = /^heavy_/.test(id);
    ctx.save(); ctx.translate(a[0] - 14, a[1]); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    if (L) { ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 6; ctx.strokeRect(-4, -12, 62, 24); ctx.strokeStyle = OUT; ctx.lineWidth = 2; }
    ctx.fillStyle = L ? '#8a1f1f' : R ? '#2f4f3a' : '#3c4250'; ctx.fillRect(0, -11, 34, 22); ctx.strokeRect(0, -11, 34, 22);
    ctx.fillStyle = '#23232c'; ctx.fillRect(6, 8, 12, 16); ctx.strokeRect(6, 8, 12, 16);
    const n = R ? 6 : 5, spin = firing ? time * 40 : time * 3;
    for (let i = 0; i < n; i++) { const y = -9 + (18 * i) / (n - 1) + Math.sin(spin + i) * 1.2; ctx.fillStyle = '#6b7384'; ctx.fillRect(34, y - 1.6, 30, 3.2); ctx.strokeRect(34, y - 1.6, 30, 3.2); }
    ctx.fillStyle = '#1b1b22'; ctx.fillRect(60, -10, 5, 20);
    if (firing && fs.phase !== 'startup') { ctx.fillStyle = '#ffe36a'; ctx.beginPath(); ctx.moveTo(66, -7); ctx.lineTo(66 + 14 + 8 * Math.sin(time * 50), 0); ctx.lineTo(66, 7); ctx.closePath(); ctx.fill(); }
    if (R) { ctx.fillStyle = 'rgba(120,200,255,0.95)'; for (let i = 0; i < 3; i++) { const q = time * 4 + i * 2.1; ctx.fillRect(10 + Math.cos(q) * 24, -20 + Math.sin(q) * 8, 3.5, 3.5); } }
    if (L) { for (let i = 0; i < 5; i++) { const q = time * 6 + i * 1.3; ctx.fillStyle = i % 2 ? '#ff7a1a' : '#ffd34a'; ctx.beginPath(); ctx.moveTo(4 + i * 6, -12); ctx.lineTo(8 + i * 6 + Math.sin(q) * 3, -24 - 4 * Math.sin(q)); ctx.lineTo(11 + i * 6, -12); ctx.closePath(); ctx.fill(); } }
    ctx.restore();
  }
  function drawChairShape(ctx, time, sc) {
    ctx.save(); ctx.scale(sc, sc);
    const wheel = (x, y, r) => { ctx.fillStyle = '#23232c'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#c3ccdd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, TAU); ctx.stroke(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + time * 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.76, y + Math.sin(a) * r * 0.76); ctx.stroke(); } ctx.strokeStyle = OUT; ctx.lineWidth = 3; ball(ctx, x, y, r * 0.18, '#e2e7f0'); };
    // push handle + backrest
    ctx.strokeStyle = '#8e2a22'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-30, -70); ctx.lineTo(-40, -112); ctx.stroke(); ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(-34, -108); ctx.lineTo(-20, -106); ctx.lineTo(-16, -62); ctx.lineTo(-32, -62); ctx.closePath(); ctx.fill(); ctx.stroke();
    // big rear wheel and small front caster
    wheel(-22, -28, 28); wheel(40, -10, 10);
    // frame
    ctx.strokeStyle = '#9aa4b8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-22, -28); ctx.lineTo(-24, -60); ctx.lineTo(30, -58); ctx.lineTo(38, -20); ctx.stroke(); ctx.strokeStyle = OUT;
    // seat
    ctx.fillStyle = '#d9483b'; ctx.beginPath(); ctx.moveTo(-28, -64); ctx.lineTo(30, -62); ctx.lineTo(30, -52); ctx.lineTo(-28, -52); ctx.closePath(); ctx.fill(); ctx.stroke();
    // footrest
    ctx.strokeStyle = '#9aa4b8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(30, -56); ctx.lineTo(44, -22); ctx.stroke(); ctx.strokeStyle = OUT;
    ctx.fillStyle = '#3a3a46'; ctx.fillRect(36, -20, 20, 6); ctx.strokeRect(36, -20, 20, 6);
    ctx.restore();
  }

  // Draw a fighter in screen space.
  function drawFighter(ctx, def, pose, sx, sy, scale, face, opts) {
    opts = opts || {};
    ctx.save();
    ctx.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
    // ground shadow
    if (opts.shadowY !== undefined) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath();
      const sw = 34 * scale * (def.look.build || 1) * (1 - Math.min(0.5, (opts.shadowY - sy) / (300 * scale)));
      ctx.ellipse(sx, opts.shadowY, sw, sw * 0.22, 0, 0, TAU); ctx.fill();
    }
    ctx.translate(sx, sy);
    let sxScale = face;
    if (pose.spin !== undefined) sxScale *= Math.cos(pose.spin * 2.2) >= 0 ? Math.max(0.25, Math.cos(pose.spin * 2.2)) : Math.min(-0.25, Math.cos(pose.spin * 2.2));
    ctx.scale(sxScale * scale, scale);
    if (def.look.handstand && !(opts.fs && false)) { const hh = 150 * (def.look.height || 1); ctx.translate(0, -hh); ctx.rotate(Math.PI); pose = Object.assign({}, pose, { armF: [2.95, 0.05], armB: [3.25, 0.05] }); }
    if (pose.rot && pose.flip) { const pivotY = -60 * (def.look.height || 1), k = pose.flip, py = -78 * (def.look.height || 1); /* pivot near body centre */ ctx.translate(0, py); ctx.rotate(pose.rot); ctx.translate(0, -py); } else if (pose.rot) { const pivotY = -60 * (def.look.height || 1); if (Math.abs(pose.rot) > 1.6) { ctx.translate(0, pivotY); ctx.rotate(pose.rot); ctx.translate(0, -pivotY); } else { ctx.rotate(pose.rot); } }
    const held = !!(def.look.wid && /wheelchair$/.test(def.look.wid));
    if (def.look.wheelchair || (held && !(pose.flip > 0.02))) drawChairFront(ctx, def, opts, opts.time || 0);
    const pts = drawFighterLocal(ctx, def, pose, opts.time || 0, opts);
    if (held && pose.flip > 0.02) {
      // undo the flip transform, then hold the chair overhead (above the upside-down fighter), swinging it toward the enemy
      const py = -78 * (def.look.height || 1); ctx.translate(0, py); ctx.rotate(-pose.rot); ctx.translate(0, -py);
      ctx.save(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      const sw = Math.sin(pose.flip * Math.PI) * 0.0 + (opts.fs && opts.fs.phase === 'active' ? 0.5 : 0);
      ctx.translate(10 + 26 * pose.flip, -196 + 30 * (1 - pose.flip)); ctx.rotate(-0.5 + sw + 0.6 * pose.flip); ctx.scale(0.85, 0.85);
      drawChairShape(ctx, opts.time || 0, 1); chairRarity(ctx, def.look.wid, opts.time || 0);
      ctx.restore();
    }
    if (def.look.wid && /minigun$/.test(def.look.wid) && pts) drawHeldGun(ctx, def, pts, opts);
    if (!def.look.handstand) drawV83Front(ctx, def, opts, opts.time || 0);

    ctx.restore();
    return pts;
  }

  // ---------- Arenas ----------
  const ARENAS = [
    { id: 'rooftop', name: 'Sunset Dojo Rooftop' },
    { id: 'harbour', name: 'Neon Harbour' },
    { id: 'volcano', name: 'Volcano Crater', price: 200 },
    { id: 'frozen', name: 'Frozen Temple', price: 200 },
    { id: 'castle', name: 'Haunted Castle', price: 200 },
    { id: 'pier', name: 'Carnival Pier', price: 200 },
  ];
  function drawArena(ctx, idx, W, H, groundY, camX, scale, time) {
    const px = (par) => -(camX - 400) * scale * par;
    if (idx >= 2) return drawArenaX(ctx, idx, W, H, groundY, camX, scale, time, px);
    if (idx === 0) {
      const g = ctx.createLinearGradient(0, 0, 0, groundY);
      g.addColorStop(0, '#ff7eb3'); g.addColorStop(0.55, '#ffb36b'); g.addColorStop(1, '#ffe08a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, groundY);
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(W / 2 + px(0.1), groundY * 0.55, 60 * scale, 0, TAU); ctx.fill();
      // distant mountains / pagoda skyline
      ctx.fillStyle = '#c9608f';
      ctx.beginPath(); ctx.moveTo(-50, groundY * 0.8);
      for (let i = -2; i < 12; i++) { const x = W / 2 + px(0.25) + (i * 150 - 600) * scale; ctx.lineTo(x, groundY * (0.5 + ((i * 37) % 5) * 0.04)); ctx.lineTo(x + 75 * scale, groundY * 0.8); }
      ctx.lineTo(W + 50, groundY * 0.8); ctx.lineTo(W + 50, groundY); ctx.lineTo(-50, groundY); ctx.fill();
      ctx.fillStyle = '#8e3d6b';
      for (let i = -3; i < 9; i++) { const x = W / 2 + px(0.5) + (i * 210 - 500) * scale, w = 70 * scale, hh = (90 + (i * 53 % 4) * 30) * scale; ctx.fillRect(x, groundY - hh, w, hh);
        ctx.beginPath(); ctx.moveTo(x - 14 * scale, groundY - hh); ctx.lineTo(x + w / 2, groundY - hh - 30 * scale); ctx.lineTo(x + w + 14 * scale, groundY - hh); ctx.fill(); }
      // railing with lanterns
      const rx = px(1);
      ctx.fillStyle = '#5a2a1c'; ctx.fillRect(0, groundY - 46 * scale, W, 8 * scale);
      for (let i = -2; i < 16; i++) { const x = W / 2 + rx + (i * 70 - 560) * scale; ctx.fillRect(x, groundY - 46 * scale, 6 * scale, 46 * scale); }
      for (let i = -1; i < 8; i++) { const x = W / 2 + rx + (i * 160 - 560) * scale, y = groundY - 70 * scale + Math.sin(time * 2 + i) * 2 * scale;
        ctx.strokeStyle = '#5a2a1c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, groundY - 46 * scale); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = '#ff3d3d'; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(x, y, 11 * scale, 14 * scale, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
      // wooden floor
      const fg = ctx.createLinearGradient(0, groundY, 0, H); fg.addColorStop(0, '#c4844a'); fg.addColorStop(1, '#8d5428');
      ctx.fillStyle = fg; ctx.fillRect(0, groundY, W, H - groundY);
      ctx.strokeStyle = 'rgba(70,30,10,0.45)'; ctx.lineWidth = 2;
      for (let i = -12; i < 24; i++) { const x0 = W / 2 + rx + (i * 60 - 400) * scale; ctx.beginPath(); ctx.moveTo(x0, groundY); ctx.lineTo(W / 2 + (x0 - W / 2) * 1.9, H); ctx.stroke(); }
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, groundY);
      g.addColorStop(0, '#120c3a'); g.addColorStop(0.7, '#3b1d6e'); g.addColorStop(1, '#6a2c8c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, groundY);
      ctx.fillStyle = '#fff'; for (let i = 0; i < 30; i++) { const x = ((i * 97) % 700) * scale + W / 2 - 350 * scale + px(0.05), y = ((i * 53) % 220) * scale * 0.6; ctx.globalAlpha = 0.4 + 0.4 * Math.sin(time * 2 + i); ctx.fillRect(x, y, 2, 2); } ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffeec2'; ctx.beginPath(); ctx.arc(W / 2 + px(0.1) + 120 * scale, groundY * 0.3, 34 * scale, 0, TAU); ctx.fill();
      // sea
      ctx.fillStyle = '#1d3f8f'; ctx.fillRect(0, groundY * 0.72, W, groundY * 0.28);
      ctx.strokeStyle = 'rgba(120,200,255,0.5)'; ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) { const y = groundY * (0.76 + i * 0.04); ctx.beginPath(); for (let x = -20; x < W + 20; x += 20) ctx.lineTo(x, y + Math.sin(x * 0.05 + time * 2 + i) * 2); ctx.stroke(); }
      // cranes and boats
      ctx.fillStyle = '#2a1650';
      for (let i = -2; i < 6; i++) { const x = W / 2 + px(0.35) + (i * 260 - 300) * scale; ctx.fillRect(x, groundY * 0.3, 10 * scale, groundY * 0.45); ctx.fillRect(x - 40 * scale, groundY * 0.3, 120 * scale, 8 * scale); }
      // crates with neon
      const rx = px(1);
      const cols = ['#ff3da8', '#3dfcff', '#ffe23d'];
      for (let i = -2; i < 10; i++) { const x = W / 2 + rx + (i * 130 - 600) * scale, w = 70 * scale, hh = (40 + (i * 7 % 3) * 22) * scale;
        ctx.fillStyle = '#3a2a6a'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.fillRect(x, groundY - hh, w, hh); ctx.strokeRect(x, groundY - hh, w, hh);
        ctx.strokeStyle = cols[(i + 9) % 3]; ctx.lineWidth = 2; ctx.strokeRect(x + 5 * scale, groundY - hh + 5 * scale, w - 10 * scale, hh - 10 * scale); }
      ctx.strokeStyle = '#ff3da8'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = -10; x < W + 10; x += 8) ctx.lineTo(x, groundY - 120 * scale + Math.sin((x - rx) * 0.02) * 10 * scale); ctx.stroke();
      for (let i = -6; i < 40; i++) { const x = W / 2 + rx + (i * 28 - 560) * scale, y = groundY - 120 * scale + Math.sin((x - W / 2 - rx + (W / 2 + rx) - rx) * 0) * 0; void y; }
      // concrete floor
      const fg = ctx.createLinearGradient(0, groundY, 0, H); fg.addColorStop(0, '#565a78'); fg.addColorStop(1, '#2c2f48');
      ctx.fillStyle = fg; ctx.fillRect(0, groundY, W, H - groundY);
      ctx.fillStyle = '#ffd23d'; for (let i = -10; i < 20; i++) { const x0 = W / 2 + rx + (i * 90 - 400) * scale; ctx.beginPath(); ctx.moveTo(x0, groundY + 8 * scale); ctx.lineTo(x0 + 40 * scale, groundY + 8 * scale); ctx.lineTo(x0 + 44 * scale, groundY + 14 * scale); ctx.lineTo(x0 + 2 * scale, groundY + 14 * scale); ctx.fill(); }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, groundY, W, 4);
  }

  function drawArenaX(ctx, idx, W, H, groundY, camX, scale, time, px) {
    const X = (wx, par) => W / 2 + px(par) + (wx - 400) * scale; // world x -> screen for a parallax layer
    const sky = (c) => { const g = ctx.createLinearGradient(0, 0, 0, groundY); c.forEach((col, i) => g.addColorStop(i / (c.length - 1), col)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, groundY); };
    const floor = (a, b) => { const g = ctx.createLinearGradient(0, groundY, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, groundY, W, H - groundY); };
    if (idx === 2) { // volcano crater
      sky(['#2a0a14', '#7a1a1a', '#e8541e']);
      ctx.fillStyle = '#3a0f12'; ctx.beginPath(); ctx.moveTo(X(-300, 0.2), groundY); ctx.lineTo(X(250, 0.2), groundY * 0.35); ctx.lineTo(X(550, 0.2), groundY * 0.35); ctx.lineTo(X(1100, 0.2), groundY); ctx.fill();
      ctx.fillStyle = '#ff9a2a'; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 3); ctx.beginPath(); ctx.ellipse(X(400, 0.2), groundY * 0.36, 150 * scale, 14 * scale, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      for (let i = 0; i < 14; i++) { const t = (time * 0.4 + i * 0.37) % 1; ctx.fillStyle = 'rgba(255,170,60,' + (1 - t) + ')'; ctx.beginPath(); ctx.arc(X(200 + ((i * 97) % 400), 0.4), groundY * (0.9 - t * 0.8), 3 * scale, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#4a1a14'; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
      for (let i = -3; i < 10; i++) { const x = X(i * 140 - 100, 1), hh = (50 + (i * 31 % 3) * 25) * scale; ctx.beginPath(); ctx.moveTo(x, groundY); ctx.lineTo(x + 20 * scale, groundY - hh); ctx.lineTo(x + 60 * scale, groundY - hh * 0.8); ctx.lineTo(x + 80 * scale, groundY); ctx.fill(); ctx.stroke(); }
      floor('#5a2418', '#2a0c0a');
      ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(time * 4);
      for (let i = -6; i < 14; i++) { const x = X(i * 110, 1); ctx.beginPath(); ctx.moveTo(x, groundY + 10 * scale); ctx.lineTo(x + 30 * scale, groundY + 30 * scale); ctx.lineTo(x + 18 * scale, groundY + 60 * scale); ctx.stroke(); } ctx.globalAlpha = 1;
    } else if (idx === 3) { // frozen temple
      sky(['#9fd8ff', '#d8f0ff', '#ffffff']);
      ctx.fillStyle = '#bfe2f5'; ctx.beginPath(); ctx.moveTo(-10, groundY * 0.85); for (let i = -2; i < 12; i++) { const x = X(i * 160 - 400, 0.2); ctx.lineTo(x, groundY * 0.4); ctx.lineTo(x + 80 * scale, groundY * 0.85); } ctx.lineTo(W + 10, groundY); ctx.lineTo(-10, groundY); ctx.fill();
      ctx.fillStyle = '#e8f6ff'; ctx.strokeStyle = '#5a8ab0'; ctx.lineWidth = 3;
      const tx = X(400, 0.5); ctx.fillRect(tx - 120 * scale, groundY - 150 * scale, 240 * scale, 150 * scale); ctx.strokeRect(tx - 120 * scale, groundY - 150 * scale, 240 * scale, 150 * scale);
      ctx.beginPath(); ctx.moveTo(tx - 150 * scale, groundY - 150 * scale); ctx.lineTo(tx, groundY - 220 * scale); ctx.lineTo(tx + 150 * scale, groundY - 150 * scale); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let i = -1; i <= 1; i++) { ctx.fillStyle = '#7fc4ee'; ctx.fillRect(tx + i * 70 * scale - 12 * scale, groundY - 130 * scale, 24 * scale, 130 * scale); }
      ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { const y = ((time * 30 + i * 47) % (groundY + 20)), x = ((i * 89 + Math.sin(time + i) * 20) % W + W) % W; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(x, y, 2, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
      floor('#d6eefa', '#8fbedb');
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; for (let i = -8; i < 16; i++) { const x = X(i * 80, 1); ctx.beginPath(); ctx.moveTo(x, groundY + 6); ctx.lineTo(x + 40 * scale, groundY + 20 * scale); ctx.stroke(); }
    } else if (idx === 4) { // haunted castle
      sky(['#0a0a1a', '#1e1a3a', '#3a2a5a']);
      ctx.fillStyle = '#f2f0d0'; ctx.beginPath(); ctx.arc(X(250, 0.08), groundY * 0.28, 44 * scale, 0, TAU); ctx.fill();
      ctx.fillStyle = '#16122a';
      const cx = X(450, 0.35); ctx.fillRect(cx - 160 * scale, groundY - 200 * scale, 320 * scale, 200 * scale);
      for (const o of [-160, 120]) { ctx.fillRect(cx + o * scale, groundY - 280 * scale, 40 * scale, 280 * scale); ctx.beginPath(); ctx.moveTo(cx + (o - 8) * scale, groundY - 280 * scale); ctx.lineTo(cx + (o + 20) * scale, groundY - 330 * scale); ctx.lineTo(cx + (o + 48) * scale, groundY - 280 * scale); ctx.fill(); }
      ctx.fillStyle = '#ffd23d'; for (let i = 0; i < 5; i++) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7); ctx.fillRect(cx + (-120 + i * 55) * scale, groundY - 150 * scale, 14 * scale, 22 * scale); } ctx.globalAlpha = 1;
      for (let i = 0; i < 3; i++) { const gx = X(150 + i * 250 + Math.sin(time * 0.7 + i) * 40, 0.6), gy = groundY * 0.45 + Math.sin(time * 1.3 + i * 2) * 14; ctx.globalAlpha = 0.45; ctx.fillStyle = '#e6f0ff'; ctx.beginPath(); ctx.arc(gx, gy, 14 * scale, Math.PI, 0); ctx.lineTo(gx + 14 * scale, gy + 18 * scale); ctx.lineTo(gx - 14 * scale, gy + 18 * scale); ctx.fill(); ctx.fillStyle = '#16122a'; ctx.fillRect(gx - 6 * scale, gy - 2, 3, 4); ctx.fillRect(gx + 3 * scale, gy - 2, 3, 4); } ctx.globalAlpha = 1;
      ctx.fillStyle = '#2a2440'; ctx.strokeStyle = OUT; ctx.lineWidth = 3; for (let i = -3; i < 12; i++) { const x = X(i * 100 - 100, 1); ctx.fillRect(x, groundY - 60 * scale, 50 * scale, 60 * scale); ctx.strokeRect(x, groundY - 60 * scale, 50 * scale, 60 * scale); }
      floor('#3a3450', '#18142a');
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; for (let i = -10; i < 20; i++) { const x = X(i * 70, 1); ctx.strokeRect(x, groundY + 4, 70 * scale, 18 * scale); }
    } else { // carnival pier
      sky(['#3a1a6a', '#ff6aa0', '#ffcf7a']);
      const wx = X(560, 0.3), wy = groundY - 170 * scale, R = 120 * scale, rot = time * 0.3;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(wx, wy, R, 0, TAU); ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = rot + i * TAU / 8; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * R, wy + Math.sin(a) * R); ctx.stroke(); ctx.fillStyle = ['#ff3d6a', '#3dfcff', '#ffd23d', '#7dff9a'][i % 4]; ctx.beginPath(); ctx.arc(wx + Math.cos(a) * R, wy + Math.sin(a) * R + 10 * scale, 11 * scale, 0, TAU); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx - 60 * scale, groundY); ctx.moveTo(wx, wy); ctx.lineTo(wx + 60 * scale, groundY); ctx.stroke();
      for (let i = -2; i < 8; i++) { const x = X(i * 170 - 200, 0.6); ctx.fillStyle = i % 2 ? '#ff3d6a' : '#fff'; ctx.beginPath(); ctx.moveTo(x, groundY - 90 * scale); ctx.lineTo(x + 40 * scale, groundY - 130 * scale); ctx.lineTo(x + 80 * scale, groundY - 90 * scale); ctx.fill(); ctx.fillStyle = '#ffe9b0'; ctx.fillRect(x + 6 * scale, groundY - 90 * scale, 68 * scale, 90 * scale); }
      ctx.strokeStyle = '#5a2a1c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, groundY - 40 * scale); ctx.lineTo(W, groundY - 40 * scale); ctx.stroke();
      for (let i = -6; i < 40; i++) { const x = X(i * 30 - 200, 1); ctx.fillStyle = ['#ff3d6a', '#ffd23d', '#3dfcff'][(i + 60) % 3]; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 5 + i); ctx.beginPath(); ctx.arc(x, groundY - 40 * scale + 6, 4 * scale, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
      floor('#b07a4a', '#6a4424');
      ctx.strokeStyle = 'rgba(60,30,10,0.5)'; ctx.lineWidth = 2; for (let i = 0; i < 6; i++) { const y = groundY + (i + 1) * (H - groundY) / 7; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, groundY, W, 4);
  }

  function hueShift(hex, deg) {
    const n = parseInt(hex.slice(1), 16); let r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, bl = (n & 255) / 255;
    const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl); let h = 0, sat = 0; const l = (mx + mn) / 2;
    if (mx !== mn) { const dd = mx - mn; sat = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn); h = mx === r ? (g - bl) / dd + (g < bl ? 6 : 0) : mx === g ? (bl - r) / dd + 2 : (r - g) / dd + 4; h /= 6; }
    if (sat < 0.12) { sat = 0.55; } // greys and whites get a tint so the change is visible
    h = (h + deg / 360) % 1; const L2 = sat < 0.6 && l > 0.85 ? 0.62 : l;
    const q = L2 < 0.5 ? L2 * (1 + sat) : L2 + sat - L2 * sat, p = 2 * L2 - q;
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    const to = (v) => ('0' + Math.round(v * 255).toString(16)).slice(-2);
    return '#' + to(f(h + 1 / 3)) + to(f(h)) + to(f(h - 1 / 3));
  }
  const outfitCache = {};
  function outfitDef(def, alt) {
    if (!alt) return def;
    if (outfitCache[def.id]) return outfitCache[def.id];
    const lk = Object.assign({}, def.look);
    for (const k of ['top', 'sleeve', 'pants', 'shin', 'feet', 'glove', 'belt', 'band', 'hat', 'robe', 'cape']) { const v = lk[k]; if (v && v[0] === '#' && !(k === 'glove' && v === lk.skin)) lk[k] = hueShift(v, 150); }
    return (outfitCache[def.id] = Object.assign({}, def, { look: lk }));
  }

  window.BBArt = { weaponIcon, weaponFrames, WSPEC, outfitDef, drawFighter, targetPose, smoothPose, POSES, ARENAS, drawArena, ease, shade, OUT };
})();
