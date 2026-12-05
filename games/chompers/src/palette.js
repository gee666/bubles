// The colours of the hour. A run goes through dawn, noon, dusk and night and
// back to dawn. Each hour holds for a while, then melts into the next. The
// palette is worked out in steps (STEPS per day) so sprite colours and the
// dithered sky only need baking again when the step changes.

export const STEPS = 160;
export const DAY_SECONDS = 150;

const HOURS = [
  { // dawn
    skyTop: '#2f2c57', skyMid: '#a06a8e', skyBot: '#f6a98a', sun: '#fff1cc', glow: '#f9c39a', cloud: '#f7c2a6',
    farLit: '#e1a08c', farShade: '#a46679', mid: '#6b4569', midLit: '#8a5b78',
    ground: '#c58c74', groundTop: '#f0c6a0', groundDark: '#9a6262', earth: '#8a5560', earthDeep: '#2c1d38',
    water: '#7182b4', waterDeep: '#2a2f60', waterLine: '#ffdcbf',
    ink: '#33213f', ink2: '#6d4a68', croc: '#4f7046', crocDark: '#2f4636', crocBelly: '#d6c995', eye: '#fff6e0',
    sail: '#f8e6d4', star: 0.25, bone: '#fffaf0', gum: '#ff8ea4', gold: '#ffd25e', firefly: 0,
  },
  { // noon
    skyTop: '#4fa9c4', skyMid: '#a9d6d2', skyBot: '#f4ebcf', sun: '#fffdf0', glow: '#fff3c4', cloud: '#ffffff',
    farLit: '#f3d8a0', farShade: '#c99f6a', mid: '#b48f60', midLit: '#cba673',
    ground: '#e6c58d', groundTop: '#fbe8bd', groundDark: '#c39a63', earth: '#b48555', earthDeep: '#4f3427',
    water: '#3aa0ad', waterDeep: '#114b62', waterLine: '#ecfff9',
    ink: '#3a2922', ink2: '#7c5c42', croc: '#4c8a3b', crocDark: '#2a542f', crocBelly: '#e0dba0', eye: '#ffffff',
    sail: '#fffbf2', star: 0, bone: '#fffcf2', gum: '#ff8ea4', gold: '#ffcf4a', firefly: 0,
  },
  { // dusk
    skyTop: '#241a4a', skyMid: '#a8406a', skyBot: '#ff9255', sun: '#ffde84', glow: '#ffaa62', cloud: '#ff9b74',
    farLit: '#cf5f55', farShade: '#7a2e50', mid: '#4a1f46', midLit: '#6a2c50',
    ground: '#8a4650', groundTop: '#d0785e', groundDark: '#5e2c48', earth: '#552844', earthDeep: '#180e28',
    water: '#8b4a7a', waterDeep: '#28133e', waterLine: '#ffc77e',
    ink: '#1d0f27', ink2: '#4e2a4c', croc: '#477a4c', crocDark: '#24402f', crocBelly: '#dcb680', eye: '#fff0d8',
    sail: '#ffdcbc', star: 0.15, bone: '#fff4e4', gum: '#ff8098', gold: '#ffc94a', firefly: 0.5,
  },
  { // night
    skyTop: '#050816', skyMid: '#0f1838', skyBot: '#25336a', sun: '#eef2ff', glow: '#7f96d6', cloud: '#2a3870',
    farLit: '#3c4a80', farShade: '#212a54', mid: '#141b3a', midLit: '#1c2549',
    ground: '#2a3060', groundTop: '#5464a6', groundDark: '#1b2048', earth: '#181c3c', earthDeep: '#05060f',
    water: '#1b3568', waterDeep: '#060c22', waterLine: '#bcd0ff',
    ink: '#c4cdf0', ink2: '#7482b8', croc: '#66a676', crocDark: '#356048', crocBelly: '#cfe0b8', eye: '#ffffff',
    sail: '#aab8e4', star: 1, bone: '#f2f4ff', gum: '#ff9fb6', gold: '#ffd76a', firefly: 1,
  },
];

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const RGB = HOURS.map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v])));
const smooth = (a, b, t) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

// p: 0..1 through the day. Returns colours as css strings and as [r,g,b] in .rgb
export function paletteAt(p) {
  p = ((p % 1) + 1) % 1;
  const f = p * 4, i = Math.floor(f) % 4, j = (i + 1) % 4;
  // hold each hour, then melt into the next
  const k = smooth(0.5, 1, f - Math.floor(f));
  const a = RGB[i], b = RGB[j], out = { rgb: {} };
  for (const key in a) {
    if (typeof a[key] === 'number') { out[key] = a[key] + (b[key] - a[key]) * k; continue; }
    const c = [0, 1, 2].map((n) => Math.round(a[key][n] + (b[key][n] - a[key][n]) * k));
    out.rgb[key] = c; out[key] = `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  return out;
}

// 4x4 ordered dither: the whole picture uses it, for that old printed look
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// A vertical ramp through the given colour stops, dithered into a few bands.
// stops: [[t, [r,g,b]], ...] with t from 0 at the top to 1 at the bottom.
export function rampCanvas(w, h, stops, bands = 7) {
  const cv = document.createElement('canvas'); cv.width = Math.max(1, w); cv.height = Math.max(1, h);
  const g = cv.getContext('2d'), img = g.createImageData(cv.width, cv.height), d = img.data;
  const at = (t) => {
    let s = 0; while (s < stops.length - 2 && t > stops[s + 1][0]) s++;
    const [t0, c0] = stops[s], [t1, c1] = stops[s + 1], k = Math.max(0, Math.min(1, (t - t0) / (t1 - t0 || 1)));
    return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k];
  };
  const cache = [];
  for (let b = 0; b <= bands; b++) cache.push(at(b / bands).map(Math.round));
  for (let y = 0; y < cv.height; y++) {
    const t = (y / Math.max(1, cv.height - 1)) * bands, b0 = Math.floor(t), fr = t - b0;
    for (let x = 0; x < cv.width; x++) {
      const c = cache[Math.min(bands, fr > dither(x, y) ? b0 + 1 : b0)], o = (y * cv.width + x) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return cv;
}
