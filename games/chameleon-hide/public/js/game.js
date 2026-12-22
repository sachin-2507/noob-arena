// The game itself: the room everyone is in, your own body and camera, shots, paint, and keeping everyone in step.
// The host (or the only player) runs the round and the bots; everybody else is told what happens.
import {
  BOT_NAMES,
  BURIED_LIMIT,
  CLONE_DELAY,
  FIRE_DELAY,
  MAX_CLONES,
  MAX_PLAYERS,
  POSES,
  RANK_EVERY,
  TAUNT_DELAY,
  BODY_TYPES,
  SIZES,
  angleDiff,
  clamp,
  cleanChat,
  cleanName,
  cleanRules,
  damp,
  missedRate,
  ranking,
  shuffle,
} from './logic.js';
import * as M from './match.js';
import { HUNT_CIRCLE, PLINTH, STAND, buildMap } from './maps.js';
import { Stage, LOW, makeEnvironment, uni } from './scene.js';
import { Debris, firstPersonGun } from './avatar.js';
import { packStroke, unpackStroke } from './shape.js';
import { Actor, ownerOf } from './actor.js';
import { Effects } from './fx.js';
import { Bots } from './bots.js';
import { CEILING, FLOOR, WALL, buried } from './walker.js';
import { playAt, sfx } from './audio.js';

const FOV = 72; // 105° across on a wide screen
const RED = '#ff2a22';
const BLUE = '#2f7bff';
const GREEN = '#35d06a';

const len = (v) => Math.hypot(v[0], v[1], v[2]);
const V3 = new THREE.Vector3();

export class Game {
  /** on: { phase, toast, feed, chat, points, lost, caught, sample } called when something happens. */
  constructor(holder, on) {
    this.on = on;
    const r = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'high-performance' });
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.9;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;
    holder.append(r.domElement);
    this.renderer = r;
    this.canvas = r.domElement;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#000000');
    this.scene.environment = makeEnvironment(r);
    this.over = new THREE.Scene(); // drawn on top of everything: bodies seen through walls
    this.over.environment = this.scene.environment;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.04, 90);
    this.scene.add(this.camera);
    this.gunView = firstPersonGun();
    this.gunView.rotation.y = Math.PI;
    this.camera.add(this.gunView);
    this.gunView.visible = false;
    const sun = new THREE.DirectionalLight('#fff4e4', 0.35);
    sun.castShadow = true;
    const side = LOW ? 1024 : 2048;
    sun.shadow.mapSize.set(side, side);
    Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 30 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    // the ring you see while holding on to a wall
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.011, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#ff5a24', transparent: true, opacity: 0.9, toneMapped: false }),
    );
    this.ring.visible = false;
    this.scene.add(this.ring);

    this.fx = new Effects(this.scene);
    this.debris = new Debris(this.scene);
    this.stages = {};
    this.actors = new Map();
    this.s = M.newMatch({});
    this.bots = new Bots(this);
    this.me = 'me';
    this.host = true;
    this.net = null;
    this.time = 0;
    this.place = 'start';
    this.playing = false; // false: the home screen, with the start room behind it
    this.input = {
      x: 0,
      z: 0,
      run: false,
      up: false,
      down: false,
      jump: false,
      off: false,
      turn: 0,
      hold: false,
    };
    this.yaw = 0;
    this.pitch = -0.1;
    this.zoom = 2.7;
    this.resetView();
    this.quality = 1;
    this.slow = 0;
    this.out = []; // my strokes not sent yet
    this.clock = { net: 0, sync: 0, watch: 0, bury: 0 };
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  /* ---------- places ---------- */

  stage(place) {
    if (place === 'map') return this.stages.map;
    if (!this.stages[place]) this.stages[place] = this.readyStage(new Stage(buildMap(place, 1)));
    return this.stages[place];
  }
  readyStage(stage) {
    const { world, map } = stage;
    world.buildNav();
    world.walk = world.reachable(map.hide);
    if (map.id === 'start') world.walk = world.walk.filter((n) => n.y < 0.3);
    return stage;
  }
  worldOf(place) {
    return this.stage(place)?.world;
  }
  /** The world of the map being played. */
  get world() {
    return this.stages.map?.world;
  }
  loadMap(id, seed) {
    const key = `${id}/${seed}`;
    if (this.mapKey === key) return;
    if (this.drawn && this.drawn === this.stages.map) this.drawn = null;
    this.stages.map?.dispose();
    this.stages.map = null;
    this.stages.map = this.readyStage(new Stage(buildMap(id, seed)));
    this.mapKey = key;
  }
  show(place) {
    const stage = this.stage(place);
    if (!stage || this.drawn === stage) return;
    this.drawn?.group.removeFromParent();
    this.drawn = stage;
    stage.use();
    this.scene.add(stage.group);
    this.fx.clear();
    this.debris.clear();
  }

  /** Where the camera has to be for the phase we are in. */
  viewPlace() {
    const { phase } = this.s;
    if (phase === 'show') return 'gallery';
    if (phase === 'search' || phase === 'answer') return 'map';
    if (phase === 'hide') return this.role() === 'hunter' ? 'start' : 'map';
    return 'start';
  }
  /** Where somebody's body is. */
  placeOf(id) {
    const { phase } = this.s;
    if (phase === 'search' || phase === 'answer' || phase === 'show') return 'map';
    if (phase === 'hide') return this.s.role[ownerOf(id)] === 'hunter' ? 'start' : 'map';
    return 'start';
  }

  /* ---------- who is here ---------- */

  role(id = this.me) {
    return this.s.role[id] || '';
  }
  get mine() {
    return this.actors.get(this.me);
  }
  /** Am I in the round with a body I can move? */
  get active() {
    const { phase } = this.s;
    if (phase === 'lobby' || phase === 'select') return true;
    if (phase === 'hide') return !!this.role();
    if (phase === 'search')
      return this.role() === 'hunter' || (this.role() === 'hider' && this.s.rules.mode !== 'chicken');
    return false;
  }
  get humans() {
    return [...this.actors.values()].filter((a) => a.kind === 'player' && !a.bot).map((a) => a.id);
  }
  get players() {
    return [...this.actors.values()].filter((a) => a.kind === 'player');
  }

  addActor(id, opt) {
    this.actors.get(id)?.dispose();
    const a = new Actor(id, opt);
    a.avatar.mine = id === this.me;
    a.place = this.placeOf(id);
    this.scene.add(a.avatar.root);
    this.actors.set(id, a);
    return a;
  }
  dropActor(id) {
    const a = this.actors.get(id);
    if (!a) return;
    a.dispose();
    this.actors.delete(id);
    this.bots.brains.delete(id);
  }
  nameOf(id) {
    return this.actors.get(ownerOf(id))?.name || this.names?.[ownerOf(id)] || 'Someone';
  }

  /** Puts people next to each other around a place. */
  spawn(a, place, at, yaw = 0) {
    const world = this.worldOf(place);
    const ids = this.players.map((o) => o.id).sort();
    const i = Math.max(0, ids.indexOf(a.owner));
    const an = i * 2.4;
    const far = i ? 0.55 + 0.28 * Math.sqrt(i) : 0;
    const p = [at[0] + Math.sin(an) * far, at[1], at[2] + Math.cos(an) * far];
    world.push(p, 0.24, 1.4, 0.3);
    const f = world.floor(p[0], p[2], p[1] + 0.2, 0.14, 0.3);
    if (f > -50) p[1] = f;
    a.place = place;
    a.setPose(0);
    a.put(p, yaw || an);
  }

  /** The way to look from my place: far ahead, and with room for the camera behind me. */
  openYaw() {
    const a = this.mine;
    const world = a && this.worldOf(a.place);
    if (!world) return 0;
    const o = [a.pos[0], a.pos[1] + 1.25, a.pos[2]];
    let best = 0;
    let top = -1;
    for (let i = 0; i < 16; i++) {
      const yaw = (i * Math.PI) / 8;
      const d = [-Math.sin(yaw), 0, -Math.cos(yaw)];
      const ahead = Math.min(9, world.cast(o, d, 9)?.t ?? 9);
      const back = d.map((v) => -v);
      const behind = Math.min(2.6, world.cast(o, back, 2.6)?.t ?? 2.6);
      const v = ahead + behind * 1.6;
      if (v > top + 0.2) {
        top = v;
        best = yaw;
      }
    }
    a.avatar.yaw = best + Math.PI;
    return best;
  }

  /* ---------- starting and leaving ---------- */

  /** The live picture behind the home screen: a few white bodies in the start room. */
  backdrop() {
    this.leave();
    this.playing = false;
    this.s = M.newMatch({});
    const cast = [
      ['wave', 8.2, 7.4, 0.3],
      ['stand', 10.2, 8.8, 0.1],
      ['cross', 13.2, 8.2, -0.5],
      ['tpose', 6.4, 9.8, 0.9],
      ['split', 11.6, 6.2, 0.4],
    ];
    cast.forEach(([pose, x, z, yaw], i) => {
      const a = this.addActor(`h${i}`, { type: i === 3 ? 'plump' : i === 2 ? 'cube' : 'standard' });
      a.setPose(POSES.findIndex((p) => p.id === pose));
      a.put([x, 0, z], yaw);
    });
    this.place = 'start';
    this.show('start');
  }

  /** Alone with bots, or (with a net that has just said welcome) in an online room. */
  enter({ name, type, size, rules, net = null }) {
    this.leave();
    this.playing = true;
    this.net = net;
    this.me = net ? net.id : 'me';
    this.host = net ? net.isHost : true;
    this.s = M.newMatch(rules);
    this.names = {};
    this.place = 'start';
    const a = this.addActor(this.me, { name, type, size });
    this.spawn(a, 'start', this.stage('start').map.hide, Math.PI);
    if (net) {
      for (const [id, n] of net.peers) this.greet(id, n);
      this.sayHello();
    }
    if (this.host) this.fillBots();
    this.resetView();
    this.yaw = 0;
    this.phaseChanged('');
  }

  leave() {
    this.net?.disconnect();
    this.net = null;
    for (const id of [...this.actors.keys()]) this.dropActor(id);
    this.fx.clear();
    this.debris.clear();
    this.bots.reset();
    this.out = [];
    uni.uDim.value = 1;
    this.paintMode = false;
  }

  resetView() {
    this.view = 'body'; // body | free | watch
    this.third = false; // hunters: seen from behind
    this.locked = false; // Rotation Lock
    this.paintMode = false;
    this.names2 = true;
    this.xray = false;
    this.watching = '';
    this.eye = [11, 2, 11];
    this.orbit = { yaw: 0, pitch: 0.1, dist: 2 };
    this.kick = 0;
    this.buriedFor = 0;
    this.nextShot = 0;
    this.nextTaunt = 0;
    this.nextClone = 0;
    this.clones = 0;
  }

  /* ---------- the host's work ---------- */

  setRules(change) {
    if (!this.host || this.s.phase !== 'lobby') return;
    this.s.rules = cleanRules({ ...this.s.rules, ...change });
    for (const a of this.players)
      if (a.avatar.size < 1 && !this.s.rules.petit) this.reshape(a, a.avatar.type, 1);
    this.fillBots();
    this.sync();
    this.on.phase();
  }

  /** As many bots as the room is set to, as far as there is room for them. */
  fillBots() {
    const bots = this.players.filter((a) => a.bot);
    const want = Math.min(this.s.rules.bots, MAX_PLAYERS - this.humans.length);
    const used = new Set(this.players.map((a) => a.name));
    for (const a of bots.slice(want)) this.dropActor(a.id);
    const free = shuffle(BOT_NAMES).filter((n) => !used.has(n));
    for (let i = bots.length, k = 0; i < want; i++) {
      while (this.actors.has(`b${k}`)) k++;
      const type =
        Math.random() < 0.6 ? 'standard' : BODY_TYPES[Math.floor(Math.random() * BODY_TYPES.length)].id;
      const size = Math.random() < 0.85 ? 1 : this.s.rules.petit && Math.random() < 0.5 ? 0.5 : 1.4;
      const a = this.addActor(`b${k}`, { name: free.pop() || `Bot ${k + 1}`, type, size, bot: true });
      const n = this.stage('start').world.walk;
      a.put(((q) => [q.x, q.y, q.z])(n[Math.floor(Math.random() * n.length)]), Math.random() * 6);
    }
    this.sendBots();
  }
  sendBots(to = null) {
    const l = this.players.filter((a) => a.bot).map((a) => [a.id, a.name, a.avatar.type, a.avatar.size]);
    this.send({ t: 'bots', l }, to);
  }

  start() {
    if (!this.host) return false;
    const ids = this.players.map((a) => a.id);
    if (!M.begin(this.s, ids)) {
      this.on.toast('You need at least one more player or a bot.');
      return false;
    }
    this.sync();
    this.phaseChanged('lobby');
    return true;
  }

  /** Who stands on the red circle. */
  volunteers() {
    return this.players
      .filter((a) => Math.hypot(a.pos[0] - HUNT_CIRCLE.x, a.pos[2] - HUNT_CIRCLE.z) < HUNT_CIRCLE.r)
      .map((a) => a.id);
  }

  sync(to = null) {
    if (this.net && this.host) this.send({ t: 'match', s: this.s }, to);
  }

  hostStep(dt) {
    const { s } = this;
    this.bots.update(dt);
    if (s.phase === 'lobby') return;
    s.left = Math.max(0, s.left - dt);
    this.clock.watch += dt;
    if (s.phase === 'search' && this.clock.watch >= 0.25) {
      this.watch(this.clock.watch);
      this.clock.watch = 0;
    }
    const was = s.phase;
    const turn = s.turn;
    if (was === 'search') M.settle(s);
    else if (s.left <= 0) {
      const ids = this.players.map((a) => a.id);
      M.advance(s, ids, this.volunteers());
    }
    if (s.phase !== was || s.turn !== turn) {
      this.sync();
      this.phaseChanged(was);
    }
  }

  /** Missed-Spot points: for everyone hidden that a hunter has in front of them. */
  watch(dt) {
    const { s } = this;
    for (const h of M.huntersOf(s)) {
      const a = this.actors.get(h);
      if (!a) continue;
      const eye = a.eye();
      const look = [
        Math.sin(a.avatar.yaw) * Math.cos(a.aim),
        Math.sin(a.aim),
        Math.cos(a.avatar.yaw) * Math.cos(a.aim),
      ];
      for (const t of this.targets(h)) {
        const c = t.avatar.center();
        const d = [c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]];
        const dist = len(d);
        if (dist > 18 || (d[0] * look[0] + d[1] * look[1] + d[2] * look[2]) / dist < 0.64) continue;
        const rate = missedRate({ dist, moving: t.moving, clone: t.kind === 'clone', size: t.avatar.size });
        if (!rate || !this.world.sees(eye, c, 0.4)) continue;
        s.points[t.owner] = (s.points[t.owner] || 0) + rate * dt * (s.rules.mode === 'chicken' ? 5 : 1);
      }
    }
  }

  /** Bodies a hunter could still shoot. */
  targets(by) {
    const { s } = this;
    const ids = new Set(M.hiddenBodies(s));
    return [...this.actors.values()].filter((a) => {
      if (a.hidden || a.place !== 'map' || a.owner === by || !ids.has(a.owner)) return false;
      return M.isSolo(s) ? a.kind !== 'player' : true;
    });
  }

  /* ---------- phases ---------- */

  phaseChanged(was) {
    const { s } = this;
    const { phase } = s;
    const hold = this.input.hold;
    Object.assign(this.input, { jump: false, off: false, hold: hold && phase !== 'show' });
    if (this.host) this.bots.reset();
    if (was === 'hide') this.leaveBodies();
    if (phase === 'lobby' && was) this.backToRoom();
    if (phase === 'load') this.load();
    if (phase === 'hide') this.beginHide();
    if (phase === 'show') this.beginShow();
    if (phase === 'search') this.beginSearch();
    if (phase === 'answer') this.beginAnswer();
    if (phase !== 'load') {
      for (const a of this.actors.values()) if (!a.lent) a.place = this.placeOf(a.id);
      this.place = this.viewPlace();
      if (this.place !== 'map' || this.stages.map) this.show(this.place);
    }
    this.on.phase(was);
  }

  /** The map is built while the black screen is up. */
  load() {
    const { s } = this;
    this.resetView();
    for (const [id, a] of this.actors) if (a.kind !== 'player') this.dropActor(id);
    this.on.loading(true, () => {
      this.loadMap(s.map, s.seed);
      for (const a of this.players) {
        a.avatar.wipe();
        a.arm(false);
        a.hidden = false;
      }
      this.out = [];
      this.on.loading(false);
      if (!this.net && s.phase === 'load') s.left = Math.min(s.left, 0.4); // nobody to wait for
    });
  }
  needMap() {
    if (this.s.map && this.mapKey !== `${this.s.map}/${this.s.seed}`) this.loadMap(this.s.map, this.s.seed);
  }

  beginHide() {
    this.needMap();
    const { map } = this.stages.map;
    for (const a of this.players) {
      const r = this.s.role[a.id];
      a.hidden = !r;
      if (r === 'hider') this.spawn(a, 'map', map.hide);
      else if (r === 'hunter') this.spawn(a, 'start', this.stage('start').map.hide);
    }
    this.yaw = this.role() === 'hider' ? this.openYaw() : 0;
    this.pitch = -0.12;
    if (this.role() === 'hunter') sfx.countdown(1);
    else sfx.countdown(0);
    if (!this.role()) this.look('free');
  }

  /** Double and Chicken: the painted bodies stay where they are, and everyone gets a fresh one to hunt with. */
  leaveBodies() {
    this.flush(true);
    if (!M.isSolo(this.s)) return;
    for (const a of this.players) {
      if (!this.s.role[a.id]) continue;
      this.leaveBody(a);
      a.avatar.wipe();
    }
  }
  leaveBody(a, hidden = false) {
    const t = this.addActor(`${a.id}#`, {
      name: a.name,
      type: a.avatar.type,
      size: a.avatar.size,
      kind: 'statue',
    });
    t.avatar.copyPaint(a.avatar);
    this.sameStand(t, a);
    t.hidden = hidden;
    return t;
  }
  sameStand(t, a) {
    t.setPose(a.avatar.pose);
    const w = a.walker;
    t.place = 'map';
    t.walker.place(w.p);
    t.walker.on = w.on;
    t.walker.n = [...w.n];
    t.avatar.yaw = a.avatar.yaw;
    t.avatar.pitch = a.avatar.pitch;
    t.avatar.ceiling = a.avatar.ceiling;
    t.avatar.snap();
  }

  /** Reverse Chicken Race: one disguise on the plinth. */
  beginShow() {
    this.dropActor('show#');
    const src = this.actors.get(`${this.s.target}#`);
    if (!src) return;
    const t = this.addActor('show#', { type: src.avatar.type, size: src.avatar.size, kind: 'statue' });
    t.avatar.copyPaint(src.avatar);
    t.setPose(src.avatar.pose);
    t.lent = true;
    t.place = 'gallery';
    t.put([PLINTH.x, PLINTH.y, PLINTH.z], 0);
    t.avatar.pitch = 0;
    this.paintMode = false;
    this.input.hold = false;
    sfx.countdown(1);
  }

  beginSearch() {
    this.needMap();
    this.dropActor('show#');
    const { map } = this.stages.map;
    for (const a of this.players) {
      const r = this.s.role[a.id];
      if (r === 'hunter') {
        this.spawn(a, 'map', map.hunt);
        a.arm(true);
        a.hidden = false;
      } else if (r === 'hider' && M.isSolo(this.s)) a.hidden = true;
      else if (!r) a.hidden = true;
    }
    sfx.horn();
    this.third = false;
    this.locked = false;
    this.nextShot = this.time + 0.6;
    if (this.role() === 'hunter') {
      this.paintMode = false;
      this.view = 'body';
      this.yaw = this.openYaw();
      this.pitch = 0;
    } else if (!this.role() || M.isSolo(this.s)) this.look('free');
  }

  beginAnswer() {
    this.needMap();
    this.paintMode = false;
    const { s } = this;
    for (const a of this.actors.values()) {
      if (a.kind === 'statue') a.hidden = false;
      if (a.kind === 'player' && s.role[a.id] === 'out') a.hidden = true;
      if (a.kind === 'player' && M.isSolo(s) && s.role[a.id] === 'hider') a.hidden = true;
      if (a.kind === 'clone') a.hidden = false;
    }
    this.look(this.role() === 'hunter' || !this.role() ? 'free' : 'watch');
    sfx.win();
    this.on.over?.();
  }

  /** Every hidden body, for the answer: [{ actor, found }]. */
  answers() {
    const { s } = this;
    const list = [];
    for (const a of this.actors.values()) {
      if (a.place !== 'map' || a.hidden || a.lent) continue;
      if (a.kind === 'statue') list.push({ actor: a, found: !!s.found[a.owner] });
      else if (a.kind === 'clone') list.push({ actor: a, found: !!s.found[a.owner] });
      else if (s.role[a.id] === 'hider' && !M.isSolo(s)) list.push({ actor: a, found: false });
    }
    return list;
  }

  backToRoom() {
    for (const [id, a] of this.actors) if (a.kind !== 'player') this.dropActor(id);
    uni.uDim.value = 1;
    for (const a of this.players) {
      a.arm(false);
      a.hidden = false;
      a.avatar.reveal(null);
      a.avatar.wipe();
      this.spawn(a, 'start', this.stage('start').map.hide, Math.PI);
    }
    this.out = [];
    this.resetView();
    this.yaw = 0;
    if (this.host) this.fillBots();
  }

  /* ---------- things people do ---------- */

  setPose(i) {
    const a = this.mine;
    if (!a || !this.active) return;
    a.setPose(i);
    a.avatar.pitch = 0;
    if (this.paintMode) this.setPaint(false);
    sfx.pose();
  }

  /** Paint mode on or off. */
  setPaint(on) {
    const a = this.mine;
    if (on && (!this.active || !a || a.hidden || a.walker.air || this.role() === 'out')) return false;
    if (on === this.paintMode) return on;
    this.paintMode = on;
    if (on) {
      this.view = 'body';
      this.orbit = { yaw: this.yaw, pitch: clamp(-this.pitch, -0.6, 1.2), dist: 1.15 + a.avatar.k * 0.62 };
      if (this.role() === 'hunter' && !this.third) this.orbit.yaw = this.yaw + Math.PI;
    } else {
      this.yaw = this.orbit.yaw;
      this.pitch = clamp(-this.orbit.pitch, -1.3, 1.3);
      this.flat(false);
    }
    return on;
  }
  /** V in paint mode: the body without shadows on it, to judge a colour. */
  flat(on = !this.noShade) {
    this.noShade = on;
    const m = this.mine?.avatar.mesh;
    if (m) m.receiveShadow = !on;
    return on;
  }

  paint(a, stroke) {
    if (!a.avatar.stroke(stroke)) return 0;
    if (a.id === this.me) this.out.push(packStroke(stroke));
    else if (this.host) (a.out ||= []).push(packStroke(stroke));
    return 1;
  }
  /** Sends the strokes made since the last time. */
  flush(late = false) {
    if (!this.net) {
      this.out = [];
      for (const a of this.actors.values()) a.out = null;
      return;
    }
    const each = (id, l) => {
      for (let i = 0; i < l.length; i += 700)
        this.send({ t: 's', id, l: l.slice(i, i + 700), h: late ? 1 : 0 });
    };
    if (this.out.length) each(this.me, this.out);
    this.out = [];
    if (this.host)
      for (const a of this.actors.values())
        if (a.out?.length) {
          each(a.id, a.out);
          a.out = null;
        }
  }
  wipe() {
    this.mine.avatar.wipe();
    this.out = [];
    this.send({ t: 'wipe' });
  }

  /** What color is under a point of the screen: bodies first, then the room. */
  sample(x, y) {
    const { o, d } = this.ray(x, y);
    const far = this.drawn.look(o, d, 40);
    let best = far ? { t: far.t, rgb: far.rgb, rough: far.rough, metal: far.metal, glow: far.glow } : null;
    for (const a of this.actors.values()) {
      if (!a.avatar.root.visible) continue;
      const c = a.avatar.center();
      if (!nearRay(o, d, c, 1.2 * a.avatar.k)) continue;
      const q = a.avatar.touch(o, d);
      if (q && (!best || q.t < best.t)) best = { t: q.t, ...a.avatar.paintAt(0, q.uv) };
    }
    return best;
  }
  ray(x, y) {
    const c = this.camera;
    c.updateMatrixWorld();
    const p = V3.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(c);
    const o = c.position.toArray();
    const d = [p.x - o[0], p.y - o[1], p.z - o[2]];
    const l = len(d);
    return { o, d: d.map((v) => v / l) };
  }

  clone() {
    const a = this.mine;
    const { s } = this;
    if (this.role() !== 'hider' || M.isSolo(s) || !['hide', 'search'].includes(s.phase)) return false;
    if (this.clones >= MAX_CLONES || this.time < this.nextClone || a.walker.air) return false;
    this.nextClone = this.time + CLONE_DELAY;
    const k = this.actors.has(`${this.me}~0`) ? 1 : 0;
    this.flush();
    this.makeClone(this.me, k);
    this.clones++;
    this.send({ t: 'clone', k, p: a.pack() });
    sfx.clone();
    return true;
  }
  makeClone(id, k, pack = null) {
    const a = this.actors.get(id);
    if (!a) return;
    if (pack) a.unpack(pack);
    const t = this.addActor(`${id}~${k}`, {
      name: a.name,
      type: a.avatar.type,
      size: a.avatar.size,
      kind: 'clone',
    });
    t.avatar.copyPaint(a.avatar);
    if (pack) {
      // exactly where the owner made it, not where we see the owner now
      t.place = 'map';
      t.unpack(pack);
      t.net = null;
      t.avatar.pitch = pack[4];
      t.avatar.snap();
    } else this.sameStand(t, a);
  }
  clearClones(id = this.me) {
    for (let k = 0; k < MAX_CLONES; k++) this.dropActor(`${id}~${k}`);
    if (id !== this.me) return;
    if (this.clones) sfx.click();
    this.clones = 0;
    this.send({ t: 'unclone' });
  }

  taunt(id = this.me) {
    if (id === this.me) {
      if (this.time < this.nextTaunt || !this.active || this.s.phase === 'lobby') return false;
      if (this.role() !== 'hider' && this.s.phase === 'search') return false;
      this.nextTaunt = this.time + TAUNT_DELAY;
    }
    this.send({ t: 'taunt', id });
    this.whistled(id);
    return true;
  }
  whistled(id) {
    const a = this.actors.get(M.isSolo(this.s) && this.actors.has(`${id}#`) ? `${id}#` : id);
    if (!a) return;
    if (a.place === this.place) this.sound('whistle', a.pos, 26);
    if (this.host && this.s.phase === 'search') this.bots.hear(a.pos);
  }

  /** A sound from a place in the room. */
  sound(name, p, reach = 20, ...args) {
    const c = this.camera.position;
    const d = [p[0] - c.x, p[1] - c.y, p[2] - c.z];
    const l = len(d);
    V3.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const pan = l > 0.5 ? (d[0] * V3.x + d[1] * V3.y + d[2] * V3.z) / l : 0;
    playAt(name, clamp(1 - l / reach, 0, 1) ** 1.4, pan * 0.8, ...args);
  }

  fire() {
    const a = this.mine;
    if (this.role() !== 'hunter' || this.s.phase !== 'search' || this.paintMode || this.view !== 'body')
      return;
    if (this.time < this.nextShot) return;
    if (this.s.rules.ammo && (this.s.shells[this.me] ?? this.s.rules.ammo) <= 0) {
      sfx.miss();
      return;
    }
    this.nextShot = this.time + FIRE_DELAY;
    this.kick = 1;
    const { o, d } = this.ray(0.5, 0.5);
    this.shoot(a, this.third ? this.eyeOnLine(a, o, d) : o, d);
  }
  /** From behind: the shot starts level with the body, not at the camera. */
  eyeOnLine(a, o, d) {
    const c = a.avatar.center();
    const t = Math.max(0, (c[0] - o[0]) * d[0] + (c[1] - o[1]) * d[1] + (c[2] - o[2]) * d[2]);
    return o.map((v, i) => v + d[i] * t);
  }

  /** Fires for one of my actors (me, or a bot when hosting). Returns the id of the body that was hit. */
  shoot(a, o, d) {
    a.shotAt = this.time;
    const wall = this.world.cast(o, d, 60);
    let far = wall ? wall.t : 40;
    let hit = null;
    for (const t of this.targets(a.id)) {
      const c = t.avatar.center();
      if (!nearRay(o, d, c, 1.25 * t.avatar.k)) continue;
      const q = this.touch(t, o, d);
      if (q !== null && q < far + 0.03) {
        far = q;
        hit = t;
      }
    }
    const end = o.map((v, i) => v + d[i] * far);
    this.shotSeen(a, end, d, !!hit);
    this.send({ t: 'fire', id: a.id, e: end.map((v) => Math.round(v * 100) / 100), h: hit ? hit.id : 0 });
    if (this.host) this.judge(a.id, hit);
    return hit ? hit.id : null;
  }
  touch(t, o, d) {
    if (t.avatar.root.visible) {
      if (this.time - (this.drawnAt ?? -9) > 0.25) t.draw(9); // nothing was drawn lately (page in the background)
      const q = t.avatar.touch(o, d);
      return q ? q.t : null;
    }
    // not drawn here: the points of its skin will do
    let best = null;
    for (const q of t.avatar.points(1)) {
      const w = q.p.map((v, i) => v - o[i]);
      const k = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
      if (k < 0 || (best !== null && k > best)) continue;
      if (len(w.map((v, i) => v - d[i] * k)) < 0.045 * t.avatar.k) best = k;
    }
    return best;
  }
  shotSeen(a, end, d, hit) {
    if (a.place !== this.place) return;
    let from;
    if (a.id === this.me && !this.third) {
      this.gunView.updateWorldMatrix(true, false);
      from = this.gunView.localToWorld(V3.set(0, 0.04, 0.66)).toArray();
    } else {
      a.avatar.root.updateMatrixWorld(true);
      const g = a.avatar.gun;
      from = g ? g.localToWorld(V3.set(0, 0.04, 0.64)).toArray() : a.eye();
    }
    this.fx.shot(
      from,
      end,
      d.map((v) => -v),
      hit,
    );
    if (a.id === this.me) sfx.shotgun();
    else this.sound('shotgun', a.pos, 30);
  }

  /** Host: what a shot does to the round. */
  judge(by, hit) {
    const { s } = this;
    if (s.phase !== 'search') return;
    const owner = hit?.owner;
    const what = hit ? M.caught(s, by, owner) : null;
    const near =
      !hit &&
      this.targets(by).some(
        (t) => t.moving && this.world.sees(this.actors.get(by).eye(), t.avatar.center(), 0.4),
      );
    M.fired(s, by, { hit: !!what, fleeing: near });
    if (what) {
      this.send({ t: 'out', id: hit.id, by });
      this.wasCaught(hit.id, by);
    }
    this.sync();
  }

  /** Everybody: a body was found and falls apart. */
  wasCaught(id, by) {
    const t = this.actors.get(id);
    const owner = ownerOf(id);
    const a = this.actors.get(owner);
    if (t && t.place === this.place) {
      this.debris.burst(t.avatar);
      this.sound('ko', t.pos, 40);
    }
    this.on.feed(by, owner, id);
    if (M.isSolo(this.s)) {
      if (t) t.hidden = true; // back for the answer
    } else if (a) {
      if (!this.actors.has(`${owner}#`)) this.leaveBody(a, true);
      a.hidden = true;
      for (let k = 0; k < MAX_CLONES; k++) this.dropActor(`${owner}~${k}`);
      if (this.s.rules.mode === 'infection') {
        a.hidden = false;
        a.avatar.wipe();
        this.spawn(a, 'map', this.stages.map.map.hunt);
        a.arm(true);
      }
      if (owner === this.me) {
        this.paintMode = false;
        this.locked = false;
        this.out = [];
        this.clones = 0;
        if (this.s.rules.mode === 'infection') {
          this.view = 'body';
          this.nextShot = this.time + 1.5;
        } else this.look('watch', by);
      }
    }
    if (owner === this.me) this.on.caught(by);
    if (by === this.me) sfx.catch();
  }

  vote() {
    if (this.voted === `${this.s.round}${this.s.half}${this.s.phase}`) return;
    this.voted = `${this.s.round}${this.s.half}${this.s.phase}`;
    if (this.host) this.voteFrom(this.me);
    else this.send({ t: 'vote' });
  }
  voteFrom(id) {
    // in the hiding phase only the ones hiding decide, together with everyone waiting
    M.vote(this.s, id, this.humans);
    this.sync();
  }
  like(id = this.lookedAt()) {
    const to = id && ownerOf(id);
    if (!to || to === this.me || this.s.phase !== 'answer' || this.s.liked[this.me]) return false;
    if (this.host) {
      M.like(this.s, this.me, to);
      this.sync();
    } else {
      this.send({ t: 'like', to });
      this.s.liked[this.me] = to;
    }
    sfx.like();
    this.on.toast(`You like ${this.nameOf(to)}'s hiding spot 👍`);
    return true;
  }
  /** The hidden body in the middle of the screen (or the one being watched). */
  lookedAt() {
    if (this.view === 'watch') return this.watching;
    const { o, d } = this.ray(0.5, 0.5);
    let best = null;
    for (const { actor } of this.answers()) {
      const c = actor.avatar.center();
      const w = c.map((v, i) => v - o[i]);
      const k = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
      if (k < 0) continue;
      const off = len(w.map((v, i) => v - d[i] * k)) / (0.5 + k * 0.05);
      if (off < 1 && (!best || off < best.off)) best = { off, id: actor.id };
    }
    return best?.id || '';
  }

  say(text) {
    const x = cleanChat(text);
    if (!x) return;
    this.send({ t: 'chat', x });
    this.on.chat(this.me, x);
  }

  /** Another body shape (only between rounds). */
  reshape(a, type, size) {
    if (!BODY_TYPES.some((b) => b.id === type)) type = 'standard';
    if (!SIZES.some((b) => b.id === size)) size = 1;
    if (size < 1 && !this.s.rules.petit) size = 1;
    if (a.avatar.type === type && a.avatar.size === size) return;
    a.avatar.setBody(type, size);
    a.arm(a.gun);
    if (a.id === this.me) this.sayHello();
  }

  /* ---------- cameras for those who only watch ---------- */

  /** view: 'body', 'free' or 'watch'. */
  look(view, id = '') {
    if (view === 'free' && this.view !== 'free') {
      this.eye = this.camera.position.toArray();
      const inside = this.stages.map && this.place === 'map';
      if (!inside || !Number.isFinite(this.eye[0])) this.eye = [...(this.stages.map?.map.hunt || [11, 0, 9])];
      this.eye[1] = Math.max(this.eye[1], 1.4);
    }
    this.view = view;
    if (view === 'watch') {
      this.watching = id || this.watching;
      if (!this.watchable().includes(this.watching)) this.watching = this.watchable()[0] || '';
      if (!this.watching) this.view = 'free';
      this.orbit = { yaw: this.yaw, pitch: 0.25, dist: 2.6 };
    }
  }
  watchable() {
    const { s } = this;
    if (s.phase === 'answer')
      return this.answers()
        .filter((q) => q.actor.kind !== 'clone')
        .map((q) => q.actor.id);
    return this.players.filter((a) => a.place === 'map' && !a.hidden && a.id !== this.me).map((a) => a.id);
  }
  watchNext(step) {
    const l = this.watchable();
    if (!l.length) return;
    const i = l.indexOf(this.watching);
    this.look('watch', l[(i + step + l.length) % l.length]);
  }
  /** 5: leaves the body for a look around, and comes back. */
  freeCam() {
    if (this.paintMode) return;
    if (this.view === 'free') this.look(this.canBody() ? 'body' : 'watch');
    else this.look('free');
  }
  canBody() {
    return this.active && !!this.mine && !this.mine.hidden;
  }

  /** The mouse, stick or finger turns the view. dx, dy in radians. */
  turn(dx, dy) {
    const a = this.mine;
    if (this.paintMode || this.view === 'watch') {
      this.orbit.yaw -= dx;
      this.orbit.pitch = clamp(this.orbit.pitch + dy, -1.35, 1.45);
      return;
    }
    if (this.input.hold && this.view === 'body' && a && this.role() !== 'hunter') {
      // holding on to the body: it turns, not the camera
      a.avatar.yaw += dx;
      if (a.avatar.pose || a.walker.on) a.avatar.pitch = clamp(a.avatar.pitch + dy, -1.57, 1.57);
      return;
    }
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -1.5, 1.5);
  }

  /* ---------- one frame ---------- */

  step(dt) {
    this.time += dt;
    if (!this.playing) return;
    if (this.host) this.hostStep(dt);
    else if (this.s.phase !== 'lobby') this.s.left = Math.max(0, this.s.left - dt);
    this.control(dt);
    for (const a of this.actors.values())
      if (a.id !== this.me && a.kind === 'player' && !(this.host && a.bot)) a.follow(dt);
    this.selfCheck(dt);
    this.talk(dt);
  }

  control(dt) {
    const a = this.mine;
    const i = this.input;
    const jump = i.jump;
    const off = i.off;
    i.jump = false;
    i.off = false;
    if (!a) return;
    if (this.view === 'free') {
      const { yaw, pitch } = this;
      const sp = (i.run ? 9 : 4.5) * dt;
      const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
      const r = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const st = this.stage(this.place);
      for (let k = 0; k < 3; k++) {
        const up = k === 1 ? (i.up ? 1 : 0) - (i.down ? 1 : 0) : 0;
        const v = this.eye[k] + (f[k] * i.z + r[k] * i.x + up) * sp;
        this.eye[k] = st ? clamp(v, st.map.lo[k] + 0.7, st.map.hi[k] - 0.7) : v;
      }
    }
    if (!this.active || a.hidden) {
      a.speed = 0;
      return;
    }
    const hunter = this.role() === 'hunter' && this.s.phase === 'search';
    const world = this.worldOf(a.place);
    const free = this.view === 'body' && !this.paintMode;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    let [ix, iz] = free ? [i.x, i.z] : [0, 0];
    const held = free && i.hold && !hunter;
    if (held) {
      a.avatar.yaw -= ix * dt * 2.2; // turning on the spot
      ix = 0;
    }
    if (free && i.turn && !hunter) a.avatar.yaw -= i.turn * dt * 2.2;
    const x = c * ix - s * iz;
    const z = -s * ix - c * iz;
    const l = Math.hypot(x, z);
    const w = a.walker;
    const before = w.on;
    a.run = free && i.run && l > 0.1;
    const pose = a.avatar.pose;
    w.step(
      dt,
      world,
      {
        x: l > 1 ? x / l : x,
        z: l > 1 ? z / l : z,
        run: a.run && !pose,
        jump: free && jump,
        up: free && i.up,
        down: free && i.down,
        off: free && off,
      },
      a.body,
      pose && w.on === FLOOR ? 0.6 : 1,
    );
    a.speed = w.speed;
    a.avatar.ceiling = w.on === CEILING;
    if (w.on !== before) {
      if (before === FLOOR && w.on === WALL) {
        if (!this.locked) a.avatar.yaw = Math.atan2(-w.n[0], -w.n[2]);
        sfx.pose();
      }
      if (w.on === FLOOR) a.avatar.pitch = 0;
    }
    if (free && jump && w.air && w.v[1] > 5) sfx.jump();
    if (hunter) {
      a.avatar.yaw = this.yaw + Math.PI;
      a.aim = this.pitch;
    } else if (l > 0.15 && !this.locked && !held && w.on !== WALL)
      a.avatar.yaw += angleDiff(a.avatar.yaw, Math.atan2(x, z)) * (1 - Math.exp(-dt * 12));
    this.steps(a, dt);
  }

  /** Footsteps you can hear, louder when running. */
  steps(a, dt) {
    if (a.speed < 1 || a.walker.on || a.walker.air || a.walker.crouch) return;
    a.stride = (a.stride || 0) + a.speed * dt;
    if (a.stride < 1.35) return;
    a.stride = 0;
    if (a.id === this.me) playAt('step', a.run ? 0.5 : 0.25);
    else if (a.place === this.place && !a.hidden) this.sound('step', a.pos, a.run ? 14 : 8);
  }

  /** Too deep in a wall gives you away; forced taunts; the tick of points. */
  selfCheck(dt) {
    const a = this.mine;
    const { s } = this;
    for (const o of this.actors.values()) if (o.kind === 'player' && o.id !== this.me) this.steps(o, dt);
    const hiding = this.role() === 'hider' && (s.phase === 'hide' || s.phase === 'search') && a && !a.hidden;
    this.clock.bury += dt;
    if (this.clock.bury > 0.5) {
      const deep = hiding && buried(this.world, a.avatar.points(4)) > BURIED_LIMIT;
      this.buriedFor = deep ? this.buriedFor + this.clock.bury : 0;
      this.clock.bury = 0;
      if (a) a.alarm = s.phase === 'search' && this.buriedFor > 5;
      for (const o of this.players)
        if (o.alarm && !o.hidden && o.place === this.place && Math.floor(this.time * 2) % 3 === 0)
          this.sound('alarm', o.pos, 40);
    }
    if (s.phase === 'search' && s.rules.taunt) {
      const n = Math.floor((s.rules.search - s.left) / s.rules.taunt);
      if (n !== this.tauntNo) {
        this.tauntNo = n;
        if (n > 0) {
          if (hiding) {
            this.nextTaunt = 0;
            this.taunt();
          }
          if (this.host)
            for (const b of this.players) if (b.bot && s.role[b.id] === 'hider') this.taunt(b.id);
        }
      }
    }
    const pts = Math.floor(s.points[this.me] || 0);
    if (pts > (this.lastPts || 0) && hiding) this.on.points(pts - (this.lastPts || 0));
    this.lastPts = pts;
  }

  /* ---------- talking to the others ---------- */

  send(m, to = null) {
    this.net?.send(m, to);
  }
  talk(dt) {
    if (!this.net) {
      this.flush();
      return;
    }
    this.clock.net += dt;
    this.clock.sync += dt;
    if (this.clock.net >= 0.085) {
      this.clock.net = 0;
      const a = this.mine;
      if (a) {
        const p = a.pack();
        const key = p.join();
        this.quiet = key === this.lastPack ? (this.quiet || 0) + 1 : 0;
        if (this.quiet < 3 || this.quiet % 20 === 0) this.send({ t: 'p', p });
        this.lastPack = key;
      }
      if (this.host) {
        const l = [];
        for (const b of this.players) {
          if (!b.bot) continue;
          const p = b.pack();
          const key = p.join();
          b.quiet = key === b.lastPack ? (b.quiet || 0) + 1 : 0;
          if (b.quiet < 3 || b.quiet % 20 === 0) l.push([b.id, p]);
          b.lastPack = key;
        }
        if (l.length) this.send({ t: 'bp', l });
      }
      this.flush();
    }
    if (this.host && this.clock.sync > 1) {
      this.clock.sync = 0;
      if (this.s.phase !== 'lobby') this.sync();
    }
  }

  sayHello(to = null) {
    const a = this.mine;
    this.send({ t: 'hi', name: a.name, type: a.avatar.type, size: a.avatar.size, p: a.pack() }, to);
  }
  greet(id, name) {
    const a = this.actors.get(id) || this.addActor(id, { name: cleanName(name) || 'Camo' });
    this.names[id] = a.name;
    const n = this.stage('start').map.hide;
    if (a.place === 'start') this.spawn(a, 'start', n, Math.PI);
    if (this.s.phase !== 'lobby' && !this.s.role[id]) a.hidden = this.s.phase !== 'select';
    return a;
  }

  /** Someone new came in: they get everything they missed. */
  joined(m) {
    this.host = this.net.isHost;
    this.greet(m.id, m.name);
    this.sayHello(m.id);
    if (this.host) {
      this.fillBots();
      this.sync(m.id);
    }
    for (const a of this.actors.values()) {
      const mineToTell = a.owner === this.me || (this.host && this.actors.get(a.owner)?.bot);
      if (!mineToTell || a.lent) continue;
      if (a.kind === 'player' && a.avatar.clean) continue;
      this.tell(a, m.id);
    }
    this.on.phase();
  }
  /** The whole paint of one body, for one player. */
  tell(a, to) {
    const l = a.avatar.strokes.map(packStroke);
    const head = {
      id: a.id,
      type: a.avatar.type,
      size: a.avatar.size,
      name: a.name,
      p: a.pack(),
      hid: a.hidden,
    };
    this.send({ t: 'full', ...head, l: l.slice(0, 600) }, to);
    for (let i = 600; i < l.length; i += 700) this.send({ t: 's', id: a.id, l: l.slice(i, i + 700) }, to);
  }

  left(m) {
    const was = this.host;
    this.host = this.net.isHost;
    const name = this.nameOf(m.id);
    for (const id of [...this.actors.keys()]) if (ownerOf(id) === m.id) this.dropActor(id);
    this.on.toast(`${name} left`);
    if (this.host) {
      if (!was) {
        this.on.toast('You are the host now');
        this.bots.reset();
      }
      const phase = this.s.phase;
      M.gone(this.s, m.id);
      if (phase !== this.s.phase) this.phaseChanged(phase);
      if (phase === 'lobby') this.fillBots();
      else if (this.players.length < 2) this.s.left = 0;
      this.sync();
    }
    this.on.phase();
  }

  message(from, m) {
    const fromHost = from === this.net?.host;
    const a = this.actors.get(from);
    const mayMove = (id) => ownerOf(id) === from || (fromHost && this.actors.get(ownerOf(id))?.bot !== false);
    switch (m.t) {
      case 'hi': {
        const o = a || this.greet(from, m.name);
        o.name = cleanName(m.name) || o.name;
        this.names[from] = o.name;
        const type = BODY_TYPES.some((b) => b.id === m.type) ? m.type : 'standard';
        const size = SIZES.some((b) => b.id === m.size) ? m.size : 1;
        if (o.avatar.type !== type || o.avatar.size !== size) {
          o.avatar.setBody(type, size);
          o.arm(o.gun);
        }
        if (m.p) o.unpack(m.p);
        this.on.phase();
        break;
      }
      case 'p':
        a?.unpack(m.p);
        break;
      case 'bp':
        if (fromHost && Array.isArray(m.l))
          for (const q of m.l)
            if (Array.isArray(q) && this.actors.get(q[0])?.bot) this.actors.get(q[0]).unpack(q[1]);
        break;
      case 'bots':
        if (fromHost) this.takeBots(m.l);
        break;
      case 'match':
        if (fromHost) this.takeMatch(m.s);
        break;
      case 's': {
        if (typeof m.id !== 'string' || !mayMove(m.id) || !Array.isArray(m.l)) break;
        // strokes made just before the bodies were left behind belong to those
        const t = (m.h && this.actors.get(`${m.id}#`)) || this.actors.get(m.id);
        if (t) for (const q of m.l) this.addStroke(t, q);
        break;
      }
      case 'full':
        this.takeBody(from, m, mayMove);
        break;
      case 'wipe':
        a?.avatar.wipe();
        break;
      case 'clone':
        if (this.role(from) === 'hider' && (m.k === 0 || m.k === 1)) this.makeClone(from, m.k, m.p);
        break;
      case 'unclone':
        this.clearClones(from);
        break;
      case 'taunt':
        if (typeof m.id === 'string' && mayMove(m.id)) this.whistled(m.id);
        break;
      case 'fire':
        this.othersShot(from, m, mayMove);
        break;
      case 'out':
        if (fromHost && typeof m.id === 'string') this.wasCaught(m.id, String(m.by));
        break;
      case 'vote':
        if (this.host) this.voteFrom(from);
        break;
      case 'like':
        if (this.host && typeof m.to === 'string' && M.like(this.s, from, m.to)) this.sync();
        break;
      case 'chat':
        if (cleanChat(m.x)) this.on.chat(from, cleanChat(m.x));
        break;
    }
  }
  addStroke(t, q) {
    const st = unpackStroke(q);
    if (st) t.avatar.stroke(st);
  }

  takeBots(l) {
    if (!Array.isArray(l)) return;
    const ids = new Set();
    for (const q of l.slice(0, MAX_PLAYERS)) {
      if (!Array.isArray(q) || !/^b\d$/.test(q[0])) continue;
      ids.add(q[0]);
      const [id, name, type, size] = q;
      const a = this.actors.get(id);
      if (a && a.name === cleanName(name) && a.avatar.type === type && a.avatar.size === size) continue;
      const okType = BODY_TYPES.some((b) => b.id === type) ? type : 'standard';
      const okSize = SIZES.some((b) => b.id === size) ? size : 1;
      const n = this.addActor(id, { name: cleanName(name), type: okType, size: okSize, bot: true });
      if (n.place === 'start') this.spawn(n, 'start', this.stage('start').map.hide);
    }
    for (const a of this.players) if (a.bot && !ids.has(a.id)) this.dropActor(a.id);
    this.on.phase();
  }

  takeMatch(j) {
    const s = M.readMatch(j);
    if (!s) return;
    const old = this.s;
    this.s = s;
    const moved =
      old.phase !== s.phase ||
      old.round !== s.round ||
      old.half !== s.half ||
      (s.phase === 'show' && old.turn !== s.turn);
    if (moved) {
      if (old.phase === 'hide' && s.phase !== 'hide') this.s = s;
      this.phaseChanged(old.phase);
    } else if (JSON.stringify(old.rules) !== JSON.stringify(s.rules)) this.on.phase();
  }

  /** A body with all its paint, for someone who came in late. */
  takeBody(from, m, mayMove) {
    if (typeof m.id !== 'string' || !/^[a-z0-9]{1,12}([~#][01]?)?$/.test(m.id) || !mayMove(m.id)) return;
    if (!Array.isArray(m.l)) return;
    let a = this.actors.get(m.id);
    if (m.id !== ownerOf(m.id)) {
      const type = BODY_TYPES.some((b) => b.id === m.type) ? m.type : 'standard';
      const size = SIZES.some((b) => b.id === m.size) ? m.size : 1;
      const kind = m.id.includes('#') ? 'statue' : 'clone';
      a = this.addActor(m.id, { name: cleanName(m.name), type, size, kind });
      a.place = 'map';
      a.unpack(m.p);
      a.net = null;
      a.avatar.snap();
      a.hidden = !!m.hid;
    }
    if (!a) return;
    a.avatar.wipe();
    for (const q of m.l) this.addStroke(a, q);
  }

  othersShot(from, m, mayMove) {
    if (typeof m.id !== 'string' || !mayMove(m.id) || m.id === this.me) return;
    const a = this.actors.get(m.id);
    if (!a || !Array.isArray(m.e) || m.e.length !== 3 || !m.e.every(Number.isFinite)) return;
    const eye = a.eye();
    const d = m.e.map((v, i) => v - eye[i]);
    const l = len(d) || 1;
    const t = typeof m.h === 'string' ? this.actors.get(m.h) : null;
    this.shotSeen(
      a,
      m.e,
      d.map((v) => v / l),
      !!t,
    );
    if (!this.host || this.role(m.id) !== 'hunter' || this.time - a.shotAt < FIRE_DELAY * 0.8) return;
    a.shotAt = this.time;
    // the shooter says what was hit; it has to be about where that body is
    const c = t?.avatar.center();
    const ok = t && this.targets(m.id).includes(t) && len(c.map((v, i) => v - m.e[i])) < 1.6 * t.avatar.k;
    this.judge(m.id, ok ? t : null);
  }

  /* ---------- drawing ---------- */

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    const most = LOW ? 1.25 : 1.5;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio || 1, most) * (this.quality || 1) * (this.blocky ? 0.14 : 1),
    );
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // tall phone screens see a little more up and down instead of almost nothing to the sides
    this.camera.fov = w < h ? 84 : FOV;
    this.camera.clearViewOffset();
    this.low = 0;
  }
  /** Painting on an upright phone: the colours are at the top, so the picture moves down a little. */
  makeRoom() {
    const h = innerHeight;
    const low = this.paintMode && h > innerWidth * 1.2 ? 0.12 : 0;
    if (low === this.low) return;
    this.low = low;
    if (low) this.camera.setViewOffset(innerWidth, h, 0, -h * low, innerWidth, h);
    else this.camera.clearViewOffset();
  }

  draw(dt) {
    this.drawnAt = this.time;
    this.aimCamera(dt);
    this.makeRoom();
    const { s } = this;
    const answer = this.playing && s.phase === 'answer';
    uni.uDim.value = damp(uni.uDim.value, answer ? 0.09 : 1, 3, dt);
    for (const a of this.actors.values()) {
      const seen = a.place === this.place && !a.hidden;
      const mineInFirst = a.id === this.me && this.first;
      // a free camera starts where my eyes are: do not show my body from the inside
      const inside =
        a.id === this.me && this.view === 'free' && a.eye().every((v, i) => Math.abs(v - this.eye[i]) < 0.5);
      a.avatar.root.visible = seen && !mineInFirst && !inside;
      if (seen) a.draw(dt);
    }
    this.marks(answer);
    this.fx.update(dt);
    this.debris.update(dt, this.drawn?.world);
    const f = this.camera.getWorldDirection(V3);
    const st = this.sun.target.position;
    const cp = this.camera.position;
    // moved in whole steps, so shadows do not shimmer
    st.set(Math.round(cp.x + f.x * 5), 0, Math.round(cp.z + f.z * 5));
    this.sun.position.copy(st).add(V3.set(2.4, 14, 1.6));
    this.sun.intensity = 0.35 * uni.uDim.value;
    if (LOW) this.renderer.shadowMap.autoUpdate = this.odd = !this.odd;
    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.camera);
    if (this.over.children.length) {
      r.clearDepth();
      r.render(this.over, this.camera);
    }
    this.pace(dt);
  }

  /** Fewer pixels when a device cannot keep up, more again when it can. */
  pace(dt) {
    if (document.hidden || dt > 0.2) return;
    this.frame = (this.frame ?? 0.016) * 0.96 + dt * 0.04;
    if (this.trial) {
      // did fewer pixels help? If not, something else sets the pace, and the picture gets its pixels back
      if ((this.trial.t -= dt) > 0) return;
      if (this.frame > this.trial.frame * 0.92) {
        this.quality = this.trial.quality;
        this.calm = 60;
        this.resize();
      }
      this.trial = null;
      this.slow = 0;
      return;
    }
    if ((this.calm = (this.calm || 0) - dt) > 0) return;
    this.slow = this.frame > 0.024 ? this.slow + dt : this.frame < 0.0185 ? this.slow - dt * 0.25 : 0;
    if (this.slow > 1.5 && this.quality > 0.5) {
      this.trial = { t: 2.5, frame: this.frame, quality: this.quality };
      this.quality = Math.max(0.5, this.quality - 0.2);
      this.resize();
    } else if (this.slow < -5 && this.quality < 1) {
      this.quality = Math.min(1, this.quality + 0.1);
      this.slow = 0;
      this.resize();
    }
  }

  /** Names over heads and bodies seen through walls. */
  marks(answer) {
    const { s } = this;
    const mine = this.role();
    const spectator = this.playing && (s.phase === 'search' || s.phase === 'hide') && !this.canBody();
    const found = answer ? new Map(this.answers().map((q) => [q.actor.id, q.found])) : null;
    for (const a of this.actors.values()) {
      if (!a.avatar.root.visible) {
        a.avatar.reveal(null);
        a.tag.sprite.visible = false;
        continue;
      }
      const hunter = s.role[a.id] === 'hunter';
      let name = false;
      let color = '#ffffff';
      let glow = null;
      if (!this.playing || a.lent) name = false;
      else if (answer) {
        if (found.has(a.id)) {
          glow = found.get(a.id) ? BLUE : RED;
          name = a.kind !== 'clone';
          color = found.get(a.id) ? '#9cc2ff' : '#ff9a90';
        }
      } else if (s.phase === 'lobby' || s.phase === 'select' || a.place === 'start') name = a.id !== this.me;
      else if (hunter) {
        // hunters know each other; the hidden only get to know from the outside
        name = mine === 'hunter' || spectator;
        color = '#ff6a5e';
        if (spectator && this.xray) glow = RED;
      } else if (mine !== 'hunter') {
        name = a.id !== this.me && a.kind !== 'clone' && this.names2;
        color = '#a5f0bd';
        if (this.xray && a.id !== this.me) glow = GREEN;
      }
      if (!this.names2 && !answer && s.phase !== 'lobby') name = false;
      const likes = answer ? s.likes[a.owner] : 0;
      a.tag.sprite.visible = name && !this.hideNames;
      if (name) a.tag.set(a.name || 'Camo', color, likes ? `👍 ${likes}` : '');
      if (a.alarm && Math.floor(this.time * 5) % 2) glow = '#ffffff';
      if (glow) a.avatar.reveal(this.over, glow, answer ? 1 : 0.7);
      else a.avatar.reveal(null);
    }
    const a = this.mine;
    const w = a?.walker;
    this.ring.visible = !!w?.on && this.view === 'body' && a.avatar.root.visible && !this.paintMode;
    if (this.ring.visible) {
      const n = w.on === CEILING ? [0, -1, 0] : w.n;
      const c = a.avatar.center();
      const back = a.avatar.reach(n.map((v) => -v)) - 0.03;
      this.ring.position.set(...c.map((v, i) => v - n[i] * back));
      this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V3.set(...n));
      this.ring.scale.setScalar(a.avatar.size * (1 + Math.sin(this.time * 5) * 0.04));
    }
  }

  aimCamera(dt) {
    const c = this.camera;
    this.first = false;
    if (!this.playing) {
      const t = this.time * 0.05;
      c.position.set(11 + Math.sin(t) * 1.6, 1.75, 13.2 + Math.cos(t * 0.8) * 0.5);
      c.lookAt(10.4 + Math.sin(t) * 0.6, 1.25, 6);
      this.gunView.visible = false;
      return;
    }
    const a = this.mine;
    this.kick = damp(this.kick, 0, 9, dt);
    if (this.s.phase === 'show') {
      // slowly around the plinth
      const an = Math.sin(this.time * 0.5) * 0.9;
      c.position.set(PLINTH.x + Math.sin(an) * 3.3, 1.75, PLINTH.z + Math.cos(an) * 3.3);
      c.lookAt(PLINTH.x, 1.2, PLINTH.z);
      this.gunView.visible = false;
      return;
    }
    const place = (o, yaw, pitch) => {
      c.position.set(...o);
      c.rotation.set(pitch, yaw, 0, 'YXZ');
    };
    const world = this.stage(this.place)?.world;
    const around = (at, yaw, pitch, dist, r = 0.16) => {
      const d = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      let far = dist;
      const hit = world?.cast(at, d, dist + r);
      if (hit) far = Math.max(0.12, hit.t - r);
      this.boom = far < (this.boom ?? far) ? far : damp(this.boom ?? far, far, 8, dt);
      place(
        at.map((v, i) => v + d[i] * this.boom),
        yaw,
        -pitch,
      );
    };
    this.gunView.visible = false;
    if (this.view === 'free') return place(this.eye, this.yaw, this.pitch);
    if (this.view === 'watch') {
      const t = this.actors.get(this.watching);
      if (!t || t.hidden || t.place !== this.place) {
        this.look('watch');
        if (this.view !== 'watch') return place(this.eye, this.yaw, this.pitch);
        return;
      }
      return around(openAt(t, world), this.orbit.yaw, this.orbit.pitch, this.orbit.dist);
    }
    if (!a) return;
    if (this.paintMode) {
      const o = this.orbit;
      return around(openAt(a, world), o.yaw, o.pitch, o.dist, 0.06);
    }
    const hunter = this.role() === 'hunter' && this.s.phase === 'search';
    if (hunter && !this.third) {
      this.first = true;
      const e = a.eye();
      this.high = damp(this.high ?? e[1], e[1], 18, dt);
      if (Math.abs(this.high - e[1]) > 1) this.high = e[1];
      const bob = a.walker.air ? 0 : Math.sin((a.stride || 0) * 4.65) * 0.012 * Math.min(1, a.speed / 3);
      place([e[0], this.high + bob, e[2]], this.yaw, this.pitch + this.kick * 0.05);
      const g = this.gunView;
      g.visible = true;
      const run = a.run && a.speed > 3 ? 1 : 0;
      this.sway = damp(this.sway ?? 0, run, 8, dt);
      g.position.set(0.2 + bob * 0.6, -0.2 - this.sway * 0.05 + bob, -0.3 + this.kick * 0.1);
      g.rotation.set(-0.02 - this.kick * 0.25 + this.sway * 0.25, Math.PI + 0.04 + this.sway * 0.4, 0);
      return;
    }
    // from behind, looking over the body
    const at = openAt(a, world);
    const up = Math.min(0.42 * a.avatar.k, 0.8);
    if (a.walker.on !== CEILING) at[1] += up * 0.6;
    if (hunter) {
      at[0] += Math.cos(this.yaw) * 0.4;
      at[2] -= Math.sin(this.yaw) * 0.4;
    }
    around(at, this.yaw, -this.pitch, this.zoom * (0.7 + 0.3 * a.avatar.size));
  }

  get stand() {
    const a = this.mine;
    return !!a && this.s.phase === 'lobby' && Math.hypot(a.pos[0] - STAND.x, a.pos[2] - STAND.z) < 2.2;
  }
  get ranks() {
    const { s } = this;
    if (this.role() !== 'hunter' || M.isSolo(s) || s.phase !== 'search') return ranking(s.points);
    // hunters get an update every few seconds
    const n = Math.floor(s.left / RANK_EVERY);
    if (this.rankNo !== n) {
      this.rankNo = n;
      this.rankOld = ranking(s.points);
    }
    return this.rankOld || [];
  }
}

/** The middle of a body, moved out of the wall it may be leaning into. */
function openAt(a, world) {
  const c = a.avatar.center();
  if (a.walker.on === WALL) return c.map((v, i) => v + a.walker.n[i] * 0.12);
  if (a.walker.on === CEILING) c[1] -= 0.12;
  if (world) world.push(c, 0.17, 0.1, 0);
  return c;
}

/** Does a ray pass within r of a point? */
function nearRay(o, d, c, r) {
  const w = [c[0] - o[0], c[1] - o[1], c[2] - o[2]];
  const k = Math.max(0, w[0] * d[0] + w[1] * d[1] + w[2] * d[2]);
  return Math.hypot(w[0] - d[0] * k, w[1] - d[1] * k, w[2] - d[2] * k) < r;
}
