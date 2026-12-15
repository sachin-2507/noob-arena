// `npm run dev`: runs the lobby and every game together with one `wrangler dev`, so /play/<game>/
// and online rooms work locally just like on the live site. Extra arguments go to wrangler,
// for example `npm run dev -- --port 8788`.
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const games = readdirSync(join(root, 'games'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, 'games', d.name, 'wrangler.jsonc')))
  .map((d) => `games/${d.name}/wrangler.jsonc`);
const configs = ['lobby/wrangler.jsonc', ...games]; // the first one is the address you open
const args = ['wrangler', 'dev', ...configs.flatMap((c) => ['-c', c]), ...process.argv.slice(2)];
console.log(`Starting the lobby and ${games.length} game(s)…`);
const child = spawn('npx', args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
child.on('exit', (code) => process.exit(code ?? 0));
