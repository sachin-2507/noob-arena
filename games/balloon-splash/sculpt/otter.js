/* The otter, sculpted (see sculpt.js): a river otter grown to the size of a child and standing on its hind legs. Long
   body, neck as thick as the head, a broad blunt muzzle, small round ears, short arms, webbed paws and a heavy tail.
   Shapes are given for the half at x >= 0, in metres, facing +z. The joints must be where otters.js has them. */
/* global THREE, REAL, SCULPT */

window.BEASTS = {
  otter() {
    const { step, mix, clamp, claw, press } = SCULPT;
    const { C } = REAL;
    const { cloud, at } = REAL.noise;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    /** Soft noise in space, 0..1; k: how fine. */
    const fog = (x, y, z, k = 60) =>
      (at(cloud(), Math.round(x * k + z * k * 0.6 + 900), Math.round(y * k + 900)) +
        at(cloud(), Math.round(z * k + 1300), Math.round(y * k * 0.7 + x * k * 0.5 + 1300))) /
      2;

    const shoulder = [0.135, 0.82, 0];
    const elbow = [0.226, 0.689, -0.012];
    const hand = [0.284, 0.553, 0.018];
    const hip = [0.085, 0.33, 0];
    const knee = [0.116, 0.2, 0.066];
    const ankle = [0.112, 0.055, 0.0];
    const bones = {
      hips: [null, [0, 0.37, 0]],
      belly: ['hips', [0, 0.58, 0]],
      chest: ['belly', [0, 0.8, 0]],
      neck: ['chest', [0, 0.95, -0.01]],
      head: ['neck', [0, 1.14, 0]],
      jaw: ['head', [0, 1.09, 0.03]],
      armR: ['chest', shoulder],
      elbowR: ['armR', elbow],
      handR: ['elbowR', hand],
      legR: ['hips', hip],
      kneeR: ['legR', knee],
      footR: ['kneeR', ankle],
      tail0: ['hips', [0, 0.31, -0.12]],
      tail1: ['tail0', [0, 0.2, -0.26]],
      tail2: ['tail1', [0, 0.125, -0.42]],
      tail3: ['tail2', [0, 0.08, -0.59]],
    };
    const spine = (x, y) => {
      const a = step(0.4, 0.58, y);
      const b = step(0.6, 0.78, y);
      const c = step(0.86, 1.0, y);
      const d = step(1.02, 1.12, y);
      return { hips: 1 - a, belly: a * (1 - b), chest: b * (1 - c), neck: c * (1 - d), head: d };
    };
    const tailOn = (x, y, z) => {
      const a = step(-0.09, -0.2, z);
      const b = step(-0.26, -0.36, z);
      const c = step(-0.42, -0.52, z);
      const d = step(-0.1, -0.0, z);
      return { hips: d, tail0: (1 - a) * (1 - d), tail1: a * (1 - b), tail2: b * (1 - c), tail3: c };
    };

    /* ---------------- the body ---------------- */
    const fingers = [];
    const nails = [];
    const fd = V(hand[0] - elbow[0], hand[1] - elbow[1], hand[2] - elbow[2]).normalize();
    for (let i = -2; i <= 2; i++) {
      const [u, l] = [i * 0.0145, 0.062 - Math.abs(i) * 0.007];
      const p = (t, s) => [
        hand[0] + fd.x * t - 0.006 * (t > 0.05 ? 1 : 0),
        hand[1] + fd.y * t,
        hand[2] + fd.z * t + u * s,
      ];
      const [a, b, c] = [p(0.012, 1), p(l * 0.62 + 0.012, 1.45), p(l + 0.012, 1.6)];
      fingers.push(
        ['rod', [...a, 0.0135], [...b, 0.0115], { k: 0.012, on: 'handR', soft: 0.01 }],
        ['rod', [...b, 0.0115], [...c, 0.0098], { k: 0.008, on: 'handR', soft: 0.01 }],
      );
      if (i < 2) {
        // the web between this finger and the next
        const q = p(l * 0.5 + 0.012, 1);
        fingers.push([
          'egg',
          [q[0], q[1], q[2] + 0.0095],
          [0.005, 0.026, 0.011],
          { k: 0.008, on: 'handR', soft: 0.01 },
        ]);
      }
      nails.push([p(l + 0.017, 1.62), p(l + 0.034, 1.7)]);
    }
    const toes = [];
    const claws = [];
    for (let i = -2; i <= 2; i++) {
      const x = 0.118 + i * 0.019;
      const far = 0.137 - Math.abs(i - 0.3) * 0.011;
      const a = [x, 0.034, 0.07];
      const b = [x + i * 0.006, 0.03, mix(0.07, far, 0.62)];
      const c = [x + i * 0.0095, 0.0205, far];
      toes.push(
        ['rod', [...a, 0.019], [...b, 0.0155], { k: 0.014, on: 'footR', soft: 0.01 }],
        ['rod', [...b, 0.0155], [...c, 0.0145], { k: 0.01, on: 'footR', soft: 0.01 }],
      );
      if (i < 2)
        toes.push([
          'egg',
          [x + 0.0125 + i * 0.006, 0.0165, mix(0.07, far, 0.6)],
          [0.014, 0.006, 0.036],
          { k: 0.009, on: 'footR', soft: 0.01 },
        ]);
      claws.push([
        [c[0], 0.0235, c[2] + 0.009],
        [c[0] + i * 0.001, 0.0125, c[2] + 0.032],
      ]);
    }
    const body = {
      parts: [
        [
          'loft',
          {
            at: [0.235, 0],
            along: [1, 0],
            sq: [2.15, 2.2],
            mid: 0.5,
            list: [
              [0, 0.03, -0.05, 0.05],
              [0.045, 0.092, -0.118, 0.118],
              [0.115, 0.13, -0.15, 0.156],
              [0.2, 0.146, -0.152, 0.166],
              [0.3, 0.142, -0.139, 0.158],
              [0.4, 0.126, -0.127, 0.143],
              [0.5, 0.118, -0.122, 0.139],
              [0.59, 0.114, -0.124, 0.139],
              [0.67, 0.106, -0.124, 0.131],
              [0.75, 0.099, -0.121, 0.124],
              [0.83, 0.088, -0.118, 0.118],
              [0.9, 0.07, -0.108, 0.105],
            ],
          },
          { k: 0.03, on: spine },
        ],
        // shoulder and arm
        ['egg', [0.108, 0.815, -0.004], [0.064, 0.078, 0.07], { k: 0.07, on: { chest: 0.55, armR: 0.45 } }],
        [
          'rod',
          [...shoulder, 0.052],
          [...elbow, 0.041],
          { k: 0.05, on: (x, y) => ({ armR: 1 - step(0.72, 0.66, y), elbowR: step(0.72, 0.66, y) }) },
        ],
        [
          'rod',
          [...elbow, 0.0415],
          [...hand, 0.03],
          { k: 0.03, on: (x, y) => ({ elbowR: 1 - step(0.58, 0.545, y), handR: step(0.58, 0.545, y) }) },
        ],
        [
          'egg',
          [hand[0] + 0.004, hand[1] - 0.014, hand[2] + 0.002],
          [0.0225, 0.034, 0.036],
          { k: 0.022, on: 'handR', soft: 0.015 },
        ],
        ...fingers,
        // haunch, shin and foot
        [
          'egg',
          [0.098, 0.305, 0.022],
          [0.074, 0.106, 0.098],
          0.35,
          { k: 0.06, on: { hips: 0.35, legR: 0.65 } },
        ],
        [
          'rod',
          [hip[0] + 0.012, hip[1], hip[2] + 0.006, 0.078],
          [...knee, 0.055],
          { k: 0.045, on: (x, y) => ({ legR: 1 - step(0.23, 0.175, y), kneeR: step(0.23, 0.175, y) }) },
        ],
        [
          'rod',
          [...knee, 0.0535],
          [ankle[0], ankle[1] + 0.01, ankle[2], 0.0345],
          { k: 0.035, on: (x, y) => ({ kneeR: 1 - step(0.095, 0.06, y), footR: step(0.095, 0.06, y) }) },
        ],
        ['egg', [0.114, 0.036, 0.036], [0.04, 0.03, 0.068], { k: 0.026, on: 'footR', soft: 0.012 }],
        ['egg', [0.112, 0.034, -0.022], [0.028, 0.03, 0.03], { k: 0.022, on: 'footR', soft: 0.012 }],
        ...toes,
        // tail: heavy at the root, flattened, carried low
        ['rod', [0, 0.335, -0.075, 0.1], [0, 0.225, -0.23, 0.078], { k: 0.09, on: tailOn }],
        ['rod', [0, 0.225, -0.23, 0.078], [0, 0.135, -0.4, 0.058], { k: 0.05, on: tailOn }],
        ['rod', [0, 0.135, -0.4, 0.058], [0, 0.085, -0.57, 0.04], { k: 0.05, on: tailOn }],
        ['rod', [0, 0.085, -0.57, 0.04], [0, 0.06, -0.76, 0.014], { k: 0.04, on: tailOn }],
      ],
      box: [[0.36], [-0.01, 1.12], [-0.8, 0.2]],
      cell: 0.0135,
      grip: 0.035,
      shade: 0.09,
      paint(p, o) {
        const { x, y, z, nx, ny, nz } = p;
        const line = (a, b) => {
          const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
          const t = clamp(
            ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz),
          );
          return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t);
        };
        const arm =
          step(
            0.1,
            0.055,
            Math.min(line(shoulder, elbow), line(elbow, hand), line(hand, [0.32, 0.47, 0.03])),
          ) * step(0.13, 0.19, x);
        const paw = step(0.565, 0.53, y) * step(0.23, 0.25, x);
        const tail = step(-0.13, -0.19, z) * step(0.36, 0.3, y);
        const leg = step(0.33, 0.2, y) * (1 - tail) * step(0.02, 0.05, x) * (1 - arm);
        const foot = step(0.078, 0.05, y) * step(-0.09, -0.06, z) * leg;
        const n = fog(x, y, z, 70);
        // the pale front: throat and chest cream, the belly a warm light brown
        const front = nz + 0.28 * step(0.6, 1.0, y) + 0.5 * step(0.92, 1.06, y) - 0.9 * x * step(1.0, 0.7, y);
        const pale =
          step(0.18, 0.62, front + (n - 0.5) * 0.22) *
          (1 - arm) *
          (1 - tail) *
          (1 - step(0.34, 0.24, y)) *
          mix(0.5, 1, step(0.5, 0.9, y));
        o.glow = pale; // (aF.z: how pale)
        // darker along the spine and on the legs
        let v = mix(1.0, 0.8, step(0.2, -0.8, nz) * (1 - tail) * (1 - arm));
        v = mix(v, 0.86, arm * 0.7);
        v = mix(v, 0.78, leg);
        v = mix(v, mix(0.86, 0.62, step(-0.3, -0.75, z)), tail);
        v *= 0.92 + n * 0.16;
        const bare = Math.max(paw, foot);
        o.fine = v; // (aF.w: the fur's shade; the colour is the skin's)
        o.c.copy(C('#3a2c26'));
        o.rough = bare; // (aF.x: skin, not fur)
        o.scale = 0.62; // (aF.y: how rough the skin is)
        o.fur = (1 - bare) * mix(mix(1, 0.62, arm), 0.6, leg);
        o.fur *= mix(1, 0.72, tail) * (1 - 0.6 * step(0.12, 0.07, y));
        const down = [0.05 * (nx > 0 ? 1 : -1), -1, -0.12];
        const mixIn = (d, k) => {
          for (let i = 0; i < 3; i++) down[i] = mix(down[i], d[i], k);
        };
        mixIn([fd.x, fd.y, fd.z + 0.05], arm);
        mixIn([0.1, -1, -0.35], leg);
        mixIn([0, -0.42, -1], tail);
        o.comb = down;
      },
    };

    /* ---------------- the head ---------------- */
    const EYE = [0.0795, 1.174, 0.1125];
    const face = {
      parts: [
        [
          'loft',
          {
            at: [1.137, -0.13],
            along: [0, 1],
            flip: true,
            sq: [2.15, 2.3],
            mid: 0.46,
            list: [
              [0, 0.045, -0.06, 0.05],
              [0.045, 0.083, -0.098, 0.095],
              [0.1, 0.1, -0.106, 0.119],
              [0.16, 0.102, -0.09, 0.127],
              [0.215, 0.092, -0.068, 0.121],
              [0.262, 0.069, -0.056, 0.1],
              [0.3, 0.05, -0.052, 0.082],
              [0.332, 0.034, -0.049, 0.069],
              [0.354, 0.012, -0.04, 0.045],
              [0.364, -0.004, -0.026, 0.018],
            ],
          },
          {
            k: 0.02,
            on: (x, y, z) => {
              const k = step(-0.02, -0.1, z) * step(1.12, 1.05, y);
              return { head: 1 - k, neck: k };
            },
          },
        ],
        // cheeks, whisker pads, brow, the bridge of the nose
        ['egg', [0.078, 1.092, 0.045], [0.056, 0.05, 0.075], { k: 0.04, on: 'head' }],
        ['egg', [0.0375, 1.103, 0.176], [0.0435, 0.034, 0.05], [0, 0.25, 0], { k: 0.022, on: 'head' }],
        ['egg', [0.071, 1.2, 0.088], [0.034, 0.015, 0.034], [0.5, 0.5, 0], { k: 0.03, on: 'head' }],
        ['rod', [0, 1.196, 0.09, 0.03], [0, 1.155, 0.2, 0.026], { k: 0.03, on: 'head' }],
        // the back of the skull runs on into the neck
        ['rod', [0, 1.12, -0.045, 0.106], [0, 1.02, -0.018, 0.112], { k: 0.05, on: spine }],
        // ears: small, round, low on the side of the head
        [
          'egg',
          [0.112, 1.196, -0.032],
          [0.033, 0.032, 0.0135],
          [0.15, 0.75, -0.45],
          { k: 0.012, on: 'head', soft: 0.02 },
        ],
      ],
      hollows: [
        ['egg', [0.123, 1.199, -0.0215], [0.02, 0.021, 0.0115], [0.15, 0.75, -0.45], { k: 0.007 }],
        ['egg', [0.0925, 1.1745, 0.1265], [0.0195, 0.0172, 0.0195], { k: 0.012 }],
        // under the muzzle, where the lower jaw closes
        ['egg', [0, 1.066, 0.135], [0.056, 0.0095, 0.07], { k: 0.01 }],
      ],
      shape(x, y, z, d) {
        // the lips' split under the nose
        const s = Math.exp(-((x / 0.0045) ** 2)) * step(0.195, 0.215, z) * step(1.125, 1.108, y);
        return d + s * 0.006;
      },
      box: [[0.17], [0.99, 1.26], [-0.21, 0.26]],
      cell: 0.0078,
      grip: 0.03,
      shade: 0.06,
      paint(p, o) {
        const { x, y, z, nx, ny, nz } = p;
        const n = fog(x, y, z, 90);
        // cream below a line from beside the nose, under the eye, to below the ear
        const edge = z > 0.1 ? mix(1.128, 1.112, step(0.1, 0.2, z)) : mix(1.09, 1.128, step(-0.08, 0.08, z));
        let pale = step(edge + 0.02, edge - 0.02, y + (n - 0.5) * 0.02);
        // (on the neck it goes on as on the body)
        const throat = step(0.18, 0.62, nz + 0.78 + (n - 0.5) * 0.22);
        pale = mix(pale * throat, throat, step(1.075, 1.045, y) * step(0.1, 0.05, z));
        pale = Math.max(pale, 0.55 * step(0.1, 0.17, z) * step(1.16, 1.135, y)); // the muzzle
        o.glow = pale;
        let v = mix(0.94, 0.84, step(1.15, 1.22, y) * step(0.05, -0.05, z));
        // a lighter ring round the eye, dark rims
        const e = Math.hypot(x - EYE[0] - 0.012, y - EYE[1], z - EYE[2] - 0.012);
        v *= 1 + 0.16 * step(0.058, 0.036, e);
        v *= 0.92 + n * 0.16;
        const ear = step(0.03, 0.019, Math.hypot(x - 0.121, y - 1.198, z + 0.022));
        if (ear > 0.4) v *= 0.62;
        o.fine = v;
        const rim = SCULPT.low ? step(0.036, 0.029, e) : step(0.031, 0.0235, e);
        const lip =
          step(1.083, 1.072, y) * step(-0.2, -0.75, ny) * step(0.085, 0.11, z) * step(0.066, 0.056, x);
        const bare = Math.max(rim, lip);
        o.c.copy(C(y > 1.1 ? '#1d1411' : '#4a2523'));
        o.rough = bare;
        o.scale = 0.5;
        // short on the face, longer over the cheeks and neck
        const back = step(0.2, -0.03, z);
        o.fur = mix(0.1, 0.8, back) * (1 - bare) * (1 - ear * 0.65);
        o.fur *= 1 - 0.55 * step(0.07, 0.035, e);
        o.fur = Math.max(o.fur, 0.75 * step(1.1, 1.05, y) * step(0.12, 0.05, z)) * (1 - bare);
        const onEar = step(0.052, 0.036, Math.hypot(x - 0.112, y - 1.197, z + 0.032));
        o.fur = mix(o.fur, 0.3, onEar);
        // swept back from the nose, then down the neck
        const neck = step(1.1, 1.03, y) + step(0.02, -0.1, z) * 0.7;
        o.comb = [0.55 * x * 10, mix(0.12, -1, clamp(neck)), mix(-1, -0.25, clamp(neck))];
      },
    };
    const jaw = {
      parts: [
        [
          'loft',
          {
            at: [1.0775, -0.005],
            along: [0, 1],
            flip: true,
            sq: [3, 2.1],
            mid: 0.62,
            list: [
              [0, 0.002, -0.03, 0.055],
              [0.04, 0.005, -0.041, 0.081],
              [0.09, 0.007, -0.038, 0.077],
              [0.135, 0.007, -0.032, 0.064],
              [0.17, 0.004, -0.025, 0.045],
              [0.194, 0, -0.014, 0.023],
            ],
          },
          { k: 0.01, on: 'jaw' },
        ],
      ],
      box: [[0.1], [1.02, 1.095], [-0.02, 0.205]],
      cell: 0.0082,
      grip: 0.03,
      shade: 0.04,
      paint(p, o) {
        const inside = step(0.55, 0.85, p.ny);
        const n = fog(p.x, p.y, p.z, 90);
        const v = 0.9 + n * 0.16;
        o.fine = v;
        o.c.copy(C('#6d2d2f'));
        o.rough = inside;
        o.scale = 0.4;
        o.glow = 1;
        o.fur = (1 - inside) * mix(0.5, 0.16, step(0.04, 0.15, p.z)) * step(0.5, 0.0, p.ny);
        o.comb = [0.4, -0.25, -1];
      },
    };

    /* ---------------- nose, whiskers, claws, teeth ---------------- */
    /** A leathery inverted heart: broad and flat on top, narrow below, a nostril on each side, a groove down the middle. */
    const nose = () => {
      const g = new THREE.SphereGeometry(1, SCULPT.low ? 14 : 34, SCULPT.low ? 10 : 24);
      const P = g.attributes.position;
      const col = new Float32Array(P.count * 3);
      for (let k = 0; k < P.count; k++) {
        let [x, y, z] = [P.getX(k), P.getY(k), P.getZ(k)];
        const low = Math.max(0, -y);
        x *= 1 - 0.55 * low ** 1.5;
        if (y > 0) y *= 0.72;
        const ax = Math.abs(x);
        const hole =
          Math.exp(-(((ax - 0.52) / 0.17) ** 2) - ((y + 0.02 - (ax - 0.5) * 0.5) / 0.15) ** 2) *
          step(0, 0.3, z);
        const wing =
          Math.exp(-(((ax - 0.72) / 0.14) ** 2) - ((y - 0.12) / 0.2) ** 2) * step(0, 0.3, z) * 0.14;
        const slit = Math.exp(-((x / 0.055) ** 2)) * step(0.25, -0.25, y) * step(0, 0.3, z);
        z -= 0.62 * hole * z + 0.2 * slit * z - wing;
        const v = mix(1, 0.12, clamp(hole * 1.3)) * (1 - 0.6 * slit) * (0.85 + 0.3 * fog(x, y, z, 160));
        col.set([v, v, v], k * 3);
        P.setXYZ(k, x * 0.0335, y * 0.0262, z * 0.0205);
      }
      g.rotateX(-0.28).translate(0, 1.137, 0.2245);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      return g;
    };
    /** Long pale whiskers in rows on each side of the muzzle, stout at the root, drooping to a fine tip. */
    const whiskers = (f) => {
      const out = [];
      const r = REAL.rng(21);
      const n = SCULPT.low ? 7 : 17;
      for (let k = 0; k < n; k++) {
        const [row, i] = [k % 3, Math.floor(k / 3)];
        const from = press(
          f,
          [0.052 + i * 0.006, 1.118 - row * 0.0125 - i * 0.002, 0.195 - i * 0.012],
          -0.002,
          5,
        );
        const L = (0.085 + 0.075 * Math.sin((i / 5.5) * Math.PI * 0.8 + 0.5)) * (0.85 + r() * 0.35);
        const d = V(
          1,
          0.26 - row * 0.24 + (r() - 0.5) * 0.16,
          0.42 - i * 0.16 + (r() - 0.5) * 0.12,
        ).normalize();
        const S = SCULPT.low ? 3 : 6;
        const g = new THREE.CylinderGeometry(0.00035, 0.00115, 1, 3, S, true).translate(0, 0.5, 0);
        const P = g.attributes.position;
        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
        const v = V(0, 0, 0);
        for (let j = 0; j < P.count; j++) {
          const t = P.getY(j);
          v.set(P.getX(j), 0, P.getZ(j)).applyQuaternion(q);
          v.addScaledVector(d, t * L);
          v.y -= t * t * L * (0.3 + row * 0.05);
          v.z -= t * t * L * 0.22;
          P.setXYZ(j, from[0] + v.x, from[1] + v.y, from[2] + v.z);
        }
        g.computeVertexNormals();
        out.push({ g, on: 'head', color: '#cdbfa6', rough: 1, scale: 0.4, both: true });
      }
      return out;
    };
    const tooth = (a, b, r, on) => ({
      g: claw(a, b, r, 0.12, [0, 0, 1], 6),
      on,
      color: '#d8ccb0',
      rough: 1,
      scale: 0.25,
      both: true,
    });
    const tongue = () => {
      const g = new THREE.SphereGeometry(1, 16, 10);
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
        P.setXYZ(
          i,
          x * 0.026,
          1.078 + y * 0.006 - 0.003 * Math.exp(-((x / 0.2) ** 2)) + z * z * 0.002,
          0.105 + z * 0.07,
        );
      }
      g.computeVertexNormals();
      return g;
    };
    const S = SCULPT.shape({
      hair: true,
      bones,
      solids: [body, face, jaw],
      bits: (fb, ff) => [
        { g: nose(), on: 'head', color: '#231714', rough: 1, scale: 0.3 },
        ...whiskers(ff),
        ...nails.map(([a, b]) => ({
          g: claw(a, b, 0.0042, 0.2, [1, 0, 0]),
          on: 'handR',
          color: '#1b1310',
          rough: 1,
          scale: 0.35,
          both: true,
        })),
        ...claws.map(([a, b]) => ({
          g: claw(a, b, 0.0056, 0.2, [0, 1, 0]),
          on: 'footR',
          color: '#1b1310',
          rough: 1,
          scale: 0.35,
          both: true,
        })),
        tooth([0.021, 1.094, 0.19], [0.0215, 1.0745, 0.192], 0.0042, 'head'),
        tooth([0.0245, 1.073, 0.168], [0.0245, 1.088, 0.173], 0.0036, 'jaw'),
        ...(SCULPT.low
          ? []
          : [0.0045, 0.0125].map((x) => tooth([x, 1.092, 0.203], [x, 1.0815, 0.204], 0.0033, 'head'))),
        { g: tongue(), on: 'jaw', color: '#a8514f', rough: 1, scale: 0.35 },
      ],
      mat: {},
    });
    return { S, eye: { at: EYE, r: 0.0232 }, tail: ['tail0', 'tail1', 'tail2', 'tail3'] };
  },
};
