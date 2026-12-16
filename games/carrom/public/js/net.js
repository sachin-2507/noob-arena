// Online play: one WebSocket to the room. Reconnects by itself (phones drop the connection
// when you switch apps), and the server gives you your seat back.

const PID_KEY = 'carrom-pid';
export const pid = (() => {
  let p = null;
  try {
    p = localStorage.getItem(PID_KEY);
  } catch {}
  if (!p) {
    p = 'p' + Math.random().toString(36).slice(2, 12);
    try {
      localStorage.setItem(PID_KEY, p);
    } catch {}
  }
  return p;
})();

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () =>
  Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');

export class Net {
  /** on: { msg(m), status('online' | 'reconnecting' | 'closed', text) } */
  constructor(on) {
    this.on = on;
    this.ws = null;
    this.want = false;
    this.tries = 0;
    this.retry = null;
    this.hello = null;
    // A connection can die without the browser noticing (phone changes network, laptop sleeps).
    // Ping now and then; if the server has gone quiet, connect again.
    setInterval(() => {
      if (!this.want || !this.ws || this.ws.readyState !== 1) return;
      if (Date.now() - this.heard > 40000) return this.open();
      this.send({ t: 'ping' });
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.want && (!this.ws || this.ws.readyState > 1))
        this.open();
    });
  }

  connect(code, hello) {
    this.code = code;
    this.hello = hello;
    this.want = true;
    this.tries = 0;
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
    // relative to the page, so it also works inside the lobby at /play/carrom/
    const base = location.pathname.replace(/[^/]*$/, '');
    const ws = new WebSocket(`${proto}//${location.host}${base}ws/${this.code}`);
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      this.heard = Date.now();
      ws.send(JSON.stringify({ t: 'hello', pid, ...this.hello }));
      this.on.status('online');
    };
    ws.onmessage = (e) => {
      this.heard = Date.now();
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.t === 'err' && m.fatal) this.want = false;
      this.on.msg(m);
    };
    ws.onclose = (e) => {
      if (ws !== this.ws) return;
      if (!this.want || e.code === 4000 || e.code === 4001) {
        this.want = false;
        this.on.status('closed', e.code === 4000 ? 'This game was opened in another tab.' : '');
        return;
      }
      this.on.status('reconnecting');
      const wait = Math.min(5000, 600 * 2 ** this.tries++);
      this.retry = setTimeout(() => this.open(), wait);
    };
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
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
