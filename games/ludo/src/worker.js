// Ludo online rooms. One Durable Object per room code holds the real game: it rolls the dice
// (so nobody can cheat), checks every move, plays bots, and keeps a seat for players whose
// phone drops the connection so they can come back. Up to 4 people play; up to 6 more can watch
// live as spectators (anyone who joins when the seats are full, or while a game is running).
import { DurableObject } from 'cloudflare:workers';
import { newGame, seatsFor, active, MODES, results } from '../public/js/rules.js';
import { Driver } from '../public/js/driver.js';

const MAX_PLAYERS = 4;
const MAX_WATCHERS = 6;
const MAX_MSG = 4096;
const TURN_MS = 20000; // an idle player's turn is played for them after this
const GONE_MS = 90000; // a disconnected player loses their seat after this
const EMOTES = ['😀', '😂', '😎', '😡', '😭', '👍', '🔥', '🎲'];

const clean = (s, n) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, n);
const look = (l = {}) => ({
  token: clean(l.token, 16) || 'classic',
  dice: clean(l.dice, 16) || 'white',
  trail: clean(l.trail, 16) || 'none',
});
const secureDie = () => {
  const b = new Uint8Array(1);
  do crypto.getRandomValues(b);
  while (b[0] >= 252); // 252 = 6 * 42, keeps all six faces equally likely
  return 1 + (b[0] % 6);
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.people = []; // { pid, name, look, ws, color, watch, gone, goneTimer, idle }
    this.opts = { players: 4, mode: 'classic', bots: true, level: 'normal' };
    this.game = null;
    this.driver = null;
    this.botColors = new Set();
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
        server.close(1000, 'bye'); // finish the closing handshake so the browser can reconnect at once
      } catch {}
      bye();
    });
    server.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }

  hello(ws, m) {
    const pid = clean(m.pid, 24);
    if (!pid) return null;
    let p = this.people.find((x) => x.pid === pid);
    if (p) {
      // coming back (new tab or a phone that lost its connection)
      if (p.ws && p.ws !== ws)
        try {
          p.ws.close(4000, 'Opened in another tab');
        } catch {}
      clearTimeout(p.goneTimer);
      Object.assign(p, { ws, gone: false, idle: 0 });
    } else {
      // late or extra people watch: a game is running, the seats are full, or they asked to
      const watch = !!m.watch || this.playing || this.players.length >= this.opts.players;
      if (watch && this.watchers.length >= MAX_WATCHERS)
        return this.refuse(ws, `That room is full (${MAX_PLAYERS} players and ${MAX_WATCHERS} spectators).`);
      p = { pid, ws, color: null, watch, gone: false, idle: 0 };
      this.people.push(p);
    }
    p.name = clean(m.name, 14) || 'Player';
    p.look = look(m.look);
    this.sendRoom();
    if (this.game) this.send(p, { t: 'game', s: this.game, a: null });
    return p;
  }

  refuse(ws, msg) {
    try {
      ws.send(JSON.stringify({ t: 'err', m: msg, fatal: true }));
      ws.close(4001, 'refused');
    } catch {}
    return null;
  }

  get host() {
    return this.people.find((p) => !p.gone) || this.people[0];
  }

  get playing() {
    return !!(this.game && this.game.phase !== 'over');
  }

  get players() {
    return this.people.filter((p) => !p.watch);
  }

  get watchers() {
    return this.people.filter((p) => p.watch);
  }

  onMessage(p, m) {
    const g = this.game,
      playing = g && g.phase !== 'over';
    if (m.t === 'ping') p.ws?.send('{"t":"pong"}');
    else if (m.t === 'opts' && p === this.host && !playing) {
      const o = this.opts;
      // never fewer seats than people who want to play
      if ([2, 3, 4].includes(m.players) && m.players >= this.players.length) o.players = m.players;
      if (MODES[m.mode]) o.mode = m.mode;
      if (typeof m.bots === 'boolean') o.bots = m.bots;
      if (['easy', 'normal', 'hard'].includes(m.level)) o.level = m.level;
      this.sendRoom();
    } else if (m.t === 'start' && p === this.host && !playing) this.start();
    else if (m.t === 'role' && !playing) {
      // switch between playing and watching (between games only)
      if (m.watch && !p.watch && this.watchers.length < MAX_WATCHERS) p.watch = true;
      else if (!m.watch && p.watch && this.players.length < this.opts.players) p.watch = false;
      this.sendRoom();
    } else if (m.t === 'roll' && playing) {
      p.idle = 0;
      this.driver.roll(p.color);
    } else if (m.t === 'move' && playing) {
      p.idle = 0;
      this.driver.move(p.color, m.k | 0);
    } else if (m.t === 'emote' && EMOTES.includes(m.e)) {
      const now = Date.now();
      if (now - (this.emoteAt.get(p.pid) || 0) < 1200) return;
      this.emoteAt.set(p.pid, now);
      const color = this.playing && !p.watch ? p.color : null;
      this.broadcast({ t: 'emote', pid: p.pid, name: p.name, color, e: m.e });
    } else if (m.t === 'look') {
      p.look = look(m.look);
      this.sendRoom();
    } else if (m.t === 'leave') this.remove(p);
  }

  start() {
    this.people = this.people.filter((p) => !p.gone); // drop anyone who left while waiting
    const humans = this.players.slice(0, MAX_PLAYERS);
    const n = Math.max(humans.length, this.opts.bots ? this.opts.players : humans.length);
    if (!humans.length)
      return this.send(this.host, { t: 'err', m: 'Nobody is playing! Someone has to take a seat.' });
    if (n < 2)
      return this.send(this.host, {
        t: 'err',
        m: 'You need at least 2 players. Turn on bots or invite a friend.',
      });
    const seats = seatsFor(Math.min(n, MAX_PLAYERS));
    for (const p of this.people) p.color = null; // spectators have no colour
    humans.forEach((p, i) => (p.color = seats[i]));
    this.botColors = new Set(seats.slice(humans.length));
    this.game = newGame({ players: seats.length, mode: this.opts.mode, id: crypto.randomUUID().slice(0, 8) });
    this.game.first = this.game.turn;
    this.driver?.stop();
    this.driver = new Driver(this.game, {
      isBot: (c) => this.botColors.has(c) || !!this.people.find((p) => p.color === c && p.idle >= 2),
      level: this.opts.level,
      rng: secureDie,
      humanTimeout: TURN_MS,
      // every person has finished or left: rank the bots now instead of making people watch
      shouldSettle: (s) => active(s).every((c) => this.botColors.has(c)),
      onTimeout: (c) => {
        const p = this.people.find((x) => x.color === c);
        if (p) p.idle++;
      },
      update: (s, a) => {
        this.broadcast({ t: 'game', s, a });
        if (s.phase === 'over') this.sendRoom();
      },
    });
    this.sendRoom();
    this.broadcast({ t: 'game', s: this.game, a: { k: 'start' } });
    this.driver.start();
  }

  disconnect(p) {
    p.ws = null;
    p.gone = true;
    const playing = this.game && this.game.phase !== 'over';
    if (!playing) return this.remove(p);
    // keep the seat for a while: phones drop the connection when you switch apps
    p.goneTimer = setTimeout(() => this.remove(p), GONE_MS);
    this.sendRoom();
  }

  remove(p) {
    clearTimeout(p.goneTimer);
    this.people = this.people.filter((x) => x !== p);
    if (p.ws)
      try {
        p.ws.close(1000, 'left');
      } catch {}
    if (this.game && this.game.phase !== 'over' && p.color !== null) this.driver.leave(p.color);
    if (!this.people.some((x) => !x.gone)) {
      this.driver?.stop(); // room is empty
      this.game = null;
    }
    this.sendRoom();
  }

  sendRoom() {
    const host = this.host;
    this.broadcast({
      t: 'room',
      opts: this.opts,
      playing: this.playing,
      maxWatchers: MAX_WATCHERS,
      bots: [...this.botColors],
      results: this.game && this.game.phase === 'over' ? results(this.game) : null,
      people: this.people.map((p) => ({
        pid: p.pid,
        name: p.name,
        look: p.look,
        color: p.color,
        watch: p.watch,
        gone: p.gone,
        host: p === host,
      })),
    });
  }

  send(p, obj) {
    if (!p || !p.ws) return;
    try {
      p.ws.send(JSON.stringify(obj));
    } catch {}
  }

  broadcast(obj) {
    const s = JSON.stringify(obj);
    for (const p of this.people)
      if (p.ws)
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
