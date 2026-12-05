// The rules of Whalesong, with nothing about drawing or time in them.
//
// It is the classic falling-block game: a well 10 wide and 20 deep, seven
// shapes dealt from a shuffled bag, the usual rotation with wall kicks, a held
// piece, and the usual scores. Two rows above the well are open water where a
// new piece appears.
//
// The one thing that is not classic is the song. Cleared lines fill a shell,
// and a full shell calls the whale. Its song shakes every stone straight down
// into the holes below it, and any rows that fill up that way are cleared.

export const COLS = 10, ROWS = 22, TOP = 2;
export const SONG_FULL = 10;
// how much one clear of 1..4 lines adds to the shell
const SONG_GAIN = [0, 1, 2, 4, 6];
const LINE_SCORE = [0, 100, 300, 500, 800];

// kinds 1..7 are I O T S Z J L, each given as its first rotation inside a square box
const BASE = [null,
  { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  { n: 2, c: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]] },
];
export const BOX = BASE.map((b) => (b ? b.n : 0));
export const SHAPES = BASE.map((b) => {
  if (!b) return null;
  const out = [b.c];
  for (let r = 1; r < 4; r++) out.push(out[r - 1].map(([x, y]) => [b.n - 1 - y, x]));
  return out;
});

// wall kicks, y pointing down. The key is the rotation before and after.
const KICKS = {
  '01': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '10': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '12': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '21': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '23': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '32': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '30': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '03': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};
const KICKS_I = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]], '10': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]], '21': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '30': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

export const idx = (x, y) => y * COLS + x;
// seconds a piece takes to sink one row
export const gravity = (level) => Math.pow(0.8 - (Math.min(level, 20) - 1) * 0.007, Math.min(level, 20) - 1);

export function createGame(rand = Math.random) {
  const s = {
    board: new Uint8Array(COLS * ROWS),
    // which neighbours a stone is still joined to: 1 up, 2 right, 4 down, 8 left
    link: new Uint8Array(COLS * ROWS),
    piece: null, queue: [], bag: [], hold: 0, canHold: true,
    score: 0, lines: 0, level: 1, combo: -1, b2b: false, song: 0, over: false, rand,
  };
  while (s.queue.length < 5) s.queue.push(deal(s));
  return s;
}

function deal(s) {
  if (!s.bag.length) {
    s.bag = [1, 2, 3, 4, 5, 6, 7];
    for (let i = 6; i > 0; i--) { const j = (s.rand() * (i + 1)) | 0; [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]]; }
  }
  return s.bag.pop();
}

export function fits(s, k, r, x, y) {
  for (const [cx, cy] of SHAPES[k][r]) {
    const px = x + cx, py = y + cy;
    if (px < 0 || px >= COLS || py >= ROWS) return false;
    if (py >= 0 && s.board[idx(px, py)]) return false;
  }
  return true;
}

export function cellsOf(p) { return SHAPES[p.k][p.r].map(([cx, cy]) => [p.x + cx, p.y + cy]); }

function place(s, k) {
  const x = k === 2 ? 4 : 3;
  s.piece = { k, r: 0, x, y: 0 };
  if (!fits(s, k, 0, x, 0)) { s.over = true; return false; }
  return true;
}

// Brings the next piece into the water above the well. False when there is no room.
export function spawn(s) {
  const k = s.queue.shift();
  s.queue.push(deal(s));
  s.canHold = true;
  return place(s, k);
}

export function move(s, dx, dy) {
  const p = s.piece;
  if (!p || !fits(s, p.k, p.r, p.x + dx, p.y + dy)) return false;
  p.x += dx; p.y += dy;
  return true;
}

export function rotate(s, dir) {
  const p = s.piece;
  if (!p) return false;
  if (p.k === 2) return true;
  const to = (p.r + dir + 4) % 4, table = (p.k === 1 ? KICKS_I : KICKS)['' + p.r + to];
  for (const [kx, ky] of table) {
    if (fits(s, p.k, to, p.x + kx, p.y + ky)) { p.r = to; p.x += kx; p.y += ky; return true; }
  }
  return false;
}

export const grounded = (s) => !!s.piece && !fits(s, s.piece.k, s.piece.r, s.piece.x, s.piece.y + 1);

export function ghostY(s) {
  const p = s.piece;
  let y = p.y;
  while (fits(s, p.k, p.r, p.x, y + 1)) y++;
  return y;
}

// Swaps the falling piece with the held one. Once per piece.
export function hold(s) {
  if (!s.piece || !s.canHold) return false;
  const k = s.piece.k, had = s.hold;
  s.hold = k;
  if (had) place(s, had); else spawn(s);
  s.canHold = false;
  return true;
}

export function fullRows(s) {
  const rows = [];
  for (let y = 0; y < ROWS; y++) {
    let n = 0;
    for (let x = 0; x < COLS; x++) if (s.board[idx(x, y)]) n++;
    if (n === COLS) rows.push(y);
  }
  return rows;
}

// Sets the falling piece into the well. Returns its cells and the rows it filled.
export function lock(s) {
  const p = s.piece, cells = cellsOf(p), placed = [];
  let above = true;
  for (const [x, y] of cells) {
    if (y < 0) continue;
    let m = 0;
    for (const [ox, oy] of cells) {
      if (oy < 0) continue;
      if (ox === x && oy === y - 1) m |= 1;
      if (ox === x + 1 && oy === y) m |= 2;
      if (ox === x && oy === y + 1) m |= 4;
      if (ox === x - 1 && oy === y) m |= 8;
    }
    s.board[idx(x, y)] = p.k; s.link[idx(x, y)] = m;
    placed.push(idx(x, y));
    if (y >= TOP) above = false;
  }
  s.piece = null;
  const rows = fullRows(s);
  if (!rows.length) { s.combo = -1; if (above) s.over = true; }
  return { cells: placed, rows, k: p.k };
}

// Takes the given full rows out and lets everything above come down.
// from[newIndex] is where that stone was before, or -1.
export function clear(s, rows, bySong = false) {
  const gone = new Set(rows), from = new Int16Array(COLS * ROWS).fill(-1);
  const board = new Uint8Array(COLS * ROWS), link = new Uint8Array(COLS * ROWS);
  // stones next to a vanished row are no longer joined across it
  for (const y of rows) for (let x = 0; x < COLS; x++) {
    if (y > 0) s.link[idx(x, y - 1)] &= ~4;
    if (y < ROWS - 1) s.link[idx(x, y + 1)] &= ~1;
  }
  let ny = ROWS - 1;
  for (let y = ROWS - 1; y >= 0; y--) {
    if (gone.has(y)) continue;
    for (let x = 0; x < COLS; x++) {
      board[idx(x, ny)] = s.board[idx(x, y)]; link[idx(x, ny)] = s.link[idx(x, y)];
      if (s.board[idx(x, y)]) from[idx(x, ny)] = idx(x, y);
    }
    ny--;
  }
  s.board = board; s.link = link;

  const n = Math.min(rows.length, 4), before = s.level;
  s.combo++;
  const four = n === 4;
  let gained = LINE_SCORE[n] * s.level;
  if (four && s.b2b) gained = Math.round(gained * 1.5);
  if (s.combo > 0) gained += 50 * s.combo * s.level;
  s.b2b = four;
  s.score += gained;
  s.lines += rows.length;
  s.level = 1 + Math.floor(s.lines / 10);
  if (!bySong) s.song = Math.min(SONG_FULL, s.song + SONG_GAIN[n]);
  return { from, gained, four, combo: s.combo, levelUp: s.level > before };
}

// The whale's song: every stone drops straight down into the holes under it.
// Stones stay joined only where they fell the same distance side by side.
// from[newIndex] is where that stone was before, or -1. moved counts the stones that fell.
export function settle(s) {
  const from = new Int16Array(COLS * ROWS).fill(-1), fall = new Int8Array(COLS * ROWS);
  const board = new Uint8Array(COLS * ROWS), link = new Uint8Array(COLS * ROWS);
  let moved = 0;
  for (let x = 0; x < COLS; x++) {
    let ny = ROWS - 1;
    for (let y = ROWS - 1; y >= 0; y--) {
      const i = idx(x, y);
      if (!s.board[i]) continue;
      const j = idx(x, ny);
      board[j] = s.board[i]; from[j] = i; fall[j] = ny - y;
      if (ny !== y) moved++;
      ny--;
    }
  }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const j = idx(x, y);
    if (!board[j]) continue;
    const old = s.link[from[j]], oy = (from[j] / COLS) | 0;
    let m = 0;
    // a neighbour counts when it was the joined neighbour before and is still beside us
    if ((old & 1) && y > 0 && from[idx(x, y - 1)] === idx(x, oy - 1)) m |= 1;
    if ((old & 4) && y < ROWS - 1 && from[idx(x, y + 1)] === idx(x, oy + 1)) m |= 4;
    if ((old & 2) && x < COLS - 1 && from[idx(x + 1, y)] === idx(x + 1, oy)) m |= 2;
    if ((old & 8) && x > 0 && from[idx(x - 1, y)] === idx(x - 1, oy)) m |= 8;
    link[j] = m;
  }
  s.board = board; s.link = link; s.song = 0;
  // the falling piece keeps its place unless a stone landed in it
  if (s.piece) while (!fits(s, s.piece.k, s.piece.r, s.piece.x, s.piece.y) && s.piece.y > -4) s.piece.y--;
  return { from, fall, moved };
}

// How many holes the song would fill: empty cells with a stone somewhere above them.
export function holes(s) {
  let n = 0;
  for (let x = 0; x < COLS; x++) {
    let roof = false;
    for (let y = 0; y < ROWS; y++) { if (s.board[idx(x, y)]) roof = true; else if (roof) n++; }
  }
  return n;
}

export function toJSON(s) {
  return {
    b: Array.from(s.board), l: Array.from(s.link), q: s.queue, g: s.bag, h: s.hold, p: s.piece ? s.piece.k : 0,
    sc: s.score, li: s.lines, co: s.combo, bb: s.b2b, so: s.song,
  };
}

export function fromJSON(j, rand = Math.random) {
  if (!j || !Array.isArray(j.b) || j.b.length !== COLS * ROWS || !Array.isArray(j.l) || j.l.length !== COLS * ROWS) return null;
  const ok = (k) => Number.isInteger(k) && k >= 1 && k <= 7;
  if (!Array.isArray(j.q) || j.q.length !== 5 || !j.q.every(ok) || !Array.isArray(j.g) || !j.g.every(ok)) return null;
  const s = createGame(rand);
  s.board = Uint8Array.from(j.b.map((k) => (ok(k) ? k : 0)));
  s.link = Uint8Array.from(j.l.map((m) => m & 15));
  s.queue = j.q.slice(); s.bag = j.g.slice(); s.hold = ok(j.h) ? j.h : 0;
  s.score = Math.max(0, j.sc | 0); s.lines = Math.max(0, j.li | 0); s.level = 1 + Math.floor(s.lines / 10);
  s.combo = j.co | 0; s.b2b = !!j.bb; s.song = Math.max(0, Math.min(SONG_FULL, j.so | 0));
  // the piece that was falling starts again from the top
  if (ok(j.p)) place(s, j.p); else spawn(s);
  return s.over ? null : s;
}
