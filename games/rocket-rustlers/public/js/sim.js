// How bodies, bullets and dynamite move. Plain numbers, no graphics: the bots, the tests and the picture all use it.
import { GUNS, TNT } from './rules.js';

const { min, max, abs, hypot, cos, sin, sign, atan2 } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const STEP = 1 / 60;
export const BODY = { r: 0.34, low: 0.36, high: 1.32, tall: 1.72, duck: 1.0 };
export const FLY = { gravity: 21, thrust: 40, up: 8.4, fall: 18, side: 8.6, run: 7, duck: 2.7, burn: 31, fill: 46, airfill: 13, hop: 5.6 }; // prettier-ignore

/** A rustler as the physics sees it. x, y: the soles of the boots. */
export function body(x = 0, y = 0) {
  return { x, y, vx: 0, vy: 0, a: 0, face: 1, fuel: 100, ground: false, plat: null, duck: 0, jet: false, drop: 0, air: 0, rest: 0, tank: 0, slope: 0 }; // prettier-ignore
}
const N = { x: 0, y: 1 };

/** One step. inp: x -1..1, y -1..1 (up flies, down ducks), jet, a (aim). */
export function move(b, inp, M, dt, heavy = 0) {
  const want = clamp(inp.x || 0, -1, 1);
  const down = inp.y < -0.55;
  const slow = heavy ? 0.86 : 1;
  b.tank = max(0, b.tank - dt);
  b.drop = max(0, b.drop - dt);
  // a wooden ledge: down lets go of it
  if (down && b.ground && b.plat && !b.held) {
    b.drop = 0.24;
    b.plat = null;
    b.ground = false;
    b.y -= 0.06;
  }
  b.held = down;
  const roof = M.at(b.x, b.y + BODY.high + 0.02) < BODY.r - 0.03;
  const ducking = (down && b.ground) || (b.duck > 0.5 && roof && b.ground);
  b.duck += ((ducking ? 1 : 0) - b.duck) * min(1, dt * 16);
  const low = b.duck > 0.5;

  /* the pack */
  const push = (inp.jet || inp.y > 0.35) && !low;
  const strong = inp.y > 0.35 ? clamp((inp.y - 0.1) / 0.6, 0.55, 1) : 1;
  b.jet = false;
  if (push && b.fuel > 0.5 && !b.dry) {
    if (b.ground) b.vy = max(b.vy, FLY.hop);
    b.jet = true;
    b.ground = false;
    b.plat = null;
    b.vy = min(max(b.vy, b.vy + FLY.thrust * strong * dt), max(b.vy, FLY.up * slow * strong));
    if (b.tank <= 0) b.fuel = max(0, b.fuel - FLY.burn * dt * (0.5 + 0.5 * strong));
    b.rest = 0;
    if (b.fuel <= 0.5) b.dry = true; // it has to build up some steam before it lights again
  } else {
    b.rest += dt;
    if (b.rest > 0.22) b.fuel = min(100, b.fuel + (b.ground ? FLY.fill : FLY.airfill) * dt);
    if (b.dry && (b.fuel > 14 || !push)) b.dry = false;
  }

  /* sideways */
  const top = (b.ground ? (low ? FLY.duck : FLY.run) : FLY.side) * slow;
  const grip = b.ground ? (M.slick ? 60 * M.slick : 60) : want ? 26 : 5;
  const goal = want * top;
  if (abs(b.vx) > top && sign(b.vx) === sign(goal || b.vx) && !b.ground)
    b.vx += (goal - b.vx) * min(1, dt * 1.6);
  else b.vx += clamp(goal - b.vx, -grip * dt, grip * dt);
  if (!b.jet) b.vy -= FLY.gravity * dt;
  else b.vy -= FLY.gravity * 0.18 * dt;
  b.vy = clamp(b.vy, -FLY.fall, 30);

  /* go there in small enough bites */
  const was = b.ground;
  const far = hypot(b.vx, b.vy) * dt;
  const n = max(1, Math.ceil(far / 0.16));
  b.ground = false;
  const plat0 = b.plat;
  b.plat = null;
  for (let i = 0; i < n; i++) {
    const py = b.y;
    b.x += (b.vx * dt) / n;
    b.y += (b.vy * dt) / n;
    solid(b, M, low, abs(want) < 0.1);
    ledges(b, M, py);
  }
  // downhill: the boots stay on the floor
  if (was && !b.ground && !b.jet && b.vy <= 0.5 && !plat0 && b.drop <= 0) {
    const gap = M.at(b.x, b.y + BODY.low) - BODY.r;
    if (gap > 0 && gap < 0.24) {
      b.y -= gap;
      solid(b, M, low, abs(want) < 0.1);
      b.ground = true;
      b.vy = min(b.vy, 0);
    }
  }
  b.air = b.ground ? 0 : b.air + dt;
  if (b.y > M.top) {
    b.y = M.top;
    b.vy = min(b.vy, 0);
  }
  b.x = clamp(b.x, 1.4, M.w - 1.4);
  if (b.y < 0.6) {
    b.y = 0.6;
    b.vy = max(0, b.vy);
  }
  if (inp.a !== undefined) {
    b.a = inp.a;
    const c = cos(b.a);
    if (abs(c) > 0.05) b.face = c > 0 ? 1 : -1;
  }
}

function solid(b, M, low, still) {
  for (let pass = 0; pass < 2; pass++) {
    // the boots
    const cy = b.y + BODY.low;
    let d = M.at(b.x, cy);
    if (d < BODY.r) {
      M.out(b.x, cy, N);
      const p = BODY.r - d;
      if (N.y > 0.52) {
        // a floor: straight up, so nobody creeps down a slope while standing still
        b.y += min(0.4, p / max(0.55, N.y));
        if (b.vy < 0) b.vy = 0;
        b.ground = true;
        b.slope = N.x;
        // steep ground slows you going up
        if (!still && sign(b.vx) === -sign(N.x)) b.vx *= 1 - 0.02 * abs(N.x);
      } else {
        b.x += N.x * p;
        b.y += N.y * p;
        const q = b.vx * N.x + b.vy * N.y;
        if (q < 0) {
          b.vx -= q * N.x;
          b.vy -= q * N.y;
        }
      }
    }
    // chest and head
    for (const h of low ? [0.64] : [0.84, BODY.high]) {
      d = M.at(b.x, b.y + h);
      if (d >= BODY.r) continue;
      M.out(b.x, b.y + h, N);
      const p = BODY.r - d;
      b.x += N.x * p;
      if (N.y < 0 || !b.ground) b.y += N.y * p;
      const q = b.vx * N.x + b.vy * N.y;
      if (q < 0) {
        b.vx -= q * N.x;
        b.vy -= q * N.y;
      }
    }
  }
}
function ledges(b, M, py) {
  if (b.vy > 0 || b.drop > 0) return;
  for (const p of M.plat)
    if (abs(b.x - p.x) < p.l + 0.12 && py >= p.y - 0.03 && b.y <= p.y) {
      b.y = p.y;
      b.vy = 0;
      b.ground = true;
      b.plat = p;
      b.slope = 0;
      return;
    }
}

/** Where the gun is held: the shoulder that aims, and the muzzle in front of it. */
export const shoulder = (b) => b.y + 1.22 - 0.5 * b.duck;
export function muzzle(b, o = {}) {
  const y = shoulder(b);
  o.x = b.x + cos(b.a) * 0.78;
  o.y = y + sin(b.a) * 0.78;
  // never out of the other side of a wall
  return o;
}

/** A random number that is the same on every device for the same shot. */
export function rnd(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How close a point's path came to a body: 0 when it hits. Gives where along the path (0..1), and if it was the head. */
function strike(b, ax, ay, bx, by, r) {
  const y0 = b.y + 0.3;
  const y1 = b.y + (b.duck > 0.5 ? 0.72 : 1.42);
  // the body is an upright bar; find the closest pair of points on it and on the path
  let best = -1;
  const L = hypot(bx - ax, by - ay);
  const n = max(1, Math.ceil(L / 0.18));
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const y = ay + ((by - ay) * i) / n;
    const cy = clamp(y, y0, y1);
    if (hypot(x - b.x, y - cy) < 0.33 + r) {
      best = i / n;
      hitAt.x = x;
      hitAt.y = y;
      hitAt.head = b.duck < 0.5 && y > b.y + 1.36;
      break;
    }
  }
  return best;
}
const hitAt = { x: 0, y: 0, head: false };

/** Everything in the air. on: { hit(shot, target, x, y, head, dmg), wall(shot, x, y, nx, ny), boom(shot, x, y) } */
export class Shots {
  constructor(M, on) {
    this.M = M;
    this.on = on;
    this.list = [];
    this.tnt = [];
  }
  /** Fires gun g of seat from x, y at angle a; the same seed gives the same spread everywhere. */
  fire(seat, g, x, y, a, seed) {
    const G = GUNS[g];
    const r = rnd(seed);
    const out = [];
    for (let i = 0; i < (G.pellets || 1); i++) {
      const s = (r() + r() - 1) * G.spread;
      const v = G.speed * (G.pellets ? 0.86 + r() * 0.24 : G.kind === 'flame' ? 0.8 + r() * 0.4 : 1);
      const c = cos(a + s);
      const q = sin(a + s);
      const shot = { seat, g, G, x, y, x0: x, y0: y, vx: c * v, vy: q * v, t: 0, life: G.life, size: G.kind === 'flame' ? 0.12 : 0, done: null, id: seed * 16 + i }; // prettier-ignore
      this.list.push(shot);
      out.push(shot);
    }
    return out;
  }
  toss(seat, x, y, vx, vy, id, age = 0) {
    const t = { seat, x, y, vx, vy, t: age, id, spin: 0, calm: 0 };
    this.tnt.push(t);
    return t;
  }
  /** bodies: [{ seat, b, team, dead }] */
  step(dt, bodies, friendly) {
    const { M, on } = this;
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const s = L[i];
      s.t += dt;
      const G = s.G;
      if (G.drop || G.kind === 'ball') s.vy -= (G.drop || 3.2) * dt;
      if (G.kind === 'flame') {
        s.vx *= 1 - 3.2 * dt;
        s.vy = s.vy * (1 - 3.2 * dt) + 5 * dt;
        s.size += dt * 0.9;
      }
      const nx = s.x + s.vx * dt;
      const ny = s.y + s.vy * dt;
      const L2 = hypot(nx - s.x, ny - s.y);
      const wall = M.ray(s.x, s.y, nx, ny);
      const k = L2 ? min(1, wall / L2) : 1;
      let gone = false;
      let first = 2;
      let who = null;
      const hx = { x: 0, y: 0, head: false };
      for (const p of bodies) {
        if (p.dead || p.seat === s.seat || friendly(s.seat, p.seat)) continue;
        if (s.done && s.done.includes(p.seat)) continue;
        const q = strike(p.b, s.x, s.y, s.x + (nx - s.x) * k, s.y + (ny - s.y) * k, s.size + 0.03);
        if (q >= 0 && q < first) {
          first = q;
          who = p;
          Object.assign(hx, hitAt);
        }
      }
      if (who) {
        if (G.kind === 'rocket') on.boom(s, hx.x, hx.y);
        else on.hit(s, who, hx.x, hx.y, hx.head && G.kind !== 'flame', G.dmg);
        // flames lick on through; everything else stops
        if (G.kind === 'flame') (s.done ||= []).push(who.seat);
        else gone = true;
      } else if (k < 0.999) {
        const x = s.x + (nx - s.x) * k;
        const y = s.y + (ny - s.y) * k;
        if (G.kind === 'rocket') on.boom(s, x, y);
        else {
          M.out(x, y, N);
          on.wall(s, x, y, N.x, N.y);
        }
        gone = true;
      }
      s.x = nx;
      s.y = ny;
      if (!gone && (s.t > s.life || s.x < -4 || s.x > M.w + 4 || s.y > M.top + 14)) {
        if (G.kind === 'rocket') on.boom(s, s.x, s.y);
        gone = true;
      }
      if (gone) L.splice(i, 1);
    }
    const T = this.tnt;
    for (let i = T.length - 1; i >= 0; i--) {
      const t = T[i];
      t.t += dt;
      t.vy -= 20 * dt;
      const n = max(1, Math.ceil((hypot(t.vx, t.vy) * dt) / 0.14));
      for (let q = 0; q < n; q++) {
        const py = t.y;
        t.x += (t.vx * dt) / n;
        t.y += (t.vy * dt) / n;
        let d = M.at(t.x, t.y);
        if (d < 0.13) {
          M.out(t.x, t.y, N);
          t.x += N.x * (0.13 - d);
          t.y += N.y * (0.13 - d);
          bounce(t);
        } else if (t.vy < 0)
          for (const p of M.plat)
            if (abs(t.x - p.x) < p.l && py >= p.y + 0.1 && t.y < p.y + 0.12) {
              t.y = p.y + 0.12;
              N.x = 0;
              N.y = 1;
              bounce(t);
            }
      }
      t.spin += t.vx * dt * 2.4;
      if (t.t >= TNT.fuse) {
        T.splice(i, 1);
        on.boom(t, t.x, t.y);
      }
    }
  }
}
function bounce(t) {
  const q = t.vx * N.x + t.vy * N.y;
  if (q >= 0) return;
  t.bump = max(t.bump || 0, -q);
  t.vx -= 1.42 * q * N.x;
  t.vy -= 1.42 * q * N.y;
  const k = N.y > 0.5 ? 0.8 : 0.94;
  t.vx *= k;
  t.vy *= k;
}

/** What a blast does to a body: 0..1 by how close, nothing through rock. */
export function blast(M, x, y, r, b) {
  const cy = b.y + (b.duck > 0.5 ? 0.45 : 0.85);
  const d = max(0, hypot(b.x - x, cy - y) - 0.45);
  if (d >= r) return 0;
  // step out of the rock it went off against before looking
  M.out(x, y, N);
  const ox = x + N.x * 0.35;
  const oy = y + N.y * 0.35;
  if (!M.clear(ox, oy, b.x, cy) && !M.clear(ox, oy, b.x, b.y + 0.3) && !M.clear(ox, oy, b.x, b.y + 1.4))
    return 0;
  return 1 - 0.75 * (d / r);
}
/** Who the lightning finds: the nearest one in front, in reach and in sight. */
export function arcTarget(M, seat, b, G, bodies, friendly) {
  let best = null;
  let bd = 1e9;
  const y = shoulder(b);
  for (const p of bodies) {
    if (p.dead || p.seat === seat || friendly(seat, p.seat)) continue;
    const dx = p.b.x - b.x;
    const dy = p.b.y + 0.9 - y;
    const d = hypot(dx, dy);
    if (d > G.reach) continue;
    let da = atan2(dy, dx) - b.a;
    da = atan2(sin(da), cos(da));
    if (abs(da) > G.spread + 0.5 / max(0.6, d)) continue;
    const k = d * (1 + abs(da));
    if (k < bd && M.clear(b.x, y, p.b.x, p.b.y + 0.9)) {
      bd = k;
      best = p;
    }
  }
  return best;
}
