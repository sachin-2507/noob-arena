/* global THREE, REAL */
// Sparks, dust, flour, leaves, the glowing sweep of a tool, the star of a blow and the blaze when somebody is sent out of
// the picture. A few pools, each drawn in one call.
import { shotMesh, stampMesh } from './tools.js';
import { overFloor } from './stages.js';

const { random, min, max, sin, cos, atan2, hypot, PI } = Math;
const rr = (a, b) => a + random() * (b - a);
const LOW = REAL.LOW;

class Puffs {
  /** kind: 'glow', 'smoke', 'ring' (a wave running outwards) or 'star' (the flash of a blow, with jagged points) */
  constructor(n, kind) {
    const glow = kind !== 'smoke';
    this.n = n;
    this.P = Array.from({ length: n }, () => ({ t: 1, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0, r: 0, w: 0, c: [1, 1, 1], c1: null, a: 1, drag: 0, g: 0 })); // prettier-ignore
    this.i = 0;
    this.still = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    this.rot = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(
      THREE.DynamicDrawUsage,
    );
    g.setAttribute('at', this.at);
    g.setAttribute('col', this.col);
    g.setAttribute('rot', this.rot);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { sunny: { value: 1 } },
      vertexShader: `attribute vec4 at, col; attribute vec2 rot; varying vec2 q; varying vec4 c; varying float sd;
void main(){ q = position.xy; c = col; sd = rot.y; float a = rot.x, s = sin( a ), k = cos( a ); vec4 p = viewMatrix * vec4( at.xyz, 1.0 ); p.xy += vec2( q.x * k - q.y * s, q.x * s + q.y * k ) * at.w; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 q; varying vec4 c; varying float sd; uniform float sunny;
float h( vec2 p ){ return fract( sin( dot( p, vec2( 12.7, 78.2 ) ) + sd ) * 43758.5 ); }
float n( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
void main(){ float d = length( q ); float k = n( q * 2.6 + sd ) * 0.62 + n( q * 6.1 + sd * 2.0 ) * 0.38;
${
  kind === 'ring'
    ? 'float a = smoothstep( 0.74, 0.93, d + k * 0.04 ) * smoothstep( 1.0, 0.95, d ); gl_FragColor = vec4( c.rgb * a * c.a, 1.0 );'
    : kind === 'star'
      ? 'float w = atan( q.y, q.x ) * 1.5915 + sd, i = floor( w ), f = abs( fract( w ) - 0.5 ) * 2.0; float e = mix( 0.95 - 0.5 * h( vec2( mod( i - floor( sd ), 10.0 ), 3.0 ) ), 0.26, pow( f, 0.62 ) ); float a = smoothstep( e, e * 0.8, d ), m = smoothstep( e * 0.72, e * 0.42, d ); gl_FragColor = vec4( mix( c.rgb, vec3( 1.0, 0.95, 0.82 ), m ) * c.a * a, 1.0 );'
      : glow
        ? 'float a = pow( max( 0.0, 1.0 - d ), 1.7 ) * ( 0.55 + 0.75 * k ); gl_FragColor = vec4( c.rgb * a * c.a, 1.0 );'
        : 'float a = smoothstep( 1.0, 0.25, d + ( k - 0.5 ) * 0.75 ) * c.a; vec3 l = c.rgb * ( 0.72 + 0.34 * clamp( q.y * 0.7 + q.x * -0.25 + ( k - 0.5 ) * 1.4 + 0.35, 0.0, 1.0 ) * sunny ); gl_FragColor = vec4( l, a );'
}
#include <encodings_fragment>
}`,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = glow ? 6 : 5;
  }
  add(o) {
    const p = this.P[this.i];
    this.i = (this.i + 1) % this.n;
    p.t = 0;
    p.x = o.x;
    p.y = o.y;
    p.z = o.z ?? 0;
    p.vx = o.vx || 0;
    p.vy = o.vy || 0;
    p.vz = o.vz || 0;
    p.life = o.life || 0.5;
    p.s0 = o.s0 ?? 0.1;
    p.s1 = o.s1 ?? 0.4;
    p.c = o.c || [1, 1, 1];
    p.c1 = o.c1 || null;
    p.a = o.a ?? 1;
    p.drag = o.drag ?? 2;
    p.g = o.g || 0;
    p.r = random() * 6.28;
    p.w = o.w ?? rr(-1.5, 1.5);
    p.sd = random() * 50;
  }
  tick(dt) {
    let k = 0;
    const [A, C, R] = [this.at.array, this.col.array, this.rot.array];
    for (const p of this.P) {
      if (p.t >= p.life) continue;
      p.t += dt;
      const t = min(1, p.t / p.life);
      if (t >= 1) continue;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d - p.g * dt;
      p.vz *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.r += p.w * dt;
      const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t));
      A[k * 4] = p.x;
      A[k * 4 + 1] = p.y;
      A[k * 4 + 2] = p.z;
      A[k * 4 + 3] = s;
      const e = p.c1 || p.c;
      C[k * 4] = p.c[0] + (e[0] - p.c[0]) * t;
      C[k * 4 + 1] = p.c[1] + (e[1] - p.c[1]) * t;
      C[k * 4 + 2] = p.c[2] + (e[2] - p.c[2]) * t;
      C[k * 4 + 3] = p.a * min(1, (1 - t) * 1.6) * min(1, t * 14 + 0.25);
      R[k * 2] = p.r;
      R[k * 2 + 1] = p.sd;
      k++;
    }
    for (const q of this.still) {
      if (k >= this.n) break;
      A.set(q.slice(0, 4), k * 4);
      C.set([q[4], q[5], q[6], 1], k * 4);
      R[k * 2] = R[k * 2 + 1] = 0;
      k++;
    }
    this.still.length = 0;
    this.mesh.geometry.instanceCount = k;
    if (k) this.at.needsUpdate = this.col.needsUpdate = this.rot.needsUpdate = true;
  }
}

/** Streaks: thin glowing ribbons facing the camera, bright at one end. */
class Streaks {
  constructor(n) {
    this.n = n;
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(n * 8);
    const idx = [];
    for (let i = 0; i < n; i++) {
      uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 color; varying vec2 q; varying vec3 c; void main(){ q = uv; c = color; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
      fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float w = 1.0 - abs( q.y * 2.0 - 1.0 ); float e = q.x * smoothstep( 1.0, 0.8, q.x + ( 1.0 - w ) * 0.16 ); gl_FragColor = vec4( c * ( w * w + 0.8 * pow( w, 8.0 ) ) * e, 1.0 ); }`,
    }); // prettier-ignore
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.k = 0;
  }
  begin() {
    this.k = 0;
  }
  line(ax, ay, bx, by, w, r, g, b, z = 0.05) {
    if (this.k >= this.n) return;
    const l = hypot(bx - ax, by - ay) || 1;
    const px = (-(by - ay) / l) * w;
    const py = ((bx - ax) / l) * w;
    this.pos.array.set(
      [ax - px, ay - py, z, bx - px, by - py, z, bx + px, by + py, z, ax + px, ay + py, z],
      this.k * 12,
    );
    for (let i = 0; i < 4; i++) this.col.array.set([r, g, b], this.k * 12 + i * 3);
    this.k++;
  }
  end() {
    this.mesh.geometry.setDrawRange(0, this.k * 6);
    if (this.k) this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}

/** The sweep of a tool: the last few places of its edge, joined into a band that fades. */
class Sweep {
  constructor(who) {
    this.n = 15;
    this.L = Array.from({ length: who }, () => []);
    const m = this.n * who;
    this.pos = new THREE.BufferAttribute(new Float32Array(m * 12), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(m * 16), 4).setUsage(THREE.DynamicDrawUsage);
    const idx = [];
    for (let i = 0; i < m; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('c4', this.col);
    g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute vec4 c4; varying vec4 c; void main(){ c = c4; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying vec4 c; void main(){ float e = c.a; gl_FragColor = vec4( c.rgb * ( 0.18 + 0.95 * e * e * e ), 1.0 ); }',
    }); // prettier-ignore
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
  /** a, z: the edge now; k: how bright (0: nothing being swung). */
  add(i, a, z, k, c) {
    const L = this.L[i];
    if (!L) return;
    if (k <= 0 && !L.length) return;
    L.push([a.x, a.y, a.z, z.x, z.y, z.z, 0, k, c]);
    if (L.length > this.n + 1) L.shift();
  }
  tick(dt) {
    let k = 0;
    const P = this.pos.array;
    const C = this.col.array;
    for (const L of this.L) {
      while (L.length && L[0][6] > 0.13) L.shift();
      for (const e of L) e[6] += dt;
      if (L.length && L.every((e) => e[7] <= 0)) L.length = 0;
      for (let i = 1; i < L.length; i++) {
        const p = L[i - 1];
        const q = L[i];
        if (p[7] <= 0 && q[7] <= 0) continue;
        P.set([p[0], p[1], p[2], p[3], p[4], p[5], q[3], q[4], q[5], q[0], q[1], q[2]], k * 12);
        const f = max(0, 1 - p[6] / 0.13) * p[7];
        const g = max(0, 1 - q[6] / 0.13) * q[7];
        const [r, s, t] = q[8];
        C.set(
          [r * f, s * f, t * f, 0, r * f, s * f, t * f, 1, r * g, s * g, t * g, 1, r * g, s * g, t * g, 0],
          k * 16,
        );
        k++;
      }
    }
    this.mesh.geometry.setDrawRange(0, k * 6);
    if (k) this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}

// (these add up where flames lie over each other: hardly any blue, or a fire goes white)
const FIRE = [0.95, 0.4, 0.07];
const EMBER = [0.6, 0.09, 0.01];
/** A colour like '#ff5a3c' as light, k times as bright. */
export const light = (hex, k = 1) => {
  const c = new THREE.Color(hex).convertSRGBToLinear();
  return [c.r * k + 0.04, c.g * k + 0.04, c.b * k + 0.04];
};
const LEAF = [0x6f9a3c, 0x8fb34a, 0x557a2e, 0xb9a24a];
const CHIP = [0xd9b27a, 0xb88a52, 0xe6c896];
export class Fx {
  constructor(scene, seats = 4) {
    this.scene = scene;
    this.g = new THREE.Group();
    scene.add(this.g);
    this.glow = new Puffs(LOW ? 420 : 900, 'glow');
    this.smoke = new Puffs(LOW ? 240 : 520, 'smoke');
    this.ring = new Puffs(24, 'ring');
    this.star = new Puffs(12, 'star');
    this.streak = new Streaks(240);
    this.sweep = new Sweep(seats);
    this.g.add(
      this.smoke.mesh,
      this.glow.mesh,
      this.ring.mesh,
      this.star.mesh,
      this.streak.mesh,
      this.sweep.mesh,
    );
    this.rays = [];
    this.shake = 0;
    // splinters, leaves, confetti: little boxes that bounce and are gone
    this.bits = [];
    this.nb = LOW ? 80 : 220;
    this.box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.05 }), this.nb); // prettier-ignore
    this.box.frustumCulled = false;
    this.box.setColorAt(0, new THREE.Color(1, 1, 1));
    this.g.add(this.box);
    // one light for the biggest flash of the moment (always there, so no shader is ever made again)
    this.light = new THREE.PointLight(0xffc890, 0, 15, 1.8);
    this.light.position.z = 2.6;
    this.g.add(this.light);
    this.lp = 0;
    this.meshes = new Map();
    this.dust = [0.8, 0.72, 0.6];
    this.stage = null;
    this.chim = 0;
  }
  /** S: the stage, world: what buildWorld gave back. */
  place(S, world) {
    this.stage = S;
    this.dust = world.L.dust;
    this.chimneys = world.smoke;
  }
  floor(x) {
    return this.stage && overFloor(this.stage, x);
  }
  flare(x, y, p, c = 0xffc890) {
    if (p < this.lp) return;
    this.lp = p;
    this.light.color.set(c);
    this.light.position.set(x, y, 2.4);
  }
  bit(x, y, vx, vy, l, w, col, z = 0.2, more) {
    if (this.bits.length >= this.nb) this.bits.shift();
    this.bits.push({ x, y, z, vx, vy, vz: rr(-0.8, 1.2), a: random() * 6, b: random() * 6, w: rr(-16, 16), l, s: w, col, t: 0, life: rr(0.9, 1.7), ...more }); // prettier-ignore
  }
  ray(x, y, a, r0, r1, l, w, c, life, z = 0.5) {
    if (this.rays.length < 150) this.rays.push({ x, y, a, r0, r1, l, w, c, life, t: 0, z });
  }
  /** Dust from the floor. k: how much. */
  puff(x, y, k = 1, way = 0) {
    for (let i = 0; i < 3 * k; i++) this.smoke.add({ x: x + rr(-0.2, 0.2) * k, y: y + 0.06, z: rr(-0.25, 0.35), vx: rr(-1.4, 1.4) * k + way * rr(1, 3), vy: rr(0.2, 1), s0: 0.07, s1: rr(0.18, 0.4) * (0.6 + 0.4 * k), life: rr(0.3, 0.6), c: this.dust, a: 0.42 }); // prettier-ignore
  }
  /** A second jump: a small ring of air under the feet. */
  hop(x, y) {
    this.ring.add({ x, y, z: 0.1, s0: 0.2, s1: 0.85, life: 0.26, c: [0.2, 0.21, 0.23], drag: 0 });
    for (let i = 0; i < 5; i++) this.smoke.add({ x: x + rr(-0.3, 0.3), y, z: rr(-0.2, 0.2), vx: rr(-1.6, 1.6), vy: -rr(0.5, 2), s0: 0.08, s1: 0.28, life: 0.32, c: [0.95, 0.95, 0.95], a: 0.3 }); // prettier-ignore
  }
  dash(x, y, vx, vy, c) {
    for (let i = 0; i < 3; i++)
      this.ray(
        x + rr(-0.2, 0.2),
        y + rr(0.2, 1.5),
        atan2(-vy, -vx || 0.01),
        0.1,
        0.9,
        rr(0.7, 1.4),
        0.05,
        c,
        0.2,
      );
  }
  /** What the trade adds to a big swing, at the working end of the tool (x, y, z), moving with (vx, vy). */
  trade(kind, x, y, z, vx, vy) {
    if (LOW && random() < 0.45) return;
    const v = 0.12;
    if (kind === 'fire') {
      this.glow.add({ x: x + rr(-0.1, 0.1), y: y + rr(-0.1, 0.1), z, vx: vx * v + rr(-0.6, 0.6), vy: vy * v + rr(0.4, 1.8), s0: rr(0.16, 0.28), s1: 0.05, life: rr(0.16, 0.34), c: FIRE, c1: EMBER }); // prettier-ignore
      if (random() < 0.6) this.glow.add({ x, y, z, vx: vx * 0.3 + rr(-3, 3), vy: vy * 0.3 + rr(-1, 4), s0: 0.035, s1: 0.01, life: rr(0.25, 0.55), c: [2.2, 1.1, 0.3], c1: EMBER, g: 12 }); // prettier-ignore
      this.flare(x, y, 1.8);
    } else if (kind === 'flour' || kind === 'steam') {
      this.smoke.add({ x, y, z, vx: vx * v + rr(-0.7, 0.7), vy: vy * v + rr(0, kind === 'steam' ? 2.4 : 0.9), s0: 0.1, s1: rr(0.35, 0.6), life: rr(0.4, 0.8), c: [0.97, 0.95, 0.9], a: kind === 'steam' ? 0.3 : 0.5 }); // prettier-ignore
    } else if (kind === 'splash') {
      this.smoke.add({ x, y, z, vx: vx * 0.2 + rr(-1, 1), vy: vy * 0.2 + rr(0, 2), s0: 0.06, s1: rr(0.18, 0.32), life: rr(0.24, 0.45), c: [0.72, 0.88, 0.95], a: 0.5, g: 9 }); // prettier-ignore
      this.glow.add({ x, y, z, vx: vx * 0.3 + rr(-2.5, 2.5), vy: vy * 0.3 + rr(0, 4), s0: 0.05, s1: 0.02, life: rr(0.25, 0.5), c: [0.5, 1, 1.3], g: 16 }); // prettier-ignore
    } else if (kind === 'leaf') {
      this.bit(x, y, vx * 0.22 + rr(-2, 2), vy * 0.22 + rr(0, 3), 0.11, 0.05, LEAF[(random() * 4) | 0], z, {
        g: 5,
        life: rr(0.6, 1.2),
      });
    } else if (kind === 'chips') {
      this.bit(
        x,
        y,
        vx * 0.3 + rr(-3, 3),
        vy * 0.3 + rr(0, 4),
        rr(0.06, 0.13),
        0.035,
        CHIP[(random() * 3) | 0],
        z,
      );
    } else if (kind === 'silk') {
      this.glow.add({ x, y, z, vx: vx * 0.05, vy: vy * 0.05 - 0.4, s0: 0.09, s1: 0.02, life: rr(0.3, 0.6), c: [1.7, 0.45, 1], c1: [0.5, 0.1, 0.4], drag: 1 }); // prettier-ignore
    }
  }
  /** Something heavy comes down on the floor. */
  slam(x, y, k = 1, kind) {
    this.shake = max(this.shake, 0.28 * k);
    this.puff(x, y, 2.4 * k);
    for (const s of [-1, 1]) for (let i = 0; i < 4 * k; i++) this.smoke.add({ x: x + s * 0.3, y: y + 0.08, z: rr(-0.4, 0.5), vx: s * rr(2, 7), vy: rr(0, 0.8), s0: 0.12, s1: rr(0.3, 0.6), life: rr(0.3, 0.55), c: this.dust, a: 0.42, drag: 4 }); // prettier-ignore
    for (let i = 0; i < 5 * k; i++)
      this.bit(
        x + rr(-0.5, 0.5),
        y + 0.05,
        rr(-4, 4),
        rr(2, 7) * k,
        rr(0.04, 0.1),
        0.05,
        0x8a7358,
        rr(-0.3, 0.6),
      );
    if (kind)
      for (let i = 0; i < 14; i++)
        this.trade(kind, x + rr(-0.8, 0.8), y + rr(0.1, 0.5), rr(0, 0.5), rr(-20, 20), rr(10, 34));
  }
  /** A blow lands. a: the way it throws, v: how hard, c: the colour of whoever struck. */
  blow(x, y, a, v, c) {
    const k = min(1.7, 0.4 + v / 26);
    this.flare(x, y, 0.8 + 1.8 * k);
    this.shake = max(this.shake, min(1, v / 38));
    // the star, a breath of its colour round it, and only for a hard one a wave
    this.star.add({
      x,
      y,
      z: 0.75,
      s0: 0.7 * k,
      s1: 1.05 * k,
      life: 0.1 + 0.05 * k,
      c: [min(1, c[0]), min(1, c[1]), min(1, c[2])],
      drag: 0,
      w: 0,
    });
    this.glow.add({
      x,
      y,
      z: 0.6,
      s0: 1.1 * k,
      s1: 1.6 * k,
      life: 0.2,
      c: [c[0] * 0.16, c[1] * 0.16, c[2] * 0.16],
      drag: 0,
    });
    if (v > 15)
      this.ring.add({ x, y, z: 0.6, s0: 0.8 * k, s1: 2 * k, life: 0.26, c: [0.065, 0.055, 0.04], drag: 0 });
    // strokes: short ones all round, long ones the way it throws. They start clear of the middle.
    const n = Math.round(5 + 4 * k);
    const r = random() * 6;
    for (let i = 0; i < n; i++) this.ray(x, y, r + (i / n) * PI * 2 + rr(-0.2, 0.2), 0.75 * k, rr(1.2, 1.9) * k, rr(0.3, 0.7) * k, rr(0.03, 0.055), [1.3, 1.1, 0.8], rr(0.12, 0.2)); // prettier-ignore
    for (let i = 0; i < 4 * k; i++)
      this.ray(
        x,
        y,
        a + rr(-0.3, 0.3),
        0.8 * k,
        rr(2, 3.6) * k,
        rr(0.8, 1.6) * k,
        rr(0.03, 0.07),
        c,
        rr(0.16, 0.28),
      );
    for (let i = 0; i < 9 * k; i++) {
      const w = i % 3 ? a + rr(-0.5, 0.5) : random() * 6.28;
      const u = rr(3, 13);
      this.glow.add({ x: x + cos(w) * 0.4 * k, y: y + sin(w) * 0.4 * k, z: 0.4, vx: cos(w) * u, vy: sin(w) * u, s0: 0.05, s1: 0.012, life: rr(0.2, 0.5), c: [2.4, 1.6, 0.8], c1: c, drag: 3, g: 9 }); // prettier-ignore
    }
    if (v > 16) for (let i = 0; i < 6 * k; i++) this.smoke.add({ x, y, z: rr(-0.3, 0.2), vx: cos(a) * rr(-3, 3) + rr(-2, 2), vy: sin(a) * rr(-3, 3) + rr(-1, 2), s0: 0.15, s1: rr(0.4, 0.8), life: rr(0.3, 0.6), c: [0.94, 0.9, 0.84], a: 0.42 }); // prettier-ignore
  }
  /** Behind somebody who has been thrown. */
  wake(x, y, vx, vy, c) {
    const v = hypot(vx, vy);
    if (v < 13) return;
    this.smoke.add({ x: x + rr(-0.15, 0.15), y: y + rr(-0.15, 0.15), z: -0.25, vx: vx * 0.08, vy: vy * 0.08, s0: 0.2, s1: rr(0.42, 0.62), life: rr(0.35, 0.6), c: [0.93, 0.9, 0.86], a: 0.4 }); // prettier-ignore
    if (v > 24) this.glow.add({ x: x + rr(-0.2, 0.2), y: y + rr(-0.2, 0.2), z: -0.2, vx: vx * 0.1, vy: vy * 0.1, s0: 0.42, s1: 0.1, life: 0.26, c, c1: [c[0] * 0.2, c[1] * 0.2, c[2] * 0.2] }); // prettier-ignore
  }
  /** Out of the picture at (x, y), the blaze pointing back in along a. */
  out(x, y, a, hex) {
    const c = light(hex, 1.1);
    this.shake = 1.25;
    this.flare(x + cos(a) * 2, y + sin(a) * 2, 8, hex);
    // one broad beam of the colour, thin bright ones in it, and three waves going in after each other
    for (let i = 0; i < 30; i++) {
      const wide = i < 7;
      const w = a + rr(-0.3, 0.3) * (wide ? 0.55 : 1);
      this.ray(x, y, w, 0, rr(3, 9), wide ? rr(9, 15) : rr(4, 12), wide ? rr(0.5, 0.95) : rr(0.06, 0.2), wide ? c.map((v) => v * 0.42) : i % 2 ? [1, 0.88, 0.66] : c, rr(0.35, 0.8), wide ? 0.6 : 0.8); // prettier-ignore
    }
    for (let i = 0; i < 3; i++) this.ring.add({ x: x + cos(a) * i, y: y + sin(a) * i, z: 0.9, s0: 0.6, s1: 3.6 + i * 1.9, life: 0.42 + i * 0.13, c: i % 2 ? [0.24, 0.21, 0.16] : c.map((v) => v * 0.3), drag: 0 }); // prettier-ignore
    for (let i = 0; i < (LOW ? 26 : 56); i++) {
      const w = a + rr(-0.8, 0.8);
      const v = rr(5, 34);
      this.glow.add({ x, y, z: rr(-0.4, 1), vx: cos(w) * v, vy: sin(w) * v, s0: rr(0.08, 0.32), s1: 0.02, life: rr(0.5, 1.2), c, c1: [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3], drag: 2.2, g: 5 }); // prettier-ignore
    }
    for (let i = 0; i < 14; i++) this.smoke.add({ x: x + cos(a) * rr(0, 3), y: y + sin(a) * rr(0, 3), z: rr(-1, 0.4), vx: cos(a) * rr(2, 9) + rr(-2, 2), vy: sin(a) * rr(2, 9) + rr(-2, 2), s0: 0.4, s1: rr(1, 2), life: rr(0.6, 1.3), c: [0.95, 0.9, 0.84], a: 0.5 }); // prettier-ignore
    const col = new THREE.Color(hex).getHex();
    for (let i = 0; i < 26; i++) this.bit(x, y, cos(a) * rr(4, 20) + rr(-4, 4), sin(a) * rr(4, 20) + rr(-2, 6), 0.17, 0.09, i % 3 ? col : 0xf7efdc, rr(-0.5, 1), { g: 7, life: rr(1.2, 2.2) }); // prettier-ignore
  }
  /** Into the harbour. */
  dive(x, y) {
    for (let i = 0; i < 26; i++) this.smoke.add({ x: x + rr(-0.5, 0.5), y, z: rr(-0.6, 0.8), vx: rr(-3, 3), vy: rr(4, 14), s0: 0.14, s1: rr(0.3, 0.7), life: rr(0.5, 1), c: [0.86, 0.94, 0.97], a: 0.75, g: 20, drag: 1 }); // prettier-ignore
    for (let i = 0; i < 3; i++)
      this.ring.add({
        x,
        y: y + 0.2,
        z: 1,
        s0: 0.4,
        s1: 2 + i,
        life: 0.5 + i * 0.15,
        c: [0.16, 0.22, 0.25],
        drag: 0,
      });
  }
  /** Somebody comes back: light falling from above. */
  arrive(x, y, hex) {
    const c = light(hex, 1.6);
    this.ring.add({ x, y: y + 0.9, z: 0.4, s0: 1.8, s1: 0.3, life: 0.35, c: c.map((v) => v * 0.3), drag: 0 });
    for (let i = 0; i < 16; i++) this.glow.add({ x: x + rr(-0.6, 0.6), y: y + rr(0, 2.4), z: rr(-0.3, 0.5), vy: rr(-3, 1), s0: 0.1, s1: 0.02, life: rr(0.4, 0.9), c, drag: 1 }); // prettier-ignore
  }
  sparkle(x, y, c = [2.4, 1.7, 0.6], n = 14) {
    for (let i = 0; i < n; i++) {
      const a = random() * 6.28;
      this.glow.add({
        x,
        y,
        z: 0.4,
        vx: cos(a) * rr(1, 4),
        vy: sin(a) * rr(1, 4) + 1.5,
        s0: 0.08,
        s1: 0.01,
        life: rr(0.3, 0.7),
        c,
        g: 3,
      });
    }
  }
  /** A soft glow behind something that wants to be found, for this frame only. */
  halo(x, y, c, s = 1.15) {
    this.glow.still.push([x, y, -0.3, s, ...c]);
  }
  /** A shot has landed or run out. */
  spent(s) {
    if (s.kind === 'pancake') return this.puff(s.x, s.y - 0.1, 1);
    if (s.kind === 'parcel') {
      for (let i = 0; i < 8; i++)
        this.bit(s.x, s.y, rr(-4, 4), rr(1, 6), rr(0.1, 0.2), 0.02, i % 2 ? 0xc79a62 : 0xf7efdc, 0.2, {
          g: 11,
        });
      return this.puff(s.x, s.y, 0.7);
    }
    if (s.kind === 'flame' || s.kind === 'spark')
      for (let i = 0; i < 12; i++) this.trade('fire', s.x, s.y, 0.2, rr(-20, 20), rr(-6, 26));
    else if (s.kind === 'thorn')
      for (let i = 0; i < 9; i++) this.trade('leaf', s.x, s.y, 0.2, rr(-14, 14), rr(0, 24));
    else if (s.kind !== 'hook') this.sparkle(s.x, s.y, [1.4, 1.2, 0.9], 5);
  }
  /** What is in the air. list: Flying.list; from(seat): where a rope starts. */
  shots(list, dt, t, from) {
    for (const s of list) {
      let m = this.meshes.get(s);
      if (m === undefined) {
        m = shotMesh(s.kind);
        this.meshes.set(s, m);
        if (m) {
          m.scale.multiplyScalar(s.r / s.K.r);
          this.g.add(m);
        }
      }
      if (m) {
        const f = s.vx > 0 ? 1 : -1;
        m.position.set(s.x, s.y, 0.05);
        if (s.kind === 'hook') m.rotation.set(0, f > 0 ? 0 : PI, atan2(s.vy, Math.abs(s.vx)));
        else if (s.kind === 'pancake') m.rotation.set(0.5, 0, -f * s.t * 9);
        else m.rotation.set(0, 0, -f * s.t * (s.kind === 'saw' ? 26 : 11));
      }
      if (s.kind === 'hook') {
        const p = from(s.seat);
        if (p)
          for (const w of [0, 1])
            this.streak.line(
              w ? s.x : p.x,
              w ? s.y : p.y,
              w ? p.x : s.x,
              w ? p.y : s.y,
              0.022,
              0.8,
              0.66,
              0.42,
              0.06,
            );
      } else if (s.kind === 'flame' || s.kind === 'spark') {
        for (let i = 0; i < this.n * (LOW ? 2 : 3); i++) this.glow.add({ x: s.x + rr(-0.12, 0.12), y: s.y + rr(-0.12, 0.12), z: rr(-0.1, 0.25), vx: s.vx * 0.35, vy: s.vy * 0.3 + rr(0.4, 2), s0: rr(0.24, 0.42) * (s.r / 0.38), s1: 0.06, life: rr(0.14, 0.3), c: FIRE, c1: EMBER, drag: 1 }); // prettier-ignore
        if (s.kind === 'spark') for (let i = 0; i < this.n * 2; i++) this.glow.add({ x: s.x, y: s.y, z: 0.2, vx: -s.vx * rr(0, 0.4), vy: rr(1, 7), s0: 0.045, s1: 0.01, life: 0.4, c: [3, 2, 0.9], c1: EMBER, g: 16 }); // prettier-ignore
        this.flare(s.x, s.y, 2.4);
      } else if (s.kind === 'thorn') {
        // roots breaking through, running along the floor
        for (let i = 0; i < this.n * 3; i++) this.bit(s.x + rr(-0.25, 0.25), s.y - 0.1, s.vx * 0.1 + rr(-0.6, 0.6), rr(3, 6.5), rr(0.05, 0.08), rr(0.26, 0.46), i ? 0x4f7a34 : 0x6b4a30, rr(-0.2, 0.3), { life: 0.36, w: rr(-3, 3) }); // prettier-ignore
        if (this.n && random() < 0.7) this.puff(s.x, s.y - 0.3, 0.4);
      } else if (this.n && random() < 0.7)
        this.glow.add({
          x: s.x,
          y: s.y,
          z: -0.1,
          s0: s.r * 0.7,
          s1: 0.05,
          life: 0.16,
          c: [0.3, 0.25, 0.17],
          drag: 0,
        });
      if (s.stamp && this.n)
        this.glow.add({ x: s.x, y: s.y, z: 0.1, s0: 0.5, s1: 0.1, life: 0.2, c: [2, 1.3, 0.4], drag: 0 });
    }
    for (const [s, m] of this.meshes)
      if (!list.includes(s)) {
        if (m) this.g.remove(m);
        this.meshes.delete(s);
      }
  }
  /** The master's stamp, waiting on the floor. */
  stamp(at, t) {
    if (!this.seal) {
      this.seal = stampMesh();
      this.g.add(this.seal);
    }
    this.seal.visible = !!at;
    if (!at) return;
    const y = at.y + 0.85 + sin(t * 2.4) * 0.1;
    this.seal.position.set(at.x, y, 0);
    this.seal.rotation.y = t * 1.6;
    this.halo(at.x, y, [1, 0.62, 0.2], 1.3);
    if (random() < 0.2) this.glow.add({ x: at.x + rr(-0.5, 0.5), y: at.y + 0.2, z: 0.2, vy: 1.1, s0: 0.05, s1: 0.01, life: 1, c: [2.2, 1.5, 0.6], drag: 0.2 }); // prettier-ignore
  }
  /** Every frame, before anything else. n: how many sixtieths of a second have gone by, for whatever pours out steadily. */
  begin(dt) {
    this.streak.begin();
    this.beat = min(3, (this.beat || 0) + dt * 60);
    this.n = Math.floor(this.beat);
    this.beat -= this.n;
  }
  /** Once a frame, after everything has been put in the air. */
  draw(dt) {
    for (let i = this.rays.length - 1; i >= 0; i--) {
      const r = this.rays[i];
      if ((r.t += dt) >= r.life) {
        this.rays.splice(i, 1);
        continue;
      }
      const k = r.t / r.life;
      const e = 1 - (1 - k) * (1 - k);
      const d = r.r0 + (r.r1 - r.r0) * e;
      const l = r.l * (1 - k * 0.8);
      const f = 1 - k * k;
      const [c, s] = [cos(r.a), sin(r.a)];
      this.streak.line(
        r.x + c * d,
        r.y + s * d,
        r.x + c * (d + l),
        r.y + s * (d + l),
        r.w * (1 - k * 0.6),
        r.c[0] * f,
        r.c[1] * f,
        r.c[2] * f,
        r.z,
      );
    }
    this.streak.end();
    this.chim -= dt;
    if (this.chimneys?.length && this.chim < 0) {
      this.chim = LOW ? 0.34 : 0.17;
      const [x, y, z] = this.chimneys[(random() * this.chimneys.length) | 0];
      const far = z < -20 ? 3.4 : 1;
      this.smoke.add({ x, y, z, vx: rr(0.3, 0.8) * far, vy: rr(0.7, 1.1) * far, s0: 0.22 * far, s1: rr(1, 1.7) * far, life: rr(2.6, 4), c: [0.86, 0.83, 0.82], a: 0.2, drag: 0.1, w: 0.3 }); // prettier-ignore
    }
    this.sweep.tick(dt);
    this.boxes(dt);
    this.glow.tick(dt);
    this.smoke.tick(dt);
    this.ring.tick(dt);
    this.star.tick(dt);
    this.lp = max(0, this.lp - dt * (20 + this.lp * 9));
    this.light.intensity = this.lp;
    this.shake = max(0, this.shake - dt * 2.8);
  }
  boxes(dt) {
    const m = (this.m4 ||= new THREE.Matrix4());
    const q = (this.q4 ||= new THREE.Quaternion());
    const e = (this.e3 ||= new THREE.Euler());
    const p = (this.p3 ||= new THREE.Vector3());
    const s = (this.s3 ||= new THREE.Vector3());
    const c = (this.cc ||= new THREE.Color());
    let k = 0;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i];
      if ((b.t += dt) > b.life) {
        this.bits.splice(i, 1);
        continue;
      }
      b.vy -= (b.g ?? 19) * dt;
      if (b.g !== undefined) b.vx += sin(b.t * 7 + b.b) * 6 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.vy < 0 && b.y < 0.03 && b.y > -0.5 && this.floor(b.x)) {
        b.vy *= -0.38;
        b.vx *= 0.6;
        b.w *= 0.5;
        b.y = 0.04;
      }
      b.a += b.w * dt;
      const f = min(1, (b.life - b.t) * 5);
      m.compose(
        p.set(b.x, b.y, b.z),
        q.setFromEuler(e.set(b.a, b.b, b.a * 0.7)),
        s.set(b.l * f, b.s * f, b.s * f),
      );
      this.box.setMatrixAt(k, m);
      this.box.setColorAt(k, c.set(b.col).convertSRGBToLinear());
      k++;
    }
    this.box.count = k;
    if (k) {
      this.box.instanceMatrix.needsUpdate = true;
      this.box.instanceColor.needsUpdate = true;
    }
  }
  clear() {
    for (const m of this.meshes.values()) if (m) this.g.remove(m);
    this.meshes.clear();
    if (this.seal) this.seal.visible = false;
    this.bits.length = this.rays.length = 0;
    for (const L of this.sweep.L) L.length = 0;
    for (const P of [this.glow, this.smoke, this.ring, this.star]) for (const p of P.P) p.t = p.life;
    this.shake = 0;
  }
}
