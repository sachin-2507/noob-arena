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

function load() {
  const d = fresh();
  try {
    const j = JSON.parse(localStorage.getItem(KEY));
    if (j && typeof j === 'object') {
      if (typeof j.name === 'string') d.name = j.name;
      Object.assign(d.settings, j.settings);
      for (const k of Object.keys(d.stats)) Object.assign(d.stats[k], j.stats?.[k]);
      d.bot = j.bot || null;
      d.local = j.local || null;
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
