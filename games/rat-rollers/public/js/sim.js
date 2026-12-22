// The rat on its wheel: rolling, steering, jumping, bumping, falling. One small step at a time, no three.js, so
// the same code runs for you, for the bots (which also use it to think ahead) and in the tests.
import {
  pose,
  pawReach,
  malletAngle,
  pinAngle,
  orangeRun,
  jetHeight,
  gustForce,
  clamp,
  lerp,
  wrap,
  TAU,
} from './course.js';

export const R = 0.55; // wheel radius
export const TOP = 1.95; // height of the rat's ears above the deck
export const MAXV = 7.8;
export const G = 22;
export const JUMP = 8.7;
export const DASH_CD = 2.4;
export const STEP = 1 / 60;
export const CRUMBLE = 0.6; // seconds from first touch until a cracker drops
export const CRUMBLE_DROP = 0.85; // a bit longer in Cracker Drop
export const REGROW = 5; // and until a new one is there (races only)
const ACC = 11,
  BRAKE = 18,
  COAST = 2.6,
  GRIP = 7.5,
  STEPUP = 0.3;
export const FALL_T = 0.75,
  SPAWN_T = 0.9,
  TUMBLE_T = 1.25;
// Balance. The wheel leans into turns and stands itself up again, up to a point: past TIP it is going over unless
// you steer the other way in time, and past FLAT it is down and the rat has to climb back on.
export const TIP = 0.72,
  FLAT = 1.02;

/** What everyone in a round shares: the course and which crackers have been rolled on (time of the first touch). */
export function makeWorld(course) {
  const n = course.pieces.length;
  return {
    course,
    broken: new Float64Array(n).fill(Infinity), // when each cracker started to give way
    crack: new Float64Array(n).fill(Infinity), // Cracker Drop: the first touch only cracks it, the second breaks it
    sticky: course.mode === 'drop', // broken crackers stay gone, and so do fallen rats
    dry: false, // a bot is only thinking ahead: nothing breaks
  };
}
/** Is this cracker still up? */
export function solid(w, p, t) {
  if (p.k !== 'cracker') return true;
  const dt = t - w.broken[p.id];
  return dt < (w.sticky ? CRUMBLE_DROP : CRUMBLE) || (!w.sticky && dt > REGROW);
}
/** Has nobody rolled on it yet? */
export const whole = (w, p) => w.crack[p.id] === Infinity && w.broken[p.id] === Infinity;
const SLIDE = 1.15, // how fast a sideways slide stops on ice (GRIP: on everything else)
  SANDY = 0.62; // top speed in deep sand
const REST = 1.5; // standing on a cracked cracker this long breaks it too
/** A wheel is on this cracker (fresh: it has just rolled on). Says 1 if that cracked it, 2 if it starts to fall. */
function touch(w, p, t, fresh) {
  if (t < 0) return 0; // nothing gives way while the count is on
  const dt = t - w.broken[p.id];
  if (w.sticky) {
    if (dt >= 0) return 0;
    const since = t - w.crack[p.id];
    if (since < 0) {
      w.crack[p.id] = t;
      return 1;
    }
    if (fresh ? since < 0.35 : since < REST) return 0;
  } else if (dt >= 0 && dt < REGROW) return 0;
  w.broken[p.id] = t;
  return 2;
}
function crack(w, p, t, fresh, ev) {
  if (p.k !== 'cracker' || w.dry) return;
  const n = touch(w, p, t, fresh);
  if (n && ev) ev.push({ e: 'crack', p: p.id, n });
}

export function makeRat(course, at) {
  const r = {
    x: at.x,
    y: at.y,
    z: at.z,
    vx: 0, // speed over the deck (a moving deck's own speed comes on top)
    vy: 0,
    vz: 0,
    yaw: at.yaw,
    st: 'roll', // roll | tumble | fall | spawn | out
    tT: 0,
    on: null, // the piece under the wheel
    coyote: 0,
    jbuf: 0,
    jumping: false,
    dash: 0,
    dashCd: 0,
    boost: 0,
    inv: 0,
    roll: 0, // how far the wheel has turned, radians
    turn: 0, // steering right now, for the lean
    acc: 0, // speeding up or slowing down, for the lean
    tilt: 0, // leaning over, radians: + is to the left
    tv: 0, // and how fast it is tipping
    side: 1, // which side it fell on
    real: false, // real balance: the wheel hardly helps you
    sway: Math.random() * 9,
    pi: 0,
    s: 0,
    off: 0,
    cp: 0,
    falls: 0,
    knocks: 0,
    done: false,
    time: 0,
    slope: 0,
    maxv: MAXV,
    got: null, // Set of cheese ids (players only)
    air: 0,
  };
  const l = course.locate(r.x, r.y, r.z, -1);
  r.pi = l.i;
  r.s = l.s;
  return r;
}
/** Copies the moving parts of a rat (bots think on a copy). */
export function copyRat(a, b) {
  b.x = a.x;
  b.y = a.y;
  b.z = a.z;
  b.vx = a.vx;
  b.vy = a.vy;
  b.vz = a.vz;
  b.yaw = a.yaw;
  b.st = a.st;
  b.tT = a.tT;
  b.on = a.on;
  b.coyote = a.coyote;
  b.jbuf = a.jbuf;
  b.jumping = a.jumping;
  b.dash = a.dash;
  b.dashCd = a.dashCd;
  b.boost = a.boost;
  b.inv = a.inv;
  b.roll = a.roll;
  b.turn = a.turn;
  b.acc = a.acc;
  b.tilt = a.tilt;
  b.tv = a.tv;
  b.side = a.side;
  b.real = a.real;
  b.sway = a.sway;
  b.pi = a.pi;
  b.s = a.s;
  b.off = a.off;
  b.cp = a.cp;
  b.falls = a.falls;
  b.knocks = a.knocks;
  b.done = a.done;
  b.time = a.time;
  b.slope = a.slope;
  b.maxv = a.maxv;
  b.air = a.air;
  b.got = null;
  return b;
}

const O = { x: 0, y: 0, z: 0 },
  O2 = { x: 0, y: 0, z: 0 },
  LOC = {};
const hit = { p: null, y: 0, lx: 0, lz: 0, slope: 0 };
/** The deck under (x, z) whose top is highest but not above maxY. Fills `hit`; hit.p is null over a gap. */
export function ground(w, x, z, maxY, t, tol = 0.14) {
  hit.p = null;
  hit.y = -Infinity;
  for (const p of w.course.near(x, z)) {
    pose(p, t, O);
    const dx = x - O.x,
      dz = z - O.z;
    let lx, lz;
    if (p.k === 'disc') {
      if (dx * dx + dz * dz > (p.r + tol) * (p.r + tol)) continue;
      lx = dx;
      lz = dz;
    } else {
      lx = dx * p.cos - dz * p.sin;
      lz = dx * p.sin + dz * p.cos;
      if (lx > p.hw + tol || lx < -p.hw - tol || lz > p.hd + tol || lz < -p.hd - tol) continue;
    }
    const y = O.y + p.slope * lz;
    if (y > maxY || y <= hit.y || !solid(w, p, t)) continue;
    hit.p = p;
    hit.y = y;
    hit.lx = lx;
    hit.lz = lz;
    hit.slope = p.slope;
  }
  return hit;
}

function toCheckpoint(r, c) {
  const p = c.cps[r.cp],
    h = p.home || p,
    yaw = p.out ?? p.yaw; // facing the way on
  r.st = 'spawn';
  r.tT = SPAWN_T;
  r.x = h.x + Math.cos(yaw) * (r.lane || 0);
  r.y = h.y;
  r.z = h.z - Math.sin(yaw) * (r.lane || 0);
  r.vx = r.vy = r.vz = 0;
  r.yaw = yaw;
  r.on = null;
  r.dash = r.boost = r.turn = r.acc = r.slope = r.tilt = r.tv = 0;
  r.inv = SPAWN_T + 1.2;
  r.pi = p.pi;
  r.s = p.s;
}
/** Sends the rat back to its last checkpoint right now. */
export const respawn = (r, c, ev) => {
  toCheckpoint(r, c);
  ev && ev.push({ e: 'spawn' });
};

function knock(r, vx, vy, vz, by, ev) {
  if (r.inv > 0 || r.st !== 'roll') return;
  r.st = 'tumble';
  r.tT = TUMBLE_T;
  r.vx = vx;
  r.vy = vy;
  r.vz = vz;
  r.on = null;
  r.dash = r.boost = 0;
  r.jumping = false;
  r.inv = TUMBLE_T + 1.1;
  r.knocks++;
  const side = vx * Math.cos(r.yaw) - vz * Math.sin(r.yaw);
  r.side = Math.abs(side) > 0.5 ? Math.sign(side) : Math.sign(r.tilt) || 1;
  ev && ev.push({ e: 'knock', by });
}

/**
 * Keeps the wheel upright, or doesn't. It leans into a turn, and a turn that is too sharp for the speed (slip: the
 * wheel sliding sideways) pulls it in further. left: how hard the player steers to the wheel's left (-1..1).
 */
function balance(r, dt, t, left, slip, lean, ev) {
  const v = Math.hypot(r.vx, r.vz);
  const S = r.real ? lerp(6, 20, clamp(v / 5, 0, 1)) : 62;
  const k = r.tilt / TIP;
  let a = S * (lean - r.tilt) * (1 - k * k) - slip * (r.real ? 3.4 : 1.2);
  // past the tipping point it falls faster and faster, but steering the other way can still save it
  if (Math.abs(r.tilt) > TIP) a += Math.sign(r.tilt) * 9;
  if (left * r.tilt < 0) a += left * (r.real ? 13 : 24);
  if (r.real && v < 3) a += Math.sin(t * 1.7 + r.sway) * Math.sin(t * 0.73 + r.sway * 2) * 5 * (1 - v / 3);
  r.tv += a * dt;
  r.tv *= Math.exp(-(r.real ? 3.2 : 7.5) * dt);
  r.tilt += r.tv * dt;
  if (Math.abs(r.tilt) > FLAT) {
    r.st = 'tumble';
    r.tT = TUMBLE_T;
    r.side = Math.sign(r.tilt);
    r.dash = r.boost = 0;
    r.jumping = false;
    r.inv = Math.max(r.inv, TUMBLE_T + 0.6);
    r.knocks++;
    ev && ev.push({ e: 'tip' });
  }
}

/** Everything that can hit, push or launch the rat. */
function hazards(r, w, t, dt, ev) {
  const list = w.course.hazNear(r.x, r.z);
  for (const h of list) {
    const dx = r.x - h.x,
      dz = r.z - h.z;
    const lx = dx * h.cos - dz * h.sin,
      lz = dx * h.sin + dz * h.cos,
      ly = r.y - h.y;
    if (h.k === 'mallet') {
      if (r.inv > 0 || Math.abs(lz) > 1.15) continue;
      const a = malletAngle(h, t);
      const hx = Math.sin(a) * h.L,
        hy = h.H - Math.cos(a) * h.L;
      const cy = clamp(hy, ly + 0.5, ly + 1.5);
      if (Math.abs(lx - hx) > 1.05 || Math.abs(cy - hy) > 0.75) continue;
      const dir = Math.cos(TAU * (t / h.per + h.ph)) >= 0 ? 1 : -1;
      knock(r, h.cos * dir * 9.5, 5, -h.sin * dir * 9.5, 'mallet', ev);
    } else if (h.k === 'pin') {
      if (ly > 1.2 || ly < -1) continue;
      const d = Math.hypot(dx, dz);
      if (d < 0.75 && d > 1e-4) {
        // the post in the middle is solid
        r.x = h.x + (dx / d) * 0.75;
        r.z = h.z + (dz / d) * 0.75;
      }
      if (r.inv > 0 || ly > 0.62) continue;
      const a = pinAngle(h, t);
      const ax = Math.sin(a),
        az = Math.cos(a);
      const along = dx * ax + dz * az,
        across = dx * az - dz * ax;
      if (Math.abs(along) > h.arm + 0.3 || Math.abs(across) > 0.48) continue;
      const way = Math.sign(along) * h.dir || 1;
      const v = Math.min(9, 3.5 + (Math.abs(along) * TAU) / h.per);
      knock(r, az * way * v, 4.6, -ax * way * v, 'pin', ev);
    } else if (h.k === 'trap') {
      if (r.inv > 0 || ly > 0.22 || ly < -0.3 || Math.abs(lx) > 0.72 || Math.abs(lz) > 1) continue;
      knock(r, -h.sin * 5.5, 8.5, -h.cos * 5.5, 'trap', ev);
      ev && ev.push({ e: 'snap', h: h.id });
    } else if (h.k === 'paw') {
      if (r.inv > 0 || ly > 1.25 || ly < -1 || Math.abs(lz) > 1.08) continue;
      const e = pawReach(h, t);
      if (e < 0.05) continue;
      // side 1 comes from the right, which is -x
      const tip = h.hw + 0.9 - e * (h.reach + 0.9);
      if (-lx * h.side < tip - 0.75) continue;
      if (e < 0.2) continue; // only peeking
      knock(r, h.cos * h.side * 9, 4.8, -h.sin * h.side * 9, 'paw', ev);
    } else if (h.k === 'orange') {
      if (r.inv > 0) continue;
      const d = orangeRun(h, t) * h.run;
      if (d > h.len + 1.5) continue;
      const oy = -h.slope * Math.min(d, h.len) + h.r - Math.max(0, d - h.len) * 1.2;
      const cy = clamp(oy, ly + 0.5, ly + 1.4);
      const ez = lz + d;
      if (lx * lx + ez * ez + (cy - oy) * (cy - oy) > (h.r + 0.42) * (h.r + 0.42)) continue;
      knock(
        r,
        -h.sin * 7 + h.cos * Math.sign(lx || 1) * 2.5,
        5,
        -h.cos * 7 - h.sin * Math.sign(lx || 1) * 2.5,
        'orange',
        ev,
      );
    } else if (h.k === 'jet') {
      if (r.inv > 0 || ly < -1 || ly > 3.4 || lx * lx + lz * lz > 0.98) continue;
      if (jetHeight(h, t) < 0.35) continue;
      knock(r, -h.sin * 4.5, 10.5, -h.cos * 4.5, 'jet', ev);
    } else if (h.k === 'gust') {
      if (ly < -1.5 || ly > 5 || Math.abs(lx) > h.hw || Math.abs(lz) > h.hd || r.st === 'spawn') continue;
      const f = gustForce(h, t) * h.force * (r.on ? 1 : 0.55) * (r.on && r.on.surf === 'ice' ? 0.4 : 1) * dt;
      r.vx -= h.cos * h.dir * f;
      r.vz += h.sin * h.dir * f;
    } else if (h.k === 'boost') {
      if (ly > 0.6 || ly < -0.9 || Math.abs(lx) > 1.1 || Math.abs(lz) > 1.3 || r.st !== 'roll') continue;
      if (r.boost < 0.8) {
        ev && ev.push({ e: 'boost' });
        const v = Math.max(13.5, r.vx * h.sin + r.vz * h.cos);
        r.vx = h.sin * v;
        r.vz = h.cos * v;
        r.yaw = h.yaw;
      }
      r.boost = 1;
    } else if (h.k === 'sponge') {
      if (ly > 0.5 || ly < -0.5 || r.vy > 1 || Math.abs(lx) > 1.05 || Math.abs(lz) > 1.05) continue;
      r.y = h.y + 0.45;
      r.vy = h.power;
      r.on = null;
      r.coyote = 0;
      r.jumping = false;
      ev && ev.push({ e: 'sponge', h: h.id });
    }
  }
}

/**
 * One step of one rat. inp: { x, z: which way to go in the world (length 0..1), jump, hold, dash }.
 * ev collects what happened (jump, land, knock, cheese...) for sounds and effects; leave it out when thinking ahead.
 */
export function stepRat(r, inp, w, t, dt, ev) {
  const c = w.course;
  if (r.st === 'out') return;
  if (r.inv > 0) r.inv -= dt;
  if (r.dashCd > 0) r.dashCd -= dt;
  if (r.st === 'spawn') {
    r.tT -= dt;
    // a checkpoint is never on a moving deck, so the rat just waits above it
    if (r.tT <= 0) {
      r.st = 'roll';
      r.on = null;
      r.vy = 0;
    }
    return;
  }
  if (r.st === 'fall') {
    r.vy = Math.max(-30, r.vy - G * dt);
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.z += r.vz * dt;
    r.tT -= dt;
    if (r.tT <= 0) {
      if (w.sticky) {
        r.st = 'out';
        return;
      }
      respawn(r, c, ev);
    }
    return;
  }

  const control = r.st === 'roll' && (!r.done || w.sticky || inp.home);
  let mx = control ? inp.x : 0,
    mz = control ? inp.z : 0;
  let m = Math.hypot(mx, mz);
  if (m > 1) {
    mx /= m;
    mz /= m;
    m = 1;
  }

  // ---- carried by a moving or spinning deck
  const on = r.on;
  let px = 0,
    py = 0,
    pz = 0;
  if (on) {
    if (on.mv) {
      pose(on, t, O);
      pose(on, t - dt, O2);
      px = O.x - O2.x;
      py = O.y - O2.y;
      pz = O.z - O2.z;
    }
    if (on.spin) {
      const a = on.spin * dt,
        ex = r.x - on.x,
        ez = r.z - on.z;
      px += ez * a;
      pz -= ex * a;
      r.yaw += a;
    }
    r.x += px;
    r.y += py;
    r.z += pz;
  }

  // ---- steering and rolling
  if (r.st === 'tumble') {
    r.tT -= dt;
    if (on) {
      const k = Math.exp(-3.4 * dt);
      r.vx *= k;
      r.vz *= k;
    }
    r.turn *= 1 - Math.min(1, dt * 6);
    r.acc *= 1 - Math.min(1, dt * 6);
    if (r.tT <= 0 && on) {
      r.st = 'roll';
      r.tilt = r.tv = 0;
      ev && ev.push({ e: 'up' });
    }
  } else if (on) {
    let sin = Math.sin(r.yaw),
      cos = Math.cos(r.yaw);
    let f = r.vx * sin + r.vz * cos;
    const f0 = f;
    let turn = 0,
      goal = 0;
    if (r.boost > 0) r.boost -= dt;
    if (r.dash > 0) r.dash -= dt;
    const slow = on.surf === 'sand' ? SANDY : 1;
    const top = r.dash > 0 ? 14.5 * Math.sqrt(slow) : r.boost > 0 ? 13.5 : r.maxv * slow;
    if (m > 0.06) {
      const d = wrap(Math.atan2(mx, mz) - r.yaw);
      const rate = lerp(10.5, 4.2, clamp(Math.abs(f) / MAXV, 0, 1));
      turn = clamp(d, -rate * dt, rate * dt);
      r.yaw = wrap(r.yaw + turn);
      goal = top * m * Math.max(0, Math.cos(d * 0.9));
      if (Math.abs(d) > 1.9) goal = 0; // wanting to go back: stop and turn round first
      sin = Math.sin(r.yaw);
      cos = Math.cos(r.yaw);
    } else if (r.dash > 0) goal = top;
    f = r.vx * sin + r.vz * cos;
    let l = r.vx * cos - r.vz * sin; // sliding sideways
    const slope = r.slope * (on.sin * sin + on.cos * cos); // uphill is positive
    if (goal > f) f = Math.min(goal, f + (r.dash > 0 || r.boost > 0 ? 40 : ACC) * dt);
    else f = Math.max(goal, f - (m > 0.06 ? (f > r.maxv ? 13 : BRAKE) : COAST + Math.abs(f) * 0.9) * dt);
    if (Math.abs(f) > 0.05 || Math.abs(slope) > 0.02) f -= slope * G * 0.22 * dt;
    l *= Math.exp(-(on.surf === 'ice' ? SLIDE : GRIP) * dt);
    r.vx = sin * f + cos * l;
    r.vz = cos * f - sin * l;
    r.turn = lerp(r.turn, turn / dt / 4, Math.min(1, dt * 10));
    r.acc = lerp(r.acc, clamp((f - f0) / dt / 14, -1, 1), Math.min(1, dt * 8));
    r.roll += (f * dt) / R;
    balance(r, dt, t, mx * cos - mz * sin, l, clamp(((turn / dt) * f) / G, -0.5, 0.5), ev);
  } else {
    // in the air: a little steering, and the wheel keeps spinning
    if (r.boost > 0) r.boost -= dt * 0.6;
    if (r.dash > 0) r.dash -= dt;
    const f = Math.hypot(r.vx, r.vz);
    if (m > 0.06) {
      const lim = Math.max(f, r.maxv * 0.9);
      r.vx += mx * 13 * dt;
      r.vz += mz * 13 * dt;
      const n = Math.hypot(r.vx, r.vz);
      if (n > lim) {
        r.vx *= lim / n;
        r.vz *= lim / n;
      }
      const d = wrap(Math.atan2(mx, mz) - r.yaw);
      r.yaw = wrap(r.yaw + clamp(d, -4.5 * dt, 4.5 * dt));
    }
    r.turn = lerp(r.turn, 0, Math.min(1, dt * 5));
    r.acc = lerp(r.acc, 0, Math.min(1, dt * 5));
    r.roll += (f * dt) / R;
    r.tv *= Math.exp(-2 * dt);
    r.tilt = clamp(r.tilt + r.tv * dt - r.tilt * (r.real ? 0.6 : 3) * dt, -0.95, 0.95);
  }

  // ---- jump and dash
  if (r.st === 'roll') {
    r.jbuf = inp.jump && control ? 0.13 : r.jbuf - dt;
    r.coyote = r.on ? 0.1 : r.coyote - dt;
    if (r.jbuf > 0 && r.coyote > 0) {
      r.vy = JUMP + (r.on ? Math.max(0, py / dt) * 0.8 : 0);
      if (r.on) {
        r.vx += px / dt;
        r.vz += pz / dt;
      }
      r.on = null;
      r.jbuf = r.coyote = 0;
      r.jumping = true;
      ev && ev.push({ e: 'jump' });
    }
    if (inp.dash && control && r.dashCd <= 0) {
      const d = m > 0.3 ? Math.atan2(mx, mz) : r.yaw;
      if (Math.abs(wrap(d - r.yaw)) < 1.2) r.yaw = d;
      const v = Math.max(r.on ? 14.5 : 11.5, Math.hypot(r.vx, r.vz));
      r.vx = Math.sin(r.yaw) * v;
      r.vz = Math.cos(r.yaw) * v;
      r.dash = 0.3;
      r.dashCd = DASH_CD;
      ev && ev.push({ e: 'dash' });
    }
  }

  // ---- move
  const y0 = r.y;
  r.x += r.vx * dt;
  r.z += r.vz * dt;
  if (r.on) {
    const g = ground(w, r.x, r.z, r.y + STEPUP + Math.abs(r.slope) * 0.4, t);
    if (g.p && g.y > r.y - STEPUP - Math.abs(r.slope) * 0.4) {
      r.vy = (g.y - r.y) / dt; // the deck's own climb: a ramp's end throws you into the air
      r.y = g.y;
      if (g.p !== r.on) {
        r.vx += r.on.mv ? px / dt : 0;
        r.vz += r.on.mv ? pz / dt : 0;
        r.on = g.p;
        crack(w, g.p, t, true, ev);
      } else if (w.sticky) crack(w, g.p, t, false, ev);
      r.slope = g.slope;
      r.air = 0;
    } else {
      // rolled off an edge
      const climb = r.slope * (r.vx * r.on.sin + r.vz * r.on.cos);
      r.vy = clamp(climb, 0, 7) + (r.on.mv ? clamp(py / dt, -2, 3) : 0);
      r.vx += px / dt;
      r.vz += pz / dt;
      r.on = null;
      r.jumping = false;
    }
  }
  if (!r.on) {
    // let go of jump early for a smaller hop
    const g = r.jumping && !inp.hold && r.vy > 3 ? G * 2 : G;
    r.vy = Math.max(-26, r.vy - g * dt);
    r.y += r.vy * dt;
    r.air += dt;
    r.slope = 0;
    if (r.vy <= 0 || r.st === 'tumble') {
      const h = ground(w, r.x, r.z, y0 + 0.32, t);
      if (h.p && r.y <= h.y && r.vy <= (h.p.mv ? 4 : 0.01)) {
        const hard = -r.vy;
        r.y = h.y;
        r.on = h.p;
        r.slope = h.slope;
        r.vy = 0;
        if (h.p.mv) {
          pose(h.p, t, O);
          pose(h.p, t - dt, O2);
          r.vx -= (O.x - O2.x) / dt;
          r.vz -= (O.z - O2.z) / dt;
        }
        crack(w, h.p, t, true, ev);
        // coming down sideways or hard makes the wheel wobble
        if (r.st === 'roll' && r.air > 0.12) {
          const slip = r.vx * Math.cos(r.yaw) - r.vz * Math.sin(r.yaw);
          r.tv += slip * (r.real ? 0.42 : 0.2) + r.tilt * (r.real ? hard * 0.12 : 0);
        }
        ev && r.air > 0.12 && ev.push({ e: 'land', v: hard });
        if (r.air > 0.3) r.boost = 0; // a boost is for the jump: the landing takes the extra speed off
        r.air = 0;
        r.jumping = false;
      }
    }
  }
  edges(r, w, t, ev);
  hazards(r, w, t, dt, ev);

  // ---- how far along, checkpoints, cheese, the finish
  const l = c.locate(r.x, r.y, r.z, r.pi, LOC);
  r.pi = l.i;
  r.s = l.s;
  r.off = l.off;
  if (!w.sticky) {
    if (r.on && r.cp + 1 < c.cps.length && r.s >= c.cps[r.cp + 1].s) {
      r.cp++;
      ev && ev.push({ e: 'cp', i: r.cp });
    }
    if (!r.done && c.end && r.s >= c.end.s && r.y > c.end.y - 0.5) {
      r.done = true;
      r.time = t;
      ev && ev.push({ e: 'finish' });
    }
  }
  if (r.got && r.st !== 'fall')
    for (const b of c.cheese) {
      const dx = b.x - r.x,
        dz = b.z - r.z,
        dy = b.y - r.y - 0.9;
      if (dx * dx + dz * dz < 1.1 && dy * dy < 1.6 && !r.got.has(b.id)) {
        r.got.add(b.id);
        ev && ev.push({ e: 'cheese', i: b.id });
      }
    }

  // ---- into the clouds
  const floor = w.sticky ? c.low : Math.min(c.path[r.pi].y, c.path[Math.min(r.pi + 1, c.path.length - 1)].y);
  if (r.y < floor - 5) {
    r.st = 'fall';
    r.tT = FALL_T;
    r.on = null;
    r.falls++;
    ev && ev.push({ e: 'fall' });
  }
}

/** Rope rails stop the wheel at the edge, and the side of a deck stops a jump that fell short. */
function edges(r, w, t, ev) {
  for (const p of w.course.near(r.x, r.z)) {
    if (p.k === 'cracker') continue;
    pose(p, t, O);
    const dx = r.x - O.x,
      dz = r.z - O.z;
    const lx = dx * p.cos - dz * p.sin,
      lz = dx * p.sin + dz * p.cos;
    const top = O.y + p.slope * clamp(lz, -p.hd, p.hd);
    const ly = r.y - top;
    if (p.rails && ly > -0.25 && ly < 0.75) {
      const ix = p.hw - 0.42,
        iz = p.hd - 0.42;
      if (Math.abs(lx) < p.hw + 0.3 && Math.abs(lz) < p.hd + 0.3) {
        let nx = 0,
          nz = 0,
          push = 0;
        if (p.rails & 1 && lx > ix) ((nx = -1), (push = lx - ix));
        else if (p.rails & 2 && lx < -ix) ((nx = 1), (push = -ix - lx));
        if (push) slide(r, nx * p.cos, -nx * p.sin, push, ev);
        push = 0;
        if (p.rails & 4 && lz < -iz) ((nz = 1), (push = -iz - lz));
        else if (p.rails & 8 && lz > iz) ((nz = -1), (push = lz - iz));
        if (push) slide(r, nz * p.sin, nz * p.cos, push, ev);
      }
    }
    if (r.on === p || ly > -0.34 || ly < -p.th - TOP) continue;
    // beside or under the deck
    if (p.k === 'disc') {
      const d = Math.hypot(dx, dz);
      if (d < p.r + 0.3 && d > p.r - 1.2) slide(r, dx / d, dz / d, p.r + 0.3 - d, null);
      continue;
    }
    const ox = p.hw + 0.3 - Math.abs(lx),
      oz = p.hd + 0.3 - Math.abs(lz);
    if (ox <= 0 || oz <= 0 || Math.min(ox, oz) > 1.2) continue;
    if (ox < oz) slide(r, Math.sign(lx) * p.cos, -Math.sign(lx) * p.sin, ox, null);
    else slide(r, Math.sign(lz) * p.sin, Math.sign(lz) * p.cos, oz, null);
  }
}
function slide(r, nx, nz, push, ev) {
  r.x += nx * push;
  r.z += nz * push;
  const v = r.vx * nx + r.vz * nz;
  if (v < 0) {
    r.vx -= nx * v * 1.25;
    r.vz -= nz * v * 1.25;
    if (ev && v < -4) ev.push({ e: 'rail', v: -v });
  }
}

/**
 * Two wheels touching: pushes them apart and trades speed. Used for the rats this device moves; `bIsRemote` means b
 * is someone else's rat, so only a is changed and the shove for b is returned to be sent to them.
 */
export function bump(a, b, bIsRemote, ev) {
  if (
    a.st === 'out' ||
    b.st === 'out' ||
    a.st === 'fall' ||
    b.st === 'fall' ||
    a.st === 'spawn' ||
    b.st === 'spawn'
  )
    return null;
  const dx = b.x - a.x,
    dz = b.z - a.z,
    dy = b.y - a.y;
  const d2 = dx * dx + dz * dz;
  if (d2 > 0.92 * 0.92 || Math.abs(dy) > 1.7) return null;
  const d = Math.sqrt(d2) || 0.01,
    nx = dx / d || 1,
    nz = dz / d;
  const over = 0.92 - d;
  if (bIsRemote) {
    a.x -= nx * over * 0.6;
    a.z -= nz * over * 0.6;
  } else {
    a.x -= nx * over * 0.5;
    a.z -= nz * over * 0.5;
    b.x += nx * over * 0.5;
    b.z += nz * over * 0.5;
  }
  const va = a.vx * nx + a.vz * nz, // towards b
    vb = b.vx * nx + b.vz * nz;
  const rel = va - vb;
  if (rel <= 0.4) return null;
  const hard = a.dash > 0 || b.dash > 0;
  const e = hard ? 1.5 : 1.15;
  const j = rel * 0.5 * e;
  // whoever dashes keeps most of their speed
  const ka = a.dash > 0 ? 0.55 : 1,
    kb = b.dash > 0 ? 0.55 : 1;
  a.vx -= nx * j * ka;
  a.vz -= nz * j * ka;
  const push = { x: nx * j * kb, z: nz * j * kb, v: rel };
  if (!bIsRemote) shove(b, push);
  ev && rel > 1.5 && ev.push({ e: 'bump', v: rel });
  return push;
}
export function shove(r, p) {
  r.vx += p.x;
  r.vz += p.z;
  // being hit from the side can tip you right over
  if (r.st === 'roll') r.tv += (p.x * Math.cos(r.yaw) - p.z * Math.sin(r.yaw)) * (r.real ? 0.55 : 0.62);
}
