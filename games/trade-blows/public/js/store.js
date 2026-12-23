// What this device remembers. Everything read back is checked: a save can be old, or edited by hand.
import { MODES, FIGHTERS } from './rules.js';
import { STAGES } from './stages.js';

const KEY = 'trade-blows-save';
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const num = (v, a, b, d) => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : d);
const int = (v, a, b, d) => Math.floor(num(v, a, b, d));
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
export const cleanName = (s) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 12);
function read() {
  let r = {};
  try {
    r = obj(JSON.parse(localStorage.getItem(KEY)));
  } catch {}
  const s = obj(r.set);
  const t = obj(r.stats);
  const g = obj(r.game);
  const l = obj(r.ladder);
  return {
    name: cleanName(r.name),
    who: int(r.who, 0, FIGHTERS.length - 1, 0),
    alt: int(r.alt, 0, 3, 0),
    seen: bool(r.seen, false),
    game: {
      mode: [...MODES.map((m) => m.id), 'yard'].includes(g.mode) ? g.mode : 'bout',
      stage: int(g.stage, -1, STAGES.length - 1, 0),
      foes: int(g.foes, 1, 3, 2),
      skill: int(g.skill, 0, 2, 1),
    },
    // the ladder: where you stand on it now, the furthest you got, and who has been all the way up
    ladder: { at: int(l.at, 0, 6, 0), seed: int(l.seed, 1, 1e9, 1), best: int(l.best, 0, 7, 0), done: (Array.isArray(l.done) ? l.done : []).filter((x) => Number.isInteger(x) && x >= 0 && x < FIGHTERS.length) }, // prettier-ignore
    stats: {
      games: int(t.games, 0, 1e6, 0), wins: int(t.wins, 0, 1e6, 0), kos: int(t.kos, 0, 1e7, 0), falls: int(t.falls, 0, 1e7, 0), combo: int(t.combo, 0, 999, 0),
    }, // prettier-ignore
    set: {
      gfx: ['auto', 'high', 'fast'].includes(s.gfx) ? s.gfx : 'auto',
      sound: num(s.sound, 0, 1, 0.8), music: num(s.music, 0, 1, 0.4), shake: num(s.shake, 0, 1, 0.8),
      buzz: bool(s.buzz, true), size: num(s.size, 0.8, 1.35, 1),
    }, // prettier-ignore
  };
}
export const save = read();
export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
}
