/* What there is to find, as it looks: open crates of filled balloons, bottles, rain coats, sneakers and towels, the crate
   that comes down under a bunch of balloons, and the beach balls. What they do is in loot.js. */

const GOODS = (() => {
  const { C, Batch } = REAL;
  const vm = REAL.vm;
  const rnd = REAL.rng(77);

  /* ================= crates ================= */
  const stencil = REAL.canvas(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = '#1f5f86';
    g.beginPath();
    g.moveTo(128, 22);
    g.bezierCurveTo(166, 78, 178, 96, 178, 118);
    g.arc(128, 118, 50, 0, Math.PI);
    g.bezierCurveTo(78, 96, 90, 78, 128, 22);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.ellipse(107, 126, 10, 19, 0.35, 0, 7);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    g.font = '700 38px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('ACQUA', 128, 212);
    g.font = '700 17px "Arial Narrow", Arial, sans-serif';
    g.fillText('24 PEZZI · FRAGILE', 128, 238);
    // bridges of the stencil, and paint that has rubbed off
    g.globalCompositeOperation = 'destination-out';
    g.fillRect(124, 0, 5, 172);
    const r = REAL.rng(9);
    for (let i = 0; i < 900; i++) {
      g.globalAlpha = r() * 0.7;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 9, 1 + r() * 1.5);
    }
  });
  const stencilM = REAL.patch(
    new THREE.MeshStandardMaterial({
      map: stencil,
      transparent: true,
      opacity: 0.86,
      roughness: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const wood = vm('planks', { macro: 0.12, tile: 0.8 });
  const steel = vm('steel', { rough: 0.8 });
  const rope = vm('fabric', { tile: 0.05 });
  /** An open slatted crate, s across. tone: its boards. */
  function crateParts(s, tone, iron, lid) {
    const b = new Batch();
    const h = s / 2;
    const T = s * 0.026; // how thick a board is
    const shade = () => {
      const v = 0.86 + rnd() * 0.26;
      return new THREE.Color(v, v * (0.97 + rnd() * 0.05), v * (0.93 + rnd() * 0.08)).multiply(C(tone));
    };
    const N = 5;
    for (let f = 0; f < 4; f++) {
      b.at(0, 0, 0, (f * Math.PI) / 2);
      for (let i = 0; i < N; i++) {
        const w = (s / N) * 0.93;
        b.at(0, -h + (i + 0.5) * (s / N), h - T * 1.6, 0, 0, (rnd() - 0.5) * 0.008);
        b.box(wood, 0, 0, 0, s - T * (f % 2 ? 4.4 : 2.4), w, T, shade());
        b.pop();
      }
      // battens up the sides
      for (const x of [-1, 1]) b.box(wood, x * (h - s * 0.06), 0, h - T * 0.55, s * 0.11, s, T, shade(), 'z');
      b.box(wood, 0, -h + s * 0.05, h - T * 0.55, s * 0.78, s * 0.09, T, shade(), 'z');
      b.box(wood, 0, h - s * 0.045, h - T * 0.55, s * 0.78, s * 0.08, T, shade(), 'z');
      // steel round the corners, with its nails
      for (const y of [-1, 1]) {
        b.box(steel, h - s * 0.055, y * (h - s * 0.07), h + 0.002, s * 0.13, s * 0.12, 0.005, iron, 'z');
        b.box(steel, -h + s * 0.055, y * (h - s * 0.07), h + 0.002, s * 0.13, s * 0.12, 0.005, iron, 'z');
        if (!LOWGFX)
          for (const x of [-1, 1])
            for (const [i, j] of [
              [-1, -1],
              [1, 1],
              [1, -1],
              [-1, 1],
            ])
              b.cyl(
                steel,
                x * (h - s * 0.055) + i * s * 0.04,
                y * (h - s * 0.07) + j * s * 0.035,
                h + 0.006,
                0.006,
                0.006,
                0.004,
                '#c8c4ba',
                5,
                Math.PI / 2,
              );
      }
      if (f % 2) {
        // a loop of rope to carry it by
        const pts = Array.from({ length: 9 }, (_, i) => {
          const t = i / 8;
          return [
            (t - 0.5) * s * 0.42,
            h * 0.52 - Math.sin(t * Math.PI) * s * 0.15,
            h + 0.01 + Math.sin(t * Math.PI) * 0.05,
          ];
        });
        for (let i = 0; i < 8; i++) b.bar(rope, pts[i], pts[i + 1], 0.014, '#b59a6c', LOWGFX ? 4 : 7);
      } else {
        b.at(0, 0.02 * s, h + 0.004);
        b.geo(
          stencilM,
          REAL.shape('stencil', () => new THREE.PlaneGeometry(1, 1)),
          null,
          0,
          0,
          0,
          0,
          0,
          0,
          s * 0.62,
        );
        b.pop();
      }
      b.pop();
    }
    if (lid) {
      for (let i = 0; i < 6; i++)
        b.box(wood, 0, h - T * 0.4, -h + (i + 0.5) * (s / 6), s * 0.995, T, (s / 6) * 0.94, shade());
      for (const x of [-1, 1]) b.box(wood, x * s * 0.3, h + T * 0.6, 0, s * 0.1, T, s * 0.96, shade());
      for (const x of [-1, 1]) {
        b.box(steel, x * s * 0.16, h + T * 1.25, 0, 0.06, 0.006, s * 1.012, iron);
        for (const z of [-1, 1]) b.box(steel, x * s * 0.16, 0, z * (h + 0.006), 0.06, s, 0.006, iron);
      }
    } else {
      // straw, and the dark below it
      b.box(wood, 0, h * 0.42, 0, s * 0.93, 0.01, s * 0.93, '#6d5836', 'xXyzZ');
    }
    return b.build().children.map((m) => [m.geometry, m.material]);
  }
  const straw = (() => {
    const [pos, col, nor, idx] = [[], [], [], []];
    const n = LOWGFX ? 60 : 260;
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.28;
      const l = 0.07 + rnd() * 0.12;
      const [x, z] = [(rnd() - 0.5) * 0.92, (rnd() - 0.5) * 0.92];
      const y = 0.25 + rnd() * 0.07;
      const [dx, dz] = [Math.cos(a) * l, Math.sin(a) * l];
      const w = 0.0045;
      const k = pos.length / 3;
      pos.push(x - dx - dz * w * 9, y, z - dz + dx * w * 9, x - dx + dz * w * 9, y, z - dz - dx * w * 9);
      pos.push(x + dx, y + rnd() * 0.07, z + dz);
      const v = 0.6 + rnd() * 0.5;
      for (let j = 0; j < 3; j++) {
        nor.push(0, 1, 0);
        col.push(0.62 * v, 0.47 * v, 0.2 * v);
      }
      idx.push(k, k + 1, k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  })();
  const strawM = REAL.patch(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
  );
  const heapM = latex(0xffffff);
  heapM.vertexColors = true;
  /** The balloons that fill it, of every colour. */
  const heap = (() => {
    const b = new Batch();
    const one = LOWGFX
      ? new THREE.SphereGeometry(1, 9, 6)
      : (() => {
          const g = new THREE.SphereGeometry(1, 16, 11);
          return g;
        })();
    const n = LOWGFX ? 3 : 4;
    const inks = [BT.water.c, BT.water.c, BT.cluster.c, BT.jelly.c, BT.frost.c, BT.water.c, 0xe06a2c];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const r = (0.46 / n) * (0.92 + rnd() * 0.14);
        const [x, z] = [((i + 0.5) / n - 0.5) * 0.94, ((j + 0.5) / n - 0.5) * 0.94];
        b.geo(
          heapM,
          one,
          hexs2(inks[Math.floor(rnd() * inks.length)]),
          x + (rnd() - 0.5) * 0.03,
          0.34 + rnd() * 0.06,
          z + (rnd() - 0.5) * 0.03,
          rnd() * 6,
          rnd() * 0.8,
          0,
          r,
        );
      }
    return b.build().children[0].geometry;
  })();

  /* every crate on the map in a few calls: only those shut and near enough are in the lists */
  const field = [];
  const SIZE = 1.1;
  const MAXN = 48;
  {
    const add = (g, m, reach, cast) => {
      const o = new THREE.InstancedMesh(g, m, MAXN);
      o.frustumCulled = false;
      o.castShadow = cast;
      o.receiveShadow = true;
      o.count = 0;
      scene.add(o);
      field.push({ o, reach });
    };
    for (const [g, m] of crateParts(SIZE, '#c9a574', '#8a8f92', false))
      add(g, m, m === wood ? 170 : LOWGFX ? 30 : 60, m === wood);
    add(straw, strawM, LOWGFX ? 14 : 30, false);
    add(heap, heapM, LOWGFX ? 60 : 110, false);
  }
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new V3(1, 1, 1);
  let wait = 0;
  /** Lists what crates there are to draw. now: something changed, do not wait. */
  function drawCrates(dt, now) {
    if (now) wait = 0;
    if ((wait -= dt) > 0) return;
    wait = 0.25;
    for (const f of field) f.o.count = 0;
    for (const c of crates) {
      if (c.open || c.drop) continue;
      const d = camera.position.distanceTo(c.pos);
      _m.compose(c.pos, _q.setFromAxisAngle(UP, (c.id % 4) * (Math.PI / 2)), _s);
      for (const f of field) if (d < f.reach && f.o.count < MAXN) f.o.setMatrixAt(f.o.count++, _m);
    }
    for (const f of field) f.o.instanceMatrix.needsUpdate = true;
  }
  const _v = new V3();
  /** Broken open: boards fly, balloons roll out of the straw. */
  function smash(p, tone = '#c9a574') {
    const col = C(tone);
    for (let i = 0; i < (LOWFX ? 7 : 14); i++) {
      const a = Math.random() * 6.28;
      _v.copy(p).add(new V3(Math.cos(a) * 0.4, rand(-0.4, 0.5), Math.sin(a) * 0.4));
      plankBits.add(_v, {
        v: new V3(Math.cos(a) * rand(1.5, 4), rand(1.5, 5), Math.sin(a) * rand(1.5, 4)),
        size: [rand(0.25, 0.75), 0.03, rand(0.11, 0.2)],
        color: new THREE.Color().copy(col).multiplyScalar(rand(0.75, 1.05)),
        life: rand(2.6, 4.2),
        spin: 16,
        bounce: 0.35,
        lie: 0.02,
      });
    }
    dust(_v.copy(p).setY(p.y - 0.5), 0.8);
    mist(p, UP, 4, 0.6, 0.26, 0xd8c7a4);
  }

  /* ================= the crate from the sky ================= */
  const dropParts = crateParts(1.1, '#a8442f', '#c9b27a', true);
  const flown = ['#c8402f', '#e9e3d6', '#2f8fd8', '#e8a11c', '#c8402f', '#e9e3d6', '#78c832', '#e8a11c'].map(
    (c) => latex(parseInt(c.slice(1), 16)),
  );
  // these hold gas, not water: thinner, with the light going straight through
  const cord = REAL.mat('fabric', { color: '#d9cfb8', tile: 0.05 });
  function supplyCrate() {
    const g = new THREE.Group();
    for (const [a, m] of dropParts) {
      const o = new THREE.Mesh(a, m);
      o.castShadow = m === wood;
      o.receiveShadow = true;
      g.add(o);
    }
    return g;
  }
  let bunchG = null;
  function bunch() {
    const g = new THREE.Group();
    const at = flown.map((_, i) => {
      const a = (i / 8) * 6.28 + 0.3;
      const r = i % 2 ? 1.0 : 0.55;
      return new V3(Math.cos(a) * r, 1.5 + (i % 3) * 0.5 + (i % 2 ? 0 : 0.7), Math.sin(a) * r);
    });
    flown.forEach((m, i) => {
      const b = new THREE.Mesh(balloonGeo, m);
      b.position.copy(at[i]);
      b.scale.set(0.58, 0.7, 0.58);
      b.lookAt(0, -4, 0);
      b.rotateX(-Math.PI / 2);
      b.castShadow = true;
      g.add(b);
    });
    if (!bunchG) {
      const b = new Batch();
      const K = REAL.mat('fabric', { color: '#d9cfb8', tile: 0.05 });
      for (const p of at) b.bar(K, [0, -0.6, 0], [p.x * 0.86, p.y - 0.84, p.z * 0.86], 0.012, null, 5);
      for (const [x, z] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ])
        b.bar(K, [0, -0.6, 0], [x * 0.5, -1.62, z * 0.5], 0.016, null, 5);
      bunchG = b.build().children[0].geometry;
    }
    g.add(new THREE.Mesh(bunchG, cord));
    return g;
  }

  /* ================= things to pick up ================= */
  const lathe = (list, seg = LOWGFX ? 14 : 30) =>
    new THREE.LatheGeometry(
      list.map(([a, b]) => new THREE.Vector2(a, b)),
      seg,
    );
  const put = (g, geo, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  const once = new Map();
  const keep = (k, make) => (once.has(k) || once.set(k, make()), once.get(k));

  /** A corked bottle with something in it that shines a little: an ability. */
  function bottle(kind) {
    const glass = keep('glass', () =>
      REAL.patch(
        new THREE.MeshStandardMaterial({
          color: 0xdfeee8,
          roughness: 0.04,
          transparent: true,
          opacity: 0.26,
          envMapIntensity: 2,
          depthWrite: false,
        }),
      ),
    );
    const shell = keep('bottle', () =>
      lathe([
        [0, -0.27],
        [0.13, -0.27],
        [0.165, -0.24],
        [0.175, -0.16],
        [0.175, 0.03],
        [0.155, 0.1],
        [0.09, 0.17],
        [0.058, 0.21],
        [0.055, 0.3],
        [0.072, 0.305],
        [0.072, 0.335],
        [0.05, 0.34],
      ]),
    );
    const fill = keep('fill', () =>
      lathe([
        [0, -0.255],
        [0.125, -0.255],
        [0.155, -0.23],
        [0.163, -0.15],
        [0.163, 0.02],
        [0.145, 0.085],
        [0.115, 0.115],
        [0, 0.115],
      ]),
    );
    const g = new THREE.Group();
    put(
      g,
      fill,
      keep(`liquid${kind}`, () => {
        const m = latex(parseInt(AB[kind].c.slice(1), 16), { murk: 0.5 });
        m.emissive = C(AB[kind].c);
        m.emissiveIntensity = 0.3;
        return m;
      }),
    );
    put(g, shell, glass).castShadow = false;
    put(
      g,
      keep('cork', () => new THREE.CylinderGeometry(0.056, 0.047, 0.11, 14)),
      keep('corkM', () => REAL.mat('stone', { color: '#b58a56', tile: 0.2, local: true })),
      0,
      0.365,
    );
    // a label tied round its neck
    put(
      g,
      keep('string', () => new THREE.TorusGeometry(0.06, 0.006, 5, 20).rotateX(Math.PI / 2)),
      cord,
      0,
      0.23,
    );
    const tag = put(
      g,
      keep('tag', () => new THREE.BoxGeometry(0.11, 0.07, 0.004)),
      keep('tagM', () => REAL.mat('paint', { color: '#e6d9ba', rough: 2 })),
      0.09,
      0.17,
      0.12,
    );
    tag.rotation.set(-0.3, 0.5, -0.3);
    return g;
  }
  function towel() {
    const g = new THREE.Group();
    const cloth = keep('terry', () => {
      const m = REAL.mat('fabric', { color: '#ffffff', tile: 0.16, local: true }).clone();
      m.map = REAL.canvas(256, 256, (c) => {
        c.fillStyle = '#efe9dc';
        c.fillRect(0, 0, 256, 256);
        for (const [y, h, k] of [
          [22, 16, '#c0452f'],
          [46, 6, '#c0452f'],
          [104, 48, '#2c6f96'],
          [204, 6, '#c0452f'],
          [218, 16, '#c0452f'],
        ]) {
          c.fillStyle = k;
          c.fillRect(0, y, 256, h);
        }
        const r = REAL.rng(4);
        for (let i = 0; i < 9000; i++) {
          c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.12})`;
          c.fillRect(r() * 256, r() * 256, 2, 2);
        }
      });
      m.roughness = 1;
      return REAL.patch(m);
    });
    const roll = keep('roll', () => {
      // wound up: a spiral drawn out sideways
      const [pos, uv, idx] = [[], [], []];
      const [N, turns] = [LOWGFX ? 40 : 110, 3.4];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const a = t * turns * 6.2832;
        const r = 0.03 + t * 0.125;
        const out1 = t > 0.94 ? (t - 0.94) * 1.2 : 0;
        for (const [s, x] of [
          [0, -0.27],
          [1, 0.27],
        ]) {
          pos.push(x + Math.sin(i * 1.7) * 0.004, Math.cos(a) * (r + out1), Math.sin(a) * (r + out1));
          uv.push(t * 2.4, s);
        }
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      q.setIndex(idx);
      q.computeVertexNormals();
      return q;
    });
    cloth.side = THREE.DoubleSide;
    put(g, roll, cloth);
    return g;
  }
  function coat(gold) {
    const g = new THREE.Group();
    const m = keep(`pvc${!!gold}`, () =>
      gold
        ? REAL.mat('steel', { color: '#e0ac3a', rough: 0.55, side: 2 })
        : REAL.mat('paint', { color: '#e3b01e', rough: 0.55, side: 2 }),
    );
    const body = keep('coat', () => {
      const q = lathe([
        [0.045, 0.2],
        [0.12, 0.185],
        [0.155, 0.13],
        [0.16, 0.0],
        [0.185, -0.16],
        [0.215, -0.31],
        [0.2, -0.31],
      ]);
      const p = q.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const a = Math.atan2(z, x);
        const f = 1 + 0.07 * Math.sin(a * 7) * clamp(0.1 - y * 2, 0, 1);
        p.setXYZ(i, x * f, y, z * f * 0.66);
      }
      q.computeVertexNormals();
      return q;
    });
    put(g, body, m);
    const hood = put(
      g,
      keep('hood', () => new THREE.SphereGeometry(0.115, 20, 14, 0, 6.2832, 0, 1.9).rotateX(-0.75)),
      m,
      0,
      0.265,
      -0.01,
    );
    hood.scale.set(1, 1.05, 0.95);
    const sleeve = keep('sleeve', () =>
      lathe([
        [0.058, 0],
        [0.056, -0.12],
        [0.062, -0.26],
        [0.068, -0.3],
        [0.055, -0.3],
      ]),
    );
    for (const s of [-1, 1]) put(g, sleeve, m, s * 0.135, 0.165, 0).rotation.z = s * 0.42;
    const snap = keep('snap', () =>
      new THREE.CylinderGeometry(0.0125, 0.0125, 0.01, 10).rotateX(Math.PI / 2),
    );
    const black = keep('snapM', () => REAL.mat('steel', { color: gold ? '#6a4310' : '#2a2c2e' }));
    for (let i = 0; i < 5; i++)
      put(g, snap, black, 0, 0.12 - i * 0.088, 0.104 + i * 0.009).castShadow = false;
    const flap = keep('flap', () => new THREE.BoxGeometry(0.085, 0.022, 0.012));
    for (const s of [-1, 1]) put(g, flap, m, s * 0.1, -0.1, 0.108).rotation.y = s * 0.3;
    return g;
  }
  /** Joins cross-sections along z into a skin. rows: [z, half width, bottom, top, how square]. */
  function loft(rows, seg) {
    const [pos, uv, idx] = [[], [], []];
    rows.forEach(([z, w, lo, hi, e = 2.4], j) => {
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * 6.2832;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const p = (v) => Math.sign(v) * Math.abs(v) ** (2 / e);
        pos.push(p(c) * w, (lo + hi) / 2 + (p(s) * (hi - lo)) / 2, z);
        uv.push(i / seg, z * 3);
      }
      if (j)
        for (let i = 0; i < seg; i++) {
          const k = (j - 1) * (seg + 1) + i;
          idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1);
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  function sneakers() {
    const g = new THREE.Group();
    const seg = LOWGFX ? 12 : 26;
    const upper = keep('upper', () =>
      loft(
        [
          [-0.17, 0.004, 0.03, 0.05],
          [-0.166, 0.04, 0.02, 0.13],
          [-0.14, 0.058, 0.02, 0.168],
          [-0.09, 0.062, 0.02, 0.165],
          [-0.04, 0.06, 0.02, 0.15],
          [0.0, 0.058, 0.02, 0.135],
          [0.05, 0.062, 0.02, 0.108],
          [0.1, 0.064, 0.02, 0.085],
          [0.14, 0.056, 0.02, 0.07],
          [0.168, 0.036, 0.02, 0.054],
          [0.18, 0.004, 0.03, 0.04],
        ],
        seg,
      ),
    );
    const sole = keep('sole', () =>
      loft(
        [
          [-0.186, 0.004, -0.004, 0.03, 5],
          [-0.18, 0.05, -0.008, 0.034, 6],
          [-0.14, 0.068, -0.012, 0.036, 6],
          [-0.03, 0.062, -0.012, 0.03, 6],
          [0.08, 0.072, -0.012, 0.028, 6],
          [0.14, 0.064, -0.008, 0.032, 6],
          [0.182, 0.04, 0.0, 0.038, 6],
          [0.196, 0.004, 0.008, 0.032, 5],
        ],
        seg,
      ),
    );
    const cloth = keep('shoeM', () => REAL.mat('fabric', { color: '#c2352b', tile: 0.12, local: true }));
    const white = keep('soleM', () => REAL.mat('paint', { color: '#eae6dc', rough: 1.4 }));
    const dark = keep('insideM', () => REAL.mat('fabric', { color: '#2a2422', tile: 0.12, local: true }));
    const lace = keep('lace', () => new THREE.CapsuleGeometry(0.0055, 0.062, 3, 6).rotateZ(Math.PI / 2));
    const mouth = keep('mouth', () => new THREE.SphereGeometry(1, 16, 10));
    const stripe = keep('stripe', () => new THREE.BoxGeometry(0.004, 0.075, 0.016));
    for (const s of [-1, 1]) {
      const f = new THREE.Group();
      put(f, upper, cloth);
      put(f, sole, white);
      const o = put(f, mouth, dark, 0, 0.158, -0.085);
      o.scale.set(0.043, 0.014, 0.06);
      o.rotation.x = 0.1;
      for (let i = 0; i < 4; i++) {
        const l = put(f, lace, white, 0, 0.147 - i * 0.0125, 0.0 + i * 0.024);
        l.rotation.y = i % 2 ? 0.25 : -0.25;
        l.castShadow = false;
      }
      for (const e of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const t = put(f, stripe, white, e * 0.0595, 0.078, -0.02 + i * 0.028);
          t.rotation.x = 0.5;
          t.castShadow = false;
        }
      f.position.set(s * 0.09, s * 0.02, s * 0.03);
      f.rotation.set(-0.25, s * 0.18, 0);
      g.add(f);
    }
    g.scale.setScalar(1.35);
    return g;
  }

  /* a soft shaft of light over it says how rare it is */
  const shaftG = new THREE.CylinderGeometry(0.3, 0.42, 3.2, LOWGFX ? 14 : 28, 1, true).translate(
    0,
    1.6 - 0.45,
    0,
  );
  const shafts = RAR.map(
    (c, i) =>
      new THREE.ShaderMaterial({
        uniforms: { uC: { value: C(c) }, uA: { value: [0.07, 0.2, 0.28, 0.34][i] }, t: REAL.U.time },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vQ; varying float vN;
void main() {
  vQ = uv;
  vec4 p = modelViewMatrix * vec4( position, 1.0 );
  vN = abs( dot( normalize( normalMatrix * vec3( normal.x, 0.0, normal.z ) ), normalize( -vec3( p.x, 0.0, p.z ) ) ) );
  gl_Position = projectionMatrix * p;
}`,
        fragmentShader: `varying vec2 vQ; varying float vN; uniform vec3 uC; uniform float uA, t;
void main() {
  float a = pow( 1.0 - vQ.y, 1.7 ) * vN * vN * uA * ( 0.85 + 0.15 * sin( t * 2.0 ) );
  gl_FragColor = vec4( uC * a * 1.3, 1.0 );${OUT_GLSL}
}`,
      }),
  );
  /** A thing lying about, with its light. */
  function item(d) {
    let g;
    if (d.k === 'ammo') {
      g = new THREE.Group();
      const n = d.t === 'mega' ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const r = (BT[d.t] || BT.water).r * (n === 1 ? 0.9 : 1.1);
        const m = put(g, balloonGeo, bMats[d.t] || bMats.water);
        m.scale.set(r, r * 1.08, r);
        if (n > 1) m.position.set(Math.cos(i * 2.1) * 0.19, i === 1 ? 0.1 : 0, Math.sin(i * 2.1) * 0.19);
        m.rotation.set(0.35 * Math.sin(i * 2), i * 2, 0.35 * Math.cos(i * 2));
      }
    } else if (d.k === 'ab') g = bottle(AB[d.t] ? d.t : 'geyser');
    else if (d.k === 'towel') g = towel();
    else if (d.k === 'coat') g = coat(d.gold);
    else g = sneakers();
    const s = new THREE.Mesh(shaftG, shafts[d.rar] || shafts[0]);
    s.renderOrder = 8;
    g.add(s);
    scene.add(g);
    return g;
  }

  /* ================= beach balls ================= */
  const ballM = (() => {
    const map = REAL.canvas(512, 256, (c) => {
      ['#c9372c', '#efe9dc', '#2a6fa8', '#efe9dc', '#e3a722', '#efe9dc'].forEach((k, i) => {
        c.fillStyle = k;
        c.fillRect((i * 512) / 6, 0, 512 / 6 + 1, 256);
        c.fillStyle = 'rgba(0,0,0,.22)';
        c.fillRect((i * 512) / 6 - 1, 0, 2, 256);
      });
      c.fillStyle = '#efe9dc';
      c.fillRect(0, 0, 512, 17);
      c.fillRect(0, 239, 512, 17);
      c.fillStyle = 'rgba(0,0,0,.25)';
      c.fillRect(0, 17, 512, 2);
      c.fillRect(0, 237, 512, 2);
      const r = REAL.rng(8);
      for (let i = 0; i < 700; i++) {
        c.fillStyle = `rgba(90,75,50,${r() * 0.08})`;
        c.fillRect(r() * 512, r() * 256, 1 + r() * 12, 1);
      }
    });
    return REAL.patch(
      new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    );
  })();
  const ballG = new THREE.SphereGeometry(0.7, LOWGFX ? 20 : 36, LOWGFX ? 12 : 24);
  function beachBall() {
    const m = new THREE.Mesh(ballG, ballM);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  return { drawCrates, smash, supplyCrate, bunch, item, beachBall };
})();
