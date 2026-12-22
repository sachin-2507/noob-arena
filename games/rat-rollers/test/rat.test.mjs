import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, buildLevel, buildEndless, buildDrop } from '../public/js/levels.js';
import { readFile } from 'node:fs/promises';
import { Course, jetHeight, gustForce } from '../public/js/course.js';
import { WORLDS, worldOf } from '../public/js/worlds.js';
import {
  makeWorld,
  makeRat,
  respawn,
  stepRat,
  bump,
  STEP,
  MAXV,
  ground,
  solid,
  CRUMBLE,
} from '../public/js/sim.js';
import { makeBot, botThink, botDrop } from '../public/js/bot.js';
import { Teasing, neighbour, TEASE_T, TEASE_CD } from '../public/js/tease.js';

const still = { x: 0, z: 0, jump: false, hold: false, dash: false };
const ahead = { x: 0, z: 1, jump: false, hold: true, dash: false };

function run(c, level, seed, limit) {
  const w = makeWorld(c);
  const r = makeRat(c, c.grid(seed % 8));
  r.got = new Set();
  const b = makeBot(level, seed);
  let t = 0;
  while (t < limit && !r.done) {
    stepRat(r, botThink(b, r, w, t, STEP), w, t, STEP, []);
    t += STEP;
  }
  return { r, t, w };
}

test('every level can be finished, by easy and by hard bots', () => {
  LEVELS.forEach((l, i) => {
    const c = buildLevel(i);
    const out = [];
    for (const [lev, seed] of [
      [2, 1],
      [2, 2],
      [1, 3],
      [0, 4],
    ]) {
      const { r, t } = run(c, lev, seed, 240);
      out.push(
        `${['easy', 'normal', 'hard'][lev]} ${r.done ? t.toFixed(1) + 's' : 'STUCK at ' + r.s.toFixed(0)} falls ${r.falls} hits ${r.knocks}`,
      );
      assert.ok(r.done, `${l.name}: ${out.at(-1)} of ${c.len.toFixed(0)} m`);
    }
    if (process.env.SHOW)
      console.log(
        l.name.padEnd(18),
        c.len.toFixed(0).padStart(4) + ' m',
        c.cheese.length + ' cheese',
        '|',
        out.join(' | '),
      );
  });
});

test('endless courses: the first stretch can be rolled for many seeds', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const c = buildEndless(seed);
    const { r } = run(c, 2, seed, 90);
    if (process.env.SHOW)
      console.log(
        'endless',
        seed,
        c.len.toFixed(0),
        'm; reached',
        r.s.toFixed(0),
        'falls',
        r.falls,
        'hits',
        r.knocks,
        'pieces',
        c.pieces.length,
      );
    assert.ok(r.s > 200, `seed ${seed} stuck at ${r.s}`);
  }
});

test('decks of a course never overlap each other at the same height', () => {
  const all = [
    ...LEVELS.map((l, i) => buildLevel(i)),
    ...Array.from({ length: 24 }, (_, s) => buildEndless(s + 1)),
  ];
  for (const c of all)
    for (const a of c.pieces)
      for (const b of c.pieces) {
        if (b.id <= a.id + 3 || Math.abs(a.y - b.y) > 4) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        assert.ok(
          d > Math.min(a.hw, a.hd) + Math.min(b.hw, b.hd) - 0.3,
          `${c.id}: deck ${a.id} meets deck ${b.id}`,
        );
      }
});

test('rolls at full speed and stops when let go', () => {
  const c = new Course();
  c.deck(200, 20).done();
  c.cps.push({ x: 0, y: 0, z: 2, yaw: 0 });
  const w = makeWorld(c),
    r = makeRat(c, { x: 0, y: 0, z: 2, yaw: 0 });
  for (let i = 0; i < 180; i++) stepRat(r, ahead, w, i * STEP, STEP);
  assert.ok(Math.abs(r.vz - MAXV) < 0.1, `speed ${r.vz}`);
  assert.ok(r.roll > 10);
  for (let i = 0; i < 240; i++) stepRat(r, still, w, 3 + i * STEP, STEP);
  assert.ok(Math.hypot(r.vx, r.vz) < 0.1);
  assert.equal(r.st, 'roll');
});

test('balance: relaxed never tips over by itself, real balance tips over in a wild turn and can be saved', () => {
  const c = new Course();
  c.deck(400, 400).done();
  c.cps.push({ x: 0, y: 0, z: 200, yaw: 0 });
  const wild = (real, save) => {
    const w = makeWorld(c),
      r = makeRat(c, { x: 0, y: 0, z: 200, yaw: 0 });
    r.real = real;
    r.sway = 1;
    let tips = 0,
      t = 0,
      peak = 0;
    for (let i = 0; i < 900; i++) {
      const a = Math.floor(i / 50) * 1.45;
      let x = Math.sin(a),
        z = Math.cos(a);
      if (save && Math.abs(r.tilt) > 0.4) {
        // steer against the tilt
        x = -Math.sign(r.tilt) * Math.cos(r.yaw) * 0.6;
        z = Math.sign(r.tilt) * Math.sin(r.yaw) * 0.6;
      }
      const ev = [];
      stepRat(r, { x, z, jump: false, hold: true, dash: false }, w, t, STEP, ev);
      tips += ev.filter((e) => e.e === 'tip').length;
      peak = Math.max(peak, Math.abs(r.tilt));
      t += STEP;
    }
    return { tips, peak };
  };
  const a = wild(false, false),
    b = wild(true, false),
    d = wild(true, true);
  if (process.env.SHOW) console.log('relaxed', a, 'real', b, 'real, saved', d);
  assert.equal(a.tips, 0);
  assert.ok(b.tips > 0);
  assert.ok(d.tips < b.tips);
});

test('a shove from the side at speed can tip a rat over', () => {
  const c = new Course();
  c.deck(60, 60).done();
  c.cps.push({ x: 0, y: 0, z: 30, yaw: 0 });
  const w = makeWorld(c);
  const a = makeRat(c, { x: -3, y: 0, z: 30, yaw: Math.PI / 2 }),
    b = makeRat(c, { x: 0, y: 0, z: 30, yaw: 0 });
  let tipped = false;
  for (let i = 0; i < 90; i++) {
    const ev = [];
    stepRat(a, { x: 1, z: 0, jump: false, hold: true, dash: i === 5 }, w, i * STEP, STEP);
    stepRat(b, still, w, i * STEP, STEP, ev);
    bump(a, b, false);
    if (ev.some((e) => e.e === 'tip')) tipped = true;
  }
  assert.ok(tipped, 'tilt ' + b.tilt);
});

test('crackers drop after the first touch and grow back in races', () => {
  const c = new Course();
  c.crackers(1, 1).done();
  c.cps.push({ x: 0, y: 0, z: 1, yaw: 0 });
  const w = makeWorld(c),
    p = c.pieces[0];
  w.broken[p.id] = 10;
  assert.ok(solid(w, p, 10 + CRUMBLE - 0.01));
  assert.ok(!solid(w, p, 10 + CRUMBLE + 0.01));
  assert.equal(ground(w, 0, 1.2, 1, 11).p, null);
  assert.ok(solid(w, p, 16));
});

test('Cracker Drop ends with everyone out, and bots last a while', () => {
  const c = buildDrop();
  for (const seed of [1, 2, 3]) {
    const w = makeWorld(c);
    const rats = Array.from({ length: 8 }, (_, i) => makeRat(c, c.grid(i)));
    const bots = rats.map((_, i) => makeBot(i % 3, seed * 10 + i));
    let t = 0;
    const out = [];
    while (rats.filter((r) => r.st !== 'out').length > 1 && t < 240) {
      rats.forEach((r, i) => {
        if (r.st === 'out') return;
        stepRat(r, botDrop(bots[i], r, w, t, STEP, rats), w, t, STEP);
        if (r.st === 'out') out.push(`${'ENH'[i % 3]}${t.toFixed(0)}`);
      });
      for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) bump(rats[i], rats[j], false);
      t += STEP;
    }
    if (process.env.SHOW) console.log('drop', seed, t.toFixed(0) + 's', out.join(' '));
    assert.ok(t > 20 && t < 200, `round took ${t}`);
  }
});

test('crackers hold everyone until the count is over', () => {
  const c = buildDrop();
  const w = makeWorld(c);
  const r = makeRat(c, c.grid(0));
  for (let t = -3.4; t < 0; t += STEP) stepRat(r, still, w, t, STEP, []);
  assert.ok(Math.abs(r.y) < 0.1, `fell to ${r.y} before the start`);
});

test('teasing: at the rat next to you, who gets cross; never at one that has fallen, and not again at once', () => {
  const rat = (x, z, st = 'roll') => ({ r: { x, y: 0, z, st } });
  const [a, b, c, d] = [rat(0, 0), rat(1.4, 0.3), rat(-3, 0), rat(0.8, 0, 'fall')];
  assert.equal(neighbour(a, [a, b, c, d]), b);
  assert.equal(neighbour(a, [a, d]), null);
  const seen = [];
  const T = new Teasing(
    [a, b, c, d],
    (e, q) => (e === 'bleh' || e === 'cross') && seen.push([e, q]),
    () => 0.9,
  );
  assert.ok(T.start(a));
  assert.ok(!T.start(a), 'the tongue is out already');
  T.look(a);
  const at = (q) => ({ x: q.r.x, z: q.r.z, yaw: 0 });
  let bleh = 0,
    mad = 0;
  for (let t = 0; t < 4; t += 1 / 60) {
    T.update(1 / 60, true);
    const f = T.pose(a, at, { x: 0, z: -5 }, 1 / 60, {}),
      g = T.pose(b, at, { x: 0, z: -5 }, 1 / 60, {});
    bleh = Math.max(bleh, f.bleh);
    mad = Math.max(mad, g.mad);
    if (f.bleh > 0.5)
      assert.ok(f.blehYaw > 1.2 && f.blehYaw < 1.7, 'it looks to its left, where the other one is');
    if (g.mad > 0.5) assert.ok(g.madYaw < -1.2, 'and that one looks back');
  }
  assert.ok(bleh > 0.99 && mad > 0.99);
  assert.deepEqual(seen.slice(0, 2), [
    ['bleh', a],
    ['cross', b],
  ]);
  assert.equal(T.peep, null);
  assert.ok(TEASE_CD > TEASE_T && T.start(a), 'and once more');
  a.r.st = 'tumble';
  T.update(1 / 60, false);
  assert.equal(a.bleh, null, 'a knock wipes the grin off its face');
});

test('ice slides on in a bend, sand holds you back', () => {
  const far = (surf) => {
    const c = new Course();
    c.deck(400, 30, { surf }).done();
    const w = makeWorld(c),
      r = makeRat(c, { x: 0, y: 0, z: 4, yaw: 0 });
    let t = 0,
      top = 0;
    for (; t < 6; t += STEP) {
      stepRat(r, ahead, w, t, STEP, []);
      top = Math.max(top, r.vz);
    }
    // now sharply to one side: how far does it still go straight on?
    const z = r.z;
    for (; t < 9; t += STEP) stepRat(r, { ...still, x: 1 }, w, t, STEP, []);
    return { top, slid: r.z - z };
  };
  const wood = far('wood'),
    ice = far('ice'),
    sand = far('sand');
  assert.ok(ice.slid > wood.slid * 1.6, `ice ${ice.slid} wood ${wood.slid}`);
  assert.ok(sand.top < wood.top * 0.75, `sand ${sand.top} wood ${wood.top}`);
});

test('a spout throws you up and a gust shoves you aside, but only while they blow', () => {
  for (const kind of ['jet', 'gust']) {
    const c = new Course();
    c.deck(30, 30);
    if (kind === 'jet') c.jet(0, 15, 3, 0);
    else c.gust(15, 10, 1, 5, 0);
    c.done();
    const h = c.haz[0],
      f = kind === 'jet' ? jetHeight : gustForce;
    const w = makeWorld(c),
      r = makeRat(c, { x: h.x, y: 0, z: h.z, yaw: 0 });
    let moved = 0,
      calm = 0;
    for (let t = 0; t < h.per * 2; t += STEP) {
      const x = r.x,
        y = r.y;
      stepRat(r, still, w, t, STEP, []);
      const d = Math.abs(r.x - x) + Math.abs(r.y - y);
      if (f(h, t) > 0.3) moved = Math.max(moved, d);
      else if (t < 0.3) calm = Math.max(calm, d);
    }
    assert.ok(moved > 0.01, `${kind} did nothing`);
    assert.ok(calm < 0.05, `${kind} moved it while still: ${calm}`);
  }
});

test('every world has courses, and the room server knows how many there are', async () => {
  for (const w of WORLDS) assert.ok(LEVELS.filter((l) => worldOf(l.sky) === w).length >= 5, w.name);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  const src = await readFile(new URL('../src/worker.js', import.meta.url), 'utf8');
  assert.equal(+/const LEVELS = (\d+)/.exec(src)[1], LEVELS.length);
});

test('no checkpoint is a trap: from a standstill at each one, the next is reached', () => {
  LEVELS.forEach((l, i) => {
    const c = buildLevel(i);
    for (let k = 0; k < c.cps.length; k++)
      for (const [lev, lane] of [
        [0, -1.35],
        [2, 0.45],
      ]) {
        const w = makeWorld(c),
          r = makeRat(c, c.grid(0));
        r.lane = lane;
        r.cp = k;
        respawn(r, c);
        const b = makeBot(lev, 31 * k + lev * 7 + i);
        let t = 3 * k;
        const end = t + 70;
        while (t < end && !r.done && r.cp === k) {
          stepRat(r, botThink(b, r, w, t, STEP), w, t, STEP, []);
          t += STEP;
        }
        assert.ok(r.done || r.cp > k, `${l.name}: stuck at checkpoint ${k}, ${r.falls} falls`);
      }
  });
});

test('launch pads on corner decks point the way out, with room for a run-up before them', () => {
  LEVELS.forEach((l, i) => {
    const c = buildLevel(i);
    for (const h of c.haz.filter((q) => q.k === 'boost' || q.k === 'sponge')) {
      // (a little further on: in the middle of a corner the line itself still turns)
      const at = c.locate(h.x + Math.sin(h.yaw) * 2, h.y, h.z + Math.cos(h.yaw) * 2, -1);
      if (h.k === 'boost')
        assert.ok(
          Math.sin(h.yaw) * at.dx + Math.cos(h.yaw) * at.dz > 0.9,
          `${l.name}: a pad throws you off the course`,
        );
      const cp = c.cps.find((q) => q.on === h.on);
      if (cp)
        assert.ok(
          Math.hypot(h.x - cp.home.x, h.z - cp.home.z) > 1.9,
          `${l.name}: no run-up after checkpoint ${cp.i}`,
        );
    }
  });
});

test('in a race every bot gets home, whatever lane it starts in', () => {
  LEVELS.forEach((l, i) => {
    for (const [seat, lev] of [
      [0, 1],
      [3, 0],
      [5, 2],
      [7, 1],
    ]) {
      const c = buildLevel(i),
        w = makeWorld(c),
        r = makeRat(c, c.grid(seat));
      r.lane = ((seat % 4) - 1.5) * 0.9;
      const b = makeBot(lev, 7 + seat * 13 + 1234);
      let t = 0;
      for (; t < 200 && !r.done; t += STEP) stepRat(r, botThink(b, r, w, t, STEP), w, t, STEP, []);
      assert.ok(r.done, `${l.name}: seat ${seat} stuck at ${r.s.toFixed(0)} m after ${r.falls} falls`);
    }
  });
});
