// The computer player: iterative-deepening alpha-beta search with a transposition table, quiescence
// search, killer and history move ordering and null-move pruning. Evaluation is material plus
// piece-square tables, blended between middlegame and endgame. Levels add mistakes on purpose.
import {
  Chess,
  PAWN,
  KNIGHT,
  BISHOP,
  ROOK,
  QUEEN,
  KING,
  WHITE,
  typeOf,
  colorOf,
  mFrom,
  mTo,
  mFlags,
  mPromo,
  CAPTURE,
  PROMO,
} from './chess.js';

const VAL = [0, 100, 320, 330, 500, 900, 0];
// prettier-ignore
const PST = [
  [],
  [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5,
   0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30,
   -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10,
   -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5,
   -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5,
   0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
   -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10,
   20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
];
// prettier-ignore
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30,
  -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30,
  -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
const PHASE = [0, 0, 1, 1, 2, 4, 0]; // 24 = full middlegame

const MATE = 100000;
const INF = 1e9;

/** Score from the side to move's point of view, in centipawns. */
export function evaluate(c) {
  const b = c.b;
  let mg = 0,
    phase = 0,
    bishops = [0, 0],
    mat = [0, 0];
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (!p) continue;
    const t = typeOf(p),
      white = colorOf(p) === WHITE;
    phase += PHASE[t];
    if (t === BISHOP) bishops[white ? 0 : 1]++;
    if (t !== KING) mat[white ? 0 : 1] += VAL[t];
    if (t === KING) continue;
    const v = VAL[t] + PST[t][white ? s : s ^ 56];
    mg += white ? v : -v;
  }
  phase = Math.min(24, phase);
  const kw = c.king[0],
    kb = c.king[1];
  // king: safety table in the middlegame, centralise in the endgame
  const kingW = (PST[KING][kw] * phase + KING_END[kw] * (24 - phase)) / 24;
  const kingB = (PST[KING][kb ^ 56] * phase + KING_END[kb ^ 56] * (24 - phase)) / 24;
  let score = mg + kingW - kingB;
  if (bishops[0] >= 2) score += 30;
  if (bishops[1] >= 2) score -= 30;
  // winning endgames: drive the other king to the edge and walk your own king over
  const diff = mat[0] - mat[1];
  if (phase < 10 && Math.abs(diff) >= 300) {
    const loser = diff > 0 ? kb : kw,
      winner = diff > 0 ? kw : kb;
    const lr = loser >> 3,
      lf = loser & 7;
    const centre = Math.max(3 - lr, lr - 4) + Math.max(3 - lf, lf - 4);
    const dist = Math.abs(lr - (winner >> 3)) + Math.abs(lf - (winner & 7));
    const mop = centre * 12 + (14 - dist) * 5;
    score += diff > 0 ? mop : -mop;
  }
  return c.turn === WHITE ? score : -score;
}

// Transposition table: 2^18 entries in typed arrays.
const TT_BITS = 18,
  TT_SIZE = 1 << TT_BITS,
  TT_MASK = TT_SIZE - 1;
const ttKey = new Int32Array(TT_SIZE),
  ttMove = new Int32Array(TT_SIZE),
  ttScore = new Int32Array(TT_SIZE),
  ttDepth = new Int8Array(TT_SIZE),
  ttFlag = new Int8Array(TT_SIZE); // 1 exact, 2 lower bound, 3 upper bound

class Timeout extends Error {}

export class Searcher {
  constructor(chess) {
    this.c = chess;
    this.killers = [];
    this.hist = new Int32Array(64 * 64);
  }

  order(moves, ply, ttm) {
    const b = this.c.b;
    const k = this.killers[ply] || [];
    const score = (m) => {
      if (m === ttm) return 1e7;
      const fl = mFlags(m);
      if (fl & CAPTURE) {
        const victim = typeOf(b[mTo(m)]) || PAWN;
        return 1e6 + VAL[victim] * 10 - VAL[typeOf(b[mFrom(m)])] / 10;
      }
      if (fl & PROMO) return 9e5 + mPromo(m);
      if (m === k[0]) return 8e5;
      if (m === k[1]) return 7e5;
      return this.hist[mFrom(m) * 64 + mTo(m)];
    };
    const sc = new Map(moves.map((m) => [m, score(m)]));
    return moves.sort((a, b2) => sc.get(b2) - sc.get(a));
  }

  tick() {
    if ((++this.nodes & 2047) === 0 && Date.now() > this.deadline) throw new Timeout();
  }

  quiesce(alpha, beta, ply) {
    this.tick();
    const c = this.c;
    const stand = evaluate(c);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply > 40) return stand;
    const us = c.turn;
    for (const m of this.order(c.pseudo(true), ply, 0)) {
      // delta pruning: even winning this piece can't raise alpha
      if (!(mFlags(m) & PROMO) && stand + VAL[typeOf(c.b[mTo(m)]) || PAWN] + 200 < alpha) continue;
      c.make(m);
      if (c.attacked(c.king[us ? 1 : 0], us ^ 8)) {
        c.unmake();
        continue;
      }
      let s;
      try {
        s = -this.quiesce(-beta, -alpha, ply + 1);
      } finally {
        c.unmake();
      }
      if (s >= beta) return s;
      if (s > alpha) alpha = s;
    }
    return alpha;
  }

  repeated() {
    // a position seen before on this line (or in the game) counts as a draw
    const c = this.c;
    const lo = c.hashLo,
      hi = c.hashHi;
    const st = c.stack;
    for (let i = st.length - 2, n = 0; i >= 0 && n < c.half; i -= 2, n += 2)
      if (st[i].lo === lo && st[i].hi === hi) return true;
    return false;
  }

  search(depth, alpha, beta, ply, allowNull = true) {
    const c = this.c;
    if (ply && (c.half >= 100 || this.repeated())) return 0;
    const inCheck = c.inCheck();
    if (inCheck) depth++; // look further when in check
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    this.tick();
    const idx = c.hashLo & TT_MASK;
    let ttm = 0;
    if (ttKey[idx] === c.hashHi) {
      ttm = ttMove[idx];
      if (ply && ttDepth[idx] >= depth) {
        let s = ttScore[idx];
        if (s > MATE - 1000) s -= ply;
        else if (s < -MATE + 1000) s += ply;
        const f = ttFlag[idx];
        if (f === 1 || (f === 2 && s >= beta) || (f === 3 && s <= alpha)) return s;
      }
    }
    // null move: if passing still beats beta, this line is too good to need a full look
    if (allowNull && !inCheck && depth >= 3 && ply) {
      let big = 0;
      for (let s = 0; s < 64; s++) {
        const p = c.b[s];
        if (p && colorOf(p) === c.turn && typeOf(p) > PAWN && typeOf(p) < KING) big++;
      }
      if (big >= 2) {
        const saved = { ep: c.ep, lo: c.hashLo, hi: c.hashHi };
        c.turn ^= 8;
        c.ep = -1;
        c.hashLo ^= 0x5bd1e995;
        c.hashHi ^= 0x1b873593;
        let s;
        try {
          s = -this.search(depth - 3, -beta, -beta + 1, ply + 1, false);
        } finally {
          c.turn ^= 8;
          c.ep = saved.ep;
          c.hashLo = saved.lo;
          c.hashHi = saved.hi;
        }
        if (s >= beta) return beta;
      }
    }
    const us = c.turn;
    const alpha0 = alpha;
    let best = -INF,
      bestMove = 0,
      legal = 0;
    for (const m of this.order(c.pseudo(), ply, ttm)) {
      c.make(m);
      if (c.attacked(c.king[us ? 1 : 0], us ^ 8)) {
        c.unmake();
        continue;
      }
      legal++;
      let s;
      try {
        // late, quiet moves get a shallower look first (late move reduction)
        const quiet = !(mFlags(m) & (CAPTURE | PROMO));
        if (legal > 4 && depth >= 3 && quiet && !inCheck && !c.inCheck()) {
          s = -this.search(depth - 2, -alpha - 1, -alpha, ply + 1);
          if (s > alpha) s = -this.search(depth - 1, -beta, -alpha, ply + 1);
        } else s = -this.search(depth - 1, -beta, -alpha, ply + 1);
      } finally {
        c.unmake();
      }
      if (s > best) {
        best = s;
        bestMove = m;
      }
      if (s > alpha) alpha = s;
      if (alpha >= beta) {
        if (!(mFlags(m) & CAPTURE)) {
          const k = (this.killers[ply] ||= [0, 0]);
          if (k[0] !== m) {
            k[1] = k[0];
            k[0] = m;
          }
          this.hist[mFrom(m) * 64 + mTo(m)] += depth * depth;
        }
        break;
      }
    }
    if (!legal) return inCheck ? -MATE + ply : 0;
    let store = best;
    if (store > MATE - 1000) store += ply;
    else if (store < -MATE + 1000) store -= ply;
    ttKey[idx] = c.hashHi;
    ttMove[idx] = bestMove;
    ttScore[idx] = store;
    ttDepth[idx] = depth;
    ttFlag[idx] = best <= alpha0 ? 3 : best >= beta ? 2 : 1;
    return best;
  }

  /** Exact score of every root move at a depth (used by the weaker levels to pick a "good enough" move). */
  rootScores(depth) {
    const c = this.c;
    const out = [];
    for (const m of c.legal()) {
      c.make(m);
      try {
        out.push({ m, s: -this.search(depth - 1, -INF, INF, 1) });
      } finally {
        c.unmake();
      }
    }
    return out.sort((a, b) => b.s - a.s);
  }

  /** Best move within a time limit and maximum depth. */
  best(ms, maxDepth) {
    this.deadline = Date.now() + ms;
    this.nodes = 0;
    this.hist.fill(0);
    this.killers = [];
    const moves = this.c.legal();
    if (moves.length === 1) return { move: moves[0], score: 0, depth: 0 };
    let bestMove = moves[0],
      bestScore = 0,
      reached = 0;
    for (let d = 1; d <= maxDepth; d++) {
      try {
        const s = this.search(d, -INF, INF, 0);
        const idx = this.c.hashLo & TT_MASK;
        if (ttKey[idx] === this.c.hashHi && moves.includes(ttMove[idx])) bestMove = ttMove[idx];
        bestScore = s;
        reached = d;
        if (Math.abs(s) > MATE - 1000) break; // found a mate
      } catch (e) {
        if (!(e instanceof Timeout)) throw e;
        // unwind anything left on the board
        break;
      }
      if (Date.now() > this.deadline - ms * 0.45) break; // the next depth would not finish
    }
    return { move: bestMove, score: bestScore, depth: reached, nodes: this.nodes };
  }
}

export const LEVELS = {
  easy: { label: 'Easy' },
  medium: { label: 'Medium' },
  hard: { label: 'Hard' },
  expert: { label: 'Expert' },
};

/**
 * Picks a move for a position. `game` is a Chess whose history is the game so far (for repetitions).
 * Returns a move number.
 */
export function think(game, level = 'medium', rnd = Math.random) {
  const c = new Chess(game.fen());
  // keep the game's earlier positions so the search sees repetitions
  c.stack = game.stack.map((u) => ({ ...u }));
  const s = new Searcher(c);
  const plies = game.history.length;
  const pick = (scored, spread, noise) => {
    const top = scored[0].s;
    const ok = scored.filter((x) => x.s >= top - spread);
    let best = ok[0],
      bestV = -INF;
    for (const x of ok) {
      const v = x.s + (rnd() - 0.5) * 2 * noise;
      if (v > bestV) {
        bestV = v;
        best = x;
      }
    }
    return best.m;
  };
  if (level === 'easy') {
    s.deadline = Date.now() + 4000;
    s.nodes = 0;
    const scored = s.rootScores(1);
    if (rnd() < 0.2) return scored[Math.floor(rnd() * scored.length)].m; // a careless move now and then
    // but never miss a mate in one or hanging a big piece for nothing
    if (scored[0].s > MATE - 1000) return scored[0].m;
    return pick(scored, 180, 120);
  }
  if (level === 'medium') {
    s.deadline = Date.now() + 6000;
    s.nodes = 0;
    try {
      return pick(s.rootScores(2), 60, 45);
    } catch {
      return s.best(400, 3).move;
    }
  }
  if (plies < 8) {
    // a little variety in the opening, so games don't repeat
    s.deadline = Date.now() + 3000;
    s.nodes = 0;
    try {
      return pick(s.rootScores(3), 25, 18);
    } catch {}
  }
  return level === 'hard' ? s.best(900, 6).move : s.best(2200, 20).move;
}
