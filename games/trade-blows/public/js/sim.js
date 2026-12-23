// How a fighter moves, jumps, dodges, swings and flies. Plain numbers in fixed steps of 1/60 s; no graphics. The same for
// you, the bots and the tests.
import { FIGHTERS, SHOTS } from './rules.js';
import { ledgeAt } from './stages.js';

const { min, max, abs, sign, hypot, cos, sin, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const STEP = 1 / 60;
export const BODY = { w: 0.36, h: 1.7 };
export const PACE = { run: 8.3, air: 8, grip: 78, slide: 42, drift: 36, fall: 39, jump: 14.2, hop: 13, max: 16.5, fast: 26, wall: 3.2, dash: 16.5, dashT: 0.27, safeT: 0.22, rest: 0.95 }; // prettier-ignore

/** who: which fighter. x, y: the soles of the feet. */
export function body(who, x = 0, y = 0, face = 1) {
  return {
    who, F: FIGHTERS[who], x, y, vx: 0, vy: 0, face, ground: false, ledge: null, wall: 0, jumps: 2, ups: 1, grabs: 3, drop: 0, air: 0, coyote: 0,
    move: null, stun: 0, stop: 0, dash: 0, dashX: 0, dashY: 0, rest: 0, safe: 0, fast: false, buf: {}, tumble: false, chain: 0, chainT: 0, stamp: false, land: 0, run: 0, floor: 0,
  }; // prettier-ignore
}
const L = { x: 0, y: 0 };
const Q = { x: 0, y: 0 };
const BUFFER = 0.13; // a button pressed a moment too early still counts

/**
 * One step. i: { x, y (-1..1), jump, light, heavy, dodge: pressed just now; held: the big attack is held }
 * t: the match clock in seconds. on: { swing(key, move), shot(kind, k), dash(), jump(n), land(v), charge(k) }
 */
export function move(b, i, S, t, dt, on = {}) {
  const F = b.F;
  const B = b.buf;
  for (const k of ['jump', 'light', 'heavy', 'dodge']) B[k] = i[k] ? BUFFER : max(0, (B[k] || 0) - dt);
  if (b.stop > 0) {
    // both hang in the air for a blink when a blow lands
    b.stop -= dt;
    return;
  }
  b.rest = max(0, b.rest - dt);
  b.safe = max(0, b.safe - dt);
  b.drop = max(0, b.drop - dt);
  b.chainT = max(0, b.chainT - dt);
  b.land = max(0, b.land - dt);
  const x = clamp(i.x || 0, -1, 1);
  const y = clamp(i.y || 0, -1, 1);
  const free = b.stun <= 0 && !b.move && b.dash <= 0;

  if (b.stun > 0) {
    b.stun -= dt;
    if (b.stun <= 0) b.tumble = false;
  }
  /* leave the ground, dodge, swing: whatever was asked for and is allowed */
  if (free || (b.move && canCancel(b))) {
    if (B.dodge > 0 && b.rest <= 0 && b.stun <= 0) dodge(b, x, y, on);
    else if (B.jump > 0 && b.stun <= 0) jump(b, x, on);
  }
  if (b.stun <= 0 && b.dash <= 0 && (!b.move || (b.move.key[0] === 'j' && b.move.t > lenOf(b.move) - 0.1)))
    attack(b, x, y, i, on);
  if (b.ground && y < -0.6 && b.ledge && !b.move && b.stun <= 0 && !b.held) {
    b.drop = 0.2;
    b.ground = false;
    b.ledge = null;
    b.y -= 0.05;
  }
  b.held = y < -0.6;

  /* what drives the body */
  let g = PACE.fall;
  if (b.dash > 0) {
    b.dash -= dt;
    b.vx = b.dashX;
    b.vy = b.dashY;
    g = 0;
    if (b.dash <= 0) {
      b.vx *= 0.42;
      b.vy *= 0.35;
    }
  } else if (b.stun > 0) {
    b.vx *= 1 - 0.55 * dt;
    g *= 0.66;
    if (b.ground) b.vx *= 1 - 6 * dt;
  } else if (b.move) {
    swing(b, i, x, dt, on);
    if (b.move && b.move.M.dive && b.move.t * 60 > b.move.M.s) g = 0;
    else if (b.move && b.move.key === 'up' && b.move.t * 60 < b.move.M.s) g *= 0.1;
    else if (b.move && b.move.hold > 0) g *= 0.35;
    if (!b.ground && b.move) {
      const to = x * PACE.air * F.run * 0.8;
      if (!b.move.M.dive) b.vx += clamp(to - b.vx, -PACE.drift * 0.6 * dt, PACE.drift * 0.6 * dt);
    } else if (b.move && b.ground) b.vx -= clamp(b.vx, -PACE.slide * dt, PACE.slide * dt);
  } else {
    if (b.ground) {
      const to = x * PACE.run * F.run;
      const k = x ? PACE.grip : PACE.slide;
      b.vx += clamp(to - b.vx, -k * dt, k * dt);
    } else {
      const to = x * PACE.air * F.run;
      const k = x ? PACE.drift : 9;
      if (abs(b.vx) > abs(to) && sign(b.vx) === sign(to)) b.vx += clamp(to - b.vx, -8 * dt, 8 * dt);
      else b.vx += clamp(to - b.vx, -k * dt, k * dt);
    }
    if (abs(x) > 0.25) b.face = x > 0 ? 1 : -1;
    if (!b.ground && y < -0.6 && b.vy < 3) b.fast = true;
    if (b.ground) b.run += abs(b.vx) * dt;
  }
  if (g) {
    b.vy -= g * dt;
    const top = b.stun > 0 ? 40 : b.fast ? PACE.fast : PACE.max;
    if (b.fast && b.vy > -PACE.fast * 0.8) b.vy = -PACE.fast * 0.8;
    b.vy = max(b.vy, -top);
  }
  /* holding on to a wall: slide down slowly, and jump off it */
  const w = b.wall;
  if (w && !b.ground && b.stun <= 0 && !b.move && b.dash <= 0 && sign(x) === w && b.vy < 0) {
    b.vy = max(b.vy, -PACE.wall);
    b.fast = false;
    b.face = -w;
  }
  travel(b, S, t, dt, on);
}
/** A jab can be left for a jump or a dodge once it has landed; nothing else can. */
const canCancel = (b) => b.move.hit && b.move.key[0] === 'j' && b.move.t * 60 > b.move.M.s + b.move.M.a;
export const lenOf = (m) => (m.M.s + m.M.a + m.M.r) / 60 + (m.charge || 0) * 0;

function dodge(b, x, y, on) {
  b.buf.dodge = 0;
  b.move = null;
  const l = hypot(x, y);
  const s = l > 0.35 ? PACE.dash : 0;
  b.dashX = s ? (x / l) * s : 0;
  b.dashY = s ? (y / l) * s * 0.86 : 0;
  if (b.ground && b.dashY < 0) b.dashY = 0;
  if (b.dashY > 0) b.ground = false;
  b.dash = PACE.dashT;
  b.safe = max(b.safe, PACE.safeT);
  b.rest = PACE.rest;
  b.fast = false;
  if (x) b.face = x > 0 ? 1 : -1;
  on.dash?.();
}
function jump(b, x, on) {
  const F = b.F;
  if (b.ground || b.coyote > 0) {
    b.vy = PACE.jump * F.jump;
    b.coyote = 0;
    on.jump?.(0);
  } else if (b.wall && (b.grabs > 0 || b.jumps > 0)) {
    if (b.grabs <= 0) b.jumps--;
    b.vy = PACE.jump * F.jump * 0.95;
    b.vx = -b.wall * 8.6;
    b.face = -b.wall;
    b.wall = 0;
    on.jump?.(1);
  } else if (b.jumps > 0) {
    b.jumps--;
    b.vy = PACE.hop * F.jump;
    if (x && sign(x) !== sign(b.vx)) b.vx = x * 5;
    on.jump?.(2);
  } else return;
  b.buf.jump = 0;
  b.move = null;
  b.ground = false;
  b.ledge = null;
  b.fast = false;
}
/** Which move a press means, from the stick and the ground. */
export function choose(b, x, y, heavy) {
  if (heavy) {
    if (!b.ground) return y < -0.5 ? 'gp' : 'up';
    return y < -0.5 ? 'hd' : abs(x) > 0.35 ? 'hs' : 'hn';
  }
  if (!b.ground) return y < -0.5 ? 'ad' : abs(x) > 0.35 ? 'as' : 'an';
  if (y < -0.5) return 'ld';
  if (abs(x) > 0.35) return 'ls';
  return b.chainT > 0 && b.chain ? 'j' + (b.chain + 1) : 'j1';
}
function attack(b, x, y, i, on) {
  const heavy = b.buf.heavy > 0;
  if (!heavy && !(b.buf.light > 0)) return;
  let key = choose(b, x, y, heavy);
  if (b.move && (heavy || key[0] !== 'j' || key === 'j1')) return;
  if (key === 'up') {
    if (b.ups <= 0) return;
    b.ups--;
  }
  b.buf.heavy = b.buf.light = 0;
  if (abs(x) > 0.25) b.face = x > 0 ? 1 : -1;
  start(b, key, on);
}
export function start(b, key, on = {}) {
  const M = b.F.m[key];
  b.move = { key, M, t: 0, hold: 0, charge: 0, hits: [], hit: false, went: false, stamp: false };
  b.fast = false;
  if (key[0] === 'j') {
    b.chain = key === 'j3' ? 0 : +key[1];
    b.chainT = key === 'j3' ? 0 : lenOf(b.move) + 0.22;
  } else b.chain = 0;
  if (key === 'up') {
    b.vy = max(b.vy, 0);
    b.vx *= 0.4;
  }
  on.swing?.(key, M);
}
function swing(b, i, x, dt, on) {
  const m = b.move;
  const M = m.M;
  const f0 = m.t * 60;
  // held: the tool stays drawn back and gathers force
  if (M.wait && !m.went && f0 >= M.s - 4 && i.held && m.hold < 0.75) {
    m.hold += dt;
    m.charge = min(1, m.hold / 0.7);
    on.charge?.(m.charge);
    return;
  }
  m.t += dt;
  const f = m.t * 60;
  if (!m.went && f >= M.s - 1) {
    m.went = true;
    if (b.stamp && M.wait) {
      b.stamp = false;
      m.stamp = true;
    }
    if (M.go) {
      const k = 1 + 0.25 * m.charge;
      if (M.go[0]) b.vx = b.face * M.go[0] * k + (b.ground ? 0 : x * 2);
      if (M.go[1]) {
        b.vy = M.go[1] * (M.go[1] > 0 ? b.F.jump ** 0.5 : 1);
        b.ground = false;
        b.ledge = null;
      }
    }
    if (M.shot) on.shot?.(M.shot, m.charge, m.stamp);
  }
  if (M.dive && f > M.s && b.ground) {
    // it goes on until it meets the floor, and that is a hit of its own
    if (!m.down) {
      m.down = true;
      m.t = max(m.t, (M.s + M.a - 4) / 60);
      on.slam?.(m);
    }
  }
  if (f >= M.s + M.a + M.r) b.move = null;
}

function travel(b, S, t, dt, on) {
  const was = b.ground;
  const vy0 = b.vy;
  // a ledge that moves takes along whoever stands on it
  if (b.ledge) {
    ledgeAt(b.ledge, t - dt, L);
    ledgeAt(b.ledge, t, Q);
    b.x += Q.x - L.x;
    b.y += Q.y - L.y;
  }
  const n = max(1, Math.ceil((max(abs(b.vx), abs(b.vy)) * dt) / 0.22));
  const wasWall = b.wall;
  b.ground = false;
  b.wall = 0;
  const led = b.ledge;
  b.ledge = null;
  for (let q = 0; q < n; q++) {
    b.x += (b.vx * dt) / n;
    for (const s of S.solid) {
      if (b.y > s[2] - 0.02 || b.y + BODY.h < s[3] || b.x + BODY.w <= s[0] || b.x - BODY.w >= s[1]) continue;
      // a foot caught just under the rim steps up on to it
      if (s[2] - b.y < 0.45 && b.vy <= 0.5) {
        b.y = s[2];
        continue;
      }
      const left = b.x < (s[0] + s[1]) / 2;
      b.x = left ? s[0] - BODY.w : s[1] + BODY.w;
      if (b.stun > 0) b.vx *= -0.55;
      else if (left ? b.vx > 0 : b.vx < 0) b.vx = 0;
      b.wall = left ? 1 : -1;
    }
    const py = b.y;
    b.y += (b.vy * dt) / n;
    for (const s of S.solid) {
      if (b.x + BODY.w <= s[0] || b.x - BODY.w >= s[1]) continue;
      if (py >= s[2] - 0.03 && b.y <= s[2]) {
        touch(b, s[2], null, vy0, on);
      } else if (b.vy > 0 && py + BODY.h <= s[3] + 0.05 && b.y + BODY.h > s[3]) {
        b.y = s[3] - BODY.h;
        b.vy = b.stun > 0 ? -b.vy * 0.5 : 0;
      }
    }
    if (
      b.vy <= 0.5 &&
      b.drop <= 0 &&
      !(b.move && b.move.M.dive && !b.move.down && b.move.t * 60 < b.move.M.s)
    )
      for (const p of S.ledge) {
        ledgeAt(p, t, L);
        ledgeAt(p, t - dt, Q);
        if (abs(b.x - L.x) > p.l + 0.2) continue;
        if ((py >= Q.y - 0.06 || p === led) && b.y <= L.y + 0.001 && b.y > L.y - 0.8)
          touch(b, L.y, p, vy0, on);
      }
  }
  // against a wall without moving into it
  if (!b.wall && !b.ground)
    for (const s of S.solid)
      if (b.y < s[2] - 0.2 && b.y + BODY.h > s[3]) {
        if (abs(b.x + BODY.w - s[0]) < 0.06) b.wall = 1;
        else if (abs(b.x - BODY.w - s[1]) < 0.06) b.wall = -1;
      }
  if (b.ground) {
    b.jumps = 2;
    b.ups = 1;
    b.grabs = 3;
    b.fast = false;
    b.air = 0;
    b.coyote = 0.08;
    if (!was) {
      b.land = 0.12;
      on.land?.(-vy0);
      // an air move ends when the feet are down
      if (b.move && ['an', 'as', 'ad', 'up'].includes(b.move.key) && b.move.t * 60 > b.move.M.s + 2)
        b.move = null;
    }
  } else {
    b.air += dt;
    b.coyote = max(0, b.coyote - dt);
    // a wall gives back a jump, but not for ever
    if (b.wall && b.vy <= 0 && !wasWall && b.grabs > 0) {
      b.grabs--;
      b.jumps = max(b.jumps, 1);
      b.ups = 1;
    }
  }
}
function touch(b, y, p, vy0, on) {
  if (b.stun > 0 && vy0 < -9) {
    // thrown on to the floor: bounce
    b.y = y + 0.01;
    b.vy = -vy0 * 0.5;
    b.vx *= 0.8;
    on.bounce?.(-vy0);
    return;
  }
  b.y = y;
  if (b.vy < 0) b.vy = 0;
  b.ground = true;
  b.ledge = p;
  b.floor = y;
}

/* ---------------- who is hit ---------------- */
/** How close a circle comes to a body (minus: inside it). */
export const reach = (b, x, y, r) => {
  const cy = clamp(y, b.y + 0.35, b.y + BODY.h - 0.32);
  return hypot(x - b.x, y - cy) - r - 0.36;
};
/** Calls hit(target, x, y) for everybody the running move of b touches now, once each. bodies: [{ seat, b, dead }] */
export function strikes(p, bodies, friendly, hit) {
  const { b } = p;
  const m = b.move;
  if (!m || b.stop > 0 || !m.went) return;
  const f = m.t * 60;
  const M = m.M;
  if (f < M.s || f > M.s + M.a) return;
  for (const q of bodies) {
    if (q === p || q.dead || m.hits.includes(q.seat) || friendly(p.seat, q.seat)) continue;
    for (const [ax, ay, r] of M.at) {
      const x = b.x + b.face * ax;
      const y = b.y + ay;
      const grow = 1 + 0.12 * m.charge;
      if (reach(q.b, x, y, r * grow) >= 0) continue;
      m.hits.push(q.seat);
      m.hit = true;
      hit(q, (x + q.b.x) / 2, clamp(y, q.b.y + 0.4, q.b.y + 1.4), M, m);
      break;
    }
  }
}
/** Which way a blow throws: an angle, from the direction it faces and where the other one stands. */
export function away(b, q, M, vx) {
  const a = (M.dir * PI) / 180;
  // spins throw to whichever side the other one is on
  const back = (M.anim === 'spin' || M.anim === 'sweep') && M.at.length > 1 && q.x < b.x !== b.face < 0;
  const s = (vx !== undefined ? sign(vx) || 1 : b.face) * (back ? -1 : 1);
  return Math.atan2(sin(a), cos(a) * s);
}
/** Being thrown: v, a from the match; the stick bends the way a little. */
export function throwBody(b, v, a, stun, stop, i) {
  if (i && (i.x || i.y)) {
    const c = cos(a) * (i.y || 0) - sin(a) * (i.x || 0);
    a += clamp(c, -1, 1) * 0.27;
  }
  if (b.ground && sin(a) < 0) a = -a * 0.8; // into the floor: off it again
  b.vx = cos(a) * v;
  b.vy = sin(a) * v;
  b.stun = stun;
  b.stop = stop;
  b.move = null;
  b.dash = 0;
  b.fast = false;
  b.tumble = v > 13;
  if (b.vy > 1) {
    b.ground = false;
    b.ledge = null;
  }
  b.jumps = max(b.jumps, 1);
  b.ups = 1;
  b.face = cos(a) > 0 ? -1 : 1;
}

/* ---------------- what flies ---------------- */
export class Flying {
  constructor(S, on) {
    this.S = S;
    this.on = on;
    this.list = [];
  }
  /** Lets one go. k: its charge, 0..1. */
  add(kind, seat, x, y, face, k, id, stamp) {
    const K = SHOTS[kind];
    const n = K.many || 1;
    for (let i = 0; i < n; i++)
      this.list.push({ kind, K, seat, x, y, x0: x, y0: y, vx: face * K.v[0] * (1 + 0.3 * k) * (1 - i * 0.2), vy: K.v[1] * (1 + 0.15 * k) + i * 1.8, t: 0, r: K.r * (1 + 0.25 * k) * (stamp ? 1.25 : 1), k, stamp, hops: K.hops || 0, id: id * 4 + i, hits: [] }); // prettier-ignore
  }
  step(dt, t, bodies, friendly) {
    const A = this.list;
    for (let i = A.length - 1; i >= 0; i--) {
      const s = A[i];
      const K = s.K;
      s.t += dt;
      s.vy -= (K.g || 0) * dt;
      const py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      let gone = s.t > K.life;
      let low = null;
      for (const q of this.S.solid) {
        if (s.x < q[0] || s.x > q[1]) continue;
        if (py >= q[2] - 0.1 && s.y - s.r * 0.6 <= q[2]) low = q[2];
        else if (s.y < q[2] - 0.1 && s.y > q[3]) gone = true;
      }
      for (const p of this.S.ledge) {
        ledgeAt(p, t, L);
        if (abs(s.x - L.x) < p.l && py - s.r * 0.6 >= L.y - 0.15 && s.y - s.r * 0.6 <= L.y)
          low = max(low ?? -99, L.y);
      }
      if (low !== null) {
        if (K.floor) {
          s.y = low + s.r * 0.6;
          s.vy = 0;
          s.run = true;
        } else if (s.hops-- > 0) {
          s.y = low + s.r * 0.6;
          s.vy = abs(s.vy) * 0.62;
          this.on.hop?.(s);
        } else gone = true;
      } else if (K.floor && s.run && !K.g) s.vy -= 30 * dt;
      for (const p of bodies) {
        if (gone || p.dead || p.seat === s.seat || friendly(s.seat, p.seat) || s.hits.includes(p.seat))
          continue;
        if (reach(p.b, s.x, s.y, s.r) >= 0) continue;
        s.hits.push(p.seat);
        this.on.hit(s, p);
        gone = true;
      }
      if (gone) {
        this.on.end?.(s);
        A.splice(i, 1);
      }
    }
  }
}
