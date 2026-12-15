// Small pure helpers shared by the game and the tests (no DOM, no Three.js).

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

export function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 83.456 -> "1:23.456" */
export function fmtTime(s) {
  if (!isFinite(s) || s <= 0) return '–:––.–––';
  const m = Math.floor(s / 60),
    r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(3)}`;
}

/**
 * How far the device is turned like a steering wheel, in degrees (+ = right), from a
 * `deviceorientation` reading. Works whether the phone is held upright like a wheel or lying
 * flat and tipped left/right, in portrait or landscape. `screenAngle` is the screen rotation
 * (0, 90, 180, 270). Uses beta and gamma only, which every browser reports the same way.
 */
export function tiltRoll(beta, gamma, screenAngle) {
  const r = Math.PI / 180,
    b = beta * r,
    g = gamma * r,
    a = screenAngle * r;
  // "up" (away from the ground) seen from the device: x = right edge, y = top edge (portrait)
  const ux = -Math.cos(b) * Math.sin(g),
    uy = Math.sin(b);
  // ...and seen from the screen as it is rotated now
  const sx = ux * Math.cos(a) - uy * Math.sin(a);
  return Math.asin(clamp(-sx, -1, 1)) / r;
}

/** Steering (-1..1) from a tilt angle: centre offset, sensitivity (1 = 30° for full lock), dead zone. */
export function tiltSteer(roll, centre = 0, sens = 1, invert = false) {
  let d = roll - centre;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  const dz = 2;
  d = Math.abs(d) < dz ? 0 : d - Math.sign(d) * dz;
  const v = clamp(d / (28 / sens), -1, 1);
  return invert ? -v : v;
}

/** Race order: finished racers by finish time, then everyone else by distance covered. */
export function standings(racers) {
  return racers.slice().sort((a, b) => {
    if (a.done && b.done) return a.finishTime - b.finishTime;
    if (a.done) return -1;
    if (b.done) return 1;
    return b.d - a.d;
  });
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = (rnd = Math.random) =>
  Array.from({ length: 5 }, () => LETTERS[Math.floor(rnd() * LETTERS.length)]).join('');
export const cleanCode = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
export const cleanName = (s) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14);

/** 1-based race place of `r` (same order as standings(), without sorting or allocating). */
export function placeOf(racers, r) {
  let p = 1;
  for (const o of racers) {
    if (o === r) continue;
    if (r.done) {
      if (o.done && o.finishTime < r.finishTime) p++;
    } else if (o.done || o.d > r.d) p++;
  }
  return p;
}

/**
 * Damped spring towards `target`, frame-rate independent (fixed sub-steps). s: { x, v } is updated.
 * k: stiffness (1/s²), zeta: damping ratio (1 = critically damped, < 1 = overshoots a little).
 */
export function spring(s, target, k, zeta, dt) {
  const n = Math.max(1, Math.ceil(dt * 240)),
    h = dt / n,
    c = 2 * zeta * Math.sqrt(k);
  for (let i = 0; i < n; i++) {
    s.v += (k * (target - s.x) - c * s.v) * h;
    s.x += s.v * h;
  }
  return s;
}

/**
 * Most yaw rate (rad/s) the steering asks for at full lock. Yaw thrusters need some speed to bite,
 * and at speed full lock is capped to a little past what the pads can grip (`over` × grip), so a
 * full-lock tap on touch or tilt slides a bit instead of spinning the jet out.
 */
export function yawCap(u, rMax, lat, over = 1.3) {
  const sp = Math.abs(u),
    base = rMax * (0.3 + 0.7 * Math.min(1, sp / 35));
  return Math.min(base, Math.max(0.45, (over * lat) / Math.max(1, sp)));
}

/**
 * How good a start was. `after`: seconds after GO that boost was pressed (or -1 if never),
 * `early`: boost was already held when the lights went green. Returns 'early' | 'perfect' | 'good' | null.
 */
export function startGrade(after, early) {
  if (early) return 'early';
  if (after < 0) return null;
  if (after <= 0.3) return 'perfect';
  if (after <= 0.6) return 'good';
  return null;
}

/** Smooth noise in about -1..1 (a few incommensurate sines), the same at any frame rate. */
export function wobble(t, seed = 0) {
  return (
    Math.sin(t * 23.1 + seed * 1.7) * 0.5 +
    Math.sin(t * 37.7 + seed * 4.3) * 0.3 +
    Math.sin(t * 61.3 + seed * 2.9) * 0.2
  );
}

/**
 * Which side (-1 left, +1 right, in road half-widths) a bot should pass a jet at lateral `x` on: the inside
 * of the next corner (`kAhead`, + = turning right) if there is room, otherwise the side with more road.
 */
export function passSide(x, kAhead, room = 0.85) {
  const inside = Math.abs(kAhead) > 0.004 ? Math.sign(kAhead) : 0;
  const left = x + room,
    right = room - x; // road left on each side of the other jet
  if (inside && (inside > 0 ? right : left) > 0.55) return inside;
  return right >= left ? 1 : -1;
}

/** Steadiest yaw rate (rad/s) the hover pads can hold at speed `u` (m/s) with sideways grip `lat` (m/s²). */
export function aiYawLimit(u, lat) {
  return lat / Math.max(8, Math.abs(u));
}

/** Deceleration (m/s²) needed to stop closing in on a jet `gap` metres ahead at `closing` m/s (0 if pulling away). */
export function closingDecel(closing, gap) {
  if (closing <= 0) return 0;
  return (closing * closing) / (2 * Math.max(0.5, gap));
}

/** Distance (m) from one jet to another along a lap of length `L`, wrapped to -L/2..L/2 (lapped jets count). */
export function lapGap(dd, L) {
  return dd - Math.round(dd / L) * L;
}
