// What is remembered between visits: choices, best laps and the ghost of the best one. Nothing read back is trusted.
const KEY = 'apex-circuit-save';
const PICK = {
  mode: ['race', 'lap'],
  look: ['golden', 'midday', 'overcast', 'rain'],
  level: ['rookie', 'club', 'pro', 'ace'],
  laps: [2, 3, 5, 10],
  grid: ['front', 'middle', 'back'],
  gears: ['auto', 'manual'],
  aids: ['on', 'off'],
  picture: ['auto', 'high', 'medium', 'low'],
  shake: ['on', 'off'],
  view: ['chase', 'close', 'hood', 'cockpit'],
};
const BASE = {
  mode: 'race',
  look: 'golden',
  level: 'club',
  laps: 3,
  grid: 'back',
  gears: 'auto',
  aids: 'on',
  picture: 'auto',
  shake: 'on',
  view: 'chase',
  paint: 0,
  design: 0,
  num: 27,
  vol: 0.8,
  weak: 0,
};
const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);

/** Any object in, a complete and valid set of choices out. */
export function tidy(o) {
  const s = { ...BASE };
  if (!o || typeof o !== 'object') return s;
  for (const k in PICK) if (PICK[k].includes(o[k])) s[k] = o[k];
  s.paint = int(o.paint, 0, 6, s.paint);
  s.design = int(o.design, 0, 4, s.design);
  s.num = int(o.num, 1, 99, s.num);
  if (typeof o.vol === 'number' && o.vol >= 0 && o.vol <= 1) s.vol = o.vol;
  s.weak = o.weak === 1 || o.weak === 2 ? o.weak : 0;
  return s;
}

/* ---------- a lap as a string: x, y, z, yaw and how far round, twenty times a second ---------- */
export const HZ = 20;
const UNIT = [0.025, 0.01, 0.025, 1e-4, 0.11];
export function pack(rows) {
  const a = new Int16Array(rows.length * 5);
  rows.forEach((r, i) =>
    r.forEach((v, k) => (a[i * 5 + k] = Math.max(-32768, Math.min(32767, Math.round(v / UNIT[k]))))),
  );
  const b = new Uint8Array(a.buffer);
  let s = '';
  for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096));
  return btoa(s);
}
export function unpack(str) {
  try {
    const s = atob(str);
    if (s.length % 10 || s.length < 200 || s.length > 80000) return null;
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    const a = new Int16Array(b.buffer);
    const rows = [];
    for (let i = 0; i < a.length; i += 5) rows.push(UNIT.map((u, k) => a[i + k] * u));
    return rows;
  } catch {
    return null;
  }
}
/** { t, rows } or null. */
function lapOf(o) {
  if (!o || typeof o.t !== 'number' || !(o.t > 40 && o.t < 600) || typeof o.path !== 'string') return null;
  const rows = unpack(o.path);
  return rows && rows.length > 100 ? { t: o.t, rows, path: o.path } : null;
}

export class Store {
  constructor(box = typeof localStorage === 'undefined' ? null : localStorage) {
    this.box = box;
    let o = null;
    try {
      o = JSON.parse(box.getItem(KEY));
    } catch {}
    this.s = tidy(o && o.s);
    const best = (o && o.best) || {};
    this.best = { dry: lapOf(best.dry), wet: lapOf(best.wet) };
    this.wins = int(o && o.wins, 0, 1e6, 0);
    this.races = int(o && o.races, 0, 1e6, 0);
  }
  save() {
    const lap = (l) => l && { t: l.t, path: l.path };
    try {
      this.box.setItem(
        KEY,
        JSON.stringify({
          s: this.s,
          best: { dry: lap(this.best.dry), wet: lap(this.best.wet) },
          wins: this.wins,
          races: this.races,
        }),
      );
    } catch {} // private windows and full disks: play on without
  }
  /** A clean lap: kept when it is the best so far. */
  lap(kind, t, rows) {
    const old = this.best[kind];
    if ((old && old.t <= t) || rows.length < t * HZ * 0.95) return false;
    this.best[kind] = { t, rows, path: pack(rows) };
    this.save();
    return true;
  }
}
/** 1:23.456 */
export function clock(t, digits = 3) {
  if (!(t < 1e6) || t < 0) return '–';
  const k = 10 ** digits;
  const n = Math.round(t * k);
  const m = Math.floor(n / (60 * k));
  const s = Math.floor((n - m * 60 * k) / k);
  return `${m}:${String(s).padStart(2, '0')}${digits ? `.${String(n % k).padStart(digits, '0')}` : ''}`;
}
export const signed = (t, digits = 2) => `${t < 0 ? '−' : '+'}${Math.abs(t).toFixed(digits)}`;
