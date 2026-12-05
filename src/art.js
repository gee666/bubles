// The moving pictures on the game cards, drawn with the 2D canvas. Each entry
// is a factory: it gets the game entry and returns draw(ctx, w, h, t), called
// every frame while the card is on screen. w and h are in CSS pixels; the
// context is already scaled for the screen's pixel density.

const TAU = Math.PI * 2;

export function artFor(game) {
  return (ART[game.id] || plain)(game);
}

const ART = { bubbles, foxfire };

// ------------------------------------------------------------- Bubbles
// A little board of orbs hanging in a dusk sky. The guide dots sweep, a shot
// flies up, lands with a splash, and the next orb rolls into the nest.
function bubbles() {
  // madder, ochre, moss, slate, plum, bone: the game's six paints
  const PAL = [[10, 52, 47], [42, 64, 56], [96, 28, 40], [204, 38, 48], [314, 25, 37], [44, 36, 83]];
  const hsl = (c, dl = 0, a = 1) => `hsla(${c[0]},${c[1]}%,${Math.max(0, Math.min(100, c[2] + dl))}%,${a})`;
  let rng = 7;
  const rand = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  const COLS = 8, ROWS = 4;
  const grid = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - (r % 2); c++) {
    // the lower rows thin out so the board looks played
    if (r >= 2 && rand() < (r - 1) * 0.3) continue;
    grid.push({ r, c, k: (rand() * 6) | 0, ph: rand() * TAU });
  }
  let size = 0, R = 0, sprites = [];
  let shot = { k: 1, next: 3 }, splash = [];
  let cycle = -1;

  function sprite(k, r, dpr) {
    const s = Math.ceil(r * 2.6 * dpr), cv = document.createElement('canvas');
    cv.width = cv.height = s;
    const g = cv.getContext('2d'), m = s / 2, rr = r * dpr;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(m + rr * 0.12, m + rr * 0.2, rr, rr * 0.96, 0, 0, TAU); g.fill();
    const c = PAL[k], gr = g.createRadialGradient(m - rr * 0.38, m - rr * 0.42, rr * 0.08, m, m, rr);
    gr.addColorStop(0, hsl(c, 22)); gr.addColorStop(0.5, hsl(c, 0)); gr.addColorStop(1, hsl(c, -20));
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, rr, 0, TAU); g.fill();
    // a faint knit: rows of stitches across the orb
    g.save(); g.beginPath(); g.arc(m, m, rr, 0, TAU); g.clip();
    g.strokeStyle = hsl(c, -14, 0.35); g.lineWidth = Math.max(1, rr * 0.07);
    for (let y = -rr; y < rr; y += rr * 0.32) for (let x = -rr; x < rr; x += rr * 0.3) {
      g.beginPath(); g.moveTo(m + x, m + y); g.lineTo(m + x + rr * 0.15, m + y + rr * 0.16); g.lineTo(m + x + rr * 0.3, m + y); g.stroke();
    }
    g.restore();
    g.strokeStyle = 'rgba(244,236,216,.75)'; g.lineWidth = rr * 0.16; g.lineCap = 'round';
    g.beginPath(); g.arc(m, m, rr * 0.66, Math.PI * 1.08, Math.PI * 1.42); g.stroke();
    g.strokeStyle = 'rgba(20,14,12,.55)'; g.lineWidth = Math.max(1, rr * 0.06);
    g.beginPath(); g.arc(m, m, rr * 0.97, 0, TAU); g.stroke();
    return cv;
  }

  function hills(ctx, w, h, base, amp, f, col, t) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base + Math.sin(x * f + 1.7) * amp + Math.sin(x * f * 2.7 + t * 0.05) * amp * 0.35);
    ctx.lineTo(w, h); ctx.fill();
  }

  // the guide path: straight up at angle a, bouncing off the side walls, until it reaches the board
  function path(a, x0, y0, w, top) {
    const pts = [[x0, y0]];
    let x = x0, y = y0, dx = Math.cos(a), dy = Math.sin(a);
    for (let i = 0; i < 3; i++) {
      const tw = dx > 0 ? (w - R - x) / dx : dx < 0 ? (R - x) / dx : 1e9, tt = (top - y) / dy;
      if (tt <= tw) { pts.push([x + dx * tt, top]); break; }
      x += dx * tw; y += dy * tw; pts.push([x, y]); dx = -dx;
    }
    return pts;
  }
  function along(pts, d) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
      if (d <= l) return [ax + ((bx - ax) * d) / l, ay + ((by - ay) * d) / l];
      d -= l;
    }
    return pts[pts.length - 1];
  }
  const total = (pts) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

  return function draw(ctx, w, h, t) {
    const dpr = ctx.getTransform().a;
    if (size !== w * 1000 + dpr) {
      size = w * 1000 + dpr; R = w / (COLS * 2 + 1.4);
      sprites = PAL.map((_, k) => sprite(k, R, dpr));
    }
    // dusk sky with a low sun
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1d2236'); sky.addColorStop(0.45, '#4a3d58'); sky.addColorStop(0.78, '#b0705a'); sky.addColorStop(1, '#e0a46a');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    const sun = ctx.createRadialGradient(w * 0.72, h * 0.8, 0, w * 0.72, h * 0.8, w * 0.42);
    sun.addColorStop(0, 'rgba(255,214,150,.75)'); sun.addColorStop(0.25, 'rgba(255,170,110,.3)'); sun.addColorStop(1, 'rgba(255,150,100,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
    hills(ctx, w, h, h * 0.83, h * 0.035, 0.018, 'rgba(58,40,60,.85)', t);
    hills(ctx, w, h, h * 0.9, h * 0.03, 0.03, '#1f1822', t);

    const pad = (w - (COLS * 2 * R)) / 2, RH = R * 1.74;
    const cx = (r, c) => pad + R + c * 2 * R + (r % 2) * R, cy = (r) => R * 1.15 + r * RH;
    let low = 0;
    for (const o of grid) {
      const x = cx(o.r, o.c) + Math.sin(t * 0.9 + o.ph) * R * 0.05, y = cy(o.r) + Math.sin(t * 1.3 + o.ph) * R * 0.07;
      ctx.drawImage(sprites[o.k], x - R * 1.3, y - R * 1.3, R * 2.6, R * 2.6);
      low = Math.max(low, cy(o.r));
    }

    // one shot every few seconds: aim, fly, splash
    const P = 3.6, k = Math.floor(t / P), u = t / P - k;
    if (k !== cycle) { cycle = k; shot.k = shot.next; shot.next = (shot.k + 1 + ((k * 7) % 5)) % 6; }
    const x0 = w / 2, y0 = h - R * 2.1;
    const a = -Math.PI / 2 + Math.sin(k * 2.1 + 0.6) * 0.55 + Math.sin(t * 1.1) * 0.06 * (u < 0.6 ? 1 : 0);
    const pts = path(a, x0, y0, w, low + RH * 0.9), len = total(pts);
    if (u < 0.6) {
      ctx.fillStyle = 'rgba(244,236,216,.7)';
      const n = Math.floor(len / (R * 0.9));
      for (let i = 1; i < n; i++) {
        const [px, py] = along(pts, i * R * 0.9 + ((t * R * 2.4) % (R * 0.9)));
        ctx.beginPath(); ctx.arc(px, py, R * 0.12 * (1 - i / n * 0.5), 0, TAU); ctx.fill();
      }
      ctx.drawImage(sprites[shot.k], x0 - R * 1.3, y0 - R * 1.3, R * 2.6, R * 2.6);
    } else if (u < 0.75) {
      const [px, py] = along(pts, (len * (u - 0.6)) / 0.15);
      ctx.drawImage(sprites[shot.k], px - R * 1.3, py - R * 1.3, R * 2.6, R * 2.6);
    } else {
      const e = (u - 0.75) / 0.25, [px, py] = pts[pts.length - 1];
      if (!splash.length || splash.k !== k) {
        splash = Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * TAU + Math.random() * 0.3, v: 0.6 + Math.random() * 0.8, s: 0.12 + Math.random() * 0.14 }));
        splash.k = k;
      }
      ctx.fillStyle = hsl(PAL[shot.k], 6, 0.85 * (1 - e));
      for (const p of splash) {
        ctx.beginPath(); ctx.arc(px + Math.cos(p.a) * p.v * R * 2.6 * e, py + Math.sin(p.a) * p.v * R * 2.6 * e + e * e * R, R * p.s * (1.4 - e), 0, TAU); ctx.fill();
      }
      ctx.strokeStyle = hsl(PAL[shot.k], 20, 0.6 * (1 - e)); ctx.lineWidth = R * 0.12;
      ctx.beginPath(); ctx.arc(px, py, R * (0.8 + e * 1.8), 0, TAU); ctx.stroke();
      // the next orb rolls into the nest
      const s = Math.min(1, e * 1.6);
      ctx.drawImage(sprites[shot.next], x0 - R * 1.3 * s, y0 - R * 1.3 * s, R * 2.6 * s, R * 2.6 * s);
    }
  };
}

// ------------------------------------------------------------- Foxfire
// A night forest. Four wisps wait in a row, a fifth melts and flows round the
// corner to join them, and all five go up as fireflies. A fox sleeps through it.
function foxfire() {
  const PAL = [['#ffe0a8', '#ff7f4f', '#b0342c'], ['#daf5ff', '#58b6f5', '#2259b4'], ['#e6ffb4', '#8ed65c', '#35853c'], ['#eedaff', '#a878ee', '#5636a4'], ['#fff8c8', '#ffcf4d', '#c48216'], ['#ffe4ec', '#ff8fb4', '#bf4478']];
  const ease = (x) => x * x * (3 - 2 * x), cl = (x) => Math.max(0, Math.min(1, x));
  let key = 0, R = 0, sprites = [], trunks = [];
  const flies = Array.from({ length: 9 }, (_, i) => ({ x: (i * 0.618) % 1, y: 0.15 + ((i * 0.37) % 0.7), ph: i * 2.4 }));

  function sprite(c, dpr) {
    const s = Math.ceil(R * 2.4 * dpr), cv = document.createElement('canvas');
    cv.width = cv.height = s;
    const g = cv.getContext('2d'), m = s / 2, r = R * dpr;
    const gr = g.createRadialGradient(m - r * 0.34, m - r * 0.4, r * 0.05, m, m, r);
    gr.addColorStop(0, c[0]); gr.addColorStop(0.42, c[1]); gr.addColorStop(1, c[2]);
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, r, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(m - r * 0.42, m - r * 0.5, r * 0.22, r * 0.12, -0.7, 0, TAU); g.fill();
    return cv;
  }
  function wisp(ctx, k, x, y, s, happy, t) {
    if (s <= 0.02) return;
    const r = R * s, sq = 1 + Math.sin(t * 2 + x) * 0.03;
    ctx.save(); ctx.translate(x, y + r); ctx.scale(1 / sq, sq); ctx.translate(0, -r);
    ctx.drawImage(sprites[k], -r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
    ctx.fillStyle = ctx.strokeStyle = '#1b1422'; ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    for (const e of [-1, 1]) {
      ctx.beginPath();
      if (happy) { ctx.arc(e * r * 0.3, r * 0.05, r * 0.1, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); } else { ctx.ellipse(e * r * 0.3, 0, r * 0.1, r * 0.13, 0, 0, TAU); ctx.fill(); }
    }
    ctx.beginPath(); ctx.arc(0, r * 0.19, r * 0.085, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    ctx.restore();
  }
  function glow(ctx, x, y, r, col, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
  }
  function fox(ctx, x, y, s, t) {
    const b = 1 + Math.sin(t * 1.5) * 0.025;
    ctx.fillStyle = 'rgba(2,6,12,.45)'; ctx.beginPath(); ctx.ellipse(x, y, s * 0.62, s * 0.08, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c9703d'; ctx.beginPath(); ctx.ellipse(x, y - s * 0.2 * b, s * 0.46, s * 0.21 * b, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e08a4c'; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.ellipse(x - s * 0.02, y - s * 0.33 * b, s * 0.3, s * 0.05, -0.05, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    // the head rests on the ground, facing left
    const hx = x - s * 0.42, hy = y - s * 0.15;
    for (const [ex, c] of [[0.1, '#8c4a2c'], [0.0, '#c9703d']]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(hx + s * (ex - 0.02), hy - s * 0.08); ctx.lineTo(hx + s * (ex + 0.07), hy - s * 0.3); ctx.lineTo(hx + s * (ex + 0.13), hy - s * 0.07); ctx.fill();
      ctx.fillStyle = '#2a1b1d'; ctx.beginPath(); ctx.moveTo(hx + s * (ex + 0.035), hy - s * 0.2); ctx.lineTo(hx + s * (ex + 0.07), hy - s * 0.3); ctx.lineTo(hx + s * (ex + 0.1), hy - s * 0.19); ctx.fill();
    }
    ctx.fillStyle = '#c9703d'; ctx.beginPath(); ctx.arc(hx + s * 0.04, hy, s * 0.14, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(hx - s * 0.02, hy - s * 0.1); ctx.lineTo(hx - s * 0.24, hy + s * 0.07); ctx.lineTo(hx + s * 0.02, hy + s * 0.13); ctx.fill();
    ctx.fillStyle = '#efdfc4'; ctx.beginPath(); ctx.moveTo(hx - s * 0.24, hy + s * 0.07); ctx.quadraticCurveTo(hx - s * 0.05, hy + s * 0.02, hx + s * 0.14, hy + s * 0.07); ctx.lineTo(hx + s * 0.04, hy + s * 0.14); ctx.fill();
    ctx.fillStyle = '#120c0e'; ctx.beginPath(); ctx.arc(hx - s * 0.235, hy + s * 0.065, s * 0.028, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#120c0e'; ctx.lineWidth = Math.max(1, s * 0.016); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(hx - s * 0.03, hy - s * 0.035, s * 0.03, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
    // the brush curls round in front, cream at the tip
    ctx.strokeStyle = '#c9703d'; ctx.lineWidth = s * 0.17;
    ctx.beginPath(); ctx.moveTo(x + s * 0.4, y - s * 0.16); ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.02, x + s * 0.06, y - s * 0.07); ctx.stroke();
    ctx.strokeStyle = '#efdfc4'; ctx.lineWidth = s * 0.13;
    ctx.beginPath(); ctx.moveTo(x + s * 0.02, y - s * 0.075); ctx.lineTo(x - s * 0.12, y - s * 0.07); ctx.stroke();
  }

  return function draw(ctx, w, h, t) {
    const dpr = ctx.getTransform().a;
    if (key !== w * 1000 + dpr) {
      key = w * 1000 + dpr; R = w / 19;
      sprites = PAL.map((c) => sprite(c, dpr));
      trunks = Array.from({ length: 11 }, (_, i) => ({ x: ((i * 0.618 + 0.07) % 1) * w, wd: w * (0.018 + ((i * 7) % 5) * 0.009), far: i % 3 !== 0 }));
    }
    const hz = h * 0.76;
    const sky = ctx.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#060a18'); sky.addColorStop(0.5, '#0f2640'); sky.addColorStop(1, '#2c5a62');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    glow(ctx, w * 0.17, h * 0.2, w * 0.4, 'rgba(160,205,240,.55)', 0.8 + 0.1 * Math.sin(t * 0.4));
    ctx.fillStyle = '#eef4fb'; ctx.beginPath(); ctx.arc(w * 0.17, h * 0.2, w * 0.06, 0, TAU); ctx.fill();
    for (const far of [true, false]) for (const tr of trunks) if (tr.far === far) {
      ctx.fillStyle = far ? '#1d3d4f' : '#0e2132';
      const wd = tr.wd * (far ? 1 : 1.8);
      ctx.beginPath(); ctx.moveTo(tr.x - wd * 1.5, hz + 3); ctx.quadraticCurveTo(tr.x - wd / 2, hz - wd * 2, tr.x - wd * 0.4, 0); ctx.lineTo(tr.x + wd * 0.4, 0); ctx.quadraticCurveTo(tr.x + wd / 2, hz - wd * 2, tr.x + wd * 1.5, hz + 3); ctx.fill();
    }
    const gr = ctx.createLinearGradient(0, hz - 4, 0, h);
    gr.addColorStop(0, '#1d4447'); gr.addColorStop(1, '#0a181c');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, hz);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, hz + Math.sin(x * 0.03 + 1) * 2.5);
    ctx.lineTo(w, h); ctx.fill();
    // mist along the ground
    for (let i = 0; i < 3; i++) glow(ctx, ((t * (6 + i * 3) + i * w * 0.4) % (w * 1.6)) - w * 0.3, hz - 4 + i * 5, w * 0.34, 'rgba(150,205,215,.5)', 0.22);

    // one line every few seconds
    const P = 7, n = Math.floor(t / P), u = t / P - n, k = n % PAL.length, d = R * 2.5;
    const y = h * 0.47, x0 = w / 2 - d * 2, sx = x0 + d * 5.4, sy = y - d * 1.25;
    const born = ease(cl(u / 0.08)), at = (i) => 0.58 + i * 0.022;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) if (u < at(i) + 0.03) glow(ctx, x0 + i * d, y, R * 2.3, PAL[k][1], 0.4 * born);
    for (const [i, kk, gx, gy] of [[0, 1, 0.5, 1.15], [1, 3, 3.2, -1.2], [2, 5, 1.4, -1.25]]) glow(ctx, x0 + gx * d, y + gy * d, R * 2.2, PAL[(k + kk) % 6][1], 0.38);
    ctx.globalCompositeOperation = 'source-over';
    for (const [kk, gx, gy] of [[1, 0.5, 1.15], [3, 3.2, -1.2], [5, 1.4, -1.25]]) wisp(ctx, (k + kk) % 6, x0 + gx * d, y + gy * d, 1, false, t + kk);
    for (let i = 0; i < 4; i++) {
      const e = cl((u - at(i)) / 0.03);
      if (e < 1) wisp(ctx, k, x0 + i * d, y, born * (1 + 0.3 * e), u > 0.5, t);
    }
    // the fifth: waits, then pours along the top and down into place
    const tx = x0 + 4 * d, len = (sx - tx) + (y - sy);
    const pos = (s) => (s < sx - tx ? [sx - s, sy] : [tx, sy + (s - (sx - tx))]);
    if (u < 0.3) {
      const b = u > 0.1 ? Math.abs(Math.sin((u - 0.1) * P * 6)) : 0;
      wisp(ctx, k, sx, sy - b * R * 0.3, born, false, t);
    } else if (u < 0.5) {
      const q = (u - 0.3) / 0.2, sH = len * ease(q), sT = len * ease(cl((q - 0.25) / 0.75));
      for (const [c, grow] of [[PAL[k][2], R * 0.08], [PAL[k][1], 0]]) {
        ctx.fillStyle = c; ctx.beginPath();
        for (let s = sT; s <= sH; s += 1.5) {
          const f = (s - sT) / Math.max(1, sH - sT), [px, py] = pos(s), r = R * (0.3 + 0.4 * f * f) * (1 - 0.3 * Math.sin(Math.PI * f)) + grow;
          ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, TAU);
        }
        ctx.fill();
      }
      const [px, py] = pos(sH);
      wisp(ctx, k, px, py - R * 0.25, 0.75, true, t);
    } else {
      const e = cl((u - at(4)) / 0.03);
      if (e < 1) wisp(ctx, k, tx, y, 1 + 0.3 * e, true, t);
    }
    // set free
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const e = cl((u - at(i) - 0.03) / 0.36);
      if (e > 0 && e < 1) glow(ctx, x0 + i * d + Math.sin(e * 7 + i) * R * 0.6, y - e * e * h * 0.42, R * (0.9 + 1.4 * (1 - e)), PAL[k][1], (1 - e) * 0.95);
    }
    for (const f of flies) glow(ctx, (f.x + Math.sin(t * 0.3 + f.ph) * 0.05) * w, (f.y + Math.cos(t * 0.23 + f.ph) * 0.05) * h, R * 0.5, '#f6e58a', 0.35 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.3 + f.ph), 2));
    ctx.globalCompositeOperation = 'source-over';
    fox(ctx, w * 0.78, h * 0.93, w * 0.26, t);
  };
}

// ------------------------------------------------------------- any other game
// Soft blots of the game's colours and the first letter of its name.
function plain(game) {
  const cols = game.colors && game.colors.length ? game.colors : ['#b5523f', '#d9a646', '#4d8bb0'];
  return function draw(ctx, w, h, t) {
    ctx.fillStyle = '#17161f'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    cols.forEach((c, i) => {
      const x = w * (0.5 + 0.32 * Math.sin(t * 0.3 + i * 2.1)), y = h * (0.5 + 0.28 * Math.cos(t * 0.23 + i * 1.7)), r = w * 0.45;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c + '88'); g.addColorStop(1, c + '00');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(244,236,216,.9)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `italic 600 ${h * 0.5}px 'Cormorant Garamond', Georgia, serif`;
    ctx.fillText(game.name[0], w / 2, h * 0.52);
  };
}
