// What this device remembers. Everything read back is checked: a save can be old, or edited by hand.
import { MODES, WHO } from './rules.js';
import { MAPS } from './maps.js';

const KEY = 'rocket-rustlers-save';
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
  return {
    name: cleanName(r.name),
    who: int(r.who, 0, WHO.length - 1, 0),
    seen: bool(r.seen, false),
    game: {
      mode: MODES.some((m) => m.id === g.mode) ? g.mode : 'shootout',
      map: int(g.map, -1, MAPS.length - 1, 0),
      bots: int(g.bots, 1, 7, 5),
      skill: int(g.skill, 0, 2, 1),
    },
    stats: {
      games: int(t.games, 0, 1e6, 0), wins: int(t.wins, 0, 1e6, 0), kills: int(t.kills, 0, 1e7, 0),
      deaths: int(t.deaths, 0, 1e7, 0), wave: int(t.wave, 0, 999, 0), streak: int(t.streak, 0, 999, 0),
    }, // prettier-ignore
    set: {
      gfx: ['auto', 'high', 'fast'].includes(s.gfx) ? s.gfx : 'auto',
      sound: num(s.sound, 0, 1, 0.8), music: num(s.music, 0, 1, 0.4), shake: num(s.shake, 0, 1, 0.8),
      buzz: bool(s.buzz, true), assist: bool(s.assist, true), size: num(s.size, 0.8, 1.35, 1),
    }, // prettier-ignore
  };
}
export const save = read();
export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
}
