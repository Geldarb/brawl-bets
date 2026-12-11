/* Brawl Bets v0.4 - UI, betting, shop, coins and the fight renderer loop. */
(function () {
  'use strict';
  const VERSION = '0.4';
  const Sim = window.BBSim, Art = window.BBArt, C = window.BBChamp;
  const R = Sim.ROSTER;
  const $ = (id) => document.getElementById(id);
  const START_COINS = 100, TOPUP = 100, MC_SIMS = 400, SCOUT_COST = 25, BOSS_CHANCE = 0.1;
  const SAVE_KEY = 'brawlbets.save.v2', OLD_KEY = 'brawlbets.save.v1';
  const TROPHIES = [['Bronze', 500, '#d08a4a'], ['Silver', 1500, '#cfd6e0'], ['Gold', 5000, '#ffd23d'], ['Platinum', 15000, '#9ff0e8'], ['Diamond', 50000, '#8fd8ff'], ['Legend', 100000, '#ff5a8d']];

  // ---------- shop catalogue ----------
  const CAT = [];
  for (let i = Sim.BASE_COUNT; i < Sim.BOSS_IDX; i++) CAT.push({ key: 'f:' + R[i].id, tab: 'fighters', name: R[i].name, desc: R[i].title + ' · ' + R[i].style, price: 300, fighter: i });
  CAT.push({ key: 'boss', tab: 'fighters', name: '??? Secret Boss', ownedName: R[Sim.BOSS_IDX].name, desc: 'Rare, strong and flashy. Crashes about 1 in 10 matches once unlocked.', price: 2000, fighter: Sim.BOSS_IDX });
  Art.ARENAS.forEach((a, i) => { if (a.price) CAT.push({ key: 'a:' + a.id, tab: 'arenas', name: a.name, desc: 'Joins the random arena pool', price: a.price, arena: i }); });
  [['flex', 'Flex victory pose'], ['bow', 'Bow victory pose'], ['hooray', 'Jump-for-joy victory pose']].forEach(([k, n]) => CAT.push({ key: 'p:' + k, tab: 'style', name: n, desc: 'Winners strike this pose', price: 100, pose: k }));
  [["Too easy!"], ["Is that all you've got?"], ["Who's next?"]].forEach(([t], i) => CAT.push({ key: 't:' + i, tab: 'style', name: 'Taunt: "' + t + '"', desc: 'Round winners shout it', price: 100, taunt: t }));
  [['fire', 'Fire sparks'], ['pow', 'Comic POW! bubbles'], ['confetti', 'Confetti K.O.s']].forEach(([k, n]) => CAT.push({ key: 'x:' + k, tab: 'style', name: n, desc: 'Hit effect pack', price: 150, fx: k }));
  CAT.push({ key: 'e:stats', tab: 'extras', name: 'Fight stats panel', desc: 'Bet history, fighter records and head-to-heads', price: 250 });
  CAT.push({ key: 'e:bonus', tab: 'extras', name: 'Bonus bets', desc: 'Wins by K.O., Flawless round and Goes to time', price: 400 });
  CAT.push({ key: 'e:announcer', tab: 'extras', name: 'Announcer pack', desc: '"Round one… FIGHT!" voice and fanfares', price: 150 });

  // ---------- save + migration ----------
  function blankSave(coins) {
    return { v: 4, coins, bet: null, champ: null, hall: [], bestStreak: 0, legacy: null, peak: coins, stats: { fights: 0, won: 0, lost: 0, best: 0 }, owned: [], sel: { outfit: {}, pose: 'win', taunt: null, fx: 'classic' }, history: [], records: {}, h2h: {}, muted: false };
  }
  let migrateNote = null;
  function loadSave() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && typeof s.coins === 'number') { const b = blankSave(s.coins); return Object.assign(b, s, { sel: Object.assign(b.sel, s.sel || {}), stats: Object.assign(b.stats, s.stats || {}) }); } } catch (e) { /* ignore */ }
    try {
      const o = JSON.parse(localStorage.getItem(OLD_KEY));
      if (o && typeof o.coins === 'number') {
        const s = blankSave(o.coins); s.stats = Object.assign(s.stats, o.stats || {});
        if (o.bet && o.bet.stake) { s.coins += o.bet.stake; migrateNote = 'Brawl Bets got an upgrade! Your unfinished ' + o.bet.stake + '-coin bet from v0.1 has been refunded.'; }
        s.peak = s.coins; localStorage.setItem(SAVE_KEY, JSON.stringify(s));
        return s;
      }
    } catch (e) { /* ignore */ }
    return blankSave(START_COINS);
  }
  const save = loadSave();
  const owns = (k) => save.owned.indexOf(k) >= 0;
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  function setCoins(v, bump) {
    save.coins = Math.max(0, Math.round(v)); save.peak = Math.max(save.peak || 0, save.coins); persist();
    $('coinVal').textContent = save.coins;
    if (bump) { const c = $('coins'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  }
  const freshSeed = () => { const a = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(a); return a[0]; };
  const defOf = (idx) => Art.outfitDef(R[idx], !!save.sel.outfit[R[idx].id]);

  // ---------- sound (synthesised, no audio files) ----------
  const Snd = {
    ac: null, noise: null,
    init() { if (this.ac) return; try { const AC = window.AudioContext || window.webkitAudioContext; this.ac = new AC(); const len = this.ac.sampleRate * 0.5; this.noise = this.ac.createBuffer(1, len, this.ac.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; } catch (e) { this.ac = null; } },
    ok() { return this.ac && !save.muted; },
    burst(freq, dur, vol) { const a = this.ac, t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); s.stop(t + dur); },
    tone(type, f0, f1, dur, vol, delay) { const a = this.ac, t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur); },
    hit(big) { if (!this.ok()) return; this.burst(big ? 900 : 1600, big ? 0.18 : 0.09, big ? 0.5 : 0.3); this.tone('sine', big ? 160 : 220, 50, big ? 0.2 : 0.1, big ? 0.6 : 0.35); },
    block() { if (!this.ok()) return; this.tone('square', 900, 600, 0.06, 0.08); },
    shot() { if (!this.ok()) return; this.tone('triangle', 700, 200, 0.15, 0.12); },
    ko() { if (!this.ok()) return; this.tone('sine', 120, 30, 0.8, 0.7); this.burst(500, 0.6, 0.4); },
    fanfare() { if (!this.ok()) return; [523, 659, 784].forEach((f, i) => this.tone('square', f, f, 0.16, 0.07, i * 0.12)); },
    say(text) { if (save.muted || !owns('e:announcer')) return; this.fanfare(); try { const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 0.6; u.volume = 1; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* no speech */ } },
  };
  document.addEventListener('pointerdown', () => { Snd.init(); if (Snd.ac && Snd.ac.state === 'suspended') Snd.ac.resume(); }, { capture: true });
  function renderMute() { $('muteBtn').textContent = save.muted ? '🔇' : '🔊'; }
  $('muteBtn').onclick = () => { save.muted = !save.muted; persist(); renderMute(); };

  // ---------- screens + modals ----------
  function show(id) { ['betScreen', 'fightScreen', 'shopScreen', 'trophyScreen', 'statsScreen', 'champScreen'].forEach((s) => $(s).classList.toggle('active', s === id)); }
  let msgCb = null;
  function showMsg(title, body, btn, cb, cancel) { $('msgTitle').textContent = title; $('msgBody').innerHTML = body; $('msgBtn').textContent = btn || "Let's go!"; msgCb = cb || null; $('msgCancel').style.display = cancel ? '' : 'none'; $('msgCancel').textContent = cancel || ''; $('msgModal').classList.add('show'); }
  $('msgBtn').onclick = () => { $('msgModal').classList.remove('show'); const cb = msgCb; msgCb = null; if (cb) cb(); checkBroke(); };
  $('msgCancel').onclick = () => { $('msgModal').classList.remove('show'); msgCb = null; };
  function checkBroke() {
    if (save.coins <= 0 && !save.bet && !$('msgModal').classList.contains('show') && !$('resultModal').classList.contains('show')) {
      setCoins(TOPUP, true);
      showMsg('Skint? No worries!', 'The promoter slips you <b>' + TOPUP + ' coins</b> on the house. Back to the ringside!', 'Cheers!');
      renderBet();
    }
  }

  // ---------- betting screen ----------
  let mu = null, oddsToken = 0;
  const STATS = [['power', 'Power', '#ff5a5a'], ['speed', 'Speed', '#3dfcff'], ['defence', 'Defence', '#7dff9a'], ['hp', 'HP', '#ffd23d'], ['special', 'Special', '#c98bff']];
  function pool() { const p = []; for (let i = 0; i < Sim.BASE_COUNT; i++) p.push(i); for (let i = Sim.BASE_COUNT; i < Sim.BOSS_IDX; i++) if (owns('f:' + R[i].id)) p.push(i); return p; }
  function arenaPool() { const p = [0, 1]; Art.ARENAS.forEach((a, i) => { if (a.price && owns('a:' + a.id)) p.push(i); }); return p; }
  function newMatchup() {
    const p = pool(); let a = p[Math.floor(Math.random() * p.length)], b;
    do { b = p[Math.floor(Math.random() * p.length)]; } while (b === a);
    if (owns('boss') && Math.random() < BOSS_CHANCE) { if (Math.random() < 0.5) a = Sim.BOSS_IDX; else b = Sim.BOSS_IDX; }
    const ap = arenaPool();
    mu = { a, b, arena: ap[Math.floor(Math.random() * ap.length)], odds: null, pick: -1, stakeKey: null, type: 'win', scout: [] };
    buildCard($('cardA'), a, 0); buildCard($('cardB'), b, 1);
    $('arenaLine').innerHTML = (a === Sim.BOSS_IDX || b === Sim.BOSS_IDX ? '<b class="bossline">⚠ THE BOSS HAS CRASHED THE MATCH! ⚠</b><br>' : '') + 'Tonight at the ' + Art.ARENAS[mu.arena].name;
    $('scoutText').innerHTML = '';
    computeOdds(); renderBet();
  }
  function buildCard(el, idx, side) {
    const d = R[idx];
    el.innerHTML = '<canvas width="240" height="236"></canvas><div class="nm">' + d.name + '</div><div class="tt">' + d.title + '</div>' +
      '<div class="odds"><small>Odds</small><b class="oddsVal">…</b></div>' +
      STATS.map(([k, n, c]) => '<div class="stat"><i>' + n + '</i><div class="sb"><div style="width:' + d.stats[k] * 10 + '%;background:' + c + '"></div></div></div>').join('') +
      '<div class="sp">★ ' + d.sp.name + (d.magic ? ' <span class="tag">MAGIC</span>' : d.style === 'ranged' ? ' <span class="tag">RANGED</span>' : '') + '</div>';
    el.dataset.idx = idx; el.classList.toggle('boss', !!d.boss);
    el.onclick = () => { if (!mu || !mu.odds) return; mu.pick = side; renderBet(); };
  }
  function computeOdds() {
    const tok = ++oddsToken, m = mu, recs = [], t0 = performance.now();
    function chunk() {
      if (tok !== oddsToken) return;
      const end = performance.now() + 12;
      while (recs.length < MC_SIMS && performance.now() < end) recs.push(Sim.recordOf(Sim.simulateMatch(m.a, m.b, freshSeed())));
      if (recs.length < MC_SIMS) { setTimeout(chunk, 0); return; }
      m.odds = Sim.summarise(recs, [R[m.a].name, R[m.b].name]); m.odds.ms = Math.round(performance.now() - t0);
      renderBet();
    }
    setTimeout(chunk, 30);
  }
  function stakeValue() { if (!mu || !mu.stakeKey) return 0; return mu.stakeKey === 'all' ? save.coins : Math.min(save.coins, +mu.stakeKey); }
  function currentOdds() { if (!mu || !mu.odds || mu.pick < 0) return 0; return mu.odds.bets[mu.type][mu.pick].odds; }
  function renderBet() {
    renderChampEntry();
    if (!mu) return;
    const ready = !!mu.odds;
    [$('cardA'), $('cardB')].forEach((el, i) => { el.classList.toggle('picked', mu.pick === i); el.querySelector('.oddsVal').textContent = ready ? mu.odds.odds[i].toFixed(2) : '…'; });
    $('pickHint').textContent = !ready ? 'The bookies are crunching ' + MC_SIMS + ' practice fights…' : mu.pick < 0 ? 'Tap a fighter to back them' : 'Backing ' + R[mu.pick === 0 ? mu.a : mu.b].name;
    // bet types
    const bt = $('betTypes'); bt.style.display = owns('e:bonus') ? '' : 'none';
    if (owns('e:bonus')) {
      bt.querySelectorAll('button').forEach((b) => {
        const t = b.dataset.type, bb = ready ? mu.odds.bets[t][Math.max(0, mu.pick)] : null, shown = bb && (mu.pick >= 0 || t === 'time');
        if (shown && !bb.avail && mu.type === t) mu.type = 'win';
        b.disabled = !!(shown && !bb.avail);
        b.classList.toggle('sel', mu.type === t);
        b.innerHTML = Sim.BET_TYPES[t].name + '<small>' + (shown ? (bb.avail ? bb.odds.toFixed(2) : 'n/a') : '–') + '</small>';
      });
    } else mu.type = 'win';
    document.querySelectorAll('#stakes button').forEach((b) => {
      const k = b.dataset.stake; b.disabled = k === 'all' ? save.coins <= 0 : save.coins < +k;
      if (b.disabled && mu.stakeKey === k) mu.stakeKey = null;
      b.classList.toggle('sel', mu.stakeKey === k);
    });
    const st = stakeValue();
    if (ready && mu.pick >= 0 && st > 0) {
      const o = currentOdds(), nm = R[mu.pick === 0 ? mu.a : mu.b].name;
      $('returns').innerHTML = (mu.type !== 'win' ? '<span class="btdesc">' + Sim.BET_TYPES[mu.type].desc(nm) + '</span><br>' : '') + st + ' coins @ ' + o.toFixed(2) + ' returns <b>' + Math.round(st * o) + ' coins</b>';
    } else $('returns').textContent = ready ? 'Pick a fighter and a stake' : '';
    $('fightBtn').disabled = !(ready && mu.pick >= 0 && st > 0);
    $('scoutBtn').disabled = !ready || save.coins < SCOUT_COST;
    $('statsBtn').innerHTML = owns('e:stats') ? '📊 Stats' : '📊 Stats <small>250</small>';
    const h2h = $('h2h');
    if (owns('e:stats')) { const k = mu.a < mu.b ? mu.a + '-' + mu.b : mu.b + '-' + mu.a, rec = save.h2h[k] || [0, 0], wa = mu.a < mu.b ? rec[0] : rec[1], wb = mu.a < mu.b ? rec[1] : rec[0]; h2h.textContent = 'Head-to-head you\'ve watched: ' + R[mu.a].name.split(' ')[0] + ' ' + wa + ' – ' + wb + ' ' + R[mu.b].name.split(' ')[0]; h2h.style.display = ''; }
    else h2h.style.display = 'none';
  }
  document.querySelectorAll('#stakes button').forEach((b) => { b.onclick = () => { if (!mu) return; mu.stakeKey = b.dataset.stake; renderBet(); }; });
  document.querySelectorAll('#betTypes button').forEach((b) => { b.onclick = () => { if (!mu || b.disabled) return; mu.type = b.dataset.type; renderBet(); }; });
  $('rerollBtn').onclick = () => newMatchup();
  $('scoutBtn').onclick = () => {
    if (!mu || !mu.odds || save.coins < SCOUT_COST) return;
    const all = mu.odds.insights, unseen = all.filter((t) => mu.scout.indexOf(t) < 0);
    const pickFrom = unseen.length ? unseen : all, text = pickFrom[Math.floor(Math.random() * pickFrom.length)];
    mu.scout.push(text); setCoins(save.coins - SCOUT_COST);
    $('scoutText').innerHTML = mu.scout.map((t) => '<div>🔍 ' + t + '</div>').join('') + '<small>From this matchup\'s ' + MC_SIMS + ' practice sims.</small>';
    renderBet();
  };
  $('fightBtn').onclick = () => {
    const st = stakeValue(); if (!(mu && mu.odds && mu.pick >= 0 && st > 0 && st <= save.coins)) return;
    const bet = { a: mu.a, b: mu.b, arena: mu.arena, pick: mu.pick, type: mu.type, stake: st, odds: currentOdds(), seed: freshSeed(), coinsBefore: save.coins, simV: Sim.SIM_VERSION, t: Date.now() };
    save.bet = bet; setCoins(save.coins - st);
    startFight(bet);
  };
  $('shopBtn').onclick = () => { renderShop(); show('shopScreen'); };
  $('trophyBtn').onclick = () => { renderTrophies(); show('trophyScreen'); };
  $('statsBtn').onclick = () => { if (owns('e:stats')) { renderStats(); show('statsScreen'); } else { shopTab = 'extras'; renderShop(); show('shopScreen'); } };
  document.querySelectorAll('.backBtn').forEach((b) => { b.onclick = () => { if (champView === 'hall' && $('champScreen').classList.contains('active') && save.champ) { openChamp('hub'); return; } show('betScreen'); renderBet(); }; });

  // ---------- shop ----------
  let shopTab = 'fighters';
  document.querySelectorAll('#shopTabs button').forEach((b) => { b.onclick = () => { shopTab = b.dataset.tab; renderShop(); }; });
  function thumb(idx) { const c = document.createElement('canvas'); c.width = 168; c.height = 184; const g = c.getContext('2d'); Art.drawFighter(g, defOf(idx), Art.POSES.idle, 84, 176, 0.8 / (R[idx].look.height || 1), 1, {}); return c; }
  function buy(key) {
    const it = CAT.find((c) => c.key === key); if (!it || owns(key) || save.coins < it.price) return false;
    save.owned.push(key); setCoins(save.coins - it.price, false); persist(); return true;
  }
  function renderShop() {
    document.querySelectorAll('#shopTabs button').forEach((b) => b.classList.toggle('sel', b.dataset.tab === shopTab));
    const list = $('shopList'); list.innerHTML = '';
    const row = (thumbEl, title, desc, btns) => {
      const r = document.createElement('div'); r.className = 'shoprow';
      const th = document.createElement('div'); th.className = 'th'; if (thumbEl) th.appendChild(thumbEl); r.appendChild(th);
      const tx = document.createElement('div'); tx.className = 'tx'; tx.innerHTML = '<b>' + title + '</b><span>' + desc + '</span>'; r.appendChild(tx);
      const bx = document.createElement('div'); bx.className = 'bx'; btns.forEach((b) => bx.appendChild(b)); r.appendChild(bx);
      list.appendChild(r);
    };
    const btn = (label, cls, fn, dis) => { const b = document.createElement('button'); b.className = 'shopbtn ' + (cls || ''); b.innerHTML = label; b.disabled = !!dis; b.onclick = () => { fn(); renderShop(); }; return b; };
    const buyBtn = (key, price) => btn(price + ' <span class="coin sm"></span>', 'buy', () => { if (buy(key)) Snd.fanfare(); }, save.coins < price);
    if (shopTab === 'fighters') {
      for (const it of CAT.filter((c) => c.tab === 'fighters')) {
        const o = owns(it.key), secret = it.key === 'boss' && !o;
        const th = secret ? (() => { const d = document.createElement('div'); d.className = 'secret'; d.textContent = '?'; return d; })() : thumb(it.fighter);
        row(th, o && it.ownedName ? it.ownedName : it.name, o ? 'Unlocked · in the random pool' : it.desc, [o ? btn('Owned', 'owned', () => {}, true) : buyBtn(it.key, it.price)]);
      }
      const unlocked = []; for (let i = 0; i < R.length; i++) if (i < Sim.BASE_COUNT || owns(i === Sim.BOSS_IDX ? 'boss' : 'f:' + R[i].id)) unlocked.push(i);
      const h = document.createElement('div'); h.className = 'shophead'; h.textContent = 'Alternate outfits (75 each)'; list.appendChild(h);
      for (const i of unlocked) {
        const k = 'o:' + R[i].id, alt = !!save.sel.outfit[R[i].id];
        row(thumb(i), R[i].name, owns(k) ? (alt ? 'Wearing alternate colours' : 'Wearing classic colours') : 'Alternate colour outfit', [owns(k) ? btn(alt ? 'Classic' : 'Wear alt', 'equip', () => { save.sel.outfit[R[i].id] = !alt; persist(); }) : buyBtn(k, 75)]);
      }
    } else if (shopTab === 'arenas') {
      row(null, 'Sunset Dojo Rooftop', 'Free', [btn('Owned', 'owned', () => {}, true)]);
      row(null, 'Neon Harbour', 'Free', [btn('Owned', 'owned', () => {}, true)]);
      for (const it of CAT.filter((c) => c.tab === 'arenas')) row(arenaThumb(it.arena), it.name, owns(it.key) ? 'In the arena pool' : it.desc, [owns(it.key) ? btn('Owned', 'owned', () => {}, true) : buyBtn(it.key, it.price)]);
    } else if (shopTab === 'style') {
      const sel = (field, val) => { save.sel[field] = val; persist(); };
      row(null, 'Fist pump victory pose', 'Free default', [btn(save.sel.pose === 'win' ? 'Equipped' : 'Equip', save.sel.pose === 'win' ? 'owned' : 'equip', () => sel('pose', 'win'), save.sel.pose === 'win')]);
      for (const it of CAT.filter((c) => c.pose)) { const on = save.sel.pose === it.pose; row(null, it.name, it.desc, [owns(it.key) ? btn(on ? 'Equipped' : 'Equip', on ? 'owned' : 'equip', () => sel('pose', it.pose), on) : buyBtn(it.key, it.price)]); }
      for (const it of CAT.filter((c) => c.taunt)) { const on = save.sel.taunt === it.taunt; row(null, it.name, it.desc, [owns(it.key) ? btn(on ? 'Unequip' : 'Equip', 'equip', () => sel('taunt', on ? null : it.taunt)) : buyBtn(it.key, it.price)]); }
      row(null, 'Classic sparks', 'Free default hit effects', [btn(save.sel.fx === 'classic' ? 'Equipped' : 'Equip', save.sel.fx === 'classic' ? 'owned' : 'equip', () => sel('fx', 'classic'), save.sel.fx === 'classic')]);
      for (const it of CAT.filter((c) => c.fx)) { const on = save.sel.fx === it.fx; row(null, it.name, it.desc, [owns(it.key) ? btn(on ? 'Equipped' : 'Equip', on ? 'owned' : 'equip', () => sel('fx', it.fx), on) : buyBtn(it.key, it.price)]); }
    } else {
      for (const it of CAT.filter((c) => c.tab === 'extras')) row(null, it.name, it.desc, [owns(it.key) ? btn('Owned', 'owned', () => {}, true) : buyBtn(it.key, it.price)]);
      const n = document.createElement('div'); n.className = 'shophead'; n.textContent = 'Nothing here changes who wins or the odds. Pretend coins only.'; list.appendChild(n);
    }
    $('shopCoins').textContent = save.coins;
  }
  function arenaThumb(i) { const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d'); Art.drawArena(g, i, 96, 64, 52, 400, 0.14, 0); return c; }

  // ---------- trophies + stats ----------
  function renderTrophies() {
    const peak = save.peak || save.coins;
    $('shelf').innerHTML = TROPHIES.map(([n, th, col]) => {
      const got = peak >= th;
      return '<div class="trophy ' + (got ? 'got' : '') + '"><svg viewBox="0 0 64 80"><path d="M16 6h32v14c0 12-7 20-16 20S16 32 16 20z" fill="' + (got ? col : '#3a2e5a') + '" stroke="#16121f" stroke-width="3"/><path d="M16 10H6c0 10 4 16 12 16M48 10h10c0 10-4 16-12 16" fill="none" stroke="#16121f" stroke-width="3"/><rect x="28" y="40" width="8" height="14" fill="' + (got ? col : '#3a2e5a') + '" stroke="#16121f" stroke-width="3"/><rect x="18" y="54" width="28" height="10" rx="2" fill="#5a3a2a" stroke="#16121f" stroke-width="3"/>' + (got ? '<circle cx="26" cy="16" r="3" fill="#fff" opacity=".7"/>' : '<text x="32" y="28" text-anchor="middle" font-size="16" fill="#8a78b8">?</text>') + '</svg><b>' + n + '</b><small>' + th.toLocaleString('en-GB') + ' coins</small></div>';
    }).join('');
    $('peakLine').textContent = 'Highest balance so far: ' + peak.toLocaleString('en-GB') + ' coins';
  }
  function renderStats() {
    const s = save.stats;
    let h = '<div class="statline">Bets: <b>' + s.fights + '</b> · Won: <b>' + s.won + '</b> · Lost: <b>' + s.lost + '</b> · Biggest profit: <b>' + s.best + '</b></div>';
    h += '<h3>Recent bets</h3>' + (save.history.length ? save.history.slice(0, 15).map((b) => '<div class="hist ' + (b.won ? 'w' : 'l') + '">' + R[b.a].name.split(' ')[0] + ' v ' + R[b.b].name.split(' ')[0] + ' · ' + Sim.BET_TYPES[b.type || 'win'].name + ' on ' + R[b.pick === 0 ? b.a : b.b].name.split(' ')[0] + ' · ' + b.stake + ' @ ' + b.odds.toFixed(2) + ' → ' + (b.won ? '+' + b.payout : '−' + b.stake) + '</div>').join('') : '<div class="hist">No bets yet.</div>');
    h += '<h3>Fighter records (fights you watched)</h3><div class="recs">' + R.map((d) => { const r = save.records[d.id]; return r ? '<div>' + d.name + ': <b>' + r[0] + '–' + r[1] + '</b></div>' : ''; }).join('') + '</div>';
    $('statsBody').innerHTML = h;
  }

  // ---------- fight ----------
  const cv = $('game'), ctx = cv.getContext('2d');
  let match = null, bet = null, speed = 1, acc = 0, lastT = 0, prev = null, disp = [null, null], cam = null, fx = [], shake = { t: 0, amp: 0 }, overT = 0, resolved = false, bubbles = [], markers = [];
  let cssW = 0, cssH = 0, dpr = 1;
  function resize() {
    const r = $('stage').getBoundingClientRect(); dpr = Math.min(2.5, window.devicePixelRatio || 1);
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  }
  window.addEventListener('resize', () => { if (match) resize(); });

  function startFight(b) {
    bet = b; match = Sim.createMatch(b.a, b.b, b.seed); speed = 1; acc = 0; prev = snap(match); disp = [null, null]; fx = []; bubbles = []; markers = []; overT = 0; resolved = false; cam = null;
    updateFF(); show('fightScreen'); resize();
    $('nameA').textContent = match.f[0].def.name; $('nameB').textContent = match.f[1].def.name;
    ['A', 'B'].forEach((L, i) => { const mg = !!match.f[i].def.magic; $('meter' + L).parentElement.classList.toggle('mana', mg); $('mlab' + L).textContent = mg ? 'MANA' : 'SUPER'; });
    if (b.champ) { $('slip').innerHTML = '👑 <b>Champion run</b> · fight ' + (save.champ.wins + 1) + '<br>Win: +' + C.coinsFor(save.champ.wins) + ' coins'; $('feed').innerHTML = ''; lastT = performance.now(); return; }
    const backed = R[b.pick === 0 ? b.a : b.b].name;
    $('slip').innerHTML = (b.type === 'time' ? '<b>Goes to time</b>' : 'You backed <b>' + backed + '</b>' + (b.type !== 'win' ? ' · ' + Sim.BET_TYPES[b.type].name : '')) + '<br>' + b.stake + ' coins @ ' + b.odds.toFixed(2) + ' → ' + Math.round(b.stake * b.odds);
    $('feed').innerHTML = '';
    lastT = performance.now();
  }
  function snap(m) { return m.f.map((f) => ({ x: f.x, y: f.y })); }
  function updateFF() { const b = $('ffBtn'); b.textContent = (speed === 1 ? '▶ ' : '▶▶ ') + speed + 'x'; b.className = 'ffbtn' + (speed > 1 ? ' x' + speed : ''); }
  $('ffBtn').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; updateFF(); };
  function announce(text, cls) { const a = $('announce'); a.innerHTML = '<span>' + text + '</span>'; a.className = 'announce ' + (cls || ''); void a.offsetWidth; a.classList.add('show'); }
  function flash(col) { const f = $('flash'); f.style.background = col; f.classList.remove('show'); void f.offsetWidth; f.classList.add('show'); }
  function feed(text) { const el = $('feed'); const d = document.createElement('div'); d.innerHTML = text; el.prepend(d); while (el.children.length > 4) el.lastChild.remove(); }
  function spBanner(side, name) { const el = side === 0 ? $('spA') : $('spB'); el.textContent = '★ ' + name + '!'; el.style.color = match.f[side].def.sp.colour; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }
  const NUM_WORDS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN'];

  function hitFx(e) {
    const pack = save.sel.fx, n = e.blocked ? 5 : e.big ? 14 : 8;
    const col = e.blocked ? '#9fe8ff' : pack === 'fire' ? '#ff8a1a' : '#fff27a';
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = (e.blocked ? 2 : 4) + Math.random() * 4; fx.push({ k: pack === 'confetti' && !e.blocked ? 'conf' : 'spark', x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35, max: 0.35, col: pack === 'confetti' ? ['#ff3d6a', '#ffd23d', '#3dfcff', '#7dff9a'][i % 4] : col }); }
    if (pack === 'fire' && !e.blocked) for (let i = 0; i < 6; i++) fx.push({ k: 'flame', x: e.x + (Math.random() - 0.5) * 20, y: e.y, vx: (Math.random() - 0.5) * 1.5, vy: 1.5 + Math.random() * 2, life: 0.45, max: 0.45, r: 7 });
    if (pack === 'pow' && !e.blocked && (e.big || Math.random() < 0.5)) fx.push({ k: 'pow', x: e.x, y: e.y + 30, life: 0.55, max: 0.55, text: ['POW!', 'BAM!', 'WHAM!', 'KAPOW!', 'BIFF!'][Math.floor(Math.random() * 5)] });
    fx.push({ k: 'ring', x: e.x, y: e.y, life: 0.22, max: 0.22, col: e.blocked ? '#9fe8ff' : '#ffffff', big: e.big });
    if (!e.blocked) fx.push({ k: 'num', x: e.x, y: e.y + 40, vy: 1.4, life: 0.8, max: 0.8, text: Math.max(1, Math.round(e.dmg)) });
    if (e.big) shake = { t: e.slam ? 0.3 : 0.18, amp: e.slam ? 7 : 4 };
    if (e.blocked) Snd.block(); else Snd.hit(e.big);
  }

  function handleEvents() {
    for (const e of match.events) {
      if (e.type === 'round') { const fin = match.f[0].wins === 1 && match.f[1].wins === 1; announce(fin ? 'FINAL ROUND' : 'ROUND ' + e.round, 'round'); Snd.say(fin ? 'Final round' : 'Round ' + NUM_WORDS[e.round - 1].toLowerCase()); }
      else if (e.type === 'fight') { announce('FIGHT!', 'fight'); Snd.say('Fight!'); }
      else if (e.type === 'ko' || e.type === 'time' || e.type === 'decision') {
        const wn = match.f[e.winner].def.name;
        if (e.type === 'ko') { announce(e.flawless ? 'FLAWLESS<br>K.O.!' : 'K.O.!', 'ko'); flash('#fff'); shake = { t: 0.35, amp: 7 }; Snd.ko(); Snd.say(e.flawless ? 'Flawless! K.O.!' : 'K.O.!'); if (save.sel.fx === 'confetti') for (let i = 0; i < 60; i++) { const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 7; fx.push({ k: 'conf', x: match.f[1 - e.winner].x, y: 120, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 4, life: 1.4, max: 1.4, col: ['#ff3d6a', '#ffd23d', '#3dfcff', '#7dff9a', '#c98bff'][i % 5] }); } }
        else { announce(e.type === 'time' ? 'TIME!' : 'DECISION!', 'time'); flash('#8fd8ff'); Snd.say(e.type === 'time' ? 'Time!' : 'Judges decision'); }
        feed('Round ' + e.round + ': <b>' + wn + '</b> ' + (e.type === 'ko' ? 'by K.O.' : 'on time'));
        if (save.sel.taunt) bubbles.push({ side: e.winner, text: save.sel.taunt, life: 2.2 });
      }
      else if (e.type === 'special') { spBanner(e.who, e.name); feed(match.f[e.who].def.name.split(' ')[0] + ' unleashes <b>' + e.name + '</b>!'); }
      else if (e.type === 'hit') hitFx(e);
      else if (e.type === 'proj') Snd.shot();
      else if (e.type === 'mark') markers.push({ x: e.x, kind: e.kind, who: e.who, life: 0.9 });
      else if (e.type === 'strike') { const col = match.f[e.who].def.sp.colour; fx.push({ k: 'strike', x: e.x, kind: e.kind, life: 0.35, max: 0.35, col }); Snd.hit(true); }
      else if (e.type === 'smoke') { for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2; fx.push({ k: 'smoke', x: e.x, y: 70 + Math.random() * 60, vx: Math.cos(a) * 1.5, vy: Math.sin(a) * 1.2 + 0.5, life: 0.6, max: 0.6, r: 14 + Math.random() * 12 }); } }
      else if (e.type === 'clash') { for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2; fx.push({ k: 'spark', x: e.x, y: 104, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, life: 0.35, max: 0.35, col: '#bff' }); } }
      else if (e.type === 'over') overT = 0;
    }
    match.events.length = 0;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000)); lastT = now;
    if ($('betScreen').classList.contains('active')) { drawCards(now / 1000); return; }
    if ($('champScreen').classList.contains('active')) { drawChampCanvases(now / 1000); return; }
    if (!match || !$('fightScreen').classList.contains('active')) return;
    acc += dt * 60 * speed;
    let steps = 0;
    while (acc >= 1 && steps < 40) {
      if (match.phase === 'over') { acc = 0; break; }
      prev = snap(match); Sim.step(match); acc -= 1; steps++;
      handleEvents();
    }
    if (match.phase === 'over') { overT += dt; if (overT > 1.8 && !resolved) finishFight(); }
    const alpha = match.phase === 'over' ? 1 : Math.min(1, acc);
    render(dt, alpha, now / 1000);
    updateHud();
  }

  function render(dt, alpha, time) {
    const W = cssW, Hh = cssH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pos = match.f.map((f, i) => { const p = prev[i]; const jump = Math.abs(f.x - p.x) > 40; return { x: jump ? f.x : p.x + (f.x - p.x) * alpha, y: jump ? f.y : p.y + (f.y - p.y) * alpha }; });
    let lo = Infinity, hi = -Infinity;
    match.f.forEach((f, i) => { const down = f.state === 'ko' || f.state === 'down'; const x2 = down ? pos[i].x - f.face * 170 : pos[i].x; lo = Math.min(lo, pos[i].x, x2); hi = Math.max(hi, pos[i].x, x2); });
    const mid = (lo + hi) / 2, gap = hi - lo;
    const vwT = Math.max(340, Math.min(720, gap + 240));
    if (!cam) cam = { x: mid, vw: vwT };
    const k = 1 - Math.exp(-dt * 3.2 * Math.min(speed, 2));
    cam.vw += (vwT - cam.vw) * k;
    const half = cam.vw / 2; const tx = Math.max(half - 120, Math.min(920 - half, mid));
    cam.x += (tx - cam.x) * k;
    let scale = W / cam.vw; scale = Math.min(scale, (Hh * 0.8) / 290);
    const groundY = Math.round(Hh * 0.85);
    let sxOff = 0, syOff = 0;
    if (shake.t > 0) { shake.t -= dt; const d = Math.max(0, shake.t) / 0.3; sxOff = Math.sin(time * 70) * shake.amp * d; syOff = Math.cos(time * 55) * shake.amp * 0.6 * d; }
    ctx.save(); ctx.translate(sxOff, syOff);
    Art.drawArena(ctx, bet.arena, W, Hh, groundY, cam.x, scale, time);
    const toS = (x, y) => [W / 2 + (x - cam.x) * scale, groundY - y * scale];
    // spell target markers on the ground
    markers = markers.filter((mk) => (mk.life -= dt * speed) > 0);
    for (const mk of markers) { const [mx, my] = toS(mk.x, 0); ctx.strokeStyle = match.f[mk.who].def.sp.colour; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 20); ctx.beginPath(); ctx.ellipse(mx, my, 70 * scale, 12 * scale, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
    const over = match.phase === 'over' || match.phase === 'roundEnd';
    const lastW = match.roundLog.length ? match.roundLog[match.roundLog.length - 1].winner : -1;
    const order = match.f[0].state === 'attack' ? [1, 0] : [0, 1];
    const winTag = 'win:' + (save.sel.pose || 'win');
    for (const i of order) {
      const f = match.f[i], d = f.idx >= 0 ? defOf(f.idx) : f.def;
      let mo = null; if (match.phase === 'over') mo = match.winner === i ? winTag : 'lose'; else if (over && lastW === i) mo = winTag;
      const tgt = Art.targetPose(f, time, Math.min(1, acc), mo);
      disp[i] = Art.smoothPose(disp[i], tgt, dt * Math.min(speed, 3));
      const [sx, sy] = toS(pos[i].x, pos[i].y);
      if (d.look.aura) { const g = ctx.createRadialGradient(sx, sy - 100 * scale, 10, sx, sy - 100 * scale, 130 * scale); g.addColorStop(0, d.look.aura + '88'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 3); ctx.beginPath(); ctx.arc(sx, sy - 100 * scale, 130 * scale, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      Art.drawFighter(ctx, d, disp[i], sx, sy, scale, f.face, { alpha: f.alpha, shadowY: groundY, time });
      drawSpecialFx(f, pos[i], pos[1 - i], toS, scale, time);
    }
    for (const p of match.projectiles) drawProj(p, toS, scale, time);
    drawFx(dt * speed, toS, scale);
    // taunt bubbles
    bubbles = bubbles.filter((b) => (b.life -= dt) > 0);
    for (const b of bubbles) { const [bx, by] = toS(pos[b.side].x, 230); ctx.font = '800 ' + Math.round(15) + 'px Trebuchet MS'; const w = ctx.measureText(b.text).width + 18; ctx.globalAlpha = Math.min(1, b.life * 3); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; const x0 = Math.max(4, Math.min(W - w - 4, bx - w / 2)); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, by - 26, w, 28, 10) : ctx.rect(x0, by - 26, w, 28); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#16121f'; ctx.textAlign = 'center'; ctx.fillText(b.text, x0 + w / 2, by - 7); ctx.globalAlpha = 1; }
    ctx.restore();
    window.__BB_frame = { camX: cam.x, vw: cam.vw, sx: pos.map((q) => toS(q.x, q.y)[0]), shaking: shake.t > 0, phase: match.phase, scale, groundY, H: Hh };
  }

  function drawProj(p, toS, scale, time) {
    const [sx, sy] = toS(p.x, p.y), col = match.f[p.owner].def.sp.colour, d = p.dir, s = scale, k = p.kind;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(d, 1); ctx.lineCap = 'round';
    const glow = (r, c) => { const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r); g.addColorStop(0, '#fff'); g.addColorStop(0.4, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); };
    if (k === 'arrow') { ctx.strokeStyle = '#16121f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-30 * s, 0); ctx.lineTo(20 * s, 0); ctx.stroke(); ctx.strokeStyle = '#c08a4a'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(26 * s, 0); ctx.lineTo(16 * s, -6 * s); ctx.lineTo(16 * s, 6 * s); ctx.fill(); ctx.fillStyle = '#9cff6a'; ctx.fillRect(-32 * s, -5 * s, 8 * s, 10 * s); }
    else if (k === 'bullet') { ctx.strokeStyle = 'rgba(255,230,120,0.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-40 * s, 0); ctx.lineTo(0, 0); ctx.stroke(); ctx.fillStyle = '#ffd23d'; ctx.beginPath(); ctx.ellipse(0, 0, 7 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (k === 'ice') { glow(22 * s, '#9fe8ff'); ctx.fillStyle = '#e6fbff'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(18 * s, 0); ctx.lineTo(-6 * s, -7 * s); ctx.lineTo(-14 * s, 0); ctx.lineTo(-6 * s, 7 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (k === 'fire' || k === 'ki' || k === 'dark' || k === 'wisp' || k === 'spark') {
      const c = k === 'fire' ? '#ff7a1a' : k === 'dark' ? '#a03aff' : k === 'wisp' ? '#7ff7ff' : k === 'spark' ? '#b6f0ff' : col;
      glow((k === 'dark' ? 32 : 26) * s, c);
      ctx.globalAlpha = 0.5; ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(-22 * s, 0, 18 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      if (k === 'spark') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 4; i++) { const a = time * 30 + i * 1.6; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 18 * s, Math.sin(a) * 18 * s); } ctx.stroke(); }
      if (k === 'dark') { ctx.fillStyle = '#16121f'; ctx.beginPath(); ctx.arc(0, 0, 10 * s, 0, Math.PI * 2); ctx.fill(); }
    }
    else if (k === 'chakram' || k === 'bone') { ctx.rotate(time * 18); ctx.strokeStyle = '#16121f'; ctx.lineWidth = 7; if (k === 'chakram') { ctx.beginPath(); ctx.arc(0, 0, 13 * s, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 4; ctx.stroke(); } else { ctx.beginPath(); ctx.moveTo(-14 * s, 0); ctx.lineTo(14 * s, 0); ctx.stroke(); ctx.strokeStyle = '#f2efe0'; ctx.lineWidth = 4; ctx.stroke(); ctx.fillStyle = '#f2efe0'; [-14, 14].forEach((x) => { ctx.beginPath(); ctx.arc(x * s, -3 * s, 4 * s, 0, 7); ctx.arc(x * s, 3 * s, 4 * s, 0, 7); ctx.fill(); }); } }
    else if (k === 'spirit') { // spectral wolf
      ctx.globalAlpha = 0.85; const bob = Math.sin(time * 18) * 3 * s; glow(50 * s, '#7ff7ff');
      ctx.fillStyle = '#bffcff'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(-4 * s, bob, 30 * s, 14 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(18 * s, bob - 8 * s); ctx.lineTo(42 * s, bob - 2 * s); ctx.lineTo(20 * s, bob + 8 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(22 * s, bob - 10 * s); ctx.lineTo(28 * s, bob - 26 * s); ctx.lineTo(32 * s, bob - 8 * s); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 4; i++) { const lx = (-22 + i * 13) * s, sw = Math.sin(time * 22 + i * 1.6) * 6 * s; ctx.beginPath(); ctx.moveTo(lx, bob + 10 * s); ctx.lineTo(lx + sw, bob + 30 * s); ctx.stroke(); }
      ctx.fillStyle = '#16121f'; ctx.beginPath(); ctx.arc(30 * s, bob - 3 * s, 2.5 * s, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    }
    else glow(26 * s, col);
    ctx.restore();
  }

  function drawSpecialFx(f, pos, opos, toS, scale, time) {
    if (f.state !== 'attack' || !f.move || !f.move.type || f.phase !== 'active') return;
    const t = f.move.type, col = f.move.colour; const [sx, sy] = toS(pos.x, pos.y);
    ctx.save();
    if (t === 'spin') { ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.globalAlpha = 0.8; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(sx, sy - (60 + i * 18) * scale, (70 - i * 10) * scale, 14 * scale, 0, time * 12 + i, time * 12 + i + 3.6); ctx.stroke(); } }
    else if (t === 'shock') { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.shadowColor = col; ctx.shadowBlur = 10; for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2; ctx.beginPath(); let x = sx, y = sy - 90 * scale; ctx.moveTo(x, y); for (let s = 0; s < 5; s++) { x += Math.cos(a) * 20 * scale + (Math.random() - 0.5) * 16 * scale; y += Math.sin(a) * 20 * scale + (Math.random() - 0.5) * 16 * scale; ctx.lineTo(x, y); } ctx.stroke(); } ctx.globalAlpha = 0.25; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy - 90 * scale, 100 * scale, 0, Math.PI * 2); ctx.fill(); }
    else if (t === 'flame') { for (let i = 0; i < 4; i++) fx.push({ k: 'flame', x: pos.x + f.face * 40, y: 150 + (Math.random() - 0.5) * 10, vx: f.face * (5 + Math.random() * 3), vy: (Math.random() - 0.5) * 1.6, life: 0.4, max: 0.4, r: 8 }); }
    else if (t === 'dash') { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; for (let i = 0; i < 5; i++) { const y = sy - (40 + i * 26) * scale, x0 = sx - f.face * (40 + (i % 2) * 20) * scale; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - f.face * 70 * scale, y); ctx.stroke(); } }
    else if (t === 'flip') { ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(sx, sy - 90 * scale, 70 * scale, 0, Math.PI * 2); ctx.stroke(); }
    else if (t === 'drain') { const d = Math.abs(opos.x - pos.x); if (d <= f.move.range) { const [ox, oy] = toS(opos.x, 110); const hx = sx + f.face * 30 * scale, hy = sy - 120 * scale; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const u = i / 20, x = hx + (ox - hx) * u, y = hy + (oy - hy) * u + Math.sin(u * 12 + time * 20) * 8 * scale; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); } }
    else if (t === 'nova') { const k = (f.t % 10) / 10; ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 16; for (let i = 0; i < 3; i++) { const r = ((k + i / 3) % 1) * f.move.range * scale; ctx.lineWidth = 8 * (1 - (k + i / 3) % 1); ctx.beginPath(); ctx.ellipse(sx, sy - 80 * scale, r, r * 0.7, 0, 0, Math.PI * 2); ctx.stroke(); } }
    else if (t === 'meteor' || t === 'lightning' || t === 'volley') { const g = ctx.createRadialGradient(sx + f.face * 20 * scale, sy - 190 * scale, 2, sx + f.face * 20 * scale, sy - 190 * scale, 40 * scale); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx + f.face * 20 * scale, sy - 190 * scale, 40 * scale, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  function drawFx(dt, toS, scale) {
    fx = fx.filter((p) => (p.life -= dt) > 0);
    if (fx.length > 400) fx.splice(0, fx.length - 400);
    for (const p of fx) {
      const a = p.life / p.max;
      if (p.vx !== undefined) p.x += p.vx * dt * 60; if (p.vy !== undefined) p.y += p.vy * dt * 60;
      if (p.k === 'conf') p.vy -= 0.25 * dt * 60;
      const [sx, sy] = toS(p.x, p.y || 0);
      ctx.globalAlpha = Math.max(0, Math.min(1, a * 1.5));
      if (p.k === 'spark') { ctx.strokeStyle = p.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - p.vx * 3 * scale, sy + p.vy * 3 * scale); ctx.stroke(); }
      else if (p.k === 'conf') { ctx.fillStyle = p.col; ctx.save(); ctx.translate(sx, sy); ctx.rotate(p.life * 12); ctx.fillRect(-4, -2.5, 8, 5); ctx.restore(); }
      else if (p.k === 'ring') { ctx.strokeStyle = p.col; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(sx, sy, (1 - a) * (p.big ? 50 : 30) * scale + 6, 0, Math.PI * 2); ctx.stroke(); }
      else if (p.k === 'num') { ctx.font = '900 ' + Math.round(22 * Math.max(0.7, scale)) + 'px Trebuchet MS'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#16121f'; ctx.strokeText(p.text, sx, sy); ctx.fillStyle = '#ffd23d'; ctx.fillText(p.text, sx, sy); }
      else if (p.k === 'pow') { const sc = (1.2 - a * 0.2) * Math.max(0.8, scale); ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc); ctx.fillStyle = '#ffd23d'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 20; i++) { const r = i % 2 ? 24 : 40, an = i / 20 * Math.PI * 2; ctx.lineTo(Math.cos(an) * r * 1.3, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.font = '900 20px Trebuchet MS'; ctx.textAlign = 'center'; ctx.fillStyle = '#e8204a'; ctx.fillText(p.text, 0, 7); ctx.restore(); }
      else if (p.k === 'smoke') { ctx.fillStyle = '#b9a6e0'; ctx.beginPath(); ctx.arc(sx, sy, p.r * scale * (1.5 - a * 0.5), 0, Math.PI * 2); ctx.fill(); }
      else if (p.k === 'flame') { const r = p.r * scale * (2 - a); ctx.fillStyle = a > 0.6 ? '#fff3a0' : a > 0.3 ? '#ffa02a' : '#ff4a1a'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); }
      else if (p.k === 'strike') {
        const gx = toS(p.x, 0)[0], gy = toS(p.x, 0)[1], u = 1 - a;
        if (p.kind === 'lightning') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.shadowColor = p.col; ctx.shadowBlur = 20; ctx.beginPath(); let x = gx + (Math.random() - 0.5) * 30, y = 0; ctx.moveTo(x, y); while (y < gy) { y += 24; x += (Math.random() - 0.5) * 30; ctx.lineTo(x, Math.min(gy, y)); } ctx.stroke(); ctx.shadowBlur = 0; }
        else if (p.kind === 'meteor') { if (u < 0.4) { const yy = gy * (u / 0.4); ctx.fillStyle = '#5a2a1a'; ctx.strokeStyle = '#ff9a2a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(gx - 60 * scale * (1 - u / 0.4), yy, 26 * scale, 0, 7); ctx.fill(); ctx.stroke(); } else { ctx.fillStyle = '#ffb04a'; ctx.beginPath(); ctx.ellipse(gx, gy - 20 * scale, 90 * scale * u, 60 * scale * u, 0, 0, 7); ctx.fill(); } }
        else { ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; for (let i = 0; i < 6; i++) { const ax = gx + (i - 2.5) * 22 * scale, ay = gy * Math.min(1, u * 2.2) - (i % 2) * 20; ctx.beginPath(); ctx.moveTo(ax - 8, ay - 34 * scale); ctx.lineTo(ax, ay); ctx.stroke(); } }
      }
    }
    ctx.globalAlpha = 1;
  }

  const hudTrail = [1, 1];
  function updateHud() {
    match.f.forEach((f, i) => {
      const pct = Math.max(0, f.hp) / f.maxHp;
      hudTrail[i] = Math.max(pct, hudTrail[i] - 0.006 * speed);
      if (match.phase === 'intro') hudTrail[i] = pct;
      const L = i === 0 ? 'A' : 'B';
      $('hp' + L).style.width = (pct * 100).toFixed(1) + '%';
      $('trail' + L).style.width = (hudTrail[i] * 100).toFixed(1) + '%';
      $('meter' + L).style.width = f.meter.toFixed(0) + '%';
      $('meter' + L).parentElement.classList.toggle('full', f.meter >= 100);
      $('pips' + L).innerHTML = '<i class="' + (f.wins >= 1 ? 'on' : '') + '"></i><i class="' + (f.wins >= 2 ? 'on' : '') + '"></i>';
    });
    const left = Math.max(0, Math.ceil((Sim.ROUND_TICKS - match.clock) / 60));
    const tEl = $('timer'); tEl.textContent = left; tEl.classList.toggle('low', left <= 5);
  }

  function settle(b, rec) {
    const type = b.type || 'win', won = Sim.betWins(type, b.pick, rec), payout = won ? Math.round(b.stake * b.odds) : 0;
    save.stats.fights++; if (won) { save.stats.won++; save.stats.best = Math.max(save.stats.best, payout - b.stake); } else save.stats.lost++;
    save.history.unshift({ a: b.a, b: b.b, pick: b.pick, type, stake: b.stake, odds: b.odds, won, payout, winner: rec.w, t: Date.now() }); save.history.length = Math.min(save.history.length, 50);
    const wi = rec.w === 0 ? b.a : b.b, li = rec.w === 0 ? b.b : b.a;
    (save.records[R[wi].id] = save.records[R[wi].id] || [0, 0])[0]++; (save.records[R[li].id] = save.records[R[li].id] || [0, 0])[1]++;
    const key = b.a < b.b ? b.a + '-' + b.b : b.b + '-' + b.a, h = (save.h2h[key] = save.h2h[key] || [0, 0]); h[wi === Math.min(b.a, b.b) ? 0 : 1]++;
    save.bet = null; setCoins(save.coins + payout, won);
    return { won, payout };
  }

  function finishFight() {
    resolved = true;
    if (bet.champ) return champFinish();
    const b = bet, rec = Sim.recordOf(match), res = settle(b, rec), w = match.winner;
    $('resTitle').textContent = match.f[w].def.name + ' wins!';
    $('resRounds').innerHTML = match.roundLog.map((r) => 'Round ' + r.round + ': ' + match.f[r.winner].def.name + (r.how === 'ko' ? ' by K.O.' : ' on time (' + Math.round(r.hp[r.winner] * 100) + '% vs ' + Math.round(r.hp[1 - r.winner] * 100) + '% HP)') + (r.flawless ? ' ★ Flawless' : '')).join('<br>') +
      (b.type && b.type !== 'win' ? '<br><i>Bet: ' + Sim.BET_TYPES[b.type].desc(R[b.pick === 0 ? b.a : b.b].name) + '</i>' : '');
    const mEl = $('resMoney');
    if (res.won) { mEl.textContent = '+' + res.payout + ' coins!'; mEl.className = 'res-money win'; } else { mEl.textContent = 'Unlucky! −' + b.stake + ' coins'; mEl.className = 'res-money lose'; }
    $('resBal').textContent = 'Balance: ' + save.coins + ' coins';
    window.__BB_last = { bet: b, winner: w, rec, payout: res.payout, coinsAfter: save.coins, roundLog: match.roundLog };
    $('resultModal').classList.add('show');
  }
  $('nextBtn').onclick = () => {
    $('resultModal').classList.remove('show');
    if (bet && bet.champ) { match = null; bet = null; openChamp(save.champ ? 'hub' : 'hall'); return; }
    match = null; show('betScreen');
    newMatchup(); checkBroke();
  };


  // ---------- Champion Mode ----------
  let champView = 'hub', draft = null, champWin = null, champWinTok = 0;
  const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => '&#' + ch.charCodeAt(0) + ';');
  const rndOf = (a) => a[Math.floor(Math.random() * a.length)];
  if (!save.legacy) { const lp = (save.hall || []).reduce((t, h) => t + C.lpFor(h.streak, false), 0); save.legacy = { pts: lp, earned: lp, own: {} }; if (lp) migrateNote = (migrateNote ? migrateNote + '<br>' : '') + 'New in v0.4: <b>Legacy</b>! Your Hall of Champions earned you <b>' + lp + ' Legacy points</b> to spend on permanent unlocks.'; persist(); }
  const LG = () => save.legacy.own;
  const lgOpts = (extra) => Object.assign({ legacyPerks: !!LG().newPerks }, extra || {});
  const lockedLook = (o) => o[2] && !LG().looks;
  function newDraft() {
    return { name: '', style: rndOf(C.STYLES.filter((s) => !s.legacy)).k, behave: 'aggressive', stats: { power: 3, speed: 3, defence: 3, hp: 3, special: 3 },
      look: { face: rndOf(C.LOOK.face)[0], hair: rndOf(C.LOOK.hair.filter((h) => !h[2]).slice(0, 8))[0], top: 'gi', bottom: 'trousers', weapon: '', acc: { band: true, belt: true },
        skin: rndOf(C.SKINS.slice(0, 5)), main: rndOf(C.COLOURS), accent: rndOf(C.COLOURS), hairCol: rndOf(C.HAIRS) } };
  }
  const ptsLeft = (d) => 25 + C.startBonus(LG()) - C.STAT_KEYS.reduce((t, k) => t + d.stats[k], 0);
  function openChamp(view) { champView = view || (save.champ ? 'hub' : 'create'); if (champView === 'create' && !draft) draft = newDraft(); $('champCoins').textContent = save.coins; show('champScreen'); renderChamp(); }
  function renderChampEntry() {
    const c = save.champ;
    $('champBtn').innerHTML = c ? '👑 Continue ' + esc(c.name) + ' <small>🔥 ' + c.wins + ' win streak · tap to carry on</small>' : '👑 Champion Mode <small>build a fighter, survive the gauntlet</small>';
    $('champRetire').style.display = c && !c.pending ? '' : 'none';
  }
  $('champBtn').onclick = () => openChamp(save.champ ? 'hub' : 'create');
  $('champRetire').onclick = () => confirmRetire();
  function confirmRetire() {
    const c = save.champ; if (!c) return;
    const lp = C.lpFor(c.wins, true);
    showMsg('Retire ' + c.name + '?', 'Your champion hangs up the gloves with a <b>' + c.wins + '</b> win streak.<br><br>✅ The run goes into the <b>Hall of Champions</b><br>✅ You keep the <b>' + (c.earned || 0) + ' coins</b> already earned<br>✅ You get <b>' + lp + ' Legacy points</b> (a loss would give ' + C.lpFor(c.wins, false) + ')',
      'Retire Champion', () => { const got = endRun(true); openChamp('hall'); showMsg('Retired in glory!', c.name + ' joins the Hall. <b>+' + got + ' Legacy points</b>.', 'Nice'); }, 'Keep fighting');
  }
  function chips(group, opts, cur) { return '<div class="chiprow">' + opts.map((o) => '<button class="chip' + (o[0] === cur ? ' sel' : '') + '" data-g="' + group + '" data-k="' + o[0] + '"' + (lockedLook(o) ? ' disabled' : '') + '>' + (lockedLook(o) ? '🔒 ' : '') + o[1] + '</button>').join('') + '</div>'; }
  function swatches(group, cols, cur) { return '<div class="swrow">' + cols.map((c) => '<button class="sw' + (c === cur ? ' sel' : '') + '" data-g="' + group + '" data-k="' + c + '" style="background:' + c + '"></button>').join('') + '</div>'; }
  function statRows(st, canAdd, canSub) {
    return C.STAT_KEYS.map((k, i) => '<div class="cstat"><i style="color:' + STATS[i][2] + '">' + STATS[i][1] + '</i><div class="sb"><div style="width:' + Math.min(100, st[k] * 5) + '%;background:' + STATS[i][2] + '"></div></div><b>' + st[k] + '</b>' +
      (canSub ? '<button class="pm" data-sub="' + k + '"' + (canSub(k) ? '' : ' disabled') + '>−</button>' : '') + (canAdd ? '<button class="pm" data-add="' + k + '"' + (canAdd(k) ? '' : ' disabled') + '>+</button>' : '') + '</div>').join('');
  }
  const perkTag = (p) => '<span class="pt r' + Sim.PERKS[p].r + '">' + Sim.PERKS[p].name + '</span>';
  function renderChamp() {
    const el = $('champBody'); champWinTok++;
    if (champView === 'create') return renderCreate(el);
    if (champView === 'hall') return renderHall(el);
    if (champView === 'legacy') return renderLegacy(el);
    renderHub(el);
  }
  function renderCreate(el) {
    const d = draft, left = ptsLeft(d), L = d.look, sd = C.STYLES.find((s) => s.k === d.style);
    $('champHead').textContent = 'Create a champion';
    el.innerHTML = '<div class="cprev"><canvas id="champCv" width="300" height="300"></canvas></div>' +
      '<button class="smallbtn wide lgbtn" data-nav="legacy">⭐ Legacy unlocks · ' + save.legacy.pts + ' pts</button>' +
      '<label class="clab">Name</label><input id="cName" class="cname" maxlength="14" placeholder="Name your fighter" value="' + esc(d.name) + '">' +
      '<label class="clab">Fighting style</label><div class="stylegrid">' + C.STYLES.map((s) => { const lock = s.legacy && !LG()[s.k]; return '<button class="chip' + (s.k === d.style ? ' sel' : '') + (s.legacy ? ' leg' : '') + '" data-g="style" data-k="' + s.k + '"' + (lock ? ' disabled' : '') + '>' + (lock ? '🔒 ' : '') + s.n + (R[s.a].magic ? ' ✨' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="cnote">Moves: ' + ['light', 'heavy', 'sp'].map((k) => R[sd.a][k].name).join(' · ') + '</div>' +
      '<label class="clab">Fight brain</label>' + chips('behave', C.BEHAVES.map((b) => [b.k, b.n]), d.behave) + '<div class="cnote">' + C.BEHAVES.find((b) => b.k === d.behave).d + '</div>' +
      '<label class="clab">Face</label>' + chips('face', C.LOOK.face, L.face) +
      '<label class="clab">Hair &amp; headwear</label>' + chips('hair', C.LOOK.hair, L.hair) + swatches('hairCol', C.HAIRS, L.hairCol) +
      '<label class="clab">Skin</label>' + swatches('skin', C.SKINS, L.skin) +
      '<label class="clab">Top</label>' + chips('top', C.LOOK.top, L.top) +
      '<label class="clab">Bottoms</label>' + chips('bottom', C.LOOK.bottom, L.bottom) +
      '<label class="clab">Main colour</label>' + swatches('main', C.COLOURS, L.main) +
      '<label class="clab">Accessories</label><div class="chiprow">' + C.LOOK.acc.map((o) => '<button class="chip' + (L.acc[o[0]] ? ' sel' : '') + '" data-g="acc" data-k="' + o[0] + '"' + (lockedLook(o) ? ' disabled' : '') + '>' + (lockedLook(o) ? '🔒 ' : '') + o[1] + '</button>').join('') + '</div>' +
      '<label class="clab">Weapon</label>' + chips('weapon', C.LOOK.weapon, L.weapon) +
      '<label class="clab">Accent colour</label>' + swatches('accent', C.COLOURS, L.accent) +
      '<label class="clab">Stats <span class="ptsleft' + (left ? '' : ' done') + '">' + left + ' points left</span></label>' +
      statRows(d.stats, (k) => left > 0, (k) => d.stats[k] > 3) +
      '<button id="cStart" class="bigbtn"' + (left || !d.name.trim() ? ' disabled' : '') + '>START RUN</button><div class="cnote center">' + (left ? 'Spend all ' + (10 + C.startBonus(LG())) + ' points first' : !d.name.trim() ? 'Give your champion a name' : 'Endless gauntlet. One loss and the run is over!') + '</div>' +
      (save.hall.length ? '<button class="smallbtn wide" data-nav="hall">🏛 Hall of Champions</button>' : '');
    $('cName').oninput = (e) => { d.name = e.target.value.replace(/[^A-Za-z0-9 '\-.]/g, '').slice(0, 14); if (e.target.value !== d.name) e.target.value = d.name; $('cStart').disabled = !!ptsLeft(d) || !d.name.trim(); };
    el.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { const g = b.dataset.g, k = b.dataset.k; if (g === 'style' || g === 'behave') d[g] = k; else if (g === 'acc') L.acc[k] = !L.acc[k]; else L[g] = k; keepScroll(() => renderCreate(el)); }; });
    el.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { d.stats[b.dataset.add]++; keepScroll(() => renderCreate(el)); }; });
    el.querySelectorAll('[data-sub]').forEach((b) => { b.onclick = () => { d.stats[b.dataset.sub]--; keepScroll(() => renderCreate(el)); }; });
    $('cStart').onclick = () => startRun();
    bindNav(el);
  }
  function bindNav(el) { el.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => openChamp(b.dataset.nav); }); }
  function keepScroll(fn) { const el = $('champBody'), y = el.scrollTop; fn(); el.scrollTop = y; }
  function startRun() {
    const d = draft; if (ptsLeft(d) || !d.name.trim()) return;
    const c = { name: d.name.trim(), style: d.style, behave: d.behave, look: JSON.parse(JSON.stringify(d.look)), stats: Object.assign({}, d.stats), perks: [], moves: [], wins: 0, pts: 0, perkOffer: null, moveOffer: null, earned: 0, started: Date.now(),
      rerolls: C.rerollsOf(LG()), paths: null, event: null, coinMul: 1, tier: 'normal' };
    c.opp = C.nextOpponent(c, Math.random); c.arena = rndOf(arenaPool());
    if (LG().startPerk) c.perkOffer = C.perkOffer(c, Math.random, lgOpts({ noLegend: true }));
    save.champ = c; draft = null; persist(); openChamp('hub');
  }
  function upgradesHtml(c) {
    let h = '<div class="upg"><div class="upgtitle">⬆ LEVEL UP!</div>';
    if (c.pts > 0) h += '<label class="clab">Spend stat points <span class="ptsleft">' + c.pts + ' left</span></label>' + statRows(c.stats, (k) => c.stats[k] < C.CAPS[k]);
    if (c.perkOffer) h += '<label class="clab">Pick a perk' + (c.rerolls > 0 ? ' <button class="chip reroll" id="cReroll">🎲 Reroll (' + c.rerolls + ')</button>' : '') + '</label><div class="offers">' + c.perkOffer.map((p) => { const P = Sim.PERKS[p]; return '<button class="offer r' + P.r + '" data-perk="' + p + '"><em>' + C.RARITY[P.r][0] + '</em><b>' + P.name + '</b><span>' + P.desc + '</span></button>'; }).join('') + '</div>';
    if (c.moveOffer) h += '<label class="clab">Learn a new move</label><div class="offers">' + c.moveOffer.map((m) => { const i = C.moveInfo(m); return '<button class="offer move" data-move="' + m + '"><b>' + i.name + '</b><span>' + (i.kind === 'special' ? '★ Special' : i.kind === 'heavy' ? 'Heavy' : 'Light') + (i.ranged ? ' · ranged' : ' · melee') + ' · from ' + i.from + '</span></button>'; }).join('') + '</div>';
    return h + '</div>';
  }
  function pathsHtml(c) {
    return '<div class="pathhead">' + (c.paths.length === 1 ? '⚠ The boss blocks the road!' : 'Choose your path') + '</div><div class="paths">' + c.paths.map((p, i) => {
      if (p.kind === 'event') { const E = C.EVENTS[p.ev]; return '<button class="path ev" data-path="' + i + '"><div class="ptier">' + E.icon + ' EVENT</div><b>' + E.n + '</b><span>' + E.d + '</span><small>No fight · no streak</small></button>'; }
      const T = C.TIERS[p.tier], od = R[p.opp.idx];
      return '<button class="path t-' + p.tier + '" data-path="' + i + '"><div class="ptier">' + T.n + '</div><b>' + (p.hidden ? '??? Hidden foe' : od.name) + '</b><span>' + (p.twist || T.d) + '</span><div class="pcoins">🪙 ' + Math.round(C.coinsFor(c.wins) * p.coinMul) + ' <small>×' + p.coinMul + '</small></div><div class="pwin" id="pw' + i + '">' + (p.hidden ? 'Win chance: hidden' : 'Win chance: …') + '</div></button>';
    }).join('') + '</div>';
  }
  function eventHtml(c) {
    const e = c.event, E = C.EVENTS[e.ev]; let h = '<div class="evbox"><div class="evtitle">' + E.icon + ' ' + E.n + '</div>';
    if (e.done) return h + '<div class="evres">' + e.done + '</div><button class="bigbtn" data-evx="leave">Continue</button></div>';
    const btn = (k, t, dis) => '<button class="evopt" data-evx="' + k + '"' + (dis ? ' disabled' : '') + '>' + t + '</button>';
    if (e.ev === 'merchant') h += '<div class="cnote">Pay from your coin balance (' + save.coins + ').</div>' + btn('mperk', '🃏 Perk choice · 60 coins', save.coins < 60 || e.boughtPerk) + btn('mstat', '💪 +1 stat point · 30 coins', save.coins < 30 || e.boughtStat);
    else if (e.ev === 'dojo') h += btn('train', '🥋 Train: +1 stat point, next fight 12% tougher');
    else if (e.ev === 'shrine') h += [['hp', 'power', 'HP', 'Power'], ['defence', 'speed', 'Defence', 'Speed'], ['speed', 'special', 'Speed', 'Special']].map(([a, b, an, bn]) => btn('sh:' + a + ':' + b, '⛩ −2 ' + an + ' → +2 ' + bn, c.stats[a] < 3 || c.stats[b] + 2 > C.CAPS[b])).join('');
    else if (e.ev === 'chest') h += '<div class="odds4"><b>Honest odds</b><br>30% +2 stat points · 20% Rare+ perk choice · 10% +50 coins<br>30% curse: −1 to a random stat · 10% lose 25 coins</div>' + btn('open', '🎁 Open the chest');
    else if (e.ev === 'rest') { const k = C.STAT_KEYS.reduce((a, b) => (c.stats[b] < c.stats[a] ? b : a)); h += btn('rest', '🍵 Rest: +1 ' + STATS[C.STAT_KEYS.indexOf(k)][1]); }
    else if (e.ev === 'sparring') h += btn('spar', '🤼 Spar: pick 1 of 3 moves');
    else if (e.ev === 'oracle') h += (c.perks.length ? '<div class="cnote">Give up one perk for a Rare-or-better offer:</div><div class="taglist">' + c.perks.map((p) => '<button class="chip" data-evx="or:' + p + '">' + Sim.PERKS[p].name + '</button>').join('') + '</div>' : '<div class="cnote">You have no perks to trade yet.</div>');
    return h + '<button class="smallbtn wide" data-evx="leave">Walk on</button></div>';
  }
  function doEvent(c, x) {
    const e = c.event, rnd = Math.random;
    if (x === 'leave') { c.event = null; c.paths = C.genPaths(c, rnd, true); return; }
    if (x === 'mperk' && save.coins >= 60) { setCoins(save.coins - 60); e.boughtPerk = true; c.perkOffer = C.perkOffer(c, rnd, lgOpts()); }
    else if (x === 'mstat' && save.coins >= 30) { setCoins(save.coins - 30); e.boughtStat = true; c.pts++; }
    else if (x === 'train') { c.pts++; c.dojo = true; e.done = 'You trained hard: <b>+1 stat point</b>. Your next opponent will be 12% tougher.'; }
    else if (x.startsWith('sh:')) { const [, a, b] = x.split(':'); c.stats[a] -= 2; c.stats[b] += 2; e.done = 'The shrine glows. <b>−2 ' + a + ', +2 ' + b + '</b>.'; }
    else if (x === 'open') {
      const r = rnd();
      if (r < 0.3) { c.pts += 2; e.done = '✨ Reward: <b>+2 stat points</b>!'; }
      else if (r < 0.5) { c.perkOffer = C.perkOffer(c, rnd, lgOpts({ rare: true })); e.done = '✨ Reward: a <b>Rare-or-better perk</b> choice!'; }
      else if (r < 0.6) { setCoins(save.coins + 50, true); e.done = '✨ Reward: <b>+50 coins</b>!'; }
      else if (r < 0.9) { const ks = C.STAT_KEYS.filter((k) => c.stats[k] > 1), k = ks[Math.floor(rnd() * ks.length)]; c.stats[k]--; e.done = '💀 Curse: <b>−1 ' + k + '</b>.'; }
      else { const lost = Math.min(25, save.coins); setCoins(save.coins - lost); e.done = '💀 Curse: a goblin pinches <b>' + lost + ' coins</b>.'; }
      e.roll = r;
    }
    else if (x === 'rest') { const k = C.STAT_KEYS.reduce((a, b) => (c.stats[b] < c.stats[a] ? b : a)); c.stats[k]++; e.done = 'Well rested: <b>+1 ' + k + '</b>.'; }
    else if (x === 'spar') { c.moveOffer = C.moveOffer(c, rnd); e.done = 'Good spar! Pick your new move above.'; }
    else if (x.startsWith('or:')) { const p = x.slice(3); c.perks = c.perks.filter((q) => q !== p); c.perkOffer = C.perkOffer(c, rnd, lgOpts({ rare: true })); e.done = 'The Oracle takes <b>' + Sim.PERKS[p].name + '</b>. Choose its replacement.'; }
  }
  function renderHub(el) {
    champWinTok++;
    const c = save.champ; $('champHead').textContent = '👑 ' + c.name;
    if (c.pts > 0 && C.STAT_KEYS.every((k) => c.stats[k] >= C.CAPS[k])) { c.pts = 0; persist(); }
    if (!c.opp && !c.paths && !c.event) { c.paths = C.genPaths(c, Math.random, true); persist(); }
    const def = C.buildDef(c), upg = c.pts > 0 || c.perkOffer || c.moveOffer;
    let h = '<div class="hubtop"><div class="cprev sm"><canvas id="champCv" width="220" height="220"></canvas></div><div class="hubinfo"><div class="streak">🔥 ' + c.wins + '<small> win streak</small></div><div class="cnote">Best ever: <b>' + Math.max(save.bestStreak || 0, c.wins) + '</b> · Earned: <b>' + (c.earned || 0) + '</b> coins</div><div class="cnote">' + def.title + ' · ' + C.BEHAVES.find((b) => b.k === c.behave).n + '</div></div></div>';
    h += '<button class="retirebtn" id="cRetire">🏳 Retire Champion <small>bank ' + C.lpFor(c.wins, true) + ' Legacy pts</small></button>';
    if (upg) h += upgradesHtml(c);
    if (!upg && c.event) h += eventHtml(c);
    else if (!upg && c.paths) h += pathsHtml(c);
    else if (!upg) {
      const od = C.oppDef(c.opp), hid = c.hidden;
      h += '<div class="oppcard' + (c.opp.boss ? ' boss' : '') + ' t-' + (c.tier || 'normal') + '"><div class="opphead">' + (c.opp.boss ? '⚠ BOSS FIGHT ⚠' : C.TIERS[c.tier || 'normal'].n + ' fight') + ' · fight ' + (c.wins + 1) + '</div>' +
        (hid ? '<div class="mystery">❓<div>Hidden opponent</div><small>' + esc(c.twist || '') + '</small></div>' : '<div class="opprow"><canvas id="oppCv" width="160" height="170"></canvas><div class="oppst"><div class="nm">' + od.name + '</div><div class="tt">' + od.title + '</div>' +
        STATS.map(([k, n, col]) => '<div class="stat"><i>' + n + '</i><div class="sb"><div style="width:' + Math.min(100, od.stats[k] * 5) + '%;background:' + col + '"></div></div><b class="sv">' + (+od.stats[k]).toFixed(1).replace('.0', '') + '</b></div>').join('') + '</div></div>' +
        '<div class="winch" id="winCh">Working out your chances…</div>') + '<div class="cnote center">At the ' + Art.ARENAS[c.arena].name + ' · win pays <b>' + Math.round(C.coinsFor(c.wins) * (c.coinMul || 1)) + '</b> coins' + ((c.coinMul || 1) !== 1 ? ' (×' + c.coinMul + ')' : '') + '</div></div>' +
        '<button id="cFight" class="bigbtn">FIGHT!</button>';
    }
    h += '<label class="clab">Your stats</label>' + statRows(c.stats);
    h += '<label class="clab">Perks (' + c.perks.length + ')</label><div class="taglist">' + (c.perks.length ? c.perks.map(perkTag).join('') : '<i>None yet. Win a fight to pick one.</i>') + '</div>';
    h += '<label class="clab">Moves</label><div class="taglist">' + ['light', 'heavy', 'sp'].map((k) => '<span class="own">' + def[k].name + '</span>').join('') + c.moves.map((m) => '<span class="learnt">' + C.moveInfo(m).name + '</span>').join('') + '</div><div class="cnote">New move every 3 wins.</div>';
    h += '<div class="hubfoot"><button class="smallbtn" data-nav="hall">🏛 Hall</button><button class="smallbtn" data-nav="legacy">⭐ Legacy</button></div>';
    el.innerHTML = h;
    const re = () => { persist(); keepScroll(() => renderHub(el)); };
    el.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { if (c.pts <= 0) return; c.stats[b.dataset.add]++; c.pts--; re(); }; });
    el.querySelectorAll('[data-perk]').forEach((b) => { b.onclick = () => { c.perks.push(b.dataset.perk); c.perkOffer = null; re(); }; });
    el.querySelectorAll('[data-move]').forEach((b) => { b.onclick = () => { c.moves.push(b.dataset.move); c.moveOffer = null; re(); }; });
    if ($('cReroll')) $('cReroll').onclick = () => { if (c.rerolls <= 0) return; c.rerolls--; c.perkOffer = C.perkOffer(c, Math.random, lgOpts({ rare: c.perkOffer.some((p) => Sim.PERKS[p].r !== 'C') && c.rareOffer })); re(); };
    el.querySelectorAll('[data-path]').forEach((b) => { b.onclick = () => { const p = c.paths[+b.dataset.path]; c.paths = null;
      if (p.kind === 'event') c.event = { ev: p.ev };
      else { c.opp = p.opp; c.coinMul = p.coinMul; c.tier = p.tier; c.hidden = p.hidden; c.twist = p.twist; c.rareNext = p.rareNext; c.dojo = false; c.arena = rndOf(arenaPool()); }
      re(); }; });
    el.querySelectorAll('[data-evx]').forEach((b) => { b.onclick = () => { doEvent(c, b.dataset.evx); re(); }; });
    $('cRetire').onclick = () => confirmRetire();
    bindNav(el);
    if (!upg && !c.event && c.paths) pathChances(c);
    else if (!upg && !c.event && !c.hidden) { $('cFight').onclick = () => champFight(false); computeWinChance(def, C.oppDef(c.opp)); }
    else if ($('cFight')) $('cFight').onclick = () => champFight(false);
  }
  function mcChance(def, od, seedBase, N, cb) {
    const tok = champWinTok; let k = 0, w = 0;
    (function chunk() {
      if (tok !== champWinTok) return;
      const end = Math.min(N, k + 15);
      for (; k < end; k++) if (Sim.simulateMatch(def, od, (seedBase + k * 2654435761) >>> 0).winner === 0) w++;
      if (k < N) { setTimeout(chunk, 0); return; }
      cb(w / N);
    })();
  }
  const pctHtml = (p) => { const pct = Math.round(p * 100); return '<b class="' + (pct >= 60 ? 'good' : pct >= 40 ? 'mid' : 'bad') + '">' + pct + '%</b>'; };
  function pathChances(c) {
    const def = C.buildDef(c), list = c.paths.map((p, i) => [p, i]).filter(([p]) => p.kind === 'fight' && !p.hidden); champWin = {};
    (function next(j) { if (j >= list.length) return; const [p, i] = list[j];
      mcChance(def, C.oppDef(p.opp), (c.wins + 1) * 7919 + i * 31337, 200, (w) => { champWin[i] = w; const el = $('pw' + i); if (el) el.innerHTML = 'Win chance: ' + pctHtml(w); next(j + 1); }); })(0);
  }
  // honest Monte Carlo win chance with the champion's real stats, perks and moves
  function computeWinChance(def, od) {
    champWin = null;
    mcChance(def, od, (save.champ.wins + 1) * 7919 + save.champ.opp.idx * 104729, 300, (w) => { champWin = w; const el = $('winCh'); if (el) el.innerHTML = 'Win chance: ' + pctHtml(w) + '<small>from 300 simulated fights using your exact stats, perks and moves</small>'; });
  }
  function champFight(replay) {
    const c = save.champ; if (!c) return;
    if (!replay || !c.pending || c.pending.simV !== Sim.SIM_VERSION) { c.pending = { seed: freshSeed(), simV: Sim.SIM_VERSION }; persist(); }
    champWinTok++;
    startFight({ champ: true, a: C.buildDef(c), b: C.oppDef(c.opp), arena: c.arena, seed: c.pending.seed });
  }
  function endRun(retired) {
    const c = save.champ; if (!c) return 0;
    const lp = C.lpFor(c.wins, !!retired);
    save.legacy.pts += lp; save.legacy.earned = (save.legacy.earned || 0) + lp;
    save.hall.push({ name: c.name, style: c.style, look: c.look, streak: c.wins, perks: c.perks.length, moves: c.moves.length, earned: c.earned || 0, t: Date.now(), lp, retired: !!retired });
    save.hall.sort((a, b) => b.streak - a.streak || b.t - a.t); save.hall.length = Math.min(save.hall.length, 20);
    save.bestStreak = Math.max(save.bestStreak || 0, c.wins); save.champ = null; persist();
    return lp;
  }
  function champFinish() {
    const c = save.champ, won = match.winner === 0, oppName = match.f[1].def.name;
    c.pending = null;
    $('resRounds').innerHTML = match.roundLog.map((r) => 'Round ' + r.round + ': ' + esc(match.f[r.winner].def.name) + (r.how === 'ko' ? ' by K.O.' : ' on time') + (r.flawless ? ' ★ Flawless' : '')).join('<br>');
    const mEl = $('resMoney');
    if (won) {
      const pay = Math.round(C.coinsFor(c.wins) * (c.coinMul || 1)); c.wins++; c.earned = (c.earned || 0) + pay; c.pts += 3;
      c.perkOffer = C.perkOffer(c, Math.random, lgOpts({ rare: !!c.rareNext })); c.rareOffer = !!c.rareNext; if (!c.perkOffer.length) c.perkOffer = null;
      c.rareNext = false; c.hidden = false; c.twist = null; c.coinMul = 1;
      if (c.wins % 3 === 0) c.moveOffer = C.moveOffer(c, Math.random);
      c.paths = C.genPaths(c, Math.random); c.opp = null;
      save.bestStreak = Math.max(save.bestStreak || 0, c.wins);
      setCoins(save.coins + pay, true);
      window.__BB_lastPay = pay;
      $('resTitle').textContent = c.name + ' wins!'; mEl.textContent = '+' + pay + ' coins! 🔥 ' + c.wins + ' streak'; mEl.className = 'res-money win';
      $('nextBtn').textContent = 'Level up!';
    } else {
      const streak = c.wins, lp = endRun(false);
      $('resTitle').textContent = oppName + ' wins!'; mEl.textContent = 'Run over! Streak ' + streak + ' · +' + lp + ' Legacy pts'; mEl.className = 'res-money lose';
      $('nextBtn').textContent = 'Hall of Champions';
    }
    persist();
    $('resBal').textContent = 'Balance: ' + save.coins + ' coins';
    window.__BB_last = { champ: true, winner: match.winner, coinsAfter: save.coins, roundLog: match.roundLog };
    $('resultModal').classList.add('show');
  }
  function renderLegacy(el) {
    $('champHead').textContent = '⭐ Legacy';
    const lg = save.legacy;
    el.innerHTML = '<div class="beststreak">Legacy points: <b id="lgPts">' + lg.pts + '</b></div><div class="cnote center">Earned when a run ends: 3 per win, +5 for every 5 wins, a bit extra for retiring.</div>' +
      C.LEGACY.map((u) => { const own = !!lg.own[u.k], need = u.need && !lg.own[u.need]; return '<div class="lgrow' + (own ? ' own' : '') + '"><div class="tx"><b>' + u.n + '</b>' + (need ? '<span>Unlock the previous tier first</span>' : '') + '</div>' +
        (own ? '<span class="lgown">✓ Owned</span>' : '<button class="shopbtn buy" data-lg="' + u.k + '"' + (need || lg.pts < u.cost ? ' disabled' : '') + '>⭐ ' + u.cost + '</button>') + '</div>'; }).join('') +
      '<button class="bigbtn" data-nav="' + (save.champ ? 'hub' : 'create') + '">' + (save.champ ? 'Back to my run' : 'Create a champion') + '</button>';
    el.querySelectorAll('[data-lg]').forEach((b) => { b.onclick = () => { const u = C.LEGACY.find((x) => x.k === b.dataset.lg); if (lg.pts < u.cost || lg.own[u.k] || (u.need && !lg.own[u.need])) return; lg.pts -= u.cost; lg.own[u.k] = true; persist(); keepScroll(() => renderLegacy(el)); }; });
    bindNav(el);
  }
  function renderHall(el) {
    $('champHead').textContent = '🏛 Hall of Champs';
    el.innerHTML = '<div class="beststreak">Best streak: <b>' + (save.bestStreak || 0) + '</b> · ⭐ ' + save.legacy.pts + '</div>' +
      (save.hall.length ? save.hall.map((h, i) => '<div class="hallrow"><span class="rank">' + (i + 1) + '</span><canvas data-hall="' + i + '" width="120" height="132"></canvas><div class="tx"><b>' + esc(h.name) + (h.retired ? ' <small>🏳 retired</small>' : '') + '</b><span>' + C.STYLES.find((s) => s.k === h.style).n + ' · ' + h.perks + (h.perks === 1 ? ' perk · ' : ' perks · ') + h.moves + (h.moves === 1 ? ' move · ' : ' moves · ') + h.earned + ' coins</span><span>' + new Date(h.t).toLocaleDateString('en-GB') + (h.lp !== undefined ? ' · ⭐ ' + h.lp : '') + '</span></div><div class="hstreak">🔥' + h.streak + '</div></div>').join('') : '<div class="cnote center">No champions yet. Build one!</div>') +
      '<button class="bigbtn" data-nav="' + (save.champ ? 'hub' : 'create') + '">' + (save.champ ? 'Back to my run' : 'NEW CHAMPION') + '</button><button class="smallbtn wide" data-nav="legacy">⭐ Legacy unlocks</button>' +
      (save.champ ? '<button class="retirebtn" id="hRetire">🏳 Retire Champion</button>' : '');
    bindNav(el); if ($('hRetire')) $('hRetire').onclick = () => confirmRetire();
    el.querySelectorAll('[data-hall]').forEach((cv) => { const h = save.hall[+cv.dataset.hall], g = cv.getContext('2d'); Art.drawFighter(g, { look: C.lookOf(h) }, Art.POSES.idle, 60, 126, 0.56, 1, { time: 0 }); });
  }
  const chPose = {};
  function drawChampCanvases(time) {
    const cv = $('champCv');
    if (cv) {
      const d = champView === 'create' ? { look: C.lookOf(draft) } : save.champ ? { look: C.lookOf(save.champ) } : null;
      if (d) { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); chPose.a = Art.smoothPose(chPose.a, Art.targetPose({ state: 'idle', side: 0, walked: 0 }, time, 0, null), 1 / 60); Art.drawFighter(g, d, chPose.a, cv.width / 2, cv.height - 14, cv.width / 270, 1, { shadowY: cv.height - 14, time }); }
    }
    const oc = $('oppCv');
    if (oc && save.champ && save.champ.opp) { const g = oc.getContext('2d'), od = defOf(save.champ.opp.idx); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, oc.width, oc.height); chPose.b = Art.smoothPose(chPose.b, Art.targetPose({ state: 'idle', side: 1, walked: 0 }, time, 0, null), 1 / 60); Art.drawFighter(g, od, chPose.b, oc.width / 2, oc.height - 8, 0.62 / (od.look.height || 1), -1, { shadowY: oc.height - 8, time }); }
  }

  // ---------- bet-card portraits ----------
  const cardPose = [null, null];
  function drawCards(time) {
    [$('cardA'), $('cardB')].forEach((el, i) => {
      const c = el.querySelector('canvas'); if (!c) return;
      const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
      const idx = +el.dataset.idx, d = defOf(idx);
      const fake = { state: mu && mu.pick === i ? 'win' : 'idle', side: i, walked: 0 };
      cardPose[i] = Art.smoothPose(cardPose[i], Art.targetPose(fake, time, 0, mu && mu.pick === i ? 'win:' + save.sel.pose : null), 1 / 60);
      const s = 1.0 / ((d.look.height || 1) * 1.02);
      if (d.look.aura) { g.fillStyle = d.look.aura + '55'; g.beginPath(); g.arc(c.width / 2, c.height * 0.5, 100, 0, 7); g.fill(); }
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
  setCoins(save.coins); renderMute();
  newMatchup();
  if (save.bet) {
    const b = save.bet;
    if (b.simV !== Sim.SIM_VERSION) { save.bet = null; setCoins(save.coins + b.stake); showMsg('Bet refunded', 'Brawl Bets was updated mid-fight, so your ' + b.stake + '-coin bet has been refunded.', 'OK'); }
    else { const m = Sim.simulateMatch(b.a, b.b, b.seed), res = settle(b, Sim.recordOf(m)); showMsg('While you were away…', R[m.ids[m.winner]].name + ' won your last fight.<br>' + (res.won ? 'You collected <b>' + res.payout + ' coins</b>!' : 'Your ' + b.stake + ' coin bet was lost.'), 'OK'); }
  } else if (save.champ && save.champ.pending) showMsg('Fight interrupted!', 'Your champion\'s fight was cut short, so it replays from the bell. Same seed, same fight.', 'Ring the bell', () => champFight(true));
  else if (migrateNote) showMsg('Welcome to v0.4!', migrateNote, 'Nice!');
  else checkBroke();
  window.__BB = { renderChampEntry, version: VERSION, save, pool, arenaPool, newMatchup, CAT, C, openChamp, get champView() { return champView; }, get champWin() { return champWin; }, get mu() { return mu; }, get match() { return match; }, get speed() { return speed; } };
  requestAnimationFrame((t) => { lastT = t; frame(t); });
})();
