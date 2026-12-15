// Run with `npm test` from the repository root.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACKS,
  THEMES,
  JETS,
  PARTS,
  MAX_LVL,
  upgradeCost,
  jetStats,
  jetPhysics,
  raceReward,
  ordinal,
  DIFFS,
  STYLES,
} from '../public/js/data.js';
import { buildPath, trackProblems, crestLimits } from '../public/js/track.js';
import {
  tiltRoll,
  tiltSteer,
  fmtTime,
  standings,
  cleanCode,
  cleanName,
  newCode,
  placeOf,
  spring,
  yawCap,
  startGrade,
  wobble,
  passSide,
  aiYawLimit,
  closingDecel,
  lapGap,
  damp,
} from '../public/js/logic.js';

const near = (a, b, eps = 0.01) => Math.abs(a - b) < eps;

test('every track is a clean loop: no overlaps, no impossible corners, room for tunnels', () => {
  for (const t of TRACKS) {
    const p = buildPath(t);
    assert.deepEqual(trackProblems(p), [], t.id);
    assert.ok(p.L > 2000 && p.L < 4500, `${t.id} length ${p.L}`);
    assert.ok(THEMES[t.theme], `${t.id} theme`);
    assert.ok(p.tunnels.length >= 1, `${t.id} has a tunnel`);
    assert.ok(p.elev.length >= 1, `${t.id} has a bridge`);
  }
});

test('track path: closed, evenly spaced, side vector is to the right of travel', () => {
  const p = buildPath(TRACKS[0]);
  assert.ok(near(p.X[0], p.X[p.M]) && near(p.Z[0], p.Z[p.M]));
  for (let i = 1; i < p.M; i += 97) {
    const step = Math.hypot(p.X[i] - p.X[i - 1], p.Z[i] - p.Z[i - 1]);
    assert.ok(Math.abs(step - p.ds) < 0.05, `step ${step} vs ${p.ds}`);
    // right = forward × up, so (forward.x, forward.z) turned clockwise seen from above (x right, z down)
    assert.ok(near(p.SX[i], -p.TZ[i] / Math.hypot(p.TX[i], p.TZ[i]), 1e-3));
  }
  const a = p.at(p.L * 2.5),
    b = p.at(p.L * 0.5);
  assert.ok(near(a.x, b.x) && near(a.z, b.z), 'at() wraps laps');
  // pads and coins land on the road
  for (const c of p.coins) assert.ok(Math.abs(c.lane) <= 0.6 && c.s >= 0 && c.s < p.L);
});

test('tilt steering: turning the device right steers right, in every way of holding it', () => {
  assert.ok(near(tiltRoll(0, 0, 0), 0)); // flat on a table
  assert.ok(near(tiltRoll(0, 20, 0), 20)); // portrait, right edge tipped down
  assert.ok(near(tiltRoll(0, -90, 90), 0)); // landscape, upright like a wheel
  assert.ok(near(tiltRoll(20, -90, 90), 20)); // ...turned 20° to the right
  assert.ok(near(tiltRoll(-20, -90, 90), -20)); // ...and to the left
  assert.ok(near(tiltRoll(-20, 90, 270), 20)); // other landscape, turned right
  assert.ok(near(tiltRoll(45, -60, 90), tiltRoll(45, -60, 90))); // stable
  assert.equal(tiltSteer(1, 0, 1), 0); // dead zone
  assert.equal(tiltSteer(90, 0, 1), 1);
  assert.equal(tiltSteer(-90, 0, 1), -1);
  assert.ok(tiltSteer(15, 0, 1) > 0 && tiltSteer(15, 0, 1) < 1);
  assert.ok(tiltSteer(15, 0, 2) > tiltSteer(15, 0, 1), 'more sensitive = more steering');
  assert.ok(near(tiltSteer(25, 10, 1), tiltSteer(15, 0, 1)), 'centre offset');
  assert.equal(tiltSteer(15, 0, 1, true), -tiltSteer(15, 0, 1));
});

test('jets, upgrades and rewards', () => {
  assert.equal(JETS[0].cost, 0);
  for (let i = 1; i < JETS.length; i++) assert.ok(JETS[i].cost > JETS[i - 1].cost);
  for (let l = 1; l < MAX_LVL; l++) assert.ok(upgradeCost(0, l) > upgradeCost(0, l - 1));
  assert.ok(upgradeCost(4, 0) > upgradeCost(0, 0));
  const full = Object.fromEntries(PARTS.map((p) => [p.id, MAX_LVL]));
  const st = jetStats(JETS[0], full);
  assert.ok(near(st.speed, JETS[0].stats.speed + 3));
  const a = jetPhysics(jetStats(JETS[0])),
    b = jetPhysics(st);
  assert.ok(b.top > a.top && b.accel > a.accel && b.steer > a.steer && b.boostCap > a.boostCap);
  const win = raceReward({ place: 1, laps: 3, diff: 'normal', pickups: 4, perfect: true, record: true });
  assert.equal(win.total, 400 + 40 + 50 + 100);
  assert.ok(
    raceReward({ place: 1, laps: 3, diff: 'hard' }).total >
      raceReward({ place: 1, laps: 3, diff: 'easy' }).total,
  );
  assert.ok(raceReward({ place: 6, laps: 3, diff: 'normal' }).total > 0);
  assert.equal(ordinal(1), '1st');
  assert.equal(ordinal(2), '2nd');
  assert.equal(ordinal(3), '3rd');
  assert.equal(ordinal(11), '11th');
  for (const t of TRACKS.slice(1)) assert.ok(t.cost > 0);
});

test('helpers', () => {
  assert.equal(fmtTime(83.4567), '1:23.457');
  assert.equal(fmtTime(5), '0:05.000');
  const order = standings([
    { id: 'a', d: 100 },
    { id: 'b', d: 300 },
    { id: 'c', d: 50, done: true, finishTime: 70 },
    { id: 'd', d: 60, done: true, finishTime: 65 },
  ]).map((r) => r.id);
  assert.deepEqual(order, ['d', 'c', 'b', 'a']);
  assert.equal(cleanCode(' ab-c 12 '), 'ABC12');
  assert.equal(cleanName('<b>Zed</b>!!'), 'bZedb');
  assert.match(newCode(), /^[A-Z0-9]{5}$/);
});

test('race helpers: place, starts, pass side', () => {
  const rs = [
    { id: 'a', d: 100 },
    { id: 'b', d: 300 },
    { id: 'c', d: 50, done: true, finishTime: 70 },
    { id: 'd', d: 60, done: true, finishTime: 65 },
  ];
  const order = standings(rs);
  for (const r of rs) assert.equal(placeOf(rs, r), order.indexOf(r) + 1, r.id);
  assert.equal(startGrade(0.1, true), 'early');
  assert.equal(startGrade(-1, false), null);
  assert.equal(startGrade(0.2, false), 'perfect');
  assert.equal(startGrade(0.5, false), 'good');
  assert.equal(startGrade(0.9, false), null);
  // pass on the inside of the next bend when there is room, else on the roomier side
  assert.equal(passSide(0, 0.01), 1);
  assert.equal(passSide(0, -0.01), -1);
  assert.equal(passSide(0.6, 0.01), -1, 'no room on the inside');
  assert.equal(passSide(-0.5, 0), 1);
  assert.equal(passSide(0.5, 0), -1);
});

test('camera helpers are frame-rate independent', () => {
  // a spring released from 1 ends in the same place whatever the frame rate
  const run = (fps) => {
    const s = { x: 1, v: 0 };
    for (let i = 0; i < fps * 0.3; i++) spring(s, 0, 110, 0.45, 1 / fps);
    return s.x;
  };
  assert.ok(Math.abs(run(30) - run(144)) < 0.01, `${run(30)} vs ${run(144)}`);
  const s = { x: 1, v: 0 };
  for (let i = 0; i < 120; i++) spring(s, 0, 110, 0.45, 1 / 60);
  assert.ok(Math.abs(s.x) < 0.01 && Math.abs(s.v) < 0.1, 'settles');
  // exponential damping: two half steps = one whole step
  assert.ok(near(damp(damp(10, 0, 4, 1 / 60), 0, 4, 1 / 60), damp(10, 0, 4, 1 / 30), 1e-9));
  for (let t = 0; t < 5; t += 0.013) assert.ok(Math.abs(wobble(t, 3)) <= 1);
});

test('handling helpers: yaw limits and closing speed', () => {
  // full lock never asks for much more turn than the pads can hold at speed, but slow jets can still turn
  const lat = 9.81 * 6;
  for (const u of [40, 60, 90, 120]) assert.ok(yawCap(u, 2, lat, 1.3) * u <= lat * 1.3 + 1e-9, `u=${u}`);
  assert.ok(yawCap(5, 2, lat) > 0.45 && yawCap(5, 2, lat) < 2);
  assert.ok(yawCap(0, 2, lat) >= 0.45);
  assert.ok(near(aiYawLimit(60, lat) * 60, lat, 1e-9));
  assert.ok(aiYawLimit(0, lat) < Infinity);
  assert.equal(closingDecel(-3, 10), 0, 'pulling away');
  assert.ok(near(closingDecel(10, 10), 5));
  assert.ok(closingDecel(10, 0) <= 100, 'no division by zero');
  assert.ok(closingDecel(20, 10) > closingDecel(10, 10));
  // a jet a lap behind but 5 m back on the road is 5 m back
  assert.ok(near(lapGap(-3005, 3000), -5));
  assert.ok(near(lapGap(2995, 3000), -5));
  assert.ok(near(lapGap(12, 3000), 12));
});

test('crests that lead into bends get a speed limit, straight ones do not', () => {
  const M = 400,
    ds = 1.2;
  const Y = new Float32Array(M + 1),
    K0 = new Float32Array(M + 1),
    K1 = new Float32Array(M + 1).fill(0.01);
  for (let i = 0; i <= M; i++) Y[i] = 10 * Math.exp(-((((i - 200) * ds) / 60) ** 2));
  const straight = crestLimits(Y, K0, M, ds),
    bend = crestLimits(Y, K1, M, ds);
  assert.ok(straight.every((v) => v === 999));
  const lim = Math.min(...bend);
  assert.ok(lim > 30 && lim < 200, `limit ${lim}`);
  for (const t of TRACKS) {
    const p = buildPath(t);
    assert.ok(Math.min(...p.VC) > 45, `${t.id}: crest limit ${Math.min(...p.VC)} is slower than a crawl`);
  }
});

test('difficulty levels and driver styles are ordered and sane', () => {
  const { easy, normal, hard } = DIFFS;
  assert.ok(easy.ai < normal.ai && normal.ai < hard.ai, 'pace');
  assert.ok(easy.grip < normal.grip && normal.grip < hard.grip, 'cornering');
  assert.ok(easy.mistakes > normal.mistakes && normal.mistakes > hard.mistakes, 'mistakes');
  assert.ok(easy.aggro < normal.aggro && normal.aggro < hard.aggro, 'aggression');
  assert.ok(easy.react[0] > hard.react[0], 'reactions');
  for (const d of [easy, normal, hard]) assert.ok(d.grip <= 1 && d.react[0] <= d.react[1]);
  assert.deepEqual(
    STYLES.map((s) => s.id),
    ['aggressive', 'defensive', 'consistent'],
  );
  for (const s of STYLES) assert.ok(s.pace > 0.95 && s.pace <= 1.02 && s.grip <= 1.05, s.id);
});
