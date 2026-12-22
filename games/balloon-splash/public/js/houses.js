/* The houses: plaster fronts with deep windows, shutters and flower boxes, tiled roofs, shops, the hotel, the church
   with its tower, barns. They stand exactly where map.js says (see MAP.houses). */

const HOUSES = (() => {
  const { LOW, C, vm, RECIPES } = REAL;
  const PI = Math.PI;
  const S = 512;
  const { cloud, grain, streak, blob, at: px } = REAL.noise;
  const rgb = (o, r, g, b, v = 1) => {
    o.r = (r / 255) * v;
    o.g = (g / 255) * v;
    o.b = (b / 255) * v;
  };
  Object.assign(RECIPES, {
    // clay roof tiles: round ones over the joints of hollow ones, each row lapping the next
    pantile: {
      tile: 1.6,
      rough: 0.88,
      bump: 3.4,
      px(o, x, y) {
        const col = Math.floor(x / 64);
        const u = (x % 64) / 64;
        const yy = (y + (col % 2) * 14 + Math.round(REAL.hash(col, 3) * 10)) % S;
        const row = Math.floor(yy / 128);
        const t = (yy % 128) / 128;
        const up = u < 0.6 ? Math.sin((PI * u) / 0.6) : -0.55 * Math.sin((PI * (u - 0.6)) / 0.4);
        const k = REAL.hash(col * 2 + (u < 0.6 ? 1 : 0), row + 5);
        const moss = sstep(0.62, 0.8, px(cloud(), x + 90, y) * 0.7 + px(grain(), x, y) * 0.3);
        const v =
          (0.62 + 0.38 * sstep(-0.5, 0.5, up)) *
          (1 - 0.5 * sstep(0.9, 1, t)) *
          (0.8 + k * 0.34 + (px(grain(), x, y) - 0.5) * 0.2);
        rgb(o, lerp(188, 122, moss), lerp(112 + k * 26, 108, moss), lerp(76 + k * 22, 82, moss), v);
        o.h = 0.42 + up * 0.36 + (1 - t) * 0.2;
      },
    },
    // squared paving stones laid in courses
    setts: {
      tile: 1.92,
      rough: 0.86,
      bump: 1.9,
      px(o, x, y) {
        const row = Math.floor(y / 32);
        const xx = (x + (row % 2) * 24 + Math.round((REAL.hash(row, 9) - 0.5) * 8) + S) % S;
        const col = Math.floor(xx / 42.67);
        const [fx, fy] = [xx - col * 42.67, y % 32];
        const e = Math.min(fx, 42.67 - fx, fy, 32 - fy) + (px(grain(), x, y) - 0.5) * 2.4;
        const k = REAL.hash(col, row);
        const top = sstep(0.8, 5.5, e);
        const n = px(blob(), x, y);
        const v =
          (0.36 + 0.64 * top) * (0.78 + k * 0.34 + (px(grain(), x, y) - 0.5) * 0.26 + (n - 0.5) * 0.18);
        const warm = REAL.hash(col + 40, row);
        rgb(o, 156 + warm * 18, 149 + warm * 8, 138 - warm * 4, v);
        o.h = top * (0.72 + k * 0.2) + px(grain(), x, y) * 0.1;
      },
    },
    // one leaf of a shutter: a frame, a rail across the middle, slats
    louvre: {
      tile: 1,
      rough: 0.62,
      bump: 1.5,
      px(o, x, y) {
        const m = Math.min(x, S - x);
        const q = Math.min(y, S - y, Math.abs(y - 262));
        const frame = m < 58 || q < 26;
        const s = (y % 24) / 24;
        const worn = sstep(0.68, 0.76, px(streak(), y, x) * 0.5 + px(blob(), x, y) * 0.5);
        const v = frame ? 0.96 : 0.5 + 0.5 * s;
        const seam = Math.min(Math.abs(m - 58), Math.abs(q - 26)) < 3 ? 0.62 : 1;
        o.v = v * seam * (0.9 + px(streak(), y, x) * 0.14) + worn * 0.16;
        o.h = frame ? 1 : 0.35 + s * 0.45;
      },
    },
  });

  /* ---------------- materials ---------------- */
  const tiles = () => vm('pantile', { local: true, macro: 0.22 });
  const plain = (o) => vm('plain', o);
  const timber = () => vm('wood', { macro: 0.15 });
  const iron = () => vm('steel', { rough: 0.55, metal: 0.55 });
  const trimM = () => vm('concrete', { macro: 0.12, tile: 2 });
  const shutM = () => vm('louvre', { local: true });
  const BLOOM = REAL.cutout(
    128,
    128,
    (g, w, h) => {
      const r = REAL.rng(17);
      for (let i = 0; i < 190; i++) {
        const [x, y] = [w * (0.1 + r() * 0.8), h * (0.2 + r() * 0.75)];
        const v = 0.5 + r() * 0.65;
        g.fillStyle = `rgb(${66 * v},${104 * v},${44 * v})`;
        g.beginPath();
        g.ellipse(x, y, 5 + r() * 5, 4 + r() * 3, r() * 3, 0, 7);
        g.fill();
      }
      for (let i = 0; i < 22; i++) {
        const [x, y] = [w * (0.12 + r() * 0.76), h * (0.1 + r() * 0.5)];
        for (let k = 0; k < 9; k++) {
          const v = 0.72 + r() * 0.4;
          g.fillStyle = `rgb(${Math.min(255, 235 * v)},${Math.min(255, 235 * v)},${Math.min(255, 235 * v)})`;
          g.beginPath();
          g.arc(x + (r() - 0.5) * 12, y + (r() - 0.5) * 10, 2.4 + r() * 1.6, 0, 7);
          g.fill();
        }
      }
    },
    [70, 96, 46],
  );
  /** Geraniums and the like: the flowers in the picture are white; the colour comes from the picture's bright parts. */
  const bloomM = (() => {
    const made = {};
    return (color) => {
      if (made[color]) return made[color];
      const m = new THREE.MeshStandardMaterial({
        map: BLOOM,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.9,
        vertexColors: true,
        envMapIntensity: 0.7,
      });
      const c = C(color);
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
{ float k = smoothstep( 0.25, 0.5, min( diffuseColor.r, diffuseColor.b ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)} ) * ( 0.6 + diffuseColor.r * 0.7 ), k ); }`,
        );
      };
      m.customProgramCacheKey = () => `bloom${color}`;
      return (made[color] = REAL.patch(m, { sway: 0.012, near: 1 }));
    };
  })();
  const FLOWERS = ['#c22032', '#d8527e', '#e8e2da', '#cf3d22', '#a53a86'];
  /** A clump of leaves and flowers about (x, y, z), w wide and h high. */
  function posy(b, x, y, z, w, h, color, d = w) {
    const m = bloomM(color);
    for (const [dx, dz, ex, ez] of [
      [w / 2, d * 0.18, -w / 2, -d * 0.18],
      [w / 2, -d * 0.22, -w / 2, d * 0.22],
      [w * 0.12, d / 2, -w * 0.12, -d / 2],
    ])
      b.quad(
        m,
        [x + dx, y, z + dz],
        [x + ex, y, z + ez],
        [x + ex * 1.12, y + h, z + ez * 1.12 + 0.03],
        [x + dx * 1.12, y + h, z + dz * 1.12 + 0.03],
        '#ffffff',
      );
  }

  /* ---------------- shop signs ---------------- */
  const SIGNS = [
    ['PANIFICIO', '#5b2a1c', '#f1dfba'],
    ['GELATERIA', '#e9e0cd', '#8a2f3c'],
    ['PESCHERIA', '#20414a', '#e6e2d3'],
    ['LIBRERIA', '#2e3a2a', '#e4d6ae'],
    ['FIORI', '#e6dfcf', '#3d5a35'],
    ['ALIMENTARI', '#7b2320', '#f0e3c4'],
    ['CAFFÈ DEL PORTO', '#26221d', '#d9b36a'],
    ['ALBERGO LAGO', '#efe7d6', '#5a3a24'],
  ];
  const signM = (() => {
    let m = null;
    return () => {
      if (m) return m;
      const t = canvasTex(512, 512, (g) => {
        SIGNS.forEach(([word, bg, ink], i) => {
          g.fillStyle = bg;
          g.fillRect(0, i * 64, 512, 64);
          for (let k = 0; k < 40; k++) {
            g.fillStyle = `rgba(${k % 2 ? '255,255,255' : '0,0,0'},${0.03 + REAL.hash(k, i) * 0.05})`;
            g.fillRect(0, i * 64 + REAL.hash(k, 7) * 64, 512, 1 + REAL.hash(k, 2) * 2);
          }
          g.strokeStyle = ink;
          g.lineWidth = 2;
          g.strokeRect(7, i * 64 + 6, 498, 52);
          g.fillStyle = ink;
          g.font = '700 38px Georgia, serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(word, 256, i * 64 + 34, 440);
        });
      });
      m = REAL.patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, vertexColors: true }));
      m.userData.noShadow = true;
      return m;
    };
  })();

  /* ---------------- shapes ---------------- */
  /** A flat face with any number of corners (counter-clockwise from the front) and its own picture coordinates. */
  function face(b, m, pts, uvs, color) {
    const s = b.set(m);
    const k = s.pos.length / 3;
    const [p, q, r] = pts;
    const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const [vx, vy, vz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const c = C(color || '#ffffff');
    pts.forEach((v, i) =>
      b._v(s, v[0], v[1], v[2], n[0], n[1], n[2], uvs ? uvs[i][0] : 0, uvs ? uvs[i][1] : 0, c),
    );
    for (let i = 1; i < pts.length - 1; i++) s.idx.push(k, k + i, k + i + 1);
  }
  const lathe = (pts, seg = LOW ? 14 : 24) =>
    new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(r, y)),
      seg,
    );
  const half = REAL.shape('halfpipe', () =>
    new THREE.CylinderGeometry(1, 1, 1, LOW ? 5 : 7, 1, false, -PI / 2, PI).rotateX(PI / 2),
  );
  /** Rows of round tiles: along a ridge or the ends that show at the eaves. from, to: points. */
  function tileRow(b, a, c, r, len, gap, across) {
    const d = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const L = Math.hypot(...d);
    const n = Math.max(1, Math.round(L / gap));
    const ry = Math.atan2(d[0], d[2]);
    const tilt = -Math.asin(clamp(d[1] / L, -1, 1));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const k = REAL.hash(i, Math.round(L * 10));
      const v = 0.85 + k * 0.35;
      const color = new THREE.Color(0.42 * v, (0.17 + k * 0.03) * v, 0.085 * v);
      const at = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
      if (across)
        b.geo(
          plain({ rough: 0.9 }),
          half,
          color,
          ...at,
          across[0],
          across[1],
          0,
          new THREE.Vector3(r, r, len),
        );
      else
        b.geo(
          plain({ rough: 0.9 }),
          half,
          color,
          ...at,
          ry,
          tilt,
          0,
          new THREE.Vector3(r * (0.94 + (i % 2) * 0.1), r, len),
        );
    }
  }

  /* ---------------- one side of a house ---------------- */
  const SHUTTERS = ['#3e5a45', '#5b4030', '#7e8f8c', '#47616b', '#7a3b2e', '#8a8468', '#2f4a45'];
  const DOORS = ['#5a3420', '#2f4a3c', '#6b2622', '#3c4a55', '#7a5a34'];
  /** b: what shows from far, f: the small things that only show near by. Stands along x, facing +z, foot at y 0. */
  function front(b, f, L, h, o) {
    const { rnd, W, color } = o;
    const T = trimM();
    const trim = o.trim;
    const glass = REAL.sheet('window', 0.7);
    const shop = REAL.sheet('shop', 0.7);
    const n = Math.max(1, Math.round((L - 0.9) / (o.hotel ? 2.5 : 2.75)));
    const bw = L / n;
    const x0 = -L / 2;
    const wallQ = (xa, ya, xb, yb) =>
      xb - xa > 0.001 &&
      yb - ya > 0.001 &&
      b.quad(W, [xa, ya, 0], [xb, ya, 0], [xb, yb, 0], [xa, yb, 0], color);
    // a hole with sides, x its middle
    const hole = (x, lo, w, hh, d) => {
      const [a, e, hi] = [x - w / 2, x + w / 2, lo + hh];
      b.quad(W, [a, lo, 0], [a, lo, -d], [a, hi, -d], [a, hi, 0], shadeOf(color, 0.72));
      b.quad(W, [e, lo, -d], [e, lo, 0], [e, hi, 0], [e, hi, -d], shadeOf(color, 0.82));
      b.quad(W, [a, hi, -d], [e, hi, -d], [e, hi, 0], [a, hi, 0], shadeOf(color, 0.45));
      b.quad(T, [a, lo, 0], [e, lo, 0], [e, lo, -d], [a, lo, -d], trim);
    };
    const surround = (x, lo, w, hh, t = 0.13, sill = true) => {
      const [a, e, hi] = [x - w / 2, x + w / 2, lo + hh];
      f.box(T, a - t / 2, lo + hh / 2, 0.02, t, hh, 0.05, trim, 'zyY');
      f.box(T, e + t / 2, lo + hh / 2, 0.02, t, hh, 0.05, trim, 'zyY');
      f.box(T, x, hi + t * 0.7, 0.035, w + t * 2.4, t * 1.4, 0.08, trim, 'z');
      if (sill) f.box(T, x, lo - 0.05, 0.07, w + t * 2.2, 0.1, 0.18, trim, 'z');
    };
    // one leaf of a shutter, hinged at x: ang 0 is flat against the wall beside the window, PI across it
    const leaf = (x, lo, w, hh, ang, side) => {
      f.at(x, lo, 0.05, side < 0 ? PI + ang : -ang);
      const z = 0.02;
      f.quad(shutM(), [0, 0, z], [w, 0, z], [w, hh, z], [0, hh, z], o.shut);
      f.quad(shutM(), [w, 0, -z], [0, 0, -z], [0, hh, -z], [w, hh, -z], o.shut);
      f.box(plain({ rough: 0.65 }), w / 2, hh / 2, 0, w, hh, z * 2, o.shut, 'zZ');
      f.pop();
    };
    const window = (x, lo, w, hh, up) => {
      const d = 0.17;
      hole(x, lo, w, hh, d);
      const [a, e, hi] = [x - w / 2, x + w / 2, lo + hh];
      const cellNo = Math.floor(rnd() * 4);
      const u = (cellNo % 4) / 4;
      b.quad(glass, [a, lo, -d], [e, lo, -d], [e, hi, -d], [a, hi, -d], null, [
        u + 0.004,
        0.754,
        u + 0.246,
        0.996,
      ]);
      surround(x, lo, w, hh);
      if (o.shut) {
        const r = rnd();
        const q = w / 2;
        // most stand open against the wall, some are pulled to against the sun, some half way
        const room = (bw - w) / 2 > q * 0.92;
        const ang = r < 0.62 && room ? 0.06 : r < 0.84 ? 1.1 + rnd() * 0.5 : PI - 0.02;
        leaf(a, lo, q, hh, ang, -1);
        leaf(e, lo, q, hh, r > 0.92 ? 1.2 : ang, 1);
      }
      if (up && rnd() < (o.flowers ?? 0.34)) {
        f.box(vm('planks', { macro: 0.1 }), x, lo + 0.09, 0.19, w * 0.92, 0.18, 0.2, '#7d5a40', 'z');
        posy(f, x - w * 0.24, lo + 0.14, 0.2, w * 0.56, 0.34, o.bloom, 0.3);
        posy(f, x + w * 0.24, lo + 0.14, 0.2, w * 0.56, 0.3, o.bloom, 0.3);
      }
    };
    const doorway = (x, w, hh) => {
      const d = 0.26;
      hole(x, 0, w, hh, d);
      const dc = o.doorC;
      const [a, hi] = [x - w / 2, hh];
      b.quad(
        vm('planks', { macro: 0.1, tile: 0.9 }),
        [a, 0, -d],
        [a + w, 0, -d],
        [a + w, hi - 0.4, -d],
        [a, hi - 0.4, -d],
        dc,
      );
      // a pane over the door
      b.quad(
        glass,
        [a, hi - 0.4, -d],
        [a + w, hi - 0.4, -d],
        [a + w, hi, -d],
        [a, hi, -d],
        null,
        [0.01, 0.9, 0.24, 0.99],
      );
      const P = plain({ rough: 0.5 });
      f.box(P, x, hi - 0.4, -d + 0.03, w, 0.07, 0.07, dc, 'z');
      for (const s of [-1, 1])
        for (const [y, ph] of [
          [0.55, 0.7],
          [1.5, 0.86],
        ])
          f.box(P, x + s * w * 0.24, y, -d + 0.025, w * 0.36, ph, 0.05, shadeOf(dc, 1.25), 'z');
      f.ball(iron(), x + w * 0.38, 1.05, -d + 0.08, 0.035, '#b99a55', 8);
      surround(x, 0, w, hh, 0.18, false);
      f.box(T, x, 0.05, 0.16, w + 0.5, 0.1, 0.34, trim, 'zy');
      // the lamp beside it
      f.bar(iron(), [x + w * 0.75, hi - 0.1, 0], [x + w * 0.75, hi, 0.3], 0.015, '#26282a', 5);
      f.box(iron(), x + w * 0.75, hi - 0.02, 0.3, 0.2, 0.04, 0.2, '#26282a');
      f.box(plain({ rough: 0.12 }), x + w * 0.75, hi - 0.17, 0.3, 0.13, 0.24, 0.13, '#d8cfb4');
      f.box(iron(), x + w * 0.75, hi - 0.31, 0.3, 0.17, 0.04, 0.17, '#26282a');
    };
    const shopFront = (x, w, hh, aw) => {
      const d = 0.24;
      const lit = rnd() < 0.5 ? 0 : 0.5;
      const top = hh - 0.6;
      hole(x, 0, w, hh, d);
      const a = x - w / 2;
      b.quad(shop, [a, 0, -d], [a + w, 0, -d], [a + w, top, -d], [a, top, -d], null, [
        lit + 0.004,
        0.504,
        lit + 0.496,
        0.996,
      ]);
      const wood = shadeOf(o.doorC, 1.1);
      const P = plain({ rough: 0.5 });
      b.box(P, x, hh - 0.3, -d / 2 + 0.05, w, 0.6, d + 0.1, wood, 'zy');
      for (const s of [-1, 1])
        f.box(P, x + s * (w / 2 - 0.09), top / 2, -d / 2 + 0.04, 0.18, top, d, wood, 'zyY');
      const q = 1 - (o.sign + 1) / 8;
      b.quad(
        signM(),
        [a + 0.18, hh - 0.55, 0.11],
        [a + w - 0.18, hh - 0.55, 0.11],
        [a + w - 0.18, hh - 0.08, 0.11],
        [a + 0.18, hh - 0.08, 0.11],
        null,
        [0.004, q + 0.004, 0.996, q + 0.121],
      );
      f.box(T, x, hh + 0.05, 0.06, w + 0.24, 0.1, 0.24, trim, 'z');
      if (aw) REAL.awning(b, x, hh - 0.62, 0.1, w - 0.1, o.cloth);
      else if (rnd() < 0.6) {
        // baskets and buckets outside
        for (let i = 0; i < 3; i++) {
          f.cyl(
            plain({ rough: 0.7 }),
            a + 0.3 + i * 0.32,
            0.16,
            0.26,
            0.09,
            0.13,
            0.32,
            ['#8c8f92', '#6b7c70', '#a59078'][i],
            10,
          );
          posy(f, a + 0.3 + i * 0.32, 0.28, 0.26, 0.34, 0.36, FLOWERS[(o.seed + i) % 5]);
        }
      }
    };
    const mid = Math.floor((n - 1) / 2) + (n % 2 ? 0 : rnd() < 0.5 ? 0 : 1);
    for (let s = 0; s < o.floors; s++) {
      const y0 = s ? 3.4 + (s - 1) * 3 : 0;
      const y1 = s === o.floors - 1 ? h : 3.4 + s * 3;
      const bal = s && o.balcony ? Math.min(BALCONY.wide, L - 3) : 0;
      for (let i = 0; i < n; i++) {
        const [xa, xb] = [x0 + i * bw, x0 + (i + 1) * bw];
        const x = (xa + xb) / 2;
        let [lo, w, hh, kind] = [y0 + 0.98, 1.02, 1.6, 'window'];
        if (!s) {
          if (o.shop) [lo, w, hh, kind] = [0, Math.min(2.7, bw - 0.5), 2.9, 'shop'];
          else [lo, hh] = [1.05, 1.5];
          if (o.door && i === mid) [lo, w, hh, kind] = [0, 1.15, 2.5, 'door'];
        } else if (bal && Math.abs(x) < bal / 2 - 0.4) [lo, hh] = [y0 + 0.06, 2.35];
        if (o.barn) kind = 'none';
        if (kind === 'none') {
          wallQ(xa, y0 ? y0 : -1, xb, y1);
          continue;
        }
        const [a, e] = [x - w / 2, x + w / 2];
        wallQ(xa, y0 ? y0 : lo > 0 ? -1 : 0, a, y1);
        wallQ(e, y0 ? y0 : lo > 0 ? -1 : 0, xb, y1);
        if (lo > y0) wallQ(a, y0 ? y0 : -1, e, lo);
        wallQ(a, lo + hh, e, y1);
        if (kind === 'window') window(x, lo, w, hh, s > 0 && lo > y0 + 0.5);
        else if (kind === 'door') doorway(x, w, hh);
        else shopFront(x, w, hh, o.awning);
        if (!s && !o.rough) {
          // a plinth of darker stone round the foot
          const low = (p, q) =>
            b.box(
              vm('stone', { macro: 0.2, tile: 1.3 }),
              (p + q) / 2,
              0.02,
              0.03,
              q - p,
              0.96,
              0.06,
              o.foot,
              'zy',
            );
          if (lo > 0.5) low(xa, xb);
          else {
            low(xa, a - 0.16);
            low(e + 0.16, xb);
          }
        }
      }
      if (s && !o.barn) b.box(T, 0, y0 - 0.02, 0.03, L + 0.06, 0.15, 0.1, trim, 'z');
      if (bal) balcony(b, f, y0, bal, o);
    }
    if (!o.rough) {
      b.box(T, 0, h - 0.13, 0.08, L + 0.2, 0.18, 0.2, trim, 'z');
      f.box(T, 0, h - 0.29, 0.05, L + 0.12, 0.12, 0.12, trim, 'z');
      if (o.quoins)
        for (const s of [-1, 1])
          for (let y = 0.7, i = 0; y < h - 0.5; y += 0.42, i++)
            f.box(
              T,
              s * (L / 2 - (i % 2 ? 0.17 : 0.24)),
              y,
              0.015,
              i % 2 ? 0.34 : 0.48,
              0.36,
              0.04,
              trim,
              'z',
            );
      // the pipe from the gutter
      const x = L / 2 - 0.3;
      if (o.pipe) {
        f.cyl(iron(), x, h / 2 - 0.1, 0.09, 0.045, 0.045, h - 0.2, '#6f6a5c', 8);
        for (let y = 0.6; y < h - 0.5; y += 1.7) f.box(iron(), x, y, 0.06, 0.13, 0.05, 0.12, '#5a564b', 'z');
        f.bar(iron(), [x, h - 0.22, 0.09], [x, h + 0.02, 0.38], 0.045, '#6f6a5c', 8);
      }
    }
    if (o.ivy) ivy(f, x0 + 0.6, L * 0.42, h * 0.72, rnd);
  }
  const shadeOf = (c, k) => {
    const q = C(c);
    return new THREE.Color(q.r * k, q.g * k, q.b * k);
  };
  function balcony(b, f, y, w, o) {
    const T = trimM();
    const I = iron();
    const D = BALCONY.deep;
    b.box(T, 0, y - 0.09, D / 2, w, 0.18, D, o.trim, 'z');
    for (let x = -w / 2 + 0.3; x <= w / 2 - 0.28; x += (w - 0.6) / 3) {
      f.box(T, x, y - 0.26, 0.2, 0.14, 0.17, 0.4, o.trim, 'zY');
      f.box(T, x, y - 0.4, 0.11, 0.14, 0.12, 0.22, o.trim, 'zY');
    }
    const c = '#23272a';
    const rail = (p, q) => {
      b.bar(I, [p[0], y + 0.95, p[1]], [q[0], y + 0.95, q[1]], 0.028, c, 6);
      f.bar(I, [p[0], y + 0.1, p[1]], [q[0], y + 0.1, q[1]], 0.016, c, 5);
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const n = Math.round(L / (LOW ? 0.24 : 0.125));
      for (let i = 0; i <= n; i++) {
        const [x, z] = [lerp(p[0], q[0], i / n), lerp(p[1], q[1], i / n)];
        f.box(I, x, y + 0.5, z, 0.014, 0.9, 0.014, c, 'yY');
      }
    };
    const e = D - 0.06;
    rail([-w / 2 + 0.05, e], [w / 2 - 0.05, e]);
    rail([-w / 2 + 0.05, 0], [-w / 2 + 0.05, e]);
    rail([w / 2 - 0.05, 0], [w / 2 - 0.05, e]);
    for (const s of [-1, 1]) {
      if (o.rnd() < 0.3) continue;
      const x = s * (w / 2 - 0.5);
      f.box(vm('planks', { macro: 0.1 }), x, y + 0.84, D + 0.07, 0.8, 0.17, 0.18, '#7d5a40');
      posy(f, x - 0.18, y + 0.9, D + 0.08, 0.5, 0.34, o.bloom, 0.34);
      posy(f, x + 0.2, y + 0.88, D + 0.08, 0.5, 0.32, o.bloom, 0.34);
      posy(f, x, y + 0.68, D + 0.13, 0.7, 0.26, o.bloom, 0.12);
    }
  }
  /** Ivy up a wall, thick at the foot, thin at the top. */
  function ivy(f, x, w, h, rnd) {
    const m = REAL.leafMat('broad', { sway: 0.006 });
    const n = LOW ? 40 : 130;
    for (let i = 0; i < n; i++) {
      const t = rnd() ** 1.4;
      const y = t * h;
      const px0 = x + w * (0.5 + (rnd() - 0.5) * (1.05 - t * 0.55) + Math.sin(y * 1.3) * 0.08);
      const s = 0.34 + rnd() * 0.3;
      const a = rnd() * 6.28;
      const [c, d] = [Math.cos(a) * s, Math.sin(a) * s];
      const z = 0.05 + rnd() * 0.12;
      const v = 0.55 + rnd() * 0.6;
      f.quad(
        m,
        [px0 - c + d, y - d - c, z],
        [px0 + c + d, y + d - c, z + 0.06],
        [px0 + c - d, y + d + c, z + 0.02],
        [px0 - c - d, y - d + c, z + 0.08],
        new THREE.Color(v * 0.9, v, v * 0.8),
      );
    }
  }

  /* ---------------- roofs ---------------- */
  const TILE = 1.6;
  function roof(b, f, H, o) {
    const { w, d, h, rise, pitch: s } = H;
    const E = 0.35;
    const [hw, hd] = [w / 2 + E, d / 2 + E];
    const M = H.barn ? vm('roof', { local: true, macro: 0.25 }) : tiles();
    const c = o.roofC;
    const wood = vm('planks', { macro: 0.1, tile: 1 });
    const up = Math.hypot(1, s); // metres of slope for each metre across
    const uvOf = (u, v) => [u / TILE + 0.13 * H.seed, (v * up) / TILE];
    const soffit = (a, q, r, t) => face(b, wood, [t, r, q, a], null, '#6a4a34');
    const eave = (p, q, ry) => {
      // the boards under it, the ends of the rafters, the gutter, the last tiles
      const L = Math.hypot(q[0] - p[0], q[2] - p[2]);
      f.at((p[0] + q[0]) / 2, h, (p[2] + q[2]) / 2, ry);
      for (let x = -L / 2 + 0.3; x < L / 2; x += 0.62)
        f.box(wood, x, -0.02, -0.18, 0.09, 0.1, 0.42, '#5a3d2a', 'z');
      if (!LOW)
        tileRow(f, [-L / 2 + 0.06, 0.02, 0.02], [L / 2 - 0.06, 0.02, 0.02], 0.062, 0.14, 0.2, [0, s * 0.9]);
      f.pop();
      b.at((p[0] + q[0]) / 2, h, (p[2] + q[2]) / 2, ry);
      b.cyl(iron(), 0, -0.05, 0.08, 0.065, 0.065, L, '#77705f', LOW ? 5 : 8, 0, PI / 2);
      b.pop();
    };
    if (H.roof === 'x' || H.roof === 'z') {
      // drawn with the ridge along x, turned a quarter if it runs along z
      const [a, e] = H.roof === 'x' ? [hw, hd] : [hd, hw];
      const [ia, ie] = [a - E, e - E];
      const turn = H.roof === 'x' ? 0 : PI / 2;
      b.at(0, 0, 0, turn);
      f.at(0, 0, 0, turn);
      for (const k of [1, -1]) {
        face(
          b,
          M,
          [
            [-a * k, h, e * k],
            [a * k, h, e * k],
            [a * k, h + rise, 0],
            [-a * k, h + rise, 0],
          ],
          [uvOf(0, 0), uvOf(2 * a, 0), uvOf(2 * a, e), uvOf(0, e)],
          c,
        );
        soffit(
          [-a * k, h - 0.1, e * k],
          [a * k, h - 0.1, e * k],
          [a * k, h + rise - 0.1, 0],
          [-a * k, h + rise - 0.1, 0],
        );
        eave([-a * k, h, e * k], [a * k, h, e * k], k > 0 ? 0 : PI);
        // the gable, with a little round window, and the board along its slope
        const y0 = h;
        const tip = h + rise - 0.06;
        face(
          b,
          o.W,
          k > 0
            ? [
                [ia, y0, ie],
                [ia, y0, -ie],
                [ia, y0 + E * s, -ie],
                [ia, tip, 0],
                [ia, y0 + E * s, ie],
              ]
            : [
                [-ia, y0, -ie],
                [-ia, y0, ie],
                [-ia, y0 + E * s, ie],
                [-ia, tip, 0],
                [-ia, y0 + E * s, -ie],
              ],
          null,
          o.color,
        );
        for (const q of [1, -1])
          b.bar(
            wood,
            [k * (a - 0.03), h - 0.03, q * e],
            [k * (a - 0.03), h + rise - 0.03, 0],
            0.075,
            '#5a3d2a',
            4,
          );
        if (rise > 1.5 && !H.church) {
          b.at(k * ia, h + rise * 0.42, 0, (k * PI) / 2);
          b.cyl(trimM(), 0, 0, 0.02, 0.34, 0.34, 0.08, o.trim, 16, PI / 2);
          b.cyl(plain({ rough: 0.15, metal: 0.3 }), 0, 0, 0.05, 0.25, 0.25, 0.04, '#222a30', 16, PI / 2);
          b.pop();
        }
      }
      if (LOW) b.bar(plain({ rough: 0.9 }), [-a, h + rise, 0], [a, h + rise, 0], 0.11, '#a55c3c', 6);
      else tileRow(b, [-a, h + rise - 0.03, 0], [a, h + rise - 0.03, 0], 0.13, 0.44, 0.4);
      b.pop();
      f.pop();
      return;
    }
    // hipped: four slopes meeting in a short ridge
    const long = hw > hd;
    const r = Math.abs(hw - hd);
    const [p, q] = long
      ? [
          [-r, h + rise, 0],
          [r, h + rise, 0],
        ]
      : [
          [0, h + rise, -r],
          [0, h + rise, r],
        ];
    const m = Math.min(hw, hd);
    const cor = [
      [-hw, h, hd],
      [hw, h, hd],
      [hw, h, -hd],
      [-hw, h, -hd],
    ];
    const sides = long
      ? [
          [cor[0], cor[1], q, p],
          [cor[1], cor[2], q],
          [cor[2], cor[3], p, q],
          [cor[3], cor[0], p],
        ]
      : [
          [cor[0], cor[1], q],
          [cor[1], cor[2], p, q],
          [cor[2], cor[3], p],
          [cor[3], cor[0], q, p],
        ];
    sides.forEach((pts, i) => {
      const L = i % 2 ? hd * 2 : hw * 2;
      const uv =
        pts.length === 3
          ? [uvOf(0, 0), uvOf(L, 0), uvOf(L / 2, m)]
          : [uvOf(0, 0), uvOf(L, 0), uvOf(L - m, m), uvOf(m, m)];
      face(b, M, pts, uv, c);
      const [A, B2] = pts;
      const inn = (v) => [v[0] - Math.sign(v[0]) * E, h - 0.1 + E * s, v[2] - Math.sign(v[2]) * E];
      soffit([A[0], h - 0.1, A[2]], [B2[0], h - 0.1, B2[2]], inn(B2), inn(A));
      eave(A, B2, (i * PI) / 2);
    });
    const ridge = (a, e) =>
      LOW ? b.bar(plain({ rough: 0.9 }), a, e, 0.1, '#a55c3c', 6) : tileRow(b, a, e, 0.12, 0.44, 0.4);
    if (r > 0.1) ridge(p, q);
    const ends = long ? [p, q, q, p] : [q, q, p, p];
    cor.forEach((v, i) => ridge(v, ends[i]));
  }
  function chimney(b, x, y, z, o) {
    b.box(o.W, x, y, z, 0.72, 2, 0.56, o.color, 'yY');
    b.box(trimM(), x, y + 1.04, z, 0.86, 0.1, 0.7, o.trim);
    for (const s of [-0.18, 0.18])
      b.cyl(plain({ rough: 0.85 }), x + s, y + 1.26, z, 0.1, 0.085, 0.36, '#a5623f', 10);
  }

  /* ---------------- whole houses ---------------- */
  const PLASTER = [
    '#e8c794',
    '#dba27a',
    '#efe4cc',
    '#e3b79a',
    '#d9c39a',
    '#cfc6b2',
    '#e2ab88',
    '#e6d6b4',
    '#d59a80',
  ];
  const WALLS = { stone: '#c3b79f', wood: '#8a6b50' };
  const STONE = '#cfc5b2';
  function build(b, f, H) {
    const rnd = REAL.rng(H.seed * 7919 + 13);
    const wallM = { plaster: 'plaster', stone: 'stone', wood: 'planks' }[H.style];
    const color = H.style === 'plaster' ? PLASTER[(H.color * 4 + H.seed) % PLASTER.length] : WALLS[H.style];
    const W = vm(wallM, {
      macro: 0.2,
      foot: H.style === 'wood' ? undefined : 0.5,
      tile: H.style === 'stone' ? 1.9 : H.style === 'wood' ? 1.6 : 3.2,
    });
    const o = {
      rnd,
      W,
      color,
      seed: H.seed,
      floors: H.floors,
      hotel: H.hotel,
      barn: H.barn || H.church || H.tower || H.ruin,
      rough: H.barn || H.church || H.tower || H.ruin,
      trim: H.style === 'plaster' && H.seed % 3 === 1 ? '#e9e2d2' : STONE,
      foot: H.seed % 2 ? '#9c9282' : '#857d70',
      shut: H.church || H.barn ? null : SHUTTERS[(H.seed * 3 + H.color) % SHUTTERS.length],
      doorC: DOORS[(H.seed * 2) % DOORS.length],
      bloom: FLOWERS[H.seed % FLOWERS.length],
      cloth: ['#8f2f2a', '#3b5f4c', '#a9763a', '#6d3a3f', '#4c5f63'][H.seed % 5],
      sign: H.hotel ? 7 : (H.seed * 5) % 7,
      quoins: H.seed % 3 !== 0 && H.style === 'plaster',
      roofC: ['#ffffff', '#f3e2d2', '#e6cdbb', '#fff2e2'][H.seed % 4],
      flowers: H.hotel ? 0.8 : 0.36,
    };
    b.at(H.x, H.y, H.z);
    f.at(H.x, H.y, H.z);
    const { w, d, h } = H;
    const side = (k, x, z, ry, L) => {
      const has = (s) => (s || '').includes(k);
      b.at(x, 0, z, ry);
      f.at(x, 0, z, ry);
      const q = {
        ...o,
        shop: has(H.shop),
        door: has(H.door),
        balcony: has(H.balcony),
        awning: has(H.awning),
        pipe: k === 's' || k === 'n',
        ivy: !o.barn && !has(H.shop) && !has(H.balcony) && rnd() < 0.2,
      };
      front(b, f, L, h, q);
      if (H.barn && has(H.door)) barnDoor(b, f, h);
      if (H.church) churchSide(b, f, k, L, h, o);
      if (H.tower) towerSide(b, f, k, L, h, o);
      if (H.ruin) ruinSide(b, f, k, L, h, o, has(H.door));
      f.pop();
      b.pop();
    };
    side('s', 0, d / 2, 0, w);
    side('n', 0, -d / 2, PI, w);
    side('e', w / 2, 0, PI / 2, d);
    side('w', -w / 2, 0, -PI / 2, d);
    if (H.roof === 'flat') {
      const T = trimM();
      b.quad(
        H.ruin ? vm('stone', { macro: 0.3, tile: 1.6 }) : vm('tiles', { macro: 0.25, tile: 1.5 }),
        [-w / 2, h, d / 2],
        [w / 2, h, d / 2],
        [w / 2, h, -d / 2],
        [-w / 2, h, -d / 2],
        H.ruin ? '#a89c86' : '#c98a66',
      );
      for (const [x, z, l, ry] of [
        [0, d / 2 - 0.12, w, 0],
        [0, -d / 2 + 0.12, w, 0],
        [w / 2 - 0.12, 0, d, PI / 2],
        [-w / 2 + 0.12, 0, d, PI / 2],
      ]) {
        b.at(x, h, z, ry);
        b.box(W, 0, 0.11, 0, l, 0.22, 0.24, color, 'yY');
        b.box(T, 0, 0.25, 0, l + 0.08, 0.06, 0.32, o.trim);
        b.pop();
      }
    } else {
      roof(b, f, H, o);
      if (H.chimney || (!H.church && !H.tower && !H.barn && H.seed % 2)) {
        const along = H.roof === 'z' ? 0 : w * 0.26;
        const back = H.roof === 'z' ? d * 0.28 : 0;
        const off = H.roof === 'hip' ? 0 : 0.7;
        chimney(b, H.roof === 'z' ? off : along, h + H.rise - 0.25, H.roof === 'z' ? back : off, o);
      }
      if (H.church)
        b.at(0, h + H.rise, -d / 2 - 0.1)
          .box(trimM(), 0, 0.7, 0, 0.12, 1.4, 0.12, '#8c8578')
          .box(trimM(), 0, 1, 0, 0.7, 0.12, 0.12, '#8c8578')
          .pop();
      if (H.tower) spire(b, H);
    }
    f.pop();
    b.pop();
  }
  function barnDoor(b, f, h) {
    const P = vm('planks', { macro: 0.15, tile: 0.8 });
    const hh = Math.min(3.1, h - 0.7);
    for (const s of [-1, 1]) {
      b.box(P, s * 0.98, hh / 2, 0.06, 1.9, hh, 0.1, '#6e3a2a', 'z');
      f.box(P, s * 0.98, 0.25, 0.13, 1.9, 0.2, 0.05, '#80483a', 'z');
      f.box(P, s * 0.98, hh - 0.25, 0.13, 1.9, 0.2, 0.05, '#80483a', 'z');
      f.at(s * 0.98, hh / 2, 0.13, 0, 0, s * 0.95);
      f.box(P, 0, 0, 0, 0.18, hh * 1.02, 0.05, '#80483a', 'z');
      f.pop();
      for (const y of [0.5, hh - 0.5]) f.box(iron(), s * 1.75, y, 0.16, 0.4, 0.07, 0.03, '#2a2a2a');
    }
    b.box(P, 0, hh + 0.12, 0.09, 4.2, 0.18, 0.16, '#5a4433');
  }
  /** A round-headed opening w wide, its straight sides hh high, drawn on a wall at depth z. */
  function arch(b, m, x, y, z, w, hh, color, uv) {
    const pts = [
      [x - w / 2, y, z],
      [x + w / 2, y, z],
    ];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * PI;
      pts.push([x + (Math.cos(a) * w) / 2, y + hh + (Math.sin(a) * w) / 2, z]);
    }
    face(b, m, pts, uv ? pts.map((p) => [(p[0] - x) / w + 0.5, (p[1] - y) / (hh + w / 2)]) : null, color);
  }
  function archRing(b, x, y, z, w, hh, t, color, deep = 0.12) {
    const T = trimM();
    for (const s of [-1, 1])
      b.box(T, x + s * (w / 2 + t / 2), y + hh / 2, z + deep / 2, t, hh, deep, color, 'z');
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * PI;
      const r = w / 2 + t / 2;
      b.at(x + Math.cos(a) * r, y + hh + Math.sin(a) * r, z + deep / 2, 0, 0, a - PI / 2);
      b.box(T, 0, 0, 0, (PI * (r + t / 2)) / n + 0.01, t, deep + (i === 4 ? 0.05 : 0), color, 'z');
      b.pop();
    }
  }
  const LEAD = () => plain({ rough: 0.18, metal: 0.35, env: 1.4 });
  function churchSide(b, f, k, L, h, o) {
    if (k === 's' || k === 'n') {
      // the west front: a rose window over the portal
      if (k === 'n') {
        arch(b, LEAD(), 0, 2.2, 0.03, 1.4, 2.4, '#33424a');
        archRing(b, 0, 2.2, 0.02, 1.4, 2.4, 0.2, o.trim);
      } else {
        arch(b, vm('planks', { tile: 0.8 }), 0, 0, 0.04, 1.7, 2.1, '#5a3420');
        archRing(b, 0, 0, 0.02, 1.7, 2.1, 0.28, o.trim, 0.2);
        archRing(b, 0, 0, 0.02, 2.2, 2.1, 0.18, '#b8ad98', 0.12);
        b.cyl(LEAD(), 0, h - 0.4, 0.05, 0.95, 0.95, 0.04, '#3a4a5a', 28, PI / 2);
        f.geo(
          trimM(),
          REAL.shape('rose', () => new THREE.TorusGeometry(1, 0.13, 8, 32)),
          o.trim,
          0,
          h - 0.4,
          0.06,
        );
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * PI * 2;
          f.bar(
            trimM(),
            [0, h - 0.4, 0.09],
            [Math.cos(a) * 0.95, h - 0.4 + Math.sin(a) * 0.95, 0.09],
            0.035,
            o.trim,
            5,
          );
        }
        f.ball(trimM(), 0, h - 0.4, 0.09, 0.14, o.trim, 10);
      }
      return;
    }
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * L;
      arch(b, LEAD(), x, 2.1, 0.03, 0.95, 2.3, '#2c3a40');
      archRing(b, x, 2.1, 0.02, 0.95, 2.3, 0.17, o.trim);
      f.box(iron(), x, 3.4, 0.05, 0.03, 2.9, 0.03, '#1d2022');
      for (let y = 2.5; y < 4.6; y += 0.5) f.box(iron(), x, y, 0.05, 0.95, 0.03, 0.03, '#1d2022');
      f.box(trimM(), x, 2.02, 0.08, 1.4, 0.14, 0.22, o.trim, 'z');
    }
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * (L - 0.7);
      b.box(o.W, x, h * 0.36, 0.2, 0.6, h * 0.72, 0.4, o.color, 'zyY');
      b.at(x, h * 0.72, 0.2, 0, 0.5);
      b.box(trimM(), 0, 0.05, 0, 0.66, 0.1, 0.6, o.trim);
      b.pop();
    }
  }
  const clockM = (() => {
    let m = null;
    return () => {
      if (m) return m;
      const t = canvasTex(256, 256, (g) => {
        g.fillStyle = '#efe8d6';
        g.fillRect(0, 0, 256, 256);
        g.translate(128, 128);
        g.strokeStyle = g.fillStyle = '#26221c';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(0, 0, 118, 0, 7);
        g.stroke();
        g.font = '700 27px Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => {
          g.save();
          g.rotate((i / 12) * PI * 2);
          g.fillText(s, 0, -94);
          g.restore();
        });
        for (const [a, l, w] of [
          [(16.67 / 12) * PI * 2, 58, 10],
          [(40 / 60) * PI * 2, 88, 6],
        ]) {
          g.save();
          g.rotate(a);
          g.fillRect(-w / 2, -l, w, l + 14);
          g.restore();
        }
      });
      return (m = REAL.patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, vertexColors: true })));
    };
  })();
  function towerSide(b, f, k, L, h, o) {
    const T = trimM();
    for (const y of [4.6, 9.2, h - 0.2]) b.box(T, 0, y, 0.09, L + 0.3, 0.26, 0.28, o.trim, 'z');
    for (const s of [-1, 1]) b.box(T, s * (L / 2 - 0.3), h / 2, 0.05, 0.6, h, 0.1, '#b8ad98', 'zyY');
    // the belfry: louvres in a pair of arches
    for (const s of [-0.82, 0.82]) {
      arch(b, plain({ rough: 1 }), s, h - 3.9, 0.02, 1.05, 2.1, '#17130f');
      archRing(b, s, h - 3.9, 0.02, 1.05, 2.1, 0.18, o.trim);
      for (let y = h - 3.7; y < h - 1.4; y += 0.3) {
        b.at(s, y, 0.08, 0, 0.6);
        b.box(vm('planks', { tile: 0.8 }), 0, 0, 0, 1.02, 0.03, 0.22, '#5d4a3a');
        b.pop();
      }
    }
    const g = REAL.shape('dial', () => new THREE.CircleGeometry(1, 32));
    b.geo(clockM(), g, null, 0, 7, 0.09, 0, 0, 0, 0.92);
    f.geo(
      T,
      REAL.shape('dialring', () => new THREE.TorusGeometry(1, 0.1, 8, 36)),
      o.trim,
      0,
      7,
      0.08,
      0,
      0,
      0,
      0.96,
    );
    arch(b, LEAD(), 0, 2.4, 0.03, 0.5, 1.1, '#2c3a40');
    archRing(b, 0, 2.4, 0.02, 0.5, 1.1, 0.13, o.trim);
    if (k === 's' || k === 'n') {
      arch(b, vm('planks', { tile: 0.8 }), 0, 0, 0.05, 1.05, 1.7, '#4c2f1e');
      archRing(b, 0, 0, 0.03, 1.05, 1.7, 0.2, o.trim, 0.16);
    }
  }
  function spire(b, H) {
    const y = H.h + H.rise;
    b.ball(iron(), 0, y + 0.1, 0, 0.22, '#b08d45', 14);
    b.cyl(iron(), 0, y + 0.8, 0, 0.03, 0.03, 1.4, '#3a3a38', 6);
    b.box(iron(), 0, y + 1.1, 0, 0.6, 0.06, 0.06, '#3a3a38');
  }
  function ruinSide(b, f, k, L, h, o, door) {
    // an old watch tower: a door, slits, ivy
    if (door) {
      arch(b, plain({ rough: 1 }), 0, 0, 0.02, 1.1, 1.5, '#1a1511');
      archRing(b, 0, 0, 0.01, 1.1, 1.5, 0.24, '#b3a88f', 0.14);
    } else b.box(plain({ rough: 1 }), 0, h * 0.55, 0.01, 0.22, 1, 0.02, '#1a1511', 'z');
    ivy(f, -L / 2 + 0.2, L * 0.5, h * 0.9, o.rnd);
  }
  return {
    build,
    face,
    lathe,
    posy,
    arch,
    archRing,
    FLOWERS,
    bloomM,
    signM,
    iron,
    timber,
    trimM,
    tiles,
    plain,
    half,
    shadeOf,
  };
})();
