// The 3D world of one track: sky, light, country, course and what lives beside it, built from the track's path
// (track.js) and its theme (data.js). The parts:
//   land.js     the ground, rivers and the sea, the mountains far off
//   course.js   road, barriers, tunnels, bridges, start, stands, boards, pads, coins
//   country.js  woods, houses, cacti, palms, towers
//   air.js      sun shadows of the whole country, dark tunnels, haze
//   real.js     surfaces, trees, props and the light of lamps (shared with other games of the arena)
//
// What it costs: things that stand still share one mesh per material, cut into squares so only the squares in
// view are drawn; trees are models near you and pictures farther off; setQuality() scales shadows, trees and
// small things at any time without building anything anew.
import { mulberry } from './logic.js';
import { shareGeo, disposeTree } from './geo.js';
import { AIR, more, sunMap, dropSun } from './air.js';
import { makeLand, makeWater, WALL_O } from './land.js';
import { buildCourse, Ribbons } from './course.js';
import { buildCountry } from './country.js';
/* global REAL */

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const hashStr = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

REAL.RECIPES.snow = {
  tile: 2.6,
  rough: 0.8,
  bump: 1.3,
  px(o, x, y) {
    const N = REAL.noise;
    const c = N.at(N.cloud(), x, y);
    const g = N.at(N.grain(), x, y);
    // small drifts the wind has drawn, with a crust that sparkles
    const s = N.at(N.streak(), y >> 1, x >> 1);
    o.v = 0.9 + (c - 0.5) * 0.12 + (g - 0.5) * 0.07 + (s - 0.5) * 0.05;
    o.h = c * 0.8 + s * 0.35 + g * 0.12;
  },
};

/** Once, before the first track: how this device should draw. */
export function startWorld({ aniso, msaa }) {
  REAL.init({
    dir: 'assets/tex/',
    aniso: REAL.LOW ? 2 : aniso,
    msaa,
    more,
    lampY: '( vRlW.y - jrF.g - 8.0 * jrCov )',
  });
}

/* ---------- the look of each track: time of day, colours, what road and walls are made of ---------- */
const LOOK = {
  // the last hour of a summer's day
  valley: {
    sky: {
      top: '#2b5da4',
      mid: '#8fb0d6',
      low: '#f3d3ab',
      ground: '#6d6a4c',
      cloud: '#fff0dc',
      shade: '#a596a4',
      clouds: 0.46,
      cloudSize: 0.9,
    },
    sun: { color: '#ffc386', power: 3.5, size: 0.011, halo: 0.42 },
    hemi: ['#b9cdf0', '#6b6236', 0.6],
    env: 1.35,
    haze: ['#dcc3a4', 0.00036, 0.5],
    asphalt: '#f2ebe2',
    dust: '#8d7f5f',
    dustAmount: 0.3,
    kerb: ['#b8281f', '#e6e2d8'],
    side: ['ballast', [0.95, 0.86, 0.7], {}, 2.2],
    wall: { kind: 'rail' },
    soft: [
      [0.7, 0.05, 0.04],
      [0.88, 0.87, 0.84],
    ],
    arches: true,
    pier: '#b7a98f',
    portal: '#b9ad97',
    ring: '#d8ccb4',
    trim: '#b3262a',
    lampStep: 0,
  },
  // night after rain
  city: {
    sky: {
      top: '#050915',
      mid: '#10172e',
      low: '#3b2c48',
      ground: '#1c181f',
      cloud: '#4a3d55',
      shade: '#151727',
      clouds: 0.42,
      stars: 0.55,
    },
    glow: { color: '#a5512f', high: 0.16, power: 0.5 },
    sun: { color: '#a9bdff', power: 0.55, size: 0.024, halo: 0.5, moon: true },
    hemi: ['#6b76a0', '#5e4a3e', 1],
    env: 3.2,
    haze: ['#2f2638', 0.00095, 0],
    asphalt: '#cfd0d6',
    dust: '#2b2a2c',
    dustAmount: 0.12,
    wet: 0.9,
    puddles: 0.5,
    kerb: ['#1f4fae', '#d9dbe0'],
    side: ['asphalt', [0.82, 0.82, 0.86], { wet: 0.9, puddles: 0.55 }, 3],
    wall: { kind: 'jersey', color: [0.6, 0.61, 0.64] },
    soft: [
      [0.05, 0.1, 0.45],
      [0.75, 0.76, 0.8],
    ],
    deck: [0.62, 0.62, 0.66],
    pier: '#8f8f94',
    portal: '#7f8086',
    ring: '#a0a1a8',
    tunnelLight: '#ffcf94',
    lampStep: 34,
    lampLight: '#ffb868',
    pole: '#4a4f56',
    trim: '#2c62d8',
  },
  // a clear morning after a night of snow
  snow: {
    sky: {
      top: '#2f69b4',
      mid: '#8db6e2',
      low: '#e2ecf6',
      ground: '#aab6c6',
      cloud: '#ffffff',
      shade: '#a9b8cc',
      clouds: 0.36,
      cloudSize: 1.2,
    },
    sun: { color: '#ffeacb', power: 2.7, size: 0.011, halo: 0.36 },
    hemi: ['#a8c4f0', '#a9b6cc', 0.4],
    env: 0.95,
    haze: ['#d3e0ee', 0.00042, 0.3],
    asphalt: '#d6dae2',
    dust: '#dfe6ee',
    dustAmount: 0.85,
    kerb: ['#1f4f9e', '#e8ebef'],
    side: ['snow', [0.86, 0.9, 0.96], {}, 2.6],
    wall: { kind: 'jersey', color: [0.8, 0.82, 0.86], stripe: [0.75, 0.08, 0.05], snow: true },
    soft: [
      [0.06, 0.15, 0.5],
      [0.9, 0.92, 0.95],
    ],
    pier: '#9ea3ab',
    portal: '#a5a9b0',
    ring: '#c6cad2',
    tunnelLight: '#f2f6ff',
    trim: '#1f4f9e',
    lampStep: 0,
  },
  // a hot, dusty afternoon
  canyon: {
    sky: {
      top: '#245fae',
      mid: '#7faad8',
      low: '#edd8b8',
      ground: '#9c6a48',
      cloud: '#fff8ec',
      shade: '#c0aca0',
      clouds: 0.26,
      cloudSize: 1.1,
    },
    sun: { color: '#ffe3ba', power: 3.3, size: 0.011, halo: 0.4 },
    hemi: ['#b4cdf2', '#a35f3c', 0.6],
    env: 1.15,
    haze: ['#e2c6a2', 0.00034, 0.35],
    asphalt: '#f6e6d8',
    dust: '#b57c50',
    dustAmount: 0.62,
    kerb: ['#b5481c', '#e6ddcc'],
    side: ['dirt', [1.5, 0.86, 0.54], {}, 3],
    wall: { kind: 'jersey', color: [0.9, 0.78, 0.66] },
    soft: [
      [0.72, 0.2, 0.04],
      [0.88, 0.84, 0.76],
    ],
    deck: [0.86, 0.74, 0.62],
    arch: true,
    pier: '#b98d70',
    steel: '#8a4128',
    portal: '#b88a6c',
    ring: '#d2ab8c',
    tunnelLight: '#ffeccc',
    trim: '#c8541c',
    lampStep: 0,
  },
  // the middle of the day by a warm sea
  coast: {
    sky: {
      top: '#1a63bd',
      mid: '#64a9e2',
      low: '#cfe7f3',
      ground: '#5f8f98',
      cloud: '#ffffff',
      shade: '#a7b8c8',
      clouds: 0.44,
      cloudSize: 0.85,
    },
    sun: { color: '#fff0d6', power: 3.1, size: 0.011, halo: 0.34 },
    hemi: ['#aacdf4', '#b7a478', 0.6],
    env: 1.15,
    haze: ['#c3dcea', 0.00033, 0.25],
    asphalt: '#f1ece4',
    dust: '#cdb88c',
    dustAmount: 0.55,
    kerb: ['#c02a24', '#efece4'],
    side: ['sand', [0.82, 0.78, 0.72], {}, 2.4],
    wall: { kind: 'jersey', color: [0.95, 0.94, 0.9], stripe: [0.05, 0.42, 0.48] },
    soft: [
      [0.03, 0.42, 0.46],
      [0.93, 0.92, 0.88],
    ],
    deck: [0.94, 0.92, 0.86],
    pier: '#d5cdbd',
    portal: '#d3c9b4',
    ring: '#ece4d2',
    trim: '#12808c',
    lampStep: 0,
  },
};

/** What each quality level costs (see setQuality). ext: how far the sharp shadows reach. */
const LEVELS = {
  low: { shadow: 0, ext: 0.001, dens: 0.5, snow: 0.4, flags: false },
  lean: { shadow: 512, ext: 30, dens: 0.5, snow: 0.4, flags: false },
  medium: { shadow: 1024, ext: 40, dens: 0.8, snow: 0.7, flags: true },
  high: { shadow: 2048, ext: 52, dens: 1, snow: 1, flags: true },
};

/** Cuts big meshes into squares of ground, so what is out of view costs nothing. They go on sharing one set of points. */
function chunk(root, cell) {
  const list = [];
  root.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && o.geometry.index && o.frustumCulled) list.push(o);
  });
  for (const o of list) {
    const g = o.geometry;
    g.computeBoundingSphere();
    if (g.boundingSphere.radius < cell * 0.8 || g.index.count < 600) continue;
    const p = g.attributes.position.array;
    const ix = g.index.array;
    const parts = new Map();
    for (let k = 0; k < ix.length; k += 3) {
      const [a, b, c] = [ix[k] * 3, ix[k + 1] * 3, ix[k + 2] * 3];
      const i = Math.floor((p[a] + p[b] + p[c]) / 3 / cell);
      const j = Math.floor((p[a + 2] + p[b + 2] + p[c + 2]) / 3 / cell);
      const q = i * 4096 + j;
      let l = parts.get(q);
      if (!l) parts.set(q, (l = []));
      l.push(ix[k], ix[k + 1], ix[k + 2]);
    }
    if (parts.size < 2) continue;
    const box = new THREE.Box3();
    const v = new V3();
    for (const l of parts.values()) {
      const s = new THREE.BufferGeometry();
      s.attributes = g.attributes;
      s.setIndex(
        p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(l, 1) : new THREE.Uint16BufferAttribute(l, 1),
      );
      box.makeEmpty();
      for (const i of l) box.expandByPoint(v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
      s.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(s, o.material);
      m.castShadow = o.castShadow;
      m.receiveShadow = o.receiveShadow;
      m.renderOrder = o.renderOrder;
      m.name = o.name;
      m.userData = o.userData;
      m.matrixAutoUpdate = false;
      m.matrix.copy(o.matrix);
      o.parent.add(m);
    }
    o.parent.remove(o);
  }
}

export function buildWorld(renderer, def, theme, path, q = {}) {
  const key = def.theme;
  const look = LOOK[key];
  const low = !!q.low || REAL.LOW;
  const scene = new THREE.Scene();
  const seed = Math.abs(hashStr(def.id));
  const rnd = mulberry(seed);
  const R = (a, b) => a + rnd() * (b - a);
  const { M, X, Y, Z, SX, SZ, TUN } = path;
  const night = !!theme.night;
  const city = theme.props === 'buildings';
  const sunDir = new V3(...theme.sunDir).normalize();
  const own = [];
  const m4 = new THREE.Matrix4();
  const qt = new THREE.Quaternion();
  const sc = new V3();
  const ps = new V3();

  /* ---------- sky and light ---------- */
  const S = look.sun;
  const dome = REAL.sky({
    ...look.sky,
    glow: look.glow,
    sun: { dir: theme.sunDir, color: S.color, size: S.size, halo: S.halo, power: S.moon ? 1.6 : 1 },
    moon: S.moon,
  });
  scene.add(dome);
  const [hc, density, hs] = look.haze;
  scene.fog = new THREE.FogExp2(0xffffff, density);
  scene.fog.color.copy(REAL.C(hc));
  scene.background = null;
  AIR.sunDir.value.copy(sunDir);
  AIR.hazeSun.value.copy(REAL.C(S.color, hs));
  AIR.tube.value.set(0.055, 0.056, 0.062, city ? 0.5 : 0.32);

  let envRT = null;
  function rebuildEnv(rr = renderer) {
    if (envRT) envRT.dispose();
    const es = new THREE.Scene();
    const s = new THREE.Mesh(dome.geometry, dome.material);
    s.frustumCulled = false;
    es.add(s);
    const panel = (x, y, z, w, h, color, p) => {
      const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      m.color.copy(REAL.C(color, p));
      const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      o.position.set(x, y, z);
      o.lookAt(0, y * 0.4, 0);
      es.add(o);
    };
    if (city) {
      // towers all round with their windows and signs
      const r = REAL.rng(5);
      for (let i = 0; i < 54; i++) {
        const a = (i / 54) * Math.PI * 2;
        const h = 4 + r() * 22;
        panel(
          Math.cos(a) * 34,
          h / 2 - 1,
          Math.sin(a) * 34,
          3.2,
          h,
          r() < 0.7 ? '#4a3626' : '#29364a',
          0.6 + r() * 0.8,
        );
        if (r() < 0.5)
          panel(
            Math.cos(a) * 30,
            1 + r() * 6,
            Math.sin(a) * 30,
            1.6,
            0.7,
            ['#ff3f7f', '#39d0ff', '#ffb52e', '#c86bff'][i % 4],
            5,
          );
      }
    }
    dome.material.uniforms.gain.value = look.env;
    const pm = new THREE.PMREMGenerator(rr);
    envRT = pm.fromScene(es, 0.012, 0.1, 100);
    pm.dispose();
    dome.material.uniforms.gain.value = 1;
    es.traverse((o) => {
      if (o.isMesh && o !== s) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    scene.environment = envRT.texture;
  }
  rebuildEnv();
  const hemi = new THREE.HemisphereLight(REAL.C(look.hemi[0]), REAL.C(look.hemi[1]), look.hemi[2]);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(REAL.C(S.color), S.power);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera, { near: 1, far: 420 });
  sun.position.copy(sunDir).multiplyScalar(200);
  scene.add(sun, sun.target);
  // the shadow camera's axes (for moving it in whole texels, so shadow edges don't crawl)
  const lsX = new V3().crossVectors(UP, sunDir).normalize();
  const lsY = new V3().crossVectors(sunDir, lsX).normalize();

  /* ---------- the country ---------- */
  const sky = look.sky;
  const lit = REAL.C(S.color, S.power);
  const amb = REAL.C(sky.mid, 0.55 * look.env)
    .add(REAL.C(sky.top, 0.25 * look.env))
    .add(REAL.C(look.hemi[0], look.hemi[2]));
  const land = makeLand({
    renderer,
    path,
    theme: key,
    low,
    seed: seed % 97,
    sunDir,
    lit,
    amb,
    glow: new THREE.Color(1.5, 1.5, 1.5),
  });
  scene.add(land.group);
  const waters = {
    valley: { deepC: '#1d3a34', shallowC: '#5f6a48', foam: 0.35, waves: 0.32, clear: 2 },
    snow: { deepC: '#2c5263', shallowC: '#6f9aa6', ice: true, clear: 2.4 },
    canyon: { deepC: '#2b5145', shallowC: '#7f8a5e', foam: 0.8, waves: 0.5, clear: 1.6 },
    coast: { deepC: '#04566e', shallowC: '#5fd0c2', foam: 0.8, waves: 0.4, clear: 3.6, size: 8400 },
  }[key];
  if (waters) scene.add(makeWater(land, { theme: key, ...waters }));

  /* ---------- where things may go (keeps everything off the road) ---------- */
  const CELL = 50;
  const grid = new Map();
  const circles = [];
  const gkey = (a, b) => a * 73856093 + b;
  for (let i = 0; i < M; i += 3) {
    const k = gkey(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(X[i], Z[i], TUN[i] ? 24 : WALL_O + 2);
  }
  const clearOf = (x, z, extra) => {
    for (const c of circles) if (Math.hypot(x - c[0], z - c[1]) < c[2] + Math.max(0, extra)) return false;
    const gx = Math.floor(x / CELL);
    const gz = Math.floor(z / CELL);
    for (let a = gx - 2; a <= gx + 2; a++)
      for (let b = gz - 2; b <= gz + 2; b++) {
        const l = grid.get(gkey(a, b));
        if (!l) continue;
        for (let k = 0; k < l.length; k += 3)
          if (Math.hypot(x - l[k], z - l[k + 1]) < l[k + 2] + extra) return false;
      }
    return true;
  };
  /** n spots beside the road, min to max metres out from the wall. fn(x, z, turn, number) */
  const scatter = (n, min, max, extra, fn) => {
    let placed = 0;
    for (let t = 0; t < n * 8 && placed < n; t++) {
      const i = Math.floor(rnd() * M);
      const side = rnd() < 0.5 ? -1 : 1;
      const d = WALL_O + min + (max - min) * rnd() ** 1.6;
      const x = X[i] + SX[i] * side * d;
      const z = Z[i] + SZ[i] * side * d;
      if (clearOf(x, z, extra)) fn(x, z, rnd() * Math.PI * 2, placed++);
    }
    return placed;
  };
  const group = new THREE.Group();
  scene.add(group);
  const props = [];
  /** Many of one thing, in patches of ground. list: { x, y, z, r (turn), s | sy, c (colour) } */
  const placeInst = (geo, mat, list, o = {}) => {
    if (!list.length) return;
    const cell = o.cell || 400;
    geo.computeBoundingSphere();
    const gr = geo.boundingSphere.radius + geo.boundingSphere.center.length();
    const buckets = new Map();
    for (const it of list) {
      const k = gkey(Math.floor(it.x / cell), Math.floor(it.z / cell));
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(it);
    }
    for (const l of buckets.values()) {
      const c = new V3();
      for (const it of l) c.add(ps.set(it.x, it.y || 0, it.z));
      c.divideScalar(l.length);
      let rad = 0;
      for (const it of l)
        rad = Math.max(
          rad,
          Math.hypot(it.x - c.x, (it.y || 0) - c.y, it.z - c.z) + gr * Math.max(it.s, it.sy || it.s),
        );
      const im = new THREE.InstancedMesh(shareGeo(geo, rad), mat, l.length);
      im.position.copy(c);
      l.forEach((it, k) => {
        qt.setFromAxisAngle(UP, it.r || 0);
        ps.set(it.x, it.y || 0, it.z).sub(c);
        im.setMatrixAt(k, m4.compose(ps, qt, sc.set(it.s, it.sy || it.s, it.s)));
        if (it.c) im.setColorAt(k, it.c);
      });
      im.castShadow = o.shadow !== false;
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      group.add(im);
      props.push({ im, n: l.length, keep: !!o.keep });
    }
  };

  const ctx = {
    renderer,
    scene,
    path,
    land,
    look,
    theme,
    low,
    night,
    city,
    rnd,
    R,
    group,
    own,
    seed,
    sun,
    hemi,
    circles,
    clearOf,
    scatter,
    placeInst,
    lamps: [],
    flagList: [],
    standing: [],
    groves: [],
    plants: [],
    blinkers: [],
    smoke: [],
    wind: { valley: 0.6, city: 2.2, snow: -0.5, canyon: 1.1, coast: 2.7 }[key],
  };
  const course = buildCourse(ctx);
  buildCountry(ctx);
  if (ctx.pave) {
    // pavements either side, from the wall to the houses, with a kerbstone
    const rb = new Ribbons(path, 14);
    const flat = (i) => !TUN[i] && Y[i] < 0.3;
    for (const f of [-1, 1]) {
      const p = [
        [WALL_O + 0.78, 0.09],
        [WALL_O + 10.4, 0.09],
      ].map(([a, h]) => [a * f, h]);
      rb.add(ctx.pave, f > 0 ? p : p.reverse(), {
        ul: 2.4,
        vl: 2.4,
        cast: false,
        keep: flat,
        color: () => 0.72,
      });
    }
    rb.build(group);
  }
  if (night) for (const l of ctx.lamps) l.power *= 2.8;
  REAL.lamps(ctx.lamps, { x: land.box.x, z: land.box.z, size: land.box.half * 2, side: low ? 512 : 1024 });
  chunk(group, low ? 340 : 240);

  /* ---------- small life ---------- */
  const blink = ctx.blinkers.length ? lights(ctx.blinkers) : null;
  if (blink) scene.add(blink);
  const smoke = ctx.smoke.length ? chimneys(ctx.smoke) : null;
  if (smoke) scene.add(smoke.mesh);
  const flakes =
    {
      snow: () => drift({ n: low ? 900 : 2600, box: 70, fall: 1.7, color: '#ffffff', a: 0.85 }),
      canyon: () => drift({ n: low ? 200 : 600, box: 60, fall: 0.15, color: '#ffe2b8', a: 0.3 }),
    }[key]?.() || null;
  if (flakes) scene.add(flakes.mesh);
  const birds = { valley: [16, '#1d1a18'], canyon: [7, '#1c1512'], coast: [26, '#e9ebea'] }[key];
  const flock = birds ? flying(birds[0], birds[1], land) : null;
  if (flock) scene.add(flock.mesh);

  /* ---------- the sun's own picture of it all ---------- */
  const shade = () => {
    if (night) return dropSun(); // (the moon's shadows out there would not be seen)
    scene.updateMatrixWorld();
    for (const g of ctx.groves)
      for (const m of g.children)
        if (m.material.isShaderMaterial) m.material.uniforms.uFrom.value.set(1e6, 1, 1e6);
    sunMap(renderer, scene, sunDir, {
      x: land.box.x,
      z: land.box.z,
      half: land.box.half,
      size: low ? [2048, 1024] : [4096, 2048],
    });
  };
  shade();

  /* ---------- quality ---------- */
  let level = LEVELS[q.level] ? q.level : low ? 'low' : 'high';
  let lv = LEVELS[level];
  /** 'low' | 'lean' | 'medium' | 'high': shadows and how many of the small things there are. */
  function setQuality(name) {
    if (!LEVELS[name]) name = name === 'auto' ? 'high' : 'medium';
    level = name;
    lv = LEVELS[name];
    sun.castShadow = lv.shadow > 0;
    if (lv.shadow) {
      if (sun.shadow.mapSize.x !== lv.shadow) {
        sun.shadow.mapSize.set(lv.shadow, lv.shadow);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
      }
      Object.assign(sun.shadow.camera, { left: -lv.ext, right: lv.ext, top: lv.ext, bottom: -lv.ext });
      sun.shadow.camera.updateProjectionMatrix();
    }
    AIR.sunK.value.w = lv.ext;
    for (const p of props) if (!p.keep) p.im.count = Math.max(1, Math.round(p.n * lv.dens));
    if (flakes) flakes.amount(lv.snow);
  }
  setQuality(level);

  /* ---------- per frame ---------- */
  let t = 0;
  let cam = null;
  const camFwd = new V3(0, 0, 1);
  const ctr = new V3();
  const { coinList, coinMesh } = course;
  const lods = [];
  scene.traverse((o) => o.userData.lod && lods.push(o.userData.lod));
  let turn = 0;
  const update = (dt, camera) => {
    t += dt;
    if (lods.length) lods[turn++ % lods.length](camera.position);
    if (lods.length > 8) lods[turn++ % lods.length](camera.position);
    cam = camera;
    REAL.tick(dt);
    camera.updateMatrixWorld();
    for (const g of ctx.groves) g.userData.update(camera);
    course.padTime.value = t;
    course.flagTime.value = lv.flags ? t : 0;
    let live = 0;
    for (let k = 0; k < coinList.length; k++) {
      const c = coinList[k];
      if (!c.on || c.pos.distanceToSquared(camera.position) > 360000) continue;
      m4.compose(c.pos, qt.setFromAxisAngle(UP, c.yaw + t * 3 + k * 0.5), sc.setScalar(1));
      coinMesh.setMatrixAt(live++, m4);
    }
    coinMesh.count = live;
    coinMesh.instanceMatrix.needsUpdate = true;
    if (blink) blink.material.uniforms.k.value = 0.5 + 0.5 * Math.sin(t * 3.4);
    if (flakes) flakes.update(dt, camera);
    if (flock) flock.update(t);
    const want = 1 + world.inside * (night ? 0.5 : look.dustAmount > 0.8 ? 0.45 : 0.95);
    eyes += (want - eyes) * (1 - Math.exp(-dt * (want > eyes ? 2.2 : 3.4)));
  };
  // the sun (and its shadow box) follows the jet: centred a little ahead of it, moved in whole texels
  const follow = (p) => {
    ctr.copy(p);
    if (cam) {
      cam.getWorldDirection(camFwd);
      camFwd.y = 0;
      if (camFwd.lengthSq() > 1e-6) ctr.addScaledVector(camFwd.normalize(), lv.ext * 0.45);
    }
    if (lv.shadow) {
      const texel = (2 * lv.ext) / lv.shadow;
      const a = Math.round(ctr.dot(lsX) / texel) * texel;
      const b = Math.round(ctr.dot(lsY) / texel) * texel;
      const c = ctr.dot(sunDir);
      ctr.set(0, 0, 0).addScaledVector(lsX, a).addScaledVector(lsY, b).addScaledVector(sunDir, c);
    }
    AIR.sunAt.value.copy(ctr);
    sun.target.position.copy(ctr);
    sun.position.copy(ctr).addScaledVector(sunDir, 190);
  };
  follow(new V3(X[0], Y[0], Z[0]));
  const [red, green, off] = [
    new THREE.Color(1.5, 0, 0),
    new THREE.Color(0, 1.2, 0.12),
    new THREE.Color(0.05, 0.006, 0.005),
  ];
  const setStartLights = (n, go) => {
    const l = course.startLights;
    for (let k = 0; k < 5; k++) l.setColorAt(k, go ? green : k < n ? red : off);
    l.instanceColor.needsUpdate = true;
  };
  setStartLights(0, false);
  let eyes = 1;
  const world = {
    scene,
    sun,
    hemi,
    /** 0 outside, 1 deep in a tunnel (race.js says so). */
    inside: 0,
    /** How wide your eyes are open: more in a tunnel, so the way out is dazzling for a moment. */
    get eyes() {
      return eyes;
    },
    /** How bright a puff of smoke is here (it is not lit by the lamps and the sun itself). */
    get smokeLight() {
      return (night ? 0.1 : S.power * 0.2 + look.hemi[2] * 0.3) * (1 - world.inside * (night ? 0.2 : 0.75));
    },
    dust: look.dust,
    shafts: { dir: sunDir, color: REAL.C(S.color), power: night ? 0 : 0.5 },
    grade: look.grade,
    exposure: look.exposure || 1,
    base: { sun: S.power, hemi: look.hemi[2] },
    update,
    follow,
    setStartLights,
    setQuality,
    get quality() {
      return level;
    },
    /** After the graphics card forgot everything: draw again what was drawn on it. */
    rebuildEnv(rr) {
      rebuildEnv(rr);
      land.paint();
      for (const g of ctx.groves) {
        scene.remove(g);
        g.userData.dispose();
      }
      ctx.groves.length = 0;
      for (const p of ctx.plants) p();
      shade();
    },
    parts: { land, ctx, course },
    coins: {
      list: coinList,
      hide: (k) => (coinList[k].on = false),
      showAll: () => coinList.forEach((c) => (c.on = true)),
    },
    dispose: () => {
      for (const g of ctx.groves) g.userData.dispose();
      disposeTree(scene);
      for (const o of own) o.dispose();
      land.dispose();
      dropSun();
      if (envRT) envRT.dispose();
      if (sun.shadow.map) sun.shadow.map.dispose(); // (three does not free the shadow map's render target)
      sun.shadow.map = null;
    },
  };
  return world;
}

/** Red lamps on masts and roofs: they breathe on and off, and are seen from miles away. */
function lights(list) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { k: { value: 1 }, h: REAL.U.high || { value: 900 } },
    vertexShader: `uniform float k; varying float a;
void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p;
  float o = 0.5 + 0.5 * sin( position.x * 0.7 + position.z ); a = smoothstep( 0.35, 0.8, fract( k * 0.5 + o * 0.5 ) * 1.2 );
  gl_PointSize = clamp( 1500.0 / - p.z, 5.0, 26.0 ); }`,
    fragmentShader: `varying float a;
void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; float g = exp( - d * d * 26.0 ) * 6.0 + exp( - d * 4.5 ) * 0.5; if ( d > 1.0 ) discard;
  gl_FragColor = vec4( vec3( 1.0, 0.08, 0.04 ) * g * a, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.userData.live = true;
  return p;
}
/** Smoke curling out of chimneys: soft puffs that rise, widen and thin out; all worked out by the shader. */
function chimneys(list) {
  const n = 12;
  const pos = [];
  const k = [];
  list.forEach((p, i) => {
    for (let q = 0; q < n; q++) {
      pos.push(...p);
      k.push(q / n, REAL.hash(i, q));
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('k', new THREE.Float32BufferAttribute(k, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: REAL.U.time },
    vertexShader: `attribute vec2 k; uniform float t; varying float a, r;
void main() { float u = fract( k.x + t * 0.045 ); vec3 p = position + vec3( u * 5.0 + sin( u * 7.0 + k.y * 6.0 ) * 0.7 * u, pow( u, 0.8 ) * 13.0, u * 2.5 + cos( u * 6.0 + k.y * 9.0 ) * 0.7 * u );
  vec4 v = modelViewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * v; gl_PointSize = min( 260.0, ( 0.7 + u * 4.4 ) * 900.0 * projectionMatrix[1][1] / gl_Position.w * 0.5 );
  a = smoothstep( 0.0, 0.08, u ) * pow( 1.0 - u, 1.6 ) * 0.34; r = k.y * 6.3 + u * 2.0; }`,
    fragmentShader: `varying float a, r;
float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5 ); }
float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
void main() { vec2 p = gl_PointCoord - 0.5; float d = length( p ) * 2.0; if ( d > 1.0 ) discard; p = mat2( cos( r ), sin( r ), - sin( r ), cos( r ) ) * p;
  float c = n( p * 5.0 + r ) * 0.6 + n( p * 11.0 ) * 0.4; float e = smoothstep( 1.0, 0.2, d + ( c - 0.5 ) * 0.9 );
  gl_FragColor = vec4( vec3( 0.78, 0.8, 0.84 ) * ( 0.85 + c * 0.3 ), e * a );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.userData.live = true;
  p.renderOrder = 3;
  return { mesh: p };
}
/** Snow or dust in the air, always round the camera; at speed each flake is drawn out into a streak. */
function drift({ n, box, fall, color, a }) {
  const pos = [];
  const k = [];
  const r = REAL.rng(9);
  for (let i = 0; i < n; i++) {
    const p = [r() * box, r() * box, r() * box];
    const s = r();
    // two triangles that face you, one end where the flake is, the other where it was a moment ago
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(...p);
      k.push(u, v, s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('k', new THREE.Float32BufferAttribute(k, 3));
  const vel = { value: new V3() };
  const way = { value: new V3() };
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { c: { value: REAL.C(color) }, vel, way, al: { value: a }, jrField: AIR.field, jrBox: AIR.box },
    vertexShader: `attribute vec3 k; uniform vec3 vel, way; uniform sampler2D jrField; uniform vec3 jrBox; varying vec2 u; varying float al2;
void main() { const float B = ${box.toFixed(1)};
  vec3 p = position + way * ( 0.7 + 0.6 * k.z ) + vec3( sin( way.y * 0.6 + k.z * 40.0 ), 0.0, cos( way.y * 0.5 + k.z * 70.0 ) ) * 0.8;
  p = mod( p - cameraPosition, B ) - B * 0.5 + cameraPosition;
  vec4 f = texture2D( jrField, ( p.xz - jrBox.xy ) * jrBox.z + 0.5 ); // (none under the roof of a tunnel)
  float d = distance( p, cameraPosition );
  al2 = smoothstep( B * 0.5, B * 0.32, d ) * smoothstep( 0.8, 3.5, d ) * ( 1.0 - smoothstep( - 4.0, 2.0, f.b ) * step( f.r, 19.0 ) );
  vec4 p0 = viewMatrix * vec4( p, 1.0 ), p1 = viewMatrix * vec4( p - vel * 0.016, 1.0 );
  p1.z = min( p1.z, - 0.4 );
  vec2 s = p1.xy / - p1.z - p0.xy / - p0.z; float l = length( s ); vec2 w = l > 1e-4 ? s / l : vec2( 0.0, 1.0 ); float px = 0.02 + 0.02 * k.z;
  px = max( px, - p0.z * 0.0011 );
  vec4 q = mix( p0, p1, k.y ); q.xy += ( vec2( - w.y, w.x ) * k.x + w * ( k.y * 2.0 - 1.0 ) ) * px;
  al2 *= clamp( 0.22 + px / max( px, l * - p0.z ), 0.0, 1.0 );
  u = vec2( k.x, k.y * 2.0 - 1.0 ); gl_Position = projectionMatrix * q; if ( al2 <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
    fragmentShader: `uniform vec3 c; uniform float al; varying vec2 u; varying float al2;
void main() { gl_FragColor = vec4( c, al * al2 * smoothstep( 1.0, 0.25, abs( u.x ) ) * smoothstep( 1.0, 0.6, abs( u.y ) ) );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.userData.live = true;
  mesh.renderOrder = 4;
  const last = new V3();
  let had = false;
  return {
    mesh,
    amount: (f) => g.setDrawRange(0, Math.round(n * f) * 6),
    update(dt, camera) {
      way.value.y -= dt * fall;
      way.value.x += dt * 0.8;
      if (had && dt > 1e-4) {
        // how the air rushes past; a cut to another camera is no speed
        ps0.subVectors(last, camera.position).divideScalar(dt);
        if (ps0.length() < 260) vel.value.lerp(ps0, Math.min(1, dt * 12));
        else vel.value.setScalar(0);
      }
      last.copy(camera.position);
      had = true;
    },
  };
}
const ps0 = new V3();
/** Birds wheeling over the land: a body and two wings that beat, moved by the shader. */
function flying(n, color, land) {
  const b = [];
  const tri = (a, c, d, w) => {
    for (const p of [a, c, d]) b.push(...p, w);
  };
  for (const f of [-1, 1]) {
    tri([0, 0, 0.16], [f * 0.42, 0.02, 0.1], [0, 0, -0.14], f);
    tri([f * 0.42, 0.02, 0.1], [f * 0.42, 0.02, -0.1], [0, 0, -0.14], f);
    tri([f * 0.42, 0.02, 0.1], [f * 1, 0, -0.12], [f * 0.42, 0.02, -0.1], f);
  }
  tri([0, 0.03, 0.36], [0.06, 0, 0], [-0.06, 0, 0], 0);
  tri([0.06, 0, 0], [0.12, 0, -0.42], [-0.12, 0, -0.42], 0);
  tri([0.06, 0, 0], [-0.12, 0, -0.42], [-0.06, 0, 0], 0);
  const a = new Float32Array(b);
  const ib = new THREE.InterleavedBuffer(a, 4);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g.setAttribute('w', new THREE.InterleavedBufferAttribute(ib, 1, 3));
  const at = new Float32Array(n * 4);
  const r = REAL.rng(77);
  for (let i = 0; i < n; i++) at.set([r(), r(), r(), Math.floor(i / 9)], i * 4);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4));
  g.instanceCount = n;
  const u = {
    t: { value: 0 },
    c: { value: REAL.C(color) },
    box: { value: new V3(land.box.x, land.box.z, land.box.half) },
  };
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: u,
    vertexShader: `attribute float w; attribute vec4 at; uniform float t; uniform vec3 box; varying float l;
void main() {
  float s = at.w * 2.4; vec2 c = box.xy + vec2( sin( s * 3.1 + 1.0 ), cos( s * 2.3 + 0.4 ) ) * box.z * 0.42;
  float R = 60.0 + 40.0 * fract( s * 0.37 ) + at.x * 14.0; float a = t * ( 0.13 + 0.03 * at.y ) + at.z * 1.5 + s;
  vec3 p = vec3( c.x + cos( a ) * R, 46.0 + 12.0 * fract( s * 0.71 ) + at.y * 9.0 + sin( t * 0.4 + at.x * 6.0 ) * 2.0, c.y + sin( a ) * R );
  float beat = sin( t * 9.0 + at.x * 30.0 ) * smoothstep( -0.2, 0.5, sin( t * 0.7 + at.y * 20.0 ) );
  vec3 q = position * 1.7; float o = abs( w ) * abs( q.x ); q.y += o * ( 0.12 + beat * 0.55 ); q.y += q.x * 0.3;
  vec3 f = vec3( - sin( a ), 0.0, cos( a ) ), e = vec3( f.z, 0.0, - f.x );
  l = 0.75 + 0.25 * beat * sign( q.x + 0.001 );
  gl_Position = projectionMatrix * viewMatrix * vec4( p + e * q.x + vec3( 0.0, q.y, 0.0 ) + f * q.z, 1.0 ); }`,
    fragmentShader: `uniform vec3 c; varying float l;
void main() { gl_FragColor = vec4( c * l * ( gl_FrontFacing ? 1.0 : 0.7 ), 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.userData.live = true;
  return { mesh, update: (t) => (u.t.value = t) };
}

/** Frees a picture made for reflections, its render target included. */
export function freeEnv(tex) {
  if (!tex) return;
  if (tex.userData && tex.userData.rt) tex.userData.rt.dispose();
  else tex.dispose();
}
