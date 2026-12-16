// Carrom rules (the classic game, simplified a little for quick play):
// - Seat 0 plays the white coins from the bottom baseline, seat 1 the black coins from the top.
// - Pot one of your coins (or the queen) and you shoot again.
// - The queen can be potted once you have potted at least one coin. She must then be "covered":
//   pot one of your own coins in the same shot or your next one, or she goes back to the centre.
// - Potting the striker is a foul: you lose your turn and one of your potted coins goes back.
// - Coins of the other colour that you pot stay down (they count for the other player).
// - Potting your last coin while the queen is still on the board is a foul: it comes back.
// - The first player to pot all nine coins, with the queen covered by someone, wins the board.
import { setup, isWhite, isBlack, QUEEN, CENTER, freeSpot } from './physics.js';

export const colorOf = (n) => (isWhite(n) ? 0 : isBlack(n) ? 1 : -1); // seat that owns a coin

export function newGame(rnd = Math.random, first = 0) {
  return {
    pieces: setup(rnd),
    turn: first,
    queen: null, // null on the board, { by: seat, covered: bool } once potted
    pending: false, // the shooter potted the queen and must cover now
    over: null, // { winner, reason }
    shots: 0,
    last: null,
  };
}

/** How many coins of a seat are still on the board. */
export function onBoard(state, seat) {
  return state.pieces.filter((c) => c.on && colorOf(c.n) === seat).length;
}
/** Coins of a seat already potted. */
export const potted = (state, seat) => 9 - onBoard(state, seat);

/** Pieces a seat should aim at. */
export function targets(state, seat = state.turn) {
  const mine = state.pieces.filter((c) => c.on && colorOf(c.n) === seat).map((c) => c.n);
  const q = state.pieces[QUEEN];
  if (q.on && potted(state, seat) > 0) mine.push(QUEEN);
  return mine;
}

/** Puts a coin back near the centre. */
function returnCoin(s, n) {
  const c = s.pieces[n];
  const others = s.pieces.filter((x) => x.n !== n && x.n !== 0);
  Object.assign(c, freeSpot(others, CENTER.x, CENTER.y), { on: true });
}

/**
 * Applies a finished shot. state: before the shot (with the striker where it was placed);
 * result: the pieces after it (sim.result()); sim: { potted, firstHit }.
 * Returns the new state; it does not change the old one.
 */
export function applyShot(state, result, sim) {
  const s = JSON.parse(JSON.stringify(state));
  s.pieces = result.map((c) => ({ ...c }));
  s.shots++;
  const me = s.turn,
    opp = 1 - me;
  const down = sim.potted.filter((n) => n !== 0);
  const strikerDown = sim.potted.includes(0);
  const mineDown = down.filter((n) => colorOf(n) === me);
  const theirsDown = down.filter((n) => colorOf(n) === opp);
  const queenDown = down.includes(QUEEN);
  const summary = { who: me, potted: down, foul: null, queen: null, again: false };
  let again = false;

  // the queen can't be taken before your first coin
  if (queenDown && potted(state, me) === 0 && !mineDown.length) {
    returnCoin(s, QUEEN);
    summary.queen = 'early';
  } else if (queenDown) {
    s.queen = { by: me, covered: false };
    if (mineDown.length && !strikerDown) {
      s.queen.covered = true;
      summary.queen = 'covered';
    } else {
      s.pending = true;
      summary.queen = 'potted';
    }
  }

  // covering the queen from last turn
  if (state.pending && !queenDown) {
    if (mineDown.length && !strikerDown) {
      s.queen.covered = true;
      summary.queen = 'covered';
    } else {
      s.queen = null;
      returnCoin(s, QUEEN);
      summary.queen = 'lost';
    }
    s.pending = false;
  } else if (!s.queen || s.queen.covered) s.pending = false;

  if (strikerDown) {
    summary.foul = 'Your striker went in';
    // the penalty: one of your potted coins comes back (one you potted this shot first)
    const back = mineDown[0] ?? s.pieces.find((c) => !c.on && colorOf(c.n) === me)?.n;
    if (back !== undefined) {
      returnCoin(s, back);
      summary.penalty = back;
    }
    if (s.pending) {
      // a queen potted on this shot can't be covered after a foul
      s.queen = null;
      s.pending = false;
      returnCoin(s, QUEEN);
      summary.queen = 'lost';
    }
  } else if (mineDown.length || (queenDown && summary.queen !== 'early')) again = true;

  // your last coin can't go down before the queen is covered
  const queenOpen = !s.queen || !s.queen.covered;
  if (onBoard(s, me) === 0 && queenOpen) {
    const last = mineDown[mineDown.length - 1] ?? s.pieces.find((c) => !c.on && colorOf(c.n) === me)?.n;
    returnCoin(s, last);
    if (!summary.foul) summary.foul = 'You potted your last coin before the queen was covered';
    again = false;
  }
  // and the other player's last coin, if you knocked it in with the queen still open
  if (onBoard(s, opp) === 0 && queenOpen && theirsDown.length)
    returnCoin(s, theirsDown[theirsDown.length - 1]);

  // the striker comes off the board after every shot
  s.pieces[0].on = false;

  // the board is won when a player has potted all nine and the queen is covered
  const queenDone = s.queen && s.queen.covered;
  if (queenDone && onBoard(s, me) === 0) s.over = { winner: me, reason: 'cleared the board' };
  else if (queenDone && onBoard(s, opp) === 0) s.over = { winner: opp, reason: 'cleared the board' };
  if (s.over) {
    // points: the other player's coins left, plus 3 for the queen if the winner covered her
    const loser = 1 - s.over.winner;
    s.over.points = onBoard(s, loser) + (s.queen.by === s.over.winner ? 3 : 0);
  }

  if (!again || s.over) s.turn = s.over ? s.turn : opp;
  summary.again = again && !s.over;
  s.last = summary;
  return s;
}

/** The player ran out of time: the turn passes (a queen waiting for cover goes back). */
export function timeFoul(state) {
  const s = JSON.parse(JSON.stringify(state));
  s.last = { who: s.turn, potted: [], foul: 'Time ran out', queen: null };
  if (s.pending) {
    s.queen = null;
    s.pending = false;
    returnCoin(s, QUEEN);
    s.last.queen = 'lost';
  }
  s.pieces[0].on = false;
  s.turn = 1 - s.turn;
  s.shots++;
  return s;
}
