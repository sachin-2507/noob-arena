// Relative-URL WebSocket room client for Chameleon Hide (works standalone and under /play/chameleon-hide/).
export class Net {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.id = null;
    this.host = null;
    this.code = '';
    this.peers = new Map();
    this.pingTimer = 0;
  }

  get connected() {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN && !!this.id;
  }

  get isHost() {
    return !!this.id && this.id === this.host;
  }

  connect(code, name) {
    this.disconnect();
    this.code = code;
    const url = new URL(`ws/${code}?name=${encodeURIComponent(name || 'Camo')}`, location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

    const ws = new WebSocket(url.toString());
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      this.pinged = performance.now();
      this.pingTimer = setInterval(() => this.ping(), 6000);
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
      if (msg.t === 'welcome') {
        this.id = msg.id;
        this.host = msg.host;
        this.peers.clear();
        for (const p of msg.peers || []) {
          if (p.id !== this.id) this.peers.set(p.id, p.name);
        }
        this.handlers.welcome?.(msg);
      } else if (msg.t === 'join') {
        this.host = msg.host || this.host;
        if (msg.id !== this.id) this.peers.set(msg.id, msg.name);
        this.handlers.join?.(msg);
      } else if (msg.t === 'leave') {
        this.host = msg.host || this.host;
        this.peers.delete(msg.id);
        this.handlers.leave?.(msg);
      } else if (msg.f && msg.m && typeof msg.m === 'object') {
        this.handlers.msg?.(msg.f, msg.m);
      }
    };

    // (a refused join closes without ever opening a room: say why it may have failed)
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      const joined = !!this.id;
      this.ws = null;
      this.id = null;
      this.host = null;
      this.peers.clear();
      this.handlers.status?.(
        'closed',
        joined ? 'Connection lost.' : 'Could not join: the room is full or you are offline.',
      );
    };
  }

  /** Tells the server this player is still here. Called often; it sends one every 11 seconds at most. */
  ping() {
    const now = performance.now();
    if (this.ws?.readyState !== WebSocket.OPEN || now - this.pinged < 11000) return;
    this.pinged = now;
    this.ws.send('{"t":"ping"}');
  }

  send(obj, to = null) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const payload = to ? { ...obj, to } : obj;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {}
  }

  disconnect() {
    clearInterval(this.pingTimer);
    this.pingTimer = 0;
    const ws = this.ws;
    this.ws = null;
    this.id = null;
    this.host = null;
    this.peers.clear();
    if (ws) {
      try {
        ws.close(1000, 'bye');
      } catch {}
    }
  }
}
