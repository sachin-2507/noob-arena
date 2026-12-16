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
