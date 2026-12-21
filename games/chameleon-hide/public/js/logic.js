// Pure game logic for Chameleon Hide (no DOM, no Three.js) so Node tests can import it directly.

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

/** Shortest-arc angular damping (radians) so remote players never spin 360° across ±π. */
export function dampAngle(a, b, rate, dt) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * (1 - Math.exp(-rate * dt));
}

export function mulberry(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shuffled copy: the same order in every browser for the same random numbers. */
export function shuffle(list, rnd = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = (rnd = Math.random) =>
  Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(rnd() * CODE_CHARS.length)]).join('');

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

export function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

export function hexToRgb(hex) {
  const clean = String(hex || '#f5f5f5')
    .trim()
    .replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [245, 245, 245];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Converts RGB (0..255) to HSV ({ h: 0..360, s: 0..100, v: 0..100 }). */
export function rgbToHsv(r, g, b) {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max > 1e-6 ? (d / max) * 100 : 0;
  const v = max * 100;
  return { h: Math.round(h) % 360, s: Math.round(s), v: Math.round(v) };
}

/** Converts HSV (h: 0..360, s: 0..100, v: 0..100) to RGB ([0..255, 0..255, 0..255]). */
export function hsvToRgb(h, s, v) {
  const hh = ((Number(h) % 360) + 360) % 360;
  const sn = clamp(Number(s) || 0, 0, 100) / 100;
  const vn = clamp(Number(v) || 0, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vn - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hh < 60) [rp, gp, bp] = [c, x, 0];
  else if (hh < 120) [rp, gp, bp] = [x, c, 0];
  else if (hh < 180) [rp, gp, bp] = [0, c, x];
  else if (hh < 240) [rp, gp, bp] = [0, x, c];
  else if (hh < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return [Math.round((rp + m) * 255), Math.round((gp + m) * 255), Math.round((bp + m) * 255)];
}

/**
 * Weighted perceptual RGB distance normalized to 0..1 ("redmean" approximation).
 */
export function colorDistance(a, b) {
  const rMean = (a[0] + b[0]) * 0.5;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  const w = (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
  // Max weighted squared distance between [0,0,0] and [255,255,255] is 9 * 255^2.
  return clamp(Math.sqrt(Math.max(0, w) / (9 * 255 * 255)), 0, 1);
}

export const BODY_TYPES = [
  { id: 'standard', name: 'Standard', blurb: 'Balanced smooth figure for statues, doorways & walls.' },
  { id: 'cube', name: 'Cube', blurb: 'Boxy silhouette that vanishes beside crates & shelves.' },
  { id: 'chubby', name: 'Chubby', blurb: 'Plump rounded body for cushions, barrels & props.' },
];

export const MODES = [
  { id: 'classic', name: 'Classic', blurb: 'Hiders paint & hide; Hunters tag everyone before 0:00.' },
  { id: 'infection', name: 'Infection', blurb: 'Caught Hiders immediately become Hunters!' },
  { id: 'double', name: 'Double', blurb: 'Everyone hides first, then everyone hunts each other!' },
  {
    id: 'chicken',
    name: 'Reverse Chicken',
    blurb: 'Hunters see your painted look first — farm Overlook Points!',
  },
];

/**
 * Twelve tactical poses for Chameleons (official Meccha Chameleon lineup).
 * Joint angles are [rx, ry, rz] in radians.
 */
export const POSES = [
  {
    id: 'stand',
    name: 'Stand',
    key: '1',
    compactness: 0.72,
    hipY: 0.9,
    torsoRot: [0, 0, 0],
    headRot: [0, 0, 0],
    lArm: [0, 0, 0.08],
    rArm: [0, 0, -0.08],
    lLeg: [0, 0, 0],
    rLeg: [0, 0, 0],
  },
  {
    id: 'crouch',
    name: 'Crouch',
    key: '2',
    compactness: 0.98,
    hipY: 0.44,
    torsoRot: [0.35, 0, 0],
    headRot: [-0.28, 0, 0],
    lArm: [-0.65, 0, 0.25],
    rArm: [-0.65, 0, -0.25],
    lLeg: [-1.15, 0, 0.12],
    rLeg: [-1.15, 0, -0.12],
  },
  {
    id: 'lean',
    name: 'Wall Lean',
    key: '3',
    compactness: 0.91,
    hipY: 0.76,
    torsoRot: [-0.08, 0, 0],
    headRot: [0.06, 0.1, 0],
    lArm: [0.1, 0, 0.06],
    rArm: [-0.35, 0, -0.35],
    lLeg: [-0.18, 0, 0],
    rLeg: [-0.42, 0.12, -0.06],
  },
  {
    id: 'tpose',
    name: 'T-Pose',
    key: '4',
    compactness: 0.65,
    hipY: 0.9,
    torsoRot: [0, 0, 0],
    headRot: [0, 0, 0],
    lArm: [0, 0, 1.48],
    rArm: [0, 0, -1.48],
    lLeg: [0, 0, 0.02],
    rLeg: [0, 0, -0.02],
  },
  {
    id: 'sit',
    name: 'Sit',
    key: '5',
    compactness: 0.95,
    hipY: 0.24,
    torsoRot: [-0.06, 0, 0],
    headRot: [0.05, 0, 0],
    lArm: [-0.55, 0, 0.18],
    rArm: [-0.55, 0, -0.18],
    lLeg: [-1.55, 0.14, 0.08],
    rLeg: [-1.55, -0.14, -0.08],
  },
  {
    id: 'sprawl',
    name: 'Sprawl',
    key: '6',
    compactness: 0.94,
    hipY: 0.18,
    torsoRot: [-1.42, 0, 0],
    headRot: [1.15, 0, 0],
    lArm: [-0.15, 0, 0.55],
    rArm: [-0.15, 0, -0.55],
    lLeg: [0.1, 0, 0.15],
    rLeg: [0.1, 0, -0.15],
  },
  {
    id: 'statue',
    name: 'Statue',
    key: '7',
    compactness: 0.86,
    hipY: 0.88,
    torsoRot: [0.18, -0.18, 0.04],
    headRot: [0.22, 0.16, -0.08],
    lArm: [-1.35, 0.25, 0.2],
    rArm: [-0.3, -0.15, -0.35],
    lLeg: [-0.24, 0, 0.08],
    rLeg: [0.2, 0, -0.08],
  },
  {
    id: 'tuck',
    name: 'Corner Tuck',
    key: '8',
    compactness: 0.97,
    hipY: 0.38,
    torsoRot: [0.24, 0, 0],
    headRot: [-0.2, 0, 0],
    lArm: [-0.48, 0.35, 0.05],
    rArm: [-0.48, -0.35, -0.05],
    lLeg: [-0.88, 0.08, 0.02],
    rLeg: [-0.88, -0.08, -0.02],
  },
  {
    id: 'bend',
    name: 'Forward Bend',
    key: '9',
    compactness: 0.96,
    hipY: 0.62,
    torsoRot: [1.28, 0, 0],
    headRot: [-0.95, 0, 0],
    lArm: [-0.15, 0, 0.14],
    rArm: [-0.15, 0, -0.14],
    lLeg: [-0.08, 0, 0.05],
    rLeg: [-0.08, 0, -0.05],
  },
  {
    id: 'bridge',
    name: 'Bridge',
    key: '0',
    compactness: 0.92,
    hipY: 0.42,
    torsoRot: [-1.45, 0, 0],
    headRot: [-0.65, 0, 0],
    lArm: [-1.55, 0, 0.18],
    rArm: [-1.55, 0, -0.18],
    lLeg: [0.65, 0, 0.12],
    rLeg: [0.65, 0, -0.12],
  },
  {
    id: 'handstand',
    name: 'Handstand',
    key: '-',
    compactness: 0.85,
    hipY: 1.02,
    torsoRot: [3.08, 0, 0],
    headRot: [0.15, 0, 0],
    lArm: [0.08, 0, 0.12],
    rArm: [0.08, 0, -0.12],
    lLeg: [-0.12, 0, 0.06],
    rLeg: [0.12, 0, -0.06],
  },
  {
    id: 'handsup',
    name: 'Hands Up',
    key: '=',
    compactness: 0.78,
    hipY: 0.9,
    torsoRot: [0, 0, 0],
    headRot: [-0.1, 0, 0],
    lArm: [0, 0, 2.95],
    rArm: [0, 0, -2.95],
    lLeg: [0, 0, 0.02],
    rLeg: [0, 0, -0.02],
  },
];

export const MAPS_META = [
  {
    id: 'manor',
    name: 'Grand Manor',
    blurb: 'Dense wood-paneled library, bookshelves, velvet sofas, crates, portraits & low ceiling.',
    bounds: { x: 17.52, z: 17.52 },
    ceilingY: 4.8,
    hideTime: 90,
    huntTime: 180,
    accent: '#f59e0b',
  },
  {
    id: 'office',
    name: 'Yellow Office',
    blurb: 'Liminal yellow wallpaper, cubicles, desks, monitors, boxes & glowing fluorescent ceiling.',
    bounds: { x: 17.52, z: 17.52 },
    ceilingY: 4.4,
    hideTime: 90,
    huntTime: 180,
    accent: '#facc15',
  },
  {
    id: 'drain',
    name: 'Metro Drain',
    blurb: 'Grimy concrete channels, glossy metal pipes, oil barrels, pallets & hazard strips.',
    bounds: { x: 17.52, z: 17.52 },
    ceilingY: 4.6,
    hideTime: 90,
    huntTime: 180,
    accent: '#23e5ff',
  },
  {
    id: 'toyloft',
    name: 'Toy & Candy Loft',
    blurb: 'Stacked ABC blocks, stepped shelves, plush cushions, rainbow rug & bold posters.',
    bounds: { x: 17.52, z: 17.52 },
    ceilingY: 5.0,
    hideTime: 90,
    huntTime: 180,
    accent: '#ff4f79',
  },
];

export const BOT_NAMES = [
  'Prism',
  'Mural',
  'Swirl',
  'Hue',
  'Pixel',
  'Gecko',
  'Mosaic',
  'Tint',
  'Glaze',
  'Chroma',
];

export const DIFFS = {
  easy: { name: 'Easy', aiDetect: 0.6, aiCamo: 0.62, aiSpeed: 0.85 },
  normal: { name: 'Normal', aiDetect: 1.0, aiCamo: 0.78, aiSpeed: 1.0 },
  hard: { name: 'Hard', aiDetect: 1.45, aiCamo: 0.9, aiSpeed: 1.15 },
};

/**
 * Computes a 0..100 integer camouflage Blend Score comparing the player's body color,
 * surface finish (roughness/metalness), pose compactness, and movement speed against
 * the surface right behind them.
 */
export function blendScore({
  bodyRgb = [245, 245, 245],
  bgRgb = [128, 128, 128],
  bodyRough = 0.75,
  bgRough = 0.75,
  bodyMetal = 0,
  bgMetal = 0,
  speed = 0,
  compactness = 0.72,
}) {
  const cDist = colorDistance(bodyRgb, bgRgb);
  const colorMatch = clamp(1 - cDist * 1.35, 0, 1);

  const roughMatch = 1 - clamp(Math.abs(bodyRough - bgRough), 0, 1);
  const metalMatch = 1 - clamp(Math.abs(bodyMetal - bgMetal), 0, 1);
  const finishMatch = roughMatch * 0.6 + metalMatch * 0.4;

  const movePen = clamp(speed / 6.0, 0, 1);
  const poseStill = clamp(compactness, 0.5, 1.0) * (1 - movePen * 0.85);

  const raw = colorMatch * 0.65 + finishMatch * 0.2 + poseStill * 0.15;
  const finalScore = raw * (1 - movePen * 0.5);
  return Math.round(clamp(finalScore * 100, 0, 100));
}

/**
 * Returns the suspicion fill amount for an AI Hunter inspecting a Chameleon over `dt` seconds.
 * High blend (>= 80) & still builds very slowly; white/mismatched or moving close spikes fast.
 */
export function aiDetectChance({ blend = 50, dist = 10, maxDist = 20, moving = false, dt = 0.016 }) {
  if (dist > maxDist || dt <= 0) return 0;
  const distFactor = Math.pow(clamp(1 - dist / maxDist, 0.05, 1), 1.35);
  const expose = Math.pow(clamp(1 - blend / 100, 0.04, 1), 1.45);
  const moveMult = moving ? 3.2 : 1.0;
  const ratePerSec = expose * distFactor * moveMult * 1.95;
  return ratePerSec * dt;
}

/**
 * Resolves a player circle (x, z, r) against an array of AABB colliders
 * ({ minX, maxX, minZ, maxZ, topY? }) and clamps inside arena bounds ({ x, z }).
 * Colliders with a finite `topY` can be stood on when `playerY >= topY - 0.35`.
 * Returns `{ x, z, floorY }`.
 */
export function resolveCircleAABB(x, z, r, boxes = [], bounds = { x: 17.2, z: 17.2 }, playerY = 0) {
  let px = x;
  let pz = z;
  let floorY = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      if (b.active === false) continue;
      const topY = typeof b.topY === 'number' ? b.topY : 99;
      const insideFootprint =
        px > b.minX - r * 0.7 && px < b.maxX + r * 0.7 && pz > b.minZ - r * 0.7 && pz < b.maxZ + r * 0.7;
      if (insideFootprint && playerY >= topY - 0.35) {
        if (topY > floorY) floorY = topY;
        continue;
      }
      // Midair above a prop's top? Allow moving freely across its edge from ANY side!
      if (playerY >= topY - 0.15) continue;
      const cx = clamp(px, b.minX, b.maxX);
      const cz = clamp(pz, b.minZ, b.maxZ);
      const dx = px - cx;
      const dz = pz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = r - d;
        px += (dx / d) * push;
        pz += (dz / d) * push;
      } else {
        // Center is inside box: push out along nearest edge.
        const toLeft = Math.abs(px - b.minX);
        const toRight = Math.abs(b.maxX - px);
        const toTop = Math.abs(pz - b.minZ);
        const toBottom = Math.abs(b.maxZ - pz);
        const m = Math.min(toLeft, toRight, toTop, toBottom);
        if (m === toLeft) px = b.minX - r;
        else if (m === toRight) px = b.maxX + r;
        else if (m === toTop) pz = b.minZ - r;
        else pz = b.maxZ + r;
      }
    }
    px = clamp(px, -bounds.x + r, bounds.x - r);
    pz = clamp(pz, -bounds.z + r, bounds.z - r);
  }
  return { x: px, z: pz, floorY };
}

/**
 * Official Meccha Chameleon rule: Hiders can move, pose, cling, paint, and even flee during Hunt
 * (using voluntary Right-Click Screen Lock to hold still). Only custom `freezeOnHunt` rooms lock them.
 */
export function canChameleonEdit(phase, explore = false, freezeOnHunt = false) {
  if (explore) return true;
  if (freezeOnHunt && phase === 'hunt') return false;
  return true;
}

/**
 * Computes Hunter Paint Shotgun ammo change under official rules:
 * - Unlimited mode: ammo unchanged
 * - Hit (disguised Hider or clone): +1 shell (capped at maxAmmo)
 * - Shooting a moving/fleeing Hider: 0 cost
 * - Static miss: -1 shell (clamped >= 0)
 */
export function resolveShotAmmo({
  ammo = 5,
  maxAmmo = 5,
  unlimited = false,
  hit = false,
  targetMoving = false,
}) {
  if (unlimited) return { ammo, delta: 0 };
  if (hit) {
    const next = Math.min(maxAmmo, ammo + 1);
    return { ammo: next, delta: next - ammo };
  }
  if (targetMoving) return { ammo, delta: 0 };
  const next = Math.max(0, ammo - 1);
  return { ammo: next, delta: next - ammo };
}

/**
 * Computes live Overlook Points (見逃しポイント) earned over `dt` seconds when a Hunter
 * looks near/past a disguised Hider (or their clone) without catching them.
 */
export function overlookTick({
  dist = 20,
  dot = 0,
  maxDist = 14,
  minDot = 0.65,
  dt = 0.25,
  isClone = false,
  whistleBoost = false,
}) {
  if (dt <= 0 || dist > maxDist || dot < minDot) return 0;
  const proxMult = dist < 3 ? 3.0 : dist < 6 ? 2.0 : 1.0;
  const cloneMult = isClone ? 0.5 : 1.0;
  const boostMult = whistleBoost ? 1.5 : 1.0;
  return Math.round(20 * dt * proxMult * cloneMult * boostMult);
}

/**
 * Evaluates whether the active Hunt round has ended under official rules across all 4 modes:
 * - Ammo Limit enabled & all Hunter ammo <= 0 -> Chameleons win immediately
 * - All Hiders caught -> Hunter wins (or Round ends in Double/Chicken)
 * - Timer expired -> Chameleons win (or Round ends in Double/Chicken)
 */
export function evaluateRoundOutcome({
  mode = 'classic',
  aliveCount = 0,
  timeLeft = 0,
  hunterAmmo = 5,
  hunterHp,
  ammoLimited = true,
}) {
  const ammoLeft = typeof hunterHp === 'number' ? hunterHp : hunterAmmo;
  if (mode !== 'double' && ammoLimited && ammoLeft <= 0) {
    return { over: true, winner: 'chameleon', reason: 'Hunter ran out of ammo!' };
  }
  if (aliveCount <= 0) {
    return {
      over: true,
      winner: 'hunter',
      reason: mode === 'infection' ? 'Everyone was infected!' : 'All Chameleons caught!',
    };
  }
  if (timeLeft <= 0) {
    return {
      over: true,
      winner: 'chameleon',
      reason:
        mode === 'chicken' ? 'Time up — Overlook Points decided!' : 'Time expired — Chameleons survived!',
    };
  }
  return { over: false, winner: null, reason: '' };
}

/**
 * Computes round points and a playful rank badge.
 */
export function scoreRound({
  role = 'chameleon',
  caught = false,
  survivedSec = 0,
  maxBlend = 0,
  overlookPts = 0,
  whistleBonus = 0,
  catches = 0,
  timeLeft = 0,
  totalHiders = 1,
  taunts = 0,
  hunterFailed = false,
}) {
  let points = 0;
  let rank = 'Fresh Paint';
  if (role === 'chameleon') {
    points += Math.round(survivedSec * 3);
    points += Math.round(maxBlend * 2);
    points += Math.round(overlookPts);
    points += Math.round(whistleBonus) + Math.max(0, Math.round(taunts)) * 35;
    if (!caught) {
      points += 300;
      rank =
        overlookPts >= 300
          ? 'Overlook Legend'
          : maxBlend >= 88
            ? 'Master Mimic'
            : maxBlend >= 72
              ? 'Ghost of the Room'
              : 'Lucky Survivor';
    } else {
      rank =
        overlookPts >= 150
          ? 'Crowd Teaser'
          : maxBlend >= 80
            ? 'Nearly Invisible'
            : survivedSec >= 60
              ? 'Sneaky Artist'
              : 'Spotted Early';
    }
  } else {
    points += catches * 220;
    const allCaught = catches >= totalHiders && totalHiders > 0;
    if (hunterFailed) {
      rank = 'Trigger Happy';
    } else if (allCaught) {
      points += 250 + Math.round(timeLeft * 4);
      rank = timeLeft >= 45 ? 'Eagle Eye' : 'Sharp Seeker';
    } else if (catches > 0) {
      rank = 'Color Detective';
    } else {
      rank = 'Fooled by Paint';
    }
  }
  return { points, rank };
}
