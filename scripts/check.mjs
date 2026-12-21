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
  // (a ?v= version after the name is not part of the file's name)
  const srcs = [...html.matchAll(/<script src="(?!https?:)\/?([^"?]+)[^"]*"><\/script>/g)].map((m) => m[1]);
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
  // ES module entry points: check each file they import (following imports), with node --check.
  const seen = new Set();
  const follow = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!existsSync(join(root, file))) return problems.push(`missing module ${file}`);
    try {
      execFileSync(process.execPath, ['--check', join(root, file)], { stdio: 'pipe' });
    } catch (e) {
      problems.push(`${file}: ${String(e.stderr).trim().split('\n').slice(0, 5).join(' ')}`);
    }
    for (const m of read(file).matchAll(/^\s*(?:import|export)[^'"]*from\s*['"](\.[^'"]+)['"]/gm))
      follow(join(dirname(file), m[1]));
  };
  for (const m of html.matchAll(/<script type="module" src="(?!https?:)\/?([^"]+)"><\/script>/g))
    follow(`${pageDir}/${m[1]}`);
  if (seen.size) console.log(`ok  ${pageDir}: ${seen.size} module files`);
  for (const href of [...html.matchAll(/<link rel="stylesheet" href="\/?([^"?]+)/g)].map((m) => m[1]))
    if (!existsSync(join(root, pageDir, href))) problems.push(`${pageDir}/index.html links missing ${href}`);
  if (srcs.length) console.log(`ok  ${pageDir}: ${srcs.length} scripts`);
}

// 1b. Pages that start from an ES module preload every module they import (see scripts/preload.mjs).
try {
  execFileSync(process.execPath, [join(root, 'scripts/preload.mjs'), '--check'], { stdio: 'pipe' });
  console.log('ok  module preloads are up to date');
} catch (e) {
  problems.push(String(e.stderr).trim());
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
  if (!new RegExp(`(^|[\\s{,])(["']?)${id}\\2\\s*:`, 'm').test(lobbyWorker))
    problems.push(`lobby/src/worker.js GAMES map has no entry for "${id}"`);
  console.log(`ok  lobby route /play/${id}/`);
}
// every game has a lobby section, and its picture is in the service worker's offline list
{
  const sw = read('lobby/public/sw.js');
  // the page's ?v= numbers follow the service worker's version, so an update never mixes new and old files
  const v = (sw.match(/V = 'lobby-v(\d+)'/) || [])[1];
  const page = read('lobby/public/index.html');
  for (const f of ['/css/lobby.css', '/js/games.js', '/js/lobby.js'])
    if (!page.includes(`"${f}?v=${v}"`))
      problems.push(`lobby/public/index.html must load ${f}?v=${v} (the version in lobby/public/sw.js)`);
  for (const block of listed.split(/\n  \{\n/).slice(1)) {
    const id = (block.match(/id:\s*'([^']+)'/) || [])[1];
    if (!id) continue;
    const cat = (block.match(/cat:\s*'([^']+)'/) || [])[1];
    if (!['action', 'racing', 'board'].includes(cat))
      problems.push(`lobby/public/js/games.js: "${id}" needs cat: 'action', 'racing' or 'board'`);
    const img = (block.match(/img:\s*'([^']+)'/) || [])[1];
    if (img && !sw.includes(`'${img}'`)) problems.push(`lobby/public/sw.js SHELL is missing ${img}`);
    // the game cards show a 480×270 copy of the picture from img/t/
    const small = img && img.replace('/img/', '/img/t/');
    if (small && !existsSync(join(root, 'lobby/public', small)))
      problems.push(`lobby/public${small} is missing: a 480×270 copy of ${img} for the game cards`);
    if (small && !sw.includes(`'${small}'`)) problems.push(`lobby/public/sw.js SHELL is missing ${small}`);
  }
}
// Squad Surge downloads its assets from jsDelivr's copy of the repo at a pinned commit (js/assets.js):
// the files there must be the ones in the working tree. Skipped where that commit is not checked out (CI).
{
  const pin = (read('games/squad-surge/public/js/assets.js').match(/PIN = '([0-9a-f]{40})'/) || [])[1];
  if (!pin) problems.push('games/squad-surge/public/js/assets.js: PIN must be a full commit hash');
  else {
    let have = true;
    try {
      execFileSync('git', ['cat-file', '-e', pin + '^{commit}'], { cwd: root, stdio: 'pipe' });
    } catch (e) {
      have = false;
    }
    if (have) {
      const diff = execFileSync(
        'git',
        ['diff', '--name-only', pin, '--', 'games/squad-surge/public/assets'],
        { cwd: root, encoding: 'utf8' },
      ).trim();
      const added = execFileSync(
        'git',
        ['ls-files', '--others', '--exclude-standard', 'games/squad-surge/public/assets'],
        { cwd: root, encoding: 'utf8' },
      ).trim();
      if (diff || added)
        problems.push(
          `Squad Surge assets changed since the pinned commit in js/assets.js (commit them, then set PIN): ${(diff + '\n' + added).trim().split('\n').slice(0, 3).join(', ')}`,
        );
      else console.log('ok  Squad Surge assets match the pinned CDN commit');
    }
  }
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
