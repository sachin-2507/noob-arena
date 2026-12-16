// Computer riders. Each bot picks a lane, eases off before sharp bends, saves stamina for the end,
// times its jumps (well or badly, by skill), and picks fights with whoever is close.

import { C, jumpVy } from './sim.js';
import { TRACK_W, sdiff } from './course.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapA = (a) => {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
};

export const BOT_NAMES = [
  'Dusty Dan',
  'Calamity Kay',
  'Tumbleweed Tim',
  'Sundance Sue',
  'Buckaroo Bo',
  'Rowdy Rita',
  'Lasso Lou',
  'Mudlark Mo',
  'Biscuit Bill',
  'Prairie Pam',
];

/** Skill, temper and horse for a bot at a difficulty (0 easy, 1 normal, 2 hard). */
export function botStats(level, rng) {
  const L = level === 0 || level === 2 ? level : 1;
  return {
    skill: clamp([0.45, 0.68, 0.88][L] + (rng() - 0.5) * 0.2, 0.25, 0.97),
    aggro: clamp([0.35, 0.55, 0.75][L] + (rng() - 0.5) * 0.4, 0.1, 1),
    // the horse's class: easy bots ride slower horses; hard ones ride horses as quick as yours
    pace: [0.93, 0.965, 0.995][L] + (rng() - 0.5) * 0.02,
  };
}

function cornerAhead(c, s, from, to) {
  let k = 0;
  for (let q = from; q <= to; q += 3) k = Math.max(k, Math.abs(c.curv[c.index(s + q)]));
  return k;
}

export function botInput(race, r, dt, rng) {
  const c = race.course;
  const b =
    r.bot ||
    (r.bot = {
      lane: (rng() - 0.5) * 7,
      laneT: 2 + rng() * 4,
      fightT: rng() * 2,
      jumped: -1,
      jumpErr: 0,
      seen: new Set(),
      reserve: 0.25 + rng() * 0.2,
      dodge: 0,
    });
  const out = { steer: 0, urge: false, rein: false, jump: false, poke: false, kick: false, duck: false };
  if (r.state !== 'ride' || r.finished || race.phase !== 'race') {
    // at the line: the good ones nail the flying start
    if (race.phase === 'count' && race.countT < 0.35 + rng() * 0.1 && rng() < r.skill) out.urge = true;
    return out;
  }
  const v = Math.max(0, r.vx * Math.sin(r.yaw) + r.vz * Math.cos(r.yaw));

  // lane: wander now and then, cut the inside of bends, steer round riders ahead
  b.laneT -= dt;
  if (b.laneT <= 0) {
    b.lane = (rng() - 0.5) * 8;
    b.laneT = 3 + rng() * 5;
  }
  const bend = c.curv[c.index(r.s + 18)];
  let lane = b.lane + clamp(bend * 160, -3.5, 3.5);
  for (const o of race.riders) {
    if (o === r) continue;
    const ahead = sdiff(o.s, r.s, c.L);
    if (ahead > 0 && ahead < 9 && Math.abs(o.d - lane) < 2.2) {
      const want = r.aggro > 0.6 && o.state === 'ride' ? o.d + Math.sign(r.d - o.d || 1) * 2.2 : lane;
      lane = want === lane ? lane + (o.d > lane ? -2.6 : 2.6) : want;
    }
  }
  lane = clamp(lane, -TRACK_W / 2 + 1.5, TRACK_W / 2 - 1.5);

  // steer at a point ahead on that lane
  const look = 5 + v * 0.55;
  const i = c.index(r.s + look);
  const tx = c.px[i] + c.nx[i] * lane,
    tz = c.pz[i] + c.nz[i] * lane;
  const err = wrapA(Math.atan2(tx - r.x, tz - r.z) - r.yaw);
  out.steer = clamp(err * (2.2 + v * 0.08), -1, 1);
  // don't ask for more turn than the hooves can grip (sloppy riders do, and skid)
  const maxW = Math.min(C.turnLow, C.turnK / Math.max(1.5, v));
  const lim = ((C.grip[r.surface] || C.grip.dirt) * (1.08 - 0.3 * r.skill)) / Math.max(0.1, v * maxW);
  out.steer = clamp(out.steer, -lim, lim);
  if (r.wrongT > 0.5) out.steer = Math.sign(err) || 1;

  // speed: how fast can I take the bends coming up?
  const k = cornerAhead(c, r.s, 2, 10 + v * 1.6);
  const grip = C.grip[r.surface] || C.grip.dirt;
  const safe = Math.sqrt((grip * (0.72 + 0.22 * r.skill)) / Math.max(k, 1e-4));
  const lapsLeft = race.laps - r.prog / c.L;
  const sprint = lapsLeft < 0.4 + r.skill * 0.25;
  const wantGallop = r.stamina > (sprint ? 0.01 : b.reserve) || (r.stamina > 0.12 && b.urgeOn);
  b.urgeOn = wantGallop;
  out.urge = wantGallop && v < safe + 0.5;
  out.rein = v > safe + 2.5;

  // jumps: take off so the top of the leap is over the obstacle
  const nj = c.nextJump(r.s);
  if (nj.jump && nj.jump.id !== b.jumped && Math.abs(r.d) < TRACK_W / 2 + 1) {
    if (b.jumpFor !== nj.jump.id) {
      b.jumpFor = nj.jump.id;
      b.jumpErr = (rng() - 0.5) * 2 * (1 - r.skill) * 0.32; // seconds early or late
    }
    // take off so the top of the arc is over the fence: the arc peaks jumpVy / g seconds after take-off
    const apex = jumpVy(v) / C.g + b.jumpErr;
    if (nj.dist < Math.max(1, v * apex) && nj.dist < 20 && v > C.refuseV + 0.3) {
      out.jump = true;
      b.jumped = nj.jump.id;
      b.jumpAt = race.t;
    }
    if (nj.dist < 25) out.rein = false; // never brake into a fence
  }
  if (nj.jump && nj.jump.id === b.jumped && nj.dist > 30) b.jumped = -1;
  // refused or knocked back before the fence: have another go
  if (nj.jump && nj.jump.id === b.jumped && !r.air && race.t - b.jumpAt > 1.2 && nj.dist < 15) b.jumped = -1;

  // fighting
  b.fightT -= dt;
  let near = null,
    nd = 99;
  for (const o of race.riders) {
    if (o === r || o.state !== 'ride' || o.finished || o.safeT > 0) continue;
    const d = Math.hypot(o.x - r.x, o.z - r.z);
    if (d < nd) {
      nd = d;
      near = o;
    }
    // someone is winding up a poke at me: duck if I notice in time
    if (o.pokeT >= 0 && o.pokeTarget === r.id && !b.seen.has(o.id * 1000 + o.pokeSeq)) {
      b.seen.add(o.id * 1000 + o.pokeSeq);
      if (rng() < r.skill * 0.75) b.dodge = 0.08 + rng() * 0.12;
    }
  }
  if (b.dodge > 0) {
    b.dodge -= dt;
    if (b.dodge <= 0) out.duck = true;
  }
  if (b.seen.size > 200) b.seen.clear();
  // nobody swings in the first few seconds: the start is about the start
  if (near && b.fightT <= 0 && race.t > 4) {
    const rx = near.x - r.x,
      rz = near.z - r.z;
    const f = rx * Math.sin(r.yaw) + rz * Math.cos(r.yaw);
    const l = rx * Math.cos(r.yaw) - rz * Math.sin(r.yaw);
    const aim = near.human ? 1 : 0.8; // bots like picking on you a bit more
    if (nd < C.kickReach - 0.3 && Math.abs(l) > 0.6 && Math.abs(f) < 1.5 && rng() < r.aggro * aim) {
      out.kick = true;
      b.fightT = 1.2 + rng() * (2.5 - r.aggro * 1.5);
    } else if (nd < C.pokeReach - 0.4 && f > -0.8 && rng() < r.aggro * aim) {
      out.poke = true;
      b.fightT = 0.9 + rng() * (2.2 - r.aggro * 1.4);
    } else b.fightT = 0.3 + rng() * 0.6;
  }
  return out;
}

/** A small seeded random generator, so tests can replay a race. */
export function rngFrom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}
