// The picture. It is painted small, on a canvas a few hundred pixels wide, and
// then blown up with no smoothing, so every pixel shows. Back to front:
//
//   sky (a dithered ramp), stars, the sun or the moon, thin clouds
//   pyramids far off, dunes, palms
//   the bank and the earth under it, the pools cut into it
//   ledges, things in the way, lost teeth, the croc and its plover
//   a wash of river colour over everything below the surface
//   the surface line, the sun's broken reflection, lotus pads, splashes
//
// Colours come from palette.js and follow the hour of the day.
import { paletteAt, rampCanvas, dither, STEPS } from './palette.js?v=76c5cfbe';
import { SURF, BED, FLOAT, BANK } from './world.js?v=76c5cfbe';
import * as SP from './sprites.js?v=76c5cfbe';

const TAU = Math.PI * 2;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const PUPIL = '#140c1a';
const BURIED = [SP.FISHBONE, SP.ANKH, SP.JAR, SP.TEETH.shut, SP.FISHBONE, SP.SKULL];

export function createPainter(view) {
  const out = view.getContext('2d');
  const lo = document.createElement('canvas'), g = lo.getContext('2d');
  let W = 0, H = 0, S = 1, GY = 0, HZ = 0, CX = 20;
  let dune = null, rim = '';
  let step = -1, pal = null, sky = null, water = null, earth = null, halo = null, haloR = 0;
  let maps = {}, mapId = 0;
  const cache = new Map();
  let ids = 0;
  const stars = [], clouds = [], flies = [];

  // ------------------------------------------------------------- size
  function resize(devW, devH) {
    view.width = devW; view.height = devH;
    // whole pixels when the screen has plenty of them; on a coarse screen, a fractional scale
    S = Math.min(devW / (devH > devW ? 212 : 236), devH / 150); S = S >= 3 ? Math.floor(S) : Math.max(1, S);
    W = Math.ceil(devW / S); H = Math.ceil(devH / S);
    lo.width = W; lo.height = H;
    const tall = H > W;
    GY = Math.min(H - 56, Math.round(tall ? H * 0.62 : H / 2 + 16));
    HZ = GY - 9;
    CX = Math.round(Math.min(34, Math.max(14, W * 0.08)));
    stars.length = 0;
    for (let i = 0; i < Math.round(W * GY / 260); i++) stars.push({ x: hash(i) * W, y: hash(i + 0.5) * (HZ - 16), b: hash(i + 0.25), tw: hash(i + 0.75) * TAU });
    clouds.length = 0;
    for (let i = 0; i < 6; i++) clouds.push({ x: hash(i + 9) * (W + 120), y: HZ - 18 - hash(i + 19) * Math.min(HZ - 30, 70), len: 14 + Math.round(hash(i + 29) * 36), sp: 1.5 + hash(i + 39) * 3 });
    flies.length = 0;
    for (let i = 0; i < 14; i++) flies.push({ x: hash(i + 50) * W, y: GY - 4 - hash(i + 60) * 30, ph: hash(i + 70) * TAU, sp: 0.4 + hash(i + 80) });
    step = -1;
    return { W, H, S, GY, CX };
  }

  // ------------------------------------------------------------- the hour
  function setHour(p) {
    const st = Math.floor((((p % 1) + 1) % 1) * STEPS);
    if (st === step) return;
    step = st; pal = paletteAt(st / STEPS);
    const c = pal.rgb;
    sky = rampCanvas(4, HZ + 12, [[0, c.skyTop], [0.55, c.skyMid], [1, c.skyBot]], 9);
    const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
    dune = rampCanvas(4, GY + SURF + 2 - (HZ - 12), [[0, c.midLit], [0.45, c.midLit], [1, mix(c.midLit, c.groundDark, 0.5)]], 5);
    rim = 'rgb(' + mix(c.midLit, c.skyBot, 0.45).join(',') + ')';
    water = rampCanvas(4, BED + 2, [[0, c.water], [0.15, c.water], [1, c.waterDeep]], 6);
    // the earth: sand on top, darker and darker further down, with a few layers in it
    const eh = H - GY, ew = W + 64;
    earth = document.createElement('canvas'); earth.width = ew; earth.height = eh;
    const e = earth.getContext('2d');
    const ramp = rampCanvas(4, eh, [[0, c.ground], [18 / eh, c.ground], [70 / eh, c.earth], [260 / eh, c.earthDeep]], Math.max(6, Math.round(eh / 9)));
    for (let x = 0; x < ew; x += 4) e.drawImage(ramp, x, 0);
    e.fillStyle = pal.groundTop; e.fillRect(0, 0, ew, 1);
    e.fillStyle = pal.groundDark;
    for (let i = 0; i < ew * eh / 40; i++) {
      const x = Math.floor(hash(i * 1.3) * ew), y = 2 + Math.floor(hash(i * 2.1 + 4) ** 1.6 * (eh - 2));
      if (hash(i + 0.4) < 0.5) e.fillRect(x, y, hash(i + 0.9) < 0.3 ? 2 : 1, 1);
    }
    for (const [d, gap] of [[14, 3], [27, 2], [44, 4], [70, 3], [110, 5]]) {
      if (d >= eh) break;
      for (let x = 0; x < ew; x++) if ((x + d) % gap === 0 || hash(x * 0.37 + d) < 0.2) e.fillRect(x, d + (hash(Math.floor(x / 9) + d) < 0.3 ? 1 : 0), 1, 1);
    }
    // the sun's glow, dithered into rings
    haloR = 22; const hs = haloR * 2 + 1;
    halo = document.createElement('canvas'); halo.width = halo.height = hs;
    const h = halo.getContext('2d'); h.fillStyle = pal.glow;
    for (let y = 0; y < hs; y++) for (let x = 0; x < hs; x++) {
      const r = Math.hypot(x - haloR, y - haloR), k = 1 - (r - 9) / (haloR - 9);
      if (r > 9 && k > 0 && k * k * 0.7 > dither(x, y)) h.fillRect(x, y, 1, 1);
    }
    mapId++; cache.clear();
    maps = {
      croc: { g: pal.croc, d: pal.crocDark, b: pal.crocBelly, e: pal.eye, k: PUPIL, t: pal.bone, x: PUPIL, m: '#c4506c' },
      blink: { g: pal.croc, d: pal.crocDark, b: pal.crocBelly, e: pal.crocDark, k: pal.crocDark, t: pal.bone, x: PUPIL, m: '#c4506c' },
      ink: { i: pal.ink, j: pal.ink2, w: pal.bone, p: pal.gum, k: PUPIL },
      loot: { p: pal.gum, w: pal.bone, y: pal.gold, k: PUPIL },
      shades: { k: PUPIL, w: '#ffffff' },
      buried: { i: pal.groundDark, j: pal.earth, w: pal.groundDark, p: pal.earth, k: pal.groundDark },
      lotus: { i: pal.ink2, j: pal.crocDark, w: pal.bone, p: pal.gum },
      plover: { k: PUPIL, w: '#fffaf0', a: '#a4aab0', o: '#eab778', n: PUPIL },
    };
  }

  // ------------------------------------------------------------- sprites
  function bake(sp, map, fx, fy) {
    const cv = document.createElement('canvas'); cv.width = sp.w; cv.height = sp.h;
    const c = cv.getContext('2d');
    for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) {
      const ch = sp.rows[y][x], col = map[ch];
      if (ch === '.' || !col) continue;
      c.fillStyle = col; c.fillRect(fx ? sp.w - 1 - x : x, fy ? sp.h - 1 - y : y, 1, 1);
    }
    return cv;
  }
  function spr(sp, x, y, map, fx = false, fy = false) {
    if (!sp.id) sp.id = ++ids;
    if (!map.id) map.id = ++ids;
    const key = sp.id + ':' + map.id + (fx ? 'x' : '') + (fy ? 'y' : '');
    let cv = cache.get(key);
    if (!cv) { cv = bake(sp, map, fx, fy); cache.set(key, cv); }
    g.drawImage(cv, Math.round(x), Math.round(y));
  }
  const px = (x, y, w = 1, h = 1) => g.fillRect(Math.round(x), Math.round(y), w, h);

  // ------------------------------------------------------------- sky
  function sunState(p) {
    p = ((p % 1) + 1) % 1;
    const sp = p > 0.9 ? p - 1 : p, sunE = Math.sin(Math.PI * ((sp + 0.06) / 0.7));
    const moonP = p < 0.4 ? p + 1 : p;
    const moonE = Math.sin(Math.PI * ((moonP - 0.66) / 0.38));
    const span = Math.min(HZ - 18, 120);
    return {
      sun: sp > -0.06 && sp < 0.64 ? { x: W * (0.82 - 0.5 * ((sp + 0.06) / 0.7)), y: HZ + 6 - sunE * span, e: sunE } : null,
      moon: moonP > 0.66 && moonP < 1.04 ? { x: W * (0.78 - 0.45 * ((moonP - 0.66) / 0.38)), y: HZ + 6 - moonE * span * 0.9, e: moonE } : null,
    };
  }

  function drawSky(t, p, cam) {
    for (let x = 0; x < W; x += 4) g.drawImage(sky, x, 0);
    // stars
    if (pal.star > 0.02) {
      g.fillStyle = '#fff8e8';
      for (const s of stars) {
        const a = pal.star * (0.35 + 0.65 * s.b) * (0.6 + 0.4 * Math.sin(t * (1 + s.b * 2) + s.tw));
        if (a < 0.08 || s.y > HZ - 6) continue;
        g.globalAlpha = Math.min(1, a);
        const x = (s.x - cam * 0.004 + W * 4) % W;
        px(x, s.y);
        if (s.b > 0.93) { g.globalAlpha *= 0.5; px(x - 1, s.y); px(x + 1, s.y); px(x, s.y - 1); px(x, s.y + 1); }
      }
      // now and then a falling star
      const fs = (t * 0.11) % 1, n = Math.floor(t * 0.11);
      if (pal.star > 0.6 && fs < 0.08 && hash(n) < 0.6) {
        const k = fs / 0.08, sx = W * (0.2 + hash(n + 1) * 0.6) - k * 40, sy = 8 + hash(n + 2) * (HZ * 0.4) + k * 16;
        for (let i = 0; i < 9; i++) { g.globalAlpha = (1 - i / 9) * (1 - k) * pal.star; px(sx + i * 2, sy - i * 0.8); }
      }
      g.globalAlpha = 1;
    }
    // the sun or the moon
    const { sun, moon } = sunState(p);
    if (moon) drawMoon(moon);
    if (sun) drawSun(sun);
    // clouds: long thin strokes
    g.fillStyle = pal.cloud;
    for (const c of clouds) {
      const x = ((c.x - cam * 0.03 - t * c.sp) % (W + 120) + W + 120) % (W + 120) - 60, y = Math.round(c.y);
      g.globalAlpha = 0.75;
      px(x + 3, y, c.len - 8, 1); px(x, y + 1, c.len, 1);
      g.globalAlpha = 0.4; px(x + c.len * 0.3, y + 3, c.len * 0.5, 1);
    }
    g.globalAlpha = 1;
    return { sun, moon };
  }

  function drawSun(s) {
    const R = 11, cx = Math.round(s.x), cy = Math.round(s.y);
    g.drawImage(halo, cx - haloR, cy - haloR);
    g.fillStyle = pal.sun;
    // low in the sky it gets the old striped look
    const stripes = Math.max(0, 1 - s.e * 1.6);
    for (let dy = -R; dy <= R; dy++) {
      if (cy + dy > HZ + 4) break;
      const hw = Math.round(Math.sqrt(R * R - dy * dy));
      const k = (dy + R * 0.1) / R;
      if (stripes > 0 && k > 0 && ((dy + 40) % 4) < Math.ceil(k * 3 * stripes)) continue;
      px(cx - hw, cy + dy, hw * 2 + 1, 1);
    }
  }
  function drawMoon(m) {
    const R = 8, cx = Math.round(m.x), cy = Math.round(m.y);
    g.globalAlpha = 0.6; g.drawImage(halo, cx - haloR, cy - haloR); g.globalAlpha = 1;
    g.fillStyle = '#eef0ff';
    for (let dy = -R; dy <= R; dy++) { const hw = Math.round(Math.sqrt(R * R - dy * dy)); px(cx - hw, cy + dy, hw * 2 + 1, 1); }
    // seas on the moon
    g.fillStyle = '#c3c9e6';
    px(cx - 3, cy - 2, 3, 2); px(cx + 2, cy + 2, 2, 2); px(cx - 1, cy + 3, 2, 1); px(cx + 3, cy - 4, 1, 1);
  }

  // ------------------------------------------------------------- far land
  function drawFar(cam, t, sun) {
    const par = cam * 0.06, seg = 130;
    const lit = sun ? sun.x : W * 0.3;
    for (let i = Math.floor(par / seg) - 1; i <= Math.floor((par + W) / seg) + 1; i++) {
      if (hash(i) > 0.6) continue;
      const base = i * seg + hash(i + 0.3) * 60 - par;
      const n = 1 + Math.floor(hash(i + 0.6) * 3);
      for (let k = n - 1; k >= 0; k--) {
        const h = Math.round((10 + hash(i + 0.7) * 16) * (1 - k * 0.28));
        pyramid(Math.round(base + k * (h * 1.6)), HZ + 3, h, lit);
      }
    }
    // a lone obelisk now and then
    const par2 = cam * 0.09, seg2 = 340;
    for (let i = Math.floor(par2 / seg2) - 1; i <= Math.floor((par2 + W) / seg2) + 1; i++) {
      if (hash(i + 40) > 0.5) continue;
      const x = Math.round(i * seg2 + hash(i + 41) * 200 - par2), h = 12 + Math.round(hash(i + 42) * 6);
      g.fillStyle = pal.farShade; px(x, HZ + 3 - h, 3, h); px(x + 1, HZ + 2 - h, 1, 1);
      g.fillStyle = pal.farLit; px(lit > x ? x + 2 : x, HZ + 3 - h, 1, h);
    }
  }
  function pyramid(ax, base, h, lit) {
    const litRight = lit > ax;
    for (let r = 0; r < h; r++) {
      const y = base - h + r;
      g.fillStyle = litRight ? pal.farShade : pal.farLit; px(ax - r, y, r + 1, 1);
      g.fillStyle = litRight ? pal.farLit : pal.farShade; px(ax + 1, y, r, 1);
    }
  }

  function drawDunes(cam, t) {
    const par = cam * 0.18;
    const top = HZ - 12, bot = GY + SURF + 2;
    g.fillStyle = rim;
    for (let x = 0; x < W; x++) {
      const X = x + par;
      const y = Math.round(HZ + 2 - (4 + 4 * Math.sin(X * 0.011) + 2.5 * Math.sin(X * 0.027 + 1.3)));
      g.drawImage(dune, x & 3, y - top, 1, bot - y, x, y, 1, bot - y);
      // the crest catches the light
      px(x, y, 1, 1);
    }
    // palms
    const par2 = cam * 0.34, seg = 110;
    for (let i = Math.floor(par2 / seg) - 1; i <= Math.floor((par2 + W) / seg) + 1; i++) {
      if (hash(i + 7) > 0.5) continue;
      const n = 1 + (hash(i + 8) < 0.4 ? 1 : 0);
      for (let k = 0; k < n; k++) palm(i * seg + hash(i + 9 + k) * 70 + k * 9 - par2, GY + 2, 13 + hash(i + 10 + k) * 10, (hash(i + 11 + k) - 0.5) * 8, t, i + k);
    }
  }
  const FRONDS = [[-1, 0.95, 9], [-1, 0.45, 11], [-1, 0.05, 8], [1, 1.0, 9], [1, 0.5, 11], [1, 0.1, 8], [-0.35, 1.45, 5]];
  function palm(bx, by, h, lean, t, seed) {
    let tx = bx, ty = by;
    for (let s = 0; s <= h; s++) {
      const k = s / h; tx = bx + lean * k * k; ty = by - s;
      g.fillStyle = s % 3 === 0 ? pal.midLit : pal.mid;
      px(tx, ty, s < h * 0.4 ? 2 : 1, 1);
      g.fillStyle = pal.mid; if (s % 3 === 0) px(tx + 1, ty, 1, 1);
    }
    g.fillStyle = pal.mid;
    const sway = Math.sin(t * 1.1 + seed * 1.7) * 0.07;
    for (const [dir, a0, len] of FRONDS) {
      const a = a0 + sway * (dir > 0 ? 1 : -1);
      for (let s = 1; s <= len; s++) {
        const x = tx + dir * Math.cos(a) * s * 1.1, y = ty - Math.sin(a) * s * 0.8 + 0.055 * s * s;
        px(x, y, 1, 1);
        if (s < len * 0.55) px(x, y + 1, 1, 1);
      }
    }
    px(tx - 1, ty - 1, 3, 2);
    g.fillStyle = pal.ink2; px(tx - 1, ty + 1, 1, 1); px(tx + 1, ty + 1, 1, 1);
  }

  // ------------------------------------------------------------- the bank, the earth, the pools
  function drawGround(w, cam, t) {
    const off = Math.floor(cam) % 64;
    g.drawImage(earth, -off, GY);
    // pools
    for (const p of w.pools) {
      const a = Math.max(0, Math.floor(p.x0 - cam)), b = Math.min(W, Math.ceil(p.x1 - cam));
      if (b <= 0 || a >= W) continue;
      // under the bank's lip, the sky shows through
      g.fillStyle = pal.midLit; px(a, GY, b - a, SURF);
      for (let x = a; x < b; x++) {
        const bed = Math.round(w.bedAt(x + cam));
        if (bed <= SURF) continue;
        g.drawImage(water, (x + Math.floor(cam)) & 3, SURF, 1, bed - SURF, x, GY + SURF, 1, bed - SURF);
      }
      // the bed: a lip of light sand
      g.fillStyle = pal.groundDark;
      for (let x = a; x < b; x++) { const bed = Math.round(w.bedAt(x + cam)); if (bed > SURF) px(x, GY + bed, 1, 1); }
      // light from above, in slow slanting shafts
      g.fillStyle = pal.waterLine;
      for (let s = 0; s < 3; s++) {
        const sx = p.x0 + ((s * 53 + t * 6) % (p.x1 - p.x0)) - cam;
        for (let y = SURF + 1; y < BED; y += 1) {
          const x = sx - (y - SURF) * 0.45;
          if (x < a || x > b) continue;
          if (y > w.bedAt(x + cam) - 1) continue;
          g.globalAlpha = 0.12 * (1 - (y - SURF) / DEPTHF);
          if (((y + Math.round(x)) & 1) === 0) px(x, GY + y, 4, 1);
        }
      }
      g.globalAlpha = 1;
      // weeds on the bed
      g.fillStyle = pal.ink2;
      for (let x = Math.ceil(p.x0 + BANK); x < p.x1 - BANK; x += 7) {
        if (hash(x) > 0.55) continue;
        const sx = x - cam; if (sx < -4 || sx > W + 4) continue;
        const bed = w.bedAt(x), hh = 4 + Math.floor(hash(x + 1) * 9);
        g.globalAlpha = 0.55;
        for (let k = 0; k < hh; k++) px(sx + Math.sin(t * 1.6 + x + k * 0.4) * (k / hh) * 1.6, GY + bed - k, 1, 1);
      }
      g.globalAlpha = 1;
    }
    // little tufts and stones on the bank
    g.fillStyle = pal.groundDark;
    for (let i = Math.floor(cam / 23); i < (cam + W) / 23; i++) {
      const x = i * 23 + Math.floor(hash(i + 0.1) * 16);
      if (w.poolAt(x) || w.poolAt(x + 4)) continue;
      const k = hash(i + 0.2), sx = x - Math.floor(cam);
      if (k < 0.3) { px(sx, GY - 1); px(sx + 2, GY - 2); px(sx + 1, GY - 1); px(sx + 3, GY - 1); }
      else if (k < 0.45) { px(sx, GY - 1, 3, 1); px(sx + 1, GY - 2, 1, 1); }
    }
    // things buried in the bank: bones, a jar, an ankh, somebody's teeth
    g.fillStyle = pal.groundDark;
    const eh = H - GY;
    if (eh > BED + 14) for (let i = Math.floor((cam - 40) / 71); i < (cam + W) / 71; i++) {
      if (hash(i + 0.33) > 0.42) continue;
      const kind = BURIED[Math.floor(hash(i + 0.44) * BURIED.length)], x = i * 71 + Math.floor(hash(i + 0.55) * 40);
      const y = Math.round(BED + 6 + hash(i + 0.66) * Math.max(0, Math.min(eh - BED - 6 - kind.h - 4, 90)));
      if (y < 18 + kind.h && (w.poolAt(x) || w.poolAt(x + kind.w))) continue;
      g.globalAlpha = 0.8; spr(kind, x - Math.floor(cam), GY + y, maps.buried); g.globalAlpha = 1;
    }
    // papyrus where the bank meets the water
    for (const p of w.pools) for (const [edge, dir] of [[p.x0, -1], [p.x1, 1]]) {
      const sx = edge - cam; if (sx < -20 || sx > W + 20) continue;
      for (let k = 0; k < 5; k++) papyrus(sx + dir * (1 + k * 4) + (k % 2), GY + (k % 2), 9 + ((k * 7 + Math.round(edge)) % 9), t, edge + k);
    }
  }
  const DEPTHF = BED - SURF;
  function papyrus(x, base, h, t, seed) {
    g.fillStyle = pal.ink2;
    const sway = Math.sin(t * 1.4 + seed) * 1.2;
    for (let s = 0; s < h; s++) px(x + sway * (s / h) * (s / h), base - s);
    // the head: a spray of fine rays, like an open umbrella
    const tx = x + sway, ty = base - h;
    for (let r = -3; r <= 3; r++) {
      const a = r * 0.42 + sway * 0.15, L = 5 - Math.abs(r) * 0.3;
      for (let s = 1; s <= L; s++) px(tx + Math.sin(a) * s, ty - Math.cos(a) * s * 0.75);
    }
  }

  // ------------------------------------------------------------- ledges
  function drawPlats(w, cam) {
    for (const p of w.plats) {
      const x = Math.round(p.x - cam), y = GY + p.top;
      if (x > W || x + p.w < 0) continue;
      if (p.kind === 'raft') {
        g.fillStyle = pal.ink2; px(x, y, p.w, 3);
        g.fillStyle = pal.groundTop; px(x + 1, y, p.w - 2, 1);
        g.fillStyle = pal.ink; for (let i = 4; i < p.w - 2; i += 7) px(x + i, y, 1, 3);
        px(x - 1, y + 1, 1, 1); px(x + p.w, y + 1, 1, 1);
        continue;
      }
      // sandstone, cut in blocks, with a carving here and there
      g.fillStyle = pal.farLit; px(x, y, p.w, 5);
      g.fillStyle = pal.groundTop; px(x, y, p.w, 1);
      g.fillStyle = pal.farShade; px(x, y + 4, p.w, 1);
      for (let i = 8; i < p.w - 2; i += 9) px(x + i, y + 1, 1, 3);
      g.fillStyle = pal.ink2;
      for (let i = 3; i < p.w - 4; i += 9) {
        const k = hash(p.x + i);
        if (k < 0.25) { px(x + i, y + 2, 1, 1); px(x + i + 2, y + 2, 1, 1); }
        else if (k < 0.45) { px(x + i, y + 2, 3, 1); px(x + i + 1, y + 1, 1, 1); }
        else if (k < 0.6) { px(x + i + 1, y + 1, 1, 2); px(x + i, y + 3, 3, 1); }
      }
      // its shadow on the sand below
      g.globalAlpha = 0.25; g.fillStyle = pal.groundDark;
      for (let i = 0; i < p.w; i += 2) px(x + i + 2, GY + 1, 1, 1);
      g.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------- what is in the way
  function drawObs(w, cam, t) {
    const I = maps.ink;
    for (const o of w.obs) {
      const x = Math.round(o.x - cam);
      if (x > W + 40 || x < -60) continue;
      switch (o.kind) {
        case 'jar': for (let k = 0; k < o.n; k++) spr(SP.JAR, x, GY - 9 - k * 8, I); break;
        case 'column': {
          g.fillStyle = pal.ink; px(x + 1, GY - o.h + 2, 7, o.h - 2); px(x, GY - 2, 9, 2);
          g.fillStyle = pal.ink2; px(x + 3, GY - o.h + 3, 1, o.h - 6); px(x + 5, GY - o.h + 3, 1, o.h - 6);
          g.fillStyle = pal.ink; px(x + 1, GY - o.h, 2, 2); px(x + 5, GY - o.h + 1, 3, 1);
          break;
        }
        case 'thorns': for (let i = 0; i < o.w; i += 8) spr(SP.THORNS, x + i, GY - 3, I); break;
        case 'cobra': {
          const r = Math.round(o.rise * 11);
          if (r > 0) {
            const fr = SP.COBRA[Math.floor(t * 3 + o.ph) & 1];
            g.save(); g.beginPath(); g.rect(x - 4, GY - 4 - r - 1, 20, r + 1); g.clip();
            spr(fr, x + 1, GY - 4 - r - 1, I); g.restore();
          }
          spr(SP.BASKET, x, GY - 4, I);
          break;
        }
        case 'scarab': {
          const fr = SP.SCARAB[Math.floor(o.t * 10) & 1];
          spr(fr, x + 7, GY - 5, I);
          // the dung ball, turning
          g.fillStyle = pal.ink2; px(x + 1, GY - 7, 5, 7); px(x, GY - 6, 7, 5);
          g.fillStyle = pal.ink; const a = -o.t * 9; px(x + 3 + Math.round(Math.cos(a) * 2), GY - 4 + Math.round(Math.sin(a) * 2));
          break;
        }
        case 'ibis': spr(SP.IBIS[Math.floor(o.t * 7) & 1], x, GY + o.y - 6, I); break;
        case 'log': spr(SP.LOG, x, GY + SURF - 2 + (o.bob || 0), I); break;
        case 'boat': drawBoat(o, x, t); break;
        case 'hippo': drawHippo(o, x, t); break;
        case 'catfish': spr(SP.CATFISH[Math.floor(o.t * 4) & 1], x, GY + (o.yy ?? o.y) - 2, I); break;
        case 'nose': spr(SP.NOSE, x, GY + BED - 10, I); break;
      }
    }
  }
  function drawBoat(o, x, t) {
    const y = GY + SURF, rock = Math.round(Math.sin(o.t * 1.7) * 0.6);
    // hull
    g.fillStyle = pal.ink;
    px(x, y - 4 + rock, 26, 2); px(x + 2, y - 2 + rock, 22, 2); px(x + 5, y + rock, 16, 2); px(x - 1, y - 5 + rock, 2, 1); px(x + 25, y - 6 + rock, 2, 2);
    // mast and the slanting yard of a felucca
    px(x + 13, y - 30 + rock, 1, 26);
    g.fillStyle = pal.sail;
    for (let r = 0; r < 24; r++) { const wdt = Math.round(r * 0.75); px(x + 13 - wdt, y - 28 + r + rock, wdt, 1); }
    g.fillStyle = pal.ink;
    for (let r = 0; r < 28; r++) px(x + 14 - r * 0.62, y - 34 + r + rock);
    // the fisherman and his rod
    px(x + 19, y - 9 + rock, 2, 5); px(x + 19, y - 11 + rock, 2, 2);
    for (let i = 0; i < 6; i++) px(x + 20 + i * 0.5, y - 11 - i + rock);
    g.fillStyle = pal.ink2; px(x + 17, y + 2, 1, o.hook - SURF - 2);
    spr(SP.HOOK, x + 16, GY + o.hook - 1, maps.ink);
    // a worm on it, of course
    g.fillStyle = pal.gum; px(x + 16, GY + o.hook + 2 + (Math.sin(t * 8) > 0 ? 1 : 0), 1, 1);
  }
  function drawHippo(o, x, t) {
    // most of it is a dark shape in the water
    g.fillStyle = pal.ink2;
    const top = GY + SURF + 1;
    const bh = BED - SURF - 8;
    for (let r = 0; r < bh; r++) { const k = (r + 0.5) / bh * 2 - 1, hw = Math.round(12.5 * Math.sqrt(1 - k * k * 0.85)); px(x + 13 - hw, top + r, hw * 2, 1); }
    px(x + 4, GY + BED - 8, 5, 8); px(x + 17, GY + BED - 8, 5, 8);
    g.fillStyle = pal.ink; px(x + 2, top + 2, 2, 1); px(x + 1, top + 3, 1, 3);
    const yawn = o.yawn || 0;
    if (yawn > 0.25) {
      const open = Math.round(yawn * 5);
      g.fillStyle = pal.ink; px(x + 1, GY + SURF - 2 - open, 12, 2); px(x + 1, GY + SURF - open, 2, open);
      g.fillStyle = pal.gum; px(x + 3, GY + SURF - open, 9, open);
      g.fillStyle = pal.bone; px(x + 3, GY + SURF - open, 1, 2); px(x + 10, GY + SURF - open, 1, 2);
      spr(SP.HIPPO.calm, x + 12, GY + SURF - 3, maps.ink);
    } else spr(SP.HIPPO.calm, x + 6, GY + SURF - 3 + (Math.sin(o.t * 2) > 0.7 ? 1 : 0), maps.ink);
  }

  // ------------------------------------------------------------- treasure
  function drawLoot(w, cam, t) {
    for (const l of w.loot) {
      const x = Math.round(l.x - cam), bob = Math.round(Math.sin(l.t * 3) * 1);
      if (x < -12 || x > W + 12) continue;
      if (l.got >= 0) {
        const k = l.got / 0.6;
        g.globalAlpha = 1 - k; g.fillStyle = l.kind === 'gold' ? pal.gold : pal.bone;
        const r = 2 + k * 8;
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + k; px(x + Math.cos(a) * r, GY + l.y + Math.sin(a) * r - k * 6); }
        g.globalAlpha = 1; continue;
      }
      if (l.kind === 'shades') {
        spr(SP.SHADES, x - 5, GY + l.y - 1 + bob, maps.shades);
        if ((l.t * 1.3) % 2 < 0.25) { g.fillStyle = '#ffffff'; px(x - 3 + ((l.t * 1.3) % 2) * 24, GY + l.y + bob, 1, 1); }
        continue;
      }
      // the teeth chatter in little bursts
      const talk = Math.sin(l.t * 1.7) > 0.2 && Math.sin(l.t * 22) > 0;
      const set = l.kind === 'gold' ? SP.GOLD : SP.TEETH;
      spr(talk ? set.open : set.shut, x - 4, GY + l.y - 3 + bob, maps.loot);
      const glint = (l.t * 0.9 + l.x * 0.01) % 3;
      if (glint < 0.3 || l.kind === 'gold' && glint < 1.2 && Math.sin(l.t * 9) > 0.5) {
        g.fillStyle = '#ffffff'; const gx = x + 3, gy = GY + l.y - 4 + bob;
        px(gx, gy - 1); px(gx, gy + 1); px(gx - 1, gy); px(gx + 1, gy);
      }
    }
  }

  // ------------------------------------------------------------- the croc and the plover
  function crocFrame(w, t) {
    const c = w.croc;
    if (c.mode === 'dead') return SP.CROC.dead;
    if (w.idle) return SP.CROC.runA;
    if (c.chompT > 0) return SP.CROC.chomp;
    if (c.duck) return SP.CROC.duck;
    if (c.mode === 'air') return SP.CROC.jump;
    if (c.mode === 'water') return Math.floor(c.step) & 1 ? SP.CROC.swimA : SP.CROC.swimB;
    return Math.floor(c.step) & 1 ? SP.CROC.runA : SP.CROC.runB;
  }
  function drawCroc(w, t) {
    const c = w.croc, fr = crocFrame(w, t);
    const x = c.cx, y = GY + Math.round(c.y) - fr.h;
    if (c.hurtT > 0 && Math.floor(t * 16) % 2) return { x, y, fr };
    const blink = w.idle || (t % 4.3) < 0.12;
    spr(fr, x, y, blink ? maps.blink : maps.croc);
    if (c.shades && c.mode !== 'dead' && fr !== SP.CROC.sleep) spr(SP.SHADES, x + SP.CROC_EYE.x - 3 + (fr === SP.CROC.duck ? 0 : 0), y + (fr === SP.CROC.duck ? 0 : 1), maps.shades);
    return { x, y, fr };
  }
  const plover = { x: 0, y: 0, vx: 0, vy: 0, flying: false, seen: false };
  function drawPlover(w, dt, t, pos) {
    const c = w.croc;
    let tx, ty, perch = false;
    if (c.mode === 'dead') { tx = c.cx + 26 + Math.sin(t * 3) * 8; ty = GY - 34 + Math.cos(t * 2.5) * 4; }
    else if (c.under || (c.mode === 'water' && c.y > FLOAT + 2)) { tx = c.cx + 12 + Math.sin(t * 2) * 3; ty = GY + SURF - 14 + Math.sin(t * 4) * 2; }
    else if (pos.fr === SP.CROC.duck) { tx = pos.x + 14; ty = pos.y - 4; perch = true; }
    else { tx = pos.x + 14; ty = pos.y - 3; perch = true; }
    if (!plover.seen) { plover.x = tx; plover.y = ty; plover.seen = true; }
    const d = Math.hypot(tx - plover.x, ty - plover.y);
    // once it sits, it holds on, through every jump
    if (perch && (d < 3 || !plover.flying)) { plover.x = tx; plover.y = ty; plover.vx = plover.vy = 0; plover.flying = false; }
    else {
      plover.flying = true;
      const k = perch ? 60 : 18;
      plover.vx += ((tx - plover.x) * k - plover.vx * (perch ? 14 : 6)) * dt;
      plover.vy += ((ty - plover.y) * k - plover.vy * (perch ? 14 : 6)) * dt;
      plover.x += plover.vx * dt; plover.y += plover.vy * dt;
    }
    const flap = plover.flying || c.mode === 'air';
    const fr = flap ? (Math.floor(t * 14) & 1 ? SP.PLOVER.flyA : SP.PLOVER.flyB) : SP.PLOVER.perch;
    spr(fr, plover.x, plover.y - (flap ? 0 : 1), maps.plover);
    // on the title it picks the croc's teeth
    if (w.idle && !plover.flying && Math.sin(t * 2.2) > 0.6) { g.fillStyle = PUPIL; px(plover.x + 6, plover.y + 1, 1, 1); }
  }

  // ------------------------------------------------------------- the river's skin
  function drawWaterTop(w, cam, t, sun, moon) {
    for (const p of w.pools) {
      const a = Math.max(0, Math.floor(p.x0 - cam)), b = Math.min(W, Math.ceil(p.x1 - cam));
      if (b <= 0 || a >= W) continue;
      // the world above, upside down and shivering, in the top of the water
      for (let r = 0; r < 16; r++) {
        const sy = GY + SURF - 1 - r, dy = GY + SURF + 1 + r, off = Math.round(Math.sin(t * 2.4 + r * 0.9) * (0.6 + r * 0.06));
        g.globalAlpha = 0.34 * (1 - r / 16);
        g.drawImage(lo, a, sy, b - a, 1, a + off, dy, b - a, 1);
      }
      g.globalAlpha = 1;
      // tint everything under the surface
      g.globalAlpha = 0.38; g.fillStyle = pal.water;
      for (let x = a; x < b; x++) { const bed = Math.round(w.bedAt(x + cam)); if (bed > SURF + 1) px(x, GY + SURF + 1, 1, bed - SURF - 1); }
      g.globalAlpha = 1;
      // the surface line, broken by light
      for (let x = a; x < b; x++) {
        const X = x + Math.floor(cam), k = Math.sin(X * 0.4 + t * 3) + Math.sin(X * 0.13 - t * 2);
        g.fillStyle = pal.waterLine; g.globalAlpha = k > 0.6 ? 1 : 0.55; px(x, GY + SURF, 1, 1);
        if (k > 1.5) { g.globalAlpha = 0.5; px(x, GY + SURF + 2, 1, 1); }
      }
      g.globalAlpha = 1;
      // the sun (or moon) laid on the water in bars
      const body = sun || moon;
      if (body) {
        g.fillStyle = sun ? pal.sun : '#eef0ff';
        for (let r = 0; r < 9; r++) {
          const wd = Math.max(1, Math.round((sun ? 9 : 6) - r * 0.8 + Math.sin(t * 3 + r) * 1.5)), x = Math.round(body.x + Math.sin(t * 2.2 + r * 1.7) * 2 - wd / 2);
          if (x < a || x + wd > b) continue;
          g.globalAlpha = 0.75 - r * 0.07; px(x, GY + SURF + 1 + r * 2, wd, 1);
        }
        g.globalAlpha = 1;
      }
    }
    // lotus pads on the surface
    for (const d of w.decor) {
      const x = Math.round(d.x - cam + Math.sin(t * 0.8 + d.ph) * 1.5);
      if (x < -6 || x > W + 6) continue;
      spr(SP.LOTUS[d.v], x, GY + SURF - (d.v ? 0 : 1), maps.lotus);
    }
  }

  // ------------------------------------------------------------- bits that fly
  function drawFx(fx, cam) {
    for (const f of fx) {
      g.globalAlpha = Math.max(0, Math.min(1, f.life / (f.max * 0.5)));
      g.fillStyle = f.col === 'water' ? pal.waterLine : f.col === 'dust' ? pal.groundTop : f.col === 'gold' ? pal.gold : f.col === 'bone' ? pal.bone : f.col === 'shades' ? PUPIL : f.col;
      const x = f.x - cam, y = GY + f.y;
      if (f.kind === 'bubble') { px(x, y - 1); px(x - 1, y); px(x + 1, y); px(x, y + 1); }
      else if (f.kind === 'z') { px(x, y, 4, 1); px(x + 2, y + 1); px(x + 1, y + 2); px(x, y + 3, 4, 1); }
      else if (f.kind === 'shades') { g.globalAlpha = 1; spr(SP.SHADES, x - 5, y, maps.shades, false, f.flip); }
      else px(x, y, f.size || 1, f.size || 1);
    }
    g.globalAlpha = 1;
  }

  function drawFlies(t) {
    if (pal.firefly < 0.05) return;
    for (const f of flies) {
      const x = ((f.x + Math.sin(t * f.sp + f.ph) * 14 - t * 3) % W + W) % W, y = f.y + Math.sin(t * f.sp * 1.7 + f.ph) * 6;
      const on = (Math.sin(t * 1.3 + f.ph * 3) + 1) / 2;
      if (on < 0.3) continue;
      g.globalAlpha = pal.firefly * on * 0.35; g.fillStyle = '#e8ff8a';
      px(x - 1, y, 3, 1); px(x, y - 1, 1, 3);
      g.globalAlpha = pal.firefly * on; g.fillStyle = '#fbffd0'; px(x, y);
    }
    g.globalAlpha = 1;
  }

  // the thumb hints in the bottom corners of a touch screen
  function drawHints(hint) {
    if (!hint || hint.a <= 0.01) return;
    const y = H - 12, l = 7, r = W - 15;
    for (const [x, up, on] of [[l, false, hint.down], [r, true, hint.up]]) {
      g.globalAlpha = hint.a * (on ? 0.95 : 0.4); g.fillStyle = pal.bone;
      for (let i = 0; i < 4; i++) px(x + i, up ? y + i : y + 3 - i, 8 - i * 2, 1);
      px(x + 3, up ? y + 4 : y - 3, 2, 3);
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------- one frame
  function render(w, { t, dt, p, hint }) {
    setHour(p);
    const cam = w.cam;
    g.imageSmoothingEnabled = false;
    const { sun, moon } = drawSky(t, p, cam);
    drawFar(cam, t, sun);
    drawDunes(cam, t);
    drawGround(w, cam, t);
    drawPlats(w, cam);
    drawObs(w, cam, t);
    drawLoot(w, cam, t);
    const pos = drawCroc(w, t);
    drawFx(w.fx.filter((f) => f.y > SURF), cam);
    drawWaterTop(w, cam, t, sun, moon);
    drawPlover(w, dt, t, pos);
    drawFx(w.fx.filter((f) => f.y <= SURF), cam);
    drawFlies(t);
    drawHints(hint);
    out.imageSmoothingEnabled = false;
    out.drawImage(lo, 0, 0, W * S, H * S);
  }

  // for ?debug: every sprite on one sheet
  function sheet(p = 0.3) {
    setHour(p); g.fillStyle = pal.ground; g.fillRect(0, 0, W, H);
    const rows = [
      [[SP.CROC.runA, maps.croc], [SP.CROC.runB, maps.croc], [SP.CROC.jump, maps.croc], [SP.CROC.chomp, maps.croc], [SP.CROC.swimA, maps.croc], [SP.CROC.swimB, maps.croc]],
      [[SP.CROC.duck, maps.croc], [SP.CROC.dead, maps.croc], [SP.PLOVER.perch, maps.plover], [SP.PLOVER.flyA, maps.plover], [SP.PLOVER.flyB, maps.plover], [SP.TEETH.open, maps.loot], [SP.TEETH.shut, maps.loot], [SP.GOLD.open, maps.loot], [SP.GOLD.shut, maps.loot], [SP.SHADES, maps.shades]],
      [[SP.JAR, maps.ink], [SP.BASKET, maps.ink], [SP.COBRA[0], maps.ink], [SP.COBRA[1], maps.ink], [SP.SCARAB[0], maps.ink], [SP.IBIS[0], maps.ink], [SP.IBIS[1], maps.ink], [SP.THORNS, maps.ink], [SP.LOG, maps.ink]],
      [[SP.HIPPO.calm, maps.ink], [SP.CATFISH[0], maps.ink], [SP.CATFISH[1], maps.ink], [SP.NOSE, maps.ink], [SP.HOOK, maps.ink], [SP.FISHBONE, maps.ink], [SP.ANKH, maps.ink], [SP.SKULL, maps.ink], [SP.LOTUS[0], maps.lotus]],
    ];
    let y = 4;
    for (const r of rows) { let x = 4, mh = 0; for (const [sp, m] of r) { spr(sp, x, y, m); x += sp.w + 4; mh = Math.max(mh, sp.h); } y += mh + 4; }
    out.drawImage(lo, 0, 0, W * S, H * S);
  }

  return { lo, sheet, resize, render, get pal() { return pal; }, get size() { return { W, H, S, GY, CX }; }, sunState };
}
