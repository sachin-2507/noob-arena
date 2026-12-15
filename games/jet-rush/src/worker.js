import { DurableObject } from 'cloudflare:workers';

const MAX_PLAYERS = 6;
const MAX_MSG = 64 * 1024;

// One Durable Object per room code. It only relays messages between the
// players in that room; the game itself runs in each player's browser.
export class Room extends DurableObject {
  async fetch(request) {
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
    if (!from) return;
    let to = null;
    try {
      to = JSON.parse(msg).to || null;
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
