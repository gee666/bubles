// The moving pictures on the game cards, drawn with the 2D canvas. Each entry
// is a factory: it gets the game entry and returns draw(ctx, w, h, t), called
// every frame while the card is on screen. w and h are in CSS pixels; the
// context is already scaled for the screen's pixel density.

const TAU = Math.PI * 2;

export function artFor(game) {
  return (ART[game.id] || plain)(game);
}

const ART = { bubbles };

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
