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

function load() {
  const d = fresh();
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && typeof j === 'object') {
      Object.assign(d.settings, j.settings);
      d.cur = j.cur || null;
      d.daily = j.daily || null;
      for (const l of LEVELS) Object.assign(d.stats[l], j.stats?.[l]);
      if (j.dailyDone && typeof j.dailyDone === 'object') d.dailyDone = j.dailyDone;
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
  const d = new Date(Date.now() + offset * 864e5);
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
