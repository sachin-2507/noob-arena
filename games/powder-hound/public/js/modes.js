// The rules of each way to ride: when it ends, who is ahead, what it is worth. No drawing in here.
import { clamp, damp } from './noise.js';

export const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];

/** The avalanche: how far down its front is, and how fast it comes. */
export function makeSlide(start = -46) {
  const a = {
    s: start,
    v: 0,
    t: 0,
    gap: 0,
    near: 999,
    over: 0,
    caught: false,
    step(dt, r) {
      a.t += dt;
      a.gap = r.s - a.s;
      // it hangs back when it is far behind you, never out of reach, and never quite fair
      let v = 15.5 + Math.min(7.5, a.t * 0.085) + clamp((a.gap - 38) * 0.17, 0, 13);
      if (a.gap < 16) v *= 0.86;
      if (a.t < 2.5) v *= a.t / 2.5;
      a.v = damp(a.v, v, 1.3, dt);
      a.s += a.v * dt;
      if (a.t > 4) a.near = Math.min(a.near, a.gap);
      a.over = a.gap < 1.5 ? a.over + dt : 0;
      if (a.over > 0.35) a.caught = true;
      return a;
    },
    get danger() {
      return clamp(1 - (a.gap - 4) / 62);
    },
  };
  return a;
}

/** Who is where: 1 for the first. */
export function placeOf(me, others) {
  let n = 1;
  for (const o of others) if (o.done ? !me.done || o.time < me.time : !me.done && o.s > me.s) n++;
  return n;
}
/** Keeps a race a race: those behind get a little help from the wind, those far ahead ease off.
 *  Each would like to be `r.lead` metres in front of you, so there is one to beat after the other. */
export function keepClose(rivals, me) {
  for (const r of rivals) r.drag = clamp(1 + (r.s - me.s - (r.lead ?? 6)) * 0.011, 0.66, 1.6);
}
/** 0 none, 1 bronze, 2 silver, 3 gold. */
export function medalFor(run, mode, o) {
  if (mode === 'race') return o.place <= 3 ? 4 - o.place : 0;
  if (mode === 'slide') return o.done ? 3 : o.part > 0.75 ? 2 : o.part > 0.4 ? 1 : 0;
  if (mode === 'tricks') return run.medals.tricks.filter((t) => o.score >= t).length;
  return 0;
}
export const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
export const nth = (n) => ['', 'st', 'nd', 'rd', 'th'][Math.min(4, n)];
