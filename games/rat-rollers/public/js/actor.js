// A rat on its wheel, as you see it: takes the numbers from the physics (or from the network) and poses both.
import * as THREE from 'three';
import { Rat } from './rat.js';
import { Wheel, WR, WW } from './wheel.js';
import { TUMBLE_T } from './sim.js';
import { LAYER } from './peep.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => t * t * (3 - 2 * t);

export class Actor {
  /** o: { rat, wheel, lod, shells } */
  constructor(scene, o, tex, renderer) {
    this.o = o;
    this.root = new THREE.Group(); // on the deck, turned to where it's going
    this.lean = new THREE.Group(); // tips over about the point where the wheel touches the deck
    this.wheel = new Wheel(o.wheel, o.lod === 0, tex, renderer);
    this.rat = new Rat(o.rat, o.lod, o.shells);
    this.wheel.group.position.y = WR;
    this.root.add(this.lean);
    this.lean.add(this.wheel.group, this.rat.group);
    this.root.traverse((o) => o.layers.enable(LAYER));
    scene.add(this.root);
    this.scene = scene;
    this.still = 0;
    this.down = 0;
    this.side = 1;
  }
  /** s: { x, y, z, yaw, roll, v, turn, acc, tilt, air, vy, st, tT, side, slope } */
  update(dt, s, x = {}) {
    const R = this.root;
    R.position.set(s.x, s.y, s.z);
    R.rotation.y = s.yaw;
    R.visible = s.st !== 'out' && !(s.st === 'spawn' && x.hideSpawn);
    this.still = Math.abs(s.v) < 0.35 && !s.air && s.st === 'roll' ? this.still + dt : 0;
    // over on its side after a hit, and up again at the end
    let want = 0;
    if (s.st === 'tumble') {
      const gone = TUMBLE_T - s.tT;
      want = gone < 0.3 ? ease(clamp(gone / 0.3, 0, 1)) : s.tT < 0.38 ? ease(clamp(s.tT / 0.38, 0, 1)) : 1;
      this.side = s.side || 1;
    }
    this.down += (want - this.down) * Math.min(1, dt * 22);
    const d = this.down;
    const tilt = s.tilt * (1 - d) + this.side * d * (Math.PI / 2);
    this.lean.rotation.z = -0; // (set below)
    // + tilt is to the left, which is +x here: that is a negative turn about z
    this.lean.rotation.z = -tilt;
    this.lean.rotation.x = -(s.slope || 0) * 0.5;
    this.lean.position.y = Math.abs(Math.sin(tilt)) * WW;
    this.wheel.group.rotation.x = s.roll;
    // the rat stands on top; when the wheel lies flat it hangs on beside it, still upright
    const g = this.rat.group;
    const top = WR * 2 - 0.012;
    g.position.set(0, top * (1 - d) + (WR + 0.34) * d, 0);
    g.rotation.set(0, 0, this.side * d * (Math.PI / 2 - 0.22));
    if (d > 0.001) {
      // the rat's feet end up on the deck beside the wheel
      g.position.x = -this.side * d * 0.1;
    }
    // the tail lies on the wheel
    const w =
      this.rim || (this.rim = { c: new THREE.Vector3(), x: new THREE.Vector3(), r: WR + 0.03, w: WW + 0.02 });
    this.lean.updateWorldMatrix(true, false);
    w.c.set(0, WR, 0).applyMatrix4(this.lean.matrixWorld);
    w.x.set(1, 0, 0).transformDirection(this.lean.matrixWorld);
    this.rat.update(dt, {
      wheel: w,
      floor: s.air ? undefined : s.y + 0.03 - (s.slope ? 0.4 : 0),
      v: s.v,
      turn: clamp(s.turn, -1.2, 1.2),
      acc: s.acc,
      tilt: s.tilt * (1 - d),
      air: s.air,
      vy: s.vy,
      down: d,
      still: x.noFace ? 0 : this.still,
      win: x.win,
      sad: x.sad,
      land: x.land,
      ...x.face,
    });
  }
  /** A point on the tongue or the head, in the world: (x, y, z) counts from that joint. */
  on(joint, x, y, z, o) {
    return o.set(x, y, z).applyMatrix4(this.rat.b[joint].matrixWorld);
  }
  setVisible(v) {
    this.root.visible = v;
  }
  dispose() {
    this.rat.dispose();
    this.root.removeFromParent();
  }
}
