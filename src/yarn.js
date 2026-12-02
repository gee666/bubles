// The thread that comes off an unravelling orb. One long thread per orb: it is
// paid out from the stitch being pulled, falls past the board, and lies on the
// ground in loops until it fades. The kitten bats at it.

import * as THREE from '../vendor/three.module.min.js';
import { KNIT } from './shaders.js?v=d04f9e26';

const MAXT = 44, NP = 46, HALF = 0.05;
const LINGER = 7, FADE = 1.6;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const VS = /* glsl */ `
attribute vec4 aCol; attribute vec2 aUv;
varying vec4 vCol; varying vec2 vUv;
void main(){ vCol=aCol; vUv=aUv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }
`;
const FS = /* glsl */ `
precision highp float;
varying vec4 vCol; varying vec2 vUv;
uniform float uGrey;
void main(){
  // two plies twisted together, lit from the upper left
  float ply=.5+.5*sin(vUv.x*46.+vUv.y*2.4);
  float round_=1.-vUv.y*vUv.y;
  vec3 c=vCol.rgb*(.6+.5*round_)*(.84+.26*ply)*(1.+.12*vUv.y);
  c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*.8,uGrey);
  gl_FragColor=vec4(c,vCol.a*smoothstep(1.,.55,abs(vUv.y)));
}
`;

export function makeYarn({ scene, camera, palette, groundY, minX, maxX, uGrey }) {
  const pos = new Float32Array(MAXT * NP * 2 * 3), col = new Float32Array(MAXT * NP * 2 * 4), uv = new Float32Array(MAXT * NP * 2 * 2);
  const idx = new Uint16Array(MAXT * (NP - 1) * 6);
  for (let t = 0, k = 0; t < MAXT; t++) for (let i = 0; i < NP - 1; i++) {
    const a = (t * NP + i) * 2;
    idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2; idx[k++] = a + 1; idx[k++] = a + 3; idx[k++] = a + 2;
  }
  const g = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3), aCol = new THREE.BufferAttribute(col, 4), aUv = new THREE.BufferAttribute(uv, 2);
  for (const a of [aPos, aCol, aUv]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aPos); g.setAttribute('aCol', aCol); g.setAttribute('aUv', aUv); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uGrey }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 397; scene.add(mesh);

  const threads = Array.from({ length: MAXT }, (_, slot) => ({
    slot, on: false, px: new Float32Array(NP), py: new Float32Array(NP), vx: new Float32Array(NP), vy: new Float32Array(NP),
    tx: new Float32Array(NP), gy: new Float32Array(NP), st: new Uint8Array(NP),
  }));

  // where the stitch being pulled is, T seconds into the unravelling
  const fp = [0, 0];
  function front(T, o) {
    const u = clamp(T / KNIT.time, 0, 0.9999) * KNIT.rows, m = Math.floor(u), f = u - m, j = KNIT.rows - 1 - m;
    const y = -KNIT.radius * Math.cos(((j + 0.5) / KNIT.rows) * Math.PI), xw = Math.sqrt(Math.max(0, KNIT.radius * KNIT.radius - y * y));
    fp[0] = o.x + xw * (2 * f - 1) * (m % 2 ? -1 : 1) * 0.5 * o.scale; fp[1] = o.y + y * 0.5 * o.scale;
  }

  // pop is the game's record of the unravelling orb: { orb, t }
  function spawn(pop) {
    let th = threads.find((t) => !t.on);
    if (!th) { th = threads[0]; for (const t of threads) if (t.age > th.age) th = t; }
    const o = pop.orb, c = palette[o.color], ph = Math.random() * 6.28;
    const lay = (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.9);
    const landX = clamp(o.x + (Math.random() - 0.5) * 0.9, minX + 0.9, maxX - 0.9);
    Object.assign(th, { on: true, pop, n: 0, age: 0, rest: 0, down: false, played: false, alpha: 1, r: c.x, g: c.y, b: c.z, z: 0.1 + Math.random() * 0.12, ph, landX, x0: o.x });
    for (let i = 0; i < NP; i++) {
      th.tx[i] = landX + Math.sin(i * 0.38 + ph) * 0.4 + (i / NP - 0.5) * lay;
      th.gy[i] = groundY + 0.05 + 0.3 * (0.5 + 0.5 * Math.cos(i * 0.76 + ph * 2));
      th.st[i] = 0;
    }
    return th;
  }

  function update(dt, time) {
    for (const th of threads) {
      if (!th.on) continue;
      th.age += dt;
      if (th.pop) {
        const T = th.pop.t, want = Math.min(NP, Math.floor((T / KNIT.time) * NP) + 1);
        while (th.n < want) {
          const i = th.n++;
          front((i / NP) * KNIT.time, th.pop.orb);
          th.px[i] = fp[0]; th.py[i] = fp[1]; th.vx[i] = (Math.random() - 0.5) * 1.2; th.vy[i] = -1.5;
        }
        if (T >= KNIT.time) th.pop = null;
        else { front(T, th.pop.orb); th.px[th.n - 1] = fp[0]; th.py[th.n - 1] = fp[1]; }
      }
      const free = th.pop ? th.n - 1 : th.n;
      let down = !th.pop;
      for (let i = 0; i < free; i++) {
        if (th.st[i]) {
          // lying on the ground: slides to a stop
          th.vx[i] *= Math.max(0, 1 - 9 * dt); th.px[i] += th.vx[i] * dt;
          continue;
        }
        down = false;
        const h = th.py[i] - th.gy[i];
        th.vy[i] -= 17 * dt; th.vy[i] *= 1 - Math.min(1, 1.25 * dt); th.vx[i] *= 1 - Math.min(1, 2.4 * dt);
        th.vx[i] += Math.sin(th.py[i] * 1.1 + time * 2.3 + th.ph) * 1.6 * dt;
        // high up the kinks from the rows straighten out; near the ground the thread heads for where it will lie
        const aimX = h < 3.5 ? th.tx[i] : th.x0 + (th.landX - th.x0) * 0.5;
        th.px[i] += (aimX - th.px[i]) * Math.min(1, (h < 3.5 ? 6 : 2.6) * dt);
        th.px[i] = clamp(th.px[i] + th.vx[i] * dt, minX, maxX); th.py[i] += th.vy[i] * dt;
        if (th.py[i] <= th.gy[i] && th.vy[i] <= 0) { th.py[i] = th.gy[i]; th.vy[i] = 0; th.st[i] = 1; }
      }
      th.down = down;
      if (down) th.rest += dt;
      th.alpha = 1 - clamp((th.rest - LINGER) / FADE, 0, 1);
      if (th.alpha <= 0 || th.age > 22) th.on = false;
    }
  }

  // knock the thread about near (x, y). Points that were lying down take off again
  // and come to rest a little further along.
  function kick(x, y, r, ix, iy) {
    let hit = 0;
    for (const th of threads) {
      if (!th.on) continue;
      const n = th.pop ? th.n - 1 : th.n, before = hit;
      for (let i = 0; i < n; i++) {
        const dx = th.px[i] - x, dy = th.py[i] - y, d2 = dx * dx + dy * dy;
        if (d2 > r * r) continue;
        const w = 1 - Math.sqrt(d2) / r, j = 1;
        th.vx[i] += ix * w * j; th.vy[i] = Math.max(th.vy[i], 0) + iy * w * j; th.st[i] = 0;
        th.tx[i] = clamp(th.tx[i] + ix * w * 0.22, minX + 0.3, maxX - 0.3);
        hit++;
      }
      if (hit > before) th.rest = Math.min(th.rest, LINGER - 2.5);
    }
    return hit;
  }

  const dir = new THREE.Vector3();
  function build() {
    camera.getWorldDirection(dir);
    for (const th of threads) {
      const base = th.slot * NP * 2;
      if (!th.on || th.n < 1) {
        if (th.shown) { for (let k = base * 4 + 3, e = (base + NP * 2) * 4; k < e; k += 4) col[k] = 0; th.shown = false; }
        continue;
      }
      th.shown = true;
      const n = th.n; let len = 0;
      for (let i = 0; i < NP; i++) {
        const k = Math.min(i, n - 1), a = Math.max(0, Math.min(k - 1, n - 1)), b = Math.min(k + 1, n - 1);
        const x = th.px[k], y = th.py[k];
        let tx = th.px[b] - th.px[a], ty = th.py[b] - th.py[a];
        const tl = Math.hypot(tx, ty);
        // sideways, as the camera sees it: tangent x view direction
        let sx = 0, sy = 0, sz = 0;
        if (tl > 1e-5 && i < n) {
          tx /= tl; ty /= tl;
          sx = ty * dir.z; sy = -tx * dir.z; sz = tx * dir.y - ty * dir.x;
          const sl = HALF / (Math.hypot(sx, sy, sz) || 1); sx *= sl; sy *= sl; sz *= sl;
        }
        if (i > 0 && i < n) len += Math.hypot(th.px[k] - th.px[k - 1], th.py[k] - th.py[k - 1]);
        const end = Math.min(1, i / 2.5, (n - 1 - i) / 1.5 + (th.pop ? 1 : 0));
        const v = (base + i * 2) * 3, c = (base + i * 2) * 4, u = (base + i * 2) * 2;
        pos[v] = x + sx; pos[v + 1] = y + sy; pos[v + 2] = th.z + sz; pos[v + 3] = x - sx; pos[v + 4] = y - sy; pos[v + 5] = th.z - sz;
        const al = i < n ? th.alpha * Math.max(0, end) : 0;
        col[c] = col[c + 4] = th.r; col[c + 1] = col[c + 5] = th.g; col[c + 2] = col[c + 6] = th.b; col[c + 3] = col[c + 7] = al;
        uv[u] = uv[u + 2] = len; uv[u + 1] = 1; uv[u + 3] = -1;
      }
    }
    aPos.needsUpdate = aCol.needsUpdate = aUv.needsUpdate = true;
  }

  // what the kitten might go for: the nearest thread it has not played with yet
  function prey(x) {
    let best = null, bd = 1e9;
    for (const th of threads) {
      if (!th.on || th.played || th.alpha < 0.7 || (th.down && th.rest > LINGER - 2)) continue;
      const d = Math.abs(th.landX - x);
      if (d < bd) { bd = d; best = th; }
    }
    return best;
  }
  // the lowest bit of thread still in the air, for the kitten to stare at
  function falling(out) {
    let low = 1e9;
    for (const th of threads) {
      if (!th.on || th.down) continue;
      const n = th.pop ? th.n - 1 : th.n;
      for (let i = 0; i < n; i++) if (!th.st[i] && th.py[i] < low) { low = th.py[i]; out[0] = th.px[i]; out[1] = th.py[i]; }
    }
    return low < 1e9;
  }
  function clear() { for (const th of threads) th.on = false; }

  return { spawn, update, kick, build, prey, falling, clear, threads };
}
