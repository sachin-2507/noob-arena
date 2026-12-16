import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generate,
  solve,
  grade,
  isValidGrid,
  conflicts,
  rng,
  seedFrom,
  LEVELS,
  PEERS,
  UNITS,
} from '../public/js/engine.js';

test('units and peers', () => {
  assert.equal(UNITS.length, 27);
  for (const p of PEERS) assert.equal(p.length, 20);
});

test('every level makes a valid puzzle with exactly one answer', () => {
  for (const level of LEVELS)
    for (let k = 0; k < 6; k++) {
      const p = generate(level, rng(seedFrom(level + k)));
      assert.ok(isValidGrid(p.solution) && p.solution.every((d) => d >= 1 && d <= 9));
      assert.equal(solve(p.puzzle, 2).count, 1, `${level} #${k} has one answer`);
      p.puzzle.forEach((d, i) => d && assert.equal(d, p.solution[i]));
      assert.deepEqual(solve(p.puzzle, 2).solution, p.solution);
    }
});

test('levels get harder', () => {
  const clues = (l) => generate(l, rng(seedFrom('c' + l))).clues;
  assert.ok(clues('easy') > clues('medium'));
  assert.ok(clues('medium') > clues('expert'));
  for (let k = 0; k < 5; k++) assert.ok(grade(generate('easy', rng(k + 1)).puzzle).level <= 2);
});

test('the daily puzzle is the same for everyone', () => {
  const a = generate('medium', rng(seedFrom('noob-arena-sudoku-2026-12-16')));
  const b = generate('medium', rng(seedFrom('noob-arena-sudoku-2026-12-16')));
  assert.deepEqual(a.puzzle, b.puzzle);
});

test('conflicts and unsolvable grids', () => {
  const g = new Array(81).fill(0);
  g[0] = 5;
  g[8] = 5; // same row
  assert.deepEqual(
    [...conflicts(g)].sort((a, b) => a - b),
    [0, 8],
  );
  assert.equal(solve(g, 2).count, 0);
  assert.equal(isValidGrid(g), false);
});
