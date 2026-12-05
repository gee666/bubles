// The rules, apart from all drawing. Lengths are in game units: the ball is
// 1.1 across and the court is 10 to 15 wide. y grows downwards and the roof is
// at y = gy.
//
// A tap throws the ball up and a little towards the open hoop. A ball that
// leaves the court on one side comes back in on the other. There is a hoop
// on each pole and only one is open at a time. When the ball drops through it,
// that hoop folds up against its pole, slides to a new height, and the one on
// the other side opens.
//
// The clock is the sun. `sun` runs from 1 down to 0 and every basket pushes it
// back up. A basket that touches neither rim nor board is a swish, and swishes
// in a row are worth more each time.
//
// update() fills `events` with what happened; main.js turns them into sound
// and sparks, and empties the list.

export const R = 0.55;          // ball radius
export const WALL = 0.25;       // pole width
export const BOARD = 0.2;       // backboard thickness
export const RIM = 1.9;         // rim length
export const HINGE = WALL + BOARD + 0.25; // rim's back end, from the field edge
export const NC = 6, NR = 6;    // net nodes across and down
const G = 30, JUMP = 11.4, HOP = 3.3;
const RIM_R = 0.07, NET_H = 1.3;
const DAY = 12;                 // seconds from full sun to none, at the start
const STEP = 1 / 120;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function makeHoop(side) {
  const h = { side, baseY: 8, y: 8, toY: 8, fold: 1, open: false, wait: 0, bob: 0, bobAmp: 0, bobTo: 0, bobSpeed: 2, bobPhase: 0, net: [] };
  for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) h.net.push({ x: 0, y: 0, px: 0, py: 0 });
  return h;
}

// rest shape of the net: `a` along the rim, `b` hanging below it
const netW = (j) => 1 - 0.44 * (j / (NR - 1)) ** 0.7;
const restA = (i, j) => RIM / 2 + (i / (NC - 1) - 0.5) * RIM * netW(j);
const restB = (j) => (j * NET_H) / (NR - 1);

export class Game {
  constructor() {
    this.VW = 10; this.gy = 18; this.top = 0;
    this.hoops = [makeHoop(-1), makeHoop(1)];
    this.ball = { x: 5, y: 0, vx: 0, vy: 0, rot: 0, spin: 0, squash: 0, ground: false, air: 0 };
    this.events = [];
    this.best = 0;
    this.state = 'title';
    this.reset();
    this.state = 'title';
  }

  // the court's size changed (first layout, a turned phone)
  layout(VW, gy) {
    const b = this.ball, kx = VW / this.VW, dy = gy - this.gy;
    b.x *= kx; b.y += dy;
    this.VW = VW; this.gy = gy;
    this.hop = HOP * (VW / 10) ** 0.75; // a wider court needs a longer throw
    this.yMin = Math.max(gy - 10.5, 3.9); this.yMax = gy - 3.4;
    for (const h of this.hoops) {
      h.baseY = clamp(h.baseY + dy, this.yMin, this.yMax); h.toY = clamp(h.toY + dy, this.yMin, this.yMax);
      this.place(h); this.settleNet(h);
    }
    if (this.lantern) this.lantern.y += dy;
  }

  reset() {
    this.score = 0; this.streak = 0; this.sun = 1; this.acc = 0; this.time = 0;
    this.touched = false; this.lantern = null; this.lanternIn = 7; this.grace = 0; this.record = false;
    const b = this.ball;
    b.x = this.VW / 2; b.y = this.gy - R; b.vx = b.vy = b.spin = 0; b.ground = true;
    this.target = 1;
    this.hoops.forEach((h, i) => {
      h.baseY = h.toY = this.pickY(); h.open = i === this.target; h.wait = 0; h.bobAmp = h.bobTo = 0;
      this.place(h);
    });
    this.state = 'ready';
  }

  pickY() {
    const lo = this.yMin || 6, hi = this.yMax || 12;
    // the first hoops are low, then the whole pole is used
    const reach = clamp(0.45 + this.score * 0.07, 0.45, 1);
    return hi - Math.random() * (hi - lo) * reach;
  }

  // where the rim's two ends are right now
  hinge(h) { return { x: h.side < 0 ? HINGE : this.VW - HINGE, y: h.y }; }
  tip(h) {
    const a = h.fold * 1.38, p = this.hinge(h);
    return { x: p.x - h.side * Math.cos(a) * RIM, y: p.y - Math.sin(a) * RIM };
  }
  place(h) { h.y = h.baseY + Math.sin(h.bobPhase) * h.bobAmp; }

  settleNet(h) {
    const a = this.hinge(h), b = this.tip(h), ux = (b.x - a.x) / RIM, uy = (b.y - a.y) / RIM;
    for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) {
      const n = h.net[j * NC + i];
      n.x = n.px = a.x + ux * restA(i, j); n.y = n.py = a.y + uy * restA(i, j) + restB(j);
    }
  }

  tap() {
    if (this.state === 'ready') this.state = 'play';
    if (this.state !== 'play' && this.state !== 'grace') return false;
    const b = this.ball, dir = this.hoops[this.target].side;
    b.vy = -JUMP; b.vx = dir * (this.hop || HOP); b.spin = dir * 9; b.ground = false;
    this.events.push({ type: 'tap', x: b.x, y: b.y });
    return true;
  }

  update(dt) {
    this.acc += Math.min(dt, 0.05);
    while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
  }

  step(dt) {
    const b = this.ball;
    this.time += dt;

    if (this.state === 'play') {
      this.sun -= (dt / DAY) * (1 + Math.min(this.score, 45) * 0.022);
      if (this.sun <= 0) {
        this.sun = 0;
        // the sun is down. A ball in the air may still drop in.
        if (b.ground) this.end(); else { this.state = 'grace'; this.grace = 3; this.events.push({ type: 'grace' }); }
      }
    } else if (this.state === 'grace') {
      this.grace -= dt;
      if (this.grace <= 0 || b.ground) this.end();
    } else if (this.state === 'title') {
      // the ball keeps itself busy
      if (b.ground && (this.idle = (this.idle || 0) + dt) > 1.1) { this.idle = 0; b.vy = -JUMP * 0.82; b.ground = false; b.spin = 3; }
    }

    // ---- the hoops
    for (const h of this.hoops) {
      h.py = h.y; // where the rim was before this step, for the basket test
      if (h.wait > 0) h.wait -= dt;
      else h.fold = clamp(h.fold + (h.open ? -5.5 : 4.2) * dt, 0, 1);
      if (!h.open && h.fold >= 1 && h.baseY !== h.toY) {
        const d = h.toY - h.baseY, s = 9 * dt;
        h.baseY = Math.abs(d) <= s ? h.toY : h.baseY + Math.sign(d) * s;
      }
      const want = h.open ? h.bobTo : 0;
      h.bobAmp += clamp(want - h.bobAmp, -dt * 0.9, dt * 0.9);
      if (h.bobAmp > 0) h.bobPhase += h.bobSpeed * dt;
      this.place(h);
    }

    // ---- the ball
    const py = b.y;
    if (!b.ground) {
      b.vy += G * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.air += dt;
    } else {
      b.x += b.vx * dt; b.vx *= Math.exp(-2.6 * dt); b.spin = b.vx / R;
    }
    b.rot += b.spin * dt;
    b.squash *= Math.exp(-14 * dt);

    const floor = this.gy - R;
    if (b.y >= floor && !b.ground) {
      b.y = floor;
      if (b.vy > 3.2) {
        this.events.push({ type: 'bounce', v: b.vy, x: b.x });
        b.squash = Math.min(0.3, b.vy * 0.018);
        b.vy *= -0.58; b.vx *= 0.8; b.spin = b.vx / R;
      } else { b.vy = 0; b.ground = true; }
      this.touched = false; b.air = 0;
    }
    // The poles do not stop the ball. It leaves on one side and comes back in on
    // the other, as in the old game, so a ball that ends up under the hoop can
    // go round for another try.
    if (b.x > this.VW + R) { b.x = -R; this.events.push({ type: 'wrap', y: b.y, side: 1 }); }
    else if (b.x < -R) { b.x = this.VW + R; this.events.push({ type: 'wrap', y: b.y, side: -1 }); }

    const h = this.hoops[this.target];
    if (h.open && h.fold < 0.2 && this.state !== 'title') {
      const a = this.hinge(h), t = this.tip(h);
      const x0 = Math.min(a.x, t.x), x1 = Math.max(a.x, t.x);
      // the backboard
      const bx0 = h.side < 0 ? WALL : this.VW - WALL - BOARD;
      const cx = clamp(b.x, bx0, bx0 + BOARD), cy = clamp(b.y, h.y - 1.9, h.y + 0.3);
      if (this.bump(cx, cy, 0, 0.5)) { this.touched = true; this.events.push({ type: 'board', v: this.hit }); }
      // the two ends of the rim
      for (const p of [a, t]) if (this.bump(p.x, p.y, RIM_R, 0.55)) { this.touched = true; this.events.push({ type: 'rim', v: this.hit, x: p.x, y: p.y }); this.shake(h, this.hit * 0.02); }
      // the net stops a ball that comes from below
      if (b.vy < 0 && b.x > x0 + 0.15 && b.x < x1 - 0.15 && b.y > h.y + 0.3 && b.y - R * 0.6 < h.y + 0.8) {
        this.events.push({ type: 'net', v: -b.vy });
        this.shake(h, -0.05); b.vy = -b.vy * 0.2; this.touched = true;
      }
      // through the hoop. A bobbing hoop moves too, so compare the ball with
      // where the rim was a step ago and where it is now: rising past a slow
      // ball counts the same as the ball dropping through it.
      const line = h.y + 0.15, line0 = (h.py ?? h.y) + 0.15;
      if (py < line0 && b.y >= line && b.x > x0 && b.x < x1) this.basket(h);
    }

    this.stepNet(dt);
    this.stepLantern(dt);
  }

  // push the ball off a point or small circle; true when it hit
  bump(x, y, r, e) {
    const b = this.ball, dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy), min = R + r;
    if (d >= min || d === 0) return false;
    const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
    b.x = x + nx * min; b.y = y + ny * min;
    this.hit = 0;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; this.hit = -vn; b.spin += nx * vn * 0.6; }
    return this.hit > 0.6;
  }

  basket(h) {
    const b = this.ball, swish = !this.touched;
    this.streak = swish ? this.streak + 1 : 0;
    const pts = swish ? 1 + Math.min(this.streak, 8) : 1;
    this.score += pts;
    const late = this.state === 'grace';
    this.sun = late ? 0.32 : Math.min(1, this.sun + (swish ? 0.5 : 0.38));
    if (late) this.state = 'play';
    b.vy *= 0.5; b.vx *= 0.3;
    this.events.push({ type: 'score', pts, swish, streak: this.streak, late, side: h.side, x: (this.hinge(h).x + this.tip(h).x) / 2, y: h.y });

    // this hoop folds once the ball has left the net; the other one opens now
    h.open = false; h.wait = 0.32; h.toY = this.pickY();
    this.target = 1 - this.target;
    const o = this.hoops[this.target];
    o.open = true; o.wait = 0;
    const p = clamp((this.score - 5) * 0.05, 0, 0.6);
    if (Math.random() < p) {
      o.bobTo = 0.5 + Math.random() * 0.6; o.bobSpeed = 1.5 + Math.random() * 1.1;
      o.baseY = clamp(o.baseY, this.yMin + o.bobTo, this.yMax - o.bobTo); o.toY = o.baseY;
    } else o.bobTo = 0;
  }

  end() {
    if (this.state === 'over') return;
    this.state = 'over';
    this.record = this.score > this.best;
    if (this.record) this.best = this.score;
    for (const h of this.hoops) { h.open = false; h.wait = 0.2; }
    this.events.push({ type: 'over', score: this.score, record: this.record });
  }

  shake(h, k) {
    for (let j = 1; j < NR; j++) for (let i = 0; i < NC; i++) { const n = h.net[j * NC + i]; n.py += k * (0.5 + Math.random()); n.px += k * (Math.random() - 0.5); }
  }

  // The net is a small cloth: points held together by threads, hung from the rim.
  stepNet(dt) {
    const b = this.ball;
    for (const h of this.hoops) {
      const a = this.hinge(h), t = this.tip(h), ux = (t.x - a.x) / RIM, uy = (t.y - a.y) / RIM, net = h.net;
      for (let k = NC; k < net.length; k++) {
        const n = net[k], vx = (n.x - n.px) * 0.965, vy = (n.y - n.py) * 0.965;
        n.px = n.x; n.py = n.y; n.x += vx; n.y += vy + 22 * dt * dt;
      }
      for (let it = 0; it < 3; it++) {
        for (let i = 0; i < NC; i++) { const n = net[i], s = restA(i, 0); n.x = a.x + ux * s; n.y = a.y + uy * s; }
        for (let j = 1; j < NR; j++) for (let i = 0; i < NC; i++) {
          const n = net[j * NC + i];
          link(n, net[(j - 1) * NC + i], Math.hypot(restA(i, j) - restA(i, j - 1), restB(1)), j === 1);
          if (i > 0) link(n, net[j * NC + i - 1], (RIM * netW(j)) / (NC - 1), false);
        }
        // the ball pushes the threads aside
        if (h.fold < 0.6) for (let k = NC; k < net.length; k++) {
          const n = net[k], dx = n.x - b.x, dy = n.y - b.y, d = Math.hypot(dx, dy), min = R + 0.03;
          if (d < min && d > 0) { n.x = b.x + (dx / d) * min; n.y = b.y + (dy / d) * min; }
        }
      }
    }
  }

  // A paper lantern drifts up through the court now and then. Hitting it is
  // worth a point and a little daylight.
  stepLantern(dt) {
    const b = this.ball;
    if (this.state !== 'play') { if (this.state !== 'grace' && this.lantern) this.lantern.gone = true; }
    else if (!this.lantern && this.score >= 2 && (this.lanternIn -= dt) <= 0) {
      this.lantern = { x: this.VW * (0.3 + Math.random() * 0.4), y: this.gy + 1, ph: Math.random() * 6, lit: 0 };
      this.lantern.x0 = this.lantern.x;
      this.lanternIn = 9 + Math.random() * 6;
    }
    const l = this.lantern;
    if (!l) return;
    l.ph += dt; l.y -= 1.45 * dt; l.x = l.x0 + Math.sin(l.ph * 0.9) * 0.5;
    if (l.y < -1.5) { this.lantern = null; return; }
    if (!l.gone && Math.hypot(b.x - l.x, b.y - l.y) < R + 0.5) {
      this.lantern = null; this.score += 1; this.sun = Math.min(1, this.sun + 0.22);
      this.events.push({ type: 'lantern', x: l.x, y: l.y });
    }
  }
}

function link(n, m, rest, pinned) {
  const dx = m.x - n.x, dy = m.y - n.y, d = Math.hypot(dx, dy) || 1e-6, k = (d - rest) / d;
  if (pinned) { n.x += dx * k; n.y += dy * k; } else { n.x += dx * k * 0.5; n.y += dy * k * 0.5; m.x -= dx * k * 0.5; m.y -= dy * k * 0.5; }
}
