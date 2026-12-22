import { DurableObject } from 'cloudflare:workers';

const MAX_PLAYERS = 14;
const MAX_MSG = 1500;
const RATE = 24; // messages a second from one player, with room for a burst
const PING = '{"t":"ping"}';
const PONG = '{"t":"pong"}';
// Drop sockets that stop pinging, so nobody dances on as a ghost.
const STALE_MS = 30000;
const FLOORS = 8; // public dance floors: FLOOR1..FLOOR8
const CROWDED = 12; // a public floor takes no more strangers than this (friends with its code still fit)

const cleanName = (s) =>
  (s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14) || 'Dancer';

// One Durable Object per room. It passes messages on and keeps the clock everyone's music runs by; the dancing itself
// is worked out in each browser from that clock.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    this.lastSweep = 0;
    this.budget = new Map();
  }

  async fetch(request) {
    this.sweep(Date.now(), true);
    const url = new URL(request.url);
    if (url.pathname === '/count') return Response.json({ n: this.players().length });
    if (this.players().length >= MAX_PLAYERS) return new Response('Room is full', { status: 403 });
    const name = cleanName(url.searchParams.get('name'));
    const open = /^FLOOR\d$/.test(url.searchParams.get('code') || '');
    const { 0: client, 1: server } = new WebSocketPair();
    const id = 'p' + crypto.randomUUID().replace(/-/g, '').slice(0, 7);
    // a room everyone has left starts the next night with the club's own music
    if (!this.players().length) await this.ctx.storage.delete('epoch');
    const epoch = open ? null : ((await this.ctx.storage.get('epoch')) ?? null);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, name, open, joined: Date.now() });
    const list = this.players();
    server.send(
      JSON.stringify({
        t: 'welcome',
        id,
        host: list[0].id,
        now: Date.now(),
        epoch,
        peers: list.map((p) => ({ id: p.id, name: p.name })),
      }),
    );
    this.broadcast({ t: 'join', id, name, host: list[0].id }, id);
    return new Response(null, { status: 101, webSocket: client });
  }

  players(exceptId) {
    const out = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.id !== exceptId && !a.gone) out.push(a);
    }
    return out.sort((x, y) => x.joined - y.joined);
  }

  broadcast(obj, exceptId) {
    const s = JSON.stringify(obj);
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (!a || a.id === exceptId || a.gone) continue;
      try {
        ws.send(s);
      } catch {}
    }
  }

  /** Too many messages from one player are dropped. */
  allowed(id, now) {
    const b = this.budget.get(id) || { n: RATE * 2, t: now };
    b.n = Math.min(RATE * 2, b.n + ((now - b.t) / 1000) * RATE);
    b.t = now;
    this.budget.set(id, b);
    if (b.n < 1) return false;
    b.n--;
    return true;
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_MSG) return;
    const from = ws.deserializeAttachment();
    if (!from || from.gone) return;
    const now = Date.now();
    if (msg === PING) {
      try {
        ws.send(PONG);
      } catch {}
      return;
    }
    if (!this.allowed(from.id, now)) return;
    let m;
    try {
      m = JSON.parse(msg);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'time') {
      if (Number.isFinite(m.c)) ws.send(JSON.stringify({ t: 'time', c: m.c, s: now }));
      return;
    }
    if (m.t === 'epoch') {
      // somebody picked a song: in a private room only, and the same start for all
      if (from.open || !Number.isFinite(m.e) || now - m.e < -5000 || now - m.e > 36e5) return;
      await this.ctx.storage.put('epoch', m.e);
      this.broadcast({ t: 'epoch', e: m.e, by: from.id });
      return;
    }
    const to = typeof m.to === 'string' ? m.to : null;
    const out = `{"f":"${from.id}","m":${msg}}`;
    for (const o of this.ctx.getWebSockets()) {
      if (o === ws) continue;
      const a = o.deserializeAttachment();
      if (!a || a.gone || (to && a.id !== to)) continue;
      try {
        o.send(out);
      } catch {}
    }
    this.sweep(now);
  }

  sweep(now, force) {
    if (!force && now - this.lastSweep < 5000) return;
    this.lastSweep = now;
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (!a || a.gone) continue;
      const pinged = this.ctx.getWebSocketAutoResponseTimestamp(ws);
      const last = Math.max(a.joined, pinged ? pinged.getTime() : 0);
      if (now - last > STALE_MS) this.leave(ws);
    }
  }

  webSocketClose(ws) {
    this.leave(ws);
  }
  webSocketError(ws) {
    this.leave(ws);
  }

  leave(ws) {
    const a = ws.deserializeAttachment();
    if (!a || a.gone) return;
    ws.serializeAttachment({ ...a, gone: true });
    this.budget.delete(a.id);
    try {
      ws.close(1000, 'bye');
    } catch {}
    const list = this.players(a.id);
    this.broadcast({ t: 'leave', id: a.id, host: list[0] ? list[0].id : null }, a.id);
  }
}

const room = (env, code) => env.ROOMS.get(env.ROOMS.idFromName(code));

/** The public floor to walk in on: the fullest that still has room, so people meet. */
async function floor(env) {
  const counts = await Promise.all(
    Array.from({ length: FLOORS }, async (_, i) => {
      const code = `FLOOR${i + 1}`;
      try {
        const r = await room(env, code).fetch('https://room/count');
        return { code, n: (await r.json()).n };
      } catch {
        return { code, n: MAX_PLAYERS };
      }
    }),
  );
  const open = counts.filter((c) => c.n < CROWDED).sort((a, b) => b.n - a.n);
  const all = counts.reduce((s, c) => s + (c.n < MAX_PLAYERS ? c.n : 0), 0);
  return { ...(open[0] || counts[FLOORS - 1]), all };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]{4,8})$/);
    if (m) {
      if (request.headers.get('Upgrade') !== 'websocket')
        return new Response('Expected a WebSocket', { status: 426 });
      url.searchParams.set('code', m[1]);
      return room(env, m[1]).fetch(new Request(url, request));
    }
    if (url.pathname === '/floor')
      return Response.json(await floor(env), { headers: { 'cache-control': 'no-store' } });
    return env.ASSETS.fetch(request);
  },
};
