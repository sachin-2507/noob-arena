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
    if (!TANK_hint) {
      TANK_hint = true;
      toast(
        MOBILE
          ? 'Tank: drag to turn the turret, FIRE for the main gun.'
          : 'Tank: the turret follows your mouse, left click fires the main gun.',
        5200,
      );
    }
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
      if (s.t < 1.5) s.vel.multiplyScalar(Math.min(HELI_RK_TOP, sp0 + 240 * dt) / sp0);
      s.vel.y -= 1.5 * dt;
      // the seeker: turns it (gently, so a hard-turning helicopter can still slip it) for where the aircraft
      // will be when it gets there
      const L = s.lock;
      if (L && !L.dead && VEHICLES.includes(L) && s.t > 0.15) {
        const sp = s.vel.length(),
          tgo = Math.min(2, s.p.distanceTo(L.pos) / sp);
        TANK_V2.set(L.pos.x + L.vel.x * tgo, L.pos.y + 1.5 + (L.vy || 0) * tgo, L.pos.z + L.vel.z * tgo)
          .sub(s.p)
          .normalize();
        TANK_D.copy(s.vel).divideScalar(sp);
        const ang = TANK_D.angleTo(TANK_V2);
        if (ang > 1e-4) {
          const k = Math.min(1, (1.1 * dt) / ang);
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
    if (rocket)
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
    if (H.kind || water || s.t > (rocket ? 4 : 2.6)) {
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
function TANK_hud(v) {
  const el = $('UI_wpn');
  const on = !!v && !v.dead;
  $('touch').classList.toggle('ordnance', on);
  if (!el) return;
  if (!on) {
    if (TANK_hudKey) {
      TANK_hudKey = '';
      WPN_hud(true);
    }
    return;
  }
  const heli = v.kind === 'heli',
    R = heli ? HELI_rk(v) : null;
  const left = heli ? R.reload : v.tk.reload,
    ready = left <= 0;
  const key = (heli ? 'rk' + R.n : 'tank') + (ready ? 1 : Math.ceil(left * 4));
  if (key !== TANK_hudKey) {
    TANK_hudKey = key;
    el.hidden = false;
    el.classList.remove('empty');
    el.innerHTML = heli
      ? `<span class="nm">Rockets</span><span class="am"><b>${ready ? R.n : left.toFixed(1) + ' s'}</b></span>`
      : `<span class="nm">Main gun</span><span class="am"><b>${ready ? 'READY' : left.toFixed(1) + ' s'}</b></span>`;
  }
  const xh = $('UI_xh');
  if (!xh) return;
  if (heli) HELI_aimLine(v, TANK_V, TANK_D);
  else TANK_muzzle(v, TANK_V, TANK_D);
  WPN_cast(TANK_V, TANK_D, 0, 500);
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
    v = pv && STATE === 'play' && (pv.def.tank || (pv.def.army && pv.kind === 'heli')) ? pv : null;
  if (v && v.kind === 'heli') HELI_tick(v, dt);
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
function TRUCK_wheelGeo(r, w, flat) {
  const key = 'twh' + r + '|' + w + (flat ? 'f' : '');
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
    VH_cyl(B, TANK_C.od2, r * 0.6, r * 0.6, 0.02, s * (w / 2 + 0.005), 0, 0, 0, 0, Math.PI / 2, 16);
    VH_tor(B, TANK_C.od, r * 0.6, 0.025, s * (w / 2 + 0.01), 0, 0, 0, Math.PI / 2);
    VH_cyl(B, TANK_C.steel, r * 0.2, r * 0.24, 0.08, s * (w / 2 + 0.04), 0, 0, 0, 0, Math.PI / 2, 10);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      VH_box(
        B,
        TANK_C.steel,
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
