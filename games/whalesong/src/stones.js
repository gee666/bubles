// The stones. Each of the seven shapes has its own colour and its own carved
// sign, and the cells of one piece are drawn joined, as one smooth stone.
// A cell is painted once for every way it can be joined to its neighbours and
// kept as a small picture, so a full well costs a couple of hundred drawImage
// calls a frame.
import { SHAPES, BOX } from './rules.js?v=efcef782';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// I moon water, O honey, T heather, S moss, Z coral, J dusk blue, L amber.
// The stone itself is dark and muted; the colour is carried by the inlaid line and the sign.
export const PAL = [null,
  { h: 186, s: 42, l: 28 }, { h: 40, s: 50, l: 35 }, { h: 266, s: 30, l: 38 }, { h: 150, s: 30, l: 27 },
  { h: 2, s: 44, l: 37 }, { h: 219, s: 44, l: 34 }, { h: 22, s: 52, l: 35 },
];
export const hsl = (c, dl = 0, a = 1, ds = 0) => `hsla(${c.h},${clamp(c.s + ds, 0, 100)}%,${clamp(c.l + dl, 0, 100)}%,${a})`;
export const glowColor = (k, a = 1) => `hsla(${PAL[k].h},90%,80%,${a})`;

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The outline of one cell. Free sides are pulled in a little and their corners
// rounded; joined sides run on past the cell by ext. Where two joined sides
// meet, the piece turns a corner there (every shape but the square has no
// stone on that diagonal), so with notch the corner is cut back to the line
// the neighbours' free sides are on.
export function cellPath(g, x, y, cs, mask, inset, rad, ext = 0, notch = false) {
  const up = mask & 1, rt = mask & 2, dn = mask & 4, lf = mask & 8;
  const l = x + (lf ? -ext : inset), r = x + cs + (rt ? ext : -inset), t = y + (up ? -ext : inset), b = y + cs + (dn ? ext : -inset);
  const il = x + inset, ir = x + cs - inset, it = y + inset, ib = y + cs - inset;
  const tl = up || lf ? 0 : rad, tr = up || rt ? 0 : rad, br = dn || rt ? 0 : rad, bl = dn || lf ? 0 : rad;
  g.beginPath();
  if (notch && up && lf) { g.moveTo(l, it); g.lineTo(il, it); g.lineTo(il, t); } else g.moveTo(l + tl, t);
  if (notch && up && rt) { g.lineTo(ir, t); g.lineTo(ir, it); g.lineTo(r, it); }
  else { g.lineTo(r - tr, t); if (tr) g.quadraticCurveTo(r, t, r, t + tr); }
  if (notch && dn && rt) { g.lineTo(r, ib); g.lineTo(ir, ib); g.lineTo(ir, b); }
  else { g.lineTo(r, b - br); if (br) g.quadraticCurveTo(r, b, r - br, b); }
  if (notch && dn && lf) { g.lineTo(il, b); g.lineTo(il, ib); g.lineTo(l, ib); }
  else { g.lineTo(l + bl, b); if (bl) g.quadraticCurveTo(l, b, l, b - bl); }
  if (!(notch && up && lf)) { g.lineTo(l, t + tl); if (tl) g.quadraticCurveTo(l, t, l + tl, t); }
  g.closePath();
}

function spiral(g, cx, cy, r, turns, a0, dir = 1) {
  const n = Math.ceil(turns * 16);
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + dir * u * turns * TAU, rr = r * u;
    if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx, cy);
  }
  g.stroke();
}

// the sign carved into each kind of stone, stroked with whatever the context holds
export function rune(g, k, cx, cy, r) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (k === 1) {
    // two waves
    for (const dy of [-0.38, 0.38]) {
      g.beginPath();
      for (let i = 0; i <= 12; i++) { const u = i / 12 * 2 - 1, x = cx + u * r, y = cy + dy * r + Math.sin(u * Math.PI * 1.5) * r * 0.24; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
  } else if (k === 2) {
    // a ring around a seed
    g.beginPath(); g.arc(cx, cy, r * 0.85, 0, TAU); g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.3, 0, TAU); g.stroke();
  } else if (k === 3) {
    // three arms turning about the middle
    for (let j = 0; j < 3; j++) {
      g.beginPath();
      for (let i = 0; i <= 12; i++) { const u = i / 12, a = j * TAU / 3 - 0.6 + u * 2.3, rr = r * u; if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx, cy); }
      g.stroke();
    }
  } else if (k === 4) {
    // a leaf
    g.beginPath(); g.moveTo(cx - r * 0.8, cy + r * 0.7); g.quadraticCurveTo(cx - r * 0.7, cy - r * 0.8, cx + r * 0.8, cy - r * 0.7);
    g.quadraticCurveTo(cx + r * 0.7, cy + r * 0.8, cx - r * 0.8, cy + r * 0.7); g.stroke();
    g.beginPath(); g.moveTo(cx - r * 0.8, cy + r * 0.7); g.lineTo(cx + r * 0.35, cy - r * 0.3); g.stroke();
  } else if (k === 5) {
    // a star of four points
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 - Math.PI / 2, rr = i % 2 ? r * 0.32 : r; if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    g.closePath(); g.stroke();
  } else if (k === 6) {
    // a young moon
    g.beginPath(); g.arc(cx, cy, r * 0.85, Math.PI * 0.35, Math.PI * 1.65); g.stroke();
    g.beginPath(); g.arc(cx + r * 0.55, cy, r * 0.82, Math.PI * 0.62, Math.PI * 1.38); g.stroke();
  } else {
    // a shell
    spiral(g, cx, cy, r, 1.8, 0.4);
  }
}

export function createStones() {
  let cs = 0, dpr = 1, dev = 0, cache = new Map(), glows = [];
  const BLEED = 1;

  function body(k, mask) {
    const c = PAL[k], size = dev + BLEED * 2, cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d'), rng = seeded(k * 97 + mask * 13 + 5), o = BLEED, ext = dev * 0.6;
    const inset = dev * 0.035, rad = dev * 0.17, d = dev * 0.05;
    const path = (dx = 0, dy = 0) => cellPath(g, o + dx, o + dy, dev, mask, inset, rad, ext, k !== 2);
    path(); g.fillStyle = hsl(c); g.fill();
    g.save(); g.clip();
    // weathered stone: uneven pigment, then fine grain
    for (let i = 0; i < 5; i++) {
      const x = o + rng() * dev, y = o + rng() * dev, r = dev * (0.25 + rng() * 0.4), gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rng() < 0.45 ? hsl(c, 9, 0.22) : hsl(c, -12, 0.32)); gr.addColorStop(1, hsl(c, 0, 0));
      g.fillStyle = gr; g.fillRect(0, 0, size, size);
    }
    for (let i = 0; i < 46; i++) {
      g.fillStyle = rng() < 0.5 ? hsl(c, 20, 0.14) : hsl(c, -20, 0.26);
      g.beginPath(); g.arc(o + rng() * dev, o + rng() * dev, dev * (0.006 + rng() * 0.012), 0, TAU); g.fill();
    }
    // a narrow bevel: light from above on the free edges, shade below
    g.lineWidth = d * 2.2;
    g.strokeStyle = hsl(c, -22, 0.6); path(-d, -d); g.stroke();
    g.strokeStyle = hsl(c, 26, 0.34, -6); path(d, d); g.stroke();
    // a fine bright line inlaid a little way in, following the outline of the whole piece
    g.lineWidth = Math.max(1, dev * 0.032); g.strokeStyle = `hsla(${c.h},${Math.min(100, c.s + 40)}%,74%,.72)`; g.lineJoin = 'round';
    cellPath(g, o, o, dev, mask, dev * 0.15, dev * 0.09, ext, k !== 2); g.stroke();
    g.restore();
    g.lineWidth = Math.max(1.2, dev * 0.05); g.strokeStyle = hsl(c, -30, 0.96, -6); path(); g.stroke();
    // the sign, cut thin
    g.lineWidth = Math.max(1, dev * 0.042); g.strokeStyle = `hsla(${c.h},${Math.min(100, c.s + 44)}%,82%,.85)`;
    rune(g, k, o + dev / 2, o + dev / 2, dev * 0.17);
    return cv;
  }

  function glow(k) {
    const size = Math.ceil(dev * 2.4), cv = document.createElement('canvas'), m = size / 2;
    cv.width = cv.height = size;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, `hsla(${PAL[k].h},90%,72%,.42)`); gr.addColorStop(0.35, `hsla(${PAL[k].h},90%,64%,.16)`); gr.addColorStop(1, `hsla(${PAL[k].h},90%,60%,0)`);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    g.lineWidth = Math.max(1.2, dev * 0.055); g.strokeStyle = `hsla(${PAL[k].h},100%,92%,.95)`;
    rune(g, k, m, m, dev * 0.17);
    return cv;
  }

  return {
    get cs() { return cs; },
    // cell is the size of a cell in CSS pixels; it comes back snapped to whole device pixels
    resize(cell, ratio) {
      dpr = ratio; dev = Math.max(4, Math.floor(cell * dpr)); cs = dev / dpr;
      cache = new Map(); glows = [];
      return cs;
    },
    draw(g, k, mask, x, y, scale = 1) {
      let s = cache.get(k * 16 + mask);
      if (!s) cache.set(k * 16 + mask, (s = body(k, mask)));
      const b = BLEED / dpr * scale, w = (dev + BLEED * 2) / dpr * scale;
      g.drawImage(s, x - b, y - b, w, w);
    },
    // the lit sign, drawn over a stone; meant for the 'lighter' blend
    glow(g, k, x, y, scale = 1) {
      const s = glows[k] || (glows[k] = glow(k)), w = s.width / dpr * scale;
      g.drawImage(s, x + cs * scale / 2 - w / 2, y + cs * scale / 2 - w / 2, w, w);
    },
    // a whole piece in its first rotation, centred on a point; for the bubbles beside the well
    mini(g, k, cx, cy, cell) {
      const cells = SHAPES[k][0], sc = cell / cs;
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const [x, y] of cells) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const ox = cx - (x0 + x1 + 1) / 2 * cell, oy = cy - (y0 + y1 + 1) / 2 * cell;
      for (const [x, y] of cells) {
        let m = 0;
        for (const [ax, ay] of cells) { if (ax === x && ay === y - 1) m |= 1; if (ax === x + 1 && ay === y) m |= 2; if (ax === x && ay === y + 1) m |= 4; if (ax === x - 1 && ay === y) m |= 8; }
        this.draw(g, k, m, ox + x * cell, oy + y * cell, sc);
      }
    },
  };
}

export { BOX };
