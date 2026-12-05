// All sound is made here, none is loaded. Merges pluck a note from a
// five-note scale, so whatever falls together sounds right. Under it runs a
// quiet drone and the sea.
//
// The two go through separate gains: `bg` for the drone and the sea, `fx` for
// everything the game plays. setLevels() sets both; see shared/sound-panel.js.

import { RECORDED, musicLoop } from '../../../shared/music.js?v=a2131311';
// the recorded tracks; with RECORDED off, the music made below plays instead
const MUSIC = ['a', 'b'].map((n) => new URL(`../music/${n}.mp3`, import.meta.url));
const MUSIC_GAIN = 0.55;

const SCALE = [0, 2, 4, 7, 9]; // D major pentatonic
const ROOT = 146.83;           // D3

export class Sound {
  constructor() { this.ctx = null; this.music = 1; this.level = 1; }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); if (this.track) this.track.start(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = 0.85;
    this.master.connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = this.level; this.fx.connect(this.master);
    this.bg = c.createGain(); this.bg.gain.value = this.music; this.bg.connect(this.master);
    // a cheap room: two feedback delays
    this.wet = c.createGain(); this.wet.gain.value = 0.34;
    for (const [t, fb] of [[0.27, 0.44], [0.41, 0.36]]) {
      const d = c.createDelay(1); d.delayTime.value = t;
      const g = c.createGain(); g.gain.value = fb;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2000;
      this.wet.connect(d); d.connect(lp); lp.connect(g); g.connect(d); lp.connect(this.fx);
    }
    this.bus = c.createGain(); this.bus.connect(this.fx); this.bus.connect(this.wet);
    if (RECORDED) { this.track = musicLoop(c, this.bg, MUSIC, { gain: MUSIC_GAIN }); this.track.start(); } else this.ambience();
  }

  // music: the drone and the sea. level: the game's own sounds. 0 is silent, 1 is normal.
  setLevels(music, level) {
    this.music = music; this.level = level;
    if (!this.ctx) return;
    this.bg.gain.setTargetAtTime(music, this.ctx.currentTime, 0.08);
    this.fx.gain.setTargetAtTime(level, this.ctx.currentTime, 0.08);
  }

  noiseBuffer() {
    if (this.nb) return this.nb;
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this.nb = b);
  }

  ambience() {
    const c = this.ctx, out = c.createGain(); out.gain.value = 0; out.connect(this.bg);
    out.gain.setTargetAtTime(1, c.currentTime, 3);
    // a low fifth that swells and fades
    for (const [f, v, rate] of [[ROOT / 2, 0.035, 0.07], [ROOT * 0.75, 0.02, 0.05], [ROOT, 0.012, 0.09]]) {
      const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
      o.type = 'sine'; o.frequency.value = f; g.gain.value = v;
      l.frequency.value = rate; lg.gain.value = v * 0.6; l.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(out); o.start(); l.start();
    }
    // the sea: filtered noise that comes and goes like slow waves
    const n = c.createBufferSource(); n.buffer = this.noiseBuffer(); n.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 520;
    const g = c.createGain(); g.gain.value = 0.022;
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.11; lg.gain.value = 0.016; l.connect(lg); lg.connect(g.gain);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(); l.start();
  }

  // step counts up the scale: 0 is the root, 5 the octave above it
  pluck(step, vol = 0.16, delay = 0, long = 1) {
    if (!this.ctx || !this.level) return;
    const c = this.ctx, t = c.currentTime + delay;
    const f = ROOT * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), g2 = c.createGain();
    o.type = 'triangle'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.005; g2.gain.value = 0.3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5 * long);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.bus);
    o.start(t); o2.start(t); o.stop(t + 1.6 * long); o2.stop(t + 1.6 * long);
  }

  // a soft brush of air for a slide
  whoosh(vol = 0.05) {
    if (!this.ctx || !this.level) return;
    const c = this.ctx, t = c.currentTime, n = c.createBufferSource(); n.buffer = this.noiseBuffer();
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.14);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    n.connect(f); f.connect(g); g.connect(this.bus); n.start(t, Math.random()); n.stop(t + 0.25);
  }

  merge(rank, i = 0) { this.pluck(rank + 1, 0.15, i * 0.07); if (rank >= 5) this.pluck(rank + 4, 0.06, i * 0.07 + 0.05); }
  doubled(rank) { for (let i = 0; i < 4; i++) this.pluck(rank + 2 + i * 2, 0.1, 0.06 + i * 0.07); }
  wish() { for (let i = 0; i < 6; i++) this.pluck(8 + i * 2, 0.08, i * 0.09, 1.4); }
  gotWish() { this.pluck(12, 0.1); this.pluck(15, 0.1, 0.1); this.pluck(17, 0.1, 0.2, 1.5); }
  thud() { this.pluck(-5, 0.12, 0, 0.5); }
  over() { [7, 5, 3, 0, -3].forEach((s, i) => this.pluck(s, 0.12, i * 0.28, 1.6)); }
  win() { [0, 2, 4, 5, 7, 9, 10, 12, 14, 15].forEach((s, i) => this.pluck(s, 0.13, i * 0.16, 2)); [0, 4, 7].forEach((s) => this.pluck(s - 5, 0.1, 1.8, 3)); }
}
