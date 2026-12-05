// Sundunk: tap to hop a basketball into the open hoop before the sun goes down.
//
// The play is the old one-button basketball game. A tap throws the ball up and
// a little towards the hoop, and the hoops take turns, left and right. What is
// different here is the clock: there is no bar. The sun sets at the end of the
// street while you play and every basket pushes it back up. When it is gone
// the game is over, the city lights come on and paper lanterns rise.
//
//   game.js    the rules: ball, hoops, the cloth net, score and sun
//   sky.js     the sky, sun and far city, one fragment shader
//   scene.js   the roof, poles, hoops, bulbs, birds and ball on a 2D canvas
//   audio.js   the tape loop and the game sounds
//
// Add ?debug to the URL for helpers on window.__dbg.

import { gameStorage } from '../../../shared/storage.js?v=74239b63';
import { soundPanel } from '../../../shared/sound-panel.js?v=74239b63';
import { Game, R } from './game.js?v=74239b63';
import { makeSky } from './sky.js?v=74239b63';
import { drawScene, palette, wirePoint } from './scene.js?v=74239b63';
import { Sound } from './audio.js?v=74239b63';

const $ = (id) => document.getElementById(id);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (a, b) => a + Math.random() * (b - a);

const store = gameStorage('sundunk');
const game = new Game();
game.best = store.get('best', 0);
const sound = new Sound();
const sky = makeSky($('sky'));
const cv = $('fx'), ctx = cv.getContext('2d');
if (!sky.ok) document.body.classList.add('nogl');

const panel = soundPanel({
  store, button: $('snd'),
  onChange({ music, fx }, which, done) {
    sound.setLevels(music, fx);
    if (which === 'fx' && done) sound.chime(4, 0.1);
  },
});

const v = { W: 0, H: 0, S: 1, x0: 0, VW: 10, VH: 20, gy: 18, left: 0, right: 10, wireY: 2, sag: 0.9, dpr: 1 };
const fx = { trail: [], parts: [], pops: [], birds: [], far: [], flash: 0, hot: 0, wave: { t: -9, side: 1 }, sun: { x: 5, y: 5, r: 1.3 } };
let day = 0.66, time = 0, last = 0, shownScore = -1, shownBest = -1, tickIn = 0, dayIn = 0, overAt = 0;

// ------------------------------------------------------------------ layout
function resize() {
  const W = innerWidth, H = innerHeight;
  if (!W || !H) return;
  const S = Math.min(W / 10, H / 11.5);
  const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sab')) || 0;
  v.W = W; v.H = H; v.S = S; v.dpr = Math.min(devicePixelRatio || 1, 2);
  v.VW = Math.min(W / S, 15); v.VH = H / S; v.x0 = (W - v.VW * S) / 2;
  v.gy = v.VH - clamp(v.VH * 0.1, 1.3, 2.1) - safe / S;
  v.left = -v.x0 / S; v.right = v.VW + v.x0 / S;
  v.wireY = clamp(v.VH * 0.11, 1.7, 2.6);
  cv.width = Math.round(W * v.dpr); cv.height = Math.round(H * v.dpr);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  sky.resize(W, H, devicePixelRatio || 1);
  game.layout(v.VW, v.gy);
  document.body.classList.toggle('wide', W > H);
}

// ----------------------------------------------------------------- effects
function spark(x, y, vx, vy, life, r, col, kind = 'spark') {
  if (fx.parts.length > 260) fx.parts.shift();
  fx.parts.push({ x, y, vx, vy, life, max: life, r, col, kind });
}
function pop(text, x, y, size = 0.95, col = '#fff3dc') { fx.pops.push({ text, x, y, size, col, life: 1.1, max: 1.1 }); }

let noteTimer = 0;
function note(text, ms = 2400) {
  const n = $('note'); n.textContent = text; n.classList.add('show');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('show'), ms);
}

function handle(e) {
  const P = palette(day);
  switch (e.type) {
    case 'tap':
      sound.tap();
      for (let i = 0; i < 4; i++) spark(e.x + rnd(-0.3, 0.3), e.y + R * 0.8, rnd(-1.2, 1.2), rnd(1, 3), 0.35, 0.09, [255, 255, 255], 'dust');
      break;
    case 'bounce':
      sound.bounce(e.v);
      for (let i = 0, n = 3 + e.v * 0.4; i < n; i++) spark(e.x + rnd(-0.3, 0.3), v.gy, rnd(-3, 3), rnd(-1.4, -0.2), 0.5, 0.12, P.roof.map((x) => x + 60), 'dust');
      break;
    case 'wrap':
      // gone behind one pole, out from behind the other
      sound.wrap();
      for (const x of [0.12, v.VW - 0.12]) for (let i = 0; i < 6; i++) spark(x, e.y + rnd(-0.4, 0.4), (x < 1 ? 1 : -1) * rnd(0.5, 3) * (e.side > 0 === x < 1 ? 1 : 0.3), rnd(-1.5, 1.5), 0.45, 0.06, P.sun);
      break;
    case 'board': sound.board(e.v); break;
    case 'net': sound.net(0.07); break;
    case 'rim':
      sound.rim(e.v);
      for (let i = 0; i < 5; i++) spark(e.x, e.y, rnd(-4, 4), rnd(-5, 1), 0.4, 0.06, [255, 190, 110]);
      break;
    case 'score': {
      sound.score(e.streak, e.swish); sound.fold();
      fx.flash = 1; fx.wave = { t: time, side: e.side };
      const n = e.swish ? 26 : 14, col = e.swish ? [255, 214, 130] : [255, 170, 110];
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), s = rnd(2, 8); spark(e.x + rnd(-0.6, 0.6), e.y + 0.5, Math.cos(a) * s, Math.sin(a) * s - 2, rnd(0.5, 1), rnd(0.05, 0.11), col); }
      pop('+' + e.pts, e.x, e.y - 1.1, e.pts > 1 ? 1.15 : 0.9, e.swish ? '#ffe9a8' : '#fff3dc');
      if (e.late) { sound.buzzer(); note('Buzzer beater'); }
      else if (e.swish && !store.get('taught', false)) { store.set('taught', true); note('Clean shots score more'); }
      if (navigator.vibrate && panel.fx) navigator.vibrate(e.swish ? 14 : 8);
      bump();
      break;
    }
    case 'lantern':
      sound.lantern(); fx.flash = Math.max(fx.flash, 0.7);
      for (let i = 0; i < 16; i++) { const a = rnd(0, 6.283), s = rnd(2, 6); spark(e.x, e.y, Math.cos(a) * s, Math.sin(a) * s, rnd(0.9, 1.4), rnd(0.06, 0.12), [255, 190, 100], 'mote'); }
      pop('+1', e.x, e.y - 0.6, 0.85, '#ffd9a0');
      bump();
      break;
    case 'over':
      sound.over(); sound.beat = false;
      store.set('best', game.best);
      overAt = time;
      $('overScore').textContent = e.score;
      $('overBest').textContent = e.record && e.score > 0 ? 'New best' : 'Best ' + game.best;
      document.body.classList.remove('busy');
      setTimeout(() => { if (game.state === 'over') $('over').classList.add('on'); }, 1700);
      break;
  }
}

function bump() { const s = $('score'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }

function updateFx(dt, P) {
  const b = game.ball;
  fx.flash *= Math.exp(-dt * 2.4);
  fx.hot += clamp((game.streak >= 3 && game.state !== 'over' ? 1 : 0) - fx.hot, -dt * 3, dt * 3);
  // trail
  if (!b.ground && game.state !== 'title') { fx.trail.push({ x: b.x, y: b.y }); if (fx.trail.length > 11) fx.trail.shift(); }
  else if (fx.trail.length) fx.trail.shift();
  if (fx.hot > 0.5 && !b.ground && Math.random() < 0.6) spark(b.x + rnd(-0.3, 0.3), b.y + rnd(-0.3, 0.3), rnd(-1, 1), rnd(-2.5, -0.5), rnd(0.3, 0.6), rnd(0.04, 0.08), [255, 150, 60]);
  // sparks
  for (let i = fx.parts.length - 1; i >= 0; i--) {
    const p = fx.parts[i];
    p.life -= dt;
    if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
    if (p.kind === 'mote') {
      // light from a lantern flies home to the sun
      const k = 1 - p.life / p.max, dx = fx.sun.x - p.x, dy = fx.sun.y - p.y, d = Math.hypot(dx, dy) || 1;
      p.vx += ((dx / d) * 30 * k - p.vx * 1.5) * dt; p.vy += ((dy / d) * 30 * k - p.vy * 1.5) * dt;
    } else if (p.kind === 'dust') { p.vx *= Math.exp(-4 * dt); p.vy *= Math.exp(-4 * dt); }
    else { p.vy += 12 * dt; p.vx *= Math.exp(-1.5 * dt); }
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (let i = fx.pops.length - 1; i >= 0; i--) if ((fx.pops[i].life -= dt) <= 0) fx.pops.splice(i, 1);

  // pigeons on the wire: they leave when the ball comes close and drift back later
  for (const q of fx.birds) {
    const home = wirePoint(v, q.u, time);
    if (q.mode === 'sit') {
      q.x = home.x; q.y = home.y;
      if (Math.hypot(b.x - q.x, b.y - q.y) < 1.7) { q.mode = 'fly'; q.dir = b.x > q.x ? -1 : 1; q.vx = q.dir * rnd(2.5, 4); q.vy = -rnd(2.5, 4); }
      else if (Math.random() < dt * 0.15) q.dir = -q.dir;
    } else if (q.mode === 'fly') {
      q.flap += dt * 22; q.x += q.vx * dt; q.y += q.vy * dt;
      if (q.y < -1 || q.x < v.left - 1 || q.x > v.right + 1) { q.mode = 'gone'; q.wait = rnd(4, 9); }
    } else if (q.mode === 'gone') {
      if ((q.wait -= dt) <= 0 && Math.hypot(b.x - home.x, b.y - home.y) > 4) { q.mode = 'back'; q.x = home.x + rnd(-3, 3); q.y = -0.8; }
    } else {
      const dx = home.x - q.x, dy = home.y - q.y, d = Math.hypot(dx, dy);
      q.flap += dt * 18; q.dir = dx >= 0 ? 1 : -1;
      if (d < 0.08) q.mode = 'sit'; else { const s = Math.min(d, 3.4 * dt); q.x += (dx / d) * s; q.y += (dy / d) * s; }
    }
  }

  // after the game the city sends up its lanterns
  if (game.state === 'over' && fx.far.length < 22 && Math.random() < dt * 2.2 && time - overAt > 1.2) {
    fx.far.push({ x: rnd(v.left, v.right), y: v.gy + 0.3, r: rnd(0.07, 0.17), ph: rnd(0, 6), sp: rnd(0.35, 0.9), a: 0 });
  }
  for (let i = fx.far.length - 1; i >= 0; i--) {
    const l = fx.far[i];
    l.y -= l.sp * dt; l.ph += dt * 0.8; l.a = Math.min(1, l.a + dt * 0.6);
    if (l.y < -1 || P.night < 0.02) fx.far.splice(i, 1);
  }
}

// -------------------------------------------------------------------- frame
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; time += dt;

  game.update(dt);
  for (const e of game.events) handle(e);
  game.events.length = 0;

  // the sky follows the game's sun
  const st = game.state;
  const want = st === 'title' ? 0.64 + 0.05 * Math.sin(time * 0.25) : st === 'over' ? -1 : game.sun;
  day += (want - day) * (1 - Math.exp(-dt * (st === 'over' ? 0.7 : st === 'ready' ? 2.4 : 5)));
  const P = palette(day), up = Math.max(day, 0);
  const r = clamp(v.VW * 0.13, 1.25, 1.7) * (1 + 0.22 * (1 - up));
  const yLow = v.gy + 0.85 * r, yHigh = Math.max(v.gy - 13, 3.2);
  fx.sun.x = v.VW / 2; fx.sun.r = r;
  fx.sun.y = day >= 0 ? yLow + (yHigh - yLow) * up ** 0.85 : yLow - day * 3;

  updateFx(dt, P);

  if ((dayIn -= dt) <= 0) { dayIn = 0.2; sound.setDay(day); }
  if (st === 'play' && game.sun < 0.2) { if ((tickIn -= dt) <= 0) { tickIn = 0.55; sound.tick(); } } else tickIn = 0;
  if (game.score !== shownScore) { shownScore = game.score; $('score').textContent = shownScore; }
  const bestNow = Math.max(game.best, game.score);
  if (bestNow !== shownBest) { shownBest = bestNow; $('best').textContent = game.best > 0 ? 'best ' + bestNow : ''; }

  sky.draw(v, fx.sun, day, fx.flash, time);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  const k = v.S * v.dpr;
  ctx.setTransform(k, 0, 0, k, v.x0 * v.dpr, 0);
  drawScene(ctx, v, game, fx, P, time);
}

// -------------------------------------------------------------------- input
function begin() {
  sound.start(); sound.beat = true; sound.begin();
  game.reset();
  fx.trail.length = 0; fx.pops.length = 0;
  $('title').classList.remove('on'); $('over').classList.remove('on');
  document.body.classList.add('on');
}

function tap() {
  if (panel.open) { panel.close(); return; }
  if (game.tap()) document.body.classList.add('busy');
}

cv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.button) return; tap(); });
$('begin').onclick = begin;
$('retry').onclick = begin;
$('title').addEventListener('click', (e) => { if (e.target.id !== 'begin') begin(); });
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyM') { panel.toggleAll(); return; }
  if (!['Space', 'ArrowUp', 'Enter', 'KeyW'].includes(e.code)) return;
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
  e.preventDefault();
  if ($('title').classList.contains('on') || $('over').classList.contains('on')) begin(); else tap();
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 200));

resize();
game.reset(); game.state = 'title';
for (const u of [0.2, 0.29, 0.71]) fx.birds.push({ u, mode: 'sit', x: 0, y: 0, vx: 0, vy: 0, dir: u < 0.5 ? 1 : -1, flap: 0, wait: 0 });
if (document.fonts && document.fonts.load) document.fonts.load('italic 900 40px Fraunces').catch(() => {});
requestAnimationFrame((now) => { last = now; frame(now); });

if (new URLSearchParams(location.search).has('debug')) {
  window.__dbg = {
    game, fx, v, sound, begin,
    get day() { return day; },
    sun(x) { game.sun = x; },
    score(n) { game.score = n; },
    end() { game.sun = 0.001; },
  };
}
