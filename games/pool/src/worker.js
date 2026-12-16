// 8 Ball Pool online rooms. One Durable Object per room code holds the real game: it replays every
// shot with the same physics as the players' screens (the physics is deterministic, so everyone sees
// the same thing), applies the 8-ball rules, runs the shot clock and keeps a seat for a player whose
// phone drops the connection. Two people play; up to 6 more can watch.
import { DurableObject } from 'cloudflare:workers';
import { Sim, canPlace, STEP } from '../public/js/physics.js';
import { newGame, applyShot, timeFoul } from '../public/js/rules.js';

const MAX_WATCHERS = 6;
const MAX_MSG = 2048;
const SHOT_MS = 45000; // time to take a shot
const GONE_MS = 60000; // a player who stays away this long loses
const EMOTES = ['👍', '😂', '😮', '😎', '🔥', '😭', '🎱', '👏'];

const clean = (s, n) =>
  String(s || '')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .trim()
    .slice(0, n);
const num = (v, a, b) => {
  v = Number(v);
  return Number.isFinite(v) && v >= a && v <= b ? v : null;
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.people = [];
    this.g = null;
    this.timer = null;
    this.emoteAt = new Map();
    this.aimAt = 0;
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
    return !!(this.g && !this.g.st.over);
  }
  get host() {
    return this.people.find((p) => !p.gone && !p.watch) || this.people.find((p) => !p.gone) || this.people[0];
  }
  get players() {
    return this.people.filter((p) => !p.watch);
  }
  seatOf(p) {
    return this.g ? this.g.pids.indexOf(p.pid) : -1;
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
      const inGame = this.g && this.g.pids.includes(pid);
      const watch = !inGame && (!!m.watch || this.playing || this.players.length >= 2);
      if (watch && this.people.filter((x) => x.watch).length >= MAX_WATCHERS)
        return this.refuse(ws, 'That room is full.');
      p = { pid, ws, watch, gone: false };
      this.people.push(p);
    }
    p.name = clean(m.name, 14) || 'Player';
    this.sendRoom();
    if (this.g) {
      this.send(p, this.state());
      this.broadcast(this.state()); // the others see this player is back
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

  onMessage(p, m) {
    const g = this.g;
    const seat = this.seatOf(p);
    switch (m.t) {
      case 'ping':
        return this.send(p, { t: 'pong' });
      case 'start':
        if (p !== this.host || this.playing) return;
        return this.start();
      case 'role':
        if (this.playing) return;
        if (m.watch && !p.watch && this.people.filter((x) => x.watch).length < MAX_WATCHERS) p.watch = true;
        else if (!m.watch && p.watch && this.players.length < 2) p.watch = false;
        return this.sendRoom();
      case 'aim': {
        // live aiming, so the others can watch the cue move (throttled)
        if (!g || g.st.over || seat !== g.st.turn || g.busy) return;
        const now = Date.now();
        if (now - this.aimAt < 50) return;
        this.aimAt = now;
        const a = num(m.a, -10, 10),
          pw = num(m.p, 0, 1);
        if (a === null || pw === null) return;
        const out = { t: 'aim', a, p: pw };
        const x = num(m.x, -50, 1050),
          y = num(m.y, -50, 550);
        if (x !== null && y !== null) Object.assign(out, { x, y });
        for (const q of this.people) if (q !== p) this.send(q, out);
        return;
      }
      case 'shot':
        if (!g || g.st.over || seat !== g.st.turn || m.seq !== g.st.shots || g.busy) return;
        return this.shot(p, m);
      case 'resign':
        if (!g || g.st.over || seat < 0) return;
        return this.finish(1 - seat, 'resigned');
      case 'rematch':
        if (!g || !g.st.over || seat < 0) return;
        if (!g.rematch.includes(seat)) g.rematch.push(seat);
        if (g.rematch.length === 2) return this.start(true);
        return this.broadcast(this.state());
      case 'emote': {
        if (!EMOTES.includes(m.e)) return;
        const now = Date.now();
        if (now - (this.emoteAt.get(p.pid) || 0) < 1200) return;
        this.emoteAt.set(p.pid, now);
        return this.broadcast({ t: 'emote', pid: p.pid, seat, e: m.e, name: p.name });
      }
      case 'leave':
        return this.remove(p, true);
    }
  }

  start(rematch = false) {
    this.people = this.people.filter((p) => !p.gone);
    let pa, pb;
    if (rematch && this.g) {
      pa = this.people.find((p) => p.pid === this.g.pids[0]);
      pb = this.people.find((p) => p.pid === this.g.pids[1]);
      if (!pa || !pb) return;
    } else {
      const ps = this.players.slice(0, 2);
      if (ps.length < 2) return this.send(this.host, { t: 'err', m: 'Waiting for a second player to join.' });
      [pa, pb] = ps;
    }
    // in a rematch the loser breaks; otherwise it's a coin toss
    const first = rematch && this.g?.st.over ? 1 - this.g.st.over.winner : Math.random() < 0.5 ? 0 : 1;
    this.g = {
      id: crypto.randomUUID().slice(0, 8),
      pids: [pa.pid, pb.pid],
      names: [pa.name, pb.name],
      st: newGame(Math.random, first),
      rematch: [],
      busy: false,
      deadline: 0,
    };
    this.armTimer(0);
    this.sendRoom();
    this.broadcast(this.state());
  }

  shot(p, m) {
    const g = this.g;
    const dx = num(m.dx, -1, 1),
      dy = num(m.dy, -1, 1),
      power = num(m.power, 0, 1),
      spinX = num(m.spinX ?? 0, -1, 1),
      spinY = num(m.spinY ?? 0, -1, 1);
    if ([dx, dy, power, spinX, spinY].includes(null)) return;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.9 || len > 1.1) return;
    let balls = g.st.balls;
    if (m.cue) {
      const x = num(m.cue.x, 0, 1000),
        y = num(m.cue.y, 0, 500);
      if (!g.st.ballInHand || x === null || y === null || !canPlace(balls, x, y, g.st.kitchen))
        return this.send(p, this.state());
      balls = balls.map((b) => (b.n === 0 ? { n: 0, x, y, on: true } : b));
    }
    const before = { ...g.st, balls };
    const shot = { dx, dy, power, spinX, spinY };
    const sim = new Sim(balls, shot).run();
    const after = applyShot(before, sim.result(), sim);
    g.st = after;
    const animMs = sim.steps * STEP * 1000;
    this.broadcast({ t: 'shot', id: g.id, seq: before.shots, before, shot, after, ms: animMs });
    if (after.over) return this.finish(after.over.winner, after.over.reason, true);
    this.armTimer(animMs + 1200);
  }

  armTimer(extra) {
    const g = this.g;
    clearTimeout(this.timer);
    if (!g || g.st.over) return;
    g.deadline = Date.now() + extra + SHOT_MS;
    const seq = g.st.shots,
      turn = g.st.turn;
    this.timer = setTimeout(() => {
      if (!this.g || this.g !== g || g.st.over || g.st.shots !== seq || g.st.turn !== turn) return;
      g.st = timeFoul(g.st);
      this.armTimer(0);
      this.broadcast(this.state());
    }, extra + SHOT_MS);
  }

  finish(winner, reason, quiet = false) {
    const g = this.g;
    if (!g) return;
    clearTimeout(this.timer);
    if (!g.st.over) g.st = { ...g.st, over: { winner, reason } };
    this.sendRoom();
    if (!quiet) this.broadcast(this.state());
  }

  state() {
    const g = this.g;
    return {
      t: 'state',
      id: g.id,
      pids: g.pids,
      names: g.names,
      st: g.st,
      left: g.st.over ? 0 : Math.max(0, g.deadline - Date.now()),
      rematch: g.rematch,
      gone: g.pids.map((pid) => {
        const p = this.people.find((x) => x.pid === pid);
        return !p || p.gone;
      }),
    };
  }

  disconnect(p) {
    p.ws = null;
    p.gone = true;
    if (!this.playing || this.seatOf(p) < 0) return this.remove(p);
    p.goneTimer = setTimeout(() => this.remove(p, true), GONE_MS);
    this.sendRoom();
    this.broadcast(this.state());
  }

  remove(p, forfeit = false) {
    clearTimeout(p.goneTimer);
    const seat = this.seatOf(p);
    this.people = this.people.filter((x) => x !== p);
    if (p.ws)
      try {
        p.ws.close(1000, 'left');
      } catch {}
    if (forfeit && this.playing && seat >= 0) this.finish(1 - seat, 'left the game');
    if (!this.people.some((x) => !x.gone)) {
      clearTimeout(this.timer);
      this.g = null;
      return;
    }
    this.sendRoom();
    if (this.g) this.broadcast(this.state());
  }

  sendRoom() {
    const host = this.host;
    this.broadcast({
      t: 'room',
      playing: this.playing,
      game: this.g ? this.g.id : null,
      people: this.people.map((p) => ({
        pid: p.pid,
        name: p.name,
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
