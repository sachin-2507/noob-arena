// Settings, your name, stats and the unfinished game, saved on this device (localStorage).
const KEY = 'chess-save';

const rec = () => ({ w: 0, l: 0, d: 0 });
const fresh = () => ({
  name: '',
  settings: {
    sound: true,
    vib: true,
    theme: 'green',
    pieces: 'classic',
    targets: true,
    coords: true,
    autoQueen: false,
    flipLocal: false,
  },
  stats: { easy: rec(), medium: rec(), hard: rec(), expert: rec(), local: rec(), online: rec() },
  bot: null, // { level, color, moves } of an unfinished game against the computer
  local: null, // { moves, time, clock } of an unfinished pass-and-play game
});

// A saved game from an older version or a damaged save is dropped instead of breaking Continue.
const SQ = (v) => Number.isInteger(v) && v >= 0 && v < 64;
const okMoves = (m) =>
  Array.isArray(m) &&
  m.length <= 2000 &&
  m.every((x) => x && typeof x === 'object' && SQ(x.from) && SQ(x.to));
const okClock = (c) => c == null || (typeof c === 'object' && Number.isFinite(c.w) && Number.isFinite(c.b));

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
      const b = j.bot;
      if (
        b &&
        ['easy', 'medium', 'hard', 'expert'].includes(b.level) &&
        (b.color === 'w' || b.color === 'b') &&
        okMoves(b.moves)
      )
        d.bot = b;
      if (j.local && okMoves(j.local.moves) && okClock(j.local.clock)) {
        d.local = j.local;
        const c = d.local.clock;
        if (c)
          d.local.clock = {
            w: Math.max(0, c.w),
            b: Math.max(0, c.b),
            inc: Number.isFinite(c.inc) ? c.inc : 0,
          };
      }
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
