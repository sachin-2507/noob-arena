/* global THREE */
// Somebody in the club: a body, where it is, what it is doing, and what it has in its hand.
import { Dancer, rest, mirror } from './rig.js';
import { MOVE, perform, walk, stride } from './moves.js';
import { dress } from './looks.js';
import { mats as M, turned, blobs, C } from './kit.js';
import { GLASS, clearGlass } from './club.js';
import { hash } from './logic.js';

const PI = Math.PI;
const TAU = PI * 2;
export const turnTo = (a, b, k) => {
  const d = ((((b - a) % TAU) + TAU + PI) % TAU) - PI;
  return a + d * k;
};
export const DRINKS = [
  { name: 'Masala Cola', col: '#4a1a0c', kind: 'tall' },
  { name: '808 Limeade', col: '#9fc23a', kind: 'tall' },
  { name: 'Mango Scratch', col: '#f0951c', kind: 'tall' },
  { name: 'Boom Bap Chai', col: '#a8662e', kind: 'tumbler' },
  { name: 'Low End Lemon', col: '#efd56a', kind: 'tumbler' },
  { name: 'Ice Water', col: '#cfe3e6', kind: 'tall' },
];
/** A drink: glass, what is in it, ice, a straw. */
export function drink(i) {
  const d = DRINKS[i] || DRINKS[0];
  const g = new THREE.Group();
  const tall = d.kind === 'tall';
  const glass = new THREE.Mesh(turned(GLASS[d.kind], 16), clearGlass());
  glass.renderOrder = 4;
  const h = tall ? 0.105 : 0.055;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.12, envMapIntensity: 1.2 });
  m.color.copy(C(d.col));
  m.emissive.copy(C(d.col, 0.12));
  const juice = new THREE.Mesh(
    new THREE.CylinderGeometry(tall ? 0.0315 : 0.034, tall ? 0.0275 : 0.0315, h, 16).translate(
      0,
      0.009 + h / 2,
      0,
    ),
    m,
  );
  g.add(glass, juice);
  const im = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    roughness: 0.1,
  });
  for (let k = 0; k < 3; k++) {
    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), im);
    ice.position.set(Math.sin(k * 2.1) * 0.012, h + 0.006 + k * 0.004, Math.cos(k * 2.1) * 0.012);
    ice.rotation.set(k, k * 2, 0.4);
    g.add(ice);
  }
  if (tall) {
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0028, 0.0028, 0.19, 7),
      new THREE.MeshStandardMaterial({ color: 0xc4241d, roughness: 0.5 }),
    );
    straw.position.set(0.012, 0.115, 0);
    straw.rotation.z = -0.14;
    g.add(straw);
    const lime = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.004, 14), M.gloss.clone());
    lime.material.vertexColors = false;
    lime.material.color.copy(C('#8fae2a'));
    lime.position.set(-0.034, 0.142, 0);
    lime.rotation.z = PI / 2;
    g.add(lime);
  }
  g.userData.mine = [m, im];
  return g;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
let made = 0;

export class Person {
  constructor(look, { seed = made * 0.37, y = 0, amp, scale } = {}) {
    made++;
    this.look = look;
    this.seed = ((seed % 1) + 1) % 1;
    this.amp = amp ?? 0.85 + 0.35 * hash(seed * 1000 + 3);
    this.d = new Dancer(dress(look), { scale: scale ?? 0.93 + 0.06 * hash(seed * 1000 + 9) });
    this.root = this.d.root;
    this.x = 0;
    this.z = 0;
    this.y = y;
    this.ry = 0;
    this.act = null; // {id, start, mirror}
    this.idle = 'nod';
    this.v = 0; // walking speed, and which way that is for the body
    this.wx = 0;
    this.wz = 1;
    this.p = this.seed;
    this.mode = '';
    this.glass = null;
  }
  relook(look) {
    const old = this.root;
    const d = new Dancer(dress(look), { scale: this.d.scale });
    this.d.dispose();
    this.look = look;
    this.d = d;
    this.root = d.root;
    if (old.parent) {
      old.parent.add(d.root);
      old.parent.remove(old);
    }
    if (this.glass) d.N.handR.add(this.glass);
    this.mode = '';
    return this;
  }
  hold(g) {
    if (this.glass) this.glass.parent?.remove(this.glass);
    this.glass = g;
    if (g) this.d.N.handR.add(g);
  }
  /** Starts something at a count (may lie a little ahead or behind). */
  start(id, start, mirrored = 0) {
    const a = this.act;
    this.prev = a && !MOVE[a.id].n ? a : null; // (goes on until the new one's first beat)
    this.act = id ? { id, start, mirror: mirrored } : null;
  }
  /** Is it in the middle of a trick that has to be finished? */
  busy(count) {
    const a = this.act;
    return !!a && MOVE[a.id].n > 0 && count >= a.start && count < a.start + MOVE[a.id].n;
  }
  get dancing() {
    return !!this.act && MOVE[this.act.id].page >= 0;
  }
  /** Shows it at a count. far: how far the camera is; sec: one count. */
  update(dt, count, sec, far = 0) {
    const { d } = this;
    let a = this.act;
    if (a && MOVE[a.id].n && count >= a.start + MOVE[a.id].n) a = this.act = this.next || null;
    if (a && count < a.start) a = this.prev;
    const run = this.v > 0.12;
    const id = a ? a.id : this.idle;
    const mode = run ? 'walk' : a ? `${a.id}${a.start}` : id;
    if (mode !== this.mode) {
      const m = a && MOVE[a.id];
      d.blend(run || this.mode === 'walk' ? 0.2 : m && m.n ? 0.16 : 0.26);
      this.mode = mode;
    }
    this.close = far < (this.close ? 4.9 : 4.4) || !!this.me;
    d.near(this.close);
    if (run) {
      this.p += (this.v * dt) / stride(this.v);
      rest(d.c);
      walk(d.c, this.p, this.v, count, this.wx, this.wz);
    } else {
      const t = a ? count - a.start : count;
      perform(MOVE[id], t, d.c, { sec, seed: this.seed, amp: this.amp });
      if (a && a.mirror) mirror(d.c);
      if (this.nod) d.c.nw += this.nod;
    }
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.ry;
    d.pose(dt);
    if (this.glass) {
      // whatever the arm does, what is in the glass stays in it; it only tips at the lips
      const h = d.N.handR;
      this.root.updateMatrixWorld(true);
      h.getWorldQuaternion(_q).invert();
      const lift = d.c.aRy > 0.2 ? Math.min(1, (d.c.aRy - 0.2) / 0.12) : 0;
      _e.set(-0.75 * lift, this.ry, 0, 'YXZ');
      this.glass.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromEuler(_e));
      this.glass.position.set(0.012, -0.075, 0.028);
      this.glass.translateY(-0.055);
    }
  }
  /** Height of the head above the floor, for a name tag. */
  top() {
    const n = this.d.N.neck;
    return n.getWorldPosition(this.tip || (this.tip = new THREE.Vector3())).y + 0.36;
  }
  dispose() {
    this.root.parent?.remove(this.root);
    for (const m of this.glass?.userData.mine || []) m.dispose();
    this.d.dispose();
  }
}

/** Soft dark spots under everybody's feet and hips. */
export class Shadows {
  constructor(max = 60) {
    this.m = blobs(max);
    this.max = max;
    this.o = new THREE.Object3D();
    this.v = new THREE.Vector3();
  }
  begin() {
    this.m.count = 0;
  }
  spot(x, y, z, r) {
    if (this.m.count >= this.max) return;
    this.o.position.set(x, y, z);
    this.o.scale.setScalar(r);
    this.o.updateMatrix();
    this.m.setMatrixAt(this.m.count++, this.o.matrix);
  }
  under(p) {
    const { N } = p.d;
    const { v } = this;
    const y = p.y + 0.009;
    for (const n of [N.footL, N.footR]) {
      v.setFromMatrixPosition(n.matrixWorld);
      const h = v.y - p.y;
      if (h < 0.5) this.spot(v.x, y, v.z, 0.36 * (1 - h) + 0.06);
    }
    v.setFromMatrixPosition(N.hips.matrixWorld);
    const h = v.y - p.y;
    this.spot(v.x, y + 0.001, v.z, 0.62 + 0.28 * Math.max(0, 1 - h));
  }
  end() {
    this.m.instanceMatrix.needsUpdate = true;
  }
}
