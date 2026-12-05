// Background music from recorded tracks, made in Suno, one folder per game
// (games/<name>/music/a.mp3, b.mp3).
//
//   import { RECORDED, musicLoop } from '../../../shared/music.js';
//   if (RECORDED) musicLoop(ac, bg, ['../music/a.mp3', '../music/b.mp3'].map((u) => new URL(u, import.meta.url))).start();
//   else ...the game's own music made in code...
//
// RECORDED switches every game back to its music made in code. That code is
// still in each game's audio.js.
//
// The tracks play one after another, starting with a random one, and each
// fades into the next over a few seconds. They stream through two <audio>
// elements fed into the game's background gain, so the sound panel's music
// level works as before and a phone never holds a whole decoded track in
// memory. start() must be called from a tap or a key press: phones only let a
// page start an <audio> element from one, and both elements are started there.

export const RECORDED = true;

export function musicLoop(ac, dest, urls, { fade = 6, gain = 1 } = {}) {
  const list = urls.map(String);
  let at = (Math.random() * list.length) | 0, started = false, cur = null, timer = 0;
  const players = [0, 1].map(() => {
    const el = new Audio();
    el.preload = 'auto'; el.crossOrigin = 'anonymous'; el.playsInline = true;
    const g = ac.createGain(); g.gain.value = 0;
    ac.createMediaElementSource(el).connect(g); g.connect(dest);
    return { el, g, fading: false };
  });

  function begin(p, fadeIn) {
    p.el.src = list[at]; at = (at + 1) % list.length;
    p.fading = false;
    const t = ac.currentTime;
    p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(0, t); p.g.gain.linearRampToValueAtTime(gain, t + fadeIn);
    const go = p.el.play();
    if (go && go.catch) go.catch(() => {});
    cur = p;
  }

  // near the end of a track, the other player starts the next one
  function tick() {
    if (!cur || document.hidden) return;
    const el = cur.el, left = el.duration - el.currentTime;
    if (!cur.fading && el.duration && left < fade) {
      const old = cur, t = ac.currentTime;
      old.fading = true;
      old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + Math.max(0.5, left));
      setTimeout(() => { if (old !== cur) old.el.pause(); }, Math.max(0.5, left) * 1000 + 200);
      begin(players[players[0] === old ? 1 : 0], fade);
    }
  }

  // a hidden page keeps quiet; the track carries on where it was
  document.addEventListener('visibilitychange', () => {
    if (!started || !cur) return;
    if (document.hidden) players.forEach((p) => p.el.pause());
    else { const go = cur.el.play(); if (go && go.catch) go.catch(() => {}); }
  });

  return {
    start() {
      if (started) {
        // a later tap: wakes a track that the browser held back
        if (cur && cur.el.paused && !document.hidden) { const go = cur.el.play(); if (go && go.catch) go.catch(() => {}); }
        return;
      }
      started = true;
      const spare = players[1].el;
      // unlock the spare player inside this tap, so it may start later on its own
      spare.src = list[(at + 1) % list.length];
      const u = spare.play();
      if (u && u.then) u.then(() => { if (cur !== players[1]) spare.pause(); }).catch(() => {});
      begin(players[0], 2.5);
      timer = setInterval(tick, 250);
    },
    stop() {
      started = false; clearInterval(timer); cur = null;
      players.forEach((p) => { p.el.pause(); p.g.gain.value = 0; });
    },
  };
}
