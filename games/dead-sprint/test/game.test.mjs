import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAPS_META,
  WEAPONS,
  ZOMBIE_TYPES,
  DIFFS,
  resolveCircleAABB,
  nextRoadTarget,
  computeKnockback,
  advanceOpenWorldState,
  nearestObjective,
  compassBearing,
  evaluateEscapeOutcome,
  scoreEscapeRound,
  newCode,
  cleanCode,
  cleanName,
  fmtClock,
  mulberry,
} from '../public/js/logic.js';
import { clean } from '../public/js/store.js';

test('MAPS_META, WEAPONS, ZOMBIE_TYPES, and DIFFS define valid open-world districts', () => {
  assert.deepEqual(
    MAPS_META.map((m) => m.id),
    ['city', 'docks', 'forest'],
  );
  for (const m of MAPS_META) {
    assert.equal(m.beacons.length, 3);
    assert.ok(m.bounds.maxX - m.bounds.minX >= 140);
    assert.ok(m.bounds.maxZ - m.bounds.minZ >= 140);
    assert.ok(m.lz.x > m.bounds.minX && m.lz.x < m.bounds.maxX);
    assert.ok(m.lz.z > m.bounds.minZ && m.lz.z < m.bounds.maxZ);
    for (const b of m.beacons) {
      assert.ok(b.x > m.bounds.minX && b.x < m.bounds.maxX);
      assert.ok(b.z > m.bounds.minZ && b.z < m.bounds.maxZ);
      assert.ok(b.holdSec > 0 && b.radius >= 4);
    }
  }
  assert.ok(WEAPONS.shotgun.knockback > WEAPONS.smg.knockback);
  assert.equal(WEAPONS.shotgun.pellets, 7);
  assert.ok(WEAPONS.rifle.range >= 100 && WEAPONS.rifle.dmg > WEAPONS.smg.dmg);
  assert.equal(WEAPONS.rifle.key, '3');
  assert.equal(WEAPONS.cryo.key, 'g');
  assert.ok(ZOMBIE_TYPES.brute.kbResist < ZOMBIE_TYPES.runner.kbResist);
  assert.ok(DIFFS.hard.zSpd > DIFFS.easy.zSpd);
  assert.ok(DIFFS.hard.maxZ > DIFFS.easy.maxZ);
});

test('resolveCircleAABB enforces 2D bounds, building collision, ramp climb, and solid ramp underside', () => {
  const building = [{ minX: -6, maxX: 6, minZ: -6, maxZ: 6, topY: 3.6, active: true }];
  const bounds = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 };
  const ramps = [{ minX: -2.4, maxX: 2.4, minZ: 6, maxZ: 15, y0: 3.6, y1: 0, axis: 'z' }];

  // Ground-level player is pushed outside building face
  const blocked = resolveCircleAABB(0, 5.8, 0.45, building, bounds, 0, ramps);
  assert.ok(blocked.z >= 6.44, `expected push out past z=6.45, got ${blocked.z}`);

  // Walking halfway up ramp raises floorY to 1.8m
  const midRamp = resolveCircleAABB(0, 10.5, 0.45, building, bounds, 1.4, ramps);
  assert.ok(Math.abs(midRamp.floorY - 1.8) < 0.05, `expected mid ramp ~1.8, got ${midRamp.floorY}`);

  // Approaching high end of ramp from ground level (y=0) pushes player out instead of trapping underneath!
  const underTrap = resolveCircleAABB(-2.2, 7.2, 0.45, building, bounds, 0, ramps);
  assert.ok(underTrap.x <= -2.4, `expected push outside high ramp edge, got x=${underTrap.x}`);

  // Stepping from top of ramp onto rooftop keeps player on top without push-out
  const roof = resolveCircleAABB(0, 4.5, 0.45, building, bounds, 3.6, ramps);
  assert.equal(roof.z, 4.5);
  assert.equal(roof.floorY, 3.6);

  // 2D world bounds clamp
  const clamped = resolveCircleAABB(120, -110, 0.5, [], bounds, 0, []);
  assert.equal(clamped.x, 79.5);
  assert.equal(clamped.z, -79.5);
});

test('nextRoadTarget routes across open avenues for distant cross-block goals', () => {
  const near = nextRoadTarget(0, 10, 8, 12);
  assert.deepEqual(near, { x: 8, z: 12 });

  const across = nextRoadTarget(0, 58, -48, 12);
  assert.equal(across.x, 0);
  assert.equal(across.z, 0);
});

test('computeKnockback scales with impulse, kbResist, and frozen multiplier', () => {
  const runnerKb = computeKnockback({ impulse: 12, kbResist: 1.0, dirX: 0, dirZ: 1 });
  const bruteKb = computeKnockback({ impulse: 12, kbResist: 0.35, dirX: 0, dirZ: 1 });
  const frozenKb = computeKnockback({ impulse: 12, kbResist: 1.0, dirX: 0, dirZ: 1, frozen: true });
  assert.equal(runnerKb.vz, 12);
  assert.ok(Math.abs(bruteKb.vz - 4.2) < 1e-6);
  assert.ok(frozenKb.vz < runnerKb.vz);
});

test('advanceOpenWorldState supports arbitrary beacon order -> extract -> over', () => {
  const beacons = MAPS_META[0].beacons.map((b) => ({ ...b, progress: 0, state: 'idle' }));
  let st = advanceOpenWorldState({ phase: 'start', timer: 1.0, beacons, dt: 1.2 });
  assert.equal(st.phase, 'roam');
  assert.deepEqual(st.events, ['horde_released']);

  st = advanceOpenWorldState({
    phase: st.phase,
    timer: st.timer,
    beacons: st.beacons,
    triggeringIds: [2],
    nearIds: [2],
    dt: 2.0,
  });
  assert.equal(st.beacons[2].state, 'charging');
  assert.equal(st.beacons[2].progress, 2.0);
  assert.equal(st.events[0].type, 'beacon_started');
  assert.equal(st.events[0].id, 2);

  st = advanceOpenWorldState({
    phase: st.phase,
    timer: st.timer,
    beacons: st.beacons,
    triggeringIds: [],
    nearIds: [],
    dt: 20.0,
  });
  assert.equal(st.beacons[2].state, 'online');
  assert.equal(st.events[0].type, 'beacon_online');
  assert.equal(st.phase, 'roam');

  st = advanceOpenWorldState({
    phase: st.phase,
    timer: st.timer,
    beacons: st.beacons,
    triggeringIds: [0, 1],
    nearIds: [0, 1],
    dt: 9.0,
  });
  assert.ok(st.beacons.every((b) => b.state === 'online'));
  assert.equal(st.phase, 'extract');
  assert.equal(st.timer, 32.0);
  assert.ok(st.events.includes('extract_started'));

  st = advanceOpenWorldState({
    phase: st.phase,
    timer: 0.4,
    beacons: st.beacons,
    dt: 0.6,
  });
  assert.equal(st.phase, 'over');
  assert.deepEqual(st.events, ['chopper_departed']);
});

test('nearestObjective and compassBearing guide open-world navigation', () => {
  const m = MAPS_META[0];
  const beacons = m.beacons.map((b) => ({ ...b, progress: 0, state: 'idle' }));
  const n1 = nearestObjective({ x: -45, z: 10, beacons, lz: m.lz, phase: 'roam' });
  assert.equal(n1.kind, 'beacon');
  assert.equal(n1.id, 0);

  beacons[1].state = 'charging';
  const n2 = nearestObjective({ x: 35, z: 14, beacons, lz: m.lz, phase: 'roam' });
  assert.equal(n2.id, 1);

  const lzObj = nearestObjective({ x: 0, z: 0, beacons, lz: m.lz, phase: 'extract' });
  assert.equal(lzObj.kind, 'lz');

  assert.equal(compassBearing(0, 0, 0, -50).cardinal, 'N');
  assert.equal(compassBearing(0, 0, 40, -40).cardinal, 'NE');
  assert.equal(compassBearing(0, 0, 50, 0).cardinal, 'E');
  assert.equal(compassBearing(0, 0, -30, 30).cardinal, 'SW');
  assert.equal(compassBearing(0, 0, 0, -50).dist, 50);
});

test('evaluateEscapeOutcome and scoreEscapeRound handle win, loss, and zombie scoring', () => {
  assert.equal(evaluateEscapeOutcome({ aliveHumans: 3, extractedHumans: 0, stagePhase: 'roam' }).over, false);
  assert.equal(
    evaluateEscapeOutcome({ aliveHumans: 0, extractedHumans: 0, stagePhase: 'roam' }).winner,
    'zombies',
  );
  assert.equal(
    evaluateEscapeOutcome({ aliveHumans: 0, extractedHumans: 2, stagePhase: 'extract' }).winner,
    'humans',
  );
  assert.equal(
    evaluateEscapeOutcome({ aliveHumans: 2, extractedHumans: 0, stagePhase: 'over' }).winner,
    'zombies',
  );
  assert.equal(
    evaluateEscapeOutcome({ aliveHumans: 1, extractedHumans: 1, stagePhase: 'over' }).winner,
    'humans',
  );

  const hWin = scoreEscapeRound({
    role: 'human',
    escaped: true,
    kills: 6,
    beaconsOnline: 3,
    survivedSec: 90,
  });
  assert.equal(hWin.rank, 'Evac Legend');
  const zWin = scoreEscapeRound({ role: 'zombie', infections: 3, dmgDealt: 120, survivedSec: 40 });
  assert.equal(zWin.rank, 'Alpha Stalker');
  assert.ok(hWin.points > 1200 && zWin.points > 1000);
});

test('room code, name sanitization, and clock formatting', () => {
  assert.match(newCode(mulberry(7)), /^[A-Z0-9]{5}$/);
  assert.equal(cleanCode('ze-99!a'), 'ZE99A');
  assert.equal(cleanName('  <Runner*1>  '), 'Runner1');
  assert.equal(fmtClock(125.2), '2:06');
});

test('clean() repairs old or damaged saves', () => {
  const fresh = clean(null);
  assert.equal(fresh.name, 'Runner');
  for (const bad of [5, 'x', [], { name: 7, settings: null, stats: 'no' }])
    assert.deepEqual(clean(bad), fresh);
  const j = clean({
    v: 1,
    name: 'Zed',
    settings: { sound: 9, sens: 'fast' },
    stats: { runs: 900, escapes: -4, kills: 2.7, bestScore: null },
  });
  assert.equal(j.name, 'Zed');
  assert.deepEqual(j.settings, { sound: 1, sens: 1 });
  assert.deepEqual(j.stats, { runs: 900, escapes: 0, kills: 2, infections: 0, bestScore: 0 });
  // the first version's runaway counters are wiped once; a checked save is left alone
  assert.equal(clean({ stats: { runs: 900 } }).stats.runs, 0);
  assert.equal(clean(clean({ v: 1, stats: { runs: 900 } })).stats.runs, 900);
});
