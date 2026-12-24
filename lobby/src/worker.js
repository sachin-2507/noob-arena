// Noob Arena lobby.
// Serves the lobby page, and runs each game under /play/<game>/ by passing the
// request to that game's own Worker. That keeps games on the lobby's address,
// so they open full screen inside the iPhone home-screen app instead of
// jumping out to a browser sheet. Online rooms are shared: the game Worker
// (and its rooms) is the same whichever address a player uses.

import { DurableObject } from 'cloudflare:workers';

// game id in the URL -> service binding name in wrangler.jsonc
const GAMES = {
  stowaway: 'G_STOWAWAY',
  'apex-circuit': 'G_APEX_CIRCUIT',
  'powder-hound': 'G_POWDER_HOUND',
  'knee-down': 'G_KNEE_DOWN',
  'hill-bomb': 'G_HILL_BOMB',
  'trade-blows': 'G_TRADE_BLOWS',
  'rocket-rustlers': 'G_ROCKET_RUSTLERS',
  'cypher-club': 'G_CYPHER_CLUB',
  'rat-rollers': 'G_RAT_ROLLERS',
  'dead-sprint': 'G_DEAD_SPRINT',
  'chameleon-hide': 'G_CHAMELEON_HIDE',
  'squad-surge': 'G_SQUAD_SURGE',
  pool: 'G_POOL',
  carrom: 'G_CARROM',
  chess: 'G_CHESS',
  sudoku: 'G_SUDOKU',
  'saddle-smash': 'G_SADDLE_SMASH',
  'rail-rush': 'G_RAIL_RUSH',
  'balloon-splash': 'G_BALLOON_SPLASH',
  ludo: 'G_LUDO',
  'jet-rush': 'G_JET_RUSH',
  palmora: 'G_PALMORA',
  'morph-mayhem': 'G_MORPH_MAYHEM',
};

// Visitor counts shown in the lobby's top bar. One Durable Object holds them,
// so every visit counts exactly once, even when many arrive together.
//   visitors: every visit (one per browser session)
//   unique:   every device once, ever (it keeps a random id in localStorage)
export class Visits extends DurableObject {
  async fetch(request) {
    const st = this.ctx.storage;
    let n = (await st.get('n')) || 0;
    let u = (await st.get('u')) || 0;
    if (request.method === 'POST') {
      let body = {};
      try {
        body = (await request.json()) || {};
      } catch (e) {} // older lobby pages send no body: just a visit
      if (body.visit !== false) await st.put('n', ++n);
      if (
        typeof body.id === 'string' &&
        /^[a-f0-9-]{36}$/.test(body.id) &&
        !(await st.get('id:' + body.id))
      ) {
        await st.put({ ['id:' + body.id]: 1, u: ++u });
      }
    }
    return Response.json({ visitors: n, unique: u }, { headers: { 'cache-control': 'no-store' } });
  }
}

// a mistyped or old game link: a way back (the home-screen app has no address bar or Back button)
const NOT_FOUND = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Game not found - Noob Arena</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:18px;text-align:center;background:#131315;color:#f6f2ec;font:700 18px system-ui">
<div>That game isn't here.</div>
<a href="/" style="padding:14px 26px;border-radius:14px;background:#dc2130;color:#fff;text-decoration:none">See all games</a>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // POST /api/visit {id, visit} counts a visit and/or a new device, GET /api/visits only reads.
    if (url.pathname === '/api/visit' || url.pathname === '/api/visits') {
      const counter = env.VISITS.get(env.VISITS.idFromName('lobby'));
      if (url.pathname === '/api/visit' && request.method === 'POST')
        return counter.fetch('https://visits/', {
          method: 'POST',
          body: (await request.text()).slice(0, 200),
        });
      return counter.fetch('https://visits/');
    }
    const m = url.pathname.match(/^\/play\/([a-z0-9-]+)(\/.*)?$/i);
    if (!m) return env.ASSETS.fetch(request);

    const gameId = m[1].toLowerCase();
    const binding = GAMES[gameId] && env[GAMES[gameId]];
    if (!binding)
      return new Response(NOT_FOUND, {
        status: 404,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    if (!m[2] || m[1] !== gameId) {
      url.pathname = `/play/${gameId}${m[2] || '/'}`;
      return Response.redirect(url.toString(), 301);
    }
    const target = new URL(request.url);
    target.pathname = m[2];
    const res = await binding.fetch(new Request(target, request));
    // Keep game-internal redirects (e.g. /index.html -> /) scoped under /play/<game>/
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (loc && loc.startsWith('/') && !loc.startsWith('//') && !loc.startsWith(`/play/${gameId}/`)) {
        const headers = new Headers(res.headers);
        headers.set('location', `/play/${gameId}${loc}`);
        return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
      }
    }
    return res;
  },
};
