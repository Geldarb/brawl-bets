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
    thrown: P({ lean: -0.9, head: -0.5, armF: [2.4, 0.4], armB: [2.0, 0.6], legF: [1.4, -0.5], legB: [0.8, -0.8] }),
  };
  const ANIM = { punch: ['punchW', 'punchH'], chop: ['chopW', 'chopH'], kick: ['kickW', 'kickH'], highkick: ['kickW', 'hkickH'], sweep: ['sweepW', 'sweepH'], uppercut: ['upperW', 'upperH'] };
  const SPECIAL_ANIM = { projectile: ['pushW', 'pushH'], spin: ['crouch', 'spin'], grab: ['grabW', 'grabW'], teleport: ['crouch', 'kickH'], shock: ['crouch', 'shock'], dash: ['punchW', 'dash'], flip: ['crouch', 'flip'], flame: ['breathW', 'breathH'] };

  function lerpPose(a, b, t) {
    return { lean: lerp(a.lean, b.lean, t), head: lerp(a.head, b.head, t), rot: lerp(a.rot, b.rot, t),
      armF: [lerp(a.armF[0], b.armF[0], t), lerp(a.armF[1], b.armF[1], t)], armB: [lerp(a.armB[0], b.armB[0], t), lerp(a.armB[1], b.armB[1], t)],
      legF: [lerp(a.legF[0], b.legF[0], t), lerp(a.legF[1], b.legF[1], t)], legB: [lerp(a.legB[0], b.legB[0], t), lerp(a.legB[1], b.legB[1], t)] };
  }
  function copyPose(p) { return lerpPose(p, p, 0); }

  // Target pose from simulation state. sub = fractional tick (0..1) for interpolation.
  function targetPose(f, time, sub, matchOver) {
    const st = f.state;
    const breathe = Math.sin(time * 4.2 + f.side * 1.3);
    let p;
    if (st === 'idle' || st === 'win' || st === 'block') {
      p = copyPose(st === 'win' ? (matchOver === 'win' ? POSES.win : POSES.idle) : st === 'block' ? POSES.block : POSES.idle);
      if (matchOver === 'lose' && st !== 'ko') p = copyPose(POSES.lose);
      p.legF[1] -= 0.08 + breathe * 0.07; p.legB[1] -= 0.06 + breathe * 0.06; p.legF[0] += 0.03 + breathe * 0.025; p.legB[0] -= 0.02 + breathe * 0.02;
      p.armF[1] += breathe * 0.06; p.armB[1] += breathe * 0.05;
      if (st === 'win' && matchOver === 'win') { p.armF[0] = 2.9 + Math.sin(time * 6) * 0.12; }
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
    if (st === 'ko' || st === 'down') {
      const k = st === 'ko' ? clamp((f.t + sub) / 36, 0, 1) : 1;
      p = lerpPose(POSES.hit, POSES.thrown, ease.outCubic(k));
      p.rot = -1.45 * ease.outBack(k);
      if (st === 'down' && f.t < 14) { const g = 1 - f.t / 14; p = lerpPose(p, POSES.crouch, g); p.rot = -1.45 * (1 - g); }
      return p;
    }
    if (st === 'attack') {
      const mv = f.move; if (!mv) return copyPose(POSES.idle);
      const pair = f.kind === 'special' ? SPECIAL_ANIM[mv.type] : ANIM[mv.anim];
      const W = POSES[pair[0]], Hh = POSES[pair[1]];
      const [su, ac, rc] = f.pd;
      if (f.phase === 'startup') return lerpPose(POSES.idle, W, ease.outCubic(clamp((f.t + sub) / su, 0, 1)));
      if (f.phase === 'active') {
        p = lerpPose(W, Hh, ease.outQuad(clamp((f.t + sub) / Math.min(3, ac), 0, 1)));
        if (f.kind === 'special' && mv.type === 'flip') p.rot = -TAU * ease.inOutCubic(clamp((f.t + sub) / ac, 0, 1));
        if (f.kind === 'special' && mv.type === 'spin') p.spin = (f.t + sub) * 0.55;
        if (f.kind === 'special' && mv.type === 'shock') { p.armF[0] += Math.sin(time * 40) * 0.1; p.armB[0] -= Math.sin(time * 37) * 0.1; }
        return p;
      }
      if (f.phase === 'throw') {
        const k = clamp((f.t + sub) / mv.throwT, 0, 1);
        return k < 0.55 ? lerpPose(POSES.grabW, POSES.lift, ease.inOutCubic(k / 0.55)) : lerpPose(POSES.lift, POSES.slam, ease.outCubic((k - 0.55) / 0.45));
      }
      if (f.phase === 'recovery') return lerpPose(f.kind === 'special' && mv.type === 'grab' ? POSES.slam : Hh, POSES.idle, ease.inOutCubic(clamp((f.t + sub) / rc, 0, 1)));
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
  function drawFighterLocal(ctx, def, pose, time) {
    const lk = def.look, h = lk.height || 1, b = lk.build || 1, str = lk.stretchy ? 1.18 : 1;
    const TH = 44 * h, SH = 44 * h, TOR = 56 * h, UA = 31 * h * str, FA = 29 * h * str, HR = 19 * Math.sqrt(h);
    const ext = (l) => TH * Math.cos(l[0]) + SH * Math.cos(l[0] + l[1]);
    const hipY = -Math.max(ext(pose.legF), ext(pose.legB), 30);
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
    const [aBj, aBe] = limb(sh, armAng(pose.armB), UA, FA);
    const [aFj, aFe] = limb(sh, armAng(pose.armF), UA, FA);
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
    // head
    const hd = dir(pose.lean + pose.head);
    const head = [neck[0] + hd[0] * (HR + 2), neck[1] - hd[1] * (HR + 2)];
    drawHead(ctx, def, head, HR, pose.lean + pose.head, time);
    drawArm(aFj, aFe, false);
    return { head, hip, handF: aFe, footF: lFe };
  }

  function drawHead(ctx, def, c, r, tilt, time) {
    const lk = def.look, st = lk.hairStyle;
    ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(tilt * 0.5);
    // back hair elements
    if (st === 'mane') { ctx.fillStyle = lk.hair; ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = -2.6 + i * 0.55, rr = r * (i % 2 ? 1.25 : 1.75); ctx.lineTo(Math.cos(a) * rr - 4, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (st === 'buns') { ball(ctx, -r * 0.7, -r * 0.75, r * 0.5, lk.hair); ball(ctx, r * 0.55, -r * 0.85, r * 0.45, lk.hair); ctx.fillStyle = '#fff'; ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.fillRect(-r * 1.05, -r * 0.6, r * 0.7, r * 0.22); }
    if (lk.band && (st === 'spiky' || st === 'ninja')) { // headband tails flutter smoothly
      ctx.strokeStyle = OUT; ctx.lineWidth = 8; ctx.lineCap = 'round';
      const w1 = Math.sin(time * 9) * 5, w2 = Math.sin(time * 9 + 1.4) * 7;
      ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.35); ctx.quadraticCurveTo(-r * 1.6, -r * 0.3 + w1, -r * 2.3, -r * 0.1 + w2); ctx.stroke();
      ctx.strokeStyle = lk.band; ctx.lineWidth = 4.5; ctx.stroke();
    }
    // face
    const skin = st === 'ninja' ? lk.top : lk.skin;
    ball(ctx, 0, 0, r, skin);
    if (st === 'ninja') { ctx.fillStyle = lk.skin; ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 0.18, r * 0.62, r * 0.28, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
    // hair on top
    ctx.fillStyle = lk.hair; ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    if (st === 'spiky') { ctx.beginPath(); ctx.moveTo(-r * 1.05, -r * 0.1); for (let i = 0; i < 6; i++) { const a = Math.PI + 0.2 + i * 0.48; ctx.lineTo(Math.cos(a) * r * 1.55 - 2, Math.sin(a) * r * 1.45 - 2); ctx.lineTo(Math.cos(a + 0.24) * r * 0.95, Math.sin(a + 0.24) * r * 0.95); } ctx.lineTo(r * 0.9, -r * 0.35); ctx.quadraticCurveTo(0, -r * 0.55, -r * 1.05, -r * 0.1); ctx.fill(); ctx.stroke(); }
    else if (st === 'buns' || st === 'ninja' || st === 'monk') { if (st !== 'monk') { ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(0, -r * 0.4, -r, -r * 0.05); ctx.fill(); ctx.stroke(); } }
    else if (st === 'flattop') { ctx.beginPath(); ctx.rect(-r * 0.95, -r * 1.55, r * 1.85, r * 1.0); ctx.fill(); ctx.stroke(); }
    else if (st === 'mane') { ctx.beginPath(); ctx.moveTo(-r, -r * 0.3); ctx.lineTo(-r * 0.3, -r * 1.35); ctx.lineTo(0, -r * 0.7); ctx.lineTo(r * 0.45, -r * 1.3); ctx.lineTo(r * 0.7, -r * 0.55); ctx.quadraticCurveTo(0, -r * 0.6, -r, -r * 0.3); ctx.fill(); ctx.stroke(); }
    else if (st === 'beard') { ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.2); ctx.quadraticCurveTo(r * 0.5, r * 1.6, r * 1.0, r * 0.25); ctx.quadraticCurveTo(r * 0.4, r * 0.55, -r * 0.2, r * 0.2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.ellipse(-r * 0.1, -r * 0.85, r * 0.5, r * 0.2, -0.2, 0, TAU); ctx.fill(); ctx.stroke(); }
    else if (st === 'bald') { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-r * 0.2, -r * 0.55, r * 0.35, r * 0.18, -0.4, 0, TAU); ctx.fill(); }
    if (st === 'monk') { ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(r * 0.1, -r * 0.55, 3, 0, TAU); ctx.fill(); ctx.strokeStyle = shade(lk.skin, -0.3); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.3); ctx.lineTo(-r * 0.1, -r * 0.3); ctx.stroke(); }
    if (lk.band && st === 'spiky') { ctx.strokeStyle = OUT; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, r * 0.98, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke(); ctx.strokeStyle = lk.band; ctx.lineWidth = 4.5; ctx.stroke(); }
    // eye + brow + mouth (facing right)
    ctx.fillStyle = '#fff'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r * 0.45, -r * 0.15, r * 0.22, r * 0.26, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(r * 0.53, -r * 0.13, r * 0.11, 0, TAU); ctx.fill();
    ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(r * 0.18, -r * 0.5); ctx.lineTo(r * 0.75, -r * 0.36); ctx.stroke();
    if (st !== 'ninja' && st !== 'beard') { ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(r * 0.35, r * 0.45); ctx.lineTo(r * 0.75, r * 0.38); ctx.stroke(); }
    if (st === 'mane') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(r * 0.45, r * 0.4); ctx.lineTo(r * 0.55, r * 0.68); ctx.lineTo(r * 0.65, r * 0.38); ctx.fill(); }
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
    if (pose.rot) { const pivotY = -60 * (def.look.height || 1); if (Math.abs(pose.rot) > 1.6) { ctx.translate(0, pivotY); ctx.rotate(pose.rot); ctx.translate(0, -pivotY); } else { ctx.rotate(pose.rot); } }
    const pts = drawFighterLocal(ctx, def, pose, opts.time || 0);
    ctx.restore();
    return pts;
  }

  // ---------- Arenas ----------
  const ARENAS = [
    { id: 'rooftop', name: 'Sunset Dojo Rooftop' },
    { id: 'harbour', name: 'Neon Harbour' },
  ];
  function drawArena(ctx, idx, W, H, groundY, camX, scale, time) {
    const px = (par) => -(camX - 400) * scale * par;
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

  window.BBArt = { drawFighter, targetPose, smoothPose, POSES, ARENAS, drawArena, ease, shade, OUT };
})();
