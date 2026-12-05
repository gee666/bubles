// Moonseed: 2048 in a cove at night.
//
// How the files fit together:
//   rules.js    the game itself, no drawing
//   glyphs.js   the stones and the small pictures on them
//   world.js    the cove: land, stars, moon, waves, mist, grass
//   sky.js      the sky and sea, one fragment shader
//   audio.js    plucked notes, a drone and the sea
//   main.js     this file: layout, the frame loop, stones in motion, input, saving
//
// Four canvases are stacked: sky (WebGL), heaven (stars, moon, waves), land
// (painted once per screen size) and fx (everything that moves in front).
//
// The rules change state at once. The picture then catches up: every stone on
// screen is a "view" that slides, pops or flies, and a new move snaps all
// views to where they belong before it starts. So input is never blocked.
//
// Add ?debug to the URL for a few helpers on window.__dbg.

import * as R from './rules.js?v=2a62faca';
import { kind, emblem, stoneSprite, STONE_PAD, glow, spiral, TAU } from './glyphs.js?v=2a62faca';
import { makeSky } from './sky.js?v=2a62faca';
import { paintLand, makeHeaven, makeScene } from './world.js?v=2a62faca';
import { Sound } from './audio.js?v=2a62faca';
import { gameStorage } from '../../../shared/storage.js?v=2a62faca';
import { soundPanel } from '../../../shared/sound-panel.js?v=2a62faca';

const $ = (id) => document.getElementById(id);
const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const easeOut = (k) => 1 - (1 - k) ** 3;
const backOut = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
const VEC = [[-1, 0], [0, -1], [1, 0], [0, 1]];

const store = gameStorage('moonseed');
const sound = new Sound();
// background sound and game sounds have a switch and a volume each
const panel = soundPanel({
  store, button: $('snd'),
  onChange({ music, fx }, which, done) { if (which) sound.start(); sound.setLevels(music, fx); if (which === 'fx' && done) sound.pluck(7, 0.14); },
});
const seen = store.get('seen', {});

// ------------------------------------------------------------- state
let state = store.get('game', null);
if (!R.valid(state)) state = null;
const resumed = !!state && state.moves > 0;
if (!state) state = fresh();
let best = store.get('best', 0);

function fresh() { const s = R.newGame(); s.stars = []; return s; }
function save() {
  store.set('game', state);
  if (state.score > best) { best = state.score; store.set('best', best); }
  if (state.top > store.get('bestRank', 0)) store.set('bestRank', state.top);
}

let clock = 0;            // seconds of animation time
let begun = false;        // the title is gone
let wishing = false;      // the next tap picks a stone to send away
let ended = false;        // the game-over panel is up
let prog = state.top, progTarget = state.top; // the world follows this, see world.js
let flash = 0, veil = 0, shownScore = state.score;
let owed = 0;             // wishes won but still on their way down as falling stars
const nudge = { x: 0, y: 0, t0: -9 };

// ------------------------------------------------------------- layout
const cvSky = $('sky'), cvHeaven = $('heaven'), cvLand = $('land'), cvFx = $('fx');
const gHeaven = cvHeaven.getContext('2d'), gFx = cvFx.getContext('2d');
const sky = makeSky(cvSky);
let L = null, spots = null, heaven = null, scene = null;
const stones = new Map();

function layout() {
  const W = innerWidth, H = innerHeight;
  const dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(4.2e6 / (W * H)));
  const low = H < 520, small = W < 560 || low;
  let top = low ? 50 : small ? 62 : 76, bottom = low ? 60 : small ? 86 : 96;
  const size = () => Math.max(120, Math.floor(Math.min((W - 14) / 1.09, (H - top - bottom) / 1.09, 580)));
  // a phone on its side: the slab takes the whole height and the wish button moves to the corner
  const wide = low && (W - (H - 16)) / 2 >= 176;
  document.body.classList.toggle('wide', wide);
  if (wide) top = bottom = 8;
  const S = size(), m = S * 0.045, slabW = S + 2 * m, side = (W - slabW) / 2;
  const portrait = W < H * 0.8 || side < 150;
  const bx = Math.round((W - S) / 2), by = Math.round(top + m + Math.max(0, H - top - bottom - slabW) * (portrait ? 0.76 : 0.6));
  const hor = portrait ? clamp(by - m - H * 0.07, H * 0.15, H * 0.42) : H * 0.4;
  const shore = hor + clamp(H * 0.06, 26, 64);
  const mr = clamp(hor * 0.13, 15, 54);
  const moon = portrait ? { x: W * 0.53, y: clamp(hor * 0.46, Math.min(top + mr, hor * 0.5), hor - mr * 1.2), r: mr } : { x: bx + S + m + side * 0.24, y: hor * 0.4, r: mr };
  const pad = S * 0.02, gap = S * 0.022;
  L = { W, H, dpr, S, m, bx, by, pad, gap, cell: (S - 2 * pad - 3 * gap) / 4, portrait, hor, shore, skyH: Math.ceil(shore + 14), k: hor / (portrait ? 84 : 100),
    ku: clamp(Math.min(W, H) / 90, 4.4, 9), headland: portrait ? W * 0.4 : Math.max(W * 0.16, side * 0.78), moon };

  for (const cv of [cvSky, cvHeaven]) { cv.style.width = W + 'px'; cv.style.height = L.skyH + 'px'; }
  for (const cv of [cvLand, cvFx]) { cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  if (sky) sky.resize(W, L.skyH);
  cvHeaven.width = Math.round(W * dpr); cvHeaven.height = Math.round(L.skyH * dpr);
  cvFx.width = Math.round(W * dpr); cvFx.height = Math.round(H * dpr);
  spots = paintLand(cvLand, L);
  heaven = makeHeaven(L);
  scene = makeScene(L, spots);
  stones.clear();
}
function stone(rank) {
  const r = Math.min(rank, 12);
  let s = stones.get(r);
  if (!s) { s = stoneSprite(r, L.cell, L.dpr); stones.set(r, s); }
  return s;
}
const cellX = (c) => L.bx + L.pad + c * (L.cell + L.gap) + L.cell / 2;
const cellY = (r) => L.by + L.pad + r * (L.cell + L.gap) + L.cell / 2;
const cellPx = (i) => [cellX(i % 4), cellY((i / 4) | 0)];

// ------------------------------------------------------------- things that happen later
// `sticky` ones keep their time; the rest are run at once when the next move comes.
let later = [];
const at = (time, fn, sticky = false) => later.push({ at: time, fn, sticky });
function runLater(flush) {
  if (!later.length) return;
  const due = [], keep = [];
  for (const l of later) (l.at <= clock || (flush && !l.sticky) ? due : keep).push(l);
  later = keep;
  due.sort((a, b) => a.at - b.at).forEach((l) => l.fn());
}

// ------------------------------------------------------------- stones on screen
const views = new Map();
function addView(t, cell, bornAt, how) {
  views.set(t.id, { id: t.id, r: t.r, x: cell % 4, y: (cell / 4) | 0, fx: 0, fy: 0, t0: 0, t1: 0, dx: 0, dy: 0, bornAt, how, dieAt: Infinity, fly: null, ph: Math.random() * TAU });
}
function settle() {
  runLater(true);
  for (const v of views.values()) {
    if (v.dieAt < Infinity && !v.fly) { views.delete(v.id); continue; }
    v.t1 = Math.min(v.t1, clock - 1);
    if (v.bornAt > clock) v.bornAt = clock - 1;
  }
}
function dealIn() {
  views.clear();
  let n = 0;
  state.grid.forEach((t, i) => { if (t) addView(t, i, clock + 0.25 + (n++) * 0.07, 'spawn'); });
}
function viewPos(v, t) {
  if (t < v.t1) {
    const k = easeOut((t - v.t0) / (v.t1 - v.t0));
    return [cellX(v.fx + (v.x - v.fx) * k), cellY(v.fy + (v.y - v.fy) * k), k];
  }
  return [cellX(v.x), cellY(v.y), 1];
}

function drawStone(g, v, t) {
  if (t < v.bornAt) return;
  const cell = L.cell, K = kind(v.r);
  let px, py, sx = 1, sy = 1, s = 1, rot = 0;
  if (v.fly) {
    const f = v.fly, k = clamp((t - f.t0) / f.dur, 0, 1), e = k * k * (3 - 2 * k), u = 1 - e;
    px = u * u * f.x0 + 2 * u * e * f.cx + e * e * f.x1; py = u * u * f.y0 + 2 * u * e * f.cy + e * e * f.y1;
    s = 1 - 0.9 * e; rot = e * 2.4 * f.spin;
    if (Math.random() < 0.7) spark(px + (Math.random() - 0.5) * cell * s, py + (Math.random() - 0.5) * cell * s, (Math.random() - 0.5) * 30, 10 + Math.random() * 30, 0.7, 2 + Math.random() * 3, [255, 232, 180]);
    if (k >= 1) { views.delete(v.id); f.done(); return; }
  } else {
    let k; [px, py, k] = viewPos(v, t);
    if (k < 1) {
      const st = Math.sin(k * PI) * 0.1;
      if (v.dx) { sx += st; sy -= st * 0.6; } else { sy += st; sx -= st * 0.6; }
    } else if (v.t1 > 0 && t - v.t1 < 0.18) {
      const e = (t - v.t1) / 0.18, q = Math.sin(e * PI) * 0.08 * (1 - e);
      if (v.dx) { sx -= q; sy += q; } else { sy -= q; sx += q; }
    }
    const age = t - v.bornAt;
    if (v.how === 'spawn' && age < 0.3) s = Math.max(0.01, backOut(age / 0.3));
    else if (v.how === 'merge' && age < 0.38) { const e = age / 0.38; s = 1 + 0.26 * Math.sin(e * PI) * (1 - e * 0.5); }
    s *= 1 + 0.012 * Math.sin(t * 1.3 + v.ph);
    if (wishing) rot = Math.sin(t * 9 + v.ph) * 0.04;
    const ne = (t - nudge.t0) / 0.2;
    if (ne < 1) { const q = Math.sin(ne * PI) * cell * 0.05; px += nudge.x * q; py += nudge.y * q; }
  }
  g.save(); g.translate(px, py); g.rotate(rot); g.scale(sx * s, sy * s);
  g.globalCompositeOperation = 'lighter';
  glow(g, K.glow, 0, 0, cell * 0.9, 0.2 + Math.min(v.r, 12) * 0.04 + 0.05 * Math.sin(t * 1.5 + v.ph));
  g.globalCompositeOperation = 'source-over';
  const full = cell * (1 + 2 * STONE_PAD);
  g.drawImage(stone(v.r), -full / 2, -full / 2, full, full);
  g.save(); g.translate(0, -cell * 0.1); g.scale(cell * 0.285, cell * 0.285); emblem(g, v.r, t, v.ph); g.restore();
  const txt = String(R.value(v.r)), fs = cell * (txt.length < 3 ? 0.235 : txt.length < 4 ? 0.215 : txt.length < 5 ? 0.195 : 0.165);
  g.font = `600 ${fs}px 'Cormorant Garamond', Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(4,5,14,.7)'; g.fillText(txt, 0.8, cell * 0.42 + 1.2);
  g.fillStyle = v.r >= 11 ? '#ffe9b0' : 'rgba(246,236,210,.96)'; g.fillText(txt, 0, cell * 0.42);
  g.restore();
}

// ------------------------------------------------------------- sparks, rings, petals and words
const parts = [];
function spark(x, y, vx, vy, life, size, col, grav = -14) { parts.push({ k: 's', x, y, vx, vy, life, age: 0, size, col, grav }); }
function ring(x, y, r0, r1, life, col, lw = 2, delay = 0, dots = 0) { parts.push({ k: 'r', x, y, r0, r1, life, age: -delay, col, lw, dots }); }
function petal(x, y, vx, vy, life, size, col) { parts.push({ k: 'p', x, y, vx, vy, life, age: 0, size, col, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8 }); }
function word(x, y, txt, size, col, life = 1.3) { parts.push({ k: 't', x, y, txt, size, col, life, age: 0 }); }
function swirl(x, y, r, life, col) { parts.push({ k: 'w', x, y, r, life, age: 0, col }); }
// a light that travels along a curve and leaves a trail
function orb(x0, y0, x1, y1, bend, life, col, size, done) { parts.push({ k: 'o', x0, y0, x1, y1, cx: (x0 + x1) / 2 + bend, cy: Math.min(y0, y1) - Math.abs(bend) * 0.6, life, age: 0, col, size, done }); }

function burst(x, y, col, n, power) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, v = power * (0.35 + Math.random() * 0.65);
    spark(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.5 + Math.random() * 0.7, 2 + Math.random() * 4, col);
  }
}

function drawParts(g, dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.age += dt;
    if (p.age < 0) continue;
    const e = p.age / p.life;
    if (e >= 1) { parts.splice(i, 1); if (p.done) p.done(); continue; }
    const c = p.col;
    if (p.k === 's') {
      p.vx *= 1 - 2.2 * dt; p.vy = p.vy * (1 - 2.2 * dt) + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalCompositeOperation = 'lighter'; glow(g, c, p.x, p.y, p.size * 2.6 * (1 - e * 0.5), (1 - e) ** 1.3);
    } else if (p.k === 'r') {
      const r = p.r0 + (p.r1 - p.r0) * easeOut(e), a = (1 - e) ** 1.6;
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`; g.lineWidth = p.lw * (1 - e * 0.6);
      g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.stroke();
      if (p.dots) {
        g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
        for (let j = 0; j < p.dots; j++) { const q = (j * TAU) / p.dots + e * 1.2; g.beginPath(); g.arc(p.x + Math.cos(q) * r * 1.22, p.y + Math.sin(q) * r * 1.22, p.lw * 0.9, 0, TAU); g.fill(); }
      }
    } else if (p.k === 'p') {
      p.vx *= 1 - 1.8 * dt; p.vy = p.vy * (1 - 1.8 * dt) + 60 * dt; p.x += p.vx * dt + Math.sin(p.age * 5 + p.rot) * 12 * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${(1 - e) * 0.9})`;
      g.beginPath(); g.ellipse(p.x, p.y, p.size, p.size * 0.45 * Math.abs(Math.cos(p.age * 4 + p.rot)) + 0.6, p.rot, 0, TAU); g.fill();
    } else if (p.k === 't') {
      g.globalCompositeOperation = 'source-over';
      const a = e < 0.15 ? e / 0.15 : (1 - e) / 0.85, y = p.y - easeOut(e) * p.size * 1.6;
      g.font = `700 ${p.size}px Caveat, 'Segoe Print', cursive`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = `rgba(4,6,16,${a * 0.7})`; g.fillText(p.txt, p.x + 1, y + 2);
      g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`; g.fillText(p.txt, p.x, y);
    } else if (p.k === 'w') {
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${Math.sin(e * PI)})`; g.lineWidth = 2.2; g.lineCap = 'round';
      spiral(g, p.x, p.y, p.r * (0.4 + e), 2.4, -p.age * 7); g.stroke();
    } else if (p.k === 'o') {
      const k = e * e * (3 - 2 * e);
      g.globalCompositeOperation = 'lighter';
      for (let j = 0; j < 12; j++) {
        const q = Math.max(0, k - j * 0.018), u = 1 - q;
        const x = u * u * p.x0 + 2 * u * q * p.cx + q * q * p.x1, y = u * u * p.y0 + 2 * u * q * p.cy + q * q * p.y1;
        glow(g, c, x, y, p.size * (1 - j / 14), 0.9 * (1 - j / 12) * Math.min(1, e * 8));
        if (!j && Math.random() < 0.5) spark(x, y, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 0.6, 2 + Math.random() * 2, c);
      }
    }
  }
  g.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------- the wisp
const WISP = [255, 226, 140];
const wisp = { x: innerWidth / 2, y: 60, vx: 0, vy: 0, trail: [] };
function drawWisp(g, t, dt) {
  const v = state.wisp !== null && begun ? views.get(state.wisp) : null, home = v && t >= v.bornAt && !v.fly;
  let tx, ty;
  if (home) {
    const [px, py] = viewPos(v, t);
    tx = px + Math.cos(t * 1.7) * L.cell * 0.47; ty = py - L.cell * 0.1 + Math.sin(t * 2.3) * L.cell * 0.4;
    // a ring of dots marks the stone it has chosen
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16 + t * 0.6, r = L.cell * 0.6;
      g.fillStyle = `rgba(255,226,140,${0.35 + 0.35 * Math.sin(t * 3 - i * 0.8)})`;
      g.beginPath(); g.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, L.cell * (i % 2 ? 0.02 : 0.032), 0, TAU); g.fill();
    }
  } else {
    // away from the board it idles over the water
    tx = L.W * (0.5 + 0.38 * Math.sin(t * 0.31)); ty = L.hor * (0.66 + 0.22 * Math.sin(t * 0.47 + 1));
  }
  const pull = home ? 30 : 4, drag = home ? 8 : 2.2;
  wisp.vx += ((tx - wisp.x) * pull - wisp.vx * drag) * dt; wisp.vy += ((ty - wisp.y) * pull - wisp.vy * drag) * dt;
  wisp.x += wisp.vx * dt; wisp.y += wisp.vy * dt;
  wisp.trail.unshift(wisp.x, wisp.y); wisp.trail.length = Math.min(wisp.trail.length, 40);
  const s = clamp(L.cell * 0.11, 6, 12);
  g.globalCompositeOperation = 'lighter';
  for (let i = 2; i < wisp.trail.length; i += 2) { const k = 1 - i / 40; glow(g, WISP, wisp.trail[i], wisp.trail[i + 1], s * 1.5 * k, 0.4 * k); }
  glow(g, WISP, wisp.x, wisp.y, s * 3.4, 0.85 + 0.15 * Math.sin(t * 7));
  g.globalCompositeOperation = 'source-over';
  const flap = 0.5 + 0.5 * Math.sin(t * 24);
  g.fillStyle = 'rgba(255,250,225,.55)';
  for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(wisp.x + sx * s * 0.42, wisp.y - s * 0.3, s * 0.5, s * (0.12 + 0.2 * flap), sx * (0.5 + flap * 0.5), 0, TAU); g.fill(); }
  g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(wisp.x, wisp.y, s * 0.24, 0, TAU); g.fill();
}

// ------------------------------------------------------------- the frame
let lastMs = 0;
function frame(ms) {
  const dt = Math.min(0.05, Math.max(0, (ms - lastMs) / 1000)); lastMs = ms; clock += dt;
  const t = clock;
  runLater(false);
  prog += (progTarget - prog) * Math.min(1, dt * 1.1);
  flash *= 1 - Math.min(1, dt * 0.9);
  veil += ((ended ? 1 : 0) - veil) * Math.min(1, dt * 2);
  const lit = clamp((prog - 1) / 10, 0, 1) ** 0.85;

  if (sky) sky.draw(t, { hor: L.hor / L.skyH, shore: L.shore / L.skyH, moonX: L.moon.x / L.W, moonY: L.moon.y / L.skyH, aurora: 0.1 + 0.9 * clamp((prog - 2) / 9, 0, 1) ** 1.3 + flash * 0.6, lit, flash });
  gHeaven.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); gHeaven.clearRect(0, 0, L.W, L.skyH);
  heaven.draw(gHeaven, t, dt, prog, lit, state.stars || []);

  const g = gFx;
  g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); g.clearRect(0, 0, L.W, L.H);
  scene.back(g, t, prog);
  // stones that are about to vanish under a new one go first, the newest last
  const list = [...views.values()].sort((a, b) => (a.fly ? 1 : 0) - (b.fly ? 1 : 0) || (b.dieAt < Infinity ? 1 : 0) - (a.dieAt < Infinity ? 1 : 0) || a.bornAt - b.bornAt);
  for (const v of list) {
    if (v.dieAt <= t && !v.fly) { views.delete(v.id); continue; }
    drawStone(g, v, t);
  }
  if (veil > 0.01) { g.fillStyle = `rgba(5,8,20,${veil * 0.5})`; g.fillRect(L.bx - L.m, L.by - L.m, L.S + 2 * L.m, L.S + 2 * L.m); }
  drawParts(g, dt);
  drawWisp(g, t, dt);
  scene.front(g, t, prog);

  if (Math.abs(shownScore - state.score) > 0.5) {
    shownScore += (state.score - shownScore) * Math.min(1, dt * 9);
    if (Math.abs(shownScore - state.score) < 1) shownScore = state.score;
    $('score').textContent = fmt(shownScore);
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------- the words on screen
let noteTimer = 0;
function note(text, secs = 4.5) {
  const n = $('note'); n.textContent = text; n.classList.add('show');
  clearTimeout(noteTimer);
  if (secs) noteTimer = setTimeout(() => n.classList.remove('show'), secs * 1000);
}
const hush = () => { clearTimeout(noteTimer); $('note').classList.remove('show'); };
function once(key, text, secs) {
  if (seen[key]) return false;
  seen[key] = 1; store.set('seen', seen); note(text, secs);
  return true;
}
function hud() {
  $('best').textContent = best > 0 ? 'best ' + fmt(Math.max(best, state.score)) : '';
  const w = Math.max(0, state.wishes - owed);
  $('wishes').textContent = w === 1 ? '1 wish' : w + ' wishes';
  $('wish').classList.toggle('none', state.wishes < 1);
  $('wish').classList.toggle('call', state.wishes > 0 && !R.canMove(state) && !wishing);
}
function setWishing(on) {
  wishing = on; document.body.classList.toggle('wishing', on);
  if (on) note('Tap the stone you want to send to the sky.', 0); else hush();
  hud();
}

// ------------------------------------------------------------- moves
function doMove(dir) {
  if (!begun || ended) return;
  if (wishing) setWishing(false);
  settle();
  const ev = R.move(state, dir);
  if (!ev.moved) {
    nudge.x = VEC[dir][0]; nudge.y = VEC[dir][1]; nudge.t0 = clock; sound.thud();
    if (ev.over) gameOver(); else if (ev.stuck) { note('No stone can slide. A wish will free one.', 0); hud(); }
    return;
  }
  document.body.classList.add('busy');
  const T = clock, D = 0.13, [dx, dy] = VEC[dir];
  sound.whoosh();
  for (const s of ev.slides) {
    const v = views.get(s.id); if (!v) continue;
    v.fx = v.x; v.fy = v.y; v.x = s.to % 4; v.y = (s.to / 4) | 0; v.t0 = T; v.t1 = T + D; v.dx = dx; v.dy = dy;
  }
  ev.merges.forEach((m, i) => {
    for (const id of [m.a, m.b]) { const v = views.get(id); if (v) v.dieAt = T + D; }
    addView(m, m.at, T + D, 'merge');
    at(T + D, () => mergeFx(m, i));
  });
  if (ev.spawn) {
    addView(ev.spawn, ev.spawn.at, T + D + 0.08, 'spawn');
    // a new stone comes down as a falling light
    const [x, y] = cellPx(ev.spawn.at), c = kind(ev.spawn.r).glow;
    parts.push({ k: 'o', x0: x + (Math.random() - 0.5) * L.cell * 2, y0: y - L.cell * 2.6, x1: x, y1: y, cx: x, cy: y - L.cell * 1.2, life: D + 0.08, age: 0, col: c, size: L.cell * 0.2 });
    at(T + D + 0.08, () => ring(x, y, L.cell * 0.15, L.cell * 0.6, 0.45, c, 1.6));
  }
  if (ev.top) at(T + D, () => newTop(ev.top, ev.won, ev.merges.find((m) => m.r === ev.top)), true);
  if (ev.wishes) owed += ev.wishes;
  if (ev.wishes) at(T + D + 0.25, () => wishComes(ev.wishes), true);
  if (ev.wispTo !== null) at(T + D + 0.5, () => once('wisp', 'A firefly has settled on a stone. Join that stone and it grows twice.', 7), true);
  if (ev.over) at(T + 1.0, gameOver, true);
  else if (ev.stuck) at(T + 0.5, () => { note('No stone can slide. A wish will free one.', 0); hud(); }, true);
  else if ($('note').textContent.startsWith('No stone')) hush();
  save(); hud();
}

function mergeFx(m, i) {
  const [x, y] = cellPx(m.at), K = kind(m.r), c = K.glow, cell = L.cell, big = Math.min(m.r, 11) / 11;
  ring(x, y, cell * 0.3, cell * (0.75 + big * 0.5), 0.55, c, 2.5 + big * 2);
  ring(x, y, cell * 0.2, cell * (0.6 + big * 0.4), 0.7, [255, 246, 220], 1.2, 0.08, m.r >= 5 ? 10 : 0);
  burst(x, y, c, 8 + m.r * 2, cell * (1.6 + big * 1.6));
  for (let j = 0; j < 4 + m.r; j++) { const a = Math.random() * TAU, v = cell * (0.8 + Math.random() * 1.4); petal(x, y, Math.cos(a) * v, Math.sin(a) * v - cell * 0.5, 0.9 + Math.random() * 0.7, cell * (0.04 + Math.random() * 0.035), c); }
  word(x, y - cell * 0.42, '+' + fmt(m.gained), clamp(cell * 0.3, 20, 34), [255, 244, 214]);
  sound.merge(m.r, i);
  if (m.wisp) {
    swirl(x, y, cell * 0.7, 0.9, WISP); ring(x, y, cell * 0.4, cell * 1.5, 0.9, WISP, 3, 0.05, 14);
    burst(x, y, WISP, 26, cell * 3.2);
    word(x, y + cell * 0.5, 'twice grown', clamp(cell * 0.26, 18, 30), WISP, 1.6);
    sound.doubled(m.r);
    wisp.vx += (Math.random() - 0.5) * 900; wisp.vy -= 700;
  }
}

function newTop(rank, won, m) {
  const K = kind(rank);
  if (won && m) { moonComesHome(m); return; }
  progTarget = Math.max(progTarget, Math.min(rank, R.MOON));
  if (rank >= 3) note(rank > R.MOON ? 'A new star, worth ' + fmt(R.value(rank)) + '.' : K.a + ' ' + K.name + ' has woken.', 3.5);
}

// The first moon stone sends its light up to the moon in the sky, and the sky answers.
function moonComesHome(m) {
  const [x, y] = cellPx(m.at), c = [255, 240, 200];
  note('The moon.', 3);
  at(clock + 0.7, () => {
    ring(x, y, L.cell * 0.4, L.cell * 2.4, 1.4, c, 4, 0, 18);
    orb(x, y, L.moon.x, L.moon.y, (L.moon.x - x) * 0.3 - L.W * 0.12, 1.9, c, L.cell * 0.36, () => {
      progTarget = R.MOON; flash = 1; sound.win();
      for (let i = 0; i < 3; i++) at(clock + i * 0.5, () => heaven.pulse(clock), true);
      for (let i = 0; i < 70; i++) {
        const a = Math.random() * TAU, v = 60 + Math.random() * 260;
        spark(L.moon.x, L.moon.y, Math.cos(a) * v, Math.sin(a) * v, 1.2 + Math.random() * 1.6, 2 + Math.random() * 5, c, 30);
      }
      // light rains down on the stones too
      for (let i = 0; i < 16; i++) at(clock + 0.4 + i * 0.07, () => { const [px, py] = cellPx(i); ring(px, py, L.cell * 0.1, L.cell * 0.55, 0.8, c, 1.4); }, true);
      at(clock + 2.6, () => {
        $('winText').textContent = 'You grew a dewdrop into the moon in ' + fmt(state.moves) + ' moves. Score ' + fmt(state.score) + '.';
        $('win').classList.add('on');
      }, true);
    });
  }, true);
}

// A falling star brings each new wish to the button.
function wishComes(n) {
  const b = $('wish').getBoundingClientRect(), bx = b.left + 22, byy = b.top + b.height / 2;
  for (let i = 0; i < n; i++) at(clock + i * 0.35, () => {
    const x0 = L.W * (0.15 + Math.random() * 0.7);
    orb(x0, -10, bx, byy, (bx - x0) * 0.4, 1.1, [255, 232, 170], 13, () => {
      owed = Math.max(0, owed - 1); burst(bx, byy, [255, 232, 170], 16, 150); sound.gotWish(); hud();
      const w = $('wish'); w.classList.remove('got'); void w.offsetWidth; w.classList.add('got');
      if (!once('wish', 'A falling star, and with it a wish. Use it to send one stone to the sky.', 7)) note('A falling star brought a wish.', 3);
    });
  }, true);
}

function doWish(cell) {
  settle();
  const ev = R.wish(state, cell);
  if (!ev) { setWishing(false); return; }
  const v = views.get(ev.id), [x, y] = cellPx(cell);
  // somewhere in the sky that the slab does not hide
  let sx = 0, sy = 0;
  for (let i = 0; i < 30; i++) {
    sx = 0.08 + Math.random() * 0.84; sy = 0.1 + Math.random() * 0.55;
    const px = sx * L.W, py = sy * L.hor;
    const hidden = px > L.bx - L.m - 12 && px < L.bx + L.S + L.m + 12 && py > L.by - L.m - 12;
    if (!hidden && py > 56 && Math.hypot(px - L.moon.x, py - L.moon.y) > L.moon.r * 2.4) break;
  }
  const x1 = sx * L.W, y1 = sy * L.hor;
  if (v) {
    v.dieAt = clock + 9;
    v.fly = { t0: clock, dur: 1.25, x0: x, y0: y, x1, y1, cx: x + (x1 - x) * 0.2 + (Math.random() - 0.5) * L.cell * 2, cy: Math.min(y, y1) - L.cell * 0.4, spin: Math.random() < 0.5 ? 1 : -1,
      done: () => { state.stars.push({ x: sx, y: sy }); if (state.stars.length > 40) state.stars.shift(); ring(x1, y1, 2, 26, 0.9, [255, 236, 190], 1.6, 0, 8); burst(x1, y1, [255, 236, 190], 12, 70); save(); } };
  }
  ring(x, y, L.cell * 0.3, L.cell * 0.9, 0.7, [255, 236, 190], 2, 0, 10);
  sound.wish();
  setWishing(false);
  note('Up it goes.', 2.5);
  save(); hud();
}

function gameOver() {
  if (ended) return;
  ended = true; document.body.classList.remove('busy');
  setWishing(false); hush(); sound.over();
  const K = kind(state.top);
  $('overText').textContent = 'Score ' + fmt(state.score) + '. Your best stone was ' + (state.top >= R.MOON ? 'the moon itself' : K.a.toLowerCase() + ' ' + K.name) + '.';
  $('overBest').textContent = state.score >= best && state.score > 0 ? 'That is your best night so far.' : best > 0 ? 'Your best night: ' + fmt(best) + '.' : '';
  $('over').classList.add('on');
  store.remove('game');
}

function newGame() {
  settle(); later = []; parts.length = 0;
  ended = false; setWishing(false);
  for (const id of ['over', 'win']) $(id).classList.remove('on');
  document.body.classList.remove('busy');
  state = fresh(); owed = 0; progTarget = 1; shownScore = 0; $('score').textContent = '0';
  dealIn(); save(); hud(); hush();
}

function begin() {
  if (begun) return;
  begun = true; sound.start();
  $('title').classList.remove('on'); document.body.classList.add('on');
  dealIn(); hud();
  if (!R.canMove(state) && state.wishes < 1) at(clock + 1.2, gameOver, true);
}

// ------------------------------------------------------------- input
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const dir = { ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3, a: 0, w: 1, d: 2, s: 3, h: 0, k: 1, l: 2, j: 3 }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!begun) { if (dir !== undefined || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); begin(); } return; }
  if (e.key === 'Escape' && wishing) { setWishing(false); return; }
  if (e.key === 'm' || e.key === 'M') { panel.toggleAll(); return; }
  if (dir === undefined) return;
  e.preventDefault(); sound.start();
  if ($('win').classList.contains('on')) $('win').classList.remove('on');
  doMove(dir);
});

let down = null;
cvFx.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false }; sound.start(); });
addEventListener('pointermove', (e) => {
  if (!down || down.done || e.pointerId !== down.id) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  down.done = true;
  doMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 0) : dy > 0 ? 3 : 1);
});
addEventListener('pointerup', (e) => {
  if (!down || e.pointerId !== down.id) return;
  const tap = !down.done; down = null;
  if (!tap || !wishing) return;
  const step = L.cell + L.gap, cx = Math.floor((e.clientX - L.bx - L.pad + L.gap / 2) / step), cy = Math.floor((e.clientY - L.by - L.pad + L.gap / 2) / step);
  if (cx >= 0 && cx < 4 && cy >= 0 && cy < 4 && state.grid[cy * 4 + cx]) doWish(cy * 4 + cx); else setWishing(false);
});
addEventListener('pointercancel', () => { down = null; });

$('begin').onclick = begin;
$('wish').onclick = () => {
  sound.start();
  if (wishing) { setWishing(false); return; }
  if (state.wishes < 1 || R.count(state) < 2 || ended) {
    const w = $('wish'); w.classList.remove('no'); void w.offsetWidth; w.classList.add('no');
    note(state.wishes < 1 ? 'No wishes left. A new kind of stone, from 64 up, brings one.' : 'The last stone stays.', 3.5);
    return;
  }
  setWishing(true);
};
let sureTimer = 0;
$('again').onclick = () => {
  const b = $('again');
  if (state.moves > 8 && !ended && !b.classList.contains('sure')) {
    b.classList.add('sure'); note('Tap again to start a new night.', 3);
    sureTimer = setTimeout(() => b.classList.remove('sure'), 3000);
    return;
  }
  clearTimeout(sureTimer); b.classList.remove('sure'); sound.start(); newGame();
};
$('retry').onclick = newGame;
$('fresh').onclick = newGame;
$('onward').onclick = () => $('win').classList.remove('on');

// ------------------------------------------------------------- go
let resizing = 0;
addEventListener('resize', () => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(layout); });
document.addEventListener('visibilitychange', () => { lastMs = performance.now(); if (document.hidden && sound.ctx) sound.ctx.suspend(); else if (sound.ctx && begun) sound.ctx.resume(); });

layout();
if (resumed) $('begin').textContent = 'Continue';
$('score').textContent = fmt(state.score);
hud();
requestAnimationFrame((ms) => { lastMs = ms; frame(ms); });
// the numbers on the stones are drawn with a web font; nothing else waits for it
if (document.fonts && document.fonts.load) { document.fonts.load("600 20px 'Cormorant Garamond'"); document.fonts.load('700 20px Caveat'); }

if (new URLSearchParams(location.search).has('debug')) {
  window.__dbg = {
    get state() { return state; }, get L() { return L; }, move: doMove, begin,
    // __dbg.set([1,2,3,...]) lays out stones by rank, row by row; 0 leaves a cell empty
    set(ranks, o = {}) {
      settle(); state.grid = Array.from({ length: 16 }, (_, i) => (ranks[i] ? { id: state.nextId++, r: ranks[i] } : null));
      state.top = Math.max(1, ...ranks); Object.assign(state, o); progTarget = Math.min(state.top, R.MOON); ended = false; dealIn(); hud();
    },
    prog(p) { progTarget = p; },
    time(s) { clock += s; },
  };
}
