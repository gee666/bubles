// The table: the frame the picture is built in, the loose pieces around it and
// the tape of pieces along the edge of the screen. One 2D canvas, redrawn only
// when something on it changes. The room behind it is another canvas.
//
// Units. The world is measured in pixels of the picture: the frame sits at
// 0,0 and is W x H. The camera has a centre and a zoom `z`, screen pixels per
// world pixel. The tape lives in screen pixels and does not zoom.
//
// Speed. A thousand pieces cannot be cut out of the picture again on every
// frame. Each piece is cut once into a sheet of sprites (`pages`), bevel
// included, and drawing a piece is one drawImage. A piece that has found its
// place is stamped onto `board`, a canvas the size of the picture, and costs
// nothing after that.

import { makeCut, pieceOutline, REACH } from './cut.js?v=5dadc227';

const TRAY = 0, LOOSE = 1, HOME = 2, HELD = 3;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (k) => 1 - (1 - k) * (1 - k) * (1 - k);
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const tick = () => new Promise((r) => setTimeout(r, 0));

export function createTable(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const probe = document.createElement('canvas').getContext('2d'); // for asking "is this point inside that piece"
  const insets = document.createElement('div');
  insets.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.append(insets);

  // one soft blot serves as the shadow of every piece
  const shade = document.createElement('canvas'); shade.width = shade.height = 64;
  { const g = shade.getContext('2d'); g.shadowColor = 'rgba(0,0,0,.62)'; g.shadowBlur = 9; g.shadowOffsetX = 200; g.fillRect(-185, 15, 34, 34); }

  let vw = 0, vh = 0, dpr = 1;
  const safe = { t: 0, r: 0, b: 0, l: 0 };
  const stage = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0 };
  const tray = { x: 0, y: 0, w: 0, h: 0, vert: false, slot: 64, rows: 1, pad: 6, scale: 1 };
  const cam = { x: 0, y: 0, z: 1 };
  let camTo = null, fitZ = 1, zMin = 0.1, zMax = 4, hudH = 54;

  let P = null;            // the puzzle on the table
  let list = [], listOld = true, edgesOnly = false, scroll = 0, scrollV = 0;
  let ghost = false, gone = 0, fin = null;
  let held = null, gest = null, lastTap = null;
  const pts = new Map();
  const glides = [], fx = [], sparks = [];
  let need = true, lastT = 0;

  // ------------------------------------------------------------------ layout
  function measure() {
    vw = innerWidth; vh = innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    const cs = getComputedStyle(insets);
    safe.t = parseFloat(cs.paddingTop) || 0; safe.r = parseFloat(cs.paddingRight) || 0; safe.b = parseFloat(cs.paddingBottom) || 0; safe.l = parseFloat(cs.paddingLeft) || 0;
    arrange();
    need = true;
  }

  // Upright, the tape runs along the bottom. On a phone held sideways there is
  // no height to spare, so it runs down the right side instead.
  function arrange() {
    hudH = 54 + safe.t;
    const side = vw > vh && vh < 560;
    const slot = clamp(Math.round(Math.min(vw, vh) * 0.17), 58, 88);
    tray.vert = side; tray.slot = slot;
    tray.rows = !side && vh >= 860 && P && P.n >= 150 ? 2 : 1;
    if (side) {
      tray.w = slot + 12 + safe.r; tray.h = vh - hudH; tray.x = vw - tray.w + gone * tray.w; tray.y = hudH; tray.pad = 6;
      stage.x = safe.l; stage.y = 0; stage.w = tray.x - safe.l; stage.h = vh;
    } else {
      tray.h = slot * tray.rows + 12 + safe.b; tray.w = vw; tray.x = 0; tray.y = vh - tray.h + gone * tray.h; tray.pad = 6 + safe.l;
      stage.x = 0; stage.y = 0; stage.w = vw; stage.h = tray.y;
    }
    // the finished picture moves over to leave room for the card that names the time
    if (fin) { if (vh > 480) stage.h -= (150 + safe.b) * gone; else stage.w -= 230 * gone; }
    stage.cx = stage.x + stage.w / 2; stage.cy = hudH + (stage.h - hudH) / 2;
    if (P) {
      tray.scale = (slot - 8) / (Math.max(P.pw, P.ph) * 1.5);
      fitZ = Math.max(0.01, Math.min((stage.w - 28) / P.W, (stage.h - hudH - 28) / P.H));
      zMin = fitZ * 0.42; zMax = Math.max(fitZ * 1.3, 150 / Math.max(P.pw, P.ph));
      limitCam(); limitScroll();
    }
  }

  function limitCam() {
    const e = P.ext * 0.8;
    cam.z = clamp(cam.z, zMin, zMax); cam.x = clamp(cam.x, -e, P.W + e); cam.y = clamp(cam.y, -e, P.H + e);
  }
  const fitCam = () => ({ x: P.W / 2, y: P.H / 2, z: fitZ });
  const toWorld = (sx, sy) => [(sx - stage.cx) / cam.z + cam.x, (sy - stage.cy) / cam.z + cam.y];
  function zoomAt(sx, sy, z) {
    const [wx, wy] = toWorld(sx, sy);
    cam.z = clamp(z, zMin, zMax);
    cam.x = wx - (sx - stage.cx) / cam.z; cam.y = wy - (sy - stage.cy) / cam.z;
    limitCam(); camTo = null; need = true;
  }

  // ------------------------------------------------------------------ the tape
  function shown() {
    if (listOld) { list = edgesOnly ? P.tray.filter((id) => P.edge[id]) : P.tray; listOld = false; }
    return list;
  }
  const trayLen = () => (tray.vert ? tray.h : tray.w);
  const maxScroll = () => Math.max(0, Math.ceil(shown().length / tray.rows) * tray.slot + tray.pad * 2 - trayLen());
  function limitScroll() { const m = maxScroll(); if (scroll > m) { scroll = m; scrollV = 0; } if (scroll < 0) { scroll = 0; scrollV = 0; } }
  const inTray = (x, y) => gone < 1 && x >= tray.x && y >= tray.y && x < tray.x + tray.w && y < tray.y + tray.h;
  // which slot of the tape a point is over; may be past the last piece
  function slotAt(x, y) {
    const a = (tray.vert ? y - tray.y : x - tray.x) - tray.pad + scroll;
    const col = Math.floor(a / tray.slot);
    const row = tray.vert ? 0 : clamp(Math.floor((y - tray.y - 6) / tray.slot), 0, tray.rows - 1);
    return col < 0 ? 0 : col * tray.rows + row;
  }
  function slotCentre(i) {
    const col = Math.floor(i / tray.rows), row = i % tray.rows, a = tray.pad + col * tray.slot + tray.slot / 2 - scroll;
    return tray.vert ? [tray.x + 6 + tray.slot / 2, tray.y + a] : [tray.x + a, tray.y + 6 + row * tray.slot + tray.slot / 2];
  }

  // ------------------------------------------------------------------ building a puzzle
  // opts: { img, cols, rows, seed, save, progress }. img is a canvas.
  async function load(opts) {
    unload();
    const { img, cols, rows, seed } = opts;
    const W = img.width, H = img.height, n = cols * rows, pw = W / cols, ph = H / rows, big = Math.max(pw, ph);
    const cut = makeCut(cols, rows, seed);
    // phones get smaller sprite sheets, so a large photo in many pieces still fits in memory
    const budget = matchMedia('(pointer: coarse)').matches ? 7e6 : 14e6;
    const r1 = REACH * big + 2;
    const S = Math.min(1, Math.sqrt(budget / (n * (pw + 2 * r1) * (ph + 2 * r1))));
    const m = Math.ceil(REACH * big * S) + 2, cw = pw * S + 2 * m, ch = ph * S + 2 * m;
    const stepX = Math.ceil(cw) + 1, stepY = Math.ceil(ch) + 1;
    const perRow = Math.max(1, Math.floor(2048 / stepX)), per = perRow * Math.max(1, Math.floor(2048 / stepY));
    const Q = {
      img, W, H, cols, rows, n, pw, ph, cut, S, m, mw: m / S, cw, ch, stepX, stepY, perRow, per,
      ext: Math.max(W, H) * 0.7, pages: [], paths: new Array(n), edge: new Uint8Array(n),
      st: new Uint8Array(n), xs: new Float32Array(n), ys: new Float32Array(n), tray: [], order: [], placed: 0,
      board: document.createElement('canvas'), bctx: null,
    };
    Q.board.width = W; Q.board.height = H; Q.bctx = Q.board.getContext('2d');
    const bev = clamp(Math.min(pw, ph) * 0.014, 0.7, 2.2);
    let g = null, t0 = performance.now();
    for (let id = 0; id < n; id++) {
      const c = id % cols, r = (id / cols) | 0, k = id % per;
      if (k === 0) {
        const left = Math.min(per, n - id), pg = document.createElement('canvas');
        pg.width = Math.min(left, perRow) * stepX; pg.height = Math.ceil(left / perRow) * stepY;
        Q.pages.push(pg); g = pg.getContext('2d'); g.lineJoin = 'round';
      }
      const path = pieceOutline(new Path2D(), cut, c, r, pw, ph);
      Q.paths[id] = path;
      Q.edge[id] = c === 0 || r === 0 || c === cols - 1 || r === rows - 1 ? 1 : 0;
      g.save();
      g.translate((k % perRow) * stepX + m, ((k / perRow) | 0) * stepY + m); g.scale(S, S);
      // a pale rim, half of it outside the piece, so a dark piece still shows on the dark cloth
      g.lineWidth = Math.max(1.6 / S, bev * 0.9); g.strokeStyle = 'rgba(255,244,222,.34)'; g.stroke(path);
      g.clip(path);
      const x0 = Math.max(0, Math.floor(c * pw - Q.mw)), y0 = Math.max(0, Math.floor(r * ph - Q.mw));
      const x1 = Math.min(W, Math.ceil((c + 1) * pw + Q.mw)), y1 = Math.min(H, Math.ceil((r + 1) * ph + Q.mw));
      g.drawImage(img, x0, y0, x1 - x0, y1 - y0, x0 - c * pw, y0 - r * ph, x1 - x0, y1 - y0);
      // the bevel: the outline drawn again a little down and right shows only
      // inside the top and left edges, and the other way round for the shade
      g.lineWidth = bev * 1.5;
      g.translate(bev * 0.75, bev * 0.75); g.strokeStyle = 'rgba(255,250,235,.34)'; g.stroke(path);
      g.translate(-bev * 1.5, -bev * 1.5); g.strokeStyle = 'rgba(10,6,4,.36)'; g.stroke(path);
      g.translate(bev * 0.75, bev * 0.75); g.lineWidth = Math.max(1 / S, bev * 0.5); g.strokeStyle = 'rgba(24,16,10,.5)'; g.stroke(path);
      g.restore();
      if ((id & 15) === 15 && performance.now() - t0 > 14) {
        if (opts.progress) opts.progress(id / n);
        await tick(); t0 = performance.now();
      }
    }

    const s = opts.save;
    if (s && s.n === n && s.st && s.st.length === n) {
      Q.st.set(s.st); Q.xs.set(s.xs); Q.ys.set(s.ys);
      Q.tray = Array.from(s.tray).filter((id) => Q.st[id] === TRAY);
      Q.order = Array.from(s.order).filter((id) => Q.st[id] === LOOSE);
      // anything the save lost track of goes back on the tape
      const seen = new Uint8Array(n);
      for (const id of Q.tray) seen[id] = 1;
      for (const id of Q.order) seen[id] = 1;
      for (let id = 0; id < n; id++) {
        if (Q.st[id] === HOME) Q.placed++;
        else if (!seen[id]) { Q.st[id] = TRAY; Q.tray.push(id); }
      }
    } else {
      for (let id = 0; id < n; id++) Q.tray.push(id);
      for (let i = n - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0, t = Q.tray[i]; Q.tray[i] = Q.tray[j]; Q.tray[j] = t; }
    }
    P = Q;
    for (let id = 0; id < n; id++) if (P.st[id] === HOME) bake(id);
    listOld = true; scroll = 0; scrollV = 0; gone = 0; fin = null; held = null; gest = null; pts.clear();
    glides.length = fx.length = sparks.length = 0;
    arrange();
    Object.assign(cam, fitCam()); camTo = null;
    need = true;
  }

  function unload() {
    if (!P) return;
    for (const pg of P.pages) pg.width = pg.height = 0;
    P.board.width = P.board.height = 0;
    P = null; held = null; gest = null; fin = null; pts.clear();
    glides.length = fx.length = sparks.length = 0;
    need = true;
  }

  // Draws one piece from its sprite: x,y is where the corner of its cell goes
  // and s is pixels per world pixel.
  function sprite(g, id, x, y, s) {
    const k = id % P.per;
    g.drawImage(P.pages[(id / P.per) | 0], (k % P.perRow) * P.stepX, ((k / P.perRow) | 0) * P.stepY, P.cw, P.ch, x - P.mw * s, y - P.mw * s, (P.cw / P.S) * s, (P.ch / P.S) * s);
  }
  function shadow(g, x, y, s, lift) {
    const w = P.pw * s, h = P.ph * s;
    g.drawImage(shade, x - w * 0.44 + w * 0.03 * lift, y - h * 0.44 + h * 0.06 * lift, w * 1.88, h * 1.88);
  }
  const homeX = (id) => (id % P.cols) * P.pw, homeY = (id) => ((id / P.cols) | 0) * P.ph;
  function bake(id) { sprite(P.bctx, id, homeX(id), homeY(id), 1); }

  // ------------------------------------------------------------------ picking up and putting down
  function hitLoose(sx, sy, finger) {
    const [wx, wy] = toWorld(sx, sy), o = P.order, mw = P.mw;
    for (let i = o.length - 1; i >= 0; i--) {
      const id = o[i], lx = wx - P.xs[id], ly = wy - P.ys[id];
      if (lx < -mw || ly < -mw || lx > P.pw + mw || ly > P.ph + mw) continue;
      if (probe.isPointInPath(P.paths[id], lx, ly)) return id;
    }
    // small pieces are hard to hit, so a near miss takes the closest one
    const reach = (finger ? 24 : 8) / cam.z;
    let best = -1, bd = 1e9;
    for (let i = o.length - 1; i >= 0; i--) {
      const id = o[i], lx = wx - P.xs[id], ly = wy - P.ys[id];
      if (lx < -reach || ly < -reach || lx > P.pw + reach || ly > P.ph + reach) continue;
      const d = Math.hypot(lx - P.pw / 2, ly - P.ph / 2);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  function grab(id, x, y, gx, gy, s, lifts, pid) {
    P.st[id] = HELD;
    held = { id, x, y, gx, gy, s, lift: 0, lifts, t0: performance.now() };
    gest = { type: 'drag', pid };
    if (hooks.pick) hooks.pick();
    need = true;
  }

  // Where the held piece is drawn. A piece pulled off the tape by a finger
  // rides a little above it, so it can be seen, less so as it nears the tape.
  // A piece picked up from the table stays exactly where the finger took it.
  function heldSpot(h) {
    const cx = h.x - (h.gx - P.pw / 2) * h.s, cy = h.y - h.lift - (h.gy - P.ph / 2) * h.s;
    return { cx, cy, x: cx - (P.pw / 2) * h.s, y: cy - (P.ph / 2) * h.s };
  }
  function heldStep(dt) {
    const h = held, far = tray.vert ? tray.x - h.x : tray.y - h.y;
    const liftTo = h.lifts ? 46 * smooth(0, 70, gone < 1 ? far : 999) : 0;
    const k = 1 - Math.pow(0.0001, dt / 260);
    h.lift += (liftTo - h.lift) * k;
    const sp = heldSpot(h);
    h.s += ((inTray(sp.cx, sp.cy) ? tray.scale : cam.z) - h.s) * k;
    // near the rim of a zoomed-in view the table slides along under the piece
    if (cam.z > fitZ * 1.12 && !inTray(h.x, h.y) && performance.now() - h.t0 > 350) {
      const rim = 34, push = (d) => (d < rim ? (rim - Math.max(0, d)) / rim : 0);
      const dx = push(stage.x + stage.w - h.x) * (tray.vert ? 0 : 1) - push(h.x - stage.x);
      const dy = push(stage.y + stage.h - h.y) * (tray.vert ? 1 : 0) - push(h.y - hudH);
      if (dx || dy) { cam.x += (dx * 0.5 * dt) / cam.z; cam.y += (dy * 0.5 * dt) / cam.z; limitCam(); camTo = null; }
    }
  }

  function drop() {
    const h = held, id = h.id, sp = heldSpot(h);
    held = null; need = true;
    if (inTray(sp.cx, sp.cy)) {
      // back onto the tape, in front of the piece it was dropped on
      const l = shown(), i = slotAt(sp.cx, sp.cy);
      if (i >= l.length) P.tray.push(id); else P.tray.splice(P.tray.indexOf(l[i]), 0, id);
      P.st[id] = TRAY; listOld = true; limitScroll();
      if (hooks.back) hooks.back();
    } else {
      const [wcx, wcy] = toWorld(sp.cx, sp.cy);
      let x = wcx - P.pw / 2, y = wcy - P.ph / 2;
      const hx = homeX(id), hy = homeY(id), small = Math.min(P.pw, P.ph);
      const near = clamp(20 / cam.z, small * 0.3, small * 0.6);
      if (Math.hypot(x - hx, y - hy) < near) {
        // it counts as placed from this moment; the light comes when it has slid in
        P.st[id] = HOME; P.placed++;
        glides.push({ id, x0: x, y0: y, t0: performance.now(), dur: 140 });
      } else {
        const e = P.ext;
        x = clamp(x, -e, P.W + e - P.pw); y = clamp(y, -e, P.H + e - P.ph);
        P.xs[id] = x; P.ys[id] = y; P.st[id] = LOOSE; P.order.push(id);
        if (hooks.drop) hooks.drop();
      }
    }
    if (hooks.change) hooks.change();
  }

  function settle(id, now) {
    bake(id);
    fx.push({ id, t0: now });
    const small = Math.min(P.pw, P.ph), cx = homeX(id) + P.pw / 2, cy = homeY(id) + P.ph / 2;
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * 6.283, v = small * (0.6 + Math.random() * 1.4);
      sparks.push({ x: cx + Math.cos(a) * small * 0.3, y: cy + Math.sin(a) * small * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - small * 0.4, t0: now, life: 500 + Math.random() * 500, r: 0.6 + Math.random() });
    }
    if (hooks.snap) hooks.snap(P.placed, P.n);
    if (P.placed === P.n && !fin) finish(now);
  }

  // The last piece is in: the tape slides away, the seams melt into the
  // picture and a band of light crosses it.
  function finish(now) {
    fin = { t0: now, told: false };
    const was = gone; gone = 1; arrange(); camTo = fitCam(); gone = was; arrange();
    if (hooks.win) hooks.win();
  }

  // ------------------------------------------------------------------ input
  function down(e) {
    if (!P) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    const p = { x: e.clientX, y: e.clientY };
    pts.set(e.pointerId, p);
    if (hooks.touch) hooks.touch();
    if (gest && gest.type === 'drag') return;
    if (pts.size === 2) {
      if (gest && gest.timer) clearTimeout(gest.timer);
      const [a, b] = [...pts.values()];
      gest = { type: 'pinch', d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), z0: cam.z, w: toWorld((a.x + b.x) / 2, (a.y + b.y) / 2) };
      camTo = null;
      return;
    }
    if (pts.size > 2) return;
    const finger = e.pointerType !== 'mouse';
    if (inTray(p.x, p.y)) {
      const i = slotAt(p.x, p.y), l = shown(), id = !fin && i < l.length ? l[i] : -1;
      const g = { type: 'tray', pid: e.pointerId, x0: p.x, y0: p.y, id, mode: 'wait', finger, v: 0, lt: e.timeStamp, timer: 0 };
      // holding still on a piece also lifts it, for those who do not think to pull
      if (id >= 0 && finger) g.timer = setTimeout(() => { if (gest === g && g.mode === 'wait') fromTray(g, p.x, p.y); }, 280);
      gest = g; scrollV = 0;
      return;
    }
    const id = fin ? -1 : hitLoose(p.x, p.y, finger);
    if (id >= 0) {
      const [wx, wy] = toWorld(p.x, p.y);
      P.order.splice(P.order.indexOf(id), 1);
      grab(id, p.x, p.y, wx - P.xs[id], wy - P.ys[id], cam.z, false, e.pointerId);
    } else {
      gest = { type: 'pan', pid: e.pointerId, x0: p.x, y0: p.y, far: false, t0: e.timeStamp };
      camTo = null;
    }
  }

  function fromTray(g, x, y) {
    if (g.timer) clearTimeout(g.timer);
    const i = P.tray.indexOf(g.id);
    if (i < 0) return;
    P.tray.splice(i, 1); listOld = true;
    grab(g.id, x, y, P.pw / 2, P.ph / 2, tray.scale, g.finger, g.pid);
  }

  function move(e) {
    const p = pts.get(e.pointerId);
    if (!p || !P) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    const g = gest;
    if (!g) return;
    if (g.type === 'pinch') {
      if (pts.size < 2) return;
      const [a, b] = [...pts.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      cam.z = clamp((g.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0, zMin, zMax);
      cam.x = g.w[0] - (mx - stage.cx) / cam.z; cam.y = g.w[1] - (my - stage.cy) / cam.z;
      limitCam(); need = true;
      return;
    }
    if (g.pid !== e.pointerId) return;
    if (g.type === 'drag') { held.x = p.x; held.y = p.y; need = true; return; }
    if (g.type === 'pan') {
      if (Math.hypot(p.x - g.x0, p.y - g.y0) > 6) g.far = true;
      cam.x -= dx / cam.z; cam.y -= dy / cam.z; limitCam(); need = true;
      return;
    }
    if (g.type === 'tray') {
      const tx = p.x - g.x0, ty = p.y - g.y0;
      const run = tray.vert ? ty : tx, out = tray.vert ? -tx : -ty; // out: towards the table
      if (g.mode === 'wait') {
        if (g.id >= 0 && (g.finger ? out > 9 && out > Math.abs(run) : Math.hypot(tx, ty) > 4)) { fromTray(g, p.x, p.y); return; }
        if (Math.abs(run) > 7) { g.mode = 'scroll'; if (g.timer) clearTimeout(g.timer); }
        else return;
      }
      const d = tray.vert ? dy : dx, dt = Math.max(1, e.timeStamp - g.lt);
      scroll -= d; limitScroll();
      g.v = g.v * 0.6 + (-d / dt) * 0.4; g.lt = e.timeStamp;
      need = true;
    }
  }

  function up(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    const g = gest;
    if (!g || !P) return;
    if (g.type === 'pinch') {
      // the finger that stays goes on moving the table
      const rest = [...pts.entries()][0];
      gest = rest ? { type: 'pan', pid: rest[0], x0: rest[1].x, y0: rest[1].y, far: true, t0: e.timeStamp } : null;
      return;
    }
    if (g.pid !== e.pointerId) return;
    gest = null;
    if (g.type === 'drag') { if (held) drop(); return; }
    if (g.type === 'tray') {
      if (g.timer) clearTimeout(g.timer);
      if (g.mode === 'scroll' && e.timeStamp - g.lt < 80) scrollV = clamp(g.v, -4, 4);
      return;
    }
    if (g.type === 'pan' && !g.far && e.timeStamp - g.t0 < 300) {
      // two quick taps on bare table: the whole frame, or closer in around the taps
      const t = lastTap; lastTap = { x: g.x0, y: g.y0, t: e.timeStamp };
      if (t && e.timeStamp - t.t < 340 && Math.hypot(t.x - g.x0, t.y - g.y0) < 30) {
        lastTap = null;
        if (cam.z > fitZ * 1.15 || cam.z < fitZ * 0.9) camTo = fitCam();
        else { const [wx, wy] = toWorld(g.x0, g.y0), z = Math.min(zMax, fitZ * 2.4); camTo = { x: clamp(wx, 0, P.W), y: clamp(wy, 0, P.H), z }; }
      }
    }
  }

  function wheel(e) {
    if (!P) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : 1;
    if (inTray(e.clientX, e.clientY)) {
      scroll += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit; scrollV = 0; limitScroll(); need = true;
    } else zoomAt(e.clientX, e.clientY, cam.z * Math.exp(-clamp(e.deltaY * unit, -160, 160) * (e.ctrlKey ? 0.012 : 0.0024)));
  }

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('resize', measure);

  // ------------------------------------------------------------------ drawing
  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    if (!P) return;
    const z = cam.z, ox = stage.cx - cam.x * z, oy = stage.cy - cam.y * z;
    const { W, H, pw, ph } = P, bw = W * z, bh = H * z;

    ctx.save();
    if (gone < 1) { ctx.beginPath(); ctx.rect(0, 0, tray.vert ? tray.x : vw, tray.vert ? vh : tray.y); ctx.clip(); }

    // the frame: a shallow dark tray with a fine gold line around it
    ctx.fillStyle = 'rgba(3,9,13,.5)'; ctx.fillRect(ox, oy, bw, bh);
    let gr = ctx.createLinearGradient(0, oy, 0, oy + 14);
    gr.addColorStop(0, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(ox, oy, bw, 14);
    gr = ctx.createLinearGradient(ox, 0, ox + 12, 0);
    gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(ox, oy, 12, bh);
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(246,213,138,.6)'; ctx.strokeRect(ox - 4, oy - 4, bw + 8, bh + 8);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(234,223,198,.16)'; ctx.strokeRect(ox - 9, oy - 9, bw + 18, bh + 18);

    if (ghost && !fin) { ctx.globalAlpha = 0.3; ctx.drawImage(P.img, ox, oy, bw, bh); ctx.globalAlpha = 1; }
    ctx.drawImage(P.board, ox, oy, bw, bh);

    // loose pieces, oldest first; the ones off screen are skipped
    const o = P.order, mz = P.mw * z, shade1 = Math.max(pw, ph) * z > 13;
    const x0 = -pw * z - mz, y0 = -ph * z - mz, x1 = vw + mz, y1 = vh + mz;
    for (let i = 0; i < o.length; i++) {
      const id = o[i], x = ox + P.xs[id] * z, y = oy + P.ys[id] * z;
      if (x < x0 || y < y0 || x > x1 || y > y1) continue;
      if (shade1) shadow(ctx, x, y, z, 1);
      sprite(ctx, id, x, y, z);
    }

    // pieces sliding the last bit into place
    for (let i = glides.length - 1; i >= 0; i--) {
      const g = glides[i], k = clamp((now - g.t0) / g.dur, 0, 1), e = ease(k);
      if (k >= 1) { glides.splice(i, 1); settle(g.id, now); continue; }
      sprite(ctx, g.id, ox + (g.x0 + (homeX(g.id) - g.x0) * e) * z, oy + (g.y0 + (homeY(g.id) - g.y0) * e) * z, z);
    }

    // the light a piece gives off when it lands
    if (fx.length || sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i], k = (now - f.t0) / 720;
        if (k >= 1) { fx.splice(i, 1); continue; }
        const q = 1 - k;
        ctx.save();
        ctx.translate(ox + homeX(f.id) * z, oy + homeY(f.id) * z); ctx.scale(z, z);
        ctx.globalAlpha = q * q * 0.62; ctx.fillStyle = '#fff1c8'; ctx.fill(P.paths[f.id]);
        ctx.globalAlpha = q; ctx.strokeStyle = '#ffdf9a'; ctx.lineWidth = (1.5 + 5 * k) / z; ctx.shadowColor = '#ffc860'; ctx.shadowBlur = 16 * dpr; ctx.stroke(P.paths[f.id]);
        ctx.restore();
        // a ring opening out from the middle of the piece
        const cx = ox + (homeX(f.id) + pw / 2) * z, cy = oy + (homeY(f.id) + ph / 2) * z, rr = Math.max(pw, ph) * z * (0.4 + 1.3 * ease(k));
        ctx.globalAlpha = q * q * 0.5; ctx.lineWidth = 1 + 3 * q; ctx.strokeStyle = '#ffe9b8';
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 6.2832); ctx.stroke();
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i], k = (now - s.t0) / s.life;
        if (k >= 1) { sparks.splice(i, 1); continue; }
        const t = (now - s.t0) / 1000, x = ox + (s.x + s.vx * t * (1 - k * 0.5)) * z, y = oy + (s.y + s.vy * t) * z;
        ctx.globalAlpha = (1 - k) * 0.9; ctx.fillStyle = '#ffe6ae';
        ctx.beginPath(); ctx.arc(x, y, s.r * (1.4 - k) + 0.4, 0, 6.2832); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    if (fin) finale(now, ox, oy, bw, bh);
    ctx.restore();

    if (gone < 1) drawTray();

    if (held) {
      const sp = heldSpot(held);
      ctx.globalAlpha = 0.85; shadow(ctx, sp.x, sp.y, held.s, 2.2); ctx.globalAlpha = 1;
      sprite(ctx, held.id, sp.x, sp.y, held.s);
    }
  }

  function drawTray() {
    const { x, y, w, h, vert, slot } = tray;
    let gr = vert ? ctx.createLinearGradient(x, 0, x + w, 0) : ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, 'rgba(24,36,42,.86)'); gr.addColorStop(1, 'rgba(13,21,27,.95)');
    ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(246,213,138,.38)';
    if (vert) ctx.fillRect(x, y, 1, h); else ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = 'rgba(234,223,198,.07)';
    if (vert) ctx.fillRect(x + 1, y, 1, h); else ctx.fillRect(x, y + 1, w, 1);

    const l = shown(), len = trayLen(), s = tray.scale;
    ctx.save();
    ctx.beginPath(); ctx.rect(vert ? x - 8 : x, vert ? y : y - 8, vert ? w + 8 : w, vert ? h : h + 8); ctx.clip();
    const first = Math.max(0, Math.floor((scroll - tray.pad) / slot) - 1) * tray.rows;
    const last = Math.min(l.length, (Math.ceil((scroll + len) / slot) + 1) * tray.rows);
    for (let i = first; i < last; i++) {
      const [cx, cy] = slotCentre(i), px = cx - (P.pw / 2) * s, py = cy - (P.ph / 2) * s;
      ctx.globalAlpha = 0.6; shadow(ctx, px, py, s, 0.8); ctx.globalAlpha = 1;
      sprite(ctx, l[i], px, py, s);
    }
    ctx.restore();

    // the ends fade out where there is more to scroll to, and a thin line shows how far along we are
    const m = maxScroll();
    if (m > 0) {
      const fade = (a, b, on) => {
        if (!on) return;
        gr = vert ? ctx.createLinearGradient(0, a, 0, b) : ctx.createLinearGradient(a, 0, b, 0);
        gr.addColorStop(0, 'rgba(16,25,31,.94)'); gr.addColorStop(1, 'rgba(16,25,31,0)');
        ctx.fillStyle = gr;
        if (vert) ctx.fillRect(x + 2, Math.min(a, b), w, Math.abs(b - a)); else ctx.fillRect(Math.min(a, b), y + 2, Math.abs(b - a), h);
      };
      const a0 = vert ? y : x;
      fade(a0, a0 + 26, scroll > 2); fade(a0 + len, a0 + len - 26, scroll < m - 2);
      const bar = Math.max(24, (len * len) / (len + m)), at = (scroll / m) * (len - bar - 8) + 4;
      ctx.fillStyle = 'rgba(246,213,138,.45)';
      if (vert) ctx.fillRect(x + 3, y + at, 2, bar); else ctx.fillRect(x + at, y + 3, bar, 2);
    }
  }

  function finale(now, ox, oy, bw, bh) {
    const t = (now - fin.t0) / 1000;
    ctx.globalAlpha = smooth(0.3, 1.9, t); ctx.drawImage(P.img, ox, oy, bw, bh); ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, bw, bh); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    // one bright band at the start, then a faint one every few seconds for as long as the picture is looked at
    const band = (k, a) => {
      if (k <= 0 || k >= 1) return;
      const d = bw + bh, c = -0.3 * d + k * 1.6 * d, wd = d * 0.22;
      const g = ctx.createLinearGradient(ox + c - wd, oy, ox + c + wd, oy + wd * 0.6);
      g.addColorStop(0, 'rgba(255,236,190,0)'); g.addColorStop(0.5, `rgba(255,240,205,${a})`); g.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = g; ctx.fillRect(ox, oy, bw, bh);
    };
    band((t - 0.5) / 1.7, 0.5);
    if (t > 4) band(((t - 4) % 8) / 2.6, 0.13);
    ctx.restore();
    const glow = smooth(0, 1, t) * (0.55 + 0.25 * Math.sin(t * 1.3));
    ctx.save();
    ctx.shadowColor = 'rgba(255,205,120,.9)'; ctx.shadowBlur = 26 * dpr; ctx.lineWidth = 2; ctx.strokeStyle = `rgba(255,226,160,${glow})`;
    ctx.strokeRect(ox - 4, oy - 4, bw + 8, bh + 8);
    ctx.restore();
    // motes of light lift off the frame
    if (t < 3.2 && sparks.length < 90) {
      for (let i = 0; i < 2; i++) {
        const u = Math.random(), sidePick = Math.random() < bw / (bw + bh), sm = Math.min(P.pw, P.ph);
        const x = sidePick ? u * P.W : Math.random() < 0.5 ? 0 : P.W, y = sidePick ? (Math.random() < 0.5 ? 0 : P.H) : u * P.H;
        sparks.push({ x, y, vx: (Math.random() - 0.5) * sm * 2, vy: -sm * (0.5 + Math.random() * 2) * (fitZ / cam.z), t0: now, life: 900 + Math.random() * 900, r: 0.8 + Math.random() * 1.4 });
      }
    }
    if (!fin.told && t > 2.3) { fin.told = true; if (hooks.shown) hooks.shown(); }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!P) { if (need) { need = false; draw(now); } return; }
    const dt = Math.min(60, now - lastT || 16); lastT = now;
    let busy = false;
    if (scrollV && !(gest && gest.type === 'tray')) {
      scroll += scrollV * dt; scrollV *= Math.pow(0.996, dt); limitScroll();
      if (Math.abs(scrollV) < 0.02) scrollV = 0;
      busy = true;
    }
    if (camTo) {
      const k = 1 - Math.pow(0.002, dt / 420);
      cam.x += (camTo.x - cam.x) * k; cam.y += (camTo.y - cam.y) * k; cam.z *= Math.pow(camTo.z / cam.z, k);
      if (Math.abs(camTo.z / cam.z - 1) < 0.002 && Math.abs(camTo.x - cam.x) * cam.z < 0.5 && Math.abs(camTo.y - cam.y) * cam.z < 0.5) { Object.assign(cam, camTo); camTo = null; }
      busy = true;
    }
    if (fin && gone < 1) { gone = Math.min(1, gone + dt / 700); const c = camTo; arrange(); camTo = c; busy = true; }
    if (held) { heldStep(dt); busy = true; }
    if (busy || need || glides.length || fx.length || sparks.length || fin) { need = false; draw(now); }
  }
  measure();
  requestAnimationFrame(frame);

  return {
    load, unload,
    get on() { return !!P; },
    get placed() { return P ? P.placed : 0; },
    get n() { return P ? P.n : 0; },
    get done() { return !!fin; },
    setGhost(v) { ghost = !!v; need = true; },
    setEdges(v) { edgesOnly = !!v; listOld = true; scroll = 0; scrollV = 0; need = true; },
    fit() { if (P) camTo = fitCam(); },
    // every loose piece goes back on the tape, at its front
    sweep() {
      if (!P || fin || !P.order.length) return 0;
      const k = P.order.length;
      for (const id of P.order) P.st[id] = TRAY;
      P.tray = P.order.reverse().concat(P.tray); P.order = [];
      listOld = true; scroll = 0; scrollV = 0; need = true;
      if (hooks.change) hooks.change();
      return k;
    },
    // what has to be kept to carry on later; a piece in the hand counts as on the tape
    snapshot() {
      if (!P || fin) return null;
      const st = P.st.slice(), t = P.tray.slice();
      if (held) { st[held.id] = TRAY; t.unshift(held.id); }
      return { n: P.n, st, xs: P.xs.slice(), ys: P.ys.slice(), tray: Uint16Array.from(t), order: Uint16Array.from(P.order), placed: P.placed };
    },
    // for ?debug: puts the next k pieces in their places
    solve(k) {
      if (!P || fin) return;
      const now = performance.now();
      for (let id = 0; id < P.n && k > 0; id++) {
        if (P.st[id] === HOME || P.st[id] === HELD) continue;
        if (P.st[id] === TRAY) P.tray.splice(P.tray.indexOf(id), 1); else P.order.splice(P.order.indexOf(id), 1);
        P.st[id] = HOME; P.placed++; k--;
        glides.push({ id, x0: homeX(id), y0: homeY(id) - P.ph, t0: now, dur: 140 });
      }
      listOld = true; limitScroll(); need = true;
      if (hooks.change) hooks.change();
    },
    // for ?debug: throws k pieces from the tape onto the table
    scatter(k) {
      if (!P || fin) return;
      while (k-- > 0 && P.tray.length) {
        const id = P.tray.pop();
        P.xs[id] = -P.ext + Math.random() * (P.W + 2 * P.ext - P.pw); P.ys[id] = P.H + Math.random() * (P.ext - P.ph);
        P.st[id] = LOOSE; P.order.push(id);
      }
      listOld = true; limitScroll(); need = true;
    },
    view: () => ({ cam: { ...cam }, stage: { ...stage }, tray: { ...tray }, fitZ, scroll }),
  };
}
