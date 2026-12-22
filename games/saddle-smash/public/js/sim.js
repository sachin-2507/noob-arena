// The race simulation: horse movement (momentum, stamina, grip, slopes, jumps), fighting (poke, kick,
// duck, barging) and falls. No Three.js and no DOM, so the tests and the bots run it as is.
// Units: metres, seconds, radians. A rider's forward is (sin yaw, cos yaw) and their left is
// (cos yaw, -sin yaw), the same convention as the course.

import { TRACK_W, LAPS, sdiff } from './course.js';

export const C = {
  g: 9.8,
  // gait speeds (m/s)
  walk: 1.8,
  trot: 4.2,
  canter: 8.5,
  cruise: 10.5, // where a horse settles when nobody urges it on
  gallop: 16.5, // flat out with full stamina
  acc: 3.3,
  brake: 6.5, // pulling up hard on the reins
  coast: 2.4, // easing off without the reins: a few strides from gallop to canter
  loose: 10, // a horse that has lost its rider pulls up sharply and waits nearby
  drag: { dirt: 0, mud: 2.5, water: 5, rough: 1.5 }, // extra slowing when the ground holds the horse back
  turnLow: 2.1, // max turn rate (rad/s) at low speed...
  turnK: 15, // ...and turnK / speed at high speed
  grip: { dirt: 9, mud: 5.5, water: 6.5, rough: 7 }, // sideways grip, m/s² (about 0.9 g on good dirt)
  topMul: { dirt: 1, mud: 0.72, water: 0.55, rough: 0.6 },
  drain: 0.085, // stamina per second at a gallop
  hillDrain: 4, // galloping uphill costs more: x (1 + hillDrain * slope)
  regen: 0.055,
  tired: 0.22, // below this a horse can't hold a full gallop
  blownUntil: 0.3, // gallop a horse to nothing and it's blown: a canter at best until it recovers to this
  jumpV: 4.6, // take-off speed upwards at a gallop (a bit less from a slower approach)
  jumpCost: 0.03,
  refuseV: 5.5, // slower than this at a fence and the horse refuses
  // fighting
  pokeReach: 4.3,
  pokeWind: 0.36,
  pokeCD: 0.8,
  pokeHit: 0.36,
  kickReach: 2.9,
  kickWind: 0.2,
  kickCD: 1.4,
  kickHit: 0.62,
  kickMiss: 0.2,
  duckT: 0.6,
  duckCD: 0.9,
  balRegen: 0.1,
  fallT: 3.3, // seconds on the ground before you're back in the saddle
  safeT: 1.6, // can't be hit just after remounting
  fence: 25,
  railTurn: 2.6, // how quickly (rad/s) the rail turns a horse that is ridden at it
  bodyR: 0.58,
  bodyHalf: 0.8,
  countdown: 3.5,
  flyWin: 0.5, // press gallop in the last half second of the countdown (and hold it) for a flying start
  balkBack: 8, // a horse that refuses wheels away this far (m) before the next go
};

/** Upward take-off speed for a jump at forward speed v (the HUD's jump cue uses it too). */
export const jumpVy = (v) => C.jumpV * (0.82 + 0.18 * Math.min(1, Math.max(0, v) / 12));

export const NONE = {
  steer: 0,
  urge: false,
  rein: false,
  jump: false,
  poke: false,
  kick: false,
  duck: false,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function makeRider(id, spot, opt = {}) {
  return {
    id,
    name: opt.name || 'Rider',
    human: !!opt.human,
    coat: opt.coat ?? 0,
    silk: opt.silk ?? 0,
    skill: opt.skill ?? 0.7,
    aggro: opt.aggro ?? 0.5,
    mass: opt.mass ?? 1,
    pace: opt.pace ?? 1, // the horse's class: scales its cruising and galloping speeds
    x: spot.x,
    z: spot.z,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    yaw: spot.yaw,
    air: false,
    i: -1,
    s: 0,
    d: 0,
    prog: 0,
    lap: 0,
    speed: 0,
    stamina: 1,
    blown: false,
    balance: 1,
    state: 'ride', // ride | fallen
    fallT: 0,
    safeT: 0,
    pokeT: -1,
    pokeCD: 0,
    pokeSide: 1,
    pokeTarget: -1,
    pokeSeq: 0,
    kickT: -1,
    kickCD: 0,
    kickSide: 1,
    kickTarget: -1,
    duckT: 0,
    duckCD: 0,
    jumpCD: 0,
    stagger: 0,
    shoveT: 0,
    hitT: 9,
    hitBy: -1,
    hitByT: 99, // seconds since another rider last hurt this one (they get the credit for a fall soon after)
    slip: 0,
    surface: 'dirt',
    off: false,
    wrongT: 0,
    finished: false,
    place: 0,
    time: 0,
    lapStart: 0,
    laps: [],
    falls: 0,
    smashes: 0,
    urging: false,
    boostT: 0,
    urgeAt: -9,
    skidT: 0,
  };
}

export function makeRace(course, entrants) {
  const spots = course.startSpots(entrants.length);
  const riders = entrants.map((e, k) => makeRider(k, spots[k], e));
  for (const r of riders) {
    const loc = course.locate(r.x, r.z);
    r.i = loc.i;
    r.s = loc.s;
    r.d = loc.d;
    r.prog = sdiff(loc.s, 0, course.L); // a little below 0: behind the start line
    r.y = course.ground(r.x, r.z);
  }
  return { course, riders, t: 0, phase: 'count', countT: C.countdown, events: [], laps: LAPS, endT: 0 };
}

/** Places: finished riders by time, then everyone else by distance covered. */
export function standings(race) {
  return race.riders.slice().sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) return a.time - b.time;
    return b.prog - a.prog;
  });
}

function emit(race, type, data) {
  race.events.push({ type, t: race.t, ...data });
}

function knockOff(race, r, by, dirX, dirZ, why = '') {
  if (r.state !== 'ride') return;
  r.state = 'fallen';
  r.fallT = 0;
  r.balance = 0;
  r.falls++;
  r.pokeT = r.kickT = -1;
  r.duckT = 0;
  const culprit = by >= 0 ? by : r.hitByT < 4 ? r.hitBy : -1;
  if (culprit >= 0 && culprit !== r.id) race.riders[culprit].smashes++;
  emit(race, 'fall', { id: r.id, by: culprit, dx: dirX, dz: dirZ, why });
}

function hurt(race, r, amount, by, dirX, dirZ, why = 'hit') {
  r.balance -= amount / Math.sqrt(r.mass);
  r.hitT = 0;
  if (by >= 0) {
    r.hitBy = by;
    r.hitByT = 0;
  }
  if (r.balance <= 0) knockOff(race, r, by, dirX, dirZ, why);
}

/** Can `a` hit `b`, and where is b relative to a? */
function relTo(a, b) {
  const rx = b.x - a.x,
    rz = b.z - a.z;
  const f = rx * Math.sin(a.yaw) + rz * Math.cos(a.yaw);
  const l = rx * Math.cos(a.yaw) - rz * Math.sin(a.yaw);
  return { f, l, dist: Math.hypot(rx, rz) };
}
const hittable = (b) => b.state === 'ride' && !b.finished && b.safeT <= 0;

function pickTarget(race, a, kind) {
  let best = null,
    bestScore = Infinity;
  for (const b of race.riders) {
    if (b === a || !hittable(b)) continue;
    const r = relTo(a, b);
    if (kind === 'poke') {
      if (r.dist > C.pokeReach || r.f < -1.2) continue;
    } else if (r.dist > C.kickReach || Math.abs(r.l) < 0.5 || Math.abs(r.f) > 2.0) continue;
    const score = r.dist + (r.f < 0 ? 1 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

function nearestSideOf(race, a) {
  let best = null,
    bd = 12;
  for (const b of race.riders) {
    if (b === a || b.state !== 'ride') continue;
    const r = relTo(a, b);
    if (r.dist < bd) {
      bd = r.dist;
      best = r;
    }
  }
  return best ? (best.l >= 0 ? 1 : -1) : 1;
}

function resolvePoke(race, a) {
  const b = a.pokeTarget >= 0 ? race.riders[a.pokeTarget] : null;
  if (!b || !hittable(b) || a.state !== 'ride') {
    emit(race, 'poke', { id: a.id, to: -1, res: 'miss', side: a.pokeSide });
    return;
  }
  const r = relTo(a, b);
  if (r.dist > C.pokeReach + 0.7 || r.f < -1.6) {
    emit(race, 'poke', { id: a.id, to: b.id, res: 'miss', side: a.pokeSide });
    return;
  }
  if (b.duckT > 0) {
    emit(race, 'poke', { id: a.id, to: b.id, res: 'dodge', side: a.pokeSide });
    return;
  }
  const s = r.l >= 0 ? 1 : -1; // push b away from a, sideways in a's frame
  const px = Math.cos(a.yaw) * s,
    pz = -Math.sin(a.yaw) * s;
  b.vx += px * 1.6;
  b.vz += pz * 1.6;
  b.vx *= 0.9;
  b.vz *= 0.9;
  b.stagger = 0.45;
  b.shoveT = 0.3;
  emit(race, 'poke', { id: a.id, to: b.id, res: 'hit', side: a.pokeSide });
  hurt(race, b, C.pokeHit, a.id, px, pz, 'poke');
}

function resolveKick(race, a) {
  const b = a.kickTarget >= 0 ? race.riders[a.kickTarget] : pickTarget(race, a, 'kick');
  const r = b && relTo(a, b);
  if (!b || !hittable(b) || a.state !== 'ride' || r.dist > C.kickReach + 0.5 || Math.abs(r.f) > 2.3) {
    emit(race, 'kick', { id: a.id, to: -1, res: 'miss', side: a.kickSide });
    a.stagger = 0.35;
    hurt(race, a, C.kickMiss, -1, Math.cos(a.yaw) * a.kickSide, -Math.sin(a.yaw) * a.kickSide, 'miss');
    return;
  }
  const s = r.l >= 0 ? 1 : -1;
  const px = Math.cos(a.yaw) * s,
    pz = -Math.sin(a.yaw) * s;
  b.vx = b.vx * 0.82 + px * 3.2;
  b.vz = b.vz * 0.82 + pz * 3.2;
  b.stagger = 0.6;
  b.shoveT = 0.45;
  // pushing off costs the kicker a little momentum too
  a.vx -= px * 0.8;
  a.vz -= pz * 0.8;
  emit(race, 'kick', { id: a.id, to: b.id, res: 'hit', side: a.kickSide });
  hurt(race, b, C.kickHit, a.id, px, pz, 'kick');
}

function stepRider(race, r, inp, dt) {
  const c = race.course;
  const racing = race.phase === 'race';
  // timers
  r.pokeCD = Math.max(0, r.pokeCD - dt);
  r.kickCD = Math.max(0, r.kickCD - dt);
  r.duckT = Math.max(0, r.duckT - dt);
  r.duckCD = Math.max(0, r.duckCD - dt);
  r.jumpCD = Math.max(0, r.jumpCD - dt);
  r.stagger = Math.max(0, r.stagger - dt);
  r.shoveT = Math.max(0, r.shoveT - dt);
  r.safeT = Math.max(0, r.safeT - dt);
  r.boostT = Math.max(0, r.boostT - dt);
  r.hitT += dt;
  r.hitByT += dt;
  r.skidT = Math.max(0, r.skidT - dt);

  if (!racing) {
    // the countdown: everyone waits at the line. Pressing gallop in the last moment gives a flying start.
    if (inp.urge && !r.urging) r.urgeAt = race.countT;
    r.urging = inp.urge;
    return;
  }

  const riding = r.state === 'ride';
  if (!riding) inp = NONE;
  if (r.finished) inp = { ...NONE, steer: autoSteer(c, r) };

  // actions
  if (riding && !r.finished) {
    if (inp.duck && r.duckCD <= 0 && r.pokeT < 0 && r.kickT < 0) {
      r.duckT = C.duckT;
      r.duckCD = C.duckCD;
      emit(race, 'duck', { id: r.id });
    }
    if (inp.poke && r.pokeCD <= 0 && r.kickT < 0 && r.duckT <= 0) {
      const t = pickTarget(race, r, 'poke');
      r.pokeT = 0;
      r.pokeCD = C.pokeCD;
      r.pokeTarget = t ? t.id : -1;
      r.pokeSide = t ? (relTo(r, t).l >= 0 ? 1 : -1) : nearestSideOf(race, r);
      r.pokeSeq++;
      emit(race, 'windup', { id: r.id, to: r.pokeTarget, side: r.pokeSide });
    }
    if (inp.kick && r.kickCD <= 0 && r.pokeT < 0 && r.duckT <= 0) {
      const t = pickTarget(race, r, 'kick');
      r.kickT = 0;
      r.kickCD = C.kickCD;
      r.kickTarget = t ? t.id : -1;
      r.kickSide = t ? (relTo(r, t).l >= 0 ? 1 : -1) : nearestSideOf(race, r);
    }
    if (inp.jump && !r.air && r.jumpCD <= 0) {
      const vF0 = r.vx * Math.sin(r.yaw) + r.vz * Math.cos(r.yaw);
      if (vF0 > 2.5) {
        r.vy = jumpVy(vF0);
        r.air = true;
        r.jumpCD = 0.55;
        r.stamina = Math.max(0, r.stamina - C.jumpCost);
        emit(race, 'jump', { id: r.id });
      }
    }
  }
  if (r.pokeT >= 0) {
    const before = r.pokeT;
    r.pokeT += dt;
    if (before < C.pokeWind && r.pokeT >= C.pokeWind) resolvePoke(race, r);
    if (r.pokeT > C.pokeWind + 0.25) r.pokeT = -1;
  }
  if (r.kickT >= 0) {
    const before = r.kickT;
    r.kickT += dt;
    if (before < C.kickWind && r.kickT >= C.kickWind) resolveKick(race, r);
    if (r.kickT > C.kickWind + 0.3) r.kickT = -1;
  }

  let fx = Math.sin(r.yaw),
    fz = Math.cos(r.yaw);
  let vF = r.vx * fx + r.vz * fz;
  const surface = r.off ? 'rough' : c.surfaceAt(r.s, r.d);
  r.surface = surface;

  // where the horse wants to go
  if (r.stamina <= 0.005) r.blown = true;
  else if (r.stamina >= C.blownUntil) r.blown = false;
  const tired = r.stamina < C.tired;
  let top;
  if (!riding) top = 0;
  else if (r.finished) top = C.trot;
  else if (inp.rein) top = C.trot;
  else if (inp.urge && r.blown)
    top = C.canter * r.pace; // galloped to nothing: it can't be asked for more
  else if (inp.urge)
    top = C.gallop * r.pace * (tired ? 0.74 + (0.26 * r.stamina) / C.tired : 1) * (0.97 + 0.03 * r.mass);
  else top = C.cruise * r.pace;
  top *= C.topMul[surface];
  if (r.stagger > 0) top *= 0.82;
  if (r.boostT > 0) top = Math.max(top, C.gallop * 1.05);
  r.urging = riding && inp.urge && !inp.rein;

  // stamina: a gallop costs it, more in mud and uphill; it comes back slowly, faster at a canter or less
  const h1 = c.ground(r.x + fx * 1.2, r.z + fz * 1.2),
    h0 = c.ground(r.x - fx * 1.2, r.z - fz * 1.2);
  const slope = (h1 - h0) / 2.4;
  const galloping = r.urging && !r.blown && vF > C.cruise - 0.5;
  if (galloping)
    r.stamina -= C.drain * dt * (surface === 'mud' ? 1.35 : 1) * (1 + C.hillDrain * Math.max(0, slope));
  else r.stamina += C.regen * dt * (vF < C.canter ? 1.7 : 1);
  r.stamina = clamp(r.stamina, 0, 1);

  if (!r.air) {
    // speed along the heading: the reins pull up hard, easing off only drifts down a few strides, and
    // heavy going (mud, water, long grass) holds a fast horse back
    let a = clamp(
      (top - vF) * 1.25,
      -(!riding ? C.loose : inp.rein ? C.brake : C.coast),
      C.acc * (tired ? 0.75 : 1),
    );
    if (vF > top) a -= C.drag[surface];
    a -= C.g * slope * 0.55;
    const nv = vF + a * dt;
    r.vx += fx * (nv - vF);
    r.vz += fz * (nv - vF);
    vF = nv;

    // turning: quick at low speed, limited at a gallop
    let steer = inp.steer;
    if (!riding) steer = autoSteer(c, r) * 0.6;
    const maxW = Math.min(C.turnLow, C.turnK / Math.max(1.5, Math.abs(vF))) * (r.duckT > 0 ? 0.6 : 1);
    r.yaw += clamp(steer, -1, 1) * maxW * dt * (vF < 0.3 && riding ? 0.7 : 1);
    fx = Math.sin(r.yaw);
    fz = Math.cos(r.yaw);
    const lx = fz,
      lz = -fx;
    // grip: hooves bite sideways up to a limit; beyond that the horse skids, scrubs speed and the
    // rider loses their seat
    vF = r.vx * fx + r.vz * fz;
    let vL = r.vx * lx + r.vz * lz;
    const grip = C.grip[surface] * (r.shoveT > 0 ? 0.3 : 1) * dt;
    const slide = Math.max(0, Math.abs(vL) - grip); // sideways speed the hooves couldn't stop, m/s
    vL = Math.sign(vL) * slide;
    r.slip = r.shoveT > 0 ? 0 : slide;
    if (r.slip > 0.6) {
      // skidding scrubs speed, and a big skid unseats the rider
      vF = Math.max(0, vF - r.slip * 1.6 * dt);
      if (riding && r.slip > 1.2) {
        r.balance -= (r.slip - 1.2) * 0.22 * dt;
        r.hitT = Math.min(r.hitT, 0.6);
        if (r.slip > 2.2 && !r.skidT) {
          r.skidT = 1.5;
          emit(race, 'skid', { id: r.id });
        }
        if (r.balance <= 0) knockOff(race, r, -1, lx * Math.sign(vL), lz * Math.sign(vL), 'skid');
      }
    }
    r.vx = fx * vF + lx * vL;
    r.vz = fz * vF + lz * vL;
  } else {
    r.vy -= C.g * dt;
  }

  // move
  const prevS = r.s;
  const wasAir = r.air;
  r.x += r.vx * dt;
  r.z += r.vz * dt;
  const gnd = c.ground(r.x, r.z);
  if (r.air) {
    r.y += r.vy * dt;
    if (r.y <= gnd) {
      if (r.vy < -6.5 && riding) hurt(race, r, 0.15, -1, 0, 0, 'land');
      r.y = gnd;
      r.vy = 0;
      r.air = false;
      emit(race, 'land', { id: r.id });
    }
  } else r.y = gnd;

  // where on the course
  const loc = c.locate(r.x, r.z, r.i);
  r.i = loc.i;
  r.s = loc.s;
  r.d = loc.d;
  r.off = Math.abs(loc.d) > TRACK_W / 2 + 0.5;

  // the outer fence
  if (Math.abs(loc.d) > C.fence) {
    const sgn = Math.sign(loc.d);
    const nx = c.nx[loc.i] * sgn,
      nz = c.nz[loc.i] * sgn;
    const push = Math.abs(loc.d) - C.fence;
    r.x -= nx * push;
    r.z -= nz * push;
    const out = r.vx * nx + r.vz * nz;
    if (out > 0) {
      r.vx -= nx * out * 1.3;
      r.vz -= nz * out * 1.3;
      if (out > 3 && riding) {
        emit(race, 'fence', { id: r.id, v: out });
        hurt(race, r, 0.05 * out, -1, -nx, -nz, 'fence');
      }
    }
    // a horse does not stand with its nose against the rail: it turns along it, the way of the race unless it was
    // clearly going the other way
    const [hx, hz] = [Math.sin(r.yaw), Math.cos(r.yaw)];
    if (!r.air && hx * nx + hz * nz > -0.1) {
      const way = hx * c.tx[loc.i] + hz * c.tz[loc.i] < -0.35 ? -1 : 1;
      const [wx, wz] = [c.tx[loc.i] * way - nx * 0.16, c.tz[loc.i] * way - nz * 0.16];
      r.yaw += clamp(Math.atan2(hz * wx - hx * wz, hx * wx + hz * wz) * 3, -1, 1) * C.railTurn * dt;
    }
  }

  // jumps
  for (const j of c.jumps) {
    const before = sdiff(prevS, j.s, c.L),
      after = sdiff(r.s, j.s, c.L);
    if (!(before < 0 && after >= 0) && !(before > 0 && after <= 0)) continue;
    if (Math.abs(before) > 10 || Math.abs(loc.d) > TRACK_W / 2 + 1.5) continue;
    const clear = r.y - c.py[c.index(j.s)];
    if (clear >= j.h * 0.88) {
      if (riding) emit(race, 'clear', { id: r.id, jump: j.id });
      continue;
    }
    // too low: the horse refuses at a walk, clips the top if nearly over, or crashes through
    const back = before < 0 ? -1 : 1;
    const ji = c.index(j.s);
    if (vF < C.refuseV && !wasAir && !r.air) {
      r.x = c.px[ji] + c.tx[ji] * back * C.balkBack + c.nx[ji] * loc.d;
      r.z = c.pz[ji] + c.tz[ji] * back * C.balkBack + c.nz[ji] * loc.d;
      r.y = c.ground(r.x, r.z);
      r.vx = r.vz = 0;
      if (riding) {
        emit(race, 'balk', { id: r.id, jump: j.id });
        hurt(race, r, 0.12, -1, 0, 0, 'balk');
      }
    } else if (clear >= j.h * 0.5 || vF < C.refuseV || !riding) {
      r.vx *= 0.55;
      r.vz *= 0.55;
      if (riding) {
        emit(race, 'clip', { id: r.id, jump: j.id });
        hurt(race, r, 0.5, -1, fx, fz, 'clip');
      }
    } else {
      r.vx *= 0.3;
      r.vz *= 0.3;
      emit(race, 'crash', { id: r.id, jump: j.id });
      if (riding) knockOff(race, r, -1, fx, fz, 'crash');
    }
    r.s = c.locate(r.x, r.z, r.i).s;
  }

  // lap progress (big jumps in s mean we lost track of where the rider is, so they don't count)
  const ds = sdiff(r.s, prevS, c.L);
  if (Math.abs(ds) < 30) r.prog += ds;
  const along = r.vx * c.tx[r.i] + r.vz * c.tz[r.i];
  r.wrongT = along < -1.5 && riding ? r.wrongT + dt : Math.max(0, r.wrongT - dt * 2);
  if (!r.finished) {
    const lap = Math.max(0, Math.floor(r.prog / c.L));
    if (lap > r.lap) {
      r.lap = lap;
      r.laps.push(race.t - r.lapStart);
      r.lapStart = race.t;
      if (lap >= race.laps) {
        r.finished = true;
        r.time = race.t;
        r.place = race.riders.filter((o) => o.finished).length;
        r.pokeT = r.kickT = -1;
        emit(race, 'finish', { id: r.id, place: r.place, time: r.time });
      } else emit(race, 'lap', { id: r.id, lap });
    }
  }
  r.speed = Math.hypot(r.vx, r.vz);

  // seat and remount
  if (riding) {
    if (r.hitT > 1.2 && r.slip < 0.6) r.balance = Math.min(1, r.balance + C.balRegen * dt);
  } else {
    r.fallT += dt;
    if (r.fallT >= C.fallT) {
      r.state = 'ride';
      r.balance = 0.75;
      r.safeT = C.safeT;
      r.hitT = 9;
      emit(race, 'remount', { id: r.id });
    }
  }
}

/** A gentle pull back towards the middle of the track and along it (loose horses, finished riders). */
export function autoSteer(c, r, ahead = 10) {
  const i = c.index(r.s + ahead);
  const tx = c.px[i] - r.x,
    tz = c.pz[i] - r.z;
  let e = Math.atan2(tx, tz) - r.yaw;
  while (e > Math.PI) e -= 2 * Math.PI;
  while (e < -Math.PI) e += 2 * Math.PI;
  return clamp(e * 2, -1, 1);
}

function collide(race, dt) {
  const R = race.riders;
  const rr = C.bodyR * 2;
  for (let a = 0; a < R.length; a++)
    for (let b = a + 1; b < R.length; b++) {
      const A = R[a],
        B = R[b];
      if (Math.abs(A.x - B.x) > 4 || Math.abs(A.z - B.z) > 4) continue;
      if (Math.abs(A.y - B.y) > 1.2) continue; // one is jumping over the other
      // each horse is two circles, front and back
      let best = null;
      for (const sa of [-1, 1])
        for (const sb of [-1, 1]) {
          const ax = A.x + Math.sin(A.yaw) * C.bodyHalf * sa,
            az = A.z + Math.cos(A.yaw) * C.bodyHalf * sa;
          const bx = B.x + Math.sin(B.yaw) * C.bodyHalf * sb,
            bz = B.z + Math.cos(B.yaw) * C.bodyHalf * sb;
          const dx = bx - ax,
            dz = bz - az;
          const d = Math.hypot(dx, dz);
          if (d < rr && (!best || d < best.d)) best = { d, dx, dz };
        }
      if (!best) continue;
      const d = best.d || 0.001;
      const nx = best.dx / d,
        nz = best.dz / d;
      const pen = rr - d;
      const ma = A.mass,
        mb = B.mass;
      const wa = mb / (ma + mb),
        wb = ma / (ma + mb);
      A.x -= nx * pen * wa;
      A.z -= nz * pen * wa;
      B.x += nx * pen * wb;
      B.z += nz * pen * wb;
      const rel = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
      if (rel >= 0) continue;
      const j = -rel * 1.25; // a little bouncy
      A.vx -= nx * j * wa;
      A.vz -= nz * j * wa;
      B.vx += nx * j * wb;
      B.vz += nz * j * wb;
      if (-rel > 1.5 && race.phase === 'race') {
        // barging: the one who hit harder is fine; the lighter horse's rider feels it more
        const fa = A.vx * nx + A.vz * nz,
          fb = -(B.vx * nx + B.vz * nz);
        const aggressorA = fa > fb;
        const k = (-rel - 1.5) * 0.09;
        A.shoveT = Math.max(A.shoveT, 0.2);
        B.shoveT = Math.max(B.shoveT, 0.2);
        emit(race, 'bump', { a: A.id, b: B.id, v: -rel });
        if (A.state === 'ride' && !A.finished && A.safeT <= 0)
          hurt(race, A, k * wa * 2 * (aggressorA ? 0.5 : 1), aggressorA ? -1 : B.id, -nx, -nz, 'bump');
        if (B.state === 'ride' && !B.finished && B.safeT <= 0)
          hurt(race, B, k * wb * 2 * (aggressorA ? 1 : 0.5), aggressorA ? A.id : -1, nx, nz, 'bump');
      }
    }
}

/** Advance the race by dt. inputs[id] is that rider's controls; returns the events of this step. */
export function stepRace(race, dt, inputs) {
  race.events.length = 0;
  if (race.phase === 'count') {
    race.countT -= dt;
    for (const r of race.riders) stepRider(race, r, inputs[r.id] || NONE, dt);
    if (race.countT <= 0) {
      race.phase = 'race';
      race.t = 0;
      emit(race, 'go', {});
      for (const r of race.riders) {
        // a flying start: pressed gallop within the last half second and still holding it
        if (r.urging && r.urgeAt >= 0 && r.urgeAt < C.flyWin) {
          r.boostT = 1.5;
          const v = 7;
          r.vx = Math.sin(r.yaw) * v;
          r.vz = Math.cos(r.yaw) * v;
          emit(race, 'boost', { id: r.id });
        }
      }
    }
    return race.events;
  }
  race.t += dt;
  if (race.phase === 'done') {
    // the race is decided; everyone carries on round so the world doesn't freeze behind the results
    for (const r of race.riders) stepRider(race, r, inputs[r.id] || NONE, dt);
    collide(race, dt);
    return race.events;
  }
  for (const r of race.riders) stepRider(race, r, inputs[r.id] || NONE, dt);
  collide(race, dt);
  // the race ends when everyone is in, or 30 s after the first human (or 60 s after the winner)
  const fin = race.riders.filter((r) => r.finished);
  const humanIn = race.riders.some((r) => r.human && r.finished);
  const firstT = fin.length ? Math.min(...fin.map((r) => r.time)) : Infinity;
  const humans = race.riders.filter((r) => r.human);
  const allHumansIn = humans.length > 0 && humans.every((r) => r.finished);
  if (
    fin.length === race.riders.length ||
    (allHumansIn && race.t > Math.max(...humans.map((r) => r.time)) + 12) ||
    (humanIn && race.t > firstT + 60) ||
    (!humans.length && race.t > firstT + 30) ||
    race.t > 900
  ) {
    race.phase = 'done';
    emit(race, 'done', {});
  }
  return race.events;
}
