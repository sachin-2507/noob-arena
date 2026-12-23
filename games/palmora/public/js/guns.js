'use strict';
/* ---------------- the guns ----------------
   Every weapon, built from its real measurements: outlines cut from plate with their edges broken, turned barrels
   you can look down, railed handguards, moulded grips. What moves on a real one (slide, pump, bolt, magazine,
   barrels) is a piece of its own here, so it can move. Gun space, in metres: +z down the barrel, +y up, +x the
   left side, the origin in the middle of the grip where the hand closes. weapons.js holds and fires them. */

// what a part is made of: moulded plastic, anodised alloy, dark steel, wood, rubber, glass, bare steel, paint, cloth
const GUN_K = { poly: 0, alloy: 1, steel: 2, wood: 3, rubber: 4, glass: 5, bright: 6, paint: 7, cloth: 8 };
const WPN_MAT = (() => {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.5,
    envMapIntensity: 0.8,
  });
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec2 aG;\nvarying vec2 vGk;\nvarying vec3 vGp;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGk = aG; vGp = position;');
    s.fragmentShader =
      `varying vec2 vGk;
      varying vec3 vGp;
      float gunR = 0.5, gunM = 0.0;
      float gunH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float gunN(vec3 x) {
        vec3 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(gunH(i), gunH(i + vec3(1, 0, 0)), f.x), mix(gunH(i + vec3(0, 1, 0)), gunH(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(gunH(i + vec3(0, 0, 1)), gunH(i + vec3(1, 0, 1)), f.x), mix(gunH(i + vec3(0, 1, 1)), gunH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }\n` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            float k = floor(vGk.x + 0.5), e = vGk.y;
            vec3 p = vGp + 3.0;
            // the finest grain goes before it can shimmer
            float px = length(fwidth(vGp)), md = 1.0 - smoothstep(0.0003, 0.0012, px), mm = 1.0 - smoothstep(0.004, 0.012, px);
            float n1 = gunN(p * 1500.0) - 0.5, n2 = gunN(p * 110.0), n3 = gunN(p * 24.0);
            // edges rubbed bright by hands, holsters and slings
            float wear = e * smoothstep(0.42, 0.72, n2 * 0.45 + n3 * 0.6) * mm;
            if (k == 0.0) { diffuseColor.rgb *= 1.0 + 0.45 * n1 * md; gunR = 0.6 + 0.14 * (n2 - 0.5) - 0.12 * e; }
            else if (k == 1.0) { diffuseColor.rgb = mix(diffuseColor.rgb * (0.94 + 0.12 * n3), vec3(0.4, 0.41, 0.43), wear * 0.55); gunR = 0.46 + 0.14 * (n2 - 0.5) - 0.14 * wear; gunM = 0.25; }
            else if (k == 2.0) { diffuseColor.rgb = mix(diffuseColor.rgb * (0.9 + 0.2 * n3), vec3(0.5, 0.51, 0.53), wear * 0.6); gunR = 0.36 + 0.16 * (n2 - 0.5) - 0.1 * wear; gunM = 0.4; }
            else if (k == 3.0) {
              float g = gunN(vec3(p.x * 200.0, p.y * 150.0 + n3 * 4.0, p.z * 8.0)), f = gunN(vec3(p.x * 900.0, p.y * 900.0, p.z * 26.0)) - 0.5;
              diffuseColor.rgb *= 0.62 + 0.62 * g + 0.4 * f * md;
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, wear * 0.4);
              gunR = 0.36 + 0.22 * g;
            } else if (k == 4.0) { diffuseColor.rgb *= 1.0 + 0.3 * n1 * md; gunR = 0.88; }
            else if (k == 5.0) { gunR = 0.06; gunM = 0.75; }
            else if (k == 6.0) { diffuseColor.rgb *= 0.9 + 0.2 * gunN(vec3(p.xy * 1300.0, p.z * 40.0)) * md + 0.1 * (1.0 - md); gunR = 0.26 + 0.12 * n2; gunM = 0.6; }
            else if (k == 7.0) { diffuseColor.rgb = mix(diffuseColor.rgb * (0.88 + 0.24 * n3), vec3(0.06, 0.062, 0.065), wear * 0.85); gunR = 0.58 + 0.16 * (n2 - 0.5); gunM = 0.3 * wear; }
            else { diffuseColor.rgb *= 0.8 + 0.4 * (0.5 + 0.5 * sin(p.y * 2600.0) * sin((p.x + p.z) * 2600.0)) * md; gunR = 0.95; }
          }`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gunR, 0.05, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gunM;');
  };
  return m;
})();

/* the kit the guns are made with. Every part is a bag of triangles; at the end their normals are worked out so a
   curve is smooth and an edge is an edge, and each group (the body, and each piece that moves) becomes one shape */
function GUN_kit(q) {
  const groups = {},
    pivots = {};
  let on = 'body';
  const v = new V3(),
    qt = new THREE.Quaternion(),
    eu = new THREE.Euler();
  const mat = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(
      new V3(x, y, z),
      qt.setFromEuler(eu.set(rx, ry, rz)).clone(),
      new V3(sx, sy, sz),
    );
  const part = (c, k, m) => {
    // (the city's own colours are pitched lighter than life, and a thing as dark as a gun would sink to a black shape
    // among them: lifted to match)
    const col = new THREE.Color(c).convertSRGBToLinear(),
      p = { t: [], e: [], c: col.setRGB(col.r ** 0.64, col.g ** 0.64, col.b ** 0.64), k, m };
    (groups[on] = groups[on] || []).push(p);
    return p;
  };
  // a triangle, turned to face (nx, ny, nz)
  const tri = (p, a, b, c, nx, ny, nz, ea = 0, eb = ea, ec = ea) => {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      wx = c[0] - a[0],
      wy = c[1] - a[1],
      wz = c[2] - a[2],
      X = uy * wz - uz * wy,
      Y = uz * wx - ux * wz,
      Z = ux * wy - uy * wx;
    if (X * X + Y * Y + Z * Z < 1e-18) return;
    if (X * nx + Y * ny + Z * nz < 0) (p.t.push(...a, ...c, ...b), p.e.push(ea, ec, eb));
    else (p.t.push(...a, ...b, ...c), p.e.push(ea, eb, ec));
  };
  /* a plate cut to an outline, [z, y] all the way round, w thick across x; its edges are broken by b, in n steps
     (one is a chamfer, more a round); holes: outlines cut out of it */
  const EX = (pts, w, c, k, o = {}) => {
    const p = part(c, k, o.m || mat(o.x || 0, 0, 0)),
      // (round a trigger guard there is only half a centimetre of metal to take it from)
      b = Math.min(o.b === undefined ? 0.0018 : o.b, w * 0.49, o.holes ? 0.0019 : 1),
      n = b > 0 ? (q ? o.n || 1 : 1) : 0,
      T = THREE.ShapeUtils,
      ed = b <= 0.004 ? 1 : 0.35,
      loops = [pts, ...(o.holes || [])].map((L, i) => {
        const P = L.map(([z, y]) => new THREE.Vector2(z, y));
        if (T.area(P) < 0 === !i) P.reverse(); // (outlines one way round, holes the other)
        const off = P.map((a, j) => {
          const f = P[(j + P.length - 1) % P.length],
            g = P[(j + 1) % P.length],
            l1 = Math.hypot(a.x - f.x, a.y - f.y) || 1,
            l2 = Math.hypot(g.x - a.x, g.y - a.y) || 1,
            n1 = [(a.y - f.y) / l1, -(a.x - f.x) / l1],
            n2 = [(g.y - a.y) / l2, -(g.x - a.x) / l2],
            d = Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
          return [(n1[0] + n2[0]) / d, (n1[1] + n2[1]) / d];
        });
        return { P, off };
      }),
      // step j of the edge: 0 on the face, n at the rim
      at = (L, i, j, s) => {
        const a = n ? (j / n) * (Math.PI / 2) : 0,
          d = n ? b * (1 - Math.sin(a)) : 0,
          x = w / 2 - (n ? b * (1 - Math.cos(a)) : 0);
        return [s * x, L.P[i].y - L.off[i][1] * d, L.P[i].x - L.off[i][0] * d];
      },
      face = loops.map((L) => L.P.map((_, i) => new THREE.Vector2(at(L, i, 0, 1)[2], at(L, i, 0, 1)[1]))),
      flat = face.flat();
    for (const f of T.triangulateShape(face[0].slice(), face.slice(1)))
      for (const s of [1, -1]) tri(p, ...f.map((i) => [(s * w) / 2, flat[i].y, flat[i].x]), s, 0, 0, 0);
    for (const L of loops)
      for (let i = 0; i < L.P.length; i++) {
        const i1 = (i + 1) % L.P.length,
          ny = -(L.P[i1].x - L.P[i].x),
          nz = L.P[i1].y - L.P[i].y;
        for (const s of [1, -1])
          for (let j = 0; j < n; j++) {
            const A = at(L, i, j, s),
              B = at(L, i1, j, s),
              C = at(L, i, j + 1, s),
              D = at(L, i1, j + 1, s),
              l = Math.hypot(ny, nz) || 1;
            tri(p, A, B, D, s * 0.7, ny / l, nz / l, ed);
            tri(p, A, D, C, s * 0.7, ny / l, nz / l, ed);
          }
        const A = at(L, i, n, 1),
          B = at(L, i1, n, 1),
          C = at(L, i, n, -1),
          D = at(L, i1, n, -1);
        tri(p, A, B, D, 0, ny, nz);
        tri(p, A, D, C, 0, ny, nz);
      }
    return p;
  };
  /* something turned: [z, radius, worn edge] from the back to the front, and back inside where it is bored */
  const LA = (prof, c, k, o = {}) => {
    const p = part(c, k, o.m || mat(o.x || 0, o.y || 0, o.z || 0, o.rx, o.ry, 0, o.sx || 1, o.sy || 1)),
      n = o.n || (q > 1 ? 20 : q ? 14 : 9),
      a0 = o.a0 || 0;
    for (let i = 1; i < prof.length; i++) {
      const [z0, r0, w0 = 0] = prof[i - 1],
        [z1, r1, w1 = 0] = prof[i],
        nr = z1 - z0,
        nz = -(r1 - r0),
        // (only the edge itself is worn, not the long side between two of them)
        ed = Math.hypot(nr, nz) < 0.0045 ? 1 : 0,
        e0 = w0 * ed,
        e1 = w1 * ed;
      for (let j = 0; j < n; j++) {
        const a = a0 + (j / n) * Math.PI * 2,
          b = a0 + ((j + 1) / n) * Math.PI * 2,
          h = (a + b) / 2,
          A = [Math.cos(a) * r0, Math.sin(a) * r0, z0],
          B = [Math.cos(b) * r0, Math.sin(b) * r0, z0],
          C = [Math.cos(a) * r1, Math.sin(a) * r1, z1],
          D = [Math.cos(b) * r1, Math.sin(b) * r1, z1];
        tri(p, A, B, D, Math.cos(h) * nr, Math.sin(h) * nr, nz, e0, e0, e1);
        tri(p, A, D, C, Math.cos(h) * nr, Math.sin(h) * nr, nz, e0, e1, e1);
      }
    }
    return p;
  };
  // a block with its edges broken, turned by rx (and ry, rz)
  const BX = (w, h, d, x, y, z, c, k, rx = 0, ry = 0, rz = 0) =>
    EX(
      [
        [-d / 2, -h / 2],
        [d / 2, -h / 2],
        [d / 2, h / 2],
        [-d / 2, h / 2],
      ],
      w,
      c,
      k,
      {
        b: Math.min(w, h, d) < 0.0045 ? 0 : Math.min(0.0022, Math.min(w, h, d) * 0.22),
        m: mat(x, y, z, rx, ry, rz),
      },
    );
  // a solid round bar, w across, d long, its ends chamfered
  const CY = (w, d, x, y, z, c, k, o = {}) => {
    const r = w / 2,
      b = Math.min(0.0016, r * 0.3, d * 0.3);
    return LA(
      [
        [-d / 2, 0],
        [-d / 2, r - b, 1],
        [-d / 2 + b, r, 1],
        [d / 2 - b, r, 1],
        [d / 2, r - b, 1],
        [d / 2, 0],
      ],
      c,
      k,
      { x, y, z, ...o },
    );
  };
  const UP = -Math.PI / 2; // (rx: stands a round part up)
  // a pin or a screw head through the side at [z, y]
  const PIN = (z, y, w, r, c = 0x2c2e31) =>
    CY(r * 2, w, 0, y, z, c, GUN_K.steel, { ry: Math.PI / 2, n: q ? 10 : 6 });
  // an accessory rail from z0 to z1, its top at y (turned by rz round the bore at oy for the sides)
  const RAIL = (z0, z1, y, c, k, rz = 0, oy = 0) => {
    const len = z1 - z0,
      M = (yy, z) => new THREE.Matrix4().makeTranslation(0, oy, 0).multiply(mat(0, 0, 0, 0, 0, rz)).multiply(mat(0, yy - oy, z)); // prettier-ignore
    const bar = (w, h, d, yy, z, b) =>
      EX(
        [
          [-d / 2, -h / 2],
          [d / 2, -h / 2],
          [d / 2, h / 2],
          [-d / 2, h / 2],
        ],
        w,
        c,
        k,
        { b, m: M(yy, z) },
      );
    if (!q) return bar(0.0205, 0.0075, len, y - 0.0037, (z0 + z1) / 2, 0);
    bar(0.0156, 0.005, len, y - 0.0055, (z0 + z1) / 2, 0);
    const t = Math.max(1, Math.round(len / 0.01));
    for (let i = 0; i < t; i++) bar(0.0208, 0.0042, 0.0052, y - 0.0021, z0 + ((i + 0.5) / t) * len, 0.0012);
  };
  // a box magazine curving forward as it goes down: from the top at (y, z), the angle at each step
  const MAG = (w, dz, y, z, angles, len, c, k, base = 0x1b1c1e) => {
    const F = [],
      R = [];
    const step = (a) => {
      F.push([z + (Math.cos(a) * dz) / 2, y + (Math.sin(a) * dz) / 2]);
      R.push([z - (Math.cos(a) * dz) / 2, y - (Math.sin(a) * dz) / 2]);
    };
    step(angles[0]);
    let a = 0;
    for (a of angles) {
      y -= Math.cos(a) * len;
      z += Math.sin(a) * len;
      step(a);
    }
    EX([...F, ...R.reverse()], w, c, k, { b: 0.0022 });
    // the pressed ribs down its sides
    if (q)
      for (const u of [-0.24, 0.02, 0.28]) {
        const L = [],
          H = [],
          N = F.length;
        for (let i = 0; i < N; i++) {
          const f = F[i],
            r = R[N - 1 - i],
            t = 0.5 + u,
            s = 0.045;
          L.push([r[0] + (f[0] - r[0]) * (t - s), r[1] + (f[1] - r[1]) * (t - s)]);
          H.push([r[0] + (f[0] - r[0]) * (t + s), r[1] + (f[1] - r[1]) * (t + s)]);
        }
        EX([...H, ...L.reverse()], w + 0.0022, c, k, { b: 0.0011 });
      }
    BX(w + 0.004, 0.007, dz + 0.005, 0, y - Math.cos(a) * 0.002, z, base, GUN_K.poly, -a);
    return [y, z];
  };
  // from here on, parts go in this group; it turns or slides about (x, y, z)
  const group = (name, x = 0, y = 0, z = 0) => {
    on = name;
    if (name !== 'body') pivots[name] = [x, y, z];
  };
  // one group's parts as one shape
  const bake = (name) => {
    const [ox, oy, oz] = pivots[name] || [0, 0, 0],
      pos = [],
      nor = [],
      col = [],
      ag = [],
      idx = [],
      A = new V3(),
      B = new V3(),
      C = new V3();
    for (const p of groups[name]) {
      const N = p.t.length / 3,
        P = new Float32Array(p.t.length),
        fn = new Float32Array(p.t.length),
        by = new Map(),
        key = new Array(N);
      for (let i = 0; i < N; i++) {
        v.set(p.t[i * 3], p.t[i * 3 + 1], p.t[i * 3 + 2]).applyMatrix4(p.m);
        P[i * 3] = v.x - ox;
        P[i * 3 + 1] = v.y - oy;
        P[i * 3 + 2] = v.z - oz;
      }
      for (let i = 0; i < N; i += 3) {
        A.fromArray(P, i * 3);
        B.fromArray(P, i * 3 + 3).sub(A);
        C.fromArray(P, i * 3 + 6).sub(A);
        B.cross(C); // (as long as the triangle is big: small ones count for less)
        for (let j = 0; j < 3; j++) B.toArray(fn, (i + j) * 3);
      }
      for (let i = 0; i < N; i++) {
        const k =
          (Math.round(P[i * 3] * 2e4) + 4e4) * 1e10 +
          (Math.round(P[i * 3 + 1] * 2e4) + 4e4) * 1e5 +
          Math.round(P[i * 3 + 2] * 2e4) +
          4e4;
        key[i] = k;
        const L = by.get(k);
        if (L) L.push(i);
        else by.set(k, [i]);
      }
      const made = new Map();
      for (let i = 0; i < N; i++) {
        A.fromArray(fn, i * 3);
        const la = A.length() || 1;
        B.set(0, 0, 0);
        for (const j of by.get(key[i])) {
          C.fromArray(fn, j * 3);
          if (A.dot(C) > 0.77 * la * C.length()) B.add(C); // (under forty degrees: a curve)
        }
        B.normalize();
        const nk = `${key[i]},${Math.round(B.x * 50)},${Math.round(B.y * 50)},${Math.round(B.z * 50)},${p.e[i]}`;
        let at = made.get(nk);
        if (at === undefined) {
          at = pos.length / 3;
          made.set(nk, at);
          pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
          nor.push(B.x, B.y, B.z);
          col.push(p.c.r, p.c.g, p.c.b);
          ag.push(p.k, p.e[i]);
        }
        idx.push(at);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aG', new THREE.Float32BufferAttribute(ag, 2));
    g.setIndex(idx);
    return g;
  };
  return { EX, LA, BX, CY, PIN, RAIL, MAG, UP, mat, group, bake, groups, pivots };
}

/* ---- each weapon ---- */
const GUN_MAKE = {
  // a striker-fired service pistol: 186 mm of slide on a moulded frame
  pistol({ EX, LA, BX, CY, PIN, group }) {
    const { poly, steel, bright, glass } = GUN_K,
      fr = 0x26282b,
      dk = 0x17181a;
    // the frame, with the trigger guard cut out of it
    EX(
      [
        [0.128, 0.071], [0.128, 0.0585], [0.079, 0.0555], [0.0785, 0.047], [0.077, 0.025], [0.0715, 0.0172], [0.036, 0.0148],
        [0.0235, 0.018], [0.017, 0.01], [-0.034, 0.012], [-0.032, 0.03], [-0.037, 0.043], [-0.0465, 0.0535], [-0.0515, 0.0605],
        [-0.049, 0.071],
      ], // prettier-ignore
      0.026,
      fr,
      poly,
      {
        b: 0.003,
        n: 2,
        holes: [
          [
            [0.0725, 0.048], [0.0715, 0.0262], [0.067, 0.0218], [0.037, 0.0196], [0.029, 0.0235], [0.0262, 0.034], [0.029, 0.045],
            [0.034, 0.048],
          ], // prettier-ignore
        ],
      },
    );
    // the grip, raked and rounded to the hand
    EX(
      [
        [0.0205, 0.02], [0.0165, 0.006], [0.0142, -0.008], [0.0118, -0.012], [0.0085, -0.026], [0.0066, -0.031], [0.0035, -0.046],
        [0.0048, -0.0575], [-0.046, -0.0635], [-0.0478, -0.056], [-0.0435, -0.034], [-0.0392, -0.01], [-0.0345, 0.012], [-0.031, 0.03],
        [-0.02, 0.0385], [0.008, 0.035],
      ], // prettier-ignore
      0.0305,
      fr,
      poly,
      { b: 0.009, n: 3 },
    );
    // the light rail's notches under the dust cover, the magazine catch, the slide stop, pins
    for (const z of [0.092, 0.104, 0.116]) BX(0.0268, 0.003, 0.0045, 0, 0.0595, z, dk, poly);
    BX(0.0318, 0.008, 0.008, 0.001, 0.0225, 0.0165, dk, poly);
    BX(0.003, 0.0045, 0.024, 0.0142, 0.0665, 0.012, 0x34363a, steel);
    BX(0.029, 0.005, 0.006, 0, 0.0655, 0.052, 0x34363a, steel);
    for (const [z, y] of [
      [0.044, 0.0575],
      [0.03, 0.0545],
      [-0.03, 0.045],
    ])
      PIN(z, y, 0.0268, 0.0016);
    // the trigger, and the little lever set in its face
    const trig = [
      [0.05, 0.05],
      [0.043, 0.05],
      [0.0425, 0.04],
      [0.0445, 0.031],
      [0.0495, 0.0252],
      [0.052, 0.0262],
      [0.0485, 0.033],
      [0.0478, 0.041],
    ];
    EX(trig, 0.0075, dk, poly, { b: 0.0012 });
    EX(
      trig.map(([z, y]) => [z + 0.0009, y]),
      0.0024,
      0x303236,
      poly,
      { b: 0.0006 },
    );
    // the magazine: its body fills the grip, its base plate shows below
    group('mag');
    BX(0.021, 0.095, 0.034, 0, -0.012, -0.0165, 0x2f3135, steel, 0.21);
    EX(
      [
        [0.0058, -0.0585],
        [0.0048, -0.0675],
        [-0.0485, -0.0735],
        [-0.049, -0.0645],
      ],
      0.031,
      dk,
      poly,
      { b: 0.003, n: 2 },
    );
    // the slide, with its cocking grooves, the barrel's hood in the ejection port, and the sights
    group('slide');
    const sl = 0x2f3135;
    EX(
      [
        [-0.049, 0.0716],
        [0.137, 0.0716],
        [0.1375, 0.0935],
        [0.1335, 0.1003],
        [-0.045, 0.1003],
        [-0.049, 0.0965],
      ],
      0.0255,
      sl,
      steel,
      { b: 0.0034 },
    );
    for (let i = 0; i < 7; i++) BX(0.0264, 0.0245, 0.0021, 0, 0.0845, -0.0435 + i * 0.0043, 0x26282b, steel);
    BX(0.0172, 0.0118, 0.03, -0.0046, 0.0951, 0.0325, 0x8b8f94, bright);
    BX(0.0014, 0.0034, 0.017, -0.0129, 0.0905, 0.008, 0x55585c, steel); // the extractor
    CY(0.0044, 0.004, 0, 0.0785, 0.1372, 0x1a1b1d, steel); // the guide rod
    BX(0.0042, 0.0062, 0.0066, 0, 0.1031, 0.1265, dk, steel);
    for (const s of [-1, 1]) BX(0.0068, 0.0068, 0.0066, s * 0.0062, 0.1034, -0.0405, dk, steel);
    BX(0.02, 0.003, 0.0066, 0, 0.1013, -0.0405, dk, steel);
    CY(0.0024, 0.0008, 0, 0.1036, 0.1228, 0xf2f2ea, glass, { n: 8 });
    for (const s of [-1, 1]) CY(0.0021, 0.0008, s * 0.0062, 0.1042, -0.0441, 0xf2f2ea, glass, { n: 8 });
    group('body');
    LA(
      [
        [0.05, 0.0067],
        [0.1385, 0.0067, 1],
        [0.1397, 0.0056, 1],
        [0.1397, 0.0046],
        [0.115, 0.0046],
        [0.115, 0],
      ],
      0x4a4d52,
      steel,
      { y: 0.0885 },
    );
  },

  // a compact submachine gun: a pressed-steel receiver, a cocking tube over the barrel, a curved magazine
  smg({ EX, LA, BX, CY, PIN, MAG, group, q }) {
    const { poly, steel, bright, rubber } = GUN_K,
      st = 0x34363a,
      pl = 0x232528;
    // the receiver, folded from sheet: long flat sides under a rounded top, a groove pressed along each
    EX(
      [
        [-0.088, 0.058], [0.186, 0.052], [0.186, 0.089], [0.18, 0.1], [-0.082, 0.1], [-0.088, 0.094],
      ], // prettier-ignore
      0.037,
      st,
      steel,
      { b: 0.0085, n: 3 },
    );
    for (const s of [-1, 1]) BX(0.0012, 0.0045, 0.2, s * 0.0182, 0.0715, 0.042, 0x1b1d1f, steel);
    BX(0.0385, 0.05, 0.02, 0, 0.076, -0.083, pl, poly); // the back plate
    // the ejection port and the bolt behind it (the right side)
    BX(0.003, 0.017, 0.052, -0.0182, 0.085, 0.07, 0x101113, steel);
    BX(0.003, 0.0125, 0.03, -0.0187, 0.085, 0.06, 0x9a9ea3, bright);
    // the cocking tube and its handle, folded forward on the left
    LA(
      [
        [0.18, 0],
        [0.18, 0.0118],
        [0.322, 0.0118, 1],
        [0.3245, 0.0102, 1],
        [0.3245, 0],
      ],
      st,
      steel,
      { y: 0.1035 },
    );
    BX(0.02, 0.004, 0.05, 0.004, 0.1035, 0.275, 0x101113, steel);
    CY(0.0085, 0.032, 0.022, 0.107, 0.292, pl, poly, { ry: 1.25 });
    // the drum of the back sight and the ringed post at the front
    BX(0.02, 0.008, 0.03, 0, 0.104, -0.052, st, steel);
    CY(0.019, 0.017, 0, 0.1155, -0.052, 0x26282b, steel, { rx: 0.45 });
    for (const s of [-1, 1]) BX(0.0025, 0.017, 0.016, s * 0.0105, 0.1145, -0.052, st, steel);
    BX(0.012, 0.02, 0.013, 0, 0.114, 0.313, st, steel);
    LA(
      [
        [-0.0065, 0.0125, 1],
        [0.0065, 0.0125, 1],
        [0.0065, 0.0102],
        [-0.0065, 0.0102],
        [-0.0065, 0.0125],
      ],
      st,
      steel,
      { y: 0.1255, z: 0.313 },
    );
    BX(0.0018, 0.013, 0.0022, 0, 0.1215, 0.313, 0x101113, steel);
    // the handguard, broad and rounded, ribbed for the fingers
    EX(
      [
        [0.188, 0.094], [0.188, 0.049], [0.2, 0.0445], [0.288, 0.0455], [0.3, 0.052], [0.302, 0.094],
      ], // prettier-ignore
      0.0455,
      pl,
      poly,
      { b: 0.013, n: 3 },
    );
    if (q)
      for (let i = 0; i < 6; i++) BX(0.0461, 0.0032, 0.086, 0, 0.0565 + i * 0.006, 0.245, 0x1b1d1f, poly);
    LA(
      [
        [0.29, 0.0085],
        [0.33, 0.0085, 1],
        [0.332, 0.0095, 1],
        [0.341, 0.0095, 1],
        [0.343, 0.0085, 1],
        [0.352, 0.0082, 1],
        [0.3535, 0.007, 1],
        [0.3535, 0.0048],
        [0.325, 0.0048],
        [0.325, 0],
      ],
      0x3e4145,
      steel,
      { y: 0.071 },
    );
    // the trigger housing and grip, one moulding with the guard cut through
    EX(
      [
        [0.076, 0.056], [0.0745, 0.03], [0.067, 0.011], [0.06, 0.006], [0.03, 0.004], [0.021, 0.008], [0.0165, 0.001], [-0.02, 0.012],
        [-0.03, 0.026], [-0.05, 0.036], [-0.072, 0.041], [-0.073, 0.058],
      ], // prettier-ignore
      0.0345,
      pl,
      poly,
      {
        b: 0.004,
        n: 2,
        holes: [
          [
            [0.0665, 0.031], [0.0615, 0.0155], [0.057, 0.011], [0.032, 0.0092], [0.0255, 0.0135], [0.024, 0.026], [0.0285, 0.034],
            [0.062, 0.0345],
          ], // prettier-ignore
        ],
      },
    );
    EX(
      [
        [0.02, 0.018], [0.0155, -0.002], [0.0095, -0.024], [0.0015, -0.047], [-0.004, -0.064], [-0.0085, -0.0695], [-0.044, -0.0655],
        [-0.0475, -0.059], [-0.0395, -0.035], [-0.0325, -0.012], [-0.027, 0.01], [-0.027, 0.026], [0.0, 0.032],
      ], // prettier-ignore
      0.0325,
      pl,
      poly,
      { b: 0.0095, n: 3 },
    );
    EX(
      [
        [0.05, 0.036],
        [0.0435, 0.036],
        [0.0425, 0.026],
        [0.045, 0.0165],
        [0.049, 0.0125],
        [0.0515, 0.0135],
        [0.0485, 0.02],
        [0.048, 0.028],
      ],
      0.008,
      0x121315,
      steel,
      { b: 0.0014 },
    );
    // the selector and its three marks, pins
    for (const s of [-1, 1]) {
      CY(0.011, 0.004, s * 0.0185, 0.044, 0.004, 0x121315, steel, { ry: Math.PI / 2 });
      BX(0.004, 0.0045, 0.022, s * 0.0195, 0.0405, 0.012, 0x121315, steel, 0.35);
      for (let i = 0; i < 3; i++)
        BX(0.0006, 0.0028, 0.0018, s * 0.0174, 0.0505 - i * 0.0055, 0.022, i ? 0xb8281e : 0xe8e8e2, poly);
    }
    for (const [z, y] of [
      [0.068, 0.05],
      [-0.062, 0.05],
    ])
      PIN(z, y, 0.0385, 0.003);
    // the magazine well and catch
    BX(0.031, 0.034, 0.05, 0, 0.044, 0.103, st, steel);
    BX(0.01, 0.026, 0.006, 0, 0.022, 0.074, st, steel, -0.15);
    // the stock: two arms along the receiver to a curved butt
    for (const s of [-1, 1]) BX(0.005, 0.011, 0.225, s * 0.0205, 0.074, -0.17, 0x2b2d30, steel);
    EX(
      [
        [-0.274, 0.096], [-0.27, 0.05], [-0.277, 0.0], [-0.284, -0.018], [-0.298, -0.016], [-0.2925, 0.03], [-0.291, 0.07], [-0.294, 0.098],
        [-0.284, 0.102],
      ], // prettier-ignore
      0.042,
      pl,
      rubber,
      { b: 0.005, n: 2 },
    );
    group('mag');
    MAG(0.0235, 0.036, 0.05, 0.1035, [0.02, 0.07, 0.14, 0.21, 0.28], 0.036, 0x2c2e32, steel);
    group('body');
  },

  // a pump-action twelve-bore: walnut stock and fore-end, a steel receiver, the magazine tube under the barrel
  shotgun({ EX, LA, BX, CY, PIN, group, q }) {
    const { steel, wood, rubber, bright } = GUN_K,
      st = 0x33353a,
      wd = 0x85522e;
    EX(
      [
        [0.168, 0.0325], [0.168, 0.094], [0.155, 0.1005], [-0.02, 0.1005], [-0.045, 0.09], [-0.052, 0.066], [-0.046, 0.034],
        [0.0, 0.03],
      ], // prettier-ignore
      0.0385,
      st,
      steel,
      { b: 0.0052, n: 2 },
    );
    // the ejection port with the bright bolt in it (right), the loading port below, the safety
    BX(0.003, 0.021, 0.068, -0.0185, 0.082, 0.09, 0x0d0e10, steel);
    BX(0.0032, 0.0155, 0.046, -0.0189, 0.0825, 0.082, 0xa7abb0, bright);
    BX(0.027, 0.003, 0.08, 0, 0.0318, 0.105, 0x0d0e10, steel);
    // the guard
    EX(
      [
        [0.066, 0.034], [0.06, 0.012], [0.053, 0.004], [0.022, 0.001], [0.01, 0.006], [0.0, 0.018], [-0.028, 0.03], [-0.03, 0.036],
      ], // prettier-ignore
      0.0145,
      0x1e2023,
      steel,
      {
        b: 0.003,
        n: 2,
        holes: [
          [
            [0.056, 0.03], [0.0515, 0.013], [0.047, 0.009], [0.024, 0.0065], [0.0155, 0.01], [0.012, 0.022], [0.018, 0.03],
          ], // prettier-ignore
        ],
      },
    );
    EX(
      [
        [0.041, 0.034],
        [0.034, 0.034],
        [0.0335, 0.024],
        [0.0365, 0.0145],
        [0.0405, 0.011],
        [0.043, 0.012],
        [0.0395, 0.019],
        [0.039, 0.027],
      ],
      0.0065,
      0x14151a,
      steel,
      { b: 0.0014 },
    );
    CY(0.0065, 0.024, 0, 0.022, 0.004, 0x14151a, steel, { ry: Math.PI / 2 });
    for (const [z, y] of [
      [0.045, 0.043],
      [-0.012, 0.045],
    ])
      PIN(z, y, 0.0395, 0.0028, 0x54575c);
    // the barrel, its bead, the magazine tube and the clamp that ties them
    LA(
      [
        [0.15, 0.0142],
        [0.19, 0.0138],
        [0.26, 0.0118],
        [0.697, 0.0112, 1],
        [0.699, 0.0104, 1],
        [0.699, 0.0092],
        [0.63, 0.0092],
        [0.63, 0],
      ],
      st,
      steel,
      { y: 0.082 },
    );
    CY(0.0036, 0.0036, 0, 0.0948, 0.688, 0xd9b45a, bright, { rx: -Math.PI / 2, n: 8 });
    LA(
      [
        [0.15, 0.0128],
        [0.596, 0.0128, 1],
        [0.598, 0.0142, 1],
        [0.622, 0.0142, 1],
        [0.625, 0.0125, 1],
        [0.625, 0],
      ],
      0x2b2d31,
      steel,
      { y: 0.0515 },
    );
    if (q)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        BX(0.0022, 0.0022, 0.02, Math.cos(a) * 0.0143, 0.0515 + Math.sin(a) * 0.0143, 0.61, 0x232528, steel);
      }
    EX(
      [
        [0.572, 0.036], [0.572, 0.098], [0.586, 0.098], [0.586, 0.036],
      ], // prettier-ignore
      0.0315,
      0x2b2d31,
      steel,
      { b: 0.009, n: 3 },
    );
    // the stock: down through the wrist where the hand closes, a comb, a fuller butt
    EX(
      [
        [-0.042, 0.095], [-0.046, 0.033], [-0.02, 0.031], [-0.006, 0.022], [-0.004, 0.006], [-0.009, -0.014], [-0.018, -0.031],
        [-0.03, -0.0405], [-0.048, -0.0425], [-0.066, -0.036], [-0.08, -0.027], [-0.1, -0.0225], [-0.16, -0.0275], [-0.25, -0.0445],
        [-0.33, -0.0625], [-0.337, 0.0], [-0.345, 0.068], [-0.27, 0.074], [-0.17, 0.079], [-0.135, 0.075], [-0.105, 0.062], [-0.082, 0.06],
        [-0.062, 0.075],
      ], // prettier-ignore
      0.0375,
      wd,
      wood,
      { b: 0.0135, n: 4 },
    );
    EX(
      [
        [-0.3315, -0.0615], [-0.339, 0.0], [-0.3475, 0.0695], [-0.3565, 0.0685], [-0.3635, 0.0], [-0.3515, -0.066],
      ], // prettier-ignore
      0.0385,
      0x17181a,
      rubber,
      { b: 0.006, n: 2 },
    );
    // the pump: a ribbed walnut sleeve on two action bars
    group('pump');
    const rib = [
      [0.234, 0.0128],
      [0.234, 0.0215],
      [0.238, 0.0245, 1],
    ];
    for (let i = 0; i < 11; i++)
      rib.push(
        [0.249 + i * 0.0124, 0.0252, 1],
        [0.2505 + i * 0.0124, 0.0228],
        [0.254 + i * 0.0124, 0.0228],
        [0.2555 + i * 0.0124, 0.0252, 1],
      );
    rib.push([0.396, 0.0245, 1], [0.402, 0.0205, 1], [0.402, 0.0128]);
    LA(rib, wd, wood, { y: 0.0515, sx: 1.02, sy: 1.06 });
    for (const s of [-1, 1]) BX(0.0028, 0.008, 0.11, s * 0.0152, 0.0515, 0.185, 0x5a5d62, steel);
    // a shell, in the fingers while it is being loaded and out of sight otherwise
    group('shell');
    CY(0.0202, 0.014, 0, 0, -0.026, 0xb8923e, bright);
    CY(0.0196, 0.05, 0, 0, 0.006, 0xa81f1a, GUN_K.poly);
    group('body');
  },

  // a carbine: alloy receivers, a railed handguard, a sliding stock, a red-dot sight on top
  rifle({ EX, LA, BX, CY, PIN, RAIL, MAG, group, q }) {
    const { poly, alloy, steel, rubber, bright, glass } = GUN_K,
      al = 0x2d2f33,
      pl = 0x232528,
      dk = 0x131416,
      AX = 0.082; // the bore
    // the upper receiver
    EX(
      [
        [-0.056, 0.0625], [0.156, 0.0625], [0.156, 0.1], [0.15, 0.1035], [-0.052, 0.1035], [-0.056, 0.0985],
      ], // prettier-ignore
      0.0335,
      al,
      alloy,
      { b: 0.0062, n: 2 },
    );
    RAIL(-0.05, 0.156, 0.1115, al, alloy);
    // on the right: the port with the bolt in it, the cover hanging open under it, the deflector, the assist
    BX(0.003, 0.0135, 0.062, -0.0165, 0.0855, 0.073, 0x0b0c0d, steel);
    BX(0.0034, 0.0105, 0.044, -0.0167, 0.0855, 0.071, 0x9b9fa4, bright);
    BX(0.0024, 0.0125, 0.06, -0.0205, 0.0715, 0.073, al, alloy, 0, 0, -0.5);
    EX(
      [
        [0.041, 0.077],
        [0.024, 0.077],
        [0.036, 0.0955],
        [0.041, 0.0955],
      ],
      0.009,
      al,
      alloy,
      { x: -0.0185, b: 0.002 },
    );
    CY(0.0125, 0.032, -0.0215, 0.084, 0.004, al, alloy, { ry: 0.42 });
    CY(0.0155, 0.006, -0.0282, 0.084, -0.0115, 0x202225, steel, { ry: 0.42 });
    // the charging handle across the back
    BX(0.013, 0.006, 0.03, 0, 0.0985, -0.062, dk, alloy);
    BX(0.047, 0.0075, 0.011, 0.002, 0.0985, -0.0665, dk, alloy);
    // the lower receiver: the magazine well, and the guard cut out behind it
    EX(
      [
        [0.146, 0.064], [0.146, 0.05], [0.1335, 0.044], [0.131, 0.008], [0.127, 0.002], [0.0685, -0.0005], [0.062, 0.001],
        [0.0595, -0.006], [0.0215, -0.0085], [0.011, 0.002], [-0.02, 0.02], [-0.036, 0.034], [-0.056, 0.044], [-0.0575, 0.064],
      ], // prettier-ignore
      0.0275,
      al,
      alloy,
      {
        b: 0.0028,
        holes: [
          [
            [0.0585, 0.031], [0.0585, 0.0025], [0.056, -0.0012], [0.024, -0.0034], [0.0175, 0.0035], [0.0175, 0.024], [0.0225, 0.031],
          ], // prettier-ignore
        ],
      },
    );
    BX(0.0315, 0.043, 0.0645, 0, 0.0265, 0.0985, al, alloy); // (the well stands proud of the rest)
    BX(0.034, 0.0045, 0.069, 0, 0.0055, 0.0985, al, alloy); // its flared mouth
    // the catch, the bolt release, the selector, pins
    CY(0.0095, 0.004, -0.0163, 0.041, 0.055, dk, steel, { ry: Math.PI / 2 });
    BX(0.0036, 0.024, 0.009, 0.0165, 0.0455, 0.0585, dk, steel);
    BX(0.0042, 0.0095, 0.0135, 0.0168, 0.0545, 0.0585, dk, steel);
    for (const s of [-1, 1]) {
      CY(0.0105, 0.004, s * 0.0148, 0.0455, -0.012, dk, steel, { ry: Math.PI / 2 });
      BX(0.004, 0.0045, 0.02, s * 0.016, 0.0455, -0.003, dk, steel);
    }
    for (const [z, y, r] of [
      [0.139, 0.0565, 0.0036],
      [-0.0475, 0.0565, 0.0036],
      [0.012, 0.0445, 0.0021],
      [0.034, 0.0445, 0.0021],
    ])
      PIN(z, y, 0.0292, r, 0x3c3f43);
    EX(
      [
        [0.0405, 0.033],
        [0.034, 0.033],
        [0.0335, 0.022],
        [0.036, 0.0115],
        [0.0405, 0.007],
        [0.0432, 0.008],
        [0.0395, 0.0155],
        [0.0388, 0.025],
      ],
      0.0065,
      dk,
      steel,
      { b: 0.0014 },
    );
    // the grip, with its finger ledge and a flared foot
    EX(
      [
        [0.017, 0.025], [0.0125, 0.006], [0.0075, -0.012], [0.0098, -0.0165], [0.0045, -0.024], [-0.003, -0.049], [-0.0098, -0.071],
        [-0.011, -0.0805], [-0.047, -0.0745], [-0.0465, -0.067], [-0.039, -0.044], [-0.033, -0.02], [-0.0285, 0.0], [-0.0325, 0.016],
        [-0.0405, 0.0285], [-0.026, 0.034],
      ], // prettier-ignore
      0.0285,
      pl,
      poly,
      { b: 0.0085, n: 3 },
    );
    if (q)
      for (let i = 0; i < 6; i++) BX(0.0296, 0.0018, 0.02, 0, -0.018 - i * 0.0075, -0.0195 - i * 0.0026, 0x1b1d1f, poly, 0.0); // prettier-ignore
    // the buffer tube, its nut, and the stock slid out along it
    LA(
      [
        [-0.225, 0],
        [-0.225, 0.0146],
        [-0.071, 0.0146],
        [-0.071, 0.0186, 1],
        [-0.057, 0.0186, 1],
        [-0.057, 0],
      ],
      al,
      alloy,
      { y: AX },
    );
    EX(
      [
        [-0.112, 0.1015], [-0.332, 0.1015], [-0.341, 0.097], [-0.343, 0.03], [-0.341, -0.0275], [-0.333, -0.0335], [-0.319, -0.031],
        [-0.305, -0.008], [-0.262, 0.02], [-0.222, 0.0345], [-0.206, 0.0365], [-0.2, 0.0585], [-0.113, 0.063],
      ], // prettier-ignore
      0.0355,
      pl,
      poly,
      {
        b: 0.006,
        n: 2,
        holes: [
          [
            [-0.262, 0.052], [-0.318, 0.052], [-0.322, 0.046], [-0.321, 0.006], [-0.314, 0.0045], [-0.285, 0.026], [-0.257, 0.0405],
          ], // prettier-ignore
        ],
      },
    );
    if (q)
      for (let i = 0; i < 6; i++) BX(0.0368, 0.0035, 0.105, 0, 0.0685 + i * 0.0052, -0.172, 0x1b1d1f, poly);
    BX(0.012, 0.009, 0.034, 0, 0.0375, -0.187, dk, poly, 0.22); // the lever
    EX(
      [
        [-0.341, 0.0985],
        [-0.341, -0.0295],
        [-0.35, -0.0265],
        [-0.3525, 0.03],
        [-0.35, 0.094],
      ],
      0.0365,
      0x17181a,
      rubber,
      { b: 0.004, n: 2 },
    );
    // the ring that holds the handguard, the handguard's core with its vents, a rail along each side
    LA(
      [
        [0.155, 0.0175],
        [0.157, 0.0225, 1],
        [0.172, 0.0225, 1],
        [0.178, 0.019, 1],
      ],
      dk,
      steel,
      { y: AX },
    );
    LA(
      [
        [0.176, 0.0095],
        [0.176, 0.0212, 1],
        [0.412, 0.0212, 1],
        [0.412, 0.0175],
        [0.395, 0.0175],
        [0.395, 0.008],
      ],
      al,
      alloy,
      { y: AX, n: 8, a0: Math.PI / 8 },
    );
    for (let s = 0; s < 4; s++) RAIL(0.18, 0.41, AX + 0.029, al, alloy, (s * Math.PI) / 2, AX);
    if (q)
      for (let i = 0; i < 6; i++)
        for (const s of [-1, 1])
          for (const u of [-1, 1])
            BX(0.0014, 0.0078, 0.0235, s * 0.0145, AX + u * 0.0145, 0.2 + i * 0.0385, 0x08090a, steel, 0, 0, s * u * 0.785); // prettier-ignore
    // the front sight's tower on the barrel, the barrel, the slotted flash hider
    EX(
      [
        [0.427, 0.0755], [0.474, 0.0755], [0.474, 0.0885], [0.462, 0.0945], [0.4525, 0.131], [0.449, 0.1375], [0.4405, 0.1375],
        [0.4375, 0.131], [0.427, 0.0945],
      ], // prettier-ignore
      0.0145,
      0x2b2d31,
      steel,
      {
        b: 0.0022,
        holes: [
          [
            [0.434, 0.096],
            [0.4555, 0.096],
            [0.4485, 0.1225],
            [0.441, 0.1225],
          ],
        ],
      },
    );
    for (const s of [-1, 1]) BX(0.002, 0.0145, 0.0105, s * 0.0062, 0.1435, 0.445, 0x2b2d31, steel);
    BX(0.0018, 0.012, 0.0018, 0, 0.1425, 0.445, dk, steel);
    BX(0.0085, 0.01, 0.016, 0, 0.0715, 0.452, 0x2b2d31, steel); // the sling loop
    LA(
      [
        [0.39, 0.0086],
        [0.565, 0.0086],
        [0.567, 0.0094, 1],
        [0.612, 0.0094, 1],
        [0.614, 0.008],
        [0.616, 0.008],
        [0.618, 0.0108, 1],
        [0.655, 0.0108, 1],
        [0.6575, 0.0098, 1],
        [0.6575, 0.0066],
        [0.622, 0.0066],
        [0.622, 0],
      ],
      0x36383c,
      steel,
      { y: AX },
    );
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i - 2) * 0.95;
      BX(0.0028, 0.0022, 0.0245, Math.cos(a) * 0.0102, AX + Math.sin(a) * 0.0102, 0.6365, 0x060607, steel, 0, 0, a + Math.PI / 2); // prettier-ignore
    }
    // the sight: a tube on a clamped mount, a coated lens at either end, its two caps
    const oy = 0.1445;
    LA(
      [
        [0.018, 0.0128],
        [0.018, 0.0175, 1],
        [0.02, 0.0188, 1],
        [0.034, 0.0188, 1],
        [0.037, 0.0165],
        [0.079, 0.0165],
        [0.083, 0.0192, 1],
        [0.104, 0.0192, 1],
        [0.106, 0.018, 1],
        [0.106, 0.0148],
        [0.096, 0.0148],
      ],
      0x25272a,
      alloy,
      { y: oy },
    );
    CY(0.0294, 0.001, 0, oy, 0.098, 0x4a2a5c, glass);
    CY(0.0254, 0.001, 0, oy, 0.021, 0x24384c, glass);
    CY(0.0145, 0.0105, 0, oy + 0.0205, 0.057, dk, alloy, { rx: -Math.PI / 2 });
    CY(0.0145, 0.0105, -0.0205, oy, 0.057, dk, alloy, { ry: Math.PI / 2 });
    BX(0.022, 0.0215, 0.034, 0, 0.1205, 0.057, 0x25272a, alloy);
    BX(0.027, 0.008, 0.038, 0, 0.1115, 0.057, 0x25272a, alloy);
    CY(0.0105, 0.008, -0.0165, 0.1115, 0.057, 0x3a3d41, steel, { ry: Math.PI / 2 });
    // thirty rounds in a grey alloy magazine
    group('mag');
    MAG(0.0225, 0.0595, 0.03, 0.0985, [0.02, 0.06, 0.13, 0.21, 0.28], 0.031, 0x4b4e53, alloy);
    group('body');
  },

  // a bolt-action marksman's rifle: a heavy barrel in a dark green synthetic stock, a long telescope
  sniper({ EX, LA, BX, CY, PIN, group, q }) {
    const { poly, steel, rubber, bright, glass, alloy } = GUN_K,
      od = 0x474b38,
      bk = 0x222427,
      dk = 0x131416,
      AX = 0.08;
    // the stock, one piece from the fore-end's tip to the butt
    EX(
      [
        [0.43, 0.068], [0.437, 0.055], [0.432, 0.036], [0.41, 0.028], [0.25, 0.023], [0.17, 0.026], [0.14, 0.031], [0.0, 0.029],
        [-0.004, 0.017], [-0.007, -0.006], [-0.016, -0.034], [-0.026, -0.05], [-0.037, -0.055], [-0.06, -0.05], [-0.066, -0.034],
        [-0.068, -0.012], [-0.08, 0.004], [-0.102, 0.01], [-0.17, 0.0], [-0.26, -0.022], [-0.345, -0.046], [-0.353, 0.01], [-0.358, 0.076],
        [-0.3, 0.083], [-0.215, 0.089], [-0.15, 0.089], [-0.115, 0.076], [-0.092, 0.06], [-0.07, 0.058], [-0.052, 0.068],
      ], // prettier-ignore
      0.0465,
      od,
      poly,
      { b: 0.0155, n: 4 },
    );
    EX(
      [
        [-0.345, -0.047], [-0.3535, 0.01], [-0.3585, 0.077], [-0.373, 0.075], [-0.3785, 0.01], [-0.3665, -0.051],
      ], // prettier-ignore
      0.046,
      0x17181a,
      rubber,
      { b: 0.007, n: 2 },
    );
    // the action: a round receiver, open over the bolt on the right
    LA(
      [
        [-0.068, 0],
        [-0.068, 0.0135, 1],
        [-0.063, 0.0165, 1],
        [0.155, 0.0172, 1],
        [0.157, 0.0162, 1],
        [0.157, 0],
      ],
      bk,
      steel,
      { y: AX },
    );
    BX(0.0125, 0.016, 0.078, -0.0125, AX + 0.004, 0.058, 0x0b0c0d, steel);
    // the heavy barrel, tapering, and the brake on its end
    LA(
      [
        [0.15, 0.0165],
        [0.2, 0.0158],
        [0.29, 0.0125],
        [0.795, 0.0104],
        [0.797, 0.0138, 1],
        [0.862, 0.0138, 1],
        [0.865, 0.0126, 1],
        [0.865, 0.0055],
        [0.8, 0.0055],
        [0.8, 0],
      ],
      bk,
      steel,
      { y: AX },
    );
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1])
        BX(0.0035, 0.0105, 0.0085, s * 0.0127, AX, 0.813 + i * 0.0165, 0x050506, steel);
    // the guard and floorplate, one strip of metal
    EX(
      [
        [0.15, 0.0265], [0.148, 0.0195], [0.07, 0.0175], [0.0635, 0.004], [0.057, -0.004], [0.022, -0.0065], [0.012, -0.001],
        [0.003, 0.012], [-0.004, 0.0275],
      ], // prettier-ignore
      0.0185,
      dk,
      steel,
      {
        b: 0.0026,
        n: 2,
        holes: [
          [
            [0.0605, 0.0215], [0.057, 0.0055], [0.053, 0.001], [0.0245, -0.0012], [0.0175, 0.003], [0.0125, 0.0175], [0.0165, 0.0225],
          ], // prettier-ignore
        ],
      },
    );
    EX(
      [
        [0.039, 0.028],
        [0.0325, 0.028],
        [0.032, 0.019],
        [0.0345, 0.0085],
        [0.0385, 0.0045],
        [0.041, 0.0055],
        [0.0378, 0.013],
        [0.0372, 0.021],
      ],
      0.0062,
      0x6d7176,
      steel,
      { b: 0.0013 },
    );
    group('mag');
    BX(0.024, 0.046, 0.074, 0, 0.012, 0.109, dk, steel);
    BX(0.027, 0.005, 0.078, 0, -0.011, 0.109, dk, steel);
    group('body');
    // a cheek piece strapped on, sling swivels
    BX(0.04, 0.03, 0.115, 0, 0.083, -0.225, 0x3a3d30, GUN_K.cloth, 0.05);
    for (const z of [-0.262, -0.19]) BX(0.0482, 0.082, 0.012, 0, 0.052, z, 0x2b2d24, GUN_K.cloth, 0.05);
    for (const [y, z] of [
      [-0.024, -0.27],
      [0.018, 0.385],
    ]) {
      CY(0.006, 0.012, 0, y, z, dk, steel, { rx: -Math.PI / 2 });
      BX(0.026, 0.0035, 0.005, 0, y - 0.015, z, dk, steel);
      for (const s of [-1, 1]) BX(0.003, 0.013, 0.005, s * 0.012, y - 0.0095, z, dk, steel);
    }
    // the telescope: eyepiece, tube, turrets, the bell and its sunshade; two rings on a rail
    const oy = 0.1405;
    BX(0.018, 0.009, 0.19, 0, 0.1, 0.035, dk, alloy);
    LA(
      [
        [-0.128, 0.0165],
        [-0.128, 0.0205, 1],
        [-0.124, 0.0218, 1],
        [-0.082, 0.0218, 1],
        [-0.07, 0.0172],
        [-0.052, 0.015],
        [0.165, 0.015],
        [0.212, 0.0268],
        [0.25, 0.0278, 1],
        [0.252, 0.0272],
        [0.254, 0.0278, 1],
        [0.3, 0.0278, 1],
        [0.302, 0.0268, 1],
        [0.302, 0.0245],
        [0.262, 0.0245],
      ],
      bk,
      alloy,
      { y: oy },
    );
    CY(0.0488, 0.001, 0, oy, 0.263, 0x3a2f63, glass);
    CY(0.0328, 0.001, 0, oy, -0.1255, 0x24384c, glass);
    if (q)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        BX(0.0024, 0.0024, 0.024, Math.cos(a) * 0.0218, oy + Math.sin(a) * 0.0218, -0.102, dk, rubber);
      }
    LA(
      [
        [0.036, 0.015],
        [0.038, 0.0178, 1],
        [0.073, 0.0178, 1],
        [0.075, 0.015],
      ],
      bk,
      alloy,
      { y: oy },
    );
    const knob = [
      [0, 0.0085],
      [0.006, 0.0085],
      [0.0065, 0.0112, 1],
      [0.0195, 0.0112, 1],
      [0.021, 0.0098, 1],
      [0.021, 0],
    ];
    LA(knob, dk, alloy, { y: oy + 0.0165, z: 0.0555, rx: -Math.PI / 2 });
    LA(knob, dk, alloy, { y: oy, x: -0.0165, z: 0.0555, ry: -Math.PI / 2 });
    LA(knob, dk, alloy, { y: oy, x: 0.0165, z: 0.0555, ry: Math.PI / 2 });
    for (const z of [-0.028, 0.125]) {
      LA(
        [
          [z - 0.011, 0.015],
          [z - 0.011, 0.0192, 1],
          [z + 0.011, 0.0192, 1],
          [z + 0.011, 0.015],
        ],
        0x3a3d41,
        steel,
        { y: oy },
      );
      BX(0.021, 0.026, 0.021, 0, 0.114, z, 0x3a3d41, steel);
      for (const s of [-1, 1]) CY(0.0065, 0.004, s * 0.0195, oy, z, dk, steel, { ry: Math.PI / 2, n: 6 });
    }
    // the bipod, folded forward along the fore-end
    BX(0.034, 0.014, 0.03, 0, 0.019, 0.4, dk, steel);
    for (const s of [-1, 1]) {
      LA(
        [
          [0.4, 0],
          [0.4, 0.0062],
          [0.5, 0.0062, 1],
          [0.501, 0.0042],
          [0.58, 0.0042],
          [0.582, 0.0082, 1],
          [0.6, 0.0092, 1],
          [0.603, 0.006],
          [0.603, 0],
        ],
        dk,
        steel,
        { x: s * 0.0175, y: 0.019, n: q ? 10 : 6 },
      );
      if (q)
        LA(
          Array.from({ length: 27 }, (_, i) => [0.415 + i * 0.003, i % 2 ? 0.0078 : 0.0066]),
          0x6d7176,
          bright,
          { x: s * 0.0175, y: 0.019, n: 8 },
        ); // its spring
    }
    PIN(0.13, 0.038, 0.047, 0.0032, 0x3c3f43);
    // the bolt, and its handle swept down on the right
    group('bolt', 0, AX, 0);
    CY(0.0178, 0.096, 0, AX, 0.052, 0x9b9fa4, bright);
    CY(0.0235, 0.026, 0, AX, -0.074, bk, steel);
    BX(0.034, 0.0095, 0.011, -0.024, AX - 0.0085, -0.052, bk, steel, 0, 0, 0.5);
    LA(
      [
        [0, 0],
        [0, 0.0045],
        [0.014, 0.006],
        [0.019, 0.0098],
        [0.029, 0.0105],
        [0.035, 0.0078],
        [0.0375, 0],
      ],
      dk,
      steel,
      { x: -0.034, y: AX - 0.014, z: -0.052, ry: -Math.PI / 2 + 0.05, rx: 0.5 },
    );
    group('body');
  },

  // a shoulder-fired rocket launcher: a steel tube in wooden guards, a flared breech, the round in its muzzle
  launcher({ EX, LA, BX, CY, PIN, group, q }) {
    const { steel, wood, paint, rubber, glass, bright } = GUN_K,
      st = 0x35373b,
      wd = 0x7d4526,
      dk = 0x17181a,
      AX = 0.108;
    LA(
      [
        [-0.52, 0.03],
        [-0.522, 0.056, 1],
        [-0.516, 0.0585, 1],
        [-0.49, 0.046],
        [-0.44, 0.034],
        [-0.4, 0.0305],
        [-0.34, 0.0305],
        [-0.325, 0.0232],
        [0.42, 0.0232],
        [0.424, 0.0265, 1],
        [0.452, 0.0265, 1],
        [0.455, 0.025, 1],
        [0.455, 0.0205],
        [0.3, 0.0205],
        [0.3, 0],
      ],
      st,
      steel,
      { y: AX },
    );
    LA(
      [
        [-0.52, 0.03],
        [-0.44, 0.022],
        [-0.3, 0.0205],
        [-0.3, 0],
      ].reverse(),
      0x0c0d0e,
      steel,
      { y: AX },
    );
    // the wooden heat guard, in two halves held by steel bands
    LA(
      [
        [-0.3, 0.0232],
        [-0.297, 0.0335, 1],
        [-0.17, 0.0352],
        [-0.055, 0.0335, 1],
        [-0.052, 0.0232],
      ],
      wd,
      wood,
      { y: AX },
    );
    LA(
      [
        [0.085, 0.0232],
        [0.088, 0.032, 1],
        [0.2, 0.0338],
        [0.317, 0.032, 1],
        [0.32, 0.0232],
      ],
      wd,
      wood,
      { y: AX },
    );
    for (const z of [-0.302, -0.05, 0.083, 0.322])
      LA(
        [
          [z - 0.007, 0.0232],
          [z - 0.007, 0.0348, 1],
          [z + 0.007, 0.0348, 1],
          [z + 0.007, 0.0232],
        ],
        dk,
        steel,
        { y: AX },
      );
    if (q)
      for (const s of [-1, 1])
        for (const [a, b] of [
          [-0.292, -0.06],
          [0.093, 0.312],
        ])
          BX(0.0016, 0.0022, b - a, s * 0.0345, AX, (a + b) / 2, 0x1a0f0a, steel);
    // the trigger group under the tube
    EX(
      [
        [0.072, 0.09], [0.07, 0.055], [0.062, 0.034], [0.05, 0.026], [0.024, 0.024], [0.016, 0.03], [-0.026, 0.036], [-0.034, 0.05],
        [-0.036, 0.09],
      ], // prettier-ignore
      0.026,
      st,
      steel,
      {
        b: 0.003,
        holes: [
          [
            [0.059, 0.055],
            [0.054, 0.037],
            [0.047, 0.032],
            [0.028, 0.031],
            [0.023, 0.037],
            [0.024, 0.055],
          ],
        ],
      },
    );
    EX(
      [
        [0.043, 0.058],
        [0.036, 0.058],
        [0.036, 0.046],
        [0.04, 0.035],
        [0.0445, 0.036],
        [0.042, 0.046],
      ],
      0.007,
      dk,
      steel,
      { b: 0.0014 },
    );
    EX(
      [
        [0.02, 0.036], [0.014, 0.01], [0.004, -0.024], [-0.006, -0.054], [-0.012, -0.06], [-0.044, -0.052], [-0.042, -0.04], [-0.032, -0.008],
        [-0.026, 0.02], [-0.028, 0.038],
      ], // prettier-ignore
      0.03,
      wd,
      wood,
      { b: 0.009, n: 3 },
    );
    BX(0.012, 0.022, 0.012, 0, 0.055, -0.041, dk, steel, -0.4); // the hammer
    PIN(0.066, 0.075, 0.0275, 0.003);
    PIN(-0.028, 0.075, 0.0275, 0.003);
    // the telescope on its bracket (the left side), the iron sights folded along the top
    BX(0.016, 0.03, 0.06, 0.0335, AX + 0.005, 0.03, st, steel);
    BX(0.03, 0.052, 0.074, 0.056, AX + 0.045, 0.02, dk, GUN_K.alloy);
    CY(0.031, 0.05, 0.056, AX + 0.056, 0.078, dk, GUN_K.alloy);
    CY(0.0262, 0.001, 0.056, AX + 0.056, 0.1035, 0x4a2a5c, glass);
    CY(0.028, 0.046, 0.056, AX + 0.056, -0.036, 0x121315, rubber);
    CY(0.02, 0.014, 0.056, AX + 0.078, 0.02, 0x2b2d31, GUN_K.alloy, { rx: -Math.PI / 2 });
    BX(0.012, 0.03, 0.004, 0, AX + 0.036, 0.4, st, steel);
    BX(0.0022, 0.018, 0.0022, 0, AX + 0.056, 0.4, dk, steel);
    BX(0.012, 0.024, 0.004, 0, AX + 0.036, 0.075, st, steel);
    // a sling's rings
    for (const z of [-0.33, 0.36])
      CY(0.004, 0.03, 0, AX - 0.036, z, 0x4b4e53, steel, { ry: Math.PI / 2, n: 8 });
    // the round: a long olive warhead swelling from the muzzle to its shoulder, then the ogive up to the fuse
    group('mag');
    LA(
      [
        [0.36, 0.0195],
        [0.5, 0.0195],
        [0.515, 0.021],
        [0.55, 0.0365],
        [0.575, 0.0425, 1],
        [0.612, 0.0425, 1],
        [0.66, 0.0385],
        [0.72, 0.0285],
        [0.77, 0.0175],
        [0.79, 0.0132, 1],
      ],
      0x4f5a34,
      paint,
      { y: AX },
    );
    LA(
      [
        [0.572, 0.0427],
        [0.5725, 0.0431],
        [0.582, 0.0431],
        [0.5825, 0.0427],
      ],
      0xc9a92e,
      paint,
      { y: AX },
    );
    LA(
      [
        [0.79, 0.0132, 1],
        [0.792, 0.0142, 1],
        [0.8, 0.0142, 1],
        [0.803, 0.0105],
        [0.827, 0.0088, 1],
        [0.829, 0.0062, 1],
        [0.838, 0.0058, 1],
        [0.838, 0],
      ],
      0xa9adb2,
      bright,
      { y: AX },
    );
    group('body');
  },

  // a flamethrower: a fuel bottle slung under a long steel lance, a shrouded nozzle with its pilot light
  flamer({ EX, LA, BX, CY, PIN, group, q }) {
    const { poly, steel, paint, alloy, glass, rubber, bright } = GUN_K,
      dk = 0x17181a,
      st = 0x565a5f,
      red = 0xa3231c;
    EX(
      [
        [-0.12, 0.028], [0.22, 0.028], [0.236, 0.05], [0.236, 0.092], [0.22, 0.104], [-0.105, 0.104], [-0.12, 0.092],
      ], // prettier-ignore
      0.052,
      0x33363a,
      alloy,
      { b: 0.006, n: 2 },
    );
    for (const z of [-0.09, -0.02, 0.05, 0.12, 0.2]) PIN(z, 0.092, 0.0535, 0.0032, 0x6d7176);
    LA(
      [
        [0.22, 0.03],
        [0.236, 0.03, 1],
        [0.242, 0.0235],
        [0.67, 0.0235],
        [0.672, 0.031, 1],
        [0.684, 0.031, 1],
        [0.688, 0.0235],
        [0.69, 0.0235],
      ],
      st,
      steel,
      { y: 0.075 },
    );
    // the shroud, open at the front, holes all round
    LA(
      [
        [0.685, 0.036],
        [0.688, 0.041, 1],
        [0.822, 0.041, 1],
        [0.826, 0.038, 1],
        [0.826, 0.034],
        [0.7, 0.034],
        [0.7, 0],
      ],
      0x26282b,
      steel,
      { y: 0.075 },
    );
    if (q)
      for (let r = 0; r < 4; r++)
        for (let i = 0; i < 10; i++) {
          const a = ((i + (r % 2) * 0.5) / 10) * Math.PI * 2;
          CY(0.013, 0.0014, 0, 0, 0, 0x050506, steel, {
            n: 8,
            m: new THREE.Matrix4()
              .makeRotationZ(a)
              .setPosition(Math.cos(a) * 0.0408, 0.075 + Math.sin(a) * 0.0408, 0.712 + r * 0.027)
              .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)),
          });
        }
    LA(
      [
        [0.7, 0.012],
        [0.79, 0.012],
        [0.812, 0.0085, 1],
        [0.812, 0.005],
        [0.78, 0.005],
        [0.78, 0],
      ],
      0x8d7440,
      bright,
      { y: 0.075 },
    );
    // the pilot: a thin copper pipe along the top to its own little burner
    CY(0.0065, 0.55, 0.012, 0.112, 0.48, 0x9a5b34, bright, { n: 8 });
    BX(0.02, 0.022, 0.05, 0.004, 0.121, 0.735, dk, steel);
    CY(0.011, 0.05, 0.004, 0.121, 0.785, 0x8d7440, bright);
    // the bottle and its valve; the hose and gauge stay with the gun
    group('mag');
    LA(
      [
        [0.135, 0],
        [0.135, 0.022],
        [0.142, 0.043],
        [0.16, 0.057, 1],
        [0.175, 0.06],
        [0.505, 0.06],
        [0.52, 0.057, 1],
        [0.538, 0.043],
        [0.545, 0.022],
        [0.545, 0],
      ],
      red,
      paint,
      { y: -0.012 },
    );
    LA(
      [
        [0.3, 0.0602],
        [0.3005, 0.0607],
        [0.372, 0.0607],
        [0.3725, 0.0602],
      ],
      0xe2b52c,
      paint,
      { y: -0.012 },
    );
    for (const z of [0.215, 0.455])
      LA(
        [
          [z - 0.009, 0.06],
          [z - 0.009, 0.0635, 1],
          [z + 0.009, 0.0635, 1],
          [z + 0.009, 0.06],
        ],
        dk,
        steel,
        { y: -0.012 },
      );
    CY(0.022, 0.03, 0, -0.012, 0.125, 0x8d7440, bright);
    CY(0.034, 0.008, 0, -0.012, 0.106, red, poly);
    group('body');
    CY(0.013, 0.05, 0.02, 0.012, 0.118, dk, rubber, { rx: -Math.PI / 2 - 0.3 });
    CY(0.038, 0.016, 0.034, 0.075, 0.165, 0xb8a56a, bright, { ry: Math.PI / 2 });
    CY(0.033, 0.001, 0.0424, 0.075, 0.165, 0xf0f0ea, poly, { ry: Math.PI / 2 });
    BX(0.001, 0.012, 0.0016, 0.0432, 0.079, 0.168, red, poly, 0.6);
    // the grips: a raked one behind with its trigger, a post under the lance
    EX(
      [
        [0.017, 0.03], [0.01, -0.002], [0.001, -0.034], [-0.009, -0.064], [-0.014, -0.069], [-0.046, -0.062], [-0.044, -0.05], [-0.034, -0.018],
        [-0.028, 0.012], [-0.03, 0.03],
      ], // prettier-ignore
      0.031,
      dk,
      poly,
      { b: 0.009, n: 3 },
    );
    EX(
      [
        [0.068, 0.032], [0.066, 0.004], [0.058, -0.004], [0.026, -0.006], [0.012, 0.004], [0.012, 0.032],
      ], // prettier-ignore
      0.014,
      dk,
      steel,
      {
        b: 0.002,
        holes: [
          [
            [0.061, 0.029],
            [0.059, 0.007],
            [0.054, 0.003],
            [0.028, 0.001],
            [0.02, 0.007],
            [0.02, 0.029],
          ],
        ],
      },
    );
    EX(
      [
        [0.043, 0.032],
        [0.035, 0.032],
        [0.035, 0.02],
        [0.04, 0.008],
        [0.0445, 0.0095],
        [0.0415, 0.02],
      ],
      0.008,
      0x8a1d16,
      poly,
      { b: 0.0014 },
    );
    EX(
      [
        [0.592, 0.054], [0.588, 0.0], [0.578, -0.06], [0.571, -0.066], [0.546, -0.063], [0.543, -0.055], [0.55, 0.0], [0.55, 0.054],
      ], // prettier-ignore
      0.031,
      dk,
      poly,
      { b: 0.009, n: 3 },
    );
    BX(0.054, 0.08, 0.02, 0, 0.066, -0.126, dk, rubber);
  },

  // a rotary gun carried at the hip: spade grips, a motor, a belt box, six barrels that turn
  minigun({ EX, LA, BX, CY, PIN, group, q }) {
    const { poly, steel, alloy, paint, rubber, bright } = GUN_K,
      dk = 0x2d2f33,
      bk = 0x17181a,
      ol = 0x4a5232,
      AY = 0.045;
    EX(
      [
        [0.03, -0.012], [0.045, -0.018], [0.225, -0.018], [0.232, -0.01], [0.232, 0.1], [0.22, 0.108], [0.045, 0.108], [0.03, 0.095],
      ], // prettier-ignore
      0.108,
      dk,
      alloy,
      { b: 0.009, n: 2 },
    );
    BX(0.09, 0.012, 0.15, 0, 0.112, 0.13, bk, steel); // the feed cover, hinged and latched
    for (const z of [0.075, 0.185]) CY(0.012, 0.1, 0, 0.114, z, 0x3c3f43, steel, { ry: Math.PI / 2 });
    for (const s of [-1, 1]) for (const z of [0.055, 0.13, 0.205]) for (const y of [0.0, 0.09]) CY(0.0085, 0.005, s * 0.0545, y, z, 0x5a5d62, steel, { ry: Math.PI / 2, n: 6 }); // prettier-ignore
    // the drive motor down the right side, finned to stay cool
    LA(
      [
        [0.05, 0],
        [0.05, 0.026, 1],
        [0.056, 0.031, 1],
        ...Array.from({ length: 13 }, (_, i) => [0.066 + i * 0.0075, i % 2 ? 0.0335 : 0.029, i % 2]),
        [0.166, 0.031, 1],
        [0.186, 0.031, 1],
        [0.192, 0.022, 1],
        [0.205, 0.022, 1],
        [0.205, 0],
      ],
      0x4b4e53,
      alloy,
      { x: -0.083, y: 0.028 },
    );
    CY(0.014, 0.05, -0.083, 0.062, 0.075, bk, rubber, { rx: -Math.PI / 2 + 0.6 });
    // the two spade grips and the bar they hang from, the button under the right thumb
    for (const s of [-1, 1]) {
      EX(
        [
          [0.014, 0.05], [0.0165, 0.02], [0.013, -0.03], [0.004, -0.068], [-0.003, -0.076], [-0.025, -0.073], [-0.03, -0.064], [-0.022, -0.028],
          [-0.018, 0.02], [-0.016, 0.05],
        ], // prettier-ignore
        0.029,
        bk,
        poly,
        { b: 0.009, n: 3, x: s * 0.05 },
      );
      CY(0.018, 0.05, s * 0.05, 0.062, 0.018, dk, steel);
    }
    BX(0.13, 0.02, 0.022, 0, 0.062, 0.0, dk, alloy);
    CY(0.012, 0.008, -0.05, 0.057, -0.013, 0xb22222, poly);
    // the carry handle over the top
    for (const z of [0.075, 0.205]) BX(0.016, 0.085, 0.016, 0, 0.152, z, bk, steel);
    LA(
      [
        [0.055, 0],
        [0.055, 0.011],
        [0.062, 0.0142, 1],
        ...Array.from({ length: 11 }, (_, i) => [0.085 + i * 0.011, i % 2 ? 0.0148 : 0.013]),
        [0.218, 0.0142, 1],
        [0.225, 0.011],
        [0.225, 0],
      ],
      bk,
      rubber,
      { y: 0.195 },
    );
    // the ammunition box on the left, ribbed, latched, stencilled; the chute up into the feed
    group('mag');
    EX(
      [
        [0.035, -0.13], [0.205, -0.13], [0.21, -0.12], [0.21, 0.008], [0.03, 0.008], [0.03, -0.12],
      ], // prettier-ignore
      0.098,
      ol,
      paint,
      { b: 0.004, n: 2, x: 0.12 },
    );
    BX(0.103, 0.016, 0.186, 0.12, 0.012, 0.12, 0x3f4629, paint);
    for (const y of [-0.095, -0.03]) BX(0.1015, 0.006, 0.172, 0.12, y, 0.12, 0x434b2c, paint);
    BX(0.006, 0.034, 0.022, 0.171, -0.002, 0.12, 0x2b2d31, steel);
    for (let i = 0; i < 3; i++) BX(0.0006, 0.009, 0.028, 0.1695, -0.052, 0.082 + i * 0.038, 0xc9a92e, paint);
    group('body');
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * 1.35;
      BX(0.034, 0.015, 0.062, 0.078 + Math.cos(a) * 0.042 - 0.012, 0.02 + Math.sin(a) * 0.055, 0.13, i % 2 ? 0x33363a : 0x4b4e53, steel, 0, 0, a); // prettier-ignore
    }
    PIN(0.13, 0.045, 0.111, 0.006);
    // the barrels: six, bored, clamped at three places round a spindle, on the rotor at the front of the receiver
    group('spin', 0, AY, 0);
    LA(
      [
        [0.228, 0],
        [0.228, 0.05, 1],
        [0.234, 0.0535, 1],
        [0.292, 0.0535, 1],
        [0.3, 0.049, 1],
        [0.33, 0.046, 1],
        [0.333, 0],
      ],
      0x3a3d41,
      steel,
      { y: AY },
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      LA(
        [
          [0.3, 0.0112],
          [0.42, 0.0108],
          [0.862, 0.0102, 1],
          [0.864, 0.0092, 1],
          [0.864, 0.0048],
          [0.8, 0.0048],
          [0.8, 0],
        ],
        0x3e4145,
        steel,
        { x: Math.cos(a) * 0.0335, y: AY + Math.sin(a) * 0.0335, n: q > 1 ? 12 : 8 },
      );
      if (q) CY(0.009, 0.004, Math.cos(a + 0.52) * 0.042, AY + Math.sin(a + 0.52) * 0.042, 0.334, 0x6d7176, bright, { n: 6 }); // prettier-ignore
    }
    for (const [z, d] of [
      [0.49, 0.02],
      [0.66, 0.014],
      [0.835, 0.024],
    ])
      LA(
        [
          [z - d / 2, 0.012],
          [z - d / 2, 0.0475, 1],
          [z - d / 2 + 0.002, 0.0495, 1],
          [z + d / 2 - 0.002, 0.0495, 1],
          [z + d / 2, 0.0475, 1],
          [z + d / 2, 0.012],
        ],
        0x232528,
        steel,
        { y: AY },
      );
    CY(0.02, 0.55, 0, AY, 0.58, 0x232528, steel);
    group('body');
  },

  // a fragmentation grenade: a smooth cast ball with its fuse, the lever curving down its side, the ring
  grenade({ LA, BX, CY, mat, EX }) {
    const { steel, paint, bright } = GUN_K,
      ol = 0x46512f;
    const R = 0.032,
      ball = [];
    for (let i = 0; i <= 14; i++) {
      const a = -Math.PI / 2 + (i / 14) * Math.PI;
      ball.push([Math.sin(a) * R, Math.max(0, Math.cos(a) * R)]);
    }
    const S = { rx: -Math.PI / 2 };
    LA(ball, ol, paint, S);
    LA(
      [
        [-0.0015, R + 0.0001],
        [-0.0015, R + 0.0007],
        [0.0015, R + 0.0007],
        [0.0015, R + 0.0001],
      ],
      0x39432a,
      paint,
      S,
    ); // the seam
    LA(
      [
        [0.026, 0.016],
        [0.034, 0.0142, 1],
        [0.04, 0.0142, 1],
        [0.041, 0.011],
        [0.054, 0.011, 1],
        [0.056, 0.009, 1],
        [0.056, 0],
      ],
      0x8f9398,
      steel,
      S,
    );
    // the lever: over the fuse, then down round the ball
    const lev = [];
    for (let i = 0; i <= 8; i++) {
      const a = 1.05 - (i / 8) * 1.75;
      lev.push([Math.cos(a) * (R + 0.0045), Math.sin(a) * (R + 0.0045)]);
    }
    EX(
      [[-0.004, 0.0595], [0.012, 0.0585], ...lev, ...lev.slice().reverse().map(([z, y]) => [z - 0.0016, y * 0.985]), [0.011, 0.0568], [-0.004, 0.0578]], // prettier-ignore
      0.0135,
      ol,
      paint,
      { b: 0.0004, m: mat(0, 0, 0, 0, Math.PI / 2, 0) },
    );
    // the pin through the fuse, and its ring
    CY(0.0024, 0.03, 0, 0.0475, 0.002, 0xb0b3b5, bright, { n: 8 });
    const ring = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ring.push([Math.sin(a) * 0.0011, 0.0125 + Math.cos(a) * 0.0011]);
    }
    LA(ring.reverse(), 0xb0b3b5, bright, { x: 0, y: 0.036, z: -0.0165, ry: 0.35, rx: 0.1 });
    for (let i = 0; i < 4; i++)
      BX(0.0025, 0.006, 0.0008, -0.0125 + i * 0.0052, 0.008, 0.0312, 0xc9a92e, paint);
  },

  // a smoke canister, its size and its stencilled band
  smoke({ LA, BX, CY, EX, UP }) {
    const { paint, steel, bright } = GUN_K,
      ol = 0x5a6448,
      S = { rx: UP };
    LA(
      [
        [-0.057, 0],
        [-0.057, 0.0285],
        [-0.0555, 0.0318, 1],
        [-0.053, 0.0322, 1],
        [-0.051, 0.0308],
        [0.049, 0.0308],
        [0.0515, 0.0322, 1],
        [0.055, 0.032, 1],
        [0.057, 0.0292, 1],
        [0.0555, 0.027],
        [0.0555, 0.0145],
        [0.062, 0.0138, 1],
        [0.075, 0.012, 1],
        [0.0775, 0.009, 1],
        [0.0775, 0],
      ],
      ol,
      paint,
      S,
    );
    LA(
      [
        [0.018, 0.0309],
        [0.0185, 0.0314],
        [0.0385, 0.0314],
        [0.039, 0.0309],
      ],
      0xe6e6df,
      paint,
      S,
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      CY(0.0075, 0.001, Math.cos(a) * 0.0205, 0.0562, Math.sin(a) * 0.0205, 0x14160f, paint, {
        rx: UP,
        n: 8,
      });
    }
    EX(
      [
        [-0.006, 0.0815], [0.026, 0.081], [0.0355, 0.073], [0.0368, 0.05], [0.0362, -0.012], [0.0346, -0.012], [0.035, 0.05], [0.0338, 0.072],
        [0.0255, 0.0793], [-0.006, 0.0798],
      ], // prettier-ignore
      0.0145,
      0x8f9398,
      steel,
      { b: 0.0004 },
    );
    CY(0.0024, 0.034, 0, 0.069, 0, 0xb0b3b5, bright, { ry: Math.PI / 2, n: 8 });
    const ring = [];
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ring.push([Math.sin(a) * 0.0012, 0.013 + Math.cos(a) * 0.0012]);
    }
    LA(ring.reverse(), 0xb0b3b5, bright, { x: -0.0195, y: 0.0565, z: 0, ry: Math.PI / 2 + 0.3 });
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 3 + r; i++)
        BX(0.0006, 0.0055, 0.0042, -0.0309, 0.002 - r * 0.011, -0.009 + i * 0.0062, 0xb9bda6, paint);
  },

  // a demolition block in its olive wrapper, the receiver taped on top, the cap in its end
  charge({ BX, CY, LA, EX, UP }) {
    const { poly, paint, cloth, bright, glass, rubber } = GUN_K;
    BX(0.051, 0.038, 0.279, 0, 0, 0, 0x5b6340, paint);
    for (const s of [-1, 1]) BX(0.049, 0.036, 0.005, 0, 0, s * 0.141, 0x4a5233, paint);
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 9 - r * 2; i++)
        BX(0.0028, 0.0006, 0.0085, -0.012 + r * 0.008, 0.0192, -0.112 + i * 0.0118, 0xb6a350, paint);
    for (const z of [0.03, 0.1]) {
      BX(0.0545, 0.0415, 0.024, 0, 0, z, 0x9a9ea2, cloth);
      BX(0.044, 0.03, 0.0236, 0, 0.0345, z, 0x9a9ea2, cloth);
    }
    BX(0.041, 0.027, 0.074, 0, 0.0325, 0.065, 0x222427, poly);
    BX(0.031, 0.002, 0.03, 0, 0.0465, 0.065, 0x16181a, poly);
    CY(0.0062, 0.005, 0.009, 0.048, 0.072, 0xe0261a, glass, { rx: UP, n: 10 });
    CY(0.007, 0.003, -0.009, 0.0475, 0.072, 0x3c3f43, bright, { rx: UP, n: 10 });
    BX(0.0025, 0.008, 0.0025, -0.009, 0.0515, 0.071, 0xb0b3b5, bright, 0.4);
    LA(
      [
        [0, 0.0045],
        [0.012, 0.0045, 1],
        [0.013, 0.0022],
        [0.13, 0.0014],
        [0.131, 0],
      ],
      0x16181a,
      rubber,
      { x: -0.012, y: 0.045, z: 0.045, rx: UP },
    );
    CY(0.0078, 0.05, 0, 0.004, -0.152, 0xb8bcc0, bright);
    for (const [x, c] of [
      [0.005, 0xc0281e],
      [-0.004, 0xd8c23a],
    ]) {
      CY(0.0028, 0.19, x, 0.0206, -0.066, c, rubber, { n: 6 });
      CY(0.0028, 0.024, x, 0.0125, -0.17, c, rubber, { n: 6, rx: -0.9 });
    }
  },

  // a bottle, its label and the rag
  molotov({ LA, EX, UP }) {
    const { glass, cloth, paint } = GUN_K,
      S = { rx: UP };
    LA(
      [
        [-0.066, 0],
        [-0.063, 0.024],
        [-0.066, 0.029],
        [-0.0645, 0.0325],
        [-0.06, 0.0335],
        [0.056, 0.0335],
        [0.07, 0.031],
        [0.086, 0.0235],
        [0.102, 0.0158],
        [0.118, 0.0135],
        [0.158, 0.0128],
        [0.159, 0.0155],
        [0.168, 0.0155],
        [0.1695, 0.0135],
        [0.1695, 0.009],
      ],
      0x4c6a2c,
      glass,
      S,
    );
    LA(
      [
        [-0.04, 0.0336],
        [-0.0395, 0.034],
        [0.0195, 0.034],
        [0.02, 0.0336],
      ],
      0xd2bf8a,
      paint,
      S,
    );
    LA(
      [
        [-0.022, 0.0341],
        [-0.0215, 0.0343],
        [0.003, 0.0343],
        [0.0035, 0.0341],
      ],
      0x8a2f22,
      paint,
      S,
    );
    // the rag: stuffed in the neck, a twist of it standing up and a corner hanging down
    LA(
      [
        [0.15, 0.008],
        [0.169, 0.0125],
        [0.176, 0.019],
        [0.186, 0.0145],
        [0.196, 0.0165],
        [0.206, 0.008],
        [0.21, 0],
      ],
      0xd8ccae,
      cloth,
      { rx: UP, n: 9 },
    );
    EX(
      [
        [0.004, 0.182], [0.02, 0.18], [0.029, 0.166], [0.031, 0.14], [0.037, 0.112], [0.024, 0.104], [0.021, 0.13], [0.018, 0.158], [0.006, 0.168],
      ], // prettier-ignore
      0.022,
      0xcfc2a2,
      cloth,
      { b: 0.004, n: 2 },
    );
  },

  // turned ash: the knob, a slim taped handle, swelling to the barrel and its rounded end
  bat({ LA, q }) {
    const { wood, cloth, paint } = GUN_K;
    LA(
      [
        [-0.095, 0],
        [-0.0945, 0.016],
        [-0.091, 0.0225],
        [-0.085, 0.0242],
        [-0.08, 0.0215],
        [-0.072, 0.0142],
        [-0.05, 0.0128],
        [0.1, 0.0132],
        [0.2, 0.015],
        [0.32, 0.02],
        [0.45, 0.028],
        [0.55, 0.0322],
        [0.72, 0.0335],
        [0.75, 0.0315],
        [0.768, 0.026],
        [0.777, 0.016],
        [0.779, 0],
      ],
      0xc49a62,
      wood,
    );
    const tape = [[-0.071, 0.0142]];
    for (let i = 0; i < (q ? 20 : 6); i++) {
      const z = -0.068 + (i / (q ? 20 : 6)) * 0.215,
        r = 0.0143 + Math.max(0, z) * 0.012;
      tape.push([z, r], [z + 0.0088, r + 0.0009, 0.3]);
    }
    tape.push([0.15, 0.0142]);
    LA(tape, 0x232326, cloth);
    LA(
      [
        [0.52, 0.0312],
        [0.5202, 0.0318],
        [0.526, 0.032],
        [0.5262, 0.0315],
      ],
      0x8a1d16,
      paint,
    );
    LA(
      [
        [0.63, 0.0328],
        [0.6302, 0.0334],
        [0.636, 0.0336],
        [0.6362, 0.033],
      ],
      0x8a1d16,
      paint,
    );
  },

  // a fighting knife: a moulded grip, a crossguard, a satin blade ground to its edge with a clipped point
  knife({ EX, BX, CY, PIN, q }) {
    const { poly, steel, bright } = GUN_K,
      bk = 0x1d1e21;
    EX(
      [
        [-0.056, -0.0145], [-0.04, -0.0165], [-0.028, -0.0135], [-0.014, -0.0165], [0.0, -0.0135], [0.014, -0.0165], [0.03, -0.0135], [0.053, -0.0165],
        [0.053, 0.0155], [0.02, 0.0135], [-0.03, 0.0145], [-0.056, 0.0155],
      ], // prettier-ignore
      0.0225,
      bk,
      poly,
      { b: 0.007, n: 3 },
    );
    if (q) for (let i = 0; i < 9; i++) BX(0.0232, 0.018, 0.0014, 0, 0, -0.042 + i * 0.0105, 0x121315, poly);
    EX(
      [
        [-0.068, -0.0145], [-0.055, -0.0165], [-0.055, 0.0175], [-0.066, 0.0165], [-0.07, 0.004],
      ], // prettier-ignore
      0.024,
      0x3a3d41,
      steel,
      { b: 0.003 },
    );
    EX(
      [
        [0.053, -0.026], [0.061, -0.028], [0.064, -0.018], [0.064, 0.021], [0.06, 0.027], [0.053, 0.0255],
      ], // prettier-ignore
      0.0165,
      0x2b2d30,
      steel,
      { b: 0.0025 },
    );
    // the blade in two layers: the flat, and the ground bevel that runs out to the edge
    EX(
      [
        [0.063, -0.013], [0.18, -0.0145], [0.206, -0.012], [0.23, -0.003], [0.246, 0.0068], [0.224, 0.0085], [0.196, 0.0175], [0.063, 0.0185],
      ], // prettier-ignore
      0.0048,
      0xb4b9bf,
      bright,
      { b: 0.0023 },
    );
    EX(
      [
        [0.063, -0.004],
        [0.184, -0.0045],
        [0.212, 0.0015],
        [0.196, 0.0165],
        [0.063, 0.0175],
      ],
      0.0056,
      0x9298a0,
      bright,
      { b: 0.0005 },
    );
    BX(0.0061, 0.0035, 0.09, 0, 0.0085, 0.118, 0x5f646a, steel); // the fuller
    if (q)
      for (let i = 0; i < 9; i++)
        BX(0.005, 0.0022, 0.0022, 0, 0.0188, 0.072 + i * 0.0042, 0x8d9399, bright, 0.78);
  },
};

/* small things people hold, made the same way, lying in the hand as it closes (HAND_hold): across x, along z */
// a telephone: a slab of glass and metal 7 cm by 15, its corners round, three lenses in a raised corner of its back
const HAND_phone = (lit) => (g) => {
  const slab = (hw, hh, r) => {
    const o = [];
    for (let c = 0; c < 4; c++)
      for (let i = 0; i <= 3; i++) {
        const a = ((c + i / 3) * Math.PI) / 2,
          z = c === 0 || c === 3 ? 1 : -1,
          y = c < 2 ? 1 : -1;
        o.push([z * (hh - r) + Math.cos(a) * r, y * (hw - r) + Math.sin(a) * r]);
      }
    return o;
  };
  g.EX(slab(0.0358, 0.0737, 0.011), 0.0078, 0x2b2e33, GUN_K.alloy, { b: 0.0016, n: 2 });
  g.EX(slab(0.0338, 0.0717, 0.0095), 0.0006, lit ? 0xb9d2ea : 0x0b0d10, lit ? GUN_K.paint : GUN_K.glass, {
    b: 0,
    x: 0.0041,
  });
  g.BX(0.0022, 0.031, 0.034, -0.0046, 0.0165, 0.0525, 0x23262a, GUN_K.glass);
  for (const [z, y] of [
    [0.061, 0.024],
    [0.061, 0.009],
    [0.045, 0.0165],
  ])
    g.CY(0.0118, 0.0022, -0.0062, y, z, 0x0a0b0d, GUN_K.glass, { ry: Math.PI / 2 });
};
GUN_MAKE.phone = HAND_phone(false);
GUN_MAKE.phoneLit = HAND_phone(true);
// a fire crew's branch: the hose's coupling with its lugs, a ball valve with a bail over it, the pistol grip under
// it, the barrel, and the rubber teeth round its mouth; the first metre of the line hangs off the back of it
GUN_MAKE.branch = (g) => {
  const { LA, CY, BX, EX } = g,
    K = GUN_K;
  LA(
    [
      [-0.125, 0.02],
      [-0.125, 0.031, 1],
      [-0.12, 0.034, 1],
      [-0.085, 0.034, 1],
      [-0.081, 0.029, 1],
      [-0.07, 0.027],
    ],
    0xb9bcc0,
    K.alloy,
  );
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    BX(0.012, 0.012, 0.022, Math.sin(a) * 0.036, Math.cos(a) * 0.036, -0.1, 0xb9bcc0, K.alloy, 0, 0, -a);
  }
  LA(
    [
      [-0.072, 0.026],
      [-0.06, 0.036, 1],
      [-0.02, 0.038, 1],
      [-0.008, 0.03, 1],
      [0.02, 0.025],
      [0.12, 0.027],
      [0.135, 0.031, 1],
    ],
    0x202326,
    K.alloy,
  );
  LA(
    [
      [0.13, 0.03],
      [0.134, 0.045, 1],
      [0.15, 0.047],
      [0.198, 0.05],
      [0.204, 0.046, 1],
      [0.2, 0.03],
      [0.15, 0.022],
      [0.15, 0],
    ],
    0xb3221c,
    K.rubber,
  );
  for (const s of [-1, 1]) {
    CY(0.026, 0.012, s * 0.041, 0, -0.04, 0xb9bcc0, K.alloy, { ry: Math.PI / 2 });
    BX(0.007, 0.075, 0.014, s * 0.044, 0.034, -0.026, 0xb3221c, K.paint, 0.35);
  }
  CY(0.02, 0.1, 0, 0.069, -0.012, 0xb3221c, K.rubber, { ry: Math.PI / 2 });
  EX(
    [
      [-0.062, -0.03],
      [-0.02, -0.03],
      [-0.032, -0.09],
      [-0.042, -0.142],
      [-0.076, -0.136],
      [-0.068, -0.08],
    ],
    0.03,
    0x202326,
    K.rubber,
    { b: 0.006, n: 2 },
  );
};
const WPN_MUZZLE = {
  pistol: [0.0885, 0.15],
  smg: [0.071, 0.365],
  shotgun: [0.082, 0.71],
  rifle: [0.082, 0.67],
  sniper: [0.08, 0.875],
  launcher: [0.108, 0.62],
  minigun: [0.045, 0.875],
  flamer: [0.075, 0.835],
  grenade: [0, 0],
  smoke: [0, 0],
  molotov: [0, 0],
  charge: [0, 0],
  bat: [0, 0.7],
  knife: [0, 0.22],
};
// where the other hand holds a long gun: [along the barrel, above the grip's middle]
const WPN_FORE = {
  smg: [0.245, 0.064],
  shotgun: [0.318, 0.044],
  rifle: [0.3, 0.07],
  sniper: [0.3, 0.043],
  launcher: [0.2, 0.094],
};
// what is swapped in a reload: where the hand takes it (gun space), and where it goes to before it comes off
const WPN_SWAP = {
  pistol: { at: [0, -0.066, -0.024], out: [0, -0.1, -0.02] },
  smg: { at: [0.004, -0.075, 0.125], out: [0, -0.12, 0.02] },
  rifle: { at: [0.004, -0.06, 0.112], out: [0, -0.13, 0.01] },
  sniper: { at: [0.004, -0.012, 0.109], out: [0, -0.07, 0] },
  flamer: { at: [0.05, -0.05, 0.3], out: [0.02, -0.12, -0.03] },
  minigun: { at: [0.17, -0.06, 0.12], out: [0.1, -0.04, 0] },
};
// a weapon's shapes by what moves: made once and kept
const GUN_GEO = {};
function GUN_parts(id, q = BOD_Q()) {
  const key = id + q;
  if (GUN_GEO[key]) return GUN_GEO[key];
  const kit = GUN_kit(q);
  GUN_MAKE[id]({ ...kit, q });
  const o = { pivots: kit.pivots, geo: {} };
  for (const n in kit.groups) o.geo[n] = kit.bake(n);
  return (GUN_GEO[key] = o);
}
// all of it as one shape and a grade plainer, for those who only carry it and for what lies about
function GUN_whole(id) {
  const P = GUN_parts(id, Math.max(0, BOD_Q() - 1));
  if (P.whole) return P.whole;
  const names = Object.keys(P.geo).filter((n) => n !== 'shell');
  if (names.length === 1) return (P.whole = P.geo[names[0]]);
  const out = { position: [], normal: [], color: [], aG: [] },
    idx = [];
  for (const n of names) {
    const g = P.geo[n],
      at = out.position.length / 3,
      pv = P.pivots[n] || [0, 0, 0],
      p = g.attributes.position.array;
    for (let i = 0; i < p.length; i++) out.position.push(p[i] + pv[i % 3]);
    for (const a of ['normal', 'color', 'aG']) for (const v of g.attributes[a].array) out[a].push(v);
    for (const i of g.index.array) idx.push(i + at);
  }
  const g = new THREE.BufferGeometry();
  for (const a in out) g.setAttribute(a, new THREE.Float32BufferAttribute(out[a], a === 'aG' ? 2 : 3));
  g.setIndex(idx);
  return (P.whole = g);
}
// a weapon to hold: the body, with what moves on it as children (userData.slide, pump, bolt, mag, spin)
function WPN_model(id) {
  const P = GUN_parts(id),
    m = new THREE.Mesh(P.geo.body, WPN_MAT);
  m.castShadow = true;
  m.userData.muzzle = new V3(0, ...WPN_MUZZLE[id]);
  for (const n in P.geo) {
    if (n === 'body') continue;
    const b = new THREE.Mesh(P.geo[n], WPN_MAT);
    b.position.set(...P.pivots[n]);
    b.castShadow = true;
    b.userData.at = b.position.clone();
    m.add(b);
    m.userData[n] = b;
    if (n === 'shell') b.visible = false;
  }
  return m;
}
