// The picture of Rail Rush: the way sliding past, light and sky of the three zones, the runner and whoever is after
// them, everything that stands on the track, and the camera. The rules know nothing of it; main.js calls render().
import { LANES, TRAIN_H, RAMP_LEN } from './data.js';
import { speedAt } from './rules.js';
import {
  createTrain,
  createBarrier,
  createCoins,
  createPowerup,
  createPortal,
  createDrone,
} from './models.js';
import { createRunner, animateRunner, createGuard } from './people.js';
import { car } from './trains.js';
import {
  SEG,
  CYCLE,
  TUNNEL,
  CLIFF,
  ALL,
  kindAt,
  pieceOf,
  built,
  tunnelLamps,
  farTown,
  farBay,
  boats,
} from './scenery.js';
import { Sparks, Puffs } from './fx.js';

const LOW = REAL.LOW;
const ROUND = SEG * CYCLE;
const PI = Math.PI;
const near = (k, dt) => 1 - Math.exp(-k * dt);
const laneX = (l) => LANES[l];

if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
REAL.init({ dir: 'assets/tex/', own: true, seg: SEG, cover: true });

const ZONES = {
  yards: {
    sky: {
      top: '#2c568f',
      mid: '#8ba2c0',
      low: '#f4cda2',
      ground: '#8a6f5c',
      sun: { dir: [0.72, 0.42, 0.3], color: '#ffcf95', power: 1.2, size: 0.016, halo: 0.6 },
      glow: { dir: [0.42, -0.9], color: '#ff8a48', power: 0.4, high: 0.13 },
      clouds: 0.56,
      cloud: '#ffdcb8',
      shade: '#9a8896',
    },
    env: 0.62,
    fog: ['#d8b79c', 0.0056],
    hemi: ['#a9bfe6', '#6b5a4c', 0.5],
    sun: { dir: [0.72, 0.5, 0.3], color: '#ffc68c', power: 2.7 },
  },
  bay: {
    sky: {
      top: '#235a9c',
      mid: '#78abd8',
      low: '#d3e4ee',
      ground: '#7fa0b0',
      sun: { dir: [-0.5, 0.62, 0.42], color: '#fff3dc', power: 1.4, size: 0.012, halo: 0.5 },
      glow: { dir: [0, -1], color: '#ffffff', power: 0.06, high: 0.2 },
      clouds: 0.5,
      cloud: '#ffffff',
      shade: '#a9bacb',
    },
    env: 0.72,
    fog: ['#bfd6e4', 0.0036],
    hemi: ['#c4d9ee', '#7c8a8c', 0.5],
    sun: { dir: [-0.5, 0.62, 0.42], color: '#fff0d6', power: 2.9 },
  },
};

export function createWorld(container, runnerStyle, boardStyle) {
  const renderer = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'high-performance' });
  // the browser makes the shaders side by side as long as nobody asks after each one (?debug asks)
  renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = LOW ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  for (const m of HUMAN.mats) REAL.patch(m);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xffffff, 0.006);
  const camera = new THREE.PerspectiveCamera(64, 1, 0.2, 1700);
  const pace = REAL.governor({ max: LOW ? 1.4 : 2, set: () => onResize() });

  /* ---------------- skies and suns ---------------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
  scene.add(hemi);
  const zones = {};
  for (const [k, z] of Object.entries(ZONES)) {
    const dome = REAL.sky(z.sky);
    const sun = REAL.sunLight({ ...z.sun, span: LOW ? 26 : 36 });
    sun.visible = dome.visible = false;
    scene.add(dome, sun, sun.target);
    zones[k] = {
      ...z,
      dome,
      sun,
      env: REAL.env(renderer, dome, { gain: z.env }),
      far: k === 'bay' ? farBay() : farTown(),
    };
    zones[k].far.visible = false;
    scene.add(zones[k].far);
  }
  const fleet = boats();
  for (const g of fleet) scene.add(g);
  const birds = gulls();
  scene.add(birds.mesh);
  let zone = null;
  function setZone(k) {
    if (zone === zones[k]) return;
    zone = zones[k];
    for (const z of Object.values(zones)) z.dome.visible = z.sun.visible = z.far.visible = z === zone;
    scene.environment = zone.env;
    scene.fog.color.copy(REAL.C(zone.fog[0]));
    scene.fog.density = zone.fog[1];
    hemi.color.copy(REAL.C(zone.hemi[0]));
    hemi.groundColor.copy(REAL.C(zone.hemi[1]));
    hemi.intensity = zone.hemi[2];
  }

  // under cover: hardly any daylight, a warm half-light from everywhere, rows of tubes that shine in steel and water
  const { U } = REAL;
  REAL.lamps(tunnelLamps(), { x: 0, z: -50, size: 100, side: LOW ? 128 : 256, wrap: true });
  U.coverSun.value.setScalar(0);
  U.coverSky.value.set(0.05, 0.05, 0.055);
  U.coverAmb.value.copy(REAL.C('#ffefdd', 1.5));
  U.coverFog.value.copy(REAL.C('#4a3d33', 0.5));
  U.rows.value.set(4.9, 7.22, 12.5, 1.2);
  U.rowGlow.value.copy(REAL.C('#ffe6bd', 7));
  /** Metres into the round, and how deep under cover a spot is: 0 outside, 1 inside. */
  const cover = (z) => {
    const m = ((z % ROUND) + ROUND) % ROUND;
    for (const [a, c] of [TUNNEL, CLIFF]) if (m > a - 400 && m < c + 60) return [a, c, m];
    return [TUNNEL[0], TUNNEL[1], m];
  };

  /* ---------------- the way ---------------- */
  const way = new THREE.Group();
  scene.add(way);
  const shown = new Map(); // which piece (counted from the start) is on show, as what
  const spare = new Map(); // copies waiting to be used again, by kind
  const VIEW = LOW ? 4 : 5;
  const take = (kind) => {
    const list = spare.get(kind);
    if (list?.length) return list.pop();
    const g = pieceOf(kind).clone();
    g.userData.kind = kind;
    g.traverse((o) => (o.matrixAutoUpdate = false));
    g.matrixAutoUpdate = true;
    return g;
  };
  function layWay(z) {
    const k0 = Math.floor((z - 12) / SEG);
    for (const [k, g] of shown)
      if (k < k0 || k >= k0 + VIEW + 1) {
        way.remove(g);
        shown.delete(k);
        const kind = g.userData.kind;
        if (!spare.has(kind)) spare.set(kind, []);
        spare.get(kind).push(g);
      }
    for (let k = k0; k <= k0 + VIEW; k++) {
      if (!shown.has(k)) {
        const g = take(kindAt(k));
        shown.set(k, g);
        way.add(g);
      }
      shown.get(k).position.set(0, 0, z - k * SEG);
    }
  }
  /* Pieces not needed yet are made one at a time while nothing else is going on, and drawn once far out of sight,
     so that nothing has to be built or sent to the graphics card in the middle of a run. */
  const todo = [];
  for (let k = 0; k < CYCLE; k++) if (!todo.includes(kindAt(k))) todo.push(kindAt(k));
  for (const k of ALL) if (!todo.includes(k)) todo.push(k);
  const warm = [];
  const warmUp = (g) => {
    const seen = [];
    g.traverse((o) => {
      if (o.isMesh || o.isPoints) {
        seen.push([o, o.frustumCulled]);
        o.frustumCulled = false;
      }
    });
    g.position.set(0, -900, -400);
    scene.add(g);
    warm.push(() => {
      scene.remove(g);
      for (const [o, f] of seen) o.frustumCulled = f;
    });
  };
  function prepare() {
    while (warm.length) warm.pop()();
    while (todo.length && built(todo[0])) todo.shift();
    if (todo.length) {
      const kind = todo.shift();
      const g = take(kind);
      warmUp(g);
      warm.push(() => {
        if (!spare.has(kind)) spare.set(kind, []);
        spare.get(kind).push(g);
      });
      return true;
    }
    const m = models.shift();
    if (m) {
      const [key, make] = m;
      if (!pool.has(key)) pool.set(key, []);
      const g = make();
      g.userData.key = key;
      warmUp(g);
      warm.push(() => pool.get(key).push(g));
      return true;
    }
    return false;
  }

  /* ---------------- what stands on it ---------------- */
  const pool = new Map();
  const models = [];
  const maker = (kind, color, coming) =>
    kind === 'train' || kind === 'ramp' ? () => createTrain(kind, color, coming) : () => createBarrier(kind);
  for (const k of ['low', 'high']) models.push([k, maker(k)]);
  for (let c = 0; c < 4; c++)
    for (const [k, coming] of [
      ['train', false],
      ['ramp', false],
      ['train', true],
    ])
      models.push([`${k}${c}${coming}`, maker(k, c, coming)]);
  for (const k of ['magnet', 'jetpack', 'sneakers', 'x2', 'board']) models.push([k, () => createPowerup(k)]);
  models.push(['portal', createPortal]);
  const get = (key, make) => {
    const g = pool.get(key)?.pop() || make();
    g.userData.key = key;
    return g;
  };
  const live = new Map();
  const give = (g) => {
    scene.remove(g);
    if (!pool.has(g.userData.key)) pool.set(g.userData.key, []);
    pool.get(g.userData.key).push(g);
  };
  const coins = createCoins(160);
  scene.add(coins);
  // soft shade under things, where no sun reaches to throw a real one
  const shadeM = new THREE.MeshBasicMaterial({
    map: REAL.canvas(64, 64, (g, W) => {
      const l = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
      l.addColorStop(0, 'rgba(0,0,0,.9)');
      l.addColorStop(0.5, 'rgba(0,0,0,.5)');
      l.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = l;
      g.fillRect(0, 0, W, W);
    }),
    transparent: true,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
  const shades = new THREE.InstancedMesh(plane, shadeM, 60);
  shades.count = 0;
  shades.frustumCulled = false;
  shades.renderOrder = 1;
  scene.add(shades);

  // a train on the side track now and then, the other way
  const pass = new THREE.Group();
  {
    const b = new REAL.Batch();
    for (let i = 0; i < 3; i++) {
      b.at(0, 0, -i * 18.6);
      car(b, { line: 2, lit: i === 0, detail: !LOW });
      b.pop();
    }
    pass.add(b.build({ cast: false }));
    pass.add(
      REAL.halos([-0.76, 0.76].map((x) => ({ x, y: 1.17, z: 0.12, r: 2.4, color: '#ffe9bd', power: 0.7 }))),
    );
    pass.visible = false;
    scene.add(pass);
  }
  let passZ = 0;

  /* ---------------- people ---------------- */
  let runner = createRunner(runnerStyle.id, boardStyle);
  scene.add(runner.root);
  const drone = createDrone();
  scene.add(drone.group);
  const guard = createGuard();
  scene.add(guard.group);
  let guardZ = 1.4;

  /* ---------------- what flies about ---------------- */
  const sparks = new Sparks(scene);
  const puffs = new Puffs(scene);
  const dust = REAL.weather('dust', { n: LOW ? 120 : 360, box: 24 });
  scene.add(dust);
  const waves = [];
  const waveM = REAL.canvas(256, 256, (g, W) => {
    const l = g.createRadialGradient(W / 2, W / 2, W * 0.26, W / 2, W / 2, W / 2);
    l.addColorStop(0, 'rgba(255,255,255,0)');
    l.addColorStop(0.72, 'rgba(255,255,255,.28)');
    l.addColorStop(0.9, 'rgba(255,255,255,.95)');
    l.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = l;
    g.fillRect(0, 0, W, W);
  });
  // air rushing past at speed: thin streaks round the edge of the view
  const N = LOW ? 24 : 46;
  const wind = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.018, 1).rotateX(-PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    }),
    N,
  );
  wind.frustumCulled = false;
  scene.add(wind);
  const gusts = Array.from({ length: N }, () => ({
    a: Math.random() * PI,
    r: 5 + Math.random() * 5,
    z: -Math.random() * 60,
    l: 2.5 + Math.random() * 5,
  }));
  // small stones and litter that lose their weight when the world turns over
  const litter = new THREE.InstancedMesh(REAL.rock(3, 7), REAL.mat('rock', { macro: 0, local: true }), 46);
  litter.frustumCulled = false;
  litter.visible = false;
  scene.add(litter);
  const bits = Array.from({ length: 46 }, () => ({
    x: (Math.random() - 0.5) * 15,
    y: 0.4 + Math.random() * 8,
    z: Math.random() * 80,
    s: 0.05 + Math.random() ** 3 * 0.34,
    r: Math.random() * 6,
  }));
  let float = 0;

  const at = new THREE.Vector3();
  const hex = (c) => (typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : c);
  function spawnBurst(x, y, z, color, count = 12, speed = 10) {
    at.set(x, y, z);
    sparks.add(at, hex(color), count, { speed: speed * 0.11, size: 0.045, hot: 2.6, life: 0.55 });
    puffs.add(at, hex(color), {
      n: 3,
      size: 0.7,
      grow: 2.4,
      life: 0.4,
      alpha: 0.05,
      speed: 1.2,
      spread: 0.5,
      hot: 0.7,
    });
  }
  function spawnSparks(x, y, z, dirX = 0, count = 12) {
    at.set(x + dirX * 0.3, y, z);
    sparks.add(at, '#ffb24a', count * 2, { speed: 1.15, size: 0.026, hot: 4, life: 0.5 });
  }
  function spawnDust(x, y, z, count = 4) {
    at.set(x, y + 0.08, z + 0.1);
    puffs.add(at, U.cover.value.w > 0.5 ? '#6d655a' : '#b9a68e', {
      n: Math.min(6, count),
      size: 0.26,
      grow: 3,
      life: 0.5,
      alpha: 0.32,
      speed: 0.7,
      rise: 0.4,
      spread: 0.24,
    });
  }
  function spawnShockwave(x, y, z, color = 0xffeccb, maxRadius = 14) {
    const m = new THREE.MeshBasicMaterial({
      map: waveM,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    m.color.copy(REAL.C(hex(color), 0.3)); // a push of air, only just seen
    const o = new THREE.Mesh(plane, m);
    o.position.set(x, Math.max(0.2, y), z);
    scene.add(o);
    waves.push({ o, m, c: m.color.clone(), t: 0, R: maxRadius * 0.5 });
    at.set(x, Math.max(0.2, y - 0.6), z);
    puffs.add(at, '#c9b9a2', {
      n: LOW ? 5 : 12,
      size: 0.8,
      grow: 3.4,
      life: 0.7,
      alpha: 0.24,
      speed: 7,
      rise: 0.8,
      spread: 1,
    });
  }

  let shake = 0;
  let camRoll = 0;
  let camX = 0;
  let camY = 5.4;
  let camZ = 8.2;
  let stride = 0;
  let prevOver = 0;
  let prevStumble = 0;
  let prevWay = 0;
  let overT = 0;
  const addShake = (k) => (shake = Math.min(1.2, shake + k));

  function rebuildRunner(style, board) {
    if (runner.id === style.id) return runner.setBoardColors(board);
    scene.remove(runner.root);
    runner.dispose();
    runner = createRunner(style.id, board);
    scene.add(runner.root);
  }
  function clearEntities() {
    for (const g of live.values()) give(g);
    live.clear();
    sparks.clear();
    puffs.clear();
    // a fresh run starts the right way up (a run that ended inside a gravity flip left the camera rolled, and the
    // next run's left and right were swapped until it had turned back)
    camRoll = 0;
    guardZ = 1.4;
    passZ = 0;
    pass.visible = false;
  }

  /** How high the ground is under the runner: the track, a ramp or a roof. */
  function floorUnder(p, obstacles) {
    let h = 0;
    for (const o of obstacles) {
      if (o.smashed || o.lane !== p.lane || p.z + 0.5 < o.z0 || p.z - 0.5 > o.z1) continue;
      const len = o.rampLen || RAMP_LEN;
      if (o.kind === 'ramp' && p.z <= o.z0 + len) {
        const y = Math.max(0, Math.min(1, (p.z - o.z0) / len)) * TRAIN_H;
        if (p.y >= y - 0.9) h = Math.max(h, y);
      } else if ((o.kind === 'train' || o.kind === 'ramp') && p.y >= TRAIN_H - 0.6) h = Math.max(h, TRAIN_H);
    }
    return h;
  }

  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const e4 = new THREE.Euler();
  const v4 = new THREE.Vector3();
  const s4 = new THREE.Vector3();
  let nShade = 0;
  const shade = (x, y, z, w, l) => {
    if (nShade < 60)
      shades.setMatrixAt(nShade++, m4.compose(v4.set(x, y, z), q4.identity(), s4.set(w, 1, l)));
  };

  function sync(state, t, dark) {
    const pz = state.player.z;
    const front = state.shopPreview ? -14 : 30;
    const now = new Set();
    const show = (id, key, make) => {
      now.add(id);
      let g = live.get(id);
      if (!g) {
        g = get(key, make);
        scene.add(g);
        live.set(id, g);
      }
      return g;
    };
    for (const o of state.obstacles) {
      if (o.smashed) continue;
      const z = pz - o.z0;
      if (z < -190 || z > front) continue;
      const coming = o.speed > 0;
      const long = o.kind === 'train' || o.kind === 'ramp';
      const key = long ? `${o.kind}${o.color || 0}${coming}` : o.kind;
      const x = laneX(o.lane);
      show(o.id, key, maker(o.kind, o.color || 0, coming)).position.set(x, 0, z);
      if (long) {
        const L = o.z1 - o.z0 - (o.kind === 'ramp' ? 2 : 0);
        shade(x, 0.03, z - (o.z1 - o.z0) / 2 - (o.kind === 'ramp' ? 1 : 0), 3.7, L + 1.8);
      } else if (z > -70) shade(x, 0.03, z, 3.2, 1.5);
    }
    let n = 0;
    for (const c of state.coins) {
      if (c.collected || n >= 160) continue;
      const z = pz - c.z;
      if (z < -140 || z > (state.shopPreview ? -10 : 12)) continue;
      const x = c.mx ?? laneX(c.lane);
      const y = c.my ?? c.y;
      e4.set(0, t * 3.4 + c.z * 0.35, 0);
      coins.setMatrixAt(
        n++,
        m4.compose(v4.set(x, y + Math.sin(t * 4 + c.z) * 0.06, z), q4.setFromEuler(e4), s4.setScalar(1.06)),
      );
      if (dark && y < 2.2 && z > -40) shade(x, 0.03, z, 0.8, 0.5);
    }
    coins.count = n;
    coins.instanceMatrix.needsUpdate = true;
    for (const p of state.pickups) {
      if (p.collected) continue;
      const z = pz - p.z;
      if (z < -140 || z > (state.shopPreview ? -10 : 12)) continue;
      const g = show(p.id, p.kind, () => createPowerup(p.kind));
      g.position.set(laneX(p.lane), p.y + Math.sin(t * 3) * 0.12, z);
      g.rotation.y = t * 1.7;
      if (p.y < 3) shade(laneX(p.lane), 0.03, z, 1.2, 1);
    }
    for (const p of state.portals) {
      if (p.triggered) continue;
      const z = pz - p.z;
      if (z < -160 || z > (state.shopPreview ? -10 : 12)) continue;
      const g = show(p.id, 'portal', createPortal);
      g.position.set(laneX(p.lane), 0, z);
      g.children[0].rotation.z = t * 0.9;
    }
    for (const [id, g] of live)
      if (!now.has(id)) {
        give(g);
        live.delete(id);
      }
  }

  let last = 0;
  function render(state, dt, t, draw = true) {
    const { player: p, gravityTimer } = state;
    const shop = Boolean(state.shopPreview);
    const over = state.over || '';
    REAL.tick(dt);
    const clock = performance.now();
    if (last) pace.tick((clock - last) / 1000);
    last = clock;
    if (!state.running) prepare();
    else while (warm.length) warm.pop()();

    /* the way, and what light there is where the runner is now */
    const step = p.z - prevWay;
    prevWay = p.z;
    REAL.scroll(p.z);
    layWay(p.z);
    const [a, c, m] = cover(p.z);
    U.cover.value.set(m - c + 5, m - a - 7, 6, 1);
    const eye = m - camZ;
    const dark = m > a + 2 && m < c - 2;
    setZone(eye > CLIFF[0] + 6 || eye < TUNNEL[0] + 8 ? 'yards' : 'bay');
    zone.sun.follow(p.x * 0.3, LOW ? -14 : -21, 0);
    zone.far.position.x = 0;
    for (const g of fleet) {
      const z = m - g.userData.z - Math.sin(t * 0.01) * g.userData.v * 12;
      g.visible = zone === zones.bay && z > -900 && z < 160;
      if (g.visible)
        g.position.set(
          g.userData.x + Math.cos(t * 0.013) * g.userData.v * 6,
          -38 + Math.sin(t * 0.6 + g.userData.z) * 0.12,
          z,
        );
      g.rotation.z = Math.sin(t * 0.7 + g.userData.x) * 0.012;
    }
    birds.mesh.visible = zone === zones.bay && !dark;
    if (birds.mesh.visible) birds.fly(t);
    dust.visible = !shop;

    /* the runner */
    nShade = 0;
    overT = over ? overT + dt : 0;
    const back = over === 'crash' ? 1.5 * Math.min(1, overT * 4) : 0;
    runner.root.position.set(p.x, p.y, back);
    runner.root.rotation.y = shop ? PI + Math.sin(t * 0.55) * 0.6 : 0;
    const speed = speedAt(p.z, p.overdrive > 0, p.jetpack > 0);
    animateRunner(runner, dt, t, {
      rolling: p.rolling && !over,
      onGround: p.onGround,
      vy: p.vy,
      jetpack: over ? 0 : p.jetpack,
      board: over ? 0 : p.board,
      laneTilt: over ? 0 : p.laneTilt,
      stumble: p.stumble,
      speed: state.running ? speed : 24,
      sneakers: state.sneakersTimer > 0,
      shop,
      shopBoard: Boolean(state.shopPreviewBoard),
      over,
    });
    const ground = shop ? 0 : floorUnder(p, state.obstacles);
    const up = Math.max(0, p.y - ground);
    const w = 1.25 + up * 0.12;
    if (up < 5) shade(p.x, ground + 0.035, back, w, p.board > 0 ? 2 : w);
    if (!shop && !over) {
      stride += dt * 9;
      if (stride > PI) {
        stride -= PI;
        if (p.onGround && !p.rolling && p.board <= 0 && p.y < 1) spawnDust(p.x, p.y, 0.2, 1);
      }
      if (p.jetpack > 0 && Math.random() < dt * 40) {
        at.set(p.x + (Math.random() - 0.5) * 0.3, p.y + 0.4, 0.5);
        puffs.add(at, '#c9c4bb', { n: 1, size: 0.3, grow: 4, life: 0.6, alpha: 0.2, speed: 0.5, rise: -1.5 });
      }
      if (p.stumble > prevStumble + 0.2) spawnSparks(p.x, p.y + 0.9, -0.2, -p.laneTilt * 2, 12);
      if (p.overdrive > prevOver + 0.5) spawnShockwave(p.x, p.y + 0.25, 0, 0xffeccb, 12);
      if (p.overdrive > 0 && Math.random() < dt * 60) {
        at.set(p.x + (Math.random() - 0.5) * 0.8, p.y + 0.2 + Math.random() * 1.6, 0.3);
        sparks.add(at, '#ffb03a', 1, { speed: 0.4, size: 0.03, hot: 4, life: 0.4 });
      }
    }
    prevStumble = p.stumble;
    prevOver = p.overdrive;

    /* those behind: the drone all the way, the guard at the start and whenever the runner trips */
    const closeBy = p.stumble > 0;
    drone.group.visible = !shop && over !== 'caught';
    if (drone.group.visible) {
      const d = drone.group;
      const k = near(5, dt);
      d.position.x += (p.x + (closeBy ? 1.35 : 1.7) * (p.x > 1 ? -1 : 1) - d.position.x) * near(4, dt);
      d.position.y +=
        (Math.max(ground, p.y * 0.8) + (closeBy ? 1.1 : 1.5) + Math.sin(t * 2.2) * 0.14 - d.position.y) * k;
      d.position.z += ((closeBy ? 0.9 : 1.9) - d.position.z) * k;
      drone.pool.position.set(
        -d.position.x * 0.4 + p.x * 0.4,
        ground - d.position.y + 0.06,
        -4.5 + Math.sin(t * 1.3) * 0.8,
      );
      drone.pool.material.opacity = 0.16 + 0.55 * dark;
      drone.animate(t);
    }
    const chase =
      !shop && p.y < 1.4 && p.jetpack <= 0 && (closeBy || (state.running && p.z < 70) || over === 'caught');
    const want = over === 'caught' ? 0.75 : closeBy ? 1.7 : chase ? 1.5 + p.z * 0.1 : 13;
    guardZ += (want - guardZ) * near(over === 'caught' ? 9 : chase ? 2.6 : 1.1, dt);
    guard.group.visible = !shop && guardZ < 10 && p.y < 3;
    if (guard.group.visible) {
      const g = guard.group;
      g.position.x +=
        (p.x + (over === 'caught' ? 0.62 : p.x > 1 ? 0.95 : -0.95) - g.position.x) * near(7, dt);
      g.position.z = guardZ;
      g.rotation.y = over === 'caught' ? 0.5 : 0;
      guard.animate(dt, over === 'caught' && guardZ < 1.1);
      shade(g.position.x, 0.035, guardZ, 1.25, 1.25);
    }

    /* the train on the side track */
    const lane = dark ? (kindAt(Math.floor((p.z + 60) / SEG)) === 'frames' ? 1 : 0) : 0;
    if (passZ <= 0 && lane && state.running && !pass.visible) {
      passZ = p.z + 190;
      pass.position.x = Math.random() < 0.5 ? -8.45 : 8.45;
    }
    if (passZ > 0) {
      passZ -= dt * 17;
      const z = p.z - passZ;
      const on =
        kindAt(Math.floor(passZ / SEG)) === 'frames' && kindAt(Math.floor((passZ + 56) / SEG)) === 'frames';
      pass.visible = on && z < 80;
      pass.position.z = z;
      if (z >= 80) passZ = 0;
    }

    /* the camera */
    const portrait = camera.aspect < 0.95;
    if (shop) {
      const tx = portrait ? p.x : p.x - 0.72;
      camera.fov += (38 - camera.fov) * near(7, dt);
      camRoll += (0 - camRoll) * near(8, dt);
      camX += (tx - camX) * near(8, dt);
      camY += ((portrait ? 1.5 : 1.35) - camY) * near(8, dt);
      camZ += ((portrait ? 9 : 4.4) - camZ) * near(8, dt);
      camera.position.set(camX + Math.sin(t * 0.5) * 0.12, camY, camZ);
      camera.up.set(0, 1, 0);
      camera.lookAt(portrait ? p.x : p.x + 0.78, portrait ? -0.75 : 0.98, 0);
    } else {
      const fast = p.overdrive > 0 || p.jetpack > 0;
      const fov = fast ? 75 : 62 + Math.max(0, (speed - 24) * 0.17);
      camera.fov += (fov - camera.fov) * near(6, dt);
      camRoll += ((gravityTimer > 0 ? PI : 0) - camRoll) * near(5.2, dt);
      camX += (p.x * 0.68 - camX) * near(9, dt);
      camY += ((p.jetpack > 0 ? p.y + 3 : Math.max(4.1, p.y + 3.9)) - camY) * near(7, dt);
      camZ += ((p.jetpack > 0 ? 8.6 : 7.4) - camZ) * near(7, dt);
      shake = Math.max(0, shake - dt * 3.2);
      const jog = p.onGround && !over && state.running && p.board <= 0 ? Math.sin(t * 19) * 0.018 : 0;
      camera.position.set(
        camX + (Math.random() - 0.5) * shake * 0.6,
        camY + (Math.random() - 0.5) * shake * 0.6 + jog,
        camZ,
      );
      const roll = camRoll - p.laneTilt * 0.1;
      camera.up.set(Math.sin(roll), Math.cos(roll), 0);
      camera.lookAt(p.x * 0.45, Math.max(1.5, p.y + 1.35), -18);
    }
    camera.updateProjectionMatrix();

    /* air, stones, sparks */
    const blow = shop || over || !(p.overdrive > 0 || p.jetpack > 0) ? 0 : 0.1;
    wind.material.opacity += (blow - wind.material.opacity) * near(4, dt);
    wind.visible = wind.material.opacity > 0.01;
    if (wind.visible) {
      gusts.forEach((g, i) => {
        g.z += (speed * 1.5 + 12) * dt;
        if (g.z > 10) g.z = -60 - Math.random() * 20;
        e4.set(0, 0, g.a - PI / 2);
        wind.setMatrixAt(
          i,
          m4.compose(
            v4.set(camX + Math.cos(g.a) * g.r, 1.5 + Math.sin(g.a) * g.r, g.z),
            q4.setFromEuler(e4),
            s4.set(1, 1, g.l),
          ),
        );
      });
      wind.instanceMatrix.needsUpdate = true;
    }
    float += ((gravityTimer > 0 ? 1 : 0) - float) * near(gravityTimer > 0 ? 1.6 : 4, dt);
    litter.visible = float > 0.02;
    if (litter.visible) {
      bits.forEach((b, i) => {
        const z = ((((p.z + b.z) % 80) + 80) % 80) - 66;
        e4.set(b.r + t * 0.7, b.r * 2 + t * 0.5, 0);
        litter.setMatrixAt(
          i,
          m4.compose(
            v4.set(b.x, b.y * float + Math.sin(t + b.r) * 0.1, z),
            q4.setFromEuler(e4),
            s4.setScalar(b.s * float),
          ),
        );
      });
      litter.instanceMatrix.needsUpdate = true;
    }
    // things thrown up stay where they were while the way slides on
    const slide = state.running || !over ? step * 0.55 : 0;
    if (Math.abs(slide) < 3) {
      for (const s of sparks.list) s.z += slide;
      for (const s of puffs.list) s.z += slide;
    }
    sparks.update(dt);
    puffs.update(dt);
    for (let i = waves.length - 1; i >= 0; i--) {
      const s = waves[i];
      s.t += dt / 0.45;
      if (s.t >= 1) {
        scene.remove(s.o);
        s.m.dispose();
        waves.splice(i, 1);
        continue;
      }
      s.o.scale.setScalar(1 + s.R * 2 * (1 - (1 - s.t) ** 2));
      s.m.color.copy(s.c).multiplyScalar((1 - s.t) ** 1.5);
    }

    sync(state, t, dark);
    shades.count = nShade;
    shades.instanceMatrix.needsUpdate = true;
    shadeM.opacity = dark ? 0.85 : 0.42;
    if (draw) renderer.render(scene, camera);
  }
  /** Before the first picture: its shaders are made while the menu is alive already. */
  function open(state) {
    render(state, 0.016, 0, false);
    REAL.order(renderer, scene, camera);
    return REAL.linked(renderer);
  }

  function onResize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pace.ratio);
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', onResize);
  onResize();

  return {
    render,
    open,
    spawnBurst,
    spawnSparks,
    spawnShockwave,
    spawnDust,
    addShake,
    rebuildRunner,
    setBoardColors: (b) => runner.setBoardColors(b),
    clearEntities,
    isFlipped: () => Math.abs(camRoll) > PI * 0.5,
    /** How much of the way is still to be made (0 when all is ready). */
    left: () => todo.length + models.length,
    // for ?debug tools only (main.js exposes it as RR.world)
    debug: {
      draw: render,
      renderer,
      scene,
      camera,
      chaser: drone,
      guard,
      zones,
      U,
      pace,
      pieceOf,
      wear: rebuildRunner,
      get runner() {
        return runner;
      },
    },
  };
}

/** Gulls over the bay: two wings each, beating; one draw call. */
function gulls() {
  const n = LOW ? 6 : 14;
  const g = new THREE.BufferGeometry();
  // body and two wings, each wing in two parts; aWing: how much a point moves with the beat
  const pos = [];
  const wing = [];
  const col = [];
  const tri = (pts, c) => {
    for (const [x, y, z, k] of pts) {
      pos.push(x, y, z);
      wing.push(k);
      col.push(...c);
    }
  };
  const w = [0.93, 0.94, 0.95];
  const gr = [0.55, 0.6, 0.65];
  const bk = [0.1, 0.1, 0.11];
  for (const s of [-1, 1]) {
    tri(
      [
        [0, 0.06, -0.32, 0],
        [s * 0.09, 0, 0, 0],
        [0, 0.03, 0.34, 0],
      ],
      w,
    );
    tri(
      [
        [0, -0.07, -0.05, 0],
        [s * 0.09, 0, 0, 0],
        [0, 0.06, -0.32, 0],
      ],
      w,
    );
    tri(
      [
        [s * 0.06, 0.02, -0.14, 0],
        [s * 0.06, 0.02, 0.12, 0],
        [s * 0.55, 0.02, -0.12, 0.5],
      ],
      gr,
    );
    tri(
      [
        [s * 0.06, 0.02, 0.12, 0],
        [s * 0.55, 0.02, 0.1, 0.5],
        [s * 0.55, 0.02, -0.12, 0.5],
      ],
      gr,
    );
    tri(
      [
        [s * 0.55, 0.02, -0.12, 0.5],
        [s * 0.55, 0.02, 0.1, 0.5],
        [s * 1.0, 0.02, 0.08, 1],
      ],
      gr,
    );
    tri(
      [
        [s * 1.0, 0.02, 0.08, 1],
        [s * 0.8, 0.02, -0.02, 0.8],
        [s * 1.12, 0.02, 0.14, 1.1],
      ],
      bk,
    );
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('wing', new THREE.Float32BufferAttribute(wing, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.t = REAL.U.time;
    sh.vertexShader = `attribute float wing; uniform float t;\n${sh.vertexShader}`.replace(
      '#include <begin_vertex>',
      `vec3 transformed = position;
#ifdef USE_INSTANCING
float ph = instanceMatrix[3][0] * 0.05 + float( gl_InstanceID ) * 1.7;
#else
float ph = 0.0;
#endif
float glide = smoothstep( -0.2, 0.5, sin( t * 0.5 + ph ) );
transformed.y += wing * wing * ( 0.12 + sin( t * 9.0 + ph ) * 0.34 * glide );`,
    );
  };
  const mesh = new THREE.InstancedMesh(g, m, n);
  mesh.frustumCulled = false;
  const f = Array.from({ length: n }, (_, i) => ({
    r: 14 + REAL.hash(i, 1) * 40,
    x: (REAL.hash(i, 2) - 0.5) * 70,
    y: 4 + REAL.hash(i, 3) * 22,
    z: -30 - REAL.hash(i, 4) * 70,
    v: (0.12 + REAL.hash(i, 5) * 0.14) * (i % 2 ? 1 : -1),
    p: i * 2.1,
  }));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  return {
    mesh,
    fly(t) {
      f.forEach((b, i) => {
        const a = t * b.v + b.p;
        e.set(0, -a + (b.v > 0 ? PI : 0), b.v > 0 ? 0.35 : -0.35, 'YXZ');
        m4.compose(
          new THREE.Vector3(
            b.x + Math.cos(a) * b.r,
            b.y + Math.sin(t * 0.4 + b.p) * 1.5,
            b.z + Math.sin(a) * b.r * 0.6,
          ),
          q.setFromEuler(e),
          new THREE.Vector3(1, 1, 1),
        );
        mesh.setMatrixAt(i, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
