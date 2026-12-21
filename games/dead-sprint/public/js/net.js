// Lightweight WebSocket room client for Dead Sprint online play (relative /ws/:code URL).
export class Net {
  constructor(handlers = {}) {
    this.h = handlers;
    this.ws = null;
    this.id = '';
    this.hostId = '';
    this.isHost = false;
    this.connected = false;
    this.peers = new Map();
    this.pingTimer = 0;
  }

  connect(code, name) {
    this.close();
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const base = location.pathname.startsWith('/play/') ? location.pathname.replace(/\/$/, '') : '';
    const url = `${proto}//${location.host}${base}/ws/${encodeURIComponent(code)}?name=${encodeURIComponent(name || 'Runner')}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    // (a socket we already left can still report: its news must not touch the one in use now)
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.connected = true;
      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === 1) this.ws.send('{"t":"ping"}');
      }, 12000);
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!msg || msg.t === 'pong') return;
      if (msg.t === 'welcome') {
        this.id = msg.id;
        this.hostId = msg.host;
        this.isHost = this.id === this.hostId;
        this.peers.clear();
        for (const p of msg.peers || []) {
          if (p.id !== this.id) this.peers.set(p.id, p.name);
        }
        this.h.onWelcome?.(msg);
      } else if (msg.t === 'join') {
        this.hostId = msg.host;
        this.isHost = this.id === this.hostId;
        if (msg.id !== this.id) this.peers.set(msg.id, msg.name);
        this.h.onJoin?.(msg);
      } else if (msg.t === 'leave') {
        this.hostId = msg.host;
        this.isHost = this.id === this.hostId;
        this.peers.delete(msg.id);
        this.h.onLeave?.(msg);
      } else if (msg.f && msg.m) {
        this.h.onMsg?.(msg.f, msg.m);
      }
    };

    ws.onerror = () => {
      if (this.ws === ws && !this.connected)
        this.h.onError?.('Could not join: the room is full or you are offline.');
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      const was = this.connected;
      this.connected = false;
      clearInterval(this.pingTimer);
      if (was) this.h.onClose?.();
    };
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== 1) return;
    try {
      this.ws.send(JSON.stringify(obj));
    } catch {}
  }

  close() {
    clearInterval(this.pingTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    this.connected = false;
    this.peers.clear();
  }
}
