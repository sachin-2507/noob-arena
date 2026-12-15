// Ludo rules. Pure functions on a plain JSON state, shared by the browser (games with bots)
// and the server (online rooms), so both always play by exactly the same rules.
//
// Colors go clockwise: 0 red (bottom-left base), 1 green (top-left), 2 yellow (top-right),
// 3 blue (bottom-right). A token's position is counted from its own start square:
//   -1       waiting in its base
//   0..50    on the shared track (51 squares)
//   51..55   in its own home column
//   56       home (finished)

export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const TRACK = 52;
export const LAST_TRACK = 50;
export const HOME = 56;
export const START = [0, 13, 26, 39]; // each color's start square on the shared track
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]); // start squares and stars: no captures here
export const MODES = {
  classic: { name: 'Classic', tokens: 4, startOut: false },
  quick: { name: 'Quick', tokens: 2, startOut: true },
};

/** Colors taking part for a player count: 2 players sit opposite each other. */
export const seatsFor = (n) => (n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3]);

/** Square on the shared track for color c at position p, or null if not on the shared track. */
export const trackSquare = (c, p) => (p >= 0 && p <= LAST_TRACK ? (START[c] + p) % TRACK : null);

export function newGame({ players = 4, mode = 'classic', first = null, id = '' } = {}) {
  const m = MODES[mode] || MODES.classic;
  const seats = seatsFor(players);
  const tokens = [null, null, null, null];
  for (const c of seats) tokens[c] = Array(m.tokens).fill(m.startOut ? 0 : -1);
  return {
    id,
    mode: MODES[mode] ? mode : 'classic',
    seats,
    tokens,
    turn: first != null && seats.includes(first) ? first : seats[0],
    phase: 'roll', // roll | move | nomove | over
    dice: 0,
    sixes: 0,
    ranks: [], // colors in the order they finished
    caps: [0, 0, 0, 0], // captures per color
    n: 0, // action counter, so stale messages can be ignored
  };
}

export const done = (s, c) => s.tokens[c].every((p) => p === HOME);
export const active = (s) => s.seats.filter((c) => !s.ranks.includes(c));

/** Tokens the current player may move with the current dice, as [{ k, from, to }]. */
export function legalMoves(s) {
  if (s.phase !== 'move' && s.phase !== 'nomove') return [];
  const c = s.turn,
    d = s.dice,
    out = [];
  s.tokens[c].forEach((p, k) => {
    if (p === -1) {
      if (d === 6) out.push({ k, from: -1, to: 0 });
    } else if (p < HOME && p + d <= HOME) out.push({ k, from: p, to: p + d });
  });
  return out;
}

/** Roll the dice (value 1-6 comes from the caller, so the server can use a secure random source). */
export function roll(s, v) {
  if (s.phase !== 'roll') throw new Error('not time to roll');
  const c = s.turn;
  s.n++;
  s.dice = v;
  s.sixes = v === 6 ? s.sixes + 1 : 0;
  if (s.sixes === 3) {
    // three sixes in a row: the turn is lost
    s.phase = 'nomove';
    return { k: 'roll', c, v, moves: [], three6: true };
  }
  s.phase = 'move';
  const moves = legalMoves(s).map((m) => m.k);
  if (!moves.length) s.phase = 'nomove';
  return { k: 'roll', c, v, moves };
}

/** Move token k of the current player. */
export function move(s, k) {
  if (s.phase !== 'move') throw new Error('not time to move');
  const c = s.turn;
  const m = legalMoves(s).find((x) => x.k === k);
  if (!m) throw new Error('illegal move');
  s.n++;
  s.tokens[c][k] = m.to;
  const caps = [];
  const sq = trackSquare(c, m.to);
  if (sq !== null && !SAFE.has(sq)) {
    for (const o of s.seats) {
      if (o === c) continue;
      s.tokens[o].forEach((p, j) => {
        if (trackSquare(o, p) === sq) {
          caps.push({ c: o, tok: j, from: p });
          s.tokens[o][j] = -1;
        }
      });
    }
  }
  s.caps[c] += caps.length;
  const home = m.to === HOME;
  const finished = home && done(s, c);
  if (finished) s.ranks.push(c);
  const extra = !finished && (s.dice === 6 || caps.length > 0 || home);
  const a = { k: 'move', c, tok: k, from: m.from, to: m.to, caps, home, finished, extra };
  if (extra) {
    if (s.dice !== 6) s.sixes = 0;
    s.phase = 'roll';
    s.dice = 0;
  } else nextTurn(s);
  return a;
}

/** End a turn that had no move (after the dice has been shown). */
export function pass(s) {
  if (s.phase !== 'nomove') throw new Error('nothing to pass');
  const c = s.turn;
  s.n++;
  nextTurn(s);
  return { k: 'pass', c };
}

function nextTurn(s) {
  s.sixes = 0;
  s.dice = 0;
  const left = active(s);
  if (left.length <= 1) {
    s.ranks.push(...left);
    s.phase = 'over';
    return;
  }
  let c = s.turn; // walk clockwise round all four colors; works even if s.turn has just left
  do c = (c + 1) % 4;
  while (!left.includes(c));
  s.turn = c;
  s.phase = 'roll';
}

/** A player who leaves forfeits: their tokens leave the board, they rank last and the game goes on. */
export function forfeit(s, c) {
  if (s.phase === 'over' || s.ranks.includes(c) || !s.seats.includes(c)) return null;
  s.n++;
  s.forfeits = [...(s.forfeits || []), c];
  s.seats = s.seats.filter((x) => x !== c);
  if (active(s).length <= 1 || s.turn === c) nextTurn(s);
  return { k: 'forfeit', c };
}

/**
 * End the game now, for when nobody is left who needs to watch it to the end (only bots are still
 * racing). The players still racing are ranked by how far along their tokens are.
 */
export function settle(s) {
  if (s.phase === 'over') return null;
  s.n++;
  const score = (c) => s.tokens[c].reduce((t, p) => t + (p < 0 ? -8 : p), 0);
  s.ranks.push(...active(s).sort((a, b) => score(b) - score(a)));
  s.phase = 'over';
  s.dice = 0;
  return { k: 'settle' };
}

/** Final order including players who left (they come last). */
export const results = (s) => [...s.ranks, ...(s.forfeits || []).slice().reverse()];
