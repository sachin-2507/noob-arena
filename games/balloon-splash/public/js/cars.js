/* Real cars, shared by the Noob Arena games (the same file in each one that uses it): bodies with arches, glass,
   lamps, mirrors and wheels, built from side profiles. Needs real.js first. Everything hangs off the global CARS. */
/* global THREE, REAL */
(function () {
  'use strict';
  const CM = THREE.ColorManagement;
  const CM0 = CM ? CM.legacyMode : undefined;
  if (CM) CM.legacyMode = true; // (these colours are already the ones wanted)
  const V3 = THREE.Vector3;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  /* shared material cache: one material per colour keeps draw state small */
  const MATS = new Map();
  function mat(color, opts) {
    const key = color + (opts ? JSON.stringify(opts) : '');
    let m = MATS.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0 }, opts || {}));
      MATS.set(key, m);
    }
    return m;
  }
  function canvasTex(w, h, draw, opts) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (!opts || opts.srgb !== false) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  /* shared shapes, built once */
  const GEO = {};
  const geo = (key, fn) => GEO[key] || (GEO[key] = fn());
  /* ---------------- models ---------------- */
  // side profiles [along the car -0.5..0.5, height 0..1], rear bottom first, front bottom last
  const PROFILES = {
    sedan: [
      [-0.5, 0.24],
      [-0.5, 0.52],
      [-0.45, 0.58],
      [-0.3, 0.6],
      [-0.2, 0.95],
      [0.1, 0.98],
      [0.25, 0.62],
      [0.46, 0.56],
      [0.5, 0.44],
      [0.5, 0.24],
    ],
    hatch: [
      [-0.5, 0.24],
      [-0.5, 0.58],
      [-0.45, 0.95],
      [0.08, 0.98],
      [0.26, 0.62],
      [0.46, 0.56],
      [0.5, 0.44],
      [0.5, 0.24],
    ],
    suv: [
      [-0.5, 0.24],
      [-0.5, 0.95],
      [-0.46, 1],
      [0.16, 1],
      [0.3, 0.66],
      [0.48, 0.62],
      [0.5, 0.46],
      [0.5, 0.24],
    ],
    pickup: [
      [-0.5, 0.24],
      [-0.5, 0.62],
      [-0.06, 0.62],
      [-0.06, 0.98],
      [0.14, 1],
      [0.26, 0.66],
      [0.48, 0.62],
      [0.5, 0.46],
      [0.5, 0.24],
    ],
    muscle: [
      [-0.5, 0.27],
      [-0.5, 0.58],
      [-0.32, 0.6],
      [-0.18, 0.92],
      [0.06, 0.94],
      [0.2, 0.64],
      [0.5, 0.55],
      [0.5, 0.27],
    ],
    super: [
      [-0.5, 0.27],
      [-0.5, 0.62],
      [-0.28, 0.67],
      [-0.1, 0.96],
      [0.06, 0.96],
      [0.3, 0.7],
      [0.42, 0.64],
      [0.5, 0.45],
      [0.5, 0.27],
    ],
    van: [
      [-0.5, 0.2],
      [-0.5, 0.97],
      [-0.47, 1],
      [0.3, 1],
      [0.42, 0.7],
      [0.5, 0.56],
      [0.5, 0.2],
    ],
  };
  // the glasshouse of each body: rear bottom, rear top, front top, front bottom
  const GLASS_PROFILES = {
    sedan: [
      [-0.29, 0.6],
      [-0.2, 0.93],
      [0.1, 0.95],
      [0.24, 0.62],
    ],
    hatch: [
      [-0.44, 0.6],
      [-0.43, 0.93],
      [0.08, 0.95],
      [0.25, 0.62],
    ],
    suv: [
      [-0.48, 0.66],
      [-0.47, 0.96],
      [0.16, 0.97],
      [0.29, 0.67],
    ],
    pickup: [
      [-0.05, 0.64],
      [-0.05, 0.94],
      [0.14, 0.96],
      [0.25, 0.67],
    ],
    muscle: [
      [-0.31, 0.6],
      [-0.18, 0.89],
      [0.06, 0.91],
      [0.19, 0.64],
    ],
    super: [
      [-0.27, 0.67],
      [-0.1, 0.93],
      [0.06, 0.93],
      [0.29, 0.71],
    ],
    van: [
      [0.1, 0.72],
      [0.1, 0.96],
      [0.3, 0.97],
      [0.41, 0.71],
    ],
  };
  const GEO_CACHE = {};
  /* ---- one texture atlas for every vehicle: white, number plate, wheel faces, tread and grille ----
   Small parts are merged per model into one mesh coloured by vertex colours, so a car is a handful of
   draw calls. Plates carry a made-up Palmora registration, never a real one. */
  const VH_TW = 512;
  const VH_TH = 256;
  const VH_R = (x0, y0, x1, y1) => [x0 / VH_TW, 1 - y1 / VH_TH, x1 / VH_TW, 1 - y0 / VH_TH];
  const VH_UV = {
    white: [40 / VH_TW, 1 - 40 / VH_TH],
    plate: VH_R(2, 98, 126, 126),
    wheel: VH_R(128, 0, 256, 128),
    spoke: VH_R(0, 128, 128, 256),
    tread: VH_R(128, 128, 256, 256),
    grille: VH_R(258, 2, 382, 62),
    police: VH_R(258, 66, 510, 126),
    amb: VH_R(258, 132, 510, 190),
    fire: VH_R(322, 202, 510, 250),
    life: VH_R(257, 193, 319, 255),
    badge: VH_R(448, 2, 508, 62),
    full: [0, 0, 1, 1],
  };
  function VH_drawWheel(g, cx, cy, R, wire) {
    const disc = (r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    };
    disc(R, '#141416');
    g.strokeStyle = '#2a2a2e';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, R * 0.9, 0, Math.PI * 2);
    g.stroke();
    const rr = wire ? R * 0.82 : R * 0.64;
    disc(rr, '#a7adb4');
    disc(rr * 0.88, '#1f2124');
    if (wire) {
      g.strokeStyle = '#c9cdd2';
      g.lineWidth = 1.2;
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2,
          b = a + (k % 2 ? 0.5 : -0.5);
        g.beginPath();
        g.moveTo(cx + Math.cos(b) * rr * 0.16, cy + Math.sin(b) * rr * 0.16);
        g.lineTo(cx + Math.cos(a) * rr * 0.88, cy + Math.sin(a) * rr * 0.88);
        g.stroke();
      }
      disc(rr * 0.2, '#8d9298');
    } else {
      g.fillStyle = '#c6cbd1';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a - 0.22) * rr * 0.25, cy + Math.sin(a - 0.22) * rr * 0.25);
        g.lineTo(cx + Math.cos(a - 0.17) * rr * 0.9, cy + Math.sin(a - 0.17) * rr * 0.9);
        g.lineTo(cx + Math.cos(a + 0.17) * rr * 0.9, cy + Math.sin(a + 0.17) * rr * 0.9);
        g.lineTo(cx + Math.cos(a + 0.22) * rr * 0.25, cy + Math.sin(a + 0.22) * rr * 0.25);
        g.fill();
      }
      disc(rr * 0.3, '#b5bac0');
      g.fillStyle = '#55595f';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + Math.PI / 5;
        g.beginPath();
        g.arc(cx + Math.cos(a) * rr * 0.19, cy + Math.sin(a) * rr * 0.19, 2, 0, Math.PI * 2);
        g.fill();
      }
      disc(rr * 0.09, '#3b3f44');
    }
  }
  const VH_ATLAS = canvasTex(VH_TW, VH_TH, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, VH_TW, VH_TH);
    // number plate: a cream plate, a little state line and a made-up code
    g.fillStyle = '#f3f0e4';
    g.fillRect(0, 96, 128, 32);
    g.strokeStyle = '#27406a';
    g.lineWidth = 2;
    g.strokeRect(3, 99, 122, 26);
    g.fillStyle = '#27406a';
    g.font = 'bold 6px sans-serif';
    g.textAlign = 'center';
    g.fillText('PALMORA  SUNSHINE COAST', 64, 106);
    g.fillStyle = '#16181c';
    g.font = 'bold 16px monospace';
    g.fillText('PLM 7K3', 64, 123);
    // (tyre black right into the corners: whatever lies there shows as a thin line round the wheel from afar)
    g.fillStyle = '#17171a';
    g.fillRect(128, 0, 128, 128);
    g.fillRect(0, 128, 128, 128);
    VH_drawWheel(g, 192, 64, 63, false);
    VH_drawWheel(g, 64, 192, 63, true);
    // tyre tread: grooves around, sipes across
    g.fillStyle = '#1d1d1f';
    g.fillRect(128, 128, 128, 128);
    g.fillStyle = '#0c0c0d';
    for (const y of [150, 176, 206, 232]) g.fillRect(128, y, 128, 5);
    for (let x = 128; x < 256; x += 8) g.fillRect(x, 128, 2, 128);
    // grille: dark mesh with a bright frame
    g.fillStyle = '#121315';
    g.fillRect(256, 0, 128, 64);
    g.fillStyle = '#34383d';
    for (let y = 6; y < 62; y += 7) g.fillRect(260, y, 120, 3);
    for (let x = 262; x < 382; x += 12) g.fillRect(x, 4, 2, 56);
    g.strokeStyle = '#a9afb6';
    g.lineWidth = 3;
    g.strokeRect(259, 3, 122, 58);
    // police door lettering and the round badge, on a clear ground: their decal material drops the clear pixels
    g.clearRect(256, 64, 256, 64);
    g.fillStyle = '#1d2f6f';
    g.font = 'bold 64px Arial, Helvetica, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('POLICE', 384, 99, 246);
    g.clearRect(446, 0, 66, 64);
    const disc = (r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(478, 32, r, 0, Math.PI * 2);
      g.fill();
    };
    disc(29, '#b8922e');
    disc(26, '#e0bd57');
    disc(20, '#1d2f6f');
    g.fillStyle = '#e8c766';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5,
        r = k % 2 ? 6.5 : 15;
      g.lineTo(478 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    g.fill();
    // an ambulance's side lettering, and the star of life: a blue six-armed cross edged in white, with the white
    // staff and the serpent wound round it
    g.clearRect(256, 128, 256, 128);
    g.fillStyle = '#c4161c';
    g.font = 'bold 58px Arial, Helvetica, sans-serif';
    g.fillText('AMBULANCE', 384, 161, 246);
    // a fire engine's door lettering: gold leaf with a dark edge
    g.font = 'bold 40px Georgia, serif';
    g.lineWidth = 5;
    g.strokeStyle = '#3a2a08';
    g.strokeText('FIRE DEPT', 416, 227, 180);
    g.fillStyle = '#e9c24a';
    g.fillText('FIRE DEPT', 416, 227, 180);
    g.save();
    g.translate(288, 224);
    for (const [c, hw, hl] of [
      ['#ffffff', 9.5, 30],
      ['#1f5bb5', 7.5, 28],
    ]) {
      g.fillStyle = c;
      for (let k = 0; k < 3; k++) {
        g.save();
        g.rotate((k * Math.PI) / 3);
        g.fillRect(-hw, -hl, hw * 2, hl * 2);
        g.restore();
      }
    }
    g.fillStyle = '#ffffff';
    g.fillRect(-1.6, -21, 3.2, 42);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2.2;
    g.beginPath();
    for (let y = -15; y <= 17; y++) g.lineTo(Math.sin(y * 0.42) * 5, y);
    g.stroke();
    g.beginPath();
    g.arc(Math.sin(-15 * 0.42) * 5, -16.5, 2.4, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.restore();
  });
  /* ---- geometry builder: parts are baked into one buffer with a vertex colour each ---- */
  const VH_col = new THREE.Color();
  const VH_m4 = new THREE.Matrix4();
  const VH_eu = new THREE.Euler();
  function VH_geo() {
    return { pos: [], nor: [], uv: [], col: [] };
  }
  // rect: atlas rectangle for the uvs (white when left out); face: only that box face gets the rect
  function VH_add(B, geo, hex, rect, face) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position,
      n = g.attributes.normal,
      u = g.attributes.uv;
    const c = typeof hex === 'number' ? VH_col.setHex(hex) : hex;
    for (let i = 0; i < p.count; i++) {
      B.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      B.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      const tex = rect && u && (face === undefined || (i >= face * 6 && i < face * 6 + 6));
      if (tex)
        B.uv.push(rect[0] + u.getX(i) * (rect[2] - rect[0]), rect[1] + u.getY(i) * (rect[3] - rect[1]));
      else B.uv.push(VH_UV.white[0], VH_UV.white[1]);
      B.col.push(c.r, c.g, c.b);
    }
    if (g !== geo) g.dispose();
  }
  function VH_build(B) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    g.computeBoundingSphere();
    return g;
  }
  function VH_place(g, x, y, z, rx, ry, rz) {
    if (rx || ry || rz) g.applyMatrix4(VH_m4.makeRotationFromEuler(VH_eu.set(rx || 0, ry || 0, rz || 0)));
    g.translate(x, y, z);
    return g;
  }
  function VH_box(B, hex, sx, sy, sz, x, y, z, rx, ry, rz, rect, face) {
    const g = VH_place(new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz);
    VH_add(B, g, hex, rect, face);
    g.dispose();
  }
  // seg: segments round (12 when left out); small parts use fewer
  function VH_ell(B, hex, sx, sy, sz, x, y, z, rx, ry, rz, seg) {
    const g = VH_place(
      new THREE.SphereGeometry(1, seg || 12, seg ? Math.max(3, Math.round(seg * 0.6)) : 8).scale(sx, sy, sz),
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
    VH_add(B, g, hex);
    g.dispose();
  }
  function VH_cyl(B, hex, rt, rb, len, x, y, z, rx, ry, rz, seg) {
    const g = VH_place(new THREE.CylinderGeometry(rt, rb, len, seg || 8), x, y, z, rx, ry, rz);
    VH_add(B, g, hex);
    g.dispose();
  }
  // a straight tube between two points
  function VH_tube(B, hex, r, a, b) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      l = Math.hypot(dx, dy, dz);
    const g = new THREE.CylinderGeometry(r, r, l, 6);
    g.applyMatrix4(
      VH_m4.makeRotationFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), new V3(dx / l, dy / l, dz / l)),
      ),
    );
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    VH_add(B, g, hex);
    g.dispose();
  }
  function VH_tor(B, hex, R, t, x, y, z, rx, ry) {
    const g = VH_place(new THREE.TorusGeometry(R, t, 5, 14), x, y, z, rx, ry, 0);
    VH_add(B, g, hex);
    g.dispose();
  }
  // a glow quad: facing 'f' (+z), 'b' (-z), 'u' (up) or 's' (sideways, +x); c = brightness or colour
  function VH_quad(B, c, w, h, x, y, z, face) {
    const g = new THREE.PlaneGeometry(w, h);
    if (face === 'b') g.rotateY(Math.PI);
    else if (face === 'u') g.rotateX(-Math.PI / 2);
    else if (face === 's') g.rotateY(Math.PI / 2);
    g.translate(x, y, z);
    VH_add(B, g, typeof c === 'number' && c <= 1 ? { r: c, g: c, b: c } : c, VH_UV.full);
    g.dispose();
  }
  /* ---- polygon helpers for the side profile (u along the car, v up) ---- */
  function VH_area(p) {
    let a = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]);
    return a / 2;
  }
  // move each edge (i -> i+1) outwards by ds[i] (negative pulls it in) and rebuild the corners
  function VH_offsetPoly(pts, ds) {
    const n = pts.length,
      sg = VH_area(pts) > 0 ? 1 : -1,
      lines = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i],
        b = pts[(i + 1) % n];
      let dx = b[0] - a[0],
        dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      const nx = dy * sg,
        ny = -dx * sg;
      lines.push([a[0] + nx * ds[i], a[1] + ny * ds[i], dx, dy]);
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const A = lines[(i + n - 1) % n],
        B = lines[i];
      const den = A[2] * B[3] - A[3] * B[2];
      if (Math.abs(den) < 1e-6) {
        out.push([B[0], B[1]]);
        continue;
      }
      const t = ((B[0] - A[0]) * B[3] - (B[1] - A[1]) * B[2]) / den;
      out.push([A[0] + A[2] * t, A[1] + A[3] * t]);
    }
    return out;
  }
  function VH_clip(pts, c, keepLess) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      const ia = keepLess ? a[0] <= c : a[0] >= c,
        ib = keepLess ? b[0] <= c : b[0] >= c;
      if (ia) out.push(a);
      if (ia !== ib) out.push([c, a[1] + ((b[1] - a[1]) * (c - a[0])) / (b[0] - a[0])]);
    }
    return out;
  }
  function VH_inPoly(p, u, v) {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const yi = p[i][1],
        yj = p[j][1];
      if (yi > v !== yj > v && u < ((p[j][0] - p[i][0]) * (v - yi)) / (yj - yi) + p[i][0]) c = !c;
    }
    return c;
  }
  const VH_spanU = (p) => Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0]));
  // height of the top of a profile at u (metres)
  function VH_topAt(P, L, H, u) {
    let best = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i][0] * L,
        b = P[i + 1][0] * L;
      if ((u - a) * (u - b) > 0 || a === b) continue;
      best = Math.max(best, (P[i][1] + ((P[i + 1][1] - P[i][1]) * (u - a)) / (b - a)) * H);
    }
    return best;
  }
  // smooth normals across shallow edges, keep creases sharp (works on non-indexed geometry)
  function VH_smooth(g, crease) {
    const p = g.attributes.position.array,
      nt = p.length / 9,
      fn = new Float32Array(nt * 3),
      map = new Map(),
      cc = Math.cos(crease || 0.7);
    const key = (i) =>
      Math.round(p[i] * 500) + ',' + Math.round(p[i + 1] * 500) + ',' + Math.round(p[i + 2] * 500);
    for (let t = 0; t < nt; t++) {
      const o = t * 9;
      const ax = p[o + 3] - p[o],
        ay = p[o + 4] - p[o + 1],
        az = p[o + 5] - p[o + 2],
        bx = p[o + 6] - p[o],
        by = p[o + 7] - p[o + 1],
        bz = p[o + 8] - p[o + 2];
      let x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx;
      const l = Math.hypot(x, y, z) || 1;
      fn[t * 3] = x / l;
      fn[t * 3 + 1] = y / l;
      fn[t * 3 + 2] = z / l;
      for (let k = 0; k < 3; k++) {
        const kk = key(o + k * 3);
        let a = map.get(kk);
        if (!a) map.set(kk, (a = []));
        a.push(t);
      }
    }
    const nor = new Float32Array(p.length);
    for (let t = 0; t < nt; t++)
      for (let k = 0; k < 3; k++) {
        const list = map.get(key(t * 9 + k * 3));
        let x = 0,
          y = 0,
          z = 0;
        for (const s of list) {
          const d = fn[t * 3] * fn[s * 3] + fn[t * 3 + 1] * fn[s * 3 + 1] + fn[t * 3 + 2] * fn[s * 3 + 2];
          if (d < cc) continue;
          x += fn[s * 3];
          y += fn[s * 3 + 1];
          z += fn[s * 3 + 2];
        }
        const l = Math.hypot(x, y, z) || 1;
        nor[t * 9 + k * 3] = x / l;
        nor[t * 9 + k * 3 + 1] = y / l;
        nor[t * 9 + k * 3 + 2] = z / l;
      }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return g;
  }
  // narrow the glasshouse (tumblehome), round the nose and tail in plan, tuck the sills in
  function VH_taper(g, L, sill, belt, roof, tumble) {
    const p = g.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1],
        z = p[i + 2];
      const t = clamp((y - belt) / Math.max(0.1, roof - belt), 0, 1);
      const e = clamp((Math.abs(z) - L * 0.36) / (L * 0.14), 0, 1);
      const tb = clamp((sill + 0.12 - y) / 0.12, 0, 1);
      p[i] *= (1 - tumble * t * (0.6 + 0.4 * t)) * (1 - 0.08 * e * e) * (1 - 0.035 * tb);
    }
  }
  // an extruded side shape, laid along +z and centred across x
  function VH_extrude(shape, W, bev, curves) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: W - bev * 2,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 2,
      curveSegments: curves || 6,
    });
    return g;
  }
  function VH_layAlong(g, W, bev) {
    g.rotateY(-Math.PI / 2);
    g.translate(W / 2 - bev, 0, 0);
    return g;
  }
  // split the extruded body: walls of the window holes become the cabin lining (material 1)
  function VH_splitCabin(g, holes) {
    const pos = g.attributes.position.array,
      uv = g.attributes.uv.array,
      side = g.groups.find((x) => x.materialIndex === 1);
    const A = [],
      B = [],
      Au = [],
      Bu = [];
    for (let t = 0; t < pos.length / 9; t++) {
      let inside = false;
      if (side && t * 3 >= side.start && t * 3 < side.start + side.count) {
        const cx = (pos[t * 9] + pos[t * 9 + 3] + pos[t * 9 + 6]) / 3,
          cy = (pos[t * 9 + 1] + pos[t * 9 + 4] + pos[t * 9 + 7]) / 3;
        for (const h of holes) if (VH_inPoly(h, cx, cy)) inside = true;
      }
      const P = inside ? B : A,
        U = inside ? Bu : Au;
      for (let k = 0; k < 9; k++) P.push(pos[t * 9 + k]);
      for (let k = 0; k < 6; k++) U.push(uv[t * 6 + k]);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(A.concat(B), 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(Au.concat(Bu), 2));
    out.addGroup(0, A.length / 3, 0);
    out.addGroup(A.length / 3, B.length / 3, 1);
    g.dispose();
    return out;
  }
  // rebuild a non-indexed geometry triangle by triangle: fn(centre, normal, material) gives each triangle's
  // new material index, or -1 to drop it. Groups come out in material order
  const VH_rt = [new V3(), new V3(), new V3(), new V3()];
  function VH_retri(g, fn) {
    const at = g.attributes,
      names = Object.keys(at),
      p = at.position.array,
      nt = at.position.count / 3,
      mat = new Int8Array(nt),
      dest = new Int8Array(nt),
      [c, n, e1, e2] = VH_rt;
    for (const gr of g.groups)
      for (let t = gr.start / 3; t < (gr.start + gr.count) / 3; t++) mat[t] = gr.materialIndex;
    for (let t = 0; t < nt; t++) {
      const o = t * 9;
      c.set(
        (p[o] + p[o + 3] + p[o + 6]) / 3,
        (p[o + 1] + p[o + 4] + p[o + 7]) / 3,
        (p[o + 2] + p[o + 5] + p[o + 8]) / 3,
      );
      e1.set(p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]);
      e2.set(p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]);
      n.crossVectors(e1, e2).normalize();
      dest[t] = fn(c, n, mat[t]);
    }
    const out = new THREE.BufferGeometry(),
      arrs = names.map(() => []);
    let start = 0;
    for (const m of [...new Set(dest)].filter((m) => m >= 0).sort((a, b) => a - b)) {
      let cnt = 0;
      for (let t = 0; t < nt; t++) {
        if (dest[t] !== m) continue;
        names.forEach((nm, i) => {
          const s = at[nm].itemSize,
            a = at[nm].array;
          for (let k = t * 3 * s; k < (t + 1) * 3 * s; k++) arrs[i].push(a[k]);
        });
        cnt += 3;
      }
      out.addGroup(start, cnt, m);
      start += cnt;
    }
    names.forEach((nm, i) =>
      out.setAttribute(nm, new THREE.Float32BufferAttribute(arrs[i], at[nm].itemSize)),
    );
    g.dispose();
    return out;
  }
  /* ---- wheels: tyre with tread, a rim face from the atlas on both sides ---- */
  function VH_wheelGeo(r, w, wire) {
    const key = 'wh' + r + '|' + w + (wire ? 'w' : '');
    if (GEO_CACHE[key]) return GEO_CACHE[key];
    const g = new THREE.CylinderGeometry(r, r, w, wire ? 16 : 20, 1).toNonIndexed();
    const B = VH_geo(),
      p = g.attributes.position,
      n = g.attributes.normal,
      u = g.attributes.uv;
    const torso = g.groups[0];
    for (let i = 0; i < p.count; i++) {
      // axis along x: (x, y, z) -> (-y, x, z)
      B.pos.push(-p.getY(i), p.getX(i), p.getZ(i));
      B.nor.push(-n.getY(i), n.getX(i), n.getZ(i));
      const R = i < torso.start + torso.count ? VH_UV.tread : wire ? VH_UV.spoke : VH_UV.wheel;
      B.uv.push(R[0] + u.getX(i) * (R[2] - R[0]), R[1] + u.getY(i) * (R[3] - R[1]));
      B.col.push(1, 1, 1);
    }
    g.dispose();
    // brake disc behind the spokes
    if (!wire) VH_cyl(B, 0x777b80, r * 0.5, r * 0.5, w * 0.6, 0, 0, 0, 0, 0, Math.PI / 2, 12);
    return (GEO_CACHE[key] = VH_build(B));
  }
  /* ---- cars ---- */
  const VH_TWO_WINDOWS = { sedan: 1, hatch: 1, suv: 1 };
  /* The glasshouse of a hatchback or an SUV ends inside the body at the back, so their tails were solid paint up
   to the roof. A real one (a 1980s Golf, say) has a big screen filling the top of the tailgate, a thick pillar
   either side of it and the lamps at the corners below. This lays that screen on the tail's slope, just proud
   of the paint, before the glass is tapered with the body; returns its frame for the wiper. */
  const VH_REAR_SCREEN = { hatch: 1, suv: 1 };
  function VH_rearScreen(g, P, L, W, H, belt, bev) {
    let j = 0;
    while (j < P.length - 2 && P[j + 1][1] * H < belt + 0.2) j++;
    const a = P[j],
      b = P[j + 1];
    const du = (b[0] - a[0]) * L,
      dv = (b[1] - a[1]) * H,
      len = Math.hypot(du, dv);
    const nz = -dv / len,
      ny = du / len,
      off = bev + 0.006;
    const at = (x, v) => {
      const u = (a[0] + ((b[0] - a[0]) * (v / H - a[1])) / (b[1] - a[1])) * L;
      return [x, v + ny * off, u + nz * off];
    };
    const vb = Math.max(belt, a[1] * H) + 0.03,
      vt = b[1] * H - 0.05,
      hw = W / 2 - bev - 0.1,
      c = 0.06;
    const ring = [
      at(-hw + c, vb),
      at(hw - c, vb),
      at(hw, vb + c),
      at(hw, vt - c),
      at(hw - c, vt),
      at(-hw + c, vt),
      at(-hw, vt - c),
      at(-hw, vb + c),
    ];
    const C = at(0, (vb + vt) / 2);
    const pos = Array.from(g.attributes.position.array),
      uv = Array.from(g.attributes.uv.array),
      n0 = pos.length / 3;
    for (let i = 0; i < ring.length; i++) {
      let p = ring[i],
        q = ring[(i + 1) % ring.length];
      // wound to face out of the tail
      const cx = (p[1] - C[1]) * (q[2] - C[2]) - (p[2] - C[2]) * (q[1] - C[1]),
        cy = (p[2] - C[2]) * (q[0] - C[0]) - (p[0] - C[0]) * (q[2] - C[2]),
        cz = (p[0] - C[0]) * (q[1] - C[1]) - (p[1] - C[1]) * (q[0] - C[0]);
      if (cy * ny + cz * nz < 0) [p, q] = [q, p];
      pos.push(...C, ...p, ...q);
      uv.push(0, 0, 0, 0, 0, 0);
    }
    const added = pos.length / 3 - n0;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const grp = g.groups.find((x) => x.materialIndex === 1);
    if (grp && grp.start + grp.count === n0) grp.count += added;
    else g.addGroup(n0, added, 1);
    return {
      pivot: at(0, vb + 0.04),
      up: [0, dv / len, du / len],
      n: [0, ny, nz],
      tilt: Math.atan2(ny, -nz),
    };
  }
  // a car's trim with its four wheels merged in at rest, where they hang (buildCar): what a far car draws instead of
  // five meshes. One per model, kept with its geometry
  function VH_trimWheels(G, W, L, r) {
    if (G.trimW) return G.trimW;
    const wg = VH_wheelGeo(r, 0.24),
      at = [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1],
      ].map(([sx, sz]) => [sx * (W / 2 - 0.15), r, sz * L * 0.32]),
      out = new THREE.BufferGeometry();
    for (const name of Object.keys(G.trim.attributes)) {
      const a = G.trim.attributes[name].array,
        w = wg.attributes[name].array,
        arr = new Float32Array(a.length + w.length * 4);
      arr.set(a, 0);
      at.forEach((o, k) => {
        const base = a.length + k * w.length;
        arr.set(w, base);
        if (name === 'position')
          for (let i = base; i < base + w.length; i += 3) {
            arr[i] += o[0];
            arr[i + 1] += o[1];
            arr[i + 2] += o[2];
          }
      });
      out.setAttribute(name, new THREE.BufferAttribute(arr, G.trim.attributes[name].itemSize));
    }
    out.computeBoundingSphere();
    return (G.trimW = out);
  }
  /* ---- the traffic driver: one merged mesh sat in the driver's seat ----
   Seated proportions of a real adult: shoulders about 0.5 m above the seat, the top of the head
   about 0.85 m, the back against the seat leaning back with it; the arms bend at the elbow and the
   hands hold the wheel at ten to two. Skin, hair and clothes vary between looks */
  const VH_WHEEL_TILT = 0.35;
  function VH_carGeo(d) {
    const key =
      'car' +
      d.body +
      d.len +
      '|' +
      d.wid +
      '|' +
      d.hgt +
      '|' +
      d.wr +
      (d.police ? 'p' : '') +
      (d.medic ? 'm' : '');
    if (GEO_CACHE[key]) return GEO_CACHE[key];
    const L = d.len,
      W = d.wid,
      H = d.hgt,
      r = d.wr,
      P = PROFILES[d.body],
      bev = 0.05;
    const sill = P[0][1] * H;
    const gp = GLASS_PROFILES[d.body].map((p) => [p[0] * L, p[1] * H]);
    const belt = Math.min(gp[0][1], gp[3][1]);
    const roof = Math.max(...P.map((p) => p[1])) * H;
    const tumble = d.body === 'van' ? 0.05 : d.body === 'suv' || d.body === 'pickup' ? 0.1 : 0.15;
    // the van and the pickup have a short cab: their driver sits in it, behind the windscreen, not back in the
    // load bay (van) or half inside the cab's back wall (pickup)
    const cab = d.body === 'van' || d.body === 'pickup';
    const seat = { x: W * 0.22, y: H * 0.93 - 1.33, z: cab ? gp[3][0] - 1.2 : -L * 0.05 };
    // side windows: the glass outline pulled in to leave pillars; four doors get a B-pillar
    const win = VH_offsetPoly(gp, [-0.05, -0.02, -0.06, 0.035]);
    const zB = seat.z - 0.3;
    let holes = [win];
    if (VH_TWO_WINDOWS[d.body]) {
      const a = VH_clip(win, zB + 0.012, false),
        b = VH_clip(win, zB - 0.012, true);
      if (a.length > 2 && b.length > 2 && VH_spanU(a) > 0.35 && VH_spanU(b) > 0.3) holes = [a, b];
    }
    // body: the profile, wheel arches cut into the sill, window holes through the glasshouse
    const s = new THREE.Shape();
    P.forEach((p, i) => (i ? s.lineTo(p[0] * L, p[1] * H) : s.moveTo(p[0] * L, p[1] * H)));
    const wz = L * 0.32,
      arch = [];
    for (const cz of [wz, -wz]) {
      const top = Math.min(VH_topAt(P, L, H, cz - r), VH_topAt(P, L, H, cz), VH_topAt(P, L, H, cz + r));
      const R = Math.max(r + bev + 0.025, Math.min(r * 1.1 + 0.1, top - r - 0.06));
      const a0 = Math.asin(clamp((sill - r) / R, -0.95, 0.95));
      s.lineTo(cz + R * Math.cos(a0), sill);
      s.absarc(cz, r, R, a0, Math.PI - a0, false);
      arch.push(R);
    }
    s.lineTo(P[0][0] * L, sill);
    for (const h of holes) {
      const pts = VH_area(h) > 0 ? h : h.slice().reverse();
      s.holes.push(new THREE.Path(pts.map((q) => new THREE.Vector2(q[0], q[1]))));
    }
    let body = VH_layAlong(VH_splitCabin(VH_extrude(s, W, bev, 8), holes), W, bev);
    VH_taper(body, L, sill, belt, roof, tumble);
    VH_smooth(body, 0.75);
    /* the windscreen is an opening, like a real one: the painted panel under the screen glass and the cabin
     lining behind it go, between the A-pillars (the cockpit view used to look at a dark wall, and nobody
     could see the driver from in front). The rear screen stays solid dark glass */
    const pillarIn = (c) => {
      const t = clamp((c.y - belt) / Math.max(0.1, roof - belt), 0, 1),
        e = clamp((Math.abs(c.z) - L * 0.36) / (L * 0.14), 0, 1);
      return Math.abs(c.x) < (W / 2) * (1 - tumble * t * (0.6 + 0.4 * t)) * (1 - 0.08 * e * e) - 0.1;
    };
    // the screen's band of the side profile: the glass outline pulled in at the rear screen, roof and sill,
    // pushed out at the windscreen so it takes in the paint over it (raked ones like the supercar's too)
    const scr = VH_offsetPoly(gp, [-0.1, -0.06, 0.14, -0.03]);
    body = VH_retri(body, (c, n, m) => {
      if (c.y < belt || !pillarIn(c)) return m;
      if (m === 0 && n.z > 0.1 && VH_inPoly(scr, c.z, c.y)) return -1;
      if (m === 1 && n.z < -0.15 && c.z > seat.z + 0.2) return -1;
      return m;
    });
    // glass: the glasshouse pushed out a little at the screens, sides just outside the body
    const go = VH_offsetPoly(gp, [0.075, 0, 0.075, 0]);
    const GW = W + 0.03;
    let glass = VH_layAlong(
      VH_extrude(new THREE.Shape(go.map((q) => new THREE.Vector2(q[0], q[1]))), GW, bev, 2),
      GW,
      bev,
    );
    const rs = VH_REAR_SCREEN[d.body] ? VH_rearScreen(glass, P, L, W, H, belt, bev) : null;
    VH_taper(glass, L, sill, belt, roof, tumble);
    VH_smooth(glass, 0.75);
    // the windscreen glass joins the side windows' tinted, see-through group (no extra draw)
    glass = VH_retri(glass, (c, n, m) => (m === 1 && n.z > 0.15 && c.z > 0 ? 0 : m));

    /* trim, interior and details, all in one mesh */
    const B = VH_geo();
    const DARK = 0x2a2c30,
      BLACK = 0x151618,
      CHROME = 0xc9ced4,
      SEAT = d.police ? 0x26272a : 0x3b3530;
    const noseTop = Math.max(...P.filter((p) => p[0] >= 0.49).map((p) => p[1])) * H;
    const rearTop = Math.max(...P.filter((p) => p[0] <= -0.49).map((p) => p[1])) * H;
    const lampY = Math.min(noseTop - 0.09, sill + 0.42),
      tailY = Math.min(rearTop - 0.1, sill + 0.5);
    const zF = L / 2 + bev,
      xE = W / 2;
    // bumpers with a rubbing strip, grille, plates
    VH_box(B, DARK, W * 0.9, 0.11, 0.1, 0, sill + 0.06, zF - 0.01);
    VH_box(B, DARK, W * 0.9, 0.11, 0.1, 0, sill + 0.06, -zF + 0.01);
    VH_box(
      B,
      0xffffff,
      W * 0.36,
      Math.max(0.03, Math.min(0.14, lampY - sill - 0.1)),
      0.04,
      0,
      (lampY + sill + 0.18) / 2,
      zF - 0.005,
      0,
      0,
      0,
      VH_UV.grille,
      4,
    );
    VH_box(B, 0xffffff, 0.5, 0.11, 0.02, 0, sill + 0.07, zF + 0.05, 0, 0, 0, VH_UV.plate, 4);
    VH_box(
      B,
      0xffffff,
      0.5,
      0.11,
      0.02,
      0,
      Math.max(sill + 0.2, tailY - 0.2),
      -zF - 0.005,
      0,
      0,
      0,
      VH_UV.plate,
      5,
    );
    // exhaust
    VH_cyl(B, CHROME, 0.04, 0.04, 0.22, -W * 0.28, sill + 0.02, -zF + 0.02, Math.PI / 2, 0, 0);
    // the rear wiper parked across the bottom of the tailgate screen, on its round pivot
    if (rs) {
      const A = 0.3,
        wl = Math.min(0.5, W * 0.3),
        o = 0.012;
      const at = (k, lift) => [
        rs.pivot[0] + Math.cos(A) * k + rs.n[0] * lift,
        rs.pivot[1] + rs.up[1] * Math.sin(A) * k + rs.n[1] * lift,
        rs.pivot[2] + rs.up[2] * Math.sin(A) * k + rs.n[2] * lift,
      ];
      const m = at(wl / 2, o),
        pv = at(0, o);
      VH_box(B, BLACK, wl, 0.016, 0.012, m[0], m[1], m[2], rs.tilt, 0, A);
      VH_cyl(B, BLACK, 0.022, 0.022, 0.02, pv[0], pv[1], pv[2], rs.tilt - Math.PI / 2, 0, 0, 10);
    }
    // wheel wells: dark liners inside the arches
    arch.forEach((R, i) => VH_box(B, 0x0d0d0e, W - 0.62, R * 1.15, R * 1.85, 0, r + R * 0.35, i ? -wz : wz));
    // underbody shadow between the arches
    VH_box(B, 0x141416, W * 0.84, 0.03, 2 * wz - arch[0] - arch[1] - 0.1, 0, sill - bev + 0.005, 0);
    // door shut lines and handles on both sides
    const doors = [];
    for (const h of holes) {
      const us = h.map((q) => q[0]);
      doors.push([Math.min(...us) - 0.04, Math.max(...us) + 0.12]);
    }
    if (holes.length === 2) {
      doors[0][0] = zB;
      doors[1][1] = zB;
    }
    for (const sx of [-1, 1]) {
      const xs = sx * (xE + 0.003);
      for (const [z0, z1] of doors) {
        for (const z of [z0, z1])
          VH_box(B, BLACK, 0.008, belt - sill - 0.16, 0.012, xs, (belt + sill + 0.14) / 2, z);
        VH_box(B, 0x2b2e32, 0.03, 0.035, 0.15, sx * (xE + 0.01), belt - 0.1, z0 + 0.16); // satin black, as most are
      }
      // mirrors on little arms ahead of the side windows
      const zm = Math.max(...holes[0].map((q) => q[0])) - 0.08;
      VH_box(B, DARK, 0.1, 0.03, 0.06, sx * (xE * (1 - tumble * 0.05) + 0.02), belt + 0.04, zm);
      VH_box(
        B,
        DARK,
        0.09,
        0.11,
        0.17,
        sx * (xE * (1 - tumble * 0.05) + 0.1),
        belt + 0.07,
        zm,
        0,
        sx * 0.15,
        0,
      );
      VH_box(
        B,
        0x8aa0b0,
        0.005,
        0.08,
        0.13,
        sx * (xE * (1 - tumble * 0.05) + 0.1),
        belt + 0.07,
        zm - 0.09,
        0,
        Math.PI / 2,
        0,
      );
    }
    // interior: dashboard, steering wheel, seats seen through the side glass. Seats and wheel go by the
    // seat height, not the window line: a low supercar sits its people low, or the headrests come up
    // through the roof. The wheel is a reach from the shoulders, its top leaning away from the driver
    // and the column running forward and down into the dash, like a real one
    const fb = Math.max(...holes[0].filter((q) => q[1] < belt + 0.2).map((q) => q[0]), seat.z + 0.6);
    const hip = seat.y + 0.39,
      swY = Math.min(belt + 0.1, hip + 0.62),
      swZ = Math.min(fb - 0.42, seat.z + 0.3);
    VH_box(B, 0x1d1e21, W * 0.82, 0.16, 0.5, 0, belt - 0.02, fb - 0.12);
    VH_tor(B, 0x111214, 0.16, 0.022, seat.x, swY, swZ, VH_WHEEL_TILT, 0);
    VH_ell(B, 0x18191c, 0.05, 0.05, 0.03, seat.x, swY, swZ, VH_WHEEL_TILT, 0, 0, 8);
    VH_tube(B, 0x111214, 0.024, [seat.x, swY, swZ], [seat.x, belt - 0.05, fb - 0.33]);
    for (const sx of [-1, 1]) {
      VH_box(B, SEAT, 0.46, 0.62, 0.12, sx * seat.x, hip + 0.29, seat.z - 0.3, -0.18, 0, 0);
      VH_box(B, SEAT, 0.25, 0.17, 0.1, sx * seat.x, hip + 0.7, seat.z - 0.38, -0.1, 0, 0);
    }
    const rearMost = Math.min(...holes[holes.length - 1].map((q) => q[0]));
    if (seat.z - 1.15 > rearMost + 0.05 && d.body !== 'pickup' && d.body !== 'van')
      VH_box(B, SEAT, W * 0.74, 0.58, 0.14, 0, hip + 0.27, seat.z - 1.1, -0.15, 0, 0);
    if (d.body === 'van') VH_box(B, 0x1b1c1f, W * 0.9, H * 0.8, 0.04, 0, H * 0.55, seat.z - 0.5);
    // body-specific bits
    if (d.body === 'pickup') {
      VH_box(B, 0x1c1d20, W * 0.84, 0.02, L * 0.4, 0, 0.62 * H + 0.04, -L * 0.28);
      for (const sx of [-1, 1])
        VH_box(B, DARK, 0.05, 0.05, L * 0.42, sx * W * 0.44, 0.62 * H + 0.07, -L * 0.28);
    }
    if (d.body === 'suv')
      for (const sx of [-1, 1])
        VH_box(B, DARK, 0.05, 0.05, L * 0.52, sx * W * 0.37, roof + bev + 0.04, -L * 0.14);
    if (d.body === 'muscle') {
      VH_box(B, BLACK, W * 0.86, 0.05, 0.14, 0, 0.6 * H + 0.06, -L / 2 + 0.12);
      VH_box(B, BLACK, 0.5, 0.08, 0.7, 0, VH_topAt(P, L, H, L * 0.3) + 0.04, L * 0.3, -0.05, 0, 0);
    }
    if (d.body === 'super') {
      VH_box(B, BLACK, W * 0.9, 0.03, 0.3, 0, 0.67 * H + 0.26, -L / 2 + 0.3);
      for (const sx of [-1, 1]) {
        VH_box(B, BLACK, 0.04, 0.24, 0.12, sx * W * 0.32, 0.67 * H + 0.13, -L / 2 + 0.32);
        VH_box(B, BLACK, 0.02, 0.22, 0.5, sx * (xE + 0.005), sill + 0.25, -L * 0.17);
      }
    }
    if (d.body === 'van') {
      VH_box(B, BLACK, 0.012, H * 0.7, 0.01, 0, sill + H * 0.38, -zF - 0.003);
      for (const sx of [-1, 1]) {
        VH_box(B, 0x1b2430, W * 0.3, 0.32, 0.01, sx * W * 0.2, H * 0.78, -zF - 0.004);
        VH_box(B, BLACK, 0.008, H * 0.62, 0.012, sx * (xE + 0.003), sill + H * 0.34, -L * 0.02);
      }
    }
    /* a police cruiser, after a Crown Victoria Police Interceptor: thin navy and red pinstripes down the sides
     (in place of a plain black band), a steel push bar on the nose and a spotlight on the driver's windscreen
     pillar; the lettering and badge go in a decal mesh of their own */
    let decal = null;
    if (d.police) {
      const NAVY = 0x1d2f6f,
        ys = sill + 0.13;
      for (const sx of [-1, 1]) {
        VH_box(B, NAVY, 0.006, 0.035, L * 0.84, sx * (xE + 0.004), ys, 0);
        VH_box(B, 0xb3202a, 0.006, 0.014, L * 0.84, sx * (xE + 0.004), ys - 0.032, 0);
      }
      const zP = zF + 0.13,
        yT = lampY + 0.03;
      for (const sx of [-1, 1]) {
        VH_box(B, BLACK, 0.06, yT - sill + 0.1, 0.06, sx * 0.3, (yT + sill - 0.1) / 2, zP);
        VH_box(B, BLACK, 0.05, 0.05, 0.16, sx * 0.3, sill + 0.05, zP - 0.09);
        VH_box(B, 0x2a2b2e, 0.065, 0.16, 0.03, sx * 0.3, yT - 0.12, zP + 0.04);
      }
      VH_box(B, BLACK, 0.68, 0.05, 0.05, 0, yT, zP);
      VH_box(B, BLACK, 0.68, 0.05, 0.05, 0, sill + 0.12, zP);
      const zm = Math.max(...holes[0].map((q) => q[0])) - 0.02,
        xs = xE * (1 - tumble * 0.2) + 0.05;
      VH_box(B, DARK, 0.06, 0.03, 0.03, xs - 0.03, belt + 0.2, zm);
      VH_cyl(B, CHROME, 0.055, 0.065, 0.13, xs + 0.03, belt + 0.2, zm + 0.02, Math.PI / 2, 0, 0, 10);
      VH_cyl(B, 0xe8ecef, 0.056, 0.056, 0.006, xs + 0.03, belt + 0.2, zm + 0.087, Math.PI / 2, 0, 0, 10);
      const DC = VH_geo(),
        yd = (sill + belt) / 2 + 0.03;
      for (const sx of [-1, 1]) {
        const f = sx > 0 ? 0 : 1;
        VH_box(DC, 0xffffff, 0.004, 0.28, 1.18, sx * (xE + 0.006), yd, zB - 0.12, 0, 0, 0, VH_UV.police, f);
        VH_box(DC, 0xffffff, 0.004, 0.2, 0.2, sx * (xE + 0.006), yd, zB + 0.75, 0, 0, 0, VH_UV.badge, f);
      }
      decal = VH_build(DC);
    }
    /* an ambulance, after a modular box ambulance: white, a red band at the waist all round and a thin one under
     the roof, AMBULANCE down each side of the box with the star of life ahead of it, and the star on the rear
     doors. Above the waist the box sides lean in a little (see VH_taper), so the decals there lean with them */
    if (d.medic) {
      const RED = 0xc4161c,
        DC = VH_geo(),
        tt = (y) => clamp((y - belt) / Math.max(0.1, roof - belt), 0, 1),
        xAt = (y) => xE * (1 - tumble * tt(y) * (0.6 + 0.4 * tt(y)));
      const lean = (B2, uv, f, sx, y, h, w, z) => {
        const xa = xAt(y - h / 2),
          xb = xAt(y + h / 2);
        VH_box(
          B2,
          0xffffff,
          0.004,
          h,
          w,
          sx * ((xa + xb) / 2 + 0.007),
          y,
          z,
          0,
          0,
          sx * Math.atan2(xa - xb, h),
          uv,
          f,
        );
      };
      const yb = belt - 0.36,
        yl = belt + (roof - belt) * 0.3,
        yr = roof - 0.2;
      for (const sx of [-1, 1]) {
        VH_box(B, RED, 0.008, 0.22, L * 0.82, sx * (xE + 0.004), yb, 0);
        const xr = xAt(yr) + 0.004;
        VH_box(B, RED, 0.008, 0.06, L * 0.44, sx * xr, yr, -L * 0.13);
        const f = sx > 0 ? 0 : 1;
        lean(DC, VH_UV.amb, f, sx, yl, 0.38, 1.6, -L * 0.205);
        lean(DC, VH_UV.life, f, sx, yl, 0.5, 0.5, 0);
      }
      VH_box(B, RED, W * 0.86, 0.22, 0.008, 0, yb, -zF - 0.004);
      VH_box(DC, 0xffffff, 0.42, 0.42, 0.004, 0, yb - 0.34, -zF - 0.008, 0, 0, 0, VH_UV.life, 5);
      decal = VH_build(DC);
    }
    // the lamp clusters round the lit parts, after real ones: a dark bezel behind each lamp, the amber indicator
    // and the white reversing lamp inboard of the red tail lamp (they stay dark: nobody is signalling or
    // reversing), the front indicators under the headlamps, and red reflectors on the rear bumper
    for (const sx of [-1, 1]) {
      VH_box(B, 0x141517, W * 0.26, 0.15, 0.05, sx * W * 0.32, tailY, -zF + 0.02);
      VH_box(B, 0xd8861a, W * 0.085, 0.058, 0.07, sx * W * 0.2455, tailY + 0.032, -zF + 0.025);
      VH_box(B, 0xe4e6e8, W * 0.085, 0.058, 0.07, sx * W * 0.2455, tailY - 0.032, -zF + 0.025);
      VH_box(B, 0x1d1f22, W * 0.22, 0.12, 0.05, sx * W * 0.32, lampY, zF - 0.02);
      VH_box(B, 0xe0901c, W * 0.12, 0.035, 0.05, sx * W * 0.34, lampY - 0.085, zF - 0.02);
      VH_box(B, 0x9a1010, W * 0.1, 0.03, 0.01, sx * W * 0.38, sill + 0.06, -zF - 0.045);
    }
    const trim = VH_build(B);

    // lamps (swap materials for night and braking) and their glows
    const HB = VH_geo(),
      TB = VH_geo(),
      GF = VH_geo(),
      GR = VH_geo();
    for (const sx of [-1, 1]) {
      VH_box(HB, 0xffffff, W * 0.2, 0.1, 0.07, sx * W * 0.32, lampY, zF - 0.025);
      VH_box(TB, 0xffffff, W * 0.149, 0.13, 0.07, sx * W * 0.3655, tailY, -zF + 0.025); // the red part, outboard
      VH_quad(GF, 1, 0.7, 0.5, sx * W * 0.32, lampY, zF + 0.03, 'f');
      VH_quad(GR, 1, 1.1, 0.8, sx * W * 0.32, tailY, -zF - 0.03, 'b');
    }
    VH_quad(GF, 0.22, W * 2.2, 11, 0, 0.06, zF + 5.5, 'u');
    return (GEO_CACHE[key] = {
      body,
      glass,
      trim,
      head: VH_build(HB),
      tail: VH_build(TB),
      glowF: VH_build(GF),
      glowR: VH_build(GR),
      decal,
      roof: roof + bev,
      seat,
    });
  }
  /* ---- the helicopter ---- */
  // a helicopter's geometry is the same for every one of its model, so it is built once and shared (it took
  // about 10 ms on every spawn, and the copies were never freed)
  function HELI_geo(v) {
    const key = 'heli|' + v.id;
    if (GEO_CACHE[key]) return GEO_CACHE[key];
    const army = !!v.def.army;
    const PB = VH_geo(),
      B = VH_geo(),
      GL = VH_geo();
    const DARK = 0x2a2c30;
    // the cabin shell, with real openings where the glass goes (it used to be whole, the glass painted on it),
    // lined inside; seen through the glass, the two front seats, the instrument panel under its hood and the
    // sticks. The glazing: a wide screen and a window in each door
    const H = Math.PI / 2,
      T2 = Math.PI * 2;
    const WIN = [
      [H - 0.95, H + 0.95, 0.3, 1.75],
      [H + 1.02, Math.PI + 0.3, 0.42, 1.38],
      [T2 - 0.3, T2, 0.42, 1.38],
      [0, H - 1.02, 0.42, 1.38],
    ];
    const PE = [0, H - 1.02, H - 0.95, H + 0.95, H + 1.02, Math.PI + 0.3, T2 - 0.3, T2],
      TE = [0, 0.3, 0.42, 1.38, 1.75, Math.PI];
    for (let i = 0; i < PE.length - 1; i++)
      for (let k = 0; k < TE.length - 1; k++) {
        const pm = (PE[i] + PE[i + 1]) / 2,
          tm = (TE[k] + TE[k + 1]) / 2;
        if (WIN.some((w) => pm > w[0] && pm < w[1] && tm > w[2] && tm < w[3])) continue;
        const dp = PE[i + 1] - PE[i],
          dt = TE[k + 1] - TE[k];
        const g = new THREE.SphereGeometry(
          1,
          Math.max(1, Math.round(dp * 3.2)),
          Math.max(1, Math.round(dt * 3.6)),
          PE[i],
          dp,
          TE[k],
          dt,
        )
          .scale(1.2, 1.14, 1.92)
          .translate(0, 1.75, 0.6);
        VH_add(PB, g, 0);
        g.dispose();
      }
    {
      // the lining: the shell a little smaller, turned inside out
      const g = new THREE.SphereGeometry(1, 16, 10)
        .scale(1.17, 1.11, 1.88)
        .translate(0, 1.75, 0.6)
        .toNonIndexed();
      const P = g.attributes.position.array,
        N = g.attributes.normal.array;
      for (let i = 0; i < P.length; i += 9)
        for (let c = 0; c < 3; c++) {
          [P[i + 3 + c], P[i + 6 + c]] = [P[i + 6 + c], P[i + 3 + c]];
          [N[i + 3 + c], N[i + 6 + c]] = [N[i + 6 + c], N[i + 3 + c]];
        }
      for (let i = 0; i < N.length; i++) N[i] = -N[i];
      VH_add(B, g, 0x34363a);
      g.dispose();
    }
    for (const sx of [-1, 1]) {
      VH_box(B, 0x2b2d31, 0.46, 0.12, 0.5, sx * 0.35, 1.02, 0.95);
      VH_box(B, 0x2b2d31, 0.46, 0.72, 0.1, sx * 0.35, 1.42, 0.66, 0.12);
      VH_tube(B, 0x18191b, 0.02, [sx * 0.35, 0.98, 1.3], [sx * 0.35, 1.38, 1.4]);
    }
    VH_ell(B, 0x1d1e21, 0.58, 0.14, 0.28, 0, 1.6, 1.86, -0.2, 0, 0, 14);
    VH_box(B, 0x101113, 0.9, 0.32, 0.06, 0, 1.46, 1.72, -0.45);
    VH_box(B, 0x1d1e21, 0.3, 0.5, 0.5, 0, 1.12, 1.6);
    VH_ell(PB, 0, 0.75, 0.45, 1.4, 0, 2.7, -0.3);
    VH_cyl(PB, 0, 0.18, 0.36, 5, 0, 2.0, -3.2, Math.PI / 2, 0, 0, 10);
    VH_box(PB, 0, 0.1, 1.25, 0.8, 0, 2.6, -5.5, -0.35, 0, 0);
    VH_box(PB, 0, 1.7, 0.06, 0.42, 0, 2.0, -4.7);
    VH_ell(B, 0x2b2d31, 1.0, 0.5, 1.6, 0, 1.05, 0.5);
    // skids on struts
    for (const sx of [-1, 1]) {
      VH_tube(B, DARK, 0.055, [sx * 0.95, 0.12, -1.0], [sx * 0.95, 0.12, 1.9]);
      VH_tube(B, DARK, 0.055, [sx * 0.95, 0.12, 1.9], [sx * 0.95, 0.35, 2.3]);
      VH_tube(B, DARK, 0.05, [sx * 0.95, 0.12, 1.2], [sx * 0.62, 1.0, 1.2]);
      VH_tube(B, DARK, 0.05, [sx * 0.95, 0.12, -0.4], [sx * 0.62, 1.0, -0.4]);
      VH_box(B, sx > 0 ? 0xff2020 : 0x20e060, 0.06, 0.06, 0.12, sx * 0.86, 2.05, -4.7);
    }
    VH_cyl(B, DARK, 0.12, 0.14, 0.5, 0, 3.15, 0.5);
    VH_cyl(B, DARK, 0.08, 0.08, 0.3, 0, 2.2, -5.75, 0, 0, Math.PI / 2);
    for (const [p0, p1, t0, t1] of WIN) {
      const g = new THREE.SphereGeometry(1, 14, 10, p0, p1 - p0, t0, t1 - t0)
        .scale(1.2 * 1.01, 1.14 * 1.01, 1.92 * 1.01)
        .translate(0, 1.75, 0.6);
      VH_add(GL, g, 0xffffff);
      g.dispose();
    }
    const G = {
      paint: VH_build(PB),
      trim: VH_build(B),
      glass: VH_build(GL),
      crew: null,
      police: null,
      army: null,
    };
    // main rotor: four drooping blades and a disc that appears as they blur
    const rb = VH_geo();
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      VH_box(rb, 0x1e1f22, 4.7, 0.045, 0.3, Math.cos(a) * 2.45, -0.06, -Math.sin(a) * 2.45, 0, a, -0.025);
    }
    VH_cyl(rb, 0x8d9298, 0.22, 0.22, 0.16, 0, 0, 0, 0, 0, 0, 10);
    G.blades = VH_build(rb);
    G.disc = new THREE.CircleGeometry(4.9, 36).rotateX(-Math.PI / 2);
    const tb = VH_geo();
    VH_box(tb, 0x1e1f22, 0.04, 1.6, 0.14, 0, 0, 0);
    VH_box(tb, 0x1e1f22, 0.04, 0.14, 1.6, 0, 0, 0);
    G.tail = VH_build(tb);
    const nb = VH_geo();
    VH_quad(nb, { r: 1, g: 0.08, b: 0.05 }, 1, 1, 0.9, 2.05, -4.7, 's');
    VH_quad(nb, { r: 0.05, g: 1, b: 0.3 }, 1, 1, -0.9, 2.05, -4.7, 's');
    G.nav = VH_build(nb);
    const sb = VH_geo();
    VH_quad(sb, { r: 1, g: 0.1, b: 0.05 }, 1.2, 1.2, 0, 0.75, 0.5, 'u');
    VH_quad(sb, { r: 1, g: 0.1, b: 0.05 }, 1.2, 1.2, 0, 3.0, -0.5, 'u');
    G.strobe = VH_build(sb);
    if (v.def.police) {
      // the air unit: a white band along the cabin and tail boom, and a searchlight under the nose
      const pb = VH_geo();
      const band = new THREE.SphereGeometry(1, 22, 3, 0, Math.PI * 2, 1.8, 0.28)
        .scale(1.2 * 1.012, 1.14 * 1.012, 1.92 * 1.012)
        .translate(0, 1.75, 0.6);
      VH_add(pb, band, 0xf2f2ee);
      band.dispose();
      VH_box(pb, 0xf2f2ee, 0.075, 0.5, 0.44, 0, 2.3, -4.7); // on the fin
      VH_cyl(pb, 0x2a2c30, 0.13, 0.16, 0.26, 0, 0.66, 1.75, 0.5, 0, 0, 10);
      VH_cyl(pb, 0xfff8e0, 0.12, 0.12, 0.02, 0, 0.54, 1.81, 0.5, 0, 0, 10);
      G.police = VH_build(pb);
    }
    if (army) {
      // stub wings behind the cabin, each with a seven-tube rocket pod under it; a chin turret with its gun; the
      // black exhaust and an IR jammer on top, and a low-visibility serial on the boom
      const ab = VH_geo(),
        OD = 0x3e452d,
        BLK = 0x1c1d1f;
      for (const sx of [-1, 1]) {
        VH_box(ab, OD, 1.25, 0.09, 0.62, sx * 1.62, 1.55, -0.25, 0, 0, sx * -0.08);
        VH_tube(ab, BLK, 0.035, [sx * 1.2, 1.5, -0.2], [sx * 1.2, 1.36, -0.2]);
        VH_cyl(ab, OD, 0.21, 0.21, 1.25, sx * 1.95, 1.3, -0.2, Math.PI / 2, 0, 0, 10);
        VH_cyl(ab, BLK, 0.17, 0.17, 0.03, sx * 1.95, 1.3, 0.43, Math.PI / 2, 0, 0, 10); // the tubes' dark mouths
        VH_cyl(ab, BLK, 0.05, 0.05, 0.25, sx * 1.95, 1.3, -0.95, Math.PI / 2, 0, 0, 6);
        VH_box(ab, BLK, 0.36, 0.3, 0.5, sx * 0.45, 2.85, -0.7); // the engines' exhausts
      }
      VH_ell(ab, BLK, 0.24, 0.22, 0.24, 0, 0.72, 2.15);
      VH_cyl(ab, BLK, 0.035, 0.035, 0.85, 0, 0.66, 2.62, Math.PI / 2, 0, 0, 6);
      VH_cyl(ab, BLK, 0.13, 0.15, 0.3, 0, 3.3, -1.1, 0, 0, 0, 10);
      for (const sx of [-1, 1]) VH_box(ab, 0x15161a, 0.01, 0.18, 0.9, sx * 0.22, 2.1, -3.5);
      G.army = VH_build(ab);
    }
    return (GEO_CACHE[key] = G);
  }
  const SIZES = {
    hatch: { body: 'hatch', len: 3.9, wid: 1.75, hgt: 1.5, wr: 0.31 },
    sedan: { body: 'sedan', len: 4.6, wid: 1.85, hgt: 1.45, wr: 0.33 },
    suv: { body: 'suv', len: 4.8, wid: 2, hgt: 1.85, wr: 0.38 },
    pickup: { body: 'pickup', len: 5.3, wid: 2, hgt: 1.85, wr: 0.4 },
    muscle: { body: 'muscle', len: 4.8, wid: 1.95, hgt: 1.32, wr: 0.35 },
    super: { body: 'super', len: 4.5, wid: 2, hgt: 1.15, wr: 0.34 },
    van: { body: 'van', len: 5.2, wid: 2.05, hgt: 2.3, wr: 0.38 },
    taxi: { body: 'sedan', len: 4.6, wid: 1.85, hgt: 1.45, wr: 0.33 },
    police: { body: 'sedan', len: 4.9, wid: 1.9, hgt: 1.45, wr: 0.34, police: true },
  };
  /** The part of a grouped geometry painted with one material. */
  function pick(g, i) {
    const out = new THREE.BufferGeometry();
    const gs = g.groups.length
      ? g.groups.filter((x) => x.materialIndex === i)
      : i
        ? []
        : [{ start: 0, count: Infinity }];
    const src = g.index ? g.toNonIndexed() : g;
    for (const k of ['position', 'normal', 'uv']) {
      const a = src.attributes[k];
      if (!a) continue;
      const v = [];
      for (const q of gs)
        for (let n = q.start; n < Math.min(a.count, q.start + q.count); n++)
          for (let c = 0; c < a.itemSize; c++) v.push(a.array[n * a.itemSize + c]);
      out.setAttribute(k, new THREE.Float32BufferAttribute(v, a.itemSize));
    }
    return out;
  }
  const M = {
    // a colour coat under a hard clear coat where the machine can spare it; a little road dirt low down
    paint: REAL.patch(
      REAL.LOW
        ? new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.3,
            metalness: 0.35,
            envMapIntensity: 1.1,
          })
        : new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            roughness: 0.42,
            metalness: 0.45,
            clearcoat: 1,
            clearcoatRoughness: 0.06,
            envMapIntensity: 1.1,
          }),
      { macro: 0.08, foot: 0.45 },
    ),
    burnt: REAL.patch(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.25 }),
      { macro: 0.55 },
    ),
    cabin: REAL.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })),
    trim: REAL.patch(
      new THREE.MeshStandardMaterial({ map: VH_ATLAS, vertexColors: true, roughness: 0.55, metalness: 0.2 }),
    ),
    decal: REAL.patch(
      new THREE.MeshStandardMaterial({
        map: VH_ATLAS,
        vertexColors: true,
        alphaTest: 0.5,
        roughness: 0.35,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    ),
    side: REAL.patch(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.04,
        metalness: 0.5,
        transparent: true,
        opacity: 0.55,
      }),
    ),
    shield: REAL.patch(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.04,
        metalness: 0.85,
        envMapIntensity: 1.2,
      }),
    ),
    lens: REAL.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.4 })),
  };
  for (const m of [M.decal, M.side, M.shield, M.lens]) m.userData.noShadow = true;
  const split = {};
  /** The parts of a kind of car: {paint, cabin, side, shield, trim, decal, head, tail, wheel, spec, roof}. */
  function parts(kind) {
    if (split[kind]) return split[kind];
    const d = SIZES[kind];
    const cm = CM ? CM.legacyMode : undefined;
    if (CM) CM.legacyMode = true;
    const G = VH_carGeo(d);
    const out = {
      paint: pick(G.body, 0),
      cabin: pick(G.body, 1),
      side: pick(G.glass, 0),
      shield: pick(G.glass, 1),
      trim: G.trim,
      decal: G.decal,
      head: G.head,
      tail: G.tail,
      wheel: VH_wheelGeo(d.wr, 0.24),
      spec: d,
      roof: G.roof,
    };
    if (CM) CM.legacyMode = cm;
    return (split[kind] = out);
  }
  /** Where a car's four wheels go: [x, y, z][] (front left, front right, back left, back right). */
  const wheelSpots = (d) =>
    [1, -1].flatMap((sz) => [1, -1].map((sx) => [sx * (d.wid / 2 - 0.15), d.wr, sz * d.len * 0.32]));
  /**
   * Puts a car in a REAL.Batch, its nose to +z, wheels on y.
   * o: color ('#rrggbb'), lights (lamps on), burnt (a wreck burnt out), flat (its tyres are flat), wheels:false
   * (leave them off: the game turns its own).
   */
  function add(b, kind, x, y, z, ry = 0, o = {}) {
    const p = parts(kind);
    const d = p.spec;
    const { C } = REAL;
    const paint = o.burnt ? '#4a3a30' : o.color || (d.police ? '#dfe1e2' : '#7b8288');
    const low = o.flat || o.burnt ? 0.07 : 0;
    b.at(x, y - low, z, ry, 0, o.flat ? 0.02 : 0);
    b.geo(o.burnt ? M.burnt : M.paint, p.paint, paint);
    b.geo(M.cabin, p.cabin, o.burnt ? '#0d0c0b' : '#2a2a2d');
    if (!o.burnt) {
      b.geo(M.side, p.side, '#4a5a68');
      b.geo(M.shield, p.shield, '#39444e');
    }
    b.geo(M.trim, p.trim, o.burnt ? '#5a5049' : '#ffffff');
    if (p.decal && !o.burnt) b.geo(M.decal, p.decal);
    const glow = REAL.glowMat(o.lights ? 2.2 : 1);
    b.geo(o.lights ? glow : M.lens, p.head, o.burnt ? '#1a1816' : o.lights ? '#fff0d4' : '#c9d0d4');
    b.geo(o.lights ? glow : M.lens, p.tail, o.burnt ? '#1a1816' : o.lights ? '#c40a08' : '#7a0f12');
    if (kind === 'taxi' && !o.burnt) {
      b.box(M.lens, 0, p.roof + 0.11, -d.len * 0.04, 0.7, 0.2, 0.28, '#e8c24a');
    }
    if (d.police && !o.burnt) b.box(M.trim, 0, p.roof + 0.04, -d.len * 0.04, 1.3, 0.06, 0.3, '#17191b');
    if (o.wheels !== false)
      for (const [wx, wy, wz] of wheelSpots(d)) {
        if (o.burnt) b.geo(M.trim, p.wheel, '#4b4038', wx, wy + low * 0.3, wz, 0, 0, 0, 0.86);
        else b.geo(M.trim, p.wheel, '#ffffff', wx, wy, wz, 0, wx + wz);
      }
    b.pop();
    return { roof: y + p.roof, len: d.len, wid: d.wid };
  }

  /** A helicopter: {root, rotor, tailRotor, disc, nav, strobe}; its skids stand on y 0, nose to +z.
    spin(dt, speed 0..1) turns the rotors. */
  function heli({ color = '#5d6a58', dull = false } = {}) {
    const cm = CM ? CM.legacyMode : undefined;
    if (CM) CM.legacyMode = true;
    const G = HELI_geo({ id: 'heli', def: {} });
    if (CM) CM.legacyMode = cm;
    const root = new THREE.Group();
    const paint = REAL.patch(
      new THREE.MeshStandardMaterial({ roughness: dull ? 0.7 : 0.34, metalness: dull ? 0.15 : 0.4 }),
      { macro: 0.12 },
    );
    paint.color.copy(REAL.C(color));
    const mesh = (g, m, cast = true) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = cast;
      return o;
    };
    const glass = new THREE.MeshStandardMaterial({
      color: 0x8b9aa2,
      transparent: true,
      opacity: 0.34,
      roughness: 0.04,
      metalness: 0.6,
      depthWrite: false,
    });
    root.add(mesh(G.paint, paint), mesh(G.trim, M.trim), mesh(G.glass, glass, false));
    const rotor = new THREE.Group();
    rotor.position.set(0, 3.42, 0.5);
    const disc = new THREE.Mesh(
      G.disc,
      new THREE.MeshBasicMaterial({
        color: 0x18191b,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    disc.position.y = -0.08;
    rotor.add(mesh(G.blades, M.trim), disc);
    const tailRotor = new THREE.Group();
    tailRotor.position.set(0.2, 2.2, -5.75);
    tailRotor.add(mesh(G.tail, M.trim));
    root.add(rotor, tailRotor);
    const nav = REAL.halos([
      { x: 0.9, y: 2.05, z: -4.7, r: 1, color: '#ff3020', power: 1 },
      { x: -0.9, y: 2.05, z: -4.7, r: 1, color: '#30ff70', power: 1 },
    ]);
    const strobe = REAL.halos([
      { x: 0, y: 0.75, z: 0.5, r: 2.2, color: '#ff4030', power: 1.6 },
      { x: 0, y: 3, z: -0.5, r: 2.2, color: '#ff4030', power: 1.6 },
    ]);
    root.add(nav, strobe);
    let t = 0;
    return {
      root,
      rotor,
      tailRotor,
      disc,
      nav,
      strobe,
      paint,
      spin(dt, speed = 1) {
        t += dt;
        rotor.rotation.y += dt * 26 * speed;
        tailRotor.rotation.x += dt * 38 * speed;
        disc.material.opacity = 0.24 * speed;
        strobe.visible = t % 1.1 < 0.12;
      },
      dispose() {
        paint.dispose();
        glass.dispose();
        disc.material.dispose();
        for (const h of [nav, strobe]) {
          h.geometry.dispose();
          h.material.dispose();
        }
      },
    };
  }
  window.CARS = {
    SIZES,
    heli,
    M,
    parts,
    add,
    wheelSpots,
    PAINTS: [
      '#8d9396',
      '#d9d8d2',
      '#1d2024',
      '#5b1719',
      '#1f3350',
      '#4b5257',
      '#6b6253',
      '#2f3d35',
      '#a8a297',
    ],
  };
  if (CM) CM.legacyMode = CM0;
})();
