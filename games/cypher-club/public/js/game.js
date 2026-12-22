/* global THREE, REAL */
// The night itself: the street, the way in, dancing, the circle, battles, friends, the camera.
import { LOW, faces, mats, clamp, lerp } from './kit.js';
import { buildClub, ROOM, SOLID, SPOTS, FLOOR, BARX } from './club.js';
import { buildStreet, LANE } from './street.js';
import { Lights } from './lights.js';
import { Film, Mirror, roomLight } from './post.js';
import { Player } from './music.js';
import { at, countSec, timeOf, epochFor, EPOCH, SONGS } from './songs.js';
import { MOVE, MOVES, perform, PAGES } from './moves.js';
import { Dancer, rest } from './rig.js';
import { dress, unpack, STAFF } from './looks.js';
import { Hearts } from './flirt.js';
import { Person, Shadows, drink, DRINKS, turnTo } from './people.js';
import { Crowd } from './crowd.js';
import { Net, clock, newCode, cleanCode } from './net.js';
import { save, persist } from './store.js';
import { Score, judge, RING, EMOTES, FLIRTS, flirtBack, duetParts, duetSpots, facingSpot, DUET_LEN, battleAt, BATTLE, botTurn, routineParts, routineName, clean, cleanEpoch, hash } from './logic.js'; // prettier-ignore
import { input, poll, buzz } from './input.js';

const PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Z = LANE.z0;
/** The count of a trick the crowd waits for: the landing of a flip, the middle of anything else. */
const hitAt = (m) => (m.fly ? 3 : m.n * 0.6);
const ease = (t) => t * t * (3 - 2 * t);

export class Game {
  constructor(ui, canvas) {
    this.ui = ui;
    this.canvas = canvas;
    this.place = 'loading'; // street, mirror, entering, club
    this.me = null;
    this.others = new Map();
    this.score = new Score();
    this.page = 0;
    this.mirror = 0;
    this.slot = Math.max(0, save.routines.findIndex(Boolean));
    this.player = new Player(() => clock.now());
    this.epoch = EPOCH;
    this.count = 0;
    this.cam = { yaw: 0, pitch: 0.1, dist: 3.5, at: V(0, 1.2, 0), manual: 0, cine: 0, shake: 0 };
    this.battle = null;
    this.flirts = []; // on their way: {p, k, s, to, g}
    this.hush = new Map(); // people who were told no, and until when
    this.net = new Net({
      welcome: (m) => this.welcome(m),
      join: (m) => this.ui.toast(`${m.name || 'Somebody'} walked in`),
      leave: (m) => this.drop(m.id),
      epoch: (m) => this.setEpoch(cleanEpoch(m.e, clock.now()), m.by),
      msg: (from, m) => this.heard(from, m),
      closed: (joined) => this.closed(joined),
    });
    this.sent = { t: 0, x: 0, z: 0, r: 0, v: 0, s: -1, st: 0 };
  }

  /* ================================ getting ready ================================ */
  async boot(step) {
    const r = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.r = r;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = false;
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.ui.lost();
    });
    step(0.03, 'Unlocking the door');
    await faces();
    const wait = () => new Promise((ok) => setTimeout(ok));
    const q = save.settings.quality;
    this.good = q === 'high' || (q === 'auto' && !LOW);
    this.film = new Film(r, { samples: q === 'high' ? 4 : 0, levels: this.good ? 5 : 4 });
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x020101);
    scene.fog = new THREE.FogExp2(0x0a0504, 0.012);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.06, 70);
    await wait();
    this.club = buildClub();
    scene.add(this.club.group);
    step(0.16, 'Stocking the bar');
    await wait();
    this.street = buildStreet(this.club.posters);
    scene.add(this.street.group, this.street.doors);
    REAL.lamps([...this.club.lamps, ...this.street.lamps], { x: 0, z: 5, size: 34, side: 192 });
    this.lights = new Lights(this.club);
    this.lights.soft = save.settings.soft;
    scene.add(this.lights.group);
    this.shadows = new Shadows();
    this.hearts = new Hearts(this.scene);
    scene.add(this.shadows.m);
    this.beatRings();
    this.wet = new Mirror(r, [
      [mats.planks, 1, 1],
      [mats.slab, 0.7, 1.5],
      [mats.asphalt, 1.1, 1],
      [mats.slabOut, 0.6, 1.2],
    ], { scale: q === 'high' ? 0.5 : 0.36 }); // prettier-ignore
    this.wet.on = this.good;
    this.resize();
    step(0.24, 'Wiring the lights');
    await Promise.race([REAL.ready(), new Promise((ok) => setTimeout(ok, 9000))]);
    step(0.34, 'Letting the regulars in');
    await wait();
    this.me = new Person(unpack(save.look), { seed: 0.42, amp: 1.05, scale: 0.96 });
    this.me.me = true;
    scene.add(this.me.root);
    this.guard = new Person(STAFF.door, { seed: 0.7, scale: 1.02 });
    this.guard.idle = 'guard';
    Object.assign(this.guard, { x: -1.32, z: Z + 0.75, ry: 0.35 });
    scene.add(this.guard.root);
    this.crowd = new Crowd(scene);
    await this.crowd.fill((k) => step(0.34 + 0.26 * k, 'Letting the regulars in'));
    step(0.62, 'Practising the moves');
    this.pics = await this.thumbs();
    step(0.7, 'Digging in the crates');
    this.player.prepare();
    await this.player.load((k) => step(0.7 + 0.24 * k, 'Digging in the crates'));
    step(0.95, 'Sound check');
    await wait();
    // look at everything once from inside and out, so the first steps do not stutter; and see what the walls reflect
    this.tick(0.016, true);
    this.toStreet();
    this.show(true, true);
    this.lights.outside(false);
    this.moment(0.016);
    this.envIn = scene.environment = roomLight(r, scene, V(0, 1.8, 0.5));
    this.view(V(0, 1.7, 5), V(0, 1.3, -3), 55);
    this.draw(0.016);
    this.lights.outside(true);
    this.envOut = scene.environment = roomLight(r, scene, V(0, 1.8, Z + 4.6));
    this.toStreet();
    this.draw(0.016);
    step(1, 'Come on in');
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }
  /** The beat, on the floor: a ring that closes round your feet and shuts exactly on it. */
  beatRings() {
    const make = (inner, seg = 72) => {
      const m = new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      m.polygonOffset = true;
      m.polygonOffsetFactor = m.polygonOffsetUnits = -4;
      const o = new THREE.Mesh(new THREE.RingGeometry(inner, 1, seg).rotateX(-PI / 2), m);
      o.position.y = 0.014;
      o.renderOrder = 3;
      o.visible = false;
      this.scene.add(o);
      return o;
    };
    this.beat = { closing: make(0.955), target: make(0.93) };
  }
  showBeat(k) {
    const { closing, target } = this.beat;
    const { me } = this;
    const on =
      this.place === 'club' &&
      save.settings.guide &&
      !this.cam.cine &&
      me.seat === undefined &&
      !(this.walkIn > 0) &&
      this.myTurn() !== false;
    closing.visible = target.visible = on;
    if (!on) return;
    const f = k.count - Math.floor(k.count);
    const R = 0.56;
    // where the feet are, not where the body leans
    closing.position.x = target.position.x = me.x;
    closing.position.z = target.position.z = me.z;
    closing.scale.setScalar(R * (1 + 1.75 * (1 - f)));
    target.scale.setScalar(R * (1 + 0.09 * Math.exp(-f * 7)));
    const dim = me.v > 0.12 ? 0.35 : 1;
    const hit = Math.exp(-f * 5);
    closing.material.color.setRGB(1, 0.86, 0.68).multiplyScalar((0.12 + 1.5 * f * f) * dim);
    target.material.color.setRGB(1, 0.24, 0.12).multiplyScalar((0.7 + 5 * hit) * dim);
  }
  /** Small pictures of every move, for the buttons: your own body doing them. */
  async thumbs() {
    const { r } = this;
    const S = 132;
    const t = new THREE.WebGLRenderTarget(S, S, { samples: 4 });
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x8a6a5a, 1.0));
    const a = new THREE.DirectionalLight(0xfff0e2, 2.4);
    a.position.set(2, 3, 4);
    const b = new THREE.DirectionalLight(0xff5a36, 3.2);
    b.position.set(-3, 2, -3);
    s.add(a, b);
    const d = new Dancer(dress(unpack(save.look)));
    d.near(true);
    s.add(d.root);
    const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
    const px = new Uint8Array(S * S * 4);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const AT = { bounce: 0.5, twostep: 0.5, rock: 1, running: 0.45, cabbage: 1.6, handsup: 0.5, bhangra: 0.5, naagin: 1, toprock: 0.5, moonwalk: 0.4, robot: 3.5, wave: 2.2, shuffle: 0.5, chest: 0.3, spin: 2, stance: 2.2, windmill: 4, headspin: 5.2, sixstep: 1.5, worm: 3, babyfreeze: 2.4, airfreeze: 2.8, split: 2, clap: 0, point: 1, bow: 1.2 }; // prettier-ignore
    const out = {};
    const clear = new THREE.Color();
    const v = V(0, 0, 0);
    let k = 0;
    for (const m of MOVES) {
      if (m.page < 0) continue;
      rest(d.c);
      d.first = true;
      perform(m, m.fly ? 3 - (m.fly / 0.6) * (m.id === 'kipup' ? 0.75 : 0.55) : (AT[m.id] ?? 1), d.c, {
        sec: 0.6,
        seed: 0.3,
        amp: 1,
      });
      d.blend(0.0001);
      d.pose(0.05);
      d.pose(0.05);
      d.root.updateMatrixWorld(true);
      const box = new THREE.Box3();
      for (const n of Object.values(d.N)) box.expandByPoint(v.setFromMatrixPosition(n.matrixWorld));
      box.expandByPoint(d.N.neck.localToWorld(v.set(0, 0.3, 0)));
      for (const n of [d.N.handL, d.N.handR]) box.expandByPoint(n.localToWorld(v.set(0, -0.17, 0)));
      box.expandByScalar(0.1);
      const mid = box.getCenter(V(0, 0, 0));
      const size = box.getSize(V(0, 0, 0));
      const dist =
        (Math.max(size.y, Math.hypot(size.x, size.z) * 0.86) / 2 / Math.tan((12 * PI) / 180)) * 1.04 + 0.3;
      cam.position.set(mid.x + dist * 0.42, mid.y + dist * 0.12, mid.z + dist * 0.9);
      cam.lookAt(mid);
      r.getClearColor(clear);
      const alpha = r.getClearAlpha();
      const old = r.getRenderTarget();
      r.setRenderTarget(t);
      r.setClearColor(0x000000, 0);
      r.info.reset(); // (or the body keeps the pose of the picture before)
      r.clear();
      r.render(s, cam);
      r.readRenderTargetPixels(t, 0, 0, S, S, px);
      r.setRenderTarget(old);
      r.setClearColor(clear, alpha);
      const im = g.createImageData(S, S);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const [i, j] = [((S - 1 - y) * S + x) * 4, (y * S + x) * 4];
          const al = px[i + 3] / 255;
          for (let q = 0; q < 3; q++)
            im.data[j + q] = al ? 255 * Math.pow(Math.min(1, px[i + q] / 255 / al), 1 / 2.2) : 0;
          im.data[j + 3] = px[i + 3];
        }
      g.putImageData(im, 0, 0);
      out[m.id] = c.toDataURL('image/png');
      if (++k % 4 === 0) await new Promise((ok) => setTimeout(ok));
    }
    d.dispose();
    t.dispose();
    return out;
  }
  resize() {
    const [w, h] = [innerWidth, innerHeight];
    const max = this.good ? 1.75 : 1.2;
    this.ratio = Math.min(this.ratioCap || max, max, devicePixelRatio || 1);
    this.film.size(w, h, this.ratio);
    this.wet.size(w, h, this.ratio);
    this.tall = w / h < 0.85;
    this.frameUp();
  }
  /** Shifts the picture so that you dance clear of the buttons: up, or to the left of a phone's move pad. */
  frameUp() {
    const [w, h] = [innerWidth, innerHeight];
    const c = this.camera;
    c.aspect = w / h;
    const on = this.place === 'club' && !this.cam.cine;
    const street = this.place === 'street' || this.place === 'loading';
    const [x, y] = !on
      ? [0, street && this.tall ? 0.1 : 0]
      : this.tall
        ? [0, 0.175]
        : input.kind === 'touch'
          ? [0.1, 0.02]
          : [0, 0.095];
    if (x || y) c.setViewOffset(w, h, x * w, y * h, w, h);
    else c.clearViewOffset();
    c.updateProjectionMatrix();
    this.framed = `${this.place}${this.cam.cine}${input.kind}`;
  }
  /** Keeps it smooth on a slow machine: a coarser picture, a floor without mirror, coarser still. A step that does not
      help (a screen that only shows 30 pictures a second) is taken back, and that is the end of it. */
  govern(gap) {
    if (
      this.settled ||
      save.settings.quality === 'high' ||
      document.hidden ||
      gap > 0.25 ||
      this.place === 'entering'
    ) {
      this.slow = [0, 0];
      return;
    }
    const s = (this.slow ||= [0, 0]);
    s[0] += gap;
    if (++s[1] < 100) return;
    const t = s[0] / s[1];
    this.slow = [0, 0];
    const last = this.lastStep;
    if (last && t > last.t * 0.93) {
      last.undo();
      this.lastStep = null;
      this.useless = (this.useless || 0) + 1;
      if (this.useless > 1) this.settled = true;
      return;
    }
    this.lastStep = null;
    if (t < 1 / 46) return;
    const coarser = (to) => {
      const was = this.ratio;
      this.lastStep = { t, undo: () => ((this.ratioCap = was), this.resize()) };
      this.ratioCap = to;
      this.resize();
    };
    if (this.ratio > 0.86) coarser(Math.max(0.84, this.ratio * 0.8));
    else if (this.wet.on) {
      this.lastStep = { t, undo: () => (this.wet.on = true) };
      this.wet.on = false;
    } else if (this.ratio > 0.62) coarser(Math.max(0.6, this.ratio * 0.84));
  }

  /* ================================ places ================================ */
  show(club, street) {
    this.club.group.visible = club;
    this.lights.group.traverse((o) => {
      if (o.isMesh) o.layers.mask = club ? 1 : 0;
    });
    this.crowd?.show(club);
    this.street.group.visible = street;
    if (this.guard) this.guard.root.visible = street;
    for (const p of this.others.values()) p.root.visible = club;
  }
  toStreet() {
    this.place = 'street';
    input.active = false;
    this.show(false, true);
    this.lights.outside(true);
    if (this.envOut) this.scene.environment = this.envOut;
    this.street.door(0);
    const me = this.me;
    Object.assign(me, { x: 0.15, z: Z + 2.5, y: 0, ry: -0.12, v: 0 });
    me.hold(null);
    me.idle = 'nod';
    me.seat = undefined;
    me.auto = false;
    me.parts = me.next = null;
    me.start('bounce', Math.floor(this.count));
    this.coming = this.queued = this.held = this.land = this.asks = this.asked = null;
    this.sips = 0;
    this.lights.you = null;
    this.lights.star = null;
    this.player.inside = false;
    this.player.muffle(true, 0.6);
    this.titleT = 0;
    this.battle = null;
  }
  /** Closer, to pick clothes. */
  toMirror(on) {
    this.place = on ? 'mirror' : 'street';
    input.turning = on;
    this.turned = 0;
    this.me.parts = this.me.next = null;
    this.me.start('bounce', Math.floor(this.count));
  }
  /** Shows a move, or a whole routine, out on the street: no points. */
  try(what) {
    const { me } = this;
    if (this.place !== 'mirror') return;
    const start = Math.ceil(this.exact() + 0.1);
    me.parts = null;
    if (typeof what === 'string') {
      me.start(what, start);
      me.next = MOVE[what].n ? { id: 'bounce', start: Math.ceil(start + MOVE[what].n), mirror: 0 } : null;
    } else if (what) this.routineOn(me, what, start);
  }
  /** Through the door. */
  async enter({ code = null } = {}) {
    if (this.place !== 'street') return;
    this.player.unlock();
    this.place = 'entering';
    this.enterT = 0;
    this.phase = 0;
    this.mode = code ? (/^FLOOR\d$/.test(code) ? 'public' : 'private') : 'solo';
    this.score = new Score();
    this.epoch = EPOCH;
    this.player.sfx('door', { gain: 0.8 });
    if (code) this.net.connect(code, save.name || 'Dancer');
    this.me.act = null;
    this.from = this.camera.position.clone();
  }
  /** Called on every frame of the walk in. */
  entering(dt) {
    const T = (this.enterT += dt);
    const { me } = this;
    const go = (z) => {
      me.v = 1.55;
      me.wz = 1;
      me.wx = 0;
      me.ry = turnTo(me.ry, PI, 1 - Math.exp(-dt * 7));
      me.z = Math.max(z, me.z - me.v * dt);
      me.x += (0 - me.x) * dt * 2;
    };
    this.street.door(ease(clamp((T - 0.25) / 0.9)));
    if (T > 0.35 && this.phase === 0) {
      this.phase = 1;
      this.club.group.visible = true;
      this.player.inside = true;
      this.player.muffle(false, 1.9);
    }
    if (this.phase === 1) {
      go(Z - 0.2);
      const k = ease(clamp(T / 2.2));
      this.view(
        V(lerp(this.from.x, 0.25, k), lerp(this.from.y, 1.62, k), lerp(this.from.z, Z + 1.0, k)),
        V(0, 1.45, lerp(Z, Z - 3.2, k)),
        52,
      );
      this.film.fade = 1 - clamp((T - 1.85) / 0.3);
      if (T > 2.2) {
        this.phase = 2;
        this.place = 'club';
        this.show(true, false);
        this.lights.outside(false);
        this.scene.environment = this.envIn;
        this.street.door(0);
        Object.assign(me, { z: ROOM.z1 - 0.55, x: 0, ry: PI });
        Object.assign(this.cam, { yaw: 0, pitch: 0.13, dist: this.tall ? 4.2 : 4, manual: 0, cine: 0 });
        this.cam.at.set(0, 1.25, me.z);
        this.walkIn = 1.7;
        this.lane = 0;
        this.crowd.cheer(this.count, 8);
        this.player.sfx('cheer', { gain: 0.5 });
        this.lights.blast(this.time);
        input.active = true;
        this.ui.inside(this.mode);
        save.stats.nights++;
        persist();
        if (this.net.connected) this.hello();
      }
    }
  }
  leave() {
    this.finish();
    this.net.disconnect();
    for (const id of [...this.others.keys()]) this.drop(id, true);
    this.setEpoch(EPOCH);
    this.hearts.clear();
    this.courts = this.wooed = this.crush = this.facing = this.duet = null;
    this.flirts = [];
    this.me.auto = false;
    for (const p of [...this.crowd.dancers, ...this.crowd.still]) p.react = p.look = p.parts = null;
    this.ui.ask(null);
    this.toStreet();
    this.ui.outside();
  }
  /** Puts the night in the book. */
  finish() {
    const s = this.score;
    const t = save.stats;
    t.best = Math.max(t.best, s.total);
    t.combo = Math.max(t.combo, s.best);
    t.moves += s.moves;
    t.perfect += s.perfect;
    s.moves = s.perfect = 0;
    persist();
  }

  /* ================================ friends ================================ */
  welcome(m) {
    if (m.epoch) this.setEpoch(cleanEpoch(m.epoch, clock.now()));
    if (this.place === 'club') this.hello();
    this.ui.room(this.net);
  }
  hello(to = null) {
    const { me } = this;
    this.net.send(
      { t: 'hi', n: save.name, l: save.look, s: this.score.total, ...this.spotNow(), b: !!to },
      to,
    );
  }
  guest(id, m) {
    let p = this.others.get(id);
    if (!p) {
      p = new Person(unpack(m.l), { seed: hash(parseInt(id.slice(1), 16) || 5), amp: 1.05, scale: 0.96 });
      Object.assign(p, { id, x: m.x, z: m.z, ry: m.r, tx: m.x, tz: m.z, tr: m.r, tv: 0, score: 0, lk: m.l });
      this.others.set(id, p);
      this.scene.add(p.root);
      p.root.visible = this.place === 'club';
    } else if (p.lk !== m.l) {
      p.relook(unpack(m.l));
      p.lk = m.l;
      this.scene.add(p.root);
    }
    p.name = m.n;
    p.score = m.s;
    this.ui.room(this.net);
    return p;
  }
  drop(id, quiet) {
    const p = this.others.get(id);
    if (!p) return;
    this.others.delete(id);
    if (!quiet) this.ui.toast(`${p.name} went home`);
    if (this.battle && (this.battle.a === id || this.battle.b === id)) this.endBattle(true);
    if (this.asked === id) this.asked = null;
    if (this.wooed === id) this.wooed = null;
    if (this.courts === id) this.answerDance(false, true);
    this.flirts = this.flirts.filter((f) => f.p !== p && f.to !== p);
    if (this.duet?.p === p) this.duet = null;
    this.ui.untag(p);
    p.dispose();
    this.ui.room(this.net);
  }
  closed(joined) {
    for (const id of [...this.others.keys()]) this.drop(id, true);
    this.ui.toast(
      joined
        ? 'Lost the connection. The regulars dance on.'
        : 'Could not get into that room. Dancing with the regulars.',
    );
    this.mode = 'solo';
    this.ui.room(this.net);
  }
  heard(from, raw) {
    const m = clean(raw, this.count);
    if (!m) return;
    if (m.t === 'hi') {
      this.guest(from, m);
      if (!m.b && this.place === 'club') this.hello(from);
      return;
    }
    const p = this.others.get(from);
    if (!p) return;
    if (m.x !== undefined && m.t !== 'e' && !(m.t === 'd' && m.k !== 'go'))
      Object.assign(p, { tx: m.x, tz: m.z, tr: m.r });
    if (m.t === 'p') p.tv = m.v;
    else if (m.t === 'm') {
      p.tv = 0;
      p.start(m.i, m.s, m.k);
      p.next = null;
      p.parts = null;
      p.fire = m.f;
      if (m.i && MOVE[m.i].loud && this.place === 'club') p.land = m.s + hitAt(MOVE[m.i]);
    } else if (m.t === 'r') {
      p.tv = 0;
      this.routineOn(p, m.q, m.s);
      this.ui.bubble(p, `★ ${routineName(m.q)}`);
    } else if (m.t === 'e') {
      this.ui.bubble(p, EMOTES[m.e]);
      this.ui.float(EMOTES[m.e], p);
      if (this.inRing(this.me)) this.score.cheer();
    } else if (m.t === 's') {
      p.score = m.s;
      p.fire = m.f;
      this.ui.room(this.net);
    } else if (m.t === 'f') this.flirted(p, m);
    else if (m.t === 'd') this.danceMsg(p, m);
    else if (m.t === 'b') this.battleMsg(from, m);
  }
  /** Where I am, short enough to send. */
  spotNow() {
    const { me } = this;
    return { x: +me.x.toFixed(2), z: +me.z.toFixed(2), r: +(me.ry % (PI * 2)).toFixed(2) };
  }
  /** My place, a few times a second and only when it has changed. */
  tell(dt) {
    if (!this.net.connected || this.place !== 'club') return;
    const [s, me] = [this.sent, this.me];
    s.t += dt;
    s.st += dt;
    const moved =
      Math.abs(me.x - s.x) + Math.abs(me.z - s.z) > 0.03 ||
      Math.abs(me.ry - s.r) > 0.06 ||
      Math.abs(me.v - s.v) > 0.2;
    if ((moved && s.t > 0.14) || s.t > 4) {
      Object.assign(s, { t: 0, x: me.x, z: me.z, r: me.ry, v: me.v });
      this.net.send({ t: 'p', ...this.spotNow(), v: +me.v.toFixed(1) });
    }
    if (s.st > 2.5 && this.score.total !== s.s) {
      s.st = 0;
      s.s = this.score.total;
      this.net.send({ t: 's', s: s.s, f: this.score.onFire(this.count) ? 1 : 0 });
    }
  }
  setEpoch(e, by) {
    if (e === this.epoch) return;
    this.epoch = e;
    this.player.setEpoch(e);
    for (const p of [this.me, ...this.others.values(), ...this.crowd.dancers]) {
      p.act = p.prev = p.next = null;
      p.parts = null;
    }
    this.battle = null;
    this.duet = null;
    this.me.auto = false;
    this.flirts = [];
    for (const p of [...this.crowd.dancers, ...this.crowd.still]) p.react = p.look = null;
    this.ui.battle(null);
    this.crowd.cheerUntil = -1;
    this.score.fireUntil = -1;
    this.was = undefined;
    this.songI = -1;
    const who = by && this.others.get(by);
    if (who) this.ui.toast(`${who.name} put on another record`);
  }
  /** Puts on song i: alone at once, with friends for everyone in the room. */
  pick(i) {
    if (this.mode === 'public') return false;
    const e = epochFor(i, clock.now() + 500);
    if (this.net.connected) this.net.send({ t: 'epoch', e });
    else this.setEpoch(e);
    return true;
  }

  /* ================================ dancing ================================ */
  inRing(p) {
    return Math.hypot(p.x, p.z) < RING;
  }
  get list() {
    return MOVES.filter((m) => m.page === this.page);
  }
  /** One of the eight on the page (or a move by name). */
  dance(k) {
    if (this.place !== 'club' || this.walkIn > 0) return;
    const m = typeof k === 'string' ? MOVE[k] : this.list[k];
    if (!m) return;
    const { me } = this;
    const count = this.exact();
    const sec = this.sec;
    if (m.fire && !this.score.onFire(count)) return this.ui.say('Fill the hype first', 'dim');
    // (a press just ahead of your turn starts on its first beat)
    if (this.battle && this.myTurn(Math.ceil(count)) === false)
      return this.ui.say('Wait for your turn', 'dim');
    if (me.busy(count) && me.act.start + MOVE[me.act.id].n - count > 1.02) {
      // pressed during a trick: it follows on
      this.queued = { id: m.id, judge: judge(count, sec) };
      this.ui.press(m.id, 'next');
      return;
    }
    const j = judge(count, sec);
    if (me.busy(count)) j.start = Math.max(j.start, Math.ceil(me.act.start + MOVE[me.act.id].n - 0.02));
    this.go(m, j);
  }
  go(m, j, o = {}) {
    const { me } = this;
    this.standUp();
    if (m.page > 1 && me.glass) this.finishDrink();
    const same = !m.n && me.act && me.act.id === m.id && !o.routine;
    if (!m.n) this.groove = { id: m.id, mirror: this.mirror };
    if (!same) me.start(m.id, j.start, o.mirror ?? this.mirror);
    me.v = 0;
    me.next = m.n ? this.after(j.start + m.n) : null;
    this.held = { id: m.id, from: j.start, bars: 0 };
    const res = this.score.move(m.id, j.grade, j.start, { circle: this.inRing(me), routine: o.routine });
    this.ui.press(m.id, j.grade, res);
    if (j.grade === 'perfect') buzz(0.3, 60);
    if (m.fly) {
      // every flip comes down on its third count
      const down = j.start + 3;
      this.player.onCount('squeak', down - m.fly / this.sec, { gain: 0.16, rate: 0.9 + Math.random() * 0.3 });
      this.player.onCount('whoosh', down - m.fly / this.sec, { gain: 0.3 });
      this.player.onCount('stomp', down, { gain: 0.6 });
      this.bump = down;
      save.stats.flips++;
    }
    if (m.loud) this.land = { at: j.start + hitAt(m), k: m.loud * (j.grade === 'off' ? 0.5 : 1), id: m.id };
    if (res.fire) this.ignite();
    if (this.battle) this.battlePoints(res.points, j.start);
    if (!o.routine) this.net.send({ t: 'm', i: m.id, s: j.start, k: this.mirror, f: this.score.onFire(this.count) ? 1 : 0, ...this.spotNow() }); // prettier-ignore
    this.cam.dance = this.time;
  }
  /** What the body falls back into after a trick. */
  after(count) {
    const g = this.groove || { id: 'bounce', mirror: 0 };
    return { id: g.id, start: Math.round(count), mirror: g.mirror };
  }
  ignite() {
    const { me } = this;
    this.lights.party(this.time, me.x, me.z);
    this.lights.blast(this.time);
    this.crowd.cheer(this.count, 16);
    this.player.sfx('cheer', { gain: 0.9 });
    this.player.sfx('win', { gain: 0.4 });
    this.ui.say('ON FIRE', 'fire');
    this.ui.toast('Everything counts double. Double Backflip is unlocked.');
    buzz(0.8, 260);
  }
  /** Your own four moves, one after another. */
  routine(i = this.slot) {
    if (this.place !== 'club' || this.walkIn > 0) return;
    const r = save.routines[i];
    if (!r) return this.ui.say('Make a routine first: Menu, My moves', 'dim');
    const count = this.exact();
    if (this.battle && this.myTurn(Math.ceil(count)) === false)
      return this.ui.say('Wait for your turn', 'dim');
    if (this.me.parts) return;
    const j = judge(count, this.sec);
    if (this.me.busy(count))
      j.start = Math.max(j.start, Math.ceil(this.me.act.start + MOVE[this.me.act.id].n - 0.02));
    this.standUp();
    if (this.me.glass) this.finishDrink();
    this.routineOn(this.me, r, j.start);
    this.me.v = 0;
    this.me.grade = j.grade;
    this.ui.bubble(this.me, `★ ${routineName(r)}`);
    this.ui.say(routineName(r), 'name');
    this.net.send({ t: 'r', q: r, s: j.start, ...this.spotNow() });
  }
  routineOn(p, r, start) {
    const { parts, n } = routineParts(r);
    p.parts = { list: parts, start, end: start + n, i: -1 };
  }
  /** Moves a routine along: for me it also scores. */
  runRoutine(p, count) {
    const q = p.parts;
    if (!q) return;
    let i = q.list.length - 1;
    while (i >= 0 && count < q.start + q.list[i].at - 0.6) i--;
    if (i > q.i) {
      q.i = i;
      const s = q.list[i];
      const start = q.start + s.at;
      if (p === this.me && this.place === 'club') {
        this.go(MOVE[s.id], { start, grade: p.grade || 'good' }, { routine: true, mirror: s.mirror });
        p.next = null;
      } else {
        p.start(s.id, start, s.mirror);
        p.next = null;
        if (MOVE[s.id].loud) p.land = start + hitAt(MOVE[s.id]);
      }
    }
    if (count > q.end - 0.02) {
      p.parts = null;
      const g = p === this.me ? this.after(q.end) : { id: 'bounce', start: q.end, mirror: 0 };
      p.act = g;
      if (p === this.me) this.held = { id: g.id, from: q.end, bars: 1 };
    }
  }
  /** The count as it is heard this instant, not as of the last frame. */
  exact() {
    return at(this.player.heard(), this.epoch).count;
  }

  /* ================================ the bar and the seats ================================ */
  near() {
    // what the "use" button would do here
    const { me } = this;
    if (!me.glass && !this.coming && me.x > BARX - 1.5 && me.z > -4.6 && me.z < 4)
      return { what: 'drink', label: 'Order a drink' };
    if (me.seat !== undefined) return { what: 'up', label: 'Stand up' };
    let best = null;
    SPOTS.forEach((s, i) => {
      if (
        !this.crowd.free[i] ||
        [...this.others.values()].some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 0.4)
      )
        return;
      const d = Math.hypot(s.x - me.x, s.z - me.z);
      if (d < 1.15 && (!best || d < best.d)) best = { what: 'sit', label: 'Sit down', i, d };
    });
    if (best) return best;
    if (me.glass) return { what: 'sip', label: 'Take a sip' };
    return null;
  }
  use() {
    if (this.place !== 'club' || this.battle) return;
    const u = this.near();
    if (!u) return;
    const { me } = this;
    if (u.what === 'up') this.standUp();
    else if (u.what === 'sit') {
      const s = SPOTS[u.i];
      me.seat = u.i;
      me.parts = null;
      me.v = 0;
      Object.assign(me, {
        x: s.x,
        z: s.z,
        ry: s.ry,
        idle: s.kind === 'stool' ? 'stool' : me.glass ? 'sitdrink' : 'sit',
      });
      me.act = null;
      this.net.send({ t: 'm', i: me.idle, s: Math.floor(this.count), k: 0, ...this.spotNow() });
    } else if (u.what === 'drink') {
      this.coming = { at: this.time + 2.6, i: (Math.random() * DRINKS.length) | 0 };
      this.crowd.serve(me.z, clock.now() / 1000);
      this.ui.toast(`${DRINKS[this.coming.i].name}, coming up`);
      this.player.sfx('pour', { gain: 0.5, t: this.player.ctx ? this.player.ctx.currentTime + 1.2 : 0 });
      save.stats.drinks++;
      persist();
    } else if (u.what === 'sip') {
      this.sips = (this.sips || 0) + 1;
      const s = Math.ceil(this.exact());
      me.start('sip', s);
      me.next = this.after(s + 6);
      this.net.send({ t: 'm', i: 'sip', s, k: 0, ...this.spotNow() });
      this.score.cheer();
      if (this.sips >= 4) setTimeout(() => this.finishDrink(), 4200);
    }
  }
  standUp() {
    const { me } = this;
    if (me.seat === undefined) return;
    const s = SPOTS[me.seat];
    me.seat = undefined;
    me.idle = me.glass ? 'hold' : 'nod';
    // off the seat, towards the room
    if (s.kind === 'stool') me.x = s.x - 0.55;
    else me.x = s.x + 0.45;
    this.net.send({ t: 'm', i: null, s: Math.floor(this.count), k: 0, ...this.spotNow() });
  }
  finishDrink() {
    if (!this.me.glass) return;
    this.me.hold(null);
    this.sips = 0;
    if (this.me.idle === 'hold') this.me.idle = 'nod';
    this.player.sfx('clink', { gain: 0.35 });
  }

  /* ================================ hype ================================ */
  emote(i) {
    if (this.place !== 'club') return;
    const t = this.time;
    if (t - (this.emoteT || -9) < 0.35) return;
    this.emoteT = t;
    this.ui.bubble(this.me, EMOTES[i]);
    this.ui.float(EMOTES[i], this.me);
    this.net.send({ t: 'e', e: i });
    this.player.sfx(['hey', 'ho', 'woo'][(Math.random() * 3) | 0], { gain: 0.35 });
    // a cheer for whoever is in the circle
    if (this.star && this.star !== this.me) this.crowd.cheer(this.count, 4);
  }

  /* ================================ flirting ================================ */
  /** Who it would be meant for: whoever is near and in view, a real one before a regular. */
  aim() {
    const { me, crowd } = this;
    const yaw = this.camera.userData.yaw || 0;
    const [ax, az] = [-Math.sin(yaw), -Math.cos(yaw)];
    let best = null;
    const look = (p, plus) => {
      if (!p.root.visible || p.dj) return;
      const [dx, dz] = [p.x - me.x, p.z - me.z];
      const d = Math.hypot(dx, dz);
      if (d > 5 || d < 0.05) return;
      const off = 1 - (dx * ax + dz * az) / d; // 0 straight ahead, 2 behind
      const v = d + off * 1.5 + plus - (this.crush?.p === p && this.time - this.crush.t < 20 ? 1.2 : 0);
      if (!best || v < best.v) best = { p, v };
    };
    for (const p of this.others.values()) look(p, -1.6);
    for (const p of crowd.dancers) look(p, 0);
    for (const p of crowd.still) look(p, 0.5);
    return best?.p || null;
  }
  flirt(k) {
    if (this.place !== 'club' || this.walkIn > 0) return;
    const f = FLIRTS[k];
    const { me } = this;
    if (!f) return;
    if (this.battle?.mine >= 0) return this.ui.say('Battle first', 'dim');
    const count = this.exact();
    if (me.busy(count) || me.parts || this.duet) return this.ui.say('Finish your move first', 'dim');
    const to = this.aim();
    if (f.ask) {
      if (!to || to.bar || this.crowd.still.includes(to))
        return this.ui.say('Get closer to somebody on the floor', 'dim');
      if ((this.hush.get(to.id) || 0) > this.time) return this.ui.say(`${to.name} said not tonight`, 'dim');
      if (this.wooed) return;
    }
    this.standUp();
    // with a glass in the right hand the left one does it; two hands are needed for some
    if (me.glass && !f.one) this.finishDrink();
    const g = me.glass ? 1 : 0;
    const s = Math.ceil(count + 0.1);
    me.v = 0;
    const dancing = me.dancing;
    me.start(f.id, s, g);
    me.next = dancing ? this.after(s + Math.ceil(MOVE[f.id].n)) : null;
    this.held = null;
    this.queued = null;
    const r = to ? Math.atan2(to.x - me.x, to.z - me.z) : me.ry;
    this.facing = to && { to, until: s + MOVE[f.id].n };
    this.net.send({
      t: 'f',
      k,
      s,
      g,
      w: to ? to.id || (to.bot ? `~${to.i}` : '') : '',
      ...this.spotNow(),
      r: +r.toFixed(2),
    });
    this.flirts.push({ p: me, k, s, to, g });
    this.ui.bubble(me, f.icon);
    if (to) this.crush = { p: to, t: this.time };
    if (f.no && to?.id) this.hushed(to);
    if (f.ask && to?.id) {
      this.wooed = to.id;
      this.wooT = this.time;
      this.ui.toast(`You asked ${to.name} for a dance`);
    }
  }
  /** I have told them no: nothing more from them for a while. */
  hushed(p) {
    this.quiet ||= new Map();
    this.quiet.set(p.id, this.time + 300);
  }
  /** Somebody else in the room does it, to me or to anybody. */
  flirted(p, m) {
    const to = m.w === this.net.id ? this.me : this.others.get(m.w) || this.regular(m.w);
    p.tv = 0;
    p.parts = null;
    p.start(FLIRTS[m.k].id, m.s, m.g);
    p.next = { id: 'bounce', start: Math.ceil(m.s + MOVE[FLIRTS[m.k].id].n), mirror: 0 };
    this.ui.bubble(p, FLIRTS[m.k].icon);
    this.flirts.push({ p, k: m.k, s: m.s, to, g: m.g });
  }
  /** Where a kiss lands: the cheek on this side. */
  cheek(p, out) {
    p.d.N.neck.getWorldPosition(out);
    out.y += 0.15;
    out.x += Math.sin(p.ry) * 0.12;
    out.z += Math.cos(p.ry) * 0.12;
    return out;
  }
  runFlirts(dt) {
    const { me, count, hearts } = this;
    if (this.facing) {
      const { to, until } = this.facing;
      if (count > until) this.facing = null;
      else me.ry = turnTo(me.ry, Math.atan2(to.x - me.x, to.z - me.z), 1 - Math.exp(-dt * 9));
    }
    for (const f of this.flirts) {
      const F = FLIRTS[f.k];
      if (f.out || count < f.s + F.hit) continue;
      f.out = true;
      if (count > f.s + F.hit + 6) continue; // (long past: this tab was asleep)
      const { p, to } = f;
      const hand = p.d.N[f.g ? 'handL' : 'handR'].getWorldPosition(V(0, 0, 0));
      const pan = clamp((p.x - me.x) / 6, -1, 1);
      const [sn, cs] = [Math.sin(p.ry), Math.cos(p.ry)];
      const at = to ? (o) => this.cheek(to, o) : (o) => o.set(p.x + sn * 3.6, 1.75, p.z + cs * 3.6);
      const land = (q) => {
        hearts.burst(q, 9, 0.085);
        this.struck(f);
      };
      if (F.id === 'kiss') {
        this.player.sfx('kiss', { gain: 0.6, pan });
        hearts.fly('lips', hand, at, land, 0.19);
      } else if (F.id === 'heart') hearts.fly('heart', hand.setY(hand.y - 0.12), at, land, 0.22);
      else {
        if (F.sweet) hearts.burst(this.cheek(p, hand), F.id === 'wink' ? 3 : 6, 0.07, 0.45);
        this.struck(f);
      }
    }
    this.flirts = this.flirts.filter((f) => !f.out);
    for (const q of this.crowd.dancers) if (q.react && q.parts) this.runRoutine(q, count);
    if (this.wooed && this.time - this.wooT > 14) this.wooed = null;
    this.runDuet(dt);
  }
  /** It has reached them. */
  struck({ p, k, s, to, back }) {
    const F = FLIRTS[k];
    const { me, count, crowd } = this;
    if (!to) {
      if (p === me && F.sweet) {
        crowd.cheer(count, 4);
        this.player.sfx('woo', { gain: 0.4 });
      }
      return;
    }
    if (to === me) {
      if (p.id && (!save.settings.flirt || (this.quiet?.get(p.id) || 0) > this.time)) {
        if (F.ask) this.net.send({ t: 'd', k: 'no' }, p.id);
        return;
      }
      if (F.ask) return this.courted(p);
      buzz(0.35, 80);
      this.player.sfx('good', { gain: 0.3 });
      const mutual = F.sweet && this.crush?.p === p && this.time - this.crush.t < 16;
      if (mutual) {
        // both ways: the room notices
        this.crush = null;
        this.ui.say('Sparks!', 'fire');
        for (const q of [me, p]) this.hearts.burst(this.cheek(q, V(0, 0, 0)), 10, 0.1, 0.9);
        this.player.sfx('woo', { gain: 0.5 });
        crowd.cheer(count, 5);
        this.score.cheer();
      }
      this.ui.toast(`${p.name} ${F.told}`);
      return;
    }
    if (to.id || back) return; // a real person answers for themself
    const a = flirtBack(k, Math.floor(s) * 7 + (to.i || 0) * 13 + k * 3);
    const seated = !to.bot;
    const start = Math.ceil(count + 0.7);
    if (seated || a === null || this.battle?.bot === to || to.inside) {
      this.ui.bubble(to, F.no ? '👍' : F.icon === '😉' ? '😉' : '😊');
      if (seated && !to.bar) to.look = { to: p, until: count + 7 };
      return;
    }
    if (a === 'yes') {
      this.ui.bubble(to, '😍');
      if (p === me) this.startDuet(to, { bot: true });
      return;
    }
    const id = FLIRTS[a].id;
    to.react = { to: p, until: start + MOVE[id].n };
    to.start(id, start);
    to.next = null;
    this.ui.bubble(to, FLIRTS[a].icon);
    this.flirts.push({ p: to, k: a, s: start, to: p, g: 0, back: true });
  }
  /* ---------- a dance for two ---------- */
  courted(p) {
    if (!p.id) return;
    if (this.asks || this.courts || this.battle || this.duet) return this.net.send({ t: 'd', k: 'no' }, p.id);
    this.courts = p.id;
    this.courtsT = this.time;
    this.ui.ask(p, 'dance');
    this.player.sfx('good', { gain: 0.4 });
    buzz(0.4, 120);
  }
  answerDance(yes, gone) {
    const id = this.courts;
    if (!id) return;
    this.courts = null;
    this.ui.ask(null);
    const p = this.others.get(id);
    if (!p || gone) return;
    if (!yes || this.battle) return this.net.send({ t: 'd', k: 'no' }, id);
    const s = Math.ceil((this.count + 4) / 4) * 4;
    const mine = duetSpots({ x: p.tx, z: p.tz }, this.me, this.circleFree(p))[1];
    this.net.send({ t: 'd', k: 'yes', s, ...mine }, id);
    this.startDuet(p, { s, mine, second: true });
  }
  danceMsg(p, m) {
    if (m.k === 'go') {
      p.tv = 0;
      p.parts = { list: duetParts(m.g), start: m.s, end: m.s + DUET_LEN, i: -1 };
      const bot = this.regular(m.w);
      if (bot && bot !== this.battle?.bot) this.botDuet(bot, p, facingSpot(m), m.s);
      return;
    }
    if (this.wooed !== p.id) return;
    this.wooed = null;
    if (m.k === 'no') {
      this.hush.set(p.id, this.time + 45);
      this.ui.bubble(p, '🙅');
      return this.ui.toast(`${p.name}: not tonight`);
    }
    if (this.battle || this.place !== 'club') return;
    this.startDuet(p, { s: m.s, mine: facingSpot(m) });
  }
  /** One of the regulars by the number others know them by. */
  regular(w) {
    return (w[0] === '~' && this.crowd.dancers.find((q) => q.i === +w.slice(1) && q.root.visible)) || null;
  }
  botDuet(bot, to, spot, s) {
    bot.act = bot.next = null;
    bot.inside = false;
    bot.react = { to, spot, until: s + DUET_LEN };
    bot.parts = { list: duetParts(true), start: s, end: s + DUET_LEN, i: -1 };
  }
  /** Nobody else in the middle? (a regular makes room) */
  circleFree(p) {
    return !this.battle && ![...this.others.values()].some((q) => q !== p && this.inRing(q));
  }
  startDuet(p, { s = Math.ceil((this.count + 4) / 4) * 4, mine, second = false, bot = false }) {
    const { me } = this;
    this.standUp();
    if (me.glass) this.finishDrink();
    mine ||= duetSpots(me, p, this.circleFree(p))[0];
    this.duet = { p, s, mine };
    this.facing = null;
    me.act = me.next = null;
    me.grade = 'good';
    me.parts = { list: duetParts(second), start: s, end: s + DUET_LEN, i: -1 };
    if (bot) this.botDuet(p, me, facingSpot(mine), s);
    this.net.send({
      t: 'd',
      k: 'go',
      s,
      g: second ? 1 : 0,
      w: bot ? `~${p.i}` : '',
      x: +mine.x.toFixed(2),
      z: +mine.z.toFixed(2),
      r: +mine.r.toFixed(2),
    });
    this.ui.say(`You and ${p.name}`, 'name');
    this.hearts.burst(this.cheek(p, V(0, 0, 0)), 8, 0.09);
    this.crowd.cheer(this.count, 6);
    this.player.sfx('woo', { gain: 0.45 });
  }
  runDuet(dt) {
    const { me, count } = this;
    const d = this.duet;
    if (!d) return;
    if (!me.parts) {
      const whole = count >= d.s + DUET_LEN - 0.1;
      this.duet = null;
      me.auto = false;
      if (!d.p.id) {
        d.p.react = null;
        d.p.parts = null;
      }
      if (whole) {
        for (const q of [me, d.p]) this.hearts.burst(this.cheek(q, V(0, 0, 0)), 12, 0.1, 0.9);
        this.ui.say('Perfect pair', 'fire');
        this.crowd.cheer(count, 8);
        this.player.sfx('cheer', { gain: 0.7 });
        this.score.total += 300;
      }
      return;
    }
    const { mine } = d;
    const [dx, dz] = [mine.x - me.x, mine.z - me.z];
    const L = Math.hypot(dx, dz);
    me.auto = L > 0.06 && count < d.s + 4;
    if (me.auto) {
      me.v = Math.min(2.6, 0.7 + L * 2.2);
      me.wx = 0;
      me.wz = 1;
      me.act = null;
      me.x += (dx / L) * Math.min(L, me.v * dt);
      me.z += (dz / L) * Math.min(L, me.v * dt);
      me.ry = turnTo(me.ry, Math.atan2(dx, dz), 1 - Math.exp(-dt * 9));
    } else {
      if (count < d.s + 1) me.v = 0;
      me.ry = turnTo(me.ry, mine.r, 1 - Math.exp(-dt * 7));
    }
  }

  /* ================================ battles ================================ */
  callOut() {
    if (this.place !== 'club') return;
    if (this.battle) return;
    const { me } = this;
    if (this.asks) return this.answer(true);
    if (this.courts) return this.answerDance(true);
    // whoever is nearest: a real one if there is one about
    const d = (p) => Math.hypot(p.x - me.x, p.z - me.z);
    const real = [...this.others.values()].filter((p) => d(p) < 3.4).sort((a, b) => d(a) - d(b))[0];
    const bot = this.crowd.bodies.filter((p) => d(p) < 3.2).sort((a, b) => d(a) - d(b))[0];
    if (real) {
      this.asked = real.id;
      this.askT = this.time;
      this.net.send({ t: 'b', k: 'ask' }, real.id);
      return this.ui.toast(`You called out ${real.name}`);
    }
    if (!bot) return this.ui.say('Get closer to somebody to call them out', 'dim');
    this.startBattle({ s: Math.ceil(this.count / 4) * 4, a: 'me', b: bot, bot });
  }
  answer(yes) {
    const id = this.asks;
    if (!id) return;
    this.asks = null;
    this.ui.ask(null);
    this.net.send({ t: 'b', k: yes ? 'yes' : 'no' }, id);
  }
  battleMsg(from, m) {
    const p = this.others.get(from);
    const mine = this.net.id;
    if (m.k === 'ask') {
      if (this.battle || this.duet || this.courts || this.place !== 'club')
        return this.net.send({ t: 'b', k: 'no' }, from);
      this.asks = from;
      this.asksT = this.time;
      this.ui.ask(p);
      this.player.sfx('good', { gain: 0.4 });
    } else if (m.k === 'no') {
      if (this.asked === from) this.ui.toast(`${p.name} is sitting this one out`);
      this.asked = null;
    } else if (m.k === 'yes' && this.asked === from && !this.battle) {
      this.asked = null;
      const s = Math.ceil((this.count + 1) / 4) * 4;
      this.net.send({ t: 'b', k: 'go', s, a: mine, b: from });
      this.startBattle({ s, a: 'me', b: p, ids: [mine, from] });
    } else if (m.k === 'go' && !this.battle) {
      const who = (id) => (id === mine ? 'me' : this.others.get(id));
      const [a, b] = [who(m.a), who(m.b)];
      if (a && b && m.a !== m.b) this.startBattle({ s: m.s, a, b, ids: [m.a, m.b] });
    } else if (m.k === 'pts' && this.battle?.ids) {
      const i = this.battle.ids.indexOf(from);
      if (i >= 0) this.battle.pts[i] = Math.max(this.battle.pts[i], m.p);
    } else if (m.k === 'quit' && this.battle?.ids?.includes(from)) this.endBattle(true);
  }
  startBattle(b) {
    this.duet = null;
    this.me.auto = false;
    const P = (x) => (x === 'me' ? this.me : x);
    b.who = [P(b.a), P(b.b)];
    b.a = b.ids?.[0] ?? 'me';
    b.b = b.ids?.[1] ?? 'bot';
    b.pts = [0, 0];
    b.mine = b.who.indexOf(this.me);
    b.names = b.who.map((p) => (p === this.me ? save.name || 'You' : p.name));
    b.level = clamp(0.25 + save.stats.wins * 0.07, 0, 1);
    this.battle = b;
    if (b.mine >= 0) {
      this.me.parts = null;
      this.standUp();
      if (this.me.glass) this.finishDrink();
      save.stats.battles++;
      persist();
      this.ui.say('BATTLE', 'fire');
    } else this.ui.toast(`${b.names[0]} against ${b.names[1]}: battle in the circle`);
    this.player.sfx('scratch1', { gain: 0.5 });
    this.player.sfx('cheer', { gain: 0.6 });
    this.crowd.cheer(this.count, 8);
  }
  /** Whose turn it is at a count. true: mine, false: theirs, null: I am not in one. */
  myTurn(count = this.count) {
    const b = this.battle;
    if (!b || b.mine < 0) return null;
    const n = battleAt(b.s, count);
    return n.phase === 'turn' ? n.who === b.mine : n.phase === 'over' ? null : false;
  }
  battlePoints(p, count = this.count) {
    const b = this.battle;
    if (b.mine < 0 || !this.myTurn(count)) return;
    b.pts[b.mine] += p;
    if (b.ids) this.net.send({ t: 'b', k: 'pts', p: b.pts[b.mine] });
  }
  runBattle(dt) {
    const b = this.battle;
    if (!b) return;
    const n = battleAt(b.s, this.count);
    // where the two stand: one in the middle, one at the edge
    const spots = (i) => (n.phase === 'turn' && n.who === i ? [0, 0.15] : [i ? 1.75 : -1.75, 0.35]);
    b.who.forEach((p, i) => {
      if (p !== this.me && p !== b.bot) return;
      const [x, z] = spots(i);
      const d = Math.hypot(x - p.x, z - p.z);
      const turn = n.phase === 'turn' && n.who === i;
      const settle = p === b.bot || !turn || (n.into < 1.5 && !p.dancing);
      if (settle && d > 0.12 && !p.busy(this.count)) {
        if (p.act && p === b.bot) p.act = null;
        const v = Math.min(2.6, 0.7 + d * 2.4);
        p.v = v;
        p.act = null;
        p.x += ((x - p.x) / d) * Math.min(d, v * dt);
        p.z += ((z - p.z) / d) * Math.min(d, v * dt);
        p.ry = turnTo(p.ry, Math.atan2(x - p.x, z - p.z), 1 - Math.exp(-dt * 9));
        p.auto = true;
      } else if (p.auto || p === b.bot) {
        if (p.auto) p.v = 0;
        p.auto = false;
        const q = b.who[1 - i];
        const f = turn ? 0 : Math.atan2(q.x - p.x, q.z - p.z);
        p.ry = turnTo(p.ry, f, 1 - Math.exp(-dt * 6));
        if (!p.act && !turn) p.start('nod', Math.floor(this.count));
      }
    });
    if (n.phase === 'turn' && n.turn !== b.turn) {
      b.turn = n.turn;
      b.plan = b.bot && n.who !== b.mine ? botTurn(Math.floor(b.s) + n.turn, b.level) : null;
      b.k = 0;
      if (b.mine >= 0)
        this.ui.say(
          n.who === b.mine ? 'YOUR TURN' : `${b.names[n.who]}'s turn`,
          n.who === b.mine ? 'fire' : 'name',
        );
      this.player.sfx(['hey', 'hoi'][n.turn % 2], { gain: 0.5 });
      if (n.who === b.mine) buzz(0.6, 160);
    }
    if (b.plan && b.k < b.plan.length) {
      const s = b.plan[b.k];
      const start = b.s + BATTLE.lead + n.turn * BATTLE.turn + s.at;
      if (this.count >= start - 0.3 && !b.bot.auto) {
        b.bot.start(s.id, Math.max(start, Math.ceil(this.count)));
        b.bot.next = { id: 'bounce', start: Math.ceil(start + (MOVE[s.id].n || 4)), mirror: 0 };
        b.plus ||= new Score();
        const res = b.plus.move(s.id, s.grade, start, { circle: true });
        b.pts[1] += Math.round((res.points * (0.62 + 0.4 * b.level)) / 5) * 5;
        if (MOVE[s.id].loud) b.bot.land = start + hitAt(MOVE[s.id]);
        b.k++;
      }
    }
    if (n.phase === 'over' && n.since > 1) this.endBattle();
    else this.ui.battle(b, n);
  }
  endBattle(quit) {
    const b = this.battle;
    if (!b) return;
    this.battle = null;
    this.ui.battle(null);
    for (const p of b.who) if (p) p.auto = false;
    if (b.bot) b.bot.act = null;
    if (quit) return this.ui.toast('The battle is off');
    const w = b.pts[0] === b.pts[1] ? -1 : b.pts[0] > b.pts[1] ? 0 : 1;
    const p = b.who[w];
    if (p) {
      this.lights.party(this.time, p.x, p.z);
      this.lights.blast(this.time);
    }
    this.crowd.cheer(this.count, 12);
    this.player.sfx('cheer', { gain: 1 });
    this.player.sfx('win', { gain: 0.45 });
    if (b.mine >= 0) {
      if (w === b.mine) {
        save.stats.wins++;
        this.score.total += 500;
        const c = Math.ceil(this.count);
        this.me.start('stance', c);
        this.me.next = this.after(c + 4);
      }
      persist();
      this.ui.result({ won: w === b.mine, tie: w < 0, pts: b.pts, names: b.names, mine: b.mine });
    } else this.ui.toast(w < 0 ? 'A draw!' : `${b.names[w]} takes it`);
  }

  /* ================================ every frame ================================ */
  loop(t) {
    requestAnimationFrame(this.loop);
    if (this.lost) return;
    const gap = (t - this.last) / 1000;
    this.last = t;
    if (gap <= 0) return;
    this.govern(gap);
    this.tick(Math.min(gap, 0.1));
    this.draw(gap);
  }
  /** Reads the clock: which song, which part, how far into the count. */
  moment(dt) {
    const k = at(this.player.heard(), this.epoch);
    k.sec = countSec(k.song);
    // drums, as heard: for the lights and the loudspeakers
    const kit = k.song.drums[k.section.drums];
    const hit = (names, fade) => {
      let v = 0;
      for (const n of names) {
        const lane = kit?.lanes[n];
        if (!lane) continue;
        const now = (k.sectionBar * 16 + k.step) % lane.len;
        for (const h of lane.hits) {
          const ago = (now - h.s + lane.len) % lane.len; // in sixteenths
          if (ago < 6) v = Math.max(v, h.v * Math.exp(-ago * fade));
        }
      }
      return v;
    };
    k.kick = hit(['kick', 'kick808', 'dhol'], 0.75);
    k.snare = hit(['snare', 'clap', 'rim'], 0.9);
    this.k = k;
    this.time = (this.time || 0) + dt;
    this.count = k.count;
    this.sec = k.sec;
    this.lights.update(this.time, dt, k);
    REAL.tick(dt);
    return k;
  }
  tick(dt, quiet) {
    const k = this.moment(dt);
    const { me, score, count, sec } = this;
    this.net.ping();
    poll(dt);
    const was = this.was ?? count;
    this.was = count;
    /* the drop: smoke, and a shout from everybody */
    if (k.section !== this.part) {
      const old = this.part;
      this.part = k.section;
      if (old && this.place === 'club' && k.section.power >= 0.85 && old.power < 0.85) {
        this.lights.blast(this.time);
        this.crowd.cheer(count, 8);
        this.player.sfx('jet', { gain: 0.4 });
        this.player.sfx('cheer', { gain: 0.35 });
        this.cam.shake = 0.5;
      }
      this.ui.part(k);
    }
    if (k.i !== this.songI) {
      this.songI = k.i;
      this.ui.song(k.song, this.place === 'club');
    }
    if (this.place === 'entering') this.entering(dt);
    else if (this.place === 'street' || this.place === 'mirror') this.outside(dt);
    if (this.place === 'club') {
      this.control(dt);
      if (!me.auto) this.runRoutine(me, count);
      this.runBattle(dt);
      score.tick(count, was, me.dancing);
      this.holdGroove(count);
      if (this.asks && this.time - this.asksT > 12) this.answer(false);
      if (this.courts && this.time - this.courtsT > 12) this.answerDance(false);
      this.runFlirts(dt);
      if (this.coming && this.time > this.coming.at) {
        me.hold(drink(this.coming.i));
        this.coming = null;
        this.sips = 0;
        if (me.seat === undefined) me.idle = 'hold';
        else if (me.idle === 'sit') me.idle = 'sitdrink';
        this.player.sfx('clink', { gain: 0.5 });
      }
    }
    this.star = this.whoIsOn();
    this.lights.star = this.star && this.place === 'club' ? this.star : null;
    this.lights.you = this.place === 'club' ? me : null;
    const cam = this.camera.position;
    const all = this.place === 'club' || this.place === 'entering' || quiet;
    if (all) {
      const live = [me, ...this.others.values()];
      this.crowd.update(dt, {
        count, sec, epoch: this.epoch, cam, players: this.others.size, now: clock.now() / 1000,
        taken: live.some((p) => this.inRing(p)) || !!this.battle,
        focus: this.star, rival: this.battle?.bot || null, clear: !!(this.battle || this.duet),
      }); // prettier-ignore
      for (const p of this.others.values()) this.follow(p, dt);
    }
    if (this.street.group.visible) this.guard.update(dt, count, sec, 3);
    me.update(dt, count, sec, Math.hypot(me.x - cam.x, me.z - cam.z));
    if (this.place === 'club') this.camClub(dt);
    /* landings */
    const boom = (p, big) => {
      this.crowd.cheer(count, 3 + 5 * big);
      this.player.sfx(big > 0.75 ? 'cheer' : 'woo', { gain: 0.25 + 0.4 * big, pan: clamp(p.x / 9, -1, 1) });
    };
    if (this.land && count >= this.land.at) {
      boom(me, this.land.k * (this.inRing(me) ? 1 : 0.6));
      this.land = null;
    }
    if (this.bump && count >= this.bump) {
      this.bump = 0;
      this.cam.shake = 0.35;
      buzz(0.7, 90);
    }
    for (const p of [...this.others.values(), ...(this.battle?.bot ? [this.battle.bot] : [])])
      if (p.land && count >= p.land) {
        boom(p, 0.7);
        p.land = 0;
      }
    if (this.queued && !me.busy(count + 0.9)) {
      const q = this.queued;
      this.queued = null;
      if (me.act) this.go(MOVE[q.id], { grade: q.judge.grade === 'off' ? 'good' : q.judge.grade, start: Math.max(Math.ceil(count), Math.ceil(me.act.start + (MOVE[me.act.id].n || 0) - 0.02)) }); // prettier-ignore
    }
    this.street.update(this.time, dt, count % 1, this.lights.kick, count, this.lights.soft);
    /* shadows under feet */
    this.hearts.update(dt);
    this.shadows.begin();
    this.shadows.under(me);
    if (all)
      for (const p of [...this.crowd.dancers, ...this.others.values(), ...this.crowd.still])
        if (p.root.visible) this.shadows.under(p);
    if (this.street.group.visible) this.shadows.under(this.guard);
    this.shadows.end();
    this.showBeat(k);
    this.tell(dt);
    this.ui.frame(this, k);
  }
  /** Points for keeping it going, bar after bar; they run out, so change it up. */
  holdGroove(count) {
    const h = this.held;
    const { me } = this;
    if (!h || !me.act || me.act.id !== h.id || MOVE[h.id].n || me.v > 0.1) return;
    if (this.battle && !this.myTurn()) return;
    const bars = Math.floor((count - h.from) / 4);
    if (bars > h.bars) {
      h.bars = bars;
      const p = this.score.hold(h.id, bars);
      if (p) this.ui.plus(p);
      if (this.battle && p) this.battlePoints(p);
      if (bars === 4 && !this.told) {
        this.told = true;
        this.ui.say('Switch it up!', 'dim');
      }
    }
  }
  /** Who the light and the eyes are on. */
  whoIsOn() {
    if (this.place !== 'club') return null;
    const b = this.battle;
    if (b) {
      const n = battleAt(b.s, this.count);
      return n.phase === 'turn' ? b.who[n.who] : null;
    }
    const live = [this.me, ...this.others.values()].filter((p) => this.inRing(p) && p.dancing);
    if (live.length) return live.includes(this.star) ? this.star : live[0];
    return this.crowd.star;
  }
  /** Somebody else's dancer goes where they last said. */
  follow(p, dt) {
    this.runRoutine(p, this.count);
    const [dx, dz] = [p.tx - p.x, p.tz - p.z];
    const L = Math.hypot(dx, dz);
    if (L > 3) Object.assign(p, { x: p.tx, z: p.tz });
    const k = 1 - Math.exp(-dt * 9);
    p.x += dx * k;
    p.z += dz * k;
    p.ry = turnTo(p.ry, p.tr, 1 - Math.exp(-dt * 12));
    p.v += ((L > 0.02 || p.tv > 0.2 ? p.tv : 0) - p.v) * (1 - Math.exp(-dt * 12));
    if (p.v < 0.13) p.v = 0;
    else if (p.act && p.tv > 0.2 && !p.busy(this.count)) {
      p.act = null;
      if (p.parts) p.parts.i = -1;
    }
    p.wz = 1;
    p.wx = 0;
    p.root.visible = true;
    const c = this.camera.position;
    p.update(dt, this.count, this.sec, Math.hypot(p.x - c.x, p.z - c.z));
  }
  /** Walking about. */
  control(dt) {
    const { me, count } = this;
    if (this.walkIn > 0) {
      this.walkIn -= dt;
      me.v = 1.5;
      me.wz = 1;
      me.wx = 0;
      if (this.walkIn > 0.5) {
        // to a free place just inside: friends who come together do not end up in one spot
        const all = [...this.others.values()];
        const z = me.z - 1.5 * this.walkIn;
        const free = (x) => all.every((p) => Math.hypot(p.x - x, p.z - z) > 0.75);
        this.lane = [0, -0.85, 0.85, -1.7, 1.7, -2.55, 2.55].find(free) ?? 0;
      }
      const vx = (this.lane - me.x) * 2.4;
      me.x += vx * dt;
      me.z -= me.v * dt;
      me.ry = turnTo(me.ry, Math.atan2(vx, -me.v), 1 - Math.exp(-dt * 8));
      if (this.walkIn <= 0) me.v = 0;
      return;
    }
    if (me.auto) return;
    const l = Math.hypot(input.mx, input.my);
    const locked = me.busy(count) || (me.parts && !this.duet && count >= me.parts.start - 0.5);
    if (l > 0.12 && !locked) {
      if (me.seat !== undefined) this.standUp();
      me.parts = null;
      this.duet = null;
      this.facing = null;
      // ahead is away from the camera
      const [sn, cs] = [Math.sin(this.camera.userData.yaw), Math.cos(this.camera.userData.yaw)];
      const way = Math.atan2(cs * input.mx - sn * input.my, -cs * input.my - sn * input.mx);
      me.ry = turnTo(me.ry, way, 1 - Math.exp(-dt * 10));
      const top = input.run ? 3.1 : 1.75;
      me.v += (Math.max(0.4, top * l) - me.v) * (1 - Math.exp(-dt * 9));
      me.wz = 1;
      me.wx = 0;
      if (me.act) {
        me.act = null;
        this.held = null;
        this.net.send({ t: 'm', i: null, s: Math.floor(count), k: 0, ...this.spotNow() });
      }
      me.x += Math.sin(me.ry) * me.v * dt;
      me.z += Math.cos(me.ry) * me.v * dt;
    } else {
      me.v = me.v > 0.5 ? me.v * Math.exp(-dt * 16) : 0;
      if (me.v) {
        me.x += Math.sin(me.ry) * me.v * dt;
        me.z += Math.cos(me.ry) * me.v * dt;
      }
      // some moves travel
      const m = me.act && count >= me.act.start && MOVE[me.act.id];
      if (m && m.vel && (!m.n || count < me.act.start + m.n)) {
        const d = (m.vel * dt) / this.sec;
        me.x += Math.sin(me.ry) * d;
        me.z += Math.cos(me.ry) * d;
      }
    }
    if (me.seat === undefined) this.collide(me);
  }
  collide(me) {
    const R = 0.27;
    for (const [x0, z0, x1, z1] of SOLID.boxes) {
      const [cx, cz] = [clamp(me.x, x0, x1), clamp(me.z, z0, z1)];
      const [dx, dz] = [me.x - cx, me.z - cz];
      const d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d > 1e-4) {
        me.x = cx + (dx / d) * R;
        me.z = cz + (dz / d) * R;
      } else {
        // right inside: out by the nearest side
        const s = [me.x - x0, x1 - me.x, me.z - z0, z1 - me.z];
        const i = s.indexOf(Math.min(...s));
        if (i === 0) me.x = x0 - R;
        else if (i === 1) me.x = x1 + R;
        else if (i === 2) me.z = z0 - R;
        else me.z = z1 + R;
      }
    }
    const push = (x, z, r, k = 1) => {
      const [dx, dz] = [me.x - x, me.z - z];
      const d = Math.hypot(dx, dz);
      if (d >= r) return;
      if (d > 1e-3) {
        me.x += (dx / d) * (r - d) * k;
        me.z += (dz / d) * (r - d) * k;
      } else me.x += r * k; // on the very same spot: a step to the side
    };
    for (const [x, z, r] of SOLID.rounds) push(x, z, r + R);
    for (const p of this.crowd.bodies) push(p.x, p.z, 0.5, 0.35);
    for (const p of this.crowd.still) if (!p.dj && !p.bar) push(p.x, p.z, 0.5);
    for (const p of this.others.values()) push(p.x, p.z, 0.46, 0.25);
    me.x = clamp(me.x, ROOM.x0 + 0.3, ROOM.x1 - 0.3);
    me.z = clamp(me.z, ROOM.z0 + 0.3, ROOM.z1 - 0.35);
  }

  /* ================================ cameras ================================ */
  view(pos, look, fov) {
    const c = this.camera;
    c.position.copy(pos);
    if (c.fov !== fov) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    c.lookAt(look);
    c.updateMatrixWorld();
  }
  outside(dt) {
    this.titleT = (this.titleT || 0) + dt;
    const { me } = this;
    const t = this.titleT;
    const k = 1 - Math.exp(-dt * 3.2);
    const a = (this.titleAt ||= { p: V(-1.6, 1.4, Z + 7), l: V(0.4, 1.9, Z), f: 50 });
    let [p, l, f] = [null, null, 50];
    if (this.place === 'mirror') {
      // beside the panel in a wide window, above it in a tall one; turning by hand
      const y = [1.02, 1.2, 0.72, 1.45][this.part2 || 0];
      const d = [3.3, 2.1, 2.2, 1.35][this.part2 || 0] * (this.tall ? 1.25 : 1);
      p = V(me.x, y + 0.12, me.z + d);
      l = V(me.x, y - (this.tall ? d * 0.22 : 0), me.z);
      const side = this.tall ? 0 : d * 0.3;
      p.x += side;
      l.x += side;
      f = 42;
      this.turned = (this.turned || 0) + input.lx * 1.4;
      input.lx = input.ly = 0;
      me.ry = turnTo(me.ry, this.turned + 0.12, 1 - Math.exp(-dt * 10));
      this.runRoutine(me, this.count);
      if (!me.act) me.start('bounce', Math.floor(this.count));
    } else {
      const s = Math.sin(t * 0.16);
      if (this.tall) {
        p = V(0.1 + s * 0.3, 1.5, Z + 10.6);
        l = V(-0.05, 2.0, Z);
        f = 60;
      } else {
        p = V(-1.9 + s * 0.4, 1.32 + 0.08 * Math.sin(t * 0.21), Z + 6.6);
        l = V(-0.75, 2.12, Z);
        f = 52;
      }
      me.ry = turnTo(me.ry, -0.25, k);
      // now and then you show off out here
      const c4 = Math.floor(this.count / 32);
      const list = ['bounce', 'toprock', 'twostep', 'cabbage', 'wave', 'rock'];
      if (c4 !== this.showing) {
        this.showing = c4;
        me.start(list[Math.abs(c4) % list.length], c4 * 32);
      }
    }
    a.p.lerp(p, k);
    a.l.lerp(l, k);
    a.f += (f - a.f) * k;
    this.view(a.p, a.l, a.f);
    this.film.fade = Math.min(1, (this.film.fade ?? 0) + dt * 1.6);
  }
  camClub(dt) {
    const { cam, me } = this;
    this.film.fade = Math.min(1, this.film.fade + dt * 2.2);
    cam.dist = clamp(cam.dist + input.zoom, 1.7, 6);
    input.zoom = 0;
    const s = save.settings;
    if (Math.abs(input.lx) + Math.abs(input.ly) > 0.0005) cam.manual = this.time;
    cam.yaw += input.lx * s.sens;
    cam.pitch = clamp(cam.pitch + input.ly * s.sens * (s.invert ? -1 : 1), -0.12, 1.05);
    input.lx = input.ly = 0;
    if (cam.cine) return this.camCine();
    const idle = this.time - cam.manual;
    if (idle > 2.2 || cam.manual === 0) {
      if (me.v > 0.3 && this.walkIn <= 0) {
        // swings round behind while walking
        const behind = me.ry + PI;
        const d = Math.abs(((((behind - cam.yaw) % (PI * 2)) + PI * 3) % (PI * 2)) - PI);
        if (d < 2.2) cam.yaw = turnTo(cam.yaw, behind, 1 - Math.exp(-dt * 0.9));
        cam.pitch += (0.14 - cam.pitch) * dt;
      } else if (me.dancing && this.walkIn <= 0 && !this.duet) {
        // comes round to the front to watch, then drifts
        const front = me.ry + 0.55 * Math.sin(this.time * 0.16);
        cam.yaw = turnTo(cam.yaw, front, 1 - Math.exp(-dt * 0.55));
        cam.pitch += (0.1 - cam.pitch) * dt * 0.6;
      }
    }
    const b = this.battle;
    let [tx, ty, tz] = [me.x, 1.12, me.z];
    if (me.seat !== undefined) ty = 0.95;
    let dist = cam.dist * (this.tall ? 1.3 : 1);
    if (b) {
      // the whole circle
      const n = battleAt(b.s, this.count);
      const p = n.phase === 'turn' ? b.who[n.who] : null;
      tx = p ? p.x * 0.7 : 0;
      tz = p ? p.z * 0.7 : 0.2;
      dist = this.tall ? 5.6 : 4.4;
      if (idle > 2.2) {
        cam.yaw = turnTo(cam.yaw, 0.5 * Math.sin(this.time * 0.2), 1 - Math.exp(-dt * 1.2));
        cam.pitch += (0.12 - cam.pitch) * dt;
      }
    }
    if (this.duet) {
      // the two of them from the side
      const { mine } = this.duet;
      const q = facingSpot(mine);
      [tx, tz] = [(mine.x + q.x) / 2, (mine.z + q.z) / 2];
      dist = this.tall ? 4.4 : 3.1;
      if (idle > 1.5) {
        this.duet.side ||= Math.sin(mine.r + PI / 2 - cam.yaw + PI / 2) >= 0 ? 1 : -1;
        cam.yaw = turnTo(
          cam.yaw,
          mine.r + (PI / 2 + 0.3 * Math.sin(this.time * 0.25)) * this.duet.side,
          1 - Math.exp(-dt * 1.6),
        );
        cam.pitch += (0.1 - cam.pitch) * dt;
      }
    }
    cam.at.x += (tx - cam.at.x) * (1 - Math.exp(-dt * 8));
    cam.at.z += (tz - cam.at.z) * (1 - Math.exp(-dt * 8));
    cam.at.y += (ty - cam.at.y) * (1 - Math.exp(-dt * 4));
    const [cy, sy] = [Math.cos(cam.pitch), Math.sin(cam.pitch)];
    const dir = V(Math.sin(cam.yaw) * cy, sy, Math.cos(cam.yaw) * cy);
    // stay in the room, and out of the bar, the loudspeakers and the stage
    const o = V(cam.at.x, cam.at.y + 0.18, cam.at.z);
    let d = dist;
    for (const [a, lo, hi] of [['x', ROOM.x0 + 0.25, ROOM.x1 - 0.25], ['y', 0.22, 3.6], ['z', ROOM.z0 + 0.25, ROOM.z1 - 0.25]]) {
      if (dir[a] > 1e-4) d = Math.min(d, (hi - o[a]) / dir[a]);
      else if (dir[a] < -1e-4) d = Math.min(d, (lo - o[a]) / dir[a]);
    } // prettier-ignore
    for (const [x0, z0, x1, z1] of SOLID.boxes.slice(0, 4)) {
      const h = x0 > 5 ? 1.25 : 2.7;
      for (let q = 0.3; q < d; q += 0.12) {
        const [x, y, z] = [o.x + dir.x * q, o.y + dir.y * q, o.z + dir.z * q];
        if (x > x0 - 0.15 && x < x1 + 0.15 && z > z0 - 0.15 && z < z1 + 0.15 && y < h) {
          d = q - 0.1;
          break;
        }
      }
    }
    cam.real = Math.min(d, (cam.real ?? d) + dt * 4);
    cam.shake *= Math.exp(-dt * 7);
    const sh = s.soft ? 0 : cam.shake * 0.05;
    const pos = o.clone().addScaledVector(dir, Math.max(0.5, cam.real));
    pos.y += sh * Math.sin(this.time * 61);
    pos.x += sh * Math.sin(this.time * 47);
    this.view(pos, V(o.x, o.y + 0.02, o.z), this.tall ? 60 : 52);
    this.camera.userData.yaw = cam.yaw;
    // whoever stands right in front of the lens steps out of the picture
    for (const p of [...this.crowd.bodies, ...this.crowd.still, ...this.others.values()]) {
      const q = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (q < (this.duet && p !== this.duet.p ? 1.05 : 0.62) && pos.y < 2) p.root.visible = false;
      else if (this.crowd.still.includes(p)) p.root.visible = true;
    }
  }
  /** The film crew: a new shot every eight counts. */
  camCine() {
    const n = Math.floor(this.count / 8);
    const f = this.count / 8 - n;
    const { me } = this;
    const w = this.star || me;
    const T = this.tall ? 1.35 : 1;
    const a = hash(n) * 6.28;
    const shots = [
      () => [
        V(Math.sin(a + f * 0.9) * 3.4 * T, 0.55, Math.cos(a + f * 0.9) * 3.4 * T),
        V(w.x, 1.05, w.z),
        46,
      ],
      () => [V(lerp(-3.5, 3.5, f), 3.2, 5.6 * T), V(0, 0.9, -2), 54],
      () => [
        V(
          w.x + Math.sin(w.ry + 0.4 - f * 0.5) * 1.9 * T,
          1.45,
          w.z + Math.cos(w.ry + 0.4 - f * 0.5) * 1.9 * T,
        ),
        V(w.x, 1.2, w.z),
        44,
      ],
      () => [V(lerp(2.2, 0.9, f), 2.05, -5.1), V(0, 1.72, -7.5), 48],
      () => [
        V(me.x + Math.sin(me.ry + 0.5) * 2.6 * T, 0.35 + f * 0.4, me.z + Math.cos(me.ry + 0.5) * 2.6 * T),
        V(me.x, 1.1, me.z),
        50,
      ],
      () => [V(5.6, 1.7, lerp(3.4, 0.6, f)), V(9.2, 1.45, -1.4), 50],
      () => [V(0.6 * Math.sin(f), 3.5, 0.9 + 0.4 * Math.cos(f)), V(0, 0, 0), 62],
      () => [V(lerp(-6, -4.6, f), 1.5, 2.6), V(1.5, 1.1, -2), 50],
    ];
    const [p, l, fov] = shots[Math.floor(hash(n * 3 + 1) * shots.length)]();
    p.x = clamp(p.x, ROOM.x0 + 0.3, ROOM.x1 - 0.3);
    p.z = clamp(p.z, ROOM.z0 + 0.3, ROOM.z1 - 0.3);
    this.view(p, l, this.tall ? fov * 1.12 : fov);
    this.camera.userData.yaw = Math.atan2(p.x - l.x, p.z - l.z);
    for (const q of [...this.crowd.bodies, ...this.crowd.still, ...this.others.values()])
      q.root.visible = Math.hypot(q.x - p.x, q.z - p.z) > 0.7 || p.y > 2.4;
  }
  draw(dt) {
    const { r, scene, camera } = this;
    if (this.framed !== `${this.place}${this.cam.cine}${input.kind}`) this.frameUp();
    r.info.reset();
    if (this.wet.on)
      this.wet.draw(
        scene,
        camera,
        [
          this.club.floor,
          this.club.ring,
          this.shadows.m,
          this.beat.closing,
          this.beat.target,
          ...this.club.small,
        ],
        camera.position.z > ROOM.z1 + 0.3 ? -0.1 : 0,
      );
    else this.wet.u.mirK.value = 0;
    this.film.draw(scene, camera, dt);
  }
  /** A picture of this moment, for keeping. */
  photo() {
    if (this.place !== 'club') return;
    this.draw(0);
    const c = document.createElement('canvas');
    const { width: w, height: h } = this.canvas;
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.drawImage(this.canvas, 0, 0);
    const s = Math.max(16, Math.min(w, h) * 0.034);
    g.font = `${s * 1.5}px "Sedgwick Ave Display", cursive`;
    g.fillStyle = 'rgba(255,240,225,.92)';
    g.shadowColor = '#ff3a22';
    g.shadowBlur = s * 0.6;
    g.fillText('Cypher Club', s, h - s * 1.1);
    this.player.sfx('tick', { gain: 0.6 });
    this.ui.photo(c);
  }
  /** Where something at a point in the room is on the screen; null behind the camera. */
  spot(x, y, z) {
    const v = V(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  }
  relook() {
    this.me.relook(unpack(save.look));
    this.scene.add(this.me.root);
    if (this.place === 'club') this.hello();
  }
}
export { SONGS, PAGES, newCode, cleanCode, timeOf, FLOOR };
