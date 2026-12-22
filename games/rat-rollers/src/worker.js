// Rat Rollers online rooms. One Durable Object per room code: up to 8 rats, counting bots. Every device works out its
// own rat and sends where it is; the room passes that on, keeps the clock and the list of who finished or fell, and
// gives a seat back to a player whose phone dropped the line. One device runs the bots: the host's, as long as the host
// is looking (a phone showing another app stands still, and so would its bots).
import { DurableObject } from 'cloudflare:workers';
import { RATS, WHEELS } from '../public/js/looks.js';

const MAX = 8;
const MAX_MSG = 4096;
const COUNT_MS = 5200; // from "start" to "go": time to build the course on a phone
const LAST_MS = 30000; // once the first player is home, the rest get this long
const LONGEST_MS = 300000;
const LEND_MS = 9000; // away longer than this during a round: a bot rolls your rat until you are back
const FORGET_MS = 90000; // and after this your place in the room is given up
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const EMOTES = ['👋', '😂', '😱', '🧀', '❤️', '😎'];
const LEVELS = 35;

const clean = (s, n) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, n);
const int = (v, a, b, d) => {
  v = Math.floor(Number(v));
  return Number.isFinite(v) && v >= a && v <= b ? v : d;
};
const nums = (a, n) =>
  Array.isArray(a) &&
  a.length === n &&
  a.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e6);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.people = [];
    this.hostPid = null;
    this.runPid = null; // whose device runs the bots
    this.set = { mode: 'race', level: -1, bots: 3, hard: 1 };
    this.g = null;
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
    return this.people.find((p) => p.pid === this.hostPid && !p.gone) || null;
  }
  /** Makes sure someone who is here is the host. */
  crown() {
    if (this.host) return;
    const p = this.people.find((x) => !x.gone);
    this.hostPid = p ? p.pid : null;
  }
  get runner() {
    return this.people.find((p) => p.pid === this.runPid && !p.gone) || null;
  }
  /** Who runs the bots: whoever does it already, or else the host, or else anyone who is looking. */
  pickRunner() {
    const here = (p) => p && !p.gone && !p.away;
    const p = [this.runner, this.host, ...this.people].find(here) || this.runner || this.host;
    this.runPid = p ? p.pid : null;
  }
  /** Someone puts the game away (another app, another tab) or comes back to it. */
  away(p, v) {
    if (!!p.away === v) return;
    p.away = v;
    if (this.playing) v ? this.lendSoon(p) : this.giveBack(p);
    this.sendRoom();
  }
  lendSoon(p, ms = LEND_MS) {
    clearTimeout(p.lend);
    p.lend = setTimeout(() => (p.gone || p.away) && this.lend(p), ms);
  }
  /** A bot rolls their rat for them. */
  lend(p) {
    const s = this.playing && this.g.seats.find((x) => x.pid === p.pid);
    if (!s || s.time || s.out) return;
    s.pid = null;
    s.lent = p.pid;
    s.bot = 1;
    this.broadcast({ t: 'bot', seat: s.seat });
  }
  giveBack(p) {
    clearTimeout(p.lend);
    const s = this.playing && this.g.seats.find((x) => x.lent === p.pid);
    if (!s) return null;
    s.pid = p.pid;
    s.lent = s.bot = null;
    this.broadcast({
      t: 'seat',
      seat: s.seat,
      pid: p.pid,
      last: s.last || null,
      time: s.time || 0,
      out: s.out || 0,
    });
    return s;
  }

  look(p, m) {
    p.name = clean(m.name, 12) || 'Rat';
    p.rat = int(m.rat, 0, RATS.length - 1, 0);
    p.wheel = int(m.wheel, 0, WHEELS.length - 1, 0);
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
      clearTimeout(p.timer);
      Object.assign(p, { ws, gone: false, away: !!m.away });
    } else {
      if (this.people.length >= MAX) return this.refuse(ws, 'That room is full.');
      p = { pid, ws, gone: false, away: !!m.away, pts: 0, wins: 0 };
      this.people.push(p);
    }
    this.look(p, m);
    this.crown();
    this.fit();
    const lent = !p.away && this.giveBack(p);
    this.sendRoom();
    if (this.playing) {
      const seat = this.g.seats.find((s) => s.pid === pid);
      if (seat) this.send(p, { ...this.go(), back: { ...this.sofar(), lent: !!lent } });
      else this.send(p, { t: 'wait' });
    }
    return p;
  }

  refuse(ws, msg) {
    try {
      ws.send(JSON.stringify({ t: 'err', m: msg, fatal: true }));
      ws.close(4001, 'refused');
    } catch {}
    return null;
  }

  /** Never more than eight rats. */
  fit() {
    this.set.bots = Math.max(0, Math.min(this.set.bots, MAX - this.people.length));
  }

  onMessage(p, m) {
    const g = this.g;
    switch (m.t) {
      case 'ping':
        return this.send(p, { t: 'pong', c: Number(m.c) || 0, s: Date.now() });
      case 'away':
        return this.away(p, !!m.v);
      case 'me':
        this.look(p, m);
        return this.sendRoom();
      case 'set':
        if (p !== this.host || this.playing) return;
        if (m.mode === 'race' || m.mode === 'drop') this.set.mode = m.mode;
        this.set.level = int(m.level, -1, LEVELS - 1, this.set.level);
        this.set.bots = int(m.bots, 0, MAX - 1, this.set.bots);
        this.set.hard = int(m.hard, 0, 2, this.set.hard);
        this.fit();
        return this.sendRoom();
      case 'start':
        if (p !== this.host || this.playing) return;
        return this.start(p);
      case 'kick': {
        if (p !== this.host || this.playing) return;
        const q = this.people.find((x) => x.pid === m.pid && x !== p);
        if (!q) return;
        this.send(q, { t: 'err', m: 'The host removed you from the room.', fatal: true });
        return this.remove(q, 4001);
      }
      case 's': {
        // where rats are, as numbers (see pack() in round.js)
        if (!this.playing || !Array.isArray(m.r) || m.r.length > MAX) return;
        const ok = [];
        for (const e of m.r) {
          if (!Array.isArray(e) || !nums(e[1], 20)) continue;
          const s = this.seat(e[0]);
          if (!s || !this.mine(s, p)) continue;
          s.last = e[1];
          ok.push([s.seat, e[1]]);
        }
        if (ok.length) this.others(p, { t: 's', r: ok });
        return;
      }
      case 'push': {
        const s = this.playing && this.seat(m.to);
        if (!s || !nums([m.x, m.z, m.v], 3) || Math.hypot(m.x, m.z) > 40) return;
        const to = s.pid ? this.people.find((x) => x.pid === s.pid) : this.runner;
        if (to && to !== p) this.send(to, { t: 'push', to: s.seat, x: m.x, z: m.z, v: m.v });
        return;
      }
      case 'c': {
        if (!this.playing || !nums([m.p, m.n, m.at], 3) || (m.n !== 1 && m.n !== 2)) return;
        const c = { t: 'c', p: m.p | 0, n: m.n, at: m.at };
        if (g.mode === 'drop' && g.cracks.length < 1400) g.cracks.push([c.p, c.n, c.at]);
        return this.others(p, c);
      }
      case 'fin': {
        const s = this.playing && g.mode === 'race' && this.seat(m.seat);
        if (!s || s.time || !this.mine(s, p)) return;
        const now = (Date.now() - g.startAt) / 1000;
        s.time = typeof m.at === 'number' && m.at > 5 && Math.abs(m.at - now) < 6 ? m.at : Math.max(5, now);
        this.broadcast({ t: 'fin', seat: s.seat, at: s.time });
        if (g.seats.every((x) => x.time)) return this.finish();
        if (!g.last && s.pid) {
          g.last = true;
          this.broadcast({ t: 'last', ms: LAST_MS });
          this.arm(LAST_MS);
        }
        return;
      }
      case 'out': {
        const s = this.playing && g.mode === 'drop' && this.seat(m.seat);
        if (!s || s.out || !this.mine(s, p)) return;
        const now = (Date.now() - g.startAt) / 1000;
        s.out = typeof m.at === 'number' && m.at > 0 && Math.abs(m.at - now) < 6 ? m.at : Math.max(1, now);
        this.broadcast({ t: 'out', seat: s.seat, at: s.out });
        // a moment's grace: the last two may be falling together
        if (g.seats.filter((x) => !x.out).length <= 1) this.arm(900);
        return;
      }
      case 'bleh': {
        // a rat sticks its tongue out at another one: only for show
        const s = this.playing && this.seat(m.seat);
        if (!s || !this.mine(s, p)) return;
        const now = Date.now();
        if (now - (s.bleh || 0) < 1500) return;
        s.bleh = now;
        return this.others(p, { t: 'bleh', seat: s.seat, to: this.seat(m.to) ? m.to : -1 });
      }
      case 'emote': {
        if (!EMOTES.includes(m.e)) return;
        const now = Date.now();
        if (now - (this.emoteAt.get(p.pid) || 0) < 900) return;
        this.emoteAt.set(p.pid, now);
        return this.broadcast({ t: 'emote', pid: p.pid, e: m.e });
      }
      case 'leave':
        return this.remove(p);
    }
  }

  seat(i) {
    return Number.isInteger(i) ? this.g.seats[i] : undefined;
  }
  /** Does this player's device move that rat? */
  mine(s, p) {
    return s.pid ? s.pid === p.pid : p === this.runner;
  }

  start(p) {
    this.people = this.people.filter((x) => {
      if (x.gone) clearTimeout(x.timer);
      return !x.gone;
    });
    this.fit();
    if (this.people.length + this.set.bots < 2)
      return this.send(p, { t: 'err', m: 'Add a bot or wait for a friend first.' });
    const { mode, bots, hard } = this.set;
    const level = this.set.level < 0 ? Math.floor(Math.random() * LEVELS) : this.set.level;
    const seats = this.people.map((x) => ({
      pid: x.pid,
      name: x.name,
      rat: x.rat,
      wheel: x.wheel,
      bot: null,
    }));
    const free = RATS.map((_, i) => i)
      .filter((i) => !seats.some((s) => s.rat === i))
      .sort(() => Math.random() - 0.5);
    for (let i = 0; i < bots; i++) {
      const rat = free.length ? free.pop() : Math.floor(Math.random() * RATS.length);
      seats.push({
        pid: null,
        name: RATS[rat].name,
        rat,
        wheel: Math.floor(Math.random() * WHEELS.length),
        bot: hard,
      });
    }
    seats.sort(() => Math.random() - 0.5);
    seats.forEach((s, i) => (s.seat = i));
    this.g = {
      id: crypto.randomUUID().slice(0, 8),
      mode,
      level,
      seats,
      startAt: Date.now() + COUNT_MS,
      cracks: [],
      last: false,
      over: false,
    };
    this.arm(COUNT_MS + LONGEST_MS);
    this.runPid = null;
    for (const x of this.people) if (x.away) this.lendSoon(x, COUNT_MS + LEND_MS);
    this.sendRoom();
    this.broadcast(this.go());
  }
  go() {
    const g = this.g;
    return {
      t: 'go',
      id: g.id,
      mode: g.mode,
      level: g.level,
      startAt: g.startAt,
      seats: g.seats.map(({ seat, pid, name, rat, wheel, bot }) => ({ seat, pid, name, rat, wheel, bot })),
    };
  }
  /** For someone who comes back in the middle. */
  sofar() {
    const g = this.g;
    return {
      cracks: g.cracks,
      seats: g.seats.map((s) => ({ seat: s.seat, last: s.last || null, time: s.time || 0, out: s.out || 0 })),
    };
  }

  arm(ms) {
    clearTimeout(this.timer);
    const g = this.g;
    this.timer = setTimeout(() => this.g === g && this.finish(), ms);
  }

  finish() {
    const g = this.g;
    if (!g || g.over) return;
    clearTimeout(this.timer);
    g.over = true;
    const far = (s) => (s.last ? s.last[17] : 0);
    const L = g.seats
      .slice()
      .sort((a, b) =>
        g.mode === 'drop'
          ? (b.out || Infinity) - (a.out || Infinity) || 0
          : (a.time || Infinity) - (b.time || Infinity) || far(b) - far(a),
      );
    const table = L.map((s, i) => {
      const pts = g.mode === 'race' && !s.time ? 0 : POINTS[i] || 0;
      const pid = s.pid || s.lent || null;
      const p = pid && this.people.find((x) => x.pid === pid);
      if (p) {
        p.pts += pts;
        if (i === 0) p.wins++;
      }
      return { seat: s.seat, pid, name: s.name, rat: s.rat, time: s.time || s.out || 0, pts };
    });
    this.broadcast({ t: 'end', id: g.id, mode: g.mode, table });
    this.g = null;
    // whoever is still away has had their chance
    for (const p of this.people) {
      clearTimeout(p.lend);
      if (p.gone) this.forget(p, FORGET_MS);
    }
    this.sendRoom();
  }

  forget(p, ms) {
    clearTimeout(p.timer);
    p.timer = setTimeout(() => p.gone && this.remove(p), ms);
  }

  disconnect(p) {
    p.ws = null;
    p.gone = true;
    this.crown();
    this.forget(p, FORGET_MS);
    if (this.playing) this.lendSoon(p);
    this.sendRoom();
  }

  remove(p, code = 1000) {
    clearTimeout(p.timer);
    clearTimeout(p.lend);
    this.people = this.people.filter((x) => x !== p);
    const ws = p.ws;
    p.ws = null;
    if (ws)
      try {
        ws.close(code, 'left');
      } catch {}
    this.crown();
    if (!this.people.some((x) => !x.gone)) {
      if (!this.people.length || this.playing) {
        // nobody left: the round is over, the room starts fresh next time
        clearTimeout(this.timer);
        for (const x of this.people) {
          clearTimeout(x.timer);
          clearTimeout(x.lend);
        }
        this.people = [];
        this.g = null;
        this.hostPid = null;
      }
      return;
    }
    if (this.playing) {
      const s = this.g.seats.find((x) => x.pid === p.pid || x.lent === p.pid);
      if (s) {
        s.lent = null;
        if (s.pid) {
          s.pid = null;
          s.bot = s.bot ?? 1;
          this.broadcast({ t: 'bot', seat: s.seat });
        }
      }
    }
    this.sendRoom();
  }

  sendRoom() {
    const host = this.host;
    this.pickRunner();
    this.broadcast({
      t: 'room',
      playing: this.playing,
      set: this.set,
      host: host ? host.pid : null,
      run: this.runPid,
      people: this.people.map((p) => ({
        pid: p.pid,
        name: p.name,
        rat: p.rat,
        wheel: p.wheel,
        gone: p.gone,
        away: p.gone || !!p.away,
        pts: p.pts,
        wins: p.wins,
      })),
    });
  }
  send(p, o) {
    if (!p || !p.ws) return;
    try {
      p.ws.send(JSON.stringify(o));
    } catch {}
  }
  others(p, o) {
    const s = JSON.stringify(o);
    for (const q of this.people)
      if (q !== p && q.ws)
        try {
          q.ws.send(s);
        } catch {}
  }
  broadcast(o) {
    this.others(null, o);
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
