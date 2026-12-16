import { DurableObject } from 'cloudflare:workers';

const MAX_PLAYERS = 6;
const MAX_MSG = 64 * 1024;
const PING = '{"t":"ping"}';
const PONG = '{"t":"pong"}';
// A socket that has not pinged for this long is a phone that lost its network: drop it so the room
// (and the host role, which runs the bots) moves on instead of waiting for TCP to notice.
const STALE_MS = 30000;

// One Durable Object per room code. It only relays messages between the
// players in that room; the game itself runs in each player's browser.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // answered by the runtime without waking the object: a cheap keepalive for every client
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    this.lastSweep = 0;
  }

  async fetch(request) {
    this.sweep(Date.now(), true);
    const url = new URL(request.url);
    const name =
      (url.searchParams.get('name') || 'Pilot')
        .replace(/[^\p{L}\p{N} _.-]/gu, '')
        .trim()
        .slice(0, 14) || 'Pilot';
    if (this.players().length >= MAX_PLAYERS) {
      return new Response('Room is full', { status: 403 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    const id = 'p' + crypto.randomUUID().replace(/-/g, '').slice(0, 7);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, name, joined: Date.now() });
    const list = this.players();
    server.send(JSON.stringify({ t: 'welcome', id, host: list[0].id, peers: list }));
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

  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_MSG) return;
    const from = ws.deserializeAttachment();
    if (!from || from.gone) return;
    if (msg === PING) {
      try {
        ws.send(PONG);
      } catch {}
      return;
    }
    let to = null;
    try {
      const m = JSON.parse(msg);
      if (!m || typeof m !== 'object') return;
      to = typeof m.to === 'string' ? m.to : null;
    } catch {
      return;
    }
    const out = `{"f":"${from.id}","m":${msg}}`;
    for (const o of this.ctx.getWebSockets()) {
      if (o === ws) continue;
      const a = o.deserializeAttachment();
      if (!a || a.gone || (to && a.id !== to)) continue;
      try {
        o.send(out);
      } catch {}
    }
    this.sweep(Date.now());
  }

  /** Drop sockets that stopped pinging (checked at most every 5 s, while anyone is talking). */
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
    try {
      ws.close(1000, 'bye');
    } catch {}
    const list = this.players(a.id);
    this.broadcast({ t: 'leave', id: a.id, host: list[0] ? list[0].id : null }, a.id);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]{4,8})$/);
    if (m) {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected a WebSocket', { status: 426 });
      }
      const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
