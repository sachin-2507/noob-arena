/* How bodies move. A pose is a handful of numbers (how far it leans, how high an arm is raised, where a foot is
   planted); a Walker adds a real stride to it (the foot that is down stays where it is on the ground), works out
   hips, knees and ankles from where the feet are, and lets the tail trail behind.

   In a pose, lengths are parts of the hip's height and angles are radians:
   y x z       the hips up, to the right, forward          lean twist tip   forward, to the right, to the left
   cl ct cz    the same for the chest                      hx hy hz         the head: down, to the right, tilt
   aRu aRo aRe an arm raised forward, held out, the elbow bent; aRt turned in, aRw the wrist
   fRx y z     a foot moved out, up, forward; fRp the heel lifted, fRa turned out
   flip rise   the whole body turned over about its hips, and lifted
   jaw         open; tail: lifted; tuck: drawn into the shell; spin: turned about, without delay */

const MOTION = (() => {
  const PI2 = Math.PI * 2;
  const CH =
    'y x z lean twist tip cl ct cz hx hy hz aRu aRo aRe aRt aRw aLu aLo aLe aLt aLw fRx fRy fRz fRp fRa fLx fLy fLz fLp fLa flip rise jaw tail tuck spin'.split(
      ' ',
    );
  const none = () => Object.fromEntries(CH.map((c) => [c, 0]));
  /** The same pose the other way round. */
  function mirror(p) {
    const o = {};
    for (const k in p) {
      const v = p[k];
      const m = /^([af])([RL])(.)$/.exec(k);
      if (m) o[m[1] + (m[2] === 'R' ? 'L' : 'R') + m[3]] = v;
      else o[k] = ['x', 'twist', 'tip', 'ct', 'cz', 'hy', 'hz', 'spin'].includes(k) ? -v : v;
    }
    return o;
  }
  const flipped = (list) => list.map(([t, p, e]) => [t, mirror(p), e]);
  /** A pose out of key poses [when, pose, how it gets there], over the pose it holds otherwise. */
  function keys(out, base, list, k) {
    for (const c of CH) out[c] = base[c];
    let i = 0;
    while (i < list.length - 1 && k >= list[i + 1][0]) i++;
    const [ta, A] = list[i];
    const next = list[i + 1];
    if (!next) {
      for (const c in A) out[c] = A[c];
      return out;
    }
    const [tb, B, how] = next;
    let s = clamp((k - ta) / (tb - ta), 0, 1);
    s = how === 'hit' ? s * s : how === 'out' ? 1 - (1 - s) * (1 - s) : s * s * (3 - 2 * s);
    for (const c in A) out[c] = lerp(A[c], base[c], s);
    for (const c in B) out[c] = lerp(A[c] ?? base[c], B[c], s);
    return out;
  }

  /* ---------------- how each of them walks ---------------- */
  // len: how far one stride takes it, slow and at full speed; down: the part of a stride a foot is down;
  // run: from which share of its speed it runs (over 1: never); the rest as in a pose
  const GAIT = {
    magmaw: {
      top: 8,
      len: [1.7, 3.5],
      down: [0.62, 0.36],
      run: [0.35, 0.8],
      lift: [0.16, 0.42],
      bob: [0.03, 0.055],
      sway: 0.05,
      crouch: [0.04, 0.13],
      lean: [0.08, 0.42],
      twist: 0.16,
      chest: 0.3,
      arm: [0.3, 0.85],
      out: 0.26,
      elbow: [0.45, 1.25],
      roll: 0.07,
      base: {
        lean: 0.08,
        y: -0.05,
        aRo: 0.14,
        aLo: 0.14,
        aRe: 0.5,
        aLe: 0.5,
        aRu: 0.1,
        aLu: 0.1,
        fRx: 0.04,
        fLx: 0.04,
        fRa: 0.18,
        fLa: 0.18,
        jaw: 0.04,
      },
    },
    zippit: {
      top: 15,
      len: [0.8, 3.1],
      down: [0.58, 0.24],
      run: [0.15, 0.5],
      lift: [0.2, 0.44],
      bob: [0.03, 0.05],
      sway: 0.03,
      crouch: [0.05, 0.2],
      lean: [0.16, 0.86],
      twist: 0.12,
      chest: 0.12,
      arm: [0.3, 0.5],
      out: 0.3,
      elbow: [0.9, 1.5],
      roll: 0.05,
      base: {
        lean: 0.14,
        y: -0.06,
        aRo: 0.12,
        aLo: 0.12,
        aRe: 1.0,
        aLe: 1.0,
        aRu: 0.35,
        aLu: 0.35,
        fRx: 0.05,
        fLx: 0.05,
        fRa: 0.25,
        fLa: 0.25,
        jaw: 0.03,
      },
    },
    boulderback: {
      top: 6.2,
      len: [1.5, 3.0],
      down: [0.64, 0.44],
      run: [0.6, 1.3],
      lift: [0.16, 0.3],
      bob: [0.03, 0.045],
      sway: 0.07,
      crouch: [0.03, 0.1],
      lean: [0.03, 0.2],
      twist: 0.13,
      chest: 0,
      arm: [0.22, 0.45],
      out: 0.12,
      elbow: [0.3, 0.7],
      roll: 0.09,
      base: {
        lean: 0.03,
        y: -0.03,
        aRo: 0.08,
        aLo: 0.08,
        aRe: 0.4,
        aLe: 0.4,
        aRu: 0.05,
        aLu: 0.05,
        fRx: 0.03,
        fLx: 0.03,
        fRa: 0.15,
        fLa: 0.15,
        jaw: 0.02,
      },
    },
    grunt: {
      top: 4.4,
      len: [1.0, 2.15],
      down: [0.62, 0.42],
      run: [0.5, 1.1],
      lift: [0.12, 0.3],
      bob: [0.025, 0.04],
      sway: 0.05,
      crouch: [0.03, 0.08],
      lean: [0.14, 0.3],
      twist: 0.15,
      chest: 0.24,
      arm: [0.3, 0.6],
      out: 0.14,
      elbow: [0.5, 1.0],
      roll: 0.06,
      base: {
        lean: 0.12,
        cl: 0.08,
        y: -0.04,
        hx: -0.14,
        aRo: 0.1,
        aLo: 0.1,
        aRe: 0.55,
        aLe: 0.55,
        aRu: 0.12,
        aLu: 0.12,
        fRx: 0.04,
        fLx: 0.04,
        fRa: 0.12,
        fLa: 0.12,
      },
    },
    zapper: {
      top: 3.6,
      len: [1.0, 1.9],
      down: [0.62, 0.48],
      run: [0.8, 1.6],
      lift: [0.13, 0.2],
      bob: [0.02, 0.03],
      sway: 0.035,
      crouch: [0.02, 0.05],
      lean: [0.04, 0.12],
      twist: 0.12,
      chest: 0.16,
      arm: [0.2, 0.4],
      out: 0.1,
      elbow: [0.4, 0.8],
      roll: 0.04,
      base: {
        lean: 0.04,
        y: -0.03,
        aRo: 0.08,
        aLo: 0.1,
        aRe: 0.35,
        aRu: 0.05,
        aLu: 0.35,
        aLe: 0.9,
        ct: -0.12,
        hy: 0.1,
        fRx: 0.03,
        fLx: 0.03,
        fRz: 0.1,
        fLz: -0.08,
        fRa: 0.1,
        fLa: 0.2,
      },
      hold: 'L', // its gun arm stays up while it walks
    },
    shield: {
      top: 3.2,
      len: [1.0, 1.75],
      down: [0.64, 0.52],
      run: [1.1, 2],
      lift: [0.11, 0.17],
      bob: [0.025, 0.035],
      sway: 0.06,
      crouch: [0.03, 0.05],
      lean: [0.08, 0.14],
      twist: 0.1,
      chest: 0.12,
      arm: [0.15, 0.3],
      out: 0.1,
      elbow: [0.35, 0.6],
      roll: 0.06,
      base: {
        lean: 0.1,
        y: -0.06,
        hx: -0.06,
        aRo: 0.1,
        aRe: 0.6,
        aRu: 0.05,
        aLu: 0.32,
        aLe: 0.75,
        aLo: 0.02,
        ct: 0.1,
        fRx: 0.04,
        fLx: 0.04,
        fRa: 0.15,
        fLa: 0.15,
      },
      hold: 'L',
    },
    titan: {
      top: 4.4,
      len: [3.6, 5.2],
      down: [0.66, 0.6],
      run: [2, 3],
      lift: [0.13, 0.18],
      bob: [0.022, 0.03],
      sway: 0.06,
      crouch: [0.03, 0.05],
      lean: [0.05, 0.1],
      twist: 0.1,
      chest: 0.12,
      arm: [0.2, 0.32],
      out: 0.08,
      elbow: [0.35, 0.5],
      roll: 0.055,
      base: {
        lean: 0.05,
        y: -0.03,
        aRo: 0.1,
        aLo: 0.1,
        aRe: 0.45,
        aLe: 0.45,
        fRx: 0.02,
        fLx: 0.02,
        fRa: 0.1,
        fLa: 0.1,
      },
    },
  };

  /* ---------------- legs: from where the foot is to how hip, knee and ankle bend ---------------- */
  const v3 = (p) => new V3(p[0], p[1], p[2]);
  function legInfo(spec, s) {
    const [H, K, A] = ['leg', 'knee', 'foot'].map((n) => v3(spec[n + s].p));
    const [t, sh] = [K.clone().sub(H), A.clone().sub(K)];
    const line = A.clone().sub(H);
    const [L1, L2, D] = [t.length(), sh.length(), line.length()];
    const d = line.clone().normalize();
    const pole = t.clone().addScaledVector(d, -t.dot(d)).normalize();
    return {
      H,
      A,
      L1,
      L2,
      d,
      axis: new V3().crossVectors(d, pole).normalize(),
      a0: Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)),
      b0: Math.acos(clamp((L2 * L2 + D * D - L1 * L1) / (2 * L2 * D), -1, 1)),
      toe: A.y * 1.3, // how far ahead of the ankle the ball of the foot is
      heel: A.y * 0.75,
    };
  }
  const _d = new V3(),
    _h = new V3(),
    _t = new V3(),
    _q1 = new THREE.Quaternion(),
    _q2 = new THREE.Quaternion(),
    _q3 = new THREE.Quaternion(),
    _e = new THREE.Euler(),
    _v = new V3();
  /** hip: where the hip is, foot: where the ankle should be, turn: how the foot stands (all in the root's space). */
  function bend(leg, I, hip, foot, turn) {
    _d.copy(foot).sub(hip);
    const D = clamp(_d.length(), Math.abs(I.L1 - I.L2) * 1.05 + 1e-3, (I.L1 + I.L2) * 0.998);
    _d.normalize();
    const a = Math.acos(clamp((I.L1 * I.L1 + D * D - I.L2 * I.L2) / (2 * I.L1 * D), -1, 1));
    const b = Math.acos(clamp((I.L2 * I.L2 + D * D - I.L1 * I.L1) / (2 * I.L2 * D), -1, 1));
    _q1.setFromUnitVectors(I.d, _d);
    leg.position.copy(hip);
    leg.quaternion.copy(_q1).multiply(_q2.setFromAxisAngle(I.axis, a - I.a0));
    leg.knee.quaternion.setFromAxisAngle(I.axis, -(a - I.a0 + b - I.b0));
    _q3.copy(leg.quaternion).multiply(leg.knee.quaternion).invert();
    leg.end.quaternion.copy(_q3.multiply(turn));
  }

  class Walker {
    constructor(rig, kind) {
      this.rig = rig;
      this.G = GAIT[kind];
      this.H = rig.hip;
      this.R = legInfo(rig.spec, 'R');
      this.L = legInfo(rig.spec, 'L');
      this.base = { ...none(), ...this.G.base };
      this.to = none(); // the pose asked for this frame
      this.now = { ...this.base };
      this.walk = none();
      this.onStep = null;
      this.reset();
      const rest = (b) => b && b.position.clone();
      this.p0 = { body: rest(rig.body), head: rest(rig.head), neck: rest(rig.neck) };
      this.mid = rig.spec.shell ? v3(rig.spec.shell.p).setZ(-0.05) : v3(rig.spec.body.p);
      this.tail = (rig.tailSegs || []).map(() => [0, 0]);
    }
    reset() {
      this.ph = Math.random();
      this.w = this.dip = this.dipV = this.turn = this.look = this.lookUp = 0;
      this.seen = Math.random() * 9;
      this.blink = 1 + Math.random() * 3;
      Object.assign(this.now, this.base);
    }
    /** A knock down on the legs: landings, heavy blows. */
    bump(k) {
      this.dipV -= k;
    }
    /**
     * o: {vx, vz: speed over the ground; yaw: which way it faces; turn: how fast it turns; feet, arms: how much of
     * the stride they take part in (0..1); rate: how fast it goes over to the pose in this.to; look, lookUp}
     */
    update(dt, pos, o) {
      const { rig: r, G, H, now, to, walk: W } = this;
      const { yaw } = o;
      const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
      const [vx, vz] = [o.vx * cs - o.vz * sn, o.vx * sn + o.vz * cs]; // to the right, forward
      const v = Math.hypot(vx, vz);
      const s = Math.min(1.25, v / G.top);
      this.turn += (clamp(o.turn || 0, -8, 8) - this.turn) * (1 - Math.exp(-10 * dt));
      const about = Math.min(0.55, Math.abs(this.turn) * 0.22) * (v < 1 ? 1 : 0);
      const want = Math.max(clamp(v / (G.top * 0.14), 0, 1), about) * (o.feet ?? 1);
      this.w += (want - this.w) * (1 - Math.exp(-(want > this.w ? 14 : 9) * dt));
      const w = this.w;

      /* the stride */
      const run = clamp((s - G.run[0]) / (G.run[1] - G.run[0]), 0, 1);
      const len = lerp(G.len[0], G.len[1], Math.min(1, s));
      const f = Math.max(v / len, about * 1.5);
      const down = lerp(G.down[0], G.down[1], Math.min(1, s));
      const p0 = this.ph;
      this.ph = (this.ph + f * dt) % 1;
      const ph = this.ph;
      if (w > 0.35 && this.onStep) {
        if (ph < p0) this.onStep(1, v);
        else if (p0 < 0.5 && ph >= 0.5) this.onStep(-1, v);
      }
      const half = f > 0.01 ? Math.min((v * down) / f / 2, H * 0.95) : 0;
      const [dx, dz] = v > 0.05 ? [vx / v, vz / v] : [0, 1];
      const lift = lerp(G.lift[0], G.lift[1], Math.min(1, s)) * H;
      const foot = (p, S) => {
        const wise = S === 'R' ? 1 : -1;
        let along,
          up = 0,
          pitch;
        if (p < down) {
          const q = p / down;
          along = half * (1 - 2 * q);
          pitch = q > 0.6 ? 0.75 * ((q - 0.6) / 0.4) ** 2 : q < 0.16 ? -0.24 * (1 - q / 0.16) * (1 - run) : 0;
        } else {
          const q = (p - down) / (1 - down);
          const e = q * q * (3 - 2 * q);
          along = half * (2 * e - 1);
          up = lift * Math.sin(Math.PI * q ** 0.8);
          pitch =
            q < 0.55
              ? 0.75 + Math.sin(q * 3) * 0.25 * run - q * 1.1
              : 0.145 * (1 - (q - 0.55) / 0.45) - 0.24 * ((q - 0.55) / 0.45) * (1 - run);
        }
        W['f' + S + 'x'] = (along * dx * wise) / H + G.base['f' + S + 'x'] * (1 - run * 0.8) - run * 0.05;
        W['f' + S + 'z'] = (along * dz) / H;
        W['f' + S + 'y'] = up / H;
        W['f' + S + 'p'] = pitch * (dz > 0 ? 0.35 + 0.65 * dz : 0.35) * Math.min(1, half / (H * 0.3));
        W['f' + S + 'a'] = G.base['f' + S + 'a'] * (1 - run);
      };
      foot(ph, 'R');
      foot((ph + 0.5) % 1, 'L');
      const c1 = Math.cos(PI2 * ph); // 1 when the right foot is far forward
      const st = Math.cos(PI2 * (ph - down / 2)); // 1 when the weight is on the right foot
      const c2 = Math.cos(2 * PI2 * (ph - down / 2));
      W.y = -lerp(G.crouch[0], G.crouch[1], Math.min(1, s)) + lerp(G.bob[0] * c2, -G.bob[1] * c2, run);
      W.x = G.sway * st * (1 - run * 0.5);
      W.z = 0;
      const lean = lerp(G.lean[0], G.lean[1], Math.min(1, s)) * (dz > -0.2 ? 1 : 0.2);
      W.lean = lean + c2 * 0.02;
      W.twist = -G.twist * c1 * lerp(0.6, 1, run);
      W.tip = G.roll * st + clamp(-this.turn * 0.05, -0.3, 0.3) * Math.min(1, s) * -1;
      W.cl = 0.03 * c2;
      W.ct = G.chest * c1 + G.twist * c1 * 0.6;
      W.cz = -G.roll * st * 0.7;
      W.hx = -lean * 0.85 - c2 * 0.03;
      W.hy = -(G.chest * 0.8) * c1;
      W.hz = -W.tip * 0.6;
      const amp = lerp(G.arm[0], G.arm[1], Math.min(1, s));
      const el = lerp(G.elbow[0], G.elbow[1], Math.min(1, s));
      W.aRu = -amp * c1 + lean * 0.55 + 0.06;
      W.aLu = amp * c1 + lean * 0.55 + 0.06;
      W.aRe = el + Math.max(0, -c1) * 0.35 * amp - Math.max(0, c1) * 0.2;
      W.aLe = el + Math.max(0, c1) * 0.35 * amp - Math.max(0, -c1) * 0.2;
      W.aRo = W.aLo = G.out * (0.6 + 0.4 * run);
      W.aRt = W.aLt = W.aRw = W.aLw = 0;
      W.jaw = G.base.jaw ? lerp(0.05, 0.16, run) + 0.03 * c2 : 0;
      W.tail = 0;

      /* on to the pose, with the stride laid over it */
      const k = 1 - Math.exp(-(o.rate || 14) * dt);
      const wa = w * (o.arms ?? 1);
      const wl = wa * lerp(0.55, 1, clamp(s * 2, 0, 1)); // (hardly leans when it only steps about)
      const T = this.T || (this.T = none());
      if (Math.abs(now.flip - to.flip) > Math.PI) now.flip -= Math.sign(now.flip - to.flip) * PI2; // (the short way)
      for (const c of CH) {
        now[c] += (to[c] - now[c]) * k;
        T[c] = now[c];
      }
      for (const c of CH) {
        const a = c[0] === 'f' && c.length === 3;
        if (a) T[c] = lerp(now[c], W[c], w);
        else if (c === 'flip' || c === 'rise' || c === 'tuck' || c === 'spin') continue;
        else if (c === 'y' || c === 'x') T[c] = now[c] * (1 - wa) + W[c] * w;
        else if (G.hold && c[0] === 'a' && c[1] === G.hold && c.length === 3)
          T[c] = now[c] + (c[2] === 'u' ? amp * 0.12 * c2 * w : 0);
        else T[c] = lerp(now[c], W[c], c[0] === 'a' ? wa : wl);
      }
      T.spin = now.spin = to.spin;

      /* breathing, glancing about, and the give in the legs */
      this.seen += dt;
      const t = this.seen;
      const calm = 1 - Math.min(1, s * 1.5);
      T.y += Math.sin(t * 2.1) * 0.006 * calm;
      T.cl += Math.sin(t * 2.1 + 0.6) * 0.018 * calm;
      T.aRo += Math.sin(t * 2.1) * 0.012 * calm;
      T.aLo += Math.sin(t * 2.1) * 0.012 * calm;
      this.look += ((o.look || 0) - this.look) * (1 - Math.exp(-6 * dt));
      this.lookUp += ((o.lookUp || 0) - this.lookUp) * (1 - Math.exp(-6 * dt));
      T.hy +=
        this.look * 0.65 - T.ct * 0.4 - T.twist * 0.3 + Math.sin(t * 0.7) * Math.sin(t * 0.31) * 0.12 * calm;
      T.ct += this.look * 0.18;
      T.hx -= this.lookUp;
      this.dipV += (-this.dip * 260 - this.dipV * 22) * dt;
      this.dip = clamp(this.dip + this.dipV * dt, -0.32, 0.1);
      T.y += this.dip;
      this.set(T, pos, yaw);
      this.drag(dt, T, s, yaw);
      if (r.lids) this.wink(dt);
      if (r.rams) MECH.rams(r);
    }
    /** Puts the bones where the numbers say. */
    set(T, pos, yaw) {
      const { rig: r, H } = this;
      const body = r.body;
      const u = T.tuck;
      // the whole of it turned over about the hips
      const root = r.root;
      root.rotation.set(T.flip, yaw + T.spin, 0, 'YXZ');
      root.position.copy(pos);
      if (T.flip || T.rise) {
        const k = root.scale.y * H;
        root.position.y += k * (1 + T.rise) - k * Math.cos(T.flip);
        const b = k * Math.sin(T.flip);
        root.position.x -= Math.sin(yaw) * b;
        root.position.z -= Math.cos(yaw) * b;
      }
      body.position.set(T.x * H, H + T.y * H, this.p0.body.z + T.z * H);
      body.rotation.set(T.lean, T.twist, T.tip, 'YXZ');
      if (r.chest) r.chest.rotation.set(T.cl, T.ct, T.cz, 'YXZ');
      else {
        body.rotation.x += T.cl;
        body.rotation.y += T.ct * 0.7;
        body.rotation.z += T.cz;
      }
      if (r.neck) {
        r.neck.rotation.set(T.hx * 0.45, T.hy * 0.4, 0, 'YXZ');
        r.head.rotation.set(T.hx * 0.55, T.hy * 0.6, T.hz, 'YXZ');
      } else r.head.rotation.set(T.hx, T.hy, T.hz, 'YXZ');
      if (r.jaw) r.jaw.rotation.x = T.jaw;
      for (const [A, S, s] of [
        [r.armR, 'R', 1],
        [r.armL, 'L', -1],
      ]) {
        const g = 'a' + S;
        A.rotation.set(-T[g + 'u'], -s * T[g + 't'], s * T[g + 'o'], 'XYZ');
        A.elbow.rotation.set(-T[g + 'e'], 0, 0);
        A.end.rotation.set(-T[g + 'w'], 0, 0);
      }
      for (const [leg, I, S, s] of [
        [r.legR, this.R, 'R', 1],
        [r.legL, this.L, 'L', -1],
      ]) {
        _h.copy(I.H).sub(this.p0.body).applyQuaternion(body.quaternion).add(body.position);
        const g = 'f' + S;
        const p = T[g + 'p'];
        // the heel comes up over the ball of the foot, the toes over the heel
        const [cp, sp] = [Math.cos(p), Math.sin(p)];
        const piv = p > 0 ? I.toe : -I.heel;
        _t.set(
          I.A.x + s * T[g + 'x'] * H,
          I.A.y * cp + piv * sp + T[g + 'y'] * H,
          I.A.z + piv + T[g + 'z'] * H + I.A.y * sp - piv * cp,
        );
        bend(leg, I, _h, _t, _q2.setFromEuler(_e.set(p, s * T[g + 'a'], 0, 'YXZ')).clone());
      }
      if (r.shield && r.shield.parent === r.armL.elbow) {
        // held upright, whatever the arm does
        _q1
          .copy(body.quaternion)
          .multiply(r.chest.quaternion)
          .multiply(r.armL.quaternion)
          .multiply(r.armL.elbow.quaternion)
          .invert();
        _e.set(T.lean * 0.5 + T.cl - T.aLw, T.twist + T.ct * 0.6, 0, 'YXZ');
        r.shield.quaternion.copy(_q1.multiply(_q3.setFromEuler(_e)));
      }
      if (this.p0.neck) this.withdraw(u, T);
    }
    /** Boulderback into its shell: head and limbs go in, and the shell rolls about its own middle. */
    withdraw(u, T) {
      const { rig: r, H } = this;
      const k = Math.max(0.02, 1 - u * 0.98);
      for (const b of [r.armL, r.armR, r.legL, r.legR]) b.scale.setScalar(k);
      r.neck.scale.setScalar(Math.max(0.05, 1 - u * 0.8));
      r.neck.position.copy(this.p0.neck);
      if (u > 0.01) {
        const C = this.mid;
        const R = 1.02;
        _q1.setFromEuler(_e.set((this.rolled || 0) * u, 0, 0));
        _v.set(0, H, this.p0.body.z).sub(C).applyQuaternion(_q1);
        r.body.position.lerp(_v.add(_t.set(0, R, 0)), u);
        r.body.quaternion.slerp(_q1, u);
        r.neck.position.z -= 0.45 * u;
        r.neck.position.y -= 0.35 * u;
        for (const [b, I] of [
          [r.legL, this.L],
          [r.legR, this.R],
        ]) {
          _v.copy(I.H).sub(this.p0.body).applyQuaternion(r.body.quaternion).add(r.body.position);
          b.position.lerp(_v, u);
        }
      }
    }
    /** The tail follows: each part a little later than the one before. */
    drag(dt, T, s, yaw) {
      const S = this.rig.tailSegs;
      if (!S) return;
      const t = this.seen;
      const fast = Math.min(1, s);
      S.forEach((g, i) => {
        const q = this.tail[i];
        const k = 1 - Math.exp(-dt * (15 - i * 2));
        const side =
          -this.turn * (0.05 + i * 0.012) -
          T.twist * (i ? 0.1 : 0.9) +
          Math.sin(PI2 * this.ph - i * 0.75) * (0.07 + 0.1 * fast) * (this.w > 0.1 ? 1 : 0) +
          Math.sin(t * 1.3 - i * 0.8) * 0.09 * (1 - fast);
        const up =
          (i ? 0 : -(T.lean + (this.rig.chest ? 0 : T.cl)) * 0.92) +
          T.tail * (i ? 0.25 : 0.4) +
          Math.sin(t * 1.9 - i * 0.7) * 0.03 * (1 - fast) +
          Math.cos(2 * PI2 * this.ph - i * 0.9) * 0.05 * fast -
          this.dip * 0.6;
        q[0] += (clamp(side, -0.8, 0.8) - q[0]) * k;
        q[1] += (up - q[1]) * k;
        g.rotation.set(q[1], q[0], 0, 'YXZ');
      });
    }
    wink(dt) {
      this.blink -= dt;
      const b = this.blink;
      const k = b > 0.09 ? 0 : b > -0.05 ? 1 - Math.max(0, b) / 0.09 : Math.max(0, 1 - (-0.05 - b) / 0.12);
      if (b < -0.17) this.blink = 1.5 + Math.random() * 4;
      for (const l of this.rig.lids) l.rotation.x = -0.75 + 1.15 * k + (this.squint || 0) * 0.35;
    }
  }

  /* ---------------- what they do ---------------- */
  // the hit lands at 0.4 of every attack
  const A = {};
  A.magmaw = {
    hit: [
      [
        [0, {}],
        [
          0.2,
          {
            twist: 0.45,
            ct: 0.4,
            lean: 0.04,
            y: -0.1,
            aRu: 0.4,
            aRo: 1.0,
            aRe: 1.75,
            aLu: 0.95,
            aLe: 1.5,
            aLo: 0.1,
            fRz: -0.34,
            fLz: 0.28,
            hy: -0.5,
            jaw: 0.12,
            tail: 0.1,
          },
        ],
        [
          0.4,
          {
            twist: -0.45,
            ct: -0.5,
            lean: 0.34,
            y: -0.13,
            z: 0.16,
            aRu: 1.5,
            aRo: 0.12,
            aRe: 0.22,
            aRw: 0.3,
            aLu: -0.2,
            aLo: 0.5,
            aLe: 1.4,
            fRz: -0.36,
            fRp: 0.5,
            fLz: 0.4,
            hy: 0.5,
            hx: -0.3,
            jaw: 0.5,
          },
          'hit',
        ],
        [
          0.65,
          {
            twist: -0.65,
            ct: -0.55,
            lean: 0.3,
            y: -0.12,
            z: 0.12,
            aRu: 1.05,
            aRo: -0.5,
            aRe: 0.7,
            aLu: -0.1,
            aLo: 0.5,
            aLe: 1.3,
            fRz: -0.36,
            fRp: 0.5,
            fLz: 0.4,
            hy: 0.6,
            jaw: 0.3,
          },
          'out',
        ],
        [1, {}],
      ],
    ],
    big: [
      [0, {}],
      [
        0.24,
        {
          lean: -0.24,
          cl: -0.18,
          y: 0.02,
          aRu: 2.75,
          aLu: 2.75,
          aRo: 0.25,
          aLo: 0.25,
          aRe: 0.9,
          aLe: 0.9,
          fRz: -0.25,
          fLz: 0.25,
          hx: -0.15,
          jaw: 0.55,
          tail: -0.2,
        },
      ],
      [
        0.4,
        {
          lean: 0.62,
          cl: 0.4,
          y: -0.3,
          z: 0.12,
          aRu: 1.15,
          aLu: 1.15,
          aRo: 0.08,
          aLo: 0.08,
          aRe: 0.12,
          aLe: 0.12,
          fRz: -0.35,
          fRp: 0.4,
          fLz: 0.35,
          hx: -0.7,
          jaw: 0.65,
          tail: 0.5,
        },
        'hit',
      ],
      [
        0.68,
        {
          lean: 0.62,
          cl: 0.36,
          y: -0.3,
          z: 0.12,
          aRu: 1.05,
          aLu: 1.05,
          aRo: 0.1,
          aLo: 0.1,
          aRe: 0.2,
          aLe: 0.2,
          fRz: -0.35,
          fRp: 0.4,
          fLz: 0.35,
          hx: -0.75,
          jaw: 0.3,
          tail: 0.3,
        },
      ],
      [1, {}],
    ],
    dodge: [
      [0, { lean: 0.3, y: -0.2, aRu: -0.6, aLu: -0.6 }],
      [
        0.35,
        {
          lean: 1.0,
          cl: 0.1,
          y: -0.42,
          aRu: 0.9,
          aLu: 0.9,
          aRo: 0.5,
          aLo: 0.5,
          aRe: 1.2,
          aLe: 1.2,
          fRz: -0.8,
          fRy: 0.25,
          fRp: 0.9,
          fLz: 0.35,
          hx: -0.8,
          jaw: 0.25,
        },
        'out',
      ],
      [
        0.8,
        {
          lean: 0.6,
          y: -0.36,
          aRu: 0.6,
          aLu: 0.6,
          aRo: 0.4,
          aLo: 0.4,
          aRe: 1,
          aLe: 1,
          fRz: -0.3,
          fLz: 0.45,
          hx: -0.5,
        },
      ],
      [1, {}],
    ],
    up: {
      lean: -0.1,
      aRu: 0.9,
      aLu: 0.9,
      aRo: 0.7,
      aLo: 0.7,
      aRe: 0.8,
      aLe: 0.8,
      fRy: 0.32,
      fRz: 0.2,
      fRp: 0.5,
      fLy: 0.12,
      fLz: -0.35,
      fLp: 0.9,
      hx: -0.15,
      jaw: 0.25,
      tail: -0.25,
    },
    fall: {
      lean: 0.18,
      aRu: 0.6,
      aLu: 0.6,
      aRo: 1.0,
      aLo: 1.0,
      aRe: 0.6,
      aLe: 0.6,
      fRy: 0.1,
      fRz: 0.2,
      fLy: 0.05,
      fLz: -0.18,
      fLp: 0.4,
      hx: 0.1,
      jaw: 0.15,
      tail: 0.35,
    },
    rise: {
      lean: -0.3,
      cl: -0.2,
      aRu: 2.8,
      aLu: 2.8,
      aRo: 0.35,
      aLo: 0.35,
      aRe: 0.7,
      aLe: 0.7,
      fRy: 0.45,
      fRz: 0.25,
      fRp: 0.6,
      fLy: 0.4,
      fLz: 0.05,
      fLp: 0.8,
      hx: 0.1,
      jaw: 0.6,
      tail: -0.4,
    },
    dive: {
      lean: 0.5,
      cl: 0.25,
      aRu: 2.0,
      aLu: 2.0,
      aRo: 0.15,
      aLo: 0.15,
      aRe: 0.15,
      aLe: 0.15,
      fRy: 0.3,
      fRz: 0.1,
      fLy: 0.3,
      fLz: -0.2,
      fRp: 0.4,
      fLp: 0.6,
      hx: -0.5,
      jaw: 0.7,
      tail: 0.6,
    },
    land: [
      [
        0,
        {
          lean: 0.85,
          cl: 0.3,
          y: -0.42,
          aRu: 1.35,
          aLu: 1.35,
          aRo: 0.3,
          aLo: 0.3,
          aRe: 0.1,
          aLe: 0.1,
          fRz: -0.3,
          fRp: 0.7,
          fLz: 0.35,
          fRx: 0.12,
          fLx: 0.12,
          hx: -0.9,
          jaw: 0.75,
          tail: 0.5,
        },
      ],
      [
        0.5,
        {
          lean: 0.8,
          cl: 0.25,
          y: -0.4,
          aRu: 1.3,
          aLu: 1.3,
          aRo: 0.3,
          aLo: 0.3,
          aRe: 0.15,
          aLe: 0.15,
          fRz: -0.3,
          fRp: 0.6,
          fLz: 0.35,
          fRx: 0.12,
          fLx: 0.12,
          hx: -0.9,
          jaw: 0.4,
          tail: 0.3,
        },
      ],
      [1, {}],
    ],
    hurt: [
      [
        0,
        {
          lean: -0.34,
          cl: -0.2,
          y: -0.06,
          z: -0.12,
          aRu: 0.6,
          aLu: 0.5,
          aRo: 0.9,
          aLo: 0.8,
          aRe: 0.7,
          aLe: 0.8,
          hx: -0.4,
          hz: 0.25,
          fRz: -0.4,
          fLz: 0.15,
          jaw: 0.55,
        },
      ],
      [1, {}],
    ],
    roar: [
      [0, {}],
      [
        0.3,
        {
          lean: -0.16,
          cl: -0.2,
          y: -0.06,
          aRu: 0.5,
          aLu: 0.5,
          aRo: 1.0,
          aLo: 1.0,
          aRe: 1.1,
          aLe: 1.1,
          hx: -0.5,
          jaw: 0.75,
          fRx: 0.16,
          fLx: 0.16,
          tail: -0.2,
        },
      ],
      [
        0.7,
        {
          lean: 0.12,
          cl: 0.05,
          y: -0.12,
          aRu: 0.3,
          aLu: 0.3,
          aRo: 1.0,
          aLo: 1.0,
          aRe: 1.0,
          aLe: 1.0,
          hx: -0.55,
          jaw: 0.8,
          fRx: 0.16,
          fLx: 0.16,
        },
      ],
      [1, {}],
    ],
  };
  A.zippit = {
    hit: [
      [
        [0, { aRu: 0.9, aRo: 0.8, aRe: 1.5, twist: 0.4, ct: 0.3, lean: 0.35 }],
        [
          0.2,
          {
            aRu: 1.9,
            aRo: 0.7,
            aRe: 1.1,
            aLu: 0.4,
            aLe: 1.6,
            twist: 0.5,
            ct: 0.4,
            lean: 0.4,
            y: -0.12,
            fRz: -0.4,
            fLz: 0.35,
            hx: -0.4,
            jaw: 0.3,
            tail: 0.2,
          },
        ],
        [
          0.45,
          {
            aRu: 1.0,
            aRo: -0.35,
            aRe: 0.15,
            aLu: -0.2,
            aLe: 1.5,
            twist: -0.5,
            ct: -0.4,
            lean: 0.62,
            y: -0.16,
            z: 0.3,
            fRz: -0.4,
            fRp: 0.6,
            fLz: 0.5,
            hx: -0.6,
            jaw: 0.55,
            tail: 0.3,
          },
          'hit',
        ],
        [1, { aRu: 0.5, aRo: 0, aRe: 0.8, twist: -0.3, lean: 0.45, y: -0.12, hx: -0.4, z: 0.1 }],
      ],
    ],
    dodge: [
      [0, { lean: 0.5 }],
      [
        0.3,
        {
          lean: 1.25,
          y: -0.38,
          aRu: -0.9,
          aLu: -0.9,
          aRe: 0.2,
          aLe: 0.2,
          fRz: -0.9,
          fRy: 0.35,
          fRp: 1.1,
          fLz: 0.4,
          hx: -1.1,
        },
        'out',
      ],
      [1, { lean: 0.6, y: -0.2, hx: -0.5 }],
    ],
    dash: {
      lean: 1.38,
      y: -0.15,
      aRu: -1.2,
      aLu: -1.2,
      aRe: 0.05,
      aLe: 0.05,
      aRo: 0.2,
      aLo: 0.2,
      fRz: -1.0,
      fRy: 0.55,
      fRp: 1.3,
      fLz: -0.8,
      fLy: 0.7,
      fLp: 1.3,
      hx: -1.25,
      jaw: 0.4,
    },
    up: {
      lean: 0.1,
      aRu: 1.7,
      aLu: 1.7,
      aRo: 0.5,
      aLo: 0.5,
      aRe: 0.5,
      aLe: 0.5,
      fRy: 0.4,
      fRz: 0.3,
      fRp: 0.5,
      fLy: 0.1,
      fLz: -0.5,
      fLp: 1.1,
      hx: -0.2,
      jaw: 0.2,
      tail: 0.5,
    },
    fall: {
      lean: 0.35,
      aRu: 1.0,
      aLu: 1.0,
      aRo: 1.1,
      aLo: 1.1,
      aRe: 0.4,
      aLe: 0.4,
      fRy: 0.2,
      fRz: 0.25,
      fLy: 0.15,
      fLz: -0.1,
      hx: -0.2,
      tail: 1.0,
    },
    hurt: [
      [
        0,
        {
          lean: -0.4,
          cl: -0.3,
          y: -0.1,
          z: -0.15,
          aRu: 1.0,
          aLu: 0.8,
          aRo: 1.0,
          aLo: 1.0,
          aRe: 0.5,
          aLe: 0.5,
          hx: -0.4,
          hz: 0.3,
          fRz: -0.45,
          fLz: 0.1,
          jaw: 0.6,
        },
      ],
      [1, {}],
    ],
    roar: [
      [0, {}],
      [
        0.3,
        {
          lean: 0.5,
          y: -0.3,
          aRu: 0.6,
          aLu: 0.6,
          aRo: 1.0,
          aLo: 1.0,
          aRe: 1.2,
          aLe: 1.2,
          hx: -0.7,
          jaw: 0.65,
          fRx: 0.25,
          fLx: 0.25,
          tail: 0.9,
        },
      ],
      [
        0.75,
        {
          lean: 0.45,
          y: -0.28,
          aRu: 0.6,
          aLu: 0.6,
          aRo: 1.0,
          aLo: 1.0,
          aRe: 1.2,
          aLe: 1.2,
          hx: -0.7,
          jaw: 0.7,
          fRx: 0.25,
          fLx: 0.25,
          tail: 0.9,
        },
      ],
      [1, {}],
    ],
  };
  // the last claw turns it right round, tail first
  A.zippit.big = [
    [0, { spin: 0, lean: 0.4, y: -0.16 }],
    [
      0.4,
      {
        spin: 3.6,
        lean: 0.5,
        y: -0.2,
        aRu: 0.8,
        aLu: 0.8,
        aRo: 1.2,
        aLo: 1.2,
        aRe: 0.3,
        aLe: 0.3,
        tail: 0.5,
        jaw: 0.5,
        hx: -0.5,
      },
      'hit',
    ],
    [1, { spin: 6.283, lean: 0.35, y: -0.12, tail: 0.2, hx: -0.3 }, 'out'],
  ];
  A.boulderback = {
    hit: [
      // the head and the whole weight behind it
      [
        [0, {}],
        [
          0.24,
          {
            lean: -0.2,
            y: -0.12,
            z: -0.2,
            aRu: -0.4,
            aLu: -0.4,
            aRo: 0.4,
            aLo: 0.4,
            aRe: 0.9,
            aLe: 0.9,
            fRz: -0.4,
            fLz: 0.2,
            hx: 0.3,
          },
        ],
        [
          0.4,
          {
            lean: 0.5,
            y: -0.16,
            z: 0.36,
            aRu: -0.7,
            aLu: -0.7,
            aRo: 0.5,
            aLo: 0.5,
            aRe: 0.6,
            aLe: 0.6,
            fRz: -0.5,
            fRp: 0.6,
            fLz: 0.45,
            hx: -0.55,
            jaw: 0.35,
          },
          'hit',
        ],
        [
          0.65,
          {
            lean: 0.4,
            y: -0.14,
            z: 0.26,
            aRu: -0.4,
            aLu: -0.4,
            aRo: 0.4,
            aLo: 0.4,
            fRz: -0.5,
            fRp: 0.5,
            fLz: 0.45,
            hx: -0.4,
            jaw: 0.2,
          },
        ],
        [1, {}],
      ],
    ],
    big: [
      [0, {}],
      [
        0.26,
        {
          lean: -0.2,
          y: 0.02,
          aRu: 2.7,
          aLu: 2.7,
          aRo: 0.35,
          aLo: 0.35,
          aRe: 0.6,
          aLe: 0.6,
          fRz: -0.2,
          fLz: 0.2,
          hx: -0.1,
          jaw: 0.35,
        },
      ],
      [
        0.4,
        {
          lean: 0.6,
          y: -0.26,
          z: 0.15,
          aRu: 1.0,
          aLu: 1.0,
          aRo: 0.0,
          aLo: 0.0,
          aRe: 0.1,
          aLe: 0.1,
          fRz: -0.35,
          fRp: 0.4,
          fLz: 0.35,
          hx: -0.6,
          jaw: 0.5,
        },
        'hit',
      ],
      [
        0.7,
        {
          lean: 0.58,
          y: -0.26,
          z: 0.15,
          aRu: 0.95,
          aLu: 0.95,
          aRo: 0.02,
          aLo: 0.02,
          aRe: 0.15,
          aLe: 0.15,
          fRz: -0.35,
          fRp: 0.4,
          fLz: 0.35,
          hx: -0.6,
          jaw: 0.2,
        },
      ],
      [1, {}],
    ],
    block: {
      lean: 0.26,
      y: -0.2,
      aRu: 1.35,
      aLu: 1.35,
      aRo: -0.42,
      aLo: -0.42,
      aRe: 1.35,
      aLe: 1.35,
      hx: 0.25,
      fRx: 0.1,
      fLx: 0.1,
      fRz: -0.2,
      fLz: 0.15,
    },
    up: {
      lean: 0.05,
      aRu: 0.7,
      aLu: 0.7,
      aRo: 0.7,
      aLo: 0.7,
      aRe: 0.6,
      aLe: 0.6,
      fRy: 0.2,
      fRz: 0.15,
      fRp: 0.4,
      fLy: 0.1,
      fLz: -0.2,
      fLp: 0.7,
      hx: -0.2,
    },
    fall: {
      lean: 0.1,
      aRu: 0.4,
      aLu: 0.4,
      aRo: 1.0,
      aLo: 1.0,
      aRe: 0.4,
      aLe: 0.4,
      fRy: 0.06,
      fRz: 0.12,
      fLy: 0.06,
      fLz: -0.12,
      hx: 0.1,
    },
    hurt: [
      [
        0,
        {
          lean: -0.18,
          y: -0.06,
          z: -0.1,
          aRu: 0.4,
          aLu: 0.4,
          aRo: 0.5,
          aLo: 0.5,
          hx: -0.35,
          hz: 0.2,
          fRz: -0.3,
          jaw: 0.4,
        },
      ],
      [1, {}],
    ],
    roar: [
      [0, {}],
      [
        0.3,
        {
          lean: -0.12,
          y: -0.06,
          aRu: 1.0,
          aLu: 1.0,
          aRo: 0.9,
          aLo: 0.9,
          aRe: 1.5,
          aLe: 1.5,
          hx: -0.5,
          jaw: 0.6,
          fRx: 0.12,
          fLx: 0.12,
        },
      ],
      [
        0.75,
        {
          lean: 0.16,
          y: -0.14,
          aRu: 0.6,
          aLu: 0.6,
          aRo: 0.5,
          aLo: 0.5,
          aRe: 0.8,
          aLe: 0.8,
          hx: -0.5,
          jaw: 0.6,
          fRx: 0.12,
          fLx: 0.12,
        },
      ],
      [1, {}],
    ],
  };
  // Kiro: 1, 2 with the fists, then a kick
  A.kiro = {
    base: {
      y: -0.06,
      lean: 0.1,
      twist: -0.25,
      aRu: 0.75,
      aRe: 1.95,
      aRo: 0.16,
      aLu: 0.95,
      aLe: 1.8,
      aLo: 0.12,
      fRz: -0.24,
      fLz: 0.2,
      fRx: 0.04,
      fLx: 0.04,
      hy: 0.22,
    },
    hit: [
      [
        [
          0,
          { twist: 0.1, aRu: 0.6, aRe: 2.1, aLu: 0.9, aLe: 1.9, fRz: -0.3, fLz: 0.25, y: -0.08, lean: 0.12 },
        ],
        [
          0.18,
          {
            twist: 0.5,
            aRu: 0.35,
            aRe: 2.25,
            aRo: 0.35,
            aLu: 1.0,
            aLe: 1.95,
            aLo: 0,
            fRz: -0.32,
            fLz: 0.28,
            y: -0.1,
            lean: 0.12,
            hy: -0.4,
          },
        ],
        [
          0.4,
          {
            twist: -0.6,
            aRu: 1.58,
            aRe: 0.05,
            aRo: -0.02,
            aLu: 0.75,
            aLe: 2.1,
            aLo: 0.1,
            fRz: -0.36,
            fRp: 0.5,
            fLz: 0.34,
            y: -0.11,
            z: 0.12,
            lean: 0.24,
            hy: 0.55,
          },
          'hit',
        ],
        [
          0.62,
          {
            twist: -0.6,
            aRu: 1.5,
            aRe: 0.2,
            aLu: 0.75,
            aLe: 2.1,
            fRz: -0.36,
            fRp: 0.5,
            fLz: 0.34,
            y: -0.11,
            z: 0.12,
            lean: 0.22,
            hy: 0.55,
          },
        ],
        [
          1,
          {
            twist: -0.1,
            aRu: 0.75,
            aRe: 1.95,
            aRo: 0.16,
            aLu: 0.95,
            aLe: 1.8,
            aLo: 0.12,
            fRz: -0.24,
            fLz: 0.2,
            y: -0.06,
            lean: 0.1,
          },
        ],
      ],
    ],
    big: [
      [0, { twist: 0.3, lean: 0.05, aRu: 0.8, aRe: 1.9, aLu: 0.9, aLe: 1.9, fRz: -0.25, fLz: 0.15 }],
      [
        0.2,
        {
          twist: 0.2,
          lean: -0.08,
          y: -0.03,
          fRy: 0.55,
          fRz: 0.3,
          aRu: 0.2,
          aRe: 1.6,
          aRo: 0.4,
          aLu: 0.9,
          aLe: 1.8,
          fLz: 0.02,
        },
      ],
      [
        0.4,
        {
          twist: -0.35,
          lean: -0.42,
          y: 0.0,
          z: 0.12,
          fRy: 0.92,
          fRz: 0.98,
          aRu: -0.5,
          aRe: 0.8,
          aRo: 0.7,
          aLu: 0.8,
          aLe: 1.5,
          aLo: 0.5,
          fLz: 0.0,
          hx: 0.35,
        },
        'hit',
      ],
      [
        0.6,
        {
          twist: -0.3,
          lean: -0.36,
          y: 0.0,
          z: 0.1,
          fRy: 0.85,
          fRz: 0.9,
          aRu: -0.4,
          aRe: 0.9,
          aRo: 0.7,
          aLu: 0.8,
          aLe: 1.5,
          aLo: 0.5,
          hx: 0.3,
        },
      ],
      [1, { twist: -0.1, lean: 0.12, fRz: 0.25, fLz: -0.15, aRu: 0.75, aRe: 1.9, aLu: 0.9, aLe: 1.8 }],
    ],
    // over the shoulder and up again
    dodge: [
      [0, { flip: 0, lean: 0.4, y: -0.2 }],
      [
        0.2,
        {
          flip: 0.9,
          rise: -0.3,
          lean: 0.9,
          cl: 0.2,
          hx: 0.6,
          aRu: 1.9,
          aLu: 1.9,
          aRe: 0.6,
          aLe: 0.6,
          fRy: 0.3,
          fRz: 0.1,
          fLy: 0.3,
          fLz: 0.2,
        },
      ],
      [
        0.6,
        {
          flip: 4.4,
          rise: -0.58,
          lean: 1.2,
          cl: 0.2,
          hx: 0.8,
          aRu: 1.2,
          aLu: 1.2,
          aRe: 1.7,
          aLe: 1.7,
          fRy: 0.62,
          fRz: 0.4,
          fLy: 0.62,
          fLz: 0.34,
        },
      ],
      [
        1,
        {
          flip: 6.283,
          rise: -0.1,
          y: -0.24,
          lean: 0.5,
          aRu: 0.6,
          aLu: 0.6,
          aRe: 1.2,
          aLe: 1.2,
          fRz: -0.25,
          fLz: 0.3,
        },
      ],
    ],
    up: {
      lean: 0.02,
      aRu: 1.0,
      aLu: -0.5,
      aRo: 0.4,
      aLo: 0.5,
      aRe: 0.9,
      aLe: 0.9,
      fRy: 0.12,
      fRz: -0.35,
      fRp: 0.6,
      fLy: 0.42,
      fLz: 0.32,
    },
    fall: {
      lean: 0.12,
      aRu: 0.6,
      aLu: 0.5,
      aRo: 1.0,
      aLo: 1.0,
      aRe: 0.5,
      aLe: 0.5,
      fRy: 0.05,
      fRz: -0.2,
      fLy: 0.16,
      fLz: 0.22,
    },
    hurt: [
      [
        0,
        {
          lean: -0.4,
          twist: 0.3,
          y: -0.08,
          z: -0.1,
          aRu: 0.6,
          aLu: 0.8,
          aRo: 0.9,
          aLo: 0.7,
          aRe: 0.8,
          aLe: 1.1,
          hx: -0.3,
          hz: 0.25,
          fRz: -0.4,
          fLz: 0.12,
        },
      ],
      [1, {}],
    ],
    // the Morphband held up, the other hand round the wrist
    morph: [
      [0, { aLu: 1.0, aLe: 1.9, aLo: -0.2, aRu: 1.1, aRe: 1.7, aRo: -0.25, hx: 0.35, y: -0.1 }],
      [
        0.35,
        {
          aLu: 2.9,
          aLe: 0.15,
          aLo: 0.15,
          aRu: 0.3,
          aRe: 1.6,
          aRo: 0.5,
          hx: -0.5,
          lean: -0.12,
          fRy: 0.12,
          fLy: 0.18,
          fRz: -0.15,
          fLz: 0.1,
          fRp: 0.6,
          fLp: 0.6,
        },
      ],
      [
        1,
        {
          aLu: 2.2,
          aLe: 0.1,
          aLo: 0.9,
          aRu: 2.0,
          aRe: 0.1,
          aRo: 1.0,
          hx: -0.6,
          lean: -0.3,
          cl: -0.2,
          fRy: 0.2,
          fLy: 0.24,
          fRz: -0.3,
          fLz: 0.0,
          fRp: 0.9,
          fLp: 0.9,
        },
      ],
    ],
    dead: [
      [0, { lean: -0.4, hx: -0.4, aRo: 0.9, aLo: 0.9 }],
      [
        0.35,
        {
          flip: -0.7,
          rise: -0.4,
          lean: 0.1,
          aRo: 1.2,
          aLo: 1.3,
          aRu: 0.5,
          aLu: 0.3,
          fRz: 0.3,
          fLz: 0.2,
          hx: -0.4,
        },
      ],
      [
        0.6,
        {
          flip: -1.5,
          rise: -0.87,
          lean: 0,
          aRo: 1.3,
          aLo: 1.0,
          aRu: 0.0,
          aLu: 0.2,
          aRe: 0.3,
          aLe: 0.9,
          fRz: 0.35,
          fRy: 0.02,
          fRx: 0.12,
          fLx: 0.1,
          hx: 0.0,
          hy: 0.5,
        },
        'hit',
      ],
      [
        1,
        {
          flip: -1.5,
          rise: -0.87,
          lean: 0,
          aRo: 1.35,
          aLo: 1.05,
          aRu: 0.0,
          aLu: 0.15,
          aRe: 0.3,
          aLe: 0.9,
          fRz: 0.35,
          fRy: 0.02,
          fRx: 0.14,
          fLx: 0.1,
          hx: 0.05,
          hy: 0.6,
        },
      ],
    ],
    win: [
      [0, {}],
      [0.4, { aRu: 2.9, aRe: 0.5, aRo: 0.2, aLu: 0.2, aLe: 1.6, aLo: 0.6, hx: -0.35, lean: -0.08 }],
      [1, { aRu: 2.8, aRe: 0.8, aRo: 0.2, aLu: 0.2, aLe: 1.6, aLo: 0.6, hx: -0.3, lean: -0.08 }],
    ],
  };
  // robots: wind up (time from 0 to 1), then the blow
  A.grunt = {
    wind: [
      [0, {}],
      [
        0.7,
        {
          lean: -0.12,
          cl: -0.22,
          twist: 0.35,
          ct: 0.35,
          y: -0.05,
          aRu: 2.5,
          aRo: 0.45,
          aRe: 1.5,
          aRw: 0.4,
          aLu: 1.0,
          aLe: 0.8,
          aLo: 0.2,
          fRz: -0.3,
          fLz: 0.22,
          hy: -0.35,
        },
      ],
      [
        1,
        {
          lean: -0.16,
          cl: -0.25,
          twist: 0.42,
          ct: 0.4,
          y: -0.07,
          aRu: 2.7,
          aRo: 0.45,
          aRe: 1.6,
          aRw: 0.4,
          aLu: 1.1,
          aLe: 0.8,
          aLo: 0.2,
          fRz: -0.3,
          fLz: 0.22,
          hy: -0.4,
        },
      ],
    ],
    blow: [
      [
        0,
        {
          lean: 0.5,
          cl: 0.25,
          twist: -0.4,
          ct: -0.35,
          y: -0.16,
          z: 0.15,
          aRu: 1.2,
          aRo: 0.0,
          aRe: 0.1,
          aLu: -0.3,
          aLe: 0.8,
          aLo: 0.4,
          fRz: -0.35,
          fRp: 0.6,
          fLz: 0.4,
          hx: -0.4,
          hy: 0.4,
        },
      ],
      [
        0.45,
        {
          lean: 0.55,
          cl: 0.28,
          twist: -0.5,
          ct: -0.4,
          y: -0.18,
          z: 0.15,
          aRu: 0.7,
          aRo: -0.1,
          aRe: 0.2,
          aLu: -0.3,
          aLe: 0.8,
          aLo: 0.4,
          fRz: -0.35,
          fRp: 0.6,
          fLz: 0.4,
          hx: -0.4,
          hy: 0.4,
        },
      ],
      [1, {}],
    ],
    hurt: [
      [
        0,
        {
          lean: -0.35,
          cl: -0.25,
          twist: 0.25,
          z: -0.1,
          aRu: 0.6,
          aLu: 0.4,
          aRo: 0.9,
          aLo: 0.8,
          aRe: 0.6,
          aLe: 0.6,
          hx: -0.5,
          hz: 0.35,
          fRz: -0.35,
          fLz: 0.1,
        },
      ],
      [1, {}],
    ],
  };
  A.zapper = {
    wind: [
      [0, {}],
      [
        0.35,
        {
          lean: -0.04,
          twist: 0.32,
          ct: 0.3,
          y: -0.08,
          aLu: 1.5,
          aLe: 0.08,
          aLo: 0.02,
          aRu: 0.5,
          aRe: 1.3,
          aRo: 0.4,
          fLz: 0.3,
          fRz: -0.28,
          hy: -0.55,
        },
      ],
      [
        1,
        {
          lean: 0.02,
          twist: 0.34,
          ct: 0.32,
          y: -0.1,
          aLu: 1.53,
          aLe: 0.02,
          aLo: 0.02,
          aRu: 0.5,
          aRe: 1.3,
          aRo: 0.4,
          fLz: 0.3,
          fRz: -0.28,
          hy: -0.58,
        },
      ],
    ],
    blow: [
      [
        0,
        {
          lean: -0.16,
          twist: 0.3,
          ct: 0.3,
          y: -0.08,
          z: -0.1,
          aLu: 1.85,
          aLe: 0.35,
          aRu: 0.4,
          aRe: 1.3,
          aRo: 0.5,
          fLz: 0.3,
          fRz: -0.28,
          hy: -0.5,
        },
      ],
      [
        0.5,
        {
          twist: 0.3,
          ct: 0.3,
          y: -0.08,
          aLu: 1.4,
          aLe: 0.2,
          aRu: 0.4,
          aRe: 1.2,
          aRo: 0.4,
          fLz: 0.3,
          fRz: -0.28,
          hy: -0.5,
        },
      ],
      [1, {}],
    ],
    hurt: A.grunt.hurt,
  };
  A.shield = {
    wind: [
      [0, {}],
      [
        0.8,
        {
          lean: -0.06,
          twist: 0.5,
          ct: 0.4,
          y: -0.12,
          z: -0.15,
          aRu: 0.2,
          aRo: 0.8,
          aRe: 1.9,
          aLu: 0.6,
          aLe: 1.1,
          fRz: -0.35,
          fLz: 0.2,
          hy: -0.6,
        },
      ],
      [
        1,
        {
          lean: -0.08,
          twist: 0.55,
          ct: 0.45,
          y: -0.14,
          z: -0.18,
          aRu: 0.15,
          aRo: 0.8,
          aRe: 2.0,
          aLu: 0.6,
          aLe: 1.1,
          fRz: -0.35,
          fLz: 0.2,
          hy: -0.7,
        },
      ],
    ],
    blow: [
      [
        0,
        {
          lean: 0.35,
          twist: -0.5,
          ct: -0.45,
          y: -0.14,
          z: 0.2,
          aRu: 1.45,
          aRo: 0.1,
          aRe: 0.1,
          aLu: 0.1,
          aLe: 0.9,
          aLo: 0.5,
          fRz: -0.4,
          fRp: 0.6,
          fLz: 0.4,
          hy: 0.6,
          hx: -0.2,
        },
      ],
      [
        0.5,
        {
          lean: 0.3,
          twist: -0.5,
          ct: -0.45,
          y: -0.14,
          z: 0.18,
          aRu: 1.35,
          aRo: 0.1,
          aRe: 0.2,
          aLu: 0.1,
          aLe: 0.9,
          aLo: 0.5,
          fRz: -0.4,
          fRp: 0.6,
          fLz: 0.4,
          hy: 0.6,
        },
      ],
      [1, {}],
    ],
    hurt: A.grunt.hurt,
  };
  // thrown through the air, down on its back, up again: the same for every robot
  const BOT = {
    drop: {
      y: 0.02,
      aRu: 0.5,
      aLu: 0.5,
      aRo: 1.1,
      aLo: 1.1,
      aRe: 0.5,
      aLe: 0.5,
      fRy: 0.16,
      fRz: 0.12,
      fLy: 0.1,
      fLz: -0.1,
      hx: 0.3,
      lean: 0.08,
    },
    air: {
      flip: -1.25,
      rise: -0.12,
      lean: 0.25,
      aRu: 1.7,
      aLu: 1.4,
      aRo: 0.9,
      aLo: 0.8,
      aRe: 0.5,
      aLe: 0.6,
      fRy: 0.3,
      fRz: 0.35,
      fLy: 0.12,
      fLz: 0.1,
      hx: 0.3,
    },
    up: [
      [
        0,
        {
          flip: -1.5,
          rise: -0.78,
          aRu: 0.6,
          aLu: 0.5,
          aRo: 0.9,
          aLo: 0.9,
          aRe: 0.3,
          aLe: 0.4,
          fRy: 0.1,
          fRz: 0.2,
          hx: 0.1,
        },
      ],
      [
        0.25,
        {
          flip: -1.45,
          rise: -0.78,
          aRu: 0.3,
          aLu: 0.2,
          aRo: 0.8,
          aLo: 0.9,
          aRe: 0.6,
          aLe: 0.6,
          fRy: 0.4,
          fRz: 0.35,
          hx: 0.4,
        },
      ],
      [
        0.65,
        {
          flip: -0.5,
          rise: -0.45,
          lean: 0.7,
          aRu: -0.5,
          aLu: 0.6,
          aRo: 0.5,
          aLo: 0.4,
          aRe: 0.2,
          aLe: 0.8,
          fRy: 0.35,
          fRz: 0.3,
          fLy: 0.3,
          fLz: 0.0,
          hx: 0,
        },
      ],
      [1, { lean: 0.4, y: -0.25, aRu: 0.4, aLu: 0.4, fRz: -0.1, fLz: 0.2, hx: -0.2 }],
    ],
    stun: {
      lean: 0.2,
      cl: 0.15,
      y: -0.1,
      hx: 0.45,
      hz: 0.2,
      aRu: 0.1,
      aLu: 0.1,
      aRe: 0.2,
      aLe: 0.2,
      aRo: 0.12,
      aLo: 0.12,
    },
  };
  A.titan = {
    fall: {
      y: 0,
      aRu: 0.6,
      aLu: 0.6,
      aRo: 1.0,
      aLo: 1.0,
      aRe: 0.6,
      aLe: 0.6,
      fRy: 0.1,
      fRz: 0.1,
      fLy: 0.05,
      fLz: -0.1,
      hx: 0.3,
      lean: 0.1,
    },
    land: {
      y: -0.36,
      lean: 0.55,
      cl: 0.15,
      aRu: 0.95,
      aLu: 0.5,
      aRo: 0.35,
      aLo: 0.6,
      aRe: 0.25,
      aLe: 0.6,
      fRx: 0.08,
      fLx: 0.08,
      fRz: -0.25,
      fRp: 0.4,
      fLz: 0.3,
      hx: -0.1,
    },
    roar: [
      [0, {}],
      [
        0.25,
        {
          lean: -0.22,
          cl: -0.15,
          y: -0.06,
          aRu: 0.9,
          aLu: 0.9,
          aRo: 1.0,
          aLo: 1.0,
          aRe: 1.5,
          aLe: 1.5,
          hx: -0.45,
          fRx: 0.1,
          fLx: 0.1,
        },
      ],
      [
        0.8,
        {
          lean: -0.14,
          cl: -0.1,
          y: -0.1,
          aRu: 0.7,
          aLu: 0.7,
          aRo: 1.2,
          aLo: 1.2,
          aRe: 1.2,
          aLe: 1.2,
          hx: -0.4,
          fRx: 0.1,
          fLx: 0.1,
        },
      ],
      [1, {}],
    ],
    // the foot goes up, hangs, and comes down
    stomp: [
      [0, {}],
      [
        0.45,
        {
          lean: -0.12,
          tip: 0.16,
          x: -0.14,
          y: -0.02,
          fRy: 0.42,
          fRz: 0.24,
          fRp: -0.1,
          aRu: 0.8,
          aLu: 0.4,
          aRo: 0.7,
          aLo: 0.8,
          aRe: 0.9,
          aLe: 0.8,
          hx: 0.2,
        },
      ],
      [
        0.93,
        {
          lean: -0.17,
          tip: 0.2,
          x: -0.16,
          y: 0.0,
          fRy: 0.54,
          fRz: 0.28,
          fRp: -0.15,
          aRu: 1.1,
          aLu: 0.5,
          aRo: 0.8,
          aLo: 0.9,
          aRe: 1.0,
          aLe: 0.9,
          hx: 0.3,
        },
      ],
      [
        1,
        {
          lean: 0.3,
          tip: -0.08,
          x: 0.08,
          y: -0.2,
          fRy: 0,
          fRz: 0.3,
          fLz: -0.18,
          fLp: 0.3,
          aRu: 0.2,
          aLu: 0.1,
          aRo: 0.7,
          aLo: 0.7,
          aRe: 0.4,
          aLe: 0.4,
          hx: 0.1,
        },
        'hit',
      ],
      [
        1.3,
        {
          lean: 0.4,
          y: -0.26,
          fRz: 0.3,
          fLz: -0.2,
          fLp: 0.35,
          aRo: 0.5,
          aLo: 0.5,
          aRe: 0.4,
          aLe: 0.4,
          hx: 0.25,
        },
      ],
    ],
    // down on one knee, hanging in its own frame, the core bare
    kneel: {
      lean: 0.32,
      cl: 0.12,
      y: -0.4,
      fRz: 0.36,
      fLz: -0.42,
      fLp: 0.95,
      fRx: 0.1,
      fLx: 0.06,
      aRu: 0.35,
      aLu: 0.45,
      aRo: 0.3,
      aLo: 0.35,
      aRe: 0.12,
      aLe: 0.15,
      hx: 0.5,
      hz: 0.1,
    },
    missiles: [
      [0, {}],
      [
        0.4,
        {
          lean: 0.14,
          y: -0.12,
          aRu: 0.35,
          aLu: 0.35,
          aRo: 0.6,
          aLo: 0.6,
          aRe: 1.3,
          aLe: 1.3,
          hx: 0.05,
          fRx: 0.08,
          fLx: 0.08,
          fRz: -0.15,
          fLz: 0.15,
        },
      ],
      [
        0.47,
        {
          lean: -0.14,
          y: -0.18,
          z: -0.06,
          aRu: 0.25,
          aLu: 0.25,
          aRo: 0.8,
          aLo: 0.8,
          aRe: 1.2,
          aLe: 1.2,
          hx: 0.1,
          fRx: 0.08,
          fLx: 0.08,
          fRz: -0.15,
          fLz: 0.15,
        },
        'hit',
      ],
      [1, {}],
    ],
    // the whole arm round, from far behind it
    sweep: [
      [0, {}],
      [
        0.44,
        {
          twist: 0.6,
          ct: 0.75,
          lean: 0.12,
          y: -0.12,
          aRu: 0.75,
          aRo: 1.25,
          aRe: 0.5,
          aLu: 0.7,
          aLe: 1.2,
          fRz: -0.28,
          fLz: 0.25,
          fRx: 0.08,
          fLx: 0.05,
          hy: -0.9,
        },
      ],
      [
        0.48,
        {
          twist: 0.62,
          ct: 0.78,
          lean: 0.14,
          y: -0.13,
          aRu: 0.8,
          aRo: 1.28,
          aRe: 0.5,
          aLu: 0.7,
          aLe: 1.2,
          fRz: -0.28,
          fLz: 0.25,
          fRx: 0.08,
          fLx: 0.05,
          hy: -0.95,
        },
      ],
      [
        0.62,
        {
          twist: -0.6,
          ct: -0.8,
          lean: 0.34,
          y: -0.2,
          aRu: 1.2,
          aRo: 0.1,
          aRe: 0.05,
          aLu: -0.2,
          aLe: 0.8,
          aLo: 0.6,
          fRz: -0.3,
          fRp: 0.4,
          fLz: 0.3,
          fRx: 0.08,
          fLx: 0.05,
          hy: 0.8,
        },
        'hit',
      ],
      [
        0.75,
        {
          twist: -0.7,
          ct: -0.85,
          lean: 0.32,
          y: -0.18,
          aRu: 1.0,
          aRo: -0.3,
          aRe: 0.4,
          aLu: -0.2,
          aLe: 0.8,
          aLo: 0.6,
          fRz: -0.3,
          fRp: 0.4,
          fLz: 0.3,
          fRx: 0.08,
          fLx: 0.05,
          hy: 0.8,
        },
        'out',
      ],
      [1, {}],
    ],
    dying: [
      [0, { lean: -0.2, cl: -0.15, aRo: 1.0, aLo: 0.8, aRe: 0.8, aLe: 0.8, hx: -0.4 }],
      [
        0.35,
        {
          lean: 0.3,
          tip: 0.12,
          y: -0.22,
          aRo: 0.4,
          aLo: 0.4,
          aRe: 0.6,
          aLe: 0.3,
          hx: 0.4,
          hz: 0.2,
          fRz: 0.2,
          fLz: -0.25,
          fLp: 0.6,
        },
      ],
      [
        1,
        {
          lean: 0.6,
          cl: 0.25,
          tip: 0.18,
          y: -0.44,
          aRu: 0.2,
          aLu: 0.5,
          aRo: 0.3,
          aLo: 0.3,
          aRe: 0.1,
          aLe: 0.1,
          hx: 0.6,
          hz: 0.3,
          fRz: 0.38,
          fLz: -0.45,
          fLp: 1.0,
        },
      ],
    ],
  };
  // the second blow of a pair comes from the other side
  for (const n of ['magmaw', 'zippit', 'kiro']) A[n].hit.push(flipped(A[n].hit[0]));
  A.grunt.wind2 = flipped(A.grunt.wind);
  A.grunt.blow2 = flipped(A.grunt.blow);

  return { Walker, ACT: A, BOT, GAIT, keys, none, mirror, CH, bend, legInfo };
})();
