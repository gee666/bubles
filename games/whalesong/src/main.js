// Whalesong: the old falling-block game, played with carved stones in a well
// on the floor of a night sea.
//
// The rules are the classic ones (see rules.js). Rows that fill up leave the
// well as lights, climb to the surface and stay in the sky as stars. Cleared
// rows also fill a shell, and a full shell calls the whale, whose song shakes
// every stone straight down into the holes under it.
//
// Two canvases: the water and sky are a shader (sea.js), everything else is
// drawn over it in 2D, back to front: sky and scenery, the well, the stones,
// the sea bed and kelp in front, the bubbles that hold the next stones.
// Add ?debug to the URL for a few helpers on window.__dbg.
import * as R from './rules.js?v=2f20b8a4';
import { COLS, ROWS, TOP, SHAPES, BOX, SONG_FULL } from './rules.js?v=2f20b8a4';
import { createStones, PAL, glowColor } from './stones.js?v=2f20b8a4';
import { createSea } from './sea.js?v=2f20b8a4';
import { createSound } from './audio.js?v=2f20b8a4';
import { gameStorage } from '../../../shared/storage.js?v=2f20b8a4';
import { soundPanel } from '../../../shared/sound-panel.js?v=2f20b8a4';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n).toLocaleString('en-US');

const store = gameStorage('whalesong');
const sound = createSound();
const stones = createStones();
const canvas = $('view'), g = canvas.getContext('2d');
const sea = createSea($('water'));
const panel = soundPanel({ store, button: $('snd'), onChange({ music, fx }, which, done) { sound.setLevels(music, fx); if (done && which) { sound.start(); if (which === 'fx') sound.turn(); } } });

const LOCK = 0.5, MAX_RESETS = 15, DAS = 0.16, ARR = 0.035, SOFT = 0.04, CLEAR_T = 0.44;
const N = COLS * ROWS;
// how each cell of each rotation is joined to the others of its piece
const MASKS = SHAPES.map((rots) => rots && rots.map((cells) => cells.map(([x, y]) => {
  let m = 0;
  for (const [ax, ay] of cells) { if (ax === x && ay === y - 1) m |= 1; if (ax === x + 1 && ay === y) m |= 2; if (ax === x && ay === y + 1) m |= 4; if (ax === x - 1 && ay === y) m |= 8; }
  return m;
})));

// ------------------------------------------------------------- state
let W = 0, H = 0, dpr = 1, B = null, UI = null, wellSprite = null, wellPad = null;
let S = R.createGame(), phase = 'title', best = store.get('best', 0);
let t = 0, now = 0, last = 0, timers = [];
let fallAcc = 0, lockT = 0, resets = 0, lowest = -9, soft = false, clearT = 0, clearRows = [], clearBySong = false;
let bob = 0, bobV = 0, streaks = [], ripples = [], shellSpin = 0, shellPulse = 0, toldShell = store.get('toldShell', false);
const vis = { x: 0, y: 0, rot: 0, born: -9 };
// each stone may hang above its true place for a moment while it falls there
let off = new Float32Array(N), vel = new Float32Array(N), wait = new Float32Array(N), flash = new Float32Array(N).fill(-9);
const held = { left: 0, right: 0, dir: 0, next: 0 };

const after = (sec, fn) => timers.push({ at: now + sec, fn });

// ------------------------------------------------------------- layout
function layout() {
  W = innerWidth; H = innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (W * H * dpr * dpr > 3.4e6) dpr = Math.sqrt(3.4e6 / (W * H));
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  const land = W > H * 1.05, safe = getComputedStyle($('safe')), safeB = parseFloat(safe.paddingBottom) || 0, safeL = parseFloat(safe.paddingLeft) || 0;
  const hudB = Math.max($('home').getBoundingClientRect().bottom, $('best').getBoundingClientRect().bottom) + 4;
  let cs, bx, by, surf;
  if (!land) {
    // upright: the shell sits under the well, where a thumb finds it
    const under = 60 + safeB;
    cs = Math.min((W - 28) / COLS, (H - hudB - under - 4) / (ROWS + 0.15));
    cs = stones.resize(cs, dpr);
    const spare = H - hudB - under - (ROWS + 0.15) * cs;
    by = hudB + (TOP + 0.15) * cs + spare * 0.5;
    surf = Math.max(30, by - (TOP + 0.45) * cs);
  } else {
    const short = H < 520;
    cs = Math.min(H * (short ? 0.965 : 0.9) / (ROWS + 1.4), (W - safeL * 2) * 0.38 / COLS);
    cs = stones.resize(cs, dpr);
    by = H - safeB - cs * (short ? 0.75 : 1) - (ROWS - TOP) * cs;
    surf = Math.max(10, by - (TOP + 0.5) * cs);
  }
  const snap = (v) => Math.round(v * dpr) / dpr;
  bx = snap((W - COLS * cs) / 2); by = snap(by);
  const bw = COLS * cs, bh = (ROWS - TOP) * cs;
  B = { x: bx, y: by, w: bw, h: bh, cs, land };
  const sky = surf;
  const L = {
    W, H, cs, bx, by, bw, bh, surf, land, floor: by + bh + cs * 0.42,
    moon: land ? { x: W * 0.24, y: sky * 0.5, r: clamp(sky * 0.3, 7, 44) } : { x: W * 0.4, y: sky * 0.45, r: clamp(sky * 0.26, 6, 30) },
    isle: land ? { x: W * 0.77, s: clamp(sky * 0.55, 8, 70) } : { x: W * 0.53, s: clamp(sky * 0.3, 7, 18) },
  };
  // the bubbles beside the well: one for the kept stone, three for the coming ones, and the shell
  if (land) {
    const r = cs * 1.75, lx = bx - cs * 0.9 - r, rx = bx + bw + cs * 0.9 + r, small = cs * 1.25;
    UI = {
      hold: { x: lx, y: by + r + cs * 0.4, r, cell: cs * 0.72 },
      shell: { x: lx, y: by + r * 2 + cs * 2.6 + Math.max(cs * 1.5, 24) * 0, r: Math.max(cs * 1.5, 24) },
      next: [{ x: rx, y: by + r + cs * 0.4, r, cell: cs * 0.72 }, { x: rx, y: by + r * 2 + cs * 1.2 + small, r: small, cell: cs * 0.5 }, { x: rx, y: by + r * 2 + cs * 1.6 + small * 3, r: small, cell: cs * 0.5 }],
      labels: cs > 20,
    };
    UI.shell.y = UI.hold.y + r + cs * 0.9 + UI.shell.r;
  } else {
    const r = cs * 1.02, y = by - cs * 1.12, small = cs * 0.52;
    UI = {
      hold: { x: bx + r, y, r, cell: cs * 0.44 },
      shell: { x: W / 2, y: H - safeB - 31, r: 26 },
      next: [{ x: bx + bw - r, y, r, cell: cs * 0.44 }, { x: bx + bw - r * 2 - small - 1, y: by - cs * 1.66, r: small, cell: cs * 0.22 }, { x: bx + bw - r * 2 - small - 1, y: by - cs * 0.58, r: small, cell: cs * 0.22 }],
      labels: false,
    };
  }
  sea.resize(L, dpr);
  paintWell();
  vis.x = S.piece ? S.piece.x : 0; vis.y = S.piece ? S.piece.y : 0;
}

function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
function spiral(c, cx, cy, r, turns, a0, dir = 1) {
  const n = Math.ceil(turns * 18);
  c.beginPath();
  for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + dir * u * turns * TAU, q = r * (1 - u); if (i) c.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); else c.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
}

// The well: dark water between two carved posts on a stone sill. Painted once per size.
function paintWell() {
  const cs = B.cs, pw = clamp(B.x - 5, 5, cs * 0.55), px = pw + cs * 0.9, pt = cs * 1.7, pb = cs * 0.9;
  const cv = document.createElement('canvas'); cv.width = Math.ceil((B.w + px * 2) * dpr); cv.height = Math.ceil((B.h + pt + pb) * dpr);
  const c = cv.getContext('2d'); c.scale(dpr, dpr); c.translate(px, pt);
  const gr = c.createLinearGradient(0, 0, 0, B.h);
  gr.addColorStop(0, 'rgba(3,7,22,.3)'); gr.addColorStop(0.25, 'rgba(3,7,22,.52)'); gr.addColorStop(1, 'rgba(3,6,18,.66)');
  c.fillStyle = gr; c.fillRect(0, 0, B.w, B.h);
  c.fillStyle = 'rgba(190,235,240,.13)';
  for (let y = 1; y < ROWS - TOP; y++) for (let x = 1; x < COLS; x++) { c.beginPath(); c.arc(x * cs, y * cs, Math.max(0.7, cs * 0.03), 0, TAU); c.fill(); }
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -pw : B.w, pg = c.createLinearGradient(x0, 0, x0 + pw, 0);
    pg.addColorStop(0, side < 0 ? '#2b507c' : '#1c355c'); pg.addColorStop(1, side < 0 ? '#16294a' : '#101f3c');
    rr(c, x0, -cs * 0.3, pw, B.h + cs * 0.5, pw * 0.45); c.fillStyle = pg; c.fill();
    c.strokeStyle = 'rgba(165,228,236,.34)'; c.lineWidth = 1; c.stroke();
    c.strokeStyle = 'rgba(170,236,236,.32)'; c.lineWidth = Math.max(0.8, pw * 0.1);
    for (let y = 0; y < ROWS - TOP; y++) { c.beginPath(); c.arc(x0 + pw / 2, (y + 0.5) * cs, pw * (y % 2 ? 0.14 : 0.22), 0, TAU); c.stroke(); }
    // the post ends in a curl, like a fern
    c.strokeStyle = 'rgba(150,215,230,.75)'; c.lineWidth = Math.max(1.5, pw * 0.3); c.lineCap = 'round';
    const r = Math.max(4, pw * 0.85);
    spiral(c, x0 + pw / 2 + side * r, -cs * 0.3 - r * 0.2, r, 1.5, side < 0 ? 0 : Math.PI, side); c.stroke();
  }
  const sg = c.createLinearGradient(0, B.h, 0, B.h + cs * 0.55);
  sg.addColorStop(0, '#2a4c78'); sg.addColorStop(1, '#122340');
  rr(c, -pw - cs * 0.3, B.h, B.w + pw * 2 + cs * 0.6, cs * 0.55, cs * 0.22); c.fillStyle = sg; c.fill();
  c.strokeStyle = 'rgba(165,228,236,.34)'; c.lineWidth = 1; c.stroke();
  c.strokeStyle = 'rgba(170,236,236,.3)'; c.lineWidth = Math.max(0.8, cs * 0.04);
  c.beginPath(); for (let x = -pw; x <= B.w + pw; x += 3) { const y = B.h + cs * 0.28 + Math.sin(x / cs * Math.PI) * cs * 0.09; if (x > -pw) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
  wellSprite = cv; wellPad = { x: px, y: pt };
}

// ------------------------------------------------------------- hud
function hud() {
  $('score').textContent = fmt(S.score);
  $('sub').textContent = 'Level ' + S.level + ' · ' + S.lines + (S.lines === 1 ? ' row' : ' rows');
  $('best').textContent = said || (best > 0 ? 'Best ' + fmt(best) : '');
  $('best').classList.toggle('say', !!said);
}
function bump() { const e = $('score'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); setTimeout(() => e.classList.remove('bump'), 260); }
function float(text, x, y, color, big) {
  const e = document.createElement('div');
  e.className = 'float' + (big ? ' big' : ''); e.textContent = text; e.style.left = x + 'px'; e.style.top = y + 'px'; if (color) e.style.color = color;
  document.body.append(e); setTimeout(() => e.remove(), 1500);
}
// A few words under the score, in the place of the best score, for a moment.
let noteTimer = 0, said = '';
function note(text, sec = 3.2) {
  said = text; hud();
  clearTimeout(noteTimer); noteTimer = setTimeout(() => { said = ''; hud(); }, sec * 1000);
}
// each way of playing is taught once, a line at a time, as the first stones fall
const TEACH = { touch: ['Drag to slide, tap to turn', 'Flick down to drop', 'Flick up to keep one'], keys: ['Arrows move and turn', 'Space drops', 'C keeps one'] };
let taught = store.get('taught', 0), stonesSeen = 0;
function teach() {
  if (taught >= 3 || stonesSeen++ % 3) return;
  note(TEACH[document.body.classList.contains('keys') ? 'keys' : 'touch'][taught], 5);
  store.set('taught', ++taught);
}
function save() { if (!S.over) store.set('save', R.toJSON(S)); }

// ------------------------------------------------------------- the game
const cellX = (x) => B.x + x * B.cs, cellY = (y) => B.y + (y - TOP) * B.cs;

function resetPiece() {
  fallAcc = 0; lockT = 0; resets = 0; lowest = S.piece ? S.piece.y : -9;
  if (S.piece) { vis.x = S.piece.x; vis.y = S.piece.y; vis.rot = 0; vis.born = t; }
}

function start(fresh) {
  if (fresh || !S || S.over) { S = R.createGame(); R.spawn(S); store.remove('save'); }
  off.fill(0); vel.fill(0); wait.fill(0); flash.fill(-9); timers = []; streaks = []; ripples = [];
  phase = 'play'; soft = false; held.dir = 0; held.left = held.right = 0;
  sea.setLevel(S.level, true);
  resetPiece(); hud();
  for (const id of ['title', 'end', 'rest']) $(id).classList.remove('on');
  $('hud').classList.add('on');
  sound.start(); sound.hush(false);
  stonesSeen = 0; teach();
}

function nextPiece() {
  if (!R.spawn(S)) return gameOver();
  phase = 'play'; resetPiece(); save(); teach();
}

function touched() {
  // a stone that is moved while it rests gets a little longer, but not for ever
  if (lockT > 0 && resets < MAX_RESETS) { lockT = 0; resets++; }
}
function shift(dx) {
  if (phase !== 'play' || !S.piece) return false;
  if (!R.move(S, dx, 0)) return false;
  touched(); sound.move();
  return true;
}
function turn(dir) {
  if (phase !== 'play' || !S.piece) return;
  const before = S.piece.r;
  if (!R.rotate(S, dir)) { sound.no(); return; }
  if (S.piece.r !== before) vis.rot = -dir * Math.PI / 2;
  touched(); sound.turn();
}
function sink() {
  if (phase !== 'play' || !S.piece) return false;
  if (!R.move(S, 0, 1)) return false;
  S.score += 1; fallAcc = 0; hud();
  return true;
}
function drop() {
  if (phase !== 'play' || !S.piece) return;
  const p = S.piece, y0 = p.y, y1 = R.ghostY(S), cells = SHAPES[p.k][p.r];
  if (y1 > y0) {
    // a streak of light down each column the stone fell through
    const cols = new Map();
    for (const [cx, cy] of cells) cols.set(cx, Math.min(cols.has(cx) ? cols.get(cx) : 99, cy));
    for (const [cx, cy] of cols) streaks.push({ x: p.x + cx, y0: y0 + cy, y1: y1 + cy, k: p.k, t: 0 });
  }
  S.score += (y1 - y0) * 2; p.y = y1; vis.y = y1; vis.x = p.x; vis.rot = 0;
  settleDown(true, y1 - y0);
}
function keep() {
  if (phase !== 'play' || !S.piece) return;
  if (!S.canHold) { sound.no(); return; }
  R.hold(S);
  if (S.over) return gameOver();
  sound.held(); resetPiece();
  sea.puff(UI.hold.x, UI.hold.y, 5, UI.hold.r);
}

// the stone comes to rest and becomes part of the well
function settleDown(hard, fell = 0) {
  const res = R.lock(S);
  let sx = 0, sy = 0;
  for (const i of res.cells) { flash[i] = t; sx += i % COLS; sy += (i / COLS) | 0; }
  sx /= res.cells.length; sy /= res.cells.length;
  ripples.push({ x: sx, y: sy, t: 0, k: hard ? 1 : 0.6 }); if (ripples.length > 4) ripples.shift();
  if (hard) { bobV = Math.min(140, 50 + fell * 8); sound.slam(res.k); sea.puff(cellX(sx + 0.5), cellY(sy + 1), 5 + Math.min(8, fell), B.cs * 3); }
  else { bobV = 26; sound.land(res.k); sea.puff(cellX(sx + 0.5), cellY(sy + 1), 3, B.cs * 2.5); }
  hud();
  if (res.rows.length) beginClear(res.rows, false);
  else if (S.over) gameOver();
  else nextPiece();
}

function beginClear(rows, bySong) {
  phase = 'clear'; clearT = 0; clearRows = rows; clearBySong = bySong;
  sound.clear(Math.min(4, rows.length), S.combo + 1);
  for (const y of rows) for (let x = 0; x < COLS; x++) {
    const k = S.board[R.idx(x, y)], d = Math.abs(x - 4.5) * 0.024;
    // every other stone sends a light up; the rest go as bubbles
    if ((x + y) % 2 === 0 || rows.length < 3) sea.mote(cellX(x + 0.5), cellY(y + 0.5), PAL[k].h, d + 0.1);
    else after(d + 0.12, () => sea.puff(cellX(x + 0.5), cellY(y + 0.5), 2, B.cs));
  }
  if (rows.length >= 4) { sea.flare(1); bobV = 90; }
  else sea.flare(0.25 * rows.length);
}

function remap(from, delayFor) {
  const o = new Float32Array(N), v = new Float32Array(N), w = new Float32Array(N), f = new Float32Array(N).fill(-9);
  for (let j = 0; j < N; j++) {
    const i = from[j];
    if (i < 0) continue;
    const rows = ((i / COLS) | 0) - ((j / COLS) | 0);
    o[j] = off[i] + rows; v[j] = vel[i]; f[j] = flash[i];
    w[j] = rows && delayFor ? delayFor(j % COLS, (j / COLS) | 0) : wait[i];
  }
  off = o; vel = v; wait = w; flash = f;
}

function finishClear() {
  const rows = clearRows, n = rows.length, wasFull = S.song >= SONG_FULL;
  const info = R.clear(S, rows, clearBySong);
  remap(info.from);
  const at = $('score').getBoundingClientRect();
  float('+' + fmt(info.gained), at.right + 46, at.top + at.height / 2, n >= 4 ? '#ffe9b0' : '#d6fbf4', n >= 4);
  bump();
  if (info.levelUp) { sea.setLevel(S.level); sea.flare(1); sound.level(); note('Level ' + S.level); }
  if (!wasFull && S.song >= SONG_FULL) {
    sound.ready(); shellPulse = 1;
    if (!toldShell) { note(document.body.classList.contains('keys') ? 'Shell full: press S' : 'Shell full: tap it', 5); toldShell = true; store.set('toldShell', true); }
  }
  if (S.score > best) { best = S.score; store.set('best', best); }
  hud();
  clearRows = [];
  if (S.piece) { phase = 'play'; lockT = 0; save(); } else nextPiece();
}

// the shell is full and the player calls the whale
function sing() {
  if (phase !== 'play') return;
  if (S.song < SONG_FULL) { sound.no(); shellPulse = 0.5; return; }
  phase = 'song';
  sound.whale();
  const arrive = sea.callWhale();
  S.song = 0; shellPulse = 1;
  after(arrive, () => {
    const res = R.settle(S);
    // the song passes over the well from the whale's side: columns nearest it fall first
    remap(res.from, (x, y) => (COLS - 1 - x) * 0.045 + (ROWS - 1 - y) * 0.012);
    for (let x = 0; x < COLS; x += 3) ripples.push({ x: 9 - x, y: ROWS - 4, t: -x * 0.05, k: 1 });
    while (ripples.length > 5) ripples.shift();
    for (let i = 0; i < Math.min(res.moved, 10); i++) sound.settle(i);
    sea.flare(0.8); bobV = 40;
    after(0.95, () => {
      const rows = R.fullRows(S);
      if (S.piece) { vis.x = S.piece.x; vis.y = S.piece.y; }
      if (rows.length) beginClear(rows, true); else { phase = 'play'; lockT = 0; save(); }
    });
  });
}

function gameOver() {
  phase = 'over'; S.over = true; store.remove('save');
  if (S.score > best) { best = S.score; store.set('best', best); }
  sound.over(); sound.hush(true);
  // the stones leave the well from the top down, as lights and bubbles
  const cells = [];
  for (let i = 0; i < N; i++) if (S.board[i]) cells.push(i);
  cells.forEach((i, n) => after(0.5 + n * 0.014, () => {
    const x = i % COLS, y = (i / COLS) | 0, k = S.board[i];
    if (n % 3 === 0) sea.mote(cellX(x + 0.5), cellY(y + 0.5), PAL[k].h); else sea.puff(cellX(x + 0.5), cellY(y + 0.5), 1, B.cs * 0.5);
    S.board[i] = 0; S.link[i] = 0;
    // neighbours stand alone once a stone beside them has gone
    if (x > 0) S.link[i - 1] &= ~2; if (x < COLS - 1) S.link[i + 1] &= ~8; if (y < ROWS - 1) S.link[i + COLS] &= ~1; if (y > 0) S.link[i - COLS] &= ~4;
  }));
  after(1.4 + cells.length * 0.014, () => {
    $('endText').textContent = fmt(S.score);
    $('endBest').textContent = S.score >= best && S.score > 0 ? 'Your best' : 'Best ' + fmt(best);
    $('end').classList.add('on');
    store.set('stars', sea.starCount);
  });
  hud();
}

function pause(on) {
  if (on && (phase === 'play' || phase === 'clear' || phase === 'song')) { pause.was = phase; phase = 'pause'; $('rest').classList.add('on'); sound.hush(true); held.dir = 0; held.left = held.right = 0; soft = false; save(); store.set('stars', sea.starCount); }
  else if (!on && phase === 'pause') { phase = pause.was; $('rest').classList.remove('on'); sound.hush(false); sound.start(); }
}

// ------------------------------------------------------------- frame
function update(dt) {
  // the art clock always runs; the game clock stops for a rest
  t += dt;
  sea.update(dt, t);
  shellSpin += dt * (S.song >= SONG_FULL ? 1.4 : 0.15);
  shellPulse = Math.max(0, shellPulse - dt * 1.6);
  bobV += (-bob * 420 - bobV * 22) * dt; bob += bobV * dt;
  for (let i = streaks.length - 1; i >= 0; i--) if ((streaks[i].t += dt) > 0.34) streaks.splice(i, 1);
  for (let i = ripples.length - 1; i >= 0; i--) if ((ripples[i].t += dt) > 1.5) ripples.splice(i, 1);
  for (let i = 0; i < N; i++) {
    if (off[i] === 0) continue;
    if (wait[i] > 0) { wait[i] -= dt; continue; }
    vel[i] += 75 * dt; off[i] += vel[i] * dt;
    if (off[i] >= 0) { if (vel[i] > 7) { off[i] = -0.0001; vel[i] = -vel[i] * 0.2; } else { off[i] = 0; vel[i] = 0; } }
  }
  if (S.piece) {
    vis.x += (S.piece.x - vis.x) * Math.min(1, dt * 30); vis.y += (S.piece.y - vis.y) * Math.min(1, dt * 26);
    vis.rot *= Math.exp(-dt * 24);
  }
  if (phase === 'pause' || phase === 'title') return;
  now += dt;
  for (let i = 0; i < timers.length; i++) if (timers[i].at <= now) { const fn = timers[i].fn; timers.splice(i--, 1); fn(); }
  if (phase === 'play' && S.piece) {
    if (held.dir) {
      held.next -= dt;
      while (held.next <= 0 && held.dir) { if (!shift(held.dir)) { held.next = ARR; break; } held.next += ARR; }
    }
    const step = soft ? Math.min(SOFT, R.gravity(S.level)) : R.gravity(S.level);
    fallAcc += dt;
    while (fallAcc >= step && phase === 'play') {
      fallAcc -= step;
      if (!R.move(S, 0, 1)) { fallAcc = 0; break; }
      if (soft) { S.score += 1; hud(); }
    }
    if (S.piece.y > lowest) { lowest = S.piece.y; resets = 0; lockT = 0; }
    if (R.grounded(S)) { lockT += dt; if (lockT >= LOCK) settleDown(false); } else lockT = 0;
  } else if (phase === 'clear') {
    clearT += dt;
    if (clearT >= CLEAR_T) finishClear();
  }
}

function drawGhost(p, gy) {
  const cs = B.cs, cells = SHAPES[p.k][p.r], masks = MASKS[p.k][p.r], pad = cs * 0.1;
  g.fillStyle = glowColor(p.k, 0.07); g.strokeStyle = glowColor(p.k, 0.5); g.lineWidth = Math.max(1, cs * 0.05); g.lineCap = 'round';
  g.setLineDash([cs * 0.1, cs * 0.16]);
  g.beginPath();
  cells.forEach(([cx, cy], i) => {
    const x = cellX(p.x + cx), y = cellY(gy + cy), m = masks[i];
    const l = x + (m & 8 ? 0 : pad), r = x + cs - (m & 2 ? 0 : pad), tp = y + (m & 1 ? 0 : pad), b = y + cs - (m & 4 ? 0 : pad);
    g.fillRect(l, tp, r - l, b - tp);
    if (!(m & 1)) { g.moveTo(l, tp); g.lineTo(r, tp); }
    if (!(m & 2)) { g.moveTo(r, tp); g.lineTo(r, b); }
    if (!(m & 4)) { g.moveTo(r, b); g.lineTo(l, b); }
    if (!(m & 8)) { g.moveTo(l, b); g.lineTo(l, tp); }
  });
  g.stroke(); g.setLineDash([]);
}

function drawBubble(u, k, label, dim, ph) {
  const y = u.y + Math.sin(t * 0.9 + ph) * u.r * 0.05, gr = g.createRadialGradient(u.x - u.r * 0.3, y - u.r * 0.35, u.r * 0.1, u.x, y, u.r);
  gr.addColorStop(0, 'rgba(190,240,245,.13)'); gr.addColorStop(0.7, 'rgba(120,200,220,.05)'); gr.addColorStop(1, 'rgba(160,230,240,.16)');
  g.fillStyle = gr; g.beginPath(); g.arc(u.x, y, u.r, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(200,242,246,.5)'; g.lineWidth = 1.2; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(1, u.r * 0.05); g.lineCap = 'round';
  g.beginPath(); g.arc(u.x, y, u.r * 0.78, Math.PI * 1.12, Math.PI * 1.4); g.stroke();
  if (k) { g.globalAlpha = dim ? 0.4 : 1; stones.mini(g, k, u.x, y, u.cell); g.globalAlpha = 1; }
  if (label && UI.labels) { g.fillStyle = 'rgba(220,240,245,.62)'; g.font = `500 ${Math.round(B.cs * 0.62)}px Caveat, cursive`; g.textAlign = 'center'; g.fillText(label, u.x, u.y - u.r - B.cs * 0.22); }
}

// the shell: a spiral of ten chambers that light up one by one
function drawShell() {
  const u = UI.shell, full = S.song >= SONG_FULL, pulse = full ? 0.5 + 0.5 * Math.sin(t * 4) : 0, r = u.r * (1 + shellPulse * 0.12 + pulse * 0.04);
  g.fillStyle = 'rgba(6,14,32,.5)'; g.beginPath(); g.arc(u.x, u.y, r, 0, TAU); g.fill();
  g.strokeStyle = full ? `rgba(255,232,170,${0.7 + pulse * 0.3})` : 'rgba(200,242,246,.45)'; g.lineWidth = full ? 2 : 1.2; g.stroke();
  if (full) {
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(u.x, u.y, r * 0.2, u.x, u.y, r * 1.9);
    gr.addColorStop(0, `rgba(255,220,140,${0.3 + pulse * 0.2})`); gr.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(u.x, u.y, r * 1.9, 0, TAU); g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  g.strokeStyle = full ? 'rgba(255,240,200,.75)' : 'rgba(180,230,236,.4)'; g.lineWidth = Math.max(1, r * 0.06); g.lineCap = 'round';
  const a0 = full ? shellSpin : 0.6;
  g.beginPath();
  for (let i = 0; i <= 60; i++) { const s = i / 60, a = a0 + s * TAU * 1.75, q = r * (0.82 - s * 0.7); if (i) g.lineTo(u.x + Math.cos(a) * q, u.y + Math.sin(a) * q); else g.moveTo(u.x + Math.cos(a) * q, u.y + Math.sin(a) * q); }
  g.stroke();
  for (let i = 0; i < SONG_FULL; i++) {
    const s = (i + 0.5) / SONG_FULL, a = a0 + s * TAU * 1.75, q = r * (0.82 - s * 0.7), x = u.x + Math.cos(a) * q, y = u.y + Math.sin(a) * q, lit = i < S.song, br = r * (0.105 - s * 0.045);
    if (lit) {
      g.globalCompositeOperation = 'lighter'; g.fillStyle = full ? 'rgba(255,214,130,.4)' : 'rgba(140,240,225,.35)';
      g.beginPath(); g.arc(x, y, br * 2.4, 0, TAU); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    g.fillStyle = lit ? (full ? '#fff0c4' : '#bff8ee') : 'rgba(30,54,84,.95)';
    g.beginPath(); g.arc(x, y, br, 0, TAU); g.fill();
    if (!lit) { g.strokeStyle = 'rgba(180,230,236,.35)'; g.lineWidth = 0.8; g.stroke(); }
  }
  if (UI.labels) { g.fillStyle = full ? 'rgba(255,236,180,.9)' : 'rgba(220,240,245,.55)'; g.font = `500 ${Math.round(B.cs * 0.62)}px Caveat, cursive`; g.textAlign = 'center'; g.fillText(full ? 'sing' : 'shell', u.x, u.y + u.r + B.cs * 0.7); }
}

function draw() {
  const cs = B.cs;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  sea.drawBack(g, t);

  g.save(); g.translate(0, bob);
  g.drawImage(wellSprite, B.x - wellPad.x, B.y - wellPad.y, wellSprite.width / dpr, wellSprite.height / dpr);
  const showPiece = S.piece && phase !== 'title' && phase !== 'over';
  if (showPiece && phase !== 'song') { const gy = R.ghostY(S); if (gy > S.piece.y) drawGhost(S.piece, gy); }

  // falling streaks, under the stones
  for (const s of streaks) {
    const u = s.t / 0.34, x = cellX(s.x), y0 = cellY(s.y0), y1 = cellY(s.y1), gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, glowColor(s.k, 0)); gr.addColorStop(1, glowColor(s.k, 0.4 * (1 - u)));
    g.fillStyle = gr; g.fillRect(x + cs * 0.12 + u * cs * 0.2, y0, cs * (0.76 - u * 0.4), y1 - y0);
  }

  const clearing = phase === 'clear' ? new Set(clearRows) : null;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x, k = S.board[i];
    if (!k) continue;
    const px = cellX(x), py = cellY(y + off[i]);
    if (clearing && clearing.has(y)) {
      const u = clamp((clearT - Math.abs(x - 4.5) * 0.024) / 0.27, 0, 1), sc = (1 + Math.sin(u * Math.PI) * 0.22) * (1 - u * u);
      if (sc <= 0.02) continue;
      g.globalAlpha = 1 - u * u * 0.6;
      stones.draw(g, k, 0, px + cs * (1 - sc) / 2, py + cs * (1 - sc) / 2, sc);
      g.globalAlpha = 1;
    } else stones.draw(g, k, S.link[i], px, py);
  }
  if (showPiece) {
    const p = S.piece, n = BOX[p.k], cells = SHAPES[p.k][p.r], masks = MASKS[p.k][p.r], born = clamp((t - vis.born) / 0.18, 0, 1), sc = 0.7 + 0.3 * ease(born);
    g.save(); g.translate(cellX(vis.x) + n * cs / 2, cellY(vis.y) + n * cs / 2); g.rotate(vis.rot); g.scale(sc, sc); g.translate(-n * cs / 2, -n * cs / 2);
    g.globalAlpha = born;
    cells.forEach(([cx, cy], i) => stones.draw(g, p.k, masks[i], cx * cs, cy * cs));
    // its signs burn brighter the closer it is to setting
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = born * clamp(0.42 + 0.12 * Math.sin(t * 3) + (lockT / LOCK) * 0.5, 0, 1);
    cells.forEach(([cx, cy], i) => stones.glow(g, p.k, masks[i], cx * cs, cy * cs));
    g.restore();
  }

  // light in the set stones: a slow shimmer, a ring from every landing, a flare as rows go
  g.globalCompositeOperation = 'lighter';
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x, k = S.board[i];
    if (!k) continue;
    let a = Math.max(0, Math.sin(t * 0.9 + x * 0.55 + y * 0.4) - 0.55) * 0.5;
    const fl = t - flash[i];
    if (fl < 0.5) a += (1 - fl / 0.5) * 0.9;
    for (const r of ripples) {
      if (r.t < 0) continue;
      const d = Math.hypot(x - r.x, y - r.y), w = 1 - Math.abs(d - r.t * 16) / 2.4;
      if (w > 0) a += w * r.k * Math.max(0, 1 - r.t / 1.3) * 0.85;
    }
    if (clearing && clearing.has(y)) a += 1 - clamp((clearT - Math.abs(x - 4.5) * 0.024) / 0.3, 0, 1);
    if (off[i] < -0.05) a += 0.3;
    if (a < 0.03) continue;
    g.globalAlpha = Math.min(1, a);
    stones.glow(g, k, clearing && clearing.has(y) ? 0 : S.link[i], cellX(x), cellY(y + off[i]));
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.restore();

  sea.drawFront(g, t);
  if (phase !== 'title') {
    drawBubble(UI.hold, S.hold, 'kept', !S.canHold, 0);
    UI.next.forEach((u, i) => drawBubble(u, S.queue[i], i ? '' : 'next', false, 1 + i * 1.7));
    drawShell();
  }
}

function frame(ms) {
  const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms;
  update(dt); draw();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------- input
const usesKeys = (on) => document.body.classList.toggle('keys', on);
usesKeys(!matchMedia('(pointer: coarse)').matches);

addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key !== 'Control' || e.metaKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  usesKeys(true);
  if (phase === 'title' || phase === 'over') {
    if ((k === 'Enter' || k === ' ') && !e.repeat) {
      if (phase === 'title') { e.preventDefault(); start(false); } else if ($('end').classList.contains('on')) { e.preventDefault(); start(true); }
    }
    return;
  }
  if (k === 'p' || k === 'Escape') { if (!e.repeat) { if (panel.open) panel.close(); else pause(phase !== 'pause'); } e.preventDefault(); return; }
  if (k === 'm') { if (!e.repeat) panel.toggleAll(); return; }
  if (phase === 'pause') { if ((k === 'Enter' || k === ' ') && !e.repeat) { e.preventDefault(); pause(false); } return; }
  let used = true;
  if (k === 'ArrowLeft' || k === 'a') { if (!e.repeat) { held.left = 1; held.dir = -1; held.next = DAS; shift(-1); } }
  else if (k === 'ArrowRight' || k === 'd') { if (!e.repeat) { held.right = 1; held.dir = 1; held.next = DAS; shift(1); } }
  else if (k === 'ArrowDown') soft = true;
  else if (k === 'ArrowUp' || k === 'x' || k === 'w') { if (!e.repeat) turn(1); }
  else if (k === 'z' || k === 'Control') { if (!e.repeat) turn(-1); }
  else if (k === ' ') { if (!e.repeat) drop(); }
  else if (k === 'c' || k === 'Shift') { if (!e.repeat) keep(); }
  else if (k === 's' || k === 'Enter') { if (!e.repeat) sing(); }
  else used = false;
  if (used) e.preventDefault();
});
addEventListener('keyup', (e) => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'ArrowLeft' || k === 'a') { held.left = 0; held.dir = held.right ? 1 : 0; held.next = DAS; }
  else if (k === 'ArrowRight' || k === 'd') { held.right = 0; held.dir = held.left ? -1 : 0; held.next = DAS; }
  else if (k === 'ArrowDown') soft = false;
});

// Touch and mouse. A drag sideways slides the stone a cell at a time, a drag
// down sinks it, a quick flick down drops it, a flick up keeps it, a tap turns it.
let drag = null;
const inCircle = (u, x, y, grow = 1.15) => Math.hypot(x - u.x, y - u.y) < Math.max(u.r * grow, 24);
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse') usesKeys(false);
  sound.start();
  if (phase !== 'play' || drag) return;
  const x = e.clientX, y = e.clientY;
  if (inCircle(UI.shell, x, y)) { sing(); return; }
  if (inCircle(UI.hold, x, y)) { keep(); return; }
  drag = { id: e.pointerId, x0: x, y0: y, x, y, t0: performance.now(), axis: '', cols: 0, rows: 0, moved: false, trail: [[performance.now(), y]] };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.x = e.clientX; drag.y = e.clientY;
  const dx = drag.x - drag.x0, dy = drag.y - drag.y0, stepX = Math.max(20, B.cs * 0.82), stepY = Math.max(18, B.cs * 0.8);
  drag.trail.push([performance.now(), drag.y]); if (drag.trail.length > 6) drag.trail.shift();
  if (!drag.axis && Math.hypot(dx, dy) > 12) drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  if (phase !== 'play') return;
  if (drag.axis === 'x') {
    const want = Math.round(dx / stepX);
    while (drag.cols !== want) { const d = want > drag.cols ? 1 : -1; drag.cols += d; if (shift(d)) drag.moved = true; }
  } else if (drag.axis === 'y' && dy > 0 && performance.now() - drag.t0 > 140) {
    const want = Math.floor(dy / stepY);
    while (drag.rows < want) { drag.rows++; if (sink()) drag.moved = true; }
  }
});
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (cancelled || phase !== 'play') return;
  const dx = d.x - d.x0, dy = d.y - d.y0, ms = performance.now() - d.t0;
  // speed over the last few moves, in pixels a millisecond
  const a = d.trail[0], b = d.trail[d.trail.length - 1], vy = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  if (!d.axis) { if (ms < 400) turn(d.x0 < W * 0.3 && B.land ? -1 : 1); return; }
  if (d.axis === 'y') {
    if (dy > 36 && (vy > 0.9 || ms < 240)) drop();
    else if (dy < -36 && (vy < -0.5 || ms < 300)) keep();
  }
}
canvas.addEventListener('pointerup', (e) => endDrag(e, false));
canvas.addEventListener('pointercancel', (e) => endDrag(e, true));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

$('begin').onclick = () => start(false);
$('fresh').onclick = () => start(true);
$('replay').onclick = () => start(true);
$('resume').onclick = () => pause(false);
$('again').onclick = () => { $('rest').classList.remove('on'); start(true); };
$('pause').onclick = () => pause(phase !== 'pause');
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
addEventListener('blur', () => { held.dir = 0; held.left = held.right = 0; soft = false; });
addEventListener('pagehide', () => { if (phase !== 'title' && phase !== 'over') { save(); store.set('stars', sea.starCount); } });

let resizeTimer = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 80); });

// ------------------------------------------------------------- start
const saved = R.fromJSON(store.get('save', null));
if (saved) { S = saved; $('begin').textContent = 'Carry on'; $('fresh').hidden = false; } else R.spawn(S);
layout();
sea.restoreStars(store.get('stars', 0));
sea.setLevel(S.level, true);
hud();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(layout, 50));
requestAnimationFrame(frame);

if (new URLSearchParams(location.search).has('debug')) {
  window.__dbg = {
    get state() { return S; }, get phase() { return phase; }, R, sea, start, sing, drop, shift, turn, keep, pause,
    // rows of rubble with one gap each, to try clears and the song
    fill(rows = 6, gaps = 1) {
      for (let y = ROWS - rows; y < ROWS; y++) { const gap = new Set(); while (gap.size < gaps) gap.add((Math.random() * COLS) | 0); for (let x = 0; x < COLS; x++) { S.board[R.idx(x, y)] = gap.has(x) ? 0 : 1 + ((Math.random() * 7) | 0); S.link[R.idx(x, y)] = 0; } }
    },
    shell() { S.song = SONG_FULL; },
    level(n) { S.lines = (n - 1) * 10; S.level = n; sea.setLevel(n); hud(); },
    over() { gameOver(); },
    // runs the game forward by hand, for looking at a moment of it
    step(sec = 0) { for (let i = 0; i < Math.round(sec * 60); i++) update(1 / 60); draw(); },
  };
}
