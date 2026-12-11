/* Brawl Bets v0.1 - UI, betting, coins and the fight renderer loop. */
(function () {
  'use strict';
  const VERSION = '0.1';
  const Sim = window.BBSim, Art = window.BBArt;
  const R = Sim.ROSTER;
  const $ = (id) => document.getElementById(id);
  const START_COINS = 100, TOPUP = 100, MC_SIMS = 400;
  const SAVE_KEY = 'brawlbets.save.v1';

  // ---------- save ----------
  function loadSave() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && typeof s.coins === 'number') return Object.assign({ bet: null, stats: { fights: 0, won: 0, lost: 0, best: 0 } }, s); } catch (e) { /* ignore */ }
    return { coins: START_COINS, bet: null, stats: { fights: 0, won: 0, lost: 0, best: 0 } };
  }
  const save = loadSave();
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  function setCoins(v, bump) { save.coins = Math.max(0, Math.round(v)); persist(); $('coinVal').textContent = save.coins; if (bump) { const c = $('coins'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } }
  const freshSeed = () => { const a = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(a); return a[0]; };

  // ---------- modals ----------
  let msgCb = null;
  function showMsg(title, body, btn, cb) { $('msgTitle').textContent = title; $('msgBody').innerHTML = body; $('msgBtn').textContent = btn || "Let's go!"; msgCb = cb || null; $('msgModal').classList.add('show'); }
  $('msgBtn').onclick = () => { $('msgModal').classList.remove('show'); const cb = msgCb; msgCb = null; if (cb) cb(); checkBroke(); };
  function checkBroke() {
    if (save.coins <= 0 && !save.bet && !$('msgModal').classList.contains('show') && !$('resultModal').classList.contains('show')) {
      setCoins(TOPUP, true);
      showMsg('Skint? No worries!', 'The promoter slips you <b>' + TOPUP + ' coins</b> on the house. Back to the ringside!', 'Cheers!');
      renderBet();
    }
  }

  // ---------- betting screen ----------
  let mu = null; // matchup
  let oddsToken = 0;
  const STATS = [['power', 'Power', '#ff5a5a'], ['speed', 'Speed', '#3dfcff'], ['defence', 'Defence', '#7dff9a'], ['hp', 'HP', '#ffd23d'], ['special', 'Special', '#c98bff']];

  function newMatchup() {
    let a = Math.floor(Math.random() * R.length), b = Math.floor(Math.random() * (R.length - 1));
    if (b >= a) b++;
    mu = { a, b, arena: Math.floor(Math.random() * Art.ARENAS.length), odds: null, pick: -1, stake: 0, stakeKey: null };
    buildCard($('cardA'), a, 0); buildCard($('cardB'), b, 1);
    $('arenaLine').textContent = 'Tonight at the ' + Art.ARENAS[mu.arena].name;
    computeOdds();
    renderBet();
  }
  function buildCard(el, idx, side) {
    const d = R[idx];
    el.innerHTML = '<canvas width="240" height="236"></canvas><div class="nm">' + d.name + '</div><div class="tt">' + d.title + '</div>' +
      '<div class="odds"><small>Odds</small><b class="oddsVal">…</b></div>' +
      STATS.map(([k, n, c]) => '<div class="stat"><i>' + n + '</i><div class="sb"><div style="width:' + d.stats[k] * 10 + '%;background:' + c + '"></div></div></div>').join('') +
      '<div class="sp">★ ' + d.sp.name + '</div>';
    el.dataset.idx = idx;
    el.onclick = () => { if (!mu || !mu.odds) return; mu.pick = side; renderBet(); };
  }
  function computeOdds() {
    const tok = ++oddsToken, m = mu; let done = 0, w0 = 0;
    const t0 = performance.now();
    function chunk() {
      if (tok !== oddsToken) return;
      const end = performance.now() + 12;
      while (done < MC_SIMS && performance.now() < end) { if (Sim.simulateMatch(m.a, m.b, freshSeed()).winner === 0) w0++; done++; }
      if (done < MC_SIMS) { setTimeout(chunk, 0); return; }
      const p0 = (w0 + 1) / (MC_SIMS + 2);
      m.odds = { p: [p0, 1 - p0], odds: [Sim.oddsFromProb(p0), Sim.oddsFromProb(1 - p0)], ms: Math.round(performance.now() - t0) };
      renderBet();
    }
    setTimeout(chunk, 30);
  }
  function stakeValue() {
    if (!mu || !mu.stakeKey) return 0;
    return mu.stakeKey === 'all' ? save.coins : Math.min(save.coins, +mu.stakeKey);
  }
  function renderBet() {
    if (!mu) return;
    const ready = !!mu.odds;
    [$('cardA'), $('cardB')].forEach((el, i) => { el.classList.toggle('picked', mu.pick === i); el.querySelector('.oddsVal').textContent = ready ? mu.odds.odds[i].toFixed(2) : '…'; });
    $('pickHint').textContent = !ready ? 'The bookies are crunching ' + MC_SIMS + ' practice fights…' : mu.pick < 0 ? 'Tap a fighter to back them' : 'Backing ' + R[mu.pick === 0 ? mu.a : mu.b].name;
    document.querySelectorAll('#stakes button').forEach((b) => {
      const k = b.dataset.stake; b.disabled = k === 'all' ? save.coins <= 0 : save.coins < +k;
      if (b.disabled && mu.stakeKey === k) mu.stakeKey = null;
      b.classList.toggle('sel', mu.stakeKey === k);
    });
    const st = stakeValue();
    if (ready && mu.pick >= 0 && st > 0) {
      const o = mu.odds.odds[mu.pick];
      $('returns').innerHTML = st + ' coins @ ' + o.toFixed(2) + ' returns <b>' + Math.round(st * o) + ' coins</b>';
    } else $('returns').textContent = ready ? 'Pick a fighter and a stake' : '';
    $('fightBtn').disabled = !(ready && mu.pick >= 0 && st > 0);
  }
  document.querySelectorAll('#stakes button').forEach((b) => { b.onclick = () => { if (!mu) return; mu.stakeKey = b.dataset.stake; renderBet(); }; });
  $('rerollBtn').onclick = () => newMatchup();
  $('fightBtn').onclick = () => {
    const st = stakeValue(); if (!(mu && mu.odds && mu.pick >= 0 && st > 0 && st <= save.coins)) return;
    const bet = { a: mu.a, b: mu.b, arena: mu.arena, pick: mu.pick, stake: st, odds: mu.odds.odds[mu.pick], seed: freshSeed(), coinsBefore: save.coins, t: Date.now() };
    save.bet = bet; setCoins(save.coins - st);
    startFight(bet);
  };

  // ---------- fight ----------
  const cv = $('game'), ctx = cv.getContext('2d');
  let match = null, bet = null, speed = 1, acc = 0, lastT = 0, prev = null, disp = [null, null], cam = null, fx = [], shake = { t: 0, amp: 0 }, overT = 0, resolved = false;
  let cssW = 0, cssH = 0, dpr = 1;

  function resize() {
    const r = $('stage').getBoundingClientRect(); dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  }
  window.addEventListener('resize', () => { if (match) resize(); });

  function startFight(b) {
    bet = b; match = Sim.createMatch(b.a, b.b, b.seed); speed = 1; acc = 0; prev = snap(match); disp = [null, null]; fx = []; overT = 0; resolved = false; cam = null;
    updateFF();
    $('betScreen').classList.remove('active'); $('fightScreen').classList.add('active');
    resize();
    $('nameA').textContent = R[b.a].name; $('nameB').textContent = R[b.b].name;
    const backed = R[b.pick === 0 ? b.a : b.b].name;
    $('slip').innerHTML = 'You backed <b>' + backed + '</b><br>' + b.stake + ' coins @ ' + b.odds.toFixed(2) + ' → ' + Math.round(b.stake * b.odds);
    lastT = performance.now();
  }
  function snap(m) { return m.f.map((f) => ({ x: f.x, y: f.y })); }
  function updateFF() { const b = $('ffBtn'); b.textContent = (speed === 1 ? '▶ ' : '▶▶ ') + speed + 'x'; b.className = 'ffbtn' + (speed > 1 ? ' x' + speed : ''); }
  $('ffBtn').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; updateFF(); };

  function announce(text) { const a = $('announce'); a.textContent = text; a.classList.remove('show'); void a.offsetWidth; a.classList.add('show'); }
  function spBanner(side, name) { const el = side === 0 ? $('spA') : $('spB'); el.textContent = '★ ' + name + '!'; el.style.color = R[match.ids[side]].sp.colour; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }

  function handleEvents() {
    for (const e of match.events) {
      if (e.type === 'round') announce(match.round === 3 && match.f[0].wins === 1 && match.f[1].wins === 1 ? 'FINAL ROUND' : 'ROUND ' + e.round);
      else if (e.type === 'fight') announce('FIGHT!');
      else if (e.type === 'ko') { announce('K.O.!'); shake = { t: 0.35, amp: 7 }; }
      else if (e.type === 'time') announce('TIME!');
      else if (e.type === 'decision') announce('DECISION!');
      else if (e.type === 'special') spBanner(e.who, e.name);
      else if (e.type === 'hit') {
        const n = e.blocked ? 5 : e.big ? 14 : 8, col = e.blocked ? '#9fe8ff' : '#fff27a';
        for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = (e.blocked ? 2 : 4) + Math.random() * 4; fx.push({ k: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3, max: 0.3, col }); }
        fx.push({ k: 'ring', x: e.x, y: e.y, life: 0.22, max: 0.22, col: e.blocked ? '#9fe8ff' : '#ffffff', big: e.big });
        if (!e.blocked) fx.push({ k: 'num', x: e.x, y: e.y + 40, vy: 1.4, life: 0.8, max: 0.8, text: Math.max(1, Math.round(e.dmg)) });
        if (e.big) shake = { t: e.slam ? 0.3 : 0.18, amp: e.slam ? 7 : 4 };
      } else if (e.type === 'smoke') { for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2; fx.push({ k: 'smoke', x: e.x, y: 70 + Math.random() * 60, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.2 + 0.5, life: 0.6, max: 0.6, r: 14 + Math.random() * 12 }); } }
      else if (e.type === 'clash') { for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2; fx.push({ k: 'spark', x: e.x, y: 104, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, life: 0.35, max: 0.35, col: '#bff' }); } }
      else if (e.type === 'over') overT = 0;
    }
    match.events.length = 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000)); lastT = now;
    if ($('betScreen').classList.contains('active')) { drawCards(now / 1000); return; }
    if (!match) return;
    acc += dt * 60 * speed;
    let steps = 0;
    while (acc >= 1 && steps < 40) {
      if (match.phase === 'over') { acc = 0; break; }
      prev = snap(match); Sim.step(match); acc -= 1; steps++;
      handleEvents();
    }
    if (match.phase === 'over') { overT += dt; if (overT > 1.6 && !resolved) finishFight(); }
    const alpha = match.phase === 'over' ? 1 : Math.min(1, acc);
    render(dt, alpha, now / 1000);
    updateHud();
  }

  function render(dt, alpha, time) {
    const W = cssW, Hh = cssH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pos = match.f.map((f, i) => {
      const p = prev[i]; const jump = Math.abs(f.x - p.x) > 40;
      return { x: jump ? f.x : p.x + (f.x - p.x) * alpha, y: jump ? f.y : p.y + (f.y - p.y) * alpha };
    });
    // camera: frame both fighters, eased so it never jitters
    // frame both bodies (a knocked-down fighter lies ~170 units behind their feet)
    let lo = Infinity, hi = -Infinity;
    match.f.forEach((f, i) => { const down = f.state === 'ko' || f.state === 'down'; const x2 = down ? pos[i].x - f.face * 170 : pos[i].x; lo = Math.min(lo, pos[i].x, x2); hi = Math.max(hi, pos[i].x, x2); });
    const mid = (lo + hi) / 2, gap = hi - lo;
    const vwT = Math.max(340, Math.min(700, gap + 240));
    if (!cam) cam = { x: mid, vw: vwT };
    const k = 1 - Math.exp(-dt * 3.2 * Math.min(speed, 2));
    cam.vw += (vwT - cam.vw) * k;
    const half = cam.vw / 2; const tx = Math.max(half - 120, Math.min(920 - half, mid));
    cam.x += (tx - cam.x) * k;
    let scale = W / cam.vw; scale = Math.min(scale, (Hh * 0.78) / 290);
    const groundY = Math.round(Hh * 0.82);
    let sxOff = 0, syOff = 0;
    if (shake.t > 0) { shake.t -= dt; const d = Math.max(0, shake.t) / 0.3; sxOff = Math.sin(time * 70) * shake.amp * d; syOff = Math.cos(time * 55) * shake.amp * 0.6 * d; }
    ctx.save(); ctx.translate(sxOff, syOff);
    Art.drawArena(ctx, bet.arena, W, Hh, groundY, cam.x, scale, time);
    const toS = (x, y) => [W / 2 + (x - cam.x) * scale, groundY - y * scale];
    const over = match.phase === 'over' || match.phase === 'roundEnd';
    const lastW = match.roundLog.length ? match.roundLog[match.roundLog.length - 1].winner : -1;
    const order = match.f[0].state === 'attack' ? [1, 0] : [0, 1];
    for (const i of order) {
      const f = match.f[i];
      const sub = Math.min(1, acc);
      let mo = null; if (match.phase === 'over') mo = match.winner === i ? 'win' : 'lose'; else if (over && lastW === i) mo = 'win';
      const tgt = Art.targetPose(f, time, sub, mo);
      disp[i] = Art.smoothPose(disp[i], tgt, dt * Math.min(speed, 3));
      const [sx, sy] = toS(pos[i].x, pos[i].y);
      Art.drawFighter(ctx, R[f.idx], disp[i], sx, sy, scale, f.face, { alpha: f.alpha, shadowY: groundY, time });
      drawSpecialFx(f, pos[i], toS, scale, time);
    }
    for (const p of match.projectiles) {
      const [sx, sy] = toS(p.x, p.y); const col = R[match.ids[p.owner]].sp.colour;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 26 * scale); g.addColorStop(0, '#fff'); g.addColorStop(0.4, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 26 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(sx - p.dir * 22 * scale, sy, 18 * scale, 8 * scale, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    }
    drawFx(dt * speed, toS, scale);
    ctx.restore();
    window.__BB_frame = { camX: cam.x, vw: cam.vw, sx: pos.map((q) => toS(q.x, q.y)[0]), shaking: shake.t > 0, phase: match.phase };
  }

  function drawSpecialFx(f, pos, toS, scale, time) {
    if (f.state !== 'attack' || f.kind !== 'special' || f.phase !== 'active') return;
    const t = f.move.type, col = f.move.colour; const [sx, sy] = toS(pos.x, pos.y);
    ctx.save();
    if (t === 'spin') {
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.globalAlpha = 0.8;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(sx, sy - (60 + i * 18) * scale, (70 - i * 10) * scale, 14 * scale, 0, time * 12 + i, time * 12 + i + 3.6); ctx.stroke(); }
    } else if (t === 'shock') {
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.shadowColor = col; ctx.shadowBlur = 10;
      for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2; ctx.beginPath(); let x = sx, y = sy - 90 * scale; ctx.moveTo(x, y); for (let s = 0; s < 5; s++) { x += Math.cos(a) * 20 * scale + (Math.random() - 0.5) * 16 * scale; y += Math.sin(a) * 20 * scale + (Math.random() - 0.5) * 16 * scale; ctx.lineTo(x, y); } ctx.stroke(); }
      ctx.globalAlpha = 0.25; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy - 90 * scale, 100 * scale, 0, Math.PI * 2); ctx.fill();
    } else if (t === 'flame') {
      for (let i = 0; i < 4; i++) fx.push({ k: 'flame', x: pos.x + f.face * 40, y: 150 + (Math.random() - 0.5) * 10, vx: f.face * (5 + Math.random() * 3), vy: (Math.random() - 0.5) * 1.6, life: 0.4, max: 0.4, r: 8 });
    } else if (t === 'dash') {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) { const y = sy - (40 + i * 26) * scale, x0 = sx - f.face * (40 + (i % 2) * 20) * scale; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - f.face * 70 * scale, y); ctx.stroke(); }
    } else if (t === 'flip') {
      ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(sx, sy - 90 * scale, 70 * scale, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function drawFx(dt, toS, scale) {
    fx = fx.filter((p) => (p.life -= dt) > 0);
    if (fx.length > 300) fx.splice(0, fx.length - 300);
    for (const p of fx) {
      const a = p.life / p.max;
      if (p.vx !== undefined) { p.x += p.vx * dt * 60; } if (p.vy !== undefined) p.y += p.vy * dt * 60;
      const [sx, sy] = toS(p.x, p.y);
      ctx.globalAlpha = Math.max(0, a);
      if (p.k === 'spark') { ctx.strokeStyle = p.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - p.vx * 3 * scale, sy + p.vy * 3 * scale); ctx.stroke(); }
      else if (p.k === 'ring') { ctx.strokeStyle = p.col; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(sx, sy, (1 - a) * (p.big ? 50 : 30) * scale + 6, 0, Math.PI * 2); ctx.stroke(); }
      else if (p.k === 'num') { ctx.font = '900 ' + Math.round(22 * Math.max(0.7, scale)) + 'px Trebuchet MS'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#16121f'; ctx.strokeText(p.text, sx, sy); ctx.fillStyle = '#ffd23d'; ctx.fillText(p.text, sx, sy); }
      else if (p.k === 'smoke') { ctx.fillStyle = '#b9a6e0'; ctx.beginPath(); ctx.arc(sx, sy, p.r * scale * (1.5 - a * 0.5), 0, Math.PI * 2); ctx.fill(); }
      else if (p.k === 'flame') { const r = p.r * scale * (2 - a); ctx.fillStyle = a > 0.6 ? '#fff3a0' : a > 0.3 ? '#ffa02a' : '#ff4a1a'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  const hudTrail = [1, 1];
  function updateHud() {
    match.f.forEach((f, i) => {
      const pct = Math.max(0, f.hp) / f.maxHp;
      hudTrail[i] = Math.max(pct, hudTrail[i] - 0.006 * speed);
      if (hudTrail[i] < pct) hudTrail[i] = pct;
      const L = i === 0 ? 'A' : 'B';
      $('hp' + L).style.width = (pct * 100).toFixed(1) + '%';
      $('trail' + L).style.width = (hudTrail[i] * 100).toFixed(1) + '%';
      $('meter' + L).style.width = f.meter.toFixed(0) + '%';
      $('pips' + L).innerHTML = '<i class="' + (f.wins >= 1 ? 'on' : '') + '"></i><i class="' + (f.wins >= 2 ? 'on' : '') + '"></i>';
    });
    if (match.phase === 'intro') { hudTrail[0] = Math.max(hudTrail[0], 1); hudTrail[1] = Math.max(hudTrail[1], 1); }
    const left = Math.max(0, Math.ceil((Sim.ROUND_TICKS - match.clock) / 60));
    const tEl = $('timer'); tEl.textContent = left; tEl.classList.toggle('low', left <= 5);
  }

  function settle(b, winner) {
    const won = winner === b.pick;
    const payout = won ? Math.round(b.stake * b.odds) : 0;
    save.stats.fights++; if (won) { save.stats.won++; save.stats.best = Math.max(save.stats.best, payout - b.stake); } else save.stats.lost++;
    save.bet = null; setCoins(save.coins + payout, won);
    return { won, payout };
  }

  function finishFight() {
    resolved = true;
    const b = bet, w = match.winner, res = settle(b, w);
    const wName = R[match.ids[w]].name;
    $('resTitle').textContent = wName + ' wins!';
    $('resRounds').innerHTML = match.roundLog.map((r) => 'Round ' + r.round + ': ' + R[match.ids[r.winner]].name + (r.how === 'ko' ? ' by K.O.' : r.how === 'time' ? ' on time (' + Math.round(r.hp[r.winner] * 100) + '% vs ' + Math.round(r.hp[1 - r.winner] * 100) + '% HP)' : ' by decision')).join('<br>');
    const mEl = $('resMoney');
    if (res.won) { mEl.textContent = '+' + res.payout + ' coins!'; mEl.className = 'res-money win'; }
    else { mEl.textContent = 'Unlucky! −' + b.stake + ' coins'; mEl.className = 'res-money lose'; }
    $('resBal').textContent = 'Balance: ' + save.coins + ' coins';
    window.__BB_last = { bet: b, winner: w, payout: res.payout, coinsAfter: save.coins, roundLog: match.roundLog };
    $('resultModal').classList.add('show');
  }
  $('nextBtn').onclick = () => {
    $('resultModal').classList.remove('show');
    match = null; $('fightScreen').classList.remove('active'); $('betScreen').classList.add('active');
    newMatchup(); checkBroke();
  };

  // ---------- bet-card portraits ----------
  const cardPose = [null, null];
  function drawCards(time) {
    [$('cardA'), $('cardB')].forEach((el, i) => {
      const c = el.querySelector('canvas'); if (!c) return;
      const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      const d = R[+el.dataset.idx];
      const fake = { state: mu && mu.pick === i ? 'win' : 'idle', side: i, walked: 0 };
      const tgt = Art.targetPose(fake, time, 0, mu && mu.pick === i ? 'win' : null);
      cardPose[i] = Art.smoothPose(cardPose[i], tgt, 1 / 60);
      const s = 1.05 / ((d.look.height || 1) * 1.02);
      Art.drawFighter(g, d, cardPose[i], c.width / 2, c.height - 18, s, i === 0 ? 1 : -1, { shadowY: c.height - 18, time });
    });
  }

  // ---------- fullscreen, SW ----------
  const fsOK = document.documentElement.requestFullscreen && document.fullscreenEnabled;
  if (!fsOK) $('fsBtn').style.display = 'none';
  $('fsBtn').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const offer = (w) => { const t = $('updToast'); t.classList.add('show'); t.onclick = () => w.postMessage('skip'); };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    }).catch(() => {});
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && $('updToast').classList.contains('show')) { reloading = true; location.reload(); } });
  }

  // ---------- boot ----------
  setCoins(save.coins);
  newMatchup();
  if (save.bet) {
    // A fight was in progress when the page closed: replay it from its seed to settle the bet fairly.
    const b = save.bet, m = Sim.simulateMatch(b.a, b.b, b.seed), res = settle(b, m.winner);
    showMsg('While you were away…', R[m.ids[m.winner]].name + ' won your last fight.<br>' + (res.won ? 'You collected <b>' + res.payout + ' coins</b>!' : 'Your ' + b.stake + ' coin bet was lost.'), 'OK');
  } else checkBroke();
  window.__BB = { version: VERSION, save, get mu() { return mu; }, get match() { return match; }, get speed() { return speed; } };
  requestAnimationFrame((t) => { lastT = t; frame(t); });
})();
