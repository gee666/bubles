// The night sky and the sea under it, as one fragment shader: a watercolour
// wash, northern lights that grow with the game, the moon's halo, and its light
// on the water. The stars and the moon itself are drawn on a canvas above this.

const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uT;
uniform float uHor;    // the horizon, as a share of the height from the top
uniform float uShore;  // where the sea meets the land
uniform vec2 uMoon;    // the moon, x and y as shares of the size
uniform float uAur;    // strength of the northern lights
uniform float uLit;    // how full the moon is
uniform float uFlash;  // a burst of moonlight

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }

// q.x runs across, q.y is 0 at the horizon and 1 at the top
vec3 aurora(vec2 q){
  vec3 acc = vec3(0.);
  for (int i = 0; i < 2; i++){
    float fi = float(i);
    float x = q.x * 1.3 + fi * 3.7;
    float c = .40 + fi * .2 + .12 * sin(x * 1.7 + uT * .06 + fi * 2.) + .2 * (fbm(vec2(x * .9 + uT * .02, fi * 5.)) - .5);
    float d = q.y - c;
    float streak = fbm(vec2(x * 9. + uT * .05, q.y * 1.5 - uT * .03 + fi * 7.));
    float I = smoothstep(-.03, .012, d) * exp(-max(d, 0.) * (5.5 - fi * 1.5)) * (.3 + streak);
    vec3 lo = mix(vec3(.22, .95, .68), vec3(.3, .75, .98), fi);
    vec3 hi = mix(vec3(.55, .35, .92), vec3(.92, .4, .72), fi);
    acc += mix(lo, hi, clamp(d * 3.2, 0., 1.)) * I;
  }
  return acc;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1. - uv.y;
  float asp = uRes.x / uRes.y;
  float wash = fbm(vec2(uv.x * asp * 2.2, uv.y * 2.2) + vec2(uT * .006, 0.));
  vec3 col;
  if (uv.y < uHor){
    float k = uv.y / uHor;
    col = mix(vec3(.022, .028, .09), vec3(.045, .10, .23), smoothstep(0., .7, k));
    col = mix(col, vec3(.10, .28, .35), pow(k, 3.5));
    col *= .78 + .5 * wash;
    float mw = fbm(vec2(uv.x * asp * 3. + uv.y * 4., uv.y * 3. - uv.x * 2.));
    col += vec3(.09, .10, .2) * smoothstep(.5, .9, mw) * (1. - k) * .7;
    col += aurora(vec2(uv.x * asp, 1. - k)) * uAur * smoothstep(.02, .25, 1. - k) * .6;
  } else {
    float d = clamp((uv.y - uHor) / max(uShore - uHor, .001), 0., 1.2);
    col = mix(vec3(.07, .22, .29), vec3(.03, .10, .16), d);
    col *= .85 + .3 * wash;
    col += aurora(vec2(uv.x * asp, d * .5 + .08)) * uAur * .16;
    float n = noise(vec2(uv.x * asp * 16. + uT * .2, d * d * 46. - uT * .7));
    float wd = .03 + d * .13;
    float dx = (uv.x - uMoon.x) * asp;
    col += vec3(1., .93, .72) * smoothstep(.45, .9, n) * exp(-dx * dx / (wd * wd)) * (.22 + .78 * uLit) * .85;
    col += vec3(.5, .8, .85) * smoothstep(.72, .95, n) * .05;
  }
  vec2 dm = (uv - uMoon) * vec2(asp, 1.);
  float md = length(dm);
  col += vec3(.7, .8, .75) * exp(-md * 8.) * (.08 + .26 * uLit) + vec3(1., .95, .8) * exp(-md * 26.) * (.08 + .25 * uLit);
  col += vec3(1., .95, .8) * uFlash * exp(-md * 2.6);
  col += vec3(.15, .42, .44) * exp(-abs(uv.y - uHor) * 70.) * .32;
  gl_FragColor = vec4(col, 1.);
}`;

export function makeSky(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); } catch (e) { /* no WebGL */ }
  if (!gl) return null;
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn('sky shader', e); return null; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ['uRes', 'uT', 'uHor', 'uShore', 'uMoon', 'uAur', 'uLit', 'uFlash']) U[n] = gl.getUniformLocation(prog, n);

  return {
    // w and h in CSS pixels; the picture is soft, so it is drawn at a reduced size on big screens
    resize(w, h) {
      const k = Math.min(1, Math.sqrt(420000 / Math.max(1, w * h)));
      canvas.width = Math.max(2, Math.round(w * k)); canvas.height = Math.max(2, Math.round(h * k));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(t, o) {
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uT, t); gl.uniform1f(U.uHor, o.hor); gl.uniform1f(U.uShore, o.shore);
      gl.uniform2f(U.uMoon, o.moonX, o.moonY);
      gl.uniform1f(U.uAur, o.aurora); gl.uniform1f(U.uLit, o.lit); gl.uniform1f(U.uFlash, o.flash);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
