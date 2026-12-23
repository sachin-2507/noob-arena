import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTrack } from '../public/js/track.js';
import { Race, STEP } from '../public/js/race.js';
import { makeRival } from '../public/js/rivals.js';
import { Store, tidy, pack, unpack, clock, HZ } from '../public/js/store.js';
import { timeAt } from '../public/js/ghost.js';

const T = makeTrack();
const field = Array.from({ length: 9 }, (_, i) => ({
  name: `R${i + 1}`,
  color: '#fff',
  num: i + 1,
  fi: i + 1,
}));
/** A race with the player's car driven by the computer too. */
const race = (o = {}, skill = 0.97) => {
  const R = new Race(T, {
    mode: 'race',
    laps: 2,
    wet: 0,
    level: 'club',
    player: { name: 'You', color: '#f00', num: 27, fi: 0 },
    rivals: field,
    grid: 10,
    seed: 3,
    ...o,
  });
  makeRival(R.player, { skill, bold: 0.7, seed: 5 });
  R.player.ai = true;
  return R;
};
const run = (R, seconds, each) => {
  for (let i = 0; i < seconds / STEP && !R.cars.every((c) => c.done); i++) {
    R.step();
    if (each) each(R.events);
    R.events.length = 0;
  }
  return R;
};

test('the circuit closes, stays between its barriers and never runs into itself', () => {
  assert.ok(T.length > 3000 && T.length < 3600, `${T.length} m`);
  const gap = (i, j) => Math.hypot(T.PX[i] - T.PX[j], T.PZ[i] - T.PZ[j]);
  assert.ok(gap(0, T.N - 1) < T.DS * 1.5, 'the ends do not meet');
  for (let i = 0; i < T.N; i += 4) {
    for (const side of [0, 1]) assert.ok(T.wall[side][i] > 6, `a barrier on the road at ${i * T.DS} m`);
    for (let j = i + Math.round(150 / T.DS); j < T.N; j += 4) {
      if ((i + T.N - j) * T.DS < 150) continue;
      assert.ok(gap(i, j) > 25, `${Math.round(i * T.DS)} m and ${Math.round(j * T.DS)} m touch`);
    }
  }
});

for (const [name, wet, lo, hi] of [
  ['dry', 0, 70, 80],
  ['wet', 1, 78, 92],
])
  test(`${name}: ten cars finish, close together and in one piece`, () => {
    let hardest = 0;
    let rescues = 0;
    const R = race({ wet });
    for (const c of R.cars) {
      const f = c.rescue.bind(c);
      c.rescue = () => (rescues++, f());
    }
    run(R, 260, (ev) => {
      for (const e of ev) if (e.type === 'touch') hardest = Math.max(hardest, e.v);
    });
    const rows = R.results();
    assert.equal(rows.length, 10);
    for (const r of rows) {
      assert.ok(r.car.done, `${r.car.name} never got home`);
      assert.ok(r.best > lo && r.best < hi, `${r.car.name}: a lap of ${r.best.toFixed(1)} s`);
    }
    assert.ok(rows[9].gap < 25, `the last car is ${rows[9].gap.toFixed(1)} s behind`);
    assert.ok(hardest < 12, `a knock of ${hardest.toFixed(1)} m/s`);
    assert.ok(rescues < 3, `${rescues} cars got stuck`);
  });

test('nobody moves before the lights go out, and they always do', () => {
  for (let seed = 1; seed < 8; seed++) {
    const R = race({ seed });
    const lights = [];
    let went = false;
    for (let i = 0; i < 12 / STEP && !went; i++) {
      R.step();
      for (const e of R.events.splice(0)) {
        if (e.type === 'light') lights.push(e.n);
        if (e.type === 'go') went = true;
      }
      if (!went) for (const c of R.cars) assert.ok(c.speed < 0.5, `${c.name} jumped the start`);
    }
    assert.ok(went, 'the race never began');
    assert.deepEqual(lights, [1, 2, 3, 4, 5]);
  }
});

test('the same seed gives the same race', () => {
  const at = () =>
    run(race(), 40)
      .cars.map((c) => c.dist.toFixed(6))
      .join();
  assert.equal(at(), at());
});

test('flat out into the first corner does not end the car: it stops at the barrier', () => {
  const R = race({ mode: 'lap', rivals: [] });
  R.player.ai = false;
  let top = 0;
  for (let i = 0; i < 40 / STEP; i++) {
    R.player.thr = 1;
    R.player.brk = 0;
    R.player.steerIn = 0;
    R.step();
    const c = R.player;
    assert.ok([c.x, c.z, c.yaw, c.speed].every(Number.isFinite), 'the car is nowhere');
    assert.ok(
      Math.abs(c.lat) < T.wall[c.lat > 0 ? 0 : 1][c.idx] + 0.5,
      `through the barrier at ${c.lat.toFixed(1)} m`,
    );
    top = Math.max(top, c.speed);
  }
  assert.ok(top > 45, `only ${(top * 3.6).toFixed(0)} km/h`);
});

test('a lap is kept whole, and only when it is the best', () => {
  const box = { v: null, getItem: () => box.v, setItem: (_, v) => (box.v = v) };
  const s = new Store(box);
  const rows = Array.from({ length: 73 * HZ }, (_, i) => [
    i / 10 - 60,
    3,
    -i / 12,
    (i % 60) / 10 - 3,
    (i * 3300) / (73 * HZ),
  ]);
  assert.equal(s.lap('dry', 73.05, rows.slice(0, 50)), false, 'half a lap is no lap');
  assert.equal(s.lap('dry', 72.9, rows), true);
  assert.equal(s.lap('dry', 74, rows), false);
  const back = new Store(box);
  assert.equal(back.best.dry.rows.length, rows.length);
  assert.equal(back.best.wet, null);
  back.best.dry.rows.forEach((r, i) => {
    assert.ok(Math.abs(r[0] - rows[i][0]) < 0.03 && Math.abs(r[4] - rows[i][4]) < 0.12);
  });
  assert.ok(Math.abs(timeAt(back.best.dry.rows, 1650) - 36.5) < 0.1);
});

test('a broken save does no harm', () => {
  for (const v of [
    '',
    'null',
    '7',
    '{',
    '{"s":{"laps":-4,"look":"snow","vol":9},"best":{"dry":{"t":1,"path":"x"}}}',
  ]) {
    const s = new Store({ getItem: () => v, setItem() {} });
    assert.deepEqual(s.s, tidy(null));
    assert.equal(s.best.dry, null);
  }
  assert.equal(unpack('???'), null);
  assert.equal(unpack(pack([[1, 2, 3, 0, 4]])), null, 'far too short');
  assert.equal(clock(72.1875), '1:12.188');
  assert.equal(clock(59.9996), '1:00.000');
  assert.equal(clock(NaN), '–');
});
