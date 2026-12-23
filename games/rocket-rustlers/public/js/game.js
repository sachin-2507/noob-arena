/* global THREE, REAL */
// One match as you see and play it: moves the rustlers this device drives (you, and the bots when it is their runner),
// shows the others, fires, hits, picks up, and hangs the picture and the sound on all of it. Who is alive and who wins
// is decided in match.js, on this device or in the room's server.
import { GUNS, GUN, HP, TNT, TANK_S, MODES, CANTEEN, TINVEST, BUNDLE, TANK, SAFE_MS } from './rules.js';
import { mapAt } from './maps.js';
import { body, move, muzzle, shoulder, Shots, blast, arcTarget, STEP } from './sim.js';
import { Match } from './match.js';
import { Bot } from './bot.js';
import { buildWorld } from './world.js';
import { Actor } from './actor.js';
import { colourOf, TEAM } from './looks.js';
import { itemMesh, goldMesh } from './arms.js';
import { Fx } from './fx.js';
import { save } from './store.js';

const { min, max, abs, hypot, sin, cos, atan2, sign, round, random, PI } = Math;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const turnTo = (a, b) => atan2(sin(b - a), cos(b - a));
const FOV = 34;
const HALF = Math.tan((FOV * PI) / 360);
const LATE = 115; // how far behind the others are shown, in ms, so that they move evenly
const V3 = THREE.Vector3;

/** Fists with something in them: what one rustler carries and what it is doing with it. */
const kit = () => ({ guns: [{ g: GUN.sixgun, mag: 6, spare: GUNS[GUN.sixgun].spare }], cur: 0, tnt: TNT.start, cool: 0, load: -1, spin: 0, swing: 0, ask: 0 }); // prettier-ignore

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
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = save.set.gfx !== 'fast';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.debug.checkShaderErrors = false;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 1, 700);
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
    this.view = { x: 40, y: 14, d: 30 };
    this.seen = { x: 40, y: 14, d: 30, tilt: 0 };
    this.P = [];
    this.world = null;
    this.key = '';
    this.state = 'off'; // off, show (behind the menus), count, play, end
    this.acc = 0;
    this.t = 0;
    this.items = [];
    this.fx = null;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new V3(0, 0, 1), 0);
    this.spot = new V3();
    this.tmp = new V3();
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
  /** How far back the camera stands to show enough on this screen. */
  dist(view = 1) {
    const wide = 15.5 / (2 * HALF * this.asp); // at least this much from left to right
    const d = this.asp > 1 ? max(25, wide) : clamp(wide, 30, 47);
    return d * (1 + (view - 1) * (this.asp > 1 ? 1 : 0.55));
  }

  /* ---------------- getting ready ---------------- */
  /** Builds the map (kept if it is the same as last time). */
  async land(map, mode, step = async () => {}) {
    const key = `${map}|${mode === 'gold' ? 1 : 0}`;
    this.M = mapAt(map);
    if (this.key === key) return step(0.9);
    this.key = '';
    this.world?.dispose();
    this.fx?.clear();
    this.world = await buildWorld(this.scene, this.M, this.r, {
      colors: TEAM,
      mode,
      step: (k) => step(k * 0.8),
    });
    this.key = key;
    if (!this.fx) this.fx = new Fx(this.scene);
    this.fx.place(this.world.L.air === 'snow' ? 'snow' : this.M.look);
    this.drawMap();
    await Promise.race([REAL.ready(), new Promise((ok) => setTimeout(ok, 7000))]);
  }
  /** Shows every kind of thing once behind the curtain, so nothing has to be prepared in the middle of a fight. */
  async warm(step) {
    if (this.warmed === this.key) return;
    const g = new THREE.Group();
    for (let i = 0; i < GUNS.length; i++) g.add(itemMesh(i));
    for (const x of [CANTEEN, TINVEST, BUNDLE, TANK]) g.add(itemMesh(x));
    g.add(goldMesh(), this.marker());
    g.position.set(this.M.w / 2, 12, 0);
    this.scene.add(g);
    this.fx.boom(this.M.w / 2, 12, 2);
    this.fx.arc(0, 0, 2, 2);
    this.fx.draw(0.016, { list: [], tnt: [] }, null);
    REAL.order(this.r, this.scene, this.cam);
    await REAL.linked(this.r, (k) => step?.(0.84 + 0.12 * k));
    this.cam.position.set(this.M.w / 2, 12, 34);
    this.r.render(this.scene, this.cam);
    this.scene.remove(g);
    this.fx.clear();
    this.warmed = this.key;
  }
  marker() {
    // a pillar of light over what matters
    if (!this.pillar) {
      this.pillar = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 9).translate(0, 4.5, 0),
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: REAL.U.time, c: { value: new THREE.Color(1.3, 0.8, 0.2) } },
          vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
          fragmentShader: 'varying vec2 q; uniform vec3 c; uniform float t; void main(){ float w = 1.0 - abs( q.x * 2.0 - 1.0 ); gl_FragColor = vec4( c * w * w * pow( 1.0 - q.y, 1.6 ) * ( 0.5 + 0.12 * sin( t * 4.0 - q.y * 14.0 ) ), 1.0 ); }',
        }),
      ); // prettier-ignore
      this.pillar.renderOrder = 4;
    }
    return this.pillar;
  }
  /** The little map in the corner, drawn once. */
  drawMap() {
    const { M } = this;
    const c = (this.mini = document.createElement('canvas'));
    const S = 3;
    c.width = M.w * S;
    c.height = (M.h + 3) * S;
    const g = c.getContext('2d');
    const d = g.createImageData(c.width, c.height);
    for (let j = 0; j < c.height; j++)
      for (let i = 0; i < c.width; i++) {
        const v = M.at(i / S, (c.height - j) / S);
        const k = (j * c.width + i) * 4;
        const edge = v < 0 && v > -0.55;
        d.data.set(v < 0 ? (edge ? [255, 226, 176, 235] : [214, 164, 104, 150]) : [18, 10, 6, 92], k);
      }
    g.putImageData(d, 0, 0);
    g.fillStyle = '#ffe2b0';
    for (const p of M.plat) g.fillRect((p.x - p.l) * S, c.height - p.y * S - 1, p.l * 2 * S, 2);
    this.miniS = S;
  }

  /**
   * o: { mode, map, seats: [{ seat, name, who, bot, team, pid }], me: seat or -1, net, startAt, back, step(0..1) }
   */
  async open(o) {
    this.leave();
    const id = (this.id = (this.id || 0) + 1);
    this.o = o;
    this.net = o.net || null;
    this.mode = MODES.find((m) => m.id === o.mode);
    await this.land(o.map, o.mode, o.step);
    if (this.id !== id) return false;
    this.shots = new Shots(this.M, {
      hit: (s, p, x, y, head, d) => this.shotHit(s, p, x, y, head, d),
      wall: (s, x, y, nx, ny) => this.fx.wall(s, x, y, nx, ny),
      boom: (s, x, y) => this.boom(s, x, y),
    });
    this.meSeat = o.me;
    this.runs = o.net ? o.runs : true;
    this.P = [];
    for (const s of o.seats) {
      this.add(s);
      if (this.P.length % 3 === 0) {
        await REAL.breathe();
        if (this.id !== id) return false;
      }
    }
    this.gold = o.mode === 'gold' ? { x: this.M.gold.x, y: this.M.gold.y, by: -1, home: true } : null;
    this.items = this.M.items.map((at) => ({ at, what: null, g: null, t: random() * 9 }));
    if (this.gold) {
      this.goldG = goldMesh();
      this.scene.add(this.goldG, this.marker());
    }
    await this.warm(o.step);
    if (this.id !== id) return false;
    this.points = [0, 0];
    this.wave = 0;
    this.lives = 3;
    this.left = this.mode.secs * 1000;
    this.clock = 0;
    this.shake = 0;
    this.slow = 1;
    this.t = 0;
    this.acc = 0;
    this.seq = (random() * 1e6) | 0;
    this.watch = -1;
    this.freeAim = 0;
    this.sendT = 0;
    this.match = null;
    this.hurry = false;
    if (!this.net) this.match = new Match({ mode: o.mode, map: o.map, seats: o.seats }, (m) => this.heard(m));
    this.startAt = o.startAt ?? 0; // (online: the room's clock)
    this.wait = this.net ? 0 : (o.count ?? 3.2);
    this.state = 'count';
    this.shown = 9;
    const at = this.M.gold;
    Object.assign(this.view, { x: at.x, y: at.y + 6, d: this.dist(1.35) });
    Object.assign(this.seen, this.view);
    if (this.match) for (const p of this.match.items) this.setItem(p.i, p.what);
    if (o.back) this.back(o.back);
    this.on.begin?.();
    return true;
  }
  add(s) {
    const team = this.mode.teams ? s.team : -1;
    const p = { ...s, b: body(), old: { x: 0, y: 0 }, v: body(), hp: HP, vest: 0, dead: true, out: true, kills: 0, deaths: 0, pts: 0, buf: [], brain: null, act: null, k: kit(), safe: 0, flags: 0, hurtT: 0, foot: 0, color: colourOf(s.who, team) }; // prettier-ignore
    p.act = new Actor(s.who, team);
    p.act.setGun(GUN.sixgun);
    p.act.d.near(!REAL.LOW || s.seat === this.meSeat);
    p.act.wrap.visible = false;
    this.scene.add(p.act.wrap);
    this.P[s.seat] = p;
    this.brains(p);
    return p;
  }
  brains(p) {
    // bots are driven here if this device is the one that runs them
    const was = p.mine;
    const me = this.net ? !!p.pid && p.pid === this.o.pid : p.seat === this.meSeat;
    p.mine = me || (this.runs && !p.pid);
    if (p.mine && !me) p.brain ||= new Bot(p.bot ?? 1);
    else p.brain = null;
    if (p.mine && was === false && p.buf.length) {
      // take over from where the other device had it
      const L = p.buf[p.buf.length - 1];
      Object.assign(p.b, { x: L[1], y: L[2], vx: L[3], vy: L[4], a: L[5] });
      Object.assign(p.old, { x: L[1], y: L[2] });
      if (p.brain) p.brain.a = L[5];
    }
    p.buf.length = 0;
  }
  /** Coming in halfway: everything as it stands. */
  back(s) {
    this.points = s.points;
    this.wave = s.wave;
    this.lives = s.lives;
    s.items.forEach((w, i) => this.setItem(i, w));
    if (this.gold && s.gold) Object.assign(this.gold, s.gold);
    s.seats.forEach(([hp, vest, dead, x, y, kills, deaths, pts, out], i) => {
      const p = this.P[i];
      if (!p) return;
      Object.assign(p, { hp, vest, kills, deaths, pts, dead: !!dead || !!out, out: !!dead || !!out });
      if (!p.mine || p.dead || !p.act.wrap.visible) {
        Object.assign(p.b, { x, y });
        Object.assign(p.old, { x, y });
      }
      if (!p.dead && !p.act.wrap.visible) p.act.alive();
      p.act.wrap.visible = !p.dead;
    });
  }
  leave() {
    this.id = (this.id || 0) + 1;
    this.net = null;
    for (const p of this.P) p?.act.dispose();
    this.P = [];
    for (const i of this.items) if (i.g) this.scene.remove(i.g);
    this.items = [];
    if (this.goldG) this.scene.remove(this.goldG);
    if (this.pillar) this.scene.remove(this.pillar);
    this.goldG = null;
    this.gold = null;
    this.fx?.clear();
    this.shots = null;
    this.match = null;
    this.state = 'off';
    this.sound.jet(0, 0);
  }
  get me() {
    return this.P[this.meSeat];
  }
  friendly = (a, b) => this.mode.teams && this.P[a] && this.P[b] && this.P[a].team === this.P[b].team;

  /* ---------------- what the match says ---------------- */
  say(m) {
    if (this.net) this.net.send(m);
    else if (m.t === 'hit') this.match.hit(m.a, m.b, m.d[0], m.d[1], !!m.h, m.d[2], m.d[3]);
    else if (m.t === 'take') this.match.take(m.s, m.i);
    else if (m.t === 'gold') this.match.doGold(m.s, m.w);
  }
  heard(m) {
    if (this.state === 'off') return;
    const p = this.P[m.s];
    const me = this.me;
    switch (m.t) {
      case 'spawn': {
        if (!p) return;
        Object.assign(p, {
          hp: m.hp,
          top: m.hp,
          vest: 0,
          dead: false,
          out: false,
          safe: this.t + SAFE_MS / 1000,
          hurtT: 0,
        });
        p.b = body(m.x, m.y);
        p.b.face = m.x < this.M.w / 2 ? 1 : -1;
        p.b.a = p.b.face > 0 ? 0 : PI;
        p.old = { x: m.x, y: m.y };
        p.buf = [];
        p.k = kit();
        p.act.alive();
        p.act.setGun(GUN.sixgun);
        p.act.wrap.visible = true;
        if (p.brain) p.brain.a = p.b.a;
        this.fx.step(m.x, m.y, 4);
        if (p === me) {
          this.watch = -1;
          this.on.alive?.();
        }
        return;
      }
      case 'hp': {
        if (!p) return;
        const lost = p.hp - m.hp;
        p.hp = m.hp;
        p.vest = m.v;
        if (!(m.d > 0)) return;
        p.hurtT = this.t;
        p.act.hit();
        if (p.mine && (m.kx || m.ky)) {
          p.b.vx = clamp(p.b.vx + m.kx, -22, 22);
          p.b.vy = clamp(p.b.vy + m.ky, -22, 18);
          if (m.ky > 2) p.b.ground = false;
        }
        if (p === me) {
          const by = this.P[m.by];
          const a = by && by !== p ? atan2(by.b.y - p.b.y, by.b.x - p.b.x) : null;
          this.shake = max(this.shake, min(0.7, m.d / 70));
          this.sound.play('ouch');
          this.on.hurt?.(m.d, a, lost);
        } else if (m.by === this.meSeat) {
          this.sound.play(m.h ? 'head' : 'hit');
          this.on.landed?.(m.d, m.h, p);
        }
        return;
      }
      case 'die': {
        if (!p) return;
        p.dead = true;
        p.deaths++;
        p.hp = 0;
        const by = this.P[m.by];
        if (by) {
          by.kills = m.k;
          by.pts = m.p;
        } else p.kills = m.k;
        this.points = m.points;
        const b = p.b;
        const from = by ? sign(p.b.x - by.b.x) || 1 : -b.face;
        if (p.mine) {
          b.vx = b.vx * 0.5 + from * 4;
          b.vy = max(b.vy, 3.5);
        }
        p.act.die(from * 8, 3);
        this.fx.blood(b.x, b.y + 1.1, from > 0 ? 0.5 : PI - 0.5, true, 0x7a4a28);
        this.sound.play('dead', b.x, b.y);
        p.downT = this.t;
        this.on.down?.(p, by, m);
        if (p === me) {
          this.watch = m.by;
          this.slowT = 0.25;
        }
        return;
      }
      case 'item': {
        this.setItem(m.i, m.what);
        const t = this.P[m.by];
        if (!t || m.got === undefined) return;
        t.hp = m.hp;
        t.vest = m.v;
        const at = this.M.items[m.i];
        this.sound.play('take', at.x, at.y, t === me ? 1 : 0.5);
        this.fx.sparkle(at.x, at.y + 0.6);
        if (t.mine) this.give(t, m.got);
        else if (m.got === TANK) t.b.tank = TANK_S;
        if (t === me) this.on.got?.(m.got);
        return;
      }
      case 'gold': {
        if (!this.gold) return;
        const was = this.gold.by;
        Object.assign(this.gold, { by: m.by, x: m.x, y: m.y, home: !!m.home });
        if (m.bank !== undefined) {
          this.points = m.points;
          const b = this.P[m.bank];
          b.pts = m.p;
          this.fx.sparkle(b.b.x, b.b.y + 1);
          this.fx.sparkle(b.b.x, b.b.y + 1.6);
        }
        this.sound.play(m.bank !== undefined ? 'bell' : 'gold');
        this.on.gold?.(m, was);
        return;
      }
      case 'wave':
        this.wave = m.n;
        this.sound.play('bell');
        return this.on.wave?.(m.n, m.count);
      case 'clear':
        this.lives = m.lives;
        return this.on.clear?.(m.n, m.lives);
      case 'lives':
        this.lives = m.n;
        return this.on.lives?.(m.n);
      case 'seat': {
        if (!p) return;
        p.pid = m.pid;
        p.name = m.name;
        if (m.bot !== undefined) p.bot = m.bot;
        if (p.who !== m.who) {
          // somebody else sits there now
          const vis = p.act.wrap.visible;
          p.act.dispose();
          p.who = m.who;
          p.act = new Actor(m.who, this.mode.teams ? p.team : -1);
          p.act.setGun(p.k.guns[p.k.cur].g);
          p.act.wrap.visible = vis;
          this.scene.add(p.act.wrap);
          p.color = colourOf(m.who, this.mode.teams ? p.team : -1);
        }
        this.brains(p);
        return this.on.seats?.();
      }
      case 'end': {
        this.state = 'end';
        this.endT = 0;
        this.slow = 0.25;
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
        if (!q || q.mine) return;
        return this.shown_(q, m.k, m.d);
      }
    }
  }
  /** Who runs the bots has changed. */
  setRun(on) {
    if (this.runs === on) return;
    this.runs = on;
    if (this.net && this.state !== 'off' && this.state !== 'show')
      for (const p of this.P) if (p) this.brains(p);
  }
  setItem(i, what) {
    const it = this.items[i];
    if (!it || it.what === what) return;
    if (it.g) this.scene.remove(it.g);
    it.what = what;
    it.g = null;
    if (what === null) return;
    it.g = itemMesh(what);
    it.born = this.t;
    this.scene.add(it.g);
    it.g.position.set(it.at.x, it.at.y + 0.7, 0);
  }
  give(p, what) {
    const k = p.k;
    if (what === BUNDLE) k.tnt = min(TNT.max, k.tnt + 2);
    else if (what === TANK) {
      p.b.tank = TANK_S;
      p.b.fuel = 100;
      p.b.dry = false;
    } else if (what < 100) {
      const G = GUNS[what];
      const has = k.guns.find((x) => x.g === what);
      if (has) {
        has.spare = min(G.spare * 2, has.spare + G.spare);
        return;
      }
      const n = { g: what, mag: G.mag, spare: G.spare };
      if (k.guns.length < 2) {
        k.guns.push(n);
        this.hold(p, 1);
      } else {
        k.guns[k.cur] = n;
        this.hold(p, k.cur, true);
      }
    }
  }
  hold(p, i, force) {
    const k = p.k;
    if (!k.guns[i] || (i === k.cur && !force)) return;
    k.cur = i;
    k.load = -1;
    k.spin = 0;
    k.cool = max(k.cool, 0.24);
    p.act.setGun(k.guns[i].g);
    if (p === this.me) this.sound.play('reload');
  }

  /* ---------------- fighting ---------------- */
  shotHit(s, p, x, y, head, d) {
    const a = atan2(s.vy, s.vx);
    this.fx.blood(x, y, a, d > 30, 0x7a4a28);
    const by = this.P[s.seat];
    if (!by || !by.mine) return;
    const G = s.G;
    const far = hypot(x - s.x0, y - s.y0);
    if (G.pellets) d *= clamp(1.25 - far / 16, 0.4, 1);
    if (head) d *= 1.6;
    const k = (G.shove || clamp(d * 0.05, 0.3, 2.4)) * 1;
    this.say({ t: 'hit', a: s.seat, b: p.seat, d: [round(d * 10) / 10, s.g, round(cos(a) * k * 10) / 10, round((sin(a) * k + (G.shove ? 2.5 : 0)) * 10) / 10], h: head ? 1 : 0 }); // prettier-ignore
  }
  boom(s, x, y) {
    const G = s.G || TNT;
    this.fx.boom(x, y, G.blast);
    this.sound.play('boom', x, y);
    const me = this.me;
    if (me && !me.dead) {
      const d = hypot(me.v.x - x, me.v.y - y);
      this.shake = max(this.shake, clamp(1.25 - d / 17, 0, 1));
      if (d < 14) this.on.rumble?.(1 - d / 14, 260);
    }
    const by = this.P[s.seat];
    if (!by || !by.mine) return;
    for (const p of this.P) {
      if (!p || p.dead || p.out) continue;
      if (p !== by && this.friendly(s.seat, p.seat)) continue;
      const k = blast(this.M, x, y, G.blast, p.b);
      if (k <= 0) continue;
      const a = atan2(p.b.y + 1.1 - y, p.b.x - x);
      const own = p === by ? 0.55 : 1;
      this.say({ t: 'hit', a: s.seat, b: p.seat, d: [round(G.dmg * k * own * 10) / 10, s.G ? s.g : 98, round(cos(a) * 13 * k * 10) / 10, round((sin(a) * 9 * k + 4) * 10) / 10], h: 0 }); // prettier-ignore
    }
  }
  bodies() {
    const L = (this.bod ||= []);
    L.length = 0;
    for (const p of this.P) if (p && !p.dead && !p.out) L.push(p);
    return L;
  }
  /** Somebody on another device fired, threw or swung. */
  shown_(q, k, d) {
    if (k === 98) {
      this.shots.toss(q.seat, d[0], d[1], d[2], d[3], d[4]);
      return this.sound.play('fuse', d[0], d[1]);
    }
    if (k === 99) {
      q.act.melee();
      return this.sound.shot('shovel', d[0], d[1]);
    }
    if (!GUNS[k]) return;
    q.act.setGun(k);
    q.k.guns[q.k.cur] = { g: k, mag: 1, spare: 1 };
    let shots = null;
    if (k === GUN.coil) {
      const t = this.P[d[3]];
      if (t) this.fx.arc(d[0], d[1], t.v.x, t.v.y + 0.9);
      else this.fx.arc(d[0], d[1], d[0] + cos(d[2]) * 5, d[1] + sin(d[2]) * 5);
    } else shots = this.shots.fire(q.seat, k, d[0], d[1], d[2], d[3]);
    this.flash(q, k, d[0], d[1], d[2], shots);
    this.sound.shot(GUNS[k].id, d[0], d[1]);
    q.act.fired(GUNS[k].kick);
  }
  /** The flash sits on the end of the barrel that is seen; the shot itself starts where the rules say (x, y). */
  flash(p, k, x, y, a, shots) {
    const m = p.act.muzzle(this.tmp);
    if (hypot(m.x - x, m.y - y) < 0.9 && this.M.at(m.x, m.y) > 0) {
      // what is seen of the shot leaves the barrel and is soon on its real path
      if (shots) for (const s of shots) [s.ox, s.oy] = [m.x - x, m.y - y];
      [x, y] = [m.x, m.y];
    }
    this.fx.muzzle(k, x, y, a);
  }
  tell(p, k, d) {
    if (this.net) this.net.send({ t: 'f', s: p.seat, k, d: d.map((v) => round(v * 1000) / 1000) });
  }
  /** One step of what a pair of hands does with its guns. i: { fire, reload, swap, toss, melee } */
  hands(p, i, dt) {
    const { b, k } = p;
    const mine = p === this.me;
    k.cool -= dt;
    k.swing -= dt;
    if (i.swap >= 0) this.hold(p, i.swap);
    let gun = k.guns[k.cur];
    let G = GUNS[gun.g];
    if (k.load >= 0) {
      k.load += dt / G.reload;
      if (k.load >= 1) {
        k.load = -1;
        const n = min(G.mag - gun.mag, gun.g === GUN.sixgun ? 99 : gun.spare);
        gun.mag += n;
        if (gun.g !== GUN.sixgun) gun.spare -= n;
        if (mine) this.sound.clack();
      }
    } else if ((i.reload || gun.mag <= 0) && gun.mag < G.mag && k.cool <= 0) {
      if (gun.spare > 0 || gun.g === GUN.sixgun) {
        k.load = 0;
        if (mine) this.sound.play('reload');
      } else if (gun.mag <= 0) {
        // nothing left in it: throw it away
        if (k.guns.length > 1) {
          k.guns.splice(k.cur, 1);
          this.hold(p, 0, true);
        } else {
          k.guns[0] = { g: GUN.sixgun, mag: 6, spare: 48 };
          this.hold(p, 0, true);
        }
        gun = k.guns[k.cur];
        G = GUNS[gun.g];
      }
    }
    const spin = i.fire && G.spin && k.load < 0 ? 1 : 0;
    k.spin = clamp(k.spin + (spin ? dt / (G.spin || 1) : -dt * 1.6), 0, 1);
    if (i.melee && k.swing <= 0) return this.swing(p);
    if (i.toss && k.tnt > 0 && k.swing <= 0) return this.toss(p, i.toss);
    if (!i.fire || k.cool > 0 || k.load >= 0 || gun.mag <= 0 || k.swing > 0.1) return;
    if (G.spin && k.spin < 0.98) return;
    // the muzzle has to be out of the rock
    const y = shoulder(b);
    const at = muzzle(b, this.mz || (this.mz = {}));
    if (this.M.at(at.x, at.y) < 0.02) {
      const q = max(0.05, this.M.ray(b.x, y, at.x, at.y) - 0.06);
      at.x = b.x + cos(b.a) * q;
      at.y = y + sin(b.a) * q;
    }
    k.cool = max(k.cool, -dt) + 1 / G.rate;
    gun.mag--;
    p.safe = min(p.safe, this.t + 0.1);
    p.act.fired(G.kick);
    this.sound.shot(G.id, b.x, b.y, mine);
    if (G.kind === 'arc') {
      this.flash(p, gun.g, at.x, at.y, b.a);
      const t = arcTarget(this.M, p.seat, b, G, this.bodies(), this.friendly);
      const reach = t ? 0 : this.M.ray(at.x, at.y, at.x + cos(b.a) * 6, at.y + sin(b.a) * 6);
      this.fx.arc(at.x, at.y, t ? t.b.x : at.x + cos(b.a) * reach, t ? t.b.y + 0.9 : at.y + sin(b.a) * reach);
      this.tell(p, gun.g, [at.x, at.y, b.a, t ? t.seat : -1, 0]);
      if (t) this.say({ t: 'hit', a: p.seat, b: t.seat, d: [G.dmg, gun.g, 0, 0], h: 0 });
    } else {
      const seed = (this.seq = (this.seq + 1) % 9999999) * 1;
      this.flash(p, gun.g, at.x, at.y, b.a, this.shots.fire(p.seat, gun.g, at.x, at.y, b.a, seed));
      this.tell(p, gun.g, [at.x, at.y, b.a, seed, 0]);
    }
    const kick = G.kick * (b.ground ? 0.25 : 0.8);
    b.vx -= cos(b.a) * kick;
    b.vy -= sin(b.a) * kick * 0.6;
    if (mine) {
      this.shake = max(this.shake, min(0.34, G.kick * 0.075));
      this.on.shot?.(G);
      this.on.rumble?.(G.kick * 0.22, 60);
    }
  }
  swing(p) {
    const { b, k } = p;
    k.swing = 0.46;
    k.load = -1;
    p.act.melee();
    this.sound.shot('shovel', b.x, b.y, p === this.me);
    this.tell(p, 99, [b.x, b.y, b.a, 0, 0]);
    k.hitAt = 0.3;
  }
  chop(p) {
    // the blow itself lands a moment after the swing begins
    const { b, k } = p;
    k.hitAt = 0;
    const y = shoulder(b);
    const G = GUNS[0];
    for (const q of this.bodies()) {
      if (q === p || this.friendly(p.seat, q.seat)) continue;
      const dx = q.b.x - b.x;
      const dy = q.b.y + 0.9 - y;
      if (hypot(dx, dy) > G.reach + 0.35 || (sign(dx) !== b.face && abs(dx) > 0.5)) continue;
      if (!this.M.clear(b.x, y, q.b.x, q.b.y + 0.9)) continue;
      this.fx.blood(q.b.x, q.b.y + 1, b.face > 0 ? 0.4 : PI - 0.4, true);
      this.say({ t: 'hit', a: p.seat, b: q.seat, d: [G.dmg, 0, b.face * 7, 4], h: 0 });
    }
  }
  toss(p, how) {
    const { b, k } = p;
    k.tnt--;
    k.swing = 0.36;
    k.load = -1;
    const a = how === true ? b.a : how.a;
    const v = how === true ? 14.5 : how.v;
    const y = shoulder(b) + 0.1;
    const q = min(0.6, max(0, this.M.ray(b.x, y, b.x + cos(a) * 0.7, y + sin(a) * 0.7) - 0.15));
    const d = [b.x + cos(a) * q, y + sin(a) * q, cos(a) * v + b.vx * 0.4, sin(a) * v + 2.4 + max(0, b.vy) * 0.3, (this.seq = (this.seq + 1) % 9999999)]; // prettier-ignore
    if (how !== true) d[3] -= 2.4;
    this.shots.toss(p.seat, ...d);
    this.tell(p, 98, d);
    this.sound.play('fuse', b.x, b.y);
    p.act.melee();
  }

  /* ---------------- one step of the world ---------------- */
  /** What the player wants, from whatever they hold. */
  wish(p, dt) {
    const I = this.input;
    const b = p.b;
    const w = (this.w ||= {});
    w.x = I.x;
    w.y = I.y;
    w.jet = I.jet;
    w.fire = I.fire;
    let a = b.a;
    if (I.aim === null) {
      // the mouse: a straight line from the shoulder to where it points
      this.ray.setFromCamera(I.mouse, this.cam);
      if (this.ray.ray.intersectPlane(this.plane, this.spot))
        a = atan2(this.spot.y - shoulder(b), this.spot.x - b.x);
      this.aimFar = hypot(this.spot.x - b.x, this.spot.y - shoulder(b));
    } else {
      this.aimFar = 8;
      const foe = this.nearest(p, I.aim === 'free' ? null : I.aim);
      if (I.aim === 'free') {
        const go = abs(I.x) > 0.3 ? (I.x > 0 ? 0 : PI) : b.face > 0 ? 0 : PI;
        const t = foe ? foe.a : go;
        a = b.a + turnTo(b.a, t) * min(1, dt * (foe ? 9 : 12));
      } else {
        a = I.aim;
        // a little help for thumbs: the last few degrees
        if (foe) a += turnTo(a, foe.a) * foe.pull;
        a = b.a + turnTo(b.a, a) * min(1, dt * 26);
      }
    }
    w.a = a;
    return w;
  }
  nearest(p, aim) {
    if (!save.set.assist && aim !== null) return null;
    const b = p.b;
    const y = shoulder(b);
    const G = GUNS[p.k.guns[p.k.cur].g];
    let best = null;
    let bk = 1e9;
    for (const q of this.bodies()) {
      if (q === p || this.friendly(p.seat, q.seat)) continue;
      const dx = q.v.x - b.x;
      const dy = q.v.y + 0.95 - y;
      const d = hypot(dx, dy);
      if (d > (G.id === 'longtom' ? 34 : 21)) continue;
      const t = G.speed ? d / G.speed : 0;
      const a = atan2(dy + q.b.vy * t * 0.7, dx + q.b.vx * t);
      const off = aim === null ? 0 : abs(turnTo(aim, a));
      const cone = 0.13 + 0.75 / max(1.5, d);
      if (aim !== null && off > cone) continue;
      const k = d * (0.4 + off * 4);
      if (k < bk && this.M.clear(b.x, y, q.v.x, q.v.y + 0.95)) {
        bk = k;
        best = { a, d, pull: 0.78 * (1 - (off / cone) ** 2) };
      }
    }
    return best;
  }
  step(dt) {
    const { M } = this;
    const list = this.bodies();
    const play = this.state === 'play';
    for (const p of this.P) {
      if (!p || p.out) continue;
      p.old.x = p.b.x;
      p.old.y = p.b.y;
      if (!p.mine) continue;
      const { b, k } = p;
      if (p.dead) {
        this.w0 ||= { x: 0, y: 0, jet: false };
        move(b, this.w0, M, dt);
        continue;
      }
      let w;
      if (p.brain) {
        if (!play) continue;
        const me = (p.me ||= { seat: p.seat });
        Object.assign(me, { b, hp: p.hp, vest: p.vest, guns: k.guns, cur: k.cur, tnt: k.tnt, dead: p.dead });
        this.what ||= [];
        for (let i = 0; i < this.items.length; i++) this.what[i] = this.items[i].what;
        w = p.brain.tick(dt, me, { M, bodies: list, friendly: this.friendly, items: this.what, mode: this.mode.id, gold: this.gold, home: this.gold && M.home[p.team], team: p.team, tnt: this.shots.tnt }); // prettier-ignore
      } else {
        w = this.wish(p, dt);
        w.reload = this.want?.reload;
        w.melee = this.want?.melee;
        w.toss = this.want?.toss ? true : null;
        w.swap = this.want?.swap ?? -1;
        this.want = null;
        if (!play) w.fire = false;
      }
      const G = GUNS[k.guns[k.cur].g];
      const heavy = !!G.heavy || (this.gold && this.gold.by === p.seat);
      move(b, w, M, dt, heavy);
      if (play) {
        this.hands(p, w, dt);
        if (k.hitAt > 0 && (k.hitAt -= dt) <= 0) this.chop(p);
        if (this.match) Object.assign(this.match.S[p.seat], { x: b.x, y: b.y });
        this.reach(p);
      }
    }
    if (this.shots) {
      this.shots.step(dt, list, this.friendly);
      for (const t of this.shots.tnt)
        if (t.bump > 2) {
          this.sound.play('bounce', t.x, t.y, min(1, t.bump / 10));
          t.bump = 0;
        }
    }
  }
  /** Things lying near enough to pick up. */
  reach(p) {
    const { b, k } = p;
    if (p === this.me) this.offer = -1;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.what === null || abs(it.at.x - b.x) > 1.15 || abs(it.at.y - b.y) > 1.5) continue;
      const w = it.what;
      let want = false;
      if (w === CANTEEN) want = p.hp < (p.top || HP);
      else if (w === TINVEST) want = p.vest < 45;
      else if (w === BUNDLE) want = k.tnt < TNT.max;
      else if (w === TANK) want = b.tank < 2;
      else {
        const has = k.guns.find((x) => x.g === w);
        if (has) want = has.spare < GUNS[w].spare * 1.6;
        else if (k.guns.length < 2) want = true;
        else if (p.brain) want = this.better(k, w);
        else {
          this.offer = i;
          want = this.grab;
        }
      }
      if (want && this.t > k.ask) {
        k.ask = this.t + 0.35;
        this.say({ t: 'take', s: p.seat, i });
      }
    }
    if (p === this.me) this.grab = false;
    const g = this.gold;
    if (!g || this.t < (k.askG || 0)) return;
    if (g.by < 0 && hypot(g.x - b.x, g.y - b.y) < 1.5) {
      k.askG = this.t + 0.3;
      this.say({ t: 'gold', s: p.seat, w: 'grab' });
    } else if (g.by === p.seat) {
      const h = this.M.home[p.team];
      if (hypot(h.x - b.x, h.y - b.y) < 2.2) {
        k.askG = this.t + 0.3;
        this.say({ t: 'gold', s: p.seat, w: 'bank' });
      }
    }
  }
  better(k, w) {
    const worth = {
      sixgun: 1,
      pepper: 2,
      lever: 4,
      coach: 4,
      crank: 6,
      longtom: 4,
      whistler: 6,
      boiler: 4,
      coil: 5,
      harpoon: 4,
    };
    const c = k.guns[k.cur];
    return worth[GUNS[w].id] > worth[GUNS[c.g].id] + (c.mag + c.spare < 5 ? -9 : 1);
  }
  /** A press of a button (input.js). */
  press(what) {
    const p = this.me;
    if (!p || p.dead || this.state !== 'play') return;
    const w = (this.want ||= {});
    if (what === 'reload') w.reload = true;
    else if (what === 'toss') {
      if (p.k.tnt > 0) w.toss = true;
      else this.sound.play('dry');
    } else if (what === 'melee') w.melee = true;
    else if (what === 'take') this.grab = true;
    else if (what === 'swap' && p.k.guns.length > 1) w.swap = 1 - p.k.cur;
    else if (what === 'gun0' || what === 'gun1') w.swap = +what[3];
  }

  /* ---------------- a frame ---------------- */
  tick(dt) {
    const { M } = this;
    if (!M || !this.world) return;
    this.gov.tick(dt);
    dt = min(dt, 0.1);
    if (this.state === 'show') return this.showTick(dt);
    if (this.state === 'off') return;
    if (!this.net && this.paused) {
      this.r.render(this.scene, this.cam);
      return;
    }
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
        if (this.match) this.match.start();
      }
    } else if (this.state === 'play') {
      this.clock = this.net ? this.net.now() - this.startAt : this.clock + dt * 1000;
      if (this.mode.secs) this.left = max(0, this.mode.secs * 1000 - this.clock);
      if (this.match) this.match.tick(this.clock);
      if (this.mode.secs && this.left < 30500 && !this.hurry) {
        this.hurry = true;
        this.on.hurry?.();
      }
    } else if (this.state === 'end') {
      this.endT += dt;
      this.slow = min(1, 0.22 + this.endT * 0.25);
    }
    this.slowT = max(0, (this.slowT || 0) - dt);
    const k = this.net ? 1 : this.state === 'end' ? this.slow : this.slowT > 0 ? 0.45 : 1;
    const g = dt * k;
    this.t += g;
    /* the others, as they were a moment ago */
    if (this.net) this.follow();
    this.acc += g;
    let n = 0;
    while (this.acc >= STEP && n++ < 7) {
      this.acc -= STEP;
      this.step(STEP);
    }
    if (n >= 7) this.acc = 0;
    const mix = this.acc / STEP;
    if (this.net && this.state === 'play') this.report(dt);
    /* the picture */
    let jets = 0;
    for (const p of this.P) if (p) jets += this.pose(p, g, mix);
    const me = this.me;
    this.sound.jet(me && !me.dead && me.b.jet ? 1 : 0, min(1, jets * 0.4));
    this.things(g);
    this.camera(dt);
    this.fx.draw(g, this.shots, M);
    this.world.tick(g, this.seen.x, this.seen.y);
    this.r.render(this.scene, this.cam);
    this.on.frame?.(dt);
  }
  pose(p, dt, mix) {
    const { b, v } = p;
    const a = p.act;
    if (p.out && !p.dead) return 0;
    if (!a.wrap.visible) return 0;
    Object.assign(v, b);
    if (p.mine) {
      v.x = lerp(p.old.x, b.x, mix);
      v.y = lerp(p.old.y, b.y, mix);
    }
    const near =
      abs(v.x - this.seen.x) < this.seen.d * HALF * this.asp + 3 &&
      abs(v.y - this.seen.y) < this.seen.d * HALF + 3;
    const k = p.k;
    a.safe = !p.dead && this.t < p.safe;
    // who lies there fades from the scene when it is their time to come back
    if (p.dead && this.t - p.downT > 2.5) {
      a.wrap.visible = false;
      if (p.team === 1 && this.mode.id === 'holdout') p.out = true;
      this.fx.step(v.x, v.y, 3);
      return 0;
    }
    a.d.P.mesh.visible = near;
    a.hold.visible = near;
    if (!near && p !== this.me) return 0;
    a.tick(dt, v, { reload: p.mine ? k.load : p.flags & 16 ? (this.t * 0.9) % 1 : -1 });
    if (a.gun?.userData.spin)
      a.gun.userData.spin.rotation.x += dt * 26 * (p.mine ? k.spin : p.flags & 64 ? 1 : 0);
    let jet = 0;
    if (!p.dead && b.jet) {
      jet = max(0, 1 - hypot(v.x - this.seen.x, v.y - this.seen.y) / 26);
      for (let i = 0; i < 2; i++) {
        a.nozzle(i, this.tmp);
        this.fx.jet(dt, this.tmp.x, this.tmp.y, b.vx, b.vy, b.tank > 0);
      }
    }
    // boots
    if (!p.dead && b.ground && abs(b.vx) > 1.4) {
      const f = Math.floor(a.ph * 2);
      if (f !== p.foot) {
        p.foot = f;
        this.sound.play('step', v.x, v.y, p === this.me ? 1 : 0.7);
        if (abs(b.vx) > 4) this.fx.step(v.x, v.y, 0.6);
      }
    }
    if (a.land > 0.35 && !p.landed) {
      p.landed = true;
      this.fx.step(v.x, v.y, 3);
      this.sound.play('land', v.x, v.y, a.land);
    } else if (a.land < 0.1) p.landed = false;
    return p === this.me ? 0 : jet;
  }
  things(dt) {
    const t = this.t;
    for (const it of this.items) {
      if (!it.g) continue;
      it.t += dt;
      const pop = min(1, (t - it.born) * 4);
      it.g.scale.setScalar((1.35 - 0.35 * pop) * pop * (it.what < 100 ? 1.1 : 1.8) || 0.001);
      this.fx.halo(it.at.x, it.g.position.y, it.what === CANTEEN ? [0.5, 0.13, 0.07] : [0.42, 0.25, 0.07]);
      it.g.position.y = it.at.y + 0.72 + sin(it.t * 2.2) * 0.09;
      it.g.rotation.y = sin(it.t * 1.1) * 0.75;
      it.g.rotation.z = it.what < 100 ? 0.16 : 0;
      if (random() < dt * 1.6) this.fx.glow.add({ x: it.at.x + (random() - 0.5) * 0.9, y: it.at.y + 0.2 + random() * 0.5, z: 0.3, vy: 0.7, s0: 0.035, s1: 0.01, life: 0.9, c: [1.3, 0.8, 0.28], drag: 0.3 }); // prettier-ignore
    }
    const g = this.gold;
    if (!g) return;
    const c = this.P[g.by];
    const x = c ? c.v.x - c.v.face * 0.36 : g.x;
    const y = c ? c.v.y + 1.35 : g.y;
    this.goldG.position.set(x, y, c ? -0.35 : 0);
    this.goldG.scale.setScalar(c ? 0.62 : 1);
    this.goldG.rotation.y = c ? 0 : t * 0.6;
    this.pillar.position.set(x, y, -0.5);
    if (random() < dt * 7) this.fx.glow.add({ x: x + (random() - 0.5) * 0.7, y: y + random() * 0.5, z: 0.3, vy: 0.8, s0: 0.05, s1: 0.01, life: 0.8, c: [2.6, 1.7, 0.4], drag: 0.3 }); // prettier-ignore
  }
  camera(dt) {
    const { M, view, seen } = this;
    const me = this.me;
    const killer = me && me.dead && this.P[this.watch] && this.t - me.downT > 0.7 ? this.P[this.watch] : null;
    let f = me;
    if (killer && !killer.out) f = killer;
    if (!me || (me.out && this.state === 'play' && !killer)) {
      if (!f || f.out || f.dead) f = this.P[this.watch];
      if (!f || f.dead || f.out) f = this.P.find((p) => p && !p.dead && !p.out && (!me || p.team === me.team)) || this.P.find((p) => p && !p.dead) || null; // prettier-ignore
      if (f) this.watch = f.seat;
    }
    if (f && this.state !== 'count' && !(f.out && f.dead)) {
      const b = f.v;
      const G = GUNS[f.k.guns[f.k.cur]?.g || 0];
      view.d = this.dist(f === me && !me.dead ? G.view : 1);
      const hw = view.d * HALF * this.asp;
      const hh = view.d * HALF;
      // look where they aim
      let ax = cos(b.a) * min(hw * 0.32, 5.5);
      let ay = sin(b.a) * min(hh * 0.34, 4.5);
      if (f !== me || me.dead) ax = ay = 0;
      else if (this.input.kind === 'keys') {
        const q = min(1, (this.aimFar || 0) / 12);
        ax *= q;
        ay *= q;
      }
      view.x = b.x + ax + clamp(b.vx * 0.16, -1.6, 1.6);
      view.y = b.y + 1.15 + ay + clamp(b.vy * 0.1, -1.4, 1);
      if (this.asp < 1) view.y -= hh * 0.1; // the thumbs cover the lower part
      view.x = hw * 2 > M.w ? M.w / 2 : clamp(view.x, hw * 0.86, M.w - hw * 0.86);
      view.y = clamp(view.y, min(hh * 0.72, M.h / 2), M.top + 1);
    } else if (this.state === 'count') {
      view.d = this.dist(1.25);
      view.x = this.M.gold.x + sin(this.t * 0.35) * 5;
      view.y = this.M.gold.y + 5;
    }
    const k = 1 - Math.exp(-dt * (this.state === 'count' ? 1.4 : 7.5));
    const kd = 1 - Math.exp(-dt * 3);
    if (hypot(view.x - seen.x, view.y - seen.y) > 26) Object.assign(seen, { x: view.x, y: view.y });
    seen.x += (view.x - seen.x) * k;
    seen.y += (view.y - seen.y) * k;
    seen.d += (view.d - seen.d) * kd;
    this.shake = max(0, this.shake - dt * 2.4);
    const s = this.shake ** 2 * save.set.shake * 0.55;
    const t = this.t * 43;
    const sx = s * (sin(t) + sin(t * 1.7 + 1)) * 0.5;
    const sy = s * (sin(t * 1.3 + 2) + sin(t * 2.1)) * 0.5;
    this.cam.position.set(seen.x + sx, seen.y + seen.d * 0.055 + sy, seen.d);
    this.cam.lookAt(seen.x + sx, seen.y + sy, 0);
    this.cam.rotation.z += s * sin(t * 0.9) * 0.03;
    this.cam.updateMatrixWorld();
    this.sound.ear.x = seen.x;
    this.sound.ear.y = seen.y;
  }
  /** Where a spot of the world is on the screen, in pixels. */
  screen(x, y, o) {
    const p = this.tmp.set(x, y, 0).project(this.cam);
    o.x = (p.x * 0.5 + 0.5) * innerWidth;
    o.y = (-p.y * 0.5 + 0.5) * innerHeight;
    return o;
  }

  /* ---------------- online ---------------- */
  report(dt) {
    this.sendT -= dt;
    if (this.sendT > 0) return;
    this.sendT = max(0, this.sendT + 0.05);
    const r2 = (v) => round(v * 100) / 100;
    const r = [];
    for (const p of this.P) {
      if (!p || !p.mine || p.out || p.dead) continue;
      const { b, k } = p;
      const f =
        (b.ground ? 1 : 0) |
        (b.jet ? 2 : 0) |
        (b.duck > 0.5 ? 4 : 0) |
        (k.load >= 0 ? 16 : 0) |
        (b.tank > 0 ? 32 : 0) |
        (k.spin > 0.3 ? 64 : 0);
      r.push([p.seat, r2(b.x), r2(b.y), r2(b.vx), r2(b.vy), r2(b.a), f, k.guns[k.cur].g]);
    }
    for (let i = 0; i < r.length; i += 14)
      this.net.send({ t: 's', c: round(this.net.now()), r: r.slice(i, i + 14) });
  }
  follow() {
    const now = this.net.now() - LATE;
    for (const p of this.P) {
      if (!p || p.mine || p.out || p.dead || !p.buf.length) continue;
      const B = p.buf;
      while (B.length > 2 && B[1][0] <= now) B.shift();
      const [A, C] = [B[0], B[1] || B[0]];
      const b = p.b;
      let x;
      let y;
      if (C !== A && now <= C[0]) {
        const k = clamp((now - A[0]) / max(1, C[0] - A[0]), 0, 1);
        x = lerp(A[1], C[1], k);
        y = lerp(A[2], C[2], k);
        b.a = A[5] + turnTo(A[5], C[5]) * k;
        b.vx = lerp(A[3], C[3], k);
        b.vy = lerp(A[4], C[4], k);
      } else {
        // nothing newer yet: a little further the way it was going
        const L = B[B.length - 1];
        const s = clamp((now - L[0]) / 1000, 0, 0.16);
        x = L[1] + L[3] * s;
        y = L[2] + L[4] * s;
        [b.vx, b.vy, b.a] = [L[3], L[4], L[5]];
      }
      const S = now >= C[0] ? C : A;
      if (hypot(x - b.x, y - b.y) > 5) Object.assign(b, { x, y });
      // small corrections are spread out, so nobody twitches
      b.x += (x - b.x) * 0.6;
      b.y += (y - b.y) * 0.6;
      const f = (p.flags = S[6]);
      b.ground = !!(f & 1);
      b.jet = !!(f & 2);
      b.duck += ((f & 4 ? 1 : 0) - b.duck) * 0.25;
      b.tank = f & 32 ? 1 : 0;
      const c = cos(b.a);
      if (abs(c) > 0.05) b.face = c > 0 ? 1 : -1;
      if (GUNS[S[7]] && p.act.gunId !== S[7]) {
        p.act.setGun(S[7]);
        p.k.guns[p.k.cur] = { g: S[7], mag: 1, spare: 1 };
      }
    }
  }

  /* ---------------- behind the menus: your rustler on a ledge, up close ---------------- */
  async show(map, who) {
    this.leave();
    const id = this.id;
    await this.land(map, 'shootout', this.showStep);
    if (this.id !== id) return;
    this.state = 'show';
    this.t = 0;
    const s = this.M.gold;
    this.stand = { x: s.x, y: this.M.floor(s.x, s.y + 1) };
    this.dress(who);
    REAL.order(this.r, this.scene, this.cam);
    await REAL.linked(this.r);
  }
  dress(who) {
    if (this.state !== 'show') return;
    for (const p of this.P) p?.act.dispose();
    const act = new Actor(who, -1);
    act.turn = 0.66; // turned further to the camera than in a fight
    act.setGun(
      [GUN.lever, GUN.harpoon, GUN.coil, GUN.sixgun, GUN.longtom, GUN.coach, GUN.crank, GUN.whistler][who],
    );
    this.scene.add(act.wrap);
    const b = body(this.stand.x, this.stand.y);
    b.ground = true;
    b.a = 0.12;
    this.P = [{ act, b }];
  }
  showTick(dt) {
    this.t += dt;
    const p = this.P[0];
    if (!p) return;
    const { b, act } = p;
    b.a = 0.1 + 0.16 * sin(this.t * 0.6);
    act.tick(dt, b, { reload: -1 });
    const { seen } = this;
    const wide = this.asp > 1.05;
    const d = this.close ? 6.2 : wide ? 8.6 : 10.5;
    seen.d += (d - seen.d) * min(1, dt * 4);
    // beside the menu on a wide screen, above it on a tall one
    const ox = wide ? -seen.d * HALF * this.asp * 0.42 : 0;
    const oy = wide ? 0.95 : 1 - seen.d * HALF * (this.close ? 0.36 : 0.42);
    seen.x = b.x + ox;
    seen.y = b.y + oy;
    this.cam.position.set(seen.x + sin(this.t * 0.17) * 0.35, seen.y + 0.35, seen.d);
    this.cam.lookAt(seen.x, seen.y, 0);
    this.cam.updateMatrixWorld();
    this.fx.draw(dt, { list: [], tnt: [] }, this.M);
    this.world.tick(dt, b.x, b.y);
    this.r.render(this.scene, this.cam);
  }
}
