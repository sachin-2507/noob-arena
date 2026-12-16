// Tests for the pool physics, the 8-ball rules and the computer player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, rack, canPlace, W, H, R, HEAD_X } from '../public/js/physics.js';
import { newGame, applyShot, targets, timeFoul } from '../public/js/rules.js';
import { chooseShot } from '../public/js/bot.js';

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const only = (list) => {
  const balls = [];
  for (let n = 0; n < 16; n++) balls.push({ n, x: 0, y: 0, on: false });
  for (const b of list) Object.assign(balls[b.n], b, { on: true });
  return balls;
};
const shoot = (balls, from, to, power, spin = {}) => {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    l = Math.hypot(dx, dy);
  return new Sim(balls, { dx: dx / l, dy: dy / l, power, spinX: 0, spinY: 0, ...spin }).run();
};

test('the same shot always ends the same way', () => {
  const balls = rack(seeded(7));
  balls[0] = { n: 0, x: 200, y: 260, on: true };
  const shot = { dx: 0.999, dy: -0.04, power: 0.95, spinX: 0.2, spinY: -0.3 };
  const a = new Sim(balls, shot).run().result();
  const b = new Sim(JSON.parse(JSON.stringify(balls)), shot).run().result();
  assert.deepEqual(a, b);
  // and it actually breaks the rack
  assert.ok(a.some((x, i) => i > 0 && Math.hypot(x.x - balls[i].x, x.y - balls[i].y) > 50));
});

test('a straight shot pots a ball in the corner and the middle', () => {
  let balls = only([
    { n: 0, x: 300, y: 300 },
    { n: 1, x: 150, y: 150 },
  ]);
  let sim = shoot(balls, balls[0], balls[1], 0.5);
  assert.deepEqual(sim.potted, [1]);
  balls = only([
    { n: 0, x: 500, y: 300 },
    { n: 2, x: 500, y: 150 },
  ]);
  sim = shoot(balls, balls[0], balls[2], 0.5);
  assert.deepEqual(sim.potted, [2]);
});

test('balls stay on the table and never overlap at rest', () => {
  const rnd = seeded(3);
  for (let k = 0; k < 30; k++) {
    const balls = rack(rnd);
    balls[0] = { n: 0, x: 100 + rnd() * 140, y: 60 + rnd() * 380, on: true };
    const a = rnd() * Math.PI * 2;
    const end = new Sim(balls, {
      dx: Math.cos(a),
      dy: Math.sin(a),
      power: 0.3 + rnd() * 0.7,
      spinX: 0,
      spinY: 0,
    })
      .run()
      .result()
      .filter((b) => b.on);
    for (const b of end) {
      assert.ok(
        b.x >= R - 1 && b.x <= W - R + 1 && b.y >= R - 1 && b.y <= H - R + 1,
        `ball ${b.n} off the table`,
      );
      for (const c of end)
        if (c.n > b.n) assert.ok(Math.hypot(b.x - c.x, b.y - c.y) > 2 * R - 0.6, 'overlap');
    }
  }
});

test('8-ball rules: groups, fouls, winning and losing', () => {
  const sim = (potted, firstHit = 1, rail = true) => ({ potted, firstHit, railAfterHit: rail });
  let s = newGame(seeded(1), 0);
  s.breakShot = false;
  s.kitchen = false;
  s.ballInHand = false;
  // potting a solid on an open table makes you solids, and you go again
  const res = s.balls.map((b) => ({ ...b, on: b.n !== 3 }));
  let n = applyShot(s, res, sim([3], 3));
  assert.deepEqual(n.groups, ['solids', 'stripes']);
  assert.equal(n.turn, 0);
  assert.equal(n.last.assigned, 'solids');
  // hitting the other group first is a foul: ball in hand for the opponent
  let f = applyShot(n, n.balls, sim([], 9));
  assert.ok(f.last.foul);
  assert.equal(f.turn, 1);
  assert.equal(f.ballInHand, true);
  // the cue ball in a pocket is a foul and comes back
  const scratch = n.balls.map((b) => ({ ...b, on: b.n !== 0 }));
  f = applyShot(n, scratch, sim([0], 1));
  assert.equal(f.turn, 1);
  assert.ok(f.balls[0].on);
  // the 8 before your group is cleared loses
  const early = n.balls.map((b) => ({ ...b, on: b.n !== 8 }));
  f = applyShot(n, early, sim([8], 1));
  assert.deepEqual(f.over, { winner: 1, reason: 'potted the 8 too early' });
  // with your group cleared, the 8 wins
  const cleared = { ...n, balls: n.balls.map((b) => ({ ...b, on: !(b.n >= 1 && b.n <= 7) })) };
  assert.deepEqual(targets(cleared, 0), [8]);
  const win = cleared.balls.map((b) => ({ ...b, on: b.on && b.n !== 8 }));
  f = applyShot(cleared, win, sim([8], 8));
  assert.deepEqual(f.over, { winner: 0, reason: 'potted the 8' });
  // ...but not with the cue ball following it in
  const both = cleared.balls.map((b) => ({ ...b, on: b.on && b.n !== 8 && b.n !== 0 }));
  f = applyShot(cleared, both, sim([8, 0], 8));
  assert.equal(f.over.winner, 1);
  // running out of time hands the table over
  const t = timeFoul(n);
  assert.equal(t.turn, 1);
  assert.equal(t.ballInHand, true);
});

test('the 8 on the break is put back on the spot', () => {
  const s = newGame(seeded(2), 0);
  const res = s.balls.map((b) => ({ ...b, on: b.n !== 8 }));
  const n = applyShot(s, res, { potted: [8], firstHit: 1, railAfterHit: true });
  assert.equal(n.over, null);
  assert.ok(n.balls[8].on);
  assert.ok(n.last.respot);
});

test('the computer plays legal shots and finishes games', () => {
  const rnd = seeded(11);
  for (let g = 0; g < 4; g++) {
    let s = newGame(rnd, g % 2);
    let shots = 0;
    while (!s.over && shots < 200) {
      const shot = chooseShot(s, g % 2 ? 'hard' : 'easy', rnd);
      let balls = s.balls;
      if (shot.cue) {
        assert.ok(s.ballInHand, 'placed the cue ball without ball in hand');
        assert.ok(canPlace(s.balls, shot.cue.x, shot.cue.y, s.kitchen), 'cue ball placed on another ball');
        if (s.kitchen) assert.ok(shot.cue.x <= HEAD_X);
        balls = s.balls.map((b) => (b.n === 0 ? { n: 0, ...shot.cue, on: true } : b));
      }
      const sim = new Sim(balls, shot).run();
      s = applyShot({ ...s, balls }, sim.result(), sim);
      shots++;
    }
    assert.ok(s.over, 'game did not finish');
  }
});
