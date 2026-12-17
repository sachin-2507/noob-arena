import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_SPEED,
  MAX_SPEED,
  JUMP_VEL,
  SNEAKER_JUMP_VEL,
  TRAIN_H,
  TRAIN_LEN,
  RAMP_LEN,
  LOW_BARRIER_H,
  HIGH_BARRIER_BOT,
  HIGH_BARRIER_TOP,
  CHUNK_LEN,
  COYOTE_DUR,
  MAX_UPGRADE_LVL,
} from '../public/js/data.js';
import {
  speedAt,
  biomeAt,
  upgradeCost,
  powerDuration,
  tickCoyote,
  canJump,
  consumeJump,
  generateChunk,
  generateJetpackCoins,
  upcomingTrainAlert,
  resolvePlayerObstacles,
  createMissions,
  advanceMissions,
} from '../public/js/rules.js';

function makeRng(seed = 123456) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function basePlayer(overrides = {}) {
  return {
    z: 20,
    y: 0,
    vy: 0,
    lane: 1,
    prevLane: 1,
    laneSwitchTimer: 0,
    onGround: true,
    coyoteTimer: 0,
    rolling: false,
    rollTimer: 0,
    overdrive: 0,
    jetpack: 0,
    board: 0,
    ...overrides,
  };
}

test('speedAt ramps smoothly and boosts during overdrive and jetpack', () => {
  assert.equal(speedAt(0), BASE_SPEED);
  assert.ok(speedAt(1200) > BASE_SPEED && speedAt(1200) < MAX_SPEED);
  assert.equal(speedAt(3000), MAX_SPEED);
  assert.equal(speedAt(0, true, false), BASE_SPEED + 10);
  assert.equal(speedAt(0, false, true), BASE_SPEED + 14);
});

test('biomeAt cycles through Sunset Yards, Neon Subway and Sky Bridge', () => {
  assert.equal(biomeAt(100).current.id, 'sunset');
  assert.equal(biomeAt(800).current.id, 'neon');
  assert.equal(biomeAt(1600).current.id, 'sky');
  assert.equal(biomeAt(2300).current.id, 'sunset');
});

test('coyote time allows edge jumps within COYOTE_DUR and expires cleanly', () => {
  assert.equal(COYOTE_DUR, 0.09);
  const p = basePlayer({ onGround: true });
  tickCoyote(p, 0.016);
  assert.equal(p.coyoteTimer, COYOTE_DUR);
  assert.equal(canJump(p), true);

  // Step off train roof
  p.onGround = false;
  tickCoyote(p, 0.05);
  assert.ok(p.coyoteTimer > 0 && p.coyoteTimer < COYOTE_DUR);
  assert.equal(canJump(p), true);

  // Jump succeeds using coyote time and resets timer
  assert.equal(consumeJump(p, false), true);
  assert.equal(p.vy, JUMP_VEL);
  assert.equal(p.coyoteTimer, 0);
  assert.equal(canJump(p), false);

  // Expired coyote window rejects jump
  const late = basePlayer({ onGround: false, coyoteTimer: COYOTE_DUR });
  tickCoyote(late, 0.1);
  assert.equal(late.coyoteTimer, 0);
  assert.equal(canJump(late), false);
  assert.equal(consumeJump(late, true), false);

  // Super sneakers jump velocity
  const snk = basePlayer({ onGround: false, coyoteTimer: 0.04 });
  assert.equal(consumeJump(snk, true), true);
  assert.equal(snk.vy, SNEAKER_JUMP_VEL);
});

test('chunk generator never blocks all 3 lanes with non-jumpable trains at the same Z', () => {
  const rng = makeRng(42);
  for (let i = 0; i < 120; i++) {
    const dist = i * CHUNK_LEN;
    const ch = generateChunk(dist, dist, rng, { spawnPortal: i % 8 === 0 });
    for (let z = ch.z0 + 2; z < ch.z1; z += 1.5) {
      let solidTrains = 0;
      for (let lane = 0; lane < 3; lane++) {
        const hit = ch.obstacles.find((o) => o.lane === lane && o.kind === 'train' && z >= o.z0 && z <= o.z1);
        if (hit) solidTrains++;
      }
      assert.ok(solidTrains < 3, `chunk ${i} at z=${z} blocked all 3 lanes with trains`);
    }
  }
});

test('time-stepped oncoming-train fairness simulation over 200 chunks has zero 3-lane convergence', () => {
  for (const seed of [101, 2026, 99991]) {
    const rng = makeRng(seed);
    let zNext = 48;
    let obstacles = [];
    const player = basePlayer({ z: 0 });
    const dt = 1 / 60;
    let chunksGenerated = 0;

    while (chunksGenerated < 200) {
      while (zNext < player.z + CHUNK_LEN * 2.4 && chunksGenerated < 200) {
        const ch = generateChunk(zNext, player.z, rng, { spawnPortal: chunksGenerated % 8 === 0 });
        obstacles.push(...ch.obstacles);
        zNext = ch.z1;
        chunksGenerated++;
      }

      const spd = speedAt(player.z);
      player.z += spd * dt;
      for (const ob of obstacles) {
        if (ob.speed > 0) {
          ob.z0 -= ob.speed * dt;
          ob.z1 -= ob.speed * dt;
        }
      }

      // Check across player hitbox Z that oncoming trains never converge with 2 stationary obstacles
      // and all 3 lanes are never simultaneously blocked by solid trains.
      const pZ0 = player.z - 0.55;
      const pZ1 = player.z + 0.55;
      const laneMoving = [false, false, false];
      const laneStationary = [false, false, false];
      const laneSolidTrain = [false, false, false];

      for (const ob of obstacles) {
        if (pZ1 >= ob.z0 && pZ0 <= ob.z1) {
          if (ob.speed > 0) laneMoving[ob.lane] = true;
          else laneStationary[ob.lane] = true;
          if (ob.kind === 'train') laneSolidTrain[ob.lane] = true;
        }
      }

      const solidCount = laneSolidTrain.filter(Boolean).length;
      assert.ok(solidCount < 3, `seed ${seed}: 3 solid trains overlapped player at z=${player.z.toFixed(1)}`);

      const hasMoving = laneMoving.some(Boolean);
      if (hasMoving) {
        const occupiedLanes = [0, 1, 2].filter((l) => laneMoving[l] || laneStationary[l]).length;
        assert.ok(
          occupiedLanes < 3,
          `seed ${seed}: oncoming train converged with 2 stationary obstacles at z=${player.z.toFixed(1)}`,
        );
      }

      if (obstacles.length > 60) {
        const cutoff = player.z - 30;
        obstacles = obstacles.filter((o) => o.z1 > cutoff);
      }
    }
  }
});

test('low barrier is cleared by jumping and crashes if not jumping', () => {
  const ob = { id: 'low1', kind: 'low', lane: 1, z0: 19.5, z1: 20.7 };
  const hit = resolvePlayerObstacles(basePlayer({ y: 0 }), [ob]);
  assert.equal(hit.events[0]?.type, 'crash');

  const cleared = resolvePlayerObstacles(basePlayer({ y: LOW_BARRIER_H }), [{ ...ob }]);
  assert.equal(cleared.events[0]?.type, 'close_call');
});

test('high barrier is cleared by rolling, fast-drop slamming, or jumping over top', () => {
  const ob = { id: 'high1', kind: 'high', lane: 1, z0: 19.5, z1: 20.7 };
  const hit = resolvePlayerObstacles(basePlayer({ y: 0, rolling: false }), [ob]);
  assert.equal(hit.events[0]?.type, 'crash');

  const rolled = resolvePlayerObstacles(basePlayer({ y: 0, rolling: true }), [{ ...ob }]);
  assert.equal(rolled.events[0]?.type, 'close_call');

  const fastDropSlam = resolvePlayerObstacles(basePlayer({ y: 0.75, vy: -38, rolling: true }), [{ ...ob }]);
  assert.equal(fastDropSlam.events[0]?.type, 'close_call');

  const over = resolvePlayerObstacles(basePlayer({ y: HIGH_BARRIER_TOP }), [{ ...ob }]);
  assert.equal(over.events[0]?.type, 'close_call');
  assert.ok(HIGH_BARRIER_BOT > 1.0);
});

test('ramp climbing, landing from above, roof transition, and side stumble work accurately', () => {
  const mkRamp = () => ({
    id: 'r1',
    kind: 'ramp',
    lane: 1,
    z0: 10,
    rampLen: RAMP_LEN,
    z1: 10 + RAMP_LEN + TRAIN_LEN,
  });

  // Smooth climb from base (even on a steep step)
  const baseStep = resolvePlayerObstacles(basePlayer({ z: 12.2, y: 0 }), [mkRamp()]);
  assert.ok(baseStep.supportY > 0.8);
  assert.equal(baseStep.events[0]?.type, 'roof');

  // Mid-ramp climb
  const midRamp = resolvePlayerObstacles(basePlayer({ z: 10 + RAMP_LEN * 0.5, y: 1.4 }), [mkRamp()]);
  assert.ok(Math.abs(midRamp.supportY - TRAIN_H * 0.5) < 0.05);
  assert.equal(midRamp.events[0]?.type, 'roof');

  // Landing onto ramp from above
  const fromAbove = resolvePlayerObstacles(basePlayer({ z: 10 + RAMP_LEN * 0.6, y: 2.8, vy: -8 }), [
    mkRamp(),
  ]);
  assert.ok(Math.abs(fromAbove.supportY - TRAIN_H * 0.6) < 0.05);

  // Seamless flat roof after rampEnd
  const onRoof = resolvePlayerObstacles(basePlayer({ z: 24, y: TRAIN_H }), [mkRamp()]);
  assert.equal(onRoof.supportY, TRAIN_H);

  // Side-glance stumble when switching sideways into tall ramp mid-body
  const sideRamp = basePlayer({
    z: 10 + RAMP_LEN * 0.75,
    y: 0,
    lane: 1,
    prevLane: 0,
    laneSwitchTimer: 0.2,
  });
  const stumbleRes = resolvePlayerObstacles(sideRamp, [mkRamp()]);
  assert.equal(stumbleRes.events[0]?.type, 'stumble');
  assert.equal(sideRamp.lane, 0);
});

test('lateral rooftop-to-rooftop jump lands cleanly without crash or stumble', () => {
  const trainB = { id: 'tb', kind: 'train', lane: 2, z0: 12, z1: 30, speed: 0 };
  // Jumping slightly above or descending onto adjacent roof during lane switch
  const p = basePlayer({
    z: 20,
    y: TRAIN_H - 0.6,
    vy: -5,
    lane: 2,
    prevLane: 1,
    laneSwitchTimer: 0.16,
  });
  const res = resolvePlayerObstacles(p, [trainB]);
  assert.equal(res.supportY, TRAIN_H);
  assert.equal(res.events[0]?.type, 'roof');
  assert.equal(p.lane, 2);
});

test('side lane-switch into train side mid-body triggers stumble and bounces back instead of crash', () => {
  const train = { id: 't1', kind: 'train', lane: 2, z0: 10, z1: 28 };
  const p = basePlayer({ z: 16, y: 0, lane: 2, prevLane: 1, laneSwitchTimer: 0.2 });
  const res = resolvePlayerObstacles(p, [train]);
  assert.equal(res.events[0]?.type, 'stumble');
  assert.equal(p.lane, 1);
});

test('close_call fires once per obstacle, adapts to oncoming trains, and ignores roof-height passes', () => {
  // Stationary train close dodge
  const train = { id: 't2', kind: 'train', lane: 1, z0: 21, z1: 39, speed: 0 };
  const p = basePlayer({ z: 18, lane: 2, prevLane: 1, laneSwitchTimer: 0.18 });
  const r1 = resolvePlayerObstacles(p, [train]);
  const r2 = resolvePlayerObstacles(p, [train]);
  assert.equal(r1.events.filter((e) => e.type === 'close_call').length, 1);
  assert.equal(r2.events.filter((e) => e.type === 'close_call').length, 0);

  // Oncoming express train dodge at 7.5m lead distance
  const express = { id: 'exp1', kind: 'train', lane: 1, z0: 28, z1: 46, speed: 22 };
  const pExp = basePlayer({ z: 20, lane: 0, prevLane: 1, laneSwitchTimer: 0.18 });
  const expRes = resolvePlayerObstacles(pExp, [express]);
  assert.equal(expRes.events.filter((e) => e.type === 'close_call').length, 1);

  // Switching lanes while already on roof height does NOT falsely fire close_call
  const roofSwitch = basePlayer({ z: 20, y: TRAIN_H, lane: 0, prevLane: 1, laneSwitchTimer: 0.2 });
  const lowTrain = { id: 't3', kind: 'train', lane: 1, z0: 21, z1: 39, speed: 0 };
  const roofRes = resolvePlayerObstacles(roofSwitch, [lowTrain]);
  assert.equal(roofRes.events.filter((e) => e.type === 'close_call').length, 0);
});

test('upcomingTrainAlert detects approaching express train in current lane only', () => {
  const oncoming = { id: 'exp-a', kind: 'train', lane: 1, z0: 70, z1: 88, speed: 20 };
  const stationary = { id: 'st-a', kind: 'train', lane: 1, z0: 40, z1: 58, speed: 0 };
  const otherLane = { id: 'exp-b', kind: 'train', lane: 2, z0: 45, z1: 63, speed: 20 };

  const alert = upcomingTrainAlert(basePlayer({ z: 20, lane: 1 }), [stationary, otherLane, oncoming]);
  assert.ok(alert);
  assert.equal(alert.id, 'exp-a');
  assert.equal(alert.lane, 1);
  assert.equal(alert.distance, 50);
  assert.ok(alert.timeToImpact > 0);

  // No alert in different lane, too far, behind, or during jetpack
  assert.equal(upcomingTrainAlert(basePlayer({ z: 20, lane: 0 }), [oncoming]), null);
  assert.equal(upcomingTrainAlert(basePlayer({ z: 0, lane: 1 }), [oncoming], 50), null);
  assert.equal(upcomingTrainAlert(basePlayer({ z: 20, lane: 1, jetpack: 3 }), [oncoming]), null);
});

test('generateJetpackCoins spawns high-altitude y=8.5 curving coin streams', () => {
  const coins = generateJetpackCoins(100, 20);
  assert.equal(coins.length, 20);
  const lanesSeen = new Set();
  for (let i = 0; i < coins.length; i++) {
    const c = coins[i];
    assert.equal(c.y, 8.5);
    assert.equal(c.collected, false);
    assert.ok(c.lane >= 0 && c.lane <= 2);
    lanesSeen.add(c.lane);
    if (i > 0) assert.ok(c.z > coins[i - 1].z);
  }
  assert.equal(lanesSeen.size, 3);
  assert.deepEqual(generateJetpackCoins(50, 0), []);
});

test('overdrive smashes obstacles and hoverboard triggers board_blast', () => {
  const train = { id: 't3', kind: 'train', lane: 1, z0: 15, z1: 33 };
  const od = resolvePlayerObstacles(basePlayer({ z: 20, overdrive: 4 }), [train]);
  assert.equal(od.events[0]?.type, 'smash');
  assert.equal(train.smashed, true);

  const train2 = { id: 't4', kind: 'train', lane: 1, z0: 15, z1: 33 };
  const brd = resolvePlayerObstacles(basePlayer({ z: 20, board: 8 }), [train2]);
  assert.equal(brd.events[0]?.type, 'board_blast');
});

test('upgrades and missions scale and complete properly', () => {
  assert.equal(upgradeCost(1), 150);
  assert.equal(upgradeCost(MAX_UPGRADE_LVL), Infinity);
  assert.ok(powerDuration('magnet', 5) > powerDuration('magnet', 1));

  const missions = createMissions(makeRng(7), 3);
  assert.equal(missions.length, 3);
  const first = missions[0];
  const done = advanceMissions(missions, first.event, first.target, true);
  assert.equal(done.length, 1);
  assert.equal(first.done, true);
});

test('chained chunks always leave a lane the runner can reach in time, even in overdrive', () => {
  // The lane-switch model: moving one lane takes ~0.24 s (15 frames at 60 fps); the runner can be in a lane
  // only if it was there already, or switched in from a reachable neighbour with this lane open meanwhile.
  // Barriers can be jumped or rolled and ramps run up, so only train bodies close a lane here.
  const K = 15,
    dt = 1 / 60;
  for (let seed = 1; seed <= 40; seed++) {
    const rng = makeRng(seed),
      play = makeRng(seed * 7919);
    let zNext = 48,
      obstacles = [],
      pz = 0,
      od = 0,
      chunks = 0,
      prevSafe = 1,
      prevDodge = null,
      lastBarrier = null,
      prevOpen = null,
      reach = [true, true, true];
    const hist = [],
      reachHist = [];
    while (chunks < 100) {
      while (zNext < pz + CHUNK_LEN * 2.4) {
        const ch = generateChunk(zNext, pz, rng, {
          spawnPortal: chunks % 6 === 0,
          prevSafe,
          prevDodge,
          lastBarrier,
          prevOpen,
        });
        lastBarrier = ch.lastBarrier;
        prevOpen = ch.endOpen;
        for (const pt of ch.portals) {
          assert.ok(
            ch.dodgeLane !== null && Math.abs(ch.dodgeLane - pt.lane) === 1,
            'portal has a lane beside it',
          );
          assert.equal(ch.pickups.length, 0, 'no power-up right in front of a portal');
        }
        prevSafe = ch.safeLane;
        prevDodge = ch.dodgeLane;
        obstacles.push(...ch.obstacles);
        zNext = ch.z1;
        chunks++;
      }
      if (od <= 0 && play() < 0.004) od = 7.5;
      od = Math.max(0, od - dt);
      pz += speedAt(pz, od > 0) * dt;
      for (const o of obstacles)
        if (o.speed > 0) {
          o.z0 -= o.speed * dt;
          o.z1 -= o.speed * dt;
        }
      const free = [0, 1, 2].map(
        (l) =>
          !obstacles.some((o) => o.lane === l && o.kind === 'train' && pz + 0.6 >= o.z0 && pz - 0.6 <= o.z1),
      );
      hist.push(free);
      const n = hist.length;
      reach = [0, 1, 2].map((l) => {
        if (!free[l]) return false;
        if (reach[l]) return true;
        if (n <= K) return false;
        return [l - 1, l + 1].some(
          (m) => m >= 0 && m <= 2 && reachHist[n - 1 - K][m] && hist.slice(n - K, n).every((f) => f[l]),
        );
      });
      reachHist.push(reach);
      assert.ok(reach.some(Boolean), `seed ${seed}: no reachable lane at z=${pz.toFixed(1)}`);
      if (obstacles.length > 80) obstacles = obstacles.filter((o) => o.z1 > pz - 40);
    }
  }
});

test('barriers in one lane stay at least 0.7 s of running apart, across chunks, at any speed', () => {
  for (const startDist of [0, 2500, 6000]) {
    const rng = makeRng(startDist + 11);
    let z = 48 + startDist,
      lastBarrier = null,
      prevSafe = 1,
      prevOpen = null;
    const last = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 200; i++) {
      const ch = generateChunk(z, z - 40, rng, { prevSafe, lastBarrier, prevOpen });
      const gap = speedAt(z) * 0.7;
      const bars = ch.obstacles
        .filter((o) => o.kind === 'low' || o.kind === 'high')
        .sort((a, b) => a.z0 - b.z0);
      for (const o of bars) {
        assert.ok(o.z0 - last[o.lane] >= gap - 1e-6, `barriers ${(o.z0 - last[o.lane]).toFixed(1)} m apart`);
        last[o.lane] = o.z1;
      }
      lastBarrier = ch.lastBarrier;
      prevSafe = ch.safeLane;
      prevOpen = ch.endOpen;
      z = ch.z1;
    }
  }
});
