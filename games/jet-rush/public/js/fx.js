// Race particle effects: hover dust, drift smoke, boost embers and flashes, sparks off walls and bumps,
// landing dust, boost pad bursts and wingtip vapour.
// All particles live in two fixed pools (additive glow, and soft alpha smoke), each drawn as ONE instanced
// mesh of camera-facing quads that can stretch along a streak. Nothing is allocated per frame.
//
//   const fx = createFx(scene, { quality: 'low' | 'medium' | 'high' });
//   race.on.fx = (type, data) => fx.event(type, data);   // events from race.js
//   fx.update(dt, race);                                // once per frame, after race.step()
//   fx.clear();                                         // drop every particle (restart)
//   fx.dispose();                                       // remove from the scene and free the GPU buffers
import { GLOWING } from './jets.js';
import { HOVER, XEDGE, THEMES } from './data.js';

const G = 9.81;
const DENSITY = { low: 0.4, medium: 0.7, high: 1, auto: 0.85 };
const SIZES = { low: [420, 300], medium: [800, 520], high: [1100, 700], auto: [1100, 700] };

// colours as you would pick them on a screen (the shader turns them into light)
const C = {
  white: [1, 1, 1],
  sparkHot: [1, 0.92, 0.6],
  spark: [1, 0.55, 0.15],
  sparkEnd: [0.7, 0.12, 0.02],
  ember: [1, 0.62, 0.22],
  emberEnd: [0.6, 0.08, 0.02],
  flash: [1, 0.78, 0.45],
  boostFlash: [1, 0.7, 0.35],
  cyan: [0.35, 0.85, 1],
  cyanEnd: [0.1, 0.3, 1],
  padGold: [1, 0.85, 0.3],
  heat: [1, 0.45, 0.15],
  vapour: [0.95, 0.97, 1],
  smoke: [0.78, 0.78, 0.8],
  smokeEnd: [0.55, 0.55, 0.58],
  gold: [1, 0.82, 0.3],
};
const CONFETTI = [
  [1, 0.82, 0.3],
  [0.35, 0.85, 1],
  [1, 0.35, 0.45],
  [0.5, 1, 0.55],
];

// Each particle is one quad. A streak (iTail != 0) runs from the head back to iPos - iTail and is built in
// screen space from both projected ends, so it keeps its length even when it points at the camera (a
// wingtip trail seen from behind); a plain particle is a round blob. iSize is the radius in metres.
const VERT = /* glsl */ `
uniform float uAspect;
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
      uniforms: { uLight: { value: 1 }, uAspect: { value: 1 }, uGlow: { value: additive ? 1 : 0 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      ...(additive ? GLOWING : {}),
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

  // scratch (reused every frame)
  const tv = new THREE.Vector3(),
    tw = new THREE.Vector3(),
    tf = new THREE.Vector3(),
    camPos = new THREE.Vector3(),
    camVel = new THREE.Vector3(),
    camPrev = new THREE.Vector3();
  let camOk = false;
  const state = new WeakMap();
  let dust = [0.62, 0.58, 0.52],
    dustEnd = [0.55, 0.5, 0.45],
    shoulder = [0.55, 0.48, 0.38],
    snow = false,
    night = false,
    lastRace = null,
    themeKey = null,
    clock = 0;
  const rnd = Math.random;
  const sr = (a) => (rnd() - 0.5) * 2 * a;
  // emissions per second -> a whole number this frame, keeping the remainder
  const take = (st, key, rate, dt) => {
    st[key] += rate * dt;
    const n = Math.floor(st[key]);
    st[key] -= n;
    return n;
  };

  function themeFor(race) {
    const key = race.def && race.def.theme;
    if (key === themeKey) return;
    themeKey = key;
    const th = THEMES[key] || {};
    snow = key === 'snow' || /snow|frost/i.test(key || '');
    night = !!th.night;
    const hex = (h, f = 1) => {
      const n = parseInt(String(h || '#8a8070').slice(1), 16);
      return [(((n >> 16) & 255) / 255) * f, (((n >> 8) & 255) / 255) * f, ((n & 255) / 255) * f];
    };
    const rock = hex(th.rock && th.rock[0]);
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const w = race.world;
    if (w && w.dust) {
      dust = hex(w.dust);
      dustEnd = hex(w.dust, 0.92);
      shoulder = hex(w.dust, 1.04).map((v) => Math.min(1, v));
    } else if (snow) {
      dust = [0.92, 0.95, 1];
      dustEnd = [0.85, 0.9, 0.98];
      shoulder = [0.95, 0.97, 1];
    } else {
      dust = mix(rock, [0.85, 0.85, 0.85], 0.45);
      dustEnd = mix(rock, [0.7, 0.7, 0.7], 0.3);
      shoulder = mix(rock, [0.9, 0.85, 0.75], 0.2);
    }
  }

  function racerState(r) {
    let s = state.get(r);
    if (!s) {
      s = {
        dust: 0,
        heat: 0,
        smoke: 0,
        ember: 0,
        spark: 0,
        vapT: -1,
        boostOn: -9, // when the last ignition burst / shut-off puff went off
        boostOff: -9,
        tipPrev: [new THREE.Vector3(), new THREE.Vector3()],
      };
      state.set(r, s);
    }
    return s;
  }

  /** A point of the jet (in the ship's own frame) in the world, into out. */
  const worldOf = (r, local, out) => out.copy(local).applyMatrix4(r.jet.ship.matrixWorld);
  const roadY = (r) => r.pos.y - (r.hv || HOVER);
  // world velocity of a racer
  const velOf = (r, out) => out.copy(r.trav || r.fwd).multiplyScalar(r.v || 0);

  function flash(x, y, z, size, col, life = 0.16, a = 1) {
    add.spawn(x, y, z, 0, 0, 0, life, size, size * 1.4, col, col, a);
  }

  // a shower of sparks (capped: a big hit spreads them faster instead of piling up a white blob)
  function sparks(x, y, z, n, bvx, bvy, bvz, spread, up, floor) {
    n = Math.round(Math.min(n, 60) * Q);
    for (let i = 0; i < n; i++) {
      add.spawn(
        x + sr(0.3),
        y + sr(0.2),
        z + sr(0.3),
        bvx + sr(spread),
        bvy + up * (0.3 + rnd()),
        bvz + sr(spread),
        0.3 + rnd() * 0.45,
        0.04 + rnd() * 0.05,
        0.025,
        i % 3 ? C.spark : C.sparkHot,
        C.sparkEnd,
        0.85,
        18,
        0.6,
        0.035,
        0,
        floor,
      );
    }
  }

  function puff(x, y, z, n, vx, vy, vz, spread, s0, s1, life, a, col = C.smoke, colEnd = C.smokeEnd) {
    n = Math.round(n * Q);
    for (let i = 0; i < n; i++)
      soft.spawn(
        x + sr(0.6),
        y + sr(0.3),
        z + sr(0.6),
        vx + sr(spread),
        vy + rnd() * spread * 0.5,
        vz + sr(spread),
        life * (0.7 + rnd() * 0.6),
        s0,
        s1,
        col,
        colEnd,
        a,
        -0.4,
        1.6,
        0,
        0.12,
      );
  }

  /* ---------- one-off events from race.js ---------- */
  function event(type, d = {}) {
    const r = d.r;
    const ok = (x) => x && x.jet && x.pos && !x.gone;
    if (type === 'boost' && ok(r)) {
      // an empty tank with boost held flickers on and off: one burst (and one puff) at most every 0.4 s
      const st = racerState(r);
      if (d.on ? clock - st.boostOn < 0.4 : clock - st.boostOff < 0.4) return;
      if (d.on) st.boostOn = clock;
      else st.boostOff = clock;
      r.jet.group.updateMatrixWorld(true);
      velOf(r, tv);
      if (d.on) {
        for (const nz of r.jet.nozzles) {
          worldOf(r, nz, tw);
          flash(tw.x, tw.y, tw.z, 1.1, C.boostFlash, 0.14, 0.35);
          const n = Math.round(10 * Q);
          for (let i = 0; i < n; i++) {
            const sp = 8 + rnd() * 10;
            add.spawn(
              tw.x,
              tw.y,
              tw.z,
              tv.x * 0.7 - r.fwd.x * sp + sr(5),
              tv.y * 0.7 - r.fwd.y * sp + sr(4),
              tv.z * 0.7 - r.fwd.z * sp + sr(5),
              0.22 + rnd() * 0.2,
              0.06,
              0.02,
              C.ember,
              C.emberEnd,
              1,
              3,
              1.5,
              0.03,
            );
          }
        }
        // a ring of hot air pushed out behind
        worldOf(r, r.jet.nozzles[0], tw);
        puff(tw.x, tw.y, tw.z, 4, tv.x * 0.6, tv.y * 0.6 + 0.5, tv.z * 0.6, 4, 0.8, 3, 0.45, 0.16);
      } else {
        for (const nz of r.jet.nozzles) {
          worldOf(r, nz, tw);
          puff(tw.x, tw.y, tw.z, 1, tv.x * 0.7, tv.y * 0.7, tv.z * 0.7, 2, 0.5, 2.2, 0.5, 0.18);
        }
      }
    } else if (type === 'pad' && ok(r)) {
      const y = roadY(r);
      flash(r.pos.x, y + 0.6, r.pos.z, 4.5, C.padGold, 0.24, 0.16);
      flash(r.pos.x, y + 1.2, r.pos.z, 2.2, C.cyan, 0.18, 0.2);
      velOf(r, tv);
      const n = Math.round(22 * Q);
      for (let i = 0; i < n; i++)
        add.spawn(
          r.pos.x + sr(2.2),
          y + 0.2,
          r.pos.z + sr(2.2),
          tv.x * 0.85 + sr(2),
          6 + rnd() * 8,
          tv.z * 0.85 + sr(2),
          0.35 + rnd() * 0.25,
          0.07,
          0.03,
          i % 3 ? C.padGold : C.cyan,
          C.cyanEnd,
          1,
          14,
          0.5,
          0.04,
        );
    } else if (type === 'wall' && ok(r)) {
      const hit = Math.max(0, d.hit || 0);
      r.jet.group.updateMatrixWorld(true);
      const p = d.pos || worldOf(r, wallTip(r), tf);
      velOf(r, tv);
      // spray away from the wall (r.side points right; a jet on the right wall sprays left)
      const s = Math.sign(r.x || 1),
        sx = r.side ? -r.side.x * s : 0,
        sz = r.side ? -r.side.z * s : 0;
      const k = Math.min(1, hit / 25);
      sparks(
        p.x,
        p.y,
        p.z,
        8 + hit * 2.4,
        tv.x * 0.6 + sx * (3 + hit * 0.4),
        0,
        tv.z * 0.6 + sz * (3 + hit * 0.4),
        3 + hit * 0.3,
        4 + hit * 0.35,
        roadY(r),
      );
      if (hit > 3) flash(p.x, p.y, p.z, 0.8 + k * 1.2, C.flash, 0.1, 0.4);
      if (hit > 6) puff(p.x, p.y, p.z, 2 + k * 5, tv.x * 0.3, 1, tv.z * 0.3, 2, 0.8, 3.5, 0.8, 0.25);
    } else if (type === 'bump' && ok(d.a) && ok(d.b)) {
      const hit = Math.max(0, d.hit || 0),
        A = d.a,
        B = d.b;
      const p = d.pos || tf.copy(A.pos).add(B.pos).multiplyScalar(0.5);
      velOf(A, tv);
      velOf(B, tw);
      const vx = (tv.x + tw.x) / 2,
        vy = (tv.y + tw.y) / 2,
        vz = (tv.z + tw.z) / 2;
      sparks(p.x, p.y, p.z, 6 + hit * 3, vx, vy, vz, 4 + hit * 0.6, 3 + hit * 0.3, roadY(A));
      if (hit > 2) flash(p.x, p.y, p.z, 0.8 + Math.min(1.2, hit * 0.09), C.flash, 0.1, 0.4);
    } else if (type === 'takeoff' && ok(r)) {
      velOf(r, tv);
      puff(
        r.pos.x,
        roadY(r) + 0.4,
        r.pos.z,
        4,
        tv.x * 0.3,
        0.5,
        tv.z * 0.3,
        3,
        0.8,
        3,
        0.6,
        0.16,
        dust,
        dustEnd,
      );
    } else if (type === 'land' && ok(r)) {
      const air = Math.max(0, d.air || 0),
        hit = Math.max(0, d.hit || 0);
      const y = roadY(r);
      velOf(r, tv);
      // a ring of dust blown out by the cushion
      const n = Math.round((8 + Math.min(30, air * 28 + hit * 2)) * Q);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.3,
          sp = 5 + rnd() * 5 + hit * 0.6;
        soft.spawn(
          r.pos.x + Math.cos(a) * 1.5,
          y + 0.5,
          r.pos.z + Math.sin(a) * 1.5,
          tv.x * 0.8 + Math.cos(a) * sp,
          0.6 + rnd() * 1.5,
          tv.z * 0.8 + Math.sin(a) * sp,
          0.6 + rnd() * 0.5 + air * 0.2,
          0.9,
          3.4 + air,
          dust,
          dustEnd,
          (snow ? 0.5 : 0.4) + 0.15 * Math.min(1, air),
          -0.3,
          1.4,
          0,
          0.08,
        );
      }
      flash(r.pos.x, y + 0.3, r.pos.z, 2.6 + Math.min(2.4, hit * 0.3), C.cyan, 0.18, 0.14);
      if (hit > 3)
        sparks(r.pos.x, y + 0.25, r.pos.z, hit * 2.5, tv.x * 0.8, 0, tv.z * 0.8, 3 + hit * 0.3, 2.5, y);
    } else if (type === 'finish' && ok(r) && r.kind === 'player') {
      const big = d.place === 1 ? 1.6 : d.place <= 3 ? 1 : 0.5;
      velOf(r, tv);
      const n = Math.round(70 * big * Q);
      for (let i = 0; i < n; i++) {
        const col = d.place === 1 && i % 2 ? C.gold : CONFETTI[i % CONFETTI.length];
        add.spawn(
          r.pos.x + sr(1.5),
          r.pos.y + 1,
          r.pos.z + sr(1.5),
          tv.x * 0.8 + sr(9),
          7 + rnd() * 11,
          tv.z * 0.8 + sr(9),
          1.1 + rnd() * 0.9,
          0.14,
          0.08,
          col,
          col,
          1,
          9,
          0.8,
          0.02,
        );
      }
    } else if (type === 'countdown' && d.n === 0 && lastRace) {
      // GO: every engine lights up at once
      for (const o of lastRace.racers) if (ok(o)) event('boost', { r: o, on: true });
    }
  }

  // the wing tip on the wall side (tips: [left, right]; r.x > 0 is the right of the road)
  const wallTip = (r) => ((r.x || 0) > 0 ? r.jet.tips[1] : r.jet.tips[0]);

  /* ---------- every frame ---------- */
  function update(dt, race) {
    dt = Math.min(dt || 0, 0.05);
    if (!(dt > 0) || (race && race.paused)) return; // paused: everything holds still
    clock += dt;
    lastRace = race || lastRace;
    if (race) {
      themeFor(race);
      // smoke and dust are unlit: dim them at night and in tunnels, as the world's light dims
      const w = race.world;
      soft.mat.uniforms.uLight.value = w.smokeLight ?? 1;
      camPos.copy(race.camera.position);
      // the camera's velocity: a streak shows how a spark moves on screen, not through the world
      camVel.subVectors(camPos, camPrev).divideScalar(dt);
      if (!camOk || camVel.lengthSq() > 250 * 250) camVel.set(0, 0, 0);
      camPrev.copy(camPos);
      camOk = true;
      add.mat.uniforms.uAspect.value = soft.mat.uniforms.uAspect.value = race.camera.aspect || 1;
      const racing = race.state !== 'intro';
      for (const r of race.racers) if (r.jet && r.pos && !r.gone) emit(r, dt, race, racing);
    }
    add.step(dt, camVel.x, camVel.y, camVel.z);
    soft.step(dt, camVel.x, camVel.y, camVel.z);
  }

  function emit(r, dt, race, racing) {
    const far2 = r.pos.distanceToSquared(camPos);
    if (far2 > 260 * 260) return;
    const lod = far2 > 110 * 110 ? 0.35 : 1,
      q = Q * lod;
    const s = racerState(r);
    r.jet.group.updateMatrixWorld(true);
    const v = r.v || 0,
      hv = r.hv || HOVER,
      y = r.pos.y - hv;
    const onGround = !(r.air > 0) && hv < HOVER + 0.9;
    const gravel = Math.abs(r.x || 0) > XEDGE;
    velOf(r, tv);
    const fx = r.fwd.x,
      fz = r.fwd.z;
    // right of the jet, flat
    const rx = -fz,
      rz = fx;

    // hover cushion: a faint ripple of dust and heat blown out under every jet, a lot more on gravel
    if (onGround && racing) {
      const sp = Math.min(1, v / 90);
      const rate = gravel ? 40 + 70 * sp : 4 + 14 * sp;
      const n = take(s, 'dust', rate * q, dt);
      // the dust rides along in the jet's wake for a moment (so it shows from the chase camera at speed)
      const kv = gravel ? 0.65 : 0.8;
      for (let i = 0; i < n; i++) {
        const side = rnd() < 0.5 ? -1 : 1,
          out = (gravel ? 3 : 2) + rnd() * 3,
          back = sr(2.5) - 1;
        const col = gravel ? shoulder : dust;
        soft.spawn(
          r.pos.x + rx * side * (1 + rnd()) + fx * back,
          y + (gravel ? 0.5 : 0.25) + rnd() * 0.3,
          r.pos.z + rz * side * (1 + rnd()) + fz * back,
          tv.x * kv + rx * side * out,
          gravel ? 1 + rnd() * 2.5 : 0.3 + rnd() * 0.5,
          tv.z * kv + rz * side * out,
          gravel ? 0.8 + rnd() * 0.6 : 0.45 + rnd() * 0.3,
          gravel ? 0.9 : 0.5,
          gravel ? 3.8 : 2,
          col,
          dustEnd,
          gravel ? (snow ? 0.5 : 0.36) : snow ? 0.18 : 0.12,
          -0.5,
          gravel ? 1 : 0.6,
          0,
          0.15,
        );
      }
      if (gravel && v > 15) {
        // stones and grit flicked up behind
        const m = take(s, 'spark', 12 * q * sp, dt);
        for (let i = 0; i < m; i++)
          soft.spawn(
            r.pos.x + sr(1.5),
            y + 0.3,
            r.pos.z + sr(1.5),
            tv.x * 0.7 + sr(3),
            3 + rnd() * 4,
            tv.z * 0.7 + sr(3),
            0.6,
            0.09,
            0.07,
            dustEnd,
            dustEnd,
            0.9,
            16,
            0.3,
            0.02,
            0,
            y + 0.05,
          );
      }
    }

    // drift: heat and smoke from the hover pads while sliding sideways
    const slide = Math.abs(r.w || 0);
    if (onGround && slide > 4.5 && v > 12) {
      const k = Math.min(1, (slide - 4.5) / 10);
      const n = take(s, 'smoke', (6 + 30 * k) * q, dt);
      for (let i = 0; i < n; i++) {
        worldOf(r, r.jet.pads[i % 2], tw);
        soft.spawn(
          tw.x,
          tw.y - 0.2,
          tw.z,
          tv.x * 0.55 + sr(1.2),
          0.8 + rnd() * 1.2,
          tv.z * 0.55 + sr(1.2),
          0.7 + rnd() * 0.5,
          0.7,
          2.8 + k * 1.5,
          snow ? dust : C.smoke,
          snow ? dustEnd : C.smokeEnd,
          0.12 + 0.18 * k,
          -0.6,
          0.9,
          0,
          0.2,
        );
      }
      if (slide > 8) {
        const m = take(s, 'heat', 26 * k * q, dt);
        for (let i = 0; i < m; i++) {
          worldOf(r, r.jet.pads[i % r.jet.pads.length], tw);
          add.spawn(
            tw.x,
            tw.y - 0.1,
            tw.z,
            tv.x * 0.6 + sr(2),
            sr(1),
            tv.z * 0.6 + sr(2),
            0.18 + rnd() * 0.12,
            0.2,
            0.06,
            C.heat,
            C.emberEnd,
            0.3,
            0,
            3,
            0.02,
          );
        }
      }
    }

    // boost: embers and hot puffs streaming from the nozzles
    if (r.boosting) {
      const n = take(s, 'ember', 34 * q, dt);
      for (let i = 0; i < n; i++) {
        worldOf(r, r.jet.nozzles[i % r.jet.nozzles.length], tw);
        const sp = 10 + rnd() * 12;
        add.spawn(
          tw.x - r.fwd.x * 1.2,
          tw.y,
          tw.z - r.fwd.z * 1.2,
          tv.x * 0.65 - r.fwd.x * sp + sr(2),
          tv.y * 0.65 + sr(1.5),
          tv.z * 0.65 - r.fwd.z * sp + sr(2),
          0.16 + rnd() * 0.16,
          0.05,
          0.02,
          C.ember,
          C.emberEnd,
          1,
          2,
          1,
          0.025,
        );
      }
    }

    // wall scrape: a steady shower of sparks off the wing tip
    if (r.scrape > 0 && v > 8) {
      const n = take(s, 'spark', Math.min(90, 20 + v) * q, dt);
      if (n) {
        worldOf(r, wallTip(r), tw);
        const sgn = Math.sign(r.x || 1),
          ax = r.side ? -r.side.x * sgn : 0,
          az = r.side ? -r.side.z * sgn : 0;
        for (let i = 0; i < n; i++)
          add.spawn(
            tw.x,
            tw.y,
            tw.z,
            tv.x * 0.75 + ax * (1 + rnd() * 4) + sr(2),
            1 + rnd() * 4,
            tv.z * 0.75 + az * (1 + rnd() * 4) + sr(2),
            0.25 + rnd() * 0.35,
            0.06,
            0.03,
            C.sparkHot,
            C.sparkEnd,
            1,
            18,
            0.4,
            0.035,
            0,
            y + 0.05,
          );
      }
    }

    // wingtip vapour: thin trails at high speed or pulling hard in a turn
    const latG = Math.abs((r.u || 0) * (r.yr || 0)) / G;
    const vap = Math.max(smooth(78, 112, v) * 0.55, smooth(2.2, 5, latG) * smooth(30, 55, v));
    // segments go down at a fixed rate (not once per frame), so a 144 Hz screen doesn't use up the pool
    if (vap > 0.02 && lod === 1 && !(s.vapT >= 0 && clock - s.vapT < (Q < 0.6 ? 1 / 25 : 1 / 45))) {
      for (let k = 0; k < 2; k++) {
        worldOf(r, r.jet.tips[k], tw);
        const prev = s.tipPrev[k];
        if (s.vapT >= 0 && clock - s.vapT < 0.1) {
          const i = soft.spawn(
            tw.x,
            tw.y,
            tw.z,
            0,
            0,
            0,
            0.24 + 0.16 * vap,
            0.02 + 0.02 * vap,
            0.11,
            C.vapour,
            C.vapour,
            0.07 + 0.2 * vap,
            0,
            0,
            0,
          );
          // a fixed streak back to where the tip was at the last segment, so the trail is unbroken
          const i3 = i * 3;
          soft.tl[i3] = tw.x - prev.x;
          soft.tl[i3 + 1] = tw.y - prev.y;
          soft.tl[i3 + 2] = tw.z - prev.z;
        }
        prev.copy(tw);
      }
      s.vapT = clock;
    } else if (!(vap > 0.02 && lod === 1)) s.vapT = -1;
  }

  return {
    event,
    update,
    clear() {
      add.clear();
      soft.clear();
      lastRace = null;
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
