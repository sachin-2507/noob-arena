import { DurableObject } from 'cloudflare:workers';

const MAX_PLAYERS = 4;
const MAX_MSG = 64 * 1024;
const PING = '{"t":"ping"}';
const PONG = '{"t":"pong"}';
// A socket that has not pinged for this long is a dead phone in a pocket: drop it so the room
// (and the host role) moves on instead of waiting for TCP to notice.
const STALE_MS = 30000;

const cleanName = (s) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, 14) || 'Hero';
const randomId = () => 'p' + crypto.randomUUID().replace(/-/g, '').slice(0, 7);
const randomKey = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

// One Durable Object per room code. It only relays messages between the players in the room; the
// game (simulation, bots) runs on the host's browser. The oldest player is the host.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Answered by the runtime without waking the object: cheap keepalive for every client.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    this.lastSweep = 0;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const name = cleanName(url.searchParams.get('name'));
    const rid = url.searchParams.get('rid') || '';
    const rkey = url.searchParams.get('key') || '';
    const { 0: client, 1: server } = new WebSocketPair();
    this.sweep(Date.now(), true);

    // Reconnect: the same player gets the same id back (their hero slot stays theirs). If the old
    // socket is still hanging around it is replaced silently and keeps its place in the host order.
    let joined = Date.now();
    let id = null;
    let key = randomKey();
    let replaced = false;
    let denied = false;
    if (/^p[0-9a-f]{7}$/.test(rid) && rkey) {
      for (const ws of this.ctx.getWebSockets()) {
        const a = ws.deserializeAttachment();
        if (!a || a.id !== rid) continue;
        if (a.key !== rkey) {
          denied = true;
          break;
        }
        id = rid;
        key = rkey;
        if (!a.gone) {
          joined = a.joined;
          replaced = true;
          ws.serializeAttachment({ ...a, gone: true, replaced: true });
          try {
            ws.close(4000, 'replaced');
          } catch {}
        }
      }
      // The old socket may already be fully gone (hibernation dropped it): the key is all we can
      // check then, so accept the id if nobody else is using it.
      if (denied) id = null;
      else if (!id && !this.players().some((p) => p.id === rid)) {
        id = rid;
        key = rkey;
      }
    }
    if (!id) id = randomId();

    if (!replaced && this.players().length >= MAX_PLAYERS) {
      // A plain (non-hibernating) socket that says why and closes: the browser gets a clear reason
      // instead of a generic failed upgrade.
      server.accept();
      server.send(JSON.stringify({ t: 'err', code: 'full', m: 'Room is full', fatal: true }));
      server.close(4003, 'Room is full');
      return new Response(null, { status: 101, webSocket: client });
    }

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id, name, key, joined });
    const list = this.players();
    const host = list[0].id;
    server.send(
      JSON.stringify({
        t: 'welcome',
        id,
        key,
        host,
        peers: list.map((p) => ({ id: p.id, name: p.name })),
        resumed: id === rid,
      }),
    );
    this.broadcast({ t: 'join', id, name, host }, id);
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
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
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
