// Online play: one WebSocket to the room. It connects again by itself (phones drop the line when you switch apps) and
// the server gives you your seat back. It also keeps the room's clock, so every match ends for everyone at the same moment.
const PID_KEY = 'rocket-rustlers-pid';
export const pid = (() => {
  let p = null;
  try {
    p = localStorage.getItem(PID_KEY);
  } catch {}
  if (!/^p[a-z0-9]{8,20}$/.test(p || '')) {
    p = 'p' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
    try {
      localStorage.setItem(PID_KEY, p);
    } catch {}
  }
  return p;
})();

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => LETTERS[b % LETTERS.length]).join('');

export class Net {
  /** on: { msg(m), status('online' | 'reconnecting' | 'closed', text) } */
  constructor(on) {
    this.on = on;
    this.ws = null;
    this.want = false;
    this.tries = 0;
    this.off = 0; // server time minus ours
    this.rtt = Infinity;
    this.heard = 0;
    setInterval(() => {
      if (!this.want || !this.ws || this.ws.readyState !== 1) return;
      if (Date.now() - this.heard > 14000) return this.open();
      this.ping();
    }, 4000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.want && (!this.ws || this.ws.readyState > 1)) this.open();
      // while you look at something else, someone else's device runs the bots, and soon a bot fights on for you
      else if (this.want) this.send({ t: 'away', v: document.hidden ? 1 : 0 });
    });
  }
  now() {
    return Date.now() + this.off;
  }
  ping() {
    this.send({ t: 'ping', c: Date.now() });
  }
  connect(code, hello) {
    this.code = code;
    this.hello = hello;
    this.want = true;
    this.tries = 0;
    this.rtt = Infinity;
    this.open();
  }
  open() {
    clearTimeout(this.retry);
    if (this.ws) {
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {}
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    // relative to the page, so it also works inside the lobby at /play/rocket-rustlers/
    const base = location.pathname.replace(/[^/]*$/, '');
    const ws = new WebSocket(`${proto}//${location.host}${base}ws/${this.code}`);
    this.ws = ws;
    this.heard = Date.now();
    ws.onopen = () => {
      this.tries = 0;
      this.heard = Date.now();
      ws.send(JSON.stringify({ t: 'hello', pid, ...this.hello, away: document.hidden }));
      for (let i = 0; i < 4; i++) setTimeout(() => ws === this.ws && this.ping(), i * 220);
      this.on.status('online');
    };
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      this.heard = Date.now();
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.t === 'pong') {
        const now = Date.now(),
          rtt = now - m.c;
        // the fastest answer tells the time best; let old ones fade so a changed clock is noticed
        this.rtt += 6;
        if (rtt >= 0 && rtt <= this.rtt) {
          this.rtt = rtt;
          this.off = m.s - (m.c + now) / 2;
        }
        return;
      }
      if (m.t === 'err' && m.fatal) this.want = false;
      this.on.msg(m);
    };
    ws.onclose = (e) => {
      if (ws !== this.ws) return;
      if (!this.want || e.code === 4000 || e.code === 4001) {
        this.want = false;
        this.on.status('closed', e.code === 4000 ? 'This game was opened in another tab.' : e.reason || '');
        return;
      }
      this.on.status('reconnecting');
      this.retry = setTimeout(() => this.open(), Math.min(5000, 500 * 2 ** this.tries++));
    };
  }
  send(o) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o));
  }
  leave() {
    this.send({ t: 'leave' });
    this.want = false;
    clearTimeout(this.retry);
    if (this.ws) {
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {}
    }
    this.ws = null;
  }
}
