import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hexToRgb,
  rgbToHex,
  rgbToHsv,
  hsvToRgb,
  colorDistance,
  blendScore,
  aiDetectChance,
  resolveCircleAABB,
  dampAngle,
  POSES,
  BODY_TYPES,
  MODES,
  MAPS_META,
  newCode,
  cleanCode,
  cleanName,
  scoreRound,
  mulberry,
  canChameleonEdit,
  evaluateRoundOutcome,
  resolveShotAmmo,
  overlookTick,
  shuffle,
} from '../public/js/logic.js';
import { clean } from '../public/js/store.js';

test('hexToRgb and rgbToHex round-trip cleanly', () => {
  for (const hex of ['#000000', '#ffffff', '#ff4f79', '#23e5ff', '#1b2c3d']) {
    const rgb = hexToRgb(hex);
    assert.equal(rgbToHex(rgb[0], rgb[1], rgb[2]), hex);
  }
  assert.deepEqual(hexToRgb('#f0a'), [255, 0, 170]);
});

test('colorDistance is 0 for identical and near 1 for black vs white', () => {
  assert.equal(colorDistance([120, 80, 200], [120, 80, 200]), 0);
  const bw = colorDistance([0, 0, 0], [255, 255, 255]);
  assert.ok(bw > 0.99 && bw <= 1, `expected black-white distance near 1, got ${bw}`);
  const similar = colorDistance([200, 100, 100], [208, 104, 96]);
  assert.ok(similar < 0.08, `expected similar colors close, got ${similar}`);
});

test('blendScore rewards exact match & stillness and penalizes mismatch & motion', () => {
  const high = blendScore({
    bodyRgb: [40, 160, 220],
    bgRgb: [40, 160, 220],
    bodyRough: 0.7,
    bgRough: 0.7,
    bodyMetal: 0,
    bgMetal: 0,
    speed: 0,
    compactness: 0.98,
  });
  assert.ok(high >= 90, `perfect camo should score >= 90, got ${high}`);

  const low = blendScore({
    bodyRgb: [245, 245, 245],
    bgRgb: [15, 18, 35],
    bodyRough: 0.85,
    bgRough: 0.1,
    bodyMetal: 0,
    bgMetal: 0.9,
    speed: 0,
    compactness: 0.7,
  });
  assert.ok(low <= 35, `white vs dark neon should score <= 35, got ${low}`);

  const moving = blendScore({
    bodyRgb: [40, 160, 220],
    bgRgb: [40, 160, 220],
    bodyRough: 0.7,
    bgRough: 0.7,
    bodyMetal: 0,
    bgMetal: 0,
    speed: 6,
    compactness: 0.98,
  });
  assert.ok(moving < high - 30, `moving should sharply penalize blend (${moving} vs ${high})`);

  const roughMismatch = blendScore({
    bodyRgb: [40, 160, 220],
    bgRgb: [40, 160, 220],
    bodyRough: 0.95,
    bgRough: 0.05,
    bodyMetal: 0,
    bgMetal: 1,
    speed: 0,
    compactness: 0.98,
  });
  assert.ok(roughMismatch < high - 12, `finish mismatch should lower blend (${roughMismatch} vs ${high})`);
});

test('aiDetectChance scales with visibility, proximity, and movement', () => {
  const stealth = aiDetectChance({ blend: 92, dist: 14, maxDist: 20, moving: false, dt: 0.5 });
  const obvious = aiDetectChance({ blend: 20, dist: 4, maxDist: 20, moving: false, dt: 0.5 });
  const running = aiDetectChance({ blend: 92, dist: 14, maxDist: 20, moving: true, dt: 0.5 });
  assert.ok(stealth > 0 && stealth < 0.03, `well-hidden far player should barely build: ${stealth}`);
  assert.ok(obvious > stealth * 20, `obvious close player should spike: ${obvious} vs ${stealth}`);
  assert.ok(running > stealth * 2.5, `moving should increase suspicion: ${running} vs ${stealth}`);
  assert.equal(aiDetectChance({ blend: 0, dist: 25, maxDist: 20, moving: true, dt: 1 }), 0);
});

test('resolveCircleAABB pushes out of boxes, supports standing on topY, and clamps bounds', () => {
  const boxes = [{ minX: -2, maxX: 2, minZ: -2, maxZ: 2, topY: 1.5 }];
  const out = resolveCircleAABB(1.7, 0, 0.5, boxes, { x: 10, z: 10 }, 0);
  assert.ok(out.x >= 2.49, `should push right of box edge, got ${out.x}`);
  assert.equal(out.floorY, 0);

  // Standing above topY lets the player stand on top instead of pushing out
  const onTop = resolveCircleAABB(0.2, 0.1, 0.5, boxes, { x: 10, z: 10 }, 1.6);
  assert.equal(onTop.floorY, 1.5);
  assert.ok(Math.abs(onTop.x - 0.2) < 1e-6);

  const clamped = resolveCircleAABB(15, -20, 0.6, [], { x: 10, z: 10 });
  assert.ok(Math.abs(clamped.x - 9.4) < 1e-6);
  assert.ok(Math.abs(clamped.z - -9.4) < 1e-6);
});

test('dampAngle wraps cleanly across ±π without spinning the long way', () => {
  const res = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.05);
  // Stepping from +3.04 toward -3.04 should cross +π (~3.14) upward, not plunge toward 0
  assert.ok(res > Math.PI - 0.1 && res < Math.PI + 0.15, `expected short wrap near +π, got ${res}`);
});

test('rgbToHsv and hsvToRgb round-trip across primaries and grays', () => {
  for (const rgb of [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
    [0, 255, 255],
    [255, 0, 255],
    [200, 120, 40],
    [128, 128, 128],
    [0, 0, 0],
    [255, 255, 255],
  ]) {
    const hsv = rgbToHsv(rgb[0], rgb[1], rgb[2]);
    const back = hsvToRgb(hsv.h, hsv.s, hsv.v);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(back[i] - rgb[i]) <= 3, `RGB ${rgb} -> HSV ${JSON.stringify(hsv)} -> ${back}`);
    }
  }
});

test('POSES, BODY_TYPES, MODES, and MAPS_META integrity', () => {
  assert.equal(POSES.length, 12);
  const ids = new Set(POSES.map((p) => p.id));
  assert.equal(ids.size, 12);
  for (const p of POSES) {
    assert.ok(p.name && p.key);
    assert.ok(p.compactness >= 0.5 && p.compactness <= 1);
    for (const k of ['torsoRot', 'headRot', 'lArm', 'rArm', 'lLeg', 'rLeg']) {
      assert.equal(p[k].length, 3);
    }
  }
  assert.deepEqual(
    BODY_TYPES.map((b) => b.id),
    ['standard', 'cube', 'chubby'],
  );
  assert.deepEqual(
    MODES.map((m) => m.id),
    ['classic', 'infection', 'double', 'chicken'],
  );
  assert.deepEqual(
    MAPS_META.map((m) => m.id),
    ['manor', 'office', 'drain', 'toyloft'],
  );
  for (const m of MAPS_META) {
    assert.ok(m.ceilingY >= 4.2 && m.ceilingY <= 5.5);
    assert.equal(m.hideTime, 90);
  }
});

test('room code, name sanitization, and round scoring', () => {
  const code = newCode(mulberry(42));
  assert.match(code, /^[A-Z0-9]{5}$/);
  assert.equal(cleanCode('ab-12!cd'), 'AB12CD');
  assert.equal(cleanName('  <Chroma*123>  '), 'Chroma123');

  const winHider = scoreRound({ role: 'chameleon', caught: false, survivedSec: 120, maxBlend: 92 });
  const caughtHider = scoreRound({ role: 'chameleon', caught: true, survivedSec: 20, maxBlend: 30 });
  assert.ok(winHider.points > caughtHider.points);
  assert.equal(winHider.rank, 'Master Mimic');

  const winHunter = scoreRound({ role: 'hunter', catches: 4, totalHiders: 4, timeLeft: 50 });
  assert.equal(winHunter.rank, 'Eagle Eye');

  const tauntHider = scoreRound({
    role: 'chameleon',
    caught: false,
    survivedSec: 120,
    maxBlend: 92,
    taunts: 2,
  });
  assert.equal(tauntHider.points, winHider.points + 70);

  const failedHunter = scoreRound({
    role: 'hunter',
    catches: 1,
    totalHiders: 4,
    timeLeft: 80,
    hunterFailed: true,
  });
  assert.equal(failedHunter.rank, 'Trigger Happy');
});

test('canChameleonEdit allows free Hunt movement by default unless freezeOnHunt is set', () => {
  assert.equal(canChameleonEdit('hide', false), true);
  assert.equal(canChameleonEdit('hunt', false), true);
  assert.equal(canChameleonEdit('hunt', false, true), false);
  assert.equal(canChameleonEdit('hunt', true, true), true);
  assert.equal(canChameleonEdit('explore', true), true);
});

test('resolveShotAmmo enforces miss -1, hit +1, fleeing 0-cost, and unlimited', () => {
  assert.deepEqual(resolveShotAmmo({ ammo: 5, maxAmmo: 5, hit: false }), { ammo: 4, delta: -1 });
  assert.deepEqual(resolveShotAmmo({ ammo: 3, maxAmmo: 5, hit: true }), { ammo: 4, delta: 1 });
  assert.deepEqual(resolveShotAmmo({ ammo: 5, maxAmmo: 5, hit: true }), { ammo: 5, delta: 0 });
  assert.deepEqual(resolveShotAmmo({ ammo: 3, maxAmmo: 5, hit: false, targetMoving: true }), {
    ammo: 3,
    delta: 0,
  });
  assert.deepEqual(resolveShotAmmo({ ammo: 1, maxAmmo: 5, unlimited: true, hit: false }), {
    ammo: 1,
    delta: 0,
  });
});

test('overlookTick scales with proximity, clone 0.5x, and whistle boost', () => {
  assert.equal(overlookTick({ dist: 18, dot: 0.9, dt: 0.5 }), 0);
  assert.equal(overlookTick({ dist: 5, dot: 0.2, dt: 0.5 }), 0);
  const far = overlookTick({ dist: 10, dot: 0.9, dt: 1.0 });
  const near = overlookTick({ dist: 2.5, dot: 0.9, dt: 1.0 });
  const cloneNear = overlookTick({ dist: 2.5, dot: 0.9, dt: 1.0, isClone: true });
  const boosted = overlookTick({ dist: 2.5, dot: 0.9, dt: 1.0, whistleBoost: true });
  assert.equal(far, 20);
  assert.equal(near, 60);
  assert.equal(cloneNear, 30);
  assert.equal(boosted, 90);
});

test('evaluateRoundOutcome handles 0-ammo defeat, all caught, infection, and timer expiry', () => {
  assert.deepEqual(evaluateRoundOutcome({ aliveCount: 2, timeLeft: 30, hunterAmmo: 3 }), {
    over: false,
    winner: null,
    reason: '',
  });
  assert.deepEqual(evaluateRoundOutcome({ aliveCount: 2, timeLeft: 30, hunterAmmo: 0 }), {
    over: true,
    winner: 'chameleon',
    reason: 'Hunter ran out of ammo!',
  });
  assert.deepEqual(evaluateRoundOutcome({ aliveCount: 2, timeLeft: 30, hunterAmmo: 0, ammoLimited: false }), {
    over: false,
    winner: null,
    reason: '',
  });
  assert.deepEqual(evaluateRoundOutcome({ aliveCount: 0, timeLeft: 30, hunterAmmo: 2 }), {
    over: true,
    winner: 'hunter',
    reason: 'All Chameleons caught!',
  });
  assert.deepEqual(evaluateRoundOutcome({ mode: 'infection', aliveCount: 0, timeLeft: 30, hunterAmmo: 2 }), {
    over: true,
    winner: 'hunter',
    reason: 'Everyone was infected!',
  });
  assert.deepEqual(evaluateRoundOutcome({ aliveCount: 1, timeLeft: 0, hunterAmmo: 4 }), {
    over: true,
    winner: 'chameleon',
    reason: 'Time expired — Chameleons survived!',
  });
});

test('shuffle keeps every item and is the same for the same seed', () => {
  const list = [1, 2, 3, 4, 5, 6, 7, 8];
  const a = shuffle(list, mulberry(7));
  assert.deepEqual(a, shuffle(list, mulberry(7)));
  assert.deepEqual([...a].sort(), list);
  assert.deepEqual(list, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('clean() repairs old or damaged saves', () => {
  const fresh = clean(null);
  assert.deepEqual(clean('nonsense'), fresh);
  assert.deepEqual(clean({ settings: 5, stats: null, name: 7 }), fresh);
  const s = clean({ settings: { sound: 9, sens: NaN }, stats: { rounds: 4.7, bestBlend: 300, wins: -2 } });
  assert.equal(s.settings.sound, 1);
  assert.equal(s.settings.sens, fresh.settings.sens);
  assert.deepEqual(s.stats, { rounds: 4, wins: 0, catches: 0, escapes: 0, bestBlend: 100 });
});
