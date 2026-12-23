// The riding itself: how a board carves, slides, jumps, spins, lands and falls. Plain numbers, no drawing and no
// page, so that tests can ride it too (test/). Always stepped in slices of STEP seconds.
import { clamp, damp, lerp, sm } from './noise.js';

export const STEP = 1 / 120;
const G = 9.81;
const TAU = Math.PI * 2;
/** Turns an angle into -PI..PI. */
export const wrap = (a) => a - TAU * Math.round(a / TAU);

export const GRABS = {
  indy: { name: 'Indy', pts: 180 },
  melon: { name: 'Melon', pts: 190 },
  method: { name: 'Method', pts: 260 },
  tail: { name: 'Tail Grab', pts: 220 },
  nose: { name: 'Nose Grab', pts: 220 },
  stale: { name: 'Stalefish', pts: 280 },
};

/** Trees and rocks sorted into squares, so that a rider only looks at the few that are near. */
export function makeField(M) {
  const C = 10;
  const map = new Map();
  const key = (i, j) => i * 100003 + j;
  const add = (o, r) => {
    for (let i = Math.floor((o.x - r) / C); i <= Math.floor((o.x + r) / C); i++)
      for (let j = Math.floor((o.z - r) / C); j <= Math.floor((o.z + r) / C); j++) {
        const k = key(i, j);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(o);
      }
  };
  M.trees.forEach((t, i) =>
    add(
      { kind: 'tree', id: i, x: t.x, z: t.z, y: t.y, r: 0.16 + t.h * 0.011, skirt: t.h * 0.15, h: t.h },
      t.h * 0.16 + 1.5,
    ),
  );
  M.rocks.forEach((r, i) => {
    const wide = r.size * (r.kind === 'wall' ? 0.46 : 0.4);
    add(
      {
        kind: 'rock',
        id: 1e6 + i,
        x: r.x,
        z: r.z,
        y: r.y,
        r: wide,
        h: r.size * (r.kind === 'wall' ? 0.9 : 0.42) * r.tall,
        wall: r.kind === 'wall',
      },
      wide + 1.5,
    );
  });
  const none = [];
  return { near: (x, z) => map.get(key(Math.floor(x / C), Math.floor(z / C))) || none };
}

export const BLANK = { steer: 0, tuck: false, brake: false, jump: false, grab: '', boost: false, flip: 0 };

export function makeRider(M, field, { lane = 0, s = 6, name = 'You', skill = 1 } = {}) {
  const g = { dx: 0, dz: 0, ice: 0 };
  const r = {
    name,
    skill,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0, // where the nose points: 0 straight down the hill, + to the right
    side: 1, // -1 when riding switch (tail first): the way it goes is yaw + PI then
    edge: 0, // -1..1: how far over, + to the right
    slip: 0, // metres a second sideways
    air: false,
    airT: 0,
    high: 0,
    offY: 0,
    spin: 0,
    spinV: 0, // turned in the air so far, and how fast
    flip: 0,
    flipV: 0,
    tiltX: 0,
    tiltZ: 0, // how the ground under the board leans, eased
    load: 0, // 0..1 how far the jump is wound up
    pop: 0,
    squash: 0, // how hard the last landing pressed
    grab: '',
    grabT: 0,
    grabs: [],
    down: 0, // seconds left lying in the snow
    downT: 0,
    roll: 0,
    rollV: 0,
    flow: 0.25, // 0..1: what the boost runs on
    boost: 0,
    drag: 1, // more or less wind than others (races)
    score: 0,
    combo: 1,
    comboT: 0,
    best: 0,
    bails: 0,
    ice: 0,
    speed: 0,
    slope: 0,
    top: 0,
    carveT: 0,
    carveS: 0,
    stuck: 0,
    done: false,
    time: 0,
    ghost: 0,
    events: [],
    near: new Map(),
    s: 0,
  };
  const say = (type, o = {}) => r.events.push({ type, ...o });

  const place = (at, off = 0, speed = 0) => {
    r.z = -at;
    r.x = M.line(at) + off;
    r.y = M.ground(r.x, r.z, g);
    const d = Math.atan2(M.line(at + 6) - M.line(at), 6);
    r.yaw = d + (r.side < 0 ? Math.PI : 0);
    r.vx = Math.sin(d) * speed;
    r.vz = -Math.cos(d) * speed;
    r.vy = r.vx * g.dx + r.vz * g.dz;
    r.air = false;
    r.tiltX = g.dx;
    r.tiltZ = g.dz;
    r.edge = r.slip = r.spin = r.flip = r.spinV = r.flipV = r.down = r.roll = r.stuck = r.load = r.airT = 0;
    r.grab = '';
    r.s = at;
  };
  place(s, lane, 0);

  // the same trick again is worth less each time; it freshens up while you do other things
  const worn = new Map();
  const award = (pts, name, clean = 1) => {
    const w = worn.get(name) || { n: 0, t: r.time };
    w.n = Math.max(0, w.n - (r.time - w.t) / 14);
    w.t = r.time;
    const got = Math.round((pts * r.combo * clean * 0.72 ** w.n) / 10) * 10;
    w.n = Math.min(8, w.n + 1);
    worn.set(name, w);
    r.score += got;
    r.best = Math.max(r.best, got);
    r.flow = clamp(r.flow + got / r.combo / 2600);
    r.comboT = 5;
    say('trick', { name, pts: got, combo: r.combo, clean });
    r.combo = Math.min(5, r.combo + 0.5);
  };

  const fall = (hard, why) => {
    if (r.down > 0 || r.ghost > 0) return;
    r.down = lerp(1.1, 1.75, clamp(hard));
    r.downT = 0;
    r.bails++;
    r.combo = 1;
    r.comboT = 0;
    r.grab = '';
    r.load = 0;
    r.rollV = (5 + 6 * hard) * (r.edge < 0 ? -1 : 1);
    r.roll = 0;
    r.flow = Math.max(0, r.flow - 0.15);
    say('bail', { why, hard });
  };

  const leave = (up, popped) => {
    r.air = true;
    r.airT = 0;
    r.offY = r.y;
    r.high = 0;
    r.vy += up;
    r.spin = r.flip = 0;
    r.spinV = popped ? r.edge * 2.2 : 0;
    r.flipV = 0;
    r.grabs = [];
    r.grabT = 0;
    say('off', { up, popped });
  };

  /** Back on the snow: what was done up there, and was it ridden away? */
  const touch = (into) => {
    r.air = false;
    const way = Math.atan2(r.vx, -r.vz);
    const facing = r.yaw + r.spin;
    // it does not matter which end goes first
    const off = wrap(2 * (facing - way)) / 2;
    const over = Math.abs(wrap(r.flip));
    const turned = Math.round((r.spin + (Math.abs(r.spin) > 1 ? -off : 0)) / Math.PI) * 180;
    const flips = Math.round(r.flip / TAU);
    const side = Math.cos(facing - way) >= 0 ? 1 : -1;
    r.yaw = wrap(facing);
    r.side = side;
    const long = r.airT;
    r.squash = clamp(into / 9);
    const bad = over > 1.0 || (Math.abs(off) > 1.15 && long > 0.5) || into > 19;
    r.spin = 0;
    r.flip = 0;
    if (bad && r.ghost <= 0) {
      say('land', { into, long, clean: 0 });
      fall(clamp(into / 12 + 0.3), 'landing');
      return;
    }
    const messy = over > 0.55 || Math.abs(off) > 0.7;
    // sideways goes to waste
    const keep = 1 - 0.35 * clamp((Math.abs(off) - 0.25) / 0.9) - 0.12 * clamp((into - 8) / 9);
    r.vx *= keep;
    r.vz *= keep;
    say('land', { into, long, clean: messy ? 0.5 : 1 });
    const names = [];
    let pts = 0;
    if (flips) {
      names.push((Math.abs(flips) > 1 ? 'Double ' : '') + (flips > 0 ? 'Frontflip' : 'Backflip'));
      pts += 420 * Math.abs(flips) ** 1.4;
    }
    const deg = Math.abs(turned);
    if (deg >= 180) {
      names.push(String(deg));
      pts += 110 * (deg / 180) ** 1.35;
    }
    for (const k of new Set(r.grabs)) {
      names.push(GRABS[k].name);
      pts += GRABS[k].pts;
    }
    if (r.grabs.length) pts += Math.min(1.6, r.grabT) * 160;
    if (long > 0.9) pts += (long - 0.9) * 190;
    if (!names.length && long > 1.15) names.push(long > 2 ? 'Huge Air' : 'Big Air');
    if (names.length) award(pts, names.join(' '), messy ? 0.5 : 1);
  };

  /** One slice of time. c: what the rider wants (see BLANK). */
  r.step = (c, dt = STEP) => {
    if (!r.done) r.time += dt; // (the clock stops at the finish)
    if (r.ghost > 0) r.ghost -= dt;
    if (r.comboT > 0 && !r.air) {
      r.comboT -= dt;
      if (r.comboT <= 0) r.combo = 1;
    }
    r.squash = damp(r.squash, 0, 4.5, dt);
    r.pop = damp(r.pop, 0, 6, dt);
    const ground = M.ground(r.x, r.z, g);
    r.ice = r.air ? 0 : g.ice;
    if (r.down > 0) lying(c, dt, ground);
    else if (r.air) flying(c, dt);
    else riding(c, dt);
    r.s = -r.z;
    r.speed = Math.hypot(r.vx, r.vz);
    r.top = Math.max(r.top, r.speed);
    if (!r.done && r.s > M.L - 40) {
      r.done = true;
      say('finish');
    }
  };

  function riding(c, dt) {
    const v = Math.hypot(r.vx, r.vz);
    const ice = r.ice;
    const go = r.yaw + (r.side < 0 ? Math.PI : 0); // the way the board points along its travel
    // ---- over on the edge. Quick to start, never instant
    const want = clamp(c.steer, -1, 1) * (c.tuck ? 0.62 : 1);
    r.edge = damp(r.edge, want, Math.abs(want) > Math.abs(r.edge) ? 6.5 : 9, dt);
    // ---- the edge draws a curve: tight when slow, wide when fast
    let turn = r.edge * lerp(2.5, 1.02, sm(4, 27, v)) * (1 - 0.35 * ice);
    if (v < 3) turn *= 0.6 + 0.4 * (v / 3);
    // left alone, the board finds the way down by itself
    const way = v > 1 ? Math.atan2(r.vx, -r.vz) : go;
    const line = M.line(r.s + 9 + v * 0.6) - r.x;
    const fallLine = clamp(Math.atan2(line, 26), -0.5, 0.5);
    const idle = 1 - Math.min(1, Math.abs(c.steer) * 2.5);
    turn += wrap(fallLine - go) * 0.75 * idle;
    // past straight across, the hill turns you back; and the further out at the side you are, the sooner
    const across = wrap(go);
    const aside = r.x - M.cx(r.s);
    const outer = sm(0.75, 1.5, Math.abs(aside) / (M.width(r.s) + 3));
    const most = aside * across > 0 ? lerp(1.25, 0.05, outer) : 1.25;
    if (Math.abs(across) > most) turn -= Math.sign(across) * (Math.abs(across) - most) * 6;
    if (outer > 0) turn -= Math.sign(aside) * outer * 0.9 * (aside * across > -0.3 ? 1 : 0);
    r.yaw = wrap(r.yaw + turn * dt);
    const f = r.yaw + (r.side < 0 ? Math.PI : 0);
    const [fx, fz] = [Math.sin(f), -Math.cos(f)];
    const [sx, sz] = [-fz, fx]; // to the right of it
    let along = r.vx * fx + r.vz * fz;
    let slip = r.vx * sx + r.vz * sz;
    // ---- the hill pulls, snow and wind hold back
    const flat = 1 + g.dx * g.dx + g.dz * g.dz;
    const [ax, az] = [(-G * g.dx) / flat, (-G * g.dz) / flat];
    along += (ax * fx + az * fz) * dt;
    slip += (ax * sx + az * sz) * dt * 0.45;
    const push = c.boost && r.flow > 0.01 ? 1 : 0;
    r.boost = damp(r.boost, push, 5, dt);
    if (push) r.flow = Math.max(0, r.flow - dt * 0.24);
    const wind = (c.tuck ? 0.0023 : 0.0037) * r.drag;
    const rub = 0.24 + 0.3 * Math.abs(r.edge) * (1 - ice * 0.7) - 0.14 * ice;
    along -= (Math.sign(along) * rub + along * Math.abs(along) * wind * (1 - 0.35 * r.boost)) * dt;
    along += r.boost * 6.2 * dt * sm(46, 30, v);
    // a few pushes with the back foot get you going, and out of any hollow
    if (v < 7) along += (7 - v) * 0.75 * dt * (c.brake ? 0 : 1) * (Math.abs(across) < 1.5 ? 1 : 0.3);
    // ---- the edge bites: what slides sideways turns into the curve, only a little is lost
    const grip = lerp(7.5, 1.7, ice) * (0.75 + 0.5 * Math.abs(r.edge));
    const was = slip;
    slip *= Math.exp(-grip * dt);
    along = Math.sign(along || 1) * Math.sqrt(Math.max(0, along * along + (was * was - slip * slip) * 0.72));
    r.slip = slip;
    if (c.brake) {
      const b = Math.min(v, (7.5 - 3.5 * ice) * dt);
      along -= (along / (v || 1)) * b;
      slip -= (slip / (v || 1)) * b;
    }
    r.vx = fx * along + sx * slip;
    r.vz = fz * along + sz * slip;
    // ---- long clean turns are worth something
    if (Math.abs(r.edge) > 0.72 && v > 11) {
      r.carveT += dt;
      r.flow = clamp(r.flow + dt * 0.055);
      if (r.carveT > 1.1 && r.carveS !== Math.sign(r.edge)) {
        r.carveS = Math.sign(r.edge);
        award(60, 'Deep Carve');
      }
    } else if (Math.abs(r.edge) < 0.3) r.carveT = 0;

    // ---- winding up, and letting go
    if (c.jump) r.load = Math.min(1, r.load + dt / 0.55);
    else if (r.load > 0) {
      const up = (3.1 + 2.9 * r.load) * lerp(0.62, 1, sm(4, 13, v));
      r.load = 0;
      r.pop = 1;
      r.vy = Math.max(r.vy, r.vx * g.dx + r.vz * g.dz);
      leave(up, true);
      return;
    }
    // ---- forward; does the ground fall away faster than we do?
    const y0 = r.y;
    const vy0 = r.vx * g.dx + r.vz * g.dz;
    r.x += r.vx * dt;
    r.z += r.vz * dt;
    bump();
    if (r.down > 0) return;
    const y = M.ground(r.x, r.z, g);
    // the speed upwards is remembered a moment, so that a lip throws you the way it points
    r.vy = Math.max(vy0, r.vy - G * dt * 1.35);
    const free = y0 + r.vy * dt;
    const gap = free - y;
    if (gap > 0.004 && r.vy - (r.vx * g.dx + r.vz * g.dz) > 1.55 + v * 0.045) {
      r.y = free;
      leave(0, false);
    } else r.y = y;
    const k = 1 - Math.exp(-11 * dt);
    r.tiltX += (g.dx - r.tiltX) * k;
    r.tiltZ += (g.dz - r.tiltZ) * k;
    r.slope = -(r.vx * g.dx + r.vz * g.dz) / (v || 1);
    // ---- nobody stays stuck
    r.stuck = v < 1.6 && !c.brake ? r.stuck + dt : 0;
    if (r.stuck > 2.5) rescue();
  }

  function flying(c, dt) {
    r.airT += dt;
    r.vy -= G * dt;
    r.vy *= 1 - 0.012 * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.z += r.vz * dt;
    const y = M.ground(r.x, r.z, g);
    const up = r.y - y;
    r.high = Math.max(r.high, up);
    // how long until the snow? (straight on, one look ahead)
    const sink = r.vy - (r.vx * g.dx + r.vz * g.dz);
    r.left = (sink + Math.sqrt(sink * sink + 2 * G * Math.max(0, up))) / G;
    // ---- turning: hold to spin, let go to slow down
    const st = clamp(c.steer, -1, 1);
    const fl = clamp(c.flip, -1, 1);
    const hold = c.grab ? 1.12 : 1; // small is quick
    if (r.airT > 0.05) {
      r.spinV = damp(r.spinV, st * 7.4 * hold, Math.abs(st) > 0.15 ? 5.5 : 2.6, dt);
      r.flipV = damp(r.flipV, fl * 6.6 * hold, Math.abs(fl) > 0.3 ? 5 : 3.4, dt);
    }
    // ---- a good rider spots the landing: near the ground the body finishes the turn by itself
    const help = r.left < 0.62 ? sm(0.62, 0.12, r.left) : 0;
    if (help > 0) {
      const way = Math.atan2(r.vx, -r.vz);
      const off = wrap(2 * (r.yaw + r.spin - way)) / 2;
      const free = 1 - 0.75 * Math.abs(st);
      if (Math.abs(off) < 1.25) {
        r.spinV *= Math.exp(-7 * help * free * dt);
        r.spin -= off * Math.min(1, 9.5 * help * free * dt);
      }
      const over = wrap(r.flip);
      const ff = 1 - 0.75 * Math.abs(fl);
      if (Math.abs(over) < 1.5) {
        r.flipV *= Math.exp(-7 * help * ff * dt);
        r.flip -= over * Math.min(1, 9.5 * help * ff * dt);
      }
    }
    r.spin += r.spinV * dt;
    r.flip += r.flipV * dt;
    r.edge = damp(r.edge, st * 0.3, 5, dt);
    if (c.grab && GRABS[c.grab] && r.airT > 0.12) {
      r.grab = c.grab;
      r.grabT += dt;
      if (r.grabT > 0.2 && !r.grabs.includes(c.grab)) r.grabs.push(c.grab);
    } else r.grab = '';
    r.load = 0;
    bump();
    if (r.down > 0) return;
    if (r.y <= y) {
      // the part of the speed that goes into the hill is what the knees have to take
      const l = Math.hypot(g.dx, 1, g.dz);
      const into = -(r.vy - r.vx * g.dx - r.vz * g.dz) / l;
      r.y = y;
      const drive = Math.max(0, into) * 0.5;
      // landing on a slope turns falling into speed
      const n = [-g.dx / l, 1 / l, -g.dz / l];
      r.vx += n[0] * drive;
      r.vz += n[2] * drive;
      r.vy = r.vx * g.dx + r.vz * g.dz;
      touch(Math.max(0, into));
    }
  }

  function lying(c, dt, ground) {
    r.downT += dt;
    r.down -= dt;
    // tumbling on, slower and slower
    const v = Math.hypot(r.vx, r.vz);
    if (r.air || r.y > ground + 0.05) {
      r.vy -= G * dt;
      r.y += r.vy * dt;
      if (r.y <= ground) {
        r.y = ground;
        r.air = false;
        if (r.vy < -4) say('thud', { into: -r.vy });
        r.vy = 0;
      }
    } else {
      r.y = ground;
      const k = Math.max(0, 1 - (5.5 * dt) / (v || 1));
      r.vx = r.vx * k - 2 * g.dx * dt;
      r.vz = r.vz * k - 2 * g.dz * dt;
    }
    r.x += r.vx * dt;
    r.z += r.vz * dt;
    if (!r.air) r.y = M.ground(r.x, r.z, g);
    out(0.6);
    r.rollV = damp(r.rollV, 0, 2.2, dt);
    r.roll += r.rollV * dt;
    // up again: at once if you press jump
    if (r.down < 0.55 && c.jump) r.down = Math.min(r.down, 0.12);
    if (r.down <= 0) {
      r.down = 0;
      r.air = false;
      r.ghost = 1.6;
      r.roll = 0;
      const d = Math.atan2(M.line(r.s + 14) - r.x, 14);
      r.side = 1;
      r.yaw = clamp(d, -0.8, 0.8);
      const go = Math.max(6.5, v);
      r.vx = Math.sin(r.yaw) * go;
      r.vz = -Math.cos(r.yaw) * go;
      r.y = M.ground(r.x, r.z, g);
      r.vy = r.vx * g.dx + r.vz * g.dz;
      r.edge = 0;
      say('up');
    }
  }

  /** Pushes the rider out of anything solid. Gives back how squarely it was hit, 0..1. */
  function out(pad) {
    let hit = 0;
    for (const o of field.near(r.x, r.z)) {
      const dx = r.x - o.x;
      const dz = r.z - o.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const R = o.r + pad * 0.4;
      if (d > R || r.y > o.y + o.h) continue;
      const [nx, nz] = [dx / d, dz / d];
      const v = Math.hypot(r.vx, r.vz) || 1;
      const into = -(r.vx * nx + r.vz * nz);
      hit = Math.max(hit, into / v);
      r.x = o.x + nx * R;
      r.z = o.z + nz * R;
      if (into > 0) {
        r.vx += nx * into * 1.15;
        r.vz += nz * into * 1.15;
      }
    }
    return hit;
  }

  function bump() {
    const v = Math.hypot(r.vx, r.vz);
    let hit = 0;
    let what = null;
    for (const o of field.near(r.x, r.z)) {
      const dx = r.x - o.x;
      const dz = r.z - o.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const low = r.y < o.y + o.h;
      if (
        o.kind === 'tree' &&
        low &&
        d < o.skirt * (1 - (r.y - o.y) / o.h) + 0.3 &&
        !r.near.has(`s${o.id}`)
      ) {
        // through the lowest branches: snow comes down, and it holds you back a little
        r.near.set(`s${o.id}`, r.time);
        say('brush', { x: o.x, y: o.y, z: o.z, h: o.h });
        r.vx *= 0.97;
        r.vz *= 0.97;
      }
      const R = o.r + 0.24;
      if (low && d < R) {
        const [nx, nz] = [dx / d, dz / d];
        const into = -(r.vx * nx + r.vz * nz);
        r.x = o.x + nx * R;
        r.z = o.z + nz * R;
        if (into > 0) {
          const h = into / (v || 1);
          if (h * v > hit) {
            hit = h * v;
            what = { o, h };
          }
          r.vx += nx * into * (r.ghost > 0 ? 1.02 : 1.25);
          r.vz += nz * into * (r.ghost > 0 ? 1.02 : 1.25);
        }
      } else if (low && !r.air && d < R + 1.05 && v > 12 && dx * r.vx + dz * r.vz > 0 && !r.near.has(o.id)) {
        // (just gone past it)
        r.near.set(o.id, r.time);
        if (r.ghost <= 0) {
          r.flow = clamp(r.flow + 0.07);
          award(o.kind === 'tree' ? 50 : 40, 'Close Call');
        }
      }
    }
    if (r.near.size > 60) for (const [k, t] of r.near) if (r.time - t > 5) r.near.delete(k);
    if (what) {
      say('knock', {
        kind: what.o.kind,
        hit,
        x: r.x,
        y: r.y,
        z: r.z,
        tree: what.o.kind === 'tree' ? what.o : null,
      });
      // square on: down you go; at a slant you glance off
      if (hit > 5.2 && what.h > (what.o.wall ? 0.62 : 0.42)) fall(clamp(hit / 20), what.o.kind);
      else r.edge *= 0.5;
    }
  }

  function rescue() {
    r.side = 1;
    place(r.s + 4, 0, 7);
    r.ghost = 1.6;
    say('rescue');
  }
  r.place = place;
  r.fall = fall;
  r.leave = leave;
  r.award = award;
  return r;
}

/** Steers a rider down by itself: for rivals, for the picture behind the menu, and for tests. */
export function makePilot(M, field, r, { seed = 1, nerve = 1, show = 0.5 } = {}) {
  const c = { ...BLANK };
  let want = 0;
  let next = 0;
  let n = seed * 7.31;
  let trick = null;
  const R = () => {
    n = (n * 16807.13 + 0.317) % 2147483;
    return (n * 0.6180339) % 1;
  };
  return (dt) => {
    next -= dt;
    if (next <= 0) {
      next = 1.1 + R() * 1.6;
      want = (R() * 2 - 1) * 4.2;
    }
    const v = r.speed;
    const look = 7 + v * 0.75;
    let x = M.line(r.s + look) + want * sm(3, 14, v);
    // look along the way for something to go round
    for (let d = 3; d < 8 + v * 1.1; d += 2.5) {
      const px = lerp(r.x, x, d / (8 + v * 1.1));
      for (const o of field.near(px, r.z - d)) {
        const dx = px - o.x;
        const room = o.r + 1.25;
        if (Math.abs(dx) < room && Math.abs(r.z - d - o.z) < room + 1)
          x += (dx >= 0 ? 1 : -1) * (room - Math.abs(dx)) * 1.9;
      }
    }
    const aim = Math.atan2(x - r.x, look);
    const go = r.speed > 1 ? Math.atan2(r.vx, -r.vz) : r.yaw;
    if (r.air) {
      if (!trick)
        trick = {
          spin: R() < show ? (R() < 0.5 ? -1 : 1) : 0,
          flip: R() < show * 0.45 ? (R() < 0.6 ? -1 : 1) : 0,
          grab: R() < show ? Object.keys(GRABS)[(R() * 6) | 0] : '',
        };
      const time = (r.left || 0) + r.airT;
      const spare = r.left > 0.75;
      c.steer = trick.spin && time > 1 && spare ? trick.spin : 0;
      c.flip =
        trick.flip &&
        time > 1.5 &&
        (Math.abs(r.flip) < 0.2 ? r.left > 1.25 : Math.abs(wrap(r.flip)) > 0.7 && Math.abs(r.flip) < 5.6)
          ? trick.flip
          : 0;
      c.grab = r.airT > 0.2 && r.left > 0.35 && time > 0.8 ? trick.grab : '';
      c.jump = false;
    } else {
      trick = null;
      c.flip = 0;
      c.grab = '';
      c.steer = clamp(wrap(aim - go) * 2.7, -1, 1);
      c.tuck = Math.abs(c.steer) < 0.25 && nerve > 0.9;
      c.brake = false;
      // up over a lip: pop at the end of it
      const rise = M.ground(r.x + r.vx * 0.16, r.z + r.vz * 0.16) - r.y;
      const after = M.ground(r.x + r.vx * 0.5, r.z + r.vz * 0.5) - r.y;
      c.jump = v > 9 && rise > after + 0.35 ? false : v > 9 && after > -0.06 * v && r.load < 0.95;
      if (r.load > 0 && r.load < 0.25) c.jump = true;
    }
    c.boost = nerve > 1.05 && r.flow > 0.4 && Math.abs(c.steer) < 0.4;
    return c;
  };
}
