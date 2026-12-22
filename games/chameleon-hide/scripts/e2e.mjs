// Browser test for Chameleon Hide: one round with bots, then two players in an online room.
// It uses window.CH, which the game only offers on localhost. Pictures are saved only when something fails.
//
//   1. npm run dev                      (from the repository root)
//   2. npm i --no-save playwright && npx playwright install chromium
//   3. BASE_URL=http://localhost:8787/play/chameleon-hide/ node games/chameleon-hide/scripts/e2e.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_ = process.env.BASE_URL || 'http://localhost:8787/play/chameleon-hide/';
const FAILED = join(dirname(fileURLToPath(import.meta.url)), 'e2e-failure');

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright is not installed: npm i --no-save playwright && npx playwright install chromium');
  process.exit(1);
}

const browser = await chromium.launch();
const pages = [];
const errors = [];

async function open(url) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  pages.push(page);
  await page.goto(url);
  await page.waitForFunction(() => window.CH);
  return page;
}
const phase = (page, name) => page.waitForFunction((p) => CH.game.s.phase === p, name, { timeout: 30000 });
/** The host skips the rest of this phase. */
const skip = (page) => page.evaluate(() => void (CH.game.s.left = 0.05));

try {
  // a round with bots
  const a = await open(URL_);
  await a.click('#bSolo');
  await a.waitForFunction(() => CH.game.playing);
  await a.click('#rulesStart');
  await phase(a, 'select');
  await skip(a);
  await phase(a, 'hide');
  if ((await a.evaluate(() => CH.game.role())) === 'hider') {
    await a.keyboard.press('f');
    await a.waitForSelector('#paint:not([hidden])');
    await a.mouse.move(640, 330);
    await a.mouse.down();
    await a.mouse.move(650, 380, { steps: 5 });
    await a.mouse.up();
    assert.ok(await a.evaluate(() => CH.game.mine.avatar.strokes.length > 0), 'painting leaves strokes');
    await a.keyboard.press('f');
  }
  await skip(a);
  await phase(a, 'search');
  await skip(a);
  await phase(a, 'answer');
  await skip(a);
  await phase(a, 'lobby');
  await a.evaluate(() => document.getElementById('pLeave').click());

  // two players online
  await a.click('#bCreate');
  await a.waitForFunction(() => CH.game.net);
  const code = await a.textContent('#code');
  const b = await open(`${URL_}?room=${code}`);
  await b.waitForFunction(() => CH.game.net);
  await a.waitForFunction(() => CH.game.humans.length === 2);
  await a.evaluate(() => document.getElementById('bStart').click());
  await phase(b, 'select');
  await skip(a);
  await Promise.all([phase(a, 'hide'), phase(b, 'hide')]);
  await skip(a);
  await Promise.all([phase(a, 'search'), phase(b, 'search')]);
  assert.deepEqual(await b.evaluate(() => CH.game.s.role), await a.evaluate(() => CH.game.s.role));
  await a.evaluate(() => document.getElementById('pLeave').click());
  await b.waitForFunction(() => CH.game.host);
  assert.deepEqual(errors, []);
  console.log('Passed: a round with bots, and an online room with a change of host.');
} catch (e) {
  mkdirSync(FAILED, { recursive: true });
  await Promise.all(
    pages.map((p, i) => p.screenshot({ path: join(FAILED, `page-${i + 1}.png`) }).catch(() => {})),
  );
  console.error(e, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
