/* What Morph turns into: a great scaled predator and an eagle that can carry a person. Right half (x >= 0) in metres,
   standing, facing +z (see sculpt.js); turned over at the end, as the heroes are. */
/* global THREE, HEROES, SCULPT */
window.BEASTS = (() => {
  const { say, KIND, turn, lim, and, step, mix, clamp, C, fog } = HEROES;
  const { claw, press } = SCULPT;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const HORN = '#c9bfa0';
  /** Lays a shape made along +z (its face up, +y) at p: pointing along d, its face along n. */
  const lay = (g, p, n, d) => {
    const y = V(...n).normalize();
    const z = V(...d);
    z.addScaledVector(y, -z.dot(y)).normalize();
    const x = V(0, 0, 0).crossVectors(y, z);
    return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(...p));
  };
  const mesh = (pos, idx, col, more) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (more) g.setAttribute('aS', new THREE.Float32BufferAttribute(more, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  /* ================================ the beast ================================ */
  /** One shield of its armour: w wide, l long, its free end lifted, a keel down the middle. */
  function scute(w, l, lift, keel = 0.012, cup = 0.1) {
    const [R, K] = SCULPT.low ? [3, 4] : [5, 6];
    const [pos, col, idx] = [[], [], []];
    const point = (u, v, down) => {
      const hw =
        (w / 2) *
          (v < 0.45 ? 0.74 + 0.26 * Math.sin((v / 0.45) * 1.57) : (1 - ((v - 0.45) / 0.55) ** 2.3) ** 0.62) +
        0.002;
      const ridge = keel * Math.exp(-((u / 0.16) ** 2)) * (0.5 + 0.7 * v);
      const y = lift * v - 0.008 * (1 - v) - cup * w * u * u + ridge - down;
      return [u * hw, y, v * l];
    };
    for (let i = 0; i <= R; i++)
      for (let j = 0; j <= K; j++) {
        const [v, u] = [i / R, (j / K) * 2 - 1];
        pos.push(...point(u, v, 0));
        // dark where the one before lies on it, worn pale along the rim and the keel
        const k =
          mix(0.3, 0.9, step(0.1, 0.55, v)) +
          0.55 * step(0.8, 1, Math.max(Math.abs(u) * step(0.3, 0.6, v), v)) +
          0.15 * Math.exp(-((u / 0.14) ** 2));
        col.push(k * (k > 1 ? 1.12 : 1), k, k * (k > 1 ? 0.86 : 1));
        if (i < R && j < K) {
          const a = i * (K + 1) + j;
          idx.push(a, a + K + 1, a + 1, a + 1, a + K + 1, a + K + 2);
        }
      }
    // the thickness of its rim
    const rim = [];
    for (let i = 1; i <= R; i++) rim.push([-1, i / R]);
    for (let j = 1; j <= K; j++) rim.push([(j / K) * 2 - 1, 1]);
    for (let i = R - 1; i >= 1; i--) rim.push([1, i / R]);
    const n0 = pos.length / 3;
    rim.forEach(([u, v]) => {
      pos.push(...point(u, v, 0), ...point(u * 0.94, v * 0.985, 0.013));
      col.push(1, 1, 0.9, 0.25, 0.25, 0.25);
    });
    for (let i = 0; i < rim.length - 1; i++) {
      const a = n0 + i * 2;
      idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    return mesh(pos, idx, col);
  }

  function beast() {
    const [SHELL, HIDE, DARK, BELLY] = ['#2f6b45', '#27442f', '#0e1a14', '#6d6c50'];
    const [HEAD, HEAD2, BIG] = [[0, 1.62, 1.12], [0, 1.485, 1.06], 1.3]; // (the head is told small and high, then set in its place)
    const bones = {
      body: [null, [0, 1.2, 0]],
      chest: ['body', [0, 1.22, 0.2]],
      hind: ['body', [0, 1.2, -0.25]],
      neck: ['chest', [0, 1.34, 0.76]],
      head: ['neck', [0, 1.62, 1.12]],
      jaw: ['head', [0, 1.55, 1.2]],
      aaR: ['chest', [0.25, 1.14, 0.62]],
      abR: ['aaR', [0.29, 0.74, 0.48]],
      acR: ['abR', [0.27, 0.27, 0.55]],
      adR: ['acR', [0.27, 0.1, 0.57]],
      baR: ['hind', [0.2, 1.08, -0.7]],
      bbR: ['baR', [0.27, 0.74, -0.5]],
      bcR: ['bbR', [0.25, 0.4, -0.88]],
      bdR: ['bcR', [0.25, 0.1, -0.8]],
    };
    const T = [
      [0, 1.24, -0.95],
      [0, 1.16, -1.25],
      [0, 1.02, -1.53],
      [0, 0.88, -1.8],
      [0, 0.78, -2.08],
      [0, 0.74, -2.38],
    ];
    T.slice(0, 5).forEach((p, i) => (bones['t' + i] = [i ? 't' + (i - 1) : 'hind', p]));
    const trunk = (x, y, z) => {
      const [h, c] = [step(-0.05, -0.5, z), step(0, 0.45, z)];
      return { hind: h, chest: c, body: 1 - h - c };
    };
    const A = (n, k) => ({ on: n, k });
    const R = (i) => [0.125, 0.105, 0.085, 0.065, 0.046, 0.026][i];
    const parts = [
      [
        'loft',
        {
          at: [1.2, 0],
          along: [0, 1],
          flip: true,
          sq: [2.2, 2.2],
          list: [
            [-1.02, 0.12, -0.06, 0.1],
            [-0.82, 0.22, -0.14, 0.21],
            [-0.55, 0.245, -0.2, 0.25],
            [-0.2, 0.21, -0.2, 0.235],
            [0.1, 0.225, -0.3, 0.265],
            [0.4, 0.29, -0.42, 0.3],
            [0.65, 0.32, -0.42, 0.28],
            [0.85, 0.28, -0.3, 0.2],
            [0.98, 0.2, -0.15, 0.11],
          ],
        },
        { on: trunk, k: 0.06 },
      ],
      [
        'rod',
        [0, 1.28, 0.62, 0.27],
        [0, 1.475, 1.05, 0.185],
        { on: (x, y, z) => ({ chest: 1 - step(0.62, 0.9, z), neck: step(0.62, 0.9, z) }), k: 0.1 },
      ],
      ['egg', [0.1, 1.4, 0.84], [0.075, 0.09, 0.2], [0.3, 0, 0], { on: 'neck', k: 0.05 }],
      // withers, the great muscles of chest and rump
      ['egg', [0.13, 1.44, 0.52], [0.1, 0.09, 0.22], { on: 'chest', k: 0.08 }],
      ['egg', [0.12, 0.95, 0.72], [0.13, 0.17, 0.13], { on: 'chest', k: 0.07 }],
      [
        'egg',
        [0.24, 1.2, 0.52],
        [0.09, 0.25, 0.16],
        [0.25, 0, 0.1],
        { on: { chest: 0.5, aaR: 0.5 }, k: 0.05 },
      ],
      ['egg', [0.055, 1.42, -0.1], [0.05, 0.035, 0.42], { on: trunk, k: 0.05 }],
      // front legs
      ['rod', [0.26, 1.12, 0.64, 0.145], [0.3, 0.76, 0.49, 0.1], A('aaR', 0.06)],
      ['egg', [0.3, 0.95, 0.43], [0.07, 0.17, 0.1], [0.3, 0, 0], A('aaR', 0.04)],
      ['egg', [0.31, 1.0, 0.68], [0.065, 0.15, 0.075], [0.35, 0, 0], A('aaR', 0.035)],
      ['rod', [0.295, 0.76, 0.48, 0.1], [0.27, 0.3, 0.55, 0.064], A('abR', 0.045)],
      ['egg', [0.33, 0.61, 0.54], [0.062, 0.16, 0.078], A('abR', 0.03)],
      ['egg', [0.27, 0.6, 0.455], [0.06, 0.14, 0.064], A('abR', 0.03)],
      ['egg', [0.29, 0.76, 0.42], [0.045, 0.06, 0.045], A('abR', 0.03)],
      ['rod', [0.27, 0.3, 0.55, 0.066], [0.27, 0.12, 0.57, 0.068], A('acR', 0.03)],
      ['egg', [0.27, 0.088, 0.64], [0.112, 0.075, 0.13], { on: 'adR', k: 0.035 }],
      ...[-0.07, -0.024, 0.024, 0.07].flatMap((x, i) => [
        [
          'rod',
          [0.27 + x * 0.95, 0.09, 0.69, 0.042],
          [0.27 + x * 1.3, 0.052, 0.79 - Math.abs(x) * 0.5, 0.039],
          { on: 'adR', k: 0.012 + 0.001 * i },
        ],
      ]),
      // hind legs
      [
        'egg',
        [0.19, 1.06, -0.66],
        [0.13, 0.25, 0.23],
        [0.2, 0, 0.05],
        { on: { hind: 0.35, baR: 0.65 }, k: 0.07 },
      ],
      ['rod', [0.22, 1.0, -0.62, 0.165], [0.27, 0.74, -0.52, 0.108], A('baR', 0.06)],
      ['egg', [0.24, 0.88, -0.78], [0.08, 0.2, 0.11], [-0.35, 0, 0], A('baR', 0.05)],
      ['rod', [0.27, 0.74, -0.52, 0.105], [0.25, 0.42, -0.87, 0.052], A('bbR', 0.045)],
      ['egg', [0.27, 0.65, -0.72], [0.055, 0.14, 0.075], [0.75, 0, 0], A('bbR', 0.035)],
      ['egg', [0.25, 0.44, -0.91], [0.035, 0.045, 0.04], A('bcR', 0.03)],
      ['rod', [0.25, 0.41, -0.88, 0.054], [0.25, 0.12, -0.8, 0.06], A('bcR', 0.03)],
      ['egg', [0.25, 0.082, -0.72], [0.1, 0.07, 0.13], { on: 'bdR', k: 0.035 }],
      ...[-0.064, -0.022, 0.022, 0.064].map((x) => [
        'rod',
        [0.25 + x * 0.85, 0.08, -0.68, 0.034],
        [0.25 + x * 1.1, 0.048, -0.59 - Math.abs(x) * 0.5, 0.031],
        { on: 'bdR', k: 0.012 },
      ]),
      // the tail
      ...T.slice(0, 5).map((p, i) => [
        'rod',
        [...p, R(i)],
        [...T[i + 1], R(i + 1)],
        { on: 't' + i, k: 0.05, soft: 0.07 },
      ]),
    ];
    const ribs = (x, y, z, d) => {
      // ribs under the hide, folds at the throat and where the legs join
      const a =
        step(0.35, 0.2, z) *
        step(-0.35, -0.2, z) *
        step(0.1, 0.2, x) *
        step(1.35, 1.2, y) *
        step(0.92, 1.0, y);
      return d - 0.0035 * a * Math.sin(z * 62 + y * 9) - 0.0025 * (fog(x, y, z, 70) - 0.5);
    };
    const skinLook = say((q, L) => {
      // scaled above and outside, soft hide below and inside
      const low = q.z > 0.55 ? 1.0 + (q.z - 0.55) * 0.8 : 0.97 + 0.05 * Math.sin(q.z * 5);
      const leg = step(0.98, 0.86, q.y) * step(0.1, 0.16, q.x);
      const out = mix(q.y - low, q.nx * 0.05 + 0.02, leg);
      const top = step(-0.03, 0.03, out);
      Object.assign(L, {
        rough: mix(0.6, 0.45, top),
        metal: 0.05 * top,
        kind: out > 0 ? 'paint' : 'cloth',
        wear: 0.7,
      });
      const c = C(HIDE).lerp(C(SHELL), top * 0.45);
      // the belly and the throat: broad pale bands, as a crocodile has
      const belly = step(0.06, -0.02, out) * (1 - leg) * step(0.2, 0.12, q.x);
      const s = q.z + 0.35 * (q.z > 0.55 ? q.y - 0.8 : 0);
      if (belly > 0.4) {
        const f = (s / 0.075 - Math.floor(s / 0.075) - 0.5) * 0.075;
        L.seam = 0.0375 - Math.abs(f) - 0.0005;
        c.lerp(C(BELLY), 0.85 * belly * (0.65 + 0.35 * step(0.036, 0.02, Math.abs(f))));
      }
      L.c = c;
      // threads of light along the flank and down the legs
      const flank = q.y - 1.0 - 0.03 * Math.sin(q.z * 7);
      const down = q.z - (q.z > 0 ? 0.5 + 0.02 * Math.sin(q.y * 16) : -0.62 - (0.9 - q.y) * 0.6);
      const on = step(0.95, 0.9, q.y);
      L.trace = on > 0.5 ? down : flank;
      L.run = on > 0.5 ? -and(lim(q.y, 0.42, 0.88), 0.27 - q.x) : -and(lim(q.z, -0.42, 0.24), 0.15 - q.x);
      if (q.y < 0.03) Object.assign(L, { c: DARK, rough: 0.85, kind: 'cloth' });
    });
    const body = {
      parts,
      shape: ribs,
      box: [[0.46], [-0.02, 1.72], [-2.45, 1.2]],
      cell: 0.0215,
      shade: 0.12,
      grip: 0.035,
      paint: skinLook,
    };
    // the head: long jaws, heavy brows
    const H = A('head', 0.03);
    const headLook = say((q, L) => {
      const up = step(1.555, 1.6, q.y + 0.25 * Math.max(0, q.x - 0.06));
      Object.assign(L, { rough: 0.44, metal: 0.05, kind: up > 0.5 ? 'paint' : 'cloth', wear: 0.6 });
      L.c = C(HIDE)
        .lerp(C(SHELL), up * 0.7)
        .multiplyScalar(q.z > 1.58 ? 0.45 : 1);
      if (q.y < 1.572 && q.x < 0.052 && q.ny < -0.2)
        Object.assign(L, { c: '#4a1717', rough: 0.3, kind: 'skin' });
      // lips
      L.seam = q.y - 1.553 - 0.06 * Math.max(0, 1.4 - q.z);
      if (q.z < 1.25) L.seam = -1;
    });
    const head = {
      parts: [
        ['egg', [0, 1.665, 1.2], [0.125, 0.12, 0.17], H],
        ['egg', [0.085, 1.6, 1.21], [0.062, 0.078, 0.1], H],
        ['rod', [0, 1.6, 1.08, 0.15], [0, 1.64, 1.2, 0.12], H],
        ['rod', [0, 1.648, 1.3, 0.095], [0, 1.612, 1.54, 0.062], H],
        ['egg', [0, 1.628, 1.585], [0.045, 0.034, 0.036], A('head', 0.02)],
        ['rod', [0.05, 1.59, 1.32, 0.046], [0.034, 1.582, 1.555, 0.036], A('head', 0.02)],
        ['rod', [0.035, 1.728, 1.37, 0.026], [0.112, 1.722, 1.24, 0.034], A('head', 0.02)],
        ['rod', [0, 1.72, 1.4, 0.022], [0, 1.785, 1.16, 0.03], A('head', 0.03)],
      ],
      hollows: [
        ['egg', [0.092, 1.686, 1.335], [0.028, 0.018, 0.032], { k: 0.014 }],
        ['egg', [0.024, 1.634, 1.617], [0.01, 0.008, 0.014], { k: 0.008 }],
        ['egg', [0, 1.52, 1.45], [0.043, 0.05, 0.2], { k: 0.015 }],
      ],
      shape: (x, y, z, d) => {
        // the wrinkles of a snarl
        const a = step(1.36, 1.42, z) * step(1.585, 1.6, y);
        return smaxOf(
          d - 0.003 * a * Math.sin((z * 0.8 + y) * 130),
          1.545 - y - 0.4 * Math.max(0, 1.24 - z),
          0.012,
        );
      },
      box: [[0.2], [1.42, 1.84], [1.02, 1.66]],
      cell: 0.0088,
      shade: 0.05,
      on: { head: 1 },
      paint: headLook,
    };
    const J = A('jaw', 0.02);
    const jaw = {
      parts: [
        ['rod', [0.075, 1.53, 1.2, 0.035], [0.032, 1.506, 1.53, 0.022], J],
        ['egg', [0, 1.5, 1.545], [0.04, 0.026, 0.034], J],
        ['egg', [0, 1.503, 1.38], [0.055, 0.02, 0.17], J],
        ['egg', [0, 1.52, 1.41], [0.03, 0.013, 0.11], A('jaw', 0.006)],
      ],
      box: [[0.13], [1.44, 1.59], [1.12, 1.6]],
      cell: 0.0082,
      shade: 0.04,
      on: { jaw: 1 },
      paint: say((q, L) => {
        Object.assign(L, { c: HIDE, rough: 0.5, kind: 'cloth', wear: 0.6 });
        if (q.ny > 0.2 && q.x < 0.045)
          Object.assign(L, { c: q.y > 1.523 ? '#7d2a2a' : '#4a1717', rough: 0.26, kind: 'skin' });
      }),
    };
    const bits = (f, headF) => {
      const list = [];
      const horn = (a, b, r, bend, on, bothSides = true, up, color = HORN) =>
        list.push({
          g: claw(a, b, r, bend, up),
          on,
          both: bothSides,
          color,
          rough: 0.32,
          s: [0, 0, KIND.horn, 1],
        });
      const shield = (p, n, d, w, l, lift, both, on, tone = 1) =>
        list.push({
          g: lay(scute(w, l, lift), p, n, d),
          at: p,
          on,
          both,
          color: C(SHELL).multiplyScalar(tone),
          rough: 0.38,
          fine: 0.18,
          s: [0, 0, KIND.paint, 1],
        });
      // rows over the back, from the neck to the rump, each lying on the one behind it
      const N = 14;
      for (let i = 0; i < N; i++) {
        const z = 1.0 - i * 0.148;
        const fore = step(0.6, 0.95, z);
        const y0 = 1.19 + (z > 0.6 ? (z - 0.6) * 0.5 : 0);
        for (let j = 0; j < 5; j++) {
          const a = (j + (i & 1 ? 0.5 : 0)) * mix(0.43, 0.5, fore);
          if (a > mix(z < -0.45 ? 1.25 : 1.95, 1.5, fore)) continue;
          const p = press(f, [Math.sin(a) * 0.4, y0 + Math.cos(a) * 0.4, z], 0, 8);
          const w = mix(0.215, 0.185, fore) * (1 - 0.04 * j);
          shield(
            p,
            p.slice(3),
            [0.02 * a, -0.16 * a, -1],
            w,
            0.25,
            0.034 - 0.003 * j,
            a > 0.01,
            undefined,
            0.78 + 0.4 * fog(j * 3.1, i * 2.7, 1),
          );
        }
      }
      // down the tail
      for (let i = 0; i < 5; i++)
        for (let q = 0; q < 2; q++) {
          const t = q / 2 + 0.1;
          const at = [0, 1, 2].map((c) => mix(T[i][c], T[i + 1][c], t));
          const d = [0, 1, 2].map((c) => T[i + 1][c] - T[i][c]);
          const r = mix(R(i), R(i + 1), t);
          for (const a of [0, 1.05, 2.0]) {
            const p = press(f, [Math.sin(a) * r * 1.2, at[1] + Math.cos(a) * r * 1.2, at[2]], 0, 6);
            shield(p, p.slice(3), d, r * 1.6, 0.2 - i * 0.012, 0.02, a > 0, 't' + i, 0.95);
          }
        }
      // shoulders, thighs, shins
      const row = (list2, d, on, w, l) =>
        list2.forEach(([x, y, z], i) => {
          const p = press(f, [x, y, z], 0, 8);
          shield(p, p.slice(3), d, w * (1 - i * 0.07), l * (1 - i * 0.05), 0.022, true, on, 0.95 + 0.05 * i);
        });
      row(
        [
          [0.42, 1.22, 0.62],
          [0.42, 1.08, 0.6],
          [0.42, 0.95, 0.57],
        ],
        [0, -1, -0.35],
        'aaR',
        0.21,
        0.2,
      );
      row(
        [
          [0.42, 1.18, 0.46],
          [0.42, 1.02, 0.44],
        ],
        [0, -1, -0.35],
        'aaR',
        0.17,
        0.19,
      );
      row(
        [
          [0.31, 0.68, 0.7],
          [0.3, 0.56, 0.7],
          [0.29, 0.45, 0.7],
          [0.28, 0.35, 0.7],
        ],
        [0, -1, 0.1],
        'abR',
        0.125,
        0.15,
      );
      row(
        [
          [0.42, 1.16, -0.7],
          [0.42, 1.02, -0.66],
          [0.42, 0.88, -0.6],
        ],
        [0, -1, 0.2],
        'baR',
        0.22,
        0.2,
      );
      row(
        [
          [0.42, 1.08, -0.86],
          [0.42, 0.94, -0.82],
        ],
        [0, -1, 0.2],
        'baR',
        0.16,
        0.18,
      );
      row(
        [
          [0.29, 0.75, -0.3],
          [0.28, 0.64, -0.35],
        ],
        [0, -1, -0.6],
        'bbR',
        0.12,
        0.14,
      );
      row(
        [
          [0.25, 0.36, -0.7],
          [0.25, 0.27, -0.6],
        ],
        [0, -1, 0.15],
        'bcR',
        0.09,
        0.11,
      );
      // blades down the spine
      for (let i = 0; i < 12; i++) {
        const z = 0.86 - i * 0.158;
        const tall = 0.05 + 0.085 * Math.sin((i / 11) * 3.1) * (i & 1 ? 0.7 : 1);
        const p = press(f, [0, 1.8, z], 0, 8);
        horn(
          [0, p[1] + 0.008, z],
          [0, p[1] + 0.02 + tall, z - 0.1 - tall * 0.8],
          0.03,
          -0.12,
          undefined,
          false,
          [1, 0, 0],
        );
        list[list.length - 1].at = p;
      }
      for (let i = 0; i < 5; i++) {
        const p = T[i].map((v, c) => mix(v, T[i + 1][c], 0.5));
        horn(
          [0, p[1] + R(i), p[2]],
          [0, p[1] + R(i) + 0.085 - i * 0.008, p[2] - 0.1],
          0.02 - i * 0.002,
          -0.12,
          't' + i,
          false,
          [1, 0, 0],
        );
      }
      // the end of the tail: a fork of blades
      horn([0, 0.745, -2.33], [0, 0.72, -2.66], 0.03, 0.05, 't4', false);
      horn([0.012, 0.745, -2.3], [0.13, 0.73, -2.52], 0.022, 0.16, 't4');
      // small plates over the skull and cheeks
      const crown = (x, y, z, d, w, l, two = true) => {
        const p = press(headF, [x, y, z], 0, 7);
        shield(p, p.slice(3), d, w, l, 0.01, two, 'head', 1);
      };
      for (let i = 0; i < 4; i++) crown(0, 1.9, 1.5 - i * 0.085, [0, 0, -1], 0.062 + i * 0.012, 0.11, false);
      for (let i = 0; i < 3; i++) crown(0.06 + i * 0.008, 1.9, 1.46 - i * 0.1, [0.1, 0, -1], 0.06, 0.12);
      for (let i = 0; i < 3; i++) crown(0.25, 1.655 - i * 0.045, 1.22 - i * 0.01, [0, -0.1, -1], 0.07, 0.11);
      crown(0.25, 1.62, 1.13, [0, 0, -1], 0.1, 0.13);
      // horns, cheeks, brows
      horn([0.075, 1.745, 1.15], [0.19, 1.93, 0.86], 0.036, -0.2, 'head');
      horn([0.112, 1.68, 1.12], [0.23, 1.75, 0.92], 0.025, -0.15, 'head');
      horn([0.125, 1.6, 1.15], [0.2, 1.585, 0.98], 0.021, -0.12, 'head');
      horn([0.11, 1.735, 1.27], [0.155, 1.79, 1.17], 0.015, -0.1, 'head');
      horn([0, 1.665, 1.53], [0, 1.72, 1.485], 0.013, -0.12, 'head', false, [1, 0, 0]);
      // teeth: four long ones, and the row between
      const tooth = (a, b, r, on) => horn(a, b, r, 0.1, on, true, undefined, '#d9d0b6');
      tooth([0.036, 1.572, 1.562], [0.039, 1.49, 1.572], 0.0125, 'head');
      tooth([0.03, 1.515, 1.545], [0.032, 1.585, 1.548], 0.0105, 'jaw');
      tooth([0.013, 1.572, 1.59], [0.013, 1.545, 1.595], 0.0065, 'head');
      for (let i = 0; i < 6; i++) {
        const z = 1.52 - i * 0.036;
        const x = 0.04 + i * 0.0045;
        tooth([x, 1.565, z], [x + 0.002, 1.532 - (i & 1) * 0.006, z], 0.0085, 'head');
        tooth([x - 0.002, 1.52, z - 0.016], [x - 0.002, 1.551 + (i & 1) * 0.005, z - 0.016], 0.0078, 'jaw');
      }
      // eyes, with the slit of a hunter
      const ball = (p, r, s, rest) =>
        list.push({
          g: new THREE.SphereGeometry(1, SCULPT.low ? 8 : 16, SCULPT.low ? 6 : 12)
            .scale(...s.map((v) => v * r))
            .translate(...p),
          on: 'head',
          both: true,
          ...rest,
        });
      ball([0.079, 1.688, 1.325], 0.026, [1, 1, 1], {
        color: '#7fd86a',
        rough: 0.08,
        glow: 1,
        s: [0, 0, KIND.eye, 1],
      });
      ball([0.0935, 1.6895, 1.342], 0.0085, [0.75, 1.55, 0.75], {
        color: '#020302',
        rough: 0.05,
        s: [0, 0, KIND.eye, 1],
      });
      // claws
      for (const x of [-0.07, -0.024, 0.024, 0.07]) {
        horn(
          [0.27 + x * 1.3, 0.058, 0.805 - Math.abs(x) * 0.5],
          [0.27 + x * 1.42, 0.008, 0.905 - Math.abs(x) * 0.5],
          0.0195,
          0.2,
          'adR',
        );
        horn(
          [0.25 + x, 0.052, -0.58 - Math.abs(x) * 0.5],
          [0.25 + x * 1.12, 0.008, -0.5 - Math.abs(x) * 0.5],
          0.0145,
          0.2,
          'bdR',
        );
      }
      horn([0.3, 0.8, 0.375], [0.315, 0.86, 0.27], 0.02, -0.1, 'abR'); // elbows
      horn([0.25, 0.47, -0.935], [0.25, 0.54, -1.02], 0.017, -0.1, 'bcR'); // hocks
      return list;
    };
    const S = SCULPT.shape({ bones, solids: [body, head, jaw], bits });
    const P = S.geo.attributes.position;
    const [I, W] = [S.geo.attributes.skinIndex, S.geo.attributes.skinWeight];
    const seat = (p) => p.map((v, c) => HEAD2[c] + (v - HEAD[c]) * BIG);
    for (let i = 0; i < P.count; i++)
      if (/head|jaw/.test(S.names[I.getX(i)]) && W.getX(i) > 0.9)
        P.setXYZ(i, ...seat([P.getX(i), P.getY(i), P.getZ(i)]));
    for (const n of ['jaw', 'head']) S.spec[n].p = seat(S.spec[n].p);
    return turn(S);
  }
  const smaxOf = (a, b, k) => SCULPT.smax(a, b, k);

  /* ================================ the raptor ================================ */
  /** A feather lying along +z, its face up: l long, w wide; lead: how narrow its front vane is; droop at the tip. */
  function feather(
    l,
    w,
    { lead = 1, droop = 0.06, tone, back = true, rows, cols = 4, side = 1, cup = 0.16 } = {},
  ) {
    const R = SCULPT.low ? Math.max(2, Math.round((rows || 8) * 0.55)) : rows || 8;
    const K = SCULPT.low ? 2 : cols;
    const [pos, col, more, idx] = [[], [], [], []];
    const c = new THREE.Color();
    for (let i = 0; i <= R; i++)
      for (let j = 0; j <= K; j++) {
        const [v, u] = [i / R, (j / K) * 2 - 1];
        const body = Math.min(
          step(-0.12, 0.2, v),
          v > 0.72 ? Math.sqrt(Math.max(0, 1 - ((v - 0.72) / 0.28) ** 2)) : 1,
        );
        const hw = (w / 2) * (0.05 + 0.95 * body) * (u * side > 0 ? lead : 1);
        pos.push(u * hw, -droop * l * v * v - cup * w * u * u, v * l);
        tone(c, v, u);
        col.push(c.r, c.g, c.b);
        more.push(clamp(v * l), 0.5 + u * 0.5, KIND.feather, mix(0.5, 1, step(0.1, 0.5, v)));
        if (i < R && j < K) {
          const a = i * (K + 1) + j;
          idx.push(a, a + K + 1, a + 1, a + 1, a + K + 1, a + K + 2);
        }
      }
    const g = mesh(pos, idx, col, more);
    if (!back) return g;
    // its underside, paler
    const n = pos.length / 3;
    const N = Array.from(g.attributes.normal.array);
    const P2 = pos.map((v, i) => v - N[i] * 0.0015);
    const all = mesh(
      [...pos, ...P2],
      [...idx, ...idx.map((v, i) => n + idx[i - (i % 3) + [0, 2, 1][i % 3]])],
      [...col, ...col.map((v) => v * 1.5 + 0.01)],
      [...more, ...more],
    );
    return all;
  }

  function raptor() {
    const [DEEP, MID, EDGE, GOLD] = ['#101c16', '#1f4a33', '#6b9a70', '#8d8a4c'].map((c) => C(c));
    const bones = {
      body: [null, [0, 1.2, 0]],
      neck: ['body', [0, 1.3, 0.38]],
      head: ['neck', [0, 1.45, 0.66]],
      tail: ['body', [0, 1.2, -0.46]],
      waR: ['body', [0.14, 1.3, 0.2]],
      wbR: ['waR', [0.64, 1.32, 0.04]],
      wcR: ['wbR', [1.14, 1.325, 0.17]],
      laR: ['body', [0.1, 1.08, -0.08]],
      lbR: ['laR', [0.12, 0.86, 0.02]],
      lcR: ['lbR', [0.12, 0.64, -0.08]],
    };
    const A = (on, k) => ({ on, k });
    const parts = [
      [
        'loft',
        {
          at: [1.2, 0],
          along: [0, 1],
          flip: true,
          sq: [2, 2],
          list: [
            [-0.56, 0.05, -0.04, 0.06],
            [-0.36, 0.1, -0.1, 0.12],
            [-0.05, 0.16, -0.19, 0.185],
            [0.22, 0.2, -0.2, 0.2],
            [0.4, 0.2, -0.1, 0.15],
            [0.5, 0.2, 0, 0.09],
          ],
        },
        {
          on: (x, y, z) => ({ body: 1 - 0.6 * step(-0.3, -0.5, z), tail: 0.6 * step(-0.3, -0.5, z) }),
          k: 0.06,
        },
      ],
      [
        'rod',
        [0, 1.3, 0.34, 0.135],
        [0, 1.44, 0.64, 0.09],
        { on: (x, y, z) => ({ body: 1 - step(0.36, 0.5, z), neck: step(0.36, 0.5, z) }), k: 0.07 },
      ],
      [
        'rod',
        [0.1, 1.27, 0.2, 0.09],
        [0.64, 1.315, 0.04, 0.042],
        { on: (x) => ({ body: 1 - step(0.1, 0.24, x), waR: step(0.1, 0.24, x) }), k: 0.07 },
      ],
      ['rod', [0.64, 1.315, 0.04, 0.042], [1.14, 1.32, 0.17, 0.028], A('wbR', 0.03)],
      ['rod', [1.14, 1.32, 0.17, 0.028], [1.36, 1.318, 0.1, 0.01], A('wcR', 0.02)],
      // the skin between shoulder and wrist
      [
        'egg',
        [0.62, 1.315, 0.13],
        [0.42, 0.014, 0.075],
        { on: (x) => ({ waR: 1 - step(0.5, 0.74, x), wbR: step(0.5, 0.74, x) }), k: 0.03 },
      ],
      ['egg', [0.11, 1.04, -0.06], [0.075, 0.13, 0.1], { on: 'laR', k: 0.05 }],
      ['rod', [0.11, 1.0, -0.04, 0.06], [0.12, 0.86, 0.02, 0.026], A('laR', 0.03)],
    ];
    const body = {
      parts,
      box: [[1.4], [0.8, 1.56], [-0.6, 0.76]],
      cell: 0.019,
      shade: 0.08,
      grip: 0.03,
      paint: say((q, L) =>
        Object.assign(L, { c: MID.clone().multiplyScalar(0.55), rough: 0.8, kind: 'cloth' }),
      ),
    };
    const H = A('head', 0.02);
    const head = {
      parts: [
        ['egg', [0, 1.468, 0.7], [0.078, 0.076, 0.105], H],
        ['rod', [0, 1.44, 0.62, 0.085], [0, 1.465, 0.7, 0.07], H],
        ['rod', [0.03, 1.505, 0.79, 0.014], [0.072, 1.504, 0.71, 0.017], A('head', 0.014)],
        ['rod', [0, 1.462, 0.78, 0.045], [0, 1.455, 0.815, 0.04], H],
      ],
      hollows: [['egg', [0.07, 1.48, 0.755], [0.016, 0.013, 0.02], { k: 0.01 }]],
      box: [[0.13], [1.34, 1.57], [0.52, 0.87]],
      cell: 0.0072,
      shade: 0.03,
      on: { head: 1 },
      paint: say((q, L) =>
        Object.assign(L, {
          c: GOLD.clone()
            .lerp(MID, 0.45 * step(0.7, 0.6, q.z))
            .multiplyScalar(0.7),
          rough: 0.75,
          kind: 'hair',
        }),
      ),
    };
    const beak = {
      parts: [
        ['rod', [0, 1.46, 0.8, 0.041], [0, 1.452, 0.862, 0.034], A('head', 0.02)],
        ['rod', [0, 1.452, 0.862, 0.034], [0, 1.424, 0.903, 0.02], A('head', 0.02)],
        ['rod', [0, 1.424, 0.903, 0.02], [0, 1.378, 0.914, 0.004], A('head', 0.015)],
        ['rod', [0, 1.428, 0.78, 0.03], [0, 1.413, 0.862, 0.011], A('head', 0.004)],
      ],
      hollows: [['egg', [0.034, 1.47, 0.836], [0.008, 0.006, 0.009], { k: 0.004 }]],
      box: [[0.06], [1.35, 1.52], [0.75, 0.94]],
      cell: 0.0056,
      shade: 0.02,
      on: { head: 1 },
      paint: say((q, L) => {
        Object.assign(L, {
          c: C('#c9b552').lerp(C('#1c1d1a'), step(0.835, 0.9, q.z)),
          rough: 0.3,
          kind: 'horn',
        });
        L.seam = q.z < 0.88 ? q.y - 1.429 : -1;
      }),
    };
    const legs = {
      parts: [
        ['rod', [0.12, 0.88, 0.01, 0.024], [0.12, 0.66, -0.075, 0.019], A('lbR', 0.02)],
        ['egg', [0.12, 0.64, -0.07], [0.027, 0.024, 0.032], A('lcR', 0.015)],
        ...[
          [-0.045, 0.075],
          [0, 0.095],
          [0.045, 0.075],
          [0, -0.105],
        ].flatMap(([x, z]) => [
          [
            'rod',
            [0.12, 0.64, -0.07, 0.016],
            [0.12 + x * 0.7, 0.628, -0.07 + z * 0.75, 0.0145],
            A('lcR', 0.01),
          ],
          [
            'rod',
            [0.12 + x * 0.7, 0.628, -0.07 + z * 0.75, 0.0145],
            [0.12 + x, 0.585, -0.07 + z * 1.15, 0.011],
            A('lcR', 0.008),
          ],
        ]),
      ],
      shape: (x, y, z, d) => d - 0.0016 * Math.sin(y * 330 + z * 120),
      box: [[0.2], [0.55, 0.92], [-0.24, 0.1]],
      cell: 0.0066,
      shade: 0.03,
      grip: 0.015,
      paint: say((q, L) => Object.assign(L, { c: '#a88f34', rough: 0.5, kind: 'horn' })),
    };
    const bits = (f, headF) => {
      const list = [];
      const put = (g, p, n, d, o) =>
        list.push({ g: lay(g, p, n, d), at: p, both: true, color: '#ffffff', rough: 0.62, ...o });
      const wingOf = (x) => (x < 0.64 ? 'waR' : x < 1.14 ? 'wbR' : 'wcR');
      const line = (x) =>
        x < 0.64
          ? [x, 1.316, mix(0.2, 0.04, (x - 0.14) / 0.5)]
          : x < 1.14
            ? [x, 1.32, mix(0.04, 0.17, (x - 0.64) / 0.5)]
            : [x, 1.319, mix(0.17, 0.1, (x - 1.14) / 0.22)];
      const bars = (dark, light, at) => (c, v, u) => {
        const b = step(0.35, 0.65, 0.5 + 0.5 * Math.sin(v * 26 + Math.abs(u) * 2)) * at * step(0.95, 0.6, v);
        c.copy(dark).lerp(light, b);
        c.lerp(light, 0.5 * step(0.93, 1, v));
        c.multiplyScalar(1 - 0.25 * step(0.5, 0, v));
      };
      const edged =
        (base, k = 1) =>
        (c, v, u) => {
          c.copy(base).multiplyScalar(k * (0.6 + 0.5 * v));
          c.lerp(EDGE, 0.55 * step(0.78, 1, Math.max(v, Math.abs(u) * 0.96)));
        };
      const up = (roll, pitch = 0) => [Math.sin(roll), Math.cos(roll), pitch];
      // secondaries: from the elbow to the wrist, and behind the upper arm
      const S = 14;
      for (let i = 0; i < S; i++) {
        const x = 0.24 + (i / (S - 1)) * 0.88;
        const p = line(x);
        const a = mix(-0.02, 0.36, (i / (S - 1)) ** 1.4);
        put(
          feather(mix(0.44, 0.56, Math.sin((i / S) * 2.4)), 0.115, {
            lead: 0.8,
            droop: 0.05,
            tone: bars(DEEP, MID, 0.75),
          }),
          [p[0], p[1] - 0.004, p[2] - 0.02],
          up(-0.13),
          [Math.sin(a), -0.02, -Math.cos(a)],
          { on: wingOf(x - 0.01) },
        );
      }
      // primaries: the fingers of the hand
      const N = 10;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const x = 1.13 + t * 0.21;
        const p = line(x);
        const a = mix(0.44, 1.42, t ** 0.9);
        const l = 0.66 + 0.34 * Math.sin(t * 2.5 + 0.1);
        put(
          feather(l, mix(0.125, 0.085, t), {
            lead: 0.45,
            droop: -0.02,
            tone: bars(DEEP, MID, 0.45),
            rows: 10,
            side: 1,
          }),
          [p[0], p[1] - 0.003 - t * 0.004, p[2] - 0.01],
          up(-0.15 + t * 0.1),
          [Math.sin(a), 0.015, -Math.cos(a)],
          { on: 'wcR' },
        );
      }
      // coverts: three rows over them, one below
      for (const [row, len, w, dy, dz, n, base, k] of [
        [0, 0.27, 0.085, 0.012, 0.0, 19, MID, 0.8],
        [1, 0.17, 0.075, 0.024, 0.03, 20, MID, 1],
        [2, 0.115, 0.068, 0.031, 0.075, 21, MID, 1.15],
        [3, 0.25, 0.09, -0.018, 0.0, 17, EDGE, 0.45],
      ])
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);
          const x = 0.17 + t * (1.17 - row * 0.02);
          const p = line(x);
          const a =
            x < 1.14 ? mix(-0.02, 0.36, ((x - 0.24) / 0.9) ** 2 || 0) : mix(0.4, 1.3, (x - 1.14) / 0.2);
          const s = row === 3 ? -1 : 1;
          put(
            feather(len * (1 + 0.2 * Math.sin(t * 3)), w, {
              droop: row === 3 ? -0.06 : 0.1,
              tone: edged(base, k),
              rows: 5,
              back: row === 0,
              cols: 2,
            }),
            [p[0], p[1] + dy + (row === 2 ? 0.008 : 0), p[2] + dz],
            [-0.16 * s, s, s * 0.1],
            [Math.sin(a), 0, -Math.cos(a)],
            { on: wingOf(x) },
          );
        }
      // small ones right round the arm, from under its front edge up over the top
      for (let i = 0; i < 25; i++) {
        const x = 0.17 + i * 0.047;
        const q = line(x);
        for (const a of [-0.75, 0.1, 0.8, 1.45, 2.1, 2.8]) {
          const p = press(f, [x, q[1] + Math.cos(a) * 0.12, q[2] + 0.02 + Math.sin(a) * 0.12], 0.002, 7);
          put(
            feather(0.085, 0.056, {
              tone: edged(a > 1.7 ? EDGE : MID, a > 1.7 ? 0.5 : 1.15),
              rows: 3,
              cols: 2,
              back: false,
              droop: 0.12,
              cup: 0.2,
            }),
            p,
            p.slice(3),
            [0.25, a < 1.6 ? 1 : -1, -1],
            { on: wingOf(x) },
          );
        }
      }
      // the tail: a fan
      for (let i = 0; i < 6; i++) {
        const a = i * 0.115;
        put(
          feather(0.6 - i * 0.012, 0.105, {
            lead: i ? 0.75 : 1,
            droop: 0.03,
            tone: (c, v, u) => {
              bars(DEEP, MID, 0.6)(c, v, u);
              c.lerp(EDGE, 0.5 * step(0.74, 0.78, v) * step(0.9, 0.86, v));
            },
          }),
          [Math.sin(a) * 0.05, 1.205 - i * 0.004, -0.46],
          up(-0.05),
          [Math.sin(a), -0.02, -Math.cos(a)],
          { on: 'tail', both: i > 0 },
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = i * 0.16;
        for (const s of [1, -1])
          put(
            feather(0.27, 0.09, { tone: edged(MID, 0.95), rows: 5, back: false, cols: 2 }),
            [Math.sin(a) * 0.07, 1.205 + s * 0.03, -0.4],
            [Math.sin(a) * 0.4, s, 0],
            [Math.sin(a), -s * 0.03, -Math.cos(a)],
            { on: 'tail', both: i > 0 },
          );
      }
      // and over the body, from the tail to the head, each row under the next
      const cover = (z0, z1, rows, cy, r, len, w, tone, solid, on) => {
        for (let i = 0; i < rows; i++) {
          const z = mix(z0, z1, i / (rows - 1));
          const y = typeof cy === 'function' ? cy(z) : cy;
          const n = Math.max(5, Math.round((Math.PI * r) / (w * 0.72)));
          for (let j = 0; j <= n; j++) {
            const a = ((j + (i & 1) * 0.5) / n) * Math.PI;
            if (a > Math.PI) continue;
            const p = press(solid, [Math.sin(a) * r * 1.3, y + Math.cos(a) * r * 1.3, z], 0.002, 7);
            if (p[0] > 0.24 && p[1] > 1.2) continue; // (that is the wing)
            const mid = p[0] < 0.004;
            const g = feather(len, w, {
              tone: tone(a),
              rows: 3,
              cols: 2,
              back: false,
              droop: 0.12,
              cup: 0.22,
            });
            put(g, p, [p[3], p[4], p[5] + 0.12], [p[3] * 0.1, p[4] * 0.1 + (z > 0.45 ? -0.35 : 0), -1], {
              both: !mid,
              on,
            });
          }
        }
      };
      cover(
        -0.54,
        0.42,
        14,
        1.2,
        0.17,
        0.125,
        0.082,
        (a) => edged(a > 1.9 ? EDGE : MID, a > 1.9 ? 0.5 : 1.05),
        f,
      );
      cover(
        0.45,
        0.66,
        6,
        (z) => 1.34 + (z - 0.44) * 0.45,
        0.11,
        0.1,
        0.05,
        () => edged(GOLD, 0.85),
        f,
      );
      cover(0.6, 0.76, 6, 1.465, 0.075, 0.062, 0.032, () => edged(GOLD, 1), headF, 'head');
      // trousers
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 7; j++) {
          const a = ((j + (i & 1) * 0.5) / 7) * Math.PI * 2;
          const p = press(
            f,
            [0.115 + Math.sin(a) * 0.12, 0.92 + i * 0.045, -0.02 + Math.cos(a) * 0.14],
            0.001,
            6,
          );
          if (p[0] < 0.02) continue;
          put(
            feather(0.095, 0.05, { tone: edged(MID, 0.85), rows: 3, cols: 2, back: false, droop: 0.05 }),
            p,
            [p[3], p[4] + 0.2, p[5]],
            [0, -1, -0.1],
            { on: 'laR' },
          );
        }
      // eyes and talons
      list.push({
        g: new THREE.SphereGeometry(0.0155, 14, 10).translate(0.058, 1.482, 0.75),
        on: 'head',
        both: true,
        color: '#d8c04a',
        rough: 0.06,
        glow: 1,
        s: [0, 0, KIND.eye, 1],
      });
      list.push({
        g: new THREE.SphereGeometry(0.0072, 10, 8).translate(0.0685, 1.4825, 0.7565),
        on: 'head',
        both: true,
        color: '#020202',
        rough: 0.05,
        s: [0, 0, KIND.eye, 1],
      });
      for (const [x, z] of [
        [-0.045, 0.075],
        [0, 0.095],
        [0.045, 0.075],
        [0, -0.105],
      ])
        list.push({
          g: claw(
            [0.12 + x, 0.59, -0.07 + z * 1.12],
            [0.12 + x * 1.05, 0.528, -0.07 + z * 1.32],
            0.0125,
            z > 0 ? 0.24 : -0.24,
          ),
          on: 'lcR',
          both: true,
          color: '#1a1a18',
          rough: 0.22,
          s: [0, 0, KIND.horn, 1],
        });
      return list;
    };
    return turn(SCULPT.shape({ bones, solids: [body, head, beak, legs], bits }));
  }

  return { beast, raptor };
})();
