// Pure game logic for Dead Sprint: Open-World Zombie Escape (no DOM, no Three.js)
// so Node unit tests import it directly.

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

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

export const ROAD_X = [-46, 0, 46];
export const ROAD_Z = [-48, 0, 46];

export const MAPS_META = [
  {
    id: 'city',
    name: 'Quarantine City',
    blurb: 'Dusk over six dead blocks: barricades, burning cars, shuttered shops and ramps up to the roofs.',
    accent: '#22d3ee',
    bounds: { minX: -80, maxX: 80, minZ: -80, maxZ: 80 },
    spawn: { x: 0, z: 58 },
    lz: { x: 44, z: -52, radius: 6.5 },
    beacons: [
      { id: 0, label: 'RADIO TOWER', x: -48, z: 12, radius: 5.5, holdSec: 8 },
      { id: 1, label: 'GAS STATION', x: 48, z: 16, radius: 5.5, holdSec: 8 },
      { id: 2, label: 'CIVIC PLAZA', x: -46, z: -48, radius: 5.5, holdSec: 8 },
    ],
  },
  {
    id: 'docks',
    name: 'Harbor Lockdown',
    blurb: 'Rain on a cargo port: stacked containers, cranes, a freighter at the quay and a lighthouse.',
    accent: '#f59e0b',
    bounds: { minX: -80, maxX: 80, minZ: -74, maxZ: 80 },
    spawn: { x: 0, z: 60 },
    lz: { x: -44, z: -54, radius: 6.5 },
    waterNorthZ: -74,
    beacons: [
      { id: 0, label: 'CRANE A', x: -50, z: 20, radius: 5.5, holdSec: 8 },
      { id: 1, label: 'WAREHOUSE', x: 50, z: 12, radius: 5.5, holdSec: 8 },
      { id: 2, label: 'PIER RADIO', x: 48, z: -46, radius: 5.5, holdSec: 8 },
    ],
  },
  {
    id: 'forest',
    name: 'Pinewood Outbreak',
    blurb: 'Golden evening in the pines: ranger cabins, a fire tower, dirt trails and an abandoned camp.',
    accent: '#4ade80',
    bounds: { minX: -80, maxX: 80, minZ: -80, maxZ: 80 },
    spawn: { x: 0, z: 58 },
    lz: { x: 0, z: -60, radius: 7.0 },
    beacons: [
      { id: 0, label: 'WATCHTOWER', x: -50, z: -18, radius: 5.5, holdSec: 8 },
      { id: 1, label: 'CAMP LAB', x: 46, z: 22, radius: 5.5, holdSec: 8 },
      { id: 2, label: 'RANGER POST', x: 46, z: -46, radius: 5.5, holdSec: 8 },
    ],
  },
];

export const WEAPONS = {
  smg: {
    id: 'smg',
    name: 'Pulse SMG',
    key: '1',
    mag: 36,
    fireRate: 0.1,
    dmg: 22,
    headMult: 2.0,
    knockback: 4.6,
    pellets: 1,
    spread: 0.017,
    reload: 1.35,
    range: 52,
    auto: true,
    color: '#22d3ee',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Breacher',
    key: '2',
    mag: 6,
    fireRate: 0.7,
    dmg: 19,
    headMult: 1.75,
    knockback: 12.2,
    pellets: 7,
    spread: 0.062,
    reload: 1.75,
    range: 25,
    auto: false,
    color: '#fb923c',
  },
  rifle: {
    id: 'rifle',
    name: 'Marksman',
    key: '3',
    mag: 14,
    fireRate: 0.34,
    dmg: 56,
    headMult: 2.25,
    knockback: 8.4,
    pellets: 1,
    spread: 0.005,
    reload: 1.65,
    range: 120,
    auto: false,
    color: '#a78bfa',
  },
  cryo: {
    id: 'cryo',
    name: 'Cryo Grenade',
    key: 'g',
    cooldown: 10,
    radius: 6.4,
    dmg: 60,
    knockback: 12.5,
    slowMult: 0.38,
    slowSec: 4.5,
    color: '#38bdf8',
  },
};

export const ZOMBIE_TYPES = {
  runner: {
    id: 'runner',
    name: 'Runner',
    hp: 115,
    speed: 6.0,
    dmg: 18,
    kbResist: 1.0,
    scale: 0.96,
    color: '#4ade80',
    eyeColor: '#fef08a',
  },
  brute: {
    id: 'brute',
    name: 'Brute',
    hp: 340,
    speed: 4.5,
    dmg: 32,
    kbResist: 0.35,
    scale: 1.42,
    color: '#f59e0b',
    eyeColor: '#ff2e55',
  },
  leaper: {
    id: 'leaper',
    name: 'Leaper',
    hp: 145,
    speed: 6.6,
    dmg: 22,
    kbResist: 0.85,
    scale: 1.0,
    color: '#22d3ee',
    eyeColor: '#f43f5e',
    leapCool: 4.5,
  },
};

// botDmg, botBack: how hard the squad's bots hit, and how fast they walk backwards from a zombie closing in
export const DIFFS = {
  easy: {
    id: 'easy',
    name: 'Easy',
    zHp: 0.8,
    zSpd: 0.86,
    zDmg: 0.72,
    spawnRate: 1.25,
    maxZ: 14,
    botDmg: 15,
    botBack: 5.8,
  },
  normal: {
    id: 'normal',
    name: 'Normal',
    zHp: 1.0,
    zSpd: 1.0,
    zDmg: 1.0,
    spawnRate: 1.0,
    maxZ: 18,
    botDmg: 18,
    botBack: 6.2,
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    zHp: 1.28,
    zSpd: 1.12,
    zDmg: 1.3,
    spawnRate: 0.78,
    maxZ: 24,
    botDmg: 24,
    botBack: 7,
  },
};

export const BOT_NAMES = ['Vex', 'Kira', 'Rook', 'Nova', 'Jax', 'Mira', 'Talon', 'Zed'];

function pushCircleOutOfBox(px, pz, r, minX, maxX, minZ, maxZ) {
  const cx = clamp(px, minX, maxX);
  const cz = clamp(pz, minZ, maxZ);
  const dx = px - cx;
  const dz = pz - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return { x: px, z: pz, hit: false };
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    const push = r - d;
    return { x: px + (dx / d) * push, z: pz + (dz / d) * push, hit: true };
  }
  const dl = Math.abs(px - minX);
  const dr = Math.abs(maxX - px);
  const dt = Math.abs(pz - minZ);
  const db = Math.abs(maxZ - pz);
  const m = Math.min(dl, dr, dt, db);
  if (m === dl) return { x: minX - r, z: pz, hit: true };
  if (m === dr) return { x: maxX + r, z: pz, hit: true };
  if (m === dt) return { x: px, z: minZ - r, hit: true };
  return { x: px, z: maxZ + r, hit: true };
}

/**
 * Push a circle (x, z, r) cleanly out of active AABBs, handle climbable solid ramps & rooftops
 * (never allowing actors to clip underneath the high half of a ramp!), and clamp inside 2D bounds.
 */
export function resolveCircleAABB(x, z, r, boxes, bounds, y = 0, ramps = []) {
  let px = x;
  let pz = z;
  let floorY = 0;

  // Evaluate walkable ramps: smoothly elevate if within climb tolerance, otherwise push out of solid underside!
  for (const rm of ramps || []) {
    const onFootprint =
      px + r * 0.4 >= rm.minX &&
      px - r * 0.4 <= rm.maxX &&
      pz + r * 0.4 >= rm.minZ &&
      pz - r * 0.4 <= rm.maxZ;
    if (!onFootprint) continue;
    const span = rm.axis === 'x' ? Math.max(1e-4, rm.maxX - rm.minX) : Math.max(1e-4, rm.maxZ - rm.minZ);
    const t = rm.axis === 'x' ? clamp((px - rm.minX) / span, 0, 1) : clamp((pz - rm.minZ) / span, 0, 1);
    const ry = lerp(rm.y0, rm.y1, t);
    if (y >= ry - 1.35) {
      if (ry > floorY) floorY = ry;
    } else {
      // Solid ramp underside: push smoothly outside lateral edge so player can never get trapped under ramp
      const pushed = pushCircleOutOfBox(px, pz, r, rm.minX, rm.maxX, rm.minZ, rm.maxZ);
      px = pushed.x;
      pz = pushed.z;
    }
  }

  for (const b of boxes || []) {
    if (b.active === false) continue;
    const topY = typeof b.topY === 'number' ? b.topY : 99;
    if (Math.max(y, floorY) >= topY - 0.6) {
      if (px + r > b.minX && px - r < b.maxX && pz + r > b.minZ && pz - r < b.maxZ) {
        if (topY > floorY) floorY = topY;
      }
      continue;
    }
    const pushed = pushCircleOutOfBox(px, pz, r, b.minX, b.maxX, b.minZ, b.maxZ);
    px = pushed.x;
    pz = pushed.z;
  }

  if (bounds) {
    if (typeof bounds.minX === 'number' && typeof bounds.maxX === 'number') {
      px = clamp(px, bounds.minX + r, bounds.maxX - r);
    } else if (typeof bounds.halfW === 'number') {
      px = clamp(px, -bounds.halfW + r, bounds.halfW - r);
    }
    if (typeof bounds.minZ === 'number' && typeof bounds.maxZ === 'number') {
      pz = clamp(pz, bounds.minZ + r, bounds.maxZ - r);
    }
  }

  return { x: px, z: pz, floorY };
}

/**
 * Pick an open-avenue intermediate navigation point when crossing city blocks
 * so AI squad bots & zombies route cleanly down streets instead of snagging on building corners.
 */
export function nextRoadTarget(fromX, fromZ, toX, toZ) {
  const directDist = Math.hypot(toX - fromX, toZ - fromZ);
  if (directDist <= 22) return { x: toX, z: toZ };

  const nearestRoadX = ROAD_X.reduce(
    (best, r) => (Math.abs(r - fromX) < Math.abs(best - fromX) ? r : best),
    0,
  );
  const nearestRoadZ = ROAD_Z.reduce(
    (best, r) => (Math.abs(r - fromZ) < Math.abs(best - fromZ) ? r : best),
    0,
  );
  const onNS = Math.abs(fromX - nearestRoadX) <= 6.5;
  const onEW = Math.abs(fromZ - nearestRoadZ) <= 6.5;

  // If already aligned on same avenue as destination, go direct
  if (onNS && Math.abs(toX - nearestRoadX) <= 8) return { x: toX, z: toZ };
  if (onEW && Math.abs(toZ - nearestRoadZ) <= 8) return { x: toX, z: toZ };

  // Pick the best intersection that reduces Manhattan distance cleanly
  const targetRoadX = ROAD_X.reduce((best, r) => (Math.abs(r - toX) < Math.abs(best - toX) ? r : best), 0);
  const targetRoadZ = ROAD_Z.reduce((best, r) => (Math.abs(r - toZ) < Math.abs(best - toZ) ? r : best), 0);

  if (!onNS && !onEW) {
    // Step onto closest street axis first
    if (Math.abs(fromX - nearestRoadX) <= Math.abs(fromZ - nearestRoadZ)) {
      return { x: nearestRoadX, z: fromZ };
    }
    return { x: fromX, z: nearestRoadZ };
  }
  if (onNS && Math.abs(fromZ - targetRoadZ) > 6.5) {
    return { x: nearestRoadX, z: targetRoadZ };
  }
  if (onEW && Math.abs(fromX - targetRoadX) > 6.5) {
    return { x: targetRoadX, z: nearestRoadZ };
  }
  return { x: toX, z: toZ };
}

/**
 * Compute horizontal knockback impulse velocity for a zombie hit.
 */
export function computeKnockback({ impulse = 0, kbResist = 1.0, dirX = 0, dirZ = 1, frozen = false }) {
  const len = Math.hypot(dirX, dirZ) || 1;
  const mult = Math.max(0.15, kbResist) * (frozen ? 0.55 : 1.0);
  const mag = Math.max(0, impulse) * mult;
  return { vx: (dirX / len) * mag, vz: (dirZ / len) * mag };
}

/**
 * Open-World Zombie Escape state machine:
 *   start -> roam (3 beacons activatable in ANY order) -> extract (32s chopper window) -> over
 */
export function advanceOpenWorldState({
  phase = 'start',
  timer = 3.5,
  beacons = [],
  triggeringIds = [],
  nearIds = [],
  dt = 0,
}) {
  let nextPhase = phase;
  let nextTimer = timer;
  const events = [];
  const nextBeacons = beacons.map((b) => ({
    ...b,
    progress: b.progress || 0,
    state: b.state || 'idle',
  }));

  if (phase === 'over') {
    return { phase: nextPhase, timer: 0, beacons: nextBeacons, events };
  }

  if (phase === 'start') {
    nextTimer -= dt;
    if (nextTimer <= 0) {
      nextPhase = 'roam';
      nextTimer = 0;
      events.push('horde_released');
    }
    return { phase: nextPhase, timer: Math.max(0, nextTimer), beacons: nextBeacons, events };
  }

  if (phase === 'roam') {
    const trigSet = new Set(triggeringIds);
    const nearSet = new Set(nearIds);
    for (const b of nextBeacons) {
      if (b.state === 'idle' && trigSet.has(b.id)) {
        b.state = 'charging';
        events.push({ type: 'beacon_started', id: b.id, label: b.label });
      }
      if (b.state === 'charging') {
        const rate = nearSet.has(b.id) ? 1.0 : 0.35;
        b.progress = Math.min(b.holdSec, b.progress + dt * rate);
        if (b.progress >= b.holdSec) {
          b.state = 'online';
          events.push({ type: 'beacon_online', id: b.id, label: b.label });
        }
      }
    }
    if (nextBeacons.length > 0 && nextBeacons.every((b) => b.state === 'online')) {
      nextPhase = 'extract';
      nextTimer = 32.0;
      events.push('extract_started');
    }
    return { phase: nextPhase, timer: Math.max(0, nextTimer), beacons: nextBeacons, events };
  }

  if (phase === 'extract') {
    nextTimer -= dt;
    if (nextTimer <= 0) {
      nextPhase = 'over';
      nextTimer = 0;
      events.push('chopper_departed');
    }
    return { phase: nextPhase, timer: Math.max(0, nextTimer), beacons: nextBeacons, events };
  }

  return { phase: nextPhase, timer: Math.max(0, nextTimer), beacons: nextBeacons, events };
}

/**
 * Pick the most relevant navigation objective for compass & AI squad targeting.
 */
export function nearestObjective({ x = 0, z = 0, beacons = [], lz = { x: 0, z: 0 }, phase = 'roam' }) {
  if (phase === 'extract' || phase === 'over') {
    return {
      kind: 'lz',
      label: 'EVAC HELIPAD',
      x: lz.x,
      z: lz.z,
      dist: Math.hypot(lz.x - x, lz.z - z),
    };
  }
  const remaining = beacons.filter((b) => b.state !== 'online');
  if (!remaining.length) {
    return {
      kind: 'lz',
      label: 'EVAC HELIPAD',
      x: lz.x,
      z: lz.z,
      dist: Math.hypot(lz.x - x, lz.z - z),
    };
  }
  const active = remaining
    .filter((b) => b.state === 'charging')
    .map((b) => ({ b, d: Math.hypot(b.x - x, b.z - z) }))
    .filter((it) => it.d <= 22)
    .sort((a, b) => a.d - b.d);
  if (active.length) {
    const { b, d } = active[0];
    return { kind: 'beacon', id: b.id, label: b.label, state: b.state, x: b.x, z: b.z, dist: d };
  }
  let best = null;
  let bestD = Infinity;
  for (const b of remaining) {
    const d = Math.hypot(b.x - x, b.z - z);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return {
    kind: 'beacon',
    id: best.id,
    label: best.label,
    state: best.state,
    x: best.x,
    z: best.z,
    dist: bestD,
  };
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function compassBearing(fromX, fromZ, toX, toZ) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const d = Math.hypot(dx, dz);
  if (d < 0.01) return { dist: 0, cardinal: 'N' };
  const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const norm = (deg + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return { dist: Math.round(d), cardinal: CARDINALS[idx] };
}

export function evaluateEscapeOutcome({ aliveHumans = 0, extractedHumans = 0, stagePhase = 'roam' }) {
  if (stagePhase === 'over') {
    if (extractedHumans > 0) {
      return {
        over: true,
        winner: 'humans',
        reason: `${extractedHumans} survivor${extractedHumans > 1 ? 's' : ''} escaped on the chopper!`,
      };
    }
    return { over: true, winner: 'zombies', reason: 'The rescue chopper departed empty!' };
  }
  if (aliveHumans <= 0) {
    if (extractedHumans > 0) {
      return {
        over: true,
        winner: 'humans',
        reason: `${extractedHumans} survivor${extractedHumans > 1 ? 's' : ''} made it out alive!`,
      };
    }
    return { over: true, winner: 'zombies', reason: 'All survivors were overrun!' };
  }
  return { over: false, winner: null, reason: '' };
}

export function scoreEscapeRound({
  role = 'human',
  escaped = false,
  survivedSec = 0,
  kills = 0,
  dmgDealt = 0,
  infections = 0,
  beaconsOnline,
  stageReached = 0,
}) {
  const bOnline = typeof beaconsOnline === 'number' ? beaconsOnline : stageReached;
  if (role === 'zombie') {
    const pts = Math.round(infections * 320 + dmgDealt * 1.4 + survivedSec * 3);
    const rank = infections >= 3 ? 'Alpha Stalker' : infections >= 1 ? 'Plague Carrier' : 'Shambler';
    return { points: pts, rank };
  }
  const pts = Math.round((escaped ? 650 : 0) + bOnline * 200 + kills * 75 + dmgDealt * 0.4 + survivedSec * 4);
  const rank =
    escaped && kills >= 5
      ? 'Evac Legend'
      : escaped
        ? 'Chopper Survivor'
        : bOnline >= 2
          ? 'Beacon Runner'
          : 'Fresh Meat';
  return { points: pts, rank };
}
