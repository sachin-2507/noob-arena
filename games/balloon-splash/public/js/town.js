/* The town and all that stands about: streets, the square with its fountain, the quay and its boats, and every bench,
   stall, bale and boulder of MAP. Each is drawn exactly where map.js makes it solid. */

const TOWNSCAPE = (() => {
  const { LOW, C, Batch, vm, mat, props: P } = REAL;
  const H = HOUSES;
  const { lathe, posy, face, plain, iron, timber, trimM, shadeOf, FLOWERS } = H;
  const PI = Math.PI;
  const rnd = REAL.rng(515);
  const root = new THREE.Group();
  scene.add(root);

  /* ---------------- one batch for each part of the map ---------------- */
  /* What is behind you is not drawn, and the small things (f) only near by. */
  const parts = new Map();
  const CELL = LOW ? 98 : 56; // big squares: fewer things to draw; small: fewer corners
  const part = (x, z) => {
    const s = CELL;
    const [i, j] = [Math.floor((x + 98) / s), Math.floor((z + 98) / s)];
    const k = `${i},${j}`;
    if (!parts.has(k))
      parts.set(k, { b: new Batch(), f: new Batch(), x: (i + 0.5) * s - 98, z: (j + 0.5) * s - 98 });
    return parts.get(k);
  };
  const at2 = (x, y, z, ry, fn) => {
    const { b, f } = part(x, z);
    b.at(x, y, z, ry);
    f.at(x, y, z, ry);
    fn(b, f);
    b.pop();
    f.pop();
  };

  /* ---------------- streets and squares ---------------- */
  const GRANITE = '#a7a195';
  {
    const road = vm('asphalt', { macro: 0.22 });
    const slabs = vm('pavement', { macro: 0.2, tile: 2.1 });
    const setts = vm('setts', { macro: 0.25 });
    const turf = vm('turf', { macro: 0.25, matte: true });
    const kerb = vm('concrete', { macro: 0.2, tile: 1.6 });
    const flat = (m, x0, z0, x1, z1, y, color) => {
      const b = part((x0 + x1) / 2, (z0 + z1) / 2).b;
      b.quad(m, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color);
    };
    const edge = (x0, z0, x1, z1, y0, y1, w = 0.2) => {
      // kerb stones, each a little different
      const L = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(L / (LOW ? 4 : 1.1)));
      const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, z] = [lerp(x0, x1, t), lerp(z0, z1, t)];
        const v = 0.86 + rnd() * 0.26;
        const l = L / n - (LOW ? 0 : 0.016);
        part(x, z).b.box(
          kerb,
          x,
          (y0 + y1) / 2,
          z,
          along ? l : w,
          y1 - y0,
          along ? w : l,
          shadeOf(GRANITE, v),
          'y',
        );
      }
    };
    const xs = [];
    for (const s of STREETS) xs.push(s - ROAD, s + ROAD);
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 9; j++) {
        const [x0, x1, z0, z1] = [xs[i], xs[i + 1], xs[j], xs[j + 1]];
        if (i % 2 === 0 || j % 2 === 0) {
          flat(road, x0, z0, x1, z1, 0, '#c9c4bb');
          continue;
        }
        const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        const k = 0.2;
        const [bi, bj] = [Math.round((cx - TOWN.x) / 30), Math.round((cz - TOWN.z) / 30)];
        const plaza = !bi && !bj;
        edge(x0 + k / 2, z0, x0 + k / 2, z1, -0.1, KERB + 0.004);
        edge(x1 - k / 2, z0, x1 - k / 2, z1, -0.1, KERB + 0.004);
        edge(x0 + k, z0 + k / 2, x1 - k, z0 + k / 2, -0.1, KERB + 0.004);
        edge(x0 + k, z1 - k / 2, x1 - k, z1 - k / 2, -0.1, KERB + 0.004);
        const r = 9.8;
        const [a, c, d, e] = [cx - r, cx + r, cz - r, cz + r];
        flat(slabs, x0 + k, z0 + k, x1 - k, d, KERB, '#c3c6c4');
        flat(slabs, x0 + k, e, x1 - k, z1 - k, KERB, '#c3c6c4');
        flat(slabs, x0 + k, d, a, e, KERB, '#c3c6c4');
        flat(slabs, c, d, x1 - k, e, KERB, '#c3c6c4');
        const green = (bi === -1 && bj === -1) || (bi === 0 && bj === -1);
        flat(green ? turf : setts, a, d, c, e, KERB, plaza ? '#efe5d3' : '#d8cfc0');
        if (plaza) {
          // pale bands: a ring round the fountain and paths out to the sides
          const pale = vm('stone', { macro: 0.2, tile: 1.4 });
          const b = part(cx, cz).b;
          const ring = (r0, r1, n) => {
            for (let q = 0; q < n; q++) {
              const [u, v] = [(q / n) * PI * 2, ((q + 1) / n) * PI * 2];
              const pt = (r2, w) => [cx + Math.sin(w) * r2, KERB + 0.008, cz + Math.cos(w) * r2];
              face(b, pale, [pt(r0, u), pt(r1, u), pt(r1, v), pt(r0, v)], null, '#cfc2aa');
            }
          };
          ring(3.4, 3.9, 48);
          ring(6.6, 6.95, 64);
          for (let q = 0; q < 8; q++) {
            const w = (q / 8) * PI * 2;
            b.at(cx, KERB + 0.008, cz, w);
            const L = q % 2 ? 9.1 : 9.8;
            b.quad(pale, [-0.2, 0, L], [0.2, 0, L], [0.2, 0, 3.9], [-0.2, 0, 3.9], '#cfc2aa');
            b.pop();
          }
        }
        if (bi === -1 && bj === -1) {
          const g = mat('gravel', { vc: true, matte: true, macro: 0.2 });
          flat(g, cx - 1.3, d, cx + 1.3, e, KERB + 0.01, '#e2d2b4');
          flat(g, a, cz - 1.3, c, cz + 1.3, KERB + 0.014, '#e2d2b4');
          const b = part(cx, cz).b;
          const pts = [];
          for (let q = 0; q < 28; q++)
            pts.push([
              cx + Math.sin((q / 28) * 6.2832) * 4.6,
              KERB + 0.018,
              cz + Math.cos((q / 28) * 6.2832) * 4.6,
            ]);
          face(b, g, pts, null, '#e2d2b4');
        } else if (green) flat(setts, cx - 5.4, d, cx + 5.4, e, KERB + 0.012, '#d8cfc0');
      }
    // the outer streets end in a flush edge of stone against the grass
    const [lo, hi] = [xs[0], xs[9]];
    edge(lo - 0.1, lo - 0.2, lo - 0.1, hi + 0.2, -0.3, 0.015);
    edge(lo, lo - 0.1, hi, lo - 0.1, -0.3, 0.015);
    edge(hi + 0.1, lo - 0.2, hi + 0.1, -2, -0.3, 0.015);
    edge(lo, hi + 0.1, -2, hi + 0.1, -0.3, 0.015);
    // the promenade along the water: slabs, a strip of setts, the great stones of the quay
    const q = QUAY;
    edge(hi + 0.1, -2, hi + 0.1, hi + 0.2, -0.1, KERB + 0.004);
    edge(-2, hi + 0.1, hi + 0.2, hi + 0.1, -0.1, KERB + 0.004);
    edge(hi + 0.2, -1.9, q, -1.9, -0.6, KERB + 0.01);
    edge(-1.9, hi + 0.2, -1.9, q, -0.6, KERB + 0.01);
    edge(-1.8, q - 0.1, 10, q - 0.1, -1.4, KERB + 0.01);
    edge(q - 0.1, -1.8, q - 0.1, 10, -1.4, KERB + 0.01);
    for (let a = -1.8; a < q - 1; a += 8.1) {
      const e = Math.min(a + 8.1, q - 1);
      flat(slabs, Math.max(a, hi + 0.2), -1.8, Math.max(e, hi + 0.2), 28, KERB, '#c6c8c4');
      flat(slabs, a, hi + 0.2, e, 36.5, KERB, '#c6c8c4');
      flat(setts, a, 36.5, e, 38, KERB, '#cfc4b2');
      flat(slabs, a, 38, e, q - 0.2, KERB, '#c6c8c4');
    }
    flat(slabs, hi + 0.2, 28, q - 0.2, hi + 0.2, KERB, '#c6c8c4');
    flat(slabs, q - 1.1, -1.8, q - 0.2, q - 0.2, KERB, '#c6c8c4');
    const big = vm('stone', { macro: 0.3, tile: 2.1 });
    const stones = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.round(L / 1.9);
      const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const [x, z] = [lerp(x0, x1, t), lerp(z0, z1, t)];
        const l = L / n - 0.02;
        const c = shadeOf('#c2b8a4', 0.85 + rnd() * 0.25);
        part(x, z).b.box(trimM(), x, -0.02, z, along ? l : 0.85, 0.3, along ? 0.85 : l, c, 'y');
      }
    };
    stones(10, q - 0.38, q + 0.04, q - 0.38);
    stones(q - 0.38, 10, q - 0.38, q - 0.8);
    // the wall under them, dark and green below the water
    const wallQ = (a, b, y0, y1, c) => {
      for (let t = a; t < b; t += 8) {
        const e = Math.min(b, t + 8);
        part(t, q).b.quad(big, [t, y0, q], [e, y0, q], [e, y1, q], [t, y1, q], c);
        part(q, t).b.quad(big, [q, y0, e], [q, y0, t], [q, y1, t], [q, y1, e], c);
      }
    };
    wallQ(9, q, -0.62, -0.16, '#b5aa95');
    wallQ(9, q, -6, -0.62, '#59604a');
    // painted lines: the middle of the wider streets, crossings by the square
    const dash = '#cfcabd';
    for (const s of [STREETS[1], STREETS[3]])
      for (let t = -90; t < 24; t += 4) {
        if (STREETS.some((w) => Math.abs(t - w) < 4.6)) continue;
        REAL.line(part(s, t).b, s, 0.006, t, 0.13, 2, 0, dash);
        REAL.line(part(t, s).b, t, 0.006, s, 0.13, 2, PI / 2, dash);
      }
    for (const [x, z, ry] of [
      [-35, -20, 0],
      [-5, -20, 0],
      [-20, -35, PI / 2],
      [-20, -5, PI / 2],
      [25, -20, 0],
      [-20, 25, PI / 2],
      [25, 10, 0],
      [10, 25, PI / 2],
    ])
      for (let i = -3; i < 4; i++) {
        const o = i * 0.82;
        REAL.line(part(x, z).b, ry ? x : x + o, 0.007, ry ? z + o : z, 0.44, 2.6, ry, '#d6d1c4');
      }
    // drains by the kerbs, iron covers
    for (const [x, z] of [
      [-37.9, -30],
      [-7.9, -44],
      [-67.9, -14],
      [22.1, -30],
      [-44, -7.9],
      [-14, -37.9],
      [4, 22.1],
      [-74, -67.9],
    ]) {
      const b = part(x, z).f;
      b.box(plain({ rough: 1 }), x, 0.004, z, 0.5, 0.01, 0.34, '#0c0c0c', 'y');
      for (let i = -3; i < 4; i++) b.box(iron(), x + i * 0.07, 0.012, z, 0.028, 0.012, 0.34, '#4a4c4d', 'y');
    }
    for (const [x, z] of [
      [-35.8, -47],
      [-4.2, -12],
      [-52, -65.8],
      [12, -4],
      [-65, 9],
      [30, 33],
    ]) {
      const y = paved(x, z) === 2 ? KERB : 0;
      part(x, z).f.cyl(vm('metalPlate', { macro: 0.2 }), x, y + 0.004, z, 0.34, 0.34, 0.014, '#6f6c66', 20);
    }
  }

  /* ---------------- houses, stairs, walls, cars ---------------- */
  for (const h of MAP.houses) {
    const { b, f } = part(h.x, h.z);
    H.build(b, f, h);
  }
  for (const s of MAP.stairs) {
    const turn = { e: PI / 2, w: -PI / 2, n: PI, s: 0 }[s.way]; // drawn climbing towards +z
    at2(s.x, s.y, s.z, turn, (b, f) => {
      const stone = vm('stone', { macro: 0.25, tile: 1.5 });
      const n = Math.max(3, Math.round(s.up / 0.17));
      const [r, t] = [s.up / n, s.run / n];
      for (let i = 0; i < n; i++) {
        const top = (i + 0.5) * r;
        const v = 0.9 + ((i * 7) % 5) * 0.04;
        b.box(
          trimM(),
          0,
          top - 0.05,
          (i + 0.5) * t - 0.02,
          s.wide,
          0.1,
          t + 0.04,
          shadeOf('#c7bda9', v),
          'y',
        );
        b.box(stone, 0, (top - 0.1 - 1) / 2, (i + 0.5) * t, s.wide - 0.06, top + 0.9, t, '#b9ad97', 'yY');
      }
      b.box(
        stone,
        0,
        (s.up - 0.1 - 1) / 2,
        s.run + s.landing / 2,
        s.wide - 0.04,
        s.up + 0.9,
        s.landing,
        '#b9ad97',
        'yY',
      );
      b.box(trimM(), 0, s.up - 0.05, s.run + s.landing / 2, s.wide, 0.1, s.landing, '#cdc3b0', 'y');
      // an iron rail on the side away from the house
      const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
      const free = [1, -1].filter((k) => {
        const [lx, lz] = [k * (s.wide / 2 + 0.4), s.run * 0.6];
        return groundAt(s.x + lx * cs + lz * sn, s.z - lx * sn + lz * cs, s.y + 30) < s.y + s.up * 0.8;
      });
      for (const k of free) {
        const x = k * (s.wide / 2 - 0.06);
        const c = '#25292b';
        const [p, q, e] = [
          [x, r * 0.5, t * 0.5],
          [x, s.up, s.run],
          [x, s.up, s.run + s.landing - 0.05],
        ];
        const up = (v, h) => [v[0], v[1] + h, v[2]];
        b.bar(iron(), up(p, 0.92), up(q, 0.92), 0.025, c, 6);
        b.bar(iron(), up(q, 0.92), up(e, 0.92), 0.025, c, 6);
        for (let i = 0; i <= n; i += 2)
          f.bar(iron(), [x, r * (i + 0.3), t * i], [x, r * i + 0.92, t * i], 0.012, c, 5);
        f.bar(iron(), e, up(e, 0.92), 0.02, c, 5);
      }
    });
  }
  for (const w of MAP.walls) {
    const [x, z] = [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2];
    const along = w.x1 - w.x0 > w.z1 - w.z0;
    const [L, t] = along ? [w.x1 - w.x0, w.z1 - w.z0] : [w.z1 - w.z0, w.x1 - w.x0];
    at2(x, 0, z, along ? 0 : PI / 2, (b, f) => {
      const M = vm('stone', { macro: 0.35, tile: 1.4 });
      const c = w.kind === 'ruin' ? '#a99f8a' : '#b3a992';
      b.box(M, 0, (w.y - 0.6 + w.top - 0.12) / 2, 0, L, w.top - 0.12 - w.y + 0.6, t - 0.04, c, 'y');
      // rough stones along the top, set on edge
      const n = Math.round(L / (LOW ? 0.7 : 0.36));
      for (let i = 0; i < n; i++) {
        const k = REAL.hash(i, Math.round(x * 3 + z));
        const s = 0.24 + k * 0.1;
        (LOW ? b : f).geo(
          vm('rock', { macro: 0.2 }),
          REAL.rock(1 + (i % 4), 6),
          shadeOf('#b3a992', 0.75 + k * 0.4),
          ((i + 0.5) / n - 0.5) * L,
          w.top - 0.2,
          (k - 0.5) * 0.05,
          k * 6,
          0,
          0,
          new THREE.Vector3(s * 1.5, s * 0.9, (t / 0.36) * 0.34),
        );
      }
      if (!LOW) b.box(M, 0, w.top - 0.09, 0, L, 0.08, t - 0.12, c, 'y');
    });
  }
  for (const c of MAP.cars) CARS.add(part(c.x, c.z).b, c.kind, c.x, c.y, c.z, c.ry, { color: c.color });

  /* ---------------- small things ---------------- */
  const HAY = () => vm('straw', { macro: 0.2 });
  Object.assign(REAL.RECIPES, {
    straw: {
      tile: 0.9,
      rough: 0.92,
      bump: 2.2,
      px(o, x, y) {
        const n = REAL.noise;
        const a = n.at(n.streak(), (x + (y >> 3) * 3) * 2, y);
        const c = n.at(n.streak(), y * 2 + 60, x + 40);
        const g = n.at(n.grain(), x, y);
        const v = 0.42 + Math.max(a, c * 0.92) * 0.62 + (g - 0.5) * 0.5;
        o.r = 0.79 * v;
        o.g = 0.65 * v;
        o.b = 0.4 * v;
        o.h = Math.max(a, c) * 0.7 + g * 0.3;
      },
    },
  });
  const POT = () => plain({ rough: 0.86 });
  const potG = () =>
    REAL.shape('pot', () =>
      lathe([
        [0, 0],
        [0.62, 0],
        [0.86, 0.8],
        [0.98, 0.82],
        [1, 1],
        [0.88, 1],
        [0.8, 0.86],
        [0, 0.86],
      ]),
    );
  const shrub = (b, x, y, z, r, color = '#ffffff', n = LOW ? 14 : 34) => {
    const m = REAL.leafMat('broad', { sway: 0.02 });
    for (let i = 0; i < n; i++) {
      const [a, e] = [rnd() * 6.28, Math.acos(1 - 1.7 * rnd())];
      const d = [Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e)];
      const p = [x + d[0] * r * 0.6, y + d[1] * r * 0.6, z + d[2] * r * 0.6];
      const s = r * (0.62 + rnd() * 0.3);
      const q = rnd() * 6.28;
      const u = [Math.cos(a) * Math.cos(q), Math.sin(q), -Math.sin(a) * Math.cos(q)];
      const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      const at = (i2, j) => [0, 1, 2].map((k) => p[k] + (u[k] * i2 + v[k] * j) * s + d[k] * s * 0.12);
      const t = 0.6 + d[1] * 0.3 + rnd() * 0.3;
      const c = C(color);
      b.quad(m, at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), new THREE.Color(c.r * t, c.g * t, c.b * t));
    }
  };
  const barrel = (b, f, x, z, s = 1, color = '#8b6442') => {
    const g = REAL.shape('barrel', () =>
      lathe([
        [0, 0],
        [0.24, 0],
        [0.29, 0.16],
        [0.325, 0.45],
        [0.29, 0.76],
        [0.24, 0.92],
        [0.215, 0.92],
        [0.21, 0.87],
        [0, 0.87],
      ]),
    );
    b.geo(vm('planks', { tile: 0.5, macro: 0.15 }), g, color, x, 0, z, x, 0, 0, s);
    for (const [y, r] of [
      [0.1, 0.276],
      [0.26, 0.312],
      [0.66, 0.312],
      [0.82, 0.276],
    ])
      f.cyl(iron(), x, y * s, z, r * s, r * s, 0.045 * s, '#4d4a46', 18);
  };
  const parasol = (b, f, h, r, cloth, y0 = 0) => {
    const F = vm('fabric', { side: true, tile: 0.8 });
    b.cyl(timber(), 0, y0 + h / 2, 0, 0.026, 0.022, h, '#cdbb9a', 8);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const [a, e] = [(i / n) * PI * 2, ((i + 1) / n) * PI * 2];
      const c = i % 2 && cloth[1] ? cloth[1] : cloth[0];
      const p = (w, q, y) => [Math.sin(w) * q, y0 + y, Math.cos(w) * q];
      // (the cloth sags a little between the ribs)
      const m = (a + e) / 2;
      face(
        b,
        F,
        [p(a, r, h - 0.36), p(m, r * 0.955, h - 0.4), p(m, r * 0.5, h - 0.15), p(a, r * 0.52, h - 0.13)],
        null,
        c,
      );
      face(
        b,
        F,
        [p(m, r * 0.955, h - 0.4), p(e, r, h - 0.36), p(e, r * 0.52, h - 0.13), p(m, r * 0.5, h - 0.15)],
        null,
        c,
      );
      face(b, F, [p(a, r * 0.52, h - 0.13), p(m, r * 0.5, h - 0.15), [0, y0 + h + 0.02, 0]], null, c);
      face(b, F, [p(m, r * 0.5, h - 0.15), p(e, r * 0.52, h - 0.13), [0, y0 + h + 0.02, 0]], null, c);
      face(
        b,
        F,
        [
          p(a, r, h - 0.36 - 0.17),
          p(m, r * 0.955, h - 0.4 - 0.19),
          p(m, r * 0.955, h - 0.4),
          p(a, r, h - 0.36),
        ],
        null,
        c,
      );
      face(
        b,
        F,
        [
          p(m, r * 0.955, h - 0.4 - 0.19),
          p(e, r, h - 0.36 - 0.17),
          p(e, r, h - 0.36),
          p(m, r * 0.955, h - 0.4),
        ],
        null,
        c,
      );
      f.bar(timber(), p(a, 0.04, h - 0.02), p(a, r, h - 0.37), 0.008, '#b8a47e', 4);
    }
    b.ball(timber(), 0, y0 + h + 0.05, 0, 0.04, '#cdbb9a', 8);
  };
  const chair = (f, x, z, ry, color) => {
    f.at(x, 0, z, ry);
    const I = iron();
    for (const [a, c] of [
      [-0.17, -0.16],
      [0.17, -0.16],
      [-0.17, 0.17],
      [0.17, 0.17],
    ])
      f.bar(I, [a * 1.12, 0, c * 1.15], [a, c < 0 ? 0.86 : 0.45, c], 0.011, '#2b2e30', 5);
    for (let i = 0; i < 5; i++) f.box(timber(), 0, 0.455, -0.16 + i * 0.082, 0.4, 0.02, 0.066, color);
    for (let i = 0; i < 3; i++) f.box(timber(), 0, 0.62 + i * 0.1, -0.17, 0.37, 0.07, 0.018, color);
    f.pop();
  };
  const bale = (b, x, y, z, ry) => {
    b.at(x, y, z, ry);
    b.box(HAY(), 0, 0.23, 0, 0.98, 0.45, 0.5, shadeOf('#ffffff', 0.92 + rnd() * 0.16));
    for (const s of [-0.22, 0.22]) {
      b.box(plain({ rough: 0.9 }), s, 0.23, 0, 0.018, 0.462, 0.512, '#b5552f');
    }
    b.pop();
  };
  const PARASOLS = [
    ['#e8e0cd', '#b4483a'],
    ['#e9e2d2', '#4f7a63'],
    ['#ede3cc', '#d19a45'],
    ['#ebe4d6', '#35606b'],
  ];
  const DRAW = {
    pots(b, f, p) {
      for (const [x, z, s, k] of [
        [-0.3, 0, 0.21, 0],
        [0.12, 0.08, 0.16, 1],
        [0.36, -0.06, 0.13, 2],
      ]) {
        b.geo(
          POT(),
          potG(),
          shadeOf('#a8623f', 0.9 + k * 0.1),
          x,
          0,
          z,
          0,
          0,
          0,
          new THREE.Vector3(s, s * 1.7, s),
        );
        if (k) posy(b, x, s * 1.4, z, s * 2.8, s * 2.6, FLOWERS[(Math.round(p.x) & 3) + (k & 1)]);
        else shrub(b, x, s * 1.7 + 0.24, z, 0.4);
      }
    },
    planter(b, f, p) {
      b.box(vm('stone', { macro: 0.2, tile: 1.1 }), 0, 0.25, 0, 1.76, 0.5, 0.56, '#bdb29c', 'yY');
      for (const s of [-1, 1]) {
        b.box(trimM(), 0, 0.53, s * 0.24, 1.84, 0.09, 0.14, '#cdc3b0');
        b.box(trimM(), s * 0.86, 0.53, 0, 0.14, 0.09, 0.4, '#cdc3b0');
      }
      b.box(mat('dirt', { vc: true }), 0, 0.47, 0, 1.6, 0.02, 0.4, '#5a4636', 'y');
      for (let i = 0; i < 5; i++)
        posy(
          b,
          -0.64 + i * 0.32,
          0.46,
          (i % 2) * 0.1 - 0.05,
          0.5,
          0.42,
          FLOWERS[(i + Math.abs(Math.round(p.z))) % 5],
          0.45,
        );
    },
    crates(b, f) {
      P.crate(b, -0.24, 0, 0, 0.12, 0.78, '#a98a5e', 0.62);
      P.crate(b, 0.42, 0, 0.08, -0.2, 0.5, '#9c7d54', 0.5);
      P.crate(b, -0.2, 0.62, -0.04, -0.1, 0.56, '#b3946a', 0.56);
      // cabbages in the open one
      for (let i = 0; i < 5; i++)
        f.ball(
          plain({ rough: 0.8 }),
          0.32 + (i % 3) * 0.11,
          0.52,
          (i > 2 ? 0.12 : 0) + 0.02,
          0.08,
          '#7f9a55',
          8,
        );
    },
    bin: (b) => P.bin(b, 0, 0, 0, '#3a4a40'),
    barrels(b, f) {
      barrel(b, f, -0.32, 0, 1);
      barrel(b, f, 0.36, 0.03, 0.92, '#7a573a');
    },
    bench: (b) => P.bench(b, 0, 0, 0, 0, '#8d6a48'),
    washing(b, f, p) {
      // a line across the lane with the week's wash on it
      const y = 4.6;
      const h = p.span / 2;
      f.bar(plain({ rough: 0.9 }), [0, y, -h], [0, y - 0.12, 0], 0.009, '#d6d0c2', 4);
      f.bar(plain({ rough: 0.9 }), [0, y - 0.12, 0], [0, y, h], 0.009, '#d6d0c2', 4);
      const F = vm('fabric', { side: true, tile: 0.6 });
      const list = ['#efece4', '#c9d3d8', '#e4b8a8', '#efece4', '#8fa58f', '#d8c9a8'];
      let z = -h + 0.4;
      for (let i = 0; z < h - 0.7; i++) {
        const w = 0.42 + REAL.hash(i, 4) * 0.36;
        const l = 0.6 + REAL.hash(i, 5) * 0.5;
        const top = y - 0.12 + Math.abs(z + w / 2) * 0.055;
        for (let k = 0; k < 4; k++) {
          const [u, v] = [k / 4, (k + 1) / 4];
          const o = (t, d) => Math.sin(t * 7 + i) * 0.05 * d;
          b.quad(
            F,
            [o(u, 1), top - l, z + u * w],
            [o(v, 1), top - l, z + v * w],
            [o(v, 0.2), top, z + v * w],
            [o(u, 0.2), top, z + u * w],
            list[i % 6],
          );
        }
        z += w + 0.09;
      }
    },
    well(b, f) {
      const M = vm('stone', { macro: 0.25, tile: 1.1 });
      b.geo(
        M,
        REAL.shape('well', () =>
          lathe([
            [0.72, 0],
            [0.7, 0.74],
            [0.78, 0.76],
            [0.79, 0.86],
            [0.53, 0.86],
            [0.53, 0],
          ]),
        ),
        '#b9ae98',
      );
      b.cyl(plain({ rough: 0.1 }), 0, 0.3, 0, 0.53, 0.53, 0.02, '#10181a', 18);
      for (const s of [-0.62, 0.62]) b.box(timber(), s, 1.3, 0, 0.1, 1.2, 0.1, '#6d4c34');
      b.cyl(timber(), 0, 1.55, 0, 0.07, 0.07, 1.2, '#7c5a3e', 10, 0, PI / 2);
      for (const k of [1, -1])
        b.quad(
          H.tiles(),
          [-0.85 * k, 1.78, 0.6 * k],
          [0.85 * k, 1.78, 0.6 * k],
          [0.85 * k, 2.2, 0],
          [-0.85 * k, 2.2, 0],
          '#ffffff',
          [0, 0, 1.06, 0.46],
        );
      f.bar(plain({ rough: 0.9 }), [0.1, 1.5, 0], [0.1, 0.98, 0], 0.012, '#b7a582', 5);
      f.cyl(vm('planks', { tile: 0.4 }), 0.1, 0.9, 0, 0.1, 0.13, 0.22, '#8b6442', 12);
    },
    cafe(b, f, p) {
      b.cyl(plain({ rough: 0.4 }), 0, 0.76, 0, 0.36, 0.36, 0.03, '#ded8ca', 20);
      f.cyl(iron(), 0, 0.38, 0, 0.03, 0.025, 0.74, '#2b2e30', 8);
      f.cyl(iron(), 0, 0.02, 0, 0.24, 0.2, 0.04, '#2b2e30', 14);
      const c = ['#7a4a30', '#4b6350', '#8a7a5a'][Math.abs(Math.round(p.x)) % 3];
      chair(f, -0.62, 0.04, PI / 2, c);
      chair(f, 0.62, -0.03, -PI / 2, c);
      // two cups, a carafe
      f.cyl(plain({ rough: 0.25 }), -0.14, 0.8, 0.1, 0.03, 0.038, 0.05, '#f2efe8', 10);
      f.cyl(plain({ rough: 0.25 }), 0.17, 0.8, -0.08, 0.03, 0.038, 0.05, '#f2efe8', 10);
      f.cyl(plain({ rough: 0.08 }), 0.02, 0.86, -0.12, 0.045, 0.025, 0.17, '#7d9a92', 10);
      parasol(b, f, 2.45, 1.35, PARASOLS[Math.abs(Math.round(p.z)) % 4]);
    },
    hall(b, f, p) {
      const wood = vm('planks', { macro: 0.15, tile: 1.1 });
      const M = vm('stone', { macro: 0.2, tile: 1.3 });
      for (const [x, z] of p.posts) {
        const [u, v] = [x - p.x, z - p.z];
        b.box(M, u, 0.3, v, 0.5, 0.6, 0.5, '#a89d88', 'y');
        b.box(M, u, p.h / 2, v, 0.38, p.h, 0.38, '#c4b89f', 'yY');
        b.box(trimM(), u, p.h - 0.35, v, 0.54, 0.16, 0.54, '#cdc3b0');
        const s = Math.sign(-v);
        if (Math.abs(v) > 1) b.bar(wood, [u, p.h - 0.9, v], [u, p.h - 0.02, v + s * 0.9], 0.07, '#5d4330', 4);
      }
      shelterRoof(b, f, p, H.tiles(), wood);
      // the beams overhead
      for (let i = 0; i < 4; i++)
        b.box(wood, -p.w / 2 + 0.5 + ((p.w - 1) * i) / 3, p.h - 0.02, 0, 0.2, 0.26, p.d - 0.6, '#5d4330');
      for (const s of [-1, 1])
        b.box(wood, 0, p.h - 0.06, s * (p.d / 2 - 0.5), p.w - 0.4, 0.24, 0.22, '#5d4330');
      for (const [x, z] of [
        [-4, 0],
        [0, 0],
        [4, 0],
      ]) {
        f.bar(plain({ rough: 0.8 }), [x, p.h, z], [x, p.h - 0.9, z], 0.008, '#222222', 4);
        f.geo(
          iron(),
          REAL.shape('shade', () =>
            lathe([
              [0.02, 0.2],
              [0.07, 0.16],
              [0.24, 0],
            ]),
          ),
          '#3f5a4c',
          x,
          p.h - 1.05,
          z,
        );
      }
    },
    bandstand(b, f, p) {
      const g = (r, y0, y1, m, c) => {
        const pts = [];
        for (let i = 0; i < 8; i++) {
          const a = ((i + 0.5) / 8) * PI * 2;
          pts.push([Math.sin(a) * r, Math.cos(a) * r]);
        }
        pts.forEach(([x, z], i) => {
          const [u, v] = pts[(i + 1) % 8];
          b.quad(m, [x, y0, z], [u, y0, v], [u, y1, v], [x, y1, z], c);
        });
        face(
          b,
          m,
          pts.map(([x, z]) => [x, y1, z]),
          null,
          c,
        );
      };
      g(3.5, 0, 0.18, vm('stone', { macro: 0.2, tile: 1.4 }), '#b9ae98');
      g(3.2, 0.18, 0.36, vm('planks', { macro: 0.12 }), '#a58a68');
      for (const [x, z] of p.posts) {
        const [u, v] = [x - p.x, z - p.z];
        b.cyl(iron(), u, 0.36 + (p.h - 0.36) / 2, v, 0.07, 0.055, p.h - 0.36, '#2f4a40', 10);
        b.cyl(iron(), u, 0.5, v, 0.11, 0.09, 0.28, '#2f4a40', 10);
        f.ball(iron(), u, p.h - 0.4, v, 0.1, '#2f4a40', 10);
        for (const [dx, dz] of [
          [-Math.sign(u), 0],
          [0, -Math.sign(v)],
        ])
          f.bar(iron(), [u, p.h - 0.7, v], [u + dx * 0.6, p.h - 0.06, v + dz * 0.6], 0.02, '#2f4a40', 5);
      }
      const e = p.w / 2 - 0.5;
      // a low iron rail on three sides
      for (const [a, c] of [
        [
          [-e, -e],
          [e, -e],
        ],
        [
          [-e, -e],
          [-e, e],
        ],
        [
          [e, -e],
          [e, e],
        ],
      ]) {
        const L = 2 * e;
        for (const y of [0.52, 1.1]) f.bar(iron(), [a[0], y, a[1]], [c[0], y, c[1]], 0.018, '#2f4a40', 5);
        for (let i = 1; i < 26; i++) {
          const [x, z] = [lerp(a[0], c[0], i / 26), lerp(a[1], c[1], i / 26)];
          if (Math.abs(i / 26 - 0.5) * L < 0.8) continue;
          f.box(iron(), x, 0.81, z, 0.014, 0.56, 0.014, '#2f4a40', 'yY');
        }
      }
      shelterRoof(b, f, p, vm('steel', { rough: 0.6, metal: 0.4 }), vm('planks', { tile: 1 }), '#6f9486');
      b.ball(iron(), 0, p.h + (p.w / 2 + 0.4) * p.pitch + 0.28, 0, 0.13, '#b08d45', 12);
    },
    stall(b, f, p) {
      const W = vm('planks', { macro: 0.15, tile: 0.8 });
      b.box(W, 0, 0.4, 0, 2.5, 0.8, 0.9, '#8a6a49', 'yY');
      b.box(W, 0, 0.82, 0, 2.6, 0.05, 1.08, '#a5845c');
      const F = vm('fabric', { side: true, tile: 0.6 });
      const cloth = ['#4f7a63', '#a8483c', '#c79a4c'][p.goods % 3];
      for (let i = 0; i < 9; i++) {
        const [u, v] = [-1.3 + i * 0.289, -1.3 + (i + 1) * 0.289];
        const o = (i2) => 0.55 + (i2 % 2) * 0.025;
        b.quad(
          F,
          [u, 0.42, o(i)],
          [v, 0.42, o(i + 1)],
          [v, 0.85, 0.545],
          [u, 0.85, 0.545],
          i % 2 ? '#e9e2d0' : cloth,
        );
      }
      // boxes of fruit, tipped towards whoever is buying
      const G = [
        ['#c2321f', 0.05],
        ['#d98a24', 0.055],
        ['#8c9f3a', 0.05],
        ['#6b2438', 0.04],
        ['#d9b13a', 0.05],
        ['#7c9a4a', 0.075],
        ['#b5452c', 0.06],
      ];
      for (let i = 0; i < 4; i++) {
        const [c, r] = G[(p.goods * 3 + i * 2) % 7];
        f.at(-0.95 + i * 0.63, 0.9, 0.08, 0, 0.24);
        f.box(W, 0, 0, 0, 0.56, 0.02, 0.8, '#b3946a');
        for (const s of [-1, 1]) {
          f.box(W, s * 0.28, 0.05, 0, 0.02, 0.12, 0.8, '#b3946a');
          f.box(W, 0, 0.05, s * 0.4, 0.58, 0.12, 0.02, '#b3946a');
        }
        const n = Math.floor(0.5 / (r * 2));
        for (let a = 0; a < n; a++)
          for (let e = 0; e < Math.floor(0.74 / (r * 2)); e++) {
            const k = rnd();
            f.ball(
              plain({ rough: 0.45 }),
              -0.25 + r + a * r * 2 + (k - 0.5) * 0.02,
              0.05 + k * 0.03,
              -0.36 + r + e * r * 2,
              r,
              shadeOf(c, 0.8 + k * 0.4),
              LOW ? 5 : 7,
            );
          }
        f.pop();
      }
      f.box(plain({ rough: 0.8 }), 1.02, 1.06, -0.36, 0.34, 0.24, 0.02, '#23302a');
      f.box(iron(), -1.05, 0.95, -0.34, 0.28, 0.18, 0.24, '#a3a7a6');
      f.cyl(iron(), -1.05, 1.07, -0.34, 0.17, 0.14, 0.03, '#c9cccb', 14);
    },
    hedge(b, f, p) {
      const L = p.len;
      b.box(plain({ rough: 1 }), 0, 0.44, 0, L - 0.16, 0.84, 0.6, '#1d2a16', 'y');
      const m = REAL.leafMat('broad', { sway: 0.008 });
      const n = Math.round(L * (LOW ? 16 : 44));
      for (let i = 0; i < n; i++) {
        const x = (rnd() - 0.5) * L;
        const k = rnd();
        const s = 0.2 + rnd() * 0.12;
        const [ny, nz] = k < 0.36 ? [1, 0] : [0.25, k < 0.68 ? 1 : -1];
        const [y, z] = k < 0.36 ? [0.93, (rnd() - 0.5) * 0.7] : [0.1 + rnd() * 0.8, nz * 0.39];
        const a = rnd() * 6.28;
        const [c, d] = [Math.cos(a) * s, Math.sin(a) * s];
        const v = 0.5 + rnd() * 0.55;
        const pt = (u, w) =>
          k < 0.36
            ? [x + u, y + (rnd() - 0.5) * 0.08, z - w]
            : [x + u * nz, y + w, z + (rnd() - 0.3) * 0.08 * nz];
        void ny;
        b.quad(
          m,
          pt(-c + d, -d - c),
          pt(c + d, d - c),
          pt(c - d, d + c),
          pt(-c - d, -d + c),
          new THREE.Color(v * 0.8, v, v * 0.7),
        );
      }
    },
    kiosk(b, f, p) {
      // a round-shouldered green news stand
      const M = plain({ rough: 0.45 });
      const g = '#2f4a3d';
      const s = 1.05;
      b.box(M, 0, 0.55, 0, s * 2, 1.1, s * 2, g, 'yY');
      b.box(vm('stone', { tile: 1.2 }), 0, 0.08, 0, s * 2 + 0.1, 0.16, s * 2 + 0.1, '#a39a88', 'y');
      for (const a of [-1, 1])
        for (const c of [-1, 1]) b.box(M, a * (s - 0.06), 1.65, c * (s - 0.06), 0.12, 1.1, 0.12, g, 'yY');
      b.box(plain({ rough: 0.15, metal: 0.2 }), 0, 1.65, 0, s * 1.9, 1.1, s * 1.9, '#20272a', 'yYZ');
      b.box(M, 0, 1.12, s + 0.12, s * 2, 0.06, 0.4, '#8a6a49');
      const papers = ['#b9483c', '#e6dfd0', '#d6a43f', '#56706e', '#efe9dc', '#7a3a4a', '#d9d2c2'];
      for (let i = 0; i < 6; i++)
        f.box(
          plain({ rough: 0.7 }),
          -0.82 + i * 0.33,
          1.17,
          s + 0.13,
          0.27,
          0.05,
          0.3,
          papers[(i + Math.abs(Math.round(p.x))) % 7],
        );
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 6; i++) {
          for (const q of [-1, 1]) {
            f.at(q * (s + 0.02), 0, 0, (q * PI) / 2);
            f.box(
              plain({ rough: 0.5 }),
              -0.75 + i * 0.3,
              0.42 + k * 0.42,
              0,
              0.25,
              0.34,
              0.02,
              papers[(i * 3 + k + (q > 0 ? 2 : 0)) % 7],
            );
            f.pop();
          }
        }
      const R = s + 0.28;
      b.box(M, 0, 2.26, 0, R * 2, 0.14, R * 2, '#3b5a4a');
      b.box(H.signM(), 0, 2.26, R + 0.012, 1.7, 0.13, 0.01, '#ffffff', 'xXyYz');
      const roofC = '#5d7d70';
      const top = [0, 2.72, 0];
      const e = [
        [-R, 2.33, R],
        [R, 2.33, R],
        [R, 2.33, -R],
        [-R, 2.33, -R],
      ];
      for (let i = 0; i < 4; i++)
        face(b, vm('steel', { rough: 0.6, metal: 0.4 }), [e[i], e[(i + 1) % 4], top], null, roofC);
      b.ball(M, 0, 2.76, 0, 0.09, '#b08d45', 10);
      REAL.awning(b, 0, 2.18, s, s * 2, '#8f2f2a');
    },
    barrier(b) {
      // bales of straw put across the street for the day
      for (const x of [-0.5, 0.5]) bale(b, x, 0, 0, 0);
      bale(b, 0.06, 0.45, 0, 0.05);
      bale(b, -0.92, 0.45, 0.02, PI / 2 + 0.1);
    },
    cones(b) {
      for (const [x, z] of [
        [0, 0],
        [0.7, 0.5],
        [-0.5, 0.8],
      ])
        P.cone(b, x, 0, z);
    },
    lamp(b, f) {
      const I = iron();
      const c = '#23302b';
      b.geo(
        I,
        REAL.shape('lamppost', () =>
          lathe(
            [
              [0.2, 0],
              [0.2, 0.1],
              [0.14, 0.16],
              [0.12, 0.6],
              [0.15, 0.66],
              [0.09, 0.74],
              [0.055, 1.1],
              [0.045, 3.2],
              [0.07, 3.26],
              [0.04, 3.34],
              [0.04, 3.6],
              [0, 3.6],
            ],
            12,
          ),
        ),
        c,
      );
      b.bar(I, [-0.36, 3.3, 0], [0.36, 3.3, 0], 0.02, c, 6);
      // a six-sided lantern on top
      b.geo(
        plain({ rough: 0.12, env: 1.4 }),
        REAL.shape('lampglass', () => new THREE.CylinderGeometry(0.2, 0.12, 0.44, 6)),
        '#e3dabd',
        0,
        3.86,
        0,
      );
      b.geo(
        I,
        REAL.shape('lamphat', () => new THREE.CylinderGeometry(0.03, 0.25, 0.2, 6)),
        c,
        0,
        4.18,
        0,
      );
      b.cyl(I, 0, 3.62, 0, 0.15, 0.13, 0.05, c, 6);
      b.ball(I, 0, 4.32, 0, 0.045, c, 8);
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) / 6) * PI * 2 - PI / 6;
        f.bar(
          I,
          [Math.sin(a) * 0.125, 3.64, Math.cos(a) * 0.125],
          [Math.sin(a) * 0.205, 4.08, Math.cos(a) * 0.205],
          0.01,
          c,
          4,
        );
      }
    },
    hydrant: (b) => P.hydrant(b, 0, 0, 0, '#a5301f'),
    nets(b, f) {
      const N = vm('fabric', { side: true, tile: 0.35, macro: 0.3 });
      b.geo(N, REAL.rock(3, 14), '#4d6b62', 0, -0.05, 0, 0, 0, 0, new THREE.Vector3(1.5, 0.85, 1.1));
      b.geo(N, REAL.rock(2, 12), '#5d7a6c', 0.35, 0.02, 0.2, 2, 0, 0, new THREE.Vector3(0.9, 0.7, 0.8));
      for (let i = 0; i < 9; i++)
        f.ball(
          plain({ rough: 0.6 }),
          Math.cos(i * 2.4) * 0.5,
          0.36 - (i % 3) * 0.09,
          Math.sin(i * 2.4) * 0.42,
          0.065,
          i % 3 ? '#c9572f' : '#e2dccb',
          9,
        );
    },
    sunshade: (b, f, p) => parasol(b, f, 2.3, 1.3, PARASOLS[p.c]),
    towel(b, f, p) {
      const F = vm('fabric', { tile: 0.5, side: true });
      const c = PARASOLS[p.c];
      const [cs, sn] = [Math.cos(p.ry), Math.sin(p.ry)];
      const y = (x, z) =>
        terrainH(p.x + x * cs + z * sn, p.z - x * sn + z * cs) - p.y + 0.035 + 0.012 * Math.sin(z * 9);
      for (let i = 0; i < 10; i++) {
        const [u, v] = [-0.9 + i * 0.18, -0.9 + (i + 1) * 0.18];
        b.quad(
          F,
          [-0.42, y(-0.42, v), v],
          [0.42, y(0.42, v), v],
          [0.42, y(0.42, u), u],
          [-0.42, y(-0.42, u), u],
          c[(i >> 1) % 2],
        );
      }
      // a pair of flip-flops, a bottle of sun cream
      f.box(plain({ rough: 0.7 }), 0.62, y(0.62, 0.5) + 0.01, 0.5, 0.09, 0.025, 0.24, c[1]);
      f.box(plain({ rough: 0.7 }), 0.76, y(0.76, 0.46) + 0.01, 0.46, 0.09, 0.025, 0.24, c[1]);
      f.cyl(plain({ rough: 0.4 }), -0.6, y(-0.6, -0.5) + 0.07, -0.5, 0.035, 0.03, 0.16, '#d98a34', 10);
    },
    guard(b, f) {
      const W = timber();
      const c = '#e6e0d2';
      for (const a of [-1, 1])
        for (const e of [-1, 1]) b.bar(W, [a * 0.62, 0, e * 0.62], [a * 0.42, 1.45, e * 0.42], 0.045, c, 6);
      b.box(vm('planks', { tile: 0.7 }), 0, 1.45, 0, 1.1, 0.07, 1.05, c);
      b.box(vm('planks', { tile: 0.7 }), 0, 1.98, -0.42, 1, 0.7, 0.06, '#b4483a');
      for (const a of [-1, 1]) b.box(W, a * 0.48, 1.72, 0.05, 0.07, 0.06, 0.9, c);
      for (let i = 0; i < 4; i++)
        b.bar(
          W,
          [-0.4, 0.3 + i * 0.32, 0.58 - i * 0.045],
          [0.4, 0.3 + i * 0.32, 0.58 - i * 0.045],
          0.026,
          c,
          6,
        );
      f.geo(
        plain({ rough: 0.5 }),
        REAL.shape('ring', () => new THREE.TorusGeometry(0.24, 0.07, 10, 24)),
        '#d5492f',
        0.56,
        1.06,
        0.1,
        PI / 2,
      );
    },
    canoes(b, f) {
      for (const z of [-1.1, 1.1]) {
        for (const x of [-0.62, 0.62]) b.box(timber(), x, 0.6, z, 0.09, 1.2, 0.09, '#6d4c34');
        for (const y of [0.42, 0.96]) b.box(timber(), 0, y, z, 1.4, 0.07, 0.09, '#6d4c34');
      }
      hull(b, f, 0, 0.62, 0, 0, { len: 3.3, wid: 0.72, deep: 0.3, color: '#a8402c', flip: 1 });
      hull(b, f, 0, 1.16, 0, 0, { len: 3.3, wid: 0.72, deep: 0.3, color: '#3c6a60', flip: 1 });
    },
    volley(b, f) {
      for (const z of [-4.6, 4.6]) b.cyl(timber(), 0, 1.2, z, 0.05, 0.05, 2.5, '#a98a5e', 8);
      const I = plain({ rough: 0.9 });
      for (let i = 0; i <= 10; i++) f.box(I, 0, 1.55 + i * 0.08, 0, 0.008, 0.008, 9.2, '#ded8c8');
      for (let i = 0; i <= 90; i += LOW ? 2 : 1)
        f.box(I, 0, 1.95, -4.6 + (i / 90) * 9.2, 0.008, 0.8, 0.008, '#ded8c8');
      b.box(vm('fabric', { tile: 0.5 }), 0, 2.36, 0, 0.03, 0.08, 9.2, '#e8e2d2');
      b.ball(plain({ rough: 0.5 }), 3.2, 0.14, 1.6, 0.12, '#e9dfc4', 14);
    },
    tent(b, f, p) {
      const F = vm('fabric', { side: true, tile: 0.8, macro: 0.15 });
      const c = ['#b39a6a', '#6f7f5c', '#a86a48'][p.c];
      const n = 6;
      for (const s of [1, -1])
        for (let i = 0; i < n; i++) {
          const [u, v] = [-1.15 + (i / n) * 2.3, -1.15 + ((i + 1) / n) * 2.3];
          const sag = (t, k) => Math.sin(((t + 1.15) / 2.3) * PI) * -0.07 * k;
          face(
            b,
            F,
            [
              [1.05 * s, 0, u],
              [1.05 * s, 0, v],
              [0.5 * s, 0.68 + sag(v, 0.7), v],
              [0.5 * s, 0.68 + sag(u, 0.7), u],
            ],
            null,
            c,
          );
          face(
            b,
            F,
            [
              [0.5 * s, 0.68 + sag(u, 0.7), u],
              [0.5 * s, 0.68 + sag(v, 0.7), v],
              [0, 1.32 + sag(v, 1), v],
              [0, 1.32 + sag(u, 1), u],
            ],
            null,
            c,
          );
        }
      face(
        b,
        F,
        [
          [-1.05, 0, -1.1],
          [1.05, 0, -1.1],
          [0, 1.28, -1.12],
        ],
        null,
        shadeOf(c, 0.8),
      );
      face(
        b,
        plain({ rough: 1, side: true }),
        [
          [-0.98, 0, 1.02],
          [0.98, 0, 1.02],
          [0, 1.24, 1.02],
        ],
        null,
        '#17130f',
      );
      // the flaps, tied back
      for (const s of [1, -1])
        face(
          b,
          F,
          [
            [1.05 * s, 0, 1.12],
            [0.62 * s, 0, 1.25],
            [0.02 * s, 1.28, 1.13],
          ],
          null,
          shadeOf(c, 1.12),
        );
      for (const z of [-1, 1])
        f.bar(plain({ rough: 0.9 }), [0, 1.3, z * 1.14], [0, 0, z * 2.1], 0.01, '#d6cfba', 4);
      b.bar(timber(), [0, 0, 1.13], [0, 1.36, 1.13], 0.02, '#8a6a49', 6);
    },
    fire(b) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * PI * 2;
        b.geo(
          vm('rock'),
          REAL.rock(1 + (i % 4), 8),
          '#a39c90',
          Math.sin(a) * 0.52,
          -0.05,
          Math.cos(a) * 0.52,
          a * 3,
          0,
          0,
          0.3,
        );
      }
      b.cyl(plain({ rough: 1 }), 0, 0.03, 0, 0.46, 0.4, 0.05, '#2b2724', 14);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257;
        b.bar(
          vm('bark', { local: true }),
          [Math.sin(a) * 0.4, 0.05, Math.cos(a) * 0.4],
          [Math.sin(a) * -0.05, 0.34, Math.cos(a) * -0.05],
          0.05,
          '#54433a',
          7,
        );
      }
    },
    log(b) {
      b.cyl(vm('bark', { local: true, macro: 0.1 }), 0, 0.2, 0, 0.21, 0.19, 1.7, '#8a7460', 14, 0, PI / 2);
      for (const s of [-1, 1])
        b.cyl(vm('wood', { tile: 0.5 }), s * 0.851, 0.2, 0, 0.17, 0.17, 0.01, '#c9a878', 14, 0, PI / 2);
    },
    bale(b) {
      b.cyl(HAY(), 0, 0.72, 0, 0.75, 0.75, 1.36, '#ffffff', LOW ? 16 : 28, 0, PI / 2);
      for (let i = 0; i < 5; i++)
        b.cyl(
          plain({ rough: 0.9 }),
          -0.5 + i * 0.25,
          0.72,
          0,
          0.756,
          0.756,
          0.012,
          '#d8d2bd',
          LOW ? 16 : 28,
          0,
          PI / 2,
        );
    },
    cart(b, f) {
      const W = vm('planks', { macro: 0.15, tile: 0.9 });
      const wheel = (x, z) => {
        b.geo(
          timber(),
          REAL.shape('rim', () => new THREE.TorusGeometry(0.42, 0.045, 8, 26)),
          '#6d4c34',
          x,
          0.46,
          z,
          PI / 2,
        );
        b.cyl(timber(), x, 0.46, z, 0.08, 0.08, 0.16, '#5a3d2a', 10, 0, PI / 2);
        for (let i = 0; i < 5; i++) {
          f.at(x, 0.46, z, 0, (i / 5) * PI);
          f.box(timber(), 0, 0, 0, 0.035, 0.84, 0.045, '#7c5a3e');
          f.pop();
        }
      };
      for (const s of [-1, 1]) {
        wheel(s * 0.76, 0);
        b.box(W, s * 0.62, 0.86, 0, 0.05, 0.36, 2, '#8a6a49');
        b.bar(timber(), [s * 0.4, 0.62, 0.9], [s * 0.34, 0.3, 1.62], 0.035, '#6d4c34', 6);
      }
      b.box(W, 0, 0.66, 0, 1.3, 0.06, 2, '#8a6a49');
      for (const s of [-1, 1]) b.box(W, 0, 0.86, s, 1.24, 0.36, 0.05, '#8a6a49');
      b.geo(HAY(), REAL.rock(2, 14), '#ffffff', 0, 0.62, 0, 0, 0, 0, new THREE.Vector3(1.25, 0.72, 1.85));
    },
    logs(b) {
      for (const [y, z] of [
        [0.2, -0.46],
        [0.2, 0],
        [0.2, 0.46],
        [0.58, -0.23],
        [0.58, 0.23],
        [0.94, 0],
      ]) {
        const o = (rnd() - 0.5) * 0.24;
        b.cyl(
          vm('bark', { local: true, macro: 0.1 }),
          o,
          y,
          z,
          0.215,
          0.2,
          3.1,
          shadeOf('#8a7460', 0.85 + rnd() * 0.3),
          12,
          0,
          PI / 2,
        );
        for (const s of [-1, 1])
          b.cyl(vm('wood', { tile: 0.5 }), o + s * 1.553, y, z, 0.185, 0.185, 0.01, '#c9a878', 12, 0, PI / 2);
      }
    },
    table(b) {
      const W = vm('planks', { macro: 0.12, tile: 0.8 });
      for (let i = 0; i < 5; i++) b.box(W, 0, 0.74, -0.32 + i * 0.16, 1.7, 0.045, 0.145, '#a08058');
      for (const s of [-1, 1]) {
        for (let i = 0; i < 2; i++) b.box(W, 0, 0.44, s * (0.62 + i * 0.15), 1.7, 0.045, 0.135, '#a08058');
        b.bar(timber(), [s * 0.62, 0, 0.72], [s * 0.62, 0.74, 0.24], 0.04, '#7c5f42', 4);
        b.bar(timber(), [s * 0.62, 0, -0.72], [s * 0.62, 0.74, -0.24], 0.04, '#7c5f42', 4);
        b.box(timber(), s * 0.62, 0.41, 0, 0.06, 0.08, 1.5, '#7c5f42');
      }
    },
    boulder(b, f, p) {
      b.geo(
        vm('rock', { macro: 0.3 }),
        REAL.rock(1 + (Math.abs(Math.round(p.x)) % 6)),
        '#b9b2a4',
        0,
        -0.12,
        0,
        p.x,
        0,
        0,
        new THREE.Vector3(p.s * 1.75, p.s * 1.25, p.s * 1.75),
      );
      for (let i = 0; i < 4; i++)
        f.geo(
          vm('rock', { macro: 0.3 }),
          REAL.rock(1 + i, 8),
          '#a9a294',
          Math.cos(i * 1.9) * p.s * 1.2,
          -0.05,
          Math.sin(i * 1.9) * p.s * 1.2,
          i,
          0,
          0,
          0.24 + i * 0.08,
        );
    },
    pad: () => {},
  };
  function shelterRoof(b, f, p, M, wood, color = '#fff2e2') {
    const [hw, hd] = [p.w / 2 + 0.4, p.d / 2 + 0.4];
    const y = p.h + 0.1;
    const m = Math.min(hw, hd);
    const rise = m * p.pitch;
    const r = hw - m;
    const [a, e] = [
      [-r, y + rise, 0],
      [r, y + rise, 0],
    ];
    const cor = [
      [-hw, y, hd],
      [hw, y, hd],
      [hw, y, -hd],
      [-hw, y, -hd],
    ];
    const k = Math.hypot(1, p.pitch) / 1.6;
    const sides =
      r > 0.1
        ? [
            [cor[0], cor[1], e, a],
            [cor[1], cor[2], e],
            [cor[2], cor[3], a, e],
            [cor[3], cor[0], a],
          ]
        : cor.map((c, i) => [c, cor[(i + 1) % 4], a]);
    sides.forEach((pts, i) => {
      const L = i % 2 ? hd * 2 : hw * 2;
      const uv =
        pts.length === 3
          ? [
              [0, 0],
              [L / 1.6, 0],
              [L / 3.2, m * k],
            ]
          : [
              [0, 0],
              [L / 1.6, 0],
              [(L - m) / 1.6, m * k],
              [m / 1.6, m * k],
            ];
      face(b, M, pts, uv, color);
      // and from below
      face(b, wood, pts.map((v) => [v[0], v[1] - 0.12, v[2]]).reverse(), null, '#6a4a34');
      const [A, B2] = pts;
      b.bar(wood, [A[0], y - 0.06, A[2]], [B2[0], y - 0.06, B2[2]], 0.075, '#5d4330', 4);
      b.bar(
        H.plain({ rough: 0.9 }),
        pts[0],
        pts[pts.length - 1],
        0.1,
        color === '#fff2e2' ? '#a55c3c' : color,
        6,
      );
    });
    if (r > 0.1) b.bar(H.plain({ rough: 0.9 }), a, e, 0.12, '#a55c3c', 6);
  }
  /** A boat's hull lofted from ribs, pointed at +z; its rim is at y. flip: upside down. */
  function hull(b, f, x, y, z, ry, { len, wid, deep, color, inside = '#8a6a49', flip = 0, stern = 0 }) {
    b.at(x, y, z, ry, 0, flip ? PI : 0);
    const N = 14;
    const K = 8;
    const M = plain({ rough: 0.35, side: true });
    const rib = (i) => {
      const t = (i / N) * 2 - 1;
      const w = (wid / 2) * (t > 0 ? 1 - t ** 2.4 : 1 - Math.abs(t) ** 2.8 * (1 - stern)) + 0.012;
      const lift = 0.16 * deep * 2 * Math.abs(t) ** 2.5;
      const dp = deep * (1 - 0.55 * Math.abs(t) ** 4);
      return Array.from({ length: K + 1 }, (_, k) => {
        const a = (k / K) * PI;
        return [
          Math.cos(a) * w * (0.72 + 0.28 * Math.sin(a) ** 0.6),
          lift - Math.sin(a) ** 0.62 * dp,
          (t * len) / 2 + (t > 0 ? 0.1 * Math.cos(a) ** 2 * len * 0.1 : 0),
        ];
      });
    };
    const c = C(color);
    const white = C('#e4dfd2');
    for (let i = 0; i < N; i++) {
      const [p, q] = [rib(i), rib(i + 1)];
      for (let k = 0; k < K; k++) {
        const low = k > 1 && k < K - 2;
        face(b, M, [p[k], q[k], q[k + 1], p[k + 1]], null, low ? c : k === 1 || k === K - 2 ? c : white);
      }
      // the rim
      for (const k of [0, K]) b.bar(timber(), p[k], q[k], 0.03, inside, 5);
    }
    if (stern) {
      const r = rib(0);
      face(b, M, [...r].reverse(), null, c);
    }
    b.pop();
    void f;
    return rib;
  }
  for (const p of MAP.props) {
    const d = DRAW[p.kind];
    if (!d) throw new Error(`nothing to draw for a ${p.kind}`);
    at2(p.x, p.y, p.z, p.ry, (b, f) => d(b, f, p));
  }

  /* ---------------- slipways, piers, steps ---------------- */
  for (const d of MAP.decks) {
    const [x, z] = [(d.x0 + d.x1) / 2, (d.z0 + d.z1) / 2];
    const { b, f } = part(x, z);
    const W = vm('planks', { macro: 0.2, tile: 1.2 });
    const S2 = vm('stone', { macro: 0.3, tile: 1.6 });
    if (d.kind === 'slip') {
      const way = d.way === 'x';
      const h = (px, pz) => KERB - (way ? px - d.x0 : pz - d.z0) * d.s;
      const corner = (px, pz) => [px, h(px, pz) + 0.004, pz];
      const n = 7;
      for (let i = 0; i < n; i++) {
        const [u, v] = [i / n, (i + 1) / n];
        const [xa, xb, za, zb] = way
          ? [lerp(d.x0, d.x1, u), lerp(d.x0, d.x1, v), d.z0, d.z1]
          : [d.x0, d.x1, lerp(d.z0, d.z1, u), lerp(d.z0, d.z1, v)];
        const c = shadeOf(u > 0.32 ? '#7d8066' : '#b5aa95', 1);
        b.quad(S2, corner(xa, zb), corner(xb, zb), corner(xb, za), corner(xa, za), c);
      }
      const dark = '#7d7a66';
      if (way) {
        face(b, S2, [[d.x0, -6, d.z1], [d.x1, -6, d.z1], corner(d.x1, d.z1), corner(d.x0, d.z1)], null, dark);
        face(b, S2, [[d.x0, -6, d.z0], [d.x0, -6, d.z1], corner(d.x0, d.z1), corner(d.x0, d.z0)], null, dark);
      } else {
        face(b, S2, [[d.x1, -6, d.z1], [d.x1, -6, d.z0], corner(d.x1, d.z0), corner(d.x1, d.z1)], null, dark);
        face(b, S2, [[d.x1, -6, d.z0], [d.x0, -6, d.z0], corner(d.x0, d.z0), corner(d.x1, d.z0)], null, dark);
      }
      continue;
    }
    const long = d.x1 - d.x0 > d.z1 - d.z0;
    const [L, w] = long ? [d.x1 - d.x0, d.z1 - d.z0] : [d.z1 - d.z0, d.x1 - d.x0];
    if (d.kind === 'pier') {
      const n = Math.round(L / (LOW ? 0.6 : 0.2));
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n - 0.5) * L;
        const k = REAL.hash(i, Math.round(d.x0));
        const c = shadeOf('#a08d76', 0.78 + k * 0.4);
        const [px, pz] = long ? [x + t, z] : [x, z + t];
        const l = L / n - 0.012;
        const q = part(px, pz).b;
        q.at(px, KERB - 0.025, pz, 0, 0, 0);
        q.box(W, 0, 0, 0, long ? l : w + k * 0.05, 0.05, long ? w + k * 0.05 : l, c);
        q.pop();
      }
      for (const s of [-1, 1]) {
        const o = s * (w / 2 - 0.16);
        b.box(
          W,
          long ? x : x + o,
          KERB - 0.14,
          long ? z + o : z,
          long ? L : 0.14,
          0.18,
          long ? 0.14 : L,
          '#6f5f4e',
        );
        for (let t = -L / 2 + 0.4; t < L / 2; t += 3.4) {
          const e = s * (w / 2 + 0.02);
          const [px, pz] = long ? [x + t, z + e] : [x + e, z + t];
          const top = KERB + (Math.round(t) % 3 ? 0.24 : 0.5);
          const q = part(px, pz);
          q.b.cyl(
            vm('bark', { local: true, macro: 0.2 }),
            px,
            (top - 5) / 2,
            pz,
            0.13,
            0.115,
            top + 5,
            '#7d6c5a',
            10,
          );
          q.b.cyl(timber(), px, top + 0.004, pz, 0.112, 0.112, 0.01, '#a3907a', 10);
          if (top > 0.5)
            q.f.geo(
              vm('fabric', { tile: 0.2 }),
              REAL.shape('coil', () => new THREE.TorusGeometry(0.145, 0.028, 7, 18)),
              '#c9b78e',
              px,
              KERB + 0.3,
              pz,
              0,
              PI / 2,
            );
        }
      }
    } else {
      // steps down into the water
      const n = 9;
      const dx = d.sx ? 1 : 0;
      const LL = dx ? d.x1 - d.x0 : d.z1 - d.z0;
      const ww = dx ? d.z1 - d.z0 : d.x1 - d.x0;
      const s = Math.abs(d.sx || d.sz);
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) * LL;
        const y = KERB - t * s;
        const c = shadeOf(y < WATER_Y + 0.1 ? '#5e5b48' : '#98866f', 0.9 + (i % 3) * 0.08);
        b.box(
          W,
          dx ? d.x0 + t : x,
          y - 0.03,
          dx ? z : d.z0 + t,
          dx ? LL / n + 0.04 : ww,
          0.06,
          dx ? ww : LL / n + 0.04,
          c,
        );
        b.box(
          W,
          dx ? d.x0 + t - LL / n / 2 : x,
          y - 0.14,
          dx ? z : d.z0 + t - LL / n / 2,
          dx ? 0.04 : ww - 0.1,
          0.24,
          dx ? ww - 0.1 : 0.04,
          '#6f5f4e',
        );
      }
      for (const q of [-1, 1]) {
        const o = q * (ww / 2 - 0.05);
        const A = dx ? [d.x0, KERB + 0.85, z + o] : [x + o, KERB + 0.85, d.z0];
        const B2 = dx ? [d.x1, KERB + 0.85 - LL * s, z + o] : [x + o, KERB + 0.85 - LL * s, d.z1];
        b.bar(iron(), A, B2, 0.026, '#c7ccca', 7);
        for (const t of [0.02, 0.45, 0.9]) {
          const m = A.map((v, i) => lerp(v, B2[i], t));
          f.bar(iron(), m, [m[0], m[1] - 0.86, m[2]], 0.02, '#c7ccca', 6);
        }
      }
    }
  }
  // iron rings and bollards along the quay
  for (let a = 13; a < 45; a += 5.3)
    for (const [x, z] of [
      [a, 45.35],
      [45.35, a],
    ]) {
      const { b } = part(x, z);
      b.geo(
        iron(),
        REAL.shape('bollard', () =>
          lathe(
            [
              [0.15, 0],
              [0.12, 0.05],
              [0.1, 0.26],
              [0.17, 0.33],
              [0.17, 0.39],
              [0.1, 0.44],
              [0, 0.45],
            ],
            14,
          ),
        ),
        '#26292b',
        x,
        KERB,
        z,
      );
    }

  /* ---------------- the edge of the map: a farm fence on land, floats on the water ---------------- */
  {
    const W = timber();
    const pole = (x, z) => part(x, z).f;
    for (const side of [0, 1, 2, 3])
      for (let t = -136.8; t < 136.8; t += 2.85) {
        const p = (u) =>
          side === 0 ? [u, -136.8] : side === 1 ? [-136.8, u] : side === 2 ? [u, 136.8] : [136.8, u];
        const [a, e] = [p(t), p(t + 2.85)];
        const dry = (q) => shoreD(q[0], q[1]) > 0.5;
        const [ya, ye] = [terrainH(...a), terrainH(...e)];
        if (dry(a) && dry(e)) {
          const f = pole(...a);
          f.box(W, a[0], ya + 0.45, a[1], 0.11, 1.3, 0.11, '#8a7a66', 'y');
          for (const y of [0.42, 0.82])
            f.bar(W, [a[0], ya + y, a[1]], [e[0], ye + y, e[1]], 0.036, '#94836d', 5);
        } else if (!dry(a)) {
          const f = pole(...a);
          f.ball(
            plain({ rough: 0.4 }),
            a[0],
            WATER_Y + 0.04,
            a[1],
            [0.17, 0.14, 0.17],
            Math.round(t / 2.85) % 2 ? '#d0532c' : '#e6e0d0',
            12,
          );
          if (!dry(e))
            f.bar(
              plain({ rough: 0.9 }),
              [a[0], WATER_Y + 0.01, a[1]],
              [e[0], WATER_Y + 0.01, e[1]],
              0.018,
              '#cfc7b2',
              4,
            );
        }
      }
  }

  /* ---------------- far off: villages on the shores ---------------- */
  {
    const b = new Batch();
    const M = vm('plaster', { macro: 0.2 });
    const T = plain({ rough: 0.9 });
    const r = REAL.rng(808);
    const cottage = (x, y, z, w, h, d, ry, c) => {
      b.at(x, y, z, ry);
      b.box(M, 0, h / 2 - 2, 0, w, h + 4, d, c, 'yY');
      const e = d / 2 + 0.4;
      for (const k of [1, -1]) {
        face(
          b,
          T,
          [
            [(-w / 2 - 0.3) * k, h, e * k],
            [(w / 2 + 0.3) * k, h, e * k],
            [(w / 2 + 0.3) * k, h + d * 0.27, 0],
            [(-w / 2 - 0.3) * k, h + d * 0.27, 0],
          ],
          null,
          '#a4593a',
        );
        face(
          b,
          M,
          [
            [(k * w) / 2, h, (k * d) / 2],
            [(k * w) / 2, h, (-k * d) / 2],
            [(k * w) / 2, h + d * 0.25, 0],
          ],
          null,
          c,
        );
        for (let i = 0; i < Math.floor(w / 2.6); i++)
          for (let s = 0; s < Math.floor(h / 3); s++)
            b.box(
              plain({ rough: 0.3 }),
              -w / 2 + 1.5 + i * 2.6,
              1.7 + s * 3,
              k * (d / 2 + 0.03),
              0.9,
              1.4,
              0.05,
              '#3a4448',
              'xXyY',
            );
      }
      b.pop();
    };
    const tints = ['#e8c794', '#dba27a', '#efe4cc', '#e3b79a', '#d9c39a', '#e9e2d2'];
    let homes = 0;
    for (const [cx, cz, n, spread] of [
      [330, 20, 26, 60],
      [20, 390, 30, 70],
      [610, 560, 34, 120],
      [760, 250, 20, 90],
      [240, 820, 22, 90],
      [-240, -60, 9, 70],
    ]) {
      let tower = null;
      for (let k = 0, got = 0; k < n * 40 && got < n; k++) {
        const a = r() * 6.28;
        const q = spread * r() ** 0.7;
        const [x, z] = [cx + Math.cos(a) * q, cz + Math.sin(a) * q];
        const s = FAR.shore(x, z);
        if (s < 5 || (s > 95 && cx > 0) || Math.max(Math.abs(x), Math.abs(z)) < 172) continue;
        const y = FAR.outside(x, z);
        if (y > 60) continue;
        got++;
        homes++;
        const w = 8 + r() * 8;
        cottage(
          x,
          y,
          z,
          w,
          5.5 + Math.floor(r() * 3) * 3,
          7 + r() * 3,
          r() < 0.5 ? r() * 0.4 : 1.57 + r() * 0.4,
          tints[got % 6],
        );
        if (!tower && got > n * 0.4) {
          tower = [x + 14, FAR.outside(x + 14, z), z];
          if (FAR.shore(tower[0], tower[2]) > 4) {
            b.at(...tower);
            b.box(M, 0, 10, 0, 5, 28, 5, '#d8cbb0', 'y');
            b.cyl(T, 0, 28, 0, 3.6, 0.05, 8, '#8d5038', 4, 0, 0, PI / 4);
            b.pop();
          }
        }
      }
    }
    void homes;
    const g = b.build({ cast: false, receive: false });
    g.children.forEach((m) => (m.frustumCulled = false));
    root.add(g);
  }

  /* ---------------- all of it into meshes ---------------- */
  const fine = [];
  for (const p of parts.values()) {
    root.add(REAL.knit(renderer, p.b.build()));
    const f = p.f.build({ cast: !LOW });
    if (!LOW) REAL.knit(renderer, f);
    root.add(f);
    fine.push({ f, x: p.x, z: p.z });
  }

  /* ---------------- boats that ride on the water ---------------- */
  const boats = MAP.boats.map((o, i) => {
    const b = new Batch();
    const y = WATER_Y;
    const F = vm('fabric', { tile: 0.8, macro: 0.2, side: true });
    if (o.kind === 'row') {
      hull(b, b, 0, 0.32, 0, 0, { len: o.len, wid: o.wid, deep: 0.55, color: o.color, stern: 0.72 });
      // a sheet tied over it against the rain
      cover(b, F, o, 0.36, 0.06, '#7d8a78');
      for (const s of [-1, 1])
        b.bar(timber(), [s * 0.3, 0.47, -1.2], [s * 0.42, 0.47, 1.1], 0.024, '#b3946a', 6);
    } else {
      const sail = o.kind === 'sail';
      const top = sail ? 0.74 : 0.62;
      hull(b, b, 0, top, 0, 0, { len: o.len, wid: o.wid, deep: sail ? 1.15 : 1, color: o.color, stern: 0.8 });
      cover(b, F, o, top + 0.02, sail ? 0.12 : 0.18, sail ? '#c9c0a8' : '#3f5f6d');
      if (sail) {
        const I = plain({ rough: 0.35, metal: 0.5 });
        b.cyl(I, 0, 5, 0, 0.055, 0.045, 9.4, '#c9ccc9', 10);
        b.bar(I, [0, 1.5, -0.05], [0, 1.55, -3.1], 0.045, '#c9ccc9', 8);
        // the sail, rolled up along the boom
        for (let k = 0; k < 7; k++)
          b.ball(F, 0, 1.68, -0.4 - k * 0.42, [0.13, 0.15 - (k % 2) * 0.02, 0.27], '#e6dfcd', 10);
        for (const [x, z] of [
          [0, 3.5],
          [0, -3.5],
          [1.12, 0],
          [-1.12, 0],
        ])
          b.bar(I, [x, top, z], [0, 9.5, 0], 0.008, '#b9bdbb', 4);
      } else {
        b.box(plain({ rough: 0.1, metal: 0.3 }), 0, top + 0.2, 0.5, 1.5, 0.3, 0.05, '#51626a');
        b.box(plain({ rough: 0.35 }), 0, top - 0.05, -2.55, 0.42, 0.62, 0.36, '#2d3134');
      }
    }
    const g = b.build();
    g.position.set(o.x, y, o.z);
    g.rotation.order = 'YXZ';
    g.rotation.y = o.ry;
    root.add(g);
    return { g, y, k: i * 1.7, light: o.kind === 'row' ? 1.6 : 1 };
  });
  function cover(b, F, o, y, ridge, color) {
    const N = 10;
    const w = (t) => (o.wid / 2) * (t > 0 ? 1 - t ** 2.4 : 1 - Math.abs(t) ** 2.8 * 0.22) + 0.03;
    const at = (i, s) => {
      const t = (i / N) * 2 - 1;
      const lift = 0.16 * 1.2 * Math.abs(t) ** 2.5;
      return s
        ? [s * w(t), y + lift, (t * o.len) / 2]
        : [0, y + lift * 0.6 + ridge + 0.02 * Math.sin(i * 2.2), (t * o.len) / 2];
    };
    for (let i = 0; i < N; i++) {
      face(b, F, [at(i, 1), at(i, 0), at(i + 1, 0), at(i + 1, 1)].reverse(), null, color);
      face(b, F, [at(i, 0), at(i, -1), at(i + 1, -1), at(i + 1, 0)].reverse(), null, color);
    }
  }

  /* ---------------- sails far out, gulls over the bay ---------------- */
  const yachts = [];
  {
    const F = vm('fabric', { side: true, tile: 2 });
    for (let i = 0; i < (LOW ? 5 : 11); i++) {
      const b = new Batch();
      hull(b, b, 0, 0.7, 0, 0, { len: 8, wid: 2.4, deep: 1, color: '#e4dfd2', stern: 0.8 });
      const c = i % 4 === 1 ? '#c26a44' : '#f1ece0';
      face(
        b,
        F,
        [
          [0, 1.4, -0.1],
          [0.5, 1.6, -3.4],
          [0, 10, 0],
        ],
        null,
        c,
      );
      face(
        b,
        F,
        [
          [0, 1.2, 3.7],
          [0.42, 1.5, 0.3],
          [0, 8.6, 0.1],
        ],
        null,
        c,
      );
      b.cyl(timber(), 0, 5.4, 0, 0.07, 0.05, 9.4, '#cbbfa2', 6);
      const g = b.build({ cast: false });
      const a = 0.5 + rnd() * 0.72;
      const r = 230 + rnd() * 420;
      g.position.set(Math.sin(a) * r + 30, WATER_Y, Math.cos(a) * r + 30);
      root.add(g);
      yachts.push({ g, a: rnd() * 6.28, x: g.position.x, z: g.position.z, s: 0.9 + rnd() });
    }
  }
  const gulls = [];
  {
    const m = REAL.patch(
      new THREE.MeshStandardMaterial({
        color: C('#e9e8e4'),
        roughness: 0.8,
        side: THREE.DoubleSide,
        vertexColors: true,
      }),
    );
    const wing = new THREE.BufferGeometry();
    wing.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 0, 0.12, 0.34, 0.05, 0.15, 0.66, 0, -0.06, 0.3, 0.05, -0.05, 0, 0, -0.12],
        3,
      ),
    );
    wing.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(
        [1, 1, 1, 0.8, 0.82, 0.86, 0.12, 0.12, 0.13, 0.78, 0.8, 0.84, 1, 1, 1],
        3,
      ),
    );
    wing.setIndex([0, 1, 4, 1, 3, 4, 1, 2, 3]);
    wing.computeVertexNormals();
    const left = wing.clone().scale(-1, 1, 1);
    const body = new THREE.SphereGeometry(1, 10, 7).scale(0.075, 0.07, 0.27);
    body.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(new Array(body.attributes.position.count * 3).fill(1), 3),
    );
    for (let i = 0; i < (LOW ? 5 : 10); i++) {
      const g = new THREE.Group();
      const [a, b] = [new THREE.Mesh(wing, m), new THREE.Mesh(left, m)];
      g.add(new THREE.Mesh(body, m), a, b);
      root.add(g);
      gulls.push({
        g,
        a,
        b,
        r: 14 + rnd() * 26,
        h: 13 + rnd() * 15,
        x: 30 + rnd() * 40,
        z: 30 + rnd() * 40,
        k: rnd() * 6.28,
        s: 0.22 + rnd() * 0.12,
      });
    }
  }

  /* ---------------- the fountain ---------------- */
  const spouts = [];
  {
    const g = new THREE.Group();
    g.position.copy(FTN);
    root.add(g);
    const dry = vm('stone', { macro: 0.4, tile: 1.7, rough: 0.8 });
    const wet = vm('stone', { macro: 0.4, tile: 1.7, rough: 0.34, env: 1.3 });
    const seg = LOW ? 28 : 56;
    const b = new Batch();
    b.geo(
      dry,
      lathe(
        [
          [2.72, 0.1],
          [2.72, 0.5],
          [2.76, 0.58],
          [2.84, 0.62],
          [3.04, 0.62],
          [3.1, 0.59],
          [3.11, 0.54],
          [3.05, 0.49],
          [2.97, 0.47],
          [2.95, 0.22],
          [3.01, 0.17],
          [3.1, 0.14],
          [3.12, 0],
        ],
        seg,
      ),
      '#c0b299',
    );
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2;
      b.at(Math.sin(a) * 2.98, 0.35, Math.cos(a) * 2.98, a);
      b.box(dry, 0, 0, 0, 0.32, 0.3, 0.12, '#b3a58c', 'yY');
      b.pop();
    }
    b.geo(
      wet,
      lathe(
        [
          [0.62, 0.1],
          [0.62, 0.7],
          [0.5, 0.78],
          [0.36, 0.86],
          [0.25, 1.1],
          [0.22, 1.36],
          [0.26, 1.54],
          [0.34, 1.64],
          [0.7, 1.8],
          [0.98, 1.96],
          [1.05, 2.06],
          [1.05, 2.12],
          [0.97, 2.12],
          [0.84, 2.04],
          [0.2, 1.98],
          [0.15, 2.2],
          [0.12, 2.42],
          [0.15, 2.54],
          [0.22, 2.62],
          [0.4, 2.72],
          [0.5, 2.84],
          [0.51, 2.9],
          [0.47, 2.91],
          [0.38, 2.86],
          [0.09, 2.82],
          [0, 2.82],
        ],
        seg,
      ),
      '#978b7a',
    );
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      b.ball(wet, Math.sin(a) * 0.54, 1.66, Math.cos(a) * 0.54, [0.12, 0.14, 0.12], '#8c8070', 8);
    }
    // on top: a bronze otter's fish, standing on its tail
    const bronze = plain({ rough: 0.35, metal: 0.85, env: 1.2 });
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const r = 0.05 + 0.1 * Math.sin(PI * (0.12 + t * 0.8));
      b.ball(
        bronze,
        Math.sin(t * 3.6) * 0.1,
        2.9 + t * 0.62,
        Math.cos(t * 3.6) * 0.06,
        [r, 0.075, r * 0.8],
        '#6c7a5c',
        12,
      );
    }
    b.geo(
      bronze,
      REAL.shape('fishtail', () => new THREE.ConeGeometry(0.16, 0.2, 4)),
      '#6c7a5c',
      0.03,
      2.9,
      0.05,
      0.4,
      0,
      PI,
    );
    g.add(b.build());
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.8, 40).rotateX(-PI / 2),
      mat('tiles', { color: '#7f9a94', tile: 0.8 }),
    );
    floor.position.y = 0.13;
    const water = REAL.water({ color: '#2f5456', waves: 1.5, rough: 0.05, env: 1.5 });
    water.transparent = true;
    water.opacity = 0.8;
    const disc = (r, y) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-PI / 2), water);
      m.position.y = y;
      m.receiveShadow = true;
      g.add(m);
    };
    floor.receiveShadow = true;
    g.add(floor);
    disc(2.76, 0.47);
    disc(0.97, 2.09);
    disc(0.46, 2.895);
    const NOISE = `float h( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float v( vec2 p, float w ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); float a = mod( i.x, w ), b = mod( i.x + 1.0, w );
  return mix( mix( h( vec2( a, i.y ) ), h( vec2( b, i.y ) ), f.x ), mix( h( vec2( a, i.y + 1.0 ) ), h( vec2( b, i.y + 1.0 ) ), f.x ), f.y ); }`;
    const falling = (rough) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { t: REAL.U.time },
        vertexShader: `varying vec2 q; varying vec3 n; void main() { q = uv; n = normalize( normalMatrix * normal );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
        fragmentShader: `varying vec2 q; varying vec3 n; uniform float t;
${NOISE}
void main() {
  float s = v( vec2( q.x * ${rough ? '6.0' : '70.0'}, q.y * ${rough ? '14.0' : '3.0'} + t * ${rough ? '9.0' : '4.6'} ), ${rough ? '6.0' : '70.0'} );
  float u = v( vec2( q.x * ${rough ? '3.0' : '28.0'}, q.y * ${rough ? '5.0' : '1.4'} + t * 3.1 ), ${rough ? '3.0' : '28.0'} );
  float a = smoothstep( ${rough ? '0.15, 0.75' : '0.42, 0.95'}, s * 0.6 + u * 0.5 );
  float edge = pow( clamp( 1.0 - abs( n.z ), 0.0, 1.0 ), 1.5 );
  a = a * ${rough ? '0.5' : '0.42'} + ${rough ? '0.1' : '0.06'} + edge * 0.12; a *= ${rough ? '1.0' : 'smoothstep( 0.0, 0.05, 1.0 - q.y ) * ( 0.55 + 0.45 * ( 1.0 - q.y ) )'};
  gl_FragColor = vec4( mix( vec3( 0.55, 0.66, 0.72 ), vec3( 1.15, 1.12, 1.05 ), s ), a );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
      });
    const [sheet, jet] = [falling(false), falling(true)];
    const curtain = (r, y0, y1, out) => {
      const pts = [];
      for (let i = 0; i <= 8; i++)
        pts.push(new THREE.Vector2(r + out * Math.sqrt(1 - i / 8), y0 + ((y1 - y0) * i) / 8));
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), sheet);
      m.renderOrder = 3;
      g.add(m);
    };
    curtain(1.05, 0.47, 2.12, 0.24);
    curtain(0.51, 2.09, 2.9, 0.12);
    const n = LOW ? 8 : 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const u = k / 10;
        const r = 2.66 - u * 1.25;
        pts.push(new V3(Math.sin(a) * r, 0.6 + 4 * u * (1 - u) - 0.13 * u, Math.cos(a) * r));
      }
      const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.024, 5);
      // (thinner where it leaves, breaking up as it falls)
      const [p, uv] = [t.attributes.position, t.attributes.uv];
      for (let j = 0; j < uv.count; j++) {
        const u = uv.getX(j);
        const m = pts[Math.min(10, Math.round(u * 10))];
        const k = 0.7 + u * 1.1;
        if (Math.abs(u * 10 - Math.round(u * 10)) < 0.01)
          p.setXYZ(j, m.x + (p.getX(j) - m.x) * k, m.y + (p.getY(j) - m.y) * k, m.z + (p.getZ(j) - m.z) * k);
        uv.setXY(j, uv.getY(j), 1 - u);
      }
      const m = new THREE.Mesh(t, jet);
      m.renderOrder = 3;
      g.add(m);
      spouts.push(pts[10].clone().add(FTN));
    }
    // white water where it lands
    const foam = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.9, 40, 1).rotateX(-PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: REAL.U.time },
        vertexShader:
          'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `varying vec3 p; uniform float t;
${NOISE}
void main() { float r = length( p.xz ); vec2 d = p.xz / r;
  float n = v( p.xz * 7.0 - d * t * 1.6 + 60.0, 999.0 ) * 0.6 + v( p.xz * 17.0 - d * t * 2.4 + 90.0, 999.0 ) * 0.4;
  float a = smoothstep( 1.0, 1.2, r ) * smoothstep( 1.9, 1.35, r );
  gl_FragColor = vec4( vec3( 0.95 ), smoothstep( 0.42, 0.75, n * 0.75 + a * 0.4 ) * a * 0.75 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
      }),
    );
    foam.position.y = 0.48;
    foam.renderOrder = 2;
    g.add(foam);
  }

  /* ---------------- trampolines let into the ground ---------------- */
  {
    const net = REAL.patch(
      new THREE.MeshStandardMaterial({ color: C('#1c1f22'), roughness: 0.75, vertexColors: true }),
    );
    const ringG = new THREE.RingGeometry(1.16, 1.5, 40, 1).rotateX(-PI / 2);
    // a sheet dished a metre deep: how much of that shows is its scale, so it can sag and spring
    const dish = new THREE.RingGeometry(0.001, 1.18, 28, 5).rotateX(-PI / 2);
    dish.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(new Array(dish.attributes.position.count * 3).fill(1), 3),
    );
    {
      const p = dish.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, (p.getX(i) ** 2 + p.getZ(i) ** 2) / 1.3924 - 1);
      dish.computeVertexNormals();
    }
    for (const p of pads) {
      const g = new THREE.Group();
      const n = tNormal(p.pos.x, p.pos.z, new V3());
      g.position.copy(p.pos).addScaledVector(n, 0.05);
      g.quaternion.setFromUnitVectors(UP, n);
      const b = new Batch();
      b.geo(plain({ rough: 0.55 }), ringG, '#b8452f', 0, 0.045, 0);
      b.geo(
        plain({ rough: 0.55 }),
        REAL.shape('padwall', () => new THREE.CylinderGeometry(1.5, 1.54, 0.12, 40, 1, true)),
        '#9c3a28',
        0,
        -0.015,
        0,
      );
      b.geo(
        iron(),
        REAL.shape('padrim', () => new THREE.TorusGeometry(1.17, 0.028, 8, 44).rotateX(PI / 2)),
        '#c9ccca',
        0,
        0.055,
        0,
      );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        b.at(Math.sin(a) * 1.33, 0.052, Math.cos(a) * 1.33, a);
        b.box(plain({ rough: 0.6 }), 0, 0, 0, 0.5, 0.012, 0.09, '#eee6d4', 'y');
        b.pop();
      }
      g.add(b.build({ cast: false }));
      const m = new THREE.Mesh(dish, net);
      m.position.y = 0.05;
      m.receiveShadow = true;
      g.add(m);
      root.add(g);
      p.mesh = m;
    }
  }

  if (!LOW) {
    const s = REAL.flames([[-14.6, terrainH(-14.6, 90) + 0.16, 90, 0.42]], { smoke: true });
    root.add(s);
  }

  const eye = new V3();
  return {
    spouts,
    /** Every frame: only what is near is drawn in full, and what rides or flies moves. */
    update(t) {
      eye.copy(camera.position);
      const reach = LOW ? 44 : 78;
      for (const p of fine) {
        const d = Math.max(Math.abs(eye.x - p.x), Math.abs(eye.z - p.z)) - CELL / 2;
        p.f.visible = d < reach;
      }
      for (const b of boats) {
        b.g.position.y = b.y + Math.sin(t * 0.9 + b.k) * 0.022 * b.light;
        b.g.rotation.x = Math.sin(t * 0.7 + b.k * 2) * 0.008 * b.light;
        b.g.rotation.z = Math.sin(t * 0.83 + b.k) * 0.014 * b.light;
      }
      for (const y of yachts) {
        const a = y.a + t * 0.008 * y.s;
        y.g.position.x = y.x + Math.sin(a) * 34;
        y.g.position.z = y.z + Math.cos(a) * 34;
        y.g.rotation.set(0, a + PI / 2, 0.09 + Math.sin(t * 0.6 + y.a) * 0.03);
      }
      for (const u of gulls) {
        const a = u.k + t * u.s;
        const glide = sstep(-0.2, 0.5, Math.sin(t * 0.37 + u.k * 3));
        u.g.position.set(
          u.x + Math.sin(a) * u.r,
          u.h + Math.sin(t * 0.23 + u.k) * 3,
          u.z + Math.cos(a) * u.r,
        );
        u.g.rotation.set(0, a + PI / 2, -0.35);
        const w = lerp(Math.sin(t * 9 + u.k) * 0.55, 0.12, glide);
        u.a.rotation.z = w;
        u.b.rotation.z = -w;
      }
      for (const p of pads) p.mesh.scale.y = 0.05 + Math.abs(Math.sin(t * 16)) * 0.4 * p.wob;
    },
  };
})();
orderShaders();
