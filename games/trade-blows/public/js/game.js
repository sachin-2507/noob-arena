/* global THREE, REAL */
// One match as you see and play it: moves the fighters this device drives (you, and the bots when it is their runner),
// shows the others, finds out who is hit, and hangs the picture and the sound on all of it. How far a blow throws and
// who wins is decided in match.js, on this device or in the room's server.
import { FIGHTERS, SHOTS, SAFE_MS, modeOf } from './rules.js';
import { stageAt } from './stages.js';
import { STEP, BODY, body, move, strikes, away, throwBody, Flying } from './sim.js';
import { Match } from './match.js';
import { Bot } from './bot.js';
import { buildWorld } from './world.js';
import { Actor } from './actor.js';
import { Sack } from './sack.js';
import { colourOf } from './looks.js';
import { shotMesh, stampMesh, toolMesh } from './tools.js';
import { Fx, light } from './fx.js';
import { save } from './store.js';

const { min, max, abs, hypot, sin, cos, atan2, sign, round, random, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const FOV = 34;
const HALF = Math.tan((FOV * PI) / 360);
const LATE = 110; // how far behind the others are shown, in ms, so that they move evenly
const V3 = THREE.Vector3;
const STILL = { x: 0, y: 0 };
/* every move by number, for sending */
const KEYS = ['', 'j1', 'j2', 'j3', 'ls', 'ld', 'an', 'as', 'ad', 'hn', 'hs', 'hd', 'up', 'gp'];
const BIG = new Set(['hn', 'hs', 'hd', 'up', 'gp', 'j3']);

export class Game {
  /** on: { hud events }, see hud.js and main.js */
  constructor(canvas, input, sound, on) {
    this.canvas = canvas;
    this.input = input;
    this.sound = sound;
    this.on = on;
    const r = (this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: !REAL.LOW,
      powerPreference: 'high-performance',
    }));
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.04;
    r.shadowMap.enabled = save.set.gfx !== 'fast';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.debug.checkShaderErrors = false;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 1, 900);
    this.scene.add(this.cam);
    this.gov = REAL.governor({
      max: { high: 2, auto: REAL.LOW ? 1.5 : 2, fast: 1 }[save.set.gfx],
      set: () => this.size(),
    });
    this.size = this.size.bind(this);
    addEventListener('resize', this.size);
    addEventListener('orientationchange', () => setTimeout(this.size, 250));
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      on.lost?.();
    });
    this.view = { x: 0, y: 3, d: 26 };
    this.seen = { x: 0, y: 3, d: 26, tilt: 0 };
    this.P = [];
    this.world = null;
    this.key = -1;
    this.state = 'off'; // off, show (behind the menus), count, play, end
    this.acc = 0;
    this.T = 0; // the match clock in seconds
    this.t = 0; // time that never stops
    this.fx = null;
    this.a3 = new V3();
    this.z3 = new V3();
    this.pt = new V3();
    this.size();
  }
  size() {
    const w = innerWidth;
    const h = innerHeight;
    this.r.setPixelRatio(this.gov.ratio);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.asp = w / h;
    this.on.size?.();
  }

  /* ---------------- getting ready ---------------- */
  /** Builds the stage (kept if it is the same as last time). */
  async land(stage, step = async () => {}) {
    this.S = stageAt(stage);
    if (this.key === stage) return step(0.85);
    this.key = -1;
    this.world?.dispose();
    this.fx?.clear();
    this.world = await buildWorld(this.scene, this.S, this.r, { step: (k) => step(k * 0.8) });
    this.key = stage;
    if (!this.fx) this.fx = new Fx(this.scene);
    this.fx.place(this.S, this.world);
    await Promise.race([REAL.ready(), new Promise((ok) => setTimeout(ok, 7000))]);
  }
  /** Shows every kind of thing once behind the curtain, so nothing has to be prepared in the middle of a fight. */
  async warm(step) {
    if (this.warmed === this.key) return;
    const g = new THREE.Group();
    for (const k of Object.keys(SHOTS)) {
      const m = shotMesh(k);
      if (m) g.add(m);
    }
    for (const F of FIGHTERS) g.add(toolMesh(F.tool));
    g.add(stampMesh());
    g.position.set(0, 3, 0);
    this.scene.add(g);
    this.fx.blow(0, 3, 0, 30, [1, 1, 1]);
    this.fx.slam(0, 3, 1, 'fire');
    this.fx.begin(0.016);
    this.fx.draw(0.016);
    REAL.order(this.r, this.scene, this.cam);
    await REAL.linked(this.r, (k) => step?.(0.84 + 0.12 * k));
    this.cam.position.set(0, 4, 32);
    this.cam.lookAt(0, 4, 0);
    this.r.render(this.scene, this.cam);
    this.scene.remove(g);
    this.fx.clear();
    this.warmed = this.key;
  }
  /**
   * o: { mode, stage, seats: [{ seat, name, who, alt, bot, team, pid, sack }], me: seat or -1, net, startAt, back, step(0..1) }
   */
  async open(o) {
    this.leave();
    const id = (this.id = (this.id || 0) + 1);
    this.o = o;
    this.net = o.net || null;
    this.mode = modeOf(o.mode);
    await this.land(o.stage, o.step);
    if (this.id !== id) return false;
    this.fly = new Flying(this.S, {
      hit: (s, p) => this.shotHit(s, p),
      hop: (s) => this.sound.play('bounce', s.x, s.y, 0.6),
      end: (s) => this.fx.spent(s),
    });
    this.meSeat = o.me;
    this.runs = o.net ? o.runs : true;
    for (const s of o.seats) {
      this.add(s);
      await REAL.breathe();
      if (this.id !== id) return false;
    }
    this.token = null;
    await this.warm(o.step);
    if (this.id !== id) return false;
    this.left = this.mode.secs * 1000;
    this.T = 0;
    this.shake = 0;
    this.slow = 1;
    this.slowT = 0;
    this.acc = 0;
    this.sendT = 0;
    this.shotId = (random() * 1e6) | 0;
    this.hurry = false;
    this.winner = null;
    this.match = this.net
      ? null
      : new Match({ mode: o.mode, stage: o.stage, seats: o.seats }, (m) => this.heard(m));
    this.startAt = o.startAt ?? 0;
    this.wait = this.net ? 0 : (o.count ?? 3.1);
    this.state = 'count';
    this.shown = 9;
    Object.assign(this.view, { x: 0, y: 4.4, d: this.dist(24, 13) });
    Object.assign(this.seen, this.view, { d: this.view.d * 1.18 });
    if (o.back) this.back(o.back);
    return true;
  }
  add(s) {
    const i = s.seat;
    const F = FIGHTERS[s.who];
    const p = { ...s, F, b: body(s.who, this.S.spawn[i % 4], 0, this.S.spawn[i % 4] > 0 ? -1 : 1), v: body(s.who), old: { x: 0, y: 0 }, d: 0, falls: s.lives || this.mode.falls, kos: 0, fell: 0, dead: false, out: false, safe: 0, buf: [], brain: null, combo: 0, comboT: 0, comboD: 0, stamp: false, color: colourOf(i, s.team, this.mode.teams), foot: 0, js: 0, was: null }; // prettier-ignore
    p.light = light(p.color, 1.7);
    p.b.ground = true;
    p.old.x = p.b.x;
    p.act = s.sack ? new Sack() : new Actor(s.who, s.alt || 0);
    p.act.d?.near?.(true);
    this.scene.add(p.act.wrap);
    this.P[i] = p;
    p.ears = this.ears(p);
    this.brains(p);
    return p;
  }
  /** What a body does that can be heard and seen, for those moved on this device (the others: watch()). */
  ears(p) {
    return {
      shot: (kind, k, stamp) => this.letFly(p, kind, k, stamp),
      charge: (k) => {
        if (k < 1 && this.t > (p.gather || 0)) {
          p.gather = this.t + 0.085;
          this.sound.play('gather', p.b.x, p.b.y, p === this.me ? k : k * 0.5);
        }
      },
    };
  }
  brains(p) {
    // bots are driven here if this device is the one that runs them
    const was = p.mine;
    const me = this.net ? !!p.pid && p.pid === this.o.pid : p.seat === this.meSeat;
    p.mine = me || (this.runs && !p.pid);
    p.brain = p.mine && !me && !p.sack ? p.brain || new Bot(p.bot ?? 1) : null;
    if (p.mine && was === false && p.buf.length) {
      // take over from where the other device had it
      const L = p.buf[p.buf.length - 1];
      p.b = Object.assign(body(p.who, L[1], L[2], L[5] & 1 ? 1 : -1), { vx: L[3], vy: L[4], stamp: p.stamp });
      p.old = { x: L[1], y: L[2] };
    }
    p.buf.length = 0;
  }
  /** Coming in halfway: everything as it stands. */
  back(s) {
    this.token = s.token;
    s.seats.forEach(([d, falls, dead, out, x, y, kos, fell, stamp], i) => {
      const p = this.P[i];
      if (!p) return;
      const gone = !!dead || !!out;
      if (!p.mine || p.dead !== gone) Object.assign(p.b, { x, y, ground: false });
      Object.assign(p, { d, falls, kos, fell, stamp: !!stamp, dead: gone, out: !!out });
      p.b.stamp = !!stamp;
      p.old = { x: p.b.x, y: p.b.y };
      p.act.wrap.visible = !gone;
    });
    this.on.seats?.();
  }
  leave() {
    this.id = (this.id || 0) + 1;
    this.net = null;
    for (const p of this.P) p?.act.dispose();
    this.P = [];
    this.fx?.clear();
    this.fly = null;
    this.match = null;
    this.token = null;
    this.state = 'off';
  }
  get me() {
    return this.P[this.meSeat];
  }
  friendly = (a, b) => !!(this.mode.teams && this.P[a] && this.P[b] && this.P[a].team === this.P[b].team);

  /* ---------------- what the match says ---------------- */
  say(m) {
    if (this.net) this.net.send(m);
    else if (m.t === 'hit') this.match.hit(m.a, m.b, m.m, m.k, m.d, !!m.st);
    else if (m.t === 'fall') this.match.fall(m.s);
    else if (m.t === 'take') this.match.take(m.s);
  }
  heard(m) {
    if (this.state === 'off') return;
    const p = this.P[m.s];
    const me = this.me;
    switch (m.t) {
      case 'spawn': {
        if (!p) return;
        const first = !!m.first;
        Object.assign(p, {
          d: 0,
          dead: false,
          out: false,
          stamp: false,
          combo: 0,
          safe: first ? 0 : this.t + SAFE_MS / 1000,
        });
        if (first && p.act.wrap.visible) return this.on.seats?.();
        p.b = body(p.who, m.x, m.y, m.x > 0 ? -1 : 1);
        p.old = { x: m.x, y: m.y };
        p.buf.length = 0;
        p.was = null;
        p.act.wrap.visible = true;
        this.fx.arrive(m.x, m.y, p.color);
        if (p === me) this.sound.play('back');
        return this.on.seats?.();
      }
      case 'hurt':
        return p && this.hurt(p, m);
      case 'fall':
        return p && this.fell(p, m);
      case 'token': {
        if (m.by === undefined) {
          this.token = { x: m.x, y: m.y };
          this.sound.play('mark', m.x, m.y);
          return this.on.token?.();
        }
        const q = this.P[m.by];
        if (this.token) this.fx.sparkle(this.token.x, this.token.y + 0.8, undefined, 24);
        this.token = null;
        if (!q) return;
        q.stamp = q.b.stamp = true;
        q.stampT = this.t;
        this.sound.play('stamp', q.b.x, q.b.y);
        return this.on.token?.(q);
      }
      case 'seat': {
        if (!p) return;
        p.pid = m.pid;
        p.name = m.name;
        if (m.bot !== undefined) p.bot = m.bot;
        if (p.who !== m.who || (p.alt || 0) !== (m.alt || 0)) {
          // somebody else sits there now
          const vis = p.act.wrap.visible;
          p.act.dispose();
          Object.assign(p, { who: m.who, alt: m.alt || 0, F: FIGHTERS[m.who] });
          p.b.who = m.who;
          p.b.F = p.F;
          p.b.move = null;
          p.act = new Actor(m.who, p.alt);
          p.act.wrap.visible = vis;
          this.scene.add(p.act.wrap);
        }
        this.brains(p);
        return this.on.seats?.();
      }
      case 'end': {
        this.state = 'end';
        this.endT = 0;
        this.slow = 0.22;
        this.token = null;
        const T = m.table;
        const first = T[0];
        for (const q of this.P) {
          const won = this.mode.teams ? q.team === m.win : q.seat === first.seat;
          if (q.dead || q.out) continue;
          q.end = won ? 'win' : 'lose';
          if (won) this.winner ||= q;
        }
        this.sound.play('bell');
        return this.on.end?.(m);
      }
      case 's':
        for (const e of m.r) {
          const q = this.P[e[0]];
          if (!q || q.mine) continue;
          q.buf.push([m.c, ...e.slice(1)]);
          if (q.buf.length > 24) q.buf.shift();
        }
        return;
      case 'f': {
        const q = this.P[m.s];
        if (!q || q.mine || !SHOTS[m.k]) return;
        this.fly.add(m.k, m.s, m.d[0], m.d[1], m.d[2], m.d[3], this.shotId++, !!m.d[4]);
        return this.sound.play('shot', m.d[0], m.d[1]);
      }
    }
  }
  /** m: { d how hurt now, n how much more, v speed, a angle, st stun, k charge, by, m which move } */
  hurt(p, m) {
    const by = this.P[m.by];
    const me = this.me;
    const { b } = p;
    p.d = m.d;
    const k = min(1.5, m.v / 30);
    const stop = clamp(0.035 + m.v * 0.0042, 0.05, 0.2);
    // hits that come while still reeling belong together
    if (this.t < p.comboT) {
      p.combo++;
      p.comboD += m.n;
    } else {
      p.combo = 1;
      p.comboD = m.n;
    }
    p.comboT = this.t + m.st + 0.32;
    if (p.mine) throwBody(b, m.v, m.a, m.st, stop, p === me ? this.input : p.brain ? p.brain.o : null);
    const x = p.v.x;
    const y = p.v.y + 0.95;
    this.fx.blow(x, y, m.a, m.v, by ? by.light : [2, 2, 2]);
    p.act.hit(m.v);
    p.wakeT = this.t + 0.2 + m.st;
    this.sound.blow(m.m[0] === '*' && by ? by.F.tool : by ? by.F.tool : 'satchel', x, y, k);
    if (by && by.mine && m.m[0] !== '*') by.b.stop = max(by.b.stop, stop * 0.85);
    if (p === me || by === me) {
      this.shake = max(this.shake, min(0.8, m.v / 45));
      this.on.rumble?.(min(1, 0.25 + k * 0.6), 60 + 120 * k);
    }
    // a blow that will send somebody flying a long way is worth a longer look
    if (!this.net && m.v > 31 && (p === me || by === me)) this.slowT = max(this.slowT, 0.16);
    this.on.hurt?.(p, m, by);
  }
  fell(p, m) {
    const by = this.P[m.by];
    const { x, y } = p.v;
    p.dead = true;
    p.out = !!m.out;
    p.falls = m.falls;
    p.fell = m.n;
    p.stamp = false;
    if (by) by.kos = m.k;
    p.act.wrap.visible = false;
    // at the rim of the picture, so it is always seen
    const w = this.seen.d * HALF * this.asp - 0.4;
    const h = this.seen.d * HALF - 0.4;
    const u = clamp(x, this.seen.x - w, this.seen.x + w);
    const e = clamp(y, this.seen.y - h, this.seen.y + h);
    const a = y < this.S.edge.down + 1.5 ? PI / 2 : atan2(this.seen.y - e, this.seen.x - u);
    this.fx.out(u, e, a, p.color);
    this.sound.play('out');
    this.shake = 1;
    if (!this.net && (p === this.me || by === this.me)) this.slowT = max(this.slowT, 0.3);
    this.on.fell?.(p, by, m);
  }
  /** Who runs the bots has changed. */
  setRun(on) {
    if (this.runs === on) return;
    this.runs = on;
    if (this.net && this.state !== 'off' && this.state !== 'show')
      for (const p of this.P) if (p) this.brains(p);
  }

  /* ---------------- fighting ---------------- */
  isSafe(p) {
    return this.t < p.safe || p.b.safe > 0;
  }
  /** p's tool touches q (sim.strikes). */
  struck(p, q, x, y, M, m) {
    if (this.isSafe(q)) return this.on.dodged?.(p, q);
    const a = away(p.b, q.b, M);
    p.b.stop = max(p.b.stop, 0.06);
    this.say({
      t: 'hit',
      a: p.seat,
      b: q.seat,
      m: m.key,
      k: round(m.charge * 100) / 100,
      d: round(a * 1000) / 1000,
      st: m.stamp ? 1 : 0,
    });
    if (m.stamp) this.fx.sparkle(x, y, [2.6, 1.8, 0.6], 26);
  }
  shotHit(s, q) {
    const p = this.P[s.seat];
    if (!p || !p.mine || this.isSafe(q)) return;
    const a = away({ x: s.x, y: s.y, face: sign(s.vx) || 1 }, q.b, s.K, s.vx);
    this.say({
      t: 'hit',
      a: s.seat,
      b: q.seat,
      m: '*' + s.kind,
      k: round(s.k * 100) / 100,
      d: round(a * 1000) / 1000,
      st: s.stamp ? 1 : 0,
    });
  }
  letFly(p, kind, k, stamp) {
    const { b } = p;
    const K = SHOTS[kind];
    const x = b.x + b.face * 0.85;
    const y = K.floor && b.ground ? b.y + K.r * 0.6 : b.y + (kind === 'button' ? 0.7 : 1.15);
    const d = [round(x * 100) / 100, round(y * 100) / 100, b.face, round(k * 100) / 100, stamp ? 1 : 0];
    this.fly.add(kind, p.seat, ...d.slice(0, 4), this.shotId++, stamp);
    this.sound.play('shot', x, y);
    if (this.net) this.net.send({ t: 'f', s: p.seat, k: kind, d });
  }
  bodies() {
    const L = (this.bod ||= []);
    L.length = 0;
    for (const p of this.P) if (p && !p.dead && !p.out) L.push(p);
    return L;
  }

  /* ---------------- one step of the world ---------------- */
  step(dt) {
    const { S, T } = this;
    const list = this.bodies();
    const play = this.state === 'play';
    for (const p of list) {
      p.old.x = p.b.x;
      p.old.y = p.b.y;
      if (!p.mine) continue;
      const { b } = p;
      let w = STILL;
      if (play && p.brain) {
        p.brain.pause ??= 0;
        const W = (this.W ||= {});
        Object.assign(W, {
          S,
          t: T,
          bodies: this.minds(list),
          friendly: this.friendly,
          token: this.token,
          shots: this.fly.list,
        });
        w = p.brain.tick(dt, p, W);
      } else if (play && p === this.me && !p.sack) {
        const I = this.input;
        w = this.w ||= {};
        Object.assign(w, I.want, { x: I.x, y: I.y, held: I.held });
        for (const k in I.want) I.want[k] = false;
      }
      move(b, w, S, T, dt, p.ears);
      if (!play) continue;
      strikes(p, list, this.friendly, (q, x, y, M, m) => this.struck(p, q, x, y, M, m));
      const E = S.edge;
      if (abs(b.x) > E.x || b.y > E.up + (b.stun > 0 ? 0 : 6) || b.y < E.down) {
        if (this.t > (p.toldFall || 0)) {
          p.toldFall = this.t + 0.5;
          this.say({ t: 'fall', s: p.seat });
        }
        continue;
      }
      if (this.match) {
        const s = this.match.S[p.seat];
        s.x = b.x;
        s.y = b.y;
        s.dodge = this.isSafe(p) ? this.match.now + 40 : 0;
      }
      const k = this.token;
      if (k && abs(k.x - b.x) < 0.9 && abs(k.y - b.y) < 1.5 && this.t > (p.ask || 0)) {
        p.ask = this.t + 0.4;
        this.say({ t: 'take', s: p.seat });
      }
    }
    this.fly?.step(dt, T, list, this.friendly);
  }
  /** What bots see: `safe` as yes or no. */
  minds(list) {
    const L = (this.mnd ||= []);
    L.length = 0;
    for (const p of list) {
      const e = (p.mind ||= {});
      e.seat = p.seat;
      e.b = p.b;
      e.dead = p.dead;
      e.safe = this.t < p.safe;
      L.push(e);
    }
    return L;
  }

  /* ---------------- online: the others ---------------- */
  report(dt) {
    this.sendT -= dt;
    if (this.sendT > 0) return;
    this.sendT = 0.048;
    const r = [];
    const q = (v) => round(v * 100) / 100;
    for (const p of this.P) {
      if (!p || !p.mine || p.dead || p.out) continue;
      const { b } = p;
      const m = b.move;
      const f = (b.face > 0 ? 1 : 0) | (b.ground ? 2 : 0) | (b.stun > 0 ? 4 : 0) | (b.tumble ? 8 : 0) | (b.dash > 0 ? 16 : 0) | (b.wall < 0 ? 32 : 0) | (b.wall > 0 ? 64 : 0) | (this.isSafe(p) ? 128 : 0) | ((p.js & 3) << 8); // prettier-ignore
      r.push([
        p.seat,
        q(b.x),
        q(b.y),
        q(b.vx),
        q(b.vy),
        f,
        m ? KEYS.indexOf(m.key) : 0,
        m ? round(m.t * 1000) : 0,
        m ? q(m.charge) : 0,
      ]);
    }
    if (r.length) this.net.send({ t: 's', c: round(this.net.now()), r });
  }
  follow() {
    const at = this.net.now() - LATE;
    for (const p of this.P) {
      if (!p || p.mine || p.dead || p.out) continue;
      const L = p.buf;
      if (!L.length) continue;
      while (L.length > 2 && L[1][0] <= at) L.shift();
      const [A, B] = [L[0], L[1]];
      const { b } = p;
      if (B && at >= A[0]) {
        const k = clamp((at - A[0]) / max(1, B[0] - A[0]), 0, 1);
        const jump = hypot(B[1] - A[1], B[2] - A[2]) > 5;
        b.x = jump ? B[1] : lerp(A[1], B[1], k);
        b.y = jump ? B[2] : lerp(A[2], B[2], k);
      } else {
        // nothing newer: carry on as it was going, for a moment
        const e = clamp((at - A[0]) / 1000, 0, 0.12);
        b.x = A[1] + A[3] * e;
        b.y = A[2] + A[4] * e;
      }
      const N = B && at > (A[0] + B[0]) / 2 ? B : A;
      const f = N[5];
      b.vx = N[3];
      b.vy = N[4];
      b.face = f & 1 ? 1 : -1;
      b.ground = !!(f & 2);
      b.stun = f & 4 ? 0.1 : 0;
      b.tumble = !!(f & 8);
      b.dash = f & 16 ? 0.1 : 0;
      b.wall = f & 32 ? -1 : f & 64 ? 1 : 0;
      b.safe = f & 128 ? 0.1 : 0;
      const j = (f >> 8) & 3;
      if (j !== (p.jr ?? j)) {
        p.act.jumped(2);
        this.fx.hop(b.x, b.y);
        this.sound.play('hop', b.x, b.y);
      }
      p.jr = j;
      const key = KEYS[N[6]];
      const M = key && p.F.m[key];
      if (M) {
        const t = max(
          0,
          N[7] / 1000 + (N[8] > 0 && N[7] / 1000 < M.s / 60 ? 0 : clamp((at - N[0]) / 1000, -0.05, 0.1)),
        );
        if (!b.move || b.move.key !== key || t < b.move.t - 0.12)
          b.move = { key, M, t, charge: N[8], hits: [], hold: 0, went: false };
        else Object.assign(b.move, { t: max(b.move.t, t), charge: N[8] });
        b.move.went = t * 60 >= M.s - 1;
      } else b.move = null;
      p.old.x = b.x;
      p.old.y = b.y;
    }
  }

  /* ---------------- a frame ---------------- */
  tick(dt) {
    if (!this.S || !this.world) return;
    this.gov.tick(dt);
    dt = min(dt, 0.1);
    if (this.state === 'show') return this.showTick(dt);
    if (this.state === 'off') return;
    if (!this.net && this.paused) return void this.r.render(this.scene, this.cam);
    /* the clock */
    if (this.state === 'count') {
      const s = this.net ? (this.startAt - this.net.now()) / 1000 : (this.wait -= dt);
      const n = Math.ceil(s);
      if (n !== this.shown && n <= 3) {
        this.shown = n;
        this.on.count?.(max(0, n));
        this.sound.play(n > 0 ? 'count' : 'bell');
      }
      if (s <= 0) {
        this.state = 'play';
        for (const k in this.input.want) this.input.want[k] = false;
        this.match?.start();
      }
    }
    this.slowT = max(0, this.slowT - dt);
    if (this.state === 'end') {
      this.endT += dt;
      this.slow = min(1, 0.2 + max(0, this.endT - 0.35) * 0.7);
    }
    const g = dt * (this.state === 'end' ? this.slow : this.net ? 1 : this.slowT > 0 ? 0.35 : 1);
    this.t += g;
    if (this.net) this.follow();
    this.acc += g;
    let n = 0;
    while (this.acc >= STEP && n++ < 7) {
      this.acc -= STEP;
      if (this.state !== 'count') this.T += STEP;
      this.step(STEP);
    }
    if (n >= 7) this.acc = 0;
    if (this.state === 'play') {
      if (this.net) {
        // the room's clock, so that everything that moves is in the same place for everyone
        const T = (this.net.now() - this.startAt) / 1000;
        const e = T - this.T;
        this.T = abs(e) > 0.12 ? T : this.T + e * 0.05;
        this.report(dt);
      } else this.match.tick(this.T * 1000);
      if (this.mode.secs) this.left = max(0, (this.mode.secs - this.T) * 1000);
      if (this.mode.secs && this.left < 30000 && !this.hurry) {
        this.hurry = true;
        this.on.hurry?.();
      }
    }
    /* the picture */
    const mix = this.acc / STEP;
    this.fx.begin(g);
    for (const p of this.P) if (p) this.pose(p, g, mix);
    this.fx.stamp(this.token, this.t);
    if (this.fly) this.fx.shots(this.fly.list, g, this.t, this.rope);
    this.camera(dt);
    this.fx.draw(g);
    this.world.tick(g, this.T, this.seen.x, this.seen.y);
    this.r.render(this.scene, this.cam);
    this.on.frame?.(dt);
  }
  rope = (seat) => {
    const p = this.P[seat];
    if (!p || p.dead || !p.act.edge) return null;
    p.act.edge(this.a3, this.z3);
    return this.z3;
  };
  /** Shows one fighter, and everything that can be seen and heard from the way the body moves. */
  pose(p, dt, mix) {
    const { b, v, act } = p;
    if (p.dead || p.out || !act.wrap.visible) return;
    const w = (p.last ||= { ground: true, dash: 0, vy: 0, jumps: 2, key: null, t: 0 });
    Object.assign(v, b);
    if (p.mine) {
      v.x = lerp(p.old.x, b.x, mix);
      v.y = lerp(p.old.y, b.y, mix);
    }
    const m = b.move;
    const me = p === this.me;
    act.safe = this.t < p.safe;
    if (this.state === 'end' && b.ground && !m && b.stun <= 0) act.pose = p.end || null;
    else act.pose = null;
    /* jumps, landings, dashes */
    if (p.mine) {
      if (!b.ground && b.jumps < w.jumps && b.vy > 5) {
        p.js++;
        act.jumped(2);
        this.fx.hop(b.x, b.y);
        this.sound.play('hop', b.x, b.y, me ? 1 : 0.6);
      }
      w.jumps = b.jumps;
    }
    if (w.ground && !b.ground && b.vy > 8 && !(b.stun > 0)) {
      this.fx.puff(v.x, v.y, 0.8);
      this.sound.play('jump', v.x, v.y, me ? 1 : 0.6);
    } else if (!w.ground && b.ground) {
      const k = clamp(-w.vy / 18, 0.2, 1.3);
      if (k > 0.35) this.fx.puff(v.x, v.y, k * 1.3);
      this.sound.play('land', v.x, v.y, k * (me ? 1 : 0.7));
      if (this.S.id === 'quay' && k > 1) this.shake = max(this.shake, 0.1);
    }
    if (b.stun > 0 && w.vy < -9 && b.vy > 3) {
      this.fx.slam(v.x, v.y, 0.8);
      this.sound.play('bounce', v.x, v.y);
    }
    if (b.dash > 0 && !(w.dash > 0)) {
      this.fx.dash(v.x, v.y, b.vx, b.vy, p.light);
      this.sound.play('dash', v.x, v.y, me ? 1 : 0.6);
      if (b.ground) this.fx.puff(v.x, v.y, 1, -sign(b.vx) || 0);
    }
    if (this.S.id === 'quay' && v.y < -6.4 && !p.wet) {
      p.wet = true;
      this.fx.dive(v.x, -6.5);
      this.sound.play('dive', v.x, v.y);
    } else if (v.y > -5) p.wet = false;
    Object.assign(w, { ground: b.ground, dash: b.dash, vy: b.vy });
    act.tick(dt, v, m);
    /* the swing */
    if (m) {
      const f = m.t * 60;
      if (w.move !== m) {
        w.move = m;
        w.said = w.slam = false;
      }
      if (!w.said && f >= m.M.s - 3) {
        w.said = true;
        this.sound.swing(p.F.tool, v.x, v.y, BIG.has(m.key), me);
      }
      if (!w.slam && b.ground && ((m.M.anim === 'slam' && f >= m.M.s + 2) || (m.M.dive && f > m.M.s + 2))) {
        w.slam = true;
        const x = v.x + b.face * (m.M.dive ? 0.3 : m.M.at[0][0]);
        this.fx.slam(x, v.y, 0.8 + 0.5 * m.charge + (m.M.dmg > 15 ? 0.3 : 0), m.M.fx);
        this.sound.play('slam', x, v.y, m.M.dmg / 18);
      }
    } else w.move = null;
    if (act.edge) {
      const hot = act.trail > 0;
      if (hot || w.hot || p.stamp) act.edge(this.a3, this.z3);
      if (hot || w.hot) {
        const [a, z] = [this.a3, this.z3];
        const big = m && BIG.has(m.key);
        this.fx.sweep.add(p.seat, a, z, act.trail * (big ? 1 : 0.62), m?.stamp ? [2.4, 1.6, 0.5] : p.light);
        if (hot && m?.M.fx && b.stop <= 0) {
          const vx = clamp((z.x - (w.zx ?? z.x)) / max(dt, 0.004), -40, 40);
          const vy = clamp((z.y - (w.zy ?? z.y)) / max(dt, 0.004), -40, 40);
          p.em = (p.em || 0) + dt * 130;
          for (; p.em > 1; p.em--) {
            const q = random();
            this.fx.trade(m.M.fx, lerp(a.x, z.x, q), lerp(a.y, z.y, q), lerp(a.z, z.z, q) + 0.05, vx, vy);
          }
        }
        w.zx = z.x;
        w.zy = z.y;
      }
      w.hot = hot;
      if (p.stamp) {
        // the master's stamp glows on the tool until the next big swing uses it up
        this.fx.halo(this.z3.x, this.z3.y, [1.1, 0.7, 0.22], 0.62);
        if (random() < dt * 24) this.fx.glow.add({ x: this.z3.x, y: this.z3.y, z: 0.2, vy: 0.8, s0: 0.07, s1: 0.01, life: 0.5, c: [2.6, 1.7, 0.5], drag: 0.5 }); // prettier-ignore
        if (p.mine ? !b.stamp : m?.M.wait && m.went && this.t - p.stampT > 0.2) p.stamp = false;
      }
    }
    if (this.t < (p.wakeT || 0) && b.stop <= 0 && this.fx.n)
      this.fx.wake(v.x, v.y + 0.9, b.vx, b.vy, p.light);
    if (b.ground && abs(b.vx) > 1.4 && !m && act.ph !== undefined) {
      const f = Math.floor(act.ph * 2);
      if (f !== p.foot) {
        p.foot = f;
        this.sound.play('step', v.x, v.y, me ? 1 : 0.7);
        if (abs(b.vx) > 5) this.fx.puff(v.x, v.y, 0.4, -sign(b.vx) * 0.3);
      }
    }
    if (b.wall && !b.ground && b.vy < 0 && random() < dt * 20)
      this.fx.puff(v.x + b.wall * BODY.w, v.y + 0.3, 0.4);
  }

  /* ---------------- the camera ---------------- */
  /** How far back it has to stand to show this much. */
  dist(w, h) {
    return max(h / (2 * HALF), w / (2 * HALF * this.asp));
  }
  camera(dt) {
    const V = this.view;
    const s = this.seen;
    const tall = this.asp < 0.8;
    const small = !tall && innerHeight < 480;
    let [x0, x1, y0, y1, n] = [1e9, -1e9, 1e9, -1e9, 0];
    const see = (x, y, k = 0) => {
      x0 = min(x0, x - k);
      x1 = max(x1, x + k);
      y0 = min(y0, y);
      y1 = max(y1, y + 1.8);
      n++;
    };
    const E = this.S.edge;
    const me = this.me;
    for (const p of this.P) {
      if (!p || p.dead || p.out) continue;
      if (this.state === 'end' && this.endT > 0.8 && this.winner && p !== this.winner) continue;
      // whoever has already flown far out does not drag the picture along all the way
      see(clamp(p.v.x, -E.x * 0.8, E.x * 0.8), clamp(p.v.y, -5.5, 11));
    }
    const end = this.state === 'end' && this.endT > 0.8 && this.winner;
    if (!n) see(0, 2, 3);
    if (!end) {
      // always a good piece of the stage
      see(clamp((x0 + x1) / 2, -4, 4), 0.4, 2);
    }
    const w = x1 - x0 + (end ? 5 : 6);
    const h = y1 - y0 + (end ? 3 : 5);
    let d = this.dist(w, h);
    d = clamp(d, end ? (tall ? 15 : 11) : tall ? 25 : small ? 13.5 : 15.5, tall ? 46 : small ? 27 : 36);
    let x = (x0 + x1) / 2;
    let y = (y0 + y1) / 2 + (end ? 0.1 : 0.5);
    if ((tall || small) && me && !me.dead && !me.out && !end) {
      // on a phone not everybody fits: stay with you
      const half = d * HALF * this.asp - (small ? 5.5 : 1.6);
      x = clamp(x, me.v.x - half, me.v.x + half);
    }
    // thumbs lie over the lower edge
    if (this.input.kind === 'touch') y -= d * HALF * (tall ? 0.3 : 0.12);
    // the floor sits low in the picture, unless somebody hangs below it
    if (!end) y = max(y, min(0, y0) + d * HALF * (tall ? 0.1 : 0.42));
    // but never you out of the top of it
    if (small && me && !me.dead && !me.out && !end)
      y = clamp(y, me.v.y + 3.2 - d * HALF, me.v.y + d * HALF - 1);
    const k = 1 - Math.exp(-dt * (end ? 3.2 : 5.5));
    V.x = x;
    V.y = y;
    V.d = d;
    s.x += (x - s.x) * k;
    s.y += (y - s.y) * k;
    // quick to step back, slow to come close again
    s.d += (d - s.d) * (1 - Math.exp(-dt * (d > s.d ? 6 : 1.9)));
    this.shake = max(0, max(this.shake, this.fx.shake * 0.9) - dt * 2.4);
    this.aim(s, this.shake * save.set.shake);
  }
  aim(s, q = 0) {
    const c = this.cam;
    const t = this.t;
    const a = q * q * 0.55;
    const ox = a * (sin(t * 61) + sin(t * 37 + 1)) * 0.5;
    const oy = a * (sin(t * 53 + 2) + sin(t * 29)) * 0.5;
    c.position.set(s.x * 0.93 + ox, s.y + s.d * 0.075 + oy, s.d);
    c.lookAt(s.x + ox, s.y + oy, 0);
    c.rotation.z += a * 0.03 * sin(t * 47);
    this.sound.ear.x = s.x;
    this.sound.ear.y = s.y;
  }
  /** Where something in the world is on the screen, in pixels. */
  screen(x, y, o) {
    const p = this.pt.set(x, y, 0).project(this.cam);
    o.x = (p.x * 0.5 + 0.5) * innerWidth;
    o.y = (-p.y * 0.5 + 0.5) * innerHeight;
    return o;
  }

  /* ---------------- behind the menus ---------------- */
  async show(stage, who, alt) {
    this.leave();
    const id = (this.id = (this.id || 0) + 1);
    await this.land(stage, this.showStep);
    if (this.id !== id) return;
    this.mode = modeOf('bout');
    this.T = random() * 20;
    this.dress(who, alt);
    this.near = 0;
    await this.warm(this.showStep);
    if (this.id !== id) return;
    this.state = 'show';
    this.showTick(0.016, true);
  }
  dress(who, alt) {
    this.model?.dispose();
    const a = (this.model = new Actor(who, alt));
    this.mb = body(who, 0, 0, -1);
    this.mb.ground = true;
    this.mm = null;
    this.mt = 1.6;
    a.turn = 0.62;
    this.scene.add(a.wrap);
    this.P = [
      {
        act: a,
        b: this.mb,
        v: this.mb,
        old: STILL,
        dead: false,
        out: false,
        F: FIGHTERS[who],
        light: light(FIGHTERS[who].tint, 1.8),
        seat: 0,
      },
    ];
    for (let i = 0; i < 30; i++) a.tick(0.033, this.mb, null);
  }
  /** A swing to show what the tool does, now and then or when asked for. */
  strut(key) {
    const p = this.P[0];
    if (this.state !== 'show' || !p || this.mm) return;
    const L = ['j1', 'j3', 'ls', 'hs', 'an', 'hn'];
    key ||= L[(random() * L.length) | 0];
    this.mm = { key, M: p.F.m[key], t: 0, charge: 0, hits: [], went: false };
  }
  showTick(dt) {
    this.t += dt;
    this.T += dt;
    const p = this.P[0];
    const a = p.act;
    const m = this.mm;
    if ((this.mt -= dt) < 0) {
      this.mt = 4.5 + random() * 4;
      this.strut();
    }
    if (m) {
      m.t += dt;
      const f = m.t * 60;
      if (f >= m.M.s - 3 && !m.went) {
        m.went = true;
        this.sound.swing(p.F.tool, 0, 0, BIG.has(m.key), false);
      }
      if (f > m.M.s + m.M.a + m.M.r) this.mm = null;
    }
    a.pose = m ? null : 'show';
    a.tick(dt, this.mb, m);
    this.fx.begin(dt);
    if (a.trail > 0 || this.hot) {
      a.edge(this.a3, this.z3);
      this.fx.sweep.add(0, this.a3, this.z3, a.trail, p.light);
      if (m?.M.fx && a.trail > 0 && this.fx.n) this.fx.trade(m.M.fx, this.z3.x, this.z3.y, this.z3.z, 0, 0);
    }
    this.hot = a.trail > 0;
    this.near += ((this.close ? 1 : 0) - this.near) * min(1, dt * 5);
    const n = this.near;
    const tall = this.asp < 0.9;
    // the fighter stands beside the menu, or above it on an upright phone
    const d = lerp(tall ? 13 : 9.4, tall ? 11.5 : 7.4, n);
    const c = this.cam;
    const sx = tall ? 0 : d * HALF * this.asp * lerp(-0.42, 0.34, n);
    const sy = tall ? lerp(-0.4, -0.85, n) : 0.05;
    const w = sin(this.t * 0.24) * 0.16;
    c.position.set(sx * 0.86 + w, 1.55 + sy * 0.5, d);
    c.lookAt(sx, 1.1 + sy, 0);
    this.fx.draw(dt);
    this.world.tick(dt, this.T, 0, 1);
    this.r.render(this.scene, this.cam);
  }
}
