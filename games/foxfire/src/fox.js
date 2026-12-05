// The foxes of the clearing. Each one is a small rig: a hip, a shoulder, a
// head, four feet and a tail curve. A pose is a set of numbers for the rig, so
// a fox can melt from standing to sitting to sleeping by blending the numbers.
//
// The fox is drawn facing right with y pointing up, one unit being roughly the
// length of its body. Foxes rest in spots beside and below the board and walk
// between them along lanes that never cross the playing cells.

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);

const FUR = '#c9703d', FUR_HI = '#e08a4c', FUR_FAR = '#8c4a2c', CREAM = '#efdfc4', CREAM_FAR = '#bfae98';
const SOCK = '#2a1b1d', SOCK_FAR = '#1d1316', NOSE = '#120c0e', EAR_IN = '#5a3028';

//            hip        shoulder   head from shoulder, angle   front foot  hind foot   tail curve from its root          eye  tail in front
const POSES = {
  stand: { hx: -0.17, hy: 0.37, sx: 0.17, sy: 0.385, hdx: 0.17, hdy: 0.17, ha: 0, ffx: 0.03, ffy: 0, hfx: -0.03, hfy: 0, t: [-0.2, 0.04, -0.38, -0.2, -0.6, -0.1], eye: 1, tf: 0 },
  sit: { hx: -0.12, hy: 0.16, sx: 0.07, sy: 0.4, hdx: 0.1, hdy: 0.2, ha: 0.05, ffx: 0.07, ffy: 0, hfx: 0.13, hfy: 0, t: [-0.15, -0.09, 0.0, -0.17, 0.36, -0.12], eye: 1, tf: 1 },
  lie: { hx: -0.18, hy: 0.14, sx: 0.15, sy: 0.18, hdx: 0.12, hdy: 0.2, ha: 0.04, ffx: 0.27, ffy: 0.035, hfx: 0.15, hfy: 0.03, t: [-0.15, -0.08, 0, -0.16, 0.36, -0.11], eye: 1, tf: 1 },
  sleep: { hx: -0.18, hy: 0.14, sx: 0.14, sy: 0.16, hdx: 0.19, hdy: -0.035, ha: -0.22, ffx: 0.3, ffy: 0.035, hfx: 0.15, hfy: 0.03, t: [-0.16, -0.08, 0.08, -0.18, 0.5, -0.09], eye: 0, tf: 1 },
};
const KEYS = ['hx', 'hy', 'sx', 'sy', 'hdx', 'hdy', 'ha', 'ffx', 'ffy', 'hfx', 'hfy', 'eye', 'tf'];

function copyPose(p) { return { ...p, t: p.t.slice() }; }
function blendPose(a, b, k) {
  for (const key of KEYS) a[key] = lerp(a[key], b[key], k);
  for (let i = 0; i < 6; i++) a.t[i] = lerp(a.t[i], b.t[i], k);
}

// outline of two circles joined by their outer tangents: a limb, a neck, a snout
function capsule(g, x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
  if (d <= Math.abs(r1 - r2) + 1e-6) {
    const big = r1 >= r2;
    g.moveTo((big ? x1 : x2) + Math.max(r1, r2), big ? y1 : y2);
    g.arc(big ? x1 : x2, big ? y1 : y2, Math.max(r1, r2), 0, TAU);
    return;
  }
  const a = Math.atan2(dy, dx), b = Math.acos(clamp((r1 - r2) / d, -1, 1));
  g.moveTo(x1 + Math.cos(a + b) * r1, y1 + Math.sin(a + b) * r1);
  g.arc(x1, y1, r1, a + b, a - b + TAU);
  g.arc(x2, y2, r2, a - b, a + b);
  g.closePath();
}

function knee(jx, jy, fx, fy, l1, l2, sign) {
  const dx = fx - jx, dy = fy - jy;
  const d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.001, l1 + l2 - 0.001);
  const a = Math.atan2(dy, dx), c = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [jx + Math.cos(a + sign * c) * l1, jy + Math.sin(a + sign * c) * l1];
}

function leg(g, jx, jy, fx, fy, sign, far, hind) {
  const l1 = hind ? 0.2 : 0.19, l2 = hind ? 0.21 : 0.2;
  const [kx, ky] = knee(jx, jy, fx, fy + 0.03, l1, l2, sign);
  g.fillStyle = far ? FUR_FAR : FUR;
  g.beginPath(); capsule(g, jx, jy, hind ? 0.085 : 0.065, kx, ky, 0.04); g.fill();
  g.beginPath(); capsule(g, kx, ky, 0.038, fx, fy + 0.032, 0.03); g.fill();
  g.fillStyle = far ? SOCK_FAR : SOCK;
  g.beginPath(); capsule(g, lerp(kx, fx, 0.42), lerp(ky, fy + 0.032, 0.42), 0.035, fx, fy + 0.032, 0.03); g.fill();
  g.beginPath(); g.ellipse(fx + 0.025, fy + 0.026, 0.05, 0.027, 0, 0, TAU); g.fill();
}

function bez(p0, p1, p2, p3, u) {
  const v = 1 - u;
  return v * v * v * p0 + 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
}

// the brush: thin at the root, full in the middle, a soft point at the end, and a cream tip
function tail(g, bx, by, t, sway) {
  const n = 18, L = [], Rr = [];
  const x1 = bx + t[0], y1 = by + t[1], x2 = bx + t[2] + sway * 0.4, y2 = by + t[3] + sway * 0.5, x3 = bx + t[4] + sway * 0.6, y3 = by + t[5] + sway;
  let px = bx, py = by;
  const width = (u) => (0.028 + 0.11 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.85)) * Math.min(1, Math.sqrt((1 - u) * 5));
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = bez(bx, x1, x2, x3, u), y = bez(by, y1, y2, y3, u);
    let dx = x - px, dy = y - py;
    if (i === 0) { dx = x1 - bx; dy = y1 - by; }
    const d = Math.hypot(dx, dy) || 1, w = i === n ? 0.004 : width(u);
    L.push([x - (dy / d) * w, y + (dx / d) * w]); Rr.push([x + (dy / d) * w, y - (dx / d) * w]);
    px = x; py = y;
  }
  const shape = (from, to) => {
    g.beginPath(); g.moveTo(L[from][0], L[from][1]);
    for (let i = from + 1; i <= to; i++) g.lineTo(L[i][0], L[i][1]);
    for (let i = to; i >= from; i--) g.lineTo(Rr[i][0], Rr[i][1]);
    g.closePath();
  };
  g.lineJoin = 'round';
  g.fillStyle = FUR; g.strokeStyle = FUR; g.lineWidth = 0.02;
  shape(0, n); g.fill(); g.stroke();
  // lighter fur along the upper side
  g.fillStyle = FUR_HI; g.globalAlpha = 0.5;
  g.beginPath(); g.moveTo(L[2][0], L[2][1]);
  for (let i = 3; i <= 13; i++) g.lineTo(L[i][0], L[i][1]);
  for (let i = 13; i >= 2; i--) g.lineTo(lerp(L[i][0], Rr[i][0], 0.3), lerp(L[i][1], Rr[i][1], 0.3));
  g.fill(); g.globalAlpha = 1;
  // cream tip with a jagged edge where the colours meet
  const k = 12;
  g.fillStyle = CREAM; g.strokeStyle = CREAM;
  g.beginPath(); g.moveTo(L[k][0], L[k][1]);
  for (let i = k + 1; i <= n; i++) g.lineTo(L[i][0], L[i][1]);
  for (let i = n; i >= k; i--) g.lineTo(Rr[i][0], Rr[i][1]);
  for (let j = 1; j < 6; j++) {
    const kk = j % 2 ? k - 2 : k, u = j / 6;
    g.lineTo(lerp(Rr[kk][0], L[kk][0], u), lerp(Rr[kk][1], L[kk][1], u));
  }
  g.closePath(); g.fill();
}

function ear(g, x, y, rot, far) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.fillStyle = far ? FUR_FAR : FUR;
  g.beginPath(); g.moveTo(-0.062, -0.02); g.quadraticCurveTo(-0.05, 0.12, 0.0, 0.2); g.quadraticCurveTo(0.05, 0.1, 0.062, -0.02); g.closePath(); g.fill();
  g.fillStyle = far ? SOCK_FAR : SOCK;
  g.beginPath(); g.moveTo(-0.036, 0.115); g.quadraticCurveTo(-0.02, 0.165, 0.0, 0.2); g.quadraticCurveTo(0.022, 0.16, 0.038, 0.11); g.closePath(); g.fill();
  if (!far) {
    g.fillStyle = EAR_IN;
    g.beginPath(); g.moveTo(-0.01, 0.0); g.quadraticCurveTo(0.0, 0.08, 0.012, 0.13); g.quadraticCurveTo(0.036, 0.07, 0.04, 0.0); g.closePath(); g.fill();
  }
  g.restore();
}

function head(g, f, x, y, a) {
  g.save(); g.translate(x, y); g.rotate(a);
  const tw = f.earTw;
  ear(g, 0.045, 0.085, -0.3 + tw * 0.5 - f.perk * 0.1, true);
  // cheek tuft pokes out behind the jaw
  g.fillStyle = CREAM;
  g.beginPath(); g.moveTo(-0.07, -0.02); g.quadraticCurveTo(-0.13, -0.08, -0.175, -0.125); g.quadraticCurveTo(-0.09, -0.12, -0.01, -0.125); g.closePath(); g.fill();
  g.fillStyle = FUR;
  g.beginPath(); g.arc(0, 0, 0.135, 0, TAU); capsule(g, 0.07, -0.035, 0.082, 0.2, -0.06, 0.034); g.fill();
  g.save();
  g.beginPath(); g.arc(0, 0, 0.135, 0, TAU); capsule(g, 0.07, -0.035, 0.082, 0.2, -0.06, 0.034); g.clip();
  g.fillStyle = CREAM;
  g.beginPath(); g.moveTo(0.26, -0.05); g.quadraticCurveTo(0.15, -0.045, 0.085, -0.03); g.quadraticCurveTo(0.02, -0.025, -0.03, -0.045);
  g.quadraticCurveTo(-0.09, -0.06, -0.14, -0.03); g.lineTo(-0.16, -0.2); g.lineTo(0.3, -0.2); g.closePath(); g.fill();
  // moonlight on the brow
  g.fillStyle = FUR_HI; g.globalAlpha = 0.55;
  g.beginPath(); g.ellipse(-0.01, 0.085, 0.085, 0.035, 0.15, 0, TAU); g.fill();
  g.restore();
  g.fillStyle = NOSE;
  g.beginPath(); g.arc(0.228, -0.05, 0.028, 0, TAU); g.fill();
  // eye
  const open = f.pose.eye * (f.blink > 0 ? 0 : 1);
  g.strokeStyle = NOSE; g.lineWidth = 0.014; g.lineCap = 'round';
  if (open > 0.5) {
    g.fillStyle = NOSE;
    g.beginPath(); g.ellipse(0.062, 0.022, 0.023, 0.03, -0.2, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,250,235,.95)';
    g.beginPath(); g.arc(0.069, 0.033, 0.0085, 0, TAU); g.fill();
  } else {
    g.beginPath(); g.arc(0.062, 0.03, 0.024, Math.PI * 1.15, Math.PI * 1.9); g.stroke();
  }
  ear(g, -0.055, 0.09, 0.22 - tw - f.perk * 0.12, false);
  g.restore();
}

function drawFox(g, f, t) {
  const p = f.pose, w = f.walk;
  const breath = Math.sin(t * (p.eye < 0.5 ? 1.5 : 2.2) + f.seed) * (0.006 + 0.008 * (1 - p.eye));
  const ph = f.phase, bob = Math.sin(ph * 2) * 0.012 * w;
  const hx = p.hx, hy = p.hy + bob, sx = p.sx, sy = p.sy - bob * 0.6;
  const stride = 0.115 * w, lift = 0.065 * w;
  const foot = (jx, ox, oy, phi) => [jx + ox - Math.cos(phi) * stride, oy + Math.max(0, Math.sin(phi)) * lift];
  const nf = foot(sx, p.ffx, p.ffy, ph), ffar = foot(sx, p.ffx + 0.05 * w + 0.03, p.ffy, ph + Math.PI);
  const nh = foot(hx, p.hfx, p.hfy, ph + Math.PI), hfar = foot(hx, p.hfx + 0.05 * w + 0.03, p.hfy, ph);
  const sway = Math.sin(t * 1.3 + f.seed * 3) * 0.018 + Math.sin(ph) * 0.03 * w + Math.sin(t * 9) * 0.05 * f.wag;
  const tx = hx - 0.1, ty = hy + 0.035;
  const lowHip = clamp((0.3 - hy) / 0.14, 0, 1);

  // far legs
  leg(g, sx + 0.03, sy - 0.03, ffar[0], ffar[1], 1, true, false);
  if (lowHip < 0.95) leg(g, hx + 0.02, hy - 0.02, hfar[0], hfar[1], -1, true, true);
  if (p.tf < 0.5) tail(g, tx, ty, p.t, sway);

  // body
  const rr = 0.143 + breath, rc = 0.16 + breath;
  g.fillStyle = FUR;
  g.beginPath(); capsule(g, hx, hy, rr, sx, sy, rc); g.fill();
  g.save();
  g.beginPath(); capsule(g, hx, hy, rr, sx, sy, rc); g.clip();
  // cream chest and belly, moonlight along the back
  const ang = Math.atan2(sy - hy, sx - hx);
  g.fillStyle = CREAM;
  g.beginPath(); g.ellipse(sx + 0.1 * Math.cos(ang) + 0.07 * Math.sin(ang), sy + 0.1 * Math.sin(ang) - 0.07 * Math.cos(ang), 0.15, 0.085, ang - 1.0, 0, TAU); g.fill();
  g.fillStyle = FUR_HI; g.globalAlpha = 0.6;
  g.beginPath(); g.ellipse((hx + sx) / 2 - 0.1 * Math.sin(ang), (hy + sy) / 2 + 0.115 * Math.cos(ang), 0.24, 0.045, ang, 0, TAU); g.fill();
  g.restore();

  // neck
  const hcx = sx + p.hdx, hcy = sy + p.hdy + Math.sin(ph * 2 + 1) * 0.008 * w + breath * 0.6 + f.nod;
  g.fillStyle = FUR;
  g.beginPath(); capsule(g, sx + 0.03, sy + 0.03, 0.115, hcx - 0.02, hcy - 0.02, 0.095); g.fill();
  g.fillStyle = CREAM;
  g.beginPath(); g.ellipse(lerp(sx, hcx, 0.6) + 0.07, lerp(sy, hcy, 0.5) - 0.03, 0.05, 0.085, -0.5 + p.ha, 0, TAU); g.fill();

  // near legs; a low hip shows a round haunch instead of a standing leg
  if (lowHip > 0.05) {
    g.fillStyle = FUR;
    g.beginPath(); g.ellipse(hx + 0.035, hy - 0.02, 0.15, 0.125 * lerp(1, 0.95, lowHip), 0.15, 0, TAU); g.fill();
    g.fillStyle = FUR_HI; g.globalAlpha = 0.35 * lowHip;
    g.beginPath(); g.ellipse(hx + 0.03, hy + 0.045, 0.1, 0.035, 0.1, 0, TAU); g.fill(); g.globalAlpha = 1;
    g.fillStyle = SOCK;
    g.beginPath(); g.ellipse(nh[0] + 0.02, nh[1] + 0.028, 0.06, 0.03, 0, 0, TAU); g.fill();
  }
  if (lowHip < 0.95) { g.globalAlpha = 1 - lowHip; leg(g, hx, hy - 0.02, nh[0], nh[1], -1, false, true); g.globalAlpha = 1; }
  leg(g, sx, sy - 0.04, nf[0], nf[1], 1, false, false);

  head(g, f, hcx, hcy, p.ha + f.tilt);
  if (p.tf >= 0.5) tail(g, tx, ty, p.t, sway);
}

// every pose side by side, for looking at the drawing (see ?debug in main.js)
export function sheet(g, w, h, t) {
  g.fillStyle = '#14302f'; g.fillRect(0, 0, w, h);
  const names = ['stand', 'walk', 'walk2', 'sit', 'lie', 'sleep'], s = Math.min(w / 3 / 1.7, h / 2 / 1.1);
  names.forEach((n, i) => {
    const pose = copyPose(POSES[n.startsWith('walk') ? 'stand' : n]);
    const f = { pose, walk: n.startsWith('walk') ? 1 : 0, phase: n === 'walk2' ? t * 6 + 1.6 : t * 6, seed: i, blink: 0, earTw: 0, perk: 0, wag: 0, tilt: 0, nod: 0 };
    g.save(); g.translate(w * ((i % 3) + 0.5) / 3, h * (Math.floor(i / 3) + 0.85) / 2); g.scale(s, -s);
    drawFox(g, f, t);
    g.restore();
  });
}

// ---------------------------------------------------------------- the skulk
export function createFoxes() {
  let env = null, foxes = [], rng = 20240917, walkIn = 9;
  const rand = () => ((rng = (rng * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[(rand() * a.length) | 0];

  const scaleAt = (y) => env.u * lerp(0.84, 1.12, clamp((y - env.hz) / Math.max(1, env.h - env.hz), 0, 1));
  const regionOf = (p) => (env.B && p.y >= env.B.y0 - 1 ? 'B' : p.x < env.w / 2 ? 'L' : 'R');

  function spot(avoid, only) {
    const regs = only ? [only] : [env.L, env.R, env.B].filter(Boolean);
    if (!regs.length) return null;
    const total = regs.reduce((s, r) => s + r.area, 0);
    for (let tries = 0; tries < 40; tries++) {
      let k = rand() * total, r = regs[0];
      for (const q of regs) { if (k < q.area) { r = q; break; } k -= q.area; }
      const tx = rand(), ty = rand(), p = { x: lerp(r.x0, r.x1, tx), y: lerp(r.y0, r.y1, ty), reg: r.id, tx, ty };
      const near = foxes.some((o) => o !== avoid && Math.hypot((o.home.x - p.x) / 1.5, (o.home.y - p.y) * 2.2) < env.u * 1.05);
      if (!near || tries > 30) return p;
    }
    return null;
  }

  // the way from one resting place to another, around the board
  function route(P, Q) {
    const a = regionOf(P), b = regionOf(Q), { board, u } = env;
    const lx = board.x - 0.9 * u, rx = board.x + board.s + 0.9 * u;
    if (a === b) return [Q];
    if (a === 'B' || b === 'B') {
      const side = a === 'B' ? b : a, by = a === 'B' ? P.y : Q.y, sx = side === 'L' ? lx : rx;
      return [{ x: sx, y: Math.max(by, env.B.y0) }, Q];
    }
    const y = env.hz + 0.14 * u;
    return a === 'L' ? [{ x: lx, y }, { x: rx, y }, Q] : [{ x: rx, y }, { x: lx, y }, Q];
  }

  function make(home, away) {
    const f = {
      x: home.x, y: home.y, home, dir: home.x < env.w / 2 ? 1 : -1, state: 'rest', rest: pick(['sleep', 'sleep', 'lie', 'lie', 'sit']),
      pose: null, target: null, walk: 0, phase: rand() * TAU, seed: rand() * 10, timer: 12 + rand() * 30, path: [],
      blink: 0, blinkIn: 2 + rand() * 4, earTw: 0, earIn: 3 + rand() * 6, perk: 0, wag: 0, tilt: 0, nod: 0, zs: [], zIn: 2, away: false, wait: 0,
    };
    f.pose = copyPose(POSES[f.rest]); f.target = POSES[f.rest];
    if (away) enter(f);
    return f;
  }

  function offscreen(side) {
    const r = env.B || (side < 0 ? env.L : env.R) || env.L || env.R;
    return { x: side < 0 ? -env.u * 1.4 : env.w + env.u * 1.4, y: lerp(r.y0, r.y1, 0.3 + rand() * 0.7) };
  }

  // a fox that is away comes trotting in from the nearer edge
  function enter(f) {
    const from = offscreen(f.home.x < env.w / 2 ? -1 : 1);
    f.x = from.x; f.y = from.y; f.away = false;
    f.pose = copyPose(POSES.stand); f.target = POSES.stand;
    f.state = 'walk'; f.path = route(from, f.home); f.walk = 1;
  }

  function wander(f) {
    const leave = rand() < 0.22 && foxes.length > 1 && !foxes.some((o) => o.away || o.leaving);
    if (leave) {
      const out = offscreen(f.x < env.w / 2 ? -1 : 1);
      f.path = route({ x: f.x, y: f.y }, out); f.leaving = true;
    } else {
      const p = spot(f);
      if (!p) { f.timer = 10; return; }
      f.home = p; f.path = route({ x: f.x, y: f.y }, p);
    }
    f.state = 'rise'; f.target = POSES.stand; f.wait = 1.0; f.zs = [];
  }

  function layout(e) {
    const first = !env;
    env = e;
    const { w, h, hz, board, u } = env, bb = board.y + board.s, m = 0.95 * u;
    // each place also says how many foxes it holds without crowding
    const rect = (id, x0, x1, y0, y1, most) => {
      if (!(x1 - x0 > 0.2 * u && y1 - y0 >= 0)) return null;
      const cols = Math.max(1, Math.round((x1 - x0) / (1.4 * u))), rows = clamp(Math.floor((y1 - y0) / (0.6 * u)), 1, 2);
      return { id, x0, x1, y0, y1, area: (x1 - x0) * (y1 - y0 + 0.5 * u), holds: Math.min(most, cols * rows) };
    };
    const yTop = hz + 0.32 * u, yBot = h - Math.max(8, h * 0.02);
    env.L = rect('L', 0.8 * u, board.x - m, yTop, yBot, 2);
    env.R = rect('R', board.x + board.s + m, w - 0.8 * u, yTop, yBot, 2);
    env.B = rect('B', 0.8 * u, w - 0.8 * u, bb + m, yBot, 3);
    const regs = [env.L, env.R, env.B].filter(Boolean);
    env.max = clamp(regs.reduce((s, r) => s + r.holds, 0), 1, 5);
    if (first) {
      // two to begin with, one on each side where there are two sides
      const n = Math.min(env.max, 2);
      for (let i = 0; i < n; i++) { const p = spot(null, regs[i % regs.length]); if (p) foxes.push(make(p, false)); }
    } else {
      // the screen changed: everyone is simply there, in the same part of the clearing as before
      for (const f of foxes) {
        const r = env[f.home.reg];
        const p = r ? { ...f.home, x: lerp(r.x0, r.x1, f.home.tx), y: lerp(r.y0, r.y1, f.home.ty) } : spot(f) || f.home;
        f.home = p; f.x = p.x; f.y = p.y; f.state = 'rest'; f.path = []; f.walk = 0; f.leaving = false; f.away = false;
        f.target = POSES[f.rest]; f.pose = copyPose(f.target);
      }
    }
  }

  // one more fox comes to the clearing, up to what the screen has room for
  function invite() {
    if (!env || foxes.length >= env.max) return false;
    const p = spot(null);
    if (!p) return false;
    foxes.push(make(p, true));
    return true;
  }

  // something happened on the board: the ones awake look up, the sleepers flick an ear
  function cheer(strength = 1) {
    for (const f of foxes) {
      if (f.state !== 'rest') continue;
      if (f.rest === 'sleep') { f.earTw = 0.5; if (strength > 1 && rand() < 0.5) { f.rest = 'lie'; f.target = POSES.lie; f.timer = Math.max(f.timer, 8); } } else { f.perk = 1; f.wag = 1; }
    }
  }

  function update(dt, t) {
    if (!env) return;
    walkIn -= dt;
    for (const f of foxes) {
      blendPose(f.pose, f.target, 1 - Math.exp(-dt * (f.state === 'rest' ? 3.2 : 5)));
      f.perk = Math.max(0, f.perk - dt * 0.5); f.wag = Math.max(0, f.wag - dt * 0.45);
      f.earTw *= Math.exp(-dt * 7);
      if ((f.earIn -= dt) < 0) { f.earIn = 3 + rand() * 9; f.earTw = 0.45; }
      if (f.blink > 0) f.blink -= dt; else if ((f.blinkIn -= dt) < 0) { f.blinkIn = 2 + rand() * 5; f.blink = 0.13; }
      f.tilt = lerp(f.tilt, f.state === 'rest' && f.rest !== 'sleep' ? Math.sin(t * 0.4 + f.seed) * 0.09 + f.perk * 0.12 : 0, 1 - Math.exp(-dt * 3));
      f.nod = f.state === 'rest' && f.rest === 'sit' ? Math.sin(t * 0.6 + f.seed) * 0.006 : 0;

      // sleepers breathe out a slow z now and then
      if (f.state === 'rest' && f.rest === 'sleep' && f.pose.eye < 0.2) {
        if ((f.zIn -= dt) < 0) { f.zIn = 2.6 + rand() * 1.5; f.zs.push({ a: 0, dx: (rand() - 0.5) * 0.1 }); }
      }
      for (const z of f.zs) z.a += dt / 3.2;
      if (f.zs.length && f.zs[0].a >= 1) f.zs.shift();

      if (f.away) { if ((f.timer -= dt) < 0) { f.home = spot(f) || f.home; enter(f); } continue; }
      if (f.state === 'rest') {
        f.walk = Math.max(0, f.walk - dt * 3);
        f.timer -= dt;
        if (f.timer < 0) {
          const busy = foxes.some((o) => o.state !== 'rest' && !o.away);
          if (!busy && walkIn < 0 && rand() < 0.6) { walkIn = 14 + rand() * 22; wander(f); } else {
            // shift in place: wake, doze off, sit up
            const next = pick(f.rest === 'sleep' ? ['lie', 'sleep'] : f.rest === 'lie' ? ['sleep', 'sit', 'sleep'] : ['lie', 'lie', 'sleep']);
            f.rest = next; f.target = POSES[next]; f.timer = 14 + rand() * 30;
          }
        }
      } else if (f.state === 'rise') {
        if ((f.wait -= dt) < 0) { f.state = 'walk'; const to = f.path[0]; if (to) f.dir = to.x >= f.x ? 1 : -1; }
      } else if (f.state === 'walk') {
        f.walk = Math.min(1, f.walk + dt * 3);
        const to = f.path[0];
        if (!to) { arrive(f); continue; }
        const s = scaleAt(f.y), dx = to.x - f.x, dy = to.y - f.y, d = Math.hypot(dx, dy), step = s * 0.5 * dt * f.walk;
        if (Math.abs(dx) > 2) f.dir = dx > 0 ? 1 : -1;
        if (d <= step) { f.x = to.x; f.y = to.y; f.path.shift(); } else { f.x += (dx / d) * step; f.y += (dy / d) * step; }
        f.phase += (step / s) * (TAU / 0.46);
      } else if (f.state === 'settle') {
        f.walk = Math.max(0, f.walk - dt * 3);
        if ((f.wait -= dt) < 0) { f.state = 'rest'; f.target = POSES[f.rest]; f.timer = 18 + rand() * 40; }
      }
    }
  }

  function arrive(f) {
    if (f.leaving) { f.leaving = false; f.away = true; f.timer = 8 + rand() * 14; f.state = 'rest'; return; }
    f.state = 'settle'; f.wait = 0.5; f.rest = pick(['sit', 'lie', 'lie', 'sleep']);
    // settle facing the board
    const mid = env.board.x + env.board.s / 2;
    if (Math.abs(f.x - mid) > env.u * 0.5) f.dir = f.x < mid ? 1 : -1;
  }

  // behind = true draws the foxes that stand further back than the board's foot
  function draw(g, t, behind) {
    if (!env) return;
    const line = env.board.y + env.board.s + env.u * 0.5;
    const list = foxes.filter((f) => !f.away && (f.y < line) === behind).sort((a, b) => a.y - b.y);
    for (const f of list) {
      const s = scaleAt(f.y);
      if (f.x < -s * 1.6 || f.x > env.w + s * 1.6) continue;
      // soft shadow on the moss
      g.save(); g.translate(f.x, f.y);
      const sh = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.62);
      sh.addColorStop(0, 'rgba(2,6,12,.5)'); sh.addColorStop(1, 'rgba(2,6,12,0)');
      g.scale(1, 0.2); g.fillStyle = sh; g.beginPath(); g.arc(0, 0, s * 0.62, 0, TAU); g.fill();
      g.restore();
      g.save(); g.translate(f.x, f.y); g.scale(s * f.dir, -s);
      drawFox(g, f, t);
      g.restore();
      if (f.zs.length) {
        g.save(); g.fillStyle = '#dfe9f5'; g.textAlign = 'center';
        for (const z of f.zs) {
          const e = ease(z.a);
          g.globalAlpha = Math.sin(Math.PI * z.a) * 0.55;
          g.font = `700 ${s * (0.11 + 0.08 * e)}px Caveat, cursive`;
          g.fillText('z', f.x + f.dir * s * (0.42 + z.dx + 0.12 * Math.sin(z.a * 5)), f.y - s * (0.34 + 0.42 * e));
        }
        g.restore();
      }
    }
  }

  return { layout, update, draw, invite, cheer, get count() { return foxes.length; }, get list() { return foxes; }, _poses: POSES };
}
