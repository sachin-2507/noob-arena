/* Palmora car bodies, drawn the way real ones are shaped (worked out from photographs of each kind): the side is one
   surface that runs from the middle of the nose round the corner, down the flank and round to the middle of the tail,
   tucked under at the sill, hollow in the doors, creased at the waist and rolled over at the shoulder. The bonnet,
   the boot and the roof are stretched between its edges, the wheel arches are cut into it with a rolled lip, and
   everything else (lamps, grille, shut lines, handles, badges) is laid on the surface itself, so it follows it. */
'use strict';

// what a fitting is made of: roughness, metalness
const CAR_K = {
  poly: [0.62, 0],
  gloss: [0.12, 0.1],
  rubber: [0.92, 0],
  chrome: [0.12, 1],
  alu: [0.34, 0.8],
  steel: [0.42, 0.85],
  cloth: [0.95, 0],
  leather: [0.55, 0],
  lens: [0.08, 0.05],
};
const CAR_TRIM = (() => {
  const m = new THREE.MeshStandardMaterial({
    map: VH_ATLAS,
    vertexColors: true,
    roughness: 1,
    metalness: 1,
  });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aS;\nvarying vec2 vS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = aS;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vS;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vS.x;')
      .replace(
        '#include <metalnessmap_fragment>', // (with no reflections to show, on Low, bare metal would come out black)
        'float metalnessFactor = vS.y;\n#ifndef USE_ENVMAP\nmetalnessFactor *= 0.3;\n#endif',
      );
  };
  m.customProgramCacheKey = () => 'carTrim';
  return m;
})();

// a smooth curve through [at, value] points, straight on past its ends
function CAR_cv(pts) {
  const n = pts.length,
    p = pts[0][0] > pts[n - 1][0] ? pts.slice().reverse() : pts,
    m = p.map((_, i) => {
      const a = p[Math.max(0, i - 1)],
        b = p[Math.min(n - 1, i + 1)];
      return (b[1] - a[1]) / (b[0] - a[0]);
    });
  return (s) => {
    if (s <= p[0][0]) return p[0][1] + m[0] * (s - p[0][0]);
    if (s >= p[n - 1][0]) return p[n - 1][1] + m[n - 1] * (s - p[n - 1][0]);
    let i = 1;
    while (s > p[i][0]) i++;
    const a = p[i - 1],
      b = p[i],
      h = b[0] - a[0],
      t = (s - a[0]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * a[1] +
      (t3 - 2 * t2 + t) * h * m[i - 1] +
      (3 * t2 - 2 * t3) * b[1] +
      (t3 - t2) * h * m[i]
    );
  };
}
const CAR_mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const CAR_unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const CAR_x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const CAR_out = (p, n, k) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];

/* ---- two ways of keeping a shape: skin (points shared, so it is lit as one smooth surface: paint and glass) and
   fittings (a colour and a material to every corner) ---- */
function CAR_skin() {
  const pos = [],
    idx = [],
    map = new Map(),
    lit = new Map(); // (points whose facing is known exactly, from the surface they were taken from)
  const id = (p) => {
    const k = Math.round(p[0] * 4000) + ',' + Math.round(p[1] * 4000) + ',' + Math.round(p[2] * 4000);
    let i = map.get(k);
    if (i === undefined) {
      map.set(k, (i = pos.length / 3));
      pos.push(Math.abs(p[0]) < 1e-4 ? 0 : p[0], p[1], p[2]);
    }
    return i;
  };
  const tri = (a, b, c) => {
    a = id(a);
    b = id(b);
    c = id(c);
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  };
  return {
    pos,
    idx,
    tri,
    face: (p, n) => lit.set(id(p), n),
    quad: (a, b, c, d) => (tri(a, b, c), tri(a, c, d)),
    // a shape made elsewhere, kept apart from what it touches
    add(g) {
      const p = g.attributes.position,
        at = pos.length / 3;
      for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i));
      if (g.index) for (const i of g.index.array) idx.push(at + i);
      else for (let i = 0; i < p.count; i++) idx.push(at + i);
    },
    // the other side of the car
    mirror() {
      const n = idx.length,
        np = pos.length / 3,
        to = [];
      for (let i = 0; i < np; i++) {
        if (pos[i * 3] === 0) to.push(i);
        else {
          to.push(pos.length / 3);
          pos.push(-pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        }
      }
      for (let i = 0; i < n; i += 3) idx.push(to[idx[i]], to[idx[i + 2]], to[idx[i + 1]]);
      for (const [i, v] of [...lit]) if (to[i] !== i) lit.set(to[i], [-v[0], v[1], v[2]]);
    },
    build(m = 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.addGroup(0, idx.length, m);
      g.computeVertexNormals();
      for (const [i, v] of lit) g.attributes.normal.setXYZ(i, v[0], v[1], v[2]);
      g.computeBoundingSphere();
      return g;
    },
  };
}
const CAR_kit = () => ({ pos: [], nor: [], uv: [], col: [], s: [], k: CAR_K.poly });
// the material for what is added from here on
function CAR_as(B, k) {
  for (let i = B.s.length / 2, n = B.pos.length / 3; i < n; i++) B.s.push(B.k[0], B.k[1]);
  B.k = k;
}
function CAR_quad(B, p, n, hex, uv) {
  const c = VH_col.setHex(hex),
    a = p[0],
    e = p[2],
    f = p[1],
    g = p[3],
    w = CAR_x([e[0] - a[0], e[1] - a[1], e[2] - a[2]], [g[0] - f[0], g[1] - f[1], g[2] - f[2]]),
    m = n[0],
    o = n[2],
    // (wound to face the way it says it does)
    out = w[0] * (m[0] + o[0]) + w[1] * (m[1] + o[1]) + w[2] * (m[2] + o[2]) >= 0;
  for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
    B.pos.push(...p[i]);
    B.nor.push(...n[i]);
    B.uv.push(...(uv ? uv[i] : VH_UV.white));
    B.col.push(c.r, c.g, c.b);
  }
}
// both sides alike: what fn adds is added again the other way round
function CAR_both(B, fn) {
  const a = B.pos.length / 3;
  fn();
  CAR_as(B, B.k);
  const b = B.pos.length / 3;
  for (let i = a; i < b; i += 3)
    for (const j of [i, i + 2, i + 1]) {
      B.pos.push(-B.pos[j * 3], B.pos[j * 3 + 1], B.pos[j * 3 + 2]);
      B.nor.push(-B.nor[j * 3], B.nor[j * 3 + 1], B.nor[j * 3 + 2]);
      B.uv.push(B.uv[j * 2], B.uv[j * 2 + 1]);
      B.col.push(B.col[j * 3], B.col[j * 3 + 1], B.col[j * 3 + 2]);
      B.s.push(B.s[j * 2], B.s[j * 2 + 1]);
    }
}
// what is in a kit for the left side (+x), and the same for the right
function CAR_sides(B) {
  const l = CAR_bake(B),
    r = l.clone();
  for (const k of ['position', 'normal']) {
    const a = r.attributes[k];
    for (let i = 0; i < a.count; i += 3) {
      const v = [0, 2, 1].map((j) => [-a.getX(i + j), a.getY(i + j), a.getZ(i + j)]);
      v.forEach((p, j) => a.setXYZ(i + j, ...p));
    }
  }
  r.computeBoundingSphere();
  return [l, r];
}
function CAR_bake(B) {
  CAR_as(B, B.k);
  const g = VH_build(B);
  g.setAttribute('aS', new THREE.Float32BufferAttribute(B.s, 2));
  return g;
}
// a box with its edges rounded off by r, lit as rounded
function CAR_rbox(sx, sy, sz, r, x, y, z, rx, ry, rz) {
  const g = new THREE.BoxGeometry(2, 2, 2, 3, 3, 3),
    p = g.attributes.position,
    n = g.attributes.normal,
    h = [sx / 2, sy / 2, sz / 2],
    R = Math.min(r, h[0], h[1], h[2]);
  for (let i = 0; i < p.count; i++) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)].map((v, k) =>
        Math.abs(v) > 0.9 ? Math.sign(v) * h[k] : Math.sign(v) * (h[k] - R),
      ),
      q = a.map((v, k) => clamp(v, R - h[k], h[k] - R)),
      d = CAR_unit([a[0] - q[0], a[1] - q[1], a[2] - q[2]]);
    p.setXYZ(i, q[0] + d[0] * R, q[1] + d[1] * R, q[2] + d[2] * R);
    n.setXYZ(i, d[0], d[1], d[2]);
  }
  return VH_place(g, x, y, z, rx, ry, rz);
}
function CAR_rb(B, hex, ...a) {
  const g = CAR_rbox(...a);
  VH_add(B, g, hex);
  g.dispose();
}

/* ---- laying things on a surface. sf.at(a, b) is a point of it, sf.n(a, b) the way it faces ---- */
const CAR_surf = (at, da, db) => ({
  at,
  n: (a, b) => {
    const p = at(a + da, b),
      q = at(a - da, b),
      u = at(a, b + db),
      v = at(a, b - db);
    return CAR_unit(CAR_x([p[0] - q[0], p[1] - q[1], p[2] - q[2]], [u[0] - v[0], u[1] - v[1], u[2] - v[2]]));
  },
});
// along a path of [a, b] points: where it goes, which way it faces and which way is across it
function CAR_walk(sf, path, step) {
  const out = [];
  for (let i = 1; i < path.length; i++) {
    const [a0, b0] = path[i - 1],
      [a1, b1] = path[i],
      p = sf.at(a0, b0),
      q = sf.at(a1, b1),
      n = Math.max(1, Math.min(24, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / step)));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n,
        b = b0 + ((b1 - b0) * k) / n;
      out.push({ p: sf.at(a, b), n: sf.n(a, b) });
    }
  }
  out.forEach((o, i) => {
    const a = out[Math.max(0, i - 1)].p,
      b = out[Math.min(out.length - 1, i + 1)].p;
    o.d = CAR_unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    o.x = CAR_unit(CAR_x(o.n, o.d));
  });
  return out;
}
// a line drawn on it (a shut line, a rubber), w across, off proud of it
function CAR_line(B, sf, path, w, off, hex, step = 0.07) {
  const W = CAR_walk(sf, path, step);
  for (let i = 1; i < W.length; i++) {
    const a = W[i - 1],
      b = W[i],
      pt = (o, s) => CAR_out(CAR_out(o.p, o.n, off), o.x, (s * w) / 2);
    CAR_quad(B, [pt(a, -1), pt(b, -1), pt(b, 1), pt(a, 1)], [a.n, b.n, b.n, a.n], hex);
  }
}
// a moulding on it, w across and h proud, its edges sloped (into the fittings, or the paint when hex is null)
function CAR_bar(B, sf, path, w, h, hex, step = 0.09, slope = 0.35) {
  const W = CAR_walk(sf, path, step),
    sec = [
      [-w / 2, -0.004],
      [-w / 2 + h * slope, h],
      [w / 2 - h * slope, h],
      [w / 2, -0.004],
    ],
    pt = (o, [x, y]) => CAR_out(CAR_out(o.p, o.n, y), o.x, x);
  const put = (p, n) => (hex === null ? B.quad(...p) : CAR_quad(B, p, n, hex));
  for (let i = 1; i < W.length; i++) {
    const a = W[i - 1],
      b = W[i];
    for (let k = 0; k < 3; k++) {
      const nn = (o) =>
        k === 1 ? o.n : CAR_unit(CAR_out([o.n[0] * 0.5, o.n[1] * 0.5, o.n[2] * 0.5], o.x, k ? 1 : -1));
      put([pt(a, sec[k]), pt(b, sec[k]), pt(b, sec[k + 1]), pt(a, sec[k + 1])], [nn(a), nn(b), nn(b), nn(a)]);
    }
  }
  for (const [o, s] of [
    [W[0], -1],
    [W[W.length - 1], 1],
  ]) {
    const n = [o.d[0] * s, o.d[1] * s, o.d[2] * s],
      e = sec.map((q) => pt(o, q));
    put(s > 0 ? e : e.reverse(), [n, n, n, n]);
  }
}
// a panel on it, between two lines of [a, b] points (the lower, then the upper); off may change over it
function CAR_band(B, sf, lo, hi, off, hex, o = {}) {
  const nu = o.nu || 6,
    // (fine enough up it to follow every fold of the panel under it)
    rise = Math.max(...lo.map((p, i) => Math.abs(p[1] - hi[Math.min(i, hi.length - 1)][1]))),
    nv = Math.max(o.nv || 1, sf.fine ? Math.min(9, Math.ceil(rise / sf.fine) + 1) : 1),
    us = [];
  // along it, cut wherever the panel under it is, or else evenly
  const m = lo.length - 1,
    slant = lo.some((p, i) => Math.abs(p[0] - hi[Math.min(i, hi.length - 1)][0]) > 1e-4);
  if (!sf.cols || slant) for (let i = 0; i <= nu; i++) us.push(i / nu);
  if (sf.cols)
    for (let k = 0; k < m; k++) {
      const a = lo[k][0],
        b = lo[k + 1][0];
      us.push(k / m, (k + 1) / m);
      for (const c of sf.cols)
        for (const e of c ? [c, -c] : [c]) {
          const f = (e - a) / (b - a);
          if (f > 0.004 && f < 0.996) us.push((k + f) / m);
        }
    }
  us.sort((a, b) => a - b);
  const G = us
    .filter((u, i) => !i || u - us[i - 1] > 1e-4)
    .map((u) => {
      const a = CAR_lerpL(lo, u),
        b = CAR_lerpL(hi, u),
        col = [];
      for (let j = 0; j <= nv; j++) {
        const v = j / nv,
          s = a[0] + (b[0] - a[0]) * v,
          t = a[1] + (b[1] - a[1]) * v,
          n = sf.n(s, t);
        col.push({
          p: CAR_out(sf.at(s, t), n, typeof off === 'number' ? off : off(u, v)),
          n,
          uv: o.uv && [
            o.uv[0] + (o.uv[2] - o.uv[0]) * (o.flip ? 1 - u : u),
            o.uv[1] + (o.uv[3] - o.uv[1]) * v,
          ],
        });
      }
      return col;
    });
  for (let i = 1; i < G.length; i++)
    for (let j = 1; j <= nv; j++) {
      const q = [G[i - 1][j - 1], G[i][j - 1], G[i][j], G[i - 1][j]];
      if (hex === null) B.quad(...q.map((e) => e.p));
      else CAR_quad(B, q.map((e) => e.p), q.map((e) => e.n), hex, o.uv && q.map((e) => e.uv)); // prettier-ignore
    }
}

/* ---- the seven shapes. Along the car in parts of its length (+ to the front), heights in parts of its height, small
   things in metres. sh: the shoulder; sec, nose, tail: how far in the side, the front and the back lie at each height;
   plan: how the side draws in towards the ends; A, C: the feet and tops of the windscreen's and the back window's
   pillars ([foot, foot in the middle, top, top in the middle]); win: the lines between the side windows, their feet and
   tops and what follows each (g glass, b black, p paint) ---- */
const CAR_ROWS = [0, 0.05, 0.1, 0.17, 0.28, 0.44, 0.6, 0.69, 0.72, 0.85, 1];
// prettier-ignore
const CAR_SPEC = {
  // a modern family saloon
  sedan: {
    ax: [0.305, -0.285],
    gap: 0.045,
    fl: 0.012,
    roll: 0.045,
    rise: 0.012,
    n: [2.9, 3.1],
    turn: [0.74, 0.76],
    rock: [[-0.5, 0.27], [-0.36, 0.2], [0.36, 0.185], [0.5, 0.2]],
    sh: [[-0.5, 0.675], [-0.44, 0.697], [-0.36, 0.7], [-0.25, 0.688], [-0.08, 0.665], [0.1, 0.645], [0.2, 0.628], [0.3, 0.602], [0.4, 0.555], [0.47, 0.5], [0.5, 0.465]],
    sec: [[0, 0.075], [0.05, 0.036], [0.1, 0.022], [0.17, 0.02], [0.28, 0.032], [0.44, 0.02], [0.6, 0.007], [0.69, 0], [0.72, 0.011], [0.85, 0.022], [1, 0.036]],
    nose: [[0, 0.12], [0.08, 0.04], [0.2, 0.01], [0.38, 0], [0.55, 0.012], [0.7, 0.035], [0.85, 0.075], [1, 0.13]],
    tail: [[0, 0.12], [0.1, 0.035], [0.3, 0], [0.42, 0.004], [0.5, 0.034], [0.7, 0.05], [0.9, 0.056], [1, 0.07]],
    plan: [[-0.5, 0.1], [-0.4, 0.035], [-0.28, 0.006], [-0.1, 0], [0.1, 0.004], [0.3, 0.018], [0.4, 0.05], [0.5, 0.1]],
    rows: CAR_ROWS,
    led: [[-0.42, 0.075], [-0.3, 0.05], [0, 0.036], [0.18, 0.06]],
    A: [0.175, 0.207, -0.01, 0.006],
    C: [-0.375, -0.4, -0.25, -0.264],
    cowl: 0.69,
    tailY: 0.722,
    hood: [[0.2, 0.69], [0.3, 0.642], [0.4, 0.582], [0.5, 0.497]],
    deck: [[-0.39, 0.722], [-0.45, 0.715], [-0.5, 0.692]],
    ry: [[-0.27, 0.9], [-0.25, 0.916], [-0.12, 0.95], [-0.01, 0.938], [0.02, 0.925]],
    rx: [[-0.27, 0.6], [-0.1, 0.665], [0.01, 0.635]],
    crown: 0.045,
    win: [[0.175, -0.01, 'p'], [0.13, -0.024, 'g'], [-0.072, -0.08, 'b'], [-0.092, -0.096, 'g'], [-0.272, -0.225, 'p'], [-0.375, -0.25]],
    fa: 0.945,
    ra: 0.9,
    hf: [0.05, 0.94],
    hs: [0.07, 0.92],
    hr: [0.09, 0.93],
    bul: [0.035, 0.022, 0.03],
    reach: 1.12,
    skirt: [0.09, 0.05, 0.16],
    bright: 1,
    shut: [
      [[0.178, 0.07], [0.178, 0.4], [0.171, 0.8], [0.164, 1.95]],
      [[-0.081, 0.07], [-0.083, 1.95]],
      [[-0.278, 1.95], [-0.274, 1], [-0.258, 0.83], [-0.23, 0.72], [-0.203, 0.52], [-0.196, 0.3], [-0.196, 0.07]],
      [[0.178, 0.07], [-0.196, 0.07]],
    ],
    handles: [[-0.052, 0.86], [-0.24, 0.87]],
    bootCut: [[0.84, 0], [0.84, 0.99]],
    lampAt: [0.68, 0.8, 0.72, 0.8],
    rim: { n: 5, twin: 0.2, w0: 0.03, w1: 0.03, hex: 0xb9bec4, r: 0.71 },
    fit(c) {
      CAR_grille(c, [[0, 0.6], [0.28, 0.62], [0.43, 0.7]], [[0, 0.82], [0.28, 0.83], [0.43, 0.84]], { bars: 3, frame: 2 });
      CAR_grille(c, [[0, 0.13], [0.4, 0.13], [0.56, 0.2]], [[0, 0.45], [0.36, 0.45], [0.5, 0.4]], { bars: 4, w: 0.012 });
      CAR_grille(c, [[0.66, 0.18], [0.84, 0.24]], [[0.69, 0.48], [0.82, 0.44]], { frame: 2 });
      CAR_headlamp(c, [[0.46, 0.68], [0.62, 0.69], [0.82, 0.74], [1.02, 0.84]], [[0.46, 0.86], [0.62, 0.92], [0.82, 0.97], [1.02, 0.97]], { drl: [0.06, 0.2] });
      CAR_badge(c, 0, 0.73);
      CAR_plate(c, 0, 0.4);
      CAR_taillamp(c, [[0.5, 0.72], [0.7, 0.71], [0.98, 0.76]], [[0.5, 0.9], [0.7, 0.93], [0.98, 0.95]], { bars: [[0.12, 0.4], [0.62, 0.88]], white: [0.54, 0.66, 0.79, 0.825] });
      CAR_plate(c, 1, 0.77);
      CAR_tailSeams(c, 0.82, 0.55);
      if (c.q) for (const x of [-1, 1]) CAR_pipe(c, x * c.W * 0.31, c.A.rock(-c.L / 2) + 0.03, 0.034, 1.5);
    },
  },
  // a five-door hatchback
  hatch: {
    ax: [0.315, -0.3],
    gap: 0.045,
    fl: 0.013,
    roll: 0.045,
    rise: 0.012,
    n: [2.9, 3.4],
    turn: [0.74, 0.72],
    rock: [[-0.5, 0.27], [-0.38, 0.2], [0.38, 0.185], [0.5, 0.2]],
    sh: [[-0.5, 0.635], [-0.44, 0.655], [-0.3, 0.66], [-0.1, 0.647], [0.1, 0.63], [0.2, 0.618], [0.31, 0.594], [0.4, 0.555], [0.47, 0.5], [0.5, 0.468]],
    sec: [[0, 0.075], [0.05, 0.036], [0.1, 0.022], [0.17, 0.02], [0.28, 0.03], [0.44, 0.02], [0.6, 0.008], [0.69, 0], [0.72, 0.01], [0.85, 0.02], [1, 0.034]],
    nose: [[0, 0.1], [0.08, 0.035], [0.2, 0.01], [0.38, 0], [0.55, 0.01], [0.7, 0.028], [0.85, 0.062], [1, 0.115]],
    tail: [[0, 0.1], [0.1, 0.03], [0.3, 0], [0.42, 0.003], [0.5, 0.03], [0.7, 0.04], [0.9, 0.05], [1, 0.065]],
    plan: [[-0.5, 0.075], [-0.4, 0.025], [-0.28, 0.004], [-0.1, 0], [0.1, 0.004], [0.3, 0.016], [0.4, 0.045], [0.5, 0.09]],
    rows: CAR_ROWS,
    led: [[-0.49, 0.045], [-0.3, 0.042], [0, 0.034], [0.19, 0.055]],
    A: [0.185, 0.222, -0.02, 0],
    C: [-0.445, -0.468, -0.375, -0.392],
    cowl: 0.68,
    tailY: 0.67,
    hood: [[0.2, 0.68], [0.3, 0.64], [0.4, 0.585], [0.5, 0.5]],
    deck: [[-0.46, 0.672], [-0.48, 0.668], [-0.5, 0.65]],
    ry: [[-0.4, 0.905], [-0.375, 0.918], [-0.15, 0.95], [-0.02, 0.94], [0.02, 0.922]],
    rx: [[-0.4, 0.62], [-0.15, 0.68], [0, 0.65]],
    crown: 0.045,
    win: [[0.185, -0.02, 'p'], [0.135, -0.036, 'g'], [-0.112, -0.118, 'b'], [-0.136, -0.138, 'g'], [-0.33, -0.3, 'p'], [-0.445, -0.375]],
    fa: 0.945,
    ra: 0.86,
    hf: [0.05, 0.94],
    hs: [0.07, 0.92],
    hr: [0.12, 0.86],
    bul: [0.035, 0.022, 0.03],
    reach: 1.1,
    skirt: [0.09, 0.06, 0.2],
    shut: [
      [[0.19, 0.07], [0.19, 0.4], [0.182, 0.8], [0.174, 1.95]],
      [[-0.123, 0.07], [-0.125, 1.95]],
      [[-0.335, 1.95], [-0.325, 1], [-0.29, 0.8], [-0.243, 0.68], [-0.206, 0.5], [-0.199, 0.3], [-0.199, 0.07]],
      [[0.19, 0.07], [-0.199, 0.07]],
    ],
    handles: [[-0.082, 0.86], [-0.292, 0.88]],
    lampAt: [0.64, 0.8, 0.68, 0.82],
    rim: { n: 5, w0: 0.062, w1: 0.075, hex: 0xb3b8be, r: 0.7 },
    fit(c) {
      CAR_grille(c, [[0, 0.68], [0.28, 0.69], [0.42, 0.72]], [[0, 0.84], [0.28, 0.85], [0.42, 0.86]], { bars: 2, frame: 2 });
      CAR_grille(c, [[0, 0.13], [0.42, 0.13], [0.54, 0.18]], [[0, 0.42], [0.4, 0.42], [0.5, 0.38]], { bars: 4, w: 0.012 });
      CAR_grille(c, [[0.62, 0.18], [0.82, 0.22]], [[0.64, 0.4], [0.8, 0.38]], { bars: 2 });
      CAR_headlamp(c, [[0.44, 0.69], [0.6, 0.68], [0.78, 0.71], [0.96, 0.82]], [[0.44, 0.87], [0.6, 0.93], [0.78, 0.98], [0.96, 0.98]], { drl: [0.06, 0.2] });
      CAR_badge(c, 0, 0.77, 0.085, 0.085);
      CAR_plate(c, 0, 0.45);
      CAR_taillamp(c, [[0.5, 0.72], [0.68, 0.7], [0.92, 0.74]], [[0.5, 0.93], [0.68, 0.96], [0.92, 0.97]], { bars: [[0.12, 0.46], [0.62, 0.88]], white: [0.53, 0.62, 0.8, 0.85] });
      CAR_plate(c, 1, 0.52);
      CAR_badge(c, c.tot, 0.86, 0.085, 0.085);
      CAR_tailSeams(c, 0.8, 0.4);
      CAR_rearWiper(c);
      CAR_lipSpoiler(c, 0.07);
      if (c.q) for (const x of [-1, 1]) CAR_pipe(c, x * c.W * 0.3, c.A.rock(-c.L / 2) + 0.02, 0.032);
    },
  },
  // a big American sport-utility
  suv: {
    ax: [0.31, -0.3],
    gap: 0.055,
    fl: 0.022,
    roll: 0.05,
    rise: 0.014,
    n: [4.2, 4],
    turn: [0.78, 0.76],
    rock: [[-0.5, 0.36], [-0.38, 0.28], [0.38, 0.27], [0.5, 0.31]],
    sh: [[-0.5, 0.605], [-0.4, 0.615], [-0.1, 0.612], [0.1, 0.607], [0.2, 0.602], [0.31, 0.59], [0.42, 0.566], [0.48, 0.542], [0.5, 0.532]],
    sec: [[0, 0.08], [0.05, 0.04], [0.1, 0.024], [0.17, 0.018], [0.28, 0.026], [0.44, 0.02], [0.6, 0.012], [0.69, 0.004], [0.72, 0], [0.85, 0.007], [1, 0.028]],
    nose: [[0, 0.1], [0.08, 0.03], [0.2, 0.004], [0.36, 0], [0.42, 0.018], [0.7, 0.03], [0.85, 0.045], [1, 0.075]],
    tail: [[0, 0.1], [0.1, 0.02], [0.28, 0], [0.36, 0.004], [0.42, 0.045], [0.7, 0.05], [0.9, 0.056], [1, 0.066]],
    plan: [[-0.5, 0.055], [-0.4, 0.016], [-0.28, 0.002], [-0.1, 0], [0.1, 0.002], [0.3, 0.008], [0.4, 0.025], [0.5, 0.055]],
    rows: CAR_ROWS,
    led: [[-0.49, 0.04], [-0.3, 0.04], [0, 0.036], [0.19, 0.055]],
    A: [0.185, 0.22, 0.045, 0.062],
    C: [-0.462, -0.476, -0.425, -0.436],
    cowl: 0.645,
    tailY: 0.62,
    hood: [[0.2, 0.645], [0.3, 0.628], [0.42, 0.598], [0.5, 0.55]],
    deck: [[-0.47, 0.622], [-0.485, 0.62], [-0.5, 0.612]],
    ry: [[-0.44, 0.925], [-0.42, 0.932], [-0.15, 0.948], [0.045, 0.938], [0.07, 0.928]],
    rx: [[-0.44, 0.72], [-0.15, 0.755], [0.05, 0.73]],
    crown: 0.05,
    win: [[0.185, 0.045, 'p'], [0.145, 0.03, 'g'], [-0.082, -0.084, 'b'], [-0.104, -0.105, 'g'], [-0.272, -0.268, 'b'], [-0.295, -0.29, 'g'], [-0.43, -0.4, 'p'], [-0.462, -0.425]],
    fa: 0.945,
    ra: 0.87,
    hf: [0.05, 0.94],
    hs: [0.07, 0.91],
    hr: [0.1, 0.88],
    bul: [0.03, 0.022, 0.025],
    reach: 1.12,
    mirrorK: 1.2,
    skirt: [0.16, 0.12, 0.2],
    bright: 2,
    shut: [
      [[0.188, 0.13], [0.188, 0.5], [0.182, 0.8], [0.175, 1.95]],
      [[-0.092, 0.13], [-0.093, 1.95]],
      [[-0.285, 1.95], [-0.282, 1], [-0.262, 0.72], [-0.228, 0.6], [-0.206, 0.4], [-0.2, 0.13]],
      [[0.188, 0.13], [-0.2, 0.13]],
    ],
    handles: [[-0.06, 0.8], [-0.254, 0.81]],
    lampAt: [0.75, 0.82, 0.8, 0.8],
    rim: { n: 6, twin: 0.13, w0: 0.03, w1: 0.036, hex: 0x9aa0a6, r: 0.68, w: 0.25 },
    fit(c) {
      CAR_grille(c, [[0, 0.46], [0.35, 0.46], [0.56, 0.48]], [[0, 0.9], [0.35, 0.9], [0.58, 0.88]], { bars: 5, w: 0.03, h: 0.016, frame: 1, hex: 0x2a2d31 });
      CAR_grille(c, [[0, 0.17], [0.5, 0.17]], [[0, 0.34], [0.46, 0.34]], { bars: 2 });
      CAR_headlamp(c, [[0.61, 0.6], [0.78, 0.6], [0.95, 0.64], [1.08, 0.7]], [[0.61, 0.9], [0.78, 0.92], [0.95, 0.93], [1.08, 0.92]], { drl: [0.78, 0.94], eyes: [0.24, 0.54], eye: 0.042 });
      CAR_badge(c, 0, 0.68, 0.18, 0.07);
      CAR_plate(c, 0, 0.27);
      CAR_fogs(c, 0.78, 0.26);
      CAR_taillamp(c, [[0.72, 0.5], [0.8, 0.5], [0.98, 0.52]], [[0.72, 0.98], [0.8, 0.99], [0.98, 0.98]], { bars: [[0.05, 0.44], [0.6, 0.95]], white: [0.74, 0.82, 0.73, 0.77] });
      CAR_plate(c, 1, 0.66);
      CAR_badge(c, c.tot, 0.86, 0.18, 0.07);
      CAR_tailSeams(c, 0.69, 0.44);
      CAR_rearWiper(c);
      CAR_lipSpoiler(c, 0.09);
      CAR_clad(c, 0.055);
      CAR_steps(c);
      // rails along the roof on their feet
      const { T, RF } = c;
      c.as('alu');
      if (c.q)
        CAR_both(T, () => {
          const at = (v) => CAR_out(RF.at(0.86, v), [0, 1, 0], 0.045);
          for (let i = 0; i < 6; i++) VH_tube(T, 0x7e8388, 0.014, at(0.1 + i * 0.13), at(0.23 + i * 0.13));
          for (const v of [0.1, 0.36, 0.62, 0.88]) VH_tube(T, 0x1a1b1e, 0.016, at(v), CAR_out(at(v), [0, -1, 0], 0.05));
        });
    },
  },
  // a full-size pickup with a single cab
  pickup: {
    ax: [0.315, -0.305],
    gap: 0.06,
    fl: 0.026,
    roll: 0.045,
    rise: 0.014,
    n: [4.4, 6],
    turn: [0.78, 0.86],
    rock: [[-0.5, 0.42], [-0.38, 0.33], [0.38, 0.31], [0.5, 0.35]],
    sh: [[-0.5, 0.628], [-0.2, 0.628], [-0.1, 0.625], [0.05, 0.617], [0.2, 0.612], [0.31, 0.602], [0.42, 0.58], [0.48, 0.556], [0.5, 0.546]],
    sec: [[0, 0.07], [0.05, 0.034], [0.1, 0.02], [0.17, 0.016], [0.28, 0.024], [0.44, 0.02], [0.6, 0.012], [0.69, 0.003], [0.72, 0], [0.85, 0.008], [1, 0.024]],
    nose: [[0, 0.11], [0.08, 0.02], [0.2, 0], [0.32, 0.002], [0.38, 0.035], [0.7, 0.038], [0.85, 0.045], [1, 0.07]],
    tail: [[0, 0.1], [0.08, 0.05], [0.28, 0.05], [0.42, 0.05], [0.6, 0.05], [0.8, 0.05], [0.9, 0.052], [1, 0.06]],
    plan: [[-0.5, 0.03], [-0.4, 0.008], [-0.28, 0], [-0.1, 0], [0.1, 0.002], [0.3, 0.006], [0.4, 0.022], [0.5, 0.05]],
    rows: CAR_ROWS,
    led: [[-0.14, 0.05], [0, 0.04], [0.2, 0.055]],
    A: [0.195, 0.23, 0.07, 0.086],
    C: [-0.118, -0.121, -0.1, -0.104],
    cowl: 0.655,
    tailY: 0.638,
    hood: [[0.2, 0.655], [0.3, 0.642], [0.42, 0.614], [0.5, 0.566]],
    ry: [[-0.11, 0.925], [-0.09, 0.934], [0, 0.945], [0.07, 0.938], [0.09, 0.928]],
    rx: [[-0.11, 0.69], [0, 0.73], [0.08, 0.71]],
    crown: 0.05,
    win: [[0.195, 0.07, 'p'], [0.155, 0.052, 'g'], [-0.078, -0.078, 'p'], [-0.118, -0.1]],
    fa: 0.945,
    ra: 0.72,
    hf: [0.05, 0.94],
    hs: [0.07, 0.91],
    hr: [0.12, 0.9],
    bul: [0.03, 0.02, 0.012],
    reach: 1.12,
    mirrorK: 1.25,
    noRear: true,
    bed: true,
    cabEnd: -0.112,
    skirt: [0.12, 0.07, 0],
    bright: 1,
    dome: (x, z, u) => 0.022 * (1 - BOD_st(0.4, 0.56, u)),
    shut: [
      [[0.196, 0.09], [0.196, 0.5], [0.19, 0.8], [0.184, 1.95]],
      [[-0.09, 0.09], [-0.09, 1.95]],
      [[-0.128, 0.02], [-0.128, 1.98]],
      [[0.196, 0.09], [-0.09, 0.09]],
    ],
    handles: [[-0.058, 0.82]],
    lampAt: [0.76, 0.78, 0.9, 0.75],
    rim: { n: 5, twin: 0.17, w0: 0.036, w1: 0.036, hex: 0xaab0b6, r: 0.64, w: 0.265 },
    fit(c) {
      CAR_grille(c, [[0, 0.42], [0.35, 0.42], [0.6, 0.44]], [[0, 0.93], [0.35, 0.93], [0.62, 0.9]], { bars: 3, w: 0.05, h: 0.02, frame: 1, hex: 0xa4a9af, bright: true });
      CAR_headlamp(c, [[0.65, 0.48], [0.8, 0.48], [0.95, 0.52], [1.06, 0.58]], [[0.65, 0.92], [0.8, 0.93], [0.95, 0.93], [1.06, 0.92]], { drl: [0.8, 0.95], eyes: [0.28, 0.56], eye: 0.044 });
      CAR_badge(c, 0, 0.68, 0.22, 0.08);
      CAR_bumperBar(c);
      CAR_fogs(c, 0.76, 0.17);
      CAR_plate(c, 0, 0.2, 0.03);
      CAR_taillamp(c, [[0.86, 0.42], [0.92, 0.42], [1.06, 0.42]], [[0.86, 0.96], [0.92, 0.97], [1.06, 0.96]], { bars: [[0.05, 0.4], [0.62, 0.95]], white: [0.87, 0.95, 0.66, 0.72] });
      CAR_clad(c, 0.05);
      CAR_steps(c);
      CAR_bed(c);
      if (c.q) CAR_pipe(c, -c.W * 0.33, 0.36, 0.036);
    },
  },
  // a big two-door with a long bonnet and wide hips
  muscle: {
    ax: [0.3, -0.275],
    gap: 0.05,
    fl: 0.026,
    roll: 0.05,
    rise: 0.01,
    n: [4, 3.8],
    turn: [0.76, 0.76],
    rock: [[-0.5, 0.29], [-0.36, 0.19], [0.36, 0.175], [0.5, 0.19]],
    sh: [[-0.5, 0.715], [-0.42, 0.745], [-0.3, 0.755], [-0.18, 0.735], [-0.05, 0.7], [0.08, 0.692], [0.2, 0.7], [0.3, 0.698], [0.4, 0.672], [0.47, 0.63], [0.5, 0.605]],
    sec: [[0, 0.085], [0.05, 0.045], [0.1, 0.03], [0.17, 0.026], [0.28, 0.034], [0.44, 0.024], [0.6, 0.012], [0.69, 0], [0.72, 0.004], [0.85, 0.016], [1, 0.034]],
    nose: [[0, 0.12], [0.08, 0.03], [0.2, 0.004], [0.4, 0], [0.5, 0.022], [0.7, 0.03], [0.85, 0.03], [1, 0.055]],
    tail: [[0, 0.12], [0.1, 0.03], [0.3, 0], [0.42, 0.01], [0.5, 0.04], [0.7, 0.045], [0.9, 0.04], [1, 0.05]],
    plan: [[-0.5, 0.075], [-0.4, 0.02], [-0.28, 0], [-0.1, 0.02], [0.05, 0.028], [0.2, 0.014], [0.3, 0.01], [0.4, 0.03], [0.5, 0.075]],
    rows: CAR_ROWS,
    led: [[-0.42, 0.16], [-0.3, 0.1], [-0.1, 0.05], [0.13, 0.06]],
    A: [0.128, 0.162, -0.035, -0.02],
    C: [-0.372, -0.4, -0.245, -0.26],
    cowl: 0.735,
    tailY: 0.79,
    hood: [[0.15, 0.735], [0.25, 0.738], [0.36, 0.72], [0.44, 0.685], [0.5, 0.63]],
    deck: [[-0.39, 0.79], [-0.45, 0.785], [-0.5, 0.75]],
    ry: [[-0.265, 0.9], [-0.24, 0.915], [-0.13, 0.94], [-0.035, 0.93], [-0.01, 0.915]],
    rx: [[-0.27, 0.56], [-0.12, 0.625], [-0.03, 0.6]],
    crown: 0.045,
    win: [[0.128, -0.035, 'p'], [0.09, -0.05, 'g'], [-0.158, -0.142, 'b'], [-0.172, -0.156, 'g'], [-0.27, -0.215, 'p'], [-0.372, -0.245]],
    fa: 0.945,
    ra: 0.86,
    hf: [0.06, 0.93],
    hs: [0.08, 0.91],
    hr: [0.1, 0.92],
    bul: [0.03, 0.02, 0.03],
    reach: 1.08,
    skirt: [0.1, 0.07, 0.2],
    dome: (x, z, u, v) => 0.026 * (1 - BOD_st(0.36, 0.5, u)) * BOD_st(0.02, 0.2, v) * (1 - BOD_st(0.72, 0.98, v)),
    shut: [
      [[0.132, 0.09], [0.132, 0.4], [0.128, 0.8], [0.12, 1.95]],
      [[-0.168, 1.95], [-0.166, 1], [-0.162, 0.5], [-0.158, 0.09]],
      [[0.132, 0.09], [-0.158, 0.09]],
    ],
    handles: [[-0.13, 0.84]],
    bootCut: [[0.8, 0], [0.8, 0.99]],
    lampAt: [0.62, 0.76, 0.5, 0.75],
    rim: { n: 5, twin: 0.2, w0: 0.034, w1: 0.04, hex: 0x26282b, r: 0.73, w: 0.26, dark: 1, lip: 0x8f949a },
    fit(c) {
      // one wide black mouth with the four round lamps in it
      CAR_grille(c, [[0, 0.52], [0.5, 0.52], [0.82, 0.54]], [[0, 0.94], [0.5, 0.94], [0.84, 0.92]], { mesh: 18, frame: 2 });
      CAR_roundLamps(c, [[0.52, 0.73], [0.71, 0.73]], 0.058);
      CAR_grille(c, [[0, 0.14], [0.5, 0.14], [0.64, 0.18]], [[0, 0.42], [0.44, 0.42], [0.58, 0.38]], { bars: 3 });
      CAR_plate(c, 0, 0.3);
      CAR_fogs(c, 0.8, 0.27);
      CAR_taillamp(c, [[0.04, 0.62], [0.4, 0.62], [0.78, 0.64]], [[0.04, 0.88], [0.4, 0.88], [0.78, 0.88]], { bars: [[0.16, 0.84]], white: [0.36, 0.42, 0.7, 0.8] });
      CAR_plate(c, 1, 0.34);
      CAR_tailSeams(c, 0.84, 0.54);
      CAR_scoop(c);
      CAR_deckSpoiler(c, 0.05, 0.15);
      CAR_ventStripes(c);
      if (c.q) for (const x of [-1, 1]) CAR_pipe(c, x * c.W * 0.33, c.A.rock(-c.L / 2) + 0.03, 0.04, 1.6);
    },
  },
  // a mid-engined supercar
  super: {
    ax: [0.3, -0.285],
    gap: 0.04,
    fl: 0.024,
    roll: 0.05,
    rise: 0.006,
    n: [2.5, 3],
    turn: [0.72, 0.76],
    rock: [[-0.5, 0.25], [-0.36, 0.13], [0.36, 0.12], [0.5, 0.12]],
    sh: [[-0.5, 0.74], [-0.42, 0.785], [-0.3, 0.81], [-0.18, 0.765], [-0.06, 0.7], [0.06, 0.66], [0.18, 0.67], [0.29, 0.685], [0.38, 0.625], [0.46, 0.51], [0.5, 0.42]],
    sec: [[0, 0.09], [0.05, 0.03], [0.1, 0.012], [0.17, 0.014], [0.28, 0.05], [0.44, 0.062], [0.6, 0.036], [0.69, 0.012], [0.72, 0], [0.85, 0.008], [1, 0.032]],
    nose: [[0, 0.05], [0.08, 0], [0.2, 0.02], [0.4, 0.05], [0.55, 0.06], [0.7, 0.09], [0.85, 0.15], [1, 0.24]],
    tail: [[0, 0.2], [0.1, 0.12], [0.3, 0.03], [0.42, 0.01], [0.5, 0.03], [0.7, 0.05], [0.9, 0.02], [1, 0]],
    plan: [[-0.5, 0.06], [-0.4, 0.012], [-0.28, 0], [-0.12, 0.03], [0.04, 0.05], [0.2, 0.03], [0.3, 0.02], [0.4, 0.05], [0.5, 0.11]],
    rows: CAR_ROWS,
    led: [[-0.36, 0.3], [-0.2, 0.17], [-0.05, 0.08], [0.2, 0.11]],
    A: [0.195, 0.238, 0, 0.02],
    C: [-0.33, -0.36, -0.14, -0.155],
    cowl: 0.655,
    tailY: 0.8,
    hood: [[0.22, 0.655], [0.3, 0.61], [0.4, 0.53], [0.5, 0.42]],
    deck: [[-0.35, 0.8], [-0.42, 0.79], [-0.5, 0.78]],
    ry: [[-0.16, 0.9], [-0.13, 0.915], [-0.06, 0.935], [0, 0.925], [0.03, 0.91]],
    rx: [[-0.33, 0.46], [-0.14, 0.52], [-0.05, 0.555], [0, 0.53]],
    crown: 0.04,
    win: [[0.195, 0, 'p'], [0.15, -0.012, 'g'], [-0.115, -0.09, 'b'], [-0.2, -0.12, 'p'], [-0.33, -0.14]],
    fa: 0.94,
    ra: 0.72,
    hf: [0.05, 0.93],
    hs: [0.07, 0.9],
    hr: [0.12, 0.9],
    bul: [0.05, 0.035, 0.01],
    reach: 1.12,
    seatY: -0.02,
    noRear: true,
    cabEnd: -0.19,
    skirt: [0.12, 0.1, 0.38],
    hoodCut: [[0.03, 0.8], [0.5, 0.74], [0.97, 0.6]],
    shut: [
      [[0.185, 0.12], [0.18, 0.5], [0.165, 0.85], [0.17, 1.95]],
      [[-0.12, 1.95], [-0.13, 1], [-0.1, 0.5], [-0.07, 0.12]],
      [[0.185, 0.12], [-0.07, 0.12]],
    ],
    handles: [],
    lampAt: [0.72, 0.8, 0.62, 0.8],
    rim: { n: 5, twin: 0.24, w0: 0.026, w1: 0.028, hex: 0x4a4d52, r: 0.75, w: 0.28, dish: 0.02 },
    fit(c) {
      CAR_grille(c, [[0, 0.16], [0.34, 0.16]], [[0, 0.44], [0.26, 0.44]], { mesh: 9 });
      CAR_grille(c, [[0.42, 0.16], [0.86, 0.2]], [[0.46, 0.5], [0.84, 0.6]], { bars: 2, w: 0.02 });
      CAR_headlamp(c, [[0.54, 0.7], [0.7, 0.68], [0.9, 0.72], [1.12, 0.84]], [[0.54, 0.8], [0.7, 0.9], [0.9, 1.02], [1.12, 1.1]], { drl: [0.04, 0.16], eyes: [0.34, 0.56], eye: 0.026 });
      CAR_badge(c, 0, 0.72, 0.07, 0.08);
      CAR_grille(c, [[c.tot, 0.42], [c.tot - 0.5, 0.42], [c.tot - 0.88, 0.46]], [[c.tot, 0.72], [c.tot - 0.5, 0.74], [c.tot - 0.84, 0.76]], { mesh: 16 });
      CAR_taillamp(c, [[0.36, 0.76], [0.6, 0.77], [0.94, 0.8]], [[0.36, 0.84], [0.6, 0.86], [0.94, 0.9]], { bars: [[0.1, 0.9]] });
      CAR_plate(c, 1, 0.55);
      CAR_superFit(c);
      if (c.q) for (const x of [-1, 1]) CAR_pipe(c, x * 0.24, 0.48, 0.05, 1.25);
    },
  },
  // a tall panel van
  van: {
    ax: [0.325, -0.29],
    gap: 0.05,
    fl: 0.016,
    roll: 0.035,
    rise: 0.006,
    n: [3.6, 7],
    turn: [0.76, 0.9],
    rock: [[-0.5, 0.36], [-0.36, 0.28], [0.38, 0.27], [0.5, 0.27]],
    sh: [[-0.5, 0.52], [-0.2, 0.52], [0.1, 0.52], [0.24, 0.515], [0.31, 0.505], [0.38, 0.475], [0.45, 0.425], [0.5, 0.372]],
    sec: [[0, 0.06], [0.05, 0.03], [0.1, 0.018], [0.17, 0.014], [0.28, 0.02], [0.44, 0.02], [0.6, 0.016], [0.69, 0.004], [0.72, 0], [0.85, 0.004], [1, 0.012]],
    nose: [[0, 0.09], [0.08, 0.03], [0.2, 0.006], [0.36, 0], [0.5, 0.02], [0.7, 0.05], [0.85, 0.09], [1, 0.14]],
    tail: [[0, 0.08], [0.1, 0.02], [0.18, 0.02], [0.3, 0.05], [0.42, 0.05], [0.7, 0.05], [0.9, 0.05], [1, 0.052]],
    plan: [[-0.5, 0.03], [-0.4, 0.006], [-0.28, 0], [0.1, 0], [0.25, 0.004], [0.33, 0.014], [0.42, 0.05], [0.5, 0.1]],
    rows: CAR_ROWS,
    led: [[-0.5, 0.004], [0, 0.006], [0.2, 0.02], [0.3, 0.05]],
    A: [0.3, 0.352, 0.185, 0.212],
    C: [-0.484, -0.487, -0.476, -0.479],
    cowl: 0.545,
    tailY: 0.53,
    hood: [[0.35, 0.545], [0.4, 0.52], [0.45, 0.475], [0.5, 0.4]],
    deck: [[-0.485, 0.53], [-0.492, 0.53], [-0.5, 0.529]],
    ry: [[-0.48, 0.955], [-0.2, 0.96], [0.1, 0.957], [0.185, 0.94], [0.21, 0.928]],
    rx: [[-0.48, 0.86], [0, 0.865], [0.15, 0.84], [0.2, 0.8]],
    crown: 0.045,
    win: [[0.3, 0.185, 'p'], [0.262, 0.165, 'g'], [0.12, 0.12, 'p'], [0.1, 0.1, 'p'], [-0.12, -0.12, 'p'], [-0.3, -0.3, 'p'], [-0.484, -0.476]],
    fa: 0.94,
    ra: 0.8,
    hf: [0.05, 0.92],
    hs: [0.06, 0.74],
    hr: [0.2, 0.8],
    bul: [0.04, 0.03, 0.006],
    reach: 1.1,
    mirrorK: 1.35,
    noRear: true,
    cabEnd: 0.06,
    skirt: [0.3, 0.14, 0.26],
    hoodCut: [[0.03, 0.9], [0.5, 0.88], [0.97, 0.8]],
    shut: [
      [[0.232, 0.14], [0.234, 0.5], [0.262, 0.9], [0.285, 1.9]],
      [[0.112, 0.14], [0.112, 1.98]],
      [[0.232, 0.14], [0.112, 0.14]],
      [[0.1, 0.1], [0.1, 1.98]],
      [[-0.13, 0.1], [-0.13, 1.98]],
    ],
    handles: [[0.136, 0.84], [0.078, 0.84]],
    lampAt: [0.82, 0.8, 0.92, 0.6],
    rim: { n: 6, w0: 0.05, w1: 0.05, hex: 0xa2a7ad, r: 0.62, w: 0.235 },
    fit(c) {
      CAR_grille(c, [[0, 0.44], [0.4, 0.45], [0.55, 0.5]], [[0, 0.74], [0.4, 0.75], [0.52, 0.76]], { bars: 3, w: 0.022, frame: 2 });
      CAR_grille(c, [[0, 0.08], [0.55, 0.08]], [[0, 0.24], [0.5, 0.24]], { bars: 2 });
      CAR_headlamp(c, [[0.6, 0.5], [0.78, 0.5], [0.94, 0.58], [1.08, 0.72]], [[0.6, 0.8], [0.78, 0.9], [0.94, 0.98], [1.08, 1]], { drl: [0.06, 0.18], eyes: [0.28, 0.54], eye: 0.04 });
      CAR_badge(c, 0, 0.6, 0.13, 0.08);
      CAR_plate(c, 0, 0.32);
      CAR_vanFit(c);
    },
  },
};

/* ---- the side of the body: P(s, t) with s metres round it from the middle of the nose to the middle of the tail
   and t up it, 0 at the sill, 1 where the shoulder starts to roll over and 2 where that has turned level ---- */
function CAR_shell(d, S) {
  const L = d.len,
    W = d.wid,
    r = d.wr,
    H = d.hgt,
    cv = (a, kz, ky) => CAR_cv(a.map(([z, y]) => [z * kz, y * ky])),
    sh = cv(S.sh, L, H),
    plan = cv(S.plan, L, 1),
    rock = cv(S.rock, L, 1),
    sec = CAR_cv(S.sec),
    ends = [CAR_cv(S.nose), CAR_cv(S.tail)],
    Ra = r + S.gap,
    ax = [S.ax[0] * L, S.ax[1] * L],
    zF = L / 2 + 0.02,
    zK = [ax[0] + Ra + 0.035, ax[1] - Ra - 0.035],
    dp = zK.map((z) => (plan(z + 0.02) - plan(z - 0.02)) / 0.04);
  const flare = (z, y) => {
    let f = 0;
    for (const c of ax) {
      const q = (y < r ? Math.abs(z - c) : Math.hypot(z - c, y - r)) - Ra;
      if (q < 0.11) f = Math.max(f, S.fl * (1 - BOD_st(0.004, 0.11, Math.max(0, q))));
    }
    return f;
  };
  const yAt = (z, t) => {
    const a = rock(z),
      e = sh(z) - S.roll;
    return t <= 1 ? a + (e - a) * t : e + S.roll * Math.sin(((t - 1) * Math.PI) / 2);
  };
  const tOf = (z, y) => (y - rock(z)) / (sh(z) - S.roll - rock(z));
  const corner = (e, ph, t) => {
    const g = e ? -1 : 1,
      K = zK[e],
      k = t <= 1 ? 0 : 1 - Math.cos(((t - 1) * Math.PI) / 2),
      tt = clamp(t, 0, 1),
      n = 2 / S.n[e],
      c = Math.max(0, Math.cos(ph)) ** n,
      q = Math.max(0, Math.sin(ph)) ** n,
      z = K + (g * (zF - ends[e](tt) - S.roll * k) - K) * q,
      y = yAt(K + (g * zF - K) * q, t);
    return [(W / 2 - sec(tt) - S.roll * k - plan(K) - dp[e] * (z - K) + flare(z, y)) * c, y, z];
  };
  // the corners, by length round them from the middle
  const tab = [0, 1].map((e) => {
    const a = [[0, Math.PI / 2]];
    let l = 0,
      p = corner(e, Math.PI / 2, 0.6);
    for (let i = 1; i <= 160; i++) {
      const ph = (Math.PI / 2) * (1 - i / 160) ** 1.6,
        q = corner(e, ph, 0.6);
      l += Math.hypot(q[0] - p[0], q[2] - p[2]);
      a.push([l, ph]);
      p = q;
    }
    return a;
  });
  const phi = (e, l) => {
    const a = tab[e];
    let i = 1;
    while (i < a.length - 1 && a[i][0] < l) i++;
    return a[i - 1][1] + ((a[i][1] - a[i - 1][1]) * (l - a[i - 1][0])) / (a[i][0] - a[i - 1][0]);
  };
  const sF = tab[0][160][0],
    sR = tab[1][160][0],
    sL = zK[0] - zK[1],
    tot = sF + sL + sR;
  const P = (s, t) => {
    if (s < 0) return ((s = P(-s, t)), [-s[0], s[1], s[2]]);
    if (s > tot) return ((s = P(2 * tot - s, t)), [-s[0], s[1], s[2]]);
    if (s <= sF) return corner(0, phi(0, s), t);
    if (s >= sF + sL) return corner(1, phi(1, tot - s), t);
    const z = zK[0] - (s - sF),
      y = yAt(z, t),
      k = t <= 1 ? 0 : 1 - Math.cos(((t - 1) * Math.PI) / 2);
    return [W / 2 - sec(clamp(t, 0, 1)) - S.roll * k - plan(z) + flare(z, y), y, z];
  };
  // round to where the top edge is at z
  const sAt = (z) => {
    if (z <= zK[0] && z >= zK[1]) return sF + zK[0] - z;
    let a = z > 0 ? 0 : sF + sL,
      b = z > 0 ? sF : tot;
    for (let i = 0; i < 26; i++) {
      const m = (a + b) / 2;
      if (P(m, 2)[2] > z) a = m;
      else b = m;
    }
    return (a + b) / 2;
  };
  return {
    P,
    sf: CAR_surf(P, 0.006, 0.01),
    sF,
    sR,
    sL,
    tot,
    zK,
    ax,
    Ra,
    rock,
    sh,
    yAt,
    tOf,
    sAt,
    L,
    W,
    H,
    r,
  };
}
// a panel stretched between its four edges: c0 and c1 across it from the middle out (at its near and far ends), d0
// down the middle and d1 down the outside
function CAR_sheet(c0, c1, d0, d1, lift) {
  const nu = c0.length - 1,
    nv = d0.length - 1,
    G = [];
  for (let i = 0; i <= nu; i++) {
    G.push([]);
    const u = i / nu,
      b = 1 - u ** 2.1;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv,
        q = [0, 1, 2].map(
          (k) =>
            (1 - v) * c0[i][k] +
            v * c1[i][k] +
            b * (d0[j][k] - (1 - v) * d0[0][k] - v * d0[nv][k]) +
            (1 - b) * (d1[j][k] - (1 - v) * d1[0][k] - v * d1[nv][k]),
        );
      if (lift && i < nu && j && j < nv) q[1] += lift(q[0], q[2], u, v);
      G[i].push(q);
    }
  }
  const at = (a, b) => {
    a = clamp(a, 0, 1) * nu;
    b = clamp(b, 0, 1) * nv;
    const i = Math.min(nu - 1, Math.floor(a)),
      j = Math.min(nv - 1, Math.floor(b));
    return CAR_mix(CAR_mix(G[i][j], G[i + 1][j], a - i), CAR_mix(G[i][j + 1], G[i + 1][j + 1], a - i), b - j);
  };
  return { G, nu, nv, at };
}

/* ---- the whole body. q: 0 a far-off car, 1, 2 close to ---- */
function CAR_make(d, q) {
  const S = CAR_SPEC[d.body],
    A = CAR_shell(d, S),
    { P, sf: sf0, tot, ax, Ra, L, W, H, r } = A,
    M = CAR_skin(),
    GL = CAR_skin(),
    T = CAR_kit(),
    HB = CAR_kit(),
    TB = CAR_kit(),
    SG = CAR_kit(), // the indicators of one side, lit
    DC = CAR_kit(),
    BLACK = 0x0a0b0c;
  /* the side, cut away over the wheels */
  const zA = S.A[0] * L,
    zC = S.C[0] * L,
    sA = A.sAt(zA),
    sC = A.sAt(zC),
    nc = q > 1 ? 12 : q ? 9 : 5,
    na = q > 1 ? 14 : q ? 10 : 6,
    nb = q > 1 ? 9 : q ? 6 : 3;
  let cols = [];
  for (let i = 0; i <= nc; i++) cols.push((A.sF * i) / nc, tot - (A.sR * i) / nc);
  for (const c of ax) {
    for (let i = 0; i <= na; i++) cols.push(A.sAt(c + Ra * Math.cos((Math.PI * i) / na)));
    cols.push(A.sAt(c + Ra + 0.0015), A.sAt(c - Ra - 0.0015));
    // (and where the flare round it dies away)
    if (q) for (const g of q > 1 ? [0.05, 0.1] : [0.09]) cols.push(A.sAt(c + Ra + g), A.sAt(c - Ra - g));
  }
  const m0 = A.sAt(ax[0] - Ra),
    m1 = A.sAt(ax[1] + Ra);
  for (let i = 1; i < nb; i++) cols.push(m0 + ((m1 - m0) * i) / nb);
  // (the roof pillars' feet each get a line of their own, in place of the nearest)
  for (const e of [sA, sC]) {
    const edge = (s) => ax.some((c) => Math.abs(Math.abs(A.zK[0] - (s - A.sF) - c) - Ra) < 0.002);
    cols = cols.filter((s) => Math.abs(s - e) > 0.035 || s === 0 || s === tot || edge(s));
    cols.push(e);
  }
  cols.sort((a, b) => a - b);
  cols = cols.filter((s, i) => !i || s - cols[i - 1] > 1e-5);
  const zOf = (s) => (s > A.sF && s < A.sF + A.sL ? A.zK[0] - (s - A.sF) : null);
  const rows = (q > 1 ? S.rows : q ? S.rows.filter((_, i) => i % 2 === 0 || i > S.rows.length - 3) : [0, 0.2, 0.62, 0.72, 1]).concat(q > 1 ? [1.34, 1.67, 2] : q ? [1.5, 2] : [2]); // prettier-ignore
  const wall = cols.map((s) => {
    const z = zOf(s);
    let lo = null,
      cz = 0;
    if (z !== null)
      for (const c of ax)
        if (Math.abs(z - c) < Ra + 1e-4)
          ((lo = r + Math.sqrt(Math.max(0, Ra * Ra - (z - c) ** 2))), (cz = c));
    // (just outside an arch: the same place as its edge, but going all the way down)
    const tw = z !== null && ax.find((c) => Math.abs(Math.abs(z - c) - Ra - 0.0015) < 2e-4);
    if (tw !== false && tw !== undefined) s = A.sAt(tw + Math.sign(z - tw) * Ra);
    const ts = [];
    const col = rows.map((t) => {
      if (lo === null || t >= 1) return (ts.push(t), P(s, t));
      const a = A.rock(z),
        e = A.sh(z) - S.roll,
        // (the rows above it stay where they are)
        top = Math.min(Math.max(lo + 0.07, a + (e - a) * 0.6), e - 0.006),
        y = a + (e - a) * t;
      ts.push(A.tOf(z, y < top ? lo + ((y - a) / (top - a)) * (top - lo) : y));
      return P(s, ts[ts.length - 1]);
    });
    return { s, z, lo, cz, col, ts };
  });
  for (const w of wall)
    for (let j = 0; j < rows.length - 1; j++) if (rows[j] < 1.7) M.face(w.col[j], sf0.n(w.s, w.ts[j]));
  // the side as it really is once cut up into flats: what is laid on it follows these, so nothing sinks in
  const onCol = (w, t) => {
    let j = 1;
    if (w.lo === null || t >= 1) {
      while (j < rows.length - 1 && rows[j] < t) j++;
      return CAR_mix(w.col[j - 1], w.col[j], (t - rows[j - 1]) / (rows[j] - rows[j - 1]));
    }
    const y = A.yAt(w.z, t);
    if (y <= w.col[0][1]) return P(w.s, t);
    while (j < rows.length - 1 && w.col[j][1] < y) j++;
    return CAR_mix(
      w.col[j - 1],
      w.col[j],
      (y - w.col[j - 1][1]) / Math.max(1e-5, w.col[j][1] - w.col[j - 1][1]),
    );
  };
  const onWall = (s, t) => {
    if (s < 0) return ((s = onWall(-s, t)), [-s[0], s[1], s[2]]);
    if (s > tot) return ((s = onWall(2 * tot - s, t)), [-s[0], s[1], s[2]]);
    let a = 0,
      b = wall.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (wall[m].s <= s) a = m;
      else b = m;
    }
    const g = wall[b].s - wall[a].s;
    return CAR_mix(onCol(wall[a], t), onCol(wall[b], t), g > 1e-6 ? (s - wall[a].s) / g : 0);
  };
  const sf = { at: onWall, n: sf0.n, fine: q > 1 ? 0.06 : q ? 0.09 : 0.15, cols: wall.map((w) => w.s) };
  for (let i = 1; i < wall.length; i++) {
    const a = wall[i - 1],
      b = wall[i];
    if (b.s - a.s < 1e-6) {
      // the upright edge of an arch, turned in
      const [e, o] = a.lo === null ? [b, a] : [a, b],
        n = [0, 0, Math.sign(e.cz - e.z)],
        p = o.col[0],
        u = e.col[0];
      CAR_as(T, CAR_K.rubber);
      CAR_both(T, () =>
        CAR_quad(T, [p, u, [u[0] - 0.09, u[1], u[2]], [p[0] - 0.09, p[1], p[2]]], [n, n, n, n], 0x060607),
      );
      continue;
    }
    for (let j = 1; j < rows.length; j++) M.quad(a.col[j - 1], b.col[j - 1], b.col[j], a.col[j]);
    // the edge at the bottom, turned in
    const tuck = (w) => {
      const p = w.col[0];
      if (w.lo !== null) return [p[0] - 0.05, p[1], p[2]];
      const n = sf0.n(w.s, 0.05);
      return [p[0] - n[0] * 0.07, p[1] + 0.004, p[2] - n[2] * 0.07];
    };
    if (q) M.quad(tuck(a), tuck(b), b.col[0], a.col[0]);
  }
  const top = (k) => wall[k].col[rows.length - 1],
    ix = (s) => wall.reduce((b, w, i) => (Math.abs(w.s - s) < Math.abs(wall[b].s - s) ? i : b), 0),
    iA = ix(sA),
    iC = ix(sC),
    iF = Math.min(iA - 1, ix(A.sF * S.turn[0])),
    iR = Math.max(iC + 1, ix(tot - A.sR * S.turn[1]));

  /* the glasshouse: its foot, its top edge, and the lines between them where the windows start and stop */
  const cv = (a, kz, ky) => CAR_cv(a.map(([z, y]) => [z * kz, y * ky])),
    led = cv(S.led, L, 1),
    yr = cv(S.ry, L, H),
    xr = cv(S.rx, L, W / 2),
    foot = (z) => {
      const p = P(A.sAt(z), 2);
      return [p[0] - led(z), p[1] + S.rise, z];
    },
    eave = (z) => [xr(z), yr(z), z],
    sub = (a, n) => {
      // the windows' columns, with more between
      const o = [];
      a.forEach((w, i) => {
        o.push(w);
        if (i < a.length - 1) {
          // (and long painted panels cut up too, so they are not twisted flats)
          const m = w[2] === 'g' ? n : q ? Math.ceil(((w[0] - a[i + 1][0]) * L) / 0.45) : 1;
          for (let k = 1; k < m; k++)
            o.push([w[0] + ((a[i + 1][0] - w[0]) * k) / m, w[1] + ((a[i + 1][1] - w[1]) * k) / m, w[2]]);
        }
      });
      return o;
    },
    side = sub(S.win, q > 1 ? 3 : q ? 2 : 1).map(([a, b, t]) => ({
      B: foot(a * L),
      T: eave(b * L),
      t,
      f: 's',
    })),
    cA = side[0],
    cC = side[side.length - 1],
    screen = (e, glass, corner, hc, bow, bowT, n) => {
      // from the middle out to the pillar
      const fx = n > 4 ? [0, 0.26, 0.52, 0.76, glass, 1] : [0, 0.5, glass, 1];
      return fx.map((f) => ({
        B: [corner.B[0] * f, hc + (corner.B[1] - hc) * f ** 2.2, corner.B[2] + bow * (1 - f ** 2.2)],
        T: [corner.T[0] * f, corner.T[1] + S.crown * (1 - f ** 2), corner.T[2] + bowT * (1 - f ** 2.2)],
        t: f < glass ? 'g' : 'p',
        f: e,
      }));
    },
    nx = q > 1 ? 5 : 3,
    front = screen('f', S.fa, cA, S.cowl * H, (S.A[1] - S.A[0]) * L, (S.A[3] - S.A[2]) * L, nx),
    rear = screen('r', S.ra, cC, S.tailY * H, (S.C[1] - S.C[0]) * L, (S.C[3] - S.C[2]) * L, nx);
  // round from the middle of the windscreen to the middle of the back window
  const ring = [
    ...front.slice(0, -1),
    ...side,
    ...rear
      .slice(0, -1)
      .reverse()
      .map((c) => c),
  ];
  for (let i = 0; i < ring.length; i++) ring[i].t = ring[i].t || 'p';
  // (counting from the pillar in, each back-window line speaks for the gap on its inner side)
  const nr = rear.length;
  for (let i = 0; i < nr - 1; i++)
    ring[ring.length - nr + i].t = i === 0 ? 'p' : S.back === false ? 'p' : 'g';
  if (S.back === false) for (let i = ring.length - nr; i < ring.length; i++) ring[i].t = 'p';
  const HS_ = q ? [0, 0.35, 0.68, 1] : [0, 1],
    span = { f: S.hf, s: S.hs, r: S.hr };
  for (const c of ring) {
    const [a, b] = span[c.f];
    c.h = [0, ...HS_.map((k) => a + (b - a) * k), 1];
  }
  const bul = { f: S.bul[0], s: S.bul[1], r: S.bul[2] };
  const face = (a, j) => {
    a = clamp(a, 0, ring.length - 1);
    const i = Math.min(ring.length - 2, Math.floor(a)),
      f = a - i,
      A1 = ring[i],
      B1 = ring[i + 1],
      nh = A1.h.length - 1,
      jj = clamp(j, 0, nh),
      k = Math.min(nh - 1, Math.floor(jj)),
      one = (c) => {
        const h = c.h[k] + (c.h[k + 1] - c.h[k]) * (jj - k) + (j - jj) * 0.1,
          p = CAR_mix(c.B, c.T, h),
          e = 4 * h * (1 - h) * bul[c.f];
        if (c.f === 's') {
          p[0] += e;
          p[1] += e * 0.3;
        } else {
          const g = c.f === 'f' ? 1 : -1,
            m = p[0] / (c.f === 'f' ? cA.B[0] : cC.B[0]);
          p[2] += g * e * 0.6 * (1 - 0.6 * m * m);
          p[1] += e * (1 - 0.6 * m * m);
        }
        return p;
      };
    return CAR_mix(one(A1), one(B1), f);
  };
  // the rubber it stands on
  CAR_as(T, CAR_K.rubber);
  CAR_both(T, () => {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1],
        b = ring[i],
        n = CAR_unit([b.B[2] - a.B[2], 0, a.B[0] - b.B[0]]).map((v) => -v),
        dn = (p) => [p[0], p[1] - S.rise - 0.012, p[2]];
      CAR_quad(T, [a.B, b.B, dn(b.B), dn(a.B)], [n, n, n, n], 0x08090a);
    }
  });
  const fsf = CAR_surf((a, b) => (a < 0 ? ((a = face(-a, b)), [-a[0], a[1], a[2]]) : face(a, b)), 0.02, 0.05),
    nh = ring[0].h.length - 1,
    roof = [],
    HEAD = S.liner || 0x6a665f;
  // (the back-window's lines run from the pillar inwards, like the ring)
  for (let i = 0; i < ring.length - 1; i++) {
    const kind = ring[i].t;
    for (let j = 0; j < nh; j++) {
      const c = [face(i, j), face(i + 1, j), face(i + 1, j + 1), face(i, j + 1)],
        glass = kind === 'g' && j > 0 && j < nh - 1,
        n = c.map((_, k) => fsf.n(i + (k === 1 || k === 2 ? 1 : 0), j + (k > 1 ? 1 : 0)));
      if (glass) {
        const g = c.map((p, k) => CAR_out(p, n[k], -0.006));
        GL.quad(...g);
        continue;
      }
      if (kind === 'b' && j > 0 && j < nh - 1) {
        CAR_as(T, CAR_K.gloss);
        CAR_quad(T, c, n, BLACK);
      } else M.quad(...c);
      if (q) {
        // the lining behind it
        CAR_as(T, CAR_K.cloth);
        const b = c.map((p, k) => CAR_out(p, n[k], -0.03));
        CAR_quad(T, [b[1], b[0], b[3], b[2]], n.map((v) => [-v[0], -v[1], -v[2]]), kind === 'b' ? 0x1a1a1c : HEAD); // prettier-ignore
      }
    }
  }
  /* the roof: over the edge, then stretched across */
  const lip = ring.map((c) => {
    const t = face(ring.indexOf(c), nh),
      e = c.f === 's' ? 1 : 0,
      edge = c === cA || c === cC;
    return [
      Math.max(0, t[0] - (e ? 0.05 : 0.05 * (t[0] / Math.max(0.01, cA.T[0])))),
      t[1] + 0.022,
      t[2] + (c.f === 'f' || c === cA ? -0.04 : c.f === 'r' || c === cC ? 0.04 : 0) * (edge ? 0.7 : 1),
    ];
  });
  for (let i = 1; i < ring.length; i++) M.quad(face(i - 1, nh), face(i, nh), lip[i], lip[i - 1]);
  const nf = front.length - 1,
    L0 = lip.slice(0, nf + 1),
    L1 = lip.slice(lip.length - nr).reverse(),
    Ls = lip.slice(nf, lip.length - nr + 1),
    mid = Ls.map((p, j) => {
      const v = j / (Ls.length - 1),
        z = L0[0][2] + (L1[0][2] - L0[0][2]) * ((Ls[0][2] - p[2]) / (Ls[0][2] - Ls[Ls.length - 1][2]));
      return [0, L0[0][1] + (L1[0][1] - L0[0][1]) * v + (yr(z) - (yr(L0[0][2]) + (yr(L1[0][2]) - yr(L0[0][2])) * v)), z]; // prettier-ignore
    }),
    RF = CAR_sheet(L0, L1, mid, Ls);
  roof.push(RF);
  const spread = (K, B, flip) => {
    for (let i = 0; i < K.nu; i++)
      for (let j = 0; j < K.nv; j++) {
        const g = [K.G[i][j], K.G[i + 1][j], K.G[i + 1][j + 1], K.G[i][j + 1]];
        B.quad(...(flip ? g.reverse() : g));
      }
  };
  spread(RF, M);
  if (q) {
    CAR_as(T, CAR_K.cloth);
    const dn = [0, -1, 0];
    for (let i = 0; i < RF.nu; i++)
      for (let j = 0; j < RF.nv; j++)
        CAR_quad(T, [RF.G[i][j], RF.G[i][j + 1], RF.G[i + 1][j + 1], RF.G[i + 1][j]].map((p) => [p[0], p[1] - 0.035, p[2]]), [dn, dn, dn, dn], HEAD); // prettier-ignore
  }
  /* the bonnet and the boot, out to the shoulders, and the ledge under the side windows between them */
  const lay = (near, end, dir) => {
    // near: the glasshouse's foot from the middle out; end: the ring's indices round the car
    const [i0, i1, iMid] = end,
      out = [],
      across = [],
      stp = dir > 0 ? -1 : 1;
    for (let k = i0; k !== i1 + stp; k += stp) out.push(top(k));
    for (let k = iMid; ; k += dir > 0 ? 1 : -1) {
      across.push(top(k));
      if (k === i1) break;
    }
    const nu = across.length - 1,
      c0 = [];
    for (let i = 0; i < nu; i++) {
      const f = (i / (nu - 1)) * (near.length - 1),
        a = Math.min(near.length - 2, Math.floor(f)),
        p = CAR_mix(near[a].B, near[a + 1].B, f - a);
      c0.push([p[0], p[1] - S.rise, p[2]]);
    }
    c0.push(out[0]);
    const crv = cv(dir > 0 ? S.hood : S.deck, L, H),
      z0 = c0[0][2],
      z1 = across[0][2],
      e0 = c0[0][1] - crv(z0),
      e1 = across[0][1] - crv(z1),
      zz = out.map((p) => (out[0][2] - p[2]) / (out[0][2] - out[out.length - 1][2])),
      d0 = zz.map((f) => {
        const z = z0 + (z1 - z0) * f;
        return [0, crv(z) + e0 * (1 - f) ** 3 + e1 * f ** 3, z];
      });
    return CAR_sheet(c0, across, d0, out, (dir > 0 ? S.dome : S.bump) || null);
  };
  const HD = lay(front, [iA, iF, 0], 1),
    TR = S.bed ? null : lay(rear, [iC, iR, wall.length - 1], -1);
  spread(HD, M, true);
  if (TR) spread(TR, M);
  for (let i = iA + 1; i <= iC; i++) {
    const a = top(i - 1),
      b = top(i),
      fa = foot(clamp(a[2], zC, zA)),
      fb = foot(clamp(b[2], zC, zA));
    fa[1] -= S.rise;
    fb[1] -= S.rise;
    M.quad(a, b, fb, fa);
  }
  const hsf = CAR_surf((a, b) => HD.at(b, a), 0.02, 0.02), // (down the bonnet, then out across it)
    tsf = TR && CAR_surf((a, b) => TR.at(a, b), 0.02, 0.02),
    rsf = CAR_surf((a, b) => RF.at(a, b), 0.02, 0.02);

  /* and all that goes on it */
  const seatZ = zA - S.reach,
    belt = A.sh(seatZ),
    // (the head under the roof, but sat well down below the window line: a van's driver was perched up at the
    // top of the cab with the wheel in their lap)
    seat = {
      x: W * (S.seatX || 0.2),
      y: Math.min(H * 0.93 - 1.33 + (S.seatY || 0), belt - 0.66),
      z: seatZ,
    },
    hip = seat.y + 0.39,
    swY = Math.min(belt + 0.03, hip + 0.6),
    swZ = seat.z + 0.3;
  const c = {
    d, S, A, P, sf, L, W, H, r, q, M, GL, T, HB, TB, SG, DC, tot, ax, Ra, zA, zC, front, side, rear, ring, face, fsf, nh, HD, TR, RF, hsf, tsf, rsf, seat, hip, belt, swY, swZ, wall, rows, top, iA, iC, iR, cA, cC, foot, yr, xr,
    // round the side to z (a fraction of the length)
    s: (z) => A.sAt(z * L),
    back: (s) => tot - s,
    as: (k) => CAR_as(T, CAR_K[k]),
  }; // prettier-ignore
  CAR_common(c);
  S.fit(c);
  if (q) CAR_cabin(c);
  M.mirror();
  GL.mirror();
  return {
    body: M.build(0),
    glass: GL.build(q ? 0 : 1),
    trim: CAR_bake(T),
    head: CAR_bake(HB),
    tail: CAR_bake(TB),
    sig: CAR_sides(SG),
    decal: DC.pos.length ? CAR_bake(DC) : null,
    seat,
    wheelAt: [seat.x, swY, swZ],
    floor: Math.max(A.rock(0) + 0.07, hip - 0.42), // (as CAR_cabin lays it, and its front wall)
    fire: zA - 0.06,
    belt,
    door: DOOR_lines(c, foot, eave), // (the front door's outline: doors.js)
    swY,
    swZ,
    hip,
    helm: c.helm,
    // (the sill of the driver's window: how far out and how high)
    win: foot(seat.z + 0.1),
    dials: c.dials,
    ax,
    roof: RF.at(0, 0.45)[1],
    roofY: (x, z) => {
      const a = RF.at(0, 0)[2],
        b = RF.at(0, 1)[2];
      return RF.at(Math.abs(x) / xr(z), (a - z) / (a - b))[1];
    },
    lampF: P(S.lampAt[0], S.lampAt[1]),
    lampR: P(tot - S.lampAt[2], S.lampAt[3]),
  };
}

/* ---- what every car has ---- */
function CAR_common(c) {
  const { A, P, sf, T, W, L, H, q, S, ax, Ra, r, M, wall } = c,
    BLACK = 0x0a0b0c;
  // the wheel wells
  c.as('rubber');
  CAR_both(T, () => {
    const n = q ? 10 : 5,
      x1 = W / 2 - 0.36;
    for (const z of ax)
      for (let i = 0; i < n; i++) {
        const p = [i, i + 1].map((k) => {
            const a = -0.35 + ((Math.PI + 0.7) * k) / n;
            return [Math.cos(a), Math.sin(a)];
          }),
          R = Ra + 0.012,
          v = (e, x) => [
            x === null ? P(A.sAt(z + e[0] * Ra), 0.45)[0] - 0.047 : x,
            r + e[1] * (x === null ? Ra : R),
            z + e[0] * (x === null ? Ra : R),
          ],
          nn = (e) => [0, -e[1], -e[0]];
        CAR_quad(T, [v(p[0], null), v(p[1], null), v(p[1], x1), v(p[0], x1)], [nn(p[0]), nn(p[1]), nn(p[1]), nn(p[0])], 0x060607); // prettier-ignore
        const sd = [1, 0, 0];
        CAR_quad(T, [[x1, r, z], v(p[0], x1), v(p[1], x1), [x1, r, z]], [sd, sd, sd, sd], 0x050506);
      }
  });
  // the floor pan
  const zf = L / 2 - 0.42,
    yb = A.rock(0) + 0.012;
  VH_box(T, 0x070708, W * 0.62, 0.05, zf * 2, 0, yb + 0.02, 0);
  VH_box(T, 0x070708, W - 0.18, 0.04, ax[0] - ax[1] - Ra * 2 - 0.02, 0, yb + 0.02, (ax[0] + ax[1]) / 2);
  // black skirts under the bumpers and along the sills
  const tF = S.skirt[0],
    tS = S.skirt[1],
    tR = S.skirt[2],
    s0 = A.sAt(ax[0] + Ra + 0.012),
    s1 = A.sAt(ax[0] - Ra - 0.012),
    s2 = A.sAt(ax[1] + Ra + 0.012),
    s3 = A.sAt(ax[1] - Ra - 0.012);
  c.as('poly');
  CAR_both(T, () => {
    if (tF) CAR_band(T, sf, [[0, 0], [s0 * 0.5, 0], [s0, 0]], [[0, tF], [s0 * 0.5, tF], [s0, tF * 0.7]], 0.004, 0x101113, { nu: q ? 14 : 6 }); // prettier-ignore
    if (tS)
      CAR_band(
        T,
        sf,
        [
          [s1, 0],
          [s2, 0],
        ],
        [
          [s1, tS],
          [s2, tS],
        ],
        0.004,
        0x101113,
        { nu: q ? 8 : 2 },
      );
    if (tR) CAR_band(T, sf, [[s3, 0], [(s3 + A.tot) / 2, 0], [A.tot, 0]], [[s3, tR * 0.7], [(s3 + A.tot) / 2, tR], [A.tot, tR]], 0.004, 0x101113, { nu: q ? 14 : 6 }); // prettier-ignore
  });
  if (c.d.police) CAR_police(c);
  if (c.d.medic) CAR_medic(c);
  if (c.d.taxi) CAR_taxi(c);
  if (!q) return;
  // the rubbers round the glass
  const runs = [];
  let at = -1;
  c.ring.forEach((e, i) => {
    const g = e.t === 'g' && i < c.ring.length - 1;
    if (g && at < 0) at = i;
    if (!g && at >= 0) (runs.push([at, i]), (at = -1));
  });
  if (at >= 0) runs.push([at, c.ring.length - 1]);
  c.runs = runs;
  CAR_both(T, () => {
    for (const [a, b] of runs) {
      const lo = 1,
        hi = c.nh - 1,
        endA = a > 0,
        endB = b < c.ring.length - 1;
      c.as('rubber');
      const wide = c.ring[a].f === 's' ? 0.016 : 0.034;
      CAR_line(T, c.fsf, [[a, lo], [b, lo]], wide, 0.0015, 0x08090a); // prettier-ignore
      CAR_line(T, c.fsf, [[b, hi], [a, hi]], wide, 0.0015, 0x08090a); // prettier-ignore
      if (endA) CAR_line(T, c.fsf, [[a, hi], [a, lo]], wide, 0.0015, 0x08090a); // prettier-ignore
      if (endB) CAR_line(T, c.fsf, [[b, lo], [b, hi]], wide, 0.0015, 0x08090a); // prettier-ignore
    }
    // the strip along the foot of the side windows
    c.as(S.bright ? 'chrome' : 'gloss');
    const nf = c.front.length - 1,
      g0 = runs.find((k) => c.ring[k[0]].f === 's'),
      g1 = runs.filter((k) => c.ring[k[0]].f === 's').pop();
    if (g0) {
      CAR_bar(T, c.fsf, [[Math.max(nf + 0.15, g0[0] - 0.4), 0.72], [g1[1] + 0.1, 0.72]], 0.02, 0.007, S.bright ? 0xb9bec4 : BLACK); // prettier-ignore
      if (S.bright === 2)
        CAR_bar(T, c.fsf, [[g1[1] + 0.1, c.nh - 0.7], [g0[0] - 0.2, c.nh - 0.7]], 0.014, 0.006, 0xb9bec4); // prettier-ignore
    }
    // shut lines
    c.as('rubber');
    for (const l of S.shut || [])
      CAR_line(
        T,
        sf,
        l.map(([z, t]) => [c.s(z), t]),
        0.0065,
        0.0022,
        0x030303,
        0.05,
      );
    CAR_line(T, c.hsf, S.hoodCut || [[0.03, 0.88], [0.5, 0.88], [0.97, 0.84]], 0.007, 0.002, 0x030303, 0.08); // prettier-ignore
    if (S.bootCut && c.TR) CAR_line(T, c.tsf, S.bootCut, 0.007, 0.002, 0x030303, 0.08);
  });
  // handles: a cup in the door and a bar over it, in the body's colour
  for (const [z, t] of S.handles || []) {
    const s = c.s(z);
    c.as('gloss');
    CAR_both(
      T,
      () =>
      CAR_band(T, sf, [[s - 0.06, t - 0.03], [s, t - 0.036], [s + 0.06, t - 0.03]], [[s - 0.06, t + 0.026], [s, t + 0.032], [s + 0.06, t + 0.026]], 0.0022, 0x111214, { nu: 4 }), // prettier-ignore
    );
    const p = sf.at(s, t),
      n = sf.n(s, t),
      g = CAR_rbox(0.018, 0.03, 0.2, 0.009, 0, 0, 0);
    VH_place(g, p[0] + n[0] * 0.028, p[1] + n[1] * 0.028, p[2] + n[2] * 0.028, 0, Math.atan2(-n[2], n[0]), Math.asin(clamp(n[1], -1, 1))); // prettier-ignore
    M.add(g);
    for (const e of [-1, 1]) {
      const g2 = CAR_rbox(0.03, 0.018, 0.024, 0.006, p[0] + n[0] * 0.012, p[1], p[2] + e * 0.078);
      M.add(g2);
      g2.dispose();
    }
    g.dispose();
  }
  // mirrors: a shell in the body's colour on a black foot, a repeater in its edge, the glass behind
  {
    const a = c.foot((S.mirror || S.win[1][0] - 0.012) * L),
      k = S.mirrorK || 1,
      x = a[0] + 0.155 * k,
      y = a[1] + 0.085 * k,
      z = a[2] - 0.02,
      g = new THREE.SphereGeometry(1, q > 1 ? 16 : 10, q > 1 ? 10 : 7),
      p = g.attributes.position;
    // squared off, rounded in front and flat behind; the glass is the same shape laid on the flat
    const sq = (v) => Math.sign(v) * Math.abs(v) ** 0.74,
      gl = g.clone(),
      pg = gl.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const X = sq(p.getX(i)),
        Y = sq(p.getY(i)),
        Z = p.getZ(i);
      p.setXYZ(
        i,
        x + X * 0.112 * k,
        y + Y * 0.068 * k * (1 - 0.14 * X),
        z + (Z < 0 ? Math.max(-0.3, Z) : Z * (1 - 0.3 * X)) * 0.09 * k,
      );
      pg.setXYZ(i, x + X * 0.098 * k, y + Y * 0.056 * k * (1 - 0.14 * X), z - 0.0265 * k + Z * 0.004);
    }
    // (turned a little up and in, with a slight bulge: what is seen in it is the road's far end and the sky)
    for (let i = 0; i < pg.count; i++)
      gl.attributes.normal.setXYZ(
        i,
        ...CAR_unit([((pg.getX(i) - x) / k) * 1.2 - 0.1, ((pg.getY(i) - y) / k) * 2.2 + 0.24, -1]),
      );
    M.add(g);
    g.dispose();
    CAR_both(T, () => {
      c.as('gloss');
      CAR_rb(T, BLACK, 0.13 * k, 0.03, 0.06, 0.012, a[0] + 0.05, y - 0.06 * k, z + 0.005, 0, 0, 0.32);
      c.as('chrome');
      VH_add(T, gl, 0x9fb0bb);
      c.as('lens');
      CAR_rb(T, 0xc8741a, 0.07 * k, 0.012, 0.012, 0.005, x + 0.045 * k, y - 0.005, z + 0.062 * k, 0, 0.5, 0);
    });
    CAR_rb(
      c.SG,
      0xffffff,
      0.074 * k,
      0.016,
      0.016,
      0.005,
      x + 0.045 * k,
      y - 0.005,
      z + 0.062 * k,
      0,
      0.5,
      0,
    );
  }
  // the wipers lying at the foot of the windscreen
  c.as('rubber');
  if (S.wipers !== false) {
    const wip = CAR_surf(
      (a, b) => {
        const s = a < 0 ? -1 : 1,
          p = c.face(Math.abs(a), b);
        return [p[0] * s, p[1], p[2]];
      },
      0.02,
      0.05,
    );
    CAR_bar(T, wip, [[-3.2, 1.25], [-0.25, 1.12]], 0.02, 0.018, 0x070708); // prettier-ignore
    CAR_bar(T, wip, [[0.05, 1.3], [3.3, 1.18]], 0.02, 0.018, 0x070708); // prettier-ignore
  }
  void H;
  void wall;
}
// a picture on the side of the car, front to back from s0 to s1 between t0 and t1, reading right on both sides
function CAR_decal(c, sf, s0, s1, t0, t1, uv, nu = 8, nv = 2) {
  c.DC.k = CAR_K.gloss;
  CAR_band(c.DC, sf, [[s0, t0], [s1, t0]], [[s0, t1], [s1, t1]], 0.0045, 0xffffff, { nu, nv, uv }); // prettier-ignore
  CAR_band(c.DC, sf, [[-s1, t0], [-s0, t0]], [[-s1, t1], [-s0, t1]], 0.0045, 0xffffff, { nu, nv, uv }); // prettier-ignore
}
/* a police cruiser: a navy sweep along the waist over a red pinstripe, the lettering across the doors with the badge
   ahead of it, a push bar on the nose and a spotlight at the driver's pillar */
function CAR_police(c) {
  const { T, sf, tot } = c,
    n = c.q ? 28 : 10;
  c.as('gloss');
  CAR_both(T, () => {
    const a = c.A.sF * 0.86,
      b = tot - 1.0;
    CAR_band(T, sf, [[a, 0.76], [c.s(0.1), 0.735], [b, 0.72]], [[a, 0.77], [c.s(0.1), 0.795], [b, 0.83]], 0.0035, 0x14235c, { nu: n }); // prettier-ignore
    CAR_band(T, sf, [[a, 0.74], [c.s(0.1), 0.705], [b, 0.685]], [[a, 0.75], [c.s(0.1), 0.72], [b, 0.7]], 0.0035, 0xa8161f, { nu: n }); // prettier-ignore
  });
  CAR_decal(c, sf, c.s(0.055), c.s(-0.185), 0.24, 0.6, VH_UV.police);
  CAR_decal(c, sf, c.s(0.145), c.s(0.092), 0.28, 0.62, VH_UV.badge, 3);
  if (!c.q) return;
  c.as('poly');
  const bar = (t) => CAR_out(sf.at(0.3, t), sf.n(0.3, t), 0.09),
    y0 = bar(0.1)[1],
    y1 = bar(0.8)[1],
    z = Math.max(bar(0.1)[2], bar(0.4)[2], bar(0.8)[2]);
  CAR_both(T, () => {
    CAR_rb(T, 0x0b0b0c, 0.045, y1 - y0, 0.06, 0.012, 0.3, (y0 + y1) / 2, z);
    CAR_rb(T, 0x161719, 0.055, y1 - y0 - 0.12, 0.02, 0.008, 0.3, (y0 + y1) / 2, z + 0.036);
    VH_box(T, 0x0b0b0c, 0.04, 0.05, 0.22, 0.3, y0 + 0.08, z - 0.1);
    CAR_rb(
      T,
      0x0b0b0c,
      0.04,
      y1 - y0 - 0.16,
      0.045,
      0.012,
      0.62,
      (y0 + y1) / 2 - 0.02,
      z - 0.045,
      0,
      0.35,
      0,
    );
  });
  for (const k of [0.04, 0.5, 0.96]) CAR_rb(T, 0x0b0b0c, 0.62, 0.045, 0.05, 0.016, 0, y0 + (y1 - y0) * k, z);
  CAR_both(T, () => {
    for (const k of [0.12, 0.88])
      VH_tube(T, 0x0b0b0c, 0.018, [0.31, y0 + (y1 - y0) * k, z], [0.62, y0 + (y1 - y0) * k, z - 0.05]);
  });
  // the light bar's base, on its feet across the roof (its lamps are apart, to flash: buildCar)
  const zb = -c.L * 0.04;
  CAR_rb(T, 0x0c0c0e, 1.24, 0.035, 0.26, 0.014, 0, c.RF.at(0, 0.45)[1] + 0.055, zb);
  CAR_both(T, () => CAR_rb(T, 0x0c0c0e, 0.07, 0.09, 0.2, 0.012, 0.5, c.RF.at(0, 0.45)[1] + 0.015, zb));
  // the spotlight, on the driver's side
  const p = c.fsf.at(c.front.length - 1, 1.5);
  c.as('chrome');
  VH_tube(T, 0x6c7076, 0.01, [p[0] - 0.02, p[1], p[2]], [p[0] + 0.07, p[1] + 0.03, p[2] + 0.02]);
  VH_cyl(T, 0xa4a9af, 0.055, 0.062, 0.12, p[0] + 0.08, p[1] + 0.05, p[2] + 0.03, Math.PI / 2, 0, 0, 14);
  c.as('lens');
  VH_cyl(T, 0xdfe5ea, 0.055, 0.055, 0.008, p[0] + 0.08, p[1] + 0.05, p[2] + 0.092, Math.PI / 2, 0, 0, 14);
}
// the sign on a cab's roof: a lit box with rounded edges, its word front and back
const CAR_TAXI = (() => {
  const map = canvasTex(256, 64, (g) => {
    g.fillStyle = '#fff3c4';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#17150f';
    g.font = 'bold 50px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('TAXI', 128, 34);
  });
  return new THREE.MeshStandardMaterial({
    map,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
})();
function CAR_taxiSign() {
  if (GEO_CACHE.taxiSign) return GEO_CACHE.taxiSign;
  const g = CAR_rbox(0.66, 0.17, 0.2, 0.045, 0, 0, 0),
    p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++)
    if (Math.abs(n.getZ(i)) < 0.5) u.setXY(i, 0.01, 0.5);
    else u.setXY(i, 0.5 + (Math.sign(n.getZ(i)) * p.getX(i)) / 0.66, 0.5 + p.getY(i) / 0.17);
  return (GEO_CACHE.taxiSign = g);
}
// a cab's row of black squares along its doors
function CAR_taxi(c) {
  if (!c.q) return;
  const { T, sf } = c,
    n = 22,
    a = c.s(0.17),
    w = (c.s(-0.19) - a) / n;
  c.as('gloss');
  CAR_both(T, () => {
    for (let i = 0; i < n; i++)
      CAR_band(T, sf, [[a + i * w, i % 2 ? 0.6 : 0.52], [a + (i + 1) * w, i % 2 ? 0.6 : 0.52]], [[a + i * w, i % 2 ? 0.68 : 0.6], [a + (i + 1) * w, i % 2 ? 0.68 : 0.6]], 0.0035, 0x0a0a0b, { nu: 1 }); // prettier-ignore
  });
}
/* an ambulance: a red band at the waist all round and a thin one under the roof, its name down each side of the box
   with the star of life ahead of it, and the star on the back doors */
function CAR_medic(c) {
  const { T, sf, fsf, tot, nh, ring, front } = c,
    nf = front.length - 1,
    n = c.q ? 30 : 12,
    RED = 0xb0121a;
  const at = (z) => {
    for (let i = nf; i < ring.length - front.length; i++) {
      const a = ring[i].B[2] / c.L,
        b = ring[i + 1].B[2] / c.L;
      if (z <= a && z >= b) return i + (a - z) / (a - b);
    }
    return ring.length - front.length;
  };
  c.as('gloss');
  CAR_both(T, () => {
    const a = c.A.sF * 0.95;
    CAR_band(
      T,
      sf,
      [
        [a, 0.68],
        [tot - 0.95, 0.68],
      ],
      [
        [a, 0.84],
        [tot - 0.95, 0.84],
      ],
      0.0035,
      RED,
      { nu: n },
    );
    CAR_band(T, sf, [[tot - 0.86, 0.68], [tot, 0.68]], [[tot - 0.86, 0.84], [tot, 0.84]], 0.0035, RED, { nu: 6 }); // prettier-ignore
    CAR_band(T, fsf, [[at(0.1), nh - 0.55], [at(-0.47), nh - 0.55]], [[at(0.1), nh - 0.42], [at(-0.47), nh - 0.42]], 0.004, RED, { nu: c.q ? 12 : 4 }); // prettier-ignore
  });
  CAR_decal(c, fsf, at(-0.03), at(-0.42), 0.9, 2.35, VH_UV.amb, 10, 4);
  CAR_decal(c, fsf, at(0.085), at(-0.012), 0.9, 2.55, VH_UV.life, 4, 4);
  CAR_band(c.DC, sf, [[tot - 0.68, 0.24], [tot - 0.28, 0.24]], [[tot - 0.68, 0.64], [tot - 0.28, 0.64]], 0.0045, 0xffffff, { nu: 3, uv: VH_UV.life }); // prettier-ignore
}
// a number plate on the body at height t, at the front (e = 0) or the back
function CAR_plate(c, e, t, out = 0) {
  const { T, sf, tot } = c,
    s = e ? tot : 0,
    n = sf.n(s, t),
    p = CAR_out(sf.at(s, t), n, 0.014 + out),
    a = Math.asin(clamp(n[1], -1, 1));
  c.as('poly');
  CAR_rb(T, 0x0b0b0c, 0.34, 0.175, 0.014, 0.006, 0, p[1], p[2], e ? a : -a, 0, 0);
  c.as('gloss');
  const g = CAR_out(p, n, 0.0085);
  VH_box(T, 0xffffff, 0.305, 0.152, 0.004, 0, g[1], g[2], e ? a : -a, 0, 0, VH_UV.plate, e ? 5 : 4);
}
// a headlamp: a dark glossy unit, its bright reflector, a projector or two, the running light, the amber
function CAR_headlamp(c, lo, hi, o = {}) {
  const { T, HB, sf, q } = c,
    nu = q > 1 ? 12 : q ? 8 : 4,
    cut = (a, b, k) => a.map((p, i) => [p[0] + (b[i][0] - p[0]) * k, p[1] + (b[i][1] - p[1]) * k]),
    trimS = (L2, u0, u1) => {
      const n = 6,
        out = [];
      for (let i = 0; i <= n; i++) {
        const u = (u0 + ((u1 - u0) * i) / n) * (L2.length - 1),
          k = Math.min(L2.length - 2, Math.floor(u));
        out.push([L2[k][0] + (L2[k + 1][0] - L2[k][0]) * (u - k), L2[k][1] + (L2[k + 1][1] - L2[k][1]) * (u - k)]); // prettier-ignore
      }
      return out;
    };
  CAR_both(T, () => {
    c.as('gloss');
    CAR_band(T, sf, lo, hi, 0.004, 0x0a0b0d, { nu, nv: 2 });
    if (!q) return;
    c.as('chrome');
    const a = trimS(cut(lo, hi, 0.2), 0.06, 0.8),
      b = trimS(cut(lo, hi, 0.76), 0.06, 0.8);
    CAR_band(T, sf, a, b, 0.0055, o.inner || 0x5b6066, { nu, nv: 1 });
    c.as('lens');
    CAR_band(T, sf, trimS(cut(lo, hi, 0.2), 0.86, 0.97), trimS(cut(lo, hi, 0.8), 0.86, 0.97), 0.0065, 0xc06a12, { nu: 3 }); // prettier-ignore
  });
  // the lit parts
  CAR_band(c.SG, sf, trimS(cut(lo, hi, 0.17), 0.85, 0.98), trimS(cut(lo, hi, 0.83), 0.85, 0.98), 0.0095, 0xffffff, { nu: 3 }); // prettier-ignore
  CAR_both(HB, () => {
    const drl = o.drl || [0.8, 0.94];
    CAR_band(HB, sf, trimS(cut(lo, hi, drl[0]), 0.03, 0.96), trimS(cut(lo, hi, drl[1]), 0.03, 0.96), 0.0075, 0xffffff, { nu }); // prettier-ignore
    for (const u of o.eyes || [0.3, 0.58]) {
      const k = trimS(cut(lo, hi, 0.47), u, u)[0],
        n = sf.n(...k),
        p = CAR_out(sf.at(...k), n, 0.002),
        R = o.eye || 0.034,
        g = new THREE.SphereGeometry(R, q > 1 ? 14 : 8, q > 1 ? 7 : 4, 0, Math.PI * 2, 0, 1.25).translate(0, -R * 0.45, 0); // prettier-ignore
      g.applyMatrix4(
        VH_m4.makeRotationFromQuaternion(
          new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(...n)),
        ),
      ).translate(...p);
      VH_add(HB, g, 0xffffff);
      g.dispose();
    }
  });
  if (q)
    CAR_both(T, () => {
      c.as('chrome');
      for (const u of o.eyes || [0.3, 0.58]) {
        const k = trimS(cut(lo, hi, 0.47), u, u)[0],
          n = sf.n(...k),
          p = CAR_out(sf.at(...k), n, 0.008),
          R = (o.eye || 0.034) + 0.005,
          g = new THREE.TorusGeometry(R, 0.0045, 5, q > 1 ? 18 : 10);
        g.applyMatrix4(
          VH_m4.makeRotationFromQuaternion(
            new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(...n)),
          ),
        ).translate(...p);
        VH_add(T, g, 0xa9aeb4);
        g.dispose();
      }
      // the seam round the unit
      c.as('rubber');
      CAR_line(T, sf, [...lo, ...hi.slice().reverse(), lo[0]], 0.006, 0.0046, 0x020202, 0.06);
    });
}
// a tail lamp: a dark unit, its red lens in one or two bars, the white reversing lamp and the amber within it
function CAR_taillamp(c, lo, hi, o = {}) {
  const { T, TB, sf, q, tot } = c,
    B = (L2) => L2.map(([s, t]) => [tot - s, t]).reverse(),
    nu = q > 1 ? 12 : q ? 8 : 4,
    l = B(lo),
    h = B(hi),
    cut = (k) => l.map((p, i) => [p[0] + (h[i][0] - p[0]) * k, p[1] + (h[i][1] - p[1]) * k]);
  CAR_both(T, () => {
    c.as('gloss');
    CAR_band(T, sf, l, h, 0.004, o.hex || 0x2a0305, { nu, nv: 2 });
    if (!q) return;
    c.as('lens');
    const w = o.white;
    if (w) CAR_band(T, sf, B([[w[0], w[2]], [w[1], w[2]]]), B([[w[0], w[3]], [w[1], w[3]]]), 0.0085, 0xc9cdd1, { nu: 3 }); // prettier-ignore
    c.as('rubber');
    CAR_line(T, sf, [...l, ...h.slice().reverse(), l[0]], 0.006, 0.0046, 0x020202, 0.06);
  });
  // (the indicator between the red bars, or across the middle of a single one)
  const sg = !o.bars || o.bars.length < 2 ? [0.32, 0.68] : [o.bars[0][1] + 0.02, o.bars[1][0] - 0.02];
  CAR_band(c.SG, sf, cut(sg[0]), cut(sg[1]), 0.0105, 0xffffff, { nu });
  CAR_both(TB, () => {
    for (const [a, b] of o.bars || [[0.1, 0.9]]) CAR_band(TB, sf, cut(a), cut(b), 0.007, 0xffffff, { nu });
  });
}
// a grille: the dark behind, then its bars, n across it or a mesh of them
function CAR_grille(c, lo, hi, o = {}) {
  const { T, sf, q } = c,
    nu = q > 1 ? 10 : q ? 6 : 3,
    cut = (k) => lo.map((p, i) => [p[0] + (hi[i][0] - p[0]) * k, p[1] + (hi[i][1] - p[1]) * k]);
  CAR_both(T, () => {
    c.as('poly');
    CAR_band(T, sf, lo, hi, 0.003, 0x030304, { nu, nv: 2 });
    if (!q) return;
    c.as(o.bright ? 'chrome' : 'gloss');
    const n = o.bars || 0;
    for (let i = 0; i < n; i++) CAR_bar(T, sf, cut((i + 0.5) / n), o.w || 0.014, o.h || 0.012, o.hex || 0x15171a, 0.12); // prettier-ignore
    if (o.mesh && q > 1) {
      // a honeycomb, as near as crossed bars come to one
      c.as('poly');
      const m = o.mesh;
      for (let i = 0; i <= m; i++) {
        const u = i / m,
          a = CAR_lerpL(lo, u),
          b = CAR_lerpL(hi, Math.min(1, u + 0.12)),
          e = CAR_lerpL(hi, u),
          f = CAR_lerpL(lo, Math.min(1, u + 0.12));
        CAR_line(T, sf, [a, b], 0.007, 0.008, 0x1b1d20, 0.05);
        CAR_line(T, sf, [f, e], 0.006, 0.008, 0x1b1d20, 0.1);
      }
    }
    if (o.frame) {
      c.as(o.frame === 1 ? 'chrome' : 'gloss');
      const hex = o.frame === 1 ? 0xb4b9bf : 0x0c0d0f;
      CAR_bar(T, sf, hi.slice().reverse(), 0.02, 0.012, hex);
      CAR_bar(T, sf, lo, 0.016, 0.01, hex);
      CAR_bar(T, sf, [lo[lo.length - 1], hi[hi.length - 1]], 0.016, 0.01, hex);
    }
  });
}
function CAR_lerpL(L, u) {
  const k = Math.min(L.length - 2, Math.floor(u * (L.length - 1))),
    f = u * (L.length - 1) - k;
  return [L[k][0] + (L[k + 1][0] - L[k][0]) * f, L[k][1] + (L[k + 1][1] - L[k][1]) * f];
}
// a made-up badge: a plain bright shield, at s, t on the nose or the tail
function CAR_badge(c, s, t, w = 0.1, h = 0.06) {
  if (!c.q) return;
  const n = c.sf.n(s, t),
    p = CAR_out(c.sf.at(s, t), n, 0.014),
    g = new THREE.SphereGeometry(1, 14, 8).scale(w / 2, h / 2, 0.008);
  g.applyMatrix4(
    VH_m4.makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(...n)),
    ),
  ).translate(...p);
  c.as('chrome');
  VH_add(c.T, g, 0xb9bec4);
  g.dispose();
}
// a tail pipe
function CAR_pipe(c, x, y, R = 0.036, oval = 1) {
  const z = -c.L / 2 + 0.05;
  c.as('chrome');
  const g = new THREE.CylinderGeometry(R, R, 0.16, c.q > 1 ? 16 : 8, 1, true).rotateX(Math.PI / 2).scale(oval, 1, 1).translate(x, y, z); // prettier-ignore
  VH_add(c.T, g, 0xa7acb2);
  g.dispose();
  c.as('rubber');
  VH_cyl(c.T, 0x030303, R * 0.9, R * 0.9, 0.02, x, y, z - 0.05, Math.PI / 2, 0, 0, 10);
}

/* ---- inside: floor, door cards, dashboard, wheel, seats ---- */
// a steering wheel: the rim, thicker where the hands go, three spokes with their buttons, the hub and its badge
function CAR_helm(T, x, y, z, tilt, q) {
  const cs = Math.cos(tilt),
    sn = Math.sin(tilt),
    // (a, b across and up the wheel, w towards the dashboard)
    at = (a, b, w = 0) => [x + a, y + b * cs - w * sn, z + b * sn + w * cs],
    put = (hex, sx, sy, sz, r, a, b, w) => CAR_rb(T, hex, sx, sy, sz, r, ...at(a, b, w), tilt);
  CAR_as(T, CAR_K.leather);
  const g = VH_place(
    new THREE.TorusGeometry(0.16, 0.0165, q > 1 ? 9 : 6, q > 1 ? 36 : 24),
    x,
    y,
    z,
    tilt,
    0,
    0,
  );
  VH_add(T, g, 0x0d0d0f);
  g.dispose();
  put(0x111113, 0.13, 0.1, 0.04, 0.02, 0, -0.005, 0.008);
  CAR_as(T, CAR_K.alu);
  for (const [a, b] of [
    [-0.15, 0.005],
    [0.15, 0.005],
    [0, -0.15],
  ])
    VH_tube(T, 0x2c2e32, 0.011, at(a * 0.35, b * 0.35, 0.012), at(a, b, 0.004));
  if (q < 2) return;
  for (const e of [-1, 1]) {
    CAR_as(T, CAR_K.poly);
    put(0x17181a, 0.05, 0.034, 0.016, 0.007, e * 0.094, 0.004, 0.001);
    CAR_as(T, CAR_K.gloss);
    for (const k of [-1, 0, 1])
      put(0x3a3d42, 0.011, 0.011, 0.004, 0.002, e * 0.094 + k * 0.014, 0.004, -0.0075);
    // (the thumb rests)
    CAR_as(T, CAR_K.leather);
    put(0x0d0d0f, 0.03, 0.05, 0.034, 0.014, e * 0.153, 0.03, 0);
  }
  CAR_as(T, CAR_K.chrome);
  const o = VH_place(new THREE.TorusGeometry(0.0145, 0.0022, 5, 18), ...at(0, 0.004, -0.013), tilt, 0, 0);
  VH_add(T, o, 0xb4b9bf);
  o.dispose();
}
function CAR_cabin(c) {
  const { T, W, L, H, S, seat, hip, swY, swZ, zA, zC, q, foot, A } = c,
    TRIMC = S.inside || 0x1b1c1f,
    CARD = S.card || 0x24252a,
    SEAT = c.d.police ? 0x17181a : S.seats || 0x2b2723,
    zEnd = S.cabEnd !== undefined ? S.cabEnd * L : zC + 0.12,
    yF = Math.max(A.rock(0) + 0.07, hip - 0.42),
    zFire = zA - 0.06;
  // door cards and floor
  c.as('leather');
  CAR_both(T, () => {
    const n = 5,
      inn = [-1, 0, 0];
    for (let i = 0; i < n; i++) {
      const z0 = zFire + ((zEnd - zFire) * i) / n,
        z1 = zFire + ((zEnd - zFire) * (i + 1)) / n,
        a = foot(z0),
        b = foot(z1),
        X = 0.035;
      const row = (p, y, k) => [p[0] - X - k, y, p[2]],
        ya = a[1] + 0.01,
        yb = b[1] + 0.01;
      CAR_quad(T, [row(b, yb, 0), row(a, ya, 0), row(a, ya - 0.2, 0.03), row(b, yb - 0.2, 0.03)].reverse(), [inn, inn, inn, inn], TRIMC); // prettier-ignore
      CAR_quad(T, [row(b, yb - 0.2, 0.03), row(a, ya - 0.2, 0.03), row(a, yF, 0.04), row(b, yF, 0.04)].reverse(), [inn, inn, inn, inn], CARD); // prettier-ignore
      // the top of the door, up to the glass
      const u = [0, 1, 0];
      CAR_quad(T, [[a[0] + 0.012, ya, a[2]], [b[0] + 0.012, yb, b[2]], row(b, yb, 0), row(a, ya, 0)], [u, u, u, u], TRIMC); // prettier-ignore
    }
    CAR_rb(T, TRIMC, 0.05, 0.05, 0.55, 0.02, foot(seat.z + 0.1)[0] - 0.1, hip + 0.22, seat.z + 0.12);
  });
  c.as('cloth');
  VH_box(T, 0x0e0e10, W * 0.8, 0.02, zFire - zEnd, 0, yF, (zFire + zEnd) / 2);
  // the bulkheads in front and behind
  VH_box(
    T,
    0x0c0c0e,
    foot(zFire)[0] * 2 - 0.1,
    foot(zFire)[1] - 0.05 - yF,
    0.03,
    0,
    (foot(zFire)[1] - 0.05 + yF) / 2,
    zFire,
  );
  VH_box(T, 0x0c0c0e, W * 0.78, Math.max(0.1, foot(zEnd)[1] - yF), 0.03, 0, (foot(zEnd)[1] + yF) / 2, zEnd);
  // a flat top from the foot of the glass (its lines, cols) to straight across at z
  const shelf = (cols, z, y, hex) => {
    const u = [0, 1, 0],
      e = z > cols[0].B[2] ? 0.035 : -0.035,
      p = (o) => [o.B[0] * 0.965, Math.min(y, o.B[1] - 0.008), o.B[2] + e];
    CAR_both(T, () => {
      for (let i = 1; i < cols.length; i++) {
        const a = p(cols[i - 1]),
          b = p(cols[i]);
        CAR_quad(T, [a, b, [b[0], b[1], z], [a[0], a[1], z]], [u, u, u, u], hex);
      }
    });
  };
  if (S.cabEnd === undefined) shelf(c.rear, zEnd, foot(zC)[1] - 0.02, 0x17171a);
  else if (!S.bed && c.d.body === 'van') {
    // (a van's load space: a partition behind the seats, its floor running on to the doors)
    const h = c.yr(zEnd) - 0.07 - yF;
    VH_box(T, 0x3a3c40, c.xr(zEnd) * 2 - 0.12, h, 0.03, 0, yF + h / 2, zEnd);
    VH_box(T, 0x2a2b2e, W * 0.8, 0.03, zEnd - zC - 0.1, 0, yF + 0.01, (zEnd + zC) / 2);
  } else if (!S.bed) {
    // a mid-mounted engine under the back window
    const zm = (zEnd + c.rear[0].B[2]) / 2,
      ye = foot(zC)[1] - 0.09;
    shelf(c.rear, zEnd, foot(zC)[1] - 0.16, 0x0b0b0c);
    c.as('alu');
    CAR_rb(T, 0x74797f, 0.5, 0.14, 0.42, 0.05, 0, ye, zm);
    c.as('gloss');
    CAR_both(T, () => CAR_rb(T, 0x9a1418, 0.17, 0.07, 0.4, 0.03, 0.16, ye + 0.08, zm, 0, 0, -0.25));
    c.as('cloth');
  }
  // the dashboard: a deep pad falling away to the screen, a hood over the dials, a panel in the middle
  c.as('leather');
  const zd = swZ + 0.26,
    yd = Math.min(foot(zA)[1] + 0.03, swY + 0.1),
    wd = foot(zA)[0] * 2 - 0.08;
  CAR_rb(T, TRIMC, wd, 0.22, 0.2, 0.05, 0, yd - 0.11, zd + 0.1);
  shelf(c.front, zd + 0.1, yd - 0.012, 0x141517);
  CAR_rb(T, 0x121315, 0.34, 0.1, 0.16, 0.04, seat.x, yd + 0.02, zd + 0.06);
  c.as('gloss');
  CAR_rb(T, 0x101d2b, 0.24, 0.07, 0.01, 0.004, seat.x, yd + 0.015, zd - 0.02, -0.15);
  CAR_rb(T, 0x16283a, 0.25, 0.15, 0.016, 0.006, 0, yd + 0.02, zd - 0.01, -0.12);
  c.dials = [
    [seat.x, yd + 0.015, zd - 0.02, 0.0062, -0.15, 0.226, 0.06],
    [0, yd + 0.02, zd - 0.01, 0.0092, -0.12, 0.234, 0.136],
  ];
  c.as('alu');
  if (q > 1)
    for (const x of [-0.36, 0.36, 0.78]) {
      const X = x > 0.7 ? seat.x + 0.27 : x > 0 ? seat.x - 0.26 : -seat.x;
      CAR_rb(T, 0x3a3d42, 0.13, 0.055, 0.012, 0.004, X, yd - 0.06, zd - 0.002);
    }
  // the console between the seats, its lever
  c.as('leather');
  CAR_rb(T, TRIMC, 0.2, 0.2, zd - seat.z + 0.35, 0.04, 0, yF + 0.13, (zd + seat.z - 0.3) / 2);
  c.as('gloss');
  VH_tube(T, 0x121214, 0.011, [0, yF + 0.2, seat.z + 0.32], [0, yF + 0.36, seat.z + 0.3]);
  VH_ell(T, 0x121214, 0.024, 0.03, 0.024, 0, yF + 0.37, seat.z + 0.3, 0, 0, 0, 8);
  // the wheel (its rim is where the hands go: VH_hands), on its column
  c.helm = [T.pos.length / 3];
  CAR_helm(T, seat.x, swY, swZ, VH_WHEEL_TILT, q);
  c.helm.push(T.pos.length / 3);
  c.as('leather');
  VH_tube(T, 0x0f0f11, 0.028, [seat.x, swY, swZ + 0.02], [seat.x, yd - 0.09, zd + 0.02]);
  // the front seats: cushion and back with their bolsters, a headrest on two posts
  for (const e of [-1, 1]) {
    const x = e * seat.x,
      zb = seat.z - 0.27;
    c.as('leather');
    CAR_rb(T, SEAT, 0.48, 0.13, 0.5, 0.05, x, hip - 0.04, seat.z + 0.02, -0.1);
    CAR_rb(T, SEAT, 0.44, 0.58, 0.11, 0.05, x, hip + 0.28, zb - 0.055, -0.17);
    for (const k of [-1, 1]) {
      CAR_rb(T, SEAT, 0.075, 0.5, 0.15, 0.036, x + k * 0.205, hip + 0.25, zb - 0.02, -0.17);
      CAR_rb(T, SEAT, 0.075, 0.12, 0.42, 0.036, x + k * 0.215, hip - 0.005, seat.z + 0.03, -0.1);
    }
    CAR_rb(T, SEAT, 0.25, 0.16, 0.09, 0.04, x, hip + 0.68, zb - 0.13, -0.1);
    c.as('chrome');
    for (const k of [-1, 1])
      VH_tube(
        T,
        0x8d9298,
        0.006,
        [x + k * 0.06, hip + 0.54, zb - 0.105],
        [x + k * 0.06, hip + 0.64, zb - 0.125],
      );
  }
  // the back seat
  const zr = seat.z - 1.0;
  if (zr - 0.32 > zEnd - 0.12 && !S.noRear) {
    c.as('leather');
    CAR_rb(T, SEAT, W * 0.68, 0.14, 0.46, 0.05, 0, hip - 0.02, zr + 0.06, -0.1);
    CAR_rb(T, SEAT, W * 0.68, 0.56, 0.13, 0.05, 0, hip + 0.27, zr - 0.24, -0.2);
    for (const e of [-1, 0, 1])
      CAR_rb(T, SEAT, 0.23, 0.13, 0.08, 0.035, e * W * 0.21, hip + 0.6, zr - 0.32, -0.12);
  }
  // the mirror under the top of the screen, and the sun visors
  const f = c.front[0];
  c.as('gloss');
  CAR_rb(T, 0x0c0c0e, 0.23, 0.065, 0.03, 0.014, 0, f.T[1] - 0.1, f.T[2] + 0.06, 0.1);
  c.as('chrome');
  {
    const y = f.T[1] - 0.1,
      z = f.T[2] + 0.0435,
      n = (a, b) => CAR_unit([a, b, -1]);
    CAR_quad(T, [[0.104, y - 0.024, z], [-0.104, y - 0.024, z], [-0.104, y + 0.024, z + 0.004], [0.104, y + 0.024, z + 0.004]], [n(0.12, 0.1), n(-0.12, 0.1), n(-0.12, 0.34), n(0.12, 0.34)], 0x9fb0bb); // prettier-ignore
  }
  c.as('cloth');
  // (a supercar has no room for them)
  if (c.d.body !== 'super')
    for (const e of [-1, 1]) CAR_rb(T, S.liner || 0x6a665f, 0.36, 0.015, 0.15, 0.006, e * seat.x, f.T[1] - 0.055, f.T[2] - 0.06, 0.12); // prettier-ignore
  void H;
}

/* ---- wheels: a tyre with a real sidewall, a rim with a lip and depth to it, spokes, the disc behind them ----
   Their outside is +x; the ones on the other side are turned about */
function CAR_wheel(d, q) {
  const S = CAR_SPEC[d.body].rim,
    r = d.wr,
    key = 'carwh' + r + d.body + q + (d.police ? 'p' : d.taxi ? 't' : '');
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const B = CAR_kit(),
    w = S.w || 0.225,
    rr = r * (S.r || 0.7),
    n = q > 1 ? 32 : 20,
    X = w / 2;
  // a turned shape round the axle, from [x, radius] points
  const lathe = (pts, hex, tread) => {
    for (let i = 1; i < pts.length; i++) {
      const [x0, r0] = pts[i - 1],
        [x1, r1] = pts[i],
        nr0 = CAR_unit([-(r1 - r0), x1 - x0, 0]);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2,
          b = ((k + 1) / n) * Math.PI * 2,
          v = (x, R, e) => [x, Math.cos(e) * R, Math.sin(e) * R],
          m = (e) => [-nr0[0], -Math.cos(e) * nr0[1], -Math.sin(e) * nr0[1]],
          U = VH_UV.tread,
          // (the pattern goes four times round)
          rp = n / 4,
          u0 = U[0] + 0.008 + (U[2] - U[0] - 0.016) * ((k % rp) / rp),
          u1 = u0 + (U[2] - U[0] - 0.016) / rp,
          vv = (x) => U[1] + 0.02 + (U[3] - U[1] - 0.04) * clamp((x + X) / (2 * X), 0, 1),
          uv = tread && [
            [u0, vv(x0)],
            [u1, vv(x0)],
            [u1, vv(x1)],
            [u0, vv(x1)],
          ];
        CAR_quad(
          B,
          [v(x0, r0, a), v(x0, r0, b), v(x1, r1, b), v(x1, r1, a)],
          [m(a), m(b), m(b), m(a)],
          hex,
          uv,
        );
      }
    }
  };
  CAR_as(B, CAR_K.rubber);
  const TY = 0x101113;
  lathe([[X - 0.02, rr - 0.002], [X - 0.004, rr + 0.012], [X + 0.006, rr + (r - rr) * 0.45], [X - 0.002, r - 0.028], [X - 0.018, r - 0.006]], TY); // prettier-ignore
  lathe(
    [
      [X - 0.018, r - 0.006],
      [X - 0.045, r],
      [0.045 - X, r],
      [0.018 - X, r - 0.006],
    ],
    0xffffff,
    true,
  );
  lathe(
    [
      [0.018 - X, r - 0.006],
      [-X, r - 0.03],
      [-X, rr + 0.01],
      [0.02 - X, rr],
    ],
    TY,
  );
  if (q > 1) {
    CAR_as(B, CAR_K.poly);
    lathe(
      [
        [X + 0.0075, rr + (r - rr) * 0.4],
        [X + 0.0072, rr + (r - rr) * 0.52],
      ],
      0x1b1c1f,
    ); // the raised band the maker's name is on
  }
  const HEX = d.police || d.taxi ? 0x5b5f64 : S.hex,
    K = S.dark ? CAR_K.gloss : CAR_K.alu;
  CAR_as(B, K);
  lathe([[X - 0.018, rr + 0.003], [X - 0.008, rr - 0.004], [X - 0.012, rr - 0.016], [X - 0.03, rr - 0.02]].reverse(), S.lip || HEX); // prettier-ignore
  lathe(
    [
      [X - 0.03, rr - 0.02],
      [X - 0.075, rr - 0.034],
      [0.03 - X, rr - 0.03],
    ].reverse(),
    0x26282b,
  );
  // spokes: each a bar from the hub to the rim, its face domed, its sides going back into the wheel
  const hubX = X - (S.dish || 0.035),
    rimX = X - 0.016,
    Rh = r * 0.155,
    spoke = (a, a2, w0, w1) => {
      const m = q > 1 ? 4 : 2,
        at = (u) => {
          const ang = a + (a2 - a) * u,
            R = Rh * 0.8 + (rr - 0.018 - Rh * 0.8) * u,
            x = hubX + (rimX - hubX) * u ** 1.6 + 0.008 * Math.sin(u * Math.PI),
            hw = (w0 + (w1 - w0) * u) / 2,
            c = Math.cos(ang),
            s = Math.sin(ang),
            v = (k, X2) => [X2, c * R - s * k, s * R + c * k];
          return { l: v(-hw, x - 0.005), ll: v(-hw * 0.62, x), rr: v(hw * 0.62, x), r: v(hw, x - 0.005), lb: v(-hw * 0.8, x - 0.05), rb: v(hw * 0.8, x - 0.05), t: [0, -s, c] }; // prettier-ignore
        };
      for (let i = 0; i < m; i++) {
        const p = at(i / m),
          e = at((i + 1) / m),
          f = [1, 0, 0],
          L2 = CAR_unit([0.8, -p.t[1], -p.t[2]]),
          R2 = CAR_unit([0.8, p.t[1], p.t[2]]),
          l3 = [0, -p.t[1], -p.t[2]],
          r3 = [0, p.t[1], p.t[2]];
        CAR_quad(B, [p.ll, p.rr, e.rr, e.ll].reverse(), [f, f, f, f], HEX);
        CAR_quad(B, [p.l, p.ll, e.ll, e.l].reverse(), [L2, f, f, L2], HEX);
        CAR_quad(B, [p.rr, p.r, e.r, e.rr].reverse(), [f, R2, R2, f], HEX);
        CAR_quad(B, [p.lb, p.l, e.l, e.lb].reverse(), [l3, l3, l3, l3], S.dark ? HEX : 0x55595e);
        CAR_quad(B, [p.r, p.rb, e.rb, e.r].reverse(), [r3, r3, r3, r3], S.dark ? HEX : 0x55595e);
      }
    };
  const N = d.police || d.taxi ? 5 : S.n;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    if (S.twin) {
      spoke(a - S.twin * 0.6, a - S.twin, S.w0, S.w1);
      spoke(a + S.twin * 0.6, a + S.twin, S.w0, S.w1);
    } else spoke(a, a, S.w0, S.w1);
  }
  // the hub, its cap and the nuts round it
  lathe(
    [
      [hubX + 0.004, 0.001],
      [hubX + 0.004, Rh * 0.92],
      [hubX - 0.004, Rh],
      [hubX - 0.05, Rh],
    ],
    HEX,
  );
  CAR_as(B, CAR_K.chrome);
  lathe(
    [
      [hubX + 0.012, 0.001],
      [hubX + 0.011, Rh * 0.4],
      [hubX + 0.004, Rh * 0.46],
    ],
    0x7d8288,
  );
  for (let i = 0; i < 5; i++) {
    const a = ((i + 0.5) / 5) * Math.PI * 2;
    VH_cyl(B, 0x3b3e42, 0.0085, 0.0085, 0.012, hubX + 0.006, Math.cos(a) * Rh * 0.7, Math.sin(a) * Rh * 0.7, 0, 0, Math.PI / 2, 6); // prettier-ignore
  }
  // the brake disc
  CAR_as(B, CAR_K.steel);
  lathe(
    [
      [X - 0.1, r * 0.2],
      [X - 0.1, r * 0.5],
      [X - 0.125, r * 0.5],
    ],
    0x85898e,
  );
  lathe(
    [
      [X - 0.085, 0.01],
      [X - 0.085, r * 0.2],
      [X - 0.1, r * 0.205],
    ],
    0x3f4246,
  );
  // the inside face
  CAR_as(B, CAR_K.rubber);
  lathe(
    [
      [0.03 - X, 0.01],
      [0.03 - X, rr],
    ],
    0x08080a,
  );
  return (GEO_CACHE[key] = CAR_bake(B));
}
// far off: the plain wheel with its picture of spokes, and the four of them made one with the far trim
function CAR_wheelFar(r) {
  const key = 'carwf' + r;
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const g = VH_wheelGeo(r, 0.225).clone(),
    n = g.attributes.position.count,
    s = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) s[i * 2] = 0.7;
  g.setAttribute('aS', new THREE.BufferAttribute(s, 2));
  return (GEO_CACHE[key] = g);
}
function CAR_withWheels(trim, d, ax) {
  const wg = CAR_wheelFar(d.wr),
    out = new THREE.BufferGeometry(),
    at = [];
  for (const sx of [1, -1]) for (const z of ax) at.push([sx * (d.wid / 2 - 0.14), d.wr, z]);
  for (const name of ['position', 'normal', 'uv', 'color', 'aS']) {
    const a = trim.attributes[name],
      w = wg.attributes[name].array,
      arr = new Float32Array(a.array.length + w.length * 4);
    arr.set(a.array, 0);
    at.forEach((o, k) => {
      const b = a.array.length + k * w.length;
      arr.set(w, b);
      if (name === 'position') for (let i = b; i < b + w.length; i++) arr[i] += o[(i - b) % 3];
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  out.computeBoundingSphere();
  return out;
}

/* ---- fittings some of them share ---- */
// the lid's edges down the tail, and the line where it meets the bumper
function CAR_tailSeams(c, w, t) {
  if (!c.q) return;
  c.as('rubber');
  CAR_both(c.T, () => {
    CAR_line(c.T, c.sf, [[c.tot - w, 1.95], [c.tot - w, t], [c.tot, t]], 0.0065, 0.0022, 0x030303, 0.05); // prettier-ignore
    CAR_line(c.T, c.sf, [[c.tot - w, t], [c.tot - c.A.sR * 0.97, t + 0.03]], 0.0065, 0.0022, 0x030303, 0.05); // prettier-ignore
  });
  // red reflectors low in the bumper
  c.as('lens');
  CAR_both(c.T, () => {
    const a = c.tot - w * 0.95,
      b = c.tot - w * 0.72;
    CAR_band(c.T, c.sf, [[a, t * 0.46], [b, t * 0.46]], [[a, t * 0.56], [b, t * 0.56]], 0.004, 0x7c0a0c, { nu: 3 }); // prettier-ignore
  });
}
function CAR_fogs(c, s, t) {
  if (!c.q) return;
  CAR_both(c.T, () => {
    c.as('gloss');
    CAR_band(c.T, c.sf, [[s - 0.09, t - 0.07], [s + 0.09, t - 0.07]], [[s - 0.09, t + 0.07], [s + 0.09, t + 0.07]], 0.004, 0x090a0b, { nu: 4 }); // prettier-ignore
    c.as('chrome');
    const n = c.sf.n(s, t),
      p = CAR_out(c.sf.at(s, t), n, 0.004),
      g = new THREE.SphereGeometry(0.036, 12, 6).scale(1, 1, 0.4);
    g.applyMatrix4(
      VH_m4.makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(...n)),
      ),
    ).translate(...p);
    VH_add(c.T, g, 0xc4c9ce);
    g.dispose();
  });
}
// round lamps (at: [s, t]), each in its dark ring
function CAR_roundLamps(c, at, R) {
  const { T, HB, sf, q } = c;
  // the indicators: a slim lamp of their own in the bumper below
  const ind = (B, off, hex, e) =>
    CAR_band(B, sf, [[0.6 - e, 0.475 - e], [0.82 + e, 0.485 - e]], [[0.6 - e, 0.545 + e], [0.82 + e, 0.555 + e]], off, hex, { nu: 5 }); // prettier-ignore
  ind(c.SG, 0.0095, 0xffffff, -0.004);
  CAR_both(T, () => {
    c.as('gloss');
    ind(T, 0.004, 0x0a0b0d, 0.012);
    c.as('lens');
    ind(T, 0.0065, 0xc06a12, -0.004);
  });
  const turn = (g, n, p) =>
    g
      .applyMatrix4(
        VH_m4.makeRotationFromQuaternion(
          new THREE.Quaternion().setFromUnitVectors(
            new V3(0, 0, 1),
            new V3(...CAR_unit([n[0] * 0.45, 0, n[2]])),
          ),
        ),
      )
      .translate(...p);
  for (const [s, t] of at) {
    const n = sf.n(s, t),
      p = CAR_out(sf.at(s, t), n, 0.008);
    CAR_both(T, () => {
      c.as('chrome');
      for (const [r2, w, hex] of [
        [R, 0.009, 0x8d9298],
        [R * 0.7, 0.005, 0x3a3d41],
      ]) {
        // prettier-ignore
        const g = turn(new THREE.TorusGeometry(r2, w, 6, q > 1 ? 22 : 10), n, p);
        VH_add(T, g, hex);
        g.dispose();
      }
    });
    CAR_both(HB, () => {
      const g = turn(new THREE.SphereGeometry(R * 0.96, q > 1 ? 18 : 8, 6).scale(1, 1, 0.3), n, p);
      VH_add(HB, g, 0xffffff);
      g.dispose();
    });
  }
}
// the wiper on a tailgate's window
function CAR_rearWiper(c) {
  if (!c.q) return;
  c.as('rubber');
  const e = c.ring.length - 1,
    sf = CAR_surf(
      (a, b) => {
        const p = c.face(e - Math.abs(a), b);
        return [p[0] * (a < 0 ? 1 : -1), p[1], p[2]];
      },
      0.02,
      0.05,
    );
  CAR_bar(c.T, sf, [[0, 0.8], [2.1, 1.35]], 0.018, 0.018, 0x070708); // prettier-ignore
  const p = sf.at(0, 0.8);
  VH_ell(c.T, 0x0a0a0b, 0.03, 0.025, 0.025, p[0], p[1], p[2] - 0.005, 0, 0, 0, 8);
}
// a lip carried on from the back of the roof, with the third brake lamp in it
function CAR_lipSpoiler(c, out) {
  const R = c.RF,
    n = c.q > 1 ? 6 : 3,
    pts = [];
  for (let i = 0; i <= n; i++) pts.push(R.at((i / n) * 0.97, 1));
  const back = (p, k, y) => [p[0] * (1 - k * 0.3), p[1] + y, p[2] - k];
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      b = pts[i + 1],
      k = out;
    c.M.quad(back(a, -0.03, 0.006), back(b, -0.03, 0.006), back(b, k, -0.006), back(a, k, -0.006));
    c.M.quad(back(a, k, -0.006), back(b, k, -0.006), back(b, k - 0.004, -0.026), back(a, k - 0.004, -0.026));
    c.M.quad(
      back(a, k - 0.004, -0.026),
      back(b, k - 0.004, -0.026),
      back(b, -0.01, -0.03),
      back(a, -0.01, -0.03),
    );
  }
  c.as('lens');
  const p = back(pts[0], out, -0.017);
  CAR_rb(c.T, 0x6a0708, 0.34, 0.014, 0.008, 0.003, 0, p[1], p[2]);
}
// black mouldings round the wheel arches
function CAR_clad(c, w) {
  const { A, T, sf, ax, Ra, r } = c;
  c.as('poly');
  CAR_both(T, () => {
    for (const z of ax) {
      const path = [],
        n = c.q ? 14 : 7,
        R = Ra + w / 2 - 0.004;
      for (let i = 0; i <= n; i++) {
        const a = -0.32 + ((Math.PI + 0.64) * i) / n,
          Z = z + Math.cos(a) * R,
          y = r + Math.sin(a) * R;
        path.push([A.sAt(Z), Math.max(0.01, A.tOf(Z, y))]);
      }
      CAR_bar(T, sf, path.reverse(), w, 0.014, 0x141517, 0.12, 0.5);
    }
  });
}
// a step along under the doors
function CAR_steps(c) {
  if (!c.q) return;
  const { T, ax, Ra, W, A } = c,
    z0 = ax[0] - Ra - 0.12,
    z1 = ax[1] + Ra + 0.12,
    y = A.rock(0) - 0.01;
  CAR_both(T, () => {
    c.as('poly');
    CAR_rb(T, 0x121315, 0.17, 0.05, z0 - z1, 0.02, W / 2 - 0.005, y, (z0 + z1) / 2);
    c.as('alu');
    CAR_rb(T, 0x74797f, 0.1, 0.006, z0 - z1 - 0.2, 0.003, W / 2 + 0.005, y + 0.026, (z0 + z1) / 2);
    c.as('poly');
    for (const k of [0.15, 0.5, 0.85])
      VH_box(T, 0x0b0b0c, 0.16, 0.03, 0.05, W / 2 - 0.12, y - 0.01, z0 + (z1 - z0) * k);
  });
}
// a pickup's chromed bumpers
function CAR_bumperBar(c) {
  const { T, sf, tot } = c;
  c.as('chrome');
  CAR_both(T, () => {
    const e0 = c.A.sAt(c.ax[0] + c.Ra + 0.06);
    CAR_bar(T, sf, [[0, 0.2], [0.5, 0.2], [0.86, 0.2], [e0, 0.2]], 0.23, 0.028, 0xb4b8bd, 0.07, 1.6); // prettier-ignore
    const s0 = tot,
      s1 = tot - 1.02;
    CAR_bar(T, sf, [[s1, 0.14], [s0, 0.14]], 0.17, 0.09, 0xb4b8bd, 0.1, 0.2); // prettier-ignore
  });
  if (!c.q) return;
  c.as('rubber');
  VH_box(T, 0x0a0a0b, c.W * 0.5, 0.012, 0.1, 0, sf.at(tot, 0.14)[1] + 0.087, sf.at(tot, 0.14)[2] - 0.045);
}
/* a pickup's bed: rails along the top, ribbed walls and floor inside in a black liner, the cab's back above it, and
   the tailgate (the tail of the body is its outside) with its handle */
function CAR_bed(c) {
  const { M, T, wall, iC, iR, top, foot, zC, H, W, ax, r, q, sf, tot } = c,
    yF = Math.max(0.42 * H, r * 1.15),
    n = [0, 1, 0],
    IN = 0x131416,
    rail = 0.075,
    last = wall.length - 1,
    x1 = W / 2 - 0.16,
    zT = top(last)[2] + 0.07,
    ins = [];
  for (let k = iC; k <= last; k++) {
    const p = top(k);
    // straight in from the side, then straight forward from the tailgate
    ins.push(
      k <= iR
        ? [Math.min(p[0], W / 2) - rail - 0.02, p[1] + 0.004, Math.max(p[2], zT)]
        : [Math.min(p[0], x1), p[1] + 0.004, zT],
    );
  }
  for (let k = iC + 1; k <= last; k++) {
    const a = ins[k - iC - 1],
      b = ins[k - iC];
    M.quad(top(k - 1), top(k), b, a);
    c.as('poly');
    const f = CAR_unit(k <= iR ? [-1, 0, 0] : [0, 0, 1]);
    CAR_both(T, () => CAR_quad(T, [a, b, [b[0], yF, b[2]], [a[0], yF, a[2]]], [f, f, f, f], IN));
  }
  const z0 = zC - 0.04;
  VH_box(T, 0x0f1012, W - 0.2, 0.02, z0 - zT, 0, yF, (z0 + zT) / 2);
  if (q) {
    for (let x = -0.7; x <= 0.71; x += 0.14)
      VH_box(T, 0x18191b, 0.06, 0.012, z0 - zT - 0.05, x, yF + 0.014, (z0 + zT) / 2);
    CAR_both(T, () => CAR_rb(T, 0x121315, 0.17, 0.26, 0.9, 0.05, W / 2 - 0.19, yF + 0.12, ax[1]));
    // caps along the rails
    CAR_both(T, () => {
      for (let k = 1; k <= iR - iC; k++) {
        const a = CAR_mix(top(iC + k - 1), ins[k - 1], 0.6),
          b = CAR_mix(top(iC + k), ins[k], 0.6);
        CAR_quad(T, [[a[0] + 0.03, a[1] + 0.006, a[2]], [b[0] + 0.03, b[1] + 0.006, b[2]], [b[0] - 0.05, b[1] + 0.006, b[2]], [a[0] - 0.05, a[1] + 0.006, a[2]]], [n, n, n, n], 0x101113); // prettier-ignore
      }
    });
    c.as('gloss');
    const t = 0.8,
      p = sf.at(tot, t);
    CAR_rb(T, 0x0d0e10, 0.26, 0.07, 0.014, 0.006, 0, p[1], p[2] - 0.002);
    c.as('rubber');
    CAR_both(T, () => CAR_line(T, sf, [[tot - 0.84, 1.95], [tot - 0.84, 0.3], [tot, 0.3]], 0.008, 0.0022, 0x030303, 0.06)); // prettier-ignore
  }
  // the wall at the back of the cab, down into the bed
  const a = foot(zC);
  M.quad(
    [0, a[1] + 0.01, zC - 0.02],
    [0, yF, zC - 0.02],
    [a[0] + 0.03, yF, zC - 0.015],
    [a[0] + 0.03, a[1] + 0.01, zC - 0.015],
  );
  CAR_plate(c, 1, 0.14, 0.092);
}
// a muscle car's twin-nostril bonnet scoop
function CAR_scoop(c) {
  if (!c.q) return;
  c.as('gloss');
  CAR_both(c.T, () => {
    CAR_band(c.T, c.hsf, [[0.5, 0.13], [0.5, 0.36]], [[0.62, 0.15], [0.62, 0.32]], 0.004, 0x050506, { nu: 4 }); // prettier-ignore
    CAR_bar(c.T, c.hsf, [[0.5, 0.12], [0.5, 0.37]], 0.03, 0.02, 0x0e0f11, 0.08); // prettier-ignore
  });
}
// a pair of broad stripes from nose to tail
function CAR_ventStripes(c) {
  if (!c.q) return;
  c.as('gloss');
  CAR_both(c.T, () => {
    for (const [f, a, b] of [
      [c.hsf, 0.02, 0.985],
      [CAR_surf((x, y) => c.RF.at(y, x), 0.02, 0.02), 0.02, 0.98],
      [CAR_surf((x, y) => c.TR.at(y, x), 0.02, 0.02), 0.03, 0.8],
    ])
      // prettier-ignore
      CAR_band(c.T, f, [[a, 0.06], [b, 0.06]], [[a, 0.3], [b, 0.3]], 0.0025, 0x0d0e10, { nu: 16, nv: 3 });
  });
}
// a raised lip across the end of the boot
function CAR_deckSpoiler(c, h, w) {
  c.as('gloss');
  CAR_both(
    c.T,
    () =>
    CAR_bar(c.T, c.tsf, [[0, 0.87], [0.4, 0.87], [0.7, 0.86], [0.9, 0.84]], w, h, 0x0d0e10, 0.08, 0.9), // prettier-ignore
  );
}
// the supercar's own: intakes behind the doors, the engine under slats, a wing, a diffuser
function CAR_superFit(c) {
  const { T, sf, tsf, TR, W, L, q, tot } = c;
  CAR_both(T, () => {
    c.as('gloss');
    const a = c.s(-0.09),
      b = c.s(-0.168);
    CAR_band(
      T,
      sf,
      [
        [a, 0.34],
        [b, 0.2],
      ],
      [
        [a + 0.04, 0.62],
        [b, 0.78],
      ],
      0.004,
      0x040405,
      { nu: 5, nv: 3 },
    );
    if (!q) return;
    CAR_bar(T, sf, [[a - 0.01, 0.3], [a + 0.04, 0.66], [b, 0.82]], 0.03, 0.02, 0x0d0e10, 0.06); // prettier-ignore
  });
  c.as('gloss');
  CAR_both(T, () => CAR_band(T, tsf, [[0, 0.06], [0.42, 0.06]], [[0, 0.8], [0.34, 0.8]], 0.003, 0x050506, { nu: 5, nv: 4 })); // prettier-ignore
  if (q) {
    c.as('poly');
    CAR_both(T, () => {
      for (let i = 0; i < 6; i++)
        CAR_bar(T, tsf, [[0, 0.13 + i * 0.115], [0.4 - i * 0.012, 0.13 + i * 0.115]], 0.035, 0.02, 0x16181b, 0.08); // prettier-ignore
    });
  }
  // the wing
  const p = TR.at(0, 0.86);
  c.as('gloss');
  CAR_rb(T, 0x0c0d0f, W * 0.8, 0.02, 0.2, 0.009, 0, p[1] + 0.13, p[2] - 0.04, 0.1);
  CAR_both(T, () => {
    CAR_rb(T, 0x0c0d0f, 0.016, 0.16, 0.13, 0.006, W * 0.25, p[1] + 0.05, p[2] - 0.02, 0.25);
    CAR_rb(T, 0x0c0d0f, 0.012, 0.07, 0.22, 0.005, W * 0.4, p[1] + 0.125, p[2] - 0.045, 0.1);
  });
  // the diffuser's fins and the splitter under the nose
  if (q) {
    c.as('poly');
    CAR_both(T, () => {
      for (const x of [0.12, 0.34, 0.56]) CAR_bar(T, sf, [[tot - x, 0.02], [tot - x, 0.34]], 0.02, 0.06, 0x0c0d0f, 0.06, 0.1); // prettier-ignore
    });
    c.as('gloss');
    CAR_both(T, () => CAR_bar(T, sf, [[0, 0.02], [0.5, 0.02], [0.95, 0.03]], 0.03, 0.05, 0x0c0d0f, 0.08)); // prettier-ignore
  }
  void tot;
}
// the van's own: pressed panels, the sliding door's rail, back doors with their windows, tall lamps
function CAR_vanFit(c) {
  const { T, sf, fsf, q, tot, nh, ring, front } = c,
    nf = front.length - 1,
    medic = c.d.medic;
  CAR_taillamp(c, [[0.92, 0.46], [0.97, 0.46], [1.06, 0.46]], [[0.92, 1.05], [0.97, 1.05], [1.06, 1.05]], { bars: [[0.05, 0.38], [0.66, 0.95]], white: [0.94, 1.0, 0.72, 0.82] }); // prettier-ignore
  CAR_plate(c, 1, 0.5);
  if (!q) return;
  // round the glasshouse, a ring position for a line between the side windows at z (a fraction of the length)
  const at = (z) => {
    for (let i = nf; i < ring.length - front.length; i++) {
      const a = ring[i].B[2] / c.L,
        b = ring[i + 1].B[2] / c.L;
      if (z <= a && z >= b) return i + (a - z) / (a - b);
    }
    return ring.length - front.length;
  };
  c.as('rubber');
  CAR_both(T, () => {
    for (const z of [0.112, 0.1, -0.13])
      CAR_line(
        T,
        fsf,
        [
          [at(z), 0],
          [at(z), nh - 0.35],
        ],
        0.0075,
        0.0022,
        0x030303,
        0.1,
      );
    CAR_line(
      T,
      fsf,
      [
        [at(0.1), nh - 0.35],
        [at(-0.13), nh - 0.35],
      ],
      0.0075,
      0.0022,
      0x030303,
      0.12,
    );
    // the back doors: the line between them and round them
    CAR_line(
      T,
      fsf,
      [
        [ring.length - 1, 0],
        [ring.length - 1, nh - 0.3],
      ],
      0.006,
      0.0022,
      0x030303,
      0.1,
    );
    CAR_line(
      T,
      sf,
      [
        [tot, 0.3],
        [tot, 1.95],
      ],
      0.006,
      0.0022,
      0x030303,
      0.1,
    );
    CAR_line(T, sf, [[tot - 0.9, 1.95], [tot - 0.9, 0.3], [tot, 0.3]], 0.0075, 0.0022, 0x030303, 0.08); // prettier-ignore
  });
  c.as('poly');
  CAR_both(T, () => {
    // the rail the door slides on, hinges, a rubbing strip down the side
    CAR_bar(T, sf, [[c.s(-0.14), 0.95], [c.s(-0.42), 0.95]], 0.03, 0.008, 0x141517, 0.3); // prettier-ignore
    CAR_bar(T, sf, [[c.s(0.225), 0.36], [c.s(0.115), 0.36]], 0.075, 0.014, 0x141517, 0.2); // prettier-ignore
    CAR_bar(T, sf, [[c.s(0.098), 0.36], [c.s(-0.19), 0.36]], 0.075, 0.014, 0x141517, 0.3); // prettier-ignore
    for (const t of [0.42, 0.9]) CAR_rb(T, 0x1c1d20, 0.05, 0.09, 0.03, 0.01, sf.at(tot - 0.92, t)[0], sf.at(tot - 0.92, t)[1], sf.at(tot - 0.92, t)[2] - 0.006); // prettier-ignore
  });
  c.as('gloss');
  const h = sf.at(tot, 0.86);
  CAR_rb(T, 0x0e0f11, 0.05, 0.16, 0.03, 0.012, -0.1, h[1], h[2] - 0.012);
  // (the box behind the cab has pressings down its sides; an ambulance's are flat for its markings)
  if (!medic)
    for (const z of [-0.18, -0.25, -0.32, -0.39, -0.445])
      CAR_bar(c.M, fsf, [[at(z), 0.45], [at(z), nh - 0.8]], 0.07, 0.012, null, 0.2, 1.4); // prettier-ignore
}

/* ---- the models: near and far, the drivers, the lamps' glow; kept, one lot for each ---- */
function CAR_geo(d) {
  const q = BOD_Q(),
    key =
      'car2' +
      [d.body, d.len, d.wid, d.hgt, d.wr, d.police ? 'p' : '', d.medic ? 'm' : '', d.taxi ? 't' : '', q].join(
        '|',
      );
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const N = CAR_make(d, Math.max(1, q)),
    F = CAR_make(d, 0),
    W = d.wid,
    GF = VH_geo(),
    GR = VH_geo();
  for (const s of [-1, 1]) {
    VH_quad(GF, 1, 0.7, 0.5, s * N.lampF[0], N.lampF[1], N.lampF[2] + 0.05, 'f');
    VH_quad(GR, 1, 1.1, 0.8, s * N.lampR[0], N.lampR[1], N.lampR[2] - 0.05, 'b');
  }
  VH_quad(GF, 0.22, W * 2.2, 11, 0, 0.06, d.len / 2 + 5.5, 'u');
  F.trimW = CAR_withWheels(F.trim, d, N.ax);
  return (GEO_CACHE[key] = {
    near: N,
    far: F,
    wheel: CAR_wheel(d, Math.max(1, q)),
    wheelFar: CAR_wheelFar(d.wr),
    ax: N.ax,
    seat: N.seat,
    wheelAt: N.wheelAt,
    floor: N.floor,
    fire: N.fire,
    roof: N.roof,
    glowF: VH_build(GF),
    glowR: VH_build(GR),
    drv: new Map(),
    hold: [N.hip, N.swY, N.swZ],
  });
}
// near or far: the whole set of shapes changed over (a dented body keeps its own)
function CAR_lod(v, near) {
  const G = v.carG,
    K = near ? G.near : G.far;
  if (v.lodCar === near) return;
  DOOR_off(v);
  v.lodCar = near;
  v.bodyGeo = K.body;
  if (!v.ownGeo) v.bodyMesh.geometry = K.body;
  v.glassMesh.geometry = K.glass;
  if (v.decalMesh) {
    v.decalMesh.visible = !!K.decal;
    if (K.decal) v.decalMesh.geometry = K.decal;
  }
  v.trimMesh.geometry = near ? K.trim : v.wg.visible ? K.trim : K.trimW;
  if (v.lamps) {
    v.lamps.head.geometry = K.head;
    v.lamps.tail.geometry = K.tail;
  }
  if (v.trSig) v.trSig.forEach((m, i) => (m.geometry = K.sig[i]));
  for (const w of v.wheels) w.geometry = near ? G.wheel : G.wheelFar;
}

/* ---- who is driving ----
   A real person (people.js) sat at the wheel with both hands on it, and kept as they sat: one still shape for each of
   a small crowd, shared by every car they turn up in, so a driver costs a draw and no more. They are the same people
   who get out when their car is taken. Further off, the plain stand-in in the same colours */
const CAR_WHO = {},
  CAR_SAT = new WeakMap(),
  CAR_SKIN = BOD_mat(THREE.FrontSide);
CAR_SKIN.defines = Object.assign({}, CAR_SKIN.defines, { BOD_SET: 1 });
// someone from the crowd (or from the police, or the ambulance crews)
function CAR_look(kind = '', make = randomLook, n = 12) {
  const a = (CAR_WHO[kind] = CAR_WHO[kind] || []);
  if (a.length < n) a.push(make());
  return a.length < n && Math.random() < 0.7 ? a[a.length - 1] : pick(a);
}
function CAR_sit(L, up, build) {
  let m = CAR_SAT.get(L);
  if (!m) CAR_SAT.set(L, (m = {}));
  const key = Math.round(up * 50);
  if (m[key] || !build) return m[key];
  // (the plainer of the bodies: there is a window in the way)
  const q = SET.quality;
  let P;
  SET.quality = 'low';
  try {
    P = makePerson(L);
  } finally {
    SET.quality = q;
  }
  for (let k = 0; k < 4; k++) animPerson(P, 0.5, 'drive', 0);
  VH_hands(P, { hold: { o: new THREE.Object3D(), c: [0, key / 50, 0.3], r: 0.16 }, steer: 0 });
  P.root.updateMatrixWorld(true);
  P.skel.update();
  const pos = [],
    nor = [],
    col = [],
    ak = [],
    ae = [],
    aq = [],
    idx = [],
    v = new V3(),
    w = new V3(),
    a = new V3(),
    M = new THREE.Matrix4(),
    N = new THREE.Matrix3(),
    low = P.hips.getWorldPosition(new V3()).y - 0.16;
  for (const me of P.meshes) {
    const g = me.geometry.attributes,
      n = g.position.count,
      p2 = new Float32Array(n * 3),
      n2 = new Float32Array(n * 3),
      to = new Int32Array(n).fill(-1),
      si = me.isSkinnedMesh && g.skinIndex.array,
      sw = si && g.skinWeight.array;
    N.getNormalMatrix(me.matrixWorld);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(g.position, i);
      w.fromBufferAttribute(g.normal, i);
      if (si) {
        const p = v.clone(),
          o = w.clone();
        v.set(0, 0, 0);
        w.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const f = sw[i * 4 + k] / 255;
          if (!f) continue;
          M.fromArray(P.skel.boneMatrices, si[i * 4 + k] * 16);
          v.addScaledVector(a.copy(p).applyMatrix4(M), f);
          w.addScaledVector(a.copy(o).transformDirection(M), f);
        }
      }
      v.applyMatrix4(me.matrixWorld).toArray(p2, i * 3);
      w.applyMatrix3(N)
        .normalize()
        .toArray(n2, i * 3);
    }
    const I = me.geometry.index.array;
    for (let t = 0; t < I.length; t += 3) {
      // (nothing below the seat: the door hides it)
      if (Math.max(p2[I[t] * 3 + 1], p2[I[t + 1] * 3 + 1], p2[I[t + 2] * 3 + 1]) < low) continue;
      for (let k = 0; k < 3; k++) {
        const i = I[t + k];
        if (to[i] < 0) {
          to[i] = pos.length / 3;
          pos.push(p2[i * 3], p2[i * 3 + 1], p2[i * 3 + 2]);
          nor.push(n2[i * 3], n2[i * 3 + 1], n2[i * 3 + 2]);
          col.push(g.color.getX(i), g.color.getY(i), g.color.getZ(i));
          // (the glint on a pair of sunglasses is plain paint, with nothing said about what it is made of)
          ak.push(g.aK ? g.aK.array[i] : BOD_KIND.metal);
          for (let e = 0; e < 4; e++) ae.push(g.aE ? g.aE.array[i * 4 + e] : 0);
          aq.push(g.position.getX(i), g.position.getY(i), g.position.getZ(i));
        }
        idx.push(to[i]);
      }
    }
  }
  const e = P.meshes[0].geometry.attributes.aE,
    g = new THREE.BufferGeometry(),
    set = (k, d, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(d, n));
  set('position', pos, 3);
  set('normal', nor, 3);
  set('color', col, 3);
  set('aK', ak, 1);
  set('aQ', aq, 3);
  g.setAttribute('aE', new THREE.BufferAttribute(new e.array.constructor(ae), 4, e.normalized));
  g.setIndex(idx);
  g.computeBoundingSphere();
  disposePerson(P);
  return (m[key] = g);
}
function CAR_standIn(G, L) {
  const k = {
      skin: SKINS[L.skin] || SKINS[2],
      hair: HAIR_COLS[L.hairCol] || HAIR_COLS[0],
      shirt: L.topCol || 0x2d3f66,
      hairdo: /long|bob|braids|curly/.test(L.hair) ? 'long' : 'short',
      sleeves: !!LONG_SLEEVE[L.top],
      cap: L.hat === 'cap' && !!L.duty,
    },
    key = Object.values(k).join();
  if (!G.drv.has(key)) {
    // (never more than a couple of dozen kept: a stranger beyond those borrows one)
    if (G.drv.size > 23) return G.drv.values().next().value;
    G.drv.set(key, VH_driverGeo(k, G.seat, ...G.hold));
  }
  return G.drv.get(key);
}
// the driver of a car d2 away (squared); one new sitter at most each time round
let CAR_satT = 0;
function CAR_driver(v, dd, near) {
  if (v.driver !== 'ai' || v.dead) return;
  const L =
      v.driverLook ||
      (v.driverLook = v.def.police
        ? CAR_look('cop', TR_copLook, 3)
        : v.def.fireTruck
          ? CAR_look('fire', FTK_look, 2)
          : v.cab
            ? CAR_look('sold', () => SOLD_look(0), 2)
            : CAR_look()),
    G = v.carG || v.cab,
    up = G.hold[1] - G.seat.y,
    on = dd < (v.satNear ? near * near * 1.3 : near * near);
  if (v.satNear === on && v.satWho === L) return;
  let g = null;
  if (on) {
    const now = performance.now();
    g = CAR_sit(L, up, now - CAR_satT > 120);
    if (!g && v.satWho === L) return;
    if (g && g.userData.fresh !== false) ((CAR_satT = now), (g.userData.fresh = false));
  }
  v.satNear = !!g;
  v.satWho = L;
  v.ghost.geometry = g || CAR_standIn(G, L);
  v.ghost.material = g ? CAR_SKIN : VH_MAT.trim;
  if (g) v.ghost.position.set(G.seat.x, G.seat.y, G.seat.z);
  else v.ghost.position.set(0, 0, 0);
}

/* ---- a window down ----
   The front window on the side a drive-by is fired from (1 the driver's, -1 the passenger's), while it lasts */
const CAR_WD = { v: null, side: 0 };
function CAR_window(v, side) {
  const K = CAR_WD;
  if (v === K.v && side === K.side) return;
  if (K.v && K.v.lodCar) K.v.glassMesh.geometry = K.v.carG.near.glass;
  K.v = v;
  K.side = side;
  if (!v || !v.lodCar) return;
  const G = v.carG,
    k = side > 0 ? 'openL' : 'openR';
  if (!G[k]) {
    const t = G.near.glass,
      p = t.attributes.position,
      a = t.index.array,
      zB = G.seat.z - 0.34,
      I = [],
      e1 = new V3(),
      e2 = new V3(),
      q = [new V3(), new V3(), new V3()];
    for (let i = 0; i < a.length; i += 3) {
      q.forEach((o, j) => o.fromBufferAttribute(p, a[i + j]));
      const z = (q[0].z + q[1].z + q[2].z) / 3,
        n = e1.subVectors(q[1], q[0]).cross(e2.subVectors(q[2], q[0])).normalize();
      if (n.x * side > 0.62 && z > zB) continue;
      I.push(a[i], a[i + 1], a[i + 2]);
    }
    const g = (G[k] = new THREE.BufferGeometry());
    for (const n in t.attributes) g.setAttribute(n, t.attributes[n]);
    g.setIndex(I);
    g.addGroup(0, I.length, t.groups[0].materialIndex);
    g.boundingSphere = t.boundingSphere;
  }
  v.glassMesh.geometry = G[k];
}

/* ---- at the wheel ----
   Looking out through the driver's eyes, the steering wheel turns under the hands (the one in the trim is left out
   for the while), the dials work, and the screen in the middle is a sat-nav with the radio under it */
const CAR_CK = { v: null, wheel: null, dial: null, trim: null, tex: null, t: 0, rev: 0 };
function CAR_noHelm(G) {
  if (G.noHelm) return G.noHelm;
  const t = G.near.trim,
    [a, b] = G.near.helm,
    n = t.attributes.position.count,
    I = new Uint32Array(n - (b - a)),
    g = new THREE.BufferGeometry();
  for (let i = 0, k = 0; i < n; i++) if (i < a || i >= b) I[k++] = i;
  for (const k in t.attributes) g.setAttribute(k, t.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(I, 1));
  g.boundingSphere = t.boundingSphere;
  return (G.noHelm = g);
}
// (v: the car whose driver we look out of, or null)
function CAR_cockpit(v, dt) {
  const K = CAR_CK;
  if (v !== K.v) {
    if (K.v) {
      const o = K.v;
      if (o.trimMesh.geometry === K.trim) o.trimMesh.geometry = o.carG.near.trim;
      o.vis.remove(K.wheel, K.dial);
    }
    K.v = v;
    if (!v) return;
    if (!K.wheel) {
      const T = CAR_kit();
      CAR_helm(T, 0, 0, 0, 0, 2);
      K.wheel = new THREE.Mesh(CAR_bake(T), CAR_TRIM);
      K.wheel.rotation.order = 'XYZ';
      K.tex = canvasTex(512, 512, (g) => ((g.fillStyle = '#05080c'), g.fillRect(0, 0, 512, 512)));
      K.dial = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ map: K.tex, toneMapped: false }));
    }
    const G = v.carG;
    K.trim = CAR_noHelm(G);
    if (!G.dial)
      G.dial = mergeGeos(
        G.near.dials.map(([x, y, z, out, tilt, w, h], i) => {
          const g = new THREE.PlaneGeometry(w, h),
            uv = g.attributes.uv,
            [v0, v1] = i ? [214, 512] : [0, 136];
          for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (v1 + (v0 - v1) * uv.getY(k)) / 512);
          return g.rotateY(Math.PI).translate(0, 0, -out).rotateX(tilt).translate(x, y, z);
        }),
      );
    K.dial.geometry = G.dial;
    K.wheel.position.set(...G.wheelAt);
    v.vis.add(K.wheel, K.dial);
    K.t = 0;
  }
  if (!v) return;
  if (v.trimMesh.geometry === v.carG.near.trim) v.trimMesh.geometry = K.trim;
  K.wheel.rotation.set(VH_WHEEL_TILT, 0, -clamp(v.steer || 0, -1, 1) * 0.9);
  if ((K.t -= dt) > 0) return;
  K.t = SET.quality === 'low' ? 0.2 : 0.1;
  CAR_dials(v, K.tex.image.getContext('2d'));
  K.tex.needsUpdate = true;
}
function CAR_dials(v, g) {
  const font = (px, b) => (g.font = `${b ? 700 : 500} ${px}px system-ui, sans-serif`),
    kmh = Math.abs(v.spd || 0) * 3.6,
    E = UI_ENG.v === v && UI_ENG.p ? UI_ENG : null,
    gear = (v.spd || 0) < -0.5 ? 'R' : kmh < 2 && !(v.ctl && v.ctl.thr > 0) ? 'N' : 'D' + (E ? E.gear : 1);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#05080c';
  g.fillRect(0, 0, 512, 512);
  // the two dials: how fast, and the revs
  const step = v.def.top * 3.6 > 235 ? 40 : 20,
    max = Math.ceil((v.def.top * 3.6 * 1.12) / step) * step;
  const dial = (x, n, lab, val, red) => {
    const a = (k) => Math.PI * (0.78 + 1.44 * k),
      y = 71,
      r = 61;
    g.lineWidth = 2;
    g.strokeStyle = '#2b3a48';
    g.beginPath();
    g.arc(x, y, r, a(0), a(1));
    g.stroke();
    if (red < 1) {
      g.lineWidth = 5;
      g.strokeStyle = '#c8281e';
      g.beginPath();
      g.arc(x, y, r - 3, a(red), a(1));
      g.stroke();
    }
    g.fillStyle = '#dfe8ee';
    font(12, 1);
    for (let i = 0; i <= n * 2; i++) {
      const t = a(i / n / 2),
        c = Math.cos(t),
        s2 = Math.sin(t),
        big = i % 2 === 0;
      g.lineWidth = big ? 2.4 : 1.2;
      g.strokeStyle = '#dfe8ee';
      g.beginPath();
      g.moveTo(x + c * (r - 1), y + s2 * (r - 1));
      g.lineTo(x + c * (r - (big ? 10 : 6)), y + s2 * (r - (big ? 10 : 6)));
      g.stroke();
      if (big && (n < 11 || i % 4 === 0)) g.fillText(lab(i / 2), x + c * (r - 20), y + s2 * (r - 19));
    }
    const t = a(clamp(val, 0, 1));
    g.strokeStyle = '#ff5a3c';
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(x - Math.cos(t) * 9, y - Math.sin(t) * 9);
    g.lineTo(x + Math.cos(t) * (r - 8), y + Math.sin(t) * (r - 8));
    g.stroke();
    g.fillStyle = '#1a222a';
    g.beginPath();
    g.arc(x, y, 7, 0, Math.PI * 2);
    g.fill();
  };
  dial(84, max / step, (i) => i * step, kmh / max, 1);
  dial(428, 8, (i) => i, 0.1 + 0.82 * (E ? E.rpm : v.rpm || 0), 0.82);
  g.fillStyle = '#ffffff';
  font(50, 1);
  g.fillText(Math.round(kmh), 256, 54);
  g.fillStyle = '#8fa2b0';
  font(15);
  g.fillText('km/h', 256, 86);
  g.fillStyle = gear === 'R' ? '#ffb84a' : '#7fe0b0';
  font(21, 1);
  g.fillText(gear, 256, 114);
  // (the engine's warning light once it has taken a beating)
  if (v.health < 45) {
    g.fillStyle = '#ffa31a';
    font(15, 1);
    g.fillText('CHECK ENGINE', 256, 13);
  }
  /* the screen in the middle: the map ahead, turned the way the car points */
  const x0 = 0,
    y0 = 214,
    w = 512,
    h = 298,
    s = 0.95;
  g.save();
  g.beginPath();
  g.rect(x0, y0, w, h - 44);
  g.clip();
  g.fillStyle = '#1a5f7e';
  g.fillRect(x0, y0, w, h);
  g.translate(w / 2, y0 + 190);
  g.rotate(-Math.PI / 2 - Math.atan2(Math.cos(v.h), Math.sin(v.h)));
  g.scale(s, s);
  g.translate(-v.pos.x, -v.pos.z);
  g.drawImage(MAP_IMG, MAPB.x0, MAPB.z0, MAPB.size, MAPB.size);
  if (WAYPOINT) UI_drawRoute(g, v.pos, s, v);
  g.restore();
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#0a2740';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(256, y0 + 172);
  g.lineTo(271, y0 + 208);
  g.lineTo(256, y0 + 199);
  g.lineTo(241, y0 + 208);
  g.closePath();
  g.stroke();
  g.fill();
  // the radio and the clock along the bottom
  g.fillStyle = '#0a0f14';
  g.fillRect(0, 468, 512, 44);
  const st = STATIONS[SET.radio],
    m = Math.floor((S.time % 1) * 60);
  g.fillStyle = '#e8eef2';
  font(22, 1);
  g.textAlign = 'left';
  g.fillText(st ? st.name : 'Radio off', 16, 491);
  g.textAlign = 'right';
  g.fillText(`${String(Math.floor(S.time) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`, 496, 491);
}
