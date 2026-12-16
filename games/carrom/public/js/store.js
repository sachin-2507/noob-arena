// Settings, your name, stats and an unfinished game, saved on this device (localStorage).
const KEY = 'carrom-save';

const fresh = () => ({
  name: '',
  settings: { sound: true, vib: true, board: 'maple', striker: 'classic', guide: true },
  stats: {
    easy: { w: 0, l: 0 },
    medium: { w: 0, l: 0 },
    hard: { w: 0, l: 0 },
    online: { w: 0, l: 0 },
    local: { games: 0 },
  },
  bot: null, // { level, st } of an unfinished game against the computer
  local: null, // { st }
});

// A saved game from an older version or a damaged save is dropped instead of breaking Continue.
const okState = (st) =>
  !!st &&
  typeof st === 'object' &&
  Array.isArray(st.pieces) &&
  st.pieces.length === 20 &&
  st.pieces.every(
    (b, i) => b && b.n === i && Number.isFinite(b.x) && Number.isFinite(b.y) && typeof b.on === 'boolean',
  ) &&
  (st.turn === 0 || st.turn === 1) &&
  Number.isInteger(st.shots) &&
  st.shots >= 0;
const LEVELS = ['easy', 'medium', 'hard'];

function load() {
  const d = fresh();
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && typeof j === 'object') {
      if (typeof j.name === 'string') d.name = j.name.slice(0, 14);
      // field by field, and only values of the right type: a damaged save can't break the menus
      if (j.settings && typeof j.settings === 'object')
        for (const k of Object.keys(d.settings))
          if (typeof j.settings[k] === typeof d.settings[k]) d.settings[k] = j.settings[k];
      for (const k of Object.keys(d.stats))
        for (const n of Object.keys(d.stats[k])) {
          const v = j.stats?.[k]?.[n];
          if (Number.isInteger(v) && v >= 0) d.stats[k][n] = v;
        }
      if (j.bot && LEVELS.includes(j.bot.level) && okState(j.bot.st)) d.bot = j.bot;
      if (j.local && okState(j.local.st)) d.local = j.local;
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
