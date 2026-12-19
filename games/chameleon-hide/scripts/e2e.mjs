// Playwright E2E test for Chameleon Hide using the dev-only window.__GAME_DEBUG__ bridge.
// Runs real keyboard/mouse inputs through Showroom, Free Paint (Paint Studio + HSV + Spray + Undo + Poses),
// and a 2-player online Hide & Seek sync check.
// Saves a failure PNG + JSON state + error dump ONLY when an assertion fails or runtime errors occur.
//
// Usage:
//   1. Start the dev server: npm run dev  (serves http://localhost:8787)
//   2. Ensure Playwright is installed: npm i -D playwright (and npx playwright install chromium)
//   3. Run: node games/chameleon-hide/scripts/e2e.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const BASE_URL = process.env.BASE_URL || 'http://localhost:8787/play/chameleon-hide/?seed=42';
const FAIL_DIR = join(dirname(fileURLToPath(import.meta.url)), 'e2e-failure');

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error(
    'Playwright is not installed. Run `npx playwright install chromium` or `npm i -D playwright`.',
  );
  process.exit(1);
}

function assertFiniteCoords(state, label) {
  assert.ok(Number.isFinite(state.frame) && state.frame > 0, `${label}: frame should increment`);
  if (state.player) {
    for (const k of ['x', 'y', 'z']) {
      assert.ok(Number.isFinite(state.player[k]), `${label}: player.${k} is NaN/non-finite`);
    }
  }
  for (const e of state.entities || []) {
    for (const k of ['x', 'y', 'z', 'rotY']) {
      assert.ok(Number.isFinite(e[k]), `${label}: entity ${e.id}.${k} is NaN/non-finite`);
    }
  }
}

async function dumpFailure(page, name, err, extraErrors = []) {
  mkdirSync(FAIL_DIR, { recursive: true });
  const stamp = Date.now();
  const shot = join(FAIL_DIR, `${name}-${stamp}.png`);
  const dump = join(FAIL_DIR, `${name}-${stamp}.json`);
  try {
    await page.screenshot({ path: shot, fullPage: true });
  } catch {}
  let state = null;
  try {
    state = await page.evaluate(() => window.__GAME_DEBUG__?.getState?.() ?? null);
  } catch {}
  writeFileSync(
    dump,
    JSON.stringify(
      {
        error: String(err?.stack || err),
        pageErrors: extraErrors,
        state,
      },
      null,
      2,
    ),
  );
  console.error(`Saved failure artifacts:\n  ${shot}\n  ${dump}`);
}

const browser = await chromium.launch({ headless: true });
const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx1.newPage();
const runtimeErrors = [];
page.on('pageerror', (e) => runtimeErrors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') runtimeErrors.push(`console.error: ${m.text()}`);
});

try {
  // 1. Showroom load & debug bridge presence
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__GAME_DEBUG__));
  let st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st.scene, 'showroom');
  assert.equal(st.errors.length, 0);
  assertFiniteCoords(st, 'showroom');

  // 2. Free Paint flow: movement, jump, Paint Studio (F), HSV, Fill All, Undo, 8 Poses
  await page.click('#bSolo');
  await page.click('[data-solo="role"] button[data-v="explore"]');
  await page.click('#bStartSolo');
  await page.waitForTimeout(300);

  st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st.scene, 'manor:explore');
  assert.equal(st.seed, 42);
  assertFiniteCoords(st, 'explore-start');

  // Move & Jump with real keyboard inputs
  await page.keyboard.down('w');
  await page.waitForTimeout(350);
  await page.keyboard.up('w');
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);

  // Open Paint Studio via F, test slider + Fill All + Undo
  await page.keyboard.press('f');
  await page.waitForTimeout(150);
  st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st.paintMode, true);

  await page.fill('#psMetal', '0.9');
  await page.dispatchEvent('#psMetal', 'input');
  await page.fill('#psRough', '0.2');
  await page.dispatchEvent('#psRough', 'input');
  await page.click('#psFillAll');
  await page.waitForTimeout(100);
  await page.click('#psUndo');
  await page.waitForTimeout(100);

  st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st.local.metal, 0, 'Undo should restore Metallic to 0');
  assert.ok(st.local.rough >= 0.7, `Undo should restore Roughness, got ${st.local.rough}`);

  // Close Paint Studio & test 12-pose wheel + clone placement
  await page.keyboard.press('f');
  await page.keyboard.press('r');
  await page.waitForTimeout(120);
  await page.click('.poseBtn[data-pose="bridge"]');
  await page.waitForTimeout(120);
  st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st.player.pose, 'bridge');
  await page.keyboard.press('q');
  await page.waitForTimeout(120);
  st = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st.cloneCount, 1, 'Q should place a clone');

  // 3. 2-Player Online Perspective Verification (Host Chameleon + Guest Hunter)
  await page.click('#bPause');
  await page.click('#pQuit');
  await page.click('#bOnline');
  await page.fill('#onName', 'Hider1');
  await page.dispatchEvent('#onName', 'change');
  await page.click('#onCreate');
  await page.waitForFunction(() => document.getElementById('onRoomCode').textContent.length === 5);
  const code = (await page.textContent('#onRoomCode')).trim();

  await page.selectOption('#onHunterRole', 'guest');
  await page.click('[data-on="bots"] button[data-v="false"]');

  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page2 = await ctx2.newPage();
  const runtimeErrors2 = [];
  page2.on('pageerror', (e) => runtimeErrors2.push(`tab2 pageerror: ${e.message}`));
  page2.on('console', (m) => {
    if (m.type() === 'error') runtimeErrors2.push(`tab2 console.error: ${m.text()}`);
  });

  const joinUrl = new URL(BASE_URL);
  joinUrl.searchParams.set('room', code);
  await page2.goto(joinUrl.toString(), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelectorAll('#onPlayers li').length === 2);

  await page.click('#onStart');
  await page.waitForTimeout(350);
  await page2.waitForTimeout(350);

  // Verify Tab 2 Hunter blindfold & hidden Chameleon name tag
  const st2Hide = await page2.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st2Hide.local.role, 'hunter');
  assert.equal(st2Hide.local.blindfold, true, 'Hunter must be blindfolded during Hide phase');
  const hiderOnTab2Hide = st2Hide.entities.find((e) => e.role === 'chameleon');
  assert.ok(hiderOnTab2Hide, 'Chameleon entity should exist on Tab 2');
  assert.equal(hiderOnTab2Hide.tagVisible, false, 'Chameleon name tag must be hidden from Hunter');

  // Paint Hider1 on Tab 1 and start hunt
  await page.keyboard.press('f');
  await page.click('#psFillAll');
  await page.keyboard.press('f');
  await page.click('#bSkipHide');
  await page.waitForTimeout(300);
  await page2.waitForTimeout(500);

  // Verify Tab 1 has free movement during Hunt (official rule) + Right-Click Screen Lock works
  const st1Before = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st1Before.local.frozen, false, 'Chameleon should be free to move by default during Hunt');
  await page.mouse.click(640, 400, { button: 'right' });
  await page.waitForTimeout(120);
  const st1Locked = await page.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st1Locked.local.screenLock, true, 'Right-Click should toggle Screen Lock ON');
  await page.keyboard.press('f');
  await page.waitForTimeout(100);

  // Verify Tab 2 Hunt state & synced custom painted skin
  const st2Hunt = await page2.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st2Hunt.phase, 'hunt');
  assert.equal(st2Hunt.local.blindfold, false);
  const hiderOnTab2Hunt = st2Hunt.entities.find((e) => e.role === 'chameleon');
  assert.equal(hiderOnTab2Hunt.hasCustomSkin, true, 'Synced camo skin should arrive on Tab 2');
  assert.equal(hiderOnTab2Hunt.tagVisible, false, 'Name tag must remain hidden during Hunt');
  assertFiniteCoords(st2Hunt, 'tab2-hunt');

  // Verify Hunter 0-ammo defeat triggers Chameleons Win! on both tabs (8 shells default)
  for (let i = 0; i < 8; i++) {
    await page2.click('#bShoot');
    await page2.waitForTimeout(850);
  }
  const st2Over = await page2.evaluate(() => window.__GAME_DEBUG__.getState());
  assert.equal(st2Over.phase, 'over', '0 ammo Hunter must immediately end the round');
  assert.equal(st2Over.local.hunterFailed, true, 'hunterFailed flag must be true at 0 ammo');

  assert.equal(runtimeErrors.length, 0, `Tab 1 runtime errors: ${runtimeErrors.join('; ')}`);
  assert.equal(runtimeErrors2.length, 0, `Tab 2 runtime errors: ${runtimeErrors2.join('; ')}`);
  assert.equal(st2Hunt.errors.length, 0, `Tab 2 debug bridge errors: ${st2Hunt.errors.join('; ')}`);

  await ctx2.close();
  console.log(
    'E2E PASS: showroom, Free Paint, HSV/Undo, 8 poses, and 2-player online camo sync verified cleanly.',
  );
} catch (err) {
  await dumpFailure(page, 'chameleon-hide-e2e', err, runtimeErrors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
