// The front page: a painted night sky, one card per game, and an install button.
import { GAMES } from './games.js?v=7d0e4042';
import { artFor } from './art.js?v=7d0e4042';
import { gameStorage } from '../shared/storage.js?v=7d0e4042';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------- the cards
const painters = [];
const soon = $('games').firstElementChild;
GAMES.forEach((g, i) => {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'card'; a.href = 'games/' + g.id + '/';
  a.style.animationDelay = i * 0.12 + 's';
  a.setAttribute('aria-label', 'Play ' + g.name);

  const art = document.createElement('div'); art.className = 'art';
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  const no = document.createElement('span'); no.className = 'no'; no.textContent = 'No. ' + String(i + 1).padStart(2, '0');
  art.append(cv, no);

  const body = document.createElement('div'); body.className = 'body';
  const name = document.createElement('div'); name.className = 'name';
  const h2 = document.createElement('h2'); h2.textContent = g.name;
  const play = document.createElement('span'); play.className = 'play'; play.textContent = 'Play \u2192';
  name.append(h2, play);
  const tags = document.createElement('ul'); tags.className = 'tags';
  for (const t of g.tags || []) { const l = document.createElement('li'); l.textContent = t; tags.append(l); }
  const best = document.createElement('p'); best.className = 'best';
  try { best.textContent = (g.best && g.best(gameStorage(g.id))) || ''; } catch (e) { /* a game's own data is its business */ }
  body.append(name, tags, best);

  a.append(art, body); li.append(a);
  $('games').insertBefore(li, soon);
  painters.push({ cv, ctx: cv.getContext('2d'), draw: artFor(g), on: true, w: 0, h: 0, hover: 0, warm: 0 });
  const p = painters[painters.length - 1];
  a.addEventListener('pointerenter', () => { p.hover = 1; });
  a.addEventListener('pointerleave', () => { p.hover = 0; });
});

// a picture only moves while its card is on screen
const io = new IntersectionObserver((es) => es.forEach((e) => {
  const p = painters.find((q) => q.cv === e.target);
  if (p) p.on = e.isIntersecting;
}));
painters.forEach((p) => io.observe(p.cv));

// the best scores may have changed while a game was open in another tab
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

// ------------------------------------------------------------- the sky
// Big soft washes of the six paints drift about, and small bubbles rise
// through them. Drawn at a fraction of the screen's resolution; it is all blur anyway.
const sky = $('sky'), sctx = sky.getContext('2d');
const PAINTS = [[181, 82, 63], [217, 166, 70], [95, 122, 67], [77, 139, 176], [122, 77, 110], [199, 184, 230]];
const washes = PAINTS.map((c, i) => ({ c, x: Math.random(), y: Math.random() * 0.9, r: 0.38 + Math.random() * 0.25, sp: 0.03 + Math.random() * 0.04, ph: i * 1.7 }));
let motes = [];
let SW = 0, SH = 0, SK = 0.5;
const pointer = { x: 0.5, y: 0.4, tx: 0.5, ty: 0.4 };
addEventListener('pointermove', (e) => { pointer.tx = e.clientX / innerWidth; pointer.ty = e.clientY / innerHeight; }, { passive: true });

function sizeSky() {
  SK = Math.min(0.6, 900 / Math.max(innerWidth, innerHeight));
  SW = sky.width = Math.max(1, Math.round(innerWidth * SK));
  SH = sky.height = Math.max(1, Math.round(innerHeight * SK));
  const n = Math.round(Math.min(60, (innerWidth * innerHeight) / 26000));
  motes = Array.from({ length: n }, () => newMote(true));
}
function newMote(anywhere) {
  return { x: Math.random(), y: anywhere ? Math.random() : 1.08, r: 1.5 + Math.random() ** 2 * 9, v: 0.006 + Math.random() * 0.018, ph: Math.random() * TAU, k: (Math.random() * 6) | 0, z: 0.3 + Math.random() * 0.7 };
}

function drawSky(t) {
  pointer.x += (pointer.tx - pointer.x) * 0.03; pointer.y += (pointer.ty - pointer.y) * 0.03;
  const scroll = scrollY * SK;
  const g = sctx.createLinearGradient(0, 0, 0, SH);
  g.addColorStop(0, '#0f1020'); g.addColorStop(0.6, '#141223'); g.addColorStop(1, '#0d0e14');
  sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
  sctx.fillStyle = g; sctx.fillRect(0, 0, SW, SH);
  sctx.globalCompositeOperation = 'screen';
  const D = Math.max(SW, SH);
  for (const w of washes) {
    const x = (w.x + 0.18 * Math.sin(t * w.sp + w.ph) + (pointer.x - 0.5) * 0.05) * SW;
    const y = (w.y + 0.14 * Math.cos(t * w.sp * 0.8 + w.ph * 1.3) + (pointer.y - 0.5) * 0.04) * SH - scroll * 0.15;
    const r = w.r * D * (1 + 0.08 * Math.sin(t * 0.2 + w.ph));
    const gr = sctx.createRadialGradient(x, y, 0, x, y, r);
    const [cr, cg, cb] = w.c;
    gr.addColorStop(0, `rgba(${cr},${cg},${cb},.42)`); gr.addColorStop(0.45, `rgba(${cr},${cg},${cb},.15)`); gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    sctx.fillStyle = gr; sctx.fillRect(0, 0, SW, SH);
  }
  sctx.globalCompositeOperation = 'source-over';
  for (const m of motes) {
    const x = (m.x + 0.012 * Math.sin(t * 0.7 + m.ph) - (pointer.x - 0.5) * 0.03 * m.z) * SW;
    const y = m.y * SH - scroll * 0.3 * m.z;
    const yy = ((y % SH) + SH) % SH, r = m.r * SK * m.z * 1.6;
    const [cr, cg, cb] = PAINTS[m.k], a = (0.35 + 0.35 * Math.sin(t * 1.3 + m.ph)) * m.z;
    sctx.globalAlpha = a;
    sctx.strokeStyle = `rgb(${Math.min(255, cr + 60)},${Math.min(255, cg + 60)},${Math.min(255, cb + 60)})`;
    sctx.lineWidth = Math.max(0.6, r * 0.14);
    sctx.beginPath(); sctx.arc(x, yy, r, 0, TAU); sctx.stroke();
    sctx.fillStyle = `rgba(${cr},${cg},${cb},.25)`; sctx.fill();
    sctx.fillStyle = 'rgba(255,248,230,.85)';
    sctx.beginPath(); sctx.arc(x - r * 0.35, yy - r * 0.38, r * 0.2, 0, TAU); sctx.fill();
  }
  sctx.globalAlpha = 1;
}
function stepMotes(dt) {
  for (let i = 0; i < motes.length; i++) {
    const m = motes[i]; m.y -= m.v * dt * m.z;
    if (m.y < -0.08) motes[i] = newMote(false);
  }
}

// ------------------------------------------------------------- one loop for everything
function sizeCard(p) {
  // layout size, not the bounding box: the card's tilt and rise animation must not count
  const w = p.cv.clientWidth, h = p.cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
  if (!w || !h) return false;
  const bw = Math.round(w * d), bh = Math.round(h * d);
  if (p.w !== w || p.h !== h || p.cv.width !== bw || p.cv.height !== bh) {
    p.w = w; p.h = h;
    p.cv.width = bw; p.cv.height = bh;
  }
  // set every frame: the browser can reset the context (e.g. after discarding it in the background)
  p.ctx.setTransform(d, 0, 0, d, 0, 0);
  return true;
}

let last = performance.now(), clock = 0;
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; clock += dt;
  stepMotes(dt); drawSky(clock);
  for (const p of painters) {
    if (!p.on || !sizeCard(p)) continue;
    // a card under the pointer plays a little faster
    p.warm += (p.hover - p.warm) * Math.min(1, dt * 4);
    p.t = (p.t || 0) + dt * (1 + p.warm * 0.6);
    p.draw(p.ctx, p.w, p.h, p.t);
  }
  if (!still) requestAnimationFrame(frame);
}
sizeSky();
addEventListener('resize', () => { sizeSky(); if (still) frame(performance.now()); });
if (still) { clock = 4; painters.forEach((p) => { p.t = 1.2; }); }
// fonts change the layout under the cards, so wait for them before the first paint
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(frame));
document.addEventListener('visibilitychange', () => { last = performance.now(); });

// ------------------------------------------------------------- install
// On phones and tablets the button is always there until the collection is
// installed. Chrome and Edge offer a prompt we can show from the button; where
// there is none (Safari, Firefox, or before Chrome is ready) the button tells
// how to install from the browser's own menu. Computers never see it.
const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mobile = ios || (navigator.userAgentData ? navigator.userAgentData.mobile : /android|mobile|tablet|silk|kindle/i.test(navigator.userAgent))
  || matchMedia('(hover: none) and (pointer: coarse)').matches;
const site = gameStorage('collection');
let deferred = null;
const btn = $('install'), hint = $('hint');
const installed = (yes) => {
  site.set('installed', yes);
  if (yes) { deferred = null; btn.classList.remove('on'); hint.classList.remove('on'); }
  else if (mobile) btn.classList.add('on');
};
// the app shares storage with the browser on Android, so opening it once marks it installed
if (standalone) site.set('installed', true);
else if (mobile && !site.get('installed', false)) btn.classList.add('on');
// Chrome only offers the prompt when the app is not installed, so an offer means it was removed
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (!standalone) installed(false); });
addEventListener('appinstalled', () => installed(true));
if (!standalone && mobile && navigator.getInstalledRelatedApps) {
  navigator.getInstalledRelatedApps().then((apps) => { if (apps.length) installed(true); }).catch(() => {});
}
btn.onclick = async () => {
  if (deferred) {
    deferred.prompt();
    const { outcome } = await deferred.userChoice.catch(() => ({}));
    deferred = null;
    if (outcome === 'accepted') installed(true);
    return;
  }
  hint.textContent = ios
    ? 'In Safari, tap the Share button, then "Add to Home Screen". The games then open full screen from their own icon.'
    : 'Open your browser\'s menu and choose "Install app" or "Add to Home screen".';
  hint.classList.toggle('on');
};
document.addEventListener('pointerdown', (e) => { if (e.target !== btn && !btn.contains(e.target)) hint.classList.remove('on'); });

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
