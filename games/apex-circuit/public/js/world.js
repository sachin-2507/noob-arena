// The circuit as a place: ground, road, buildings, people, woods, and the light of the day you race in.
import { AIR, more, haze, sunMap, dropSun } from './air.js';
import { makeGround, landMesh, layRoad, barriers } from './land.js';
import { furnish } from './place.js';
import { clamp, smooth, fbm, mulberry } from './track.js';
/* global REAL */
const V3 = THREE.Vector3;

/** Once, before anything is drawn. */
export function startWorld({ aniso, msaa }) {
  REAL.init({ dir: 'assets/tex/', aniso: REAL.LOW ? 2 : aniso, msaa, more });
}

export const LOOKS = {
  // the last hours of a clear summer's day
  golden: {
    label: 'Golden hour',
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
    sun: { dir: [-0.62, 0.36, -0.5], color: '#ffc386', power: 3.5, size: 0.011, halo: 0.42 },
    hemi: ['#b9cdf0', '#6b6236', 0.6],
    env: 1.3,
    haze: ['#dcc3a4', 0.00036, 0.5],
    grade: { cool: [0.97, 0.99, 1.05], warm: [1.04, 1, 0.95], sat: 1.05, glow: 0.3 },
    wet: 0,
    lamps: 0.55,
  },
  midday: {
    label: 'Midday',
    sky: {
      top: '#1f5cb0',
      mid: '#78aade',
      low: '#d9e6ee',
      ground: '#6f705a',
      cloud: '#ffffff',
      shade: '#a3b0c0',
      clouds: 0.42,
      cloudSize: 0.85,
    },
    sun: { dir: [-0.42, 0.78, -0.36], color: '#fff1d8', power: 3.3, size: 0.011, halo: 0.32 },
    hemi: ['#b3cff4', '#74704a', 0.6],
    env: 1.12,
    haze: ['#c3d4e2', 0.0003, 0.25],
    grade: { cool: [0.98, 1, 1.03], warm: [1.02, 1, 0.98], sat: 1.05, glow: 0.26 },
    wet: 0,
    lamps: 0.45,
  },
  overcast: {
    label: 'Overcast',
    sky: {
      top: '#8693a2',
      mid: '#a8b2bc',
      low: '#cbd0d2',
      ground: '#6c6f66',
      cloud: '#dfe3e6',
      shade: '#8b95a0',
      clouds: 0.95,
      cloudSize: 0.7,
    },
    sun: { dir: [-0.5, 0.7, -0.4], color: '#e9eef4', power: 0.75, size: 0.0001, halo: 0.12 },
    hemi: ['#c9d4e0', '#6a6a55', 1.05],
    env: 1.5,
    haze: ['#bcc4ca', 0.0008, 0.05],
    grade: { cool: [0.98, 1, 1.03], warm: [1, 1, 1], sat: 0.98, glow: 0.24 },
    wet: 0,
    lamps: 0.8,
  },
  rain: {
    label: 'Rain',
    sky: {
      top: '#5c6672',
      mid: '#7a8591',
      low: '#99a2a8',
      ground: '#565a56',
      cloud: '#a3acb4',
      shade: '#626c77',
      clouds: 1,
      cloudSize: 0.6,
    },
    sun: { dir: [-0.5, 0.7, -0.4], color: '#d9e4ee', power: 0.4, size: 0.0001, halo: 0.06 },
    hemi: ['#aebccb', '#575a4d', 1.0],
    env: 1.55,
    haze: ['#929ca4', 0.0021, 0.02],
    grade: { cool: [0.96, 1, 1.05], warm: [0.99, 1, 1.01], sat: 0.92, glow: 0.4 },
    wet: 1,
    lamps: 1,
  },
};

/** What each quality level costs. ext: how far the sharp shadows reach. */
const LEVELS = {
  low: { shadow: 0, ext: 0.001 },
  medium: { shadow: 1024, ext: 34 },
  high: { shadow: 2048, ext: 42 },
};

export async function buildWorld(renderer, T, { low = REAL.LOW, look = 'golden', step = () => {} } = {}) {
  const scene = new THREE.Scene();
  const G = makeGround(T);
  await step(0.1);
  const land = landMesh(G, { low });
  scene.add(land);
  await step(0.2);
  const { sect, wet } = layRoad(G, { low });
  await step(0.3);
  const kind = barriers(G, sect, { low });
  await step(0.4);
  const place = furnish(G, sect, kind, { low, scene });
  await step(0.6);
  for (const g of sect) {
    const b = g.userData.b;
    if (b) g.add(b.build());
    delete g.userData.b;
    scene.add(g);
  }
  // each stretch hides as a whole when out of view
  scene.updateMatrixWorld(true);
  for (const g of sect) {
    const box = new THREE.Box3();
    g.traverse((o) => {
      if (o.isInstancedMesh) {
        if (o.userData.sphere) box.union(o.userData.sphere.getBoundingBox(new THREE.Box3()));
      } else if (o.isMesh) box.expandByObject(o);
    });
    g.userData.ball = box.getBoundingSphere(new THREE.Sphere());
  }
  await step(0.7);

  /* ---------- light ---------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.6);
  scene.add(hemi);
  const sun = REAL.sunLight({ dir: [0.4, 0.7, 0.4], power: 3, span: 42, map: 2048 });
  scene.add(sun, sun.target);
  scene.fog = new THREE.FogExp2(0xffffff, 0.0004);
  let dome = null;
  let groves = [];
  let L = null;
  let now = '';
  let rain = null;
  const windPast = { value: new V3() };
  let quality = low ? 'low' : 'high';
  const day = new V3();
  const drop = () => {
    if (dome) {
      scene.remove(dome);
      dome.material.dispose();
    }
    if (scene.environment) scene.environment.dispose();
    for (const g of groves) {
      scene.remove(g);
      if (g.userData.dispose) g.userData.dispose();
    }
    groves = [];
  };
  /** Another time of day, or another weather. */
  function setLook(name) {
    if (!LOOKS[name]) name = 'golden';
    if (name === now) return;
    now = name;
    L = LOOKS[name];
    drop();
    dome = REAL.sky({ ...L.sky, sun: L.sun });
    scene.add(dome);
    scene.environment = REAL.env(renderer, dome, { gain: L.env });
    day.set(...L.sun.dir).normalize();
    const S = L.sun;
    sun.color.copy(REAL.C(S.color));
    sun.intensity = S.power;
    aim();
    hemi.color.copy(REAL.C(L.hemi[0]));
    hemi.groundColor.copy(REAL.C(L.hemi[1]));
    hemi.intensity = L.hemi[2];
    const [hc, density, hs] = L.haze;
    scene.fog.color.copy(REAL.C(hc));
    scene.fog.density = density;
    AIR.sunDir.value.copy(day);
    AIR.hazeSun.value.copy(REAL.C(S.color, hs));
    for (const m of wet) {
      const v = m.userData.look.value;
      v.z = L.wet ? 0.95 : 0;
      v.w = L.wet ? 0.62 : 0;
    }
    plant();
    shade();
    if (L.wet && !rain) {
      rain = REAL.weather('rain', { n: low ? 700 : 2600, box: 30, color: '#c3ccd4', power: 1.1 });
      // drops are drawn out along the way they fall past a camera that moves; parts of the circuit lie below zero
      const m = rain.material;
      m.uniforms.wind = windPast;
      m.vertexShader = m.vertexShader
        .replace('uniform float t, h;', 'uniform float t, h; uniform vec3 wind;')
        .replace(
          'p -= vec3( 1.1, - 15.0, 0.6 ) * 0.03 * k.y;',
          'p -= ( vec3( 1.1, - 15.0, 0.6 ) - wind ) * 0.02 * k.y;',
        )
        .replace('a *= step( 0.02, p.y );', '');
      scene.add(rain);
    }
    if (rain) rain.visible = !!L.wet;
    place.light(L);
  }
  // the sun's light, its box turned to where the sun stands
  let right = new V3();
  let up = new V3();
  function aim() {
    right = new V3(0, 1, 0).cross(day).normalize();
    up = new V3().crossVectors(day, right);
  }
  const p = new V3();
  sun.follow = (x, y, z) => {
    const px = (LEVELS[quality].ext * 2) / Math.max(1, sun.shadow.mapSize.x);
    p.set(x, y, z);
    const a = Math.round(p.dot(right) / px) * px - p.dot(right);
    const e = Math.round(p.dot(up) / px) * px - p.dot(up);
    p.addScaledVector(right, a).addScaledVector(up, e);
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(day, 95);
    sun.target.updateMatrixWorld();
    AIR.sunAt.value.copy(p);
  };

  /* ---------- woods ---------- */
  const trees = woods(G, place.taken, low);
  function plant() {
    const g = REAL.grove(renderer, trees, {
      near: low ? 24 : 62,
      variants: low ? 2 : 3,
      sun,
      sky: hemi,
      environment: scene.environment,
      tile: low ? 128 : 256,
      sides: low ? 4 : 8,
      opts: { oak: { full: 0.85 }, birch: { full: 0.6 } },
    });
    for (const m of g.children)
      if (m.material.isShaderMaterial) {
        haze(m.material, 'aAt - cameraPosition');
        m.userData.sunPicture = true;
      }
    scene.add(g);
    groves.push(g);
  }
  const grass = low ? [] : verges(G, scene);

  /** The big picture of what the sun sees. */
  function shade() {
    scene.updateMatrixWorld();
    for (const g of groves)
      for (const m of g.children)
        if (m.material.isShaderMaterial) m.material.uniforms.uFrom.value.set(1e6, 1, 1e6);
    for (const g of sect) g.visible = true;
    place.hide(true);
    sunMap(renderer, scene, day, {
      x: (G.box[0] + G.box[1]) / 2,
      z: (G.box[2] + G.box[3]) / 2,
      half: 640,
      top: 110,
      low: -20,
      size: low ? [2048, 1024] : [4096, 4096],
    });
    place.hide(false);
  }

  function setQuality(name) {
    quality = LEVELS[name] ? name : 'high';
    const lv = LEVELS[quality];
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
  }

  /* ---------- shadows of what stands still ---------- */
  if (!low) for (const g of sect) REAL.knit(renderer, g);

  setQuality(quality);
  setLook(look);
  await step(0.95);

  const frustum = new THREE.Frustum();
  const pm = new THREE.Matrix4();
  return {
    scene,
    G,
    sun,
    place,
    setLook,
    setQuality,
    get look() {
      return L;
    },
    get lookName() {
      return now;
    },
    get dome() {
      return dome;
    },
    height: G.stand,
    /** How fast the camera goes, for the rain. */
    set wind(v) {
      windPast.value.copy(v);
    },
    /** The sun as post.js wants it, for shafts of light. */
    get shafts() {
      return { dir: day, color: REAL.C(L.sun.color), power: L.sun.power > 1 ? (day.y < 0.5 ? 0.5 : 0.2) : 0 };
    },
    /** Which stretches a camera sees (the mirror has a look of its own). */
    sight(camera) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      for (const g of sect) g.visible = frustum.intersectsSphere(g.userData.ball);
      for (const q of grass) q.visible = false;
    },
    /** Every frame, after the camera has moved. focus: where the action is (x, y, z). */
    update(camera, focus, t) {
      camera.updateMatrixWorld();
      sun.follow(focus.x, focus.y, focus.z);
      frustum.setFromProjectionMatrix(
        pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      const c = camera.position;
      for (const g of sect) {
        const b = g.userData.ball;
        // (kept while its shadows may fall into view)
        const far = b.center.distanceTo(c) - b.radius;
        g.visible = frustum.intersectsSphere(b) || far < 30;
        const k = g.userData.stacks;
        if (k) k[0].geometry = far < 12 ? k[1] : k[2];
      }
      for (const g of groves) g.userData.update(camera);
      for (const q of grass)
        q.visible =
          q.userData.at.distanceTo(c) < q.userData.r + 70 && frustum.intersectsSphere(q.userData.ball);
      place.update(camera, t);
    },
    dispose() {
      drop();
      dropSun();
    },
  };
}

/* ================================ woods ================================ */
function woods(G, taken, low) {
  const { T } = G;
  const rnd = mulberry(77);
  const out = [];
  const [x0, x1, z0, z1] = G.box;
  const step = low ? 17 : 11.5;
  const reach = low ? 190 : 330;
  for (let z = z0 - reach; z < z1 + reach; z += step)
    for (let x = x0 - reach; x < x1 + reach; x += step) {
      const px = x + (rnd() - 0.5) * step;
      const pz = z + (rnd() - 0.5) * step;
      const k = rnd();
      const kind = rnd();
      const size = rnd();
      const q = G.near(px, pz);
      const d = q ? q.d : 200;
      if (q) {
        const s = q.lat >= 0 ? 0 : 1;
        if (Math.abs(q.lat) < Math.max(T.wall[s][q.i] + 11, 26)) continue;
      }
      if (taken(px, pz, 4)) continue;
      const w = fbm(px / 135 + 11, pz / 135 + 4, 4);
      // thick woods here and there, single trees between them, most of them away from the road
      let want = smooth(0.5, 0.6, w) * 0.95 + 0.035;
      want *= 0.45 + 0.55 * smooth(28, 70, d);
      if (d >= 80) want = Math.max(want, smooth(0.44, 0.54, w) * 0.9);
      if (k > want) continue;
      const pine = fbm(px / 210 + 40, pz / 210, 3) > 0.53;
      out.push({
        x: px,
        z: pz,
        y: G.stand(px, pz) - 0.15,
        kind: pine ? (kind < 0.8 ? 'pine' : 'birch') : kind < 0.62 ? 'oak' : kind < 0.84 ? 'birch' : 'bush',
        s: 0.85 + size * 0.6,
        ry: size * 40,
      });
    }
  return out;
}

/** Longer grass where the mower does not reach: at the foot of the barriers and here and there beyond. */
function verges(G, scene) {
  const { T } = G;
  const rnd = mulberry(5);
  const out = [];
  const N = 40;
  for (let c = 0; c < N; c++) {
    const list = [];
    const box = new THREE.Box3();
    for (let k = 0; k < 900; k++) {
      const s = ((c + rnd()) / N) * T.length;
      const i = T.at(s);
      const sd = rnd() < 0.5 ? 0 : 1;
      const w = T.wall[sd][i];
      const near = rnd() < 0.55;
      const lat = near ? w - 0.05 - rnd() ** 2 * 0.9 : w + 0.4 + rnd() * 9;
      if (sd === 0 && i * T.DS < T.pit.to * T.DS + 8) continue;
      if (sd === 0 && i > T.N + T.pit.from - 6) continue;
      if (T.surface(i, (sd ? -1 : 1) * lat) !== 2 && near) continue;
      if (lat > G.rim[sd][i] + 2) continue;
      const p = G.spot(s, (sd ? -1 : 1) * lat);
      list.push([p.x, p.y - 0.02, p.z, 0.45 + rnd() * (near ? 0.35 : 0.8)]);
      box.expandByPoint(new V3(p.x, p.y, p.z));
    }
    if (!list.length) continue;
    const m = REAL.tufts(list, { color: '#b7bd84', w: 0.8, h: 0.5 });
    m.userData.ball = box.getBoundingSphere(new THREE.Sphere());
    m.userData.at = m.userData.ball.center;
    m.userData.r = m.userData.ball.radius;
    scene.add(m);
    out.push(m);
  }
  return out;
}
export { clamp };
