// What hangs loose on a rat: ears that flop and flutter, a tail with weight in it. Every joint is a small mass on a
// spring. It stays behind when the rat sets off, swings on when it stops, bounces with every step, and the wind of the
// ride bends it. Nothing here is a fixed movement: it all comes from how the body really moves.
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const a = V(),
  want = V(),
  dir = V(),
  side = V(),
  old = V(),
  base = V(),
  vb = V(),
  ax = V(),
  now = V(),
  from = V(),
  q0 = Q(),
  qp = Q(),
  qt = Q(),
  turn = Q();
const STEP = 1 / 120;

/** Which way a joint is turned in the world (sizes left out). */
export function facing(o, out) {
  out.copy(o.quaternion);
  for (let p = o.parent; p; p = p.parent) out.premultiply(p.quaternion);
  return out;
}

export class Loose {
  /**
   * bones: a chain of joints, the first one on the body. ends: from each joint to the next (the last: to its tip).
   * how: for each joint { hz: how fast it swings, damp: 0 swings for ever .. 1 not at all, air: how much the wind takes
   * it, max: how far it bends }. weight: how much it hangs down.
   */
  constructor(bones, ends, how, weight = 0) {
    this.weight = weight;
    this.n = bones.map((b, i) => {
      const w = how[i].hz * Math.PI * 2;
      return {
        b,
        len: ends[i].length(),
        axis: ends[i].clone().normalize(),
        k: w * w,
        c: 2 * how[i].damp * w,
        air: how[i].air,
        max: how[i].max,
        cos: Math.cos(how[i].max),
        sin: Math.sin(how[i].max),
        p: V(),
        v: V(),
        q: Q(),
      };
    });
    this.at = V();
    this.turned = Q();
    this.on = false;
  }
  /**
   * After the body has its pose (each joint's own rotation is where its muscles hold it). o: { wind: Vector3,
   * wheel: { c, x, r, w } to lie on, body: balls { c, r } to go round, floor: lowest y }
   */
  update(dt, o) {
    const parent = this.n[0].b.parent;
    facing(parent, q0);
    now.copy(this.n[0].b.position).applyMatrix4(parent.matrixWorld);
    const far = now.distanceToSquared(this.at);
    if (!this.on || far > 2.2 || dt > 0.13) this.rest(now, q0);
    else if (dt > 0) {
      const steps = Math.max(1, Math.min(16, Math.ceil(dt / STEP - 0.01))),
        h = dt / steps;
      from.copy(this.at);
      for (let s = 1; s <= steps; s++) {
        base.lerpVectors(from, now, s / steps);
        qp.copy(this.turned).slerp(q0, s / steps);
        vb.subVectors(now, from).divideScalar(dt);
        for (const n of this.n) this.step(n, h, o);
      }
    }
    this.at.copy(now);
    this.turned.copy(q0);
    // back into turns of the joints
    qp.copy(q0);
    for (const n of this.n) {
      n.b.quaternion.copy(qp.invert()).multiply(n.q);
      qp.copy(n.q);
    }
  }
  step(n, h, o) {
    qt.multiplyQuaternions(qp, n.b.quaternion);
    want.copy(n.axis).applyQuaternion(qt);
    const { p, v } = n;
    old.copy(p);
    // the spring, its own friction, the wind, its weight
    a.copy(want).multiplyScalar(n.len).add(base).sub(p).multiplyScalar(n.k);
    a.addScaledVector(v, -n.c - n.air)
      .addScaledVector(vb, n.c)
      .addScaledVector(o.wind, n.air);
    a.y -= this.weight;
    v.addScaledVector(a, h);
    p.addScaledVector(v, h);
    if (o.wheel) {
      // over the rim, never through it
      const w = o.wheel;
      ax.subVectors(p, w.c);
      const l = ax.dot(w.x);
      if (Math.abs(l) < w.w) {
        ax.addScaledVector(w.x, -l);
        const r = ax.length();
        if (r < w.r && r > 1e-4) p.addScaledVector(ax, w.r / r - 1);
      }
    }
    if (o.body)
      for (const g of o.body) {
        // round its own back and head, not through them
        ax.subVectors(p, g.c);
        const r = ax.length();
        if (r < g.r && r > 1e-4) p.addScaledVector(ax, g.r / r - 1);
      }
    if (o.floor !== undefined && p.y < o.floor) p.y = o.floor;
    // it bends only so far, and doesn't get longer
    dir.subVectors(p, base);
    const d = dir.length();
    if (d < 1e-5) dir.copy(want);
    else dir.divideScalar(d);
    const c = dir.dot(want);
    if (c < n.cos) {
      side.copy(dir).addScaledVector(want, -c);
      if (side.lengthSq() < 1e-8) side.set(want.y, want.z, want.x).cross(want);
      dir.copy(want).multiplyScalar(n.cos).addScaledVector(side.normalize(), n.sin);
    }
    p.copy(dir).multiplyScalar(n.len).add(base);
    v.subVectors(p, old).divideScalar(h);
    n.q.multiplyQuaternions(turn.setFromUnitVectors(want, dir), qt);
    base.copy(p);
    vb.copy(v);
    qp.copy(n.q);
  }
  /** As it hangs when nothing moves (at the start, and after a jump to somewhere else). */
  rest(at, q) {
    base.copy(at);
    qp.copy(q);
    for (const n of this.n) {
      n.q.multiplyQuaternions(qp, n.b.quaternion);
      n.p.copy(n.axis).applyQuaternion(n.q).multiplyScalar(n.len).add(base);
      n.v.set(0, 0, 0);
      base.copy(n.p);
      qp.copy(n.q);
    }
    this.on = true;
  }
}
