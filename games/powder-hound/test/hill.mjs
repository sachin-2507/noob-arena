// Shared by the tests: a mountain to ride on, riders to send down it, and what has to be true on every one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMountain } from '../public/js/mountain.js';
import { RIVALS, RUNS } from '../public/js/data.js';
import { BLANK, STEP, makeField, makePilot, makeRider } from '../public/js/game.js';
import { keepClose, makeSlide, placeOf } from '../public/js/modes.js';

/** One of the three mountains, ready to be ridden. */
export function build(id) {
  const run = RUNS.find((r) => r.id === id);
  const M = makeMountain(run).build();
  return { run, M, F: makeField(M) };
}

/** Rides until the finish (or until time is up) and keeps what happened. */
export function ride({ M, F }, control, { step = STEP, max = 260, ...o } = {}) {
  const r = makeRider(M, F, o);
  const c = control(r);
  const seen = [];
  for (let t = 0; t < max && !r.done; t += step) {
    r.step(c(step, r), step);
    seen.push(...r.events);
    r.events.length = 0;
  }
  return { r, seen };
}
export const hands = () => () => BLANK;
export const tuck = () => () => ({ ...BLANK, tuck: true });
const robot =
  ({ M, F }, o) =>
  (r) =>
    makePilot(M, F, r, o);

/** A whole race, ended two seconds after you cross the line, like in the game itself. */
export function race(hill, control) {
  const { M, F } = hill;
  const me = makeRider(M, F, { lane: 1.4 });
  const c = control(me);
  const them = RIVALS.map((q, i) => {
    const r = makeRider(M, F, { lane: [-4.4, -1.6, 4.4][i], name: q.name });
    r.lead = q.lead;
    return { r, go: makePilot(M, F, r, q) };
  });
  const all = them.map((q) => q.r);
  const D = 1 / 60;
  for (let t = 0, more = 2; t < 260 && more > 0; t += D) {
    keepClose(all, me);
    const w = me.done ? { ...BLANK, brake: true } : c(D, me);
    for (let i = 0; i < 2; i++) me.step(w, D / 2);
    for (const q of them) {
      const v = q.r.done ? { ...BLANK, brake: true } : q.go(D);
      for (let i = 0; i < 2; i++) q.r.step(v, D / 2);
      q.r.events.length = 0;
    }
    me.events.length = 0;
    if (me.done) more -= D;
  }
  return { me, all, place: placeOf(me, all) };
}

/** What has to be true on every mountain. */
export function checkHill(hill) {
  const { run, M, F } = hill;
  test(`${run.name}: the ground is whole and leads down`, () => {
    for (let s = 0; s < M.L; s += 7)
      for (const x of [-60, -20, 0, 20, 60]) assert.ok(Number.isFinite(M.ground(M.line(s) + x, -s)));
    const drop = M.ground(M.line(0), 0) - M.ground(M.line(M.L - 40), 40 - M.L);
    assert.ok(drop > 400, `drops ${drop | 0} m`);
  });

  test(`${run.name}: no tree or rock stands in the middle of the way`, () => {
    // asked of the same map the riders bump into, so it covers all that can stop them
    const seen = new Set();
    for (let s = 5; s < M.L; s += 2)
      for (const o of F.near(M.line(s), -s)) {
        seen.add(o.kind);
        const d = Math.hypot(o.x - M.line(s), o.z + s) - o.r;
        assert.ok(d > 0.6, `a ${o.kind} at ${s} m, ${d.toFixed(1)} m away`);
      }
    assert.ok(M.trees.length > 1000 && M.rocks.length > 50);
    assert.ok(seen.size > 0, 'looked at something');
  });

  test(`${run.name}: everybody gets down, and tucking is faster`, () => {
    const a = ride(hill, hands).r;
    const b = ride(hill, tuck).r;
    const c = ride(hill, robot(hill, { seed: 6, nerve: 1.2, show: 0.4 })).r;
    for (const r of [a, b, c]) assert.ok(r.done, `stopped at ${r.s | 0} m`);
    assert.ok(a.time < 200 && b.time < a.time - 5 && c.time < a.time - 5);
  });

  test(`${run.name}: leaning on one key never leaves you stuck`, () => {
    for (const steer of [-1, 1]) {
      const { r } = ride(hill, () => () => ({ ...BLANK, steer }), { max: 120 });
      assert.ok(r.done || r.s > 400, `only ${r.s | 0} m in two minutes`);
    }
  });

  test(`${run.name}: a race has to be ridden to be won`, () => {
    assert.equal(race(hill, hands).place, 4);
    assert.ok(race(hill, tuck).place > 1, 'holding one key is not enough');
    const good = [9, 12].map((seed) => race(hill, robot(hill, { seed, nerve: 1.2, show: 0.3 })).place);
    assert.ok(Math.min(...good) === 1 && Math.max(...good) <= 2, `places ${good}`);
  });

  test(`${run.name}: the avalanche stays close, and can be outrun`, () => {
    const r = makeRider(M, F);
    const a = makeSlide();
    const D = 1 / 60;
    for (let t = 0; t < 260 && !r.done && !a.caught; t += D) {
      for (let i = 0; i < 2; i++) r.step({ ...BLANK, tuck: true }, D / 2);
      a.step(D, r);
    }
    assert.ok(r.done && !a.caught, `caught at ${r.s | 0} m`);
    assert.ok(a.near < 45, `never came nearer than ${a.near | 0} m`);
  });
}
