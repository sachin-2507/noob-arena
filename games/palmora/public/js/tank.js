/* ---------------- the tank: the army's main battle tank, kept in the hangar at Fort Palmora ----------------
   Built to a real tank's proportions: a 7.6 m hull, low and wide, on two tracks of seven twin road wheels under
   armoured side skirts; a steep glacis with the driver's hatch and periscopes; an angular turret on a ring a
   little ahead of centre, with a 5 m gun (thermal sleeve, fume extractor half way down, muzzle sensor), smoke
   dischargers on the cheeks, the commander's cupola and machine gun, the gunner's sight and a bustle rack at the
   back. Olive drab, dusty low down. The tracks scroll with their own speeds (one forward and one back when it
   turns on the spot), the turret follows your aim, and the gun fires shells that burst where they land. You
   ride with your head and shoulders out of the commander's hatch */
const TANK_LINK = 0.25; // a track link's pitch: one texture repeat
const TANK_TEX = canvasTex(64, 64, (g, w, h) => {
  // one link: a steel shoe with two raised grousers, the rubber pads between them, the end connectors and the
  // dark gap to the next link
  g.fillStyle = '#2b2a27';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#3d3c37';
  g.fillRect(0, 4, w, h - 14);
  g.fillStyle = '#4d4b44';
  g.fillRect(0, 10, w, 7);
  g.fillRect(0, 34, w, 7);
  g.fillStyle = '#5e5b52';
  g.fillRect(0, 10, w, 2);
  g.fillRect(0, 34, w, 2);
  g.fillStyle = '#1d1d1b';
  g.fillRect(22, 18, 20, 14);
  g.fillStyle = '#55524a';
  g.fillRect(0, 4, 6, h - 14);
  g.fillRect(w - 6, 4, 6, h - 14);
  g.fillStyle = '#171716';
  g.fillRect(0, h - 10, w, 10);
});
TANK_TEX.wrapS = TANK_TEX.wrapT = THREE.RepeatWrapping;
const TANK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.12 });
const TANK_C = {
  od: 0x535a35, // olive drab
  od2: 0x474d2c,
  od3: 0x5f6740,
  steel: 0x2d2e2b,
  rubber: 0x1c1c1a,
  glass: 0x18232a,
  lens: 0xe9e3c9,
  tarp: 0x6b6446,
};

// the track: a closed loop round the sprocket (back), the road wheels and the idler (front), as a strip with
// thickness; v runs along the loop in links so the texture can scroll
function TANK_trackGeo(xc) {
  const P = [];
  const arc = (cz, cy, R, a0, a1, n) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      P.push([cz + Math.cos(a) * R, cy + Math.sin(a) * R]);
    }
  };
  const D = Math.PI / 180;
  P.push([-2.62, 0.05]);
  for (let i = 1; i < 6; i++) P.push([-2.62 + (5.32 * i) / 6, 0.05]);
  P.push([2.7, 0.05]);
  arc(3.25, 0.66, 0.34, -72 * D, 90 * D, 9); // round the idler
  for (let i = 1; i < 6; i++) P.push([3.25 - (6.55 * i) / 6, 1.0 - 0.025 * Math.sin((i / 6) * Math.PI)]);
  arc(-3.3, 0.68, 0.32, 90 * D, 252 * D, 9); // round the sprocket
  P.push([-2.62, 0.05]); // closed
  // lengths along the loop, and the outward normal at each point (the loop runs anticlockwise seen from +x)
  const S = [0];
  for (let i = 1; i < P.length; i++)
    S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const N = P.map((p, i) => {
    const a = P[i === 0 ? P.length - 2 : i - 1],
      b = P[i === P.length - 1 ? 1 : i + 1];
    const tz = b[0] - a[0],
      ty = b[1] - a[1],
      l = Math.hypot(tz, ty) || 1;
    return [ty / l, -tz / l]; // (z, y)
  });
  const pos = [],
    nor = [],
    uv = [];
  const t = 0.045,
    w = 0.31;
  const V = (x, k, off, nx, ny, nz, u) => {
    pos.push(x, P[k][1] + N[k][1] * off, P[k][0] + N[k][0] * off);
    nor.push(nx, ny, nz);
    uv.push(u, S[k] / TANK_LINK);
  };
  // a quad, wound so its face points along the normal wanted
  const quad = (a, b, c, d, nw) => {
    const base = pos.length / 3;
    a();
    b();
    c();
    d();
    const p = (i) => [pos[(base + i) * 3], pos[(base + i) * 3 + 1], pos[(base + i) * 3 + 2]];
    const A = p(0),
      B = p(1),
      C = p(2);
    const ux = B[0] - A[0],
      uy = B[1] - A[1],
      uz = B[2] - A[2],
      vx = C[0] - A[0],
      vy = C[1] - A[1],
      vz = C[2] - A[2];
    const cx = uy * vz - uz * vy,
      cy = uz * vx - ux * vz,
      cz = ux * vy - uy * vx;
    return cx * nw[0] + cy * nw[1] + cz * nw[2] >= 0;
  };
  const idx = [];
  for (let k = 0; k < P.length - 1; k++) {
    const n0 = N[k];
    const faces = [
      // outside (the shoes), inside (where the wheels run), and the two edges
      [(x, kk, s) => V(x, kk, t, 0, N[kk][1], N[kk][0], s), [xc - w, xc + w], [0, 1], [0, n0[1], n0[0]]],
      [(x, kk, s) => V(x, kk, -t, 0, -N[kk][1], -N[kk][0], s), [xc - w, xc + w], [0, 1], [0, -n0[1], -n0[0]]],
    ];
    for (const [mk, xs, us, nw] of faces) {
      const b = pos.length / 3;
      const ok = quad(
        () => mk(xs[0], k, us[0]),
        () => mk(xs[1], k, us[1]),
        () => mk(xs[1], k + 1, us[1]),
        () => mk(xs[0], k + 1, us[0]),
        nw,
      );
      if (ok) idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    for (const sx of [-1, 1]) {
      const x = xc + w * sx,
        b = pos.length / 3;
      const ok = quad(
        () => V(x, k, t, sx, 0, 0, 0.04),
        () => V(x, k, -t, sx, 0, 0, 0.04),
        () => V(x, k + 1, -t, sx, 0, 0, 0.04),
        () => V(x, k + 1, t, sx, 0, 0, 0.04),
        [sx, 0, 0],
      );
      if (ok) idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
// a side profile (z, y) extruded across the hull, w wide
function TANK_side(pts, w) {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
  g.rotateY(-Math.PI / 2).translate(w / 2, 0, 0);
  return g;
}
// a plan (x, z) extruded upwards h high, the top pulled in by k all round (sloped sides)
function TANK_plan(pts, h, k, lean) {
  const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++)
    if (a.getY(i) > h * 0.5) {
      a.setX(i, a.getX(i) * k);
      a.setZ(i, a.getZ(i) * k - lean);
    }
  g.computeVertexNormals();
  return g;
}
// dust: the lower parts take on the colour of the ground they drive over
function TANK_dust(B, top, amt) {
  const dust = new THREE.Color(0x857858);
  for (let i = 0; i < B.pos.length / 3; i++) {
    const f = clamp((top - B.pos[i * 3 + 1]) / top, 0, 1) * amt;
    if (f <= 0) continue;
    B.col[i * 3] += (dust.r - B.col[i * 3]) * f;
    B.col[i * 3 + 1] += (dust.g - B.col[i * 3 + 1]) * f;
    B.col[i * 3 + 2] += (dust.b - B.col[i * 3 + 2]) * f;
  }
}
const TANK_GEO = {};
function TANK_build() {
  if (TANK_GEO.hull) return TANK_GEO;
  const C = TANK_C,
    PI = Math.PI;
  /* the hull */
  const H = VH_geo();
  VH_add(
    H,
    TANK_side(
      [
        [-3.5, 0.5],
        [2.85, 0.42],
        [3.52, 1.02],
        [-3.6, 1.02],
      ],
      2.04,
    ),
    C.od2,
  );
  VH_add(
    H,
    TANK_side(
      [
        [-3.62, 1.02],
        [3.55, 1.02],
        [2.05, 1.72],
        [-3.35, 1.76],
        [-3.62, 1.5],
      ],
      3.5,
    ),
    C.od,
  );
  // side skirts: armoured plates hung from the hull's edge over the top of the tracks, with gaps between
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z0 = -3.25 + i * 1.08;
      VH_box(H, i % 2 ? C.od : C.od3, 0.06, 0.5, 1.06, sx * 1.78, 0.8, z0 + 0.53);
      VH_box(H, C.od2, 0.07, 0.05, 1.06, sx * 1.79, 1.03, z0 + 0.53); // the top lip
    }
    // the front plate angles down to the idler, a rubber flap at the back
    VH_box(H, C.od3, 0.06, 0.5, 0.72, sx * 1.78, 0.78, 3.12, -0.5, 0, 0);
    VH_box(H, C.rubber, 0.05, 0.45, 0.04, sx * 1.42, 0.62, -3.66);
    // road wheels: seven twin wheels a side, rubber tyred, with the hub and its cap; the sprocket at the back with
    // its teeth, the idler at the front
    for (let k = 0; k < 7; k++) {
      const z = -2.62 + (5.32 * k) / 6;
      for (const o of [-0.17, 0.17]) {
        VH_cyl(H, C.rubber, 0.36, 0.36, 0.2, sx * 1.42 + o, 0.46, z, 0, 0, PI / 2, 16);
        VH_cyl(H, C.od2, 0.29, 0.29, 0.21, sx * 1.42 + o, 0.46, z, 0, 0, PI / 2, 14);
      }
      VH_cyl(H, C.od3, 0.11, 0.13, 0.1, sx * 1.62, 0.46, z, 0, 0, PI / 2, 8);
      VH_cyl(H, C.steel, 0.05, 0.05, 0.12, sx * 1.66, 0.46, z, 0, 0, PI / 2, 6);
    }
    VH_cyl(H, C.od2, 0.3, 0.3, 0.5, sx * 1.42, 0.68, -3.3, 0, 0, PI / 2, 16);
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * PI * 2;
      VH_box(H, C.steel, 0.5, 0.08, 0.08, sx * 1.42, 0.68 + Math.sin(a) * 0.32, -3.3 + Math.cos(a) * 0.32, a);
    }
    VH_cyl(H, C.steel, 0.12, 0.12, 0.56, sx * 1.42, 0.68, -3.3, 0, 0, PI / 2, 10);
    VH_cyl(H, C.od2, 0.31, 0.31, 0.5, sx * 1.42, 0.66, 3.25, 0, 0, PI / 2, 16);
    VH_cyl(H, C.steel, 0.1, 0.1, 0.54, sx * 1.42, 0.66, 3.25, 0, 0, PI / 2, 10);
    // headlights in their guards on the glacis corners, tow hooks low on the nose
    VH_box(H, C.od2, 0.34, 0.22, 0.2, sx * 1.36, 1.42, 2.62);
    VH_cyl(H, C.lens, 0.075, 0.075, 0.03, sx * 1.44, 1.43, 2.73, PI / 2, 0, 0, 10);
    VH_cyl(H, 0xd88a2a, 0.04, 0.04, 0.03, sx * 1.27, 1.43, 2.73, PI / 2, 0, 0, 8);
    VH_tube(H, C.steel, 0.018, [sx * 1.2, 1.3, 2.75], [sx * 1.2, 1.62, 2.86]);
    VH_tube(H, C.steel, 0.018, [sx * 1.52, 1.3, 2.75], [sx * 1.52, 1.62, 2.86]);
    VH_tube(H, C.steel, 0.018, [sx * 1.2, 1.62, 2.86], [sx * 1.52, 1.62, 2.86]);
    VH_tor(H, C.steel, 0.12, 0.035, sx * 0.85, 0.78, 3.36, 0, PI / 2);
    VH_tor(H, C.steel, 0.12, 0.035, sx * 1.1, 1.22, -3.64, 0, PI / 2);
    // stowage on the fenders: a tool box at the back, the tow cable along the top, the shovel and the pick
    VH_box(H, C.od2, 0.5, 0.34, 0.9, sx * 1.48, 1.93, -2.7);
    VH_tube(H, C.steel, 0.03, [sx * 1.62, 1.79, -1.6], [sx * 1.62, 1.79, 1.4]);
    VH_tube(H, C.steel, 0.03, [sx * 1.55, 1.79, -1.6], [sx * 1.55, 1.79, 1.4]);
    VH_box(H, 0x6b5232, 0.06, 0.05, 1.1, sx * 1.28, 1.78, 0.6);
    VH_box(H, C.steel, 0.2, 0.03, 0.28, sx * 1.28, 1.78, 1.25);
  }
  // the driver's hatch and his three periscopes, the engine deck's grilles, the exhaust louvres at the back
  VH_box(H, C.od2, 0.72, 0.07, 0.62, 0, 1.75, 1.55);
  for (const x of [-0.24, 0, 0.24]) VH_box(H, C.glass, 0.16, 0.08, 0.06, x, 1.8, 1.9, -0.35, 0, 0);
  for (let i = 0; i < 9; i++) VH_box(H, C.steel, 2.5, 0.05, 0.08, 0, 1.78, -2.0 - i * 0.16);
  VH_box(H, 0x252622, 2.5, 0.02, 1.4, 0, 1.765, -2.64);
  for (let i = 0; i < 5; i++) VH_box(H, 0x1b1b19, 2.4, 0.05, 0.03, 0, 1.18 + i * 0.07, -3.63, -0.5, 0, 0);
  VH_box(H, C.od2, 0.2, 0.2, 0.08, 1.2, 1.4, -3.62);
  VH_box(H, 0x9b1c14, 0.14, 0.06, 0.02, 1.2, 1.4, -3.67);
  VH_box(H, 0x9b1c14, 0.14, 0.06, 0.02, -1.2, 1.4, -3.67);
  // a white tactical number on the hull sides
  for (const sx of [-1, 1]) VH_box(H, 0xd9d6c8, 0.005, 0.14, 0.45, sx * 1.815, 0.83, 1.6);
  TANK_dust(H, 1.25, 0.55);
  /* the turret, in its own frame on the ring */
  const T = VH_geo();
  VH_cyl(T, C.steel, 1.2, 1.2, 0.1, 0, 0.0, 0, 0, 0, 0, 24);
  VH_add(
    T,
    TANK_plan(
      [
        [0.5, 2.0],
        [1.5, 1.55],
        [1.58, -1.25],
        [1.38, -2.3],
        [-1.38, -2.3],
        [-1.58, -1.25],
        [-1.5, 1.55],
        [-0.5, 2.0],
      ],
      0.64,
      0.93,
      0.06,
    ).translate(0, 0.05, 0),
    C.od,
  );
  // add-on armour boxes and stowage bins along the turret sides
  for (const sx of [-1, 1]) {
    VH_box(T, C.od3, 0.22, 0.4, 1.4, sx * 1.62, 0.36, -0.45);
    VH_box(T, C.od2, 0.24, 0.05, 1.42, sx * 1.62, 0.58, -0.45);
    // smoke dischargers: four tubes on each cheek, angled out and up
    for (let k = 0; k < 4; k++)
      VH_cyl(
        T,
        C.od2,
        0.055,
        0.055,
        0.32,
        sx * (1.1 + k * 0.12),
        0.56,
        1.42 - k * 0.07,
        1.0,
        0,
        -sx * 0.5,
        8,
      );
    VH_box(T, C.od2, 0.55, 0.1, 0.32, sx * 1.27, 0.46, 1.35, 0, sx * 0.4, 0);
    // grab handles on the roof
    VH_tor(T, C.steel, 0.14, 0.02, sx * 1.15, 0.7, 0.6, PI / 2, 0);
    // radio aerials at the back corners
    VH_cyl(T, C.steel, 0.04, 0.05, 0.14, sx * 1.15, 0.75, -1.95, 0, 0, 0, 6);
    VH_tube(T, 0x222320, 0.011, [sx * 1.15, 0.8, -1.95], [sx * 1.25, 3.0, -2.25]);
  }
  // the gunner's sight on the left of the roof, its armoured doors closed over the glass
  VH_box(T, C.od2, 0.5, 0.36, 0.55, 0.62, 0.86, 1.25);
  VH_box(T, C.glass, 0.4, 0.2, 0.02, 0.62, 0.88, 1.53);
  // the commander's panoramic sight, the loader's hatch, the wind sensor mast at the back
  VH_cyl(T, C.od2, 0.16, 0.2, 0.3, 0.05, 0.83, -0.35, 0, 0, 0, 10);
  VH_box(T, C.od2, 0.34, 0.26, 0.34, 0.05, 1.08, -0.35);
  VH_box(T, C.glass, 0.24, 0.14, 0.02, 0.05, 1.1, -0.17);
  VH_cyl(T, C.od2, 0.36, 0.38, 0.08, 0.72, 0.72, -0.45, 0, 0, 0, 16);
  VH_cyl(T, C.steel, 0.02, 0.02, 0.5, 0, 0.95, -1.9, 0, 0, 0, 6);
  VH_ell(T, C.steel, 0.07, 0.07, 0.07, 0, 1.22, -1.9, 0, 0, 0, 6);
  // the commander's cupola (right), its vision blocks round it and the open hatch standing up at its outer side
  // (so you can be seen from behind)
  VH_cyl(T, C.od2, 0.42, 0.45, 0.24, -0.75, 0.8, -0.45, 0, 0, 0, 16);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * PI * 2 + 0.3;
    VH_box(
      T,
      C.glass,
      0.14,
      0.08,
      0.04,
      -0.75 + Math.sin(a) * 0.44,
      0.86,
      -0.45 + Math.cos(a) * 0.44,
      0,
      a,
      0,
    );
  }
  VH_tor(T, C.od, 0.36, 0.05, -0.75, 0.92, -0.45, PI / 2, 0);
  VH_cyl(T, C.od2, 0.38, 0.38, 0.06, -1.18, 1.25, -0.45, 0, 0, PI / 2 + 0.15, 16);
  // the commander's machine gun on its mount in front of the hatch
  VH_box(T, C.steel, 0.05, 0.22, 0.05, -0.75, 1.03, -0.02);
  VH_box(T, C.steel, 0.12, 0.13, 0.55, -0.75, 1.17, 0.05);
  VH_cyl(T, C.steel, 0.022, 0.022, 0.75, -0.75, 1.19, 0.68, PI / 2, 0, 0, 6);
  VH_box(T, C.od2, 0.16, 0.18, 0.26, -0.62, 1.12, 0.02);
  // the bustle rack: a basket of tubes round the back with a rolled tarp and boxes in it
  for (const y of [0.3, 0.62]) {
    VH_tube(T, C.steel, 0.025, [-1.4, y, -2.3], [-1.4, y, -2.85]);
    VH_tube(T, C.steel, 0.025, [1.4, y, -2.3], [1.4, y, -2.85]);
    VH_tube(T, C.steel, 0.025, [-1.4, y, -2.85], [1.4, y, -2.85]);
  }
  for (const x of [-1.4, -0.7, 0, 0.7, 1.4]) VH_tube(T, C.steel, 0.02, [x, 0.22, -2.85], [x, 0.64, -2.85]);
  VH_box(T, C.steel, 2.8, 0.03, 0.55, 0, 0.22, -2.57);
  VH_cyl(T, C.tarp, 0.17, 0.17, 2.2, -0.05, 0.42, -2.7, 0, 0, PI / 2, 10);
  VH_box(T, C.od2, 0.6, 0.32, 0.4, 0.85, 0.4, -2.5);
  VH_box(T, 0x5b5438, 0.5, 0.26, 0.36, -0.95, 0.37, -2.52);
  // the tactical number on the turret sides
  for (const sx of [-1, 1]) VH_box(T, 0xd9d6c8, 0.005, 0.16, 0.5, sx * 1.735, 0.38, -0.45);
  TANK_dust(T, 0.25, 0.25);
  /* the gun: the mantlet, the barrel with its thermal sleeve, clamp bands, fume extractor and muzzle sensor,
     in the gun's own frame (it elevates on its trunnions) */
  const G = VH_geo();
  VH_box(G, C.od, 0.92, 0.5, 0.5, 0, 0, 0.0);
  VH_box(G, C.od2, 0.2, 0.18, 0.2, 0.3, 0.1, 0.3); // the coaxial machine gun's port
  VH_cyl(G, C.steel, 0.03, 0.03, 0.2, 0.3, 0.1, 0.45, PI / 2, 0, 0, 6);
  const B = VH_geo();
  VH_cyl(B, C.od, 0.13, 0.15, 0.6, 0, 0, 0.5, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od, 0.092, 0.1, 2.2, 0, 0, 1.9, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od3, 0.105, 0.105, 0.06, 0, 0, 1.3, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od3, 0.1, 0.1, 0.06, 0, 0, 2.2, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od, 0.11, 0.15, 0.18, 0, 0, 3.09, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od, 0.15, 0.15, 0.6, 0, 0, 3.47, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od, 0.15, 0.1, 0.18, 0, 0, 3.86, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od, 0.086, 0.09, 1.3, 0, 0, 4.6, PI / 2, 0, 0, 12);
  VH_cyl(B, C.od3, 0.098, 0.098, 0.05, 0, 0, 4.4, PI / 2, 0, 0, 12);
  VH_cyl(B, C.steel, 0.09, 0.09, 0.08, 0, 0, 5.24, PI / 2, 0, 0, 12);
  VH_cyl(B, 0x0b0b0b, 0.062, 0.062, 0.01, 0, 0, 5.285, PI / 2, 0, 0, 12); // the bore
  VH_box(B, C.steel, 0.09, 0.08, 0.14, 0, 0.12, 5.1);
  // lamps (night and braking), as the cars have them: the headlamp lenses in their guards, the tail lamps in
  // black housings on the rear plate, and their glows (with a pool of light on the road ahead)
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const sx of [-1, 1]) {
    VH_cyl(HB, 0xffffff, 0.068, 0.068, 0.02, sx * 1.44, 1.43, 2.752, PI / 2, 0, 0, 10);
    VH_box(H, 0x1d1f22, 0.26, 0.16, 0.06, sx * 1.22, 1.55, -3.62);
    VH_box(TB, 0xffffff, 0.2, 0.1, 0.03, sx * 1.22, 1.55, -3.66);
    VH_quad(GF, 1, 0.5, 0.42, sx * 1.44, 1.43, 2.79, 'f');
    VH_quad(GR, 1, 0.6, 0.45, sx * 1.22, 1.55, -3.7, 'b');
  }
  VH_quad(GF, 0.22, 5.2, 12, 0, 0.06, 2.9 + 6, 'u');
  TANK_GEO.head = VH_build(HB);
  TANK_GEO.tail = VH_build(TB);
  TANK_GEO.glowF = VH_build(GF);
  TANK_GEO.glowR = VH_build(GR);
  TANK_GEO.hull = VH_build(H);
  TANK_GEO.turret = VH_build(T);
  TANK_GEO.mantlet = VH_build(G);
  TANK_GEO.barrel = VH_build(B);
  TANK_GEO.track = [TANK_trackGeo(1.42), TANK_trackGeo(-1.42)];
  return TANK_GEO;
}
const TANK_RING = { y: 1.74, z: 0.35 }, // the turret ring on the hull
  TANK_TRUN = { y: 0.4, z: 2.0 }, // the gun's trunnions in the turret
  TANK_HATCH = { x: -0.75, y: 0.24, z: -0.45 }; // where the commander stands, in the turret
function buildTank(v) {
  const G = TANK_build();
  VH_mesh(v.vis, G.hull, TANK_MAT, true);
  v.tracks = [];
  for (const g of G.track) {
    const tex = TANK_TEX.clone();
    tex.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.35 });
    v.tracks.push(VH_mesh(v.vis, g, m, true));
  }
  v.turret = new THREE.Group();
  v.turret.position.set(0, TANK_RING.y, TANK_RING.z);
  v.vis.add(v.turret);
  VH_mesh(v.turret, G.turret, TANK_MAT, true);
  v.gun = new THREE.Group();
  v.gun.position.set(0, TANK_TRUN.y, TANK_TRUN.z);
  v.turret.add(v.gun);
  VH_mesh(v.gun, G.mantlet, TANK_MAT, true);
  v.barrel = VH_mesh(v.gun, G.barrel, TANK_MAT, true);
  VH_lampSet(
    v,
    VH_mesh(v.vis, G.head, VH_MAT.headOff),
    VH_mesh(v.vis, G.tail, VH_MAT.tailOff),
    VH_mesh(v.vis, G.glowF, VH_MAT.glowF),
    VH_mesh(v.vis, G.glowR, VH_MAT.glowR),
  );
  v.seat = { x: TANK_HATCH.x, y: TANK_RING.y + TANK_HATCH.y, z: TANK_RING.z + TANK_HATCH.z };
  v.radius = 1.6;
  v.half = 2.35;
  // turret and gun: where they point (relative to the hull), the recoil, the reload, the tracks' travel
  v.tk = { yaw: 0, elev: 0, recoil: 0, reload: 0, trL: 0, trR: 0, clank: 0, lift: 0 };
}

/* ---- every frame: tracks, turret, the commander, crushing, the gun ---- */
const TANK_V = new V3(),
  TANK_V2 = new V3(),
  TANK_D = new V3(),
  TANK_M = new THREE.Matrix4();
const TANK_RELOAD = 2.8,
  TANK_SPEED = 260; // the shell's speed, m/s (slowed from a real one's 1,700 so you can see it go)
let TANK_hint = false,
  TANK_hudKey = '';
function TANK_tick(v, dt) {
  const tk = v.tk,
    mine = v === PL.veh && v.driver === 'player';
  // tracks: each runs at the hull's speed plus or minus the turn (one forward and one back on the spot)
  const sh = Math.sin(v.h),
    ch = Math.cos(v.h),
    vF = v.vel.x * sh + v.vel.z * ch;
  const sL = vF - v.yawR * 1.42,
    sR = vF + v.yawR * 1.42;
  tk.trL += (sL * dt) / TANK_LINK;
  tk.trR += (sR * dt) / TANK_LINK;
  if (!v.dead) {
    v.tracks[0].material.map.offset.y = tk.trL % 1;
    v.tracks[1].material.map.offset.y = tk.trR % 1;
  }
  // the clatter of the tracks, faster as it goes
  if (mine && !v.dead) {
    const rate = Math.min(9, (Math.abs(sL) + Math.abs(sR)) / 2 / 0.9);
    tk.clank += rate * dt;
    if (tk.clank > 1) {
      tk.clank -= 1;
      sfx('clank');
    }
  }
  // the turret and the gun: towards where you aim (the middle of the screen), at a real turret's pace; it comes
  // back round to the front when nobody is in it
  let wy = 0,
    we = 0;
  if (mine && !v.dead) {
    const A = TANK_aim(v);
    v.turret.getWorldPosition(TANK_V);
    wy = wrapA(Math.atan2(A.x - TANK_V.x, A.z - TANK_V.z) - v.h);
    we = Math.atan2(A.y - (TANK_V.y + TANK_TRUN.y), Math.hypot(A.x - TANK_V.x, A.z - TANK_V.z)) + v.pitchV;
  }
  const dy = wrapA(wy - tk.yaw);
  tk.yaw = wrapA(tk.yaw + clamp(dy, -1.15 * dt, 1.15 * dt));
  tk.elev += clamp(clamp(we, -0.14, 0.34) - tk.elev, -0.6 * dt, 0.6 * dt);
  v.turret.rotation.y = tk.yaw;
  v.gun.rotation.x = -tk.elev;
  tk.recoil = Math.max(0, tk.recoil - dt * 1.6);
  v.barrel.position.z = -0.5 * Math.sin(Math.min(1, tk.recoil) * Math.PI * 0.5) ** 0.5;
  // the commander rides the turret round, head and shoulders out of the hatch
  if (v.driver === 'player') {
    const c = Math.cos(tk.yaw),
      s = Math.sin(tk.yaw);
    v.seat.x = TANK_HATCH.x * c + TANK_HATCH.z * s;
    v.seat.z = TANK_RING.z - TANK_HATCH.x * s + TANK_HATCH.z * c;
    if (PL.seatT >= 1 && PL.P.root.parent === v.vis) {
      PL.P.root.position.set(v.seat.x, v.seat.y, v.seat.z);
      PL.P.root.rotation.y = tk.yaw;
    }
  }
  TANK_prints(v, tk);
  // cars in the way: shoved, then crushed flat under the tracks and driven over
  tk.lift = Math.max(0, tk.lift - dt * 1.5);
  if (!v.dead && Math.abs(vF) > 1.2) TANK_crush(v, vF, dt);
  // the gun
  tk.reload = Math.max(0, tk.reload - dt);
  if (mine) {
    const padFire = PAD.s && PAD.s.b[5] > 0.5;
    if (
      (WPN.trig || touchHeld.fire || padFire) &&
      !IN.blocked &&
      tk.reload <= 0 &&
      !v.dead &&
      STATE === 'play'
    )
      TANK_fire(v);
    TANK_mg(v, dt);
    if (!TANK_hint) {
      TANK_hint = true;
      toast(
        MOBILE
          ? 'Tank: drag to turn the turret, FIRE for the main gun, hold MG for the machine gun.'
          : 'Tank: the turret follows your mouse, left click fires the main gun, hold right click for the machine gun.',
        6000,
      );
    }
  }
}
/* ---- the coaxial machine gun: a 7.62 mm general-purpose gun in the mantlet beside the main gun and boresighted
   with it (its rounds go where the barrel points: the pipper), for people and soft cars while the main gun
   reloads. About 750 rounds a minute off a 200-round belt, every fifth round a tracer; a new belt takes 5 s ---- */
const TANK_MG = { dmg: 38, vdmg: 9 },
  TANK_BELT = 200;
function TANK_mg(v, dt) {
  const tk = v.tk;
  if (tk.belt === undefined) Object.assign(tk, { belt: TANK_BELT, mgCool: 0, mgRe: 0, mgN: 0 });
  tk.mgCool -= dt;
  if (tk.mgRe > 0 && (tk.mgRe -= dt) <= 0) {
    tk.belt = TANK_BELT;
    sfx('reload');
  }
  const pad = PAD.s && PAD.s.b,
    want = WPN.aimHeld || touchHeld.dby || (pad && pad[4] > 0.5);
  if (!want || IN.blocked || v.dead || STATE !== 'play' || tk.belt <= 0 || tk.mgCool > 0) return;
  tk.mgCool = 0.08;
  if (--tk.belt <= 0) tk.mgRe = 5;
  v.gun.updateWorldMatrix(true, false);
  TANK_M.copy(v.gun.matrixWorld);
  TANK_V.set(0.3, 0.1, 0.6).applyMatrix4(TANK_M);
  TANK_D.set(TANK_M.elements[8], TANK_M.elements[9], TANK_M.elements[10]).normalize();
  // its cone of fire: a couple of mils, as a mounted gun's is
  TANK_D.x += rand(-0.004, 0.004);
  TANK_D.y += rand(-0.004, 0.004);
  TANK_D.z += rand(-0.004, 0.004);
  TANK_D.normalize();
  WPN_d.copy(TANK_D);
  WPN_castSkip = v;
  const H = WPN_cast(TANK_V, TANK_D, 0.4, 700);
  WPN_castSkip = null;
  if (H.kind) {
    WPN_impact(H, TANK_MG);
    if (H.kind === 'ped') WPN_alarm(H.obj, H.x, H.z);
    else if (Math.random() < 0.2) WPN_alarm(null, H.x, H.z);
  }
  if (++tk.mgN % 5 === 0)
    WPN_tracer(
      TANK_V,
      H.kind
        ? H
        : { x: TANK_V.x + TANK_D.x * 700, y: TANK_V.y + TANK_D.y * 700, z: TANK_V.z + TANK_D.z * 700 },
    );
  FX_spawn(
    FX_KIND.mflash,
    TANK_V.x + TANK_D.x * 0.15,
    TANK_V.y + TANK_D.y * 0.15,
    TANK_V.z + TANK_D.z * 0.15,
    0,
    0,
    0,
  ).s = 0.75;
  if (tk.mgN % 2) sfx('rifle');
  WPN.sinceShot = 0;
}
// track prints: each track presses its pattern into grass, sand and earth (not into paving, or the city's
// streets) as it rolls, laid down a metre and a bit at a time behind it, the pattern running on unbroken
const TANK_SOFT = (x, z) => !inCity(x, z) && !FORT_paved(x, z) && isLandXZ(x, z);
function TANK_prints(v, tk) {
  if (v.dead || !VEHICLES.includes(v)) return;
  const P = tk.prints || (tk.prints = [null, null]),
    cx = Math.cos(v.h),
    sx = Math.sin(v.h),
    gy = groundAt(v.pos.x, v.pos.z),
    down = v.pos.y - gy < 0.4;
  for (let s = 0; s < 2; s++) {
    const o = s ? 1.42 : -1.42,
      x = v.pos.x + cx * o,
      z = v.pos.z - sx * o,
      p = P[s];
    if (!p) {
      P[s] = { x, z, v: 0 };
      continue;
    }
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < 1.2) continue;
    if (d < 5 && down && TANK_SOFT(x, z) && TANK_SOFT(p.x, p.z)) {
      const v1 = p.v + d / 0.5;
      FX_track(p.x, p.z, x, z, gy + 0.025, 0.32, p.v, v1);
      p.v = v1 % 64;
      // and the dry earth it throws up behind it
      if (Math.abs(v.spd) > 3 && Math.random() < 0.7)
        emit('dust', p.x, gy + 0.35, p.z, rand(-0.6, 0.6), 0.7, rand(-0.6, 0.6), 1);
    }
    p.x = x;
    p.z = z;
  }
}
// where the player aims: what is under the middle of the screen, out to 500 m
function TANK_aim(v) {
  camera.getWorldDirection(TANK_D);
  const t0 = camera.position.distanceTo(v.pos) + 2;
  WPN_cast(camera.position, TANK_D, t0, 500);
  return TANK_V2.set(WPN_HIT.x, WPN_HIT.y, WPN_HIT.z);
}
// the muzzle and the way the barrel points, in the world
function TANK_muzzle(v, P, D) {
  v.gun.updateWorldMatrix(true, false);
  TANK_M.copy(v.gun.matrixWorld);
  P.set(0, 0, 5.3).applyMatrix4(TANK_M);
  D.set(TANK_M.elements[8], TANK_M.elements[9], TANK_M.elements[10]).normalize();
}
const TANK_SH = [];
const TANK_SH_MAT = new THREE.MeshBasicMaterial({
  color: 0xffc070,
  transparent: true,
  opacity: 0.9,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const TANK_SH_GEO = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5);
function TANK_fire(v) {
  const tk = v.tk;
  tk.reload = TANK_RELOAD;
  tk.recoil = 1;
  TANK_muzzle(v, TANK_V, TANK_D);
  // the shell: a bright tracer racing out along the barrel
  let s = TANK_SH.find((o) => !o.on);
  if (!s) {
    const m = new THREE.Mesh(TANK_SH_GEO, TANK_SH_MAT);
    m.frustumCulled = false;
    m.renderOrder = 4;
    scene.add(m);
    s = { m, p: new V3(), vel: new V3(), on: false, t: 0, v: null, kind: 'shell', trail: 0 };
    TANK_SH.push(s);
  }
  s.kind = 'shell';
  s.on = true;
  s.t = 0;
  s.v = v;
  s.p.copy(TANK_V);
  s.vel.copy(TANK_D).multiplyScalar(TANK_SPEED);
  s.m.visible = true;
  // the blast at the muzzle: a flash, a cloud of smoke rolling forward and dust kicked up off the ground
  const x = TANK_V.x,
    y = TANK_V.y,
    z = TANK_V.z;
  FX_spawn(FX_KIND.flash, x, y, z, 0, 0, 0).s = 2.2;
  FX_spawn(FX_KIND.mflash, x, y, z, 0, 0, 0).s = 5;
  FX_burst('fireball', x + TANK_D.x * 0.8, y, z + TANK_D.z * 0.8, 3, MOBILE ? 4 : 7, true);
  for (let i = 0; i < (MOBILE ? 6 : 10); i++)
    FX_spawn(
      FX_KIND.smoke,
      x + TANK_D.x * rand(0, 2),
      y + rand(-0.2, 0.3),
      z + TANK_D.z * rand(0, 2),
      TANK_D.x * rand(3, 9) + rand(-1.5, 1.5),
      rand(0.2, 1.2),
      TANK_D.z * rand(3, 9) + rand(-1.5, 1.5),
    );
  const g = groundAt(v.pos.x, v.pos.z, v.pos.y + 1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    FX_spawn(
      FX_KIND.dust,
      x - TANK_D.x * 2 + Math.cos(a),
      g + 0.3,
      z - TANK_D.z * 2 + Math.sin(a),
      Math.cos(a) * 7,
      0.3,
      Math.sin(a) * 7,
    ).s = 1.4;
  }
  sfx('cannon', Math.hypot(x - camera.position.x, z - camera.position.z));
  if (v === PL.veh) CAM.shake = Math.min(1.2, CAM.shake + 0.55);
  // the hull rocks back on its suspension
  const c = Math.cos(tk.yaw),
    sn = Math.sin(tk.yaw);
  v.susPV -= 1.6 * c;
  v.susRV += 1.1 * sn;
  WPN.sinceShot = 0; // soldiers and passers-by hear it
  WPN_alarm(null, x, z);
}
// a rocket leaving (P) along (D) at sp0 m/s, plus what it is fired from is doing (base: a velocity, or null);
// the motor then takes it up to speed (TANK_shells). From the army helicopter's pods, or a launcher on foot
function TANK_rocket(P, D, sp0, v, base, lock) {
  let s = TANK_SH.find((o) => !o.on);
  if (!s) {
    const m = new THREE.Mesh(TANK_SH_GEO, TANK_SH_MAT);
    m.frustumCulled = false;
    m.renderOrder = 4;
    scene.add(m);
    s = { m, p: new V3(), vel: new V3(), on: false, t: 0, v: null, kind: 'rocket', trail: 0 };
    TANK_SH.push(s);
  }
  s.kind = 'rocket';
  s.on = true;
  s.t = 0;
  s.trail = 0;
  s.v = v;
  s.lock = lock || null; // an aircraft its seeker has locked on to (the launcher's), steered for in flight
  s.top = s.life = s.turn = 0; // a missile's own speed, flight time and turn rate (the jet's set them)
  s.decoy = null; // a flare it has gone for instead of its target
  s.ai = !!v && v.driver === 'ai'; // the army's: what it blows up is not your crime
  s.p.copy(P);
  s.vel.copy(D).multiplyScalar(sp0);
  if (base) s.vel.add(base);
  s.m.visible = true;
  return s;
}
function TANK_shells(dt) {
  for (const s of TANK_SH) {
    if (!s.on) continue;
    s.t += dt;
    const rocket = s.kind === 'rocket';
    if (rocket) {
      // the motor burns for a second and a half, pushing it up to speed; a trail of smoke behind
      const sp0 = s.vel.length();
      if (s.t < 1.5) s.vel.multiplyScalar(Math.min(s.top || HELI_RK_TOP, sp0 + 240 * dt) / sp0);
      s.vel.y -= 1.5 * dt;
      // the seeker: turns it (gently, so a hard-turning helicopter can still slip it) for where the aircraft
      // will be when it gets there
      const L = s.lock,
        F = s.decoy;
      if (F && F.t > 0) {
        // decoyed: it chases the flare as it falls away behind you, and bursts when it reaches it
        TANK_V2.copy(F.p).sub(s.p);
        const fd = TANK_V2.length(),
          sp = s.vel.length();
        if (fd < 8) s.t = 99;
        else {
          TANK_V2.divideScalar(fd);
          TANK_D.copy(s.vel).divideScalar(sp);
          const ang = TANK_D.angleTo(TANK_V2);
          if (ang > 1e-4) {
            const k = Math.min(1, ((s.turn || 1.1) * 2 * dt) / ang);
            s.vel.copy(TANK_D.lerp(TANK_V2, k).normalize().multiplyScalar(sp));
          }
        }
      } else if (L && !L.dead && VEHICLES.includes(L) && s.t > 0.15) {
        const sp = s.vel.length(),
          tgo = Math.min(2, s.p.distanceTo(L.pos) / sp);
        TANK_V2.set(L.pos.x + L.vel.x * tgo, L.pos.y + 1.5 + (L.vy || 0) * tgo, L.pos.z + L.vel.z * tgo)
          .sub(s.p)
          .normalize();
        TANK_D.copy(s.vel).divideScalar(sp);
        const ang = TANK_D.angleTo(TANK_V2);
        if (ang > 1e-4) {
          const k = Math.min(1, ((s.turn || 1.1) * dt) / ang);
          s.vel.copy(TANK_D.lerp(TANK_V2, k).normalize().multiplyScalar(sp));
        }
      }
      // the motor's flare at the tail, and a white trail of smoke hanging behind it
      if (s.t < 1.5) FX_spawn(FX_KIND.mflash, s.p.x, s.p.y, s.p.z, 0, 0, 0).s = 4.5;
      if ((s.trail -= dt) <= 0) {
        s.trail = MOBILE ? 0.06 : 0.035;
        FX_spawn(FX_KIND.tire, s.p.x, s.p.y, s.p.z, rand(-0.3, 0.3), rand(0, 0.4), rand(-0.3, 0.3)).s = 1.2;
      }
    } else s.vel.y -= 3 * dt;
    const sp = s.vel.length(),
      step = sp * dt;
    TANK_D.copy(s.vel).divideScalar(sp);
    // what it meets this frame (the tank that fired it is left out: it is the player's)
    WPN_castSkip = s.v;
    WPN_cast(s.p, TANK_D, 0, step);
    WPN_castSkip = null;
    const H = WPN_HIT;
    // a rocket's proximity fuse: one passing within a few metres of an aircraft in the air goes off beside it (a
    // direct hit on a moving helicopter at a hundred metres and more is down to luck). Yours, for any aircraft
    // but your own; the army's, only for the one you are flying
    if (rocket && !s.decoy)
      for (const o of VEHICLES) {
        if (o === s.v || (s.ai ? o !== PL.veh : o === PL.veh)) continue;
        if (o.dead || o.ground || (o.kind !== 'heli' && o.kind !== 'plane')) continue;
        const cx = o.pos.x - s.p.x,
          cy = o.pos.y + 1.5 - s.p.y,
          cz = o.pos.z - s.p.z,
          t = clamp(cx * TANK_D.x + cy * TANK_D.y + cz * TANK_D.z, 0, H.kind ? H.t : step),
          ex = cx - TANK_D.x * t,
          ey = cy - TANK_D.y * t,
          ez = cz - TANK_D.z * t;
        if (ex * ex + ey * ey + ez * ez < 6 * 6) {
          H.kind = 'veh';
          H.obj = o;
          H.t = t;
          H.x = s.p.x + TANK_D.x * t;
          H.y = s.p.y + TANK_D.y * t;
          H.z = s.p.z + TANK_D.z * t;
          break;
        }
      }
    const water = isWater(s.p.x, s.p.z) && s.p.y + TANK_D.y * step < WATER_Y;
    if (H.kind || water || s.t > (rocket ? s.life || 4 : 2.6)) {
      s.on = false;
      s.m.visible = false;
      if (water && !H.kind) {
        for (let i = 0; i < 5; i++)
          emit(
            'spray',
            s.p.x + rand(-0.8, 0.8),
            WATER_Y + 0.05,
            s.p.z + rand(-0.8, 0.8),
            0,
            9 + i * 2,
            0,
            12,
          );
        sfx('splash', Math.hypot(s.p.x - camera.position.x, s.p.z - camera.position.z));
        WPN_alarm(null, s.p.x, s.p.z, s.ai);
      } else if (H.kind)
        TANK_boom(H.x - TANK_D.x * 0.4, H.y - TANK_D.y * 0.4, H.z - TANK_D.z * 0.4, H, rocket, s.ai);
      else if (s.decoy && s.t >= 99) explode(s.p.x, s.p.y, s.p.z, 0.5); // it found the flare: a burst in the sky
      continue;
    }
    s.p.addScaledVector(TANK_D, step);
    // the tracer: a streak behind the shell
    s.m.position.copy(s.p);
    s.m.lookAt(s.p.x + TANK_D.x, s.p.y + TANK_D.y, s.p.z + TANK_D.z);
    if (rocket) s.m.scale.set(0.14, 0.14, 1.1);
    else s.m.scale.set(0.09, 0.09, Math.min(6, step * 1.5));
  }
}
function TANK_boom(x, y, z, H, rocket, ai) {
  // a direct hit on a vehicle destroys it (another tank only takes a bad knock); then the blast all round
  // (but one of the army's rockets into what you are driving sets it on fire, which gives you a few seconds to
  // jump out before it goes up)
  if (H.kind === 'veh' && H.obj && !H.obj.dead) {
    if (H.obj.def.tank) H.obj.damage(rocket ? 300 : 450);
    else if (ai && H.obj === PL.veh) H.obj.damage(1e4);
    else blowUp(H.obj);
  }
  if (rocket) NADE_blast(x, y, z, 8.5, 0.8, 'Caught in a rocket blast', ai);
  else NADE_blast(x, y, z, 11, 1.2, 'Caught in a tank shell blast');
  if (H.kind === 'world')
    for (let i = 0; i < 10; i++) emit('chunk', x, y, z, rand(-6, 6), rand(2, 8), rand(-6, 6), 1);
}
// crushing: a car the tank drives into is shoved, then flattened and driven over
function TANK_crush(v, vF, dt) {
  const f = Math.sin(v.h),
    c = Math.cos(v.h),
    dir = Math.sign(vF);
  for (const o of VEHICLES) {
    if (o === v || o.kind !== 'car' || o.def.tank || o.crushed) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    if (dx * dx + dz * dz > 64) continue;
    const along = dx * f + dz * c,
      side = -dx * c + dz * f;
    if (
      along * dir < 1.2 ||
      Math.abs(along) > 3.8 + o.def.len * 0.45 ||
      Math.abs(side) > 1.75 + o.def.wid * 0.3
    )
      continue;
    o.crushT = (o.crushT || 0) + dt * Math.min(2, Math.abs(vF) / 3);
    o.vis.scale.y = Math.max(0.42, 1 - o.crushT * 1.6);
    if (!o.crushSnd) {
      o.crushSnd = true;
      sfx('crash', Math.hypot(o.pos.x - camera.position.x, o.pos.z - camera.position.z));
      emit('spark', o.pos.x, o.pos.y + 0.8, o.pos.z, 0, 2, 0, 8);
      emit('chip', o.pos.x, o.pos.y + 1, o.pos.z, 0, 2, 0, 10);
    }
    if (o.crushT > 0.36) {
      // flat: a wreck now, though not a burning one, and the tank rides up over it
      o.crushed = true;
      o.dead = true;
      o.health = 0;
      o.burn = 0;
      o.vel.set(0, 0, 0);
      o.vis.scale.y = 0.38;
      // the wheels burst and splay out under it
      if (o.wg) {
        o.wg.scale.y = 0.62;
        for (const w of o.wheels) w.parent.rotation.z = (w.parent.position.x > 0 ? -1 : 1) * 0.45;
      }
      VH_dropRider(o);
      if (o.lamps) {
        o.lamps.glowF.visible = o.lamps.glowR.visible = false;
        o.lamps = null;
      }
      if (v === PL.veh) {
        CAM.shake = Math.min(1, CAM.shake + 0.35);
        if (o.driver === 'ai' || o.def.police) WPN_crime(o.def.police ? 4 : 3, 'Crushed a car with a tank');
      }
    }
  }
  // riding over flattened cars: up and over each one
  for (const o of VEHICLES) {
    if (!o.crushed) continue;
    const dx = o.pos.x - v.pos.x,
      dz = o.pos.z - v.pos.z;
    if (dx * dx + dz * dz > 30) continue;
    const along = dx * f + dz * c,
      side = -dx * c + dz * f;
    if (Math.abs(along) < 3.6 && Math.abs(side) < 2)
      v.tk.lift = Math.max(v.tk.lift, 0.32 * (1 - Math.abs(along) / 3.6));
  }
}
// the HUD while you are in the tank: the main gun, loaded or loading; the crosshair where the barrel points
let TANK_mgUI = false;
function TANK_hud(v) {
  const el = $('UI_wpn');
  const on = !!v && !v.dead;
  $('touch').classList.toggle('ordnance', on);
  // in the tank the drive-by button works the machine gun
  const mg = on && !!v.def.tank;
  if (mg !== TANK_mgUI) {
    TANK_mgUI = mg;
    $('touch').classList.toggle('tankmg', mg);
    const sp = document.querySelector('#touch .tb.dby span');
    if (sp) sp.textContent = mg ? 'MG' : 'SHOOT';
  }
  $('touch').classList.toggle('jet', on && !!v.def.jet);
  if (!el) return;
  if (!on) {
    if (TANK_hudKey) {
      TANK_hudKey = '';
      WPN_hud(true);
      const box = $('UI_lock');
      if (box) box.hidden = true;
    }
    return;
  }
  if (v.def.jet) {
    JET_hud(v);
    TANK_pipper(v, 1000);
    return;
  }
  if (v.def.fireTruck) {
    const M = v.mon,
      w = Math.ceil(M.water * 100),
      key = 'ft' + w;
    if (key !== TANK_hudKey) {
      TANK_hudKey = key;
      el.hidden = false;
      el.classList.toggle('empty', w <= 0);
      el.innerHTML = `<span class="nm">Water cannon</span><span class="am"><b>${w}%</b></span>`;
    }
    // the crosshair where the jet falls
    const xh = $('UI_xh');
    if (!xh) return;
    TANK_V.set(M.ix, M.iy, M.iz).project(camera);
    xh.hidden = !M.hit || TANK_V.z >= 1;
    if (xh.hidden) return;
    xh.classList.remove('lock', 'hit');
    xh.style.transform = `translate(${((TANK_V.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-TANK_V.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
    return;
  }
  const heli = v.kind === 'heli',
    R = heli ? HELI_rk(v) : null;
  const left = heli ? R.reload : v.tk.reload,
    ready = left <= 0;
  const key =
    (heli ? 'rk' + R.n + '|' + FLR.n : 'tank' + v.tk.belt + (v.tk.mgRe > 0)) +
    (ready ? 1 : Math.ceil(left * 4));
  if (key !== TANK_hudKey) {
    TANK_hudKey = key;
    el.hidden = false;
    el.classList.remove('empty');
    el.innerHTML = heli
      ? `<span class="nm">Rockets</span><span class="am"><b>${ready ? R.n : left.toFixed(1) + ' s'}</b></span>` +
        FLR_hud()
      : `<span class="nm">Main gun</span><span class="am"><b>${ready ? 'READY' : left.toFixed(1) + ' s'}</b></span>` +
        `<span class="nm">MG</span><span class="am"><b>${v.tk.mgRe > 0 ? 'BELT' : v.tk.belt === undefined ? TANK_BELT : v.tk.belt}</b></span>`;
  }
  TANK_pipper(v, 500);
}
// the crosshair where the weapon's line meets something (the jet's pipper, the gun's or the rockets' aim point)
function TANK_pipper(v, range) {
  const xh = $('UI_xh');
  if (!xh) return;
  if (v.def.jet) JET_gunLine(v, TANK_V, TANK_D);
  else if (v.kind === 'heli') HELI_aimLine(v, TANK_V, TANK_D);
  else TANK_muzzle(v, TANK_V, TANK_D);
  WPN_cast(TANK_V, TANK_D, 0, range);
  TANK_V.set(WPN_HIT.x, WPN_HIT.y, WPN_HIT.z).project(camera);
  if (TANK_V.z >= 1) {
    xh.hidden = true;
    return;
  }
  xh.hidden = false;
  xh.classList.remove('lock', 'hit');
  xh.style.transform = `translate(${((TANK_V.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-TANK_V.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
}
function TANK_update(dt) {
  TANK_shells(dt);
  const pv = PL.veh,
    v =
      pv &&
      STATE === 'play' &&
      (pv.def.tank || pv.def.jet || pv.def.fireTruck || (pv.def.army && pv.kind === 'heli'))
        ? pv
        : null;
  if (v && v.kind === 'heli') HELI_tick(v, dt);
  else if (v && v.def.jet) JET_weapons(v, dt);
  else if (v && v.def.fireTruck) FT_cannon(v, dt);
  if (!v || !v.def.fireTruck) {
    FT_spray = 0;
    if (FT_ROPE) FT_ROPE.visible = false;
  }
  FTR_update(dt);
  MW_update(dt);
  FLR_update(dt);
  TANK_hud(v);
}

/* ---- the army helicopter's rockets: two seven-tube pods under the stub wings, fired in turn from either side
   straight along the nose (dip the nose to bring them onto a target, as real attack pilots do). Fourteen, then
   the pods take a few seconds to reload ---- */
const HELI_RK_N = 14,
  HELI_RK_RELOAD = 6,
  HELI_RK_TOP = 170, // m/s, the motor's top speed
  HELI_RK_DIP = 0.07; // the pods sit angled a little nose-down
let HELI_hint = false;
function HELI_rk(v) {
  if (!v.rk) v.rk = { n: HELI_RK_N, cool: 0, side: 1, reload: 0 };
  return v.rk;
}
// the line the rockets fly, from a pod's mouth along the nose
function HELI_aimLine(v, P, D, side = 0) {
  v.vis.updateWorldMatrix(true, false);
  TANK_M.copy(v.vis.matrixWorld);
  P.set(side * 1.95, 1.3, 0.7).applyMatrix4(TANK_M);
  D.set(0, -Math.sin(HELI_RK_DIP), Math.cos(HELI_RK_DIP)).transformDirection(TANK_M);
}
function HELI_tick(v, dt) {
  const R = HELI_rk(v);
  R.cool -= dt;
  if (R.reload > 0 && (R.reload -= dt) <= 0) {
    R.n = HELI_RK_N;
    sfx('reload');
  }
  if (!HELI_hint) {
    HELI_hint = true;
    toast(
      MOBILE
        ? 'Army helicopter: FIRE launches rockets along the nose.'
        : 'Army helicopter: left click fires rockets along the nose.',
      5200,
    );
  }
  const padFire = PAD.s && PAD.s.b[5] > 0.5;
  const fire = (WPN.trig || touchHeld.fire || padFire) && !IN.blocked;
  // only with the engine up to power and off the ground
  if (!fire || v.dead || R.cool > 0 || R.n <= 0 || v.ground || (v.thr || 0) < 0.6) return;
  R.cool = 0.2;
  R.side = -R.side;
  HELI_aimLine(v, TANK_V, TANK_D, R.side);
  TANK_rocket(TANK_V, TANK_D, 70, v, v.vel).vel.y += v.vy || 0;
  FX_spawn(FX_KIND.mflash, TANK_V.x, TANK_V.y, TANK_V.z, 0, 0, 0).s = 2.4;
  for (let i = 0; i < 3; i++)
    FX_spawn(
      FX_KIND.smoke,
      TANK_V.x - TANK_D.x * 1.5,
      TANK_V.y,
      TANK_V.z - TANK_D.z * 1.5,
      rand(-1, 1),
      rand(0, 1),
      rand(-1, 1),
    );
  sfx('rocket', 0);
  CAM.shake = Math.min(1, CAM.shake + 0.08);
  if (--R.n <= 0) R.reload = HELI_RK_RELOAD;
  WPN.sinceShot = 0;
}

/* ---------------- the army truck: a six-wheel-drive cargo truck for Fort Palmora's motor pool ----------------
   After the real thing's proportions: about 7 m long and 2.45 m wide, a bonnet out front with a flat slatted
   grille, a square cab with a split flat windscreen, big lugged tyres on steel disc wheels (one axle at the
   front, a tandem at the back), drop-side cargo bed under a canvas cover on hoops with the back flap rolled
   up, a spare wheel behind the cab, a fuel tank under the door and an exhaust stack. Flat olive drab */
// flat: for the far version baked into the body, whose material has no tread texture (dark rubber all round)
// pal: [disc, rim, hub] colours for a wheel that is not army steel (the fire engine's polished aluminium)
function TRUCK_wheelGeo(r, w, flat, pal) {
  const key = 'twh' + r + '|' + w + (flat ? 'f' : '') + (pal ? pal.join() : '');
  if (GEO_CACHE[key]) return GEO_CACHE[key];
  const g = new THREE.CylinderGeometry(r, r, w, 20, 1).toNonIndexed();
  const B = VH_geo(),
    p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv,
    torso = g.groups[0];
  for (let i = 0; i < p.count; i++) {
    // axis along x; the tread wraps round (darkened for a lugged off-road tyre), the sidewalls plain rubber
    B.pos.push(-p.getY(i), p.getX(i), p.getZ(i));
    B.nor.push(-n.getY(i), n.getX(i), n.getZ(i));
    const tread = i < torso.start + torso.count,
      R = tread ? VH_UV.tread : VH_UV.white;
    B.uv.push(R[0] + u.getX(i) * (R[2] - R[0]), R[1] + u.getY(i) * (R[3] - R[1]));
    const c = tread && !flat ? 0.55 : 0.12;
    B.col.push(c, c, c * 0.97);
  }
  g.dispose();
  // a steel disc wheel: the rim, the disc with its hand holes, the hub and its nuts (both faces alike)
  for (const s of [-1, 1]) {
    VH_cyl(
      B,
      pal ? pal[0] : TANK_C.od2,
      r * 0.6,
      r * 0.6,
      0.02,
      s * (w / 2 + 0.005),
      0,
      0,
      0,
      0,
      Math.PI / 2,
      16,
    );
    VH_tor(B, pal ? pal[1] : TANK_C.od, r * 0.6, 0.025, s * (w / 2 + 0.01), 0, 0, 0, Math.PI / 2);
    VH_cyl(
      B,
      pal ? pal[2] : TANK_C.steel,
      r * 0.2,
      r * 0.24,
      0.08,
      s * (w / 2 + 0.04),
      0,
      0,
      0,
      0,
      Math.PI / 2,
      10,
    );
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      VH_box(
        B,
        pal ? pal[2] : TANK_C.steel,
        0.04,
        0.035,
        0.035,
        s * (w / 2 + 0.03),
        Math.sin(a) * r * 0.3,
        Math.cos(a) * r * 0.3,
      );
      if (k % 2 === 0)
        VH_cyl(
          B,
          0x15160f,
          0.045,
          0.045,
          0.025,
          s * (w / 2 + 0.012),
          Math.sin(a + 0.4) * r * 0.45,
          Math.cos(a + 0.4) * r * 0.45,
          0,
          0,
          Math.PI / 2,
          8,
        );
    }
  }
  return (GEO_CACHE[key] = VH_build(B));
}
const TRUCK_R = 0.56,
  TRUCK_AX = [2.3, -1.3, -2.7], // axles: the front one, then the rear tandem
  TRUCK_TRACK = 1.0;
function TRUCK_build() {
  if (TANK_GEO.truck) return TANK_GEO.truck;
  const C = TANK_C,
    PI = Math.PI,
    CANVAS = 0x5e5f44,
    B = VH_geo(),
    GL = VH_geo();
  // the chassis rails, the bumper and the tow pintle
  for (const sx of [-1, 1]) VH_box(B, C.steel, 0.14, 0.24, 6.9, sx * 0.48, 0.95, -0.1);
  VH_box(B, C.steel, 2.4, 0.22, 0.16, 0, 1.0, 3.42);
  for (const sx of [-1, 1]) VH_tor(B, C.steel, 0.09, 0.03, sx * 0.62, 0.95, 3.52, 0, PI / 2);
  VH_box(B, C.steel, 0.4, 0.2, 0.16, 0, 0.98, -3.5);
  // the bonnet and grille, the front wings over the wheels and the step under the door
  VH_box(B, C.od, 1.9, 0.78, 1.55, 0, 1.47, 2.55);
  VH_box(B, C.od3, 1.92, 0.04, 1.5, 0, 1.87, 2.55);
  VH_box(B, 0x23241f, 1.5, 0.66, 0.05, 0, 1.42, 3.34);
  for (let k = 0; k < 9; k++) VH_box(B, C.od2, 0.05, 0.66, 0.06, -0.64 + k * 0.16, 1.42, 3.36);
  for (const sx of [-1, 1]) {
    VH_box(B, C.od, 0.42, 0.06, 1.5, sx * 1.12, 1.4, 2.35);
    VH_box(B, C.od, 0.42, 0.42, 0.06, sx * 1.12, 1.2, 3.08);
    VH_box(B, C.steel, 0.45, 0.05, 0.3, sx * 1.15, 0.72, 1.15);
    // headlamps in their bowls on the wings, the blackout lamp and the indicator
    VH_cyl(B, C.od2, 0.15, 0.15, 0.16, sx * 0.82, 1.62, 3.3, PI / 2, 0, 0, 12);
    VH_box(B, 0xd88a2a, 0.1, 0.07, 0.04, sx * 1.12, 1.5, 3.12);
  }
  // the cab: walls, the roof with its hatch, the split windscreen, door windows, mirrors on arms
  VH_box(B, C.od, 2.3, 1.62, 1.3, 0, 1.86, 1.1);
  VH_box(B, C.od3, 2.34, 0.08, 1.36, 0, 2.7, 1.1);
  VH_box(B, C.od2, 0.6, 0.06, 0.6, -0.35, 2.76, 1.0);
  VH_box(B, C.od2, 2.32, 0.08, 0.06, 0, 2.58, 1.76);
  VH_box(B, C.od2, 0.08, 0.58, 0.06, 0, 2.27, 1.76);
  for (const sx of [-1, 1]) {
    VH_box(GL, 0xffffff, 0.98, 0.56, 0.02, sx * 0.55, 2.27, 1.77);
    VH_box(GL, 0xffffff, 0.02, 0.5, 0.72, sx * 1.16, 2.25, 1.15);
    VH_box(B, C.od2, 0.03, 0.04, 0.2, sx * 1.16, 1.9, 0.75);
    VH_tube(B, C.steel, 0.02, [sx * 1.15, 2.35, 1.6], [sx * 1.45, 2.4, 1.65]);
    VH_box(B, 0x1c1d1a, 0.06, 0.34, 0.2, sx * 1.47, 2.3, 1.65);
  }
  // behind the cab: the spare wheel on its carrier, the exhaust stack, the fuel tank under the right door
  VH_cyl(B, C.steel, 0.06, 0.06, 1.95, 0.95, 2.05, 0.38, 0, 0, 0, 8);
  VH_cyl(B, 0x1c1c1a, 0.08, 0.08, 0.12, 0.95, 3.06, 0.38, 0, 0, 0, 8);
  VH_cyl(B, C.od2, 0.26, 0.26, 0.8, -1.0, 0.92, 0.9, PI / 2, 0, 0, 12);
  // the cargo bed: floor, drop sides and tailboard with their hinges, mudguards over the tandem
  VH_box(B, C.od2, 2.44, 0.12, 3.85, 0, 1.3, -1.55);
  for (const sx of [-1, 1]) {
    VH_box(B, C.od, 0.06, 0.55, 3.85, sx * 1.2, 1.62, -1.55);
    for (const z of [-0.3, -1.55, -2.8]) VH_box(B, C.od2, 0.08, 0.5, 0.06, sx * 1.22, 1.62, z);
    VH_box(B, C.od2, 0.5, 0.05, 2.1, sx * 1.05, 1.24, -2.0);
  }
  VH_box(B, C.od, 2.44, 0.55, 0.06, 0, 1.62, -3.45);
  VH_box(B, C.od, 2.44, 0.55, 0.06, 0, 1.62, 0.33);
  // the canvas cover over its hoops: straight sides and a rounded top, the back flap rolled up showing the dark
  // inside, the rope lashings along the bottom
  VH_box(B, CANVAS, 2.42, 0.85, 3.8, 0, 2.31, -1.55);
  const top = new THREE.CylinderGeometry(1.21, 1.21, 3.8, 14, 1, false, -PI / 2, PI)
    .rotateX(PI / 2)
    .scale(1, 0.42, 1);
  top.translate(0, 2.73, -1.55);
  VH_add(B, top, CANVAS);
  top.dispose();
  VH_box(B, 0x16160f, 2.2, 1.0, 0.02, 0, 2.3, -3.46);
  VH_cyl(B, 0x55563c, 0.12, 0.12, 2.3, 0, 2.86, -3.47, 0, 0, PI / 2, 10);
  for (const sx of [-1, 1])
    for (let k = 0; k < 7; k++) VH_box(B, 0x8b7d5a, 0.02, 0.12, 0.03, sx * 1.215, 1.95, 0.1 - k * 0.55);
  for (const z of [0.2, -1.0, -2.2, -3.3]) VH_box(B, 0x4e4f38, 2.44, 0.02, 0.05, 0, 2.735, z);
  // tail lamps and the white serial on the bonnet side
  for (const sx of [-1, 1]) {
    VH_box(B, 0x1d1f22, 0.24, 0.14, 0.05, sx * 0.95, 1.1, -3.5);
    VH_box(B, 0xd9d6c8, 0.005, 0.12, 0.6, sx * 0.96, 1.6, 2.6);
  }
  /* the kit real ones carry: two jerry cans in a rack on the wing (the pressed X on their sides, three handles on
     top), the pioneer tools clamped along a drop side (shovel, axe and pick), rubber mud flaps behind the tandem,
     and the unit's white stencil codes on the bumper */
  {
    const CAN = 0x4a5130;
    for (const z of [1.94, 2.32]) {
      VH_box(B, CAN, 0.165, 0.47, 0.345, 1.12, 1.665, z);
      for (const r of [0.62, -0.62]) VH_box(B, 0x3f4529, 0.012, 0.5, 0.028, 1.205, 1.665, z, r, 0, 0);
      for (const dz of [-0.09, 0, 0.09]) VH_box(B, CAN, 0.03, 0.045, 0.03, 1.12, 1.92, z + dz);
      VH_box(B, CAN, 0.03, 0.03, 0.22, 1.12, 1.95, z);
      VH_cyl(B, CAN, 0.035, 0.035, 0.05, 1.12, 1.925, z + 0.14, 0, 0, 0, 8); // the spout's cap
    }
    VH_box(B, C.steel, 0.2, 0.03, 0.8, 1.12, 1.46, 2.13); // the rack: its floor, its strap and its end posts
    VH_box(B, C.steel, 0.19, 0.03, 0.8, 1.12, 1.74, 2.13);
    for (const z of [1.74, 2.52]) VH_box(B, C.steel, 0.2, 0.32, 0.03, 1.12, 1.6, z);
    // the tools along the left side: wooden helves, steel heads, held in dark clamps
    const WOOD = 0x8a6a42;
    VH_cyl(B, WOOD, 0.02, 0.02, 0.95, -1.27, 1.74, -0.75, PI / 2, 0, 0, 6);
    VH_box(B, C.steel, 0.02, 0.24, 0.3, -1.27, 1.74, -1.38); // the shovel's blade
    VH_box(B, WOOD, 0.03, 0.1, 0.04, -1.27, 1.74, -0.25); // its D-grip
    VH_cyl(B, WOOD, 0.022, 0.022, 0.85, -1.27, 1.5, -2.1, PI / 2, 0, 0, 6);
    VH_box(B, C.steel, 0.03, 0.2, 0.1, -1.27, 1.55, -2.55); // the axe's head
    VH_cyl(B, WOOD, 0.022, 0.022, 0.9, -1.27, 1.78, -2.6, PI / 2, 0, 0, 6);
    VH_box(B, C.steel, 0.03, 0.06, 0.62, -1.27, 1.78, -3.08, 0, 0, 0); // the pick's head, across its helve
    for (const z of [-0.55, -1.1, -1.85, -2.35, -2.9]) VH_box(B, 0x1d1e1b, 0.04, 0.42, 0.04, -1.255, 1.64, z);
    for (const sx of [-1, 1]) {
      VH_box(B, 0x1a1a18, 0.46, 0.55, 0.02, sx * 1.0, 0.72, -3.32); // the mud flaps
      VH_box(B, 0xe6e2d3, 0.005, 0.07, 0.32, sx * 0.85, 1.0, 3.505, 0, PI / 2, 0); // the bumper's codes
      VH_box(B, 0xe6e2d3, 0.005, 0.07, 0.22, sx * 0.4, 1.0, 3.505, 0, PI / 2, 0);
    }
  }
  TANK_dust(B, 1.2, 0.5);
  // lamps (night and braking), as the cars have them
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const sx of [-1, 1]) {
    VH_cyl(HB, 0xffffff, 0.12, 0.12, 0.02, sx * 0.82, 1.62, 3.385, PI / 2, 0, 0, 12);
    VH_box(TB, 0xffffff, 0.16, 0.1, 0.04, sx * 0.95, 1.1, -3.53);
    VH_quad(GF, 1, 0.6, 0.5, sx * 0.82, 1.62, 3.42, 'f');
    VH_quad(GR, 1, 0.7, 0.55, sx * 0.95, 1.1, -3.57, 'b');
  }
  VH_quad(GF, 0.22, 4.6, 12, 0, 0.06, 3.5 + 6, 'u');
  const body = VH_build(B);
  // far away: the wheels baked into the body, so a parked truck is one draw (as the cars do)
  const far = VH_geo();
  far.pos.push(...B.pos);
  far.nor.push(...B.nor);
  far.uv.push(...B.uv);
  far.col.push(...B.col);
  const wg = TRUCK_wheelGeo(TRUCK_R, 0.42, true);
  for (const z of TRUCK_AX)
    for (const sx of [-1, 1]) {
      const p = wg.attributes.position.array;
      for (let i = 0; i < p.length; i += 3)
        far.pos.push(p[i] + sx * TRUCK_TRACK, p[i + 1] + TRUCK_R, p[i + 2] + z);
      far.nor.push(...wg.attributes.normal.array);
      far.uv.push(...wg.attributes.uv.array);
      far.col.push(...wg.attributes.color.array);
    }
  return (TANK_GEO.truck = {
    body,
    far: VH_build(far),
    glass: VH_build(GL),
    head: VH_build(HB),
    tail: VH_build(TB),
    glowF: VH_build(GF),
    glowR: VH_build(GR),
  });
}
function buildTruck(v) {
  const G = TRUCK_build();
  v.trimMesh = VH_mesh(v.vis, G.body, TANK_MAT, true);
  v.trimGeo = [G.body, G.far];
  VH_mesh(v.vis, G.glass, VH_MAT.side);
  VH_lampSet(
    v,
    VH_mesh(v.vis, G.head, VH_MAT.headOff),
    VH_mesh(v.vis, G.tail, VH_MAT.tailOff),
    VH_mesh(v.vis, G.glowF, VH_MAT.glowF),
    VH_mesh(v.vis, G.glowR, VH_MAT.glowR),
  );
  // the wheels on their own group, as a car's, so they turn, steer (the front pair) and roll
  v.wg = new THREE.Group();
  v.root.add(v.wg);
  const wg = TRUCK_wheelGeo(TRUCK_R, 0.42);
  for (const z of TRUCK_AX)
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group();
      piv.position.set(sx * TRUCK_TRACK, TRUCK_R, z);
      v.wg.add(piv);
      v.wheels.push(VH_mesh(piv, wg, VH_MAT.trim, false));
      if (z > 0) v.steerPivots.push(piv);
    }
  v.seat = { x: 0.5, y: 1.22, z: 1.0 };
  v.radius = 1.25;
  v.half = 2.25;
}

/* ---------------- the fire engine: Palmora Fire Department's pumper ----------------
   After a US custom-cab pumper's proportions (not any one maker's), about 8.6 m long: a flat-fronted crew cab
   with a white roof and a big split windscreen over a chrome grille, quad headlamps and an extended bumper with
   the siren and its speaker; the front axle under the front doors. Behind the cab the pump panel with its
   gauges, valves and outlets; then the body, roller-shutter lockers down both sides, the extension ladder
   racked along the top, the hose bed and the tailboard step at the back. Fire-engine red, a white stripe,
   gold lettering on the doors, air horns on the roof */
const FT_R = 0.52,
  FT_AX = [3.3, -2.4],
  FT_TRACK = 0.98;
const FT_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.22 });
const FT_WHEEL = [0xd3d7dc, 0xe8ebee, 0xb9bec5];
function FT_build() {
  if (TANK_GEO.fire) return TANK_GEO.fire;
  const PI = Math.PI,
    RED = 0xb0121a,
    WHITE = 0xf2f2ef,
    CHROME = 0xdfe3e8,
    ALU = 0xc3c8ce,
    ALU2 = 0x8f959c,
    BLK = 0x1a1b1d,
    DARK = 0x26282c,
    HOSE = 0xd9c48f;
  const B = VH_geo(),
    GL = VH_geo(),
    DC = VH_geo();
  // the frame rails, under it all
  for (const sx of [-1, 1]) VH_box(B, BLK, 0.14, 0.24, 8.0, sx * 0.5, 0.78, 0);
  // the cab, z 2.0 to 4.3: below the windows, cut round the front wheel (2.7 to 3.9)
  VH_box(B, RED, 2.5, 0.9, 2.3, 0, 1.57, 3.15);
  VH_box(B, RED, 2.5, 0.3, 0.4, 0, 0.97, 4.1);
  VH_box(B, RED, 2.5, 0.3, 0.7, 0, 0.97, 2.35);
  VH_box(B, BLK, 2.3, 0.3, 1.2, 0, 0.97, 3.3); // the dark wheel well behind the arch
  // window level: dark inside behind the glass, the pillars, the band over the windows, the white roof
  VH_box(B, DARK, 2.44, 0.72, 2.2, 0, 2.39, 3.15);
  VH_box(B, RED, 2.52, 0.86, 0.15, 0, 2.43, 3.125);
  VH_box(B, RED, 2.52, 0.86, 0.15, 0, 2.43, 2.075);
  for (const sx of [-1, 1]) VH_box(B, RED, 0.12, 0.86, 0.12, sx * 1.2, 2.43, 4.24);
  VH_box(B, RED, 2.52, 0.12, 2.3, 0, 2.8, 3.15);
  VH_box(B, WHITE, 2.52, 0.16, 2.32, 0, 2.94, 3.15);
  VH_box(B, WHITE, 2.4, 0.04, 2.2, 0, 3.03, 3.15);
  // glass: the split windscreen, the front and crew door windows
  VH_box(GL, 0xffffff, 2.28, 0.76, 0.02, 0, 2.39, 4.3);
  VH_box(B, BLK, 0.07, 0.78, 0.04, 0, 2.39, 4.31);
  for (const sx of [-1, 1]) {
    VH_box(GL, 0xffffff, 0.02, 0.68, 0.9, sx * 1.255, 2.39, 3.65);
    VH_box(GL, 0xffffff, 0.02, 0.68, 0.88, sx * 1.255, 2.39, 2.6);
    // door seams, handles, the crew step and the mirror on its arm
    for (const z of [3.18, 4.12, 2.15, 3.07]) VH_box(B, 0x6e0b10, 0.012, 1.6, 0.012, sx * 1.252, 1.85, z);
    VH_box(B, CHROME, 0.02, 0.04, 0.18, sx * 1.258, 1.98, 3.3);
    VH_box(B, CHROME, 0.02, 0.04, 0.18, sx * 1.258, 1.98, 2.25);
    VH_box(B, ALU, 0.32, 0.05, 0.62, sx * 1.12, 0.74, 2.4);
    VH_tube(B, CHROME, 0.02, [sx * 1.25, 2.28, 4.05], [sx * 1.52, 2.34, 4.05]);
    VH_box(B, BLK, 0.08, 0.44, 0.22, sx * 1.55, 2.3, 4.05);
    VH_box(B, 0xc9d3dc, 0.005, 0.38, 0.17, sx * 1.55 - sx * 0.042, 2.3, 4.05);
    // the white stripe round the cab, and the gold lettering on the front doors
    VH_box(B, WHITE, 0.01, 0.12, 2.3, sx * 1.254, 1.38, 3.15);
    VH_box(DC, 0xffffff, 0.004, 0.24, 0.8, sx * 1.258, 1.68, 3.65, 0, 0, 0, VH_UV.fire, sx > 0 ? 0 : 1);
  }
  VH_box(B, WHITE, 2.5, 0.12, 0.01, 0, 1.38, 4.304);
  // the front: chrome grille with its bars, quad headlamps in chrome bezels, indicators, the extended bumper
  // with a diamond-plate tray, the siren speaker and the chrome mechanical siren, tow eyes
  VH_box(B, CHROME, 1.3, 0.66, 0.04, 0, 1.67, 4.32);
  VH_box(B, DARK, 1.18, 0.56, 0.03, 0, 1.67, 4.335);
  for (let k = 0; k < 6; k++) VH_box(B, CHROME, 1.18, 0.025, 0.03, 0, 1.44 + k * 0.092, 4.35);
  for (const sx of [-1, 1]) {
    VH_box(B, CHROME, 0.52, 0.26, 0.04, sx * 0.93, 1.6, 4.32);
    VH_box(B, 0xe0901c, 0.22, 0.08, 0.03, sx * 0.93, 1.38, 4.32);
    VH_tor(B, CHROME, 0.07, 0.025, sx * 0.85, 0.8, 4.64, 0, PI / 2);
  }
  VH_box(B, CHROME, 2.56, 0.3, 0.34, 0, 0.84, 4.48);
  VH_box(B, ALU, 2.3, 0.04, 0.3, 0, 1.0, 4.48);
  VH_box(B, BLK, 0.34, 0.22, 0.08, 0.55, 0.84, 4.68);
  VH_cyl(B, CHROME, 0.13, 0.13, 0.24, -0.6, 0.86, 4.66, PI / 2, 0, 0, 12);
  VH_cyl(B, DARK, 0.1, 0.1, 0.01, -0.6, 0.86, 4.785, PI / 2, 0, 0, 12);
  // the roof: the light bar's base and two chrome air horns
  VH_box(B, BLK, 2.1, 0.06, 0.32, 0, 3.08, 3.95);
  for (const sx of [-1, 1]) VH_cyl(B, CHROME, 0.085, 0.03, 0.5, sx * 0.55, 3.12, 3.45, PI / 2, 0, 0, 10);
  // the pump panel behind the cab: brushed panel, gauges, valve handles and two capped outlets each side
  VH_box(B, RED, 2.5, 1.95, 0.75, 0, 1.85, 1.575);
  for (const sx of [-1, 1]) {
    VH_box(B, ALU, 0.02, 1.0, 0.66, sx * 1.255, 1.95, 1.575);
    for (const [y, z] of [
      [2.25, 1.38],
      [2.25, 1.6],
      [2.25, 1.8],
      [2.02, 1.48],
      [2.02, 1.7],
    ]) {
      VH_cyl(B, CHROME, 0.055, 0.055, 0.03, sx * 1.27, y, z, 0, 0, PI / 2, 10);
      VH_cyl(B, 0xf4f4ef, 0.045, 0.045, 0.01, sx * 1.287, y, z, 0, 0, PI / 2, 10);
    }
    for (const z of [1.4, 1.58, 1.76]) VH_box(B, CHROME, 0.07, 0.03, 0.03, sx * 1.29, 1.72, z);
    for (const z of [1.42, 1.74]) {
      VH_cyl(B, CHROME, 0.085, 0.085, 0.14, sx * 1.32, 1.3, z, 0, 0, PI / 2, 12);
      VH_cyl(B, 0x7a6a3a, 0.09, 0.09, 0.03, sx * 1.4, 1.3, z, 0, 0, PI / 2, 8);
    }
  }
  // the body, z -4.3 to 1.2: cut round the rear wheels (-3.0 to -1.8), the lockers down each side
  VH_box(B, RED, 2.5, 1.7, 5.5, 0, 1.97, -1.55);
  VH_box(B, RED, 2.5, 0.3, 1.3, 0, 0.97, -3.65);
  VH_box(B, RED, 2.5, 0.3, 3.0, 0, 0.97, -0.3);
  VH_box(B, BLK, 2.3, 0.3, 1.2, 0, 0.97, -2.4);
  const LOCKERS = [
    [-4.15, -3.08, 0.92],
    [-2.95, -1.85, 1.25],
    [-1.7, 1.08, 0.92],
  ];
  for (const sx of [-1, 1]) {
    for (const [z0, z1, y0] of LOCKERS) {
      const zc = (z0 + z1) / 2,
        zl = z1 - z0,
        y1 = 2.62,
        yc = (y0 + y1) / 2;
      // a roller shutter: brushed aluminium slats, a chrome lift bar along the bottom
      VH_box(B, ALU, 0.02, y1 - y0, zl, sx * 1.257, yc, zc);
      for (let y = y0 + 0.09; y < y1 - 0.02; y += 0.085) VH_box(B, ALU2, 0.024, 0.01, zl, sx * 1.258, y, zc);
      VH_box(B, CHROME, 0.05, 0.05, zl * 0.9, sx * 1.28, y0 + 0.06, zc);
    }
    VH_box(B, WHITE, 0.01, 0.1, 5.5, sx * 1.254, 2.74, -1.55);
    VH_box(B, ALU, 0.3, 0.05, 0.9, sx * 1.12, 0.74, -3.65); // a step ahead of the rear lockers
  }
  // the top: a diamond-plate deck, the two-section extension ladder on its posts, the hose bed at the back
  VH_box(B, ALU2, 2.46, 0.04, 5.5, 0, 2.84, -1.55);
  for (const z of [-3.6, -0.9, 1.0])
    for (const x of [0.32, 1.06]) VH_box(B, BLK, 0.06, 0.18, 0.06, x, 2.95, z);
  for (const [y, w, x] of [
    [3.06, 0.74, 0.69],
    [3.14, 0.6, 0.69],
  ]) {
    for (const s of [-1, 1]) VH_box(B, ALU, 0.05, 0.08, 6.3, x + (s * w) / 2, y, -1.3);
    for (let z = -4.3; z <= 1.7; z += 0.3)
      VH_cyl(B, ALU, 0.017, 0.017, w, x, y, z + (y > 3.1 ? 0.15 : 0), 0, 0, PI / 2, 6);
  }
  VH_box(B, DARK, 1.0, 0.16, 2.5, -0.55, 2.93, -3.0);
  for (let k = 0; k < 4; k++) VH_box(B, HOSE, 0.92, 0.035, 2.45, -0.55, 2.88 + k * 0.045, -3.0);
  // the back: the hose bed's opening with the folds of hose, a rear locker, lamp stacks, the tailboard step
  VH_box(B, DARK, 2.2, 0.5, 0.04, 0, 2.5, -4.31);
  for (let k = 0; k < 5; k++) VH_box(B, HOSE, 2.06, 0.06, 0.05, 0, 2.31 + k * 0.09, -4.32);
  VH_box(B, ALU, 1.3, 1.0, 0.02, 0, 1.55, -4.31);
  for (let y = 1.12; y < 2.04; y += 0.085) VH_box(B, ALU2, 1.3, 0.01, 0.024, 0, y, -4.32);
  for (const sx of [-1, 1]) {
    VH_box(B, BLK, 0.36, 1.0, 0.05, sx * 1.0, 1.45, -4.31);
    VH_box(B, 0xe0901c, 0.26, 0.18, 0.03, sx * 1.0, 1.45, -4.34);
    VH_box(B, 0xe4e6e8, 0.26, 0.14, 0.03, sx * 1.0, 1.2, -4.34);
    VH_box(B, 0x9a1010, 0.26, 0.06, 0.02, sx * 1.0, 1.04, -4.34);
  }
  VH_box(B, ALU, 2.4, 0.06, 0.5, 0, 0.8, -4.5);
  VH_box(B, BLK, 2.4, 0.18, 0.06, 0, 0.7, -4.73);
  // lamps (night and braking), as the cars have them
  const HB = VH_geo(),
    TB = VH_geo(),
    GF = VH_geo(),
    GR = VH_geo();
  for (const sx of [-1, 1]) {
    for (const dx of [-0.12, 0.12]) VH_box(HB, 0xffffff, 0.2, 0.18, 0.02, sx * 0.93 + dx, 1.6, 4.345);
    VH_box(TB, 0xffffff, 0.26, 0.24, 0.03, sx * 1.0, 1.72, -4.34);
    VH_quad(GF, 1, 0.7, 0.5, sx * 0.93, 1.6, 4.37, 'f');
    VH_quad(GR, 1, 0.7, 0.6, sx * 1.0, 1.72, -4.37, 'b');
  }
  VH_quad(GF, 0.22, 4.8, 12, 0, 0.06, 4.5 + 6, 'u');
  /* the deck gun (a monitor) on the pump house just behind the cab: a red pedestal and chrome swivel that turn
     (MY, about its foot), then the elbow, a tapered chrome barrel and a brass smooth-bore tip with the tiller
     handle behind, which pitch up and down (MP, about the trunnion) */
  const MY = VH_geo(),
    MP = VH_geo();
  VH_box(B, ALU2, 0.5, 0.06, 0.5, -0.55, 2.89, 1.15);
  VH_cyl(MY, RED, 0.11, 0.15, 0.24, 0, 0.12, 0, 0, 0, 0, 12);
  VH_cyl(MY, CHROME, 0.16, 0.16, 0.05, 0, 0.26, 0, 0, 0, 0, 14);
  VH_cyl(MY, RED, 0.075, 0.075, 0.18, 0, 0.37, 0, 0, 0, 0, 10);
  VH_cyl(MY, CHROME, 0.055, 0.055, 0.3, 0, 0.48, 0, 0, 0, PI / 2, 8);
  VH_cyl(MP, RED, 0.085, 0.085, 0.24, 0, 0, 0.04, PI / 2, 0, 0, 10);
  VH_cyl(MP, CHROME, 0.05, 0.072, 0.56, 0, 0, 0.44, PI / 2, 0, 0, 10);
  VH_cyl(MP, 0xc79b3c, 0.04, 0.052, 0.12, 0, 0, 0.78, PI / 2, 0, 0, 10);
  VH_cyl(MP, CHROME, 0.075, 0.075, 0.03, 0, 0, 0.17, PI / 2, 0, 0, 12);
  VH_tube(MP, BLK, 0.018, [0, 0.03, -0.08], [0, 0.16, -0.42]);
  VH_tube(MP, BLK, 0.02, [-0.09, 0.16, -0.42], [0.09, 0.16, -0.42]);
  const body = VH_build(B);
  // far away: the wheels baked into the body, so a parked engine is one draw
  const far = VH_geo();
  far.pos.push(...B.pos);
  far.nor.push(...B.nor);
  far.uv.push(...B.uv);
  far.col.push(...B.col);
  const wg = TRUCK_wheelGeo(FT_R, 0.42, true, FT_WHEEL);
  for (const z of FT_AX)
    for (const sx of [-1, 1]) {
      const p = wg.attributes.position.array;
      for (let i = 0; i < p.length; i += 3) far.pos.push(p[i] + sx * FT_TRACK, p[i + 1] + FT_R, p[i + 2] + z);
      far.nor.push(...wg.attributes.normal.array);
      far.uv.push(...wg.attributes.uv.array);
      far.col.push(...wg.attributes.color.array);
    }
  return (TANK_GEO.fire = {
    body,
    far: VH_build(far),
    glass: VH_build(GL),
    decal: VH_build(DC),
    head: VH_build(HB),
    tail: VH_build(TB),
    glowF: VH_build(GF),
    glowR: VH_build(GR),
    monY: VH_build(MY),
    monP: VH_build(MP),
  });
}
function buildFireTruck(v) {
  const G = FT_build();
  v.trimMesh = VH_mesh(v.vis, G.body, FT_MAT, true);
  v.trimGeo = [G.body, G.far];
  VH_mesh(v.vis, G.glass, VH_MAT.side);
  VH_mesh(v.vis, G.decal, VH_MAT.decal);
  VH_lampSet(
    v,
    VH_mesh(v.vis, G.head, VH_MAT.headOff),
    VH_mesh(v.vis, G.tail, VH_MAT.tailOff),
    VH_mesh(v.vis, G.glowF, VH_MAT.glowF),
    VH_mesh(v.vis, G.glowR, VH_MAT.glowR),
  );
  v.wg = new THREE.Group();
  v.root.add(v.wg);
  for (const z of FT_AX) {
    const wg = TRUCK_wheelGeo(FT_R, z > 0 ? 0.34 : 0.48, false, FT_WHEEL);
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group();
      piv.position.set(sx * FT_TRACK, FT_R, z);
      v.wg.add(piv);
      v.wheels.push(VH_mesh(piv, wg, VH_MAT.trim, false));
      if (z > 0) v.steerPivots.push(piv);
    }
  }
  // the light bar on the cab roof, red at the ends and white in the middle, and red lamps on the body's back
  // corners; they flash in turn while the siren is on (see the update)
  v.medLights = [];
  for (const [x, y, z, lit, ph, w] of [
    [0.82, 3.17, 3.95, VMAT.red, 0, 0.42],
    [-0.82, 3.17, 3.95, VMAT.red, 1, 0.42],
    [0.27, 3.17, 3.95, VMAT.red, 1, 0.34],
    [-0.27, 3.17, 3.95, VMAT.lampW, 2, 0.34],
    [1.08, 2.98, -4.2, VMAT.red, 1, 0.22],
    [-1.08, 2.98, -4.2, VMAT.red, 0, 0.22],
  ])
    v.medLights.push({
      m: part(v.vis, BOX, lit === VMAT.red ? VMAT.lensR : VMAT.lensW, x, y, z, w, 0.14, 0.24),
      lit,
      ph,
    });
  v.seat = { x: 0.55, y: 1.42, z: 3.55 };
  v.radius = 1.27;
  v.half = 3.1;
  // the deck gun: it swings round and up to wherever the driver aims (FT_cannon)
  const my = VH_mesh(v.vis, G.monY, FT_MAT, true);
  my.position.set(-0.55, 2.92, 1.15);
  const mp = VH_mesh(my, G.monP, FT_MAT, true);
  mp.position.set(0, 0.48, 0);
  mp.rotation.x = -0.1;
  v.mon = { y: my, p: mp, yaw: 0, pitch: -0.1, water: 1, ix: 0, iy: 0, iz: 0, hit: false };
}

/* ---- the fire engine's water cannon: hold fire and the deck gun swings onto where you aim, its jet arcing
   up to 40 m. The jet puts out fires and burning cars it falls on, knocks people off their feet (an officer
   hosed down is a crime) and shoves bikes and light cars. The tank holds about 25 s of water and refills
   slowly while the gun is shut ---- */
const FT_JET = 25, // m/s at the tip
  FT_REACH = 40,
  FT_TIP = 0.84; // the tip's distance along the barrel from the trunnion
let FT_spray = 0,
  FT_hint = false;
const FT_P = new THREE.Vector3(),
  FT_D = new THREE.Vector3(),
  FT_LOW = [];
/* the jet itself: a tube of water following the arc from the tip, thin and solid there, swelling, wavering and
   fading as it breaks up towards where it lands. One mesh, rebuilt in place each frame while the gun sprays */
const FT_RING = 20,
  FT_SIDE = 8;
let FT_ROPE = null;
function FT_rope(ox, oy, oz, vx, vy, vz, fl) {
  if (!FT_ROPE) {
    const g = new THREE.BufferGeometry(),
      n = FT_RING * FT_SIDE,
      idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const col = new Float32Array(n * 4);
    for (let r = 0; r < FT_RING; r++)
      for (let k = 0; k < FT_SIDE; k++) {
        const i = (r * FT_SIDE + k) * 4,
          f = r / (FT_RING - 1);
        col[i] = col[i + 1] = col[i + 2] = 1;
        col[i + 3] = f < 0.55 ? 0.78 : 0.78 * (1 - (f - 0.55) / 0.45) ** 1.5;
      }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    for (let r = 0; r < FT_RING - 1; r++)
      for (let k = 0; k < FT_SIDE; k++) {
        const a = r * FT_SIDE + k,
          b = r * FT_SIDE + ((k + 1) % FT_SIDE),
          c = a + FT_SIDE,
          d = b + FT_SIDE;
        idx.push(a, c, b, b, c, d);
      }
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    FT_ROPE = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color: 0xe6f0fa,
        vertexColors: true,
        transparent: true,
        roughness: 0.12,
        metalness: 0,
        depthWrite: false,
      }),
    );
    FT_ROPE.frustumCulled = false;
    FT_ROPE.renderOrder = 2;
    scene.add(FT_ROPE);
  }
  const P = FT_ROPE.geometry.attributes.position.array,
    N = FT_ROPE.geometry.attributes.normal.array;
  // a side vector across the stream (level), and the up one square to it and the stream's heading
  const hl = Math.hypot(vx, vz) || 1,
    sx = vz / hl,
    sz = -vx / hl;
  for (let r = 0; r < FT_RING; r++) {
    const f = r / (FT_RING - 1),
      u = fl * f,
      tx = vx,
      ty = vy - 9.8 * u,
      tz = vz,
      tl = Math.hypot(tx, ty, tz);
    // up = side x tangent
    const ux = (sz * ty) / tl,
      uy = (sx * tz - sz * tx) / tl,
      uz = (-sx * ty) / tl;
    const wob = f * f * 0.18,
      cx = ox + vx * u + Math.sin(T * 23 + r * 1.7) * wob * sx,
      cy = oy + vy * u - 4.9 * u * u + Math.sin(T * 19 + r * 2.3) * wob,
      cz = oz + vz * u + Math.sin(T * 23 + r * 1.7) * wob * sz,
      rad = 0.045 + 0.32 * f * f;
    for (let k = 0; k < FT_SIDE; k++) {
      const a = (k / FT_SIDE) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a),
        nx = sx * c + ux * s,
        ny = uy * s,
        nz = sz * c + uz * s,
        i = (r * FT_SIDE + k) * 3;
      P[i] = cx + nx * rad;
      P[i + 1] = cy + ny * rad;
      P[i + 2] = cz + nz * rad;
      N[i] = nx;
      N[i + 1] = ny;
      N[i + 2] = nz;
    }
  }
  FT_ROPE.geometry.attributes.position.needsUpdate = true;
  FT_ROPE.geometry.attributes.normal.needsUpdate = true;
}
const FT_VEH = [],
  FT_SEG = []; // the low stretches of the jet, x0 z0 x1 z1 each
// squared distance on the ground from (x, z) to the stretch a..b
function FT_segD2(x, z, ax, az, bx, bz) {
  const dx = bx - ax,
    dz = bz - az,
    l = dx * dx + dz * dz,
    u = l > 1e-6 ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0;
  return d2(x, z, ax + dx * u, az + dz * u);
}
let FT_t0 = 0,
  FT_t1 = 1;
// one slab of the test below: narrows [FT_t0, FT_t1] to where a..b lies between lo and hi
function FT_slab(a, b, lo, hi) {
  const d = b - a;
  if (Math.abs(d) < 1e-6) {
    if (a < lo || a > hi) FT_t0 = 2;
    return;
  }
  let u = (lo - a) / d,
    w = (hi - a) / d;
  if (u > w) {
    const q = u;
    u = w;
    w = q;
  }
  if (u > FT_t0) FT_t0 = u;
  if (w < FT_t1) FT_t1 = w;
}
// how far along the step from p to n the water first meets one of FT_VEH's cars (its box, turned with it), 1 if
// it meets none: a slab test in each car's own frame (along it, across it, and up from its floor)
function FT_vehHit(px, py, pz, nx, ny, nz) {
  let best = 1;
  for (const o of FT_VEH) {
    const c = Math.cos(o.h),
      s = Math.sin(o.h),
      ax = px - o.pos.x,
      az = pz - o.pos.z,
      bx = nx - o.pos.x,
      bz = nz - o.pos.z,
      L = o.def.len / 2,
      W = o.def.wid / 2;
    FT_t0 = 0;
    FT_t1 = best;
    FT_slab(ax * s + az * c, bx * s + bz * c, -L, L);
    FT_slab(ax * c - az * s, bx * c - bz * s, -W, W);
    FT_slab(py - o.pos.y, ny - o.pos.y, 0.2, o.def.hgt || 1.5);
    if (FT_t0 <= FT_t1 && FT_t0 < best) best = FT_t0;
  }
  return best;
}
function FT_cannon(v, dt) {
  const M = v.mon;
  if (!M) return;
  if (!FT_hint) {
    FT_hint = true;
    toast(
      MOBILE
        ? 'Fire engine: hold FIRE to spray the water cannon where you aim.'
        : 'Fire engine: hold left click to spray the water cannon where you aim.',
      5200,
    );
  }
  // the aim: where the middle of the screen falls, brought in to the gun's reach
  const A = TANK_aim(v);
  M.p.updateWorldMatrix(true, false);
  FT_P.setFromMatrixPosition(M.p.matrixWorld);
  let dx = A.x - FT_P.x,
    dz = A.z - FT_P.z,
    dy = A.y - FT_P.y,
    D = Math.hypot(dx, dz) || 0.01;
  if (D > FT_REACH) {
    dx *= FT_REACH / D;
    dz *= FT_REACH / D;
    D = FT_REACH;
    dy = groundAt(FT_P.x + dx, FT_P.z + dz) - FT_P.y;
  }
  // the barrel's elevation for the jet to fall there: the lower of the two arcs (or 40 degrees out of reach)
  const v2 = FT_JET * FT_JET,
    disc = v2 * v2 - 9.8 * (9.8 * D * D + 2 * dy * v2);
  const el = clamp(disc >= 0 ? Math.atan((v2 - Math.sqrt(disc)) / (9.8 * D)) : 0.7, -0.35, 0.95);
  const yaw = wrapA(Math.atan2(dx, dz) - v.h);
  const turn = dt * 2.2;
  M.yaw += clamp(wrapA(yaw - M.yaw), -turn, turn);
  M.pitch += clamp(-el - M.pitch, -turn, turn);
  M.y.rotation.y = M.yaw;
  M.p.rotation.x = M.pitch;
  // the jet as the barrel points now: stepped along its arc until it meets the ground or a wall
  M.p.updateWorldMatrix(true, false);
  const E = M.p.matrixWorld.elements;
  FT_D.set(E[8], E[9], E[10]).normalize();
  let px = FT_P.x + FT_D.x * FT_TIP,
    py = FT_P.y + FT_D.y * FT_TIP,
    pz = FT_P.z + FT_D.z * FT_TIP;
  const ox = px,
    oy = py,
    oz = pz,
    vx = FT_D.x * FT_JET,
    vz = FT_D.z * FT_JET;
  let vy = FT_D.y * FT_JET,
    T = 0;
  FT_LOW.length = 0;
  M.hit = false;
  // cars in its reach: the water stops on the first one it meets (it used to pass through, and aimed at a
  // burning car, fell harmlessly behind it)
  FT_VEH.length = 0;
  for (const o of VEHICLES)
    if (
      o !== v &&
      o.vis.visible &&
      !o.sink &&
      d2(o.pos.x, o.pos.z, FT_P.x, FT_P.z) < (FT_REACH + 6) * (FT_REACH + 6)
    )
      FT_VEH.push(o);
  FT_SEG.length = 0;
  for (let i = 0; i < 18; i++) {
    const sx = px,
      sy = py,
      sz = pz;
    const h = 0.12,
      nx = px + vx * h,
      ny = py + vy * h - 4.9 * h * h,
      nz = pz + vz * h,
      gy = groundAt(nx, nz),
      b = Math.min(segBlock(px, py, pz, nx, Math.max(ny, gy), nz), FT_vehHit(px, py, pz, nx, ny, nz));
    if (b < 1 || ny <= gy) {
      const f = b < 1 ? b : clamp((py - groundAt(px, pz)) / Math.max(1e-3, py - ny), 0, 1);
      px += (nx - px) * f;
      py += (ny - py) * f;
      pz += (nz - pz) * f;
      T += h * f;
      M.hit = true;
      if (Math.min(sy, py) - gy < 2.8) FT_SEG.push(sx, sz, px, pz);
      break;
    }
    px = nx;
    py = ny;
    pz = nz;
    vy -= 9.8 * h;
    T += h;
    if (ny - gy < 2.2) FT_LOW.push(nx, nz);
    if (Math.min(sy, ny) - gy < 2.8) FT_SEG.push(sx, sz, nx, nz);
  }
  M.ix = px;
  M.iy = py;
  M.iz = pz;
  const padFire = PAD.s && PAD.s.b[5] > 0.5;
  const fire =
    (WPN.trig || touchHeld.fire || padFire) && !IN.blocked && !v.dead && STATE === 'play' && M.water > 0;
  FT_spray = fire ? 1 : 0;
  if (FT_ROPE) FT_ROPE.visible = !!fire;
  if (!fire) {
    M.water = Math.min(1, M.water + dt / 45);
    return;
  }
  M.water = Math.max(0, M.water - dt / 25);
  if (M.water <= 0) sfx('error');
  FT_rope(ox, oy, oz, vx, FT_D.y * FT_JET, vz, T);
  // drops shed along the arc and off its end, as a real stream frays
  for (let q = MOBILE ? 3 : 1; q < 4; q++) {
    const u = q === 3 ? 0 : rand(0, T);
    FX_spawn(
      FX_KIND.jet,
      ox + vx * u + rand(-0.04, 0.04),
      oy + FT_D.y * FT_JET * u - 4.9 * u * u,
      oz + vz * u + rand(-0.04, 0.04),
      vx,
      FT_D.y * FT_JET - 9.8 * u,
      vz,
    );
  }
  if (!M.hit) return;
  // where it lands: a splash and a haze of spray
  if (Math.random() < dt * 20) emit('spray', px, py + 0.1, pz, -vx * 0.08, rand(2, 4), -vz * 0.08, 2);
  if (Math.random() < dt * 4) emit('mist', px, py + 0.4, pz, 0, rand(0.5, 1.5), 0, 1);
  const ux = vx / FT_JET,
    uz = vz / FT_JET;
  // fires: put out where it falls, and (a little slower) where the low end of the arc passes through the flames,
  // as when it clears a burning car's roof by a hand's breadth
  for (const f of FIRES) {
    if (!f.m.visible || f.t >= f.life) continue;
    let k = d2(f.x, f.z, px, pz) < 3.2 * 3.2 ? 9 : 0;
    for (let q = 0; !k && q < FT_SEG.length; q += 4)
      if (FT_segD2(f.x, f.z, FT_SEG[q], FT_SEG[q + 1], FT_SEG[q + 2], FT_SEG[q + 3]) < 1.8 * 1.8) k = 6;
    if (!k) continue;
    FIRE_douse(f, dt * k);
    if (Math.random() < dt * 8)
      emit('mist', f.x + rand(-1, 1), f.y + 0.6, f.z + rand(-1, 1), 0, rand(1, 2.5), 0, 1);
  }
  // people: knocked off their feet where it falls or where the low end of the arc sweeps through them
  for (const p of PEDS) {
    if (p.dead || p.medic || p.state === 'knocked' || (p.wetT || 0) > T) continue;
    let near = d2(p.x, p.z, px, pz) < 1.6 * 1.6;
    for (let k = 0; !near && k < FT_LOW.length; k += 2) near = d2(p.x, p.z, FT_LOW[k], FT_LOW[k + 1]) < 0.8;
    if (!near) continue;
    p.wetT = T + 1.2;
    if (p.burnT > 0) p.burnT = 0;
    const hp = p.hp === undefined ? 100 : p.hp;
    knockPed(p, ux * 7, uz * 7, 3);
    p.hp = hp - 3;
    p.vy = 1.4;
    if (p.cop) WPN_crime(1, 'Hosed down an officer');
  }
  // vehicles: a burning one is saved after a couple of seconds under it; bikes and cars are shoved along
  for (const o of VEHICLES) {
    if (o === v || o.dead || !o.vel || d2(o.pos.x, o.pos.z, px, pz) > 3 * 3) continue;
    if (o.burn > 0 && (o.wet = (o.wet || 0) + dt) > 1.5) {
      o.burn = 0;
      o.wet = 0;
      emit('mist', o.pos.x, o.pos.y + 1.2, o.pos.z, 0, 2, 0, 3);
    }
    if (o.kind === 'bike' || (o.kind === 'car' && !o.def.tank && !o.def.truck && !o.def.fireTruck)) {
      const k = o.kind === 'bike' ? 4 : 1.6;
      o.vel.x += ux * k * dt;
      o.vel.z += uz * k * dt;
    }
  }
}

/* ---------------- the fighter jet: Fort Palmora's, at the west end of the cross road ----------------
   A single-engine multi-role fighter after the real type's proportions (not any one aircraft): about 15 m long
   and 9.5 m across the wingtip missiles, a slim fuselage with a pointed radome, a bubble canopy well forward,
   round intakes either side of the cockpit, a trapezoid wing swept on its leading edge with strakes running
   forward to the canopy, all-moving tailplanes, one tall fin, two small ventral fins and a single nozzle (with
   the afterburner's flame at full power). Two missiles on the wingtip rails, two more under the wings, a fuel
   tank on the centreline and a tricycle undercarriage. Matte two-tone grey, as air-superiority jets are */
const JET_Y = 1.85; // the fuselage's axis above the ground, wheels down
function JET_build() {
  if (TANK_GEO.jet) return TANK_GEO.jet;
  const PB = VH_geo(),
    A = VH_geo(),
    GL = VH_geo(),
    H = Math.PI / 2;
  const LIGHT = 0xffffff, // the paint as it is
    MID = 0xc9cdd1, // a darker grey on the top panels
    DARK = 0x9ea4aa, // the radome and anti-glare panel
    METAL = 0x3a3c40,
    TYRE = 0x18191b,
    STRUT = 0xa7abb0,
    MSL = 0xe9e9e3;
  // the fuselage, flattened a little top to bottom, and the darker radome over its front
  const FUS = [
    [0.5, -6.9],
    [0.62, -6.4],
    [0.74, -5.4],
    [0.8, -3.5],
    [0.82, -1],
    [0.8, 1.5],
    [0.74, 3],
    [0.64, 4.2],
    [0.5, 5.2],
    [0.34, 6.1],
    [0.18, 6.8],
    [0.05, 7.3],
    [0.001, 7.42],
  ];
  const fus = VH_lathe(FUS, 1, 18).scale(1, 0.88, 1).translate(0, JET_Y, 0);
  VH_smooth(fus, 0.8);
  VH_add(PB, fus, LIGHT);
  fus.dispose();
  const rad = VH_lathe(FUS.slice(9), 1.01, 18).scale(1, 0.88, 1).translate(0, JET_Y, 0);
  VH_add(PB, rad, DARK);
  rad.dispose();
  // the spine behind the canopy, with the fairing that runs into it
  VH_box(PB, MID, 0.56, 0.3, 4.6, 0, JET_Y + 0.68, -1.2);
  VH_ell(PB, MID, 0.4, 0.34, 1.5, 0, JET_Y + 0.6, 1.35);
  // the canopy: a bubble well forward, the cockpit tub and the ejection seat's headrest under it
  const can = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)
    .scale(0.5, 0.62, 1.75)
    .translate(0, JET_Y + 0.5, 3.25);
  VH_add(GL, can, LIGHT);
  can.dispose();
  VH_ell(A, 0x1b1c1e, 0.4, 0.1, 1.45, 0, JET_Y + 0.58, 3.15, 0, 0, 0, 16);
  VH_box(A, 0x2a2b2e, 0.3, 0.4, 0.16, 0, JET_Y + 0.84, 2.38);
  VH_box(A, 0x3a3c40, 0.24, 0.1, 0.17, 0, JET_Y + 0.96, 2.39);
  // seen through the clear canopy: the sills either side, the bow behind the seat, the instrument panel's
  // hood ahead of the pilot with the head-up display's glass standing on it
  for (const sx of [-1, 1]) VH_box(A, 0x2a2c30, 0.05, 0.05, 3.3, sx * 0.47, JET_Y + 0.55, 3.2);
  const bow = new THREE.TorusGeometry(1, 0.05, 5, 14, Math.PI)
    .scale(0.37, 0.46, 1)
    .translate(0, JET_Y + 0.5, 2.05);
  VH_add(A, bow, 0x2a2c30);
  bow.dispose();
  VH_ell(A, 0x16171a, 0.27, 0.08, 0.22, 0, JET_Y + 0.64, 4.02, 0, 0, 0, 12);
  VH_box(A, 0x0c0d0e, 0.36, 0.1, 0.02, 0, JET_Y + 0.62, 3.82, -0.2);
  VH_box(GL, 0xffffff, 0.15, 0.13, 0.008, 0, JET_Y + 0.79, 3.98, -0.35);
  VH_box(PB, DARK, 0.62, 0.04, 1.1, 0, JET_Y + 0.62, 5.0, -0.18); // the anti-glare panel ahead of it
  // the intake under the cockpit, a rounded box with its lower lip thrust forward and a dark mouth, standing off
  // the belly on a splitter plate; it runs back into the fuselage under the wing
  VH_box(PB, LIGHT, 1.08, 0.6, 4.6, 0, JET_Y - 0.78, 1.15);
  VH_ell(PB, LIGHT, 0.54, 0.3, 1.2, 0, JET_Y - 0.78, -1.1);
  VH_box(A, 0x0d0e10, 0.9, 0.44, 0.05, 0, JET_Y - 0.79, 3.47);
  VH_box(PB, LIGHT, 1.08, 0.07, 0.42, 0, JET_Y - 1.045, 3.62);
  VH_box(A, 0x2a2b2e, 0.6, 0.06, 2.2, 0, JET_Y - 0.47, 2.2);
  // the wing (a little anhedral), the strakes forward to the canopy, the tailplanes; low-visibility roundels
  for (const f of [false, true]) {
    const sx = f ? -1 : 1;
    VH_panel(
      PB,
      LIGHT,
      [
        [0.75, 1.4],
        [4.75, -1.55],
        [4.75, -2.55],
        [0.75, -3.3],
      ],
      0.12,
      JET_Y - 0.12,
      -0.03,
      f,
    );
    VH_panel(
      PB,
      MID,
      [
        [0.5, 4.3],
        [1.05, 1.2],
        [0.5, 1.2],
      ],
      0.07,
      JET_Y - 0.05,
      0,
      f,
    );
    VH_panel(
      PB,
      LIGHT,
      [
        [0.55, -5.0],
        [3.1, -6.7],
        [3.1, -7.3],
        [0.55, -7.15],
      ],
      0.08,
      JET_Y - 0.2,
      -0.08,
      f,
    );
    VH_cyl(PB, DARK, 0.42, 0.42, 0.012, sx * 3.0, JET_Y - 0.06 - 3 * 0.03, -1.4, 0, 0, 0, 16);
    // the ventral fins, canted out
    VH_box(PB, MID, 0.06, 0.62, 1.3, sx * 0.48, JET_Y - 0.78, -5.1, 0, 0, sx * 0.4);
    // the wingtip rail and its missile; a pylon under the wing and another
    const tx = sx * 4.86,
      ty = JET_Y - 0.12 - 4.75 * 0.03;
    VH_box(A, 0x6b7076, 0.08, 0.1, 2.2, tx - sx * 0.04, ty, -1.75);
    const msl = (x, y, z) => {
      VH_cyl(A, MSL, 0.064, 0.064, 2.85, x, y, z, H, 0, 0, 8);
      VH_cyl(A, 0x5a5f64, 0.004, 0.064, 0.32, x, y, z + 1.58, H, 0, 0, 8);
      VH_box(A, 0xb9bcbf, 0.32, 0.012, 0.22, x, y, z - 1.25);
      VH_box(A, 0xb9bcbf, 0.012, 0.32, 0.22, x, y, z - 1.25);
      VH_box(A, 0xb9bcbf, 0.2, 0.012, 0.14, x, y, z + 0.9);
      VH_box(A, 0xb9bcbf, 0.012, 0.2, 0.14, x, y, z + 0.9);
    };
    msl(tx + sx * 0.06, ty, -1.65);
    VH_box(A, 0x6b7076, 0.08, 0.26, 1.5, sx * 3.0, JET_Y - 0.36 - 3 * 0.03, -1.4);
    msl(sx * 3.0, JET_Y - 0.56 - 3 * 0.03, -1.3);
    // the main gear: leg, drag brace, wheel and door
    VH_tube(A, STRUT, 0.07, [sx * 0.85, JET_Y - 0.55, -0.9], [sx * 1.3, 0.42, -0.95]);
    VH_tube(A, STRUT, 0.035, [sx * 0.7, JET_Y - 0.6, -1.7], [sx * 1.22, 0.7, -0.95]);
    VH_box(PB, MID, 0.04, 0.85, 1.3, sx * 1.05, 0.95, -0.95, 0, 0, sx * 0.25);
  }
  // the fin, its dark cap and the rudder line
  const fin = new THREE.Shape(
    [
      [-3.9, 0],
      [-6.95, 0],
      [-7.3, 2.75],
      [-6.45, 2.75],
    ].map((p) => new THREE.Vector2(p[0], p[1])),
  );
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.12, bevelEnabled: false });
  fg.rotateY(-H).translate(0.06, JET_Y + 0.55, 0);
  fg.computeVertexNormals();
  VH_add(PB, fg, LIGHT);
  fg.dispose();
  VH_box(A, 0x2a2c30, 0.13, 0.2, 0.9, 0, JET_Y + 3.35, -6.95);
  VH_box(PB, DARK, 0.135, 2.2, 0.03, 0, JET_Y + 1.8, -6.6, -0.12);
  // the nozzle: its outer petals and the dark inside
  VH_cyl(A, METAL, 0.56, 0.47, 1.1, 0, JET_Y, -7.35, H, 0, 0, 16);
  VH_cyl(A, 0x0b0b0c, 0.42, 0.42, 0.06, 0, JET_Y, -7.88, H, 0, 0, 16);
  // the centreline tank on its pylon; the pitot probe on the nose; the nose gear
  VH_ell(PB, MID, 0.34, 0.34, 2.2, 0, JET_Y - 1.36, -1.3);
  VH_box(PB, MID, 0.08, 0.3, 1.2, 0, JET_Y - 1.1, -1.3);
  VH_tube(A, STRUT, 0.02, [0, JET_Y, 7.38], [0, JET_Y, 8.0]);
  VH_tube(A, STRUT, 0.06, [0, JET_Y - 0.55, 4.55], [0, 0.32, 4.72]);
  VH_box(PB, MID, 0.04, 0.5, 0.8, 0.22, 1.1, 4.4);
  // the wheels (baked: they do not turn with the jet parked, and it rolls fast enough not to show)
  const wheel = (r, w, x, y, z) => {
    VH_cyl(A, TYRE, r, r, w, x, y, z, 0, 0, H, 16);
    VH_cyl(A, 0x8d9196, r * 0.6, r * 0.6, w + 0.02, x, y, z, 0, 0, H, 12);
  };
  wheel(0.3, 0.18, 0, 0.3, 4.72);
  for (const sx of [-1, 1]) wheel(0.42, 0.24, sx * 1.33, 0.42, -0.95);
  // the afterburner: a pale blue-white core in a long orange flame, only at full power
  const flame = new THREE.ConeGeometry(0.4, 2.6, 14, 1, true).rotateX(-H).translate(0, 0, -1.3);
  const core = new THREE.ConeGeometry(0.26, 1.1, 12, 1, true).rotateX(-H).translate(0, 0, -0.55);
  TANK_GEO.jet = { paint: VH_build(PB), trim: VH_build(A), glass: VH_build(GL), flame, core };
  return TANK_GEO.jet;
}
/* ---- the cockpit seen from outside: a clear canopy with a faint gold tint (the real thing is coated against
   radar), and the pilot in it: a flight helmet, its tinted visor down and the visor's housing on the brow, an
   olive oxygen mask with its hose, over a sage flight suit and harness. The helmet goes on your own head while
   you fly the jet ---- */
const JET_GLASS = new THREE.MeshStandardMaterial({
  color: 0xb3a98f,
  transparent: true,
  opacity: 0.24,
  roughness: 0.04,
  metalness: 0.55,
  depthWrite: false,
});
// the seated pilot from the waist up, in the jet's own space
function JET_pilotGeo() {
  if (!TANK_GEO.pilot) {
    const B = VH_geo();
    VH_pilotAdd(B, 0, JET_Y - 0.15, 2.88, 0x6b6f55, 0xc4c8cb);
    TANK_GEO.pilot = VH_build(B);
  }
  return TANK_GEO.pilot;
}
// your own helmet: on while you fly the jet, or a police or army helicopter
let JET_myHelmet = null;
function JET_gear(P) {
  const v = PL.state === 'vehicle' ? PL.veh : null,
    on = !!v && (!!v.def.jet || (v.kind === 'heli' && (!!v.def.army || !!v.def.police)));
  if (on && !JET_myHelmet) {
    const B = VH_geo();
    VH_helmetAdd(B, null, 0xc4c8cb);
    JET_myHelmet = new THREE.Mesh(VH_build(B), VH_MAT.gear);
    JET_myHelmet.castShadow = true;
  }
  if (!JET_myHelmet) return;
  if (on && JET_myHelmet.parent !== P.headC) P.headC.add(JET_myHelmet);
  JET_myHelmet.visible = on;
}
// the plume a soft orange (blended normally: added on a bright sky it went to a white spike), the core hot
const JET_FLAME = new THREE.MeshBasicMaterial({
  color: 0xff8a36,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const JET_CORE = new THREE.MeshBasicMaterial({
  color: 0xffd9a0,
  transparent: true,
  opacity: 0.75,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
function buildJet(v) {
  const G = JET_build();
  const paint = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.65, metalness: 0.2 });
  v.paint = paint;
  VH_mesh(v.vis, G.paint, paint, true);
  VH_mesh(v.vis, G.trim, VH_MAT.trim, true);
  VH_mesh(v.vis, G.glass, JET_GLASS);
  // an air force pilot in the seat, shown when one is flying it
  v.pilot = VH_mesh(v.vis, JET_pilotGeo(), VH_MAT.gear);
  v.pilot.visible = false;
  v.ab = new THREE.Mesh(G.flame, JET_FLAME);
  v.ab.add(new THREE.Mesh(G.core, JET_CORE));
  v.ab.position.set(0, JET_Y, -7.9);
  v.ab.visible = false;
  v.vis.add(v.ab);
  // navigation lights: red on the left (+x) strake, green on the right; a strobe on the fin
  const nb = VH_geo();
  VH_quad(nb, { r: 1, g: 0.08, b: 0.05 }, 1.1, 1.1, 1.06, JET_Y - 0.02, 1.4, 's');
  VH_quad(nb, { r: 0.05, g: 1, b: 0.3 }, 1.1, 1.1, -1.06, JET_Y - 0.02, 1.4, 's');
  v.navGlow = VH_mesh(v.vis, VH_build(nb), VH_MAT.glowNav);
  v.navGlow.visible = false;
  const sb = VH_geo();
  VH_quad(sb, 1, 1.4, 1.4, 0, JET_Y + 3.5, -7.0, 's');
  VH_quad(sb, 1, 1.4, 1.4, 0, JET_Y + 3.5, -7.0, 'b');
  v.strobe = VH_mesh(v.vis, VH_build(sb), VH_MAT.glowNav);
  v.strobe.visible = false;
  v.seat = { x: 0, y: JET_Y - 0.15, z: 2.9 };
  v.radius = 2;
  v.half = 6;
  v.gearH = 0;
}
// the afterburner lights at full power, flickering and stretching out as the throttle goes to the stop
function JET_tick(v, dt) {
  v.pilot.visible = v.driver === 'ai' && !v.dead;
  const on = !v.dead && (v.thr || 0) > 0.88;
  v.ab.visible = on;
  if (on) {
    const k = 0.85 + Math.random() * 0.3;
    v.ab.scale.set(k, k, 0.7 + ((v.thr - 0.88) / 0.12) * 0.5 * k);
  }
}

/* ---- the jet's weapons: a rotary cannon in the left wing root, fired along the nose (fly the pipper onto the
   target), and four missiles off the rails. A missile's seeker hunts an aircraft in a narrow cone ahead: hold it
   there a moment and it locks (a box round it and a steady tone), and the missile then flies for it. With no
   lock it flies straight, for a ground target. 400 rounds, re-armed a few seconds after the last; the missiles
   likewise ---- */
const JET_GUN = { dmg: 70, vdmg: 24 },
  JET_RNDS = 400,
  JET_MSL = 4;
let JET_hint = false;
function JET_arm(v) {
  if (!v.jw)
    v.jw = {
      rnd: JET_RNDS,
      msl: JET_MSL,
      cool: 0,
      mcool: 0,
      gunRe: 0,
      mslRe: 0,
      lock: null,
      seek: null,
      seekT: 0,
      snd: 0,
      beep: 0,
    };
  return v.jw;
}
// the gun's line: out of the left wing root, boresighted along the nose
function JET_gunLine(v, P, D) {
  v.vis.updateWorldMatrix(true, false);
  TANK_M.copy(v.vis.matrixWorld);
  P.set(0.9, JET_Y + 0.15, 3.2).applyMatrix4(TANK_M);
  D.set(0, 0, 1).transformDirection(TANK_M);
}
// the seeker: the aircraft nearest the nose within a narrow cone and its range
function JET_seek(v) {
  JET_gunLine(v, TANK_V, TANK_D);
  let best = null,
    ba = 0.3;
  for (const o of VEHICLES) {
    if (o === v || o.dead || o.ground || (o.kind !== 'heli' && o.kind !== 'plane')) continue;
    TANK_V2.set(o.pos.x, o.pos.y + 1.5, o.pos.z).sub(TANK_V);
    const dist = TANK_V2.length(),
      a = TANK_D.angleTo(TANK_V2);
    if (dist < 1100 && a < ba) ((ba = a), (best = o));
  }
  return best;
}
function JET_weapons(v, dt) {
  const W = JET_arm(v);
  W.cool -= dt;
  W.mcool -= dt;
  if (W.gunRe > 0 && (W.gunRe -= dt) <= 0) ((W.rnd = JET_RNDS), sfx('reload'));
  if (W.mslRe > 0 && (W.mslRe -= dt) <= 0) ((W.msl = JET_MSL), sfx('reload'));
  if (!JET_hint) {
    JET_hint = true;
    toast(
      MOBILE
        ? 'Fighter jet: FIRE shoots the cannon, MISSILE launches one. Hold an aircraft ahead to lock on.'
        : 'Fighter jet: left click shoots the cannon, right click launches a missile. Hold an aircraft ahead to lock on.',
      6500,
    );
  }
  // the seeker: a moment on the same aircraft to lock; it drops the lock when the target leaves the cone
  const air = !v.ground && !v.dead;
  const s = air && W.msl > 0 ? JET_seek(v) : null;
  if (s !== W.seek) ((W.seek = s), (W.seekT = 0), (W.lock = null));
  else if (s && !W.lock && (W.seekT += dt) > 0.9) {
    W.lock = s;
    sfx('lockon');
  }
  if (s && (W.beep -= dt) <= 0) {
    W.beep = W.lock ? 0.12 : 0.45;
    sfx('seek');
  }
  if (IN.blocked || v.dead) return;
  const pad = PAD.s && PAD.s.b;
  const gun = WPN.trig || touchHeld.fire || (pad && pad[2] > 0.5);
  const msl = WPN.aimHeld || touchHeld.msl || (pad && pad[1] > 0.5);
  if (gun && W.rnd > 0 && W.cool <= 0) {
    W.cool = 0.05;
    W.rnd--;
    if (W.rnd <= 0) W.gunRe = 6;
    JET_gunLine(v, TANK_V, TANK_D);
    TANK_D.x += rand(-0.005, 0.005);
    TANK_D.y += rand(-0.005, 0.005);
    TANK_D.z += rand(-0.005, 0.005);
    TANK_D.normalize();
    WPN_d.copy(TANK_D);
    WPN_castSkip = v;
    const H = WPN_cast(TANK_V, TANK_D, 1, 1000);
    WPN_castSkip = null;
    if (H.kind) {
      WPN_impact(H, JET_GUN);
      // a 20 mm shell bursts: a flash and a puff where it lands
      FX_spawn(FX_KIND.mflash, H.x, H.y, H.z, 0, 0, 0).s = 1.6;
      if (Math.random() < 0.5) emit('smoke', H.x, H.y + 0.3, H.z, 0, 1, 0, 1);
      if (H.kind === 'ped') WPN_alarm(H.obj, H.x, H.z);
      else if (Math.random() < 0.25) WPN_alarm(null, H.x, H.z);
      AA_blast(H.x, H.y, H.z, 0.5, false, 6);
    }
    WPN_tracer(
      TANK_V,
      H.kind
        ? H
        : { x: TANK_V.x + TANK_D.x * 1000, y: TANK_V.y + TANK_D.y * 1000, z: TANK_V.z + TANK_D.z * 1000 },
    );
    FX_spawn(
      FX_KIND.mflash,
      TANK_V.x + TANK_D.x * 0.6,
      TANK_V.y + TANK_D.y * 0.6,
      TANK_V.z + TANK_D.z * 0.6,
      0,
      0,
      0,
    ).s = 1.3;
    // the gun's tearing buzz: one sound for every few rounds (the rounds come too fast to voice each)
    if ((W.snd = (W.snd + 1) % 3) === 1) sfx('jetgun');
  }
  if (msl && W.msl > 0 && W.mcool <= 0) {
    W.mcool = 0.45;
    W.msl--;
    if (W.msl <= 0) W.mslRe = 9;
    // off the rails in turn: tips first, then the pylons, left and right
    const k = JET_MSL - 1 - W.msl,
      sx = k % 2 ? -1 : 1,
      x = k < 2 ? 4.9 : 3.0;
    v.vis.updateWorldMatrix(true, false);
    TANK_M.copy(v.vis.matrixWorld);
    TANK_V.set(sx * x, JET_Y - (k < 2 ? 0.27 : 0.65), -0.5).applyMatrix4(TANK_M);
    TANK_D.set(0, 0, 1).transformDirection(TANK_M);
    const m = TANK_rocket(TANK_V, TANK_D, 40, v, v.vel, W.lock);
    m.top = 330;
    m.life = 5;
    m.turn = 2.4;
    FX_spawn(FX_KIND.mflash, TANK_V.x, TANK_V.y, TANK_V.z, 0, 0, 0).s = 3;
    sfx('rocket');
  }
}
// the gun's pipper and the lock box over the HUD
function JET_hud(v) {
  const W = JET_arm(v);
  const el = $('UI_wpn');
  const key = 'jet' + W.rnd + '|' + W.msl + '|' + (W.gunRe > 0) + (W.mslRe > 0) + FLR.n;
  if (el && key !== TANK_hudKey) {
    TANK_hudKey = key;
    el.hidden = false;
    el.classList.remove('empty');
    el.innerHTML =
      `<span class="nm">Cannon</span><span class="am"><b>${W.gunRe > 0 ? 'ARMING' : W.rnd}</b></span>` +
      `<span class="nm">Missiles</span><span class="am"><b>${W.mslRe > 0 ? 'ARMING' : W.msl}</b></span>` +
      FLR_hud();
  }
  let box = $('UI_lock');
  if (!box) {
    box = document.createElement('div');
    box.id = 'UI_lock';
    box.innerHTML = '<i></i><span>LOCK</span>';
    $('hud').appendChild(box);
  }
  const T = W.seek;
  if (T && !T.dead) {
    TANK_V2.set(T.pos.x, T.pos.y + 1.5, T.pos.z).project(camera);
    if (TANK_V2.z < 1) {
      box.hidden = false;
      box.classList.toggle('on', W.lock === T);
      box.style.transform = `translate(${((TANK_V2.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((-TANK_V2.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
    } else box.hidden = true;
  } else box.hidden = true;
}

/* ---------------- the army's fighter, scrambled against you in the air ----------------
   Four stars and up with you flying (a plane, a helicopter, the stolen jet), the air force sends a fighter up
   after you. It comes in fast from a long way off, leads you as a fighter pilot does (aims where you will be),
   slows to sit behind you and fires bursts from its cannon when its nose is on you, and launches a missile now
   and then from a distance. The missiles home on you: turn hard across them, or drop flares (army aircraft
   carry them) and most will go for the flares instead. Shoot it down and it goes up, and another is sent */
const FTR = {
    v: null,
    t: 10,
    told: false,
    gunT: 2,
    burst: 0,
    rnd: 0,
    mslT: 7,
    msl: 4,
    probeT: 0,
    climb: false,
    downed: false,
    passT: 0,
    ext: 0, // seconds left extending away after a pass
  },
  FTR_TURN = 0.45, // rad/s: about a 5 g turn at its speed
  FTR_V = new V3(),
  FTR_A = new V3(),
  FTR_Q = new THREE.Quaternion(),
  FTR_E = new THREE.Euler();
function FTR_want() {
  const v = PL.veh;
  return (
    STATE === 'play' &&
    WANTED.level >= 4 &&
    !!v &&
    !v.dead &&
    (v.kind === 'plane' || v.kind === 'heli') &&
    !v.ground &&
    v.pos.y - Math.max(0, groundAt(v.pos.x, v.pos.z, v.pos.y)) > 25
  );
}
function FTR_spawn(me) {
  const a = Math.random() * 6.283,
    x = me.x + Math.cos(a) * 1300,
    z = me.z + Math.sin(a) * 1300;
  const v = new Vehicle('armyjet', x, z, Math.atan2(me.x - x, me.z - z));
  v.pos.y = Math.max(me.y + 60, 170);
  v.root.position.copy(v.pos);
  v.driver = 'ai';
  v.ai = { mode: 'air', fighter: true, tgt: new V3().copy(me), sp: 150 };
  v.dir = new V3(Math.sin(v.h), 0, Math.cos(v.h));
  v.bank = 0;
  v.ground = false;
  v.thr = 1;
  v.spd = 150;
  FTR.v = v;
  FTR.downed = false;
  FTR.gunT = 2;
  FTR.burst = 0;
  FTR.mslT = rand(5, 8);
  FTR.msl = 4;
  FTR.ext = 0;
  if (!FTR.told) {
    FTR.told = true;
    toast(
      `The air force has scrambled a fighter after you! ${
        PL.veh && PL.veh.def.army
          ? MOBILE
            ? 'Tap FLARES when a missile comes, and turn hard.'
            : 'Press V for flares when a missile comes, and turn hard.'
          : 'Turn hard across its missiles, or get down.'
      }`,
      5200,
    );
  }
}
// its flight: along a velocity that turns (at a fighter's rate, no more) towards the point the brain picks,
// banked into the turn; no stalls or throttle to manage. Shot down, the plane model takes over as a wreck
function FTR_fly(v, dt) {
  const A = v.ai;
  FTR_V.copy(A.tgt).sub(v.pos);
  const dist = FTR_V.length() || 1;
  FTR_V.divideScalar(dist);
  const h0 = Math.atan2(v.dir.x, v.dir.z),
    ang = v.dir.angleTo(FTR_V);
  if (ang > 1e-4) {
    FTR_A.crossVectors(v.dir, FTR_V);
    if (FTR_A.lengthSq() < 1e-8) FTR_A.set(0, 1, 0);
    FTR_Q.setFromAxisAngle(FTR_A.normalize(), Math.min(ang, FTR_TURN * dt));
    v.dir.applyQuaternion(FTR_Q).normalize();
  }
  v.dir.y = clamp(v.dir.y, -0.6, 0.7);
  v.dir.normalize();
  v.spd += clamp(A.sp - v.spd, -35 * dt, 16 * dt);
  v.vel.copy(v.dir).multiplyScalar(v.spd);
  v.pos.addScaledVector(v.vel, dt);
  v.h = Math.atan2(v.dir.x, v.dir.z);
  const yawRate = wrapA(v.h - h0) / Math.max(dt, 1e-4);
  v.bank += (clamp(-yawRate / FTR_TURN, -1, 1) * 1.2 - v.bank) * Math.min(1, dt * 3);
  v.q.setFromEuler(FTR_E.set(-Math.asin(v.dir.y), v.h, v.bank, 'YXZ'));
  v.root.quaternion.copy(v.q);
  v.thr = v.spd > 138 ? 1 : 0.8;
  v.ground = false;
}
function FTR_update(dt) {
  let v = FTR.v;
  if (v && !VEHICLES.includes(v)) v = FTR.v = null;
  const want = FTR_want(),
    me = playerXYZ();
  if (!v) {
    if (!want)
      FTR.t = Math.max(FTR.t, 9); // the first one some seconds after you are seen flying
    else if ((FTR.t -= dt) <= 0) {
      FTR.t = 50;
      FTR_spawn(me);
    }
    return;
  }
  if (v.dead) {
    // the wreck: gone once it is down and out of the way
    if (v.ground && d2(v.pos.x, v.pos.z, me.x, me.z) > 300 * 300) {
      v.remove();
      FTR.v = null;
    }
    return;
  }
  if (v.burn > 0) {
    // hit hard enough to burn: it goes up there and then, and falls
    if (!FTR.downed) {
      FTR.downed = true;
      WPN_crime(5, 'Shot down an army jet');
      toast('Fighter down!', 2000);
    }
    blowUp(v);
    return;
  }
  const A = v.ai,
    d = Math.hypot(me.x - v.pos.x, me.y - v.pos.y, me.z - v.pos.z);
  // a roar as it goes by close
  if ((FTR.passT -= dt) <= 0 && d < 140) {
    FTR.passT = 4;
    sfx('jetpass', d);
  }
  if (!want) {
    // called off: it climbs away, and is gone well out of sight
    A.tgt.copy(v.pos).addScaledVector(v.dir, 600);
    A.tgt.y = v.pos.y + 120;
    A.sp = 150;
    if (d > 1700) {
      v.remove();
      FTR.v = null;
    }
    return;
  }
  const T = PL.veh;
  // lead pursuit: where you will be by the time it gets there (for the gun, a fraction of a second ahead)
  const tgo = clamp(d / 240, 0.3, 2.5);
  A.tgt.set(T.pos.x + T.vel.x * tgo, T.pos.y + 1.5 + (T.vel.y || T.vy || 0) * tgo, T.pos.z + T.vel.z * tgo);
  // head on, it passes to one side of you rather than through you
  if (d < 700 && T.vel.x * v.dir.x + T.vel.z * v.dir.z < -0.3 * (Math.hypot(T.vel.x, T.vel.z) || 1)) {
    A.tgt.x += v.dir.z * 45;
    A.tgt.z -= v.dir.x * 45;
  }
  A.tgt.y = Math.max(A.tgt.y, Math.max(0, groundAt(A.tgt.x, A.tgt.z, A.tgt.y)) + 35);
  // never into the towers or the ground: a look ahead, and up if anything is in the way
  if ((FTR.probeT -= dt) <= 0) {
    FTR.probeT = 0.2;
    const L = 260;
    FTR.climb =
      segBlock(
        v.pos.x,
        v.pos.y,
        v.pos.z,
        v.pos.x + v.dir.x * L,
        v.pos.y + v.dir.y * L,
        v.pos.z + v.dir.z * L,
      ) < 1 ||
      v.pos.y + v.dir.y * 120 < Math.max(0, groundAt(v.pos.x + v.dir.x * 120, v.pos.z + v.dir.z * 120)) + 30;
  }
  if (FTR.climb) A.tgt.set(v.pos.x + v.dir.x * 80, v.pos.y + 200, v.pos.z + v.dir.z * 80);
  FTR_V.set(T.pos.x - v.pos.x, T.pos.y - v.pos.y, T.pos.z - v.pos.z).divideScalar(d || 1);
  const onNose = v.dir.dot(FTR_V),
    tSp = T.vel.length();
  // too close (it overshot, or you turned across it): it breaks away, extends out and comes round again
  if (FTR.ext <= 0 && d < 110) FTR.ext = rand(2.5, 3.5);
  if (FTR.ext > 0) {
    // straight on past you and up a little, then the turn back in
    FTR.ext -= dt;
    A.tgt.set(v.pos.x + v.dir.x * 500, v.pos.y + 50, v.pos.z + v.dir.z * 500);
    if (FTR.climb) A.tgt.y = v.pos.y + 200;
    A.sp = 175;
    FTR.burst = 0;
    return;
  }
  // fast from far, faster than you can go even flat out; once behind you it sits about 320 m back, where its
  // gun is deadly and it is hard to shake
  A.sp = onNose > 0.8 ? clamp(tSp + clamp((d - 320) * 0.09, -30, 45), 82, 175) : onNose > 0.5 ? 155 : 145;
  // the gun: bursts with its nose on you, close enough, and a clear line
  FTR.gunT -= dt;
  const aim = Math.acos(clamp(onNose, -1, 1));
  if (FTR.burst <= 0 && FTR.gunT <= 0 && aim < 0.06 && d < 650 && d > 60) {
    if (segBlock(v.pos.x, v.pos.y + 1.9, v.pos.z, T.pos.x, T.pos.y + 1.5, T.pos.z) >= 1) {
      FTR.burst = 1.1;
      FTR.rnd = 0;
    } else FTR.gunT = 0.4;
  }
  if (FTR.burst > 0) {
    FTR.burst -= dt;
    FTR.rnd -= dt;
    if (FTR.burst <= 0) FTR.gunT = rand(2.2, 3.8);
    while (FTR.rnd <= 0 && FTR.burst > 0) {
      FTR.rnd += 0.06;
      JET_gunLine(v, TANK_V, TANK_D);
      // a hit is likelier close and dead astern, never certain
      const hit = Math.random() < clamp(0.5 - d / 1600, 0.08, 0.45) * (aim < 0.03 ? 1 : 0.6),
        m = hit ? 0 : rand(4, 10);
      TANK_V2.set(T.pos.x + rand(-m, m), T.pos.y + 1.5 + rand(-m, m) * 0.6, T.pos.z + rand(-m, m));
      WPN_tracer(TANK_V, TANK_V2);
      if (hit) {
        T.damage(3.5);
        FX_spawn(FX_KIND.mflash, TANK_V2.x, TANK_V2.y, TANK_V2.z, 0, 0, 0).s = 1.4;
        if (Math.random() < 0.3) FX_burst('spark', TANK_V2.x, TANK_V2.y, TANK_V2.z, 6, 4, true);
        if (Math.random() < 0.3) sfx('ricochet', 2);
      }
      if ((FTR.snd = ((FTR.snd || 0) + 1) % 3) === 1) sfx('jetgun', d * 0.25);
    }
  }
  // a missile: from a distance, with you somewhere ahead, four a sortie and time between
  if ((FTR.mslT -= dt) <= 0 && FTR.msl > 0) {
    if (
      aim < 0.6 &&
      d > 220 &&
      d < 950 &&
      segBlock(v.pos.x, v.pos.y + 2, v.pos.z, T.pos.x, T.pos.y + 1.5, T.pos.z) >= 1
    ) {
      FTR.msl--;
      FTR.mslT = rand(9, 13);
      const sx = FTR.msl % 2 ? 1 : -1;
      v.vis.updateWorldMatrix(true, false);
      TANK_M.copy(v.vis.matrixWorld);
      TANK_V.set(sx * 3.0, JET_Y - 0.65, -0.5).applyMatrix4(TANK_M);
      const s = TANK_rocket(TANK_V, v.dir, 30, v, v.vel, T);
      s.top = 290;
      s.life = 8;
      s.turn = 1.5;
      FX_spawn(FX_KIND.mflash, TANK_V.x, TANK_V.y, TANK_V.z, 0, 0, 0).s = 3;
      sfx('rocket', d * 0.2);
      if (!MW.told) {
        MW.told = true;
        toast(
          T.def.army
            ? MOBILE
              ? 'Missile coming! Tap FLARES and turn hard.'
              : 'Missile coming! Press V for flares and turn hard.'
            : 'Missile coming! Turn hard across it.',
          3600,
        );
      }
    } else FTR.mslT = 1;
  }
}

/* ---- the missile warning, and flares (the army's aircraft carry them): a salvo of six burning flares thrown
   out either side, falling and trailing smoke. A missile homing on you sees them and, more often than not,
   goes for them instead. Six salvos, then a wait while the dispensers are reloaded ---- */
const MW = { on: false, beep: 0, told: false };
const FLR = { n: 6, cool: 0, re: 0, padPrev: false, list: [] };
const FLR_N = 6;
const FLR_hud = () =>
  `<span class="nm">Flares</span><span class="am"><b>${FLR.n > 0 ? FLR.n : 'RELOAD'}</b></span>`;
function MW_update(dt) {
  const v = PL.veh;
  let on = false;
  if (v && !v.dead) for (const s of TANK_SH) if (s.on && s.ai && s.lock === v) on = true;
  if (on !== MW.on) {
    MW.on = on;
    let el = $('UI_mw');
    if (!el) {
      el = document.createElement('div');
      el.id = 'UI_mw';
      $('hud').appendChild(el);
    }
    el.textContent = !on
      ? ''
      : v.def.army
        ? `MISSILE · ${MOBILE ? 'FLARES' : 'V = FLARES'}`
        : 'MISSILE · TURN HARD';
    el.hidden = !on;
  }
  if (on && (MW.beep -= dt) <= 0) {
    MW.beep = 0.22;
    sfx('mwarn');
  }
}
function FLR_update(dt) {
  const v = PL.veh,
    can = !!v && !v.dead && !!v.def.army && (v.kind === 'plane' || v.kind === 'heli') && STATE === 'play';
  $('touch').classList.toggle('flares', can);
  FLR.cool -= dt;
  if (FLR.re > 0 && (FLR.re -= dt) <= 0) FLR.n = FLR_N;
  const padA = !!(PAD.s && PAD.s.b[0] > 0.5);
  const press = IN.pressed.flare || (padA && !FLR.padPrev);
  FLR.padPrev = padA;
  if (can && press && !IN.blocked && !v.ground) {
    if (FLR.n <= 0) toast('Flares reloading…', 1200);
    else if (FLR.cool <= 0) {
      FLR.cool = 0.8;
      FLR.n--;
      if (FLR.n <= 0) FLR.re = 14;
      sfx('flare');
      const sh = Math.sin(v.h),
        ch = Math.cos(v.h),
        salvo = [];
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1,
          f =
            FLR.list.find((o) => o.t <= 0) ||
            (FLR.list.push({ p: new V3(), vl: new V3(), t: 0, smk: 0 }), FLR.list[FLR.list.length - 1]);
        f.p.set(v.pos.x - sh * 4, v.pos.y + 1.2, v.pos.z - ch * 4);
        const out = 10 + i * 2.5;
        f.vl.set(
          v.vel.x * 0.55 + ch * side * out + rand(-2, 2),
          (v.vel.y || v.vy || 0) * 0.5 - 4 - i * 1.5,
          v.vel.z * 0.55 - sh * side * out + rand(-2, 2),
        );
        f.t = 2.8 + Math.random() * 0.6;
        salvo.push(f);
      }
      // the missiles after you: most take the bait
      for (const s of TANK_SH)
        if (s.on && s.ai && s.lock === v && Math.random() < 0.85) {
          s.lock = null;
          s.decoy = salvo[Math.floor(Math.random() * salvo.length)];
        }
    }
  }
  for (const f of FLR.list) {
    if (f.t <= 0) continue;
    f.t -= dt;
    f.vl.multiplyScalar(Math.exp(-0.9 * dt));
    f.vl.y -= 5 * dt;
    f.p.addScaledVector(f.vl, dt);
    FX_spawn(FX_KIND.mflash, f.p.x, f.p.y, f.p.z, 0, 0, 0).s = 1.5 + Math.random() * 0.6;
    if ((f.smk -= dt) <= 0) {
      f.smk = MOBILE ? 0.08 : 0.05;
      FX_spawn(FX_KIND.tire, f.p.x, f.p.y, f.p.z, rand(-0.2, 0.2), rand(0, 0.3), rand(-0.2, 0.2)).s = 0.9;
    }
  }
}
