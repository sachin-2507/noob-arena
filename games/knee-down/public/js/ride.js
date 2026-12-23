// How a rider and a bike get round a circuit: the player's bike (every force worked out), the computer riders (who
// follow the racing line at the speed they dare), and what happens to grip on kerbs, grass and gravel.
// Pure maths (no DOM, no Three.js), so whole races can be run in the tests.
import { HW, DIFFS } from './data.js';
import {
  G,
  GEARS,
  rpmAt,
  bestGear,
  thrust,
  braking,
  cornering,
  drag,
  left,
  leanLimit,
  speedProfile,
} from './phys.js';
import { smooth } from './track.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const PI = Math.PI;
export const RAD = PI / 180;

/** Riding aids. 2: brakes and steers with you and never drops the bike; 1: traction control and ABS; 0: nothing. */
export const AIDS = [
  { id: 'pro', name: 'Pro', follow: 0, brake: 0 },
  { id: 'sport', name: 'Sport', follow: 0.35, brake: 0 },
  { id: 'full', name: 'Full', follow: 0.8, brake: 1 },
];
/** Grip and pull of what is under the wheels: road, kerb, asphalt run-off, grass, gravel. */
const UNDER = [
  { grip: 1, slow: 0 },
  { grip: 0.95, slow: 0 },
  { grip: 0.96, slow: 0 },
  { grip: 0.36, slow: 2.2 },
  { grip: 0.42, slow: 8.5 },
];

export function newBody(o = {}) {
  return {
    d: 0,
    x: 0, // metres right of the middle
    u: 0, // speed, m/s
    psi: 0, // where it points, from the way the road goes (+ = right)
    lean: 0, // + = to the right
    leanV: 0,
    gas: 0,
    brake: 0,
    tuck: 0, // down behind the screen
    wh: 0, // front wheel up (rad)
    whV: 0,
    stop: 0, // back wheel up (rad)
    slide: 0, // back wheel out to the side (rad, + = tail to the left)
    slideV: 0,
    shake: 0, // handlebars slapping from side to side, 0..1
    risk: 0, // 1 = the tyres let go
    gear: 0,
    rpm: 5000,
    cut: 0,
    heat: 0.55,
    wear: 0,
    hold: 1,
    aLong: 0,
    aLat: 0,
    under: 0,
    draft: 0,
    low: 0, // ride height device squatting, 0..1
    lowOn: false,
    sd: 0,
    crash: null,
    ...o,
  };
}

/** Tyres: cold ones hold less, tired ones too. */
function tyres(r, dt) {
  const T = r.tyre || { grip: 1, wear: 1, warm: 1 };
  const work = (Math.abs(r.aLat) + Math.abs(r.aLong)) / 15;
  const want = clamp(0.35 + work * 0.75, 0, 1);
  r.heat = damp(r.heat, want, (want > r.heat ? 0.055 : 0.012) / T.warm, dt);
  if (r.under < 3) r.wear = Math.min(1, r.wear + dt * 0.0016 * T.wear * work * (1 + Math.abs(r.slide) * 6));
  r.hold = T.grip * (0.93 + 0.07 * smooth(0.35, 0.72, r.heat)) * (1 - 0.075 * smooth(0.25, 1, r.wear));
}

/**
 * One step of the player's bike. c: { steer -1..1, gas 0..1, brake 0..1, low (button), up, down (gears) }.
 * w: { path, aids (0..2), digital (steering comes from keys or buttons), manual }. Returns 'low' | 'high' | 'wall' when
 * the ride has just ended on the ground, else null.
 */
export function rideStep(r, dt, c, w) {
  const { path } = w;
  const b = r.ph;
  const aid = AIDS[w.aids];
  const i = path.idx(r.d);
  const at = path.at(r.d, (r.at = r.at || {}));
  tyres(r, dt);
  r.under = path.under(i, r.x);
  const S = UNDER[r.under];
  const hold = r.hold * S.grip;
  const u = r.u;

  /* ---------- hands ---------- */
  let gas = clamp(c.gas, 0, 1);
  let brake = clamp(c.brake, 0, 1);
  if (brake > 0.05) gas = 0;
  if (aid.brake) {
    // brake help: look as far ahead as it takes to stop, and slow down for what is there
    const far = (u * u) / 17 + 25;
    let need = 0;
    for (let s = 4; s < far; s += 7) {
      const v = w.safe[path.idx(r.d + s)];
      if (v < u) need = Math.max(need, (u * u - v * v) / (2 * Math.max(1, s - u * 0.05)));
    }
    if (need > 8.6) brake = Math.max(brake, clamp((need - 6.5) / 6.5, 0, 1));
    if (need > 6.5) gas = Math.min(gas, clamp((8.6 - need) / 2.1, 0, 1));
    if (brake > 0.05) gas = 0;
  }
  r.gas = damp(r.gas, gas, gas > r.gas ? 9 : 22, dt);
  r.brake = damp(r.brake, brake, 13, dt);

  /* ---------- lean ---------- */
  const lim = leanLimit(u, b, hold);
  const top = lim * (w.aids ? 0.975 : 1.05);
  // what the road ahead asks for
  const k = at.k / Math.max(0.5, 1 - at.k * r.x);
  const ahead = path.at(r.d + u * 0.32, (r.at2 = r.at2 || {}));
  const kf = Math.abs(ahead.k) > Math.abs(k) ? ahead.k : k * 0.5 + ahead.k * 0.5;
  const follow = clamp(Math.atan((u * u * kf) / G), -top, top);
  let want;
  const s = clamp(c.steer, -1, 1);
  if (w.aids && w.digital) {
    // keys are all or nothing: full over means what this bend needs and a bit more, not the edge of the tyre
    const base = Math.min(top, 0.3 + 0.32 * smooth(70, 18, u));
    const same = s * follow > 0;
    want = s * Math.min(top, same ? Math.max(base, Math.abs(follow) * 1.28 + 0.07) : base);
  } else want = s * top;
  if (aid.follow) {
    want += follow * aid.follow * (1 - Math.abs(s) * 0.6);
    // and point it back down the road when nobody steers
    if (w.aids === 2) want -= clamp(r.psi * u * 0.09, -0.3, 0.3) * (1 - Math.abs(s));
    else want -= clamp(r.psi * u * 0.045, -0.12, 0.12) * (1 - Math.abs(s));
  }
  want = clamp(want, -top, top);
  // the faster the wheels spin the more they want to stay upright; braking stands the bike up
  const quick = b.roll * (3.1 - 1.35 * Math.min(1, u / 95)) * (1 - 0.2 * r.brake);
  const wn = 8.6 * b.roll;
  r.leanV += ((want - r.lean) * wn * wn - 1.9 * wn * r.leanV) * dt;
  r.leanV = clamp(r.leanV, -quick, quick);
  r.lean += r.leanV * dt;

  /* ---------- speeding up and slowing down ---------- */
  if (w.manual) {
    if (c.up && r.gear < 5) (r.gear++, (r.cut = 0.035));
    if (c.down && r.gear > 0 && u < GEARS[r.gear - 1] * 1.02) (r.gear--, (r.cut = 0.03));
  } else {
    const g = bestGear(u, r.gear, r.brake > 0.1);
    if (g !== r.gear) ((r.cut = 0.03), (r.gear = g));
  }
  r.cut = Math.max(0, r.cut - dt);
  const tuckT = r.gas > 0.6 && Math.abs(r.lean) < 0.42 && u > 32 ? 1 : 0;
  r.tuck = damp(r.tuck, tuckT, tuckT ? 3.2 : 9, dt);
  // the ride height device: the back of the bike squats for the drive out of a corner, and pops up under braking
  if (c.low && !r.lowHeld && u < 62) r.lowOn = true;
  r.lowHeld = !!c.low;
  if (r.brake > 0.15 || u > 72) r.lowOn = false;
  r.low = damp(r.low, r.lowOn ? 1 : 0, 7, dt);

  const latMax = cornering(u, b, hold);
  const latAsk = G * Math.tan(r.lean);
  const share = Math.min(1, Math.abs(latAsk) / latMax);
  const free = left(share * 0.97);
  let push = r.cut > 0 ? 0 : thrust(u, b, { gear: r.gear, low: r.low }) * b.drive * r.gas;
  if (r.bog > 0) {
    r.bog -= dt;
    push *= 0.35;
  }
  const rear = 12.2 * hold * free; // what the back tyre can put down now
  if (w.aids) {
    r.spin = push > rear ? clamp((push - rear) / 6, 0, 1) : 0;
    push = Math.min(push, rear);
  } else r.spin = clamp((push / Math.max(0.5, rear) - 0.9) * 1.6, 0, 1);
  let stopping = braking(u, b) * r.brake;
  const front = braking(u, b) * hold * free;
  let over = 0; // how far past the front tyre's grip
  if (w.aids) stopping = Math.min(stopping, front * 0.98 + 0.4);
  else if (stopping > front) {
    over = stopping / Math.max(0.8, front) - 1;
    stopping = front;
  }
  const engine = r.gas < 0.05 && r.brake < 0.05 ? 1.3 * Math.min(1, u / 20) : 0; // shut off, the engine holds you back
  const air = drag(u, b, r.tuck, r.draft);
  const soft = S.slow * Math.min(1, u / 5) * (r.under === 4 ? 1 + u * 0.012 : 1);
  r.aLong = push * (S.grip < 0.5 ? 0.6 : 1) - stopping - engine - air - soft - G * path.GR[i];
  r.u = Math.max(0, u + r.aLong * dt);
  if (r.u < 0.6 && r.gas < 0.05) r.u = 0;

  /* ---------- sliding ---------- */
  // too much throttle: the back comes round. Shut it hard now and the tyre bites: that is a highside
  let fall = null;
  if (!w.aids) {
    const go = r.spin * (0.3 + Math.abs(r.lean)) * Math.sign(r.lean || 1);
    r.slideV += (go * 5.2 - r.slide * 26 - r.slideV * 7) * dt;
    r.slide += r.slideV * dt;
    if (Math.abs(r.slide) > 0.17 && r.gas < 0.25 && Math.abs(r.lean) > 0.45 && u > 16) fall = 'high';
    else if (Math.abs(r.slide) > 0.34) fall = 'low';
  } else {
    const go = r.spin * Math.abs(r.lean) * Math.sign(r.lean || 1) * 0.085;
    r.slide = damp(r.slide, go + (r.brake > 0.5 && Math.abs(r.lean) > 0.25 ? -r.lean * 0.05 : 0), 7, dt);
  }
  // leaning further than the tyres hold: the front washes out
  let aLat = latAsk;
  const past = Math.abs(latAsk) / latMax - 1;
  if (past > 0) aLat = Math.sign(latAsk) * latMax * 0.97;
  let worry = 0;
  if (w.aids === 0)
    worry =
      Math.max(0, past - 0.035) * 8 + Math.max(0, over - 0.09) * 6.5 * smooth(0.2, 0.6, Math.abs(r.lean));
  if (r.under >= 3) {
    // no lean angle on grass, and gravel wants to throw you
    const ok = r.under === 3 ? 0.36 : 0.26;
    worry += Math.max(0, Math.abs(r.lean) - ok) * (w.aids === 2 ? 0 : 5);
    if (r.under === 4 && u > 45 && w.aids < 2) worry += (u - 45) * 0.022;
  }
  r.risk = clamp(r.risk + (worry - 0.9) * dt * (worry > 0 ? 1.6 : 1), 0, 1.01);
  if (r.risk >= 1) fall = 'low';
  r.aLat = aLat;

  /* ---------- where that takes you ---------- */
  const yaw = aLat / Math.max(3, r.u);
  const sp = Math.max(0.3, 1 - at.k * r.x);
  r.sd = (r.u * Math.cos(r.psi)) / sp;
  r.psi += (yaw - at.k * r.sd) * dt;
  if (r.psi > PI) r.psi -= 2 * PI;
  if (r.psi < -PI) r.psi += 2 * PI;
  r.d += r.sd * dt;
  r.x += r.u * Math.sin(r.psi) * dt;
  // the wall: air fence and tyres. A graze straightens you up, more than that and you are off
  const wall = path.face(i, r.x < 0 ? -1 : 1) - 0.45;
  if (Math.abs(r.x) > wall) {
    const sg = Math.sign(r.x);
    const vn = r.u * Math.sin(r.psi) * sg;
    r.x = sg * wall;
    if (vn > (w.aids === 2 ? 13 : 7)) fall = 'wall';
    else if (vn > 0) {
      r.hitWall = vn;
      r.psi = -sg * Math.min(0.12, Math.abs(r.psi) * 0.35);
      r.u *= clamp(1 - vn * 0.045, 0.5, 0.98);
      r.lean *= 0.3;
    }
  }
  shapes(r, dt, path, i);
  r.rpm = damp(r.rpm, rpmAt(r.u, r.gear) * (1 + r.spin * 0.06), 26, dt);
  return fall;
}

/** The front wheel up, the back wheel up, the bars shaking: how the bike sits, for the eye (and for the camera). */
function shapes(r, dt, path, i) {
  const M = path.M;
  const u = r.u;
  // over a crest at speed the road falls away and the bike goes light
  const j = (i + Math.round(12 / path.ds)) % M;
  const crest = clamp((-(path.GR[j] - path.GR[i]) / 12) * u * u, 0, 9) / G;
  const up = 1 - Math.min(1, Math.abs(r.lean) / 0.9);
  const pull = r.aLong + 0.4;
  let wh = 0;
  if (r.gas > 0.6 && u > 7)
    wh =
      clamp((pull / (G * 1.02) - 0.62) * 0.5, 0, 0.24) * up * (1 - 0.65 * (r.low || 0)) + crest * 0.32 * up;
  wh *= r.aids === 0 ? 1.3 : 1;
  r.whV += ((Math.min(wh, 0.34) - r.wh) * 34 - r.whV * 8.5) * dt;
  r.wh = Math.max(0, r.wh + r.whV * dt);
  if (r.wh === 0 && r.whV < 0) r.whV = 0;
  const st = r.brake > 0.88 && u > 24 ? smooth(0.88, 1, r.brake) * 0.055 * up : 0;
  r.stop = damp(r.stop, st, 6, dt);
  // on a kerb or off the road at speed, and hard on the gas over bumps, the bars slap
  const jolt =
    r.under === 1 ? 0.35 : r.under === 3 ? 0.55 : r.under === 4 ? 0.9 : crest > 0.25 && r.gas > 0.7 ? 0.5 : 0;
  r.shake = damp(r.shake, jolt * Math.min(1, u / 45), jolt ? 9 : 3.5, dt);
}

/* ================================ computer riders ================================ */
/** Speeds round the lap for a level of courage: what the riders of a race aim for. */
export const pace = (path, diff) => {
  const D = DIFFS[diff] || DIFFS.normal;
  return speedProfile({ LK: path.LK, M: path.M, ds: path.ds, GR: path.GR, skill: D.grip, brake: D.brake });
};
/** What the brake help thinks is a safe speed: the racing line's own, with a margin. */
export const safeSpeeds = (path) =>
  speedProfile({ LK: path.LK, M: path.M, ds: path.ds, GR: path.GR, skill: 0.8, brake: 0.85 });

/**
 * One step of a computer rider. w: { path, pace (speeds), D (difficulty), riders (everyone), rnd, t, slow (after the flag) }.
 * They hold the racing line plus an offset of their own, look for a way past whoever is in front, and now and then
 * get a corner wrong. Returns 'low' when one goes down.
 */
export function botStep(r, dt, w) {
  const { path, D } = w;
  const { M, ds } = path;
  const i = path.idx(r.d);
  const b = r.ph;
  tyres(r, dt);
  r.under = path.under(i, r.x);
  const u = r.u;
  let fall = null;

  /* a corner coming up: now and then a rider gets it wrong */
  const c = path.corners[r.cn % path.corners.length];
  const toC = (((c.a * ds - (((r.d % path.L) + path.L) % path.L)) % path.L) + path.L) % path.L;
  if (toC > path.L - 40 || r.cnWas === undefined) {
    if (r.cnWas !== r.cn) {
      r.cnWas = r.cn;
      if (w.t > 6 && !w.slow && w.rnd() < D.slip * (r.nerve || 1)) {
        if (w.rnd() < D.crash && c.turn > 0.6) r.fallAt = r.d + c.n * (0.25 + w.rnd() * 0.3);
        else r.wide = { t: 1.4 + w.rnd(), side: -c.side, by: 1.8 + w.rnd() * 2.4 };
      }
    }
    if (toC < path.L - 10 && toC > path.L - 40) r.cn++;
  }
  if (r.fallAt && r.d > r.fallAt) {
    r.fallAt = 0;
    if (u > 18) fall = 'low';
  }

  /* the way past */
  let limit = 200;
  let offT = r.bias || 0;
  const near = path.line[i];
  let block = null;
  let gapB = 1e9;
  for (const o of w.riders) {
    if (o === r || o.gone) continue;
    let gap = o.d - r.d;
    gap -= Math.round(gap / path.L) * path.L;
    if (o.crash) {
      // someone sliding along the road: steer well clear, and shut off if there is no way
      const cx = o.crash.x ?? o.x;
      if (gap > 0 && gap < 18 + u * 1.5 && Math.abs(cx) < HW + 1) {
        const way = cx > near ? -1 : 1;
        offT = clamp(cx + way * 3 - near, -HW * 2, HW * 2);
        limit = Math.min(limit, u - 0.5);
      }
      continue;
    }
    if (gap > 0.3 && gap < 4 + u * 0.75 && gap < gapB) {
      gapB = gap;
      block = o;
    }
  }
  const bend =
    Math.abs(path.LK[i]) > 1 / 260 || Math.abs(path.LK[(i + Math.round((u * 0.7) / ds)) % M]) > 1 / 260;
  if (block) {
    const shut = u - block.u; // closing speed
    const side = Math.abs(block.x - r.x);
    if (side < 1.5) {
      // tuck into the wake on a straight, pull out late; dive inside into a corner if it is on
      const keen = (r.pass = r.pass > 0 ? r.pass - dt : 0) > 0;
      const inside = Math.sign(path.LK[(i + Math.round((u * 1.1) / ds)) % M]) || (block.x > 0 ? -1 : 1);
      if (!keen && (shut > 0.4 || gapB < 6) && w.rnd() < dt * (0.7 + 2.8 * D.race)) {
        r.pass = 1.6 + w.rnd() * 1.2;
        r.passSide = Math.abs(block.x + inside * 1.7) < HW - 0.8 ? inside : -inside;
      }
      if (r.pass > 0) offT = block.x + r.passSide * 1.75 - near;
      const room = gapB - 2.3;
      if (side < 0.95 && room < 9) limit = Math.min(limit, block.u + Math.max(-7, room * 1.1));
    } else if (r.pass > 0) offT = r.x - near; // alongside: hold it there
  } else if (r.pass > 0) r.pass -= dt * 0.5;
  // room for whoever is alongside
  for (const o of w.riders) {
    if (o === r || o.crash || o.gone) continue;
    let gap = o.d - r.d;
    gap -= Math.round(gap / path.L) * path.L;
    if (Math.abs(gap) < 2.6) {
      const dx = r.x - o.x;
      if (Math.abs(dx) < 1.35) offT += (dx >= 0 ? 1 : -1) * (1.4 - Math.abs(dx)) * 1.1;
    }
  }
  if (r.wide && (r.wide.t -= dt) > 0) {
    offT = r.wide.side * r.wide.by;
    limit = Math.min(limit, w.pace[i] * 0.94);
  }
  // the grid comes together over the first straight
  if (r.lane !== undefined) {
    const k = smooth(60, 330, r.d);
    offT = (r.lane - near) * (1 - k) + offT * k;
    if (k >= 1) delete r.lane;
  }
  const edge = HW + 0.55;
  offT = clamp(near + offT, -edge, edge) - near;
  const rate = bend ? 2.6 : 3.6;
  r.offV = r.offV || 0;
  r.offV += clamp((offT - r.off) * 5.5 - r.offV * 4.4, -9, 9) * dt;
  r.offV = clamp(r.offV, -rate, rate);
  r.off += r.offV * dt;

  /* speed */
  const look = (i + Math.round((u * 0.1) / ds)) % M;
  const own = (r.pace || 1) * (1 - Math.min(0.05, Math.abs(r.off) * 0.011) * (bend ? 1 : 0));
  let goal = w.slow ? Math.min(46, w.pace[look] * 0.62) : w.pace[look] * own;
  // on a straight the bike sets the limit, not the plan
  if (!w.slow && w.pace[look] > 60 && w.pace[(look + 20) % M] >= w.pace[look]) goal += 7 * D.drive;
  goal = Math.min(goal, limit);
  const gear = (r.gear = bestGear(u, r.gear, r.brake > 0.1));
  let a;
  if (goal > u) {
    const share = Math.min(1, Math.abs(r.aLat) / cornering(u, b));
    const max = Math.min(thrust(u, b, { gear, low: r.low }) * b.drive, 11.6 * left(share * 0.95)) * D.drive;
    r.gas = damp(r.gas, clamp((goal - u) * 0.9 + 0.35, 0, 1), 9, dt);
    r.brake = damp(r.brake, 0, 14, dt);
    a = max * r.gas - drag(u, b, r.tuck, r.draft) - G * path.GR[i];
    if (r.bog > 0) ((r.bog -= dt), (a *= 0.3));
  } else {
    const need = (u - goal) * 7;
    const max = braking(u, b) * 1.04 + drag(u, b, 0);
    a = -Math.min(max, need);
    r.gas = damp(r.gas, 0, 20, dt);
    r.brake = damp(r.brake, clamp(need / max, 0, 1), 10, dt);
  }
  r.low = damp(r.low, r.gas > 0.6 && u < 62 && Math.abs(r.lean) < 0.7 ? 1 : 0, 4, dt);
  r.aLong = a;
  r.u = Math.max(0, u + a * dt);
  const tuckT = r.gas > 0.6 && Math.abs(r.lean) < 0.4 && u > 32 ? 1 : 0;
  r.tuck = damp(r.tuck, tuckT, tuckT ? 3 : 8, dt);

  /* along the line, leaning as the bend and the speed ask */
  const at = path.at(r.d, (r.at = r.at || {}));
  const slope = (path.line[(i + 2) % M] - path.line[(i - 2 + M) % M]) / (4 * ds);
  const sp = Math.max(0.3, 1 - at.k * r.x);
  r.sd = r.u / Math.sqrt(sp * sp + slope * slope);
  r.d += r.sd * dt;
  const next = path.at(r.d, r.at);
  r.x = next.line + r.off;
  r.psi = damp(r.psi, Math.atan(slope / sp) + Math.atan2(r.offV, Math.max(6, r.u)), 16, dt);
  const lead = path.LK[(i + Math.round((r.u * 0.17) / ds)) % M];
  const want = clamp(
    Math.atan((r.u * r.u * lead) / G) +
      clamp(((offT - r.off) * 5.5 - r.offV * 4.4) / G, -0.28, 0.28) * Math.min(1, r.u / 20),
    -1.12,
    1.12,
  );
  r.leanV += ((want - r.lean) * 74 - 16.5 * r.leanV) * dt;
  r.leanV = clamp(r.leanV, -2.8, 2.8);
  r.lean += r.leanV * dt;
  r.aLat = r.u * r.u * path.LK[i];
  r.spin = r.gas > 0.8 && Math.abs(r.lean) > 0.5 ? 0.5 : 0;
  r.slide = damp(r.slide, r.spin * r.lean * 0.09 - (r.brake > 0.5 ? r.lean * 0.05 : 0), 6, dt);
  shapes(r, dt, path, i);
  r.rpm = damp(r.rpm, rpmAt(r.u, r.gear), 24, dt);
  return fall;
}

/** How deep in someone's wake a rider is, 0..1. */
export function wake(r, riders, L) {
  let best = 0;
  if (r.u < 35) return 0;
  for (const o of riders) {
    if (o === r || o.gone || o.crash) continue;
    let gap = o.d - r.d;
    gap -= Math.round(gap / L) * L;
    if (gap < 1.5 || gap > 34) continue;
    const side = Math.abs(o.x - r.x);
    if (side > 1.7) continue;
    best = Math.max(best, (1 - side / 1.7) * smooth(34, 7, gap));
  }
  return best;
}

/** A pretend player for the tests and the ?debug autopilot: steers a real bike down the racing line. */
export function autopilot(r, w, out, skill = 0.9) {
  const { path } = w;
  const look = 6 + r.u * 0.42;
  const a = path.at(r.d + look, {});
  const x = r.x + Math.sin(r.psi) * look;
  const err = a.line - x;
  // the curve that brings it there, as a lean
  const k = path.at(r.d + r.u * 0.18, {}).lk + (2 * err) / (look * look);
  const lean = Math.atan((r.u * r.u * k) / G);
  out.steer = clamp(lean / Math.max(0.05, leanLimit(r.u, r.ph, r.hold) * (w.aids ? 0.975 : 1.05)), -1, 1);
  const i = path.idx(r.d + r.u * 0.08);
  const v = w.plan[i] * skill ** 0.5;
  out.gas = r.u < v - 0.4 ? clamp((v - r.u) * 0.6, 0, 1) : 0;
  out.brake = r.u > v + 0.3 ? clamp((r.u - v) * 0.55, 0, 1) : 0;
  out.low = r.u < 55 && out.gas > 0.5;
  return out;
}
