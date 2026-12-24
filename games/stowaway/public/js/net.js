// The way to the game: over the wire to a ship on the server, or to one that runs right here when you play alone.
import { Sim } from './sim.js';

export class Net {
  constructor(on = {}) {
    this.on = on; // msg(m), voice(buffer), state('open' | 'lost' | 'closed' | 'full' | 'elsewhere')
    this.ws = null;
    this.code = '';
    this.tries = 0;
  }
  get connected() {
    return this.ws?.readyState === WebSocket.OPEN;
  }
  /** The public ship with people on it: { code, n, all }, or null when offline. */
  static async ships() {
    try {
      const r = await fetch(new URL('ships', location.href), { cache: 'no-store', signal: AbortSignal.timeout?.(6000) }); // prettier-ignore
      const j = await r.json();
      return /^SHIP\d$/.test(j.code) ? { code: j.code, n: +j.n || 0, all: +j.all || 0 } : null;
    } catch {
      return null;
    }
  }
  connect(code, me) {
    this.close();
    this.code = code;
    this.me = me;
    this.wanted = true;
    this.open();
  }
  open() {
    const { name, look, key } = this.me;
    const url = new URL(`ws/${this.code}`, location.href);
    url.search = new URLSearchParams({ name, key, look: JSON.stringify(look) });
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    let live = false;
    ws.onmessage = (e) => {
      if (this.ws !== ws || e.data === '{"t":"pong"}') return;
      if (typeof e.data !== 'string') return this.on.voice?.(e.data);
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!live) {
        live = true;
        this.tries = 0;
        this.on.state?.('open');
      }
      this.on.msg?.(m);
    };
    ws.onopen = () => {
      clearInterval(this.beat);
      this.beat = setInterval(() => this.ws === ws && this.connected && ws.send('{"t":"ping"}'), 10000);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      clearInterval(this.beat);
      this.ws = null;
      if (!this.wanted) return;
      if (e.code === 4003 || e.code === 4001) {
        this.wanted = false;
        return this.on.state?.(e.code === 4003 ? 'full' : 'elsewhere');
      }
      if (++this.tries > 8) {
        this.wanted = false;
        return this.on.state?.('closed');
      }
      this.on.state?.('lost');
      this.again = setTimeout(() => this.wanted && this.open(), Math.min(4000, 400 * this.tries));
    };
  }
  send(m) {
    if (this.connected) this.ws.send(JSON.stringify(m));
  }
  voice(bytes) {
    // (a line that is choking drops voice first)
    if (this.connected && this.ws.bufferedAmount < 12000) this.ws.send(bytes);
  }
  tick() {}
  close() {
    this.wanted = false;
    clearTimeout(this.again);
    clearInterval(this.beat);
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close(1000, 'bye');
    } catch {}
  }
}

/** The same game, run in this browser: you and the bots. */
export class Solo {
  constructor(on, me, cfg, parts) {
    this.on = on;
    this.solo = true;
    this.code = '';
    this.t = 0;
    this.last = performance.now();
    this.queue = [];
    this.sim = new Sim({ ...parts, cfg, now: 0, send: (ids, m) => this.queue.push(m) });
    this.sim.join('me', me.name, me.look, 'me');
  }
  get connected() {
    return true;
  }
  send(m) {
    // (copied, as the wire would)
    this.sim.message('me', JSON.parse(JSON.stringify(m)));
  }
  voice() {}
  tick(paused) {
    const now = performance.now();
    const gap = Math.min(250, now - this.last);
    this.last = now;
    if (!paused) {
      this.t += gap;
      if (this.t - this.sim.now >= 45) this.sim.tick(this.t);
    }
    for (const m of this.queue.splice(0)) this.on.msg?.(m);
  }
  close() {
    this.sim = null;
    this.tick = () => {};
    this.send = () => {};
  }
}
/** A code for a private ship: letters that cannot be mistaken for one another. */
export function newCode() {
  const A = 'ABCDEGHJKMNPQRTUVWXYZ';
  const r = crypto.getRandomValues(new Uint8Array(5));
  return [...r].map((n) => A[n % A.length]).join('');
}
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); // prettier-ignore
