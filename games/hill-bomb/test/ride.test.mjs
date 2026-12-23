import test from 'node:test';
import assert from 'node:assert/strict';
import { ROADS, HW, LANE, MPH } from '../public/js/data.js';
import { makeRoad } from '../public/js/road.js';
import { Sim, autopilot, T } from '../public/js/sim.js';

const DT = 1 / 60;
const run = (sim, input, seconds) => {
  for (let t = 0; t < seconds && sim.me.state !== 'done'; t += DT)
    sim.step(DT, typeof input === 'function' ? input(sim) : input);
  return sim;
};

for (const def of ROADS) {
  const road = makeRoad(def);
  test(`${def.name}: goes downhill all the way and never crosses itself`, () => {
    for (let i = 1; i < road.N; i++) assert.ok(road.Y[i] < road.Y[i - 1], `uphill at ${i}`);
    for (let i = 0; i < road.N; i += 6)
      for (let j = i + 90; j < road.N; j += 6) {
        const gap = Math.hypot(road.X[i] - road.X[j], road.Z[i] - road.Z[j]);
        assert.ok(gap > 46, `metre ${i} and metre ${j} are ${gap.toFixed(0)} m apart`);
      }
    for (const b of road.bends) assert.ok(b.r > 17, `a bend of ${b.r.toFixed(0)} m at ${b.at}`);
  });

  test(`${def.name}: a careful rider gets down, with traffic and rivals`, () => {
    let bails = 0;
    const times = [];
    for (let seed = 1; seed <= 6; seed++) {
      const sim = run(new Sim(road, { seed, warm: true }), (s) => autopilot(s, { skill: 0.95 }), 200);
      assert.equal(sim.me.state, 'done', `seed ${seed} stuck at ${sim.me.s.toFixed(0)} of ${road.finish}`);
      bails += sim.best.bails;
      times.push(sim.time);
      assert.ok(sim.score > 300, 'no points at all');
    }
    console.log(
      `   ${def.id}: ${road.finish - road.start} m, ${times.map((t) => t.toFixed(1)).join(' ')} s, ${bails} falls`,
    );
    assert.ok(bails <= 6, `${bails} falls in 6 runs`);
  });
}

const road = makeRoad(ROADS[0]);
test('hands off, the board does not stay on the road for ever', () => {
  const sim = run(new Sim(road, { traffic: false, rivals: false, warm: true }), { tuck: true }, 60);
  assert.ok(sim.best.bails > 0);
});
test('a tuck is faster than standing up, a slide slows down and scores', () => {
  const long = makeRoad({ ...ROADS[0], pieces: [[900, 0, 9]] });
  const at = (input, t) => run(new Sim(long, { traffic: false, rivals: false, warm: true }), input, t).me.v;
  assert.ok(at({ tuck: true }, 12) > at({}, 12) + 1);
  const sim = new Sim(road, { traffic: false, rivals: false, warm: true });
  sim.me.v = 24;
  run(sim, { slide: true, steer: -0.3 }, 1.2);
  assert.ok(sim.me.v < 20, `${sim.me.v}`);
  assert.ok(sim.score > 20 && sim.slideFt > 40, `${sim.score} ${sim.slideFt}`);
});
test('steering right goes right, a slide turns tighter than a carve', () => {
  const go = (input) => {
    const sim = new Sim(road, { traffic: false, rivals: false, warm: true });
    Object.assign(sim.me, { v: 18, d: 0 });
    run(sim, input, 0.7);
    return sim.me;
  };
  assert.ok(go({ steer: 1 }).d > 0.8);
  assert.ok(go({ steer: -1 }).d < -0.8);
  assert.ok(go({ steer: 1, slide: true }).a < go({ steer: 1 }).a);
});
test('cars: a hit is a fall, a near miss scores, two at once score more', () => {
  const near = (cars, d) => {
    const sim = new Sim(road, { traffic: false, rivals: false, warm: true });
    sim.trafficOn = true;
    sim.next = { same: 99, onc: 99 };
    Object.assign(sim.me, { v: 20, d });
    for (const [dir, ds] of cars) sim.addCar(dir, sim.me.s + ds).d = dir * LANE;
    const seen = [];
    for (let i = 0; i < 150; i++) {
      sim.me.d = d;
      sim.me.a = 0;
      sim.step(DT, {});
      seen.push(...sim.events.splice(0));
    }
    return seen;
  };
  assert.ok(near([[1, 12]], LANE).some((e) => e.t === 'bail' && e.why === 'car'));
  assert.ok(near([[1, 12]], 0).some((e) => e.label === 'Close pass'));
  assert.ok(
    near(
      [
        [1, 9],
        [-1, 34],
      ],
      0,
    ).some((e) => e.label === 'Between them'),
  );
  assert.ok(!near([[1, 12]], -LANE - 1).some((e) => e.t === 'points'));
});
test('the same seed gives the same ride', () => {
  const a = run(new Sim(road, { seed: 5, warm: true }), autopilot, 40);
  const b = run(new Sim(road, { seed: 5, warm: true }), autopilot, 40);
  assert.equal(a.me.s, b.me.s);
  assert.equal(a.score, b.score);
});
test('after a fall you stand on the road, clear of cars', () => {
  const sim = new Sim(road, { seed: 3, warm: true });
  run(sim, autopilot, 10);
  sim.bail('off');
  run(sim, autopilot, 2.3);
  assert.equal(sim.me.state, 'ride');
  assert.ok(Math.abs(sim.me.d) < HW);
});
test('top speed is about 65 mph', () => {
  assert.ok(T.tuckTop * MPH > 60 && T.tuckTop * MPH < 75);
});
