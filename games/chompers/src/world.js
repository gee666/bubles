// The run: the bank, the river pools, the ledges, what is in the way and what
// is lying about, and how the crocodile moves through all of it.
//
// World units are the game's pixels. x grows to the right along the bank. y is
// measured from the top of the bank and grows downwards, so the croc's feet at
// y = 0 stand on the ground, negative y is in the air and the river is below.
//
// The world is laid out ahead of the croc in patterns. Each pattern is one
// small puzzle (a jar, a hedge under two ledges, a pool with a boat and a hook)
// and every one of them can be passed. Gaps between them grow with the speed,
// so there is always time to see the next one.

export const SURF = 3;        // the river's surface, a little under the bank
export const DEPTH = 36;      // from the surface to the bed
export const BED = SURF + DEPTH;
export const FLOAT = SURF + 4; // where the feet hang when the croc floats
export const BANK = 16;       // the slope at each end of a pool
export const CROC_W = 32;

const G = 640, JUMP = 218, HOLD = 0.22;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export function createWorld(hooks = {}) {
  const fire = (name, ...a) => hooks[name] && hooks[name](...a);
  const w = {
    cam: 0, speed: 74, time: 0, dist: 0, teeth: 0, gold: 0,
    pools: [], plats: [], obs: [], loot: [], fx: [], decor: [],
    croc: null, genX: 0, count: 0, firstPool: true, shadesAt: 30, over: false,
  };

  function reset() {
    w.cam = 0; w.speed = 74; w.time = 0; w.dist = 0; w.teeth = 0; w.gold = 0; w.over = false;
    w.pools = []; w.plats = []; w.obs = []; w.loot = []; w.fx = []; w.decor = [];
    w.genX = 220; w.count = 0; w.firstPool = true; w.shadesAt = rnd(28, 40);
    // a quiet pool right ahead, to start the run with a swim
    const p = pool(130, 150);
    arc(p.x0 + 75, BED - 10, 5, 22, -12);
    w.firstPool = false; w.genX = p.x1 + 150;
    w.croc = { y: 0, vy: 0, mode: 'ground', plat: null, holdT: 0, dropT: 0, chompT: 0, duck: false, shades: false, hurtT: 0, deadT: 0, coyote: 0, jumpBuf: 0, step: 0, under: false, wasUnder: false, cx: 0 };
  }

  // ------------------------------------------------------------- terrain queries
  const poolAt = (x) => { for (const p of w.pools) if (x > p.x0 && x < p.x1) return p; return null; };
  // depth of the bed under x, or null on dry ground
  function bedAt(x) {
    const p = poolAt(x); if (!p) return null;
    return SURF + (BED - SURF) * smooth((x - p.x0) / BANK) * smooth((p.x1 - x) / BANK);
  }

  // ------------------------------------------------------------- building
  const tooth = (x, y, gold) => w.loot.push({ kind: gold ? 'gold' : 'teeth', x, y, t: Math.random() * 6, got: -1 });
  const arc = (x, base, n = 3, span = 22, lift = 10) => {
    const gold = Math.random() < 0.09;
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0.5 : i / (n - 1);
      tooth(x + (k - 0.5) * span * (n - 1) / 2, base - Math.sin(k * Math.PI) * lift, gold && i === (n >> 1));
    }
  };
  const row = (x, y, n, gap = 12) => { const gold = Math.random() < 0.08; for (let i = 0; i < n; i++) tooth(x + i * gap, y, gold && i === n - 1); };
  const ob = (o) => { o.t = o.t || Math.random() * 10; o.vx = o.vx || 0; w.obs.push(o); return o; };
  const plat = (x, wd, top, kind = 'stone') => { const p = { x, w: wd, top, base: top, kind, ph: Math.random() * 6 }; w.plats.push(p); return p; };
  const pool = (x, len) => { const p = { x0: x, x1: x + len }; w.pools.push(p); for (let i = 0, n = (len / 40) | 0; i < n; i++) if (Math.random() < 0.6) w.decor.push({ kind: 'lotus', x: x + BANK + Math.random() * (len - BANK * 2), v: (Math.random() * 2) | 0, ph: Math.random() * 6 }); return p; };

  const tier = () => (w.time < 12 ? 0 : w.time < 32 ? 1 : w.time < 60 ? 2 : 3);

  // each returns where it ends
  const LAND = {
    jar(x) {
      const n = tier() === 0 ? 1 : tier() === 1 ? pick([1, 1, 2]) : pick([1, 2, 2, 3]);
      ob({ kind: 'jar', x, n, w: 7, h: 9 * n - (n - 1) });
      if (Math.random() < 0.6) arc(x + 3, -9 * n - 14, 3, 16, 8);
      return x + 7;
    },
    jars(x) {
      const near = Math.random() < 0.45, gap = near ? rnd(14, 20) : w.speed * rnd(0.95, 1.15);
      ob({ kind: 'jar', x, n: 1, w: 7, h: 9 }); ob({ kind: 'jar', x: x + gap, n: near ? 1 : pick([1, 2]), w: 7, h: 9 });
      if (!near) row(x + gap / 2 - 6, -3, 2);
      return x + gap + 7;
    },
    cobra(x) {
      ob({ kind: 'cobra', x, w: 9, h: 4, rise: 0, ph: Math.random() * 6 });
      if (Math.random() < 0.5) arc(x + 4, -30, 3, 18, 6);
      return x + 9;
    },
    scarab(x) {
      // it rolls toward the croc, so it starts further off
      ob({ kind: 'scarab', x: x + w.speed * 0.5, w: 16, h: 7, vx: 26 });
      return x + w.speed * 0.5 + 16;
    },
    ibisLow(x) {
      ob({ kind: 'ibis', x: x + w.speed * 0.7, y: -3, w: 14, h: 6, vx: 32, low: true });
      return x + w.speed * 0.7 + 14;
    },
    ibisHigh(x) {
      ob({ kind: 'ibis', x: x + w.speed * 0.7, y: -18, w: 14, h: 6, vx: 32 });
      row(x + w.speed * 0.4, -3, 3, 11);
      return x + w.speed * 0.7 + 14;
    },
    column(x) {
      // too tall for a quick hop: hold the jump, or take the ledge before it
      const h = Math.round(rnd(22, 26));
      let cx = x;
      if (Math.random() < 0.5) { const lw = Math.round(w.speed * 0.9); plat(x, lw, -16); cx = x + lw + Math.round(w.speed * 0.12); }
      ob({ kind: 'column', x: cx, w: 9, h });
      tooth(cx + 4, -h - 18);
      return cx + 9;
    },
    ledges(x) {
      const v = w.speed, lw = Math.round(v * 0.55), gap = Math.round(v * 0.28), hi = tier() >= 1;
      plat(x, lw, -20);
      const p2 = plat(x + lw + gap, lw, hi ? -38 : -20);
      const p3 = plat(x + (lw + gap) * 2, lw, -20);
      const t0 = x + Math.round(v * 0.2), t1 = p3.x + lw - Math.round(v * 0.18);
      ob({ kind: 'thorns', x: t0, w: Math.round((t1 - t0) / 8) * 8, h: 3 });
      row(p2.x + 6, p2.top - 6, Math.max(2, Math.floor((lw - 8) / 12)));
      return p3.x + lw;
    },
    bonus(x) {
      const lw = Math.round(w.speed * 0.6);
      const p = plat(x, lw, -20 - (Math.random() < 0.5 ? 0 : 18));
      row(x + 6, p.top - 6, Math.max(2, Math.floor((lw - 8) / 12)));
      if (Math.random() < 0.5) ob({ kind: 'jar', x: x + lw * 0.5, n: 1, w: 7, h: 9 });
      return x + lw;
    },
  };

  const POOL = {
    calm(x) {
      const len = Math.round(w.speed * 2.2), p = pool(x, len);
      arc(p.x0 + len * 0.5, BED - 10, 5, 22, -12);
      return p.x1;
    },
    logs(x) {
      const len = Math.round(w.speed * rnd(2.2, 2.8)), p = pool(x, len), n = tier() === 0 ? 1 : pick([1, 2, 2]);
      for (let i = 0; i < n; i++) {
        const lx = p.x0 + BANK + 30 + i * w.speed * 0.9;
        if (lx > p.x1 - 50) break;
        ob({ kind: 'log', x: lx, w: 20, h: 3 });
        row(lx + 2, 22, 2, 12);
      }
      return p.x1;
    },
    boat(x) {
      const len = Math.round(w.speed * 2.6), p = pool(x, len), bx = p.x0 + len * 0.45;
      ob({ kind: 'boat', x: bx, w: 26, h: 34, hook: 14, ph: Math.random() * 6 });
      tooth(bx + 13, BED - 4);
      return p.x1;
    },
    hippo(x) {
      const len = Math.round(w.speed * 2.4), p = pool(x, len), hx = p.x0 + len * 0.5;
      ob({ kind: 'hippo', x: hx, w: 26, h: BED, ph: Math.random() * 6 });
      arc(hx + 13, -24, 3, 18, 6);
      return p.x1;
    },
    fish(x) {
      const len = Math.round(w.speed * 2.6), p = pool(x, len);
      const deep = Math.random() < 0.5;
      ob({ kind: 'catfish', x: p.x0 + len * 0.75, y: deep ? 30 : 16, w: 11, h: 5, vx: 24, sway: deep ? 3 : 2 });
      if (tier() >= 2) ob({ kind: 'log', x: p.x0 + len * 0.35, w: 20, h: 3 });
      row(p.x0 + len * 0.3, deep ? 14 : 30, 3, 12);
      return p.x1;
    },
    nose(x) {
      const len = Math.round(w.speed * 2.5), p = pool(x, len), nx = p.x0 + len * 0.5;
      ob({ kind: 'nose', x: nx - 6, w: 12, h: 10 });
      ob({ kind: 'log', x: nx - 18, w: 20, h: 3 });
      if (tier() >= 3) ob({ kind: 'log', x: nx + 14, w: 20, h: 3 });
      row(nx - 10, 20, 3, 10);
      return p.x1;
    },
    rafts(x) {
      const len = Math.round(w.speed * 2.8), p = pool(x, len), rw = Math.round(w.speed * 0.5);
      plat(p.x0 + BANK + 8, rw, SURF - 2, 'raft');
      plat(p.x0 + len * 0.55, rw, SURF - 2, 'raft');
      ob({ kind: 'catfish', x: p.x0 + len * 0.8, y: 18, w: 11, h: 5, vx: 22, sway: 4 });
      row(p.x0 + BANK + 14, SURF - 9, 2, 12); row(p.x0 + len * 0.55 + 6, SURF - 9, 2, 12);
      return p.x1;
    },
    // all three levels at once: a ledge above, logs on top, fish below
    triple(x) {
      const len = Math.round(w.speed * 3), p = pool(x, len), lw = Math.round(w.speed * 0.9);
      const pl = plat(p.x0 + len * 0.3, lw, -24);
      row(pl.x + 8, pl.top - 6, Math.floor((lw - 10) / 12));
      ob({ kind: 'log', x: p.x0 + len * 0.42, w: 20, h: 3 });
      ob({ kind: 'catfish', x: p.x0 + len * 0.9, y: 26, w: 11, h: 5, vx: 20, sway: 3 });
      row(p.x0 + len * 0.4, 24, 2, 12);
      return p.x1;
    },
  };

  function nextPattern() {
    const t = tier();
    const gap = w.count === 0 ? 0 : Math.round(w.speed * rnd(0.9, 1.5) + (t === 0 ? 40 : 10));
    let x = w.genX + gap;
    const land = {
      0: ['jar', 'jar', 'jars', 'bonus'],
      1: ['jar', 'jars', 'cobra', 'scarab', 'ibisLow', 'ledges', 'bonus'],
      2: ['jar', 'jars', 'cobra', 'scarab', 'ibisLow', 'ibisHigh', 'ledges', 'column'],
      3: ['jars', 'cobra', 'scarab', 'ibisLow', 'ibisHigh', 'ledges', 'column'],
    }[t];
    const water = {
      0: ['logs'],
      1: ['logs', 'boat', 'fish', 'rafts'],
      2: ['logs', 'boat', 'fish', 'hippo', 'rafts', 'triple'],
      3: ['boat', 'fish', 'hippo', 'nose', 'rafts', 'triple'],
    }[t];
    // the first pool is a calm one, to learn diving in
    const wantPool = w.count >= 3 && Math.random() < (t === 0 ? 0.4 : 0.38);
    let end;
    if (wantPool) {
      x += 20;
      end = (w.firstPool ? POOL.calm : POOL[pick(water)])(x);
      w.firstPool = false; end += 30;
    } else {
      end = LAND[w.count < 2 ? 'jar' : pick(land)](x);
    }
    // now and then a pair of shades, up where a jump finds them
    if (w.time > w.shadesAt && !w.croc.shades) { w.loot.push({ kind: 'shades', x: end + w.speed * 0.5, y: -26, t: 0, got: -1 }); w.shadesAt = w.time + rnd(40, 60); }
    w.genX = end; w.count++;
  }

  // ------------------------------------------------------------- the croc
  const input = { jump: false, jumpHeld: false, down: false, downPressed: false };

  function crocBox() {
    const c = w.croc, x = w.cam + c.cx;
    const top = c.duck ? 3 : c.mode === 'water' ? 6 : 6;
    return { x: x + 3, y: c.y - top, w: CROC_W - 4, h: top };
  }

  function stepCroc(dt) {
    const c = w.croc, x = w.cam + c.cx, mid = x + 16;
    c.dropT -= dt; c.chompT -= dt; c.hurtT -= dt; c.coyote -= dt; c.jumpBuf -= dt;
    // a press a moment too early still counts, and so does one just after walking off an edge
    if (input.jump) c.jumpBuf = 0.13;
    const over = poolAt(mid);
    const prev = c.y;
    c.duck = false;

    if (c.mode === 'ground' || c.mode === 'ledge') {
      if (c.mode === 'ledge') {
        const p = c.plat;
        if (!p || mid - 9 > p.x + p.w || mid + 9 < p.x) { c.mode = 'air'; c.vy = 0; c.coyote = 0.09; }
        else c.y = p.top;
        if (c.mode === 'ledge' && input.downPressed) { c.mode = 'air'; c.dropT = 0.28; c.vy = 30; }
      } else if (over && bedAt(mid) > 2) { c.mode = 'air'; c.vy = 0; c.coyote = 0.07; }
      if (c.mode !== 'air') {
        if (c.jumpBuf > 0) { c.mode = 'air'; c.vy = -JUMP; c.holdT = 0; c.jumpBuf = 0; fire('jump'); }
        else if (input.down && c.mode === 'ground') c.duck = true;
        c.step += dt * w.speed / 9;
      }
    } else if (c.mode === 'air') {
      if (c.jumpBuf > 0 && c.coyote > 0) { c.vy = -JUMP; c.holdT = 0; c.jumpBuf = 0; c.coyote = 0; fire('jump'); }
      c.holdT += dt;
      let g = G;
      if (c.vy < 0 && input.jumpHeld && c.holdT < HOLD) g *= 0.42;
      if (input.down && c.vy > -80) g *= 2.2; // a quick drop
      c.vy = Math.min(c.vy + g * dt, 420);
      c.y += c.vy * dt;
      // a stone ledge stops a head coming up from below
      if (c.vy < 0) for (const p of w.plats) {
        if (p.kind !== 'stone' || x + 24 < p.x || x + 6 > p.x + p.w) continue;
        const head = c.y - 7, under = p.top + 5;
        if (prev - 7 >= under && head < under) { c.y = under + 7; c.vy = 40; fire('bonk'); }
      }
      if (c.vy >= 0) {
        for (const p of w.plats) {
          if (c.dropT > 0 || mid + 9 < p.x || mid - 9 > p.x + p.w) continue;
          if (prev <= p.top + 0.5 && c.y >= p.top) { c.y = p.top; c.vy = 0; c.mode = 'ledge'; c.plat = p; fire('land', p.kind); break; }
        }
        if (c.mode === 'air') {
          if (over && bedAt(mid) > 2) {
            if (c.y >= SURF) { c.mode = 'water'; c.vy *= 0.3; fire('splash', x + 18, Math.min(1, Math.abs(c.vy) / 60 + 0.4)); }
          } else if (c.y >= 0) { c.y = 0; c.vy = 0; c.mode = 'ground'; fire('land', 'ground'); }
        }
      }
    } else if (c.mode === 'water') {
      const bed = bedAt(mid);
      if (bed === null) {
        // up the bank and out
        c.mode = 'air'; c.vy = -120; fire('climb');
      } else {
        const target = input.down ? bed : Math.min(FLOAT, bed);
        c.vy += ((target - c.y) * 32 - c.vy * 7.5) * dt;
        if (c.jumpBuf > 0) {
          c.jumpBuf = 0;
          if (c.y <= FLOAT + 5) { c.mode = 'air'; c.vy = -JUMP * 0.94; c.holdT = 0; fire('jump', 'water'); fire('splash', x + 16, 0.6); }
          else { c.vy = Math.min(c.vy, -150); fire('kick'); }
        }
        c.vy = Math.max(-190, Math.min(130, c.vy));
        c.y += c.vy * dt;
        if (c.y > bed) { c.y = bed; c.vy = Math.min(0, c.vy); }
        // came up fast: out of the water and into the air
        if (c.y < SURF + 1 && c.vy < -80) { c.mode = 'air'; c.holdT = HOLD; fire('splash', x + 16, 0.7); }
        c.step += dt * (2 + Math.abs(c.vy) / 30);
      }
    }
    c.under = c.mode === 'water' && c.y > FLOAT + 6;
    if (c.under !== c.wasUnder) { fire(c.under ? 'dive' : 'surface'); c.wasUnder = c.under; }
  }

  // ------------------------------------------------------------- what is in the way
  // boxes that bite, in world units: [x, y, w, h]
  function boxes(o) {
    switch (o.kind) {
      case 'jar': return [[o.x + 1, -o.h, o.w - 2, o.h]];
      case 'column': return [[o.x + 1, -o.h, o.w - 2, o.h]];
      case 'thorns': return [[o.x, -3, o.w, 3]];
      case 'cobra': { const r = Math.round(o.rise * 11); return [[o.x, -4, o.w, 4], [o.x + 2, -4 - r, 5, r]]; }
      case 'scarab': return [[o.x + 1, -7, o.w - 2, 7]];
      case 'ibis': return [[o.x + 1, o.y - 5, 13, 4]];
      case 'log': return [[o.x + 1, SURF - 2 + o.bob, o.w - 3, 3]];
      case 'boat': return [[o.x, SURF - 4, o.w, 7], [o.x + 6, -30, 14, 27], [o.x + 17, SURF + 2, 1, o.hook - SURF - 2], [o.x + 16, o.hook - 1, 3, 4]];
      case 'hippo': return [[o.x + 4, -1 - (o.yawn > 0.25 ? o.yawn * 5 : 0), o.w - 8, BED + 2]];
      case 'catfish': return [[o.x + 1, o.y - 2, 9, 4]];
      case 'nose': return [[o.x + 1, BED - 9, o.w - 2, 9]];
    }
    return [];
  }

  function stepThings(dt) {
    for (const o of w.obs) {
      o.t += dt; o.x -= o.vx * dt;
      if (o.kind === 'cobra') { const k = (Math.sin(o.t * 2.2 + o.ph) + 1) / 2; o.rise = Math.min(1, Math.max(0, k * 1.6 - 0.3)); }
      if (o.kind === 'log') o.bob = Math.round(Math.sin(o.t * 2.4) * 0.6);
      if (o.kind === 'boat') o.hook = Math.round(18 + Math.sin(o.t * 1.3 + o.ph) * 8);
      if (o.kind === 'hippo') { const k = (Math.sin(o.t * 1.1 + o.ph) + 1) / 2; o.yawn = Math.max(0, k * 1.5 - 0.5); }
      if (o.kind === 'catfish') o.yy = o.y + Math.round(Math.sin(o.t * 2) * o.sway);
    }
    for (const p of w.plats) if (p.kind === 'raft') { p.ph += dt * 2.2; p.top = p.base + Math.round(Math.sin(p.ph) * 0.6); }
    for (const l of w.loot) l.t += dt;
  }

  const overlap = (a, b) => a.x < b[0] + b[2] && a.x + a.w > b[0] && a.y < b[1] + b[3] && a.y + a.h > b[1];

  function collide() {
    const c = w.croc, cb = crocBox();
    // treasure: a little more generous than the bites
    const grab = { x: cb.x - 2, y: cb.y - 3, w: cb.w + 6, h: cb.h + 5 };
    for (const l of w.loot) {
      if (l.got >= 0) continue;
      const lw = l.kind === 'shades' ? 10 : 8, lh = l.kind === 'shades' ? 3 : 7;
      if (overlap(grab, [l.x - lw / 2, l.y - lh / 2, lw, lh])) {
        l.got = 0; c.chompT = 0.22;
        if (l.kind === 'shades') { c.shades = true; fire('shades'); }
        else { const n = l.kind === 'gold' ? 5 : 1; w.teeth += n; fire('teeth', l.kind, l.x, l.y); }
      }
    }
    if (c.hurtT > 0) return;
    for (const o of w.obs) {
      if (o.x > cb.x + cb.w + 40 || o.x + (o.w || 20) < cb.x - 10) continue;
      if (o.kind === 'catfish') o.y0 = o.y, o.y = o.yy ?? o.y;
      const hit = boxes(o).some((b) => overlap(cb, b));
      if (o.kind === 'catfish') o.y = o.y0;
      if (!hit) continue;
      if (c.shades) { c.shades = false; c.hurtT = 1.4; fire('shadesLost', w.cam + c.cx + 22, c.y - 8); return; }
      w.over = true; c.mode = 'dead'; c.deadT = 0; c.vy = -170; fire('hit', o.kind);
      return;
    }
  }

  // ------------------------------------------------------------- one step
  function step(dt) {
    const c = w.croc;
    if (w.over) {
      c.deadT += dt;
      c.vy += G * 0.6 * dt; c.y += c.vy * dt;
      const bed = bedAt(w.cam + c.cx + 16);
      const floor = bed !== null && bed > 2 ? SURF + 2 : 0;
      if (c.y > floor) { c.y = floor; c.vy = 0; }
      stepThings(dt * 0.3);
      return;
    }
    w.time += dt;
    w.speed = 74 + Math.min(78, w.time * 1.05);
    const dx = w.speed * dt;
    w.cam += dx; w.dist += dx;
    while (w.genX < w.cam + 900) nextPattern();
    stepCroc(dt);
    stepThings(dt);
    collide();
    input.jump = false; input.downPressed = false;
    // forget what has gone by
    const gone = w.cam - 80;
    w.obs = w.obs.filter((o) => o.x + (o.w || 30) > gone);
    w.plats = w.plats.filter((p) => p.x + p.w > gone);
    w.pools = w.pools.filter((p) => p.x1 > gone);
    w.loot = w.loot.filter((l) => l.x > gone && (l.got < 0 || (l.got += dt) < 0.6));
    w.decor = w.decor.filter((d) => d.x > gone);
  }

  reset();
  // for ?debug: lay out one pattern by name
  const spawn = (name, x) => (LAND[name] || POOL[name])(x);
  return Object.assign(w, { reset, step, input, poolAt, bedAt, boxes, crocBox, spawn });
}
