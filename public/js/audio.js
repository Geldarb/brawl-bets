/* Brawl Bets v0.5 - all music and sound generated in code with WebAudio (no audio files, no copied tunes). */
(function () {
  'use strict';
  const A = { ac: null, master: null, musicBus: null, sfxBus: null, noise: null, musicOn: true, sfxOn: true, track: null, want: 'menu', step: 0, nextT: 0, timer: null, last: {} };
  const N = (semi) => 440 * Math.pow(2, (semi - 9) / 12); // semitones from C4 (C4 = 0)
  // Two original loops in C major / A minor. Each step is a 16th note; null = rest.
  const TRACKS = {
    menu: { bpm: 118, lead: [12, null, 16, null, 19, null, 16, 17, 19, null, 21, 19, 17, null, 16, null, 14, null, 17, null, 21, null, 19, 17, 16, null, 14, 12, 14, null, null, null,
      12, null, 16, null, 19, null, 24, 23, 21, null, 19, 17, 16, null, 14, null, 17, null, 16, null, 14, null, 12, 11, 12, null, null, null, 7, null, null, null],
      bass: [0, 0, 7, 7, 5, 5, 7, 7, -3, -3, 4, 4, 5, 5, 7, 7], hat: 0.5 },
    fight: { bpm: 152, lead: [21, 24, 28, 24, 26, null, 24, 21, 19, 21, 24, null, 21, null, 19, 16, 17, 21, 24, 21, 23, null, 21, 19, 16, 19, 21, null, 24, null, 23, null,
      21, 24, 28, 24, 31, null, 28, 26, 24, 26, 28, null, 26, 24, 23, 21, 17, 19, 21, 24, 23, 21, 19, 16, 21, null, 28, null, 21, null, null, null],
      bass: [-3, -3, 9, -3, -7, -7, 5, -7, -5, -5, 7, -5, -8, -8, 4, -8], hat: 1 },
  };
  function init() {
    if (A.ac) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; A.ac = new AC();
      A.master = A.ac.createGain(); A.master.gain.value = 0.8; A.master.connect(A.ac.destination);
      A.musicBus = A.ac.createGain(); A.musicBus.gain.value = A.musicOn ? 0.22 : 0; A.musicBus.connect(A.master);
      A.sfxBus = A.ac.createGain(); A.sfxBus.gain.value = 1; A.sfxBus.connect(A.master);
      const len = A.ac.sampleRate; A.noise = A.ac.createBuffer(1, len, A.ac.sampleRate); const d = A.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { A.ac = null; }
  }
  // mobile autoplay rule: nothing plays until the first tap
  function unlock() { init(); if (!A.ac) return; if (A.ac.state === 'suspended') A.ac.resume(); if (!A.timer) A.timer = setInterval(schedule, 40); }
  function tone(bus, type, f0, f1, t, dur, vol) { const o = A.ac.createOscillator(), g = A.ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02); }
  function noise(bus, t, dur, vol, type, f0, f1, q) { const s = A.ac.createBufferSource(), f = A.ac.createBiquadFilter(), g = A.ac.createGain(); s.buffer = A.noise; f.type = type || 'lowpass'; f.frequency.setValueAtTime(f0 || 2000, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q || 0.7; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
  function schedule() {
    if (!A.ac || A.ac.state !== 'running') return;
    const tr = TRACKS[A.want]; if (!tr) return;
    if (A.track !== A.want) { A.track = A.want; A.step = 0; A.nextT = A.ac.currentTime + 0.05; }
    const spb = 60 / tr.bpm / 4;
    if (A.nextT < A.ac.currentTime - 0.3) A.nextT = A.ac.currentTime + 0.05; // tab was asleep
    while (A.nextT < A.ac.currentTime + 0.18) {
      const t = A.nextT, i = A.step;
      if (A.musicOn) {
        const ln = tr.lead[i % tr.lead.length]; if (ln !== null) tone(A.musicBus, 'square', N(ln), N(ln), t, spb * 1.6, 0.16);
        if (i % 2 === 0) { const bn = tr.bass[(i >> 1) % tr.bass.length]; tone(A.musicBus, 'triangle', N(bn - 12), N(bn - 12), t, spb * 1.9, 0.5); }
        if (i % 4 === 0) tone(A.musicBus, 'sine', 120, 40, t, 0.12, 0.7); // kick
        if (i % 8 === 4) noise(A.musicBus, t, 0.1, 0.35, 'bandpass', 1800, 0, 0.8); // snare
        if (tr.hat && i % 2 === 1) noise(A.musicBus, t, 0.03, 0.12 * tr.hat, 'highpass', 7000);
      }
      A.nextT += spb; A.step++;
    }
  }
  const ok = (k, gap) => { if (!A.ac || !A.sfxOn || A.ac.state !== 'running') return false; const now = A.ac.currentTime; if (A.last[k] && now - A.last[k] < (gap || 0.03)) return false; A.last[k] = now; return true; };
  const T = () => A.ac.currentTime;
  const S = {
    hit(big) { if (!ok('hit')) return; const t = T(); noise(A.sfxBus, t, big ? 0.18 : 0.08, big ? 0.6 : 0.35, 'lowpass', big ? 1100 : 2200); tone(A.sfxBus, 'sine', big ? 170 : 240, 50, t, big ? 0.2 : 0.1, big ? 0.6 : 0.35); },
    crit() { if (!ok('crit', 0.06)) return; const t = T(); tone(A.sfxBus, 'square', 1400, 300, t, 0.14, 0.18); tone(A.sfxBus, 'sawtooth', 700, 120, t, 0.25, 0.2); noise(A.sfxBus, t, 0.22, 0.6, 'lowpass', 3000, 400); },
    dodge() { if (!ok('dodge', 0.08)) return; noise(A.sfxBus, T(), 0.22, 0.35, 'bandpass', 600, 3500, 3); },
    block() { if (!ok('block')) return; tone(A.sfxBus, 'square', 900, 600, T(), 0.06, 0.08); },
    shot() { if (!ok('shot', 0.05)) return; tone(A.sfxBus, 'triangle', 700, 200, T(), 0.15, 0.14); },
    bell() { if (!ok('bell', 0.3)) return; const t = T(); [1, 2.76, 5.4].forEach((m, i) => tone(A.sfxBus, 'sine', 830 * m, 830 * m, t, 1.4 - i * 0.35, 0.25 / (i + 1))); tone(A.sfxBus, 'sine', 830, 830, t + 0.22, 1.1, 0.18); },
    crowd(big) { if (!ok('crowd', 0.5)) return; const t = T(); for (let i = 0; i < 3; i++) noise(A.sfxBus, t + i * 0.05, big ? 1.6 : 0.8, big ? 0.22 : 0.1, 'bandpass', 700 + i * 500, 900 + i * 400, 0.9); },
    ko() { if (!ok('ko', 0.5)) return; const t = T(); tone(A.sfxBus, 'sine', 140, 30, t, 0.8, 0.7); noise(A.sfxBus, t, 0.6, 0.45, 'lowpass', 600); [784, 659, 523, 392].forEach((f, i) => tone(A.sfxBus, 'square', f, f, t + 0.25 + i * 0.11, 0.14, 0.12)); tone(A.sfxBus, 'square', 262, 262, t + 0.72, 0.5, 0.14); tone(A.sfxBus, 'square', 330, 330, t + 0.72, 0.5, 0.1); S.crowd(true); },
    coins(n) { if (!ok('coins', 0.2)) return; const t = T(), k = Math.min(6, 2 + Math.floor((n || 10) / 50)); for (let i = 0; i < k; i++) { tone(A.sfxBus, 'square', 988, 988, t + i * 0.07, 0.06, 0.09); tone(A.sfxBus, 'square', 1319, 1319, t + i * 0.07 + 0.035, 0.08, 0.09); } },
    fanfare() { if (!ok('fan', 0.3)) return; const t = T(); [523, 659, 784, 1047].forEach((f, i) => tone(A.sfxBus, 'square', f, f, t + i * 0.1, 0.16, 0.08)); },
    lose() { if (!ok('lose', 0.3)) return; const t = T(); [392, 370, 349, 330].forEach((f, i) => tone(A.sfxBus, 'triangle', f, f * 0.98, t + i * 0.18, 0.2, 0.2)); },
    ult() { if (!ok('ult', 0.3)) return; const t = T(); tone(A.sfxBus, 'sawtooth', 110, 880, t, 0.6, 0.18); noise(A.sfxBus, t + 0.4, 0.7, 0.5, 'lowpass', 4000, 300); },
  };
  window.BBAudio = Object.defineProperties(S, Object.getOwnPropertyDescriptors({
    unlock, get ctx() { return A.ac; },
    setMusic(on) { A.musicOn = !!on; if (A.musicBus) A.musicBus.gain.setTargetAtTime(on ? 0.22 : 0, A.ac.currentTime, 0.05); },
    setSfx(on) { A.sfxOn = !!on; },
    play(name) { A.want = name; },
    get state() { return { track: A.track, want: A.want, running: !!(A.ac && A.ac.state === 'running'), musicOn: A.musicOn, sfxOn: A.sfxOn, step: A.step }; },
  }));
})();
