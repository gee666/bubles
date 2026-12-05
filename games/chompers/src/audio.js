// Sound, all made in the browser. Under the game: a low drone, the river and
// the wind, a slow plucked tune in the Hijaz mode and a frame drum. On top: a
// chip-style blip for each thing the croc does, and the clack of false teeth.
//
// The background goes through one gain (`bg`) and the game's own sounds through
// another (`out`). setLevels() sets both; see shared/sound-panel.js.

// D Hijaz: D Eb F# G A Bb C
const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
const hz = (deg, base = 146.83) => base * Math.pow(2, (HIJAZ[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7)) / 12);

import { RECORDED, musicLoop } from '../../../shared/music.js?v=76c5cfbe';
// the recorded tracks; with RECORDED off, the music made below plays instead
const MUSIC = ['a', 'b'].map((n) => new URL(`../music/${n}.mp3`, import.meta.url));
const MUSIC_GAIN = 0.55;

export function createSound() {
  let ac = null, out = null, bg = null, noise = null, timer = 0, track = null;
  let music = 1, level = 1, beat = 0, nextAt = 0, deg = 7, busy = 0.5;

  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); if (track) track.start(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    out = ac.createGain(); out.gain.value = 0.8 * level;
    bg = ac.createGain(); bg.gain.value = 0.8 * music;
    const comp = ac.createDynamicsCompressor();
    out.connect(comp); bg.connect(comp); comp.connect(ac.destination);
    const len = ac.sampleRate * 2; noise = ac.createBuffer(1, len, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (RECORDED) { track = musicLoop(ac, bg, MUSIC, { gain: MUSIC_GAIN }); track.start(); } else {
      backdrop();
      nextAt = ac.currentTime + 0.3;
      timer = setInterval(schedule, 90);
    }
    return true;
  }

  // ------------------------------------------------------------- the background
  function backdrop() {
    // a drone on D and A, breathing through a slow filter
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 2;
    const dg = ac.createGain(); dg.gain.value = 0.05;
    for (const [f, type, det] of [[73.4, 'sawtooth', -4], [73.4, 'sawtooth', 5], [110, 'triangle', 0]]) {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start();
    }
    const lfo = ac.createOscillator(), ld = ac.createGain(); lfo.frequency.value = 0.06; ld.gain.value = 160; lfo.connect(ld); ld.connect(lp.frequency); lfo.start();
    lp.connect(dg); dg.connect(bg);
    // the river and the wind
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    const wg = ac.createGain(); wg.gain.value = 0.018;
    const sw = ac.createOscillator(), sd = ac.createGain(); sw.frequency.value = 0.05; sd.gain.value = 260; sw.connect(sd); sd.connect(bp.frequency); sw.start();
    src.connect(bp); bp.connect(wg); wg.connect(bg); src.start();
  }

  function pluck(f, t, vol = 0.07, dur = 0.5) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = f; o2.type = 'triangle'; o2.frequency.value = f * 2.003;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 7, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(bg);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function drum(t, low) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(low ? 120 : 330, t); o.frequency.exponentialRampToValueAtTime(low ? 52 : 180, t + (low ? 0.22 : 0.05));
    g.gain.setValueAtTime(low ? 0.16 : 0.045, t); g.gain.exponentialRampToValueAtTime(0.0005, t + (low ? 0.35 : 0.08));
    o.connect(g); g.connect(bg); o.start(t); o.stop(t + 0.4);
    if (!low) {
      const n = ac.createBufferSource(), hp = ac.createBiquadFilter(), ng = ac.createGain();
      n.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 3000;
      ng.gain.setValueAtTime(0.03, t); ng.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      n.connect(hp); hp.connect(ng); ng.connect(bg); n.start(t, Math.random()); n.stop(t + 0.06);
    }
  }

  // maqsum-like: DUM tek . tek DUM . tek .
  const RHYTHM = [2, 1, 0, 1, 2, 0, 1, 0];
  function schedule() {
    if (!ac || ac.state !== 'running' || !music || document.hidden) { if (ac) nextAt = ac.currentTime + 0.2; return; }
    const step = 0.21;
    while (nextAt < ac.currentTime + 0.3) {
      const b = beat % 64, bar = Math.floor(beat / 8) % 8;
      const r = RHYTHM[beat % 8];
      // the drum sits out every fourth pair of bars
      if (bar < 6 && r) drum(nextAt, r === 2);
      // the tune walks the scale, rests between phrases
      const phrase = (b % 16) < 11;
      if (phrase && beat % 2 === 0 && Math.random() < busy) {
        deg += [-2, -1, -1, 0, 1, 1, 2][(Math.random() * 7) | 0];
        if (deg < 3) deg = 4; if (deg > 13) deg = 11;
        pluck(hz(deg), nextAt, 0.05, 0.55);
        if (Math.random() < 0.18) pluck(hz(deg + 1), nextAt + step * 0.5, 0.035, 0.3);
      }
      if (b % 16 === 15) busy = 0.35 + Math.random() * 0.45;
      if (b === 0) pluck(hz(0, 73.42), nextAt, 0.06, 1.6);
      nextAt += step; beat++;
    }
  }

  // ------------------------------------------------------------- game sounds
  function blip(f0, f1, dur, vol = 0.08, type = 'square', when = 0) {
    if (!ac || !level) return;
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    lp.type = 'lowpass'; lp.frequency.value = 3200;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.04);
    o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.06);
  }
  function hiss(dur, f, vol, type = 'bandpass', when = 0, q = 0.8) {
    if (!ac || !level) return;
    const t = ac.currentTime + when, n = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = noise; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(80, f * 0.35), t + dur); fl.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(fl); fl.connect(g); g.connect(out); n.start(t, Math.random()); n.stop(t + dur + 0.02);
  }

  return {
    start,
    setLevels(m, l) {
      music = m; level = l;
      if (!ac) return;
      bg.gain.setTargetAtTime(0.8 * m, ac.currentTime, 0.05); out.gain.setTargetAtTime(0.8 * l, ac.currentTime, 0.05);
    },
    jump(from) { blip(from === 'water' ? 200 : 260, 520, 0.1, 0.06); },
    land(kind) { hiss(0.07, kind === 'raft' ? 700 : 400, 0.12, 'lowpass'); },
    bonk() { blip(240, 120, 0.08, 0.08); },
    splash(k = 1) { hiss(0.32 * k + 0.05, 1600, 0.16 * k, 'bandpass', 0, 0.6); blip(500, 150, 0.12, 0.03 * k, 'sine'); },
    dive() { for (let i = 0; i < 4; i++) blip(260 + Math.random() * 200, 700 + Math.random() * 500, 0.05, 0.04, 'sine', i * 0.06 + Math.random() * 0.03); },
    surface() { blip(380, 900, 0.06, 0.05, 'sine'); },
    kick() { blip(300, 650, 0.07, 0.04, 'sine'); },
    climb() { hiss(0.08, 900, 0.06); },
    // false teeth: clack-clack, then a little ring
    teeth(gold) {
      blip(2100, 1700, 0.018, 0.09, 'square'); blip(1900, 1500, 0.018, 0.09, 'square', 0.07);
      if (gold) [0, 2, 4, 7].forEach((d, i) => blip(hz(d + 14), hz(d + 14) * 1.01, 0.18, 0.05, 'triangle', 0.1 + i * 0.07));
      else blip(hz(11), hz(11) * 1.01, 0.18, 0.045, 'triangle', 0.1);
    },
    shades() { blip(220, 660, 0.25, 0.06, 'sawtooth'); [0, 4, 7].forEach((d, i) => blip(hz(d + 7), hz(d + 7), 0.3, 0.035, 'square', 0.18 + i * 0.05)); },
    shadesLost() { [9, 7, 4, 2].forEach((d, i) => blip(hz(d + 14), hz(d + 13), 0.08, 0.05, 'triangle', i * 0.05)); hiss(0.2, 4000, 0.05, 'highpass'); },
    hit() {
      blip(160, 40, 0.3, 0.14, 'square'); hiss(0.25, 600, 0.18, 'lowpass');
      [4, 3, 1, 0].forEach((d, i) => blip(hz(d + 7), hz(d + 7) * 0.97, 0.22, 0.05, 'triangle', 0.35 + i * 0.16));
    },
    start_() { [0, 2, 4, 7].forEach((d, i) => blip(hz(d + 7), hz(d + 7), 0.12, 0.05, 'triangle', i * 0.06)); },
  };
}
