/* PALMORA: the fire department's engine. After the proportions of a US custom-cab pumper (not any one maker's): a
   flat-fronted cab, white over red, with a big wrapped windscreen and the front wheels between the two doors on each
   side; an extended bumper with the siren on it; the pump house with its gauges, handles and capped outlets; then the
   lockers behind their roller shutters, the hose bed, the ladder along the top and the tailboard. The cab is there to
   be looked into, and its front doors open (doors.js). It is put together in tank.js (buildFireTruck) */

const FE_C = {
  red: 0xa20d15,
  deep: 0x6a070c,
  white: 0xeceae4,
  gold: 0xc2922a,
  alu: 0xb9bdc1,
  alu2: 0x8d9297,
  chrome: 0xe2e5e8,
  black: 0x121314,
  dark: 0x1f2123,
  grey: 0x3a3d40,
  lite: 0x7a7d7e,
  hose: 0xcdb98a,
  amber: 0xd97a10,
};
const FE_X = 1.25, // half its width
  FE_TOP = 2.87, // where the roof begins to turn over
  FE_ARCH = 0.645,
  // the cab's colours by height, the stripe among them
  FE_BANDS = [
    [1.18, FE_C.red],
    [1.33, FE_C.white],
    [1.86, FE_C.red],
    [1.875, FE_C.gold],
    [9, FE_C.white],
  ],
  FE_LOW = [
    [1.18, FE_C.red],
    [1.33, FE_C.white],
    [9, FE_C.red],
  ];
const FE_K = {
  ...CAR_K,
  brush: [0.38, 0.85],
  polish: [0.16, 0.95],
  matt: [0.82, 0.05],
  skin: [0.6, 0],
};

/* ---- its lettering, dials and tread plate: one picture ---- */
const FE_W = 1024,
  FE_H = 512,
  FE_R = (x0, y0, x1, y1) => [x0 / FE_W, 1 - y1 / FE_H, x1 / FE_W, 1 - y0 / FE_H];
const FE_UV = {
  plate: FE_R(2, 2, 254, 254),
  crest: FE_R(258, 2, 510, 254),
  engine: FE_R(514, 2, 1022, 94),
  dept: FE_R(514, 98, 1022, 160),
  seven: FE_R(514, 164, 638, 334),
  keep: FE_R(642, 164, 1022, 224),
  gauge: FE_R(642, 228, 746, 332),
  gauge2: FE_R(750, 228, 854, 332),
  level: FE_R(858, 228, 890, 332),
  tags: FE_R(894, 228, 1022, 332),
  chev: FE_R(2, 258, 254, 510),
  hose: FE_R(258, 258, 510, 382),
  strip: FE_R(258, 386, 510, 446),
  screen: FE_R(514, 338, 638, 432),
  dash: FE_R(642, 338, 1022, 432),
  name: FE_R(514, 438, 1022, 508),
};
let FE_mat = null;
function FE_decalMat() {
  if (FE_mat) return FE_mat;
  const c = document.createElement('canvas');
  c.width = FE_W;
  c.height = FE_H;
  const g = c.getContext('2d'),
    TAU = Math.PI * 2,
    gold = (s, x, y, w, size, line = 5) => {
      g.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
      g.lineJoin = 'round';
      g.lineWidth = line;
      g.strokeStyle = '#1c1204';
      g.strokeText(s, x, y, w);
      const G = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
      G.addColorStop(0, '#f7dc83');
      G.addColorStop(0.5, '#d6a437');
      G.addColorStop(1, '#a87718');
      g.fillStyle = G;
      g.fillText(s, x, y, w);
    };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // tread plate: raised lozenges, each lit along one edge
  g.fillStyle = '#5e6367';
  g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 16; i++) {
      g.save();
      g.translate(i * 16 + 8, j * 16 + 8);
      g.rotate((i + j) % 2 ? 0.785 : -0.785);
      for (const [o, k] of [
        [1.2, '#3c4043'],
        [-0.6, '#b4babe'],
        [0.2, '#80868a'],
      ]) {
        g.fillStyle = k;
        g.beginPath();
        g.ellipse(0, o, 6.6, 1.9, 0, 0, TAU);
        g.fill();
      }
      g.restore();
    }
  // the department's crest: a fireman's cross with a palm on it
  g.save();
  g.translate(384, 128);
  for (const [k, r, w] of [
    ['#1a1206', 122, 62],
    ['#d9aa3c', 116, 57],
    ['#8c0f16', 106, 49],
  ]) {
    g.fillStyle = k;
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-w, -r + 14);
      g.quadraticCurveTo(0, -r - 12, w, -r + 14);
      g.closePath();
      g.fill();
    }
  }
  for (const [k, r] of [
    ['#1a1206', 60],
    ['#d9aa3c', 56],
    ['#1d4f8c', 46],
  ]) {
    g.fillStyle = k;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#e8b64a';
  g.beginPath();
  g.arc(12, 6, 20, 0, TAU);
  g.fill();
  g.fillStyle = '#e8dcb8';
  g.fillRect(-46 * 0.9, 24, 83, 9);
  g.strokeStyle = '#2c1c10';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(-12, 28);
  g.quadraticCurveTo(-10, 2, -2, -14);
  g.stroke();
  g.strokeStyle = '#12502c';
  g.lineWidth = 6;
  for (const a of [-2.9, -2.3, -1.4, -0.7, -0.1, 0.5]) {
    g.beginPath();
    g.moveTo(-2, -14);
    g.quadraticCurveTo(-2 + Math.cos(a) * 16, -14 + Math.sin(a) * 16 - 8, -2 + Math.cos(a) * 27, -12 + Math.sin(a) * 20 + 6); // prettier-ignore
    g.stroke();
  }
  g.fillStyle = '#f4d681';
  g.font = 'bold 25px Georgia, serif';
  g.fillText('PALMORA', 0, -86, 78);
  g.fillText('FIRE', 0, 88, 66);
  g.restore();
  gold('ENGINE CO.', 768, 50, 490, 76, 10);
  gold('PALMORA FIRE DEPT', 768, 130, 496, 44, 6);
  gold('7', 576, 250, 118, 170, 14);
  g.fillStyle = '#f5f3ec';
  g.font = 'bold 34px Arial, Helvetica, sans-serif';
  g.fillText('KEEP BACK 200 FEET', 832, 196, 372);
  // dials: a big one for the pressure, a small one
  for (const [x, n] of [
    [694, 10],
    [802, 6],
  ]) {
    g.save();
    g.translate(x, 280);
    g.fillStyle = '#c9ccce';
    g.beginPath();
    g.arc(0, 0, 51, 0, TAU);
    g.fill();
    g.fillStyle = n > 8 ? '#f7f6f0' : '#101214';
    g.beginPath();
    g.arc(0, 0, 45, 0, TAU);
    g.fill();
    const ink = n > 8 ? '#15171a' : '#f2f2ee';
    g.strokeStyle = g.fillStyle = ink;
    g.font = 'bold 11px Arial, sans-serif';
    for (let i = 0; i <= n * 2; i++) {
      const a = 2.35 + (i / (n * 2)) * 4.71;
      g.lineWidth = i % 2 ? 1.5 : 3;
      g.beginPath();
      g.moveTo(Math.cos(a) * 41, Math.sin(a) * 41);
      g.lineTo(Math.cos(a) * (i % 2 ? 36 : 33), Math.sin(a) * (i % 2 ? 36 : 33));
      g.stroke();
      if (!(i % 4)) g.fillText(String(i * 20), Math.cos(a) * 24, Math.sin(a) * 24);
    }
    g.strokeStyle = '#c4161c';
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(n > 8 ? 4.0 : 5.2) * 33, Math.sin(n > 8 ? 4.0 : 5.2) * 33);
    g.stroke();
    g.fillStyle = '#26282b';
    g.beginPath();
    g.arc(0, 0, 6, 0, TAU);
    g.fill();
    g.restore();
  }
  // the tank's level: a column of lamps
  g.fillStyle = '#0c0d0e';
  g.fillRect(856, 226, 36, 108);
  ['#36d15a', '#36d15a', '#36d15a', '#36d15a', '#e9c22c', '#e9c22c', '#6a1712', '#6a1712'].forEach((k, i) => {
    g.fillStyle = k;
    g.fillRect(864, 232 + i * 12.5, 20, 8);
  });
  // the coloured labels by the valve handles
  g.fillStyle = '#a4a9ad';
  g.fillRect(892, 226, 132, 108);
  ['#c4161c', '#e8c12a', '#1f57ad', '#1e8a45', '#e87d1c', '#f2f2ee', '#7a3f9e', '#19191b'].forEach((k, i) => {
    const x = 896 + (i % 4) * 32,
      y = 236 + (i >> 2) * 50;
    g.fillStyle = k;
    g.fillRect(x, y, 26, 34);
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.fillRect(x + 4, y + 7, 18, 3);
    g.fillRect(x + 4, y + 14, 13, 3);
    g.fillRect(x + 4, y + 21, 16, 3);
  });
  // chevrons for the back: red and yellow-green, sloping down and outwards
  g.save();
  g.beginPath();
  g.rect(0, 256, 256, 256);
  g.clip();
  g.fillStyle = '#c3d81f';
  g.fillRect(0, 256, 256, 256);
  g.fillStyle = '#b00f17';
  for (let i = -6; i < 10; i++) {
    g.beginPath();
    g.moveTo(i * 85.3, 256);
    g.lineTo(i * 85.3 + 42.6, 256);
    g.lineTo(i * 85.3 + 42.6 + 256, 512);
    g.lineTo(i * 85.3 + 256, 512);
    g.closePath();
    g.fill();
  }
  g.restore();
  // hose, folded flat and seen from its ends
  g.fillStyle = '#17150f';
  g.fillRect(256, 256, 256, 128);
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 8; i++) {
      const x = 260 + i * 31.5,
        y = 262 + j * 17.4,
        w = 28,
        k = (i * 7 + j * 5) % 3;
      g.fillStyle = ['#d8c698', '#c7b37f', '#e2d3aa'][k];
      g.beginPath();
      g.ellipse(x + w / 2, y + 7, w / 2, 7, 0, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(70,52,22,.75)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x + 4, y + 7);
      g.quadraticCurveTo(x + w / 2, y + 9, x + w - 4, y + 7);
      g.stroke();
    }
  // reflective tape for the inside of the doors
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 2 ? '#c4161c' : '#e6e7e2';
    g.fillRect(256 + i * 28.5, 384, 29, 64);
  }
  // the computer by the officer: a map with the route on it
  g.fillStyle = '#0d1a26';
  g.fillRect(512, 336, 128, 98);
  g.strokeStyle = '#2d4a63';
  g.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.moveTo(514, 350 + i * 16);
    g.lineTo(636, 344 + i * 17);
    g.moveTo(524 + i * 21, 338);
    g.lineTo(520 + i * 22, 432);
    g.stroke();
  }
  g.strokeStyle = '#ff5a36';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(545, 426);
  g.lineTo(545, 384);
  g.lineTo(588, 380);
  g.lineTo(590, 352);
  g.stroke();
  // the driver's dials and rows of switches
  g.fillStyle = '#0e0f10';
  g.fillRect(640, 336, 384, 98);
  for (const [x, r, a] of [
    [690, 36, 3.6],
    [774, 36, 4.3],
    [840, 21, 5.0],
    [890, 21, 4.0],
  ]) {
    g.strokeStyle = '#d8dad8';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, 384, r, 2.35, 7.06);
    g.stroke();
    g.strokeStyle = '#ff4a2a';
    g.beginPath();
    g.moveTo(x, 384);
    g.lineTo(x + Math.cos(a) * r * 0.8, 384 + Math.sin(a) * r * 0.8);
    g.stroke();
  }
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i % 5 === 1 ? '#c8281c' : i % 5 === 3 ? '#e8a01c' : '#4a4e52';
    g.fillRect(922 + (i % 5) * 19, 352 + (i > 4 ? 40 : 0), 14, 26);
  }
  gold('PALMORA', 768, 474, 480, 62, 8);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 8;
  return (FE_mat = new THREE.MeshStandardMaterial({
    map: t,
    vertexColors: true,
    transparent: true,
    roughness: 0.42,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
}
// one piece of that picture, w by h, on the plane m (n across and k up: the picture that many times over)
const FE_V = new V3();
function FE_dec(D, rect, w, h, m, n = 1, k = 1, flip) {
  const at = (x, y) => FE_V.set(x, y, 0).applyMatrix4(m).toArray(),
    nn = FE_V.set(0, 0, 1).transformDirection(m).toArray(),
    [u0, v0, u1, v1] = flip ? [rect[2], rect[1], rect[0], rect[3]] : rect;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < k; j++) {
      const a = -w / 2 + (w * i) / n,
        b = a + w / n,
        c = -h / 2 + (h * j) / k,
        d = c + h / k;
      CAR_quad(D, [at(a, c), at(b, c), at(b, d), at(a, d)], [nn, nn, nn, nn], 0xffffff, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]); // prettier-ignore
    }
}

/* ---- small parts: on Low all of them are still there, but cut plainer (square corners, fewer sides) ---- */
let FE_lite = false;
const FE_pipe = (B, hex, pts, r, o = {}) =>
    BK_pipe(B, hex, pts, r, FE_lite ? { ...o, n: Math.min(o.n || 10, (Array.isArray(r) ? r[0] : r) > 0.03 ? 6 : 4), sub: Math.min(o.sub || 4, 2) } : o), // prettier-ignore
  FE_box = (B, hex, sx, sy, sz, r, x, y, z, rx, ry, rz) =>
    FE_lite
      ? VH_box(B, hex, sx, sy, sz, x, y, z, rx, ry, rz)
      : BK_box(B, hex, sx, sy, sz, r, x, y, z, rx, ry, rz),
  FE_bar = (B, hex, sx, sy, sz, x, y, z, rx, ry, rz, c) =>
    FE_lite
      ? VH_box(B, hex, sx, sy, sz, x, y, z, rx, ry, rz)
      : ARM_box(B, hex, sx, sy, sz, x, y, z, rx, ry, rz, c),
  FE_turn = (B, hex, pts, m, n = 18) => BK_turn(B, hex, pts, m, FE_lite ? Math.max(6, Math.round(n * 0.6)) : n), // prettier-ignore
  FE_boss = (B, hex, r, x0, x1, y, z, n = 18, bev) => BK_boss(B, hex, r, x0, x1, y, z, FE_lite ? Math.min(n, 7) : n, bev); // prettier-ignore

/* ---- sheet work ---- */
// a rounded rectangle, as [z, y] points
function FE_rr(z0, y0, z1, y1, r) {
  if (!BK_LV) return [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]; // prettier-ignore
  const o = [],
    n = BK_LV > 1 ? 4 : 2;
  for (const [cz, cy, a] of [
    [z1 - r, y0 + r, -Math.PI / 2],
    [z1 - r, y1 - r, 0],
    [z0 + r, y1 - r, Math.PI / 2],
    [z0 + r, y0 + r, Math.PI],
  ])
    for (let i = 0; i <= n; i++) {
      const f = a + (i / n) * (Math.PI / 2);
      o.push([cz + Math.cos(f) * r, cy + Math.sin(f) * r]);
    }
  return o;
}
const FE_hue = (bands, y) => (typeof bands === 'number' ? bands : bands.find((b) => y < b[0])[1]);
/* a flat side standing along the vehicle: its outline and the holes in it as [z, y], from its face at x0 in to x1,
   painted in bands by height (or one colour); inner: the colour of its back */
function FE_panel(B, out, holes, x0, x1, bands, inner) {
  const s = Math.sign(x0 - x1) || 1,
    V = [out, ...holes].flat(),
    v2 = (l) => l.map((p) => new THREE.Vector2(p[0], p[1])),
    put = (P, x, n, hex) => CAR_quad(B, P.map(([z, y]) => [x, y, z]), P.map(() => [n, 0, 0]), hex), // prettier-ignore
    B2 = typeof bands === 'number' ? [[99, bands]] : bands;
  for (const f of THREE.ShapeUtils.triangulateShape(v2(out), holes.map(v2))) {
    const T = f.map((i) => V[i]);
    if (inner !== undefined) put([T[0], T[1], T[2], T[2]], x1, -s, inner);
    let lo = -9;
    for (const [hi, hex] of B2) {
      let P = T;
      for (const [y, q] of [
        [lo, 1],
        [hi, -1],
      ]) {
        const Q = [];
        P.forEach((a, i) => {
          const b = P[(i + 1) % P.length],
            da = (a[1] - y) * q,
            db = (b[1] - y) * q;
          if (da >= 0) Q.push(a);
          if (da * db < 0) Q.push([lerp(a[0], b[0], da / (da - db)), lerp(a[1], b[1], da / (da - db))]);
        });
        P = Q;
      }
      for (let j = 1; j + 1 < P.length; j += 2) put([P[0], P[j], P[j + 1], P[Math.min(j + 2, P.length - 1)]], x0, s, hex); // prettier-ignore
      lo = hi;
    }
  }
  // its edges, all round and in the holes
  [out, ...holes].forEach((l, k) => {
    const A = l.reduce((a, p, i) => a + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0),
      q = (A > 0 ? 1 : -1) * (k ? -1 : 1);
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-5) return;
      const n = [0, (-(b[0] - a[0]) / L) * q, ((b[1] - a[1]) / L) * q];
      const cut = B2.map((e) => (e[0] - a[1]) / (b[1] - a[1] || 1e-9)).filter((t) => t > 0.001 && t < 0.999);
      const T = [0, ...cut.sort((c, d) => c - d), 1];
      for (let j = 0; j + 1 < T.length; j++) {
        const p = [T[j], T[j + 1]].map((t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
        CAR_quad(B, [[x0, p[0][1], p[0][0]], [x0, p[1][1], p[1][0]], [x1, p[1][1], p[1][0]], [x1, p[0][1], p[0][0]]], [n, n, n, n], FE_hue(B2, (p[0][1] + p[1][1]) / 2)); // prettier-ignore
      }
    });
  });
}
// the shape [x, z] standing from y0 to y1, its edges bevelled
const FE_slab = (B, hex, pts, y0, y1, c = 0.01) =>
  ARM_plate(B, hex, pts.map(([x, z]) => [z, -x]), y0, y1, c, ARM_m(0, 0, 0, 0, 0, Math.PI / 2)); // prettier-ignore
/* the front of the cab in plan, from the door round the corner to the middle; above the waist it leans back.
   s: how far in from the skin */
const FE_FRONT = (() => {
  const o = [[1.25, 4.08]];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2) * 0.955;
    o.push([1.07 + Math.cos(a) * 0.18, 4.115 + Math.sin(a) * 0.18]);
  }
  o.push([0.8, 4.312], [0.53, 4.327], [0.27, 4.337], [0, 4.34]);
  return o;
})();
const FE_lean = (y) => Math.max(0, y - 1.9) * 0.1;
function FE_nose(i, y, s = 0) {
  const a = FE_FRONT[Math.max(0, i - 1)],
    b = FE_FRONT[Math.min(FE_FRONT.length - 1, i + 1)],
    p = FE_FRONT[i],
    L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = i === FE_FRONT.length - 1 ? [0, 1] : i ? [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] : [1, 0];
  return { p: [p[0] - n[0] * s, y, p[1] - n[1] * s - FE_lean(y)], n: [n[0], 0, n[1]] };
}
// a stretch of the front, points i0 to i1, from y0 up to y1
function FE_wall(B, hex, i0, i1, y0, y1, s = 0) {
  const back = s > 0.03;
  for (let i = i0; i < i1; i++) {
    const q = [FE_nose(i, y0, s), FE_nose(i + 1, y0, s), FE_nose(i + 1, y1, s), FE_nose(i, y1, s)];
    CAR_quad(B, q.map((e) => e.p), q.map((e) => (back ? e.n.map((k) => -k) : e.n)), hex); // prettier-ignore
  }
}
// round a wheel: the bright rolled edge of the arch and the dark well inside it
function FE_arch(B, zc, y0) {
  const a0 = Math.asin((y0 - FT_R) / FE_ARCH),
    n = BK_LV > 1 ? 20 : BK_LV ? 12 : 8,
    at = (r, i) => {
      const a = a0 + (i / n) * (Math.PI - 2 * a0);
      return [FT_R + Math.sin(a) * r, zc + Math.cos(a) * r, Math.sin(a), Math.cos(a)];
    };
  CAR_as(B, FE_K.matt);
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(FE_ARCH - 0.004, i), at(FE_ARCH - 0.004, i + 1)],
      m = [0, -a[2], -a[3]],
      o = [0, -b[2], -b[3]];
    CAR_quad(B, [[1.24, a[0], a[1]], [1.24, b[0], b[1]], [0.62, b[0], b[1]], [0.62, a[0], a[1]]], [m, o, o, m], 0x0b0c0d); // prettier-ignore
  }
  if (!BK_LV) return;
  CAR_as(B, FE_K.polish);
  const R = [
    [1.244, 0.0],
    [1.285, 0.004],
    [1.292, 0.018],
    [1.288, 0.07],
    [1.262, 0.082],
    [1.244, 0.084],
  ];
  for (let i = 0; i < n; i++)
    for (let j = 0; j + 1 < R.length; j++) {
      const c = [at(FE_ARCH + R[j][1] - 0.012, i), at(FE_ARCH + R[j][1] - 0.012, i + 1), at(FE_ARCH + R[j + 1][1] - 0.012, i + 1), at(FE_ARCH + R[j + 1][1] - 0.012, i)], // prettier-ignore
        dx = R[j + 1][0] - R[j][0],
        dr = R[j + 1][1] - R[j][1],
        l = Math.hypot(dx, dr),
        nm = (p) => [dr / l, (-dx / l) * p[2], (-dx / l) * p[3]];
      CAR_quad(B, c.map((p, k) => [R[k < 2 ? j : j + 1][0], p[0], p[1]]), c.map(nm), FE_C.chrome); // prettier-ignore
    }
}
// a roller shutter in its opening, z0 to z1 and y0 to y1 (side: on the side of the body, else across the back)
function FE_shutter(B, z0, z1, y0, y1, at, back) {
  const p = (z, y, d) => (back ? [z, y, at - d] : [at + d, y, z]),
    nf = back ? [0, 0, -1] : [1, 0, 0],
    pitch = BK_LV > 1 ? 0.046 : BK_LV ? 0.09 : y1 - y0,
    n = Math.round((y1 - y0) / pitch),
    h = (y1 - y0) / n;
  CAR_as(B, FE_K.brush);
  for (let i = 0; i < n; i++) {
    const y = y0 + i * h,
      m = y + h * 0.86,
      up = back ? [0, 0.35, -0.94] : [0.94, 0.35, 0],
      dn = back ? [0, -0.35, -0.94] : [0.94, -0.35, 0];
    CAR_quad(B, [p(z0, y, 0), p(z1, y, 0), p(z1, m, 0), p(z0, m, 0)], [dn, dn, up, up], FE_C.alu);
    if (BK_LV) CAR_quad(B, [p(z0, m, 0), p(z1, m, 0), p(z1, y + h, -0.008), p(z0, y + h, -0.008)], [nf, nf, nf, nf], 0x5c6165); // prettier-ignore
  }
  if (!BK_LV) return;
  // its channels, and the bar across the bottom that lifts it
  const bar = (a, b, r, hex) => FE_pipe(B, hex, [a, b], r, { n: 6, sub: 1, straight: true });
  for (const z of [z0 + 0.012, z1 - 0.012]) VH_box(B, FE_C.alu2, back ? 0.03 : 0.024, y1 - y0, back ? 0.024 : 0.03, ...p(z, (y0 + y1) / 2, 0.006)); // prettier-ignore
  CAR_as(B, FE_K.polish);
  bar(p(z0 + 0.1, y0 + 0.07, 0.022), p(z1 - 0.1, y0 + 0.07, 0.022), 0.012, FE_C.chrome);
  for (const z of [z0 + 0.13, z1 - 0.13]) VH_box(B, FE_C.chrome, 0.03, 0.03, 0.03, ...p(z, y0 + 0.07, 0.008));
}
// a D-ring latch in its round dish
function FE_latch(B, y, z) {
  if (!BK_LV) return;
  CAR_as(B, FE_K.polish);
  FE_boss(B, FE_C.chrome, 0.05, 1.249, 1.256, y, z, 16, 0.003);
  CAR_as(B, FE_K.matt);
  FE_boss(B, FE_C.dark, 0.036, 1.25, 1.2575, y, z, 14, 0.001);
  CAR_as(B, FE_K.polish);
  FE_pipe(B, FE_C.chrome, [[1.262, y + 0.016, z - 0.026], [1.27, y - 0.02, z - 0.022], [1.27, y - 0.02, z + 0.022], [1.262, y + 0.016, z + 0.026]], 0.005, { n: 5, sub: 2 }); // prettier-ignore
  FE_pipe(B, FE_C.chrome, [[1.262, y + 0.016, z - 0.028], [1.262, y + 0.016, z + 0.028]], 0.006, { n: 5, sub: 1, straight: true }); // prettier-ignore
}

/* ---- the wheels: polished discs on black tyres; the pair behind has the deep dish of twin tyres ---- */
function FE_wheel(q, rear) {
  const B = CAR_kit(),
    as = (k) => CAR_as(B, FE_K[k]),
    A = BK_ax([0, 0, 0]),
    n = q > 1 ? 36 : q ? 24 : 14,
    tyre = (c) => {
      as('rubber');
      const g = q > 1 ? [-0.075, -0.026, 0.026, 0.075].flatMap((x) => [[x - 0.007, 0.52], [x - 0.006, 0.507], [x + 0.006, 0.507], [x + 0.007, 0.52]]) : []; // prettier-ignore
      FE_turn(B, 0x131415, [[-0.125, 0.292], [-0.152, 0.35], [-0.16, 0.43], [-0.15, 0.495], [-0.125, 0.519], ...g, [0.125, 0.519], [0.15, 0.495], [0.16, 0.43], [0.152, 0.35], [0.125, 0.292]].map(([x, r]) => [x + c, r]), A, n); // prettier-ignore
    },
    c = rear ? 0.17 : 0;
  tyre(c);
  if (rear) tyre(-0.17);
  as('matt');
  FE_turn(B, 0x17181a, [[-0.1 + (rear ? -0.17 : 0), 0], [-0.1 + (rear ? -0.17 : 0), 0.26], [-0.125 + (rear ? -0.17 : 0), 0.293]], A, q ? 18 : 10); // prettier-ignore
  as('polish');
  const disc = rear
    ? [[c + 0.125, 0.3], [c + 0.14, 0.296], [c + 0.138, 0.284], [c + 0.03, 0.268], [c - 0.1, 0.258], [c - 0.115, 0.2], [c - 0.115, 0.13]] // prettier-ignore
    : [[0.125, 0.3], [0.14, 0.296], [0.138, 0.284], [0.075, 0.268], [0.06, 0.225], [0.1, 0.18], [0.106, 0.13]]; // prettier-ignore
  FE_turn(B, 0xd3d6d9, disc, A, n);
  as('chrome');
  const h0 = rear ? c - 0.115 : 0.106;
  FE_turn(B, FE_C.chrome, rear ? [[h0, 0.125], [c + 0.06, 0.118], [c + 0.09, 0.09], [c + 0.096, 0]] : [[h0, 0.115], [0.165, 0.108], [0.188, 0.08], [0.195, 0]], A, q ? 18 : 8); // prettier-ignore
  if (q) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      as('matt');
      FE_boss(B, 0x08090a, 0.027, h0 - (rear ? 0.012 : 0.07), h0 + (rear ? 0.0035 : -0.018), Math.cos(a) * (rear ? 0.222 : 0.212), Math.sin(a) * (rear ? 0.222 : 0.212), q > 1 ? 10 : 7, 0.001); // prettier-ignore
      as('chrome');
      FE_boss(B, 0xd8dadd, 0.0155, h0 - 0.01, h0 + 0.032, Math.cos(a + 0.31) * 0.152, Math.sin(a + 0.31) * 0.152, 6, 0.005); // prettier-ignore
    }
  }
  return CAR_bake(B);
}

/* ---- the cab ---- */
const FE_CAB = {
  seat: { x: 0.64, y: 1.2, z: 3.34 },
  hold: [1.59, 1.97, 3.64],
  wheelAt: [0.64, 1.97, 3.64],
  drv: new Map(),
  floor: 1.14,
  fire: 4.14,
};
const FE_DR = [3.28, 4.08, 0.64, 2.78]; // the front door's opening: z from and to, y from and to
function FE_cab(B, GL, D, q) {
  const C = FE_C,
    PI = Math.PI,
    as = (k) => CAR_as(B, FE_K[k]),
    N = FE_FRONT.length - 1,
    [dz0, dz1, dy0, dy1] = FE_DR,
    side = (s, x, y, z) => ARM_m(s * x, y, z, 0, (s * PI) / 2, 0);
  /* the shell */
  CAR_both(B, () => {
    as('gloss');
    // the corner and the front below the glass, the stripe coming round to the lamps
    FE_wall(B, C.red, 0, N, 0.74, 1.18);
    FE_wall(B, C.white, 0, 7, 1.18, 1.33);
    FE_wall(B, C.red, 7, N, 1.18, 1.33);
    FE_wall(B, C.red, 0, N, 1.33, 1.86);
    FE_wall(B, C.gold, 0, N, 1.86, 1.875);
    FE_wall(B, C.white, 0, N, 1.875, 1.93);
    // the pillar by the door, the band over the windscreen
    FE_wall(B, C.white, 0, 3, 1.93, 2.74);
    FE_wall(B, C.white, 0, N, 2.74, FE_TOP);
    // over the doors, behind the crew door, and the piece over the wheel with its window
    FE_panel(B, [[1.06, dy1], [dz1, dy1], [dz1, FE_TOP], [1.06, FE_TOP]], [], FE_X, 1.17, C.white, C.lite); // prettier-ignore
    FE_panel(B, [[1.06, dy0], [1.14, dy0], [1.14, dy1], [1.06, dy1]], [], FE_X, 1.17, FE_BANDS, C.lite); // prettier-ignore
    const zc = FT_AX[0],
      a0 = Math.asin((dy0 - FT_R) / FE_ARCH),
      n = BK_LV > 1 ? 18 : BK_LV ? 10 : 6,
      arc = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (i / n) * (PI - 2 * a0);
      arc.push([zc + Math.cos(a) * FE_ARCH, FT_R + Math.sin(a) * FE_ARCH]);
    }
    const win = FE_rr(2.2, 2.03, 2.86, 2.64, 0.07);
    FE_panel(B, [[1.98, dy1], [1.98, dy0], ...arc.reverse(), [dz0, dy0], [dz0, dy1]], [win], FE_X, 1.17, FE_BANDS, C.lite); // prettier-ignore
    // the crew door (shut), hung from its front edge
    const crew = FE_rr(1.23, 2.03, 1.89, 2.64, 0.07);
    FE_panel(B, FE_rr(1.147, dy0 + 0.006, 1.973, dy1 - 0.006, 0.025), [crew], FE_X, 1.2, FE_BANDS, C.lite);
    as('matt');
    for (const [z, y, h, w] of [[1.143, 1.71, 2.14, 0.04], [1.977, 1.71, 2.14, 0.04]]) VH_box(B, 0x050505, 0.03, h, w, 1.215, y, z); // prettier-ignore
    VH_box(B, 0x050505, 0.03, 0.03, 0.86, 1.215, dy1, 1.56);
    // the glass and its rubbers
    for (const [w, z0, z1] of [
      [win, 2.2, 2.86],
      [crew, 1.23, 1.89],
    ]) {
      FE_panel(GL, w, [], 1.228, 1.222, 0xffffff, 0xffffff);
      if (!q) continue;
      as('rubber');
      FE_pipe(B, C.black, [...w, w[0]].map(([z, y]) => [1.252, y, z]), 0.0125, { n: 5, sub: 1, straight: true }); // prettier-ignore
      as('polish');
      VH_box(B, C.chrome, 0.012, 0.58, 0.014, 1.232, 2.335, (z0 + z1) / 2);
    }
    if (q) {
      as('polish');
      // a long upright rail between the doors, as they climb up by it, and another behind the crew door
      for (const [z, y0, y1] of [
        [3.17, 1.42, 1.98],
        [1.1, 1.35, 1.95],
      ]) {
        FE_pipe(B, C.chrome, [[1.25, y0, z], [1.31, y0 + 0.02, z], [1.31, y1 - 0.02, z], [1.25, y1, z]], 0.014, { n: 7, sub: 4 }); // prettier-ignore
        for (const y of [y0, y1]) FE_boss(B, C.chrome, 0.03, 1.248, 1.262, y, z, 10, 0.004);
      }
      // the crew door's paddle handle, and the hinge down its front edge
      VH_box(B, C.chrome, 0.012, 0.13, 0.11, 1.254, 1.55, 1.27);
      FE_pipe(
        B,
        C.alu,
        [
          [1.254, 0.72, 1.985],
          [1.254, 2.7, 1.985],
        ],
        0.009,
        { n: 5, sub: 1, straight: true },
      );
      as('matt');
      VH_box(B, C.black, 0.01, 0.09, 0.075, 1.2585, 1.555, 1.27);
      // a warning lamp over the wheel, the radiator's louvres behind it
      as('polish');
      FE_box(B, C.chrome, 0.03, 0.12, 0.2, 0.012, 1.26, 1.62, 2.14);
      as('lens');
      FE_box(B, 0xb3161a, 0.02, 0.085, 0.165, 0.008, 1.272, 1.62, 2.14);
      as('matt');
      VH_box(B, C.black, 0.01, 0.2, 0.26, 1.252, 1.5, 2.42);
      as('polish');
      for (let k = 0; k < 7; k++)
        VH_box(B, C.alu, 0.016, 0.01, 0.26, 1.256, 1.42 + k * 0.027, 2.42, 0, 0, 0.5);
    }
    FE_arch(B, zc, dy0);
    // inside the skin: the corner, the band over the glass
    as('matt');
    FE_wall(B, C.grey, 0, N, 1.0, 1.93, 0.05);
    FE_wall(B, C.lite, 0, 3, 1.93, 2.74, 0.05);
    FE_wall(B, C.lite, 0, N, 2.74, FE_TOP, 0.05);
    // the windscreen, a pane each side, wrapped round the corner
    for (let i = 3; i < N; i++) {
      const a = [FE_nose(i, 1.925, 0.008), FE_nose(i + 1, 1.925, 0.008), FE_nose(i + 1, 2.745, 0.008), FE_nose(i, 2.745, 0.008)]; // prettier-ignore
      CAR_quad(GL, a.map((e) => e.p), a.map((e) => e.n), 0xffffff); // prettier-ignore
    }
    if (q) {
      as('rubber');
      const ring = [];
      for (let i = 3; i <= N; i++) ring.push(FE_nose(i, 1.93).p);
      for (let i = N; i >= 3; i--) ring.push(FE_nose(i, 2.74).p);
      ring.push(ring[0]);
      FE_pipe(B, C.black, ring, 0.015, { n: 5, sub: 1, straight: true });
      VH_box(B, C.black, 0.03, 0.82, 0.02, 0.015, 2.335, 4.302, -0.1);
      // the wiper: two arms side by side and a long blade
      as('matt');
      FE_boss(B, C.black, 0.028, 0.42, 0.47, 1.83, 4.345, 10);
      FE_pipe(
        B,
        C.black,
        [
          [0.44, 1.83, 4.365],
          [0.5, 1.95, 4.37],
          [0.6, 2.33, 4.325],
        ],
        0.008,
        { n: 5, sub: 2 },
      );
      FE_pipe(
        B,
        C.black,
        [
          [0.49, 1.83, 4.36],
          [0.55, 1.95, 4.365],
          [0.63, 2.3, 4.325],
        ],
        0.006,
        { n: 5, sub: 2 },
      );
      FE_pipe(
        B,
        C.black,
        [
          [0.55, 1.98, 4.345],
          [0.62, 2.33, 4.312],
          [0.69, 2.68, 4.27],
        ],
        0.009,
        { n: 5, sub: 2 },
      );
    }
  });
  /* the roof, rolled over at its edges, and flat on top */
  as('gloss');
  const plan = (d) => [
      ...FE_FRONT.map((_, i) => FE_nose(FE_FRONT.length - 1 - i, FE_TOP, d).p),
      [FE_X - d, 0, 3.2],
      [FE_X - d, 0, 2.4],
      [FE_X - d, 0, 1.6],
      [FE_X - d, 0, 1.16],
      [FE_X - 0.04 - d * 0.7, 0, 1.08 + d * 0.5],
      [FE_X - 0.12 - d * 0.7, 0, 1.05 + d],
      [0.6, 0, 1.05 + d],
      [0, 0, 1.05 + d],
    ],
    lv = [[0, 0], [0.004, 0.035], [0.022, 0.07], [0.055, 0.094], [0.1, 0.106]]; // prettier-ignore
  CAR_both(B, () => {
    const R = lv.map(([d, h]) => plan(d).map((p) => [Math.max(0, p[0]), FE_TOP + h, p[2]]));
    BK_sheet(B, C.white, R, { nu: q ? 6 : 3, nv: q > 1 ? 40 : 19, out: (p) => [p[0], (p[1] - FE_TOP) * 14, (p[2] - 2.7) * 0.8] }); // prettier-ignore
    FE_slab(B, C.white, [...plan(0.1).map((p) => [Math.max(0, p[0]), p[2]])], FE_TOP + 0.03, FE_TOP + 0.1062, 0); // prettier-ignore
    // the rain gutter over the doors
    as('polish');
    if (q) VH_box(B, C.alu, 0.02, 0.014, 2.96, 1.258, 2.825, 2.58);
  });
  as('matt');
  VH_box(B, C.lite, 2.4, 0.03, 3.1, 0, 2.86, 2.62); // (its lining)
  // the back of the cab
  as('gloss');
  VH_box(B, C.red, 2.44, 0.98, 0.05, 0, 1.37, 1.075);
  VH_box(B, C.white, 2.44, 1.02, 0.05, 0, 2.37, 1.075);
  /* on the roof: tread plate, the light bar's frame (its lamps are in tank.js), five marker lamps, two aerials */
  as('brush');
  FE_bar(B, C.alu, 1.5, 0.05, 1.7, 0, 2.995, 2.35, 0, 0, 0, 0.012);
  FE_dec(D, FE_UV.plate, 1.46, 1.66, ARM_m(0, 3.022, 2.35, -PI / 2), 3, 3);
  as('matt');
  FE_bar(B, C.black, 2.06, 0.05, 0.34, 0, 3.075, 3.85, 0, 0, 0, 0.012);
  if (q) {
    as('polish');
    for (const x of [-0.78, 0.78]) FE_bar(B, C.alu, 0.07, 0.07, 0.24, x, 3.015, 3.85, 0, 0, 0, 0.01);
    for (const x of [-1.03, -0.52, -0.09, 0.09, 0.52, 1.03])
      VH_box(B, C.alu, 0.02, 0.15, 0.27, x, 3.17, 3.85);
    VH_box(B, C.alu2, 2.08, 0.02, 0.27, 0, 3.25, 3.85);
    as('lens');
    for (const x of [-1.0, -0.42, 0, 0.42, 1.0]) FE_box(B, C.amber, 0.11, 0.04, 0.05, 0.016, x, 2.955, 4.16 - Math.abs(x) * 0.05); // prettier-ignore
    as('matt');
    for (const [x, z] of [
      [-0.95, 1.6],
      [0.95, 1.35],
    ]) {
      FE_boss(B, C.black, 0.03, 0, 0.001, 0, 0, 6);
      FE_turn(
        B,
        C.black,
        [
          [0, 0.028],
          [0.04, 0.022],
          [0.06, 0.008],
          [0.62, 0.003],
        ],
        BK_ax([x, 2.97, z], [0, 1, 0]),
        7,
      );
    }
    // the cooler's low box
    as('gloss');
    FE_box(B, C.white, 0.8, 0.13, 0.62, 0.05, 0, 3.08, 1.55);
    as('matt');
    for (let k = 0; k < 5; k++) VH_box(B, C.dark, 0.6, 0.012, 0.012, 0, 3.05 + k * 0.022, 1.863);
  }
  /* the front: grille, lamps in their bright frames, lettering */
  const zf = 4.335;
  as('matt');
  VH_box(B, 0x070808, 0.86, 0.6, 0.03, 0, 1.24, zf);
  as('polish');
  for (const [y, h] of [[1.545, 0.035], [0.935, 0.035]]) FE_bar(B, C.chrome, 0.93, h, 0.06, 0, y, zf + 0.02, 0, 0, 0, 0.01); // prettier-ignore
  for (const s of [-1, 1]) FE_bar(B, C.chrome, 0.035, 0.64, 0.06, s * 0.45, 1.24, zf + 0.02, 0, 0, 0, 0.01);
  for (let k = 0; k < (q ? 8 : 4); k++) FE_bar(B, C.chrome, 0.87, 0.022, 0.03, 0, 0.995 + (k * 0.5) / (q ? 7 : 3), zf + 0.026, -0.35, 0, 0, 0.004); // prettier-ignore
  if (q) for (const x of [-0.22, 0, 0.22]) VH_box(B, C.alu, 0.016, 0.58, 0.02, x, 1.24, zf + 0.02);
  FE_dec(D, FE_UV.seven, 0.3, 0.42, ARM_m(0, 1.25, zf + 0.055));
  FE_dec(D, FE_UV.name, 1.0, 0.14, ARM_m(0, 1.7, 4.343));
  CAR_both(B, () => {
    as('polish');
    FE_box(B, C.chrome, 0.4, 0.2, 0.05, 0.02, 0.76, 1.0, 4.32);
    FE_box(B, C.chrome, 0.24, 0.42, 0.05, 0.02, 0.68, 1.43, 4.325);
    as('matt');
    VH_box(B, C.black, 0.36, 0.16, 0.02, 0.76, 1.0, 4.339);
    VH_box(B, C.black, 0.2, 0.38, 0.02, 0.68, 1.43, 4.343);
    as('lens');
    FE_box(B, 0xb3161a, 0.17, 0.16, 0.03, 0.012, 0.68, 1.525, 4.35);
    FE_box(B, C.amber, 0.17, 0.16, 0.03, 0.012, 0.68, 1.335, 4.35);
    FE_box(B, C.amber, 0.03, 0.06, 0.12, 0.01, 1.2, 1.0, 4.17);
  });
  /* the bumper, out in front: red with a tread-plate deck; the siren and the folded hose on it, horns below */
  as('gloss');
  const bump = (x, z0, z1, r) => [[-x, z0], [x, z0], [x, z1 - r], [x - r * 0.4, z1 - r * 0.3], [x - r, z1], [-x + r, z1], [-x + r * 0.4, z1 - r * 0.3], [-x, z1 - r]]; // prettier-ignore
  FE_slab(B, C.red, bump(1.24, 4.2, 4.74, 0.12), 0.56, 0.86, 0.018);
  as('polish');
  FE_slab(B, C.alu, bump(1.25, 4.3, 4.755, 0.12), 0.862, 0.884, 0.004);
  FE_dec(D, FE_UV.plate, 2.3, 0.38, ARM_m(0, 0.886, 4.53, -PI / 2), 6, 1);
  if (q) {
    // the siren: a finned drum and a flared, slotted mouth, on its bracket
    as('chrome');
    const S = BK_ax([0.72, 1.03, 4.46], [0, 0, 1]);
    FE_turn(B, C.chrome, [[-0.14, 0], [-0.13, 0.05], [-0.08, 0.085], [0.02, 0.09], [0.05, 0.095], [0.1, 0.125], [0.115, 0.132], [0.125, 0.125]], S, 22); // prettier-ignore
    as('matt');
    FE_turn(
      B,
      C.black,
      [
        [0.121, 0.126],
        [0.122, 0],
      ],
      S,
      22,
    );
    as('chrome');
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * PI * 2;
      FE_pipe(B, C.chrome, [[0.72 + Math.cos(a) * 0.03, 1.03 + Math.sin(a) * 0.03, 4.588], [0.72 + Math.cos(a) * 0.12, 1.03 + Math.sin(a) * 0.12, 4.588]], 0.007, { n: 5, sub: 1, straight: true }); // prettier-ignore
    }
    FE_boss(B, C.chrome, 0.02, 0.7, 0.74, 1.03, 4.592, 8);
    FE_box(B, C.chrome, 0.08, 0.08, 0.12, 0.015, 0.72, 0.92, 4.44);
    // the bell of an air horn each side of the middle, and the speakers' round grilles
    for (const x of [-0.34, 0.2]) {
      as('chrome');
      FE_turn(B, C.chrome, [[-0.05, 0.03], [0, 0.034], [0.03, 0.05], [0.045, 0.075], [0.05, 0.076], [0.046, 0.06], [0.0, 0.02]], BK_ax([x, 0.71, 4.72], [0, 0, 1]), 18); // prettier-ignore
    }
    for (const x of [-0.74, -0.93]) {
      as('polish');
      FE_turn(
        B,
        C.chrome,
        [
          [-0.02, 0.078],
          [0.022, 0.078],
          [0.026, 0.066],
        ],
        BK_ax([x, 0.71, 4.73], [0, 0, 1]),
        18,
      );
      as('matt');
      FE_turn(
        B,
        C.dark,
        [
          [0.02, 0.067],
          [0.021, 0],
        ],
        BK_ax([x, 0.71, 4.73], [0, 0, 1]),
        14,
      );
    }
    as('lens');
    for (const s of [-1, 1]) FE_box(B, 0xb3161a, 0.02, 0.08, 0.16, 0.008, s * 1.242, 0.71, 4.45);
    // hose folded in its tray, a strap over it
    as('cloth');
    for (let k = 0; k < 6; k++) FE_pipe(B, k % 2 ? 0xb9a878 : C.hose, [[-0.62, 0.93, 4.4 + k * 0.045], [-0.25, 0.955 + (k % 2) * 0.012, 4.4 + k * 0.045], [0.12, 0.93, 4.4 + k * 0.045]], 0.034, { n: 6, sub: 2, flat: 0.62 }); // prettier-ignore
    for (const x of [-0.45, -0.05]) FE_box(B, C.black, 0.05, 0.012, 0.32, 0.004, x, 0.985, 4.51);
    as('steel');
    for (const s of [-1, 1]) FE_pipe(B, C.dark, [[s * 0.52, 0.56, 4.6], [s * 0.52, 0.47, 4.66], [s * 0.52, 0.47, 4.74], [s * 0.52, 0.55, 4.72]], 0.02, { n: 7, sub: 3 }); // prettier-ignore
  }
  /* inside */
  as('rubber');
  FE_slab(
    B,
    0x2a2c2e,
    [
      [-0.98, 1.1],
      [0.98, 1.1],
      [0.98, 4.2],
      [-0.98, 4.2],
    ],
    1.06,
    1.14,
    0,
  );
  CAR_both(B, () => {
    // the well under the door: a step at the sill and another above it, tread plate, bright risers
    as('rubber');
    FE_slab(
      B,
      0x2a2c2e,
      [
        [0.97, 1.1],
        [1.2, 1.1],
        [1.2, 3.29],
        [0.97, 3.29],
      ],
      1.06,
      1.14,
      0,
    );
    as('brush');
    VH_box(B, C.alu, 0.02, 0.5, 0.8, 0.98, 0.88, 3.68);
    VH_box(B, C.alu2, 0.26, 0.52, 0.02, 1.1, 0.88, 3.285);
    VH_box(B, C.alu2, 0.26, 0.52, 0.02, 1.1, 0.88, 4.075);
    FE_bar(B, C.alu, 0.26, 0.03, 0.8, 1.115, 0.645, 3.68, 0, 0, 0, 0.005);
    FE_bar(B, C.alu, 0.13, 0.025, 0.78, 1.04, 0.9, 3.68, 0, 0, 0, 0.005);
    if (q) {
      as('polish');
      VH_box(B, C.chrome, 0.014, 0.03, 0.8, 0.984, 1.135, 3.68);
      // a rail to pull up by, on the pillar inside
      as('rubber');
      FE_pipe(B, 0x1a1b1c, [[1.17, 1.98, 4.03], [1.12, 2.02, 4.02], [1.11, 2.5, 3.98], [1.16, 2.56, 3.97]], 0.014, { n: 6, sub: 4 }); // prettier-ignore
    }
    /* the seats: driver and officer in front, two of the crew behind */
    as('leather');
    for (const [z, y] of [
      [3.3, 0],
      [1.5, -0.05],
    ]) {
      FE_box(B, 0x24272a, 0.54, 0.14, 0.52, 0.05, 0.64, 1.53 + y, z);
      FE_box(B, 0x24272a, 0.5, 0.68, 0.13, 0.05, 0.64, 1.95 + y, z - 0.31, -0.1);
      FE_box(B, 0x24272a, 0.3, 0.2, 0.1, 0.04, 0.64, 2.4 + y, z - 0.36, -0.06);
      if (!q) continue;
      as('matt');
      FE_box(B, C.black, 0.4, 0.3, 0.38, 0.04, 0.64, 1.3 + y / 2, z);
      as('cloth');
      // a red belt from the shoulder down
      FE_pipe(B, 0xa8161c, [[0.87, 2.28 + y, z - 0.27], [0.72, 1.98 + y, z - 0.21], [0.56, 1.7 + y, z - 0.16], [0.42, 1.6 + y, z - 0.1]], 0.024, { n: 5, sub: 3, flat: 0.2 }); // prettier-ignore
      as('leather');
    }
  });
  // between the front seats, the cover over the engine
  as('leather');
  FE_box(B, 0x303336, 0.56, 0.62, 1.75, 0.09, 0, 1.44, 3.0);
  // the dash across the front, a hood over the dials
  as('matt');
  ARM_plate(
    B,
    0x1d1f21,
    [
      [3.92, 1.52],
      [4.24, 1.42],
      [4.26, 1.9],
      [4.06, 1.93],
      [3.9, 1.82],
    ],
    -1.14,
    1.14,
    0.02,
  );
  if (q) {
    ARM_plate(
      B,
      0x17181a,
      [
        [3.86, 1.86],
        [3.88, 1.99],
        [4.08, 1.98],
        [4.08, 1.86],
      ],
      0.36,
      0.94,
      0.02,
    );
    FE_dec(D, FE_UV.dash, 0.52, 0.12, ARM_m(0.65, 1.925, 3.862, -0.15, PI, 0));
    // the wheel, nearly flat, on its column
    as('rubber');
    const [wx, wy, wz] = FE_CAB.wheelAt;
    ARM_helm(B, 0x101111, wx, wy, wz);
    for (const a of [0.52, 2.62, 4.71]) FE_pipe(B, 0x1c1d1e, [[wx, wy - 0.012, wz + 0.035], [wx + Math.cos(a) * 0.2, wy + Math.sin(a) * 0.2 * Math.cos(VH_WHEEL_TILT), wz + Math.sin(a) * 0.2 * Math.sin(VH_WHEEL_TILT)]], 0.009, { n: 5, sub: 1 }); // prettier-ignore
    FE_pipe(
      B,
      0x1c1d1e,
      [
        [wx, wy, wz + 0.02],
        [wx, wy - 0.16, wz + 0.36],
      ],
      0.028,
      { n: 8, sub: 1 },
    );
    // the pedals
    as('matt');
    for (const [x, w] of [
      [0.53, 0.07],
      [0.74, 0.09],
    ])
      FE_box(B, C.black, w, 0.16, 0.02, 0.006, x, 1.25, 4.02, 0.6);
    // the officer's computer on its arm, the radios and their microphones, the console overhead
    FE_box(B, C.black, 0.36, 0.25, 0.04, 0.012, -0.5, 1.98, 3.83, 0.2, -0.25);
    FE_dec(
      D,
      FE_UV.screen,
      0.32,
      0.21,
      ARM_m(-0.5, 1.98, 3.83, 0.2, PI - 0.25, 0).multiply(ARM_m(0, 0, 0.0225)),
    );
    FE_pipe(
      B,
      C.black,
      [
        [-0.5, 1.98, 3.86],
        [-0.46, 1.8, 3.98],
      ],
      0.022,
      { n: 6, sub: 1 },
    );
    for (const y of [1.79, 1.87]) FE_box(B, 0x26282a, 0.24, 0.065, 0.2, 0.008, 0, y, 3.75);
    FE_pipe(B, C.black, [[0.1, 1.79, 3.65], [0.16, 1.66, 3.6], [0.2, 1.72, 3.58], [0.2, 1.84, 3.62]], 0.006, { n: 5, sub: 4 }); // prettier-ignore
    FE_box(B, 0x26282a, 0.9, 0.09, 0.34, 0.02, 0, 2.79, 3.86);
    for (let k = 0; k < 8; k++) VH_box(B, k % 3 ? 0x54585b : 0xb3301f, 0.03, 0.012, 0.05, -0.35 + k * 0.1, 2.743, 3.86); // prettier-ignore
    // air bottles strapped behind the crew's seats, helmets on their hooks
    for (const x of [-0.64, 0.64]) {
      as('gloss');
      FE_turn(B, 0xd9b21e, [[0, 0], [0.02, 0.06], [0.05, 0.085], [0.44, 0.085], [0.49, 0.05], [0.52, 0.02], [0.56, 0.02]], BK_ax([x, 1.6, 1.17], [0, 1, 0]), 14); // prettier-ignore
      as('matt');
      FE_turn(B, x > 0 ? 0xb01a18 : 0x191a1b, [[0, 0.17], [0.012, 0.172], [0.02, 0.12], [0.09, 0.1], [0.13, 0.05], [0.135, 0]], BK_ax([x * 1.55, 2.5, 1.13], [0, 0, 1]), 14); // prettier-ignore
    }
  } else {
    // (from far off, dark inside is enough)
    VH_box(B, C.dark, 2.3, 0.7, 2.9, 0, 2.36, 2.62);
  }
  /* what is written on it */
  for (const s of [-1, 1]) {
    FE_dec(D, FE_UV.engine, 0.68, 0.125, side(s, 1.2525, 1.77, 1.56));
    FE_dec(D, FE_UV.seven, 0.22, 0.31, side(s, 1.2525, 1.535, 1.6));
    FE_dec(D, FE_UV.name, 0.52, 0.075, side(s, 1.2525, 2.72, 2.53));
  }
}
/* the front door: made shut, on the left; hung from its front edge. Its mirror goes with it */
function FE_door(B, GL) {
  const C = FE_C,
    q = BK_LV,
    as = (k) => CAR_as(B, FE_K[k]),
    [z0, z1, y0, y1] = FE_DR,
    w = FE_rr(3.37, 2.02, 3.98, 2.65, 0.06);
  as('gloss');
  FE_panel(B, FE_rr(z0 + 0.006, y0 + 0.006, z1 - 0.006, y1 - 0.006, 0.025), [w], FE_X, 1.2, FE_BANDS, C.lite); // prettier-ignore
  FE_panel(GL, w, [], 1.228, 1.222, 0xffffff, 0xffffff);
  if (!q) return;
  as('rubber');
  FE_pipe(
    B,
    C.black,
    [...w, w[0]].map(([z, y]) => [1.252, y, z]),
    0.0125,
    { n: 5, sub: 1, straight: true },
  );
  // its seal, against the frame
  FE_pipe(B, C.black, [[1.196, y0 + 0.04, z0 + 0.03], [1.196, y1 - 0.03, z0 + 0.03], [1.196, y1 - 0.03, z1 - 0.03], [1.196, y0 + 0.04, z1 - 0.03], [1.196, y0 + 0.04, z0 + 0.03]], 0.011, { n: 5, sub: 1, straight: true }); // prettier-ignore
  as('polish');
  FE_pipe(B, C.alu, [[1.254, 0.72, z1 - 0.002], [1.254, 2.7, z1 - 0.002]], 0.009, { n: 6, sub: 1, straight: true }); // prettier-ignore
  VH_box(B, C.chrome, 0.012, 0.13, 0.11, 1.254, 1.45, 3.4);
  as('matt');
  VH_box(B, C.black, 0.01, 0.09, 0.075, 1.2585, 1.455, 3.4);
  // the lining, its armrest and pull, the strap that stops it, the window's winder
  FE_box(B, 0x2b2e31, 0.03, 1.18, 0.7, 0.012, 1.19, 1.36, 3.68);
  FE_box(B, 0x1c1e20, 0.07, 0.07, 0.42, 0.025, 1.155, 1.6, 3.72);
  FE_pipe(B, 0xd0a91c, [[1.18, 1.5, 3.42], [1.13, 1.52, 3.42], [1.13, 1.86, 3.42], [1.18, 1.88, 3.42]], 0.013, { n: 6, sub: 3 }); // prettier-ignore
  FE_box(B, 0x1a1b1d, 0.03, 0.24, 0.5, 0.015, 1.165, 1.0, 3.66);
  as('polish');
  FE_boss(B, C.chrome, 0.02, 1.18, 1.155, 1.75, 3.62, 9);
  FE_pipe(
    B,
    C.chrome,
    [
      [1.157, 1.75, 3.62],
      [1.15, 1.68, 3.66],
    ],
    0.007,
    { n: 5, sub: 1 },
  );
  // the mirror: two arms and a tall bright head, a round one under it
  FE_pipe(
    B,
    C.chrome,
    [
      [1.25, 2.72, 4.02],
      [1.4, 2.74, 4.1],
      [1.5, 2.7, 4.13],
    ],
    0.011,
    { n: 6, sub: 3 },
  );
  FE_pipe(
    B,
    C.chrome,
    [
      [1.25, 2.0, 4.02],
      [1.4, 1.99, 4.1],
      [1.5, 2.05, 4.13],
    ],
    0.011,
    { n: 6, sub: 3 },
  );
  FE_box(B, C.chrome, 0.19, 0.42, 0.075, 0.03, 1.5, 2.47, 4.13);
  FE_box(B, C.chrome, 0.17, 0.17, 0.07, 0.03, 1.5, 2.15, 4.13);
  as('chrome');
  VH_box(B, 0x9fb0bb, 0.16, 0.385, 0.004, 1.5, 2.47, 4.091);
  VH_box(B, 0x9fb0bb, 0.14, 0.14, 0.004, 1.5, 2.15, 4.093);
}

/* ---- behind the cab ---- */
const FE_BZ = [-4.3, 0.18]; // the body, from the back to the pump house
function FE_body(B, D, q) {
  const C = FE_C,
    PI = Math.PI,
    as = (k) => CAR_as(B, FE_K[k]),
    side = (s, x, y, z) => ARM_m(s * x, y, z, 0, (s * PI) / 2, 0),
    up = (x, y, z) => ARM_m(x, y, z, -PI / 2);
  /* underneath: the rails, axles and springs, the shaft, the engine, a tank each side, the silencer */
  as('matt');
  for (const s of [-1, 1]) ARM_plate(B, 0x17181a, [[-4.26, 0.68], [4.2, 0.68], [4.2, 0.92], [-4.26, 0.92]], s * 0.4, s * 0.48, 0.008); // prettier-ignore
  VH_box(B, 0x101112, 1.24, 0.5, 1.9, 0, 0.98, 2.75);
  VH_box(B, 0x0d0e0f, 1.24, 0.9, 4.4, 0, 1.36, -2.05);
  if (q) {
    for (const z of FT_AX) {
      FE_turn(B, 0x1b1c1e, z > 0 ? [[-0.86, 0.06], [-0.5, 0.055], [0.5, 0.055], [0.86, 0.06]] : [[-0.84, 0.075], [-0.28, 0.085], [-0.18, 0.18], [-0.07, 0.23], [0.07, 0.23], [0.18, 0.18], [0.28, 0.085], [0.84, 0.075]], BK_ax([0, FT_R, z]), 14); // prettier-ignore
      for (const s of [-1, 1]) FE_pipe(B, 0x202224, [[s * 0.58, 0.78, z - 0.62], [s * 0.58, 0.6, z], [s * 0.58, 0.78, z + 0.62]], 0.05, { n: 8, sub: 4 }); // prettier-ignore
    }
    FE_pipe(
      B,
      0x1b1c1e,
      [
        [0, 0.72, 1.8],
        [0, 0.58, -2.3],
      ],
      0.05,
      { n: 8, sub: 1 },
    );
    as('steel');
    FE_pipe(
      B,
      0x6a665f,
      [
        [-0.75, 0.62, 1.6],
        [-0.75, 0.62, 0.2],
      ],
      0.11,
      { n: 12, sub: 1 },
    );
    FE_pipe(B, 0x57534c, [[-0.75, 0.62, 0.2], [-0.8, 0.6, -0.4], [-1.1, 0.56, -1.1], [-1.24, 0.55, -1.25]], 0.05, { n: 9, sub: 4 }); // prettier-ignore
  }
  /* the pump house */
  as('matt');
  VH_box(B, 0x15161a, 2.3, 1.5, 0.76, 0, 1.44, 0.62);
  CAR_both(B, () => {
    as('brush');
    ARM_plate(
      B,
      C.alu,
      [
        [0.24, 0.8],
        [1.0, 0.8],
        [1.0, 2.2],
        [0.24, 2.2],
      ],
      1.15,
      1.2,
      0.008,
    );
    as('polish');
    for (const z of [0.225, 1.015]) FE_bar(B, C.chrome, 0.07, 1.44, 0.03, 1.19, 1.5, z, 0, 0, 0, 0.006);
    // the running board
    as('brush');
    FE_bar(B, C.alu, 0.34, 0.06, 0.86, 1.08, 0.62, 0.62, 0, 0, 0, 0.012);
    if (!q) return;
    /* the gauges' rings; rows of handles; the big capped intake, the outlets with theirs; drains along the foot */
    as('chrome');
    for (const [y, z, r] of [
      [1.99, 0.46, 0.1],
      [1.99, 0.72, 0.1],
      [1.76, 0.36, 0.052],
      [1.76, 0.5, 0.052],
      [1.76, 0.64, 0.052],
      [1.76, 0.78, 0.052],
      [1.76, 0.92, 0.052],
    ]) {
      // prettier-ignore
      FE_turn(B, C.chrome, [[0, r + 0.008], [0.022, r + 0.006], [0.024, r - 0.004]], BK_ax([1.2, y, z]), r > 0.08 ? 20 : 14); // prettier-ignore
    }
    for (let k = 0; k < 6; k++) {
      const z = 0.33 + k * 0.115;
      FE_pipe(
        B,
        C.chrome,
        [
          [1.2, 1.6, z],
          [1.25, 1.6, z],
        ],
        0.007,
        { n: 5, sub: 1 },
      );
      FE_pipe(B, k % 3 ? C.chrome : 0xb3161a, [[1.252, 1.6, z - 0.032], [1.252, 1.6, z + 0.032]], 0.01, { n: 6, sub: 1 }); // prettier-ignore
    }
    FE_turn(B, C.chrome, [[0, 0.135], [0.03, 0.135], [0.035, 0.115], [0.09, 0.115], [0.1, 0.122], [0.15, 0.122], [0.16, 0.11], [0.165, 0]], BK_ax([1.19, 1.08, 0.62]), 22); // prettier-ignore
    for (const s of [-1, 1]) FE_pipe(B, C.chrome, [[1.33, 1.08 + s * 0.1, 0.62], [1.345, 1.08 + s * 0.17, 0.62]], 0.014, { n: 6, sub: 1 }); // prettier-ignore
    for (const [z, h] of [
      [0.36, 0xb3161a],
      [0.88, 0x1f57ad],
    ]) {
      as('chrome');
      FE_turn(
        B,
        C.chrome,
        [
          [0, 0.075],
          [0.02, 0.075],
          [0.025, 0.05],
          [0.08, 0.048],
        ],
        BK_ax([1.19, 1.36, z]),
        14,
      );
      FE_turn(B, C.chrome, [[0, 0.048], [0.05, 0.05], [0.055, 0.062], [0.1, 0.062], [0.105, 0.05], [0.108, 0]], BK_ax([1.255, 1.37, z], [0.7, -0.75, 0]), 14); // prettier-ignore
      as('gloss');
      FE_boss(B, h, 0.02, 1.2, 1.206, 1.475, z, 10);
      // the chain that keeps the cap
      as('steel');
      FE_pipe(
        B,
        0x8b8f92,
        [
          [1.32, 1.3, z],
          [1.29, 1.2, z + 0.05],
          [1.21, 1.25, z + 0.09],
        ],
        0.005,
        { n: 4, sub: 3 },
      );
    }
    as('chrome');
    for (let k = 0; k < 5; k++) FE_boss(B, C.chrome, 0.018, 1.2, 1.23, 0.88, 0.36 + k * 0.13, 8);
    // the hood of the lamp over the panel
    as('polish');
    ARM_plate(
      B,
      C.alu,
      [
        [0.25, 2.18],
        [0.99, 2.18],
        [0.99, 2.215],
        [0.25, 2.215],
      ],
      1.18,
      1.27,
      0.006,
    );
  });
  for (const s of [-1, 1]) {
    FE_dec(D, FE_UV.plate, 0.84, 0.3, up(s * 1.08, 0.653, 0.62).multiply(ARM_m(0, 0, 0, 0, 0, PI / 2)), 3, 1);
    if (!q) continue;
    for (const z of [0.46, 0.72]) FE_dec(D, FE_UV.gauge, 0.194, 0.194, side(s, 1.213, 1.99, z));
    for (let k = 0; k < 5; k++) FE_dec(D, FE_UV.gauge2, 0.1, 0.1, side(s, 1.213, 1.76, 0.36 + k * 0.14));
    FE_dec(D, FE_UV.level, 0.06, 0.2, side(s, 1.203, 1.99, 0.91));
    FE_dec(D, FE_UV.level, 0.06, 0.2, side(s, 1.203, 1.99, 0.3));
    FE_dec(D, FE_UV.tags, 0.66, 0.055, side(s, 1.203, 1.535, 0.62));
  }
  /* over the pump: the hoses laid across, ready to pull off either side, under a tread-plate lid */
  as('brush');
  for (const z of [0.235, 0.62, 1.005]) FE_bar(B, C.alu, 2.38, 0.34, 0.025, 0, 2.38, z, 0, 0, 0, 0.005);
  FE_bar(B, C.alu, 2.42, 0.03, 0.82, 0, 2.57, 0.62, 0, 0, 0, 0.008);
  FE_dec(D, FE_UV.plate, 2.36, 0.76, up(0, 2.587, 0.62), 6, 2);
  as('cloth');
  if (q)
    for (let b = 0; b < 2; b++)
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 4; k++) {
          const z = 0.29 + b * 0.385 + k * 0.088,
            y = 2.25 + j * 0.075,
            x = 1.13 + ((j * 3 + k * 5 + b) % 3) * 0.018;
          FE_pipe(B, [[0xc9a227, 0xb8921c], [0xa52a22, 0x8f221b]][b][(j + k) % 2], [[-x, y, z], [x, y, z]], 0.043, { n: 7, sub: 1, straight: true, flat: 0.8 }); // prettier-ignore
        }
  else VH_box(B, 0x9a7a24, 2.3, 0.3, 0.7, 0, 2.38, 0.62);
  // the deck gun's riser
  as('gloss');
  FE_turn(B, C.red, [[0, 0.15], [0.03, 0.15], [0.05, 0.09], [0.34, 0.085]], BK_ax([0, 2.585, 0.62], [0, 1, 0]), q ? 16 : 8); // prettier-ignore
  /* the body: a frame round three lockers a side, two behind roller shutters and one over the wheel */
  const [b0, b1] = FE_BZ,
    zc = FT_AX[1],
    y0 = 0.64,
    y1 = 2.46;
  CAR_both(B, () => {
    as('gloss');
    const a0 = Math.asin((y0 - FT_R) / FE_ARCH),
      n = BK_LV > 1 ? 18 : BK_LV ? 10 : 6,
      arc = [];
    for (let i = 0; i <= n; i++) {
      const a = PI - a0 - (i / n) * (PI - 2 * a0);
      arc.push([zc + Math.cos(a) * FE_ARCH, FT_R + Math.sin(a) * FE_ARCH]);
    }
    const L1 = [-1.7, 0.08, 0.76, 2.36],
      L2 = [-4.18, -3.28, 0.76, 2.36],
      L3 = [-3.16, -1.82, 1.42, 2.36],
      hole = ([a, b, c, d]) => [[a, c], [b, c], [b, d], [a, d]]; // prettier-ignore
    FE_panel(B, [[b0, y0], ...arc, [b1, y0], [b1, y1], [b0, y1]], [hole(L1), hole(L2), hole(L3)], FE_X, 1.2, FE_LOW); // prettier-ignore
    FE_shutter(B, L1[0], L1[1], L1[2], L1[3], 1.222);
    FE_shutter(B, L2[0], L2[1], L2[2], L2[3], 1.222);
    // over the wheel: a painted lid, hinged along the top, with a latch at each end
    as('gloss');
    FE_panel(B, FE_rr(L3[0] + 0.008, L3[2] + 0.008, L3[1] - 0.008, L3[3] - 0.008, 0.02), [], FE_X, 1.21, C.red); // prettier-ignore
    as('matt');
    VH_box(B, 0x050505, 0.02, 0.98, 1.36, 1.2, 1.89, -2.49);
    FE_latch(B, 1.58, -2.95);
    FE_latch(B, 1.58, -2.03);
    if (q) {
      as('polish');
      FE_pipe(B, C.alu, [[1.254, 2.362, L3[0] + 0.05], [1.254, 2.362, L3[1] - 0.05]], 0.009, { n: 5, sub: 1, straight: true }); // prettier-ignore
      // a bright strip along the foot, red marker lamps, the rail along the top on its posts
      VH_box(B, C.alu, 0.012, 0.05, 1.86, 1.254, 0.665, -0.85);
      VH_box(B, C.alu, 0.012, 0.05, 1.1, 1.254, 0.665, -3.72);
      FE_pipe(B, C.chrome, [[1.19, 2.46, -4.1], [1.19, 2.62, -4.06], [1.19, 2.62, -2.1], [1.19, 2.62, -0.1], [1.19, 2.46, -0.06]], 0.017, { n: 7, sub: 3, straight: true }); // prettier-ignore
      for (const z of [-3.1, -2.1, -1.1]) FE_pipe(B, C.chrome, [[1.19, 2.46, z], [1.19, 2.62, z]], 0.013, { n: 6, sub: 1 }); // prettier-ignore
      as('lens');
      FE_box(B, 0xb3161a, 0.02, 0.07, 0.15, 0.008, 1.256, 2.41, -4.2);
      FE_box(B, C.amber, 0.02, 0.05, 0.1, 0.008, 1.256, 2.41, 0.09);
      // mud flaps
      as('rubber');
      VH_box(B, C.black, 0.56, 0.42, 0.012, 0.94, 0.5, -3.2);
    }
    FE_arch(B, zc, y0);
    if (q) {
      as('rubber');
      VH_box(B, C.black, 0.34, 0.42, 0.012, 1.05, 0.5, 1.93);
    }
  });
  // the deck, and the back
  as('brush');
  VH_box(B, C.alu2, 2.44, 0.03, b1 - b0, 0, y1 - 0.012, (b0 + b1) / 2);
  as('gloss');
  VH_box(B, C.red, 2.44, 0.66, 0.05, 0, 2.14, b0 + 0.027);
  VH_box(B, C.red, 2.44, 0.12, 0.05, 0, 0.7, b0 + 0.027);
  for (const s of [-1, 1]) VH_box(B, C.red, 0.72, 1.1, 0.05, s * 0.86, 1.3, b0 + 0.027);
  FE_shutter(B, -0.5, 0.5, 0.76, 1.82, b0 + 0.03, true);
  /* the ladder on its rack along the right side, two sections nested; a hard suction hose along the left */
  as('brush');
  for (const [y, w, l0, l1] of [
    [2.62, 0.62, -4.36, 0.1],
    [2.71, 0.5, -4.2, 0.1],
  ]) {
    for (const s of [-1, 1]) FE_bar(B, C.alu, 0.035, 0.075, l1 - l0, -0.76 + (s * w) / 2, y, (l0 + l1) / 2, 0, 0, 0, 0.008); // prettier-ignore
    for (let z = l0 + 0.15; z < l1; z += q ? 0.33 : 1.1)
      VH_cyl(B, C.alu, 0.015, 0.015, w, -0.76, y, z, 0, 0, PI / 2, 6);
  }
  for (const z of [-3.6, -1.9, -0.3]) VH_box(B, C.dark, 0.74, 0.12, 0.05, -0.76, 2.52, z);
  as('rubber');
  FE_pipe(
    B,
    0x17181a,
    [
      [0.98, 2.58, -3.9],
      [0.98, 2.58, -0.4],
    ],
    0.085,
    { n: 12, sub: 1 },
  );
  as('chrome');
  for (const z of [-4.02, -0.4]) FE_turn(B, C.chrome, [[0, 0], [0, 0.095], [0.12, 0.095], [0.12, 0]], BK_ax([0.98, 2.58, z], [0, 0, 1]), 14); // prettier-ignore
  /* the hose bed between them: bright boards either side, the hose laid in flat runs, its folds at the back */
  as('brush');
  for (const x of [-0.42, 0.84]) FE_bar(B, C.alu, 0.03, 0.36, 3.5, x, 2.6, -2.55, 0, 0, 0, 0.008);
  FE_bar(B, C.alu, 1.24, 0.36, 0.03, 0.21, 2.6, -0.81, 0, 0, 0, 0.008);
  as('cloth');
  const runs = q ? 9 : 1;
  for (let k = 0; k < runs; k++) {
    const x = -0.36 + ((k + 0.5) * 1.14) / runs;
    if (q)
      FE_pipe(B, k % 2 ? 0xbca873 : C.hose, [[x, 2.64, -4.24], [x + 0.012, 2.655, -3.1], [x - 0.012, 2.64, -1.9], [x, 2.65, -0.86]], 0.062, { n: 7, sub: 3, flat: 0.62 }); // prettier-ignore
    else VH_box(B, C.hose, 1.14, 0.2, 3.4, 0.21, 2.6, -2.54);
  }
  FE_dec(D, FE_UV.hose, 1.2, 0.2, ARM_m(0.21, 2.56, -4.302, 0, PI, 0), 1, 1);
  /* across the back: chevrons, the lamp stacks, rails to hold, folding steps, the tailboard */
  for (const s of [-1, 1]) {
    FE_dec(D, FE_UV.chev, 0.7, 1.08, ARM_m(s * 0.87, 1.3, b0 - 0.0005, 0, PI, 0), 1, 1, s > 0);
    as('matt');
    FE_box(B, C.black, 0.22, 0.66, 0.05, 0.02, s * 1.08, 1.34, b0 - 0.015);
    as('polish');
    FE_box(B, C.chrome, 0.24, 0.68, 0.03, 0.02, s * 1.08, 1.34, b0 - 0.008);
    as('lens');
    FE_box(B, C.amber, 0.17, 0.17, 0.03, 0.012, s * 1.08, 1.34, b0 - 0.042);
    FE_box(B, 0xd9dcdd, 0.17, 0.13, 0.03, 0.012, s * 1.08, 1.13, b0 - 0.042);
    if (!q) continue;
    as('polish');
    FE_pipe(B, C.chrome, [[s * 0.66, 1.0, b0], [s * 0.66, 1.02, b0 - 0.07], [s * 0.66, 2.22, b0 - 0.07], [s * 0.66, 2.24, b0]], 0.016, { n: 7, sub: 4 }); // prettier-ignore
    for (const y of [1.0, 2.24]) FE_turn(B, C.chrome, [[0, 0.032], [0.012, 0.03], [0.014, 0]], BK_ax([s * 0.66, y, b0], [0, 0, -1]), 10); // prettier-ignore
    as('brush');
    for (const y of [1.08, 1.45, 1.82])
      FE_bar(B, C.alu, 0.17, 0.025, 0.13, s * 0.86, y, b0 - 0.065, 0, 0, 0, 0.006);
  }
  FE_dec(D, FE_UV.dept, 1.3, 0.16, ARM_m(0, 2.32, b0 - 0.0005, 0, PI, 0));
  FE_dec(D, FE_UV.keep, 0.92, 0.12, ARM_m(0, 2.12, b0 - 0.0005, 0, PI, 0));
  if (q) {
    as('polish');
    FE_pipe(B, C.chrome, [[-0.5, 1.95, b0], [-0.5, 1.95, b0 - 0.07], [0.5, 1.95, b0 - 0.07], [0.5, 1.95, b0]], 0.015, { n: 7, sub: 3, straight: true }); // prettier-ignore
  }
  as('brush');
  FE_bar(B, C.alu, 2.42, 0.05, 0.46, 0, 0.62, -4.53, 0, 0, 0, 0.01);
  FE_dec(D, FE_UV.plate, 2.36, 0.42, up(0, 0.647, -4.53), 6, 1);
  as('gloss');
  FE_bar(B, C.red, 2.42, 0.14, 0.03, 0, 0.57, -4.755, 0, 0, 0, 0.008);
  // warning lamps on short posts at the back corners
  as('polish');
  for (const s of [-1, 1]) FE_box(B, C.alu, 0.2, 0.1, 0.2, 0.015, s * 1.06, 2.5, -4.17);
}

/* ---- all of it, near (as finely as the quality allows) and from far off ---- */
const FE_GEO = {};
function FE_make(q) {
  const lv = BK_LV;
  BK_LV = q;
  const B = CAR_kit(),
    GL = CAR_kit(),
    D = CAR_kit(),
    n = (K) => K.pos.length / 3,
    at = { body: {}, glass: {}, decal: {} };
  FE_cab(B, GL, D, q);
  FE_body(B, D, q);
  // the doors last, so that they can be told from the rest (DOOR_split)
  const b = n(B),
    g = n(GL);
  CAR_both(GL, () => CAR_both(B, () => FE_door(B, GL)));
  const bm = (b + n(B)) / 2,
    gm = (g + n(GL)) / 2;
  at.body = { 1: [[b, bm]], [-1]: [[bm, n(B)]] };
  at.glass = { 1: [[g, gm]], [-1]: [[gm, n(GL)]] };
  for (const s of [1, -1]) {
    const d = n(D);
    FE_dec(D, FE_UV.crest, 0.42, 0.42, ARM_m(s * 1.2525, 1.6, 3.7, 0, (s * Math.PI) / 2, 0));
    if (q) FE_dec(D, FE_UV.strip, 0.6, 0.12, ARM_m(s * 1.148, 0.86, 3.68, 0, (-s * Math.PI) / 2, 0));
    at.decal[s] = [[d, n(D)]];
  }
  BK_LV = lv;
  const [z0, z1, y0] = FE_DR,
    line = (z) => Array.from({ length: 9 }, (_, i) => [FE_X, lerp(y0, 1.98, i / 8), z]);
  return {
    body: CAR_bake(B),
    glass: VH_build(GL),
    decal: VH_build(D),
    wheel: FE_wheel(q, false),
    wheelR: FE_wheel(q, true),
    door: {
      f: line(z1),
      r: line(z0),
      uf: [[FE_X, 2.0, z1 - 0.04], [FE_X, 2.74, z1 - 0.04]], // prettier-ignore
      ur: [[FE_X, 2.0, z0 + 0.04], [FE_X, 2.74, z0 + 0.04]], // prettier-ignore
      at,
      max: 1.32,
      // climbing up: the step, the floor, the rail behind the door, its handle and the pull inside
      tall: { step: [1.15, 0.66, 3.72], floor: 1.14, grab: [1.31, 1.72, 3.17], handle: [1.27, 1.45, 3.4], pull: [1.13, 1.7, 3.42] }, // prettier-ignore
    },
  };
}
function FE_build() {
  const q = Math.max(1, BOD_Q()),
    lite = BOD_Q() < 1,
    key = 'e' + (lite ? 0 : q);
  if (FE_GEO[key]) return FE_GEO[key];
  FE_lite = lite;
  const near = FE_make(q);
  FE_lite = false;
  let far = FE_GEO.far;
  if (!far) {
    far = FE_GEO.far = FE_make(0);
    // (further off still, the wheels are part of the body: one draw)
    const W = CAR_kit();
    ARM_into(W, far.body, new THREE.Matrix4());
    for (const z of FT_AX)
      for (const s of [-1, 1]) ARM_into(W, z > 0 ? far.wheel : far.wheelR, ARM_m(s * (z > 0 ? FT_TRACK : FT_TRACK2), FT_R, z, 0, s < 0 ? Math.PI : 0, 0)); // prettier-ignore
    far.bodyW = CAR_bake(W);
  }
  // lamps (night and braking), as the cars have them
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const s of [-1, 1]) {
    for (const dx of [-0.085, 0.085]) VH_box(HB, 0xffffff, 0.15, 0.13, 0.02, s * 0.76 + dx, 1.0, 4.352);
    VH_box(TB, 0xffffff, 0.17, 0.17, 0.02, s * 1.08, 1.54, FE_BZ[0] - 0.05);
    VH_quad(GF, 1, 0.7, 0.5, s * 0.76, 1.0, 4.37, 'f');
    VH_quad(GR, 1, 0.7, 0.6, s * 1.08, 1.54, FE_BZ[0] - 0.07, 'b');
  }
  VH_quad(GF, 0.22, 4.8, 12, 0, 0.06, 4.6 + 6, 'u');
  /* the deck gun on its riser: a red yoke and a chrome swivel that turn (MY, about its foot), then the elbow, a
     tapered chrome barrel and a brass smooth-bore tip with the tiller handle behind, which pitch (MP) */
  const MY = CAR_kit(),
    MP = CAR_kit();
  CAR_as(MY, FE_K.gloss);
  FE_turn(MY, FE_C.red, [[0, 0.1], [0.05, 0.115], [0.16, 0.1], [0.2, 0.075], [0.4, 0.07]], BK_ax([0, 0, 0], [0, 1, 0]), 16); // prettier-ignore
  CAR_as(MY, FE_K.chrome);
  FE_turn(
    MY,
    FE_C.chrome,
    [
      [0, 0.13],
      [0.03, 0.135],
      [0.05, 0.12],
    ],
    BK_ax([0, 0.21, 0], [0, 1, 0]),
    18,
  );
  FE_turn(
    MY,
    FE_C.chrome,
    [
      [-0.16, 0],
      [-0.155, 0.055],
      [0.155, 0.055],
      [0.16, 0],
    ],
    BK_ax([0, 0.48, 0]),
    12,
  );
  CAR_as(MP, FE_K.gloss);
  FE_turn(MP, FE_C.red, [[-0.1, 0], [-0.09, 0.07], [0, 0.085], [0.12, 0.08], [0.16, 0.07]], BK_ax([0, 0, 0], [0, 0, 1]), 14); // prettier-ignore
  CAR_as(MP, FE_K.chrome);
  FE_turn(MP, FE_C.chrome, [[0.15, 0.085], [0.19, 0.085], [0.2, 0.07], [0.7, 0.046]], BK_ax([0, 0, 0], [0, 0, 1]), 14); // prettier-ignore
  CAR_as(MP, FE_K.polish);
  FE_turn(MP, 0xc79b3c, [[0.69, 0.054], [0.74, 0.054], [0.84, 0.038], [0.842, 0.028], [0.78, 0.024]], BK_ax([0, 0, 0], [0, 0, 1]), 14); // prettier-ignore
  CAR_as(MP, FE_K.matt);
  FE_pipe(
    MP,
    0x17181a,
    [
      [0, 0.03, -0.08],
      [0, 0.16, -0.42],
    ],
    0.016,
    { n: 6, sub: 1 },
  );
  FE_pipe(
    MP,
    0x17181a,
    [
      [-0.11, 0.16, -0.42],
      [0.11, 0.16, -0.42],
    ],
    0.019,
    { n: 6, sub: 1 },
  );
  return (FE_GEO[key] = {
    near,
    far,
    head: VH_build(HB),
    tail: VH_build(TB),
    glowF: VH_build(GF),
    glowR: VH_build(GR),
    monY: CAR_bake(MY),
    monP: CAR_bake(MP),
  });
}
