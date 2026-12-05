// The sky, the sun and the far city are one fragment shader. One number drives
// all of it: `day` runs from 1 (afternoon) through 0.6 (golden hour) and 0.3
// (sunset) to 0 (the sun is gone), and on to -1 (night, after the game).
//
// The city is cut by a street that runs straight to the horizon, and the sun
// goes down at the end of it. Three rows of buildings are made from hashed
// columns. Lengths in the shader are in game units; (0, 0) is the point on the
// horizon under the sun.

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

const FRAG = `
precision highp float;
uniform vec2 uRes, uSun;
uniform float uTime, uDay, uScale, uHorizon, uCx, uSunR, uFlash, uBH;

float hash1(float n){ return fract(sin(n) * 43758.5453123); }
float hash2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }

// night, dusk, sunset, golden hour, afternoon
vec3 key(vec3 n, vec3 k0, vec3 k1, vec3 k2, vec3 k3, float d){
  vec3 c = mix(n, k0, smoothstep(-1., 0., d));
  c = mix(c, k1, smoothstep(0., .3, d));
  c = mix(c, k2, smoothstep(.3, .6, d));
  return mix(c, k3, smoothstep(.6, 1., d));
}

// One row of buildings. Returns how much of the pixel a building covers.
// info: x across the building 0..1, the column's number, the roof height.
float row(vec2 p, float cw, float hMin, float hRng, float gap, float pmin, float seed, float aa, out vec3 info){
  float q = p.x / cw + seed * .37;
  float xi = floor(q), lx = fract(q);
  float xc = (xi + .5 - seed * .37) * cw;
  float r1 = hash1(xi * 12.9898 + seed * 7.13), r2 = hash1(xi * 4.71 + seed * 3.7 + 1.3), r3 = hash1(xi * 9.17 + seed + 5.1);
  float prof = abs(xc) < gap ? 0. : mix(pmin, 1., smoothstep(gap, gap + 5., abs(xc)));
  float hgt = (hMin + hRng * r1) * uBH * prof;
  float m = .03 + .09 * r2, au = aa / cw;
  float u = (lx - m) / (1. - 2. * m);
  float top = hgt;
  // a set-back upper part, and on some a mast
  if (r3 > .42) top += hgt * (.10 + .16 * r2) * step(.2, u) * step(u, .8);
  if (r3 > .72) top += hgt * .08 * step(.36, u) * step(u, .64);
  float cov = smoothstep(m - au, m + au, lx) * smoothstep(1. - m + au, 1. - m - au, lx) * smoothstep(top + aa, top - aa, p.y);
  if (r2 > .55 && hgt > 0.) {
    float mast = top + (.5 + r1) * .7 * uBH;
    cov = max(cov, smoothstep(.03 + aa, .03 - aa * .5, abs((u - .5) * cw)) * smoothstep(mast + aa, mast - aa, p.y) * .9);
  }
  info = vec3(u, xi, hgt);
  return cov * step(.001, hgt);
}

void main(){
  vec2 px = gl_FragCoord.xy;
  float aa = 1. / uScale, d = uDay, t = uTime;
  vec2 p = vec2((px.x - uCx) / uScale, (px.y - uHorizon) / uScale);
  float skyH = (uRes.y - uHorizon) / uScale;
  float h = clamp(p.y / skyH, 0., 1.);
  float night = smoothstep(.1, -.9, d);
  float low = 1. - smoothstep(0., .7, d);
  float glowAmt = smoothstep(-.75, .12, d);

  vec3 top  = key(vec3(.020, .030, .110), vec3(.060, .070, .260), vec3(.130, .140, .420), vec3(.150, .330, .590), vec3(.085, .350, .640), d);
  vec3 mid  = key(vec3(.055, .075, .230), vec3(.330, .160, .420), vec3(.800, .270, .440), vec3(.950, .600, .400), vec3(.330, .650, .820), d);
  vec3 lowc = key(vec3(.190, .130, .330), vec3(.870, .350, .320), vec3(1.00, .520, .210), vec3(1.00, .820, .440), vec3(.990, .880, .680), d);
  vec3 sunCol = key(vec3(.36, .30, .62), vec3(1., .34, .30), vec3(1., .54, .24), vec3(1., .80, .48), vec3(1., .95, .80), d);
  vec3 dark = key(vec3(.035, .040, .110), vec3(.105, .075, .215), vec3(.215, .120, .285), vec3(.330, .225, .330), vec3(.215, .305, .420), d);

  vec3 col = mix(lowc, mid, smoothstep(0., .42, h));
  col = mix(col, top, smoothstep(.28, 1., h));

  // stars, and a thin moon once it is dark
  float starAmt = smoothstep(.3, -.5, d) * smoothstep(.12, .5, h);
  if (starAmt > 0.) {
    vec2 g = px / (uScale * .55), gi = floor(g), gf = fract(g);
    float s = hash2(gi);
    vec2 sp2 = vec2(hash2(gi + 3.1), hash2(gi + 7.7)) * .7 + .15;
    float st = smoothstep(.09, 0., length(gf - sp2)) * step(.72, s);
    col += st * starAmt * (.55 + .45 * sin(t * (1.5 + s * 3.) + s * 40.)) * vec3(1., .96, .9);
  }
  float halfW = min(uRes.x * .5 / uScale, 7.5);
  vec2 mp = p - vec2(-halfW * .52, skyH * .76);
  float moonAmt = smoothstep(-.25, -.85, d);
  float mr = .78;
  float moon = smoothstep(mr + aa, mr - aa, length(mp)) * smoothstep(mr * .9 - aa, mr * .9 + aa, length(mp - vec2(.34, .16)));
  col += moonAmt * (moon * vec3(1., .96, .84) + vec3(.5, .55, .8) * .16 / (1. + dot(mp, mp) * 1.6));

  // the sun, with the air shaking over the roofs when it is low
  vec2 sp = (px - uSun) / uScale;
  sp.x += sin(p.y * 7. + t * 2.6) * .035 * low * smoothstep(3., 0., p.y);
  float dist = length(sp), ds = dist / uSunR;
  vec2 dir = sp / max(dist, .001);
  float rays = noise(dir * 3.5 + t * .04) * noise(dir * 8. - t * .03 + 5.);
  col += sunCol * rays * exp(-ds * .2) * glowAmt * (.22 + .5 * low);
  float glow = .6 * exp(-max(ds - 1., 0.) * 1.3) + .4 / (1. + ds * ds * .3);
  col += sunCol * glow * glowAmt * (.34 + .3 * low + .5 * uFlash);
  col += sunCol * exp(-abs(sp.y) * 1.6 / uSunR) * exp(-abs(sp.x) * .16) * .3 * low * glowAmt;
  float disc = smoothstep(1. + aa / uSunR, 1. - aa / uSunR, ds);
  vec3 sunFace = mix(sunCol, vec3(1., .99, .93), .25 + .55 * smoothstep(.2, 1., d) + .2 * clamp(sp.y / uSunR, -1., 1.));
  col = mix(col, sunFace * (1.05 + .35 * uFlash), disc);
  // a ring leaves the sun when a ball goes in
  float ring = 1. + (1. - uFlash) * 3.2;
  col += sunCol * smoothstep(.16, 0., abs(ds - ring)) * uFlash * uFlash * .55;

  // clouds, lit on the side that faces the sun
  vec2 cq = vec2(p.x * .15 + t * .012, p.y * .5 + 3.);
  float n = fbm(cq);
  vec2 toSun = normalize(uSun - px) * vec2(.05, .16);
  float n2 = fbm(cq + toSun);
  float band = smoothstep(.04, .3, h) * (1. - .5 * smoothstep(.7, 1., h));
  float c1 = smoothstep(.5, .72, n) * band * mix(.9, .3, disc);
  float lit = clamp(.5 + (n - n2) * 4., 0., 1.);
  vec3 cloudLit = mix(sunCol, vec3(1.), .2 + .45 * smoothstep(.3, 1., d)) * (.35 + .65 * glowAmt);
  vec3 cloudShade = mix(mix(mid, top, .55) * .82, vec3(.5, .42, .6), .18 * low) * (1. - .25 * night);
  col = mix(col, mix(cloudShade, cloudLit, lit * (.55 + .35 * low)), c1);
  float n3 = fbm(vec2(p.x * .06 - t * .006, p.y * .95 + 11.));
  col = mix(col, mix(cloudLit, lowc, .35), smoothstep(.56, .82, n3) * smoothstep(.25, .6, h) * .42 * (1. - .6 * night));

  // the city
  float litP = .5 * smoothstep(.62, -.7, d);
  float glint = smoothstep(.95, .5, d) * smoothstep(-.05, .25, d);
  float rimAmt = smoothstep(-.1, .5, d) * (.3 + .5 * low);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float cw = k == 0 ? .8 : (k == 1 ? 1.25 : 1.9);
    float hMin = k == 0 ? .5 : (k == 1 ? 2.2 : 4.2);
    float hRng = k == 0 ? 1.8 : (k == 1 ? 3.4 : 5.2);
    float gap = k == 0 ? 0. : (k == 1 ? 1.7 : 3.1);
    float depth = k == 0 ? .3 : (k == 1 ? .62 : .9);
    vec3 info;
    float cov = row(p, cw, hMin, hRng, gap, k == 0 ? .42 : .6, 11. + fk * 17., aa, info);
    if (cov <= 0.) continue;
    float u = info.x, xi = info.y;
    vec3 wall = mix(lowc * .92, dark, depth);
    wall = mix(wall, lowc, exp(-p.y * .55) * .4 * (1. - depth * .5));
    float nx = floor(3. + 3. * hash1(xi * 3.3 + fk)), wh = .3 + .08 * fk;
    float wu = fract(u * nx), wv = fract(p.y / wh);
    float win = step(.24, wu) * step(wu, .76) * step(.3, wv) * step(wv, .78) * step(p.y, info.z - .12) * step(0., u) * step(u, 1.);
    float wid = hash2(vec2(xi * 3.1 + floor(u * nx) + fk * 31., floor(p.y / wh)));
    float on = step(wid, litP + .02 * sin(t * .25 + wid * 40.));
    vec3 lamp = mix(vec3(1., .80, .48), vec3(.72, .9, 1.), step(.86, fract(wid * 17.)));
    wall *= 1. - .14 * win * (1. - night);
    wall = mix(wall, lamp * (.75 + .25 * depth), win * on * (.55 + .45 * night));
    wall += sunCol * win * step(.94, fract(wid * 29.)) * glint * .7;
    float facing = (p.x > 0.) ? u : 1. - u;
    wall += sunCol * smoothstep(.2, 0., facing) * rimAmt * .42 * depth;
    wall += sunCol * glow * glowAmt * .16;
    col = mix(col, wall, cov);
  }
  // the haze that sits on the roofs, and the city's own glow at night
  col += sunCol * exp(-max(p.y, 0.) * .85) * .2 * glowAmt;
  col += vec3(.36, .2, .3) * exp(-max(p.y, 0.) * .38) * .3 * night;
  if (p.y < 0.) col = dark * .5;

  col += (hash2(px + fract(t) * 91.7) - .5) * .028;
  gl_FragColor = vec4(col, 1.);
}`;

export function makeSky(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false }); } catch (e) { /* no WebGL */ }
  if (!gl) return { ok: false, resize() {}, draw() {} };
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog, U = {};
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn('sky shader', e); return { ok: false, resize() {}, draw() {} }; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['uRes', 'uSun', 'uTime', 'uDay', 'uScale', 'uHorizon', 'uCx', 'uSunR', 'uFlash', 'uBH']) U[n] = gl.getUniformLocation(prog, n);
  let q = 1;

  return {
    ok: true,
    // The sky is soft, so it is drawn with fewer pixels than the screen has.
    resize(w, h, dpr) {
      q = Math.min(dpr, 1.5, Math.sqrt(1.5e6 / (w * h)));
      canvas.width = Math.max(2, Math.round(w * q)); canvas.height = Math.max(2, Math.round(h * q));
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    // v is the view from main.js; sun is { x, y, r } in game units
    draw(v, sun, day, flash, time) {
      const k = canvas.width / v.W, S = v.S * k;
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform2f(U.uSun, (v.x0 + sun.x * v.S) * k, canvas.height - sun.y * S);
      gl.uniform1f(U.uTime, time % 3600);
      gl.uniform1f(U.uDay, day);
      gl.uniform1f(U.uScale, S);
      gl.uniform1f(U.uHorizon, canvas.height - v.gy * S);
      gl.uniform1f(U.uCx, (v.x0 + v.VW / 2 * v.S) * k);
      gl.uniform1f(U.uSunR, sun.r);
      gl.uniform1f(U.uFlash, flash);
      gl.uniform1f(U.uBH, Math.max(0.72, Math.min(1.9, v.gy / 11.5)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
