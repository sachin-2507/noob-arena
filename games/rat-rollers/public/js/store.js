// What this device remembers: settings, your rat, stars and best times. Everything read back is checked, because a
// save can come from an older version or be edited by hand.
import { RATS } from './looks.js';
import { LEVELS } from './levels.js';
import { WORLDS } from './worlds.js';

const KEY = 'rat-rollers-save';
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const num = (v, a, b, d) => (Number.isFinite(v) && v >= a && v <= b ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

export const cleanName = (s) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 12);

function read() {
  let raw = {};
  try {
    raw = obj(JSON.parse(localStorage.getItem(KEY)));
  } catch {}
  const s = obj(raw.set);
  const levels = {};
  for (const [k, v] of Object.entries(obj(raw.levels)).slice(0, 90))
    if (/^[a-z0-9-]{1,24}$/.test(k)) {
      const o = obj(v);
      levels[k] = {
        best: num(o.best, 1, 5999, 0),
        stars: Math.floor(num(o.stars, 0, 7, 0)),
        cheese: Math.floor(num(o.cheese, 0, 999, 0)),
      };
      if (Array.isArray(o.splits)) levels[k].splits = o.splits.slice(0, 20).map((x) => num(x, 0, 5999, 0));
    }
  return {
    v: 1,
    name: cleanName(raw.name),
    rat: Math.floor(num(raw.rat, 0, RATS.length - 1, 0)),
    wheel: Math.floor(num(raw.wheel, 0, 6, 0)),
    cheese: Math.floor(num(raw.cheese, 0, 1e7, 0)),
    levels,
    endless: Math.floor(num(raw.endless, 0, 1e5, 0)),
    drops: Math.floor(num(raw.drops, 0, 1e6, 0)),
    wins: Math.floor(num(raw.wins, 0, 1e6, 0)),
    seen: bool(raw.seen, false),
    world: Math.floor(num(raw.world, 0, WORLDS.length - 1, 0)),
    race: {
      level: Math.floor(num(obj(raw.race).level, -1, LEVELS.length - 1, -1)),
      bots: Math.floor(num(obj(raw.race).bots, 1, 7, 5)),
      hard: Math.floor(num(obj(raw.race).hard, 0, 2, 1)),
    },
    set: {
      gfx: ['auto', 'high', 'fast'].includes(s.gfx) ? s.gfx : 'auto',
      sound: num(s.sound, 0, 1, 0.8),
      music: num(s.music, 0, 1, 0.45),
      buzz: bool(s.buzz, true),
      real: bool(s.real, false),
      flipX: bool(s.flipX, false),
      flipY: bool(s.flipY, false),
      look: num(s.look, 0.3, 2.5, 1),
    },
  };
}

export const save = read();
export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
}
export const totalStars = () =>
  Object.values(save.levels).reduce(
    (n, l) => n + (l.stars & 1) + ((l.stars >> 1) & 1) + ((l.stars >> 2) & 1),
    0,
  );
