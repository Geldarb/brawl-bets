// Brawl Bets server: static files + tiny zero-dependency WebSocket rooms for multiplayer.
// The server only relays matchups, bets and the fight seed. It never stores or touches coins.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, 'public'), PORT = process.env.PORT || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  if (u === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end('ok'); }
  let p = path.normalize(path.join(ROOT, u === '/' ? '/index.html' : u));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    const ext = path.extname(p);
    res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': ext === '.html' || u.endsWith('sw.js') ? 'no-cache' : 'public, max-age=300' });
    res.end(data);
  });
});

// ---------- minimal RFC 6455 WebSocket (text frames, ping/pong, close) ----------
function wsAccept(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return null; }
  const acc = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acc + '\r\n\r\n');
  socket.setNoDelay(true);
  const ws = { socket, open: true, buf: Buffer.alloc(0), onmsg: null, onclose: null, alive: true };
  ws.send = (obj) => { if (!ws.open) return; const data = Buffer.from(JSON.stringify(obj)); ws.socket.write(frame(1, data)); };
  ws.close = () => { if (!ws.open) return; ws.open = false; try { socket.write(frame(8, Buffer.alloc(0))); socket.end(); } catch (e) { /* gone */ } if (ws.onclose) ws.onclose(); };
  socket.on('data', (d) => {
    ws.buf = Buffer.concat([ws.buf, d]);
    if (ws.buf.length > 65536) return ws.close();
    for (;;) {
      if (ws.buf.length < 2) return;
      const b0 = ws.buf[0], b1 = ws.buf[1], op = b0 & 15, masked = b1 & 128; let len = b1 & 127, off = 2;
      if (len === 126) { if (ws.buf.length < 4) return; len = ws.buf.readUInt16BE(2); off = 4; } else if (len === 127) return ws.close();
      if (!masked) return ws.close();
      if (ws.buf.length < off + 4 + len) return;
      const mask = ws.buf.slice(off, off + 4), payload = Buffer.alloc(len);
      for (let i = 0; i < len; i++) payload[i] = ws.buf[off + 4 + i] ^ mask[i & 3];
      ws.buf = ws.buf.slice(off + 4 + len);
      if (op === 8) return ws.close();
      if (op === 9) { socket.write(frame(10, payload)); continue; }
      if (op === 10) { ws.alive = true; continue; }
      if (op === 1 && ws.onmsg) { let m; try { m = JSON.parse(payload.toString('utf8')); } catch (e) { continue; } ws.alive = true; ws.onmsg(m); }
    }
  });
  socket.on('close', () => { if (ws.open) { ws.open = false; if (ws.onclose) ws.onclose(); } });
  socket.on('error', () => { ws.open = false; });
  return ws;
}
function frame(op, data) {
  const len = data.length, head = len < 126 ? Buffer.from([128 | op, len]) : Buffer.from([128 | op, 126, len >> 8, len & 255]);
  return Buffer.concat([head, data]);
}

// ---------- rooms ----------
const Duel = require('./public/js/duel.js');
const rooms = new Map(), LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', MAX_PLAYERS = 4, START_DELAY = 3500;
const rnd32 = () => crypto.randomBytes(4).readUInt32LE(0);
function newCode() { for (;;) { let c = ''; for (let i = 0; i < 4; i++) c += LETTERS[crypto.randomInt(LETTERS.length)]; if (!rooms.has(c)) return c; } }
const cleanNick = (n) => String(n || '').replace(/[^\w '\-.!]/g, '').trim().slice(0, 14) || 'Player';
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
// v0.7: fighter-vs-fighter builds are relayed as-is after a generic clamp (numbers 0..100, short strings, small arrays).
// Every client then runs its own strict whitelist sanitiser before building the fight, so a tampered save can't break the sim.
function clampSpec(v, depth) {
  if (depth > 3) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v * 100) / 100)) : 0;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.replace(/[^\w #'\-.!]/g, '').slice(0, 24);
  if (Array.isArray(v)) return v.slice(0, 24).map((x) => clampSpec(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).slice(0, 40).forEach((k) => { if (/^[a-zA-Z0-9_]{1,16}$/.test(k)) o[k] = clampSpec(v[k], depth + 1); }); return o; }
  return null;
}
function clampDuelSpec(v, depth) {
  if (depth > 4) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.max(0, Math.min(300, Math.round(v * 100) / 100)) : 0;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.replace(/[^\w #'\-.!]/g, '').slice(0, 28);
  if (Array.isArray(v)) return v.slice(0, 24).map((x) => clampDuelSpec(x, depth + 1));
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).slice(0, 40).forEach((k) => { if (/^[a-zA-Z0-9_]{1,20}$/.test(k)) o[k] = clampDuelSpec(v[k], depth + 1); }); return o; }
  return null;
}
const DUEL_W_TIER = {
  oak_staff: 'C', iron_hammer: 'C', hunting_bow: 'C', twin_daggers: 'C', apprentice_wand: 'C', boarding_cutlass: 'C', wheelchair: 'C', minigun: 'C',
  storm_spear: 'R', frost_scythe: 'R', titan_maul: 'R', gale_bow: 'R', racing_wheelchair: 'R', heavy_minigun: 'R',
  dragon_fangs: 'L', sun_staff: 'L', void_scythe: 'L', thunder_hammer: 'L', thunder_wheelchair: 'L', dragon_minigun: 'L',
};
const DUEL_W_COST = { '': 0, C: 8, R: 16, L: 24 };
const DUEL_Q_COST = { none: 0, giant: 14, tiny: 12, clone: 16, banana: 12, glass: 12, tank: 15, vampire: 12, lucky: 12, spring: 10, cactus: 12, party: 12, berserk: 12 };
const duelWCost = (w) => DUEL_W_COST[DUEL_W_TIER[w] || ''] || 0;
const duelQCost = (q) => DUEL_Q_COST[q] || 0;
function duelSpent(b) {
  const st = (b && b.stats) || {};
  let sum = 0;
  for (const k of ['power', 'speed', 'defence', 'hp', 'special']) sum += Math.max(0, Math.floor(Number(st[k]) || 0));
  return sum + duelWCost(b && b.weapon) + duelQCost(b && b.quirk);
}
function duelShift(prev, cur) {
  if (!prev) return 0;
  let sh = 0;
  for (const k of ['power', 'speed', 'defence', 'hp', 'special']) {
    const a = Math.max(0, Math.floor(Number(prev.stats && prev.stats[k]) || 0));
    const b = Math.max(0, Math.floor(Number(cur.stats && cur.stats[k]) || 0));
    if (b < a) sh += (a - b);
  }
  const pw = prev.weapon || '', cw = cur.weapon || '';
  if (pw !== cw) { const pc = duelWCost(pw), cc = duelWCost(cw); sh += pc > cc ? (pc - cc) : (pw ? 4 : 0); }
  const pq = prev.quirk || 'none', cq = cur.quirk || 'none';
  if (pq !== cq) { const pc = duelQCost(pq), cc = duelQCost(cq); sh += pc > cc ? (pc - cc) : (pq !== 'none' ? 4 : 0); }
  return sh;
}
const EMOTES = 12, CHAT_MAX = 80;
function view(room, forPid) {
  let draftView = null;
  if (room.draft) {
    const d = room.draft, mine = forPid && d.byPid ? d.byPid[forPid] : null;
    draftView = {
      extreme: !!d.extreme,
      arena: d.arena,
      drafters: d.drafters || [],
      progress: (d.drafters || []).map((pid) => {
        const st = d.byPid[pid], pl = room.players.get(pid);
        return { pid, nick: pl ? pl.nick : 'Player', connected: !!(pl && pl.ws && pl.ws.open), step: st ? st.step : 0, done: !!(st && st.step >= 8) };
      }),
      you: mine ? {
        step: mine.step,
        offerSeeds: mine.offerSeeds.slice(0, Math.min(8, mine.step + 1)),
        fighterChoices: mine.fighterChoices,
        relicChoices: mine.relicChoices,
      } : null,
    };
  }
  let duelView = null;
  if (room.duel) {
    const d = room.duel;
    duelView = {
      extreme: !!d.extreme,
      arena: d.arena,
      round: d.round,
      scores: d.scores.slice(),
      winnerSide: d.winnerSide,
      lastLoser: d.lastLoser,
      history: d.history,
      players: (d.players || []).map((pid) => {
        const pl = room.players.get(pid);
        return { pid, nick: pl ? pl.nick : 'Player', connected: !!(pl && pl.ws && pl.ws.open), budget: d.budgets[pid] || (d.extreme ? 200 : 100), ready: !!d.ready[pid] };
      }),
      // Visibility rule: hidden in round 1; after each round, lastBuilds shows the build used in that round; current edits stay private to forPid
      lastBuilds: d.lastBuilds,
      youBuild: forPid && d.current ? (d.current[forPid] || null) : null,
      finalBuilds: room.phase === 'duel_done' ? d.lastBuilds : null,
      settings: Duel.cleanSettings(d.settings),
      series: d.series || 0,
      lastBonus: d.lastBonus || null,
    };
  }
  return { code: room.code, host: room.host, phase: room.phase, round: room.round, matchup: room.matchup, fight: room.fight, draft: draftView, duel: duelView, h2h: room.h2h, chat: room.chat,
    players: [...room.players.values()].map((p) => ({ pid: p.pid, nick: p.nick, connected: !!(p.ws && p.ws.open), bet: p.bet, result: p.result, hasFighter: !!p.spec })) };
}
function broadcast(room) { const now = Date.now(); for (const p of room.players.values()) if (p.ws && p.ws.open) p.ws.send({ t: 'state', room: view(room, p.pid), you: p.pid, now }); }
function connected(room) { return [...room.players.values()].filter((p) => p.ws && p.ws.open); }
function maybeStart(room) {
  if (room.phase !== 'betting' || !room.matchup) return;
  const on = connected(room);
  if (!on.length || !on.every((p) => p.bet)) return;
  let fvf = null;
  if (room.matchup.fvf) { const f = on.filter((p) => p.spec).sort((x, y) => x.specAt - y.specAt).slice(0, 2); if (f.length < 2) return; fvf = f.map((p) => ({ pid: p.pid, nick: p.nick, spec: p.spec })); }
  // everyone has locked in: only NOW does the server roll a fresh random seed, so no result can be known or fixed in advance
  room.phase = 'fighting'; room.fight = { id: room.round + '-' + rnd32().toString(36), seed: rnd32(), startAt: Date.now() + START_DELAY, speeds: [[0, 1]], fvf };
  broadcast(room);
}
function newRound(room, matchup) {
  room.round++; room.phase = 'betting'; room.fight = null; room.draft = null; room.duel = null;
  room.matchup = Object.assign(matchup, { oddsSeed: rnd32() });
  for (const p of room.players.values()) { p.bet = null; p.result = null; p.spec = null; }
  broadcast(room);
}
function newDraftLobby(room, arena, extreme) {
  room.round++; room.phase = 'draft_wait'; room.fight = null; room.duel = null;
  room.matchup = { draft: true, extreme: !!extreme, arena, oddsSeed: rnd32() };
  room.draft = { extreme: !!extreme, arena, drafters: [], byPid: {} };
  for (const p of room.players.values()) { p.bet = null; p.result = null; p.spec = null; }
  broadcast(room);
}
function newDuelLobby(room, arena, extreme) {
  room.round++; room.phase = 'duel_wait'; room.fight = null; room.draft = null;
  room.matchup = { duel: true, extreme: !!extreme, arena, oddsSeed: rnd32() };
  room.duel = { extreme: !!extreme, arena, settings: Duel.cleanSettings(room.duel && room.duel.settings), series: 0, players: [], round: 1, scores: [0, 0], budgets: {}, current: {}, lastBuilds: null, ready: {}, history: [], lastLoser: null, winnerSide: -1 };
  for (const p of room.players.values()) { p.bet = null; p.result = null; p.spec = null; }
  broadcast(room);
}
const VOTE_MS = 30000;
// Decide an open draw vote: both say draw -> draw; anyone says continue -> continue; a disconnected player counts as continue;
// no decision after 30s -> continue.
function settleVote(room, vt) {
  if (!vt || vt.outcome || !room.fight || !room.fight.draft) return;
  const ids = room.fight.draft.sides.map((sd) => sd.pid);
  const vals = ids.map((pid) => vt.v[pid] || null);
  if (vals.some((v) => v === 'continue')) vt.outcome = 'continue';
  else if (vals.every((v) => v === 'draw')) vt.outcome = 'draw';
  else if (ids.some((pid) => { const q = room.players.get(pid); return !(q && q.ws && q.ws.open); })) vt.outcome = 'continue';
  else if (Date.now() >= vt.deadline) vt.outcome = 'continue';
  if (vt.outcome) vt.closedAt = Date.now();
}
function checkVotes() {
  for (const room of rooms.values()) {
    const f = room.fight; if (!f || !f.draft || !f.votes) continue;
    const vt = f.votes[f.votes.length - 1];
    if (vt && !vt.outcome) { settleVote(room, vt); if (vt.outcome) broadcast(room); }
  }
}
setInterval(checkVotes, 500);

function handle(ws, m, ctx) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'ping') return ws.send({ t: 'pong', now: Date.now(), echo: m.echo });
  if (m.t === 'hello') {
    const pid = typeof m.pid === 'string' && /^[a-z0-9]{8,20}$/.test(m.pid) ? m.pid : null; if (!pid) return ws.send({ t: 'err', msg: 'Bad player id' });
    let room;
    if (m.create) { room = { code: newCode(), host: pid, phase: 'lobby', round: 0, matchup: null, fight: null, players: new Map(), empty: 0, h2h: {}, chat: [] }; rooms.set(room.code, room); }
    else { room = rooms.get(String(m.code || '').toUpperCase()); if (!room) return ws.send({ t: 'err', code: 'noroom', msg: 'No room with code ' + String(m.code || '').toUpperCase().slice(0, 4) + '. Check the code or ask your friend for a new one.' }); }
    let p = room.players.get(pid);
    if (!p) { if (room.players.size >= MAX_PLAYERS) return ws.send({ t: 'err', msg: 'That room is full.' }); p = { pid, nick: cleanNick(m.nick), bet: null, result: null }; room.players.set(pid, p); }
    else p.nick = cleanNick(m.nick || p.nick);
    if (p.ws && p.ws !== ws && p.ws.open) { p.ws.onclose = null; p.ws.close(); }
    p.ws = ws; ctx.room = room; ctx.p = p;
    if (!room.players.get(room.host) || !(room.players.get(room.host).ws && room.players.get(room.host).ws.open)) room.host = pid;
    return broadcast(room);
  }
  const room = ctx.room, p = ctx.p; if (!room || !p) return;
  const isHost = room.host === p.pid;
  if (m.t === 'matchup' && isHost && room.phase !== 'fighting' && m.duel) {
    const arena = int(m.arena, 0, 31); if (arena === null) return;
    return newDuelLobby(room, arena, !!m.extreme);
  }
  if (m.t === 'duel_settings' && isHost && (room.phase === 'duel_wait' || room.phase === 'duel_done') && room.duel) {
    room.duel.settings = Duel.cleanSettings(Object.assign({}, room.duel.settings, m.settings && typeof m.settings === 'object' ? m.settings : {}));
    return broadcast(room);
  }
  if (m.t === 'duel_opts' && isHost && (room.phase === 'duel_wait' || room.phase === 'duel_done') && room.duel) {
    room.duel.extreme = !!m.extreme;
    if (room.matchup) room.matchup.extreme = !!m.extreme;
    return broadcast(room);
  }
  if (m.t === 'duel_start' && isHost && (room.phase === 'duel_wait' || room.phase === 'duel_done') && room.duel) {
    const on = connected(room);
    if (on.length < 2) return ws.send({ t: 'err', msg: 'Need 2 players in the room to start a Duel.' });
    const d = room.duel; d.settings = Duel.cleanSettings(d.settings); d.series = (d.series || 0) + 1;
    const startPts = Duel.startPoints(d.settings, d.extreme);
    const pls = on.slice(0, 2).map((q) => q.pid);
    room.round++; room.phase = 'duel_build'; room.fight = null;
    d.players = pls; d.round = 1; d.scores = [0, 0];
    d.budgets = { [pls[0]]: startPts, [pls[1]]: startPts };
    d.current = {}; d.lastBuilds = null; d.ready = {}; d.history = []; d.lastLoser = null; d.winnerSide = -1;
    for (const q of room.players.values()) q.result = null;
    return broadcast(room);
  }
  if (m.t === 'duel_cancel' && isHost && room.phase === 'duel_build' && room.duel) {
    room.phase = 'duel_wait'; room.duel.players = []; room.duel.ready = {};
    return broadcast(room);
  }
  if (m.t === 'duel_unready' && room.phase === 'duel_build' && room.duel && room.duel.players.includes(p.pid)) {
    room.duel.ready[p.pid] = false;
    return broadcast(room);
  }
  if (m.t === 'duel_ready' && room.phase === 'duel_build' && room.duel && room.duel.players.includes(p.pid)) {
    const d = room.duel;
    if (!m.build || typeof m.build !== 'object' || JSON.stringify(m.build).length > 8000) return ws.send({ t: 'err', msg: 'Invalid build.' });
    const build = clampDuelSpec(m.build, 0);
    const budget = d.budgets[p.pid] || (d.extreme ? 200 : 100);
    const sp = duelSpent(build);
    if (sp > budget) return ws.send({ t: 'err', msg: 'Build exceeds point budget (' + sp + '/' + budget + ').' });
    const prev = d.round > 1 && d.lastBuilds ? d.lastBuilds[p.pid] : null;
    if (prev) {
      const sh = duelShift(prev, build), lim = Duel.cleanSettings(d.settings).shift;
      if (lim >= 0 && sh > lim) return ws.send({ t: 'err', msg: 'Between-round shift limit is ' + lim + ' pts (used ' + sh + ').' });
    }
    const sigFrom = Duel.cleanSettings(d.settings).sigRound;
    if (d.round >= sigFrom && (!build.sig || !String(build.sig.name || '').trim())) {
      return ws.send({ t: 'err', msg: (sigFrom === 1 ? 'Forge your signature move to ready up!' : 'Forge your signature move (needed from round ' + sigFrom + ') to ready up!') });
    }
    d.current[p.pid] = build;
    d.ready[p.pid] = true;
    if (d.players.every((pid) => d.ready[pid] && d.current[pid])) {
      // Both players locked in: roll a fresh random seed NOW (never fixed in advance)
      room.phase = 'fighting';
      for (const q of room.players.values()) q.result = null;
      room.fight = {
        id: room.round + '-d' + d.round + '-' + rnd32().toString(36),
        seed: rnd32(),
        startAt: Date.now() + 3500,
        speeds: [[0, 1]],
        duel: {
          settings: Duel.cleanSettings(d.settings),
          series: d.series,
          round: d.round,
          extreme: !!d.extreme,
          arena: d.arena,
          scores: d.scores.slice(),
          sides: d.players.map((pid) => {
            const pl = room.players.get(pid);
            return { pid, nick: pl ? pl.nick : 'Player', build: d.current[pid] };
          }),
        },
      };
    }
    return broadcast(room);
  }
  if (m.t === 'matchup' && isHost && room.phase !== 'fighting' && m.draft) {
    const arena = int(m.arena, 0, 31); if (arena === null) return;
    return newDraftLobby(room, arena, !!m.extreme);
  }
  if (m.t === 'draft_opts' && isHost && room.phase === 'draft_wait' && room.draft) {
    room.draft.extreme = !!m.extreme;
    if (room.matchup) room.matchup.extreme = !!m.extreme;
    return broadcast(room);
  }
  if (m.t === 'draft_start' && isHost && room.phase === 'draft_wait' && room.draft) {
    const on = connected(room);
    if (on.length < 2) return ws.send({ t: 'err', msg: 'Need 2 players in the room to start the draft.' });
    const drafters = on.slice(0, 2).map((q) => q.pid);
    room.phase = 'drafting'; room.draft.drafters = drafters; room.draft.byPid = {};
    for (const pid of drafters) {
      room.draft.byPid[pid] = { step: 0, offerSeeds: Array.from({ length: 8 }, () => rnd32()), fighterChoices: [], relicChoices: [] };
    }
    return broadcast(room);
  }
  if (m.t === 'draft_cancel' && isHost && room.phase === 'drafting' && room.draft) {
    room.phase = 'draft_wait'; room.draft.drafters = []; room.draft.byPid = {};
    return broadcast(room);
  }
  if (m.t === 'draft_pick' && room.phase === 'drafting' && room.draft && room.draft.byPid[p.pid]) {
    const st = room.draft.byPid[p.pid], step = int(m.step, 0, 7), ch = int(m.choice, 0, 2);
    if (step === null || ch === null || st.step !== step) return;
    if (step < 5) st.fighterChoices.push(ch); else st.relicChoices.push(ch);
    st.step++;
    if (room.draft.drafters.every((pid) => room.draft.byPid[pid] && room.draft.byPid[pid].step >= 8)) {
      // Both players locked all 5 fighters + 3 relics: roll fresh random fight seed NOW (never fixed in advance)
      room.phase = 'fighting';
      room.fight = {
        id: room.round + '-' + rnd32().toString(36),
        seed: rnd32(),
        startAt: Date.now() + 4500,
        speeds: [[0, 1]],
        draft: {
          extreme: !!room.draft.extreme,
          arena: room.draft.arena,
          sides: room.draft.drafters.map((pid) => {
            const pl = room.players.get(pid), s = room.draft.byPid[pid];
            return { pid, nick: pl ? pl.nick : 'Player', offerSeeds: s.offerSeeds, fighterChoices: s.fighterChoices, relicChoices: s.relicChoices };
          }),
        },
      };
    }
    return broadcast(room);
  }
  if (m.t === 'matchup' && isHost && room.phase !== 'fighting' && m.fvf) {
    const arena = int(m.arena, 0, 31); if (arena === null) return;
    return newRound(room, { fvf: true, arena });
  }
  if (m.t === 'fighter' && room.phase === 'betting' && room.matchup && room.matchup.fvf) {
    if (!m.spec || typeof m.spec !== 'object' || JSON.stringify(m.spec).length > 4000) return;
    p.spec = clampSpec(m.spec, 0); p.specAt = Date.now(); p.bet = { fighter: true };
    broadcast(room); return maybeStart(room);
  }
  if (m.t === 'chat' || m.t === 'emote') {
    const now = Date.now(); p.chatT = (p.chatT || []).filter((t) => now - t < 5000); if (p.chatT.length >= 5) return ws.send({ t: 'err', code: 'slow', msg: 'Easy, champ! Slow down a sec.' });
    let line;
    if (m.t === 'emote') { const e = int(m.e, 0, EMOTES - 1); if (e === null) return; line = { pid: p.pid, nick: p.nick, e }; }
    else { const text = String(m.text || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, CHAT_MAX); if (!text) return; line = { pid: p.pid, nick: p.nick, text }; }
    p.chatT.push(now); line.id = rnd32().toString(36); room.chat.push(line); if (room.chat.length > 20) room.chat.shift();
    for (const q of room.players.values()) if (q.ws && q.ws.open) q.ws.send(Object.assign({ t: 'chat' }, line));
    return;
  }
  if (m.t === 'matchup' && isHost && room.phase !== 'fighting') {
    const a = int(m.a, 0, 40), b = int(m.b, 0, 40), arena = int(m.arena, 0, 31);
    if (a === null || b === null || a === b || arena === null) return;
    return newRound(room, { a, b, arena });
  }
  if (m.t === 'bet' && room.phase === 'betting' && room.matchup) {
    if (m.watch) { p.bet = { watch: true }; p.spec = null; }
    else if (room.matchup.fvf) return;
    else { const pick = int(m.pick, 0, 1), stake = int(m.stake, 1, 1e9); const odds = Number(m.odds); if (pick === null || stake === null || !(odds >= 1 && odds < 1000)) return; p.bet = { pick, stake, odds }; }
    broadcast(room); return maybeStart(room);
  }
  if (m.t === 'unbet' && room.phase === 'betting') { p.bet = null; p.spec = null; return broadcast(room); }
  if (m.t === 'speed' && isHost && room.phase === 'fighting' && room.fight) {
    const s = [1, 2, 4].includes(m.s) ? m.s : 1, at = Math.max(Date.now(), room.fight.startAt) - room.fight.startAt;
    const sp = room.fight.speeds; if (sp.length > 60) return;
    if (sp[sp.length - 1][1] !== s) sp.push([at, s]);
    return broadcast(room);
  }
  // v0.9.1 draw vote: a client reports it reached draw vote n (paused at an exact sim tick). The server opens a 30s vote.
  if (m.t === 'vote_reach' && room.fight && room.fight.draft && m.fightId === room.fight.id && room.phase === 'fighting') {
    const n = int(m.n, 1, 500); if (n === null) return;
    const f = room.fight; f.votes = f.votes || [];
    if (f.votes.length === n - 1) { f.votes.push({ n, openAt: Date.now(), deadline: Date.now() + VOTE_MS, v: {}, outcome: null }); return broadcast(room); }
    return;
  }
  if (m.t === 'vote' && room.fight && room.fight.draft && m.fightId === room.fight.id) {
    const n = int(m.n, 1, 500); if (n === null) return;
    const f = room.fight, vt = f.votes && f.votes[n - 1];
    if (!vt || vt.outcome || room.fight.draft.sides.every((sd) => sd.pid !== p.pid)) return;
    if (m.v !== 'draw' && m.v !== 'continue') return;
    vt.v[p.pid] = m.v;
    settleVote(room, vt);
    return broadcast(room);
  }
  if (m.t === 'result' && room.fight && m.fightId === room.fight.id) {
    const winner = room.fight.draft ? int(m.winner, -1, 1) : int(m.winner, 0, 1); p.result = { winner, won: !!m.won, payout: int(m.payout, 0, 1e12) || 0, coins: int(m.coins, 0, 1e12) };
    if (room.fight.fvf && winner !== null && !room.fight.recorded) {
      room.fight.recorded = true; const [A, B] = room.fight.fvf, key = [A.nick, B.nick].sort().join(' vs '), w = room.fight.fvf[winner].nick;
      const r = room.h2h[key] || (room.h2h[key] = {}); r[w] = (r[w] || 0) + 1; room.fight.fvfWinner = winner;
      if (Object.keys(room.h2h).length > 30) delete room.h2h[Object.keys(room.h2h)[0]];
    }
    if (room.fight.duel && room.duel && winner !== null && !room.fight.recorded) {
      room.fight.recorded = true;
      room.fight.duelWinner = winner;
      const d = room.duel;
      d.scores[winner]++;
      const [s0, s1] = room.fight.duel.sides;
      d.lastBuilds = { [s0.pid]: s0.build, [s1.pid]: s1.build };
      const how = typeof m.how === 'string' ? m.how.replace(/[^a-zA-Z ]/g, '').slice(0, 12) : 'ko';
      const hp = Array.isArray(m.hp) ? m.hp.slice(0, 2).map((x) => Math.max(0, Math.min(100, Math.round(Number(x) || 0)))) : null;
      d.history.push({ round: d.round, winner, how: how || 'ko', names: [s0.build.name || s0.nick, s1.build.name || s1.nick], nicks: [s0.nick, s1.nick], hp });
      // v0.9.3: after every round BOTH players get bonus points; the loser gets 2x the winner's amount
      const per = Duel.cleanSettings(d.settings).perRound, startPts0 = Duel.startPoints(Duel.cleanSettings(d.settings), d.extreme);
      const winPid = d.players[winner], loserPid = d.players[1 - winner];
      d.lastLoser = loserPid;
      d.budgets[winPid] = (d.budgets[winPid] || startPts0) + per;
      d.budgets[loserPid] = (d.budgets[loserPid] || startPts0) + per * 2;
      d.lastBonus = { [winPid]: per, [loserPid]: per * 2 };
      if (d.scores[winner] >= Duel.winsNeeded(Duel.cleanSettings(d.settings))) {
        d.winnerSide = winner;
        room.phase = 'duel_done';
        const key = [s0.nick, s1.nick].sort().join(' vs '), wNick = room.fight.duel.sides[winner].nick;
        const r = room.h2h[key] || (room.h2h[key] = {}); r[wNick] = (r[wNick] || 0) + 1;
        if (Object.keys(room.h2h).length > 30) delete room.h2h[Object.keys(room.h2h)[0]];
      } else {
        d.round++;
        d.ready = {};
        room.phase = 'duel_build';
      }
      return broadcast(room);
    }
    if (room.fight.draft && winner !== null && !room.fight.recorded) {
      room.fight.recorded = true;
      if (winner < 0) { room.fight.draftWinner = -1; if (room.phase === 'fighting') room.phase = 'done'; return broadcast(room); }
      const [A, B] = room.fight.draft.sides, key = [A.nick, B.nick].sort().join(' vs '), w = room.fight.draft.sides[winner].nick;
      const r = room.h2h[key] || (room.h2h[key] = {}); r[w] = (r[w] || 0) + 1; room.fight.draftWinner = winner;
      if (Object.keys(room.h2h).length > 30) delete room.h2h[Object.keys(room.h2h)[0]];
    }
    if (room.phase === 'fighting') room.phase = 'done';
    return broadcast(room);
  }
}
server.on('upgrade', (req, socket) => {
  if ((req.url || '').split('?')[0] !== '/ws') return socket.destroy();
  const ws = wsAccept(req, socket); if (!ws) return;
  const ctx = { room: null, p: null };
  ws.onmsg = (m) => { try { handle(ws, m, ctx); } catch (e) { console.error('ws error', e); } };
  ws.onclose = () => {
    const room = ctx.room; if (!room) return;
    if (room.host === ctx.p.pid) { const next = connected(room).find((q) => q.pid !== ctx.p.pid); if (next) room.host = next.pid; }
    const f = room.fight;
    if (f && f.draft && f.votes && f.votes.length) settleVote(room, f.votes[f.votes.length - 1]);
    broadcast(room); maybeStart(room);
  };
});
// keep sockets alive behind proxies, drop dead ones, and forget rooms that stay empty for 15 minutes
setInterval(() => {
  for (const [code, room] of rooms) {
    for (const p of room.players.values()) if (p.ws && p.ws.open) { if (!p.ws.alive) { p.ws.close(); continue; } p.ws.alive = false; try { p.ws.socket.write(frame(9, Buffer.alloc(0))); } catch (e) { /* gone */ } }
    if (connected(room).length === 0) { room.empty += 20; if (room.empty > 900) rooms.delete(code); } else room.empty = 0;
  }
}, 20000);
server.listen(PORT, () => console.log('Brawl Bets on ' + PORT));
