// Bot rats. A bot tries out a handful of ideas (keep going, jump now, jump a bit later, swerve, wait) by rolling a
// copy of itself through the next second and a half of the real physics, and does the one that ends up furthest.
// That way it copes with every course: swinging mallets, moving decks, crumbling crackers, all without a script.
import { clamp, rngFrom } from './course.js';
import { copyRat, stepRat, ground, whole, MAXV } from './sim.js';

const DT = 1 / 25;
const STEPS = 38;
const P = {},
  L = {};
const ghost = {};
const inp = { x: 0, z: 0, jump: false, hold: true, dash: false };

export const LEVELS = [
  { name: 'Easy', speed: 0.74, every: 0.3, slip: 0.16, dash: 0.15 },
  { name: 'Normal', speed: 0.88, every: 0.17, slip: 0.06, dash: 0.4 },
  { name: 'Hard', speed: 1, every: 0.1, slip: 0.015, dash: 0.8 },
];

export function makeBot(level = 1, seed = 1) {
  const rnd = rngFrom(seed * 7919 + 13);
  const l = LEVELS[level] || LEVELS[1];
  return {
    l,
    rnd,
    lane: (rnd() - 0.5) * 2.6,
    speed: clamp(l.speed + (rnd() - 0.5) * 0.08, 0.5, 1),
    t: rnd() * 0.2,
    plan: { off: 0, go: 1, jump: -1 },
    at: 0,
    dozing: 0,
    aim: null,
    far: 0, // the furthest it got, and how long ago: a bot that waits too long stops being careful
    slow: 0,
    woe: 0, // how often it has just fallen at one and the same place, and where
    where: -99,
    falls: 0,
    back: null, // where it rolls back to for a run-up, and how long it still runs up
    run: 0,
    inp: { x: 0, z: 0, jump: false, hold: true, dash: false },
  };
}

/** Steers a rat along the course, `off` metres right of its middle line. */
function follow(r, c, off, go, out) {
  const v = Math.hypot(r.vx, r.vz);
  c.point(r.s + 2.2 + v * 0.28, P, r.pi);
  const tx = P.x - P.dz * off - r.x,
    tz = P.z + P.dx * off - r.z;
  const d = Math.hypot(tx, tz) || 1;
  out.x = (tx / d) * go;
  out.z = (tz / d) * go;
}

/** At the edge of a gap: time to jump? */
function edge(r, w, t) {
  if (!r.on) return false;
  const v = Math.hypot(r.vx, r.vz);
  if (v < 2.5) return false;
  const d = 0.09 + 0.12 / v;
  return !ground(w, r.x + r.vx * d, r.z + r.vz * d, r.y + 0.35, t + d, 0.05).p;
}

function trial(r, w, t, plan, maxv, brave) {
  w.dry = true; // the copy must not break real crackers
  const s = roll(r, w, t, plan, maxv, brave);
  w.dry = false;
  return s;
}
function roll(r, w, t, plan, maxv, brave) {
  copyRat(r, ghost);
  ghost.maxv = maxv;
  const c = w.course;
  const k0 = r.knocks,
    f0 = r.falls;
  let at = 0;
  for (let i = 0; i < STEPS; i++) {
    follow(ghost, c, plan.off, plan.go, inp);
    inp.jump =
      (plan.jump >= 0 && at >= plan.jump && at < plan.jump + DT * 1.01) ||
      (plan.go > 0.9 && edge(ghost, w, t + at));
    stepRat(ghost, inp, w, t + at, DT);
    at += DT;
    if (ghost.falls > f0) return (-60 + at * 4) * brave + (ghost.s - r.s) * 0.3;
    if (ghost.knocks > k0) return -14 + (ghost.s - r.s) * 0.2 + at * 2;
    if (ghost.done) return 60 - at * 10;
  }
  let score = ghost.s - r.s;
  if (!ghost.on) {
    // still in the air: only fine if there is a deck below
    const g = ground(w, ghost.x + ghost.vx * 0.15, ghost.z + ghost.vz * 0.15, ghost.y + 0.3, t + at);
    if (!g.p) score -= 22 * brave;
    else if (g.y < ghost.y - 4) score -= 6;
  }
  return score - Math.abs(plan.off) * 0.12 - (plan.jump >= 0 ? 0.35 : 0);
}

const JUMPS = [0, 0.16, 0.32, 0.5];
export function botThink(b, r, w, t, dt) {
  const out = b.inp;
  out.jump = false;
  out.dash = false;
  if (r.st !== 'roll' || r.done) {
    out.x = out.z = 0;
    b.at = b.t = b.run = 0;
    b.back = null;
    return out;
  }
  b.t -= dt;
  b.at += dt;
  if (b.dozing > 0) b.dozing -= dt;
  // falling twice at the same place makes it concentrate: down the middle, at full speed, looking all the time
  if (r.falls + r.knocks > b.falls) {
    b.falls = r.falls + r.knocks;
    b.woe = Math.abs(b.far - b.where) < 14 ? b.woe + 1 : 1;
    b.where = b.far;
  } else if (b.woe && r.s > b.where + 16) b.woe = 0;
  const keen = b.woe > 1;
  const maxv = MAXV * (keen ? Math.max(b.speed, 0.96) : b.speed);
  r.maxv = maxv;
  if (Math.abs(r.s - b.far) > 1.5) {
    b.far = r.s;
    b.slow = 0;
  } else b.slow += dt;
  const brave = b.slow > 6 ? 0.02 : 1;
  // stopped behind a launch pad: the jump is too far from here, so back to the other side of the pad and off again
  if (b.slow > 1.6 && r.on && !b.back) {
    const h = w.course.haz.find((q) => q.k === 'boost' && q.on === r.on.id);
    if (h) b.back = { x: h.x - Math.sin(h.yaw) * 3.6, z: h.z - Math.cos(h.yaw) * 3.6, t: 4 };
  }
  if (b.back) {
    const dx = b.back.x - r.x,
      dz = b.back.z - r.z,
      d = Math.hypot(dx, dz);
    b.back.t -= dt;
    if (d > 0.7 && b.back.t > 0) {
      const g = Math.min(0.6, d * 0.3 + 0.12);
      out.x = (dx / d) * g;
      out.z = (dz / d) * g;
      return out;
    }
    b.back = null;
    b.slow = 0;
    b.run = 1.5;
  }
  if (b.run > 0 && r.on) {
    b.run -= dt;
    follow(r, w.course, 0, 1, out);
    out.jump = edge(r, w, t);
    b.t = 0;
    return out;
  }
  if (b.t <= 0 && b.dozing <= 0 && r.on) {
    b.t = (keen ? 0.1 : b.l.every) * (0.8 + b.rnd() * 0.4);
    if (!keen && b.rnd() < b.l.slip * 0.25) b.dozing = 0.25 + b.rnd() * 0.3; // looked the other way for a moment
    if (b.rnd() < 0.05) b.lane = (b.rnd() - 0.5) * 2.6;
    const lane = r.on.hw < 1.6 ? 0 : keen ? b.lane * 0.3 : b.lane;
    let best = { off: lane, go: 1, jump: -1 },
      top = trial(r, w, t, best, maxv, brave);
    const good = maxv * STEPS * DT * 0.62;
    if (top < good) {
      const consider = (off, go, jump) => {
        const p = { off, go, jump };
        const s = trial(r, w, t, p, maxv, brave);
        if (s > top) {
          top = s;
          best = p;
        }
      };
      for (const j of JUMPS) consider(lane, 1, j);
      if (top < good) {
        consider(0, 1, -1);
        for (const off of [2, -2, 3.4, -3.4, 0.9, -0.9]) {
          if (off > (r.on.hw || 4) + 1.5) continue;
          consider(off, 1, -1);
          if (top < good) consider(off, 1, 0.1);
        }
        for (const j of JUMPS) consider(0, 1, j);
        if (top < 3) {
          consider(0, 0, -1);
          consider(r.off, 0.45, -1);
          consider(0, -0.7, -1);
        }
      }
    }
    b.plan = best;
    b.at = 0;
  }
  const p = b.plan;
  follow(r, w.course, p.off, p.go, out);
  if (p.jump >= 0 && b.at >= p.jump) {
    out.jump = true;
    p.jump = -1;
  }
  if (p.go > 0.9 && b.dozing <= 0 && edge(r, w, t)) out.jump = true;
  return out;
}

// ---------------------------------------------------------------- Cracker Drop: stay up the longest
const WAYS = 12;
/** Rolls a copy of the rat that way for a second: how much whole cracker is left around where it ends up? */
function tryWay(r, w, t, a, maxv) {
  w.dry = true;
  const s = wander(r, w, t, a, maxv);
  w.dry = false;
  return s;
}
function wander(r, w, t, a, maxv) {
  copyRat(r, ghost);
  ghost.maxv = maxv;
  inp.x = Math.sin(a);
  inp.z = Math.cos(a);
  let score = 0;
  for (let i = 0; i < 26; i++) {
    const at = i * DT;
    inp.jump = edge(ghost, w, t + at);
    stepRat(ghost, inp, w, t + at, DT);
    if (ghost.y < r.y - 1.2) return -40 + i;
    if (ghost.on && whole(w, ghost.on)) score += 0.12;
  }
  if (!ghost.on && !ground(w, ghost.x + ghost.vx * 0.2, ghost.z + ghost.vz * 0.2, ghost.y + 0.3, t + 1.2).p)
    score -= 14;
  for (let k = 0; k < 10; k++) {
    const b = (k / 10) * Math.PI * 2,
      d = k & 1 ? 2.6 : 5;
    const g = ground(w, ghost.x + Math.sin(b) * d, ghost.z + Math.cos(b) * d, r.y + 0.5, t + 1, 0);
    if (g.p && g.y > r.y - 0.6) score += whole(w, g.p) ? 1 : w.broken[g.p.id] === Infinity ? 0.4 : 0;
  }
  return score;
}
/** Which way to roll on the crumbling crackers: towards whole ones, away from holes, now and then at someone. */
export function botDrop(b, r, w, t, dt, others) {
  const out = b.inp;
  out.jump = false;
  out.dash = false;
  if (r.st !== 'roll') {
    out.x = out.z = 0;
    return out;
  }
  b.t -= dt;
  const maxv = (r.maxv = MAXV * b.speed * 0.86);
  if (b.t <= 0 && r.on) {
    b.t = b.l.every * (0.8 + b.rnd() * 0.6) + 0.05;
    const slip = b.rnd() < b.l.slip;
    let top = -1e9;
    const from = b.aim === null ? r.yaw : b.aim;
    for (let i = 0; i < WAYS; i++) {
      // the way it is going first: with an equal score it doesn't dither
      const turn = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / WAYS);
      const s = tryWay(r, w, t, from + turn, maxv) + b.rnd() * (slip ? 9 : 0.8) - Math.abs(turn) * 0.25;
      if (s > top) {
        top = s;
        b.aim = from + turn;
      }
      if (top > 9.5) break;
    }
    // a rat close by: give it a shove, if there is something to roll on behind it
    if (r.dashCd <= 0 && b.rnd() < b.l.dash * 0.2)
      for (const o of others) {
        if (o === r || o.st !== 'roll') continue;
        const dx = o.x - r.x,
          dz = o.z - r.z,
          d = Math.hypot(dx, dz);
        if (d > 3.4 || d < 0.6 || Math.abs(o.y - r.y) > 1) continue;
        const g = ground(w, r.x + (dx / d) * 2.4, r.z + (dz / d) * 2.4, r.y + 0.3, t + 0.2, 0);
        if (g.p && g.y > r.y - 0.6) {
          b.aim = Math.atan2(dx, dz);
          out.dash = true;
        }
        break;
      }
  }
  const a = b.aim === null ? r.yaw : b.aim;
  out.x = Math.sin(a);
  out.z = Math.cos(a);
  if (b.dozing <= 0 && edge(r, w, t)) out.jump = true;
  return out;
}
