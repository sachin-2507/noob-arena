/* The ground and the lake: meadows, beaches, trodden paths, grass and flowers that stand up round the camera and lie
   down where an otter goes, trees near and far. Heights all come from map.js, so what you see is what you walk on. */

/** Where the otters are: grass bends away from them. x, z, how strongly. */
const PAWS = { value: Array.from({ length: 8 }, () => new V3()) };
const LAND = (() => {
  const { LOW, C, mat, U, RECIPES } = REAL;
  const PI = Math.PI;
  const c01 = (x) => clamp(x, 0, 1);
  const root = new THREE.Group();
  scene.add(root);

  /* ---------------- surfaces of our own ---------------- */
  const { cloud, grain, streak, blob, at: px } = REAL.noise;
  const S = 512;
  /** A height picture that joins up at its edges. */
  const relief = (seed, base, n, one) => {
    let d = null;
    return () => {
      if (d) return d;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = base;
      g.fillRect(0, 0, S, S);
      const r = REAL.rng(seed);
      for (let i = 0; i < n; i++) {
        const [x, y] = [r() * S, r() * S];
        const [R, f] = one(g, r, i / n);
        for (const dx of x < R ? [0, S] : x > S - R ? [0, -S] : [0])
          for (const dy of y < R ? [0, S] : y > S - R ? [0, -S] : [0]) {
            g.save();
            g.translate(x + dx, y + dy);
            f();
            g.restore();
          }
      }
      const p = g.getImageData(0, 0, S, S).data;
      return (d = Float32Array.from({ length: S * S }, (_, i) => p[i * 4] / 255));
    };
  };
  const lawn = relief(74, '#1c1c1c', 9500, (g, r, t) => {
    const v = Math.round(48 + 180 * t * (0.45 + r() * 0.55));
    const [l, a, w, bend] = [8 + r() * 15, r() * 6.283, 0.9 + r() * 1.3, (r() - 0.5) * 8];
    return [
      26,
      () => {
        g.rotate(a);
        g.strokeStyle = `rgb(${v},${v},${v})`;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(l / 2, bend, l, 0);
        g.stroke();
      },
    ];
  });
  // small hollows left by feet, half filled in again
  const trod = relief(29, '#808080', 420, (g, r) => {
    const [R, a, k, v] = [7 + r() * 13, r() * 6.28, 0.55 + r() * 0.4, 0.12 + r() * 0.3];
    return [
      44,
      () => {
        g.rotate(a);
        g.scale(1, k);
        const q = g.createRadialGradient(0, R * 0.15, 0, 0, 0, R * 2);
        q.addColorStop(0, `rgba(40,40,40,${v})`);
        q.addColorStop(0.45, `rgba(70,70,70,${v * 0.8})`);
        q.addColorStop(0.62, `rgba(190,190,190,${v * 0.7})`);
        q.addColorStop(1, 'rgba(128,128,128,0)');
        g.fillStyle = q;
        g.fillRect(-R * 2, -R * 2, R * 4, R * 4);
      },
    ];
  });
  const rgb = (o, r, g, b, v = 1) => {
    o.r = (r / 255) * v;
    o.g = (g / 255) * v;
    o.b = (b / 255) * v;
  };
  Object.assign(RECIPES, {
    turf: {
      tile: 1.5,
      rough: 0.96,
      bump: 1.7,
      px(o, x, y) {
        const l = px(lawn(), x, y);
        const dry = c01(sstep(0.55, 0.8, px(cloud(), x + 200, y + 77)) + (px(blob(), x, y) - 0.5) * 0.4);
        rgb(
          o,
          lerp(84, 128, dry),
          lerp(112, 124, dry),
          lerp(47, 66, dry),
          0.3 + l + (px(grain(), x, y) - 0.5) * 0.12,
        );
        o.h = l;
      },
    },
    beach: {
      tile: 2.6,
      rough: 0.95,
      bump: 1.5,
      px(o, x, y) {
        const p = px(trod(), x, y);
        const g = px(grain(), x, y);
        const n = px(cloud(), x, y);
        const rip = 0.5 + 0.5 * Math.sin((y + px(blob(), x, y) * 46) * 0.1227 * 2);
        const speck = sstep(0.82, 0.9, px(grain(), x * 3 + 7, y * 3)) * 0.22;
        rgb(o, 205, 186, 152, 0.68 + (p - 0.5) * 0.5 + (g - 0.5) * 0.26 + (n - 0.5) * 0.14 - speck);
        o.h = p * 0.8 + g * 0.1 + rip * 0.07;
      },
    },
    gravel: {
      tile: 1.8,
      rough: 0.85,
      bump: 2.2,
      px(o, x, y) {
        RECIPES.dirt.px(o, (x * 2) % S, (y * 2) % S);
        const n = px(streak(), y, x);
        o.r = o.r * 0.98 + n * 0.05;
        o.g = o.g * 0.98 + n * 0.05;
        o.b = o.b * 0.98 + n * 0.05;
      },
    },
  });

  /** A sheet that thins out raggedly, not along a drawn line (its vertex alpha says how thick it lies). */
  function ragged(m, wild, depth) {
    const [before, key] = [m.onBeforeCompile, m.customProgramCacheKey];
    m.onBeforeCompile = function (sh, r) {
      before.call(this, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float e = rlNoise( vRlT.xz * 1.9 ) * 0.5 + rlNoise( vRlT.xz * 7.3 ) * 0.32 + rlNoise( vRlT.xz * 23.0 ) * 0.18;
  diffuseColor.a = smoothstep( 0.32, 0.66, vColor.a + ( e - 0.5 ) * ${wild.toFixed(2)} * step( vColor.a, 0.985 ) );
}`,
      );
    };
    m.customProgramCacheKey = function () {
      return `ragged${wild}${key.call(this)}`;
    };
    m.depthWrite = false;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -depth;
    m.polygonOffsetUnits = -depth * 2;
    return m;
  }
  const loose = (name, wild, depth, o = {}) =>
    ragged(
      mat(name, { vc: true, matte: true, transparent: true, opacity: 1, macro: 0.25, layer: depth, ...o }),
      wild,
      depth,
    );
  const geoOf = ({ pos, nor, col, uv, idx }, n = 3) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Float32Array((pos.length / 3) * 2), 2));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, n));
    const long = pos.length / 3 > 65535;
    g.setIndex(long ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    return g;
  };

  /* ---------------- trees ---------------- */
  const trees = MAP.trees.slice();
  {
    const rnd = REAL.rng(1234);
    const far = LOW ? 700 : 2600;
    for (let k = 0, got = 0; k < far * 14 && got < far; k++) {
      const a = rnd() * 6.2832;
      const r = 139 + 400 * rnd() ** 1.15;
      const m = Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)));
      const [x, z] = [(Math.sin(a) * r) / m, (Math.cos(a) * r) / m];
      const y = FAR.outside(x, z);
      if (y < 0.1 || FAR.shore(x, z) < 12) continue;
      const slope =
        Math.hypot(
          FAR.outside(x + 8, z) - FAR.outside(x - 8, z),
          FAR.outside(x, z + 8) - FAR.outside(x, z - 8),
        ) / 16;
      const wood = Math.max(FAR.woods(x, z, y, slope), r / m < 175 ? 0.42 * rnd() : 0);
      if (wood < 0.3) continue;
      got++;
      const kind = rnd() < 0.25 + y / 130 ? 'pine' : rnd() < 0.15 ? 'birch' : 'oak';
      trees.push({ kind, x, y: y - 0.3, z, s: 0.85 + rnd() * 0.6, sy: 0.9 + rnd() * 0.25, ry: rnd() * 6.28 });
    }
    // bushes: along the edge of the land, round the houses out there, in the corners of the fields
    const bush = (x, z, s) => {
      if (inLake(x, z) || !spotFree(clamp(x, -133, 133), clamp(z, -133, 133), 0.8)) return;
      trees.push({
        kind: 'bush',
        x,
        y: terrainH(x, z) - 0.1,
        z,
        s,
        sy: 0.85 + rnd() * 0.3,
        ry: rnd() * 6.28,
      });
    };
    for (let t = -138; t < 138; t += LOW ? 4 : 2.3)
      for (const [x, z] of [
        [t, -138.4],
        [-138.4, t],
        [t, 138.4],
        [138.4, t],
      ])
        if (Math.sin(t * 0.13 + x) + rnd() > 0.1 && FAR.shore(x, z) > 9)
          bush(x + (rnd() - 0.5) * 1.6, z + (rnd() - 0.5) * 1.6, 1.1 + rnd() * 0.9);
    for (let i = 0; i < (LOW ? 60 : 150); i++) {
      const [x, z] = [(rnd() - 0.5) * 264, (rnd() - 0.5) * 264];
      if (paved(x, z) || shoreD(x, z) < 11 || Math.sin(x * 0.09) * Math.cos(z * 0.08) < 0.25) continue;
      bush(x, z, 0.8 + rnd() * 0.9);
    }
  }
  const shade = (() => {
    const cells = new Map();
    for (const t of trees) {
      const r = (t.kind === 'bush' ? 1.3 : t.kind === 'pine' ? 2.9 : 3.6) * t.s;
      const key = `${Math.floor(t.x / 6)},${Math.floor(t.z / 6)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push([t.x, t.z, r]);
    }
    return (x, z) => {
      const [i, j] = [Math.floor(x / 6), Math.floor(z / 6)];
      let k = 0;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const [tx, tz, r] of cells.get(`${i + a},${j + b}`) || []) {
            const d = Math.hypot(tx - x, tz - z) / r;
            if (d < 1.5) k += (1 - d / 1.5) ** 1.2;
          }
      return Math.min(1, k * 1.25);
    };
  })();

  /* ---------------- what lies where ---------------- */
  /** Trodden paths: from the town out to the farms, the beaches and the woods. */
  const PATHS = [
    [-98, -35, -104, -34, -110, -32, -112, -27, -112, -10, -113, 2, -108, 22, -112, 38],
    [-98, -65, -108, -58, -110, -44, -110, -32],
    [-35, -98, -38, -106, -40, -110, -36, -111],
    [-38, -106, -56, -112, -70, -120, -84, -132],
    [28, -35, 40, -33, 52, -32, 61, -21, 66, -20, 78, -14, 88, -16, 104, -20, 124, -28],
    [66, -20, 72, -9, 78, 4],
    [52, -32, 70, -48, 88, -62, 103, -71, 120, -76],
    [-1, 45, -6, 52, -8, 64, -13, 78, -14.6, 90, -26, 100, -50, 98, -62, 94, -74, 92, -92, 100, -112, 112],
    [-8, 64, 1, 66, 5, 72],
    [-65, 28, -66, 46, -70, 60, -68, 74, -62, 90],
    [45, -2, 52, -8, 60, -6, 72, 3],
  ];
  const segs = PATHS.flatMap((p) => {
    const out = [];
    for (let i = 0; i < p.length - 2; i += 2) out.push([p[i], p[i + 1], p[i + 2], p[i + 3]]);
    return out;
  });
  const pathD = (x, z) => {
    let best = 99;
    const [wx, wz] = [x + 1.1 * Math.sin(z * 0.23), z + 1.1 * Math.sin(x * 0.21 + 1)];
    for (const [a, b, c, d] of segs) {
      const [ux, uz] = [c - a, d - b];
      const t = c01(((wx - a) * ux + (wz - b) * uz) / (ux * ux + uz * uz));
      best = Math.min(best, Math.hypot(wx - a - ux * t, wz - b - uz * t));
    }
    // yards: round the farm, the camp's fire, the pads and doors
    for (const [a, b, r] of [
      [-110, -44, 5],
      [-114, -14, 3.6],
      [-14.6, 90, 3.6],
      [62, -20.6, 3],
      [-60.5, 92, 2.6],
      [106, -72.6, 2.4],
      [-40, -110, 3],
    ])
      best = Math.min(best, Math.max(0, Math.hypot(x - a, z - b) - r));
    return best;
  };
  /** Lawns inside the town: the park, the churchyard. 1 where it is grass. */
  const lawnAt = (x, z) => {
    const inBlock = (cx, cz) => Math.max(Math.abs(x - cx), Math.abs(z - cz)) < 9.6;
    if (inBlock(-50, -50)) {
      const [u, v] = [x + 50, z + 50];
      if (
        Math.hypot(u, v) < 4.6 ||
        (Math.abs(u) < 1.3 && Math.abs(v) < 9.8) ||
        (Math.abs(v) < 1.3 && Math.abs(u) < 9.8)
      )
        return 0;
      return 1;
    }
    if (inBlock(-20, -50)) return Math.abs(x + 20) > 5.6 ? 1 : 0;
    return 0;
  };

  const E0 = -170;
  const nx = 341;
  const n = nx * nx;
  const H = new Float32Array(n); // the ground
  const tone = new Float32Array(n * 3);
  const tall = new Float32Array(n);
  const sandy = new Float32Array(n);
  const worn = new Float32Array(n);
  const dim = new Float32Array(n);
  const sunk = new Float32Array(n); // the ground as drawn: a little lower where paving lies on it
  {
    const k0 = new THREE.Color();
    const [green, lush, dry, dark] = ['#ffffff', '#d3ecbb', '#f1dfa6', '#5d6a4d'].map((h) => C(h));
    for (let j = 0, k = 0; j < nx; j++)
      for (let i = 0; i < nx; i++, k++) {
        const [x, z] = [E0 + i, E0 + j];
        const pave = paved(x, z);
        const y = (H[k] = terrainH(x, z));
        sunk[k] = pave && y > -0.3 ? -0.06 : y;
        const side = shoreD(x, z);
        const p = pave ? 99 : pathD(x, z);
        const sh = (dim[k] = shade(x, z));
        const n1 = Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2) * 0.5 + 0.5;
        const n2 = Math.sin(x * 0.17 - z * 0.13) * Math.sin(x * 0.07 + z * 0.19) * 0.5 + 0.5;
        const rag = Math.sin(x * 0.31 + z * 0.17) + Math.sin(z * 0.43 - x * 0.12);
        sandy[k] = pave ? 0 : sstep(12.5 + rag, 7.5 + rag, side);
        const court = Math.max(Math.abs(x - 78) - 10, Math.abs(z + 4) - 6);
        sandy[k] = Math.max(sandy[k], sstep(2, -0.5, court));
        worn[k] = sstep(1.9, 0.7, p);
        k0.copy(green)
          .lerp(lush, c01(n1 * 0.8))
          .lerp(dry, c01(n2 * 0.5 + sstep(1.5, 4, y) * 0.3 + sstep(16, 8, side) * 0.5))
          .lerp(dark, sh * 0.8);
        tone.set([k0.r, k0.g, k0.b], k * 3);
        // short round the town, long in the meadows, none on sand and paths; dune grass where the beach ends
        const edge = Math.max(-98.2 - x, x - (z > -2 ? 46 : 28.2), -98.2 - z, z - (x > -2 ? 46 : 28.2));
        tall[k] = pave
          ? lawnAt(x, z) * 0.26
          : lerp(0.3, 0.55 + 0.45 * sstep(0.45, 0.75, n2 * 0.5 + n1 * 0.5), sstep(3, 20, edge)) *
            sstep(0.5, 2.6, p) *
            (1 - sstep(0.15, 0.75, sandy[k])) *
            (1 - sh * 0.5);
      }
  }

  /* ---------------- the ground itself ---------------- */
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  {
    const h = (i, j) => H[clamp(j, 0, nx - 1) * nx + clamp(i, 0, nx - 1)];
    for (let j = 0, k = 0; j < nx; j++)
      for (let i = 0; i < nx; i++, k += 3) {
        pos.set([E0 + i, sunk[k / 3], E0 + j], k);
        // (where the lake is deep under the quay the ground beside it stays level)
        const flat = paved(E0 + i, E0 + j);
        const a = flat ? 0 : (h(i - 1, j) - h(i + 1, j)) / 2;
        const b = flat ? 0 : (h(i, j - 1) - h(i, j + 1)) / 2;
        const l = 1 / Math.hypot(a, b, 1);
        nor.set([a * l, l, b * l], k);
      }
  }
  const cells = []; // the squares of ground that are drawn, for sheets laid over them
  {
    // in blocks: one draw call each, so what is behind you costs nothing
    const B = 68;
    const step = LOW ? 2 : 1;
    const ground = mat('turf', { vc: true, macro: 0.3, matte: true });
    for (let bj = 0; bj < 5; bj++)
      for (let bi = 0; bi < 5; bi++) {
        const o = { pos: [], nor: [], col: [], idx: [] };
        const id = new Map();
        const at2 = (k) => {
          if (!id.has(k)) {
            id.set(k, o.pos.length / 3);
            o.pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
            o.nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]);
            o.col.push(tone[k * 3], tone[k * 3 + 1], tone[k * 3 + 2]);
          }
          return id.get(k);
        };
        for (let j = bj * B; j < (bj + 1) * B; j += step)
          for (let i = bi * B; i < (bi + 1) * B; i += step) {
            const [x, z] = [E0 + i, E0 + j];
            const s = step;
            if (paved(x, z) && paved(x + s, z) && paved(x, z + s) && paved(x + s, z + s)) continue;
            const k = j * nx + i;
            cells.push(k);
            const [b, d, e] = [k + s, k + nx * s, k + nx * s + s];
            o.idx.push(at2(k), at2(d), at2(b), at2(b), at2(d), at2(e));
          }
        if (!o.idx.length) continue;
        const m = new THREE.Mesh(geoOf(o), ground);
        m.receiveShadow = true;
        root.add(m);
      }
  }
  const step = LOW ? 2 : 1;
  /** A sheet of something else over the ground, a[k] thick at grid point k. */
  const sheet = (m, a, tint, order) => {
    const id = new Map();
    const o = { pos: [], nor: [], col: [], idx: [] };
    const q = new THREE.Color();
    const at2 = (k) => {
      if (!id.has(k)) {
        id.set(k, o.pos.length / 3);
        o.pos.push(pos[k * 3], pos[k * 3 + 1] + 0.012, pos[k * 3 + 2]);
        o.nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]);
        tint(q, k);
        o.col.push(q.r, q.g, q.b, a(k));
      }
      return id.get(k);
    };
    for (const k of cells) {
      const [b, d, e] = [k + step, k + nx * step, k + nx * step + step];
      if (a(k) + a(b) + a(d) + a(e) <= 0.02) continue;
      o.idx.push(at2(k), at2(d), at2(b), at2(b), at2(d), at2(e));
    }
    const s = new THREE.Mesh(geoOf(o, 4), m);
    s.receiveShadow = true;
    s.renderOrder = order;
    root.add(s);
  };
  {
    const litter = C('#c9b996');
    sheet(
      loose('forest', 0.9, 1, { tile: 3 }),
      (k) => sstep(0.3, 0.85, dim[k]) * (sandy[k] > 0.3 ? 0 : 1),
      (q) => q.copy(litter),
      -9,
    );
    const [sand, damp, deep] = [C('#ffffff'), C('#94876f'), C('#58625a')];
    sheet(
      loose('beach', 0.75, 2, { macro: 0.12 }),
      (k) => sandy[k],
      (q, k) => {
        // wet and dark where the water laps, darker under it
        const up = H[k] - WATER_Y;
        q.copy(sand)
          .lerp(damp, sstep(0.3, 0.04, up))
          .lerp(deep, sstep(-0.3, -2.4, up));
      },
      -8,
    );
    const earth = C('#cbb79a');
    sheet(
      loose('gravel', 0.85, 3),
      (k) => worn[k] * 0.95,
      (q) => q.copy(earth),
      -7,
    );
  }

  /* ---------------- pictures of all that, for the shaders ---------------- */
  const heights = new THREE.DataTexture(H, nx, nx, THREE.RedFormat, THREE.FloatType);
  heights.needsUpdate = true;
  const info = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) {
    for (let q = 0; q < 3; q++) info[k * 4 + q] = c01(Math.sqrt(tone[k * 3 + q]) * 0.8) * 255;
    info[k * 4 + 3] = c01(tall[k]) * 255;
  }
  const cover = new THREE.DataTexture(info, nx, nx, THREE.RGBAFormat);
  cover.minFilter = cover.magFilter = THREE.LinearFilter;
  cover.needsUpdate = true;
  const HIGH = `uniform highp sampler2D uHigh;
float highAt( vec2 p ) {
  vec2 q = clamp( p - ${E0.toFixed(1)}, vec2( 0.0 ), vec2( ${nx - 1}.0 ) - 0.001 );
  ivec2 i = ivec2( floor( q ) ); vec2 f = fract( q );
  float a = texelFetch( uHigh, i, 0 ).r, b = texelFetch( uHigh, i + ivec2( 1, 0 ), 0 ).r;
  float c = texelFetch( uHigh, i + ivec2( 0, 1 ), 0 ).r, d = texelFetch( uHigh, i + ivec2( 1, 1 ), 0 ).r;
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
}`;

  /* ---------------- the lake ---------------- */
  const LAKE = { swell: { value: 1 } };
  /** Rings spreading over the water: x, z, how old, how strong (effects.js sets them off). */
  const rings = Array.from({ length: LOW ? 4 : 10 }, () => new THREE.Vector4(0, 0, 0, 0));
  {
    const m = REAL.water({ color: '#0f3138', waves: 0.62, rough: 0.055, env: 1.3 });
    m.transparent = true;
    m.depthWrite = false;
    const flow = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      flow(sh, r);
      sh.uniforms.uHigh = { value: heights };
      sh.uniforms.uSwell = LAKE.swell;
      sh.uniforms.uRings = { value: rings };
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nuniform float uSwell;\nuniform vec4 uRings[ ${rings.length} ];\n${HIGH}`,
        )
        // far off the ripples run together: flatter, but rougher, which is what makes the long glitter of the sun
        .replace(
          'vec2 n = ( a.xy + b.xy * 1.3 + c.xy * 0.6 ) * rlAmp;',
          `float away = length( vRlW - cameraPosition );
  vec3 g2 = texture2D( normalMap, q * 0.011 + rlTime * vec2( 0.004, 0.002 ) ).xyz * 2.0 - 1.0;
  float gusts = 0.55 + 0.9 * smoothstep( -0.3, 0.4, g2.x );
  vec2 n = ( a.xy + b.xy * 1.3 + c.xy * 0.6 * smoothstep( 60.0, 8.0, away ) ) * rlAmp * gusts * uSwell * mix( 1.0, 0.42, smoothstep( 25.0, 420.0, away ) );
  if ( away < 70.0 )
    for ( int i = 0; i < ${rings.length}; i ++ ) {
      vec4 g = uRings[ i ];
      if ( g.w <= 0.0 ) continue;
      vec2 d = q - g.xy;
      float l = length( d ) + 0.001, front = 0.1 + g.z * 1.9;
      float w = ( l - front ) / ( 0.16 + g.z * 0.42 );
      n += d / l * sin( ( l - front ) * 11.0 / ( 0.7 + g.z * 0.6 ) ) * exp( - w * w ) * g.w * exp( - g.z * 1.3 ) * 0.75;
    }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor += 0.13 * smoothstep( 20.0, 380.0, length( vRlW - cameraPosition ) );',
        )
        // the picture of the sky knows nothing of the shore: woods lowest, then the mountains, stand in the water too
        .replace(
          '#include <lights_fragment_maps>',
          `#include <lights_fragment_maps>
{
  vec3 rw = inverseTransformDirection( reflect( - geometry.viewDir, geometry.normal ), viewMatrix );
  float az = atan( rw.z, rw.x );
  float ridge = 0.2 + 0.05 * sin( az * 5.0 + 1.0 ) + 0.035 * sin( az * 13.0 ) + 0.02 * sin( az * 31.0 + 2.0 );
  float up = max( rw.y, 0.0 );
  vec3 hills = mix( vec3( 0.07, 0.115, 0.085 ), vec3( 0.36, 0.42, 0.47 ), smoothstep( 0.02, 0.13, up ) );
  radiance = mix( hills, radiance, smoothstep( ridge - 0.07, ridge + 0.09, up ) * 0.94 + 0.06 );
}`,
        )
        .replace(
          '#include <color_fragment>',
          `{
  vec2 q = vRlW.xz;
  vec2 w1 = texture2D( normalMap, q * 0.13 ).xy - 0.5, w2 = texture2D( normalMap, q * 0.47 + rlTime * vec2( 0.05, 0.03 ) ).xy - 0.5;
  bool in2 = max( abs( q.x ), abs( q.y ) ) < 169.0;
  float bed = in2 ? highAt( q ) : -4.0;
  // the waterline creeps up the sand and slides back
  float lap = sin( rlTime * 0.8 + q.x * 0.21 + q.y * 0.17 ) * 0.035 * smoothstep( -1.6, -0.9, bed );
  float deep = vRlW.y - bed + ( w1.x + w1.y ) * 0.1 + ( w2.x + w2.y ) * 0.05 + lap;
  float t = smoothstep( 0.05, 1.5, deep );
  diffuseColor.rgb *= mix( vec3( 2.6, 2.3, 1.7 ), vec3( 1.0 ), t );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012, 0.07, 0.075 ), smoothstep( 0.8, 3.0, deep ) * 0.45 );
  diffuseColor.a = smoothstep( 0.0, 0.06, deep ) * mix( 0.22, 0.965, t );
  float froth = smoothstep( 0.0, 0.03, deep ) * smoothstep( 0.15, 0.03, deep ) * smoothstep( 0.02, 0.2, abs( w2.x ) + abs( w1.y ) );
  float second = smoothstep( 0.05, 0.0, abs( deep - 0.3 - 0.05 * sin( rlTime * 0.8 + q.x * 0.21 + q.y * 0.17 - 1.4 ) ) ) * smoothstep( 0.05, 0.24, abs( w2.y ) + abs( w1.x ) );
  float foam = max( froth * 0.75, second * 0.35 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.8, 0.82, 0.8 ), foam );
  diffuseColor.a = max( diffuseColor.a, foam * 0.7 );
}`,
        );
    };
    m.customProgramCacheKey = () => 'lake';
    // drawn to the far shore, small squares near by (its own points never move: the ripples are in the shading)
    const g = new THREE.PlaneGeometry(1330, 1330, 8, 8).rotateX(-PI / 2);
    g.translate(1330 / 2 + 3, WATER_Y, 1330 / 2 + 3);
    const near = new THREE.Mesh(g, m);
    near.receiveShadow = true;
    near.renderOrder = 2;
    root.add(near);
    // where the bays bite into the land on either side
    for (const [x, z, w, d] of [
      [-96, 700, 200, 1130],
      [700, -96, 1130, 200],
    ]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), m);
      s.position.set(x + (w === 200 ? -1 : 0), WATER_Y, z + (d === 200 ? -1 : 0));
      s.renderOrder = 2;
      root.add(s);
    }
  }

  /* ---------------- stones along the beaches, reeds in the shallows ---------------- */
  {
    const rnd = REAL.rng(31);
    const b = new REAL.Batch();
    const R = [1, 2, 3, 4].map((s) => REAL.rock(s, LOW ? 8 : 12));
    const stone = REAL.vm('rock', { macro: 0.25 });
    const spot = () => {
      const t = 47 + rnd() * 118;
      return rnd() < 0.5 ? [beachX(t), t, 1, 0] : [t, beachZ(t), 0, 1];
    };
    for (let i = 0; i < (LOW ? 130 : 420); i++) {
      const [sx, sz, ox, oz] = spot();
      const o = (rnd() - 0.45) * 5;
      const [x, z] = [sx + ox * o + (rnd() - 0.5) * 2, sz + oz * o + (rnd() - 0.5) * 2];
      const s = 0.06 + rnd() ** 4 * 0.4;
      const v = 0.72 + rnd() * 0.4;
      b.geo(
        stone,
        R[i % 4],
        new THREE.Color(v, v * 0.98, v * 0.93),
        x,
        terrainH(x, z) - s * 0.16,
        z,
        rnd() * 6,
        0,
        0,
        s,
      );
    }
    root.add(b.build());
    const reeds = [];
    for (let c = 0; c < 26; c++) {
      const [sx, sz, ox, oz] = spot();
      if (Math.sin((sx + sz) * 0.11) < 0.15) continue;
      for (let i = 0; i < (LOW ? 14 : 34); i++) {
        const [x, z] = [sx + (rnd() - 0.5) * 6 + ox * 1.4, sz + (rnd() - 0.5) * 6 + oz * 1.4];
        const y = terrainH(x, z);
        if (y < WATER_Y - 0.75 || y > WATER_Y + 0.22) continue;
        reeds.push([x, y - 0.05, z, 0.8 + rnd() * 0.6]);
      }
    }
    if (reeds.length)
      root.add(REAL.tufts(reeds, { kind: 'blades', color: '#a9b06a', w: 0.55, h: 1.5, sway: 0.09 }));
  }

  /* ---------------- grass that stands up ---------------- */
  const PUSH = `
uniform vec3 uPaw[ 8 ];
vec3 pushed( vec2 p, float reach ) {
  vec2 o = vec2( 0.0 ); float k = 0.0;
  for ( int i = 0; i < 8; i ++ ) {
    if ( uPaw[ i ].z <= 0.0 ) continue;
    vec2 d = p - uPaw[ i ].xy; float l = length( d );
    float w = smoothstep( reach, 0.0, l ) * uPaw[ i ].z;
    o += ( d / max( l, 0.05 ) ) * w; k = max( k, w );
  }
  return vec3( o, k );
}`;
  const eye = { value: new V3() };
  /** A square of tufts that goes along with the camera; every tuft stays where it is until it is far behind, then
   *  turns up in front. min: only where the grass is at least this tall. */
  const field = ({ kind, map, count, size, w, h, min = 0, seed, tint = 1 }) => {
    const r = REAL.rng(seed);
    const o = { pos: [], nor: [], uv: [], col: [], idx: [] };
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI + 0.3;
      const [x, z] = [Math.cos(a) * w * 0.5, Math.sin(a) * w * 0.5];
      const b = i * 4;
      o.pos.push(-x, 0, -z, x, 0, z, x, h, z, -x, h, -z);
      for (let q = 0; q < 4; q++) o.nor.push(0, 1, 0);
      o.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (const v of [0.5, 0.5, 1.12, 1.12]) o.col.push(v, v, v * 0.97);
      o.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g0 = geoOf(o);
    const g = new THREE.InstancedBufferGeometry();
    for (const k of Object.keys(g0.attributes)) g.setAttribute(k, g0.attributes[k]);
    g.setIndex(g0.index);
    const spot = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) spot.set([r() * size, r() * size, r() * 6.283, 0.65 + r() * 0.75], i * 4);
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 4));
    g.instanceCount = count;
    const m = new THREE.MeshStandardMaterial({
      map: map || REAL.leafMat(kind).map,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.9,
      vertexColors: true,
      envMapIntensity: 0.75,
    });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uEye: eye,
        uPaw: PAWS,
        uHigh: { value: heights },
        uCover: { value: cover },
        uTime: U.time,
      });
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aSpot;
uniform vec3 uEye; uniform float uTime; uniform sampler2D uCover;
${HIGH}
${PUSH}
vec4 lwTone;`,
        )
        // (the colour needs what is worked out with the position, so it comes after it)
        .replace('#include <color_vertex>', '')
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed;
{
  float S = ${size.toFixed(1)};
  vec2 p = uEye.xy + mod( aSpot.xy - uEye.xy + S * 0.5, S ) - S * 0.5;
  lwTone = texture2D( uCover, ( p - ${E0.toFixed(1)} + 0.5 ) / ${nx}.0 );
  float d = length( p - uEye.xy );
  float tall = lwTone.a * ${min > 0 ? `smoothstep( ${min.toFixed(2)}, ${(min + 0.15).toFixed(2)}, lwTone.a )` : '1.0'};
  float s = aSpot.w * tall * smoothstep( S * 0.5, S * 0.4, d );
  float cs = cos( aSpot.z ), sn = sin( aSpot.z );
  vec3 q = vec3( position.x * cs + position.z * sn, position.y, position.z * cs - position.x * sn );
  q.xz *= mix( 0.55, 1.0, tall ) * step( 0.05, s );
  q.y *= s;
  float top = position.y / ${h.toFixed(3)};
  float gust = sin( uTime * 1.5 + p.x * 0.17 + p.y * 0.11 ) * 0.5 + 0.5;
  float sway = ( 0.03 + 0.1 * gust ) * sin( uTime * 2.6 + p.x * 0.9 + p.y * 0.7 + aSpot.z ) + gust * 0.07;
  q.xz += vec2( 0.9, 0.45 ) * sway * top * s;
  vec3 k = pushed( p, 0.7 );
  q.xz += k.xy * top * 0.26 * s;
  q.y *= 1.0 - 0.75 * k.z;
  transformed = q + vec3( p.x, highAt( p ) - 0.015, p.y );
}
#include <color_vertex>
vColor.rgb *= mix( vec3( 1.0 ), lwTone.rgb * lwTone.rgb * 1.5625, ${tint.toFixed(2)} ) * ( 0.8 + 0.4 * fract( aSpot.z * 7.31 ) );`,
        );
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
normal = normalize( vNormal );
geometryNormal = normal;`,
      );
      REAL.thin(sh);
    };
    m.customProgramCacheKey = () => `field${size}|${h}|${min}|${tint}`;
    const f = new THREE.Mesh(g, m);
    f.frustumCulled = false;
    f.receiveShadow = !LOW;
    root.add(f);
  };
  const size = LOW ? 36 : 64;
  field({ kind: 'blades', count: LOW ? 3400 : 16000, size, w: 0.62, h: 0.42, seed: 5 });
  // meadow flowers in the long grass: daisies, buttercups, poppies, cornflowers
  const flowers = REAL.cutout(
    256,
    128,
    (g, w, h) => {
      const r = REAL.rng(9);
      for (let i = 0; i < 26; i++) {
        const x = 12 + r() * (w - 24);
        const y = h * (0.06 + r() * 0.5);
        g.strokeStyle = '#4d6b2c';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x + (r() - 0.5) * 16, h);
        g.quadraticCurveTo(x, h * 0.7, x, y);
        g.stroke();
        const k = r();
        const R = 4 + r() * 3.5;
        const daisy = k < 0.5;
        g.fillStyle = daisy ? '#f4f1e6' : k < 0.72 ? '#e8c21c' : k < 0.88 ? '#c4311e' : '#6d7fc4';
        for (let p = 0; p < (daisy ? 9 : 5); p++) {
          g.save();
          g.translate(x, y);
          g.rotate((p / (daisy ? 9 : 5)) * PI * 2);
          if (daisy) g.fillRect(-1.2, 0, 2.4, R);
          else {
            g.beginPath();
            g.arc(R * 0.5, 0, R * 0.55, 0, 7);
            g.fill();
          }
          g.restore();
        }
        g.fillStyle = daisy ? '#e0aa1e' : 'rgba(40,25,5,0.5)';
        g.beginPath();
        g.arc(x, y, R * (daisy ? 0.36 : 0.24), 0, 7);
        g.fill();
      }
    },
    [96, 112, 60],
  );
  field({ map: flowers, count: LOW ? 240 : 1000, size, w: 0.8, h: 0.46, min: 0.72, seed: 6, tint: 0 });

  root.add(FAR.range());
  const wood = REAL.grove(renderer, trees, {
    sun,
    sky: skyLight,
    environment: scene.environment,
    near: LOW ? 26 : 44,
    opts: { oak: { full: 1 }, birch: { full: 0.7 } },
  });
  root.add(wood);

  const way = new V3();
  return {
    lawnAt,
    /** 1 in the middle of a trodden path. */
    pathAt: (x, z) => sstep(1.6, 0.7, pathD(x, z)),
    lake: LAKE,
    rings,
    /** Every frame, once the camera is where it will be. */
    update() {
      camera.getWorldDirection(way);
      const l = Math.hypot(way.x, way.z) || 1;
      const k = LOW ? 12 : 22;
      eye.value.set(camera.position.x + (way.x / l) * k, camera.position.z + (way.z / l) * k, 0);
      wood.userData.update(camera);
    },
  };
})();
orderShaders();
