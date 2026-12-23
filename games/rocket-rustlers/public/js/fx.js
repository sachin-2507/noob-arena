/* global THREE, REAL */
// Smoke, flames, sparks, dust and blood-red bandanna threads: one pool of soft round pictures, drawn in two calls (one
// that glows, one that does not), plus tracers, lightning, chips of rock and shell cases.
import { GUNS } from './rules.js';
import { dartMesh, stickMesh } from './arms.js';

const { random, min, max, abs, sin, cos, atan2, hypot, PI } = Math;
const rr = (a, b) => a + random() * (b - a);
const LOW = REAL.LOW;

class Puffs {
  /** glow: true, false (smoke) or 'tongue' (a flame that points along its own x, from x = -1) */
  constructor(n, glow) {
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
      // (a flame has a body of its own: only added to a bright sky it would be plain white)
      ...(glow === 'tongue'
        ? {
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
          }
        : { blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending }),
      uniforms: { sunny: { value: 1 } },
      vertexShader: `attribute vec4 at, col; attribute vec2 rot; varying vec2 q; varying vec4 c; varying float sd;
void main(){ q = position.xy; c = col; sd = rot.y; float a = rot.x, s = sin( a ), k = cos( a ); vec4 p = viewMatrix * vec4( at.xyz, 1.0 ); p.xy += vec2( q.x * k - q.y * s, q.x * s + q.y * k ) * at.w; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 q; varying vec4 c; varying float sd; uniform float sunny;
float h( vec2 p ){ return fract( sin( dot( p, vec2( 12.7, 78.2 ) ) + sd ) * 43758.5 ); }
float n( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
void main(){ float d = length( q ); float k = n( q * 2.6 + sd ) * 0.62 + n( q * 6.1 + sd * 2.0 ) * 0.38;
${
  glow === 'tongue'
    ? `vec2 p = vec2( q.x + 1.0, q.y ); float w = 0.0;
  for( int i = 0; i < 3; i++ ){ float b = i == 0 ? 0.0 : i == 1 ? 0.62 : -0.62, l = i == 0 ? 1.5 + 0.45 * h( vec2( 3.0, 1.0 ) ) : ( 0.45 + 0.4 * h( vec2( b, 5.0 ) ) ) * c.a; vec2 e = vec2( p.x * cos( b ) + p.y * sin( b ), p.y * cos( b ) - p.x * sin( b ) ); float t = e.x / l; if( t > 0.0 && t < 1.0 ) w = max( w, 1.0 - ( abs( e.y + ( k - 0.5 ) * 0.34 * t ) / ( ( i == 0 ? 0.62 : 0.34 ) * pow( t, 0.55 ) * pow( 1.0 - t, 0.8 ) ) ) ); }
  float a = smoothstep( 0.0, 0.3, w ), m = smoothstep( 0.35, 0.8, w ) * smoothstep( 1.5, 0.3, p.x ); gl_FragColor = vec4( mix( c.rgb * ( 0.55 + 0.6 * w ), min( c.rgb * 1.5 + 0.35, vec3( 1.0 ) ), m ) * a * min( 1.0, c.a * 1.4 ), a * 0.9 * min( 1.0, c.a * 1.4 ) );`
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
    p.r = o.r ?? random() * 6.28;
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
      R[k * 2] = q[7] || 0;
      R[k * 2 + 1] = q[8] || 0;
      k++;
    }
    this.still.length = 0;
    this.mesh.geometry.instanceCount = k;
    if (k) this.at.needsUpdate = this.col.needsUpdate = this.rot.needsUpdate = true;
  }
}

/** Streaks: tracers and lightning, as thin glowing ribbons facing the camera. */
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
      fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float w = 1.0 - abs( q.y * 2.0 - 1.0 ); gl_FragColor = vec4( c * ( w * w + 0.8 * pow( w, 8.0 ) ) * q.x, 1.0 ); }`,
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

const FIRE = [2.6, 1.25, 0.34];
const EMBER = [1.2, 0.22, 0.03];
export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.g = new THREE.Group();
    scene.add(this.g);
    this.glow = new Puffs(LOW ? 380 : 800, true);
    this.smoke = new Puffs(LOW ? 220 : 480, false);
    this.streak = new Streaks(260);
    this.tongue = new Puffs(40, 'tongue');
    this.g.add(this.smoke.mesh, this.glow.mesh, this.tongue.mesh, this.streak.mesh);
    this.bolts = [];
    this.shake = 0;
    // chips of rock, splinters, brass cases: little boxes that bounce once and are gone
    this.bits = [];
    this.nb = LOW ? 60 : 160;
    this.box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 }), this.nb); // prettier-ignore
    this.box.frustumCulled = false;
    this.box.castShadow = false;
    this.box.setColorAt(0, new THREE.Color(1, 1, 1));
    this.g.add(this.box);
    // a light for the biggest flash of the moment (always there, so no shader is ever made again)
    this.light = new THREE.PointLight(0xffa550, 0, 13, 1.8);
    this.light.position.z = 2.4;
    this.g.add(this.light);
    this.lp = 0;
    this.darts = [];
    this.sticks = new Map();
    this.dust = [0.8, 0.66, 0.48];
  }
  place(look) {
    this.dust = { desert: [0.86, 0.62, 0.42], mine: [0.5, 0.42, 0.35], snow: [0.95, 0.97, 1], forest: [0.45, 0.42, 0.3] }[look]; // prettier-ignore
  }
  flare(x, y, p) {
    if (p < this.lp) return;
    this.lp = p;
    this.light.position.set(x, y, 2.2);
  }
  muzzle(g, x, y, a) {
    const G = GUNS[g];
    const big = G.heavy || G.pellets ? 1.5 : 1;
    const [c, s] = [cos(a), sin(a)];
    if (G.kind === 'flame' || G.kind === 'arc') return this.flare(x, y, G.kind === 'arc' ? 2.4 : 2);
    this.flare(x, y, 2.6 * big);
    const l = 0.34 * big * rr(0.85, 1.15);
    this.tongue.add({ x: x + c * l, y: y + s * l, z: 0.12, s0: l, s1: l * 1.1, r: a, w: 0, life: 0.075, c: [1, 0.55, 0.14], c1: [0.9, 0.3, 0.05], drag: 0 }); // prettier-ignore
    this.glow.add({
      x: x + c * 0.1,
      y: y + s * 0.1,
      z: 0.1,
      s0: 0.34 * big,
      s1: 0.2,
      life: 0.08,
      c: [0.3, 0.14, 0.03],
      c1: EMBER,
      drag: 0,
    });
    for (let i = 0; i < 4 * big; i++) {
      const w = a + rr(-0.4, 0.4);
      this.glow.add({ x, y, z: 0.1, vx: cos(w) * rr(3, 11), vy: sin(w) * rr(3, 11), s0: 0.03, s1: 0.01, life: rr(0.08, 0.2), c: [2.2, 1.1, 0.3], c1: EMBER, g: 6 }); // prettier-ignore
    }
    for (let i = 0; i < 2 * big; i++) this.smoke.add({ x: x + c * 0.1, y: y + s * 0.1, z: 0.05, vx: c * rr(0.6, 2.2), vy: s * rr(0.6, 2.2) + 0.5, s0: 0.07, s1: rr(0.24, 0.45) * big, life: rr(0.35, 0.8), c: [0.82, 0.8, 0.77], a: 0.34 }); // prettier-ignore
    if (G.kind === 'ball' && !G.pellets)
      this.bit(x - c * 0.6, y - s * 0.6 + 0.04, rr(-1.2, 1.2) - c, rr(2.4, 4), 0.035, 0.014, 0xd9a441);
  }
  bit(x, y, vx, vy, l, w, col, z = 0.2) {
    if (this.bits.length >= this.nb) this.bits.shift();
    this.bits.push({ x, y, z, vx, vy, vz: rr(-0.8, 1.2), a: random() * 6, b: random() * 6, w: rr(-16, 16), l, s: w, col, t: 0, life: rr(0.9, 1.7) }); // prettier-ignore
  }
  wall(s, x, y, nx, ny) {
    if (s.G.kind === 'flame') {
      if (random() < 0.3)
        this.glow.add({
          x,
          y,
          vx: rr(-1, 1),
          vy: rr(0.5, 2),
          s0: 0.16,
          s1: 0.4,
          life: 0.3,
          c: FIRE,
          c1: EMBER,
        });
      return;
    }
    const d = this.dust;
    const n = s.G.pellets ? 1 : 3;
    for (let i = 0; i < n; i++) this.smoke.add({ x, y, z: rr(-0.2, 0.3), vx: nx * rr(0.5, 2.4) + rr(-0.8, 0.8), vy: ny * rr(0.5, 2.4) + rr(-0.3, 0.9), s0: 0.06, s1: rr(0.2, 0.42), life: rr(0.3, 0.7), c: d, a: 0.6 }); // prettier-ignore
    for (let i = 0; i < n + 1; i++) this.glow.add({ x, y, z: 0.1, vx: nx * rr(1, 6) + rr(-3, 3), vy: ny * rr(1, 6) + rr(-3, 3), s0: 0.028, s1: 0.008, life: rr(0.1, 0.28), c: [3, 1.9, 0.8], c1: EMBER, g: 12 }); // prettier-ignore
    if (random() < 0.7)
      this.bit(x, y, nx * rr(1, 4) + rr(-1.5, 1.5), ny * rr(1, 4) + rr(0, 2), rr(0.03, 0.08), 0.04, 0x8a6a50);
    if (s.G.kind === 'dart') this.stick(s, x, y);
  }
  stick(s, x, y) {
    const m = dartMesh();
    m.position.set(x, y, 0);
    m.rotation.z = atan2(s.vy, s.vx);
    this.g.add(m);
    this.darts.push({ m, t: 0 });
    if (this.darts.length > 14) this.g.remove(this.darts.shift().m);
  }
  blood(x, y, a, big, col) {
    // threads and dust knocked out of the clothes, a puff of red
    for (let i = 0; i < (big ? 9 : 4); i++) this.smoke.add({ x, y, z: 0.2, vx: cos(a) * rr(0.5, 4) + rr(-1.4, 1.4), vy: sin(a) * rr(0.5, 4) + rr(-0.6, 1.8), s0: 0.05, s1: rr(0.1, 0.24), life: rr(0.18, 0.45), c: [0.62, 0.09, 0.05], a: 0.75, g: 5 }); // prettier-ignore
    if (big)
      for (let i = 0; i < 5; i++)
        this.bit(x, y, cos(a) * rr(1, 5) + rr(-2, 2), rr(1, 5), 0.07, 0.03, col || 0x7a4a28);
  }
  /** One nozzle for one frame: a flickering flame, sparks and steam (as much per second on every screen). */
  jet(dt, x, y, vx, vy, tank) {
    const c = tank ? [0.16, 0.5, 1] : [1, 0.46, 0.1];
    // the faster they fly, the more it trails behind
    const r = Math.atan2(-9 + min(0, vy * 0.35), -vx * 0.55) + rr(-0.05, 0.05);
    const l = rr(0.26, 0.36);
    this.tongue.still.push([x + cos(r) * l, y + 0.03 + sin(r) * l, -0.12, l, ...c, r, random() * 50]);
    this.glow.still.push([x, y - 0.12, -0.14, 0.34, c[0] * 0.3, c[1] * 0.3, c[2] * 0.3]);
    if (random() < dt * 20) this.glow.add({ x: x + rr(-0.03, 0.03), y: y - 0.3, z: -0.12, vx: vx * 0.5 + rr(-0.7, 0.7), vy: vy * 0.4 - rr(3, 7), s0: 0.035, s1: 0.012, life: rr(0.12, 0.3), c, c1: tank ? [0.1, 0.3, 1] : EMBER, drag: 1 }); // prettier-ignore
    if (random() < dt * (LOW ? 13 : 42)) this.smoke.add({ x, y: y - 0.45, z: -0.15, vx: vx * 0.3 + rr(-0.5, 0.5), vy: vy * 0.25 - rr(1.5, 3), s0: 0.07, s1: rr(0.25, 0.5), life: rr(0.4, 0.9), c: [0.9, 0.9, 0.9], a: 0.24 }); // prettier-ignore
  }
  step(x, y, k = 1) {
    for (let i = 0; i < 2 * k; i++) this.smoke.add({ x: x + rr(-0.15, 0.15) * k, y: y + 0.05, z: rr(-0.2, 0.3), vx: rr(-0.9, 0.9) * k, vy: rr(0.2, 0.9), s0: 0.05, s1: rr(0.14, 0.34) * (0.7 + 0.3 * k), life: rr(0.3, 0.6), c: this.dust, a: 0.42 }); // prettier-ignore
  }
  boom(x, y, r) {
    this.flare(x, y, 9);
    this.shake = max(this.shake, 1);
    for (let i = 0; i < 16; i++) {
      const a = random() * 6.28;
      const v = rr(1, 10);
      this.glow.add({ x, y, z: rr(-0.4, 0.6), vx: cos(a) * v, vy: sin(a) * v + 1, s0: rr(0.35, 0.8), s1: rr(0.8, 1.5), life: rr(0.18, 0.46), c: [1.7, 0.82, 0.24], c1: EMBER, drag: 5 }); // prettier-ignore
    }
    this.glow.add({
      x,
      y,
      z: 0.4,
      s0: r * 0.35,
      s1: r * 1.05,
      life: 0.13,
      c: [1.9, 1.3, 0.7],
      c1: [0.5, 0.15, 0.03],
      drag: 0,
    });
    for (let i = 0; i < 26; i++) {
      const a = random() * 6.28;
      const v = rr(6, 22);
      this.glow.add({ x, y, z: rr(-0.3, 0.6), vx: cos(a) * v, vy: sin(a) * v, s0: 0.055, s1: 0.012, life: rr(0.3, 0.8), c: [3, 1.5, 0.4], c1: EMBER, drag: 2.4, g: 14 }); // prettier-ignore
    }
    for (let i = 0; i < (LOW ? 10 : 20); i++) {
      const a = random() * 6.28;
      const v = rr(0.6, 5.5);
      const s = rr(0.18, 0.4);
      this.smoke.add({ x: x + cos(a) * 0.4, y: y + sin(a) * 0.4, z: rr(-1, 0.6), vx: cos(a) * v, vy: sin(a) * v + 1.3, s0: 0.3, s1: rr(0.9, 1.9), life: rr(0.7, 1.8), c: [s, s * 0.93, s * 0.86], c1: [0.55, 0.52, 0.48], a: 0.62, drag: 2.6 }); // prettier-ignore
    }
    for (let i = 0; i < 9; i++)
      this.bit(x, y, rr(-9, 9), rr(2, 11), rr(0.06, 0.2), rr(0.05, 0.13), 0x7a5a42, rr(-0.6, 0.6));
  }
  /** A soft glow behind something that wants to be found, for this frame only. */
  halo(x, y, c, s = 1.15) {
    this.glow.still.push([x, y, -0.3, s, ...c]);
  }
  arc(ax, ay, bx, by) {
    this.bolts.push({ ax, ay, bx, by, t: 0.09 });
    this.flare(bx, by, 3);
    for (let i = 0; i < 2; i++) this.glow.add({ x: bx, y: by, z: 0.2, vx: rr(-5, 5), vy: rr(-5, 5), s0: 0.06, s1: 0.01, life: 0.2, c: [0.9, 1.9, 3], g: 9 }); // prettier-ignore
  }
  sparkle(x, y, c = [2.4, 1.7, 0.6]) {
    for (let i = 0; i < 14; i++) {
      const a = random() * 6.28;
      this.glow.add({
        x,
        y,
        z: 0.3,
        vx: cos(a) * rr(1, 4),
        vy: sin(a) * rr(1, 4) + 1.5,
        s0: 0.07,
        s1: 0.01,
        life: rr(0.3, 0.7),
        c,
        g: 3,
      });
    }
  }
  /** Everything in the air, drawn from the physics (shots: Shots). */
  draw(dt, S, M) {
    const L = this.streak;
    L.begin();
    for (const s of S.list) {
      const G = s.G;
      if (G.kind === 'flame') {
        const k = s.t / s.life;
        this.glow.add({ x: s.x, y: s.y, z: rr(-0.15, 0.25), vx: s.vx * 0.4, vy: s.vy * 0.4 + 0.6, s0: 0.09 + k * 0.32, s1: 0.2 + k * 0.4, life: 0.11, c: [2.1 - k, 0.95 - k * 0.6, 0.24], c1: EMBER, drag: 1 }); // prettier-ignore
        if (random() < 0.05)
          this.smoke.add({
            x: s.x,
            y: s.y,
            z: 0,
            vy: 1.6,
            s0: 0.12,
            s1: 0.5,
            life: 0.7,
            c: [0.3, 0.28, 0.26],
            a: 0.3,
          });
        continue;
      }
      const v = hypot(s.vx, s.vy);
      if (G.kind === 'ball') {
        const l = min(G.id === 'longtom' ? 9 : 2.6, hypot(s.x - s.x0, s.y - s.y0));
        const w = G.pellets ? 0.022 : G.id === 'longtom' ? 0.05 : 0.036;
        const run = hypot(s.x - s.x0, s.y - s.y0);
        const [f, e] = [s.ox ? max(0, 1 - run / 7) : 0, s.ox ? max(0, 1 - (run - l) / 7) : 0];
        const [ox, oy] = [s.ox || 0, s.oy || 0];
        L.line(
          s.x - (s.vx / v) * l + ox * e,
          s.y - (s.vy / v) * l + oy * e,
          s.x + ox * f,
          s.y + oy * f,
          w,
          2.2,
          1.3,
          0.42,
        );
      } else if (G.kind === 'rocket') {
        this.glow.add({ x: s.x, y: s.y, z: 0, s0: 0.22, s1: 0.05, life: 0.13, c: [3, 1.6, 0.5], c1: EMBER });
        this.smoke.add({ x: s.x, y: s.y, z: rr(-0.1, 0.1), vx: rr(-0.4, 0.4), vy: rr(-0.2, 0.6), s0: 0.1, s1: rr(0.3, 0.55), life: rr(0.5, 1), c: [0.88, 0.86, 0.84], a: 0.42 }); // prettier-ignore
        L.line(
          s.x - (s.vx / v) * 0.5,
          s.y - (s.vy / v) * 0.5,
          s.x + (s.vx / v) * 0.12,
          s.y + (s.vy / v) * 0.12,
          0.1,
          2.2,
          0.7,
          0.4,
        );
        this.flare(s.x, s.y, 2.2);
      } else if (G.kind === 'dart')
        L.line(s.x - (s.vx / v) * 1.5, s.y - (s.vy / v) * 1.5, s.x, s.y, 0.045, 1.1, 1.2, 1.3);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      if ((b.t -= dt) < 0) {
        this.bolts.splice(i, 1);
        continue;
      }
      const n = 9;
      const l = hypot(b.bx - b.ax, b.by - b.ay);
      for (let q = 0; q < 2; q++) {
        let [x, y] = [b.ax, b.ay];
        for (let k = 1; k <= n; k++) {
          const e = k === n ? 0 : 0.055 * l + 0.05;
          const u = b.ax + ((b.bx - b.ax) * k) / n + rr(-e, e);
          const w = b.ay + ((b.by - b.ay) * k) / n + rr(-e, e);
          L.line(u, w, x, y, q ? 0.03 : 0.06, 0.9, 1.8, 3.2, 0.15);
          L.line(x, y, u, w, q ? 0.03 : 0.06, 0.9, 1.8, 3.2, 0.15);
          [x, y] = [u, w];
        }
      }
    }
    L.end();
    // dynamite, turning over, its fuse spitting
    for (const t of S.tnt) {
      let m = this.sticks.get(t);
      if (!m) {
        this.sticks.set(t, (m = stickMesh()));
        this.g.add(m);
      }
      m.position.set(t.x, t.y, 0.1);
      m.rotation.set(0.4, 0, -t.spin);
      const c = cos(-t.spin);
      const s = sin(-t.spin);
      this.glow.add({ x: t.x - s * 0.24, y: t.y + c * 0.24, z: 0.15, vx: rr(-2, 2), vy: rr(0, 3), s0: 0.06 + 0.04 * sin(t.t * 40), s1: 0.01, life: 0.16, c: [3, 2, 0.8], c1: EMBER, g: 8 }); // prettier-ignore
    }
    for (const [t, m] of this.sticks)
      if (!S.tnt.includes(t)) {
        this.g.remove(m);
        this.sticks.delete(t);
      }
    for (let i = this.darts.length - 1; i >= 0; i--)
      if ((this.darts[i].t += dt) > 9) {
        this.g.remove(this.darts[i].m);
        this.darts.splice(i, 1);
      }
    this.boxes(dt, M);
    this.glow.tick(dt);
    this.tongue.tick(dt);
    this.smoke.tick(dt);
    this.lp = max(0, this.lp - dt * (20 + this.lp * 9));
    this.light.intensity = this.lp;
    this.shake = max(0, this.shake - dt * 2.6);
  }
  boxes(dt, M) {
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
      b.vy -= 19 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (M && M.at(b.x, b.y) < 0.03 && b.vy < 0) {
        b.vy *= -0.38;
        b.vx *= 0.6;
        b.w *= 0.5;
        b.y += 0.03;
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
    for (const m of this.sticks.values()) this.g.remove(m);
    this.sticks.clear();
    for (const d of this.darts) this.g.remove(d.m);
    this.darts.length = this.bits.length = this.bolts.length = 0;
    for (const P of [this.glow, this.smoke]) for (const p of P.P) p.t = p.life;
    this.shake = 0;
  }
}
export { abs, PI };
