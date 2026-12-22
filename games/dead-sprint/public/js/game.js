// Polished 3D Open-World Zombie Escape engine for Dead Sprint:
// Pointer-lock FPS controls (with drag fallback), 3 handcrafted 160×160m districts,
// bullet & grenade wall/rooftop occlusion, shootable explosive red fuel barrels,
// weapon overcharge, zombie death fall-over animations, road-graph AI navigation & separation,
// active infected-bot AI, playable Zombie Prey waypoints + lunge + regen + respawn,
// online room world sync, and dev-only window.__GAME_DEBUG__ bridge.
import {
  MAPS_META,
  WEAPONS,
  ZOMBIE_TYPES,
  DIFFS,
  clamp,
  damp,
  dampAngle,
  mulberry,
  resolveCircleAABB,
  nextRoadTarget,
  computeKnockback,
  advanceOpenWorldState,
  nearestObjective,
  compassBearing,
  evaluateEscapeOutcome,
  scoreEscapeRound,
} from './logic.js';
import { buildOpenWorldMap } from './maps.js';
import {
  warmModels,
  createSurvivorModel,
  createZombieModel,
  createViewmodels,
  createRescueChopper,
} from './models.js';
import { Sparks, Puffs, Marks } from './fx.js';
import { sfx } from './audio.js';
import { recordRun } from './store.js';

const V3 = THREE.Vector3;

const LOW = REAL.LOW;
REAL.init({ dir: 'assets/tex/' });
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

export class Game {
  constructor(container, callbacks = {}) {
    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
    this.container = container;
    this.cb = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'high-performance' });
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // the browser makes the shaders side by side as long as nobody asks after each one (?debug asks)
    this.renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('debug');
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(74, 1, 0.08, 300);
    this.scene.add(this.camera);

    this.flashlight = new THREE.SpotLight('#fff4e4', 1.15, 46, Math.PI / 6.2, 0.8, 1.1);
    this.flashlight.position.set(0.15, -0.1, 0);
    this.flashTarget = new THREE.Object3D();
    this.flashTarget.position.set(0, -0.2, -12);
    this.muzzleLight = new THREE.PointLight('#ffb765', 0, 14);
    this.muzzleLight.position.set(0.25, -0.18, -0.8);
    this.camera.add(this.flashlight, this.flashTarget, this.muzzleLight);
    this.boom = new THREE.PointLight('#ff9a40', 0, 26); // a barrel going up lights the street
    this.scene.add(this.boom);
    this.flashlight.target = this.flashTarget;
    this.flashlightOn = true;

    this.vmScene = new THREE.Scene();
    // (its light is set to the district's when a match starts)
    this.vmHemi = new THREE.HemisphereLight('#ffffff', '#3a3632', 0.7);
    this.vmKey = new THREE.DirectionalLight('#ffffff', 1.2);
    this.vmFlash = new THREE.PointLight('#ffb765', 0, 3);
    this.vmFlash.position.set(0.1, -0.05, -0.9);
    this.vmLamp = new THREE.AmbientLight('#000000', 1); // street lamps and fires near the player
    this.vmScene.add(this.vmHemi, this.vmKey, this.vmKey.target, this.vmLamp);
    this.vmCam = new THREE.PerspectiveCamera(58, 1, 0.03, 10);
    this.vmScene.add(this.vmCam);
    this.vm = createViewmodels();
    this.vm.root.visible = false;
    this.vmCam.add(this.vm.root, this.vmFlash);

    this.raycaster = new THREE.Raycaster();
    this.mode = 'showroom';
    this.paused = false;
    this.fullMapOpen = false;
    this.map = null;
    this.mapMeta = MAPS_META[0];
    this.diff = DIFFS.normal;
    this.seed = null;
    this.rng = Math.random;
    this.isOnline = false;
    this.isHost = true;
    this.hostId = 'me';
    this.localId = 'me';
    this.order = [];
    this.finished = false;
    this.danger = 0;
    this.winded = false;

    this.actors = new Map();
    this.zombies = [];
    this.dying = [];
    this.zSeq = 0;
    this.grenades = [];
    this.fx = [];
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);
    this.sparks = new Sparks(this.scene);
    this.puffs = new Puffs(this.scene);
    this.marks = new Marks(this.scene);

    this.beacons = [];
    this.stagePhase = 'start';
    this.stageTimer = 3.5;
    this.elapsed = 0;
    this.frame = 0;
    this.spawnTimer = 0;
    this.alarmCool = 0;
    this.chopperCool = 0;
    this.growlCool = 0;

    this.yaw = 0;
    this.pitch = 0;
    this.weapon = 'smg';
    this.ammo = { smg: WEAPONS.smg.mag, shotgun: WEAPONS.shotgun.mag, rifle: WEAPONS.rifle.mag };
    this.fireCool = 0;
    this.reloadT = 0;
    this.reloadDur = 1.35;
    this.recoil = 0;
    this.flashT = 0;
    this.swingT = 0;
    this.equipT = 0;
    this.swayX = 0;
    this.swayY = 0;
    this.shake = 0;
    this.fov = 74;
    this.adsHeld = false;
    this.ads = 0;
    this.cryoCool = 0;
    this.rageCool = 0;
    this.rageT = 0;
    this.boostT = 0;
    this.overchargeT = 0;
    this.stamina = 100;
    this.hitmarkerT = 0;
    this.walkBob = 0;
    this.kills = 0;
    this.streak = 0;
    this.streakT = 0;
    this.dmgDealt = 0;
    this.infections = 0;
    this.spawnGraceT = 0;
    this.lastHurtT = 0;

    this.keys = new Set();
    this.joy = { x: 0, y: 0 };
    this.touchMode = false;
    this.touchSprint = false;
    this.sprinting = false;
    this.aspect = 1.6;
    this.firing = false;
    this.dragging = false;
    this.lastPtr = { x: 0, y: 0 };
    this.sens = 1.0;

    this.lastStateSend = -1;
    this.lastWorldSend = -1;
    this.lastFrame = performance.now();

    this.initShowroom();
    this.bindInput();
    this.resize();
    this._onResize = () => this.resize();
    addEventListener('resize', this._onResize);
    this.raf = requestAnimationFrame((t) => this.loop(t));
    // a hidden tab gets no frames: online, keep the match going from a timer, or a host who looks away freezes it
    this.bgTimer = setInterval(() => {
      const late = (performance.now() - this.lastFrame) / 1000;
      if (this.mode !== 'match' || !this.isOnline || late < 0.25) return;
      this.lastFrame = performance.now();
      this.advance(Math.min(late, 2));
    }, 200);
  }

  advance(sec) {
    for (let left = sec; left > 1e-4 && this.mode === 'match'; left -= 0.05)
      this.updateMatch(Math.min(0.05, left));
  }

  setSensitivity(v) {
    this.sens = clamp(Number(v) || 1.0, 0.35, 2.5);
  }

  setTouchMode(on) {
    this.touchMode = !!on;
    if (this.touchMode) {
      this.exitPointerLock();
      this.cb.onPointerLock?.(false);
    }
  }

  setMoveStick(x, y, sprinting = false) {
    this.joy.x = clamp(Number(x) || 0, -1, 1);
    this.joy.y = clamp(Number(y) || 0, -1, 1);
    this.touchSprint = !!sprinting;
  }

  applyLookDelta(dx, dy, mult = 1) {
    if (this.mode !== 'match' || this.paused || this.fullMapOpen) return;
    const sensMult = (this.ads > 0.5 ? 0.52 : 1.0) * mult;
    this.yaw -= dx * 0.0058 * this.sens * sensMult;
    this.pitch = clamp(this.pitch - dy * 0.0046 * this.sens * sensMult, -1.15, 1.15);
    this.swayX = clamp(this.swayX - dx * 0.0005, -0.04, 0.04);
    this.swayY = clamp(this.swayY - dy * 0.0004, -0.03, 0.03);
  }

  setFiring(on) {
    const next = !!on;
    if (next && (this.mode !== 'match' || this.paused || this.fullMapOpen)) return;
    this.firing = next;
    if (next) this.performPrimaryAction();
  }

  jump() {
    if (this.mode !== 'match' || this.paused || this.fullMapOpen || this.stagePhase === 'over') return;
    const me = this.getLocal();
    if (!me || me.escaped || me.respawnT > 0 || !me.grounded) return;
    me.vy = me.role === 'zombie' ? 11.0 : 8.8;
    me.grounded = false;
  }

  toggleAds() {
    if (this.mode !== 'match' || this.paused || this.fullMapOpen || this.stagePhase === 'over') return;
    const me = this.getLocal();
    if (!me || me.role !== 'human' || this.weapon !== 'rifle' || this.reloadT > 0) {
      this.adsHeld = false;
      return;
    }
    this.adsHeld = !this.adsHeld;
    sfx.click();
  }

  clearInputs() {
    this.keys.clear();
    this.joy.x = 0;
    this.joy.y = 0;
    this.touchSprint = false;
    this.sprinting = false;
    this.firing = false;
    this.adsHeld = false;
    this.dragging = false;
  }

  setFullMapOpen(on) {
    this.fullMapOpen = !!on;
    if (on) {
      this.clearInputs();
      this.cb.onScope?.(false);
      this.exitPointerLock();
    }
  }

  /** What the menu looks out on: a street at the edge of the quarantine, the dead coming up it. */
  initShowroom() {
    const { vm, props, Batch } = REAL;
    const sc = (this.showScene = new THREE.Scene());
    this.showCam = new THREE.PerspectiveCamera(42, 1, 0.1, 260);
    this.showCam.position.set(2.6, 1.75, 9.4);
    sc.fog = new THREE.Fog(REAL.C('#7d6258'), 8, 122);
    const dome = REAL.sky({
      top: '#1b2740',
      mid: '#4d566e',
      low: '#b17e62',
      ground: '#3d332e',
      sun: { dir: [-0.7, 0.13, -0.7], color: '#ffae70', power: 1, size: 0.03, halo: 0.6 },
      glow: { dir: [-0.7, -0.7], color: '#ff7a34', power: 0.45, high: 0.16 },
      clouds: 0.62,
      cloud: '#c59682',
      shade: '#363c50',
    });
    sc.add(dome);
    sc.environment = REAL.env(this.renderer, dome, { gain: 0.6 });
    const sun = REAL.sunLight({ dir: [-0.62, 0.5, 0.35], color: '#ffb98a', power: 1.5, span: 13 });
    sun.follow(0, 0);
    sc.add(sun, sun.target, new THREE.HemisphereLight(REAL.C('#8f9dbd'), REAL.C('#4a3a30'), 0.42));

    const b = new Batch();
    const flat = (m, x0, z0, x1, z1, y, c) =>
      b.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c);
    const road = REAL.mat('asphalt', { vc: true, macro: 0.28, wet: 0.7, puddles: 0.6, tile: 3.6 });
    const slabs = REAL.mat('concreteFloor', { vc: true, macro: 0.3, wet: 0.45, puddles: 0.3, slab: 1.6 });
    flat(road, -40, -70, 40, 24, 0, '#a5a5a8');
    flat(slabs, -26, -70, -5.4, 24, 0.03, '#b9b8b4');
    flat(slabs, 6.6, -70, 28, 24, 0.03, '#b9b8b4');
    for (const x of [0.46, 0.74]) REAL.line(b, x, 0.012, -22, 0.11, 90, 0, '#c9a34a');
    for (let z = -50; z < 14; z += 4.4) for (const x of [-2.5, 3.7]) REAL.line(b, x, 0.012, z, 0.12, 2);
    for (const [x, z, w, h, d, o] of [
      [-13, -13, 15, 15, 20, { style: 'brick', color: '#b39385', escape: 'e', shop: 3.6 }],
      [-14, -38, 16, 21, 22, { style: 'office', color: '#aeb2b5', shop: 3.8 }],
      [15, -16, 16, 13, 22, { style: 'plaster', color: '#b3a995', shop: 3.6 }],
      [16, -42, 16, 24, 20, { style: 'brick', color: '#a08579', shop: 3.6 }],
    ]) {
      b.at(x, 0.03, z);
      REAL.building(b, w, h, d, {
        seed: h,
        lit: 0.06,
        wreck: 0.34,
        shut: 0.55,
        blank: x < 0 ? 'nw' : 'n',
        wet: 0.4,
        ...o,
      });
      b.pop();
    }
    CARS.add(b, 'police', 4.4, 0, -0.6, -0.62, {});
    CARS.add(b, 'sedan', -3.9, 0, -9.5, 0.5, { burnt: true });
    CARS.add(b, 'van', 4.3, 0, -17, 0.14, { color: '#c9c6bd', flat: true });
    props.jersey(b, -3.9, 0, 1.4, 0.24);
    props.jersey(b, -2.4, 0, -4.4, -0.2);
    props.sandbags(b, 5.6, 0, 3.6, -0.25, 5, 3);
    props.cone(b, 2.4, 0, 2.7);
    props.cone(b, -1.7, 0.15, 0.4, 1.5);
    props.rubble(b, -5.2, 0, -3.4, 2.2, 24);
    props.drum(b, -2.95, 0, 3.6, '#6b4a38', { burn: true, h: 0.98, r: 0.36 });
    props.hydrant(b, 7.2, 0.03, 1.2);
    props.bags(b, -6.2, 0.03, 1.2, 5);
    const lamp = props.lamp(b, 7.1, 0, -5, -Math.PI / 2, { color: '#ffc98a' });
    props.lamp(b, -5.9, 0, -24, Math.PI / 2, { on: false });
    sc.add(b.build());
    const far = [];
    for (let i = 0; i < 12; i++)
      far.push([-52 + i * 9.5, -86 - (i % 3) * 14, 13, 18 + ((i * 7) % 5) * 7, 12, 0, '#7d746e']);
    sc.add(REAL.farCity(far, { light: 0.5 }));
    sc.add(
      REAL.flames([
        [-2.95, 0.72, 3.6, 1],
        [-3.4, 0.75, -8.6, 1.5],
        [-4.2, 0.95, -10, 1.1],
        [-30, 6, -80, 10],
      ]),
      REAL.flames(
        [
          [-3.9, 1.2, -9.5, 1.7],
          [-30, 8, -82, 9],
        ],
        { smoke: true },
      ),
      REAL.weather('embers', { n: 70, box: 16 }),
      REAL.halos([
        { ...lamp, r: 2.6, color: '#ffc98a', power: 0.5 },
        { x: -2.95, y: 1.3, z: 3.6, r: 5, color: '#ff7a28', power: 0.35 },
        { x: -3.9, y: 1.6, z: -9.2, r: 9, color: '#ff7a28', power: 0.4 },
      ]),
    );
    this.showLights = [
      { x: lamp.x, z: lamp.z, r: 13, color: '#ffc98a', power: 3 },
      { x: -2.95, z: 3.6, r: 8, color: '#ff8a3a', power: 3.6 },
      { x: -3.9, z: -9.5, r: 11, color: '#ff8a3a', power: 4 },
      { x: 3.4, z: -1, r: 6, color: '#ff3a2a', power: 0.8 },
      { x: 5.4, z: -0.4, r: 6, color: '#3a6cff', power: 0.9 },
    ];
    REAL.lamps(this.showLights);
    const c = Math.cos(-0.62) * 0.42;
    const n = Math.sin(-0.62) * 0.42;
    this.showSirenR = REAL.halos([{ x: 4.4 + c, y: 1.6, z: -0.6 - n, r: 3.4, color: '#ff1c12', power: 1.2 }]);
    this.showSirenB = REAL.halos([{ x: 4.4 - c, y: 1.6, z: -0.6 + n, r: 3.4, color: '#1c5cff', power: 1.4 }]);
    sc.add(this.showSirenR, this.showSirenB);

    const s1 = createSurvivorModel({ name: '', isLocal: true });
    s1.group.position.set(0.55, 0, 4.7);
    s1.group.rotation.y = -0.25;
    const s2 = createSurvivorModel({ name: '', isLocal: true });
    s2.group.position.set(2.75, 0, 3.4);
    s2.group.rotation.y = 0.55;
    sc.add(s1.group, s2.group);
    this.showModels = [s1, s2];
    // the dead walk up the street, over and over: each starts again far off in the haze
    this.showDead = [
      ['runner', -0.9, -5, 0.75],
      ['runner', 1.7, -7.5, 0.85],
      ['brute', 0.2, -11, 0.8],
      ['runner', 2.9, -13, 0.7],
      ['runner', -1.8, -15, 0.8],
      ['leaper', 1.1, -17, 1.1],
    ]
      .slice(0, LOW ? 4 : 6)
      .map(([type, x, z, v]) => {
        const m = createZombieModel({ type, isLocal: true });
        m.group.position.set(x, 0, z);
        sc.add(m.group);
        return { m, v };
      });
    this.showChopper = createRescueChopper();
    this.showChopper.group.position.set(-5.5, 11, -26);
    this.showChopper.group.rotation.y = 0.9;
    sc.add(this.showChopper.group);
  }

  /** Resolves when everything is ready to be seen; until then the loading picture stays. */
  startMatch(cfg) {
    this.cleanupMatch();
    this.opening = true;
    this.mode = 'match';
    this.paused = false;
    this.fullMapOpen = false;
    this.isOnline = !!cfg.online;
    this.isHost = cfg.isHost !== undefined ? cfg.isHost : true;
    this.localId = cfg.localId || 'me';
    this.order = cfg.players.filter((p) => p.kind !== 'bot').map((p) => p.id);
    this.hostId = this.isHost ? this.localId : this.order[0];
    this.finished = false;
    this.danger = 0;
    this.winded = false;
    this.diff = DIFFS[cfg.diff] || DIFFS.normal;
    this.mapMeta = MAPS_META.find((m) => m.id === cfg.mapId) || MAPS_META[0];
    this.seed = Number.isFinite(cfg.seed) ? cfg.seed : null;
    this.rng = this.seed !== null ? mulberry(this.seed) : Math.random;

    this.beacons = this.mapMeta.beacons.map((b) => ({ ...b, progress: 0, state: 'idle' }));
    this.stagePhase = 'start';
    this.stageTimer = 3.5;
    this.elapsed = 0;
    this.lastStateSend = this.lastWorldSend = -1; // (kept from the last match, they held back the first updates)
    this.zSeq = 0;
    this.spawnTimer = 1.0;
    this.alarmCool = 0;
    this.chopperCool = 0;
    this.growlCool = 2.5;
    this.spawnGraceT = 3.0;
    this.lastHurtT = 0;

    this.yaw = 0;
    this.pitch = 0;
    this.weapon = 'smg';
    this.ammo = { smg: WEAPONS.smg.mag, shotgun: WEAPONS.shotgun.mag, rifle: WEAPONS.rifle.mag };
    this.fireCool = 0;
    this.reloadT = 0;
    this.reloadDur = WEAPONS.smg.reload;
    this.recoil = 0;
    this.flashT = 0;
    this.swingT = 0;
    this.equipT = 1.0;
    this.swayX = 0;
    this.swayY = 0;
    this.shake = 0;
    this.fov = this.aspect < 0.85 ? 82 : 74;
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.adsHeld = false;
    this.ads = 0;
    this.cryoCool = 0;
    this.rageCool = 0;
    this.rageT = 0;
    this.boostT = 0;
    this.overchargeT = 0;
    this.stamina = 100;
    this.hitmarkerT = 0;
    this.walkBob = 0;
    this.kills = 0;
    this.streak = 0;
    this.streakT = 0;
    this.dmgDealt = 0;
    this.infections = 0;
    this.clearInputs();

    this.map = buildOpenWorldMap(this.scene, this.mapMeta.id, this.renderer);
    const look = this.map.look;
    this.vmScene.environment = this.scene.environment;
    this.vmHemi.color.copy(REAL.C(look.hemi[0]));
    this.vmHemi.groundColor.copy(REAL.C(look.hemi[1]));
    this.vmHemi.intensity = look.hemi[2] + 0.35;
    this.vmKey.position.fromArray(look.sun.dir).normalize().multiplyScalar(4);
    this.vmKey.color.copy(REAL.C(look.sun.color));
    this.vmKey.intensity = look.sun.power * 0.8;
    this.scene.add(this.fxGroup);

    const accents = ['#d9d2c3', '#a9b884', '#c79a6a', '#9fb0b6', '#c98a7a', '#b6a9c0'];
    let idx = 0;
    for (const p of cfg.players) {
      const isLocal = p.id === this.localId;
      const role = p.role === 'zombie' ? 'zombie' : 'human';
      const spreadX = ((idx % 3) - 1) * 2.8;
      const spreadZ = Math.floor(idx / 3) * 2.6;
      const sx = this.mapMeta.spawn.x + (role === 'zombie' ? 14 : spreadX);
      const sz = this.mapMeta.spawn.z + (role === 'zombie' ? -10 : spreadZ);
      idx++;
      const model =
        role === 'zombie'
          ? createZombieModel({ type: 'runner', name: p.name, isLocal })
          : createSurvivorModel({ name: p.name, accent: accents[idx % accents.length], isLocal });
      model.group.position.set(sx, 0, sz);
      if (isLocal) model.group.visible = false;
      this.scene.add(model.group);
      this.actors.set(p.id, {
        id: p.id,
        name: p.name,
        kind: p.kind,
        role,
        model,
        x: sx,
        y: 0,
        z: sz,
        vy: 0,
        kbX: 0,
        kbZ: 0,
        grounded: true,
        rotY: Math.PI,
        hp: role === 'zombie' ? 180 : 100,
        maxHp: role === 'zombie' ? 180 : 100,
        escaped: false,
        moving: false,
        walkPhase: 0,
        fireCool: 0,
        atkCool: 0,
        freezeT: 0,
        flashT: 0,
        respawnT: 0,
        survivedSec: 0,
        steerSide: idx % 2 === 0 ? 1 : -1,
        steerT: 0,
        targetX: sx,
        targetY: 0,
        targetZ: sz,
        targetRotY: Math.PI,
      });
    }

    const me = this.getLocal();
    const isZ = me?.role === 'zombie';
    this.switchLamp(!isZ);
    this.vm.root.visible = true;
    this.vm.setActive(isZ ? 'claws' : 'smg');
    this.cb.onScope?.(false);
    this.cb.onInfected?.(isZ);
    this.cb.onDanger?.(0);
    this.cb.onPointerLock?.(document.pointerLockElement === this.renderer.domElement);
    this.cb.onBanner?.(
      isZ ? 'HUNT THE SQUAD!' : this.mapMeta.name.toUpperCase(),
      isZ
        ? this.touchMode
          ? 'Track red prey · Hold SLASH · RAGE · LEAP'
          : 'Track red prey markers · LMB lunge slash · Q Rage · Space leap'
        : this.touchMode
          ? 'Power 3 Beacons · Drag screen to aim · Hold FIRE'
          : 'Power 3 Evac Beacons in any order · Shoot red fuel barrels!',
    );
    this.emitHud();
    return this.rehearse();
  }

  cleanupMatch() {
    this.exitPointerLock();
    this.adsHeld = false;
    this.ads = 0;
    this.cb.onScope?.(false);
    for (const a of this.actors.values()) {
      this.scene.remove(a.model.group);
      a.model.dispose();
    }
    this.actors.clear();
    for (const z of this.zombies) {
      this.scene.remove(z.model.group);
      z.model.dispose();
    }
    this.zombies = [];
    for (const d of this.dying) {
      this.scene.remove(d.model.group);
      d.model.dispose();
    }
    this.dying = [];
    for (const g of [...this.grenades, ...this.fx]) {
      this.fxGroup.remove(g.mesh);
      g.mesh.geometry.dispose();
      g.mesh.material.dispose();
    }
    this.grenades = [];
    this.fx = [];
    this.sparks.clear();
    this.puffs.clear();
    this.marks.clear();
    if (this.map) {
      this.map.dispose();
      this.map = null;
    }
    this.vm.root.visible = false;
  }

  leaveMatch() {
    this.cleanupMatch();
    this.opening = false;
    this.mode = 'showroom';
    REAL.lamps(this.showLights);
    this.paused = false;
    this.fullMapOpen = false;
    this.cb.onDanger?.(0);
    this.cb.onInfected?.(false);
    this.cb.onScope?.(false);
    this.cb.onPointerLock?.(true);
  }

  getLocal() {
    return this.actors.get(this.localId) || null;
  }

  setPaused(on) {
    this.paused = !!on;
    this.clearInputs();
    if (on) {
      this.exitPointerLock();
      this.cb.onScope?.(false);
    }
  }

  tryPointerLock() {
    if (this.touchMode || matchMedia('(pointer: coarse)').matches) return;
    const dom = this.renderer.domElement;
    if (!dom.requestPointerLock || document.pointerLockElement === dom) return;
    try {
      const p = dom.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch {}
  }

  exitPointerLock() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        this.letGo = true;
        document.exitPointerLock();
      }
    } catch {}
  }

  bindInput() {
    const dom = this.renderer.domElement;
    this._onPtrLock = () => {
      const locked = document.pointerLockElement === dom;
      this.cb.onPointerLock?.(locked);
      const own = this.letGo;
      this.letGo = false;
      if (!locked && !own && this.mode === 'match' && !this.paused && !this.finished) this.cb.onLockLost?.();
    };
    this._onKeyDown = (e) => {
      if (this.mode !== 'match' || this.paused) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      // a key held down repeats: that must not flick the map or the flashlight on and off (jumping may repeat)
      if (e.repeat && k !== ' ') return;
      if (k === 'm') {
        this.cb.onToggleFullMap?.();
        return;
      }
      if (this.fullMapOpen) return;
      const me = this.getLocal();
      if (!me || me.escaped || me.respawnT > 0 || this.stagePhase === 'over') return;
      if (k === ' ') {
        e.preventDefault();
        this.jump();
      } else if (me.role === 'human') {
        if (k === '1') this.switchWeapon('smg');
        else if (k === '2') this.switchWeapon('shotgun');
        else if (k === '3') this.switchWeapon('rifle');
        else if (k === 'g') this.throwCryo();
        else if (k === 'r') this.startReload();
        else if (k === 'f') this.toggleFlashlight();
      } else if (me.role === 'zombie') {
        if (k === 'q') this.triggerRage();
      }
    };
    this._onKeyUp = (e) => this.keys.delete(e.key.toLowerCase());
    // Mouse events, not pointer events: with one mouse button held, pressing another sends no pointerdown, so
    // the rifle could not fire while scoped in
    this._onMouseDown = (e) => {
      if (this.mode !== 'match' || this.paused || this.fullMapOpen) return;
      // Touch input is handled exclusively by the multi-touch FPS controls in #touchPad!
      if (this.touchMode) return;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.dragging = true;
      if (e.button === 0) {
        this.tryPointerLock();
        this.firing = true;
        this.performPrimaryAction();
      } else if (e.button === 2) {
        const me = this.getLocal();
        if (me && me.role === 'human' && this.weapon === 'rifle') this.adsHeld = true;
      }
    };
    this._onMouseMove = (e) => {
      if (this.mode !== 'match' || this.paused || this.fullMapOpen || this.touchMode) return;
      const sensMult = this.ads > 0.5 ? 0.52 : 1.0;
      if (document.pointerLockElement === dom) {
        const mx = e.movementX || 0;
        const my = e.movementY || 0;
        this.yaw -= mx * 0.0028 * this.sens * sensMult;
        this.pitch = clamp(this.pitch - my * 0.0024 * this.sens * sensMult, -1.15, 1.15);
        this.swayX = clamp(this.swayX - mx * 0.00055, -0.04, 0.04);
        this.swayY = clamp(this.swayY - my * 0.00045, -0.03, 0.03);
        return;
      }
      if (this.dragging) {
        const dx = e.clientX - this.lastPtr.x;
        const dy = e.clientY - this.lastPtr.y;
        this.yaw -= dx * 0.006 * this.sens * sensMult;
        this.pitch = clamp(this.pitch - dy * 0.005 * this.sens * sensMult, -1.15, 1.15);
        this.swayX = clamp(this.swayX - dx * 0.0006, -0.04, 0.04);
        this.swayY = clamp(this.swayY - dy * 0.0005, -0.03, 0.03);
        this.lastPtr = { x: e.clientX, y: e.clientY };
      }
    };
    this._onMouseUp = (e) => {
      if (this.touchMode) return;
      if (e.button === 2) this.adsHeld = false;
      if (e.button === 0) this.firing = false;
      if (!e.buttons) this.dragging = false;
    };
    this._onBlur = () => this.clearInputs();
    this._onVisChange = () => {
      if (document.hidden) this.clearInputs();
    };
    this._onContext = (e) => {
      if (this.mode === 'match') e.preventDefault();
    };
    document.addEventListener('pointerlockchange', this._onPtrLock);
    addEventListener('keydown', this._onKeyDown);
    addEventListener('keyup', this._onKeyUp);
    dom.addEventListener('mousedown', this._onMouseDown);
    addEventListener('mousemove', this._onMouseMove);
    addEventListener('mouseup', this._onMouseUp);
    addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', this._onVisChange);
    dom.addEventListener('contextmenu', this._onContext);
  }

  /** (dark, but never taken away: one light less, and every shader of the street is made again, a second of standstill) */
  switchLamp(on) {
    this.flashlightOn = on;
    this.flashlight.intensity = on ? 1.15 : 0;
  }

  /**
   * Behind the loading picture: one tiny drawing of everything a match can bring, seen or not, so that nothing is built
   * for the first time while someone runs for their life.
   */
  async rehearse() {
    const R = this.renderer;
    const extra = ['runner', 'leaper', 'brute'].map((type) => createZombieModel({ type }));
    extra.push(createSurvivorModel({ name: 'x' }));
    const at = this.mapMeta.spawn;
    for (const m of extra) {
      m.group.position.set(at.x, 0, at.z);
      this.scene.add(m.group);
    }
    this.camera.position.set(at.x, 1.7, at.z + 6);
    const shown = [];
    const culled = [];
    for (const s of [this.scene, this.vmScene])
      s.traverse((o) => {
        if (!o.visible) {
          o.visible = true;
          shown.push(o);
        }
        if (o.frustumCulled) {
          o.frustumCulled = false;
          culled.push(o);
        }
      });
    try {
      REAL.order(R, this.scene, this.camera);
      REAL.order(R, this.vmScene, this.vmCam);
      await REAL.linked(R);
      const size = R.getSize(new THREE.Vector2());
      R.setViewport(0, 0, 8, 8);
      R.autoClear = false;
      R.clear();
      R.render(this.scene, this.camera);
      R.render(this.vmScene, this.vmCam);
      R.setViewport(0, 0, size.x, size.y);
    } catch (e) {
      console.warn('rehearsal', e);
    }
    for (const o of shown) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    for (const m of extra) {
      this.scene.remove(m.group);
      m.dispose();
    }
    this.lastFrame = performance.now();
    this.opening = false;
  }

  toggleFlashlight() {
    const me = this.getLocal();
    if (!me || me.role !== 'human' || this.stagePhase === 'over') return;
    this.switchLamp(!this.flashlightOn);
    sfx.click();
    this.cb.onToast?.(
      this.touchMode
        ? this.flashlightOn
          ? 'Flashlight ON'
          : 'Flashlight OFF'
        : this.flashlightOn
          ? 'Flashlight ON (F)'
          : 'Flashlight OFF (F)',
    );
  }

  switchWeapon(id) {
    const me = this.getLocal();
    if (!me || me.role !== 'human' || id === this.weapon) return;
    if (id !== 'smg' && id !== 'shotgun' && id !== 'rifle') return;
    this.weapon = id;
    this.reloadT = 0;
    this.equipT = 1.0;
    if (id !== 'rifle') {
      this.adsHeld = false;
      this.cb.onScope?.(false);
    }
    this.vm.setActive(id);
    sfx.swap();
  }

  startReload() {
    const me = this.getLocal();
    if (!me || me.role !== 'human' || this.reloadT > 0) return;
    const w = WEAPONS[this.weapon];
    if (!w || this.ammo[this.weapon] >= w.mag) return;
    this.reloadT = w.reload;
    this.reloadDur = w.reload;
    this.adsHeld = false;
    sfx.reload();
    this.cb.onToast?.(`Reloading ${w.name}...`);
  }

  triggerRage() {
    const me = this.getLocal();
    if (!me || me.role !== 'zombie' || me.respawnT > 0 || this.rageCool > 0) return;
    this.rageCool = 12;
    this.rageT = 4.5;
    this.shake = Math.max(this.shake, 0.25);
    sfx.infect();
    this.cb.onBanner?.('RAGE SURGE!', '+40% speed for 4.5s!');
  }

  throwCryo() {
    const me = this.getLocal();
    if (!me || me.role !== 'human' || me.escaped || this.cryoCool > 0) return;
    this.cryoCool = WEAPONS.cryo.cooldown;
    sfx.cryoThrow();
    const fwd = new V3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.17, 14),
      new THREE.MeshStandardMaterial({ color: '#7d8d96', roughness: 0.35, metalness: 0.7 }),
    );
    mesh.position.copy(this.camera.position).addScaledVector(fwd, 0.8);
    this.fxGroup.add(mesh);
    const vel = fwd.multiplyScalar(17).add(new V3(0, 4.8, 0));
    this.grenades.push({ mesh, vx: vel.x, vy: vel.y, vz: vel.z, fuse: 1.35, ownerId: me.id });
    if (this.isOnline) {
      this.cb.onSend?.({
        t: 'cryo',
        x: +mesh.position.x.toFixed(1),
        y: +mesh.position.y.toFixed(1),
        z: +mesh.position.z.toFixed(1),
        vx: +vel.x.toFixed(1),
        vy: +vel.y.toFixed(1),
        vz: +vel.z.toFixed(1),
      });
    }
  }

  detonateCryo(pos, ownerId) {
    sfx.cryoBoom();
    this.shake = Math.max(this.shake, 0.35);
    const at = new V3(pos.x, pos.y + 0.4, pos.z);
    this.puffs.add(at, '#dcebf2', {
      n: LOW ? 12 : 26,
      size: 1.6,
      grow: 3,
      life: 1.7,
      alpha: 0.46,
      speed: 10,
      rise: 0.5,
      spread: 0.8,
    });
    this.sparks.add(at, '#cfeaf6', LOW ? 14 : 30, { speed: 1.6, size: 0.035, hot: 1.6, life: 0.8 });

    const owner = this.actors.get(ownerId);
    const near = (e) =>
      Math.hypot(e.x - pos.x, e.z - pos.z) <= WEAPONS.cryo.radius && Math.abs((e.y || 0) - pos.y) < 4.5;
    for (const z of this.zombies.slice()) {
      if (near(z)) {
        const kb = computeKnockback({
          impulse: WEAPONS.cryo.knockback,
          kbResist: ZOMBIE_TYPES[z.type].kbResist,
          dirX: z.x - pos.x,
          dirZ: z.z - pos.z,
          frozen: true,
        });
        z.kbX += kb.vx;
        z.kbZ += kb.vz;
        z.freezeT = WEAPONS.cryo.slowSec;
        z.model.setFrozen(true);
        this.damageZombie(z, WEAPONS.cryo.dmg, owner, false, new V3(z.x, (z.y || 0) + 1.4, z.z));
      }
    }
    for (const a of this.actors.values()) {
      if (a.role !== 'zombie' || a.respawnT > 0) continue;
      if (near(a)) {
        const kb = computeKnockback({
          impulse: WEAPONS.cryo.knockback,
          kbResist: 0.9,
          dirX: a.x - pos.x,
          dirZ: a.z - pos.z,
          frozen: true,
        });
        a.kbX += kb.vx;
        a.kbZ += kb.vz;
        a.freezeT = WEAPONS.cryo.slowSec;
        a.model.setFrozen?.(true);
        if (this.runs(a))
          this.damageZombieActor(a, WEAPONS.cryo.dmg, owner, false, new V3(a.x, (a.y || 0) + 1.4, a.z));
      }
    }
  }

  detonateBarrel(barrel, attacker, fromNet = false) {
    if (!barrel || !barrel.active) return;
    if (this.isOnline && !fromNet) this.cb.onSend?.({ t: 'bar', i: this.map.barrels.indexOf(barrel) });
    barrel.active = false;
    barrel.group.visible = false;
    barrel.respawn = 28;
    const pos = new V3(barrel.x, 0.7, barrel.z);
    sfx.explosion();
    this.shake = Math.max(this.shake, 0.55);

    const low = new V3(pos.x, 0.35, pos.z);
    this.puffs.add(low, '#40382f', {
      n: LOW ? 5 : 10,
      size: 1.3,
      grow: 3,
      life: 1.4,
      alpha: 0.42,
      speed: 8,
      rise: 0.3,
      spread: 1,
    });
    this.puffs.add(pos, '#2b2521', {
      n: LOW ? 7 : 16,
      size: 2,
      grow: 3.4,
      life: 2.8,
      alpha: 0.5,
      speed: 3.4,
      rise: 2.8,
      spread: 1.6,
      delay: 0.35,
    });
    this.puffs.add(pos, '#ff7a22', {
      n: LOW ? 9 : 18,
      size: 1.7,
      grow: 2.5,
      life: 0.85,
      alpha: 0.16,
      speed: 4.4,
      rise: 3.4,
      spread: 1.3,
      hot: 2.6,
    });
    this.sparks.add(pos, '#ff9a3c', LOW ? 22 : 46, { speed: 2.6, size: 0.04, hot: 2, life: 0.9 });
    this.sparks.add(pos, '#2a201b', 16, { speed: 2, size: 0.1, life: 1.2 });
    this.marks.add('scorch', barrel.x, 0, barrel.z, 5.4);
    this.boom.position.set(barrel.x, 1.6, barrel.z);
    this.boom.intensity = 7;

    let blasted = 0;
    for (const z of this.zombies.slice()) {
      const d = Math.hypot(z.x - barrel.x, z.z - barrel.z);
      if (d <= 9.2) {
        const falloff = 1 - (d / 9.2) * 0.45;
        const dmg = Math.round(240 * falloff);
        const kb = computeKnockback({
          impulse: 16,
          kbResist: ZOMBIE_TYPES[z.type].kbResist,
          dirX: z.x - barrel.x,
          dirZ: z.z - barrel.z,
        });
        z.kbX += kb.vx;
        z.kbZ += kb.vz;
        z.vy = 5.2;
        this.damageZombie(z, dmg, attacker, false, new V3(z.x, (z.y || 0) + 1.4, z.z));
        blasted++;
      }
    }
    for (const a of this.actors.values()) {
      if (a.role !== 'zombie' || a.respawnT > 0) continue;
      const d = Math.hypot(a.x - barrel.x, a.z - barrel.z);
      if (d <= 9.2) {
        const kb = computeKnockback({
          impulse: 14,
          kbResist: 0.9,
          dirX: a.x - barrel.x,
          dirZ: a.z - barrel.z,
        });
        a.kbX += kb.vx;
        a.kbZ += kb.vz;
        if (this.runs(a)) this.damageZombieActor(a, 180, attacker, false, new V3(a.x, (a.y || 0) + 1.4, a.z));
        blasted++;
      }
    }
    if (attacker && attacker.id === this.localId) {
      this.cb.onToast?.(
        blasted > 0
          ? `BOOM! Barrel blasted ${blasted} ${blasted === 1 ? 'zombie' : 'zombies'}!`
          : 'BOOM! Fuel Barrel detonated!',
      );
    }
  }

  performPrimaryAction() {
    const me = this.getLocal();
    if (!me || me.escaped || me.respawnT > 0 || this.stagePhase === 'over') return;
    if (me.role === 'zombie') {
      this.zombieSlash(me);
    } else {
      this.fireWeapon(me);
    }
  }

  projectToScreen(pos) {
    const v = pos.clone().project(this.camera);
    const w = this.container.clientWidth || innerWidth;
    const h = this.container.clientHeight || innerHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      behind: v.z > 1,
      w,
      h,
    };
  }

  hasLineOfSight(fromVec, toVec) {
    if (!this.map || !this.map.solidMeshes.length) return true;
    const dir = toVec.clone().sub(fromVec);
    const dist = dir.length();
    if (dist < 0.2) return true;
    this.raycaster.set(fromVec, dir.normalize());
    this.raycaster.far = dist - 0.3;
    const hits = this.raycaster.intersectObjects(this.map.solidMeshes, false);
    this.raycaster.far = Infinity;
    return hits.length === 0;
  }

  fireWeapon(me) {
    if (this.fireCool > 0 || this.reloadT > 0) return;
    const w = WEAPONS[this.weapon];
    if (!w || this.ammo[this.weapon] <= 0) {
      this.startReload();
      return;
    }
    const over = this.overchargeT > 0;
    this.ammo[this.weapon]--;
    this.fireCool = w.fireRate * (over ? 0.72 : 1.0);
    this.recoil = 1.0;
    this.flashT = 0.06;
    this.muzzleLight.intensity = this.weapon === 'shotgun' ? 4.4 : 2.9;
    this.shake = Math.max(
      this.shake,
      this.weapon === 'shotgun' ? 0.28 : this.weapon === 'rifle' ? 0.2 : 0.07,
    );
    if (this.weapon === 'shotgun') sfx.shotgun();
    else if (this.weapon === 'rifle') sfx.rifle();
    else sfx.smg();

    // Gather all shootable targets: solid walls, explosive fuel barrels, AI zombies, AND infected actors!
    const targets = [];
    if (this.map) {
      targets.push(...this.map.solidMeshes);
      for (const b of this.map.barrels) {
        if (b.active) targets.push(...b.hitMeshes);
      }
    }
    for (const z of this.zombies) targets.push(...z.model.hitMeshes);
    for (const a of this.actors.values()) {
      if (a.role === 'zombie' && a.id !== me.id && a.respawnT <= 0 && a.model.hitMeshes) {
        targets.push(...a.model.hitMeshes);
      }
    }

    const origin = this.camera.position.clone();
    const right = new V3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const muzzle = origin
      .clone()
      .addScaledVector(right, this.ads > 0.5 ? 0 : 0.22)
      .add(new V3(0, -0.14, 0));
    const fwd = new V3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const spread = this.weapon === 'rifle' && this.ads > 0.5 ? 0.001 : w.spread;
    const tracerCol = over ? '#ff7a3a' : '#ffd39a';
    let hitAny = false;
    let hitHead = false;
    let firstTracerEnd = null;

    // Gentle mobile aim-assist: pulls crosshair center slightly toward a visible zombie/barrel
    // inside a tight 0.075 NDC cone (~4% screen width) so phone gunplay feels crisp and fair.
    let aimOffX = 0;
    let aimOffY = 0;
    if (this.touchMode) {
      let bestScore = 0.075;
      const checkAimTarget = (wx, wy, wz) => {
        const pt = new V3(wx, wy, wz);
        const dist = origin.distanceTo(pt);
        if (dist < 0.8 || dist > w.range) return;
        const proj = pt.clone().project(this.camera);
        if (proj.z > 1) return;
        const ndcD = Math.hypot(proj.x, proj.y);
        if (ndcD < bestScore && this.hasLineOfSight(origin, pt)) {
          bestScore = ndcD;
          aimOffX = proj.x * 0.72;
          aimOffY = proj.y * 0.72;
        }
      };
      for (const z of this.zombies) {
        if (z.hp > 0) checkAimTarget(z.x, (z.y || 0) + 1.15, z.z);
      }
      for (const a of this.actors.values()) {
        if (a.role === 'zombie' && a.id !== me.id && a.respawnT <= 0) {
          checkAimTarget(a.x, (a.y || 0) + 1.15, a.z);
        }
      }
      if (this.map) {
        for (const b of this.map.barrels) {
          if (b.active) checkAimTarget(b.x, 0.65, b.z);
        }
      }
    }

    for (let i = 0; i < w.pellets; i++) {
      const sx = aimOffX + (Math.random() - 0.5) * spread * 2;
      const sy = aimOffY + (Math.random() - 0.5) * spread * 2;
      this.raycaster.setFromCamera({ x: sx, y: sy }, this.camera);
      this.raycaster.far = w.range;
      const hits = this.raycaster.intersectObjects(targets, false);
      this.raycaster.far = Infinity;

      if (hits.length) {
        const h = hits[0];
        if (i === 0) firstTracerEnd = h.point.clone();
        if (i < 3) this.spawnTracer(muzzle, h.point, tracerCol);

        // 1. Explosive red fuel barrel hit?
        if (typeof h.object.userData?.barrelId === 'number') {
          const b = this.map?.barrels[h.object.userData.barrelId];
          if (b && b.active) {
            this.detonateBarrel(b, me);
            hitAny = true;
          }
          continue;
        }

        // 2. AI Zombie hit?
        const ownerGroup = h.object.userData?.owner;
        if (!ownerGroup) {
          // Solid building/wall hit -> spark impact & stop bullet!
          if (i < 3) this.spawnImpact(h.point);
          continue;
        }
        const z = this.zombies.find((it) => it.model.group === ownerGroup);
        if (z && z.hp > 0) {
          const isHead = h.object.userData.part === 'head';
          const dmg = Math.round(w.dmg * (isHead ? w.headMult : 1) * (over ? 1.35 : 1));
          const kb = computeKnockback({
            impulse: w.knockback,
            kbResist: ZOMBIE_TYPES[z.type].kbResist,
            dirX: fwd.x,
            dirZ: fwd.z,
            frozen: z.freezeT > 0,
          });
          z.kbX += kb.vx;
          z.kbZ += kb.vz;
          this.damageZombie(z, dmg, me, isHead, h.point, kb);
          this.spawnBlood(h.point, isHead);
          hitAny = true;
          if (isHead) hitHead = true;
          continue;
        }

        // 3. Infected actor (bot or online zombie player) hit?
        for (const a of this.actors.values()) {
          if (a.role === 'zombie' && a.model.group === ownerGroup && a.respawnT <= 0) {
            const isHead = h.object.userData.part === 'head';
            const dmg = Math.round(w.dmg * (isHead ? w.headMult : 1) * (over ? 1.35 : 1));
            const kb = computeKnockback({
              impulse: w.knockback,
              kbResist: 0.9,
              dirX: fwd.x,
              dirZ: fwd.z,
              frozen: a.freezeT > 0,
            });
            if (this.runs(a)) {
              a.kbX += kb.vx;
              a.kbZ += kb.vz;
            }
            this.damageZombieActor(a, dmg, me, isHead, h.point, kb);
            this.spawnBlood(h.point, isHead);
            hitAny = true;
            if (isHead) hitHead = true;
            break;
          }
        }
      } else if (i < 3) {
        const missEnd = origin.clone().addScaledVector(this.raycaster.ray.direction, Math.min(58, w.range));
        if (i === 0) firstTracerEnd = missEnd;
        this.spawnTracer(muzzle, missEnd, tracerCol);
      }
    }

    if (this.isOnline && firstTracerEnd) {
      this.cb.onSend?.({
        t: 'shot',
        sx: +muzzle.x.toFixed(1),
        sy: +muzzle.y.toFixed(1),
        sz: +muzzle.z.toFixed(1),
        ex: +firstTracerEnd.x.toFixed(1),
        ey: +firstTracerEnd.y.toFixed(1),
        ez: +firstTracerEnd.z.toFixed(1),
        c: tracerCol,
      });
    }

    if (hitAny) {
      this.hitmarkerT = hitHead ? 0.24 : 0.14;
      sfx.hit(hitHead);
      this.cb.onHitmarker?.(hitHead);
    }
    if (this.ammo[this.weapon] <= 0) this.startReload();
  }

  zombieSlash(me) {
    if (this.fireCool > 0) return;
    this.fireCool = 0.54;
    this.swingT = 1.0;
    this.shake = Math.max(this.shake, 0.13);
    sfx.claw();
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    // Snappy forward claw lunge!
    me.kbX += fwdX * 6.5;
    me.kbZ += fwdZ * 6.5;
    for (const a of this.actors.values()) {
      if (a.role !== 'human' || a.escaped || a.id === me.id) continue;
      const dx = a.x - me.x;
      const dz = a.z - me.z;
      const dist = Math.hypot(dx, dz);
      // (not somebody up on a roof or on the far side of a wall)
      if (
        dist <= 3.6 &&
        Math.abs((a.y || 0) - (me.y || 0)) < 2.2 &&
        this.hasLineOfSight(new V3(me.x, (me.y || 0) + 1.2, me.z), new V3(a.x, (a.y || 0) + 1.2, a.z))
      ) {
        const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, dist);
        if (dot > 0.28) {
          this.damageHuman(a, 36, me, me);
          this.hitmarkerT = 0.2;
          this.cb.onHitmarker?.(true);
        }
      }
    }
  }

  /** Does this device decide what happens to this actor? Players look after themselves, the host after bots. */
  runs(a) {
    return a.id === this.localId || (a.kind === 'bot' && this.isHost);
  }

  floatDamage(dmg, isHead, hitPoint) {
    if (!hitPoint) return;
    const pt = this.projectToScreen(hitPoint.clone().add(new V3(0, 0.35, 0)));
    if (pt.behind) return;
    this.cb.onFloatText?.({
      x: pt.x + (Math.random() - 0.5) * 18,
      y: pt.y,
      text: isHead ? `CRIT ${dmg}!` : String(dmg),
      head: isHead,
    });
  }

  /** kb: only for a direct shot. Online the host owns the horde: a guest shows the hit and reports the shot
      (blasts need no report: the host sees the same grenade or barrel go off). */
  damageZombie(z, dmg, attacker, isHead = false, hitPoint = null, kb = null) {
    if (!z || z.hp <= 0) return;
    z.flashT = 0.08;
    z.model.setHitFlash(true);
    if (attacker && attacker.id === this.localId) {
      this.dmgDealt += dmg;
      this.floatDamage(dmg, isHead, hitPoint);
    }
    if (!this.isHost) {
      if (kb && attacker && attacker.id === this.localId)
        this.cb.onSend?.({
          t: 'hit',
          to: this.hostId,
          z: z.id,
          d: dmg,
          h: isHead ? 1 : 0,
          kx: +kb.vx.toFixed(1),
          kz: +kb.vz.toFixed(1),
        });
      return;
    }
    z.hp -= dmg;
    if (z.hp <= 0) {
      this.dropZombie(z);
      if (this.isOnline)
        this.cb.onSend?.({
          t: 'kill',
          z: z.id,
          k: z.type,
          h: isHead ? 1 : 0,
          by: attacker ? attacker.id : '',
        });
      if (attacker && attacker.id === this.localId) this.creditKill(z.type, isHead);
    }
  }

  /** The zombie falls over and is gone. */
  dropZombie(z) {
    z.hp = 0;
    this.spawnBlood(new V3(z.x, (z.y || 0) + 1.1, z.z), true);
    this.marks.add(
      'blood',
      z.x + (Math.random() - 0.5) * 0.5,
      z.y || 0,
      z.z + (Math.random() - 0.5) * 0.5,
      z.type === 'brute' ? 2.6 : 1.8,
    );
    // it goes down and lies there for a while, then sinks away; only so many bodies at once
    z.model.die();
    while (this.dying.length >= (LOW ? 5 : 12)) {
      const old = this.dying.shift();
      this.scene.remove(old.model.group);
      old.model.dispose();
    }
    const life = LOW ? 3.5 : 7;
    this.dying.push({
      model: z.model,
      life,
      maxLife: life,
      floor: null,
      vy: 0,
      kbX: z.kbX * 0.4,
      kbZ: z.kbZ * 0.4,
    });
    this.zombies = this.zombies.filter((x) => x !== z);
  }

  creditKill(type, isHead) {
    this.kills++;
    this.streak = this.streakT > 0 ? this.streak + 1 : 1;
    this.streakT = 4.2;
    sfx.kill();
    const streakLabel =
      this.streak >= 4
        ? ' · UNSTOPPABLE!'
        : this.streak === 3
          ? ' · TRIPLE KILL!'
          : this.streak === 2
            ? ' · DOUBLE KILL!'
            : '';
    this.cb.onKillFeed?.(
      `Eliminated ${ZOMBIE_TYPES[type]?.name || 'zombie'}${isHead ? ' (HEADSHOT!)' : ''}${streakLabel}`,
    );
  }

  damageZombieActor(a, dmg, attacker, isHead = false, hitPoint = null, kb = null) {
    if (!a || a.role !== 'zombie' || a.respawnT > 0) return;
    a.flashT = 0.08;
    a.model.setHitFlash?.(true);
    if (attacker && attacker.id === this.localId) {
      this.dmgDealt += dmg;
      this.floatDamage(dmg, isHead, hitPoint);
    }
    if (!this.runs(a)) {
      // another player's zombie: their device takes the damage off
      this.cb.onSend?.({
        t: 'dmg',
        to: a.id,
        d: dmg,
        kx: kb ? +kb.vx.toFixed(1) : 0,
        kz: kb ? +kb.vz.toFixed(1) : 0,
      });
      return;
    }
    a.hp -= dmg;
    if (a.id === this.localId) {
      this.lastHurtT = this.elapsed;
      sfx.hurt();
      this.shake = Math.max(this.shake, 0.18);
      this.danger = Math.max(this.danger, 0.6);
    }
    if (a.hp <= 0) {
      a.hp = 0;
      a.respawnT = 4.0;
      a.model.group.visible = false;
      this.spawnBlood(new V3(a.x, (a.y || 0) + 1.1, a.z), true);
      if (this.isOnline) this.cb.onSend?.({ t: 'down', id: a.id, by: attacker ? attacker.id : '' });
      if (attacker && attacker.id === this.localId) this.creditDown(a);
      if (a.id === this.localId) {
        this.cb.onBanner?.('DOWNED!', 'Respawning as Zombie in 4s...');
      }
    }
  }

  creditDown(a) {
    this.kills++;
    sfx.kill();
    this.cb.onKillFeed?.(`Downed infected ${a.name}!`);
  }

  damageHuman(target, dmg, attacker, sourcePos = null) {
    if (!target || target.role !== 'human' || target.escaped || this.finished) return;
    if (target.id === this.localId && this.spawnGraceT > 0) return;
    target.model.setHitFlash?.(true);
    setTimeout(() => target.model?.setHitFlash?.(false), 90);
    if (!this.runs(target)) {
      // another player: their device takes the damage off (and turns them when it is too much)
      this.cb.onSend?.({
        t: 'dmg',
        to: target.id,
        d: dmg,
        by: attacker ? attacker.id : '',
        sx: sourcePos ? +num(sourcePos.x).toFixed(1) : target.x,
        sz: sourcePos ? +num(sourcePos.z).toFixed(1) : target.z,
      });
      return;
    }
    target.hp = Math.max(0, target.hp - dmg);
    if (target.id === this.localId) {
      sfx.hurt();
      this.shake = Math.max(this.shake, 0.3);
      this.danger = Math.max(this.danger, 0.7);
      if (sourcePos) {
        const dx = sourcePos.x - target.x;
        const dz = sourcePos.z - target.z;
        const worldAng = Math.atan2(dx, -dz);
        this.cb.onHurtDir?.(worldAng + this.yaw);
      }
    }
    if (target.hp <= 0) {
      if (attacker && attacker.id === this.localId) this.infections++;
      if (this.isOnline) this.cb.onSend?.({ t: 'inf', id: target.id, by: attacker ? attacker.id : '' });
      this.infectActor(target, attacker ? attacker.name : 'Horde');
    }
  }

  infectActor(target, byName = 'Horde') {
    if (!target || target.role === 'zombie') return;
    target.role = 'zombie';
    target.hp = 180;
    target.maxHp = 180;
    target.respawnT = 0;
    target.freezeT = 0;
    const isLocal = target.id === this.localId;
    this.scene.remove(target.model.group);
    target.model.dispose();
    target.model = createZombieModel({ type: 'runner', name: target.name, isLocal });
    target.model.group.position.set(target.x, target.y || 0, target.z);
    if (isLocal) target.model.group.visible = false;
    this.scene.add(target.model.group);
    sfx.infect();
    this.cb.onKillFeed?.(`${byName} infected ${target.name}!`);
    if (isLocal) {
      this.switchLamp(false);
      this.adsHeld = false;
      this.cb.onScope?.(false);
      this.vm.setActive('claws');
      this.cb.onInfected?.(true);
      this.cb.onBanner?.('INFECTED!', 'Track red prey markers & hunt the remaining squad!');
    }
  }

  spawnZombieNear(anchorX, anchorZ, minDist = 22, maxDist = 42, typeOverride = null) {
    if (!this.map || this.zombies.length >= this.diff.maxZ) return;
    let sx = anchorX;
    let sz = anchorZ;
    for (let attempt = 0; attempt < 8; attempt++) {
      const ang = this.rng() * Math.PI * 2;
      const dist = minDist + this.rng() * (maxDist - minDist);
      const tx = anchorX + Math.cos(ang) * dist;
      const tz = anchorZ + Math.sin(ang) * dist;
      const res = resolveCircleAABB(tx, tz, 0.7, this.map.colliders, this.map.bounds, 0, this.map.ramps);
      sx = res.x;
      sz = res.z;
      if (Math.hypot(sx - anchorX, sz - anchorZ) >= minDist * 0.65) break;
    }

    const r = this.rng();
    this.addZombie(typeOverride || (r < 0.2 ? 'brute' : r < 0.45 ? 'leaper' : 'runner'), sx, sz);
  }

  addZombie(type, sx, sz, id = `z${++this.zSeq}`) {
    const def = ZOMBIE_TYPES[type];
    const model = createZombieModel({ type });
    model.group.position.set(sx, 0, sz);
    this.scene.add(model.group);
    const z = {
      id,
      type,
      model,
      x: sx,
      y: 0,
      z: sz,
      vy: 0,
      kbX: 0,
      kbZ: 0,
      rotY: 0,
      hp: Math.round(def.hp * this.diff.zHp),
      maxHp: Math.round(def.hp * this.diff.zHp),
      freezeT: 0,
      flashT: 0,
      atkCool: 0,
      leapCool: def.leapCool || 0,
      steerSide: this.rng() < 0.5 ? 1 : -1,
      steerT: 0,
      walkPhase: this.rng() * 6,
      targetX: sx,
      targetY: 0,
      targetZ: sz,
      targetRotY: 0,
    };
    this.zombies.push(z);
    return z;
  }

  spawnTracer(from, end, color = '#ffd39a') {
    // (it is seen from a little way off: right in front of the eye it would be as thick as a plank)
    const far = from.distanceTo(end);
    if (far < 3) return;
    const start = from.clone().lerp(end, Math.min(0.5, (2.6 + Math.random() * 3) / far));
    const dist = start.distanceTo(end);
    const geo = new THREE.CylinderGeometry(0.012, 0.005, dist, 5, 1, true);
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.fxGroup.add(mesh);
    this.fx.push({ mesh, life: 0.085, maxLife: 0.085 });
  }

  spawnBurst(pos, color = '#ffb050', count = 10) {
    this.sparks.add(pos, color, count, { hot: 2 });
  }

  /** A bullet meets a wall: hot sparks, chips and a puff of dust. */
  spawnImpact(pos) {
    this.sparks.add(pos, '#ffbe6a', 4, { speed: 0.7, size: 0.016, hot: 3.5, life: 0.3 });
    this.sparks.add(pos, '#6f6a62', 3, { speed: 0.45, size: 0.028, life: 0.5 });
    this.puffs.add(pos, '#a39a8c', {
      n: 2,
      size: 0.22,
      grow: 3.4,
      life: 0.7,
      alpha: 0.42,
      speed: 0.4,
      rise: 0.4,
    });
  }

  spawnBlood(pos, much = false) {
    this.sparks.add(pos, '#3d0605', much ? 14 : 6, { speed: 0.55, size: 0.03, life: 0.6 });
    this.puffs.add(pos, '#4d0a08', {
      n: much ? 4 : 2,
      size: much ? 0.36 : 0.24,
      grow: 2.6,
      life: 0.45,
      alpha: 0.62,
      speed: 0.6,
      rise: 0.1,
    });
  }

  /** Every message comes from another player's browser, so each number is checked before use. */
  applyNetMsg(from, m) {
    if (this.mode !== 'match' || !this.isOnline || !m) return;
    const a = this.actors.get(from);
    if (!a || a.kind !== 'remote') return;
    const me = this.getLocal();
    if (m.t === 'st') {
      a.targetX = num(m.x, a.targetX);
      a.targetY = num(m.y, a.targetY);
      a.targetZ = num(m.z, a.targetZ);
      a.targetRotY = num(m.r, a.targetRotY);
      a.moving = !!m.mv;
      if (m.role === 'zombie' && a.role === 'human') this.infectActor(a, 'Horde');
      a.hp = clamp(num(m.hp, a.hp), 0, a.maxHp);
      a.respawnT = m.dn ? 1 : 0;
      if (m.esc && !a.escaped) this.boardChopper(a);
    } else if (m.t === 'world') {
      if (from === this.hostId && !this.isHost && !this.finished) this.applyWorld(m);
    } else if (m.t === 'over') {
      if (from === this.hostId && !this.isHost)
        this.finishRound({
          winner: m.w === 'humans' ? 'humans' : 'zombies',
          reason: String(m.r || '').slice(0, 80),
        });
    } else if (m.t === 'hit') {
      const z = this.isHost && this.zombies.find((it) => it.id === m.z);
      if (!z) return;
      z.kbX += clamp(num(m.kx), -20, 20);
      z.kbZ += clamp(num(m.kz), -20, 20);
      this.damageZombie(z, clamp(num(m.d), 0, 200), a, !!m.h);
    } else if (m.t === 'kill') {
      if (from !== this.hostId) return;
      const z = this.zombies.find((it) => it.id === m.z);
      if (z) this.dropZombie(z);
      if (m.by === this.localId) this.creditKill(m.k, !!m.h);
    } else if (m.t === 'dmg') {
      if (!me) return;
      const d = clamp(num(m.d), 0, 200);
      const by = this.actors.get(m.by) || null;
      if (me.role === 'human') this.damageHuman(me, d, by, { x: num(m.sx, me.x), z: num(m.sz, me.z) });
      else if (me.respawnT <= 0) {
        me.kbX += clamp(num(m.kx), -20, 20);
        me.kbZ += clamp(num(m.kz), -20, 20);
        this.damageZombieActor(me, d, a);
      }
    } else if (m.t === 'down') {
      if (m.by === this.localId) this.creditDown(a);
    } else if (m.t === 'inf') {
      const by = this.actors.get(m.by);
      if (m.by === this.localId) this.infections++;
      this.infectActor(a, by ? by.name : 'Horde');
    } else if (m.t === 'bar') {
      this.detonateBarrel(this.map?.barrels[m.i], a, true);
    } else if (m.t === 'shot') {
      const v = [m.sx, m.sy, m.sz, m.ex, m.ey, m.ez];
      if (v.every(Number.isFinite))
        this.spawnTracer(
          new V3(v[0], v[1], v[2]),
          new V3(v[3], v[4], v[5]),
          /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : '#ffd39a',
        );
    } else if (m.t === 'cryo') {
      if (![m.x, m.y, m.z, m.vx, m.vy, m.vz].every(Number.isFinite) || this.grenades.length > 24) return;
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.17, 14),
        new THREE.MeshStandardMaterial({ color: '#7d8d96', roughness: 0.35, metalness: 0.7 }),
      );
      mesh.position.set(m.x, m.y, m.z);
      this.fxGroup.add(mesh);
      this.grenades.push({ mesh, vx: m.vx, vy: m.vy, vz: m.vz, fuse: 1.35, ownerId: from });
    }
  }

  /** A guest follows the host's picture of the match: the phase, the beacons and the whole horde. */
  applyWorld(m) {
    if (Array.isArray(m.beacons))
      this.beacons.forEach((b, i) => {
        const s = m.beacons[i];
        if (!s || !['idle', 'charging', 'online'].includes(s.s)) return;
        const was = b.state;
        b.state = s.s;
        b.progress = clamp(num(s.p, b.progress), 0, b.holdSec);
        if (was === 'idle' && b.state !== 'idle') this.stageEvent({ type: 'beacon_started', ...b });
        if (was !== 'online' && b.state === 'online') this.stageEvent({ type: 'beacon_online', ...b });
      });
    this.stageTimer = Math.max(0, num(m.timer, this.stageTimer));
    if (['start', 'roam', 'extract'].includes(m.phase) && m.phase !== this.stagePhase) {
      this.stagePhase = m.phase;
      if (m.phase === 'roam') this.stageEvent('horde_released');
      if (m.phase === 'extract') this.stageEvent('extract_started');
    }
    if (!Array.isArray(m.z)) return;
    const types = Object.keys(ZOMBIE_TYPES);
    const seen = new Set();
    for (const s of m.z.slice(0, 40)) {
      if (!Array.isArray(s) || !types[s[1]] || !s.slice(2, 7).every(Number.isFinite)) continue;
      const id = String(s[0]);
      seen.add(id);
      let z = this.zombies.find((it) => it.id === id);
      if (!z) {
        z = this.addZombie(types[s[1]], s[2], s[4], id);
        z.y = s[3];
      }
      z.targetX = s[2];
      z.targetY = s[3];
      z.targetZ = s[4];
      z.targetRotY = s[5];
      z.hp = Math.max(1, (s[6] / 100) * z.maxHp);
      const frozen = !!s[7];
      if (frozen !== z.freezeT > 0) z.model.setFrozen(frozen);
      z.freezeT = frozen ? 1 : 0;
    }
    for (const z of this.zombies.slice()) if (!seen.has(z.id)) this.dropZombie(z);
  }

  /** Somebody left the match (or the room). If they were running the horde, the next player in the list, the same
      one on every device, takes it over from where the last snapshot left it. */
  playerLeft(id) {
    const a = this.actors.get(id);
    if (this.mode !== 'match' || !this.isOnline || !a || a.kind !== 'remote') return;
    this.scene.remove(a.model.group);
    a.model.dispose();
    this.actors.delete(id);
    this.order = this.order.filter((x) => x !== id);
    if (!this.finished) this.cb.onKillFeed?.(`${a.name} left the match`);
    if (id === this.hostId) {
      this.hostId = this.order[0] || this.localId;
      if (this.hostId === this.localId) this.takeOver();
    }
  }

  takeOver() {
    if (this.isHost) return;
    this.isHost = true;
    this.hostId = this.localId;
    for (const z of this.zombies) {
      z.vy = z.kbX = z.kbZ = 0;
      if (z.freezeT > 0) z.freezeT = WEAPONS.cryo.slowSec / 2;
      // its own numbers from here on, clear of the old host's
      this.zSeq = Math.max(this.zSeq, parseInt(z.id.slice(1), 10) || 0);
    }
    if (this.stagePhase === 'start' && this.stageTimer <= 0) this.stageTimer = 0.5;
  }

  /** The connection dropped: carry on alone rather than freeze. */
  goSolo() {
    if (this.mode !== 'match' || !this.isOnline) return;
    for (const a of [...this.actors.values()]) if (a.kind === 'remote') this.playerLeft(a.id);
    this.takeOver();
    this.isOnline = false;
  }

  loop(now) {
    this.raf = requestAnimationFrame((t) => this.loop(t));
    this.frame++;
    const gap = Math.max(0.001, (now - this.lastFrame) / 1000);
    const dt = Math.min(0.05, gap);
    this.lastFrame = Math.max(now, this.lastFrame);
    if (this.opening) return;
    this.pace.tick(gap);

    if (this.mode === 'showroom') {
      this.elapsed += dt;
      REAL.tick(dt);
      if (this.frame % 24 === 0) warmModels(); // so no one's first appearance in a match makes it stutter
      const eye = this.showCam.position;
      const sway = Math.sin(this.elapsed * 0.22);
      const wide = this.aspect < 0.85;
      eye.set(1.5 + sway * 0.8, 1.7 + Math.sin(this.elapsed * 0.31) * 0.08, wide ? 11.4 : 9.6);
      this.showCam.lookAt(wide ? 0.8 : 0.9, 1.45, 0);
      this.showChopper.update(dt, 11 + Math.sin(this.elapsed * 0.7) * 0.5);
      for (const m of this.showModels) m.animate(dt, eye);
      for (const d of this.showDead) {
        const p = d.m.group.position;
        p.z += d.v * dt;
        if (p.z > 1.4) p.z = -22;
        d.m.animate(dt, eye);
      }
      const flip = Math.sin(this.elapsed * 11) > 0;
      this.showSirenR.visible = flip;
      this.showSirenB.visible = !flip;
      this.renderer.autoClear = true;
      this.renderer.render(this.showScene, this.showCam);
      return;
    }

    // a slow phone takes several steps a frame instead of playing in slow motion (online, where everyone shares
    // the clock, it catches up on longer gaps too)
    if (!this.paused || this.isOnline) {
      this.advance(Math.min(gap, this.isOnline ? 1 : 0.15));
      this.emitHud();
    }
    this.updateCamera(dt);
    REAL.tick(dt);
    this.map?.follow(this.camera.position.x, this.camera.position.z);
    // what is held turns with the view, so sun, sky and lamps fall on it from where they really are
    this.vmCam.quaternion.copy(this.camera.quaternion);
    REAL.lampAt(this.camera.position.x, this.camera.position.z, this.vmLamp.color).multiplyScalar(0.5);
    this.renderer.autoClear = false;
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.vm.root.visible && !this.finished && !this.getLocal()?.escaped) {
      this.renderer.clearDepth();
      this.renderer.render(this.vmScene, this.vmCam);
    }
  }

  updateMatch(dt) {
    this.elapsed += dt;
    if (this.fireCool > 0) this.fireCool = Math.max(0, this.fireCool - dt);
    if (this.cryoCool > 0) this.cryoCool = Math.max(0, this.cryoCool - dt);
    if (this.rageCool > 0) this.rageCool = Math.max(0, this.rageCool - dt);
    if (this.rageT > 0) this.rageT = Math.max(0, this.rageT - dt);
    if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dt);
    if (this.overchargeT > 0) this.overchargeT = Math.max(0, this.overchargeT - dt);
    if (this.spawnGraceT > 0) this.spawnGraceT = Math.max(0, this.spawnGraceT - dt);
    if (this.streakT > 0) this.streakT = Math.max(0, this.streakT - dt);
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 5.5);
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
    if (this.equipT > 0) this.equipT = Math.max(0, this.equipT - dt * 4.5);
    if (this.swingT > 0) this.swingT = Math.max(0, this.swingT - dt * 2.8);
    if (this.hitmarkerT > 0) this.hitmarkerT = Math.max(0, this.hitmarkerT - dt);
    if (this.alarmCool > 0) this.alarmCool = Math.max(0, this.alarmCool - dt);
    if (this.chopperCool > 0) this.chopperCool = Math.max(0, this.chopperCool - dt);
    if (this.growlCool > 0) this.growlCool = Math.max(0, this.growlCool - dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.swayX = damp(this.swayX, 0, 10, dt);
    this.swayY = damp(this.swayY, 0, 10, dt);
    this.muzzleLight.intensity = damp(this.muzzleLight.intensity, 0, 28, dt);
    this.vmFlash.intensity = this.muzzleLight.intensity * 0.5;
    this.boom.intensity = damp(this.boom.intensity, 0, 7, dt);

    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        this.reloadT = 0;
        const w = WEAPONS[this.weapon];
        if (w) this.ammo[this.weapon] = w.mag;
      }
    }

    const me = this.getLocal();
    const wantAds =
      this.adsHeld &&
      !this.fullMapOpen &&
      me &&
      me.role === 'human' &&
      this.weapon === 'rifle' &&
      this.reloadT <= 0;
    const prevScoped = this.ads > 0.72;
    this.ads = damp(this.ads, wantAds ? 1 : 0, 14, dt);
    const nowScoped = this.ads > 0.72;
    if (nowScoped !== prevScoped) this.cb.onScope?.(nowScoped);

    if (
      this.firing &&
      !this.fullMapOpen &&
      me &&
      (me.role === 'zombie' || (WEAPONS[this.weapon]?.auto && this.reloadT <= 0))
    ) {
      this.performPrimaryAction();
    }

    // Open-World Objective State Machine (authoritative on host / solo)
    if (this.stagePhase !== 'over' && this.isHost) {
      const triggeringIds = [];
      const nearIds = [];
      if (this.stagePhase === 'roam') {
        for (const b of this.beacons) {
          for (const a of this.actors.values()) {
            if (a.role !== 'human' || a.escaped) continue;
            const d = Math.hypot(a.x - b.x, a.z - b.z);
            if (d <= b.radius) triggeringIds.push(b.id);
            if (d <= b.radius + 5.5) nearIds.push(b.id);
          }
        }
      }

      const next = advanceOpenWorldState({
        phase: this.stagePhase,
        timer: this.stageTimer,
        beacons: this.beacons,
        triggeringIds,
        nearIds,
        dt,
      });
      this.stagePhase = next.phase;
      this.stageTimer = next.timer;
      this.beacons = next.beacons;

      for (const ev of next.events) this.stageEvent(ev);

      if (this.stagePhase === 'roam' || this.stagePhase === 'extract') {
        this.spawnTimer -= dt;
        const chargingAny = this.beacons.some((b) => b.state === 'charging');
        if (this.spawnTimer <= 0) {
          this.spawnTimer = (chargingAny || this.stagePhase === 'extract' ? 2.2 : 3.6) * this.diff.spawnRate;
          // around you; online (or once you are out) around any survivor still in the field
          const left = [...this.actors.values()].filter((a) => a.role === 'human' && !a.escaped);
          const anchor =
            !this.isOnline && me && !me.escaped
              ? me
              : left[Math.floor(this.rng() * left.length)] || this.mapMeta.spawn;
          this.spawnZombieNear(anchor.x, anchor.z, 26, 46);
        }
      }
    }

    // Update map visuals, atmosphere & barrel respawns
    if (this.map) {
      this.map.updateAtmosphere?.(dt, this.elapsed);
      for (const br of this.map.barrels) {
        if (!br.active) {
          br.respawn -= dt;
          if (br.respawn <= 0) {
            br.active = true;
            br.group.visible = true;
          }
        }
      }
      for (let i = 0; i < this.map.beacons.length; i++) {
        const st = this.beacons[i];
        this.map.beacons[i].setState(st.state, st.progress / Math.max(1, st.holdSec), this.elapsed);
      }
      const isExtract = this.stagePhase === 'extract';
      this.map.lzBeam.material.opacity = isExtract ? 0.62 + Math.sin(this.elapsed * 5) * 0.18 : 0.12;
      this.map.lzRing.material.opacity = isExtract ? 0.95 : 0.55;
      const chopperTargetY = isExtract ? 0.25 : this.stagePhase === 'over' ? 28 : 24;
      this.map.chopper.update(dt, chopperTargetY);
      if (isExtract && this.chopperCool <= 0) {
        this.chopperCool = 0.24;
        const dLz = me ? Math.hypot(me.x - this.mapMeta.lz.x, me.z - this.mapMeta.lz.z) : 40;
        sfx.chopper(clamp(1.2 - dLz / 100, 0.25, 1));
      }
    }

    // Update scattered open-world pickups
    if (this.map) {
      for (const p of this.map.pickups) {
        if (!p.active) {
          p.respawn -= dt;
          if (p.respawn <= 0) {
            p.active = true;
            p.mesh.visible = true;
          }
          continue;
        }
        if (
          me &&
          me.role === 'human' &&
          !me.escaped &&
          Math.abs((me.y || 0) - (p.y || 0)) < 1.8 &&
          Math.hypot(me.x - p.x, me.z - p.z) < 1.8 &&
          (p.kind !== 'heal' || me.hp < me.maxHp) // a medkit is left for when you need it
        ) {
          p.active = false;
          p.mesh.visible = false;
          p.respawn = 20;
          if (p.kind === 'heal') {
            sfx.pickup();
            me.hp = Math.min(me.maxHp, me.hp + 45);
            this.cb.onToast?.('+45 HP Medkit!');
          } else if (p.kind === 'boost') {
            sfx.boost();
            this.boostT = 10;
            this.stamina = 100;
            this.cb.onToast?.('ADRENALINE! +35% Speed (10s)');
          } else {
            sfx.overcharge();
            this.ammo.smg = WEAPONS.smg.mag;
            this.ammo.shotgun = WEAPONS.shotgun.mag;
            this.ammo.rifle = WEAPONS.rifle.mag;
            this.cryoCool = 0;
            this.overchargeT = 10;
            this.cb.onToast?.('OVERCHARGE! Full Ammo + 10s Rapid Damage!');
          }
        }
      }
    }

    // Update local player (including Zombie HP regen & respawn!)
    if (me && !me.escaped && this.stagePhase !== 'over') {
      if (me.respawnT > 0) {
        me.respawnT -= dt;
        if (me.respawnT <= 0) {
          me.respawnT = 0;
          me.hp = me.maxHp;
          me.x = this.mapMeta.spawn.x + 12;
          me.z = this.mapMeta.spawn.z - 8;
          me.y = 0;
          this.danger = 0;
          this.cb.onToast?.('Respawned! Back on the hunt!');
        }
      } else {
        if (me.role === 'zombie' && this.elapsed - this.lastHurtT > 3.5 && me.hp < me.maxHp) {
          me.hp = Math.min(me.maxHp, me.hp + 9 * dt);
        }
        this.updateLocalPlayer(me, dt);
      }
    }

    // Update bots & remotes (BOTH Human bots AND Infected Zombie bots!)
    const lz = this.mapMeta.lz;
    for (const a of this.actors.values()) {
      if (a.escaped) continue;
      if (a.flashT > 0) {
        a.flashT -= dt;
        if (a.flashT <= 0) a.model.setHitFlash?.(a.freezeT > 0);
      }
      if (a.freezeT > 0) {
        a.freezeT -= dt;
        if (a.freezeT <= 0) a.model.setFrozen?.(false);
      }
      if (a.kind === 'remote' && a.respawnT > 0) {
        // down, until their own device brings them back
        a.model.group.visible = false;
        a.x = a.targetX;
        a.y = a.targetY;
        a.z = a.targetZ;
        continue;
      }
      if (a.id !== this.localId && a.respawnT > 0) {
        a.respawnT -= dt;
        if (a.respawnT <= 0) {
          a.respawnT = 0;
          a.hp = a.maxHp;
          a.x = this.mapMeta.spawn.x + (this.rng() - 0.5) * 14;
          a.z = this.mapMeta.spawn.z - 12;
          a.y = 0;
          a.model.group.visible = true;
        }
        continue;
      }

      if (a.role === 'human' && this.stagePhase !== 'over') a.survivedSec += dt;
      if (a.kind === 'bot' && this.isHost) {
        if (a.role === 'human') this.updateAiSurvivor(a, dt, me);
        else this.updateAiZombieActor(a, dt);
      } else if (a.kind === 'remote') {
        a.x = damp(a.x, a.targetX, 12, dt);
        a.y = damp(a.y, a.targetY, 12, dt);
        a.z = damp(a.z, a.targetZ, 12, dt);
        a.rotY = dampAngle(a.rotY, a.targetRotY, 12, dt);
      }
      // (another player boards when their own device says so)
      if (
        this.stagePhase === 'extract' &&
        a.role === 'human' &&
        this.runs(a) &&
        Math.hypot(a.x - lz.x, a.z - lz.z) <= lz.radius
      ) {
        this.boardChopper(a);
        continue;
      }
      a.model.group.position.set(a.x, a.y || 0, a.z);
      a.model.group.rotation.y = a.rotY;
      if (a.id !== this.localId && me && !me.escaped) {
        a.model.group.visible = a.respawnT <= 0 && Math.hypot(a.x - me.x, a.z - me.z) >= 2.0;
      }
      if (a.role === 'zombie') a.model.setHpRatio?.(a.hp / Math.max(1, a.maxHp), this.camera.position);
      if (a.id !== this.localId) a.model.animate(dt, this.camera.position);
    }

    // Update AI Zombies + soft zombie-zombie separation so hordes fan out organically!
    for (const z of this.zombies) this.updateZombie(z, dt);
    for (let i = 0; this.isHost && i < this.zombies.length; i++) {
      const a = this.zombies[i];
      for (let j = i + 1; j < this.zombies.length; j++) {
        const b = this.zombies[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 1.15) {
          const push = (1.15 - d) * 0.4;
          a.x -= (dx / d) * push;
          a.z -= (dz / d) * push;
          b.x += (dx / d) * push;
          b.z += (dz / d) * push;
        }
      }
    }

    // Bodies: thrown back by the shot, falling to whatever is under them, then sinking away
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      const p = d.model.group.position;
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.model.group);
        d.model.dispose();
        this.dying.splice(i, 1);
        continue;
      }
      const res = resolveCircleAABB(
        p.x + d.kbX * dt,
        p.z + d.kbZ * dt,
        0.4,
        this.map.colliders,
        this.map.bounds,
        p.y,
        this.map.ramps,
      );
      const slow = Math.exp(-dt * 5);
      d.kbX *= slow;
      d.kbZ *= slow;
      p.x = res.x;
      p.z = res.z;
      if (d.life > 0.9) {
        d.vy -= 20 * dt;
        p.y = Math.max(res.floorY, p.y + d.vy * dt);
        if (p.y <= res.floorY) d.vy = 0;
      } else p.y -= dt * 0.5;
      d.model.animate(dt, this.camera.position);
    }

    // Update Cryo Grenades WITH true wall & rooftop collision!
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vy -= 18 * dt;
      const nx = g.mesh.position.x + g.vx * dt;
      const ny = g.mesh.position.y + g.vy * dt;
      const nz = g.mesh.position.z + g.vz * dt;
      const res = resolveCircleAABB(nx, nz, 0.16, this.map.colliders, this.map.bounds, ny, this.map.ramps);
      if (Math.abs(res.x - nx) > 0.01) g.vx *= -0.45;
      if (Math.abs(res.z - nz) > 0.01) g.vz *= -0.45;
      g.mesh.position.x = res.x;
      g.mesh.position.z = res.z;
      g.mesh.position.y = ny;
      g.mesh.rotation.x += dt * 8;
      const floor = res.floorY + 0.14;
      if (g.mesh.position.y <= floor) {
        g.mesh.position.y = floor;
        g.vy *= -0.35;
        g.vx *= 0.6;
        g.vz *= 0.6;
      }
      if (g.fuse <= 0) {
        const pos = g.mesh.position.clone();
        this.fxGroup.remove(g.mesh);
        g.mesh.geometry.dispose();
        g.mesh.material.dispose();
        this.grenades.splice(i, 1);
        this.detonateCryo(pos, g.ownerId);
      }
    }

    // Update FX
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.fxGroup.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
        this.fx.splice(i, 1);
      } else {
        const t = f.life / f.maxLife;
        if (f.mesh.material) f.mesh.material.opacity = t;
        if (f.grow) f.mesh.scale.setScalar(1 + (1 - t) * 0.25);
      }
    }
    this.sparks.update(dt);
    this.puffs.update(dt);

    this.vm.update({
      recoil: this.recoil,
      flash: this.flashT > 0,
      walkBob: this.walkBob,
      swing: 1 - this.swingT,
      swayX: this.swayX,
      swayY: this.swayY,
      equipT: this.equipT,
      ads: this.ads,
      reload: this.reloadT > 0 ? 1 - this.reloadT / Math.max(0.1, this.reloadDur) : 0,
    });
    this.updateViewmodelFraming(me);

    // (also when the chopper leaves: the timer has already set the phase to 'over'. Online the host decides)
    if (this.stagePhase !== 'start' && !this.finished && this.isHost) {
      const aliveHumans = [...this.actors.values()].filter((a) => a.role === 'human' && !a.escaped).length;
      const extractedHumans = [...this.actors.values()].filter((a) => a.escaped).length;
      const outcome = evaluateEscapeOutcome({
        aliveHumans,
        extractedHumans,
        stagePhase: this.stagePhase,
      });
      if (outcome.over) {
        if (this.isOnline) this.cb.onSend?.({ t: 'over', w: outcome.winner, r: outcome.reason });
        this.finishRound(outcome);
      }
    }

    // the red edge: a flash when hurt, then a glow that stays while health is low and goes as it comes back
    const low = me && !me.escaped && !this.finished ? clamp((0.45 - me.hp / me.maxHp) * 1.6, 0, 0.72) : 0;
    this.danger = me && me.respawnT > 0 ? 0.6 : damp(this.danger, low, 5, dt);
    this.cb.onDanger?.(this.danger < 0.02 ? 0 : this.danger);

    if (this.finished) return;
    if (this.isOnline && me && this.elapsed - this.lastStateSend > 1 / 15) {
      this.lastStateSend = this.elapsed;
      this.cb.onSend?.({
        t: 'st',
        x: +me.x.toFixed(2),
        y: +(me.y || 0).toFixed(2),
        z: +me.z.toFixed(2),
        r: +me.rotY.toFixed(2),
        mv: me.moving ? 1 : 0,
        hp: Math.round(me.hp),
        role: me.role,
        esc: me.escaped ? 1 : 0,
        dn: me.respawnT > 0 ? 1 : 0,
      });
    }
    if (this.isOnline && this.isHost && this.elapsed - this.lastWorldSend > 0.1) {
      this.lastWorldSend = this.elapsed;
      this.cb.onSend?.({
        t: 'world',
        phase: this.stagePhase,
        timer: +this.stageTimer.toFixed(1),
        beacons: this.beacons.map((b) => ({ s: b.state, p: +b.progress.toFixed(1) })),
        z: this.zombies.map((z) => [
          z.id,
          Object.keys(ZOMBIE_TYPES).indexOf(z.type),
          +z.x.toFixed(2),
          +z.y.toFixed(2),
          +z.z.toFixed(2),
          +z.rotY.toFixed(2),
          Math.ceil((z.hp / z.maxHp) * 100),
          z.freezeT > 0 ? 1 : 0,
        ]),
      });
    }
  }

  /** Something happened in the match: the sound and the message for everyone, and on the host the horde it wakes. */
  stageEvent(ev) {
    const spawn = (...args) => this.isHost && this.spawnZombieNear(...args);
    if (ev === 'horde_released') {
      for (let i = 0; i < 10; i++) {
        const b = this.beacons[i % this.beacons.length];
        spawn(b.x, b.z, 8, 28, i === 0 ? 'brute' : null);
      }
      sfx.growl();
      this.cb.onBanner?.('HORDE ACTIVE!', 'Roam freely & power all 3 Evac Beacons!');
    } else if (ev.type === 'beacon_started') {
      sfx.alarm();
      sfx.growl();
      this.cb.onBanner?.(`CHARGING ${ev.label}!`, 'Hold position — horde incoming!');
      const b = this.beacons.find((x) => x.id === ev.id);
      if (b) for (let i = 0; i < 4; i++) spawn(b.x, b.z, 22, 34, i === 0 ? 'leaper' : null);
    } else if (ev.type === 'beacon_online') {
      sfx.beaconOnline();
      for (const a of this.actors.values())
        if (a.role === 'human' && !a.escaped && this.runs(a)) a.hp = Math.min(a.maxHp, a.hp + 25);
      const done = this.beacons.filter((x) => x.state === 'online').length;
      const left = this.beacons.length - done;
      this.cb.onKillFeed?.(`${ev.label} ONLINE (${done}/${this.beacons.length})! +25 HP`);
      if (left > 0)
        this.cb.onBanner?.(`${ev.label} ONLINE!`, `${left} ${left === 1 ? 'beacon' : 'beacons'} left!`);
    } else if (ev === 'extract_started') {
      sfx.alarm();
      this.cb.onBanner?.('CHOPPER INBOUND!', 'Sprint to the Green Evac LZ before takeoff!');
      const lz = this.mapMeta.lz;
      for (let i = 0; i < 5; i++) spawn(lz.x, lz.z, 24, 38, i === 0 ? 'brute' : null);
    }
  }

  boardChopper(a) {
    a.escaped = true;
    a.model.group.visible = false;
    this.cb.onKillFeed?.(`${a.name} boarded the chopper!`);
    if (a.id === this.localId) {
      this.adsHeld = false;
      this.cb.onBanner?.('ESCAPED!', 'You made it onto the rescue chopper!');
      sfx.win();
    }
  }

  updateLocalPlayer(me, dt) {
    const f = this.fullMapOpen
      ? 0
      : (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) -
        (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0) -
        this.joy.y;
    const s = this.fullMapOpen
      ? 0
      : (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) -
        (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0) +
        this.joy.x;
    const moving = Math.abs(f) > 0.05 || Math.abs(s) > 0.05;
    const wantsSprint = (this.keys.has('shift') || this.touchSprint) && moving && this.ads < 0.3;
    if (this.stamina <= 1) this.winded = true;
    else if (this.stamina >= 25) this.winded = false;
    const sprinting = wantsSprint && (!this.winded || this.boostT > 0);
    this.sprinting = sprinting;
    if (sprinting && this.boostT <= 0) this.stamina = Math.max(0, this.stamina - 15 * dt);
    else this.stamina = Math.min(100, this.stamina + 26 * dt);

    const baseFov = this.aspect < 0.85 ? 82 : 74;
    const targetFov =
      this.ads > 0.05
        ? baseFov - this.ads * 34
        : this.boostT > 0 || this.rageT > 0
          ? baseFov + 10
          : sprinting
            ? baseFov + 7
            : baseFov;
    this.fov = damp(this.fov, targetFov, 11, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.05) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    const boostMult = this.boostT > 0 ? 1.35 : 1.0;
    const adsMult = this.ads > 0.4 ? 0.6 : 1.0;
    const baseSpd =
      (me.role === 'zombie' ? (this.rageT > 0 ? 10.8 : 8.2) : sprinting ? 9.9 : 7.1) *
      boostMult *
      adsMult *
      (me.freezeT > 0 ? WEAPONS.cryo.slowMult : 1);
    if (moving) {
      const fx = -Math.sin(this.yaw);
      const fz = -Math.cos(this.yaw);
      const rx = Math.cos(this.yaw);
      const rz = -Math.sin(this.yaw);
      const vx = fx * f + rx * s;
      const vz = fz * f + rz * s;
      const len = Math.hypot(vx, vz) || 1;
      me.x += (vx / len) * baseSpd * dt;
      me.z += (vz / len) * baseSpd * dt;
      me.moving = true;
      this.walkBob += dt * (sprinting ? 13 : 9);
    } else {
      me.moving = false;
    }

    // Apply decaying lunge / knockback velocity on local player
    me.x += (me.kbX || 0) * dt;
    me.z += (me.kbZ || 0) * dt;
    const dampK = Math.exp(-dt * 9);
    me.kbX = (me.kbX || 0) * dampK;
    me.kbZ = (me.kbZ || 0) * dampK;

    me.rotY = this.yaw + Math.PI;
    me.vy -= 22 * dt;
    me.y += me.vy * dt;
    const res = resolveCircleAABB(
      me.x,
      me.z,
      0.42,
      this.map.colliders,
      this.map.bounds,
      me.y,
      this.map.ramps,
    );
    me.x = res.x;
    me.z = res.z;
    if (me.y <= res.floorY) {
      me.y = res.floorY;
      me.vy = 0;
      me.grounded = true;
    } else {
      me.grounded = false;
    }
  }

  stepSteeredActor(ent, tx, tz, spd, radius, dt) {
    const nav = nextRoadTarget(ent.x, ent.z, tx, tz);
    const dx = nav.x - ent.x;
    const dz = nav.z - ent.z;
    const len = Math.hypot(dx, dz) || 1;
    let ux = dx / len;
    let uz = dz / len;
    if (ent.steerT > 0) {
      ent.steerT -= dt;
      const px = -uz * ent.steerSide;
      const pz = ux * ent.steerSide;
      ux = ux * 0.3 + px * 0.9;
      uz = uz * 0.3 + pz * 0.9;
      const l2 = Math.hypot(ux, uz) || 1;
      ux /= l2;
      uz /= l2;
    }
    const prevX = ent.x;
    const prevZ = ent.z;
    const nx = prevX + ux * spd * dt;
    const nz = prevZ + uz * spd * dt;
    const res = resolveCircleAABB(nx, nz, radius, this.map.colliders, this.map.bounds, ent.y, this.map.ramps);
    const moved = Math.hypot(res.x - prevX, res.z - prevZ);
    if (moved < spd * dt * 0.32 && ent.steerT <= 0) {
      // blocked: go along the wall one way, then the other, further each time (always the same distance took
      // them to and fro in front of a wide building for good)
      if (Math.hypot(prevX - (ent.jamX ?? 1e9), prevZ - (ent.jamZ ?? 1e9)) > 14) {
        ent.jams = 0;
        ent.jamX = prevX;
        ent.jamZ = prevZ;
      }
      ent.steerSide = -ent.steerSide;
      ent.steerT = 0.9 + Math.min(4, ent.jams++) * 0.8;
    }
    ent.x = res.x;
    ent.z = res.z;
    ent.floorY = res.floorY;
    return { ux, uz };
  }

  updateAiSurvivor(a, dt, localMe) {
    const obj = nearestObjective({
      x: localMe && localMe.role === 'human' && !localMe.escaped ? localMe.x : a.x,
      z: localMe && localMe.role === 'human' && !localMe.escaped ? localMe.z : a.z,
      beacons: this.beacons,
      lz: this.mapMeta.lz,
      phase: this.stagePhase,
    });
    const dist = Math.hypot(obj.x - a.x, obj.z - a.z);
    // zombies closing in: back away from them (shooting all the while), drifting towards the objective. They
    // used to stand and be clawed, and a whole squad was gone in half a minute
    let ax = 0;
    let az = 0;
    let closest = Infinity;
    const fear = (e) => {
      const dx = a.x - e.x;
      const dz = a.z - e.z;
      const d = Math.max(0.3, Math.hypot(dx, dz));
      if (d > 6.5) return;
      closest = Math.min(closest, d);
      ax += dx / (d * d);
      az += dz / (d * d);
    };
    for (const z of this.zombies) if (z.freezeT <= 0) fear(z);
    for (const o of this.actors.values()) if (o.role === 'zombie' && o.respawnT <= 0) fear(o);
    // (on the way to the chopper, only from what is right on them)
    if (closest < (this.stagePhase === 'extract' ? 2.2 : 3.6)) {
      const l = Math.hypot(ax, az) || 1;
      const k = dist > 1 ? 3.2 / dist : 0;
      const dir = this.stepSteeredActor(
        a,
        a.x + (ax / l) * 6 + (obj.x - a.x) * k,
        a.z + (az / l) * 6 + (obj.z - a.z) * k,
        this.diff.botBack,
        0.42,
        dt,
      );
      a.rotY = Math.atan2(dir.ux, dir.uz);
      a.moving = true;
    } else if (dist > 4.2) {
      const dir = this.stepSteeredActor(a, obj.x, obj.z, 7.1, 0.42, dt);
      a.rotY = Math.atan2(dir.ux, dir.uz);
      a.moving = true;
    } else {
      a.moving = false;
    }

    // Spread squad bots out so they fan around beacons instead of clumping
    for (const other of this.actors.values()) {
      if (other.id === a.id || other.escaped || other.role !== 'human') continue;
      const dx = a.x - other.x;
      const dz = a.z - other.z;
      const d = Math.hypot(dx, dz);
      const minGap = other.id === this.localId ? 2.5 : 2.3;
      if (d > 0.01 && d < minGap) {
        const push = (minGap - d) * 0.45;
        a.x += (dx / d) * push;
        a.z += (dz / d) * push;
      }
    }

    a.y = damp(a.y || 0, a.floorY || 0, 12, dt);

    // Bots shoot nearest visible AI zombie OR infected actor (with true wall LOS check!)
    if (a.fireCool > 0) a.fireCool -= dt;
    if (a.fireCool <= 0) {
      const eye = new V3(a.x, a.y + 1.35, a.z);
      let bestTarget = null;
      let bestIsActor = false;
      const near = [];
      for (const z of this.zombies) near.push([Math.hypot(z.x - a.x, z.z - a.z), z, false]);
      for (const act of this.actors.values())
        if (act.role === 'zombie' && act.respawnT <= 0)
          near.push([Math.hypot(act.x - a.x, act.z - a.z), act, true]);
      near.sort((p, q) => p[0] - q[0]);
      for (const [d, e, isActor] of near.slice(0, 6)) {
        if (d > 34) break;
        if (!this.hasLineOfSight(eye, new V3(e.x, (e.y || 0) + 1.2, e.z))) continue;
        bestTarget = e;
        bestIsActor = isActor;
        break;
      }
      if (!bestTarget) a.fireCool = 0.2;
      if (bestTarget) {
        a.fireCool = 0.55 + this.rng() * 0.25;
        a.rotY = Math.atan2(bestTarget.x - a.x, bestTarget.z - a.z);
        const kb = computeKnockback({
          impulse: 3.8,
          kbResist: bestIsActor ? 0.85 : ZOMBIE_TYPES[bestTarget.type].kbResist,
          dirX: bestTarget.x - a.x,
          dirZ: bestTarget.z - a.z,
          frozen: bestTarget.freezeT > 0,
        });
        bestTarget.kbX = (bestTarget.kbX || 0) + kb.vx;
        bestTarget.kbZ = (bestTarget.kbZ || 0) + kb.vz;
        this.spawnTracer(eye, new V3(bestTarget.x, (bestTarget.y || 0) + 1.2, bestTarget.z));
        if (bestIsActor) this.damageZombieActor(bestTarget, 14, a, false);
        else this.damageZombie(bestTarget, this.diff.botDmg, a, false);
      }
    }
  }

  updateAiZombieActor(a, dt) {
    if (a.atkCool > 0) a.atkCool -= dt;
    let target = null;
    let bestD = Infinity;
    for (const h of this.actors.values()) {
      if (h.role !== 'human' || h.escaped) continue;
      const d = Math.hypot(h.x - a.x, h.z - a.z);
      if (d < bestD) {
        bestD = d;
        target = h;
      }
    }
    if (target) {
      const spd = 6.5 * this.diff.zSpd * (a.freezeT > 0 ? WEAPONS.cryo.slowMult : 1.0);
      const dir = this.stepSteeredActor(a, target.x, target.z, spd, 0.44, dt);
      a.rotY = Math.atan2(dir.ux, dir.uz);
      a.moving = true;
      if (bestD < 1.55 && Math.abs((target.y || 0) - (a.y || 0)) < 1.9 && a.atkCool <= 0) {
        a.atkCool = 0.95;
        a.model.attack?.();
        this.damageHuman(target, Math.round(20 * this.diff.zDmg), a, a);
      }
    } else {
      a.moving = false;
    }

    a.x += (a.kbX || 0) * dt;
    a.z += (a.kbZ || 0) * dt;
    const dampK = Math.exp(-dt * 8);
    a.kbX = (a.kbX || 0) * dampK;
    a.kbZ = (a.kbZ || 0) * dampK;
    const res = resolveCircleAABB(a.x, a.z, 0.44, this.map.colliders, this.map.bounds, a.y, this.map.ramps);
    a.x = res.x;
    a.z = res.z;
    a.y = damp(a.y || 0, res.floorY, 12, dt);
  }

  updateZombie(z, dt) {
    const def = ZOMBIE_TYPES[z.type] || ZOMBIE_TYPES.runner;
    if (z.flashT > 0) {
      z.flashT -= dt;
      if (z.flashT <= 0) z.model.setHitFlash(z.freezeT > 0);
    }
    if (z.freezeT > 0) {
      if (this.isHost) z.freezeT -= dt; // (a guest hears it from the host)
      if (z.freezeT <= 0) z.model.setFrozen(false);
    }
    if (!this.isHost) {
      const dx = z.targetX - z.x,
        dz = z.targetZ - z.z;
      const k = Math.hypot(dx, dz) > 12 ? 60 : 11;
      z.x = damp(z.x, z.targetX, k, dt);
      z.y = damp(z.y, z.targetY, k, dt);
      z.z = damp(z.z, z.targetZ, k, dt);
      z.rotY = dampAngle(z.rotY, z.targetRotY, 11, dt);
      const me = this.getLocal();
      if (me && me.role === 'human' && this.growlCool <= 0 && Math.hypot(me.x - z.x, me.z - z.z) < 12) {
        this.growlCool = 4.2 + Math.random() * 3.0;
        sfx.growl();
      }
      return this.poseZombie(z, dt);
    }
    if (z.atkCool > 0) z.atkCool -= dt;
    if (z.leapCool > 0) z.leapCool -= dt;

    let target = null;
    let bestD = Infinity;
    for (const a of this.actors.values()) {
      if (a.role !== 'human' || a.escaped) continue;
      const d = Math.hypot(a.x - z.x, a.z - z.z);
      if (d < bestD) {
        bestD = d;
        target = a;
      }
    }
    if (target) {
      const spd = def.speed * this.diff.zSpd * (z.freezeT > 0 ? WEAPONS.cryo.slowMult : 1.0);
      const dir = this.stepSteeredActor(z, target.x, target.z, spd, 0.42 * def.scale, dt);
      z.rotY = Math.atan2(dir.ux, dir.uz);

      if (bestD < 12 && this.growlCool <= 0 && target.id === this.localId) {
        this.growlCool = 4.2 + this.rng() * 3.0;
        sfx.growl();
      }

      if (z.type === 'leaper' && z.leapCool <= 0 && bestD > 4 && bestD < 12 && z.freezeT <= 0) {
        z.leapCool = def.leapCool;
        z.kbX += dir.ux * 9.5;
        z.kbZ += dir.uz * 9.5;
        z.vy = 5.5;
      }
      if (bestD < 1.45 && Math.abs((target.y || 0) - (z.y || 0)) < 1.9 && z.atkCool <= 0) {
        z.atkCool = 0.95;
        z.model.attack();
        this.damageHuman(target, Math.round(def.dmg * this.diff.zDmg), null, z);
      }
    }

    z.x += z.kbX * dt;
    z.z += z.kbZ * dt;
    const dampK = Math.exp(-dt * 8);
    z.kbX *= dampK;
    z.kbZ *= dampK;

    z.vy -= 20 * dt;
    z.y += z.vy * dt;
    const res = resolveCircleAABB(
      z.x,
      z.z,
      0.42 * def.scale,
      this.map.colliders,
      this.map.bounds,
      z.y,
      this.map.ramps,
    );
    z.x = res.x;
    z.z = res.z;
    if (z.y <= res.floorY) {
      z.y = res.floorY;
      z.vy = 0;
    }
    this.poseZombie(z, dt);
  }

  poseZombie(z, dt) {
    z.model.group.position.set(z.x, z.y, z.z);
    z.model.group.rotation.y = z.rotY;
    z.model.animate(dt, this.camera.position);
    z.model.setHpRatio?.(z.hp / Math.max(1, z.maxHp), this.camera.position);
  }

  finishRound(outcome) {
    if (this.finished) return;
    this.finished = true;
    this.stagePhase = 'over';
    this.exitPointerLock();
    this.firing = false;
    this.adsHeld = false;
    this.cb.onScope?.(false);
    this.vm.root.visible = false;
    const me = this.getLocal();
    const escaped = !!me?.escaped;
    const humansWon = outcome.winner === 'humans';
    const beaconsOnline = this.beacons.filter((b) => b.state === 'online').length;
    const stats = scoreEscapeRound({
      role: me?.role || 'human',
      escaped,
      survivedSec: me?.survivedSec || 0,
      kills: this.kills,
      dmgDealt: this.dmgDealt,
      infections: this.infections,
      beaconsOnline,
    });
    recordRun({
      escaped,
      kills: this.kills,
      infections: this.infections,
      points: stats.points,
    });
    if (humansWon && (me?.role === 'human' || escaped)) sfx.win();
    else sfx.lose();
    this.cb.onRoundOver?.({
      winner: outcome.winner,
      reason: outcome.reason,
      escaped,
      role: me?.role || 'human',
      online: this.isOnline,
      kills: this.kills,
      dmgDealt: Math.round(this.dmgDealt),
      infections: this.infections,
      beaconsOnline,
      points: stats.points,
      rank: stats.rank,
      rows: [...this.actors.values()].map((a) => ({
        name: a.name,
        role: a.role,
        escaped: !!a.escaped,
        hp: Math.round(a.hp),
      })),
    });
  }

  updateCamera(dt) {
    if (this.mode !== 'match') return;
    const lz = this.mapMeta.lz;
    if (this.stagePhase === 'over') {
      const t = this.elapsed * 0.42;
      this.camera.position.set(lz.x + Math.sin(t) * 18, 11, lz.z + Math.cos(t) * 18);
      this.camera.lookAt(lz.x, 1.5, lz.z);
      return;
    }
    const me = this.getLocal();
    if (!me) return;
    if (me.escaped) {
      this.camera.position.set(lz.x, 12, lz.z + 16);
      this.camera.lookAt(lz.x, 1.5, lz.z);
      return;
    }
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.22 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.22 : 0;
    const bobY =
      me.moving && me.grounded ? Math.abs(Math.sin(this.walkBob)) * 0.045 * (1 - this.ads * 0.8) : 0;
    const eyeY = (me.y || 0) + (me.role === 'zombie' ? 1.55 : 1.62) + bobY;
    this.camera.position.set(me.x + sx, eyeY + sy, me.z);
    this.camera.lookAt(
      me.x - Math.sin(this.yaw) * Math.cos(this.pitch),
      eyeY + Math.sin(this.pitch) + this.recoil * 0.025,
      me.z - Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }

  updateViewmodelFraming(me) {
    if (!this.vm || !this.vm.root) return;
    const isPortrait = this.aspect < 0.85;
    if (!isPortrait) {
      this.vm.root.position.set(0, 0, 0);
      this.vm.root.scale.set(1, 1, 1);
      return;
    }
    const t = clamp((0.85 - this.aspect) / 0.42, 0, 1);
    const isZ = me && me.role === 'zombie';
    if (isZ) {
      // Pull symmetric claws inward & forward so both hands stay framed on narrow portrait screens
      this.vm.root.position.set(0, -0.02 * t, -0.14 * t);
      this.vm.root.scale.set(1 - 0.36 * t, 1, 1);
    } else {
      const adsRelax = 1 - clamp(this.ads || 0, 0, 1);
      this.vm.root.position.set(-0.14 * t * adsRelax, -0.03 * t * adsRelax, -0.17 * t * adsRelax);
      this.vm.root.scale.set(1, 1, 1);
    }
  }

  getScreenWaypoints() {
    if (!this.map || this.stagePhase === 'over' || this.fullMapOpen) return [];
    const me = this.getLocal();
    const px = me ? me.x : this.mapMeta.spawn.x;
    const pz = me ? me.z : this.mapMeta.spawn.z;
    const w = this.container.clientWidth || innerWidth;
    const h = this.container.clientHeight || innerHeight;
    const narrow = w < 700 || h < 500;
    const padX = narrow ? 58 : 78;
    const topY = w < 700 && h >= 500 ? 164 : h < 500 ? 58 : 88;
    const botY = h < 500 ? h - 72 : w < 700 ? h - 224 : h - 104;
    const list = [];

    const pushWp = (id, label, wx, wy, wz, color, sub = '') => {
      const p = this.projectToScreen(new V3(wx, wy, wz));
      let x = p.x;
      let y = p.y;
      const offscreen = p.behind || x < padX || x > p.w - padX || y < topY || y > botY;
      if (p.behind) {
        x = p.w - x;
        y = botY;
      }
      x = clamp(x, padX, Math.max(padX, p.w - padX));
      y = clamp(y, topY, Math.max(topY, botY));
      const centerDist = Math.hypot(x - p.w / 2, y - p.h / 2);
      const opacity = centerDist < 72 ? 0.24 : offscreen ? 0.78 : 0.96;
      list.push({
        id,
        label: narrow ? label.split(' ')[0] : label,
        sub,
        x: Math.round(x),
        y: Math.round(y),
        dist: Math.round(Math.hypot(wx - px, wz - pz)),
        color,
        offscreen,
        opacity,
        compact: narrow,
      });
    };

    // Zombie players see live PREY markers (nearest 2 on mobile to keep screen clean!)
    if (me && me.role === 'zombie') {
      const humans = [...this.actors.values()]
        .filter((a) => a.role === 'human' && !a.escaped)
        .sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
      const shown = narrow ? humans.slice(0, 2) : humans;
      for (const a of shown) {
        pushWp(`prey_${a.id}`, a.name.toUpperCase(), a.x, (a.y || 0) + 2.5, a.z, '#ff2e55', 'PREY');
      }
      return list;
    }

    if (this.stagePhase === 'extract') {
      const lz = this.mapMeta.lz;
      pushWp('lz', 'EVAC LZ', lz.x, 4.8, lz.z, '#b9cf8a', narrow ? '' : 'BOARD NOW');
    } else {
      const pending = this.beacons.filter((b) => b.state !== 'online');
      pending.sort((a, b) => {
        if (a.state === 'charging' && b.state !== 'charging') return -1;
        if (b.state === 'charging' && a.state !== 'charging') return 1;
        return Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz);
      });
      const shown = narrow ? pending.slice(0, 1) : pending;
      for (const b of shown) {
        const pct = Math.round((b.progress / Math.max(1, b.holdSec)) * 100);
        pushWp(
          `b${b.id}`,
          b.label,
          b.x,
          5.2,
          b.z,
          b.state === 'charging' ? '#d8402f' : '#e0a845',
          b.state === 'charging' ? `${pct}%` : '',
        );
      }
    }
    return list;
  }

  getMinimapSnapshot() {
    if (!this.map) return null;
    const me = this.getLocal();
    return {
      mapId: this.mapMeta.id,
      mapName: this.mapMeta.name,
      player: me ? { x: me.x, z: me.z, yaw: this.yaw, role: me.role } : null,
      bounds: this.map.bounds,
      waterNorthZ: this.map.minimapData.waterNorthZ,
      roads: this.map.minimapData.roads,
      buildings: this.map.minimapData.buildings,
      ramps: this.map.minimapData.ramps,
      beacons: this.beacons.map((b) => ({ id: b.id, label: b.label, x: b.x, z: b.z, state: b.state })),
      lz: this.mapMeta.lz,
      lzActive: this.stagePhase === 'extract',
      pickups: this.map.pickups.filter((p) => p.active).map((p) => ({ x: p.x, z: p.z, kind: p.kind })),
      actors: [...this.actors.values()]
        .filter((a) => a.id !== this.localId && !a.escaped && a.respawnT <= 0)
        .map((a) => ({ x: a.x, z: a.z, role: a.role })),
      zombies: this.zombies.map((z) => ({ x: z.x, z: z.z, type: z.type })),
    };
  }

  totalZombiesCount() {
    const infectedActors = [...this.actors.values()].filter(
      (a) => a.role === 'zombie' && a.respawnT <= 0,
    ).length;
    return { total: this.zombies.length + infectedActors, ai: this.zombies.length, infectedActors };
  }

  emitHud() {
    const me = this.getLocal();
    const humansAlive = [...this.actors.values()].filter((a) => a.role === 'human' && !a.escaped).length;
    const extracted = [...this.actors.values()].filter((a) => a.escaped).length;
    const zCount = this.totalZombiesCount();
    const w = WEAPONS[this.weapon];
    const px = me ? me.x : this.mapMeta.spawn.x;
    const pz = me ? me.z : this.mapMeta.spawn.z;
    const obj = nearestObjective({
      x: px,
      z: pz,
      beacons: this.beacons,
      lz: this.mapMeta.lz,
      phase: this.stagePhase,
    });
    const bearing = compassBearing(px, pz, obj.x, obj.z);
    const beaconsOnline = this.beacons.filter((b) => b.state === 'online').length;
    this.cb.onHud?.({
      stagePhase: this.stagePhase,
      timer: this.stageTimer,
      beacons: this.beacons.map((b) => ({
        id: b.id,
        label: b.label,
        state: b.state,
        pct: Math.round((b.progress / Math.max(1, b.holdSec)) * 100),
      })),
      beaconsOnline,
      nearestObj: obj,
      bearing,
      humansAlive,
      extracted,
      zombiesAlive: zCount.total,
      role: me?.role || 'human',
      escaped: !!me?.escaped,
      hp: Math.round(me?.hp || 0),
      maxHp: me?.maxHp || 100,
      stamina: Math.round(this.stamina),
      boostT: Math.ceil(this.boostT),
      overchargeT: Math.ceil(this.overchargeT),
      weapon: this.weapon,
      weaponName: me?.role === 'zombie' ? 'Claws' : w ? w.name : 'Claws',
      ammo: w ? this.ammo[this.weapon] || 0 : 0,
      mag: w ? w.mag : 0,
      reloading: this.reloadT > 0,
      reloadRatio: this.reloadT > 0 ? clamp(1 - this.reloadT / Math.max(0.1, this.reloadDur), 0, 1) : 0,
      cryoCool: Math.ceil(this.cryoCool),
      rageCool: Math.ceil(this.rageCool),
      flashlight: this.flashlightOn,
      kills: this.kills,
      distToExit: bearing.dist,
      waypoints: this.getScreenWaypoints(),
      minimap: this.getMinimapSnapshot(),
    });
  }

  resize() {
    const w = this.container.clientWidth || innerWidth;
    const h = this.container.clientHeight || innerHeight;
    this.aspect = w / Math.max(1, h);
    this.pace ||= REAL.governor({ set: () => this.resize() });
    this.renderer.setPixelRatio(this.pace.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.vmCam.fov = this.aspect < 0.85 ? clamp(60 + (0.85 - this.aspect) * 40, 60, 80) : 58;
    this.vmCam.aspect = this.aspect;
    this.vmCam.updateProjectionMatrix();
    this.showCam.aspect = this.aspect;
    this.showCam.updateProjectionMatrix();
    this.updateViewmodelFraming(this.getLocal());
  }

  getDebugState() {
    const me = this.getLocal();
    const px = me ? me.x : this.mapMeta.spawn.x;
    const pz = me ? me.z : this.mapMeta.spawn.z;
    const zCount = this.totalZombiesCount();
    const obj = nearestObjective({
      x: px,
      z: pz,
      beacons: this.beacons,
      lz: this.mapMeta.lz,
      phase: this.stagePhase,
    });
    return {
      scene: this.mode === 'showroom' ? 'showroom' : `${this.mapMeta.id}:${this.stagePhase}`,
      mapId: this.mapMeta.id,
      stagePhase: this.stagePhase,
      timer: +this.stageTimer.toFixed(2),
      frame: this.frame,
      seed: this.seed,
      beaconsOnline: this.beacons.filter((b) => b.state === 'online').length,
      beacons: this.beacons.map((b) => ({
        id: b.id,
        label: b.label,
        state: b.state,
        x: b.x,
        z: b.z,
        pct: Math.round((b.progress / Math.max(1, b.holdSec)) * 100),
      })),
      lzActive: this.stagePhase === 'extract',
      nearestObj: { label: obj.label, dist: Math.round(obj.dist) },
      player: me
        ? {
            role: me.role,
            x: +me.x.toFixed(2),
            y: +(me.y || 0).toFixed(2),
            z: +me.z.toFixed(2),
            yaw: +this.yaw.toFixed(2),
            hp: Math.round(me.hp),
            escaped: !!me.escaped,
            weapon: me.role === 'zombie' ? 'claws' : this.weapon,
            ammo: me.role === 'zombie' ? 0 : this.ammo[this.weapon] || 0,
            stamina: Math.round(this.stamina),
            sprinting: !!this.sprinting,
            firing: !!this.firing,
            touchMode: !!this.touchMode,
            joy: { x: +this.joy.x.toFixed(2), y: +this.joy.y.toFixed(2) },
            boostT: +this.boostT.toFixed(1),
            overchargeT: +this.overchargeT.toFixed(1),
            rageT: +this.rageT.toFixed(1),
            ads: +(this.ads || 0).toFixed(2),
            flashlight: this.flashlightOn,
            kills: this.kills,
          }
        : null,
      humansAlive: [...this.actors.values()].filter((a) => a.role === 'human' && !a.escaped).length,
      zombiesAlive: zCount.total,
      aiZombies: zCount.ai,
      infectedActors: zCount.infectedActors,
      barrelsActive: this.map ? this.map.barrels.filter((b) => b.active).length : 0,
    };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    document.removeEventListener('pointerlockchange', this._onPtrLock);
    removeEventListener('resize', this._onResize);
    removeEventListener('keydown', this._onKeyDown);
    removeEventListener('keyup', this._onKeyUp);
    removeEventListener('mousemove', this._onMouseMove);
    removeEventListener('mouseup', this._onMouseUp);
    clearInterval(this.bgTimer);
    removeEventListener('blur', this._onBlur);
    document.removeEventListener('visibilitychange', this._onVisChange);
    this.cleanupMatch();
    this.vm.dispose();
    this.showChopper.dispose();
    for (const m of this.showModels) m.dispose();
    this.renderer.dispose();
  }
}
