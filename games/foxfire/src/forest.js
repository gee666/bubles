// The night forest around the board. The still parts (sky, moon, trunks,
// ground) are painted once into a canvas when the screen changes size. The
// moving parts are drawn over it every frame: mist, moonbeams, swaying
// leaves and ferns, lanterns, fireflies, falling leaves, eyes in the dark.
//
// drawBack goes under the board and the foxes, drawFront goes over them.

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

const glowCache = new Map();
export function glowSprite(color) {
  let c = glowCache.get(color);
  if (c) return c;
  c = canvas(64, 64);
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.globalAlpha = 1; g.fillRect(0, 0, 64, 64);
  // the gradient ends in transparent black, which dims the edge; fade the alpha instead
  g.globalCompositeOperation = 'destination-in';
  const a = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  a.addColorStop(0, 'rgba(0,0,0,1)'); a.addColorStop(0.2, 'rgba(0,0,0,.55)'); a.addColorStop(0.55, 'rgba(0,0,0,.14)'); a.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = a; g.fillRect(0, 0, 64, 64);
  glowCache.set(color, c);
  return c;
}

export function createForest() {
  let E = null, back = null, R = rng(7);
  let clumps = [], clumpSprites = [], ferns = [], fernSprite = null, blades = [], lanterns = [], shrooms = [], fog = [], fogSprite = null;
  let flies = [], leaves = [], eyes = { on: 0, in: 14, x: 0, y: 0, s: 1 }, shafts = [], dapples = [];
  let wind = 0;

  // ------------------------------------------------------------ painting
  function trunk(g, x, base, top, wd, lean, fill, rim, r) {
    const flare = wd * (0.9 + r() * 0.5), bend = (r() - 0.5) * wd * 1.4;
    const tx = x + lean, tw = wd * 0.62;
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x - wd / 2 - flare, base);
    g.quadraticCurveTo(x - wd / 2, base - flare * 0.4, x - wd / 2 + bend * 0.2, base - flare * 2.2);
    g.quadraticCurveTo(x - wd / 2 + bend, lerp(base, top, 0.5), tx - tw / 2, top);
    g.lineTo(tx + tw / 2, top);
    g.quadraticCurveTo(x + wd / 2 + bend, lerp(base, top, 0.5), x + wd / 2 + bend * 0.2, base - flare * 2.2);
    g.quadraticCurveTo(x + wd / 2, base - flare * 0.4, x + wd / 2 + flare, base);
    g.closePath(); g.fill();
    if (rim) {
      // moonlight down the side that faces the moon
      const s = E.moon.x < x ? -1 : 1;
      g.strokeStyle = rim; g.lineWidth = Math.max(1, wd * 0.09); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + s * (wd / 2 - wd * 0.06) + bend * 0.2, base - flare * 2.2);
      g.quadraticCurveTo(x + s * (wd / 2 - wd * 0.06) + bend, lerp(base, top, 0.5), tx + s * (tw / 2 - wd * 0.05), top);
      g.stroke();
    }
    return { bend, tx, tw };
  }

  function branch(g, x, y, len, dir, wd, col, r) {
    g.strokeStyle = col; g.lineCap = 'round';
    const ex = x + dir * len, ey = y - len * (0.35 + r() * 0.5);
    g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dir * len * 0.5, y - len * 0.05, ex, ey); g.stroke();
    g.lineWidth = wd * 0.5; g.beginPath(); g.moveTo(lerp(x, ex, 0.55), lerp(y, ey, 0.4)); g.lineTo(lerp(x, ex, 0.8), ey - len * 0.35); g.stroke();
  }

  function leafDabs(g, cx, cy, rx, ry, n, cols, size, r, lit) {
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
      const up = clamp(0.5 - (y - cy) / (2 * ry), 0, 1), s = size * (0.6 + r() * 0.9);
      g.fillStyle = lit && r() < 0.16 * up + 0.02 ? lit[(r() * lit.length) | 0] : cols[(r() * cols.length) | 0];
      g.globalAlpha = 0.75 + r() * 0.25;
      g.beginPath(); g.ellipse(x, y, s, s * (0.36 + r() * 0.2), r() * Math.PI, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  function mushroom(g, x, y, s, glow, r) {
    g.fillStyle = glow ? '#bfe9dc' : '#d9cdb4';
    g.beginPath(); g.moveTo(x - s * 0.12, y); g.quadraticCurveTo(x - s * 0.06, y - s * 0.4, x - s * 0.08, y - s * 0.7); g.lineTo(x + s * 0.08, y - s * 0.7); g.quadraticCurveTo(x + s * 0.06, y - s * 0.4, x + s * 0.13, y); g.closePath(); g.fill();
    const cap = g.createLinearGradient(0, y - s * 1.2, 0, y - s * 0.6);
    if (glow) { cap.addColorStop(0, '#9ff0e0'); cap.addColorStop(1, '#3f9aa0'); } else { cap.addColorStop(0, '#c9604a'); cap.addColorStop(1, '#7c3230'); }
    g.fillStyle = cap;
    g.beginPath(); g.moveTo(x - s * 0.5, y - s * 0.62); g.quadraticCurveTo(x - s * 0.45, y - s * 1.25, x, y - s * 1.22); g.quadraticCurveTo(x + s * 0.45, y - s * 1.25, x + s * 0.5, y - s * 0.62); g.quadraticCurveTo(x, y - s * 0.74, x - s * 0.5, y - s * 0.62); g.fill();
    g.fillStyle = glow ? 'rgba(235,255,250,.9)' : 'rgba(244,236,216,.9)';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + (r() - 0.5) * s * 0.6, y - s * (0.82 + r() * 0.3), s * (0.035 + r() * 0.04), 0, TAU); g.fill(); }
  }

  function tuft(g, x, y, s, col, r) {
    g.strokeStyle = col; g.lineCap = 'round';
    const n = 3 + ((r() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const a = (r() - 0.5) * 1.3, l = s * (0.5 + r() * 0.6);
      g.lineWidth = Math.max(0.7, s * 0.09);
      g.beginPath(); g.moveTo(x + (r() - 0.5) * s * 0.3, y); g.quadraticCurveTo(x + Math.sin(a) * l * 0.3, y - l * 0.6, x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke();
    }
  }

  function paintBack() {
    const { w, h, dpr, hz, u, board } = E, r = rng(4211);
    back = canvas(w * dpr, h * dpr);
    const g = back.getContext('2d');
    g.scale(dpr, dpr);
    const mx = E.moon.x, my = E.moon.y, mr = E.moon.r;

    // sky and the lit mist low between the trees
    let gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, '#060a18'); gr.addColorStop(0.4, '#0d1d35'); gr.addColorStop(0.8, '#1a3d50'); gr.addColorStop(1, '#2c5a62');
    g.fillStyle = gr; g.fillRect(0, 0, w, hz + 2);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(225,235,255,${0.25 + r() * 0.6})`;
      g.beginPath(); g.arc(r() * w, r() * hz * 0.55, 0.4 + r() * 1.1, 0, TAU); g.fill();
    }
    gr = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 7);
    gr.addColorStop(0, 'rgba(176,214,240,.5)'); gr.addColorStop(0.25, 'rgba(120,175,210,.2)'); gr.addColorStop(1, 'rgba(90,150,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, hz);
    gr = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, 0, mx, my, mr);
    gr.addColorStop(0, '#fbfdff'); gr.addColorStop(0.8, '#dfeaf6'); gr.addColorStop(1, '#bdd2e6');
    g.fillStyle = gr; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
    g.fillStyle = 'rgba(150,175,205,.28)';
    for (const [dx, dy, s] of [[0.3, -0.2, 0.2], [-0.25, 0.3, 0.26], [0.1, 0.45, 0.12], [-0.45, -0.25, 0.13]]) { g.beginPath(); g.arc(mx + dx * mr, my + dy * mr, s * mr, 0, TAU); g.fill(); }

    // far trunks, pale in the mist
    const span = hz;
    for (let i = 0, n = Math.round(w / (u * 0.34)); i < n; i++) {
      const x = ((i + r()) / n) * w, wd = u * (0.05 + r() * 0.07);
      trunk(g, x, hz - r() * span * 0.04, -10, wd, (r() - 0.5) * wd * 3, r() < 0.5 ? '#1c3b4d' : '#214556', null, r);
    }
    gr = g.createLinearGradient(0, hz * 0.45, 0, hz);
    gr.addColorStop(0, 'rgba(60,115,125,0)'); gr.addColorStop(1, 'rgba(70,128,132,.38)');
    g.fillStyle = gr; g.fillRect(0, 0, w, hz);

    // middle trunks with a few bare branches
    for (let i = 0, n = Math.round(w / (u * 0.95)); i < n; i++) {
      const x = ((i + 0.15 + r() * 0.7) / n) * w, wd = u * (0.13 + r() * 0.13), base = hz + r() * u * 0.12;
      const col = r() < 0.5 ? '#10273a' : '#132d3e';
      const tr = trunk(g, x, base, -10, wd, (r() - 0.5) * wd * 2, col, 'rgba(120,170,190,.2)', r);
      for (let k = 0; k < 2; k++) {
        const by = lerp(base, 0, 0.35 + r() * 0.5), dir = r() < 0.5 ? -1 : 1;
        branch(g, x + tr.bend * 0.6 + dir * wd * 0.3, by, u * (0.3 + r() * 0.5), dir, wd * 0.28, col, r);
      }
    }
    // shrubs along the edge of the clearing
    for (let i = 0, n = Math.round(w / (u * 0.5)); i < n; i++) {
      const x = ((i + r()) / n) * w, s = u * (0.22 + r() * 0.2);
      leafDabs(g, x, hz - s * 0.2, s * 1.1, s * 0.5, 34, ['#0d2229', '#102a2e', '#153330'], s * 0.16, r, ['#2a5f58', '#356f60']);
    }
    gr = g.createLinearGradient(0, hz * 0.7, 0, hz);
    gr.addColorStop(0, 'rgba(60,115,125,0)'); gr.addColorStop(1, 'rgba(64,120,124,.22)');
    g.fillStyle = gr; g.fillRect(0, 0, w, hz);

    // the clearing floor
    gr = g.createLinearGradient(0, hz, 0, h);
    gr.addColorStop(0, '#1d4447'); gr.addColorStop(0.3, '#14302f'); gr.addColorStop(1, '#0a181c');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, hz);
    for (let x = 0; x <= w + 12; x += 12) g.lineTo(x, hz + Math.sin(x * 0.011 + 1) * u * 0.035 + Math.sin(x * 0.037) * u * 0.015);
    g.lineTo(w, h); g.closePath(); g.fill();
    // moss and shadow blots, flatter and larger towards the viewer
    const gh = h - hz;
    const moss = ['#27554a', '#1d4a4a', '#2f5c44', '#16383e', '#0c2026', '#234e52'];
    for (let i = 0; i < 150; i++) {
      const d = Math.pow(r(), 0.8), y = hz + d * gh, s = u * (0.25 + d * 0.8) * (0.5 + r());
      g.fillStyle = moss[(r() * moss.length) | 0]; g.globalAlpha = 0.1 + r() * 0.2;
      g.beginPath(); g.ellipse(r() * w, y, s, s * (0.16 + r() * 0.12), (r() - 0.5) * 0.2, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    // a pool of moonlight where the board stands
    const cx = board.x + board.s / 2, cy = Math.min(h, board.y + board.s);
    g.save(); g.translate(cx, cy); g.scale(1, 0.34);
    gr = g.createRadialGradient(0, 0, 0, 0, 0, board.s * 1.1);
    gr.addColorStop(0, 'rgba(120,190,180,.3)'); gr.addColorStop(0.5, 'rgba(90,160,160,.12)'); gr.addColorStop(1, 'rgba(90,160,160,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, board.s * 1.1, 0, TAU); g.fill();
    g.restore();

    // grass, stones, little flowers
    for (let i = 0; i < Math.round((w * gh) / (u * u * 0.05)); i++) {
      const d = r(), y = hz + u * 0.04 + d * (gh - u * 0.04), s = u * (0.07 + d * 0.11);
      tuft(g, r() * w, y, s, ['#2f6a58', '#3a7a5e', '#24564f', '#44866a'][(r() * 4) | 0], r);
    }
    for (let i = 0; i < Math.round(w / (u * 0.9)); i++) {
      const d = r(), x = r() * w, y = hz + u * 0.1 + d * (gh - u * 0.15), s = u * (0.06 + d * 0.08);
      g.fillStyle = '#0d1c24'; g.beginPath(); g.ellipse(x, y, s * 1.5, s * 0.8, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(110,160,175,.35)'; g.beginPath(); g.ellipse(x - s * 0.3, y - s * 0.3, s * 0.8, s * 0.3, -0.2, 0, TAU); g.fill();
    }
    for (let i = 0; i < Math.round(w / (u * 0.45)); i++) {
      const d = r(), x = r() * w, y = hz + u * 0.1 + d * (gh - u * 0.12), s = u * (0.012 + d * 0.012);
      const col = ['#e9f1ff', '#bcd7ff', '#f6e7b8', '#f2c4c9'][(r() * 4) | 0];
      for (let k = 0; k < 3 + ((r() * 4) | 0); k++) {
        const fx = x + (r() - 0.5) * u * 0.3, fy = y + (r() - 0.5) * u * 0.08;
        g.strokeStyle = '#2f6a58'; g.lineWidth = 1; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy + s * 3); g.stroke();
        g.fillStyle = col; g.globalAlpha = 0.85;
        for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(fx + Math.cos(p * 1.257) * s, fy + Math.sin(p * 1.257) * s, s * 0.75, 0, TAU); g.fill(); }
        g.globalAlpha = 1; g.fillStyle = '#e9b949'; g.beginPath(); g.arc(fx, fy, s * 0.55, 0, TAU); g.fill();
      }
    }

    // mushrooms: a few red ones, and pale ones that glow
    shrooms = [];
    for (let i = 0, n = clamp(Math.round(w / (u * 1.6)), 3, 9); i < n; i++) {
      const d = 0.08 + r() * 0.9, x = ((i + 0.2 + r() * 0.6) / n) * w, y = hz + u * 0.12 + d * (gh - u * 0.2), s = u * (0.1 + d * 0.09), glow = r() < 0.6;
      const k = 1 + ((r() * 3) | 0);
      for (let j = 0; j < k; j++) {
        const sx = x + (j - (k - 1) / 2) * s * 0.9, sy = y + (r() - 0.5) * s * 0.3, ss = s * (0.6 + r() * 0.6);
        mushroom(g, sx, sy, ss, glow, r);
        if (glow) shrooms.push({ x: sx, y: sy - ss * 0.95, s: ss, ph: r() * TAU });
      }
    }

    // the great trunks at the edges, close and dark, with roots and moss
    const big = [[-u * 0.18, 0.5, 1], [w + u * 0.2, 0.38, -1]];
    if (w > h * 1.25) big.push([u * 0.95, 0.06, 1], [w - u * 1.15, 0.03, -1]);
    for (const [x, d, s] of big) {
      const base = hz + d * gh + u * 0.05, wd = u * (d > 0.2 ? 0.95 : 0.42);
      g.fillStyle = 'rgba(3,8,13,.45)'; g.beginPath(); g.ellipse(x, base, wd * 1.5, wd * 0.22, 0, 0, TAU); g.fill();
      const col = d > 0.2 ? '#071019' : '#0b1a26';
      const tr = trunk(g, x, base, -20, wd, s * wd * 0.25, col, 'rgba(130,180,200,.28)', r);
      g.strokeStyle = 'rgba(40,75,90,.35)'; g.lineWidth = Math.max(1, wd * 0.03);
      for (let k = 0; k < 7; k++) {
        const bx = x + (r() - 0.5) * wd * 0.7, y0 = r() * base * 0.8;
        g.beginPath(); g.moveTo(bx + tr.bend * 0.5, y0); g.quadraticCurveTo(bx + tr.bend * 0.6 + wd * 0.05, y0 + u * 0.3, bx + tr.bend * 0.5, y0 + u * (0.4 + r() * 0.5)); g.stroke();
      }
      for (let k = 0; k < 3; k++) {
        const dir = k === 0 ? s : r() < 0.5 ? -1 : 1, len = wd * (0.9 + r() * 0.8);
        g.strokeStyle = col; g.lineWidth = wd * 0.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x + dir * wd * 0.4, base - wd * 0.35); g.quadraticCurveTo(x + dir * len * 0.8, base - wd * 0.1, x + dir * len * 1.25, base + wd * 0.08); g.stroke();
      }
      leafDabs(g, x + s * wd * 0.2, base - wd * 0.1, wd * 1.2, wd * 0.22, 46, ['#1c4a40', '#27584a', '#17393a'], wd * 0.1, r, ['#3f8068']);
      if (d > 0.2) branch(g, x + s * wd * 0.3, base * 0.42, u * 1.1, s, wd * 0.2, col, r);
    }

    // a dark roof of leaves along the top
    leafDabs(g, w / 2, -u * 0.25, w * 0.62, u * 0.42, Math.round(w / 2.2), ['#060f15', '#0a1a1e', '#0d2224'], u * 0.085, r, null);
  }

  function paintClump(sz, seed) {
    const dpr = E.dpr, c = canvas(sz * dpr, sz * dpr), g = c.getContext('2d'), r = rng(seed);
    g.scale(dpr, dpr);
    const dark = ['#07131a', '#0a1b20', '#0e2526', '#123030'], lit = ['#1e4a46', '#2a6258', '#3a7c68'];
    for (let i = 0; i < 6; i++) {
      const cx = sz * (0.28 + r() * 0.44), cy = sz * (0.25 + r() * 0.36);
      leafDabs(g, cx, cy, sz * 0.24, sz * 0.17, 70, dark, sz * 0.032, r, lit);
    }
    // a few sprays hanging off the bottom
    for (let i = 0; i < 4; i++) {
      const x = sz * (0.22 + r() * 0.56), y0 = sz * 0.52, len = sz * (0.14 + r() * 0.22);
      g.strokeStyle = '#0a1b20'; g.lineWidth = Math.max(1, sz * 0.006);
      g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + sz * 0.02, y0 + len * 0.5, x - sz * 0.01, y0 + len); g.stroke();
      for (let k = 0; k < 7; k++) {
        const y = y0 + (len * (k + 1)) / 7, s = sz * 0.024 * (1.1 - k / 10);
        g.fillStyle = r() < 0.3 ? lit[(r() * 2) | 0] : dark[1 + ((r() * 3) | 0)];
        g.beginPath(); g.ellipse(x + (k % 2 ? 1 : -1) * s * 0.9, y, s, s * 0.45, (k % 2 ? 0.6 : -0.6) + Math.PI / 2, 0, TAU); g.fill();
      }
    }
    return c;
  }

  function paintFern(sz) {
    const dpr = E.dpr, c = canvas(sz * dpr, sz * dpr), g = c.getContext('2d');
    g.scale(dpr, dpr);
    // a frond growing up from the bottom middle, arching to the right
    const pt = (u) => [sz * (0.5 + 0.3 * u * u), sz * (1 - 0.92 * u + 0.12 * u * u)];
    g.strokeStyle = '#0b1c1e'; g.lineWidth = sz * 0.014; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i <= 20; i++) { const [x, y] = pt(i / 20); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
    for (let i = 3; i < 30; i++) {
      const u = i / 30, [x, y] = pt(u), [x2, y2] = pt(u + 0.02), a = Math.atan2(y2 - y, x2 - x);
      const len = sz * 0.2 * Math.sin(Math.PI * Math.pow(u, 0.7)) + sz * 0.012;
      for (const s of [-1, 1]) {
        g.fillStyle = s < 0 ? '#12302e' : '#0a1d20';
        g.save(); g.translate(x, y); g.rotate(a + s * 1.15);
        g.beginPath(); g.ellipse(len * 0.5, 0, len * 0.5, sz * 0.016, 0, 0, TAU); g.fill();
        g.restore();
      }
    }
    return c;
  }

  // ------------------------------------------------------------ layout
  function layout(e) {
    E = e;
    const { w, h, hz, u, board } = E, land = w > h * 1.05;
    // the moon sits where the board leaves it room
    E.moon = land
      ? { x: clamp(board.x * 0.5, u * 0.9, board.x - u * 0.4), y: hz * 0.3, r: clamp(u * 0.34, 20, 60) }
      : { x: w * 0.74, y: clamp(board.y * 0.52, 60, hz * 0.4), r: clamp(u * 0.42, 20, 60) };
    R = rng(99);
    paintBack();

    const sz = clamp(Math.min(w, h) * 0.46, 170, 460);
    clumpSprites = [1, 2, 3, 4].map((s) => paintClump(sz, s * 131));
    clumps = [];
    const n = Math.max(4, Math.round(w / (sz * 0.36)));
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * w + (R() - 0.5) * sz * 0.15, side = Math.pow(Math.abs(x - w / 2) / (w / 2), 2);
      // over the board the leaves stay clear of the top row; at the sides they hang lower
      const own = sz * (0.85 + R() * 0.3), over = x > board.x - own * 0.4 && x < board.x + board.s + own * 0.4;
      const y = over ? Math.min(-own * 0.42, board.y - own * 0.9) : -own * (0.45 + R() * 0.08) + side * own * (land ? 0.3 : 0.14);
      clumps.push({ x, y, sz: own, k: (R() * 4) | 0, ph: R() * TAU, flip: R() < 0.5 ? -1 : 1, amp: 0.012 + R() * 0.014 });
    }

    // lanterns hang from the leaves on both sides
    lanterns = [];
    const lx = land ? [board.x * 0.6, w - board.x * 0.4] : [w * 0.13, w * 0.5];
    lx.forEach((x, i) => lanterns.push({ x, len: (land ? hz * (0.26 + i * 0.12) : board.y * (0.3 + i * 0.16)) + sz * 0.05, ph: i * 2.2, s: clamp(u * 0.16, 10, 26) }));

    const fs = clamp(Math.min(w, h) * 0.3, 110, 330);
    fernSprite = paintFern(fs);
    ferns = [];
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      ferns.push({ x: side < 0 ? fs * (0.02 + i * 0.09) - fs * 0.12 : w - fs * (0.02 + i * 0.09) + fs * 0.12, y: h + fs * 0.1, s: fs * (0.6 + R() * 0.5), rot: side * (0.25 + i * 0.22) + (R() - 0.5) * 0.1, flip: side < 0 ? 1 : -1, ph: R() * TAU });
    }
    // grass along the near edge
    blades = [];
    for (let x = -4; x < w + 6; x += 5 + R() * 8) blades.push({ x, l: u * (0.07 + R() * 0.13), lean: (R() - 0.5) * 0.5, ph: R() * TAU, c: R() < 0.3 ? '#12302e' : '#081519' });

    if (!fogSprite) {
      fogSprite = canvas(256, 128);
      const g = fogSprite.getContext('2d');
      g.translate(128, 64); g.scale(1, 0.5);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 128);
      gr.addColorStop(0, 'rgba(170,215,220,.5)'); gr.addColorStop(0.5, 'rgba(150,200,210,.18)'); gr.addColorStop(1, 'rgba(150,200,210,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 128, 0, TAU); g.fill();
    }
    fog = [];
    for (let i = 0; i < 6; i++) fog.push({ x: R() * w, y: hz + (R() - 0.65) * u * 0.9, w: w * (0.45 + R() * 0.5) + 200, h: u * (0.5 + R() * 0.6), v: (4 + R() * 7) * (R() < 0.5 ? -1 : 1), a: 0.16 + R() * 0.2, ph: R() * TAU });

    shafts = [];
    for (let i = 0; i < 4; i++) shafts.push({ x: E.moon.x + (i - 1.2) * u * 0.9, wd: u * (0.35 + R() * 0.5), ph: R() * TAU, a: 0.05 + R() * 0.04 });
    dapples = [];
    for (let i = 0; i < 5; i++) dapples.push({ x: R() * w, y: hz + (0.2 + R() * 0.75) * (h - hz), s: u * (0.8 + R() * 1.2), ph: R() * TAU, v: 3 + R() * 5 });

    // fireflies keep to the edges, away from the cells
    const keep = flies.filter((f) => f.freed);
    flies = [];
    const base = clamp(Math.round((w * h) / 52000), 8, 26);
    for (let i = 0; i < base; i++) flies.push(makeFly(null, null, '#f6e58a'));
    for (const f of keep) flies.push(makeFly(null, null, f.col, true));
    leaves = [];
    for (let i = 0; i < 5; i++) leaves.push(newLeaf(true));
  }

  function anchor() {
    const { w, h, board } = E;
    for (let i = 0; i < 30; i++) {
      const x = R() * w, y = h * 0.1 + R() * h * 0.88;
      const m = E.u * 0.25;
      if (x > board.x - m && x < board.x + board.s + m && y > board.y - m && y < board.y + board.s + m) continue;
      return [x, y];
    }
    return [R() * w, h * 0.95];
  }

  function makeFly(x, y, col, freed) {
    const [ax, ay] = anchor();
    return { ax, ay, x: x ?? ax, y: y ?? ay, fly: x == null ? 1 : 0, col, freed: !!freed || x != null, ph: R() * TAU, r1: 20 + R() * 50, r2: 10 + R() * 30, sp: 0.15 + R() * 0.35, tw: 0.6 + R() * 1.6, s: 0.7 + R() * 0.7 };
  }

  function newLeaf(anywhere) {
    const { w, h } = E;
    return { x: R() * w, y: anywhere ? R() * h : -20, vy: 14 + R() * 16, ph: R() * TAU, s: 4 + R() * 5, rot: R() * TAU, vr: (R() - 0.5) * 1.6, c: ['#b5523f', '#d9a646', '#8a9a4a', '#c97a3c'][(R() * 4) | 0], wait: anywhere ? 0 : R() * 9 };
  }

  // a wisp set free on the board joins the lights of the forest
  function release(x, y, col) {
    const freed = flies.filter((f) => f.freed);
    if (freed.length >= 46) flies.splice(flies.indexOf(freed[0]), 1);
    flies.push(makeFly(x, y, col, true));
  }

  // ------------------------------------------------------------ frames
  function drawBack(g, t, dt) {
    const { w, h, hz, u } = E;
    wind = Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.73 + 2) * 0.4;
    g.drawImage(back, 0, 0, w, h);

    // moonbeams slanting down through the trunks
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const s of shafts) {
      const a = s.a * (0.55 + 0.45 * Math.sin(t * 0.23 + s.ph));
      const x0 = s.x + Math.sin(t * 0.1 + s.ph) * u * 0.12, slant = (w / 2 - E.moon.x) * 0.5, y1 = hz + (h - hz) * 0.55;
      const gr = g.createLinearGradient(0, 0, 0, y1);
      gr.addColorStop(0, `rgba(150,200,225,${a})`); gr.addColorStop(1, 'rgba(150,200,225,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x0 - s.wd * 0.3, -5); g.lineTo(x0 + s.wd * 0.3, -5); g.lineTo(x0 + slant + s.wd, y1); g.lineTo(x0 + slant - s.wd, y1); g.closePath(); g.fill();
    }
    // slow light on the moss
    for (const d of dapples) {
      const x = d.x + Math.sin(t * 0.05 + d.ph) * u * 0.7, a = 0.05 + 0.04 * Math.sin(t * 0.2 + d.ph * 2);
      g.globalAlpha = a * 3;
      g.drawImage(fogSprite, x - d.s, d.y - d.s * 0.3, d.s * 2, d.s * 0.6);
    }
    g.globalAlpha = 1;
    for (const m of shrooms) {
      g.globalAlpha = 0.3 + 0.16 * Math.sin(t * 0.9 + m.ph);
      const s = m.s * 2.6;
      g.drawImage(glowSprite('#7df0dc'), m.x - s, m.y - s, s * 2, s * 2);
    }
    g.restore();

    // mist drifting along the ground
    for (const f of fog) {
      f.x += f.v * dt;
      if (f.x - f.w / 2 > w) f.x = -f.w / 2; else if (f.x + f.w / 2 < 0) f.x = w + f.w / 2;
      g.globalAlpha = f.a * (0.7 + 0.3 * Math.sin(t * 0.17 + f.ph));
      g.drawImage(fogSprite, f.x - f.w / 2, f.y - f.h / 2 + Math.sin(t * 0.13 + f.ph) * u * 0.05, f.w, f.h);
    }
    g.globalAlpha = 1;

    // someone watches from between the far trees, now and then
    eyes.in -= dt;
    if (eyes.in < 0 && eyes.on <= 0) {
      eyes.on = 5 + R() * 3; eyes.in = 22 + R() * 30; eyes.len = eyes.on;
      const left = R() < 0.5, lo = left ? u * 0.5 : E.board.x + E.board.s + u * 0.3, hi = left ? E.board.x - u * 0.3 : w - u * 0.5;
      eyes.x = hi > lo ? lerp(lo, hi, R()) : R() * w; eyes.y = hz - u * (0.25 + R() * 0.5); eyes.s = u * 0.022;
      if (!(hi > lo) && eyes.y > E.board.y - 10) eyes.y = Math.max(u * 0.4, E.board.y - u * 0.3);
    }
    if (eyes.on > 0) {
      eyes.on -= dt;
      const k = eyes.on / eyes.len, fade = clamp(Math.min(k, 1 - k) * 6, 0, 1), blink = Math.abs(((k * 3.3) % 1) - 0.5) < 0.04 ? 0.1 : 1;
      g.fillStyle = `rgba(240,225,140,${0.8 * fade})`;
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(eyes.x + s * eyes.s * 1.7, eyes.y, eyes.s, eyes.s * 0.8 * blink, 0, 0, TAU); g.fill(); }
    }

    // leaves coming down
    for (let i = 0; i < leaves.length; i++) {
      const l = leaves[i];
      if (l.wait > 0) { l.wait -= dt; continue; }
      l.y += l.vy * dt; l.x += (Math.sin(t * 0.9 + l.ph) * 16 + wind * 14) * dt; l.rot += l.vr * dt;
      if (l.y > h + 20) { leaves[i] = newLeaf(false); continue; }
      g.save(); g.translate(l.x, l.y); g.rotate(l.rot); g.scale(1, 0.45 + 0.4 * Math.sin(t * 1.3 + l.ph));
      g.fillStyle = l.c; g.globalAlpha = 0.6;
      g.beginPath(); g.moveTo(-l.s, 0); g.quadraticCurveTo(0, -l.s * 0.7, l.s, 0); g.quadraticCurveTo(0, l.s * 0.7, -l.s, 0); g.fill();
      g.restore();
    }
  }

  function drawFront(g, t, dt) {
    const { w, h, u } = E;
    // grass and ferns at the near edge
    g.lineCap = 'round';
    for (const b of blades) {
      const sway = b.lean + wind * 0.12 + Math.sin(t * 1.1 + b.ph) * 0.07;
      g.strokeStyle = b.c; g.lineWidth = Math.max(1.2, b.l * 0.1);
      g.beginPath(); g.moveTo(b.x, h + 2); g.quadraticCurveTo(b.x + sway * b.l * 0.3, h - b.l * 0.6, b.x + sway * b.l, h - b.l); g.stroke();
    }
    for (const f of ferns) {
      g.save(); g.translate(f.x, f.y); g.rotate(f.rot + wind * 0.035 + Math.sin(t * 0.8 + f.ph) * 0.025); g.scale(f.flip, 1);
      g.drawImage(fernSprite, -f.s / 2, -f.s, f.s, f.s);
      g.restore();
    }
    // leaves overhead
    for (const c of clumps) {
      g.save(); g.translate(c.x, c.y); g.rotate(Math.sin(t * 0.5 + c.ph) * c.amp + wind * 0.012); g.scale(c.flip, 1);
      g.drawImage(clumpSprites[c.k], -c.sz / 2, 0, c.sz, c.sz);
      g.restore();
    }
    // lanterns on their strings
    for (const l of lanterns) {
      const a = Math.sin(t * 0.9 + l.ph) * 0.05 + wind * 0.03, x = l.x + Math.sin(a) * l.len, y = Math.cos(a) * l.len - 8, s = l.s;
      g.strokeStyle = 'rgba(8,16,20,.9)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(l.x, -8); g.lineTo(x, y); g.stroke();
      g.save(); g.translate(x, y); g.rotate(-a);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.08 * Math.sin(t * 7 + l.ph) * Math.sin(t * 2.3);
      g.drawImage(glowSprite('#ffb45a'), -s * 5, s * 0.9 - s * 5, s * 10, s * 10);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.fillStyle = '#0a1418'; g.beginPath(); g.moveTo(-s * 0.55, s * 0.15); g.lineTo(0, -s * 0.2); g.lineTo(s * 0.55, s * 0.15); g.closePath(); g.fill();
      const gr = g.createLinearGradient(0, s * 0.15, 0, s * 1.6);
      gr.addColorStop(0, '#ffe2a0'); gr.addColorStop(0.6, '#ffb85e'); gr.addColorStop(1, '#e0843c');
      g.fillStyle = gr; g.beginPath(); g.roundRect(-s * 0.42, s * 0.15, s * 0.84, s * 1.4, s * 0.3); g.fill();
      g.strokeStyle = 'rgba(40,22,14,.6)'; g.lineWidth = Math.max(1, s * 0.07);
      g.beginPath(); g.moveTo(-s * 0.14, s * 0.2); g.lineTo(-s * 0.14, s * 1.5); g.moveTo(s * 0.14, s * 0.2); g.lineTo(s * 0.14, s * 1.5); g.stroke();
      g.fillStyle = '#0a1418'; g.fillRect(-s * 0.36, s * 1.5, s * 0.72, s * 0.14);
      g.restore();
    }
    // fireflies
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const f of flies) {
      if (f.fly < 1) {
        // a freed wisp rises, then drifts off to its place
        f.fly = Math.min(1, f.fly + dt / 3.2);
        const e = f.fly * f.fly * (3 - 2 * f.fly);
        if (f.sx === undefined) { f.sx = f.x; f.sy = f.y; }
        f.x = lerp(f.sx, f.ax, e) + Math.sin(f.fly * 9 + f.ph) * 14 * (1 - e);
        f.y = lerp(f.sy, f.ay, e) - Math.sin(Math.PI * f.fly) * u * 0.5;
      } else {
        f.x = f.ax + Math.sin(t * f.sp + f.ph) * f.r1 + Math.sin(t * f.sp * 2.3 + f.ph * 2) * f.r2;
        f.y = f.ay + Math.cos(t * f.sp * 1.3 + f.ph) * f.r2 + Math.sin(t * f.sp * 0.7 + f.ph * 3) * f.r1 * 0.4;
      }
      const tw = f.fly < 1 ? 1 : 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * f.tw + f.ph * 5), 2);
      const s = u * 0.085 * f.s * (f.fly < 1 ? 1.5 : 1);
      g.globalAlpha = tw;
      g.drawImage(glowSprite(f.col), f.x - s, f.y - s, s * 2, s * 2);
    }
    g.restore();
  }

  return { layout, drawBack, drawFront, release, get moon() { return E && E.moon; } };
}
