/* Squad Surge's four heroes, sculpted (see sculpt.js): bodies in suits, armour that lies on them, heads with faces.
   Shapes are given for the right half (x >= 0) in metres, 1.8 m tall, facing +z with the arms held a little out; the
   game faces the other way, so the finished shape is turned over in z. */
/* global THREE, REAL, SCULPT, HUMAN */

window.HEROES = (() => {
  const { step, mix, clamp, smax, smin } = SCULPT;
  const { C } = REAL;
  const { cloud, grain, at } = REAL.noise;
  const fog = (x, y, z, k = 60) =>
    (at(cloud(), Math.round(x * k + z * k * 0.6 + 900), Math.round(y * k + 900)) +
      at(cloud(), Math.round(z * k + 1300), Math.round(y * k * 0.7 + x * k * 0.5 + 1300))) /
    2;
  const LEAN = 0.5; // how far the arms are held out (radians); the game binds the bones in the same pose
  const [SI, CO] = [Math.sin(LEAN), Math.cos(LEAN)];

  /* ---------------- the frame ---------------- */
  function frame(o) {
    const S = [o.sw, 1.45, -0.005];
    /** A spot on the arm: dx away from the body, l down the arm, dz forward. */
    const arm = (dx, l, dz = 0) => [S[0] + dx * CO + l * SI, S[1] + dx * SI - l * CO, S[2] + dz];
    /** And back: [dx, l, dz]. */
    const onArm = (x, y, z) => {
      const [a, b] = [x - S[0], y - S[1]];
      return [a * CO + b * SI, a * SI - b * CO, z - S[2]];
    };
    const bones = {
      hips: [null, [0, 0.98, 0]],
      spine: ['hips', [0, 1.08, 0]],
      chest: ['spine', [0, 1.28, 0]],
      neck: ['chest', [0, 1.5, 0]],
      head: ['neck', [0, 1.575, 0]],
      upR: ['chest', S],
      foR: ['upR', arm(0, 0.29)],
      haR: ['foR', arm(0, 0.55)],
      thR: ['hips', [o.hip, 0.94, 0]],
      knR: ['thR', [o.hip, 0.49, 0]],
      ftR: ['knR', [o.hip, 0.05, 0]],
    };
    /** Below 0 away from the arm (r: how much room it gets): where the body's own plates may be. */
    const off = (x, y, z, r = 0.07) => {
      const [a, b] = [arm(0, 0.0), arm(0, 0.5)];
      const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const p = [x - a[0], y - a[1], z - a[2]];
      const t = clamp((p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2));
      return r - Math.hypot(p[0] - v[0] * t, p[1] - v[1] * t, p[2] - v[2] * t);
    };
    return { S, arm, onArm, bones, off };
  }

  /* ---------------- the body under the suit ---------------- */
  function flesh(o, F) {
    const { arm } = F;
    const { m = 1, fem = 0, wide = 1, deep = 1, limb = 1, belly = 0 } = o;
    const H = o.hip;
    const T = o.foot || 1;
    const rows = fem
      ? [
          [0.83, 0.02, -0.02, 0.04],
          [0.88, 0.065, -0.085, 0.12],
          [0.93, 0.082, -0.108, 0.163],
          [0.98, 0.086, -0.1, 0.165],
          [1.05, 0.08, -0.076, 0.137],
          [1.12, 0.075, -0.064, 0.114],
          [1.2, 0.08, -0.072, 0.12],
          [1.3, 0.088, -0.086, 0.142],
          [1.38, 0.082, -0.092, 0.152],
          [1.44, 0.058, -0.082, 0.14],
          [1.49, 0.032, -0.066, 0.09],
          [1.53, 0.02, -0.05, 0.05],
        ]
      : [
          [0.83, 0.02, -0.02, 0.05],
          [0.88, 0.07, -0.085, 0.12],
          [0.93, 0.088, -0.105, 0.155],
          [0.99, 0.092, -0.098, 0.16],
          [1.06, 0.086, -0.078, 0.143],
          [1.13, 0.087, -0.074, 0.135],
          [1.21, 0.098, -0.084, 0.148],
          [1.3, 0.11, -0.1, 0.171],
          [1.38, 0.106, -0.112, 0.184],
          [1.44, 0.082, -0.105, 0.17],
          [1.49, 0.04, -0.08, 0.105],
          [1.535, 0.022, -0.058, 0.055],
        ];
    const back = (x, y) => {
      const c = step(1.14, 1.32, y);
      const s = step(0.99, 1.12, y) * (1 - c);
      const n = step(1.48, 1.56, y);
      return { hips: 1 - c - s, spine: s, chest: c * (1 - n), neck: n };
    };
    const L = limb;
    const parts = [
      [
        'loft',
        {
          at: [0, 0],
          along: [1, 0],
          sq: [2.35, 2.5],
          mid: 0.48,
          list: rows.map(([y, f, b, w]) => {
            const b0 = belly * Math.exp(-(((y - 1.08) / 0.1) ** 2));
            return [y, f * deep + b0, b * deep, w * wide];
          }),
        },
        { k: 0.06, on: back, soft: 0.04 },
      ],
      // neck, and what runs from it to the shoulders
      [
        'rod',
        [0, 1.46, -0.03, 0.062 * L],
        [0, 1.6, 0.0, 0.054 * L ** 0.6],
        { k: 0.05, on: { neck: 0.7, chest: 0.3 } },
      ],
      [
        'rod',
        [0.03, 1.545, -0.035, 0.03 + 0.016 * m],
        [o.sw * 0.82, 1.478, -0.022, 0.03 + 0.012 * m],
        { k: 0.05, on: { chest: 0.75, neck: 0.25 }, soft: 0.05 },
      ],
      // the shoulder and the arm
      [
        'egg',
        arm(0.004, 0.01, 0.002),
        [0.054 + 0.013 * m, 0.094, 0.056 + 0.012 * m],
        [0, 0, LEAN],
        { k: 0.062, on: { upR: 0.72, chest: 0.28 }, soft: 0.05 },
      ],
      ['rod', [...arm(0, 0.03), 0.05 * L], [...arm(0, 0.285), 0.037 * L], { k: 0.035, on: 'upR' }],
      [
        'egg',
        arm(-0.006, 0.17, 0.02),
        [0.033 * L, 0.082, 0.026 + 0.016 * m],
        [0, 0, LEAN],
        { k: 0.025, on: 'upR' },
      ],
      [
        'egg',
        arm(0.008, 0.15, -0.022),
        [0.034 * L, 0.095, 0.026 + 0.015 * m],
        [0, 0, LEAN],
        { k: 0.025, on: 'upR' },
      ],
      [
        'egg',
        arm(0, 0.29, -0.012),
        [0.034 * L, 0.036, 0.034 * L],
        [0, 0, LEAN],
        { k: 0.03, on: { upR: 0.45, foR: 0.55 } },
      ],
      ['rod', [...arm(0, 0.31), 0.038 * L], [...arm(0, 0.545), 0.0255 * L], { k: 0.03, on: 'foR' }],
      [
        'egg',
        arm(0.013, 0.36, 0.008),
        [0.022 + 0.01 * m, 0.08, 0.03 + 0.008 * m],
        [0, 0, LEAN + 0.06],
        { k: 0.028, on: 'foR' },
      ],
      [
        'egg',
        arm(-0.012, 0.365, -0.002),
        [0.02 + 0.009 * m, 0.075, 0.03 + 0.007 * m],
        [0, 0, LEAN - 0.05],
        { k: 0.028, on: 'foR' },
      ],
      ...hand(o, F),
      // the hip and the leg
      [
        'egg',
        [H * 0.78, 0.93, -0.062 * deep],
        fem ? [0.088, 0.096, 0.082] : [0.08, 0.09, 0.075],
        { k: 0.05, on: { hips: 0.5, thR: 0.5 }, soft: 0.05 },
      ],
      [
        'rod',
        [H * 0.98, 0.92, 0.0, 0.084 * L],
        [H + 0.004, 0.5, 0.006, 0.051 * L],
        { k: 0.04, on: 'thR', soft: 0.04 },
      ],
      [
        'egg',
        [H + 0.022, 0.74, 0.03],
        [0.05 + 0.012 * m, 0.17, 0.045 + 0.011 * m],
        [0, 0, 0.06],
        { k: 0.035, on: 'thR' },
      ],
      [
        'egg',
        [H - 0.026, 0.72, 0.03],
        [0.038 + 0.01 * m, 0.16, 0.042 + 0.008 * m],
        [0, 0, -0.04],
        { k: 0.03, on: 'thR' },
      ],
      [
        'egg',
        [H - 0.024, 0.575, 0.033],
        [0.022 + 0.006 * m, 0.048, 0.024 + 0.006 * m],
        { k: 0.025, on: 'thR' },
      ],
      ['egg', [H, 0.7, -0.036], [0.05 + 0.01 * m, 0.17, 0.042 + 0.009 * m], { k: 0.035, on: 'thR' }],
      ['egg', [H, 0.492, 0.022], [0.043 * L, 0.046, 0.04 * L], { k: 0.03, on: { thR: 0.42, knR: 0.58 } }],
      ['rod', [H, 0.48, 0.0, 0.049 * L], [H + 0.002, 0.1, -0.012, 0.034 * L], { k: 0.03, on: 'knR' }],
      [
        'egg',
        [H + 0.014, 0.35, -0.034],
        [0.03 + 0.01 * m, 0.1, 0.034 + 0.009 * m],
        [0.08, 0, 0],
        { k: 0.03, on: 'knR' },
      ],
      [
        'egg',
        [H - 0.016, 0.34, -0.032],
        [0.028 + 0.01 * m, 0.095, 0.034 + 0.009 * m],
        [0.08, 0, 0],
        { k: 0.03, on: 'knR' },
      ],
      // inside of the thigh
      ['egg', [H - 0.034, 0.83, -0.002], [0.05, 0.1, 0.055], [0, 0, 0.12], { k: 0.04, on: 'thR' }],
      // the boot
      [
        'rod',
        [H, 0.17, -0.012, 0.041 * L ** 0.6],
        [H, 0.075, -0.018, 0.041 * L ** 0.6],
        { k: 0.03, on: { ftR: 0.35, knR: 0.65 } },
      ],
      ['egg', [H, 0.05, -0.038 * T], [0.037 * T, 0.056, 0.046 * T], { k: 0.035, on: 'ftR' }],
      [
        'rod',
        [H + 0.002, 0.082, 0.0, 0.039 * T],
        [H + 0.01, 0.045 * T, 0.105 * T, 0.037 * T],
        { k: 0.045, on: 'ftR' },
      ],
      [
        'egg',
        [H + 0.012 * T, 0.034 * T, 0.115 * T],
        [0.046 * T, 0.036 * T, 0.075 * T],
        [0.02, 0.06, 0],
        { k: 0.045, on: 'ftR' },
      ],
      ['egg', [H + 0.004, 0.02, 0.04 * T], [0.036 * T, 0.024, 0.1 * T], { k: 0.03, on: 'ftR' }],
    ];
    if (fem)
      parts.push([
        'egg',
        [0.07, 1.335, 0.068],
        [0.066, 0.064, 0.056],
        [0.1, 0.2, 0],
        { k: 0.035, on: 'chest' },
      ]);
    else {
      parts.push(
        [
          'egg',
          [0.08 * wide, 1.375, 0.07 * deep],
          [0.094 * wide, 0.07 + 0.008 * m, 0.032 + 0.014 * m],
          [0.06, 0.26, 0.16],
          { k: 0.034, on: 'chest' },
        ],
        [
          'egg',
          [0.13 * wide, 1.3, -0.045],
          [0.05 * wide, 0.13, 0.055 + 0.012 * m],
          [0, 0, -0.12],
          { k: 0.04, on: 'chest' },
        ],
        [
          'egg',
          [0.075 * wide, 1.4, -0.085 * deep],
          [0.07 * wide, 0.075, 0.03 + 0.01 * m],
          [0, 0, 0.3],
          { k: 0.035, on: 'chest' },
        ],
      );
      if (!belly)
        for (let i = 0; i < 4; i++)
          parts.push([
            'egg',
            [0.034 * wide, 1.24 - i * 0.062, (0.075 - i * 0.003) * deep],
            [0.035 * wide, 0.031, 0.015 + 0.007 * m],
            { k: 0.02, on: back, soft: 0.04 },
          ]);
      parts.push([
        'egg',
        [0.118 * wide, 1.09, 0.03],
        [0.036 * wide, 0.085, 0.052 * deep],
        [0, 0, 0.1],
        { k: 0.035, on: back, soft: 0.04 },
      ]);
    }
    return parts;
  }
  /** A hand: a loose fist, or open with the fingers a little bent (o.open). */
  function hand(o, F) {
    const { arm } = F;
    const g = o.glove || 1;
    const on = 'haR';
    const q = (a) => arm(...a);
    const list = [
      [
        'rod',
        [...q([0, 0.53, 0]), 0.026 * g],
        [...q([0.002, 0.575, 0.002]), 0.027 * g],
        { k: 0.02, on: { haR: 0.6, foR: 0.4 } },
      ],
      ['egg', q([0.003, 0.6, 0.0]), [0.019 * g, 0.046 * g, 0.042 * g], [0, 0, LEAN], { k: 0.018, on }],
    ];
    const finger = (z, len, bend) => {
      // three bones, each turned in (towards the leg) by `bend` more than the last
      const p = [[0.006, 0.636, z]];
      let a = bend * 0.55;
      for (const l of [0.42, 0.33, 0.25]) {
        const [x, y] = p[p.length - 1];
        p.push([x - Math.sin(a) * l * len, y + Math.cos(a) * l * len, z * (o.open ? 1.05 : 0.96)]);
        a += bend;
      }
      const r = 0.0098 * g;
      for (let i = 0; i < 3; i++)
        list.push([
          'rod',
          [...q(p[i]), r * (1.05 - i * 0.08)],
          [...q(p[i + 1]), r * (0.97 - i * 0.08)],
          { k: 0.005, on, soft: 0.01 },
        ]);
    };
    const bend = o.open ? 0.32 : 1.35;
    [
      [0.031, 0.08],
      [0.01, 0.088],
      [-0.011, 0.083],
      [-0.031, 0.066],
    ].forEach(([z, l]) => finger(z * g, l * g, bend));
    const t = o.open
      ? [
          [-0.004, 0.565, 0.034],
          [-0.018, 0.605, 0.056],
          [-0.026, 0.64, 0.064],
        ]
      : [
          [-0.004, 0.565, 0.034],
          [-0.03, 0.608, 0.046],
          [-0.046, 0.638, 0.026],
        ];
    list.push(
      ['rod', [...q(t[0]), 0.016 * g], [...q(t[1]), 0.0125 * g], { k: 0.014, on, soft: 0.01 }],
      ['rod', [...q(t[1]), 0.0122 * g], [...q(t[2]), 0.0098 * g], { k: 0.005, on, soft: 0.01 }],
    );
    return list;
  }
  /** Cloth gathers where the body bends: the last word on the body's shape. */
  const folds =
    (F, k = 1) =>
    (x, y, z, d) => {
      if (d > 0.05 || d < -0.05) return d - (y < 0.02 ? 0 : 0);
      const [, l, w] = F.onArm(x, y, z);
      const arm = x > F.S[0] - 0.02 && l > 0.06 ? 1 : 0;
      const j = arm
        ? Math.exp(-(((l - 0.3) / 0.045) ** 2))
        : Math.exp(-(((y - 0.49) / 0.05) ** 2)) +
          0.7 * Math.exp(-(((y - 0.9) / 0.04) ** 2)) +
          0.45 * Math.exp(-(((y - 1.07) / 0.035) ** 2));
      const s = arm ? l : y;
      const f = Math.sin(s * 165 + 2.4 * Math.sin((arm ? w : z) * 17 + x * 11));
      return smax(d - k * 0.0014 * j * f, -(y - 0.001), 0.008);
    };

  /* ---------------- what the skin says about itself ---------------- */
  // Lines and edges are kept as distances (0.5 is the edge, 2 cm either way), so they stay sharp however close one looks.
  const W = 0.02;
  const far = (d) => clamp(0.5 + d / (2 * W));
  const KIND = { cloth: 0, paint: 0.125, skin: 0.25, hair: 0.375, eye: 0.5, feather: 0.625, horn: 0.75 };
  /** look(q, L) fills L: c colour, rough, metal, kind; glow, panel: distances in metres (above 0: on); seam and trace:
   *  signed distances from the middle of a line (a dark joint, a thread of light); run: above 0 where the thread is. */
  const say = (look) => {
    const L = {};
    return (q, out) => {
      Object.assign(L, {
        c: '#ffffff',
        rough: 0.6,
        metal: 0,
        kind: 'paint',
        glow: -1,
        panel: -1,
        seam: -1,
        trace: 1,
        run: -1,
        wear: 0,
      });
      look(q, L);
      out.c.copy(L.c.isColor ? L.c : C(L.c));
      if (L.wear) out.c.multiplyScalar(1 - L.wear * 0.5 * fog(q.X, q.y, q.z, 40));
      out.rough = L.rough;
      out.scale = far(L.trace);
      out.glow = far(Math.max(L.glow, -0.015 + clamp(L.run, -0.005, 0.005)));
      out.fine = L.metal;
      out.s[0] = far(L.panel);
      out.s[1] = far(L.seam);
      out.s[2] = KIND[L.kind];
      out.s[3] = 0.28 + 0.72 * q.ao;
    };
  };

  /* ---------------- armour that lies on it ---------------- */
  const and = Math.max;
  const or = Math.min;
  const lim = (v, a, b) => Math.max(a - v, v - b);
  /** Distance to a line of points [[x, y]...], closed: below 0 inside. */
  const poly = (pts) => (x, y) => {
    let d = 1e9;
    let s = 1;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[j];
      const [ex, ey, wx, wy] = [bx - ax, by - ay, x - ax, y - ay];
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
      d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) s = -s;
    }
    return s * d;
  };
  /** Two lines in one: signed, and zero on both. */
  const both = (...l) => l.reduce((a, b) => (a * b) / (Math.abs(a) + Math.abs(b) + 1e-6));
  /** How far a point is from a stretch of line. */
  const seg = (x, y, z, a, b) => {
    const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const p = [x - a[0], y - a[1], z - a[2]];
    const t = clamp((p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2));
    return Math.hypot(p[0] - v[0] * t, p[1] - v[1] * t, p[2] - v[2] * t);
  };
  /** A line that goes to and fro: triangle waves. */
  const zig = (s, period, tall) => {
    const t = s / period - Math.floor(s / period);
    return tall * (Math.abs(t * 2 - 1) * 2 - 1);
  };
  /**
   * A plate over the body f: h thick (a number, or by place) where `where` is below 0.
   * p: {where, h, box, look, cell, round (how soft its rim), on (its bones; else it bends with the body)}
   */
  const plate = (parts, f, p) => ({
    parts,
    on: p.on,
    shape: (x, y, z, d) => {
      if (d > 0.14 || d < -0.12) return Math.max(d, 0.02);
      const h = typeof p.h === 'function' ? p.h(x, y, z) : p.h;
      return smax(smax(d - h, p.where(x, y, z), p.round ?? 0.008), -(d + 0.012), 0.002);
    },
    under: (X, y, z) => f(Math.abs(X), y, z) < -0.002,
    box: p.box,
    cell: p.cell || 0.0084,
    shade: 0.05,
    grip: 0.03,
    where: p.where,
    paint: say((q, L) => {
      p.look(q, L);
      // paint wears off at the rim, down to bright metal
      if (p.edge !== 0) {
        const e = clamp(1 + (p.where(q.x, q.y, q.z) + 0.004) / 0.008) * (p.edge ?? 1);
        if (e * (0.4 + fog(q.X, q.y, q.z, 90)) > 0.62) L.rough = Math.min(L.rough, 0.3);
      }
    }),
  });

  /* ---------------- heads ---------------- */
  /** The head as a distance: how far a point is outside the skull (without ears), centre `at`, k its scale. */
  function skull(head, k, at) {
    const [NA, NE] = [96, 64];
    const R = new Float32Array(NA * NE);
    const n = head.pos.length / 3;
    // the biggest piece of skin is the head itself; ears are pieces of their own
    const up = Int32Array.from({ length: n }, (_, i) => i);
    const top = (i) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
    const same = new Map();
    for (let i = 0; i < n; i++) {
      const key = [0, 1, 2].map((c) => Math.round(head.pos[i * 3 + c] * 2e4)).join();
      if (same.has(key)) up[top(i)] = top(same.get(key));
      else same.set(key, i);
    }
    for (let i = 0; i < head.idx.length; i += 3) {
      up[top(head.idx[i])] = top(head.idx[i + 1]);
      up[top(head.idx[i + 1])] = top(head.idx[i + 2]);
    }
    const count = {};
    for (let i = 0; i < n; i++) if (head.k[i] === 1) count[top(i)] = (count[top(i)] || 0) + 1;
    const main = +Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
    for (let i = 0; i < head.idx.length; i += 3) {
      const t = [0, 1, 2].map((j) => head.idx[i + j]);
      if (top(t[0]) !== main) continue;
      for (let a = 0; a <= 8; a++)
        for (let b = 0; b <= 8 - a; b++) {
          const w = [a / 8, b / 8, (8 - a - b) / 8];
          const [x, y, z] = [0, 1, 2].map(
            (c) => k * t.reduce((l, v, j) => l + head.pos[v * 3 + c] * w[j], 0),
          );
          const r = Math.hypot(x, y, z);
          const u = Math.floor(((Math.atan2(x, z) / Math.PI + 1) / 2) * NA) % NA;
          const e = Math.min(NE - 1, Math.floor((Math.asin(clamp(y / r, -1, 1)) / Math.PI + 0.5) * NE));
          R[e * NA + u] = Math.max(R[e * NA + u], r);
        }
    }
    for (let turn = 0; turn < 30; turn++) {
      const old = R.slice();
      let left = 0;
      for (let e = 0; e < NE; e++)
        for (let u = 0; u < NA; u++) {
          if (old[e * NA + u]) continue;
          let [s, c] = [0, 0];
          for (const [i, j] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const v = e + j < 0 || e + j >= NE ? 0 : old[(e + j) * NA + ((u + i + NA) % NA)];
            if (v) [s, c] = [s + v, c + 1];
          }
          if (c) R[e * NA + u] = s / c;
          else left++;
        }
      if (!left) break;
    }
    // the same without nose, brows and cheeks: what a helmet is made over
    let soft = R.slice();
    for (let n = 0; n < 14; n++) {
      const old = soft.slice();
      for (let e = 0; e < NE; e++)
        for (let u = 0; u < NA; u++) {
          const g = (i, j) => old[Math.min(NE - 1, Math.max(0, e + j)) * NA + ((u + i + NA) % NA)];
          soft[e * NA + u] = 0.4 * g(0, 0) + 0.15 * (g(1, 0) + g(-1, 0) + g(0, 1) + g(0, -1));
        }
    }
    const field = (R) => (X, Y, Z) => {
      const [x, y, z] = [X - at[0], Y - at[1], Z - at[2]];
      const r = Math.hypot(x, y, z) || 1e-6;
      const u = ((Math.atan2(x, z) / Math.PI + 1) / 2) * NA - 0.5;
      const e = clamp((Math.asin(clamp(y / r, -1, 1)) / Math.PI + 0.5) * NE - 0.5, 0, NE - 1.001);
      const [i, j] = [Math.floor(u), Math.floor(e)];
      const [a, b] = [u - i, e - j];
      const g = (p, q) => R[q * NA + ((p + NA) % NA)];
      return r - mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j + 1), g(i + 1, j + 1), a), b);
    };
    return Object.assign(field(R), { soft: field(soft) });
  }
  /** Something worn on the head: shape(u, v, w, d) in the head's own frame, d the distance to the skull. */
  const worn = (sk, at, s) => ({
    parts: [['egg', at, [0.09, 0.13, 0.11], { on: 'head' }], ...(s.parts || [])],
    on: s.on || { head: 1 },
    shape: (x, y, z) => {
      return s.shape(x, y - at[1], z - at[2], (s.soft ? sk.soft : sk)(x, y, z));
    },
    box: s.box || [[0.15], [at[1] - 0.17, at[1] + 0.22], [at[2] - 0.2, at[2] + 0.16]],
    cell: s.cell || 0.0055,
    shade: s.shade ?? 0.03,
    under: s.under,
    paint: say(s.look),
  });
  /** Where hair begins: below 0 where it grows. brow, side, nape: how high it starts there. */
  const hairline = (u, v, w, [brow, side, nape]) => {
    let b = mix(nape, side, step(-0.07, -0.01, w));
    b = mix(b, brow - 0.012 * step(0.03, 0.06, u), step(0.022, 0.062, w));
    // (a hollow for the ear)
    const ear = 0.03 - Math.hypot(w + 0.004, (v + 0.012) * 0.8);
    return Math.max(b - v, w < 0.03 ? ear : -1);
  };
  const strands = (u, v, w) =>
    at(grain(), 700 + u * 5200, 700 + (v + w) * 260) * 0.5 +
    at(cloud(), 500 + u * 2600 + w * 500, 500 + v * 420 + w * 300) * 0.5;

  /** Puts the head's own shape on the end of a sculpted one, all of it on the head bone; without what `hide` covers. */
  function join(S, head, k, at, hide) {
    const g = S.geo;
    const n0 = g.attributes.position.count;
    const add = { position: [], normal: [], color: [], aF: [], aS: [], skinIndex: [], skinWeight: [] };
    const bone = S.names.indexOf('head');
    const n = head.pos.length / 3;
    const gone = [];
    for (let i = 0; i < n; i++) {
      const p = [0, 1, 2].map((c) => head.pos[i * 3 + c] * k + at[c]);
      gone.push(!!hide && hide(Math.abs(p[0]), p[1], p[2]));
      add.position.push(...p);
      add.normal.push(head.nor[i * 3], head.nor[i * 3 + 1], head.nor[i * 3 + 2]);
      add.color.push(head.col[i * 3], head.col[i * 3 + 1], head.col[i * 3 + 2]);
      const kind = head.k[i];
      add.aF.push(kind === 3 ? 0.12 : kind === 2 ? 0.55 : 0.48, 1, 0, 0);
      add.aS.push(0, 0, kind === 3 ? KIND.eye : kind === 2 ? KIND.hair : KIND.skin, 1);
      add.skinIndex.push(bone, 0, 0, 0);
      add.skinWeight.push(1, 0, 0, 0);
    }
    for (const [name, list] of Object.entries(add)) {
      const a = g.attributes[name];
      const T = a.array.constructor;
      const all = new T(a.array.length + list.length);
      all.set(a.array);
      all.set(list, a.array.length);
      g.setAttribute(name, new THREE.BufferAttribute(all, a.itemSize));
    }
    const idx = Array.from(g.index.array);
    for (let i = 0; i < head.idx.length; i += 3) {
      const t = [0, 1, 2].map((j) => head.idx[i + j]);
      if (!t.every((v) => gone[v])) idx.push(...t.map((v) => n0 + v));
    }
    g.setIndex(idx.length && n0 + n > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
    g.userData.face = n0;
    return S;
  }
  /** The game's heroes face the other way: z turned over (and every triangle with it). */
  function turn(S) {
    const g = S.geo;
    for (const k of ['position', 'normal']) {
      const a = g.attributes[k].array;
      for (let i = 2; i < a.length; i += 3) a[i] = -a[i];
    }
    const I = g.index.array;
    for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
    for (const b of Object.values(S.spec)) b.p = [b.p[0], b.p[1], -b.p[2]];
    return S;
  }

  /** A hero: o = {sw, hip, m, ...flesh, look(q, L, F), plates(F, tools), head, wear(sk, at)}. */
  function hero(o) {
    const F = frame(o);
    const parts = flesh(o, F);
    const f = SCULPT.solid({ parts });
    const plates = (o.plates ? o.plates(F, o) : []).map((p) => plate(parts, f, p));
    const at = o.headAt || [0, 1.697, 0.012];
    const k = o.headSize || 0.83;
    const head = window.HEAD(o.head);
    const sk = skull(head, k, at);
    const worns = (o.wear ? o.wear(sk, at) : []).map((w) => ({ hides: w.hides, ...worn(sk, at, w) }));
    const skinny = folds(F, o.folds);
    const cut = (x, y, z) => (x > 0.3 ? F.onArm(x, y, z)[1] - 0.562 : -1);
    const paintBody = say((q, L) => o.look(q, L, F));
    const within = ([[x1], [y0, y1], [z0, z1]], x, y, z) =>
      x < x1 - 0.012 && y > y0 + 0.012 && y < y1 - 0.012 && z > z0 + 0.012 && z < z1 - 0.012;
    const under = (X, y, z) =>
      plates.some((p) => within(p.box, Math.abs(X), y, z) && p.where(Math.abs(X), y, z) < -0.013);
    const tip = F.arm(0, 0.76);
    const main = {
      parts,
      shape: (x, y, z, d) => Math.max(skinny(x, y, z, d), cut(x, y, z)),
      box: [[0.6], [-0.02, 1.62], [-0.26, 0.28]],
      cell: o.cell || 0.0112,
      shade: 0.07,
      grip: 0.028,
      under,
      paint: paintBody,
    };
    // (fingers want finer cells than a back does)
    const hands = {
      ...main,
      shape: (x, y, z, d) => (x < 0.3 ? 0.1 : Math.max(d, -cut(x, y, z))),
      box: [[tip[0] + 0.03], [tip[1] - 0.02, 1.02], [-0.09, 0.1]],
      cell: o.handCell || 0.005,
      grip: 0.016,
    };
    const S = SCULPT.shape({
      bones: F.bones,
      solids: [main, hands, ...plates, ...worns],
      bits: o.bits && o.bits(F, f),
    });
    const hiders = worns.filter((w) => w.hides);
    join(
      S,
      head,
      k,
      at,
      hiders.length ? (x, y, z) => hiders.some((w) => w.hides(x, y - at[1], z - at[2])) : null,
    );
    return turn(S);
  }

  return {
    hero,
    frame,
    plate,
    say,
    turn,
    KIND,
    poly,
    zig,
    both,
    seg,
    lim,
    and,
    or,
    hairline,
    strands,
    far,
    fog,
    LEAN,
    C,
    step,
    mix,
    clamp,
    smax,
    smin,
  };
})();
