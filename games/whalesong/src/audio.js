// Sound, all of it made in the browser: a slow harp lullaby, the hush of deep
// water, small wet noises for the stones and the long call of the whale.

import { RECORDED, musicLoop } from '../../../shared/music.js?v=feab49b5';
// the recorded tracks; with RECORDED off, the music made below plays instead
const MUSIC = ['a', 'b'].map((n) => new URL(`../music/${n}.mp3`, import.meta.url));
const MUSIC_GAIN = 0.55;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// one bar each, six plucks to a bar: D minor, B flat, F, C
const BARS = [
  [50, 57, 64, 65, 69, 64],
  [46, 53, 62, 65, 69, 62],
  [41, 48, 57, 60, 65, 60],
  [48, 55, 64, 67, 72, 64],
];
const TUNE = [74, 77, 79, 81, 84, 81, 79, 77, 74, 72, 69];
const BELLS = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86];
const STEP = 0.34;

export function createSound() {
  // out carries the game sounds, music the lullaby and the water; each has its own level
  let ac = null, out = null, music = null, bus = null, on = true, lvMusic = 1, lvFx = 1, quiet = false, step = 0, nextAt = 0, tune = 3, timer = 0, calm = 1, track = null;

  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); if (track) track.start(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    const comp = ac.createDynamicsCompressor();
    comp.connect(ac.destination);
    bus = ac.createGain(); bus.connect(comp);
    out = ac.createGain(); out.gain.value = 0.9 * lvFx; out.connect(bus);
    music = ac.createGain(); music.gain.value = 0.5 * lvMusic; music.connect(bus);
    // two echoes stand in for the size of the sea
    for (const [time, back, wetAmt] of [[0.31, 0.38, 0.3], [0.47, 0.3, 0.2]]) {
      const delay = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(), lp = ac.createBiquadFilter();
      delay.delayTime.value = time; fb.gain.value = back; wet.gain.value = wetAmt; lp.type = 'lowpass'; lp.frequency.value = 1700;
      bus.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(comp);
    }
    if (RECORDED) {
      // the music gain is mixed for the quiet lullaby; the track gets its own lift
      track = musicLoop(ac, music, MUSIC, { gain: MUSIC_GAIN * 2 }); track.start();
    } else {
      water();
      nextAt = ac.currentTime + 0.4;
      timer = setInterval(schedule, 180);
    }
    return true;
  }

  // the hush of deep water: slow filtered noise that swells and thins
  function water() {
    const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = last * 0.99 + (Math.random() * 2 - 1) * 0.01; d[i] = last * 8; }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g = ac.createGain(); g.gain.value = 0.11;
    const lfo = ac.createOscillator(), depth = ac.createGain();
    lfo.frequency.value = 0.09; depth.gain.value = 0.05; lfo.connect(depth); depth.connect(g.gain); lfo.start();
    src.connect(lp); lp.connect(g); g.connect(music); src.start();
  }

  function schedule() {
    if (!ac || ac.state !== 'running' || document.hidden || lvMusic <= 0) { if (ac) nextAt = Math.max(nextAt, ac.currentTime + 0.2); return; }
    while (nextAt < ac.currentTime + 0.5) {
      const bar = BARS[((step / 6) | 0) % 4], i = step % 6, t = nextAt + (Math.random() - 0.5) * 0.012;
      pluck(midi(bar[i]), t, i === 0 ? 0.11 : 0.06, i === 0 ? 2.6 : 1.7);
      // a tune wanders over the top, never far from the note before
      if ((i === 0 || i === 3) && Math.random() < 0.62 * calm) {
        tune = Math.max(0, Math.min(TUNE.length - 1, tune + ((Math.random() * 5) | 0) - 2));
        chime(midi(TUNE[tune]), t + (Math.random() < 0.3 ? STEP * 0.5 : 0), 0.05, 2.4, music);
      }
      nextAt += STEP * (i === 5 ? 1.12 : 1);
      step++;
    }
  }

  function pluck(freq, t, vol, dur) {
    const g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(500, t + dur * 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    lp.connect(g); g.connect(music);
    for (const [mul, amp, type] of [[1, 1, 'triangle'], [2, 0.22, 'sine'], [3, 0.07, 'sine']]) {
      const o = ac.createOscillator(), a = ac.createGain();
      o.type = type; o.frequency.value = freq * mul; a.gain.value = amp;
      o.connect(a); a.connect(lp); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  function chime(freq, t, vol, dur, dest) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    g.connect(dest || out);
    for (const [mul, amp] of [[1, 1], [2.01, 0.28], [4.02, 0.08]]) {
      const o = ac.createOscillator(), a = ac.createGain();
      o.frequency.value = freq * mul; a.gain.value = amp;
      o.connect(a); a.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  const bell = (i, when = 0, vol = 0.14, dur = 1.2) => { if (ac && on) chime(midi(BELLS[Math.max(0, Math.min(BELLS.length - 1, i))]), ac.currentTime + when, vol, dur); };

  function blip(f0, f1, dur, vol = 0.12, when = 0, type = 'sine') {
    if (!ac || !on) return;
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0006, t + dur + 0.08);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.12);
  }

  // a breath of filtered noise: water pushed aside
  function swish(f0, f1, dur, vol = 0.1, when = 0) {
    if (!ac || !on) return;
    const t = ac.currentTime + when, len = Math.ceil(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.2); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(bp); bp.connect(g); g.connect(out); src.start(t);
  }

  // one long call: a note that climbs, hangs and sinks, with a second voice above it
  function call(base, when, dur, vol) {
    const t = ac.currentTime + when, g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 3;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur);
    lp.connect(g); g.connect(out);
    const vib = ac.createOscillator(), vd = ac.createGain();
    vib.frequency.value = 5.2; vd.gain.value = base * 0.02; vib.connect(vd); vib.start(t); vib.stop(t + dur + 0.1);
    for (const [mul, amp, type] of [[1, 1, 'sine'], [1.5, 0.3, 'sine'], [2, 0.12, 'triangle']]) {
      const o = ac.createOscillator(), a = ac.createGain();
      o.type = type; a.gain.value = amp;
      o.frequency.setValueAtTime(base * mul, t);
      o.frequency.exponentialRampToValueAtTime(base * mul * 1.9, t + dur * 0.35);
      o.frequency.exponentialRampToValueAtTime(base * mul * 1.45, t + dur * 0.62);
      o.frequency.exponentialRampToValueAtTime(base * mul * 0.72, t + dur);
      vd.connect(o.frequency);
      o.connect(a); a.connect(lp); o.start(t); o.stop(t + dur + 0.1);
    }
  }

  return {
    start,
    // levels from the sound panel: 0 is off, 1 is the loudness the game was mixed for
    setLevels(m, f) {
      lvMusic = m; lvFx = f; on = f > 0;
      if (!ac) return;
      out.gain.setTargetAtTime(0.9 * f, ac.currentTime, 0.05);
      music.gain.setTargetAtTime((quiet ? 0.22 : 0.5) * m, ac.currentTime, 0.1);
    },
    // the lullaby thins out while the game is paused
    hush(q) { quiet = q; calm = q ? 0.35 : 1; if (music) music.gain.setTargetAtTime((q ? 0.22 : 0.5) * lvMusic, ac.currentTime, 0.4); },
    move() { blip(420, 520, 0.035, 0.035); },
    turn() { blip(520, 780, 0.06, 0.05); },
    held() { swish(500, 1600, 0.2, 0.09); blip(330, 495, 0.12, 0.05); },
    land(k) { blip(190, 90, 0.12, 0.2); swish(300, 120, 0.16, 0.08); bell(k % 6, 0.02, 0.035, 0.5); },
    slam(k) { blip(160, 55, 0.2, 0.3); swish(900, 140, 0.26, 0.16); bell(k % 6, 0.03, 0.05, 0.7); },
    clear(n, combo) {
      const base = Math.min(Math.max(combo, 0), 4);
      for (let i = 0; i < n + 2; i++) bell(base + i * (n === 4 ? 2 : 1), i * 0.085, 0.13, 1.5);
      if (n === 4) { [2, 4, 6, 9, 10].forEach((b, i) => bell(b, 0.5 + i * 0.05, 0.1, 2.4)); swish(400, 2400, 0.7, 0.07); }
    },
    level() { [0, 2, 4, 5, 7, 9].forEach((b, i) => bell(b, i * 0.11, 0.1, 1.8)); },
    ready() { bell(5, 0, 0.09, 1.6); bell(8, 0.14, 0.09, 2); },
    whale() {
      if (!ac || !on) return;
      call(92, 0.05, 2.5, 0.2); call(138, 1.5, 2.1, 0.13); call(74, 2.9, 2.8, 0.14);
    },
    settle(i) { blip(240 - i * 6, 120, 0.1, 0.07, i * 0.035); },
    no() { blip(200, 150, 0.08, 0.1); },
    over() { [9, 7, 5, 4, 2, 0].forEach((b, i) => bell(b, i * 0.24, 0.12, 2.2)); },
  };
}
