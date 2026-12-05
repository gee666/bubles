// The stones and what lives on them. A stone's body is painted once into a
// sprite; the small picture on it is drawn again every frame so it can move:
// the drop wobbles, the moth breathes its wings, the owl blinks.
//
// Every picture is drawn in a unit circle around (0, 0). The caller scales the
// context, so all sizes here are fractions of that circle.

export const TAU = Math.PI * 2;
const PI = Math.PI;
const CREAM = '#f6ecd2', INK = '#17142a';

// stone: the body colour as [hue, saturation, lightness]. glow: the light it gives off.
export const KINDS = [
  null,
  { name: 'dewdrop', a: 'A', stone: [212, 46, 25], glow: [130, 205, 240] },
  { name: 'sprout', a: 'A', stone: [166, 44, 20], glow: [150, 225, 160] },
  { name: 'snail', a: 'A', stone: [284, 28, 27], glow: [240, 180, 190] },
  { name: 'mushroom', a: 'A', stone: [354, 38, 26], glow: [245, 145, 110] },
  { name: 'bellflower', a: 'A', stone: [228, 46, 31], glow: [170, 185, 255] },
  { name: 'moth', a: 'A', stone: [30, 36, 24], glow: [245, 215, 150] },
  { name: 'salmon', a: 'A', stone: [190, 54, 22], glow: [250, 175, 150] },
  { name: 'owl', a: 'An', stone: [258, 38, 29], glow: [205, 185, 250] },
  { name: 'hare', a: 'A', stone: [338, 32, 30], glow: [250, 205, 190] },
  { name: 'stag', a: 'A', stone: [152, 36, 21], glow: [240, 228, 170] },
  { name: 'moon', a: 'The', stone: [230, 52, 19], glow: [255, 240, 190] },
  { name: 'star', a: 'A', stone: [270, 46, 24], glow: [230, 215, 255] },
];
export const kind = (rank) => KINDS[Math.max(1, Math.min(rank, KINDS.length - 1))];

const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const ell = (g, x, y, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };

export function spiral(g, x, y, r, turns, a0 = 0, dir = 1) {
  g.beginPath();
  const n = Math.ceil(turns * 20);
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = a0 + dir * k * turns * TAU, rr = r * k;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
}

// a small repeatable random source, so a stone looks the same after every resize
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// a rounded square whose four corners differ a little, like a river stone
export function stonePath(g, x, y, s, seed) {
  const rnd = rng(seed * 977 + 13), r = [0, 0, 0, 0].map(() => s * (0.25 + rnd() * 0.07));
  g.beginPath();
  g.moveTo(x + r[0], y);
  g.lineTo(x + s - r[1], y); g.quadraticCurveTo(x + s, y, x + s, y + r[1]);
  g.lineTo(x + s, y + s - r[2]); g.quadraticCurveTo(x + s, y + s, x + s - r[2], y + s);
  g.lineTo(x + r[3], y + s); g.quadraticCurveTo(x, y + s, x, y + s - r[3]);
  g.lineTo(x, y + r[0]); g.quadraticCurveTo(x, y, x + r[0], y);
  g.closePath();
}

export const STONE_PAD = 0.14; // room around the stone in its sprite, as a share of its size

// The body of a stone: a dark jewel-coloured wash with a lit rim.
export function stoneSprite(rank, size, dpr) {
  const pad = size * STONE_PAD, px = Math.ceil((size + pad * 2) * dpr);
  const cv = document.createElement('canvas'); cv.width = cv.height = px;
  const g = cv.getContext('2d'); g.scale(dpr, dpr); g.translate(pad, pad);
  const [h, s, l] = kind(rank).stone, rnd = rng(rank * 131 + 7);
  const hsl = (dl, a = 1, ds = 0) => `hsla(${h},${s + ds}%,${Math.max(0, Math.min(100, l + dl))}%,${a})`;

  // a soft shadow under the stone
  for (let i = 0; i < 6; i++) {
    g.fillStyle = 'rgba(2,4,12,.085)';
    stonePath(g, -i * 0.9, size * 0.035 - i * 0.2, size + i * 1.8, rank); g.fill();
  }
  stonePath(g, 0, 0, size, rank);
  const body = g.createRadialGradient(size * 0.3, size * 0.24, size * 0.04, size * 0.5, size * 0.5, size * 0.85);
  body.addColorStop(0, hsl(15, 1, 4)); body.addColorStop(0.5, hsl(2)); body.addColorStop(1, hsl(-10, 1, 6));
  g.fillStyle = body; g.fill();

  g.save(); g.clip();
  // watercolour blooms
  for (let i = 0; i < 30; i++) {
    const x = rnd() * size, y = rnd() * size, r = size * (0.08 + rnd() * 0.24);
    const b = g.createRadialGradient(x, y, 0, x, y, r), up = rnd() < 0.5;
    b.addColorStop(0, hsl(up ? 16 : -12, 0.1)); b.addColorStop(0.7, hsl(up ? 16 : -12, 0.06)); b.addColorStop(1, hsl(0, 0));
    g.fillStyle = b; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(246,236,210,${0.03 + rnd() * 0.05})`;
    g.fillRect(rnd() * size, rnd() * size, 1, 1);
  }
  // a faint ring behind the picture, and a darker foot for the number
  g.strokeStyle = 'rgba(246,236,210,.09)'; g.lineWidth = Math.max(1, size * 0.012);
  circle(g, size / 2, size * 0.4, size * 0.34); g.stroke();
  const foot = g.createLinearGradient(0, size * 0.62, 0, size);
  foot.addColorStop(0, 'rgba(4,6,16,0)'); foot.addColorStop(1, 'rgba(4,6,16,.34)');
  g.fillStyle = foot; g.fillRect(0, size * 0.6, size, size * 0.4);
  // light along the upper left, inside the edge
  const rim = g.createLinearGradient(0, 0, size, size);
  const warm = rank >= 9 ? 'rgba(255,226,160,' : `hsla(${h},${s + 20}%,${l + 42}%,`;
  rim.addColorStop(0, warm + '.75)'); rim.addColorStop(0.45, warm + '.12)'); rim.addColorStop(1, warm + '.3)');
  g.strokeStyle = rim; g.lineWidth = size * (rank >= 11 ? 0.07 : 0.045);
  stonePath(g, 0, 0, size, rank); g.stroke();
  g.restore();

  g.strokeStyle = 'rgba(4,5,14,.75)'; g.lineWidth = Math.max(1, size * 0.014);
  stonePath(g, 0, 0, size, rank); g.stroke();
  return cv;
}

// one soft round light per colour, drawn with 'lighter' wherever something glows
const glows = new Map();
export function glowSprite(rgb) {
  const key = rgb.join(',');
  let cv = glows.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = cv.height = 96;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  gr.addColorStop(0, `rgba(${key},.9)`); gr.addColorStop(0.18, `rgba(${key},.5)`); gr.addColorStop(0.5, `rgba(${key},.13)`); gr.addColorStop(1, `rgba(${key},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
  glows.set(key, cv);
  return cv;
}
export function glow(g, rgb, x, y, r, a = 1) {
  if (a <= 0.003) return;
  g.globalAlpha = Math.min(1, a);
  g.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

// ------------------------------------------------------------- the pictures

function drop(g, t, ph) {
  const q = 1 + Math.sin(t * 1.7 + ph) * 0.035;
  g.translate(0, 0.9); g.scale(1 / q, q); g.translate(0, -0.9);
  const gr = g.createLinearGradient(0, -0.95, 0, 0.9);
  gr.addColorStop(0, '#e9f9f4'); gr.addColorStop(0.55, '#8fd2e4'); gr.addColorStop(1, '#4a9ac8');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(0, -0.95); g.bezierCurveTo(0.14, -0.5, 0.64, -0.12, 0.64, 0.27);
  g.arc(0, 0.27, 0.64, 0, PI); g.bezierCurveTo(-0.64, -0.12, -0.14, -0.5, 0, -0.95); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 0.1; g.lineCap = 'round';
  g.beginPath(); g.arc(0, 0.27, 0.42, PI * 0.62, PI * 0.98); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.9)'; circle(g, -0.16, -0.22, 0.07); g.fill();
}

function leaf(g, x, y, a, len, col) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.fillStyle = col; g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.46, len, 0); g.quadraticCurveTo(len * 0.5, len * 0.46, 0, 0); g.fill();
  g.strokeStyle = 'rgba(20,70,60,.4)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(len * 0.12, 0); g.lineTo(len * 0.8, 0); g.stroke();
  g.restore();
}
function sprout(g, t, ph) {
  const sw = Math.sin(t * 1.2 + ph) * 0.09;
  g.fillStyle = '#cf9c5e'; ell(g, 0, 0.6, 0.46, 0.32); g.fill();
  g.fillStyle = 'rgba(70,35,25,.28)'; ell(g, 0.09, 0.69, 0.36, 0.2); g.fill();
  g.strokeStyle = 'rgba(255,240,210,.6)'; g.lineWidth = 0.06; g.lineCap = 'round';
  g.beginPath(); g.arc(-0.04, 0.6, 0.27, PI * 1.05, PI * 1.5); g.stroke();
  const tx = sw * 1.6, ty = -0.3;
  g.strokeStyle = '#8fd08c'; g.lineWidth = 0.11;
  g.beginPath(); g.moveTo(0, 0.36); g.quadraticCurveTo(-0.09, 0.04, tx, ty); g.stroke();
  leaf(g, tx, ty, -2.45 + sw, 0.66, '#aee39e'); leaf(g, tx, ty, -0.7 + sw, 0.74, '#7ac68b');
  g.fillStyle = '#fff6c9'; circle(g, tx, ty, 0.085); g.fill();
}

function snail(g, t, ph) {
  const w = Math.sin(t * 1.5 + ph);
  g.strokeStyle = '#f3e4c0'; g.lineWidth = 0.06; g.lineCap = 'round'; g.fillStyle = '#f3e4c0';
  for (const [bx, tx] of [[-0.7, -0.9], [-0.56, -0.5]]) {
    const ex = tx + w * 0.05, ey = -0.3 - Math.abs(w) * 0.03;
    g.beginPath(); g.moveTo(bx, 0.1); g.lineTo(ex, ey); g.stroke();
    circle(g, ex, ey, 0.065); g.fill();
  }
  ell(g, -0.62, 0.34, 0.2, 0.36, 0.2); g.fill();
  ell(g, 0.06, 0.72, 0.82, 0.17); g.fill();
  g.save(); g.translate(0, w * 0.02);
  const gr = g.createRadialGradient(-0.05, -0.2, 0.05, 0.16, 0.04, 0.62);
  gr.addColorStop(0, '#f8cdb6'); gr.addColorStop(1, '#c97a8c');
  g.fillStyle = gr; circle(g, 0.16, 0.04, 0.6); g.fill();
  g.strokeStyle = 'rgba(110,50,85,.75)'; g.lineWidth = 0.085;
  spiral(g, 0.16, 0.04, 0.48, 2.1, 0.6); g.stroke();
  g.restore();
}

function mushroom(g, t, ph) {
  g.save(); g.translate(0, 0.9); g.rotate(Math.sin(t * 1.1 + ph) * 0.04); g.translate(0, -0.9);
  g.fillStyle = '#f3e6c8';
  g.beginPath(); g.moveTo(-0.2, 0); g.bezierCurveTo(-0.24, 0.5, -0.34, 0.75, -0.38, 0.9);
  g.lineTo(0.38, 0.9); g.bezierCurveTo(0.34, 0.75, 0.24, 0.5, 0.2, 0); g.fill();
  g.fillStyle = 'rgba(120,70,70,.25)';
  g.beginPath(); g.moveTo(-0.21, 0.05); g.lineTo(0.21, 0.05); g.lineTo(0.23, 0.34); g.quadraticCurveTo(0, 0.22, -0.23, 0.34); g.fill();
  const gr = g.createLinearGradient(0, -0.8, 0, 0.25);
  gr.addColorStop(0, '#f39563'); gr.addColorStop(1, '#c4433f');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(-0.92, 0.08); g.bezierCurveTo(-0.92, -0.98, 0.92, -0.98, 0.92, 0.08); g.quadraticCurveTo(0, 0.3, -0.92, 0.08); g.fill();
  g.fillStyle = CREAM;
  for (const [x, y, r] of [[-0.4, -0.3, 0.13], [0.1, -0.5, 0.1], [0.47, -0.2, 0.12], [-0.02, -0.12, 0.075], [-0.68, -0.02, 0.065]]) { circle(g, x, y, r); g.fill(); }
  g.restore();
  // spores drift up from the cap
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.22 + ph + i / 3) % 1;
    g.fillStyle = `rgba(255,238,200,${Math.sin(k * PI) * 0.8})`;
    circle(g, -0.5 + i * 0.5 + Math.sin(k * 6 + i) * 0.08, -0.72 - k * 0.3, 0.045); g.fill();
  }
}

function flower(g, t, ph) {
  const open = 1 + Math.sin(t * 0.9 + ph) * 0.06;
  g.rotate(Math.sin(t * 0.5 + ph) * 0.14);
  for (let i = 0; i < 6; i++) {
    g.save(); g.rotate((i * TAU) / 6);
    g.fillStyle = i % 2 ? '#bcaaf7' : '#9dbcff'; ell(g, 0.54 * open, 0, 0.42, 0.25); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 0.04; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0.34, 0); g.lineTo(0.8 * open, 0); g.stroke();
    g.restore();
  }
  g.fillStyle = '#f7d07a'; circle(g, 0, 0, 0.28); g.fill();
  g.strokeStyle = '#b06f3a'; g.lineWidth = 0.05; spiral(g, 0, 0, 0.2, 1.6); g.stroke();
}

function moth(g, t, ph) {
  const f = 0.8 + 0.2 * Math.sin(t * 2.6 + ph);
  for (const sx of [-1, 1]) {
    g.save(); g.scale(sx * f, 1);
    g.fillStyle = '#e9a17e';
    g.beginPath(); g.moveTo(0.05, 0.02); g.bezierCurveTo(0.5, 0, 0.88, 0.35, 0.62, 0.8); g.bezierCurveTo(0.4, 0.96, 0.12, 0.6, 0.05, 0.28); g.fill();
    g.fillStyle = '#f5e0aa';
    g.beginPath(); g.moveTo(0.05, -0.22); g.bezierCurveTo(0.3, -0.76, 0.8, -0.98, 1.0, -0.72); g.bezierCurveTo(1.06, -0.3, 0.7, 0.16, 0.05, 0.16); g.fill();
    g.fillStyle = '#7d4e80'; circle(g, 0.6, -0.42, 0.2); g.fill();
    g.fillStyle = CREAM; circle(g, 0.6, -0.42, 0.11); g.fill();
    g.fillStyle = '#2a2140'; circle(g, 0.6, -0.42, 0.05); g.fill();
    g.fillStyle = 'rgba(125,78,128,.85)'; circle(g, 0.46, 0.5, 0.09); g.fill();
    g.strokeStyle = CREAM; g.lineWidth = 0.045; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0.04, -0.5); g.quadraticCurveTo(0.2, -0.86, 0.4, -0.92); g.stroke();
    g.restore();
  }
  g.fillStyle = '#5c4236'; ell(g, 0, 0.06, 0.115, 0.46); g.fill();
  g.strokeStyle = 'rgba(246,236,210,.6)'; g.lineWidth = 0.04;
  for (const y of [0.0, 0.16, 0.32]) { g.beginPath(); g.moveTo(-0.09, y); g.lineTo(0.09, y); g.stroke(); }
  g.fillStyle = '#f3e4c0'; circle(g, 0, -0.42, 0.13); g.fill();
}

function fish(g, t, ph) {
  const wag = Math.sin(t * 2.4 + ph);
  g.save(); g.rotate(-0.3 + Math.sin(t * 1.2 + ph) * 0.05);
  g.fillStyle = '#e88f7b';
  g.save(); g.translate(-0.56, 0); g.rotate(wag * 0.3);
  g.beginPath(); g.moveTo(0.12, 0); g.quadraticCurveTo(-0.2, -0.16, -0.44, -0.44); g.quadraticCurveTo(-0.28, 0, -0.44, 0.44); g.quadraticCurveTo(-0.2, 0.16, 0.12, 0); g.fill();
  g.restore();
  g.beginPath(); g.moveTo(-0.12, -0.3); g.quadraticCurveTo(0.05, -0.66, 0.32, -0.33); g.fill();
  g.beginPath(); g.moveTo(-0.02, 0.3); g.quadraticCurveTo(0.02, 0.58, 0.24, 0.3); g.fill();
  const gr = g.createLinearGradient(0, -0.42, 0, 0.42);
  gr.addColorStop(0, '#f4a78f'); gr.addColorStop(0.55, '#f8cfb4'); gr.addColorStop(1, '#fbeed6');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(-0.62, 0); g.bezierCurveTo(-0.3, -0.52, 0.5, -0.5, 0.88, 0); g.bezierCurveTo(0.5, 0.5, -0.3, 0.52, -0.62, 0); g.fill();
  g.strokeStyle = 'rgba(190,85,90,.55)'; g.lineWidth = 0.04; g.lineCap = 'round';
  for (let x = -0.34; x < 0.3; x += 0.2) for (const [y, o] of [[-0.12, 0], [0.1, 0.1]]) { g.beginPath(); g.arc(x + o, y, 0.11, -PI * 0.42, PI * 0.42); g.stroke(); }
  g.beginPath(); g.arc(0.5, 0, 0.22, PI * 0.68, PI * 1.32); g.stroke();
  g.fillStyle = INK; circle(g, 0.64, -0.07, 0.055); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(220,245,250,.8)'; g.lineWidth = 0.035;
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.3 + ph * 0.3 + i * 0.5) % 1;
    g.globalAlpha = Math.sin(k * PI);
    circle(g, 0.62 + i * 0.16, -0.5 - k * 0.38, 0.05 + i * 0.03); g.stroke();
  }
  g.globalAlpha = 1;
}

function owl(g, t, ph) {
  const shut = (t * 0.23 + ph * 0.37) % 1 > 0.955;
  g.rotate(Math.sin(t * 0.7 + ph) * 0.05);
  g.fillStyle = '#8f7bd0';
  for (const sx of [-1, 1]) {
    g.beginPath(); g.moveTo(sx * 0.56, -0.48); g.lineTo(sx * 0.64, -0.98); g.lineTo(sx * 0.2, -0.72); g.fill();
  }
  g.fillStyle = '#b9a7eb'; ell(g, 0, 0.08, 0.7, 0.84); g.fill();
  g.fillStyle = '#8f7bd0'; ell(g, -0.6, 0.26, 0.2, 0.5, 0.25); g.fill(); ell(g, 0.6, 0.26, 0.2, 0.5, -0.25); g.fill();
  g.fillStyle = '#f0e6fc'; ell(g, 0, 0.42, 0.42, 0.44); g.fill();
  g.strokeStyle = 'rgba(120,95,190,.6)'; g.lineWidth = 0.04; g.lineCap = 'round';
  [[0.3, [-0.16, 0, 0.16]], [0.46, [-0.24, -0.08, 0.08, 0.24]], [0.62, [-0.16, 0, 0.16]]].forEach(([y, xs]) => {
    for (const x of xs) { g.beginPath(); g.arc(x, y, 0.07, 0.1 * PI, 0.9 * PI); g.stroke(); }
  });
  for (const sx of [-1, 1]) {
    const x = sx * 0.3, y = -0.26;
    g.fillStyle = CREAM; circle(g, x, y, 0.31); g.fill();
    g.strokeStyle = '#f2c46d'; g.lineWidth = 0.06; circle(g, x, y, 0.2); g.stroke();
    if (shut) {
      g.strokeStyle = INK; g.lineWidth = 0.05; g.beginPath(); g.arc(x, y - 0.03, 0.13, 0.15 * PI, 0.85 * PI); g.stroke();
    } else {
      g.fillStyle = '#1d1830'; circle(g, x, y, 0.115); g.fill();
      g.fillStyle = '#fff'; circle(g, x - 0.04, y - 0.045, 0.035); g.fill();
    }
  }
  g.fillStyle = '#f2b24d'; g.beginPath(); g.moveTo(-0.085, -0.1); g.lineTo(0.085, -0.1); g.lineTo(0, 0.09); g.fill();
}

function ear(g, x, y, rot, col, inner) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = col; ell(g, 0, -0.36, 0.12, 0.42); g.fill();
  if (inner) { g.fillStyle = inner; ell(g, 0, -0.36, 0.055, 0.3); g.fill(); }
  g.restore();
}
// the hare sits and looks up at the moon; now and then an ear twitches
function hare(g, t, ph) {
  const tw = Math.max(0, Math.sin(t * 0.9 + ph) * 8 - 7);
  const body = '#f2d8c6', shade = '#d8ab9f', inner = '#e89b95';
  g.translate(-0.04, 0.16); g.scale(0.84, 0.84);
  g.fillStyle = '#fff7e8'; circle(g, -0.72, 0.62, 0.15); g.fill();
  ear(g, 0.14, -0.4, -0.62 - tw * 0.15, shade, null);
  g.fillStyle = body;
  ell(g, -0.12, 0.42, 0.6, 0.5, -0.15); g.fill();
  circle(g, -0.3, 0.52, 0.41); g.fill();
  g.strokeStyle = 'rgba(180,115,115,.5)'; g.lineWidth = 0.05; g.lineCap = 'round';
  g.beginPath(); g.arc(-0.3, 0.52, 0.41, -PI * 0.92, -PI * 0.12); g.stroke();
  ell(g, -0.1, 0.92, 0.38, 0.1); g.fill();
  g.beginPath(); g.moveTo(0.16, 0.2); g.quadraticCurveTo(0.56, 0.5, 0.46, 0.94); g.lineTo(0.24, 0.94); g.quadraticCurveTo(0.3, 0.6, 0.06, 0.5); g.fill();
  ell(g, 0.24, 0.1, 0.27, 0.38, 0.3); g.fill();
  g.save(); g.translate(0.36, -0.26); g.rotate(-0.45);
  ell(g, 0, 0, 0.33, 0.25); g.fill();
  g.fillStyle = inner; circle(g, 0.31, 0, 0.05); g.fill();
  g.fillStyle = INK; circle(g, 0.1, -0.07, 0.05); g.fill();
  g.restore();
  ear(g, 0.22, -0.42, -0.26 + tw * 0.2, body, inner);
}

function stag(g, t, ph) {
  const col = '#efe2bd', shade = '#cbb78d';
  g.lineCap = 'round';
  for (const sx of [-1, 1]) {
    g.save(); g.scale(sx, 1);
    g.strokeStyle = col; g.lineWidth = 0.085;
    g.beginPath();
    g.moveTo(0.14, -0.28); g.bezierCurveTo(0.2, -0.6, 0.62, -0.55, 0.66, -0.95);
    g.moveTo(0.3, -0.52); g.quadraticCurveTo(0.22, -0.75, 0.3, -0.92);
    g.moveTo(0.52, -0.62); g.quadraticCurveTo(0.8, -0.62, 0.9, -0.78);
    g.moveTo(0.19, -0.42); g.quadraticCurveTo(0.05, -0.5, 0.02, -0.66);
    g.stroke();
    [[0.66, -0.95], [0.3, -0.92], [0.9, -0.78]].forEach(([x, y], i) => {
      g.fillStyle = `rgba(255,226,140,${0.55 + 0.45 * Math.sin(t * 2 + ph + i * 2.1 + sx)})`;
      circle(g, x, y, 0.075); g.fill();
    });
    g.fillStyle = shade;
    g.beginPath(); g.moveTo(0.24, -0.16); g.quadraticCurveTo(0.5, -0.42, 0.76, -0.3); g.quadraticCurveTo(0.56, -0.06, 0.24, -0.04); g.fill();
    g.restore();
  }
  g.fillStyle = col;
  g.beginPath(); g.moveTo(-0.3, -0.22); g.quadraticCurveTo(0, -0.42, 0.3, -0.22);
  g.bezierCurveTo(0.3, 0.15, 0.2, 0.5, 0.16, 0.66); g.quadraticCurveTo(0, 0.86, -0.16, 0.66);
  g.bezierCurveTo(-0.2, 0.5, -0.3, 0.15, -0.3, -0.22); g.fill();
  g.fillStyle = '#fff8e4'; ell(g, 0, 0.56, 0.15, 0.2); g.fill();
  g.fillStyle = INK; ell(g, 0, 0.7, 0.09, 0.06); g.fill();
  g.strokeStyle = INK; g.lineWidth = 0.05;
  for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * 0.16, 0.04, 0.075, 0.1 * PI, 0.9 * PI); g.stroke(); }
  g.strokeStyle = '#d99a3f'; g.lineWidth = 0.04; spiral(g, 0, -0.14, 0.1, 1.5, t * 0.3); g.stroke();
}

// a full moon, asleep
function moon(g, t, ph) {
  for (let i = 0; i < 14; i++) {
    const a = (i * TAU) / 14 + t * 0.15;
    g.fillStyle = `rgba(255,240,190,${0.5 + 0.4 * Math.sin(t * 1.4 + i)})`;
    circle(g, Math.cos(a) * 0.95, Math.sin(a) * 0.95, i % 2 ? 0.035 : 0.055); g.fill();
  }
  const q = 1 + Math.sin(t * 1.1 + ph) * 0.02; g.scale(q, q);
  const gr = g.createRadialGradient(-0.22, -0.26, 0.05, 0, 0, 0.8);
  gr.addColorStop(0, '#fffef2'); gr.addColorStop(0.6, '#f9e7ac'); gr.addColorStop(1, '#e8c272');
  g.fillStyle = gr; circle(g, 0, 0, 0.78); g.fill();
  g.strokeStyle = 'rgba(200,150,80,.35)'; g.lineWidth = 0.04;
  circle(g, 0.4, -0.38, 0.12); g.stroke(); circle(g, -0.46, 0.34, 0.09); g.stroke(); circle(g, 0.3, 0.5, 0.06); g.stroke();
  g.strokeStyle = '#6a4a3a'; g.lineWidth = 0.055; g.lineCap = 'round';
  for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * 0.25 - 0.02, -0.06, 0.11, 0.12 * PI, 0.88 * PI); g.stroke(); }
  g.beginPath(); g.arc(-0.02, 0.18, 0.12, 0.2 * PI, 0.8 * PI); g.stroke();
  g.fillStyle = 'rgba(240,140,120,.4)'; circle(g, -0.44, 0.14, 0.09); g.fill(); circle(g, 0.4, 0.14, 0.09); g.fill();
}

function star(g, t, ph) {
  g.rotate(t * 0.2 + ph);
  const q = 1 + Math.sin(t * 2 + ph) * 0.05; g.scale(q, q);
  const R = [0.96, 0.3, 0.6, 0.3];
  const gr = g.createRadialGradient(0, 0, 0.05, 0, 0, 0.95);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#e4d2ff');
  g.fillStyle = gr; g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16, r = R[i % 4];
    if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(r, 0);
  }
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(160,120,220,.6)'; g.lineWidth = 0.04;
  circle(g, 0, 0, 0.2); g.stroke(); circle(g, 0, 0, 0.1); g.stroke();
}

const DRAW = [null, drop, sprout, snail, mushroom, flower, moth, fish, owl, hare, stag, moon, star];

export function emblem(g, rank, t, ph) {
  g.save();
  DRAW[Math.max(1, Math.min(rank, DRAW.length - 1))](g, t, ph);
  g.restore();
  g.globalAlpha = 1;
}
