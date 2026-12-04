// The ending of a won game. Threads in all six colours come up out of the
// grass, fly to the middle of the board and wind themselves into one big ball
// of yarn. When the next game starts the ball unwinds and the threads leave
// through the top of the picture.
//
// Nothing here is simulated. Every thread is a fixed curve in three parts
// (up from the grass, round the ball, away into the sky) and what is drawn is
// the stretch of that curve between the thread's tail and its head.

import * as THREE from '../vendor/three.module.min.js';

const NT = 84, NP = 110;
const RISE = 1.5, WIND = 2.6, STAGGER = 2.4, LEAVE = 2.3;
const LIGHT = [-0.47, 0.66, 0.59];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

const VS = /* glsl */ `
attribute vec3 aCol; attribute vec2 aUv;
varying vec3 vCol; varying vec2 vUv;
void main(){ vCol=aCol; vUv=aUv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }
`;
const FS = /* glsl */ `
precision highp float;
varying vec3 vCol; varying vec2 vUv;
void main(){
  // two plies twisted together, as on the threads that fall from the orbs
  float ply=.5+.5*sin(vUv.x*40.+vUv.y*2.4);
  float round_=1.-vUv.y*vUv.y;
  float a=smoothstep(1.,.7,abs(vUv.y));
  if(a<.05) discard;
  gl_FragColor=vec4(vCol*(.58+.52*round_)*(.84+.26*ply),a);
}
`;

export function makeFinale({ scene, camera, palette, glowTex, cx, cy, radius, groundY, minX, maxX }) {
  const NV = NT * NP * 2, HALF = radius * 0.021;
  const pos = new Float32Array(NV * 3), col = new Float32Array(NV * 3), uv = new Float32Array(NV * 2);
  const idx = new Uint16Array(NT * (NP - 1) * 6);
  for (let t = 0, k = 0; t < NT; t++) for (let i = 0; i < NP - 1; i++) {
    const a = (t * NP + i) * 2;
    idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2; idx[k++] = a + 1; idx[k++] = a + 3; idx[k++] = a + 2;
  }
  const g = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3), aCol = new THREE.BufferAttribute(col, 3), aUv = new THREE.BufferAttribute(uv, 2);
  for (const a of [aPos, aCol, aUv]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', aPos); g.setAttribute('aCol', aCol); g.setAttribute('aUv', aUv); g.setIndex(new THREE.BufferAttribute(idx, 1));
  // The only thing in the game that uses the depth buffer: the threads on the
  // near side of the ball have to hide the ones on the far side.
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, blending: THREE.NoBlending, alphaToCoverage: true,
    depthTest: true, depthWrite: true, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 398.2; mesh.visible = false; scene.add(mesh);
  // a dark core, so the far side does not show through the gaps
  const core = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({ color: 0x17120f, transparent: true, blending: THREE.NoBlending, depthTest: true, depthWrite: true }));
  core.renderOrder = 398.1; core.visible = false; scene.add(core);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffdcae, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
  glow.renderOrder = 398; glow.visible = false; scene.add(glow);

  const S = { phase: 'off', t: 0, tl: 0, spin: 0, wound: 0, cy };
  const threads = [];

  function seed() {
    threads.length = 0;
    for (let i = 0; i < NT; i++) {
      // u is where the thread first touches the ball, v the way it sets off round it
      let u, v;
      do { u = new THREE.Vector3(rnd(-1, 1), rnd(-1, 0.3), rnd(-1, 1)); } while (u.lengthSq() > 1 || u.lengthSq() < 0.05);
      u.normalize();
      do { v = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); v.addScaledVector(u, -v.dot(u)); } while (v.lengthSq() < 0.05);
      v.normalize(); if (v.y < 0) v.negate();
      threads.push({
        c: palette[i % palette.length], r: radius * (0.8 + (0.2 * i) / NT), u, v, w: new THREE.Vector3().crossVectors(u, v),
        turns: rnd(2.2, 3.1), prec: rnd(-1.5, 1.5), x0: rnd(minX - 3, maxX + 3), z0: rnd(-1.6, 1.6), ph: rnd(0, 6.28),
        delay: (i / NT) * STAGGER + rnd(0, 0.35), drift: rnd(-1, 1), out: rnd(0, 0.45), head: 0, tail: 0, h0: 0, t0: 0, shown: false,
      });
    }
  }

  function start() {
    seed();
    Object.assign(S, { phase: 'weave', t: 0, tl: 0, spin: 0, wound: 0 });
    mesh.visible = core.visible = glow.visible = true;
  }
  // let go of the ball: every thread runs on along its curve and out of the top
  function release() {
    if (S.phase !== 'weave' && S.phase !== 'hold') return;
    for (const th of threads) { th.h0 = th.head; th.t0 = th.tail; if (th.head <= 0) th.h0 = th.t0 = 3; }
    S.phase = 'leave'; S.tl = 0;
  }
  function stop() { S.phase = 'off'; S.wound = 0; mesh.visible = core.visible = glow.visible = false; }

  function update(dt) {
    if (S.phase === 'off') return;
    S.t += dt; S.spin += dt * 0.32;
    let wound = 0, alive = false, all = true;
    for (const th of threads) {
      if (S.phase === 'leave') {
        const k = clamp((S.tl - th.out) / LEAVE, 0, 1), m = 3 * Math.pow(k, 1.7);
        th.head = Math.min(3, th.h0 + m); th.tail = Math.min(3, th.t0 + m);
      } else {
        const a = S.t - th.delay;
        th.head = a <= 0 ? 0 : a < RISE ? Math.pow(a / RISE, 1.5) : Math.min(2, 1 + (a - RISE) / WIND);
        th.tail = Math.max(0, th.head - 1);
        if (th.head < 2) all = false;
      }
      wound += clamp(th.head, 1, 2) - clamp(th.tail, 1, 2);
      if (th.tail < 3) alive = true;
    }
    S.wound = wound / NT;
    if (S.phase === 'weave' && all) S.phase = 'hold';
    if (S.phase === 'leave') { S.tl += dt; if (!alive) stop(); }
  }

  // ---- the curve
  const d = new THREE.Vector3(), E = new THREE.Vector3(), T0 = new THREE.Vector3(), L = new THREE.Vector3(), T1 = new THREE.Vector3();
  const A = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3();
  let cs = 1, sn = 0, R = 1, cyNow = cy;
  function spinY(v) { const x = v.x * cs + v.z * sn; v.z = -v.x * sn + v.z * cs; v.x = x; return v; }
  function windDir(th, q, out) {
    const a = q * th.turns * 6.2832, f = th.prec * q, ca = Math.cos(a), sa = Math.sin(a), cf = Math.cos(f), sf = Math.sin(f);
    out.set(
      ca * th.u.x + sa * (cf * th.v.x + sf * th.w.x),
      ca * th.u.y + sa * (cf * th.v.y + sf * th.w.y),
      ca * th.u.z + sa * (cf * th.v.z + sf * th.w.z));
    return spinY(out);
  }
  const P = new Float32Array(NP * 3), N = new Float32Array(NP * 3);
  function point(th, s, j) {
    const o = j * 3, t = S.t;
    let x, y, z, nx = 0, ny = 0, nz = 0;
    if (s <= 1) {
      const q = s, m = 1 - q, b0 = m * m * m, b1 = 3 * m * m * q, b2 = 3 * m * q * q, b3 = q * q * q, amp = Math.sin(q * Math.PI) * 0.45;
      x = b0 * A.x + b1 * P1.x + b2 * P2.x + b3 * E.x + Math.sin(q * 7 + th.ph + t * 1.7) * amp;
      y = b0 * A.y + b1 * P1.y + b2 * P2.y + b3 * E.y;
      z = b0 * A.z + b1 * P1.z + b2 * P2.z + b3 * E.z + Math.cos(q * 5 + th.ph * 1.3 + t * 1.3) * amp * 0.8;
    } else if (s <= 2) {
      windDir(th, s - 1, d);
      nx = d.x; ny = d.y; nz = d.z;
      x = cx + d.x * th.r * R; y = cyNow + d.y * th.r * R; z = d.z * th.r * R;
    } else {
      const q = s - 2;
      x = L.x + T1.x * 5 * q + th.drift * 7 * q * q + Math.sin(q * 8 + th.ph + t * 2.2) * 1.3 * q;
      y = L.y + T1.y * 5 * q + 3 * q + 46 * q * q;
      z = L.z + T1.z * 5 * q + Math.cos(q * 6 + th.ph + t * 1.5) * q;
    }
    P[o] = x; P[o + 1] = y; P[o + 2] = z; N[o] = nx; N[o + 1] = ny; N[o + 2] = nz;
  }

  function build() {
    if (S.phase === 'off') return;
    cs = Math.cos(S.spin); sn = Math.sin(S.spin);
    R = 1 + 0.014 * Math.sin(S.t * 1.3); cyNow = cy + Math.sin(S.t * 0.8) * 0.14; S.cy = cyNow;
    const grow = clamp((S.wound - 0.06) / 0.5, 0, 1), gs = grow * grow * (3 - 2 * grow);
    core.position.set(cx, cyNow, 0); core.scale.setScalar(Math.max(1e-3, radius * 0.785 * gs));
    glow.position.set(cx, cyNow, 0); glow.quaternion.copy(camera.quaternion); glow.scale.setScalar(radius * 6.5);
    glow.material.opacity = 0.42 * Math.min(1, S.wound * 1.4) * (0.85 + 0.15 * Math.sin(S.t * 1.1));
    const cam = camera.position;
    for (let ti = 0; ti < NT; ti++) {
      const th = threads[ti], base = ti * NP * 2;
      if (!(th.head > th.tail + 1e-3)) {
        if (th.shown) { pos.fill(0, base * 3, (base + NP * 2) * 3); th.shown = false; }
        continue;
      }
      th.shown = true;
      // where this thread meets the ball and where it leaves it, with the ball turned as it is now
      windDir(th, 0, d); E.set(cx + d.x * th.r * R, cyNow + d.y * th.r * R, d.z * th.r * R);
      spinY(T0.copy(th.v));
      windDir(th, 1, d); L.set(cx + d.x * th.r * R, cyNow + d.y * th.r * R, d.z * th.r * R);
      windDir(th, 0.99, T1); T1.subVectors(d, T1).normalize();
      A.set(th.x0, groundY, th.z0);
      const dist = A.distanceTo(E);
      P1.set(A.x, A.y + dist * 0.5, A.z); P2.copy(E).addScaledVector(T0, -dist * 0.35);

      for (let j = 0; j < NP; j++) point(th, th.tail + ((th.head - th.tail) * j) / (NP - 1), j);
      let len = 0;
      for (let j = 0; j < NP; j++) {
        const o = j * 3, a = Math.max(0, j - 1) * 3, b = Math.min(NP - 1, j + 1) * 3;
        const tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2];
        const x = P[o], y = P[o + 1], z = P[o + 2];
        let nx = N[o], ny = N[o + 1], nz = N[o + 2], shade = 1;
        if (nx || ny || nz) shade = 0.4 + 0.78 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        // on the ball the thread lies flat against it; in the air it faces the camera
        else { nx = x - cam.x; ny = y - cam.y; nz = z - cam.z; }
        let sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx;
        const hw = (HALF * Math.min(1, j / 3, (NP - 1 - j) / 3)) / (Math.hypot(sx, sy, sz) || 1);
        sx *= hw; sy *= hw; sz *= hw;
        if (j) len += Math.hypot(x - P[o - 3], y - P[o - 2], z - P[o - 1]);
        const v = (base + j * 2) * 3, w = (base + j * 2) * 2;
        pos[v] = x + sx; pos[v + 1] = y + sy; pos[v + 2] = z + sz; pos[v + 3] = x - sx; pos[v + 4] = y - sy; pos[v + 5] = z - sz;
        col[v] = col[v + 3] = th.c.x * shade; col[v + 1] = col[v + 4] = th.c.y * shade; col[v + 2] = col[v + 5] = th.c.z * shade;
        uv[w] = uv[w + 2] = len; uv[w + 1] = 1; uv[w + 3] = -1;
      }
    }
    aPos.needsUpdate = aCol.needsUpdate = aUv.needsUpdate = true;
  }

  return { start, release, stop, update, build, state: S, cx, radius };
}
