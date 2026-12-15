// Checks the game data and the small rules in public/js/rules.js (a plain script, loaded here with vm).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../public/js/rules.js', import.meta.url), 'utf8');
const R = vm.runInNewContext(
  code + ';({ FORMS, FORM_IDS, BOTS, BOSS, WAVES, shieldBlocks, hitDamage, starsFor, waveCount })',
);

test('every form has health, speed and a combo; creature forms have a power move', () => {
  for (const id of ['kiro', ...R.FORM_IDS]) {
    const f = R.FORMS[id];
    assert.ok(f.hp > 0 && f.spd > 0 && f.combo.length > 0, id);
    if (id !== 'kiro') assert.ok(f.power && f.power.cd > 0 && f.power.dmg > 0, id);
  }
});

test('waves use known robots, end with the boss, and unlock a known form', () => {
  assert.ok(R.WAVES.at(-1).boss);
  for (const w of R.WAVES) {
    if (w.unlock) assert.ok(R.FORM_IDS.includes(w.unlock));
    if (!w.boss) for (const t of Object.keys(w.bots)) assert.ok(R.BOTS[t], t);
  }
  assert.equal(R.waveCount(R.WAVES[0]), 6);
  assert.equal(R.waveCount(R.WAVES.at(-1)), 1);
});

test('shields block hits from the front only, and never Boulderback, slams or dashes', () => {
  const bot = { shieldUp: true, yaw: 0 }; // facing +z
  assert.equal(R.shieldBlocks(bot, 'magmaw', 0, 1, 'melee'), true);
  assert.equal(R.shieldBlocks(bot, 'magmaw', 0, -1, 'melee'), false);
  assert.equal(R.shieldBlocks(bot, 'magmaw', 1, 0, 'melee'), false);
  assert.equal(R.shieldBlocks(bot, 'boulderback', 0, 1, 'melee'), false);
  assert.equal(R.shieldBlocks(bot, 'magmaw', 0, 1, 'slam'), false);
  assert.equal(R.shieldBlocks(bot, 'zippit', 0, 1, 'dash'), false);
  assert.equal(R.shieldBlocks({ shieldUp: false, yaw: 0 }, 'kiro', 0, 1, 'melee'), false);
});

test('the open core doubles damage and combos add a little', () => {
  assert.equal(R.hitDamage(10), 10);
  assert.equal(R.hitDamage(10, { coreOpen: true }), 20);
  assert.equal(R.hitDamage(100, { combo: 10 }), 110);
  assert.equal(R.hitDamage(100, { combo: 500 }), 130);
});

test('stars reward a fast clear without getting knocked out', () => {
  assert.equal(R.starsFor(200, 0), 3);
  assert.equal(R.starsFor(200, 1), 2);
  assert.equal(R.starsFor(400, 0), 2);
  assert.equal(R.starsFor(900, 2), 1);
});
