// Quick checks that run in CI (and with `npm run check`), before anything is deployed.
// No test framework needed: it prints what it checked, then lists every problem found and exits with an error.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const read = (p) => readFileSync(join(root, p), 'utf8');
const jsonc = (p) => JSON.parse(read(p).replace(/^\s*\/\/.*$/gm, ''));

// 1. Every game page: its <script src> files exist, parse, and share one global scope without clashes.
//    The game files are plain scripts loaded in order, so compiling them joined together catches
//    syntax errors and any name declared twice with let/const/class.
const games = readdirSync(join(root, 'games'), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
for (const pageDir of [...games.map((g) => `games/${g}/public`), 'lobby/public']) {
  const html = read(`${pageDir}/index.html`);
  const srcs = [...html.matchAll(/<script src="(?!https?:)\/?([^"]+)"><\/script>/g)].map((m) => m[1]);
  const code = [];
  for (const src of srcs) {
    const file = `${pageDir}/${src}`;
    if (!existsSync(join(root, file))) problems.push(`${pageDir}/index.html loads missing file ${src}`);
    else code.push(`// ---- ${src}\n${read(file)}`);
  }
  try {
    new vm.Script(code.join('\n'), { filename: `${pageDir} (all scripts)` });
  } catch (e) {
    problems.push(`${pageDir}: ${e.message}`);
  }
  for (const href of [...html.matchAll(/<link rel="stylesheet" href="\/?([^"]+)"/g)].map((m) => m[1]))
    if (!existsSync(join(root, pageDir, href))) problems.push(`${pageDir}/index.html links missing ${href}`);
  console.log(`ok  ${pageDir}: ${srcs.length} scripts`);
}

// 2. Workers and other module files parse (node --check; the repo is "type": "module").
for (const f of [
  'lobby/src/worker.js',
  'lobby/public/sw.js',
  ...games.map((g) => `games/${g}/src/worker.js`),
]) {
  try {
    execFileSync(process.execPath, ['--check', join(root, f)], { stdio: 'pipe' });
  } catch (e) {
    problems.push(`${f}: ${String(e.stderr).trim().split('\n').slice(0, 5).join(' ')}`);
  }
}

// 3. The lobby knows how to reach every game it lists, and the manifest is valid JSON.
const lobbyWrangler = jsonc('lobby/wrangler.jsonc');
const bindings = new Set((lobbyWrangler.services || []).map((s) => s.service));
const lobbyWorker = read('lobby/src/worker.js');
const listed = read('lobby/public/js/games.js');
for (const m of listed.matchAll(/path:\s*'\/play\/([a-z0-9-]+)\/'/g)) {
  const id = m[1];
  const workerName = existsSync(join(root, 'games', id, 'wrangler.jsonc'))
    ? jsonc(`games/${id}/wrangler.jsonc`).name
    : null;
  if (!workerName) problems.push(`lobby lists /play/${id}/ but games/${id}/wrangler.jsonc does not exist`);
  else if (!bindings.has(workerName))
    problems.push(`lobby/wrangler.jsonc has no service binding for "${workerName}"`);
  if (!new RegExp(`["']${id}["']\\s*:`).test(lobbyWorker))
    problems.push(`lobby/src/worker.js GAMES map has no entry for "${id}"`);
  console.log(`ok  lobby route /play/${id}/`);
}
try {
  JSON.parse(read('lobby/public/manifest.webmanifest'));
} catch (e) {
  problems.push(`lobby/public/manifest.webmanifest: ${e.message}`);
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('\nAll checks passed.');
