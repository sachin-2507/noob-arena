// Sudoku engine: solver, puzzle generator and difficulty grading. No DOM, so it runs in a Web Worker,
// in the page and in the tests. A grid is an array of 81 numbers (0 = empty), row by row.

export const LEVELS = ['easy', 'medium', 'hard', 'expert'];

// Which row, column and box each cell is in, and the 27 units (rows, columns, boxes) as cell lists.
export const ROW = [],
  COL = [],
  BOX = [];
for (let i = 0; i < 81; i++) {
  ROW[i] = Math.floor(i / 9);
  COL[i] = i % 9;
  BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3);
}
export const UNITS = [];
for (let u = 0; u < 9; u++) UNITS.push([...Array(9)].map((_, k) => u * 9 + k)); // rows
for (let u = 0; u < 9; u++) UNITS.push([...Array(9)].map((_, k) => k * 9 + u)); // columns
for (let u = 0; u < 9; u++) {
  const r0 = Math.floor(u / 3) * 3,
    c0 = (u % 3) * 3;
  UNITS.push([...Array(9)].map((_, k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3))); // boxes
}
/** The 20 other cells that share a row, column or box with each cell. */
export const PEERS = [...Array(81)].map((_, i) => {
  const s = new Set();
  for (const u of UNITS) if (u.includes(i)) for (const j of u) if (j !== i) s.add(j);
  return [...s];
});

const bit = (d) => 1 << d; // digits 1..9 use bits 1..9
const ALL = 0b1111111110;
const popcount = (m) => {
  let n = 0;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
};
const digitsOf = (m) => {
  const out = [];
  for (let d = 1; d <= 9; d++) if (m & bit(d)) out.push(d);
  return out;
};

/** Small, fast seeded random numbers (mulberry32), so a daily puzzle is the same for everyone. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const seedFrom = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};
const shuffle = (a, r) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** True if no digit appears twice in any row, column or box (empty cells are fine). */
export function isValidGrid(g) {
  for (const u of UNITS) {
    let seen = 0;
    for (const i of u) {
      const d = g[i];
      if (!d) continue;
      if (seen & bit(d)) return false;
      seen |= bit(d);
    }
  }
  return true;
}

/**
 * Counts solutions up to `limit` by backtracking (most-constrained cell first).
 * Returns { count, solution } where solution is the first one found.
 * `order` shuffles the digits tried, which is how random full grids are made.
 */
export function solve(grid, limit = 2, r = null) {
  const g = grid.slice();
  if (!isValidGrid(g)) return { count: 0, solution: null };
  const rows = new Array(9).fill(0),
    cols = new Array(9).fill(0),
    boxes = new Array(9).fill(0);
  const empty = [];
  for (let i = 0; i < 81; i++) {
    const d = g[i];
    if (d) {
      rows[ROW[i]] |= bit(d);
      cols[COL[i]] |= bit(d);
      boxes[BOX[i]] |= bit(d);
    } else empty.push(i);
  }
  let count = 0,
    solution = null;
  const rec = (n) => {
    if (n === empty.length) {
      count++;
      if (!solution) solution = g.slice();
      return count >= limit;
    }
    // pick the empty cell with the fewest candidates
    let best = n,
      bestMask = 0,
      bestN = 10;
    for (let k = n; k < empty.length; k++) {
      const i = empty[k];
      const m = ALL & ~(rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]);
      const c = popcount(m);
      if (c < bestN) {
        bestN = c;
        best = k;
        bestMask = m;
        if (c <= 1) break;
      }
    }
    if (bestN === 0) return false;
    [empty[n], empty[best]] = [empty[best], empty[n]];
    const i = empty[n];
    const ds = digitsOf(bestMask);
    if (r) shuffle(ds, r);
    for (const d of ds) {
      g[i] = d;
      rows[ROW[i]] |= bit(d);
      cols[COL[i]] |= bit(d);
      boxes[BOX[i]] |= bit(d);
      if (rec(n + 1)) return true;
      rows[ROW[i]] &= ~bit(d);
      cols[COL[i]] &= ~bit(d);
      boxes[BOX[i]] &= ~bit(d);
    }
    g[i] = 0;
    [empty[n], empty[best]] = [empty[best], empty[n]];
    return false;
  };
  rec(0);
  return { count, solution };
}

/**
 * Solves like a person would, with the techniques below, and reports the hardest one needed:
 *   1 naked single, 2 hidden single, 3 locked candidates (pointing / claiming), 4 naked or hidden pair.
 * Returns { solved, level }. level is 0 for a grid that is already full.
 */
export function grade(grid) {
  const g = grid.slice();
  const cand = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    let m = ALL;
    for (const p of PEERS[i]) if (g[p]) m &= ~bit(g[p]);
    cand[i] = m;
  }
  const place = (i, d) => {
    g[i] = d;
    cand[i] = 0;
    for (const p of PEERS[i]) cand[p] &= ~bit(d);
  };
  let level = 0;
  for (;;) {
    if (g.every((d) => d)) return { solved: true, level };
    if (g.some((d, i) => !d && !cand[i])) return { solved: false, level }; // contradiction
    // 1. naked singles: a cell with one candidate left
    let progress = false;
    for (let i = 0; i < 81; i++)
      if (!g[i] && popcount(cand[i]) === 1) {
        place(i, digitsOf(cand[i])[0]);
        progress = true;
      }
    if (progress) {
      level = Math.max(level, 1);
      continue;
    }
    // 2. hidden singles: a digit that fits in only one cell of a unit
    for (const u of UNITS)
      for (let d = 1; d <= 9; d++) {
        let spot = -1,
          n = 0;
        for (const i of u)
          if (!g[i] && cand[i] & bit(d)) {
            spot = i;
            n++;
          }
        if (n === 1) {
          place(spot, d);
          progress = true;
        }
      }
    if (progress) {
      level = Math.max(level, 2);
      continue;
    }
    // 3. locked candidates: inside a box a digit sits on one row/column only (or the reverse)
    for (let b = 0; b < 9; b++) {
      const box = UNITS[18 + b];
      for (let d = 1; d <= 9; d++) {
        const spots = box.filter((i) => !g[i] && cand[i] & bit(d));
        if (spots.length < 2) continue;
        for (const [KEY, base] of [
          [ROW, 0],
          [COL, 9],
        ]) {
          const line = KEY[spots[0]];
          if (!spots.every((i) => KEY[i] === line)) continue;
          for (const i of UNITS[base + line])
            if (BOX[i] !== b && !g[i] && cand[i] & bit(d)) {
              cand[i] &= ~bit(d);
              progress = true;
            }
        }
      }
    }
    for (let l = 0; l < 18; l++) {
      const line = UNITS[l];
      for (let d = 1; d <= 9; d++) {
        const spots = line.filter((i) => !g[i] && cand[i] & bit(d));
        if (spots.length < 2) continue;
        const b = BOX[spots[0]];
        if (!spots.every((i) => BOX[i] === b)) continue;
        for (const i of UNITS[18 + b])
          if (!line.includes(i) && !g[i] && cand[i] & bit(d)) {
            cand[i] &= ~bit(d);
            progress = true;
          }
      }
    }
    if (progress) {
      level = Math.max(level, 3);
      continue;
    }
    // 4. naked pairs and hidden pairs
    for (const u of UNITS) {
      const open = u.filter((i) => !g[i]);
      for (let a = 0; a < open.length; a++)
        for (let b = a + 1; b < open.length; b++) {
          const m = cand[open[a]];
          if (popcount(m) !== 2 || cand[open[b]] !== m) continue;
          for (const i of open)
            if (i !== open[a] && i !== open[b] && cand[i] & m) {
              cand[i] &= ~m;
              progress = true;
            }
        }
      for (let d1 = 1; d1 <= 9; d1++)
        for (let d2 = d1 + 1; d2 <= 9; d2++) {
          const s1 = open.filter((i) => cand[i] & bit(d1)),
            s2 = open.filter((i) => cand[i] & bit(d2));
          if (s1.length !== 2 || s2.length !== 2 || s1[0] !== s2[0] || s1[1] !== s2[1]) continue;
          const m = bit(d1) | bit(d2);
          for (const i of s1)
            if (cand[i] & ~m) {
              cand[i] &= m;
              progress = true;
            }
        }
    }
    if (progress) {
      level = Math.max(level, 4);
      continue;
    }
    return { solved: false, level: 5 }; // needs something harder (or guessing)
  }
}

/** A random full, valid grid. */
export function fullGrid(r) {
  return solve(new Array(81).fill(0), 1, r).solution;
}

// What each level aims for: how many clues to leave, and which solving techniques it may (min..max) need.
const TARGET = {
  easy: { clues: 40, min: 1, max: 2 },
  medium: { clues: 32, min: 2, max: 2 },
  hard: { clues: 27, min: 3, max: 4 },
  expert: { clues: 22, min: 4, max: 5 },
};

/** Removes clues (in mirrored pairs, so the puzzle looks tidy) while the answer stays unique. */
function carve(sol, clues, r) {
  const puz = sol.slice();
  let left = 81;
  const cells = shuffle([...Array(41).keys()], r); // 0..40: each cell with its mirror 80-i
  for (const i of cells) {
    if (left <= clues) break;
    const j = 80 - i;
    const keep = [puz[i], puz[j]];
    puz[i] = puz[j] = 0;
    if (solve(puz, 2).count === 1) left -= i === j ? 1 : 2;
    else [puz[i], puz[j]] = keep;
  }
  return puz;
}

/**
 * Makes a puzzle with exactly one answer, aimed at a level. Returns
 * { puzzle, solution, level, clues, rating } where rating is the hardest technique needed (see grade).
 */
export function generate(level = 'medium', r = Math.random) {
  const t = TARGET[level] || TARGET.medium;
  let best = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const solution = fullGrid(r);
    const puzzle = carve(solution, t.clues, r);
    const { level: rating } = grade(puzzle);
    const clues = puzzle.filter(Boolean).length;
    const cand = { puzzle, solution, level, clues, rating };
    if (rating >= t.min && rating <= t.max) return cand;
    // keep the closest attempt in case none hits the target
    const miss = (c) => (c.rating < t.min ? t.min - c.rating : c.rating - t.max);
    if (!best || miss(cand) < miss(best)) best = cand;
  }
  return best;
}

/** Cells whose digit clashes with another digit in the same row, column or box. */
export function conflicts(g) {
  const bad = new Set();
  for (const u of UNITS) {
    const at = new Map();
    for (const i of u) {
      const d = g[i];
      if (!d) continue;
      if (at.has(d)) {
        bad.add(i);
        bad.add(at.get(d));
      } else at.set(d, i);
    }
  }
  return bad;
}
