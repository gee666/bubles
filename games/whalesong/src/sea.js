// The sea around the well.
//
// The water and the sky are one fragment shader on its own canvas, drawn at a
// low resolution because everything in it is soft. Over that, on the 2D
// canvas: the moon, the island with its lighthouse, rocks and standing stones
// painted once per screen size, and the things that move: kelp, jellyfish,
// fish, bubbles, the whale, and the lights that rise from cleared rows and
// stay in the sky as stars.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// the water changes colour with every level: near the surface, the middle, the deep
const TIDES = [
  [[0.05, 0.27, 0.34], [0.03, 0.11, 0.25], [0.022, 0.028, 0.1]],
  [[0.07, 0.2, 0.42], [0.05, 0.09, 0.3], [0.03, 0.022, 0.12]],
  [[0.2, 0.16, 0.42], [0.12, 0.07, 0.28], [0.045, 0.02, 0.11]],
  [[0.04, 0.3, 0.26], [0.02, 0.14, 0.19], [0.012, 0.04, 0.08]],
  [[0.3, 0.17, 0.33], [0.15, 0.08, 0.25], [0.05, 0.022, 0.1]],
  [[0.21, 0.27, 0.25], [0.06, 0.13, 0.21], [0.022, 0.035, 0.09]],
];

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform float uT, uSurf, uFlare, uSong; uniform vec2 uMoon, uWhale; uniform vec3 uTop, uMid, uDeep;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return s; }
void main(){
  vec2 p = gl_FragCoord.xy / uRes; float y = 1. - p.y, asp = uRes.x / uRes.y; vec2 q = vec2(p.x * asp, y);
  vec2 moon = vec2(uMoon.x * asp, uMoon.y);
  float wave = sin(q.x * 9. + uT * .6) * .0035 + sin(q.x * 23. - uT * .9) * .0018;
  vec3 col;
  if (y < uSurf + wave) {
    // the night sky, a little lighter towards the water
    float h = y / max(uSurf, .001);
    col = mix(vec3(.022, .03, .085), mix(vec3(.05, .1, .2), uTop * .8, .45), pow(h, 1.5));
    float au = fbm(vec2(q.x * 1.4 + uT * .015, y * 7. - uT * .02));
    col += mix(vec3(.08, .3, .24), vec3(.22, .14, .34), noise(vec2(q.x * .8 - uT * .01, 2.))) * smoothstep(.48, .8, au) * (1. - h * .6) * .42;
    float d = distance(q, moon);
    col += vec3(.75, .8, .62) * (.05 / (1. + d * d * 260.) + .1 / (1. + d * d * 30.)) ;
  } else {
    float dp = (y - uSurf) / (1. - uSurf);
    col = mix(uTop, uMid, smoothstep(0., .42, dp)); col = mix(col, uDeep, smoothstep(.32, 1., dp));
    // slow currents, laid on in a few flat washes like paint
    vec2 w = q * vec2(1.9, 2.8); w += vec2(fbm(w + uT * .028), fbm(w + 7.3 - uT * .022)) * 1.1;
    float n = fbm(w);
    float wash = smoothstep(.4, .44, n) * .4 + smoothstep(.52, .55, n) * .35 + smoothstep(.63, .66, n) * .25;
    col += (wash - .4) * mix(uTop, vec3(.1, .22, .26), .5) * .34 * (1. - dp * .55);
    // moonlight falling through the water in shafts
    vec2 dv = q - vec2(moon.x, uSurf - .3); float ang = atan(dv.x, dv.y);
    float rays = noise(vec2(ang * 13. + uT * .045, uT * .06)) * noise(vec2(ang * 31. - uT * .035, 3.));
    col += mix(uTop, vec3(.4, .7, .66), .6) * smoothstep(.14, .55, rays) * (1. - dp) * (1. - dp) * .5;
    // wide rings of colour that drift, one inside the other
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 c = vec2(asp * (.2 + .3 * fi) + sin(uT * .021 + fi * 2.1) * .12, uSurf + .3 + .22 * fi + cos(uT * .017 + fi) * .06);
      float d = distance(q, c), R = .34 + .08 * fi;
      float ring = .5 + .5 * sin(d * 54. - uT * .22 + fi);
      col += mix(uTop, vec3(.3, .5, .55), .4) * smoothstep(.45, .55, ring) * smoothstep(R, R * .2, d) * .06;
    }
    // the song goes out from the whale in rings
    float dw = distance(q, vec2(uWhale.x * asp, uWhale.y));
    col += vec3(.3, .75, .7) * uSong * (.5 + .5 * sin(dw * 46. - uT * 7.)) * exp(-dw * 2.6) * .3;
    col += mix(uTop, vec3(.5, .85, .8), .6) * exp(-(y - uSurf - wave) * 70.) * .5;
    col += vec3(.25, .5, .5) * uFlare * (1. - dp) * .35;
  }
  vec2 v = p - .5; col *= 1. - dot(v, v) * .7;
  col += (hash(gl_FragCoord.xy + fract(uT) * 17.) - .5) * .018;
  gl_FragColor = vec4(col, 1.);
}`;

function blob(g, cx, cy, rx, ry, rng, wob = 0.12, n = 10) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU, k = 1 + (rng() - 0.5) * 2 * wob; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = pts[i % n], b = pts[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if (i) g.quadraticCurveTo(a[0], a[1], mx, my); else g.moveTo(mx, my);
  }
  g.closePath();
}

// Fills the current shape and lays blooms of lighter and darker paint inside it.
function wash(g, pathFn, fill, rng, box, o = {}) {
  g.save(); pathFn(g); g.fillStyle = fill; g.fill(); g.clip();
  const [bx, by, bw, bh] = box, a = o.a || 0.08;
  for (let i = 0; i < (o.n || 7); i++) {
    const x = bx + rng() * bw, y = by + rng() * bh, r = (0.2 + rng() * 0.4) * Math.max(bw, bh), gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rng() < 0.5 ? `rgba(190,235,240,${a})` : `rgba(2,5,18,${a * 1.8})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(bx - r, by - r, bw + 2 * r, bh + 2 * r);
  }
  if (o.lit) {
    const gr = g.createLinearGradient(0, by, 0, by + bh * 0.7);
    gr.addColorStop(0, `rgba(170,230,235,${o.lit})`); gr.addColorStop(1, 'rgba(170,230,235,0)');
    g.fillStyle = gr; g.fillRect(bx, by, bw, bh);
  }
  g.restore();
  if (o.edge) { pathFn(g); g.strokeStyle = o.edge; g.lineWidth = o.lw || 1.5; g.stroke(); }
}

function spiralPath(g, cx, cy, r, turns, a0, dir = 1) {
  const n = Math.ceil(turns * 18);
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = a0 + dir * u * turns * TAU, rr = r * (1 - u);
    if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
}

// the whale's outline: [place along the body, back, belly], as parts of its length
const WHALE = [[0, 0.02, 0.028], [0.03, 0.06, 0.078], [0.1, 0.098, 0.128], [0.2, 0.12, 0.152], [0.32, 0.128, 0.15], [0.45, 0.116, 0.124], [0.58, 0.093, 0.088], [0.7, 0.068, 0.056], [0.82, 0.044, 0.033], [0.92, 0.027, 0.02], [1, 0.02, 0.015]];
function whaleProfile(s, j) {
  for (let i = 1; i < WHALE.length; i++) if (s <= WHALE[i][0]) { const a = WHALE[i - 1], b = WHALE[i]; return lerp(a[j], b[j], ease((s - a[0]) / (b[0] - a[0]))); }
  return WHALE[WHALE.length - 1][j];
}

export function createSea(bgCanvas) {
  let L = null, W = 0, H = 0, dpr = 1, time = 0;
  let back = null, front = null, frontY = 0, moonSprite = null, glowSprite = null;
  let carvings = [], lamps = [], kelpBack = [], kelpFront = [], jellies = [], fish = [], plankton = [], bubbles = [], motes = [], rings = [], stars = [], clouds = [];
  let lampPos = null, level = 0, tide = TIDES[0].map((c) => c.slice()), flare = 0, song = 0;
  let whale = null, farWhale = null, farIn = 40 + Math.random() * 30, creatures = 1;
  const earned = [];

  // ----------------------------------------------------------- the shader
  let gl = null, prog = null, uni = {};
  try {
    gl = bgCanvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (gl) {
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['uRes', 'uT', 'uSurf', 'uFlare', 'uSong', 'uMoon', 'uWhale', 'uTop', 'uMid', 'uDeep']) uni[n] = gl.getUniformLocation(prog, n);
    }
  } catch (e) { console.warn('Whalesong: no shader, the water is drawn plain.', e); gl = null; }

  function drawWater() {
    if (!gl) return;
    gl.viewport(0, 0, bgCanvas.width, bgCanvas.height);
    gl.uniform2f(uni.uRes, bgCanvas.width, bgCanvas.height);
    gl.uniform1f(uni.uT, time % 3600); gl.uniform1f(uni.uSurf, L.surf / H); gl.uniform1f(uni.uFlare, flare); gl.uniform1f(uni.uSong, song);
    gl.uniform2f(uni.uMoon, L.moon.x / W, L.moon.y / H);
    gl.uniform2f(uni.uWhale, whale ? whale.x / W : 0.5, whale ? whale.y / H : 0.5);
    gl.uniform3fv(uni.uTop, tide[0]); gl.uniform3fv(uni.uMid, tide[1]); gl.uniform3fv(uni.uDeep, tide[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // without WebGL the water is a plain gradient on the 2D canvas
  function plainWater(g) {
    const c = (v) => `rgb(${v.map((x) => Math.round(x * 255)).join(',')})`, gr = g.createLinearGradient(0, 0, 0, H), s = L.surf / H;
    gr.addColorStop(0, '#060818'); gr.addColorStop(Math.max(0, s - 0.001), '#0d1a33'); gr.addColorStop(s, c(tide[0])); gr.addColorStop(s + (1 - s) * 0.45, c(tide[1])); gr.addColorStop(1, c(tide[2]));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }

  // ----------------------------------------------------------- painted once
  function layer(w, h) {
    const cv = document.createElement('canvas'); cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    return [cv, g];
  }

  function standingStone(g, rng, x, base, w, h, lean, far) {
    const path = (c) => {
      c.beginPath(); c.moveTo(x - w / 2, base + 4);
      c.bezierCurveTo(x - w * 0.62 + lean * 0.3, base - h * 0.5, x - w * 0.5 + lean, base - h * 0.98, x + lean, base - h);
      c.bezierCurveTo(x + w * 0.5 + lean, base - h * 0.98, x + w * 0.66 + lean * 0.3, base - h * 0.45, x + w / 2, base + 4);
      c.closePath();
    };
    wash(g, path, far ? 'rgba(96,140,170,.2)' : 'rgba(20,38,66,.94)', rng, [x - w, base - h, w * 2, h], { a: far ? 0.05 : 0.1, lit: far ? 0.08 : 0.2, edge: far ? null : 'rgba(150,215,225,.2)' });
    if (!far) {
      const n = 1 + ((h / (w * 1.5)) | 0);
      for (let i = 0; i < n; i++) {
        const cy = base - h * (0.78 - i * 0.62 / n), r = w * (0.3 - i * 0.03), c = { x: x + lean * (0.8 - i * 0.5 / n), y: cy, r, turns: 2.1, a0: rng() * TAU, dir: rng() < 0.5 ? 1 : -1, ph: rng() * TAU };
        carvings.push(c);
        g.strokeStyle = 'rgba(160,230,235,.2)'; g.lineWidth = Math.max(1, r * 0.13); g.lineCap = 'round';
        spiralPath(g, c.x, c.y, c.r, c.turns, c.a0, c.dir); g.stroke();
      }
    }
  }

  function cairn(g, rng, x, base, w, n, far) {
    let y = base;
    for (let i = 0; i < n; i++) {
      const rw = w * (1 - i * 0.16) * (0.9 + rng() * 0.2), rh = rw * (0.42 + rng() * 0.12), cx = x + (rng() - 0.5) * w * 0.12;
      y -= rh * 0.82;
      wash(g, (c) => blob(c, cx, y, rw / 2, rh / 2, seeded(i * 7 + x), 0.07, 9), far ? 'rgba(96,140,170,.18)' : `rgba(${22 + i * 3},${42 + i * 4},${72 + i * 4},.94)`, rng, [cx - rw / 2, y - rh / 2, rw, rh], { a: 0.08, lit: far ? 0.06 : 0.22, n: 4, edge: far ? null : 'rgba(150,215,225,.18)' });
      y -= rh * 0.1;
    }
  }

  function arch(g, rng, x, base, w, h, far) {
    const path = (c) => {
      c.beginPath(); c.moveTo(x - w / 2, base + 4);
      c.bezierCurveTo(x - w * 0.55, base - h * 0.9, x - w * 0.3, base - h * 1.05, x, base - h);
      c.bezierCurveTo(x + w * 0.36, base - h * 1.02, x + w * 0.56, base - h * 0.7, x + w / 2, base + 4);
      c.lineTo(x + w * 0.2, base + 4);
      c.bezierCurveTo(x + w * 0.22, base - h * 0.5, x + w * 0.12, base - h * 0.66, x - w * 0.02, base - h * 0.66);
      c.bezierCurveTo(x - w * 0.18, base - h * 0.66, x - w * 0.22, base - h * 0.4, x - w * 0.2, base + 4);
      c.closePath();
    };
    wash(g, path, far ? 'rgba(96,140,170,.16)' : 'rgba(18,34,60,.94)', rng, [x - w / 2, base - h, w, h], { a: 0.07, lit: far ? 0.07 : 0.18, edge: far ? null : 'rgba(150,215,225,.16)' });
  }

  function coral(g, rng, x, base, h, hue) {
    // round heads on thin stalks
    const n = 2 + ((rng() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const hh = h * (0.5 + rng() * 0.5), dx = (i - (n - 1) / 2) * h * 0.3 + (rng() - 0.5) * h * 0.1, r = h * (0.13 + rng() * 0.09), tx = x + dx * 1.3, ty = base - hh;
      g.strokeStyle = `hsla(${hue},40%,42%,.85)`; g.lineWidth = Math.max(1.2, h * 0.035); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + dx * 0.4, base + 3); g.quadraticCurveTo(x + dx * 0.4, base - hh * 0.5, tx, ty); g.stroke();
      g.fillStyle = `hsla(${hue},48%,46%,.92)`; g.beginPath(); g.arc(tx, ty, r, 0, TAU); g.fill();
      g.strokeStyle = `hsla(${hue},70%,78%,.45)`; g.lineWidth = Math.max(0.8, r * 0.12);
      g.beginPath(); g.arc(tx, ty, r * 0.62, 0, TAU); g.stroke();
      g.beginPath(); g.arc(tx, ty, r * 0.25, 0, TAU); g.stroke();
    }
  }

  function fan(g, rng, x, base, h, hue) {
    g.strokeStyle = `hsla(${hue},45%,48%,.8)`; g.lineCap = 'round';
    const twig = (px, py, a, len, d) => {
      const ex = px + Math.sin(a) * len, ey = py - Math.cos(a) * len;
      g.lineWidth = Math.max(0.8, h * 0.012 * (5 - d)); g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.sin(a) * len * 0.5 + Math.cos(a) * len * 0.12, py - Math.cos(a) * len * 0.5, ex, ey); g.stroke();
      if (d < 4) { twig(ex, ey, a - 0.3 - rng() * 0.25, len * 0.72, d + 1); twig(ex, ey, a + 0.3 + rng() * 0.25, len * 0.72, d + 1); }
      else { g.fillStyle = `hsla(${hue},70%,74%,.7)`; g.beginPath(); g.arc(ex, ey, Math.max(1, h * 0.018), 0, TAU); g.fill(); }
    };
    twig(x, base + 3, (rng() - 0.5) * 0.2, h * 0.36, 1);
  }

  function shell(g, x, y, r, a) {
    g.fillStyle = 'rgba(232,206,176,.8)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(90,60,70,.7)'; g.lineWidth = Math.max(0.8, r * 0.16); g.lineCap = 'round';
    spiralPath(g, x, y, r * 0.85, 1.6, a, 1); g.stroke();
  }

  function paint() {
    const cs = L.cs, floor = L.floor, rng = seeded(7 + (L.land ? 1 : 0));
    carvings = []; lamps = [];
    let g;
    [back, g] = layer(W, H);
    const inWell = (x, pad = cs) => x > L.bx - pad && x < L.bx + L.bw + pad;
    const U = L.land ? Math.min(H * 0.1, cs * 3) : cs * 2.1;

    // far hills and stones, pale with distance
    g.fillStyle = 'rgba(86,130,160,.13)'; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, floor - U * 1.1 - Math.sin(x / W * 5 + 1) * U * 0.7 - Math.sin(x / W * 13) * U * 0.25);
    g.lineTo(W, H); g.fill();
    for (let i = 0; i < 6; i++) {
      const x = W * (0.06 + 0.88 * (i + rng() * 0.6) / 6), kind = rng();
      if (kind < 0.4) standingStone(g, rng, x, floor - U * 0.5, U * (0.5 + rng() * 0.3), U * (1.6 + rng() * 1.6), (rng() - 0.5) * U * 0.3, true);
      else if (kind < 0.7) cairn(g, rng, x, floor - U * 0.4, U * (0.9 + rng() * 0.5), 3 + ((rng() * 3) | 0), true);
      else arch(g, rng, x, floor - U * 0.4, U * (2 + rng()), U * (2 + rng() * 1.4), true);
    }
    g.fillStyle = 'rgba(40,74,104,.4)'; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W + 20; x += 20) g.lineTo(x, floor - U * 0.35 - Math.sin(x / W * 7 + 4) * U * 0.3 - Math.sin(x / W * 19 + 1) * U * 0.1);
    g.lineTo(W, H); g.fill();

    // near things: a ring of standing stones broken by the well, a cairn, an arch
    const spots = L.land ? [0.07, 0.17, 0.27, 0.74, 0.84, 0.94] : [0.1, 0.3, 0.5, 0.7, 0.9];
    spots.forEach((f, i) => {
      const x = W * f + (rng() - 0.5) * U * 0.4, kind = L.land ? [0, 2, 0, 1, 0, 0][i] : [0, 1, 0, 2, 0][i], h = U * (2.2 + rng() * 1.8);
      if (kind === 0) standingStone(g, rng, x, floor, U * (0.72 + rng() * 0.3), h, (rng() - 0.5) * U * 0.34, false);
      else if (kind === 1) cairn(g, rng, x, floor + 2, U * (1.2 + rng() * 0.3), 4 + ((rng() * 2) | 0), false);
      else arch(g, rng, x, floor, U * 2.6, U * 2.5, false);
    });
    // growth on the sea bed behind the well
    const hues = [350, 20, 290, 168, 44];
    for (let i = 0; i < (L.land ? 16 : 9); i++) {
      const x = W * (0.03 + 0.94 * rng()), h = U * (0.7 + rng() * 0.9), hue = hues[(rng() * hues.length) | 0];
      if (rng() < 0.55) coral(g, rng, x, floor, h, hue); else fan(g, rng, x, floor, h * 1.5, hue);
    }
    // lamp flowers: their light is drawn every frame
    for (let i = 0; i < (L.land ? 7 : 4); i++) {
      const x = W * (0.05 + 0.9 * (i + rng() * 0.7) / (L.land ? 7 : 4)), h = U * (0.8 + rng() * 0.8), bend = (rng() - 0.5) * U * 0.5, r = U * (0.1 + rng() * 0.05);
      g.strokeStyle = 'rgba(70,130,140,.85)'; g.lineWidth = Math.max(1.2, U * 0.035); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, floor + 3); g.quadraticCurveTo(x, floor - h * 0.6, x + bend, floor - h); g.stroke();
      g.fillStyle = 'rgba(255,226,160,.95)'; g.beginPath(); g.arc(x + bend, floor - h, r, 0, TAU); g.fill();
      lamps.push({ x: x + bend, y: floor - h, r, ph: rng() * TAU, hue: rng() < 0.6 ? 44 : 172 });
    }

    // the island: a rock, a lighthouse, a cottage with a lit window
    const s = L.isle.s, ix = L.isle.x, iy = L.surf + s * 0.06;
    wash(g, (c) => { c.beginPath(); c.moveTo(ix - s * 1.5, iy); c.bezierCurveTo(ix - s * 1.2, iy - s * 0.62, ix - s * 0.3, iy - s * 0.7, ix + s * 0.1, iy - s * 0.55); c.bezierCurveTo(ix + s * 0.7, iy - s * 0.58, ix + s * 1.3, iy - s * 0.3, ix + s * 1.6, iy); c.closePath(); },
      '#111d38', rng, [ix - s * 1.5, iy - s * 0.7, s * 3.1, s * 0.7], { a: 0.1, lit: 0.16, edge: 'rgba(150,200,220,.22)', lw: 1 });
    const tx = ix - s * 0.45, tb = iy - s * 0.6, th = s * 1.25, tw = s * 0.3;
    g.fillStyle = '#d9d2c2'; g.beginPath(); g.moveTo(tx - tw / 2, tb); g.lineTo(tx - tw * 0.34, tb - th); g.lineTo(tx + tw * 0.34, tb - th); g.lineTo(tx + tw / 2, tb); g.closePath(); g.fill();
    g.save(); g.clip();
    g.fillStyle = '#a8534a'; g.fillRect(tx - tw, tb - th * 0.72, tw * 2, th * 0.2); g.fillRect(tx - tw, tb - th * 0.3, tw * 2, th * 0.2);
    const sh = g.createLinearGradient(tx - tw / 2, 0, tx + tw / 2, 0); sh.addColorStop(0, 'rgba(8,14,40,.05)'); sh.addColorStop(1, 'rgba(8,14,40,.6)');
    g.fillStyle = sh; g.fillRect(tx - tw, tb - th, tw * 2, th);
    g.restore();
    g.fillStyle = '#16233f'; g.fillRect(tx - tw * 0.46, tb - th - s * 0.04, tw * 0.92, s * 0.05);
    g.fillStyle = '#ffe9a8'; g.fillRect(tx - tw * 0.26, tb - th - s * 0.2, tw * 0.52, s * 0.17);
    g.fillStyle = '#16233f'; g.beginPath(); g.moveTo(tx - tw * 0.42, tb - th - s * 0.2); g.quadraticCurveTo(tx, tb - th - s * 0.44, tx + tw * 0.42, tb - th - s * 0.2); g.closePath(); g.fill();
    lampPos = { x: tx, y: tb - th - s * 0.12, s };
    const hx = ix + s * 0.42, hb = iy - s * 0.5, hw = s * 0.62, hh = s * 0.3;
    g.fillStyle = '#c9c0ad'; g.fillRect(hx - hw / 2, hb - hh, hw, hh + s * 0.06);
    g.fillStyle = '#3a2a3c'; g.beginPath(); g.moveTo(hx - hw * 0.62, hb - hh); g.quadraticCurveTo(hx, hb - hh - s * 0.42, hx + hw * 0.62, hb - hh); g.closePath(); g.fill();
    g.fillStyle = '#3a2a3c'; g.fillRect(hx + hw * 0.2, hb - hh - s * 0.3, s * 0.09, s * 0.2);
    g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(hx - hw * 0.2, hb - hh * 0.45, s * 0.07, 0, TAU); g.fill();
    g.fillStyle = '#5a3a36'; g.beginPath(); g.arc(hx + hw * 0.2, hb - hh * 0.3, s * 0.085, Math.PI, 0); g.lineTo(hx + hw * 0.2 + s * 0.085, hb + s * 0.06); g.lineTo(hx + hw * 0.2 - s * 0.085, hb + s * 0.06); g.fill();
    lampPos.win = { x: hx - hw * 0.2, y: hb - hh * 0.45 };

    // the sea bed in front: two dunes, pebbles and shells
    frontY = floor - cs * 0.4;
    [front, g] = layer(W, H - frontY);
    g.translate(0, -frontY);
    const dune = (y0, amp, f, ph) => (c) => { c.beginPath(); c.moveTo(-5, H + 5); for (let x = -5; x <= W + 20; x += 16) c.lineTo(x, y0 + Math.sin(x / W * f + ph) * amp + Math.sin(x / W * f * 2.6 + ph) * amp * 0.3); c.lineTo(W + 20, H + 5); c.closePath(); };
    const bedH = H - floor;
    wash(g, dune(floor + bedH * 0.1, bedH * 0.08, 6, 1), '#122a45', rng, [0, floor, W, bedH], { a: 0.08, n: 9, lit: 0.12, edge: 'rgba(150,215,225,.28)' });
    wash(g, dune(floor + bedH * 0.5, bedH * 0.1, 9, 3), '#0b1930', rng, [0, floor + bedH * 0.4, W, bedH * 0.6], { a: 0.07, n: 6, edge: 'rgba(140,200,215,.14)' });
    for (let i = 0; i < W / 26; i++) {
      const x = rng() * W, y = floor + bedH * (0.3 + rng() * 0.6), r = Math.max(1.5, bedH * (0.03 + rng() * 0.05));
      if (rng() < 0.2) shell(g, x, y, r * 1.5, rng() * TAU);
      else { g.fillStyle = `rgba(${90 + rng() * 60},${130 + rng() * 50},${160 + rng() * 40},.35)`; g.beginPath(); g.ellipse(x, y, r * 1.4, r, 0, 0, TAU); g.fill(); }
    }

    // kelp grows where it will not cover the well
    kelpBack = []; kelpFront = [];
    const room = (L.W - L.bw) / 2;
    for (let i = 0; i < (L.land ? 12 : 6); i++) kelpBack.push({ x: W * (0.02 + 0.96 * rng()), len: (floor - L.surf) * (0.25 + rng() * 0.4), w: cs * (0.3 + rng() * 0.25), ph: rng() * TAU, sp: 0.4 + rng() * 0.3, hue: 150 + rng() * 40, a: 0.5 });
    if (room > cs * 3) for (let i = 0; i < 6; i++) {
      const left = i % 2 === 0, x = left ? rng() * (room - cs * 2.2) * 0.6 : W - rng() * (room - cs * 2.2) * 0.6;
      kelpFront.push({ x, len: (H - L.surf) * (0.3 + rng() * 0.35), w: cs * (0.45 + rng() * 0.35), ph: rng() * TAU, sp: 0.35 + rng() * 0.25, hue: 165 + rng() * 30, a: 0.95 });
    }

    // moon: a pale disc with rings inside it
    const mr = L.moon.r;
    const mc = document.createElement('canvas'); mc.width = mc.height = Math.ceil(mr * 2.4 * dpr);
    const mg = mc.getContext('2d'); mg.scale(dpr, dpr); mg.translate(mr * 1.2, mr * 1.2);
    wash(mg, (c) => { c.beginPath(); c.arc(0, 0, mr, 0, TAU); }, '#f2ecd0', seeded(3), [-mr, -mr, mr * 2, mr * 2], { a: 0.1, n: 5 });
    mg.strokeStyle = 'rgba(160,150,120,.35)'; mg.lineWidth = Math.max(0.7, mr * 0.04);
    for (const k of [0.74, 0.5, 0.26]) { mg.beginPath(); mg.arc(mr * (1 - k) * 0.3, -mr * (1 - k) * 0.2, mr * k, 0, TAU); mg.stroke(); }
    moonSprite = mc;

    const gc = document.createElement('canvas'); gc.width = gc.height = 64;
    const gg = gc.getContext('2d'), gr = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64);
    glowSprite = gc;
  }

  function populate() {
    const rng = seeded(21), cs = L.cs, top = L.surf + cs * 2, bottom = L.floor - cs * 2;
    jellies = [];
    for (let i = 0; i < 9; i++) jellies.push({ hx: W * rng(), hy: lerp(top, bottom, 0.1 + rng() * 0.7), r: cs * (0.45 + rng() * 0.5), ph: rng() * TAU, sp: 0.5 + rng() * 0.3, hue: [320, 178, 44, 270, 200][i % 5], dx: W * (0.03 + rng() * 0.05), dy: cs * (1 + rng() * 2) });
    fish = [];
    for (let s = 0; s < 3; s++) {
      const n = 9 + ((rng() * 6) | 0), school = { cx: W * (0.3 + rng() * 0.4), cy: lerp(top, bottom, 0.2 + rng() * 0.6), rx: W * (0.35 + rng() * 0.2), ry: (bottom - top) * (0.1 + rng() * 0.12), a: rng() * TAU, b: rng() * TAU, sp: 0.07 + rng() * 0.05, hue: [44, 178, 12][s], list: [] };
      for (let i = 0; i < n; i++) school.list.push({ lag: i * 0.16 + rng() * 0.1, ox: (rng() - 0.5) * cs * 1.6, oy: (rng() - 0.5) * cs * 1.8, s: cs * (0.24 + rng() * 0.14), ph: rng() * TAU });
      fish.push(school);
    }
    plankton = [];
    for (let i = 0; i < 46; i++) plankton.push({ x: rng() * W, y: lerp(L.surf, H, rng()), s: 0.6 + rng() * 1.3, ph: rng() * TAU, vy: 2 + rng() * 5 });
    stars = [];
    for (let i = 0; i < Math.max(8, Math.round(W * L.surf / 5200)); i++) stars.push({ x: rng() * W, y: rng() * L.surf * 0.86, s: 0.6 + rng() * 1.1, ph: rng() * TAU });
    clouds = [];
    for (let i = 0; i < 3; i++) clouds.push({ x: rng() * W, y: L.surf * (0.2 + rng() * 0.45), s: L.surf * (0.14 + rng() * 0.1), v: 2 + rng() * 3 });
    // lights already earned keep their place in the sky, as a part of its width and height
    for (const e of earned) { e.x = e.fx * W; e.y = e.fy * L.surf; }
  }

  // ----------------------------------------------------------- moving things
  function drawKelp(g, k, t, far) {
    const n = 12, seg = k.len / n, L1 = [], R1 = [];
    let x = k.x, y = L.floor + 4, a = 0;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      a = (Math.sin(t * k.sp + k.ph - u * 2.6) * 0.34 + Math.sin(t * k.sp * 0.43 + k.ph * 2) * 0.2) * Math.pow(u, 0.8);
      const w = k.w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88))) * (1 - u * 0.5), nx = Math.cos(a), ny = Math.sin(a);
      L1.push([x - nx * w / 2, y - ny * w / 2]); R1.push([x + nx * w / 2, y + ny * w / 2]);
      x += Math.sin(a) * seg; y -= Math.cos(a) * seg;
    }
    g.beginPath(); g.moveTo(L1[0][0], L1[0][1]);
    for (let i = 1; i <= n; i++) g.lineTo(L1[i][0], L1[i][1]);
    g.quadraticCurveTo(x, y, R1[n][0], R1[n][1]);
    for (let i = n - 1; i >= 0; i--) g.lineTo(R1[i][0], R1[i][1]);
    g.closePath();
    g.fillStyle = far ? `hsla(${k.hue},35%,34%,${k.a})` : `hsla(${k.hue},45%,13%,${k.a})`; g.fill();
    g.strokeStyle = far ? `hsla(${k.hue},50%,60%,.28)` : `hsla(${k.hue},60%,55%,.3)`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(k.x, L.floor + 4);
    for (let i = 1; i <= n; i++) g.lineTo((L1[i][0] + R1[i][0]) / 2, (L1[i][1] + R1[i][1]) / 2);
    g.stroke();
  }

  function drawJelly(g, j, t) {
    const beat = (t * j.sp + j.ph) % TAU, squeeze = Math.pow(Math.max(0, Math.sin(beat)), 3);
    const x = j.hx + Math.sin(t * 0.07 + j.ph) * j.dx, y = j.hy + Math.sin(t * 0.11 + j.ph * 1.7) * j.dy - squeeze * j.r * 0.25;
    const rx = j.r * (1 - squeeze * 0.16), ry = j.r * (0.8 + squeeze * 0.14), lit = 0.5 + 0.5 * Math.sin(t * 0.8 + j.ph) + song * 0.8;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.1 + lit * 0.09;
    g.drawImage(glowSprite, x - j.r * 2.6, y - j.r * 2.8, j.r * 5.2, j.r * 5.2);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // trailing threads
    g.strokeStyle = `hsla(${j.hue},70%,80%,.34)`; g.lineWidth = Math.max(0.7, j.r * 0.05); g.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = x + (i - 2) * rx * 0.36;
      g.beginPath(); g.moveTo(bx, y);
      for (let s = 1; s <= 7; s++) g.lineTo(bx + Math.sin(t * 1.3 + j.ph + i * 1.3 - s * 0.7) * j.r * 0.12 * s * 0.5, y + s * j.r * (0.3 + (i % 2) * 0.06) * (1 - squeeze * 0.15));
      g.stroke();
    }
    g.beginPath(); g.moveTo(x - rx, y);
    g.bezierCurveTo(x - rx, y - ry * 1.35, x + rx, y - ry * 1.35, x + rx, y);
    for (let i = 0; i < 4; i++) { const x1 = x + rx - (i + 1) * rx * 0.5; g.quadraticCurveTo(x1 + rx * 0.25, y + ry * 0.2, x1, y); }
    g.closePath();
    g.fillStyle = `hsla(${j.hue},65%,72%,${0.26 + lit * 0.08})`; g.fill();
    g.strokeStyle = `hsla(${j.hue},80%,86%,.6)`; g.lineWidth = Math.max(0.8, j.r * 0.06); g.stroke();
    g.strokeStyle = `hsla(${j.hue},80%,90%,.35)`;
    g.beginPath(); g.moveTo(x - rx * 0.6, y - ry * 0.1); g.bezierCurveTo(x - rx * 0.6, y - ry * 0.9, x + rx * 0.6, y - ry * 0.9, x + rx * 0.6, y - ry * 0.1); g.stroke();
    g.beginPath(); g.arc(x, y - ry * 0.42, rx * 0.18, 0, TAU); g.stroke();
  }

  function schoolAt(s, t) { return [s.cx + Math.cos(t * s.sp + s.a) * s.rx, s.cy + Math.sin(t * s.sp * 1.6 + s.b) * s.ry]; }
  function drawFish(g, s, t) {
    g.fillStyle = `hsla(${s.hue},70%,74%,.5)`;
    for (const f of s.list) {
      const tt = t - f.lag / s.sp * 0.1, [x0, y0] = schoolAt(s, tt), [x1, y1] = schoolAt(s, tt + 0.05);
      const a = Math.atan2(y1 - y0, x1 - x0), x = x0 + f.ox, y = y0 + f.oy + Math.sin(t * 1.1 + f.ph) * f.s * 0.3, wag = Math.sin(t * 7 + f.ph) * 0.35;
      g.save(); g.translate(x, y); g.rotate(a);
      g.beginPath(); g.moveTo(f.s, 0); g.quadraticCurveTo(0, -f.s * 0.5, -f.s * 0.7, 0); g.quadraticCurveTo(0, f.s * 0.5, f.s, 0);
      g.moveTo(-f.s * 0.6, 0); g.lineTo(-f.s * 1.15, -f.s * 0.34 + wag * f.s); g.lineTo(-f.s * 1.15, f.s * 0.34 + wag * f.s); g.closePath();
      g.fill(); g.restore();
    }
  }

  function drawWhale(g, w, t) {
    const sp = (s) => 0.034 * Math.sin(w.ph - s * 3.4) * (0.12 + s * s);
    const N = 40, top = [], bot = [];
    for (let i = 0; i <= N; i++) { const s = i / N * 0.985; top.push([s, sp(s) - whaleProfile(s, 1)]); bot.push([s, sp(s) + whaleProfile(s, 2)]); }
    g.save(); g.translate(w.x, w.y); g.scale(w.dir * w.len, w.len); g.globalAlpha = w.alpha;
    const px = 1 / w.len;
    // the tail swings a little behind the body
    const ty = sp(0.985), th = Math.atan2(sp(0.985) - sp(0.94), 0.045) + Math.sin(w.ph - 4.1) * 0.3, c = Math.cos(th), s2 = Math.sin(th);
    const F = (u, v) => [0.985 + u * c - v * s2, ty + u * s2 + v * c];
    const body = () => {
      g.beginPath(); g.moveTo(0, sp(0));
      for (const p of top) g.lineTo(p[0], p[1]);
      const q = (a, b) => { const A = F(a[0], a[1]), B = F(b[0], b[1]); g.quadraticCurveTo(A[0], A[1], B[0], B[1]); };
      q([0.02, -0.1], [0.125, -0.15]); q([0.105, -0.05], [0.07, 0]); q([0.105, 0.05], [0.125, 0.15]); q([0.02, 0.1], [0, 0.015]);
      for (let i = N; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
      g.closePath();
    };
    const gr = g.createLinearGradient(0, -0.14, 0, 0.17);
    gr.addColorStop(0, '#3d7096'); gr.addColorStop(0.45, '#22466e'); gr.addColorStop(1, '#16294d');
    // back fin
    g.fillStyle = '#2c5680'; g.beginPath(); g.moveTo(0.6, sp(0.6) - whaleProfile(0.6, 1) + 0.006); g.quadraticCurveTo(0.66, sp(0.64) - whaleProfile(0.64, 1) - 0.04, 0.69, sp(0.69) - whaleProfile(0.69, 1) - 0.022); g.lineTo(0.7, sp(0.7) - whaleProfile(0.7, 1) + 0.006); g.fill();
    body(); g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    // pale belly with its long folds
    g.fillStyle = 'rgba(190,225,230,.2)'; g.beginPath(); g.moveTo(-0.02, sp(0) + 0.012);
    g.bezierCurveTo(0.14, sp(0.14) + 0.075, 0.34, sp(0.34) + 0.085, 0.62, sp(0.62) + 0.085); g.lineTo(0.62, 0.3); g.lineTo(-0.02, 0.3); g.fill();
    g.strokeStyle = 'rgba(8,20,48,.3)'; g.lineWidth = 1.4 * px;
    for (let j = 1; j <= 4; j++) {
      g.beginPath();
      for (let i = 1; i <= 18; i++) { const s = 0.02 + i / 18 * (0.46 - j * 0.03), y = sp(s) + whaleProfile(s, 2) * (1 - j * 0.15); if (i > 1) g.lineTo(s, y); else g.moveTo(s, y); }
      g.stroke();
    }
    g.restore();
    // moonlight along the back
    g.strokeStyle = 'rgba(180,235,240,.42)'; g.lineWidth = 2 * px; g.lineJoin = 'round';
    g.beginPath(); for (let i = 1; i <= N; i++) { if (i > 1) g.lineTo(top[i][0], top[i][1]); else g.moveTo(top[i][0], top[i][1]); } g.stroke();
    // the long front fin
    const fs = 0.27, fx = fs, fy = sp(fs) + whaleProfile(fs, 2) * 0.72, fa = 0.95 + Math.sin(w.ph * 0.5) * 0.24;
    g.save(); g.translate(fx, fy); g.rotate(fa);
    g.beginPath(); g.moveTo(0, -0.02); g.bezierCurveTo(0.1, -0.05, 0.22, -0.035, 0.27, 0.012); g.bezierCurveTo(0.2, 0.03, 0.08, 0.035, 0, 0.022); g.closePath();
    g.fillStyle = '#1f416a'; g.fill(); g.strokeStyle = 'rgba(170,225,235,.3)'; g.lineWidth = 1.4 * px; g.stroke();
    g.restore();
    // a closed, contented eye and the line of the mouth
    g.lineCap = 'round'; g.strokeStyle = 'rgba(244,236,208,.85)'; g.lineWidth = 2.2 * px;
    g.beginPath(); g.arc(0.118, sp(0.118) + 0.026, 0.012, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
    g.strokeStyle = 'rgba(8,18,44,.4)'; g.lineWidth = 1.6 * px;
    g.beginPath(); g.moveTo(0.006, sp(0) + 0.014); g.quadraticCurveTo(0.08, sp(0.08) + 0.062, 0.17, sp(0.17) + 0.05); g.stroke();
    // lights along its side: they run from head to tail while it sings
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 15; i++) {
      const s = 0.19 + i * 0.048, y = sp(s) - whaleProfile(s, 1) * 0.2 + Math.sin(i * 1.7) * 0.012, r = 0.0055 + 0.004 * Math.pow(Math.sin(i * 2.3), 2);
      const a = 0.22 + 0.14 * Math.sin(t * 1.2 - i * 0.5) + w.glow * 0.7 * Math.max(0, Math.sin(t * 5 - i * 0.55));
      g.globalAlpha = w.alpha * clamp(a, 0, 1);
      g.drawImage(glowSprite, s - r * 4, y - r * 4, r * 8, r * 8);
    }
    g.globalAlpha = w.alpha * clamp(0.3 + w.glow * 0.6, 0, 1);
    g.strokeStyle = 'rgba(170,245,235,.8)'; g.lineWidth = 2 * px;
    for (const [s, r, d] of [[0.34, 0.036, 1], [0.5, 0.03, -1], [0.065, 0.02, 1]]) { spiralPath(g, s, sp(s) + (s < 0.1 ? -0.012 : 0.03), r, 1.9, t * 0.2 * d, d); g.stroke(); }
    g.restore();
  }

  function star(g, x, y, s, a, warm) {
    g.globalAlpha = a;
    g.fillStyle = warm ? '#ffe7ad' : '#dfeeff';
    g.beginPath(); g.moveTo(x, y - s * 2.6); g.quadraticCurveTo(x, y, x + s * 2.6, y); g.quadraticCurveTo(x, y, x, y + s * 2.6); g.quadraticCurveTo(x, y, x - s * 2.6, y); g.quadraticCurveTo(x, y, x, y - s * 2.6); g.fill();
  }

  const waveY = (x, t) => L.surf + Math.sin(x / H * 9 + t * 0.6) * H * 0.0035 + Math.sin(x / H * 23 - t * 0.9) * H * 0.0018;

  return {
    get whaleBusy() { return !!whale; },
    get starCount() { return earned.length; },
    resize(layout, pixelRatio) {
      L = layout; W = L.W; H = L.H; dpr = pixelRatio;
      // the shader canvas stays near half a million pixels
      const k = Math.min(1, Math.sqrt(480000 / (W * H)));
      bgCanvas.width = Math.max(2, Math.round(W * k)); bgCanvas.height = Math.max(2, Math.round(H * k));
      paint(); populate();
    },
    setLevel(n, now) {
      level = n; creatures = n;
      if (now) tide = TIDES[(n - 1) % TIDES.length].map((c) => c.slice());
    },
    flare(v = 1) { flare = Math.max(flare, v); },
    // The whale comes. Returns the seconds until its head is at the well.
    callWhale() {
      const len = clamp(L.bw * 2.4, 380, 1100), v = (W + len) / (L.land ? 8.5 : 9.5), target = L.bx + L.bw * 0.72;
      const x0 = Math.min(W + 30, target + v * 1.5);
      whale = { x: x0, y: L.by + L.bh * 0.42, y0: L.by + L.bh * 0.42, len, dir: 1, v, alpha: 0, glow: 0, ph: 0, age: 0, song: true };
      return (x0 - target) / v;
    },
    // a puff of bubbles
    puff(x, y, n, spread = L.cs) {
      for (let i = 0; i < n && bubbles.length < 90; i++) bubbles.push({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread * 0.4, r: L.cs * (0.05 + Math.random() * 0.1), vy: 26 + Math.random() * 50, ph: Math.random() * TAU, vx: (Math.random() - 0.5) * 30 });
    },
    ring(x, y, r, color = '190,245,235', life = 0.9) { rings.push({ x, y, r, t: 0, life, color }); },
    // a light leaves the well, climbs to the surface and stays in the sky
    mote(x, y, hue, delay = 0) {
      const fx = 0.04 + Math.random() * 0.92, fy = 0.08 + Math.random() * 0.72;
      motes.push({ x0: x, y0: y, x, y, fx, fy, hue, t: -delay, dur: 1.5 + Math.random() * 0.9, side: (Math.random() - 0.5) * L.cs * 5, trail: [], crossed: false });
    },
    restoreStars(n) {
      earned.length = 0;
      const rng = seeded(99);
      for (let i = 0; i < Math.min(n, 160); i++) { const fx = 0.04 + rng() * 0.92, fy = 0.08 + rng() * 0.72; earned.push({ fx, fy, x: fx * W, y: fy * L.surf, ph: rng() * TAU, born: -9 }); }
    },

    update(dt, t) {
      time = t;
      flare = Math.max(0, flare - dt * 0.7);
      const target = TIDES[(level - 1 + TIDES.length * 99) % TIDES.length];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) tide[i][j] += (target[i][j] - tide[i][j]) * Math.min(1, dt * 0.5);
      if (whale) {
        whale.age += dt; whale.x -= whale.v * dt; whale.ph += dt * 1.5;
        whale.y = whale.y0 - Math.sin(clamp(whale.age / 7, 0, 1) * Math.PI) * L.bh * 0.07;
        const out = whale.x + whale.len * 1.15 < 0;
        whale.alpha = clamp(Math.min(whale.age / 0.7, (whale.x + whale.len * 1.2) / (whale.len * 0.4)), 0, 1) * 0.94;
        whale.glow = clamp(whale.age < 4.5 ? whale.age / 0.8 : 1 - (whale.age - 4.5) / 1.5, 0, 1);
        song += ((whale.age < 4.2 ? 1 : 0) - song) * Math.min(1, dt * 2.5);
        if (whale.age > 0.5 && whale.age < 4.2 && Math.random() < dt * 5) this.puff(whale.x + whale.len * 0.1, whale.y - whale.len * 0.08, 1, L.cs * 2);
        if (out) whale = null;
      } else song += (0 - song) * Math.min(1, dt * 2.5);
      // now and then a whale goes by far off
      if (farWhale) {
        farWhale.x -= farWhale.v * farWhale.dir * dt; farWhale.ph += dt * 0.9; farWhale.age += dt;
        farWhale.alpha = clamp(farWhale.age / 3, 0, 1) * 0.3;
        if (farWhale.dir > 0 ? farWhale.x + farWhale.len * 1.2 < 0 : farWhale.x - farWhale.len * 1.2 > W) { farWhale = null; farIn = 50 + Math.random() * 60; }
      } else if ((farIn -= dt) < 0 && !whale) {
        const dir = Math.random() < 0.5 ? 1 : -1, len = clamp(L.bw * 0.9, 160, 420);
        farWhale = { x: dir > 0 ? W + 10 : -10, y: lerp(L.surf, L.floor, 0.2 + Math.random() * 0.25), len, dir, v: 20 + Math.random() * 10, alpha: 0, glow: 0, ph: Math.random() * 6, age: 0 };
      }
      for (const b of bubbles) { b.y -= b.vy * dt; b.x += (Math.sin(t * 3 + b.ph) * 9 + b.vx) * dt; b.vx *= 1 - Math.min(1, dt * 2); }
      for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].y < waveY(bubbles[i].x, t)) { if (bubbles[i].r > L.cs * 0.09) this.ring(bubbles[i].x, L.surf, bubbles[i].r * 3, '200,240,240', 0.6); bubbles.splice(i, 1); }
      // a slow trickle of bubbles from the sea bed
      if (Math.random() < dt * 0.9 && bubbles.length < 60) bubbles.push({ x: Math.random() * W, y: L.floor + 4, r: L.cs * (0.04 + Math.random() * 0.08), vy: 16 + Math.random() * 26, ph: Math.random() * TAU, vx: 0 });
      for (const p of plankton) { p.y -= p.vy * dt; p.x += Math.sin(t * 0.4 + p.ph) * 4 * dt; if (p.y < L.surf + 4) { p.y = H + 4; p.x = Math.random() * W; } }
      for (const c of clouds) { c.x += c.v * dt; if (c.x - c.s * 4 > W) c.x = -c.s * 4; }
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].t += dt) > rings[i].life) rings.splice(i, 1);
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.t += dt;
        if (m.t < 0) continue;
        const u = Math.min(1, m.t / m.dur), e = ease(u), tx = m.fx * W, ty = m.fy * L.surf;
        m.x = lerp(m.x0, tx, e) + Math.sin(u * Math.PI) * m.side + Math.sin(u * 9 + m.side) * L.cs * 0.5 * (1 - u);
        m.y = lerp(m.y0, ty, Math.pow(u, 1.5) * 0.4 + e * 0.6);
        m.trail.push(m.x, m.y); if (m.trail.length > 28) m.trail.splice(0, 2);
        if (!m.crossed && m.y < L.surf) { m.crossed = true; this.ring(m.x, L.surf, L.cs * 0.8, '255,236,180', 0.8); }
        if (u >= 1) { earned.push({ fx: m.fx, fy: m.fy, x: tx, y: ty, ph: Math.random() * TAU, born: t }); if (earned.length > 160) earned.shift(); motes.splice(i, 1); }
      }
    },

    // sky, water and everything behind the well
    drawBack(g, t) {
      if (gl) drawWater(); else plainWater(g);
      // sky
      for (const s of stars) star(g, s.x, s.y, s.s, 0.35 + 0.3 * Math.sin(t * 1.3 + s.ph), false);
      // a small sky shows only the newest of them
      for (let i = Math.max(0, earned.length - Math.round(W * L.surf / 650)); i < earned.length; i++) {
        const e = earned[i];
        const born = clamp((t - e.born) / 0.6, 0, 1), s = Math.max(1, L.surf * 0.016) * (1 + (1 - born) * 2);
        star(g, e.x, e.y, s, 0.6 + 0.35 * Math.sin(t * 1.7 + e.ph), true);
      }
      g.globalAlpha = 0.14 + 0.04 * Math.sin(t * 0.5);
      g.strokeStyle = '#f4ecd0'; g.lineWidth = 1;
      for (const k of [1.55, 2.2]) { g.beginPath(); g.arc(L.moon.x, L.moon.y, L.moon.r * k, 0, TAU); g.stroke(); }
      g.globalAlpha = 1;
      g.drawImage(moonSprite, L.moon.x - L.moon.r * 1.2, L.moon.y - L.moon.r * 1.2, L.moon.r * 2.4, L.moon.r * 2.4);
      // clouds: a few flat curls drifting past
      g.strokeStyle = 'rgba(190,210,235,.2)'; g.lineCap = 'round';
      for (const c of clouds) {
        g.lineWidth = Math.max(1, c.s * 0.16);
        g.beginPath(); g.moveTo(c.x - c.s * 3, c.y); g.lineTo(c.x + c.s * 1.4, c.y);
        g.arc(c.x + c.s * 1.4, c.y - c.s * 0.5, c.s * 0.5, Math.PI / 2, -Math.PI * 0.9, true); g.stroke();
        g.beginPath(); g.moveTo(c.x - c.s * 1.6, c.y + c.s * 0.5); g.lineTo(c.x + c.s * 2.6, c.y + c.s * 0.5); g.stroke();
      }
      // the lighthouse turns its lamp
      if (lampPos) {
        const a = t * 0.5, side = Math.cos(a), reach = lampPos.s * 7 * Math.abs(side), facing = Math.max(0, Math.sin(a));
        if (reach > 2) {
          const dir = side > 0 ? 1 : -1, gr = g.createLinearGradient(lampPos.x, 0, lampPos.x + dir * reach, 0);
          gr.addColorStop(0, `rgba(255,236,170,${0.34 * Math.abs(side)})`); gr.addColorStop(1, 'rgba(255,236,170,0)');
          g.fillStyle = gr; g.globalCompositeOperation = 'lighter';
          g.beginPath(); g.moveTo(lampPos.x, lampPos.y - lampPos.s * 0.03); g.lineTo(lampPos.x + dir * reach, lampPos.y - lampPos.s * 0.5); g.lineTo(lampPos.x + dir * reach, lampPos.y + lampPos.s * 0.3); g.lineTo(lampPos.x, lampPos.y + lampPos.s * 0.03); g.fill();
        }
        g.globalCompositeOperation = 'lighter';
        const gs = lampPos.s * (0.5 + facing * 1.1);
        g.globalAlpha = 0.5 + facing * 0.4; g.drawImage(glowSprite, lampPos.x - gs, lampPos.y - gs, gs * 2, gs * 2);
        const ws = lampPos.s * (0.3 + 0.03 * Math.sin(t * 9) + 0.03 * Math.sin(t * 13.7));
        g.globalAlpha = 0.5; g.drawImage(glowSprite, lampPos.win.x - ws, lampPos.win.y - ws, ws * 2, ws * 2);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      }
      if (farWhale) drawWhale(g, farWhale, t);
      g.drawImage(back, 0, 0, W, H);
      // carvings breathe, and blaze when the whale sings
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const c of carvings) {
        g.globalAlpha = clamp(0.1 + 0.1 * Math.sin(t * 0.6 + c.ph) + song * 0.6 + flare * 0.3, 0, 1);
        g.strokeStyle = '#9cf0e6'; g.lineWidth = Math.max(1, c.r * 0.14);
        spiralPath(g, c.x, c.y, c.r, c.turns, c.a0, c.dir); g.stroke();
      }
      for (const l of lamps) {
        const k = 0.6 + 0.25 * Math.sin(t * 1.1 + l.ph) + song * 0.5 + flare * 0.3, r = l.r * 7 * (0.8 + k * 0.3);
        g.globalAlpha = clamp(0.3 * k, 0, 1);
        g.drawImage(glowSprite, l.x - r, l.y - r, r * 2, r * 2);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      for (const k of kelpBack) drawKelp(g, k, t, true);
      if (whale) drawWhale(g, whale, t);
      const schools = Math.min(fish.length, 1 + ((creatures / 2) | 0));
      for (let i = 0; i < schools; i++) drawFish(g, fish[i], t);
      const nj = Math.min(jellies.length, 2 + creatures);
      for (let i = 0; i < nj; i++) drawJelly(g, jellies[i], t);
      // the surface: a bright line with small curls riding it
      g.strokeStyle = 'rgba(200,245,240,.6)'; g.lineWidth = 1.5; g.lineJoin = 'round';
      g.beginPath(); for (let x = -4; x <= W + 8; x += 8) { const y = waveY(x, t); if (x > -4) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
      const gap = Math.max(90, L.cs * 4), drift = (t * 9) % gap, cr = Math.max(3, L.cs * 0.16);
      g.strokeStyle = 'rgba(220,250,245,.5)'; g.lineWidth = 1.3;
      for (let x = -gap + drift; x < W + gap; x += gap) { const y = waveY(x, t); spiralPath(g, x, y - cr, cr, 1.25, Math.PI / 2, -1); g.stroke(); }
    },

    // everything in front of the well
    drawFront(g, t) {
      g.drawImage(front, 0, frontY, W, H - frontY);
      for (const k of kelpFront) drawKelp(g, k, t, false);
      g.globalCompositeOperation = 'lighter';
      for (const p of plankton) { g.globalAlpha = 0.16 + 0.16 * Math.sin(t * 1.4 + p.ph); g.fillStyle = '#bff5ea'; g.fillRect(p.x, p.y, p.s, p.s); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.lineWidth = 1;
      for (const b of bubbles) {
        g.strokeStyle = 'rgba(200,240,245,.5)'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(b.x, b.y, b.r * 0.6, Math.PI * 1.1, Math.PI * 1.5); g.stroke();
      }
      for (const r of rings) {
        const u = r.t / r.life;
        g.strokeStyle = `rgba(${r.color},${(1 - u) * 0.6})`; g.lineWidth = 1.5 + (1 - u) * 1.5;
        g.beginPath(); g.ellipse(r.x, r.y, r.r * (0.3 + ease(u) * 1.2), r.r * (0.3 + ease(u) * 1.2) * (r.flat || 1), 0, 0, TAU); g.stroke();
      }
      // rising lights and their trails
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const m of motes) {
        if (m.t < 0) continue;
        const n = m.trail.length / 2;
        for (let i = 1; i < n; i++) {
          g.strokeStyle = `hsla(${m.hue},90%,78%,${i / n * 0.5})`; g.lineWidth = L.cs * 0.12 * (i / n);
          g.beginPath(); g.moveTo(m.trail[i * 2 - 2], m.trail[i * 2 - 1]); g.lineTo(m.trail[i * 2], m.trail[i * 2 + 1]); g.stroke();
        }
        const r = L.cs * 0.55;
        g.globalAlpha = 0.9; g.drawImage(glowSprite, m.x - r, m.y - r, r * 2, r * 2);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    },
  };
}
