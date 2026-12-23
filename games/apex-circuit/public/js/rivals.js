// The computer drivers: they follow the fastest line, brake where the car needs it, look for a way past, leave room
// for whoever is alongside, and now and then get a corner a little wrong. Same car, same physics as the player.
import { clamp, HALF } from './track.js';
import { CAR } from './car.js';

const L = CAR.a + CAR.b;

export function makeRival(car, { skill = 1, bold = 0.5, seed = 1 } = {}) {
  let r = seed * 7919;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  car.mind = {
    skill,
    bold, // how readily they go for a gap
    lane: 0, // metres off the line
    want: 0,
    sum: 0,
    slip: 1, // this corner's error
    zone: -1,
    react: 0.12 + rnd() * 0.22, // seconds to answer the lights
    calm: 0,
    still: 0,
    rnd,
    pace: 1, // set by the race
    side: 0,
  };
  return car;
}

/**
 * One decision. V: the speeds to carry (track.speeds). cars: everybody on track.
 */
export function think(c, dt, cars, V) {
  const { T, mind: m } = c;
  const { N, DS } = T;
  const sp = c.speed;
  const fx = Math.sin(c.yaw);
  const fz = Math.cos(c.yaw);
  const lx = fz;
  const lz = -fx;

  // a small error of their own for every stretch: brake a bit early or late, carry a bit more or less
  const zone = Math.floor((c.idx / N) * 14);
  if (zone !== m.zone) {
    m.zone = zone;
    m.slip = 1 + (m.rnd() - 0.55) * 0.028 + (m.rnd() < 0.05 ? 0.03 : 0);
  }
  const ahead = Math.round((sp * 0.09) / DS);
  let top = V[(c.idx + ahead) % N] * m.skill * m.slip * m.pace;

  /* the others */
  let want = 0;
  let room = null; // [least, most] lat this car may use because somebody is beside it
  const lineHere = T.line[c.idx];
  for (const o of cars) {
    if (o === c || o.gone) continue;
    const dx = o.x - c.x;
    const dz = o.z - c.z;
    const df = dx * fx + dz * fz;
    if (df < -9 || df > 60) continue;
    const dl = dx * lx + dz * lz;
    if (Math.abs(dl) > 9) continue;
    const gapLat = o.lat - c.lat;
    if (Math.abs(df) < 5.4) {
      // side by side: keep off
      const lim = gapLat > 0 ? [-9, o.lat - 2.35] : [o.lat + 2.35, 9];
      room = room ? [Math.max(room[0], lim[0]), Math.min(room[1], lim[1])] : lim;
      continue;
    }
    if (df <= 0) continue;
    const closing = sp - o.speed;
    const time = df / Math.max(2, closing);
    const near = df < 9 + sp * 0.32;
    if (near && (closing > 0.4 || df < 9 + sp * 0.12)) {
      // which side: the one with more room, better still the inside of the next corner
      const next = T.LK[(c.idx + Math.round((40 + sp) / DS)) % N];
      const left = HALF - 1 - o.lat;
      const right = HALF - 1 + o.lat;
      if (!m.side) m.side = left + (next > 0.002 ? 2.2 : 0) > right + (next < -0.002 ? 2.2 : 0) ? 1 : -1;
      if (m.side > 0 && left < 1.9) m.side = -1;
      else if (m.side < 0 && right < 1.9) m.side = 1;
      want = o.lat + m.side * (2.5 + 0.3 * (1 - m.bold)) - lineHere;
      m.calm = 0.9;
    }
    // never into the back of it
    if (Math.abs(gapLat) < 2.15 && (time < 1.1 || df < 7.5)) {
      const safe = o.speed + Math.max(-6, (df - 6.2) * (0.7 + m.bold * 0.5));
      top = Math.min(top, safe);
    }
  }
  m.calm -= dt;
  if (m.calm > 0) {
    if (want) m.want = want;
  } else {
    m.want = 0;
    m.side = 0;
  }
  const quick = sp > 45 ? 2.4 : 3.2;
  m.lane += clamp(m.want - m.lane, -quick * dt, quick * dt);

  /* steer for a point on the way ahead */
  const look = 5.5 + sp * 0.4;
  const j = (c.idx + Math.round(look / DS)) % N;
  const edge = HALF - 1.1;
  let to = clamp(T.line[j] + m.lane, -edge, edge);
  if (room) to = room[0] > room[1] ? (room[0] + room[1]) / 2 : clamp(to, room[0], room[1]);
  to = clamp(to, -edge - 0.3, edge + 0.3);
  const dx = T.PX[j] + T.LX[j] * to - c.x;
  const dz = T.PZ[j] + T.LZ[j] * to - c.z;
  const ahead1 = dx * fx + dz * fz;
  const left1 = dx * lx + dz * lz;
  const beta = sp > 3 ? Math.atan2(c.vL, Math.max(c.vF, 1)) : 0;
  const curve = (2 * Math.sin(Math.atan2(left1, ahead1) - beta)) / look;
  const most = 15 / Math.max(sp, 3);
  const turn = clamp(sp * curve, -most, most);
  const err = turn - c.w;
  m.sum = clamp(m.sum + err * dt * (sp > 4 ? 1.5 : 0), -0.12, 0.12);
  if (sp < 3) m.sum *= 0.9;
  c.steerTo = clamp(curve * (L + 0.0011 * sp * sp) + m.sum + err * 0.06, -0.55, 0.55);

  // off the fast line the corner is tighter: less speed
  const off = Math.abs(to - T.line[j]);
  top *= 1 - Math.min(0.07, off * 0.011);
  // drifting wide of where it wants to be: ease off until the front bites again
  const wide = Math.abs(c.lat - clamp(T.line[c.idx] + m.lane, -edge, edge)) - 0.9;
  if (wide > 0 && !room) top *= 1 - Math.min(0.16, wide * 0.06);
  if (Math.abs(c.lat) > HALF + 1.4) top = Math.min(top, 30);

  /* feet */
  const over = sp - top;
  if (over < -0.4) {
    c.thr = clamp(0.35 - over * 0.5, 0, 1);
    c.brk = 0;
  } else if (over > 0.5) {
    c.thr = 0;
    c.brk = clamp(over * 0.42, 0.12, 1);
  } else {
    c.thr = 0.35;
    c.brk = 0;
  }
  const g = Math.abs(c.ay) / 9.81;
  if (c.slide > 0.55) c.thr *= 0.55;
  if (g > 1.25 && sp < 35) c.thr = Math.min(c.thr, 0.75);
  c.hand = false;

  /* stuck */
  m.still = sp < 1.5 ? m.still + dt : 0;
  if (m.still > 3) {
    c.rescue();
    m.still = 0;
    m.sum = 0;
  }
}
