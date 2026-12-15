// Run with `npm test` from the repository root.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame,
  roll,
  move,
  pass,
  forfeit,
  legalMoves,
  results,
  HOME,
  SAFE,
  START,
} from '../public/js/rules.js';
import { botPick } from '../public/js/bots.js';
import { TRACK_CELLS, cellFor, rotate } from '../public/js/board.js';

// Like a real Ludo board, the track cuts diagonally round the four inner corners next to the centre.
const touches = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1;

test('track is 52 connected cells and every color enters its home column from the right square', () => {
  assert.equal(TRACK_CELLS.length, 52);
  assert.equal(new Set(TRACK_CELLS.map(String)).size, 52);
  for (let i = 0; i < 52; i++) {
    const [a, b] = [TRACK_CELLS[i], TRACK_CELLS[(i + 1) % 52]];
    assert.ok(touches(a, b), `cells ${i} and ${i + 1} touch`);
  }
  for (let c = 0; c < 4; c++)
    for (let p = 0; p < HOME - 1; p++) {
      const [a, b] = [cellFor(c, p), cellFor(c, p + 1)];
      assert.ok(touches(a, b), `color ${c} step ${p}`);
    }
});

test('rotation puts each color bottom-left', () => {
  for (let c = 0; c < 4; c++) {
    const [x, y] = rotate(cellFor(c, -1, 0), c);
    assert.ok(x < 6 && y > 9, `color ${c} base ends up bottom-left`);
  }
});

test('a token leaves the base only on a six, and a six rolls again', () => {
  const s = newGame({ players: 2 });
  assert.deepEqual(roll(s, 3).moves, []);
  assert.equal(s.phase, 'nomove');
  pass(s);
  assert.equal(s.turn, 2);
  s.turn = 0;
  s.phase = 'roll';
  assert.deepEqual(roll(s, 6).moves, [0, 1, 2, 3]);
  const a = move(s, 1);
  assert.equal(s.tokens[0][1], 0);
  assert.ok(a.extra);
  assert.equal(s.turn, 0);
  assert.equal(s.phase, 'roll');
});

test('landing on an opponent captures it, except on safe squares', () => {
  const s = newGame({ players: 2 });
  s.tokens[0][0] = 14; // red on track square 14
  s.tokens[2][0] = (14 + 3 - START[2] + 52) % 52; // yellow 3 squares ahead, on square 17 (not safe)
  assert.ok(!SAFE.has(17));
  roll(s, 3);
  const a = move(s, 0);
  assert.equal(a.caps.length, 1);
  assert.equal(s.tokens[2][0], -1);
  assert.ok(a.extra, 'capturing gives another roll');

  const t = newGame({ players: 2 });
  t.tokens[0][0] = 5;
  t.tokens[2][0] = (8 - START[2] + 52) % 52; // yellow on the star at square 8
  assert.ok(SAFE.has(8));
  roll(t, 3);
  assert.equal(move(t, 0).caps.length, 0);
  assert.notEqual(t.tokens[2][0], -1);
});

test('home needs an exact roll', () => {
  const s = newGame({ players: 2 });
  s.tokens[0] = [HOME - 2, HOME, HOME, HOME];
  assert.deepEqual(roll(s, 3).moves, []);
  s.phase = 'roll';
  s.turn = 0;
  roll(s, 2);
  const a = move(s, 0);
  assert.ok(a.home && a.finished);
  assert.deepEqual(s.ranks, [0, 2]);
  assert.equal(s.phase, 'over');
});

test('three sixes in a row lose the turn', () => {
  const s = newGame({ players: 2, mode: 'quick' });
  for (let i = 0; i < 2; i++) {
    roll(s, 6);
    move(s, 0);
  }
  const a = roll(s, 6);
  assert.ok(a.three6);
  pass(s);
  assert.equal(s.turn, 2);
});

test('a player who leaves ranks last and the game goes on', () => {
  const s = newGame({ players: 3 });
  forfeit(s, 0);
  assert.equal(s.turn, 1);
  assert.deepEqual(s.seats, [1, 2]);
  forfeit(s, 2);
  assert.equal(s.phase, 'over');
  assert.deepEqual(results(s), [1, 2, 0]);
});

test('thousands of bot games always finish with every player ranked once', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (const players of [2, 3, 4])
    for (const mode of ['classic', 'quick'])
      for (let g = 0; g < 400; g++) {
        const s = newGame({ players, mode });
        let steps = 0;
        while (s.phase !== 'over') {
          assert.ok(++steps < 20000, 'game ends');
          if (s.phase === 'roll') roll(s, 1 + Math.floor(rnd() * 6));
          else if (s.phase === 'nomove') pass(s);
          else {
            const k = botPick(s, ['easy', 'normal', 'hard'][g % 3], rnd);
            assert.ok(legalMoves(s).some((m) => m.k === k));
            move(s, k);
          }
          for (const c of s.seats) for (const p of s.tokens[c]) assert.ok(p >= -1 && p <= HOME);
        }
        assert.equal(new Set(results(s)).size, players);
      }
});

test('settle ranks the players still racing by progress', async () => {
  const { settle } = await import('../public/js/rules.js');
  const s = newGame({ players: 4, mode: 'classic' });
  s.tokens = [
    [56, 56, 56, 56],
    [10, -1, -1, -1],
    [40, 30, -1, -1],
    [5, 5, 5, 5],
  ];
  s.ranks = [0];
  const a = settle(s);
  assert.equal(a.k, 'settle');
  assert.equal(s.phase, 'over');
  assert.deepEqual(results(s), [0, 2, 3, 1]);
});
