// Keepsake: a jigsaw table. The player picks one of the pictures that come
// with the game or adds one of their own, chooses how many pieces to cut it
// into, and puts it back together.
//
//   cut.js     the shape of the pieces, no drawing
//   table.js   the frame, the loose pieces, the tape of pieces, all input
//   room.js    the cloth and the light on it, the dust in the air
//   db.js      the player's pictures and unfinished puzzles, in IndexedDB
//   audio.js   the music box and the knocks and bells
//
// This file is everything around the table: the pictures to choose from, the
// sheet where the number of pieces is set, the buttons, saving.
//
// Pieces never turn. A piece dropped close to its own place slides in, lights
// up and stays there. Every move is saved, one unfinished puzzle per picture.
//
// Add ?debug to the URL for a few helpers on window.__dbg.

import { gameStorage } from '../../../shared/storage.js?v=5dadc227';
import { soundPanel } from '../../../shared/sound-panel.js?v=5dadc227';
import { COUNTS, gridFor, makeCut, seamsOutline } from './cut.js?v=5dadc227';
import { openStore } from './db.js?v=5dadc227';
import { createTable } from './table.js?v=5dadc227';
import { createRoom } from './room.js?v=5dadc227';
import { createSound } from './audio.js?v=5dadc227';

const $ = (id) => document.getElementById(id);
const store = gameStorage('keepsake');
const LONG = 2048; // a picture is kept no larger than this on its long side

// the pictures that come with the game
const BUILT = [
  ['lighthouse', 1536, 1024], ['fox', 1024, 1536], ['whale', 1536, 1024],
  ['heron', 1254, 1254], ['village', 1536, 1024], ['stag', 1536, 1024],
].map(([name, w, h]) => ({ id: 'b:' + name, w, h, thumb: `pics/${name}-s.jpg`, full: () => `pics/${name}.jpg`, own: false }));

createRoom($('room'), $('dust'));
const sound = createSound();
soundPanel({
  store, button: $('snd'),
  onChange({ music, fx }, which, done) { sound.setLevels(music, fx); if (done && which === 'fx' && sound.start()) sound.snap(); },
});
// browsers only let sound start from a tap
addEventListener('pointerdown', () => sound.start(), { capture: true });

let db = null;
let pics = [];            // the player's pictures first, newest on top, then the built-in ones
const saves = new Map();  // picture id -> unfinished puzzle
const urls = new Map();   // object URLs made for the player's pictures
let cur = null;           // the puzzle on the table: { pic, cols, rows, seed, n, ms, since, won }
let saveTimer = 0, noteTimer = 0;

const table = createTable($('table'), {
  pick: () => sound.pick(),
  drop: () => sound.drop(),
  back: () => sound.back(),
  snap() { sound.snap(); progress(); },
  change() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 700); },
  win: won,
  shown() { if (cur && cur.won) $('win').classList.add('on'); },
});

// ------------------------------------------------------------------ small helpers
function note(text, ms = 3200) {
  const el = $('note');
  el.textContent = text; el.classList.add('on');
  clearTimeout(noteTimer); noteTimer = setTimeout(() => el.classList.remove('on'), ms);
}
function loading(k) {
  const el = $('load'), arc = $('loadArc');
  if (k === false) { el.classList.remove('on'); return; }
  el.classList.add('on');
  // a number fills the ring; without one it just turns
  arc.classList.toggle('turn', k === true);
  arc.style.strokeDashoffset = k === true ? 150 : 213.6 * (1 - k);
}
const clock = (ms) => {
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (v) => String(v).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
};
const urlOf = (key, blob) => { if (!urls.has(key)) urls.set(key, URL.createObjectURL(blob)); return urls.get(key); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v | 0));
const frame = () => new Promise((r) => requestAnimationFrame(r));

function loadImage(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im); im.onerror = () => no(new Error('image'));
    im.src = src;
  });
}
function shrink(src, sw, sh, long, fill) {
  const k = Math.min(1, long / Math.max(sw, sh)), cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
  const g = cv.getContext('2d');
  if (fill) { g.fillStyle = fill; g.fillRect(0, 0, cv.width, cv.height); }
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, cv.width, cv.height);
  return cv;
}
const toBlob = (cv, q) => new Promise((ok) => cv.toBlob(ok, 'image/jpeg', q));

// ------------------------------------------------------------------ the pictures to choose from
const SEAL = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 12.5l4.2 4.200L18.5 7.5"/></svg>';
const PLUS = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M10 18h14a7 7 0 1 1 14 0h16v14a7 7 0 1 0 0 14v8H10v-8a7 7 0 1 0 0-14z" fill="rgba(246,213,138,.12)"/><path d="M28 39h10M33 34v10" stroke-width="3.2"/></svg>';

async function refresh() {
  const own = (await db.pics()).sort((a, b) => b.added - a.added)
    .map((r) => ({ id: r.id, w: r.w, h: r.h, thumb: urlOf(r.id + ':s', r.thumb), full: () => urlOf(r.id, r.blob), own: true }));
  pics = own.concat(BUILT);
  saves.clear();
  for (const s of await db.saves()) saves.set(s.id, s);
  paint();
}

function paint() {
  const grid = $('grid'), done = store.get('done', {});
  grid.textContent = '';
  const li = document.createElement('li'), add = document.createElement('button');
  add.className = 'pic add'; add.title = 'Add a picture of your own'; add.setAttribute('aria-label', add.title); add.innerHTML = PLUS;
  add.onclick = () => $('file').click();
  li.append(add); grid.append(li);
  pics.forEach((p, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), im = document.createElement('img');
    li.style.animationDelay = Math.min(i + 1, 12) * 45 + 'ms';
    b.className = 'pic'; b.setAttribute('aria-label', p.own ? 'Your picture' : p.id.slice(2));
    im.src = p.thumb; im.alt = ''; im.draggable = false; im.decoding = 'async';
    b.append(im);
    const s = saves.get(p.id);
    if (s) { const t = document.createElement('span'); t.className = 'tag'; t.textContent = Math.floor((s.placed / s.n) * 100) + '%'; b.append(t); }
    if (done[p.id]) { const t = document.createElement('span'); t.className = 'seal'; t.innerHTML = SEAL; b.append(t); }
    b.onclick = () => openSetup(p);
    li.append(b); grid.append(li);
  });
}

// A new picture: scaled down if it is huge, kept as a JPEG with a small copy
// for the gallery, then offered for cutting straight away.
async function addPicture(file) {
  if (!file || cur || !db) return;
  loading(true);
  try {
    let src, sw, sh;
    try { src = await createImageBitmap(file); sw = src.width; sh = src.height; }
    catch (e) { const u = URL.createObjectURL(file); try { src = await loadImage(u); } finally { URL.revokeObjectURL(u); } sw = src.naturalWidth; sh = src.naturalHeight; }
    if (!sw || !sh) throw new Error('empty');
    const cv = shrink(src, sw, sh, LONG, '#f1ecdf');
    if (src.close) src.close();
    const k = 360 / Math.min(cv.width, cv.height);
    const small = shrink(cv, cv.width, cv.height, Math.max(cv.width, cv.height) * Math.min(1, k));
    const rec = { id: 'u:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob: await toBlob(cv, 0.9), thumb: await toBlob(small, 0.8), w: cv.width, h: cv.height, added: Date.now() };
    if (!rec.blob || !rec.thumb) throw new Error('encode');
    if (!(await db.putPic(rec))) { loading(false); note('No room left to keep it'); return; }
    db.persist();
    await refresh();
    $('gallery').scrollTop = 0;
    loading(false);
    openSetup(pics.find((p) => p.id === rec.id));
  } catch (e) {
    loading(false); note('That file would not open');
  }
}
$('file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; addPicture(f); };
// a picture can also be dropped on the page or pasted
addEventListener('dragover', (e) => { e.preventDefault(); if (!cur) document.body.classList.add('drop'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', (e) => {
  e.preventDefault(); document.body.classList.remove('drop');
  const f = [...(e.dataTransfer ? e.dataTransfer.files : [])].find((x) => /^image\//.test(x.type));
  if (f && !$('setup').classList.contains('on')) addPicture(f);
});
addEventListener('paste', (e) => {
  const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => /^image\//.test(x.type));
  if (f && !$('setup').classList.contains('on')) addPicture(f);
});

// ------------------------------------------------------------------ how many pieces
const BIN = $('setDel').innerHTML;
const pick = { pic: null, seed: 1, grid: null, save: null };

function openSetup(p) {
  if (!p) return;
  pick.pic = p; pick.save = saves.get(p.id) || null; pick.seed = (Math.random() * 0x7fffffff) | 0;
  // the size is kept as a number of pieces, so adding sizes never moves it
  const want = store.get('pieces', 48);
  let at = COUNTS.reduce((b, c, i) => (Math.abs(c - want) < Math.abs(COUNTS[b] - want) ? i : b), 0);
  if (pick.save) {
    // the slider starts where the unfinished puzzle is
    let bd = 1e9;
    COUNTS.forEach((c, i) => { const d = Math.abs(c - pick.save.n); if (d < bd) { bd = d; at = i; } });
  }
  $('setRange').value = at;
  $('setImg').src = p.full();
  $('setPlay').textContent = pick.save ? 'Continue' : 'Play';
  $('setNew').hidden = !pick.save;
  $('setDel').hidden = !p.own; $('setDel').classList.remove('sure');
  $('setDel').innerHTML = BIN;
  count();
  $('setup').classList.add('on');
}
function closeSetup() { $('setup').classList.remove('on'); }

// The number under the picture and the cut drawn over it. While the slider
// rests on an unfinished puzzle's size, the cut shown is that puzzle's own.
function count() {
  const p = pick.pic, r = $('setRange'), at = +r.value, s = pick.save;
  if (!p) return;
  const g = gridFor(p.w, p.h, COUNTS[at]);
  const same = s && Math.abs(COUNTS[at] - s.n) === Math.min(...COUNTS.map((c) => Math.abs(c - s.n)));
  pick.grid = same ? { cols: s.cols, rows: s.rows, n: s.n, seed: s.seed } : { ...g, seed: pick.seed };
  $('setN').textContent = pick.grid.n;
  r.style.setProperty('--at', (at / (COUNTS.length - 1)) * 100 + '%');
  r.setAttribute('aria-valuetext', pick.grid.n + ' pieces');
  drawCut();
}
function drawCut() {
  const cv = $('setCut'), im = $('setImg'), g = cv.getContext('2d'), q = pick.grid;
  const w = im.clientWidth, h = im.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
  if (!w || !h || !q) return;
  cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  g.scale(d, d);
  const path = seamsOutline(new Path2D(), makeCut(q.cols, q.rows, q.seed), w / q.cols, h / q.rows);
  const fine = w / q.cols < 14;
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(10,8,6,.5)'; g.lineWidth = fine ? 1.2 : 2.6; g.stroke(path);
  g.strokeStyle = 'rgba(255,248,232,.85)'; g.lineWidth = fine ? 0.5 : 1; g.stroke(path);
}
$('setRange').oninput = () => { count(); sound.tick(); };
$('setRange').onchange = () => store.set('pieces', COUNTS[+$('setRange').value]);
$('setImg').onload = drawCut;
$('setClose').onclick = closeSetup;
$('setup').onclick = (e) => { if (e.target === $('setup')) closeSetup(); };
$('setPlay').onclick = () => (pick.save ? play(pick.pic, pick.save, pick.save) : play(pick.pic, pick.grid, null));
$('setNew').onclick = () => play(pick.pic, { ...gridFor(pick.pic.w, pick.pic.h, COUNTS[+$('setRange').value]), seed: pick.seed }, null);
// the bin asks once more before it throws a picture away
$('setDel').onclick = async () => {
  const b = $('setDel'), p = pick.pic;
  if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Delete?'; return; }
  closeSetup();
  await db.delPic(p.id);
  for (const k of [p.id, p.id + ':s']) if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
  const done = store.get('done', {});
  if (done[p.id]) { delete done[p.id]; store.set('done', done); }
  refresh();
};

// ------------------------------------------------------------------ playing
// q: { cols, rows, seed }. s: the unfinished puzzle to carry on with, or null.
async function play(p, q, s) {
  if (cur) return;
  sound.start();
  closeSetup();
  loading(0);
  try {
    const im = await loadImage(p.full());
    const img = shrink(im, im.naturalWidth, im.naturalHeight, LONG);
    await frame();
    await table.load({ img, cols: q.cols, rows: q.rows, seed: q.seed, save: s, progress: loading });
  } catch (e) {
    loading(false); note('That picture would not open');
    return;
  }
  if (!s && saves.has(p.id)) { saves.delete(p.id); db.delSave(p.id); }
  cur = { pic: p, cols: q.cols, rows: q.rows, seed: q.seed, n: q.cols * q.rows, ms: s ? s.ms || 0 : 0, since: performance.now(), won: false };
  $('lidImg').src = p.full();
  setLid(false); setGhost(false); setEdges(false);
  $('win').classList.remove('on');
  document.body.classList.remove('won'); document.body.classList.add('playing');
  history.pushState({ keepsake: 'play' }, '');
  progress();
  loading(false);
  if (!store.get('taught', false)) { store.set('taught', true); note('Drag a piece into the frame', 5200); }
}

const spent = () => (cur ? cur.ms + (document.hidden ? 0 : performance.now() - cur.since) : 0);
function progress() { if (cur) $('prog').innerHTML = `${table.placed}<i> / ${cur.n}</i>`; }

async function save() {
  clearTimeout(saveTimer);
  if (!cur || cur.won) return;
  const snap = table.snapshot();
  if (!snap) return;
  const rec = { id: cur.pic.id, cols: cur.cols, rows: cur.rows, seed: cur.seed, ms: spent(), at: Date.now(), ...snap };
  saves.set(rec.id, rec);
  await db.putSave(rec);
}

function won() {
  if (!cur) return;
  cur.won = true; cur.ms = spent();
  clearTimeout(saveTimer);
  saves.delete(cur.pic.id); db.delSave(cur.pic.id);
  const done = store.get('done', {}), was = done[cur.pic.id];
  if (!was || cur.n > was.n || (cur.n === was.n && cur.ms < was.ms)) done[cur.pic.id] = { n: cur.n, ms: Math.round(cur.ms) };
  store.set('done', done);
  store.set('solved', store.get('solved', 0) + 1);
  store.set('most', Math.max(store.get('most', 0), cur.n));
  $('winText').textContent = `${cur.n} pieces · ${clock(cur.ms)}`;
  document.body.classList.add('won');
  setLid(false);
  sound.win();
}

async function leave() {
  if (!cur) return;
  const was = cur;
  if (!was.won) await save();
  cur = null;
  table.unload();
  setLid(false);
  $('win').classList.remove('on');
  document.body.classList.remove('playing', 'won');
  paint();
}
// the phone's own back button leads to the pictures too, not out of the game
function goBack() { if (history.state && history.state.keepsake) history.back(); else leave(); }
addEventListener('popstate', () => { if ($('setup').classList.contains('on')) closeSetup(); leave(); });
$('back').onclick = goBack;
$('winMore').onclick = goBack;

// time on a hidden page does not count, and the puzzle is saved before the page can be thrown away
document.addEventListener('visibilitychange', () => {
  if (!cur || cur.won) return;
  if (document.hidden) { cur.ms += performance.now() - cur.since; save(); } else cur.since = performance.now();
});
addEventListener('pagehide', () => { save(); });

// ------------------------------------------------------------------ the buttons over the table
function toggle(el, on) { el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); }
function setGhost(on) { toggle($('ghost'), on); table.setGhost(on); }
function setEdges(on) { toggle($('edges'), on); table.setEdges(on); }
function setLid(on) {
  const lid = $('lid');
  toggle($('eye'), on); lid.classList.toggle('on', on); lid.setAttribute('aria-hidden', !on);
  if (on) keepLidIn();
}
$('eye').onclick = () => { setLid(!$('lid').classList.contains('on')); sound.tick(); };
$('edges').onclick = () => { setEdges(!$('edges').classList.contains('on')); sound.tick(); };
$('ghost').onclick = (e) => { e.stopPropagation(); setGhost(!$('ghost').classList.contains('on')); sound.tick(); };
$('sweep').onclick = () => { if (table.sweep()) sound.sweep(); };

// The finished picture is a card that can be dragged anywhere. A tap makes it
// large, another makes it small again.
function keepLidIn() {
  const lid = $('lid'), r = lid.getBoundingClientRect();
  lid.style.left = Math.max(6, Math.min(innerWidth - r.width - 14, lid.offsetLeft)) + 'px';
  lid.style.top = Math.max(6, Math.min(innerHeight - r.height - 14, lid.offsetTop)) + 'px';
}
{
  const lid = $('lid');
  let d = null;
  lid.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#ghost')) return;
    try { lid.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    d = { id: e.pointerId, x: e.clientX, y: e.clientY, l: lid.offsetLeft, t: lid.offsetTop, far: false };
  });
  lid.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 6) d.far = true;
    if (d.far) { lid.style.left = d.l + dx + 'px'; lid.style.top = d.t + dy + 'px'; }
  });
  const end = (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.far && e.type === 'pointerup') { lid.classList.toggle('wide'); if (lid.classList.contains('wide')) { lid.style.left = '6px'; } sound.tick(); }
    d = null;
    requestAnimationFrame(keepLidIn);
  };
  lid.addEventListener('pointerup', end);
  lid.addEventListener('pointercancel', end);
}
addEventListener('resize', () => { if ($('setup').classList.contains('on')) drawCut(); if ($('lid').classList.contains('on')) keepLidIn(); });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if ($('setup').classList.contains('on')) closeSetup(); else if ($('lid').classList.contains('on')) setLid(false);
});

// ------------------------------------------------------------------ start
// a reload in the middle of a puzzle leaves its history entry behind; it means nothing now
if (history.state && history.state.keepsake) history.replaceState(null, '');
(async () => {
  db = await openStore();
  await refresh();
})();

if (new URLSearchParams(location.search).has('debug')) {
  window.__dbg = {
    table, store, sound,
    get cur() { return cur; }, get pics() { return pics; }, get saves() { return saves; }, get db() { return db; },
    open: (i) => openSetup(pics[i]),
    start: (i, n) => play(pics[i], { ...gridFor(pics[i].w, pics[i].h, n), seed: 7 }, null),
    solve: (k = 1) => table.solve(k), scatter: (k = 10) => table.scatter(k),
    add: addPicture, save, leave,
  };
}
