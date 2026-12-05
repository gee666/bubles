// The place the game is set in: a cove at night. Two headlands, a cottage with
// one lit window, three standing stones, the sea between them, a meadow, and
// the carved slab the stones slide on.
//
// The land is painted once per screen size (paintLand). What moves is drawn
// every frame on two other canvases: the heaven (stars, moon, waves) sits
// behind the land, and the rest (mist, smoke, fireflies, grass) in front of it.
//
// The world answers to the game through one number, `prog`: the rank of the
// best stone so far. Stars come out, the moon fills, the carvings on the
// standing stones start to glow and the bellflowers light up as it grows.

import { TAU, rng, spiral, glow } from './glyphs.js?v=2a62faca';

const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hsl = (c, dl = 0, a = 1) => `hsla(${c[0]},${c[1]}%,${clamp(c[2] + dl, 0, 100)}%,${a})`;
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// Fills a shape the way a wet brush would: one flat colour, then lighter and
// darker blooms inside it.
function wash(g, path, col, rnd, box, n = 14, strength = 0.1) {
  path(g); g.fillStyle = hsl(col); g.fill();
  g.save(); path(g); g.clip();
  const [bx, by, bw, bh] = box, big = Math.max(bw, bh);
  for (let i = 0; i < n; i++) {
    const x = bx + rnd() * bw, y = by + rnd() * bh, r = big * (0.12 + rnd() * 0.3), up = rnd() < 0.5;
    const b = g.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, hsl(col, up ? 9 : -6, strength)); b.addColorStop(0.75, hsl(col, up ? 9 : -6, strength * 0.6)); b.addColorStop(1, hsl(col, 0, 0));
    g.fillStyle = b; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();
}

// A round hill: the upper half of an ellipse standing on `base`, with faint
// rings inside it and light along its top.
function dome(g, cx, base, rx, ry, col, rnd, o = {}) {
  const path = (c) => { c.beginPath(); c.ellipse(cx, base, rx, ry, 0, PI, TAU); c.lineTo(cx + rx, base + (o.skirt || 0)); c.lineTo(cx - rx, base + (o.skirt || 0)); c.closePath(); };
  wash(g, path, col, rnd, [cx - rx, base - ry, rx * 2, ry], o.n || 12, o.strength || 0.1);
  g.save(); path(g); g.clip();
  g.lineWidth = 1;
  for (let j = 1; j <= 3; j++) {
    g.strokeStyle = hsl(col, 16, 0.07);
    g.beginPath(); g.ellipse(cx + rx * 0.06 * j, base, rx * (1 - j * 0.23), ry * (1 - j * 0.23), 0, PI, TAU); g.stroke();
  }
  g.restore();
  const rim = g.createLinearGradient(cx - rx, 0, cx + rx, 0);
  const lit = (a) => `rgba(120,205,205,${a * (o.rim === undefined ? 0.3 : o.rim)})`;
  rim.addColorStop(0, lit(0)); rim.addColorStop(0.35, lit(1)); rim.addColorStop(0.7, lit(0.5)); rim.addColorStop(1, lit(0));
  g.strokeStyle = rim; g.lineWidth = 1.4;
  g.beginPath(); g.ellipse(cx, base, rx, ry, 0, PI * 1.04, PI * 1.96); g.stroke();
}

function tree(g, x, y, h, r, rnd) {
  g.strokeStyle = '#0a1c28'; g.lineWidth = Math.max(1.5, r * 0.2); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r * 0.15, y - h * 0.5, x, y - h); g.stroke();
  const cy = y - h - r * 0.55, col = [188, 48, 13];
  wash(g, (c) => circle(c, x, cy, r), col, rnd, [x - r, cy - r, r * 2, r * 2], 6, 0.12);
  g.lineWidth = 1;
  for (const k of [0.72, 0.46]) { g.strokeStyle = hsl(col, 20, 0.14); circle(g, x - r * 0.06, cy - r * 0.04, r * k); g.stroke(); }
  g.strokeStyle = hsl(col, 24, 0.2); spiral(g, x - r * 0.06, cy - r * 0.04, r * 0.3, 1.5, rnd() * 6); g.stroke();
  g.strokeStyle = 'rgba(130,210,205,.3)'; g.lineWidth = 1.3;
  g.beginPath(); g.arc(x, cy, r, PI * 1.05, PI * 1.6); g.stroke();
}

function cottage(g, x, y, k, rnd, spots) {
  const w = 16 * k, h = 8.5 * k;
  // chimney, behind the thatch
  g.fillStyle = '#26324a'; rr(g, x + w * 0.2, y - h - 9 * k, 2.6 * k, 6 * k, 0.6 * k); g.fill();
  spots.chimney = { x: x + w * 0.2 + 1.3 * k, y: y - h - 9 * k };
  wash(g, (c) => rr(c, x - w / 2, y - h, w, h + k, 2 * k), [218, 26, 27], rnd, [x - w / 2, y - h, w, h], 8, 0.14);
  g.fillStyle = 'rgba(190,225,235,.1)'; rr(g, x - w / 2, y - h, w * 0.3, h + k, 2 * k); g.fill();
  const roof = (c) => {
    c.beginPath(); c.moveTo(x - w * 0.64, y - h + 1.2 * k);
    c.bezierCurveTo(x - w * 0.5, y - h - 10.5 * k, x + w * 0.5, y - h - 10.5 * k, x + w * 0.64, y - h + 1.2 * k);
    c.quadraticCurveTo(x, y - h + 3.2 * k, x - w * 0.64, y - h + 1.2 * k);
  };
  wash(g, roof, [262, 30, 15], rnd, [x - w * 0.64, y - h - 8 * k, w * 1.28, 10 * k], 8, 0.14);
  g.save(); roof(g); g.clip();
  g.strokeStyle = 'rgba(190,180,230,.13)'; g.lineWidth = 1;
  for (let j = 0; j < 6; j++) { g.beginPath(); g.ellipse(x, y - h + 2 * k, w * (0.2 + j * 0.1), k * (2.5 + j * 1.7), 0, PI, TAU); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(150,215,215,.35)'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(x - w * 0.6, y - h + 0.2 * k); g.bezierCurveTo(x - w * 0.46, y - h - 9.6 * k, x + w * 0.1, y - h - 8.4 * k, x + w * 0.2, y - h - 6.6 * k); g.stroke();
  // door
  g.fillStyle = '#12101f';
  g.beginPath(); g.moveTo(x - w * 0.34, y + k * 0.6); g.lineTo(x - w * 0.34, y - 3 * k); g.arc(x - w * 0.34 + 1.7 * k, y - 3 * k, 1.7 * k, PI, TAU); g.lineTo(x - w * 0.34 + 3.4 * k, y + k * 0.6); g.fill();
  g.fillStyle = '#e9b765'; circle(g, x - w * 0.34 + 2.6 * k, y - 1.8 * k, 0.28 * k); g.fill();
  // the window
  const wx = x + w * 0.2, wy = y - h * 0.5, wr = 2 * k;
  g.fillStyle = '#ffd27e'; circle(g, wx, wy, wr); g.fill();
  g.fillStyle = 'rgba(255,245,210,.7)'; circle(g, wx - wr * 0.2, wy - wr * 0.2, wr * 0.5); g.fill();
  g.strokeStyle = '#1a1830'; g.lineWidth = Math.max(1, 0.35 * k);
  g.beginPath(); g.moveTo(wx - wr, wy); g.lineTo(wx + wr, wy); g.moveTo(wx, wy - wr); g.lineTo(wx, wy + wr); g.stroke();
  circle(g, wx, wy, wr); g.stroke();
  spots.window = { x: wx, y: wy, r: wr };
}

function standingStone(g, x, y, w, h, tilt, rnd, spots) {
  g.save(); g.translate(x, y); g.rotate(tilt);
  const path = (c) => {
    c.beginPath(); c.moveTo(-w * 0.5, w * 0.3); c.lineTo(-w * 0.42, -h + w * 0.45);
    c.quadraticCurveTo(-w * 0.34, -h, 0, -h); c.quadraticCurveTo(w * 0.42, -h, w * 0.45, -h + w * 0.55);
    c.lineTo(w * 0.5, w * 0.3); c.closePath();
  };
  wash(g, path, [216, 24, 21], rnd, [-w / 2, -h, w, h], 8, 0.16);
  g.save(); path(g); g.clip();
  const side = g.createLinearGradient(-w / 2, 0, w / 2, 0);
  side.addColorStop(0, 'rgba(170,220,230,.3)'); side.addColorStop(0.35, 'rgba(170,220,230,0)'); side.addColorStop(1, 'rgba(0,0,10,.3)');
  g.fillStyle = side; g.fillRect(-w / 2, -h, w, h + w);
  g.restore();
  const a0 = rnd() * 6, r = w * 0.32, cy = -h * 0.62;
  g.strokeStyle = 'rgba(8,10,24,.5)'; g.lineWidth = 1.2; spiral(g, 0, cy, r, 2.2, a0); g.stroke();
  for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(8,10,24,.45)'; circle(g, 0, cy + r * 1.5 + i * r * 0.62, r * 0.14); g.fill(); }
  g.restore();
  spots.stones.push({ x: x + -cy * Math.sin(tilt), y: y + cy * Math.cos(tilt), r, a0: a0 + tilt });
}

// points along a rounded square, evenly spaced, with the outward normal at each
function perimeter(x, y, s, r, n) {
  const straight = s - 2 * r, total = 4 * straight + TAU * r, pts = [];
  const corners = [[x + s - r, y + r, -PI / 2], [x + s - r, y + s - r, 0], [x + r, y + s - r, PI / 2], [x + r, y + r, PI]];
  const starts = [[x + r, y, 1, 0], [x + s, y + r, 0, 1], [x + s - r, y + s, -1, 0], [x, y + s - r, 0, -1]];
  for (let i = 0; i < n; i++) {
    let d = (i / n) * total, side = 0;
    const seg = straight + (PI / 2) * r;
    while (d >= seg) { d -= seg; side++; }
    const [sx, sy, dx, dy] = starts[side];
    if (d < straight) pts.push([sx + dx * d, sy + dy * d, dy, -dx]);
    else {
      const [cx, cy, a0] = corners[side], a = a0 + (d - straight) / r;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
    }
  }
  return pts;
}

function slab(g, L, rnd, spots) {
  const { bx, by, S, m, pad, gap, cell } = L;
  const x = bx - m, y = by - m, w = S + 2 * m, R = S * 0.08;
  for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(1,3,10,.075)'; rr(g, x - i * 1.6, y + S * 0.022 - i * 0.5, w + i * 3.2, w + i * 3.2, R + i * 1.6); g.fill(); }
  wash(g, (c) => rr(c, x, y, w, w, R), [222, 38, 15], rnd, [x, y, w, w], 46, 0.09);
  g.strokeStyle = 'rgba(150,205,215,.26)'; g.lineWidth = 1.4; rr(g, x + 1, y + 1, w - 2, w - 2, R - 1); g.stroke();
  g.strokeStyle = 'rgba(2,4,12,.8)'; g.lineWidth = 1.2; rr(g, x, y, w, w, R); g.stroke();

  // a plaited cord carved round the rim
  const inset = m * 0.5, loops = Math.max(12, Math.round((4 * w) / (m * 2.1) / 4) * 4), n = loops * 14;
  const pts = perimeter(x + inset, y + inset, w - 2 * inset, R - inset, n), amp = m * 0.2;
  g.lineWidth = Math.max(1, m * 0.085); g.lineJoin = 'round';
  for (const s of [1, -1]) {
    g.strokeStyle = s > 0 ? 'rgba(150,210,208,.34)' : 'rgba(110,160,200,.3)';
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const p = pts[i % n], o = Math.sin((i / n) * loops * TAU) * amp * s;
      if (i) g.lineTo(p[0] + p[2] * o, p[1] + p[3] * o); else g.moveTo(p[0] + p[2] * o, p[1] + p[3] * o);
    }
    g.stroke();
  }
  spots.rim = pts;

  // the bed the stones lie in
  rr(g, bx, by, S, S, S * 0.055); g.fillStyle = 'rgba(4,7,18,.5)'; g.fill();
  g.strokeStyle = 'rgba(140,195,205,.14)'; g.lineWidth = 1; g.stroke();
  for (let i = 0; i < 16; i++) {
    const cx = bx + pad + (i % 4) * (cell + gap), cy = by + pad + ((i / 4) | 0) * (cell + gap);
    rr(g, cx, cy, cell, cell, cell * 0.26);
    g.fillStyle = 'rgba(3,5,15,.5)'; g.fill();
    const edge = g.createLinearGradient(cx, cy, cx + cell, cy + cell);
    edge.addColorStop(0, 'rgba(0,0,6,.6)'); edge.addColorStop(0.5, 'rgba(0,0,6,0)'); edge.addColorStop(1, 'rgba(150,205,220,.16)');
    g.strokeStyle = edge; g.lineWidth = 1.5; g.stroke();
    g.strokeStyle = 'rgba(150,205,220,.055)'; g.lineWidth = 1;
    spiral(g, cx + cell / 2, cy + cell / 2, cell * 0.2, 1.7, i * 1.3); g.stroke();
  }
}

export function paintLand(cv, L) {
  const { W, H, dpr, hor, shore, k, ku } = L;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const rnd = rng(4242), spots = { stones: [], shrooms: [] }, hw = L.headland, GH = H - shore;

  // islands far out
  for (const [fx, w, h] of [[0.4, 20, 4.5], [0.6, 28, 6.5], [0.5, 12, 3]]) dome(g, W * fx, hor + 1, w * k, h * k, [206, 44, 17], rnd, { rim: 0.4, n: 4 });

  // the left headland and the cottage
  const lx = hw * 0.36, ltop = shore + 2 - 34 * k;
  cottage(g, lx - 3 * k, ltop + 2.2 * k, k, rnd, spots);
  dome(g, lx, shore + 2, hw * 0.66, 34 * k, [200, 46, 14], rnd, { skirt: 6 });
  tree(g, hw * 0.78, shore - 13 * k, 7 * k, 5.5 * k, rnd);
  tree(g, hw * 0.6, shore - 12 * k, 5 * k, 4 * k, rnd);
  dome(g, hw * 0.72, shore + 2, hw * 0.32, 16 * k, [194, 48, 11.5], rnd, { skirt: 6 });

  // the right headland and its three standing stones
  const rx = W - hw * 0.3, rtop = shore + 2 - 28 * k;
  standingStone(g, rx - 15 * k, rtop + 3.6 * k, 6 * k, 15 * k, -0.1, rnd, spots);
  standingStone(g, rx - 3 * k, rtop + 0.8 * k, 7.5 * k, 21 * k, 0.05, rnd, spots);
  standingStone(g, rx + 10 * k, rtop + 2.4 * k, 6 * k, 13 * k, 0.16, rnd, spots);
  dome(g, rx, shore + 2, hw * 0.62, 28 * k, [208, 44, 13], rnd, { skirt: 6 });
  tree(g, W - hw * 0.66, shore - 11 * k, 5 * k, 4.4 * k, rnd);
  dome(g, W - hw * 0.62, shore + 2, hw * 0.3, 13 * k, [198, 46, 11], rnd, { skirt: 6 });

  // the meadow
  const edge = (x) => shore + Math.sin(x * 0.011) * 1.4 * k + Math.sin(x * 0.029 + 1) * 0.7 * k;
  const ground = (c) => { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 6; x += 6) c.lineTo(x, edge(x)); c.lineTo(W, H); c.closePath(); };
  const gg = g.createLinearGradient(0, shore, 0, H);
  gg.addColorStop(0, '#0e2c38'); gg.addColorStop(0.3, '#0a1e2b'); gg.addColorStop(1, '#070f1b');
  ground(g); g.fillStyle = gg; g.fill();
  g.strokeStyle = 'rgba(170,225,225,.3)'; g.lineWidth = 1.3;
  g.beginPath(); for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, edge(x)); g.stroke();
  g.fillStyle = 'rgba(190,235,235,.22)';
  for (let x = 4; x < W; x += 9) { circle(g, x, edge(x) + 3.5 + Math.sin(x) * 1.2, 0.8); g.fill(); }

  const bands = [[0.16, 0.06, 0.8, 0.2, [196, 50, 12.5]], [0.92, 0.2, 0.75, 0.22, [204, 48, 11.5]], [0.26, 0.46, 0.95, 0.26, [214, 46, 10]], [0.86, 0.72, 0.85, 0.24, [224, 44, 8.5]]];
  for (const [cx, cy, bw, bh, col] of bands) dome(g, cx * W, shore + (cy + bh) * GH, bw * W, bh * GH, col, rnd, { skirt: H, rim: 0.55, n: 16, strength: 0.08 });

  // bushes, rocks and mushrooms, kept off the slab and the wish button
  const sx = L.bx - L.m, sy = L.by - L.m, sw = L.S + 2 * L.m, keep = sw * 0.05;
  const free = (x, y, r) => !(x + r > sx - keep && x - r < sx + sw + keep && y + r > sy - keep && y - r < sy + sw + keep * 2.5)
    && !(Math.abs(x - W / 2) < 150 + r && y > H - 110);
  const things = [];
  for (let i = 0; i < 400 && things.length < 30; i++) {
    const x = rnd() * W, y = shore + GH * (0.05 + rnd() * 0.92), depth = (y - shore) / GH, r = ku * (1.8 + depth * 2.4) * (0.7 + rnd() * 0.6);
    if (!free(x, y, r * 1.2) || things.some((o) => Math.hypot(o.x - x, o.y - y) < (o.r + r) * 1.3)) continue;
    things.push({ x, y, r, kind: rnd() < 0.42 ? 'bush' : rnd() < 0.6 ? 'rock' : 'shroom' });
  }
  things.sort((a, b) => a.y - b.y);
  for (const o of things) {
    if (o.kind === 'bush') {
      const col = [180 + rnd() * 26, 46, 11 + rnd() * 3];
      dome(g, o.x, o.y, o.r, o.r * (0.9 + rnd() * 0.3), col, rnd, { rim: 0.8, n: 5 });
      g.strokeStyle = hsl(col, 22, 0.2); g.lineWidth = 1; spiral(g, o.x, o.y - o.r * 0.42, o.r * 0.3, 1.6, rnd() * 6); g.stroke();
    } else if (o.kind === 'rock') {
      const col = [216, 22, 17];
      dome(g, o.x, o.y, o.r * 0.9, o.r * 0.55, col, rnd, { rim: 0.9, n: 4 });
      g.strokeStyle = 'rgba(160,210,220,.16)'; g.lineWidth = 1; spiral(g, o.x, o.y - o.r * 0.24, o.r * 0.2, 1.5, rnd() * 6); g.stroke();
    } else {
      const n = 2 + ((rnd() * 2) | 0);
      for (let j = 0; j < n; j++) {
        const mx = o.x + (j - (n - 1) / 2) * o.r * 0.6, mh = o.r * (0.5 + rnd() * 0.4), mr = o.r * (0.2 + rnd() * 0.1);
        g.strokeStyle = '#8a8fa0'; g.lineWidth = Math.max(1.2, mr * 0.34); g.lineCap = 'round';
        g.beginPath(); g.moveTo(mx, o.y); g.lineTo(mx + mr * 0.2, o.y - mh); g.stroke();
        g.fillStyle = '#9a4a52'; g.beginPath(); g.ellipse(mx + mr * 0.2, o.y - mh, mr, mr * 0.75, 0, PI, TAU); g.fill();
        g.fillStyle = 'rgba(255,235,210,.7)'; circle(g, mx + mr * 0.05, o.y - mh - mr * 0.35, mr * 0.14); g.fill();
        spots.shrooms.push({ x: mx + mr * 0.2, y: o.y - mh - mr * 0.3, r: mr });
      }
    }
  }
  // a few taller trees to the sides when there is room for them
  if (sx > ku * 20) {
    for (const fx of [0.3, 0.72]) for (const side of [0, 1]) {
      const x = side ? sx + sw + (W - sx - sw) * fx : sx * (1 - fx), y = shore + GH * (0.2 + rnd() * 0.35);
      if (free(x, y, ku * 3)) tree(g, x, y, ku * (7 + rnd() * 5), ku * (3.4 + rnd() * 1.6), rnd);
    }
  }
  slab(g, L, rnd, spots);
  return spots;
}

// ------------------------------------------------------------- the heaven
// Stars, the moon and the waves. Drawn on a canvas that only covers the sky
// and the sea, behind the land.
export function makeHeaven(L) {
  const rnd = rng(99);
  const stars = Array.from({ length: 240 }, (_, i) => ({ x: rnd(), y: rnd() ** 1.35, s: 0.5 + rnd() ** 3 * 1.4, sp: 0.5 + rnd() * 2.2, ph: rnd() * TAU, big: i % 17 === 5, warm: rnd() < 0.22 }));
  let shoot = null, nextShoot = 6, pulses = [];
  const MOONLIGHT = [255, 240, 200];

  function star(g, x, y, s, a, warm, big) {
    g.fillStyle = warm ? `rgba(255,228,185,${a})` : `rgba(228,238,255,${a})`;
    if (!big) { g.fillRect(x - s / 2, y - s / 2, s, s); return; }
    circle(g, x, y, s * 0.9); g.fill();
    g.strokeStyle = g.fillStyle; g.lineWidth = 0.7;
    const l = s * 4.5 * (0.6 + a * 0.6);
    g.beginPath(); g.moveTo(x - l, y); g.lineTo(x + l, y); g.moveTo(x, y - l); g.lineTo(x, y + l); g.stroke();
    g.strokeStyle = warm ? `rgba(255,228,185,${a * 0.25})` : `rgba(228,238,255,${a * 0.25})`;
    circle(g, x, y, s * 3.2); g.stroke();
  }

  function moon(g, t, lit) {
    const { x, y, r } = L.moon;
    g.save(); g.translate(x, y);
    g.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      g.strokeStyle = `rgba(255,244,210,${(0.05 + 0.07 * lit) * (1 - i * 0.28) * (0.7 + 0.3 * Math.sin(t * 0.5 + i * 2))})`;
      circle(g, 0, 0, r * (1.55 + i * 0.6 + 0.05 * Math.sin(t * 0.4 + i))); g.stroke();
    }
    // dots on the outer ring, turning slowly
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12 + t * 0.03;
      g.fillStyle = `rgba(255,244,210,${0.1 + 0.25 * lit})`;
      circle(g, Math.cos(a) * r * 2.15, Math.sin(a) * r * 2.15, 1.1); g.fill();
    }
    g.rotate(-0.42);
    g.fillStyle = 'rgba(70,96,135,.4)'; circle(g, 0, 0, r); g.fill();
    g.strokeStyle = 'rgba(200,220,240,.28)'; g.stroke();
    const f = clamp(lit, 0.05, 1);
    g.beginPath(); g.arc(0, 0, r, -PI / 2, PI / 2);
    if (f < 0.5) g.ellipse(0, 0, r * (1 - 2 * f), r, 0, PI / 2, -PI / 2, true);
    else g.ellipse(0, 0, r * (2 * f - 1), r, 0, PI / 2, PI * 1.5, false);
    const gr = g.createRadialGradient(r * 0.3, -r * 0.3, r * 0.05, 0, 0, r);
    gr.addColorStop(0, '#fffdf0'); gr.addColorStop(0.7, '#f8e6b0'); gr.addColorStop(1, '#eccb86');
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    g.fillStyle = 'rgba(196,150,90,.2)';
    for (const [cx, cy, cr] of [[0.35, -0.3, 0.2], [0.5, 0.35, 0.13], [-0.25, 0.3, 0.24], [-0.4, -0.35, 0.12], [0.05, 0.62, 0.09]]) { circle(g, cx * r, cy * r, cr * r); g.fill(); }
    g.restore();
    g.restore();
  }

  function waves(g, t) {
    const { W, hor, shore, k } = L, span = shore - hor;
    for (let j = 0; j < 5; j++) {
      const y = hor + span * (0.14 + j * 0.19) + Math.sin(t * 0.7 + j * 1.7) * 0.5, wl = k * (9 + j * 4.5), amp = k * (0.5 + j * 0.22);
      const off = ((t * (3 + j * 2.2) * (j % 2 ? -1 : 1)) % wl + wl) % wl;
      g.strokeStyle = `rgba(165,225,230,${0.1 + j * 0.035})`; g.lineWidth = 0.8 + j * 0.2;
      g.beginPath(); g.moveTo(off - wl, y);
      for (let x = off - wl; x < W + wl; x += wl) g.quadraticCurveTo(x + wl / 2, y - amp, x + wl, y);
      g.stroke();
    }
  }

  return {
    pulse(t) { pulses.push(t); },
    // wished: stars the player put there, as { x, y } shares of the sky
    draw(g, t, dt, prog, lit, wished) {
      const { W, hor } = L;
      const n = Math.min(stars.length, Math.round(60 + prog * 17));
      for (let i = 0; i < n; i++) {
        const s = stars[i], a = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph))) * (s.big ? 0.95 : 0.8) * Math.min(1, 1.25 - s.y * 0.7);
        star(g, s.x * W, s.y * hor * 0.96, s.s * (s.big ? 1.3 : 1), a, s.warm, s.big);
      }
      for (const w of wished) {
        const a = 0.75 + 0.25 * Math.sin(t * 1.7 + w.x * 40);
        g.globalCompositeOperation = 'lighter'; glow(g, [255, 232, 180], w.x * W, w.y * hor, 9, 0.5 * a); g.globalCompositeOperation = 'source-over';
        star(g, w.x * W, w.y * hor, 2.1, a, true, true);
      }
      // a shooting star now and then
      nextShoot -= dt;
      if (nextShoot <= 0 && !shoot) { shoot = { x: (0.1 + Math.random() * 0.8) * W, y: Math.random() * hor * 0.4, a: PI * (0.12 + Math.random() * 0.2) * (Math.random() < 0.5 ? 1 : -1) + PI / 2, t0: t }; nextShoot = 9 + Math.random() * 16; }
      if (shoot) {
        const e = (t - shoot.t0) / 0.9;
        if (e >= 1) shoot = null;
        else {
          const d = hor * 0.55, hx = shoot.x + Math.cos(shoot.a) * d * e, hy = shoot.y + Math.sin(shoot.a) * d * e, tl = d * 0.22 * Math.sin(e * PI);
          const gr = g.createLinearGradient(hx, hy, hx - Math.cos(shoot.a) * tl, hy - Math.sin(shoot.a) * tl);
          gr.addColorStop(0, `rgba(255,250,230,${Math.sin(e * PI)})`); gr.addColorStop(1, 'rgba(255,250,230,0)');
          g.strokeStyle = gr; g.lineWidth = 1.6; g.lineCap = 'round';
          g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - Math.cos(shoot.a) * tl, hy - Math.sin(shoot.a) * tl); g.stroke();
        }
      }
      moon(g, t, lit);
      // rings of light that leave the moon when it comes home
      pulses = pulses.filter((p) => t - p < 4);
      for (const p of pulses) {
        const e = (t - p) / 4, r = L.moon.r * (1 + e * 16);
        g.strokeStyle = `rgba(255,244,210,${(1 - e) ** 2 * 0.6})`; g.lineWidth = 2.5 * (1 - e) + 0.5;
        circle(g, L.moon.x, L.moon.y, r); g.stroke();
        g.globalCompositeOperation = 'lighter'; glow(g, MOONLIGHT, L.moon.x, L.moon.y, L.moon.r * (3 + e * 6), (1 - e) * 0.5); g.globalCompositeOperation = 'source-over';
      }
      waves(g, t);
    },
  };
}

// ------------------------------------------------------------- what moves on the land
export function makeScene(L, spots) {
  const { W, H, hor, shore, ku } = L, GH = H - shore, rnd = rng(777);

  const mist = document.createElement('canvas'); mist.width = 256; mist.height = 64;
  {
    const c = mist.getContext('2d'); c.scale(1, 0.25);
    const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(170,215,225,.5)'); gr.addColorStop(0.5, 'rgba(170,215,225,.2)'); gr.addColorStop(1, 'rgba(170,215,225,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
  }
  const mists = [[0.0, 0.9, 7, 0.16], [0.16, 1.2, -5, 0.11], [0.42, 1.4, 4, 0.08]].map(([y, w, v, a], i) => ({ y: shore + GH * y, w: Math.max(420, W * w), v, a, off: i * 0.37 }));

  const flies = Array.from({ length: 34 }, () => ({ x: rnd() * W, y: hor * 0.85 + rnd() * (H - hor * 0.85), a: 0.2 + rnd() * 0.5, b: 0.15 + rnd() * 0.4, ph: rnd() * TAU, r: 14 + rnd() * 30, s: 1.6 + rnd() * 1.6, front: rnd() < 0.25 }));

  // grass along the bottom edge, tall in the corners and short under the wish button
  const maxH = clamp(H * 0.12, 54, 124), blades = [];
  for (let x = -6; x < W + 6; x += 5 + rnd() * 7) {
    const e = Math.abs((2 * x) / W - 1), h = maxH * (0.2 + 0.8 * e ** 1.7) * (0.45 + rnd() * 0.55);
    blades.push({ x, h, lean: (rnd() - 0.5) * 0.5, ph: rnd() * TAU, w: 2 + h * 0.035, tone: (rnd() * 3) | 0 });
  }
  const TONES = ['#040b14', '#07151f', '#0b2530'];

  // fern curls and bellflowers in the two corners
  const curls = [], bells = [];
  for (const side of [0, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side ? W - rnd() * W * 0.2 : rnd() * W * 0.2;
      curls.push({ x, h: maxH * (0.75 + rnd() * 0.6), dir: side ? -1 : 1, ph: rnd() * TAU });
    }
    for (let i = 0; i < 3; i++) {
      const x = side ? W - (0.03 + rnd() * 0.2) * W : (0.03 + rnd() * 0.2) * W;
      bells.push({ x, h: maxH * (0.8 + rnd() * 0.55), dir: side ? -1 : 1, ph: rnd() * TAU, need: 0 });
    }
  }
  bells.sort((a, b) => a.h - b.h).forEach((b, i) => { b.need = 1.5 + i * 1.5; });
  const BELL = [175, 195, 255], FLY = [215, 240, 150], WINDOW = [255, 200, 110], CARVE = [120, 235, 215], RIM = [150, 225, 230];

  function fliesDraw(g, t, prog, front) {
    const n = Math.min(flies.length, Math.round(9 + prog * 2.4));
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const f = flies[i];
      if (f.front !== front) continue;
      const x = f.x + Math.sin(t * f.a + f.ph) * f.r + Math.sin(t * f.b * 2.3 + f.ph * 2) * f.r * 0.4;
      const y = f.y + Math.cos(t * f.b + f.ph * 1.7) * f.r * 0.7;
      const a = Math.max(0, Math.sin(t * (0.5 + f.a) + f.ph * 3)) ** 1.5;
      glow(g, FLY, x, y, f.s * 5.5, a * 0.75);
      g.fillStyle = `rgba(250,255,210,${a})`; g.fillRect(x - f.s * 0.4, y - f.s * 0.4, f.s * 0.8, f.s * 0.8);
    }
    g.globalCompositeOperation = 'source-over';
  }

  return {
    // behind the stones: mist, the lit window, chimney smoke, carvings, fireflies
    back(g, t, prog) {
      for (const m of mists) {
        const x = (((t * m.v + m.off * (W + m.w)) % (W + m.w)) + (W + m.w)) % (W + m.w) - m.w;
        g.globalAlpha = m.a; g.drawImage(mist, x, m.y - m.w * 0.09, m.w, m.w * 0.18);
      }
      g.globalAlpha = 1;

      const win = spots.window, ch = spots.chimney;
      g.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const e = (t * 0.07 + i / 5) % 1, r = L.k * (1.2 + e * 4.2);
        const x = ch.x + Math.sin(e * 5 + i * 1.3) * L.k * 2.4 + e * L.k * 9, y = ch.y - e * L.k * 30;
        g.strokeStyle = `rgba(200,215,235,${Math.sin(e * PI) ** 1.2 * 0.26})`; g.lineWidth = Math.max(1, L.k * 0.42);
        spiral(g, x, y, r, 1.4, -t * 0.5 - i * 1.9, i % 2 ? 1 : -1); g.stroke();
      }
      g.globalCompositeOperation = 'lighter';
      const flick = 0.72 + 0.14 * Math.sin(t * 5.3) * Math.sin(t * 2.1) + 0.1 * Math.sin(t * 0.9);
      glow(g, WINDOW, win.x, win.y, win.r * 6, flick * 0.7);

      // each standing stone wakes at its own rank
      spots.stones.forEach((s, i) => {
        const lit = clamp(prog - (3.5 + i * 2.5), 0, 1) * (0.7 + 0.3 * Math.sin(t * 1.1 + i * 2));
        if (lit <= 0) return;
        glow(g, CARVE, s.x, s.y, s.r * 3.4, lit * 0.5);
        g.strokeStyle = `rgba(150,255,235,${lit})`; g.lineWidth = 1.4; spiral(g, s.x, s.y, s.r, 2.2, s.a0); g.stroke();
        for (let j = 0; j < 3; j++) { g.fillStyle = `rgba(150,255,235,${lit * (0.5 + 0.5 * Math.sin(t * 2 - j))})`; circle(g, s.x, s.y + s.r * 1.5 + j * s.r * 0.62, s.r * 0.14); g.fill(); }
      });
      for (const [i, m] of spots.shrooms.entries()) glow(g, [255, 150, 130], m.x, m.y, m.r * 3.2, 0.2 + 0.14 * Math.sin(t * 0.8 + i * 1.9));

      // two lights walk round the plaited rim of the slab
      const rim = spots.rim;
      for (let j = 0; j < 2; j++) {
        const at = (((t * 0.022 + j * 0.5) % 1) * rim.length) | 0;
        for (let q = 0; q < 7; q++) {
          const p = rim[(at - q * 3 + rim.length * 2) % rim.length];
          glow(g, RIM, p[0], p[1], L.m * (1.1 - q * 0.1), 0.36 * (1 - q / 7));
        }
      }
      g.globalCompositeOperation = 'source-over';
      fliesDraw(g, t, prog, false);
    },

    // in front of everything: grass, fern curls, bellflowers
    front(g, t, prog) {
      const wind = (x, ph) => Math.sin(t * 0.9 + x * 0.012 + ph) * 0.6 + Math.sin(t * 0.37 + x * 0.004) * 0.4;
      g.lineCap = 'round';
      for (const c of curls) {
        const sw = wind(c.x, c.ph) * c.h * 0.05, tx = c.x + c.dir * c.h * 0.22 + sw, ty = H - c.h, r = c.h * 0.11;
        g.strokeStyle = '#143c44'; g.lineWidth = Math.max(2, c.h * 0.028);
        g.beginPath(); g.moveTo(c.x, H + 2); g.quadraticCurveTo(c.x - c.dir * c.h * 0.08, H - c.h * 0.6, tx, ty); g.stroke();
        spiral(g, tx + c.dir * r * 0.95, ty + r * 0.2, r, 1.6, c.dir > 0 ? PI + 0.2 : -0.2, c.dir); g.stroke();
      }
      for (const b of bells) {
        const sw = wind(b.x, b.ph) * b.h * 0.06, lit = clamp(prog - b.need, 0, 1);
        const tx = b.x + b.dir * b.h * 0.34 + sw, ty = H - b.h * 0.92;
        const at = (k) => { const u = 1 - k; return [u * u * b.x + 2 * u * k * (b.x - b.dir * b.h * 0.04) + k * k * tx, u * u * (H + 2) + 2 * u * k * (H - b.h * 1.08) + k * k * ty]; };
        g.strokeStyle = '#1b4a4c'; g.lineWidth = Math.max(1.6, b.h * 0.02);
        g.beginPath(); g.moveTo(b.x, H + 2); g.quadraticCurveTo(b.x - b.dir * b.h * 0.04, H - b.h * 1.08, tx, ty); g.stroke();
        for (let j = 0; j < 3; j++) {
          const [px, py] = at(0.62 + j * 0.18), s = b.h * (0.075 - j * 0.008), drop = s * 0.9;
          const swing = Math.sin(t * 1.3 + b.ph + j) * 0.12 + sw * 0.01;
          g.save(); g.translate(px, py); g.rotate(swing);
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, drop); g.stroke();
          g.translate(0, drop);
          if (lit > 0) { g.globalCompositeOperation = 'lighter'; glow(g, BELL, 0, s * 0.7, s * 3.6, lit * (0.5 + 0.12 * Math.sin(t * 1.7 + j + b.ph))); g.globalCompositeOperation = 'source-over'; }
          g.fillStyle = `rgb(${Math.round(30 + lit * 184)},${Math.round(54 + lit * 170)},${Math.round(80 + lit * 175)})`;
          g.beginPath(); g.moveTo(-s * 0.3, 0); g.bezierCurveTo(-s * 0.75, s * 0.2, -s * 0.6, s * 0.9, -s * 0.85, s * 1.25);
          g.quadraticCurveTo(0, s * 1.05, s * 0.85, s * 1.25); g.bezierCurveTo(s * 0.6, s * 0.9, s * 0.75, s * 0.2, s * 0.3, 0); g.fill();
          g.restore();
        }
      }
      for (let tone = 0; tone < 3; tone++) {
        g.fillStyle = TONES[tone]; g.beginPath();
        for (const b of blades) {
          if (b.tone !== tone) continue;
          const tx = b.x + b.lean * b.h + wind(b.x, b.ph) * b.h * 0.13, ty = H - b.h;
          g.moveTo(b.x - b.w, H + 2);
          g.quadraticCurveTo(b.x - b.w * 0.3 + b.lean * b.h * 0.25, H - b.h * 0.55, tx, ty);
          g.quadraticCurveTo(b.x + b.w * 0.6 + b.lean * b.h * 0.3, H - b.h * 0.5, b.x + b.w, H + 2);
        }
        g.fill();
      }
      fliesDraw(g, t, prog, true);
    },
  };
}
