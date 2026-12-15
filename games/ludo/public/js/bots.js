// Bot players: score every legal move and pick the best one.
// Shared by the browser and the server, like rules.js.
import { legalMoves, trackSquare, SAFE, HOME, LAST_TRACK } from './rules.js';

export const LEVELS = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

/** How many opponent tokens could hit square sq next turn (1-6 squares behind it on their path). */
function threats(s, c, sq) {
  if (sq === null || SAFE.has(sq)) return 0;
  let n = 0;
  for (const o of s.seats) {
    if (o === c) continue;
    for (const p of s.tokens[o]) {
      const os = trackSquare(o, p);
      if (os === null) continue;
      const d = (sq - os + 52) % 52;
      if (d >= 1 && d <= 6 && p + d <= LAST_TRACK) n++;
    }
  }
  return n;
}

/** Opponent tokens 1-6 squares ahead of sq: targets for next turn. */
function targets(s, c, sq) {
  if (sq === null) return 0;
  let n = 0;
  for (const o of s.seats) {
    if (o === c) continue;
    for (const p of s.tokens[o]) {
      const os = trackSquare(o, p);
      if (os === null || SAFE.has(os)) continue;
      const d = (os - sq + 52) % 52;
      if (d >= 1 && d <= 6) n++;
    }
  }
  return n;
}

function captures(s, c, sq) {
  if (sq === null || SAFE.has(sq)) return 0;
  let n = 0;
  for (const o of s.seats) if (o !== c) for (const p of s.tokens[o]) if (trackSquare(o, p) === sq) n++;
  return n;
}

/** Returns the token index to move, or null if there is no legal move. */
export function botPick(s, level = 'normal', rnd = Math.random) {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0].k;
  if (level === 'easy' && rnd() < 0.45) return moves[Math.floor(rnd() * moves.length)].k;
  const c = s.turn;
  const sharp = level === 'hard' ? 1.4 : 1;
  let best = null,
    bestScore = -Infinity;
  for (const m of moves) {
    const to = trackSquare(c, m.to),
      from = trackSquare(c, m.from);
    let sc = m.to * 0.35; // progress
    sc += captures(s, c, to) * 100 * sharp;
    if (m.to === HOME) sc += 70;
    else if (m.to > LAST_TRACK) sc += 30; // safe in the home column
    if (m.from === -1) sc += 45;
    if (to !== null && SAFE.has(to)) sc += 22;
    sc -= threats(s, c, to) * 38 * sharp;
    if (from !== null) sc += threats(s, c, from) * 26 * sharp; // escaping danger
    if (level === 'hard') {
      sc += targets(s, c, to) * 9; // chase opponents
      if (m.to > 44 && m.to <= LAST_TRACK) sc += 6; // nearly safe: push on to the home column
    } else sc += rnd() * (level === 'easy' ? 40 : 24);
    if (sc > bestScore) {
      bestScore = sc;
      best = m.k;
    }
  }
  return best;
}
