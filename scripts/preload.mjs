// Writes <link rel="modulepreload"> tags into every game page that starts from an ES module, one per module
// the page imports (following imports, including import-map addresses such as three/addons/...). Without them
// the browser only finds each module after downloading the one that imports it, so a phone pays one round
// trip per level of imports before the game can start. With them every file downloads at once.
//
//   node scripts/preload.mjs          rewrite the tags
//   node scripts/preload.mjs --check  exit with an error if any page's tags are out of date (used by check.mjs)
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const START = '<!-- module preloads: written by scripts/preload.mjs -->';
const END = '<!-- /module preloads -->';

/** Every module a page needs besides its entry point, in import order: local paths and full URLs. */
export function pagePreloads(pageDir) {
  const html = readFileSync(join(pageDir, 'index.html'), 'utf8');
  const map = (() => {
    const m = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
    try {
      return m ? JSON.parse(m[1]).imports || {} : {};
    } catch {
      return {};
    }
  })();
  const resolveBare = (spec) => {
    if (map[spec]) return map[spec];
    const prefix = Object.keys(map)
      .filter((k) => k.endsWith('/') && spec.startsWith(k))
      .sort((a, b) => b.length - a.length)[0];
    return prefix ? map[prefix] + spec.slice(prefix.length) : null;
  };
  const entries = [...html.matchAll(/<script type="module" src="(?!https?:)\/?([^"]+)"><\/script>/g)].map(
    (m) => m[1],
  );
  const out = [];
  const seen = new Set();
  const follow = (file, isEntry) => {
    if (seen.has(file)) return;
    seen.add(file);
    const abs = join(pageDir, file);
    if (!existsSync(abs)) return;
    if (!isEntry) out.push(file);
    const code = readFileSync(abs, 'utf8');
    for (const m of code.matchAll(/^\s*(?:import|export)(?:[^'"]*?from)?\s*['"]([^'"]+)['"]/gm)) {
      const spec = m[1];
      if (spec.startsWith('.')) follow(relative(pageDir, join(dirname(abs), spec)), false);
      else {
        // a bare name from the import map; the map's own entries (three itself) are preloaded once
        const url = resolveBare(spec);
        if (url && !seen.has(url)) {
          seen.add(url);
          out.push(url);
        }
      }
    }
  };
  for (const e of entries) follow(e, true);
  return { html, entries, files: out };
}

function block(files, indent) {
  const tags = files.map((f) =>
    /^https?:/.test(f)
      ? `${indent}<link rel="modulepreload" href="${f}" crossorigin />`
      : `${indent}<link rel="modulepreload" href="${f}" />`,
  );
  return [`${indent}${START}`, ...tags, `${indent}${END}`].join('\n');
}

/** The page with its preload block brought up to date (or the page unchanged if it has no module entry). */
export function withPreloads(pageDir) {
  const { html, entries, files } = pagePreloads(pageDir);
  if (!entries.length) return html;
  // links already written by hand (three itself) stay; leave them out of the block
  const manual = new Set(
    [
      ...html
        .replace(new RegExp(`${START}[\\s\\S]*?${END}`), '')
        .matchAll(/rel="modulepreload"\s+href="([^"]+)"/g),
    ].map((m) => m[1]),
  );
  const want = files.filter((f) => !manual.has(f));
  const existing = html.match(new RegExp(`([ \\t]*)${START}[\\s\\S]*?${END}`));
  if (existing) return html.replace(existing[0], block(want, existing[1]));
  // first time: put the block just before the module entry script
  const tag = html.match(/([ \t]*)<script type="module" src="[^"]+"><\/script>/);
  return html.replace(tag[0], `${block(want, tag[1])}\n${tag[0]}`);
}

export function pageDirs() {
  const games = readdirSync(join(root, 'games'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(root, 'games', d.name, 'public'));
  return [...games, join(root, 'lobby', 'public')];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const dir of pageDirs()) {
    const file = join(dir, 'index.html');
    const now = readFileSync(file, 'utf8');
    const next = withPreloads(dir);
    // prettier may wrap long tags over several lines: only the tags themselves matter
    const flat = (s) => s.replace(/\s+/g, ' ');
    if (flat(next) === flat(now)) continue;
    if (check) stale.push(relative(root, file));
    else {
      writeFileSync(file, next);
      console.log(`updated ${relative(root, file)}`);
    }
  }
  if (check && stale.length) {
    console.error(`module preloads out of date in ${stale.join(', ')}: run node scripts/preload.mjs`);
    process.exit(1);
  }
}
