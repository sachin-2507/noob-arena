// Chess rules: board, legal moves, check, mate, draws, notation (SAN) and FEN.
// Shared by the page, the computer player (in a Web Worker) and the online rooms (in the Worker),
// so every one of them agrees on what is legal. No DOM.
//
// Squares are 0..63, row by row from the top as White sees it: 0 = a8, 7 = h8, 56 = a1, 63 = h1.
// Pieces are numbers: type (1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king) plus 8 for Black.

export const PAWN = 1,
  KNIGHT = 2,
  BISHOP = 3,
  ROOK = 4,
  QUEEN = 5,
  KING = 6;
export const WHITE = 0,
  BLACK = 8;
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const LETTER = { p: PAWN, n: KNIGHT, b: BISHOP, r: ROOK, q: QUEEN, k: KING };
const CHAR = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
export const typeOf = (p) => p & 7;
export const colorOf = (p) => p & 8;
export const fileOf = (s) => s & 7;
export const rankOf = (s) => 8 - (s >> 3); // 1..8
export const sqName = (s) => 'abcdefgh'[s & 7] + (8 - (s >> 3));
export const sqIndex = (n) => (8 - +n[1]) * 8 + 'abcdefgh'.indexOf(n[0]);

// Move flags
export const CAPTURE = 1,
  EP = 2,
  CASTLE = 4,
  DOUBLE = 8,
  PROMO = 16;

// Move = from | to << 6 | promo << 12 | flags << 15 (a plain number, fast for the search)
export const mFrom = (m) => m & 63;
export const mTo = (m) => (m >> 6) & 63;
export const mPromo = (m) => (m >> 12) & 7;
export const mFlags = (m) => m >> 15;
const mk = (from, to, promo, flags) => from | (to << 6) | (promo << 12) | (flags << 15);

// Precomputed targets for knights and kings, and rays for sliding pieces.
const KN = [],
  KG = [],
  RAYS = []; // RAYS[sq][dir] = squares in that direction; dirs 0-3 straight, 4-7 diagonal
const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
for (let s = 0; s < 64; s++) {
  const r = s >> 3,
    f = s & 7;
  const on = (rr, ff) => rr >= 0 && rr < 8 && ff >= 0 && ff < 8;
  KN[s] = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ]
    .filter(([dr, df]) => on(r + dr, f + df))
    .map(([dr, df]) => (r + dr) * 8 + f + df);
  KG[s] = DIRS.filter(([dr, df]) => on(r + dr, f + df)).map(([dr, df]) => (r + dr) * 8 + f + df);
  RAYS[s] = DIRS.map(([dr, df]) => {
    const out = [];
    for (let k = 1; on(r + dr * k, f + df * k); k++) out.push((r + dr * k) * 8 + f + df * k);
    return out;
  });
}
// Castling rights: 1 White short, 2 White long, 4 Black short, 8 Black long. Moving from or to
// one of these squares removes the rights listed.
const CASTLE_MASK = new Array(64).fill(15);
CASTLE_MASK[60] = 15 & ~3; // e1
CASTLE_MASK[63] = 15 & ~1; // h1
CASTLE_MASK[56] = 15 & ~2; // a1
CASTLE_MASK[4] = 15 & ~12; // e8
CASTLE_MASK[7] = 15 & ~4; // h8
CASTLE_MASK[0] = 15 & ~8; // a8

// Zobrist keys (two 32-bit halves) for repetition checks and the search's position table.
const Z = (() => {
  let a = 0x9e3779b9;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) | 0;
  };
  const piece = [...Array(16 * 64 * 2)].map(rnd);
  return { piece, side: [rnd(), rnd()], castle: [...Array(32)].map(rnd), ep: [...Array(16)].map(rnd) };
})();
const zp = (p, s, h) => Z.piece[((p * 64 + s) << 1) | h];

export class Chess {
  constructor(fen = START) {
    this.load(fen);
  }

  load(fen) {
    const [place, side = 'w', cast = '-', ep = '-', half = '0', full = '1'] = String(fen).trim().split(/\s+/);
    const b = new Array(64).fill(0);
    let s = 0;
    for (const ch of place) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) s += +ch;
      else {
        const t = LETTER[ch.toLowerCase()];
        if (!t || s > 63) throw new Error('Bad FEN');
        b[s++] = t | (ch === ch.toLowerCase() ? BLACK : WHITE);
      }
    }
    if (s !== 64) throw new Error('Bad FEN');
    this.b = b;
    this.turn = side === 'b' ? BLACK : WHITE;
    this.castle =
      (cast.includes('K') ? 1 : 0) |
      (cast.includes('Q') ? 2 : 0) |
      (cast.includes('k') ? 4 : 0) |
      (cast.includes('q') ? 8 : 0);
    this.ep = ep === '-' ? -1 : sqIndex(ep);
    this.half = +half || 0;
    this.full = +full || 1;
    this.king = [b.indexOf(KING | WHITE), b.indexOf(KING | BLACK)];
    if (this.king[0] < 0 || this.king[1] < 0) throw new Error('Bad FEN: missing king');
    this.stack = []; // undo records for make/unmake
    this.hashLo = 0;
    this.hashHi = 0;
    this.rehash();
    this.keys = [this.key()]; // position keys since the start, for threefold repetition
    this.history = []; // moves made through move(): { san, from, to, ... }
  }

  rehash() {
    let lo = 0,
      hi = 0;
    for (let s = 0; s < 64; s++)
      if (this.b[s]) {
        lo ^= zp(this.b[s], s, 0);
        hi ^= zp(this.b[s], s, 1);
      }
    if (this.turn) {
      lo ^= Z.side[0];
      hi ^= Z.side[1];
    }
    lo ^= Z.castle[this.castle * 2];
    hi ^= Z.castle[this.castle * 2 + 1];
    if (this.ep >= 0) {
      lo ^= Z.ep[(this.ep & 7) * 2];
      hi ^= Z.ep[(this.ep & 7) * 2 + 1];
    }
    this.hashLo = lo;
    this.hashHi = hi;
  }
  key() {
    return this.hashLo + ':' + this.hashHi;
  }

  fen() {
    let out = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.b[r * 8 + f];
        if (!p) {
          empty++;
          continue;
        }
        if (empty) out += empty;
        empty = 0;
        const c = CHAR[typeOf(p)];
        out += colorOf(p) ? c : c.toUpperCase();
      }
      if (empty) out += empty;
      if (r < 7) out += '/';
    }
    const c = this.castle;
    const cs = (c & 1 ? 'K' : '') + (c & 2 ? 'Q' : '') + (c & 4 ? 'k' : '') + (c & 8 ? 'q' : '') || '-';
    return `${out} ${this.turn ? 'b' : 'w'} ${cs} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
  }

  get(s) {
    return this.b[s];
  }
  get side() {
    return this.turn ? 'b' : 'w';
  }

  /** Is square s attacked by any piece of color `by`? */
  attacked(s, by) {
    const b = this.b;
    // pawns: a White pawn attacks up the board (towards lower indexes)
    const r = s >> 3,
      f = s & 7;
    if (by === WHITE) {
      if (r < 7) {
        if (f > 0 && b[s + 7] === (PAWN | WHITE)) return true;
        if (f < 7 && b[s + 9] === (PAWN | WHITE)) return true;
      }
    } else if (r > 0) {
      if (f > 0 && b[s - 9] === (PAWN | BLACK)) return true;
      if (f < 7 && b[s - 7] === (PAWN | BLACK)) return true;
    }
    for (const t of KN[s]) if (b[t] === (KNIGHT | by)) return true;
    for (const t of KG[s]) if (b[t] === (KING | by)) return true;
    const rays = RAYS[s];
    for (let d = 0; d < 8; d++) {
      const ray = rays[d];
      for (let k = 0; k < ray.length; k++) {
        const p = b[ray[k]];
        if (!p) continue;
        if (colorOf(p) === by) {
          const t = typeOf(p);
          if (t === QUEEN || (d < 4 ? t === ROOK : t === BISHOP)) return true;
        }
        break;
      }
    }
    return false;
  }

  inCheck(color = this.turn) {
    return this.attacked(this.king[color ? 1 : 0], color ^ 8);
  }

  /** Pseudo-legal moves (may leave the king in check). capturesOnly is for the search. */
  pseudo(capturesOnly = false) {
    const out = [];
    const b = this.b,
      us = this.turn,
      them = us ^ 8;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p || colorOf(p) !== us) continue;
      const t = typeOf(p);
      if (t === PAWN) {
        const dir = us === WHITE ? -8 : 8;
        const startRank = us === WHITE ? 6 : 1;
        const lastRank = us === WHITE ? 0 : 7;
        const one = s + dir;
        const f = s & 7;
        const addPawn = (to, flags) => {
          if (to >> 3 === lastRank)
            for (const pr of [QUEEN, KNIGHT, ROOK, BISHOP]) out.push(mk(s, to, pr, flags | PROMO));
          else out.push(mk(s, to, 0, flags));
        };
        if (!b[one] && (!capturesOnly || one >> 3 === lastRank)) {
          addPawn(one, 0);
          if (!capturesOnly && s >> 3 === startRank && !b[one + dir]) out.push(mk(s, one + dir, 0, DOUBLE));
        }
        for (const df of [-1, 1]) {
          if ((df < 0 && f === 0) || (df > 0 && f === 7)) continue;
          const to = one + df;
          if (b[to] && colorOf(b[to]) === them) addPawn(to, CAPTURE);
          else if (to === this.ep) out.push(mk(s, to, 0, CAPTURE | EP));
        }
        continue;
      }
      if (t === KNIGHT || t === KING) {
        for (const to of t === KNIGHT ? KN[s] : KG[s]) {
          const q = b[to];
          if (!q) {
            if (!capturesOnly) out.push(mk(s, to, 0, 0));
          } else if (colorOf(q) === them) out.push(mk(s, to, 0, CAPTURE));
        }
        if (t === KING && !capturesOnly) this.castles(s, out);
        continue;
      }
      const d0 = t === BISHOP ? 4 : 0,
        d1 = t === ROOK ? 4 : 8;
      for (let d = d0; d < d1; d++) {
        const ray = RAYS[s][d];
        for (let k = 0; k < ray.length; k++) {
          const to = ray[k],
            q = b[to];
          if (!q) {
            if (!capturesOnly) out.push(mk(s, to, 0, 0));
            continue;
          }
          if (colorOf(q) === them) out.push(mk(s, to, 0, CAPTURE));
          break;
        }
      }
    }
    return out;
  }

  castles(s, out) {
    const b = this.b,
      us = this.turn,
      them = us ^ 8;
    const home = us === WHITE ? 60 : 4;
    if (s !== home) return;
    const short = us === WHITE ? 1 : 4,
      long = us === WHITE ? 2 : 8;
    if (!(this.castle & (short | long)) || this.attacked(s, them)) return;
    if (this.castle & short && !b[s + 1] && !b[s + 2] && b[s + 3] === (ROOK | us))
      if (!this.attacked(s + 1, them) && !this.attacked(s + 2, them)) out.push(mk(s, s + 2, 0, CASTLE));
    if (this.castle & long && !b[s - 1] && !b[s - 2] && !b[s - 3] && b[s - 4] === (ROOK | us))
      if (!this.attacked(s - 1, them) && !this.attacked(s - 2, them)) out.push(mk(s, s - 2, 0, CASTLE));
  }

  /** Plays a move on the board (no legality check). Use unmake() to take it back. */
  make(m) {
    const b = this.b;
    const from = mFrom(m),
      to = mTo(m),
      fl = mFlags(m),
      us = this.turn;
    const p = b[from];
    let cap = b[to],
      capSq = to;
    if (fl & EP) {
      capSq = us === WHITE ? to + 8 : to - 8;
      cap = b[capSq];
    }
    this.stack.push({
      m,
      cap,
      castle: this.castle,
      ep: this.ep,
      half: this.half,
      lo: this.hashLo,
      hi: this.hashHi,
    });
    let lo = this.hashLo,
      hi = this.hashHi;
    // take off castling and en passant from the hash, put back the new ones at the end
    lo ^= Z.castle[this.castle * 2];
    hi ^= Z.castle[this.castle * 2 + 1];
    if (this.ep >= 0) {
      lo ^= Z.ep[(this.ep & 7) * 2];
      hi ^= Z.ep[(this.ep & 7) * 2 + 1];
    }
    if (cap) {
      b[capSq] = 0;
      lo ^= zp(cap, capSq, 0);
      hi ^= zp(cap, capSq, 1);
    }
    b[from] = 0;
    lo ^= zp(p, from, 0);
    hi ^= zp(p, from, 1);
    const placed = fl & PROMO ? mPromo(m) | us : p;
    b[to] = placed;
    lo ^= zp(placed, to, 0);
    hi ^= zp(placed, to, 1);
    if (fl & CASTLE) {
      const [rf, rt] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
      const rook = b[rf];
      b[rf] = 0;
      b[rt] = rook;
      lo ^= zp(rook, rf, 0) ^ zp(rook, rt, 0);
      hi ^= zp(rook, rf, 1) ^ zp(rook, rt, 1);
    }
    if (typeOf(p) === KING) this.king[us ? 1 : 0] = to;
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    this.ep = fl & DOUBLE ? (from + to) >> 1 : -1;
    this.half = cap || typeOf(p) === PAWN ? 0 : this.half + 1;
    if (us === BLACK) this.full++;
    this.turn = us ^ 8;
    lo ^= Z.side[0] ^ Z.castle[this.castle * 2];
    hi ^= Z.side[1] ^ Z.castle[this.castle * 2 + 1];
    if (this.ep >= 0) {
      lo ^= Z.ep[(this.ep & 7) * 2];
      hi ^= Z.ep[(this.ep & 7) * 2 + 1];
    }
    this.hashLo = lo;
    this.hashHi = hi;
  }

  unmake() {
    const u = this.stack.pop();
    if (!u) return;
    const b = this.b,
      m = u.m;
    const from = mFrom(m),
      to = mTo(m),
      fl = mFlags(m);
    this.turn ^= 8;
    const us = this.turn;
    if (us === BLACK) this.full--;
    const moved = fl & PROMO ? PAWN | us : b[to];
    b[from] = moved;
    b[to] = 0;
    if (fl & EP) b[us === WHITE ? to + 8 : to - 8] = u.cap;
    else b[to] = u.cap;
    if (fl & CASTLE) {
      const [rf, rt] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
      b[rf] = b[rt];
      b[rt] = 0;
    }
    if (typeOf(moved) === KING) this.king[us ? 1 : 0] = from;
    this.castle = u.castle;
    this.ep = u.ep;
    this.half = u.half;
    this.hashLo = u.lo;
    this.hashHi = u.hi;
  }

  /** Legal moves as numbers. */
  legal() {
    const out = [];
    const us = this.turn;
    for (const m of this.pseudo()) {
      this.make(m);
      if (!this.attacked(this.king[us ? 1 : 0], us ^ 8)) out.push(m);
      this.unmake();
    }
    return out;
  }

  /** Legal moves as objects: { from, to, promo, flags, san }. Optionally only from one square. */
  moves(from = -1) {
    const all = this.legal();
    return all
      .filter((m) => from < 0 || mFrom(m) === from)
      .map((m) => ({
        m,
        from: mFrom(m),
        to: mTo(m),
        promo: mPromo(m),
        flags: mFlags(m),
        san: this.san(m, all),
      }));
  }

  /** Standard algebraic notation for a legal move (all = the legal moves, for disambiguation). */
  san(m, all = this.legal()) {
    const from = mFrom(m),
      to = mTo(m),
      fl = mFlags(m),
      p = this.b[from],
      t = typeOf(p);
    let s;
    if (fl & CASTLE) s = to > from ? 'O-O' : 'O-O-O';
    else if (t === PAWN) {
      s = fl & CAPTURE ? 'abcdefgh'[from & 7] + 'x' + sqName(to) : sqName(to);
      if (fl & PROMO) s += '=' + CHAR[mPromo(m)].toUpperCase();
    } else {
      s = CHAR[t].toUpperCase();
      const rivals = all.filter((o) => o !== m && mTo(o) === to && this.b[mFrom(o)] === p);
      if (rivals.length) {
        const sameFile = rivals.some((o) => (mFrom(o) & 7) === (from & 7));
        const sameRank = rivals.some((o) => mFrom(o) >> 3 === from >> 3);
        if (!sameFile) s += 'abcdefgh'[from & 7];
        else if (!sameRank) s += 8 - (from >> 3);
        else s += sqName(from);
      }
      s += (fl & CAPTURE ? 'x' : '') + sqName(to);
    }
    this.make(m);
    if (this.inCheck()) s += this.legal().length ? '+' : '#';
    this.unmake();
    return s;
  }

  /**
   * Plays a legal move given as { from, to, promo } (squares as numbers or names like 'e2', promo as
   * 'q','r','b','n' or a type number). Returns the move record, or null if it isn't legal.
   */
  move(mv) {
    if (typeof mv === 'string') return this.moveSan(mv);
    const from = typeof mv.from === 'string' ? sqIndex(mv.from) : mv.from;
    const to = typeof mv.to === 'string' ? sqIndex(mv.to) : mv.to;
    let promo = mv.promo || 0;
    if (typeof promo === 'string') promo = LETTER[promo.toLowerCase()] || 0;
    const all = this.legal();
    const m = all.find(
      (x) => mFrom(x) === from && mTo(x) === to && (!(mFlags(x) & PROMO) || mPromo(x) === (promo || QUEEN)),
    );
    if (m === undefined) return null;
    return this.play(m, all);
  }

  moveSan(san) {
    const clean = (s) => s.replace(/[+#?!]/g, '');
    const all = this.legal();
    const m = all.find((x) => clean(this.san(x, all)) === clean(san));
    return m === undefined ? null : this.play(m, all);
  }

  play(m, all = this.legal()) {
    const rec = {
      m,
      from: mFrom(m),
      to: mTo(m),
      promo: mPromo(m),
      flags: mFlags(m),
      piece: this.b[mFrom(m)],
      captured: mFlags(m) & EP ? PAWN | (this.turn ^ 8) : this.b[mTo(m)],
      san: this.san(m, all),
      color: this.side,
    };
    this.make(m);
    this.keys.push(this.key());
    this.history.push(rec);
    return rec;
  }

  /** Takes back the last move made with move()/play(). */
  undo() {
    if (!this.history.length) return null;
    this.unmake();
    this.keys.pop();
    return this.history.pop();
  }

  insufficient() {
    const minor = [];
    for (let s = 0; s < 64; s++) {
      const p = this.b[s],
        t = typeOf(p);
      if (!p || t === KING) continue;
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      minor.push({ t, sq: s, c: colorOf(p) });
    }
    if (minor.length <= 1) return true; // K v K, K+minor v K
    // only bishops, all on squares of one colour
    if (minor.every((x) => x.t === BISHOP)) {
      const shade = (s) => ((s >> 3) + (s & 7)) & 1;
      return minor.every((x) => shade(x.sq) === shade(minor[0].sq));
    }
    return false;
  }

  /** Could this colour still possibly checkmate (used when the other side runs out of time)? */
  canMate(color) {
    let knights = 0,
      bishops = 0;
    for (let s = 0; s < 64; s++) {
      const p = this.b[s];
      if (!p || colorOf(p) !== color) continue;
      const t = typeOf(p);
      if (t === PAWN || t === ROOK || t === QUEEN) return true;
      if (t === KNIGHT) knights++;
      if (t === BISHOP) bishops++;
    }
    return (
      knights + bishops >= 2 ||
      (knights + bishops === 1 && this.b.some((p) => p && colorOf(p) !== color && typeOf(p) !== KING))
    );
  }

  repetitions() {
    const k = this.key();
    let n = 0;
    for (const x of this.keys) if (x === k) n++;
    return n;
  }

  /** { over, winner: 'w' | 'b' | null, reason } for the current position. */
  status() {
    const moves = this.legal().length;
    if (!moves)
      return this.inCheck()
        ? { over: true, winner: this.turn ? 'w' : 'b', reason: 'checkmate' }
        : { over: true, winner: null, reason: 'stalemate' };
    if (this.insufficient()) return { over: true, winner: null, reason: 'insufficient material' };
    if (this.half >= 100) return { over: true, winner: null, reason: '50-move rule' };
    if (this.repetitions() >= 3) return { over: true, winner: null, reason: 'threefold repetition' };
    return { over: false, winner: null, reason: '' };
  }

  /** Counts leaf positions to a depth: the standard way to test move generation. */
  perft(depth) {
    if (depth === 0) return 1;
    let n = 0;
    const moves = this.legal();
    if (depth === 1) return moves.length;
    for (const m of moves) {
      this.make(m);
      n += this.perft(depth - 1);
      this.unmake();
    }
    return n;
  }
}
