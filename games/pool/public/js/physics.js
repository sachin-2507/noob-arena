// Pool table physics. Fixed time steps and only + - * / and sqrt (no sin, cos, exp or pow), so a
// shot plays out exactly the same way on every phone and on the server: the server replays each
// shot to decide what happened, and the players' screens replay it to show it.
//
// Table units: the playing surface is 1000 x 500, (0, 0) is the top-left corner. Ball 0 is the cue
// ball, 1-7 solids, 8 the black, 9-15 stripes.

export const W = 1000,
  H = 500,
  R = 13; // ball radius
export const STEP = 1 / 480; // seconds per physics step
export const MAX_SPEED = 2600; // units per second at full power
const ROLL = 58; // rolling resistance, units/s^2
const DRAG = 0.4; // speed-proportional slowdown, 1/s
const BALL_E = 0.95; // ball-ball restitution
const RAIL_E = 0.76; // cushion restitution
const STOP = 4; // below this speed a ball stops

// Pockets: centres sit just outside the cushion line; a ball whose centre gets within `r` drops.
export const POCKETS = [
  { x: -9, y: -9, r: 32 },
  { x: W / 2, y: -15, r: 25 },
  { x: W + 9, y: -9, r: 32 },
  { x: -9, y: H + 9, r: 32 },
  { x: W / 2, y: H + 15, r: 25 },
  { x: W + 9, y: H + 9, r: 32 },
];
// Cushions as line segments (balls bounce off them at distance R). Each rail has angled jaws
// leading into the pockets.
const C = 46, // corner pocket mouth: distance from the corner where the cushion starts
  M = 30, // middle pocket half-width
  J = 18; // jaw depth
export const MOUTH = { C, M, J };
export const RAILS = [];
const seg = (x1, y1, x2, y2) => RAILS.push({ x1, y1, x2, y2 });
// top and bottom rails (two halves each)
for (const [y, s] of [
  [0, -1],
  [H, 1],
]) {
  seg(C, y, W / 2 - M, y);
  seg(W / 2 + M, y, W - C, y);
  seg(C, y, C - J, y + s * J); // corner jaws
  seg(W - C, y, W - C + J, y + s * J);
  seg(W / 2 - M, y, W / 2 - M + 5, y + s * J); // middle jaws
  seg(W / 2 + M, y, W / 2 + M - 5, y + s * J);
}
// left and right rails
for (const [x, s] of [
  [0, -1],
  [W, 1],
]) {
  seg(x, C, x, H - C);
  seg(x, C, x + s * J, C - J);
  seg(x, H - C, x + s * J, H - C + J);
}

export const HEAD_X = W * 0.25; // break from behind this line
export const FOOT = { x: W * 0.73, y: H / 2 };

/** A fresh rack: 15 balls in a triangle with the 8 in the middle and a solid and a stripe in the back corners. */
export function rack(rnd = Math.random) {
  const balls = [];
  for (let n = 0; n < 16; n++) balls.push({ n, x: 0, y: 0, on: true });
  balls[0].x = W * 0.22;
  balls[0].y = H / 2;
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  // back corners: one of each group
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7]),
    stripes = shuffle([9, 10, 11, 12, 13, 14, 15]);
  const cornerA = solids.pop(),
    cornerB = stripes.pop();
  const others = shuffle([...solids, ...stripes]);
  const slots = [];
  const dx = R * 2 * 0.8661 + 0.05; // rows touch (sqrt(3)/2 spacing)
  for (let row = 0; row < 5; row++)
    for (let k = 0; k <= row; k++)
      slots.push({ x: FOOT.x + row * dx, y: FOOT.y + (k - row / 2) * (2 * R + 0.05), row, k });
  const order = [];
  for (const s of slots) {
    if (s.row === 2 && s.k === 1) order.push(8);
    else if (s.row === 4 && s.k === 0) order.push(rnd() < 0.5 ? cornerA : cornerB);
    else if (s.row === 4 && s.k === 4) order.push(order.includes(cornerA) ? cornerB : cornerA);
    else order.push(others.pop());
  }
  slots.forEach((s, i) => {
    const b = balls[order[i]];
    b.x = s.x;
    b.y = s.y;
  });
  return balls;
}

/** Can the cue ball go here (on the table, not touching another ball, behind the head string for a break)? */
export function canPlace(balls, x, y, kitchen = false) {
  if (x < R || x > W - R || y < R || y > H - R) return false;
  if (kitchen && x > HEAD_X) return false;
  for (const b of balls)
    if (b.n !== 0 && b.on && (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) < (2 * R + 0.5) * (2 * R + 0.5))
      return false;
  return true;
}

/**
 * A shot in progress. new Sim(balls, shot) copies the balls; step() advances one time step and
 * returns false once everything has stopped. shot = { dx, dy (unit direction), power 0..1,
 * spinX (-1 left .. 1 right), spinY (-1 draw .. 1 follow) }.
 */
export class Sim {
  constructor(balls, shot) {
    this.b = balls.map((b) => ({ n: b.n, x: b.x, y: b.y, vx: 0, vy: 0, on: b.on }));
    const cue = this.b[0];
    const len = Math.sqrt(shot.dx * shot.dx + shot.dy * shot.dy) || 1;
    const speed = 40 + clamp(shot.power, 0, 1) * (MAX_SPEED - 40);
    cue.vx = (shot.dx / len) * speed;
    cue.vy = (shot.dy / len) * speed;
    this.follow = clamp(shot.spinY || 0, -1, 1);
    this.side = clamp(shot.spinX || 0, -1, 1);
    this.spinLeft = 1; // spin fades as the cue ball travels before it hits something
    this.cueHit = false;
    this.events = []; // { k: 'hit' | 'rail' | 'pot', a, b, pocket, t }
    this.firstHit = -1;
    this.railAfterHit = false;
    this.potted = []; // ball numbers in the order they dropped
    this.steps = 0;
    this.moving = true;
  }

  step() {
    if (!this.moving) return false;
    this.steps++;
    const bs = this.b,
      dt = STEP;
    let any = false;
    for (const b of bs) {
      if (!b.on) continue;
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp === 0) continue;
      const dec = (ROLL + DRAG * sp) * dt;
      if (sp <= dec || sp < STOP) {
        b.vx = b.vy = 0;
        continue;
      }
      const k = (sp - dec) / sp;
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.n === 0 && !this.cueHit) this.spinLeft = Math.max(0, this.spinLeft - sp * dt * 0.00085);
      any = true;
    }
    // ball - ball: a few passes per step, so a hit travels through a cluster of touching balls
    // (like the rack on the break) in one go instead of being soaked up
    const TOUCH = (2 * R + 0.1) * (2 * R + 0.1);
    for (let pass = 0; pass < 8; pass++) {
      let resolved = 0;
      for (let i = 0; i < 16; i++) {
        const a = bs[i];
        if (!a.on) continue;
        for (let j = i + 1; j < 16; j++) {
          const b = bs[j];
          if (!b.on) continue;
          const dx = b.x - a.x,
            dy = b.y - a.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= TOUCH || d2 === 0) continue;
          const d = Math.sqrt(d2),
            nx = dx / d,
            ny = dy / d;
          if (d < 2 * R) {
            // push apart so they just touch
            const over = (2 * R - d) / 2;
            a.x -= nx * over;
            a.y -= ny * over;
            b.x += nx * over;
            b.y += ny * over;
          }
          const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
          if (rel <= 0.001) continue; // already separating
          resolved++;
          const cueSpeed = a.n === 0 ? Math.sqrt(a.vx * a.vx + a.vy * a.vy) : 0;
          const cdx = a.n === 0 && cueSpeed ? a.vx / cueSpeed : 0,
            cdy = a.n === 0 && cueSpeed ? a.vy / cueSpeed : 0;
          const imp = ((1 + BALL_E) / 2) * rel;
          a.vx -= imp * nx;
          a.vy -= imp * ny;
          b.vx += imp * nx;
          b.vy += imp * ny;
          if (a.n === 0 || b.n === 0) {
            const other = a.n === 0 ? b.n : a.n;
            if (this.firstHit < 0) this.firstHit = other;
            if (!this.cueHit && a.n === 0) {
              // follow / draw: the cue ball keeps rolling forward or spins back after the first hit
              // stronger on a full hit (rel close to the cue ball's speed), weaker on a thin cut
              const s = this.follow * this.spinLeft * rel * 0.72;
              a.vx += cdx * s;
              a.vy += cdy * s;
            }
            this.cueHit = true;
          }
          if (rel > 1) this.events.push({ k: 'hit', a: a.n, b: b.n, t: this.steps, v: rel });
          any = true;
        }
      }
      if (!resolved) break;
    }
    // cushions
    for (const b of bs) {
      if (!b.on) continue;
      if (b.x > R + 2 && b.x < W - R - 2 && b.y > R + 2 && b.y < H - R - 2) continue; // far from every rail
      for (const s of RAILS) {
        const ex = s.x2 - s.x1,
          ey = s.y2 - s.y1;
        const l2 = ex * ex + ey * ey;
        let t = ((b.x - s.x1) * ex + (b.y - s.y1) * ey) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = s.x1 + ex * t,
          py = s.y1 + ey * t;
        const dx = b.x - px,
          dy = b.y - py;
        const d2 = dx * dx + dy * dy;
        if (d2 >= R * R || d2 === 0) continue;
        const d = Math.sqrt(d2),
          nx = dx / d,
          ny = dy / d;
        b.x = px + nx * R;
        b.y = py + ny * R;
        const vn = b.vx * nx + b.vy * ny;
        if (vn >= 0) continue;
        // reflect the normal part, keep most of the sideways part
        const tx = -ny,
          ty = nx;
        let vt = b.vx * tx + b.vy * ty;
        vt *= 0.97;
        if (b.n === 0 && this.side) {
          // side spin: right spin pushes the rebound to the right of the way the ball was going
          const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
          const rx = -b.vy / sp,
            ry = b.vx / sp;
          vt += this.side * -vn * 0.38 * (rx * tx + ry * ty);
          this.side *= 0.55;
        }
        const nvn = -vn * RAIL_E;
        b.vx = tx * vt + nx * nvn;
        b.vy = ty * vt + ny * nvn;
        if (this.firstHit >= 0) this.railAfterHit = true;
        this.events.push({ k: 'rail', a: b.n, t: this.steps, v: -vn });
        any = true;
      }
    }
    // pockets
    for (const b of bs) {
      if (!b.on) continue;
      let hole = -1;
      for (let p = 0; p < 6; p++) {
        const P = POCKETS[p];
        if ((b.x - P.x) * (b.x - P.x) + (b.y - P.y) * (b.y - P.y) < P.r * P.r) hole = p;
      }
      // a slow ball sitting in a pocket's mouth (past the cushion line) drops in, and as a safety net
      // so does any ball that somehow got past the cushions
      const inMouth = b.x < R - 3 || b.x > W - R + 3 || b.y < R - 3 || b.y > H - R + 3;
      const slow = b.vx * b.vx + b.vy * b.vy < 45 * 45;
      if (hole < 0 && ((inMouth && slow) || b.x < -R || b.x > W + R || b.y < -R || b.y > H + R)) {
        let best = 1e18;
        for (let p = 0; p < 6; p++) {
          const ex = b.x - POCKETS[p].x,
            ey = b.y - POCKETS[p].y;
          const d = ex * ex + ey * ey;
          if (d < best) {
            best = d;
            hole = p;
          }
        }
      }
      if (hole >= 0) {
        b.on = false;
        b.vx = b.vy = 0;
        b.pocket = hole;
        this.potted.push(b.n);
        this.events.push({ k: 'pot', a: b.n, pocket: hole, t: this.steps });
      }
    }
    if (!any || this.steps > 480 * 40) {
      for (const b of bs) b.vx = b.vy = 0;
      this.moving = false;
    }
    return this.moving;
  }

  /** Runs to the end. */
  run() {
    while (this.step());
    return this;
  }

  /** Where the balls ended up: [{ n, x, y, on }]. */
  result() {
    return this.b.map((b) => ({ n: b.n, x: b.x, y: b.y, on: b.on }));
  }
}

function clamp(v, a, b) {
  v = +v;
  if (!(v === v)) return 0; // NaN
  return v < a ? a : v > b ? b : v;
}

/**
 * Aiming help: where the cue ball first touches something going in direction (dx, dy).
 * Returns { x, y (cue ball centre at contact), ball (number or -1 for a cushion), nx, ny (object ball
 * direction), tx, ty (cue ball direction after) } or null.
 */
export function aimInfo(balls, dx, dy) {
  const cue = balls[0];
  let best = Infinity,
    hit = null;
  for (const b of balls) {
    if (b.n === 0 || !b.on) continue;
    // ray from cue centre; contact when distance to b centre is 2R
    const fx = cue.x - b.x,
      fy = cue.y - b.y;
    const bq = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - 4 * R * R;
    const disc = bq * bq - c;
    if (disc < 0) continue;
    const t = -bq - Math.sqrt(disc);
    if (t > 0 && t < best) {
      best = t;
      hit = b;
    }
  }
  // cushion (the playing area shrunk by R)
  let tw = Infinity;
  if (dx > 0) tw = Math.min(tw, (W - R - cue.x) / dx);
  if (dx < 0) tw = Math.min(tw, (R - cue.x) / dx);
  if (dy > 0) tw = Math.min(tw, (H - R - cue.y) / dy);
  if (dy < 0) tw = Math.min(tw, (R - cue.y) / dy);
  if (hit && best < tw) {
    const x = cue.x + dx * best,
      y = cue.y + dy * best;
    let nx = hit.x - x,
      ny = hit.y - y;
    const l = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= l;
    ny /= l;
    // the cue ball leaves at 90 degrees to the object ball's path (stun shot)
    let tx = dx - nx * (dx * nx + dy * ny),
      ty = dy - ny * (dx * nx + dy * ny);
    const tl = Math.sqrt(tx * tx + ty * ty);
    if (tl > 1e-6) {
      tx /= tl;
      ty /= tl;
    } else tx = ty = 0;
    return { x, y, ball: hit.n, nx, ny, tx, ty, cut: tl };
  }
  if (tw === Infinity) return null;
  return { x: cue.x + dx * tw, y: cue.y + dy * tw, ball: -1 };
}
