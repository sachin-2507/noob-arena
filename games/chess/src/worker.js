// Chess online rooms. One Durable Object per room code holds the real game: it checks every move
// with the same rules the page uses, runs the clocks (so nobody can cheat on time), handles draw
// offers, resignations and rematches, and keeps a seat for a player whose phone drops the
// connection. Two people play; up to 6 more can watch.
import { DurableObject } from 'cloudflare:workers';
import { Chess } from '../public/js/chess.js';

const MAX_WATCHERS = 6;
const MAX_MSG = 2048;
const GONE_MS = 60000; // a player who stays disconnected this long loses the game
// minutes + increment seconds
export const TIMES = {
  0: [0, 0],
  1: [60e3, 0],
  3: [180e3, 2e3],
  5: [300e3, 0],
  10: [600e3, 0],
  30: [1800e3, 0],
};
const EMOTES = ['👍', '😂', '😮', '😎', '🤝', '😭', '🔥', '♟️'];

const clean = (s, n) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, n);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.people = []; // { pid, name, ws, watch, gone, goneTimer }
    this.opts = { time: 10, side: 'random' }; // side = the host's colour
    this.g = null;
    this.flagTimer = null;
    this.emoteAt = new Map();
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket')
      return new Response('Expected WebSocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    let me = null;
    server.addEventListener('message', (e) => {
      if (typeof e.data !== 'string' || e.data.length > MAX_MSG) return;
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!m || typeof m !== 'object') return;
      if (!me) {
        if (m.t === 'hello') me = this.hello(server, m);
        return;
      }
      if (me.ws === server) this.onMessage(me, m);
    });
    const bye = () => me && me.ws === server && this.disconnect(me);
    server.addEventListener('close', () => {
      try {
        server.close(1000, 'bye');
      } catch {}
      bye();
    });
    server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }

  get playing() {
    return !!(this.g && !this.g.over);
  }
  get host() {
    return this.people.find((p) => !p.gone && !p.watch) || this.people.find((p) => !p.gone) || this.people[0];
  }
  get players() {
    return this.people.filter((p) => !p.watch);
  }
  colorOf(p) {
    if (!this.g) return null;
    return this.g.pids.w === p.pid ? 'w' : this.g.pids.b === p.pid ? 'b' : null;
  }

  hello(ws, m) {
    const pid = clean(m.pid, 24);
    if (!pid) return null;
    let p = this.people.find((x) => x.pid === pid);
    if (p) {
      if (p.ws && p.ws !== ws)
        try {
          p.ws.close(4000, 'Opened in another tab');
        } catch {}
      clearTimeout(p.goneTimer);
      Object.assign(p, { ws, gone: false });
    } else {
      const inGame = this.g && (this.g.pids.w === pid || this.g.pids.b === pid);
      const watch = !inGame && (!!m.watch || this.playing || this.players.length >= 2);
      if (watch && this.people.filter((x) => x.watch).length >= MAX_WATCHERS)
        return this.refuse(ws, 'That room is full.');
      p = { pid, ws, watch, gone: false };
      this.people.push(p);
    }
    p.name = clean(m.name, 14) || 'Player';
    this.sendRoom();
    if (this.g) this.broadcast(this.state()); // everyone: the returning player's opponent sees they are back
    return p;
  }

  refuse(ws, msg) {
    try {
      ws.send(JSON.stringify({ t: 'err', m: msg, fatal: true }));
      ws.close(4001, 'refused');
    } catch {}
    return null;
  }

  onMessage(p, m) {
    const g = this.g;
    const color = this.colorOf(p);
    switch (m.t) {
      case 'ping':
        return this.send(p, { t: 'pong' });
      case 'opts':
        if (p !== this.host || this.playing) return;
        if (m.time in TIMES) this.opts.time = +m.time;
        if (['random', 'w', 'b'].includes(m.side)) this.opts.side = m.side;
        return this.sendRoom();
      case 'start':
        if (p !== this.host || this.playing) return;
        return this.start();
      case 'role':
        if (this.playing) return;
        if (m.watch && !p.watch && this.people.filter((x) => x.watch).length < MAX_WATCHERS) p.watch = true;
        else if (!m.watch && p.watch && this.players.length < 2) p.watch = false;
        return this.sendRoom();
      case 'move': {
        if (!g || g.over || !color || g.chess.side !== color) return;
        if (m.n !== g.moves.length) return this.send(p, this.state()); // out of date: resync
        this.playMove(color, m);
        return;
      }
      case 'resign':
        if (!g || g.over || !color) return;
        return this.finish(color === 'w' ? 'b' : 'w', 'resignation');
      case 'draw':
        if (!g || g.over || !color) return;
        if (g.draw && g.draw !== color) return this.finish(null, 'agreement');
        if (g.moves.length < 2) return;
        g.draw = color;
        return this.broadcast(this.state());
      case 'nodraw':
        if (!g || g.over || !color || !g.draw || g.draw === color) return;
        g.draw = null;
        this.broadcast(this.state());
        return this.broadcast({ t: 'note', m: `${p.name} declined the draw.` }, p);
      case 'rematch': {
        if (!g || !g.over || !color) return;
        if (!g.rematch.includes(color)) g.rematch.push(color);
        if (g.rematch.length === 2) return this.start(true);
        return this.broadcast(this.state());
      }
      case 'emote': {
        if (!EMOTES.includes(m.e)) return;
        const now = Date.now();
        if (now - (this.emoteAt.get(p.pid) || 0) < 1200) return;
        this.emoteAt.set(p.pid, now);
        return this.broadcast({ t: 'emote', pid: p.pid, color, e: m.e, name: p.name });
      }
      case 'leave':
        return this.remove(p, true);
    }
  }

  start(rematch = false) {
    this.people = this.people.filter((p) => !p.gone);
    let w, b;
    if (rematch && this.g) {
      // same two players, colours swapped
      const pw = this.people.find((p) => p.pid === this.g.pids.b),
        pb = this.people.find((p) => p.pid === this.g.pids.w);
      if (!pw || !pb) return;
      [w, b] = [pw, pb];
    } else {
      const ps = this.players.slice(0, 2);
      if (ps.length < 2) return this.send(this.host, { t: 'err', m: 'Waiting for a second player to join.' });
      const host = this.host,
        other = ps.find((p) => p !== host);
      const side = this.opts.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : this.opts.side;
      [w, b] = side === 'w' ? [host, other] : [other, host];
    }
    const [base, inc] = TIMES[this.opts.time] || TIMES[0];
    clearTimeout(this.flagTimer);
    this.g = {
      id: crypto.randomUUID().slice(0, 8),
      chess: new Chess(),
      pids: { w: w.pid, b: b.pid },
      names: { w: w.name, b: b.name },
      moves: [],
      clock: base ? { w: base, b: base } : null,
      inc,
      stamp: 0,
      over: null,
      draw: null,
      rematch: [],
    };
    this.sendRoom();
    this.broadcast(this.state());
  }

  /** Time used by the side to move since its turn began (clocks start after each side's first move). */
  running() {
    const g = this.g;
    return g && g.clock && !g.over && g.moves.length >= 2 ? g.chess.side : null;
  }
  left(color) {
    const g = this.g;
    if (!g.clock) return 0;
    return g.clock[color] - (this.running() === color ? Date.now() - g.stamp : 0);
  }

  playMove(color, m) {
    const g = this.g;
    if (g.clock && this.running() === color) {
      const rest = this.left(color);
      if (rest <= 0) return this.timeout(color);
      g.clock[color] = rest + g.inc;
    }
    const rec = g.chess.move({ from: m.from | 0, to: m.to | 0, promo: m.promo | 0 });
    if (!rec)
      return this.send(
        this.people.find((p) => p.pid === g.pids[color]),
        this.state(),
      );
    g.moves.push({ from: rec.from, to: rec.to, promo: rec.promo });
    if (g.draw && g.draw !== color) g.draw = null; // moving instead of answering declines the offer
    g.stamp = Date.now();
    const st = g.chess.status();
    if (st.over) return this.finish(st.winner, st.reason);
    this.armFlag();
    this.broadcast(this.state());
  }

  armFlag() {
    clearTimeout(this.flagTimer);
    const side = this.running();
    if (!side) return;
    this.flagTimer = setTimeout(
      () => {
        if (this.running() === side && this.left(side) <= 0) this.timeout(side);
        else this.armFlag();
      },
      this.left(side) + 30,
    );
  }

  timeout(color) {
    const g = this.g;
    g.clock[color] = 0;
    const other = color === 'w' ? 'b' : 'w';
    // you only lose on time if the other side could still checkmate you
    const canMate = g.chess.canMate(other === 'w' ? 0 : 8);
    this.finish(canMate ? other : null, canMate ? 'time' : 'timeout vs insufficient material');
  }

  finish(winner, reason) {
    const g = this.g;
    if (!g || g.over) return;
    if (g.clock && this.running()) g.clock[this.running()] = Math.max(0, this.left(this.running()));
    clearTimeout(this.flagTimer);
    g.over = { winner, reason };
    g.draw = null;
    this.sendRoom();
    this.broadcast(this.state());
  }

  state() {
    const g = this.g;
    const run = this.running();
    return {
      t: 'state',
      id: g.id,
      pids: g.pids,
      names: g.names,
      moves: g.moves,
      clock: g.clock ? { w: this.left('w'), b: this.left('b') } : null,
      running: run,
      over: g.over,
      draw: g.draw,
      rematch: g.rematch,
      gone: {
        w:
          !!this.people.find((p) => p.pid === g.pids.w && p.gone) ||
          !this.people.some((p) => p.pid === g.pids.w),
        b:
          !!this.people.find((p) => p.pid === g.pids.b && p.gone) ||
          !this.people.some((p) => p.pid === g.pids.b),
      },
    };
  }

  disconnect(p) {
    p.ws = null;
    p.gone = true;
    const color = this.colorOf(p);
    if (!this.playing || !color) return this.remove(p);
    p.goneTimer = setTimeout(() => this.remove(p, true), GONE_MS);
    this.sendRoom();
    this.broadcast(this.state());
  }

  remove(p, forfeit = false) {
    clearTimeout(p.goneTimer);
    const color = this.colorOf(p);
    this.people = this.people.filter((x) => x !== p);
    if (p.ws)
      try {
        p.ws.close(1000, 'left');
      } catch {}
    if (forfeit && this.playing && color) this.finish(color === 'w' ? 'b' : 'w', 'abandoned');
    if (!this.people.some((x) => !x.gone)) {
      clearTimeout(this.flagTimer);
      this.g = null;
      return;
    }
    // with a seat free, a spectator can take it
    this.sendRoom();
    if (this.g) this.broadcast(this.state());
  }

  sendRoom() {
    const host = this.host;
    this.broadcast({
      t: 'room',
      opts: this.opts,
      playing: this.playing,
      game: this.g ? this.g.id : null,
      people: this.people.map((p) => ({
        pid: p.pid,
        name: p.name,
        watch: p.watch,
        gone: p.gone,
        host: p === host,
        color: this.colorOf(p),
      })),
    });
  }

  send(p, obj) {
    if (!p || !p.ws) return;
    try {
      p.ws.send(JSON.stringify(obj));
    } catch {}
  }
  broadcast(obj, except = null) {
    const s = JSON.stringify(obj);
    for (const p of this.people)
      if (p.ws && p !== except)
        try {
          p.ws.send(s);
        } catch {}
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ws\/([A-Z0-9]{4,8})$/);
    if (m) return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
    return env.ASSETS.fetch(request);
  },
};
