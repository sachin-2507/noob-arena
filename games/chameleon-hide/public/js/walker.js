// How a body gets around: walking, stepping, jumping, and sticking to walls and ceilings.
// Pure (no DOM, no three.js); players and bots use the same code.
import { clamp } from './logic.js';

export const WALK = 2.7;
export const RUN = 4.5;
const CLIMB = 1.7;
const GRAVITY = 15;
const JUMP = 5.6;
const STEP = 0.36;

export const FLOOR = 0;
export const WALL = 1;
export const CEILING = 2;

export class Walker {
  constructor(p = [0, 0, 0]) {
    this.p = [...p];
    this.v = [0, 0, 0];
    this.on = FLOOR; // what holds the body
    this.n = [0, 0, 1]; // out of the wall
    this.air = false;
    this.crouch = false;
    this.speed = 0; // how fast it moved in the last step
    this.stuck = 0;
  }

  place(p) {
    this.p = [...p];
    this.v = [0, 0, 0];
    this.on = FLOOR;
    this.air = false;
    this.crouch = false;
  }

  /**
   * One step. i: { x, z } wished level direction (length up to 1), run, jump (just pressed), up, down (held),
   * off (let go of the wall). b: { r radius, tall, reach(d) } of the body. pace: 1 = normal speed.
   */
  step(dt, world, i, b, pace = 1) {
    const from = [...this.p];
    dt = Math.min(dt, 0.05);
    if (this.on === FLOOR) this.floorStep(dt, world, i, b, pace);
    else if (this.on === WALL) this.wallStep(dt, world, i, b);
    else this.ceilingStep(dt, world, i, b);
    const d = Math.hypot(this.p[0] - from[0], this.p[1] - from[1], this.p[2] - from[2]);
    this.speed = dt > 0 ? d / dt : 0;
    if (!this.p.every(Number.isFinite)) this.place(from.every(Number.isFinite) ? from : [1, 0, 1]);
  }

  floorStep(dt, world, i, b, pace) {
    const { p, v } = this;
    this.crouch = !!i.down && !this.air;
    const top = (this.crouch ? 1.3 : i.run ? RUN : WALK) * pace;
    const k = 1 - Math.exp(-dt * (this.air ? 4 : 14));
    v[0] += (i.x * top - v[0]) * k;
    v[2] += (i.z * top - v[2]) * k;
    if (i.jump && !this.air) {
      if (this.grab(world, i, b)) return;
      v[1] = JUMP;
      this.air = true;
    }
    // thin steps, so nothing is walked through
    const far = Math.hypot(v[0], v[2]) * dt;
    const n = Math.max(1, Math.ceil(far / 0.08));
    const tall = b.tall * (this.crouch ? 0.66 : 0.96);
    for (let s = 0; s < n; s++) {
      const old = [p[0], p[2]];
      p[0] += (v[0] * dt) / n;
      p[2] += (v[2] * dt) / n;
      world.push(p, b.r, tall, this.air ? 0.06 : STEP);
      // a step up needs room above it
      const f = world.floor(p[0], p[2], p[1], b.r * 0.6, this.air ? 0.06 : STEP);
      if (!this.air && f > p[1] + 0.02 && world.roof(p[0], p[2], f + 0.1, b.r * 0.6) < f + tall)
        [p[0], p[2]] = old;
    }
    const floor = world.floor(p[0], p[2], p[1], b.r * 0.6, this.air ? 0.06 : STEP);
    if (this.air) {
      v[1] -= GRAVITY * dt;
      const roof = world.roof(p[0], p[2], p[1] + tall * 0.6, b.r * 0.6);
      if (v[1] > 0 && p[1] + tall + v[1] * dt > roof) v[1] = 0;
      p[1] += v[1] * dt;
      if (i.up && this.grab(world, i, b)) return;
      if (p[1] <= floor && v[1] <= 0) {
        p[1] = floor;
        v[1] = 0;
        this.air = false;
      }
    } else if (p[1] - floor > 0.42) {
      this.air = true;
      v[1] = 0;
    } else {
      p[1] = floor > p[1] ? Math.min(floor, p[1] + dt * 3.2) : Math.max(floor, p[1] - dt * 4);
    }
    if (p[1] < world.lo[1] - 3) this.place([p[0], world.floor(p[0], p[2], 50, b.r, 0), p[2]]);
  }

  /** Takes hold of the wall it is being pushed against. */
  grab(world, i, b) {
    const l = Math.hypot(i.x, i.z);
    if (l < 0.3) return false;
    const d = [i.x / l, 0, i.z / l];
    for (const h of [0.55, 0.25]) {
      const hit = world.castSolid([this.p[0], this.p[1] + b.tall * h, this.p[2]], d, b.r + 0.3);
      if (!hit || Math.abs(hit.n[1]) > 0.5 || d[0] * hit.n[0] + d[2] * hit.n[2] > -0.35) continue;
      if (hit.s.y1 - this.p[1] < b.tall * 0.5) continue; // low things are jumped onto instead
      this.on = WALL;
      this.n = [hit.n[0], 0, hit.n[2]];
      this.v = [0, 0, 0];
      this.air = false;
      this.p[1] += 0.06;
      this.hug(world, b);
      return true;
    }
    return false;
  }

  /** Keeps the body touching its wall. False when there is no wall there any more. */
  hug(world, b) {
    const { p, n } = this;
    const back = [-n[0], 0, -n[2]];
    const start = 0.5;
    let hit = null;
    for (const h of [0.5, 0.2, 0.8]) {
      const o = [p[0] + n[0] * start, p[1] + b.tall * h, p[2] + n[2] * start];
      const q = world.castSolid(o, back, start + b.reach(back) + 0.4);
      if (q && Math.abs(q.n[1]) < 0.5) {
        hit = q;
        break;
      }
    }
    if (!hit) return false;
    this.n = [hit.n[0], 0, hit.n[2]];
    const gap = hit.t - start; // from the middle of the body to the wall
    const want = b.reach([-hit.n[0], 0, -hit.n[2]]) - 0.012;
    p[0] += hit.n[0] * (want - gap);
    p[2] += hit.n[2] * (want - gap);
    return true;
  }

  wallStep(dt, world, i, b) {
    const { p } = this;
    if (i.off) {
      this.p[0] += this.n[0] * 0.05;
      this.p[2] += this.n[2] * 0.05;
      this.on = FLOOR;
      this.air = true;
      this.v = [this.n[0] * 0.8, 0, this.n[2] * 0.8];
      return;
    }
    const n = this.n;
    const side = [n[2], 0, -n[0]];
    const along = (i.x * side[0] + i.z * side[2]) * CLIMB;
    const into = -(i.x * n[0] + i.z * n[2]);
    const rise = clamp((Math.abs(into) > 0.3 ? into : 0) + (i.up ? 1 : 0) - (i.down ? 1 : 0), -1, 1) * CLIMB;
    const old = [...p];
    p[0] += side[0] * along * dt;
    p[2] += side[2] * along * dt;
    p[1] += rise * dt;
    world.push(p, Math.min(b.r, b.reach([-n[0], 0, -n[2]])) * 0.92, b.tall * 0.9, 0.05);
    const floor = world.floor(p[0], p[2], p[1] + 0.1, b.r * 0.5, 0);
    if (p[1] <= floor + 0.02) {
      p[1] = floor;
      if (rise < 0) {
        this.on = FLOOR;
        this.v = [0, 0, 0];
        return;
      }
    }
    const roof = world.roof(p[0], p[2], old[1] + b.tall * 0.5, b.r * 0.4);
    if (p[1] + b.tall > roof) {
      p[1] = Math.min(p[1], roof - b.tall);
      if (rise > 0) {
        this.on = CEILING;
        p[1] = roof;
        this.p[0] += n[0] * 0.12;
        this.p[2] += n[2] * 0.12;
        this.v = [0, 0, 0];
        return;
      }
    }
    if (this.hug(world, b)) return;
    // over the top edge?
    if (rise > 0) {
      const q = [p[0] - n[0] * (b.r + 0.3), p[2] - n[2] * (b.r + 0.3)];
      const top = world.floor(q[0], q[1], p[1] + b.tall * 0.7, b.r * 0.5, 0);
      if (top > p[1] - 0.3 && world.roof(q[0], q[1], top + 0.05, b.r * 0.6) > top + b.tall * 0.7) {
        this.place([q[0], top, q[1]]);
        return;
      }
    }
    this.p = old;
    if (!this.hug(world, b)) {
      this.on = FLOOR;
      this.air = true;
      this.v = [0, 0, 0];
    }
  }

  ceilingStep(dt, world, i, b) {
    const { p } = this;
    if (i.off || i.down) {
      p[1] = Math.max(p[1] - b.tall, world.floor(p[0], p[2], p[1] - 0.1, b.r * 0.5, 0));
      this.on = FLOOR;
      this.air = true;
      this.v = [0, 0, 0];
      return;
    }
    const old = [...p];
    p[0] += i.x * CLIMB * dt;
    p[2] += i.z * CLIMB * dt;
    const q = [p[0], p[1] - b.tall * 0.9, p[2]];
    world.push(q, b.r, b.tall * 0.86, 0);
    p[0] = q[0];
    p[2] = q[2];
    const roof = world.roof(p[0], p[2], p[1] - 0.4, 0.02);
    if (Math.abs(roof - p[1]) > 0.4) this.p = old;
    else p[1] = roof;
  }
}

/** The share of a body's points that are inside solid things (0..1). */
export function buried(world, points) {
  let n = 0;
  for (const q of points) if (world.inside(q.p[0], q.p[1], q.p[2], 0.05)) n++;
  return points.length ? n / points.length : 0;
}
