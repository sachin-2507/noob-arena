// Small maths helpers shared by every module. Pure (no Three.js), so the simulation, the bots and the
// tests use them too. Vectors are plain objects {x, y, z}; Y is up, distances are metres, angles radians.
// Yaw 0 faces -Z (like a Three.js camera); yaw grows turning left (counter-clockwise seen from above).

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const copy = (a) => ({ x: a.x, y: a.y, z: a.z });
export const set = (o, a) => ((o.x = a.x), (o.y = a.y), (o.z = a.z), o);
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const addScaled = (o, a, s) => ((o.x += a.x * s), (o.y += a.y * s), (o.z += a.z * s), o);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const len2D = (a) => Math.hypot(a.x, a.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const norm = (a) => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerpV = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Frame-rate independent smoothing: move a toward b, `lambda` ≈ how fast (1/s). */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

/** Wrap an angle to [-PI, PI]. */
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};
export const dampAngle = (a, b, lambda, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-lambda * dt));

/** Unit vector on the ground plane that yaw faces. */
export const yawDir = (yaw) => ({ x: -Math.sin(yaw), y: 0, z: -Math.cos(yaw) });
/** Yaw that faces from a toward b (ground plane). */
export const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
/** Full 3D aim direction from yaw and pitch (pitch > 0 looks up). */
export const aimDir = (yaw, pitch) => {
  const c = Math.cos(pitch);
  return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
};

/** Seeded random numbers (mulberry32). Same seed → same sequence on every device. */
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()); // inclusive
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  return next;
}

/** Stable 32-bit hash of a string (for seeds). */
export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Round for compact network messages: q(1.23456, 100) → 1.23 */
export const q = (v, k = 100) => Math.round(v * k) / k;
