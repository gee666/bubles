// Foxfire: the old game of Lines, played with wisps in a night forest.
//
// The board is 9 by 9. Tap a wisp and then an empty cell it can reach, and it
// melts and flows there. Five or more of a kind in a row, column or diagonal
// leave the board as fireflies and stay in the forest. A move that frees no
// one lets three buds grow into wisps; the buds show where and which. The
// game ends when the board is full.
//
// Everything is drawn on one 2D canvas, back to front: forest, the foxes
// behind the board, the board, wisps, the foxes in front, leaves and lights.
// Add ?debug to the URL for a few helpers on window.__dbg.
import { N, KINDS, WILD, idx, col, row, findPath, reachable, findLines, points, emptyCells } from './rules.js?v=0117a0c4';
import { createForest } from './forest.js?v=0117a0c4';
import { createFoxes, sheet } from './fox.js?v=0117a0c4';
import { createWisps, smoothPath, PAL } from './wisps.js?v=0117a0c4';
import { createSound } from './audio.js?v=0117a0c4';
import { gameStorage } from '../../../shared/storage.js?v=0117a0c4';
import { soundPanel } from '../../../shared/sound-panel.js?v=0117a0c4';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const backOut = (t) => 1 + 2.6 * Math.pow(t - 1, 3) + 1.6 * Math.pow(t - 1, 2);
const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n).toLocaleString('en-US');

const store = gameStorage('foxfire');
const sound = createSound();
const forest = createForest(), foxes = createFoxes(), wisps = createWisps();
const canvas = $('view'), g = canvas.getContext('2d');

// a fox comes to the clearing each time the score passes one of these
const FOX_AT = [40, 120, 260, 450];
const MOON_CHANCE = 0.04;

// ------------------------------------------------------------- state
let W = 0, H = 0, dpr = 1, B = null, R = 10, boardSprite = null, boardPad = 0;
let board = new Uint8Array(N * N), next = [], score = 0, best = store.get('best', 0), freed = 0, freedKinds = [], invited = 0, combo = 0;
let phase = 'title', sel = -1, selAt = 0, reach = null, hover = -1, hoverPath = null, undoState = null, queued = null;
let now = 0, last = 0, mover = null, clearing = [], parts = [], rings = [], timers = [], links = [];
const pointer = { x: 0, y: 0, on: false };
const vis = Array.from({ length: N * N }, () => ({ ph: Math.random() * TAU, blink: 0, blinkIn: 1 + Math.random() * 5, born: -9, jel: -9, amp: 0, shake: -9 }));

const cx = (i) => B.gx + (col(i) + 0.5) * B.cs;
const cy = (i) => B.gy + (row(i) + 0.5) * B.cs;
const after = (sec, fn) => timers.push({ at: now + sec, fn });
const randomKind = () => (Math.random() < MOON_CHANCE ? WILD : 1 + ((Math.random() * KINDS) | 0));

// ------------------------------------------------------------- layout
function layout() {
  W = innerWidth; H = innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (W * H * dpr * dpr > 3.4e6) dpr = Math.sqrt(3.4e6 / (W * H));
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const land = W > H * 1.05;
  let s, x, y;
  if (land) { s = Math.min(H * 0.84, W * 0.56); x = (W - s) / 2; y = (H - s) / 2 - H * 0.005; } else { s = Math.min(W * 0.97, H * 0.6); x = (W - s) / 2; y = Math.max(86, (H - s) * 0.42); }
  const pad = s * 0.035, cs = (s - pad * 2) / N;
  B = { x, y, s, pad, cs, gx: x + pad, gy: y + pad };
  R = cs * 0.36;
  const hz = Math.min(y + s * 0.74, H * 0.7), side = (W - s) / 2, below = H - y - s;
  const u = clamp(Math.max(side / 2.4, below / 1.35), 56, Math.min(170, Math.min(W, H) * 0.17));
  // beside a wide board there is no room for a row of buttons, so they stack
  $('hud').classList.toggle('col', land && side < 240);
  const env = { w: W, h: H, dpr, hz, u, board: { x, y, s } };
  forest.layout(env);
  foxes.layout({ ...env });
  wisps.layout(R, dpr);
  paintBoard();
}

function paintBoard() {
  const { s, pad, cs } = B, m = Math.ceil(s * 0.09);
  boardPad = m;
  boardSprite = document.createElement('canvas');
  boardSprite.width = boardSprite.height = Math.ceil((s + m * 2) * dpr);
  const c = boardSprite.getContext('2d');
  c.scale(dpr, dpr); c.translate(m, m);
  let seed = 77;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rad = s * 0.05;
  // the panel: dark glass with the night in it
  c.save(); c.shadowColor = 'rgba(0,4,10,.75)'; c.shadowBlur = s * 0.06; c.shadowOffsetY = s * 0.02;
  let gr = c.createLinearGradient(0, 0, 0, s);
  gr.addColorStop(0, '#0e202e'); gr.addColorStop(1, '#08141e');
  c.fillStyle = gr; c.beginPath(); c.roundRect(0, 0, s, s, rad); c.fill();
  c.restore();
  c.save(); c.beginPath(); c.roundRect(0, 0, s, s, rad); c.clip();
  gr = c.createRadialGradient(s * 0.3, s * 0.2, 0, s * 0.3, s * 0.2, s * 0.9);
  gr.addColorStop(0, 'rgba(80,140,160,.16)'); gr.addColorStop(1, 'rgba(80,140,160,0)');
  c.fillStyle = gr; c.fillRect(0, 0, s, s);
  c.restore();
  // the hollows where wisps sit
  for (let i = 0; i < N * N; i++) {
    const x = pad + col(i) * cs, y = pad + row(i) * cs, k = cs * 0.055, a = ((col(i) + row(i)) % 2 ? 0.9 : 1.25) * (0.85 + r() * 0.3);
    gr = c.createRadialGradient(x + cs / 2, y + cs * 0.62, cs * 0.05, x + cs / 2, y + cs / 2, cs * 0.7);
    gr.addColorStop(0, `rgba(130,195,205,${0.11 * a})`); gr.addColorStop(1, `rgba(60,115,135,${0.045 * a})`);
    c.fillStyle = gr; c.beginPath(); c.roundRect(x + k, y + k, cs - k * 2, cs - k * 2, cs * 0.24); c.fill();
    c.strokeStyle = `rgba(170,225,235,${0.085 * a})`; c.lineWidth = 1; c.stroke();
    // a shade under the upper rim makes each one a shallow bowl
    c.save(); c.clip();
    gr = c.createLinearGradient(0, y, 0, y + cs * 0.45);
    gr.addColorStop(0, 'rgba(2,8,14,.4)'); gr.addColorStop(1, 'rgba(2,8,14,0)');
    c.fillStyle = gr; c.fillRect(x, y, cs, cs * 0.45);
    c.restore();
  }
  // a frame of bent twigs
  c.lineJoin = 'round';
  c.strokeStyle = '#24160f'; c.lineWidth = s * 0.02; c.beginPath(); c.roundRect(0, 0, s, s, rad); c.stroke();
  c.strokeStyle = '#4a3324'; c.lineWidth = s * 0.011; c.beginPath(); c.roundRect(0, 0, s, s, rad); c.stroke();
  c.strokeStyle = 'rgba(150,190,205,.4)'; c.lineWidth = Math.max(1, s * 0.003); c.beginPath(); c.roundRect(-s * 0.004, -s * 0.004, s, s, rad); c.stroke();
  c.strokeStyle = 'rgba(20,10,6,.6)'; c.lineWidth = Math.max(1, s * 0.004);
  for (let i = 0; i < 46; i++) {
    const t = r(), e = (r() * 4) | 0, d = s * 0.012, p = rad + t * (s - rad * 2);
    c.beginPath();
    if (e === 0) { c.moveTo(p, -d); c.lineTo(p + d, d); } else if (e === 1) { c.moveTo(p, s - d); c.lineTo(p + d, s + d); } else if (e === 2) { c.moveTo(-d, p); c.lineTo(d, p + d); } else { c.moveTo(s - d, p); c.lineTo(s + d, p + d); }
    c.stroke();
  }
  // ivy at the corners and along the top, with a few small flowers
  const leaf = (x, y, sz, rot, colr) => {
    c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = colr;
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(sz * 0.5, -sz * 0.5, sz, 0); c.quadraticCurveTo(sz * 0.5, sz * 0.5, 0, 0); c.fill();
    c.strokeStyle = 'rgba(8,24,22,.5)'; c.lineWidth = Math.max(0.6, sz * 0.05); c.beginPath(); c.moveTo(sz * 0.1, 0); c.lineTo(sz * 0.85, 0); c.stroke();
    c.restore();
  };
  const greens = ['#1f4a3e', '#2a6350', '#3b7d5e', '#18393a', '#4a9068'];
  const spray = (x, y, n, spread, sz) => {
    for (let i = 0; i < n; i++) leaf(x + (r() - 0.5) * spread, y + (r() - 0.5) * spread * 0.6, sz * (0.6 + r() * 0.8), r() * TAU, greens[(r() * greens.length) | 0]);
  };
  spray(s * 0.02, s * 0.02, 20, s * 0.13, s * 0.03); spray(s * 0.98, s * 0.02, 16, s * 0.11, s * 0.03);
  spray(s * 0.01, s * 0.99, 14, s * 0.1, s * 0.028); spray(s * 0.99, s * 0.99, 18, s * 0.12, s * 0.03);
  for (let i = 0; i < 26; i++) { const t = r(); leaf(s * (0.08 + t * 0.84), -s * 0.004 + Math.sin(t * 19) * s * 0.008, s * (0.014 + r() * 0.016), (r() - 0.5) * 2.4 + (r() < 0.5 ? 0 : Math.PI), greens[(r() * greens.length) | 0]); }
  for (const [fx, fy] of [[0.045, 0.01], [0.0, 0.07], [0.955, -0.005], [1.0, 0.94], [0.03, 1.0], [0.93, 1.005]]) {
    const x = fx * s, y = fy * s, q = s * 0.009;
    c.fillStyle = r() < 0.5 ? '#f3f6ff' : '#ffe9c9';
    for (let p = 0; p < 5; p++) { c.beginPath(); c.arc(x + Math.cos(p * 1.257) * q, y + Math.sin(p * 1.257) * q, q * 0.8, 0, TAU); c.fill(); }
    c.fillStyle = '#e9b949'; c.beginPath(); c.arc(x, y, q * 0.6, 0, TAU); c.fill();
  }
}

// ------------------------------------------------------------- the game
function pickNext() {
  const free = emptyCells(board);
  next = [];
  for (let i = 0; i < 3 && free.length; i++) {
    const cell = free.splice((Math.random() * free.length) | 0, 1)[0];
    next.push({ cell, kind: randomKind(), born: now + i * 0.08 });
  }
}

function newGame() {
  board.fill(0); score = 0; freed = 0; combo = 0; sel = -1; reach = null; hoverPath = null; undoState = null; mover = null; clearing = []; timers = []; queued = null;
  do {
    board.fill(0);
    const free = emptyCells(board);
    for (let i = 0; i < 5; i++) {
      const cell = free.splice((Math.random() * free.length) | 0, 1)[0];
      board[cell] = 1 + ((Math.random() * KINDS) | 0); vis[cell].born = now + i * 0.07;
    }
  } while (findLines(board, emptyCells(board).length ? [...board.keys()] : []).length);
  pickNext(); findLinks(); hud(); save();
}

function save() {
  store.set('state', { b: Array.from(board), n: next.map((b) => [b.cell, b.kind]), s: score, f: freed, k: freedKinds, i: invited });
}

function load() {
  const st = store.get('state', null);
  if (!st || !Array.isArray(st.b) || st.b.length !== N * N || !Array.isArray(st.n)) return false;
  if (!st.b.some((k) => !k) || !st.b.some((k) => k)) return false;
  if (st.b.some((k) => !(k >= 0 && k <= WILD))) return false;
  board = Uint8Array.from(st.b);
  next = st.n.filter((p) => Array.isArray(p) && board[p[0]] === 0 && p[1] >= 1 && p[1] <= WILD).map(([cell, kind]) => ({ cell, kind, born: -9 }));
  score = st.s | 0; freed = st.f | 0; freedKinds = Array.isArray(st.k) ? st.k.filter((k) => PAL[k]).slice(-46) : [];
  invited = clamp(st.i | 0, 0, FOX_AT.length);
  return true;
}

function select(i) {
  sel = i; selAt = now; hoverPath = null;
  reach = i >= 0 ? reachable(board, i) : null;
  if (i >= 0) { sound.select(board[i]); peek(); }
}

function peek() {
  hoverPath = sel >= 0 && hover >= 0 && !board[hover] ? findPath(board, sel, hover) : null;
}

function tap(i) {
  if (phase !== 'idle') { if (phase !== 'title' && phase !== 'over') queued = { i, at: now }; return; }
  if (board[i]) { if (sel === i) select(-1); else select(i); return; }
  if (sel < 0) return;
  const path = findPath(board, sel, i);
  if (!path) { vis[sel].shake = now; sound.no(); return; }
  undoState = { b: board.slice(), n: next.map((b) => ({ ...b, born: -9 })), s: score, f: freed, c: combo };
  const kind = board[sel];
  board[sel] = 0;
  mover = { kind, to: i, steps: path.length - 1, path: smoothPath(path.map((c) => [cx(c), cy(c)])), t: 0, dur: Math.min(1.0, 0.36 + 0.055 * (path.length - 1)), drip: 0 };
  sel = -1; reach = null; hoverPath = null; phase = 'move'; links = [];
  sound.flow(mover.steps); hud();
}

function landed() {
  const { to, kind } = mover;
  mover = null;
  board[to] = kind; vis[to].jel = now; vis[to].amp = 0.3; vis[to].born = -9;
  sound.land(kind);
  // a bud that was growing here moves over
  const bud = next.find((b) => b.cell === to);
  if (bud) {
    const free = emptyCells(board).filter((c) => !next.some((b) => b.cell === c));
    if (free.length) { bud.cell = free[(Math.random() * free.length) | 0]; bud.born = now; } else next.splice(next.indexOf(bud), 1);
  }
  const lines = findLines(board, [to]);
  if (lines.length) {
    combo++;
    clearLines(lines, () => { if (!board.some((k) => k)) grow(); else settle(); });
  } else { combo = 0; grow(); }
}

function clearLines(lines, done) {
  const cells = [...new Set(lines.flat())], n = cells.length, pts = points(n);
  let mx = 0, my = 0;
  cells.forEach((c, k) => {
    clearing.push({ cell: c, kind: board[c], delay: k * 0.055, t: 0 });
    mx += cx(c) / n; my += cy(c) / n;
    board[c] = 0;
  });
  phase = 'clear'; links = [];
  score += pts;
  sound.clear(n, combo);
  foxes.cheer(n > 5 || combo > 1 ? 2 : 1);
  floater('+' + pts, mx, my - R, PAL[clearing[clearing.length - 1].kind].light);
  $('score').classList.add('bump'); setTimeout(() => $('score').classList.remove('bump'), 260);
  while (invited < FOX_AT.length && score >= FOX_AT[invited]) {
    invited++;
    if (foxes.invite()) after(0.9, () => { note('A fox came'); sound.fox(); });
  }
  hud();
  after(n * 0.055 + 0.34, done);
}

function grow() {
  phase = 'grow';
  const placed = [];
  next.forEach((b, i) => {
    let cell = b.cell;
    if (board[cell]) { const free = emptyCells(board); if (!free.length) return; cell = free[(Math.random() * free.length) | 0]; }
    board[cell] = b.kind; vis[cell].born = now + i * 0.08; vis[cell].jel = -9;
    placed.push(cell); sound.sprout(i);
  });
  next = [];
  after(placed.length * 0.08 + 0.26, () => {
    const lines = findLines(board, placed);
    if (lines.length) clearLines(lines, settle); else settle();
  });
}

function settle() {
  if (!emptyCells(board).length) { over(); return; }
  if (!next.length) pickNext();
  // the one rule the picture does not show, said once, when the first moon wisp buds
  if (next.some((b) => b.kind === WILD) && !store.get('moonTold', false)) { store.set('moonTold', true); note('Moon wisp fits any colour'); }
  phase = 'idle'; findLinks(); hud(); save();
  if (queued && now - queued.at < 0.7) { const q = queued; queued = null; tap(q.i); } else queued = null;
}

function over() {
  phase = 'over'; sel = -1; undoState = null;
  const record = score > best;
  if (record) { best = score; store.set('best', best); }
  store.remove('state');
  sound.over(); hud();
  after(1.5, () => {
    $('endText').textContent = fmt(score);
    $('endBest').textContent = record && score > 0 ? 'new best' : '';
    $('end').classList.add('on');
  });
}

function undo() {
  if (phase !== 'idle' || !undoState) return;
  board = undoState.b; next = undoState.n; score = undoState.s; freed = undoState.f; combo = undoState.c;
  undoState = null; sel = -1; reach = null; hoverPath = null;
  for (const v of vis) { v.born = -9; v.jel = now; v.amp = 0.12; }
  sound.undo(); findLinks(); hud(); save();
}

// runs of three or more of a kind get a thread of light between them
function findLinks() {
  links = [];
  for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    for (let i = 0; i < N * N; i++) {
      if (!board[i]) continue;
      // the colour of a run is its first wisp that is not a moon wisp
      let kind = 0, c = col(i), r = row(i);
      for (; c >= 0 && r >= 0 && c < N && r < N; c += dc, r += dr) { const k = board[idx(c, r)]; if (!k) break; if (k !== WILD) { kind = k; break; } }
      if (!kind) continue;
      const fits = (cc, rr) => cc >= 0 && rr >= 0 && cc < N && rr < N && (board[idx(cc, rr)] === kind || board[idx(cc, rr)] === WILD);
      if (fits(col(i) - dc, row(i) - dr)) continue;
      let len = 0; c = col(i); r = row(i);
      while (fits(c, r)) { len++; c += dc; r += dr; }
      if (len >= 3) links.push({ a: i, b: idx(c - dc, r - dr), kind, len });
    }
  }
}

// ------------------------------------------------------------- hud
function hud() {
  $('score').textContent = fmt(score);
  $('best').textContent = best > 0 ? 'best ' + fmt(Math.max(best, score)) : '';
  $('freed').innerHTML = freed > 0 ? `<i></i>${fmt(freed)} set free` : '';
  $('undo').disabled = !undoState || phase !== 'idle';
}

function floater(text, x, y, color) {
  const el = document.createElement('div');
  el.className = 'float'; el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.color = color;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

let noteTimer = 0;
function note(text) {
  $('note').textContent = text; $('note').classList.add('on');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => $('note').classList.remove('on'), 3000);
}

// ------------------------------------------------------------- frame
function update(dt) {
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= now) { const f = timers[i].fn; timers.splice(i, 1); f(); }
  if (mover) {
    mover.t += dt;
    const q = flow(mover);
    if (q.sH - mover.drip > R * 1.5 && q.sH < mover.path.length - R) {
      mover.drip = q.sH;
      const [x, y] = mover.path.at(q.sT + R * 0.2);
      parts.push({ x: x + (Math.random() - 0.5) * R * 0.5, y: y + (Math.random() - 0.5) * R * 0.5, vx: 0, vy: 0, r: R * (0.1 + Math.random() * 0.08), life: 0, max: 0.55, kind: mover.kind });
    }
    if (mover.t >= mover.dur) landed();
  }
  for (let i = clearing.length - 1; i >= 0; i--) {
    const it = clearing[i];
    it.t += dt;
    if (it.t - it.delay >= 0.24) {
      clearing.splice(i, 1);
      burst(cx(it.cell), cy(it.cell), it.kind);
    }
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g || 0) * dt; p.vx *= 1 - dt * 2; 
    if (p.life >= p.max) parts.splice(i, 1);
  }
  for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt / 0.5; if (rings[i].t >= 1) rings.splice(i, 1); }
  for (const v of vis) { if (v.blink > 0) v.blink -= dt; else if ((v.blinkIn -= dt) < 0) { v.blinkIn = 1.5 + Math.random() * 5; v.blink = 0.12; } }
  foxes.update(dt, now);
}

function burst(x, y, kind) {
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU + Math.random() * 0.5, v = R * (3 + Math.random() * 3);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - R * 1.5, g: R * 14, r: R * (0.1 + Math.random() * 0.12), life: 0, max: 0.45 + Math.random() * 0.25, kind });
  }
  rings.push({ x, y, t: 0, kind });
  freed++; freedKinds.push(kind); if (freedKinds.length > 46) freedKinds.shift();
  forest.release(x, y, PAL[kind].glow);
  hud();
}

// where the liquid is at this moment of a move
function flow(m) {
  const tau = clamp(m.t / m.dur, 0, 1), L = m.path.length, A = 0.14, C = 0.88;
  const q = clamp((tau - A) / (C - A), 0, 1);
  return {
    tau, q, A, C,
    sH: L * ease(Math.pow(q, 0.85)), sT: L * ease(Math.pow(clamp((q - 0.2) / 0.8, 0, 1), 1.15)),
    rH: R * lerp(0.56, 0.82, q * q), rT: R * lerp(0.8, 0.27, clamp(q * 2.5, 0, 1)),
  };
}

function drawMover(m) {
  const f = flow(m), k = m.kind;
  const [x0, y0] = m.path.at(0);
  if (f.tau < f.A) {
    const e = ease(f.tau / f.A);
    wisps.draw(g, k, x0, y0, { sx: 1 + 0.32 * e, sy: 1 - 0.44 * e, eye: 'happy', t: now });
    return;
  }
  if (f.tau < f.C) {
    wisps.stream(g, k, m.path, f.sT, f.sH, f.rT, f.rH, now);
    const [hx, hy] = m.path.at(f.sH), [px, py] = m.path.at(Math.max(0, f.sH - 3)), sc = f.rH / R;
    wisps.draw(g, k, hx, hy - R + R * sc, { scale: sc, rot: clamp((hx - px) * 0.1, -0.3, 0.3), sy: 1 + clamp((py - hy) * 0.03, -0.1, 0.1), eye: 'happy', mouth: 1, t: now });
    return;
  }
  const e = (f.tau - f.C) / (1 - f.C), [x, y] = m.path.at(m.path.length);
  wisps.draw(g, k, x, y, { scale: lerp(0.82, 1, ease(e)), sy: 1 + 0.2 * Math.sin(Math.PI * e), sx: 1 - 0.1 * Math.sin(Math.PI * e), eye: 'happy', t: now });
}

function draw() {
  const t = now, dt = Math.min(0.05, now - draw.prev || 0.016);
  draw.prev = now;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  forest.drawBack(g, t, dt);
  foxes.draw(g, t, true);

  // the board hangs from the branches on two cords
  g.strokeStyle = 'rgba(14,10,8,.85)'; g.lineWidth = Math.max(1.2, B.s * 0.004);
  g.beginPath(); g.moveTo(B.x + B.s * 0.14, B.y + 2); g.lineTo(B.x + B.s * 0.11, -4); g.moveTo(B.x + B.s * 0.86, B.y + 2); g.lineTo(B.x + B.s * 0.89, -4); g.stroke();
  g.drawImage(boardSprite, B.x - boardPad, B.y - boardPad, B.s + boardPad * 2, B.s + boardPad * 2);

  const look = mover ? mover.path.at(flow(mover).sH) : pointer.on ? [pointer.x, pointer.y] : null;

  // marks on the cells: where the chosen wisp can go, and the way to the cell under the pointer
  if (sel >= 0 && board[sel] && phase === 'idle') {
    const p = PAL[board[sel]];
    g.fillStyle = p.light;
    for (let i = 0; i < N * N; i++) if (reach && reach[i]) {
      g.globalAlpha = 0.13 + 0.05 * Math.sin(t * 2.4 + i * 0.7);
      g.beginPath(); g.arc(cx(i), cy(i), R * 0.09, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    if (hoverPath) {
      for (let k = 1; k < hoverPath.length; k++) {
        const c = hoverPath[k], pulse = 0.5 + 0.5 * Math.sin(t * 7 - k * 0.9);
        g.globalAlpha = 0.45 + 0.4 * pulse; g.fillStyle = p.glow;
        g.beginPath(); g.arc(cx(c), cy(c), R * (k === hoverPath.length - 1 ? 0.24 : 0.12 + 0.05 * pulse), 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
    }
  }

  // light: glows and the threads between wisps in a row
  g.globalCompositeOperation = 'lighter';
  for (const l of links) {
    g.strokeStyle = PAL[l.kind].glow; g.lineCap = 'round';
    g.globalAlpha = (0.05 + 0.045 * (l.len - 3)) * (0.75 + 0.25 * Math.sin(t * 2 + l.a));
    g.lineWidth = R * 1.1; g.beginPath(); g.moveTo(cx(l.a), cy(l.a)); g.lineTo(cx(l.b), cy(l.b)); g.stroke();
    g.globalAlpha *= 1.6; g.lineWidth = R * 0.3; g.stroke();
  }
  for (let i = 0; i < N * N; i++) {
    const k = board[i];
    if (!k) continue;
    const grown = clamp((now - vis[i].born) / 0.38, 0, 1);
    wisps.glow(g, k, cx(i), cy(i), R * (2.15 + (sel === i ? 0.5 : 0)) * lerp(0.4, 1, grown), 0.55 + 0.12 * Math.sin(t * 1.7 + vis[i].ph) + (sel === i ? 0.3 : 0));
  }
  for (const b of next) wisps.glow(g, b.kind, cx(b.cell), cy(b.cell) + R * 0.6, R * 0.95, 0.5 + 0.2 * Math.sin(t * 2.2 + b.cell));
  for (const it of clearing) wisps.glow(g, it.kind, cx(it.cell), cy(it.cell), R * 2.6, 0.9);
  if (mover) { const f = flow(mover), [hx, hy] = mover.path.at(f.sH); wisps.glow(g, mover.kind, hx, hy, R * 2.3, 0.8); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

  // buds: small sleepers in the cells where wisps will grow
  for (const b of next) {
    if (board[b.cell]) continue;
    const e = clamp((now - b.born) / 0.3, 0, 1);
    if (e <= 0) continue;
    wisps.draw(g, b.kind, cx(b.cell), cy(b.cell), { scale: 0.38 * backOut(e), sy: 1 + 0.05 * Math.sin(t * 2.2 + b.cell), eye: 'sleep', t });
  }

  // the wisps
  for (let i = 0; i < N * N; i++) {
    const k = board[i];
    if (!k) continue;
    const v = vis[i], x0 = cx(i), y0 = cy(i);
    let x = x0, y = y0, sx = 1, sy = 1, scale = 1, eye = v.blink > 0 ? 'shut' : 'open', mouth = 0;
    const tb = (now - v.born) / 0.38;
    if (tb < 0) { scale = 0.38; eye = 'sleep'; } else if (tb < 1) { scale = lerp(0.38, 1, backOut(tb)); eye = 'happy'; }
    const br = Math.sin(t * 2 + v.ph) * 0.025;
    sy += br; sx -= br * 0.7;
    const tj = now - v.jel;
    if (tj >= 0 && tj < 0.8) { const e = v.amp * Math.exp(-tj * 6) * Math.cos(tj * 21); sy -= e; sx += e * 0.8; if (tj < 0.35 && v.amp > 0.2) eye = 'happy'; }
    const ts = now - v.shake;
    if (ts >= 0 && ts < 0.45) { x += Math.sin(ts * 42) * R * 0.14 * (1 - ts / 0.45); eye = 'shut'; }
    let lk = [Math.sin(t * 0.31 + v.ph) * 0.5, Math.sin(t * 0.23 + v.ph * 2) * 0.3];
    if (look) { const dx = look[0] - x0, dy = look[1] - y0, d = Math.hypot(dx, dy) || 1, m = Math.min(1, d / (R * 3)); lk = [(dx / d) * m, (dy / d) * m]; }
    if (sel === i) {
      const b = Math.abs(Math.sin((now - selAt) * 6.2)), sq = Math.pow(1 - b, 3);
      y -= b * R * 0.3; sy += 0.07 * b - 0.17 * sq; sx += -0.04 * b + 0.14 * sq;
      eye = v.blink > 0 ? 'shut' : 'wide'; mouth = 1;
    }
    if (phase === 'over') { eye = 'sleep'; lk = [0, 0.4]; }
    g.fillStyle = 'rgba(0,4,10,.34)';
    g.beginPath(); g.ellipse(x0, y0 + R * 0.98, R * 0.8 * scale * (1 - (y0 - y) / (R * 1.2)), R * 0.17 * scale, 0, 0, TAU); g.fill();
    wisps.draw(g, k, x, y, { scale, sx, sy, look: lk, eye, mouth, t });
  }

  // a line on its way out: each one swells, and bursts in update()
  for (const it of clearing) {
    const e = clamp((it.t - it.delay) / 0.24, 0, 1);
    wisps.draw(g, it.kind, cx(it.cell), cy(it.cell), { scale: 1 + 0.28 * ease(e), sy: 1 + 0.08 * e, eye: 'happy', mouth: 1, alpha: 1 - e * e * 0.5, t });
  }
  if (mover) drawMover(mover);

  for (const p of parts) {
    const e = p.life / p.max, c = PAL[p.kind], r = p.r * (1 - e * e);
    g.fillStyle = c.base; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
    g.fillStyle = c.light; g.beginPath(); g.arc(p.x - r * 0.25, p.y - r * 0.3, r * 0.45, 0, TAU); g.fill();
  }
  g.globalCompositeOperation = 'lighter';
  for (const q of rings) {
    const e = 1 - Math.pow(1 - q.t, 3);
    g.strokeStyle = PAL[q.kind].glow; g.globalAlpha = (1 - q.t) * 0.8; g.lineWidth = R * 0.16 * (1 - q.t) + 0.5;
    g.beginPath(); g.arc(q.x, q.y, R * (0.9 + e * 1.3), 0, TAU); g.stroke();
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';

  foxes.draw(g, t, false);
  forest.drawFront(g, t, dt);
}

function frame(ms) {
  const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000));
  last = ms; now += dt;
  if (!frame.held) { update(dt); draw(); }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------- input
function cellAt(x, y) {
  const c = Math.floor((x - B.gx) / B.cs), r = Math.floor((y - B.gy) / B.cs);
  return c >= 0 && r >= 0 && c < N && r < N ? idx(c, r) : -1;
}
canvas.addEventListener('pointermove', (e) => {
  pointer.x = e.clientX; pointer.y = e.clientY; pointer.on = e.pointerType === 'mouse';
  const h = cellAt(e.clientX, e.clientY);
  if (h !== hover) { hover = h; peek(); }
  canvas.style.cursor = phase === 'idle' && h >= 0 && (board[h] || (sel >= 0 && reach && reach[h])) ? 'pointer' : 'default';
});
canvas.addEventListener('pointerleave', () => { pointer.on = false; hover = -1; hoverPath = null; });
canvas.addEventListener('pointerdown', (e) => {
  sound.start();
  // a tap beside the open sound panel only closes it
  if (panel.open) { panel.close(); return; }
  const i = cellAt(e.clientX, e.clientY);
  if (e.pointerType !== 'mouse') { hover = -1; hoverPath = null; }
  if (i >= 0) tap(i); else if (phase === 'idle' && sel >= 0) select(-1);
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sel >= 0) select(-1);
  if ((e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') && phase === 'idle') undo();
});

function begin(fresh) {
  sound.start();
  if (fresh) newGame();
  $('title').classList.remove('on'); $('end').classList.remove('on'); $('hud').classList.add('on');
  phase = 'idle'; hud();
}
$('begin').onclick = () => begin(false);
$('fresh').onclick = () => begin(true);
$('replay').onclick = () => begin(true);
// starting over throws the board away, so it takes two taps
let armed = 0;
$('again').onclick = () => {
  if (phase === 'over') { begin(true); return; }
  if (phase !== 'idle') return;
  if (score === 0 && !undoState || performance.now() - armed < 3600) { armed = 0; $('note').classList.remove('on'); begin(true); return; }
  armed = performance.now(); note('Tap again to restart');
};
$('undo').onclick = undo;
// background sound and game sounds have a switch and a volume each
const panel = soundPanel({
  store, button: $('snd'),
  onChange({ music, fx }, which, done) {
    // the first call only reports the saved levels; sound may not start before a tap
    if (which) sound.start();
    sound.setLevels(music, fx);
    if (which === 'fx' && done) sound.select(2);
  },
});

let resizeTimer = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 120); });

// ------------------------------------------------------------- start
layout();
if (load()) {
  $('begin').textContent = 'Continue'; $('fresh').hidden = false;
  for (const k of freedKinds) forest.release(null, null, PAL[k].glow);
  for (let i = 0; i < invited; i++) foxes.invite();
  findLinks(); hud();
} else { invited = 0; freedKinds = []; newGame(); }
phase = 'title';
requestAnimationFrame((ms) => { last = ms; requestAnimationFrame(frame); });
// the hand-written font changes the look of the z over a sleeping fox; nothing else waits for it
if (document.fonts && document.fonts.load) document.fonts.load("700 20px Caveat").catch(() => {});

if (new URLSearchParams(location.search).has('debug')) {
  window.__dbg = {
    get state() { return { board: Array.from(board), next, score, phase, sel, freed, invited, foxes: foxes.list }; },
    set(cells) { sel = -1; reach = null; board.fill(0); for (const [c, r, k] of cells) board[idx(c, r)] = k; next = []; pickNext(); findLinks(); phase = 'idle'; },
    fill(n) { const free = emptyCells(board); while (free.length > n) board[free.splice((Math.random() * free.length) | 0, 1)[0]] = randomKind(); next = []; pickNext(); findLinks(); },
    tap(c, r) { tap(idx(c, r)); },
    center(c, r) { return [cx(idx(c, r)), cy(idx(c, r))]; },
    invite() { return foxes.invite(); },
    // a hidden tab gets no frames; this runs them by hand
    hold(v = true) { frame.held = v; },
    step(sec) { for (let i = 0; i < sec * 60; i++) { now += 1 / 60; update(1 / 60); } draw(); },
    sheet(t = 0) { frame.held = true; g.setTransform(dpr, 0, 0, dpr, 0, 0); sheet(g, W, H, t); },
    foxes, forest,
  };
}
