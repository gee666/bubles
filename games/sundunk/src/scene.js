// Everything in front of the sky, drawn every frame on a 2D canvas: the roof,
// the two poles and their hoops, the string of bulbs, the pigeons, the ball.
// The context is scaled so that one unit here is one game unit (see game.js).
//
// Nothing has a fixed colour. palette(day) gives the light for the moment and
// every shape is mixed from it, so the roof goes from afternoon to night with
// the sky behind it.

import { R, WALL, BOARD, RIM, NC, NR } from './game.js?v=0a7d373f';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, m) => [(a[0] * m[0]) / 255, (a[1] * m[1]) / 255, (a[2] * m[2]) / 255];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const WHITE = [255, 255, 255], BLACK = [0, 0, 0];

// night, dusk, sunset, golden hour, afternoon: the same steps as in sky.js
function key(n, k0, k1, k2, k3, d) {
  let c = mix(n, k0, ss(-1, 0, d));
  c = mix(c, k1, ss(0, 0.3, d));
  c = mix(c, k2, ss(0.3, 0.6, d));
  return mix(c, k3, ss(0.6, 1, d));
}

export function palette(d) {
  const low = 1 - ss(0, 0.7, d), bulb = ss(0.6, 0.05, d);
  return {
    d, low, bulb,
    night: ss(0.1, -0.9, d),
    glow: ss(-0.75, 0.12, d),
    rim: ss(-0.1, 0.5, d) * (0.4 + 0.5 * low) + 0.18 * bulb,
    sun: key([150, 140, 220], [255, 87, 77], [255, 138, 61], [255, 204, 122], [255, 242, 204], d),
    sil: key([10, 11, 28], [22, 15, 42], [36, 21, 50], [50, 34, 54], [34, 46, 64], d),
    roof: key([26, 26, 56], [60, 38, 80], [114, 62, 94], [140, 98, 100], [96, 108, 124], d),
    amb: key([128, 132, 196], [180, 144, 192], [255, 188, 160], [255, 228, 196], [255, 250, 240], d),
  };
}

const BULBS = [[255, 210, 122], [255, 150, 110], [255, 236, 190], [255, 122, 140], [150, 226, 208]];

export function wirePoint(v, u, t) {
  const k = 4 * u * (1 - u);
  return { x: WALL + u * (v.VW - 2 * WALL), y: v.wireY + v.sag * k + Math.sin(t * 0.7 + u * 5) * 0.03 * k };
}

export function drawScene(c, v, g, fx, P, t) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  farLanterns(c, fx, P);
  props(c, v, P, t);
  roof(c, v, fx, P);
  wire(c, v, fx, P, t);
  for (const h of g.hoops) hoopBack(c, g, h, P);
  if (g.lantern) lantern(c, g.lantern, P);
  // the ball goes round behind the poles, so it is only seen between them
  c.save(); c.beginPath(); c.rect(0, -2, v.VW, v.VH + 4); c.clip();
  ball(c, v, g, fx, P, t);
  c.restore();
  poles(c, v, P);
  for (const h of g.hoops) hoopFront(c, g, h, P);
  particles(c, fx);
  pops(c, v, fx);
}

// ------------------------------------------------------------------ the roof
function roof(c, v, fx, P) {
  const { gy } = v, L = v.left, W = v.right - v.left, lip = gy + 0.42, bot = v.VH + 0.2;
  let gr = c.createLinearGradient(0, gy, 0, lip);
  gr.addColorStop(0, css(mix(P.roof, P.sun, 0.2))); gr.addColorStop(1, css(P.roof));
  c.fillStyle = gr; c.fillRect(L, gy, W, lip - gy);
  // the sun lies on the wet roof
  const sx = fx.sun.x, a = 0.6 * P.glow * (0.4 + 0.6 * P.low) + 0.3 * fx.flash;
  gr = c.createLinearGradient(sx - 3.4, 0, sx + 3.4, 0);
  gr.addColorStop(0, css(P.sun, 0)); gr.addColorStop(0.5, css(P.sun, a)); gr.addColorStop(1, css(P.sun, 0));
  c.fillStyle = gr; c.fillRect(sx - 3.4, gy, 6.8, lip - gy);
  // painted lines, seen almost edge on
  c.strokeStyle = css(mix(P.roof, WHITE, 0.5), 0.5); c.lineWidth = 0.05;
  c.beginPath(); c.ellipse(v.VW / 2, gy + 0.21, 1.5, 0.13, 0, 0, TAU);
  c.moveTo(WALL + 0.1, gy + 0.3); c.lineTo(2.9, gy + 0.3); c.lineTo(2.6, gy + 0.1);
  c.moveTo(v.VW - WALL - 0.1, gy + 0.3); c.lineTo(v.VW - 2.9, gy + 0.3); c.lineTo(v.VW - 2.6, gy + 0.1);
  c.stroke();
  c.fillStyle = css(P.sun, 0.1 + 0.5 * P.rim); c.fillRect(L, gy - 0.025, W, 0.05);
  // the front of the house: cornice, a row of teeth, brick
  gr = c.createLinearGradient(0, lip, 0, bot);
  gr.addColorStop(0, css(mix(P.sil, P.roof, 0.22))); gr.addColorStop(1, css(mix(P.sil, BLACK, 0.35)));
  c.fillStyle = gr; c.fillRect(L, lip, W, bot - lip);
  c.fillStyle = css(mix(P.sil, P.roof, 0.62)); c.fillRect(L, lip, W, 0.15);
  c.fillStyle = css(mix(P.sil, BLACK, 0.3), 0.6); c.fillRect(L, lip + 0.15, W, 0.07);
  c.fillStyle = css(mix(P.sil, P.roof, 0.45));
  for (let x = Math.floor(L / 0.42) * 0.42; x < v.right; x += 0.42) c.fillRect(x, lip + 0.27, 0.24, 0.17);
  c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 0.02;
  c.beginPath();
  for (let y = lip + 0.66, row = 0; y < bot; y += 0.21, row++) {
    c.moveTo(L, y); c.lineTo(v.right, y);
    for (let x = Math.floor(L / 0.6) * 0.6 + (row % 2) * 0.3; x < v.right; x += 0.6) { c.moveTo(x, y); c.lineTo(x, y + 0.21); }
  }
  c.stroke();
}

// A water tower and some rooftop clutter, where the screen is wider than the court.
function props(c, v, P, t) {
  const m = -v.left;
  if (m < 1.3) return;
  const s = clamp(m / 2.5, 0.55, 1.3), fill = css(mix(P.sil, P.roof, 0.12)), light = css(P.sun, 0.55 * P.rim);
  c.save(); c.translate(v.left / 2 - 0.1, v.gy); c.scale(s, s);
  c.fillStyle = fill; c.strokeStyle = fill; c.lineWidth = 0.09;
  c.beginPath();
  for (const x of [-0.6, -0.2, 0.2, 0.6]) { c.moveTo(x, 0); c.lineTo(x * 0.9, -1.6); }
  c.moveTo(-0.6, -0.1); c.lineTo(0.56, -1.5); c.moveTo(0.6, -0.1); c.lineTo(-0.56, -1.5);
  c.stroke();
  c.fillRect(-0.8, -1.72, 1.6, 0.13); c.fillRect(-0.7, -3.25, 1.4, 1.55);
  c.beginPath(); c.moveTo(-0.82, -3.22); c.lineTo(0, -3.95); c.lineTo(0.82, -3.22); c.fill();
  c.fillRect(-0.03, -4.15, 0.06, 0.25);
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.035;
  c.beginPath(); for (const y of [-2.1, -2.6, -3.0]) { c.moveTo(-0.7, y); c.lineTo(0.7, y); } c.stroke();
  c.fillStyle = light; c.fillRect(0.6, -3.25, 0.1, 1.55);
  c.strokeStyle = light; c.lineWidth = 0.06; c.beginPath(); c.moveTo(0.05, -3.9); c.lineTo(0.8, -3.24); c.stroke();
  c.restore();

  c.save(); c.translate((v.VW + v.right) / 2 + 0.1, v.gy); c.scale(s, s);
  c.fillStyle = fill; c.strokeStyle = fill; c.lineWidth = 0.07;
  c.beginPath(); c.moveTo(0.3, 0); c.lineTo(0.3, -3.7);
  for (const [y, w] of [[-3.4, 0.42], [-3.05, 0.3], [-2.7, 0.5], [-2.35, 0.36]]) { c.moveTo(0.3 - w, y); c.lineTo(0.3 + w, y); }
  c.stroke();
  c.fillRect(-0.95, -0.75, 0.95, 0.75); c.fillRect(0.62, -1.3, 0.42, 1.3); c.fillRect(0.56, -1.4, 0.54, 0.12);
  // a little vent that turns in the wind
  c.beginPath(); c.arc(-0.48, -0.98, 0.24, 0, TAU); c.fill();
  c.strokeStyle = css(P.sun, 0.25 + 0.4 * P.rim); c.lineWidth = 0.035; c.beginPath();
  for (let i = 0; i < 4; i++) { const x = Math.sin(t * 2.2 + i * 1.57) * 0.22; c.moveTo(-0.48 + x, -1.18); c.lineTo(-0.48 + x, -0.78); }
  c.stroke();
  c.fillStyle = light; c.fillRect(-0.95, -0.75, 0.08, 0.75); c.fillRect(0.62, -1.3, 0.07, 1.3);
  c.restore();
}

function poles(c, v, P) {
  for (const s of [-1, 1]) {
    const x = s < 0 ? 0 : v.VW - WALL;
    c.fillStyle = css(P.sil); c.fillRect(x, -1, WALL, v.gy + 1);
    c.fillStyle = css(P.sun, 0.6 * P.rim); c.fillRect(s < 0 ? WALL - 0.05 : v.VW - WALL, -1, 0.05, v.gy + 1);
    c.fillStyle = css(mix(P.sil, P.roof, 0.3));
    for (let y = v.gy - 2.6; y > 0; y -= 2.6) c.fillRect(x - 0.04, y, WALL + 0.08, 0.13);
    c.fillRect(x - 0.14, v.gy - 0.2, WALL + 0.28, 0.2);
  }
}

// ---------------------------------------------------- the bulbs and the birds
function wire(c, v, fx, P, t) {
  c.strokeStyle = css(mix(P.sil, BLACK, 0.2), 0.9); c.lineWidth = 0.035;
  c.beginPath();
  for (let i = 0; i <= 24; i++) { const p = wirePoint(v, i / 24, t); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); }
  c.stroke();
  const n = Math.round((v.VW - 2 * WALL) / 0.85), age = t - fx.wave.t;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, p = wirePoint(v, u, t), col = BULBS[i % BULBS.length];
    const uu = fx.wave.side < 0 ? u : 1 - u;
    const pulse = age < 1.6 ? Math.exp(-((uu - age * 1.3) ** 2) * 30) : 0;
    const on = clamp(P.bulb * (0.86 + 0.14 * Math.sin(t * 3 + i * 2.4)) + pulse, 0, 1.3);
    const y = p.y + 0.16;
    c.fillStyle = css(mix(P.sil, BLACK, 0.2)); c.fillRect(p.x - 0.035, p.y, 0.07, 0.09);
    if (on > 0.02) {
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = css(col, 0.1 * on); c.beginPath(); c.arc(p.x, y, 0.48, 0, TAU); c.fill();
      c.fillStyle = css(col, 0.22 * on); c.beginPath(); c.arc(p.x, y, 0.24, 0, TAU); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
    c.fillStyle = css(mix(mix(col, P.sil, 0.55), mix(col, WHITE, 0.45), clamp(on, 0, 1)));
    c.beginPath(); c.ellipse(p.x, y, 0.085, 0.105, 0, 0, TAU); c.fill();
  }
  for (const b of fx.birds) bird(c, b, P);
}

function bird(c, b, P) {
  if (b.mode === 'gone') return;
  c.save(); c.translate(b.x, b.y); c.scale(b.dir, 1);
  c.fillStyle = css(mix(P.sil, BLACK, 0.15));
  const fly = b.mode !== 'sit';
  if (fly) c.rotate(-0.25);
  c.beginPath(); c.ellipse(0, -0.14, 0.2, 0.125, -0.25, 0, TAU); c.fill();
  c.beginPath(); c.arc(0.17, -0.28, 0.078, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(0.23, -0.31); c.lineTo(0.33, -0.27); c.lineTo(0.23, -0.24);
  c.moveTo(-0.14, -0.16); c.lineTo(-0.4, -0.05); c.lineTo(-0.16, -0.04); c.fill();
  if (fly) {
    const w = Math.sin(b.flap) * 0.42;
    c.beginPath(); c.moveTo(-0.12, -0.16); c.lineTo(0.12, -0.2); c.lineTo(-0.04, -0.2 - w); c.fill();
  } else {
    c.strokeStyle = css(P.sun, 0.5 * P.rim); c.lineWidth = 0.03;
    c.beginPath(); c.arc(0.17, -0.28, 0.078, -2.2, -0.6); c.stroke();
  }
  c.restore();
}

// --------------------------------------------------------------- the hoops
function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function rimHalf(c, g, h, P, front) {
  const a = g.hinge(h), t = g.tip(h), ang = Math.atan2(t.y - a.y, t.x - a.x);
  const flip = Math.cos(ang) < 0, ry = 0.17 * (1 - 0.45 * h.fold);
  // the half nearer to us is the lower one on screen
  const from = front !== flip ? 0 : Math.PI;
  const live = 1 - h.fold, base = mul([255, 86, 50], P.amb);
  const col = mix(mix(base, P.sil, 0.45), base, live);
  if (front && live > 0.5) {
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = css([255, 110, 60], 0.2 * live); c.lineWidth = 0.34;
    c.beginPath(); c.ellipse((a.x + t.x) / 2, (a.y + t.y) / 2, RIM / 2, ry, ang, 0, TAU); c.stroke();
    c.globalCompositeOperation = 'source-over';
  }
  c.strokeStyle = css(front ? col : mix(col, BLACK, 0.35)); c.lineWidth = 0.13;
  c.beginPath(); c.ellipse((a.x + t.x) / 2, (a.y + t.y) / 2, RIM / 2, ry, ang, from, from + Math.PI); c.stroke();
  if (front) {
    c.strokeStyle = css(mix(col, WHITE, 0.5), 0.7); c.lineWidth = 0.035;
    c.beginPath(); c.ellipse((a.x + t.x) / 2, (a.y + t.y) / 2 - 0.03, RIM / 2 - 0.03, ry, ang, from + 0.5, from + Math.PI - 0.5); c.stroke();
  }
}

function net(c, h, P, alpha) {
  const n = h.net, at = (i, j) => n[j * NC + i];
  c.strokeStyle = css(mul([252, 247, 236], P.amb), alpha); c.lineWidth = 0.042;
  c.beginPath();
  for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NC - 1; i++) {
    const a = at(i, j), b = at(i + 1, j + 1), d = at(i + 1, j), e = at(i, j + 1);
    c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.moveTo(d.x, d.y); c.lineTo(e.x, e.y);
  }
  for (const i of [0, NC - 1]) { c.moveTo(at(i, 0).x, at(i, 0).y); for (let j = 1; j < NR; j++) c.lineTo(at(i, j).x, at(i, j).y); }
  c.moveTo(at(0, NR - 1).x, at(0, NR - 1).y); for (let i = 1; i < NC; i++) c.lineTo(at(i, NR - 1).x, at(i, NR - 1).y);
  c.stroke();
}

function hoopBack(c, g, h, P) {
  const s = h.side, VW = g.VW, a = g.hinge(h);
  const bx = s < 0 ? WALL : VW - WALL - BOARD, face = s < 0 ? bx + BOARD : bx;
  // the board, edge on
  const cream = mul([246, 236, 216], P.amb);
  c.fillStyle = css(mix(cream, P.sil, 0.25)); rr(c, bx, h.y - 1.9, BOARD, 2.2, 0.07); c.fill();
  c.fillStyle = css(cream); c.fillRect(s < 0 ? face - 0.09 : face, h.y - 1.84, 0.09, 2.08);
  c.fillStyle = css(mul([240, 80, 60], P.amb)); c.fillRect(s < 0 ? face - 0.09 : face, h.y - 0.85, 0.09, 0.8);
  c.fillStyle = css(P.sun, 0.55 * P.rim); c.fillRect(face - 0.02, h.y - 1.84, 0.04, 2.08);
  // the arm that carries the rim
  c.strokeStyle = css(mix(mul([200, 70, 44], P.amb), P.sil, 0.3)); c.lineWidth = 0.11;
  c.beginPath(); c.moveTo(face, h.y + 0.1); c.lineTo(a.x, a.y + 0.03); c.stroke();
  rimHalf(c, g, h, P, false);
  net(c, h, P, 0.42);
}

function hoopFront(c, g, h, P) {
  // the collar that rides on the pole
  const s = h.side;
  c.fillStyle = css(mix(P.sil, P.roof, 0.4)); rr(c, s < 0 ? -0.06 : g.VW - WALL - 0.06, h.y - 0.6, WALL + 0.12, 0.95, 0.06); c.fill();
  net(c, h, P, 0.6);
  rimHalf(c, g, h, P, true);
}

// ------------------------------------------------------------- the lanterns
function lantern(c, l, P) {
  const k = l.gone ? 0.5 : 1;
  c.save(); c.translate(l.x, l.y); c.rotate(Math.sin(l.ph * 0.9 + 1) * 0.09);
  c.globalCompositeOperation = 'lighter';
  const f = (0.8 + 0.2 * Math.sin(l.ph * 9)) * (0.55 + 0.45 * P.low) * k;
  c.fillStyle = css([255, 160, 80], 0.07 * f); c.beginPath(); c.arc(0, 0, 1.5, 0, TAU); c.fill();
  c.fillStyle = css([255, 170, 90], 0.12 * f); c.beginPath(); c.arc(0, 0, 0.95, 0, TAU); c.fill();
  c.globalCompositeOperation = 'source-over';
  const gr = c.createRadialGradient(0, 0.2, 0.04, 0, 0, 0.62);
  gr.addColorStop(0, '#fff6cf'); gr.addColorStop(0.45, '#ffc166'); gr.addColorStop(1, '#ee6a3c');
  c.fillStyle = gr; c.globalAlpha = k;
  c.beginPath(); c.moveTo(-0.36, -0.3); c.quadraticCurveTo(-0.34, -0.6, 0, -0.6); c.quadraticCurveTo(0.34, -0.6, 0.36, -0.3);
  c.lineTo(0.25, 0.42); c.lineTo(-0.25, 0.42); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(150,50,30,.35)'; c.lineWidth = 0.025;
  c.beginPath(); c.moveTo(-0.13, -0.57); c.lineTo(-0.09, 0.42); c.moveTo(0.13, -0.57); c.lineTo(0.09, 0.42); c.stroke();
  c.fillStyle = 'rgba(70,24,24,.9)'; c.fillRect(-0.26, 0.4, 0.52, 0.06);
  c.globalAlpha = 1; c.restore();
}

function farLanterns(c, fx, P) {
  if (!fx.far.length) return;
  c.globalCompositeOperation = 'lighter';
  for (const l of fx.far) {
    const a = l.a * P.night;
    if (a <= 0.01) continue;
    const x = l.x + Math.sin(l.ph) * 0.25;
    c.fillStyle = css([255, 150, 80], 0.12 * a); c.beginPath(); c.arc(x, l.y, l.r * 3.2, 0, TAU); c.fill();
    c.fillStyle = css([255, 200, 120], 0.85 * a); c.beginPath(); c.ellipse(x, l.y, l.r * 0.8, l.r, 0, 0, TAU); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------------ the ball
function ball(c, v, g, fx, P, t) {
  const b = g.ball, hgt = v.gy - R - b.y;
  // its shadow on the roof
  const k = clamp(1 - hgt / 9, 0.2, 1);
  c.fillStyle = `rgba(0,0,0,${0.36 * k})`;
  c.beginPath(); c.ellipse(b.x, v.gy + 0.2, R * k + 0.12, 0.1 * k + 0.02, 0, 0, TAU); c.fill();

  // the path it came by
  const n = fx.trail.length, hot = fx.hot;
  if (n) {
    c.globalCompositeOperation = 'lighter';
    const tc = mix(mix(P.sun, WHITE, 0.4), [255, 130, 40], hot);
    for (let i = 0; i < n; i++) {
      const q = (i + 1) / (n + 1), p = fx.trail[i];
      c.fillStyle = css(tc, (0.1 + 0.16 * hot) * q * q);
      c.beginPath(); c.arc(p.x, p.y, R * (0.35 + 0.6 * q), 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }
  if (g.state === 'ready') {
    // nothing has happened yet: a ring breathes around the ball
    const q = (t * 0.8) % 1;
    c.strokeStyle = css(WHITE, 0.7 * (1 - q)); c.lineWidth = 0.06;
    c.beginPath(); c.arc(b.x, b.y, R + 0.15 + q * 0.9, 0, TAU); c.stroke();
  }
  if (hot > 0.02) {
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = css([255, 120, 40], 0.13 * hot); c.beginPath(); c.arc(b.x, b.y, R * 2.1, 0, TAU); c.fill();
    c.fillStyle = css([255, 160, 60], 0.2 * hot); c.beginPath(); c.arc(b.x, b.y, R * 1.45, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
  }

  const sq = b.squash;
  c.save(); c.translate(b.x, b.y + sq * R); c.scale(1 + sq * 0.7, 1 - sq);
  // light comes from the sun
  let lx = fx.sun.x - b.x, ly = fx.sun.y - b.y; const ll = Math.hypot(lx, ly) || 1; lx /= ll; ly /= ll;
  if (P.d < 0) { lx = 0; ly = -1; }
  const gr = c.createRadialGradient(lx * R * 0.4, ly * R * 0.4, R * 0.05, 0, 0, R);
  gr.addColorStop(0, css(mul([255, 186, 110], P.amb))); gr.addColorStop(0.55, css(mul([236, 118, 44], P.amb))); gr.addColorStop(1, css(mul([160, 62, 26], mix(P.amb, P.sil, 0.35))));
  c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  c.save(); c.clip(); c.rotate(b.rot);
  c.strokeStyle = css(mul([52, 22, 16], P.amb), 0.9); c.lineWidth = 0.05;
  c.beginPath(); c.moveTo(-R, 0); c.lineTo(R, 0); c.moveTo(0, -R); c.lineTo(0, R);
  c.moveTo(R * 0.72, -R * 0.72); c.arc(R * 1.28, 0, R * 0.92, Math.PI * 1.29, Math.PI * 0.71, true);
  c.moveTo(-R * 0.72, R * 0.72); c.arc(-R * 1.28, 0, R * 0.92, Math.PI * 0.29, Math.PI * 1.71, true);
  c.stroke(); c.restore();
  c.strokeStyle = css(mul([40, 16, 14], P.amb), 0.85); c.lineWidth = 0.045;
  c.beginPath(); c.arc(0, 0, R - 0.02, 0, TAU); c.stroke();
  const la = Math.atan2(ly, lx);
  c.strokeStyle = css(mix(P.sun, WHITE, 0.3), 0.25 + 0.6 * P.rim); c.lineWidth = 0.05;
  c.beginPath(); c.arc(0, 0, R - 0.07, la - 0.85, la + 0.85); c.stroke();
  c.restore();
}

// --------------------------------------------------------- sparks and words
function particles(c, fx) {
  for (const p of fx.parts) if (p.kind === 'dust') {
    const k = p.life / p.max;
    c.fillStyle = css(p.col, 0.3 * k); c.beginPath(); c.arc(p.x, p.y, p.r * (1.6 - 0.6 * k), 0, TAU); c.fill();
  }
  c.globalCompositeOperation = 'lighter';
  for (const p of fx.parts) if (p.kind !== 'dust') {
    const k = p.life / p.max;
    c.fillStyle = css(p.col, 0.25 * k); c.beginPath(); c.arc(p.x, p.y, p.r * 2.4 * k, 0, TAU); c.fill();
    c.fillStyle = css(mix(p.col, WHITE, 0.5), 0.9 * k); c.beginPath(); c.arc(p.x, p.y, p.r * k, 0, TAU); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
}

function pops(c, v, fx) {
  if (!fx.pops.length) return;
  c.save(); c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const p of fx.pops) {
    const k = p.life / p.max, grow = Math.min(1, (1 - k) * 7), size = v.S * p.size * (0.6 + 0.4 * grow);
    c.font = `italic 900 ${size}px Fraunces, Georgia, serif`;
    c.globalAlpha = Math.min(1, k * 2.5);
    const x = v.x0 + p.x * v.S, y = (p.y - (1 - k) * 1.3) * v.S;
    c.lineWidth = size * 0.14; c.strokeStyle = 'rgba(40,14,40,.55)'; c.strokeText(p.text, x, y);
    c.fillStyle = p.col; c.fillText(p.text, x, y);
  }
  c.restore();
}
