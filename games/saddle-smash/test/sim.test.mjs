import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCourse, sdiff, TRACK_W, LAPS } from '../public/js/course.js';
import { C, makeRace, stepRace, standings, NONE, autoSteer, jumpVy } from '../public/js/sim.js';
import { botInput, botStats, rngFrom } from '../public/js/bots.js';

const course = buildCourse();
const DT = 1 / 60;

function soloRace(n = 1) {
  const race = makeRace(
    course,
    Array.from({ length: n }, (_, k) => ({ name: 'R' + k, human: k === 0 })),
  );
  race.phase = 'race';
  race.countT = 0;
  return race;
}
const run = (race, secs, inputs) => {
  const evs = [];
  for (let t = 0; t < secs; t += DT)
    evs.push(...stepRace(race, DT, typeof inputs === 'function' ? inputs() : inputs));
  return evs;
};
// put rider r on the track at distance s, lane d, moving forward at speed v
function place(r, s, d, v) {
  const i = course.index(s);
  r.x = course.px[i] + course.nx[i] * d;
  r.z = course.pz[i] + course.nz[i] * d;
  r.yaw = course.yawAt[i];
  r.y = course.ground(r.x, r.z);
  r.vx = Math.sin(r.yaw) * v;
  r.vz = Math.cos(r.yaw) * v;
  const loc = course.locate(r.x, r.z);
  Object.assign(r, { i: loc.i, s: loc.s, d: loc.d });
}

test('the course is a sensible closed loop', () => {
  assert.ok(course.L > 600 && course.L < 1200, `lap length ${course.L}`);
  // no two parts of the track (and their fences) come close to each other
  let minSep = Infinity;
  for (let i = 0; i < course.N; i += 3)
    for (let j = 0; j < course.N; j += 3) {
      if (Math.abs(sdiff(i * course.ds, j * course.ds, course.L)) < 120) continue;
      minSep = Math.min(minSep, Math.hypot(course.px[i] - course.px[j], course.pz[i] - course.pz[j]));
    }
  assert.ok(minSep > 2 * C.fence + 10, `tracks ${minSep.toFixed(1)} m apart`);
  assert.equal(course.jumps.length, 4);
  for (const j of course.jumps)
    assert.equal(course.surfaceAt(j.s, 0), 'dirt', 'no fence in the mud or the stream');
  // the start grid is behind the line and on the track
  for (const p of course.startSpots(6)) {
    const loc = course.locate(p.x, p.z);
    assert.ok(Math.abs(loc.d) < TRACK_W / 2, 'on the track');
    assert.ok(sdiff(loc.s, 0, course.L) < 0, 'behind the line');
  }
});

test('the stream crosses the track once', () => {
  let crossings = 0,
    inside = false;
  for (const [x, z] of course.water.line) {
    const n = course.nearestSample(x, z, 3);
    const on = !!n && n.dist < TRACK_W / 2;
    if (on && !inside) crossings++;
    inside = on;
  }
  assert.equal(crossings, 1);
});

test('a horse speeds up, tires at a gallop and recovers at a canter', () => {
  const race = soloRace();
  const r = race.riders[0];
  place(r, 600, 0, 0);
  run(race, 8, () => [{ ...NONE, steer: autoSteer(course, r), urge: true }]);
  assert.ok(r.speed > 13, `galloping at ${r.speed.toFixed(1)}`);
  assert.ok(r.stamina < 0.75);
  const tired = r.stamina;
  place(r, 600, 0, 10);
  run(race, 5, () => [{ ...NONE, steer: autoSteer(course, r) }]);
  assert.ok(r.stamina > tired, 'stamina comes back');
  assert.ok(Math.abs(r.speed - C.cruise) < 1.5, `cruising at ${r.speed.toFixed(1)}`);
});

test('a well-timed jump clears a fence; no jump means a crash', () => {
  const j = course.jumps[0];
  for (const jump of [true, false]) {
    const race = soloRace();
    const r = race.riders[0];
    place(r, j.s - 30, 0, 15);
    let jumped = false;
    const evs = run(race, 3, () => {
      const nj = course.nextJump(r.s);
      const go = jump && !jumped && nj.jump.id === j.id && nj.dist < 15 * 0.5;
      if (go) jumped = true;
      return [{ ...NONE, urge: true, jump: go }];
    });
    if (jump) {
      assert.ok(
        evs.some((e) => e.type === 'clear'),
        'cleared',
      );
      assert.equal(r.falls, 0);
    } else
      assert.ok(
        evs.some((e) => e.type === 'crash' || e.type === 'clip'),
        'hit the fence',
      );
  }
});

test('three pokes knock a rider off; ducking dodges one', () => {
  const race = soloRace(2);
  const [a, b] = race.riders;
  place(a, 600, -1, 12);
  place(b, 600.5, 1.2, 12);
  let falls = 0;
  for (let k = 0; k < 3; k++) {
    const evs = run(
      race,
      1,
      (() => {
        let first = true;
        return () => {
          const p = first;
          first = false;
          return [{ ...NONE, poke: p }, NONE];
        };
      })(),
    );
    assert.ok(
      evs.some((e) => e.type === 'poke' && e.res === 'hit'),
      `poke ${k + 1} hits`,
    );
    falls += evs.filter((e) => e.type === 'fall').length;
    place(b, a.s + 0.5, a.d + 2.2, 12);
  }
  assert.equal(falls, 1);
  assert.equal(b.state, 'fallen');
  assert.equal(a.smashes, 1);
  run(race, C.fallT + 0.2, [NONE, NONE]);
  assert.equal(b.state, 'ride', 'back in the saddle');

  // ducking just before the poke lands
  run(race, C.safeT + 0.5, [NONE, NONE]);
  place(a, 600, -1, 12);
  place(b, 600.5, 1.2, 12);
  let n = 0;
  const evs = run(race, 1, () => {
    n++;
    return [
      { ...NONE, poke: n === 1 },
      { ...NONE, duck: n === 6 },
    ];
  });
  assert.ok(
    evs.some((e) => e.type === 'poke' && e.res === 'dodge'),
    'dodged',
  );
});

test('a horse galloped to nothing is blown: a canter at best until it gets its wind back', () => {
  const race = soloRace();
  const r = race.riders[0];
  place(r, 600, 0, 12);
  r.stamina = 0;
  run(race, 3, () => [{ ...NONE, steer: autoSteer(course, r), urge: true }]);
  assert.ok(r.blown, 'blown');
  assert.ok(r.speed < C.canter + 0.3, `still ${r.speed.toFixed(1)} m/s`);
  r.stamina = C.blownUntil + 0.05;
  run(race, 4, () => [{ ...NONE, steer: autoSteer(course, r), urge: true }]);
  assert.ok(!r.blown && r.speed > C.cruise, 'galloping again');
});

test('a slow approach is refused on the ground, never in mid-air, and a second go gets over', () => {
  const j = course.jumps[3];
  const race = soloRace();
  const r = race.riders[0];
  place(r, j.s - 6, 0, 3.5);
  const evs = run(race, 2.5, [{ ...NONE, rein: true }]);
  const balk = evs.find((e) => e.type === 'balk');
  assert.ok(balk, 'refused');
  assert.ok(sdiff(j.s, r.s, course.L) > C.balkBack - 3, 'wheeled away from the fence');
  // a slow, low leap at the fence scrambles over it instead of being refused in the air
  place(r, j.s - 1.2, 0, 4);
  r.y += 0.3;
  r.vy = 1;
  r.air = true;
  const evs2 = run(race, 0.6, [NONE]);
  assert.ok(!evs2.some((e) => e.type === 'balk'), 'no refusal while airborne');
  assert.ok(evs2.some((e) => e.type === 'clip' || e.type === 'crash'));
  // a bot given a run-up from the refusal spot gets over
  r.state = 'ride';
  r.balance = 1;
  place(r, j.s - C.balkBack, 0, 0);
  const rng = rngFrom(3);
  r.skill = 0.9;
  const evs3 = run(race, 8, () => [botInput(race, r, DT, rng)]);
  assert.ok(
    evs3.some((e) => e.type === 'clear' && e.jump === j.id),
    'cleared on the second go',
  );
  assert.ok(jumpVy(16) > jumpVy(6), 'a faster approach jumps higher');
});

test('a fall long after a hit is not credited to the hitter', () => {
  const race = soloRace(2);
  const [a, b] = race.riders;
  place(a, 600, -1, 12);
  place(b, 600.5, 1.2, 12);
  let first = true;
  run(race, 1, () => {
    const p = first;
    first = false;
    return [{ ...NONE, poke: p }, NONE];
  });
  assert.equal(b.hitBy, a.id);
  run(race, 5, () => [NONE, NONE]);
  b.balance = 0.01;
  place(b, 400, 0, 16);
  place(a, 100, 0, 0);
  const evs = run(race, 2, [NONE, { ...NONE, steer: 1, urge: true }]);
  const fall = evs.find((e) => e.type === 'fall');
  assert.ok(fall && fall.why === 'skid');
  assert.equal(fall.by, -1);
  assert.equal(a.smashes, 0);
});

test('a missed kick costs the kicker balance', () => {
  const race = soloRace(1);
  const a = race.riders[0];
  place(a, 600, 0, 10);
  let first = true;
  run(race, 0.6, () => {
    const k = first;
    first = false;
    return [{ ...NONE, kick: k }];
  });
  assert.ok(a.balance < 1 - C.kickMiss + 0.02);
});

test('turning flat out at a gallop skids and unseats you; easing off does not', () => {
  for (const [steer, falls] of [
    [1, true],
    [0.4, false],
  ]) {
    const race = soloRace();
    const r = race.riders[0];
    place(r, 600, 0, 16);
    const evs = run(race, 2.5, [{ ...NONE, steer, urge: true }]);
    assert.equal(
      evs.some((e) => e.type === 'fall'),
      falls,
      `steer ${steer}`,
    );
  }
});

test('the fence keeps riders near the track', () => {
  const race = soloRace();
  const r = race.riders[0];
  place(r, 600, 0, 10);
  run(race, 8, [{ ...NONE, steer: 0.35 }]);
  assert.ok(Math.abs(r.d) <= C.fence + 0.5, `d = ${r.d}`);
});

test('bots finish a whole race without getting stuck, and hard ones are quicker', () => {
  const winner = [];
  for (const level of [0, 1, 2]) {
    const rng = rngFrom(level + 7);
    const race = makeRace(
      course,
      Array.from({ length: 6 }, (_, k) => ({ name: 'B' + k, ...botStats(level, rng) })),
    );
    let steps = 0;
    while (race.phase !== 'done' && steps < 60 * 600) {
      stepRace(
        race,
        DT,
        race.riders.map((r) => botInput(race, r, DT, rng)),
      );
      steps++;
      for (const r of race.riders) assert.ok(Number.isFinite(r.x + r.z + r.y + r.prog));
    }
    assert.equal(race.phase, 'done');
    const st = standings(race);
    assert.ok(st[0].finished && st[0].laps.length === LAPS);
    assert.ok(st[0].time > 120 && st[0].time < 330, `winner took ${st[0].time.toFixed(0)} s`);
    assert.ok(st.filter((r) => r.finished).length >= 5, 'the field finishes');
    assert.ok(
      race.riders.every((r) => r.lap >= LAPS - 1),
      'nobody is left a lap behind',
    );
    winner.push(st[0].time);
  }
  assert.ok(winner[0] > winner[2] + 4, `easy ${winner[0].toFixed(0)} s, hard ${winner[2].toFixed(0)} s`);
});

test('nobody gets stuck: gallop held and nothing else still goes round', () => {
  for (const start of [0, 0.23, 0.51, 0.77]) {
    const race = soloRace();
    const r = race.riders[0];
    place(r, start * course.L, 4, 0);
    let gone = 0,
      last = r.s,
      still = 0,
      worst = 0;
    for (let t = 0; t < 150; t += DT) {
      stepRace(race, DT, { [r.id]: { ...NONE, urge: true } });
      gone += sdiff(r.s, last, course.L);
      last = r.s;
      const v = Math.hypot(r.vx, r.vz);
      still = v < 0.8 && r.fallT <= 0 ? still + DT : 0;
      worst = Math.max(worst, still);
    }
    assert.ok(gone > course.L * 0.9, `only ${gone.toFixed(0)} m from ${start}`);
    assert.ok(worst < 4, `stood still for ${worst.toFixed(1)} s from ${start}`);
  }
});

test('nobody gets stuck: after ten wild seconds anywhere, riding on works at once', () => {
  const rnd = rngFrom(5);
  for (let k = 0; k < 60; k++) {
    const race = soloRace();
    const r = race.riders[0];
    place(r, rnd() * course.L, (rnd() - 0.5) * 48, 0);
    r.yaw = rnd() * 6.28;
    let inp = NONE;
    for (let t = 0, n = 0; t < 10; t += DT, n++) {
      if (n % 40 === 0)
        inp = { ...NONE, steer: Math.sign(rnd() - 0.5), urge: rnd() < 0.8, jump: rnd() < 0.2 };
      stepRace(race, DT, { [r.id]: inp });
    }
    let gone = 0,
      last = r.s;
    for (let t = 0; t < 25; t += DT) {
      stepRace(race, DT, { [r.id]: { ...NONE, urge: true, steer: autoSteer(course, r) } });
      gone += sdiff(r.s, last, course.L);
      last = r.s;
    }
    assert.ok(gone > 60, `run ${k}: only ${gone.toFixed(0)} m in 25 s`);
  }
});
