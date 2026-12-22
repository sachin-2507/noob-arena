/* Morph Mayhem's three creatures, sculpted (see sculpt.js): Magmaw, a crocodile with molten rock between his scales;
   Zippit, a gecko the size of a dog with lightning along her back; Boulderback, a giant tortoise under a shell of
   stone. Shapes are given for the right half, in metres, standing and facing +z. */
/* global THREE, REAL, SCULPT */

window.BEASTS = (() => {
  const { step, mix, claw, press } = SCULPT;
  const { C } = REAL;
  const { cloud, grain, blob, at } = REAL.noise;
  /** Soft noise in space, 0..1; k: how fine. */
  const fog = (x, y, z, k = 60) =>
    (at(cloud(), Math.round(x * k + z * k * 0.6 + 900), Math.round(y * k + 900)) +
      at(cloud(), Math.round(z * k + 1300), Math.round(y * k * 0.7 + x * k * 0.5 + 1300))) /
    2;

  /* ---------------- what is laid on the skin ---------------- */
  /** A keeled plate standing on the skin near `p`: w wide, l long (towards `up`), h high, its peak towards the back. */
  function keel(f, p, { w, l, h, up = [0, 1, 0], color = '#ffffff', tip = 1.6, foot = 0.5, back = 0.35 }) {
    const [x, y, z, nx, ny, nz] = press(f, p);
    const N = new THREE.Vector3(nx, ny, nz);
    const U = new THREE.Vector3(...up).addScaledVector(N, -N.dot(new THREE.Vector3(...up))).normalize();
    const R = new THREE.Vector3().crossVectors(U, N);
    const [a, b] = SCULPT.low ? [4, 4] : [8, 8];
    const g = new THREE.PlaneGeometry(1, 1, a, b);
    const P = g.attributes.position;
    const col = new Float32Array(P.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      const [s, t] = [P.getX(i) * 2, P.getY(i) * 2];
      const r = Math.min(1, Math.hypot(s, t));
      // round at the foot: the square's corners come in
      const q = r > 0 ? Math.max(Math.abs(s), Math.abs(t)) / Math.hypot(s, t) : 1;
      const [S, T] = [s * q, t * q];
      const e = Math.min(1, Math.hypot(S, T));
      const ridge = Math.max(0, 1 - Math.abs(S) * 1.25) ** 1.3;
      const lift = (1 - e ** 2.4) * (0.3 + 0.7 * ridge) * (1 + back * -T);
      v.set(x, y, z)
        .addScaledVector(R, (S * w) / 2)
        .addScaledVector(U, (T * l) / 2 - lift * h * back)
        .addScaledVector(N, lift * h - 0.012 - e * e * 0.01);
      P.setXYZ(i, v.x, v.y, v.z);
      const k = mix(foot, tip, step(0.25, 0.95, lift));
      col.set([k, k, k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return { g, color, at: [x, y, z] };
  }
  /** A broad plate across the belly, following the skin from the middle out to `w`, y0 to y1; its lower edge stands
   *  out over the next one, its sides run into the skin. */
  function shield(f, y0, y1, w, z, { color, seam = 0, h = 0.014, n = SCULPT.low ? 6 : 11 } = {}) {
    const rows = [0, 0.05, 0.22, 0.65, 0.93, 1];
    const rise = [-0.004, 0.9 * h, h, 0.6 * h, 0.25 * h, -0.004];
    const shade = [0.34, 0.8, 1, 1, 0.72, 0.4];
    const pos = [];
    const col = [];
    const idx = [];
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const side = step(0.8, 1, u);
        const mid = seam && i === 0 ? 1 : 0;
        const yy = mix(y0, y1, rows[j]) + (y1 - y0) * 0.35 * u ** 2.5;
        const [X, Y, Z, a, b, c] = press(f, [u * w + 0.001, yy, z], 0, 6);
        const k = mix(rise[j], -0.004, Math.max(side, mid));
        pos.push(i ? X + a * k : 0, Y + b * k, Z + c * k);
        const g = fog(X, Y, Z, 180);
        const q = (mid ? 0.36 : mix(shade[j], 0.8, side)) * (0.78 + g * 0.42);
        col.push(q, q * 0.985, q * 0.96);
        if (i && j) {
          const p = j * (n + 1) + i;
          idx.push(p - n - 2, p - n - 1, p, p - n - 2, p, p - 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return { g, color, both: true, at: [w * 0.4, (y0 + y1) / 2, z] };
  }
  /** Fingers or toes from a palm: each [root, knuckle, tip], r thick; pads for a climber. */
  const digit = (a, b, c, r, on, k = 0.03, pad = 0) => [
    ['rod', [...a, r * 1.15], [...b, r], { k, on, soft: 0.012 }],
    ['rod', [...b, r], [...c, r * 0.72], { k: k * 0.6, on, soft: 0.012 }],
    ...(pad ? [['egg', c, [pad, pad * 0.5, pad * 1.1], { k: 0.012, on, soft: 0.012 }]] : []),
  ];

  /* ---------------- Magmaw ---------------- */
  function magmaw() {
    const bones = {
      body: [null, [0, 1.08, 0]],
      chest: ['body', [0, 1.5, -0.04]],
      head: ['chest', [0, 2.36, 0.2]],
      jaw: ['head', [0, 2.36, 0.24]],
      armR: ['chest', [0.6, 2.08, 0]],
      elbowR: ['armR', [0.71, 1.6, -0.06]],
      handR: ['elbowR', [0.74, 1.17, 0.05]],
      legR: [null, [0.3, 1.08, -0.02]],
      kneeR: ['legR', [0.37, 0.62, 0.12]],
      footR: ['kneeR', [0.37, 0.15, -0.06]],
      tail0: ['body', [0, 1.1, -0.28]],
      tail1: ['tail0', [0, 0.95, -0.66]],
      tail2: ['tail1', [0, 0.8, -1.03]],
      tail3: ['tail2', [0, 0.66, -1.4]],
      tail4: ['tail3', [0, 0.55, -1.78]],
    };
    const spine = (x, y) => {
      const c = step(1.3, 1.75, y);
      return { body: 1 - c, chest: c };
    };
    const main = {
      parts: [
        [
          'loft',
          {
            at: [1.0, -0.05],
            along: [1, 0.09],
            sq: [2.3, 2.5],
            mid: 0.5,
            list: [
              [-0.16, 0.14, -0.2, 0.2],
              [-0.06, 0.26, -0.3, 0.32],
              [0.08, 0.35, -0.34, 0.38],
              [0.3, 0.41, -0.35, 0.42],
              [0.52, 0.43, -0.37, 0.45],
              [0.74, 0.43, -0.41, 0.5],
              [0.94, 0.4, -0.45, 0.54],
              [1.1, 0.32, -0.45, 0.5],
              [1.24, 0.22, -0.38, 0.35],
              [1.34, 0.1, -0.24, 0.21],
            ],
          },
          { k: 0.1, on: spine },
        ],
        // the slab of muscle over the ribs, the chest, the shoulders and what runs up from them to the neck
        ['egg', [0.22, 1.9, 0.27], [0.27, 0.2, 0.15], [0.15, 0.2, 0.12], { k: 0.09, on: 'chest' }],
        ['egg', [0.42, 1.72, -0.2], [0.15, 0.36, 0.16], [0.1, 0, 0.18], { k: 0.12, on: 'chest' }],
        [
          'egg',
          [0.62, 2.1, 0.0],
          [0.21, 0.25, 0.23],
          [0, 0, 0.35],
          { k: 0.12, on: { armR: 0.65, chest: 0.35 } },
        ],
        ['rod', [0.12, 2.42, -0.06, 0.19], [0.5, 2.2, -0.08, 0.16], { k: 0.14, on: 'chest' }],
        [
          'rod',
          [0, 2.05, -0.12, 0.34],
          [0, 2.42, 0.14, 0.265],
          { k: 0.14, on: { chest: 0.6, head: 0.4 }, soft: 0.06 },
        ],
        // the arm: two heads of muscle over the bone, a forearm like a club, the wrist
        ['rod', [0.63, 2.06, 0, 0.16], [0.71, 1.62, -0.04, 0.115], { k: 0.08, on: 'armR' }],
        ['egg', [0.67, 1.83, 0.07], [0.115, 0.2, 0.1], [0, 0, 0.15], { k: 0.06, on: 'armR' }],
        ['egg', [0.7, 1.85, -0.09], [0.11, 0.2, 0.095], [0, 0, 0.15], { k: 0.06, on: 'armR' }],
        ['egg', [0.71, 1.6, -0.1], [0.075, 0.08, 0.075], { k: 0.06, on: { armR: 0.4, elbowR: 0.6 } }],
        ['egg', [0.74, 1.46, -0.01], [0.155, 0.22, 0.15], [0, 0, 0.06], { k: 0.08, on: 'elbowR' }],
        ['rod', [0.73, 1.5, -0.02, 0.13], [0.74, 1.2, 0.04, 0.095], { k: 0.06, on: 'elbowR' }],
        ['egg', [0.74, 1.08, 0.07], [0.085, 0.125, 0.115], { k: 0.05, on: 'handR' }],
        ...digit([0.735, 1.0, 0.16], [0.73, 0.9, 0.2], [0.7, 0.82, 0.18], 0.041, 'handR'),
        ...digit([0.755, 0.98, 0.105], [0.76, 0.865, 0.13], [0.735, 0.775, 0.11], 0.043, 'handR'),
        ...digit([0.76, 0.98, 0.045], [0.77, 0.87, 0.05], [0.745, 0.785, 0.035], 0.041, 'handR'),
        ...digit([0.745, 1.0, -0.01], [0.755, 0.91, -0.03], [0.735, 0.84, -0.04], 0.036, 'handR'),
        ...digit([0.68, 1.1, 0.15], [0.62, 1.03, 0.2], [0.6, 0.95, 0.21], 0.042, 'handR'),
        // the leg
        [
          'egg',
          [0.26, 1.0, -0.08],
          [0.24, 0.24, 0.27],
          { k: 0.12, on: { body: 0.5, legR: 0.5 }, soft: 0.05 },
        ],
        ['rod', [0.3, 1.02, -0.02, 0.215], [0.365, 0.66, 0.08, 0.145], { k: 0.09, on: 'legR' }],
        ['egg', [0.35, 0.86, 0.1], [0.155, 0.24, 0.13], [0.15, 0, 0.1], { k: 0.07, on: 'legR' }],
        ['egg', [0.37, 0.61, 0.13], [0.115, 0.115, 0.105], { k: 0.06, on: { legR: 0.4, kneeR: 0.6 } }],
        ['rod', [0.37, 0.6, 0.08, 0.13], [0.37, 0.2, -0.05, 0.088], { k: 0.06, on: 'kneeR' }],
        ['egg', [0.38, 0.45, -0.03], [0.125, 0.19, 0.125], [0.25, 0, 0], { k: 0.07, on: 'kneeR' }],
        ['egg', [0.37, 0.115, -0.07], [0.105, 0.1, 0.125], { k: 0.06, on: { footR: 0.85, kneeR: 0.15 } }],
        ['rod', [0.37, 0.12, -0.03, 0.1], [0.39, 0.075, 0.14, 0.078], { k: 0.07, on: 'footR' }],
        ...digit([0.31, 0.075, 0.13], [0.275, 0.062, 0.25], [0.265, 0.045, 0.34], 0.052, 'footR', 0.05),
        ...digit([0.38, 0.078, 0.15], [0.375, 0.065, 0.29], [0.375, 0.046, 0.39], 0.054, 'footR', 0.05),
        ...digit([0.45, 0.075, 0.12], [0.475, 0.062, 0.24], [0.49, 0.045, 0.33], 0.05, 'footR', 0.05),
        ...digit([0.48, 0.07, 0.04], [0.54, 0.055, 0.12], [0.57, 0.042, 0.19], 0.043, 'footR', 0.05),
        // the tail, deeper than it is wide
        ['egg', [0, 1.06, -0.36], [0.27, 0.27, 0.3], [0.4, 0, 0], { k: 0.14, on: { body: 0.6, tail0: 0.4 } }],
        ['rod', [0, 1.05, -0.4, 0.245], [0, 0.95, -0.68, 0.205], { k: 0.12, on: 'tail0', soft: 0.07 }],
        ['rod', [0, 0.95, -0.68, 0.2], [0, 0.8, -1.05, 0.155], { k: 0.08, on: 'tail1', soft: 0.07 }],
        ['rod', [0, 0.8, -1.05, 0.155], [0, 0.66, -1.42, 0.11], { k: 0.08, on: 'tail2', soft: 0.07 }],
        ['rod', [0, 0.66, -1.42, 0.11], [0, 0.55, -1.8, 0.07], { k: 0.08, on: 'tail3', soft: 0.07 }],
        ['rod', [0, 0.55, -1.8, 0.07], [0, 0.49, -2.2, 0.018], { k: 0.06, on: 'tail4', soft: 0.07 }],
        // the skull and the long upper jaw
        [
          'loft',
          {
            at: [2.47, 0.2],
            along: [-0.1, 1],
            flip: true,
            sq: [2.6, 3.4],
            mid: 0.4,
            list: [
              [-0.2, 0.08, -0.12, 0.13],
              [-0.08, 0.15, -0.12, 0.23],
              [0.05, 0.165, -0.1, 0.265],
              [0.18, 0.15, -0.075, 0.245],
              [0.3, 0.1, -0.06, 0.185],
              [0.46, 0.072, -0.056, 0.15],
              [0.62, 0.066, -0.056, 0.132],
              [0.74, 0.07, -0.056, 0.136],
              [0.83, 0.078, -0.052, 0.14],
              [0.9, 0.05, -0.04, 0.108],
              [0.93, 0.01, -0.02, 0.06],
            ],
          },
          { k: 0.08, on: 'head' },
        ],
        ['egg', [0.145, 2.6, 0.27], [0.07, 0.062, 0.095], [0.1, 0.2, 0], { k: 0.05, on: 'head' }],
        ['egg', [0.24, 2.42, 0.12], [0.08, 0.1, 0.12], { k: 0.07, on: 'head' }],
        ['egg', [0.05, 2.455, 1.02], [0.042, 0.036, 0.05], { k: 0.03, on: 'head' }],
      ],
      hollows: [
        ['egg', [0.182, 2.612, 0.315], [0.045, 0.036, 0.05], [0, 0.5, 0], { k: 0.02 }],
        ['egg', [0.052, 2.492, 1.035], [0.013, 0.02, 0.022], { k: 0.012 }],
        // the bumps where the upper teeth sit
        ['egg', [0.21, 2.41, 0.6], [0.05, 0.03, 0.06], { k: 0.03 }],
        ['egg', [0.185, 2.4, 0.88], [0.05, 0.03, 0.05], { k: 0.03 }],
      ],
      box: [[1.0], [0, 2.8], [-2.3, 1.22]],
      cell: 0.03,
      shade: 0.13,
      grip: 0.035,
      paint(p, out) {
        const { x, y, z, nx, ny, nz, ao } = p;
        const n = fog(p.X, y, z, 70);
        const m = fog(p.X, y, z, 230);
        const torso = y > 0.9 && y < 2.25 && x < 0.5;
        // pale underneath: belly, throat, under the tail, the insides of the limbs
        let pale = torso
          ? step(0.15, 0.7, nz) * step(0.46, 0.27, x + (n - 0.5) * 0.12) * step(0.92, 1.06, y)
          : 0;
        if (z < -0.3) pale = Math.max(pale, step(-0.45, -0.85, ny));
        if (z > 0.35 && y > 2.2) pale = Math.max(pale, step(-0.55, -0.9, ny));
        pale = Math.max(pale, step(0.75, 0.5, x) * step(-0.35, -0.85, nx) * (y > 1.2 && y < 2.0 ? 0.8 : 0));
        const dark = C('#191514');
        const side = C('#352c27');
        out.c
          .copy(side)
          .lerp(dark, step(0.62, 0.2, n) * 0.85 + step(0.2, -0.6, nz) * 0.3)
          .lerp(C('#8a7250'), pale * 0.9);
        out.c.multiplyScalar(0.72 + m * 0.6);
        // dust up to the shins
        out.c.lerp(C('#6f6152'), step(0.4, 0.0, y) * 0.4);
        const mouth = z > 0.42 && y > 2.2 && ny < -0.8 ? 1 : 0;
        if (mouth) out.c.copy(C('#7a3a30')).multiplyScalar(0.6 + m * 0.5);
        const face = step(2.36, 2.5, y) * step(0.05, 0.3, z);
        const hand = y < 1.2 && x > 0.55 ? 1 : 0;
        const paw = y < 0.16 ? 1 : 0;
        // where the rock is open: back, shoulders, forearms, fists, thighs, tail
        const open =
          (1 - pale) *
          Math.max(
            step(0.35, -0.35, nz) * step(0.9, 1.5, y),
            step(0.4, 0.6, x) * step(0.95, 1.15, y),
            hand * 0.85,
            z < -0.35 ? step(-0.4, 0.5, ny) * 0.85 : 0,
            step(0.55, 0.2, nz) * step(0.35, 0.5, y) * step(0.24, 0.36, x) * 0.8,
          );
        out.fine = Math.max(1 - open * 1.3, face, paw * 0.8, 0);
        out.glow = open * step(0.5, 0.85, ao + 0.25) * (0.55 + n * 0.9);
        if (face) out.glow = Math.max(out.glow, 0.16 * step(0.2, 0.9, ny));
        out.scale = mouth ? 0.15 : pale > 0.5 ? 0.35 : 1;
        out.rough = mouth ? 0.35 : mix(0.78, 0.6, pale);
      },
    };
    const jaw = {
      parts: [
        [
          'loft',
          {
            at: [2.388, 0.2],
            along: [-0.1, 1],
            flip: true,
            sq: [3.4, 2.4],
            mid: 0.7,
            list: [
              [-0.02, 0.03, -0.08, 0.15],
              [0.1, 0.03, -0.09, 0.19],
              [0.26, 0.026, -0.085, 0.16],
              [0.46, 0.022, -0.07, 0.122],
              [0.66, 0.02, -0.06, 0.106],
              [0.8, 0.022, -0.056, 0.108],
              [0.87, 0.018, -0.045, 0.08],
              [0.9, 0.0, -0.025, 0.04],
            ],
          },
          { k: 0.05, on: 'jaw' },
        ],
      ],
      hollows: [['rod', [0, 2.405, 0.36, 0.075], [0, 2.345, 0.98, 0.05], { k: 0.02 }]],
      box: [[0.26], [2.1, 2.46], [0.1, 1.2]],
      cell: 0.022,
      shade: 0.07,
      paint(p, out) {
        const { x, y, z, ny } = p;
        const m = fog(p.X, y, z, 200);
        const inside = step(0.35, 0.75, ny);
        out.c.copy(C('#75583c')).multiplyScalar(0.65 + m * 0.6);
        out.c.lerp(C('#33291f'), step(0.09, 0.15, x) * 0.7);
        out.c.lerp(C('#8d3b30'), inside);
        out.rough = mix(0.6, 0.32, inside);
        out.scale = mix(0.7, 0.1, inside);
        out.fine = 1;
        out.glow = 0;
      },
    };
    const horn = { color: '#2a2320', rough: 0.32 };
    const S = SCULPT.shape({
      bones,
      solids: [main, jaw],
      mat: {
        big: 'plates',
        small: 'scales',
        tile: [0.8, 0.44],
        glow: '#ff3a08',
        flow: 'heat',
        power: 1.35,
        groove: 0.62,
        bump: 0.95,
      },
      bits: (f) => {
        const out = [];
        const add = (g, on, o) => out.push({ g, on, both: true, ...o });
        // claws of the hands and feet
        for (const [a, b, r] of [
          [[0.7, 0.83, 0.18], [0.655, 0.725, 0.155], 0.03],
          [[0.735, 0.785, 0.11], [0.685, 0.675, 0.09], 0.031],
          [[0.745, 0.795, 0.035], [0.7, 0.69, 0.02], 0.03],
          [[0.735, 0.85, -0.04], [0.7, 0.755, -0.055], 0.026],
          [[0.6, 0.96, 0.21], [0.595, 0.86, 0.195], 0.03],
        ])
          add(claw(a, b, r, 0.12, [0, 0, 1]), 'handR', horn);
        for (const [a, b, r] of [
          [[0.265, 0.055, 0.33], [0.255, 0.008, 0.455], 0.032],
          [[0.375, 0.056, 0.38], [0.375, 0.008, 0.51], 0.033],
          [[0.49, 0.055, 0.32], [0.505, 0.008, 0.44], 0.031],
          [[0.57, 0.05, 0.185], [0.605, 0.008, 0.28], 0.026],
        ])
          add(claw(a, b, r, 0.14, [0, 1, 0]), 'footR', horn);
        // teeth: the upper ones outside the lower, as a crocodile's shut jaws show them
        const ivory = { color: '#c9b283', rough: 0.24 };
        const w = (t) => [0.196, 0.166, 0.147, 0.133, 0.127, 0.13, 0.133, 0.12][t];
        for (let i = 0; i < 8; i++) {
          const z = 0.52 + i * 0.077;
          const y = 2.372 - (z - 0.2) * 0.1;
          const L = [0.022, 0.04, 0.062, 0.042, 0.026, 0.05, 0.075, 0.04][i];
          add(
            claw([w(i) - 0.012, y + 0.04, z], [w(i) + 0.004, y - L, z - 0.004], 0.014 + L * 0.09, 0.1),
            'head',
            { ...ivory, on: 'head' },
          );
          const l = [0.03, 0.045, 0.03, 0.055, 0.035, 0.03, 0.07, 0.03][i];
          add(
            claw([w(i) - 0.03, y - 0.02, z + 0.038], [w(i) - 0.02, y + l, z + 0.036], 0.012 + l * 0.08, -0.1),
            'jaw',
            { ...ivory, on: 'jaw' },
          );
        }
        for (const x of [0.03, 0.075])
          add(claw([x, 2.31, 1.09 - x * 0.5], [x, 2.225, 1.1 - x * 0.5], 0.013, 0.05), 'head', {
            ...ivory,
            on: 'head',
          });
        // the ridges: down the neck and back in five rows, growing together into one crest along the tail
        const k = { color: '#302926', rough: 0.5, scale: 0.14, fine: 1, glow: 0 };
        for (let i = 0; i < 10; i++) {
          const y = 2.46 - i * 0.142;
          for (const [x, s] of [
            [0.082, 1],
            [0.235, 0.84],
            [0.375, 0.68],
          ]) {
            if (x > 0.1 && (i < 1 || i > 8)) continue;
            const e = 1.08 - Math.abs(i - 4) * 0.06;
            const P = keel(f, [x * (i > 6 ? 0.88 : 1), y - (x > 0.1 && x < 0.3 ? 0.07 : 0), -0.66], {
              w: 0.165 * s * e,
              l: 0.155 * s,
              h: 0.125 * s * e,
            });
            out.push({ ...k, ...P, color: k.color, both: true });
          }
        }
        for (let i = 0; i < 13; i++) {
          const t = i / 12;
          const z = mix(-0.52, -2.08, t);
          const one = t > 0.42;
          const P = keel(f, [one ? 0 : mix(0.085, 0.03, t / 0.42), 1.5, z], {
            w: mix(0.1, 0.035, t),
            l: mix(0.14, 0.09, t),
            h: mix(0.11, 0.075, t) * (one ? 1.35 : 1),
            up: [0, 0.35, 1],
          });
          out.push({ ...k, ...P, color: k.color, both: !one });
        }
        // over the shoulders and along the forearm
        for (const [p, s] of [
          [[0.82, 2.2, -0.02], 1.25],
          [[0.86, 2.05, 0.06], 1],
          [[0.85, 2.06, -0.14], 1],
          [[0.76, 2.3, 0.04], 1],
          [[0.74, 2.27, -0.12], 0.95],
          [[0.95, 1.55, -0.08], 0.85],
          [[0.95, 1.42, -0.04], 0.8],
          [[0.93, 1.3, 0.0], 0.65],
        ])
          out.push({
            ...k,
            ...keel(f, p, { w: 0.12 * s, l: 0.13 * s, h: 0.075 * s }),
            color: k.color,
            both: true,
          });
        // the belly: broad smooth plates, one above another
        for (let i = 0; i < 9; i++)
          out.push({
            ...shield(
              f,
              0.99 + i * 0.106,
              1.1 + i * 0.106,
              [0.28, 0.34, 0.38, 0.4, 0.415, 0.425, 0.43, 0.41, 0.34][i],
              i > 6 ? 0.5 : 0.7,
              {
                h: 0.02,
              },
            ),
            color: ['#8d7350', '#826a49', '#957b57'][i % 3],
            rough: 0.48,
            scale: 0.16,
            fine: 1,
          });
        return out;
      },
    });
    const eye = {
      at: [0.158, 2.603, 0.302],
      r: 0.05,
      iris: '#e08a10',
      slit: 1,
      white: '#c9812a',
      size: 0.42,
      glow: 0.35,
      turn: 0.75,
    };
    return { S, eye, tail: ['tail0', 'tail1', 'tail2', 'tail3', 'tail4'], jaw: true, lid: '#4a392d' };
  }

  /* ---------------- Zippit ---------------- */
  function zippit() {
    const bones = {
      body: [null, [0, 0.58, 0]],
      chest: ['body', [0, 0.78, 0.06]],
      head: ['chest', [0, 1.08, 0.24]],
      jaw: ['head', [0, 1.09, 0.24]],
      armR: ['chest', [0.13, 0.95, 0.17]],
      elbowR: ['armR', [0.205, 0.76, 0.12]],
      handR: ['elbowR', [0.215, 0.57, 0.19]],
      legR: [null, [0.11, 0.58, -0.06]],
      kneeR: ['legR', [0.19, 0.34, 0.09]],
      footR: ['kneeR', [0.19, 0.085, -0.07]],
      tail0: ['body', [0, 0.56, -0.14]],
      tail1: ['tail0', [0, 0.51, -0.36]],
      tail2: ['tail1', [0, 0.45, -0.58]],
      tail3: ['tail2', [0, 0.4, -0.8]],
      tail4: ['tail3', [0, 0.37, -1.02]],
    };
    const toes = (c, dirs, len, r, on, pad, drop) =>
      dirs.flatMap(([dx, dz], i) => {
        const l = Math.hypot(dx, dz);
        const [ux, uz] = [(dx / l) * len, (dz / l) * len];
        const e = i === 0 || i === dirs.length - 1 ? 0.82 : 1;
        return digit(
          [c[0] + ux * 0.25, c[1], c[2] + uz * 0.25],
          [c[0] + ux * 0.62 * e, c[1] - drop * 0.4, c[2] + uz * 0.62 * e],
          [c[0] + ux * e, c[1] - drop, c[2] + uz * e],
          r,
          on,
          0.012,
          pad,
        );
      });
    const main = {
      parts: [
        [
          'loft',
          {
            at: [0.55, -0.07],
            along: [0.86, 0.5],
            sq: [2.1, 2.1],
            mid: 0.48,
            list: [
              [-0.1, 0.05, -0.06, 0.06],
              [-0.02, 0.09, -0.085, 0.105],
              [0.1, 0.12, -0.092, 0.128],
              [0.24, 0.13, -0.095, 0.142],
              [0.38, 0.115, -0.095, 0.14],
              [0.48, 0.09, -0.088, 0.118],
              [0.56, 0.05, -0.06, 0.08],
            ],
          },
          { k: 0.05, on: (x, y) => ({ body: 1 - step(0.62, 0.85, y), chest: step(0.62, 0.85, y) }) },
        ],
        [
          'rod',
          [0, 0.96, 0.15, 0.088],
          [0, 1.12, 0.24, 0.092],
          { k: 0.06, on: { chest: 0.5, head: 0.5 }, soft: 0.04 },
        ],
        [
          'loft',
          {
            at: [1.165, 0.2],
            along: [-0.12, 1],
            flip: true,
            sq: [2.2, 2.6],
            mid: 0.42,
            list: [
              [-0.09, 0.05, -0.06, 0.07],
              [-0.02, 0.095, -0.062, 0.13],
              [0.07, 0.112, -0.055, 0.158],
              [0.16, 0.103, -0.046, 0.15],
              [0.25, 0.075, -0.038, 0.116],
              [0.33, 0.052, -0.032, 0.083],
              [0.385, 0.028, -0.022, 0.05],
              [0.4, 0.006, -0.008, 0.02],
            ],
          },
          { k: 0.04, on: 'head' },
        ],
        // the ridge over the eye, the jaw muscle
        ['egg', [0.112, 1.245, 0.3], [0.05, 0.035, 0.068], [0.1, 0.25, 0], { k: 0.035, on: 'head' }],
        ['egg', [0.125, 1.13, 0.22], [0.04, 0.045, 0.06], { k: 0.04, on: 'head' }],
        // arm
        ['egg', [0.125, 0.94, 0.165], [0.056, 0.066, 0.06], { k: 0.05, on: { armR: 0.6, chest: 0.4 } }],
        ['rod', [0.14, 0.94, 0.165, 0.046], [0.205, 0.77, 0.12, 0.033], { k: 0.035, on: 'armR' }],
        ['egg', [0.178, 0.86, 0.155], [0.036, 0.07, 0.034], [0, 0, 0.35], { k: 0.03, on: 'armR' }],
        ['rod', [0.205, 0.765, 0.12, 0.035], [0.215, 0.6, 0.18, 0.023], { k: 0.025, on: 'elbowR' }],
        ['egg', [0.21, 0.71, 0.14], [0.037, 0.06, 0.036], [0.35, 0, 0], { k: 0.025, on: 'elbowR' }],
        ['egg', [0.217, 0.565, 0.197], [0.03, 0.022, 0.034], { k: 0.02, on: 'handR' }],
        ...toes(
          [0.217, 0.558, 0.2],
          [
            [-0.9, 0.55],
            [-0.4, 1],
            [0.12, 1],
            [0.6, 0.85],
            [1, 0.25],
          ],
          0.092,
          0.0125,
          'handR',
          0.021,
          0.03,
        ),
        // leg
        [
          'egg',
          [0.1, 0.57, -0.07],
          [0.085, 0.085, 0.095],
          { k: 0.05, on: { body: 0.5, legR: 0.5 }, soft: 0.03 },
        ],
        ['rod', [0.115, 0.56, -0.05, 0.075], [0.188, 0.355, 0.075, 0.045], { k: 0.04, on: 'legR' }],
        ['egg', [0.15, 0.47, 0.035], [0.056, 0.1, 0.055], [-0.45, 0, 0.3], { k: 0.03, on: 'legR' }],
        ['rod', [0.19, 0.345, 0.08, 0.046], [0.19, 0.11, -0.06, 0.026], { k: 0.03, on: 'kneeR' }],
        ['egg', [0.192, 0.25, 0.005], [0.045, 0.08, 0.044], [0.55, 0, 0], { k: 0.03, on: 'kneeR' }],
        ['egg', [0.19, 0.07, -0.065], [0.034, 0.032, 0.044], { k: 0.025, on: { footR: 0.85, kneeR: 0.15 } }],
        ['rod', [0.19, 0.065, -0.05, 0.03], [0.195, 0.032, 0.05, 0.026], { k: 0.03, on: 'footR' }],
        ...toes(
          [0.195, 0.03, 0.055],
          [
            [-0.95, 0.5],
            [-0.42, 1],
            [0.08, 1],
            [0.58, 0.9],
            [1, 0.15],
          ],
          0.132,
          0.017,
          'footR',
          0.03,
          0.014,
        ),
        // tail
        ['egg', [0, 0.555, -0.15], [0.095, 0.095, 0.12], { k: 0.06, on: { body: 0.6, tail0: 0.4 } }],
        ['rod', [0, 0.55, -0.16, 0.085], [0, 0.51, -0.37, 0.082], { k: 0.05, on: 'tail0', soft: 0.045 }],
        ['rod', [0, 0.51, -0.37, 0.082], [0, 0.45, -0.59, 0.068], { k: 0.04, on: 'tail1', soft: 0.045 }],
        ['rod', [0, 0.45, -0.59, 0.068], [0, 0.4, -0.81, 0.047], { k: 0.04, on: 'tail2', soft: 0.045 }],
        ['rod', [0, 0.4, -0.81, 0.047], [0, 0.37, -1.03, 0.027], { k: 0.03, on: 'tail3', soft: 0.045 }],
        ['rod', [0, 0.37, -1.03, 0.027], [0, 0.375, -1.3, 0.006], { k: 0.02, on: 'tail4', soft: 0.045 }],
      ],
      hollows: [
        ['egg', [0.148, 1.215, 0.345], [0.034, 0.05, 0.056], [0, 0.6, 0], { k: 0.012 }],
        ['egg', [0.034, 1.158, 0.588], [0.007, 0.007, 0.009], { k: 0.006 }],
        ['egg', [0.158, 1.16, 0.165], [0.014, 0.022, 0.012], { k: 0.012 }],
      ],
      box: [[0.38], [0, 1.36], [-1.34, 0.66]],
      cell: 0.0125,
      shade: 0.055,
      grip: 0.014,
      paint(p, out) {
        const { x, y, z, ny, nz, ao } = p;
        const n = fog(p.X, y, z, 170);
        const spot = at(
          blob(),
          Math.round((p.X + z * 0.7) * 520 + 700),
          Math.round((y * 0.8 - z * 0.6) * 520 + 700),
        );
        // under: cream; over: gold, going to orange along the back; spots of near black, bands round the tail
        const limb = y < 0.52 && z > -0.2;
        const up =
          z < -0.14
            ? step(-0.5, 0.3, ny)
            : y > 1.05
              ? step(-0.4, 0.3, ny)
              : step(0.45, -0.35, nz * 0.86 - ny * 0.5);
        out.c.copy(C('#c9b88a')).lerp(C('#b27718'), up * 0.95);
        out.c.lerp(C('#96501a'), up * step(0.55, 0.85, n) * 0.6);
        const band = z < -0.2 ? step(0.1, 0.5, Math.sin(z * 26 + Math.sin(p.X * 9) * 0.4)) : 0;
        const dark = Math.max(
          up * step(0.55, 0.63, spot) * (z < -0.2 ? 0.3 : 1),
          band * step(-0.75, -0.2, ny),
        );
        out.c.lerp(C('#16202c'), dark * (limb ? 0.7 : 0.92));
        // a stripe from the snout through the eye to the neck
        const stripe =
          y > 1.1 && z > 0.08
            ? step(0.028, 0.012, Math.abs(y - 1.2 + (z - 0.3) * 0.1)) * step(0.05, 0.09, x)
            : 0;
        out.c.lerp(C('#16202c'), stripe * 0.85);
        const jaw = z > 0.24 && y > 1.05 && ny < -0.75 ? 1 : 0;
        if (jaw) out.c.copy(C('#b0605a'));
        out.c.multiplyScalar(0.82 + n * 0.36);
        // lightning under the skin: a jagged line either side of the spine, down the tail, forks to the limbs
        const s = z < -0.14 ? -z : y > 1.05 ? -0.5 - z * 0 : (0.6 - y) * 1.1;
        const zig =
          0.055 + 0.026 * (Math.abs(((s * 9 + 40) % 2) - 1) * 2 - 1) - Math.max(0, -z - 0.3) * 0.045;
        const line = step(0.019, 0.006, Math.abs(x - Math.max(0.012, zig)));
        const fork =
          step(0.012, 0.004, Math.abs(((y * 7 + z * 5 + x * 3) % 1) - 0.5) * 0.1) *
          (x > 0.12 ? 1 : 0) *
          step(0.62, 0.7, n) *
          0.6;
        out.glow = Math.max(line * up * (y > 1.06 && z > 0.1 ? 0 : 1), fork * up) * step(0.3, 0.7, ao);
        if (z < -1.0) out.glow = Math.max(out.glow, step(-1.0, -1.25, z));
        out.scale = jaw ? 0.1 : 0.8;
        out.fine = limb || y > 1.05 ? 1 : 0.25;
        out.rough = 0.46;
      },
    };
    const jaw = {
      parts: [
        [
          'loft',
          {
            at: [1.12, 0.2],
            along: [-0.07, 1],
            flip: true,
            sq: [3, 2.2],
            mid: 0.7,
            list: [
              [-0.04, 0.01, -0.035, 0.09],
              [0.04, 0.014, -0.045, 0.142],
              [0.13, 0.014, -0.044, 0.136],
              [0.23, 0.014, -0.036, 0.104],
              [0.31, 0.013, -0.028, 0.073],
              [0.365, 0.009, -0.018, 0.043],
              [0.38, 0, -0.008, 0.016],
            ],
          },
          { k: 0.03, on: 'jaw' },
        ],
      ],
      box: [[0.18], [1.0, 1.16], [0.12, 0.62]],
      cell: 0.013,
      shade: 0.03,
      paint(p, out) {
        const inside = step(0.4, 0.8, p.ny);
        out.c.copy(C('#c9ba90')).multiplyScalar(0.85 + fog(p.X, p.y, p.z, 170) * 0.3);
        out.c.lerp(C('#a2504c'), inside);
        out.rough = mix(0.5, 0.3, inside);
        out.scale = mix(0.6, 0.1, inside);
        out.fine = 1;
      },
    };
    const S = SCULPT.shape({
      bones,
      solids: [main, jaw],
      mat: {
        big: 'beads',
        small: 'beads',
        tile: [0.5, 0.26],
        glow: '#58d2ff',
        flow: 'bolt',
        power: 2.4,
        groove: 0.3,
        bump: 0.6,
      },
      bits: [],
    });
    const eye = {
      at: [0.128, 1.212, 0.345],
      r: 0.056,
      iris: '#9a8a34',
      slit: 0.95,
      white: '#2a2413',
      size: 0.4,
      glow: 0.12,
      turn: 0.95,
      up: -0.12,
    };
    return { S, eye, tail: ['tail0', 'tail1', 'tail2', 'tail3', 'tail4'], jaw: true, lid: '#a87a26' };
  }

  /* ---------------- Boulderback ---------------- */
  // the shell's own round map: the middle of the back at the centre, the rim at 1
  const SCUTES = (() => {
    const s = [];
    for (const y of [-0.74, -0.38, 0, 0.38, 0.74]) s.push([0, y, 0]);
    for (const y of [-0.58, -0.2, 0.2, 0.58]) for (const x of [-0.5, 0.5]) s.push([x, y * 1.02, 0]);
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * Math.PI * 2;
      s.push([Math.sin(a) * 1.0, Math.cos(a) * 1.0, 1]);
    }
    return s;
  })();
  function scute(x, y) {
    let [a, b, who] = [9, 9, 0];
    for (let i = 0; i < SCUTES.length; i++) {
      const q = SCUTES[i];
      const d = Math.hypot(x - q[0], y - q[1]) * (q[2] ? 1.5 : 1) - (q[2] ? 0 : 0.0);
      if (d < a) {
        b = a;
        a = d;
        who = i;
      } else if (d < b) b = d;
    }
    return [b - a, a, who];
  }
  /** How high the shell stands at a spot of its map. */
  function shellHeight(x, y) {
    const [e, d, who] = scute(x, y);
    const n = at(cloud(), Math.round(x * 150 + 600), Math.round(y * 150 + 600));
    const f = at(grain(), Math.round(x * 420 + 900), Math.round(y * 420 + 900));
    const open = step(0, 0.05, e);
    // each plate a low hill, stepped by its years, chipped like stone
    const hill = Math.max(0, 1 - d / 0.3);
    const rings = (Math.abs(((e * 15 + n * 1.6) % 1) - 0.5) - 0.25) * step(0.02, 0.1, e) * (0.35 + n * 1.1);
    return {
      h: open * (0.035 + hill ** 1.35 * 0.13) + rings * 0.009 + (n - 0.5) * 0.034 + (f - 0.5) * 0.007,
      e,
      d,
      who,
      n,
      f,
      open,
    };
  }
  function shell() {
    const N = 1024;
    const H = new Float32Array(N * N);
    const px = new Uint8Array(N * N * 4);
    const nor = new Uint8Array(N * N * 4);
    const [stone, pale, seam, moss, lichen] = ['#4d483f', '#77705f', '#1b1813', '#39431f', '#84845c'].map(
      (h) => C(h),
    );
    const k = new THREE.Color();
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const [x, y] = [((i + 0.5) / N) * 2.3 - 1.15, ((j + 0.5) / N) * 2.3 - 1.15];
        const o = shellHeight(x, y);
        const q = j * N + i;
        H[q] = o.h;
        const g = at(blob(), Math.round(x * 330 + 800), Math.round(y * 330 + 800));
        k.copy(stone)
          .lerp(pale, step(0.45, 0.8, o.n) * 0.7 + o.f * 0.25)
          .multiplyScalar(0.72 + ((SCUTES[o.who][0] * 7.7 + o.who * 0.37) % 0.4) + 0.2)
          .lerp(seam, (1 - step(0, 0.045, o.e)) * 0.9);
        // moss sits in the joints and on what faces the sky; lichen in dry rounds
        const wet = step(0.09, 0.0, o.e) * 0.7 + step(-0.1, 0.9, y) * 0.55;
        k.lerp(moss, step(0.75, 1.15, wet + g * 0.75) * (0.75 + o.f * 0.25));
        k.lerp(
          lichen,
          step(0.7, 0.78, at(blob(), Math.round(x * 610 + 333), Math.round(y * 610 + 111))) * 0.6,
        );
        const s = (v) =>
          Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
        px.set([s(k.r), s(k.g), s(k.b), 255], q * 4);
      }
    const bump = N / 9;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const X = (a, b) => H[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))];
        const [a, b] = [(X(i - 1, j) - X(i + 1, j)) * bump, (X(i, j - 1) - X(i, j + 1)) * bump];
        const l = 1 / Math.hypot(a, b, 1);
        nor.set(
          [(a * l * 0.5 + 0.5) * 255, (b * l * 0.5 + 0.5) * 255, (l * 0.5 + 0.5) * 255, 255],
          (j * N + i) * 4,
        );
      }
    // the dome: its axis points back and a little up; x across, y up the back
    const g = new THREE.PlaneGeometry(1, 1, SCULPT.low ? 72 : 132, SCULPT.low ? 26 : 48);
    const P = g.attributes.position;
    const uv = g.attributes.uv;
    const col = new Float32Array(P.count * 3);
    const tilt = 0.16;
    for (let i = 0; i < P.count; i++) {
      const phi = (P.getX(i) + 0.5) * Math.PI * 2;
      const r = Math.max(0.0001, 0.5 - P.getY(i)) * 1.06;
      const [u, v] = [Math.sin(phi) * r, Math.cos(phi) * r];
      const th = r * 1.82;
      const o = shellHeight(u, v);
      const rim = step(0.8, 0.98, r);
      const under = step(1.0, 1.05, r);
      const R = 1 + o.h * 0.9 + rim * 0.07 - under * 0.16;
      const [sx, sy] = [Math.sin(phi) * Math.sin(th), Math.cos(phi) * Math.sin(th)];
      const X = sx * 0.94 * R;
      const Y = sy * 1.04 * R;
      const Z = -Math.cos(th) * 0.74 * R;
      const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
      P.setXYZ(i, X, Y * c - Z * s, Z * c + Y * s);
      uv.setXY(i, (u + 1.15) / 2.3, (v + 1.15) / 2.3);
      const a = mix(1, 0.35, under);
      col.set([a, a, a], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    // (the first and last columns are the same line of points)
    const [w, h] = [SCULPT.low ? 73 : 133, SCULPT.low ? 27 : 49];
    const Nn = g.attributes.normal;
    for (let j = 0; j < h; j++) {
      const [a, b] = [j * w, j * w + w - 1];
      const v = new THREE.Vector3(
        Nn.getX(a) + Nn.getX(b),
        Nn.getY(a) + Nn.getY(b),
        Nn.getZ(a) + Nn.getZ(b),
      ).normalize();
      for (const q of [a, b]) Nn.setXYZ(q, v.x, v.y, v.z);
    }
    const f = P.getY(0) >= 0 && Nn.getZ(Math.floor(w / 2) + w * 6) > 0;
    if (f) {
      const I = g.index.array;
      for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
      for (let i = 0; i < Nn.count; i++) Nn.setXYZ(i, -Nn.getX(i), -Nn.getY(i), -Nn.getZ(i));
    }
    // (lit from inside its hollow: dark)
    return { geo: g, size: N, color: px, normal: nor };
  }
  function boulderback() {
    const bones = {
      body: [null, [0, 1.0, 0]],
      shell: ['body', [0, 1.72, -0.12]],
      neck: ['body', [0, 2.12, 0.34]],
      head: ['neck', [0, 2.38, 0.74]],
      jaw: ['head', [0, 2.33, 0.76]],
      armR: ['body', [0.72, 2.02, 0.22]],
      elbowR: ['armR', [0.94, 1.58, 0.2]],
      handR: ['elbowR', [0.97, 1.12, 0.34]],
      legR: [null, [0.42, 1.0, 0.02]],
      kneeR: ['legR', [0.52, 0.58, 0.16]],
      footR: ['kneeR', [0.52, 0.16, 0.02]],
      tail0: ['body', [0, 0.9, -0.42]],
      tail1: ['tail0', [0, 0.74, -0.62]],
    };
    const fold = (x, y, z, d) => {
      // loose skin: rings round the neck, the knees and the elbows
      if (d > 0.06 || d < -0.06) return d;
      const nk = step(0.62, 0.42, x) * step(2.0, 2.15, y) * step(0.95, 0.8, z);
      const s = (y - 2.12) * 0.55 + (z - 0.34) * 0.84;
      const a = Math.sin(s * 62 + Math.sin(x * 9) * 1.2) * 0.008 * nk;
      const kn = step(0.2, 0.0, Math.abs(y - 0.55)) + step(0.2, 0, Math.abs(y - 1.56)) * step(0.7, 0.8, x);
      return d + a + Math.sin(y * 58 + z * 9) * 0.006 * Math.min(1, kn);
    };
    const main = {
      parts: [
        [
          'loft',
          {
            at: [0.86, 0.08],
            along: [1, 0.05],
            sq: [2.6, 2.2],
            mid: 0.5,
            list: [
              [-0.12, 0.2, -0.3, 0.32],
              [0.05, 0.36, -0.42, 0.52],
              [0.3, 0.46, -0.44, 0.64],
              [0.65, 0.5, -0.44, 0.72],
              [0.95, 0.47, -0.44, 0.72],
              [1.18, 0.38, -0.42, 0.62],
              [1.34, 0.22, -0.36, 0.42],
              [1.42, 0.08, -0.26, 0.24],
            ],
          },
          { k: 0.1, on: 'body' },
        ],
        [
          'egg',
          [0, 1.76, -0.14],
          [0.89, 1.0, 0.3],
          [-0.16, 0, 0],
          { k: 0.12, on: { body: 0.5, shell: 0.5 }, soft: 0.05 },
        ],
        [
          'egg',
          [0, 2.14, 0.32],
          [0.34, 0.26, 0.24],
          [0.5, 0, 0],
          { k: 0.12, on: { body: 0.6, neck: 0.4 }, soft: 0.06 },
        ],
        ['rod', [0, 2.12, 0.34, 0.235], [0, 2.36, 0.72, 0.17], { k: 0.12, on: 'neck', soft: 0.06 }],
        // skull: blunt, flat on top, cheeks bulging
        [
          'loft',
          {
            at: [2.42, 0.7],
            along: [-0.2, 1],
            flip: true,
            sq: [2.3, 2.6],
            mid: 0.45,
            list: [
              [-0.14, 0.08, -0.1, 0.11],
              [-0.03, 0.15, -0.12, 0.2],
              [0.1, 0.17, -0.1, 0.235],
              [0.22, 0.155, -0.075, 0.215],
              [0.33, 0.115, -0.055, 0.16],
              [0.41, 0.07, -0.05, 0.1],
              [0.44, 0.03, -0.03, 0.05],
            ],
          },
          { k: 0.07, on: 'head' },
        ],
        ['egg', [0.15, 2.485, 0.93], [0.075, 0.045, 0.1], [0.15, 0.35, 0], { k: 0.05, on: 'head' }],
        ['egg', [0.18, 2.34, 0.8], [0.07, 0.075, 0.1], { k: 0.06, on: 'head' }],
        // the beak
        ['rod', [0, 2.37, 1.08, 0.055], [0, 2.29, 1.135, 0.02], { k: 0.05, on: 'head' }],
        // arms like tree trunks
        [
          'egg',
          [0.74, 2.0, 0.2],
          [0.25, 0.26, 0.25],
          { k: 0.12, on: { armR: 0.65, body: 0.35 }, soft: 0.05 },
        ],
        ['rod', [0.76, 1.98, 0.2, 0.2], [0.93, 1.6, 0.19, 0.155], { k: 0.08, on: 'armR' }],
        ['egg', [0.94, 1.56, 0.17], [0.155, 0.13, 0.15], { k: 0.06, on: { armR: 0.4, elbowR: 0.6 } }],
        ['rod', [0.94, 1.55, 0.21, 0.165], [0.97, 1.18, 0.32, 0.17], { k: 0.07, on: 'elbowR' }],
        ['egg', [0.98, 1.38, 0.27], [0.2, 0.21, 0.19], [0.25, 0, 0], { k: 0.08, on: 'elbowR' }],
        ['egg', [0.97, 1.05, 0.36], [0.175, 0.16, 0.18], { k: 0.07, on: 'handR' }],
        ...digit([0.9, 0.99, 0.47], [0.885, 0.9, 0.5], [0.87, 0.85, 0.47], 0.06, 'handR', 0.05),
        ...digit([0.98, 0.98, 0.46], [0.985, 0.88, 0.49], [0.97, 0.83, 0.45], 0.063, 'handR', 0.05),
        ...digit([1.05, 0.98, 0.42], [1.07, 0.89, 0.44], [1.05, 0.84, 0.4], 0.06, 'handR', 0.05),
        ...digit([1.07, 0.99, 0.33], [1.1, 0.91, 0.32], [1.08, 0.86, 0.29], 0.055, 'handR', 0.05),
        // legs like pillars
        ['egg', [0.4, 1.0, 0.0], [0.3, 0.27, 0.3], { k: 0.12, on: { body: 0.5, legR: 0.5 }, soft: 0.06 }],
        ['rod', [0.42, 0.98, 0.02, 0.27], [0.52, 0.6, 0.13, 0.2], { k: 0.09, on: 'legR' }],
        ['egg', [0.52, 0.57, 0.17], [0.19, 0.16, 0.16], { k: 0.08, on: { legR: 0.4, kneeR: 0.6 } }],
        ['rod', [0.52, 0.56, 0.13, 0.2], [0.52, 0.2, 0.03, 0.2], { k: 0.08, on: 'kneeR' }],
        ['rod', [0.52, 0.14, -0.01, 0.17], [0.53, 0.1, 0.13, 0.15], { k: 0.1, on: 'footR' }],
        ...[-0.15, -0.05, 0.06, 0.16].map((dx, i) => [
          'egg',
          [0.53 + dx, 0.065, 0.24 - Math.abs(dx) * 0.25],
          [0.062, 0.062, 0.075],
          { k: 0.05, on: 'footR', soft: 0.012, i },
        ]),
        ['rod', [0, 0.92, -0.4, 0.13], [0, 0.74, -0.62, 0.075], { k: 0.08, on: 'tail0' }],
        ['rod', [0, 0.74, -0.62, 0.075], [0, 0.62, -0.84, 0.018], { k: 0.05, on: 'tail1' }],
      ],
      hollows: [
        ['egg', [0.2, 2.445, 0.955], [0.05, 0.045, 0.055], [0, 0.7, 0], { k: 0.022 }],
        ['egg', [0.035, 2.395, 1.135], [0.012, 0.012, 0.016], { k: 0.01 }],
        ['egg', [0.225, 2.4, 0.76], [0.02, 0.045, 0.035], { k: 0.025 }],
      ],
      shape: fold,
      box: [[1.24], [0, 2.7], [-0.9, 1.22]],
      cell: 0.034,
      shade: 0.15,
      grip: 0.04,
      paint(p, out) {
        const { x, y, z, ny, nz } = p;
        const n = fog(p.X, y, z, 60);
        const m = fog(p.X, y, z, 210);
        out.c.copy(C('#6f6656')).lerp(C('#4a4639'), step(0.35, 0.7, n) * 0.8);
        out.c.lerp(C('#8f846c'), step(0.5, 0.8, m) * 0.5);
        const head = y > 2.24 && z > 0.6 ? 1 : 0;
        if (head) out.c.lerp(C('#8a7c62'), 0.55 + step(0.2, 0.9, ny) * 0.2);
        // horn: the beak, dark at the edge
        const beak = step(1.02, 1.09, z) * step(2.2, 2.26, y);
        out.c.lerp(C('#3f3526'), beak * 0.85);
        // the front of the body is horny plate
        const chest =
          z > 0
            ? step(0.68, 0.58, x) * step(0.8, 0.88, y) * step(2.12, 2.0, y + x * 0.25) * step(0.25, 0.5, nz)
            : 0;
        out.c.lerp(C('#8d7a55'), chest * 0.9);
        out.c.lerp(C('#77694f'), step(0.35, 0.0, y) * 0.5);
        out.c.multiplyScalar(0.8 + m * 0.42);
        // big overlapping scales down the front of the arms and legs, fine ones where the skin folds
        const plate = (x > 0.7 && y < 1.85 ? 1 : 0) + (y < 0.75 && z > -0.1 ? 1 : 0);
        out.fine = head ? 0.65 : plate ? 0.12 : 1;
        out.scale = beak ? 0.15 : chest ? 0.25 : 1;
        out.rough = beak ? 0.38 : 0.74;
      },
    };
    const jaw = {
      parts: [
        [
          'loft',
          {
            at: [2.352, 0.72],
            along: [-0.17, 1],
            flip: true,
            sq: [3, 2.2],
            mid: 0.7,
            list: [
              [-0.02, 0.02, -0.07, 0.13],
              [0.1, 0.02, -0.08, 0.17],
              [0.22, 0.018, -0.07, 0.15],
              [0.32, 0.014, -0.055, 0.105],
              [0.38, 0.0, -0.035, 0.05],
            ],
          },
          { k: 0.04, on: 'jaw' },
        ],
      ],
      box: [[0.22], [2.12, 2.42], [0.62, 1.18]],
      cell: 0.024,
      shade: 0.05,
      paint(p, out) {
        const inside = step(0.4, 0.8, p.ny);
        out.c.copy(C('#857759')).multiplyScalar(0.7 + fog(p.X, p.y, p.z, 210) * 0.6);
        out.c.lerp(C('#3f3526'), step(1.0, 1.08, p.z) * 0.8);
        out.c.lerp(C('#8a4a45'), inside);
        out.rough = mix(0.7, 0.35, inside);
        out.scale = mix(0.8, 0.1, inside);
        out.fine = 1;
      },
    };
    const S = SCULPT.shape({
      bones,
      solids: [main, jaw],
      mat: { big: 'scales', small: 'scales', tile: [1.5, 0.62], groove: 0.72, bump: 1.1, env: 0.8 },
      bits: (f) => {
        const out = [];
        const horn = { color: '#8d7f63', rough: 0.45, both: true };
        for (const [i, dx] of [-0.15, -0.05, 0.06, 0.16].entries()) {
          const z = 0.27 - Math.abs(dx) * 0.25;
          out.push({
            g: claw([0.53 + dx, 0.075, z], [0.53 + dx * 1.16, 0.012, z + 0.105], 0.05, 0.12),
            on: 'footR',
            ...horn,
            i,
          });
        }
        for (const [a, b] of [
          [
            [0.87, 0.86, 0.475],
            [0.85, 0.77, 0.43],
          ],
          [
            [0.97, 0.84, 0.455],
            [0.945, 0.745, 0.405],
          ],
          [
            [1.05, 0.85, 0.405],
            [1.02, 0.76, 0.36],
          ],
          [
            [1.08, 0.87, 0.29],
            [1.05, 0.785, 0.26],
          ],
        ])
          out.push({ g: claw(a, b, 0.042, 0.12, [0, 0, 1]), on: 'handR', ...horn });
        // the plates of the belly, in pairs
        for (let i = 0; i < 6; i++)
          out.push({
            ...shield(f, 0.86 + i * 0.19, 1.045 + i * 0.19, [0.5, 0.6, 0.63, 0.63, 0.61, 0.52][i], 0.66, {
              h: 0.03,
              seam: 1,
            }),
            color: ['#8f7c56', '#84724e', '#96845e'][i % 3],
            rough: 0.5,
            scale: 0.16,
          });
        // studs on the forearms and shins
        for (const [p, s] of [
          [[1.2, 1.5, 0.3], 1],
          [[1.22, 1.36, 0.4], 1.1],
          [[1.2, 1.24, 0.46], 1],
          [[1.05, 1.42, 0.55], 1.05],
          [[1.02, 1.27, 0.6], 1],
          [[0.62, 0.52, 0.5], 1],
          [[0.48, 0.4, 0.5], 1.1],
          [[0.66, 0.32, 0.45], 1],
          [[0.54, 0.25, 0.5], 0.9],
        ])
          out.push({
            ...keel(f, p, { w: 0.13 * s, l: 0.12 * s, h: 0.05 * s, tip: 1.25, foot: 0.45, back: 0.6 }),
            color: '#7a6f58',
            rough: 0.62,
            scale: 0.4,
            both: true,
          });
        return out;
      },
    });
    const eye = {
      at: [0.176, 2.446, 0.945],
      r: 0.05,
      iris: '#7a4a18',
      slit: 0,
      white: '#1c1510',
      size: 0.4,
      turn: 0.95,
      up: -0.05,
    };
    return { S, eye, tail: ['tail0', 'tail1'], jaw: true, lid: '#7a6c53', shell: shell() };
  }

  return { magmaw, zippit, boulderback };
})();
