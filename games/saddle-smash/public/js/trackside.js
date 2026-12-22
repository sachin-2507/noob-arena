// What people have built beside the track: running rails and old fences, the four jumps, the start gantry and winning
// post, the stand with its crowd, stables, tents, barns, walls, a footbridge, sheep in the fields.
import { TRACK_W } from './course.js';
import { C as RULES } from './sim.js';
import { HOOVES, PUSH } from './land.js';

const { LOW, C, vm, Batch, U } = REAL;
const PI = Math.PI;
const HALF = TRACK_W / 2;
const RAIL = RULES.fence + 1.25; // where the rails stand: a horse is stopped a little before it reaches them
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------------- pictures ---------------- */
const pics = new Map();
const pic = (key, w, h, draw, o) => {
  if (!pics.has(key)) pics.set(key, REAL.canvas(w, h, draw, o));
  return pics.get(key);
};
const mats = new Map();
/** A surface with a picture of its own on it. */
const board = (key, map, o = {}) => {
  if (!mats.has(key)) {
    const m = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.6,
      vertexColors: true,
      envMapIntensity: 0.8,
      ...o,
    });
    mats.set(key, REAL.patch(m));
  }
  return mats.get(key);
};
/** Sawn wood: rings, a crack or two, saw marks. */
const rings = () =>
  pic('rings', 256, 256, (g, w) => {
    const r = REAL.rng(8);
    const c = w / 2;
    g.fillStyle = '#c9a274';
    g.fillRect(0, 0, w, w);
    const q = g.createRadialGradient(c, c, 4, c, c, c);
    q.addColorStop(0, 'rgba(116,70,34,0.75)');
    q.addColorStop(0.5, 'rgba(160,108,62,0.35)');
    q.addColorStop(1, 'rgba(226,196,148,0.2)');
    g.fillStyle = q;
    g.fillRect(0, 0, w, w);
    for (let R = 5; R < c - 8; R += 2.6 + r() * 4) {
      g.strokeStyle = `rgba(96,58,28,${0.2 + r() * 0.4})`;
      g.lineWidth = 0.8 + r() * 1.6;
      g.beginPath();
      for (let a = 0; a <= 64; a++) {
        const t = (a / 64) * PI * 2;
        const k = R * (1 + 0.035 * Math.sin(t * 2 + 1) + 0.02 * Math.sin(t * 5 + 2));
        g[a ? 'lineTo' : 'moveTo'](c + 4 + Math.cos(t) * k, c - 3 + Math.sin(t) * k);
      }
      g.stroke();
    }
    g.globalAlpha = 0.16;
    for (let x = -w; x < w; x += 5) {
      g.strokeStyle = r() < 0.5 ? '#000' : '#fff';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + w * 0.5, w);
      g.stroke();
    }
    g.globalAlpha = 1;
    for (const [a, l] of [
      [0.5, 0.9],
      [2.6, 0.7],
      [4.3, 0.82],
      [5.4, 0.45],
    ]) {
      g.strokeStyle = 'rgba(46,26,12,0.85)';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(c + 4, c - 3);
      for (let k = 1; k <= 6; k++) {
        const R = (k / 6) * c * l;
        g.lineTo(c + Math.cos(a + (r() - 0.5) * 0.12) * R, c + Math.sin(a + (r() - 0.5) * 0.12) * R);
      }
      g.stroke();
    }
  });

/* ---------------- one place for things that stand along the track ---------------- */
export function spotter(c) {
  /** s along the lap, d to the left of the middle: where that is and which way the track goes there. */
  return (s, d = 0) => {
    const i = c.index(s);
    const x = c.px[i] + c.nx[i] * d;
    const z = c.pz[i] + c.nz[i] * d;
    return { x, z, y: c.ground(x, z), yaw: c.yawAt[i], i };
  };
}

/* ---------------- rails ---------------- */
function rails(scene, c, keep, spot) {
  const white = vm('paint', { rough: 0.32 });
  const oak = vm('wood', { local: true, rough: 0.9 });
  const near = (s, a, r) => {
    const d = Math.abs(((s - a + c.L * 1.5) % c.L) - c.L / 2);
    return d < r;
  };
  // white running rail along the home straight and up to every jump; old post and rail everywhere else
  const isWhite = (s) => near(s, 0, 112) || c.jumps.some((j) => near(s, j.s, 44));
  const step = c.L / Math.round(c.L / 2.5);
  const n = Math.round(c.L / step);
  const rnd = REAL.rng(12);
  const chunk = LOW ? 40 : 24;
  const add = (b) => {
    const g = b.build({ keep });
    scene.add(g);
  };
  for (const side of [-1, 1]) {
    let b = new Batch();
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const s = (k * step) % c.L;
      const p = spot(s, RAIL * side);
      const q = c.nearestSample(p.x, p.z, 3);
      // (not where a bend folds back so far that the rail would stand on the track again)
      const ok = q && q.dist > RULES.fence + 0.6;
      const w = isWhite(s);
      const cur = ok ? { ...p, w, h: w ? 1.12 : 1.18 + (rnd() - 0.5) * 0.05 } : null;
      if (cur) {
        // over the stream the rails go level, clear of the water
        const wet = c.distToStream(p.x, p.z);
        if (wet.d < 14) cur.y = Math.max(cur.y, wet.y - 0.25);
      }
      if (cur) {
        if (w) {
          // plastic running rail: the legs reach in under the rail from outside, so no horse can strike one
          const o = spot(s, (RAIL + 0.42) * side);
          b.bar(
            white,
            [o.x, o.y - 0.3, o.z],
            [o.x + (p.x - o.x) * 0.35, o.y + 0.72, o.z + (p.z - o.z) * 0.35],
            0.032,
            '#eef0ee',
            6,
          );
          b.bar(
            white,
            [o.x + (p.x - o.x) * 0.35, o.y + 0.7, o.z + (p.z - o.z) * 0.35],
            [p.x, p.y + 1.12, p.z],
            0.032,
            '#eef0ee',
            6,
          );
        } else if (k % 1 === 0) {
          const v = 0.55 + rnd() * 0.25;
          b.at(p.x, p.y, p.z, p.yaw + (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05);
          b.box(oak, 0, 0.5, 0, 0.14, 1.5, 0.11, [v, v * 0.93, v * 0.83], 'y');
          b.pop();
        }
      }
      if (cur && prev) {
        if (cur.w && prev.w) {
          b.bar(
            white,
            [prev.x, prev.y + 1.12, prev.z],
            [cur.x, cur.y + 1.12, cur.z],
            0.062,
            '#f4f5f2',
            LOW ? 6 : 10,
          );
          b.bar(white, [prev.x, prev.y + 0.62, prev.z], [cur.x, cur.y + 0.62, cur.z], 0.03, '#e8eae6', 6);
        } else {
          const l = Math.hypot(cur.x - prev.x, cur.z - prev.z);
          const ry = Math.atan2(cur.x - prev.x, cur.z - prev.z);
          for (const h of [0.5, 0.84, 1.16]) {
            const v = 0.5 + rnd() * 0.32;
            const [a, e] = [prev.y + h + (rnd() - 0.5) * 0.05, cur.y + h + (rnd() - 0.5) * 0.05];
            const at = -0.09 * side;
            b.at((cur.x + prev.x) / 2, (a + e) / 2, (cur.z + prev.z) / 2, ry, -Math.atan2(e - a, l));
            b.box(oak, at, 0, 0, 0.045, 0.13, l + 0.16, [v, v * 0.92, v * 0.8]);
            b.pop();
          }
        }
      }
      prev = cur;
      if (k % chunk === chunk - 1) {
        add(b);
        b = new Batch();
      }
    }
    add(b);
  }

  /* the edge of the track: soft plastic markers that a horse can brush aside */
  const b = new Batch();
  b.cyl(white, 0, 0.36, 0, 0.034, 0.03, 0.78, '#f3f3ee', LOW ? 5 : 8);
  b.cyl(white, 0, 0.62, 0, 0.0365, 0.0355, 0.17, '#b3251c', LOW ? 5 : 8);
  b.ball(white, 0, 0.755, 0, 0.036, '#b3251c', LOW ? 5 : 8);
  const g = b.build().children[0].geometry;
  keep(g);
  const spots = [];
  for (let s = 0; s < c.L; s += 7)
    for (const d of [-1, 1]) {
      if (c.jumps.some((j) => near(s, j.s, 3))) continue;
      spots.push(spot(s, d * (HALF + 0.75)));
    }
  const m = new THREE.MeshStandardMaterial({ roughness: 0.35, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHoof = HOOVES;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${PUSH}`).replace(
      '#include <begin_vertex>',
      `vec3 transformed = position;
{
  vec3 k = pushed( instanceMatrix[3].xz, 1.35 );
  float t = position.y * position.y * 1.35;
  transformed.xz += k.xy * t;
  transformed.y *= 1.0 - 0.55 * k.z;
}`,
    );
  };
  keep(m);
  const im = new THREE.InstancedMesh(g, m, spots.length);
  const M = new THREE.Matrix4();
  spots.forEach((p, i) => im.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)));
  im.castShadow = !LOW;
  im.receiveShadow = true;
  im.frustumCulled = false;
  scene.add(im);
}

/* ---------------- the jumps ---------------- */
const twigMap = () => {
  if (!pics.has('twigs'))
    pics.set(
      'twigs',
      REAL.cutout(
        256,
        128,
        (g, w, h) => {
          const r = REAL.rng(5);
          g.lineCap = 'round';
          for (let i = 0; i < 90; i++) {
            const x = 8 + r() * (w - 16);
            const l = h * (0.4 + r() * 0.56);
            const v = 0.55 + r() * 0.7;
            g.strokeStyle = `rgb(${[126, 88, 60].map((k) => Math.round(k * v))})`;
            g.lineWidth = 1 + r() * 1.3;
            const e = x + (r() - 0.5) * 34;
            g.beginPath();
            g.moveTo(x, h);
            g.quadraticCurveTo(x + (e - x) * 0.2, h - l * 0.5, e, h - l);
            g.stroke();
            if (r() < 0.6) {
              g.lineWidth = 0.8;
              g.beginPath();
              g.moveTo(x + (e - x) * 0.4, h - l * 0.6);
              g.lineTo(x + (e - x) * 0.4 + (r() - 0.5) * 20, h - l * 0.95);
              g.stroke();
            }
          }
        },
        [104, 74, 50],
      ),
    );
  return pics.get('twigs');
};
const cutMat = (key, map, o = {}) => {
  if (!mats.has(key)) {
    const m = REAL.coverage(
      new THREE.MeshStandardMaterial({
        map,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.92,
        vertexColors: true,
        envMapIntensity: 0.6,
        ...o,
      }),
    );
    m.onBeforeCompile = (sh) => {
      REAL.softEdge(sh);
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize( vNormal );\ngeometryNormal = normal;',
      );
    };
    mats.set(key, REAL.patch(m));
  }
  return mats.get(key);
};
/** A run of cards standing up along x: twigs on a hedge, straw at its foot. */
const fringe = (b, m, x0, x1, y, z, h, { gap = 0.5, w = 0.9, lean = 0.3, tint = 1, rnd }) => {
  const s = b.set(m);
  for (let x = x0; x < x1; x += gap) {
    const a = (rnd() - 0.5) * 0.8;
    const [cx, cz] = [Math.cos(a) * w * 0.5, Math.sin(a) * w * 0.5];
    const l = (rnd() - 0.5) * lean * 2;
    const H = h * (0.75 + rnd() * 0.5);
    const i = s.pos.length / 3;
    const v = tint * (0.75 + rnd() * 0.45);
    const col = new THREE.Color(v, v, v);
    const Z = z + (rnd() - 0.5) * 0.08;
    b._v(s, x - cx, y, Z - cz, 0, 0.8, -0.6, 0, 0, col);
    b._v(s, x + cx, y, Z + cz, 0, 0.8, -0.6, 1, 0, col);
    b._v(s, x + cx + l * 0.2, y + H, Z + cz + l, 0, 0.8, -0.6, 1, 1, col);
    b._v(s, x - cx + l * 0.2, y + H, Z - cz + l, 0, 0.8, -0.6, 0, 1, col);
    s.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
};
/** A trunk lying along x: bark with knots and swellings, sawn ends. */
const trunkGeo = (len, r, seed) => {
  const rnd = REAL.rng(seed);
  const [N, K] = [LOW ? 28 : 56, LOW ? 12 : 20];
  const knots = Array.from({ length: 9 }, () => [(rnd() - 0.5) * len, rnd() * PI * 2, 0.1 + rnd() * 0.16]);
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const R = (x, a) => {
    let k =
      1 +
      0.05 * Math.sin(x * 0.8 + seed) +
      0.035 * Math.sin(a * 2 + x * 0.35 + seed) +
      0.022 * Math.sin(a * 5 + x * 1.9);
    for (const [kx, ka, s] of knots) {
      const da = Math.atan2(Math.sin(a - ka), Math.cos(a - ka)) * r;
      k += s * Math.exp(-((x - kx) ** 2 + da * da) / 0.02);
    }
    return r * k * (1 - 0.12 * (x / len + 0.5));
  };
  for (let i = 0; i <= N; i++) {
    const x = (i / N - 0.5) * len;
    for (let k = 0; k <= K; k++) {
      const a = (k / K) * PI * 2;
      const q = R(x, a);
      pos.push(x, Math.cos(a) * q, Math.sin(a) * q);
      const e = 0.05;
      const da = (R(x, a + e) - R(x, a - e)) / (2 * e * q);
      const dx = (R(x + 0.04, a) - R(x - 0.04, a)) / 0.08;
      const n = V(-dx, Math.cos(a) + Math.sin(a) * da, Math.sin(a) - Math.cos(a) * da).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push((k / K) * Math.max(1, Math.round((r * 6.28) / 0.75)), x / 1.1);
    }
  }
  for (let i = 0; i < N; i++)
    for (let k = 0; k < K; k++) {
      const p = i * (K + 1) + k;
      idx.push(p, p + 1, p + K + 1, p + 1, p + K + 2, p + K + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const end = (sx) => {
    const x = (sx * len) / 2;
    const p = [];
    const u = [];
    const n = [];
    const f = [];
    p.push(x, 0, 0);
    n.push(sx, 0, 0);
    u.push(0.5, 0.5);
    for (let k = 0; k <= K; k++) {
      const a = (k / K) * PI * 2;
      const q = R(x, a) * 0.985;
      p.push(x + sx * 0.004, Math.cos(a) * q, Math.sin(a) * q);
      n.push(sx, 0, 0);
      u.push(0.5 + Math.sin(a) * 0.48, 0.5 + Math.cos(a) * 0.48);
      if (k) f.push(0, sx > 0 ? k : k + 1, sx > 0 ? k + 1 : k);
    }
    const e = new THREE.BufferGeometry();
    e.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    e.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    e.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    e.setIndex(f);
    return e;
  };
  return [g, end(1), end(-1)];
};
/** A small square bale: pillowed sides, rounded edges, two twines. 1.2 x 0.45 x 0.6 m, lying along x. */
const baleGeo = (seed) => {
  const rnd = REAL.rng(seed);
  const g = new THREE.BoxGeometry(1.2, 0.45, 0.6, 12, 5, 6);
  const p = g.attributes.position;
  const jit = new Map();
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [u, v, w] = [x / 0.6, y / 0.225, z / 0.3];
    const key = [x, y, z].map((k) => k.toFixed(3)).join();
    if (!jit.has(key)) jit.set(key, [(rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.024, (rnd() - 0.5) * 0.024]);
    const j = jit.get(key);
    const e = Math.max(0, Math.abs(v * w) - 0.5) / 0.5;
    const twine =
      1 -
      0.05 *
        Math.max(Math.exp(-(((z - 0.13) / 0.03) ** 2)), Math.exp(-(((z + 0.13) / 0.03) ** 2))) *
        (Math.abs(v) > 0.9 ? 1 : 0);
    const f = Math.max(0, Math.abs(u) * Math.max(Math.abs(v), Math.abs(w)) - 0.8) / 0.2;
    p.setXYZ(
      i,
      x * (1 - 0.03 * f) + j[0],
      y * (1 + 0.05 * (1 - u * u)) * (1 - 0.1 * e) * twine + j[1],
      z * (1 + 0.05 * (1 - u * u)) * (1 - 0.1 * e) + j[2],
    );
  }
  // smooth over the edges, so the light rolls round them
  g.computeVertexNormals();
  const sum = new Map();
  const n = g.attributes.normal;
  const key = (i) => [p.getX(i), p.getY(i), p.getZ(i)].map((k) => k.toFixed(4)).join();
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    if (!sum.has(k)) sum.set(k, V());
    sum.get(k).add(V(n.getX(i), n.getY(i), n.getZ(i)));
  }
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i)).clone().normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
};
const flagCloth = () => {
  if (!mats.has('flag')) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide, vertexColors: true });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.time;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = position;
{
  float k = uv.x; float q = uTime * 6.0 + position.x * 2.1 + position.z * 1.7;
  vec3 out3 = vec3( cos( q - k * 5.0 ), 0.35 * sin( q * 0.7 - k * 4.0 ), sin( q - k * 5.0 ) );
  transformed += out3 * k * 0.085; transformed.y -= k * k * 0.07;
}`,
        );
    };
    mats.set('flag', m);
  }
  return mats.get('flag');
};
/** A flag from a pole at x, y, z, flying towards ry. */
export const flag = (b, x, y, z, ry, w, h, color) => {
  const m = flagCloth();
  const N = 6;
  const [dx, dz] = [Math.sin(ry), Math.cos(ry)];
  for (let i = 0; i < N; i++) {
    const [a, e] = [i / N, (i + 1) / N];
    b.quad(
      m,
      [x + dx * w * a, y - h, z + dz * w * a],
      [x + dx * w * e, y - h, z + dz * w * e],
      [x + dx * w * e, y, z + dz * w * e],
      [x + dx * w * a, y, z + dz * w * a],
      color,
      [a, 0, e, 1],
    );
  }
};
const SPAN = HALF + 1.5;

function jumps(scene, c, keep) {
  const loose = [];
  const white = vm('paint', { rough: 0.38 });
  const wood = vm('wood', { local: true, rough: 0.85 });
  const bark = vm('bark', { local: true, macro: 0.12 });
  const cut = board('rings', rings(), { roughness: 0.85 });
  const straw = vm('straw', { macro: 0.12, local: true });
  const steel = vm('steel', { rough: 0.45 });
  const twig = cutMat('twig', twigMap());
  const out = [];
  for (const j of c.jumps) {
    const i = c.index(j.s);
    const rnd = REAL.rng(70 + j.id);
    const b = new Batch();
    // (the ground is not flat across the track: everything stands on it where it is)
    const [px, pz, yaw] = [c.px[i], c.pz[i], c.yawAt[i]];
    const [cs, sn] = [Math.cos(yaw), Math.sin(yaw)];
    const base = c.py[i];
    const lie = (x, z) => c.ground(px + x * cs + z * sn, pz - x * sn + z * cs) - base;
    if (j.kind === 'log') {
      // two great trunks one on the other, held by stakes, brushwood stuffed underneath
      for (const [r, y, z, len, seed] of [
        [0.31, 0.29, -0.1, SPAN * 2 + 0.5, 3],
        [0.27, 0.3, 0.42, SPAN * 2 - 0.3, 5],
        [0.25, 0.68, 0.12, SPAN * 2 + 0.2, 9],
      ]) {
        const [g, e1, e2] = trunkGeo(len, r, seed);
        b.geo(bark, g, '#a08a74', 0, y, z);
        b.geo(cut, e1, '#ffffff', 0, y, z);
        b.geo(cut, e2, '#ffffff', 0, y, z);
        for (const q of [g, e1, e2]) q.dispose();
      }
      fringe(b, twig, -SPAN + 0.4, SPAN - 0.4, 0, -0.42, 0.34, {
        gap: 0.32,
        w: 0.8,
        lean: 0.5,
        rnd,
        tint: 0.8,
      });
      for (const x of [-SPAN + 0.5, -SPAN / 2, SPAN / 2, SPAN - 0.5])
        for (const s of [-1, 1]) {
          b.cyl(
            bark,
            x + (rnd() - 0.5) * 0.2,
            0.42,
            0.15 + s * 0.62,
            0.06,
            0.05,
            1.05,
            '#8d7a66',
            8,
            s * -0.1,
          );
        }
      // moss on top
    } else if (j.kind === 'hedge') {
      // a steeplechase fence: birch packed upright in a frame, a sloping apron of spruce, a padded take-off board
      const birch = vm('birch', { local: true, macro: 0.25 });
      const n = LOW ? 24 : 56;
      const prof = [
        [-0.56, 0.02],
        [-0.5, 0.42],
        [-0.38, 0.86],
        [-0.26, 1],
        [0.22, 1],
        [0.36, 0.9],
        [0.42, 0.4],
        [0.44, 0.0],
      ];
      const top = (x) => 0.05 * Math.sin(x * 2.3 + 1) + 0.035 * Math.sin(x * 5.7) + 0.02 * Math.sin(x * 13);
      const s = b.set(birch);
      const i0 = s.pos.length / 3;
      let run = 0;
      const lens = prof.map(([z, y], k) =>
        k ? (run += Math.hypot(z - prof[k - 1][0], (y - prof[k - 1][1]) * j.h)) : 0,
      );
      for (let a = 0; a <= n; a++) {
        const x = (a / n - 0.5) * 2 * SPAN;
        prof.forEach(([z, y], k) => {
          const [z0, y0] = prof[Math.max(0, k - 1)];
          const [z1, y1] = prof[Math.min(prof.length - 1, k + 1)];
          const l = Math.hypot(z1 - z0, y1 - y0);
          const v = 0.5 + 0.55 * y + top(x * 1.7) * 2;
          const H = y * (j.h - 0.12) + (y > 0.5 ? top(x) : 0);
          b._v(
            s,
            x,
            H,
            z + top(x * 1.3 + k) * 0.7,
            0,
            (z1 - z0) / l,
            -(y1 - y0) / l,
            x / 1.1,
            lens[k] / 1.1,
            new THREE.Color(v, v * 0.98, v * 0.94),
          );
        });
      }
      const w = prof.length;
      for (let a = 0; a < n; a++)
        for (let k = 0; k < w - 1; k++) {
          const p = i0 + a * w + k;
          s.idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w);
        }
      for (const [z, h, gap] of [
        [-0.2, 0.26, 0.2],
        [0.0, 0.3, 0.17],
        [0.18, 0.26, 0.2],
      ])
        fringe(b, twig, -SPAN + 0.2, SPAN - 0.2, j.h - 0.17, z, h, {
          gap: LOW ? gap * 2 : gap,
          w: 0.55,
          lean: 0.12,
          rnd,
        });
      // the apron: spruce boughs laid up against the front
      const L = REAL.leafMat('needle');
      for (let x = -SPAN + 0.1; x < SPAN; x += LOW ? 0.34 : 0.17) {
        const v = 0.7 + rnd() * 0.4;
        REAL.card(
          b,
          L,
          V(x + (rnd() - 0.5) * 0.2, 0.02, -1.0 - rnd() * 0.12),
          V((rnd() - 0.5) * 0.3, 0.52 + rnd() * 0.12, 0.5),
          V(0.6, 0, (rnd() - 0.5) * 0.2),
          V(0, 0.75, -0.65),
          new THREE.Color(v, v, v * 0.95),
        );
      }
      // the board they judge their take-off by
      b.geo(
        white,
        REAL.shape('capbar', () => new THREE.CapsuleGeometry(0.115, SPAN * 2 - 0.2, 6, 12).rotateZ(PI / 2)),
        '#b5441a',
        0,
        0.12,
        -1.16,
      );
      for (const x of [-SPAN - 0.05, SPAN + 0.05]) {
        b.box(wood, x, 0.52, 0, 0.09, 1.04, 0.12, '#8b7760');
        b.box(wood, x, 0.98, 0, 0.06, 0.1, 0.9, '#8b7760');
      }
    } else if (j.kind === 'poles') {
      // show-jump poles in steel cups; the top one is only resting there
      const pole = pic(
        'pole',
        64,
        512,
        (g, w, h) => {
          for (let k = 0; k < 4; k++) {
            g.fillStyle = k % 2 ? '#e9e8e2' : '#a9211b';
            g.fillRect(0, (k * h) / 4, w, h / 4 + 1);
          }
          const r = REAL.rng(3);
          for (let k = 0; k < 240; k++) {
            g.fillStyle = `rgba(${r() < 0.7 ? '40,34,28' : '250,250,245'},${0.05 + r() * 0.16})`;
            g.fillRect(r() * w, r() * h, 1 + r() * 3, 2 + r() * 26);
          }
        },
        { repeat: true },
      );
      const paint = board('pole', pole, { roughness: 0.42 });
      const half = SPAN / 2;
      const geo = REAL.shape('pole', () => {
        const g = new THREE.CylinderGeometry(0.056, 0.056, half * 2 - 0.12, LOW ? 8 : 14).rotateZ(PI / 2);
        return g;
      });
      const ends = [-SPAN, 0, SPAN];
      for (const y of [0.32, 0.62])
        for (const x of [-half, half]) b.geo(paint, geo, '#ffffff', x, y + lie(x, 0) * 0.5, 0);
      for (const x of [-half, half]) {
        const t = new Batch();
        t.geo(paint, geo, '#ffffff');
        const g = t.build({ keep });
        g.position.set(x, 0.92 + lie(x, 0) * 0.5, 0);
        loose.push({ g, home: g.position.clone(), jump: j.id, side: Math.sign(x), t: -1, v: V(), w: V() });
        out.push([j, g]);
      }
      for (const x of ends) {
        const y = lie(x, 0);
        b.box(white, x, y + 0.72, 0, 0.09, 1.44, 0.09, '#f1f1ec');
        b.box(white, x, y + 0.04, 0, 0.09, 0.07, 0.78, '#f1f1ec');
        for (const s of [-1, 1]) b.bar(white, [x, y + 0.4, 0], [x, y + 0.07, s * 0.34], 0.022, '#e6e6e0');
        for (const h of [0.32, 0.62, 0.92]) {
          for (const s of x ? [-Math.sign(x)] : [-1, 1])
            b.box(steel, x + s * 0.075, y + h - 0.065, 0, 0.07, 0.02, 0.13, '#8a8f94');
        }
      }
      // wings: slatted panels fanning out from the end posts, a box of flowers at their foot
      for (const sx of [-1, 1]) {
        const y = lie(sx * (SPAN + 0.5), 0);
        for (let k = 0; k < 6; k++) {
          const x = SPAN + 0.14 + k * 0.17;
          const h = 1.36 - k * 0.12;
          b.box(
            white,
            sx * x,
            y + 0.16 + (h - 0.16) / 2,
            0,
            0.1,
            h - 0.16,
            0.028,
            k % 2 ? '#a9211b' : '#f1f1ec',
          );
        }
        b.box(white, sx * (SPAN + 0.56), y + 0.3, -0.03, 1.02, 0.07, 0.03, '#f1f1ec');
        b.at(0, 0, 0);
        b.bar(
          white,
          [sx * (SPAN + 0.04), y + 1.4, -0.03],
          [sx * (SPAN + 1.06), y + 0.72, -0.03],
          0.034,
          '#f1f1ec',
        );
        b.pop();
        b.box(white, sx * (SPAN + 1.04), y + 0.36, 0, 0.07, 0.72, 0.07, '#f1f1ec');
        b.box(white, sx * (SPAN + 1.04), y + 0.03, 0, 0.07, 0.06, 0.6, '#f1f1ec');
      }
      // planted troughs under the poles
      const L = REAL.leafMat('broad');
      for (let x = -SPAN + 0.9; x < SPAN - 0.3; x += 1.62) {
        const y = lie(x, 0.02);
        b.box(wood, x, y + 0.1, 0.02, 1.3, 0.2, 0.26, '#6f7c5e');
        for (let k = 0; k < (LOW ? 5 : 10); k++) {
          const v = 0.7 + rnd() * 0.5;
          const a = rnd() * 6.28;
          REAL.card(
            b,
            L,
            V(x - 0.6 + k * (LOW ? 0.26 : 0.13), y + 0.18, 0.02),
            V(Math.cos(a) * 0.1, 0.17 + rnd() * 0.06, Math.sin(a) * 0.1),
            V(0.24, 0, 0.05),
            V(0, 1, -0.3),
            new THREE.Color(v, v, v * 0.9),
          );
          b.ball(
            white,
            x - 0.58 + k * (LOW ? 0.26 : 0.13),
            y + 0.27 + rnd() * 0.08,
            0.02 + (rnd() - 0.5) * 0.18,
            0.024 + rnd() * 0.012,
            ['#c2321e', '#e9e4d2', '#d98a1c', '#b04a78'][k % 4],
            6,
          );
        }
      }
    } else {
      // straw bales in two courses like bricks, loose straw trodden round them
      const G = [11, 12, 13].map((s) => baleGeo(s));
      const twine = vm('fabric', { rough: 0.8 });
      const lay = (x, y, z) => {
        const v = 0.86 + rnd() * 0.26;
        const [ry, rz] = [(rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.03];
        b.geo(straw, G[Math.floor(rnd() * 3)], [v, v * (0.95 + rnd() * 0.05), v * 0.9], x, y, z, ry, 0, rz);
        b.at(x, y, z, ry, 0, rz);
        for (const s of [-0.13, 0.13]) {
          b.box(twine, 0, 0.226, s, 1.21, 0.007, 0.012, '#c4702c', 'y');
          b.box(twine, 0.606, 0, s, 0.007, 0.45, 0.012, '#c4702c');
          b.box(twine, -0.606, 0, s, 0.007, 0.45, 0.012, '#c4702c');
        }
        b.pop();
      };
      for (let x = -SPAN + 0.6; x < SPAN - 0.1; x += 1.235) {
        lay(x, 0.22 + lie(x, 0) * 0.5, -0.16 + (rnd() - 0.5) * 0.05);
        lay(x + 0.03, 0.22 + lie(x, 0) * 0.5, 0.46 + (rnd() - 0.5) * 0.05);
      }
      for (let x = -SPAN + 1.2; x < SPAN - 0.6; x += 1.235)
        lay(x, 0.665 + lie(x, 0) * 0.5, 0.14 + (rnd() - 0.5) * 0.06);
      for (const q of G) q.dispose();
      const wisps = cutMat(
        'wisps',
        pics.get('wisps') ||
          pics
            .set(
              'wisps',
              REAL.cutout(
                256,
                128,
                (g, w, h) => {
                  const r = REAL.rng(15);
                  g.lineCap = 'round';
                  for (let k = 0; k < 120; k++) {
                    const v = 0.6 + r() * 0.6;
                    g.strokeStyle = `rgb(${[206, 172, 102].map((q) => Math.min(255, Math.round(q * v)))})`;
                    g.lineWidth = 1.2 + r() * 1.4;
                    const [x, a, l] = [r() * w, (r() - 0.5) * 2.4 - PI / 2, 20 + r() * 74];
                    g.beginPath();
                    g.moveTo(x, h);
                    g.lineTo(x + Math.cos(a) * l, h + Math.sin(a) * l * 0.9);
                    g.stroke();
                  }
                },
                [190, 158, 94],
              ),
            )
            .get('wisps'),
      );
      fringe(b, wisps, -SPAN, SPAN, 0, -0.52, 0.2, { gap: 0.3, w: 0.8, lean: 0.8, rnd });
      fringe(b, wisps, -SPAN, SPAN, 0, 0.86, 0.2, { gap: 0.3, w: 0.8, lean: 0.8, rnd });
      fringe(b, wisps, -SPAN + 0.4, SPAN - 0.4, 0.86, 0.14, 0.12, { gap: 0.4, w: 0.7, lean: 0.9, rnd });
    }
    // red flag on the right, white on the left, as over any country
    for (const [sx, col] of [
      [-1, '#b8221a'],
      [1, '#f3f2ec'],
    ]) {
      const x = sx * (SPAN + 0.32);
      const y = lie(x, -0.5);
      b.cyl(white, x, y + 1.15, -0.55, 0.026, 0.02, 2.5, '#eeeee8', 8);
      flag(b, x, y + 2.38, -0.55, 0.5 * sx, 0.62, 0.4, col);
    }
    const g = b.build({ keep });
    g.position.set(px, base, pz);
    g.rotation.y = yaw;
    scene.add(g);
    for (const [k, o] of out) if (k === j) g.add(o);
  }
  return {
    /** Someone hit jump id at speed v, at d to the left of the middle: the top pole comes down. */
    hit(id, v, d) {
      for (const p of loose) {
        if (p.jump !== id || p.t >= 0 || Math.sign(d || 1) !== p.side) continue;
        p.t = 0;
        p.v.set((Math.random() - 0.5) * 0.6, 1.3 + v * 0.06, 0.8 + v * 0.16);
        p.w.set(4 + v * 0.5, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1);
      }
    },
    /** clear(id): nobody is near that jump, so the fence crew may put the pole back. */
    update(dt, clear) {
      for (const p of loose) {
        if (p.t < 0) continue;
        p.t += dt;
        const g = p.g;
        const floor = 0.06;
        if (p.t < 6) {
          p.v.y -= 9.8 * dt;
          g.position.addScaledVector(p.v, dt);
          g.rotation.x += p.w.x * dt;
          g.rotation.y = clamp(g.rotation.y + p.w.y * dt, -0.5, 0.5);
          g.rotation.z = clamp(g.rotation.z + p.w.z * dt, -0.16, 0.16);
          if (g.position.y < floor) {
            g.position.y = floor;
            p.v.y = Math.abs(p.v.y) > 1 ? -p.v.y * 0.35 : 0;
            const k = Math.exp(-dt * 2.2);
            p.v.x *= k;
            p.v.z *= k;
            p.w.multiplyScalar(k);
            p.w.x = p.v.z / 0.06;
            g.rotation.z *= Math.exp(-dt * 9);
          }
        } else if (clear(p.jump)) {
          p.t = -1;
          g.position.copy(p.home);
          g.rotation.set(0, 0, 0);
        }
      }
    },
    reset() {
      for (const p of loose) {
        p.t = -1;
        p.g.position.copy(p.home);
        p.g.rotation.set(0, 0, 0);
      }
    },
  };
}

/* ---------------- start, finish, stand ---------------- */
const bannerPic = () =>
  pic('banner', 2048, 192, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#13291f');
    q.addColorStop(1, '#0d1d16');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9a253';
    g.fillRect(0, 12, w, 5);
    g.fillRect(0, h - 17, w, 5);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f3ead2';
    g.font = '700 118px Georgia, "Times New Roman", serif';
    g.save();
    g.letterSpacing = '14px';
    g.fillText('SADDLE SMASH', w / 2, h / 2 + 6);
    g.restore();
    // a horseshoe either side
    for (const x of [430, w - 430]) {
      g.strokeStyle = '#c9a253';
      g.lineWidth = 15;
      g.beginPath();
      g.arc(x, h / 2 - 4, 38, PI * 0.72, PI * 2.28);
      g.stroke();
      g.fillStyle = '#0d1d16';
      for (let k = 0; k < 7; k++) {
        const a = PI * (0.82 + k * 0.226);
        g.beginPath();
        g.arc(x + Math.cos(a) * 38, h / 2 - 4 + Math.sin(a) * 38, 3.2, 0, 7);
        g.fill();
      }
    }
    for (const x of [0, w - 250])
      for (let i = 0; i < 10; i++)
        for (let k = 0; k < 6; k++) {
          g.fillStyle = (i + k) % 2 ? '#101010' : '#efece2';
          g.fillRect(x + i * 25, 22 + k * 25, 25, 25);
        }
  });

/** Dressed for a day at the races: tweed, linen, summer dresses, a hat against the sun. */
const PLAIN = [
  0xe6e2d6, 0x23262b, 0x33425a, 0x5e6a4c, 0xb9a582, 0x8b8f93, 0x6d5442, 0xd8cdb8, 0x4a4f55, 0xa9b6bf,
];
const LIVELY = [0x8e2a2c, 0xc9a23a, 0x3f6f8c, 0xb4685c, 0x5c7f52, 0xd9d3c4, 0x7c4a63, 0xc77d3e];
const dress = (rnd, i) => {
  const one = (l) => l[Math.floor(rnd() * l.length)];
  const L = HUMAN.random();
  const fem = L.body === 'f';
  L.top = one(
    fem ? ['dress', 'dress', 'jacket', 'tee', 'polo'] : ['suit', 'suit', 'jacket', 'polo', 'polo', 'tee'],
  );
  L.topCol = one(rnd() < (fem ? 0.6 : 0.25) ? LIVELY : PLAIN);
  if (L.top === 'suit') L.topCol = one([0x2b2f36, 0x4b4f55, 0x24304a, 0x7b6b52, 0xb5a78c, 0x5a5f4d]);
  L.bottom = fem ? one(['skirt', 'trousers', 'jeans']) : one(['trousers', 'trousers', 'jeans']);
  L.botCol = L.top === 'suit' ? L.topCol : one([0x2a3140, 0xb9a98a, 0x3a3d42, 0x6b5b48, 0x33476a]);
  L.shoes = one(['boots', 'loafers', 'sneakers']);
  L.hat = rnd() < 0.42 ? one(fem ? ['sunhat', 'sunhat', 'none'] : ['fedora', 'cap', 'sunhat']) : 'none';
  L.hatCol = one([0xe8dcc0, 0xd8c39a, 0x4a4238, 0x2b2d31, 0xf2f0ea]);
  return L;
};

/** The winning post, the start gantry, white line, judge's box. */
function finish(scene, c, keep, spot) {
  const b = new Batch();
  const paint = vm('paint', { rough: 0.4 });
  const steel = vm('steel', { rough: 0.5 });
  const o = spot(0);
  b.at(o.x, o.y, o.z, o.yaw);
  const W = HALF + 2.4;
  const lie = (x) => {
    const p = spot(0, x);
    return p.y - o.y;
  };
  // lattice towers and a lattice beam carrying the banner
  const G = '#d5d8d8';
  for (const sx of [-1, 1]) {
    const y0 = lie(sx * W);
    b.box(vm('concrete', { tile: 2 }), sx * W, y0 + 0.1, 0, 1.1, 0.7, 1.1, '#b9b5ab');
    for (const [dx, dz] of [
      [-0.28, -0.28],
      [0.28, -0.28],
      [-0.28, 0.28],
      [0.28, 0.28],
    ])
      b.box(steel, sx * W + dx, 3.3 + y0 / 2, dz, 0.07, 6.7 - y0, 0.07, G);
    for (let y = 0.5; y < 6.3; y += 0.56)
      for (const [a, e] of [
        [
          [-0.28, -0.28],
          [0.28, -0.28],
        ],
        [
          [0.28, -0.28],
          [0.28, 0.28],
        ],
        [
          [0.28, 0.28],
          [-0.28, 0.28],
        ],
        [
          [-0.28, 0.28],
          [-0.28, -0.28],
        ],
      ]) {
        b.bar(steel, [sx * W + a[0], y, a[1]], [sx * W + e[0], y + 0.56, e[1]], 0.016, G, 5);
        b.bar(steel, [sx * W + a[0], y, a[1]], [sx * W + e[0], y, e[1]], 0.014, G, 5);
      }
  }
  for (const y of [5.0, 6.62])
    for (const z of [-0.28, 0.28]) b.box(steel, 0, y, z, W * 2 + 0.6, 0.07, 0.07, G);
  for (let x = -W; x < W - 0.1; x += 0.8)
    for (const z of [-0.28, 0.28]) {
      b.bar(steel, [x, 5.0, z], [x + 0.4, 6.62, z], 0.015, G, 5);
      b.bar(steel, [x + 0.4, 6.62, z], [x + 0.8, 5.0, z], 0.015, G, 5);
    }
  const cloth = board('banner', bannerPic(), { roughness: 0.7 });
  const BW = W * 2 - 1.2;
  for (const z of [-0.36, 0.36]) {
    const s = Math.sign(z);
    const X = (-s * BW) / 2; // the left end, as you face it
    b.quad(cloth, [X, 5.02, z], [-X, 5.02, z], [-X, 6.6, z], [X, 6.6, z]);
  }
  for (let x = -W + 2; x <= W - 2; x += (W * 2 - 4) / 5) {
    b.cyl(paint, x, 7.2, 0, 0.025, 0.02, 1.2, '#e8e8e4', 6);
    flag(b, x, 7.8, 0, 0.7, 0.85, 0.5, Math.round(x) % 2 ? '#8f1d1b' : '#efe9d8');
  }
  b.pop();
  // the winning post: red and white, a disc on top, on the stand's side; a mirror of it across the track
  for (const d of [HALF + 1.15, -HALF - 1.15]) {
    const p = spot(-3, d);
    b.at(p.x, p.y, p.z, p.yaw);
    for (let k = 0; k < 8; k++)
      b.cyl(paint, 0, 0.27 + k * 0.5, 0, 0.075, 0.075, 0.5, k % 2 ? '#f3f2ec' : '#a81d18', 14);
    b.cyl(paint, 0, 4.62, 0, 0.42, 0.42, 0.07, '#a81d18', 28, PI / 2);
    b.cyl(paint, 0, 4.62, 0, 0.3, 0.3, 0.09, '#f3f2ec', 28, PI / 2);
    b.cyl(paint, 0, 4.62, 0, 0.17, 0.17, 0.11, '#a81d18', 28, PI / 2);
    b.pop();
  }
  const g = b.build({ keep });
  scene.add(g);
  // the line: chalk on the dirt, scuffed
  const line = pic('chalk', 1024, 128, (q, w, h) => {
    const r = REAL.rng(4);
    for (let i = 0; i < 9000; i++) {
      const y = h / 2 + (r() + r() + r() - 1.5) * h * 0.4;
      q.fillStyle = `rgba(244,242,234,${0.15 + r() * 0.6})`;
      q.fillRect(r() * w, y, 2 + r() * 5, 1 + r() * 3);
    }
    q.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 70; i++) {
      q.globalAlpha = 0.3 + r() * 0.5;
      q.beginPath();
      q.ellipse(r() * w, r() * h, 6 + r() * 14, 4 + r() * 8, r() * 3, 0, 7);
      q.fill();
    }
  });
  const n = 32;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= n; i++)
    for (const z of [-0.35, 0.35]) {
      const d = (i / n - 0.5) * (TRACK_W + 0.6);
      const p = spot(z, d);
      pos.push(p.x, p.y + 0.055, p.z);
      uv.push(i / n, z > 0 ? 1 : 0);
      if (i && z > 0) {
        const k = i * 2;
        idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
      }
    }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  lg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  lg.setIndex(idx);
  lg.computeVertexNormals();
  const lm = REAL.patch(
    new THREE.MeshStandardMaterial({
      map: line,
      transparent: true,
      depthWrite: false,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      side: THREE.DoubleSide,
    }),
  );
  keep(lg);
  keep(lm);
  const lmesh = new THREE.Mesh(lg, lm);
  lmesh.receiveShadow = true;
  lmesh.renderOrder = -4;
  scene.add(lmesh);
}

/** The stand: where it is, and its crowd. */
export const STAND = { s: -14, d: 38 };
/** The people who came: a couple of dozen, seen in several places. */
const guests = [];
const guest = (i) => {
  const k = i % (LOW ? 9 : 22);
  return (guests[k] ||= dress(REAL.rng(300 + k * 7), k));
};
function stand(scene, c, keep, spot) {
  const at = spot(STAND.s, STAND.d);
  const [WD, ROWS, RD, RH] = [54, 9, 0.95, 0.42]; // seats in rows a pace deep, each a step higher
  const conc = vm('concrete', { macro: 0.25, tile: 2.4, foot: 0.4 });
  const brick = vm('brick', { macro: 0.2, foot: 0.5 });
  const steel = vm('steel', { rough: 0.45 });
  const paint = vm('paint', { rough: 0.45 });
  const sheet = vm('metalSheet', { macro: 0.15, side: true });
  const wood = vm('planks', { macro: 0.2 });
  const b = new Batch();
  const front = 1.5;
  const rowY = (k) => front + k * RH;
  const back = ROWS * RD + 1.6;
  // (local: x along the stand, z away from the track)
  b.at(at.x, at.y - 0.2, at.z, at.yaw + PI / 2);
  const box = (m, x, y, z, w, h, d, col, skip) => b.box(m, x, y, z, w, h, d, col, skip);
  box(brick, 0, front / 2, -0.1, WD + 0.6, front, 0.3, '#d9d2c8');
  box(conc, 0, front + 0.05, -0.1, WD + 0.7, 0.12, 0.42, '#c7c3b9');
  for (let k = 0; k < ROWS; k++)
    box(conc, 0, rowY(k) / 2, k * RD + RD / 2 + 0.1, WD, rowY(k), RD, '#b7b2a7', 'yZ');
  const top = rowY(ROWS - 1);
  box(conc, 0, top / 2, ROWS * RD + 0.9, WD, top, 1.6, '#aeaaa0', 'y');
  // gangway steps
  for (const x of [-WD / 4, WD / 4])
    for (let k = 0; k < ROWS; k++)
      box(conc, x, rowY(k) - RH / 4, k * RD + 0.02, 1.2, RH / 2, 0.36, '#d8c98a', 'y');
  // brick ends and a glazed back wall with the members' room behind it
  for (const sx of [-1, 1]) {
    for (let k = 0; k < ROWS; k++)
      box(
        brick,
        sx * (WD / 2 + 0.15),
        (rowY(k) + 0.95) / 2,
        k * RD + RD / 2 + 0.1,
        0.3,
        rowY(k) + 0.95,
        RD,
        '#d9d2c8',
        'y',
      );
    box(brick, sx * (WD / 2 + 0.15), (top + 3.4) / 2, ROWS * RD + 0.9, 0.3, top + 3.4, 1.7, '#d9d2c8', 'y');
  }
  b.at(0, 0, back + 0.1, PI);
  REAL.wall(b, WD + 0.6, top + 3.4, { style: 'brick', seed: 4, rnd: REAL.rng(4), shop: 0 });
  b.pop();
  b.at(0, top, back - 0.1, PI);
  REAL.wall(b, WD, 3.4, {
    style: 'glass',
    seed: 6,
    rnd: REAL.rng(6),
    lit: 0.7,
    light: 0.5,
    color: '#cfd8d4',
  });
  b.pop();
  // the roof: tapered steel ribs out from columns at the back, ribbed sheets on them, a white valance
  const [ZF, ZB, YF, YB] = [-1.9, back + 0.4, top + 5.3, top + 4.2];
  const ry = (z) => YF + ((z - ZF) / (ZB - ZF)) * (YB - YF);
  for (let i = 0; i <= 8; i++) {
    const x = (i / 8 - 0.5) * WD;
    box(steel, x, (top + 4.2) / 2 + 0.4, back - 0.4, 0.22, YB, 0.3, '#24443a');
    const [z0, z1] = [ZF + 0.2, back - 0.3];
    for (const s of [-0.05, 0.05]) {
      b.quad(
        steel,
        [x + s, ry(z0) - 0.22, z0],
        [x + s, ry(z1) - 0.95, z1],
        [x + s, ry(z1) - 0.05, z1],
        [x + s, ry(z0) - 0.05, z0],
        '#2b5145',
      );
      b.quad(
        steel,
        [x + s, ry(z1) - 0.95, z1],
        [x + s, ry(z0) - 0.22, z0],
        [x + s, ry(z0) - 0.05, z0],
        [x + s, ry(z1) - 0.05, z1],
        '#2b5145',
      );
    }
    b.quad(
      steel,
      [x - 0.1, ry(z0) - 0.23, z0],
      [x + 0.1, ry(z0) - 0.23, z0],
      [x + 0.1, ry(z1) - 0.96, z1],
      [x - 0.1, ry(z1) - 0.96, z1],
      '#1d3a31',
    );
    b.bar(steel, [x, ry(z0) - 0.2, 0.4], [x, ry(z0) - 0.2, 0.4], 0.01, '#2b5145');
  }
  for (let k = 0; k < 6; k++) {
    const z = ZF + 0.4 + k * ((ZB - ZF - 0.8) / 5);
    box(steel, 0, ry(z) - 0.02, z, WD + 1.4, 0.1, 0.07, '#30574a');
  }
  const R = WD / 2 + 0.9;
  b.quad(
    sheet,
    [-R, YF + 0.05, ZF],
    [R, YF + 0.05, ZF],
    [R, YB + 0.05, ZB],
    [-R, YB + 0.05, ZB],
    '#7f8d86',
    [0, 0, 22, 6],
  );
  b.quad(
    sheet,
    [R, YF + 0.02, ZF],
    [-R, YF + 0.02, ZF],
    [-R, YB + 0.02, ZB],
    [R, YB + 0.02, ZB],
    '#b9beb8',
    [0, 0, 22, 6],
  );
  box(paint, 0, YF - 0.14, ZF, R * 2, 0.5, 0.06, '#eceae2');
  for (let x = -R; x < R - 0.1; x += 0.46) b.box(paint, x + 0.23, YF - 0.47, ZF, 0.3, 0.17, 0.05, '#eceae2');
  // rail along the front, gangway rails, tip-up seats
  for (const y of [front + 0.55, front + 1.0])
    b.bar(steel, [-WD / 2, y, -0.1], [WD / 2, y, -0.1], 0.024, '#dadcd8', 6);
  for (let x = -WD / 2; x <= WD / 2 + 0.01; x += WD / 24)
    b.bar(steel, [x, front, -0.1], [x, front + 1.0, -0.1], 0.02, '#dadcd8', 6);
  for (const x of [-WD / 4 - 0.7, -WD / 4 + 0.7, WD / 4 - 0.7, WD / 4 + 0.7])
    b.bar(steel, [x, rowY(0) + 0.9, 0.2], [x, top + 0.9, (ROWS - 1) * RD], 0.02, '#dadcd8', 6);
  const seats = [];
  for (let k = 0; k < ROWS; k++)
    for (let x = -WD / 2 + 0.5; x < WD / 2 - 0.3; x += 0.62) {
      if (Math.min(Math.abs(x - WD / 4), Math.abs(x + WD / 4)) < 0.85) continue;
      seats.push([x, rowY(k), k * RD + 0.62]);
    }
  // flags along the ridge
  for (let i = 0; i <= 6; i++) {
    const x = (i / 6 - 0.5) * WD;
    b.cyl(paint, x, YF + 1.5, ZF + 0.2, 0.04, 0.025, 3, '#ecece6', 8);
    flag(b, x, YF + 2.95, ZF + 0.2, 0.9, 1.5, 0.85, ['#8f1d1b', '#efe9d8', '#1f4a3a'][i % 3]);
  }
  b.pop();
  const g = b.build({ keep });
  scene.add(g);

  const M = new THREE.Matrix4();
  const base = new THREE.Matrix4().compose(
    V(at.x, at.y - 0.2, at.z),
    new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), at.yaw + PI / 2),
    V(1, 1, 1),
  );
  const q = new THREE.Quaternion();
  /* seats */
  const sb = new Batch();
  sb.box(paint, 0, 0.42, 0, 0.46, 0.05, 0.4, '#ffffff');
  sb.at(0, 0.66, 0.19, 0, 0.14);
  sb.box(paint, 0, 0, 0, 0.46, 0.4, 0.045, '#ffffff');
  sb.pop();
  sb.box(steel, 0, 0.2, 0.06, 0.07, 0.4, 0.07, '#6b716f');
  for (const m of sb.build().children) {
    keep(m.geometry);
    const im = new THREE.InstancedMesh(m.geometry, m.material, seats.length);
    seats.forEach(([x, y, z], i) => {
      im.setMatrixAt(i, M.makeTranslation(x, y, z).premultiply(base));
      im.setColorAt(i, m.material === paint ? C('#1f5140') : new THREE.Color(1, 1, 1));
    });
    im.receiveShadow = true;
    im.frustumCulled = false;
    scene.add(im);
  }
  /* the crowd: a couple of dozen different people, each in several places; some on their feet */
  const rnd = REAL.rng(77);
  const kinds = [];
  const N = LOW ? 9 : 22;
  for (let i = 0; i < N; i++)
    kinds.push({
      up: i % 3 === 2,
      list: [],
      look: guest(i),
      pose: i % 3 === 2 ? (i % 2 ? 'cheer' : 'hands') : 'sit',
    });
  for (const [x, y, z] of seats) {
    if (rnd() < (LOW ? 0.45 : 0.24)) continue;
    let k = Math.floor(rnd() * N);
    // the front rows stand up more
    if (kinds[k].up && rnd() < 0.35) k = (k + 1) % N;
    const kind = kinds[k];
    kind.list.push({
      x: x + (rnd() - 0.5) * 0.08,
      y: kind.up ? y : y - 0.02,
      z: kind.up ? z - 0.42 : z + 0.02,
      a: PI + (rnd() - 0.5) * 0.5,
      s: 0.95 + rnd() * 0.1,
      p: rnd() * 6.28,
      f: 1 + rnd() * 0.8,
    });
  }
  const crowd = [];
  // (one ball round the whole stand: out of sight, none of them are drawn)
  const all = new THREE.Sphere(V(0, 5, 6).applyMatrix4(base), 31);
  let close = true;
  for (const k of kinds) {
    if (!k.list.length) continue;
    // two of each: one for close by, one for across the course
    const levels = [LOW ? 0.1 : 0.045, LOW ? 0.17 : 0.105];
    const [src, far] = HUMAN.crowd([[k.look, k.pose, 0, 0, 0, 0]], { near: false, cell: levels }).map((m) => {
      m.geometry.boundingSphere = all;
      keep(m.geometry);
      return m;
    });
    REAL.patch(src.material);
    const im = new THREE.InstancedMesh(src.geometry, src.material, k.list.length);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.receiveShadow = true;
    k.list.forEach((p, i) => {
      M.compose(V(p.x, p.y, p.z), q.setFromAxisAngle(V(0, 1, 0), p.a), V(p.s, p.s, p.s)).premultiply(base);
      im.setMatrixAt(i, M);
      p.m = M.clone();
    });
    scene.add(im);
    crowd.push({ im, list: k.up ? k.list : [], shapes: [src.geometry, far.geometry] });
  }
  let was = 0;
  return {
    at,
    /** heat 0..1: how loud it is. Those on their feet jump. */
    cheer(t, heat, eye) {
      const on = eye.distanceTo(all.center) < (close ? 48 : 44);
      if (on !== close) {
        close = on;
        for (const { im, shapes } of crowd) im.geometry = shapes[on ? 0 : 1];
      }
      if (heat < 0.05 && was < 0.05) return;
      was = heat;
      for (const { im, list } of crowd) {
        if (!list.length) continue;
        list.forEach((p, i) => {
          M.copy(p.m);
          M.elements[13] += Math.max(0, Math.sin(t * 7 * p.f + p.p)) * 0.2 * heat;
          im.setMatrixAt(i, M);
        });
        im.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/* ---------------- people by the rails ---------------- */
function railbirds(scene, c, keep, spot) {
  const rnd = REAL.rng(19);
  const groups = [];
  const row = (s0, s1, d, gap) => {
    const list = [];
    for (let s = s0; s < s1; s += gap * (0.6 + rnd() * 0.9)) {
      const p = spot(s, d + (rnd() < 0.3 ? 0.8 * Math.sign(d) : 0) + (rnd() - 0.5) * 0.2);
      // facing the track
      const a = p.yaw + (d > 0 ? -PI / 2 : PI / 2) + (rnd() - 0.5) * 0.7;
      const k = rnd();
      list.push([
        guest(Math.floor(rnd() * 97)),
        k < 0.28 ? 'cheer' : k < 0.5 ? 'hands' : 'idle',
        p.x,
        p.y,
        p.z,
        a,
      ]);
    }
    groups.push(list);
  };
  if (LOW) {
    row(-34, 6, RAIL + 1.1, 3.4);
  } else {
    row(-46, -18, RAIL + 1.1, 1.5);
    row(-18, 14, RAIL + 1.1, 1.3);
    row(14, 44, RAIL + 1.1, 1.8);
    for (const j of c.jumps) row(j.s - 9, j.s + 9, -(RAIL + 1.1), 2.4);
  }
  for (const list of groups) {
    const m = HUMAN.crowd(list, { near: false, cell: LOW ? 0.045 : 0.022 });
    REAL.patch(m.material);
    m.geometry.computeBoundingSphere();
    keep(m.geometry);
    m.castShadow = !LOW;
    scene.add(m);
  }
}

/* ---------------- buildings and the country round about ---------------- */
function gable(b, m, w, h, d, rise, over, color, uv = 1) {
  // a pitched roof along x, with its underside
  const [X, Z] = [w / 2 + over, d / 2 + over];
  const y0 = h - (over * rise) / (d / 2);
  const T = h + rise;
  const L = Math.hypot(Z, T - y0);
  for (const s of [-1, 1]) {
    const p = [
      [-X * s, y0, Z * s],
      [X * s, y0, Z * s],
      [X * s, T, 0],
      [-X * s, T, 0],
    ];
    b.quad(m, ...p, color, [0, 0, (X * 2 * uv) / 1.6, (L * uv) / 1.6]);
    b.quad(vm('planks', {}), p[1], p[0], p[3], p[2], '#5c5046');
  }
  b.box(vm('paint', {}), 0, T + 0.02, 0, X * 2, 0.12, 0.22, '#6b6259');
}
function gableEnds(b, m, w, h, d, rise, color) {
  for (const s of [-1, 1]) {
    const k = b.set(m);
    const i = k.pos.length / 3;
    const c = C(color);
    for (const [y, z] of [
      [h, d / 2],
      [h, -d / 2],
      [h + rise, 0],
    ])
      b._v(k, (s * w) / 2, y, z, s, 0, 0, z / 2, y / 2, c);
    k.idx.push(...(s > 0 ? [i, i + 1, i + 2] : [i + 1, i, i + 2]));
  }
}
/** A house of stone with a slate roof, windows and a chimney. */
function cottage(
  b,
  w,
  d,
  {
    h = 4.6,
    rise = 2.6,
    wall = 'stone',
    color = '#d8d0c0',
    roof = '#6f7278',
    seed = 1,
    door = '#2c4a3c',
  } = {},
) {
  const W = vm(wall, { macro: 0.25, foot: 0.7 });
  b.box(W, 0, h / 2, 0, w, h, d, color, 'yY');
  gableEnds(b, W, w, h, d, rise, color);
  gable(b, vm('roof', { local: true, macro: 0.25 }), w, h, d, rise, 0.35, roof);
  const P = vm('paint', { rough: 0.5 });
  const glass = vm('plain', { rough: 0.12, metal: 0.6 });
  const win = (x, y, z, ry, ww = 0.95, hh = 1.2) => {
    b.at(x, y, z, ry);
    b.box(glass, 0, 0, 0.012, ww, hh, 0.02, '#1b242b');
    for (const s of [-1, 1]) b.box(P, (s * ww) / 2, 0, 0.03, 0.07, hh + 0.1, 0.07, '#efece3');
    for (const s of [-1, 0, 1]) b.box(P, 0, (s * hh) / 2, 0.03, ww + 0.05, 0.06, 0.07, '#efece3');
    b.box(P, 0, 0, 0.03, 0.045, hh, 0.06, '#efece3');
    b.box(vm('concrete', { tile: 1.5 }), 0, -hh / 2 - 0.09, 0.05, ww + 0.3, 0.12, 0.18, '#c4bfb2');
    b.pop();
  };
  const n = Math.max(2, Math.round(w / 2.7));
  for (const s of [1, -1])
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5 - n / 2) * (w / n);
      const mid = s > 0 && i === Math.floor(n / 2);
      if (h > 4) win(x, h - 1.15, (s * d) / 2, s > 0 ? 0 : PI, 0.85, 1.0);
      if (mid) {
        b.box(P, x, 1.05, d / 2 + 0.03, 1.0, 2.1, 0.07, door);
        b.box(P, x, 2.18, d / 2 + 0.08, 1.35, 0.14, 0.2, '#efece3');
      } else win(x, 1.45, (s * d) / 2, s > 0 ? 0 : PI);
    }
  const brick = vm('brick', { macro: 0.2 });
  for (const s of seed % 2 ? [1] : [1, -1]) {
    b.box(brick, s * (w / 2 - 0.55), h + rise + 0.25, 0, 0.85, 1.7, 0.7, '#c9b9ac');
    for (const z of [-0.17, 0.17])
      b.cyl(brick, s * (w / 2 - 0.55), h + rise + 1.25, z, 0.11, 0.09, 0.4, '#b06a4c', 10);
  }
}
/** A row of loose boxes: brick, half doors, a horse's name over each. */
function stables(b, n) {
  const w = n * 3.6;
  const B = vm('brick', { macro: 0.2, foot: 0.6 });
  const P = vm('paint', { rough: 0.55 });
  const wood = vm('planks', { macro: 0.15, local: true });
  b.box(B, 0, 1.45, 0, w, 2.9, 4.2, '#d3bfae', 'yY');
  gableEnds(b, B, w, 2.9, 4.2, 1.5, '#d3bfae');
  gable(b, vm('roof', { local: true, macro: 0.3 }), w, 2.9, 4.2, 1.5, 0.9, '#8a6a58');
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * 3.6;
    b.box(P, x, 1.75, 2.105, 1.3, 1.25, 0.02, '#0c0d0c');
    b.box(wood, x, 0.6, 2.15, 1.36, 1.2, 0.07, '#3f6a52');
    b.box(P, x, 1.2, 2.17, 1.4, 0.07, 0.1, '#e9e6dc');
    // the top half stands open against the wall
    b.at(x + 0.68, 1.78, 2.13, -0.2);
    b.box(wood, 0.66, 0, 0.05, 1.3, 1.08, 0.05, '#3f6a52');
    b.pop();
    b.box(P, x, 2.46, 2.14, 1.6, 0.13, 0.1, '#e9e6dc');
    for (const s of [-1, 1]) b.box(P, x + s * 0.72, 1.24, 2.14, 0.1, 2.48, 0.09, '#e9e6dc');
    b.box(B, x + 1.6, 1.45, 2.14, 0.3, 2.9, 0.12, '#c4ad9c');
  }
}
/** A white tent with a peak or two. */
function tent(b, w, d, peaks = 2, stripe = '#eeece4') {
  const F = vm('fabric', { side: true, tile: 0.7, rough: 0.8 });
  const [h, H] = [2.5, 4.7];
  const pw = w / peaks;
  for (let k = 0; k < peaks; k++) {
    const cx = (k + 0.5 - peaks / 2) * pw;
    const N = 8;
    const ring = (t) => {
      const e = 1 - t;
      const y = h + (H - h) * t ** 2.1;
      const o = [];
      for (let i = 0; i < 4; i++)
        for (let q = 0; q < 4; q++) {
          const [ax, az, bx2, bz] = [
            [-1, 1, 1, 1],
            [1, 1, 1, -1],
            [1, -1, -1, -1],
            [-1, -1, -1, 1],
          ][i];
          const f = q / 4;
          o.push([cx + (ax + (bx2 - ax) * f) * (pw / 2) * e, y, (az + (bz - az) * f) * (d / 2) * e]);
        }
      return o;
    };
    for (let i = 0; i < N; i++) {
      const [A, B] = [ring((i / N) ** 0.8 * 0.985), ring(((i + 1) / N) ** 0.8 * 0.985)];
      for (let q = 0; q < 16; q++) b.quad(F, A[q], A[(q + 1) % 16], B[(q + 1) % 16], B[q], '#f1efe8');
    }
    b.cyl(vm('paint', {}), cx, H + 0.5, 0, 0.04, 0.03, 1.4, '#d8d8d2', 6);
    flag(b, cx, H + 1.15, 0, 0.8, 0.8, 0.45, k % 2 ? '#8f1d1b' : '#1f4a3a');
  }
  for (const s of [-1, 1]) {
    for (let x = -w / 2; x < w / 2 - 0.1; x += 0.5) {
      const z = (s * d) / 2;
      b.quad(
        F,
        [x, h - 0.3, z],
        [x + 0.5, h - 0.3, z],
        [x + 0.5, h, z],
        [x, h, z],
        Math.round((x + w) * 2) % 2 ? stripe : '#8f2a26',
      );
    }
    for (let k = 0; k <= peaks; k++) {
      const x = -w / 2 + k * pw;
      b.cyl(vm('paint', {}), x, h / 2, (s * d) / 2, 0.045, 0.045, h, '#e6e6e0', 8);
      b.bar(
        vm('fabric', {}),
        [x, h, (s * d) / 2],
        [x + (k ? (k === peaks ? 1.2 : 0) : -1.2), 0, s * (d / 2 + 1.5)],
        0.012,
        '#d8d2c2',
        4,
      );
    }
  }
  // the back and one end closed
  b.quad(F, [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], [-w / 2, h, -d / 2], [w / 2, h, -d / 2], '#e4e1d8');
}
/** A dry-stone wall from a to b, following the ground. */
function dryWall(b, c, x0, z0, x1, z1, rnd) {
  const S = vm('stone', { macro: 0.3 });
  const l = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(l / 2.4));
  const ry = Math.atan2(x1 - x0, z1 - z0);
  let p = null;
  for (let i = 0; i <= n; i++) {
    const [x, z] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
    const near = c.nearestSample(x, z, 3);
    const gap = (near && near.dist < RAIL + 3) || c.distToStream(x, z).d < 6;
    const q = gap ? null : [x, c.ground(x, z), z];
    if (p && q) {
      b.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, ry, -Math.atan2(q[1] - p[1], l / n));
      const h = 1.15 + (rnd() - 0.5) * 0.12;
      const L = l / n + 0.06;
      b.quad(S, [0.3, -0.3, L / 2], [0.3, -0.3, -L / 2], [0.19, h, -L / 2], [0.19, h, L / 2], '#8d897c');
      b.quad(S, [-0.3, -0.3, -L / 2], [-0.3, -0.3, L / 2], [-0.19, h, L / 2], [-0.19, h, -L / 2], '#8d897c');
      for (let k = 0; k < (LOW ? 4 : 8); k++)
        b.geo(
          S,
          REAL.rock(5 + (k % 3), 6),
          '#837f73',
          (rnd() - 0.5) * 0.05,
          h - 0.06,
          -L / 2 + ((k + 0.5) * L) / (LOW ? 4 : 8),
          rnd() * 6,
          0,
          0,
          V(0.24, 0.2 + rnd() * 0.1, LOW ? 0.4 : 0.24),
        );
      b.pop();
    }
    p = q;
  }
}
/** A sheep, head down or up. */
function sheepGeo(graze) {
  const b = new Batch();
  const wool = vm('fabric', { rough: 1, local: true });
  const g = new THREE.SphereGeometry(1, LOW ? 12 : 20, LOW ? 8 : 14);
  const p = g.attributes.position;
  const v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k =
      1 +
      0.045 * Math.sin(v.x * 11 + v.y * 7) * Math.sin(v.y * 12 + 1) * Math.sin(v.z * 13 + 2) +
      0.03 * Math.sin(v.z * 23 + v.x * 19) * Math.sin(v.y * 21);
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y < 0 ? v.y * 0.85 : v.y, v.z);
  }
  g.computeVertexNormals();
  b.geo(wool, g, '#cfc8b8', 0, 0.62, 0, 0, 0, 0, V(0.27, 0.3, 0.5));
  const skin = vm('fabric', { rough: 0.9 });
  const [hy, hz, rx] = graze ? [0.2, 0.68, 0.9] : [0.86, 0.6, 0.35];
  b.geo(
    wool,
    g,
    '#c9c2b1',
    0,
    (hy + 0.66) / 2,
    (hz + 0.36) / 2,
    0,
    graze ? 0.9 : -0.8,
    0,
    V(0.14, 0.15, 0.24),
  );
  b.geo(
    skin,
    REAL.shape('ball12', () => new THREE.SphereGeometry(1, 12, 6)),
    '#2a2623',
    0,
    hy,
    hz,
    0,
    rx,
    0,
    V(0.075, 0.085, 0.15),
  );
  for (const s of [-1, 1]) {
    b.geo(
      skin,
      REAL.shape('ball12', () => new THREE.SphereGeometry(1, 12, 6)),
      '#2a2623',
      s * 0.1,
      hy + 0.04,
      hz - 0.08,
      0,
      0,
      s * -0.4,
      V(0.07, 0.022, 0.035),
    );
    for (const z of [-0.28, 0.28]) b.cyl(skin, s * 0.13, 0.18, z, 0.026, 0.035, 0.42, '#2a2623', 7);
  }
  g.dispose();
  return b.build();
}

/** Everything that stands beyond the rails. Returns what trees have to keep clear of. */
function country(scene, c, keep, spot) {
  const clear = []; // {x, z, r}
  const rnd = REAL.rng(23);
  const place = (s, d, turn, r, f, lift = 0) => {
    const p = spot(s, d);
    const b = new Batch();
    b.at(p.x, p.y + lift, p.z, p.yaw + turn);
    f(b, p);
    b.pop();
    const g = b.build({ keep });
    scene.add(g);
    clear.push({ x: p.x, z: p.z, r });
    return p;
  };
  // the yard behind and beside the stand
  place(-66, 47, -PI / 2, 17, (b) => stables(b, 6), -0.1);
  place(-52, 66, PI, 14, (b) => stables(b, 5), -0.1);
  place(34, 46, -PI / 2, 14, (b) => tent(b, 18, 8, 3));
  place(58, 42, -PI / 2, 10, (b) => tent(b, 9, 7, 1));
  place(
    18,
    68,
    -PI / 2,
    14,
    (b) =>
      cottage(b, 15, 7.5, { h: 5.4, rise: 3.2, wall: 'brick', color: '#d2bdae', roof: '#7c6258', seed: 2 }),
    -0.15,
  );
  // the judge's box, across the track from the stand
  place(-3, -(RAIL + 3.4), PI / 2, 5, (b) => {
    const [P, W] = [vm('paint', { rough: 0.5 }), vm('planks', { macro: 0.15 })];
    for (const x of [-1.2, 1.2]) for (const z of [-1, 1]) b.box(W, x, 1.4, z, 0.16, 3.2, 0.16, '#a89880');
    b.box(W, 0, 2.9, 0, 3, 0.14, 2.6, '#8f8270');
    b.box(W, 0, 3.45, 0, 2.9, 1.0, 2.5, '#e9e5da', 'yY');
    for (const x of [-1.38, 1.38])
      for (const z of [-1.18, 1.18]) b.box(P, x, 4.4, z, 0.1, 1.1, 0.1, '#f0eee6');
    b.at(0, 0, 0);
    gable(b, vm('roof', { local: true }), 3, 4.95, 2.6, 0.9, 0.35, '#5c6266');
    b.pop();
    for (let k = 0; k < 9; k++) b.box(W, 1.95 + k * 0.24, 2.75 - k * 0.33, 0.6, 0.26, 0.05, 0.9, '#9c8d78');
    b.cyl(P, 0, 6.6, 0, 0.035, 0.02, 2, '#eee', 8);
    flag(b, 0, 7.5, 0, 0.8, 1.1, 0.62, '#1f4a3a');
  });
  // farms further round
  place(
    150,
    60,
    -PI / 2,
    15,
    (b) => {
      cottage(b, 12, 7, { seed: 1 });
      b.at(17, 0, -3, 0.4);
      // a timber barn
      const W = vm('planks', { macro: 0.3 });
      b.box(W, 0, 2.6, 0, 14, 5.4, 9, '#5a3a2c', 'yY');
      gableEnds(b, W, 14, 5.3, 9, 3.4, '#5a3a2c');
      gable(b, vm('rust', { macro: 0.3, local: true }), 14, 5.3, 9, 3.4, 0.5, '#b0a49a');
      b.box(W, 0, 2, 4.52, 4.4, 4, 0.1, '#46291e');
      for (const s of [-1, 1])
        b.bar(vm('paint', {}), [s * 0.1, 0.2, 4.6], [s * 2.1, 3.8, 4.6], 0.05, '#e4dfd2');
      b.pop();
    },
    -0.2,
  );
  place(
    395,
    66,
    -PI / 2,
    14,
    (b) => cottage(b, 11, 6.5, { color: '#e4ddd0', wall: 'plaster', roof: '#74695c', door: '#7a2a22' }),
    -0.2,
  );
  place(
    640,
    58,
    -PI / 2,
    16,
    (b) => {
      cottage(b, 13, 7, { seed: 2, color: '#cfc7b6' });
      b.at(-15, 0, 2, 0.2);
      stables(b, 4);
      b.pop();
    },
    -0.2,
  );
  // round bales on a mown field
  {
    const b = new Batch();
    const S = vm('straw', { macro: 0.2, local: true });
    for (let k = 0; k < 16; k++) {
      const p = spot(480 + rnd() * 60, 46 + rnd() * 46);
      const near = c.nearestSample(p.x, p.z, 3);
      if (near && near.dist < RAIL + 5) continue;
      if (c.distToStream(p.x, p.z).d < 9) continue;
      const a = rnd() * 6;
      b.cyl(S, p.x, p.y + 0.72, p.z, 0.75, 0.75, 1.3, '#e8dcc0', 22, PI / 2, 0, a);
      clear.push({ x: p.x, z: p.z, r: 3 });
    }
    scene.add(b.build({ keep }));
  } // walls between the fields
  {
    for (const [s, d0, d1] of [
      [104, 32, 118],
      [240, 32, 130],
      [330, 32, 120],
      [560, 32, 128],
      [700, 32, 110],
    ]) {
      const b = new Batch();
      const [p, q] = [spot(s, -d0), spot(s, -d1)];
      const [u, v] = [spot(s, d0), spot(s, d1)];
      dryWall(b, c, u.x, u.z, v.x, v.z, rnd);
      dryWall(b, c, p.x, p.z, p.x + (q.x - p.x) * 0.5, p.z + (q.z - p.z) * 0.5, rnd);
      scene.add(b.build({ keep, cast: false }));
    }
  }
  // a plank bridge over the stream, for walkers
  {
    const L = c.water.line;
    let at = -1;
    for (let k = 30; k < L.length - 2 && at < 0; k++) {
      const near = c.nearestSample(L[k][0], L[k][1], 3);
      if (near && near.dist > RAIL + 7 && near.dist < RAIL + 16) at = k;
    }
    if (at > 0) {
      const [x, z, y] = L[at];
      const ry = Math.atan2(L[at + 1][0] - L[at - 1][0], L[at + 1][1] - L[at - 1][1]);
      const b = new Batch();
      const W = vm('planks', { macro: 0.2 });
      const w = vm('wood', { local: true, rough: 0.9 });
      b.at(x, y + 1.0, z, ry);
      const up = (k) => 0.55 * Math.cos((k / 9) * (PI / 2)) ** 1.2;
      for (let k = -9; k <= 9; k++)
        b.box(W, k * 0.62, up(k), 0, 0.58, 0.07, 1.9, k % 2 ? '#a8977e' : '#98876f');
      for (const s of [-1, 1]) {
        for (let k = -9; k < 9; k++) {
          b.bar(
            w,
            [k * 0.62, up(k) - 0.14, s * 0.85],
            [(k + 1) * 0.62, up(k + 1) - 0.14, s * 0.85],
            0.09,
            '#7d6c57',
            6,
          );
          b.bar(
            w,
            [k * 0.62, up(k) + 1, s * 0.92],
            [(k + 1) * 0.62, up(k + 1) + 1, s * 0.92],
            0.045,
            '#8d7b64',
            6,
          );
        }
        for (let k = -9; k <= 9; k += 3)
          b.box(w, k * 0.62, up(k) + 0.45, s * 0.92, 0.09, 1.15, 0.09, '#85745e');
      }
      b.pop();
      scene.add(b.build({ keep }));
      clear.push({ x, z, r: 8 });
    }
  }
  // sheep
  {
    const flock = [];
    for (const [s, d, n] of [
      [275, -62, 13],
      [590, 56, 14],
      [120, -58, 9],
    ])
      for (let k = 0; k < n; k++) {
        const p = spot(s + (rnd() - 0.5) * 34, d + (rnd() - 0.5) * 24);
        const near = c.nearestSample(p.x, p.z, 3);
        if (near && near.dist < RAIL + 3) continue;
        if (c.distToStream(p.x, p.z).d < 8 || clear.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 1))
          continue;
        flock.push({ ...p, a: rnd() * 6.28, s: 0.85 + rnd() * 0.3, g: rnd() < 0.72 });
        clear.push({ x: p.x, z: p.z, r: 2 });
      }
    const M = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const graze of [true, false]) {
      const list = flock.filter((f) => f.g === graze);
      if (!list.length) continue;
      for (const m of sheepGeo(graze).children) {
        keep(m.geometry);
        const im = new THREE.InstancedMesh(m.geometry, m.material, list.length);
        list.forEach((p, i) =>
          im.setMatrixAt(
            i,
            M.compose(V(p.x, p.y, p.z), q.setFromAxisAngle(V(0, 1, 0), p.a), V(p.s, p.s, p.s)),
          ),
        );
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        scene.add(im);
      }
    }
  }
  const st = spot(STAND.s, STAND.d + 5);
  for (const k of [-20, 0, 20]) {
    const p = spot(STAND.s + k, STAND.d + 5);
    clear.push({ x: p.x, z: p.z, r: 17 });
  }
  clear.push({ x: st.x, z: st.z, r: 20 });
  return clear;
}

/** Birds going over, low and slow. */
function birds(scene, keep) {
  const N = LOW ? 14 : 30;
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0.22, 0, 0, -0.16, -0.26, 0.03, 0.02, -0.62, 0, -0.14, 0.26, 0.03, 0.02, 0.62, 0, -0.14, 0, 0,
        -0.34, -0.06, 0, -0.14, 0.06, 0, -0.14,
      ],
      3,
    ),
  );
  g.setIndex([0, 1, 2, 2, 1, 3, 0, 4, 1, 4, 5, 1, 7, 8, 6]);
  g.computeVertexNormals();
  const ig = new THREE.InstancedBufferGeometry();
  ig.setAttribute('position', g.attributes.position);
  ig.setIndex(g.index);
  const r = REAL.rng(6);
  const a = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) a.set([(r() - 0.5) * 30, (r() - 0.5) * 9, (r() - 0.5) * 24, r() * 6.28], i * 4);
  ig.setAttribute('aB', new THREE.InstancedBufferAttribute(a, 4));
  ig.instanceCount = N;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: U.time },
    vertexShader: `attribute vec4 aB; uniform float t;
#include <fog_pars_vertex>
void main() {
  float k = t * 0.055 + floor( aB.w * 0.6 ) * 2.1; vec3 c = vec3( 20.0 + sin( k ) * 170.0, 38.0 + sin( k * 2.3 ) * 8.0, 95.0 + cos( k ) * 120.0 );
  vec2 d = vec2( cos( k ), - sin( k ) * 0.7 ); d = normalize( d );
  vec3 p = position; float w = abs( p.x ); float f = sin( t * 8.0 + aB.w * 5.0 ) * smoothstep( -0.4, 0.6, sin( t * 0.7 + aB.w ) );
  p.y += w * f * 0.9; p *= 0.85;
  vec3 q = vec3( p.x * d.y + p.z * d.x, p.y, - p.x * d.x + p.z * d.y );
  vec3 o = aB.xyz + vec3( sin( t * 0.6 + aB.w ), sin( t * 0.9 + aB.w * 2.0 ), cos( t * 0.5 + aB.w ) ) * 1.2;
  vec4 mvPosition = viewMatrix * vec4( c + o + q, 1.0 ); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
void main() { gl_FragColor = vec4( 0.022, 0.022, 0.026, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}`,
  });
  keep(ig);
  keep(m);
  const s = new THREE.Mesh(ig, m);
  s.frustumCulled = false;
  scene.add(s);
}

/** Bulrushes and reeds round the pond and along the stream. */
function reeds(scene, c, keep) {
  const rnd = REAL.rng(44);
  const spots = [];
  const rushes = [];
  const P = c.water.pond;
  for (let k = 0; k < (LOW ? 120 : 420); k++) {
    let [x, z] = [0, 0];
    if (k % 2) {
      const a = rnd() * 6.28;
      const r = P.r + (rnd() - 0.35) * 2.4;
      [x, z] = [P.x + Math.sin(a) * r, P.z + Math.cos(a) * r];
      if (Math.sin(a * 3 + 1) < -0.35) continue; // gaps where the animals come down to drink
    } else {
      const p = c.water.line[Math.floor(rnd() * c.water.line.length)];
      const w = (3.5 + rnd() * 2) * (rnd() < 0.5 ? 1 : -1);
      [x, z] = [p[0] + w, p[1] + w * 0.35 + (rnd() - 0.5) * 3];
      if (Math.sin(p[0] * 0.13 + p[1] * 0.09) < 0) continue;
    }
    const near = c.nearestSample(x, z, 3);
    if (near && near.dist < HALF + 5) continue;
    const d = c.distToStream(x, z).d;
    if (d > 6.2) continue;
    const y = c.ground(x, z);
    spots.push([x, y - 0.1, z, 0.8 + rnd() * 0.5]);
    if (rnd() < 0.5)
      rushes.push([
        x + (rnd() - 0.5) * 0.7,
        y,
        z + (rnd() - 0.5) * 0.7,
        1.3 + rnd() * 0.7,
        (rnd() - 0.5) * 0.16,
      ]);
  }
  scene.add(REAL.tufts(spots, { w: 1.0, h: 1.5, color: '#c9cf98', sway: 0.12 }));
  const b = new Batch();
  const m = vm('fabric', { rough: 1 });
  for (const [x, y, z, h, l] of rushes) {
    b.bar(m, [x, y - 0.1, z], [x + l, y + h, z + l * 0.6], 0.008, '#7d8a4c', 4);
    b.bar(
      m,
      [x + l * 0.8, y + h * 0.8, z + l * 0.48],
      [x + l * 0.95, y + h * 0.95, z + l * 0.57],
      0.024,
      '#4b2f1c',
      6,
    );
  }
  scene.add(b.build({ keep }));
}

export async function buildTrackside(scene, c, keep, step) {
  const spot = spotter(c);
  const clear = country(scene, c, keep, spot);
  await step(0.25);
  rails(scene, c, keep, spot);
  const fences = jumps(scene, c, keep);
  await step(0.5);
  finish(scene, c, keep, spot);
  const seats = stand(scene, c, keep, spot);
  await step(0.8);
  railbirds(scene, c, keep, spot);
  reeds(scene, c, keep);
  birds(scene, keep);
  return { clear, fences, seats };
}
