/* Brawl Bets v0.7 - UI, betting, shop, coins and the fight renderer loop. */
(function () {
  'use strict';
  const VERSION = '0.9.3';
  const Sim = window.BBSim, Art = window.BBArt, C = window.BBChamp, D = window.BBDraft, DU = window.BBDuel;
  const R = Sim.ROSTER;
  const $ = (id) => document.getElementById(id);
  const START_COINS = 100, TOPUP = 100, MC_SIMS = 400, SCOUT_COST = 25, BOSS_CHANCE = 0.1;
  const SAVE_KEY = 'brawlbets.save.v2', OLD_KEY = 'brawlbets.save.v1';
  const TROPHIES = [['Bronze', 500, '#d08a4a'], ['Silver', 1500, '#cfd6e0'], ['Gold', 5000, '#ffd23d'], ['Platinum', 15000, '#9ff0e8'], ['Diamond', 50000, '#8fd8ff'], ['Legend', 100000, '#ff5a8d']];

  // ---------- shop catalogue ----------
  const CAT = [];
  for (let i = Sim.BASE_COUNT; i < Sim.FREE_FROM; i++) CAT.push({ key: 'f:' + R[i].id, tab: 'fighters', name: R[i].name, desc: R[i].title + ' · ' + R[i].style, price: 300, fighter: i });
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
  if (!save.rosterN) { // v0.7: eight fighters were inserted before the boss, so old boss index 16 moves to BOSS_IDX
    const mv = (i) => (i === 16 ? Sim.BOSS_IDX : i);
    (save.history || []).forEach((h) => { h.a = mv(h.a); h.b = mv(h.b); });
    if (save.h2h) { const n = {}; Object.keys(save.h2h).forEach((k) => { const [x, y] = k.split('-').map(Number), a = mv(x), b = mv(y), v = save.h2h[k]; n[Math.min(a, b) + '-' + Math.max(a, b)] = a <= b ? v : [v[1], v[0]]; }); save.h2h = n; }
    if (save.champ && save.champ.opp && save.champ.opp.idx === 16) save.champ.opp.idx = Sim.BOSS_IDX;
    if (save.champ && save.champ.paths) save.champ.paths.forEach((p) => { if (p.opp && p.opp.idx === 16) p.opp.idx = Sim.BOSS_IDX; });
    save.rosterN = R.length; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
  }
  if (save.rosterN && save.rosterN < R.length && save.rosterN >= 25) { // v0.8.3: three fighters inserted before the boss, old boss index 24 moves to BOSS_IDX
    const oldB = save.rosterN - 1, mv = (i) => (i === oldB ? Sim.BOSS_IDX : i);
    (save.history || []).forEach((h) => { h.a = mv(h.a); h.b = mv(h.b); });
    if (save.h2h) { const n = {}; Object.keys(save.h2h).forEach((k) => { const [x, y] = k.split('-').map(Number), a = mv(x), b = mv(y); n[Math.min(a, b) + '-' + Math.max(a, b)] = save.h2h[k]; }); save.h2h = n; }
    const fixC = (c) => { if (!c) return; if (c.opp && c.opp.idx === oldB) c.opp.idx = Sim.BOSS_IDX; if (c.paths) c.paths.forEach((q) => { if (q.opp && q.opp.idx === oldB) q.opp.idx = Sim.BOSS_IDX; }); };
    const fixU = (c) => { if (!c) return; if (c.opp && c.opp.idx === oldB) c.opp.idx = Sim.BOSS_IDX; if (c.rival && c.rival.idx === oldB) c.rival.idx = Sim.BOSS_IDX; };
    fixC(save.champ); (save.champSlots || []).forEach(fixC);
    fixU(save.uf); (save.ufSlots || []).forEach(fixU);
    save.rosterN = R.length; try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
  }
  function syncSlots() { if (save.champSlots) save.champSlots[save.champActive | 0] = save.champ || null; if (save.ufSlots) save.ufSlots[save.ufActive | 0] = save.uf || null; }
  function persist() { syncSlots(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  function setCoins(v, bump) {
    save.coins = Math.max(0, Math.round(v)); save.peak = Math.max(save.peak || 0, save.coins); persist();
    $('coinVal').textContent = save.coins;
    if (bump) { const c = $('coins'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
  }
  const freshSeed = () => { const a = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(a); return a[0]; };
  const defOf = (idx) => Art.outfitDef(R[idx], !!save.sel.outfit[R[idx].id]);

  // ---------- sound (synthesised, no audio files) ----------
  // v0.5: music + SFX come from audio.js (generated in code). Separate toggles, both saved.
  const Au = window.BBAudio;
  if (save.music === undefined) save.music = !save.muted;
  if (save.sfx === undefined) save.sfx = !save.muted;
  const Snd = {
    hit(big) { Au.hit(big); }, block() { Au.block(); }, shot() { Au.shot(); }, ko() { Au.ko(); }, fanfare() { Au.fanfare(); },
    say(text) { if (!save.sfx || !owns('e:announcer')) return; try { const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 0.6; u.volume = 1; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* no speech */ } },
  };
  Au.setMusic(save.music); Au.setSfx(save.sfx);
  document.addEventListener('pointerdown', () => Au.unlock(), { capture: true });
  document.addEventListener('keydown', () => Au.unlock(), { capture: true });
  document.addEventListener('touchend', () => Au.unlock(), { capture: true, passive: true });
  document.addEventListener('click', () => Au.unlock(), { capture: true });
  function renderMute() { $('muteBtn').textContent = save.sfx ? '🔊' : '🔇'; $('musicBtn').textContent = '🎵'; $('musicBtn').classList.toggle('off', !save.music); $('muteBtn').classList.toggle('off', !save.sfx); }
  $('muteBtn').onclick = () => { save.sfx = !save.sfx; save.muted = !save.sfx && !save.music; Au.setSfx(save.sfx); persist(); renderMute(); };
  $('musicBtn').onclick = () => { save.music = !save.music; save.muted = !save.sfx && !save.music; Au.setMusic(save.music); persist(); renderMute(); };

  // ---------- screens + modals ----------
  function show(id) { Au.play(id === 'fightScreen' ? 'fight' : 'menu'); ['betScreen', 'fightScreen', 'shopScreen', 'trophyScreen', 'statsScreen', 'champScreen', 'mpScreen', 'ufScreen'].forEach((s) => $(s).classList.toggle('active', s === id)); }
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
  function pool() { const p = []; for (let i = 0; i < Sim.BOSS_IDX; i++) if (Sim.isFree(i) || owns('f:' + R[i].id)) p.push(i); return p; }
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
    if (mu && mu.fvf) return;
    const tok = ++oddsToken, m = mu, recs = [], t0 = performance.now(), orng = m.oddsSeed ? Sim.makeRng(m.oddsSeed) : null;
    function chunk() {
      if (tok !== oddsToken) return;
      const end = performance.now() + 12;
      while (recs.length < MC_SIMS && performance.now() < end) recs.push(Sim.recordOf(Sim.simulateMatch(m.a, m.b, orng ? (orng() * 4294967296) >>> 0 : freshSeed())));
      if (recs.length < MC_SIMS) { setTimeout(chunk, 0); return; }
      m.odds = Sim.summarise(recs, [R[m.a].name, R[m.b].name]); m.odds.ms = Math.round(performance.now() - t0);
      renderBet();
    }
    setTimeout(chunk, 30);
  }
  // stake: 25% / 50% / all-in of the balance, or a validated custom whole number (1..balance)
  function stakeFor(k, coins) { if (k === 'p25') return Math.max(1, Math.floor(coins * 0.25)); if (k === 'p50') return Math.max(1, Math.floor(coins * 0.5)); if (k === 'all') return coins; return 0; }
  function validCustom(v, coins) { const n = Number(v); if (!String(v).trim() || !Number.isFinite(n)) return 'Enter a number of coins'; if (!Number.isInteger(n)) return 'Whole coins only'; if (n < 1) return 'Bet at least 1 coin'; if (n > coins) return 'You only have ' + coins + ' coins'; return ''; }
  function stakeValue() { if (!mu || !mu.stakeKey || save.coins <= 0) return 0; if (mu.stakeKey === 'custom') return mu.custom && !validCustom(mu.custom, save.coins) ? mu.custom : 0; return Math.min(save.coins, stakeFor(mu.stakeKey, save.coins)); }
  function currentOdds() { if (!mu || !mu.odds || mu.pick < 0) return 0; return mu.odds.bets[mu.type][mu.pick].odds; }
  function renderBet() {
    renderChampEntry();
    if (!mu) return;
    if (mu.fvf) { renderFvf(); return; }
    if (mu.draft) { renderDraft(); return; }
    if (mu.duel) { renderDuel(); return; }
    const ready = !!mu.odds;
    [$('cardA'), $('cardB')].forEach((el, i) => { el.classList.toggle('picked', mu.pick === i); el.querySelector('.oddsVal').textContent = ready ? mu.odds.odds[i].toFixed(2) : '…'; });
    $('pickHint').textContent = !ready ? 'The bookies are crunching ' + MC_SIMS + ' practice fights…' : mu.pick < 0 ? 'Tap a fighter to back them' : 'Backing ' + R[mu.pick === 0 ? mu.a : mu.b].name;
    // bet types
    const bt = $('betTypes'), bonus = owns('e:bonus') && !mp; bt.style.display = bonus ? '' : 'none';
    if (bonus) {
      bt.querySelectorAll('button').forEach((b) => {
        const t = b.dataset.type, bb = ready ? mu.odds.bets[t][Math.max(0, mu.pick)] : null, shown = bb && (mu.pick >= 0 || t === 'time');
        if (shown && !bb.avail && mu.type === t) mu.type = 'win';
        b.disabled = !!(shown && !bb.avail);
        b.classList.toggle('sel', mu.type === t);
        b.innerHTML = Sim.BET_TYPES[t].name + '<small>' + (shown ? (bb.avail ? bb.odds.toFixed(2) : 'n/a') : '–') + '</small>';
      });
    } else mu.type = 'win';
    document.querySelectorAll('#stakes button').forEach((b) => {
      const k = b.dataset.stake; b.disabled = save.coins <= 0;
      if (b.disabled && mu.stakeKey === k) mu.stakeKey = null;
      b.classList.toggle('sel', mu.stakeKey === k);
      b.querySelector('small').textContent = k === 'custom' ? (mu.stakeKey === 'custom' && mu.custom ? mu.custom : '✎') : stakeFor(k, save.coins);
    });
    if (mu.stakeKey === 'custom' && mu.custom && validCustom(mu.custom, save.coins)) mu.custom = 0;
    $('customRow').style.display = mu.stakeKey === 'custom' ? '' : 'none';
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
    if (mp && mp.room) renderRoom();
  }
  document.querySelectorAll('#stakes button').forEach((b) => { b.onclick = () => { if (!mu) return; mu.stakeKey = b.dataset.stake; $('customErr').textContent = ''; renderBet(); if (mu.stakeKey === 'custom') { const i = $('customAmt'); i.value = mu.custom || ''; i.max = save.coins; i.focus(); } }; });
  function applyCustom() { const v = $('customAmt').value, err = validCustom(v, save.coins); $('customErr').textContent = err; mu.custom = err ? 0 : Number(v); renderBet(); if (window.MP) MP.onStake(); }
  $('customOk').onclick = applyCustom;
  $('customAmt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyCustom(); $('customAmt').blur(); } });
  $('customAmt').addEventListener('input', () => { const v = $('customAmt').value; $('customErr').textContent = v ? validCustom(v, save.coins) : ''; });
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
    if (mp && mp.room) return mpLockBet();
    const st = stakeValue(); if (!(mu && mu.odds && mu.pick >= 0 && st > 0 && st <= save.coins)) return;
    const bet = { a: mu.a, b: mu.b, arena: mu.arena, pick: mu.pick, type: mu.type, stake: st, odds: currentOdds(), seed: freshSeed(), coinsBefore: save.coins, simV: Sim.SIM_VERSION, t: Date.now() };
    save.bet = bet; setCoins(save.coins - st);
    startFight(bet);
  };
  $('shopBtn').onclick = () => { renderShop(); show('shopScreen'); };
  $('trophyBtn').onclick = () => { renderTrophies(); show('trophyScreen'); };
  $('statsBtn').onclick = () => { if (owns('e:stats')) { renderStats(); show('statsScreen'); } else { shopTab = 'extras'; renderShop(); show('shopScreen'); } };
  document.querySelectorAll('.backBtn').forEach((b) => { b.onclick = () => { if (!$('champScreen').classList.contains('active')) { show('betScreen'); renderBet(); return; } if ((champView === 'hall' || champView === 'kit' || champView === 'legacy') && save.champ) { openChamp('hub'); return; } if (champView === 'retired') { openChamp('slots'); return; } if (champView !== 'slots') { openChamp('slots'); return; } show('betScreen'); renderBet(); }; });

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
      const unlocked = []; for (let i = 0; i < R.length; i++) if (Sim.isFree(i) || owns(i === Sim.BOSS_IDX ? 'boss' : 'f:' + R[i].id)) unlocked.push(i);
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
  let mpSteps = 0, mpLastCount = -1;
  let match = null, bet = null, speed = 1, acc = 0, lastT = 0, prev = null, disp = [null, null], cam = null, fx = [], shake = { t: 0, amp: 0 }, overT = 0, resolved = false, bubbles = [], markers = [];
  let cssW = 0, cssH = 0, dpr = 1;
  // v0.7.1: auto quality. The fight canvas is drawn at up to 2.5x pixel density; on slower phones painting that many
  // pixels every frame is what drags the frame rate down. If FPS stays under ~45 for about a second, step the
  // resolution down (never below 1x). The chosen level is kept for the session so fights don't flip back and forth.
  const Q_STEPS = [2.5, 2, 1.5, 1.25, 1];
  let qCap = 2.5; try { qCap = +sessionStorage.getItem('bb.qcap') || 2.5; } catch (e) { /* ignore */ }
  let qAvg = 1 / 60, qLowT = 0, qWarm = 0;
  function qualityTick(dt) {
    if (dt <= 0 || dt > 0.25) return;
    qAvg += (dt - qAvg) * 0.08;
    if (qWarm < 1.5) { qWarm += dt; return; }
    if (qAvg > 1 / 45) qLowT += dt; else qLowT = 0;
    if (qLowT > 1) {
      const cur = Math.min(dpr, qCap), nx = Q_STEPS.find((q) => q < cur - 0.01);
      qLowT = 0; qWarm = 0; qAvg = 1 / 60;
      if (nx) { qCap = nx; try { sessionStorage.setItem('bb.qcap', String(qCap)); } catch (e) { /* ignore */ } resize(); }
    }
  }
  function resize() {
    const r = $('stage').getBoundingClientRect(); dpr = Math.min(2.5, window.devicePixelRatio || 1, qCap);
    cssW = Math.max(1, r.width); cssH = Math.max(1, r.height);
    cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
  }
  window.addEventListener('resize', () => { if (match) resize(); });

  // v0.9.1: draw vote after 3 minutes of fight time per bout. ?voteticks=N shortens it for automated tests only.
  const VOTE_TICKS = (() => { const q = parseInt(new URLSearchParams(location.search).get('voteticks') || '', 10); return q >= 60 && q <= 180 * 60 ? q : 180 * 60; })();
  let lastSpecialLog = null;
  function startFight(b) { mpPendSpeed = null; lastSpecialLog = null;
    bet = b; mpSteps = 0; mpLastCount = -1; mpFightSync = b.mp && mp && mp.room ? mp.room.fight : null;
    match = b.draft ? Sim.createDraftMatch(b.draft.sides[0].defs, b.draft.sides[1].defs, b.seed, { extreme: !!b.draft.extreme, voteTicks: VOTE_TICKS }) : b.duel ? Sim.createDuelMatch(b.defs[0], b.defs[1], b.seed, { roundNum: b.duel.round, extreme: !!b.duel.extreme, roundTicks: (b.duel.settings && b.duel.settings.time) || 0 }) : Sim.createMatch(b.defs ? b.defs[0] : b.a, b.defs ? b.defs[1] : b.b, b.seed);
    speed = 1; acc = 0; prev = snap(match); disp = [null, null]; fx = []; bubbles = []; markers = []; overT = 0; resolved = false; cam = null;
    document.body.classList.toggle('draftfight', !!b.draft);
    $('voteBox').classList.remove('show'); $('relicPop').classList.remove('show'); if (!b.draft && !b.duel) $('resultModal').classList.remove('draftres');
    document.body.classList.toggle('draftextreme', !!((b.draft && b.draft.extreme) || (b.duel && b.duel.extreme)));
    if (!b.draft) $('draftReveal').classList.remove('show');
    // v0.9.3: clear leftover signature banners, announcer and shout bubbles so nothing from an earlier fight/series shows in the countdown
    ['spA', 'spB'].forEach((id) => { const el = $(id); el.classList.remove('show'); el.textContent = ''; });
    $('announce').className = 'announce'; $('announce').innerHTML = '';
    updateFF(); show('fightScreen'); resize();
    $('nameA').textContent = match.f[0].def.name; $('nameB').textContent = match.f[1].def.name;
    ['A', 'B'].forEach((L, i) => { const mg = !!match.f[i].def.magic; $('meter' + L).parentElement.classList.toggle('mana', mg); $('mlab' + L).textContent = mg ? 'MANA' : 'SUPER'; });
    if (b.draft) {
      const [sA, sB] = b.draft.sides;
      $('dnickA').textContent = sA.nick; $('dnickB').textContent = sB.nick;
      $('drelicsA').innerHTML = sA.relics.map((id) => '<button type="button" data-relic="' + id + '" data-owner="' + esc(sA.nick) + '" aria-label="' + esc(D.RELIC_MAP[id].name) + '">' + D.RELIC_MAP[id].icon + '</button>').join('');
      $('drelicsB').innerHTML = sB.relics.map((id) => '<button type="button" data-relic="' + id + '" data-owner="' + esc(sB.nick) + '" aria-label="' + esc(D.RELIC_MAP[id].name) + '">' + D.RELIC_MAP[id].icon + '</button>').join('');
      $('dextBadge').textContent = b.draft.extreme ? '⚡ EXTREME' : '';
      const revCol = (sd) => '<div class="drev-col"><b>' + esc(sd.nick) + '</b>' + sd.specs.map((sp, i) => '<div class="drf">' + (i + 1) + '. ' + esc(sp.name) + ' · ' + esc(C.WEAPON[sp.weapon] ? C.WEAPON[sp.weapon].name : sp.styleName) + '</div>').join('') + '<div class="drrel">' + sd.relics.map((id) => '<span title="' + esc(D.RELIC_MAP[id].name) + '">' + D.RELIC_MAP[id].icon + ' ' + esc(D.RELIC_MAP[id].name) + '</span>').join('') + '</div></div>';
      $('draftReveal').innerHTML = '<div class="drev-head">' + (b.draft.extreme ? '⚡ EXTREME TEAMS REVEALED!' : '⚔️ BOTH TEAMS REVEALED!') + '</div><div class="drev-cols">' + revCol(sA) + revCol(sB) + '</div>';
      $('draftReveal').classList.add('show');
      $('slip').innerHTML = '⚔️ <b>Draft Tournament' + (b.draft.extreme ? ' · EXTREME' : '') + '</b> · room ' + b.mp + '<br>' + esc(sA.nick) + ' vs ' + esc(sB.nick) + ' · no coins staked';
      $('feed').innerHTML = ''; lastT = performance.now(); return;
    }
    if (b.duel) { $('slip').innerHTML = '🛠️ <b>Build-a-Brawler Duel' + (b.duel.extreme ? ' · ⚡ EXTREME' : '') + '</b> · R' + b.duel.round + ' (Bo5: ' + b.duel.scores[0] + '–' + b.duel.scores[1] + ')<br>' + esc(b.duel.sides[0].nick) + ' vs ' + esc(b.duel.sides[1].nick) + ' · bragging rights'; $('feed').innerHTML = ''; lastT = performance.now(); return; }
    if (b.fvf) { $('slip').innerHTML = '🥊 <b>Fighter vs Fighter</b> · room ' + b.mp + '<br>' + esc(b.fvf[0].nick) + ' vs ' + esc(b.fvf[1].nick) + ' · bragging rights'; $('feed').innerHTML = ''; lastT = performance.now(); return; }
    if (b.mp) { $('slip').innerHTML = '👥 <b>Room ' + b.mp + '</b><br>' + (b.watch ? 'Just watching' : b.stake + ' on ' + R[b.pick === 0 ? b.a : b.b].name.split(' ')[0] + ' @ ' + b.odds.toFixed(2) + ' → ' + Math.round(b.stake * b.odds)); $('feed').innerHTML = ''; lastT = performance.now(); return; }
    if (b.uf) { $('slip').innerHTML = '🥊 <b>Ultimate Fighter</b> · #' + save.uf.rank + ' vs #' + save.uf.opp.rank + (save.uf.opp.rival ? ' (rival!)' : '') + '<br>Win: +' + U.coinsFor(save.uf, save.uf.opp, true) + ' coins'; $('feed').innerHTML = ''; lastT = performance.now(); return; }
    if (b.champ) { $('slip').innerHTML = '👑 <b>Champion run</b> · fight ' + (save.champ.wins + 1) + '<br>Win: +' + C.coinsFor(save.champ.wins) + ' coins'; $('feed').innerHTML = ''; lastT = performance.now(); return; }
    const backed = R[b.pick === 0 ? b.a : b.b].name;
    $('slip').innerHTML = (b.type === 'time' ? '<b>Goes to time</b>' : 'You backed <b>' + backed + '</b>' + (b.type !== 'win' ? ' · ' + Sim.BET_TYPES[b.type].name : '')) + '<br>' + b.stake + ' coins @ ' + b.odds.toFixed(2) + ' → ' + Math.round(b.stake * b.odds);
    $('feed').innerHTML = '';
    lastT = performance.now();
  }
  function snap(m) { return m.f.map((f) => ({ x: f.x, y: f.y })); }
  function updateFF() { const b = $('ffBtn'); b.textContent = (speed === 1 ? '▶ ' : '▶▶ ') + speed + 'x'; b.className = 'ffbtn' + (speed > 1 ? ' x' + speed : '') + (bet && bet.mp && !isHost() ? ' hostctl' : ''); }
  let mpPendSpeed = null; // host's last requested speed, so quick double taps step 1x -> 2x -> 4x before the server echoes back
  $('ffBtn').onclick = () => { const cur = bet && bet.mp && mpPendSpeed ? mpPendSpeed : speed, nx = cur === 1 ? 2 : cur === 2 ? 4 : 1; if (bet && bet.mp) { if (isHost()) { mpPendSpeed = nx; mpSendSpeed(nx); } return; } speed = nx; updateFF(); };
  // v0.9.3: full fighter name in the fight log ("Leg's Brawler unleashes …", never "Leg's unleashes …")
  const feedName = (n) => String(n || 'Fighter');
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
    if (e.blocked) Snd.block(); else if (e.crit) { Au.crit(); fx.push({ k: 'pow', x: e.x, y: e.y + 46, life: 0.6, max: 0.6, text: 'CRIT!' }); } else Snd.hit(e.big);
    if (e.big && !e.blocked && Math.random() < 0.3) Au.crowd(false);
  }

  function handleEvents() {
    for (const e of match.events) {
      if (e.type === 'round') { Au.bell(); const fin = match.f[0].wins === 1 && match.f[1].wins === 1; announce(fin ? 'FINAL ROUND' : 'ROUND ' + e.round, 'round'); Snd.say(fin ? 'Final round' : 'Round ' + NUM_WORDS[e.round - 1].toLowerCase()); }
      else if (e.type === 'vote') { announce('DRAW VOTE', 'round'); }
      else if (e.type === 'voteEnd') { if (e.outcome === 'draw') { announce('DOUBLE DRAW!<br><small>both fighters out</small>', 'time'); feed('Bout ' + match.draft.bout + ': <b>called a draw</b> — both fighters eliminated.'); } else feed('Vote: <b>fight continues</b>!'); }
      else if (e.type === 'bout') {
        Au.bell();
        $('nameA').textContent = match.f[0].def.name; $('nameB').textContent = match.f[1].def.name;
        ['A', 'B'].forEach((L, i) => { const mg = !!match.f[i].def.magic; $('meter' + L).parentElement.classList.toggle('mana', mg); $('mlab' + L).textContent = mg ? 'MANA' : 'SUPER'; });
        if (e.nextSide !== undefined) { disp[e.nextSide] = null; hudTrail[e.nextSide] = 1; }
        announce('BOUT ' + e.bout, 'round');
        if (e.draw) feed('Next up: <b>' + esc(e.names[0]) + '</b> vs <b>' + esc(e.names[1]) + '</b>!');
        else if (e.bout > 1 && e.winnerSide !== undefined) feed('<b>' + esc(match.f[e.winnerSide].def.name) + '</b> stays in (' + e.stayHp + ' HP) vs <b>' + esc(e.nextName) + '</b>!');
      }
      else if (e.type === 'fight') { announce('FIGHT!', 'fight'); Snd.say('Fight!'); }
      else if (e.type === 'ko' || e.type === 'time' || e.type === 'decision') {
        const wn = match.f[e.winner].def.name;
        if (e.type === 'ko') { announce(e.flawless ? 'FLAWLESS<br>K.O.!' : 'K.O.!', 'ko'); flash('#fff'); shake = { t: 0.35, amp: 7 }; Snd.ko(); Snd.say(e.flawless ? 'Flawless! K.O.!' : 'K.O.!'); if (save.sel.fx === 'confetti') for (let i = 0; i < 60; i++) { const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 7; fx.push({ k: 'conf', x: match.f[1 - e.winner].x, y: 120, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 4, life: 1.4, max: 1.4, col: ['#ff3d6a', '#ffd23d', '#3dfcff', '#7dff9a', '#c98bff'][i % 5] }); } }
        else { announce(e.type === 'time' ? 'TIME!' : 'DECISION!', 'time'); flash('#8fd8ff'); Snd.say(e.type === 'time' ? 'Time!' : 'Judges decision'); }
        feed('Round ' + e.round + ': <b>' + wn + '</b> ' + (e.type === 'ko' ? 'by K.O.' : 'on time'));
        const tt = match.f[e.winner].def.taunts; if (tt) bubbles.push({ side: e.winner, text: tt[Math.floor(Math.random() * tt.length)], life: 2.2 }); else if (save.sel.taunt) bubbles.push({ side: e.winner, text: save.sel.taunt, life: 2.2 });
      }
      else if (e.type === 'special' && match.duel && lastSpecialLog && lastSpecialLog.who === e.who && lastSpecialLog.name === e.name && match.tick - lastSpecialLog.tick < 60) { lastSpecialLog.tick = match.tick; }
      else if (e.type === 'special') { if (match.duel) lastSpecialLog = { who: e.who, name: e.name, tick: match.tick }; const smv = match.f[e.who].move; if (smv && smv.sig) { const cs = smv.cos || {}; Au.ult(); if (cs.flash !== 'none') flash(cs.flash === 'white' ? '#ffffff88' : (smv.colour || match.f[e.who].def.sp.colour) + '88'); shake = { t: 0.3, amp: 5 }; if (cs.shout) bubbles.push({ side: e.who, text: cs.shout + (e.chain ? ' (chain!)' : ''), life: 1.8 }); } spBanner(e.who, e.name); feed(esc(feedName(match.f[e.who].def.name)) + ' unleashes <b>' + esc(e.name) + '</b>!'); }
      else if (e.type === 'hit') { hitFx(e); const hm = match.f[e.who].move; if (hm && hm.cos && !e.blocked) { const cf = hm.cos.flash; if (cf === 'ring') { fx.push({ k: 'ring', x: e.x, y: e.y, life: 0.45, max: 0.45, col: hm.colour, big: true }); fx.push({ k: 'ring', x: e.x, y: e.y, life: 0.3, max: 0.3, col: '#fff' }); } else if (cf === 'white' || cf === 'colour') fx.push({ k: 'ring', x: e.x, y: e.y, life: 0.25, max: 0.25, col: cf === 'white' ? '#fff' : hm.colour, big: true }); } }
      else if (e.type === 'proj') Snd.shot();
      else if (e.type === 'banana') { feed('🍌 ' + esc(match.f[e.who].def.name) + ' tossed a banana peel!'); return; }
    if (e.type === 'slip') { fx.push({ k: 'pow', x: e.x, y: 80, life: 0.7, max: 0.7, text: 'SLIP!' }); Snd.hit(false); feed('🍌 ' + esc(match.f[e.who].def.name) + ' slipped on a banana!'); return; }
    if (e.type === 'clone') { fx.push({ k: 'ring', x: e.x, y: 90, life: 0.3, max: 0.3, col: '#c98bff', big: false }); feed('👥 ' + esc(match.f[e.who].def.name) + ' sent a Clone Double!'); return; }
    if (e.type === 'dodge') { Au.dodge(); fx.push({ k: 'pow', x: e.x, y: 150, life: 0.6, max: 0.6, text: 'MISS!' }); }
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
    if ($('ufScreen').classList.contains('active')) { drawUfCanvases(now / 1000); return; }
    if (!match || !$('fightScreen').classList.contains('active')) return;
    let steps = 0;
    if (bet && bet.mp && mpFightSync) { // multiplayer: follow the shared server clock instead of local time
      const f = mpFightSync, target = mpTargetSteps(f), sp = mpSpeedNow(f);
      if (sp !== speed) { speed = sp; updateFF(); }
      if (target === 0) { const left = Math.ceil((f.startAt - srvNow()) / 1000); if (left !== mpLastCount && left > 0) { mpLastCount = left; announce('STARTS IN ' + left, 'round'); } } else if (bet && bet.draft) { $('draftReveal').classList.remove('show'); }
      if (target - mpSteps > 180) { while (mpSteps < target - 2 && match.phase !== 'over' && !votePaused()) { Sim.step(match); mpSteps++; match.events.length = 0; } prev = snap(match); }
      while (mpSteps < target && steps < 60 && match.phase !== 'over' && !votePaused()) { prev = snap(match); Sim.step(match); mpSteps++; steps++; handleEvents(); }
      if (bet && bet.draft) voteSync();
      acc = 1;
    }
    else acc += dt * 60 * speed;
    while (!(bet && bet.mp) && acc >= 1 && steps < 40) {
      if (match.phase === 'over') { acc = 0; break; }
      prev = snap(match); Sim.step(match); acc -= 1; steps++;
      handleEvents();
    }
    if (match.phase === 'over') { overT += dt; if (overT > 1.8 && !resolved) finishFight(); }
    const alpha = match.phase === 'over' ? 1 : Math.min(1, acc);
    qualityTick(dt);
    render(dt, alpha, now / 1000);
    updateHud();
  }

  // v0.7: one distinct look per Legendary perk. Time-driven only (no randomness), so nothing flickers between frames.
  function drawLegend(f, sx, sy, gy, s, t, back) {
    const pk = f.pk, cy = sy - 105 * s, T = Math.PI * 2; if (f.alpha === 0) return;
    ctx.save();
    if (back) {
      if (pk.colossus) { for (let k = 0; k < 2; k++) { const ph = (t * 0.6 + k * 0.5) % 1; ctx.globalAlpha = 0.55 * (1 - ph); ctx.strokeStyle = '#a58b62'; ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.ellipse(sx, gy, (50 + ph * 70) * s, (9 + ph * 12) * s, 0, 0, T); ctx.stroke(); }
        ctx.globalAlpha = 0.35; ctx.fillStyle = '#3b2a17'; ctx.beginPath(); ctx.ellipse(sx, gy + 2, 72 * s, 13 * s, 0, 0, T); ctx.fill(); }
      if (pk.phoenix) { for (let k = 0; k < 7; k++) { const ph = (t * 1.3 + k / 7) % 1, x = sx + Math.sin(k * 2.3 + t * 2) * 34 * s, y = sy - ph * 190 * s; ctx.globalAlpha = 0.7 * (1 - ph); ctx.fillStyle = ph < 0.4 ? '#ffe14d' : '#ff6a1a'; ctx.beginPath(); ctx.moveTo(x, y - 22 * s * (1 - ph)); ctx.quadraticCurveTo(x + 11 * s, y, x, y + 10 * s); ctx.quadraticCurveTo(x - 11 * s, y, x, y - 22 * s * (1 - ph)); ctx.fill(); }
        const g = ctx.createRadialGradient(sx, cy, 8, sx, cy, 120 * s); g.addColorStop(0, 'rgba(255,120,30,0.35)'); g.addColorStop(1, 'rgba(255,60,0,0)'); ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 6); ctx.fillStyle = g; ctx.fillRect(sx - 130 * s, cy - 130 * s, 260 * s, 260 * s); }
    } else {
      if (pk.doubleSpecial) { for (let k = 0; k < 2; k++) { const a = t * 3 + k * Math.PI, x = sx + Math.cos(a) * 58 * s, y = cy - 20 * s + Math.sin(a) * 16 * s; const g = ctx.createRadialGradient(x, y, 1, x, y, 14 * s); g.addColorStop(0, '#fff'); g.addColorStop(0.4, k ? '#ff4fd8' : '#4fd8ff'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = 0.95; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 14 * s, 0, T); ctx.fill(); } }
      if (pk.chain) { const st = Math.floor(t * 8); ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 2.2 * s; ctx.globalAlpha = 0.85;
        for (let k = 0; k < 2; k++) { const a0 = st * 1.7 + k * 3.1; let x = sx + Math.cos(a0) * 40 * s, y = cy + Math.sin(a0) * 70 * s; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 1; j <= 4; j++) { x += Math.sin(st * 3.3 + j * 5 + k) * 16 * s; y += 13 * s * (k ? 1 : -1); ctx.lineTo(x, y); } ctx.globalAlpha = 0.3; ctx.strokeStyle = '#4fc3ff'; ctx.lineWidth = 7 * s; ctx.stroke(); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#eaf8ff'; ctx.lineWidth = 2.2 * s; ctx.stroke(); } }
      if (pk.glassCannon) { ctx.strokeStyle = '#d6f6ff'; ctx.lineWidth = 1.6 * s; ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 5);
        [[-18, -40, -8, -70, -20, -95], [14, -60, 24, -85, 10, -110], [-4, -120, 8, -140, -6, -160]].forEach((c) => { ctx.beginPath(); ctx.moveTo(sx + c[0] * s, sy + c[1] * s); ctx.lineTo(sx + c[2] * s, sy + c[3] * s); ctx.lineTo(sx + c[4] * s, sy + c[5] * s); const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * 0.35; ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 5 * s; ctx.stroke(); ctx.globalAlpha = a0; ctx.strokeStyle = '#eafcff'; ctx.lineWidth = 1.6 * s; ctx.stroke(); }); }
      if (pk.revive) { const used = f.revUsed, y = sy - 205 * s; ctx.globalAlpha = used ? 0.95 : 0.6; ctx.strokeStyle = used ? '#fff3a0' : '#ffd84a'; ctx.lineWidth = 3.5 * s; ctx.beginPath(); ctx.ellipse(sx, y + Math.sin(t * 3) * 3 * s, 24 * s, 7 * s, 0, 0, T); const ha = ctx.globalAlpha; ctx.globalAlpha = ha * 0.35; ctx.lineWidth = (used ? 10 : 8) * s; ctx.stroke(); ctx.globalAlpha = ha; ctx.lineWidth = 3.5 * s; ctx.stroke();
        if (used) { ctx.fillStyle = 'rgba(255,248,210,0.45)'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx + d * 12 * s, cy - 30 * s); ctx.quadraticCurveTo(sx + d * (70 + Math.sin(t * 4) * 8) * s, cy - 90 * s, sx + d * 85 * s, cy - 20 * s); ctx.quadraticCurveTo(sx + d * 50 * s, cy - 20 * s, sx + d * 12 * s, cy); ctx.fill(); } } }
    }
    ctx.restore();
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
    const winTagOf = (f) => 'win:' + (f.def.winPose || save.sel.pose || 'win');
    for (const i of order) {
      const f = match.f[i], d = f.idx >= 0 ? defOf(f.idx) : f.def;
      let mo = null; if (match.phase === 'over') mo = match.winner === i ? winTagOf(f) : 'lose'; else if (over && lastW === i) mo = winTagOf(f);
      const tgt = Art.targetPose(f, time, Math.min(1, acc), mo);
      disp[i] = Art.smoothPose(disp[i], tgt, dt * Math.min(speed, 3));
      const [sx, sy] = toS(pos[i].x, pos[i].y);
      if (d.look.aura) { const g = ctx.createRadialGradient(sx, sy - 100 * scale, 10, sx, sy - 100 * scale, 130 * scale); g.addColorStop(0, d.look.aura + '88'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 3); ctx.beginPath(); ctx.arc(sx, sy - 100 * scale, 130 * scale, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      if (d.extreme && f.alpha > 0.2) {
        ctx.save();
        for (let k = 0; k < 2; k++) {
          const ph = (time * 1.4 + k * 0.5) % 1;
          ctx.globalAlpha = 0.55 * (1 - ph);
          ctx.strokeStyle = k === 0 ? '#ffd23d' : '#ff3d8b';
          ctx.lineWidth = 3.5 * scale;
          ctx.beginPath();
          ctx.ellipse(sx, groundY, (36 + ph * 62) * scale, (7 + ph * 11) * scale, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (f.pk) drawLegend(f, sx, sy, groundY, scale, time, true);
      Art.drawFighter(ctx, d, disp[i], sx, sy, scale, f.face, { alpha: f.alpha, shadowY: groundY, time, fs: f });
      if (f.pk) drawLegend(f, sx, sy, groundY, scale, time, false);
      drawSpecialFx(f, pos[i], pos[1 - i], toS, scale, time);
      if (f.state === 'attack' && f.move && f.move.sig && !(f.move.cos && f.move.cos.trail === 'none') && Math.random() < Math.min(1, dt * 60 * 0.8)) sigParticles(f.move, pos[i].x, f.move.colour || f.def.sp.colour);
    }
    if (match.hazards && match.hazards.length) {
      for (const hz of match.hazards) {
        const [hx, hy] = toS(hz.x, 8);
        ctx.save(); ctx.translate(hx, hy);
        ctx.fillStyle = '#ffe03d'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = Math.max(2, 2.5 * scale);
        ctx.beginPath(); ctx.arc(0, 0, 12 * scale, Math.PI * 0.1, Math.PI * 0.9, true); ctx.lineTo(-14 * scale, 6 * scale); ctx.quadraticCurveTo(0, -2 * scale, 14 * scale, 6 * scale); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#5c3c10'; ctx.fillRect(-2 * scale, -13 * scale, 4 * scale, 4 * scale);
        ctx.restore();
      }
    }
    if (match.clones && match.clones.length) {
      for (const cl of match.clones) {
        const [cx, cy] = toS(cl.x, 12);
        ctx.save(); ctx.translate(cx, cy); ctx.globalAlpha = 0.78;
        ctx.fillStyle = cl.col || '#c98bff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, 2 * scale);
        ctx.beginPath(); ctx.arc(0, -48 * scale, 14 * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-13 * scale, -34 * scale, 26 * scale, 34 * scale, 8 * scale) : ctx.rect(-13 * scale, -34 * scale, 26 * scale, 34 * scale); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
    for (const p of match.projectiles) drawProj(p, toS, scale, time);
    drawFx(dt * speed, toS, scale);
    // taunt bubbles
    bubbles = bubbles.filter((b) => (b.life -= dt) > 0);
    for (const b of bubbles) { const [bx, by] = toS(pos[b.side].x, 230); ctx.font = '800 ' + Math.round(15) + 'px Trebuchet MS'; const w = ctx.measureText(b.text).width + 18; ctx.globalAlpha = Math.min(1, b.life * 3); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; const x0 = Math.max(4, Math.min(W - w - 4, bx - w / 2)); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, by - 26, w, 28, 10) : ctx.rect(x0, by - 26, w, 28); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#16121f'; ctx.textAlign = 'center'; ctx.fillText(b.text, x0 + w / 2, by - 7); ctx.globalAlpha = 1; }
    ctx.restore();
    window.__BB_frame = { camX: cam.x, vw: cam.vw, sx: pos.map((q) => toS(q.x, q.y)[0]), shaking: shake.t > 0, phase: match.phase, scale, groundY, H: Hh };
  }

  function sigParticles(mv, x, col) {
    const el = mv.sig, n = 3, tr = mv.cos && mv.cos.trail;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 50;
      if (tr === 'stars') { fx.push({ k: 'star', x: x + Math.cos(a) * r, y: 70 + Math.random() * 110, vx: Math.cos(a) * 1.5, vy: 1 + Math.random(), life: 0.6, max: 0.6, col: i ? col : '#fff' }); continue; }
      if (tr === 'smoke') { fx.push({ k: 'smoke', x: x + Math.cos(a) * r, y: 50 + Math.random() * 120, vx: Math.cos(a) * 0.8, vy: 0.8, life: 0.7, max: 0.7, r: 13 }); continue; }
      if (el === 'fire') fx.push({ k: 'flame', x: x + Math.cos(a) * r, y: 60 + Math.random() * 120, vx: (Math.random() - 0.5), vy: 2 + Math.random() * 2, life: 0.5, max: 0.5, r: 8 });
      else if (el === 'shadow') fx.push({ k: 'smoke', x: x + Math.cos(a) * r, y: 60 + Math.random() * 120, vx: Math.cos(a), vy: 0.6, life: 0.6, max: 0.6, r: 12 });
      else fx.push({ k: 'spark', x: x + Math.cos(a) * r, y: 100 + Math.sin(a) * r, vx: Math.cos(a) * (el === 'wind' ? 6 : 2), vy: Math.sin(a) * 2 + (el === 'ice' ? -1 : 1), life: 0.4, max: 0.4, col: el === 'lightning' ? (Math.random() < 0.5 ? '#fff' : col) : col });
    }
  }
  function drawProj(p, toS, scale, time) {
    const [sx, sy] = toS(p.x, p.y), col = (p.mv && p.mv.sig && p.mv.colour) || match.f[p.owner].def.sp.colour, d = p.dir, s = scale, k = p.kind;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(d, 1); ctx.lineCap = 'round';
    const glow = (r, c) => { const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r); g.addColorStop(0, '#fff'); g.addColorStop(0.4, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); };
    if (k === 'sig') { // signature beam: a long glowing comet in the element colour
      const L = 120 * s, g2 = ctx.createLinearGradient(-L, 0, 0, 0); g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, col); ctx.fillStyle = g2; ctx.globalAlpha = 0.75;
      ctx.beginPath(); ctx.moveTo(-L, -6 * s); ctx.lineTo(0, -26 * s); ctx.lineTo(0, 26 * s); ctx.lineTo(-L, 6 * s); ctx.fill(); ctx.globalAlpha = 1;
      glow((34 + Math.sin(time * 30) * 4) * s, col); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 11 * s, 0, Math.PI * 2); ctx.fill(); ctx.restore(); return;
    }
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
    else if (k === 'bomb') { ctx.rotate(time * 6 * d); ctx.fillStyle = '#2b2b3a'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 13 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(-4 * s, -5 * s, 4 * s, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#c8a060'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -13 * s); ctx.quadraticCurveTo(8 * s, -20 * s, 4 * s, -26 * s); ctx.stroke(); ctx.fillStyle = (Math.floor(time * 20) % 2) ? '#fff36b' : '#ff7a1a'; ctx.beginPath(); ctx.arc(4 * s, -27 * s, 4 * s, 0, Math.PI * 2); ctx.fill(); }
    else if (k === 'rocket') { ctx.fillStyle = 'rgba(255,160,60,0.7)'; ctx.beginPath(); ctx.moveTo(-16 * s, -6 * s); ctx.lineTo(-40 * s - Math.sin(time * 40) * 8 * s, 0); ctx.lineTo(-16 * s, 6 * s); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#7a8a3a'; ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; ctx.fillRect(-18 * s, -7 * s, 32 * s, 14 * s); ctx.strokeRect(-18 * s, -7 * s, 32 * s, 14 * s); ctx.fillStyle = '#d93030'; ctx.beginPath(); ctx.moveTo(14 * s, -7 * s); ctx.lineTo(26 * s, 0); ctx.lineTo(14 * s, 7 * s); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (k === 'chair') { ctx.rotate(time * 10); ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; ctx.fillStyle = '#2a2a33'; ctx.beginPath(); ctx.arc(-4 * s, 4 * s, 18 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#b9c3d6'; ctx.lineWidth = 2; for (let q = 0; q < 6; q++) { const a = q * Math.PI / 3; ctx.beginPath(); ctx.moveTo(-4 * s, 4 * s); ctx.lineTo(-4 * s + Math.cos(a) * 15 * s, 4 * s + Math.sin(a) * 15 * s); ctx.stroke(); } ctx.strokeStyle = '#16121f'; ctx.lineWidth = 3; ctx.fillStyle = '#c0392b'; ctx.fillRect(-16 * s, -18 * s, 26 * s, 12 * s); ctx.strokeRect(-16 * s, -18 * s, 26 * s, 12 * s); ctx.fillStyle = '#8e2a22'; ctx.fillRect(-20 * s, -32 * s, 6 * s, 26 * s); ctx.strokeRect(-20 * s, -32 * s, 6 * s, 26 * s); }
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
      else if (p.k === 'star') { const r = 9 * scale * (0.6 + a * 0.6); ctx.fillStyle = p.col; ctx.beginPath(); for (let j = 0; j < 8; j++) { const q = j * Math.PI / 4, rr = j % 2 ? r * 0.35 : r; ctx.lineTo(sx + Math.cos(q) * rr, sy + Math.sin(q) * rr); } ctx.closePath(); ctx.fill(); }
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
  const hudLast = {};
  function updateHud() {
    match.f.forEach((f, i) => {
      const pct = Math.max(0, f.hp) / f.maxHp;
      hudTrail[i] = Math.max(pct, hudTrail[i] - 0.006 * speed);
      if (match.phase === 'intro') hudTrail[i] = pct;
      const L = i === 0 ? 'A' : 'B';
      const hw = (pct * 100).toFixed(1) + '%', tw = (hudTrail[i] * 100).toFixed(1) + '%', mw = f.meter.toFixed(0) + '%', full = f.meter >= 100;
      if (hudLast['h' + L] !== hw) { hudLast['h' + L] = hw; $('hp' + L).style.width = hw; }
      if (hudLast['t' + L] !== tw) { hudLast['t' + L] = tw; $('trail' + L).style.width = tw; }
      if (hudLast['m' + L] !== mw) { hudLast['m' + L] = mw; $('meter' + L).style.width = mw; }
      if (hudLast['f' + L] !== full) { hudLast['f' + L] = full; $('meter' + L).parentElement.classList.toggle('full', full); }
      if (hudLast['p' + L] !== f.wins) { hudLast['p' + L] = f.wins; $('pips' + L).innerHTML = '<i class="' + (f.wins >= 1 ? 'on' : '') + '"></i><i class="' + (f.wins >= 2 ? 'on' : '') + '"></i>'; }
    });
    const tEl = $('timer');
    if (match.draft || (match.duel && !isFinite(match.duel.roundTicks))) { if (hudLast.timerOff !== 1) { hudLast.timerOff = 1; tEl.textContent = '∞'; tEl.classList.remove('low'); tEl.classList.add('notimer'); tEl.title = 'No time limit'; } }
    else { if (hudLast.timerOff) { hudLast.timerOff = 0; tEl.classList.remove('notimer'); } const rTicks = match.duel ? match.duel.roundTicks : Sim.ROUND_TICKS; const left = Math.max(0, Math.ceil((rTicks - match.clock) / 60)); tEl.textContent = left; tEl.classList.toggle('low', left <= 5); }
    if (match.draft) {
      const dr = match.draft;
      const bTxt = 'BOUT ' + dr.bout;
      if (hudLast.dbout !== bTxt) { hudLast.dbout = bTxt; $('dbout').textContent = bTxt; }
      ['A', 'B'].forEach((L, i) => {
        const f = match.f[i], hpTxt = Math.ceil(Math.max(0, f.hp)) + '/' + Math.round(f.maxHp);
        if (hudLast['dhp' + L] !== hpTxt) { hudLast['dhp' + L] = hpTxt; $('dhp' + L).textContent = hpTxt; }
        const cur = dr.idx[i], tot = dr.teams[i].length, key = cur + '/' + tot;
        if (hudLast['dpip' + L] !== key) {
          hudLast['dpip' + L] = key;
          let h = '';
          for (let q = 0; q < tot; q++) h += '<i class="dpip ' + (q < cur ? 'ko' : q === cur ? 'act' : '') + '">' + (q < cur ? '×' : q === cur ? '⚔' : (q + 1)) + '</i>';
          $('dpips' + L).innerHTML = h;
        }
      });
    }
  }

  function settle(b, rec) {
    const type = b.type || 'win', won = Sim.betWins(type, b.pick, rec), payout = won ? Math.round(b.stake * b.odds) : 0;
    save.stats.fights++; if (won) { save.stats.won++; save.stats.best = Math.max(save.stats.best, payout - b.stake); } else save.stats.lost++;
    save.history.unshift({ a: b.a, b: b.b, pick: b.pick, type, stake: b.stake, odds: b.odds, won, payout, winner: rec.w, t: Date.now() }); save.history.length = Math.min(save.history.length, 50);
    const wi = rec.w === 0 ? b.a : b.b, li = rec.w === 0 ? b.b : b.a;
    (save.records[R[wi].id] = save.records[R[wi].id] || [0, 0])[0]++; (save.records[R[li].id] = save.records[R[li].id] || [0, 0])[1]++;
    const key = b.a < b.b ? b.a + '-' + b.b : b.b + '-' + b.a, h = (save.h2h[key] = save.h2h[key] || [0, 0]); h[wi === Math.min(b.a, b.b) ? 0 : 1]++;
    save.bet = null; setCoins(save.coins + payout, won); if (won) Au.coins(payout); else setTimeout(() => Au.lose(), 300);
    return { won, payout };
  }

  function finishFight() {
    resolved = true;
    if (bet.champ) return champFinish();
    if (bet.uf) return ufFinish();
    if (bet.mp) return mpFinish(bet.draft ? { w: match.winner } : Sim.recordOf(match));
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
    if (bet && bet.uf) { match = null; bet = null; openUf(save.uf ? 'career' : 'create'); return; }
    if (bet && bet.draft) { draftResultDismiss(); return; }
    if (bet && bet.duel) { duelResultDismiss(); return; }
    if (bet && bet.mp) { if (isHost()) hostPickMatchup(false); else $('resultModal').classList.add('show'); return; }
    match = null; show('betScreen');
    newMatchup(); checkBroke();
  };


  // ---------- v0.5 Stats info (numbers come straight from the sim's constants) ----------
  function statsInfoHtml() {
    const K = Sim.K, pct = (x) => +(x * 100).toFixed(1) + '%', walk5 = K.walkBase + 5 * K.walkPer, caps = C.CAPS;
    const row = (icon, name, col, plain, effects) => '<div class="si"><div class="sih" style="color:' + col + '">' + icon + ' ' + name + '</div><p>' + plain + '</p><ul>' + effects.map((e) => '<li>' + e + '</li>').join('') + '</ul></div>';
    return '<p class="silead">What one extra point really does. These are the exact numbers the fight engine uses.</p>' +
      row('💥', 'Power', '#ff5a5a', 'How hard every hit lands.', ['<b>+1 Power = +' + pct(K.powPer) + ' damage</b> (damage ×' + K.powBase + ' + ' + K.powPer + ' per point; Power 5 = ×1.00)', 'Cap: ' + caps.power]) +
      row('⚡', 'Speed', '#3dfcff', 'Moving, attacking and reacting faster.', ['<b>+1 Speed = attacks start and recover ' + pct(K.framePer) + ' faster</b> (of their base frames)', '+' + K.walkPer + ' walk speed (about +' + pct(K.walkPer / walk5) + ' at Speed 5)', '+' + pct(K.jumpPer) + ' chance to jump over projectiles', 'Agility (Speed ' + (K.agiFrom + 1) + '–' + K.agiTo + '): +' + pct(K.dodgePer) + ' lucky-dodge chance, +' + pct(K.critPer) + ' crit chance, crits ×' + K.critMulPer + ' bigger', 'Cap: ' + caps.speed]) +
      row('🛡', 'Defence', '#7dff9a', 'Taking less damage and blocking more.', ['<b>+1 Defence = −' + pct(K.defPer) + ' damage taken</b> (×' + K.defBase + ' − ' + K.defPer + ' per point; Defence 5 = ×1.00)', '+' + pct(K.blockPer) + ' chance to block an attack you see coming, +' + pct(K.pBlockPer) + ' vs projectiles', 'Blocked hits only do ' + pct(K.blockTaken) + ' damage', 'Cap: ' + caps.defence]) +
      row('❤️', 'HP', '#ffd23d', 'How much punishment you can take.', ['<b>+1 HP = +' + K.hpPer + ' max health</b> (' + K.hpBase + ' + ' + K.hpPer + ' per point; HP 5 = ' + (K.hpBase + 5 * K.hpPer) + ')', 'Cap: ' + caps.hp]) +
      row('✨', 'Special', '#c98bff', 'Your special moves and super bar.', ['<b>+1 Special = +' + pct(K.spPer) + ' special-move damage</b> (×' + K.spBase + ' + ' + K.spPer + ' per point)', 'Super/mana bar fills +' + pct(K.meterPer) + ' faster when you land hits', 'Cap: ' + caps.special]) +
      row('🔮', 'Mana', '#8fd8ff', 'Magic styles (✨) use a mana bar instead of a super bar.', ['Fills on its own: +' + K.mana + ' per tick (about ' + (K.mana * 60).toFixed(1) + '% a second), plus from landing hits', 'When it hits 100%, they cast their big spell (or signature move)']) +
      row('🎲', 'Crits & lucky dodges', '#ffd23d', 'Rare swings in every fight. Nothing is ever fixed.', ['Base crit chance ' + pct(K.critBase) + ', hitting ×' + K.critMul, 'Base lucky-dodge chance ' + pct(K.dodgeBase), 'Fast fighters (Speed above ' + K.agiFrom + ') get a little more of both']) +
      row('🃏', 'Perks', '#3d8bff', 'Pick 1 of 3 after each Champion win.', ['Common 70% · Rare 25% · Legendary 5%', 'Tough paths guarantee Rare or better next']) +
      row('🌟', 'Signature Forge', '#ff9a2a', 'Up to 3 signature moves in Champion Mode. The first at 10 wins, then a forge every 15 wins.', ['<b>Triggers</b>: each slot has its own, Full bar (your super, replaces the old special), Low HP (once a round) or a 5-hit combo. One of each', '<b>Power points</b>: ' + C.BUDGET + ' per move, max ' + C.PP_MAX + ' in one: ' + C.FORGE.pp.map((p) => p[1] + ' (' + p[2] + ')').join(', '), '<b>Shapes</b>: ' + C.FORGE.shapes.map((p) => p[1] + ' (' + p[2] + ')').join(', '), '<b>Riders</b> (1 free, a 2nd costs ' + C.RIDER2 + ' points): ' + C.FORGE.riders.map((p) => p[1] + ' (' + p[2] + ')').join(', '), '<b>Combo chains</b> (2+ signatures): after a move lands, another signature follows at 50% damage, once per use', '<b>Mastery</b>: 1 XP per use, a level every 4 XP. At Lv 3 and Lv 5 pick ' + C.FORGE.ups.map((p) => p[1] + ' (' + p[2] + ')').join(', '), '<b>Forge</b>: every 15 wins create a new one (if a slot is free) or reforge one. Reforging keeps mastery and can add a second element. Pairs: ' + Object.keys(C.FORGE.pairs).map((k) => k.replace('+', ' + ') + ' = ' + C.FORGE.pairs[k][0] + ' (' + C.FORGE.pairs[k][1] + ')').join(', '), 'Combo moves hit at 70%, and opponents get a little tougher (+3% per extra signature, +1.5% per mastery pick) so fights stay close', 'Cosmetics: colour, trail, impact flash and a battle shout (18 letters, letters and basic punctuation only)']) +
      row('🥊', 'Ultimate Fighter: brain', '#ff9a2a', 'Your sliders and battle plan really drive the fight AI.', ['<b>Aggressive slider</b>: aggression 0.25 (all the way defensive) to 1.05 (all the way aggressive). Roster fighters sit between 0.5 and 0.75', '<b>Close ↔ Far</b>: far fighters back off and wait; ranged styles past 62% fight at range, below 38% they rush in', '<b>Safe ↔ Risky</b>: up to ±8% block chance, risky throws up to 40% more heavies and jump-ins', '<b>Battle plan</b>: rules are checked at every decision. Defensive −0.4 aggression +15% block; Aggressive +0.4; Rush in / Keep away override the Far slider']) +
      row('🐯', 'Stances', '#ff9a2a', 'Speed, guard and damage trade-offs.', Object.values(window.BBUF.STANCES).map((x) => '<b>' + x.icon + ' ' + x.n + '</b>: ' + x.d)) +
      row('🧠', 'Personality & tactics', '#ff9a2a', 'Small quirks, never a fixed result.', Object.values(window.BBUF.PERS).map((x) => '<b>' + x.icon + ' ' + x.n + '</b>: ' + x.quirk).concat(['<b>Pre-fight tactic</b>: the right counter to the foe\'s style gives +3.5% damage and −3% damage taken (+60% for a Tactician). The win chance updates to show it'])) +
      row('🏋', 'Career, camp & wear', '#ff9a2a', 'Real-time training, gentle injuries.', ['The ladder is ' + window.BBUF.RANKS + ' places long. Win: +1 place (rival win +3), a stat point every second win, coins. Lose: +5 coins, drop 1–2 places. Opponent stats are held under a ceiling that rises to 60 per stat at #1', 'Quick session 30 s, 30 coins: +1 stat. Rest day 2 min, free: clears fatigue and injury', 'Training camp, 10 min to 12 h, 25 coins an hour: about +5 stat points per hour (4h = +20, 8h = +40, better gyms earn more). Runs in real time while the app is closed, then you spend the points yourself. Training is how you climb', 'Fatigue: +1 per fight (max 3), each level −1 Speed and −1 Power, fades 1 level per 30 min', 'Injury: 8% after a loss, 3% after a win, −2 to one stat until you rest', 'Caps keep the fight engine stable: Speed ' + window.BBUF.CAPS.speed + ', Defence ' + window.BBUF.CAPS.defence + ', Special ' + window.BBUF.CAPS.special + '. Power and HP grow forever', 'Style evolution at ' + window.BBUF.EVO_AT.join(' and ') + ' wins: pick one of two advanced versions']) +
      row('🏟', 'Gym upgrades', '#ff9a2a', 'One-off coin upgrades for the training camp. Kept for every fighter you make.', window.BBUF.GYM.map((g, i) => '<b>' + g.icon + ' ' + g.n + '</b>' + (g.price ? ' (' + g.price + ' coins)' : ' (free)') + ': quick session ' + g.quickMs / 1000 + ' s for +' + g.quickGain + ', camps earn ×' + g.hourMul + ' points per hour')) +
      row('🗡', 'Champion weapons', '#ffc21a', 'Pick one at the start of a run, win more as drops.', ['Each weapon adds stats, changes your look and brings its own special move (used on a cooldown, on top of your super)', 'Drops: 30% after a win, 50% on Tough paths (Rare or better), guaranteed on a boss (Rare or better). Otherwise Common 70% · Rare 25% · Legendary 5%', 'Rarity scales damage: Rare +25% and Legendary +50% special power over Common, plus +8% / +10% / +12% damage on every normal hit', 'Perks: Common weapons have 1, Rare 2, Legendary 3, each different: Swift (walk speed), Keen edge (crit chance), Leech (lifesteal), Long reach, Armour break (blocked hits hurt more), Stagger (longer hit-stun). Each weapon shows its stats card when you pick, find or carry it', 'Carrying a weapon makes opponents tougher (more for Rare and Legendary) so fights stay close; your first fight stays around 55–75% to win. Bag holds 4'].concat(C.WEAPONS.map((w) => '<b>' + w.name + '</b> <em class="rt r' + w.r + '">' + C.RARITY[w.r][0] + '</em>: ' + C.weaponStatText(w) + ' · ' + w.sp.name + ' · ' + C.weaponInfo(w).perks.map((q) => q[1]).join(', ')))) +
      row('👥', 'Fighter vs Fighter', '#3d8bff', 'Room mode, bragging rights only. No coins change hands.', ['Bring your Ultimate Fighter or Champion. The server rolls one seed only once both are in, and both phones run the same fight', 'Builds are checked on arrival: unknown parts are swapped for defaults and stats are clamped to the mode caps. Fatigue, injuries and tactics are left out', 'Head-to-head record is kept per room and per opponent nickname']);
  }
  function openStatsInfo() { $('infoBody').innerHTML = statsInfoHtml(); $('infoModal').classList.add('show'); $('infoBody').scrollTop = 0; }
  $('infoClose').onclick = () => $('infoModal').classList.remove('show');
  $('betInfoBtn').onclick = openStatsInfo;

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
    renderUfEntry();
    const c = save.champ;
    const cn = (save.champSlots || []).filter(Boolean).length, c1 = c || (save.champSlots || []).find(Boolean);
    $('champBtn').innerHTML = cn ? '👑 Champion slots <small>' + cn + '/5 · ' + esc(c1.name) + (cn > 1 ? ' +' + (cn - 1) + ' more' : '') + ' · tap to pick a fighter</small>' : c ? '👑 Continue ' + esc(c.name) + ' <small>🔥 ' + c.wins + ' win streak · tap to carry on</small>' : '👑 Champion Mode <small>build a fighter, survive the gauntlet</small>';
    $('champRetire').style.display = c && !c.pending ? '' : 'none';
  }
  $('champBtn').onclick = () => openChamp('slots');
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
    const mx = Math.max(20, ...C.STAT_KEYS.map((k) => st[k]));
    return C.STAT_KEYS.map((k, i) => '<div class="cstat"><i style="color:' + STATS[i][2] + '">' + STATS[i][1] + '</i><div class="sb"><div style="width:' + Math.min(100, st[k] / mx * 100) + '%;background:' + STATS[i][2] + '"></div></div><b>' + st[k] + '</b>' +
      (canSub ? '<button class="pm" data-sub="' + k + '"' + (canSub(k) ? '' : ' disabled') + '>−</button>' : '') + (canAdd ? '<button class="pm" data-add="' + k + '"' + (canAdd(k) ? '' : ' disabled') + '>+</button>' : '') + '</div>').join('');
  }
  const perkTag = (p) => '<span class="pt r' + Sim.PERKS[p].r + '">' + Sim.PERKS[p].name + '</span>';
  // v0.8 weapon stats card. cur = the weapon you hold now (for the compare line), opts.btns = extra buttons html, opts.pick = selectable (data-wpn)
  function wCard(w, cur, opts) {
    opts = opts || {}; const W = typeof w === 'string' ? C.WEAPON[w] : w, I = C.weaponInfo(W), mv = C.weaponMove(W);
    const stats = Object.keys(W.st).map((k) => '<span class="wst">+' + W.st[k] + ' ' + k[0].toUpperCase() + k.slice(1) + '</span>').join('');
    const perks = I.perks.map((p) => '<div class="wperk"><i>' + p[0] + '</i><b>' + p[1] + '</b><span>' + p[2] + '</span></div>').join('');
    let cmp = '';
    if (cur && C.WEAPON[cur] && C.WEAPON[cur].id !== W.id) {
      const A = C.WEAPON[cur], J = C.weaponInfo(A), d = (n) => (n > 0 ? '+' : '') + n, bits = ['hit damage ' + d(I.hit - J.hit) + '%', 'special power ' + d(I.sp - J.sp) + '%'];
      const mine = A.pk, theirs = W.pk; Object.keys(theirs).forEach((k) => { if (!mine[k]) bits.push('<b class="up">+' + C.weaponInfo(W).perks[Object.keys(W.pk).indexOf(k)][1] + '</b>'); else if (theirs[k] !== mine[k]) bits.push(C.weaponInfo(W).perks[Object.keys(W.pk).indexOf(k)][1] + ' ' + (theirs[k] > mine[k] ? 'stronger' : 'weaker')); });
      Object.keys(mine).forEach((k) => { if (!theirs[k]) bits.push('<b class="dn">lose ' + J.perks[Object.keys(A.pk).indexOf(k)][1] + '</b>'); });
      cmp = '<div class="wcmp">vs your ' + A.name + ': ' + bits.join(' · ') + '</div>';
    }
    return '<div class="wcard r' + W.r + (opts.sel ? ' sel' : '') + '"' + (opts.pick ? ' data-wpn="' + W.id + '"' : '') + '><img class="wicon" alt="" src="' + Art.weaponIcon(W.id, 120) + '"><div class="whead"><b>' + W.name + '</b><em class="rt r' + W.r + '">' + C.RARITY[W.r][0] + '</em>' + (opts.tag ? '<small>' + opts.tag + '</small>' : '') + '</div>' +
      '<div class="wstats">' + stats + '<span class="wst dm">⚔ +' + I.hit + '% hit damage</span></div>' +
      '<div class="wsp">✨ <b>' + W.sp.name + '</b> · power ' + I.sp + '%' + (I.sp > 100 ? ' <small class="up">(' + (I.sp - 100) + '% more than Common)</small>' : ' <small>(base)</small>') + '</div>' + perks + cmp + (opts.btns || '') + '</div>';
  }
  function renderChamp() {
    const el = $('champBody'); champWinTok++;
    if (champView === 'create') return renderCreate(el);
    if (champView === 'hall') return renderHall(el);
    if (champView === 'legacy') return renderLegacy(el);
    if (champView === 'kit') return save.champ ? renderKit(el) : renderCreate(el);
    if (champView === 'slots') return renderSlots(el, 'champ');
    if (champView === 'retired') return renderRetired(el, 'champ');
    renderHub(el);
  }
  function renderCreate(el) {
    const d = draft, left = ptsLeft(d), L = d.look, sd = C.STYLES.find((s) => s.k === d.style);
    if (!d.weapon || !C.WEAPON[d.weapon]) d.weapon = rndOf(C.starterWeapons()).id;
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
      '<label class="clab">Starting weapon</label><div class="wlist">' + C.starterWeapons().map((w) => wCard(w, null, { pick: true, sel: d.weapon === w.id, tag: d.weapon === w.id ? 'picked' : '' })).join('') + '</div>' +
      '<div class="cnote">Tap a card to pick. Win fights for Rare and Legendary drops: they hit harder (+25% / +50% special power) and carry more, stronger perks.</div>' +
      '<label class="clab">Accent colour</label>' + swatches('accent', C.COLOURS, L.accent) +
      '<label class="clab">Stats <button class="infobtn" data-info="1">ℹ️ Stats info</button><span class="ptsleft' + (left ? '' : ' done') + '">' + left + ' points left</span></label>' +
      statRows(d.stats, (k) => left > 0, (k) => d.stats[k] > 3) +
      '<button id="cStart" class="bigbtn"' + (left || !d.name.trim() ? ' disabled' : '') + '>START RUN</button><div class="cnote center">' + (left ? 'Spend all ' + (10 + C.startBonus(LG())) + ' points first' : !d.name.trim() ? 'Give your champion a name' : 'Endless gauntlet. One loss and the run is over!') + '</div>' +
      (save.hall.length ? '<button class="smallbtn wide" data-nav="hall">🏛 Hall of Champions</button>' : '');
    $('cName').oninput = (e) => { d.name = e.target.value.replace(/[^A-Za-z0-9 '\-.]/g, '').slice(0, 14); if (e.target.value !== d.name) e.target.value = d.name; $('cStart').disabled = !!ptsLeft(d) || !d.name.trim(); };
    el.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { const g = b.dataset.g, k = b.dataset.k; if (g === 'style' || g === 'behave') d[g] = k; else if (g === 'acc') L.acc[k] = !L.acc[k]; else L[g] = k; keepScroll(() => renderCreate(el)); }; });
    el.querySelectorAll('[data-wpn]').forEach((b) => { b.onclick = () => { d.weapon = b.dataset.wpn; keepScroll(() => renderCreate(el)); }; });
    el.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { d.stats[b.dataset.add]++; keepScroll(() => renderCreate(el)); }; });
    el.querySelectorAll('[data-sub]').forEach((b) => { b.onclick = () => { d.stats[b.dataset.sub]--; keepScroll(() => renderCreate(el)); }; });
    $('cStart').onclick = () => startRun();
    bindNav(el);
  }
  function bindNav(el) { el.querySelectorAll('[data-nav]').forEach((b) => { b.onclick = () => openChamp(b.dataset.nav); }); el.querySelectorAll('[data-info]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); openStatsInfo(); }; }); }
  function keepScroll(fn) { const el = $('champBody'), y = el.scrollTop; fn(); el.scrollTop = y; }
  function startRun() {
    const d = draft; if (ptsLeft(d) || !d.name.trim()) return;
    const c = { name: d.name.trim(), style: d.style, behave: d.behave, look: JSON.parse(JSON.stringify(d.look)), stats: Object.assign({}, d.stats), perks: [], moves: [], wins: 0, pts: 0, perkOffer: null, moveOffer: null, earned: 0, started: Date.now(),
      rerolls: C.rerollsOf(LG()), paths: null, event: null, coinMul: 1, tier: 'normal', weapon: C.WEAPON[d.weapon] ? d.weapon : 'oak_staff', bag: [], weaponOffer: null };
    c.opp = C.nextOpponent(c, Math.random); c.arena = rndOf(arenaPool());
    if (LG().startPerk) c.perkOffer = C.perkOffer(c, Math.random, lgOpts({ noLegend: true }));
    save.champ = c; draft = null; persist(); openChamp('hub');
  }
  function upgradesHtml(c) {
    let h = '<div class="upg"><div class="upgtitle">⬆ LEVEL UP!</div><button class="infobtn big" data-info="1">ℹ️ Stats info: what each point does</button>';
    if (c.pts > 0) h += '<label class="clab">Spend stat points <span class="ptsleft">' + c.pts + ' left</span></label>' + statRows(c.stats, (k) => c.stats[k] < C.CAPS[k]);
    if (c.perkOffer) h += '<label class="clab">Pick a perk' + (c.rerolls > 0 ? ' <button class="chip reroll" id="cReroll">🎲 Reroll (' + c.rerolls + ')</button>' : '') + '</label><div class="offers">' + c.perkOffer.map((p) => { const P = Sim.PERKS[p]; return '<button class="offer r' + P.r + '" data-perk="' + p + '"><em>' + C.RARITY[P.r][0] + '</em><b>' + P.name + '</b><span>' + P.desc + '</span></button>'; }).join('') + '<button class="skipbtn" data-skip="perk">Skip, don\'t take it</button></div>';
    h += forgeHtml(c);
    if (c.moveOffer) h += '<label class="clab">Learn a new move</label><div class="offers">' + c.moveOffer.map((m) => { const i = C.moveInfo(m); return '<button class="offer move" data-move="' + m + '"><b>' + i.name + '</b><span>' + (i.kind === 'special' ? '★ Special' : i.kind === 'heavy' ? 'Heavy' : 'Light') + (i.ranged ? ' · ranged' : ' · melee') + ' · from ' + i.from + '</span></button>'; }).join('') + '<button class="skipbtn" data-skip="move">Skip, don\'t take it</button></div>';
    return h + '</div>';
  }
  // ---- v0.8.1 Signature Forge UI ----
  const FN = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];
  function sigLine(g, i) {
    const sm = C.forgeSummary(g, i), F = C.FORGE, col = (g.cos && g.cos.col) || (C.SIG.element.find((e) => e[0] === g.element) || [0, 0, '#fff'])[2];
    return '<div class="sigcard" style="border-color:' + col + '"><div class="sghead"><b>🌟 ' + esc(g.name) + '</b><small>Lv ' + sm.lvl + ' · ' + (g.xp || 0) + ' XP</small></div>' +
      '<div class="sgtags"><span>⏱ ' + FN(F.triggers, g.trigger) + '</span><span>' + FN(F.shapes, g.shape) + '</span><span style="color:' + col + '">' + FN(C.SIG.element, g.element) + (g.element2 ? ' + ' + FN(C.SIG.element, g.element2) : '') + '</span>' + (g.riders || []).map((r) => '<span>' + FN(F.riders, r) + '</span>').join('') + (g.chain !== null && g.chain !== undefined && save.champ.sigs[g.chain] ? '<span>🔗 → ' + esc(save.champ.sigs[g.chain].name) + '</span>' : '') + '</div>' +
      '<div class="sgsum">≈ <b>' + sm.dmg + '</b> damage' + (sm.hits > 1 ? ' over ' + sm.hits + ' hits' : '') + ' · stun ' + sm.stun + (sm.pair ? ' · <b>' + sm.pair[1] + '</b>: ' + sm.pair[2] : '') + (g.ups && g.ups.length ? ' · mastery: ' + g.ups.map((u) => FN(F.ups, u)).join(', ') : '') + (g.cos && g.cos.shout ? ' · shouts "' + esc(g.cos.shout) + '"' : '') + '</div></div>';
  }
  function forgeHtml(c) {
    const F = C.FORGE, sigs = c.sigs || [];
    let h = '';
    // mastery picks first
    sigs.forEach((g, i) => { if (C.upsDue(g) > 0) h += '<div class="sigbox"><div class="sigtitle">⭐ MASTERY Lv ' + C.sigLvl(g) + ': ' + esc(g.name) + '</div><div class="cnote center">Pick an upgrade for this signature.</div><div class="offers">' + F.ups.map((u) => '<button class="offer" data-mup="' + i + ':' + u[0] + '"><b>' + u[1] + '</b><span>' + u[2] + '</span></button>').join('') + '</div></div>'; });
    if (!c.forge) return h;
    const D = c.forgeDraft;
    if (!D) {
      return h + '<div class="sigbox"><div class="sigtitle">🔨 THE SIGNATURE FORGE</div><div class="cnote center">' + (sigs.length ? c.wins + ' wins! Create a new signature or reforge one you have.' : '10 wins! Forge your first signature move.') + '</div>' +
        (sigs.length < C.SLOTS ? '<button class="bigbtn" data-fnew="1">✨ Create new (slot ' + (sigs.length + 1) + '/' + C.SLOTS + ')</button>' : '<div class="cnote center">All ' + C.SLOTS + ' slots are full.</div>') +
        sigs.map((g, i) => sigLine(g, i) + '<button class="smallbtn wide" data-fre="' + i + '">🔨 Reforge ' + esc(g.name) + '</button>').join('') +
        (sigs.length ? '<button class="skipbtn" data-fskip="1">Skip the forge this time</button>' : '') + '</div>';
    }
    const g = D.g, sm = C.forgeSummary(g, D.slot), others = sigs.filter((x, i) => i !== D.slot), total = D.slot >= sigs.length ? sigs.length + 1 : sigs.length;
    const chips = (k, list, cur, dis) => '<div class="chiprow">' + list.map((o) => '<button class="chip' + (cur === o[0] ? ' sel' : '') + '" data-fg="' + k + ':' + o[0] + '"' + (dis && dis(o[0]) ? ' disabled' : '') + (k.startsWith('element') && o[2] ? ' style="border-color:' + o[2] + '"' : '') + '>' + o[1] + '</button>').join('') + '</div>';
    const note = (list, k) => '<div class="cnote">' + (list.find((x) => x[0] === k) || [0, 0, ''])[2] + '</div>';
    h += '<div class="sigbox forge"><div class="sigtitle">🔨 ' + (D.re ? 'REFORGE ' + esc(sigs[D.slot].name) : 'FORGE SIGNATURE ' + (D.slot + 1) + '/' + C.SLOTS) + '</div>' +
      '<label class="clab">Name <span class="ptsleft" id="fNameCount">' + (g.name === 'Signature' && !D.named ? 0 : g.name.length) + '/' + C.SIG_NAME_MAX + '</span></label><input id="fName" class="cname" maxlength="' + C.SIG_NAME_MAX + '" placeholder="e.g. Thunderclap Belly Bump" value="' + esc(g.name === 'Signature' && !D.named ? '' : g.name) + '"><div class="cnote" id="fNameNote"></div>' +
      '<label class="clab">Trigger</label>' + chips('trigger', F.triggers, g.trigger, (t) => others.some((x) => x.trigger === t)) + note(F.triggers, g.trigger) +
      '<label class="clab">Shape</label>' + chips('shape', F.shapes, g.shape) + note(F.shapes, g.shape) +
      '<label class="clab">Element</label>' + chips('element', C.SIG.element, g.element) +
      (D.re ? '<label class="clab">Second element <small>(reforge only)</small></label>' + chips('element2', [['', 'None']].concat(C.SIG.element.filter((e) => e[0] !== g.element)), g.element2 || '') + (sm.pair ? '<div class="cnote pairnote">🔥 Combo: <b>' + sm.pair[1] + '</b>, ' + sm.pair[2] + '</div>' : '<div class="cnote">Pairs with bonuses: ' + Object.keys(F.pairs).map((k) => k.replace('+', ' + ') + ' (' + F.pairs[k][0] + ')').join(', ') + '</div>') : '') +
      '<label class="clab">Power points <span class="ptsleft">' + sm.left + ' of ' + C.BUDGET + ' left</span></label>' +
      F.pp.map((p) => '<div class="pprow"><b>' + p[1] + '</b><div class="ppdots">' + Array.from({ length: C.PP_MAX }, (_, j) => '<i class="' + (j < g.pp[p[0]] ? 'on' : '') + '"></i>').join('') + '</div><button class="pm" data-fpp="' + p[0] + ':-1"' + (g.pp[p[0]] ? '' : ' disabled') + '>−</button><button class="pm" data-fpp="' + p[0] + ':1"' + (g.pp[p[0]] < C.PP_MAX && sm.left > 0 ? '' : ' disabled') + '>+</button></div><div class="cnote ppn">' + p[2] + '</div>').join('') +
      '<label class="clab">Riders <small>(1 free, a 2nd costs ' + C.RIDER2 + ' points)</small></label><div class="chiprow">' + F.riders.map((r) => { const on = g.riders.indexOf(r[0]) >= 0, can = on || g.riders.length === 0 || (g.riders.length === 1 && sm.left >= C.RIDER2); return '<button class="chip' + (on ? ' sel' : '') + '" data-frd="' + r[0] + '"' + (can ? '' : ' disabled') + '>' + r[1] + '</button>'; }).join('') + '</div><div class="cnote">' + (g.riders.map((r) => FN(F.riders, r) + ': ' + (F.riders.find((x) => x[0] === r) || [])[2]).join(' · ') || 'No rider picked') + '</div>' +
      (total >= 2 ? '<label class="clab">Combo chain <small>(follow up with another signature at 50%)</small></label><div class="chiprow"><button class="chip' + (g.chain === null ? ' sel' : '') + '" data-fch="">None</button>' + sigs.map((x, i) => i === D.slot ? '' : '<button class="chip' + (g.chain === i ? ' sel' : '') + '" data-fch="' + i + '">🔗 ' + esc(x.name) + '</button>').join('') + '</div>' : '') +
      '<label class="clab">Look &amp; sound</label><div class="chiprow">' + F.colours.map((col) => '<button class="sw' + (g.cos.col === col ? ' sel' : '') + '" data-fcol="' + col + '" style="background:' + col + '"></button>').join('') + '<button class="chip' + (!g.cos.col ? ' sel' : '') + '" data-fcol="">Element</button></div>' +
      '<div class="cnote">Trail</div>' + chips('trail', F.trails, g.cos.trail) + '<div class="cnote">Impact flash</div>' + chips('flash', F.flashes, g.cos.flash) +
      '<div class="cnote">Battle shout (18 letters max)</div><input id="fShout" class="cname" maxlength="18" placeholder="e.g. Feel the heat!" value="' + esc(g.cos.shout || '') + '">' +
      '<div class="sigsum">≈ <b>' + sm.dmg + '</b> damage' + (sm.hits > 1 ? ' over ' + sm.hits + ' hits' : '') + ' · stun ' + sm.stun + ' · ' + (g.trigger === 'bar' ? 'fires at ' + sm.need + '% bar' : g.trigger === 'lowhp' ? 'fires below ' + Math.round(sm.need * 100) + '% HP' : 'fires after ' + sm.need + ' hits in a row') + '</div>' +
      '<button class="bigbtn" id="fGo"' + (g.name.trim() && g.name !== 'Signature' || D.named ? '' : ' disabled') + '>' + (D.re ? 'REFORGE IT!' : 'FORGE IT!') + '</button>' + (c.forge.mode === 'choose' ? '<button class="skipbtn" data-fback="1">← Back</button>' : '') + '</div>';
    return h;
  }
  function bindForge(el, c, re) {
    const D = c.forgeDraft, g = D && D.g;
    el.querySelectorAll('[data-mup]').forEach((b) => { b.onclick = () => { const [i, u] = b.dataset.mup.split(':'), s = c.sigs[+i]; if (s && C.upsDue(s) > 0) { s.ups.push(u); } re(); }; });
    el.querySelectorAll('[data-fnew]').forEach((b) => { b.onclick = () => { c.forgeDraft = { slot: (c.sigs || []).length, g: C.newSigDraft(c), re: false }; re(); }; });
    el.querySelectorAll('[data-fre]').forEach((b) => { b.onclick = () => { const i = +b.dataset.fre; c.forgeDraft = { slot: i, g: JSON.parse(JSON.stringify(c.sigs[i])), re: true, named: true }; re(); }; });
    el.querySelectorAll('[data-fskip]').forEach((b) => { b.onclick = () => { c.forge = null; c.forgeDraft = null; re(); }; });
    el.querySelectorAll('[data-fback]').forEach((b) => { b.onclick = () => { c.forgeDraft = null; re(); }; });
    if (!g) return;
    el.querySelectorAll('[data-fg]').forEach((b) => { b.onclick = () => { const [k, v] = b.dataset.fg.split(':'); if (k === 'trail' || k === 'flash') g.cos[k] = v; else if (k === 'element2') g.element2 = v || null; else g[k] = v; if (g.element2 === g.element) g.element2 = null; re(); }; });
    el.querySelectorAll('[data-fpp]').forEach((b) => { b.onclick = () => { const [k, d] = b.dataset.fpp.split(':'); const v = g.pp[k] + +d; if (v < 0 || v > C.PP_MAX || (+d > 0 && C.ppUsed(g) >= C.BUDGET)) return; g.pp[k] = v; re(); }; });
    el.querySelectorAll('[data-frd]').forEach((b) => { b.onclick = () => { const r = b.dataset.frd, i = g.riders.indexOf(r); if (i >= 0) g.riders.splice(i, 1); else if (g.riders.length < 2 && (g.riders.length === 0 || C.BUDGET - C.ppUsed(g) >= C.RIDER2)) g.riders.push(r); re(); }; });
    el.querySelectorAll('[data-fch]').forEach((b) => { b.onclick = () => { g.chain = b.dataset.fch === '' ? null : +b.dataset.fch; re(); }; });
    el.querySelectorAll('[data-fcol]').forEach((b) => { b.onclick = () => { g.cos.col = b.dataset.fcol || null; re(); }; });
    if ($('fName')) $('fName').oninput = (e) => { const raw = e.target.value, clean = raw.replace(/[^A-Za-z0-9 '\-!.]/g, ''), v = clean.slice(0, C.SIG_NAME_MAX); if (v !== raw) e.target.value = v; if ($('fNameNote')) $('fNameNote').textContent = clean.length > C.SIG_NAME_MAX ? 'Name limit is ' + C.SIG_NAME_MAX + ' characters — extra letters were not added.' : clean !== raw ? 'Only letters, numbers, spaces and \' - ! . are allowed.' : ''; if ($('fNameCount')) $('fNameCount').textContent = v.length + '/' + C.SIG_NAME_MAX; g.name = v; D.named = !!v.trim(); $('fGo').disabled = !v.trim(); persist(); };
    if ($('fShout')) $('fShout').oninput = (e) => { const v = C.cleanShout(e.target.value); if (v !== e.target.value) e.target.value = v; g.cos.shout = v; persist(); };
    if ($('fGo')) $('fGo').onclick = () => { if (!g.name.trim()) return; const list = (c.sigs || []).slice(); const keep = D.re ? { xp: list[D.slot].xp, ups: list[D.slot].ups } : { xp: 0, ups: [] };
      list[D.slot] = C.cleanSig(Object.assign({}, g, { name: g.name.trim() }, keep), D.slot); c.sigs = C.cleanSigs(list); c.forge = null; c.forgeDraft = null; Au.coins(14); re(); };
  }
  function sigHtml(c) {
    const g = c.sigDraft || (c.sigDraft = { name: '', effect: 'big', element: 'fire', anim: 'beam' }), sm = C.sigSummary(g);
    const row = (k, opts) => '<div class="chiprow">' + opts.map((o) => '<button class="chip' + (g[k] === o[0] ? ' sel' : '') + '" data-sig="' + k + ':' + o[0] + '"' + (k === 'element' ? ' style="border-color:' + o[2] + '"' : '') + '>' + o[1] + '</button>').join('') + '</div>';
    const desc = (k) => { const o = C.SIG[k].find((x) => x[0] === g[k]); return '<div class="cnote">' + o[o.length - 1] + '</div>'; };
    return '<div class="sigbox"><div class="sigtitle">🌟 FORGE YOUR SIGNATURE MOVE</div><div class="cnote center">10 wins! Build an ultimate. It replaces your special as your full-bar super.</div>' +
      '<label class="clab">Name</label><input id="sigName" class="cname" maxlength="18" placeholder="e.g. Brad Blast" value="' + esc(g.name) + '">' +
      '<label class="clab">Effect</label>' + row('effect', C.SIG.effect) + desc('effect') +
      '<label class="clab">Element</label>' + row('element', C.SIG.element) + desc('element') +
      '<label class="clab">Animation</label>' + row('anim', C.SIG.anim) + desc('anim') +
      '<div class="sigsum">≈ <b>' + sm.dmg + '</b> base damage' + (sm.hits > 1 ? ' over ' + sm.hits + ' hits' : '') + ' · stun ' + sm.stun + (sm.heal ? ' · heals 50%' : '') + '</div>' +
      '<button class="bigbtn" id="sigForge"' + (g.name.trim() ? '' : ' disabled') + '>FORGE IT!</button></div>';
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
    if (c.sig && !c.sigs) { c.sigs = [C.migrateSig(c.sig)]; c.sig = null; c.sigOffer = false; c.sigDraft = null; persist(); } // v0.8.1: old single signature -> Forge slot 1
    if (!c.sigs) c.sigs = [];
    if ((c.wins >= 10 && !c.sigs.length && !c.forge) || c.sigOffer) { c.forge = { mode: 'new' }; c.sigOffer = false; persist(); } // also migrates older runs past 10 wins
    if (!Array.isArray(c.bag)) { c.bag = []; if (!C.WEAPON[c.weapon]) c.weapon = null; persist(); } // v0.7: older runs start with no weapon
    const def = C.buildDef(c), upg = c.pts > 0 || c.perkOffer || c.moveOffer || c.forge || c.sigs.some((g) => C.upsDue(g) > 0) || c.weaponOffer;
    let h = '<div class="hubtop"><div class="cprev sm"><canvas id="champCv" width="220" height="220"></canvas></div><div class="hubinfo"><div class="streak">🔥 ' + c.wins + '<small> win streak</small></div><div class="cnote">Best ever: <b>' + Math.max(save.bestStreak || 0, c.wins) + '</b> · Earned: <b>' + (c.earned || 0) + '</b> coins</div><div class="cnote">' + def.title + ' · ' + C.BEHAVES.find((b) => b.k === c.behave).n + '</div></div></div>';
    h += '<button class="smallbtn wide kitbtn top" data-nav="kit">🎒 My perks &amp; moves (' + (c.perks.length + c.moves.length + 3) + ')</button>';
    h += '<button class="retirebtn" id="cRetire">🏳 Retire Champion <small>bank ' + C.lpFor(c.wins, true) + ' Legacy pts</small></button>';
    if (c.weaponOffer && C.WEAPON[c.weaponOffer]) { const W = C.WEAPON[c.weaponOffer]; h += '<div class="upg wdrop r' + W.r + '"><div class="upgtitle">🗡 WEAPON DROP!</div>' + wCard(W, c.weapon) +
      '<div class="chiprow"><button class="chip sel" data-wdrop="equip">Equip it</button><button class="chip" data-wdrop="bag"' + (c.bag.length >= 4 ? ' disabled' : '') + '>Keep in bag (' + c.bag.length + '/4)</button><button class="chip" data-wdrop="drop">Discard</button></div></div>'; }
    else if (upg) h += upgradesHtml(c);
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
    h += '<label class="clab">Your stats <button class="infobtn" data-info="1">ℹ️ Stats info</button></label>' + statRows(c.stats);
    h += '<label class="clab">Perks (' + c.perks.length + ')</label><div class="taglist">' + (c.perks.length ? c.perks.map(perkTag).join('') : '<i>None yet. Win a fight to pick one.</i>') + '</div>';
    h += '<label class="clab">Moves</label><div class="taglist">' + ['light', 'heavy'].concat(c.sigs.some((g) => g.trigger === 'bar') ? [] : ['sp']).map((k) => '<span class="own">' + def[k].name + '</span>').join('') + c.sigs.map((g) => '<span class="own sig">🌟 ' + esc(g.name) + ' <small>Lv ' + C.sigLvl(g) + '</small></span>').join('') + c.moves.map((m) => '<span class="learnt">' + C.moveInfo(m).name + '</span>').join('') + '</div><div class="cnote">New move every 3 wins. Signature Forge at 10 wins, then every 15.</div>';
    h += '<label class="clab">Weapon</label><div class="taglist">' + (c.weapon ? '<span class="own">🗡 ' + C.WEAPON[c.weapon].name + ' · ' + C.WEAPON[c.weapon].sp.name + '</span>' : '<i>None. Win fights for drops.</i>') + (c.bag.length ? '<span class="learnt">🎒 ' + c.bag.length + ' in bag</span>' : '') + '</div>';
    h += '<button class="smallbtn wide kitbtn" data-nav="kit">🎒 My perks &amp; moves</button>';
    h += '<div class="hubfoot"><button class="smallbtn" data-nav="hall">🏛 Hall</button><button class="smallbtn" data-nav="legacy">⭐ Legacy</button></div>';
    el.innerHTML = h;
    const re = () => { persist(); keepScroll(() => renderHub(el)); };
    el.querySelectorAll('[data-wdrop]').forEach((b) => { b.onclick = () => { const w = c.weaponOffer, a = b.dataset.wdrop; if (!w) return; if (a === 'equip') { if (c.weapon) { if (c.bag.length < 4) c.bag.push(c.weapon); } c.weapon = w; } else if (a === 'bag' && c.bag.length < 4) c.bag.push(w); c.weaponOffer = null; re(); }; });
    el.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { if (c.pts <= 0) return; c.stats[b.dataset.add]++; c.pts--; re(); }; });
    el.querySelectorAll('[data-perk]').forEach((b) => { b.onclick = () => { c.perks.push(b.dataset.perk); c.perkOffer = null; re(); }; });
    el.querySelectorAll('[data-move]').forEach((b) => { b.onclick = () => { c.moves.push(b.dataset.move); c.moveOffer = null; re(); }; });
    el.querySelectorAll('[data-skip]').forEach((b) => { b.onclick = () => { if (b.dataset.skip === 'perk') c.perkOffer = null; else c.moveOffer = null; c.skipped = (c.skipped || 0) + 1; re(); }; });
    bindForge(el, c, re);
    if ($('sigName')) $('sigName').oninput = (e) => { c.sigDraft.name = e.target.value.replace(/[^A-Za-z0-9 '\-!.]/g, '').slice(0, 18); if (e.target.value !== c.sigDraft.name) e.target.value = c.sigDraft.name; $('sigForge').disabled = !c.sigDraft.name.trim(); persist(); };
    if ($('sigForge')) $('sigForge').onclick = () => { const g = c.sigDraft; if (!g.name.trim()) return; c.sig = { name: g.name.trim(), effect: g.effect, element: g.element, anim: g.anim }; c.sigOffer = false; c.sigDraft = null; re(); };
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
    save.bestStreak = Math.max(save.bestStreak || 0, c.wins); slotRetire('champ', c, retired ? 'retired run' : 'run ended');
    save.champ = null; persist();
    return lp;
  }
  function champFinish() {
    const c = save.champ, won = match.winner === 0, oppName = match.f[1].def.name;
    if (c.sigs && match.f[0].sigUses) c.sigs.forEach((g, k) => { g.xp = Math.min(999, (g.xp || 0) + (match.f[0].sigUses[k] || 0)); }); // mastery XP: 1 per use
    c.pending = null;
    $('resRounds').innerHTML = match.roundLog.map((r) => 'Round ' + r.round + ': ' + esc(match.f[r.winner].def.name) + (r.how === 'ko' ? ' by K.O.' : ' on time') + (r.flawless ? ' ★ Flawless' : '')).join('<br>');
    const mEl = $('resMoney');
    if (won) {
      if (!Array.isArray(c.bag)) c.bag = [];
      c.weaponOffer = C.weaponDrop(c, Math.random, { boss: !!(c.opp && c.opp.boss), tough: c.tier === 'tough' });
      const pay = Math.round(C.coinsFor(c.wins) * (c.coinMul || 1)); c.wins++; c.earned = (c.earned || 0) + pay; c.pts += 3;
      c.perkOffer = C.perkOffer(c, Math.random, lgOpts({ rare: !!c.rareNext })); c.rareOffer = !!c.rareNext; if (!c.perkOffer.length) c.perkOffer = null;
      c.rareNext = false; c.hidden = false; c.twist = null; c.coinMul = 1;
      if (c.wins % 3 === 0) c.moveOffer = C.moveOffer(c, Math.random);
      if (!c.sigs) c.sigs = [];
      if (c.wins >= 10 && !c.sigs.length) c.forge = { mode: 'new' };
      else if (c.wins > 10 && (c.wins - 10) % 15 === 0) c.forge = { mode: 'choose' };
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
  // ---------- v0.5 My perks & moves ----------
  function moveExplain(mv, kind) {
    const K = Sim.K, ranged = mv.range > 1000 || !!mv.strike, hits = mv.strike ? mv.strike.length : mv.every ? Math.max(1, Math.floor(mv.active / mv.every)) : 1;
    const bits = [(kind === 'light' ? 'Light attack' : kind === 'heavy' ? 'Heavy attack' : kind === 'sig' ? 'Signature super (full bar)' : kind === 'sp' ? 'Special (full bar)' : mv.type ? 'Learned special (≈7 s cooldown)' : 'Learned attack (≈2.5 s cooldown)'),
      (ranged ? 'ranged' : 'melee, reach ' + (mv.reach || mv.range)), mv.dmg + ' base damage' + (hits > 1 ? ' × ' + hits + ' hits' : ''), 'starts in ' + mv.startup + ' frames', 'stuns ' + mv.stun + ' frames'];
    if (mv.unblockable) bits.push('can\'t be blocked'); if (mv.sigHeal) bits.push('heals ' + Math.round(mv.sigHeal * 100) + '% of damage'); if (mv.type === 'drain') bits.push('heals 40% of damage');
    return bits.join(' · ') + '. Damage is then scaled by Power (×' + K.powPer + '/pt)' + (kind === 'sp' || kind === 'sig' || mv.type ? ' and Special (×' + K.spPer + '/pt)' : '') + '.';
  }
  function renderKit(el) {
    const c = save.champ, def = C.buildDef(c); $('champHead').textContent = '🎒 ' + c.name + '\'s kit';
    if (!Array.isArray(c.bag)) c.bag = [];
    const wRow = (w, eq) => wCard(w, eq ? null : c.weapon, { tag: eq ? 'equipped' : '', btns: '<div class="chiprow">' + (eq ? '<button class="chip" data-wuneq="1"' + (c.bag.length >= 4 ? ' disabled' : '') + '>To bag</button>' : '<button class="chip sel" data-weq="' + w + '">Equip</button>') + '<button class="chip" data-wdis="' + w + '">Discard</button></div>' });
    const starter = (k, label) => '<div class="kitrow lock"><div class="tx"><b>' + (k === 'sp' && c.sig ? '🌟 ' : '') + def[k].name + ' <small>' + label + '</small></b><span>' + moveExplain(def[k], k === 'sp' && c.sig ? 'sig' : k) + '</span></div><span class="kitlock">🔒 Starter</span></div>';
    el.innerHTML = '<div class="cnote center big">Everything your champion carries. Starter moves are locked so you always have a basic attack.</div>' +
      '<label class="clab">Perks (' + c.perks.length + ')</label>' + (c.perks.length ? c.perks.map((p) => { const P = Sim.PERKS[p]; return '<div class="kitrow r' + P.r + '"><div class="tx"><b>' + P.name + ' <em class="rt r' + P.r + '">' + C.RARITY[P.r][0] + '</em></b><span>' + P.desc + '</span></div><button class="discard" data-dperk="' + p + '">Discard</button></div>'; }).join('') : '<div class="cnote">No perks yet.</div>') +
      '<label class="clab">Moves</label>' + starter('light', 'light') + starter('heavy', 'heavy') + (c.sigs && c.sigs.some((g) => g.trigger === 'bar') ? '' : starter('sp', 'special')) +
      '<label class="clab">Signatures (' + (c.sigs || []).length + '/' + C.SLOTS + ')</label>' + ((c.sigs || []).length ? c.sigs.map((g, i) => sigLine(g, i) + '<div class="cnote">' + moveExplain(C.forgeMove(g, i), 'sig') + ' Next mastery level at ' + (C.sigLvl(g) >= 5 ? 'max' : (C.sigLvl(g) * 4) + ' XP') + ' (1 XP per use).</div>').join('') : '<div class="cnote">Forge your first signature at 10 wins.</div>') +
      (c.moves.length ? c.moves.map((m, i) => { const mi = C.moveInfo(m); return '<div class="kitrow learnt"><div class="tx"><b>' + mi.name + ' <small>from ' + mi.from + '</small></b><span>' + moveExplain(def.extra[i], 'extra') + '</span></div><button class="discard" data-dmove="' + m + '">Discard</button></div>'; }).join('') : '<div class="cnote">No learned moves yet (one every 3 wins).</div>') +
      '<label class="clab">Weapons (bag ' + (c.bag || []).length + '/4)</label>' + (c.weapon ? wRow(c.weapon, true) : '<div class="cnote">No weapon equipped.</div>') + (c.bag || []).map((w) => wRow(w, false)).join('') +
      '<button class="bigbtn" data-nav="hub">Back to my run</button>';
    el.querySelectorAll('[data-wuneq]').forEach((b) => { b.onclick = () => { if (!c.weapon || c.bag.length >= 4) return; c.bag.push(c.weapon); c.weapon = null; persist(); keepScroll(() => renderKit(el)); }; });
    el.querySelectorAll('[data-weq]').forEach((b) => { b.onclick = () => { const w = b.dataset.weq; c.bag = c.bag.filter((q) => q !== w); if (c.weapon) c.bag.push(c.weapon); c.weapon = w; persist(); keepScroll(() => renderKit(el)); }; });
    el.querySelectorAll('[data-wdis]').forEach((b) => { b.onclick = () => { const w = b.dataset.wdis; showMsg('Discard ' + C.WEAPON[w].name + '?', 'It\'s gone for this run.', 'Discard', () => { c.bag = c.bag.filter((q) => q !== w); if (c.weapon === w) c.weapon = null; persist(); keepScroll(() => renderKit(el)); }, 'Keep it'); }; });
    el.querySelectorAll('[data-dperk]').forEach((b) => { b.onclick = () => { const p = b.dataset.dperk; showMsg('Discard ' + Sim.PERKS[p].name + '?', 'It\'s gone for this run. You won\'t get it back unless it\'s offered again.', 'Discard', () => { c.perks = c.perks.filter((q) => q !== p); persist(); keepScroll(() => renderKit(el)); }, 'Keep it'); }; });
    el.querySelectorAll('[data-dmove]').forEach((b) => { b.onclick = () => { const m = b.dataset.dmove; showMsg('Discard ' + C.moveInfo(m).name + '?', 'Your starter moves stay, so you\'ll still have your basic attacks.', 'Discard', () => { c.moves = c.moves.filter((q) => q !== m); persist(); keepScroll(() => renderKit(el)); }, 'Keep it'); }; });
    bindNav(el);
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
    if (mu && mu.draft) { drawDraftCanvases(time); return; }
    if (mu && mu.fvf) return;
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

  // ---------- v0.5 multiplayer rooms ----------
  // The server only relays. Each player bets their OWN localStorage coins. The fight seed is rolled by the
  // server after everyone locks in, and every client runs the same deterministic sim against a shared clock.
  const MP_KEY = 'brawlbets.mp', PID_KEY = 'brawlbets.pid';
  let mp = null, mpPendingBoot = null, mpStartDraft = false, mpStartDuel = false, duelResultLock = null, duelResultSeries = null, duelDismissedSeries = null;
  const myPid = (() => { let p = localStorage.getItem(PID_KEY); if (!p || !/^[a-z0-9]{8,20}$/.test(p)) { p = ''; const a = new Uint32Array(3); crypto.getRandomValues(a); a.forEach((x) => { p += x.toString(36); }); p = p.slice(0, 16).padEnd(8, '0'); localStorage.setItem(PID_KEY, p); } return p; })();
  const srvNow = () => Date.now() + (mp ? mp.offset : 0);
  const shareLink = (code) => location.origin + location.pathname + '?room=' + code;
  function mpStatus(t, cls) { const el = $('mpStatus'); if (el) { el.innerHTML = t; el.className = 'mpstatus ' + (cls || ''); } const rb = $('roomConn'); if (rb) rb.innerHTML = t; }
  function openLobby(code) {
    show('mpScreen');
    $('mpLead').innerHTML = 'Play online with a friend in a shared room: bet on live fights, Fighter vs Fighter, PvP Draft Tournament or Build-a-Brawler Duel. Pick the mode inside the room. No accounts, just a nickname.';
    $('mpScreen').querySelector('.subhead b').textContent = 'Play with a friend';
    $('mpNick').value = save.nick || ''; $('mpCode').value = code || ''; mpStatus(code ? 'Enter your nickname, then tap <b>Join room</b>.' : '');
  }
  $('mpBtn').onclick = () => { mpStartDraft = false; mpStartDuel = false; openLobby(''); };
  $('mpBack').onclick = () => { show('betScreen'); renderBet(); };
  const nickOk = () => { const n = $('mpNick').value.replace(/[^\w '\-.!]/g, '').trim().slice(0, 14); if (!n) { mpStatus('Pick a nickname first.', 'err'); return null; } save.nick = n; persist(); return n; };
  $('mpCreate').onclick = () => { const n = nickOk(); if (n) mpConnect({ create: true, nick: n }); };
  $('mpJoin').onclick = () => { const n = nickOk(); if (!n) return; const c = $('mpCode').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return mpStatus('Room codes are 4 letters.', 'err'); mpConnect({ code: c, nick: n }); };
  $('mpCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
  function mpConnect(opts) {
    if (mp && mp.ws) { mp.leaving = true; try { mp.ws.close(); } catch (e) { /* ignore */ } }
    mp = { opts, ws: null, room: null, offset: 0, rtt: 1e9, tries: 0, leaving: false, code: opts.code || null, fightId: null, round: -1, mode: mpStartDuel ? 'duel' : mpStartDraft ? 'draft' : 'bet', draftExtreme: false, duelExtreme: false }; mpStartDraft = false; mpStartDuel = false;
    open();
    function open() {
      if (!mp || mp.leaving) return;
      mp.tries++;
      const wakeT = setTimeout(() => mpStatus('⏳ Waking server… free servers nap when idle, this can take up to a minute.', 'wake'), 1500);
      fetch('/healthz', { cache: 'no-store' }).catch(() => {}).finally(() => {
        if (!mp || mp.leaving) return clearTimeout(wakeT);
        let ws; try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); } catch (e) { clearTimeout(wakeT); return retry(); }
        mp.ws = ws;
        ws.onopen = () => {
          clearTimeout(wakeT); mp.tries = 0; mpStatus('');
          const o = mp.code ? { code: mp.code } : { create: !!opts.create, code: opts.code };
          ws.send(JSON.stringify(Object.assign({ t: 'hello', pid: myPid, nick: opts.nick }, o)));
          for (let i = 0; i < 3; i++) setTimeout(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', echo: Date.now() })); }, 50 + i * 400);
          mp.pinger = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', echo: Date.now() })); }, 15000);
        };
        ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
        ws.onclose = () => { clearTimeout(wakeT); clearInterval(mp && mp.pinger); if (!mp || mp.leaving || mp.ws !== ws) return; mpStatus('🔌 Connection lost. Reconnecting…', 'wake'); retry(); };
        ws.onerror = () => {};
      });
    }
    function retry() { if (!mp || mp.leaving) return; if (mp.tries > 40) { mpStatus('Could not reach the server. Check your connection and try again.', 'err'); if (mpPendingBoot) mpPendingBoot(); return; } setTimeout(open, Math.min(5000, 1000 + mp.tries * 500)); }
  }
  function onMsg(m) {
    if (m.t === 'pong') { const now = Date.now(), rtt = now - m.echo; if (rtt < mp.rtt) { mp.rtt = rtt; mp.offset = m.now - (m.echo + rtt / 2); } return; }
    if (m.t === 'err') { mpStatus(m.msg, 'err'); if (m.code === 'noroom') { localStorage.removeItem(MP_KEY); const ws = mp.ws; mp.leaving = true; try { ws.close(); } catch (e) { /* ignore */ } mp = null; if (mpPendingBoot) mpPendingBoot(); if (!$('mpScreen').classList.contains('active')) openLobby(''); mpStatus(m.msg, 'err'); } return; }
    if (m.t === 'state') onState(m.room, m.you, m.now);
    if (m.t === 'chat') onChat(m);
  }
  const meP = () => mp.room.players.find((p) => p.pid === myPid);
  const isHost = () => mp && mp.room && mp.room.host === myPid;
  function hostPickMatchup(same) {
    let a, b, arena;
    if (mp.mode === 'duel') { mp.ws.send(JSON.stringify({ t: 'matchup', duel: true, extreme: !!mp.duelExtreme, arena: Math.floor(Math.random() * 2) })); return; }
    if (mp.mode === 'draft') { mp.ws.send(JSON.stringify({ t: 'matchup', draft: true, extreme: !!mp.draftExtreme, arena: Math.floor(Math.random() * 2) })); return; }
    if (mp.mode === 'fvf' || mp.fvfMode) { mp.ws.send(JSON.stringify({ t: 'matchup', fvf: true, arena: Math.floor(Math.random() * 2) })); return; }
    if (same && mu && !mu.fvf) { a = mu.a; b = mu.b; } else { const p = []; for (let i = 0; i < Sim.BOSS_IDX; i++) if (Sim.isFree(i)) p.push(i); a = p[Math.floor(Math.random() * p.length)]; do { b = p[Math.floor(Math.random() * p.length)]; } while (b === a); }
    const ap = [0, 1]; arena = ap[Math.floor(Math.random() * ap.length)];
    mp.ws.send(JSON.stringify({ t: 'matchup', a, b, arena }));
  }
  function onState(room, you, now) {
    const first = !mp.room; mp.room = room; mp.code = room.code;
    localStorage.setItem(MP_KEY, JSON.stringify({ code: room.code }));
    if (history.replaceState && !new URLSearchParams(location.search).get('room')) history.replaceState(null, '', '?room=' + room.code + (VOTE_TICKS !== 180 * 60 ? '&voteticks=' + VOTE_TICKS : ''));
    if (first) mpStatus('');
    if (room.phase === 'lobby' && isHost()) { hostPickMatchup(false); }
    // a pending bet from before a reload: resume the same fight, or settle it from its seed
    if (mpPendingBoot && save.bet && save.bet.mp) {
      const b = save.bet;
      if (room.fight && room.fight.id === b.fightId && room.phase === 'fighting') { mpPendingBoot = null; mp.fightId = b.fightId; mp.round = room.round; mu = { a: b.a, b: b.b, arena: b.arena, round: room.round, odds: null, pick: b.pick, stakeKey: null, type: 'win', scout: [] }; buildCard($('cardA'), b.a, 0); buildCard($('cardB'), b.b, 1); startFight(b); return; }
      mpPendingBoot();
    }
    mpPendingBoot = null;
    if (room.matchup && room.round !== mp.round) {
      mp.round = room.round; if (!draftResultLock && !duelResultLock) $('resultModal').classList.remove('show');
      const mm = room.matchup;
      document.body.classList.toggle('fvfmode', !!mm.fvf);
      document.body.classList.toggle('draftmode', !!mm.draft);
      document.body.classList.toggle('in-duel', !!mm.duel);
      if (isHost()) { mp.fvfMode = !!mm.fvf; mp.mode = mm.duel ? 'duel' : mm.draft ? 'draft' : mm.fvf ? 'fvf' : 'bet'; if (mm.draft) mp.draftExtreme = !!mm.extreme; if (mm.duel) mp.duelExtreme = !!mm.extreme; }
      if (mm.duel) {
        mu = { duel: true, extreme: !!mm.extreme, arena: mm.arena, round: room.round, pick: -1 };
        $('arenaLine').innerHTML = '🛠️ Build-a-Brawler Duel' + (mm.extreme ? ' ⚡ EXTREME (200 pts)' : '') + ' · ' + Art.ARENAS[mm.arena].name; $('scoutText').innerHTML = '';
        if (!duelResultLock && (!match || match.phase === 'over' || resolved)) { match = null; show('betScreen'); }
      } else if (mm.draft) {
        mu = { draft: true, extreme: !!mm.extreme, arena: mm.arena, round: room.round, pick: -1 };
        $('arenaLine').innerHTML = '⚔️ PvP Draft Tournament' + (mm.extreme ? ' ⚡ EXTREME' : '') + ' · ' + Art.ARENAS[mm.arena].name; $('scoutText').innerHTML = '';
        if (!draftResultLock && (!match || match.phase === 'over' || resolved)) { match = null; show('betScreen'); }
      } else if (mm.fvf) {
        mu = { fvf: true, arena: mm.arena, round: room.round, pick: -1 };
        $('arenaLine').innerHTML = '🥊 Fighter vs Fighter · round ' + room.round + ' at the ' + Art.ARENAS[mm.arena].name; $('scoutText').innerHTML = '';
        if (!match || match.phase === 'over' || resolved) { match = null; show('betScreen'); }
      } else {
      mu = { a: mm.a, b: mm.b, arena: mm.arena, oddsSeed: mm.oddsSeed, round: room.round, odds: null, pick: -1, stakeKey: mu && mu.stakeKey && mu.stakeKey !== 'custom' ? mu.stakeKey : null, custom: 0, type: 'win', scout: [] };
      buildCard($('cardA'), mm.a, 0); buildCard($('cardB'), mm.b, 1);
      $('arenaLine').innerHTML = '👥 Room fight ' + room.round + ' at the ' + Art.ARENAS[mm.arena].name; $('scoutText').innerHTML = '';
      if (!match || match.phase === 'over' || resolved) { match = null; show('betScreen'); }
      computeOdds();
      }
    }
    if (room.matchup && room.matchup.draft && mu && mu.draft) {
      mu.extreme = !!room.matchup.extreme;
      if (isHost()) mp.draftExtreme = mu.extreme;
      $('arenaLine').innerHTML = '⚔️ PvP Draft Tournament' + (mu.extreme ? ' ⚡ EXTREME' : '') + ' · ' + Art.ARENAS[room.matchup.arena].name;
    }
    if (room.phase === 'fighting' && room.fight && room.fight.id !== mp.fightId) startMpFight(room);
    if (room.matchup && room.matchup.duel && mu && mu.duel) {
      mu.extreme = !!room.matchup.extreme;
      if (isHost()) mp.duelExtreme = mu.extreme;
      $('arenaLine').innerHTML = '🛠️ Build-a-Brawler Duel' + (mu.extreme ? ' ⚡ EXTREME (200 pts)' : '') + ' · ' + Art.ARENAS[room.matchup.arena].name;
    }
    if (room.phase === 'done' && room.fight && room.fight.draft && room.fight.id !== mp.fightId && !draftResultLock) restoreDraftResult(room);
    if (room.duel && room.phase !== 'duel_done' && duelResultLock && duelResultSeries !== null && (room.duel.series || 0) !== duelResultSeries) {
      duelClearResult();
      // the old result sat over the finished fight screen; a new series has started, so show its build screen
      if (room.matchup && room.matchup.duel && room.phase === 'duel_build' && (!match || match.phase === 'over' || resolved)) { match = null; bet = null; show('betScreen'); }
    }
    if (room.phase === 'duel_done' && room.duel && !duelResultLock && !match && duelDismissedSeries !== (room.duel.series || 0)) restoreDuelResult(room);
    if (room.fight && match && bet && bet.fightId === room.fight.id) mpFightSync = room.fight;
    renderBet(); renderRoom(); if ($('resultModal').classList.contains('show')) renderMpResult();
  }
  function startMpFight(room) {
    const me = meP(), f = room.fight; mp.fightId = f.id;
    let b;
    if (f.duel) {
      const defs = f.duel.sides.map((sd) => DU.buildDuelDef(sd.build, sd.nick, !!f.duel.extreme));
      startFight({ a: -1, b: -1, defs, duel: f.duel, arena: f.duel.arena, pick: -1, type: 'watch', stake: 0, odds: 0, seed: f.seed, mp: room.code, fightId: f.id, watch: true });
      return;
    }
    if (f.draft) {
      const sides = f.draft.sides.map((sd) => D.reconstructSide(sd, !!f.draft.extreme));
      startFight({ a: -1, b: -1, draft: { extreme: !!f.draft.extreme, sides }, arena: f.draft.arena, pick: -1, type: 'watch', stake: 0, odds: 0, seed: f.seed, mp: room.code, fightId: f.id, watch: true });
      return;
    }
    if (f.fvf) { startFight({ a: -1, b: -1, defs: f.fvf.map((x) => defFromSpec(x.spec, x.nick)), fvf: f.fvf.map((x) => ({ pid: x.pid, nick: x.nick })), arena: mu && mu.fvf ? mu.arena : room.matchup.arena, pick: -1, type: 'watch', stake: 0, odds: 0, seed: f.seed, mp: room.code, fightId: f.id, watch: true }); return; }
    if (me && me.bet && !me.bet.watch && me.bet.stake <= save.coins && save.coins > 0) {
      b = { a: mu.a, b: mu.b, arena: mu.arena, pick: me.bet.pick, type: 'win', stake: me.bet.stake, odds: me.bet.odds, seed: f.seed, coinsBefore: save.coins, simV: Sim.SIM_VERSION, t: Date.now(), mp: room.code, fightId: f.id };
      save.bet = b; setCoins(save.coins - b.stake);
    } else b = { a: mu.a, b: mu.b, arena: mu.arena, pick: -1, type: 'watch', stake: 0, odds: 0, seed: f.seed, mp: room.code, fightId: f.id, watch: true };
    startFight(b);
  }
  let mpFightSync = null;
  // target sim step for the shared clock, integrating host speed changes: [[msSinceStart, speed], ...]
  // v0.9.1: draw-vote pauses freeze the shared fight clock, so paused wall time never becomes sim steps
  function mpPausedMs(f) {
    if (!f || !f.votes || !f.votes.length) return 0;
    const now = srvNow(); let p = 0;
    for (const v of f.votes) p += Math.max(0, (v.outcome && v.closedAt ? v.closedAt : now) - v.openAt);
    return p;
  }
  function mpTargetSteps(f) {
    const el = srvNow() - f.startAt - mpPausedMs(f); if (el <= 0) return 0;
    let steps = 0; const sp = f.speeds;
    for (let i = 0; i < sp.length; i++) { const t0 = sp[i][0], t1 = i + 1 < sp.length ? sp[i + 1][0] : Infinity; if (el <= t0) break; steps += (Math.min(el, t1) - t0) / 1000 * 60 * sp[i][1]; }
    return Math.floor(steps);
  }
  function mpSpeedNow(f) { const el = srvNow() - f.startAt; let s = 1; for (const [t, v] of f.speeds) if (el >= t) s = v; return s; }
  function renderRoom() {
    const on = !!(mp && mp.room);
    document.body.classList.toggle('inroom', on);
    if (!on) { document.body.classList.remove('fvfmode', 'draftmode', 'draftfight', 'draftextreme', 'in-duel'); return; }
    const r = mp.room, me = meP();
    $('roomCode').textContent = r.code; $('roomLink').textContent = shareLink(r.code).replace(/^https?:\/\//, '');
    const nm = (i) => R[i === 0 ? mu.a : mu.b].name.split(' ')[0];
    const duelStat = (p) => {
      if (!r.duel || r.phase === 'duel_wait') return '🛠️ in lobby';
      const dp = (r.duel.players || []).find((x) => x.pid === p.pid);
      if (!dp) return '👀 spectating';
      if (r.phase === 'duel_build') return dp.ready ? '✅ ready (R' + r.duel.round + ')' : '🛠️ building R' + r.duel.round;
      if (r.phase === 'duel_done') return '🏁 series done';
      return '⚔️ fighting R' + r.duel.round;
    };
    const draftStat = (p) => {
      if (!r.draft || r.phase === 'draft_wait') return '⚔️ in lobby';
      const pr = (r.draft.progress || []).find((x) => x.pid === p.pid);
      if (!pr) return '👀 spectating';
      if (r.phase === 'drafting') return pr.done ? '✅ squad ready' : (pr.step < 5 ? '⚔️ fighter ' + (pr.step + 1) + '/5' : '✨ relic ' + (pr.step - 4) + '/3');
      return p.result ? '🏁 done' : '⚔️ fighting';
    };
    $('roomPlayers').innerHTML = r.players.map((p) => '<div class="rp' + (p.pid === myPid ? ' me' : '') + '"><span>' + (p.connected ? '🟢' : '⚪') + ' <b>' + esc(p.nick) + '</b>' + (p.pid === r.host ? ' 👑' : '') + (p.pid === myPid ? ' (you)' : '') + '</span><span>' +
      (!p.connected ? 'disconnected' : r.matchup && r.matchup.duel ? duelStat(p) : r.matchup && r.matchup.draft ? draftStat(p) : r.matchup && r.matchup.fvf ? (p.result ? '🏁 done' : p.bet ? (p.bet.watch ? '👀 watching' : '🥊 fighter ready') : r.phase === 'betting' ? '🤔 choosing…' : '') : p.result ? (p.result.won ? '✅ won ' + p.result.payout : (p.bet && p.bet.watch ? '👀 watched' : '❌ lost')) : p.bet ? (p.bet.watch ? '👀 watching' : '🔒 ' + p.bet.stake + ' on ' + (mu ? nm(p.bet.pick) : '?') + ' @ ' + Number(p.bet.odds).toFixed(2)) : r.phase === 'betting' ? '🤔 choosing…' : '') + '</span></div>').join('') +
      (r.players.length < 2 ? '<div class="rp wait">Waiting for a friend… share the code or link!</div>' : '');
    const locked = me && me.bet;
    $('fightBtn').textContent = locked ? (r.phase === 'betting' ? '🔒 LOCKED · waiting…' : 'FIGHT ON!') : 'LOCK BET';
    $('watchBtn').style.display = r.phase === 'betting' ? '' : 'none';
    $('watchBtn').textContent = locked ? '↩ Change my bet' : '👀 Just watch';
    if (locked) $('fightBtn').disabled = true;
    const fv = !!(r.matchup && r.matchup.fvf), dr = !!(r.matchup && r.matchup.draft), du = !!(r.matchup && r.matchup.duel);
    $('rbMode').innerHTML = isHost()
      ? '<span class="rbmodelab">🎮 Pick a mode:</span><button class="smallbtn' + (!fv && !dr && !du ? ' on' : '') + '" data-mode="bet">💰 Bet</button><button class="smallbtn' + (fv ? ' on' : '') + '" data-mode="fvf">🥊 FvF</button><button class="smallbtn' + (dr ? ' on' : '') + '" data-mode="draft">⚔️ Draft</button><button class="smallbtn' + (du ? ' on' : '') + '" data-mode="duel">🛠️ Duel</button>'
      : '<div class="cnote">' + (du ? ('🛠️ Build-a-Brawler Duel' + (r.matchup.extreme ? ' ⚡ EXTREME' : '')) : dr ? ('⚔️ PvP Draft Tournament' + (r.matchup.extreme ? ' ⚡ EXTREME' : '')) : fv ? '🥊 Fighter vs Fighter round. Bring your fighter!' : '💰 Betting round') + '</div>';
    $('rbMode').querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { if (r.phase === 'fighting') return; mp.mode = b.dataset.mode; mp.fvfMode = mp.mode === 'fvf'; hostPickMatchup(false); }; });
    renderChat();
  }
  $('roomShare').onclick = async () => { const link = shareLink(mp.room.code); try { if (navigator.share) await navigator.share({ title: 'Brawl Bets room ' + mp.room.code, text: 'Join my Brawl Bets room! Code ' + mp.room.code, url: link }); else { await navigator.clipboard.writeText(link); $('roomShare').textContent = '✅ Copied!'; setTimeout(() => { $('roomShare').textContent = '🔗 Share link'; }, 1500); } } catch (e) { /* cancelled */ } };
  $('roomLeave').onclick = () => showMsg('Leave room ' + mp.room.code + '?', 'You can rejoin with the same code while the room is open.', 'Leave', () => mpLeave(), 'Stay');
  function mpLeave() { if (mp) { mp.leaving = true; try { mp.ws.close(); } catch (e) { /* ignore */ } } mp = null; localStorage.removeItem(MP_KEY); history.replaceState && history.replaceState(null, '', location.pathname); renderRoom(); match = null; show('betScreen'); newMatchup(); }
  $('watchBtn').onclick = () => { if (!mp || !mp.room) return; const me = meP(); mp.ws.send(JSON.stringify(me && me.bet ? { t: 'unbet' } : { t: 'bet', watch: true })); };
  function mpLockBet() {
    const st = stakeValue(); if (!(mu && mu.odds && mu.pick >= 0 && st > 0 && st <= save.coins)) return;
    mp.ws.send(JSON.stringify({ t: 'bet', pick: mu.pick, stake: st, odds: mu.odds.bets.win[mu.pick].odds }));
  }
  function mpSendSpeed(s) { if (isHost() && mp.ws.readyState === 1) mp.ws.send(JSON.stringify({ t: 'speed', s })); }
  function mpFinish(rec) {
    const b = bet, f = mpFightSync || (mp && mp.room && mp.room.fight);
    let res = { won: false, payout: 0 };
    if (!b.watch && save.bet && save.bet.fightId === b.fightId) res = settle(save.bet, rec);
    else if (!b.watch && save.lastMpSettled === b.fightId) res = save.lastMpRes || res;
    if (!b.watch) { save.lastMpSettled = b.fightId; save.lastMpRes = res; persist(); }
    const lastLog = match.roundLog[match.roundLog.length - 1] || {};
    const hpPcts = [Math.round(Math.max(0, match.f[0].hp) / match.f[0].maxHp * 100), Math.round(Math.max(0, match.f[1].hp) / match.f[1].maxHp * 100)];
    if (mp && mp.ws && mp.ws.readyState === 1) mp.ws.send(JSON.stringify({ t: 'result', fightId: b.fightId, winner: rec.w, won: res.won, payout: res.payout, coins: save.coins, how: lastLog.how || 'ko', hp: hpPcts }));
    if (b.fvf) {
      const mi = b.fvf.findIndex((x) => x.pid === myPid);
      if (mi >= 0 && save.lastFvf !== b.fightId) { const o = b.fvf[1 - mi].nick, rr = save.fvfRec[o] || (save.fvfRec[o] = { w: 0, l: 0 }); if (rec.w === mi) rr.w++; else rr.l++; save.lastFvf = b.fightId; persist(); }
    }
    const mEl = $('resMoney');
    if (b.duel) {
      renderDuelResult(b, match, rec.w);
      duelResultLock = b.fightId; duelResultSeries = b.duel.series || 0;
      $('resultModal').classList.add('draftres');
    } else if (b.draft) {
      renderDraftResult(b, match);
      draftResultLock = b.fightId;
      $('resultModal').classList.add('draftres');
    } else {
      $('resTitle').textContent = match.f[rec.w].def.name + ' wins!';
      $('resRounds').innerHTML = match.roundLog.map((r) => 'Round ' + r.round + ': ' + esc(match.f[r.winner].def.name) + (r.how === 'ko' ? ' by K.O.' : ' on time')).join('<br>');
    }
    if (b.draft || b.duel) { /* handled above; wallet untouched */ }
    else if (b.fvf) { const mi = b.fvf.findIndex((x) => x.pid === myPid); mEl.textContent = '🏆 Bragging rights to ' + b.fvf[rec.w].nick + '!' + (mi < 0 ? '' : rec.w === mi ? ' (that\'s you!)' : ''); mEl.className = 'res-money' + (mi < 0 ? '' : rec.w === mi ? ' win' : ' lose'); }
    else if (b.watch) { mEl.textContent = 'You watched this one'; mEl.className = 'res-money'; }
    else if (res.won) { mEl.textContent = '+' + res.payout + ' coins!'; mEl.className = 'res-money win'; } else { mEl.textContent = 'Unlucky! −' + b.stake + ' coins'; mEl.className = 'res-money lose'; }
    if (!b.draft && !b.duel) { $('resBal').textContent = 'Balance: ' + save.coins + ' coins';
    window.__BB_last = { bet: b, winner: rec.w, rec, payout: res.payout, coinsAfter: save.coins, mp: true, fightId: b.fightId }; }
    renderMpResult(); $('resultModal').classList.add('show');
  }
  function renderMpResult() {
    const on = !!(mp && mp.room && bet && bet.mp);
    $('mpResults').style.display = on ? '' : 'none'; $('rematchBtn').style.display = on && isHost() ? '' : 'none';
    if (!on) { $('nextBtn').disabled = false; return; }
    const r = mp.room;
    if (bet.duel) {
      $('rematchBtn').style.display = 'none';
      const d = r.duel;
      const done = d && (r.phase === 'duel_done' || d.scores[0] >= DU.winsNeeded(dSettings(d)) || d.scores[1] >= DU.winsNeeded(dSettings(d)));
      if (done) renderDuelFinalModal(r);
      $('mpResults').innerHTML = duelScoreHtml(r, done) + (done ? fvfRecordHtml() : '');
      $('nextBtn').textContent = done ? 'Continue ▶' : 'Next Round (Edit Build) ▶';
      $('nextBtn').disabled = false;
      return;
    }
    if (bet.draft) { $('rematchBtn').style.display = 'none'; $('mpResults').innerHTML = fvfRecordHtml(); $('nextBtn').textContent = 'Continue ▶'; $('nextBtn').disabled = false; return; }
    if (bet.fvf) { $('mpResults').innerHTML = fvfRecordHtml(); $('nextBtn').textContent = isHost() ? 'Next round' : 'Waiting for host…'; $('nextBtn').disabled = !isHost(); return; }
    $('mpResults').innerHTML = r.players.map((p) => '<div class="rp"><b>' + esc(p.nick) + (p.pid === myPid ? ' (you)' : '') + '</b><span>' + (p.result ? (p.bet && p.bet.watch ? '👀 watched' : p.result.won ? '✅ +' + p.result.payout + ' coins' : '❌ lost ' + (p.bet ? p.bet.stake : '')) : p.connected ? '⏳ watching the end…' : '⚪ away') + '</span></div>').join('');
    $('nextBtn').textContent = isHost() ? 'Next fight' : 'Waiting for host…'; $('nextBtn').disabled = !isHost();
  }
  $('rematchBtn').onclick = () => { if (isHost()) hostPickMatchup(true); };
  window.MP = { onStake() { renderRoom(); } };

  // ---------- v0.7 room chat + emotes ----------
  const EMOTES = ['🔥', '😂', '😱', '👏', '💪', '👑', '😤', '🎉', 'Come on!', 'What a hit!', 'Unlucky!', 'GG!'];
  const mpSend = (o) => { if (mp && mp.ws && mp.ws.readyState === 1) mp.ws.send(JSON.stringify(o)); };
  $('emoteBar').innerHTML = EMOTES.map((e, i) => '<button data-emo="' + i + '"' + (i >= 8 ? ' class="cheer"' : '') + '>' + e + '</button>').join('');
  $('emoteBar').querySelectorAll('[data-emo]').forEach((b) => { b.onclick = () => mpSend({ t: 'emote', e: +b.dataset.emo }); });
  function sendChat() { const v = $('chatIn').value.trim().slice(0, 80); if (!v) return; mpSend({ t: 'chat', text: v }); $('chatIn').value = ''; }
  $('chatSend').onclick = sendChat; $('chatIn').onkeydown = (e) => { if (e.key === 'Enter') sendChat(); };
  function onChat(m) {
    if (!mp || !mp.room) return; const log = mp.room.chat || (mp.room.chat = []);
    if (log.some((l) => l.id === m.id)) return; log.push(m); if (log.length > 20) log.shift();
    if (m.e !== undefined || $('fightScreen').classList.contains('active')) popEmote(m);
    renderChat();
  }
  function popEmote(m) {
    const box = $('emotePop'), el = document.createElement('div'), t = document.createElement('b'), n = document.createElement('small');
    const isE = m.e !== undefined; el.className = 'epop' + (isE && m.e < 8 ? '' : ' txt');
    t.textContent = isE ? EMOTES[m.e] || '' : String(m.text || ''); n.textContent = m.nick; el.append(t, n);
    el.style.left = (8 + Math.random() * 62) + '%'; box.append(el); setTimeout(() => el.remove(), 2700);
    while (box.children.length > 8) box.firstChild.remove();
  }
  function renderChat() {
    const log = $('chatLog'); if (!mp || !mp.room) return;
    log.replaceChildren(...(mp.room.chat || []).slice(-8).map((l) => { const d = document.createElement('div'), b = document.createElement('b'); b.textContent = l.nick + ': '; d.append(b, document.createTextNode(l.e !== undefined ? EMOTES[l.e] || '' : l.text)); return d; }));
    log.scrollTop = log.scrollHeight;
  }

  // ---------- v0.7 fighter vs fighter (bragging rights only, no coins move) ----------
  if (!save.fvfRec || typeof save.fvfRec !== 'object') save.fvfRec = {};
  function myFighters() {
    const out = [];
    if (save.uf) out.push({ kind: 'uf', name: save.uf.name, sub: '🥊 Ultimate Fighter · ' + U.evoTitle(save.uf) + ' · rank #' + save.uf.rank });
    if (save.champ) out.push({ kind: 'champ', name: save.champ.name, sub: '👑 Champion · ' + save.champ.wins + ' win streak' });
    return out;
  }
  function specOf(kind) {
    if (kind === 'uf') { const c = save.uf; return { kind, name: c.name, style: c.style, look: c.look, stats: c.stats, ag: c.ag, far: c.far, risk: c.risk, rules: c.rules, stance: c.stance, pers: c.pers, evo: c.evo }; }
    const c = save.champ; return { kind, name: c.name, style: c.style, behave: c.behave, look: c.look, stats: c.stats, perks: (c.perks || []).slice(0, 24), moves: c.moves, sigs: c.sigs || (c.sig ? [C.migrateSig(c.sig)] : []), weapon: c.weapon || null };
  }
  // strict whitelist: anything unknown falls back to a safe default and every stat is clamped to the mode's caps
  function cleanSpec(s) {
    s = s && typeof s === 'object' ? s : {};
    const kind = s.kind === 'uf' ? 'uf' : 'champ', ids = (a) => a.map((o) => (Array.isArray(o) ? o[0] : o.k));
    const pick = (v, list, d) => (list.indexOf(v) >= 0 ? v : d), num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d);
    const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d), L = s.look && typeof s.look === 'object' ? s.look : {}, A = L.acc && typeof L.acc === 'object' ? L.acc : {};
    const look = { face: pick(L.face, ids(C.LOOK.face), 'smile'), hair: pick(L.hair, ids(C.LOOK.hair), 'spiky'), top: pick(L.top, ids(C.LOOK.top), 'gi'), bottom: pick(L.bottom, ids(C.LOOK.bottom), 'trousers'), weapon: pick(L.weapon, ids(C.LOOK.weapon), ''), acc: {},
      skin: col(L.skin, '#f6d3b0'), main: col(L.main, '#d93030'), accent: col(L.accent, '#ffd23d'), hairCol: col(L.hairCol, '#1b1430') };
    ids(C.LOOK.acc).forEach((k) => { if (A[k] === true) look.acc[k] = true; });
    const st = s.stats && typeof s.stats === 'object' ? s.stats : {}, stats = {};
    C.STAT_KEYS.forEach((k) => { stats[k] = num(st[k], 1, kind === 'uf' ? U.CAPS[k] || 60 : C.CAPS[k], 3); });
    const out = { kind, name: String(s.name || '').replace(/[^A-Za-z0-9 '\-.]/g, '').trim().slice(0, 14) || 'Fighter', style: pick(s.style, C.STYLES.map((x) => x.k), 'brawler'), look, stats };
    if (kind === 'uf') {
      Object.assign(out, { ag: num(s.ag, 0, 100, 50), far: num(s.far, 0, 100, 50), risk: num(s.risk, 0, 100, 50), stance: pick(s.stance, Object.keys(U.STANCES), 'tiger'), pers: pick(s.pers, Object.keys(U.PERS), 'calm'),
        rules: (Array.isArray(s.rules) ? s.rules : []).slice(0, 4).filter((r) => r && ids(U.IFS).indexOf(r.if) >= 0 && ids(U.THENS).indexOf(r.then) >= 0).map((r) => ({ if: r.if, then: r.then })),
        evo: (Array.isArray(s.evo) ? s.evo : []).slice(0, 2).map((e) => num(e, 0, 1, 0)), fatigue: 0, injury: null, wins: 0 });
    } else {
      const mv = C.MOVES.map((m) => m.id), sg = s.sig && typeof s.sig === 'object' ? s.sig : null;
      Object.assign(out, { behave: pick(s.behave, ids(C.BEHAVES), 'aggressive'), perks: [...new Set((Array.isArray(s.perks) ? s.perks : []).filter((p) => typeof p === 'string' && Sim.PERKS[p]))].slice(0, 24),
        moves: [...new Set((Array.isArray(s.moves) ? s.moves : []).filter((m) => mv.indexOf(m) >= 0))].slice(0, 8), weapon: C.WEAPON[s.weapon] ? s.weapon : null, wins: 0,
        sig: sg ? { name: String(sg.name || '').replace(/[^A-Za-z0-9 '\-.!]/g, '').slice(0, 18) || 'Signature', effect: pick(sg.effect, ids(C.SIG.effect), 'big'), element: pick(sg.element, ids(C.SIG.element), 'fire'), anim: pick(sg.anim, ids(C.SIG.anim), 'beam') } : null, sigs: C.cleanSigs(Array.isArray(s.sigs) ? s.sigs : []) });
      if (out.sigs.length) out.sig = null; else if (out.sig) { out.sigs = [C.migrateSig(out.sig)]; out.sig = null; }
    }
    return out;
  }
  function defFromSpec(raw, nick) {
    const s = cleanSpec(raw), d = s.kind === 'uf' ? U.buildDef(s, null, null, 0) : C.buildDef(s);
    d.title = String(nick || 'Player') + '\'s ' + (s.kind === 'uf' ? 'Ultimate Fighter' : 'Champion'); return d;
  }
  // v0.9.3: during a series show the live series score (not the H2H); the room H2H is shown once the series is over
  function duelScoreHtml(r, done) {
    const d = r && r.duel; if (!d || !d.players || d.players.length < 2) return '';
    const sc = (d.scores || [0, 0]).slice();
    if (!done && bet && bet.duel && bet.duel.scores && match && match.phase === 'over') { const w = match.winner; if ((w === 0 || w === 1) && sc[0] === bet.duel.scores[0] && sc[1] === bet.duel.scores[1]) sc[w]++; }
    return '<div class="fvfrec duelseries"><b>📊 Series score' + (done ? ' (final)' : ' · round ' + d.round + ' · first to ' + DU.winsNeeded(DU.cleanSettings(d.settings))) + '</b><div><span>' + esc(d.players[0].nick) + '</span><b>' + sc[0] + ' – ' + sc[1] + '</b><span>' + esc(d.players[1].nick) + '</span></div></div>';
  }
  function fvfRecordHtml() {
    const r = mp && mp.room, rows = r && r.h2h ? Object.keys(r.h2h) : [];
    let h = '<div class="fvfrec"><b>🏆 Head-to-head in this room</b>' + (rows.length ? rows.map((k) => { const [a, b] = k.split(' vs '), o = r.h2h[k]; return '<div><span>' + esc(a) + '</span><b>' + (o[a] || 0) + ' – ' + (o[b] || 0) + '</b><span>' + esc(b) + '</span></div>'; }).join('') : '<div><span>No fights yet</span></div>') + '</div>';
    const mine = Object.keys(save.fvfRec);
    if (mine.length) h += '<div class="fvfrec"><b>Your record by opponent</b>' + mine.slice(-8).map((n) => '<div><span>vs ' + esc(n) + '</span><b>' + save.fvfRec[n].w + 'W ' + save.fvfRec[n].l + 'L</b></div>').join('') + '</div>';
    return h;
  }

  // ---------- v0.9.1 draw vote, relic info, sticky draft result ----------
  let draftResultLock = null, draftPendingRoom = null, voteShownN = 0, voteReachSent = 0, relicPopT = null;
  const votePaused = () => !!(match && match.draft && match.phase === 'vote' && !match.draft.votes[match.draft.voteN - 1]);
  const curFight = () => (mpFightSync && bet && mpFightSync.id === bet.fightId ? mpFightSync : mp && mp.room && mp.room.fight && bet && mp.room.fight.id === bet.fightId ? mp.room.fight : null);
  function voteSync() {
    if (!match || !match.draft || !bet || !bet.draft) { $('voteBox').classList.remove('show'); return; }
    const d = match.draft;
    if (match.phase !== 'vote') { if ($('voteBox').classList.contains('show')) $('voteBox').classList.remove('show'); return; }
    const n = d.voteN, f = curFight(), vt = f && f.votes ? f.votes[n - 1] : null;
    if (voteReachSent !== n && (!vt)) { voteReachSent = n; mpSend({ t: 'vote_reach', fightId: bet.fightId, n }); }
    if (vt && vt.outcome && !d.votes[n - 1]) Sim.setVote(match, n - 1, vt.outcome);
    renderVoteBox(n, vt);
  }
  function renderVoteBox(n, vt) {
    const box = $('voteBox'), d = match.draft, sides = bet.draft.sides;
    const mine = sides.findIndex((x) => x.pid === myPid);
    const myVote = vt && mine >= 0 ? vt.v[myPid] : null;
    const secs = vt ? Math.max(0, Math.ceil((vt.deadline - srvNow()) / 1000)) : 30;
    const oppIdx = mine >= 0 ? 1 - mine : -1;
    const oppVote = vt && oppIdx >= 0 ? vt.v[sides[oppIdx].pid] : null;
    const oppP = oppIdx >= 0 && mp && mp.room ? mp.room.players.find((p) => p.pid === sides[oppIdx].pid) : null;
    let status;
    if (mine < 0) status = '👀 Watching the players vote…';
    else if (vt && vt.outcome) status = vt.outcome === 'draw' ? '🤝 Both voted draw!' : '▶ Fight continues!';
    else if (myVote) status = '✅ You voted <b>' + (myVote === 'draw' ? 'draw' : 'continue') + '</b> · ' + (oppVote ? 'opponent voted' : 'waiting for ' + esc(sides[oppIdx].nick) + '…');
    else status = oppVote ? esc(sides[oppIdx].nick) + ' has voted. Your call!' : 'Both must vote draw for it to be a draw.';
    if (oppP && !oppP.connected && !(vt && vt.outcome)) status += '<br>⚠️ ' + esc(sides[oppIdx].nick) + ' is disconnected (counts as continue)';
    const hp = (i) => esc(match.f[i].def.name) + ' ' + Math.ceil(Math.max(0, match.f[i].hp)) + '/' + Math.round(match.f[i].maxHp);
    const key = [n, myVote, oppVote, vt && vt.outcome, secs, status].join('|');
    if (box.dataset.key === key && box.classList.contains('show')) return;
    box.dataset.key = key;
    const canVote = mine >= 0 && !myVote && !(vt && vt.outcome);
    box.innerHTML = '<div class="vcard"><h3>⏱️ 3-minute draw vote</h3><div class="vsub">Bout ' + d.bout + ' · both fighters still standing</div>' +
      '<div class="vhp"><span>◀ ' + hp(0) + '</span><span>' + hp(1) + ' ▶</span></div>' +
      (mine >= 0 ? '<button class="vbtn go" id="voteGo"' + (canVote ? '' : ' disabled') + '>▶ Continue fight</button><button class="vbtn draw" id="voteDraw"' + (canVote ? '' : ' disabled') + '>🤝 Call it a draw</button>' : '') +
      '<div class="vstatus">' + status + '</div><div class="vcount">' + (vt && vt.outcome ? '' : 'No answer in ' + secs + 's = continue') + '</div></div>';
    box.classList.add('show');
    const g = $('voteGo'), w = $('voteDraw');
    if (g) g.onclick = () => { mpSend({ t: 'vote', fightId: bet.fightId, n, v: 'continue' }); g.disabled = true; if (w) w.disabled = true; };
    if (w) w.onclick = () => { mpSend({ t: 'vote', fightId: bet.fightId, n, v: 'draw' }); w.disabled = true; if (g) g.disabled = true; };
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('.drelics button[data-relic]');
    const pop = $('relicPop');
    if (!btn) { if (!e.target.closest || !e.target.closest('#relicPop')) pop.classList.remove('show'); return; }
    const r = D.RELIC_MAP[btn.dataset.relic]; if (!r) return;
    pop.innerHTML = r.icon + ' <b>' + esc(r.name) + '</b> · ' + esc(btn.dataset.owner || '') + '<br>' + esc(r.desc) + '<small>Tap anywhere to close</small>';
    pop.classList.add('show'); clearTimeout(relicPopT); relicPopT = setTimeout(() => pop.classList.remove('show'), 5000);
  });
  function hpTxt(hp, mx) { return Math.ceil(Math.max(0, hp)) + '/' + Math.round(mx) + ' HP'; }
  function renderDraftResult(b, m) {
    const dr = m.draft, w = m.winner, [A, B] = b.draft.sides;
    const mi = b.draft.sides.findIndex((x) => x.pid === myPid);
    if (dr.draw || w < 0) $('resTitle').textContent = '🤝 It\'s a draw!' + (b.draft.extreme ? ' ⚡' : '');
    else $('resTitle').textContent = b.draft.sides[w].nick + ' wins the Draft' + (b.draft.extreme ? ' ⚡' : '!');
    const standing = (i) => Math.max(0, D.TEAM_SIZE - dr.idx[i]);
    const lastHp = (i) => { const f = m.f[i]; return f; };
    let head;
    if (dr.draw || w < 0) head = 'Both squads wiped out together';
    else head = standing(w) + ' of ' + D.TEAM_SIZE + ' fighters standing · ' + esc(m.f[w].def.name) + ' finished on ' + hpTxt(m.f[w].hp, m.f[w].maxHp);
    const rows = dr.boutLog.map((bl) => bl.draw
      ? 'Bout ' + bl.bout + ': 🤝 <b>Draw</b> — ' + esc(bl.aName) + ' (' + bl.aHp + '/' + bl.aMaxHp + ' HP) & ' + esc(bl.bName) + ' (' + bl.bHp + '/' + bl.bMaxHp + ' HP) both out'
      : 'Bout ' + bl.bout + ': <b>' + esc(bl.winnerName) + '</b> (' + bl.winnerHp + '/' + bl.winnerMaxHp + ' HP left) def. ' + esc(bl.loserName));
    $('resRounds').innerHTML = '<div style="margin-bottom:6px"><b>' + head + '</b><br><small>' + esc(A.nick) + ': ' + standing(0) + ' left · ' + esc(B.nick) + ': ' + standing(1) + ' left</small></div>' + rows.join('<br>');
    const mEl = $('resMoney');
    if (dr.draw || w < 0) { mEl.textContent = '🤝 Draw — honours even!'; mEl.className = 'res-money'; }
    else { mEl.textContent = '🏆 Bragging rights to ' + b.draft.sides[w].nick + '!' + (mi < 0 ? '' : w === mi ? ' (that\'s you!)' : ''); mEl.className = 'res-money' + (mi < 0 ? '' : w === mi ? ' win' : ' lose'); }
    $('resBal').innerHTML = 'Balance: ' + save.coins + ' coins · no coins staked<div class="resnote">This screen stays until you tap Continue.</div>';
    window.__BB_last = { bet: b, winner: w, draw: !!dr.draw, boutLog: dr.boutLog, coinsAfter: save.coins, mp: true, fightId: b.fightId };
  }
  function draftResultDismiss() {
    draftResultLock = null; $('resultModal').classList.remove('draftres');
    match = null; show('betScreen');
    const r = mp && mp.room;
    if (r && bet && bet.draft && isHost() && r.phase === 'done' && r.fight && r.fight.id === bet.fightId) hostPickMatchup(false);
    renderBet(); renderRoom();
  }
  // page reloaded / rejoined after the series ended: rebuild the finished series from the shared seed + recorded votes and show the result
  function restoreDraftResult(room) {
    const f = room.fight; mp.fightId = f.id;
    try {
      const sides = f.draft.sides.map((sd) => D.reconstructSide(sd, !!f.draft.extreme));
      const m = Sim.createDraftMatch(sides[0].defs, sides[1].defs, f.seed, { extreme: !!f.draft.extreme, voteTicks: VOTE_TICKS, headless: true });
      let guard = 0;
      while (m.phase !== 'over' && guard++ < 400000) {
        if (m.phase === 'vote') { const v = f.votes && f.votes[m.draft.voteN - 1]; if (!v || !v.outcome) break; Sim.setVote(m, m.draft.voteN - 1, v.outcome); }
        Sim.step(m);
      }
      if (m.phase !== 'over') return;
      bet = { a: -1, b: -1, draft: { extreme: !!f.draft.extreme, sides }, arena: f.draft.arena, pick: -1, type: 'watch', stake: 0, odds: 0, seed: f.seed, mp: room.code, fightId: f.id, watch: true };
      match = m; resolved = true;
      document.body.classList.add('draftfight');
      show('fightScreen');
      renderDraftResult(bet, m); draftResultLock = f.id; $('resultModal').classList.add('draftres'); $('resultModal').classList.add('show'); renderMpResult();
    } catch (e) { /* fall back to lobby */ }
  }

  // ---------- v0.9.0 PvP Draft Tournament UI ----------
  let draftCacheKey = '', draftOfferDefs = [];
  // ---------- v0.9.2 Build-a-Brawler Duel UI & sticky Best-of-5 result ----------
  let duelLocal = { key: null, tab: 'stats', build: null, sigHolder: null };
  const dSettings = (d) => DU.cleanSettings(d && d.settings);
  const dSigFrom = (d) => dSettings(d).sigRound;
  function duelSettingsHtml(d, editable) {
    const st = dSettings(d), ext = !!d.extreme;
    const row = (key, lab, list, cur, fmt) => '<div class="dset"><span class="dl">' + lab + '</span><div class="dopts">' + list.map((v) => '<button type="button" class="dopt' + (v === cur ? ' on' : '') + '" data-dset="' + key + ':' + (v === null ? 'auto' : v) + '"' + (editable ? '' : ' disabled') + '>' + fmt(v) + '</button>').join('') + '</div></div>';
    const startCur = st.start === null ? (ext ? 200 : 100) : st.start;
    const sigOpts = []; for (let i = 1; i <= st.bestOf; i++) sigOpts.push(i);
    let h = '<div class="dsettings" id="duelSettings"><div class="dsh">⚙️ Match Settings ' + (editable ? '<small>(host)</small>' : '<small>(host sets these · read-only)</small>') + '</div>' +
      '<div class="dset"><span class="dl">Starting points</span><div class="dopts">' +
      (editable ? '<button type="button" class="dopt step" data-dstart="-10">−10</button>' : '') +
      DU.START_PRESETS.map((v) => '<button type="button" class="dopt' + (v === startCur ? ' on' : '') + '" data-dset="start:' + v + '"' + (editable ? '' : ' disabled') + '>' + v + '</button>').join('') +
      (editable ? '<button type="button" class="dopt step" data-dstart="10">+10</button>' : '') +
      '</div><small class="dcur">' + startCur + ' pts' + (st.start === null ? (ext ? ' (Extreme default)' : ' (default)') : '') + '</small></div>' +
      row('perRound', 'Points per round <small>(winner +X, loser +2X)</small>', DU.PER_PRESETS, st.perRound, (v) => '+' + v + ' / +' + v * 2) +
      row('time', 'Round time limit', DU.TIME_PRESETS, st.time, (v) => (v ? v + 's' : 'Off')) +
      row('bestOf', 'Rounds', DU.BO_PRESETS, st.bestOf, (v) => 'Best of ' + v) +
      row('shift', 'Max points moved between rounds', DU.SHIFT_PRESETS, st.shift, (v) => (v < 0 ? '∞' : String(v))) +
      row('sigRound', '🌟 Signature move from round', sigOpts, st.sigRound, (v) => 'R' + v) +
      '</div>';
    return h;
  }
  function bindDuelSettings(el, d) {
    el.querySelectorAll('[data-dset]').forEach((b) => { b.onclick = () => { const [k, v] = b.dataset.dset.split(':'); mpSend({ t: 'duel_settings', settings: { [k]: +v } }); }; });
    el.querySelectorAll('[data-dstart]').forEach((b) => { b.onclick = () => { const cur = DU.startPoints(dSettings(d), !!d.extreme); mpSend({ t: 'duel_settings', settings: { start: Math.max(10, Math.min(500, cur + +b.dataset.dstart)) } }); }; });
  }
  const duelSettingsLine = (d) => '<div class="dsetline" id="duelSetLine">⚙️ ' + esc(DU.settingsSummary(dSettings(d), !!d.extreme)) + '</div>';

  function duelBuildSummary(b) {
    if (!b) return '';
    const stObj = C.STYLES.find((x) => x.k === b.style) || C.STYLES[0];
    const wp = b.weapon && C.WEAPON[b.weapon] ? C.WEAPON[b.weapon].name : 'Bare hands';
    const q = DU.QUIRK_MAP[b.quirk] || DU.QUIRK_MAP.none;
    const st = b.stats || {};
    return '<b>' + esc(b.name || 'Brawler') + '</b>' +
      '<div>' + esc(stObj.n) + ' · ' + esc(wp) + '</div>' +
      '<div>' + q.icon + ' ' + esc(q.name) + '</div>' +
      '<div>💥' + (st.power || 0) + ' ⚡' + (st.speed || 0) + ' 🛡' + (st.defence || 0) + ' ❤️' + (st.hp || 0) + ' ✨' + (st.special || 0) + '</div>' +
      (b.sig ? '<div>🌟 ' + esc(b.sig.name) + '</div>' : '');
  }

  function renderDuelResult(b, m, w) {
    const [s0, s1] = b.duel.sides;
    const nextScores = b.duel.scores.slice();
    nextScores[w]++;
    const stg = dSettings(b.duel), seriesOver = nextScores[w] >= DU.winsNeeded(stg), per = stg.perRound;
    const last = m.roundLog[m.roundLog.length - 1] || { how: 'ko' };
    $('resTitle').textContent = seriesOver
      ? ('🏆 ' + b.duel.sides[w].nick + ' WINS THE DUEL ' + nextScores[0] + '–' + nextScores[1] + '!')
      : ('Round ' + b.duel.round + ': ' + b.duel.sides[w].nick + ' wins!');
    $('resRounds').innerHTML = '<div><b>Series score: ' + esc(s0.nick) + ' ' + nextScores[0] + ' – ' + nextScores[1] + ' ' + esc(s1.nick) + '</b> (Best of ' + stg.bestOf + ')</div>' +
      '<div style="margin-top:4px">' + esc(m.f[w].def.name) + (last.how === 'ko' ? ' won by K.O.!' : ' won on time!') + '</div>' +
      (!seriesOver ? '<div class="resnote">Between rounds: both get bonus points (winner +' + per + ', loser +' + per * 2 + ') · shift ' + (stg.shift < 0 ? 'unlimited' : 'up to ' + stg.shift + ' pts') + (b.duel.round + 1 === stg.sigRound ? ' · Next: forge your Round ' + stg.sigRound + ' Signature Move!' : '') + '</div>' : '') +
      '<div class="dsetline">⚙️ ' + esc(DU.settingsSummary(stg, !!b.duel.extreme)) + '</div>';
    const mi = b.duel.sides.findIndex((x) => x.pid === myPid);
    const mEl = $('resMoney');
    mEl.textContent = seriesOver
      ? ('👑 ' + b.duel.sides[w].nick + ' takes the Best-of-5 crown!' + (mi < 0 ? '' : w === mi ? ' (That\'s you!)' : ''))
      : (mi < 0 ? 'Bragging rights round' : w === mi ? '✅ You took Round ' + b.duel.round + '! (+' + per + ' bonus pts)' : '🎁 You lost Round ' + b.duel.round + ' (+' + per * 2 + ' bonus pts next!)');
    mEl.className = 'res-money' + (mi < 0 ? '' : w === mi ? ' win' : ' lose');
    $('resBal').textContent = 'Wallet untouched (' + save.coins + ' coins)';
    window.__BB_last = { bet: b, winner: w, duel: true, scores: nextScores, coinsAfter: save.coins, fightId: b.fightId };
  }

  function renderDuelFinalModal(room) {
    const d = room.duel; if (!d) return;
    const [p0, p1] = d.players;
    const wSide = d.winnerSide >= 0 ? d.winnerSide : (d.scores[0] >= d.scores[1] ? 0 : 1);
    const wNick = d.players[wSide] ? d.players[wSide].nick : 'Winner';
    $('resTitle').textContent = '🏆 ' + wNick + ' wins the Duel ' + d.scores[0] + '–' + d.scores[1] + '!';
    const rows = (d.history || []).map((h) => '<div class="dr-row"><span>R' + h.round + ': ' + esc(h.names[0]) + ' vs ' + esc(h.names[1]) + '</span><span>🏆 ' + esc(h.nicks[h.winner]) + ' (' + esc(h.how) + ')</span></div>').join('');
    const fb = d.finalBuilds || d.lastBuilds || {};
    const bHtml = (p0 && p1)
      ? '<div class="dr-builds"><div class="dr-bcard"><b>' + esc(p0.nick) + ' (Final)</b>' + duelBuildSummary(fb[p0.pid]) + '</div><div class="dr-bcard"><b>' + esc(p1.nick) + ' (Final)</b>' + duelBuildSummary(fb[p1.pid]) + '</div></div>'
      : '';
    $('resRounds').innerHTML = '<div class="duel-recap">' + rows + bHtml + '</div><div class="dsetline">⚙️ ' + esc(DU.settingsSummary(DU.cleanSettings(d.settings), !!d.extreme)) + '</div><div class="resnote">Tap Continue when you\'re ready. Bragging rights only — wallet untouched.</div>';
    const mi = d.players.findIndex((x) => x.pid === myPid);
    const mEl = $('resMoney');
    mEl.textContent = '👑 Best-of-5 Champion: ' + wNick + (mi < 0 ? '' : wSide === mi ? ' (You!)' : '');
    mEl.className = 'res-money' + (mi < 0 ? '' : wSide === mi ? ' win' : ' lose');
    $('resBal').textContent = 'Wallet untouched (' + save.coins + ' coins)';
  }

  function restoreDuelResult(room) {
    if (!room || !room.duel) return;
    bet = { duel: true, mp: room.code, watch: true };
    duelResultLock = 'done-' + room.round; duelResultSeries = room.duel.series || 0;
    renderDuelFinalModal(room);
    $('resultModal').classList.add('draftres');
    $('resultModal').classList.add('show');
    renderMpResult();
  }

  function duelClearResult() {
    duelResultLock = null; duelResultSeries = null;
    $('resultModal').classList.remove('draftres');
    $('resultModal').classList.remove('show');
    if (bet && bet.duel) { match = null; bet = null; }
  }

  function duelResultDismiss() {
    if (mp && mp.room && mp.room.duel && mp.room.phase === 'duel_done') duelDismissedSeries = mp.room.duel.series || 0;
    duelResultSeries = null;
    duelResultLock = null;
    $('resultModal').classList.remove('draftres');
    $('resultModal').classList.remove('show');
    match = null; bet = null;
    show('betScreen'); renderBet(); renderRoom();
  }

  function ensureDuelLocal(r) {
    const d = r.duel;
    const key = r.round + ':' + d.round + ':' + (d.extreme ? 1 : 0);
    if (duelLocal.key === key && duelLocal.build) return duelLocal;
    let base = d.youBuild ? JSON.parse(JSON.stringify(d.youBuild))
      : (d.lastBuilds && d.lastBuilds[myPid] ? JSON.parse(JSON.stringify(d.lastBuilds[myPid])) : DU.defaultBuild(meP() ? meP().nick : 'Player', (d.players.find((x) => x.pid === myPid) || {}).budget || DU.startPoints(dSettings(d), !!d.extreme)));
    base = DU.cleanBuild(base, (d.players.find((x) => x.pid === myPid) || {}).budget || (d.extreme ? 200 : 100), null, false);
    const sigHolder = {
      sigs: base.sig ? [JSON.parse(JSON.stringify(base.sig))] : [],
      forge: { mode: 'new' },
      forgeDraft: {
        slot: 0,
        g: base.sig ? JSON.parse(JSON.stringify(base.sig)) : C.newSigDraft({ sigs: [] }),
        re: false,
        named: !!(base.sig && base.sig.name),
      },
    };
    duelLocal = { key, tab: d.round === 3 && !base.sig ? 'sig' : 'stats', build: base, sigHolder };
    return duelLocal;
  }

  function renderDuel() {
    const UF = window.BBUF;
    const el = $('duelPanel'); if (!el) return;
    if (!mp || !mp.room || !mp.room.duel) { el.classList.remove('show'); return; }
    el.classList.add('show');
    const r = mp.room, d = r.duel;

    if (r.phase === 'duel_wait' || r.phase === 'duel_done') {
      const onCount = r.players.filter((p) => p.connected).length;
      const doneBanner = r.phase === 'duel_done'
        ? '<div class="duel-bonus">🏆 Last Duel finished ' + d.scores[0] + '–' + d.scores[1] + '! Ready for a fresh Best-of-5?</div>' : '';
      el.innerHTML =
        '<div class="duel-head"><b>🛠️ Build-a-Brawler Duel</b><span class="duel-score">Best of ' + dSettings(d).bestOf + '</span></div>' +
        doneBanner +
        '<div class="cnote" style="margin-bottom:8px">Build 1 custom fighter with <b>' + DU.startPoints(dSettings(d), !!d.extreme) + ' uncapped points</b>, any style (free), any weapon (Common 8 / Rare 16 / Legendary 24), 1 silly quirk, full Ultimate tactics &amp; a Signature Move from round ' + dSigFrom(d) + '. No coins staked!</div>' +
        '<label class="dext-toggle"><input type="checkbox" id="duelExtChk"' + (d.extreme ? ' checked' : '') + (isHost() ? '' : ' disabled') + '><span>⚡ <b>Extreme Mode</b> (200 build pts &amp; wild scaling)</span></label>' +
        (isHost()
          ? '<button class="bigbtn" id="duelStartBtn"' + (onCount < 2 ? ' disabled' : '') + '>' + (onCount < 2 ? 'Waiting for 2nd player…' : (r.phase === 'duel_done' ? '🔁 START NEW DUEL' : '⚔️ START DUEL (BEST OF ' + dSettings(d).bestOf + ')')) + '</button>'
          : '<div class="cnote center" style="margin-top:8px">Waiting for host to start the Duel…</div>');
      el.insertAdjacentHTML('beforeend', duelSettingsHtml(d, isHost()));
      bindDuelSettings(el, d);
      const chk = $('duelExtChk');
      if (chk && isHost()) chk.onchange = () => mpSend({ t: 'duel_opts', extreme: chk.checked });
      const sb = $('duelStartBtn');
      if (sb) sb.onclick = () => mpSend({ t: 'duel_start' });
      return;
    }

    if (r.phase === 'fighting') {
      el.innerHTML = '<div class="duel-head"><b>⚔️ Round ' + d.round + ' in progress!</b><span class="duel-score">' + d.scores[0] + ' – ' + d.scores[1] + '</span></div>';
      return;
    }

    const myInfo = (d.players || []).find((x) => x.pid === myPid);
    const oppInfo = (d.players || []).find((x) => x.pid !== myPid);
    if (!myInfo) {
      el.innerHTML = '<div class="duel-head"><b>👀 Spectating Duel R' + d.round + '</b><span class="duel-score">' + d.scores[0] + ' – ' + d.scores[1] + '</span></div><div class="cnote">Players are building their fighters…</div>';
      return;
    }

    const st = ensureDuelLocal(r);
    const b = st.build;
    const budget = myInfo.budget;
    const prevMine = d.round > 1 && d.lastBuilds ? d.lastBuilds[myPid] : null;
    const prevOpp = d.round > 1 && d.lastBuilds && oppInfo ? d.lastBuilds[oppInfo.pid] : null;
    const spent = DU.spentPoints(b);
    const left = budget - spent;
    const shift = prevMine ? DU.shiftUsed(prevMine, b) : 0;
    const sigFrom = dSigFrom(d), shiftLim = dSettings(d).shift, per = dSettings(d).perRound;
    const needSig = d.round >= sigFrom && (!b.sig || !String(b.sig.name || '').trim());
    const val = DU.validateBuild(b, budget, prevMine, d.round >= sigFrom, shiftLim);
    const isReady = !!myInfo.ready;

    let h = '<div class="duel-head"><b>🛠️ Round ' + d.round + ' / 5' + (d.extreme ? ' ⚡' : '') + '</b><span class="duel-score">' +
      esc(d.players[0].nick) + ' ' + d.scores[0] + ' – ' + d.scores[1] + ' ' + esc(d.players[1].nick) + '</span></div>';

    h += duelSettingsLine(d);
    if (d.round > 1 && d.lastBonus && d.lastBonus[myPid] !== undefined) {
      const lost = d.lastLoser === myPid;
      h += '<div class="duel-bonus">' + (lost ? '🎁 You lost' : '🏆 You won') + ' Round ' + (d.round - 1) + ' — +' + d.lastBonus[myPid] + ' bonus points! (Budget: ' + budget + ' pts · winner +' + per + ', loser +' + per * 2 + ')</div>';
    } else if (d.round > 1 && d.lastLoser === myPid) {
      h += '<div class="duel-bonus">🎁 You lost Round ' + (d.round - 1) + ' — bonus points added! (Budget: ' + budget + ' pts)</div>';
    }
    if (needSig) {
      h += '<div class="duel-bonus" id="duelSigHint" style="background:linear-gradient(#70254a,#4a1632);border-color:#ff7ab6">🌟 Signature Move unlocked! Open the <b>🌟 Sig</b> tab, name your move and press <b>FORGE IT!</b> — forge your signature move to ready up.</div>';
    }

    h += '<div class="duel-pts"><span class="bigpts' + (left < 0 ? ' over' : '') + '">Pts left: ' + left + ' / ' + budget + '</span>' +
      (prevMine ? '<span class="subpts' + (shiftLim >= 0 && shift > shiftLim ? ' over' : '') + '">Shift: ' + shift + ' / ' + (shiftLim < 0 ? '∞' : shiftLim) + '</span>' : '<span class="subpts">Uncapped · Dump all allowed!</span>') +
      '</div>';

    if (d.round === 1 || !prevOpp) {
      h += '<div class="duel-spy"><b>🕵️ Opponent Build: HIDDEN (Round 1)</b><div class="spy-row">Both builds are revealed once Round 1 begins.</div></div>';
    } else {
      h += '<div class="duel-spy"><b>🕵️ ' + esc(oppInfo.nick) + '\'s Round ' + (d.round - 1) + ' Build</b><div class="spy-row">' +
        duelBuildSummary(prevOpp) + '<div style="opacity:.75;margin-top:3px">Any changes they make now stay hidden until Round ' + d.round + ' starts.</div></div></div>';
    }

    const stObj = C.STYLES.find((x) => x.k === b.style) || C.STYLES[0];
    const qObj = DU.QUIRK_MAP[b.quirk] || DU.QUIRK_MAP.none;
    const wpObj = b.weapon && C.WEAPON[b.weapon];
    h += '<div class="duel-prev"><canvas id="duelPrevCv" width="152" height="152"></canvas><div class="dpmeta">' +
      '<input id="duelName" maxlength="16" value="' + esc(b.name) + '" placeholder="Fighter name"' + (isReady ? ' disabled' : '') + '>' +
      '<div class="dpsub">' + esc(stObj.n) + ' · ' + esc(wpObj ? wpObj.name : 'No weapon') + ' · ' + qObj.icon + ' ' + esc(qObj.name) + '</div>' +
      '</div></div>';

    const tabs = [
      ['stats', '📊 Stats'],
      ['gear', '⚔️ Style & Gear'],
      ['quirk', '🤪 Quirk'],
      ['tactics', '🧠 Tactics'],
      ['look', '🎨 Look'],
      ['sig', d.round >= sigFrom ? (b.sig ? '🌟 Sig ✅' : '🌟 Sig (!)') : '🔒 Sig (R' + sigFrom + ')'],
    ];
    h += '<div class="duel-tabs">' + tabs.map(([id, lab]) =>
      '<button type="button" data-dtab="' + id + '" class="' + (st.tab === id ? 'on' : '') + (id === 'sig' && needSig ? ' req' : '') + '">' + lab + '</button>'
    ).join('') + '</div>';

    if (st.tab === 'stats') {
      const slist = [
        ['power', '💥 Power'], ['speed', '⚡ Speed'], ['defence', '🛡 Defence'], ['hp', '❤️ HP'], ['special', '✨ Special'],
      ];
      h += slist.map(([k, lab]) => {
        const v = b.stats[k] || 0;
        return '<div class="duel-stat"><div class="sn">' + lab + ' <small data-dsval="' + k + '">' + v + '</small></div>' +
          '<div class="sbtns">' +
          '<button type="button" data-ds="' + k + ':-10"' + (isReady || v < 1 ? ' disabled' : '') + '>−10</button>' +
          '<button type="button" data-ds="' + k + ':-1"' + (isReady || v < 1 ? ' disabled' : '') + '>−1</button>' +
          '<button type="button" class="plus" data-ds="' + k + ':1"' + (isReady || left < 1 ? ' disabled' : '') + '>+1</button>' +
          '<button type="button" class="plus" data-ds="' + k + ':10"' + (isReady || left < 1 ? ' disabled' : '') + '>+10</button>' +
          '<button type="button" class="dump" data-dsdump="' + k + '"' + (isReady || left < 1 ? ' disabled' : '') + '>ALL</button>' +
          '</div></div>';
      }).join('');
      if (!prevMine) {
        h += '<div style="display:flex;gap:6px;margin-top:4px"><button type="button" class="smallbtn" id="duelBalBtn"' + (isReady ? ' disabled' : '') + '>⚖️ Even Split</button><button type="button" class="smallbtn" id="duelZeroBtn"' + (isReady ? ' disabled' : '') + '>🧹 Zero Stats</button></div>';
      }
    } else if (st.tab === 'gear') {
      const styles = C.STYLES.filter((x) => !x.legacy);
      h += '<label class="clab">Fighting Style (all free · 0 pts)</label><div class="chiprow">' +
        styles.map((x) => '<button type="button" class="chip' + (b.style === x.k ? ' sel' : '') + '" data-dstyle="' + x.k + '"' + (isReady ? ' disabled' : '') + '>' + esc(x.n) + '</button>').join('') + '</div>';
      h += '<label class="clab" style="margin-top:8px">Weapon (Common 8 · Rare 16 · Legendary 24 pts)</label><div class="duel-wlist">' +
        '<button type="button" class="duel-wcard' + (!b.weapon ? ' on' : '') + '" data-dwp=""' + (isReady ? ' disabled' : '') + '><div class="wn">✊ Bare Hands</div><div class="wc">0 pts</div></button>' +
        C.WEAPONS.map((w) => '<button type="button" class="duel-wcard' + (b.weapon === w.id ? ' on' : '') + '" data-dwp="' + w.id + '"' + (isReady ? ' disabled' : '') + '>' +
          '<div class="wn"><span class="wt ' + w.r + '">' + w.r + '</span>' + esc(w.name) + '</div><div class="wc">' + DU.weaponCost(w.id) + ' pts</div></button>').join('') + '</div>';
    } else if (st.tab === 'quirk') {
      h += '<div class="duel-qgrid">' + DU.QUIRKS.map((q) =>
        '<button type="button" class="duel-qcard' + (b.quirk === q.id ? ' on' : '') + '" data-dqrk="' + q.id + '"' + (isReady ? ' disabled' : '') + '>' +
        '<div class="qh"><span>' + q.icon + ' ' + esc(q.name) + '</span><span class="qc">' + q.cost + ' pts</span></div>' +
        '<div class="qd">' + esc(q.desc) + '</div></button>'
      ).join('') + '</div>';
    } else if (st.tab === 'tactics') {
      h += '<label class="clab">Stance</label><div class="chiprow">' +
        Object.keys(UF.STANCES).map((k) => { const x = UF.STANCES[k]; return '<button type="button" class="chip' + (b.stance === k ? ' sel' : '') + '" data-duf="stance:' + k + '"' + (isReady ? ' disabled' : '') + '>' + x.icon + ' ' + esc(x.n) + '</button>'; }).join('') + '</div>' +
        '<div class="cnote">' + esc((UF.STANCES[b.stance] || {}).d || '') + '</div>';
      h += '<label class="clab">Personality</label><div class="chiprow">' +
        Object.keys(UF.PERS).map((k) => { const x = UF.PERS[k]; return '<button type="button" class="chip' + (b.pers === k ? ' sel' : '') + '" data-duf="pers:' + k + '"' + (isReady ? ' disabled' : '') + '>' + x.icon + ' ' + esc(x.n) + '</button>'; }).join('') + '</div>' +
        '<div class="cnote">' + esc((UF.PERS[b.pers] || {}).d || '') + '</div>';
      h += '<label class="clab">Pre-Fight Tactic</label><div class="chiprow">' +
        Object.keys(UF.TACTICS).map((k) => { const x = UF.TACTICS[k]; return '<button type="button" class="chip' + (b.tactic === k ? ' sel' : '') + '" data-duf="tactic:' + k + '"' + (isReady ? ' disabled' : '') + '>' + x.icon + ' ' + esc(x.n) + '</button>'; }).join('') + '</div>' +
        '<div class="cnote">' + esc((UF.TACTICS[b.tactic] || {}).d || '') + '</div>';
      h += '<label class="clab">AI Sliders</label>' +
        [['ag', 'Defensive ↔ Aggressive'], ['far', 'Close ↔ Keep Away'], ['risk', 'Safe ↔ Risky']].map(([k, lab]) =>
          '<div class="ufslider"><span>' + lab + ' <b>' + b[k] + '%</b></span><input type="range" min="0" max="100" value="' + b[k] + '" data-dsl="' + k + '"' + (isReady ? ' disabled' : '') + '></div>'
        ).join('');
      h += '<label class="clab">Battle Plan (up to 4 IF / THEN rules)</label>' +
        (b.rules || []).map((rl, i) =>
          '<div class="rule-row"><select data-drif="' + i + '"' + (isReady ? ' disabled' : '') + '>' + UF.IFS.map((x) => '<option value="' + x[0] + '"' + (rl.if === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>' +
          '<select data-drth="' + i + '"' + (isReady ? ' disabled' : '') + '>' + UF.THENS.map((x) => '<option value="' + x[0] + '"' + (rl.then === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>').join('') + '</select>' +
          '<button type="button" class="smallbtn" data-drdel="' + i + '"' + (isReady ? ' disabled' : '') + '>✕</button></div>'
        ).join('') +
        ((b.rules || []).length < 4 ? '<button type="button" class="smallbtn wide" id="duelAddRule"' + (isReady ? ' disabled' : '') + '>+ Add IF/THEN Rule</button>' : '');
    } else if (st.tab === 'look') {
      const L = b.look || {};
      const swRow = (k, list, cur) => '<div class="chiprow">' + list.map((col) => '<button type="button" class="sw' + (cur === col ? ' sel' : '') + '" data-dlk="' + k + ':' + col + '" style="background:' + col + '"' + (isReady ? ' disabled' : '') + '></button>').join('') + '</div>';
      const chRow = (k, list, cur) => '<div class="chiprow">' + list.map((o) => '<button type="button" class="chip' + (cur === o[0] ? ' sel' : '') + '" data-dlk="' + k + ':' + o[0] + '"' + (isReady ? ' disabled' : '') + '>' + esc(o[1]) + '</button>').join('') + '</div>';
      h += '<label class="clab">Skin</label>' + swRow('skin', C.SKINS, L.skin) +
        '<label class="clab">Hair</label>' + chRow('hair', C.LOOK.hair, L.hair) + swRow('hairCol', C.HAIRS, L.hairCol) +
        '<label class="clab">Face</label>' + chRow('face', C.LOOK.face, L.face) +
        '<label class="clab">Top</label>' + chRow('top', C.LOOK.top, L.top) +
        '<label class="clab">Bottom</label>' + chRow('bottom', C.LOOK.bottom, L.bottom) +
        '<label class="clab">Main &amp; Accent Colours</label>' + swRow('main', C.COLOURS, L.main) + swRow('accent', C.COLOURS, L.accent) +
        '<label class="clab">Accessories</label><div class="chiprow">' + C.LOOK.acc.map((a) => '<button type="button" class="chip' + (L.acc && L.acc[a[0]] ? ' sel' : '') + '" data-dacc="' + a[0] + '"' + (isReady ? ' disabled' : '') + '>' + esc(a[1]) + '</button>').join('') + '</div>';
    } else if (st.tab === 'sig') {
      if (d.round < sigFrom) {
        h += '<div class="cnote center" style="padding:14px 4px">🔒 Signature Move unlocks before <b>Round ' + sigFrom + '</b>! Both players forge a custom ultimate used from Round ' + sigFrom + ' onwards.</div>';
      } else {
        if (b.sig) {
          h += '<div class="duel-bonus">🌟 Forged: <b>' + esc(b.sig.name) + '</b> (' + esc(b.sig.shape) + ' · ' + esc(b.sig.element) + ') — active from Round ' + sigFrom + '!</div>';
        }
        if (!st.sigHolder.forge) st.sigHolder.forge = { mode: 'new' };
        if (!st.sigHolder.forgeDraft) {
          st.sigHolder.forgeDraft = { slot: 0, g: b.sig ? JSON.parse(JSON.stringify(b.sig)) : C.newSigDraft({ sigs: [] }), re: false, named: !!(b.sig && b.sig.name) };
        }
        h += '<div class="cnote dforge-note" id="duelForgeNote">🌟 <b>Signature power points</b> are the move\'s own ' + C.BUDGET + '-point pool — separate from your build points and free. Your move starts with all ' + C.BUDGET + ' already spread across its stats; tap <b>−</b> on one to free points, then <b>+</b> on another.</div>';
        h += forgeHtml(st.sigHolder).replace('>Power points <span', '>🌟 Signature power <span').replace(' of ' + C.BUDGET + ' left</span>', ' of ' + C.BUDGET + ' left to assign</span>');
      }
    }

    if (!val.ok) h += '<div class="customerr" id="duelReadyHint" style="display:block;margin-top:6px">⚠️ ' + esc(val.msg) + '</div>';
    else if (needSig) h += '';
    h += '<div class="duel-ready-row">' +
      (isReady
        ? '<button type="button" class="bigbtn" id="duelUnreadyBtn" style="background:linear-gradient(#52418a,#342761)">⏳ READY · Waiting for ' + esc(oppInfo ? oppInfo.nick : 'opponent') + ' (Tap to edit)</button>'
        : '<button type="button" class="bigbtn" id="duelReadyBtn"' + (val.ok ? '' : ' disabled') + '>' + (needSig ? '🔒 FORGE YOUR SIGNATURE MOVE TO READY UP' : '✅ READY — LOCK ROUND ' + d.round + '!') + '</button>') +
      '</div>';
    if (isHost()) h += '<button type="button" class="skipbtn" id="duelCancelBtn">← Back to Duel Lobby</button>';

    el.innerHTML = h;

    const pcv = $('duelPrevCv');
    if (pcv) {
      const pctx = pcv.getContext('2d');
      pctx.clearRect(0, 0, pcv.width, pcv.height);
      const def = DU.buildDuelDef(b, '', !!d.extreme);
      Art.drawFighter(pctx, def, Art.POSES.idle, 76, 136, 0.62 / ((def.look && def.look.height) || 1), 1, { alpha: 1, shadowY: 136, time: 0 });
    }

    const nmIn = $('duelName');
    if (nmIn) nmIn.oninput = (e) => { b.name = e.target.value.replace(/[^\w '\-.!]/g, '').slice(0, 16); };
    el.querySelectorAll('[data-dtab]').forEach((btn) => { btn.onclick = () => { st.tab = btn.dataset.dtab; renderDuel(); }; });
    el.querySelectorAll('[data-ds]').forEach((btn) => {
      btn.onclick = () => {
        const [k, delta] = btn.dataset.ds.split(':');
        const dlt = +delta;
        const cur = b.stats[k] || 0;
        const next = dlt > 0 ? cur + Math.min(dlt, Math.max(0, left)) : Math.max(0, cur + dlt);
        b.stats[k] = next; renderDuel();
      };
    });
    el.querySelectorAll('[data-dsdump]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.dsdump;
        b.stats[k] = (b.stats[k] || 0) + Math.max(0, left);
        renderDuel();
      };
    });
    if ($('duelBalBtn')) $('duelBalBtn').onclick = () => {
      const rem = Math.max(0, budget - DU.weaponCost(b.weapon) - DU.quirkCost(b.quirk));
      const each = Math.floor(rem / 5); let ex = rem - each * 5;
      ['power', 'speed', 'defence', 'hp', 'special'].forEach((k) => { b.stats[k] = each + (ex-- > 0 ? 1 : 0); });
      renderDuel();
    };
    if ($('duelZeroBtn')) $('duelZeroBtn').onclick = () => {
      ['power', 'speed', 'defence', 'hp', 'special'].forEach((k) => { b.stats[k] = 0; });
      renderDuel();
    };
    el.querySelectorAll('[data-dstyle]').forEach((btn) => { btn.onclick = () => { b.style = btn.dataset.dstyle; renderDuel(); }; });
    el.querySelectorAll('[data-dwp]').forEach((btn) => { btn.onclick = () => { b.weapon = btn.dataset.dwp; renderDuel(); }; });
    el.querySelectorAll('[data-dqrk]').forEach((btn) => { btn.onclick = () => { b.quirk = btn.dataset.dqrk; renderDuel(); }; });
    el.querySelectorAll('[data-duf]').forEach((btn) => { btn.onclick = () => { const [k, v] = btn.dataset.duf.split(':'); b[k] = v; renderDuel(); }; });
    el.querySelectorAll('[data-dsl]').forEach((inp) => { inp.oninput = () => { b[inp.dataset.dsl] = +inp.value; renderDuel(); }; });
    el.querySelectorAll('[data-drif]').forEach((sel) => { sel.onchange = () => { b.rules[+sel.dataset.drif].if = sel.value; renderDuel(); }; });
    el.querySelectorAll('[data-drth]').forEach((sel) => { sel.onchange = () => { b.rules[+sel.dataset.drth].then = sel.value; renderDuel(); }; });
    el.querySelectorAll('[data-drdel]').forEach((btn) => { btn.onclick = () => { b.rules.splice(+btn.dataset.drdel, 1); renderDuel(); }; });
    if ($('duelAddRule')) $('duelAddRule').onclick = () => { b.rules.push({ if: UF.IFS[0][0], then: UF.THENS[0][0] }); renderDuel(); };
    el.querySelectorAll('[data-dlk]').forEach((btn) => { btn.onclick = () => { const [k, v] = btn.dataset.dlk.split(':'); b.look[k] = v; renderDuel(); }; });
    el.querySelectorAll('[data-dacc]').forEach((btn) => { btn.onclick = () => { const k = btn.dataset.dacc; b.look.acc = b.look.acc || {}; b.look.acc[k] = !b.look.acc[k]; renderDuel(); }; });

    if (st.tab === 'sig' && d.round >= sigFrom) {
      bindForge(el, st.sigHolder, () => {
        if (st.sigHolder.sigs && st.sigHolder.sigs[0]) {
          b.sig = JSON.parse(JSON.stringify(st.sigHolder.sigs[0]));
        }
        renderDuel();
      });
    }

    if ($('duelReadyBtn')) $('duelReadyBtn').onclick = () => {
      if (!val.ok) return;
      mpSend({ t: 'duel_ready', build: DU.cleanBuild(b, budget, prevMine, d.round >= sigFrom) });
    };
    if ($('duelUnreadyBtn')) $('duelUnreadyBtn').onclick = () => mpSend({ t: 'duel_unready' });
    if ($('duelCancelBtn')) $('duelCancelBtn').onclick = () => mpSend({ t: 'duel_cancel' });
  }

  function renderDraft() {
    const el = $('draftPanel'); if (!el) return;
    if (!mp || !mp.room || !mp.room.draft) { el.innerHTML = ''; draftOfferDefs = []; return; }
    const r = mp.room, dr = r.draft, ext = !!dr.extreme;
    const key = r.round + '|' + r.phase + '|' + (ext ? 1 : 0) + '|' + (r.players.filter((p) => p.connected).length) + '|' +
      JSON.stringify(dr.progress || []) + '|' + (dr.you ? dr.you.step : 'spec') + '|' + (isHost() ? 1 : 0);
    if (key === draftCacheKey && el.innerHTML) return;
    draftCacheKey = key;
    draftOfferDefs = [];

    if (r.phase === 'draft_wait') {
      const on = r.players.filter((p) => p.connected);
      const canStart = isHost() && on.length >= 2;
      el.innerHTML =
        '<div class="dhead"><h3>⚔️ PvP Draft Tournament' + (ext ? '<span class="dextpill">⚡ EXTREME</span>' : '') + '</h3>' +
        '<div class="dsub">No coin stakes · bragging rights only · wallet untouched</div></div>' +
        '<button type="button" class="dextcard' + (ext ? ' on' : '') + '" id="draftExtremeToggle"' + (isHost() ? '' : ' disabled') + '>' +
          '<div><b>⚡ Extreme Mode</b><small>' + (ext ? 'ON: insane 55–99 max stats + overdrive visuals!' : 'OFF: normal stats. Tap to crank fighters way past normal caps.') + '</small></div>' +
          '<span class="dextsw">' + (ext ? 'ON' : 'OFF') + '</span>' +
        '</button>' +
        '<div class="drules">' +
          '<div>🃏 <b>Hidden simultaneous draft:</b> pick 1 of 3 fighters × 5, then 1 of 3 team relics × 3.</div>' +
          '<div>⚔️ <b>Winner stays on:</b> winner keeps exact current HP (no heal) into the next bout.</div>' +
          '<div>🎲 <b>100% seeded & fair:</b> both teams reveal when the fight starts, fresh server seed.</div>' +
        '</div>' +
        (isHost()
          ? '<button id="draftStartBtn" class="bigbtn"' + (canStart ? '' : ' disabled') + '>' + (canStart ? (ext ? '⚡ START EXTREME DRAFT!' : '⚔️ START DRAFT!') : 'Waiting for 2nd player… (' + on.length + '/2)') + '</button>'
          : '<div class="dwait"><b>Waiting for host to start the draft…</b><small>' + (ext ? '⚡ Extreme Mode is ON!' : 'Normal Mode') + '</small></div>') +
        fvfRecordHtml();
      const tog = $('draftExtremeToggle');
      if (tog && isHost()) tog.onclick = () => mpSend({ t: 'draft_opts', extreme: !ext });
      const sb = $('draftStartBtn');
      if (sb) sb.onclick = () => mpSend({ t: 'draft_start' });
      return;
    }

    if (r.phase === 'drafting') {
      const you = dr.you, opp = (dr.progress || []).find((x) => x.pid !== myPid);
      const oppOff = opp && !opp.connected;
      const oppTxt = !opp ? 'Waiting…' : oppOff ? ('⚠️ ' + esc(opp.nick) + ' disconnected — waiting for reconnect…') : opp.done ? ('✅ ' + esc(opp.nick) + ' is ready!') : (opp.step < 5 ? ('🤫 ' + esc(opp.nick) + ': picking fighter ' + (opp.step + 1) + '/5…') : ('🤫 ' + esc(opp.nick) + ': picking relic ' + (opp.step - 4) + '/3…'));
      const oppBar = '<div class="doppbar' + (oppOff ? ' warn' : '') + '"><span>' + oppTxt + '</span>' + (isHost() && oppOff ? '<button id="draftCancelBtn" class="smallbtn">Cancel</button>' : '') + '</div>';

      if (!you) {
        el.innerHTML = '<div class="dhead"><h3>⚔️ Draft in progress' + (ext ? '<span class="dextpill">⚡ EXTREME</span>' : '') + '</h3></div>' +
          '<div class="dwait"><b>👀 Spectating</b><small>The first 2 players are drafting their squads. You\'ll watch the tournament live!</small></div>' + oppBar;
        return;
      }

      const myFighters = [], myRelics = [];
      for (let i = 0; i < you.fighterChoices.length; i++) {
        const of = D.genFighterOffer(you.offerSeeds[i], ext);
        myFighters.push(of[you.fighterChoices[i]] || of[0]);
      }
      for (let i = 0; i < you.relicChoices.length; i++) {
        const of = D.genRelicOffer(you.offerSeeds[D.TEAM_SIZE + i], myRelics);
        const rel = of[you.relicChoices[i]] || of[0];
        if (rel) myRelics.push(rel.id);
      }

      const tray = '<div class="dtray"><div class="dtray-t"><span>Your Squad (' + myFighters.length + '/5)</span><span>Relics (' + myRelics.length + '/3)</span></div><div class="dtray-list">' +
        (myFighters.length ? myFighters.map((f, i) => '<span class="dchip">' + (i + 1) + '. ' + esc(f.name) + '</span>').join('') : '<span class="dchip" style="opacity:.6">No fighters yet</span>') +
        myRelics.map((id) => '<span class="dchip rel">' + D.RELIC_MAP[id].icon + ' ' + esc(D.RELIC_MAP[id].name) + '</span>').join('') +
        '</div></div>';

      if (you.step >= D.TOTAL_STEPS) {
        el.innerHTML = '<div class="dhead"><h3>✅ Squad Locked!' + (ext ? '<span class="dextpill">⚡ EXTREME</span>' : '') + '</h3></div>' + oppBar +
          '<div class="dwait"><b>Waiting for ' + esc(opp ? opp.nick : 'opponent') + '…</b><small>Both teams reveal the instant they finish!</small></div>' + tray;
        const cb = $('draftCancelBtn'); if (cb) cb.onclick = () => mpSend({ t: 'draft_cancel' });
        return;
      }

      if (you.step < D.TEAM_SIZE) {
        const offers = D.genFighterOffer(you.offerSeeds[you.step], ext);
        draftOfferDefs = offers.map((sp) => D.buildDraftDef(sp, [], ''));
        el.innerHTML =
          '<div class="dhead"><h3>Pick Fighter ' + (you.step + 1) + ' of ' + D.TEAM_SIZE + (ext ? '<span class="dextpill">⚡ EXTREME</span>' : '') + '</h3>' +
          '<div class="dsub">Hidden from opponent · tap a fighter to draft</div></div>' + oppBar +
          '<div class="doffers">' + offers.map((sp, i) => {
            const W = C.WEAPON[sp.weapon], rc = W ? C.RARITY[W.r][1] : '#9aa3b5';
            const st = draftOfferDefs[i].stats;
            return '<button type="button" class="dcard' + (ext ? ' ext' : '') + '" data-dpick="' + i + '">' +
              '<canvas class="dcv" data-dcv="' + i + '" width="148" height="168"></canvas>' +
              '<div class="dinfo"><div class="dname">' + esc(sp.name) + '</div>' +
              '<div class="dmeta"><span>' + esc(sp.styleName) + '</span>' + (W ? '<span class="dwpn" style="color:' + rc + '">' + esc(W.name) + '</span>' : '') + '</div>' +
              '<div class="dstats"><span class="dst">POW ' + st.power + '</span><span class="dst">SPD ' + st.speed + '</span><span class="dst">DEF ' + st.defence + '</span><span class="dst">HP ' + st.hp + '</span><span class="dst">SPC ' + st.special + '</span></div>' +
              '</div></button>';
          }).join('') + '</div>' + tray;
        el.querySelectorAll('[data-dpick]').forEach((b) => { b.onclick = () => mpSend({ t: 'draft_pick', step: you.step, choice: +b.dataset.dpick }); });
        const cb = $('draftCancelBtn'); if (cb) cb.onclick = () => mpSend({ t: 'draft_cancel' });
        drawDraftCanvases(performance.now() / 1000);
        return;
      }

      const rStep = you.step - D.TEAM_SIZE;
      const roffers = D.genRelicOffer(you.offerSeeds[you.step], myRelics);
      el.innerHTML =
        '<div class="dhead"><h3>Pick Team Relic ' + (rStep + 1) + ' of ' + D.RELIC_COUNT + (ext ? '<span class="dextpill">⚡ EXTREME</span>' : '') + '</h3>' +
        '<div class="dsub">Buffs your whole 5-fighter squad!</div></div>' + oppBar +
        '<div class="doffers">' + roffers.map((rel, i) =>
          '<button type="button" class="rcard" data-rpick="' + i + '">' +
            '<div class="rico" style="color:' + rel.col + '">' + rel.icon + '</div>' +
            '<div class="rinfo"><b style="color:' + rel.col + '">' + esc(rel.name) + '</b><small>' + esc(rel.desc) + '</small></div>' +
          '</button>'
        ).join('') + '</div>' + tray;
      el.querySelectorAll('[data-rpick]').forEach((b) => { b.onclick = () => mpSend({ t: 'draft_pick', step: you.step, choice: +b.dataset.rpick }); });
      const cb = $('draftCancelBtn'); if (cb) cb.onclick = () => mpSend({ t: 'draft_cancel' });
      return;
    }

    el.innerHTML = '<div class="dwait"><b>⚔️ Draft Tournament in progress</b><small>Fight is live!</small></div>';
  }

  function drawDraftCanvases(time) {
    if (!draftOfferDefs.length) return;
    document.querySelectorAll('#draftPanel canvas[data-dcv]').forEach((c) => {
      const idx = +c.dataset.dcv, d = draftOfferDefs[idx]; if (!d) return;
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      const fake = { def: d, state: 'idle', side: idx, phase: '', t: 0, hp: 100, maxHp: 100, meter: 0, walked: 0, face: 1 };
      const pose = Art.targetPose(fake, time + idx * 0.7, 0, null);
      const sc = 0.62 / (d.look.height || 1);
      Art.drawFighter(g, d, pose, c.width / 2, c.height - 14, sc, 1, { time: time + idx * 0.7, shadowY: c.height - 14 });
    });
  }
  function renderFvf() {
    const el = $('fvfPanel'); if (!mp || !mp.room) return;
    const me = meP(), mine = myFighters(), r = mp.room, ready = r.players.filter((p) => p.connected && p.hasFighter).length;
    let h = '<h3>🥊 Fighter vs Fighter</h3><div class="cnote center">Bring your own fighter. Same seed, same sim, live on both phones. Bragging rights only, no coins change hands. The first two fighters in, fight.</div>';
    if (me && me.bet) h += '<div class="cnote center big">' + (me.bet.watch ? '👀 You\'re watching this one.' : '🔒 Your fighter is in! ' + (ready < 2 ? 'Waiting for an opponent…' : 'Waiting for everyone to be ready…')) + '</div><button class="smallbtn wide" id="fvfUndo">↩ Change</button>';
    else h += mine.map((f) => '<button class="fvfpick" data-fvf="' + f.kind + '"><span><b>' + esc(f.name) + '</b><small>' + esc(f.sub) + '</small></span></button>').join('') +
      (mine.length ? '' : '<div class="cnote center">No fighter saved yet. Leave the room and make one in Ultimate Fighter or Champion Mode, or just watch.</div>') + '<button class="smallbtn wide" id="fvfWatch">👀 Just watch</button>';
    el.innerHTML = h + fvfRecordHtml();
    el.querySelectorAll('[data-fvf]').forEach((b) => { b.onclick = () => mpSend({ t: 'fighter', spec: specOf(b.dataset.fvf) }); });
    if ($('fvfWatch')) $('fvfWatch').onclick = () => mpSend({ t: 'bet', watch: true });
    if ($('fvfUndo')) $('fvfUndo').onclick = () => mpSend({ t: 'unbet' });
  }

  // ---------- v0.6 Ultimate Fighter (career mode) ----------
  const U = window.BBUF;
  if (save.uf === undefined) save.uf = null;
  if (!save.ufBoard) save.ufBoard = [];
  if (!save.ufBest) save.ufBest = { rank: 0, wins: 0, score: 0 };
  if (!save.ufL8) { save.ufL8 = 1; if (save.ufBest.rank) save.ufBest.rank = 0; if (save.uf && !save.uf.l8) { const m = U.migrate8(save.uf, Date.now(), Math.random); if (m) { ufBestUpdate(save.uf); migrateNote = 'The Ultimate Fighter ladder is now 200 places long and much steeper, with tougher opponents near the top. ' + esc(save.uf.name) + ' has been re-seeded from #' + m.from + ' to <b>#' + m.to + '</b> based on their stats. Train hard in the new camps, the climb takes days now.'; persist(); } } }
  let ufView = 'career', ufDraft = null, ufWin = null, ufTimer = null, ufQStat = 'power', ufCampMode = 'long', ufMins = 240;
  const ufPose = { a: null, b: null };
  const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + 'h ' + String(m).padStart(2, '0') + 'm ' : m + ':') + String(x).padStart(2, '0') + (h ? 's' : ''); };
  function ufNewDraft() { const d = newDraft(); return { name: '', style: d.style, look: d.look, stats: { power: 5, speed: 5, defence: 5, hp: 5, special: 5 }, ag: 55, far: 40, risk: 50, rules: [{ if: 'hpLow', then: 'defensive' }, { if: 'manaFull', then: 'special' }], stance: 'tiger', pers: 'calm' }; }
  const ufLeft = (d) => U.START_PTS - C.STAT_KEYS.reduce((t, k) => t + d.stats[k], 0);
  // ---------- v0.8.2 fighter slots (5 per mode, one shared coin wallet) ----------
  const SLOT_N = 5;
  let slotDel = null;
  const slotKey = (m) => (m === 'uf' ? 'uf' : 'champ');
  function slotRetire(m, c, why) {
    const k = m === 'uf' ? 'ufRetired' : 'champRetired'; if (!Array.isArray(save[k])) save[k] = [];
    let snap; try { snap = JSON.parse(JSON.stringify(c)); } catch (e) { return; }
    delete snap.pending; snap._why = why; snap._t = Date.now();
    save[k].unshift(snap); save[k].length = Math.min(save[k].length, 30);
  }
  function initSlots() {
    const fix = (a) => { const o = Array.isArray(a) ? a.slice(0, SLOT_N) : []; while (o.length < SLOT_N) o.push(null); return o.map((x) => (x && typeof x === 'object' ? x : null)); };
    const same = (a, b) => { try { return JSON.stringify(a || null) === JSON.stringify(b || null); } catch (e) { return false; } };
    [['champ', 'champSlots', 'champActive', 'champRetired'], ['uf', 'ufSlots', 'ufActive', 'ufRetired']].forEach(([k, sk, ak, rk]) => {
      if (!Array.isArray(save[rk])) save[rk] = [];
      if (!Array.isArray(save[sk])) { save[sk] = [save[k] && typeof save[k] === 'object' ? save[k] : null, null, null, null, null]; save[ak] = 0; }
      else {
        save[sk] = fix(save[sk]);
        let a = save[ak] | 0; if (a < 0 || a >= SLOT_N) a = 0; save[ak] = a;
        // the active fighter mirror wins if something edited it directly
        if (!same(save[k], save[sk][a])) save[sk][a] = save[k] && typeof save[k] === 'object' ? save[k] : null;
      }
      save[k] = save[sk][save[ak]];
    });
  }
  initSlots();
  function slotSelect(m, i) {
    syncSlots();
    if (m === 'uf') { save.ufActive = i; save.uf = save.ufSlots[i]; } else { save.champActive = i; save.champ = save.champSlots[i]; }
    persist();
  }
  function slotPortrait(look, w, h) { const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const g = cv.getContext('2d'); g.scale(2, 2); try { Art.drawFighter(g, { look }, Art.POSES.idle, w / 2, h - 6, 0.62 / ((look && look.height) || 1), 1, {}); } catch (e) { /* ignore */ } return cv.toDataURL(); }
  function slotInfo(m, c, now) {
    if (m === 'uf') {
      const live = U.capped(U.effStats(c, now));
      return { line: '🪜 Rank <b>#' + c.rank + '</b> · best #' + c.best, sub: c.wins + 'W-' + c.losses + 'L · ' + esc(U.evoTitle(c)), stats: live, tag: c.train ? (c.train.end <= now ? '🏋 training done!' : '🏋 training · ' + fmtLeft(c.train.end - now) + ' left') : '' };
    }
    const sigs = (c.sigs || []).length || (c.sig ? 1 : 0);
    return { line: '🔥 <b>' + c.wins + '</b> win streak', sub: (c.weapon ? '🗡 ' + esc((C.WEAPON && C.WEAPON[c.weapon] && C.WEAPON[c.weapon].name) || c.weapon) + ' · ' : '') + sigs + ' signature' + (sigs === 1 ? '' : 's'), stats: c.stats, tag: c.pending ? '⚔ fight in progress' : '' };
  }
  const slotStatLine = (st) => C.STAT_KEYS.map((k) => k.slice(0, 3).toUpperCase() + ' ' + Math.round((st && st[k]) || 0)).join(' · ');
  function renderSlots(el, m) {
    const now = Date.now(), slots = m === 'uf' ? save.ufSlots : save.champSlots, act = m === 'uf' ? save.ufActive : save.champActive, ret = m === 'uf' ? save.ufRetired : save.champRetired;
    const used = slots.filter(Boolean).length;
    if (m === 'uf') $('ufHead').textContent = '🥊 Fighter slots'; else $('champHead').textContent = '👑 Champion slots';
    el.innerHTML = '<div class="slotintro">' + used + '/' + SLOT_N + ' slots used · one shared coin wallet</div>' + slots.map((c, i) => {
      if (!c) return '<button class="slotcard empty" data-slotnew="' + i + '"><span class="slotno">Slot ' + (i + 1) + '</span><span class="slotplus">＋</span><b>Create fighter</b></button>';
      const inf = slotInfo(m, c, now), del = slotDel === m + i;
      return '<div class="slotcard' + (i === act ? ' cur' : '') + '" data-slot="' + i + '"><span class="slotno">Slot ' + (i + 1) + (i === act ? ' · last played' : '') + '</span>' +
        '<div class="slotrow"><img class="slotpic" alt="" src="' + slotPortrait(C.lookOf(c), 84, 100) + '"><div class="slotinfo"><b class="slotname">' + esc(c.name) + '</b><div>' + inf.line + '</div><div class="slotsub">' + inf.sub + '</div><div class="slotstats">' + slotStatLine(inf.stats) + '</div>' + (inf.tag ? '<div class="slottag"' + (m === 'uf' && c.train ? ' data-traintag="' + i + '"' : '') + '>' + inf.tag + '</div>' : '') + '</div></div>' +
        (del ? '<div class="slotconfirm">Delete <b>' + esc(c.name) + '</b>? They move to the Retired gallery and this slot is freed.<div class="slotbtns"><button class="smallbtn danger" data-slotyes="' + i + '">Yes, delete</button><button class="smallbtn" data-slotno="1">Keep</button></div></div>'
          : '<div class="slotbtns"><button class="slotplay" data-slotplay="' + i + '">▶ ' + (m === 'uf' ? 'Continue career' : 'Continue run') + '</button><button class="smallbtn slotdel" data-slotdel="' + i + '">🗑</button></div>') + '</div>';
    }).join('') + '<button class="smallbtn wide" id="slotRetired">🏛 Retired gallery (' + ret.length + ')</button>';
    el.querySelectorAll('[data-slotplay]').forEach((b) => { b.onclick = () => { slotDel = null; slotSelect(m, +b.dataset.slotplay); if (m === 'uf') openUf('career'); else openChamp('hub'); }; });
    el.querySelectorAll('[data-slotnew]').forEach((b) => { b.onclick = () => { slotDel = null; slotSelect(m, +b.dataset.slotnew); if (m === 'uf') { ufDraft = null; openUf('create'); } else { draft = null; openChamp('create'); } }; });
    el.querySelectorAll('[data-slotdel]').forEach((b) => { b.onclick = () => { slotDel = m + b.dataset.slotdel; renderSlots(el, m); }; });
    el.querySelectorAll('[data-slotno]').forEach((b) => { b.onclick = () => { slotDel = null; renderSlots(el, m); }; });
    el.querySelectorAll('[data-slotyes]').forEach((b) => { b.onclick = () => {
      const i = +b.dataset.slotyes; slotDel = null; syncSlots();
      const c = slots[i]; if (c) { slotRetire(m, c, 'deleted'); slots[i] = null; if (i === act) { if (m === 'uf') save.uf = null; else save.champ = null; } persist(); }
      renderSlots(el, m); renderBet();
    }; });
    $('slotRetired').onclick = () => { slotDel = null; if (m === 'uf') openUf('retired'); else openChamp('retired'); };
    if (m === 'uf' && slots.some((c) => c && c.train)) ufTimer = setInterval(() => el.querySelectorAll('[data-traintag]').forEach((t) => { const c = slots[+t.dataset.traintag]; if (c && c.train) t.textContent = c.train.end <= Date.now() ? '🏋 training done!' : '🏋 training · ' + fmtLeft(c.train.end - Date.now()) + ' left'; }), 1000);
  }
  function renderRetired(el, m) {
    const ret = m === 'uf' ? save.ufRetired : save.champRetired;
    if (m === 'uf') $('ufHead').textContent = '🏛 Retired fighters'; else $('champHead').textContent = '🏛 Retired champions';
    el.innerHTML = (ret.length ? '' : '<div class="slotintro">No retired fighters yet. Deleted fighters and finished runs/careers appear here.</div>') + ret.map((c) => {
      const inf = slotInfo(m, c, c._t || Date.now());
      const extra = m === 'uf' ? 'Score ' + (c.score || 0) + ' · ' + (c.fights || 0) + ' fights' : 'Earned ' + (c.earned || 0) + ' coins · ' + ((c.perks || []).length) + ' perks · ' + ((c.moves || []).length) + ' moves';
      return '<div class="slotcard retired"><span class="slotno">' + esc(c._why || 'retired') + ' · ' + new Date(c._t || Date.now()).toLocaleDateString('en-GB') + '</span>' +
        '<div class="slotrow"><img class="slotpic" alt="" src="' + slotPortrait(C.lookOf(c), 84, 100) + '"><div class="slotinfo"><b class="slotname">' + esc(c.name) + '</b><div>' + inf.line + '</div><div class="slotsub">' + inf.sub + '</div><div class="slotstats">' + slotStatLine(inf.stats) + '</div><div class="slotsub">' + extra + '</div></div></div></div>';
    }).join('') + '<button class="bigbtn" id="retBack">Back to slots</button>';
    $('retBack').onclick = () => { if (m === 'uf') openUf('slots'); else openChamp('slots'); };
  }

  function renderUfEntry() {
    const c = save.uf, b = $('ufBtn'); if (!b) return;
    const un = (save.ufSlots || []).filter(Boolean).length, u1 = c || (save.ufSlots || []).find(Boolean), ut = (save.ufSlots || []).filter((o) => o && o.train).length;
    b.innerHTML = un ? '🥊 Ultimate Fighter slots <small>' + un + '/5 · ' + esc(u1.name) + (un > 1 ? ' +' + (un - 1) + ' more' : '') + (ut ? ' · 🏋 ' + ut + ' training' : '') + ' · tap to pick a fighter</small>' : c ? '🥊 Ultimate Fighter <small>#' + c.rank + ' ' + esc(c.name) + ' · ' + c.wins + '-' + c.losses + (c.train ? ' · 🏋 training' : '') + ' · tap to carry on</small>' : '🥊 Ultimate Fighter <small>build a fighter, climb the world rankings</small>';
  }
  function openUf(view) { ufView = view || (save.uf ? 'career' : 'create'); if (ufView === 'create' && !ufDraft) ufDraft = ufNewDraft(); show('ufScreen'); renderUf(); }
  $('ufBtn').onclick = () => openUf('slots');
  $('ufBack').onclick = () => { if (ufView === 'slots') { clearInterval(ufTimer); show('betScreen'); renderBet(); return; } if (ufView === 'retired') { openUf('slots'); return; } if (ufView === 'career' || ufView === 'create' || !save.uf) { openUf('slots'); return; } if (save.uf && ufView !== 'career' && ufView !== 'create') { openUf('career'); return; } clearInterval(ufTimer); show('betScreen'); renderBet(); };
  function ufKeep(fn) { const el = $('ufBody'), y = el.scrollTop; fn(); el.scrollTop = y; }
  function slider(key, l, r, v) { return '<div class="ufsl"><div class="ufsll"><span>' + l + '</span><b id="sv_' + key + '">' + v + '</b><span>' + r + '</span></div><input type="range" min="0" max="100" step="5" value="' + v + '" data-sl="' + key + '"></div>'; }
  function brainHtml(d) {
    const opt = (list, cur) => list.map((o) => '<option value="' + o[0] + '"' + (o[0] === cur ? ' selected' : '') + '>' + o[1] + '</option>').join('');
    return '<label class="clab">Behaviour <button class="infobtn" data-info="1">ℹ️ Stats info</button></label>' + slider('ag', '🛡 Defensive', '⚔️ Aggressive', d.ag) + slider('far', '👊 Close', '🏹 Far', d.far) + slider('risk', '🧱 Safe', '🎲 Risky', d.risk) +
      '<label class="clab">Battle plan <small>(2–4 rules, checked every decision)</small></label>' +
      d.rules.map((r, i) => '<div class="ufrule"><span>If</span><select data-rif="' + i + '">' + opt(U.IFS, r.if) + '</select><span>→</span><select data-rthen="' + i + '">' + opt(U.THENS, r.then) + '</select><button class="rdel" data-rdel="' + i + '"' + (d.rules.length <= 2 ? ' disabled' : '') + '>✕</button></div>').join('') +
      (d.rules.length < 4 ? '<button class="smallbtn wide" id="ufAddRule">+ Add a rule</button>' : '') +
      '<label class="clab">Stance</label><div class="chiprow">' + Object.keys(U.STANCES).map((k) => '<button class="chip' + (d.stance === k ? ' sel' : '') + '" data-ufg="stance" data-k="' + k + '">' + U.STANCES[k].icon + ' ' + U.STANCES[k].n + '</button>').join('') + '</div><div class="cnote">' + U.STANCES[d.stance].d + '</div>';
  }
  function bindBrain(el, d, onChange) {
    el.querySelectorAll('[data-sl]').forEach((s) => { s.oninput = () => { d[s.dataset.sl] = +s.value; $('sv_' + s.dataset.sl).textContent = s.value; }; s.onchange = () => onChange(false); });
    el.querySelectorAll('[data-rif]').forEach((s) => { s.onchange = () => { d.rules[+s.dataset.rif].if = s.value; onChange(false); }; });
    el.querySelectorAll('[data-rthen]').forEach((s) => { s.onchange = () => { d.rules[+s.dataset.rthen].then = s.value; onChange(false); }; });
    el.querySelectorAll('[data-rdel]').forEach((b) => { b.onclick = () => { if (d.rules.length > 2) { d.rules.splice(+b.dataset.rdel, 1); onChange(true); } }; });
    if ($('ufAddRule')) $('ufAddRule').onclick = () => { if (d.rules.length < 4) { d.rules.push({ if: 'oppRanged', then: 'rush' }); onChange(true); } };
    el.querySelectorAll('[data-ufg]').forEach((b) => { b.onclick = () => { d[b.dataset.ufg] = b.dataset.k; onChange(true); }; });
    el.querySelectorAll('[data-info]').forEach((b) => { b.onclick = (e) => { e.preventDefault(); openStatsInfo(); }; });
  }
  function renderUf() {
    const el = $('ufBody'); champWinTok++; clearInterval(ufTimer); $('ufCoins').textContent = save.coins;
    (save.ufSlots || []).forEach((o, i) => { if (o && o !== save.uf && i !== save.ufActive) { const f2 = U.finishTrain(o, Date.now()); if (f2) { persist(); setTimeout(() => showMsg('Training complete! 🏋', '<b>' + esc(o.name) + '</b> (slot ' + (i + 1) + ') finished camp' + (f2.pts ? ': <b>+' + f2.pts + ' stat points</b> to spend' : '') + '.', 'Nice!'), 0); } } });
    const c = save.uf;
    if (c) { const fin = U.finishTrain(c, Date.now()); if (fin) { persist(); setTimeout(() => showMsg('Training complete! 🏋', fin.kind === 'quick' ? '+' + (fin.n || 1) + ' <b>' + fin.gain + '</b> and a little less tired.' : (fin.kind === 'afk' || fin.kind === 'long') ? 'Camp done' + (fin.mins ? ' after ' + (fin.mins >= 60 ? Math.floor(fin.mins / 60) + 'h ' + (fin.mins % 60 ? fin.mins % 60 + 'm' : '') : fin.mins + ' min') : '') + ': <b>+' + fin.pts + ' stat points</b> to spend, fully rested and healed.' : 'Fully rested. Fatigue and injuries cleared.', 'Nice!'), 0); } }
    if (!c && ufView !== 'create' && ufView !== 'board' && ufView !== 'slots' && ufView !== 'retired') ufView = 'create';
    if (ufView === 'create') return ufCreate(el);
    if (ufView === 'plan') return ufPlan(el);
    if (ufView === 'camp') return ufCamp(el);
    if (ufView === 'me' || ufView === 'ladder') { (ufView === 'me' ? ufMe : ufLadder)(el); el.querySelectorAll('[data-ufnav]').forEach((b) => { b.onclick = () => openUf(b.dataset.ufnav); }); return; }
    if (ufView === 'board') return ufBoard(el);
    if (ufView === 'slots') return renderSlots(el, 'uf');
    if (ufView === 'retired') return renderRetired(el, 'uf');
    ufCareer(el);
  }
  function ufCreate(el) {
    const d = ufDraft || (ufDraft = ufNewDraft()), L = d.look, left = ufLeft(d), sd = C.STYLES.find((s) => s.k === d.style);
    $('ufHead').textContent = 'Build your fighter';
    el.innerHTML = '<div class="cprev"><canvas id="ufCv" width="300" height="300"></canvas></div>' +
      '<label class="clab">Name</label><input id="ufName" class="cname" maxlength="14" placeholder="Name your fighter" value="' + esc(d.name) + '">' +
      '<label class="clab">Fighting style</label><div class="stylegrid">' + C.STYLES.map((s) => { const lock = s.legacy && !LG()[s.k]; return '<button class="chip' + (s.k === d.style ? ' sel' : '') + '" data-g="style" data-k="' + s.k + '"' + (lock ? ' disabled' : '') + '>' + (lock ? '🔒 ' : '') + s.n + (R[s.a].magic ? ' ✨' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="cnote">Moves: ' + ['light', 'heavy', 'sp'].map((k) => R[sd.a][k].name).join(' · ') + ' · evolves at ' + U.EVO_AT.join(' and ') + ' wins into ' + U.EVO[d.style].join(' or ') + '</div>' +
      brainHtml(d) +
      '<label class="clab">Personality</label><div class="chiprow">' + Object.keys(U.PERS).map((k) => '<button class="chip' + (d.pers === k ? ' sel' : '') + '" data-ufg="pers" data-k="' + k + '">' + U.PERS[k].icon + ' ' + U.PERS[k].n + '</button>').join('') + '</div><div class="cnote">' + U.PERS[d.pers].quirk + ' Taunt: "' + U.PERS[d.pers].taunts[0] + '"</div>' +
      '<label class="clab">Face</label>' + chips('face', C.LOOK.face, L.face) + '<label class="clab">Hair &amp; headwear</label>' + chips('hair', C.LOOK.hair, L.hair) + swatches('hairCol', C.HAIRS, L.hairCol) +
      '<label class="clab">Skin</label>' + swatches('skin', C.SKINS, L.skin) + '<label class="clab">Top</label>' + chips('top', C.LOOK.top, L.top) + '<label class="clab">Bottoms</label>' + chips('bottom', C.LOOK.bottom, L.bottom) +
      '<label class="clab">Main colour</label>' + swatches('main', C.COLOURS, L.main) +
      '<label class="clab">Accessories</label><div class="chiprow">' + C.LOOK.acc.map((o) => '<button class="chip' + (L.acc[o[0]] ? ' sel' : '') + '" data-g="acc" data-k="' + o[0] + '"' + (lockedLook(o) ? ' disabled' : '') + '>' + (lockedLook(o) ? '🔒 ' : '') + o[1] + '</button>').join('') + '</div>' +
      '<label class="clab">Weapon</label>' + chips('weapon', C.LOOK.weapon, L.weapon) + '<label class="clab">Fighting weapon</label><div class="wlist" id="ufWpn">' + C.starterWeapons().map((w) => wCard(w, null, { pick: true, sel: d.wpn === w.id, tag: d.wpn === w.id ? 'picked' : '' })).join('') + '</div>' + '<label class="clab">Accent colour</label>' + swatches('accent', C.COLOURS, L.accent) +
      '<label class="clab">Stats <span class="ptsleft' + (left ? '' : ' done') + '">' + left + ' points left</span></label>' + statRows(d.stats, (k) => left > 0 && !(U.CAPS[k] && d.stats[k] >= U.CAPS[k]), (k) => d.stats[k] > 2) +
      '<button id="ufStart" class="bigbtn"' + (left || !d.name.trim() ? ' disabled' : '') + '>START CAREER</button><div class="cnote center">' + (!d.name.trim() ? 'Give your fighter a name' : left ? 'Spend all your points' : 'Start at #100 in the world. Losses just drop you down; the career never ends.') + '</div>' +
      (save.ufBoard.length ? '<button class="smallbtn wide" id="ufToBoard">🏆 Leaderboard</button>' : '');
    $('ufName').oninput = (e) => { d.name = e.target.value.replace(/[^A-Za-z0-9 '\-.]/g, '').slice(0, 14); if (e.target.value !== d.name) e.target.value = d.name; $('ufStart').disabled = !!ufLeft(d) || !d.name.trim(); };
    el.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { const g = b.dataset.g, k = b.dataset.k; if (g === 'style') d.style = k; else if (g === 'acc') L.acc[k] = !L.acc[k]; else L[g] = k; ufKeep(() => ufCreate(el)); }; });
    el.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { d.stats[b.dataset.add]++; ufKeep(() => ufCreate(el)); }; });
    el.querySelectorAll('[data-sub]').forEach((b) => { b.onclick = () => { d.stats[b.dataset.sub]--; ufKeep(() => ufCreate(el)); }; });
    bindBrain(el, d, (re) => { if (re) ufKeep(() => ufCreate(el)); });
    el.querySelectorAll('[data-wpn]').forEach((b) => { b.onclick = () => { d.wpn = d.wpn === b.dataset.wpn ? null : b.dataset.wpn; ufKeep(() => ufCreate(el)); }; });
    $('ufStart').onclick = () => { if (ufLeft(d) || !d.name.trim()) return; save.uf = U.newCareer(Object.assign({}, d, { name: d.name.trim() }), Math.random, Date.now()); ufDraft = null; persist(); openUf('career'); };
    if ($('ufToBoard')) $('ufToBoard').onclick = () => openUf('board');
  }
  function ufPlan(el) {
    const c = save.uf; $('ufHead').textContent = '🧠 Battle plan';
    el.innerHTML = '<div class="cnote center big">Tweak how ' + esc(c.name) + ' fights. Changes count from the next fight.</div>' + brainHtml(c) + '<button class="bigbtn" id="ufPlanDone">Done</button>';
    bindBrain(el, c, (re) => { persist(); if (re) ufKeep(() => ufPlan(el)); });
    $('ufPlanDone').onclick = () => openUf('career');
  }
  const ufStatus = (c, now) => {
    const out = [], fat = U.fatigueOf(c, now);
    if (fat) out.push('<div class="ufst fat">😓 Fatigue ' + fat + '/3: −' + fat + ' Speed, −' + fat + ' Power. Fades 1 level every 30 min, or rest.</div>');
    if (c.injury) out.push('<div class="ufst inj">🤕 Injured: −' + c.injury.amt + ' ' + c.injury.stat + ' until you rest or finish a training camp.</div>');
    if (c.train) out.push('<div class="ufst trn">🏋 ' + U.CAMP[c.train.kind].n + ': <b id="ufCountS">' + fmtLeft(c.train.end - now) + '</b> left</div>');
    return out.join('');
  };
  function ufCareer(el) {
    const c = save.uf, now = Date.now(), od = U.oppDef(c.opp), tend = U.tendOf(od), T = U.TEND[tend], best = Object.keys(U.TACTICS).find((k) => U.TACTICS[k].beats === tend);
    const eff = U.capped(U.effStats(c, now)), ev = U.evoOptions(c), rv = c.rival, nextRival = 5 - (c.fights % 5);
    $('ufHead').textContent = '🥊 ' + c.name;
    const winRank = U.rankAfter(c, c.opp, true, () => 0), loseRank = Math.min(U.RANKS, c.rank + 2);
    el.innerHTML = '<div class="ufhero"><canvas id="ufCv" width="220" height="240"></canvas><div class="ufhi"><div class="ufrank">#' + c.rank + '<small> / ' + U.RANKS + '</small></div><div class="uftitle">' + U.evoTitle(c) + '</div>' +
        '<div class="ufrec">' + c.wins + 'W – ' + c.losses + 'L' + (c.streak > 1 ? ' · 🔥' + c.streak : '') + '</div><div class="ufrec">Best #' + c.best + (c.defences ? ' · 👑 ' + c.defences + ' defences' : '') + '</div><div class="ufrec">Score <b>' + c.score + '</b></div>' +
        '<div class="ufrec small">' + U.STANCES[c.stance].icon + ' ' + U.STANCES[c.stance].n + ' · ' + U.PERS[c.pers].icon + ' ' + U.PERS[c.pers].n + '</div></div></div>' +
      ufStatus(c, now) +
      (ev ? '<div class="sigbox"><div class="sigtitle">🧬 STYLE EVOLUTION!</div><div class="cnote center">' + c.wins + ' wins. Choose how your style grows. It\'s permanent.</div><div class="offers">' + ev.map((o) => '<button class="offer rR" data-evo="' + o.i + '"><b>' + o.name + '</b><span>' + o.d + '</span></button>').join('') + '</div></div>' : '') +
      (c.pts > 0 ? '<label class="clab">Spend stat points <span class="ptsleft">' + c.pts + ' left</span></label>' + statRows(c.stats, (k) => !(U.CAPS[k] && c.stats[k] >= U.CAPS[k])) : '') +
      '<div class="ufnext' + (c.opp.rival ? ' rival' : '') + '"><div class="ufnh">' + (c.opp.rival ? '⚔️ RIVAL MATCH' : 'NEXT FIGHT') + ' · #' + c.opp.rank + '</div>' +
        '<div class="ufopp"><canvas id="ufOppCv" width="150" height="170"></canvas><div><b class="ufon">' + esc(od.name) + '</b><div class="cnote">' + (c.opp.rival ? 'Your rival · ' : '') + od.title + '</div><div class="uftend">Style: <b>' + T[0] + '</b> (' + T[1] + ')</div>' +
        statRows(od.stats) + '</div></div>' +
        '<label class="clab">Pre-fight tactic</label><div class="tacgrid">' + Object.keys(U.TACTICS).map((k) => '<button class="chip tac' + (c.tactic === k ? ' sel' : '') + '" data-tac="' + k + '"><b>' + U.TACTICS[k].n + (c.pers === 'tactician' && k === best ? ' ⭐' : '') + '</b><small>' + U.TACTICS[k].d + '</small></button>').join('') + '</div>' +
        '<div class="winch" id="ufWinCh">Win chance: <b>…</b></div>' +
        '<div class="cnote center">Win: <b>+' + U.coinsFor(c, c.opp, true) + ' coins</b>, up to #' + winRank + ' · Lose: +5 coins, down to about #' + loseRank + '</div>' +
        '<button class="bigbtn" id="ufFight"' + (c.train ? ' disabled' : '') + '>' + (c.train ? 'TRAINING…' : c.pending ? '▶ RESUME FIGHT' : 'FIGHT NOW!') + '</button>' +
        '<button class="smallbtn wide camp" id="ufCampBtn">🏋 Training camp first</button></div>' +
      '<div class="ufrival">🆚 Rival <b>' + esc(rv.name) + '</b> · #' + rv.rank + ' · you ' + rv.l + '–' + rv.w + ' · ' + (c.opp.rival ? 'this fight!' : 'next meeting in ' + nextRival + ' fight' + (nextRival > 1 ? 's' : '')) + '</div>' +
      '<button class="smallbtn wide mestats" data-ufnav="me">📋 My fighter\'s full stats</button>' +
      '<div class="hubfoot"><button class="smallbtn" data-ufnav="plan">🧠 Battle plan</button><button class="smallbtn" data-ufnav="ladder">🪜 Ladder</button><button class="smallbtn" data-ufnav="board">🏆 Board</button><button class="smallbtn" data-info="1">ℹ️ Info</button></div>' +
      '<button class="smallbtn wide" id="ufRetire">🏳 End career &amp; start a new one</button>';
    el.querySelectorAll('[data-evo]').forEach((b) => { b.onclick = () => { c.evo.push(+b.dataset.evo); persist(); Au.fanfare(); ufKeep(() => renderUf()); }; });
    el.querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => { if (c.pts <= 0) return; c.stats[b.dataset.add]++; c.pts--; persist(); ufKeep(() => renderUf()); }; });
    el.querySelectorAll('[data-tac]').forEach((b) => { b.onclick = () => { if (c.pending) return; c.tactic = c.tactic === b.dataset.tac ? null : b.dataset.tac; persist(); ufKeep(() => renderUf()); }; });
    el.querySelectorAll('[data-ufnav]').forEach((b) => { b.onclick = () => openUf(b.dataset.ufnav); });
    el.querySelectorAll('[data-info]').forEach((b) => { b.onclick = () => openStatsInfo(); });
    $('ufFight').onclick = () => ufFight();
    $('ufCampBtn').onclick = () => openUf('camp');
    $('ufRetire').onclick = () => showMsg('End ' + esc(c.name) + '\'s career?', 'Best rank <b>#' + c.best + '</b>, <b>' + c.wins + '</b> wins, score <b>' + c.score + '</b> go on the leaderboard. You keep every coin earned.', 'End career', () => { ufArchive(); openUf('create'); }, 'Keep going');
    if (c.train) ufTimer = setInterval(() => { const left = c.train ? c.train.end - Date.now() : 0; if (left <= 0) { renderUf(); return; } const e = $('ufCountS'); if (e) e.textContent = fmtLeft(left); }, 1000);
    ufWin = null;
    const def = U.buildDef(c, c.tactic, tend, now);
    mcChance(def, od, (c.fights + 1) * 7919 + c.opp.rank * 104729, 200, (w) => { ufWin = w; const e = $('ufWinCh'); if (e) e.innerHTML = 'Win chance: ' + pctHtml(Math.min(0.99, Math.max(0.01, w))) + (def.uf.good ? ' <span class="good">✓ good counter</span>' : '') + '<small>200 simulated fights with your exact stats, plan, stance and tactic</small>'; });
  }
  function ufArchive() {
    const c = save.uf; if (!c) return;
    save.ufBoard.push({ name: c.name, style: c.style, title: U.evoTitle(c), best: c.best, wins: c.wins, losses: c.losses, score: c.score, defences: c.defences || 0, t: Date.now() });
    save.ufBoard.sort((a, b) => b.score - a.score); save.ufBoard.length = Math.min(save.ufBoard.length, 20); slotRetire('uf', c, 'career ended');
    save.uf = null; persist();
  }
  function ufBestUpdate(c) { const b = save.ufBest; b.rank = b.rank ? Math.min(b.rank, c.best) : c.best; b.wins = Math.max(b.wins, c.wins); b.score = Math.max(b.score, c.score); }
  function ufCamp(el) {
    const c = save.uf, now = Date.now(); $('ufHead').textContent = '🏋 Training camp';
    if (c.train) {
      const k = U.CAMP[c.train.kind], tot = c.train.end - c.train.start, done = Math.min(1, (now - c.train.start) / tot);
      el.innerHTML = '<div class="campnow"><div class="campic">' + k.icon + '</div><b>' + k.n + (c.train.stat ? ' · ' + c.train.stat : '') + '' + (c.train.mins ? ' · ' + (c.train.mins >= 60 ? Math.floor(c.train.mins / 60) + 'h' + (c.train.mins % 60 ? ' ' + c.train.mins % 60 + 'm' : '') : c.train.mins + ' min') + ' · +' + c.train.pts + ' pts' : '') + '</b><div class="campcount" id="ufCount">' + fmtLeft(c.train.end - now) + '</div><div class="sb big"><div id="ufBar" style="width:' + Math.round(done * 100) + '%"></div></div>' +
        '<div class="cnote center">Keeps running while the app is closed. Come back when the timer hits zero.</div></div>' +
        '<button class="bigbtn" data-ufnav="career">Back to career</button><button class="smallbtn wide" id="ufCancel">Cancel session (no refund)</button>';
      ufTimer = setInterval(() => { const t = c.train; if (!t || Date.now() >= t.end) { renderUf(); return; } $('ufCount').textContent = fmtLeft(t.end - Date.now()); $('ufBar').style.width = Math.round(((Date.now() - t.start) / (t.end - t.start)) * 100) + '%'; }, 1000);
      $('ufCancel').onclick = () => showMsg('Cancel training?', 'You won\'t get the coins back.', 'Cancel it', () => { c.train = null; persist(); renderUf(); }, 'Keep training');
    } else {
      const tier = save.ufGym | 0, G = U.gymOf(tier), nx = U.GYM[tier + 1];
      const qs = (ms) => Math.round(ms / 1000) + ' sec', mul = (m) => '×' + (+m.toFixed(2));
      const pre = [['q', '30s'], [60, '1h'], [240, '4h'], [480, '8h'], [720, '12h']];
      el.innerHTML = '<div class="campcard gym"><div class="campic">' + G.icon + '</div><div class="tx"><b>Your gym: ' + G.n + ' <small>tier ' + (tier + 1) + '/' + U.GYM.length + '</small></b><span>' + qs(G.quickMs) + ' session +' + G.quickGain + ' · camps ' + mul(G.hourMul) + ' points/hour<br>' +
          (nx ? 'Next: <b>' + nx.icon + ' ' + nx.n + '</b>: ' + qs(nx.quickMs) + ' for +' + nx.quickGain + ', camps ' + mul(nx.hourMul) + '.' : 'Top-tier gym. Nothing left to buy!') + '</span></div>' +
          (nx ? '<button class="bigbtn campgo" id="gymBuy"' + (save.coins < nx.price ? ' disabled' : '') + '>' + nx.price + ' 🪙</button>' : '') + '</div>' +
        '<div class="cnote center big">One session at a time. Real time, so it keeps going while the app is closed.</div>' +
        '<div class="campbox"><label class="clab">Training length</label><div class="chiprow campre">' + pre.map(([v, t]) => '<button class="chip' + ((v === 'q' && ufCampMode === 'quick') || (v !== 'q' && ufCampMode === 'long' && ufMins === v) ? ' sel' : '') + '" data-pre="' + v + '">' + t + '</button>').join('') + '</div>' +
        (ufCampMode === 'long' ? '<div class="minrow"><input id="campMin" type="number" inputmode="numeric" min="' + U.CAMP_MIN + '" max="' + U.CAMP_MAX + '" value="' + ufMins + '"><span>minutes <small>(' + U.CAMP_MIN + ' to ' + U.CAMP_MAX + ', max 12 hours)</small></span></div>' :
          '<div class="chiprow">' + C.STAT_KEYS.map((st) => '<button class="chip' + (ufQStat === st ? ' sel' : '') + '" data-qs="' + st + '"' + (U.CAPS[st] && c.stats[st] >= U.CAPS[st] ? ' disabled' : '') + '>' + st + '</button>').join('') + '</div>') +
        '<div class="campprev" id="campPrev"></div><button class="bigbtn" id="campGo">START</button></div>' +
        '<div class="campcard"><div class="campic">' + U.CAMP.rest.icon + '</div><div class="tx"><b>' + U.CAMP.rest.n + ' · ' + U.CAMP.rest.t + '</b><span>' + U.CAMP.rest.d + '</span></div><button class="bigbtn campgo" data-camp="rest">Free</button></div>' +
        '<button class="smallbtn wide" data-ufnav="career">← Back to career</button>';
      const cur = () => ufCampMode === 'quick' ? { cost: U.CAMP.quick.cost, ok: true } : { cost: U.campCost(ufMins), ok: ufMins >= U.CAMP_MIN && ufMins <= U.CAMP_MAX };
      const prev = () => {
        const q = cur(), e = $('campPrev'), go = $('campGo'); if (!e) return;
        const hh = (ms) => new Date(Date.now() + ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        e.innerHTML = ufCampMode === 'quick' ? '+' + G.quickGain + ' <b>' + ufQStat + '</b> in ' + qs(G.quickMs) + ' · costs <b>' + q.cost + ' 🪙</b>' :
          (q.ok ? '<b>+' + U.campPts(ufMins, tier) + ' stat points</b> · costs <b>' + q.cost + ' 🪙</b> · ready at <b>' + hh(ufMins * 60e3) + '</b>' : '<span class="bad">Pick ' + U.CAMP_MIN + ' to ' + U.CAMP_MAX + ' minutes</span>');
        go.disabled = !q.ok || save.coins < q.cost; go.textContent = save.coins < q.cost ? 'Not enough coins (' + q.cost + ' 🪙)' : 'START · ' + q.cost + ' 🪙';
      };
      prev();
      el.querySelectorAll('[data-pre]').forEach((b) => { b.onclick = () => { if (b.dataset.pre === 'q') ufCampMode = 'quick'; else { ufCampMode = 'long'; ufMins = +b.dataset.pre; } ufKeep(() => renderUf()); }; });
      if ($('campMin')) { $('campMin').oninput = (e) => { ufMins = Math.max(0, Math.min(99999, Math.round(+e.target.value || 0))); prev(); }; $('campMin').onchange = () => { ufMins = U.campMinutes(ufMins); ufKeep(() => renderUf()); }; }
      el.querySelectorAll('[data-qs]').forEach((b) => { b.onclick = () => { ufQStat = b.dataset.qs; ufKeep(() => renderUf()); }; });
      $('campGo').onclick = () => { const q = cur(); if (c.train || !q.ok || save.coins < q.cost) return; setCoins(save.coins - q.cost); if (ufCampMode === 'quick') U.startTrain(c, 'quick', ufQStat, Date.now(), tier); else U.startTrain(c, 'long', null, Date.now(), tier, ufMins); persist(); Au.coins(10); renderUf(); };
      el.querySelectorAll('[data-camp]').forEach((b) => { b.onclick = () => { if (c.train) return; U.startTrain(c, b.dataset.camp, null, Date.now(), tier); persist(); Au.coins(10); renderUf(); }; });
      if ($('gymBuy')) $('gymBuy').onclick = () => { if (!nx || save.coins < nx.price) return; showMsg('Upgrade the gym?', nx.icon + ' <b>' + nx.n + '</b> for ' + nx.price + ' 🪙. Applies to every new session, for every fighter you make.', 'Buy it', () => { if (save.coins < nx.price) return; setCoins(save.coins - nx.price); save.ufGym = tier + 1; persist(); Au.coins(16); renderUf(); }, 'Not now'); };
    }
    el.querySelectorAll('[data-ufnav]').forEach((b) => { b.onclick = () => openUf(b.dataset.ufnav); });
  }
  const LADDER_TIERS = [['Rookie', '🥉'], ['Amateur', '🥈'], ['Semi-pro', '🥇'], ['Pro', '🎖'], ['Contender', '⚔️'], ['Elite', '💎'], ['Champion\'s circle', '👑'], ['Legend', '🔥']];
  function ufMe(el) {
    const c = save.uf, now = Date.now(), eff = U.effStats(c, now), live = U.capped(eff), ST = C.STAT_KEYS;
    $('ufHead').textContent = '📋 ' + c.name;
    const evoB = (k) => (c.evo || []).reduce((t, i) => t + ({ 0: { power: 2, speed: 1 }, 1: { defence: 2, hp: 2 } }[i][k] || 0), 0);
    const dmg = (c.evo || []).filter((i) => i === 0).length * 5, take = (c.evo || []).filter((i) => i === 1).length * 5;
    const fat = U.fatigueOf(c, now), stn = U.STANCES[c.stance] || U.STANCES.tiger, per = U.PERS[c.pers] || U.PERS.calm, G = U.gymOf(save.ufGym | 0);
    const rows = ST.map((k, i) => { const wear = eff[k] - c.stats[k] - evoB(k), over = U.CAPS[k] && eff[k] > U.CAPS[k];
      return '<tr><td><i style="color:' + STATS[i][2] + '">' + STATS[i][1] + '</i></td><td>' + c.stats[k] + '</td><td>' + (evoB(k) ? '+' + evoB(k) : '–') + '</td><td>' + (wear ? (wear > 0 ? '+' : '') + wear : '–') + '</td><td><b>' + live[k] + '</b>' + (over ? ' <small class="bad">cap</small>' : '') + '</td><td>' + (U.CAPS[k] || '∞') + '</td></tr>'; }).join('');
    const tot = ST.reduce((t, k) => t + live[k], 0), nxt = c.opp;
    el.innerHTML = '<div class="mehead"><b>' + esc(c.name) + '</b><span>' + esc(U.evoTitle(c)) + ' · ' + per.icon + ' ' + per.n + ' · ' + stn.icon + ' ' + stn.n + '</span></div>' +
      '<div class="ufbests"><div><b>#' + c.rank + '</b><small>of ' + U.RANKS + '</small></div><div><b>' + c.wins + '-' + c.losses + '</b><small>record</small></div><div><b>#' + c.best + '</b><small>best rank</small></div></div>' +
      '<table class="metable"><tr><th>Stat</th><th>Base</th><th>Evo</th><th>Wear</th><th>Live</th><th>Max</th></tr>' + rows + '<tr class="tot"><td>Total</td><td>' + ST.reduce((t, k) => t + c.stats[k], 0) + '</td><td></td><td></td><td><b>' + tot + '</b></td><td></td></tr></table>' +
      '<div class="cnote">Live = what fights use: base + evolution − fatigue/injury, held under the engine max. Speed, Defence and Special stop helping at their max, so spend extra points on Power and HP.</div>' +
      '<div class="mebox">' + [
        ['Points to spend', '<b>' + c.pts + '</b> ' + (c.pts ? '(spend them on the career screen)' : '')],
        ['Fatigue', fat ? '😓 ' + fat + '/3 (−' + fat + ' Speed, −' + fat + ' Power)' : 'Fresh'],
        ['Injury', c.injury ? '🤕 −' + c.injury.amt + ' ' + c.injury.stat : 'None'],
        ['Evolution', (c.evo || []).length ? U.evoTitle(c) + (dmg ? ' · +' + dmg + '% damage' : '') + (take ? ' · −' + take + '% damage taken' : '') : 'Next at ' + U.EVO_AT[0] + ' wins'],
        ['Stance', stn.icon + ' ' + stn.n + ': ' + stn.d],
        ['Personality', per.icon + ' ' + per.n + ': ' + per.quirk],
        ['Brain', 'Aggression ' + c.ag + ' · Range ' + (c.far < 34 ? 'close' : c.far > 66 ? 'far' : 'mid') + ' (' + c.far + ') · Risk ' + c.risk],
        ['Rules', (c.rules || []).map((r) => (U.IFS.find((x) => x[0] === r.if) || [0, r.if])[1] + ' → ' + (U.THENS.find((x) => x[0] === r.then) || [0, r.then])[1]).join('<br>') || 'None'],
        ['Career', c.fights + ' fights · streak ' + c.streak + ' · ' + c.defences + ' title defences · ' + c.rivalWins + ' rival wins · score ' + c.score],
        ['Rival', c.rival ? esc(c.rival.name) + ' (#' + c.rival.rank + ') · you ' + c.rival.w + '-' + c.rival.l : 'None yet'],
        ['Gym', G.icon + ' ' + G.n + ' · camps earn ×' + (+G.hourMul.toFixed(2)) + ' points per hour'],
        ['Next opponent', nxt ? '#' + nxt.rank + (nxt.rival ? ' (rival)' : '') + ' · stat total about ' + Math.round(nxt.total) + ' vs your ' + tot : '–']
      ].map(([a, b]) => '<div class="merow"><span>' + a + '</span><div>' + b + '</div></div>').join('') + '</div>' +
      '<button class="bigbtn" data-ufnav="career">Back to career</button>';
  }
  function ufLadder(el) {
    const c = save.uf, now = Date.now(), live = U.capped(U.effStats(c, now)), tot = C.STAT_KEYS.reduce((t, k) => t + live[k], 0), K = (U.STYLE_K[c.style] || 1);
    $('ufHead').textContent = '🪜 The ladder';
    const per = U.RANKS / LADDER_TIERS.length, myT = Math.min(LADDER_TIERS.length - 1, Math.floor((U.RANKS - c.rank) / per));
    const pct = Math.round((U.RANKS - c.rank) / (U.RANKS - 1) * 100);
    el.innerHTML = '<div class="ladtop"><b>#' + c.rank + '</b> of ' + U.RANKS + '<div class="meter"><div style="width:' + pct + '%"></div></div><small>' + pct + '% of the way to #1 · best #' + c.best + '</small></div>' +
      '<div class="cnote center">Win = up 1 place (rival win = up 3). Lose = down 1 to 2. Opponent stats get a ceiling by rank, up to <b>60 per stat</b> at the top. Training camps are the way up.</div>' +
      LADDER_TIERS.map(([n, ic], i) => { const hi = U.RANKS - i * per, lo = U.RANKS - (i + 1) * per + 1, mid = Math.round((hi + lo) / 2), me = i === myT;
        return '<div class="ladrow' + (me ? ' me' : '') + '"><span class="ladic">' + ic + '</span><div class="tx"><b>' + n + (me ? ' · you are here' : '') + '</b><small>ranks #' + hi + ' to #' + lo + '</small></div><div class="ladnum"><b>≤' + U.statCapAt(lo) + '</b><small>stat ceiling</small></div><div class="ladnum"><b>~' + Math.round(U.budgetFor(mid, c) * K) + '</b><small>total</small></div></div>'; }).reverse().join('') +
      '<div class="cnote center">Your live total is <b>' + tot + '</b>. Totals shown are for your fighting style.</div><button class="bigbtn" data-ufnav="career">Back to career</button>';
  }
  function ufBoard(el) {
    $('ufHead').textContent = '🏆 Leaderboard';
    const rows = save.ufBoard.map((r) => Object.assign({ live: false }, r)); if (save.uf) rows.push({ name: save.uf.name, title: U.evoTitle(save.uf), best: save.uf.best, wins: save.uf.wins, losses: save.uf.losses, score: save.uf.score, live: true });
    rows.sort((a, b) => b.score - a.score); const B = save.ufBest;
    el.innerHTML = '<div class="ufbests"><div><b>#' + (B.rank || '–') + '</b><small>best rank</small></div><div><b>' + B.wins + '</b><small>most wins</small></div><div><b>' + B.score + '</b><small>top score</small></div></div>' +
      (rows.length ? rows.map((r, i) => '<div class="lbrow' + (r.live ? ' me' : '') + '"><span class="lbn">' + (i + 1) + '</span><div class="tx"><b>' + esc(r.name) + (r.live ? ' <small>(current)</small>' : '') + '</b><small>' + r.title + ' · best #' + r.best + ' · ' + r.wins + 'W ' + r.losses + 'L</small></div><b class="lbs">' + r.score + '</b></div>').join('') : '<div class="cnote center">No careers yet.</div>') +
      '<div class="cnote center">Score = 100 per win + 30 per rank place climbed + 250 per title defence + 150 per rival win.</div><button class="bigbtn" id="ufBoardBack">Back</button>';
    $('ufBoardBack').onclick = () => openUf(save.uf ? 'career' : 'create');
  }
  function ufFight() {
    const c = save.uf; if (!c || c.train) return;
    if (!c.pending || c.pending.simV !== Sim.SIM_VERSION) { c.pending = { seed: freshSeed(), simV: Sim.SIM_VERSION, now: Date.now(), arena: rndOf(arenaPool()), tactic: c.tactic }; persist(); }
    champWinTok++; clearInterval(ufTimer);
    const od = U.oppDef(c.opp);
    startFight({ uf: true, a: U.buildDef(c, c.pending.tactic, U.tendOf(od), c.pending.now), b: od, arena: c.pending.arena, seed: c.pending.seed });
  }
  function ufFinish() {
    const c = save.uf, won = match.winner === 0, oppName = match.f[1].def.name, p = c.pending || {};
    const res = U.applyResult(c, won, Math.random, p.now || Date.now()); c.pending = null; ufBestUpdate(c);
    setCoins(save.coins + res.pay, won); if (won) Au.coins(res.pay); else setTimeout(() => Au.lose(), 300);
    $('resRounds').innerHTML = match.roundLog.map((r) => 'Round ' + r.round + ': ' + esc(match.f[r.winner].def.name) + (r.how === 'ko' ? ' by K.O.' : ' on time') + (r.flawless ? ' ★ Flawless' : '')).join('<br>') + (res.inj ? '<br>🤕 ' + esc(c.name) + ' picked up a knock: −2 ' + res.inj : '');
    const mEl = $('resMoney');
    $('resTitle').textContent = (won ? c.name : oppName) + ' wins!';
    mEl.innerHTML = (won ? '+' + res.pay + ' coins!' : 'Lost · +' + res.pay + ' coins') + '<br><small>Rank #' + res.before + ' → #' + res.after + (won && c.pts ? ' · +2 stat points' : '') + '</small>';
    mEl.className = 'res-money ' + (won ? 'win' : 'lose');
    $('nextBtn').textContent = 'Back to career'; persist();
    $('resBal').textContent = 'Balance: ' + save.coins + ' coins';
    window.__BB_last = { uf: true, winner: match.winner, pay: res.pay, before: res.before, after: res.after, coinsAfter: save.coins, roundLog: match.roundLog };
    $('resultModal').classList.add('show');
  }
  function drawUfCanvases(time) {
    const cv = $('ufCv'), src = ufView === 'create' ? ufDraft : save.uf;
    if (cv && src) { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); ufPose.a = Art.smoothPose(ufPose.a, Art.targetPose({ state: 'idle', side: 0, walked: 0 }, time, 0, null), 1 / 60); Art.drawFighter(g, { look: C.lookOf(src) }, ufPose.a, cv.width / 2, cv.height - 12, cv.width / 290, 1, { shadowY: cv.height - 12, time }); }
    const oc = $('ufOppCv');
    if (oc && save.uf && save.uf.opp) { const od = R[save.uf.opp.idx], g = oc.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, oc.width, oc.height); ufPose.b = Art.smoothPose(ufPose.b, Art.targetPose({ state: 'idle', side: 1, walked: 0 }, time, 0, null), 1 / 60); Art.drawFighter(g, od, ufPose.b, oc.width / 2, oc.height - 8, 0.58 / (od.look.height || 1), -1, { shadowY: oc.height - 8, time }); }
  }
  renderUfEntry();

  // ---------- boot ----------
  setCoins(save.coins); renderMute();
  newMatchup();
  const urlRoom = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  let storedRoom = null; try { storedRoom = JSON.parse(localStorage.getItem(MP_KEY) || 'null'); } catch (e) { /* ignore */ }
  const resumeCode = storedRoom && storedRoom.code && (!urlRoom || urlRoom === storedRoom.code) ? storedRoom.code : null;
  function settlePending() {
    const b = save.bet; if (!b) return;
    if (b.simV !== Sim.SIM_VERSION) { save.bet = null; setCoins(save.coins + b.stake); showMsg('Bet refunded', 'Brawl Bets was updated mid-fight, so your ' + b.stake + '-coin bet has been refunded.', 'OK'); return; }
    const m = Sim.simulateMatch(b.a, b.b, b.seed), res = settle(b, Sim.recordOf(m)); if (b.fightId) { save.lastMpSettled = b.fightId; save.lastMpRes = res; persist(); }
    showMsg('While you were away…', R[m.ids[m.winner]].name + ' won your last fight.<br>' + (res.won ? 'You collected <b>' + res.payout + ' coins</b>!' : 'Your ' + b.stake + ' coin bet was lost.'), 'OK');
  }
  if (resumeCode && save.nick) { if (save.bet && save.bet.mp) mpPendingBoot = () => { mpPendingBoot = null; settlePending(); }; mpConnect({ code: resumeCode, nick: save.nick }); }
  else if (save.bet && save.bet.mp) settlePending();
  if (urlRoom && !resumeCode) setTimeout(() => openLobby(urlRoom), 0);
  if (save.bet && save.bet.mp) { /* handled by the room connection */ }
  else if (save.bet) {
    const b = save.bet;
    if (b.simV !== Sim.SIM_VERSION) { save.bet = null; setCoins(save.coins + b.stake); showMsg('Bet refunded', 'Brawl Bets was updated mid-fight, so your ' + b.stake + '-coin bet has been refunded.', 'OK'); }
    else { const m = Sim.simulateMatch(b.a, b.b, b.seed), res = settle(b, Sim.recordOf(m)); showMsg('While you were away…', R[m.ids[m.winner]].name + ' won your last fight.<br>' + (res.won ? 'You collected <b>' + res.payout + ' coins</b>!' : 'Your ' + b.stake + ' coin bet was lost.'), 'OK'); }
  } else if (save.ufSlots.some((o) => o && o.pending)) { const pi = save.ufSlots.findIndex((o) => o && o.pending); if (save.ufSlots[pi] !== save.uf) slotSelect('uf', pi); showMsg('Fight interrupted!', 'Your Ultimate Fighter bout was cut short, so it replays from the bell. Same seed, same fight.', 'Ring the bell', () => ufFight()); }
  else if (save.champSlots.some((o) => o && o.pending)) { const pi = save.champSlots.findIndex((o) => o && o.pending); if (save.champSlots[pi] !== save.champ) slotSelect('champ', pi); showMsg('Fight interrupted!', 'Your champion\'s fight was cut short, so it replays from the bell. Same seed, same fight.', 'Ring the bell', () => champFight(true)); }
  else if (migrateNote) showMsg('Welcome to v0.8!', migrateNote, 'Nice!');
  else checkBroke();
  window.__BB = { get ufWin() { return ufWin; }, get ufView() { return ufView; }, openUf, renderUf, U, get mpSteps() { return mpSteps; }, get mp() { return mp; }, myPid, openStatsInfo, renderChampEntry, version: VERSION, quality: () => ({ dpr, qCap }), save, pool, arenaPool, newMatchup, CAT, C, openChamp, get champView() { return champView; }, get champWin() { return champWin; }, get mu() { return mu; }, get match() { return match; }, get speed() { return speed; } };
  requestAnimationFrame((t) => { lastT = t; frame(t); });
})();
