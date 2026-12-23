// What flies about in a race: knee sliders and footpegs throwing sparks, a bike on its side showering them, blue
// smoke off a sliding tyre, gravel and grass thrown up, flames popping from the exhausts, dust in the wake.
// All particles live in two fixed pools (additive glow, and soft alpha smoke), each drawn as ONE instanced
// mesh of camera-facing quads that can stretch along a streak. Nothing is allocated per frame.
//
//   const fx = createFx(scene, { quality: 'low' | 'medium' | 'high' });
//   race.on.fx = (type, data) => fx.event(type, data);   // events from race.js
//   fx.update(dt, race);                                // once per frame, after race.frame()
//   fx.clear();                                         // drop every particle (restart)
//   fx.dispose();                                       // remove from the scene and free the GPU buffers
import { GLOWING, OVER } from './mask.js';

const DENSITY = { low: 0.4, medium: 0.7, high: 1, auto: 0.85 };
const SIZES = { low: [420, 300], medium: [800, 520], high: [1100, 700], auto: [1100, 700] };

// colours as you would pick them on a screen (the shader turns them into light)
const C = {
  sparkHot: [1, 0.94, 0.74],
  spark: [1, 0.66, 0.24],
  sparkEnd: [0.8, 0.16, 0.03],
  plastic: [0.1, 0.1, 0.11],
  flame: [1, 0.62, 0.2],
  flameBlue: [0.45, 0.6, 1],
  flameEnd: [0.9, 0.2, 0.03],
  smoke: [0.72, 0.73, 0.76],
  smokeEnd: [0.62, 0.63, 0.66],
  stone: [0.66, 0.6, 0.5],
  stoneEnd: [0.58, 0.52, 0.43],
  grass: [0.22, 0.3, 0.1],
  earth: [0.36, 0.28, 0.19],
  earthEnd: [0.42, 0.35, 0.26],
};
const TICKER = [
  [0.93, 0.92, 0.88],
  [0.86, 0.16, 0.13],
  [0.86, 0.68, 0.3],
  [0.2, 0.21, 0.23],
];

// Each particle is one quad. A streak (iTail != 0) runs from the head back to iPos - iTail and is built in
// screen space from both projected ends, so it keeps its length even when it points at the camera (a
// wingtip trail seen from behind); a plain particle is a round blob. iSize is the radius in metres.
const VERT = /* glsl */ `
uniform float uAspect, uDot;
attribute vec3 iPos;
attribute vec3 iTail;
attribute vec4 iCol;
attribute vec2 iSize; // radius, a number of its own
varying vec4 vCol;
varying float vS;
varying vec2 vC;
varying float vL;
void main() {
  vec4 cH = projectionMatrix * modelViewMatrix * vec4(iPos, 1.0);
  vec4 cT = projectionMatrix * modelViewMatrix * vec4(iPos - iTail, 1.0);
  if (cT.w < 0.05) cT = cH; // the tail is behind the camera: draw just the head
  float wH = max(cH.w, 0.05), wT = max(cT.w, 0.05);
  vec2 dv = (cT.xy / wT - cH.xy / wH) * vec2(uAspect, 1.0);
  float rH = iSize.x * projectionMatrix[1][1] / wH, rT = iSize.x * projectionMatrix[1][1] / wT;
  // (a spark far away stays a dot you can see)
  rH = max(rH, uDot); rT = max(rT, uDot);
  vS = iSize.y;
  float len = length(dv);
  vec2 dir = len > 1e-6 ? dv / len : vec2(1.0, 0.0);
  float L = len / (0.5 * (rH + rT)); // streak length in radii
  bool tail = position.x > 0.0;
  vec4 c = tail ? cT : cH;
  float r = tail ? rT : rH;
  vec2 off = (dir * position.x + vec2(-dir.y, dir.x) * position.y) * r;
  off.x /= uAspect;
  gl_Position = vec4(c.xy + off * c.w, c.z, c.w);
  vCol = iCol;
  vL = L;
  // along the quad: -1 - L/2 at the head's cap to 1 + L/2 at the tail's (in radii)
  vC = vec2(position.x * (1.0 + 0.5 * L), position.y);
}`;
const FRAG = /* glsl */ `
uniform float uLight, uGlow;
varying vec4 vCol;
varying vec2 vC;
varying float vL, vS;
float hs(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ns(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float x = max(0.0, abs(vC.x) - 0.5 * vL);
  float q = x * x + vC.y * vC.y;
  float a = max(0.0, 1.0 - q);
  a *= a;
  vec3 c = pow(vCol.rgb, vec3(2.2));
  if (uGlow > 0.5) {
    // a hot thing: a small core far brighter than its rim
    c *= 1.2 + 5.0 * a * a * a;
  } else if (vL < 0.6) {
    // a puff: lumpy, ragged at the edge, lit from above
    vec2 p = vC * 1.7 + vS * 37.0;
    float n = ns(p) * 0.6 + ns(p * 2.3 + 5.0) * 0.4;
    a *= smoothstep(0.12, 0.62, n + a * 0.35);
    c *= 0.72 + 0.34 * n + 0.2 * vC.y * (vS > 0.0 ? 1.0 : 0.0);
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(c * uLight, vCol.a * a);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

/** A fixed ring of particles drawn as one instanced mesh. */
class Pool {
  constructor(n, additive) {
    this.n = n;
    this.next = 0;
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.tl = new Float32Array(n * 3); // fixed streak (used when st = 0)
    this.c0 = new Float32Array(n * 3);
    this.c1 = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.st = new Float32Array(n); // streak length in seconds of velocity
    this.gr = new Float32Array(n); // gravity, m/s²
    this.dr = new Float32Array(n); // drag, 1/s
    this.fin = new Float32Array(n); // fade-in, fraction of life
    this.fy = new Float32Array(n); // floor height (sparks bounce off it)
    this.seed = new Float32Array(n).map(() => 0.01 + Math.random() * 0.99);
    this.live = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (k) =>
      new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
    this.aPos = attr(3);
    this.aTail = attr(3);
    this.aCol = attr(4);
    this.aSize = attr(2);
    g.setAttribute('iPos', this.aPos);
    g.setAttribute('iTail', this.aTail);
    g.setAttribute('iCol', this.aCol);
    g.setAttribute('iSize', this.aSize);
    this.attrs = [this.aPos, this.aTail, this.aCol, this.aSize];
    g.instanceCount = 0;
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uLight: { value: 1 },
        uAspect: { value: 1 },
        uDot: { value: additive ? 0.0021 : 0 },
        uGlow: { value: additive ? 1 : 0 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      ...(additive ? GLOWING : OVER),
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 4 : 3;
  }

  /** One particle. col0 / col1: [r, g, b] at birth and death. Returns its index. */
  spawn(x, y, z, vx, vy, vz, life, s0, s1, col0, col1, a0, gr = 0, dr = 0, st = 0, fin = 0, fy = -1e9) {
    const i = this.next;
    this.next = (i + 1) % this.n;
    const i3 = i * 3;
    this.p[i3] = x;
    this.p[i3 + 1] = y;
    this.p[i3 + 2] = z;
    this.v[i3] = vx;
    this.v[i3 + 1] = vy;
    this.v[i3 + 2] = vz;
    this.tl[i3] = this.tl[i3 + 1] = this.tl[i3 + 2] = 0;
    this.c0[i3] = col0[0];
    this.c0[i3 + 1] = col0[1];
    this.c0[i3 + 2] = col0[2];
    this.c1[i3] = col1[0];
    this.c1[i3 + 1] = col1[1];
    this.c1[i3 + 2] = col1[2];
    this.life[i] = this.max[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.a0[i] = a0;
    this.gr[i] = gr;
    this.dr[i] = dr;
    this.st[i] = st;
    this.fin[i] = fin;
    this.fy[i] = fy;
    return i;
  }

  /** Moves and fades every particle. cv*: the camera's velocity (streaks show motion relative to it). */
  step(dt, cvx = 0, cvy = 0, cvz = 0) {
    const { p, v, tl, c0, c1, life, max, s0, s1, a0, st, gr, dr, fin, fy } = this;
    const P = this.aPos.array,
      T = this.aTail.array,
      Cc = this.aCol.array,
      S = this.aSize.array;
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) continue;
      const i3 = i * 3;
      const d = dr[i] > 0 ? Math.max(0, 1 - dr[i] * dt) : 1;
      v[i3] *= d;
      v[i3 + 1] = (v[i3 + 1] - gr[i] * dt) * d;
      v[i3 + 2] *= d;
      p[i3] += v[i3] * dt;
      p[i3 + 1] += v[i3 + 1] * dt;
      p[i3 + 2] += v[i3 + 2] * dt;
      if (p[i3 + 1] < fy[i]) {
        // bounce off the road, losing most of the energy
        p[i3 + 1] = fy[i];
        v[i3 + 1] = Math.abs(v[i3 + 1]) * 0.3;
        v[i3] *= 0.6;
        v[i3 + 2] *= 0.6;
      }
      const t = 1 - life[i] / max[i];
      const k3 = k * 3,
        k4 = k * 4;
      P[k3] = p[i3];
      P[k3 + 1] = p[i3 + 1];
      P[k3 + 2] = p[i3 + 2];
      if (st[i] > 0) {
        T[k3] = (v[i3] - cvx) * st[i];
        T[k3 + 1] = (v[i3 + 1] - cvy) * st[i];
        T[k3 + 2] = (v[i3 + 2] - cvz) * st[i];
      } else {
        T[k3] = tl[i3];
        T[k3 + 1] = tl[i3 + 1];
        T[k3 + 2] = tl[i3 + 2];
      }
      Cc[k4] = c0[i3] + (c1[i3] - c0[i3]) * t;
      Cc[k4 + 1] = c0[i3 + 1] + (c1[i3 + 1] - c0[i3 + 1]) * t;
      Cc[k4 + 2] = c0[i3 + 2] + (c1[i3 + 2] - c0[i3 + 2]) * t;
      const fi = fin[i] > 0 ? Math.min(1, t / fin[i]) : 1;
      Cc[k4 + 3] = a0[i] * fi * (1 - t) * (1 - t * 0.35);
      S[k * 2] = s0[i] + (s1[i] - s0[i]) * t;
      S[k * 2 + 1] = this.seed[i];
      k++;
    }
    this.live = k;
    this.geo.instanceCount = k;
    if (k) {
      for (let j = 0; j < this.attrs.length; j++) {
        const a = this.attrs[j];
        a.updateRange.offset = 0;
        a.updateRange.count = k * a.itemSize;
        a.needsUpdate = true;
      }
    }
  }

  clear() {
    this.life.fill(0);
    this.live = 0;
    this.geo.instanceCount = 0;
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

/** Effects for one race. opts.quality: 'low' | 'medium' | 'high' (or 'auto') scales particle counts. */
export function createFx(scene, opts = {}) {
  let quality = opts.quality || 'high';
  const sizes = SIZES[quality] || SIZES.high;
  let Q = DENSITY[quality] || 1;
  const add = new Pool(sizes[0], true),
    soft = new Pool(sizes[1], false);
  scene.add(soft.mesh, add.mesh);

  const tv = new THREE.Vector3();
  const tw = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const camVel = new THREE.Vector3();
  const camPrev = new THREE.Vector3();
  let camOk = false;
  const state = new WeakMap();
  let dust = [0.62, 0.58, 0.52];
  let themeKey = null;
  let clock = 0;
  const rnd = Math.random;
  const sr = (a) => (rnd() - 0.5) * 2 * a;
  // emissions per second -> a whole number this frame, keeping the remainder
  const take = (st, key, rate, dt) => {
    st[key] = (st[key] || 0) + rate * dt;
    const n = Math.floor(st[key]);
    st[key] -= n;
    return n;
  };
  const of = (r) => {
    let s = state.get(r);
    if (!s) state.set(r, (s = { off: 0, pop: 0 }));
    return s;
  };
  function themeFor(race) {
    const key = race.def && race.def.theme;
    if (key === themeKey) return;
    themeKey = key;
    const n = parseInt(String((race.world && race.world.dust) || '#a39c8c').slice(1), 16);
    dust = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const velOf = (r, out) => out.copy(r.fwd).multiplyScalar(r.u || 0);

  // hot metal: fast, thin, bouncing off the road
  function sparks(x, y, z, n, vx, vy, vz, spread, up, floor, life = 0.5) {
    n = Math.round(Math.min(n, 60) * Q);
    for (let i = 0; i < n; i++)
      add.spawn(
        x + sr(0.05),
        y + rnd() * 0.05,
        z + sr(0.05),
        vx + sr(spread),
        vy + up * (0.2 + rnd()),
        vz + sr(spread),
        life * (0.5 + rnd()),
        0.007 + rnd() * 0.011,
        0.005,
        i % 3 ? C.spark : C.sparkHot,
        C.sparkEnd,
        1,
        9.8,
        0.5,
        0.02,
        0,
        floor + 0.01,
      );
  }
  function puff(
    x,
    y,
    z,
    n,
    vx,
    vy,
    vz,
    spread,
    s0,
    s1,
    life,
    a,
    col = C.smoke,
    colEnd = C.smokeEnd,
    wide = 0.3,
  ) {
    n = Math.round(n * Q);
    for (let i = 0; i < n; i++)
      soft.spawn(
        x + sr(wide),
        y + rnd() * wide,
        z + sr(wide),
        vx + sr(spread),
        vy + rnd() * spread * 0.6,
        vz + sr(spread),
        life * (0.6 + rnd() * 0.8),
        s0,
        s1,
        col,
        colEnd,
        a,
        -0.25,
        1.5,
        0,
        0.12,
      );
  }
  // stones, clods, bits of fairing: they fall and bounce
  function bits(x, y, z, n, vx, vy, vz, spread, up, floor, col, size = 0.02, life = 0.9) {
    n = Math.round(n * Q);
    for (let i = 0; i < n; i++)
      soft.spawn(
        x + sr(0.2),
        y + rnd() * 0.1,
        z + sr(0.2),
        vx + sr(spread),
        vy + up * rnd(),
        vz + sr(spread),
        life * (0.6 + rnd() * 0.7),
        size * (0.5 + rnd()),
        size * 0.6,
        col,
        col,
        1,
        9.8,
        0.25,
        0.008,
        0,
        floor + 0.01,
      );
  }

  /* ---------- one-off events from race.js ---------- */
  function event(type, d = {}) {
    const r = d.r;
    const near = (p) => p && p.distanceToSquared(camPos) < 220 * 220;
    if (type === 'shift' && r && near(r.pos)) {
      // unburnt fuel lights up in the pipes, going down the box most of all
      const s = of(r);
      if (!d.up || rnd() < 0.3) s.pop = Math.max(s.pop, d.up ? 1 : 1 + Math.floor(rnd() * 3));
    } else if (type === 'wall' && r && near(r.pos)) {
      const hit = d.hit || 0;
      const p = d.pos || r.pos;
      velOf(r, tv);
      const f = Math.sign(r.x) || 1;
      puff(
        p.x,
        p.y,
        p.z,
        3 + hit * 0.8,
        tv.x * 0.4 - r.side.x * f * 2,
        1,
        tv.z * 0.4 - r.side.z * f * 2,
        2,
        0.3,
        1.8,
        0.9,
        0.22,
        dust,
        dust,
        0.5,
      );
      if (hit > 5)
        bits(
          p.x,
          p.y,
          p.z,
          6 + hit,
          tv.x * 0.6 - r.side.x * f * 3,
          1,
          tv.z * 0.6 - r.side.z * f * 3,
          3,
          4,
          r.pos.y,
          C.plastic,
          0.03,
          1.6,
        );
    } else if (type === 'bump' && d.pos && near(d.pos)) {
      velOf(d.a, tv);
      const n = d.hit || 0;
      puff(
        d.pos.x,
        d.pos.y,
        d.pos.z,
        1 + n * 0.4,
        tv.x * 0.85,
        0.4,
        tv.z * 0.85,
        1,
        0.12,
        0.6,
        0.4,
        0.2,
        C.smoke,
        C.smokeEnd,
        0.2,
      );
      if (n > 3)
        bits(d.pos.x, d.pos.y, d.pos.z, n, tv.x * 0.9, 1, tv.z * 0.9, 2, 3, d.a.pos.y, C.plastic, 0.018, 1.2);
    } else if (type === 'fall' && r && near(r.pos)) {
      velOf(r, tv);
      sparks(r.pos.x, r.pos.y + 0.1, r.pos.z, 34, tv.x * 0.8, 0.5, tv.z * 0.8, 3.5, 3, r.pos.y, 0.7);
      bits(
        r.pos.x,
        r.pos.y + 0.4,
        r.pos.z,
        16,
        tv.x * 0.8,
        1,
        tv.z * 0.8,
        3,
        4,
        r.pos.y,
        C.plastic,
        0.035,
        2,
      );
      bits(
        r.pos.x,
        r.pos.y + 0.4,
        r.pos.z,
        7,
        tv.x * 0.8,
        1,
        tv.z * 0.8,
        3,
        4,
        r.pos.y,
        hexOf(r.color),
        0.045,
        2,
      );
      puff(
        r.pos.x,
        r.pos.y + 0.2,
        r.pos.z,
        8,
        tv.x * 0.6,
        0.6,
        tv.z * 0.6,
        1.6,
        0.3,
        1.9,
        0.9,
        0.24,
        C.smoke,
        C.smokeEnd,
        0.6,
      );
    } else if (type === 'scrape' && r && near(r.pos)) {
      velOf(r, tv);
      const n = d.hit || 1;
      if (r.under >= 3) {
        puff(
          r.pos.x,
          r.pos.y + 0.2,
          r.pos.z,
          5 + n * 2,
          tv.x * 0.5,
          1.4,
          tv.z * 0.5,
          2.4,
          0.4,
          2.6,
          1.3,
          0.4,
          r.under === 4 ? C.stone : C.earth,
          r.under === 4 ? C.stoneEnd : C.earthEnd,
          0.7,
        );
        bits(
          r.pos.x,
          r.pos.y + 0.1,
          r.pos.z,
          12 + n * 4,
          tv.x * 0.6,
          1,
          tv.z * 0.6,
          3.5,
          5,
          r.pos.y,
          r.under === 4 ? C.stoneEnd : C.grass,
          0.03,
          1.2,
        );
      } else
        sparks(
          r.pos.x,
          r.pos.y + 0.05,
          r.pos.z,
          10 + n * 6,
          tv.x * 0.85,
          0.4,
          tv.z * 0.85,
          3,
          3,
          r.pos.y,
          0.6,
        );
    } else if (type === 'finish' && r && r.kind === 'player' && d.place <= 3) {
      // paper from the pit wall
      velOf(r, tv);
      const n = Math.round((d.place === 1 ? 170 : 80) * Q);
      for (let i = 0; i < n; i++) {
        const ahead = 14 + rnd() * 80;
        const c = TICKER[i % TICKER.length];
        soft.spawn(
          r.pos.x + r.fwd.x * ahead + sr(9),
          r.pos.y + 4 + rnd() * 7,
          r.pos.z + r.fwd.z * ahead + sr(9),
          sr(1.5),
          0.5 - rnd(),
          sr(1.5),
          3.4 + rnd() * 2.4,
          0.045,
          0.04,
          c,
          c,
          1,
          0.9,
          1.1,
          0,
          0,
          r.pos.y + 0.03,
        );
      }
    }
  }
  const cols = new Map();
  const hexOf = (h) => {
    if (!cols.has(h)) {
      const n = parseInt(String(h || '#888888').slice(1), 16);
      cols.set(h, [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
    }
    return cols.get(h);
  };

  /* ---------- every frame ---------- */
  function update(dt, race) {
    dt = Math.min(dt || 0, 0.05);
    if (!(dt > 0) || (race && race.paused)) return; // paused: everything holds still
    clock += dt;
    if (race) {
      themeFor(race);
      // smoke and dust are unlit: dim them at night as the world's light dims
      soft.mat.uniforms.uLight.value = race.world.smokeLight ?? 1;
      camPos.copy(race.camera.position);
      // the camera's velocity: a streak shows how a spark moves on screen, not through the world
      camVel.subVectors(camPos, camPrev).divideScalar(dt);
      if (!camOk || camVel.lengthSq() > 160 * 160) camVel.set(0, 0, 0);
      camPrev.copy(camPos);
      camOk = true;
      add.mat.uniforms.uAspect.value = soft.mat.uniforms.uAspect.value = race.camera.aspect || 1;
      if (race.state === 'race' || race.state === 'finished')
        for (const r of race.racers) if (!r.gone) emit(r, dt);
    }
    add.step(dt, camVel.x, camVel.y, camVel.z);
    soft.step(dt, camVel.x, camVel.y, camVel.z);
  }

  /** A place on the bike: metres to its left, up and forward of the middle, upright. */
  const on = (r, x, y, z) => {
    tw.copy(r.pos).addScaledVector(r.fwd, z).addScaledVector(r.side, -x);
    tw.y += y;
    return tw;
  };

  function emit(r, dt) {
    const far2 = r.pos.distanceToSquared(camPos);
    if (far2 > 200 * 200) return;
    const q = Q * (far2 > 70 * 70 ? 0.35 : 1);
    const s = of(r);
    const u = r.u || 0;
    const y = r.pos.y;
    velOf(r, tv);
    const lean = r.lean || 0;
    const f = Math.sign(lean) || 1;

    if (r.crash) {
      // metal on asphalt: a long shower behind the bike; grass and gravel: a cloud of it
      if (r.crash.y > 0.15 || u < 2) return;
      if (r.under < 3) {
        const n = take(s, 'metal', Math.min(120, 16 + u * 3) * q, dt);
        for (let i = 0; i < n; i++) {
          const g = rnd() < 0.5 ? 0.42 : -0.5;
          on(r, 0, 0.05, g);
          sparks(
            tw.x,
            y + 0.04,
            tw.z,
            1 / Q,
            tv.x * (0.7 + rnd() * 0.25),
            0.2,
            tv.z * (0.7 + rnd() * 0.25),
            1 + u * 0.05,
            2.6,
            y,
            0.55,
          );
        }
        const m = take(s, 'smoke', 14 * q * Math.min(1, u / 25), dt);
        if (m) puff(r.pos.x, y + 0.1, r.pos.z, m / Q, tv.x * 0.4, 0.3, tv.z * 0.4, 0.7, 0.25, 1.5, 0.8, 0.16);
      } else ground(r, s, dt, q, u, y, 2.2);
      const J = r.rider.J[2];
      if (J && J.y < y + 0.6 && u > 4) {
        const m = take(s, 'man', (r.under < 3 ? 8 : 20) * q, dt);
        const c = r.under === 4 ? C.stone : r.under === 3 ? C.earth : C.smoke;
        if (m)
          puff(
            J.x,
            y + 0.1,
            J.z,
            m / Q,
            tv.x * 0.35,
            0.4,
            tv.z * 0.35,
            0.8,
            0.2,
            1.3,
            0.8,
            r.under < 3 ? 0.14 : 0.3,
            c,
            c,
            0.4,
          );
      }
      return;
    }

    // titanium on the slider: a spray of sparks from the knee, and from the peg at the very limit
    const deep = r.rider.touching
      ? r.bike.far
        ? smooth(0.9, 1.0, Math.abs(lean))
        : r.rider.touching(r.v || r)
      : 0;
    if (deep > 0.35 && u > 14 && r.under < 3) {
      const k = r.rider.knee;
      if (r.bike.far) on(r, -f * 0.75, 0.03, 0.1);
      else tw.copy(k);
      const n = take(s, 'knee', (14 + 46 * deep) * Math.min(1, u / 35) * q, dt);
      if (n)
        sparks(tw.x, y + 0.03, tw.z, n / Q, tv.x * 0.72, 0.1, tv.z * 0.72, 0.7 + u * 0.018, 1.3, y, 0.42);
      if (Math.abs(lean) > 1.0) {
        on(r, -f * 0.42, 0.03, -0.18);
        const m = take(s, 'peg', 34 * q, dt);
        if (m) sparks(tw.x, y + 0.03, tw.z, m / Q, tv.x * 0.7, 0.1, tv.z * 0.7, 1, 1.2, y, 0.34);
      }
    }

    // rubber: a tyre spinning up out of a bend, or sliding into one
    const slip = Math.max(
      Math.abs(r.slide || 0) * 6 - 0.32,
      (r.spin || 0) - 0.4,
      r.brake > 0.94 && u > 42 ? 0.28 : 0,
    );
    if (slip > 0 && u > 7 && r.under < 2) {
      const k = Math.min(1, slip);
      const n = take(s, 'rubber', (8 + 34 * k) * q, dt);
      if (n) {
        on(r, 0, 0.06, -0.72);
        for (let i = 0; i < n; i++)
          soft.spawn(
            tw.x + sr(0.08),
            tw.y,
            tw.z + sr(0.08),
            tv.x * 0.5 + sr(0.6),
            0.35 + rnd() * 0.6,
            tv.z * 0.5 + sr(0.6),
            0.45 + rnd() * 0.5,
            0.1,
            0.75 + k * 0.9,
            C.smoke,
            C.smokeEnd,
            0.1 + 0.16 * k,
            -0.35,
            1.7,
            0,
            0.18,
          );
      }
    }
    if (r.under >= 3 && u > 4) ground(r, s, dt, q, u, y, 1);
    else if (r.under < 3 && u > 52) {
      // off line: rubber crumbs and dust sucked up behind
      const off = Math.min(1, Math.max(0, (Math.abs(r.x) - 5.2) / 1.6));
      const n = off > 0 ? take(s, 'marbles', 12 * off * q, dt) : 0;
      if (n)
        puff(
          r.pos.x,
          y + 0.08,
          r.pos.z,
          n / Q,
          tv.x * 0.35,
          0.3,
          tv.z * 0.35,
          0.6,
          0.2,
          1.3,
          0.6,
          0.1,
          dust,
          dust,
          0.3,
        );
    }

    // flames out of the pipes
    if (s.pop > 0 && (s.popT = (s.popT || 0) - dt) <= 0) {
      s.pop--;
      s.popT = 0.05 + rnd() * 0.07;
      const top = r.def.shape.pipes === 'v4' ? 0.86 : 0.42;
      on(r, 0.02, top * Math.cos(lean), -0.86);
      tw.addScaledVector(r.side, Math.sin(lean) * top);
      const big = 0.6 + rnd() * 0.7;
      const n = Math.max(2, Math.round(5 * Q));
      for (let i = 0; i < n; i++) {
        const b = (1.5 + rnd() * 5) * big;
        add.spawn(
          tw.x + sr(0.02),
          tw.y + sr(0.02),
          tw.z + sr(0.02),
          tv.x - r.fwd.x * b,
          tv.y + 0.3,
          tv.z - r.fwd.z * b,
          0.045 + rnd() * 0.05,
          0.05 * big,
          0.11 * big,
          i ? C.flame : C.flameBlue,
          C.flameEnd,
          0.8,
          0,
          2,
          0.012,
        );
      }
    }
  }
  /** What the wheels (or the wreck) throw up beside the road. */
  function ground(r, s, dt, q, u, y, k) {
    const gravel = r.under === 4;
    const sp = Math.min(1, u / 30);
    const n = take(s, 'cloud', (gravel ? 34 : 20) * k * sp * q, dt);
    on(r, 0, 0.1, -0.6);
    const [x, z] = [tw.x, tw.z];
    if (n)
      puff(
        x,
        y + 0.1,
        z,
        n / Q,
        tv.x * 0.45,
        0.8,
        tv.z * 0.45,
        1.1,
        0.25,
        gravel ? 2.2 : 1.6,
        1,
        gravel ? 0.34 : 0.24,
        gravel ? C.stone : C.earth,
        gravel ? C.stoneEnd : C.earthEnd,
        0.4,
      );
    const m = take(s, 'stones', (gravel ? 80 : 40) * k * sp * q, dt);
    if (m)
      bits(
        x,
        y + 0.05,
        z,
        m / Q,
        tv.x * 0.5,
        0.6,
        tv.z * 0.5,
        1.6 + u * 0.05,
        3.6,
        y,
        gravel ? C.stoneEnd : rnd() < 0.6 ? C.grass : C.earth,
        gravel ? 0.022 : 0.03,
      );
  }

  return {
    event,
    update,
    clear() {
      add.clear();
      soft.clear();
      camOk = false;
    },
    /** Change how many particles get emitted ('low' | 'medium' | 'high'); pool sizes stay as created. */
    setQuality(q) {
      quality = q;
      Q = DENSITY[q] || 1;
    },
    /** Live particle counts, for testing. */
    stats: () => ({ glow: add.live, smoke: soft.live, quality }),
    dispose() {
      scene.remove(add.mesh, soft.mesh);
      add.dispose();
      soft.dispose();
    },
  };
}

function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
