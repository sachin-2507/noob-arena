// What is remembered between visits.
import { WARDROBE } from './data.js';
const KEY = 'powder-hound-save';
const fresh = () => ({
  run: 'ember',
  mode: 'free',
  kit: 'hound',
  best: {},
  rides: 0,
  set: { fx: 0.9, music: 0.5, level: 'auto', shake: true, swap: false, found: null },
});

export function openSave(store = globalThis.localStorage) {
  let d = fresh();
  try {
    const o = JSON.parse(store.getItem(KEY));
    if (o && typeof o === 'object')
      d = {
        ...d,
        ...o,
        best: o.best && typeof o.best === 'object' ? o.best : {},
        set: { ...d.set, ...(o.set || {}) },
      };
  } catch {
    // nothing saved, or not readable: start afresh
  }
  const s = {
    d,
    keep() {
      try {
        store.setItem(KEY, JSON.stringify(d));
      } catch {
        // private windows may refuse
      }
    },
    /** Remembers a result if it beats the old one. Gives back what was new about it. */
    result(run, mode, value, medal, lower = false) {
      const k = `${run}.${mode}`;
      const old = d.best[k];
      const better = !old || (lower ? value < old.v : value > old.v);
      const up = medal > (old?.m || 0);
      d.best[k] = { v: better ? value : old.v, m: Math.max(medal, old?.m || 0) };
      s.keep();
      return { better: better && !!old, first: !old, up };
    },
    medals: () => Object.values(d.best).filter((b) => b && b.m > 0).length,
    open: (kit) => {
      const w = WARDROBE.find(([k]) => k === kit);
      return !!w && s.medals() >= w[1];
    },
  };
  return s;
}
