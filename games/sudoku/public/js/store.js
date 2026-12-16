// Settings, the game in progress and statistics, saved on this device (localStorage).
import { LEVELS } from './engine.js';

const KEY = 'sudoku-save';

const freshStat = () => ({ started: 0, won: 0, best: 0, total: 0, streak: 0, bestStreak: 0, perfect: 0 });
const fresh = () => ({
  settings: {
    theme: 'auto',
    sound: true,
    vib: true,
    limit: true,
    check: true,
    same: true,
    area: true,
    autoNotes: true,
    hideDone: true,
    timer: true,
  },
  cur: null, // the regular game in progress
  daily: null, // today's daily puzzle, if started and not finished
  stats: Object.fromEntries(LEVELS.map((l) => [l, freshStat()])),
  dailyDone: {}, // date -> time in ms
});

// A saved puzzle from an older version or a damaged save is dropped instead of breaking the board.
const cells = (a, max) =>
  Array.isArray(a) && a.length === 81 && a.every((v) => Number.isInteger(v) && v >= 0 && v <= max);
const count = (v) => Number.isFinite(v) && v >= 0;
const okGame = (g) =>
  !!g &&
  typeof g === 'object' &&
  LEVELS.includes(g.level) &&
  cells(g.puz, 9) &&
  cells(g.sol, 9) &&
  g.sol.every((v) => v > 0) &&
  cells(g.val, 9) &&
  cells(g.notes, 1023) &&
  Array.isArray(g.hinted) &&
  Array.isArray(g.hist) &&
  g.hist.every(
    (e) =>
      Array.isArray(e) &&
      e.length > 0 &&
      e.every(
        (c) =>
          c &&
          Number.isInteger(c.i) &&
          c.i >= 0 &&
          c.i < 81 &&
          Number.isInteger(c.v) &&
          Number.isInteger(c.n),
      ),
  ) &&
  count(g.mist) &&
  count(g.hints) &&
  count(g.time) &&
  (g.sel === undefined || (Number.isInteger(g.sel) && g.sel >= 0 && g.sel < 81));

function load() {
  const d = fresh();
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && typeof j === 'object') {
      if (j.settings && typeof j.settings === 'object')
        for (const k of Object.keys(d.settings))
          if (typeof j.settings[k] === typeof d.settings[k]) d.settings[k] = j.settings[k];
      if (okGame(j.cur)) d.cur = j.cur;
      if (okGame(j.daily) && typeof j.daily.date === 'string') d.daily = j.daily;
      for (const l of LEVELS)
        for (const k of Object.keys(d.stats[l])) if (count(j.stats?.[l]?.[k])) d.stats[l][k] = j.stats[l][k];
      if (j.dailyDone && typeof j.dailyDone === 'object')
        for (const [k, v] of Object.entries(j.dailyDone)) if (count(v)) d.dailyDone[k] = v;
    }
  } catch {}
  return d;
}

export const save = load();
export const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
};
export const resetStats = () => {
  save.stats = Object.fromEntries(LEVELS.map((l) => [l, freshStat()]));
  save.dailyDone = {};
  persist();
};

/** Local date as YYYY-MM-DD (the daily puzzle changes at your midnight). */
export const today = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset); // calendar days, right across daylight-saving changes
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Days in a row with a solved daily puzzle, counting back from today (or yesterday if today isn't done yet). */
export function dailyStreak() {
  let n = 0,
    k = save.dailyDone[today()] ? 0 : -1;
  while (save.dailyDone[today(k)]) {
    n++;
    k--;
  }
  return n;
}
