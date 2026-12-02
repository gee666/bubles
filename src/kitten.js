// The kitten that lives on the grass under the board.
//
// It has a small skeleton: hip, shoulder, a spine that bends between them, four
// legs with a joint each, a head and a tail. Every frame the skeleton is posed
// and drawn as flat shapes onto a small canvas, and a shader turns that into
// watercolour: wobbling edges, pooled pigment at the rim, a broken ink line.
//
// What it does is written as little scripts (generators) made of keyed poses:
// stand up, walk, stalk, wiggle, hop, pat. Left alone it watches the shots and
// goes after the yarn that falls from unravelling orbs. The game takes over for
// the big jump.

import * as THREE from '../vendor/three.module.min.js';
import { mk, hsl } from './paint.js?v=d04f9e26';

const TAU = Math.PI * 2;
const FUR = hsl(22, 42, 46), LEG = hsl(22, 42, 49), FAR = hsl(18, 40, 31), DARK = hsl(17, 44, 29), CREAM = hsl(42, 30, 82), PINK = hsl(8, 38, 62);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const EASE = {
  io: (k) => k * k * (3 - 2 * k), out: (k) => 1 - Math.pow(1 - k, 3), in: (k) => k * k,
  back: (k) => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2),
};

// The canvas covers SPAN x SPAN units of kitten space, feet at y = 0.
const CV = 320, SPAN = 3.2, PX = CV / SPAN, OX = CV / 2, OY = CV * 0.75;

// A pose, for a kitten facing right with its feet at y = 0.
// h hip, s shoulder, arch how far the back humps, o head centre from the
// shoulder, ha head tilt, f1/f2 front feet (near, far), b1/b2 back feet,
// t0 the direction the tail leaves the body, tc how much it curls per piece,
// hr the size of the haunch, ear how far the ears are laid back.
const pose = (hx, hy, sx, sy, arch, ox, oy, ha, f1x, f1y, f2x, f2y, b1x, b1y, b2x, b2y, t0, tc, hr, ear) =>
  ({ hx, hy, sx, sy, arch, ox, oy, ha, f1x, f1y, f2x, f2y, b1x, b1y, b2x, b2y, t0, tc, hr, ear });
const POSES = {
  sit: pose(-0.2, 0.21, 0.13, 0.53, 0.05, 0.1, 0.3, 0, 0.24, 0, 0.15, 0, 0.04, 0, -0.05, 0, 3.3, -0.2, 0.26, 0),
  reach: pose(-0.2, 0.21, 0.12, 0.56, 0.05, 0.07, 0.3, 0.45, 0.38, 0.8, 0.15, 0, 0.04, 0, -0.05, 0, 3.3, -0.2, 0.26, 0.2),
  stand: pose(-0.3, 0.46, 0.3, 0.45, 0.03, 0.2, 0.24, 0, 0.3, 0, 0.3, 0, -0.32, 0, -0.32, 0, 2.6, -0.2, 0.21, 0),
  crouch: pose(-0.28, 0.34, 0.26, 0.2, 0.02, 0.3, 0.12, 0, 0.44, 0, 0.36, 0, -0.24, 0, -0.33, 0, 2.95, -0.03, 0.23, 0.5),
  launch: pose(-0.2, 0.5, 0.34, 0.62, -0.02, 0.24, 0.16, 0.25, 0.62, 0.62, 0.56, 0.52, -0.52, 0.02, -0.46, 0.02, 3.3, 0.02, 0.21, 0.8),
  hop: pose(-0.3, 0.5, 0.3, 0.5, 0.1, 0.26, 0.13, -0.15, 0.56, 0.2, 0.5, 0.26, -0.5, 0.28, -0.44, 0.34, 2.5, -0.1, 0.21, 0.6),
  pounced: pose(-0.26, 0.46, 0.24, 0.24, 0.04, 0.3, 0.11, -0.18, 0.5, 0, 0.42, 0, -0.3, 0, -0.38, 0, 2.0, -0.1, 0.22, 0.2),
  patUp: pose(-0.3, 0.44, 0.26, 0.38, 0.03, 0.25, 0.2, -0.12, 0.46, 0.3, 0.28, 0, -0.3, 0, -0.36, 0, 2.4, -0.18, 0.22, 0),
  patDown: pose(-0.3, 0.44, 0.28, 0.34, 0.03, 0.27, 0.17, -0.2, 0.62, 0.03, 0.28, 0, -0.3, 0, -0.36, 0, 2.5, -0.18, 0.22, 0.1),
  fly: pose(-0.36, 0.44, 0.36, 0.52, -0.03, 0.24, 0.14, 0.1, 0.82, 0.56, 0.78, 0.46, -0.84, 0.32, -0.8, 0.42, 3.05, -0.04, 0.2, 0.9),
  grabA: pose(-0.2, 0.3, 0.16, 0.58, 0.07, 0.1, 0.28, 0.35, 0.44, 0.98, 0.3, 0.6, -0.06, 0.04, -0.32, 0.14, 3.7, -0.22, 0.23, 0.4),
  grabB: pose(-0.22, 0.32, 0.16, 0.56, 0.09, 0.1, 0.27, 0.25, 0.3, 0.6, 0.44, 0.96, -0.3, 0.12, -0.04, 0.02, 3.3, -0.3, 0.23, 0.4),
  fall: pose(-0.28, 0.58, 0.28, 0.58, 0.13, 0.22, 0.14, -0.15, 0.44, 0.12, 0.3, 0.16, -0.44, 0.12, -0.3, 0.16, 1.9, -0.1, 0.21, 0.5),
  land: pose(-0.3, 0.3, 0.28, 0.24, 0.03, 0.27, 0.13, -0.05, 0.38, 0, 0.3, 0, -0.36, 0, -0.3, 0, 2.2, -0.15, 0.24, 0.6),
};

// two-bone leg: where the joint goes for a foot at (tx, ty)
function ik(ax, ay, tx, ty, l1, l2, bend, out) {
  let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy) || 1e-4;
  const m = l1 + l2 - 0.004;
  if (d > m) { dx *= m / d; dy *= m / d; d = m; }
  const a = Math.atan2(dy, dx), c = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  out[0] = ax + Math.cos(a + bend * c) * l1; out[1] = ay + Math.sin(a + bend * c) * l1; out[2] = ax + dx; out[3] = ay + dy;
}
// A foot through one stride. It is on the ground for the first `duty` of the
// cycle, moving back exactly as fast as the body moves forward, then lifted and
// swung to the front again.
function stride(p, duty, out) {
  p -= Math.floor(p);
  if (p < duty) { out[0] = 0.5 - p / duty; out[1] = 0; } else { const q = (p - duty) / (1 - duty), e = q * q * (3 - 2 * q); out[0] = -0.5 + e; out[1] = Math.sin(q * Math.PI); }
}
// walk: one foot at a time. bound: back pair, then front pair, with air between.
const GAITS = {
  1: { len: 0.34, duty: 0.65, lift: 0.07, b1: 0, f1: 0.25, b2: 0.5, f2: 0.75 },
  2: { len: 0.5, duty: 0.4, lift: 0.15, b1: 0, b2: 0.1, f1: 0.5, f2: 0.6 },
};

const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const FS = /* glsl */ `
precision highp float;
uniform sampler2D map; uniform vec3 uTint; uniform float uTime;
varying vec2 vUv;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){
  // the edge is redrawn a few times a second, like the orbs
  float boil=floor(uTime*6.);
  vec2 wob=(vec2(noise(vUv*22.+boil*3.1),noise(vUv*22.+9.+boil*1.7))-.5)*.007;
  vec4 t=texture2D(map,vUv+wob);
  float a=smoothstep(.4,.56,t.a+(noise(vUv*110.+boil)-.5)*.16);
  vec3 c=t.rgb/max(mix(1.,t.a,.8),.05);
  // uneven wash and paper grain
  float wash=noise(vUv*9.+3.)*.6+noise(vUv*21.)*.4;
  c*=(.86+.26*wash)*(.94+.12*noise(vUv*170.));
  // pigment pools at the rim, and a broken ink line runs round it
  float rim=1.-smoothstep(.5,.92,t.a);
  c*=1.-.3*rim;
  c=mix(c,vec3(.13,.09,.08),rim*smoothstep(.3,.5,noise(vUv*12.+boil*.7+4.))*.75);
  // dusk: a little darker overall, and darker still down in the grass
  c*=.74+.2*smoothstep(.25,.5,vUv.y);
  gl_FragColor=vec4(c*uTint,a);
}
`;

export function makeKitten({ scene, GEO, uTime, groundY, homeX, minX, maxX, keepOff, yarn, sound }) {
  const S = 1.25;
  const cv = mk(CV, CV), c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
  const root = new THREE.Group(), sheet = new THREE.Mesh(GEO.center, new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: tex }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTime },
  }));
  sheet.scale.set(SPAN, SPAN, 1); sheet.renderOrder = 398; root.add(sheet); scene.add(root);

  const K = {
    x: homeX, y: groundY, dir: 1, rot: 0, air: false, squash: 1, lift: 0, flat: 1,
    script: false, armed: false, ready: false, wig: 0, gait: 0, gw: 0, ph: 0,
    look: 0, lookV: 0, gaze: 0, gazeT: 0, blink: 2, shut: 0, earT: 3, ear: 0, flickT: 2, flick: 0,
  };

  // ---- keyed poses
  const cur = { ...POSES.sit }, q = { ...cur };
  let from = { ...cur }, to = POSES.sit, at = 1, dur = 1, ez = EASE.io, queue = [];
  function next() { const [p, d, e] = queue.shift(); from = { ...cur }; to = POSES[p]; dur = Math.max(d, 1e-3); at = 0; ez = EASE[e || 'io']; }
  // play a list of [pose, seconds, ease]
  function play(list) { queue = list.slice(); next(); }
  function animate(dt) {
    if (at >= dur && queue.length) next();
    if (at < dur) { at = Math.min(dur, at + dt); const k = ez(at / dur); for (const key in cur) cur[key] = from[key] + (to[key] - from[key]) * k; }
  }

  // ---- what it does
  const env = { look: null, shot: false }, aim = [0, 0];
  let watch = null;
  function* wait(s) { let t = 0; while (t < s) t += yield; }
  // turning round: the flat figure swings edge-on and back
  function* turn(d) {
    if (d === K.dir) return;
    let t = 0;
    while (t < 0.18) { t += yield; if (t >= 0.09) K.dir = d; K.flat = Math.max(0.06, Math.abs(Math.cos(Math.PI * Math.min(1, t / 0.18)))); }
    K.flat = 1;
  }
  // It may walk past the nest but never stops in front of it, where it would hide the next shot.
  function spot(x) {
    x = clamp(x, minX + 0.9, maxX - 0.9);
    return x > keepOff[0] && x < keepOff[1] ? (x - keepOff[0] < keepOff[1] - x ? keepOff[0] : keepOff[1]) : x;
  }
  function* move(tx, fast) {
    tx = spot(tx);
    if (Math.abs(tx - K.x) < 0.2) return;
    const d = tx > K.x ? 1 : -1, g = GAITS[fast ? 2 : 1], top = fast ? 5 : 1.6;
    yield* turn(d);
    play([['stand', 0.24, 'io']]); yield* wait(0.2);
    K.gait = fast ? 2 : 1; K.ph = 0;
    let v = 0;
    for (;;) {
      const dt = yield, rem = (tx - K.x) * d;
      if (rem <= 0.02) break;
      v += (Math.min(top, 0.5 + rem * 4) - v) * Math.min(1, dt * 6);
      const st = Math.min(rem, v * dt);
      K.x += d * st; K.ph += st / (S * g.len / g.duty); K.gw = Math.min(1, K.gw + dt * 5);
    }
    while (K.gw > 0) K.gw = Math.max(0, K.gw - (yield) * 5);
    K.gait = 0;
  }
  function* playWith(th) {
    let d = th.landX > K.x ? 1 : -1;
    yield* move(th.landX - d * 1.45, true);
    d = th.landX > K.x ? 1 : -1;
    yield* turn(d);
    // sit and watch it come down, with a paw up when it gets close
    play([['sit', 0.32, 'back']]);
    watch = th;
    let t = 0, reached = false;
    while (th.on && !th.down && t < 5) {
      t += yield;
      if (!reached && yarn.falling(aim) && Math.abs(aim[0] - K.x) < 1.6 && aim[1] < groundY + 2.6) { reached = true; play([['reach', 0.22, 'out'], ['sit', 0.5, 'io']]); }
    }
    watch = null;
    if (!th.on) return;
    yield* wait(0.25 + Math.random() * 0.4);
    // stalk, wiggle, hop on it
    play([['crouch', 0.3, 'io']]); yield* wait(0.34);
    K.wig = 1; yield* wait(0.45 + Math.random() * 0.5); K.wig = 0;
    const x0 = K.x, x1 = clamp(th.landX - d * 0.45, minX + 0.8, maxX - 0.8), T = 0.32;
    play([['launch', 0.07, 'out'], ['hop', 0.15, 'io'], ['pounced', 0.1, 'in']]);
    for (let s = 0; s < T;) { s += yield; const k = Math.min(1, s / T); K.x = lerp(x0, x1, k); K.lift = 1.7 * k * (1 - k); }
    K.lift = 0; K.squash = 0.82;
    if (yarn.kick(K.x + d * 0.55, groundY + 0.15, 1.05, d * (0.4 + Math.random()), 2.6)) sound.pat();
    yield* wait(0.4 + Math.random() * 0.4);
    // a few pats, watching what the thread does in between
    for (let i = 1 + ((Math.random() * 3) | 0); i > 0 && th.on; i--) {
      play([['patUp', 0.16, 'out'], ['patDown', 0.07, 'in'], ['patUp', 0.2, 'out'], ['pounced', 0.25, 'io']]);
      yield* wait(0.23);
      if (yarn.kick(K.x + d * 0.75, groundY + 0.12, 0.95, d * (Math.random() < 0.3 ? -1 : 1) * (0.5 + Math.random() * 1.2), 1.8 + Math.random() * 1.4)) sound.pat();
      yield* wait(0.5 + Math.random() * 0.6);
    }
    th.played = true;
    play([['sit', 0.42, 'back']]); yield* wait(0.9 + Math.random());
  }
  function* home() { yield* move(homeX, false); yield* turn(1); play([['sit', 0.42, 'back']]); yield* wait(0.4); }
  function* live() {
    play([['sit', 0.4, 'back']]);
    let t = 0, away = 0;
    for (;;) {
      t += yield;
      if (K.armed) {
        play([['crouch', 0.26, 'io']]); K.wig = 1;
        while (K.armed) { yield; if (env.look && Math.abs(env.look[0] - K.x) > 0.6) yield* turn(env.look[0] > K.x ? 1 : -1); }
        K.wig = 0; play([['sit', 0.36, 'back']]);
        continue;
      }
      if (t < 0.35) continue;
      t = 0;
      const far = Math.abs(K.x - homeX) > 0.3;
      if (K.ready) { if (far) yield* home(); continue; }
      const th = yarn.prey(K.x);
      if (th) { yield* playWith(th); away = 0; continue; }
      if (far && (away += 0.35) > 3.5) { yield* home(); away = 0; continue; }
      if (env.look && (env.look[0] - K.x) * K.dir < -1.8 && Math.random() < 0.4) yield* turn(-K.dir);
    }
  }
  let co = live(), wasArmed = false;
  function reset() { K.wig = 0; K.lift = 0; K.flat = 1; K.gw = 0; K.gait = 0; watch = null; }
  // the game takes the kitten over for the big jump, and gives it back
  K.take = () => { K.script = true; reset(); };
  K.release = () => { K.script = false; reset(); K.air = false; K.rot = 0; K.y = groundY; co = live(); };
  K.play = play;
  // a little start, for when it is clicked with nothing to do
  K.nudge = () => { K.squash = 0.82; K.shut = 0.3; K.ear = 1; };
  K.centre = () => [K.x, K.y + (K.air ? 0 : 0.55)];

  // ---- tail: a chain that trails behind what the hip does
  const TN = 9, SEG = 0.085, tp = [], tq = [];
  for (let i = 0; i <= TN; i++) { tp.push([-0.4 - i * SEG, 0.1]); tq.push([-0.4 - i * SEG, 0.1]); }
  let lastX = K.x, lastY = K.y;
  function tail(dt, t, bx, by) {
    let mx = ((K.x - lastX) * K.dir) / S, my = (K.y + K.lift - lastY) / S;
    lastX = K.x; lastY = K.y + K.lift;
    if (Math.abs(mx) + Math.abs(my) > 0.4) mx = my = 0;
    K.flickT -= dt;
    if (K.flickT < 0) { K.flickT = 1.5 + Math.random() * 4.5; K.flick = 1; }
    K.flick = Math.max(0, K.flick - dt * 1.4);
    const busy = K.wig || K.ready ? 0.6 : 0, f = Math.max(K.flick, busy), stiff = Math.min(1, dt * 60);
    let an = q.t0, rx = bx, ry = by;
    tp[0][0] = bx; tp[0][1] = by;
    for (let i = 1; i <= TN; i++) {
      an += q.tc + 0.03 * Math.sin(t * 0.9 - i * 0.5) + (i > 4 ? f * 0.2 * Math.sin(t * 13 - i * 0.9) : 0);
      rx += Math.cos(an) * SEG; ry += Math.sin(an) * SEG;
      const p = tp[i], o = tq[i], vx = (p[0] - o[0]) * 0.8, vy = (p[1] - o[1]) * 0.8;
      o[0] = p[0] - mx; o[1] = p[1] - my;
      p[0] += vx - mx; p[1] += vy - my;
      const k = (0.55 - i * 0.04) * stiff;
      p[0] += (rx - p[0]) * k; p[1] += (ry - p[1]) * k;
      const a = tp[i - 1], dx = p[0] - a[0], dy = p[1] - a[1], l = Math.hypot(dx, dy) || 1e-4;
      p[0] = a[0] + (dx / l) * SEG; p[1] = a[1] + (dy / l) * SEG;
      if (!K.air && p[1] < 0.035 - K.lift / S) p[1] = 0.035 - K.lift / S;
    }
  }

  // ---- drawing
  const j = [0, 0, 0, 0], st = [0, 0];
  function leg(ax, ay, tx, ty, l1, l2, bend, w1, w2, col, paw) {
    ik(ax, ay, tx, ty, l1, l2, bend, j);
    c.strokeStyle = col;
    c.lineWidth = w1; c.beginPath(); c.moveTo(ax, ay); c.lineTo(j[0], j[1]); c.stroke();
    c.lineWidth = w2; c.beginPath(); c.moveTo(j[0], j[1]); c.lineTo(j[2], j[3]); c.stroke();
    c.fillStyle = paw; c.beginPath(); c.ellipse(j[2] + 0.03, j[3] + 0.035, 0.078, 0.054, 0, 0, TAU); c.fill();
  }
  const tri = (ax, ay, bx, by, cx, cy) => { c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineTo(cx, cy); c.fill(); };
  const spine = Array.from({ length: 9 }, () => [0, 0]);
  function draw(dt, t) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, CV, CV);
    c.setTransform(PX, 0, 0, -PX, OX, OY); c.lineCap = c.lineJoin = 'round';
    const { hx, hy, sx, sy } = q, bl = Math.hypot(sx - hx, sy - hy) || 1, ux = (sx - hx) / bl, uy = (sy - hy) / bl;
    const kx = (hx + sx) / 2 - uy * q.arch * 2, ky = (hy + sy) / 2 + ux * q.arch * 2;
    for (let i = 0; i <= 8; i++) { const e = i / 8, u = 1 - e; spine[i][0] = u * u * hx + 2 * u * e * kx + e * e * sx; spine[i][1] = u * u * hy + 2 * u * e * ky + e * e * sy; }
    const headX = sx + q.ox, headY = sy + q.oy;
    tail(dt, t, hx - ux * 0.15, hy - uy * 0.15 + 0.02);

    // far legs, in shadow
    leg(hx + 0.03, hy - 0.02, q.b2x, q.b2y, 0.23, 0.25, 1, 0.17, 0.1, FAR, FAR);
    leg(sx + 0.02, sy - 0.04, q.f2x, q.f2y, 0.23, 0.23, -1, 0.13, 0.095, FAR, FAR);
    // tail, ringed
    for (let i = 0; i < TN; i++) {
      c.strokeStyle = i === 3 || i === 6 || i === 8 ? DARK : FUR; c.lineWidth = 0.105 - i * 0.005;
      c.beginPath(); c.moveTo(tp[i][0], tp[i][1]); c.lineTo(tp[i + 1][0], tp[i + 1][1]); c.stroke();
    }
    // haunch, back, chest, neck
    c.fillStyle = c.strokeStyle = FUR;
    c.beginPath(); c.ellipse(hx, hy, q.hr, q.hr * 0.95, 0, 0, TAU); c.fill();
    c.lineWidth = 0.33; c.beginPath(); c.moveTo(hx, hy); for (let i = 1; i <= 8; i++) c.lineTo(spine[i][0], spine[i][1]); c.stroke();
    c.beginPath(); c.ellipse(sx, sy, 0.185, 0.2, 0, 0, TAU); c.fill();
    c.lineWidth = 0.24; c.beginPath(); c.moveTo(sx, sy + 0.03); c.lineTo(headX - 0.03, headY - 0.06); c.stroke();
    // white bib, tabby stripes that ride on the spine
    c.fillStyle = CREAM; c.beginPath(); c.ellipse(sx + 0.07, sy - 0.02, 0.085, 0.13, Math.atan2(uy, ux) - 1.2, 0, TAU); c.fill();
    c.strokeStyle = DARK; c.lineWidth = 0.045;
    for (let i = 1; i < 8; i += 1.5) {
      const a = spine[Math.floor(i)], b = spine[Math.floor(i) + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      c.beginPath(); c.moveTo(a[0] + nx * 0.15, a[1] + ny * 0.15); c.lineTo(a[0] + nx * 0.02 + dx * 0.4, a[1] + ny * 0.02 + dy * 0.4); c.stroke();
    }
    // near legs
    leg(hx - 0.02, hy - 0.03, q.b1x, q.b1y, 0.23, 0.25, 1, 0.19, 0.105, LEG, CREAM);
    leg(sx - 0.02, sy - 0.05, q.f1x, q.f1y, 0.23, 0.23, -1, 0.14, 0.1, LEG, CREAM);

    // head, three-quarter view
    c.save(); c.translate(headX, headY); c.rotate(q.ha + K.look); c.scale(0.25, 0.25);
    const eb = q.ear * 0.5 + K.ear * 0.35;
    c.fillStyle = FUR;
    c.save(); c.translate(0.5, 0.6); c.rotate(-eb); tri(-0.3, 0.1, 0.12, 0.82, 0.36, -0.1); c.restore();
    c.save(); c.translate(-0.35, 0.66); c.rotate(eb);
    tri(-0.37, -0.16, -0.15, 0.82, 0.37, 0.18); c.fillStyle = PINK; tri(-0.2, 0.04, -0.11, 0.56, 0.18, 0.2); c.restore();
    c.fillStyle = FUR; c.beginPath(); c.ellipse(0, 0, 1.04, 0.92, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(0.6, -0.34, 0.5, 0.4, 0, 0, TAU); c.fill();
    c.strokeStyle = DARK; c.lineWidth = 0.12;
    c.beginPath();
    for (const x of [-0.28, -0.02, 0.24]) { c.moveTo(x, 0.84); c.lineTo(x + 0.06, 0.56); }
    c.moveTo(-0.98, 0.02); c.lineTo(-0.66, 0); c.moveTo(-0.9, -0.3); c.lineTo(-0.6, -0.26); c.stroke();
    c.fillStyle = CREAM; c.beginPath(); c.ellipse(0.62, -0.38, 0.4, 0.3, 0, 0, TAU); c.fill();
    if (K.shut > 0) {
      c.strokeStyle = 'rgb(30,20,17)'; c.lineWidth = 0.08;
      c.beginPath(); c.moveTo(0.02, 0.06); c.quadraticCurveTo(0.2, -0.06, 0.4, 0.06); c.moveTo(0.68, 0.08); c.quadraticCurveTo(0.8, -0.02, 0.92, 0.08); c.stroke();
    } else {
      for (const [ex, ew] of [[0.2, 0.2], [0.8, 0.125]]) {
        c.fillStyle = hsl(44, 78, 62); c.beginPath(); c.ellipse(ex, 0.08, ew, 0.25, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgb(22,16,15)'; c.beginPath(); c.ellipse(ex + 0.02, 0.07, ew * 0.66, 0.2, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,252,240,.95)'; c.beginPath(); c.arc(ex - ew * 0.25, 0.16, ew * 0.32, 0, TAU); c.fill();
      }
    }
    c.fillStyle = PINK; tri(0.84, -0.2, 1.02, -0.2, 0.94, -0.32);
    c.strokeStyle = 'rgb(30,20,17)'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(0.94, -0.32); c.lineTo(0.92, -0.42); c.quadraticCurveTo(0.8, -0.52, 0.7, -0.44); c.stroke();
    c.restore();
    tex.needsUpdate = true;
  }

  function update(dt, t, e) {
    env.look = e.look; env.shot = e.shot;
    K.squash += (1 - K.squash) * (1 - Math.exp(-dt * 9));
    // a click on the kitten cuts short whatever it was doing
    if (K.armed && !wasArmed && !K.script) { reset(); co = live(); }
    wasArmed = K.armed;
    if (!K.script) { K.y = groundY; K.rot = 0; K.air = false; co.next(dt); }
    animate(dt);
    Object.assign(q, cur);

    // The head turns in quick moves and then holds, the way a cat tracks things.
    let lx = env.look ? env.look[0] : K.x + K.dir * 2, ly = env.look ? env.look[1] : groundY + 1;
    if ((watch || !env.shot) && yarn.falling(aim)) { lx = aim[0]; ly = aim[1]; }
    const want = K.script ? 0 : clamp(Math.atan2(ly - (groundY + 0.9), Math.max(0.6, Math.abs(lx - K.x))) * 0.55, -0.2, 0.6);
    K.gazeT -= dt;
    if (K.gazeT < 0 || Math.abs(want - K.gaze) > 0.3) { K.gaze = want; K.gazeT = 0.25 + Math.random() * 0.7; }
    K.lookV += ((K.gaze - K.look) * 140 - K.lookV * 22) * dt; K.look += K.lookV * dt;

    q.sy += 0.008 * Math.sin(t * 2); q.oy += 0.004 * Math.sin(t * 2 - 0.6);
    if (K.gw > 0 && K.gait) {
      const g = GAITS[K.gait], a = g.len * K.gw, l = g.lift * K.gw;
      stride(K.ph + g.f1, g.duty, st); q.f1x += st[0] * a; q.f1y += st[1] * l;
      stride(K.ph + g.f2, g.duty, st); q.f2x += st[0] * a; q.f2y += st[1] * l;
      stride(K.ph + g.b1, g.duty, st); q.b1x += st[0] * a; q.b1y += st[1] * l;
      stride(K.ph + g.b2, g.duty, st); q.b2x += st[0] * a; q.b2y += st[1] * l;
      if (K.gait === 1) {
        const bob = Math.sin(K.ph * 2 * TAU) * 0.012 * K.gw; q.hy += bob; q.sy -= bob; q.oy += bob * 0.7; q.ha += Math.sin(K.ph * 2 * TAU + 1) * 0.03 * K.gw;
      } else {
        // bounding: the back gathers as the hind feet come under and stretches as they push off
        const p = K.ph * TAU, pitch = Math.sin(p - 0.9) * 0.07 * K.gw, hopY = (0.5 - 0.5 * Math.cos(p * 2)) * 0.07 * K.gw;
        q.arch += Math.cos(p - 5.6) * 0.06 * K.gw; q.sy += pitch + hopY; q.hy += hopY - pitch * 0.7; q.oy -= pitch * 0.5; q.ear += 0.6 * K.gw;
      }
    }
    if (K.wig) { const s = Math.sin(t * 15) * K.wig; q.hx += s * 0.022; q.hy += Math.abs(s) * 0.012; q.b1x += s * 0.012; q.b2x -= s * 0.012; }
    K.blink -= dt; K.shut -= dt; K.earT -= dt; K.ear = Math.max(0, K.ear - dt * 7);
    if (K.blink < 0) { K.blink = 2 + Math.random() * 4; K.shut = 0.13; }
    if (K.earT < 0) { K.earT = 1.5 + Math.random() * 5; K.ear = 1; }
    draw(dt, t);
    sheet.position.set(0, (0.75 - 0.5) * SPAN - (K.air ? 0.5 / S : 0), 0);
    root.position.set(K.x, K.y + K.lift, 0.3); root.rotation.z = K.rot;
    root.scale.set(K.dir * S * K.flat * (1 + (1 - K.squash) * 0.5), S * K.squash, 1);
  }

  K.update = update; K.root = root; K.sheet = sheet; K.canvas = cv;
  return K;
}
