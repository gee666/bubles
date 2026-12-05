// Sound, all of it made in the browser: soft bells for the wisps, a wet blip
// when one flows, and a quiet night underneath (wind, a cricket now and then).
//
// The night goes through one gain (`bg`) and the game's own sounds through
// another (`out`). setLevels() sets both; see shared/sound-panel.js.

import { RECORDED, musicLoop } from '../../../shared/music.js?v=f9e6fbf0';
// the recorded tracks; with RECORDED off, the music made below plays instead
const MUSIC = ['a', 'b'].map((n) => new URL(`../music/${n}.mp3`, import.meta.url));
const MUSIC_GAIN = 0.55;

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (i, base = 392) => base * Math.pow(2, SCALE[Math.max(0, Math.min(SCALE.length - 1, i))] / 12);

export function createSound() {
  let ac = null, out = null, bg = null, night = null, cricketTimer = 0, track = null;
  let music = 1, level = 1; // 0 is silent, 1 is normal

  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); if (track) track.start(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    out = ac.createGain(); out.gain.value = 0.9 * level;
    bg = ac.createGain(); bg.gain.value = 0.9 * music;
    const comp = ac.createDynamicsCompressor();
    out.connect(comp); bg.connect(comp); comp.connect(ac.destination);
    // a short echo stands in for the space between the trees
    const delay = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(), lp = ac.createBiquadFilter();
    delay.delayTime.value = 0.27; fb.gain.value = 0.32; wet.gain.value = 0.3; lp.type = 'lowpass'; lp.frequency.value = 2200;
    out.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(comp);
    if (RECORDED) { track = musicLoop(ac, bg, MUSIC, { gain: MUSIC_GAIN }); track.start(); } else ambience();
    return true;
  }

  function ambience() {
    const len = ac.sampleRate * 3, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = last * 6; }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.5;
    night = ac.createGain(); night.gain.value = 0.05;
    const lfo = ac.createOscillator(), depth = ac.createGain();
    lfo.frequency.value = 0.07; depth.gain.value = 0.03; lfo.connect(depth); depth.connect(night.gain); lfo.start();
    const sweep = ac.createOscillator(), sd = ac.createGain();
    sweep.frequency.value = 0.045; sd.gain.value = 160; sweep.connect(sd); sd.connect(bp.frequency); sweep.start();
    src.connect(bp); bp.connect(night); night.connect(bg); src.start();
    cricketTimer = setInterval(() => { if (music && ac.state === 'running' && !document.hidden && Math.random() < 0.3) cricket(); }, 2600);
  }

  function cricket() {
    const t0 = ac.currentTime + 0.05, f = 3900 + Math.random() * 700, n = 3 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + i * 0.075;
      o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012, t + 0.012); g.gain.linearRampToValueAtTime(0, t + 0.05);
      o.connect(g); g.connect(bg); o.start(t); o.stop(t + 0.06);
    }
  }

  function bell(freq, when = 0, vol = 0.16, dur = 0.9, type = 'sine') {
    if (!ac || !level) return;
    const t = ac.currentTime + when, g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    g.connect(out);
    for (const [mul, amp] of [[1, 1], [2.01, 0.3], [3.98, 0.1]]) {
      const o = ac.createOscillator(), a = ac.createGain();
      o.type = type; o.frequency.value = freq * mul; a.gain.value = amp;
      o.connect(a); a.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  function blip(f0, f1, dur, vol = 0.14, when = 0) {
    if (!ac || !level) return;
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.08);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.12);
  }

  return {
    start,
    // m: the night under the game. l: the game's own sounds.
    setLevels(m, l) {
      music = m; level = l;
      if (!ac) return;
      bg.gain.setTargetAtTime(0.9 * m, ac.currentTime, 0.05); out.gain.setTargetAtTime(0.9 * l, ac.currentTime, 0.05);
    },
    select(kind) { bell(note(kind % 8), 0, 0.13, 0.7); },
    flow(steps) { const d = 0.22 + Math.min(steps, 12) * 0.035; blip(300, 760, d, 0.1); blip(520, 240, d * 0.6, 0.05, 0.02); },
    land(kind) { blip(520, 190, 0.11, 0.16); bell(note(kind % 8, 196), 0.03, 0.07, 0.5, 'triangle'); },
    no() { blip(210, 150, 0.09, 0.13); blip(190, 130, 0.1, 0.13, 0.13); },
    sprout(i) { blip(700 + i * 90, 1200 + i * 120, 0.06, 0.06, i * 0.07); },
    clear(n, combo) { for (let i = 0; i < n; i++) bell(note(i + Math.min(combo, 3)), i * 0.075, 0.15, 1.3); bell(note(Math.min(10, n + 2 + combo)), n * 0.075, 0.12, 1.8); },
    fox() { blip(330, 495, 0.18, 0.07); bell(note(4, 196), 0.15, 0.08, 1.2, 'triangle'); },
    undo() { blip(600, 330, 0.14, 0.09); },
    over() { [7, 5, 4, 2, 0].forEach((n, i) => bell(note(n, 196), i * 0.2, 0.13, 1.6)); },
  };
}
