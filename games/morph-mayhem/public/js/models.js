/* The cast: Kiro with the Morphband on his arm, and the three creatures it turns him into, each with whatever
   works out how it moves. (Shapes: human.js, beasts.js, mech.js. Movement: motion.js. Who does what when: anim.js.) */

/** A person posed by the same numbers as the creatures (see motion.js). HUMAN calls the side at +x left; poses call
    it R. Between actions HUMAN's own walk, run and stand take over. */
class PersonWalker {
  constructor(person) {
    const { RIG } = HUMAN;
    this.p = person;
    this.H = RIG.hipY;
    this.base = { ...MOTION.none(), ...MOTION.ACT.kiro.base };
    this.to = { ...this.base };
    this.now = { ...this.base };
    const leg = (s) => ({
      A: new V3(s * 0.08, RIG.hipY - RIG.thigh - RIG.shin, 0),
      H: new V3(s * 0.08, 0, 0),
      L1: RIG.thigh,
      L2: RIG.shin,
      d: new V3(0, -1, 0),
      axis: new V3(-1, 0, 0),
      a0: 0,
      b0: 0,
      toe: 0.11,
      heel: 0.06,
    });
    this.R = leg(1);
    this.L = leg(-1);
    const bone = () => ({ position: new V3(), quaternion: new THREE.Quaternion() });
    this.tmp = { ...bone(), knee: bone(), end: bone() };
    this.q = [0, 1, 2, 3].map(() => new THREE.Quaternion());
    this.v = [new V3(), new V3()];
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.look = this.lookUp = this.turn = this.dip = this.dipV = 0;
    this.onStep = null;
    this.side = 1;
    this.w = 0; // how far into an action
  }
  reset() {
    Object.assign(this.now, this.base);
    this.w = this.dip = this.dipV = 0;
  }
  bump(k) {
    this.dipV -= k;
  }
  /** o: as for MOTION.Walker, and mode: one of HUMAN's own ways to move, or none for the pose in this.to. */
  update(dt, pos, o) {
    const { p, now, to, H } = this;
    this.turn += (clamp(o.turn || 0, -8, 8) - this.turn) * (1 - Math.exp(-10 * dt));
    this.look += ((o.look || 0) - this.look) * (1 - Math.exp(-6 * dt));
    this.lookUp += ((o.lookUp || 0) - this.lookUp) * (1 - Math.exp(-6 * dt));
    this.dipV += (-this.dip * 240 - this.dipV * 22) * dt;
    this.dip = clamp(this.dip + this.dipV * dt, -0.25, 0.08);
    const k = 1 - Math.exp(-(o.rate || 16) * dt);
    if (o.mode) {
      const v = Math.hypot(o.vx || 0, o.vz || 0);
      const speed = v / (p.root.scale.y / 0.93);
      HUMAN.anim(p, dt, o.mode, speed);
      if (p.stepHit && this.onStep && v > 0.5) this.onStep((this.side = -this.side), v);
      // what the walk leaves alone goes back to rest
      const s = 1 - Math.exp(-13 * dt);
      const ease = (r, axes) => {
        for (const a of axes) r[a] -= r[a] * s;
      };
      ease(p.hips.rotation, ['x']);
      for (const l of [p.legL, p.legR]) {
        ease(l.g.rotation, ['y']);
        ease(l.knee.rotation, ['y', 'z']);
      }
      for (const a of [p.armL, p.armR]) {
        ease(a.g.rotation, ['y']);
        ease(a.elbow.rotation, ['y', 'z']);
      }
      p.hips.position.lerp(this.v[0].set(0, H + this.dip * H, 0), s);
      const run = clamp(v / 7.5, 0, 1);
      p.head.rotation.set(
        lerp(p.head.rotation.x, -p.spine.rotation.x * 0.7 - this.lookUp, s),
        lerp(p.head.rotation.y, this.look * 0.75 - p.spine.rotation.y * 0.8, s),
        0,
      );
      p.root.rotation.set(0, o.yaw, clamp(this.turn * 0.045, -0.24, 0.24) * run, 'YXZ');
      p.root.position.copy(pos);
      for (const c of MOTION.CH) now[c] += (this.base[c] - now[c]) * s;
      now.flip = now.rise = now.spin = 0;
      return;
    }
    if (Math.abs(now.flip - to.flip) > Math.PI) now.flip -= Math.sign(now.flip - to.flip) * Math.PI * 2;
    for (const c of MOTION.CH) now[c] += (to[c] - now[c]) * k;
    now.spin = to.spin;
    this.set(now, pos, o.yaw, k);
  }
  set(T, pos, yaw, k) {
    const { p, H, q, v, e, tmp } = this;
    const root = p.root;
    root.rotation.set(T.flip, yaw + T.spin, 0, 'YXZ');
    root.position.copy(pos);
    if (T.flip || T.rise) {
      const s = root.scale.y * H;
      root.position.y += s * (1 + T.rise) - s * Math.cos(T.flip);
      const b = s * Math.sin(T.flip);
      root.position.x -= Math.sin(yaw) * b;
      root.position.z -= Math.cos(yaw) * b;
    }
    // what the walk had added to the whole body goes
    p.body.position.multiplyScalar(1 - k);
    p.body.rotation.x *= 1 - k;
    const turn = (o, x, y, z, s = 1) => o.quaternion.slerp(q[0].setFromEuler(e.set(x, y, z, 'YXZ')), s);
    p.hips.position.lerp(v[0].set(T.x * H, H * (1 + T.y + this.dip), T.z * H), k);
    turn(p.hips, T.lean * 0.4, T.twist * 0.6, T.tip * 0.6, k);
    turn(p.spine, T.lean * 0.6 + T.cl, T.twist * 0.4 + T.ct, T.tip * 0.4 + T.cz, k);
    turn(p.head, T.hx - this.lookUp, T.hy + this.look * 0.4, T.hz, k);
    for (const [A, S, s] of [
      [p.armL, 'R', 1],
      [p.armR, 'L', -1],
    ]) {
      const g = 'a' + S;
      A.g.quaternion.slerp(q[0].setFromEuler(e.set(-T[g + 'u'], -s * T[g + 't'], s * T[g + 'o'], 'XYZ')), k);
      A.elbow.quaternion.slerp(q[0].setFromEuler(e.set(-T[g + 'e'], 0, 0, 'XYZ')), k);
    }
    q[1].copy(p.hips.quaternion);
    q[2].copy(q[1]).invert();
    for (const [leg, I, S, s] of [
      [p.legL, this.R, 'R', 1],
      [p.legR, this.L, 'L', -1],
    ]) {
      const g = 'f' + S;
      const a = T[g + 'p'];
      const piv = a > 0 ? I.toe : -I.heel;
      const hip = v[0].copy(I.H).applyQuaternion(q[1]).add(p.hips.position);
      const foot = v[1].set(
        I.A.x + s * T[g + 'x'] * H,
        I.A.y * Math.cos(a) + piv * Math.sin(a) + T[g + 'y'] * H,
        piv + T[g + 'z'] * H + I.A.y * Math.sin(a) - piv * Math.cos(a),
      );
      MOTION.bend(tmp, I, hip, foot, q[3].identity());
      leg.g.quaternion.slerp(q[0].copy(q[2]).multiply(tmp.quaternion), Math.min(1, k * 1.4));
      leg.knee.quaternion.slerp(tmp.knee.quaternion, Math.min(1, k * 1.4));
    }
  }
}

/** The Morphband: a ring of dark metal in the shape of a cuff, a crystal set in it that lights up when it is charged. */
function morphband() {
  const g = new THREE.Group();
  const metal = REAL.mat('steel', { local: true, color: '#33383f', rough: 0.34, metal: 0.95 });
  const brass = REAL.mat('steel', { local: true, color: '#b98b4a', rough: 0.3, metal: 1 });
  const lathe = (pts, m, seg = 28) => {
    const o = new THREE.Mesh(
      new THREE.LatheGeometry(
        pts.map(([r, y]) => new THREE.Vector2(r, y)),
        seg,
      ),
      m,
    );
    o.scale.set(1, 1, 0.94);
    o.castShadow = true;
    g.add(o);
  };
  lathe(
    [
      [0.047, -0.04],
      [0.054, -0.042],
      [0.057, -0.036],
      [0.057, 0.036],
      [0.054, 0.042],
      [0.047, 0.04],
    ],
    metal,
  );
  for (const y of [-0.036, 0.036])
    lathe(
      [
        [0.055, y - 0.006],
        [0.0605, y - 0.004],
        [0.0605, y + 0.004],
        [0.055, y + 0.006],
      ],
      brass,
    );
  // the setting, on the outside of the arm
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.033, 0.018, 6), brass);
  seat.rotation.z = -Math.PI / 2;
  seat.position.x = 0.062;
  seat.castShadow = true;
  g.add(seat);
  const crystal = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, envMapIntensity: 1.6 });
  crystal.color.copy(REAL.C('#0b3a44'));
  crystal.emissive.copy(REAL.C('#2fdcf2'));
  const gem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.0225, 0.014, 6).toNonIndexed(),
    REAL.patch(crystal),
  );
  gem.geometry.computeVertexNormals();
  gem.rotation.z = -Math.PI / 2;
  gem.position.x = 0.077;
  g.add(gem);
  // four small lights round the cuff
  for (const a of [0.9, 1.5, -0.9, -1.5]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.034, 0.007), crystal);
    l.position.set(Math.cos(a) * 0.057, 0, Math.sin(a) * 0.054);
    l.rotation.y = -a;
    g.add(l);
  }
  return { g, crystal };
}

function buildKiro() {
  const person = HUMAN.make(
    {
      body: 'm',
      skin: 3,
      skinHex: 0x9c6642,
      hair: 'curly',
      hairCol: 0,
      top: 'hoodie',
      topCol: 0x8f4a30,
      bottom: 'jeans',
      botCol: 0x2a3f66,
      shoes: 'sneakers',
      shoeCol: 0xc9c4b8,
    },
    { own: true, keep: true, receive: true },
  );
  person.root.scale.setScalar(0.88);
  person.head.scale.multiplyScalar(1.05);
  const { g, crystal } = morphband();
  g.position.y = -0.165;
  person.armL.elbow.add(g);
  person.mesh.frustumCulled = false;
  person.mat.emissive.copy(REAL.C('#49e6ff'));
  person.mat.emissiveIntensity = 0;
  return {
    id: 'kiro',
    root: person.root,
    scale: 0.88,
    person,
    crystal,
    walk: new PersonWalker(person),
    /** Lit from inside: k 0..1. */
    glow(k, hurt) {
      person.mat.emissive.copy(hurt ? REAL.C('#ff8a70') : REAL.C('#49e6ff'));
      person.mat.emissiveIntensity = k;
    },
  };
}
function buildBeast(id) {
  const r = BEAST.rig(id);
  r.scale = 1;
  r.walk = new MOTION.Walker(r, id);
  r.mesh.frustumCulled = false;
  r.glow = (k) => (r.mat.uniforms.flash.value = k);
  return r;
}
const MODEL = {
  kiro: buildKiro,
  magmaw: () => buildBeast('magmaw'),
  zippit: () => buildBeast('zippit'),
  boulderback: () => buildBeast('boulderback'),
};
/** A robot of this kind, out of the spare ones if there is one. */
function makeBot(type) {
  const r = MECH.get(type);
  r.walk ||= new MOTION.Walker(r, type);
  r.walk.reset();
  r.walk.onStep = null;
  return r;
}
