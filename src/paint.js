// Everything you see in the game is painted here, with code, onto 2D canvases.
// The core trick is the layered "deformed polygon" watercolour wash: the same
// shape is filled many times at low alpha, each time with freshly jittered
// edges, so pigment pools in the middle and feathers out at the rim.

const TAU = Math.PI * 2;

export const PALETTE = [
  { name: 'madder', h: 10, s: 52, l: 47 },
  { name: 'ochre', h: 42, s: 64, l: 56 },
  { name: 'moss', h: 96, s: 28, l: 40 },
  { name: 'slate', h: 204, s: 38, l: 48 },
  { name: 'plum', h: 314, s: 25, l: 37 },
  { name: 'bone', h: 44, s: 36, l: 83 },
];

export const hsl = (h, s, l, a = 1) =>
  `hsla(${h},${Math.max(0, Math.min(100, s))}%,${Math.max(0, Math.min(100, l))}%,${a})`;

export function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mk(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return cv;
}

let grainTile = null;
function getGrain() {
  if (grainTile) return grainTile;
  const S = 256, cv = mk(S, S), c = cv.getContext('2d');
  const id = c.createImageData(S, S), rnd = mulberry(77);
  for (let i = 0; i < S * S; i++) {
    const v = 128 + (rnd() - 0.5) * 90 + (rnd() < 0.04 ? (rnd() - 0.5) * 120 : 0);
    id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v;
    id.data[i * 4 + 3] = 255;
  }
  c.putImageData(id, 0, 0);
  // soft fibres
  c.globalAlpha = 0.25;
  for (let i = 0; i < 160; i++) {
    c.strokeStyle = rnd() < 0.5 ? '#555' : '#aaa';
    c.lineWidth = 0.6;
    const x = rnd() * S, y = rnd() * S, a = rnd() * TAU, l = 6 + rnd() * 22;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  return (grainTile = cv);
}

export class Painter {
  constructor(ctx, seed = 1) { this.c = ctx; this.rand = mulberry(seed); }
  r(a = 1, b) { return b === undefined ? this.rand() * a : a + this.rand() * (b - a); }
  g() { return (this.rand() + this.rand() + this.rand() - 1.5) * 1.15; }
  pick(a) { return a[(this.rand() * a.length) | 0]; }
  col(k, dh = 5, ds = 5, dl = 4, a = 1) {
    return hsl(k.h + this.g() * dh, k.s + this.g() * ds, k.l + this.g() * dl, a);
  }

  deform(pts, depth, amt) {
    let p = pts;
    for (let d = 0; d < depth; d++) {
      const q = [];
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const v = a[2] === undefined ? 1 : a[2];
        q.push(a, [
          (a[0] + b[0]) / 2 + this.g() * len * amt * v,
          (a[1] + b[1]) / 2 + this.g() * len * amt * v,
          v * (0.55 + this.rand() * 0.9),
        ]);
      }
      p = q;
    }
    return p;
  }

  trace(pts) {
    const c = this.c;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  }

  wash(pts, color, o = {}) {
    const { layers = 12, alpha = 0.07, amt = 0.32, depth = 2, rim = 0 } = o;
    const c = this.c, base = this.deform(pts, 2, amt);
    c.save();
    c.fillStyle = color;
    c.globalAlpha = alpha;
    for (let i = 0; i < layers; i++) { this.trace(this.deform(base, depth, amt * 0.85)); c.fill(); }
    if (rim) {
      c.globalAlpha = rim; c.strokeStyle = color; c.lineWidth = 1.2;
      this.trace(base); c.stroke();
    }
    c.restore();
  }

  blob(cx, cy, rx, ry = rx, n = 9, wob = 0.22, rot = 0) {
    const pts = [], cr = Math.cos(rot), sr = Math.sin(rot);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, k = 1 + this.g() * wob;
      const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
      pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return pts;
  }

  // polygon below a ridge function, down to yBottom
  under(fn, x0, x1, yBottom, step = 40) {
    const pts = [];
    for (let x = x0; x <= x1 + 1; x += step) pts.push([x, fn(x)]);
    pts.push([x1 + 60, yBottom + 60], [x0 - 60, yBottom + 60]);
    return pts;
  }

  ridge(base, amp, wl) {
    const a = this.r(TAU), b = this.r(TAU), d = this.r(TAU);
    return (x) => base + amp * (Math.sin(x / wl + a) * 0.6 + Math.sin((x / wl) * 2.3 + b) * 0.3 + Math.sin((x / wl) * 5.1 + d) * 0.1);
  }

  // dry-brush stroke along an open polyline
  stroke(pts, w, color, o = {}) {
    const { alpha = 0.5, dry = 0.5 } = o;
    const c = this.c, n = Math.max(2, (w / 1.7) | 0);
    c.save();
    c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round';
    for (let b = 0; b < n; b++) {
      const off = (b / (n - 1) - 0.5) * w;
      c.globalAlpha = alpha * (0.35 + this.rand() * 0.65);
      c.lineWidth = 0.7 + this.rand() * 1.8;
      if (dry > 0) {
        c.setLineDash([this.r(14, 70) / (dry + 0.2), this.r(2, 16) * dry * 2]);
        c.lineDashOffset = this.r(90);
      }
      c.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], pp = pts[Math.max(i - 1, 0)];
        let nx = -(q[1] - pp[1]), ny = q[0] - pp[0];
        const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const taper = 0.55 + 0.45 * Math.sin((i / (pts.length - 1)) * Math.PI);
        const x = p[0] + nx * off * taper + this.g() * 0.5, y = p[1] + ny * off * taper + this.g() * 0.5;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.stroke();
    }
    c.restore();
  }

  // thin wobbly ink line
  ink(pts, w, color, alpha = 0.7, broken = true) {
    const c = this.c;
    c.save();
    c.strokeStyle = color; c.globalAlpha = alpha; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
    if (broken) { c.setLineDash([this.r(30, 110), this.r(3, 12)]); c.lineDashOffset = this.r(100); }
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      c.quadraticCurveTo(pts[i][0] + this.g() * w * 0.4, pts[i][1] + this.g() * w * 0.4, mx, my);
    }
    const e = pts[pts.length - 1];
    c.lineTo(e[0], e[1]);
    c.stroke();
    c.restore();
  }

  glow(x, y, r, color, alpha = 0.5) {
    const c = this.c, g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.save();
    c.globalCompositeOperation = 'screen'; c.globalAlpha = alpha; c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  grain(alpha = 0.3) {
    const c = this.c;
    c.save();
    c.globalCompositeOperation = 'source-atop'; c.globalAlpha = alpha * 0.3;
    c.fillStyle = c.createPattern(getGrain(), 'repeat');
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }

  arc(cx, cy, r, a0, a1, n = 14) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return pts;
  }

  leaf(x, y, len, wid, ang, fill, alpha = 1) {
    const c = this.c;
    c.save();
    c.translate(x, y); c.rotate(ang);
    c.globalAlpha = alpha; c.fillStyle = fill;
    c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(wid, len * 0.45, 0, len);
    c.quadraticCurveTo(-wid, len * 0.45, 0, 0);
    c.fill();
    c.restore();
  }
}

// ---------------------------------------------------------- small props

export function paintSplat(seed = 1, S = 96) {
  const cv = mk(S, S), c = cv.getContext('2d'), P = new Painter(c, seed);
  P.wash(P.blob(S / 2, S / 2, S * 0.26, S * 0.26, 8, 0.35), '#fff', { layers: 16, alpha: 0.12, amt: 0.45 });
  for (let i = 0; i < 5; i++) {
    const a = P.r(TAU), d = P.r(S * 0.28, S * 0.42);
    c.globalAlpha = 0.6; c.fillStyle = '#fff';
    c.beginPath(); c.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, P.r(1, 3.5), 0, TAU); c.fill();
  }
  return cv;
}

export function paintGlow(S = 64, core = 0.12) {
  const cv = mk(S, S), c = cv.getContext('2d');
  const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(core, 'rgba(255,255,255,.75)');
  g.addColorStop(0.4, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  return cv;
}

export function paintCradle() {
  const W = 320, H = 200, cv = mk(W, H), c = cv.getContext('2d'), P = new Painter(c, 9);
  // twig nest: a shallow bowl of crossing strokes
  const bowl = [];
  for (let i = 0; i <= 16; i++) { const a = Math.PI * (i / 16); bowl.push([160 - Math.cos(a) * 118, 70 + Math.sin(a) * 86]); }
  P.wash(bowl, hsl(26, 28, 17), { layers: 16, alpha: 0.14, amt: 0.1 });
  for (let i = 0; i < 46; i++) {
    const a0 = P.r(0.1, Math.PI - 0.1), a1 = a0 + P.g() * 1.1, r0 = P.r(0.75, 1.04), r1 = P.r(0.5, 1.04);
    const p0 = [160 - Math.cos(a0) * 118 * r0, 70 + Math.sin(a0) * 86 * r0], p1 = [160 - Math.cos(a1) * 118 * r1, 70 + Math.max(0, Math.sin(a1)) * 86 * r1];
    P.ink([p0, [(p0[0] + p1[0]) / 2 + P.g() * 10, (p0[1] + p1[1]) / 2 + 12], p1], P.r(1.5, 3.6), hsl(P.r(22, 42), P.r(18, 40), P.r(20, 50)), 0.85, false);
  }
  P.ink([[42, 70], [100, 62], [160, 66], [220, 61], [278, 70]], 3, 'rgb(24,17,13)', 0.8);
  for (let i = 0; i < 7; i++) P.leaf(P.r(60, 260), P.r(74, 120), P.r(18, 30), P.r(5, 8), P.g() * 1.2, hsl(P.r(80, 130), 22, P.r(22, 34)), 0.9);
  return cv;
}

export function paintDash() {
  const W = 1024, H = 32, cv = mk(W, H), c = cv.getContext('2d'), P = new Painter(c, 21);
  for (let x = 6; x < W; x += 34) P.stroke([[x, 16 + P.g() * 1.5], [x + 18, 16 + P.g() * 1.5]], 4, 'rgb(236,226,200)', { alpha: 0.75, dry: 0.5 });
  return cv;
}

// tileable strips: every element is drawn three times, shifted by the width
function tiled(c, W, fn) { for (const dx of [-W, 0, W]) { c.save(); c.translate(dx, 0); fn(); c.restore(); } }

const LEAF_DARKS = [{ h: 168, s: 26, l: 10 }, { h: 152, s: 22, l: 14 }, { h: 188, s: 26, l: 13 }, { h: 124, s: 18, l: 16 }, { h: 205, s: 24, l: 17 }];
const LEAF_WARM = [{ h: 40, s: 42, l: 36 }, { h: 14, s: 38, l: 32 }, { h: 80, s: 24, l: 28 }];

// One clump of leaves on a few twigs. The game hangs many of these in 3D
// above the board and turns each to face the camera.
export function paintClump(seed = 1) {
  const S = 256, cv = mk(S, S), c = cv.getContext('2d'), P = new Painter(c, 400 + seed * 17);
  const cx = S / 2, cy = S * 0.4;
  P.wash(P.blob(cx, cy + 10, 62, 50, 9, 0.3), P.col(LEAF_DARKS[0], 8, 4, 2), { layers: 6, alpha: 0.4, amt: 0.35 });
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = P.r(0.2, Math.PI - 0.2) + (P.rand() < 0.25 ? Math.PI : 0), l = P.r(40, 86);
    const e = [cx + Math.cos(a) * l, cy + Math.sin(a) * l * 0.9];
    P.ink([[cx + P.g() * 8, cy + P.g() * 8], [(cx + e[0]) / 2 + P.g() * 8, (cy + e[1]) / 2 + P.g() * 8], e], 2.2, 'rgb(14,18,16)', 0.95, false);
    tips.push(e, [(cx + e[0]) / 2, (cy + e[1]) / 2], [cx, cy]);
  }
  for (let i = 0; i < 46; i++) {
    const t = P.pick(tips), k = P.rand() < 0.06 ? P.pick(LEAF_WARM) : P.pick(LEAF_DARKS);
    const x = t[0] + P.g() * 16, y = t[1] + P.g() * 14, len = P.r(34, 70), wid = len * P.r(0.2, 0.32);
    const out = Math.atan2(y - cy, x - cx) - Math.PI / 2, ang = out * 0.5 + P.g() * 0.7;
    P.leaf(x, y, len, wid, ang, P.col({ h: k.h, s: k.s, l: k.l + (i / 46) * 6 }, 6, 4, 3), 0.97);
    c.save(); c.translate(x, y); c.rotate(ang);
    c.strokeStyle = hsl(k.h, k.s, k.l + 18, 0.35); c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(wid * 0.15, len * 0.5, 0, len - 4); c.stroke();
    c.restore();
  }
  P.grain(0.35);
  return cv;
}

// A hanging twig with a seed pod or a few pale blossoms at the end.
export function paintVine(seed = 1) {
  const W = 128, H = 512, cv = mk(W, H), c = cv.getContext('2d'), P = new Painter(c, 900 + seed * 31);
  const sway = P.g() * 22, len = P.r(300, 470), x = W / 2;
  P.ink([[x, 0], [x + sway * 0.4, len * 0.5], [x + sway, len]], 2, 'rgb(14,18,16)', 0.95, false);
  for (let j = 0; j < 7; j++) {
    const t = P.r(0.1, 1), k = P.pick(LEAF_DARKS);
    P.leaf(x + sway * t * t, len * t, P.r(24, 44), P.r(6, 11), (P.rand() < 0.5 ? -1 : 1) * P.r(0.5, 1.2), P.col(k, 6, 4, 4), 0.96);
  }
  if (seed % 2) {
    c.fillStyle = hsl(30, 32, 26); c.beginPath(); c.ellipse(x + sway, len + 10, 7, 12, sway * 0.01, 0, TAU); c.fill();
    c.fillStyle = hsl(40, 40, 46, 0.5); c.beginPath(); c.ellipse(x + sway - 2, len + 7, 2, 6, 0, 0, TAU); c.fill();
  } else for (let j = 0; j < 5; j++) { c.fillStyle = hsl(40, 30, 78, 0.85); c.beginPath(); c.arc(x + sway + P.g() * 12, len + P.g() * 10, P.r(2, 4.5), 0, TAU); c.fill(); }
  return cv;
}

// Opaque bark that wraps round the boughs and poles, which are real 3D tubes.
export function paintBark(along = false) {
  const W = 128, H = 256, cv = mk(along ? H : W, along ? W : H), c = cv.getContext('2d'), P = new Painter(c, 61);
  if (along) { c.translate(H, 0); c.rotate(Math.PI / 2); }
  c.fillStyle = hsl(30, 18, 24); c.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    const x = P.r(W);
    P.stroke([[x, 0], [x + P.g() * 5, H / 2], [x + P.g() * 5, H]], P.r(4, 12), hsl(32 + P.g() * 8, 22, P.r(18, 48)), { alpha: 0.6, dry: 0.7 });
  }
  for (let y = P.r(20, 60); y < H; y += P.r(50, 110)) P.ink([[0, y + P.g() * 3], [W / 2, y + 3], [W, y + P.g() * 3]], 2.4, 'rgb(16,12,10)', 0.7, false);
  return cv;
}

// Ground seen from above: grey dabs that the game tints per world.
export function paintFloor() {
  const S = 256, cv = mk(S, S), c = cv.getContext('2d'), P = new Painter(c, 55);
  c.fillStyle = 'rgb(150,150,150)'; c.fillRect(0, 0, S, S);
  c.lineCap = 'round';
  for (let i = 0; i < 700; i++) {
    const x = P.r(S), y = P.r(S), l = P.r(4, 14), a = -Math.PI / 2 + P.g() * 0.5, v = P.r(90, 235) | 0;
    c.strokeStyle = 'rgba(' + v + ',' + v + ',' + v + ',.7)'; c.lineWidth = P.r(1, 2.6);
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); c.stroke(); }
  }
  P.grain(0.5);
  return cv;
}

export function paintGrass() {
  const W = 2048, H = 384, cv = mk(W, H), c = cv.getContext('2d'), P = new Painter(c, 2718);
  c.lineCap = 'round';
  const g = c.createLinearGradient(0, H - 90, 0, H);
  g.addColorStop(0, 'rgba(8,14,13,0)'); g.addColorStop(0.5, 'rgba(8,14,13,.96)'); g.addColorStop(1, 'rgba(8,14,13,1)');
  c.fillStyle = g; c.fillRect(0, H - 90, W, 90);
  for (let i = 0; i < 900; i++) {
    const x = P.r(W), h = 50 + Math.pow(P.rand(), 2.2) * 250, lean = P.g() * 60;
    const col = hsl(P.r(140, 190), P.r(14, 28), P.r(5, 14)), w = P.r(1.5, 5);
    const flower = P.rand() < 0.035 && h > 110, seed = P.rand() < 0.07 && h > 140;
    const fc = P.pick([hsl(40, 30, 74), hsl(12, 40, 48), hsl(42, 55, 55), hsl(310, 20, 50)]);
    tiled(c, W, () => {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(x, H + 4); c.quadraticCurveTo(x + lean * 0.2, H - h * 0.6, x + lean, H - h); c.stroke();
      if (flower) {
        c.fillStyle = fc;
        for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU; c.beginPath(); c.arc(x + lean + Math.cos(a) * 4, H - h + Math.sin(a) * 4, 3, 0, TAU); c.fill(); }
      } else if (seed) {
        c.fillStyle = hsl(36, 26, 30);
        c.beginPath(); c.ellipse(x + lean, H - h - 8, 3.5, 13, lean * 0.006, 0, TAU); c.fill();
      }
    });
  }
  P.grain(0.3);
  return cv;
}

