// All sound is synthesised: plucked notes for pops, tuned to a root per world,
// over a quiet drone on that root and a little wind.
//
// The drone and wind go through one gain (`bg`), the game's own sounds through
// another (`fx`). setLevels() sets both; see shared/sound-panel.js.

import { RECORDED, musicLoop } from '../../../shared/music.js?v=87c019ef';
// the recorded tracks; with RECORDED off, the music made below plays instead
const MUSIC = ['a', 'b'].map((n) => new URL(`../music/${n}.mp3`, import.meta.url));
const MUSIC_GAIN = 0.55;

const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31];

export class Sound {
  constructor() { this.ctx = null; this.music = 1; this.level = 1; this.root = 146.83; }

  start() {
    if (this.ctx) { this.ctx.resume(); if (this.track) this.track.start(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = 0.8;
    this.master.connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = this.level; this.fx.connect(this.master);
    this.bg = c.createGain(); this.bg.gain.value = this.music; this.bg.connect(this.master);
    // a cheap room: two feedback delays
    this.wet = c.createGain(); this.wet.gain.value = 0.3;
    for (const [t, fb] of [[0.23, 0.42], [0.37, 0.33]]) {
      const d = c.createDelay(1); d.delayTime.value = t;
      const g = c.createGain(); g.gain.value = fb;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
      this.wet.connect(d); d.connect(lp); lp.connect(g); g.connect(d); lp.connect(this.fx);
    }
    this.bus = c.createGain(); this.bus.connect(this.fx); this.bus.connect(this.wet);
    if (RECORDED) { this.track = musicLoop(c, this.bg, MUSIC, { gain: MUSIC_GAIN }); this.track.start(); } else this.ambience();
  }

  // a low root and fifth that swell slowly, and wind
  ambience() {
    const c = this.ctx, out = c.createGain(); out.gain.value = 0; out.connect(this.bg);
    out.gain.setTargetAtTime(1, c.currentTime, 3);
    this.drone = [[0.5, 0.03, 0.06], [0.75, 0.016, 0.045], [1, 0.009, 0.08]].map(([mul, v, rate]) => {
      const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
      o.type = 'sine'; o.frequency.value = this.root * mul; g.gain.value = v;
      l.frequency.value = rate; lg.gain.value = v * 0.6; l.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(out); o.start(); l.start();
      return { o, mul };
    });
    const n = c.createBufferSource(), buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    n.buffer = buf; n.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480;
    const g = c.createGain(); g.gain.value = 0.016;
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.09; lg.gain.value = 0.011; l.connect(lg); lg.connect(g.gain);
    n.connect(lp); lp.connect(g); g.connect(out); n.start(); l.start();
  }

  // music: the drone and the wind. level: the game's own sounds. 0 is silent, 1 is normal.
  setLevels(music, level) {
    this.music = music; this.level = level;
    if (!this.ctx) return;
    this.bg.gain.setTargetAtTime(music, this.ctx.currentTime, 0.08);
    this.fx.gain.setTargetAtTime(level, this.ctx.currentTime, 0.08);
  }

  setRoot(hz) {
    this.root = hz;
    // the drone slides to the new world's root
    if (this.drone) for (const d of this.drone) d.o.frequency.setTargetAtTime(hz * d.mul, this.ctx.currentTime, 1.2);
  }

  note(step, vol = 0.2, o = {}) {
    if (!this.ctx || !this.level) return;
    const c = this.ctx, t = c.currentTime + (o.delay || 0);
    const f = this.root * 2 * Math.pow(2, SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] / 12) * (o.oct || 1);
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'triangle'; osc.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + (o.len || 0.7));
    osc.connect(g); g.connect(this.bus);
    osc.start(t); osc.stop(t + (o.len || 0.7) + 0.05);
    // a little knock at the start, like a kalimba tine
    const k = c.createOscillator(), kg = c.createGain();
    k.type = 'sine'; k.frequency.value = f * 4.07;
    kg.gain.setValueAtTime(vol * 0.3, t); kg.gain.exponentialRampToValueAtTime(0.0008, t + 0.06);
    k.connect(kg); kg.connect(this.bus); k.start(t); k.stop(t + 0.08);
  }

  noise(len, f0, f1, vol, q = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, n = Math.floor(c.sampleRate * len);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = buf;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + len);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.15); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(bp); bp.connect(g); g.connect(this.bus); s.start(t);
  }

  thump(vol = 0.3) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(this.root, t); o.frequency.exponentialRampToValueAtTime(this.root / 2.5, t + 0.2);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.3);
    o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.32);
  }

  shoot() { this.noise(0.22, 500, 2400, 0.1, 1.5); }
  bounce() { this.note(2, 0.12, { len: 0.25, oct: 0.5 }); }
  land() { this.thump(0.16); this.noise(0.08, 900, 300, 0.06, 2); }
  pop(i, color) { this.note((color + i) % 12 + (i > 8 ? 2 : 0), 0.17, { len: 0.8 }); }
  drop(i) { this.note(Math.max(0, 6 - (i % 7)), 0.12, { len: 1.1, oct: 0.5, type: 'sine' }); }
  miss() { this.note(1, 0.08, { len: 0.5, oct: 0.5, type: 'sine' }); }
  descend() { this.noise(0.9, 180, 60, 0.3, 0.8); this.thump(0.35); }
  swell() {
    this.noise(3.2, 200, 3000, 0.12, 0.6);
    [0, 2, 4, 5, 7, 9, 11].forEach((s, i) => this.note(s, 0.11, { delay: 0.25 + i * 0.22, len: 1.8 }));
  }
  // a slow climb while the threads come up and wind, then a chord once the ball is whole
  win() {
    this.noise(6, 140, 2400, 0.06, 0.5);
    [0, 2, 4, 5, 7, 8, 9, 11, 12, 13].forEach((s, i) => this.note(s, 0.1, { delay: 1 + i * 0.44, len: 2.6, type: 'sine' }));
    [0, 4, 7, 11].forEach((s) => this.note(s, 0.13, { delay: 5.7, len: 4.5 }));
  }
  unwind() { this.noise(1.8, 400, 3200, 0.08, 0.7); }
  lose() { [7, 5, 4, 2, 0].forEach((s, i) => this.note(s, 0.15, { delay: i * 0.28, len: 2, oct: 0.5, type: 'sine' })); }
}
