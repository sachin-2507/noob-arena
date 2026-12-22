// Small things that fly: cheese crumbs, dust from the boards, cracker bits, puffs of cloud, confetti.
import * as THREE from 'three';

const N = 420;
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  AX = new THREE.Vector3(),
  COL = new THREE.Color();

/** Solid bits: tumbling lumps that fall and bounce once. */
class Bits {
  constructor(scene, geo, mat, n) {
    this.n = n;
    this.m = new THREE.InstancedMesh(geo, mat, n);
    this.m.frustumCulled = false;
    this.m.castShadow = true;
    this.m.setColorAt(0, COL.set(0xffffff));
    this.p = Array.from({ length: n }, () => ({ life: 0 }));
    this.at = 0;
    M.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.m.setMatrixAt(i, M);
    scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, size, life, color, floor, o = {}) {
    const i = this.at;
    this.at = (i + 1) % this.n;
    Object.assign(this.p[i], {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      size,
      life,
      max: life,
      floor,
      a: Math.random() * 6,
      w: (Math.random() - 0.5) * 16,
      ax: Math.random() - 0.5,
      ay: Math.random() - 0.5,
      az: Math.random() - 0.5,
      drag: o.drag || 0.4,
      g: o.g ?? 17,
      flat: o.flat || 0,
    });
    this.m.setColorAt(i, COL.set(color));
    this.m.instanceColor.needsUpdate = true;
    this.live = true;
  }
  update(dt) {
    if (!this.live) return;
    let any = false;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if (p.life <= 0) {
        if (p.done) continue;
        p.done = true;
        M.makeScale(0, 0, 0);
        this.m.setMatrixAt(i, M);
        continue;
      }
      any = true;
      p.done = false;
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vy -= p.g * dt;
      p.vx *= k;
      p.vz *= k;
      if (p.drag > 1.5) p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.a += p.w * dt;
      if (p.y < p.floor && p.vy < 0 && p.y > p.floor - 0.4) {
        p.y = p.floor;
        p.vy *= -0.32;
        p.vx *= 0.6;
        p.vz *= 0.6;
        p.w *= 0.5;
      }
      const s = p.size * Math.min(1, p.life * 4);
      M.compose(
        P.set(p.x, p.y, p.z),
        Q.setFromAxisAngle(AX.set(p.ax, p.ay, p.az).normalize(), p.a),
        S.set(s, p.flat ? s * p.flat : s, s),
      );
      this.m.setMatrixAt(i, M);
    }
    this.m.instanceMatrix.needsUpdate = true;
    this.live = any;
  }
}

/** Soft things: dust and cloud, as points that always face you. */
class Puffs {
  constructor(scene, n) {
    this.n = n;
    this.at = 0;
    const g = (this.g = new THREE.BufferGeometry());
    this.pos = new Float32Array(n * 3);
    this.dat = new Float32Array(n * 2); // size, alpha
    this.col = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aD', new THREE.BufferAttribute(this.dat, 2));
    g.setAttribute('aC', new THREE.BufferAttribute(this.col, 3));
    this.u = { uH: { value: 600 } };
    this.m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec2 aD; attribute vec3 aC; varying float vA; varying vec3 vC; uniform float uH;
void main() { vA = aD.y; vC = aC; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(420.0, aD.x * uH / max(0.2, -p.z)); gl_Position = projectionMatrix * p; }`,
        fragmentShader: `varying float vA; varying vec3 vC;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r); gl_FragColor = vec4(vC * (0.88 + 0.12 * -q.y), vA * a * a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 5;
    this.p = Array.from({ length: n }, () => ({ life: 0 }));
    scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, size, grow, life, color, alpha) {
    const i = this.at;
    this.at = (i + 1) % this.n;
    Object.assign(this.p[i], { x, y, z, vx, vy, vz, size, grow, life, max: life, alpha });
    COL.set(color).toArray(this.col, i * 3);
    this.g.attributes.aC.needsUpdate = true;
    this.live = true;
  }
  update(dt) {
    if (!this.live) return;
    let any = false;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i];
      if (p.life <= 0) {
        this.dat[i * 2 + 1] = 0;
        continue;
      }
      any = true;
      p.life -= dt;
      const k = Math.exp(-2.2 * dt);
      p.vx *= k;
      p.vy *= k;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.size += p.grow * dt;
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.dat[i * 2] = p.size;
      const t = p.life / p.max;
      this.dat[i * 2 + 1] = p.alpha * Math.min(1, t * 1.6) * Math.min(1, (1 - t) * 9);
    }
    this.g.attributes.position.needsUpdate = true;
    this.g.attributes.aD.needsUpdate = true;
    this.live = any;
  }
}

export class Fx {
  constructor(scene, hi) {
    this.hi = hi;
    const lump = new THREE.DodecahedronGeometry(0.5, 0);
    const p = lump.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 0.75 + 0.5 * Math.abs(Math.sin(p.getX(i) * 9 + p.getY(i) * 17 + p.getZ(i) * 5));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    lump.computeVertexNormals();
    this.bits = new Bits(scene, lump, new THREE.MeshStandardMaterial({ roughness: 0.75 }), hi ? 260 : 130);
    this.paper = new Bits(
      scene,
      new THREE.PlaneGeometry(1, 0.62),
      new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }),
      hi ? N : 180,
    );
    this.paper.m.castShadow = false;
    this.puffs = new Puffs(scene, hi ? 220 : 110);
  }
  size(h, fov) {
    this.puffs.u.uH.value = h / (2 * Math.tan((fov * Math.PI) / 360));
  }
  r(k) {
    return (Math.random() - 0.5) * 2 * k;
  }
  /** Crumbs off the wheel (color: the cheese). */
  crumbs(x, y, z, vx, vz, n, color, up = 2.4) {
    if (!this.hi) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++)
      this.bits.add(
        x + this.r(0.2),
        y + 0.06,
        z + this.r(0.2),
        vx * 0.3 + this.r(1.6),
        up * (0.4 + Math.random()),
        vz * 0.3 + this.r(1.6),
        0.03 + Math.random() * 0.055,
        0.8 + Math.random() * 0.8,
        color,
        y + 0.02,
      );
  }
  dust(x, y, z, n, k = 1, color = 0xc9a987) {
    if (!this.hi) n = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        v = (0.8 + Math.random() * 1.6) * k;
      this.puffs.add(
        x + Math.sin(a) * 0.15,
        y + 0.08,
        z + Math.cos(a) * 0.15,
        Math.sin(a) * v,
        0.35 + Math.random() * 0.5,
        Math.cos(a) * v,
        0.16 * k,
        0.9 * k,
        0.45 + Math.random() * 0.35,
        color,
        0.3,
      );
    }
  }
  cracker(x, y, z, n, col = [0xd9a868, 0xb87f40]) {
    for (let i = 0; i < n; i++)
      this.bits.add(
        x + this.r(0.9),
        y - 0.05,
        z + this.r(0.9),
        this.r(1.6),
        0.6 + Math.random() * 2.2,
        this.r(1.6),
        0.05 + Math.random() * 0.11,
        0.9 + Math.random() * 0.6,
        col[i % 3 ? 0 : 1],
        y - 60,
      );
  }
  cloud(x, y, z, vy = 2) {
    for (let i = 0; i < (this.hi ? 26 : 12); i++) {
      const a = Math.random() * 6.28,
        v = 1 + Math.random() * 3.4;
      this.puffs.add(
        x + this.r(0.5),
        y + this.r(0.4),
        z + this.r(0.5),
        Math.sin(a) * v,
        Math.random() * vy,
        Math.cos(a) * v,
        0.8 + Math.random(),
        2.4,
        0.9 + Math.random() * 0.7,
        0xf2ecec,
        0.5,
      );
    }
  }
  /** Down it goes: into water, lava, snow, sand or leaves. k: how big. */
  splash(kind, x, y, z, k = 1) {
    const n = Math.round((this.hi ? 1 : 0.5) * 34 * Math.min(1, k + 0.3));
    const wet = kind === 'water',
      hot = kind === 'lava';
    const S = {
      water: { bit: [0xdff2f6, 0xa8dce6, 0xffffff], puff: 0xe8f6f8, up: 6.2, out: 2.2, size: 0.055, a: 0.55 },
      lava: { bit: [0xff7a1c, 0xffb040, 0xe83c08], puff: 0x4a3a38, up: 5.6, out: 2, size: 0.06, a: 0.5 },
      snow: { bit: [0xffffff, 0xe6eef8, 0xf4f8fd], puff: 0xf6f9fd, up: 3, out: 2.4, size: 0.06, a: 0.7 },
      sand: { bit: [0xd99a62, 0xc07e48, 0xe8b884], puff: 0xe0ac7a, up: 2.6, out: 2.2, size: 0.045, a: 0.6 },
      ash: { bit: [0x3a3030, 0x584a48, 0xc8521c], puff: 0x6a5c5a, up: 2.6, out: 2.2, size: 0.05, a: 0.6 },
      leaves: { bit: [0x4f7a26, 0x7c9a30, 0x35561c], puff: 0x9ab070, up: 3.4, out: 2.6, size: 0.1, a: 0.25 },
    }[kind];
    if (!S) return this.cloud(x, y, z);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28,
        o = Math.random();
      // a crown first, then the drop that jumps up in the middle
      const ring = i % 3;
      const v = (ring ? S.out * (0.7 + 0.6 * o) : 0.4 * o) * k;
      this.bits.add(
        x + Math.sin(a) * 0.4 * k,
        y + 0.05,
        z + Math.cos(a) * 0.4 * k,
        Math.sin(a) * v,
        S.up * (ring ? 0.45 + 0.4 * o : 0.7 + 0.5 * o) * Math.sqrt(k),
        Math.cos(a) * v,
        S.size * (0.6 + Math.random() * 1.1) * (0.6 + 0.4 * k),
        0.7 + Math.random() * 0.7,
        S.bit[i % 3],
        y - 60,
        {
          g: kind === 'leaves' ? 5 : 13,
          drag: kind === 'leaves' ? 1.8 : 0.3,
          flat: kind === 'leaves' ? 0.12 : 0,
        },
      );
    }
    for (let i = 0; i < (this.hi ? 16 : 8); i++) {
      const a = Math.random() * 6.28,
        v = (1 + Math.random() * 2.2) * k;
      this.puffs.add(
        x + Math.sin(a) * 0.4 * k,
        y + 0.2,
        z + Math.cos(a) * 0.4 * k,
        Math.sin(a) * v,
        (wet ? 1.6 : 1) + Math.random() * 2 * k,
        Math.cos(a) * v,
        0.5 * k,
        (hot ? 2.2 : 1.6) * k,
        0.6 + Math.random() * 0.7,
        S.puff,
        S.a,
      );
    }
    if (hot)
      for (let i = 0; i < 8; i++)
        this.puffs.add(
          x + this.r(0.5),
          y + 0.3,
          z + this.r(0.5),
          this.r(0.8),
          1.5 + Math.random() * 2,
          this.r(0.8),
          0.5,
          0.4,
          0.35 + Math.random() * 0.25,
          0xff6a14,
          0.8,
        );
  }
  spark(x, y, z) {
    for (let i = 0; i < (this.hi ? 9 : 5); i++)
      this.bits.add(
        x + this.r(0.15),
        y + this.r(0.15),
        z + this.r(0.15),
        this.r(2.6),
        1 + Math.random() * 2.6,
        this.r(2.6),
        0.035 + Math.random() * 0.05,
        0.4 + Math.random() * 0.35,
        0xffc83a,
        y - 60,
        { g: 9 },
      );
  }
  confetti(x, y, z, n = 90, spread = 3) {
    if (!this.hi) n = Math.ceil(n / 2);
    const C = [0xc4212b, 0xf3e8d2, 0xe9a823, 0x2f7d6b, 0x2d6aa8, 0xe58a8a];
    for (let i = 0; i < n; i++)
      this.paper.add(
        x + this.r(spread),
        y + Math.random() * 1.2,
        z + this.r(spread),
        this.r(3.4),
        3 + Math.random() * 6,
        this.r(3.4),
        0.07 + Math.random() * 0.06,
        2.4 + Math.random() * 1.8,
        C[i % C.length],
        y - 60,
        { drag: 1.9, g: 4.2 },
      );
  }
  /** Tiny drops from a tongue that goes "brrr". */
  spit(x, y, z, vx, vy, vz) {
    for (let i = 0; i < 2; i++)
      this.bits.add(
        x,
        y,
        z,
        vx + this.r(0.5),
        vy + 0.5 + this.r(0.5),
        vz + this.r(0.5),
        0.007 + Math.random() * 0.009,
        0.45,
        0xe9f3f8,
        y - 60,
        { g: 9 },
      );
  }
  /** Steam out of the ears. */
  steam(x, y, z, vx, vz) {
    this.puffs.add(
      x,
      y,
      z,
      vx + this.r(0.15),
      0.8 + Math.random() * 0.5,
      vz + this.r(0.15),
      0.1,
      0.4,
      0.5 + Math.random() * 0.3,
      0xffffff,
      0.85,
    );
  }
  hit(x, y, z) {
    for (let i = 0; i < (this.hi ? 12 : 6); i++) {
      const a = (i / 12) * 6.28;
      this.bits.add(
        x,
        y,
        z,
        Math.sin(a) * 4,
        2 + Math.random() * 3,
        Math.cos(a) * 4,
        0.05 + Math.random() * 0.05,
        0.5,
        i % 2 ? 0xfff3d6 : 0xe2b04a,
        y - 60,
        { g: 12 },
      );
    }
  }
  update(dt) {
    this.bits.update(dt);
    this.paper.update(dt);
    this.puffs.update(dt);
  }
}
