// The rules of Moonseed, with no drawing in them. Everything here works on a
// plain state object that goes to localStorage as it is.
//
// The board is 4 by 4. A stone has a rank: rank 1 is worth 2, rank 2 is worth 4,
// and so on up to the moon at rank 11, worth 2048. Two stones of one rank that
// meet become one stone of the next rank.
//
// Two things are not in the usual game:
//
//   The wisp   A firefly that settles on one small stone. When that stone joins
//              another, the new stone is one rank higher than it should be, so
//              8 and 8 make 32. Then the wisp flies off and comes back a few
//              moves later.
//   Wishes     A wish sends any one stone up to the sky. A game starts with one,
//              and each new kind of stone from 64 upward brings another.

export const SIZE = 4;
export const MOON = 11;
export const WISP_MAX_RANK = 6;   // the wisp only settles on stones up to 64
export const WISP_AWAY = 4;       // moves it stays away after a merge
export const WISH_FROM = 6;       // new highest ranks from here on bring a wish

export const DIRS = { left: 0, up: 1, right: 2, down: 3 };
export const value = (rank) => 2 ** rank;

export function newGame(rand = Math.random) {
  const s = { grid: new Array(SIZE * SIZE).fill(null), score: 0, nextId: 1, wishes: 1, top: 1, wisp: null, wispRest: 2, won: false, moves: 0 };
  spawn(s, rand); spawn(s, rand);
  return s;
}

export function spawn(s, rand = Math.random) {
  const free = [];
  for (let i = 0; i < s.grid.length; i++) if (!s.grid[i]) free.push(i);
  if (!free.length) return null;
  const at = free[Math.floor(rand() * free.length)];
  const tile = { id: s.nextId++, r: rand() < 0.9 ? 1 : 2 };
  s.grid[at] = tile;
  return { id: tile.id, r: tile.r, at };
}

// the four cells of line i, listed from the edge the stones slide towards
function line(dir, i) {
  const out = [];
  for (let j = 0; j < SIZE; j++) {
    out.push(dir === 0 ? i * SIZE + j : dir === 2 ? i * SIZE + SIZE - 1 - j : dir === 1 ? j * SIZE + i : (SIZE - 1 - j) * SIZE + i);
  }
  return out;
}

export function canMove(s) {
  for (let i = 0; i < s.grid.length; i++) {
    const t = s.grid[i];
    if (!t) return true;
    const x = i % SIZE, y = (i / SIZE) | 0;
    if (x < SIZE - 1 && s.grid[i + 1] && s.grid[i + 1].r === t.r) return true;
    if (y < SIZE - 1 && s.grid[i + SIZE] && s.grid[i + SIZE].r === t.r) return true;
  }
  return false;
}

export const count = (s) => s.grid.reduce((n, t) => n + (t ? 1 : 0), 0);

// Slides every stone. Returns what happened so the picture can follow:
//   moved      false when nothing could slide; then nothing else is set
//   slides     [{ id, from, to }] for every stone that changed cell
//   merges     [{ id, r, at, a, b, wisp, gained }]  a and b are the two stones that joined
//   spawn      { id, r, at } the new stone
//   wispLeft   the wisp flew off after a merge
//   wispTo     id of the stone the wisp settled on, if it came back
//   wishes     how many wishes this move brought
//   top        the new highest rank, if it grew
//   won        the moon was made for the first time
//   stuck      no slide is possible now
//   over       stuck, and no wish left to help
export function move(s, dir, rand = Math.random) {
  const ev = { moved: false, slides: [], merges: [], spawn: null, wispLeft: false, wispTo: null, wishes: 0, top: null, won: false, stuck: false, over: false, gained: 0 };
  const next = new Array(SIZE * SIZE).fill(null);
  for (let i = 0; i < SIZE; i++) {
    const cells = line(dir, i);
    let p = 0, last = null; // last: the stone at cells[p - 1] if it may still merge
    for (const c of cells) {
      const t = s.grid[c];
      if (!t) continue;
      if (last && last.r === t.r) {
        const at = cells[p - 1];
        const wisp = s.wisp !== null && (s.wisp === last.id || s.wisp === t.id);
        const made = { id: s.nextId++, r: t.r + (wisp ? 2 : 1) };
        const gained = value(made.r);
        next[at] = made;
        ev.merges.push({ id: made.id, r: made.r, at, a: last.id, b: t.id, wisp, gained });
        ev.slides.push({ id: t.id, from: c, to: at });
        ev.gained += gained;
        if (wisp) ev.wispLeft = true;
        last = null;
      } else {
        const at = cells[p++];
        next[at] = t;
        if (at !== c) ev.slides.push({ id: t.id, from: c, to: at });
        last = t;
      }
    }
  }
  if (!ev.slides.length) { ev.stuck = !canMove(s); ev.over = ev.stuck && s.wishes < 1; return ev; }

  ev.moved = true;
  s.grid = next; s.score += ev.gained; s.moves++;
  if (ev.wispLeft) { s.wisp = null; s.wispRest = WISP_AWAY; }

  let top = s.top;
  for (const m of ev.merges) top = Math.max(top, m.r);
  if (top > s.top) {
    for (let r = s.top + 1; r <= top; r++) if (r >= WISH_FROM) ev.wishes++;
    s.wishes += ev.wishes;
    if (top >= MOON && !s.won) { s.won = true; ev.won = true; }
    s.top = top; ev.top = top;
  }

  ev.spawn = spawn(s, rand);

  if (s.wisp === null && !ev.wispLeft && --s.wispRest <= 0) {
    const homes = s.grid.filter((t) => t && t.r <= WISP_MAX_RANK);
    if (homes.length) { s.wisp = homes[Math.floor(rand() * homes.length)].id; ev.wispTo = s.wisp; }
  }

  ev.stuck = !canMove(s);
  ev.over = ev.stuck && s.wishes < 1;
  return ev;
}

// Sends the stone in cell `at` to the sky. Returns null when that is not allowed.
export function wish(s, at) {
  const t = s.grid[at];
  if (!t || s.wishes < 1 || count(s) < 2) return null;
  s.grid[at] = null; s.wishes--;
  const ev = { id: t.id, r: t.r, at, wispLeft: false, stuck: false, over: false };
  if (s.wisp === t.id) { s.wisp = null; s.wispRest = WISP_AWAY; ev.wispLeft = true; }
  ev.stuck = !canMove(s); ev.over = ev.stuck && s.wishes < 1;
  return ev;
}

// A saved game is only trusted if it has the right shape.
export function valid(s) {
  return !!s && Array.isArray(s.grid) && s.grid.length === SIZE * SIZE && Number.isFinite(s.score) && Number.isFinite(s.nextId)
    && s.grid.every((t) => t === null || (t && Number.isFinite(t.id) && t.r >= 1 && t.r < 30)) && count(s) > 0;
}
