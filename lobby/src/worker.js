// Noob Arena lobby.
// Serves the lobby page, and runs each game under /play/<game>/ by passing the
// request to that game's own Worker. That keeps games on the lobby's address,
// so they open full screen inside the iPhone home-screen app instead of
// jumping out to a browser sheet. Online rooms are shared: the game Worker
// (and its rooms) is the same whichever address a player uses.

// game id in the URL -> service binding name in wrangler.jsonc
const GAMES = {
  'rail-rush': 'G_RAIL_RUSH',
  'balloon-splash': 'G_BALLOON_SPLASH',
  ludo: 'G_LUDO',
  'jet-rush': 'G_JET_RUSH',
  palmora: 'G_PALMORA',
  'morph-mayhem': 'G_MORPH_MAYHEM',
};

import { DurableObject } from 'cloudflare:workers';

// Total visitors shown in the lobby's top bar. One Durable Object holds the
// number, so every visit counts exactly once, even when many arrive together.
export class Visits extends DurableObject {
  async fetch(request) {
    let n = (await this.ctx.storage.get('n')) || 0;
    if (request.method === 'POST') await this.ctx.storage.put('n', ++n);
    return Response.json({ visitors: n }, { headers: { 'cache-control': 'no-store' } });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // POST /api/visit counts one visit, GET /api/visits only reads the total.
    if (url.pathname === '/api/visit' || url.pathname === '/api/visits') {
      const counter = env.VISITS.get(env.VISITS.idFromName('lobby'));
      const method = url.pathname === '/api/visit' && request.method === 'POST' ? 'POST' : 'GET';
      return counter.fetch('https://visits/', { method });
    }
    const m = url.pathname.match(/^\/play\/([a-z0-9-]+)(\/.*)?$/);
    if (!m) return env.ASSETS.fetch(request);

    const binding = GAMES[m[1]] && env[GAMES[m[1]]];
    if (!binding) return new Response('Game not found', { status: 404 });
    if (!m[2]) {
      url.pathname += '/';
      return Response.redirect(url.toString(), 301);
    }
    const target = new URL(request.url);
    target.pathname = m[2];
    return binding.fetch(new Request(target, request));
  },
};
