// From keys that are only up or down to pedals and a wheel that move as feet and hands do.
import { clamp } from './track.js';

/** k: { l, r, g, b } each 0..1. Changes c.steerIn, c.thr and c.brk (kept between -1 and 1). */
export function keysToPedals(c, k, dt) {
  const to = (v, want, up, down) => v + clamp(want - v, -down * dt, up * dt);
  c.thr = to(c.thr, k.g, 5, 9);
  c.brk = to(c.brk, k.b, 6, 10);
  const s = k.l - k.r;
  // quick back to straight, slower into the corner, and slower still the faster the car goes
  const turnIn = 3.6 - Math.min(1.5, c.speed * 0.022);
  const rate = s === 0 ? 6.5 : Math.sign(s) !== Math.sign(c.steerIn) && c.steerIn ? 8 : turnIn;
  c.steerIn = clamp(c.steerIn + clamp(s - c.steerIn, -rate * dt, rate * dt), -1, 1);
}
