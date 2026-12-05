// Sound, all of it made in the browser. Under the game: a slow lullaby, four
// warm chords played one note at a time like a harp, with a soft held chord
// behind them and a few high notes now and then. From the game: a tick when a
// piece is picked up, a soft knock when it is put down, and a small bell when
// it finds its place. The bells climb while pieces keep going in.
//
// The music goes through one gain (`bg`) and the game's own sounds through
// another (`out`). setLevels() sets both; see shared/sound-panel.js.

import { RECORDED, musicLoop } from '../../../shared/music.js?v=5dadc227';
// the recorded tracks; with RECORDED off, the music made below plays instead
const MUSIC = ['a', 'b'].map((n) => new URL(`../music/${n}.mp3`, import.meta.url));
const MUSIC_GAIN = 0.55;

const SCALE = [0, 2, 4, 7, 9];
const note = (i, base = 261.63) => base * Math.pow(2, (SCALE[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12);

export function createSound() {
  let ac = null, out = null, bg = null, echo = null, hiss = null, track = null;
  let music = 1, level = 1, run = 0, lastSnap = 0, nextBar = 0, bar = 0;

  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); if (track) track.start(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ac = new AC();
    out = ac.createGain(); out.gain.value = 0.9 * level;
    bg = ac.createGain(); bg.gain.value = 0.9 * music;
    const comp = ac.createDynamicsCompressor();
    out.connect(comp); bg.connect(comp); comp.connect(ac.destination);
    // a long soft echo stands in for the room
    const delay = ac.createDelay(1), fb = ac.createGain(), wet = ac.createGain(), lp = ac.createBiquadFilter();
    delay.delayTime.value = 0.31; fb.gain.value = 0.42; wet.gain.value = 0.34; lp.type = 'lowpass'; lp.frequency.value = 1900;
    echo = ac.createGain(); echo.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(wet); wet.connect(comp);
    out.connect(echo);
    const len = ac.sampleRate, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    hiss = buf;
    if (RECORDED) { track = musicLoop(ac, bg, MUSIC, { gain: MUSIC_GAIN }); track.start(); } else {
      nextBar = ac.currentTime + 0.6;
      setInterval(tune, 400);
    }
    return true;
  }

  // C, A minor, F, G: each chord lasts one slow bar. Semitones above the C below middle C.
  const CHORDS = [[0, 4, 7, 11, 14], [-3, 0, 4, 7, 12], [-7, 0, 4, 9, 12], [-5, 2, 7, 11, 14]];
  const ORDER = [0, 2, 1, 3, 2, 4, 3, 1], STEP = 0.5, HIGH = [12, 14, 16, 19, 21, 24];
  const hz = (semi) => 130.81 * Math.pow(2, semi / 12);

  // Writes the next bar a little ahead of time. Nothing is written while the
  // music is off or the page is hidden, and it picks up cleanly afterwards.
  function tune() {
    const now = ac.currentTime;
    if (!music || ac.state !== 'running' || document.hidden) { nextBar = now + 0.3; return; }
    if (nextBar < now) nextBar = now + 0.1;
    while (nextBar < now + 1) {
      const ch = CHORDS[bar % 4], t = nextBar - now, len = STEP * 8;
      pad(ch, t, len);
      pluck(hz(ch[0]), t, 0.05, 3.4, bg, true);
      for (let i = 0; i < 8; i++) {
        if (i > 0 && Math.random() < 0.2) continue;
        pluck(hz(ch[ORDER[i]] + 12), t + i * STEP + Math.random() * 0.02, 0.034 + (i % 4 === 0 ? 0.012 : 0), 2.4, bg, true);
      }
      // now and then a couple of notes above, like someone humming along
      if (bar % 2 === 1 && Math.random() < 0.6) {
        let at = (Math.random() * HIGH.length) | 0;
        for (let i = 0; i < 3; i++) {
          at = Math.max(0, Math.min(HIGH.length - 1, at + ((Math.random() * 3) | 0) - 1));
          pluck(hz(HIGH[at] + 12), t + STEP * (2 + i * 2) + 0.02, 0.022, 3, bg, true);
        }
      }
      nextBar += len; bar++;
    }
  }

  // the held chord: three soft notes that swell and fade under each bar
  function pad(ch, when, len) {
    const t = ac.currentTime + when;
    for (const s of [ch[0] + 12, ch[1] + 12, ch[2] + 12]) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = hz(s);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.014, t + len * 0.45); g.gain.linearRampToValueAtTime(0, t + len * 1.25);
      o.connect(g); g.connect(bg); o.start(t); o.stop(t + len * 1.3);
    }
  }

  // one plucked note; the soft kind has almost no overtones
  function pluck(freq, when, vol, dur, dest, soft) {
    const t = ac.currentTime + when, g = ac.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + (soft ? 0.02 : 0.006)); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    g.connect(dest); g.connect(echo);
    for (const [mul, amp, type] of soft ? [[1, 1, 'sine'], [2, 0.16, 'sine'], [3, 0.04, 'sine']] : [[1, 1, 'sine'], [2, 0.32, 'sine'], [3.01, 0.12, 'triangle'], [5.4, 0.04, 'sine']]) {
      const o = ac.createOscillator(), a = ac.createGain();
      o.type = type; o.frequency.value = freq * mul; a.gain.value = amp;
      o.connect(a); a.connect(g); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  function blip(f0, f1, dur, vol, when = 0) {
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.06);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.1);
  }

  // a short burst of filtered noise: the sound of card on cloth, or card on card
  function tap(freq, q, dur, vol, type = 'bandpass', when = 0) {
    const t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = hiss; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, dur + 0.05);
  }

  const on = () => ac && level > 0;

  return {
    start,
    // m: the music under the game. l: the game's own sounds.
    setLevels(m, l) {
      music = m; level = l;
      if (!ac) return;
      bg.gain.setTargetAtTime(0.9 * m, ac.currentTime, 0.05); out.gain.setTargetAtTime(0.9 * l, ac.currentTime, 0.05);
    },
    pick() { if (on()) { tap(2600, 1.2, 0.05, 0.16); blip(520, 700, 0.05, 0.05); } },
    drop() { if (on()) { tap(700, 0.8, 0.09, 0.2, 'lowpass'); blip(170, 90, 0.08, 0.14); } },
    back() { if (on()) { tap(1400, 0.7, 0.12, 0.1); blip(420, 300, 0.09, 0.05); } },
    // each piece that goes in soon after the last one rings a step higher
    snap() {
      if (!on()) return;
      const now = ac.currentTime;
      run = now - lastSnap < 9 ? Math.min(run + 1, 14) : 0;
      lastSnap = now;
      tap(1900, 2, 0.04, 0.3); blip(240, 120, 0.07, 0.2);
      pluck(note(run), 0.02, 0.16, 1.5, out);
      if (run > 0 && run % 5 === 0) pluck(note(run + 2), 0.12, 0.09, 1.8, out);
    },
    sweep() { if (on()) for (let i = 0; i < 5; i++) tap(900 + i * 300, 0.6, 0.1, 0.07, 'bandpass', i * 0.035); },
    tick() { if (on()) tap(3000, 1.5, 0.03, 0.08); },
    win() { if (on()) { [0, 2, 4, 5, 7, 9, 10, 12].forEach((n, i) => pluck(note(n), i * 0.13, 0.14, 2.6, out)); pluck(note(5, 130.81), 1.1, 0.16, 4, out); pluck(note(7, 130.81), 1.1, 0.1, 4, out); } },
  };
}
