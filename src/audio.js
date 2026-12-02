// All sound is synthesised: plucked notes for pops, tuned to a root per world.

const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31];

export class Sound {
  constructor() { this.ctx = null; this.on = true; this.root = 146.83; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain(); this.master.gain.value = this.on ? 0.8 : 0;
    this.master.connect(c.destination);
    // a cheap room: two feedback delays
    this.wet = c.createGain(); this.wet.gain.value = 0.3;
    for (const [t, fb] of [[0.23, 0.42], [0.37, 0.33]]) {
      const d = c.createDelay(1); d.delayTime.value = t;
      const g = c.createGain(); g.gain.value = fb;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
      this.wet.connect(d); d.connect(lp); lp.connect(g); g.connect(d); lp.connect(this.master);
    }
    this.bus = c.createGain(); this.bus.connect(this.master); this.bus.connect(this.wet);
  }

  toggle() {
    this.on = !this.on;
    if (this.master) this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.05);
    return this.on;
  }

  setRoot(hz) {
    this.root = hz;
  }

  note(step, vol = 0.2, o = {}) {
    if (!this.ctx) return;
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

  // a small mew: a saw wave through a band that opens and closes like a mouth
  mew(vol = 0.11) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), b = 640 + Math.random() * 140;
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * 1.5, t + 0.09); o.frequency.exponentialRampToValueAtTime(b * 0.85, t + 0.34);
    f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(1300, t); f.frequency.linearRampToValueAtTime(2500, t + 0.12); f.frequency.linearRampToValueAtTime(1100, t + 0.34);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.38);
    o.connect(f); f.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.4);
  }
  pat() { this.noise(0.05, 700, 300, 0.04, 2); }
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
  win() { [0, 2, 4, 7, 9, 11, 13].forEach((s, i) => this.note(s, 0.16, { delay: i * 0.16, len: 2.4 })); }
  lose() { [7, 5, 4, 2, 0].forEach((s, i) => this.note(s, 0.15, { delay: i * 0.28, len: 2, oct: 0.5, type: 'sine' })); }
}
