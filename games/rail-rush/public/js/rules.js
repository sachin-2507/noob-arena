// Pure game rules, procedural track generator, collision & close-call resolver, and missions.
// Zero DOM or Three.js dependencies so Node unit tests can exercise everything directly.
import {
  BASE_SPEED,
  MAX_SPEED,
  JUMP_VEL,
  SNEAKER_JUMP_VEL,
  BIOMES,
  CHUNK_LEN,
  LANES,
  TRAIN_H,
  TRAIN_LEN,
  RAMP_LEN,
  LOW_BARRIER_H,
  HIGH_BARRIER_BOT,
  HIGH_BARRIER_TOP,
  PLAYER_H,
  ROLL_H,
  COYOTE_DUR,
  UPGRADES,
  MAX_UPGRADE_LVL,
  MISSION_TEMPLATES,
} from './data.js';

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function speedAt(dist, inOverdrive = false, inJetpack = false) {
  const t = clamp(dist / 2400, 0, 1);
  // Smooth ease-out acceleration so early game is welcoming and late game is thrilling
  let s = BASE_SPEED + (MAX_SPEED - BASE_SPEED) * (1 - (1 - t) * (1 - t));
  if (inOverdrive) s += 10;
  if (inJetpack) s += 14;
  return s;
}

export function biomeAt(dist) {
  const span = 750;
  const idx = Math.floor(Math.max(0, dist) / span) % BIOMES.length;
  const nextIdx = (idx + 1) % BIOMES.length;
  const local = (Math.max(0, dist) % span) / span;
  const t = local > 0.85 ? (local - 0.85) / 0.15 : 0;
  return { current: BIOMES[idx], next: BIOMES[nextIdx], t };
}

export function upgradeCost(level) {
  // level is current level (1..4) -> cost to reach level + 1
  if (level >= MAX_UPGRADE_LVL) return Infinity;
  return 150 * Math.pow(2, level - 1);
}

export function powerDuration(id, level = 1) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u) return 8;
  return u.base + (clamp(level, 1, MAX_UPGRADE_LVL) - 1) * u.step;
}

/**
 * Updates coyote-time window: resets to COYOTE_DUR while grounded (non-jetpack),
 * and counts down when airborne so late edge jumps remain responsive.
 */
export function tickCoyote(player, dt) {
  if (!player) return 0;
  if (player.jetpack > 0) {
    player.coyoteTimer = 0;
    return 0;
  }
  if (player.onGround) {
    player.coyoteTimer = COYOTE_DUR;
  } else {
    player.coyoteTimer = Math.max(0, (player.coyoteTimer || 0) - Math.max(0, dt));
  }
  return player.coyoteTimer;
}

/**
 * Returns true if the player can currently jump (grounded or within coyote-time window).
 */
export function canJump(player) {
  return !!(player && player.jetpack <= 0 && (player.onGround || (player.coyoteTimer || 0) > 0));
}

/**
 * Attempts to execute a jump (using grounded state or coyote time).
 * Clears coyoteTimer and rolling state when executed. Returns true if jumped.
 */
export function consumeJump(player, sneakersActive = false) {
  if (!canJump(player)) return false;
  player.vy = sneakersActive ? SNEAKER_JUMP_VEL : JUMP_VEL;
  player.onGround = false;
  player.coyoteTimer = 0;
  player.rolling = false;
  player.rollTimer = 0;
  return true;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function shuffledLanes(rng) {
  const a = [0, 1, 2];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function addCoinLine(coins, lane, zStart, count, step = 2.6, y = 1.0, arcPeak = 0) {
  for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) : 0.5;
    const arch = arcPeak > 0 ? Math.sin(u * Math.PI) * arcPeak : 0;
    coins.push({ lane, z: zStart + i * step, y: y + arch, collected: false });
  }
}

/**
 * Generates a high-altitude curving coin stream at y = 8.5 for Jetpack flight.
 */
export function generateJetpackCoins(zStart, count = 24, step = 3.2) {
  const total = Math.max(0, Math.floor(count));
  const coins = [];
  const laneWave = [1, 1, 1, 2, 2, 2, 1, 1, 0, 0, 0, 1, 1];
  for (let i = 0; i < total; i++) {
    coins.push({
      lane: laneWave[i % laneWave.length],
      z: zStart + i * step,
      y: 8.5,
      collected: false,
    });
  }
  return coins;
}

function makeTrain(id, lane, z0, speed = 0, color = 0) {
  return { id, kind: 'train', lane, z0, z1: z0 + TRAIN_LEN, speed, color };
}

function makeRamp(id, lane, z0, color = 0) {
  return { id, kind: 'ramp', lane, z0, rampLen: RAMP_LEN, z1: z0 + RAMP_LEN + TRAIN_LEN, speed: 0, color };
}

function makeBarrier(id, kind, lane, z0) {
  return { id, kind, lane, z0, z1: z0 + 1.2, speed: 0 };
}

/**
 * Computes initial z0 for an oncoming train spawned when the player is at `dist`,
 * so that the train converges with the player at `zMeetTarget` (strictly inside its chunk).
 * Uses monotonic base player speed so temporary boosts expiring never push the train into an earlier chunk.
 */
function computeOncomingZ0(dist, zMeetTarget, trainSpeed) {
  const pZ = Math.max(0, dist);
  const vPlayer = (speedAt(pZ) + speedAt(Math.max(0, zMeetTarget))) * 0.5;
  const lead = Math.max(8, zMeetTarget - pZ);
  return pZ + lead * ((vPlayer + trainSpeed) / vPlayer);
}

/**
 * Generates a 56m track chunk starting at zStart.
 * Dynamic fairness guarantee:
 * - Every chunk keeps at least one lane traversable at every Z.
 * - Any chunk spawning a moving oncoming train keeps safeLane completely obstacle-free and times
 *   the oncoming train to converge & clear strictly inside [zStart + 8, zStart + CHUNK_LEN],
 *   preventing impossible 3-lane convergence with stationary obstacles in other chunks.
 */
export function generateChunk(zStart, dist, rng = Math.random, opts = {}) {
  let obstacles = [];
  const coins = [];
  const pickups = [];
  const portals = [];

  const order = shuffledLanes(rng);
  const safeLane = order[0];
  const laneB = order[1];
  const laneC = order[2];

  const diff = clamp(dist / 1600, 0, 1);
  const patternRoll = rng();
  const trainColor = () => Math.floor(rng() * 4);

  if (patternRoll < 0.2) {
    // Pattern 1: Classic Ramp + Stationary Train + Barrier Jump
    if (rng() < 0.75) {
      obstacles.push(makeRamp(`ramp-${zStart}-${safeLane}`, safeLane, zStart + 7, trainColor()));
      addCoinLine(coins, safeLane, zStart + 9.5, 8, 2.7, TRAIN_H + 1.0, 0.35);
    } else {
      addCoinLine(coins, safeLane, zStart + 8, 7, 3.0, 1.0);
    }

    obstacles.push(makeTrain(`trainB-${zStart}-${laneB}`, laneB, zStart + 11, 0, trainColor()));
    obstacles.push(makeBarrier(`lowC-${zStart}-${laneC}`, 'low', laneC, zStart + 20));
    addCoinLine(coins, laneC, zStart + 16.5, 5, 2.0, 1.1, 1.75);
  } else if (patternRoll < 0.4) {
    // Pattern 2: Multi-Train Rooftop Parkour Chain (ramp -> train -> gap jump -> next train + aerial coin arc)
    obstacles.push(makeRamp(`parkour1-${zStart}-${laneB}`, laneB, zStart + 4, trainColor()));
    addCoinLine(coins, laneB, zStart + 7, 7, 2.8, TRAIN_H + 0.9, 0.2);

    // 5.5m rooftop gap jump -> second train roof (ends at zStart + 53, cleanly inside chunk)
    const secondTrainZ = zStart + 4 + RAMP_LEN + TRAIN_LEN + 5.5;
    obstacles.push(makeTrain(`parkour2-${zStart}-${laneB}`, laneB, secondTrainZ, 0, trainColor()));
    // Aerial coin arc bridging the gap + coins along the second roof
    addCoinLine(coins, laneB, zStart + 4 + RAMP_LEN + TRAIN_LEN - 0.5, 4, 2.1, TRAIN_H + 1.0, 1.8);
    addCoinLine(coins, laneB, secondTrainZ + 3, 5, 2.8, TRAIN_H + 1.0);

    // Optional parallel train in laneC for lateral roof-to-roof transfers
    if (rng() < 0.65) {
      obstacles.push(makeTrain(`sideRoof-${zStart}-${laneC}`, laneC, zStart + 16, 0, trainColor()));
    } else {
      obstacles.push(makeBarrier(`lowC-${zStart}-${laneC}`, 'low', laneC, zStart + 26));
    }

    // Ground safeLane stays completely open with a coin ribbon
    addCoinLine(coins, safeLane, zStart + 10, 8, 3.4, 1.0);
  } else if (patternRoll < 0.58) {
    // Pattern 3: Express Oncoming Train Corridor (safeLane strictly open across whole chunk)
    const expressSpeed = 14 + diff * 8;
    const zMeet = zStart + 16;
    const oncomingZ0 = computeOncomingZ0(dist, zMeet, expressSpeed);

    if (rng() < 0.5) {
      obstacles.push(makeRamp(`rampB-${zStart}-${laneB}`, laneB, zStart + 10, trainColor()));
      addCoinLine(coins, laneB, zStart + 13, 7, 2.8, TRAIN_H + 1.0);
    } else {
      obstacles.push(makeTrain(`trainB-${zStart}-${laneB}`, laneB, zStart + 12, 0, trainColor()));
    }

    obstacles.push(makeTrain(`expC-${zStart}-${laneC}`, laneC, oncomingZ0, expressSpeed, trainColor()));
    addCoinLine(coins, safeLane, zStart + 8, 9, 3.2, 1.0);
  } else if (patternRoll < 0.76) {
    // Pattern 4: Jump-Then-Roll Barrier Combo + Slalom
    obstacles.push(makeBarrier(`lowB-${zStart}-${laneB}`, 'low', laneB, zStart + 10));
    addCoinLine(coins, laneB, zStart + 6.5, 5, 2.0, 1.1, 1.8);
    obstacles.push(makeBarrier(`highB-${zStart}-${laneB}`, 'high', laneB, zStart + 27));
    addCoinLine(coins, laneB, zStart + 24, 5, 2.0, 0.7);

    obstacles.push(makeBarrier(`highC-${zStart}-${laneC}`, 'high', laneC, zStart + 15));
    addCoinLine(coins, laneC, zStart + 12, 5, 2.0, 0.7);
    obstacles.push(makeTrain(`trainC-${zStart}-${laneC}`, laneC, zStart + 31, 0, trainColor()));

    const lateKind = rng() < 0.5 ? 'low' : 'high';
    obstacles.push(makeBarrier(`late-${zStart}-${safeLane}`, lateKind, safeLane, zStart + 40));
    addCoinLine(coins, safeLane, zStart + 10, 6, 3.0, 1.0);
  } else if (patternRoll < 0.9) {
    // Pattern 5: Twin Staggered Trains + Coin Ribbon
    obstacles.push(makeTrain(`t1-${zStart}-${laneB}`, laneB, zStart + 9, 0, trainColor()));
    obstacles.push(makeTrain(`t2-${zStart}-${laneC}`, laneC, zStart + 27, 0, trainColor()));

    if (diff > 0.25 && rng() < 0.65) {
      const gateKind = rng() < 0.5 ? 'low' : 'high';
      obstacles.push(makeBarrier(`gate-${zStart}-${safeLane}`, gateKind, safeLane, zStart + 22));
    }
    addCoinLine(coins, safeLane, zStart + 9, 5, 2.2, 1.0);
    addCoinLine(coins, safeLane, zStart + 30, 5, 2.6, 1.0);
  } else {
    // Pattern 6: Express Weaving Ribbon (oncoming express + staggered stationary obstacle + clear corridor)
    const expressSpeed = 13 + diff * 8;
    const oncomingZ0 = computeOncomingZ0(dist, zStart + 14, expressSpeed);
    obstacles.push(makeTrain(`expB-${zStart}-${laneB}`, laneB, oncomingZ0, expressSpeed, trainColor()));

    if (rng() < 0.55) {
      obstacles.push(makeTrain(`lateC-${zStart}-${laneC}`, laneC, zStart + 33, 0, trainColor()));
    } else {
      obstacles.push(makeBarrier(`lowC-${zStart}-${laneC}`, 'low', laneC, zStart + 26));
      addCoinLine(coins, laneC, zStart + 22.5, 5, 2.0, 1.1, 1.7);
    }

    // Curving coin ribbon across safeLane -> laneC early -> safeLane
    addCoinLine(coins, safeLane, zStart + 8, 9, 3.2, 1.0);
  }

  // Power-up pickup (~38% chance per chunk, placed in safeLane after obstacles)
  if (rng() < 0.38) {
    const kind = pick(rng, ['magnet', 'jetpack', 'sneakers', 'x2', 'board']);
    pickups.push({
      id: `pu-${zStart}`,
      kind,
      lane: safeLane,
      z: zStart + 47,
      y: 1.25,
      collected: false,
    });
  }

  // Fair hand-over from the previous chunk: the player is usually running in that chunk's open lane, and a
  // lane switch takes time (0.24 s, plus reacting). Each chunk picks its lanes at random, so its open lane could
  // sit two lanes away and only clear a few metres before a train closed the player's lane: at speed there was
  // no way through. So the lanes are relabelled (the patterns stay the same) until the previous open lane stays
  // clear of train bodies for a speed-scaled distance into this chunk, and so does the middle lane when the open
  // lane moves across it. Keeping the same open lane always qualifies, so a valid choice always exists.
  let openLane = safeLane;
  if (opts.prevSafe === 0 || opts.prevSafe === 1 || opts.prevSafe === 2) {
    const reach = zStart + clamp(speedAt(zStart, true) * 0.55, 12, 36);
    const firstBlock = [Infinity, Infinity, Infinity];
    for (const o of obstacles)
      if (o.kind === 'train' || o.kind === 'ramp')
        firstBlock[o.lane] = Math.min(firstBlock[o.lane], o.speed > 0 ? zStart : o.z0);
    firstBlock[safeLane] = Infinity;
    const clearAt = (lane) => firstBlock[lane] >= reach;
    const perms = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    // lanes the player may be in as this chunk starts: the last open lane, and the lane beside a gravity
    // portal that they stepped into to go round it, must stay clear long enough to cross to the open lane.
    // Any other lane that was open at the end of the last chunk (opts.prevOpen: a player dodging there)
    // must at least leave time for one lane change into a neighbour that stays clear.
    const switchNeed = clamp(speedAt(zStart) * 0.3, 6, 18);
    const fits = (strong, weak = []) =>
      perms.filter((m) => {
        // m maps a generated lane to the lane it is drawn in; inv[lane] is the generated lane drawn there
        const inv = [0, 0, 0];
        m.forEach((to, f) => (inv[to] = f));
        const open = m[safeLane];
        const escapes = (p) =>
          clearAt(inv[p]) ||
          (firstBlock[inv[p]] >= zStart + switchNeed &&
            [p - 1, p + 1].some((q) => q >= 0 && q <= 2 && clearAt(inv[q])));
        return (
          strong.every((p) => clearAt(inv[p]) && (Math.abs(open - p) < 2 || clearAt(inv[1]))) &&
          weak.every(escapes)
        );
      });
    const d = opts.prevDodge;
    const strong = d === 0 || d === 1 || d === 2 ? [opts.prevSafe, d] : [opts.prevSafe];
    const weak = (Array.isArray(opts.prevOpen) ? opts.prevOpen : []).filter((l) => !strong.includes(l));
    let ok = fits(strong, weak);
    // no way to draw this pattern that leaves every open lane an escape: try another pattern (the chunk is
    // made from rng alone, so trying again is just another draw)
    if (!ok.length && weak.length && (opts.retry || 0) < 6)
      return generateChunk(zStart, dist, rng, { ...opts, retry: (opts.retry || 0) + 1 });
    if (!ok.length) ok = fits(strong);
    if (!ok.length) ok = fits([opts.prevSafe]);
    const m = ok.find((x) => x[0] === 0 && x[1] === 1) || ok[Math.floor(rng() * ok.length)];
    if (m[0] !== 0 || m[1] !== 1) {
      for (const list of [obstacles, coins, pickups, portals]) for (const o of list) o.lane = m[o.lane];
    }
    openLane = m[safeLane];
  }

  // Barrier spacing that scales with speed. The patterns place barriers at fixed distances, tuned for the
  // starting speed: two in one lane 17 m apart, or one late in a chunk 26 m before the next chunk's first.
  // At top speed that is a third to half a second, while a jump keeps the runner in the air for 0.67 s, so
  // late in a run they could not be cleared. A barrier closer than 0.7 s of running to the one before it in
  // its lane (this chunk's, or the last ones before it: opts.lastBarrier) is left out. Leaving one out never
  // closes a lane.
  const lastBarrier = Array.isArray(opts.lastBarrier) ? opts.lastBarrier.slice() : [-1e9, -1e9, -1e9];
  {
    const minGap = speedAt(zStart) * 0.7;
    const drop = new Set();
    const bars = obstacles.filter((o) => o.kind === 'low' || o.kind === 'high').sort((a, b) => a.z0 - b.z0);
    for (const o of bars) {
      if (o.z0 - lastBarrier[o.lane] < minGap) drop.add(o);
      else lastBarrier[o.lane] = o.z1;
    }
    if (drop.size) obstacles = obstacles.filter((o) => !drop.has(o));
  }

  // Gravity Portal (~every 440 m, when not already flipped). It rolls the whole view upside down for a while,
  // so it must be a choice, not a trap: it goes in the open lane only where a lane beside it is clear of
  // everything around it (so the player can step past), and never right behind a power-up (grabbing the
  // power-up used to carry the player straight into a portal it hid).
  let dodgeLane = null;
  if (opts.spawnPortal) {
    const a = zStart + 38,
      b = zStart + CHUNK_LEN;
    const clear = (lane) =>
      lane >= 0 &&
      lane <= 2 &&
      !obstacles.some((o) => o.lane === lane && (o.speed > 0 || (o.z1 >= a && o.z0 <= b)));
    const side = [openLane - 1, openLane + 1].filter(clear);
    if (side.length) {
      dodgeLane = side[Math.floor(rng() * side.length)];
      portals.push({ id: `portal-${zStart}`, lane: openLane, z: zStart + 49, triggered: false });
      pickups.length = 0;
    }
  }

  return {
    z0: zStart,
    z1: zStart + CHUNK_LEN,
    obstacles,
    coins,
    pickups,
    portals,
    safeLane: openLane,
    dodgeLane,
    lastBarrier,
    // lanes with no standing train or ramp over the last 14 m: where a player may be as the next chunk starts
    endOpen: [0, 1, 2].filter(
      (l) =>
        !obstacles.some(
          (o) =>
            o.lane === l &&
            (o.kind === 'train' || o.kind === 'ramp') &&
            o.speed <= 0 &&
            o.z1 > zStart + CHUNK_LEN - 14 &&
            o.z0 < zStart + CHUNK_LEN,
        ),
    ),
  };
}

/**
 * Checks whether a fast moving oncoming train is closing in on the player's current lane
 * within warning distance. Returns null when clear, or { id, lane, distance, speed, timeToImpact, train }.
 */
export function upcomingTrainAlert(player, obstacles, warnDist = 68) {
  if (!player || !obstacles || player.jetpack > 0 || player.y >= TRAIN_H + 1.0) {
    return null;
  }

  let nearest = null;
  let bestDist = Infinity;

  for (const ob of obstacles) {
    if (ob.smashed || ob.kind !== 'train' || !(ob.speed > 0) || ob.lane !== player.lane) continue;
    const dz = ob.z0 - player.z;
    if (dz > 0 && dz <= warnDist && dz < bestDist) {
      bestDist = dz;
      nearest = ob;
    }
  }

  if (!nearest) return null;

  const closingSpeed = speedAt(Math.max(0, player.z), player.overdrive > 0, false) + nearest.speed;
  return {
    id: nearest.id,
    lane: nearest.lane,
    distance: bestDist,
    speed: nearest.speed,
    timeToImpact: bestDist / Math.max(1, closingSpeed),
    train: nearest,
  };
}

function handleSolidImpact(player, ob, events) {
  if (player.overdrive > 0) {
    ob.smashed = true;
    events.push({ type: 'smash', ob });
    return;
  }
  if (player.laneSwitchTimer > 0 && player.z > ob.z0 + 1.2) {
    player.lane = player.prevLane;
    events.push({ type: 'stumble', ob });
    return;
  }
  events.push({ type: player.board > 0 ? 'board_blast' : 'crash', ob });
}

/**
 * Resolves player interactions with obstacles:
 * - Ramp climbing from base, landing from above, & side-glance stumble on tall ramp sections
 * - Train rooftop support & lateral rooftop-to-rooftop transfers
 * - Low barrier jump clearance & high barrier roll (including fast-drop slam) / jump-over clearance
 * - Overdrive smash & hoverboard shield blast
 * - Accurate Close-Call detection (no double-firing, adaptive window for oncoming trains)
 */
export function resolvePlayerObstacles(player, obstacles) {
  const events = [];
  let supportY = 0;

  if (player.jetpack > 0) {
    return { supportY: 8.5, events };
  }

  const pZ0 = player.z - 0.55;
  const pZ1 = player.z + 0.55;
  const playerTop = player.y + (player.rolling ? ROLL_H : PLAYER_H);

  for (const ob of obstacles) {
    if (ob.smashed) continue;

    // 1) Last-second lane-dodge Close Call check (dodged out of ob.lane right before front impact)
    if (
      !ob.nearMissed &&
      player.laneSwitchTimer > 0 &&
      ob.lane === player.prevLane &&
      ob.lane !== player.lane
    ) {
      const leadDist = ob.speed > 0 ? 4.5 + Math.min(6.5, ob.speed * 0.22) : 4.5;
      const trailDist = ob.speed > 0 ? 3.0 + Math.min(3.0, ob.speed * 0.1) : 3.0;
      const heightRelevant =
        ob.kind === 'low'
          ? player.y < LOW_BARRIER_H + 1.4
          : ob.kind === 'high'
            ? player.y < HIGH_BARRIER_TOP + 1.2
            : ob.kind === 'ramp'
              ? player.y < TRAIN_H - 0.3 && pZ0 > ob.z0 + 2.0
              : player.y < TRAIN_H - 0.3;

      if (heightRelevant && pZ1 >= ob.z0 - leadDist && pZ0 <= ob.z0 + trailDist) {
        ob.nearMissed = true;
        events.push({ type: 'close_call', ob });
      }
    }

    if (ob.lane !== player.lane) continue;

    const zOverlap = pZ1 >= ob.z0 && pZ0 <= ob.z1;
    if (!zOverlap) continue;

    if (ob.kind === 'ramp') {
      const rampLen = ob.rampLen || RAMP_LEN;
      const rampEnd = ob.z0 + rampLen;
      if (player.z <= rampEnd) {
        const u = clamp((player.z - ob.z0) / rampLen, 0, 1);
        const rampY = u * TRAIN_H;
        const baseClimb = player.laneSwitchTimer <= 0 && rampY <= 1.35;
        const roofContinue = ob.roofed && player.laneSwitchTimer <= 0 && player.y >= rampY - 1.5;

        if (player.y >= rampY - 0.95 || baseClimb || roofContinue) {
          supportY = Math.max(supportY, rampY);
          if (!ob.roofed) {
            ob.roofed = true;
            events.push({ type: 'roof', ob });
          }
          continue;
        }
        // Hit tall ramp side while lane-switching or impacted mid-body
        if (player.overdrive > 0) {
          ob.smashed = true;
          events.push({ type: 'smash', ob });
        } else if (player.laneSwitchTimer > 0) {
          player.lane = player.prevLane;
          events.push({ type: 'stumble', ob });
        } else {
          events.push({ type: player.board > 0 ? 'board_blast' : 'crash', ob });
        }
        continue;
      }

      // Flat train roof after the ramp
      const roofSnap =
        player.vy <= 0 || player.laneSwitchTimer > 0
          ? TRAIN_H - 0.72
          : ob.roofed && player.laneSwitchTimer <= 0
            ? TRAIN_H - 1.2
            : TRAIN_H - 0.55;
      if (player.y >= roofSnap) {
        supportY = Math.max(supportY, TRAIN_H);
        if (!ob.roofed) {
          ob.roofed = true;
          events.push({ type: 'roof', ob });
        }
        continue;
      }
      handleSolidImpact(player, ob, events);
      continue;
    }

    if (ob.kind === 'train') {
      const roofSnap = player.vy <= 0 || player.laneSwitchTimer > 0 ? TRAIN_H - 0.72 : TRAIN_H - 0.55;
      if (player.y >= roofSnap) {
        supportY = Math.max(supportY, TRAIN_H);
        if (!ob.roofed) {
          ob.roofed = true;
          events.push({ type: 'roof', ob });
        }
        continue;
      }
      handleSolidImpact(player, ob, events);
      continue;
    }

    if (ob.kind === 'low') {
      if (player.y >= LOW_BARRIER_H - 0.25) {
        if (!ob.nearMissed && player.y < LOW_BARRIER_H + 1.4) {
          ob.nearMissed = true;
          events.push({ type: 'close_call', ob });
        }
        continue;
      }
      if (player.overdrive > 0) {
        ob.smashed = true;
        events.push({ type: 'smash', ob });
      } else {
        events.push({ type: player.board > 0 ? 'board_blast' : 'crash', ob });
      }
      continue;
    }

    if (ob.kind === 'high') {
      const overTop = player.y >= HIGH_BARRIER_TOP - 0.25;
      const fastDropSlam = player.rolling && player.vy <= -20 && player.y <= 0.85;
      const underBot = playerTop <= HIGH_BARRIER_BOT + 0.1 || fastDropSlam;
      if (overTop || underBot) {
        if (!ob.nearMissed && (underBot || player.y < HIGH_BARRIER_TOP + 1.6)) {
          ob.nearMissed = true;
          events.push({ type: 'close_call', ob });
        }
        continue;
      }
      if (player.overdrive > 0) {
        ob.smashed = true;
        events.push({ type: 'smash', ob });
      } else {
        events.push({ type: player.board > 0 ? 'board_blast' : 'crash', ob });
      }
      continue;
    }

    if (ob.kind === 'tall') {
      if (player.y >= HIGH_BARRIER_TOP - 0.25) continue;
      if (player.overdrive > 0) {
        ob.smashed = true;
        events.push({ type: 'smash', ob });
      } else {
        events.push({ type: player.board > 0 ? 'board_blast' : 'crash', ob });
      }
    }
  }

  return { supportY, events };
}

export function createMissions(rng = Math.random, count = 3, skip = []) {
  // `skip`: events of missions already on the list, so the same goal never shows twice
  const pool = MISSION_TEMPLATES.filter((t) => !skip.includes(t.event));
  const out = [];
  while (out.length < count && pool.length) {
    const idx = Math.floor(rng() * pool.length);
    const tpl = pool.splice(idx, 1)[0];
    const tier = Math.floor(rng() * tpl.targets.length);
    const target = tpl.targets[tier];
    out.push({
      id: `${tpl.event}-${tier}`,
      event: tpl.event,
      label: tpl.label(target),
      target,
      progress: 0,
      reward: tpl.reward + tier * 60,
      done: false,
    });
  }
  return out;
}

export function advanceMissions(missions, event, amount = 1, absolute = false) {
  const completed = [];
  for (const m of missions) {
    if (m.done || m.event !== event) continue;
    m.progress = absolute ? Math.max(m.progress, amount) : m.progress + amount;
    if (m.progress >= m.target) {
      m.progress = m.target;
      m.done = true;
      completed.push(m);
    }
  }
  return completed;
}

export function laneX(lane) {
  return LANES[clamp(lane, 0, 2)] || 0;
}
