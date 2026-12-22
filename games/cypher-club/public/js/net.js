// Relative-URL WebSocket room client (works standalone and under /play/cypher-club/), and the clock the music runs by.
const wall = () => performance.timeOrigin + performance.now();
/** The server's time, as near as it can be known: the answer that came back quickest is trusted most. */
export const clock = {
  off: 0,
  best: Infinity,
  known: false,
  now() {
    return wall() + this.off;
  },
  learn(sent, server) {
    const rtt = wall() - sent;
    if (rtt < 0 || rtt > 4000) return;
    if (rtt > this.best * 1.4 + 12) return;
    const off = server + rtt / 2 - wall();
    // the first answer sets it; later ones only nudge it, so the music never jumps
    this.off = this.known && Math.abs(off - this.off) < 250 ? this.off + (off - this.off) * 0.35 : off;
    this.best = Math.min(this.best * 1.02 + 0.5, rtt);
    this.known = true;
  },
};

export class Net {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.id = null;
    this.host = null;
    this.code = '';
    this.peers = new Map();
    this.timers = [];
  }
  get connected() {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN && !!this.id;
  }
  get open() {
    return /^FLOOR\d$/.test(this.code);
  }
  /** Finds the public floor with people on it: {code, n, all}, or null when offline. */
  async floor() {
    try {
      const r = await fetch(new URL('floor', location.href), {
        cache: 'no-store',
        signal: AbortSignal.timeout?.(6000),
      });
      const j = await r.json();
      return /^FLOOR\d$/.test(j.code) ? { code: j.code, n: +j.n || 0, all: +j.all || 0 } : null;
    } catch {
      return null;
    }
  }
  connect(code, name) {
    this.disconnect();
    this.code = code;
    const url = new URL(`ws/${code}?name=${encodeURIComponent(name || 'Dancer')}`, location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(url.toString());
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.pinged = performance.now();
      this.stop();
      this.timers = [setInterval(() => this.ping(), 6000), setInterval(() => this.ask(), 20000)];
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws || ev.data === '{"t":"pong"}') return;
      let msg = null;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'time') clock.learn(msg.c, msg.s);
      else if (msg.t === 'welcome') {
        this.id = msg.id;
        this.host = msg.host;
        this.peers.clear();
        for (const p of msg.peers || []) if (p.id !== this.id) this.peers.set(p.id, p.name);
        if (!clock.known && Number.isFinite(msg.now)) clock.off = msg.now - wall();
        for (const d of [0, 150, 400, 900, 1700]) setTimeout(() => this.ws === ws && this.ask(), d);
        this.handlers.welcome?.(msg);
      } else if (msg.t === 'join') {
        this.host = msg.host || this.host;
        if (msg.id !== this.id) this.peers.set(msg.id, msg.name);
        this.handlers.join?.(msg);
      } else if (msg.t === 'leave') {
        this.host = msg.host || this.host;
        this.peers.delete(msg.id);
        this.handlers.leave?.(msg);
      } else if (msg.t === 'epoch') this.handlers.epoch?.(msg);
      else if (typeof msg.f === 'string' && msg.m && typeof msg.m === 'object')
        this.handlers.msg?.(msg.f, msg.m);
    };
    // (a refused join closes without ever opening a room: say why it may have failed)
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.stop();
      const joined = !!this.id;
      this.ws = null;
      this.id = null;
      this.host = null;
      this.peers.clear();
      this.handlers.closed?.(joined);
    };
  }
  /** Asks the server what time it is. */
  ask() {
    this.send({ t: 'time', c: wall() });
  }
  /** Tells the server this player is still here. Called often; it sends one every 11 seconds at most. */
  ping() {
    const now = performance.now();
    if (this.ws?.readyState !== WebSocket.OPEN || now - this.pinged < 11000) return;
    this.pinged = now;
    this.ws.send('{"t":"ping"}');
  }
  send(obj, to = null) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(to ? { ...obj, to } : obj));
    } catch {}
  }
  stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
  }
  disconnect() {
    this.stop();
    const ws = this.ws;
    this.ws = null;
    this.id = null;
    this.host = null;
    this.peers.clear();
    try {
      ws?.close(1000, 'bye');
    } catch {}
  }
}
/** A code for a private room: letters that cannot be mistaken for one another. */
export function newCode() {
  const A = 'ABCDEGHJKMNPQRSTUVWXYZ';
  const r = crypto.getRandomValues(new Uint8Array(5));
  const c = [...r].map((n) => A[n % A.length]).join('');
  return c === 'FLOOR' ? 'DANCE' : c;
}
export const cleanCode = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
