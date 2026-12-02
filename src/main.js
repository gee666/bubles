import * as THREE from '../vendor/three.module.min.js';
import { Painter, mk, PALETTE, paintClump, paintVine, paintBark, paintFloor, paintGrass, paintCradle, paintDash, paintSplat, paintGlow } from './paint.js?v=d04f9e26';
import { SKY_VS, SKY_FS, FLAT_VS, FLAT_FS, ORB_VS, ORB_FS, KNIT } from './shaders.js?v=d04f9e26';
import { makeYarn } from './yarn.js?v=d04f9e26';
import { makeKitten } from './kitten.js?v=d04f9e26';
import { WORLDS } from './worlds.js?v=d04f9e26';
import { Sound } from './audio.js?v=d04f9e26';

THREE.ColorManagement.enabled = false;

// ------------------------------------------------------------- constants
const TAU = Math.PI * 2;
// On an upright phone the classic 17-wide board would be a thin band across a
// tall screen. There the board is 11 wide with bigger orbs, and as many rows
// deep as the screen has room for.
const isPortrait = () => innerHeight > innerWidth * 1.15;
const PORTRAIT = isPortrait();
const COLS = PORTRAIT ? 11 : 17, R = 0.5, RH = Math.sqrt(3) / 2, W = COLS + 0.5;
const NEED_W = W + 2.1;
const LOSE = PORTRAIT ? Math.max(14, Math.min(19, Math.floor(((NEED_W * innerHeight) / innerWidth - 6.65 - R) / RH))) : 14;
const START_ROWS = PORTRAIT ? 10 : 9, SPEED = 26;
// How close a flying orb may pass to a hanging one before it sticks, in orb
// diameters. Well under 1, as in the original, so a shot can squeeze through a
// gap that looks too tight for it.
const HIT = 0.68;
const HH = 8.6, HW = 12.9;
const LAUNCH = { x: W / 2, y: -(R + LOSE * RH + 1.15) };
const GROUND = LAUNCH.y - 1.3;
const NEED_H = 2.6 - (LAUNCH.y - 2.9);
// CX, CY: middle of the board area, where the camera looks. SY: the height the
// scenery is built around, tied to the floor so trees stand on it on any screen.
const CX = W / 2, CY = (2.6 + LAUNCH.y - 2.9) / 2, SY = GROUND + 7.82;
const FORM = Math.min(1, (W / 17.5) * 1.15);

// Where the camera rests in each world. The rules never change, the seat does.
const VIEWS = [
  { yaw: 0, pitch: 0, roll: 0, fov: 26, dolly: 1 },
  { yaw: 0.04, pitch: -0.09, roll: 0, fov: 33, dolly: 1.03 },
  { yaw: -0.05, pitch: 0.1, roll: 0, fov: 30, dolly: 1.03 },
  { yaw: 0.1, pitch: -0.03, roll: 0, fov: 36, dolly: 1.04 },
  { yaw: -0.09, pitch: 0.04, roll: 0.015, fov: 28, dolly: 1.04 },
];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const backOut = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------- renderer
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setClearColor(0x0d0e14);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 600);
let aspect = 1, DREF = 60, kx = 1;
const viewShift = 0;

const maskCv = mk(256, 256), maskCtx = maskCv.getContext('2d');
maskCtx.fillStyle = '#000'; maskCtx.fillRect(0, 0, 256, 256);
const maskTex = new THREE.CanvasTexture(maskCv);
const U = {
  uTime: { value: 0 }, uMask: { value: maskTex }, uRes: { value: new THREE.Vector2(1, 1) }, uReveal: { value: 0 },
};

function fitDist(fov) {
  const t = Math.tan((fov * Math.PI) / 360);
  return Math.max(NEED_H / 2 / t, NEED_W / 2 / (t * aspect));
}

const glowTex = new THREE.CanvasTexture(paintGlow(64));
const splatTex = [1, 2, 3, 4].map((s) => new THREE.CanvasTexture(paintSplat(s)));

function geo(dx, dy, sx = 12, sy = 6) { const g = new THREE.PlaneGeometry(1, 1, sx, sy); g.translate(dx, dy, 0); return g; }
const tiledGeos = {};
function tiledGeo(anchor, tiles) {
  const key = anchor + tiles;
  if (!tiledGeos[key]) {
    const g = new THREE.PlaneGeometry(1, 1, 40, 6); g.translate(0, anchor === 'top' ? -0.5 : anchor === 'center' ? 0 : 0.5, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) - 0.5) * tiles + 0.5);
    tiledGeos[key] = g;
  }
  return tiledGeos[key];
}
const GEO = { bottom: geo(0, 0.5), top: geo(0, -0.5), center: geo(0, 0), left: geo(0.5, 0), right: geo(-0.5, 0) };

function flatMat(tex, o = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: FLAT_VS, fragmentShader: FLAT_FS, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      map: { value: tex }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uOpacity: { value: 1 }, uPaint: { value: o.paint === undefined ? 1 : o.paint },
      uSway: { value: o.sway || 0 }, uSpeed: { value: o.speed || 1 }, uPhase: { value: Math.random() * 6 }, uFlip: { value: o.flip || 0 },
      uTime: U.uTime, uMask: U.uMask, uRes: U.uRes, uReveal: U.uReveal,
    },
  });
}

// ------------------------------------------------------------------ sky
const skyU = {
  cTop: { value: new THREE.Vector3() }, cMid: { value: new THREE.Vector3() }, cHor: { value: new THREE.Vector3() }, cLow: { value: new THREE.Vector3() }, cGlow: { value: new THREE.Vector3() },
  uHor: { value: 0 }, uStars: { value: 0 }, uMoon: { value: 0 }, uMoonR: { value: 0.1 }, uWater: { value: 0 }, uMist: { value: 0 }, uRays: { value: 0 }, uMilky: { value: 0 },
  uCloud: { value: 0 }, uGlowAmt: { value: 0 }, uAurora: { value: 0 }, uAspect: { value: 1 }, uZoom: { value: 1 }, uWarp: { value: 0 },
  uMoonPos: { value: new THREE.Vector2() }, uGlowPos: { value: new THREE.Vector2() }, uPan: { value: new THREE.Vector2() },
  uTime: U.uTime, uMask: U.uMask, uRes: U.uRes, uReveal: U.uReveal,
};
const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: skyU, depthTest: false, depthWrite: false }));
sky.frustumCulled = false; sky.renderOrder = -1000;
scene.add(sky);

function mixSky(a, b, k) {
  const A = a.sky, B = b.sky, v3 = (u, x, y) => u.value.set(lerp(x[0], y[0], k), lerp(x[1], y[1], k), lerp(x[2], y[2], k));
  v3(skyU.cTop, A.top, B.top); v3(skyU.cMid, A.mid, B.mid); v3(skyU.cHor, a.skyHorCol, b.skyHorCol); v3(skyU.cLow, A.low, B.low); v3(skyU.cGlow, A.glow, B.glow);
  for (const [u, key] of [['uHor', 'hor'], ['uStars', 'stars'], ['uMoon', 'moon'], ['uMoonR', 'moonR'], ['uWater', 'water'], ['uMist', 'mist'], ['uRays', 'rays'], ['uMilky', 'milky'], ['uCloud', 'cloud'], ['uGlowAmt', 'glowAmt'], ['uAurora', 'aurora']]) {
    skyU[u].value = lerp(A[key], B[key], k);
  }
  skyU.uMoonPos.value.set(lerp(A.moonPos[0], B.moonPos[0], k) * kx, lerp(A.moonPos[1], B.moonPos[1], k));
  skyU.uGlowPos.value.set(lerp(A.glowPos[0], B.glowPos[0], k) * kx, lerp(A.glowPos[1], B.glowPos[1], k));
  for (const key of Object.keys(orbU.style)) orbU.style[key].value = lerp(a.orb[key], b.orb[key], k);
  const tr = lerp(a.tint[0], b.tint[0], k), tg = lerp(a.tint[1], b.tint[1], k), tb = lerp(a.tint[2], b.tint[2], k);
  for (const m of frameTinted) m.material.uniforms.uTint.value.set(tr, tg, tb);
  for (const m of barkMats) m.color.setRGB(tr * 0.85, tg * 0.85, tb * 0.85);
  for (const m of groundMats) m.color.setRGB(lerp(A.low[0], B.low[0], k) * 1.5, lerp(A.low[1], B.low[1], k) * 1.5, lerp(A.low[2], B.low[2], k) * 1.5);
}

// ---------------------------------------------------------------- stage
// A Stage holds one world's scenery: painted layers, lights, little loops.
const ringTex = (() => {
  const cv = mk(128, 128), c = cv.getContext('2d'), P = new Painter(c, 5);
  P.stroke(P.arc(64, 64, 52, 0, TAU, 40), 7, 'rgb(220,230,225)', { alpha: 0.7, dry: 0.6 });
  return new THREE.CanvasTexture(cv);
})();

class Stage {
  constructor() { this.group = new THREE.Group(); this.layers = []; this.anims = []; this.fade = 1; this.group.visible = false; scene.add(this.group); }

  layer(o, paint) {
    const cv = mk(o.cw, o.ch), c = cv.getContext('2d');
    paint(new Painter(c, o.seed || 1), c, o.cw, o.ch);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
    if (o.tiles) tex.wrapS = THREE.MirroredRepeatWrapping;
    const m = new THREE.Mesh(o.tiles ? tiledGeo(o.anchor || 'bottom', o.tiles) : GEO[o.anchor || 'bottom'], flatMat(tex, o));
    m.userData.spec = o;
    if (o.parent) {
      const T = o.parent.userData.spec.tiles || 1;
      o.parent.add(m); m.position.set(o.lx / T, o.ly, 0.01); m.scale.set(o.w / T, o.hh, 1); m.userData.sy = o.hh;
      m.renderOrder = o.parent.renderOrder + 0.1;
    } else {
      this.group.add(m); this.layers.push(m); m.renderOrder = 100 + o.z; this.place(m);
    }
    return m;
  }

  place(m) {
    const o = m.userData.spec, s = (DREF - o.z) / DREF, w = o.w * HW * s, h = (w * o.ch) / o.cw;
    m.scale.set(w * (o.tiles || 1), h, 1); m.userData.sy = h;
    m.position.set(CX + o.x * kx * HW * s, SY + o.y * HH * s + (o.off || 0) * s, o.z);
    m.rotation.x = o.rx || 0;
  }

  glow(o) {
    const mat = new THREE.MeshBasicMaterial({ map: glowTex, color: o.color, transparent: true, opacity: o.alpha === undefined ? 0.6 : o.alpha, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
    const m = new THREE.Mesh(GEO.center, mat);
    if (o.parent) {
      const ps = o.parent.userData.spec, T = ps.tiles || 1;
      o.parent.add(m); m.position.set(o.lx / T, o.ly, 0.02); m.scale.set(o.size / T, (o.size * ps.cw) / ps.ch, 1);
      m.renderOrder = o.parent.renderOrder + 0.2;
    } else {
      m.userData.spec = { ...o, cw: 1, ch: 1, w: o.size };
      this.group.add(m); this.layers.push(m); m.renderOrder = 100 + o.z + 0.2; this.place(m);
    }
    return m;
  }

  loose(tex, z, n, additive, color) {
    const ms = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(GEO.center, new THREE.MeshBasicMaterial({ map: Array.isArray(tex) ? tex[i % tex.length] : tex, color, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
      m.renderOrder = 100 + z + 0.3; this.group.add(m); ms.push(m);
    }
    return ms;
  }

  puffs(o) {
    const ms = this.loose(splatTex, o.z, o.n, false, o.color);
    this.anims.push((t) => {
      const s = (DREF - o.z) / DREF;
      ms.forEach((m, i) => {
        const ph = (t / o.period + i / o.n) % 1, sz = o.size * (0.6 + ph * 2.4) * HW * s;
        m.scale.set(sz, sz, 1);
        m.position.set(CX + (o.x * kx + Math.sin(ph * 5 + i) * o.drift * ph) * HW * s, SY + (o.y + o.rise * ph) * HH * s, o.z);
        m.material.opacity = o.alpha * Math.sin(ph * Math.PI) * this.fade;
      });
    });
  }

  motes(o) {
    const ms = this.loose(glowTex, 0, o.n, true, o.color);
    const ps = ms.map(() => [Math.random(), Math.random(), Math.random(), Math.random() * 6, 0.5 + Math.random()]);
    ms.forEach((m, i) => { m.renderOrder = 100 + lerp(o.z0, o.z1, ps[i][2]) + 0.3; });
    this.anims.push((t) => {
      ms.forEach((m, i) => {
        const p = ps[i], z = lerp(o.z0, o.z1, p[2]), s = (DREF - z) / DREF, tt = t * o.speed * p[4];
        const x = lerp(o.x0, o.x1, p[0]) + Math.sin(tt + p[3]) * 0.12 + Math.sin(tt * 0.37 + p[3] * 2) * 0.1;
        const y = lerp(o.y0, o.y1, p[1]) + Math.cos(tt * 0.8 + p[3]) * 0.08 + Math.sin(tt * 0.23 + p[3]) * 0.06;
        m.position.set(CX + x * kx * HW * s, SY + y * HH * s, z);
        m.scale.setScalar(o.size * (0.8 + 0.4 * p[4]));
        m.material.opacity = o.alpha * Math.max(0, Math.sin(t * (0.6 + p[4]) + p[3] * 3)) * this.fade;
      });
    });
  }

  rings(o) {
    const ms = this.loose(ringTex, o.z, 2, false, 0xffffff);
    this.anims.push((t) => {
      const s = (DREF - o.z) / DREF;
      ms.forEach((m, i) => {
        const ph = (t / o.period + i / 2) % 1, w = o.size * (0.3 + ph) * HW * s;
        m.scale.set(w, w * 0.22, 1);
        m.position.set(CX + o.x * kx * HW * s, SY + o.y * HH * s, o.z);
        m.material.opacity = 0.3 * (1 - ph) * Math.min(1, ph * 6) * this.fade;
      });
    });
  }

  anim(fn) { this.anims.push(fn); }
  update(t, dt) { if (this.group.visible) for (const a of this.anims) a(t, dt); }
  replace() { for (const m of this.layers) this.place(m); }
  setOff(k, dir) {
    // k = 0 in place, 1 = fully struck. Flats fall one after another, nearest first.
    const n = this.layers.length;
    this.layers.forEach((m, i) => {
      const kk = ease(clamp(k * 1.7 - ((n - 1 - i) / n) * 0.7, 0, 1));
      m.userData.spec.off = -34 * kk * kk; m.userData.spec.rx = dir * 1.25 * kk;
      this.place(m);
    });
    this.fade = 1 - clamp(k * 2, 0, 1);
  }
  dispose() {
    scene.remove(this.group);
    this.group.traverse((m) => {
      if (!m.material) return;
      const t = m.material.map || (m.material.uniforms && m.material.uniforms.map.value);
      if (t && t !== glowTex && t !== ringTex && !splatTex.includes(t)) t.dispose();
      m.material.dispose();
    });
  }
}

function makeWorld(i) {
  const def = WORLDS[i], stage = new Stage();
  return { i, def, stage, it: def.build(stage), done: false };
}
function stepWorld(w, budget) {
  const t0 = performance.now();
  while (!w.done && performance.now() - t0 < budget) w.done = w.it.next().done;
  return w.done;
}

// ----------------------------------------------------------------- orbs
const MAXI = 640;
const orbGeo = new THREE.InstancedBufferGeometry();
{
  const b = new THREE.PlaneGeometry(2, 2);
  orbGeo.index = b.index; orbGeo.setAttribute('position', b.attributes.position); orbGeo.setAttribute('uv', b.attributes.uv);
}
const iA = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 4), 4);
const iB = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 4), 4);
const iC = new THREE.InstancedBufferAttribute(new Float32Array(MAXI * 4), 4);
const iD = new THREE.InstancedBufferAttribute(new Float32Array(MAXI), 1);
for (const a of [iA, iB, iC, iD]) a.setUsage(THREE.DynamicDrawUsage);
orbGeo.setAttribute('iA', iA); orbGeo.setAttribute('iB', iB); orbGeo.setAttribute('iC', iC); orbGeo.setAttribute('iD', iD);
// How long an orb takes to come apart.
const UNRAVEL = KNIT.time + 0.03;
const palRGB = PALETTE.map((k) => { const c = new THREE.Color().setHSL(k.h / 360, k.s / 100, k.l / 100); return new THREE.Vector3(c.r, c.g, c.b); });
const orbU = {
  uPal: { value: palRGB }, uTime: U.uTime, uGrey: { value: 0 },
  style: { stem: { value: 0 }, gloss: { value: 0 }, glow: { value: 0 }, fuzz: { value: 0 }, ribs: { value: 0 }, crater: { value: 0 }, clear: { value: 0 } },
};
const orbMesh = new THREE.Mesh(orbGeo, new THREE.ShaderMaterial({
  vertexShader: ORB_VS, fragmentShader: ORB_FS, transparent: true, depthTest: false, depthWrite: false,
  uniforms: {
    uPal: orbU.uPal, uTime: orbU.uTime, uGrey: orbU.uGrey, uStem: orbU.style.stem, uGloss: orbU.style.gloss, uGlow: orbU.style.glow,
    uFuzz: orbU.style.fuzz, uRibs: orbU.style.ribs, uCrater: orbU.style.crater, uClear: orbU.style.clear,
  },
}));
orbMesh.frustumCulled = false; orbMesh.renderOrder = 300;
scene.add(orbMesh);

function newOrb(color) {
  // rot stays 0 while an orb hangs so the knitted rows run level
  return { color, seed: Math.random() * 10, rot: 0, un: 0, wet: 0, dry: 0, scale: 1, alpha: 1, x: 0, y: 0, z: 0, ox: 0, oy: 0, vx: 0, vy: 0, sx: 1, sy: 0, st: 0 };
}

// ---------------------------------------------------------- board frame
const frame = new THREE.Group(); scene.add(frame);
const frameTinted = [];
function frameMesh(cv, anchor, o, tiles = 1) {
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
  let g = GEO[anchor];
  if (tiles > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    g = new THREE.PlaneGeometry(1, 1, 48, 6); g.translate(0, anchor === 'top' ? -0.5 : 0.5, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * tiles);
  }
  const m = new THREE.Mesh(g, flatMat(tex, o));
  frame.add(m);
  return m;
}
// The roof over the board is a real thicket: leaf clumps hung at many depths,
// each turned to face the camera, on two boughs that are proper 3D tubes.
const clumps = [];
{
  const leafTex = [1, 2, 3, 4, 5, 6].map((s) => { const t = new THREE.CanvasTexture(paintClump(s)); t.anisotropy = 4; return t; });
  const vineTex = [1, 2, 3, 4].map((s) => new THREE.CanvasTexture(paintVine(s)));
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 170; i++) {
    const z = rnd(-3.4, 2.6), front = z > 0.35, size = rnd(1.9, 3.4);
    const m = new THREE.Mesh(GEO.center, flatMat(leafTex[i % 6], { sway: 0.07, speed: rnd(0.6, 1.1), flip: 1 }));
    m.position.set(rnd(-10, W + 10), rnd(1.5, 3.4) + (front ? 1.0 : 0) + Math.abs(z) * 0.12, z);
    m.scale.set(size * (Math.random() < 0.5 ? -1 : 1), size, 1);
    m.userData.rot = rnd(-0.6, 0.6); m.renderOrder = front ? 330 + z : 196 + z;
    frame.add(m); clumps.push(m); frameTinted.push(m);
  }
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(GEO.top, flatMat(vineTex[i % 4], { sway: 0.12, speed: rnd(0.7, 1.2), flip: 1 }));
    m.position.set(rnd(-4, W + 4), rnd(1.8, 2.6), rnd(-2.6, -0.4));
    m.scale.set(0.8, 3.2, 1); m.userData.rot = 0; m.renderOrder = 195 + m.position.z;
    frame.add(m); clumps.push(m); frameTinted.push(m);
  }
}
const barkMats = [];
function barkMat(along, rx, ry) {
  const t = new THREE.CanvasTexture(paintBark(along)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  const mat = new THREE.MeshBasicMaterial({ map: t, depthTest: false, depthWrite: false });
  barkMats.push(mat); return mat;
}
for (const [y, z, r, order] of [[2.5, -0.5, 0.22, 199.6], [3.1, -2.3, 0.17, 193.5], [3.5, 1.4, 0.15, 329]]) {
  const pts = [];
  for (let x = -14; x <= W + 14; x += 3) pts.push(new THREE.Vector3(x, y + Math.sin(x * 0.7 + z) * 0.22, z + Math.sin(x * 0.4 + y) * 0.3));
  const bough = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, r, 8), barkMat(true, 14, 1));
  bough.renderOrder = order; frame.add(bough);
}
const grassF = frameMesh(paintGrass(), 'bottom', { sway: 0.22, speed: 1.2 }, 8);
grassF.scale.set(200, 4.7, 1); grassF.position.set(CX, GROUND - 3.3, 2.5); grassF.renderOrder = 400;
const plain = (rgb) => { const cv = mk(4, 4), c = cv.getContext('2d'); c.fillStyle = rgb; c.fillRect(0, 0, 4, 4); return cv; };
const earth = frameMesh(plain('rgb(8,14,13)'), 'top', {}); earth.scale.set(400, 60, 1); earth.position.set(CX, GROUND - 3.25, 2.5); earth.renderOrder = 400;
frameTinted.push(grassF, earth);
for (const x of [-0.26, W + 0.26]) {
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 20.5, 10), barkMat(false, 1, 7));
  p.position.set(x, 2.6 - 10.25, -0.1); p.renderOrder = 201; frame.add(p);
}
// The floor. A flat sheet of dark ground running back from the grass, cut into
// thin strips so each one can be drawn between the scenery layers it sits among.
const groundMats = [];
{
  const ft = new THREE.CanvasTexture(paintFloor()); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.anisotropy = 8;
  for (let z = -18; z < 3; z++) {
    const g = new THREE.PlaneGeometry(400, 1); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setX(i, uv.getX(i) * 110); uv.setY(i, (z + 1 - uv.getY(i)) * 0.28); }
    const mat = new THREE.MeshBasicMaterial({ map: ft, color: 0x080e0d, transparent: true, opacity: clamp((z + 18) / 7, 0, 1), depthTest: false, depthWrite: false });
    const s = new THREE.Mesh(g, mat); s.position.set(CX, GROUND - 2.35, z + 0.5); s.renderOrder = 100 + z + 0.5;
    scene.add(s); groundMats.push(mat);
  }
}
const dash = frameMesh(paintDash(), 'center', { paint: 0 }); dash.scale.set(W, 0.5, 1); dash.position.set(CX, -(R + LOSE * RH) + 0.02, -0.05); dash.renderOrder = 202;
dash.material.uniforms.uOpacity.value = 0.45;
const nest = frameMesh(paintCradle(), 'center', { paint: 0 }); nest.scale.set(2.7, 1.7, 1); nest.position.set(LAUNCH.x, LAUNCH.y - 0.62, 0.05); nest.renderOrder = 290;

// aim dots, miss fireflies, paint particles
function glowMesh(color, order) {
  const m = new THREE.Mesh(GEO.center, new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
  m.renderOrder = order; scene.add(m); return m;
}
const dots = Array.from({ length: 34 }, () => glowMesh(0xf0e6c8, 295));
const flies = Array.from({ length: 5 }, (_, i) => { const m = glowMesh(0xe8e08a, 310); m.userData = { a: 0, ph: i * 1.9, lift: 0 }; return m; });
const parts = Array.from({ length: 220 }, (_, i) => {
  const m = new THREE.Mesh(GEO.center, new THREE.MeshBasicMaterial({ map: splatTex[i % 4], transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
  m.renderOrder = 320; m.visible = false; m.userData = { life: 0 }; scene.add(m); return m;
});
let partI = 0;
function splat(x, y, z, color, n, speed, size = 0.5, grav = 14) {
  for (let i = 0; i < n; i++) {
    const m = parts[partI++ % parts.length], a = Math.random() * TAU, v = speed * (0.3 + Math.random() * 0.7), k = PALETTE[color];
    m.visible = true; m.position.set(x, y, z);
    m.material.color.setHSL(k.h / 360, k.s / 100, clamp(k.l / 100 + (Math.random() - 0.5) * 0.14, 0, 1));
    m.userData = { life: 1, max: 0.5 + Math.random() * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v + speed * 0.3, vz: (Math.random() - 0.5) * v, size: size * (0.5 + Math.random()), grav, rot: Math.random() * TAU };
  }
}

const stains = [];
const v3 = new THREE.Vector3();
function toScreen(x, y, z) { v3.set(x, y, z).project(camera); return [v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5]; }
// Each pop lets a little more colour into the whole picture at once. It used to
// spread out from where the orb was, which read as liquid creeping over the scenery.
function stain(x, y, z, r) { stains.push({ r, t: 0 }); }

// ----------------------------------------------------------- game state
const sound = new Sound();
const G = {
  state: 'title', rows: [], topShift: 0, score: 0, best: +(localStorage.getItem('bubles.best') || 0),
  misses: 5, missCap: 5, cur: null, next: null, shot: null, popping: [], fallers: [], gone: new Set(),
  world: null, pending: null, swirl: { k: 1, type: 0, t: 0 }, timeScale: 1, shots: 0,
  kit: { pts: 0, used: 0, told: false },
};

// ------------------------------------------------------- yarn and kitten
const KIT_Y = GROUND + 0.5;
const yarn = makeYarn({ scene, camera, palette: palRGB, groundY: KIT_Y, minX: 0.2, maxX: W - 0.2, uGrey: orbU.uGrey });
const kit = makeKitten({ scene, GEO, uTime: U.uTime, groundY: KIT_Y, homeX: Math.max(1.3, LAUNCH.x - 5), minX: 0, maxX: W, keepOff: [LAUNCH.x - 3.6, LAUNCH.x + 1.9], yarn, sound });
frameTinted.push(kit.sheet);
// Points buy the kitten a jump. The first comes early so the player meets it,
// each one after costs 50 more, up to 450.
const kitCost = () => Math.min(450, 200 + 50 * G.kit.used);
function kitMeter() {
  const cost = kitCost(), was = kit.ready;
  G.kit.pts = Math.min(G.kit.pts, cost * 2);
  kit.ready = G.kit.pts >= cost;
  $('kitArc').style.strokeDashoffset = 100 * (1 - clamp(G.kit.pts / cost, 0, 1));
  $('kit').classList.toggle('ready', kit.ready);
  if (kit.ready && !was) {
    sound.mew();
    if (!G.kit.told) { G.kit.told = true; caption('The kitten wants to play', 'click it, then click where it should jump', 4600); }
  }
}

const shiftOf = (r) => (G.topShift + r) & 1;
const cellX = (r, c) => R + c + (shiftOf(r) ? 0.5 : 0);
const cellY = (r) => -(R + r * RH);
const get = (r, c) => (r >= 0 && r < G.rows.length && c >= 0 && c < COLS ? G.rows[r][c] : null);
function neighbors(r, c) {
  const s = shiftOf(r);
  return [[r, c - 1], [r, c + 1], [r - 1, c + (s ? 0 : -1)], [r - 1, c + (s ? 1 : 0)], [r + 1, c + (s ? 0 : -1)], [r + 1, c + (s ? 1 : 0)]];
}
function eachOrb(fn) { for (let r = 0; r < G.rows.length; r++) for (let c = 0; c < COLS; c++) { const b = G.rows[r][c]; if (b) fn(b, r, c); } }
function present() { const s = new Set(); eachOrb((b) => s.add(b.color)); return [...s]; }
function pickColor() { const p = present(); return p.length ? p[(Math.random() * p.length) | 0] : (Math.random() * 6) | 0; }
function trimRows() { while (G.rows.length && G.rows[G.rows.length - 1].every((b) => !b)) G.rows.pop(); }

// Fly the shot along its whole path ahead of time. Nothing on the board moves
// while a shot is in the air, so the guide, the shot and the camera can all
// use the same answer.
function simulate(dx, dy) {
  let x = LAUNCH.x, y = LAUNCH.y;
  const path = [[x, y]], ds = 0.08;
  for (let i = 0; i < 6000; i++) {
    x += dx * ds; y += dy * ds;
    if (x < R) { x = 2 * R - x; dx = -dx; path.push([R, y]); }
    else if (x > W - R) { x = 2 * (W - R) - x; dx = -dx; path.push([W - R, y]); }
    if (y >= -R) { y = -R; break; }
    const r0 = Math.round((-y - R) / RH);
    let hit = false;
    for (let r = Math.max(0, r0 - 1); r <= r0 + 1 && !hit; r++) {
      const row = G.rows[r]; if (!row) continue;
      for (let c = 0; c < COLS; c++) {
        if (!row[c]) continue;
        const ex = cellX(r, c) - x, ey = cellY(r) - y;
        if (ex * ex + ey * ey < HIT * HIT) { hit = true; break; }
      }
    }
    if (hit) break;
  }
  path.push([x, y]);
  // nearest empty cell that touches something
  const r0 = Math.round((-y - R) / RH);
  let best = null, bd = 1e9;
  for (let r = Math.max(0, r0 - 2); r <= r0 + 2; r++) for (let c = 0; c < COLS; c++) {
    if (get(r, c)) continue;
    if (r > 0 && !neighbors(r, c).some(([a, b]) => get(a, b))) continue;
    const ex = cellX(r, c) - x, ey = cellY(r) - y, d = ex * ex + ey * ey;
    if (d < bd) { bd = d; best = [r, c]; }
  }
  return { path, cell: best, x, y };
}

// What will this shot do? Works on the live grid plus one pretend orb.
function analyze(cell, color) {
  const [r0, c0] = cell, key = (r, c) => r * 32 + c;
  const at = (r, c) => (r === r0 && c === c0 ? { color } : get(r, c));
  const group = [[r0, c0]], seen = new Set([key(r0, c0)]);
  for (let i = 0; i < group.length; i++) for (const [r, c] of neighbors(group[i][0], group[i][1])) {
    const b = at(r, c);
    if (b && b.color === color && !seen.has(key(r, c))) { seen.add(key(r, c)); group.push([r, c]); }
  }
  if (group.length < 3) return { group: [], drops: [] };
  const held = new Set(), q = [];
  for (let c = 0; c < COLS; c++) if (at(0, c) && !seen.has(key(0, c))) { held.add(key(0, c)); q.push([0, c]); }
  for (let i = 0; i < q.length; i++) for (const [r, c] of neighbors(q[i][0], q[i][1])) {
    if (at(r, c) && !seen.has(key(r, c)) && !held.has(key(r, c))) { held.add(key(r, c)); q.push([r, c]); }
  }
  const drops = [];
  eachOrb((b, r, c) => { if (!seen.has(key(r, c)) && !held.has(key(r, c))) drops.push([r, c]); });
  return { group, drops };
}

// ------------------------------------------------------------- tweening
const tweens = [];
function tween(dur, fn, real = false) { return new Promise((res) => tweens.push({ t: 0, dur, fn, res, real })); }
const wait = (s, real) => tween(s, () => {}, real);

// --------------------------------------------------------------- camera
const rig = { yaw: 0, pitch: 0, roll: 0, fov: 30, dolly: 1, tx: CX, ty: CY, tz: 0 };
const goal = { ...rig };
let camRate = 2, orbit = 0, idle = 0, idleAmt = 0;
const pointer = { x: 0, y: 0, sx: 0, sy: 0, has: false };
// The camera has several seats around the board: from the side, from under the
// orbs, from above, far and flat, close and wide. It takes one, stays there for
// a few shots, then glides slowly to the next. It never snaps back per shot.
const SEATS = [
  { yaw: 0, pitch: 0 },
  { yaw: 0.5, pitch: -0.06, dolly: 1.05 },
  { yaw: 0.18, pitch: -0.42, dolly: 1.03, fov: 38 },
  { yaw: -0.5, pitch: 0.05, dolly: 1.05 },
  { yaw: 0, pitch: 0, fov: 18 },
  { yaw: -0.22, pitch: 0.38, dolly: 1.05, fov: 34 },
  { yaw: 0.32, pitch: -0.2, fov: 46, dolly: 1.0 },
  { yaw: -0.36, pitch: -0.3, dolly: 1.04 },
];
const SEAT_SHOTS = 4;
let seat = SEATS[0], seatI = 0;
const homeView = () => { const v = VIEWS[G.world ? G.world.i : 0]; return { roll: 0, fov: 30, dolly: 1, tx: CX, ty: CY + viewShift, tz: 0, ...v, ...seat, yaw: v.yaw + seat.yaw, pitch: v.pitch + seat.pitch }; };
function newSeat(i) { seatI = i === undefined ? (seatI + 1) % SEATS.length : i; seat = SEATS[seatI]; cam(null, 0.55); }
function cam(to, rate = 1.1) { Object.assign(goal, homeView(), to || {}); camRate = rate; }
function bars(on) { $('bars').classList.toggle('on', on); }

function updateCamera(dt, t) {
  idle += dt;
  idleAmt += ((idle > 7 && G.state === 'play' ? 1 : 0) - idleAmt) * (1 - Math.exp(-dt * 0.6));
  const k = 1 - Math.exp(-camRate * dt);
  for (const key in rig) rig[key] += (goal[key] - rig[key]) * k;
  // the camera never sits quite still; left alone it starts to wander
  const yaw = rig.yaw + orbit + Math.sin(t * 0.13) * 0.02 + Math.sin(t * 0.1) * 0.14 * idleAmt;
  const pitch = rig.pitch + Math.sin(t * 0.09 + 1) * 0.012 + Math.sin(t * 0.07) * 0.05 * idleAmt;
  const dist = fitDist(rig.fov) * rig.dolly * (1 - 0.05 * idleAmt);
  pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 1.2)); pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 1.2));
  camera.fov = rig.fov; camera.aspect = aspect; camera.updateProjectionMatrix();
  const cp = Math.cos(pitch);
  camera.position.set(rig.tx + dist * Math.sin(yaw) * cp, rig.ty + dist * Math.sin(pitch), rig.tz + dist * Math.cos(yaw) * cp);
  camera.up.set(0, 1, 0);
  camera.lookAt(rig.tx, rig.ty, rig.tz);
  camera.translateX(pointer.sx * 0.35); camera.translateY(pointer.sy * 0.2);
  camera.rotateZ(rig.roll + Math.sin(t * 0.11) * 0.006);
  camera.updateMatrixWorld();
  skyU.uPan.value.set(-Math.sin(yaw) * 1.3 + pointer.sx * 0.015, -pitch * 1.3 + pointer.sy * 0.01 + (CY - SY) / 9.65);
}

// ---------------------------------------------------------------- input
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hitP = new THREE.Vector3();
const aim = { dx: 0, dy: 1, sim: null, dirty: true };
function setPointer(e) {
  const x = (e.clientX / innerWidth) * 2 - 1, y = -(e.clientY / innerHeight) * 2 + 1;
  pointer.x = x; pointer.y = y; pointer.has = true; idle = 0;
}
function updateAim() {
  if (!pointer.has) return;
  ray.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera);
  if (!ray.ray.intersectPlane(plane, hitP)) return;
  let dx = hitP.x - LAUNCH.x, dy = hitP.y - LAUNCH.y;
  let a = Math.atan2(dy, dx);
  if (dy < 0) a = dx > 0 ? 0 : Math.PI;
  a = clamp(a, 0.14, Math.PI - 0.14);
  aim.dx = Math.cos(a); aim.dy = Math.sin(a);
  aim.sim = G.state === 'play' ? simulate(aim.dx, aim.dy) : null;
}
canvas.addEventListener('pointermove', setPointer);
// A click is a shot, unless it lands on the kitten or the kitten is waiting to be told where to jump.
function onKitten() {
  const px = (pointer.x * 0.5 + 0.5) * innerWidth, py = (pointer.y * 0.5 + 0.5) * innerHeight;
  const [cx, cy] = kit.centre(), [u, v] = toScreen(cx, cy, 0.3), [u1, v1] = toScreen(cx + 1, cy, 0.3), [ub, vb] = toScreen(kit.x, kit.y + 1.75, 0.3);
  const unit = Math.hypot((u1 - u) * innerWidth, (v1 - v) * innerHeight);
  return Math.hypot(px - u * innerWidth, py - v * innerHeight) < unit * 1.05 || Math.hypot(px - ub * innerWidth, py - vb * innerHeight) < 28;
}
function click() {
  if (G.state !== 'play') return;
  const on = onKitten();
  if (kit.armed) {
    if (on) kit.armed = false;
    else if (hitP.y > kit.y + 1.5) pounce(hitP.x, hitP.y);
    return;
  }
  if (!on) return fire();
  if (kit.ready) { kit.armed = true; sound.mew(); } else { kit.nudge(); sound.mew(0.05); }
}
canvas.addEventListener('pointerdown', (e) => { setPointer(e); sound.start(); if (e.pointerType === 'mouse') { updateAim(); click(); } });
canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') { setPointer(e); updateAim(); click(); } });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('orientationchange', () => setTimeout(resize, 200));
addEventListener('keydown', (e) => { if (e.key === 'm') toggleSound(); });

// ------------------------------------------------------------------ hud
function setScore(add, x, y, z) {
  G.score += add; $('score').textContent = G.score;
  G.kit.pts += add; kitMeter();
  if (G.score > G.best) { G.best = G.score; localStorage.setItem('bubles.best', G.best); }
  $('best').textContent = 'best ' + G.best;
  if (add && x !== undefined) {
    const [u, v] = toScreen(x, y, z || 0), d = document.createElement('div');
    d.className = 'float'; d.textContent = '+' + add;
    d.style.left = clamp(u, 0.08, 0.92) * 100 + '%'; d.style.top = clamp(1 - v, 0.1, 0.9) * 100 + '%';
    document.body.append(d); setTimeout(() => d.remove(), 1300);
  }
}
let capTimer = 0;
function caption(a, b, hold = 3200) {
  const c = $('caption'); c.querySelector('b').textContent = a; c.querySelector('span').textContent = b || '';
  c.classList.add('on'); clearTimeout(capTimer); capTimer = setTimeout(() => c.classList.remove('on'), hold);
}
function toggleSound() { $('snd').classList.toggle('off', !sound.toggle()); }
$('snd').onclick = toggleSound;
$('again').onclick = () => { if (G.state === 'play') newGame(); };
$('begin').onclick = () => { sound.start(); $('title').classList.remove('on'); newGame(); };
$('replay').onclick = () => { $('end').classList.remove('on'); newGame(); };

// ----------------------------------------------------------------- game
function loadNext(first) {
  G.cur = G.next || newOrb(pickColor());
  G.next = newOrb(pickColor());
  G.next.scale = 0; G.next.x = LAUNCH.x - 2.4; G.next.y = LAUNCH.y - 0.3;
  const n = G.next; tween(0.3, (k) => { n.scale = 0.7 * backOut(k); });
  const c = G.cur, x0 = first ? LAUNCH.x : c.x, y0 = first ? LAUNCH.y : c.y, s0 = first ? 0 : c.scale;
  tween(0.28, (k) => { c.x = lerp(x0, LAUNCH.x, ease(k)); c.y = lerp(y0, LAUNCH.y, ease(k)) + Math.sin(k * Math.PI) * 0.7; c.scale = lerp(s0, 1, k); });
}

async function newGame() {
  G.state = 'busy';
  G.rows = []; G.topShift = 0; G.popping = []; G.fallers = []; G.shot = null; G.cur = G.next = null;
  G.score = 0; G.misses = G.missCap = 5; G.gone = new Set(); G.shots = 0;
  G.kit.pts = G.kit.used = 0; kit.armed = false; yarn.clear();
  setScore(0); orbU.uGrey.value = 0;
  for (let r = 0; r < START_ROWS; r++) G.rows.push(Array.from({ length: COLS }, () => newOrb((Math.random() * 6) | 0)));
  G.swirl.k = 1; G.swirl.type = G.world.def.form;
  $('hud').classList.add('on'); $('world').textContent = G.world.def.name;
  const r0 = U.uReveal.value;
  tween(1.5, (k) => { U.uReveal.value = lerp(r0, 0, k); });
  caption(G.world.def.name, 'here the orbs are ' + G.world.def.note);
  cam({ dolly: 1.2, yaw: 0.3, pitch: -0.1, fov: 40 }, 1);
  await wait(0.7, true);
  seat = SEATS[(seatI = 0)]; cam(null, 1.1);
  await tween(1.7, (k) => { G.swirl.k = 1 - ease(k); }, true);
  G.swirl.k = 0;
  eachOrb((b) => { b.vy = -2 - Math.random() * 2; });
  sound.land();
  loadNext(true);
  G.state = 'play';
}

async function fire() {
  if (G.state !== 'play' || !aim.sim || !aim.sim.cell || !G.cur) return;
  G.state = 'busy'; G.shots++;
  const sim = aim.sim, orb = G.cur, out = analyze(sim.cell, orb.color);
  const tx = cellX(sim.cell[0], sim.cell[1]), ty = cellY(sim.cell[0]);
  const big = out.group.length + out.drops.length >= 9;
  const side = tx < CX ? 1 : -1;
  // Ordinary shots leave the camera alone. A big one gets a slow lean towards
  // the impact and a little slow motion, nothing more.
  if (big) { G.timeScale = 0.6; cam({ dolly: homeView().dolly * 0.92, tx: lerp(CX, tx, 0.22), ty: lerp(CY + viewShift, ty, 0.18), yaw: homeView().yaw + side * 0.1 }, 1.3); }
  G.cur = null; orb.dry = -8;
  sound.shoot();
  await new Promise((res) => { G.shot = { orb, path: sim.path, seg: 0, d: 0, res, trail: 0 }; });
  G.shot = null;
  // landing
  const [r, c] = sim.cell;
  while (G.rows.length <= r) G.rows.push(new Array(COLS).fill(null));
  G.rows[r][c] = orb;
  orb.ox = orb.x - tx; orb.oy = orb.y - ty; orb.st = 0; orb.dry = 3.5; orb.scale = 1;
  const last = sim.path[sim.path.length - 1], prev = sim.path[sim.path.length - 2];
  const l = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1, ix = (last[0] - prev[0]) / l, iy = (last[1] - prev[1]) / l;
  eachOrb((b, br, bc) => {
    const ex = cellX(br, bc) - sim.x, ey = cellY(br) - sim.y, d = Math.hypot(ex, ey);
    if (d < 3.6 && b !== orb) { const f = 5.5 * Math.pow(1 - d / 3.6, 2); b.vx += (ex / (d || 1) * 0.6 + ix * 0.6) * f; b.vy += (ey / (d || 1) * 0.6 + iy * 0.6) * f; }
  });
  splat(sim.x, sim.y, 0, orb.color, 6, 4, 0.3);
  sound.land();

  if (out.group.length) {
    const col = orb.color;
    out.group.forEach(([pr, pc], i) => {
      const b = G.rows[pr][pc]; G.rows[pr][pc] = null;
      b.x = cellX(pr, pc) + b.ox; b.y = cellY(pr) + b.oy;
      G.popping.push({ orb: b, t: -i * 0.055, i, col });
    });
    setScore(out.group.length * 10, tx, ty);
    await wait(out.group.length * 0.055 + 0.12);
    if (out.drops.length) { letFall(out.drops, tx); await wait(big ? 0.9 : 0.45); }
    trimRows();
    if (big) { await wait(0.2); G.timeScale = 1; cam(null, 0.7); }
  } else {
    G.misses--; sound.miss();
    if (G.misses <= 0) {
      await wait(0.25);
      await descend(Math.max(1, G.gone.size));
      G.missCap = G.missCap > 1 ? G.missCap - 1 : 5; G.misses = G.missCap;
    }
  }
  await endTurn(true);
}

// Orbs that have lost their hold drop off the board, 20 points each.
function letFall(drops, tx) {
  let sx = 0, sy = 0;
  drops.forEach(([dr, dc], i) => {
    const b = G.rows[dr][dc]; G.rows[dr][dc] = null;
    b.x = cellX(dr, dc) + b.ox; b.y = cellY(dr) + b.oy; sx += b.x; sy += b.y;
    G.fallers.push({ orb: b, vx: (Math.random() - 0.5) * 4 + (b.x - tx) * 0.5, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.3) * 9, t: -i * 0.02, i });
  });
  setScore(drops.length * 20, sx / drops.length, sy / drops.length - 1);
}

// What every move ends with: has the game been won or lost, has a colour gone.
// shot is true after a shot from the nest, false after the kitten's jump.
async function endTurn(shot) {
  G.timeScale = 1;
  const left = present();
  if (!left.length) return finish(true);
  if (G.rows.length > LOSE) return finish(false);
  let turned = false;
  for (let k = 0; k < 6; k++) if (!left.includes(k) && !G.gone.has(k)) { G.gone.add(k); turned = true; }
  // the orb in the nest keeps its colour even if that colour is gone (as in the original)
  if (G.next && !left.includes(G.next.color)) G.next.color = pickColor();
  if (shot) loadNext(false);
  if (turned) { await changeWorld(); newSeat(0); }
  else if (shot && G.shots % SEAT_SHOTS === 0) newSeat();
  G.state = 'play';
}

// ------------------------------------------------------ the kitten's jump
// Where a jump aimed at (tx, ty) ends up: the first orb in the way, or failing
// that the orb nearest to where the kitten would hit the frame.
function kitPath(tx, ty, dev = 0) {
  const sx = kit.x, sy = kit.y + 0.6;
  const a = clamp(Math.atan2(Math.max(ty - sy, 0.01), tx - sx) + dev, 0.3, Math.PI - 0.3), dx = Math.cos(a), dy = Math.sin(a);
  let x = sx, y = sy, hit = null;
  for (let i = 0; i < 900 && !hit; i++) {
    x += dx * 0.05; y += dy * 0.05;
    if (x < R || x > W - R || y > -R) break;
    const r0 = Math.round((-y - R) / RH);
    for (let r = Math.max(0, r0 - 1); r <= r0 + 1 && !hit; r++) for (let c = 0; c < COLS; c++) {
      if (get(r, c) && Math.hypot(cellX(r, c) - x, cellY(r) - y) < 0.56) { hit = [r, c]; break; }
    }
  }
  if (!hit) { let bd = 1e9; eachOrb((b, r, c) => { const d = Math.hypot(cellX(r, c) - x, cellY(r) - y); if (d < bd) { bd = d; hit = [r, c]; } }); }
  return { hit, sx, sy };
}

// every orb no longer joined to the ceiling
function loose() {
  const key = (r, c) => r * 32 + c, held = new Set(), q = [];
  for (let c = 0; c < COLS; c++) if (get(0, c)) { held.add(key(0, c)); q.push([0, c]); }
  for (let i = 0; i < q.length; i++) for (const [r, c] of neighbors(q[i][0], q[i][1])) {
    if (get(r, c) && !held.has(key(r, c))) { held.add(key(r, c)); q.push([r, c]); }
  }
  const out = [];
  eachOrb((b, r, c) => { if (!held.has(key(r, c))) out.push([r, c]); });
  return out;
}

async function pounce(tx, ty) {
  const path = kitPath(tx, ty, (Math.random() - 0.5) * 0.22);
  if (!path.hit) return;
  G.state = 'busy'; idle = 0;
  G.kit.pts -= kitCost(); G.kit.used++; kit.armed = false; kitMeter();
  // It gets the orb it lands on and a clump around it, 4 to 9 in all. Each next
  // one is close to the last, so it scrambles across them.
  const want = 4 + ((Math.random() * 6) | 0), key = (r, c) => r * 32 + c;
  const got = [path.hit], seen = new Set([key(path.hit[0], path.hit[1])]), edge = [];
  const grow = ([r, c]) => { for (const [a, b] of neighbors(r, c)) if (get(a, b) && !seen.has(key(a, b))) { seen.add(key(a, b)); edge.push([a, b]); } };
  grow(path.hit);
  while (got.length < want && edge.length) {
    const [lr, lc] = got[got.length - 1];
    let bi = 0, bd = 1e9;
    edge.forEach(([r, c], i) => { const d = Math.hypot(cellX(r, c) - cellX(lr, lc), cellY(r) - cellY(lr)) + Math.random() * 1.3; if (d < bd) { bd = d; bi = i; } });
    const cell = edge.splice(bi, 1)[0]; got.push(cell); grow(cell);
  }

  // wind up
  const hx = cellX(path.hit[0], path.hit[1]), hy = cellY(path.hit[0]);
  kit.take(); kit.dir = hx >= kit.x ? 1 : -1; kit.play([['crouch', 0.24, 'io']]); kit.wig = 1;
  sound.mew();
  cam({ dolly: homeView().dolly * 0.93, tx: lerp(CX, hx, 0.25), ty: lerp(CY + viewShift, hy, 0.2) }, 1.3);
  await wait(0.6, true);

  // the leap, along a shallow curve, nose first
  const x0 = kit.x, y0 = kit.y + 0.5, x1 = hx, y1 = hy - 0.45, mx = lerp(x0, x1, 0.3), my = lerp(y0, y1, 0.8);
  kit.wig = 0; kit.play([['launch', 0.06, 'out'], ['fly', 0.12, 'io']]); kit.air = true; kit.y = y0; kit.squash = 1.2;
  sound.shoot();
  await tween(clamp(Math.hypot(x1 - x0, y1 - y0) / 24, 0.3, 0.6), (k) => {
    const e = k * (1.5 - 0.5 * k), u = 1 - e;
    const bx = u * u * x0 + 2 * u * e * mx + e * e * x1, by = u * u * y0 + 2 * u * e * my + e * e * y1;
    if (Math.hypot(bx - kit.x, by - kit.y) > 1e-4) { const an = Math.atan2(by - kit.y, bx - kit.x); kit.rot = kit.dir > 0 ? an : an - Math.PI; }
    kit.x = bx; kit.y = by;
  });

  // the scramble: it hauls itself from orb to orb and every one it grabs comes apart
  G.timeScale = 0.75;
  let sx = 0, sy = 0, last = 0;
  for (let i = 0; i < got.length; i++) {
    const [r, c] = got[i], ox = cellX(r, c), oy = cellY(r), fx = kit.x, fy = kit.y, r0 = kit.rot, side = i % 2 ? 1 : -1;
    // one paw up, then the other
    kit.play([[i % 2 ? 'grabA' : 'grabB', 0.12, 'out']]);
    if (i) {
      if (Math.abs(ox - fx) > 0.2) kit.dir = ox > fx ? 1 : -1;
      await tween(0.17, (k) => { kit.x = lerp(fx, ox, ease(k)); kit.y = lerp(fy, oy - 0.3, ease(k)) + Math.sin(k * Math.PI) * 0.2; kit.rot = r0 * (1 - k) + Math.sin(k * Math.PI) * 0.35 * side; });
    }
    const b = G.rows[r][c]; G.rows[r][c] = null;
    b.x = ox + b.ox; b.y = oy + b.oy; last = b.color;
    G.popping.push({ orb: b, t: 0, i, col: b.color });
    kit.squash = 0.86;
    for (const [a, d] of neighbors(r, c)) { const nb = get(a, d); if (nb) { nb.vx += (cellX(a, d) - ox) * 4.5; nb.vy += (cellY(a) - oy) * 4.5; } }
    sx += ox; sy += oy;
  }
  setScore(got.length * 10, sx / got.length, sy / got.length);
  await wait(0.2);
  const drops = loose();
  if (drops.length) letFall(drops, kit.x);

  // and down again, with one flip on the way, to land on its feet
  kit.play([['fall', 0.22, 'io']]);
  const fx = kit.x, fy = kit.y, r0 = kit.rot, lx = clamp(fx, 1, W - 1), gy = KIT_Y + 0.5, up = 5, grav = 30;
  const T = (up + Math.sqrt(up * up + 2 * grav * Math.max(0, fy - gy))) / grav, r1 = Math.round(r0 / TAU) * TAU - kit.dir * TAU;
  await tween(T, (k) => { const s = k * T; kit.x = lerp(fx, lx, k); kit.y = fy + up * s - 0.5 * grav * s * s; kit.rot = lerp(r0, r1, ease(Math.min(1, k * 1.25))); });
  kit.release(); kit.play([['land', 0.07, 'out'], ['stand', 0.3, 'io'], ['sit', 0.45, 'back']]); kit.squash = 0.72;
  sound.land(); splat(kit.x, KIT_Y + 0.1, 0.3, last, 5, 3, 0.25);
  trimRows(); G.timeScale = 1; cam(null, 0.7);
  await wait(drops.length ? 0.5 : 0.3, true);
  await endTurn(false);
}

async function descend(n) {
  // look up at the ceiling from below while it comes down
  cam({ pitch: homeView().pitch - 0.16, dolly: 1.03, ty: CY + viewShift + 0.8 }, 1.4);
  await wait(0.35, true);
  for (let i = 0; i < n; i++) {
    const cols = present();
    const row = Array.from({ length: COLS }, () => { const o = newOrb(cols[(Math.random() * cols.length) | 0]); o.wet = 1; o.dry = 2.2; return o; });
    G.rows.unshift(row); G.topShift ^= 1;
    sound.descend();
    eachOrb((b, r) => { b.oy += RH; if (r) b.vy -= Math.random() * 2; });
    await wait(0.5);
    if (G.rows.length > LOSE) break;
  }
  cam(null, 0.8);
  await wait(0.2, true);
}

async function changeWorld() {
  const from = G.world, toI = (from.i + 1) % WORLDS.length;
  if (!G.pending || G.pending.i !== toI) G.pending = makeWorld(toI);
  const to = G.pending; G.pending = null;
  sound.swell(); bars(true);
  G.swirl.type = to.def.form;
  caption(to.def.name, 'the orbs turn into ' + to.def.note, 4200);
  $('world').textContent = to.def.name;
  // lift every orb off the board into a slow 3D flock and fly the camera round it
  cam({ dolly: 1.28, fov: 40, pitch: -0.05, yaw: 0, roll: 0 }, 0.9);
  const lift = tween(1.2, (k) => { G.swirl.k = ease(k); }, true);
  const turn = tween(6.5, (k) => { orbit = Math.sin(ease(k) * Math.PI) * 0.55; }, true);
  await lift;
  while (!to.done) { stepWorld(to, 10); await wait(0.016, true); }
  to.stage.group.visible = true; to.stage.setOff(1, -1); to.stage.fade = 0;
  await tween(3.4, (k) => {
    const e = ease(k);
    mixSky(from.def, to.def, e);
    skyU.uWarp.value = Math.sin(k * Math.PI) * 0.45;
    from.stage.setOff(clamp(k * 1.8, 0, 1), 1);
    const kin = clamp((k - 0.35) / 0.65, 0, 1);
    to.stage.setOff(1 - kin, -1); to.stage.fade = kin;
    maskCtx.fillStyle = 'rgba(0,0,0,.06)'; maskCtx.fillRect(0, 0, 256, 256); maskTex.needsUpdate = true;
    U.uReveal.value *= 0.95;
  }, true);
  skyU.uWarp.value = 0; mixSky(to.def, to.def, 0);
  maskCtx.fillStyle = '#000'; maskCtx.fillRect(0, 0, 256, 256); maskTex.needsUpdate = true;
  from.stage.dispose();
  G.world = to; sound.setRoot(to.def.root);
  cam({ dolly: 1.1 }, 0.9);
  await tween(1.6, (k) => { G.swirl.k = 1 - ease(k); }, true);
  G.swirl.k = 0;
  eachOrb((b) => { b.vy = -1.5 - Math.random() * 2; });
  sound.land();
  await turn; orbit = 0;
  bars(false);
  G.pending = makeWorld((to.i + 1) % WORLDS.length);
}

async function finish(won) {
  G.state = 'over'; G.timeScale = 1;
  if (won) {
    sound.win(); bars(true);
    cam({ dolly: 1.2, fov: 40, pitch: -0.1 }, 0.8);
    tween(3, (k) => { U.uReveal.value = Math.max(U.uReveal.value, ease(k)); }, true);
    for (let i = 0; i < 26; i++) {
      splat(Math.random() * W, -1 - Math.random() * 10, (Math.random() - 0.5) * 6, (Math.random() * 6) | 0, 9, 7, 0.5, 6);
      await wait(0.09, true);
    }
    
  } else {
    sound.lose(); bars(true);
    cam({ pitch: -0.25, dolly: 1.02, fov: 40 }, 0.7);
    tween(1.2, (k) => { orbU.uGrey.value = k; });
    await wait(0.6, true);
    let i = 0;
    eachOrb((b, r, c) => {
      G.rows[r][c] = null; b.x = cellX(r, c) + b.ox; b.y = cellY(r) + b.oy;
      G.fallers.push({ orb: b, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: (Math.random() - 0.4) * 10, t: -(G.rows.length - r) * 0.07 - Math.random() * 0.1, i: i++, quiet: i % 9 });
    });
    G.rows = [];
    await wait(2.4, true);
  }
  bars(false);
  $('endTitle').textContent = won ? 'Every orb is gone' : 'The orbs reached the grass';
  $('endText').textContent = (won ? 'You cleared the board with ' : 'You got to ') + G.score + ' points in ' + G.shots + ' shots.';
  $('endBest').textContent = G.score >= G.best && G.score > 0 ? 'That is your best so far.' : 'Your best is ' + G.best + '.';
  $('end').classList.add('on');
}

// formations the orbs fly into between worlds
function formation(type, i, n, t, out) {
  const u = (i + 0.5) / n, ga = i * 2.39996;
  let x, y, z, a, rr;
  switch (type % 5) {
    case 0: y = 1 - 2 * u; rr = Math.sqrt(1 - y * y); a = ga + t * 0.9; x = Math.cos(a) * rr * 6.6; z = Math.sin(a) * rr * 6.6; y *= 6.6; break;
    case 1: a = u * TAU * 5 + t * 1.8; rr = 1.5 + u * 6.5; x = Math.cos(a) * rr; z = Math.sin(a) * rr; y = -7 + u * 14; break;
    case 2: a = ga + t * 1.3 * (1.3 - u); rr = 1.2 + Math.sqrt(u) * 8.5; x = Math.cos(a) * rr; z = Math.sin(a) * rr; y = Math.sin(a * 2 + t) * 0.8 + Math.sin(a) * rr * 0.25; break;
    case 3: a = u * TAU * 3 + t * 1.1; rr = 5.5 + 2.4 * Math.cos(a * 2.5); x = Math.cos(a) * rr; y = Math.sin(a) * rr * 0.85; z = 3.4 * Math.sin(a * 2.5); break;
    default: a = ga + t * 1.2; rr = 7.5 + Math.sin(u * 40 + t * 2) * 1.2; x = Math.cos(a) * rr; z = Math.sin(a) * rr; y = Math.sin(a * 3 + t * 1.5) * 2.2 + (u - 0.5) * 3; break;
  }
  out[0] = CX + x * FORM; out[1] = CY + y * FORM; out[2] = z * FORM;
}

// ----------------------------------------------------------------- loop
let instN = 0;
function put(o, x, y, z, scale) {
  if (instN >= MAXI) return;
  const i = instN++ * 4;
  iA.array[i] = x; iA.array[i + 1] = y; iA.array[i + 2] = z; iA.array[i + 3] = scale;
  iB.array[i] = o.color; iB.array[i + 1] = o.seed; iB.array[i + 2] = o.rot; iB.array[i + 3] = clamp(o.wet, 0, 1);
  iC.array[i] = o.sx; iC.array[i + 1] = o.sy; iC.array[i + 2] = o.st; iC.array[i + 3] = o.alpha;
  iD.array[i / 4] = o.un;
}

function update(dt, rdt, t) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i]; w.t += w.real ? rdt : dt;
    const k = Math.min(1, w.t / w.dur); w.fn(k);
    if (k >= 1) { tweens.splice(i, 1); w.res(); }
  }
  G.swirl.t += rdt;

  // shot in flight: a wet blob of paint, stretched along its path
  const s = G.shot;
  if (s) {
    let move = SPEED * dt; const o = s.orb;
    o.wet = Math.min(1, o.wet + dt * 8);
    while (move > 0 && s.seg < s.path.length - 1) {
      const a = s.path[s.seg], b = s.path[s.seg + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      const step = Math.min(move, l - s.d); s.d += step; move -= step;
      o.x = a[0] + ((b[0] - a[0]) * s.d) / l; o.y = a[1] + ((b[1] - a[1]) * s.d) / l;
      o.sx = (b[0] - a[0]) / l; o.sy = (b[1] - a[1]) / l; o.st = 0.38;
      if (s.d >= l - 1e-6) {
        s.seg++; s.d = 0;
        if (s.seg < s.path.length - 1) { sound.bounce(); splat(o.x, o.y, 0, o.color, 8, 5, 0.3); stain(o.x, o.y, 0, 0.05); }
      }
    }
    // squeezing past: the wet blob thins out and shoulders its neighbours aside
    let md = 2;
    const sr = Math.round((-o.y - R) / RH);
    for (let r = Math.max(0, sr - 1); r <= sr + 1; r++) {
      const row = G.rows[r]; if (!row) continue;
      for (let c = 0; c < COLS; c++) {
        const b = row[c]; if (!b) continue;
        const ex = cellX(r, c) - o.x, ey = cellY(r) - o.y, d = Math.hypot(ex, ey) || 1;
        if (d < md) md = d;
        if (d < 1.03) { const f = (1.03 - d) * 130 * dt; b.vx += (ex / d) * f; b.vy += (ey / d) * f; }
      }
    }
    o.scale += (clamp(lerp(0.76, 1, (md - HIT) / (1 - HIT)), 0.76, 1) - o.scale) * Math.min(1, dt * 40);
    s.trail += dt;
    if (s.trail > 0.012) { s.trail = 0; splat(o.x - o.sx * 0.3, o.y - o.sy * 0.3, 0, o.color, 1, 0.8, 0.34, 2); }
        if (s.seg >= s.path.length - 1) s.res();
  }

  // springs
  eachOrb((b) => {
    b.vx += (-190 * b.ox - 13 * b.vx) * dt; b.vy += (-190 * b.oy - 13 * b.vy) * dt;
    b.ox += b.vx * dt; b.oy += b.vy * dt;
    if (b.dry) b.wet = clamp(b.wet - b.dry * dt, 0, 1);
  });

  for (let i = G.popping.length - 1; i >= 0; i--) {
    const p = G.popping[i], o = p.orb; p.t += dt;
    if (p.t < 0) continue;
    if (!p.go) {
      p.go = true; yarn.spawn(p);
      sound.pop(p.i, p.col); splat(o.x, o.y + 0.3, 0, o.color, 3, 1.6, 0.13, 5); stain(o.x, o.y, 0, 0.15 + Math.random() * 0.1);
      o.ox = o.oy = 0; o.wet = 0; o.st = 0; o.rot = 0;
    }
    // The orb unravels in the shader. Here it only shivers as the yarn is tugged.
    o.un = Math.max(1e-4, p.t);
    o.scale = 1 + 0.07 * Math.sin(p.t * 46) * Math.exp(-p.t * 5);
    if (p.t >= UNRAVEL) G.popping.splice(i, 1);
  }
  yarn.update(dt, t);
  kit.update(dt, t, { look: G.shot ? [G.shot.orb.x, G.shot.orb.y] : pointer.has ? [hitP.x, hitP.y] : null, shot: !!G.shot });
  for (let i = G.fallers.length - 1; i >= 0; i--) {
    const f = G.fallers[i], o = f.orb; f.t += dt;
    if (f.t < 0) continue;
    f.vy -= 30 * dt; o.x += f.vx * dt; o.y += f.vy * dt; o.z += f.vz * dt;
    o.wet = Math.min(0.75, o.wet + dt * 0.9); o.rot += dt * 3 * (f.i % 2 ? 1 : -1);
    const sp = Math.hypot(f.vx, f.vy) || 1; o.sx = f.vx / sp; o.sy = f.vy / sp; o.st = Math.min(0.3, sp * 0.012);
    if (o.y < GROUND) {
      splat(o.x, GROUND, o.z, o.color, 9, 7, 0.5); stain(o.x, GROUND + 0.5, o.z, 0.2);
      if (!f.quiet) sound.drop(f.i);
      G.fallers.splice(i, 1);
    }
  }

  // particles
  for (const m of parts) {
    if (!m.visible) continue;
    const d = m.userData; d.life -= dt / d.max;
    if (d.life <= 0) { m.visible = false; continue; }
    d.vy -= d.grav * dt; d.vx *= 1 - 1.5 * dt;
    m.position.x += d.vx * dt; m.position.y += d.vy * dt; m.position.z += d.vz * dt;
    m.quaternion.copy(camera.quaternion); m.rotateZ(d.rot);
    m.scale.setScalar(d.size * (0.6 + (1 - d.life) * 0.9));
    m.material.opacity = Math.min(1, d.life * 1.6) * 0.9;
  }

  // stains fade the colour in, evenly
  for (let i = stains.length - 1; i >= 0; i--) {
    const st = stains[i], step = Math.min(rdt / 1.6, 1 - st.t); st.t += step;
    U.uReveal.value = Math.min(1, U.uReveal.value + st.r * 0.4 * step);
    if (st.t >= 1) stains.splice(i, 1);
  }
}

const fp = [0, 0, 0];
function draw(t, rdt) {
  instN = 0;
  let n = 0; eachOrb(() => n++);
  let i = 0;
  const sw = G.swirl;
  eachOrb((b, r, c) => {
    let x = cellX(r, c) + b.ox, y = cellY(r) + b.oy, z = 0, sc = b.scale * (1 + 0.012 * Math.sin(t * 1.6 + b.seed * 9));
    if (sw.k > 0) {
      formation(sw.type, i, n, sw.t, fp);
      const k = ease(clamp(sw.k * 1.5 - (i / n) * 0.5, 0, 1));
      x = lerp(x, fp[0], k); y = lerp(y, fp[1], k) + Math.sin(k * Math.PI) * 1.5; z = lerp(0, fp[2], k);
      b.wet = Math.max(b.wet, Math.sin(k * Math.PI) * 0.8); b.dry = 2;
    }
    put(b, x, y, z, sc); i++;
  });
  for (const f of G.fallers) put(f.orb, f.orb.x, f.orb.y, f.orb.z, f.orb.scale);
  for (const p of G.popping) put(p.orb, p.orb.x, p.orb.y, 0, p.orb.scale);
  if (G.next) put(G.next, G.next.x, G.next.y, 0.1, G.next.scale);
  if (G.cur) put(G.cur, G.cur.x, G.cur.y, 0.1, G.cur.scale * (1 + 0.03 * Math.sin(t * 4)));
  if (G.shot) put(G.shot.orb, G.shot.orb.x, G.shot.orb.y, 0, G.shot.orb.scale);
  orbGeo.instanceCount = instN;
  iA.needsUpdate = iB.needsUpdate = iC.needsUpdate = iD.needsUpdate = true;

  // aim guide: dots marching along the real path
  const sim = G.state === 'play' && !kit.armed ? aim.sim : null;
  let di = 0;
  if (kit.armed && G.state === 'play') {
    // the kitten's line: from its nose to the orb it would land on
    const p = kitPath(hitP.x, Math.max(hitP.y, kit.y + 1.5));
    if (p.hit) {
      const ex = cellX(p.hit[0], p.hit[1]), ey = cellY(p.hit[0]), l = Math.hypot(ex - p.sx, ey - p.sy);
      for (let d = 0.5 + ((t * 2.2) % 0.7); d < l && di < dots.length; d += 0.7) {
        const m = dots[di++];
        m.position.set(lerp(p.sx, ex, d / l), lerp(p.sy, ey, d / l), 0.32); m.quaternion.copy(camera.quaternion);
        m.scale.setScalar(0.55); m.material.opacity = 0.9; m.material.color.setRGB(1, 0.86, 0.6);
      }
    }
  } else if (sim && G.cur) {
    const k = PALETTE[G.cur.color];
    let dist = 1.0 + ((t * 1.6) % 0.8), acc = 0, total = 0;
    for (let sgi = 0; sgi < sim.path.length - 1 && di < dots.length; sgi++) {
      const a = sim.path[sgi], b = sim.path[sgi + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (dist - acc <= l && di < dots.length) {
        const f = (dist - acc) / l, m = dots[di++];
        m.position.set(lerp(a[0], b[0], f), lerp(a[1], b[1], f), 0.02);
        m.quaternion.copy(camera.quaternion);
        m.scale.setScalar(0.42); m.material.opacity = 0.85 * Math.max(0.25, 1 - total / 22);
        m.material.color.setHSL(k.h / 360, k.s / 100 * 0.7, 0.8);
        dist += 0.8; total += 0.8;
      }
      acc += l;
    }
  }
  for (; di < dots.length; di++) dots[di].material.opacity = 0;

  flies.forEach((m, j) => {
    const d = m.userData, on = j < G.misses && G.state !== 'title';
    d.a += ((on ? 1 : 0) - d.a) * (1 - Math.exp(-rdt * 4));
    d.lift = on ? 0 : d.lift + rdt * 3;
    m.position.set(LAUNCH.x + 2.1 + j * 0.62 + Math.sin(t * 1.3 + d.ph) * 0.14, LAUNCH.y + 0.1 + Math.cos(t * 1.7 + d.ph * 2) * 0.16 + d.lift, 0.3);
    m.quaternion.copy(camera.quaternion);
    m.scale.setScalar(0.75 + 0.2 * Math.sin(t * 5 + d.ph));
    m.material.opacity = d.a * (0.7 + 0.3 * Math.sin(t * 3.1 + d.ph));
  });
  yarn.build();
  {
    const el = $('kit'), [u, v] = toScreen(kit.x, kit.y + 1.75, 0.3);
    el.style.transform = `translate(${u * innerWidth}px,${(1 - v) * innerHeight}px)`;
    el.classList.toggle('on', !kit.air && !kit.script && (G.state === 'play' || G.state === 'busy'));
    el.classList.toggle('armed', kit.armed);
    $('kitTip').textContent = kit.armed ? 'where to?' : 'click me';
  }
  for (const m of clumps) { m.quaternion.copy(camera.quaternion); if (m.userData.rot) m.rotateZ(m.userData.rot); }
  renderer.render(scene, camera);
}

// Phones get a lower pixel ratio, and anything that still runs slowly drops further.
let maxPR = matchMedia("(pointer: coarse)").matches ? 1.5 : 2, slow = 0;
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, maxPR);
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  aspect = w / h; DREF = fitDist(30);
  const hv = Math.max(NEED_H / 2, NEED_W / 2 / aspect);
  skyU.uZoom.value = hv / 9.65; kx = clamp(((hv * aspect) / HW) * 1.1, 0.5, 1);
  if (isPortrait() !== PORTRAIT && (G.state === 'title' || G.state === 'over')) { location.reload(); return; }
  if (G.world && G.state !== 'busy') mixSky(G.world.def, G.world.def, 0);
  U.uRes.value.set(w * pr, h * pr); skyU.uAspect.value = aspect;
  if (G.world) G.world.stage.replace();
  if (G.pending) G.pending.stage.replace();
}
addEventListener('resize', resize);

// paper grain over everything, re-seeded a few times a second like film
{
  const cv = mk(220, 220), c = cv.getContext('2d'), id = c.createImageData(220, 220);
  for (let i = 0; i < 220 * 220; i++) { const v = 128 + (Math.random() - 0.5) * 110; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  c.putImageData(id, 0, 0);
  $('grain').style.backgroundImage = `url(${cv.toDataURL()})`;
  setInterval(() => { $('grain').style.backgroundPosition = `${(Math.random() * 220) | 0}px ${(Math.random() * 220) | 0}px`; }, 125);
}

let lastT = performance.now(), time = 0;
function tick(now) {
  const rdt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  const dt = rdt * G.timeScale; time += rdt;
  U.uTime.value = time;
  slow = rdt > 0.03 ? slow + rdt : Math.max(0, slow - rdt * 0.5);
  if (slow > 2.5 && maxPR > 0.75) { maxPR -= 0.25; slow = 0; resize(); }
  if (G.pending && !G.pending.done && G.state !== 'busy') stepWorld(G.pending, 4);
  update(dt, rdt, time);
  updateCamera(rdt, time);
  updateAim();
  if (G.world) G.world.stage.update(time, rdt);
  draw(time, rdt);
  requestAnimationFrame(tick);
}

// ----------------------------------------------------------------- boot
resize();
G.world = makeWorld(0);
while (!G.world.done) stepWorld(G.world, 50);
G.world.stage.group.visible = true;
mixSky(G.world.def, G.world.def, 0);
U.uReveal.value = 1;
for (let r = 0; r < START_ROWS; r++) G.rows.push(Array.from({ length: COLS }, () => newOrb((Math.random() * 6) | 0)));
G.swirl.k = 1; G.swirl.type = 0;
Object.assign(rig, homeView(), { dolly: 1.5, yaw: 0.9, pitch: -0.25, fov: 44 });
cam({ dolly: 1.25, yaw: 0.35, pitch: -0.12, fov: 40, ty: CY + viewShift - 5 }, 0.5);
$('best').textContent = 'best ' + G.best;
G.pending = makeWorld(1);
requestAnimationFrame(tick);
if (location.search.includes('debug')) {
  window.__G = G;
  window.__dbg = {
    fire(a) { aim.dx = Math.cos(a); aim.dy = Math.sin(a); aim.sim = simulate(aim.dx, aim.dy); return fire(); },
    async turn() { G.state = 'busy'; await changeWorld(); cam(null, 2); G.state = 'play'; },
    analyze, simulate, cam, rig, goal, finish, descend, newSeat, kit, yarn, pounce, kitMeter,
    jump(i) { G.world.stage.dispose(); const w = makeWorld(i); while (!w.done) stepWorld(w, 50); w.stage.group.visible = true; G.world = w; mixSky(w.def, w.def, 0); cam(null, 5); G.pending = null; },
  };
}
