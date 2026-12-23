// Trade Blows online rooms. One Durable Object per room code, up to four people. Every device moves its own fighter, says
// where it is and whom it hit; the room keeps the match (public/js/match.js, the same rules as offline): how hurt everybody
// is, how far a blow throws, falls, the clock. One device runs the bots: the host's, or somebody else's when the host is
// away. Come in halfway and you take a bot's place; drop out and a bot fights on for you until you are back.
import { DurableObject } from 'cloudflare:workers';
import { FIGHTERS, MODES, SHOTS } from '../public/js/rules.js';
import { STAGES } from '../public/js/stages.js';
import { Match } from '../public/js/match.js';

const MAX = 4;
const COUNT_MS = 4400; // from "start" to "fight": time to build the stage on a phone
const LEND_MS = 6000;
const FORGET_MS = 90000;
const clean = (s, n) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, n);
const EDGE = STAGES[0].edge;
const int = (v, a, b, d) => {
  v = Math.floor(Number(v));
  return Number.isFinite(v) && v >= a && v <= b ? v : d;
};
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5); // prettier-ignore

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.people = [];
    this.hostPid = null;
    this.runPid = null;
    this.set = { mode: 'bout', stage: -1, bots: 2, skill: 1 };
    this.g = null;
  }
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket')
      return new Response('Expected WebSocket', { status: 426 });
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    let me = null;
    server.addEventListener('message', (e) => {
      if (typeof e.data !== 'string' || e.data.length > 4096) return;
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
    return !!(this.g && !this.g.match.over);
  }
  get host() {
    return this.people.find((p) => p.pid === this.hostPid && !p.gone) || null;
  }
  crown() {
    if (this.host) return;
    const p = this.people.find((x) => !x.gone);
    this.hostPid = p ? p.pid : null;
  }
  get runner() {
    return this.people.find((p) => p.pid === this.runPid && !p.gone) || null;
  }
  pickRunner() {
    const here = (p) => p && !p.gone && !p.away;
    const p = [this.runner, this.host, ...this.people].find(here) || this.runner || this.host;
    this.runPid = p ? p.pid : null;
  }
  look(p, m) {
    const want = clean(m.name, 12) || 'Stranger';
    // two of the same name: the later one gets a number
    let n = 1;
    p.name = want;
    while (this.people.some((q) => q !== p && q.name === p.name)) p.name = `${want.slice(0, 10)} ${++n}`;
    p.who = int(m.who, 0, FIGHTERS.length - 1, 0);
    p.alt = int(m.alt, 0, 3, 0);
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
      clearTimeout(p.lend);
      Object.assign(p, { ws, gone: false, away: !!m.away });
    } else {
      if (this.people.length >= MAX) {
        try {
          ws.send(JSON.stringify({ t: 'err', m: 'That room is full.', fatal: true }));
          ws.close(4001, 'refused');
        } catch {}
        return null;
      }
      p = { pid, ws, gone: false, away: !!m.away, wins: 0 };
      this.people.push(p);
    }
    this.look(p, m);
    this.crown();
    this.fit();
    if (this.playing) this.seatFor(p);
    this.sendRoom();
    if (this.playing) this.send(p, { ...this.go(), back: this.g.match.sofar() });
    return p;
  }
  /** Back to their own seat, or into a bot's. */
  seatFor(p) {
    const S = this.g.match.S;
    let s = S.find((x) => x.pid === p.pid) || S.find((x) => x.lent === p.pid);
    if (!s) {
      const count = (t) => S.filter((x) => x.pid && x.team === t).length;
      s = S.filter((x) => !x.pid && !x.lent && !x.out).sort((a, b) => count(a.team) - count(b.team))[0];
      if (!s) return;
      Object.assign(s, { name: p.name, who: p.who, alt: this.alt(p, S), kos: 0, fell: 0 });
    }
    Object.assign(s, { pid: p.pid, lent: null, bot: null });
    this.broadcast({ t: 'seat', s: s.seat, pid: p.pid, name: s.name, who: s.who, alt: s.alt });
  }
  /** Two of the same fighter never wear the same clothes. */
  alt(p, S) {
    const taken = S.filter((x) => x.who === p.who && x.pid !== p.pid).map((x) => x.alt);
    return [p.alt, 0, 1, 2, 3].find((a) => !taken.includes(a)) ?? p.alt;
  }
  lendSoon(p, ms = LEND_MS) {
    clearTimeout(p.lend);
    p.lend = setTimeout(() => (p.gone || p.away) && this.lend(p), ms);
  }
  lend(p) {
    const s = this.playing && this.g.match.S.find((x) => x.pid === p.pid);
    if (!s) return;
    Object.assign(s, { pid: null, lent: p.pid, bot: 1 });
    this.broadcast({ t: 'seat', s: s.seat, pid: null, name: s.name, who: s.who, alt: s.alt, bot: 1 });
  }
  fit() {
    this.set.bots = Math.max(0, Math.min(this.set.bots, MAX - this.people.length));
  }
  onMessage(p, m) {
    const M = this.playing ? this.g.match : null;
    const mine = (i) => {
      const s = M && Number.isInteger(i) && M.S[i];
      return s && (s.pid ? s.pid === p.pid : p === this.runner) ? s : null;
    };
    switch (m.t) {
      case 'ping':
        return this.send(p, { t: 'pong', c: Number(m.c) || 0, s: Date.now() });
      case 'away': {
        const v = !!m.v;
        if (!!p.away === v) return;
        p.away = v;
        if (M) v ? this.lendSoon(p) : (clearTimeout(p.lend), this.seatFor(p));
        return this.sendRoom();
      }
      case 'me':
        this.look(p, m);
        return this.sendRoom();
      case 'set':
        if (p !== this.host || M) return;
        if (MODES.some((x) => x.id === m.mode)) this.set.mode = m.mode;
        this.set.stage = int(m.stage, -1, STAGES.length - 1, this.set.stage);
        this.set.bots = int(m.bots, 0, MAX - 1, this.set.bots);
        this.set.skill = int(m.skill, 0, 2, this.set.skill);
        this.fit();
        return this.sendRoom();
      case 'start':
        if (p === this.host && !M) this.start(p);
        return;
      case 'kick': {
        const q = p === this.host && !M && this.people.find((x) => x.pid === m.pid && x !== p);
        if (!q) return;
        this.send(q, { t: 'err', m: 'The host removed you from the room.', fatal: true });
        return this.remove(q, 4001);
      }
      case 's': {
        // where fighters are: [seat, x, y, vx, vy, flags, move, its time, its charge] each (see report() in game.js)
        if (!M || !Array.isArray(m.r) || m.r.length > MAX) return;
        const ok = [];
        for (const e of m.r) {
          if (!nums(e, 9)) continue;
          const s = mine(e[0]);
          if (!s) continue;
          [s.x, s.y] = [e[1], e[2]];
          s.dodge = e[5] & 128 ? M.now + 90 : 0;
          ok.push(e);
        }
        if (ok.length) this.others(p, { t: 's', c: Number(m.c) || 0, r: ok });
        return;
      }
      case 'f': // something thrown: passed on as it is
        if (mine(m.s) && Object.hasOwn(SHOTS, m.k) && nums(m.d, 5))
          this.others(p, { t: 'f', s: m.s, k: m.k, d: m.d });
        return;
      case 'hit':
        if (mine(m.a)) M.hit(m.a, m.b, m.m, m.k, m.d, !!m.st);
        return;
      case 'fall': {
        const s = mine(m.s);
        // only somebody who is really near the edge of the picture
        if (s && (Math.abs(s.x) > EDGE.x - 6 || s.y > EDGE.up - 6 || s.y < EDGE.down + 6)) M.fall(m.s);
        return;
      }
      case 'take':
        if (mine(m.s)) M.take(m.s);
        return;
      case 'leave':
        return this.remove(p);
    }
  }
  start(p) {
    this.people = this.people.filter((x) => (x.gone && clearTimeout(x.timer), !x.gone));
    this.fit();
    const { mode, skill } = this.set;
    const def = MODES.find((x) => x.id === mode);
    // pairs are always four
    const bots = def.teams ? MAX - this.people.length : this.set.bots;
    if (this.people.length + bots < 2)
      return this.send(p, { t: 'err', m: 'Add a bot or wait for a friend first.' });
    const stage = this.set.stage < 0 ? Math.floor(Math.random() * STAGES.length) : this.set.stage;
    const seats = [];
    for (const x of this.people)
      seats.push({ pid: x.pid, name: x.name, who: x.who, alt: this.alt(x, seats), bot: null });
    const free = FIGHTERS.map((_, i) => i).filter((i) => !seats.some((s) => s.who === i));
    for (let i = 0; i < bots; i++) {
      const who = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      seats.push({ pid: null, name: FIGHTERS[who].name.split(' ')[0], who, alt: 0, bot: skill });
    }
    seats.sort((a, b) => !!b.pid - !!a.pid || Math.random() - 0.5);
    seats.forEach((s, i) => Object.assign(s, { seat: i, team: def.teams ? i % 2 : i }));
    const g = (this.g = { id: crypto.randomUUID().slice(0, 8), startAt: Date.now() + COUNT_MS, match: null });
    g.match = new Match({ mode, stage, seats }, (m) => this.said(g, m));
    this.runPid = null;
    this.sendRoom();
    this.broadcast(this.go());
    let on = false;
    clearInterval(this.beat);
    this.beat = setInterval(() => {
      if (this.g !== g || g.match.over) return clearInterval(this.beat);
      const t = Date.now() - g.startAt;
      if (t < 0) return;
      if (!on) {
        on = true;
        g.match.start();
      }
      g.match.tick(t);
    }, 50);
  }
  said(g, m) {
    this.broadcast(m);
    if (m.t !== 'end') return;
    clearInterval(this.beat);
    const best = m.table[0];
    for (const s of g.match.S) {
      const p = s.pid && this.people.find((x) => x.pid === s.pid);
      if (p && (m.win >= 0 ? s.team === m.win : best && best.seat === s.seat)) p.wins++;
    }
    setTimeout(() => {
      if (this.g === g) this.g = null;
      this.sendRoom();
    }, 0);
  }
  go() {
    const { id, startAt, match } = this.g;
    return { t: 'go', id, startAt, mode: match.mode.id, stage: match.stage, seats: match.S.map(({ seat, pid, name, who, alt, bot, team }) => ({ seat, pid, name, who, alt, bot, team })) }; // prettier-ignore
  }
  disconnect(p) {
    p.ws = null;
    p.gone = true;
    this.crown();
    clearTimeout(p.timer);
    p.timer = setTimeout(() => p.gone && this.remove(p), FORGET_MS);
    if (this.playing) this.lendSoon(p, 1500);
    this.sendRoom();
    if (this.people.every((x) => x.gone)) this.close();
  }
  close() {
    clearInterval(this.beat);
    this.g = null;
  }
  remove(p, code = 1000) {
    clearTimeout(p.timer);
    clearTimeout(p.lend);
    if (this.playing) {
      this.lend(p);
      for (const s of this.g.match.S) if (s.lent === p.pid) s.lent = null;
    }
    this.people = this.people.filter((x) => x !== p);
    const ws = p.ws;
    p.ws = null;
    if (ws)
      try {
        ws.close(code, 'left');
      } catch {}
    this.crown();
    if (this.people.every((x) => x.gone)) return this.close();
    this.sendRoom();
  }
  sendRoom() {
    this.pickRunner();
    this.broadcast({
      t: 'room', playing: this.playing, set: this.set, host: this.host ? this.host.pid : null, run: this.runPid,
      people: this.people.map((p) => ({ pid: p.pid, name: p.name, who: p.who, away: p.gone || !!p.away, wins: p.wins })),
    }); // prettier-ignore
  }
  send(p, o) {
    if (p && p.ws)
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
