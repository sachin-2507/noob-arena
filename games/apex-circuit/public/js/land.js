// The ground: rolling country out to the hills, and laid into it the road with its rubbered line, kerbs, grass,
// gravel, barriers and fences. Everything follows the numbers of track.js, so what you see is what the tyres feel.
import { HALF, KERB_W, clamp, lerp, smooth, fbm, vnoise, hash2 } from './track.js';
/* global REAL */

export const SECT = 14; // the circuit is drawn in this many stretches: those out of view cost nothing
const V3 = THREE.Vector3;

// racing asphalt: small sharp stones in dark binder, no cracks
{
  const S = 512;
  const n = 128; // stones across
  let F = null;
  const stones = () => {
    if (F) return F;
    F = new Float32Array(S * S * 2);
    const c = S / n;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const [ci, cj] = [Math.floor(x / c), Math.floor(y / c)];
        let [d1, d2, k] = [9, 9, 0];
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++) {
            const [i, j] = [(ci + u + n) % n, (cj + v + n) % n];
            const dx = x / c - (ci + u + hash2(i, j));
            const dy = y / c - (cj + v + hash2(i + 500, j));
            const d = Math.abs(dx) * 0.55 + Math.abs(dy) * 0.45 + Math.hypot(dx, dy) * 0.5;
            if (d < d1) {
              d2 = d1;
              d1 = d;
              k = hash2(i, j + 900);
            } else if (d < d2) d2 = d;
          }
        F[(y * S + x) * 2] = clamp((d2 - d1) * 1.9, 0, 1);
        F[(y * S + x) * 2 + 1] = k;
      }
    return F;
  };
  REAL.RECIPES.tarmac = {
    tile: 1.2,
    rough: 0.9,
    bump: 0.75,
    px(o, x, y) {
      const N = REAL.noise;
      const f = stones();
      const i = (y * S + x) * 2;
      const [h, k] = [f[i], f[i + 1]];
      const g = N.at(N.grain(), x, y);
      const c = N.at(N.cloud(), x, y);
      const v = (0.3 + (0.08 + 0.24 * k * k) * smooth(0.05, 0.4, h)) * (0.9 + 0.2 * c) + (g - 0.5) * 0.07;
      o.r = v * 0.985;
      o.g = v;
      o.b = v * 0.975;
      o.h = h * (0.5 + 0.5 * k) + g * 0.15;
    },
  };
}
/** Heights of the country round the circuit. */
export function makeGround(T) {
  const { N, PX, PY, PZ, LX, LZ, DS } = T;
  let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < N; i++) {
    x0 = Math.min(x0, PX[i]);
    x1 = Math.max(x1, PX[i]);
    z0 = Math.min(z0, PZ[i]);
    z1 = Math.max(z1, PZ[i]);
  }
  // how far the road's own strip of ground reaches on either side
  const rim = [0, 1].map((s) => {
    const o = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const inside = (s ? -1 : 1) * T.K2[i];
      o[i] = T.wall[s][i] + 14;
      if (inside > 0) o[i] = Math.max(T.wall[s][i] + 1.5, Math.min(o[i], 0.9 / inside));
    }
    return T.soft(o, 6);
  });
  const side = (i, lat) => PY[i] + T.lean(i, lat);
  /** Nearest piece of road: { i, d, lat }. */
  const near = (x, z) => {
    const q = T.nearest(x, z);
    if (!q) return null;
    q.lat = (x - PX[q.i]) * LX[q.i] + (z - PZ[q.i]) * LZ[q.i];
    return q;
  };
  const few = [];
  for (let i = 0; i < N; i += 6) few.push([PX[i], PY[i], PZ[i]]);
  function raw(x, z) {
    let w = 0;
    let h = 0;
    let dd = 1e12;
    for (const p of few) {
      const dx = x - p[0];
      const dz = z - p[2];
      const d2 = dx * dx + dz * dz + 9;
      if (d2 < dd) dd = d2;
      const k = 1 / (d2 * d2);
      w += k;
      h += k * p[1];
    }
    const d = Math.sqrt(dd);
    h /= w;
    if (d < 60) {
      const q = near(x, z);
      if (q) h = lerp(side(q.i, q.lat), h, smooth(27, 44, q.d));
    }
    // the paddock behind the pits is level
    if (d < 100) {
      const q = near(x, z);
      const s = q && (q.i > N / 2 ? q.i - N : q.i) * DS;
      if (q && q.lat > 0 && s > -190 && s < 230) {
        const k =
          smooth(-185, -135, s) *
          (1 - smooth(165, 225, s)) *
          smooth(20, 27, q.lat) *
          (1 - smooth(64, 88, q.lat));
        if (k > 0)
          return lerp(h + smooth(26, 110, d) * (fbm(x / 62, z / 62, 3) - 0.5) * 5, side(q.i, 11) - 0.16, k);
      }
    }
    // swells near the road, hills beyond, mountains at the edge of sight
    h += smooth(26, 110, d) * (fbm(x / 62, z / 62, 3) - 0.5) * 5;
    h += smooth(70, 420, d) * (fbm(x / 230 + 5, z / 230, 4) - 0.4) * 52;
    const far = smooth(450, 2600, d);
    if (far > 0) {
      const r = 1 - Math.abs(fbm(x / 1900 + 9, z / 1900 + 3, d > 2500 ? 2 : 3) * 2 - 1);
      h += far * (r * r * 330 - 110) + smooth(1500, 5000, d) * 330 * fbm(x / 2600, z / 2600 + 7, 2);
    }
    return h;
  }
  /* a grid that is fine round the circuit and ever coarser towards the horizon */
  const CELL = 7.5;
  const axis = (a, b) => {
    const out = [];
    const [lo, hi] = [a - 90, b + 90];
    const n = Math.ceil((hi - lo) / CELL);
    let s = CELL;
    const low = [];
    for (let v = lo - s; v > lo - 5600; v -= s *= 1.095) low.push(v);
    out.push(...low.reverse());
    for (let i = 0; i <= n; i++) out.push(lo + i * CELL);
    s = CELL;
    for (let v = lo + n * CELL + s; v < hi + 5600; v += s *= 1.095) out.push(v);
    return out;
  };
  const gx = axis(x0, x1);
  const gz = axis(z0, z1);
  const nx = gx.length;
  const nz = gz.length;
  const H = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = raw(gx[i], gz[j]);
  const find = (g, v) => {
    let a = 0;
    let b = g.length - 2;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (g[m] <= v) a = m;
      else b = m - 1;
    }
    return a;
  };
  /** Height of the country at x, z (not of the road). */
  function height(x, z) {
    const i = find(gx, x);
    const j = find(gz, z);
    const u = clamp((x - gx[i]) / (gx[i + 1] - gx[i]), 0, 1);
    const v = clamp((z - gz[j]) / (gz[j + 1] - gz[j]), 0, 1);
    const k = j * nx + i;
    return u + v <= 1
      ? H[k] + (H[k + 1] - H[k]) * u + (H[k + nx] - H[k]) * v
      : H[k + nx + 1] + (H[k + nx] - H[k + nx + 1]) * (1 - u) + (H[k + 1] - H[k + nx + 1]) * (1 - v);
  }
  /** Height beside the road, out to the rim of its strip. */
  function beside(i, lat) {
    const s = lat >= 0 ? 0 : 1;
    const a = Math.abs(lat);
    const y = side(i, lat);
    if (a <= HALF) return y;
    const r = rim[s][i];
    const w = T.wall[s][i];
    const k = smooth(Math.min(w + 1.5, r - 1), r, a);
    if (k <= 0) return y - 0.03;
    const x = PX[i] + LX[i] * lat;
    const z = PZ[i] + LZ[i] * lat;
    return lerp(y - 0.03, height(x, z) - 0.3, k);
  }
  /** Where something stands: on the strip if it is near the road, on the country if not. */
  function stand(x, z) {
    const q = near(x, z);
    if (q && Math.abs(q.lat) < rim[q.lat >= 0 ? 0 : 1][q.i] && q.d < 60)
      return Math.max(beside(q.i, q.lat), height(x, z) - 0.25);
    return height(x, z);
  }
  /** A place by metres round the lap and metres to the side. */
  function spot(s, lat = 0, up = 0) {
    const i = T.at(s);
    const x = PX[i] + LX[i] * lat;
    const z = PZ[i] + LZ[i] * lat;
    return { x, y: beside(i, lat) + up, z, yaw: T.yaw[i], i, lat };
  }
  return { T, gx, gz, nx, nz, H, height, beside, stand, spot, near, rim, box: [x0, x1, z0, z1], DS };
}

/** The country itself. */
export function landMesh(G, { low }) {
  const { T, gx, gz, nx, nz, H, rim } = G;
  const pos = new Float32Array(nx * nz * 3);
  const col = new Float32Array(nx * nz * 3);
  const c = new THREE.Color();
  const tones = ['#8f9a5c', '#7d9450', '#a8a468', '#c2b27a', '#86985a', '#9aa062'].map((h) =>
    REAL.C(h, 1.75),
  );
  const wood = REAL.C('#34452a', 1.9);
  const rock = REAL.C('#8b8a86', 1.6);
  const near0 = REAL.C('#a7ab7e', 1.62);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const [x, z] = [gx[i], gz[j]];
      let y = H[k];
      const q = G.near(x, z);
      let d = 1e9;
      if (q) {
        d = q.d;
        const r = rim[q.lat >= 0 ? 0 : 1][q.i];
        // sunk under the road's own strip of ground
        y -= 2.2 * (1 - smooth(r - 7, r - 0.5, q.d));
      }
      pos.set([x, y, z], k * 3);
      // meadows near by; farther off fields of many tones, with woods between them
      const out = Math.max(Math.abs(x - T.cx) - 560, Math.abs(z - T.cz) - 470, 0);
      const fx = Math.floor(x / 190 + vnoise(x / 260, z / 260) * 1.6);
      const fz = Math.floor(z / 150 + vnoise(x / 260 + 9, z / 260) * 1.6);
      c.copy(tones[Math.floor(hash2(fx, fz) * tones.length)]);
      c.lerp(near0, 1 - smooth(20, 320, out + (d < 1e8 ? 0 : 60)) * 0.95);
      const w = smooth(0.46, 0.56, fbm(x / 420 + 3, z / 420 + 8, 4)) * smooth(140, 420, out);
      const high = smooth(90, 210, y) * smooth(700, 1500, out);
      c.lerp(wood, Math.max(w, high * 0.85));
      c.lerp(rock, smooth(430, 640, y) * 0.8);
      const v = 0.9 + 0.2 * vnoise(x / 23, z / 23);
      col.set([c.r * v, c.g * v, c.b * v], k * 3);
    }
  // cut into squares: what lies out of view is not drawn
  const g0 = new THREE.BufferGeometry();
  g0.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g0.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g0.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nx * nz * 2), 2));
  const all = [];
  for (let j = 0; j < nz - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i;
      all.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1);
    }
  g0.setIndex(all);
  g0.computeVertexNormals();
  const out = new THREE.Group();
  const mat = REAL.vm('grass', { macro: 0.32, matte: true, tile: 2.6 });
  const P = low ? 5 : 7;
  const v = new V3();
  for (let b = 0; b < P; b++)
    for (let a = 0; a < P; a++) {
      const [i0, i1] = [Math.floor((a * (nx - 1)) / P), Math.floor(((a + 1) * (nx - 1)) / P)];
      const [j0, j1] = [Math.floor((b * (nz - 1)) / P), Math.floor(((b + 1) * (nz - 1)) / P)];
      const idx = [];
      const box = new THREE.Box3();
      for (let j = j0; j < j1; j++)
        for (let i = i0; i < i1; i++) {
          const k = j * nx + i;
          idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1);
          for (const q of [k, k + nx + 1])
            box.expandByPoint(v.set(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]));
        }
      const g = new THREE.BufferGeometry();
      Object.assign(g.attributes, g0.attributes);
      g.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
      box.expandByScalar(4);
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.userData.shade = true; // throws its shadow in the big picture, not in the sharp one
      out.add(m);
    }
  return out;
}

/* ================================ strips along the road ================================ */
/** One long strip: rows(i) gives the points across it, [x, y, z, r, g, b, a, u, v, ...extra] each, or null for a gap. */
class Strip {
  constructor(material, extra = 0, alpha = false) {
    Object.assign(this, { material, extra, alpha, pos: [], col: [], uv: [], ex: [], idx: [] });
    this.last = null;
  }
  row(P) {
    if (!P) {
      this.last = null;
      return;
    }
    const base = this.pos.length / 3;
    for (const p of P) {
      this.pos.push(p[0], p[1], p[2]);
      if (this.alpha) this.col.push(p[3], p[4], p[5], p[6]);
      else this.col.push(p[3], p[4], p[5]);
      this.uv.push(p[7] || 0, p[8] || 0);
      for (let k = 0; k < this.extra; k++) this.ex.push(p[9 + k]);
    }
    if (this.last !== null)
      for (let k = 0; k < P.length - 1; k++) {
        const a = this.last + k;
        const b = base + k;
        this.idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    this.last = base;
  }
  mesh({ cast = false, order = 0, flat = false } = {}) {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    const F = THREE.Float32BufferAttribute;
    g.setAttribute('position', new F(this.pos, 3));
    g.setAttribute('color', new F(this.col, this.alpha ? 4 : 3));
    g.setAttribute('uv', new F(this.uv, 2));
    if (this.extra) g.setAttribute('aRoad', new F(this.ex, this.extra));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : this.idx);
    if (flat)
      g.setAttribute(
        'normal',
        new F(
          this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3,
        ),
      );
    else g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.material);
    m.castShadow = cast;
    m.receiveShadow = true;
    m.renderOrder = order;
    return m;
  }
}

/** Adds to what a material of real.js does with its colour and roughness; `vRoad` runs along the road. */
function along(m, n, map, rough = '', key = '') {
  const before = m.onBeforeCompile;
  const was = m.customProgramCacheKey;
  const T4 = `vec${n}`;
  m.onBeforeCompile = function (sh, r) {
    before.call(this, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute ${T4} aRoad; varying ${T4} vRoad;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying ${T4} vRoad; float rdShine = 0.0;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n`)
      .replace('#include <roughnessmap_fragment>', `${map}\n#include <roughnessmap_fragment>`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${rough}`);
  };
  m.customProgramCacheKey = function () {
    return `${was.call(this)}|${key}`;
  };
  return m;
}

// vRoad: metres from the middle, metres from the racing line, metres round the lap, how much rubber lies here
const ROAD_MAP = /* glsl */ `{
  float lat = vRoad.x, off = vRoad.y, s = vRoad.z;
  float w = max( fwidth( lat ), 0.002 );
  float n1 = rlNoise( vec2( lat * 7.0, s * 0.11 ) ), n2 = rlNoise( vec2( lat * 1.3 + 4.0, s * 0.021 ) );
  // it was laid in three lanes, on different days
  float lane = ( lat + 6.5 ) / 4.3334;
  float day = fract( sin( floor( lane ) * 12.9 + floor( s / 393.0 + floor( lane ) * 0.31 ) * 78.2 ) * 43758.5 );
  diffuseColor.rgb *= 0.93 + 0.12 * day;
  float seam = abs( fract( lane + 0.5 ) - 0.5 ) * 4.3334;
  diffuseColor.rgb *= 1.0 - 0.42 * ( 1.0 - smoothstep( 0.012, 0.02 + w, seam + n1 * 0.012 ) ) * min( 1.0, 0.03 / w );
  // rubber, worked in where everyone drives: broad, with the two tracks of the tyres in it
  float worn = vRoad.w * ( 0.55 + 0.75 * n2 );
  float band = exp( - pow( off / 1.95, 2.0 ) );
  float two = exp( - pow( ( abs( off ) - 0.84 ) / 0.36, 2.0 ) );
  float rub = clamp( ( band * 0.44 + two * 0.2 * ( 0.6 + 0.8 * n1 ) ) * worn, 0.0, 0.8 );
  // single black marks where someone braked too late
  float m1 = smoothstep( 0.8, 0.9, rlNoise( vec2( lat * 5.2 + 31.0, s * 0.028 ) ) ) * smoothstep( 0.35, 0.6, rlNoise( vec2( lat * 0.6, s * 0.06 + 9.0 ) ) );
  rub = max( rub, m1 * clamp( vRoad.w * 0.75 - 0.2, 0.0, 0.7 ) * exp( - pow( off / 3.2, 2.0 ) ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.011, 0.011, 0.012 ), rub );
  // crumbs of rubber and dust lie outside the line
  float dust = smoothstep( 2.2, 4.6, abs( off ) ) * ( 0.4 + 0.6 * n2 );
  diffuseColor.rgb *= 1.0 + 0.2 * dust;
  // the white lines at both edges
  float e = abs( abs( lat ) - 6.33 );
  float ink = ( 1.0 - smoothstep( 0.075 - w * 0.5, 0.075 + w * 0.5, e ) ) * ( 0.72 + 0.28 * rlNoise( vRlW.xz * 9.0 ) ) * ( 1.0 - 0.45 * rub );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.48, 0.47, 0.45 ), ink );
  rdShine = rub * 0.1 + ink * 0.15;
}`;
// vRoad: metres past the edge of the road, metres round the lap, rubber
const KERB_MAP = /* glsl */ `{
  float d = vRoad.x, s = vRoad.y;
  float w = max( fwidth( s ), 0.002 );
  float q = abs( fract( s / 3.0 ) - 0.5 ) * 3.0; // 0..1.5: red below .75
  float red = 1.0 - smoothstep( 0.75 - w * 0.7, 0.75 + w * 0.7, q );
  float chip = smoothstep( 0.62, 0.86, rlNoise( vRlW.xz * 3.1 ) * 0.55 + rlNoise( vRlW.xz * 13.0 ) * 0.45 );
  vec3 paint = mix( vec3( 0.46, 0.45, 0.42 ), vec3( 0.27, 0.012, 0.004 ), red );
  diffuseColor.rgb = mix( diffuseColor.rgb * 0.45, paint * ( 0.6 + 0.6 * diffuseColor.g ), 0.985 - chip * 0.16 );
  // ribs across it, and the black of the tyres that ride it
  float rib = fract( s / 0.3 );
  diffuseColor.rgb *= mix( 1.0, 0.72 + 0.42 * smoothstep( 0.0, 0.8, rib ) * ( 1.0 - smoothstep( 0.93, 1.0, rib ) ), clamp( 1.0 - w * 7.0, 0.0, 1.0 ) * smoothstep( 0.08, 0.3, d ) );
  float k = exp( - pow( ( d - 0.35 ) / 0.5, 2.0 ) ) * vRoad.z * ( 0.35 + 0.8 * rlNoise( vec2( d * 9.0, s * 0.12 ) ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.025 ), clamp( k * 0.62, 0.0, 0.8 ) );
}`;

/** The road and all that lies along it, in SECT groups. Gives { sect, wet: [materials whose wetness can change] }. */
export function layRoad(G, { low }) {
  const { T } = G;
  const { N, DS, PX, PZ, LX, LZ } = T;
  const step = 2; // samples from row to row
  const vis = T.speeds({ mu: 1.24, cl: 0.0014, brake: 11 });
  /* how much rubber lies where: most where they brake and turn */
  const rub = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const slow = clamp((vis[i] - vis[(i + 8) % N]) * 0.55, 0, 1);
    rub[i] = 0.62 + slow * 0.65 + clamp(Math.abs(T.LK[i]) * 26, 0, 0.5);
  }
  rub.set(T.soft(rub, 10));

  const wetO = { wet: 0.001, puddles: 0.001 };
  const roadM = along(
    REAL.vm('tarmac', { tile: 1.2, macro: 0.1, ...wetO, color: '#9fa39a', road: 1 }),
    4,
    ROAD_MAP,
    'roughnessFactor = clamp( roughnessFactor - rdShine, 0.05, 1.0 );',
    'road',
  );
  const kerbM = along(
    REAL.vm('concreteFloor', { tile: 1.7, macro: 0, ...wetO, road: 1 }),
    3,
    KERB_MAP,
    'roughnessFactor *= 0.8;',
    'kerb',
  );
  const grassM = REAL.vm('grass', { macro: 0.32, matte: true, tile: 2.6 });
  const soft = (m) => {
    m.transparent = true;
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -1;
    return m;
  };
  const gravelM = soft(REAL.vm('ballast', { tile: 1.15, macro: 0.2, matte: true, road: 2 }));
  const apronM = soft(REAL.vm('tarmac', { tile: 1.9, macro: 0.2, ...wetO, color: '#c2c0bc', road: 2 }));
  const at = (i, lat, y) => [PX[i] + LX[i] * lat, y, PZ[i] + LZ[i] * lat];
  const sect = [];
  const green = REAL.C('#9da775', 1.62);
  const near0 = REAL.C('#a7ab7e', 1.62);
  const dry = REAL.C('#b0a57e', 1.75);
  const c = new THREE.Color();
  const wave = (i, k, f = 0.09, a = 1) => (fbm(i * DS * f + k * 37.7, k * 11.3, 3) - 0.5) * 2 * a;
  for (let q = 0; q < SECT; q++) {
    const g = new THREE.Group();
    const a0 = Math.round((q * N) / SECT / step) * step;
    const a1 = Math.round(((q + 1) * N) / SECT / step) * step;
    const road = new Strip(roadM, 4);
    const kerbs = [new Strip(kerbM, 3), new Strip(kerbM, 3)];
    const verge = [new Strip(grassM), new Strip(grassM)];
    const grav = [new Strip(gravelM, 0, true), new Strip(gravelM, 0, true)];
    const apr = [new Strip(apronM, 0, true), new Strip(apronM, 0, true)];
    for (let r = a0; r <= a1; r += step) {
      const i = r % N;
      const s = r * DS;
      const row = [];
      const cols = low ? 6 : 10;
      for (let k = 0; k <= cols; k++) {
        const lat = lerp(HALF, -HALF, k / cols);
        row.push([...at(i, lat, G.beside(i, lat)), 1, 1, 1, 1, 0, 0, lat, lat - T.line[i], s, rub[i]]);
      }
      road.row(row);
      for (const sd of [0, 1]) {
        const sg = sd ? -1 : 1;
        const put = (strip, list) => strip.row(sd ? list.reverse() : list);
        const L = (d) => sg * (HALF + d);
        /* kerbs, rising from nothing at their ends */
        const on = (j) => T.kerb[sd][(j + N) % N];
        if (on(i) || on(i - step) || on(i + step)) {
          let end = 0;
          while (end < 4 && on(i - end) && on(i + end)) end++;
          const h = end / 4;
          const kr = 0.5 + 0.7 * clamp(1 - Math.abs(T.line[i] - sg * (HALF - 1.2)) / 2, 0, 1);
          const y0 = G.beside(i, L(0));
          const K = [
            [1.3, -0.05],
            [1.25, T.kerbH(1.25) * h],
            [0.8, T.kerbH(0.8) * h],
            [0.5, T.kerbH(0.5) * h],
            [0.25, T.kerbH(0.25) * h],
            [0.02, 0.006 * h],
            [-0.02, -0.01],
          ].map(([d, up]) => [...at(i, L(d), y0 - T.BANK[i] * sg * d + up), 1, 1, 1, 1, 0, 0, d, s, kr]);
          put(kerbs[sd], K);
        } else kerbs[sd].row(null);
        /* grass to the barrier and on into the country */
        const w = T.wall[sd][i];
        const rim = G.rim[sd][i];
        const gl = [
          rim,
          lerp(w, rim, 0.72),
          lerp(w, rim, 0.45),
          lerp(w, rim, 0.2),
          w,
          lerp(HALF, w, 0.72),
          lerp(HALF, w, 0.42),
          HALF + 0.9,
          HALF,
        ];
        const list = gl.map((lat) => {
          const v = 0.92 + 0.16 * vnoise(s / 9 + sd * 50, lat / 2.4);
          // worn and dry right beside the road
          c.copy(green).lerp(near0, smooth(w, rim, lat));
          c.lerp(dry, 0.75 * (1 - smooth(HALF + 0.5, HALF + 3, lat)) * (0.6 + 0.6 * vnoise(s / 14, sd * 9)));
          return [
            ...at(i, sg * lat, G.beside(i, sg * lat) - (lat === HALF ? 0.02 : 0)),
            c.r * v,
            c.g * v,
            c.b * v,
            1,
          ];
        });
        put(verge[sd], list);
        /* tarmac to run on to */
        const ap = T.apron[sd][i];
        if (ap > 0.5) {
          const e = HALF + ap + wave(r, 3 + sd, 0.2, 0.12);
          const Y = (l) => G.beside(i, sg * l) + 0.022;
          const t = 0.95;
          put(apr[sd], [
            [...at(i, sg * (e + 0.3), Y(e + 0.3) - 0.01), t, t, t, 0],
            [...at(i, sg * e, Y(e)), t, t, t, 1],
            [...at(i, sg * lerp(HALF, e, 0.5), Y(lerp(HALF, e, 0.5))), t, t, t, 1],
            [...at(i, sg * HALF, Y(HALF) - 0.03), t, t, t, 1],
          ]);
        } else apr[sd].row(null);
        /* gravel */
        const gi = T.gravelIn(sd, i);
        const go = w - 1.1 + wave(r, 9 + sd, 0.13, 0.18);
        if (go - gi > 0.7) {
          const e = gi + wave(r, 13 + sd, 0.16, 0.32);
          const mid = lerp(e, go, 0.5);
          // raked into long furrows
          const Y = (l, up) => G.beside(i, sg * l) + up;
          const f = (lat) => {
            const v = 0.92 + 0.2 * vnoise(s / 5, lat * 1.4);
            return [1.12 * v, 1.0 * v, 0.8 * v];
          };
          put(grav[sd], [
            [...at(i, sg * (go + 0.25), Y(go + 0.25, 0.01)), ...f(go), 0],
            [...at(i, sg * (go - 0.15), Y(go - 0.15, 0.045)), ...f(go), 1],
            [...at(i, sg * lerp(mid, go, 0.5), Y(lerp(mid, go, 0.5), 0.05)), ...f(go - 1), 1],
            [...at(i, sg * mid, Y(mid, 0.05)), ...f(mid), 1],
            [...at(i, sg * lerp(e, mid, 0.5), Y(lerp(e, mid, 0.5), 0.05)), ...f(e + 1), 1],
            [...at(i, sg * (e + 0.2), Y(e + 0.2, 0.03)), ...f(e), 1],
            [...at(i, sg * (e - 0.25), Y(e - 0.25, 0.012)), ...f(e), 0],
          ]);
        } else grav[sd].row(null);
      }
    }
    const add = (m) => m && g.add(m);
    add(road.mesh({ order: 1 }));
    for (const sd of [0, 1]) {
      add(verge[sd].mesh());
      add(kerbs[sd].mesh({ order: 1 }));
      add(apr[sd].mesh({ order: -5, flat: true }));
      add(grav[sd].mesh({ order: -4 }));
    }
    g.userData.from = a0;
    g.userData.to = a1;
    sect.push(g);
  }
  return { sect, wet: [roadM, kerbM, apronM], roadM };
}

/* ================================ barriers ================================ */
/** What stands at the edge: 0 steel rails, 1 a wall of tyres, 2 concrete. */
export function barrierKinds(T) {
  const { N, DS } = T;
  const kind = [new Uint8Array(N), new Uint8Array(N)];
  const m = (d) => Math.round(d / DS);
  for (const c of T.corners) {
    if (c.r > 150) continue;
    const o = c.dir > 0 ? 1 : 0;
    const n = Math.min(c.n, m(150)) + m(26);
    for (let k = m(6); k < n; k++) kind[o][(c.from + k) % N] = 1;
  }
  for (let k = T.pit.from; k < T.pit.to; k++) kind[0][(k + N) % N] = 2;
  for (let k = -m(95); k < m(175); k++) kind[1][(k + N) % N] = 2;
  return kind;
}
const PAINT = ['#d9d8d2', '#b3161c', '#d9d8d2', '#1c4f9c'];
/** Rails, walls, tyres and fences, added to the groups of layRoad. */
export function barriers(G, sect, { low }) {
  const { T } = G;
  const { N, DS, PX, PZ, LX, LZ } = T;
  const kind = barrierKinds(T);
  const steelM = REAL.vm('steel', { rough: 0.5, metal: 0.55, macro: 0.25, tile: 1.6 });
  const wallM = REAL.vm('concrete', { tile: 2.6, macro: 0.3, foot: 0.9 });
  const mesh = REAL.cutout(
    64,
    64,
    (g) => {
      g.strokeStyle = '#a4aaad';
      g.lineWidth = 3.4;
      for (let k = -64; k <= 64; k += 32) {
        g.beginPath();
        g.moveTo(k, 0);
        g.lineTo(k + 64, 64);
        g.moveTo(k + 64, 0);
        g.lineTo(k, 64);
        g.stroke();
      }
    },
    [150, 156, 159],
  );
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping;
  const wire = REAL.patch(
    new THREE.MeshStandardMaterial({
      map: mesh,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.5,
      metalness: 0.4,
      vertexColors: true,
    }),
    {},
  );
  wire.userData.noShadow = true;
  /* a stack of five tyres, its outside only */
  const R = 0.31;
  const prof = [];
  for (let k = 0; k < 5; k++)
    for (const [r, y] of low
      ? [
          [0.86, 0.02],
          [1, 0.5],
        ]
      : [
          [0.82, 0.01],
          [0.985, 0.27],
          [0.985, 0.73],
        ])
      prof.push(new THREE.Vector2(R * r, (k + y) * 0.205));
  prof.push(new THREE.Vector2(R * 0.8, 1.03), new THREE.Vector2(R * 0.55, 1.0));
  const white = (g) =>
    g.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3),
    );
  const stackG = white(new THREE.LatheGeometry(prof, low ? 7 : 10));
  // from further off: a ring and a groove for each tyre
  const plainG = low
    ? stackG
    : white(
        new THREE.LatheGeometry(
          [0, 1, 2, 3, 4]
            .flatMap((k) => [new THREE.Vector2(R * 0.86, k * 0.205), new THREE.Vector2(R, (k + 0.5) * 0.205)])
            .concat(new THREE.Vector2(R * 0.7, 1.03)),
          6,
        ),
      );
  const stackM = REAL.vm('plain', { rough: 0.9, stack: 1 });
  const each = 2; // samples between rows
  for (const [q, g] of sect.entries()) {
    const { from, to } = g.userData;
    const rails = [new Strip(steelM), new Strip(steelM)];
    const walls = [new Strip(wallM), new Strip(wallM)];
    const wires = [new Strip(wire), new Strip(wire)];
    const b = new REAL.Batch();
    const stacks = [];
    const P = (i, lat, y) => [PX[i] + LX[i] * lat, y, PZ[i] + LZ[i] * lat];
    for (let r = from; r <= to; r += each) {
      const i = r % N;
      const s = r * DS;
      for (const sd of [0, 1]) {
        const sg = sd ? -1 : 1;
        const w = T.wall[sd][i];
        const k0 = kind[sd][i];
        const kn = kind[sd][(i + each) % N];
        const back = k0 === 1 ? 1.45 : 0;
        const y0 = G.beside(i, sg * w);
        const put = (strip, list) => strip.row(sd ? list : list.reverse());
        if (k0 !== 2) {
          /* three rails, each pressed into two waves */
          const list = [];
          const beams = 3;
          for (let j = 0; j < beams; j++) {
            const yb = y0 + 0.1 + j * 0.315;
            for (const [d, h] of low
              ? [
                  [0, 0],
                  [-0.07, 0.08],
                  [-0.07, 0.23],
                  [0, 0.31],
                ]
              : [
                  [0, 0],
                  [-0.075, 0.055],
                  [-0.075, 0.1],
                  [-0.01, 0.135],
                  [-0.01, 0.17],
                  [-0.075, 0.205],
                  [-0.075, 0.25],
                  [0, 0.31],
                ])
              list.push([...P(i, sg * (w + back + 0.075 + d), yb + h), 0.42, 0.43, 0.44, 1]);
          }
          put(rails[sd], list);
          if (kn === 2) rails[sd].row(null);
          if (((r - from) / each) % 1 === 0 && r < to) {
            const [x, , z] = P(i, sg * (w + back + 0.14), 0);
            b.at(x, y0 + 0.5, z, T.yaw[i]);
            b.box(steelM, 0, 0, 0, 0.08, 1.16, 0.13, '#a9acad', 'y');
            b.pop();
          }
        } else rails[sd].row(null);
        if (k0 === 2) {
          const h = sd === 0 ? 1.12 : 1.0;
          const prf = [
            [0, 0],
            [0, h - 0.05],
            [0.04, h],
            [0.34, h],
            [0.34, 0],
          ];
          const v = 0.93;
          put(
            walls[sd],
            prf.map(([d, up]) => [...P(i, sg * (w + d), y0 + up - 0.02), v, v, v * 0.98, 1, s, d + up]),
          );
        } else walls[sd].row(null);
        /* tyres */
        if (k0 === 1 && r < to) {
          const l = each * DS;
          for (let a = 0; a < l - 0.05; a += 0.61) {
            const f = a / l;
            const j = (i + each) % N;
            const o = lerp(w, T.wall[sd][j], f) + 0.33;
            const x = lerp(PX[i] + LX[i] * sg * o, PX[j] + LX[j] * sg * o, f);
            const z = lerp(PZ[i] + LZ[i] * sg * o, PZ[j] + LZ[j] * sg * o, f);
            const tone = PAINT[Math.floor((s + a) / 4.9) % 4];
            stacks.push([x, y0 - 0.02, z, tone, sg, i]);
          }
          // the rows behind, as one dark mass
          const [x, , z] = P(i, sg * (w + 0.95), 0);
          b.at(x, y0 + 0.5, z, T.yaw[i]);
          b.box(REAL.vm('plain', { rough: 0.95 }), 0, 0, l / 2, 0.6, 1.0, l + 0.08, '#141415', 'y');
          b.pop();
        }
        /* fences behind the barrier: along the straight in front of the people, and outside every corner */
        const tall = k0 === 1 || (k0 === 2 && sd === 1);
        if (tall) {
          const o = w + (k0 === 1 ? 1.75 : 0.2);
          const y1 = y0 + (k0 === 1 ? 0 : 1.0);
          const top = y0 + 3.7;
          put(wires[sd], [
            [...P(i, sg * o, y1), 1, 1, 1, 1, s / 0.28, 0],
            [...P(i, sg * o, top - 0.6), 1, 1, 1, 1, s / 0.28, (top - 0.6 - y1) / 0.28],
            [...P(i, sg * (o - 0.55), top), 1, 1, 1, 1, s / 0.28, (top + 0.2 - y1) / 0.28],
          ]);
          if ((r / each) % 2 === 0 && r < to) {
            const [x, , z] = P(i, sg * (o + 0.05), 0);
            const pole = REAL.vm('steel', { rough: 0.5, metal: 0.6 });
            b.cyl(pole, x, (y1 + top - 0.6) / 2, z, 0.045, 0.045, top - 0.6 - y1, '#8d9295', 6);
            const [x2, , z2] = P(i, sg * (o - 0.55), 0);
            b.bar(pole, [x, top - 0.6, z], [x2, top, z2], 0.04, '#8d9295', 5);
          }
          for (const y of low ? [] : [top - 0.62, y1 + 1.1]) {
            const j = (i + each) % N;
            if (r < to && kind[sd][j] === k0) {
              const oj = T.wall[sd][j] + (k0 === 1 ? 1.75 : 0.2);
              const yj = G.beside(j, sg * T.wall[sd][j]);
              b.bar(
                REAL.vm('steel', { rough: 0.5, metal: 0.6 }),
                P(i, sg * o, y),
                P(j, sg * oj, y - y0 + yj),
                0.012,
                '#8d9295',
                4,
              );
            }
          }
        } else wires[sd].row(null);
      }
    }
    for (const sd of [0, 1]) {
      const r = rails[sd].mesh({ cast: true });
      if (r) g.add(r);
      const w = walls[sd].mesh({ cast: true });
      if (w) g.add(w);
      const f = wires[sd].mesh({ order: 2 });
      if (f) g.add(f);
    }
    if (stacks.length) {
      const im = new THREE.InstancedMesh(stackG, stackM, stacks.length);
      const M = new THREE.Matrix4();
      const Q = new THREE.Quaternion();
      const E = new THREE.Euler();
      const box = new THREE.Box3();
      stacks.forEach(([x, y, z, tone], k) => {
        const j = REAL.hash(k, q);
        M.compose(
          new V3(x, y, z),
          Q.setFromEuler(E.set((j - 0.5) * 0.04, j * 6, (REAL.hash(k, 7) - 0.5) * 0.04)),
          new V3(1, 0.98 + j * 0.05, 1),
        );
        im.setMatrixAt(k, M);
        const c = REAL.C(tone, 0.72 + REAL.hash(k, 3) * 0.3);
        im.setColorAt(k, c);
        box.expandByPoint(new V3(x, y, z));
      });
      im.receiveShadow = true; // (the rows behind cast the shadow)
      g.userData.stacks = [im, stackG, plainG];
      im.userData.sphere = box.expandByScalar(1.2).getBoundingSphere(new THREE.Sphere());
      im.frustumCulled = false; // (its stretch is hidden as a whole, see world.js)
      g.add(im);
    }
    g.userData.b = b;
  }
  return kind;
}
export { KERB_W, Strip };
