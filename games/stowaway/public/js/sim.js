// The game itself: who is who, kills, sabotage, meetings, votes, wins, and the bots. It runs on the server for
// online rooms and in the browser when you play alone, so nobody's browser ever knows more than its player may.
// Pure (no DOM, no three.js).
import { makeWorld, PLACES, SEATS, STATIONS, station, TASKS, DUCTS, ductNext, CAMS, DOORS, doorsOf, whereAt, roomIndex, deckY, OUTSIDE } from './ship.js'; // prettier-ignore
import { Nav } from './nav.js';
import { Bots } from './bots.js';

export const MAX = 30;
export const MIN = 4;
export const SPEED = 4.2;
export const HEAR = 15; // metres a voice carries
export const KILL_REACH = 2.1;
export const USE_REACH = 2.3;
export const REPORT_REACH = 4.2;
export const EYE = 1.58;
export const HEAT_MS = 55000;
export const FLOOD_MS = 60000;
export const SAB_WAIT = 28000;
export const DOOR_MS = 10000;
export const DOOR_WAIT = 26000;
export const REJOIN_MS = 40000;
export const CROWD = 12; // a public ship has at least this many aboard, bots included

export const CONFIG = {
  bots: 9, // how many bots play along
  stows: 0, // 0: as many as suit the crowd
  kill: 25, // seconds between kills
  discuss: 15,
  vote: 60,
  tasks: 5,
  speed: 1,
  reveal: true, // say what the one thrown overboard was
  doctor: true,
  engineer: true,
  castaway: false,
  voice: 'near', // near | off
};
const LIMITS = { bots: [0, 29], stows: [0, 6], kill: [10, 60], discuss: [0, 60], vote: [15, 120], tasks: [2, 9], speed: [0.75, 1.5] }; // prettier-ignore
export function cleanConfig(c = {}, base = CONFIG) {
  const out = { ...base };
  for (const [k, [a, b]] of Object.entries(LIMITS)) {
    const v = Number(c[k]);
    if (c[k] !== undefined && c[k] !== null && Number.isFinite(v)) out[k] = Math.min(b, Math.max(a, k === 'speed' ? v : Math.round(v))); // prettier-ignore
  }
  for (const k of ['reveal', 'doctor', 'engineer', 'castaway']) if (typeof c[k] === 'boolean') out[k] = c[k];
  if (c.voice === 'near' || c.voice === 'off') out.voice = c.voice;
  return out;
}
export const stowsFor = (n) => (n <= 7 ? 1 : n <= 14 ? 2 : n <= 18 ? 3 : n <= 22 ? 4 : n <= 26 ? 5 : 6);
// what can be said with one press (p: about a player, r: about a place)
export const SAYS = ['found', 'saw', 'duct', 'sus', 'with', 'was', 'where', 'skip', 'clear', 'yes', 'no', 'hello', 'start', 'follow']; // prettier-ignore

export const isStow = (p) => p.role === 'stow';
const r2 = (v) => Math.round(v * 100);

export class Sim {
  /** o: { send(ids, msg), rnd, open (a public room: no typed words), now } */
  constructor(o) {
    this.send = o.send;
    this.rnd = o.rnd || Math.random;
    this.open = !!o.open;
    this.now = o.now || 0;
    this.world = o.world || makeWorld();
    this.nav = o.nav || new Nav(this.world, SEATS[0]);
    this.cfg = cleanConfig(o.cfg);
    this.players = new Array(MAX).fill(null);
    this.phase = 'lobby';
    this.until = 0;
    this.bodies = [];
    this.sab = null;
    this.sabReady = 0;
    this.shutUntil = new Float64Array(DOORS.length);
    this.shutReady = new Map();
    this.snapAt = 0;
    this.round = 0;
    this.sailAt = 0; // a public ship sails by itself
    this.host = null;
    this.bots = new Bots(this);
    this.fillBots();
  }

  /* ---------------- who is here ---------------- */
  get list() {
    return this.players.filter(Boolean);
  }
  get humans() {
    return this.players.filter((p) => p && !p.bot && !p.off);
  }
  living(team) {
    return this.players.filter((p) => p && p.alive && (!team || (team === 'stow') === isStow(p)));
  }
  pick(a) {
    return a[Math.floor(this.rnd() * a.length)];
  }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  tell(p, msg) {
    if (p && !p.bot && !p.off) this.send([p.id], msg);
  }
  all(msg, test) {
    const ids = [];
    for (const p of this.players) if (p && !p.bot && !p.off && (!test || test(p))) ids.push(p.id);
    if (ids.length) this.send(ids, msg);
  }

  blank(i, o) {
    const s = SEATS[i % SEATS.length];
    return { i, x: s.x, y: s.y, z: s.z, ry: s.ry, mode: 0, role: null, alive: true, duct: -1, ductAt: 0, cam: -1, tasks: [], killAt: 0, bells: 0, vote: null, off: 0, slack: 1, moved: this.now, said: 0, done: 0, kills: 0, ...o }; // prettier-ignore
  }
  /** Someone comes aboard (or back). Returns the player, or null when the ship is full. */
  join(id, name, look, key) {
    const back = key && this.players.find((p) => p && !p.bot && p.key === key);
    if (back) {
      const old = back.id;
      back.id = id;
      back.off = 0;
      back.name = name || back.name;
      this.moved(back);
      if (!this.humans.some((p) => p.id === this.host) || this.host === old) this.host = id;
      this.welcome(back);
      this.roster();
      return back;
    }
    let i = this.players.findIndex((p) => !p);
    if (i < 0 && this.phase === 'lobby') {
      const b = this.players.findLast((p) => p.bot);
      if (b) {
        i = b.i;
        this.players[i] = null;
        this.cfg.bots = this.players.filter((p) => p?.bot).length;
      }
    }
    if (i < 0) return null;
    const p = (this.players[i] = this.blank(i, { id, key, name: this.freeName(name || 'Sailor'), look }));
    if (this.phase !== 'lobby') Object.assign(p, { alive: false, role: 'watch' });
    if (!this.humans.some((q) => q.id === this.host)) this.host = id;
    this.welcome(p);
    this.roster();
    return p;
  }
  freeName(name) {
    const used = new Set(this.list.map((p) => p.name.toLowerCase()));
    if (!used.has(name.toLowerCase())) return name;
    for (let n = 2; ; n++) if (!used.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`;
  }
  leave(id) {
    const p = this.players.find((q) => q && q.id === id);
    if (!p) return;
    p.off = this.now || 1;
    p.mode = 0;
    p.cam = -1;
    if (this.sab?.hold) for (const k of Object.keys(this.sab.hold)) if (this.sab.hold[k] === p.i) this.sab.hold[k] = -1; // prettier-ignore
    if (this.host === id) this.host = this.humans[0]?.id || null;
    if (this.phase === 'lobby' || p.role === 'watch') this.drop(p);
    else this.roster();
  }
  /** Gone for good. */
  drop(p) {
    this.players[p.i] = null;
    if (this.host === p.id) this.host = this.humans[0]?.id || null;
    this.bodies = this.bodies.filter((b) => b.i !== p.i);
    this.roster();
    if (this.phase === 'play' || this.phase === 'meeting') this.checkWin();
    if (this.phase === 'meeting') this.voteDone();
  }
  fillBots() {
    if (this.phase !== 'lobby') return;
    let n = this.players.filter((p) => p?.bot).length;
    const want = Math.min(this.cfg.bots, MAX - this.list.length + n);
    for (let i = MAX - 1; i >= 0 && n > want; i--)
      if (this.players[i]?.bot) {
        this.players[i] = null;
        n--;
      }
    for (let i = 0; i < MAX && n < want; i++)
      if (!this.players[i]) {
        this.players[i] = this.blank(i, this.bots.make(i));
        n++;
      }
  }

  /* ---------------- what a browser is told ---------------- */
  welcome(p) {
    this.tell(p, { t: 'welcome', you: p.i, phase: this.phase, left: Math.max(0, this.until - this.now), open: this.open, at: [p.x, p.y, p.z, p.ry] }); // prettier-ignore
    if (this.phase !== 'lobby') {
      this.tellRole(p);
      this.tell(p, this.sabMsg());
      this.tell(p, this.barMsg());
      if (this.phase === 'meeting') this.tell(p, this.meetMsg());
      this.tell(p, { t: 'dead', list: this.knownDead() });
    }
    this.tell(p, this.doorMsg());
    if (this.sailAt) this.tell(p, { t: 'auto', left: this.sailAt - this.now });
  }
  roster() {
    this.all({ t: 'roster', host: this.players.find((p) => p && p.id === this.host)?.i ?? -1, cfg: this.cfg, list: this.list.map((p) => ({ i: p.i, n: p.name, l: p.look, b: p.bot ? 1 : 0, o: p.off ? 1 : 0, w: p.role === 'watch' ? 1 : 0 })) }); // prettier-ignore
  }
  tellRole(p) {
    this.tell(p, {
      t: 'role',
      role: p.role,
      alive: p.alive,
      mates: isStow(p) ? this.list.filter(isStow).map((q) => q.i) : [],
      tasks: p.tasks.map((t) => [t.id, t.steps, t.at]),
      kill: Math.max(0, p.killAt - this.now),
      sab: Math.max(0, this.sabReady - this.now),
      bells: p.bells,
      n: this.list.filter(isStow).length,
    });
  }
  sabMsg() {
    const s = this.sab;
    return s ? { t: 'sab', k: s.k, left: s.until ? s.until - this.now : 0, sw: s.sw, hold: s.hold && Object.fromEntries(Object.entries(s.hold).map(([k, v]) => [k, v >= 0 ? 1 : 0])), fixed: s.fixed } : { t: 'sab', k: null }; // prettier-ignore
  }
  tellSab() {
    this.all(this.sabMsg());
  }
  doorMsg() {
    return { t: 'doors', shut: [...this.world.shut].flatMap((v, i) => (v ? [i] : [])) };
  }
  barMsg() {
    let [n, d] = [0, 0];
    for (const p of this.players)
      if (p && this.counts(p))
        for (const t of p.tasks) {
          n += t.steps.length;
          d += t.at;
        }
    return { t: 'bar', d, n };
  }
  /** Do this player's jobs count for the crew? */
  counts(p) {
    return p.role === 'crew' || p.role === 'doctor' || p.role === 'engineer';
  }
  knownDead() {
    return this.list.filter((p) => p.role !== 'watch' && !p.alive && p.known).map((p) => p.i);
  }
  snapshots() {
    const row = (p, f = 0) => [p.i, r2(p.x), r2(p.y), r2(p.z), r2(p.ry), p.mode, f];
    for (const v of this.players) {
      if (!v || v.bot || v.off) continue;
      const eye = v.cam >= 0 ? CAMS[v.cam] : null;
      const list = [];
      const free = this.phase === 'lobby' || this.phase === 'end';
      for (const p of this.players) {
        if (!p || p === v || p.role === 'watch') continue;
        const ghost = !p.alive && !free;
        if (ghost && v.alive) continue;
        if (p.duct >= 0 && v.alive && !isStow(v)) continue;
        const near = this.close(v, p, ghost || !v.alive ? 60 : 34) || (eye && this.close(eye, p, 34, 12));
        if (!near && this.phase !== 'meeting') continue;
        list.push(row(p, (ghost ? 1 : 0) | (p.duct >= 0 ? 2 : 0)));
      }
      const bodies = this.bodies
        .filter((b) => this.close(v, b, 34) || (eye && this.close(eye, b, 34, 12)))
        .map((b) => [b.i, r2(b.x), r2(b.y), r2(b.z), r2(b.ry)]);
      this.send([v.id], { t: 's', n: Math.round(this.now), p: list, b: bodies, c: this.players.some((q) => q && q.cam >= 0) ? 1 : 0 }); // prettier-ignore
    }
  }
  close(a, b, d, dy = 7) {
    return (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < d * d && Math.abs(a.y - b.y) < dy;
  }
  /** Can p see point q (a body or player)? */
  sees(p, q, reach = 14, h = 1.2) {
    if (this.sab?.k === 'lights' && !isStow(p)) reach *= 0.38;
    if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 > reach * reach || Math.abs(p.y - q.y) > 5) return false;
    return this.world.clear({ x: p.x, y: p.y + EYE, z: p.z }, { x: q.x, y: q.y + h, z: q.z });
  }
  /** Who hears p speak: ids. The dead are only ever heard by the dead. */
  hearers(id) {
    const p = this.players.find((q) => q && q.id === id);
    if (!p || p.off || this.cfg.voice === 'off' || this.open) return null;
    const free = this.phase === 'lobby' || this.phase === 'end';
    const ghost = !free && !p.alive;
    if (!ghost && this.phase === 'play' && p.duct >= 0) return null;
    const ids = [];
    for (const q of this.players) {
      if (!q || q === p || q.bot || q.off) continue;
      if (ghost && q.alive) continue;
      if (this.phase === 'play' && !ghost && !this.close(p, q, HEAR, 2.6)) continue;
      ids.push(q.id);
    }
    return { from: p.i, ids };
  }

  /* ---------------- a round ---------------- */
  start() {
    if (this.phase !== 'lobby' || this.list.length < MIN) return false;
    this.round++;
    const all = this.shuffle(this.list);
    const n = Math.min(this.cfg.stows || stowsFor(all.length), Math.max(1, Math.floor((all.length - 1) / 2)));
    all.forEach((p, i) => (p.role = i < n ? 'stow' : 'crew'));
    const extra = all.slice(n);
    for (const r of ['doctor', 'engineer', 'castaway'])
      if (this.cfg[r] && extra.length > 3) extra.pop().role = r;
    const seats = this.shuffle(SEATS.map((_, i) => i));
    this.list.forEach((p, i) => {
      p.alive = true;
      p.known = false;
      p.duct = p.cam = -1;
      p.ductAt = 0;
      p.bells = 1;
      p.vote = null;
      p.kills = p.done = 0;
      p.tasks = this.deal();
      this.seat(p, seats[i]);
    });
    this.bodies = [];
    this.clearSab();
    this.bots.newRound();
    this.go('reveal', 6500);
    for (const p of this.list) this.tellRole(p);
    this.all(this.barMsg());
    return true;
  }
  deal() {
    const n = this.cfg.tasks;
    const pickOf = (len, k) => this.shuffle(TASKS.filter((t) => len.includes(t.len))).slice(0, k);
    const long = Math.min(5, Math.max(1, Math.round(n * 0.3)));
    const seen = this.rnd() < 0.3 ? 1 : 0;
    const list = [...pickOf(['long'], long), ...pickOf(['seen'], seen)];
    list.push(...pickOf(['short'], n - list.length));
    return this.shuffle(list).map((t) => ({ id: t.id, at: 0, steps: t.steps.map((s) => (Array.isArray(s) ? this.pick(s) : s)) })); // prettier-ignore
  }
  seat(p, n) {
    const s = SEATS[n % SEATS.length];
    Object.assign(p, { x: s.x, y: s.y, z: s.z, ry: s.ry, mode: 0, duct: -1, cam: -1 });
    this.moved(p);
    this.tell(p, { t: 'at', x: s.x, y: s.y, z: s.z, ry: s.ry });
  }
  moved(p) {
    p.moved = this.now;
    p.slack = 1.5;
  }
  go(phase, ms = 0, more = {}) {
    this.phase = phase;
    this.until = ms ? this.now + ms : 0;
    this.all({ t: 'phase', p: phase, left: ms, ...more });
  }
  play(first) {
    this.go('play');
    const wait = first ? Math.min(12, this.cfg.kill) : this.cfg.kill;
    for (const p of this.list) if (isStow(p)) p.killAt = this.now + wait * 1000;
    this.sabReady = Math.max(this.sabReady, this.now + (first ? 14000 : 12000));
    this.bellReady = this.now + 15000;
    this.all({ t: 'cool', kill: wait * 1000, sab: this.sabReady - this.now }, isStow);
    this.bots.wake();
  }

  /** A public ship: strangers come aboard, bots make up the numbers, and off it goes. */
  sail() {
    const n = this.humans.length;
    if (!n) {
      this.sailAt = 0;
      return;
    }
    const bots = Math.max(0, CROWD - n);
    if (bots !== this.cfg.bots) {
      this.cfg.bots = bots;
      this.fillBots();
      this.roster();
    }
    const old = this.sailAt;
    if (!old) this.sailAt = this.now + (this.round ? 25000 : 40000);
    else if (n >= CROWD) this.sailAt = Math.min(old, this.now + 15000);
    if (this.sailAt !== old) this.all({ t: 'auto', left: this.sailAt - this.now });
    if (this.now >= this.sailAt) {
      this.sailAt = 0;
      this.start();
    }
  }

  tick(now) {
    const dt = Math.min(0.25, Math.max(0, (now - this.now) / 1000));
    this.now = now;
    for (const p of this.players)
      if (p && p.off && now - p.off > (this.phase === 'lobby' ? 0 : REJOIN_MS)) this.drop(p);
    if (this.open && this.phase === 'lobby') this.sail();
    if (this.phase === 'reveal' && now >= this.until) this.play(true);
    else if (this.phase === 'end' && now >= this.until) this.toLobby();
    else if (this.phase === 'meeting') this.meetTick();
    if (this.phase === 'play') {
      this.sabTick();
      this.doorTick();
      for (const p of this.players)
        if (p && p.role === 'engineer' && p.duct >= 0 && now - p.ductAt > 12000) this.ductOut(p, now + 20000);
    }
    this.bots.tick(dt);
    if (now >= this.snapAt) {
      this.snapAt = now + 85;
      this.snapshots();
    }
  }
  toLobby() {
    this.phase = 'lobby';
    this.until = 0;
    this.bodies = [];
    this.clearSab();
    for (const p of [...this.list]) {
      if (p.off) this.players[p.i] = null;
      Object.assign(p, { role: null, alive: true, duct: -1, cam: -1, tasks: [] });
    }
    this.fillBots();
    this.go('lobby');
    this.roster();
  }

  /* ---------------- messages from players ---------------- */
  message(id, m) {
    const p = this.players.find((q) => q && q.id === id);
    if (!p || !m || typeof m !== 'object') return;
    const f = this['on_' + m.t];
    if (typeof m.t === 'string' && f) f.call(this, p, m);
  }
  on_pos(p, m) {
    const [x, y, z, ry] = [m.x, m.y, m.z, m.r].map(Number);
    if (![x, y, z, ry].every(Number.isFinite)) return;
    p.ry = ry % (Math.PI * 2);
    if (this.phase === 'meeting' || this.phase === 'reveal' || p.duct >= 0) return;
    const dt = Math.min(2, (this.now - p.moved) / 1000);
    p.moved = this.now;
    const ghost = !p.alive;
    p.slack = Math.min(3, p.slack + dt * SPEED * this.cfg.speed * (ghost ? 2.6 : 1.25));
    const d = Math.hypot(x - p.x, z - p.z);
    const inside = Math.abs(x) < 60 && Math.abs(z) < 14 && y > -1 && y < 14;
    let ok = inside && d <= p.slack && (ghost || Math.abs(y - p.y) < 1.6);
    if (ok && !ghost && d > 0.02) {
      const f = this.world.floor(x, z, y + 0.3);
      ok = Math.abs(f - y) < 1.1 && this.world.clear({ x: p.x, y: p.y + 1.3, z: p.z }, { x, y: y + 1.3, z });
    }
    if (!ok) {
      this.tell(p, { t: 'at', x: p.x, y: p.y, z: p.z });
      return;
    }
    p.slack = Math.max(0, p.slack - d);
    let mode = Math.min(5, Math.max(0, m.m | 0));
    // the health check only lights up for one who really has it to do
    if (mode === 5 && !this.scanning(p)) mode = 0;
    Object.assign(p, { x, y, z, mode });
  }
  scanning(p) {
    const t = p.alive && this.counts(p) && p.tasks.find((q) => q.id === 'scan');
    return !!t && t.at < 1 && this.near(p, station.scan, 1.4);
  }
  on_cfg(p, m) {
    if (this.open || p.id !== this.host || this.phase !== 'lobby') return;
    this.cfg = cleanConfig(m.c, this.cfg);
    this.fillBots();
    this.roster();
  }
  on_start(p) {
    if (!this.open && p.id === this.host && !this.start()) this.tell(p, { t: 'note', k: 'few' });
  }
  on_again(p) {
    if (!this.open && p.id === this.host && this.phase === 'end') this.toLobby();
  }
  on_look(p, m) {
    if (this.phase !== 'lobby' || !m.l || typeof m.l !== 'object') return;
    p.look = m.l;
    if (m.n) p.name = p.name.toLowerCase() === m.n.toLowerCase() ? m.n : ((p.name = ''), this.freeName(m.n));
    this.roster();
  }
  on_kill(p, m) {
    this.kill(p, this.players[m.v | 0]);
  }
  kill(p, v) {
    if (this.phase !== 'play' || !isStow(p) || !p.alive || p.duct >= 0 || this.now < p.killAt - 150)
      return false;
    if (!v || !v.alive || isStow(v) || v.duct >= 0 || v.role === 'watch') return false;
    if (Math.hypot(p.x - v.x, p.z - v.z) > KILL_REACH + 0.6 || Math.abs(p.y - v.y) > 1.3) return false;
    if (!this.world.clear({ x: p.x, y: p.y + 1.2, z: p.z }, { x: v.x, y: v.y + 1.2, z: v.z })) return false;
    v.alive = false;
    v.diedAt = this.now;
    v.cam = -1;
    if (this.sab?.hold) for (const k of Object.keys(this.sab.hold)) if (this.sab.hold[k] === v.i) this.sab.hold[k] = -1; // prettier-ignore
    p.killAt = this.now + this.cfg.kill * 1000;
    p.kills++;
    const ry = Math.atan2(v.x - p.x, v.z - p.z);
    this.bodies.push({ i: v.i, x: v.x, y: v.y, z: v.z, ry, at: this.now, by: p.i });
    this.tell(p, { t: 'cool', kill: this.cfg.kill * 1000 });
    this.tell(v, { t: 'killed', by: p.i });
    this.all({ t: 'fx', k: 'kill', a: p.i, v: v.i }, (q) => q === p || q === v || (q.alive ? this.sees(q, v, 22) : this.close(q, v, 30))); // prettier-ignore
    this.bots.killed(p, v);
    this.tellRole(v);
    this.checkWin();
    return true;
  }
  on_report(p, m) {
    const b = this.bodies.find((q) => q.i === (m.b | 0));
    if (b) this.report(p, b);
  }
  report(p, b) {
    if (this.phase !== 'play' || !p.alive || p.duct >= 0) return false;
    if (Math.hypot(p.x - b.x, p.z - b.z) > REPORT_REACH + 0.6 || Math.abs(p.y - b.y) > 2.4) return false;
    this.meet(p, b);
    return true;
  }
  near(p, s, reach = USE_REACH) {
    return Math.hypot(p.x - s.sx, p.z - s.sz) < reach && Math.abs(p.y - s.y) < 1.6;
  }
  on_bell(p) {
    if (this.phase !== 'play' || !p.alive || p.duct >= 0 || p.bells < 1) return;
    if (Math.hypot(p.x + 4, p.z) > 3.4 || Math.abs(p.y - deckY(1)) > 1) return;
    if (this.now < this.bellReady || this.sab) return this.tell(p, { t: 'note', k: this.sab ? 'bellsab' : 'bellwait' }); // prettier-ignore
    p.bells--;
    this.meet(p, null);
  }

  /* ducts */
  on_duct(p, m) {
    if (this.phase !== 'play' || !p.alive || (!isStow(p) && p.role !== 'engineer')) return;
    if (m.a === 'in') {
      const d = DUCTS[m.i | 0];
      if (p.duct >= 0 || !d || Math.hypot(p.x - d.x, p.z - d.z) > 1.9 || Math.abs(p.y - d.y) > 1.2) return;
      if (p.role === 'engineer' && this.now < p.ductAt) return this.tell(p, { t: 'note', k: 'ductwait', s: Math.ceil((p.ductAt - this.now) / 1000) }); // prettier-ignore
      this.ductIn(p, d.i);
    } else if (p.duct >= 0 && m.a === 'go') this.ductGo(p, m.w === -1 ? -1 : 1);
    else if (p.duct >= 0 && m.a === 'out') this.ductOut(p);
  }
  ductFx(p, k) {
    this.all({ t: 'fx', k, a: p.i, d: p.duct }, (q) => q === p || this.sees(q, DUCTS[p.duct], 20, 0.8));
    this.bots.duct(p, DUCTS[p.duct]);
  }
  ductIn(p, i) {
    const d = DUCTS[i];
    p.duct = i;
    p.ductAt = this.now;
    Object.assign(p, { x: d.x, y: d.y, z: d.z, mode: 0 });
    this.tell(p, { t: 'duct', i });
    this.ductFx(p, 'in');
  }
  ductGo(p, way) {
    p.duct = ductNext(p.duct, way);
    const d = DUCTS[p.duct];
    Object.assign(p, { x: d.x, y: d.y, z: d.z });
    this.tell(p, { t: 'duct', i: p.duct });
  }
  ductOut(p, ready = this.now + 20000) {
    this.ductFx(p, 'out');
    p.duct = -1;
    p.ductAt = ready;
    this.moved(p);
    this.tell(p, { t: 'duct', i: -1 });
  }

  /* jobs */
  on_task(p, m) {
    if (this.phase !== 'play') return;
    const t = p.tasks.find((q) => q.id === m.k);
    if (!t || t.at >= t.steps.length || !this.counts(p)) return;
    if (!this.near(p, station[t.steps[t.at]]) || this.now - (p.taskAt || 0) < 900) return;
    this.taskStep(p, t);
  }
  taskStep(p, t) {
    p.taskAt = this.now;
    t.at++;
    if (t.at >= t.steps.length) p.done++;
    this.tell(p, { t: 'task', k: t.id, at: t.at });
    this.all(this.barMsg());
    this.checkWin();
  }
  on_cam(p, m) {
    const i = m.i | 0;
    p.cam = this.phase === 'play' && p.duct < 0 && this.sab?.k !== 'jam' && i >= 0 && i < CAMS.length && this.near(p, station.cams, 3) ? i : -1; // prettier-ignore
  }

  /* sabotage */
  on_sab(p, m) {
    if (isStow(p)) this.sabotage(p, String(m.k), m.r);
  }
  sabotage(p, k, r) {
    if (this.phase !== 'play' || !p) return false;
    if (k === 'doors') {
      const room = Number(r);
      const doors = PLACES[room] ? doorsOf(room) : [];
      if (!doors.length || this.now < (this.shutReady.get(room) || 0)) return false;
      this.shutReady.set(room, this.now + DOOR_WAIT);
      for (const d of doors) {
        this.world.shut[d] = 1;
        this.shutUntil[d] = this.now + DOOR_MS;
      }
      // nobody is left standing in a door
      for (const q of this.players)
        if (q && q.alive && q.duct < 0) {
          const [x, z] = [q.x, q.z];
          this.world.push(q);
          if (x !== q.x || z !== q.z) this.tell(q, { t: 'at', x: q.x, y: q.y, z: q.z });
        }
      this.all(this.doorMsg());
      return true;
    }
    if (this.sab || this.now < this.sabReady) return false;
    if (k === 'lights') this.sab = { k, sw: Array.from({ length: 6 }, () => (this.rnd() < 0.4 ? 1 : 0)) };
    else if (k === 'jam') this.sab = { k };
    else if (k === 'heat') this.sab = { k, until: this.now + HEAT_MS, hold: { coolP: -1, coolS: -1 } };
    else if (k === 'flood') this.sab = { k, until: this.now + FLOOD_MS, fixed: { bilgeA: 0, bilgeB: 0 } };
    else return false;
    if (k === 'lights' && this.sab.sw.every(Boolean)) this.sab.sw[2] = 0;
    if (k === 'jam') for (const q of this.list) q.cam = -1;
    this.tellSab();
    this.bots.trouble();
    return true;
  }
  /** Hands on a repair: lights {s: switch}, jam {ok}, heat {on}, flood {ok}. */
  on_fix(p, m) {
    if (this.phase !== 'play' || !p.alive || !this.sab || p.duct >= 0) return;
    this.fix(p, String(m.at), m);
  }
  fix(p, at, m) {
    const s = this.sab;
    if (!s || !station[at]) return;
    const near = this.near(p, station[at], USE_REACH + 0.4);
    if (s.k === 'heat' && at in s.hold) {
      if (m.on && near && s.hold[at] < 0) s.hold[at] = p.i;
      else if (!m.on && s.hold[at] === p.i) s.hold[at] = -1;
      else return;
      if (Object.values(s.hold).every((v) => v >= 0)) return this.endSab();
      return this.tellSab();
    }
    if (!near) return;
    if (s.k === 'lights' && at === 'breaker') {
      const i = m.s | 0;
      if (i < 0 || i >= s.sw.length) return;
      s.sw[i] ^= 1;
      if (s.sw.every(Boolean)) return this.endSab();
      return this.tellSab();
    }
    if (s.k === 'jam' && at === 'antenna' && m.ok) return this.endSab();
    if (s.k === 'flood' && at in s.fixed && m.ok && !s.fixed[at]) {
      s.fixed[at] = 1;
      if (Object.values(s.fixed).every(Boolean)) return this.endSab();
      this.tellSab();
    }
  }
  endSab() {
    this.sab = null;
    this.sabReady = this.now + SAB_WAIT;
    this.tellSab();
    this.all({ t: 'cool', sab: SAB_WAIT }, isStow);
    this.bots.calm();
  }
  clearSab() {
    this.sab = null;
    this.sabReady = 0;
    this.shutReady.clear();
    this.openDoors();
    this.tellSab();
  }
  openDoors() {
    if (!this.world.shut.some(Boolean)) return;
    this.world.shut.fill(0);
    this.all(this.doorMsg());
  }
  sabTick() {
    const s = this.sab;
    if (!s) return;
    // a hand that has let go or walked off
    if (s.hold)
      for (const k of Object.keys(s.hold)) {
        const q = this.players[s.hold[k]];
        if (s.hold[k] >= 0 && (!q || !q.alive || !this.near(q, station[k], USE_REACH + 0.8))) {
          s.hold[k] = -1;
          this.tellSab();
        }
      }
    if (s.until && this.now >= s.until) this.end('stow', s.k);
  }
  doorTick() {
    let any = false;
    for (let i = 0; i < DOORS.length; i++)
      if (this.world.shut[i] && this.now >= this.shutUntil[i]) {
        this.world.shut[i] = 0;
        any = true;
      }
    if (any) this.all(this.doorMsg());
  }

  /* ---------------- meetings ---------------- */
  meet(by, body) {
    const room = body ? whereAt(body.x, body.y, body.z) : -1;
    const fresh = this.list.filter((p) => !p.alive && p.role !== 'watch' && !p.known);
    for (const p of fresh) p.known = true;
    this.meeting = { by: by.i, body: body ? body.i : -1, room, fresh: fresh.map((p) => p.i), step: 'gather', voted: [], says: 0 }; // prettier-ignore
    this.phase = 'meeting';
    this.until = this.now + 4200;
    if (this.sab && this.sab.k !== 'lights' && this.sab.k !== 'jam') {
      this.sab = null;
      this.sabReady = this.now;
      this.tellSab();
    }
    this.openDoors();
    const order = this.shuffle(SEATS.map((_, i) => i));
    let n = 0;
    const alive = this.living();
    // the inner ring fills first, evenly
    const inner = order.filter((i) => i < 12);
    const outer = order.filter((i) => i >= 12);
    const seats = [...inner, ...outer];
    for (const p of alive) this.seat(p, seats[n++]);
    for (const p of this.list) p.vote = null;
    this.all(this.meetMsg());
    this.all({ t: 'dead', list: this.knownDead() });
    if (body) {
      const secs = Math.round((this.now - body.at) / 1000);
      for (const p of alive)
        if (p.role === 'doctor') this.tell(p, { t: 'note', k: 'doctor', s: secs, p: body.i });
    }
    this.bots.meet(this.bodies, body, by);
    this.bodies = [];
  }
  meetMsg() {
    const m = this.meeting;
    return { t: 'meet', by: m.by, body: m.body, room: m.room, fresh: m.fresh, step: m.step, left: Math.max(0, this.until - this.now), voted: m.voted }; // prettier-ignore
  }
  meetTick() {
    const m = this.meeting;
    if (this.now < this.until) return;
    const step = (s, ms) => {
      m.step = s;
      this.until = this.now + ms;
      this.all(this.meetMsg());
    };
    if (m.step === 'gather') step('talk', this.cfg.discuss * 1000);
    else if (m.step === 'talk') step('vote', this.cfg.vote * 1000);
    else if (m.step === 'vote') this.count();
    else if (m.step === 'result') {
      if (m.out >= 0) {
        const p = this.players[m.out];
        if (p) {
          p.alive = false;
          p.known = true;
          p.diedAt = this.now;
        }
        m.step = 'out';
        this.until = this.now + 9500;
        const left = this.living('stow').length;
        this.all({ t: 'out', i: m.out, stow: this.cfg.reveal && p ? (isStow(p) ? 1 : 0) : -1, left: this.cfg.reveal ? left : -1 }); // prettier-ignore
        if (p) this.tellRole(p);
        this.all({ t: 'dead', list: this.knownDead() });
      } else this.afterMeet();
    } else if (m.step === 'out') {
      const p = this.players[m.out];
      if (p && p.role === 'castaway') return this.end('castaway', 'voted', m.out);
      this.afterMeet();
    }
  }
  afterMeet() {
    this.meeting = null;
    this.phase = 'play';
    if (!this.checkWin()) this.play(false);
  }
  on_vote(p, m) {
    this.vote(p, m.v | 0);
  }
  vote(p, v) {
    const q = this.meeting;
    if (this.phase !== 'meeting' || q.step !== 'vote' || !p.alive || p.vote !== null) return;
    if (v !== -1 && !this.players[v]?.alive) return;
    p.vote = v;
    q.voted.push(p.i);
    this.all({ t: 'voted', i: p.i });
    this.voteDone();
  }
  voteDone() {
    if (this.phase === 'meeting' && this.meeting.step === 'vote' && this.living().every((p) => p.vote !== null || p.off)) this.until = Math.min(this.until, this.now + 700); // prettier-ignore
  }
  count() {
    const n = new Map();
    const votes = [];
    for (const p of this.living()) {
      const v = p.vote ?? -2; // -2: did not vote
      votes.push([p.i, v]);
      if (v > -2) n.set(v, (n.get(v) || 0) + 1);
    }
    let [out, best, tie] = [-1, 0, false];
    for (const [v, c] of n) {
      if (c > best) [out, best, tie] = [v, c, false];
      else if (c === best) tie = true;
    }
    if (tie) out = -1;
    this.meeting.step = 'result';
    this.meeting.out = out;
    this.until = this.now + 5500;
    this.all({ t: 'count', votes, out, tie, left: 5500 });
    this.bots.counted(votes, out);
  }
  on_say(p, m) {
    if (this.now - p.said < 650) return;
    p.said = this.now;
    const free = this.phase === 'lobby' || this.phase === 'end';
    if (!free && p.alive && this.phase !== 'meeting') return; // the living talk by voice, or at the table
    const out = { t: 'say', i: p.i, g: !free && !p.alive ? 1 : 0 };
    if (SAYS.includes(m.q)) {
      out.q = m.q;
      if (Number.isInteger(m.p) && this.players[m.p]) out.p = m.p;
      if (Number.isInteger(m.r) && PLACES[m.r]) out.r = m.r;
    } else if (typeof m.x === 'string' && !this.open) {
      out.x = m.x.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').trim().slice(0, 120); // prettier-ignore
      if (!out.x) return;
    } else return;
    this.say(out);
  }
  say(out) {
    this.all(out, out.g ? (q) => !q.alive : null);
    if (!out.g) this.bots.heard(out);
  }

  /* ---------------- the end ---------------- */
  checkWin() {
    if (this.phase !== 'play' && this.phase !== 'meeting') return false;
    if (this.phase === 'meeting' && this.meeting.step !== 'gather' && this.meeting.step !== 'talk' && this.meeting.step !== 'vote') return false; // prettier-ignore
    const stow = this.living('stow').length;
    const crew = this.living().length - stow;
    const bar = this.barMsg();
    if (!stow) return this.end('crew', 'caught');
    if (stow >= crew) return this.end('stow', 'taken');
    if (bar.n && bar.d >= bar.n) return this.end('crew', 'tasks');
    return false;
  }
  end(win, why, who = -1) {
    this.meeting = null;
    this.clearSab();
    this.go('end', 16000, { win, why, who, roles: this.list.filter((p) => p.role !== 'watch').map((p) => [p.i, p.role, p.alive ? 1 : 0, p.kills, p.tasks.reduce((n, t) => n + t.at, 0)]) }); // prettier-ignore
    this.last = { win, why };
    return true;
  }
}
export { STATIONS, station, OUTSIDE, roomIndex };
