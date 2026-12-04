// Five worlds. Each one is a set of sky numbers (the sky itself is a shader),
// a set of orb style numbers (the orbs are a shader too), and a build() that
// paints scenery layers with code and registers little animations for them.
//
// Positions are in view units: x and y run from -1 to 1 across a 3:2 frame
// centred on the board, z is depth in world units (negative is further away).

import { hsl } from './paint.js?v=3bec0ae2';

const TAU = Math.PI * 2;

function K(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

const ORB0 = { stem: 0, gloss: 0, glow: 0, fuzz: 0, ribs: 0, crater: 0, clear: 0 };
const SKY0 = { hor: -0.4, stars: 0, moon: 0, moonR: 0.13, moonPos: [0.5, 0], water: 0, mist: 0, rays: 0, milky: 0, cloud: 0, glowAmt: 0, glowPos: [0, -0.4], aurora: 0 };

// ------------------------------------------------------------ painters

function tree(P, W, H, lean, trunkK, leafKs, dense = 1) {
  const x = W / 2 - lean * H * 0.3, y = H, h = H * 0.92;
  const top = [x + lean * h * 0.5, y - h * 0.56], w = h * 0.05;
  const mid = [x + lean * h * 0.1 + P.g() * 8, y - h * 0.3];
  P.wash([[x - w, y + 10], [mid[0] - w * 0.7, mid[1]], [top[0] - w * 0.35, top[1]], [top[0] + w * 0.35, top[1]], [mid[0] + w * 0.75, mid[1]], [x + w * 1.2, y + 10]],
    P.col(trunkK), { layers: 14, alpha: 0.3, amt: 0.08 });
  P.stroke([[x, y], mid, top], w * 1.3, hsl(trunkK.h, trunkK.s, trunkK.l + 10), { alpha: 0.35, dry: 0.9 });
  const tips = [];
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i / 6 - 0.5) * 2.6 + P.g() * 0.15, l = h * P.r(0.24, 0.4);
    const s = [top[0] + P.g() * 4, top[1] + P.r(0, h * 0.14)];
    const e = [s[0] + Math.cos(a) * l + lean * 30, s[1] + Math.sin(a) * l * 0.8];
    const m = [(s[0] + e[0]) / 2 + P.g() * 12, (s[1] + e[1]) / 2 + l * 0.12];
    P.stroke([s, m, e], w * 0.5, P.col(trunkK), { alpha: 0.85, dry: 0.15 });
    tips.push(e, m);
  }
  for (let i = 0; i < 30 * dense; i++) {
    const t = P.pick(tips), k = P.pick(leafKs);
    P.wash(P.blob(t[0] + P.g() * h * 0.09, t[1] + P.g() * h * 0.07, P.r(h * 0.06, h * 0.15), P.r(h * 0.05, h * 0.1), 9, 0.3), P.col(k, 8, 5, 4), { layers: 8, alpha: 0.16, amt: 0.4 });
  }
  for (let i = 0; i < 170 * dense; i++) {
    const t = P.pick(tips), k = P.pick(leafKs);
    P.leaf(t[0] + P.g() * h * 0.14, t[1] + P.g() * h * 0.11, P.r(9, 20), P.r(3, 7), P.r(TAU), P.col({ h: k.h, s: k.s, l: k.l + P.r(-3, 10) }, 8, 5, 3), P.r(0.45, 0.9));
  }
  return tips;
}

function blades(P, c, W, H, n, hMax, k, extras) {
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = P.r(W), h = hMax * (0.2 + Math.pow(P.rand(), 1.8) * 0.8), lean = P.g() * h * 0.3;
    c.strokeStyle = P.col(k, 14, 6, 5, P.r(0.6, 1)); c.lineWidth = P.r(1, 3.4);
    c.beginPath(); c.moveTo(x, H + 4); c.quadraticCurveTo(x + lean * 0.2, H - h * 0.6, x + lean, H - h); c.stroke();
    if (extras && P.rand() < 0.06) {
      c.fillStyle = P.pick(extras);
      c.beginPath(); c.arc(x + lean, H - h, P.r(2, 4.5), 0, TAU); c.fill();
    }
  }
}

function groundBand(P, c, W, H, y, k) {
  const f = P.ridge(y, 10, 160);
  P.wash(P.under(f, -40, W + 40, H), P.col(k, 3, 3, 2), { layers: 12, alpha: 0.3, amt: 0.04 });
  c.fillStyle = hsl(k.h, k.s, k.l); c.fillRect(0, y + 24, W, H);
}

function house(P, c, x, y, w, far, H) {
  const wall = { h: P.r(240, 290), s: 14, l: far ? 17 : 11 }, roof = { h: P.r(6, 22), s: far ? 22 : 32, l: far ? 21 : 20 };
  const rh = w * P.r(0.4, 0.62);
  c.fillStyle = P.col(wall); c.fillRect(x, y, w, H - y + 4);
  P.wash([[x, H], [x, y], [x + w, y], [x + w, H]], P.col({ h: wall.h, s: 14, l: wall.l + 5 }), { layers: 6, alpha: 0.1, amt: 0.1 });
  c.fillStyle = P.col(roof);
  c.beginPath(); c.moveTo(x - w * 0.08, y + 2); c.lineTo(x + w * 0.5, y - rh); c.lineTo(x + w * 1.08, y + 2); c.fill();
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    P.ink([[x - w * 0.08 + w * 0.58 * t, y + 2 - rh * t + rh * 0.14], [x + w * 1.08 - w * 0.58 * t, y + 2 - rh * t + rh * 0.14]], 1, hsl(roof.h, 20, roof.l + 13), 0.3);
  }
  P.ink([[x - w * 0.08, y + 2], [x + w * 0.5, y - rh], [x + w * 1.08, y + 2]], 1.8, 'rgb(14,10,14)', 0.85);
  let chim = null;
  if (P.rand() < 0.75) {
    const cx = x + w * P.r(0.62, 0.8), cy = y - rh * 0.6;
    c.fillStyle = hsl(wall.h, 12, wall.l - 3); c.fillRect(cx, cy, w * 0.08 + 5, rh * 0.5);
    chim = [cx + 4, cy];
  }
  const wins = [], nw = Math.max(1, (w / 46) | 0);
  for (let i = 0; i < nw; i++) {
    const s = far ? 0.7 : 1.2, wx = x + (w * (i + 0.5)) / nw - 5 * s, wy = y + P.r(14, 30) * s;
    const lit = P.rand() < 0.55;
    c.fillStyle = lit ? hsl(P.r(34, 46), 76, P.r(56, 68)) : hsl(230, 20, 8); c.fillRect(wx, wy, 9 * s, 13 * s);
    c.strokeStyle = 'rgba(30,18,12,.8)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(wx + 4.5 * s, wy); c.lineTo(wx + 4.5 * s, wy + 13 * s); c.moveTo(wx, wy + 6 * s); c.lineTo(wx + 9 * s, wy + 6 * s); c.stroke();
    if (lit) wins.push([wx + 4.5 * s, wy + 6 * s]);
  }
  return { rh, chim, wins };
}

// ---------------------------------------------------------------- worlds

function* orchard(S) {
  const trunk = { h: 20, s: 18, l: 9 }, leaves = [{ h: 160, s: 26, l: 13 }, { h: 140, s: 22, l: 18 }, { h: 185, s: 24, l: 15 }, { h: 95, s: 22, l: 21 }, { h: 30, s: 30, l: 24 }];
  let cot;
  const hills = S.layer({ cw: 2048, ch: 300, x: 0, tiles: 5, y: -0.78, w: 3.9, z: -30, seed: 5 }, (P, c, W, H) => {
    P.wash(P.under(P.ridge(110, 30, 230), -40, W + 40, H), hsl(250, 20, 25), { layers: 12, alpha: 0.3, amt: 0.04 });
    P.wash(P.under(P.ridge(160, 22, 150), -40, W + 40, H), hsl(225, 22, 19), { layers: 12, alpha: 0.35, amt: 0.04 });
    c.fillStyle = hsl(225, 22, 17); c.fillRect(0, 200, W, H);
    const hx = 1290, hy = 150;
    c.fillStyle = hsl(20, 16, 12); c.fillRect(hx, hy - 30, 62, 34);
    c.fillStyle = hsl(12, 30, 19); c.beginPath(); c.moveTo(hx - 8, hy - 28); c.lineTo(hx + 31, hy - 58); c.lineTo(hx + 70, hy - 28); c.fill();
    c.fillRect(hx + 12, hy - 62, 9, 22);
    c.fillStyle = hsl(40, 80, 66); c.fillRect(hx + 36, hy - 21, 10, 11);
    cot = [hx / W - 0.5, 1 - (hy - 16) / H];
    P.grain(0.4);
  });
  const win = S.glow({ parent: hills, lx: cot[0] + 0.02, ly: cot[1], size: 0.05, color: 0xffb060, alpha: 0.7 });
  S.anim((t) => { win.material.opacity = 0.55 + 0.2 * Math.sin(t * 7) * Math.sin(t * 2.3); });
  S.puffs({ x: (cot[0] - 0.002) * 3.9, y: -0.4, z: -30, n: 7, size: 0.05, rise: 0.5, drift: 0.12, color: 0x9a8fa8, alpha: 0.16, period: 9 });
  yield;
  for (const [x, w, lean, seed] of [[-0.42, 0.42, 0.1, 3], [0.36, 0.5, -0.18, 8]]) {
    S.layer({ cw: 520, ch: 560, x, y: -0.62, w, z: -18, sway: 0.1, speed: 0.7, seed }, (P) => tree(P, 520, 560, lean, { h: 240, s: 14, l: 15 }, [{ h: 200, s: 18, l: 18 }, { h: 180, s: 16, l: 22 }], 0.6));
    yield;
  }
  for (const [x, w, lean, seed, n] of [[-0.98, 1.05, 0.26, 21, 3], [1.0, 1.15, -0.3, 34, 3]]) {
    let tips;
    S.layer({ cw: 820, ch: 980, x, y: -1.0, w, z: -8, sway: 0.16, speed: 0.6, seed }, (P) => { tips = tree(P, 820, 980, lean, trunk, leaves); P.grain(0.35); });
    yield;
    for (let i = 0; i < n; i++) {
      const tp = tips[(i * 5 + 2) % tips.length], len = 120 + i * 50;
      const lx = x + (tp[0] / 820 - 0.5) * w, ly = -1.0 + (1 - tp[1] / 980) * w * (980 / 820) * 1.5;
      const L = S.layer({ cw: 64, ch: 64 + len, x: lx, y: ly, w: 0.05, z: -7.9, anchor: 'top', paint: 0, seed: i + 1 }, (P, c, W, H) => {
        P.ink([[32, 0], [32 + P.g() * 2, H / 2], [32, H - 50]], 1.6, 'rgb(16,12,12)', 0.9, false);
        P.wash(P.blob(32, H - 28, 17, 22, 9, 0.08), hsl(36, 70, 58), { layers: 14, alpha: 0.2, amt: 0.1 });
        c.fillStyle = hsl(44, 85, 80, 0.9); c.beginPath(); c.ellipse(32, H - 28, 7, 11, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgb(20,14,12)'; c.fillRect(22, H - 54, 20, 5); c.fillRect(25, H - 7, 14, 4);
      });
      const g = S.glow({ parent: L, lx: 0, ly: -1 + 28 / (64 + len), size: 5, color: 0xf0a850, alpha: 0.5 });
      const ph = i * 1.7 + x;
      S.anim((t) => {
        L.rotation.z = Math.sin(t * 1.1 + ph) * 0.11 + Math.sin(t * 0.37 + ph) * 0.06;
        g.material.opacity = 0.42 + 0.12 * Math.sin(t * 9 + ph) * Math.sin(t * 3.1 + ph);
      });
    }
  }
  S.layer({ cw: 2048, ch: 300, x: 0, tiles: 5, y: -1.08, w: 3.9, z: -6, sway: 0.1, speed: 1.1, seed: 12 }, (P, c, W, H) => {
    groundBand(P, c, W, H, 170, { h: 165, s: 24, l: 9 });
    blades(P, c, W, H - 90, 700, 90, { h: 150, s: 22, l: 15 }, [hsl(42, 40, 74), hsl(12, 45, 50), hsl(44, 60, 58)]);
    blades(P, c, W, H, 500, 150, { h: 165, s: 24, l: 8 });
    P.grain(0.35);
  });
  S.motes({ n: 26, x0: -1.5, x1: 1.5, y0: -0.95, y1: -0.2, z0: -16, z1: 3, size: 0.5, color: 0xe6dc82, alpha: 0.75, speed: 0.35 });
}

function* lake(S) {
  S.layer({ cw: 2048, ch: 200, x: 0, tiles: 5, y: -0.33, w: 3.9, z: -32, seed: 4 }, (P, c, W, H) => {
    const f = P.ridge(120, 16, 110), pts = [];
    for (let x = -40; x <= W + 40; x += 16) pts.push([x, f(x) - Math.abs(Math.sin(x / 23)) * 12 * P.r(0.4, 1)]);
    pts.push([W + 60, H - 6], [-60, H - 6]);
    P.wash(pts, hsl(205, 26, 13), { layers: 12, alpha: 0.35, amt: 0.05 });
    P.grain(0.4);
  });
  yield;
  // boat, rocking on its own ripples
  const boat = S.layer({ cw: 420, ch: 200, x: 0.3, y: -0.68, w: 0.34, z: -14, anchor: 'center', seed: 6 }, (P) => {
    const bx = 190, by = 120;
    P.wash([[bx - 140, by - 24], [bx + 150, by - 28], [bx + 110, by + 20], [bx - 100, by + 20]], hsl(20, 22, 12), { layers: 16, alpha: 0.4, amt: 0.05 });
    P.ink([[bx - 140, by - 24], [bx, by - 16], [bx + 150, by - 28]], 3, hsl(34, 30, 46), 0.8);
    P.ink([[bx - 60, by - 18], [bx - 56, by + 14]], 2, hsl(34, 20, 30), 0.6);
    P.ink([[bx + 40, by - 20], [bx + 38, by + 14]], 2, hsl(34, 20, 30), 0.6);
    P.stroke([[bx - 120, by + 30], [bx + 140, by + 28]], 12, hsl(215, 30, 8), { alpha: 0.5, dry: 0.3 });
  });
  const by0 = boat.userData.spec.y;
  S.anim((t) => { boat.rotation.z = Math.sin(t * 0.9) * 0.035; boat.userData.spec.y = by0 + Math.sin(t * 0.9 + 1) * 0.004; S.place(boat); });
  // heron: body and a neck that turns and dips now and then
  const hx = -0.62, hy = -0.9, hk = { h: 205, s: 14, l: 62 };
  S.layer({ cw: 300, ch: 420, x: hx, y: hy, w: 0.2, z: -10, seed: 7 }, (P, c) => {
    P.ink([[150, 190], [146, 300], [148, 416]], 4, hsl(40, 20, 38), 0.95, false);
    P.ink([[172, 190], [180, 290], [174, 416]], 4, hsl(40, 20, 38), 0.95, false);
    P.wash(P.blob(160, 150, 92, 52, 10, 0.1, 0.35), P.col(hk), { layers: 18, alpha: 0.2, amt: 0.12 });
    P.wash([[80, 130], [8, 220], [120, 190]], hsl(210, 16, 38), { layers: 14, alpha: 0.26, amt: 0.1 });
    P.stroke([[100, 150], [150, 176], [210, 170]], 16, hsl(212, 18, 44), { alpha: 0.5, dry: 0.5 });
    void c;
  });
  const neck = S.layer({ cw: 300, ch: 320, x: hx + 0.045, y: hy + 0.215, w: 0.2, z: -9.9, seed: 9 }, (P, c) => {
    P.stroke([[120, 318], [150, 240], [104, 170], [130, 96]], 20, P.col(hk), { alpha: 0.95, dry: 0.1 });
    P.wash(P.blob(142, 84, 26, 19, 8, 0.1), hsl(205, 14, 68), { layers: 14, alpha: 0.24, amt: 0.1 });
    P.wash([[160, 76], [262, 98], [160, 94]], hsl(40, 50, 52), { layers: 12, alpha: 0.4, amt: 0.03 });
    P.ink([[130, 74], [96, 60], [66, 76]], 4, hsl(215, 30, 16), 0.9, false);
    c.fillStyle = '#111'; c.beginPath(); c.arc(150, 80, 3.4, 0, TAU); c.fill();
  });
  S.anim((t) => {
    const dip = Math.pow(Math.max(0, Math.sin(t * 0.23)), 24);
    neck.rotation.z = Math.sin(t * 0.5) * 0.05 - dip * 0.9;
  });
  S.rings({ x: hx, y: hy + 0.01, z: -10, size: 0.2, period: 4 });
  S.rings({ x: 0.3, y: -0.72, z: -14, size: 0.36, period: 5 });
  yield;
  const reeds = (W, H, n) => (P, c) => {
    c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = W * 0.5 + P.g() * W * 0.26, h = P.r(H * 0.35, H * 0.98), lean = P.g() * 50, y = H + 10;
      const tip = [x + lean, y - h], k = hsl(P.r(140, 200), P.r(14, 26), P.r(6, 15));
      c.strokeStyle = k; c.lineWidth = P.r(2, 5);
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + lean * 0.15, y - h * 0.6, tip[0], tip[1]); c.stroke();
      if (P.rand() < 0.3) { c.fillStyle = hsl(22, 30, 14); c.beginPath(); c.ellipse(tip[0] - lean * 0.03, tip[1] + 30, 6, 26, lean * 0.004, 0, TAU); c.fill(); }
      else if (P.rand() < 0.5) P.leaf(x + lean * 0.4, y - h * 0.62, h * 0.3, 7, Math.PI + lean * 0.01 + P.g() * 0.3, k, 0.9);
    }
  };
  for (const [x, w, z, seed, n] of [[-1.05, 0.7, -7, 2, 70], [1.02, 0.8, -6, 5, 80], [-1.5, 0.7, -5, 11, 60], [1.5, 0.7, -8, 13, 60], [-0.25, 0.3, -12, 17, 20]]) {
    S.layer({ cw: 700, ch: 900, x, y: -1.06, w, z, sway: 0.42, speed: 0.9, seed }, reeds(700, 900, n));
    yield;
  }
  S.motes({ n: 16, x0: -1.4, x1: 1.4, y0: -0.9, y1: -0.25, z0: -14, z1: 2, size: 0.45, color: 0xcfe6d8, alpha: 0.6, speed: 0.25 });
}

function* town(S) {
  const lights = [];
  const strip = (o, y0, far, step) => S.layer(o, (P, c, W, H) => {
    o.out = { chims: [], wins: [], roofs: [] };
    for (let x = -30; x < W; x += P.r(step * 0.75, step * 1.25)) {
      const w = P.r(step * 0.7, step * 1.15), y = y0 + P.g() * 14;
      const r = house(P, c, x, y, w, far, H);
      if (r.chim) o.out.chims.push(r.chim);
      o.out.wins.push(...r.wins);
      o.out.roofs.push([x + w * 0.5, y - r.rh]);
    }
    P.grain(0.4);
  });
  const far = { cw: 2048, ch: 260, x: 0, tiles: 5, y: -1.0, w: 3.9, z: -24, seed: 14 };
  strip(far, 150, true, 90);
  yield;
  const tower = S.layer({ cw: 260, ch: 900, x: 0.86, y: -1.2, w: 0.26, z: -16, seed: 3 }, (P, c, W, H) => {
    c.fillStyle = hsl(250, 14, 11); c.fillRect(70, 260, 120, H);
    P.wash([[70, H], [70, 260], [190, 260], [190, H]], hsl(250, 16, 17), { layers: 8, alpha: 0.1, amt: 0.1 });
    c.fillStyle = hsl(210, 22, 15); c.beginPath(); c.moveTo(54, 264); c.lineTo(130, 40); c.lineTo(206, 264); c.fill();
    P.ink([[130, 40], [130, 4]], 3, 'rgb(14,10,14)', 0.95, false);
    P.ink([[118, 18], [142, 18]], 3, 'rgb(14,10,14)', 0.95, false);
    c.fillStyle = hsl(40, 70, 64); c.beginPath(); c.arc(130, 340, 26, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(30,18,12,.9)'; c.lineWidth = 3; c.beginPath(); c.arc(130, 340, 26, 0, TAU); c.stroke();
    c.fillStyle = hsl(230, 20, 6); for (const y of [460, 560]) c.fillRect(118, y, 24, 44);
    P.grain(0.4);
  });
  // clock hands that really go round
  const hand = (len, wpx) => S.layer({ cw: 16, ch: 64, parent: tower, lx: 0, ly: 1 - 340 / 900, w: 0.03, hh: len, anchor: 'bottom', paint: 0 }, (P, c) => { c.fillStyle = 'rgb(30,18,12)'; c.fillRect(8 - wpx / 2, 0, wpx, 64); });
  const hMin = hand(0.024, 4), hHr = hand(0.016, 6);
  S.anim((t) => { hMin.rotation.z = -t * 0.2; hHr.rotation.z = -t * 0.2 / 12 + 1; });
  S.glow({ parent: tower, lx: 0, ly: 1 - 340 / 900, size: 0.9, color: 0xfabe64, alpha: 0.4 });
  yield;
  const near = { cw: 2048, ch: 420, x: 0, tiles: 5, y: -1.34, w: 3.9, z: -8, seed: 23 };
  const nearL = strip(near, 230, false, 170);
  yield;
  const add = (L, o, k, size) => {
    for (const [x, y] of o.out.wins) {
      const g = S.glow({ parent: L, lx: x / o.cw - 0.5, ly: 1 - y / o.ch, size, color: 0xfab45a, alpha: 0.5 });
      lights.push({ g, ph: Math.random() * 100, k });
    }
    for (const [x, y] of o.out.chims.filter((_, i) => i % 2 === 0)) {
      S.puffs({ x: (x / o.cw - 0.5) * o.w, y: o.y + (1 - y / o.ch) * o.w * (o.ch / o.cw) * 1.5, z: o.z, n: 6, size: 0.05 * k, rise: 0.5 * k, drift: 0.14, color: 0xa79cb8, alpha: 0.14, period: 8 + Math.random() * 4 });
    }
  };
  add(S.layers[0], far, 0.6, 0.03);
  add(nearL, near, 1, 0.045);
  S.anim((t) => {
    for (const l of lights) {
      // a window goes dark for a while, then someone turns the light back on
      const on = Math.sin(t * 0.07 + l.ph) > -0.8 ? 1 : 0.05;
      l.g.material.opacity += ((0.42 + 0.08 * Math.sin(t * 5 + l.ph)) * on - l.g.material.opacity) * 0.05;
    }
  });
  // the cat
  const roof = near.out.roofs.find((r) => r[0] > 330 && r[0] < 760) || near.out.roofs[1];
  const cx = (roof[0] / near.cw - 0.5) * near.w + 0.03, cy = near.y + (1 - (roof[1] + 26) / near.ch) * near.w * (near.ch / near.cw) * 1.5;
  const cat = S.layer({ cw: 160, ch: 200, x: cx, y: cy, w: 0.085, z: -7.9, paint: 0 }, (P, c) => {
    c.fillStyle = 'rgb(10,9,13)';
    c.beginPath(); c.ellipse(80, 150, 40, 54, 0, 0, TAU); c.fill();
    c.beginPath(); c.arc(74, 78, 31, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(46, 66); c.lineTo(50, 26); c.lineTo(72, 52); c.moveTo(102, 66); c.lineTo(98, 26); c.lineTo(76, 52); c.fill();
  });
  const eyes = S.layer({ cw: 64, ch: 24, parent: cat, lx: -0.04, ly: 0.6, w: 0.3, hh: 0.045, paint: 0 }, (P, c) => {
    c.fillStyle = hsl(46, 80, 66); c.beginPath(); c.ellipse(16, 12, 7, 9, 0, 0, TAU); c.ellipse(46, 12, 7, 9, 0, 0, TAU); c.fill();
    c.fillStyle = '#111'; c.fillRect(14, 4, 3, 16); c.fillRect(44, 4, 3, 16);
  });
  const tail = S.layer({ cw: 64, ch: 160, parent: cat, lx: 0.28, ly: 0.02, w: 0.36, hh: 0.62, anchor: 'top', paint: 0 }, (P, c) => {
    c.strokeStyle = 'rgb(10,9,13)'; c.lineWidth = 13; c.lineCap = 'round';
    c.beginPath(); c.moveTo(32, 6); c.quadraticCurveTo(48, 90, 24, 150); c.stroke();
  });
  S.anim((t) => {
    tail.rotation.z = 0.5 + Math.sin(t * 1.6) * 0.3 * (0.5 + 0.5 * Math.sin(t * 0.31));
    eyes.scale.y = eyes.userData.sy * ((t * 0.37) % 1 < 0.03 ? 0.1 : 1);
  });
  S.motes({ n: 10, x0: -1.4, x1: 1.4, y0: -0.4, y1: 0.9, z0: -20, z1: -4, size: 0.3, color: 0xfff0d0, alpha: 0.5, speed: 0.12 });
}

function* forest(S) {
  const trunks = (n, l, w0, a) => (P, c, W, H) => {
    for (let i = 0; i < n; i++) {
      const x = P.r(W), w = w0 * P.r(0.7, 1.4), lean = P.g() * 26;
      P.wash([[x - w, H], [x - w * 0.75 + lean, -20], [x + w * 0.75 + lean, -20], [x + w, H]], hsl(P.r(182, 200), 22, l), { layers: 10, alpha: a, amt: 0.03 });
      P.stroke([[x, H], [x + lean * 0.5, H / 2], [x + lean, 0]], w * 1.2, hsl(170, 20, l + 8), { alpha: 0.25, dry: 0.9 });
    }
    P.grain(0.4);
  };
  S.layer({ cw: 2048, ch: 1024, x: 0, tiles: 5, y: -1.2, w: 4.2, z: -30, seed: 2 }, trunks(26, 27, 16, 0.12));
  yield;
  S.layer({ cw: 2048, ch: 1024, x: 0, tiles: 5, y: -1.2, w: 4.0, z: -20, seed: 6 }, trunks(15, 19, 30, 0.2));
  yield;
  S.layer({ cw: 2048, ch: 1024, x: 0, tiles: 5, y: -1.25, w: 3.9, z: -12, seed: 9 }, trunks(8, 12, 50, 0.3));
  yield;
  for (const [x, lean, seed] of [[-1.12, 20, 4], [1.14, -30, 8]]) {
    S.layer({ cw: 512, ch: 1400, x, y: -1.2, w: 0.5, z: -5, seed }, (P, c, W, H) => {
      const m = W / 2, w = 200;
      c.fillStyle = hsl(160, 20, 6);
      c.beginPath(); c.moveTo(m - w, H); c.lineTo(m - w * 0.8 + lean, 0); c.lineTo(m + w * 0.8 + lean, 0); c.lineTo(m + w * 1.1, H); c.fill();
      for (let i = 0; i < 22; i++) {
        const bx = m + P.r(-w * 0.8, w * 0.8);
        P.stroke([[bx, H], [bx + lean * 0.5 + P.g() * 8, H / 2], [bx + lean, 0]], P.r(8, 18), hsl(P.r(140, 180), 16, P.r(10, 18)), { alpha: 0.55, dry: 0.9 });
      }
      for (let i = 0; i < 20; i++) P.wash(P.blob(m + P.r(-w, w) * 0.8, P.r(H * 0.1, H), P.r(18, 50), P.r(26, 90), 8, 0.35), hsl(P.r(84, 110), 30, P.r(18, 28)), { layers: 7, alpha: 0.1, amt: 0.4 });
      P.grain(0.4);
    });
    yield;
  }
  const shrooms = [];
  const floor = S.layer({ cw: 2048, ch: 360, x: 0, tiles: 5, y: -1.1, w: 3.9, z: -6, sway: 0.07, speed: 0.8, seed: 31 }, (P, c, W, H) => {
    groundBand(P, c, W, H, 230, { h: 160, s: 26, l: 7 });
    for (let i = 0; i < 34; i++) {
      const x = P.r(W), y = H * P.r(0.72, 1.02), n = 5 + ((P.rand() * 4) | 0);
      for (let f = 0; f < n; f++) {
        const a = -Math.PI / 2 + (f / (n - 1) - 0.5) * 2.2, len = P.r(70, 170), k = hsl(P.r(130, 170), 26, P.r(10, 20));
        const tip = [x + Math.cos(a) * len, y + Math.sin(a) * len * 0.9 + len * 0.2], mid = [x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.65];
        P.ink([[x, y], mid, tip], 2, k, 0.9, false);
        for (let j = 1; j < 9; j++) {
          const t = j / 9, px = x + (mid[0] - x) * 2 * t * (1 - t) + (tip[0] - x) * t * t, py = y + (mid[1] - y) * 2 * t * (1 - t) + (tip[1] - y) * t * t;
          for (const s of [-1, 1]) P.leaf(px, py, (1 - t) * 24 + 6, 4, a + s * 1.2 - Math.PI / 2, k, 0.9);
        }
      }
    }
    for (let i = 0; i < 15; i++) {
      const x = P.r(W * 0.08, W * 0.92), y = H * P.r(0.62, 0.92), s = P.r(1, 2.2);
      c.strokeStyle = hsl(44, 20, 72); c.lineWidth = 3.4 * s; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 3 * s, y - 10 * s, x, y - 18 * s); c.stroke();
      c.fillStyle = P.pick([hsl(12, 44, 46), hsl(40, 40, 70), hsl(170, 30, 62)]);
      c.beginPath(); c.ellipse(x, y - 18 * s, 11 * s, 7 * s, 0, Math.PI, TAU); c.fill();
      c.fillStyle = 'rgba(250,245,225,.75)';
      for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(x + (j - 1) * 5 * s, y - (21 + (j % 2) * 2) * s, 1.1 * s, 0, TAU); c.fill(); }
      shrooms.push([x / W - 0.5, 1 - (y - 16 * s) / H, s]);
    }
    P.grain(0.35);
  });
  shrooms.forEach(([lx, ly, s], i) => {
    const g = S.glow({ parent: floor, lx, ly, size: 0.035 * s, color: 0x82dcc8, alpha: 0.4 });
    S.anim((t) => { g.material.opacity = 0.28 + 0.22 * Math.sin(t * 0.9 + i * 2.1); });
  });
  yield;
  // fox, asleep and breathing
  const fox = S.layer({ cw: 360, ch: 200, x: 0.5, y: -0.97, w: 0.22, z: -5.8, seed: 5 }, (P, c) => {
    const fx = 200, fy = 130;
    P.wash(P.blob(fx, fy, 124, 60, 10, 0.1), hsl(16, 52, 42), { layers: 18, alpha: 0.22, amt: 0.1 });
    P.stroke(P.arc(fx - 12, fy - 8, 116, 0.25, 2.5), 44, hsl(18, 50, 36), { alpha: 0.7, dry: 0.4 });
    P.wash(P.blob(fx - 100, fy + 28, 30, 22, 8, 0.2), hsl(42, 34, 82), { layers: 12, alpha: 0.25 });
    P.wash(P.blob(fx - 84, fy - 12, 44, 32, 9, 0.1), hsl(16, 54, 44), { layers: 14, alpha: 0.25, amt: 0.1 });
    c.fillStyle = hsl(16, 50, 32);
    c.beginPath(); c.moveTo(fx - 108, fy - 32); c.lineTo(fx - 104, fy - 72); c.lineTo(fx - 80, fy - 40); c.fill();
    c.beginPath(); c.moveTo(fx - 76, fy - 40); c.lineTo(fx - 56, fy - 72); c.lineTo(fx - 48, fy - 28); c.fill();
    P.ink([[fx - 100, fy - 6], [fx - 92, fy], [fx - 84, fy - 6]], 2.6, 'rgb(20,12,10)', 0.9, false);
    c.fillStyle = 'rgb(20,12,10)'; c.beginPath(); c.arc(fx - 126, fy + 4, 4.6, 0, TAU); c.fill();
  });
  S.anim((t) => { fox.scale.y = fox.userData.sy * (1 + 0.035 * Math.sin(t * 1.2)); });
  S.motes({ n: 46, x0: -1.5, x1: 1.5, y0: -1, y1: 0.7, z0: -18, z1: 3, size: 0.5, color: 0xcfe88a, alpha: 0.8, speed: 0.3 });
}

function* sea(S) {
  // boat far out, lamp on
  const boat = S.layer({ cw: 300, ch: 300, x: -0.52, y: -0.56, w: 0.2, z: -18, anchor: 'center', seed: 4 }, (P) => {
    const bx = 150, by = 220;
    P.wash([[bx - 92, by - 16], [bx + 104, by - 20], [bx + 72, by + 18], [bx - 68, by + 18]], hsl(18, 24, 11), { layers: 16, alpha: 0.4, amt: 0.05 });
    P.ink([[bx, by - 16], [bx + 2, by - 156]], 4, 'rgb(18,12,12)', 0.95, false);
    P.wash([[bx + 6, by - 148], [bx + 80, by - 40], [bx + 6, by - 36]], hsl(36, 20, 52), { layers: 14, alpha: 0.2, amt: 0.06 });
  });
  const lamp = S.glow({ parent: boat, lx: -0.13, ly: -0.12, size: 0.5, color: 0xfab45a, alpha: 0.7 });
  const by0 = -0.56;
  S.anim((t) => {
    boat.rotation.z = Math.sin(t * 0.8) * 0.06; boat.userData.spec.y = by0 + Math.sin(t * 0.8 + 1) * 0.006;
    boat.userData.spec.x = -0.52 + ((t * 0.004) % 0.5); S.place(boat);
    lamp.material.opacity = 0.6 + 0.15 * Math.sin(t * 6);
  });
  yield;
  let lampAt;
  const cliff = S.layer({ cw: 1024, ch: 1024, x: 1.2, y: -1.42, w: 1.5, z: -11, seed: 8 }, (P, c, W, H) => {
    const top = (x) => 470 + Math.pow(Math.max(0, 300 - x) / 100, 2.2) * 60 + Math.sin(x / 30) * 5 + Math.sin(x / 11) * 2;
    const cl = [];
    for (let x = 20; x <= W + 40; x += 12) cl.push([x, Math.min(H + 40, top(x))]);
    cl.push([W + 60, H + 60], [0, H + 60]);
    c.fillStyle = hsl(244, 16, 10); c.beginPath(); cl.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.fill();
    P.wash(cl, hsl(244, 16, 14), { layers: 10, alpha: 0.2, amt: 0.06 });
    for (let i = 0; i < 40; i++) {
      const x = P.r(120, W), y = P.r(top(x) + 20, H);
      P.stroke([[x, y], [x - P.r(10, 30), y + P.r(50, 140)]], P.r(6, 16), hsl(P.r(230, 270), 14, P.r(9, 21)), { alpha: 0.45, dry: 0.9 });
    }
    for (let i = 0; i < 160; i++) {
      const x = P.r(150, W), y = top(x) + 4;
      c.strokeStyle = hsl(P.r(140, 180), 18, P.r(10, 18)); c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + P.g() * 8, y - P.r(8, 26)); c.stroke();
    }
    const lx = 330, ly = 474;
    P.wash([[lx - 38, ly + 6], [lx - 24, ly - 264], [lx + 24, ly - 264], [lx + 38, ly + 6]], hsl(40, 12, 58), { layers: 18, alpha: 0.3, amt: 0.02 });
    P.wash([[lx + 4, ly + 6], [lx + 8, ly - 264], [lx + 24, ly - 264], [lx + 38, ly + 6]], hsl(250, 16, 22), { layers: 12, alpha: 0.16, amt: 0.02 });
    for (const t of [0.3, 0.62]) { const w = 36 - t * 12; c.fillStyle = hsl(10, 36, 30, 0.9); c.fillRect(lx - w, ly - 264 * t - 18, w * 2, 32); }
    c.fillStyle = 'rgb(18,14,18)'; c.fillRect(lx - 32, ly - 276, 64, 10); c.fillRect(lx - 20, ly - 328, 40, 6);
    c.beginPath(); c.moveTo(lx - 24, ly - 324); c.lineTo(lx, ly - 360); c.lineTo(lx + 24, ly - 324); c.fill();
    c.fillStyle = hsl(46, 86, 76); c.fillRect(lx - 16, ly - 320, 32, 44);
    lampAt = [lx / W - 0.5, 1 - (ly - 298) / H];
    c.fillStyle = hsl(30, 14, 22); c.fillRect(lx + 70, ly - 40, 80, 48);
    c.fillStyle = hsl(12, 30, 20); c.beginPath(); c.moveTo(lx + 58, ly - 38); c.lineTo(lx + 110, ly - 80); c.lineTo(lx + 162, ly - 38); c.fill();
    c.fillStyle = hsl(40, 76, 62); c.fillRect(lx + 100, ly - 26, 14, 16);
    P.grain(0.4);
  });
  const g = S.glow({ parent: cliff, lx: lampAt[0], ly: lampAt[1], size: 0.5, color: 0xffd782, alpha: 0.8 });
  // the beam: a soft painted wedge turning about the lamp
  const beam = S.layer({ cw: 256, ch: 1024, parent: cliff, lx: lampAt[0], ly: lampAt[1], w: 0.5, hh: 2.6, anchor: 'bottom', paint: 0, add: 1 }, (P, c, W, H) => {
    const gr = c.createLinearGradient(0, H, 0, 0);
    gr.addColorStop(0, 'rgba(255,225,150,.5)'); gr.addColorStop(1, 'rgba(255,225,150,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(W / 2 - 4, H); c.lineTo(0, 0); c.lineTo(W, 0); c.lineTo(W / 2 + 4, H); c.fill();
    for (let i = 0; i < 12; i++) P.stroke([[W / 2, H], [P.r(W), 0]], 16, 'rgb(255,235,180)', { alpha: 0.08, dry: 0.8 });
  });
  S.anim((t) => {
    const a = t * 0.45; beam.rotation.z = a;
    // the beam is brightest when it swings past us
    const face = Math.pow(0.5 + 0.5 * Math.cos(a - Math.PI / 2), 3);
    beam.material.uniforms.uOpacity.value = 0.25 + 0.5 * face; g.material.opacity = 0.6 + 0.4 * face;
  });
  yield;
  // gulls
  for (let i = 0; i < 4; i++) {
    const wing = (s) => S.layer({ cw: 64, ch: 32, x: 0, y: 0, w: 0.035, z: -20 + i, anchor: s > 0 ? 'left' : 'right', paint: 0 }, (P, c) => {
      c.strokeStyle = hsl(44, 24, 80); c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); if (s > 0) { c.moveTo(2, 28); c.quadraticCurveTo(30, 0, 62, 14); } else { c.moveTo(62, 28); c.quadraticCurveTo(34, 0, 2, 14); } c.stroke();
    });
    const a = wing(1), b = wing(-1), ph = i * 2.3, sp = 0.02 + i * 0.004;
    S.anim((t) => {
      const x = ((t * sp + i * 0.31) % 1) * 3.4 - 1.7, y = 0.1 + i * 0.12 + Math.sin(t * 0.4 + ph) * 0.05;
      const fl = Math.sin(t * 5 + ph) * 0.55 * (0.5 + 0.5 * Math.sin(t * 0.5 + ph));
      for (const m of [a, b]) { m.userData.spec.x = x; m.userData.spec.y = y; S.place(m); }
      a.rotation.z = fl; b.rotation.z = -fl;
    });
  }
  S.layer({ cw: 2048, ch: 300, x: -0.3, y: -1.1, w: 3.2, z: -5, sway: 0.14, speed: 1.3, seed: 12 }, (P, c, W, H) => {
    const f = P.ridge(190, 16, 170), pts = [];
    for (let x = -40; x <= W * 0.86; x += 30) pts.push([x, f(x) + Math.pow(Math.max(0, x - W * 0.6) / 100, 2) * 8]);
    pts.push([W * 0.86, H + 40], [-60, H + 40]);
    c.fillStyle = hsl(200, 22, 7); c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.fill();
    c.save(); c.beginPath(); c.rect(0, 0, W * 0.78, H); c.clip();
    blades(P, c, W, H - 60, 500, 110, { h: 170, s: 20, l: 11 }, [hsl(340, 34, 54), hsl(335, 30, 62), hsl(42, 40, 74)]);
    blades(P, c, W, H, 300, 150, { h: 175, s: 22, l: 7 });
    c.restore();
    P.grain(0.35);
  });
  S.motes({ n: 12, x0: -1.4, x1: 1.4, y0: -0.3, y1: 0.8, z0: -20, z1: 0, size: 0.3, color: 0xffe0c8, alpha: 0.4, speed: 0.15 });
}

export const WORLDS = [
  {
    name: 'The orchard', note: 'fruit', build: orchard, root: 146.83, form: 0,
    tint: [1, 1, 1],
    sky: { ...SKY0, top: K(242, 30, 13), mid: K(275, 22, 21), low: K(165, 22, 10), glow: K(20, 60, 50), glowAmt: 0.5, glowPos: [0.1, -0.44], hor: -0.44, stars: 0.5, mist: 0.25, cloud: 0.5 },
    skyHorCol: K(18, 38, 42),
    orb: { ...ORB0, stem: 1 },
  },
  {
    name: 'The reed lake', note: 'drops of water', build: lake, root: 130.81, form: 1,
    tint: [0.8, 0.95, 1.05],
    sky: { ...SKY0, top: K(218, 38, 11), mid: K(205, 32, 19), hor: -0.3, water: 1, moon: 1, moonPos: [0.52, -0.1], moonR: 0.15, glow: K(190, 30, 50), glowAmt: 0.25, glowPos: [0.52, -0.1], stars: 0.35, mist: 0.55, cloud: 0.3, low: K(216, 36, 10) },
    skyHorCol: K(186, 22, 33),
    orb: { ...ORB0, clear: 1, gloss: 1 },
  },
  {
    name: 'The sleeping town', note: 'paper lanterns', build: town, root: 164.81, form: 2,
    tint: [0.85, 0.82, 1.05],
    sky: { ...SKY0, top: K(236, 38, 9), mid: K(228, 32, 15), hor: -0.52, stars: 1, milky: 1, cloud: 0.4, aurora: 0.55, glow: K(280, 30, 40), glowAmt: 0.22, glowPos: [0, -0.5], low: K(260, 18, 8) },
    skyHorCol: K(262, 24, 25),
    orb: { ...ORB0, ribs: 1, glow: 1 },
  },
  {
    name: 'The old forest', note: 'spores', build: forest, root: 110.0, form: 3,
    tint: [0.75, 1.0, 0.9],
    sky: { ...SKY0, top: K(176, 30, 9), mid: K(188, 28, 20), hor: -0.6, rays: 1, mist: 0.6, glow: K(180, 45, 45), glowAmt: 0.35, glowPos: [0, 0.05], low: K(160, 26, 7) },
    skyHorCol: K(178, 26, 22),
    orb: { ...ORB0, fuzz: 1 },
  },
  {
    name: 'The lighthouse', note: 'small moons', build: sea, root: 123.47, form: 4,
    tint: [0.9, 0.85, 1.0],
    sky: { ...SKY0, top: K(232, 32, 13), mid: K(255, 24, 24), hor: -0.36, water: 1, glow: K(22, 70, 58), glowAmt: 0.6, glowPos: [-0.35, -0.36], stars: 0.25, cloud: 0.5, low: K(222, 36, 10) },
    skyHorCol: K(340, 30, 42),
    orb: { ...ORB0, crater: 1, gloss: 0.3 },
  },
];
