// Runs the computer player off the main thread, so the board stays smooth while it thinks.
import { Chess, mFrom, mTo, mPromo } from './chess.js';
import { think } from './ai.js';

onmessage = (e) => {
  const { id, start, moves, level } = e.data;
  try {
    const g = new Chess(start);
    for (const mv of moves) g.move(mv);
    const t = Date.now();
    const m = think(g, level);
    postMessage({ id, move: { from: mFrom(m), to: mTo(m), promo: mPromo(m) }, ms: Date.now() - t });
  } catch (err) {
    postMessage({ id, error: String(err && err.message) });
  }
};
