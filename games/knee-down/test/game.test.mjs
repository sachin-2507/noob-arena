// Run with `npm test` from the repository root.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRACKS,
  THEMES,
  BIKES,
  PARTS,
  MAX_LVL,
  TYRES,
  DIFFS,
  RIDERS,
  GRID,
  POINTS,
  upgradeCost,
  bikeStats,
  bikePhysics,
  raceReward,
  ordinal,
} from '../public/js/data.js';
import { buildPath, trackProblems, gridSlot } from '../public/js/track.js';
import { newBody, rideStep, safeSpeeds, autopilot, pace, botStep, wake } from '../public/js/ride.js';
import { engineLoop, blend, LOOPS } from '../public/js/engine.js';
import {
  tiltRoll,
  tiltSteer,
  fmtTime,
  standings,
  cleanCode,
  cleanName,
  newCode,
  placeOf,
  startGrade,
  wobble,
  lapGap,
  damp,
  mulberry,
} from '../public/js/logic.js';

const near = (a, b, eps = 0.01) => Math.abs(a - b) < eps;
const paths = Object.fromEntries(TRACKS.map((t) => [t.id, buildPath(t)]));

test('every circuit is a clean loop: no overlaps, no impossible corners', () => {
  for (const t of TRACKS) {
    const p = paths[t.id];
    assert.deepEqual(trackProblems(p), [], t.id);
    assert.ok(p.L > 2500 && p.L < 5500, `${t.id} length ${p.L}`);
    assert.ok(p.corners.length >= 10, `${t.id} corners`);
    assert.ok(THEMES[t.theme], `${t.id} theme`);
  }
});

test('path: closed, evenly spaced, the side vector is to the right of travel', () => {
  const p = paths[TRACKS[0].id];
  assert.ok(near(p.X[0], p.X[p.M]) && near(p.Z[0], p.Z[p.M]));
  for (let i = 1; i < p.M; i += 97) {
    const step = Math.hypot(p.X[i] - p.X[i - 1], p.Z[i] - p.Z[i - 1]);
    assert.ok(Math.abs(step - p.ds) < 0.05, `step ${step} vs ${p.ds}`);
    assert.ok(near(p.SX[i], -p.TZ[i] / Math.hypot(p.TX[i], p.TZ[i]), 2e-3));
  }
  const a = p.at(p.L * 2.5, {});
  const b = p.at(p.L * 0.5, {});
  assert.ok(near(a.x, b.x) && near(a.z, b.z), 'at() wraps laps');
});

test('with aids on, every circuit can be ridden without falling, leaning like the real thing', () => {
  for (const t of TRACKS) {
    const path = paths[t.id];
    const plan = safeSpeeds(path);
    const r = newBody({ ph: bikePhysics(BIKES[0].stats), tyre: TYRES[1], d: 0, u: 30, aids: 2 });
    const w = { path, aids: 2, safe: plan, plan, digital: false };
    const c = {};
    let [T, lean, top] = [0, 0, 0];
    // a lap, and the start straight once more at full speed
    while (r.d < path.L + 600 && T < 200) {
      autopilot(r, w, c, 0.95);
      assert.equal(rideStep(r, 1 / 60, c, w) || null, null, `${t.id}: fell at ${Math.round(r.d)} m`);
      T += 1 / 60;
      lean = Math.max(lean, Math.abs(r.lean) * 57.3);
      top = Math.max(top, r.u * 3.6);
    }
    assert.ok(T < 120, `${t.id}: ${T.toFixed(1)} s`);
    assert.ok(lean > 50 && lean < 66, `${t.id}: lean ${lean.toFixed(0)}`);
    assert.ok(top > 250 && top < 370, `${t.id}: ${top.toFixed(0)} km/h`);
  }
});

test('without aids, full gas while leaned over throws you off', () => {
  const path = paths[TRACKS[0].id];
  const plan = safeSpeeds(path);
  const r = newBody({
    ph: bikePhysics(BIKES[0].stats),
    tyre: TYRES[1],
    d: path.corners[0].apex * path.ds,
    u: 32,
    aids: 0,
  });
  const w = { path, aids: 0, safe: plan, plan, digital: true };
  let fall = null;
  for (let i = 0; i < 600 && !fall; i++)
    fall = rideStep(r, 1 / 60, { steer: path.corners[0].side, gas: 1, brake: 0 }, w);
  assert.ok(['low', 'high', 'wall'].includes(fall), String(fall));
});

test('rivals get faster with every level, and the whole field comes home', () => {
  const path = paths[TRACKS[1].id];
  const wins = Object.keys(DIFFS).map((diff) => {
    const pc = pace(path, diff);
    const rnd = mulberry(7);
    const rs = RIDERS.map((q, k) => {
      const { d, x } = gridSlot(k);
      return newBody({
        ph: bikePhysics(BIKES.find((b) => b.id === q.bike).stats),
        tyre: TYRES[1],
        d,
        x,
        lane: x,
        off: x,
        cn: 0,
        pace: q.pace,
        bias: (rnd() - 0.5) * 0.5,
      });
    });
    const fin = [];
    for (let T = 0; T < 150 && fin.length < rs.length; T += 1 / 60)
      for (const r of rs) {
        if (r.wait > T) continue;
        r.draft = wake(r, rs, path.L);
        if (botStep(r, 1 / 60, { path, pace: pc, D: DIFFS[diff], riders: rs, rnd, t: T }))
          [r.wait, r.u] = [T + 5, 20];
        assert.ok(Number.isFinite(r.d + r.x + r.u));
        if (!r.home && r.d >= path.L) fin.push((r.home = T));
      }
    assert.equal(fin.length, rs.length, `${diff}: everyone finishes`);
    return fin[0];
  });
  for (let i = 1; i < wins.length; i++)
    assert.ok(wins[i] < wins[i - 1], wins.map((x) => x.toFixed(1)).join(' '));
});

test('bikes, upgrades, points and prize money', () => {
  assert.equal(BIKES[0].cost, 0);
  for (let i = 1; i < BIKES.length; i++) assert.ok(BIKES[i].cost > BIKES[i - 1].cost);
  for (let l = 1; l < MAX_LVL; l++) assert.ok(upgradeCost(0, l) > upgradeCost(0, l - 1));
  assert.ok(upgradeCost(4, 0) > upgradeCost(0, 0));
  const full = Object.fromEntries(PARTS.map((p) => [p.id, MAX_LVL]));
  const [a, b] = [bikePhysics(bikeStats(BIKES[0])), bikePhysics(bikeStats(BIKES[0], full))];
  assert.ok(b.power > a.power && b.grip > a.grip && b.brake > a.brake && b.drive > a.drive);
  const win = (diff, place = 1) => raceReward({ place, laps: 3, diff }).total;
  assert.ok(win('easy') < win('normal') && win('normal') < win('hard') && win('hard') < win('alien'));
  assert.ok(win('normal', 12) > 0);
  assert.equal(RIDERS.length, GRID);
  assert.equal(new Set(RIDERS.map((r) => r.code)).size, GRID);
  assert.ok(POINTS.length >= GRID);
  for (let i = 1; i < POINTS.length; i++) assert.ok(POINTS[i] < POINTS[i - 1]);
  assert.deepEqual([1, 2, 3, 11, 12].map(ordinal), ['1st', '2nd', '3rd', '11th', '12th']);
});

test('engine notes: loops without a click, blended by revs', () => {
  const l = engineLoop({ kind: 'v4', rpm: 12000, sr: 22050, len: 0.3 });
  let [peak, step] = [0, 0];
  for (let i = 1; i < l.length; i++) {
    peak = Math.max(peak, Math.abs(l[i]));
    step = Math.max(step, Math.abs(l[i] - l[i - 1]));
  }
  assert.ok(peak > 0.1 && peak <= 1.01, `peak ${peak}`);
  assert.ok(Math.abs(l[0] - l[l.length - 1]) <= step, 'no jump where it repeats');
  for (const rpm of [1500, 5000, 9000, 15000, 18500]) {
    const m = blend(rpm);
    assert.ok(
      m.length >= 1 && m.every(([i, v, k]) => i >= 0 && i < LOOPS.length && v >= 0 && k > 0.2 && k < 2.5),
      `${rpm}: ${JSON.stringify(m)}`,
    );
  }
});

test('tilt steering: turning the device right steers right, in every way of holding it', () => {
  assert.ok(near(tiltRoll(0, 0, 0), 0)); // flat on a table
  assert.ok(near(tiltRoll(0, 20, 0), 20)); // portrait, right edge tipped down
  assert.ok(near(tiltRoll(0, -90, 90), 0)); // landscape, upright like a wheel
  assert.ok(near(tiltRoll(20, -90, 90), 20)); // ...turned 20° to the right
  assert.ok(near(tiltRoll(-20, -90, 90), -20)); // ...and to the left
  assert.ok(near(tiltRoll(-20, 90, 270), 20)); // other landscape, turned right
  assert.equal(tiltSteer(1, 0, 1), 0); // dead zone
  assert.equal(tiltSteer(90, 0, 1), 1);
  assert.equal(tiltSteer(-90, 0, 1), -1);
  assert.ok(tiltSteer(15, 0, 2) > tiltSteer(15, 0, 1), 'more sensitive = more steering');
  assert.ok(near(tiltSteer(25, 10, 1), tiltSteer(15, 0, 1)), 'centre offset');
  assert.equal(tiltSteer(15, 0, 1, true), -tiltSteer(15, 0, 1));
});

test('helpers', () => {
  assert.equal(fmtTime(83.4567), '1:23.457');
  assert.equal(fmtTime(5), '0:05.000');
  const rs = [
    { id: 'a', d: 100 },
    { id: 'b', d: 300 },
    { id: 'c', d: 50, done: true, finishTime: 70 },
    { id: 'd', d: 60, done: true, finishTime: 65 },
  ];
  const order = standings(rs);
  assert.deepEqual(
    order.map((r) => r.id),
    ['d', 'c', 'b', 'a'],
  );
  for (const r of rs) assert.equal(placeOf(rs, r), order.indexOf(r) + 1, r.id);
  assert.equal(cleanCode(' ab-c 12 '), 'ABC12');
  assert.equal(cleanName('<b>Zed</b>!!'), 'bZedb');
  assert.match(newCode(), /^[A-Z0-9]{5}$/);
  assert.equal(startGrade(0.1, true), 'early');
  assert.equal(startGrade(-1, false), null);
  assert.equal(startGrade(0.2, false), 'perfect');
  assert.ok(near(damp(damp(10, 0, 4, 1 / 60), 0, 4, 1 / 60), damp(10, 0, 4, 1 / 30), 1e-9));
  for (let t = 0; t < 5; t += 0.013) assert.ok(Math.abs(wobble(t, 3)) <= 1);
  // someone a lap behind but 5 m back on the road is 5 m back
  assert.ok(near(lapGap(-3005, 3000), -5));
  assert.ok(near(lapGap(2995, 3000), -5));
});
