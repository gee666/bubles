// The stones. Each of the seven shapes is a dark stone of its own colour with
// a knot of light running through it; the cells of one piece are drawn joined,
// as one stone carrying one knot. A cell is painted once for every way it can
// be joined to its neighbours and kept as a small picture, so a full well
// costs a couple of hundred drawImage calls a frame.
import { SHAPES, BOX } from './rules.js?v=e9bb201e';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// I moon water, O honey, T heather, S moss, Z coral, J dusk blue, L amber.
// The stone is dark; the knot and its light carry the colour.
export const PAL = [null,
  { h: 184, s: 44, l: 21 }, { h: 42, s: 46, l: 23 }, { h: 268, s: 32, l: 27 }, { h: 146, s: 34, l: 19 },
  { h: 4, s: 42, l: 26 }, { h: 216, s: 46, l: 25 }, { h: 24, s: 48, l: 24 },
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

// The knot. A band of two strands runs through every cell of a piece: it
// plaits where the piece runs straight or turns, parts three ways where three
// cells meet, and loops back at each end, so the whole piece carries one
// closed knot. Each strand enters and leaves a cell at two fixed places on a
// joined side, which is why a piece cut by a cleared row still closes: the cut
// cell simply becomes an end. Paths are in a unit cell and drawn for one
// canonical set of joined sides, then turned.
const A = 0.17, C = 0.5, E = 0.08;
const CANON = [
  // [joined sides, strands]; each strand is a list of cubic segments, the first point is the start
  [0, [[[C - 0.25, C], [C - 0.25, C - 0.33, C + 0.25, C - 0.33, C + 0.25, C], [C + 0.25, C + 0.33, C - 0.25, C + 0.33, C - 0.25, C]]]],
  // an end: joined above, the band comes down, swells and turns back
  [1, [[[C - A, -E], [C - A, 0.26, C - 0.33, 0.36, C - 0.33, 0.6], [C - 0.33, 0.8, C - 0.15, 0.87, C, 0.87], [C + 0.15, 0.87, C + 0.33, 0.8, C + 0.33, 0.6], [C + 0.33, 0.36, C + A, 0.26, C + A, -E]]]],
  // straight through, above to below: the strands change sides
  [5, [[[C + A, -E], [C + A, 0.36, C - A, 0.64, C - A, 1 + E]], [[C - A, -E], [C - A, 0.36, C + A, 0.64, C + A, 1 + E]]]],
  // a turn, above to the right: the strands cross on the way round
  [3, [[[C + A, -E], [C + A, 0.44, 0.56, C + A, 1 + E, C + A]], [[C - A, -E], [C - A, 0.22, 0.78, C - A, 1 + E, C - A]]]],
  // three ways, all but below
  [11, [[[-E, C + A], [0.3, C + A + 0.13, 0.7, C + A + 0.13, 1 + E, C + A]], [[-E, C - A], [0.2, C - A, C - A, 0.2, C - A, -E]], [[C + A, -E], [C + A, 0.2, 0.8, C - A, 1 + E, C - A]]]],
  // four ways
  [15, [[[-E, C - A], [0.2, C - A, C - A, 0.2, C - A, -E]], [[C + A, -E], [C + A, 0.2, 0.8, C - A, 1 + E, C - A]], [[1 + E, C + A], [0.8, C + A, C + A, 0.8, C + A, 1 + E]], [[C - A, 1 + E], [C - A, 0.8, 0.2, C + A, -E, C + A]]]],
];
const turnMask = (m) => ((m << 1) | (m >> 3)) & 15;
function knotFor(mask) {
  for (const [canon, strands] of CANON) {
    let m = canon;
    for (let r = 0; r < 4; r++) { if (m === mask) return [r, strands]; m = turnMask(m); }
  }
  return [0, CANON[0][1]];
}
function strandPath(g, s) {
  g.beginPath(); g.moveTo(s[0][0], s[0][1]);
  for (let i = 1; i < s.length; i++) g.bezierCurveTo(s[i][0], s[i][1], s[i][2], s[i][3], s[i][4], s[i][5]);
}
// Strokes the knot of one cell. layers is a list of [width, style]; every strand gets all of
// them before the next strand is drawn, so a later strand's dark edge passes over an earlier one.
function knot(g, mask, x, y, size, layers) {
  const [r, strands] = knotFor(mask);
  g.save(); g.translate(x + size / 2, y + size / 2); g.rotate(r * Math.PI / 2); g.scale(size, size); g.translate(-0.5, -0.5);
  g.lineCap = 'butt'; g.lineJoin = 'round';
  for (const s of strands) for (const [w, style] of layers) { strandPath(g, s); g.lineWidth = w; g.strokeStyle = style; g.stroke(); }
  g.restore();
}

export function createStones() {
  let cs = 0, dpr = 1, dev = 0, cache = new Map(), glows = new Map();
  const BLEED = 1;

  function body(k, mask) {
    const c = PAL[k], size = dev + BLEED * 2, cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d'), rng = seeded(k * 97 + mask * 13 + 5), o = BLEED, ext = dev * 0.6;
    const inset = dev * 0.04, rad = dev * 0.26, d = dev * 0.05;
    const path = (dx = 0, dy = 0) => cellPath(g, o + dx, o + dy, dev, mask, inset, rad, ext, k !== 2);
    path(); g.fillStyle = hsl(c); g.fill();
    g.save(); g.clip();
    // dark stone, washed unevenly and grained
    for (let i = 0; i < 5; i++) {
      const x = o + rng() * dev, y = o + rng() * dev, r = dev * (0.3 + rng() * 0.4), gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rng() < 0.5 ? hsl(c, 8, 0.25) : hsl(c, -9, 0.4)); gr.addColorStop(1, hsl(c, 0, 0));
      g.fillStyle = gr; g.fillRect(0, 0, size, size);
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = rng() < 0.5 ? hsl(c, 16, 0.14) : hsl(c, -14, 0.3);
      g.beginPath(); g.arc(o + rng() * dev, o + rng() * dev, dev * (0.006 + rng() * 0.012), 0, TAU); g.fill();
    }
    // the knot's light lies on the stone around it
    const lg = g.createRadialGradient(o + dev / 2, o + dev / 2, 0, o + dev / 2, o + dev / 2, dev * 0.62);
    lg.addColorStop(0, `hsla(${c.h},80%,60%,.34)`); lg.addColorStop(1, `hsla(${c.h},80%,60%,0)`);
    g.fillStyle = lg; g.fillRect(0, 0, size, size);
    g.lineWidth = d * 2.2;
    g.strokeStyle = hsl(c, -14, 0.6); path(-d, -d); g.stroke();
    g.strokeStyle = `hsla(${c.h},60%,70%,.3)`; path(d, d); g.stroke();
    knot(g, mask, o, o, dev, [[0.17, hsl(c, -12, 0.92)], [0.105, `hsla(${c.h},${c.s + 34}%,${c.l + 36}%,1)`], [0.036, `hsla(${c.h},100%,90%,.9)`]]);
    g.restore();
    g.lineWidth = Math.max(1.2, dev * 0.05); g.strokeStyle = hsl(c, -15, 0.96); path(); g.stroke();
    return cv;
  }

  // the knot alight, with its halo; drawn over a stone with the 'lighter' blend
  function glow(k, mask) {
    const size = Math.ceil(dev * 2), cv = document.createElement('canvas'), m = size / 2, h = PAL[k].h;
    cv.width = cv.height = size;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, `hsla(${h},90%,70%,.36)`); gr.addColorStop(0.4, `hsla(${h},90%,64%,.14)`); gr.addColorStop(1, `hsla(${h},90%,60%,0)`);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    g.save(); g.beginPath(); g.rect(m - dev / 2, m - dev / 2, dev, dev); g.clip();
    knot(g, mask, m - dev / 2, m - dev / 2, dev, [[0.16, `hsla(${h},100%,74%,.35)`], [0.09, `hsla(${h},100%,90%,.95)`]]);
    g.restore();
    return cv;
  }

  return {
    get cs() { return cs; },
    // cell is the size of a cell in CSS pixels; it comes back snapped to whole device pixels
    resize(cell, ratio) {
      dpr = ratio; dev = Math.max(4, Math.floor(cell * dpr)); cs = dev / dpr;
      cache = new Map(); glows = new Map();
      return cs;
    },
    draw(g, k, mask, x, y, scale = 1) {
      let s = cache.get(k * 16 + mask);
      if (!s) cache.set(k * 16 + mask, (s = body(k, mask)));
      const b = BLEED / dpr * scale, w = (dev + BLEED * 2) / dpr * scale;
      g.drawImage(s, x - b, y - b, w, w);
    },
    glow(g, k, mask, x, y, scale = 1) {
      let s = glows.get(k * 16 + mask);
      if (!s) glows.set(k * 16 + mask, (s = glow(k, mask)));
      const w = s.width / dpr * scale;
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
