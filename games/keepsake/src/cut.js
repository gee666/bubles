// The jigsaw cut. A picture is split into cols x rows cells, and every seam
// between two cells gets one tab, pointing either way. Nothing here draws to
// the screen or knows about pixels; a seam is a list of points in cell units.
//
// A seam is three Bezier curves end to end, ten points: the shoulder, the neck
// and round head of the tab, the other shoulder. `l` runs along the seam from
// 0 to 1 and `w` is the distance from it, in cells.

export const COUNTS = [2, 4, 9, 16, 32, 48, 70, 100, 150, 200, 300, 400, 500, 650, 800, 1000];

const TAB = 0.1;     // half the width of a tab's head, as a part of the cell
const JITTER = 0.04; // how far each tab strays from the textbook shape
// no tab reaches further out of its cell than this part of the cell's size
export const REACH = 0.31;

export function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The grid closest to `target` pieces that keeps the pieces near square.
export function gridFor(w, h, target) {
  let best = null;
  for (let cols = 1; cols <= 90; cols++) {
    const guess = Math.round((cols * h) / w);
    for (let rows = Math.max(1, guess - 1); rows <= guess + 1; rows++) {
      const n = cols * rows, lean = Math.abs(Math.log(w / cols / (h / rows)));
      if (n < 2) continue;
      // in a small puzzle one piece more or less matters more than their shape
      const score = (Math.abs(n - target) / target) * (target < 20 ? 4 : 1) + lean * 1.5;
      if (!best || score < best.score) best = { cols, rows, n, score };
    }
  }
  return { cols: best.cols, rows: best.rows, n: best.n };
}

// One line of seams, e.g. everything between row 2 and row 3. Neighbouring
// seams leave and enter their shared corner in the same direction.
function seamLine(count, rnd) {
  const u = () => (rnd() * 2 - 1) * JITTER;
  const out = [];
  let e = u(), flip = rnd() < 0.5;
  for (let i = 0; i < count; i++) {
    const was = flip;
    flip = rnd() < 0.5;
    const a = flip === was ? e : -e, b = u(), c = u(), d = u();
    e = u();
    const s = flip ? -1 : 1, T = TAB;
    out.push(Float32Array.of(
      0, 0,
      0.2, a * s,
      0.5 + b + d, (-T + c) * s,
      0.5 - T + b, (T + c) * s,
      0.5 - 2 * T + b - d, (3 * T + c) * s,
      0.5 + 2 * T + b - d, (3 * T + c) * s,
      0.5 + T + b, (T + c) * s,
      0.5 + b + d, (-T + c) * s,
      0.8, -e * s,
      1, 0,
    ));
  }
  return out;
}

// H[r][c] is the seam above cell (c, r), for r from 1. V[c][r] is the seam to
// the left of cell (c, r), for c from 1. The same seed gives the same cut.
export function makeCut(cols, rows, seed) {
  const rnd = mulberry(seed);
  const H = [null], V = [null];
  for (let r = 1; r < rows; r++) H.push(seamLine(cols, rnd));
  for (let c = 1; c < cols; c++) V.push(seamLine(rows, rnd));
  return { cols, rows, H, V };
}

// Adds one seam to a path. map(l, w) turns seam units into the path's units.
function along(path, p, back, X, Y) {
  for (let k = 0; k < 3; k++) {
    const i = back ? 8 - 3 * k : 1 + 3 * k, st = back ? -1 : 1;
    const a = i * 2, b = (i + st) * 2, c = (i + 2 * st) * 2;
    path.bezierCurveTo(X(p[a], p[a + 1]), Y(p[a], p[a + 1]), X(p[b], p[b + 1]), Y(p[b], p[b + 1]), X(p[c], p[c + 1]), Y(p[c], p[c + 1]));
  }
}

// The outline of the piece at (c, r), with its top left corner at 0,0 and
// cells pw x ph in size. Works on a Path2D or on a canvas context.
export function pieceOutline(path, cut, c, r, pw, ph) {
  const { cols, rows, H, V } = cut;
  path.moveTo(0, 0);
  if (r > 0) along(path, H[r][c], false, (l) => l * pw, (l, w) => w * ph); else path.lineTo(pw, 0);
  if (c < cols - 1) along(path, V[c + 1][r], false, (l, w) => pw + w * pw, (l) => l * ph); else path.lineTo(pw, ph);
  if (r < rows - 1) along(path, H[r + 1][c], true, (l) => l * pw, (l, w) => ph + w * ph); else path.lineTo(0, ph);
  if (c > 0) along(path, V[c][r], true, (l, w) => w * pw, (l) => l * ph); else path.lineTo(0, 0);
  path.closePath();
  return path;
}

// Every seam of the cut as one open path, for showing where the cuts will go.
export function seamsOutline(path, cut, pw, ph) {
  const { cols, rows, H, V } = cut;
  for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
    path.moveTo(c * pw, r * ph);
    along(path, H[r][c], false, (l) => (c + l) * pw, (l, w) => (r + w) * ph);
  }
  for (let c = 1; c < cols; c++) for (let r = 0; r < rows; r++) {
    path.moveTo(c * pw, r * ph);
    along(path, V[c][r], false, (l, w) => (c + w) * pw, (l) => (r + l) * ph);
  }
  return path;
}
