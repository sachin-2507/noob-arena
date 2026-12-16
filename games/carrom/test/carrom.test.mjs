// Tests for the carrom physics, rules and the computer player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, setup, canPlace, baseY, S, CR, SR, QUEEN, POCKETS } from '../public/js/physics.js';
import { newGame, applyShot, onBoard, targets, timeFoul } from '../public/js/rules.js';
import { chooseShot } from '../public/js/bot.js';

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A board with only the pieces listed on it. */
const only = (list) => {
  const p = [];
  for (let n = 0; n <= 19; n++) p.push({ n, x: 0, y: 0, on: false });
  for (const c of list) Object.assign(p[c.n], c, { on: true });
  return p;
};
const fake = (potted) => ({ potted, firstHit: potted[0] ?? -1 });

test('the opening position: 9 white, 9 black, the queen in the middle, nothing touching', () => {
  const p = setup(seeded(1));
  assert.equal(p.filter((c) => c.n >= 1 && c.n <= 9 && c.on).length, 9);
  assert.equal(p.filter((c) => c.n >= 10 && c.n <= 18 && c.on).length, 9);
  assert.deepEqual([p[QUEEN].x, p[QUEEN].y], [S / 2, S / 2]);
  const on = p.filter((c) => c.on);
  for (const a of on)
    for (const b of on) if (a.n < b.n) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 2 * CR);
});

test('the same shot always ends the same way, and pieces stay on the board', () => {
  const p = setup(seeded(4));
  p[0] = { n: 0, x: 470, y: baseY(0), on: true };
  const shot = { dx: 0.03, dy: -0.9995, power: 0.95 };
  const a = new Sim(p, shot).run().result();
  const b = new Sim(JSON.parse(JSON.stringify(p)), shot).run().result();
  assert.deepEqual(a, b);
  for (const c of a.filter((c) => c.on)) {
    const r = c.n ? CR : SR;
    assert.ok(c.x >= r - 0.5 && c.x <= S - r + 0.5 && c.y >= r - 0.5 && c.y <= S - r + 0.5);
  }
});

test('a straight shot sends a coin into a corner pocket', () => {
  const P = POCKETS[0];
  const coin = { n: 1, x: 300, y: 300 };
  const d = Math.hypot(coin.x - P.x, coin.y - P.y);
  const ux = (coin.x - P.x) / d,
    uy = (coin.y - P.y) / d;
  const st = { n: 0, x: coin.x + ux * 200, y: coin.y + uy * 200 };
  const sim = new Sim(only([coin, st]), { dx: -ux, dy: -uy, power: 0.6 }).run();
  assert.ok(sim.potted.includes(1));
});

test('the striker cannot be placed on a coin or off its line', () => {
  const p = only([{ n: 1, x: 500, y: baseY(0) }]);
  assert.equal(canPlace(p, 500, 0), false);
  assert.equal(canPlace(p, 500 + SR + CR + 1, 0), true);
  assert.equal(canPlace(p, 100, 0), false);
  assert.equal(canPlace(p, 500, 1), true);
});

test('rules: your coin keeps the turn, the striker is a foul, the queen needs cover', () => {
  let s = newGame(seeded(2), 0);
  const off = (st, ...ns) => st.pieces.map((c) => ({ ...c, on: c.on && !ns.includes(c.n) }));
  // pot a white: shoot again
  let n = applyShot(s, off(s, 1), fake([1]));
  assert.equal(n.turn, 0);
  assert.equal(onBoard(n, 0), 8);
  // the queen before any coin goes back
  let q = applyShot(s, off(s, QUEEN), fake([QUEEN]));
  assert.ok(q.pieces[QUEEN].on);
  assert.equal(q.turn, 1);
  // queen after a coin: must cover next shot
  q = applyShot(n, off(n, QUEEN), fake([QUEEN]));
  assert.equal(q.turn, 0);
  assert.equal(q.pending, true);
  assert.ok(targets(q).every((t) => t !== QUEEN));
  const covered = applyShot(q, off(q, 2), fake([2]));
  assert.deepEqual(covered.queen, { by: 0, covered: true });
  const missed = applyShot(q, off(q), fake([]));
  assert.equal(missed.queen, null);
  assert.ok(missed.pieces[QUEEN].on);
  assert.equal(missed.turn, 1);
  // striker in: foul, a potted coin comes back
  const foul = applyShot(n, off(n, 0), fake([0]));
  assert.ok(foul.last.foul);
  assert.equal(foul.turn, 1);
  assert.equal(onBoard(foul, 0), 9);
  // the other colour stays down and the turn passes
  const theirs = applyShot(n, off(n, 10), fake([10]));
  assert.equal(theirs.turn, 1);
  assert.equal(onBoard(theirs, 1), 8);
  // time out passes the turn
  assert.equal(timeFoul(n).turn, 1);
});

test('rules: clearing the board wins, but not before the queen is covered', () => {
  const s = newGame(seeded(3), 0);
  // white has one coin left and the queen is still on the board
  const pieces = s.pieces.map((c) => ({ ...c, on: c.on && !(c.n >= 2 && c.n <= 9) }));
  const st = { ...s, pieces };
  const last = applyShot(
    st,
    pieces.map((c) => ({ ...c, on: c.on && c.n !== 1 })),
    fake([1]),
  );
  assert.equal(last.over, null);
  assert.ok(last.pieces[1].on, 'the last coin comes back');
  // with the queen covered, the last coin wins
  const st2 = {
    ...st,
    queen: { by: 0, covered: true },
    pieces: pieces.map((c) => ({ ...c, on: c.on && c.n !== QUEEN })),
  };
  const win = applyShot(
    st2,
    st2.pieces.map((c) => ({ ...c, on: c.on && c.n !== 1 })),
    fake([1]),
  );
  assert.equal(win.over.winner, 0);
  assert.equal(win.over.points, 9 + 3);
});

test('the computer places legally and finishes games', () => {
  const rnd = seeded(9);
  for (let g = 0; g < 3; g++) {
    let s = newGame(rnd, g % 2);
    let shots = 0;
    while (!s.over && shots < 250) {
      const shot = chooseShot(s, ['easy', 'medium', 'hard'][g], rnd);
      assert.ok(canPlace(s.pieces, shot.x, s.turn), 'striker placed on a coin');
      const pieces = s.pieces.map((c) => (c.n === 0 ? { n: 0, x: shot.x, y: baseY(s.turn), on: true } : c));
      const sim = new Sim(pieces, shot).run();
      s = applyShot({ ...s, pieces }, sim.result(), sim);
      shots++;
    }
    assert.ok(s.over, 'game did not finish');
  }
});
