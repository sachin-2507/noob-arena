// 8-ball rules: what a finished shot means (fouls, groups, whose turn, win or loss).
// Shared by the page and the online rooms, so both agree.
//
//  - Break from behind the line. The table stays open after the break.
//  - On an open table, the first ball you pot after the break decides your group (solids 1-7 or stripes 9-15).
//  - Pot one of yours and you go again.
//  - Fouls give the other player ball in hand anywhere: potting the cue ball, hitting nothing, hitting
//    the wrong ball first, or no ball reaching a cushion after the hit when nothing is potted.
//  - Clear your group, then pot the 8 to win. Potting the 8 early, or with a foul, loses.
//  - The 8 potted on the break comes back to the foot spot.
import { rack, FOOT, R, W, H, canPlace } from './physics.js';

export const isSolid = (n) => n >= 1 && n <= 7;
export const isStripe = (n) => n >= 9 && n <= 15;
export const groupOf = (n) => (isSolid(n) ? 'solids' : isStripe(n) ? 'stripes' : null);
export const other = (g) => (g === 'solids' ? 'stripes' : 'solids');

export function newGame(rnd = Math.random, first = 0) {
  return {
    balls: rack(rnd),
    turn: first, // 0 or 1
    groups: [null, null],
    ballInHand: true,
    kitchen: true, // ball in hand only behind the head string (the break)
    breakShot: true,
    over: null, // { winner, reason }
    shots: 0,
    last: null, // summary of the last shot, for messages
  };
}

/** How many balls of a group are still on the table. */
export function left(state, group) {
  return state.balls.filter((b) => b.on && groupOf(b.n) === group).length;
}

/** Which balls the player to move may legally hit first. */
export function targets(state, who = state.turn) {
  const g = state.groups[who];
  if (!g) return state.balls.filter((b) => b.on && b.n !== 0 && b.n !== 8).map((b) => b.n);
  if (left(state, g) === 0) return [8];
  return state.balls.filter((b) => b.on && groupOf(b.n) === g).map((b) => b.n);
}

function freeSpot(balls, x, y, dx = 1) {
  for (let k = 0; k < 400; k++) {
    const px = x + dx * k * 2,
      py = y + (k % 2 ? 1 : -1) * Math.floor(k / 40) * R;
    if (canPlace(balls, px, py)) return { x: px, y: py };
  }
  return { x, y };
}

/**
 * Applies a finished shot. `result` is the simulation's final balls, `sim` has firstHit,
 * railAfterHit and potted (in order). Returns the new state (the old one is not changed).
 */
export function applyShot(state, result, sim) {
  const s = structuredCloneSafe(state);
  s.balls = result.map((b) => ({ n: b.n, x: b.x, y: b.y, on: b.on }));
  s.shots++;
  const me = s.turn,
    opp = 1 - me;
  const potted = sim.potted.slice();
  const scratch = potted.includes(0);
  const objPotted = potted.filter((n) => n !== 0);
  const eight = potted.includes(8);
  const first = sim.firstHit;
  const myGroup = state.groups[me];
  const onEight = !!myGroup && left(state, myGroup) === 0;
  const wasBreak = state.breakShot;

  let foul = null;
  if (scratch) foul = 'You potted the cue ball';
  else if (first < 0) foul = 'The cue ball hit nothing';
  else if (!wasBreak) {
    if (!myGroup) {
      if (first === 8) foul = 'You hit the 8 first';
    } else if (onEight) {
      if (first !== 8) foul = 'You had to hit the 8';
    } else if (groupOf(first) !== myGroup)
      foul = `You hit ${first === 8 ? 'the 8' : 'the other group'} first`;
    if (!foul && !objPotted.length && !sim.railAfterHit) foul = 'No ball reached a cushion';
  }

  const summary = { foul, potted: objPotted, scratch, assigned: null, who: me };
  s.breakShot = false;
  s.kitchen = false;

  // the 8
  if (eight) {
    if (wasBreak) {
      // back on the foot spot
      const b8 = s.balls[8];
      const spot = freeSpot(
        s.balls.filter((b) => b.n !== 8),
        FOOT.x,
        FOOT.y,
      );
      Object.assign(b8, spot, { on: true });
      summary.respot = true;
    } else if (onEight && !foul) {
      s.over = { winner: me, reason: 'potted the 8' };
    } else {
      s.over = {
        winner: opp,
        reason: foul ? 'potted the 8 with a foul' : 'potted the 8 too early',
      };
    }
  }

  // groups: decided by the first ball potted on an open table (not on the break, not with a foul)
  if (!s.over && !myGroup && !wasBreak && !foul) {
    const firstObj = objPotted.find((n) => n !== 8);
    if (firstObj) {
      s.groups[me] = groupOf(firstObj);
      s.groups[opp] = other(groupOf(firstObj));
      summary.assigned = s.groups[me];
    }
  }

  if (s.over) {
    s.ballInHand = false;
    s.last = summary;
    return s;
  }

  // the cue ball comes back after a scratch (the next player places it anyway)
  if (scratch) {
    const c = s.balls[0];
    Object.assign(
      c,
      freeSpot(
        s.balls.filter((b) => b.n !== 0),
        W * 0.25,
        H / 2,
      ),
      { on: true },
    );
  }

  const g = s.groups[me];
  const mineDown = objPotted.some((n) => n !== 8 && (g ? groupOf(n) === g : true));
  if (foul) {
    s.turn = opp;
    s.ballInHand = true;
  } else if (mineDown) {
    s.ballInHand = false; // shoot again
  } else {
    s.turn = opp;
    s.ballInHand = false;
  }
  summary.again = !foul && mineDown;
  s.last = summary;
  return s;
}

/** The player ran out of time: the turn passes with ball in hand. */
export function timeFoul(state) {
  const s = structuredCloneSafe(state);
  s.last = { foul: 'Time ran out', potted: [], who: s.turn };
  s.turn = 1 - s.turn;
  s.ballInHand = true;
  s.kitchen = s.breakShot;
  return s;
}

function structuredCloneSafe(o) {
  return JSON.parse(JSON.stringify(o));
}
