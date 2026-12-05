// The moving pictures on the game cards, drawn with the 2D canvas. Each entry
// is a factory: it gets the game entry and returns draw(ctx, w, h, t), called
// every frame while the card is on screen. w and h are in CSS pixels; the
// context is already scaled for the screen's pixel density.

const TAU = Math.PI * 2;

export function artFor(game) {
  return (ART[game.id] || plain)(game);
}

const ART = { bubbles, foxfire, moonseed, whalesong, chompers, sundunk, keepsake };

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

// ------------------------------------------------------------- Moonseed
// A cove at night: northern lights, a crescent moon over the sea, and a small
// slab where stones slide together and one of them grows.
function moonseed() {
  const STONES = ['#2b4a78', '#1f5a4c', '#6a4585', '#8e3a40', '#33469a', '#7a5a2c'];
  const LIGHT = ['#9fd8ee', '#a6e3a0', '#f0b9c0', '#f5a184', '#b9c2ff', '#f5dc9c'];
  // four moves that repeat: [col, row, kind] before, and where each stone ends up.
  // The last move does not lead back to the first, so the stones shrink away and new ones grow.
  const STEPS = [
    { dir: [-1, 0], tiles: [[1, 0, 0, 0, 0], [2, 0, 0, 0, 0], [2, 1, 1, 0, 1], [0, 2, 2, 0, 2], [2, 2, 3, 1, 2]], made: [0, 0, 1] },
    { dir: [0, 1], tiles: [[0, 0, 1, 0, 1], [0, 1, 1, 0, 1], [0, 2, 2, 0, 2], [1, 2, 3, 1, 2], [2, 0, 0, 2, 2]], made: [0, 1, 2] },
    { dir: [1, 0], tiles: [[0, 1, 2, 2, 1], [0, 2, 2, 0, 2], [1, 2, 3, 1, 2], [2, 2, 0, 2, 2], [1, 0, 0, 2, 0]], made: null },
    { dir: [0, -1], tiles: [[2, 1, 2, 2, 1], [0, 2, 2, 0, 0], [1, 2, 3, 1, 0], [2, 2, 0, 2, 2], [2, 0, 0, 2, 0]], made: null },
  ];
  const stars = Array.from({ length: 46 }, (_, i) => [(i * 0.618) % 1, ((i * 0.377) % 1) * 0.5, 0.5 + (i % 4) * 0.3, i * 1.3]);
  const ease = (k) => 1 - (1 - k) ** 3;

  function stone(ctx, x, y, s, k, pop) {
    const r = s * 0.27;
    ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2 + s * 0.06, s, s, r); ctx.fill();
    const gr = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
    gr.addColorStop(0, LIGHT[k] + '66'); gr.addColorStop(0.35, STONES[k]); gr.addColorStop(1, STONES[k]);
    ctx.fillStyle = STONES[k]; ctx.beginPath(); ctx.roundRect(-s / 2, -s / 2, s, s, r); ctx.fill();
    ctx.fillStyle = gr; ctx.fill();
    ctx.fillStyle = LIGHT[k]; ctx.beginPath(); ctx.arc(0, 0, s * (0.16 + k * 0.025), 0, TAU); ctx.fill();
    ctx.strokeStyle = LIGHT[k] + '88'; ctx.lineWidth = Math.max(1, s * 0.035); ctx.beginPath(); ctx.arc(0, 0, s * 0.33, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  return function draw(ctx, w, h, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#070a1f'); sky.addColorStop(0.45, '#0e2247'); sky.addColorStop(0.62, '#1c4f62'); sky.addColorStop(0.63, '#0d3243'); sky.addColorStop(1, '#07121d');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    // northern lights: a few soft curtains that sway
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const x = (i / 25) * w, top = h * (0.08 + 0.06 * Math.sin(i * 0.5 + t * 0.3)), base = h * (0.34 + 0.07 * Math.sin(i * 0.37 + t * 0.4 + 1));
      const a = 0.1 + 0.08 * Math.sin(i * 1.7 + t * 0.9);
      const gr = ctx.createLinearGradient(0, top, 0, base);
      gr.addColorStop(0, 'rgba(150,90,230,0)'); gr.addColorStop(0.6, `rgba(110,130,240,${a * 0.6})`); gr.addColorStop(1, `rgba(70,240,180,${a})`);
      ctx.fillStyle = gr; ctx.fillRect(x - w / 40, top, w / 18, base - top);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const [sx, sy, r, ph] of stars) { ctx.fillStyle = `rgba(235,240,255,${0.35 + 0.45 * Math.sin(t * 1.4 + ph)})`; ctx.fillRect(sx * w, sy * h, r, r); }
    // the moon and its light on the water
    const mx = w * 0.8, my = h * 0.2, mr = h * 0.085;
    const halo = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 4);
    halo.addColorStop(0, 'rgba(255,240,200,.35)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = halo; ctx.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
    ctx.fillStyle = '#f8e8b4'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
    ctx.fillStyle = '#0d1d42'; ctx.beginPath(); ctx.arc(mx - mr * 0.45, my - mr * 0.2, mr * 0.9, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,.14)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(mx, my, mr * 1.7 + Math.sin(t) * 1.5, 0, TAU); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const y = h * (0.645 + i * 0.022), ww = w * (0.03 + i * 0.012) * (0.7 + 0.3 * Math.sin(t * 2 + i * 2.2));
      ctx.fillStyle = `rgba(255,238,190,${0.5 - i * 0.06})`; ctx.fillRect(mx - ww, y, ww * 2, 1.4);
    }
    // two headlands
    ctx.fillStyle = '#0c2533';
    ctx.beginPath(); ctx.ellipse(w * 0.08, h * 0.7, w * 0.3, h * 0.2, 0, Math.PI, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(w * 0.98, h * 0.7, w * 0.24, h * 0.14, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = '#ffd27e'; ctx.beginPath(); ctx.arc(w * 0.1, h * 0.485, h * 0.013, 0, TAU); ctx.fill();
    ctx.fillStyle = '#081621'; ctx.fillRect(0, h * 0.7, w, h * 0.3);

    // the slab
    const S = h * 0.62, bx = w * 0.5 - S / 2, by = h * 0.3, cell = S / 3.3, gap = (S - cell * 3) / 4;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.roundRect(bx - 3, by + 2, S + 6, S + 6, S * 0.1); ctx.fill();
    ctx.fillStyle = '#131f3b'; ctx.beginPath(); ctx.roundRect(bx, by, S, S, S * 0.09); ctx.fill();
    ctx.strokeStyle = 'rgba(150,205,215,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    const px = (c) => bx + gap + c * (cell + gap) + cell / 2, py = (r) => by + gap + r * (cell + gap) + cell / 2;
    ctx.fillStyle = 'rgba(3,5,15,.5)';
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.roundRect(px(i % 3) - cell / 2, py((i / 3) | 0) - cell / 2, cell, cell, cell * 0.27); ctx.fill(); }

    const P = 1.9, n = Math.floor(t / P), u = t / P - n, at = ((n % 4) + 4) % 4, step = STEPS[at];
    const wait = at === 0 ? 0.3 : 0, k = ease(Math.max(0, Math.min(1, (u - wait) / 0.22)));
    const size = at === 0 ? ease(Math.min(1, u / 0.2)) : at === 3 ? ease(Math.min(1, (1 - u) / 0.2)) : 1;
    for (const [c0, r0, kind, c1, r1] of step.tiles) {
      const merged = step.made && c1 === step.made[0] && r1 === step.made[1];
      if (merged && k >= 1) continue;
      stone(ctx, px(c0 + (c1 - c0) * k), py(r0 + (r1 - r0) * k), cell, kind, size);
    }
    if (step.made && k >= 1) {
      const e = Math.min(1, (u - wait - 0.22) / 0.3), x = px(step.made[0]), y = py(step.made[1]);
      stone(ctx, x, y, cell, step.made[2], 1 + 0.25 * Math.sin(e * Math.PI) * (1 - e * 0.5));
      if (e < 1) { ctx.strokeStyle = `rgba(255,244,214,${1 - e})`; ctx.lineWidth = 2 * (1 - e) + 0.5; ctx.beginPath(); ctx.arc(x, y, cell * (0.4 + e * 0.7), 0, TAU); ctx.stroke(); }
    }
    // the firefly
    const fx = w * 0.5 + Math.cos(t * 0.9) * S * 0.62, fy = by + S * 0.3 + Math.sin(t * 1.3) * S * 0.3;
    const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, h * 0.05);
    fg.addColorStop(0, 'rgba(255,236,160,.95)'); fg.addColorStop(0.3, 'rgba(255,226,140,.35)'); fg.addColorStop(1, 'rgba(255,226,140,0)');
    ctx.fillStyle = fg; ctx.fillRect(fx - h * 0.05, fy - h * 0.05, h * 0.1, h * 0.1);
  };
}

// ------------------------------------------------------------- Whalesong
// A well of carved stones on the floor of a night sea. A stone sinks into the
// last gap, two rows go up as lights, and a whale passes behind it all.
function whalesong() {
  const COL = ['#3aa7a9', '#e7b63f', '#9d7fd6', '#5aa870', '#e2705f', '#4f84dc', '#ea8f3a'];
  const ROWS = [[0, 1, 1, 4, 5, 5, 2, -1], [0, 3, 3, 4, 4, 6, 2, -1], [-1, 3, -1, -1, 6, 6, -1, -1]];
  const ease = (x) => x * x * (3 - 2 * x), cl = (x) => Math.max(0, Math.min(1, x));
  const lights = Array.from({ length: 16 }, (_, i) => ({ c: i % 8, r: (i / 8) | 0, side: Math.sin(i * 7.3), end: (i * 0.618) % 1 }));

  function stone(ctx, x, y, s, k, a, lit) {
    ctx.globalAlpha = a; ctx.fillStyle = COL[k];
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9, s * 0.26) : ctx.rect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9); ctx.fill();
    ctx.strokeStyle = 'rgba(8,14,34,.7)'; ctx.lineWidth = Math.max(1, s * 0.07); ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.4 + lit * 0.6})`; ctx.lineWidth = Math.max(1, s * 0.08);
    ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.17, 0.5, 5.2); ctx.stroke();
    if (lit > 0) { ctx.globalAlpha = a * lit * 0.7; ctx.fillStyle = '#fff'; ctx.fill(); ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.5, 0, TAU); ctx.globalAlpha = a * lit * 0.3; ctx.fill(); }
    ctx.globalAlpha = 1;
  }

  return function draw(ctx, w, h, t) {
    const surf = h * 0.17, cyc = (t % 7) / 7 * 7;
    let gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#070a1e'); gr.addColorStop(surf / h - 0.001, '#10203c'); gr.addColorStop(surf / h, '#11566a'); gr.addColorStop(0.6, '#0b2a52'); gr.addColorStop(1, '#070a22');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
    // moon, and its light falling through the water
    const mx = w * 0.24, my = surf * 0.5;
    ctx.fillStyle = 'rgba(244,236,208,.12)'; ctx.beginPath(); ctx.arc(mx, my, surf * 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2ecd0'; ctx.beginPath(); ctx.arc(mx, my, surf * 0.27, 0, TAU); ctx.fill();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.3 + Math.sin(t * 0.2 + i) * 0.06, len = h * 1.1, wd = 0.05 + 0.03 * Math.sin(i * 2.1);
      gr = ctx.createLinearGradient(mx, surf, mx + Math.sin(a) * len, surf + Math.cos(a) * len);
      gr.addColorStop(0, `rgba(120,220,210,${0.13 + 0.05 * Math.sin(t * 0.5 + i * 1.3)})`); gr.addColorStop(0.8, 'rgba(120,220,210,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(mx + i * 6 - 12, surf); ctx.lineTo(mx + Math.sin(a - wd) * len, surf + Math.cos(a - wd) * len); ctx.lineTo(mx + Math.sin(a + wd) * len, surf + Math.cos(a + wd) * len); ctx.fill();
    }
    ctx.restore();
    // the whale
    const L = w * 0.62, wx = w * 1.15 - ((t * 0.035) % 1) * (w * 1.3 + L), wy = h * 0.47 + Math.sin(t * 0.3) * h * 0.02, wag = Math.sin(t * 1.4) * L * 0.035;
    ctx.fillStyle = '#1f456e'; ctx.beginPath(); ctx.moveTo(wx, wy);
    ctx.bezierCurveTo(wx + L * 0.1, wy - L * 0.17, wx + L * 0.5, wy - L * 0.16, wx + L * 0.86, wy - L * 0.02 + wag * 0.6);
    ctx.quadraticCurveTo(wx + L * 0.93, wy - L * 0.12 + wag, wx + L, wy - L * 0.16 + wag); ctx.quadraticCurveTo(wx + L * 0.95, wy + wag, wx + L, wy + L * 0.12 + wag);
    ctx.quadraticCurveTo(wx + L * 0.92, wy + L * 0.06 + wag, wx + L * 0.86, wy + L * 0.02 + wag * 0.6);
    ctx.bezierCurveTo(wx + L * 0.5, wy + L * 0.2, wx + L * 0.1, wy + L * 0.2, wx, wy); ctx.fill();
    ctx.strokeStyle = 'rgba(244,236,208,.8)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(wx + L * 0.12, wy + L * 0.02, L * 0.014, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    for (let i = 0; i < 9; i++) { ctx.fillStyle = `rgba(170,245,235,${0.3 + 0.3 * Math.max(0, Math.sin(t * 3 - i * 0.6))})`; ctx.beginPath(); ctx.arc(wx + L * (0.2 + i * 0.065), wy - L * 0.045 + Math.sin(i * 1.7) * L * 0.012, L * 0.009, 0, TAU); ctx.fill(); }
    // the surface
    ctx.strokeStyle = 'rgba(200,245,240,.6)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let x = 0; x <= w + 6; x += 6) { const y = surf + Math.sin(x * 0.05 + t * 0.7) * 1.4; if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke();
    // sea bed
    ctx.fillStyle = '#0b1830'; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, h * 0.93 + Math.sin(x * 0.02 + 1) * h * 0.02); ctx.lineTo(w, h); ctx.fill();
    // the well
    const s = Math.round(h * 0.085), bw = s * 8, bx = Math.round((w - bw) / 2), floor = Math.round(h * 0.94), top = floor - s * 7.4;
    ctx.fillStyle = 'rgba(3,7,22,.5)'; ctx.fillRect(bx, top, bw, floor - top);
    ctx.fillStyle = '#213f68'; ctx.fillRect(bx - s * 0.3, top - s * 0.2, s * 0.3, floor - top + s * 0.4); ctx.fillRect(bx + bw, top - s * 0.2, s * 0.3, floor - top + s * 0.4); ctx.fillRect(bx - s * 0.5, floor, bw + s, s * 0.3);
    // one turn of the little story: 0 to 2.6 the stone sinks, then the rows flare and rise, then new rows come
    const fall = ease(cl(cyc / 2.6)), flare = cl((cyc - 2.6) / 0.5), gone = cyc > 3.1, back = cl((cyc - 5.6) / 1.2), drop = gone ? Math.min(2, (cyc - 3.1) * (cyc - 3.1) * 9) : 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
      const k = ROWS[r][c];
      if (k < 0) continue;
      if (r < 2) { if (!gone) stone(ctx, bx + c * s, floor - (r + 1) * s, s, k, 1, flare); else if (back > 0) stone(ctx, bx + c * s, floor - (r + 1) * s, s, k, back, 0); }
      else stone(ctx, bx + c * s, floor - (r + 1 - drop) * s, s, k, gone ? 1 - back : 1, 0);
    }
    if (!gone) for (let r = 0; r < 2; r++) stone(ctx, bx + 7 * s, floor - (r + 1) * s - (1 - fall) * (floor - top - s), s, 0, 1, Math.max(flare, fall < 1 ? 0.2 : 0));
    if (gone && back < 1) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const l of lights) {
        const u = cl((cyc - 3.1 - l.c * 0.04) / 2), e = ease(u), x0 = bx + (l.c + 0.5) * s, y0 = floor - (l.r + 0.5) * s, x1 = w * (0.08 + l.end * 0.84), y1 = surf * (0.2 + l.end * 0.5);
        const x = x0 + (x1 - x0) * e + Math.sin(u * Math.PI) * l.side * s * 2, y = y0 + (y1 - y0) * e, a = u < 1 ? 1 : 1 - back;
        ctx.fillStyle = `rgba(255,236,170,${0.25 * a})`; ctx.beginPath(); ctx.arc(x, y, s * 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(255,250,220,${a})`; ctx.beginPath(); ctx.arc(x, y, Math.max(1.2, s * 0.09), 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  };
}

// ------------------------------------------------------------- any other game
// Soft blots of the game's colours and the first letter of its name.
// ------------------------------------------------------------- Chompers
// A pixel Nile at dusk, painted small and blown up. The croc floats with its
// plover on its head, a felucca drifts past, and a set of false teeth bobs
// in the water and chatters.
function chompers() {
  const LW = 96, LH = 72;
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH;
  const g = cv.getContext('2d');
  const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const SKY = [[36, 26, 74], [92, 40, 96], [168, 64, 106], [232, 110, 90], [255, 154, 90]];
  const px = (x, y, w = 1, h = 1) => g.fillRect(Math.round(x), Math.round(y), w, h);
  const CROC = [
    '.......................ddd......',
    '..........d.d.d.d.d...dekd......',
    '.....d.dddddddddddddddggggggggd.',
    'gggggggggggggggggggggggggggggggg',
    '.....gbbbbbbbbbbbbbbbbtgtgtgtgtg',
    '......bbbbbbbbbbbbbbbbgggggggggg',
  ];
  const BIRD = ['....kk.', '...kwkn', 'aaaakk.', '.aoooo.'];
  const COL = { g: '#477a4c', d: '#24402f', b: '#dcb680', e: '#fff0d8', k: '#140c1a', t: '#fff4e4', w: '#fffaf0', a: '#a4aab0', o: '#eab778', n: '#140c1a', p: '#ff8098' };
  const sprite = (rows, x, y) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (COL[r[i]]) { g.fillStyle = COL[r[i]]; px(x + i, y + j); } });
  const HZ = 40, SURF = 46;
  // the sky is the same every frame, so it is dithered once
  const sky = document.createElement('canvas'); sky.width = LW; sky.height = SURF;
  const sg = sky.getContext('2d'), img = sg.createImageData(LW, SURF);
  for (let y = 0; y < SURF; y++) for (let x = 0; x < LW; x++) {
    const f = (y / (HZ + 2)) * (SKY.length - 1), i = Math.min(SKY.length - 2, Math.floor(f)), c = SKY[(f - i) > (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16 ? i + 1 : i];
    img.data.set([c[0], c[1], c[2], 255], (y * LW + x) * 4);
  }
  sg.putImageData(img, 0, 0);
  return function draw(ctx, w, h, t) {
    g.drawImage(sky, 0, 0);
    // a striped sun going down behind the dunes
    g.fillStyle = '#ffde84';
    const sx = 66, sy = 30;
    for (let dy = -10; dy <= 10; dy++) { if (dy > 1 && (dy + 40) % 3 === 0) continue; const hw = Math.round(Math.sqrt(100 - dy * dy)); px(sx - hw, sy + dy, hw * 2 + 1, 1); }
    // pyramids
    for (const [ax, ph] of [[22, 13], [34, 8], [84, 10]]) for (let r = 0; r < ph; r++) { g.fillStyle = '#cf5f55'; px(ax - r, HZ + 3 - ph + r, r + 1, 1); g.fillStyle = '#7a2e50'; px(ax + 1, HZ + 3 - ph + r, r, 1); }
    // dunes and the far bank
    g.fillStyle = '#6a2c50';
    for (let x = 0; x < LW; x++) { const y = Math.round(HZ + 1 - 2 * Math.sin(x * 0.07 + 1) - Math.sin(x * 0.19)); px(x, y, 1, SURF - y); }
    // the river, darker as it goes down, with the sun laid on it in bars
    for (let y = SURF; y < LH; y++) { const k = (y - SURF) / (LH - SURF); g.fillStyle = k + ((y & 1) ? 0.06 : 0) > 0.5 ? '#3a1a4e' : '#8b4a7a'; px(0, y, LW, 1); }
    g.fillStyle = '#ffc77e';
    for (let r = 0; r < 8; r++) { const wd = Math.max(1, Math.round(8 - r + Math.sin(t * 3 + r) * 1.5)); g.globalAlpha = 0.8 - r * 0.08; px(sx - wd / 2 + Math.sin(t * 2 + r * 1.7) * 1.5, SURF + 1 + r * 2, wd, 1); }
    g.globalAlpha = 1;
    for (let x = 0; x < LW; x++) { g.fillStyle = Math.sin(x * 0.5 + t * 3) + Math.sin(x * 0.2 - t * 2) > 0.8 ? '#ffe0b0' : '#d38a8a'; px(x, SURF, 1, 1); }
    // a felucca drifting by
    const bx = ((t * 3) % 140) - 30;
    g.fillStyle = '#1d0f27'; px(bx, SURF - 3, 18, 2); px(bx + 2, SURF - 1, 14, 2); px(bx + 9, SURF - 22, 1, 19);
    g.fillStyle = '#ffdcbc'; for (let r = 0; r < 17; r++) px(bx + 9 - Math.round(r * 0.7), SURF - 21 + r, Math.round(r * 0.7), 1);
    g.fillStyle = '#1d0f27'; for (let r = 0; r < 20; r++) px(bx + 10 - r * 0.6, SURF - 25 + r);
    // the croc, floating, and its plover
    const cy = SURF - 3 + Math.round(Math.sin(t * 1.6) * 0.6);
    sprite(CROC, 8, cy);
    const hop = Math.sin(t * 0.7) > 0.85 ? -2 : 0;
    sprite(BIRD, 21, cy - 4 + hop);
    // a set of false teeth bobbing in the water, chattering
    const tx = 52, ty = 60 + Math.round(Math.sin(t * 2) * 1.5), open = Math.sin(t * 1.7) > 0.2 && Math.sin(t * 20) > 0;
    sprite(open ? ['.pppppp.', 'pwwwwwwp', '.w.w.w..', '........', '.w.w.w..', 'pwwwwwwp', '.pppppp.'] : ['........', '.pppppp.', 'pwwwwwwp', '.wkwkwk.', 'pwwwwwwp', '.pppppp.', '........'], tx, ty);
    for (let i = 0; i < 3; i++) { const by = (t * 9 + i * 7) % 14; g.fillStyle = '#ffc77e'; g.globalAlpha = 0.6; px(40 + i * 3, SURF + 14 - by); }
    g.globalAlpha = 1;
    // cover the card, cropping what does not fit
    const k = Math.max(w / LW, h / LH);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, (w - LW * k) / 2, (h - LH * k) / 2, LW * k, LH * k);
  };
}

// ------------------------------------------------------------- Sundunk
// A roof at sunset. The sun sits at the end of the street, and a ball hops
// across and drops through the hoop, which lifts the sun a little each time.
function sundunk() {
  let rng = 11;
  const rand = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  // buildings on both sides of the street: x and width as parts of the card's width, height of its height
  const rows = [0.5, 0.75, 1].map((depth) => {
    const out = [];
    for (let x = -0.02; x < 1; ) {
      const bw = 0.05 + rand() * 0.05, mid = Math.abs(x + bw / 2 - 0.5), gap = depth * 0.17;
      if (mid > gap) out.push({ x, w: bw * 0.9, h: (0.1 + rand() * 0.2 + mid * 0.5) * (0.5 + depth * 0.55), seed: rand() });
      x += bw;
    }
    return { depth, list: out };
  });
  return function draw(ctx, w, h, t) {
    const cyc = (t % 3.2) / 3.2, gy = h * 0.84;
    // each basket pushes the sun up, then it sinks again
    const sunY = gy - h * (0.02 + 0.2 * Math.exp(-cyc * 2.2) + 0.03 * (1 - cyc));
    let g = ctx.createLinearGradient(0, 0, 0, gy);
    g.addColorStop(0, '#2a2a6c'); g.addColorStop(0.45, '#c2466f'); g.addColorStop(0.8, '#ff8a4a'); g.addColorStop(1, '#ffd27a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    g = ctx.createRadialGradient(w / 2, sunY, 0, w / 2, sunY, h * 0.75);
    g.addColorStop(0, 'rgba(255,214,140,.8)'); g.addColorStop(0.35, 'rgba(255,150,90,.3)'); g.addColorStop(1, 'rgba(255,120,90,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, gy);
    ctx.fillStyle = '#fff1c4'; ctx.beginPath(); ctx.arc(w / 2, sunY, h * 0.15, 0, TAU); ctx.fill();
    // thin clouds
    ctx.fillStyle = 'rgba(255,190,150,.35)';
    for (let i = 0; i < 4; i++) {
      const x = ((i * 0.31 + t * 0.008 * (1 + i * 0.3)) % 1.3 - 0.15) * w, y = h * (0.14 + i * 0.09);
      ctx.beginPath(); ctx.ellipse(x, y, w * 0.13, h * 0.012, 0, 0, TAU); ctx.fill();
    }
    for (const row of rows) {
      const d = row.depth, c = [255 - 215 * d, 150 - 125 * d, 110 - 60 * d];
      for (const b of row.list) {
        const x = b.x * w, bw = b.w * w, bh = b.h * h;
        ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        ctx.fillRect(x, gy - bh, bw, bh);
        if (b.seed > 0.5) ctx.fillRect(x + bw * 0.46, gy - bh - h * 0.05, Math.max(1, bw * 0.08), h * 0.05);
        // windows, a few of them lit
        const n = 3, ww = bw / (n * 2 + 1), wh = h * 0.022;
        for (let j = 0; j * wh * 2 < bh - wh * 2; j++) for (let i = 0; i < n; i++) {
          const k = (Math.sin(b.seed * 90 + i * 12.9 + j * 78.2) * 43758.5) % 1;
          if (Math.abs(k) > 0.3) continue;
          ctx.fillStyle = `rgba(255,214,140,${0.25 + 0.6 * d})`;
          ctx.fillRect(x + ww * (1 + i * 2), gy - bh + wh * (1 + j * 2), ww, wh);
        }
        ctx.fillStyle = `rgba(255,170,100,${0.5 * d})`;
        ctx.fillRect(b.x < 0.5 ? x + bw - 1.5 : x, gy - bh, 1.5, bh);
      }
    }
    // the roof
    ctx.fillStyle = '#5a3350'; ctx.fillRect(0, gy, w, h * 0.04);
    g = ctx.createLinearGradient(w * 0.25, 0, w * 0.75, 0);
    g.addColorStop(0, 'rgba(255,170,100,0)'); g.addColorStop(0.5, 'rgba(255,190,120,.7)'); g.addColorStop(1, 'rgba(255,170,100,0)');
    ctx.fillStyle = g; ctx.fillRect(w * 0.25, gy, w * 0.5, h * 0.04);
    ctx.fillStyle = '#1e1230'; ctx.fillRect(0, gy + h * 0.04, w, h);
    // bulbs on a wire
    const px = w * 0.86, lx = w * 0.14;
    ctx.strokeStyle = '#1e1230'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(lx, h * 0.1); ctx.quadraticCurveTo(w / 2, h * 0.2, px, h * 0.1); ctx.stroke();
    for (let i = 1; i < 10; i++) {
      const u = i / 10, x = lx + (px - lx) * u, y = h * (0.1 + 0.2 * u * (1 - u)) + 2;
      ctx.fillStyle = ['#ffd27a', '#ff966e', '#ffecbe', '#ff7a8c', '#96e2d0'][i % 5];
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 3 + i * 2.4);
      ctx.beginPath(); ctx.arc(x, y, Math.max(1.3, h * 0.012), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // poles, and the hoop on the right one
    ctx.fillStyle = '#1e1230'; ctx.fillRect(px, 0, w * 0.014, gy); ctx.fillRect(lx - w * 0.014, 0, w * 0.014, gy);
    const hy = h * 0.47, rl = w * 0.105, rx = px - w * 0.02 - rl / 2;
    ctx.fillStyle = '#f6ecd8'; ctx.fillRect(px - w * 0.012, hy - h * 0.15, w * 0.012, h * 0.19);
    // the ball: three hops across, then down through the net
    const r = h * 0.05, x0 = w * 0.3;
    let bx, by, inNet = 0;
    if (cyc < 0.72) {
      const u = cyc / 0.72, hop = (u * 3) % 1, lift = Math.floor(u * 3);
      bx = x0 + (rx - x0) * u; by = gy - r - (lift * 0.13 + Math.sin(hop * Math.PI) * 0.13 + hop * 0.13) * h;
      if (u > 0.92) by = Math.min(by, hy - r * 1.6);
    } else {
      const u = (cyc - 0.72) / 0.28; bx = rx; by = hy - r * 1.6 + (gy - r - hy + r * 1.6) * Math.min(1, u * u * 1.6);
      inNet = Math.max(0, 1 - Math.abs(by - hy - r) / (r * 2));
    }
    ctx.strokeStyle = '#a03a26'; ctx.lineWidth = Math.max(1.5, h * 0.016);
    ctx.beginPath(); ctx.ellipse(rx, hy, rl / 2, h * 0.014, 0, Math.PI, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(bx, gy + h * 0.02, r, r * 0.2, 0, 0, TAU); ctx.fill();
    g = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.1, r * 0.1, bx, by, r);
    g.addColorStop(0, '#ffb26a'); g.addColorStop(0.6, '#e8702a'); g.addColorStop(1, '#9a3c1a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(bx, by); ctx.rotate(t * 5);
    ctx.strokeStyle = 'rgba(52,22,16,.85)'; ctx.lineWidth = Math.max(0.8, r * 0.09);
    ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
    ctx.restore();
    // the net bulges while the ball is in it
    ctx.strokeStyle = 'rgba(255,246,232,.85)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 5; i++) {
      const u = i / 5, tx = rx - rl / 2 + rl * u, bxn = rx + (u - 0.5) * rl * (0.55 + 0.35 * inNet);
      ctx.moveTo(tx, hy); ctx.lineTo(bxn, hy + h * 0.1);
      if (i < 5) { ctx.moveTo(tx, hy); ctx.lineTo(rx + (u + 0.2 - 0.5) * rl * (0.55 + 0.35 * inNet), hy + h * 0.1); }
    }
    ctx.stroke();
    ctx.strokeStyle = '#ff5a34'; ctx.lineWidth = Math.max(1.5, h * 0.016);
    ctx.beginPath(); ctx.ellipse(rx, hy, rl / 2, h * 0.014, 0, 0, Math.PI); ctx.stroke();
  };
}

// ------------------------------------------------------------- Keepsake
// A small jigsaw on a cloth-covered table. The pieces lie around the frame and
// go in one at a time, each with a flash of light. When the picture is whole
// a band of light crosses it, and then the pieces slide back out.
function keepsake() {
  const COLS = 6, ROWS = 4, N = COLS * ROWS, STEP = 0.75, HOLD = 4.5, OUT = 1.2, LOOP = N * STEP + HOLD + OUT;
  let rng = 23;
  const rand = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  // which way the tab on each seam points
  const H = [], V = [];
  for (let r = 0; r <= ROWS; r++) H.push(Array.from({ length: COLS }, () => (rand() < 0.5 ? 1 : -1)));
  for (let c = 0; c <= COLS; c++) V.push(Array.from({ length: ROWS }, () => (rand() < 0.5 ? 1 : -1)));
  const order = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
  const turn = new Array(N);
  order.forEach((id, j) => { turn[id] = j; });
  // where each piece waits: under the frame, or beside it
  const wait = Array.from({ length: N }, () => { const z = rand(); return { z: z < 0.56 ? 0 : z < 0.78 ? 1 : 2, u: rand(), v: rand() }; });
  let key = '', sprites = [], pw = 0, ph = 0, bx = 0, by = 0, bw = 0, bh = 0, pad = 0;

  // one seam with its tab, from a to b; s says which side the tab is on
  function tab(p, ax, ay, bx2, by2, s, hgt) {
    const dx = bx2 - ax, dy = by2 - ay, len = Math.hypot(dx, dy), nx = (-dy / len) * hgt * s, ny = (dx / len) * hgt * s, T = 0.1;
    const q = (l, w) => [ax + dx * l + nx * w, ay + dy * l + ny * w];
    const pts = [[0.2, 0], [0.5, -T], [0.5 - T, T], [0.5 - 2 * T, 3 * T], [0.5 + 2 * T, 3 * T], [0.5 + T, T], [0.5, -T], [0.8, 0], [1, 0]].map(([l, w]) => q(l, w));
    for (let i = 0; i < 9; i += 3) p.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
  }
  function outline(c, r) {
    const p = new Path2D();
    p.moveTo(0, 0);
    if (r > 0) tab(p, 0, 0, pw, 0, H[r][c], ph); else p.lineTo(pw, 0);
    if (c < COLS - 1) tab(p, pw, 0, pw, ph, V[c + 1][r], pw); else p.lineTo(pw, ph);
    if (r < ROWS - 1) tab(p, pw, ph, 0, ph, -H[r + 1][c], ph); else p.lineTo(0, ph);
    if (c > 0) tab(p, 0, ph, 0, 0, -V[c][r], pw); else p.lineTo(0, 0);
    p.closePath();
    return p;
  }

  // the picture being put together: balloons over hills at sunrise
  function picture(W, Hh) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
    const g = cv.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, Hh);
    sky.addColorStop(0, '#3f8f9a'); sky.addColorStop(0.42, '#f3c98a'); sky.addColorStop(0.7, '#f08d5e'); sky.addColorStop(1, '#c25a5c');
    g.fillStyle = sky; g.fillRect(0, 0, W, Hh);
    const sun = g.createRadialGradient(W * 0.3, Hh * 0.62, 0, W * 0.3, Hh * 0.62, W * 0.34);
    sun.addColorStop(0, 'rgba(255,246,206,1)'); sun.addColorStop(0.16, 'rgba(255,226,150,.9)'); sun.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, Hh);
    for (const [x, y, s, a] of [[0.7, 0.2, 0.2, 0.5], [0.16, 0.14, 0.16, 0.4], [0.5, 0.36, 0.26, 0.35]]) {
      g.fillStyle = `rgba(255,236,214,${a})`;
      g.beginPath(); g.ellipse(W * x, Hh * y, W * s, Hh * 0.04, 0, 0, TAU); g.fill();
    }
    [['#7a4d6e', 0.66, 0.05, 0.9], ['#3f6f6a', 0.76, 0.06, 1.7], ['#24504a', 0.87, 0.04, 2.9]].forEach(([col, base, amp, f], i) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, Hh);
      for (let x = 0; x <= W; x += 3) g.lineTo(x, Hh * (base + Math.sin((x / W) * 6.3 * f + i * 2.1) * amp));
      g.lineTo(W, Hh); g.fill();
    });
    const balloon = (x, y, s, a, b) => {
      g.fillStyle = a; g.beginPath(); g.ellipse(W * x, Hh * y, s, s * 1.12, 0, 0, TAU); g.fill();
      g.fillStyle = b; g.beginPath(); g.ellipse(W * x, Hh * y, s * 0.42, s * 1.12, 0, 0, TAU); g.fill();
      g.fillStyle = '#4a2f24'; g.fillRect(W * x - s * 0.2, Hh * y + s * 1.42, s * 0.4, s * 0.3);
    };
    balloon(0.72, 0.32, W * 0.085, '#c8423c', '#f4e3c0'); balloon(0.5, 0.2, W * 0.05, '#2f5f9a', '#f2c14e'); balloon(0.14, 0.34, W * 0.06, '#e58a3a', '#7a3f73'); balloon(0.9, 0.14, W * 0.035, '#4d9a6a', '#f4e3c0');
    return cv;
  }

  function build(w, h, dpr) {
    bw = w * 0.56; bh = (bw * ROWS) / COLS; bx = (w - bw) / 2; by = h * 0.13; pw = bw / COLS; ph = bh / ROWS; pad = Math.ceil(Math.max(pw, ph) * 0.34);
    const pic = picture(Math.round(bw * dpr), Math.round(bh * dpr));
    sprites = [];
    for (let id = 0; id < N; id++) {
      const c = id % COLS, r = (id / COLS) | 0, cv = document.createElement('canvas'), path = outline(c, r);
      cv.width = Math.ceil((pw + pad * 2) * dpr); cv.height = Math.ceil((ph + pad * 2) * dpr);
      const g = cv.getContext('2d');
      g.scale(dpr, dpr); g.translate(pad, pad);
      g.save(); g.clip(path);
      g.drawImage(pic, -c * pw, -r * ph, bw, bh);
      g.lineWidth = 1.6;
      g.translate(0.8, 0.8); g.strokeStyle = 'rgba(255,250,235,.45)'; g.stroke(path);
      g.translate(-1.6, -1.6); g.strokeStyle = 'rgba(10,6,4,.45)'; g.stroke(path);
      g.restore();
      g.lineWidth = 0.6; g.strokeStyle = 'rgba(24,16,10,.6)'; g.stroke(path);
      sprites.push({ cv, path, hx: bx + c * pw, hy: by + r * ph });
    }
    for (let id = 0; id < N; id++) {
      const s = sprites[id], q = wait[id], low = by + bh + h * 0.05;
      if (q.z === 0) { s.wx = w * 0.04 + q.u * (w * 0.92 - pw); s.wy = low + q.v * Math.max(0, h * 0.97 - low - ph); }
      else { s.wx = q.z === 1 ? w * 0.02 + q.u * (bx - pw - w * 0.05) : bx + bw + w * 0.03 + q.u * (w * 0.95 - bx - bw - pw); s.wy = h * 0.1 + q.v * (h * 0.8 - ph); }
    }
  }

  return function draw(ctx, w, h, t) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k2 = w + 'x' + h + 'x' + dpr;
    if (k2 !== key) { key = k2; build(w, h, dpr); }
    // the cloth, and window light wandering over it
    const cloth = ctx.createLinearGradient(0, 0, w, h);
    cloth.addColorStop(0, '#18302f'); cloth.addColorStop(1, '#0b171c');
    ctx.fillStyle = cloth; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = w * (0.3 + 0.24 * Math.sin(t * 0.21 + i * 1.9)), y = h * (0.3 + 0.2 * Math.cos(t * 0.17 + i * 2.4)), r = w * (0.2 + 0.06 * Math.sin(t * 0.3 + i));
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,196,110,.11)'); g.addColorStop(1, 'rgba(255,196,110,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
    // the frame
    ctx.fillStyle = 'rgba(3,9,13,.5)'; ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(246,213,138,.6)'; ctx.lineWidth = 1.2; ctx.strokeRect(bx - 3, by - 3, bw + 6, bh + 6);

    const tt = t % LOOP, built = N * STEP, leaving = tt > built + HOLD ? (tt - built - HOLD) / OUT : 0;
    const soft = (v) => v * v * (3 - 2 * v);
    const place = (id) => {
      const s = sprites[id], t0 = turn[id] * STEP;
      let k = tt < t0 ? 0 : Math.min(1, (tt - t0) / (STEP * 0.72));
      if (leaving) k = 1 - Math.min(1, leaving * 1.15);
      const e = soft(k), lift = Math.sin(k * Math.PI);
      return { s, k, x: s.wx + (s.hx - s.wx) * e, y: s.wy + (s.hy - s.wy) * e - lift * h * 0.03, lift, age: tt - t0 - STEP * 0.72 };
    };
    const one = (p) => {
      if (p.k < 1) { ctx.fillStyle = `rgba(0,0,0,${0.3 + 0.1 * p.lift})`; ctx.beginPath(); ctx.ellipse(p.x + pw * 0.56, p.y + ph * 0.62 + p.lift * h * 0.03, pw * 0.6, ph * 0.58, 0, 0, TAU); ctx.fill(); }
      ctx.drawImage(p.s.cv, p.x - pad, p.y - pad, pw + pad * 2, ph + pad * 2);
    };
    // pieces in the frame first, then the ones lying about, then the one in the air
    const all = [];
    for (let id = 0; id < N; id++) all.push(place(id));
    for (const p of all) if (p.k >= 1) one(p);
    for (const p of all) if (p.k <= 0) one(p);
    for (const p of all) if (p.k > 0 && p.k < 1) one(p);
    // the flash of a piece that has just landed
    ctx.globalCompositeOperation = 'lighter';
    if (!leaving) for (const p of all) {
      if (p.k < 1 || p.age < 0 || p.age > 0.7) continue;
      const q = 1 - p.age / 0.7;
      ctx.save(); ctx.translate(p.s.hx, p.s.hy);
      ctx.globalAlpha = q * q * 0.6; ctx.fillStyle = '#fff1c8'; ctx.fill(p.s.path);
      ctx.globalAlpha = q; ctx.strokeStyle = '#ffdf9a'; ctx.lineWidth = 1 + 2 * (1 - q); ctx.stroke(p.s.path);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // the whole picture: light crosses it
    const sweep = (tt - built - 0.4) / 1.8;
    if (sweep > 0 && sweep < 1 && !leaving) {
      const c = bx - bw * 0.3 + sweep * bw * 1.6, g = ctx.createLinearGradient(c - bw * 0.2, by, c + bw * 0.2, by + bh * 0.3);
      g.addColorStop(0, 'rgba(255,238,196,0)'); g.addColorStop(0.5, 'rgba(255,240,205,.5)'); g.addColorStop(1, 'rgba(255,238,196,0)');
      ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
    }
    // dust in the light
    for (let i = 0; i < 9; i++) {
      const x = w * ((i * 0.37 + t * 0.008 * (1 + (i % 3))) % 1), y = h * (1 - ((i * 0.23 + t * 0.012 * (1 + (i % 4) * 0.4)) % 1));
      ctx.fillStyle = `rgba(255,240,210,${0.12 + 0.12 * Math.sin(t * 0.8 + i)})`;
      ctx.beginPath(); ctx.arc(x, y, 1 + (i % 3) * 0.5, 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
}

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
