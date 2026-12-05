// All sound is made here, none is loaded.
//
// Background: a slow four-chord loop with a soft beat, the kind of tape you
// would play on a roof in the evening. The pad gets darker as the sun goes
// down, the beat only runs while a game is on, and crickets take over at night.
// Game sounds: the hop, the bounce, rim, board, net and the chimes for a basket.
//
// The two go through separate gains, `bg` and `fx`; see shared/sound-panel.js.

import { RECORDED, musicLoop } from '../../../shared/music.js?v=0a7d373f';
// the recorded tracks; with RECORDED off, the music made below plays instead
const MUSIC = ['a', 'b'].map((n) => new URL(`../music/${n}.mp3`, import.meta.url));
const MUSIC_GAIN = 0.55;

const BEAT = 0.4; // one eighth note, in seconds
// Dm9, G13, Cmaj9, Am9 as semitones above C2
const CHORDS = [[14, 24, 29, 33, 40], [7, 23, 29, 33, 40], [12, 23, 28, 31, 38], [9, 24, 28, 31, 36]];
const PENTA = [0, 2, 4, 7, 9];
const C2 = 65.41;
const hz = (semi) => C2 * 2 ** (semi / 12);

export class Sound {
  constructor() { this.ctx = null; this.music = 1; this.level = 1; this.day = 0.7; this.beat = false; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); if (this.track) this.track.start(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createDynamicsCompressor(); this.master.threshold.value = -14; this.master.ratio.value = 4;
    const out = c.createGain(); out.gain.value = 0.9; this.master.connect(out); out.connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = this.level; this.fx.connect(this.master);
    this.bg = c.createGain(); this.bg.gain.value = this.music; this.bg.connect(this.master);
    // a small room for the chimes and the keys
    this.wet = c.createGain(); this.wet.gain.value = 0.3;
    this.wetBg = c.createGain(); this.wetBg.gain.value = 0.35;
    for (const [src, dst] of [[this.wet, this.fx], [this.wetBg, this.bg]]) for (const [t, fb] of [[0.23, 0.36], [0.37, 0.3]]) {
      const d = c.createDelay(1); d.delayTime.value = t;
      const g = c.createGain(); g.gain.value = fb;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      src.connect(d); d.connect(lp); lp.connect(g); g.connect(d); lp.connect(dst);
    }
    // the pad goes through one filter that follows the sun
    this.padLp = c.createBiquadFilter(); this.padLp.type = 'lowpass'; this.padLp.frequency.value = 900; this.padLp.Q.value = 0.4;
    this.padLp.connect(this.bg);
    if (RECORDED) { this.track = musicLoop(c, this.bg, MUSIC, { gain: MUSIC_GAIN }); this.track.start(); } else {
      this.ambience();
      this.stepAt = c.currentTime + 0.15; this.stepNo = 0;
      this.timer = setInterval(() => this.schedule(), 90);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else c.resume(); });
  }

  setLevels(music, level) {
    this.music = music; this.level = level;
    if (!this.ctx) return;
    this.bg.gain.setTargetAtTime(music, this.ctx.currentTime, 0.08);
    this.fx.gain.setTargetAtTime(level, this.ctx.currentTime, 0.08);
  }

  // 1 afternoon .. 0 sunset .. -1 night
  setDay(d) {
    this.day = d;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.padLp.frequency.setTargetAtTime(520 + 1500 * Math.max(0, d), t, 0.4);
    if (this.crickets) this.crickets.gain.setTargetAtTime(d < -0.2 ? 0.05 * Math.min(1, (-d - 0.2) * 2.5) : 0, t, 0.5);
  }

  noiseBuffer() {
    if (this.nb) return this.nb;
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this.nb = b);
  }

  ambience() {
    const c = this.ctx;
    // the city far below: low noise that swells a little
    const n = c.createBufferSource(); n.buffer = this.noiseBuffer(); n.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const g = c.createGain(); g.gain.value = 0;
    g.gain.setTargetAtTime(0.03, c.currentTime, 2);
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.09; lg.gain.value = 0.012; l.connect(lg); lg.connect(g.gain);
    n.connect(lp); lp.connect(g); g.connect(this.bg); n.start(); l.start();
    // crickets: a high tone chopped twice
    this.crickets = c.createGain(); this.crickets.gain.value = 0; this.crickets.connect(this.bg);
    const o = c.createOscillator(); o.frequency.value = 4300;
    const chop = c.createGain(); chop.gain.value = 0.5;
    const fast = c.createOscillator(), fg = c.createGain(); fast.type = 'square'; fast.frequency.value = 31; fg.gain.value = 0.5;
    const slow = c.createOscillator(), sg = c.createGain(), gate = c.createGain(); slow.type = 'square'; slow.frequency.value = 1.3; sg.gain.value = 0.5; gate.gain.value = 0.5;
    fast.connect(fg); fg.connect(chop.gain); slow.connect(sg); sg.connect(gate.gain);
    o.connect(chop); chop.connect(gate); gate.connect(this.crickets);
    o.start(); fast.start(); slow.start();
  }

  // ---------------------------------------------------------------- the loop
  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.stepAt < c.currentTime - 0.5) this.stepAt = c.currentTime + 0.05;
    while (this.stepAt < c.currentTime + 0.25) { this.playStep(this.stepNo++, this.stepAt); this.stepAt += BEAT; }
  }

  playStep(no, t) {
    if (!this.music) return;
    const s = no % 8, bar = Math.floor(no / 8) % 4, chord = CHORDS[bar];
    const swing = s % 2 ? 0.045 : 0;
    if (s === 0) this.pad(chord, t);
    // keys: a note of the chord now and then, more of them while a game is on
    if (Math.random() < (this.beat ? 0.42 : 0.25) && this.day > -0.6) {
      const n = chord[1 + ((Math.random() * 4) | 0)] + 12 + (Math.random() < 0.3 ? 12 : 0);
      this.key(hz(n), t + swing, 0.05);
    }
    if (!this.beat) return;
    if (s === 0 || s === 5 || (s === 3 && bar === 3)) this.kick(t + swing);
    if (s === 2 || s === 6) this.snare(t);
    this.hat(t + swing, s % 2 ? 0.014 : 0.026);
    if (s === 0 || s === 3 || s === 5) this.bass(hz(chord[0]), t + swing, s === 0 ? 0.7 : 0.3);
  }

  pad(chord, t) {
    const c = this.ctx, len = BEAT * 8;
    for (let i = 1; i < chord.length; i++) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = i % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = hz(chord[i] + 12); o.detune.value = (i - 2.5) * 5;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.018, t + 1.1);
      g.gain.setValueAtTime(0.018, t + len - 0.4); g.gain.linearRampToValueAtTime(0.0001, t + len + 1.4);
      o.connect(g); g.connect(this.padLp); o.start(t); o.stop(t + len + 1.5);
    }
  }

  key(f, t, vol) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
    o.type = 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 4; g2.gain.setValueAtTime(0.25, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.bg); g.connect(this.wetBg);
    o.start(t); o2.start(t); o.stop(t + 1.3); o2.stop(t + 0.2);
  }

  kick(t) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g); g.connect(this.bg); o.start(t); o.stop(t + 0.3);
  }

  bass(f, t, len) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(this.bg); o.start(t); o.stop(t + len + 0.05);
  }

  burst(t, type, freq, q, vol, len, dest) {
    const c = this.ctx, n = c.createBufferSource(); n.buffer = this.noiseBuffer();
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random() * 1.5); n.stop(t + len + 0.05);
    return f;
  }
  snare(t) { this.burst(t, 'bandpass', 1700, 0.8, 0.05, 0.13, this.bg); }
  hat(t, vol) { this.burst(t, 'highpass', 7000, 0.5, vol, 0.045, this.bg); }

  // ------------------------------------------------------------ game sounds
  ok() { return this.ctx && this.level > 0; }

  chime(step, vol = 0.12, delay = 0, long = 1) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const f = hz(36 + PENTA[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5));
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
    o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 3.01; g2.gain.value = 0.18;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9 * long);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.fx); g.connect(this.wet);
    o.start(t); o2.start(t); o.stop(t + long); o2.stop(t + long);
  }

  tap() {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.08);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + 0.15);
    this.burst(t, 'bandpass', 900, 0.7, 0.035, 0.1, this.fx).frequency.exponentialRampToValueAtTime(2200, t + 0.09);
  }

  bounce(v) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime, k = Math.min(1, v / 16), o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150 + 50 * k, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 + 0.3 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(this.fx); o.start(t); o.stop(t + 0.22);
    this.burst(t, 'bandpass', 480, 1.2, 0.02 + 0.1 * k, 0.07, this.fx);
  }

  rim(v) {
    if (!this.ok()) return;
    const c = this.ctx, t = c.currentTime, k = Math.min(1, v / 12);
    for (const [f, a, len] of [[523, 0.1, 0.5], [1318, 0.06, 0.32], [2090, 0.035, 0.2], [3140, 0.02, 0.12]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f * (0.985 + Math.random() * 0.03);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a * (0.3 + 0.7 * k), t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(this.fx); g.connect(this.wet); o.start(t); o.stop(t + len + 0.02);
    }
  }

  board(v) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime, k = Math.min(1, v / 12);
    this.burst(t, 'bandpass', 260, 3, 0.1 + 0.3 * k, 0.1, this.fx);
    this.burst(t, 'bandpass', 720, 4, 0.04 + 0.1 * k, 0.05, this.fx);
  }

  net(vol = 0.16) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime, f = this.burst(t, 'bandpass', 3600, 0.9, vol, 0.34, this.fx);
    f.frequency.exponentialRampToValueAtTime(900, t + 0.3);
  }

  score(streak, swish) {
    this.net(swish ? 0.2 : 0.13);
    const base = Math.min(streak, 8);
    this.chime(base, 0.11, 0.03);
    this.chime(base + 2, 0.1, 0.11);
    if (swish) this.chime(base + 4, 0.1, 0.19, 1.4);
    if (streak >= 3) this.chime(base + 7, 0.07, 0.27, 1.6);
  }

  wrap() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime, f = this.burst(t, 'bandpass', 500, 1.2, 0.08, 0.22, this.fx);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.2);
  }

  lantern() { for (let i = 0; i < 5; i++) this.chime(9 + i * 2, 0.07, i * 0.055, 1.3); }
  tick() { this.chime(-3, 0.05, 0, 0.3); }
  fold() { if (this.ok()) this.burst(this.ctx.currentTime + 0.3, 'bandpass', 1400, 6, 0.06, 0.05, this.fx); }
  begin() { [0, 2, 4, 7].forEach((s, i) => this.chime(s, 0.08, i * 0.07)); }
  over() { [9, 7, 4, 2, 0, -3].forEach((s, i) => this.chime(s, 0.1, i * 0.24, 1.8)); }
  buzzer() { [4, 7, 9, 12].forEach((s, i) => this.chime(s, 0.11, i * 0.05, 1.2)); }
}
