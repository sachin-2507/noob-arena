// 3D scene, soft shadows, sky dome, catenary arches, biome interpolation, shop 3D preview & VFX pools.
import { LANES, TRAIN_H, RAMP_LEN } from './data.js';
import { biomeAt, laneX, speedAt } from './rules.js';
import { createTextures } from './tex.js';
import {
  createRunner,
  animateRunner,
  createChaser,
  createTrain,
  createBarrier,
  createCoin,
  createPowerup,
  createPortal,
  freeEntity,
  SHARED_GEO,
} from './models.js';

const THREE = window.THREE;

function makeContactShadowTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(6, 4, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 4, 14, 0.32)');
  grad.addColorStop(1, 'rgba(6, 4, 14, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Bake the still parts of a group into one mesh per material (and shadow setting): a track segment is
    ~100 small meshes and a train ~20, each only ever moved as a whole, so this turns hundreds of draw
    calls into a few. Parts in keep (shown, hidden or spun on their own) stay separate; shapes in shared
    (used by other objects) are copied, never freed. */
const _inv = new THREE.Matrix4(),
  _rel = new THREE.Matrix4();
function mergeStatic(group, keep = [], shared = null) {
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();
  const buckets = new Map();
  group.traverseVisible((o) => {
    const g = o.geometry;
    if (!o.isMesh || o === group || keep.includes(o) || Array.isArray(o.material) || o.children.length)
      return;
    if (!g.index || !g.attributes.normal || !g.attributes.uv) return;
    const k = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(o);
  });
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    let nv = 0,
      ni = 0;
    for (const o of list) {
      nv += o.geometry.attributes.position.count;
      ni += o.geometry.index.count;
    }
    const pos = new Float32Array(nv * 3),
      nor = new Float32Array(nv * 3),
      uv = new Float32Array(nv * 2),
      idx = new Uint32Array(ni);
    let v = 0,
      n = 0;
    for (const o of list) {
      _rel.multiplyMatrices(_inv, o.matrixWorld);
      const g = o.geometry.clone().applyMatrix4(_rel);
      pos.set(g.attributes.position.array, v * 3);
      nor.set(g.attributes.normal.array, v * 3);
      uv.set(g.attributes.uv.array, v * 2);
      const src = g.index.array;
      for (let j = 0; j < src.length; j++) idx[n + j] = src[j] + v;
      v += g.attributes.position.count;
      n += src.length;
      g.dispose();
      if (!shared || !shared.has(o.geometry)) o.geometry.dispose();
      o.parent.remove(o);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, list[0].material);
    m.castShadow = list[0].castShadow;
    m.receiveShadow = list[0].receiveShadow;
    group.add(m);
  }
}

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(container, runnerStyle, boardStyle) {
  // Phones: high-density screens barely need anti-aliasing, and 2x resolution with MSAA is more than most
  // phone GPUs can fill at 60 fps. Start at up to 1.5x there, and drop further while frames run slow.
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  const DPR = window.devicePixelRatio || 1;
  const renderer = new THREE.WebGLRenderer({
    antialias: !(TOUCH && DPR >= 2),
    powerPreference: 'high-performance',
  });
  const maxRatio = Math.min(DPR, TOUCH ? 1.5 : 2);
  let ratio = maxRatio;
  renderer.setPixelRatio(ratio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = TOUCH ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // soft filtering costs phones a lot
  if (THREE.ACESFilmicToneMapping) renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x261248);
  scene.fog = new THREE.FogExp2(0x5c2751, 0.0105);

  const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 240);
  camera.position.set(0, 5.4, 8.2);

  // Lighting + real-time soft directional shadows
  const hemi = new THREE.HemisphereLight(0xffe1c6, 0x261748, 1.05);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff1d6, 1.35);
  sun.position.set(12, 22, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -13;
  sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -12;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  // Pooled dynamic headlight for closest oncoming express train
  const trainHeadlight = new THREE.PointLight(0xfff0b8, 0, 26, 1.5);
  scene.add(trainHeadlight);

  // Procedural Sky Dome gradient shader
  const skyUniforms = {
    uTop: { value: new THREE.Color(0x261248) },
    uBot: { value: new THREE.Color(0xff7b4b) },
    uAccent: { value: new THREE.Color(0xff8c42) },
  };
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(205, 24, 16),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uBot;
        uniform vec3 uAccent;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.45 + 0.12, 0.0, 1.0);
          vec3 col = mix(uBot, uTop, pow(h, 0.72));
          float sunGlow = pow(max(0.0, dot(dir, normalize(vec3(0.0, 0.16, -1.0)))), 12.0);
          col += uAccent * sunGlow * 0.42;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  scene.add(skyDome);

  // Distant glowing sun/moon disc + soft halo
  const orbGroup = new THREE.Group();
  orbGroup.position.set(0, 22, -172);
  const orb = new THREE.Mesh(
    new THREE.CircleGeometry(15, 28),
    new THREE.MeshBasicMaterial({ color: 0xffa852, fog: false }),
  );
  const orbHalo = new THREE.Mesh(
    new THREE.RingGeometry(15, 24, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffa852,
      transparent: true,
      opacity: 0.2,
      fog: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  orbGroup.add(orb, orbHalo);
  scene.add(orbGroup);

  // Distant city skyline silhouettes
  const skylineRng = makeRng(2049);
  const skylineMat = new THREE.MeshBasicMaterial({ color: 0x1a1133, fog: false });
  const skylineWindowMat = new THREE.MeshBasicMaterial({
    color: 0xffb86b,
    transparent: true,
    opacity: 0.35,
    fog: false,
  });
  const skylineGroup = new THREE.Group();
  for (let i = 0; i < 28; i++) {
    const bw = 6 + skylineRng() * 8;
    const bh = 14 + skylineRng() * 36;
    const bx = -126 + i * 9.2 + (skylineRng() - 0.5) * 3;
    const bz = -162 - skylineRng() * 14;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 6), skylineMat);
    tower.position.set(bx, bh * 0.5 - 4, bz);
    skylineGroup.add(tower);

    if (bh > 28) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 6, 6), skylineMat);
      spire.position.set(bx, bh - 1, bz);
      skylineGroup.add(spire);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), skylineWindowMat);
      beacon.position.set(bx, bh + 2.1, bz);
      skylineGroup.add(beacon);
    }
  }
  scene.add(skylineGroup);

  // High-altitude clouds for Sky Bridge biome
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xeaf7ff,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  for (let i = 0; i < 10; i++) {
    const w = 18 + (i % 3) * 10;
    const cl = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, 8), cloudMat);
    cl.position.set(-70 + i * 16, 26 + (i % 4) * 4, -125 - (i % 3) * 12);
    cloudGroup.add(cl);
  }
  scene.add(cloudGroup);

  const tex = createTextures();

  // Endless scrolling floor track tiles (4 x 60m)
  const SEG_LEN = 60;
  const floorSegs = [];
  const ceilings = [];

  // 10.5m plane aligns tex.track lane centers [100, 256, 412] accurately with LANES [-3.2, 0, +3.2]
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.track,
    bumpMap: tex.trackBump,
    bumpScale: 0.045,
    roughnessMap: tex.trackRough,
    roughness: 1.0,
    metalness: 0.35,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: tex.concrete,
    bumpMap: tex.concreteBump,
    bumpScale: 0.03,
    roughness: 0.84,
    metalness: 0.08,
  });
  const ceilMat = new THREE.MeshStandardMaterial({
    map: tex.neonGrid,
    roughness: 0.35,
    emissive: 0x160a38,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0,
  });
  const bldgMat = new THREE.MeshStandardMaterial({
    map: tex.building,
    bumpMap: tex.buildingBump,
    bumpScale: 0.06,
    roughness: 0.72,
    metalness: 0.12,
  });
  const steelArchM = new THREE.MeshStandardMaterial({ color: 0x3b4459, roughness: 0.45, metalness: 0.72 });
  const cableM = new THREE.MeshBasicMaterial({ color: 0x151924 });
  const fireEscapeM = new THREE.MeshStandardMaterial({ color: 0x1f2536, roughness: 0.6, metalness: 0.65 });
  const poleM = new THREE.MeshStandardMaterial({ color: 0x454f6b, roughness: 0.4, metalness: 0.7 });
  const lampM = new THREE.MeshBasicMaterial({ color: 0x9ef7ff });

  const bRng = makeRng(8080);

  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    // a static part of the segment at (x, y, z); mergeStatic folds each material's parts into one mesh
    const put = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      seg.add(m);
      return m;
    };

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(10.5, SEG_LEN), floorMat);
    ground.rotation.x = -Math.PI * 0.5;
    ground.receiveShadow = true;
    seg.add(ground);

    // Concrete platform curbs flush against the 10.5m ballast bed
    for (const sx of [-7.35, 7.35]) {
      put(new THREE.BoxGeometry(4.2, 0.56, SEG_LEN), concreteMat, sx, 0.26, 0).receiveShadow = true;
    }

    // Overhead neon ceiling (revealed smoothly in Gravity Mode)
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(15.5, SEG_LEN), ceilMat);
    ceil.rotation.x = Math.PI * 0.5;
    ceil.position.y = 11.5;
    ceil.visible = false;
    seg.add(ceil);
    ceilings.push(ceil);

    // The overhead line as real electrified railways hang it (it was box columns, a box beam and one sagging
    // cable a lane): every 30 m a portal of two I-beam masts carrying a lattice beam, insulators dropping from
    // it, and over each lane a messenger wire that sags between portals, with the level contact wire the
    // pantograph runs on hung under it by droppers every 5 m. Masts are at z -15 and 15, so a span's low
    // point falls on z -30 / 0 / 30 and the wires run on across the joins between segments
    const MW_TOP = 10.0,
      MW_SAG = 0.38,
      CW_Y = 9.52;
    const mwY = (z) => {
      const m = Math.round(z / 30) * 30; // the nearest mid-span
      const t = (z - m) / 15;
      return MW_TOP - MW_SAG * (1 - t * t);
    };
    for (const az of [-15, 15]) {
      for (const side of [-1, 1]) {
        // an I-beam mast: two flanges and the web between them
        for (const fz of [-0.15, 0.15])
          put(new THREE.BoxGeometry(0.34, 11, 0.04), steelArchM, side * 5.45, 5.5, az + fz).castShadow = true;
        put(new THREE.BoxGeometry(0.04, 11, 0.28), steelArchM, side * 5.45, 5.5, az);
      }
      // the lattice beam: a top and a bottom chord with diagonals zig-zagging between them, its underside
      // (10.5 m) just over a jetpack runner's head
      for (const cy of [10.98, 10.55]) put(new THREE.BoxGeometry(11.2, 0.1, 0.22), steelArchM, 0, cy, az);
      const nD = 12,
        dx = 10.6 / nD,
        dl = Math.hypot(dx, 0.43),
        da = Math.atan2(0.43, dx);
      for (let k = 0; k < nD; k++)
        put(new THREE.BoxGeometry(dl, 0.05, 0.05), steelArchM, -5.3 + dx * (k + 0.5), 10.765, az).rotation.z =
          k % 2 ? da : -da;
      // insulators dropping from the beam to each lane's messenger wire
      for (const lx of LANES)
        put(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 6), steelArchM, lx, MW_TOP + 0.25, az);
    }
    for (const lx of LANES) {
      const pts = [];
      for (let z = -30; z <= 30.001; z += 2.5) pts.push(new THREE.Vector3(lx, mwY(z), z));
      const mw = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.022, 3),
        cableM,
      );
      seg.add(mw);
      put(new THREE.CylinderGeometry(0.02, 0.02, 60, 4), cableM, lx, CW_Y, 0).rotation.x = Math.PI * 0.5;
      for (let z = -27.5; z < 30; z += 5) {
        const h = mwY(z) - CW_Y;
        put(new THREE.CylinderGeometry(0.008, 0.008, h, 3), cableM, lx, CW_Y + h / 2, z);
      }
    }

    // Urban facades + fire escapes + rooftop water towers/HVAC + streetlamps
    for (const side of [-1, 1]) {
      for (let b = 0; b < 3; b++) {
        const h = 11 + ((i * 7 + b * 11 + (side > 0 ? 3 : 0)) % 15);
        const bz = -20 + b * 20;
        const bx = side * 13.8;
        const box = put(new THREE.BoxGeometry(7, h, 17.6), bldgMat, bx, h * 0.5, bz);
        box.castShadow = box.receiveShadow = true;

        // Rooftop parapet trim + water tower / HVAC unit
        put(new THREE.BoxGeometry(7.3, 0.45, 17.9), fireEscapeM, bx, h + 0.18, bz);
        if (bRng() < 0.6)
          put(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 10), fireEscapeM, bx - side * 1.4, h + 1.4, bz);
        else put(new THREE.BoxGeometry(2.4, 1.1, 3.2), steelArchM, bx - side * 1.2, h + 0.7, bz + 2);

        // Iron fire escapes on select buildings, as on real city walls (they were black slabs): at each landing
        // a slatted platform with a railing (top and mid rails, balusters, end rails back to the wall), and a
        // stair climbing from one landing to the next along the wall
        if ((i + b) % 2 === 0) {
          const fx = bx - side * 3.85, // the landings' centre line, out from the wall
            ox = -side * 0.45, // their outer edge, from that line
            fe = (w, hh, d, x, y, z) => put(new THREE.BoxGeometry(w, hh, d), fireEscapeM, x, y, z);
          const levels = [4.2, 7.6].filter((fy) => fy < h - 1.5);
          for (const fy of levels) {
            for (let k = 0; k < 7; k++) fe(0.95, 0.05, 0.5, fx, fy, bz - 1.8 + k * 0.6); // slats
            for (const z of [-2.05, 2.05]) fe(0.95, 0.12, 0.06, fx, fy - 0.04, bz + z); // end frames
            fe(0.06, 0.12, 4.2, fx + ox, fy - 0.04, bz); // the outer frame
            for (const ry of [0.95, 0.5]) fe(0.05, 0.05, 4.2, fx + ox, fy + ry, bz); // top and mid rails
            for (let k = 0; k <= 12; k++) fe(0.035, 0.95, 0.035, fx + ox, fy + 0.475, bz - 2.1 + k * 0.35); // balusters
            for (const z of [-2.1, 2.1]) fe(0.95, 0.05, 0.05, fx, fy + 0.95, bz + z); // end rails to the wall
          }
          // the stair between landings: two stringers rising along the wall with treads between them
          for (let l = 0; l + 1 < levels.length; l++) {
            const y0 = levels[l],
              y1 = levels[l + 1],
              run = 3.0,
              rise = y1 - y0,
              len = Math.hypot(run, rise),
              ang = Math.atan2(rise, run);
            for (const dx of [-0.15, 0.15])
              fe(0.04, 0.16, len, fx + side * 0.05 + dx, (y0 + y1) / 2, bz).rotation.x = ang;
            const n = 10;
            for (let k = 1; k < n; k++)
              fe(0.36, 0.03, 0.24, fx + side * 0.05, y0 + (rise * k) / n, bz + run / 2 - (run * k) / n);
          }
        }
      }

      // Trackside streetlight poles
      for (const pz of [-22, 8]) {
        put(new THREE.CylinderGeometry(0.09, 0.12, 5.4, 8), poleM, side * 6.0, 2.7, pz);
        put(new THREE.BoxGeometry(0.9, 0.1, 0.12), poleM, side * 5.6, 5.35, pz);
        put(new THREE.BoxGeometry(0.65, 0.12, 0.24), lampM, side * 5.35, 5.28, pz);
      }
    }

    mergeStatic(seg, ceilings);
    seg.position.z = -i * SEG_LEN + 20;
    scene.add(seg);
    floorSegs.push(seg);
  }

  // Runner & chaser
  let runner = createRunner(runnerStyle, boardStyle);
  scene.add(runner.root);

  const chaser = createChaser();
  scene.add(chaser.group);

  // Grounded contact shadows (runner + pooled low-coin shadows)
  const contactShadowTex = makeContactShadowTex();
  const runnerShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const runnerShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), runnerShadowMat);
  runnerShadow.rotation.x = -Math.PI * 0.5;
  runnerShadow.position.y = 0.03;
  scene.add(runnerShadow);

  const coinShadowPool = [];
  const coinShadowGeo = new THREE.PlaneGeometry(0.9, 0.9);
  const coinShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(coinShadowGeo, coinShadowMat);
    m.rotation.x = -Math.PI * 0.5;
    m.visible = false;
    scene.add(m);
    coinShadowPool.push(m);
  }

  // High-speed wind streaks
  const windStreaks = [];
  const windGeo = new THREE.BoxGeometry(0.035, 0.035, 3.4);
  const windMat = new THREE.MeshBasicMaterial({
    color: 0xdff8ff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const windRng = makeRng(999);
  for (let i = 0; i < 18; i++) {
    const ws = new THREE.Mesh(windGeo, windMat);
    ws.position.set(
      (windRng() > 0.5 ? 1 : -1) * (3.8 + windRng() * 4.8),
      1.2 + windRng() * 6.5,
      -windRng() * 45,
    );
    scene.add(ws);
    windStreaks.push(ws);
  }

  // Dynamic object pools mapped by object reference / id
  const entityMap = new Map();
  /* Trains and barriers are rigid, so each one is baked into a few meshes (a few draw calls instead of
     ~20). Every train of the same kind, colour and direction is identical: the first is built and baked
     once, and the rest are clones sharing its shapes, so a spawn uploads nothing to the GPU. */
  const obstacleProtos = new Map();
  function spawnObstacle(ob) {
    const key = `${ob.kind}|${ob.color || 0}|${ob.speed > 0}`;
    let proto = obstacleProtos.get(key);
    if (!proto) {
      proto =
        ob.kind === 'train' || ob.kind === 'ramp'
          ? createTrain(ob.kind, ob.color || 0, tex, ob.speed > 0)
          : createBarrier(ob.kind, tex);
      mergeStatic(proto, [], SHARED_GEO);
      proto.traverse((o) => o.geometry && SHARED_GEO.add(o.geometry)); // kept for the next clone
      obstacleProtos.set(key, proto);
    }
    return proto.clone();
  }
  const particles = [];
  const shockwaves = [];
  const pGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  const sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.42);
  const dustGeo = new THREE.SphereGeometry(0.18, 6, 6);
  const waveGeo = new THREE.RingGeometry(0.6, 1.0, 28);
  waveGeo.rotateX(-Math.PI * 0.5);

  const burstMats = new Map();
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffc845,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustMat = new THREE.MeshBasicMaterial({
    color: 0xc2bbd4,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });

  function spawnBurst(x, y, z, color, count = 12, speed = 10) {
    let m = burstMats.get(color);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color });
      burstMats.set(color, m);
    }
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(pGeo, m);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      particles.push({
        kind: 'debris',
        mesh,
        vx: (Math.random() - 0.5) * speed * 1.6,
        vy: Math.random() * speed * 1.1 + 2.2,
        vz: (Math.random() - 0.5) * speed,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75,
        grav: 24,
      });
    }
  }

  function spawnSparks(x, y, z, dirX = 0, count = 12) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      const vx = dirX * 4 + (Math.random() - 0.5) * 9;
      const vy = 2 + Math.random() * 7;
      const vz = 4 + Math.random() * 8;
      particles.push({
        kind: 'spark',
        mesh,
        vx,
        vy,
        vz,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        grav: 18,
      });
    }
  }

  function spawnDust(x, y, z, count = 4) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(dustGeo, dustMat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.35, y + 0.12, z + (Math.random() - 0.5) * 0.25);
      scene.add(mesh);
      particles.push({
        kind: 'dust',
        mesh,
        // a low kick at the shoes that settles back (they used to rise faster and faster to head height)
        vx: (Math.random() - 0.5) * 1.4,
        vy: 0.35 + Math.random() * 0.55,
        vz: 3.5 + Math.random() * 3.5,
        life: 0.3 + Math.random() * 0.16,
        maxLife: 0.46,
        grav: 2.2,
      });
    }
  }

  function spawnShockwave(x, y, z, color = 0xffd23f, maxRadius = 14) {
    const m = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(waveGeo, m);
    mesh.position.set(x, Math.max(0.08, y), z);
    scene.add(mesh);
    shockwaves.push({
      mesh,
      mat: m,
      life: 0.42,
      maxLife: 0.42,
      maxRadius,
    });
  }

  let shake = 0;
  let camRoll = 0;
  let camX = 0;
  let camY = 5.4;
  let camZ = 8.2;
  let ceilOpacity = 0;
  let lastStrideSign = 1;
  let prevOverdrive = 0;
  let prevStumble = 0;

  function addShake(amount) {
    shake = Math.min(1.2, shake + amount);
  }

  function rebuildRunner(newStyle, newBoard) {
    scene.remove(runner.root);
    freeEntity(runner.root); // menus and shop previews rebuild the runner often
    runner = createRunner(newStyle, newBoard);
    scene.add(runner.root);
  }

  function setBoardColors(b) {
    runner.setBoardColors(b);
  }

  function clearEntities() {
    for (const mesh of entityMap.values()) {
      scene.remove(mesh);
      freeEntity(mesh);
    }
    entityMap.clear();
    // a fresh run starts the right way up: a run that ended inside a gravity flip left the camera rolled,
    // and until it rolled back past 90 degrees the next run's left and right were still swapped
    camRoll = 0;
  }

  function surfaceHeightUnderPlayer(player, obstacles) {
    let h = 0;
    for (const ob of obstacles) {
      if (ob.smashed || ob.lane !== player.lane) continue;
      if (player.z + 0.5 < ob.z0 || player.z - 0.5 > ob.z1) continue;
      if (ob.kind === 'train' && player.y >= TRAIN_H - 0.6) {
        h = Math.max(h, TRAIN_H);
      } else if (ob.kind === 'ramp') {
        const rLen = ob.rampLen || RAMP_LEN;
        if (player.z <= ob.z0 + rLen) {
          const u = Math.max(0, Math.min(1, (player.z - ob.z0) / rLen));
          const ry = u * TRAIN_H;
          if (player.y >= ry - 0.9) h = Math.max(h, ry);
        } else if (player.y >= TRAIN_H - 0.6) {
          h = Math.max(h, TRAIN_H);
        }
      }
    }
    return h;
  }

  function syncEntities(state, t) {
    const activeSet = new Set();
    const pz = state.player.z;
    const hideNearShop = state.shopPreview ? -14 : 36;
    let closestOncomingDist = Infinity;
    let closestOncomingX = 0;
    let closestOncomingRelZ = 0;

    for (const ob of state.obstacles) {
      if (ob.smashed) continue;
      const relZ = -(ob.z0 - pz);
      if (relZ < -155 || relZ > hideNearShop) continue;
      activeSet.add(ob.id);
      let mesh = entityMap.get(ob.id);
      if (!mesh) {
        mesh = spawnObstacle(ob);
        scene.add(mesh);
        entityMap.set(ob.id, mesh);
      }
      const ox = laneX(ob.lane);
      mesh.position.set(ox, 0, relZ);

      if (ob.speed > 0 && relZ < 4 && relZ > -52) {
        const d = Math.abs(relZ);
        if (d < closestOncomingDist) {
          closestOncomingDist = d;
          closestOncomingX = ox;
          closestOncomingRelZ = relZ;
        }
      }
    }

    if (closestOncomingDist < Infinity) {
      trainHeadlight.position.set(closestOncomingX, 1.45, closestOncomingRelZ + 3.2);
      trainHeadlight.intensity = 2.6;
    } else {
      trainHeadlight.intensity = 0;
    }

    let shadowIdx = 0;
    for (const c of state.coins) {
      if (c.collected) continue;
      const relZ = -(c.z - pz);
      if (relZ < -125 || relZ > (state.shopPreview ? -10 : 15)) continue;
      const key = c._key || (c._key = `c-${c.lane}-${c.z.toFixed(2)}`);
      activeSet.add(key);
      let mesh = entityMap.get(key);
      if (!mesh) {
        mesh = createCoin();
        scene.add(mesh);
        entityMap.set(key, mesh);
      }
      const x = c.mx !== undefined ? c.mx : laneX(c.lane);
      const y = c.my !== undefined ? c.my : c.y;
      mesh.position.set(x, y + Math.sin(t * 5 + c.z) * 0.1, relZ);
      mesh.rotation.y = t * 4 + c.z * 0.4;

      if (shadowIdx < coinShadowPool.length && y < 2.2 && relZ > -42 && relZ < 6) {
        const sm = coinShadowPool[shadowIdx++];
        sm.visible = true;
        sm.position.set(x, 0.03, relZ);
      }
    }
    for (let i = shadowIdx; i < coinShadowPool.length; i++) {
      coinShadowPool[i].visible = false;
    }

    for (const p of state.pickups) {
      if (p.collected) continue;
      const relZ = -(p.z - pz);
      if (relZ < -130 || relZ > (state.shopPreview ? -10 : 15)) continue;
      activeSet.add(p.id);
      let mesh = entityMap.get(p.id);
      if (!mesh) {
        mesh = createPowerup(p.kind);
        scene.add(mesh);
        entityMap.set(p.id, mesh);
      }
      mesh.position.set(laneX(p.lane), p.y + Math.sin(t * 4) * 0.22, relZ);
      mesh.rotation.y = t * 2.4;
    }

    for (const pt of state.portals) {
      if (pt.triggered) continue;
      const relZ = -(pt.z - pz);
      if (relZ < -140 || relZ > (state.shopPreview ? -10 : 15)) continue;
      activeSet.add(pt.id);
      let mesh = entityMap.get(pt.id);
      if (!mesh) {
        mesh = createPortal();
        scene.add(mesh);
        entityMap.set(pt.id, mesh);
      }
      mesh.position.set(laneX(pt.lane), 1.65, relZ);
      mesh.children[0].rotation.z = t * 2.2;
      mesh.children[1].rotation.z = -t * 3.4;
      if (mesh.children[2]) mesh.children[2].rotation.z = t * 4.6;
    }

    for (const [k, mesh] of entityMap.entries()) {
      if (!activeSet.has(k)) {
        scene.remove(mesh);
        freeEntity(mesh);
        entityMap.delete(k);
      }
    }
  }

  const c1 = new THREE.Color();
  const c2 = new THREE.Color();
  const cTop = new THREE.Color();
  const cBot = new THREE.Color();
  const cAcc = new THREE.Color();

  function render(state, dt, t) {
    const { player, gravityTimer } = state;
    const isShop = Boolean(state.shopPreview);

    // Update scrolling floor segments
    const offset = player.z % SEG_LEN;
    for (let i = 0; i < floorSegs.length; i++) {
      floorSegs[i].position.z = -i * SEG_LEN + offset;
    }

    // Biome + Gravity Portal atmosphere blend
    const bio = biomeAt(player.z);
    if (gravityTimer > 0) {
      cTop.setHex(0x07041c);
      cBot.setHex(0x280d4a);
      cAcc.setHex(0xff2e93);
      scene.background.lerp(cTop, Math.min(1, dt * 6));
      scene.fog.color.lerp(cBot, Math.min(1, dt * 6));
      skyUniforms.uTop.value.lerp(cTop, Math.min(1, dt * 6));
      skyUniforms.uBot.value.lerp(cBot, Math.min(1, dt * 6));
      skyUniforms.uAccent.value.lerp(cAcc, Math.min(1, dt * 6));
      orb.material.color.setHex(0xff2e93);
      orbHalo.material.color.setHex(0x00f0ff);
      hemi.color.setHex(0xa86bff);
      hemi.groundColor.setHex(0x160a38);
      skylineMat.color.setHex(0x120826);
      cloudMat.opacity += (0 - cloudMat.opacity) * Math.min(1, dt * 4);
    } else {
      cTop.setHex(bio.current.skyTop).lerp(c2.setHex(bio.next.skyTop), bio.t);
      cBot.setHex(bio.current.skyBot).lerp(c2.setHex(bio.next.skyBot), bio.t);
      cAcc.setHex(bio.current.accent).lerp(c2.setHex(bio.next.accent), bio.t);
      c1.setHex(bio.current.fog).lerp(c2.setHex(bio.next.fog), bio.t);

      scene.background.lerp(cTop, Math.min(1, dt * 4));
      scene.fog.color.lerp(c1, Math.min(1, dt * 4));
      skyUniforms.uTop.value.lerp(cTop, Math.min(1, dt * 4));
      skyUniforms.uBot.value.lerp(cBot, Math.min(1, dt * 4));
      skyUniforms.uAccent.value.lerp(cAcc, Math.min(1, dt * 4));
      orb.material.color.copy(cAcc);
      orbHalo.material.color.copy(cBot);

      c2.setHex(bio.current.building);
      skylineMat.color.lerp(c2.multiplyScalar(0.55), Math.min(1, dt * 4));
      skylineWindowMat.color.copy(cAcc);
      hemi.color.copy(cBot).lerp(c1.setHex(0xffffff), 0.55);
      hemi.groundColor.setHex(bio.current.ground);

      const skyWeight = bio.current.id === 'sky' ? 1 - bio.t : bio.next.id === 'sky' ? bio.t : 0;
      cloudMat.opacity += (skyWeight * 0.42 - cloudMat.opacity) * Math.min(1, dt * 3);
    }

    // Smoothly reveal neon ceiling only in Gravity Portal mode
    const targetCeil = gravityTimer > 0 ? 0.94 : 0;
    ceilOpacity += (targetCeil - ceilOpacity) * Math.min(1, dt * 5);
    ceilMat.opacity = ceilOpacity;
    const showCeil = ceilOpacity > 0.02;
    for (const c of ceilings) c.visible = showCeil;

    // Directional shadow frustum & lighting track the runner
    if (isShop) {
      sun.position.set(player.x - 4, 8, 7);
      sun.target.position.set(player.x, 1.0, 0);
    } else {
      sun.position.set(player.x + 12, 22, 12);
      sun.target.position.set(player.x, 0, -10);
    }

    // Runner placement & animation
    runner.root.position.set(player.x, player.y, 0);
    if (isShop) {
      runner.root.rotation.y = Math.PI + Math.sin(t * 0.75) * 0.55;
    } else {
      runner.root.rotation.y = 0;
    }

    animateRunner(runner, t, {
      rolling: player.rolling,
      onGround: player.onGround,
      jetpack: player.jetpack,
      board: player.board,
      overdrive: player.overdrive,
      laneTilt: player.laneTilt,
      shopPreview: isShop,
      shopPreviewBoard: Boolean(state.shopPreviewBoard),
    });

    // Grounded contact shadow under runner
    const surfY = isShop ? 0 : surfaceHeightUnderPlayer(player, state.obstacles);
    const heightAbove = Math.max(0, player.y - surfY);
    runnerShadow.position.set(player.x, surfY + 0.03, 0);
    const sScale = Math.max(0.32, Math.min(1.08, 1.08 - heightAbove * 0.095));
    runnerShadow.scale.setScalar(sScale);
    runnerShadowMat.opacity = Math.max(0.1, Math.min(0.56, 0.56 - heightAbove * 0.068));

    // Footstep dust puffs + auto-VFX on stumble/overdrive onset
    if (!isShop) {
      const strideSign = Math.sin(t * 16) >= 0 ? 1 : -1;
      if (player.onGround && !player.rolling && player.jetpack <= 0 && strideSign !== lastStrideSign) {
        lastStrideSign = strideSign;
        if (player.board <= 0) spawnDust(player.x + strideSign * 0.16, player.y, 0.05, 2);
      }
      if (player.stumble > prevStumble + 0.2) {
        spawnSparks(player.x, player.y + 0.9, -0.2, -player.laneTilt * 2, 14);
      }
      if (player.overdrive > prevOverdrive + 0.5) {
        spawnShockwave(player.x, player.y + 0.25, 0, 0xffd23f, 12);
      }
    }
    prevStumble = player.stumble;
    prevOverdrive = player.overdrive;

    // Chaser drone animation (hidden during shop close-up)
    chaser.group.visible = !isShop;
    if (!isShop) {
      const chaseDist = player.stumble > 0 ? 2.2 : 5.4;
      chaser.group.position.x += (player.x - chaser.group.position.x) * Math.min(1, dt * 7);
      chaser.group.position.y = player.y * 0.45 + Math.sin(t * 6) * 0.16;
      chaser.group.position.z += (chaseDist - chaser.group.position.z) * Math.min(1, dt * 5);
      // diagonal pairs of a quadcopter's props turn opposite ways
      for (const r of chaser.rotors) r.spin.rotation.y = t * 38 * r.dir;
      chaser.spotlight.rotation.y = Math.sin(t * 3.2) * 0.35;
      const siren = Math.sin(t * 20) > 0;
      chaser.red.material.emissiveIntensity = siren ? 2.2 : 0.18;
      chaser.blue.material.emissiveIntensity = siren ? 0.18 : 2.2;
    }

    // Camera framing (Shop 3D Preview vs Gameplay follow + 180-deg Gravity Portal roll)
    const curSpeed = speedAt(player.z, player.overdrive > 0, player.jetpack > 0);
    if (isShop) {
      const portrait = camera.aspect < 0.95;
      const targetCamX = portrait ? player.x : player.x - 0.85;
      const targetCamY = portrait ? 1.48 : 1.75;
      const targetCamZ = portrait ? 8.5 : 3.9;
      const lookX = portrait ? player.x : player.x + 0.9;
      const lookY = portrait ? -0.92 : 1.08;

      camera.fov += (48 - camera.fov) * Math.min(1, dt * 7);
      camera.updateProjectionMatrix();
      camRoll += (0 - camRoll) * Math.min(1, dt * 8);
      camX += (targetCamX - camX) * Math.min(1, dt * 8);
      camY += (targetCamY - camY) * Math.min(1, dt * 8);
      camZ += (targetCamZ - camZ) * Math.min(1, dt * 8);
      camera.position.set(camX + Math.sin(t * 0.5) * 0.22, camY, camZ);
      camera.up.set(0, 1, 0);
      camera.lookAt(lookX, lookY, 0);
    } else {
      const targetFov =
        player.overdrive > 0 || player.jetpack > 0 ? 75 : 64 + Math.max(0, (curSpeed - 24) * 0.15);
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();

      const targetRoll = gravityTimer > 0 ? Math.PI : 0;
      camRoll += (targetRoll - camRoll) * Math.min(1, dt * 5.2);

      const targetX = player.x * 0.68;
      const targetY = player.jetpack > 0 ? player.y + 3.2 : Math.max(4.6, player.y + 4.4);
      const targetZ = player.jetpack > 0 ? 9.5 : 8.2;
      camX += (targetX - camX) * Math.min(1, dt * 9);
      camY += (targetY - camY) * Math.min(1, dt * 7);
      camZ += (targetZ - camZ) * Math.min(1, dt * 7);

      shake = Math.max(0, shake - dt * 3.2);
      const sx = (Math.random() - 0.5) * shake * 0.7;
      const sy = (Math.random() - 0.5) * shake * 0.7;

      camera.position.set(camX + sx, camY + sy, camZ);
      const totalRoll = camRoll - player.laneTilt * 0.12;
      camera.up.set(Math.sin(totalRoll), Math.cos(totalRoll), 0);
      camera.lookAt(player.x * 0.45, Math.max(1.6, player.y + 1.4), -18);
    }

    // High-speed wind streaks
    const windAlpha = isShop
      ? 0
      : Math.max(0, Math.min(0.45, (curSpeed - 26) / 48)) +
        (player.overdrive > 0 || player.jetpack > 0 ? 0.25 : 0);
    windMat.opacity = Math.min(0.6, windAlpha);
    for (const ws of windStreaks) {
      ws.visible = windAlpha > 0.03;
      if (ws.visible) {
        ws.position.z += (curSpeed * 1.45 + 14) * dt;
        if (ws.position.z > 12) ws.position.z = -48 - Math.random() * 14;
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        particles.splice(i, 1);
        continue;
      }
      p.vy -= p.grav * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.kind === 'debris') {
        p.mesh.rotation.x += dt * 8;
        p.mesh.rotation.y += dt * 6;
        p.mesh.scale.setScalar(Math.max(0.05, (p.life / p.maxLife) * 1.4));
      } else if (p.kind === 'dust') {
        // swell, then shrink away: the shared material can't fade one puff, and growing to 2.2x until the
        // last frame made each step leave a big blob that vanished at once
        const u = 1 - p.life / p.maxLife;
        p.mesh.scale.setScalar(0.5 + Math.sin(Math.min(1, u) * Math.PI) * 0.95);
      } else {
        p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
      }
    }

    // Update expanding shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        scene.remove(sw.mesh);
        sw.mat.dispose();
        shockwaves.splice(i, 1);
        continue;
      }
      const u = 1 - sw.life / sw.maxLife;
      const r = 0.6 + u * sw.maxRadius;
      sw.mesh.scale.set(r, 1, r);
      sw.mat.opacity = (1 - u) * 0.8;
    }

    syncEntities(state, t);
    renderer.render(scene, camera);
    adapt();
  }

  // adaptive resolution: average the frame time over ~1.5 s; below ~45 fps, render fewer pixels
  let fN = 0,
    fSum = 0,
    fLast = 0;
  function adapt() {
    const now = performance.now();
    const d = now - fLast;
    fLast = now;
    if (d > 0 && d < 100) {
      fSum += d;
      fN++;
    }
    if (fN < 90) return;
    const avg = fSum / fN;
    fN = fSum = 0;
    if (avg > 22 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.25);
      renderer.setPixelRatio(ratio);
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  return {
    render,
    spawnBurst,
    spawnSparks,
    spawnShockwave,
    spawnDust,
    addShake,
    rebuildRunner,
    setBoardColors,
    clearEntities,
    isFlipped: () => Math.abs(camRoll) > Math.PI * 0.5,
    // for ?debug tools only (main.js exposes it as RR.world)
    debug: { renderer, scene, camera, chaser },
  };
}
