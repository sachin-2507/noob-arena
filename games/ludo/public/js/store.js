// Coins, owned items and settings, saved on this device (localStorage).
import { SHOP } from './skins.js';

const KEY = 'ludo-save';
// local calendar dates (not UTC), so the daily bonus resets at the player's own midnight
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => ymd(new Date());

const fresh = () => ({
  coins: 250,
  owned: { token: ['classic'], board: ['classic'], dice: ['white'], trail: ['none'] },
  equip: { token: 'classic', board: 'classic', dice: 'white', trail: 'none' },
  name: '',
  stats: { games: 0, wins: 0, caps: 0 },
  daily: { last: '', streak: 0 },
  settings: { sound: true, vib: true, fast: false, auto: true },
  rewarded: [], // game ids already paid out, so a reload can't pay twice
});

// Copies saved values over the defaults only where the type matches, so a damaged or older save
// can't put a string where a number goes (or stop the game from loading at all).
function fit(def, j) {
  if (Array.isArray(def)) return Array.isArray(j) ? j.filter((x) => typeof x === 'string') : def;
  if (def && typeof def === 'object') {
    if (j && typeof j === 'object' && !Array.isArray(j))
      for (const k of Object.keys(def)) def[k] = fit(def[k], j[k]);
    return def;
  }
  if (typeof def === 'number') return Number.isFinite(j) && j >= 0 ? j : def;
  return typeof j === typeof def ? j : def;
}

function load() {
  let d = fresh();
  try {
    d = fit(d, JSON.parse(localStorage.getItem(KEY)));
  } catch {}
  d.name = d.name.slice(0, 14);
  for (const kind of Object.keys(SHOP)) {
    d.owned[kind] = d.owned[kind].filter((id) => SHOP[kind].some((x) => x.id === id));
    if (!d.owned[kind].includes(SHOP[kind][0].id)) d.owned[kind].unshift(SHOP[kind][0].id);
    if (!d.owned[kind].includes(d.equip[kind])) d.equip[kind] = SHOP[kind][0].id;
  }
  return d;
}

export const save = load();
export const persist = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {}
};

export const owns = (kind, id) => save.owned[kind].includes(id);

export function buy(kind, it) {
  if (owns(kind, it.id)) return true;
  if (save.coins < it.price) return false;
  save.coins -= it.price;
  save.owned[kind].push(it.id);
  save.equip[kind] = it.id;
  persist();
  return true;
}

export function equip(kind, id) {
  if (!owns(kind, id)) return;
  save.equip[kind] = id;
  persist();
}

/** Daily bonus: grows with a streak of days in a row, up to day 7. Returns coins, or 0 if taken today. */
export function dailyBonus(peek = false) {
  const t = today();
  if (save.daily.last === t) return 0;
  const y = new Date();
  y.setDate(y.getDate() - 1); // safe across daylight-saving changes
  const yest = ymd(y);
  const streak = save.daily.last === yest ? Math.min(save.daily.streak + 1, 7) : 1;
  const coins = 40 + streak * 10;
  if (!peek) {
    save.daily = { last: t, streak };
    save.coins += coins;
    persist();
  }
  return peek ? { coins, streak } : coins;
}

const PLACE = { 2: [80, 10], 3: [100, 40, 10], 4: [120, 60, 25, 10] };

/**
 * Coins for a finished game. place = 0 for 1st. Online games pay more than games against bots,
 * harder bots pay more, and quick games (2 tokens) pay a bit less.
 */
export function reward({ id, place, players, caps, online, level, mode }) {
  if (id && save.rewarded.includes(id)) return null;
  const lines = [];
  let total = (PLACE[players] || PLACE[4])[place] ?? 0;
  lines.push([['1st place', '2nd place', '3rd place', '4th place'][place] || 'Played', total]);
  if (caps) {
    lines.push([`${caps} capture${caps > 1 ? 's' : ''}`, caps * 10]);
    total += caps * 10;
  }
  // one line per change, so the list adds up to what you get
  const scale = (label, k) => {
    const v = Math.round(total * k);
    if (v !== total) lines.push([label, v - total]);
    total = v;
  };
  if (online) scale('Online bonus', 1.5);
  else {
    const k = { easy: 0.6, normal: 1, hard: 1.4 }[level] || 1;
    scale(`${String(level).replace(/^./, (c) => c.toUpperCase())} bots`, k);
  }
  if (mode === 'quick') scale('Quick game', 0.6);
  const final = Math.max(5, total);
  if (final !== total) lines.push(['Minimum', final - total]);
  save.coins += final;
  save.stats.games++;
  if (place === 0) save.stats.wins++;
  save.stats.caps += caps;
  if (id) save.rewarded = [...save.rewarded.slice(-30), id];
  persist();
  return { total: final, lines };
}
