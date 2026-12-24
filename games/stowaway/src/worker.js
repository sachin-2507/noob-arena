// Stowaway online: one Durable Object per ship. It runs the whole game (roles, kills, votes, bots), tells each player
// only what that player may know, and passes voices on only to those near enough to hear them.
import { DurableObject } from 'cloudflare:workers';
import { Sim, MAX } from '../public/js/sim.js';
import { makeWorld, SEATS } from '../public/js/ship.js';
import { Nav } from '../public/js/nav.js';

const MAX_MSG = 1200;
const MAX_VOICE = 560; // one 60 ms piece of a voice
const RATE = 30; // messages a second from one player, with room for a burst
const VOICE_RATE = 20;
const PING = '{"t":"ping"}';
const PONG = '{"t":"pong"}';
const STALE_MS = 30000;
const TICK = 100;
const SHIPS = 8; // public ships: SHIP1..SHIP8
const CROWDED = 26; // a public ship takes no more strangers than this

const cleanName = (s) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14) || 'Sailor';
/** What someone looks like: a few small numbers and words, nothing else. */
function cleanLook(l) {
  const out = {};
  if (!l || typeof l !== 'object') return out;
  for (const k of ['body', 'skin', 'hair', 'hairCol', 'suit', 'hat', 'beard', 'glasses', 'seed']) {
    const v = l[k];
    if (Number.isInteger(v) && v >= 0 && v < 1e6) out[k] = v;
    else if (typeof v === 'string' && /^[a-z]{1,12}$/.test(v)) out[k] = v;
  }
  return out;
}
// (the ways through the ship never change, so every room in this process shares them)
let ways = null;

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.socks = new Map();
    this.budget = new Map();
    this.sim = null;
    this.timer = null;
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    // the game lives in memory: after a restart old sockets come back in through the front door
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1012, 'restart');
      } catch {}
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/count') {
      const s = this.sim;
      return Response.json({ n: s ? s.humans.length : 0, lobby: !s || s.phase === 'lobby' });
    }
    if (!this.sim) {
      const world = makeWorld();
      ways ||= new Nav(world, SEATS[0]);
      this.sim = new Sim({ world, nav: ways, now: Date.now(), open: /^SHIP\d$/.test(url.searchParams.get('code') || ''), send: (ids, m) => this.out(ids, m) }); // prettier-ignore
    }
    let look = {};
    try {
      look = cleanLook(JSON.parse((url.searchParams.get('look') || '{}').slice(0, 400)));
    } catch {}
    const key = (url.searchParams.get('key') || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
    const { 0: client, 1: server } = new WebSocketPair();
    const id = 'p' + crypto.randomUUID().replace(/-/g, '').slice(0, 9);
    // (a tab that is still open with the same key makes way for the new one)
    const old = key && this.sim.players.find((p) => p && !p.bot && p.key === key);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, joined: Date.now() });
    this.socks.set(id, server);
    if (old && this.socks.has(old.id)) {
      const ws = this.socks.get(old.id);
      this.socks.delete(old.id);
      ws.serializeAttachment({ id: old.id, gone: true });
      try {
        ws.close(4001, 'elsewhere');
      } catch {}
    }
    this.sim.now = Math.max(this.sim.now, Date.now());
    if (!this.sim.join(id, cleanName(url.searchParams.get('name')), look, key || id)) {
      this.socks.delete(id);
      server.serializeAttachment({ id, gone: true });
      server.close(4003, 'full');
    } else this.run();
    return new Response(null, { status: 101, webSocket: client });
  }

  out(ids, msg) {
    const s = JSON.stringify(msg);
    for (const id of ids) {
      try {
        this.socks.get(id)?.send(s);
      } catch {}
    }
  }
  run() {
    if (this.timer) return;
    let n = 0;
    this.timer = setInterval(() => {
      const now = Date.now();
      if (++n % 50 === 0) this.sweep(now);
      if (!this.socks.size) {
        // everybody has left: the next ones start afresh
        if (!this.sim.list.some((p) => p.off && now - p.off < 40000 && this.sim.phase !== 'lobby')) {
          clearInterval(this.timer);
          this.timer = this.sim = null;
          return;
        }
      }
      try {
        this.sim.tick(now);
      } catch (e) {
        console.error('tick', e?.stack || e);
      }
    }, TICK);
  }

  allowed(id, kind, rate, now) {
    const k = kind + id;
    const b = this.budget.get(k) || { n: rate * 2, t: now };
    b.n = Math.min(rate * 2, b.n + ((now - b.t) / 1000) * rate);
    b.t = now;
    this.budget.set(k, b);
    if (b.n < 1) return false;
    b.n--;
    return true;
  }
  webSocketMessage(ws, msg) {
    const from = ws.deserializeAttachment();
    if (!from || from.gone || !this.sim) return;
    const now = Date.now();
    if (typeof msg !== 'string') {
      if (msg.byteLength < 8 || msg.byteLength > MAX_VOICE || !this.allowed(from.id, 'v', VOICE_RATE, now)) return; // prettier-ignore
      const to = this.sim.hearers(from.id);
      if (!to || !to.ids.length) return;
      const out = new Uint8Array(msg.byteLength + 1);
      out[0] = to.from;
      out.set(new Uint8Array(msg), 1);
      for (const id of to.ids) {
        try {
          this.socks.get(id)?.send(out);
        } catch {}
      }
      return;
    }
    if (msg === PING) {
      ws.send(PONG);
      return;
    }
    if (msg.length > MAX_MSG || !this.allowed(from.id, 'm', RATE, now)) return;
    let m;
    try {
      m = JSON.parse(msg);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'look') {
      m.l = cleanLook(m.l);
      m.n = m.n ? cleanName(m.n) : '';
    }
    this.sim.now = Math.max(this.sim.now, now);
    this.sim.message(from.id, m);
  }

  /** Drops sockets that have stopped pinging. */
  sweep(now) {
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (!a || a.gone) continue;
      const pinged = this.ctx.getWebSocketAutoResponseTimestamp(ws);
      if (now - Math.max(a.joined, pinged ? pinged.getTime() : 0) > STALE_MS) this.gone(ws);
    }
  }
  webSocketClose(ws) {
    this.gone(ws);
  }
  webSocketError(ws) {
    this.gone(ws);
  }
  gone(ws) {
    const a = ws.deserializeAttachment();
    if (!a || a.gone) return;
    ws.serializeAttachment({ ...a, gone: true });
    this.socks.delete(a.id);
    this.budget.delete('m' + a.id);
    this.budget.delete('v' + a.id);
    try {
      ws.close(1000, 'bye');
    } catch {}
    this.sim?.leave(a.id);
  }
}

const room = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code));

/** The public ship to board: one still in port with the most people on it, so strangers meet. */
async function board(env) {
  const list = await Promise.all(
    Array.from({ length: SHIPS }, async (_, i) => {
      const code = `SHIP${i + 1}`;
      try {
        return { code, ...(await (await room(env, code).fetch('https://room/count')).json()) };
      } catch {
        return { code, n: MAX, lobby: false };
      }
    }),
  );
  const open = list.filter((c) => c.lobby && c.n < CROWDED).sort((a, b) => b.n - a.n);
  const any = list.filter((c) => c.n < CROWDED).sort((a, b) => a.n - b.n);
  const all = list.reduce((s, c) => s + (c.n < MAX ? c.n : 0), 0);
  return { ...(open[0] || any[0] || list[0]), all };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]{4,8})$/);
    if (m) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 }); // prettier-ignore
      url.searchParams.set('code', m[1]);
      return room(env, m[1]).fetch(new Request(url, request));
    }
    if (url.pathname === '/ships') return Response.json(await board(env), { headers: { 'cache-control': 'no-store' } }); // prettier-ignore
    return env.ASSETS.fetch(request);
  },
};
