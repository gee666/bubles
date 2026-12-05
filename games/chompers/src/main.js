// Chompers: a crocodile runs along the Nile, the way the little dinosaur runs
// in Chrome when the internet is down, but with three floors to use. It can
// stay on the bank, hop up onto stone ledges, or drop into a pool and swim
// under whatever floats on top. Tourists have lost their false teeth all along
// the river, and the croc picks them up. A plover rides on its head, as the
// old stories say, and flies off when it dives.
//
// Tap the right half (or Space, Up) to jump; hold it longer to jump higher.
// Hold the left half (or Down) to dive, to drop off a ledge, or to lie flat.
//
// world.js has the rules and the layout, draw.js the picture, audio.js the
// sound. Add ?debug to the URL for helpers on window.__dbg.
import { createWorld, SURF } from './world.js?v=76c5cfbe';
import { createPainter } from './draw.js?v=76c5cfbe';
import { createSound } from './audio.js?v=76c5cfbe';
import { DAY_SECONDS } from './palette.js?v=76c5cfbe';
import { gameStorage } from '../../../shared/storage.js?v=76c5cfbe';
import { soundPanel } from '../../../shared/sound-panel.js?v=76c5cfbe';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n).toLocaleString('en-US');
const store = gameStorage('chompers');
const sound = createSound();
const view = $('view');
const painter = createPainter(view);
const DEBUG = new URLSearchParams(location.search).has('debug');

let phase = 'title'; // title, play, dying, over, paused
let clock = 0, dayOffset = 0.06, last = 0, acc = 0, deadFor = 0, best = store.get('best', 0);
let touchUsed = matchMedia('(pointer: coarse)').matches, hintA = touchUsed ? 1 : 0;
const taught = store.get('taught', {});
let size = null;

const world = createWorld({
  jump(from) { sound.jump(from); },
  land(kind) { sound.land(kind); if (kind === 'ground' || kind === 'stone') dust(); },
  bonk() { sound.bonk(); },
  splash(x, k) { sound.splash(k); for (let i = 0; i < 6 + k * 8; i++) fx({ x: x + (Math.random() - 0.5) * 16, y: SURF - 1, vx: (Math.random() - 0.5) * 50, vy: -40 - Math.random() * 70 * k, g: 300, life: 0.6, col: 'water' }); },
  dive() { sound.dive(); bubbles(5); },
  surface() { sound.surface(); },
  kick() { sound.kick(); bubbles(3); },
  climb() { sound.climb(); },
  teeth(kind, x, y) {
    sound.teeth(kind === 'gold');
    const el = $('teeth'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; fx({ x, y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40 - 20, g: 60, life: 0.45, col: kind === 'gold' ? 'gold' : 'bone' }); }
  },
  shades() { sound.shades(); teach('shades', 'Shades take one bite'); },
  shadesLost(x, y) { sound.shadesLost(); fx({ kind: 'shades', x, y, vx: -30, vy: -90, g: 300, life: 1, flip: true }); },
  hit() { sound.hit(); },
});

function fx(f) { f.max = f.life; world.fx.push(f); }
function dust() { const x = world.cam + world.croc.cx + 8; for (let i = 0; i < 5; i++) fx({ x: x + Math.random() * 14, y: world.croc.y - 1, vx: -20 - Math.random() * 30, vy: -10 - Math.random() * 15, g: 40, life: 0.4, col: 'dust' }); }
function bubbles(n) { const c = world.croc, x = world.cam + c.cx + 29; for (let i = 0; i < n; i++) fx({ kind: 'bubble', x: x + Math.random() * 3, y: c.y - 5 + Math.random() * 3, vx: -10 + Math.random() * 10, vy: -25 - Math.random() * 25, g: -10, life: 0.9, col: 'water', bubble: true }); }

// ------------------------------------------------------------- layout
function layout() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  size = painter.resize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr));
  world.croc.cx = size.CX;
}

// ------------------------------------------------------------- input
const held = { left: new Set(), right: new Set(), keyUp: false, keyDown: false };
function syncInput() {
  const up = held.right.size > 0 || held.keyUp, down = held.left.size > 0 || held.keyDown;
  if (down && !world.input.down) world.input.downPressed = true;
  world.input.jumpHeld = up; world.input.down = down;
}
function press(up) { if (up && phase === 'play') world.input.jump = true; }

view.addEventListener('pointerdown', (e) => {
  if (phase !== 'play') return;
  e.preventDefault();
  if (e.pointerType === 'touch' || e.pointerType === 'pen') touchUsed = true;
  const right = e.clientX > innerWidth / 2;
  (right ? held.right : held.left).add(e.pointerId);
  press(right); syncInput();
  try { view.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
});
const lift = (e) => { held.left.delete(e.pointerId); held.right.delete(e.pointerId); syncInput(); };
view.addEventListener('pointerup', lift);
view.addEventListener('pointercancel', lift);
view.addEventListener('contextmenu', (e) => e.preventDefault());

const UP = new Set(['ArrowUp', 'Space', 'KeyW']), DOWN = new Set(['ArrowDown', 'KeyS']);
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (UP.has(e.code) || DOWN.has(e.code)) e.preventDefault();
  if (phase === 'title' && (e.code === 'Space' || e.code === 'Enter')) { begin(); return; }
  if (phase === 'over' && (e.code === 'Space' || e.code === 'Enter') && deadFor > 1.4) { begin(); return; }
  if (phase === 'paused' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyP' || e.code === 'Escape')) { resume(); return; }
  if (phase === 'play' && (e.code === 'KeyP' || e.code === 'Escape')) { pause(); return; }
  if (e.code === 'KeyM') { panel.toggleAll(); return; }
  if (UP.has(e.code)) { if (!e.repeat) press(true); held.keyUp = true; touchUsed = false; }
  if (DOWN.has(e.code)) { held.keyDown = true; touchUsed = false; }
  syncInput();
});
addEventListener('keyup', (e) => {
  if (UP.has(e.code)) held.keyUp = false;
  if (DOWN.has(e.code)) held.keyDown = false;
  syncInput();
});
function clearHeld() { held.left.clear(); held.right.clear(); held.keyUp = held.keyDown = false; syncInput(); }

// ------------------------------------------------------------- notes
let noteTimer = 0;
function note(text, sec = 2.4) {
  const n = $('note'); n.textContent = text; n.classList.add('on');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('on'), sec * 1000);
}
// a rule is taught once, the first time it matters
function teach(key, text) {
  if (taught[key]) return;
  taught[key] = true; store.set('taught', taught); note(text);
}
function lessons() {
  const c = world.croc, x = world.cam + c.cx;
  if (!taught.jump) {
    const near = world.obs.find((o) => o.x > x + 20 && o.x < x + 20 + world.speed * 1.3 && o.kind === 'jar');
    if (near) teach('jump', touchUsed ? 'Tap the right side to jump' : 'Space to jump');
  }
  if (!taught.duck && world.obs.some((o) => o.low && o.x > x + 20 && o.x < x + 30 + world.speed * 1.2)) teach('duck', touchUsed ? 'Hold the left side to duck' : 'Hold Down to duck');
  if (!taught.dive && c.mode === 'water') teach('dive', touchUsed ? 'Hold the left side to dive' : 'Hold Down to dive');
  if (!taught.ledge && c.mode === 'ledge' && c.plat && c.plat.kind === 'stone') teach('ledge', touchUsed ? 'Left side drops you down' : 'Down drops you off');
}

// ------------------------------------------------------------- flow
function title() {
  world.reset(); world.croc.cx = size ? size.CX : 20; world.idle = true; phase = 'title';
}
function begin() {
  sound.start(); sound.start_();
  world.reset(); world.croc.cx = size.CX; world.idle = false;
  clearHeld();
  phase = 'play'; deadFor = 0;
  $('title').classList.remove('on'); $('end').classList.remove('on'); $('paused').classList.remove('on');
  $('hud').classList.add('on'); $('pause').hidden = false;
  hintA = touchUsed ? 1 : 0;
  hud();
}
function pause() {
  if (phase !== 'play') return;
  phase = 'paused'; clearHeld();
  $('paused').classList.add('on');
}
function resume() {
  if (phase !== 'paused') return;
  $('paused').classList.remove('on');
  phase = 'play'; last = performance.now();
}
function finish() {
  phase = 'over';
  const s = score();
  const isBest = s > best;
  if (isBest) { best = s; store.set('best', best); }
  store.set('teethEver', store.get('teethEver', 0) + world.teeth);
  $('endTitle').textContent = isBest && s > 0 ? 'New best!' : 'Snap!';
  $('endScore').textContent = fmt(s);
  $('endBest').textContent = isBest ? '' : 'Best ' + fmt(best);
  $('end').classList.add('on'); $('pause').hidden = true;
  setTimeout(() => { if (phase === 'over') $('replay').focus({ preventScroll: true }); }, 400);
}
const score = () => Math.floor(world.dist / 10) + world.teeth * 10;
let shown = -1, shownT = -1;
function hud() {
  const s = score();
  if (s !== shown) { $('score').textContent = fmt(s); shown = s; }
  if (world.teeth !== shownT) { $('teethN').textContent = world.teeth; shownT = world.teeth; }
}

$('begin').onclick = begin;
$('replay').onclick = begin;
$('resume').onclick = resume;
$('pause').onclick = (e) => { e.stopPropagation(); if (phase === 'paused') resume(); else pause(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

const panel = soundPanel({
  store, button: $('snd'),
  onChange({ music, fx: level }, which, done) {
    if (which) sound.start();
    sound.setLevels(music, level);
    if (which === 'fx' && done) sound.teeth(false);
  },
});

// ------------------------------------------------------------- the loop
function stepFx(dt) {
  for (const f of world.fx) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g || 0) * dt; f.life -= dt; }
  world.fx = world.fx.filter((f) => f.life > 0 && !(f.bubble && f.y < SURF + 1));
}

let zT = 0, bubT = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (ms - last) / 1000)); last = ms;
  if (frame.held) return;
  if (phase !== 'paused') clock += dt;
  if (phase === 'play' || phase === 'dying' || phase === 'over') {
    acc += dt;
    const h = 1 / 120;
    while (acc >= h) {
      acc -= h;
      world.step(h);
      if (world.over && phase === 'play') { phase = 'dying'; deadFor = 0; clearHeld(); }
    }
    if (phase === 'play') { lessons(); hud(); }
    if (phase === 'dying' || phase === 'over') { deadFor += dt; if (phase === 'dying' && deadFor > 1.1) finish(); }
    // bubbles trail from a croc under water
    if (world.croc.under && (bubT -= dt) < 0) { bubT = 0.25 + Math.random() * 0.4; bubbles(1); }
  }
  if (phase === 'title') {
    // the croc dozes; the z's float up
    if ((zT -= dt) < 0) { zT = 1.1; fx({ kind: 'z', x: world.cam + world.croc.cx + 24, y: -6, vx: 6, vy: -9, g: 0, life: 2.4, col: 'bone' }); }
  }
  if (phase !== 'paused') stepFx(dt);
  // the thumb hints fade once the player knows them
  if (phase === 'play' && touchUsed) hintA = Math.max(0.35, hintA - dt * 0.02);
  const p = dayOffset + clock / DAY_SECONDS;
  painter.render(world, { t: clock, dt: phase === 'paused' ? 0 : dt, p, hint: phase === 'play' && touchUsed ? { a: hintA, up: held.right.size > 0, down: held.left.size > 0 } : null });
}

let resizeTimer = 0;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layout, 100); });

layout();
title();
requestAnimationFrame((ms) => { last = ms; requestAnimationFrame(frame); });

if (DEBUG) {
  window.__dbg = {
    world, painter,
    hour(p) { dayOffset = p - clock / DAY_SECONDS; },
    god(on = true) { world.croc.shades = on; const s = world.step; if (on && !s.god) { world.step = (dt) => { world.croc.hurtT = 1; s(dt); }; world.step.god = true; } },
    hold(v = true) { frame.held = v; },
    get phase() { return phase; },
    begin, pause, resume, title,
    // a hidden tab gets no frames; these run them by hand
    run(sec, input = {}) { Object.assign(world.input, input); for (let i = 0; i < sec * 120; i++) { world.step(1 / 120); stepFx(1 / 120); clock += 1 / 120; } },
    draw() { painter.render(world, { t: clock, dt: 1 / 60, p: dayOffset + clock / DAY_SECONDS, hint: touchUsed ? { a: 1, up: false, down: false } : null }); },
    shot(x = 0, y = 0, w = 0, h = 0, z = 4) {
      const lo = painter.lo; w = w || lo.width; h = h || lo.height;
      const c = document.createElement('canvas'); c.width = w * z; c.height = h * z;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(lo, x, y, w, h, 0, 0, w * z, h * z);
      return c.toDataURL();
    },
  };
}
