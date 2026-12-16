import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess, START, mFrom, mTo, mPromo } from '../public/js/chess.js';
import { think } from '../public/js/ai.js';

const PERFT = [
  [START, [20, 400, 8902]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486]],
];

test('move generation matches known perft counts (castling, en passant, promotion, pins)', () => {
  for (const [fen, counts] of PERFT) {
    const c = new Chess(fen);
    counts.forEach((n, i) => assert.equal(c.perft(i + 1), n, `${fen} depth ${i + 1}`));
    assert.equal(c.fen(), fen, 'make/unmake leaves the board as it was');
  }
});

test('notation, checkmate and FEN', () => {
  const c = new Chess();
  for (const s of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6']) assert.ok(c.move(s), s);
  const mate = c.move('Qxf7#');
  assert.equal(mate.san, 'Qxf7#');
  assert.deepEqual(c.status(), { over: true, winner: 'w', reason: 'checkmate' });
  assert.equal(c.move({ from: 'e8', to: 'f7' }), null, 'no moves after mate');
});

test('draws: stalemate, insufficient material, repetition, 50 moves', () => {
  assert.equal(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status().reason, 'stalemate');
  assert.equal(new Chess('8/8/4k3/8/8/2B5/4K3/8 w - - 0 1').status().reason, 'insufficient material');
  assert.equal(new Chess('8/8/4k3/8/8/2N5/4K3/7r w - - 0 1').status().over, false);
  assert.equal(new Chess('8/8/4k3/8/8/8/4K3/R7 w - - 100 80').status().reason, '50-move rule');
  const c = new Chess();
  for (let i = 0; i < 2; i++) for (const s of ['Nf3', 'Nf6', 'Ng1', 'Ng8']) c.move(s);
  assert.equal(c.status().reason, 'threefold repetition');
});

test('disambiguation and undo', () => {
  const c = new Chess('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
  const m = c.moves().find((x) => x.san === 'Rad1');
  assert.ok(m, 'rooks on a1 and h1 both reach d1');
  c.move({ from: m.from, to: m.to });
  c.undo();
  assert.equal(c.fen(), '4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
});

test('who can still mate when the other side runs out of time', () => {
  const c = new Chess('8/8/4k3/8/8/2N5/4K3/8 w - - 0 1');
  assert.equal(c.canMate(0), false, 'a lone knight cannot mate a bare king');
  assert.equal(new Chess('8/8/4k3/8/8/2R5/4K3/8 w - - 0 1').canMate(0), true);
});

test('the computer finds mate in one and takes a free queen', () => {
  const c = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  for (const level of ['easy', 'medium', 'hard']) {
    const m = think(c, level, () => 0.5);
    assert.equal(new Chess(c.fen()).move({ from: mFrom(m), to: mTo(m), promo: mPromo(m) }).san, 'Rd8#');
  }
  const q = new Chess('rnb1kbnr/pppp1ppp/8/4p1q1/4P3/3P4/PPP2PPP/RNBQKBNR w KQkq - 1 3');
  const m = think(q, 'hard');
  assert.equal(new Chess(q.fen()).move({ from: mFrom(m), to: mTo(m) }).san, 'Bxg5');
});
