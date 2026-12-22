// Everything that belongs to the race course itself: road, kerbs, barriers, tunnels, bridges, the start with
// its gantry, stands and garages, boards, marshals, flags, boost pads and coins.
import { HW, HOVER } from './data.js';
import { mergeGeos, tint, shape } from './geo.js';
import { WALL_O, BANK, sm, clamp } from './land.js';
import * as TX from './tex.js';
/* global REAL */

const V3 = THREE.Vector3;
const PI = Math.PI;
const UP = new V3(0, 1, 0);
export const SP = 12; // tunnel lights: one pair every SP metres
export const LIGHT_LAT = 7.5; // and this far either side of the middle
// Tunnel cross-section (lateral m, height m), left to right.
export const ARCH = [
  [-17.6, 0],
  [-17.6, 3.4],
  [-17.35, 5],
  [-16.6, 7.4],
  [-15.2, 9.3],
  [-13.1, 10.9],
  [-10.4, 12],
  [-7, 12.8],
  [-3.5, 13.15],
  [0, 13.25],
  [3.5, 13.15],
  [7, 12.8],
  [10.4, 12],
  [13.1, 10.9],
  [15.2, 9.3],
  [16.6, 7.4],
  [17.35, 5],
  [17.6, 3.4],
  [17.6, 0],
];

/** Shapes drawn out along the lap, joined into one mesh per material and stretch of road. */
export class Ribbons {
  constructor(path, parts = 12) {
    this.path = path;
    this.parts = parts;
    this.sets = new Map();
  }
  /**
   * pts: the cross-section [[lateral m, height m], ...] seen along the way (its left side is the outside).
   * o: keep(i), ul / vl: metres one picture covers across / along, along: the picture runs along the road
   * (1 or -1), color(i, k), round: smooth across, level(i): heights are measured from here (default the road),
   * step: use every n-th sample, extra(i, lat): four more numbers per corner (attribute aWay).
   */
  add(mat, pts, o = {}) {
    const { path, parts } = this;
    const { M, X, Y, Z, SX, SZ, ds } = path;
    const st = o.step || 2;
    const { ul = 1, vl = 1 } = o;
    const n = pts.length;
    const len = [0];
    for (let k = 1; k < n; k++)
      len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    const nor = [];
    for (let k = 0; k < n - 1; k++) {
      const dl = pts[k + 1][0] - pts[k][0];
      const dh = pts[k + 1][1] - pts[k][1];
      const l = Math.hypot(dl, dh) || 1;
      nor.push([-dh / l, dl / l]);
    }
    const nAt = (k, e) => {
      if (!o.round) return nor[k];
      const a = nor[Math.max(0, k + e - 1)];
      const b = nor[Math.min(n - 2, k + e)];
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
    const one = [1, 1, 1];
    for (let part = 0; part < parts; part++) {
      const i0 = Math.round((part * M) / parts / st) * st;
      const i1 = part === parts - 1 ? M : Math.round(((part + 1) * M) / parts / st) * st;
      const key = `${mat.uuid}|${part}`;
      let s = this.sets.get(key);
      if (!s) this.sets.set(key, (s = { mat, o, pos: [], nor: [], uv: [], col: [], way: [], idx: [] }));
      const rows = [];
      for (let i = i0; i < i1; i += st) rows.push(i);
      rows.push(i1);
      for (let k = 0; k < n - 1; k++) {
        let prev = -1;
        for (const i of rows) {
          const ok = !o.keep || o.keep(i % M);
          if (!ok) {
            prev = -1;
            continue;
          }
          const base = s.pos.length / 3;
          const y0 = o.level ? o.level(i) : Y[i];
          for (const e of [0, 1]) {
            const [lat, h] = pts[k + e];
            s.pos.push(X[i] + SX[i] * lat, y0 + h, Z[i] + SZ[i] * lat);
            const [a, b] = nAt(k, e);
            s.nor.push(SX[i] * a, b, SZ[i] * a);
            const u = len[k + e] / ul;
            const v = (i * ds) / vl;
            if (o.along) s.uv.push(v * o.along, u);
            else s.uv.push(u, v);
            const c = o.color ? o.color(i, k, e) : one;
            if (typeof c === 'number') s.col.push(c, c, c);
            else s.col.push(...c);
            if (o.extra) s.way.push(...o.extra(i, lat));
          }
          if (prev >= 0) s.idx.push(prev, prev + 1, base, prev + 1, base + 1, base);
          prev = base;
        }
      }
    }
    return this;
  }
  build(scene) {
    for (const { mat, o, pos, nor, uv, col, way, idx } of this.sets.values()) {
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      if (way.length) g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 4));
      g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = o.cast !== false && !mat.transparent;
      m.receiveShadow = o.receive !== false;
      m.matrixAutoUpdate = false;
      if (o.order) m.renderOrder = o.order;
      if (o.name) m.name = o.name;
      scene.add(m);
    }
    this.sets.clear();
  }
}

/* ================================ the road ================================ */
const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f * 2 });
/** What is painted, patched and spilt on 44 m of road: red the paint, green tar and patches, blue wear. */
function marksTex(low, lanes) {
  const [w, h] = low ? [512, 1024] : [1024, 2048];
  const rnd = REAL.rng(5);
  return REAL.canvas(
    w,
    h,
    (g) => {
      const kx = w / 22;
      const ky = h / 44;
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      // longer patches where the surface was laid again, their joints sealed with tar
      for (const [x, y, a, b] of [
        [2.2, 6, 5.4, 13],
        [12.5, 24, 4.6, 9],
        [15, 2, 3.2, 5],
        [5, 33, 6.6, 7],
      ]) {
        g.fillStyle = 'rgb(0,64,0)';
        g.fillRect(x * kx, y * ky, a * kx, b * ky);
        g.strokeStyle = 'rgb(0,150,0)';
        g.lineWidth = 0.07 * kx;
        g.strokeRect(x * kx, y * ky, a * kx, b * ky);
      }
      // the seam between two lanes of laying, sealed cracks wandering off it
      g.strokeStyle = 'rgb(0,120,0)';
      g.lineWidth = 0.05 * kx;
      for (const x of [7.4, 14.7]) {
        g.beginPath();
        for (let y = 0; y <= 44; y += 0.5) g.lineTo((x + Math.sin(y * 0.8 + x) * 0.04) * kx, y * ky);
        g.stroke();
      }
      for (let i = 0; i < 15; i++) {
        let x = rnd() * 22;
        let y = rnd() * 40 + 1;
        let a = rnd() * 6.3;
        g.lineWidth = (0.03 + rnd() * 0.05) * kx;
        g.beginPath();
        g.moveTo(x * kx, y * ky);
        for (let k = 0; k < 22; k++) {
          a += (rnd() - 0.5) * 0.9;
          x += Math.cos(a) * 0.22;
          y += Math.sin(a) * 0.22;
          g.lineTo(x * kx, y * ky);
        }
        g.stroke();
      }
      // drips and scorch marks
      for (let i = 0; i < 60; i++) {
        const r = 0.05 + rnd() ** 3 * 0.7;
        g.fillStyle = `rgba(0,0,${120 + Math.floor(rnd() * 120)},${0.3 + rnd() * 0.5})`;
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, r * kx, r * ky * (1 + rnd() * 3), 0, 0, 7);
        g.fill();
      }
      // paint: solid lines at the edges, broken ones between the lanes, worn through where they crumble
      g.fillStyle = '#f00';
      for (const x of [0.32, 21.4]) g.fillRect(x * kx, 0, 0.28 * kx, h);
      if (lanes)
        for (const x of [7.24, 14.56])
          for (const y of [2, 13, 24, 35]) g.fillRect(x * kx, y * ky, 0.2 * kx, 4.6 * ky);
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 2600; i++) {
        const x = [0.46, 21.54, 7.34, 14.66][i % 4] + (rnd() - 0.5) * 0.36;
        g.fillStyle = `rgba(0,0,0,${0.25 + rnd() * 0.6})`;
        const r = 0.012 + rnd() ** 4 * 0.13;
        g.beginPath();
        g.ellipse(x * kx, rnd() * h, r * kx, r * ky * 2, 0, 0, 7);
        g.fill();
      }
    },
    { srgb: false, repeat: true },
  );
}
/** Where a jet is driven, metres right of the middle: wide before a bend, tight in it. */
export function racingLine(path) {
  const { K, M, ds } = path;
  const out = new Float32Array(M + 1);
  const sum = new Float64Array(M * 3 + 1);
  for (let i = 0; i < M * 3; i++) sum[i + 1] = sum[i] + K[i % M];
  const mean = (i, w) => {
    const n = Math.round(w / ds);
    return (sum[i + M + n] - sum[i + M - n]) / (2 * n);
  };
  for (let i = 0; i <= M; i++) {
    const k = i % M;
    out[i] = clamp((mean(k, 35) * 1.9 - mean(k, 110) * 0.9) * 900, -7, 7);
  }
  return out;
}
export function roadMaterial({ low, look }) {
  const base = REAL.mat('asphalt', { local: true });
  const m = new THREE.MeshStandardMaterial({
    map: base.map,
    normalMap: base.normalMap,
    roughnessMap: base.roughnessMap,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: look.wet ? 1.15 : 0.8,
    ...po(-2),
  });
  const u = {
    rdMk: { value: marksTex(low, look.lanes !== false) },
    rdTone: { value: REAL.C(look.asphalt || '#ffffff') },
    rdDust: {
      value: new THREE.Vector4(...REAL.C(look.dust || '#8a8272').toArray(), look.dustAmount ?? 0.35),
    },
  };
  m.userData.marks = u.rdMk.value;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWay; varying vec4 vWay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = aWay;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vWay; uniform sampler2D rdMk; uniform vec3 rdTone; uniform vec4 rdDust; float rdP, rdS;',
      )
      .replace(
        '#include <map_fragment>',
        `
  vec3 rdA = texture2D( map, vUv ).rgb, rdB = texture2D( map, vUv.yx * 0.231 + 0.4 ).rgb;
  diffuseColor.rgb = mix( rdA, rdB, 0.35 ) * rdTone;
  vec4 rdM = texture2D( rdMk, vec2( vWay.x / 22.0 + 0.5, vWay.y / 44.0 ) );
  float rdN = rlNoise( vec2( vWay.x * 0.9, vWay.y * 0.05 ) ), rdN2 = rlNoise( vWay.xy * 0.045 );
  // darker where everyone flies, paler beside it
  float rdL = exp( - pow( ( vWay.x - vWay.z ) / 2.3, 2.0 ) );
  diffuseColor.rgb *= ( 1.06 - 0.34 * rdL * ( 0.6 + 0.6 * rdN ) ) * ( 0.84 + 0.32 * rdN2 );
  diffuseColor.rgb *= 1.0 - 0.62 * rdM.g;
  diffuseColor.rgb *= 1.0 - 0.4 * rdM.b * smoothstep( 0.35, 0.7, rlNoise( vWay.xy * vec2( 0.13, 0.021 ) + 4.0 ) );
  rdP = clamp( rdM.r * 1.25 - rdL * 0.18 - smoothstep( 0.5, 0.9, rlNoise( vWay.xy * vec2( 2.1, 0.35 ) ) ) * 0.4, 0.0, 1.0 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.68, 0.67, 0.63 ) * ( 0.75 + 0.9 * rdA.g ), rdP );
  // dust, sand or snow that has blown in from the sides
  rdS = smoothstep( 7.6, 11.2, abs( vWay.x ) + ( rlNoise( vWay.xy * vec2( 0.4, 0.09 ) ) - 0.5 ) * 6.0 ) * rdDust.a * ( 0.35 + 0.65 * rdN );
  diffuseColor.rgb = mix( diffuseColor.rgb, rdDust.rgb * ( 0.8 + 0.5 * rdA.g ), clamp( rdS, 0.0, 1.0 ) );
  /*map*/
`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor = clamp( roughnessFactor - rdP * 0.3 - rdM.g * 0.25 + rdS * 0.3, 0.04, 1.0 );`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
  { float k = ${look.wet ? 'max( 0.7, rlPud )' : '0.34 - 0.2 * clamp( rdS, 0.0, 1.0 )'}; material.specularColor *= k; material.specularF90 *= k; }`,
      );
  };
  m.customProgramCacheKey = () => `road${!!look.wet}`;
  return REAL.patch(m, { macro: 0.001, arm: true, wet: look.wet || 0, puddles: look.puddles || 0 });
}

/** A picture for a kerb: blocks of two colours, 1.5 m each, scuffed and rubbed. */
const kerbTex = (a, b) =>
  REAL.canvas(
    128,
    512,
    (g, w, h) => {
      const rnd = REAL.rng(8);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = k % 2 ? a : b;
        g.fillRect(0, (k * h) / 4, w, h / 4);
        g.fillStyle = 'rgba(0,0,0,.5)';
        g.fillRect(0, (k * h) / 4, w, 3);
      }
      // chips and scrapes, and dust that has settled along the foot
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(${rnd() < 0.6 ? '58,54,50' : '168,164,156'},${0.1 + rnd() * 0.35})`;
        const s = rnd() ** 4 * 9;
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, 0.8 + s * 0.6, 0.8 + s, rnd() * 3, 0, 7);
        g.fill();
      }
      const q = g.createLinearGradient(0, 0, w, 0);
      q.addColorStop(0, 'rgba(70,66,60,.42)');
      q.addColorStop(0.2, 'rgba(70,66,60,.08)');
      q.addColorStop(0.75, 'rgba(70,66,60,.05)');
      q.addColorStop(1, 'rgba(70,66,60,.5)');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
    },
    { repeat: true },
  );
const std = (p, o = {}) => REAL.patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...p }), o);

/** Three-beam steel guard rail: 4 m of it, with its posts, and the bumps to go with it. */
function railTex() {
  const [w, h] = [512, 256];
  const top = (y) => {
    // the three beams, each a W pressed out of sheet
    for (const c of [0.2, 0.5, 0.8]) {
      const t = (y / h - c) / 0.125;
      if (Math.abs(t) < 1) return 0.5 + 0.5 * Math.cos(t * PI * 2) * (1 - t * t * 0.3);
    }
    return -1;
  };
  const map = REAL.canvas(
    w,
    h,
    (g) => {
      const d = g.createImageData(w, h);
      const N = REAL.noise;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const t = top(y);
          const post = Math.abs(((x + 128) % 256) - 128) < 9;
          if (t < 0 && !post) continue;
          const n = N.at(N.cloud(), x, y) - 0.5;
          const s = N.at(N.streak(), x, y >> 1);
          let v = t < 0 ? 92 : 168 + t * 30 + n * 46 - s * 26;
          // a joint with its bolts every 4 m
          if (t >= 0 && x < 3) v *= 0.45;
          if (t >= 0 && x % 256 > 10 && x % 256 < 16 && t > 0.75) v *= 0.55;
          const rust = Math.max(0, n * 1.6 - 0.35 + s * 0.2);
          d.data[i] = v + rust * 40;
          d.data[i + 1] = v - rust * 30;
          d.data[i + 2] = v * 1.02 - rust * 70;
          d.data[i + 3] = 255;
        }
      g.putImageData(d, 0, 0);
    },
    { repeat: true },
  );
  const nrm = REAL.canvas(
    8,
    h,
    (g) => {
      for (let y = 0; y < h; y++) {
        const a = Math.max(0, top(y - 1));
        const b = Math.max(0, top(y + 1));
        const k = (b - a) * 9;
        const l = Math.hypot(k, 1);
        g.fillStyle = `rgb(128,${Math.round((k / l) * 0.5 * 255 + 128)},${Math.round((1 / l) * 127 + 128)})`;
        g.fillRect(0, y, 8, 1);
      }
    },
    { srgb: false, repeat: true },
  );
  return { map, normalMap: nrm };
}
/** Catch fence: posts, cables and mesh, 5 m of it. */
const fenceTex = () =>
  REAL.canvas(
    512,
    512,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(150,154,158,.62)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let k = -h; k < w + h; k += 16) {
        g.moveTo(k, 0);
        g.lineTo(k + h, h);
        g.moveTo(k, h);
        g.lineTo(k + h, 0);
      }
      g.stroke();
      g.strokeStyle = 'rgba(190,194,198,.95)';
      g.lineWidth = 4;
      for (const y of [10, h * 0.25, h * 0.5, h * 0.75, h - 6]) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      const q = g.createLinearGradient(0, 0, 16, 0);
      q.addColorStop(0, '#54585c');
      q.addColorStop(0.4, '#b4b8bb');
      q.addColorStop(1, '#4a4e52');
      g.fillStyle = q;
      g.fillRect(0, 0, 16, h);
    },
    { repeat: true },
  );
/** The brands' boards one behind another, for walls: each 12 m long. */
export function makeAds() {
  const atlas = TX.adAtlas();
  return atlas;
}

/* ================================ the course ================================ */
/** ctx: see world.js. Fills ctx.lamps, ctx.flags, ctx.circles; returns { startLights, coins, pads, fences }. */
export function buildCourse(ctx) {
  const { scene, path, land, look, low, night, city, rnd, R, group } = ctx;
  const { M, ds, L, X, Y, Z, SX, SZ, TX: TXa, TZ: TZa, TUN, K } = path;
  const ribbons = new Ribbons(path, low ? 10 : 14);
  const steel = REAL.vm('steel', { rough: 0.5 });
  const plain = REAL.vm('plain', { rough: 0.6 });
  const conc = REAL.vm('concrete', { macro: 0.14 });
  const concL = REAL.vm('concrete', { local: true, macro: 0.16 });
  const open = (i) => !TUN[i];
  const nearStart = (i, a, b) => {
    const s = i * ds;
    return s < b || s > L + a;
  };

  /* ---------- road, kerbs, run-off ---------- */
  const line = racingLine(path);
  const road = roadMaterial({ low, look });
  ctx.own.push(road.userData.marks);
  const cut = low ? [-HW, 0, HW] : [-HW, -HW / 2, 0, HW / 2, HW];
  ribbons.add(
    road,
    cut.map((x) => [x, 0.05]),
    { ul: 3.4, vl: 3.4, cast: false, name: 'road', extra: (i, lat) => [lat, i * ds, line[i], K[i % M]] },
  );
  const kerb = std({ map: kerbTex(...look.kerb), roughness: 0.62, ...po(-2) });
  // it climbs from the track to a rounded crest and falls back to the run-off
  for (const f of [-1, 1]) {
    const p = [
      [HW, 0.055],
      [HW + 0.25, 0.12],
      [HW + 0.8, 0.155],
      [HW + 1.6, 0.07],
    ].map(([a, h]) => [a * f, h]);
    ribbons.add(kerb, f > 0 ? p : p.reverse(), { ul: 1.7, vl: 6, cast: false, round: true });
  }
  const side = REAL.vm(look.side[0], {
    local: true,
    matte: look.side[0] !== 'asphalt',
    macro: 0.2,
    ...look.side[2],
  });
  const st = look.side[3] || 3;
  const inTube = look.side[1].map((c) => c * (look.dustAmount > 0.8 ? 0.3 : 0.55)); // (no sun, no fresh snow: only grime)
  for (const f of [-1, 1])
    ribbons.add(
      side,
      f > 0
        ? [
            [HW + 1.5, 0.045],
            [WALL_O + (city ? 0 : 0.9), 0.045],
          ]
        : [
            [-WALL_O - (city ? 0 : 0.9), 0.045],
            [-HW - 1.5, 0.045],
          ],
      { ul: st, vl: st, cast: false, color: (i) => (path.TUN[i % M] ? inTube : look.side[1]) },
    );

  /* ---------- barriers ---------- */
  const ads = makeAds();
  const adMat = std({
    map: ads.tex,
    roughness: 0.42,
    metalness: 0.05,
    emissive: night ? 0xffffff : 0x000000,
    emissiveMap: night ? ads.tex : null,
    emissiveIntensity: night ? 0.9 : 0,
    side: THREE.DoubleSide,
  });
  const wall = look.wall;
  const white = [0.92, 0.92, 0.9];
  // tyre-soft blocks line the outside of the tight bends
  const bend = new Int8Array(M + 1);
  for (let i = 0; i < M; i++)
    if (Math.abs(K[i]) > 1 / 170) for (let q = -20; q < 24; q++) bend[(i + q + M) % M] = K[i] > 0 ? -1 : 1;
  const soft = (f) => (i) => open(i) && bend[i] === f && Y[i] < 0.3;
  const hard = (f) => (i) => open(i) && !(bend[i] === f && Y[i] < 0.3);
  if (wall.kind === 'rail') {
    const t = railTex();
    const rail = std({
      ...t,
      metalness: 0.75,
      roughness: 0.48,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      normalScale: new THREE.Vector2(0.8, 0.8),
    });
    for (const f of [-1, 1])
      ribbons.add(
        rail,
        [
          [WALL_O * f, 0.12],
          [WALL_O * f, 1.24],
        ],
        { ul: 1.12, vl: 4, along: 1, keep: (i) => hard(f)(i) && Y[i] < 0.3 },
      );
  }
  const jersey = (f, top = 1.06) => {
    // the well-known foot: it lifts what slides into it
    const p = [
      [WALL_O + 0.02, 0],
      [WALL_O + 0.02, 0.1],
      [WALL_O + 0.2, 0.36],
      [WALL_O + 0.3, top],
      [WALL_O + 0.52, top],
      [WALL_O + 0.62, 0.36],
      [WALL_O + 0.8, 0],
    ].map(([a, h]) => [a * f, h]);
    return f > 0 ? p : p.reverse();
  };
  for (const f of [-1, 1]) {
    ribbons.add(concL, jersey(f), {
      ul: 3,
      vl: 3,
      keep: wall.kind === 'rail' ? (i) => hard(f)(i) && Y[i] >= 0.3 : hard(f),
      color: (i, k) => {
        // each piece is 6 m long with an open joint, some of them newer than others
        const q = (i * ds) / 6;
        const c = wall.color || [0.86, 0.84, 0.8];
        const a = (q % 1 < 0.05 ? 0.35 : 1) * (0.84 + 0.2 * REAL.hash(Math.floor(q), f + 3));
        const foot = k === 0 || k === 5 || (f < 0 && k === 5) ? 0.8 : 1;
        return c.map((v) => v * a * foot);
      },
    });
    // blocks of foam in a skin, in the colours of the kerbs, strapped together
    ribbons.add(
      std({ map: softTex(), roughness: 0.5 }),
      (f > 0
        ? [
            [WALL_O, 0.02],
            [WALL_O, 1.2],
            [WALL_O + 1.5, 1.2],
            [WALL_O + 1.5, 0],
          ]
        : [
            [-WALL_O - 1.5, 0],
            [-WALL_O - 1.5, 1.2],
            [-WALL_O, 1.2],
            [-WALL_O, 0.02],
          ]
      ).map((q) => q),
      {
        ul: 1.2,
        vl: 3,
        along: 1,
        keep: soft(f),
        color: (i) => (Math.floor((i * ds) / 4.5) % 2 ? look.soft[0] : look.soft[1]),
      },
    );
    if (wall.stripe)
      ribbons.add(
        plain,
        [
          [(WALL_O + 0.245) * f, 0.62],
          [(WALL_O + 0.275) * f, 0.86],
        ].sort((a, b) => (f > 0 ? a[1] - b[1] : b[1] - a[1])),
        { keep: hard(f), cast: false, color: () => wall.stripe },
      );
    if (wall.snow)
      ribbons.add(
        REAL.vm('snow', { local: true }),
        (f > 0
          ? [
              [WALL_O + 0.27, 1.04],
              [WALL_O + 0.31, 1.17],
              [WALL_O + 0.42, 1.22],
              [WALL_O + 0.55, 1.15],
              [WALL_O + 0.56, 1.03],
            ]
          : [
              [-WALL_O - 0.56, 1.03],
              [-WALL_O - 0.55, 1.15],
              [-WALL_O - 0.42, 1.22],
              [-WALL_O - 0.31, 1.17],
              [-WALL_O - 0.27, 1.04],
            ]
        ).map((q) => q),
        { ul: 2, vl: 2, round: true, keep: hard(f), cast: false },
      );
  }
  /* boards on the walls: down the start straight and where a corner opens */
  {
    const on = [];
    const free = (s) => {
      const i = path.idx(s);
      const j = path.idx(s + 12);
      return open(i) && open(j) && Y[i] < 0.3 && Y[j] < 0.3;
    };
    for (let s = 40, k = 0; s < L - 40; s += 12) {
      const run = s < 220 || s > L - 200 || Math.floor(s / 96) % 3 === 0;
      if (run && free(s)) on.push([s, k++]);
    }
    const b = new REAL.Batch();
    const o = {};
    const put = (s, row, f) => {
      const [u0, v0, u1, v1] = ads.rect(row);
      const n = 4;
      for (let q = 0; q < n; q++) {
        const c = [];
        for (const [t, y] of [
          [q / n, 0],
          [(q + 1) / n, 0],
          [(q + 1) / n, 1],
          [q / n, 1],
        ]) {
          path.at(s + 0.4 + t * 11.2, o);
          const lat = f * (WALL_O - 0.02 + (wall.kind === 'rail' ? 0 : y * 0.1));
          c.push([o.x + o.sx * lat, o.y + 0.2 + y * 0.92, o.z + o.sz * lat]);
        }
        const [a, e] = [u0 + ((u1 - u0) * q) / n, u0 + ((u1 - u0) * (q + 1)) / n];
        const [v2, v3] = [v0 + (v1 - v0) * 0.1, v1 - (v1 - v0) * 0.1];
        // (read from the road: along the way on the left, against it on the right)
        if (f < 0) b.quad(adMat, c[0], c[1], c[2], c[3], null, [a, v2, e, v3]);
        else b.quad(adMat, c[1], c[0], c[3], c[2], null, [u0 + u1 - e, v2, u0 + u1 - a, v3]);
      }
    };
    for (const [s, k] of on) {
      const i = path.idx(s + 6);
      if (bend[i] !== -1) put(s, (k * 3 + 1) % ads.rows, -1);
      if (bend[i] !== 1) put(s, (k * 5 + 4) % ads.rows, 1);
    }
    const g = b.build({ cast: false });
    g.traverse((m) => (m.matrixAutoUpdate = false));
    group.add(g);
  }
  /* catch fences where people stand behind them and outside the fast bends */
  const fence = std({
    map: fenceTex(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    metalness: 0.5,
    roughness: 0.5,
  });
  for (const f of [-1, 1])
    ribbons.add(
      fence,
      [
        [(WALL_O + 0.45) * f, 1.05],
        [(WALL_O + 0.45) * f, 3.6],
        [(WALL_O - 0.35) * f, 4.3],
      ],
      {
        ul: 3.6,
        vl: 5,
        along: 1,
        cast: false,
        order: 1,
        name: 'fence',
        keep: (i) =>
          open(i) &&
          (nearStart(i, -130, 120) || (city && Y[i] < 0.3) || (bend[i] === f && Math.abs(K[i]) > 1 / 130)),
      },
    );
  if (city) neonStrips(ribbons, { open });

  bridges(ctx, ribbons, { conc, concL, steel, plain });
  tunnels(ctx, ribbons, { conc, concL, steel, plain });
  ribbons.build(group);
  const start = startArea(ctx, { conc, steel, plain, ads, adMat });
  roadside(ctx, { conc, steel, plain, ads, adMat });
  const flagTime = flags(ctx);
  const extras = padsAndCoins(ctx);
  return { ...start, ...extras, flagTime, fence, road };
}

const softTex = () =>
  REAL.canvas(
    256,
    128,
    (g, w, h) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, 'rgba(255,255,255,.2)');
      q.addColorStop(1, 'rgba(0,0,0,.35)');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,.6)';
      for (const x of [0, 126]) g.fillRect(x, 0, 3, h);
      g.fillStyle = 'rgba(20,20,22,.8)';
      for (const y of [30, 92]) g.fillRect(0, y, w, 7);
      const rnd = REAL.rng(4);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(20,18,16,${rnd() * 0.25})`;
        g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 60, 1 + rnd() * 5);
      }
    },
    { repeat: true },
  );

function neonStrips(ribbons, { open }) {
  const glow = (hex) => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true });
    m.color.copy(REAL.C(hex, 5));
    return m;
  };
  for (const [f, hex] of [
    [-1, '#ff3f9a'],
    [1, '#35c8ff'],
  ])
    ribbons.add(
      glow(hex),
      [
        [(WALL_O + 0.28) * f, 0.92],
        [(WALL_O + 0.29) * f, 1.0],
      ].sort((a, b) => (f > 0 ? a[1] - b[1] : b[1] - a[1])),
      { keep: open, cast: false, receive: false },
    );
}

/* ================================ bridges ================================ */
function bridges(ctx, ribbons, { conc, concL, steel }) {
  const { path, land, look, group, city } = ctx;
  const { ds, L, X, Y, Z, SX, SZ, TX: TXa, TZ: TZa } = path;
  if (!path.elev.length) return;
  const on = (i) => land.onPiers[i];
  const tone = look.deck || [0.86, 0.84, 0.8];
  const W = WALL_O + 0.95;
  // the deck: a slab on a deep box, with a lip that keeps the rain off its sides
  ribbons.add(
    concL,
    [
      [W - 0.5, 0.0],
      [W, 0.0],
      [W, -0.55],
      [W - 1.4, -0.72],
      [8.6, -1.05],
      [7.4, -3.0],
      [-7.4, -3.0],
      [-8.6, -1.05],
      [-W + 1.4, -0.72],
      [-W, -0.55],
      [-W, 0.0],
      [-W + 0.5, 0.0],
    ],
    { ul: 3, vl: 3, keep: on, color: (i, k) => tone.map((c) => c * (k > 2 && k < 8 ? 0.8 : 1)) },
  );
  const b = new REAL.Batch();
  const o = {};
  const stone = REAL.vm('stone', { macro: 0.22 });
  for (const [a, e] of path.elev) {
    const [s0, s1] = [a - BANK, e + BANK];
    // where the bank ends, a wall holds it back
    for (const [s, f] of [
      [s0, 1],
      [s1, -1],
    ]) {
      path.at(s, o);
      const ry = Math.atan2(o.tx, o.tz);
      b.at(o.x, 0, o.z, ry);
      const top = o.y - 0.1;
      const foot = Math.min(land.height(o.x + o.tx * 8 * f, o.z + o.tz * 8 * f), 0) - 4;
      b.box(
        look.arches ? stone : conc,
        0,
        (top + foot) / 2,
        f * 1.2,
        W * 2 + 3,
        top - foot,
        4.4,
        look.pier || '#bdb8ae',
      );
      for (const q of [-1, 1])
        b.box(
          look.arches ? stone : conc,
          q * (W + 0.7),
          top - 1.4,
          -f * 5,
          1.2,
          5,
          11,
          look.pier || '#bdb8ae',
        );
      b.pop();
    }
    const len = s1 - s0;
    if (look.arches) {
      // a viaduct: round arches from pier to pier, faced with stone
      const n = Math.max(4, Math.round(len / 24));
      const wide = 7.6;
      const step = len / n;
      for (let k = 0; k < n; k++) {
        const s = s0 + k * step;
        if (k) {
          path.at(s, o);
          const g = land.height(o.x, o.z);
          const top = o.y - 3;
          b.at(o.x, 0, o.z, Math.atan2(o.tx, o.tz));
          b.box(stone, 0, (top + g - 5) / 2, 0, wide * 2 + 1.4, top - g + 5, 4.2, look.pier);
          b.box(stone, 0, g + 0.4, 0, wide * 2 + 3, 4, 6, look.pier);
          b.box(stone, 0, top - 5.2, 0, wide * 2 + 2, 0.5, 5, look.pier);
          b.pop();
        }
        // the arch itself, in short pieces
        const Q = 12;
        const rise = Math.min(step * 0.42, 9);
        const at = (t) => {
          path.at(s + t * step, o);
          const u = (t - 0.5) * 2;
          const low = o.y - 3.6 - rise * (1 - Math.sqrt(Math.max(0, 1 - u * u * 0.97)));
          return { x: o.x, z: o.z, sx: o.sx, sz: o.sz, top: o.y - 2.9, low };
        };
        for (let q = 0; q < Q; q++) {
          const p = at(q / Q);
          const r = at((q + 1) / Q);
          const c = (v, lat, y) => [v.x + v.sx * lat, y, v.z + v.sz * lat];
          b.quad(
            stone,
            c(r, wide, r.low),
            c(p, wide, p.low),
            c(p, wide, p.top),
            c(r, wide, r.top),
            look.pier,
          );
          b.quad(
            stone,
            c(p, -wide, p.low),
            c(r, -wide, r.low),
            c(r, -wide, r.top),
            c(p, -wide, p.top),
            look.pier,
          );
          b.quad(
            stone,
            c(p, wide, p.low),
            c(r, wide, r.low),
            c(r, -wide, r.low),
            c(p, -wide, p.low),
            '#8d877c',
          );
        }
      }
    } else if (look.arch) {
      // a steel arch from wall to wall of the gorge, the road standing on it
      const span = Math.min(len - 6, 190);
      const m = (s0 + s1) / 2;
      const c = look.steel || '#7d3a26';
      const N = 26;
      const pt = (t, lat) => {
        path.at(m + (t - 0.5) * span, o);
        const u = (t - 0.5) * 2;
        return [o.x + o.sx * lat, o.y - 3.4 - 27 * u * u, o.z + o.sz * lat];
      };
      for (const lat of [-6.4, 6.4]) {
        for (let k = 0; k < N; k++) {
          const p = pt(k / N, lat);
          const q = pt((k + 1) / N, lat);
          b.bar(steel, p, q, 0.62, c, 8);
          const p2 = [p[0], p[1] - 3.2 - 2 * Math.abs(k / N - 0.5), p[2]];
          const q2 = [q[0], q[1] - 3.2 - 2 * Math.abs((k + 1) / N - 0.5), q[2]];
          b.bar(steel, p2, q2, 0.55, c, 8);
          b.bar(steel, p, p2, 0.26, c, 6);
          b.bar(steel, k % 2 ? p : p2, k % 2 ? q2 : q, 0.24, c, 6);
          path.at(m + (k / N - 0.5) * span, o);
          if (k % 2 === 0 && o.y - 3 - p[1] > 1.2) b.bar(steel, p, [p[0], o.y - 2.9, p[2]], 0.4, c, 8);
        }
      }
      for (let k = 0; k <= N; k += 1) {
        const p = pt(k / N, -6.4);
        const q = pt(k / N, 6.4);
        b.bar(steel, p, q, 0.22, c, 6);
        if (k < N) b.bar(steel, p, pt((k + 1) / N, 6.4), 0.16, c, 5);
      }
      for (const t of [0, 1])
        for (const lat of [-6.4, 6.4]) {
          const p = pt(t, lat);
          b.box(conc, p[0], p[1] - 4, p[2], 6, 9, 6, '#a98468');
        }
      for (const s of [m - span / 2 - 14, m + span / 2 + 14]) {
        path.at(s, o);
        const g = land.height(o.x, o.z);
        b.at(o.x, 0, o.z, Math.atan2(o.tx, o.tz));
        b.box(conc, 0, (o.y - 3 + g - 3) / 2, 0, 13, o.y - g, 2.2, '#b98d70');
        b.pop();
      }
    } else {
      // piers with rounded noses under a cross-beam
      const n = Math.max(3, Math.round(len / 34));
      for (let k = 1; k < n; k++) {
        path.at(s0 + (k * len) / n, o);
        const g = city ? 0 : land.height(o.x, o.z);
        const top = o.y - 3;
        if (top - g < 1.5) continue;
        const c = look.pier || '#b9b5ab';
        b.at(o.x, 0, o.z, Math.atan2(o.tx, o.tz));
        b.box(conc, 0, top - 0.7, 0, 15.6, 1.4, 2.6, c);
        const h = top - 1.4 - g + 4;
        b.box(conc, 0, g - 4 + h / 2, 0, 7.4, h, 2, c, 'xX');
        for (const q of [-1, 1]) b.cyl(conc, q * 3.7, g - 4 + h / 2, 0, 1, 1, h, c, 14);
        b.pop();
      }
    }
  }
  const g = b.build();
  g.traverse((m) => (m.matrixAutoUpdate = false));
  group.add(g);
  ctx.roomy = L; // (kept for tests)
  (void X, Y, Z, SX, SZ, TXa, TZa, ds);
}

/* ================================ tunnels ================================ */
/** The lining: enamel panels below, cast rings above; 12 m of it, from the left foot over the top to the right. */
function liningTex(low) {
  const [w, h] = low ? [512, 512] : [1024, 1024];
  return REAL.canvas(
    w,
    h,
    (g) => {
      const N = REAL.noise;
      const total = 54.4; // metres round
      const px = w / total;
      const py = h / SP;
      const d = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const m = x / px;
          const e = Math.min(m, total - m); // metres up from the nearer foot
          const i = (y * w + x) * 4;
          const c = N.at(N.cloud(), x, y) - 0.5;
          const s = N.at(N.streak(), (y * 3) >> 1, x >> 1);
          let v;
          let k = [1, 1, 1];
          if (e < 0.5) v = 84 + c * 40;
          else if (e < 3.5) {
            // panels, each its own shade, dirt risen from the road
            const p = REAL.hash(Math.floor((y / py) * 1.0), m < 20 ? 3 : 7);
            v = 206 + p * 9 + c * 8 - Math.max(0, 1.5 - e) * 26 - s * 9;
            const j = (y / py) % 1;
            if (j < 0.018 || Math.abs(e - 2) < 0.02) v *= 0.68;
            k = [1, 1, 0.975];
          } else if (e < 3.85) {
            v = 190;
            k = [0.95, 0.4, 0.12];
          } else {
            v = 138 + c * 26 - Math.max(0, s - 0.55) * 34;
            const j = (y / py / 3) % 1;
            if (j < 0.008) v *= 0.6;
            // water has come through a joint here and there
            if (N.at(N.blob(), y, 40) > 0.66 && N.at(N.streak(), y * 2, x >> 1) > 0.52) v *= 0.84;
          }
          d.data[i] = v * k[0];
          d.data[i + 1] = v * k[1];
          d.data[i + 2] = v * k[2];
          d.data[i + 3] = 255;
        }
      g.putImageData(d, 0, 0);
      // cable trays
      g.fillStyle = '#3a3d40';
      for (const m of [5.6, total - 5.6]) {
        g.fillRect(m * px - 5, 0, 10, h);
        g.fillStyle = '#17181a';
        for (let q = 0; q < 3; q++) g.fillRect(m * px - 3 + q * 3, 0, 1.4, h);
        g.fillStyle = '#3a3d40';
      }
    },
    { repeat: true },
  );
}
function tunnels(ctx, ribbons, { conc, steel, plain }) {
  const { path, land, look, group, city, lamps, low } = ctx;
  const { M, ds, X, Z, SX, SZ, TUN } = path;
  if (!path.tunnels.length) return;
  const total = ARCH.reduce(
    (n, p, k) => (k ? n + Math.hypot(p[0] - ARCH[k - 1][0], p[1] - ARCH[k - 1][1]) : 0),
    0,
  );
  const lining = std({ map: liningTex(low), roughness: 0.62, metalness: 0 });
  lining.userData.shiny = true;
  // seen from inside: right foot, over the top, to the left foot
  ribbons.add(lining, ARCH.slice().reverse(), {
    ul: total,
    vl: SP,
    round: true,
    keep: (i) => TUN[i],
    color: (i, k) => (k < 1 || k > 16 ? 0.95 : 1),
  });
  // a raised walkway along both feet
  for (const f of [-1, 1]) {
    const p = [
      [WALL_O - 1.1, 0.03],
      [WALL_O - 1.1, 0.42],
      [WALL_O + 0.4, 0.42],
    ].map(([a, h]) => [a * f, h]);
    ribbons.add(REAL.vm('concrete', { local: true, macro: 0.16 }), f > 0 ? p : p.reverse(), {
      ul: 3,
      vl: 3,
      keep: (i) => TUN[i],
      color: (i, k) =>
        k === (f > 0 ? 0 : 1) && Math.floor((i * ds) / 2) % 2 ? [0.9, 0.66, 0.1] : [0.7, 0.7, 0.68],
    });
  }
  const b = new REAL.Batch();
  const glow = REAL.glowMat(1);
  const o = {};
  const warm = look.tunnelLight || '#fff0d6';
  const tube = new THREE.MeshBasicMaterial({ color: 0xffffff });
  tube.color.copy(REAL.C(warm, 7));
  const exit = REAL.canvas(256, 128, (g, w, h) => {
    g.fillStyle = '#0c7a3c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#eafff0';
    g.beginPath();
    g.arc(70, 30, 11, 0, 7);
    g.fill();
    g.lineWidth = 13;
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#eafff0';
    g.beginPath();
    g.moveTo(66, 50);
    g.lineTo(58, 80);
    g.lineTo(80, 92);
    g.lineTo(76, 112);
    g.moveTo(58, 80);
    g.lineTo(34, 100);
    g.moveTo(44, 62);
    g.lineTo(66, 50);
    g.lineTo(90, 66);
    g.stroke();
    g.beginPath();
    g.moveTo(130, 64);
    g.lineTo(222, 64);
    g.moveTo(194, 38);
    g.lineTo(222, 64);
    g.lineTo(194, 90);
    g.stroke();
  });
  const exitM = new THREE.MeshBasicMaterial({ map: exit });
  exitM.color.setScalar(1.8);
  for (const [a, e] of path.tunnels) {
    for (let s = Math.ceil((a + 4) / SP) * SP; s < e - 4; s += SP) {
      path.at(s, o);
      const ry = Math.atan2(o.tx, o.tz);
      b.at(o.x, o.y, o.z, ry);
      for (const f of [-1, 1]) {
        const y = 12.5;
        b.box(plain, f * LIGHT_LAT, y + 0.06, 0, 0.9, 0.2, 3.2, '#d5d6d4');
        b.box(tube, f * LIGHT_LAT, y - 0.07, 0, 0.6, 0.06, 2.9);
        b.bar(steel, [f * LIGHT_LAT, y, 1], [f * LIGHT_LAT, y + 0.5, 1], 0.03, '#666a6e', 4);
      }
      b.pop();
      lamps.push(
        { x: o.x + o.sx * LIGHT_LAT, z: o.z + o.sz * LIGHT_LAT, r: 13.5, power: 1.25, color: warm },
        { x: o.x - o.sx * LIGHT_LAT, z: o.z - o.sz * LIGHT_LAT, r: 13.5, power: 1.25, color: warm },
      );
    }
    // fans that push the air along, exits, emergency posts
    for (let s = a + 46, k = 0; s < e - 30; s += 72, k++) {
      path.at(s, o);
      b.at(o.x, o.y, o.z, Math.atan2(o.tx, o.tz));
      for (const f of [-1, 1]) {
        b.cyl(steel, f * 3, 11.7, 0, 0.72, 0.72, 4.4, '#9da2a5', 20, PI / 2);
        b.cyl(steel, f * 3, 11.7, 2.24, 0.8, 0.8, 0.12, '#6f7477', 20, PI / 2);
        b.cyl(steel, f * 3, 11.7, -2.24, 0.8, 0.8, 0.12, '#6f7477', 20, PI / 2);
        b.cyl(plain, f * 3, 11.7, 0, 0.62, 0.62, 4.46, '#101112', 18, PI / 2);
        for (const z of [-1.4, 1.4]) b.bar(steel, [f * 3, 12.3, z], [f * 3, 13.2, z], 0.05, '#55595c', 4);
      }
      const f = k % 2 ? 1 : -1;
      b.box(plain, f * 17.45, 1.6, 0, 0.3, 2.4, 1.5, '#1f7a45', '');
      b.box(plain, f * 17.4, 1.55, 0, 0.34, 2.1, 1.15, '#d8dcd8', '');
      const q = f * 17.0;
      const z = 0.75;
      if (f > 0) b.quad(exitM, [q, 3.3, -z], [q, 3.3, z], [q, 4.05, z], [q, 4.05, -z]);
      else b.quad(exitM, [q, 3.3, z], [q, 3.3, -z], [q, 4.05, -z], [q, 4.05, z]);
      b.box(plain, -f * 17.35, 1.5, 6, 0.4, 0.9, 0.7, '#c4481c');
      b.pop();
    }
    // the mouths: a cast ring standing out of the hill, wing walls either side
    for (const [s, f] of [
      [a, 1],
      [e, -1],
    ]) {
      path.at(s, o);
      // (z runs into the tunnel)
      const basis = new THREE.Matrix4().makeBasis(
        new V3(o.tz * f, 0, -o.tx * f),
        UP,
        new V3(o.tx * f, 0, o.tz * f),
      );
      basis.setPosition(o.x, o.y, o.z);
      const top = city ? 15.4 : 17.6;
      const w = 23.5;
      const hole = new THREE.Path();
      const edge = ARCH.map(([l, h]) => [l * 1.0, Math.max(h, -0.5)]);
      edge[0][1] = edge[edge.length - 1][1] = -1;
      edge.forEach(([l, h], k) => (k ? hole.lineTo(l, h) : hole.moveTo(l, h)));
      const face = shape([
        [-w, -3],
        [w, -3],
        [w, top],
        [-w, top],
      ]);
      face.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(face, { depth: 9.5, bevelEnabled: false, curveSegments: 4 });
      g.translate(0, 0, -1.6).applyMatrix4(basis);
      b.geo(conc, g, look.portal || '#c9c5bb');
      // a thicker ring round the opening
      const big = ARCH.map(([l, h]) => [l * 1.06, h * 1.06 + 0.02]);
      const ringS = shape([[big[0][0], -1], ...big, [big[big.length - 1][0], -1]]);
      const inner = new THREE.Path();
      edge.forEach(([l, h], k) => (k ? inner.lineTo(l, h) : inner.moveTo(l, h)));
      ringS.holes.push(inner);
      const rg = new THREE.ExtrudeGeometry(ringS, { depth: 0.8, bevelEnabled: false, curveSegments: 4 });
      rg.translate(0, 0, -2.4).applyMatrix4(basis);
      b.geo(conc, rg, look.ring || '#e2ded4');
      const B = (mat, x, y, z, ww, hh, dd, c) => {
        const q = new THREE.BoxGeometry(ww, hh, dd).translate(x, y, z).applyMatrix4(basis);
        b.geo(mat, q, c);
        q.dispose();
      };
      B(conc, 0, top + 0.45, -1.5, w * 2 + 0.8, 0.9, 1, look.ring || '#e2ded4');
      for (const q of [-1, 1]) {
        // walls that hold the cutting back, stepping down
        for (let k = 0; k < 3; k++)
          B(
            conc,
            q * (w - 0.6 + k * 1.5),
            (top - 4 - k * 4) / 2 - 1,
            -5 - k * 6.5,
            1.4,
            top - 2 - k * 4,
            7.2,
            look.portal || '#c9c5bb',
          );
        B(steel, q * 9, 14.4, -2.7, 1.5, 0.5, 0.5, '#3c4043');
        B(tube, q * 9, 14.1, -2.7, 1.2, 0.08, 0.36);
      }
      // height limit and a row of signals over the lanes
      for (const l of [-7.3, 0, 7.3]) {
        B(plain, l, 14.35, -2.75, 1.5, 1.3, 0.3, '#14161a');
        const c = new THREE.CircleGeometry(0.42, 18)
          .rotateY(PI)
          .translate(l, 14.35, -2.93)
          .applyMatrix4(basis);
        const m = ctx.green || (ctx.green = new THREE.MeshBasicMaterial({ color: 0xffffff }));
        m.color.copy(REAL.C('#39ff7a', 3));
        b.geo(m, c);
      }
      lamps.push({
        x: o.x - o.tx * f * 6,
        z: o.z - o.tz * f * 6,
        r: 17,
        power: ctx.night ? 0.5 : 0,
        color: warm,
      });
      g.dispose();
      rg.dispose();
    }
  }
  const g = b.build();
  g.traverse((m) => {
    m.matrixAutoUpdate = false;
  });
  group.add(g);
  (void M, X, Z, SX, SZ, glow, land);
}

/* ================================ the start: gantry, stands, garages ================================ */
function startArea(ctx, { conc, steel, plain, ads, adMat }) {
  const { path, look, night, scene, circles, flagList, low, land, city } = ctx;
  const { X, Y, Z, SX, SZ, TX: TXa, TZ: TZa } = path;
  // x points left so the basis is a rotation, not a mirror (keeps the lettering readable)
  const basis = new THREE.Matrix4().makeBasis(
    new V3(-SX[0], 0, -SZ[0]),
    UP,
    new V3(TXa[0], 0, TZa[0]).normalize(),
  );
  basis.setPosition(X[0], Y[0], Z[0]);
  const gant = new THREE.Group();
  gant.applyMatrix4(basis);
  const b = new REAL.Batch();
  /* two lattice towers and a box truss across, the screen hung in front */
  const c = '#3a3e44';
  const tower = (cx) => {
    const h = 0.75;
    const H = 13.2;
    const cr = (i) =>
      [
        [cx - h, -h],
        [cx + h, -h],
        [cx + h, h],
        [cx - h, h],
      ][i % 4];
    for (let i = 0; i < 4; i++) {
      const [x, z] = cr(i);
      b.bar(steel, [x, 0, z], [x, H, z], 0.1, c, 8);
      for (let y = 0; y < H - 0.5; y += 1.65) {
        const [x1, z1] = cr(i + 1);
        b.bar(steel, [x, y + 1.65, z], [x1, y + 1.65, z1], 0.05, c, 5);
        b.bar(
          steel,
          i % 2 ? [x, y, z] : [x1, y, z1],
          i % 2 ? [x1, y + 1.65, z1] : [x, y + 1.65, z],
          0.042,
          c,
          5,
        );
      }
    }
    b.box(conc, cx, 0.35, 0, 3, 0.7, 3, '#bfbab0');
  };
  const T = WALL_O + 2;
  tower(-T);
  tower(T);
  for (const y of [10.6, 12.6])
    for (const z of [-0.75, 0.75]) b.bar(steel, [-T, y, z], [T, y, z], 0.09, c, 8);
  for (let k = 0; k < 22; k++) {
    const x0 = -T + (k * T * 2) / 22;
    const x1 = x0 + (T * 2) / 22;
    for (const z of [-0.75, 0.75])
      b.bar(steel, [x0, k % 2 ? 10.6 : 12.6, z], [x1, k % 2 ? 12.6 : 10.6, z], 0.05, c, 5);
    b.bar(steel, [x0, 10.6, -0.75], [x0, 10.6, 0.75], 0.045, c, 5);
    b.bar(steel, [x0, 12.6, -0.75], [x0, 12.6, 0.75], 0.045, c, 5);
  }
  const sign = REAL.patch(
    new THREE.MeshStandardMaterial({
      map: startTex(),
      roughness: 0.4,
      emissive: 0xffffff,
      emissiveIntensity: night ? 0.8 : 0.12,
    }),
  );
  sign.emissiveMap = sign.map;
  const W = 28;
  b.quad(sign, [W / 2, 10.3, -1], [-W / 2, 10.3, -1], [-W / 2, 13.1, -1], [W / 2, 13.1, -1]);
  b.quad(sign, [-W / 2, 10.3, 1], [W / 2, 10.3, 1], [W / 2, 13.1, 1], [-W / 2, 13.1, 1]);
  b.box(plain, 0, 11.7, 0, W + 0.3, 3, 1.9, '#15171b', 'Zz');
  // floodlights along the top
  for (let k = -6; k <= 6; k++) {
    b.box(plain, k * 2.1, 13.5, -0.8, 0.5, 0.4, 0.34, '#202327');
    b.box(REAL.glowMat(night ? 5 : 1.2), k * 2.1, 13.5, -0.99, 0.4, 0.3, 0.04, '#fff3da');
  }
  /* the start lights: five housings of two hooded lenses under the truss */
  b.box(plain, 0, 9.35, -0.05, 7.8, 2.1, 0.16, '#0b0c0e');
  for (let k = 0; k < 5; k++) {
    const x = (k - 2) * 1.5;
    b.box(plain, x, 9.4, -0.33, 1.08, 1.9, 0.42, '#111316');
    for (const ly of [9.82, 8.98])
      b.geo(
        REAL.vm('plain', { rough: 0.6, side: true }),
        new THREE.CylinderGeometry(0.37, 0.37, 0.34, 14, 1, true, -PI / 2, PI).rotateX(-PI / 2),
        '#0b0c0e',
        x,
        ly,
        -0.7,
      );
  }
  const lens = mergeGeos(
    [0.42, -0.42].map((y) => new THREE.CircleGeometry(0.31, 22).rotateY(PI).translate(0, y, -0.56)),
  );
  const lights = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({ color: 0xffffff }), 5);
  // the gantry's x points to the driver's left, so light k sits at (2 - k) to come on from left to right
  for (let k = 0; k < 5; k++) {
    lights.setMatrixAt(k, new THREE.Matrix4().makeTranslation((2 - k) * 1.5, 9.4, 0));
    lights.setColorAt(k, new THREE.Color(0x2a0606));
  }
  gant.add(lights);

  /* ---------- the grandstand on the left ---------- */
  const STAND = 108;
  const seats = [];
  const crowdSeed = REAL.rng(31);
  {
    const x0 = WALL_O + 6.5; // its front edge
    const rows = low ? 9 : 14;
    const run = 0.92;
    const rise = 0.56;
    b.at(0, 0, -14);
    const white = '#c9c6be';
    for (let r = 0; r < rows; r++) {
      const x = x0 + r * run;
      const y = 1.6 + r * rise;
      b.box(
        conc,
        x + run / 2,
        y / 2 + rise / 2 - 0.2,
        0,
        run,
        y + rise - 0.4,
        STAND,
        white,
        'xyzZ'.replace('x', ''),
      );
      // a row of tip-up seats
      const cols = ['#b3262a', '#d9d9d4', '#27304a'];
      for (let z = -STAND / 2 + 1; z < STAND / 2 - 1; z += low ? 6 : 3) {
        const l = low ? 6 : 3;
        const col = cols[Math.floor(Math.abs(z * 0.07 + r * 0.16)) % 3];
        if (Math.abs(((z + STAND / 2) % 27) - 13.5) > 12.2) continue; // the stairs
        b.box(plain, x + 0.62, y + rise + 0.16, z + l / 2, 0.42, 0.07, l - 0.14, col, 'y');
        b.box(plain, x + 0.85, y + rise + 0.38, z + l / 2, 0.06, 0.42, l - 0.14, col, 'y');
        for (let q = 0; q < l / 0.56; q++)
          if (crowdSeed() < 0.8) seats.push([x + 0.6, y + rise + 0.18, -14 + z + 0.3 + q * 0.56, -PI / 2]);
      }
    }
    const back = x0 + rows * run;
    const top = 1.6 + rows * rise;
    b.box(conc, back + 0.3, top / 2 + 1.2, 0, 0.6, top + 2.4, STAND, '#aaa69c');
    b.box(conc, x0 - 0.2, 0.8, 0, 0.3, 1.9, STAND, white);
    for (const z of [-STAND / 2, STAND / 2]) {
      b.geo(
        conc,
        new THREE.ExtrudeGeometry(
          shape([
            [x0 - 0.3, 0],
            [back + 0.6, 0],
            [back + 0.6, top + 1.2],
            [x0 - 0.3, 1.9],
          ]),
          { depth: 0.4, bevelEnabled: false },
        ),
        white,
        0,
        0,
        z - 0.2,
      );
    }
    // glass front rail
    b.bar(steel, [x0 - 0.2, 2.6, -STAND / 2], [x0 - 0.2, 2.6, STAND / 2], 0.05, '#c9cdd0', 6);
    // the roof: trusses reach forward from masts behind, a thin skin on top
    for (let z = -STAND / 2; z <= STAND / 2 + 0.1; z += 12) {
      const H = top + 6.4;
      b.bar(steel, [back + 1.2, 0, z], [back + 1.2, H + 3.4, z], 0.3, '#dcdedd', 10);
      b.bar(steel, [back + 1.2, H, z], [x0 - 2, H + 0.7, z], 0.14, '#dcdedd', 8);
      b.bar(steel, [back + 1.2, H + 3.3, z], [x0 - 1.4, H + 0.8, z], 0.06, '#c4c8ca', 6);
      b.bar(steel, [back + 1.2, H + 3.3, z], [back + 6.4, 0.2, z], 0.07, '#c4c8ca', 6);
      for (let q = 0; q < 6; q++) {
        const t = q / 6;
        const e = (q + 1) / 6;
        const px = (t1) => back + 1.2 + (x0 - 2 - back - 1.2) * t1;
        b.bar(steel, [px(t), H + 0.7 * t - 1 * (1 - t), z], [px(e), H + 0.7 * e, z], 0.05, '#c4c8ca', 5);
      }
    }
    const H = top + 6.75;
    b.quad(
      REAL.vm('plain', { rough: 0.55, side: true }),
      [x0 - 2.4, H + 0.55, STAND / 2 + 1],
      [back + 1.6, H - 0.2, STAND / 2 + 1],
      [back + 1.6, H - 0.2, -STAND / 2 - 1],
      [x0 - 2.4, H + 0.55, -STAND / 2 - 1],
      '#e4e4e0',
    );
    b.box(plain, x0 - 2.4, H + 0.2, 0, 0.2, 0.9, STAND + 2, look.trim || '#b3262a');
    if (night)
      for (let z = -STAND / 2 + 6; z < STAND / 2; z += 12)
        b.box(REAL.glowMat(4), x0 + 2, H - 0.3, z, 0.5, 0.1, 2.4, '#fff1d6');
    b.pop();
  }

  /* ---------- pit building, wall and tower on the right ---------- */
  if (!city) {
    const x0 = -(WALL_O + 11);
    const n = 9;
    const bay = 9;
    const len = n * bay;
    const D = 13;
    const H = 5;
    const zc = -20;
    const free = (x, z) => {
      const p = new V3(x, 0, z).applyMatrix4(basis);
      return land.about(p.x, p.z).d > 24;
    };
    if (free(x0 - D, zc - len / 2) && free(x0 - D, zc + len / 2)) {
      b.at(0, 0, zc);
      const white = '#d8d6d0';
      const F = REAL.vm('concreteFloor', { macro: 0.2 });
      b.quad(
        F,
        [-WALL_O - 1.2, 0.05, len / 2 + 6],
        [-WALL_O - 1.2, 0.05, -len / 2 - 6],
        [x0, 0.05, -len / 2 - 6],
        [x0, 0.05, len / 2 + 6],
        '#a9a7a2',
      );
      const pl = REAL.vm('plaster', { foot: 0.4, macro: 0.12 });
      const win = REAL.sheet('window', night ? 1.4 : 0.5);
      const cell = (i) => {
        const [u, v] = [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 4];
        return [u + 0.004, v + 0.004, u + 0.246, v + 0.246];
      };
      for (let k = 0; k < n; k++) {
        const z = -len / 2 + (k + 0.5) * bay;
        const col = ['#b3262a', '#e9e7e2', '#20365e', '#d58b1c', '#1d6b58'][k % 5];
        // an open garage: floor, walls, light, a bench and tyre-less racks
        b.box(pl, x0, H / 2, z - bay / 2, 0.5, H, 0.5, white);
        b.quad(
          F,
          [x0, 0.06, z + bay / 2],
          [x0, 0.06, z - bay / 2],
          [x0 - D + 2, 0.06, z - bay / 2],
          [x0 - D + 2, 0.06, z + bay / 2],
          '#8f8e8b',
        );
        b.quad(
          pl,
          [x0 - 8, 0, z + bay / 2],
          [x0 - 8, 0, z - bay / 2],
          [x0 - 8, H, z - bay / 2],
          [x0 - 8, H, z + bay / 2],
          '#f0efec',
        );
        b.box(plain, x0 - 4, H / 2, z + bay / 2 - 0.1, 8, H, 0.12, '#dcdad4');
        b.box(plain, x0 - 7.9, 1.2, z, 0.1, 2.2, bay - 1, col);
        b.box(steel, x0 - 7.2, 0.55, z - 2, 0.9, 1.1, 3.2, '#8b1d20');
        b.box(steel, x0 - 7.2, 0.9, z + 2.3, 0.9, 1.8, 1.6, '#33373b');
        b.cyl(plain, x0 - 5.8, 0.45, z + 3.6, 0.3, 0.3, 0.9, '#1f4e8c', 14);
        b.box(REAL.glowMat(night ? 5 : 2.4), x0 - 4, H - 0.35, z, 5, 0.06, 0.4, '#f3f8ff');
        b.box(plain, x0 + 0.04, H - 0.45, z, 0.2, 0.9, bay - 0.4, col);
        // the floor above: a long balcony with glass
        for (let q = 0; q < 3; q++) {
          const zz = z - bay / 2 + (q + 0.5) * (bay / 3);
          b.quad(
            win,
            [x0 - 2.4, H + 1, zz + bay / 6],
            [x0 - 2.4, H + 1, zz - bay / 6],
            [x0 - 2.4, H + 3.8, zz - bay / 6],
            [x0 - 2.4, H + 3.8, zz + bay / 6],
            null,
            cell(8 + ((k * 3 + q) % 6)),
          );
        }
      }
      b.box(pl, x0, H / 2, len / 2, 0.5, H, 0.5, white);
      b.box(conc, x0 - D / 2, H + 0.25, 0, D + 0.8, 0.5, len + 0.6, '#c6c3bb');
      b.box(pl, x0 - 2.3 - (D - 2.4) / 2, H + 2.5, 0, D - 2.6, 4, len, white, 'X');
      b.quad(
        pl,
        [x0 - 2.45, H + 0.5, len / 2],
        [x0 - 2.45, H + 0.5, -len / 2],
        [x0 - 2.45, H + 1, -len / 2],
        [x0 - 2.45, H + 1, len / 2],
        white,
      );
      b.box(conc, x0 - D / 2 + 0.6, H + 4.7, 0, D + 1.6, 0.4, len + 2, '#dad7cf');
      b.box(pl, x0 - D + 0.6, H / 2, 0, 0.4, H, len, white);
      b.bar(steel, [x0 + 0.2, H + 1.5, -len / 2], [x0 + 0.2, H + 1.5, len / 2], 0.04, '#d6dadc', 6);
      for (let z = -len / 2; z <= len / 2; z += 2.25)
        b.bar(steel, [x0 + 0.2, H + 0.5, z], [x0 + 0.2, H + 1.5, z], 0.025, '#d6dadc', 5);
      for (let q = 0; q < (low ? 30 : 70); q++) {
        const z = (crowdSeed() - 0.5) * (len - 4);
        ctx.standing.push([x0 - 0.3 - crowdSeed() * 1.2, H + 0.5, zc + z, PI / 2 + (crowdSeed() - 0.5)]);
      }
      // the tower at the end, for those who watch over the race
      const tz = len / 2 + 6;
      b.box(pl, x0 - 5, 7.5, tz, 7, 15, 7, white);
      b.box(REAL.vm('plain', { rough: 0.08, metal: 0.6 }), x0 - 5, 13, tz, 8.4, 2.6, 8.4, '#1c2a33');
      b.box(conc, x0 - 5, 14.7, tz, 9.4, 0.6, 9.4, '#e4e1d9');
      b.box(conc, x0 - 5, 11.5, tz, 9, 0.5, 9, '#e4e1d9');
      b.bar(steel, [x0 - 5, 15, tz], [x0 - 5, 21, tz], 0.07, '#aeb3b6', 6);
      b.quad(
        adMat,
        [x0 - 1.48, 3, tz + 3.2],
        [x0 - 1.48, 3, tz - 3.2],
        [x0 - 1.48, 4.6, tz - 3.2],
        [x0 - 1.48, 4.6, tz + 3.2],
        null,
        ads.rect(5),
      );
      b.pop();
      const p = new V3(x0 - 6, 0, zc).applyMatrix4(basis);
      circles.push([p.x, p.z, 52]);
    }
  }
  const built = b.build();
  gant.add(built);
  if (seats.length) gant.add(crowd(seats, { stand: false, seed: 3, low }));
  if (ctx.standing.length) gant.add(crowd(ctx.standing, { stand: true, seed: 5, low }));
  scene.add(gant);
  gant.updateMatrixWorld(true);
  gant.traverse((m) => (m.matrixAutoUpdate = false));

  /* line and grid */
  const paint = REAL.patch(
    new THREE.MeshStandardMaterial({ map: TX.checkerTex(22, 3), roughness: 0.7, ...po(-4) }),
  );
  const lineM = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, 3).rotateX(-PI / 2), paint);
  lineM.position.y = 0.06;
  lineM.receiveShadow = true;
  gant.add(lineM);
  lineM.updateMatrix();
  {
    const pos = [];
    const idx = [];
    const o = {};
    const quad = (d0, d1, l0, l1) => {
      const n = pos.length / 3;
      for (const [d, l] of [
        [d0, l0],
        [d0, l1],
        [d1, l0],
        [d1, l1],
      ]) {
        path.at(d, o);
        pos.push(o.x + o.sx * l, o.y + 0.065, o.z + o.sz * l);
      }
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    };
    // a white bracket in front of each slot (race.js: d = -8 - row * 11, x = ±0.42)
    for (let k = 0; k < 6; k++) {
      const d = -8 - Math.floor(k / 2) * 11 + 3.2;
      const x = (k % 2 ? 1 : -1) * 0.42 * HW;
      quad(d - 0.35, d, x - 2, x + 2);
      quad(d - 2.2, d - 0.35, x - 2, x - 1.7);
      quad(d - 2.2, d - 0.35, x + 1.7, x + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0xc9c9c4, roughness: 0.7, ...po(-4) });
    const q = new THREE.Mesh(g, REAL.patch(m, {}));
    q.receiveShadow = true;
    q.matrixAutoUpdate = false;
    scene.add(q);
  }
  circles.push([X[0] - SX[0] * (WALL_O + 16), Z[0] - SZ[0] * (WALL_O + 16), 62]);
  if (night)
    for (let s = -70; s < 60; s += 13) {
      const o = path.at(s, {});
      ctx.lamps.push({ x: o.x, z: o.z, r: 17, power: 0.7, color: '#ffe9c8' });
    }
  /* flags along the roof and behind the walls */
  const o = {};
  for (let s = -66, k = 0; s <= 36; s += 11, k++) {
    path.at(s, o);
    flagList.push([
      o.x - o.sx * (WALL_O + 20.6),
      o.y + (low ? 17.4 : 20.6),
      o.z - o.sz * (WALL_O + 20.6),
      3.4,
      k,
    ]);
  }
  for (let s = -118, k = 0; s <= 118; s += 13, k++) {
    if (Math.abs(s) < 6) continue;
    path.at(s, o);
    flagList.push([o.x + o.sx * (WALL_O + 1.5), o.y + 7, o.z + o.sz * (WALL_O + 1.5), 7, k + 3]);
  }
  return { startLights: lights, startGroup: gant };
}
const startTex = () =>
  REAL.canvas(2048, 208, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#c4272a');
    q.addColorStop(1, '#8e1518');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    for (const s of [0, 1])
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 9; x++) {
          g.fillStyle = (x + y) % 2 ? '#111' : '#eee';
          const a = 1 - x / 9;
          g.globalAlpha = a;
          g.fillRect(s ? w - (x + 1) * 42 : x * 42, (y * h) / 5, 42, h / 5);
        }
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.font = 'italic 900 150px "Exo 2", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // side by side, whatever the letters measure on this device
    const big = Math.min(g.measureText('JET RUSH').width, 640);
    g.font = '800 70px "Exo 2", system-ui, sans-serif';
    const small = Math.min(g.measureText('NOOB ARENA GRAND PRIX').width, 660);
    const x0 = (w - big - small - 50) / 2;
    g.textAlign = 'left';
    g.fillText('NOOB ARENA GRAND PRIX', x0 + big + 50, h / 2 + 6, small);
    g.font = 'italic 900 150px "Exo 2", system-ui, sans-serif';
    g.fillText('JET RUSH', x0, h / 2 + 8, big);
  });

/* ================================ people ================================ */
const SHIRTS = [
  '#8e2f30',
  '#d4d1ca',
  '#2b3850',
  '#a87f45',
  '#3f5e52',
  '#34373c',
  '#64384a',
  '#5f7688',
  '#bdb498',
  '#7f8286',
  '#23262b',
  '#c6c4bd',
  '#4a4038',
  '#a33b33',
];
const SKINS = ['#e0ac86', '#c68a62', '#9a6642', '#6b4530', '#f0c4a0', '#7f5438'];
let folk = null;
/** People by the dozen, sitting or standing, some of them waving: one draw call. spots: [x, y, z, turn]. */
export function crowd(spots, { stand, seed = 1, low }) {
  // people strung out along a whole track go by squares of ground, so only those near by are drawn
  const cells = new Map();
  for (const p of spots) {
    const k = `${Math.floor(p[0] / 170)}|${Math.floor(p[2] / 170)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(p);
  }
  const all = new THREE.Group();
  let i = 0;
  for (const l of cells.values()) all.add(people(l, { stand, seed: seed * 7 + i++, low }));
  return all;
}
function people(spots, { stand, seed, low }) {
  // far: a body, a head and arms of a few faces each, for a stand seen from down the road
  const make = (up, far) => {
    const parts = [];
    const P = (g, part) => {
      const n = g.attributes.position.count;
      g = g.index ? g.toNonIndexed() : g;
      g.setAttribute(
        'aPart',
        new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1),
      );
      parts.push(g);
      void n;
    };
    const s = far ? 4 : low ? 5 : 8;
    const hip = up ? 0.88 : 0.12;
    P(new THREE.CylinderGeometry(0.2, 0.15, 0.56, s).scale(1, 1, 0.62).translate(0, hip + 0.3, 0), 0);
    if (!far)
      P(
        new THREE.SphereGeometry(0.2, s, 4, 0, 7, 0, PI / 2).scale(1, 0.45, 0.62).translate(0, hip + 0.58, 0),
        0,
      );
    if (!far) P(new THREE.CylinderGeometry(0.055, 0.06, 0.12, 5, 1, true).translate(0, hip + 0.68, 0), 1);
    P(new THREE.SphereGeometry(0.105, s, far ? 3 : 6).scale(0.92, 1.18, 1).translate(0, hip + 0.82, 0.01), 1);
    P(
      new THREE.SphereGeometry(0.115, s, far ? 2 : 5, 0, 7, 0, PI * 0.52)
        .scale(0.96, 1.15, 1.04)
        .rotateX(-0.35)
        .translate(0, hip + 0.835, -0.012),
      3,
    );
    const limb = (r, a, c, part) => {
      const A = new V3(...a);
      const d = new V3(...c).sub(A);
      const l = d.length();
      const g = new THREE.CylinderGeometry(r * 0.8, r, l, far ? 3 : 5, 1, true).applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()),
      );
      P(g.translate(...A.addScaledVector(d, l / 2).toArray()), part);
    };
    for (const f of [-1, 1]) {
      if (up) limb(0.085, [f * 0.09, 0, 0], [f * 0.09, hip + 0.05, 0], 2);
      else {
        limb(0.08, [f * 0.1, 0.09, 0], [f * 0.12, 0.1, 0.44], 2);
        if (!far) limb(0.065, [f * 0.12, 0.1, 0.44], [f * 0.12, -0.36, 0.4], 2);
      }
      // the arms: part 4 and 5 lift when their owner cheers
      limb(0.05, [f * 0.22, hip + 0.55, 0], [f * 0.27, hip + 0.28, 0.06], f < 0 ? 4 : 5);
      if (!far) limb(0.042, [f * 0.27, hip + 0.28, 0.06], [f * 0.18, hip + 0.16, 0.26], f < 0 ? 6 : 7);
    }
    let n = 0;
    for (const g of parts) n += g.attributes.position.count;
    const out = new THREE.BufferGeometry();
    for (const [k, w] of [
      ['position', 3],
      ['normal', 3],
      ['aPart', 1],
    ]) {
      const a = new Float32Array(n * w);
      let o = 0;
      for (const g of parts) {
        a.set(g.attributes[k].array, o * w);
        o += g.attributes.position.count;
      }
      out.setAttribute(k, new THREE.BufferAttribute(a, w));
    }
    for (const g of parts) g.dispose();
    return out;
  };
  if (!folk) {
    folk = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    folk.onBeforeCompile = (sh) => {
      sh.uniforms.rlTime = REAL.U.time;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aPart; attribute vec3 aShirt, aSkin; attribute vec2 aWho; varying vec3 vWear;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
// (darker towards the seat, where bodies shade each other)
vWear = aPart < 0.5 ? aShirt * mix( 0.55, 1.0, smoothstep( SHOULDER - 0.5, SHOULDER - 0.1, position.y ) ) * ( aWho.y > 0.72 && fract( position.y * 9.0 ) > 0.55 ? 0.45 : 1.0 ) : aPart < 1.5 ? aSkin : aPart < 2.5 ? mix( vec3( 0.02, 0.025, 0.045 ), vec3( 0.12, 0.1, 0.08 ), aWho.y ) : aPart < 3.5 ? mix( vec3( 0.012, 0.009, 0.007 ), vec3( 0.2, 0.12, 0.05 ), aWho.y * aWho.y ) : aPart < 5.5 ? aShirt : aSkin;
{
  // now and then someone gets up on their toes and waves
  float on = smoothstep( 0.25, 0.75, sin( rlTime * 0.6 + aWho.x * 40.0 ) ) * step( 0.45, fract( aWho.x * 7.3 ) );
  transformed.y += on * 0.05 * abs( sin( rlTime * 7.0 + aWho.x * 30.0 ) );
  if ( aPart > 3.5 ) {
    float s = mod( aPart, 2.0 ) < 0.5 ? -1.0 : 1.0; vec3 j = vec3( 0.22 * s, 0.0, 0.0 ); j.y = SHOULDER;
    float a = on * ( 2.5 + 0.35 * sin( rlTime * 9.0 + aWho.x * 20.0 + s ) );
    vec3 q = transformed - j; float c = cos( - a ), d = sin( - a );
    transformed = j + vec3( q.x, c * q.y - d * q.z, d * q.y + c * q.z );
  }
}`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWear;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vWear;');
    };
    folk.customProgramCacheKey = () => 'folk';
    REAL.patch(folk, {});
  }
  const mat = folk;
  const geo = make(stand);
  const lite = make(stand, true);
  // (the height of the shoulder goes along as a colourless constant)
  const m = mat.clone();
  m.onBeforeCompile = (sh, r) => {
    mat.onBeforeCompile(sh, r);
    sh.vertexShader = sh.vertexShader.replaceAll('SHOULDER', stand ? '1.43' : '0.67');
  };
  m.customProgramCacheKey = () => `${mat.customProgramCacheKey()}${stand}`;
  m.userData = { real: true, look: mat.userData.look };
  const im = new THREE.InstancedMesh(geo, m, spots.length);
  const rnd = REAL.rng(seed * 13 + 1);
  const sh = new Float32Array(spots.length * 3);
  const sk = new Float32Array(spots.length * 3);
  const who = new Float32Array(spots.length * 2);
  const q = new THREE.Quaternion();
  const mt = new THREE.Matrix4();
  spots.forEach(([x, y, z, ry], i) => {
    const s = 0.93 + rnd() * 0.14;
    mt.compose(new V3(x, y, z), q.setFromAxisAngle(UP, ry + (rnd() - 0.5) * 0.5), new V3(s, s, s));
    im.setMatrixAt(i, mt);
    REAL.C(SHIRTS[Math.floor(rnd() * SHIRTS.length)]).toArray(sh, i * 3);
    REAL.C(SKINS[Math.floor(rnd() * SKINS.length)]).toArray(sk, i * 3);
    who.set([rnd(), rnd()], i * 2);
  });
  const own = { aShirt: [sh, 3], aSkin: [sk, 3], aWho: [who, 2] };
  for (const k in own) {
    const a = new THREE.InstancedBufferAttribute(...own[k]);
    geo.setAttribute(k, a);
    lite.setAttribute(k, a);
  }
  // one sphere round all of them, so the whole crowd is skipped when out of view
  const box = new THREE.Box3();
  for (const p of spots) box.expandByPoint(new V3(p[0], p[1], p[2]));
  geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  geo.boundingSphere.radius += 2;
  lite.boundingSphere = geo.boundingSphere;
  /** Called now and then: which of the two to draw from here, if any. */
  im.userData.lod = (eye) => {
    const d = eye.distanceTo(geo.boundingSphere.center) - geo.boundingSphere.radius;
    im.visible = d < 520;
    im.geometry = d < (low ? 14 : 34) ? geo : lite;
  };
  im.userData.also = lite;
  im.receiveShadow = true;
  im.userData.live = true;
  im.name = 'crowd';
  return im;
}

/* ================================ beside the road ================================ */
function roadside(ctx, { conc, steel, plain, ads, adMat }) {
  const { path, look, night, group, circles, flagList, clearOf, seed, land, lamps } = ctx;
  const { L, X, Y, Z, SX, SZ, TX: TXa, TZ: TZa, TUN } = path;
  const b = new REAL.Batch();
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const one = new V3(1, 1, 1);
  const ground = (x, z) => land.height(x, z);
  /* lamp posts */
  const poles = [];
  for (let s = 20, k = 0; s < L - 20; s += look.lampStep || 40, k++) {
    const i = path.idx(s);
    if (TUN[path.idx(s - 14)] || TUN[i] || TUN[path.idx(s + 14)]) continue;
    const f = k % 2 ? 1 : -1;
    const lat = WALL_O + 0.95;
    if (s < 80 || s > L - 90) if (f > 0) continue; // (the stands and garages have their own)
    poles.push([X[i] + SX[i] * f * lat, Y[i], Z[i] + SZ[i] * f * lat, Math.atan2(-SX[i] * f, -SZ[i] * f)]);
    if (night)
      lamps.push({
        x: X[i] + SX[i] * f * (lat - 5.4),
        z: Z[i] + SZ[i] * f * (lat - 5.4),
        r: 21,
        power: 1.15,
        color: look.lampLight || '#ffb566',
      });
  }
  if (poles.length && look.lampStep !== 0) {
    const pb = new REAL.Batch();
    const c = look.pole || '#8d9296';
    pb.cyl(steel, 0, 0.5, 0, 0.17, 0.17, 1, c, 10);
    pb.cyl(steel, 0, 5.4, 0, 0.12, 0.08, 9, c, 10);
    let p0 = [0, 9.8, 0];
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      const p = [0, 9.8 + Math.sin(t * 1.4) * 0.75, t * 5.1];
      pb.bar(steel, p0, p, 0.06 - t * 0.015, c, 7);
      p0 = p;
    }
    pb.box(plain, 0, p0[1] + 0.02, 5.3, 0.36, 0.13, 0.95, '#5b6065');
    pb.box(
      REAL.glowMat(night ? 9 : 0.5),
      0,
      p0[1] - 0.06,
      5.35,
      0.27,
      0.04,
      0.7,
      night ? look.lampLight || '#ffc27a' : '#e9ebe6',
    );
    const g = pb.build();
    for (const o of g.children) {
      ctx.placeInst(
        o.geometry,
        o.material,
        poles.map(([x, y, z, r]) => ({ x, y, z, r, s: 1 })),
        { shadow: o.castShadow, cell: 500, keep: true },
      );
    }
  }
  /* boards on steel legs */
  const board = (row, x, z, rot, w = 16, up = 5) => {
    const h = w / 4;
    const y = Math.max(ground(x, z), -2) - 0.3;
    b.at(x, y, z, rot);
    const y0 = up + 0.3;
    b.box(plain, 0, y0 + h / 2, -0.18, w + 0.4, h + 0.4, 0.3, '#2a2d31');
    b.quad(
      adMat,
      [-w / 2, y0, 0],
      [w / 2, y0, 0],
      [w / 2, y0 + h, 0],
      [-w / 2, y0 + h, 0],
      null,
      ads.rect(row),
    );
    for (const px of [-w * 0.33, 0, w * 0.33]) {
      b.box(steel, px, (y0 + h) / 2 - 1, -0.55, 0.3, y0 + h + 2, 0.34, '#5f656a');
      b.bar(steel, [px, 0, -3.2], [px, y0 + h * 0.6, -0.6], 0.09, '#5f656a', 6);
      b.box(conc, px, 0.1, -0.55, 1, 0.9, 1, '#b4b0a6');
    }
    b.box(steel, 0, y0 - 0.5, 0.55, w, 0.06, 0.8, '#6b7176');
    for (let k = -1.5; k <= 1.5; k++) {
      b.bar(steel, [k * w * 0.22, y0 - 0.4, 0.4], [k * w * 0.22, y0 - 0.1, 1.3], 0.03, '#33373a', 4);
      b.box(plain, k * w * 0.22, y0 - 0.05, 1.35, 0.5, 0.22, 0.24, '#1d2023');
    }
    b.pop();
  };
  let row = seed & 7;
  for (let s = 230, k = 0; s < L - 120; s += 290, k++) {
    const i = path.idx(s);
    if (TUN[path.idx(s - 60)] || TUN[i] || TUN[path.idx(s + 60)] || Y[i] > 0.25) continue;
    const f = k % 2 ? 1 : -1;
    const off = WALL_O + 9;
    const x = X[i] + SX[i] * f * off;
    const z = Z[i] + SZ[i] * f * off;
    if (!clearOf(x, z, -8)) continue;
    const nx = -TXa[i] * 0.75 - SX[i] * f * 0.65;
    const nz = -TZa[i] * 0.75 - SZ[i] * f * 0.65;
    board(row++ % ads.rows, x, z, Math.atan2(nx, nz));
    circles.push([x, z, 12]);
  }
  /* marshals: a hut with a window on the road, someone beside it with a flag */
  const marshals = [];
  for (let s = 160, k = 0; s < L - 100; s += 330, k++) {
    const i = path.idx(s);
    if (TUN[path.idx(s - 30)] || TUN[i] || TUN[path.idx(s + 30)] || Y[i] > 0.25) continue;
    const f = k % 2 ? -1 : 1;
    const off = WALL_O + 3.4;
    const x = X[i] + SX[i] * f * off;
    const z = Z[i] + SZ[i] * f * off;
    if (!clearOf(x, z, -3)) continue;
    const rot = Math.atan2(-SX[i] * f, -SZ[i] * f);
    b.at(x, Y[i], z, rot);
    b.box(conc, 0, 0.25, 0, 3.4, 0.7, 3, '#a9a59b');
    const col = '#e0632a';
    b.box(REAL.vm('metalPlate', { macro: 0.1 }), 0, 1.35, 0, 2.6, 1.6, 2.2, col);
    b.box(REAL.vm('plain', { rough: 0.1, metal: 0.4 }), 0, 2.55, 0, 2.5, 0.85, 2.1, '#1c2a33');
    for (const [a, c2] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      b.box(plain, a * 1.26, 2.55, c2 * 1.06, 0.1, 0.9, 0.1, '#e9e7e2');
    b.box(plain, 0, 3.07, 0.2, 3.1, 0.16, 3, '#e9e7e2');
    b.box(REAL.glowMat(night ? 5 : 1.4), 0, 2.98, 1.6, 1.6, 0.12, 0.06, '#7dff9a');
    b.pop();
    const v = new V3(-2.1, 0, 0.7).applyAxisAngle(UP, rot);
    marshals.push([x + v.x, Y[i] + 0.05, z + v.z, rot]);
    flagList.push([x + v.x * 0.86, Y[i] + 2.5, z + v.z * 0.86, 0.9, k % 2 ? 'y' : 'g']);
    circles.push([x, z, 5]);
  }
  if (marshals.length) group.add(crowd(marshals, { stand: true, seed: 8, low: false }));
  const g = b.build();
  g.traverse((m) => (m.matrixAutoUpdate = false));
  group.add(g);
  (void m4, q4, one, tint);
}

/* ================================ flags ================================ */
/** Four cloths side by side: the arena's name, a chequered one, a star, a plain one. White: each flag brings its colour. */
const flagSheet = () =>
  REAL.canvas(1024, 160, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#16181c';
    g.fillRect(0, 0, 256, 22);
    g.fillRect(0, h - 22, 256, 22);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'italic 900 52px "Exo 2", system-ui, sans-serif';
    g.fillText('JET RUSH', 128, h / 2 + 3, 236);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(256 + x * 32, y * 32, 32, 32);
    g.save();
    g.translate(640, h / 2);
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * PI * 2 - PI / 2;
      g.lineTo(Math.cos(a) * (k % 2 ? 24 : 58), Math.sin(a) * (k % 2 ? 24 : 58));
    }
    g.fill();
    g.restore();
    // the weave, and the hem where it is tied
    g.fillStyle = 'rgba(0,0,0,.06)';
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(k * 256 + 2, 0, 5, h);
    }
  });
const FLAGS = ['#c22a2a', '#e8e6e0', '#27457c', '#e0a42c', '#2b7d5c', '#e8e6e0', '#22252b'];
function flags(ctx) {
  const { flagList, group } = ctx;
  const time = { value: 0 };
  if (!flagList.length) return time;
  const cloth = new THREE.PlaneGeometry(2.4, 1.45, 12, 3).translate(1.2, -0.72, 0);
  const fm = new THREE.MeshStandardMaterial({ map: flagSheet(), roughness: 0.85, side: THREE.DoubleSide });
  fm.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time;
    sh.vertexShader = `uniform float uT;\n${sh.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `float fph = instanceMatrix[ 3 ].x * 0.37 + instanceMatrix[ 3 ].z * 0.23, fk = position.x / 2.4;
float fa = uT * 7.0 + fph - position.x * 2.4 + position.y * 0.5;
vec3 objectNormal = normalize( vec3( ( cos( fa ) * 0.67 ) * fk - sin( fa ) * 0.12, 0.0, 1.0 ) );`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{ float w = instanceMatrix[ 0 ].x * instanceMatrix[ 0 ].x + instanceMatrix[ 0 ].z * instanceMatrix[ 0 ].z; float q = w < 0.3 ? 3.0 : floor( fract( instanceMatrix[ 3 ].x * 1.37 + instanceMatrix[ 3 ].z * 2.11 ) * 3.0 ); vUv = vec2( ( uv.x * 0.98 + 0.01 + q ) / 4.0, uv.y ); }
transformed.z += sin( fa ) * 0.28 * fk;
transformed.y += sin( uT * 4.3 + fph - position.x * 1.7 ) * 0.08 * fk - fk * fk * 0.16;`,
      )}`;
  };
  fm.customProgramCacheKey = () => 'flag';
  REAL.patch(fm, {});
  const list = flagList;
  const flag = new THREE.InstancedMesh(cloth, fm, list.length);
  const pole = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.045, 0.06, 1, 7).translate(0, 0.5, 0),
    REAL.mat('steel', { rough: 0.35 }),
    list.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(UP, ctx.wind);
  const col = new THREE.Color();
  list.forEach(([x, y, z, h, c], k) => {
    const s = h < 1.5 ? 0.42 : h < 4 ? 0.8 : 0.9;
    flag.setMatrixAt(k, m.compose(new V3(x, y, z), q, new V3(s, s, s)));
    flag.setColorAt(k, col.copy(REAL.C(c === 'y' ? '#f0c020' : c === 'g' ? '#1f9a48' : FLAGS[c % 7])));
    pole.setMatrixAt(k, m.compose(new V3(x, y - h, z), new THREE.Quaternion(), new V3(1, h + 0.1, 1)));
  });
  for (const o of [flag, pole]) {
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    group.add(o);
  }
  flag.userData.live = true;
  flag.name = 'flags';
  return time;
}

/* ================================ boost pads and coins ================================ */
function padsAndCoins(ctx) {
  const { path, scene } = ctx;
  const t = { value: 0 };
  let pads = null;
  if (path.pads.length) {
    // a steel plate let into the road with rows of light running along it
    const mat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      metalness: 0.7,
      roughness: 0.35,
      ...po(-5),
    });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = t;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vP; attribute vec2 aP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aP;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vP; uniform float uT;')
        .replace(
          '#include <emissivemap_fragment>',
          `{
  vec2 p = vP; float ax = abs( p.x );
  float edge = min( 2.1 - ax, min( p.y, 10.0 - p.y ) );
  if ( edge < 0.0 ) discard;
  float w = fwidth( p.y ) + 0.01;
  // chevrons: bars of small lamps
  float c = fract( ( p.y + ax * 0.75 ) / 1.6 ); float bar = smoothstep( 0.30 - w, 0.30, c ) * smoothstep( 0.62 + w, 0.62, c ) * smoothstep( 1.75, 1.68, ax );
  vec2 g = fract( p * 9.0 ) - 0.5; float dots = mix( smoothstep( 0.44, 0.26, length( g ) ), 0.55, smoothstep( 0.25, 0.8, w * 9.0 ) );
  float run = 0.35 + 0.9 * pow( 0.5 + 0.5 * sin( ( p.y / 10.0 - uT * 1.5 ) * 6.2831853 ), 3.0 );
  float rim = smoothstep( 0.1, 0.13, edge ) * smoothstep( 0.2, 0.17, edge );
  totalEmissiveRadiance += vec3( 1.0, 0.42, 0.06 ) * ( bar * dots * run * 5.5 + rim * 2.2 );
  // bolts and scratches
  diffuseColor.rgb *= 0.7 + 0.6 * rlNoise( vec2( p.x * 14.0, p.y * 0.8 ) );
}`,
        );
    };
    mat.customProgramCacheKey = () => 'pad';
    REAL.patch(mat, {});
    const gs = path.pads.map((p) => {
      const g = new THREE.PlaneGeometry(4.2, 10, 1, 6).rotateX(-PI / 2);
      const P = g.attributes.position;
      const a = [];
      const o = {};
      for (let k = 0; k < P.count; k++) {
        const [x, z] = [P.getX(k), P.getZ(k)];
        path.at(p.s + z, o);
        a.push(x, z + 5);
        const lat = p.lane * HW - x; // (seen along the way, x runs to the left)
        P.setXYZ(k, o.x + o.sx * lat, o.y + 0.075, o.z + o.sz * lat);
      }
      g.setAttribute('aP', new THREE.Float32BufferAttribute(a, 2));
      return g;
    });
    // (join them: same attributes)
    const n = gs[0].attributes.position.count;
    const out = new THREE.BufferGeometry();
    for (const [k, w] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
      ['aP', 2],
    ]) {
      const A = new Float32Array(gs.length * n * w);
      gs.forEach((g, i) => A.set(g.attributes[k].array, i * n * w));
      out.setAttribute(k, new THREE.BufferAttribute(A, w));
    }
    const idx = [];
    gs.forEach((g, i) => {
      for (let k = 0; k < g.index.count; k++) idx.push(g.index.getX(k) + i * n);
    });
    out.setIndex(idx);
    pads = new THREE.Mesh(out, mat);
    pads.receiveShadow = true;
    pads.matrixAutoUpdate = false;
    scene.add(pads);
    for (const p of path.pads) {
      const o = path.at(p.s);
      ctx.lamps.push({
        x: o.x + o.sx * p.lane * HW,
        z: o.z + o.sz * p.lane * HW,
        r: 8,
        power: ctx.night ? 0.5 : 0.12,
        color: '#ff8a30',
      });
    }
  }
  const list = path.coins.map((c) => {
    const o = path.at(c.s);
    return {
      pos: new V3(o.x + o.sx * c.lane * HW, o.y + HOVER + 0.25, o.z + o.sz * c.lane * HW),
      yaw: Math.atan2(o.tx, o.tz),
      on: true,
    };
  });
  // a struck coin: raised rim, a star on both faces, a milled edge
  const prof = [
    [0, 0.055],
    [0.7, 0.055],
    [0.76, 0.075],
    [0.82, 0.12],
    [0.96, 0.12],
    [1, 0.08],
    [1, -0.08],
    [0.96, -0.12],
    [0.82, -0.12],
    [0.76, -0.075],
    [0.7, -0.055],
    [0, -0.055],
  ];
  const disc = new THREE.LatheGeometry(
    prof.reverse().map(([x, y]) => new THREE.Vector2(x, y)),
    36,
  ).rotateX(PI / 2);
  const star = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * PI * 2 + PI / 2;
    const r = k % 2 ? 0.25 : 0.58;
    star.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const sg = new THREE.ExtrudeGeometry(shape(star), {
    depth: 0.17,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 1,
  }).translate(0, 0, -0.085);
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 1,
    roughness: 0.24,
    envMapIntensity: 1.5,
  });
  gold.color.copy(REAL.C('#ffb234'));
  gold.emissive.copy(ctx.night ? REAL.C('#c07a14', 1.1) : REAL.C('#8a4a00', 0.7));
  gold.userData.shiny = true;
  REAL.patch(gold, {});
  const mesh = new THREE.InstancedMesh(mergeGeos([disc, sg]), gold, Math.max(1, list.length));
  mesh.count = list.length;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.live = true;
  scene.add(mesh);
  return { padTime: t, coinList: list, coinMesh: mesh };
}
export { sm };
