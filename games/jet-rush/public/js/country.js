// What stands in the country beside the track: woods, farms, a mountain village, cacti, a beach with its
// palms and boats, and a city at night whose windows have rooms behind them.
import { WALL_O, FADE1, FADE0, sm, clamp } from './land.js';
import { haze } from './air.js';
import { BRANDS } from './tex.js';
import { crowd } from './course.js';
/* global REAL */

const V3 = THREE.Vector3;
const PI = Math.PI;
const UP = new V3(0, 1, 0);

/* ================================ more kinds of tree ================================ */
const V = (x, y, z) => new V3(x, y, z);
const leafy = (map, color, sway) => {
  const m = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.8,
    vertexColors: true,
    envMapIntensity: 0.6,
  });
  if (color) m.color.copy(REAL.C(color));
  REAL.coverage(m);
  m.onBeforeCompile = (sh) => {
    REAL.softEdge(sh);
    REAL.thin(sh, 0.5);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `#include <normal_fragment_begin>
normal = normalize( vNormal );
{ vec3 e = normalize( vViewPosition ); float q = dot( normal, e ); if ( q < 0.3 ) normal = normalize( normal + e * ( 0.36 - q ) ); }
geometryNormal = normal;`,
    );
  };
  m.customProgramCacheKey = () => 'leafy';
  return REAL.patch(m, { sway });
};
let frondM = null;
const frondMat = () => {
  if (frondM) return frondM;
  // half a palm leaf: the rib along the bottom edge, leaflets hanging off it, dense and split at the tips
  const t = REAL.cutout(
    512,
    128,
    (g, w, h) => {
      const r = REAL.rng(12);
      g.lineCap = 'round';
      for (let i = 0; i < 74; i++) {
        const u = i / 74;
        const x = 8 + u * (w - 30);
        const l = h * (0.35 + 0.62 * Math.sin(PI * Math.min(1, u * 0.92 + 0.12)) ** 0.7) * (0.86 + r() * 0.2);
        const v = 0.62 + r() * 0.55;
        g.strokeStyle = `rgb(${Math.round((70 + r() * 36) * v)},${Math.round((104 + r() * 22) * v)},${Math.round(38 * v)})`;
        g.lineWidth = 4 - u * 1.6;
        g.beginPath();
        g.moveTo(x, h - 3);
        g.quadraticCurveTo(x + l * 0.2, h - l * 0.5, x + l * (0.42 + r() * 0.12), h - l);
        g.stroke();
      }
      g.strokeStyle = '#a9a05c';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, h - 2);
      g.lineTo(w - 20, h - 2);
      g.stroke();
    },
    [72, 98, 38],
  );
  return (frondM = leafy(t, null, 0.09));
};
function addTrees(low) {
  const T = REAL.TREES;
  T.palm = (b, rnd, { h = 8.5 + rnd() * 3.5, n = low ? 13 : 24 } = {}) => {
    const lean = 0.7 + rnd() * 1.7;
    const pts = [];
    const N = low ? 5 : 9;
    for (let k = 0; k <= N; k++) {
      const t = k / N;
      pts.push([lean * t * t, t * h - 0.2, 0, 0.27 - t * 0.11 + (k === 0 ? 0.16 : 0)]);
    }
    REAL.limb(b, REAL.vm('bark', { local: true, macro: 0.1 }), pts, '#b09c80', low ? 6 : 9, 2);
    const top = V(lean, h - 0.15, 0);
    const F = frondMat();
    const s = b.set(F);
    for (let i = 0; i < n; i++) {
      const old = i / n; // the lower ones hang
      const a = i * 2.39996 + rnd() * 0.4;
      const len = 3.5 + rnd() * 0.9;
      const lift = 1.05 - old * 1.5;
      const S = low ? 4 : 6;
      const out = V(Math.cos(a), 0, Math.sin(a));
      const side = V(-Math.sin(a), 0, Math.cos(a));
      const p = top.clone();
      const v = 0.75 + rnd() * 0.4 - old * 0.16;
      const c = new THREE.Color(v * (1 + old * 0.25), v, v * (1 - old * 0.3));
      const rows = [];
      for (let k = 0; k <= S; k++) {
        const t = k / S;
        const an = lift - t * t * (1.15 + old * 0.5);
        if (k) p.addScaledVector(out, (Math.cos(an) * len) / S).addScaledVector(UP, (Math.sin(an) * len) / S);
        rows.push([p.clone(), an, t]);
      }
      for (const f of [-1, 1]) {
        const base = s.pos.length / 3;
        for (const [q, an, t] of rows) {
          // each half falls away from the rib
          const wd = 0.8;
          const down = -0.42 - t * 0.25;
          const nn = V(
            -Math.sin(an) * out.x * 0.5 + side.x * f * 0.35,
            0.85,
            -Math.sin(an) * out.z * 0.5 + side.z * f * 0.35,
          ).normalize();
          b._v(s, q.x, q.y, q.z, nn.x, nn.y, nn.z, t, 0.0, c);
          b._v(s, q.x + side.x * f * wd, q.y + down, q.z + side.z * f * wd, nn.x, nn.y, nn.z, t, 1, c);
        }
        for (let k = 0; k < S; k++) {
          const e = base + k * 2;
          s.idx.push(e, e + 2, e + 1, e + 1, e + 2, e + 3);
        }
      }
    }
    for (let k = 0; k < 5; k++) {
      const a = k * 1.3;
      b.ball(
        REAL.vm('plain', { rough: 0.6 }),
        top.x + Math.cos(a) * 0.3,
        top.y - 0.25 - (k % 2) * 0.16,
        top.z + Math.sin(a) * 0.3,
        0.16,
        k % 2 ? '#6d6a2c' : '#5a4526',
        7,
      );
    }
  };
  // a spruce under snow: every bough carries its load
  T.snowfir = (b, rnd, { h = 10.5 + rnd() * 5, r = 2.2 + rnd() * 0.7 } = {}) => {
    const L = REAL.leafMat('needle');
    REAL.limb(
      b,
      REAL.vm('bark', { local: true, macro: 0.1 }),
      [
        [0, -0.3, 0, 0.27],
        [0, 1, 0, 0.19],
        [0, h * 0.6, 0, 0.1],
        [0, h, 0, 0.02],
      ],
      '#7d6c5e',
      low ? 5 : 7,
      2,
    );
    const step = low ? 0.86 : 0.58;
    for (let y = 1.1; y < h - 0.15; y += step) {
      const t = (y - 1.1) / (h - 1.1);
      const R = r * (1 - t) ** 0.85 + 0.2;
      const n = Math.max(4, Math.round((low ? 5 : 6.4) - t * 1.6));
      const o = rnd() * PI * 2;
      for (let i = 0; i < n; i++) {
        const a = o + (i / n) * PI * 2 + (rnd() - 0.5) * 0.5;
        const l = R * (0.84 + rnd() * 0.32);
        const out = V(Math.cos(a), -0.42 - rnd() * 0.2 + t * 0.55, Math.sin(a)).normalize();
        const side = V(-Math.sin(a), (rnd() - 0.5) * 0.5, Math.cos(a)).normalize();
        const p = V(0, y + (rnd() - 0.5) * 0.2, 0);
        const nn = V(out.x * 0.7, 0.72, out.z * 0.7).normalize();
        const v = 0.42 + t * 0.2 + rnd() * 0.2;
        REAL.card(
          b,
          L,
          p,
          out.clone().multiplyScalar(l),
          side.clone().multiplyScalar(l * 0.95),
          nn,
          new THREE.Color(v * 0.8, v * 0.95, v),
        );
        // the snow: the same bough a hand higher, white (the needles' own picture is dark, so it is lifted a lot)
        const w = 5.4 + rnd() * 2.2;
        if (rnd() < 0.86)
          REAL.card(
            b,
            L,
            p.clone().add(V(out.x * l * 0.1, 0.13, out.z * l * 0.1)),
            out.clone().multiplyScalar(l * 0.86),
            side.clone().multiplyScalar(l * 0.8),
            V(out.x * 0.35, 0.94, out.z * 0.35),
            new THREE.Color(w * 1.75, w, w * 2.7),
          );
      }
    }
    REAL.card(b, L, V(0, h - 0.7, 0), V(0, 1.2, 0), V(0.5, 0, 0), V(0, 1, 0.3), new THREE.Color(5, 3.4, 8));
  };
  // a dry, tangled shrub of the desert
  T.sage = (b, rnd, { r = 0.55 + rnd() * 0.4 } = {}) => {
    const L = REAL.leafMat('broad');
    const n = low ? 9 : 16;
    for (let i = 0; i < n; i++) {
      const t = Math.acos(1 - 1.1 * ((i + 0.5) / n));
      const p = i * 2.39996;
      const d = V(Math.sin(t) * Math.cos(p), Math.cos(t) * 0.7 + 0.1, Math.sin(t) * Math.sin(p));
      const c = d.clone().multiplyScalar(r * 0.55);
      const rt = V(rnd() - 0.5, 0.35 + rnd() * 0.4, rnd() - 0.5)
        .cross(d)
        .normalize();
      const u = V(0, 0, 0).crossVectors(d, rt).normalize();
      const v = 0.95 + rnd() * 0.6;
      REAL.card(
        b,
        L,
        c.addScaledVector(rt, -r * 0.6),
        rt.multiplyScalar(r * 1.25),
        u.multiplyScalar(r * 1.15),
        d
          .clone()
          .setY(d.y + 0.4)
          .normalize(),
        new THREE.Color(v * 1.25, v * 0.98, v * 1.7),
      );
    }
  };
  T.poplar = (b, rnd) =>
    T.oak(b, rnd, { h: 12.5 + rnd() * 3, r: 1.25 + rnd() * 0.25, bark: '#a59a86', full: 0.6, cards: 0.8 });
  T.jungle = (b, rnd) =>
    T.oak(b, rnd, { h: 8 + rnd() * 3, r: 3.1 + rnd() * 0.8, bark: '#8b7f6c', full: 0.5, cards: 0.8 });
}

/* ================================ where they grow ================================ */
/** Spots in a loose grid over the land near the road: want(x, z, wood, about) says how likely one is. */
function spots(ctx, step, want) {
  const { land, rnd, clearOf } = ctx;
  const { box } = land;
  const out = [];
  for (let z = box.z - box.half + 12; z < box.z + box.half - 12; z += step)
    for (let x = box.x - box.half + 12; x < box.x + box.half - 12; x += step) {
      const px = x + (rnd() - 0.5) * step * 0.9;
      const pz = z + (rnd() - 0.5) * step * 0.9;
      const k = rnd();
      const a = land.about(px, pz);
      if (a.d > FADE1 || (a.d < 26 && a.t < 14)) continue;
      const w = want(px, pz, land.wood(px, pz), a);
      if (k >= w || !clearOf(px, pz, 2.5)) continue;
      out.push({ x: px, z: pz, y: land.height(px, pz) - 0.12, d: a.d });
    }
  return out;
}
function plant(ctx, list, opts = {}) {
  if (!list.length) return;
  ctx.plants.push(() => grow(ctx, list, opts));
  grow(ctx, list, opts);
}
function grow(ctx, list, opts) {
  const { renderer, sun, hemi, scene, low } = ctx;
  const g = REAL.grove(renderer, list, {
    near: low ? 26 : 58,
    variants: low ? 2 : 3,
    sun,
    sky: hemi,
    environment: scene.environment,
    tile: low ? 128 : 256,
    sides: low ? 4 : 8,
    ...opts,
  });
  for (const m of g.children)
    if (m.material.isShaderMaterial) {
      haze(m.material, 'aAt - cameraPosition');
      m.userData.sunPicture = true;
      ctx.far = m;
    }
  scene.add(g);
  ctx.groves.push(g);
}
const instances = (ctx, geo, mat, list, o = {}) => {
  if (list.length) ctx.placeInst(geo, mat, list, { cell: 420, ...o });
};
/** Boulders lying about, half sunk in. */
function rocks(ctx, n, color, o = {}) {
  const { land, scatter, R } = ctx;
  const kinds = [[], [], []];
  scatter(n, o.min ?? 4, o.max ?? 210, 3, (x, z, r, k) => {
    const s = R(0.5, 1) ** 3 * (o.size || 5) + 0.5;
    kinds[k % 3].push({ x, z, r, s, sy: s * R(0.6, 1), y: land.height(x, z) - s * 0.12 });
  });
  const m = REAL.mat('rock', { color, macro: 0.2, tile: 2.8 });
  kinds.forEach((l, i) => instances(ctx, REAL.rock(i + 3, ctx.low ? 9 : 14), m, l, { shadow: true }));
}

/* ================================ houses ================================ */
/** A house with a gabled roof, its ridge along x. o: wall, color, roof, trim, snow, lit, chimney, door. */
function gable(b, w, h, d, o = {}) {
  const Wm = REAL.vm(o.wall || 'plaster', { foot: 0.6, macro: 0.2 });
  const T = REAL.vm('planks', { macro: 0.1 });
  const Rm = REAL.vm(o.roofKind || 'roof', { macro: 0.2 });
  const [X, Z] = [w / 2, d / 2];
  const rise = o.rise ?? d * 0.42;
  const c = o.color || '#ffffff';
  const quad = (...a) => b.quad(...a);
  b.box(Wm, 0, h / 2 - 1, 0, w, h + 2, d, c, 'Yy');
  for (const f of [-1, 1]) {
    // the triangle under the ridge
    const p = [
      [X * f, h, Z * f],
      [X * f, h, -Z * f],
      [X * f, h + rise, 0],
    ];
    quad(Wm, p[0], p[1], p[2], p[2], c);
  }
  const over = 0.55;
  const lift = (over * rise) / Z;
  const roof = (mat, up, ov, col) => {
    const e = ov;
    const y0 = h - (lift * e) / over + up;
    for (const f of [-1, 1]) {
      const [xa, xb] = [-(X + e) * f, (X + e) * f];
      quad(
        mat,
        [xa, y0, (Z + e) * f],
        [xb, y0, (Z + e) * f],
        [xb, h + rise + up, 0],
        [xa, h + rise + up, 0],
        col,
      );
      quad(
        mat,
        [xb, y0 - 0.16, (Z + e) * f],
        [xa, y0 - 0.16, (Z + e) * f],
        [xa, h + rise + up - 0.16, 0],
        [xb, h + rise + up - 0.16, 0],
        '#5c5045',
      );
      quad(
        mat,
        [xa, y0 - 0.2, (Z + e) * f],
        [xb, y0 - 0.2, (Z + e) * f],
        [xb, y0, (Z + e) * f],
        [xa, y0, (Z + e) * f],
        col,
      );
      for (const s of [-1, 1]) {
        const x = (X + e) * s;
        const a = [x, y0 - 0.22, (Z + e) * f];
        const q = [x, h + rise + up - 0.22, 0];
        const [A, Q] = s * f > 0 ? [a, q] : [q, a];
        quad(T, A, Q, [Q[0], Q[1] + 0.24, Q[2]], [A[0], A[1] + 0.24, A[2]], o.trim || '#e8e4da');
      }
    }
  };
  roof(Rm, 0.05, over, o.roof || '#8a4a34');
  if (o.snow) roof(REAL.vm('snow', { macro: 0.05 }), 0.42, over + 0.12, '#ffffff');
  // windows with frames, some with a light on
  const win = REAL.sheet('window', o.light ?? 0.8);
  const cell = (i) => {
    const [u, v] = [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 4];
    return [u + 0.004, v + 0.004, u + 0.246, v + 0.246];
  };
  const rnd = REAL.rng(Math.round(w * 13 + d * 7 + (o.seed || 0) * 31));
  if (!o.blind)
    for (const [f, L, off, turn] of [
      [1, w, Z, 0],
      [-1, w, Z, PI],
      [1, d, X, PI / 2],
      [-1, d, X, -PI / 2],
    ]) {
      b.at(0, 0, 0, turn);
      const n = Math.max(1, Math.floor(L / 2.9));
      for (let fl = 0; fl < Math.max(1, Math.floor(h / 2.7)); fl++)
        for (let i = 0; i < n; i++) {
          const x = -L / 2 + ((i + 0.5) * L) / n;
          const y = 0.95 + fl * 2.7;
          if (turn === 0 && fl === 0 && i === Math.floor(n / 2)) {
            b.box(T, x, 1.05, off + 0.03, 1.15, 2.2, 0.12, o.door || '#4a2f22', 'z');
            b.box(T, x, 2.2, off + 0.05, 1.4, 0.14, 0.16, o.trim || '#e8e4da', 'z');
            continue;
          }
          const k = rnd() < (o.lit ?? 0.3) ? 4 + (rnd() < 0.5 ? 1 : 0) : Math.floor(rnd() * 4);
          quad(
            win,
            [x - 0.55, y, off + 0.03],
            [x + 0.55, y, off + 0.03],
            [x + 0.55, y + 1.35, off + 0.03],
            [x - 0.55, y + 1.35, off + 0.03],
            null,
            cell(k),
          );
          b.box(T, x, y - 0.06, off + 0.06, 1.4, 0.12, 0.18, o.trim || '#e8e4da', 'z');
          b.box(T, x, y + 1.41, off + 0.04, 1.34, 0.12, 0.1, o.trim || '#e8e4da', 'z');
          for (const s of [-1, 1]) {
            b.box(T, x + s * 0.61, y + 0.68, off + 0.04, 0.12, 1.4, 0.1, o.trim || '#e8e4da', 'z');
            if (o.shutters) b.box(T, x + s * 0.92, y + 0.68, off + 0.03, 0.46, 1.4, 0.07, o.shutters, 'z');
          }
        }
      b.pop();
      void f;
    }
  if (o.chimney !== false) {
    const B = REAL.vm('brick', {});
    b.box(B, X * 0.45, h + rise * 0.75 + 0.6, Z * 0.2, 0.8, rise * 0.7 + 1.6, 0.8, '#ffffff', 'y');
    b.box(REAL.vm('concrete', {}), X * 0.45, h + rise * 1.1 + 1.45, Z * 0.2, 1, 0.14, 1, '#cfcac0');
  }
}
/** Level ground for a building: a stone plinth reaches down to the lowest corner. */
const footing = (land, x, z, w, d, ry) => {
  let lo = 1e9;
  let hi = -1e9;
  for (const [a, c] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const px = x + (a * w * Math.cos(ry) + c * d * Math.sin(ry)) / 2;
    const pz = z + (-a * w * Math.sin(ry) + c * d * Math.cos(ry)) / 2;
    const h = land.height(px, pz);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return [lo, hi];
};
/** Places for buildings: near the road but off it, level enough, with nothing else there. */
function plots(ctx, n, { min, max, size, slope = 3.2, above = -2.5 }) {
  const { path, rnd, land, circles, clearOf } = ctx;
  const { M, X, Z, SX, SZ, TX, TZ, TUN } = path;
  const out = [];
  for (let t = 0; t < n * 60 && out.length < n; t++) {
    const i = Math.floor(rnd() * M);
    if (TUN[i]) continue;
    const f = rnd() < 0.5 ? -1 : 1;
    const off = min + (max - min) * rnd();
    const x = X[i] + SX[i] * f * off;
    const z = Z[i] + SZ[i] * f * off;
    if (land.about(x, z).d < min - 4 || !clearOf(x, z, size)) continue;
    const ry = Math.atan2(-SX[i] * f, -SZ[i] * f) + (rnd() - 0.5) * 0.7;
    const [lo, hi] = footing(land, x, z, size * 1.3, size * 1.3, ry);
    if (hi - lo > slope || lo < above) continue;
    circles.push([x, z, size]);
    out.push({ x, z, y: hi, lo, ry });
  }
  (void TX, TZ);
  return out;
}

/* ================================ the five countries ================================ */
export function buildCountry(ctx) {
  addTrees(ctx.low);
  ({ trees: valley, buildings: city, pines: snow, cactus: canyon, palms: coast })[ctx.theme.props](ctx);
}
const finish = (ctx, b, o) => {
  const g = b.build(o);
  g.traverse((m) => (m.matrixAutoUpdate = false));
  ctx.group.add(g);
  return g;
};

function valley(ctx) {
  const { land, R, rnd, low, scatter, group } = ctx;
  const b = new REAL.Batch();
  const planks = REAL.vm('planks', { macro: 0.2 });
  const steel = REAL.vm('steel', { rough: 0.5 });
  /* farms: a house, a barn, a silo, things lying about */
  for (const [k, p] of plots(ctx, low ? 4 : 7, { min: 58, max: 130, size: 25 }).entries()) {
    b.at(p.x, p.y, p.z, p.ry);
    b.at(-11, 0, 2, 0.1);
    gable(b, 11, 5.4, 8, {
      color: ['#efe6d2', '#e6d3b4', '#f1ede4'][k % 3],
      roof: '#9b5038',
      shutters: ['#3f5d46', '#6b3430', '#33506b'][k % 3],
      lit: 0.45,
      seed: k,
    });
    b.pop();
    b.at(9, 0, -4, PI / 2 + 0.05);
    gable(b, 17, 5.2, 10.5, {
      wall: 'planks',
      color: k % 2 ? '#8a4632' : '#8b7458',
      roof: '#5b5650',
      trim: '#d8d2c4',
      blind: true,
      chimney: false,
      rise: 4.8,
      seed: k,
    });
    b.box(planks, 0, 2, 5.3, 4.4, 4, 0.14, '#6b3527', 'z');
    for (const s of [-1, 1]) b.bar(planks, [s * 2.1, 0.1, 5.42], [-s * 2.1, 3.9, 5.42], 0.09, '#d8d2c4', 4);
    b.pop();
    b.cyl(steel, 18, 4.4, 5, 2.1, 2.1, 9, '#b7bcbe', 20);
    b.ball(steel, 18, 8.9, 5, [2.1, 1.2, 2.1], '#c6cacc', 18);
    for (let q = 0; q < 7; q++) b.cyl(steel, 18, 0.6 + q * 1.3, 5, 2.14, 2.14, 0.08, '#8e9497', 20);
    for (let q = 0; q < 14; q++) {
      const a = -20 + q * 3;
      b.box(planks, a, 0.35, 12, 0.14, 1.7, 0.14, '#7d6b56');
      if (q < 13) for (const y of [0.45, 0.95]) b.box(planks, a + 1.5, y, 12, 3, 0.13, 0.05, '#8a7760');
    }
    b.box(REAL.vm('stone', {}), 0, -2.4, 0, 46, 4.4, 24, '#9c9384', 'y');
    b.box(REAL.vm('dirt', { matte: true }), 0, -0.2, 0, 46.2, 0.36, 24.2, '#a89878', 'y');
    b.pop();
  }
  /* a line of pylons striding across the country, wires hanging between them */
  {
    const { box } = land;
    const dir = new V3(0.94, 0, 0.34).normalize();
    const pts = [];
    for (let s = -1500; s <= 1500; s += 150) {
      const x = box.x + dir.x * s - dir.z * 210;
      const z = box.z + dir.z * s + dir.x * 210;
      const a = land.about(x, z);
      if (Math.abs(x - box.x) < box.half && Math.abs(z - box.z) < box.half && a.d < 34) continue;
      if (Math.abs(x - box.x) > box.half - 10 || Math.abs(z - box.z) > box.half - 10) continue;
      pts.push([x, land.height(x, z) - 1, z]);
    }
    const c = '#8f9698';
    const ry = Math.atan2(dir.x, dir.z);
    const H = 34;
    for (const [x, y, z] of pts) {
      b.at(x, y, z, ry);
      const half = (t) => 3.4 * (1 - t) ** 1.5 + 0.55;
      const lv = [0, 0.2, 0.38, 0.54, 0.68, 0.8, 0.9, 1];
      for (let k = 0; k < lv.length - 1; k++)
        for (let q = 0; q < 4; q++) {
          const co = (t, i) => {
            const h = half(t);
            return [
              [-h, t * H, -h],
              [h, t * H, -h],
              [h, t * H, h],
              [-h, t * H, h],
            ][i % 4];
          };
          b.bar(steel, co(lv[k], q), co(lv[k + 1], q), 0.12, c, 4);
          b.bar(steel, co(lv[k], q), co(lv[k + 1], q + 1), 0.06, c, 3);
          b.bar(steel, co(lv[k + 1], q), co(lv[k + 1], q + 1), 0.06, c, 3);
        }
      for (const [y1, l] of [
        [H * 0.68, 7],
        [H * 0.82, 5.6],
        [H * 0.95, 4.2],
      ])
        for (const f of [-1, 1]) {
          b.bar(steel, [0, y1 + 1.2, 0], [f * l, y1, 0], 0.09, c, 4);
          b.bar(steel, [0, y1 - 0.5, 0], [f * l, y1, 0], 0.09, c, 4);
          b.bar(REAL.vm('plain', { rough: 0.3 }), [f * l, y1, 0], [f * l, y1 - 1.6, 0], 0.11, '#5d4436', 6);
        }
      b.pop();
    }
    const wire = [];
    const right = new V3(dir.z, 0, -dir.x);
    for (let k = 1; k < pts.length; k++) {
      if (Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][2] - pts[k - 1][2]) > 320) continue;
      for (const [y1, l] of [
        [H * 0.68, 7],
        [H * 0.82, 5.6],
        [H * 0.95, 4.2],
      ])
        for (const f of [-1, 1]) {
          const at = (p) => new V3(p[0] + right.x * f * l, p[1] + y1 - 1.6, p[2] + right.z * f * l);
          const [A, B] = [at(pts[k - 1]), at(pts[k])];
          const S = 12;
          for (let q = 0; q < S; q++)
            for (const t of [q / S, (q + 1) / S]) {
              const p = A.clone().lerp(B, t);
              wire.push(p.x, p.y - 5.5 * 4 * t * (1 - t), p.z);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    const l = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ color: 0x1a1c1e, transparent: true, opacity: 0.55 }),
    );
    l.frustumCulled = false;
    group.add(l);
  }
  finish(ctx, b);
  /* hay in round bales on the cut fields */
  {
    const list = [];
    scatter(low ? 60 : 150, 14, 190, 3, (x, z, r) => {
      const y = land.height(x, z);
      if (land.wood(x, z) < 0.05 && y > -1.5 && y < 40) list.push({ x, z, r, s: 1, y: y + 0.72 });
    });
    const g = new THREE.CylinderGeometry(0.85, 0.85, 1.5, low ? 12 : 20).rotateZ(PI / 2);
    instances(ctx, g, REAL.mat('grass', { local: true, color: '#f7cf83', matte: true }), list);
  }
  cattle(ctx, low ? 14 : 34);
  rocks(ctx, low ? 50 : 120, '#a9a294', { size: 2.6 });
  /* the woods and hedges, single trees in the fields */
  const kinds = ['oak', 'oak', 'birch', 'oak', 'jungle'];
  const list = spots(ctx, low ? 11 : 7.6, (x, z, w, a) => (w > 0.35 ? 0.82 : a.d < 120 ? 0.012 : 0.006)).map(
    (p, i) => ({
      ...p,
      kind: rnd() < 0.05 && p.d < 90 ? 'poplar' : kinds[i % 5],
      s: R(0.75, 1.3) * (rnd() < 0.1 ? 1.25 : 1),
    }),
  );
  // poplars in a row along one stretch of the road
  const { path } = ctx;
  for (let s = path.L * 0.86; s < path.L * 0.97; s += 11) {
    const o = path.at(s, {});
    const [x, z] = [o.x + o.sx * (WALL_O + 10), o.z + o.sz * (WALL_O + 10)];
    if (ctx.clearOf(x, z, -6))
      list.push({ x, z, y: land.height(x, z) - 0.1, kind: 'poplar', s: R(0.95, 1.1) });
  }
  // warm evening greens, some of the crowns already turning
  plant(ctx, list, { opts: { oak: { full: 0.62 }, birch: { leaf: 'broad', full: 0.3 } } });
  const bushes = [];
  scatter(low ? 160 : 480, 3, 60, 1.5, (x, z, r) =>
    bushes.push({ kind: 'bush', x, z, y: land.height(x, z) - 0.1, s: R(0.6, 1.5), ry: r }),
  );
  plant(ctx, bushes, { near: low ? 20 : 40, variants: 2, sides: 4, tile: 64 });
}
/** Cows grazing: one shape, three coats. */
function cattle(ctx, n) {
  const { scatter, land, R } = ctx;
  const b = new REAL.Batch();
  const M = REAL.vm('plain', { rough: 0.85 });
  const ell = (x, y, z, a, c, d, col) => b.ball(M, x, y, z, [a, c, d], col, 12);
  const w = '#ffffff';
  ell(0, 1.02, 0, 0.36, 0.4, 0.86, w);
  ell(0, 1.1, 0.62, 0.3, 0.34, 0.36, w);
  ell(0, 0.98, -0.55, 0.36, 0.38, 0.42, w);
  b.bar(M, [0, 1.2, 0.75], [0, 0.85, 1.22], 0.17, w, 8);
  ell(0, 0.66, 1.4, 0.13, 0.15, 0.28, w);
  ell(0, 0.55, 1.6, 0.1, 0.1, 0.1, '#c79a86');
  for (const f of [-1, 1]) {
    ell(f * 0.22, 0.82, 1.26, 0.13, 0.05, 0.07, w);
    for (const z of [-0.62, 0.55]) {
      b.bar(M, [f * 0.2, 0.85, z], [f * 0.2, 0.45, z - 0.04], 0.1, w, 7);
      b.bar(M, [f * 0.2, 0.46, z - 0.04], [f * 0.2, 0, z], 0.06, '#d9cfc4', 6);
    }
  }
  b.bar(M, [0, 1.25, -0.92], [0, 0.6, -1.05], 0.025, '#8a7a6c', 5);
  ell(0, 0.6, -0.5, 0.17, 0.12, 0.17, '#d8a793');
  const parts = b.build().children;
  const list = [];
  const coats = ['#5a3826', '#e9e2d6', '#2b2422', '#8a5a38'].map((c) => REAL.C(c));
  let [hx, hz] = [0, 0];
  let left = 0;
  scatter(n * 3, 12, 110, 3, (x, z, r) => {
    if (list.length >= n) return;
    if (left-- <= 0) {
      [hx, hz] = [x, z];
      left = 7;
    }
    const px = hx + R(-14, 14);
    const pz = hz + R(-14, 14);
    const y = land.height(px, pz);
    if (land.about(px, pz).d < 25 || land.wood(px, pz) > 0.2 || y < -2) return;
    list.push({ x: px, z: pz, y: y - 0.03, r, s: R(0.92, 1.1), c: coats[Math.floor(R(0, 4))] });
  });
  for (const o of parts) instances(ctx, o.geometry, o.material, list, { cell: 700 });
}

function snow(ctx) {
  const { land, R, rnd, low, scatter } = ctx;
  const b = new REAL.Batch();
  const wood = REAL.vm('logs', { macro: 0.2 });
  const planks = REAL.vm('planks', { macro: 0.2 });
  const S = REAL.vm('snow', { macro: 0.05 });
  const smoke = [];
  for (const [k, p] of plots(ctx, low ? 8 : 15, { min: 38, max: 120, size: 13, slope: 4.5 }).entries()) {
    b.at(p.x, p.y, p.z, p.ry);
    const [w, h, d] = [R(8, 12), k % 3 ? 3.2 : 5.6, R(6.5, 8.5)];
    gable(b, w, h, d, {
      wall: 'logs',
      color: ['#a87d54', '#8f6844', '#b98f66'][k % 3],
      roof: '#4a4038',
      trim: '#6d4f36',
      snow: true,
      lit: 0.75,
      light: 2.2,
      shutters: k % 2 ? '#7d2d26' : null,
      seed: k,
      rise: d * 0.52,
    });
    b.box(REAL.vm('stone', {}), 0, -1.6, 0, w + 0.6, 3.6, d + 0.6, '#8f8c88', 'y');
    // a porch with stacked firewood
    b.box(planks, 0, 0.12, d / 2 + 1.1, w * 0.7, 0.16, 2.2, '#8a6a4a');
    for (const x of [-w * 0.33, w * 0.33]) b.box(wood, x, 1.3, d / 2 + 2, 0.18, 2.5, 0.18, '#7d5b3c');
    b.quad(
      planks,
      [-w * 0.38, 2.4, d / 2 + 2.4],
      [w * 0.38, 2.4, d / 2 + 2.4],
      [w * 0.38, 3, d / 2],
      [-w * 0.38, 3, d / 2],
      '#6d4f36',
    );
    b.quad(
      S,
      [-w * 0.4, 2.62, d / 2 + 2.5],
      [w * 0.4, 2.62, d / 2 + 2.5],
      [w * 0.4, 3.24, d / 2],
      [-w * 0.4, 3.24, d / 2],
      '#ffffff',
    );
    for (let q = 0; q < 18; q++)
      b.cyl(
        wood,
        w * 0.2 + (q % 6) * 0.2,
        0.36 + Math.floor(q / 6) * 0.19,
        d / 2 + 0.5,
        0.095,
        0.095,
        0.7,
        '#c29a6e',
        7,
        PI / 2,
      );
    b.pop();
    const v = new V3(w * 0.225, h + d * 0.52 + 2, d * 0.1).applyAxisAngle(UP, p.ry);
    smoke.push([p.x + v.x, p.y + v.y, p.z + v.z]);
  }
  /* a chair lift up the mountain */
  {
    const steel = REAL.vm('steel', { rough: 0.45 });
    const { path } = ctx;
    const o = path.at(path.L * 0.7, {});
    const f =
      land.height(o.x + o.sx * 190, o.z + o.sz * 190) > land.height(o.x - o.sx * 190, o.z - o.sz * 190)
        ? 1
        : -1;
    const ry = Math.atan2(o.sx * f, o.sz * f);
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const d = 34 + k * 46;
      const [x, z] = [o.x + o.sx * f * d, o.z + o.sz * f * d];
      if (land.about(x, z).d < 24) break;
      pts.push([x, land.height(x, z), z]);
      ctx.circles.push([x, z, 9]);
    }
    if (pts.length > 2) {
      const H = 11;
      pts.forEach(([x, y, z], k) => {
        b.at(x, y, z, ry);
        b.cyl(steel, 0, H / 2 - 0.5, 0, 0.36, 0.24, H + 1, '#d0d4d6', 12);
        b.box(steel, 0, H, 0, 5.4, 0.3, 0.4, '#c0392b');
        for (const s of [-1, 1])
          for (let q = -2; q <= 2; q++)
            b.cyl(steel, s * 2.6, H + 0.2, q * 0.45, 0.17, 0.17, 0.1, '#33383c', 10, 0, PI / 2);
        if (k === 0 || k === pts.length - 1) {
          b.box(planks, 0, 2, k ? 4 : -4, 7, 4, 5, '#8f6844');
          b.box(S, 0, 4.25, k ? 4 : -4, 7.8, 0.5, 5.8, '#ffffff');
          b.cyl(steel, 0, H + 0.4, 0, 2.6, 2.6, 0.2, '#3a4045', 24);
        }
        b.pop();
      });
      for (let k = 1; k < pts.length; k++)
        for (const s of [-1, 1]) {
          const off = new V3(s * 2.6, 0, 0).applyAxisAngle(UP, ry);
          const A = new V3(...pts[k - 1]).add(off).add(V(0, H + 0.36, 0));
          const B = new V3(...pts[k]).add(off).add(V(0, H + 0.36, 0));
          for (let q = 0; q < 6; q++) {
            const at = (t) =>
              A.clone()
                .lerp(B, t)
                .add(V(0, -1.3 * 4 * t * (1 - t), 0));
            b.bar(steel, at(q / 6).toArray(), at((q + 1) / 6).toArray(), 0.035, '#2c3033', 4);
          }
          for (const t of [0.22, 0.55, 0.86]) {
            const c = A.clone()
              .lerp(B, t)
              .add(V(0, -1.3 * 4 * t * (1 - t), 0));
            b.at(c.x, c.y, c.z, ry);
            b.bar(steel, [0, 0, 0], [0, -2.2, 0], 0.035, '#3a4045', 5);
            b.box(planks, 0, -2.6, 0.1, 1.7, 0.07, 0.5, '#b5482e');
            b.box(planks, 0, -2.25, -0.18, 1.7, 0.6, 0.06, '#b5482e');
            for (const e of [-0.85, 0.85]) b.bar(steel, [e, -2.6, 0.1], [e, -2.1, -0.16], 0.03, '#3a4045', 5);
            b.pop();
          }
        }
    }
  }
  /* banks the plough has thrown up along the road, and stakes that mark its edge */
  finish(ctx, b);
  const heaps = [];
  const stakes = [];
  const { path } = ctx;
  for (let s = 0; s < path.L; s += low ? 5 : 3.2)
    for (const f of [-1, 1]) {
      const i = path.idx(s + (f > 0 ? 1.4 : 0));
      if (path.TUN[i] || path.Y[i] > 0.25) continue;
      const lat = WALL_O + 1.9 + rnd() * 0.8;
      const [x, z] = [path.X[i] + path.SX[i] * f * lat, path.Z[i] + path.SZ[i] * f * lat];
      const q = R(1.6, 2.9);
      heaps.push({ x, z, y: path.Y[i] - 0.25, r: rnd() * 6, s: q, sy: q * R(0.55, 1.05) });
      if (heaps.length % 9 === 0)
        stakes.push({
          x: path.X[i] + path.SX[i] * f * (WALL_O + 0.95),
          z: path.Z[i] + path.SZ[i] * f * (WALL_O + 0.95),
          y: path.Y[i],
          r: 0,
          s: 1,
        });
    }
  instances(ctx, REAL.rock(9, low ? 8 : 12), REAL.mat('snow', { tile: 3 }), heaps, {
    cell: 300,
    shadow: true,
  });
  const sb = new REAL.Batch();
  for (let k = 0; k < 5; k++)
    sb.cyl(
      REAL.vm('plain', { rough: 0.6 }),
      0,
      0.3 + k * 0.6,
      0,
      0.05,
      0.05,
      0.6,
      k % 2 ? '#1c1d20' : '#e0572a',
      7,
    );
  instances(ctx, sb.build().children[0].geometry, REAL.vm('plain', { rough: 0.6 }).userData.into, stakes, {
    cell: 700,
  });
  rocks(ctx, low ? 50 : 130, '#c3c6cc', { size: 4 });
  const list = spots(ctx, low ? 9.5 : 6.6, (x, z, w, a) => (w > 0.35 ? 0.85 : a.d < 100 ? 0.035 : 0.012)).map(
    (p) => ({ ...p, kind: 'snowfir', s: R(0.6, 1.25) }),
  );
  plant(ctx, list, { variants: low ? 2 : 4 });
  ctx.smoke = smoke;
  void scatter;
}

function canyon(ctx) {
  const { land, R, rnd, low, scatter, group, path } = ctx;
  /* saguaros: pleated columns with arms that bend up at an elbow */
  const saguaro = (seed) => {
    const b = new REAL.Batch();
    const r = REAL.rng(seed);
    const M = REAL.vm('plain', { rough: 0.8 });
    const col = (pts, R0) => {
      const seg = low ? 12 : 22;
      const s = b.set(M);
      const base = s.pos.length / 3;
      const c = new THREE.Color();
      pts.forEach(([x, y, z, k], i) => {
        const a = pts[Math.max(0, i - 1)];
        const e = pts[Math.min(pts.length - 1, i + 1)];
        const t = V(e[0] - a[0], e[1] - a[1], e[2] - a[2]).normalize();
        const u = V(0, 0, 0)
          .crossVectors(t, V(0.13, 0, 1))
          .normalize();
        const v = V(0, 0, 0).crossVectors(t, u);
        for (let q = 0; q <= seg; q++) {
          const an = (q / seg) * PI * 2;
          const rib = q % 2 ? 0.8 : 1;
          const w = R0 * k * rib;
          const n = u.clone().multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an));
          c.copy(REAL.C(q % 2 ? '#3f5230' : '#8b9c66')).multiplyScalar(0.85 + r() * 0.2);
          b._v(
            s,
            x + n.x * w,
            y + n.y * w,
            z + n.z * w,
            n.x,
            n.y + (i === pts.length - 1 ? 1 : 0),
            n.z,
            0,
            0,
            c,
          );
        }
      });
      for (let i = 0; i < pts.length - 1; i++)
        for (let q = 0; q < seg; q++) {
          const a = base + i * (seg + 1) + q;
          s.idx.push(a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2);
        }
    };
    const h = 5 + r() * 3;
    col(
      [
        [0, -0.3, 0, 0.9],
        [0, h * 0.4, 0, 1],
        [0.05, h * 0.8, 0, 0.95],
        [0.05, h - 0.2, 0, 0.75],
        [0.05, h, 0, 0.42],
        [0.05, h + 0.08, 0, 0.05],
      ],
      0.42,
    );
    const arms = 1 + Math.floor(r() * 3);
    for (let k = 0; k < arms; k++) {
      const a = r() * 6.3;
      const y = h * (0.35 + r() * 0.25);
      const up = 1.2 + r() * 2;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const at = (d, dy, w) => [cx * d, y + dy, cz * d, w];
      col(
        [
          at(0.2, 0, 0.8),
          at(0.7, 0.02, 0.95),
          at(1.05, 0.22, 1),
          at(1.2, 0.6, 1),
          at(1.22, up, 0.95),
          at(1.22, up + 0.35, 0.6),
          at(1.22, up + 0.45, 0.05),
        ],
        0.28,
      );
    }
    return b.build().children[0];
  };
  const kinds = [saguaro(3), saguaro(8), saguaro(21)];
  const lists = [[], [], []];
  scatter(low ? 180 : 420, 5, 200, 3, (x, z, r, k) => {
    const y = land.height(x, z);
    if (y > 24 || y < -1.5) return;
    lists[k % 3].push({ x, z, y: y - 0.1, r, s: R(0.75, 1.4) });
  });
  kinds.forEach((o, i) => instances(ctx, o.geometry, o.material, lists[i], { cell: 380 }));
  /* sage and dead wood */
  const sage = spots(ctx, low ? 11 : 6.4, (x, z, w, a) => w * (a.d < 90 ? 0.62 : 0.36)).map((p) => ({
    ...p,
    kind: 'sage',
    s: R(0.8, 2.1),
  }));
  plant(ctx, sage, { near: low ? 22 : 42, sides: 4, tile: 64, variants: 3 });
  const dead = [];
  scatter(low ? 16 : 40, 6, 130, 3, (x, z, r) => {
    const y = land.height(x, z);
    if (y > -1.5 && y < 20) dead.push({ kind: 'dead', x, z, y: y - 0.1, ry: r, s: R(0.5, 0.9) });
  });
  plant(ctx, dead, { variants: 2 });
  rocks(ctx, low ? 170 : 420, '#c06a40', { size: 8, max: 230 });
  /* wooden poles along the way with a wire from one to the next, a water tower, a forgotten filling station */
  const b = new REAL.Batch();
  const tops = [];
  for (let s = path.L * 0.02; s < path.L * 0.98; s += 46) {
    const i = path.idx(s);
    const [x, z] = [path.X[i] - path.SX[i] * (WALL_O + 15), path.Z[i] - path.SZ[i] * (WALL_O + 15)];
    const y = land.height(x, z);
    const ok =
      !path.TUN[i] &&
      !path.TUN[path.idx(s + 30)] &&
      !path.TUN[path.idx(s - 30)] &&
      path.Y[i] < 0.3 &&
      y > -2 &&
      y < 16 &&
      ctx.clearOf(x, z, -13) &&
      land.about(x, z).d > 24;
    if (!ok) {
      tops.push(null);
      continue;
    }
    const ry = Math.atan2(path.TX[i], path.TZ[i]);
    REAL.props.powerPole(b, x, y - 0.4, z, ry, 9);
    tops.push([x, y + 8.4, z, Math.cos(ry), -Math.sin(ry)]);
  }
  const wire = [];
  for (let k = 1; k < tops.length; k++) {
    const [A, B] = [tops[k - 1], tops[k]];
    if (!A || !B) continue;
    for (const o of [-1, -0.45, 0.45, 1])
      for (let q = 0; q < 8; q++)
        for (const t of [q / 8, (q + 1) / 8])
          wire.push(
            A[0] + A[3] * o + (B[0] + B[3] * o - A[0] - A[3] * o) * t,
            A[1] + (B[1] - A[1]) * t - 0.9 * 4 * t * (1 - t),
            A[2] + A[4] * o + (B[2] + B[4] * o - A[2] - A[4] * o) * t,
          );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const l = new THREE.LineSegments(
    g,
    new THREE.LineBasicMaterial({ color: 0x1a1512, transparent: true, opacity: 0.6 }),
  );
  l.frustumCulled = false;
  group.add(l);
  for (const [k, p] of plots(ctx, low ? 3 : 5, { min: 40, max: 85, size: 17, slope: 3 }).entries()) {
    b.at(p.x, p.y, p.z, p.ry);
    b.box(REAL.vm('dirt', { matte: true }), 0, -1.4, 0, 27, 3, 20, '#b98f6c', 'y');
    if (k % 2 === 0) {
      gable(b, 12, 3.4, 7, {
        wall: 'planks',
        color: '#a58a6c',
        roof: '#7d5a44',
        roofKind: 'steel',
        trim: '#8a7258',
        lit: 0.1,
        seed: k,
        rise: 2,
      });
      b.box(REAL.vm('planks', {}), 0, 0.15, 5, 11, 0.2, 3, '#9b8264');
      b.quad(
        REAL.vm('steel', { rough: 0.8, side: true }),
        [-6, 2.7, 6.6],
        [6, 2.7, 6.6],
        [6, 3.4, 3.4],
        [-6, 3.4, 3.4],
        '#8a6a55',
      );
      for (const x of [-5.6, 0, 5.6]) b.box(REAL.vm('planks', {}), x, 1.4, 6.4, 0.16, 2.7, 0.16, '#8a7258');
      for (const x of [-3, 1.5]) {
        b.box(REAL.vm('plain', { rough: 0.5 }), x, 0.95, 9, 0.7, 1.7, 0.5, x > 0 ? '#a8392c' : '#d8d0bd');
        b.box(REAL.glowMat(1.2), x, 1.5, 9.26, 0.5, 0.34, 0.02, '#e8e4d2');
      }
    } else {
      REAL.waterTank(b, 0, 7, 0, 1.6);
      const St = REAL.vm('steel', { rough: 0.6 });
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        b.bar(St, [x * 2.4, -0.5, z * 2.4], [x * 1.4, 7.4, z * 1.4], 0.13, '#6d5a4c', 6);
        b.bar(St, [x * 2.4, 0.4, z * 2.4], [z * 1.7, 5, -x * 1.7], 0.05, '#6d5a4c', 4);
      }
      gable(b.at(7, 0, 2, 0.4), 5, 2.4, 4, {
        wall: 'planks',
        color: '#9c8468',
        roof: '#6d5a4c',
        roofKind: 'steel',
        chimney: false,
        seed: k,
        rise: 1.2,
      });
      b.pop();
    }
    b.pop();
  }
  finish(ctx, b);
  void rnd;
}

function coast(ctx) {
  const { land, R, rnd, low, scatter, path } = ctx;
  const b = new REAL.Batch();
  const planks = REAL.vm('planks', { macro: 0.2 });
  const cloth = REAL.vm('fabric', { side: true, tile: 0.7 });
  const pl = REAL.vm('plain', { rough: 0.4 });
  const steel = REAL.vm('steel', { rough: 0.4 });
  /* where the beach is: walk out from the road to the water */
  const shores = [];
  for (let s = 0; s < path.L; s += 9)
    for (const f of [-1, 1]) {
      const o = path.at(s, {});
      if (o.tun || o.y > 0.3) continue;
      for (let d = 30; d < 300; d += 4) {
        const [x, z] = [o.x + o.sx * f * d, o.z + o.sz * f * d];
        if (land.about(x, z).d < d - 6) break;
        if (land.height(x, z) < land.level + 0.15) {
          shores.push({ x, z, dx: o.sx * f, dz: o.sz * f, d });
          break;
        }
      }
    }
  /* umbrellas, loungers and people on the sand */
  const folk = [];
  const sit = [];
  for (const [k, p] of shores.entries()) {
    if (p.d > 170 || rnd() > (low ? 0.4 : 0.85)) continue;
    for (let q = 0; q < 2; q++) {
      const back = R(5, 15);
      const along = R(-4, 4);
      const [x, z] = [p.x - p.dx * back - p.dz * along, p.z - p.dz * back + p.dx * along];
      const y = land.height(x, z);
      if (y < land.level + 0.5 || y > 2.4 || land.about(x, z).d < 25) continue;
      const ry = Math.atan2(p.dx, p.dz);
      if (q === 0) {
        b.at(x, y - 0.1, z, ry, R(-0.12, 0.12), R(-0.12, 0.12));
        b.cyl(steel, 0, 1.2, 0, 0.03, 0.03, 2.5, '#e8e4da', 6);
        const cs = [
          ['#d8412f', '#f4efe4'],
          ['#2a78b8', '#f4efe4'],
          ['#e8a92c', '#f4efe4'],
          ['#2f9a7a', '#f4efe4'],
        ][k % 4];
        const N = 10;
        for (let i = 0; i < N; i++) {
          const [a, c] = [(i / N) * 6.2832, ((i + 1) / N) * 6.2832];
          b.quad(
            cloth,
            [Math.sin(a) * 1.5, 2.05, Math.cos(a) * 1.5],
            [Math.sin(c) * 1.5, 2.05, Math.cos(c) * 1.5],
            [0, 2.55, 0],
            [0, 2.55, 0],
            cs[i % 2],
          );
        }
        b.pop();
        for (const e of [-0.9, 0.9]) {
          b.at(x + Math.cos(ry) * e, y, z - Math.sin(ry) * e, ry);
          b.box(planks, 0, 0.3, 0.25, 0.62, 0.07, 1.3, '#efe8d8');
          b.at(0, 0.32, -0.4, 0, -0.75);
          b.box(planks, 0, 0, -0.33, 0.62, 0.07, 0.7, '#efe8d8');
          b.pop();
          b.box(cloth, 0, 0.35, 0.3, 0.5, 0.02, 1.1, cs[0]);
          b.pop();
          if (rnd() < 0.5) sit.push([x + Math.cos(ry) * e, y + 0.28, z - Math.sin(ry) * e, ry]);
        }
      } else if (rnd() < 0.7) folk.push([x, y - 0.02, z, rnd() * 6.3]);
    }
    if (rnd() < 0.12) folk.push([p.x + p.dx * 5, land.level - 0.6, p.z + p.dz * 5, rnd() * 6.3]);
  }
  /* huts with roofs of palm leaves, white houses, a long hotel */
  const thatch = REAL.vm('grass', { matte: true });
  for (const [k, p] of plots(ctx, low ? 9 : 18, {
    min: 34,
    max: 110,
    size: 11,
    slope: 3,
    above: 0.6,
  }).entries()) {
    b.at(p.x, p.y + 0.5, p.z, p.ry);
    b.box(REAL.vm('stone', {}), 0, -2, 0, 12.6, 4, 10, '#cfc4ae', 'y');
    if (k % 3) {
      gable(b, 9, 3, 6.5, {
        wall: 'planks',
        color: ['#e8dcc4', '#9fc4c0', '#e6b98a'][k % 3],
        roof: '#c9a56a',
        roofKind: 'grass',
        trim: '#f2ece0',
        shutters: '#3f7f86',
        lit: 0.1,
        chimney: false,
        seed: k,
        rise: 3.4,
      });
      b.box(planks, 0, 0.1, 4.6, 9, 0.16, 2.6, '#b09a78');
      for (const x of [-4.2, 4.2]) b.box(planks, x, 1.3, 5.7, 0.14, 2.6, 0.14, '#b09a78');
      b.quad(thatch, [-5, 2.5, 6.2], [5, 2.5, 6.2], [5, 3.3, 3.2], [-5, 3.3, 3.2], '#e0bd7c');
    } else {
      REAL.building(b, 12, k % 2 ? 9.6 : 6.6, 9, {
        style: 'plaster',
        color: ['#ffffff', '#f3e2c4', '#f0cdb8'][k % 3],
        seed: k + 4,
        lit: 0.05,
        tank: false,
      });
    }
    b.pop();
  }
  /* a lighthouse where the land ends */
  const far = shores.slice().sort((p, q) => q.d - p.d)[0];
  if (far) {
    const [x, z] = [far.x - far.dx * 14, far.z - far.dz * 14];
    const y = land.height(x, z) - 1;
    const W = REAL.vm('plaster', { foot: 0.5, macro: 0.15 });
    b.at(x, y, z);
    b.cyl(REAL.vm('stone', {}), 0, 0.6, 0, 5, 4.6, 3, '#b8ad98', 20);
    for (let k = 0; k < 6; k++)
      b.cyl(W, 0, 4.4 + k * 3.6, 0, 3 - k * 0.2, 2.8 - k * 0.2, 3.6, k % 2 ? '#c23a2c' : '#f6f2ea', 24);
    b.cyl(steel, 0, 24.2, 0, 2.7, 2.7, 0.3, '#2c3236', 24);
    b.cyl(REAL.vm('plain', { rough: 0.06, metal: 0.5 }), 0, 25.6, 0, 1.3, 1.3, 2.6, '#8fb0b8', 16);
    b.cyl(steel, 0, 27.6, 0, 1.6, 0.1, 1.5, '#a5301f', 18);
    for (let k = 0; k < 14; k++)
      b.bar(
        steel,
        [Math.sin(k * 0.449) * 2.6, 24.3, Math.cos(k * 0.449) * 2.6],
        [Math.sin(k * 0.449) * 2.6, 25.3, Math.cos(k * 0.449) * 2.6],
        0.03,
        '#2c3236',
        4,
      );
    b.pop();
  }
  /* boats: hulls drawn out of ribs, a cabin or a mast on top */
  const hull = (l, w, h, c, deck) => {
    const N = 12;
    const rib = (t) => {
      const q = Math.sin(PI * Math.min(1, 0.42 + t * 0.58)) ** 0.6 * (w / 2);
      const up = h * (1 + 0.55 * t * t);
      return [
        [0, -0.5, q * 0.15],
        [0, 0.1, q * 0.75],
        [0, up, q],
      ].map(([, y, x]) => [x, y, -l / 2 + t * l]);
    };
    for (let k = 0; k < N; k++) {
      const [A, B] = [rib(k / N), rib((k + 1) / N)];
      for (let j = 0; j < 2; j++) {
        const [p, q, r, s] = [A[j], B[j], B[j + 1], A[j + 1]];
        b.quad(pl, q, p, s, r, j ? c : '#8f2f26');
        const m = (v) => [-v[0], v[1], v[2]];
        b.quad(pl, m(p), m(q), m(r), m(s), j ? c : '#8f2f26');
      }
      const m = (v) => [-v[0], v[1] - 0.12, v[2]];
      const d = (v) => [v[0], v[1] - 0.12, v[2]];
      b.quad(planks, d(A[2]), m(A[2]), m(B[2]), d(B[2]), deck);
    }
    const S = rib(0);
    b.quad(
      pl,
      [-S[2][0], S[2][1], -l / 2],
      [S[2][0], S[2][1], -l / 2],
      [S[0][0], S[0][1], -l / 2],
      [-S[0][0], S[0][1], -l / 2],
      c,
    );
  };
  let boats = 0;
  for (let t = 0; t < 400 && boats < (low ? 8 : 20) && shores.length; t++) {
    const p = shores[Math.floor(rnd() * shores.length)];
    const out = R(22, 210);
    const [x, z] = [p.x + p.dx * out, p.z + p.dz * out];
    if (land.about(x, z).d < 60 || land.height(x, z) > land.level - 1.6 || !ctx.clearOf(x, z, 13)) continue;
    ctx.circles.push([x, z, 14]);
    b.at(x, land.level, z, rnd() * 6.3, 0, R(-0.04, 0.04));
    if (boats % 3 === 2) {
      hull(11, 3.6, 1.2, '#f6f4ee', '#c9a878');
      b.box(pl, 0, 1.75, -0.6, 2, 0.9, 3.6, '#f2efe8');
      b.box(REAL.vm('plain', { rough: 0.08, metal: 0.4 }), 0, 1.85, 0.4, 2.04, 0.4, 1.8, '#1f2c34');
      b.cyl(steel, 0, 7, 0.9, 0.09, 0.06, 13, '#d8dadb', 8);
      b.bar(steel, [0, 2.4, 0.9], [0, 2.6, -4.2], 0.06, '#d8dadb', 6);
      if (boats % 2) {
        const sail = REAL.vm('fabric', { side: true, tile: 1.4 });
        for (let k = 0; k < 6; k++) {
          const [a, c] = [k / 6, (k + 1) / 6];
          const at2 = (u, v) => [Math.sin(u * PI) * 0.7 * (1 - v), 2.7 + v * 10, 0.8 - u * (1 - v) * 4.8];
          for (let j = 0; j < 5; j++)
            b.quad(sail, at2(a, j / 5), at2(c, j / 5), at2(c, (j + 1) / 5), at2(a, (j + 1) / 5), '#fbf8f0');
        }
      }
    } else {
      const c = ['#2a6f98', '#f3efe6', '#c8482f', '#3f8f7a'][boats % 4];
      hull(boats % 2 ? 15 : 7, boats % 2 ? 4.4 : 2.3, boats % 2 ? 1.7 : 0.8, c, '#cbb08a');
      if (boats % 2) {
        b.box(pl, 0, 2.9, -0.8, 3, 1.9, 6, '#f6f4ee');
        b.box(REAL.vm('plain', { rough: 0.08, metal: 0.4 }), 0, 3.05, -0.6, 3.04, 0.8, 5.4, '#1b262d');
        b.box(pl, 0, 4.5, -1.4, 2.4, 1.1, 3.2, '#f6f4ee');
        b.box(steel, 0, 5.4, -1.6, 0.1, 1.6, 0.1, '#c9cdd0');
      }
    }
    b.pop();
    boats++;
  }
  /* a jetty */
  const j = shores.find((p) => p.d > 60 && p.d < 150);
  if (j) {
    b.at(j.x - j.dx * 6, land.level, j.z - j.dz * 6, Math.atan2(j.dx, j.dz));
    for (let k = 0; k < 22; k++) {
      b.box(planks, 0, 1.25, k * 2 + 1, 2.6, 0.1, 1.92, k % 2 ? '#b8a284' : '#ab9576');
      if (k % 2 === 0)
        for (const x of [-1.2, 1.2]) b.cyl(REAL.vm('wood', {}), x, -1.2, k * 2, 0.15, 0.15, 6, '#7d6b56', 8);
    }
    b.pop();
  }
  finish(ctx, b);
  if (folk.length) ctx.group.add(crowd(folk, { stand: true, seed: 11, low: true }));
  if (sit.length) ctx.group.add(crowd(sit, { stand: false, seed: 12, low: true }));
  rocks(ctx, low ? 60 : 160, '#cbbba0', { size: 5 });
  /* palms along the road and the beach, thick green on the hills */
  const list = spots(ctx, low ? 11 : 7.4, (x, z, w, a) =>
    w > 0.3 ? 0.8 : land.height(x, z) > land.level + 1.3 ? (a.d < 60 ? 0.07 : 0.045) : 0,
  ).map((p) => {
    const wood = land.wood(p.x, p.z) > 0.3 && p.y > 4;
    return { ...p, kind: wood && rnd() < 0.72 ? 'jungle' : 'palm', s: R(0.75, 1.15) };
  });
  for (let s = 30; s < path.L - 30; s += low ? 26 : 15) {
    const i = path.idx(s);
    if (path.TUN[i] || path.TUN[path.idx(s + 20)] || path.TUN[path.idx(s - 20)] || path.Y[i] > 0.25) continue;
    for (const f of [-1, 1]) {
      const lat = WALL_O + 3.6 + rnd() * 2;
      const [x, z] = [path.X[i] + path.SX[i] * f * lat, path.Z[i] + path.SZ[i] * f * lat];
      if (ctx.clearOf(x, z, -lat + 14))
        list.push({ x, z, y: land.height(x, z) - 0.1, kind: 'palm', s: R(0.85, 1.1), d: lat });
    }
  }
  plant(ctx, list);
  const bushes = [];
  scatter(low ? 160 : 420, 3, 70, 1.5, (x, z, r) => {
    const y = land.height(x, z);
    if (y > land.level + 1.6) bushes.push({ kind: 'bush', x, z, y: y - 0.1, s: R(0.7, 1.7), ry: r });
  });
  plant(ctx, bushes, { near: low ? 20 : 40, variants: 2, sides: 4, tile: 64 });
}

/* ================================ the city ================================ */
/** Walls of windows, each with a room behind it that shifts as you pass (no geometry: worked out per pixel). */
function towerMat(low) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aHouse; varying vec4 vHouse; varying vec2 vWall; varying vec3 vWn;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvHouse = aHouse; vWall = uv; vWn = normalize( mat3( modelMatrix ) * normal );',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vHouse; varying vec2 vWall; varying vec3 vWn; vec3 twGlow; float twGlass;',
      )
      .replace(
        '#include <map_fragment>',
        `
{
  twGlow = vec3( 0.0 ); twGlass = 0.0;
  // vHouse: a number of its own, width of a bay, height of a storey, how much of it is glass
  if ( vHouse.y > 0.1 ) {
    vec2 q = vWall / vHouse.yz; vec2 c = floor( q ), f = fract( q );
    vec2 aa = fwidth( q ); float far = smoothstep( 0.22, 0.75, max( aa.x, aa.y ) );
    vec2 fr = mix( vec2( 0.2, 0.2 ), vec2( 0.045, 0.07 ), vHouse.w );
    vec2 e = smoothstep( fr - aa, fr + aa, f ) * smoothstep( fr - aa, fr + aa, 1.0 - f );
    float glass = e.x * e.y;
    float r = rlHash( c + vHouse.x * 57.0 ), r2 = rlHash( c * 1.7 + vHouse.x * 31.0 + 3.3 ), fl = rlHash( vec2( c.y, vHouse.x * 11.0 ) );
    // whole floors of offices, single windows of flats
    float r3 = rlHash( c * 2.3 + vHouse.x * 17.0 + 9.1 );
    float on = step( mix( 0.74, 0.62, vHouse.w ), mix( r, fl, 0.62 * vHouse.w ) );
    vec3 tone = r2 < 0.62 ? vec3( 1.0, 0.54, 0.22 ) : r2 < 0.86 ? vec3( 1.0, 0.78, 0.5 ) : r2 < 0.95 ? vec3( 0.66, 0.82, 1.0 ) : vec3( 0.95, 0.42, 0.6 );
    float mean = 0.1 * ( 0.6 + 0.4 * vHouse.w );
    vec3 room = vec3( 0.0 );
    ${
      low
        ? 'room = tone * ( 0.35 + 0.5 * f.y );'
        : `{ // look into it: a box behind the glass
      vec3 V = normalize( vRlW - cameraPosition ); vec3 T = normalize( cross( vec3( 0.0, 1.0, 0.0 ), vWn ) );
      vec3 d = vec3( dot( V, T ), V.y, max( 0.03, - dot( V, vWn ) ) );
      vec3 size = vec3( vHouse.y, vHouse.z, 5.5 ); vec3 p = vec3( f * size.xy, 0.0 );
      vec3 t = vec3( ( d.x > 0.0 ? size.x - p.x : - p.x ) / ( abs( d.x ) < 0.001 ? 0.001 : d.x ), ( d.y > 0.0 ? size.y - p.y : - p.y ) / ( abs( d.y ) < 0.001 ? 0.001 : d.y ), size.z / d.z );
      float k = min( t.x, min( t.y, t.z ) ); vec3 h = p + d * k; vec3 hn = h / size;
      float lamp = 0.0;
      if ( k == t.y && d.y > 0.0 ) { vec2 g = abs( fract( hn.xz * vec2( 2.0, 2.0 ) ) - 0.5 ); lamp = smoothstep( 0.2, 0.12, max( g.x * 0.7, g.y ) ) * 3.0; }
      float shade = k == t.z ? 0.62 : k == t.x ? 0.44 : d.y > 0.0 ? 0.7 : 0.3;
      // things against the back wall: shelves, desks, people
      if ( k == t.z ) { float b = rlHash( floor( hn.xy * vec2( 7.0, 5.0 ) ) + r * 50.0 ); shade *= hn.y < 0.36 + 0.24 * r2 ? 0.35 + 0.5 * b : 0.9; }
      room = tone * ( shade * ( 1.0 - 0.4 * hn.z ) + lamp );
      // blinds, drawn down to where someone left them
      float bl = step( 0.55, r2 ) * step( 1.0 - fract( r * 7.0 ) * 0.8, f.y ); room = mix( room, tone * 0.3 * ( 0.7 + 0.3 * step( 0.5, fract( f.y * 22.0 ) ) ), bl );
    }`
    }
    room *= on * ( 0.16 + 1.15 * r3 * r3 );
    twGlow = mix( room * glass, tone * mean * 1.25, far ) * 0.95;
    twGlass = mix( glass, 0.6, far );
    diffuseColor.rgb *= mix( 1.0, 0.13, twGlass );
    diffuseColor.rgb *= 0.86 + 0.14 * smoothstep( 0.0, 0.02 + aa.y, f.y );
  }
}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.85, 0.07, twGlass );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = twGlass * 0.35;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += twGlow;');
  };
  m.customProgramCacheKey = () => `tower${low}`;
  return REAL.patch(m, {});
}
/** Signs: words in tubes of light, one picture. */
const WORDS = [
  'RAMEN',
  'HOTEL',
  'KARAOKE',
  'NEBULO',
  'BAR 88',
  'ARCADE',
  'CINEMA',
  'NOODLES',
  'JAZZ',
  'VOLTRA',
  'PIZZA',
  'CLUB',
  'TAXI',
  'SUSHI',
  'BOWLING',
  'RADIO',
];
const TUBES = ['#ff3f7f', '#39d0ff', '#ffb52e', '#7dff5a', '#ff5a2a', '#c86bff', '#ffe9b8', '#3f7dff'];
function neonSheet() {
  return REAL.canvas(1024, 1024, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 1024);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    WORDS.forEach((w, i) => {
      const x = (i % 2) * 512;
      const y = Math.floor(i / 2) * 128;
      const c = TUBES[i % TUBES.length];
      g.save();
      g.translate(x + 256, y + 64);
      let fs = 88;
      g.font = `900 ${fs}px "Exo 2", system-ui, sans-serif`;
      while (g.measureText(w).width > 430) g.font = `900 ${(fs -= 4)}px "Exo 2", system-ui, sans-serif`;
      g.shadowColor = c;
      g.shadowBlur = 26;
      g.strokeStyle = c;
      g.lineWidth = 7;
      g.strokeText(w, 0, 4);
      g.shadowBlur = 6;
      g.strokeStyle = '#fff';
      g.lineWidth = 2.4;
      g.strokeText(w, 0, 4);
      g.strokeStyle = c;
      g.lineWidth = 4;
      g.shadowBlur = 18;
      g.strokeRect(-240, -52, 480, 104);
      g.restore();
    });
  });
}
function city(ctx) {
  const { path, R, rnd, low, circles, clearOf, lamps, group, land } = ctx;
  const { L, X, Z, SX, SZ, TX, TZ, TUN, Y } = path;
  const B = new REAL.Batch();
  const conc = REAL.vm('concrete', { macro: 0.15 });
  const plain = REAL.vm('plain', { rough: 0.6 });
  const steel = REAL.vm('steel', { rough: 0.5 });
  const tower = towerMat(low);
  const T = { pos: [], nor: [], uv: [], col: [], house: [], idx: [] };
  const blinkers = [];
  /** A box of windows at (x, z), turned ry, from y0 to y1. */
  const box = (x, z, w, d, y0, y1, ry, h) => {
    const [cs, sn] = [Math.cos(ry), Math.sin(ry)];
    const P = (a, b) => [x + a * cs + b * sn, z - a * sn + b * cs];
    const c = REAL.C(h.color);
    const face = (a0, b0, a1, b1, nx, nz, len, off) => {
      const i = T.pos.length / 3;
      const [p, q] = [P(a0, b0), P(a1, b1)];
      T.pos.push(p[0], y0, p[1], q[0], y0, q[1], q[0], y1, q[1], p[0], y1, p[1]);
      const n = [nx * cs + nz * sn, 0, -nx * sn + nz * cs];
      T.nor.push(...n, ...n, ...n, ...n);
      // whole bays and storeys
      const u = Math.max(1, Math.round(len / h.bay)) * h.bay;
      const v = Math.max(1, Math.round((y1 - y0) / h.floor)) * h.floor;
      T.uv.push(off, 0, off + u, 0, off + u, v, off, v);
      for (let k = 0; k < 4; k++) {
        T.col.push(c.r, c.g, c.b);
        T.house.push(h.id, h.bay, h.floor, h.glass);
      }
      T.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    const [a, b] = [w / 2, d / 2];
    face(-a, b, a, b, 0, 1, w, 0);
    face(a, -b, -a, -b, 0, -1, w, 300 * h.bay);
    face(a, b, a, -b, 1, 0, d, 600 * h.bay);
    face(-a, -b, -a, b, -1, 0, d, 900 * h.bay);
  };
  const STY = [
    { color: '#6f6a66', bay: 1.7, floor: 3.5, glass: 0.95 },
    { color: '#8a7768', bay: 2.8, floor: 3.2, glass: 0.1 },
    { color: '#5d6672', bay: 1.5, floor: 3.6, glass: 1 },
    { color: '#95908a', bay: 2.4, floor: 3.2, glass: 0.35 },
    { color: '#7d5548', bay: 2.7, floor: 3.1, glass: 0.05 },
  ];
  const neon = new THREE.MeshBasicMaterial({
    map: neonSheet(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  neon.color.setScalar(1.9);
  ctx.neon = neon;
  const signs = new REAL.Batch();
  const word = (i) => {
    const [u, v] = [(i % 2) / 2, 1 - (Math.floor(i / 2) + 1) / 8];
    return [u + 0.004, v + 0.004, u + 0.496, v + 0.121];
  };
  let id = 0;
  const top = (x, z, w, d, y, ry) => {
    // roofs: a parapet, plant, a mast with its red light
    B.at(x, y, z, ry);
    B.quad(
      REAL.vm('concreteFloor', { macro: 0.2 }),
      [-w / 2, 0, d / 2],
      [w / 2, 0, d / 2],
      [w / 2, 0, -d / 2],
      [-w / 2, 0, -d / 2],
      '#5b5c60',
    );
    for (const [a, b, l, m] of [
      [0, d / 2, w, 0.4],
      [0, -d / 2, w, 0.4],
      [w / 2, 0, 0.4, d],
      [-w / 2, 0, 0.4, d],
    ])
      B.box(conc, a, 0.5, b, l, 1.1, m, '#77777b', 'y');
    if (y < 45) {
      REAL.acUnit(B, w * 0.2, 0, d * 0.1, 0.3, 1.5);
      REAL.acUnit(B, -w * 0.2, 0, -d * 0.15, 0, 1.5);
      if (rnd() < 0.4) REAL.waterTank(B, -w * 0.2, 0, d * 0.22, 1.2);
    } else B.box(conc, 0, 2.4, 0, w * 0.45, 4.8, d * 0.45, '#5f6064', 'y');
    B.pop();
    if (y > 58) {
      const h = R(8, 18);
      B.bar(steel, [x, y + 4, z], [x, y + 4 + h, z], 0.16, '#8a8f95', 6);
      blinkers.push([x, y + 4.4 + h, z]);
    }
  };
  const tall = (x, z, w, d, h, ry, front, base = 0) => {
    const s = STY[Math.floor(rnd() * STY.length)];
    const k = { ...s, id: (id++ * 0.317) % 1 };
    const G = front ? 5.2 : base;
    if (h > 52 && rnd() < 0.75) {
      // set back once or twice on the way up, as tall buildings are
      const a = Math.max(G + 9, h * R(0.32, 0.55));
      box(x, z, w, d, G, a, ry, k);
      top(x, z, w, d, a, ry);
      box(x, z, w * 0.76, d * 0.76, a, h, ry, k);
      top(x, z, w * 0.76, d * 0.76, h, ry);
    } else {
      box(x, z, w, d, G, h, ry, k);
      top(x, z, w, d, h, ry);
    }
    return k;
  };
  const row = (r) => {
    for (let s = 6, k = 0; s < L; k++) {
      const w = r ? R(22, 34) : R(17, 29);
      const step = w + (r ? 6 : R(0.6, 5));
      const i = path.idx(s + w / 2);
      for (const f of [-1, 1]) {
        const d = r ? R(20, 30) : R(16, 24);
        const off = WALL_O + (r ? R(46, 78) : 9.6) + d / 2;
        const x = X[i] + SX[i] * f * off;
        const z = Z[i] + SZ[i] * f * off;
        if (!clearOf(x, z, Math.max(w, d) * 0.56 - 2) || (TUN[i] && !r)) continue;
        if (land.about(x, z).d < WALL_O + 8.4 + d / 2) continue;
        const ry = Math.atan2(-SX[i] * f, -SZ[i] * f); // +z faces the road
        const h = r ? R(38, 128) : rnd() < 0.3 ? R(46, 92) : R(15, 40);
        const front = !r && Y[i] < 3;
        tall(x, z, w, d, h, ry, front);
        circles.push([x, z, Math.max(w, d) * 0.6]);
        if (!front) {
          B.at(x, 0, z, ry);
          B.box(conc, 0, 2.7, 0, w, 5.4, d, '#6b6a6c', 'yY');
          B.pop();
          continue;
        }
        // the street front: shops, and their signs above and out over the pavement
        B.at(x, 0, z, ry);
        B.box(conc, 0, 2.6, -0.4, w, 5.2, d - 0.8, '#5b5a5c', 'yYZ');
        B.at(0, 0, d / 2);
        REAL.wall(B, w, 5.2, {
          shop: 5.1,
          style: 'plaster',
          color: ['#7a726a', '#5a6068', '#83705f'][k % 3],
          rnd,
          lit: 0.62,
          shut: 0.16,
          light: 2.6,
          awning: !low,
        });
        B.pop();
        B.pop();
        const fx = X[i] + SX[i] * f * (WALL_O + 9.4);
        const fz = Z[i] + SZ[i] * f * (WALL_O + 9.4);
        lamps.push({ x: fx, z: fz, r: 11, power: 0.4, color: ['#ffcf9a', '#ff9ac0', '#9ad8ff'][k % 3] });
        const n = rnd() < 0.8 ? (rnd() < 0.5 ? 2 : 1) : 0;
        for (let q = 0; q < n; q++) {
          const wi = Math.floor(rnd() * 16);
          const c = TUBES[wi % TUBES.length];
          const up = Math.min(h - 3, R(7.5, 16));
          const side = rnd() < 0.5;
          signs.at(x, 0, z, ry);
          const a = R(-w * 0.36, w * 0.36);
          if (side) {
            // standing out from the wall, read by those who come along the road
            const l = R(4.6, 6.6);
            const z0 = d / 2 + 0.5;
            const uv = word(wi);
            signs.quad(
              neon,
              [a, up, z0 + (f > 0 ? l : 0)],
              [a, up, z0 + (f > 0 ? 0 : l)],
              [a, up + l / 4, z0 + (f > 0 ? 0 : l)],
              [a, up + l / 4, z0 + (f > 0 ? l : 0)],
              null,
              f > 0 ? uv : uv,
            );
            B.at(x, 0, z, ry);
            B.box(plain, a, up + l / 8, z0 + l / 2, 0.3, l / 4 + 0.3, l + 0.3, '#131417');
            B.box(steel, a, up + l / 8, z0 - 0.3, 0.12, 0.12, 0.9, '#33363a');
            B.pop();
            for (const e of [-0.17, 0.17]) {
              const flip = e < 0;
              const [p, r2] = flip ? [z0, z0 + l] : [z0 + l, z0];
              signs.quad(
                neon,
                [a + e, up, p],
                [a + e, up, r2],
                [a + e, up + l / 4, r2],
                [a + e, up + l / 4, p],
                null,
                uv,
              );
            }
          } else {
            const l = Math.min(w * 0.6, R(6, 11));
            signs.quad(
              neon,
              [a * 0.4 - l / 2, up, d / 2 + 0.22],
              [a * 0.4 + l / 2, up, d / 2 + 0.22],
              [a * 0.4 + l / 2, up + l / 4, d / 2 + 0.22],
              [a * 0.4 - l / 2, up + l / 4, d / 2 + 0.22],
              null,
              word(wi),
            );
            B.at(x, 0, z, ry);
            B.box(plain, a * 0.4, up + l / 8, d / 2 + 0.08, l + 0.2, l / 4 + 0.2, 0.2, '#131417', 'z');
            B.pop();
          }
          signs.pop();
          lamps.push({ x: fx - SX[i] * f * 2, z: fz - SZ[i] * f * 2, r: 13, power: 0.42, color: c });
        }
      }
      s += step;
    }
  };
  /* the ways under the ground run below blocks that carry towers of their own */
  for (const [a, e] of path.tunnels)
    for (let s = a + 14; s < e - 10; s += 34) {
      const o = path.at(s, {});
      const ry = Math.atan2(o.tx, o.tz);
      B.at(o.x, 0, o.z, ry);
      B.box(REAL.vm('concrete', { macro: 0.2 }), 0, 15.6, 0, 74, 1.6, 36, '#6d6c70');
      B.pop();
      for (const f of [-1, 1]) {
        B.at(o.x, 0, o.z, ry);
        B.box(conc, f * 28, 7.4, 0, 18, 15, 36, '#5c5b5e');
        B.pop();
        const x = o.x + o.sx * f * 23;
        const z = o.z + o.sz * f * 23;
        tall(x, z, 24, 22, R(42, 86), ry, false, 16.4); // (it stands on the slab, clear of the tube below)
        circles.push([x, z, 22]);
      }
    }
  row(0);
  row(1);
  // and on to the horizon
  for (let k = 0; k < (low ? 170 : 420); k++) {
    const a = rnd() * PI * 2;
    const d = land.box.half * R(0.72, 1.75);
    const x = land.box.x + Math.cos(a) * d;
    const z = land.box.z + Math.sin(a) * d;
    if (
      land.about(x, z).d < 90 &&
      Math.max(Math.abs(x - land.box.x), Math.abs(z - land.box.z)) < land.box.half
    )
      continue;
    const s = STY[Math.floor(rnd() * STY.length)];
    const [w, dd] = [R(20, 42), R(20, 42)];
    const mid = sm(1500, 700, d);
    const h = R(16, 50) + rnd() ** 3 * 190 * mid;
    box(x, z, w, dd, 0, h, rnd() * 0.3, {
      ...s,
      bay: s.bay * 1.6,
      floor: s.floor * 1.2,
      id: (id++ * 0.317) % 1,
    });
    B.at(x, h, z, 0);
    B.box(plain, 0, 0.2, 0, w * 0.96, 0.4, dd * 0.96, '#2c2d31', 'yxXzZ');
    B.pop();
    if (h > 120) blinkers.push([x, h + 2, z]);
  }
  /* on the pavements: trees in grates, bins, benches, people under the lights */
  const folk = [];
  const trees = [];
  const pave = REAL.vm('pavement', { local: true, macro: 0.2, wet: 0.6, puddles: 0.2 });
  ctx.pave = pave;
  for (let s = 8; s < L; s += 7) {
    const i = path.idx(s);
    if (TUN[i] || Y[i] > 0.25) continue;
    for (const f of [-1, 1]) {
      if (f > 0 && (s < 80 || s > L - 90)) void 0;
      const at = (lat) => [X[i] + SX[i] * f * lat, Z[i] + SZ[i] * f * lat];
      if (rnd() < (low ? 0.35 : 0.8)) {
        const [x, z] = at(WALL_O + R(1.8, 7.8));
        if (clearOf(x, z, -11)) folk.push([x, 0.08, z, rnd() * 6.3]);
      }
      if (Math.floor(s / 7) % 3 === 0) {
        const [x, z] = at(WALL_O + 2.6);
        if (clearOf(x, z, -11)) trees.push({ kind: 'birch', x, z, y: 0, s: R(0.75, 0.95), ry: rnd() * 6 });
      } else if (Math.floor(s / 7) % 9 === 1) {
        const [x, z] = at(WALL_O + 7.8);
        const ry = Math.atan2(-SX[i] * f, -SZ[i] * f);
        if (clearOf(x, z, -11))
          rnd() < 0.5 ? REAL.props.bench(B, x, 0.06, z, ry) : REAL.props.bin(B, x, 0.06, z);
      }
    }
  }
  finish(ctx, B, { cast: true });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(T.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(T.col, 3));
  g.setAttribute('aHouse', new THREE.Float32BufferAttribute(T.house, 4));
  g.setIndex(T.idx);
  const m = new THREE.Mesh(g, tower);
  m.castShadow = m.receiveShadow = true;
  m.name = 'towers';
  group.add(m);
  const sg = signs.build({ cast: false });
  sg.traverse((o) => {
    o.renderOrder = 2;
    o.name = 'neon';
  });
  group.add(sg);
  if (folk.length) group.add(crowd(folk, { stand: true, seed: 17, low: true }));
  plant(ctx, trees, { near: low ? 24 : 46 });
  ctx.blinkers = blinkers;
  (void TX, TZ, BRANDS, FADE0, clamp);
}
