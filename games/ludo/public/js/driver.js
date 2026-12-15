// Runs a game: applies player actions, plays the bots' turns and passes turns that have no move,
// with pauses so animations can be seen. Used in the browser for games against bots and on the
// server for online rooms, so both feel the same.
import { roll, move, pass, forfeit, settle, legalMoves } from './rules.js';
import { botPick } from './bots.js';

const STEP_MS = 130; // matches the token hop animation in the browser

export class Driver {
  /**
   * @param {object} s game state from newGame()
   * @param {object} o
   *   update(state, action)  called after every change
   *   isBot(color)           true if a bot plays this color
   *   level                  bot level: easy | normal | hard
   *   rng()                  returns 1-6
   *   humanTimeout           ms before an idle player's turn is played for them (0 = never)
   *   onTimeout(color)       told when that happens
   *   speed                  1 = normal, 0.6 = fast
   *   shouldSettle(s)        true when the rest of the game needn't be played out (see settle())
   */
  constructor(s, o) {
    this.s = s;
    this.o = {
      level: 'normal',
      humanTimeout: 0,
      speed: 1,
      rng: () => 1 + Math.floor(Math.random() * 6),
      ...o,
    };
    this.timer = null;
  }

  start() {
    this.next(400);
  }

  stop() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  /** A player (human) rolls. Returns false if it isn't their turn. */
  roll(c) {
    const s = this.s;
    if (s.phase !== 'roll' || s.turn !== c) return false;
    const a = roll(s, this.o.rng());
    this.o.update(s, a);
    this.next(a.moves.length ? 0 : 1100);
    return true;
  }

  /** A player (human) moves token k. */
  move(c, k) {
    const s = this.s;
    if (s.phase !== 'move' || s.turn !== c) return false;
    if (!legalMoves(s).some((m) => m.k === k)) return false;
    const a = move(s, k);
    this.o.update(s, a);
    this.next(this.after(a));
    return true;
  }

  leave(c) {
    const a = forfeit(this.s, c);
    if (!a) return;
    this.o.update(this.s, a);
    this.next(300);
  }

  /** How long the move animation takes, so the next turn starts after it. */
  after(a) {
    const steps = a.from === -1 ? 1 : a.to - a.from;
    return 250 + steps * STEP_MS + (a.caps.length ? 650 : 0) + (a.home ? 300 : 0);
  }

  next(wait) {
    this.stop();
    const s = this.s;
    if (s.phase === 'over') return;
    const c = s.turn,
      sp = this.o.speed;
    if (this.o.shouldSettle?.(s)) {
      this.timer = setTimeout(() => this.act(() => settle(s), 0), wait * sp + 500);
    } else if (s.phase === 'nomove') {
      this.timer = setTimeout(() => this.act(() => pass(s), 0), Math.max(wait, 1100) * sp);
    } else if (this.o.isBot(c)) {
      this.timer = setTimeout(() => this.auto(c), (wait + (s.phase === 'roll' ? 550 : 650)) * sp);
    } else if (this.o.humanTimeout) {
      this.timer = setTimeout(() => {
        this.o.onTimeout?.(c);
        this.auto(c);
      }, wait + this.o.humanTimeout);
    }
  }

  /** Play one step for color c the way a bot would. */
  auto(c) {
    const s = this.s;
    if (s.turn !== c) return;
    if (s.phase === 'roll') {
      const a = roll(s, this.o.rng());
      this.o.update(s, a);
      this.next(a.moves.length ? 0 : 1100);
    } else if (s.phase === 'move') {
      const k = botPick(s, this.o.isBot(c) ? this.o.level : 'normal');
      const a = move(s, k);
      this.o.update(s, a);
      this.next(this.after(a));
    }
  }

  act(fn, wait) {
    const a = fn();
    this.o.update(this.s, a);
    this.next(wait);
  }
}
