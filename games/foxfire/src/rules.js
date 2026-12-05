// The rules of Lines on a square board, with no drawing in it.
//
// A board is a flat array of N*N cells. 0 is an empty cell, 1..KINDS is a
// wisp of that colour, and WILD is the moon wisp, which counts as any colour.

export const N = 9;
export const KINDS = 7;
export const WILD = 8;
export const NEED = 5;

export const idx = (c, r) => r * N + c;
export const col = (i) => i % N;
export const row = (i) => (i / N) | 0;

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// The shortest way from one cell to another over empty cells, moving up, down
// or sideways. Returns the cells from start to end, or null when there is no way.
export function findPath(board, from, to) {
  if (from === to || board[to]) return null;
  const prev = new Int16Array(N * N).fill(-1);
  const queue = [from];
  prev[from] = from;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    if (i === to) break;
    const c = col(i), r = row(i);
    for (const [dc, dr] of STEPS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= N || nr >= N) continue;
      const j = idx(nc, nr);
      if (prev[j] !== -1 || board[j]) continue;
      prev[j] = i;
      queue.push(j);
    }
  }
  if (prev[to] === -1) return null;
  const path = [to];
  for (let i = to; i !== from; i = prev[i]) path.push(prev[i]);
  return path.reverse();
}

// Every cell that can be reached from a cell, as a list of 0 and 1.
export function reachable(board, from) {
  const seen = new Uint8Array(N * N);
  const queue = [from];
  seen[from] = 1;
  for (let q = 0; q < queue.length; q++) {
    const c = col(queue[q]), r = row(queue[q]);
    for (const [dc, dr] of STEPS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= N || nr >= N) continue;
      const j = idx(nc, nr);
      if (seen[j] || board[j]) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  seen[from] = 0;
  return seen;
}

const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

// The lines of NEED or more that pass through the given cells. A moon wisp
// fits any colour, and a line of moon wisps alone counts too. Returns a list
// of lines, each a list of cells in order. A cell can be in more than one.
export function findLines(board, cells) {
  const lines = [], seen = new Set();
  for (const start of cells) {
    if (!board[start]) continue;
    for (const [dc, dr] of DIRS) {
      // a moon wisp in the middle can join two colours, so try each colour near it
      const kinds = new Set();
      if (board[start] !== WILD) kinds.add(board[start]);
      else {
        for (const s of [1, -1]) {
          let c = col(start), r = row(start);
          for (;;) {
            c += dc * s; r += dr * s;
            if (c < 0 || r < 0 || c >= N || r >= N) break;
            const k = board[idx(c, r)];
            if (!k) break;
            if (k !== WILD) { kinds.add(k); break; }
          }
        }
        if (!kinds.size) kinds.add(WILD);
      }
      for (const kind of kinds) {
        const fits = (k) => k === kind || k === WILD;
        const line = [start];
        for (const s of [1, -1]) {
          let c = col(start), r = row(start);
          for (;;) {
            c += dc * s; r += dr * s;
            if (c < 0 || r < 0 || c >= N || r >= N) break;
            const j = idx(c, r);
            if (!fits(board[j])) break;
            if (s === 1) line.push(j); else line.unshift(j);
          }
        }
        if (line.length < NEED) continue;
        const key = dc + ',' + dr + ':' + line[0] + ':' + line[line.length - 1];
        if (seen.has(key)) continue;
        seen.add(key);
        lines.push(line);
      }
    }
  }
  return lines;
}

// Points for clearing n wisps at once: 5 give 10, and each one more is worth more.
export const points = (n) => n * (n - 3);

export const emptyCells = (board) => {
  const out = [];
  for (let i = 0; i < board.length; i++) if (!board[i]) out.push(i);
  return out;
};
