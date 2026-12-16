// Online rooms: one WebSocket to a room code (src/worker.js relays messages, nothing else). The oldest
// player in the room is the host: it runs the simulation and the bots. createLocalNet() has the same
// interface for solo play, with this client as the host and nobody else in the room.
//
//   net.connect(code, name) / net.close()
//   net.id, net.host, net.isHost, net.peers (Map id → name, includes us), net.status, net.rtt (ms)
//   net.send(msg, to?)      msg is a protocol.js object (SPEC shape); `to` = one player id
//   net.toHost(msg)         same as send(msg, net.host); delivered locally when we are the host
//   net.on(type, fn) → off  types: 'welcome','join','leave','host','status', and every message t
//
// Handlers: on('welcome', (m) => ...) with m = {id, host, peers: [{id, name}], resumed}
//           on('join' | 'leave', (m) => ...) with m = {id, name?, host}
//           on('host', ({host, prev, isHost}) => ...) whenever the host changes (prev null on the first welcome)
//           on('status', (status, reason) => ...) status 'offline'|'connecting'|'online'|'retrying',
//                       reason when offline: 'full' | 'lost' | 'replaced' | '' (closed by us)
//           on('<t>', (msg, fromId) => ...) for every relayed protocol message, already decoded.
import { pack, encode, decode } from './protocol.js';

const PING = '{"t":"ping"}';
const PONG = '{"t":"pong"}';
const KEEPALIVE_MS = 5000; // the server drops sockets silent for 30 s
const DEAD_MS = 14000; // nothing heard for this long: the socket is dead even if it looks open
const WELCOME_MS = 9000; // connecting longer than this: try again
const MAX_TRIES = 9; // ~1 minute of retrying before giving up
// Messages worth keeping while the socket is down (sent on reconnect). Real-time streams are not:
// a stale hero position or snapshot is worse than none.
const QUEUE_TYPES = new Set(['lobby', 'pick', 'ready', 'start', 'end', 'chat', 'req', 'ally']);

function emitter() {
  const map = new Map();
  return {
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => map.get(type)?.delete(fn);
    },
    off(type, fn) {
      map.get(type)?.delete(fn);
    },
    emit(type, ...args) {
      const set = map.get(type);
      if (!set) return;
      for (const fn of [...set]) {
        try {
          fn(...args);
        } catch (e) {
          console.error(`net '${type}' handler failed`, e);
        }
      }
    },
  };
}

// Same-origin room URL; the base path makes it work inside the lobby at /play/squad-surge/ too.
function defaultBase() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}${location.pathname.replace(/[^/]*$/, '')}ws/`;
}

/** Online net. `opts.base` overrides the socket base URL (e.g. 'ws://localhost:8812/ws/' in tests). */
export function createNet(opts = {}) {
  const ev = emitter();
  let ws = null;
  let want = false;
  let tries = 0;
  let key = null; // the server's resume key: a reconnect keeps our id (and our hero slot)
  let retryTimer = 0;
  let pingTimer = 0;
  let welcomeTimer = 0;
  let lastHeard = 0;
  let pingSent = 0;
  let welcomed = false;
  const queue = [];

  const net = {
    local: false,
    id: null,
    host: null,
    code: null,
    name: null,
    peers: new Map(),
    status: 'offline',
    reason: '',
    rtt: null,
    get isHost() {
      return !!net.id && net.id === net.host;
    },
    on: ev.on,
    off: ev.off,
    connect,
    close,
    send,
    toHost: (msg) => send(msg, net.host),
    /** Debug/test: cut the socket as if the network dropped (the net reconnects by itself). */
    simulateDrop() {
      if (ws) ws.close(4100, 'simulated drop');
    },
  };

  function setStatus(s, reason = '') {
    if (net.status === s && net.reason === reason) return;
    net.status = s;
    net.reason = reason;
    ev.emit('status', s, reason);
  }

  function setHost(h) {
    if (h === net.host) return;
    const prev = net.host;
    net.host = h;
    ev.emit('host', { host: h, prev, isHost: net.isHost });
  }

  function connect(code, name) {
    if (code !== net.code) {
      key = null;
      net.id = null;
      net.host = null;
      net.peers.clear();
    }
    net.code = code;
    net.name = name;
    want = true;
    tries = 0;
    queue.length = 0;
    open();
  }

  function detach() {
    clearTimeout(retryTimer);
    clearTimeout(welcomeTimer);
    clearInterval(pingTimer);
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try {
      ws.close(1000, 'bye');
    } catch {}
    ws = null;
  }

  function open() {
    detach();
    welcomed = false;
    setStatus(tries ? 'retrying' : 'connecting');
    const base = opts.base || defaultBase();
    let url = `${base}${encodeURIComponent(net.code)}?name=${encodeURIComponent(net.name || '')}`;
    if (key && net.id) url += `&rid=${encodeURIComponent(net.id)}&key=${encodeURIComponent(key)}`;
    let sock;
    try {
      sock = new WebSocket(url);
    } catch {
      return drop();
    }
    ws = sock;
    lastHeard = Date.now();
    welcomeTimer = setTimeout(() => !welcomed && drop(), WELCOME_MS);
    sock.onmessage = (e) => {
      if (sock !== ws) return;
      lastHeard = Date.now();
      if (e.data === PONG) {
        if (pingSent) net.rtt = Date.now() - pingSent;
        pingSent = 0;
        return;
      }
      receive(e.data);
    };
    sock.onclose = (e) => {
      if (sock !== ws) return;
      if (e.code === 4003) return giveUp('full');
      if (e.code === 4000) return giveUp('replaced');
      drop();
    };
    sock.onerror = () => {}; // onclose follows
  }

  function receive(data) {
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (typeof m.f === 'string' && m.m) {
      if (typeof m.m === 'object') delete m.m.to;
      const msg = decode(m.m);
      if (msg) ev.emit(msg.t, msg, m.f);
      return;
    }
    switch (m.t) {
      case 'welcome':
        return welcome(m);
      case 'join':
        net.peers.set(m.id, m.name);
        ev.emit('join', { id: m.id, name: m.name, host: m.host });
        setHost(m.host);
        return;
      case 'leave':
        net.peers.delete(m.id);
        ev.emit('leave', { id: m.id, host: m.host });
        setHost(m.host);
        return;
      case 'err':
        if (m.fatal) giveUp(m.code || 'error');
        return;
    }
  }

  function welcome(m) {
    welcomed = true;
    clearTimeout(welcomeTimer);
    const before = new Map(net.peers);
    const resumed = !!m.resumed;
    net.id = m.id;
    key = m.key || null;
    net.peers = new Map(m.peers.map((p) => [p.id, p.name]));
    tries = 0;
    const prevHost = net.host;
    net.host = m.host;
    setStatus('online');
    ev.emit('welcome', { id: m.id, host: m.host, peers: m.peers, resumed });
    // After a reconnect, tell the game what changed while we were away, as normal join/leave events.
    if (resumed) {
      for (const [id] of before)
        if (!net.peers.has(id) && id !== net.id) ev.emit('leave', { id, host: m.host });
      for (const [id, name] of net.peers)
        if (!before.has(id) && id !== net.id) ev.emit('join', { id, name, host: m.host });
    }
    if (prevHost !== m.host) ev.emit('host', { host: m.host, prev: prevHost, isHost: net.isHost });
    // keepalive (answered by the server without waking the room) + dead-socket detection
    clearInterval(pingTimer);
    pingTimer = setInterval(() => {
      if (!ws || ws.readyState !== 1) return;
      if (Date.now() - lastHeard > DEAD_MS) return drop();
      pingSent = Date.now();
      try {
        ws.send(PING);
      } catch {}
    }, KEEPALIVE_MS);
    while (queue.length) {
      const [s] = queue.splice(0, 1);
      try {
        ws.send(s);
      } catch {}
    }
  }

  function drop() {
    detach();
    if (!want) return setStatus('offline');
    if (tries >= MAX_TRIES) return giveUp('lost');
    const delay = Math.min(8000, 500 * 2 ** tries) * (0.8 + 0.4 * Math.random());
    tries++;
    setStatus('retrying');
    retryTimer = setTimeout(open, delay);
  }

  function giveUp(reason) {
    want = false;
    detach();
    setStatus('offline', reason);
  }

  function close() {
    want = false;
    detach();
    queue.length = 0;
    net.id = null;
    net.host = null;
    net.peers.clear();
    key = null;
    setStatus('offline');
  }

  /** Send a protocol message to everyone (or `to` one player). Returns true if it went out now. */
  function send(msg, to) {
    if (to && to === net.id) {
      // to ourselves (the host sending a host-bound message): deliver locally, like the relay would
      const m = decode(encode(msg));
      if (m) queueMicrotask(() => ev.emit(m.t, m, net.id));
      return true;
    }
    const s = pack(msg, to);
    if (!s) return false;
    if (ws && ws.readyState === 1 && welcomed) {
      try {
        ws.send(s);
        return true;
      } catch {}
    }
    if (want && QUEUE_TYPES.has(msg.t) && queue.length < 32) queue.push(s);
    return false;
  }

  // Phones freeze sockets in the background: when the page comes back, reconnect right away.
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !want) return;
      if (net.status === 'retrying' || Date.now() - lastHeard > DEAD_MS) {
        tries = Math.min(tries, 1);
        open();
      }
    });
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', () => {
      if (want && net.status === 'retrying') open();
    });
  }
  return net;
}

/** Solo play: same interface, no socket. This client is the host; sends to ourselves loop back. */
export function createLocalNet() {
  const ev = emitter();
  const net = {
    local: true,
    id: null,
    host: null,
    code: null,
    name: null,
    peers: new Map(),
    status: 'offline',
    reason: '',
    rtt: 0,
    get isHost() {
      return !!net.id && net.id === net.host;
    },
    on: ev.on,
    off: ev.off,
    connect(code = 'SOLO', name = '') {
      net.code = code;
      net.name = name;
      net.id = 'p0000000';
      net.peers = new Map([[net.id, name]]);
      queueMicrotask(() => {
        if (!net.id) return;
        net.status = 'online';
        ev.emit('status', 'online', '');
        ev.emit('welcome', { id: net.id, host: net.id, peers: [{ id: net.id, name }], resumed: false });
        const prev = net.host;
        net.host = net.id;
        ev.emit('host', { host: net.id, prev, isHost: true });
      });
    },
    close() {
      net.id = null;
      net.host = null;
      net.peers.clear();
      net.status = 'offline';
      ev.emit('status', 'offline', '');
    },
    send(msg, to) {
      if (!net.id || !to || to !== net.id) return !!net.id; // broadcasts: nobody else to hear them
      const m = decode(encode(msg));
      if (m) queueMicrotask(() => ev.emit(m.t, m, net.id));
      return true;
    },
    toHost(msg) {
      return net.send(msg, net.host || net.id);
    },
  };
  return net;
}
