// The room around the puzzle: a cloth-covered table by a window. Sunlight
// comes through leaves outside, so soft patches of light sway over the cloth,
// and through the afternoon the light turns from warm to cool and back. Dust
// drifts in it. The cloth is a fragment shader drawn at half size; the dust is
// a small 2D canvas on top of everything.

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes; uniform float uT;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec2(17., 9.); a *= .5; } return s; }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  // the cloth, uneven like dyed linen
  vec3 col = mix(vec3(.050, .098, .118), vec3(.082, .150, .158), fbm(p * 1.4 + 3.));
  // where the window throws its light; it wanders a little
  vec2 lc = vec2(asp * (.32 + .1 * sin(uT * .05)), .7 + .06 * cos(uT * .04));
  vec2 dl = (p - lc) * vec2(.8, 1.15);
  float pool = exp(-dot(dl, dl) * 1.1);
  // leaves: two layers of blots sliding against each other as the branches sway
  vec2 sway = vec2(sin(uT * .23) * .06 + sin(uT * .11) * .09, cos(uT * .17) * .05);
  float l1 = fbm(p * 3.4 + sway * 2. + vec2(uT * .012, 0.));
  float l2 = fbm(p * 7. - sway * 3. + vec2(4., uT * .02));
  float leaves = smoothstep(.40, .64, l1 * .62 + l2 * .38);
  float light = pool * (.22 + .78 * leaves) + .05 * leaves;
  vec3 tint = mix(vec3(1., .74, .40), vec3(1., .80, .66), .5 + .5 * sin(uT * .013 - 1.2));
  col += tint * light * .15;
  // darker towards the corners
  float v = length((uv - .5) * vec2(1.05, 1.2));
  col *= mix(1., .5, smoothstep(.35, .95, v));
  col += (hash(gl_FragCoord.xy + fract(uT)) - .5) / 160.;
  gl_FragColor = vec4(col, 1.);
}`;
const VERT = 'attribute vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }';

export function createRoom(cloth, dust) {
  let gl = null, uRes = null, uT = null;
  try { gl = cloth.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(pr, 'uRes'); uT = gl.getUniformLocation(pr, 'uT');
    } else gl = null;
  }
  // without WebGL the page's own background colour stands in for the cloth
  if (!gl) cloth.style.display = 'none';

  const g = dust.getContext('2d');
  const motes = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 34; i++) motes.push({ x: rnd(), y: rnd(), r: 0.7 + rnd() * 1.6, vx: (rnd() - 0.5) * 0.006, vy: -0.002 - rnd() * 0.006, ph: rnd() * 6.28, tw: 0.3 + rnd() * 0.7 });

  let w = 0, h = 0, last = 0, t0 = performance.now();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function size() {
    w = innerWidth; h = innerHeight;
    if (gl) { cloth.width = Math.max(2, Math.round(w / 2)); cloth.height = Math.max(2, Math.round(h / 2)); gl.viewport(0, 0, cloth.width, cloth.height); }
    dust.width = w; dust.height = h;
    last = 0;
  }
  addEventListener('resize', size);
  size();

  function frame(now) {
    requestAnimationFrame(frame);
    // thirty frames a second is plenty for light this slow
    if (document.hidden || now - last < 30) return;
    const dt = Math.min(0.1, (now - last) / 1000) || 0.03;
    last = now;
    const t = still ? 40 : (now - t0) / 1000 + 40;
    if (gl) { gl.uniform2f(uRes, cloth.width, cloth.height); gl.uniform1f(uT, t); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    g.clearRect(0, 0, w, h);
    if (still) return;
    g.globalCompositeOperation = 'lighter';
    for (const m of motes) {
      m.x += (m.vx + Math.sin(t * 0.3 + m.ph) * 0.004) * dt; m.y += m.vy * dt;
      if (m.y < -0.02) { m.y = 1.02; m.x = rnd(); }
      if (m.x < -0.02) m.x = 1.02; else if (m.x > 1.02) m.x = -0.02;
      // dust shows best near the window's light, up and to the left
      const lit = Math.max(0, 1 - Math.hypot(m.x - 0.34, (m.y - 0.3) * 0.9) * 1.25);
      const a = (0.05 + 0.3 * lit) * (0.55 + 0.45 * Math.sin(t * m.tw + m.ph));
      if (a <= 0.01) continue;
      const x = m.x * w, y = m.y * h;
      g.fillStyle = `rgba(255,236,196,${a * 0.35})`; g.beginPath(); g.arc(x, y, m.r * 3, 0, 6.2832); g.fill();
      g.fillStyle = `rgba(255,244,220,${a})`; g.beginPath(); g.arc(x, y, m.r, 0, 6.2832); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
  requestAnimationFrame(frame);
}
