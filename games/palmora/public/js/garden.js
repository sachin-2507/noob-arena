/* Palmora's gardens: clipped hedges along the front of the lots, and planted beds against the houses, as every street
   in a Florida suburb has: mulch, a row of shrubs (hibiscus, crotons, ixora, plain green) and small bedding flowers
   along the edge. Each has a plain shape built into the city, which is all there is of it at a distance and on Low;
   close by, leaves grow out of it (TREE_near). None of it touches the world's random sequence */
'use strict';

const GDN = { hedge: [], bush: [], bloom: [], Rh: { value: 20 }, Rb: { value: 20 } };
const GDN_leaf = TREE_spray({ size: 256, leaf: 2.3, wide: 1.35, step: 24, per: 2 });
/* a flower from the front: five petals, white (each plant tints its own), a golden eye */
const GDN_flower = (() => {
  const t = canvasTex(64, 64, (g, w) => {
    g.clearRect(0, 0, w, w);
    for (let k = 0; k < 5; k++) {
      g.save();
      g.translate(32, 32);
      g.rotate(k * 1.2566);
      const d = g.createLinearGradient(0, 0, 0, -30);
      d.addColorStop(0, '#9a8f8a');
      d.addColorStop(0.35, '#e8e4e2');
      d.addColorStop(1, '#ffffff');
      g.fillStyle = d;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-19, -12, -15, -33, 0, -29);
      g.bezierCurveTo(15, -33, 19, -12, 0, 0);
      g.fill();
      g.strokeStyle = 'rgba(120,100,100,0.45)';
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }
    g.fillStyle = '#ffd23c';
    g.beginPath();
    g.arc(32, 32, 4.5, 0, 7);
    g.fill();
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
})();
const GDN_GREENS = [0x74874a, 0x687e48, 0x82904a, 0x5d7a4a].map((c) => new THREE.Color(c)),
  GDN_CROTON = [0xb08a34, 0x9c4c2c, 0xb09c3a, 0x86803a].map((c) => new THREE.Color(c)),
  GDN_BLOOMS = [0xd8232f, 0xf0567e, 0xff8a1e, 0xffc21c, 0xffffff, 0xc03a8c].map((c) => new THREE.Color(c));
const GDN_rnd = (x, z) => {
  let sd = 1 + Math.floor(W_hash(x * 1.31, z * 0.77) * 2147480000);
  return () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646;
};

/* a clipped hedge over the ground from (x0, z0) to (x1, z1), h tall */
function GDN_hedge(x0, z0, x1, z1, h) {
  const c = GDN_GREENS[Math.floor(W_hash(x0 * 0.7, z0 * 1.9) * GDN_GREENS.length)],
    lo = SET.quality === 'low',
    s = lo ? 0 : 0.05; // (the leaves stand out from it to the full size)
  gbAt('hedge', x0, z0).box(x0 + s, CURB, z0 + s, x1 - s, CURB + h - s, z1 - s, c, 1.2, 1.2);
  if (lo) return;
  const along = x1 - x0 >= z1 - z0,
    L = along ? x1 - x0 : z1 - z0,
    D = along ? z1 - z0 : x1 - x0,
    n = Math.max(1, Math.round(L / 0.62)),
    R = GDN_rnd(x0, z0);
  for (let k = 0; k < n; k++) {
    const u = ((k + 0.5) / n) * L,
      t = { y: CURB, sx: L / n / 0.6, sy: h * (0.97 + 0.06 * R()), sz: D / 0.6, c };
    t.x = along ? x0 + u : (x0 + x1) / 2;
    t.z = along ? (z0 + z1) / 2 : z0 + u;
    t.r = (along ? 0 : Math.PI / 2) + (R() < 0.5 ? Math.PI : 0);
    GDN.hedge.push(t);
    // (its ends: the same piece turned across it)
    if (k === 0 || k === n - 1) GDN.hedge.push({ ...t, r: t.r + Math.PI / 2, sx: D / 0.6, sz: L / n / 0.6 });
  }
}
/* a shrub: r its radius, h its height, c its leaves' colour, bl its flowers' (or null) */
const GDN_dome = (() => {
  // a rounded, slightly lumpy mass sitting on the ground, 1 across each way and 1 high
  const g = new THREE.IcosahedronGeometry(1, 0),
    p = g.attributes.position,
    n = g.attributes.normal;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k),
      y = p.getY(k),
      z = p.getZ(k);
    n.setXYZ(k, x, y, z);
    p.setXYZ(k, x, Math.max(0, 0.42 + y * 0.58), z);
  }
  return g;
})();
function GDN_bush(x, z, r, h, c, bl, y) {
  const gy = y === undefined ? CURB : y,
    a = W_hash(x * 3.1, z * 2.3) * 6.283;
  if (r > 0.25)
    W_bake(
      GDN_dome,
      'hedge',
      x,
      z,
      new THREE.Matrix4().compose(
        new V3(x, gy, z),
        new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), a),
        new V3(r * 0.84, h * 0.86, r * 0.84),
      ),
      c,
    );
  if (SET.quality === 'low') return;
  GDN.bush.push({ x, z, y: gy, r: a, sx: r, sy: h, sz: r, c });
  if (bl) GDN.bloom.push({ x, z, y: gy, r: a, sx: r, sy: h, sz: r, c: bl });
}
/* the planted bed along a house's front wall: from xa to xb, zw the wall, o the way out from it (-1 or 1) */
function GDN_bed(xa, xb, zw, o, style) {
  if (xb - xa < 0.9) return;
  const D = 1.05,
    R = GDN_rnd(xa, zw),
    za = Math.min(zw, zw + o * D),
    zb = Math.max(zw, zw + o * D);
  // the mulch, a low concrete edging round it
  gbAt('hedge', xa, zw).box(xa, CURB, za, xb, CURB + 0.05, zb, GDN_mulch, 0.8, 0.8);
  if (SET.quality !== 'low') {
    const tr = gbAt('trim', xa, zw),
      ec = GDN_edge,
      z1 = zw + o * D,
      z2 = zw + o * (D + 0.09);
    tr.box(xa - 0.09, CURB, Math.min(z1, z2), xb + 0.09, CURB + 0.09, Math.max(z1, z2), ec, 4, 4);
    tr.box(xa - 0.09, CURB, za, xa, CURB + 0.09, zb, ec, 4, 4);
    tr.box(xb, CURB, za, xb + 0.09, CURB + 0.09, zb, ec, 4, 4);
  }
  const n = Math.max(1, Math.round((xb - xa) / 0.92)),
    bl = GDN_BLOOMS[Math.floor(R() * GDN_BLOOMS.length)],
    bed = GDN_BLOOMS[Math.floor(R() * GDN_BLOOMS.length)];
  for (let k = 0; k < n; k++) {
    const x = xa + ((k + 0.5) / n) * (xb - xa) + (R() - 0.5) * 0.1,
      r = 0.4 + 0.09 * R(),
      green = GDN_GREENS[Math.floor(R() * GDN_GREENS.length)];
    // hibiscus and ixora in flower; crotons, all coloured leaf; a clipped green row; or crotons and green in turn
    if (style === 0) GDN_bush(x, zw + o * 0.5, r, 0.85 + 0.15 * R(), green, bl);
    else if (style === 1)
      GDN_bush(x, zw + o * 0.5, r, 0.75 + 0.2 * R(), GDN_CROTON[Math.floor(R() * 4)], null);
    else if (style === 2) GDN_bush(x, zw + o * 0.5, 0.44, 0.72, GDN_GREENS[1], null);
    else GDN_bush(x, zw + o * 0.5, r, 0.7 + 0.2 * R(), k % 2 ? GDN_CROTON[k % 4] : green, k % 2 ? null : bl);
  }
  if (SET.quality !== 'low')
    for (let x = xa + 0.17; x < xb - 0.1; x += 0.3)
      GDN_bush(x, zw + o * (0.93 + 0.03 * R()), 0.16 + 0.03 * R(), 0.21 + 0.05 * R(), GDN_GREENS[2], bed);
  addCol({ x0: xa, x1: xb, z0: za, z1: zb, y1: CURB + 0.7, noCam: true });
}
const GDN_mulch = new THREE.Color(0x4a2f20),
  GDN_edge = new THREE.Color(0xb9b3a8);

/* leaves all over a shape: at(k) gives a spot on it and which way is out. Each leaf spray stands out from the surface
   and up, short enough that the shape still reads as clipped */
function GDN_shell(n, size, seed, at, leafy) {
  let sd = seed;
  const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
    pos = [],
    nor = [],
    uv = [],
    col = [],
    idx = [],
    o = new V3(),
    N = new V3(),
    D = new V3(),
    S = new V3();
  for (let i = 0; i < n; i++) {
    at(R, o, N);
    if (leafy) {
      D.set(R() - 0.5, R() - 0.1, R() - 0.5)
        .multiplyScalar(1.5)
        .addScaledVector(N, 0.62)
        .normalize();
      S.set(R() - 0.5, R() - 0.5, R() - 0.5)
        .addScaledVector(N, -0.4)
        .cross(D);
    } else {
      // a flower faces out
      S.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(N);
      D.crossVectors(N, S);
      D.addScaledVector(N, (R() - 0.5) * 0.8).normalize();
    }
    if (S.lengthSq() < 1e-6) S.set(1, 0, 0);
    S.normalize();
    const L = size * (0.75 + 0.5 * R()),
      b = pos.length / 3,
      tone = 0.82 + 0.36 * R();
    for (const [s, h] of [
      [-0.5, 0],
      [0.5, 0],
      [-0.5, 1],
      [0.5, 1],
    ]) {
      const f = leafy ? h - 0.22 : h - 0.5,
        x = o.x + D.x * L * f + S.x * L * s,
        y = o.y + D.y * L * f + S.y * L * s,
        z = o.z + D.z * L * f + S.z * L * s;
      pos.push(x, Math.max(0.01, y), z);
      nor.push(N.x * 0.8 + D.x * 0.3, N.y * 0.8 + D.y * 0.3 + 0.12, N.z * 0.8 + D.z * 0.3);
      uv.push(s + 0.5, h);
      const k = leafy ? (0.5 + 0.55 * h) * (0.55 + 0.5 * Math.min(1, Math.max(0, y))) * tone : 1;
      col.push(k, k, k * 0.92);
    }
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
function GDN_plant() {
  if (SET.quality === 'low' || !renderer.capabilities.isWebGL2) return;
  const med = SET.quality === 'medium',
    leaf = (R) =>
      TREE_patch(
        new THREE.MeshStandardMaterial({
          map: GDN_leaf,
          vertexColors: true,
          roughness: 0.6,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
        }),
        1,
        true,
        false,
        { treT: TREE_U.treT, treEye: TREE_U.treEye, treR: R },
      );
  // a length of hedge 0.6 by 0.6 and 1 high: front, back and top
  const piece = GDN_shell(med ? 58 : 104, med ? 0.27 : 0.2, 771, (R, o, N) => {
      const f = R() * 2.56;
      if (f < 0.56) {
        o.set((R() - 0.5) * 0.62, 0.965, (R() - 0.5) * 0.54);
        N.set(0, 1, 0);
      } else {
        const s = f < 1.56 ? 1 : -1,
          y = R();
        o.set((R() - 0.5) * 0.62, y * 0.97, s * (0.262 - 0.03 * Math.max(0, y - 0.85) * 6));
        N.set(0, y > 0.88 ? 0.7 : 0, s).normalize();
      }
    }, true), // prettier-ignore
    dome = (R, o, N) => {
      const a = R() * 6.283,
        y = 1 - R() * 1.5,
        r = Math.sqrt(1 - y * y);
      N.set(Math.cos(a) * r, y, Math.sin(a) * r);
      o.set(N.x * 0.86, 0.42 + N.y * 0.5, N.z * 0.86);
    },
    shrub = GDN_shell(med ? 50 : 84, med ? 0.62 : 0.5, 912, dome, true),
    blooms = GDN_shell(17, 0.28, 377, (R, o, N) => {
      dome(R, o, N);
      if (N.y < -0.1) N.y = -N.y;
      o.set(N.x * 1.02, 0.45 + N.y * 0.6, N.z * 1.02);
    }, false); // prettier-ignore
  const petals = TREE_patch(
    new THREE.MeshStandardMaterial({
      map: GDN_flower,
      roughness: 0.7,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    }),
    1,
    true,
    false,
    { treT: TREE_U.treT, treEye: TREE_U.treEye, treR: GDN.Rb },
  );
  const add = (list, geo, m, cap, R) => list.length && TREE_near(list, [[geo, m, null]], cap, R, [30, 20]);
  add(GDN.hedge, piece, leaf(GDN.Rh), med ? 120 : 260, GDN.Rh);
  add(GDN.bush, shrub, leaf(GDN.Rb), med ? 110 : 240, GDN.Rb);
  add(GDN.bloom, blooms, petals, med ? 110 : 240, GDN.Rb);
}
