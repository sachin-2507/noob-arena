import test from 'node:test';
import assert from 'node:assert/strict';
import { RIVALS, RUNS, WARDROBE } from '../public/js/data.js';
import { BLANK, STEP, makeRider } from '../public/js/game.js';
import { makeSlide, medalFor, placeOf } from '../public/js/modes.js';
import { KITS } from '../public/js/kit.js';
import { build, checkHill, hands, race, ride, tuck } from './hill.mjs';

const ember = build('ember');
checkHill(ember);

test('the clock stops at the finish line', () => {
  const { me, all } = race(ember, hands);
  assert.ok(me.done);
  const t = me.time;
  for (let i = 0; i < 240; i++) me.step({ ...BLANK, brake: true });
  assert.equal(me.time, t);
  // and so no two riders share a time just because they all kept counting
  const times = [me, ...all].filter((r) => r.done).map((r) => r.time.toFixed(2));
  assert.equal(new Set(times).size, times.length, times.join());
});

test('places: by time once over the line, by distance before', () => {
  const [on, off] = [(s) => ({ done: false, s, time: 50 }), (time) => ({ done: true, s: 3000, time })];
  assert.equal(placeOf(on(100), [on(90), on(80)]), 1);
  assert.equal(placeOf(on(100), [on(110), on(80)]), 2);
  assert.equal(placeOf(on(100), [off(40), on(120)]), 3);
  assert.equal(placeOf(off(60), [off(59.9), on(2990), off(60.1)]), 2);
});

test('the ride is the same at any frame rate', () => {
  const at = [30, 60, 144].map((hz) => {
    // (the game cuts every frame into equal slices of about a 120th)
    const n = Math.max(1, Math.ceil(120 / hz - 0.2));
    return ride(ember, tuck, { step: 1 / hz / n }).r.time;
  });
  assert.ok(Math.max(...at) - Math.min(...at) < 5, at.map((t) => t.toFixed(1)).join());
});

test('a wound-up jump leaves the snow, grabs, and pays when it lands straight', () => {
  const r = makeRider(ember.M, ember.F);
  r.place(150, 0, 20);
  const seen = [];
  const go = (sec, c) => {
    for (let t = 0; t < sec; t += STEP) {
      r.step({ ...BLANK, ...c });
      seen.push(...r.events);
      r.events.length = 0;
    }
  };
  go(0.6, { jump: true });
  go(0.05, {});
  assert.ok(r.air, 'in the air');
  go(0.5, { grab: 'indy' });
  assert.equal(r.grab, 'indy');
  go(3, {});
  const land = seen.find((e) => e.type === 'land');
  assert.ok(land && land.long > 0.4);
  assert.ok(seen.some((e) => e.type === 'trick' && /Indy/.test(e.name)));
  assert.ok(r.score > 0);
});

test('landing upside down is a fall, and you get up again', () => {
  const r = makeRider(ember.M, ember.F);
  r.place(150, 0, 20);
  for (let t = 0; t < 0.6; t += STEP) r.step({ ...BLANK, jump: true });
  r.step(BLANK);
  r.flip = Math.PI * 0.9;
  for (let t = 0; t < 2 && !r.bails; t += STEP) r.step({ ...BLANK });
  assert.equal(r.bails, 1);
  for (let t = 0; t < 4; t += STEP) r.step(BLANK);
  assert.ok(r.down <= 0 && r.speed > 2);
});

test('the same trick over and over is worth less and less', () => {
  const r = makeRider(ember.M, ember.F);
  const got = [];
  for (let i = 0; i < 4; i++) {
    r.combo = 1;
    const was = r.score;
    r.award(500, '360');
    got.push(r.score - was);
  }
  assert.ok(got[0] === 500 && got[1] < got[0] && got[3] < got[1], got.join());
});

test('the avalanche catches whoever stands still', () => {
  const a = makeSlide();
  for (let t = 0; t < 30 && !a.caught; t += 1 / 60) a.step(1 / 60, { s: 6 });
  assert.ok(a.caught);
});

test('medals can all be won, and open every outfit', () => {
  const run = RUNS[0];
  assert.deepEqual(
    [1, 2, 3, 4].map((place) => medalFor(run, 'race', { place })),
    [3, 2, 1, 0],
  );
  assert.deepEqual(
    [0.2, 0.5, 0.8].map((part) => medalFor(run, 'slide', { part })),
    [0, 1, 2],
  );
  assert.equal(medalFor(run, 'slide', { part: 1, done: true }), 3);
  for (const { medals } of RUNS) {
    const [a, b, c] = medals.tricks;
    assert.ok(0 < a && a < b && b < c);
  }
  // three runs with three ways to win one each
  assert.ok(Math.max(...WARDROBE.map(([, n]) => n)) <= RUNS.length * 3);
  for (const id of [...WARDROBE.map(([k]) => k), ...RIVALS.map((q) => q.kit)]) assert.ok(KITS[id], id);
});
