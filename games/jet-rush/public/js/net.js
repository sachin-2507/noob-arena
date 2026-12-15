// Online rooms: one WebSocket to a room code. The server only relays messages (src/worker.js);
// the first player in the room is the host: it picks the track, starts races and runs the bots.

export class Net {
  /** on: { welcome(m), join(m), leave(m), msg(from, m), status(s) } */
  constructor(on) {
    this.on = on;
    this.ws = null;
    this.want = false;
    this.id = null;
    this.host = null;
    this.peers = new Map(); // id -> name
  }

  connect(code, name) {
    this.code = code;
    this.name = name;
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
    const base = location.pathname.replace(/[^/]*$/, ''); // works inside the lobby at /play/jet-rush/ too
    const ws = new WebSocket(
      `${proto}//${location.host}${base}ws/${this.code}?name=${encodeURIComponent(this.name)}`,
    );
    this.ws = ws;
    ws.onopen = () => {
      this.tries = 0;
      this.on.status('online');
    };
    ws.onmessage = (e) => {
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.t === 'welcome') {
        this.id = m.id;
        this.host = m.host;
        this.peers = new Map(m.peers.map((p) => [p.id, p.name]));
        this.on.welcome(m);
      } else if (m.t === 'join') {
        this.peers.set(m.id, m.name);
        this.host = m.host;
        this.on.join(m);
      } else if (m.t === 'leave') {
        this.peers.delete(m.id);
        this.host = m.host;
        this.on.leave(m);
      } else if (m.f && m.m) this.on.msg(m.f, m.m);
    };
    ws.onclose = (e) => {
      if (ws !== this.ws) return;
      if (!this.want) return;
      if (e.code === 1008 || this.tries > 4) {
        this.want = false;
        this.on.status('closed', e.reason || '');
        return;
      }
      this.on.status('reconnecting');
      this.retry = setTimeout(() => this.open(), Math.min(4000, 600 * 2 ** this.tries++));
    };
  }

  get isHost() {
    return this.id && this.id === this.host;
  }

  send(obj, to) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(to ? { ...obj, to } : obj));
  }

  leave() {
    this.want = false;
    clearTimeout(this.retry);
    if (this.ws) {
      this.ws.onclose = null;
      try {
        this.ws.close(1000, 'bye');
      } catch {}
    }
    this.ws = null;
    this.id = null;
    this.peers.clear();
  }
}
