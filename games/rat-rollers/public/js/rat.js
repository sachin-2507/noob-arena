// The rats. Each body is sculpted from soft blobs that melt into each other (a distance field turned into one skin),
// then covered in short fur: thin shells of hair tips over the skin. Ears, paws, tail, eyes, whiskers and clothes
// are a second skin on the same bones. No model files.
import * as THREE from 'three';
import { RATS } from './looks.js';
export { RATS };
import { dissolve } from './near.js';
import { Loose } from './loose.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = (h) => new THREE.Color(h);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- who they are
const PINK = 0xe79a96;

// ---------------------------------------------------------------- bones: [name, parent, x, y, z]
const BONES = [
  ['hips', -1, 0, 0.12, 0],
  ['chest', 0, 0, 0.32, 0],
  ['head', 1, 0, 0.5, 0.01],
  ['armL', 1, 0.135, 0.405, 0.02],
  ['armR', 1, -0.135, 0.405, 0.02],
  ['foreL', 3, 0.2, 0.315, 0.04],
  ['foreR', 4, -0.2, 0.315, 0.04],
  ['legL', 0, 0.1, 0.125, 0.015],
  ['legR', 0, -0.1, 0.125, 0.015],
  ['earL', 2, 0.115, 0.755, -0.01],
  ['earR', 2, -0.115, 0.755, -0.01],
  ['eyeL', 2, 0.084, 0.672, 0.128],
  ['eyeR', 2, -0.084, 0.672, 0.128],
  ['t0', 0, 0, 0.105, -0.16],
  ['t1', 13, 0, 0.105, -0.265],
  ['t2', 14, 0, 0.105, -0.37],
  ['t3', 15, 0, 0.105, -0.475],
  ['t4', 16, 0, 0.105, -0.58],
  ['s0', 1, 0.055, 0.465, -0.125],
  ['s1', 18, 0.055, 0.375, -0.14],
  ['q0', 1, 0.015, 0.465, -0.13],
  ['q1', 20, 0.015, 0.385, -0.145],
  // for making faces: an open mouth, the smile it replaces, a tongue of four joints, and brows
  ['mouth', 2, 0, 0.572, 0.226],
  ['smile', 2, 0, 0.59, 0.232],
  ['k0', 2, 0, 0.568, 0.212],
  ['k1', 24, 0, 0.568, 0.262],
  ['k2', 25, 0, 0.568, 0.307],
  ['k3', 26, 0, 0.568, 0.35],
  ['browL', 2, 0.084, 0.728, 0.142],
  ['browR', 2, -0.084, 0.728, 0.142],
  ['lidL', 2, 0.084, 0.672, 0.12],
  ['lidR', 2, -0.084, 0.672, 0.12],
  // the end of the tail, and the upper half of each ear
  ['t5', 17, 0, 0.105, -0.685],
  ['t6', 32, 0, 0.105, -0.79],
  ['t7', 33, 0, 0.105, -0.895],
  ['tipL', 9, 0.154, 0.829, -0.038],
  ['tipR', 10, -0.154, 0.829, -0.038],
];
const LINK = 0.105; // metres from one joint of the tail to the next
const EAR = [0.417, 0.872, -0.259]; // which way the left ear points
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const TAIL = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'].map((n) => B[n]);

// ---------------------------------------------------------------- the body as a distance field
const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return b + (a - b) * h - k * h * (1 - h);
};
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const px = x - cx,
    py = y - cy,
    pz = z - cz;
  const k0 = Math.hypot(px / rx, py / ry, pz / rz),
    k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => {
  const dx = bx - ax,
    dy = by - ay,
    dz = bz - az;
  const t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - lerp(ra, rb, t);
};
function parts(x, y, z, fat, o) {
  const ax = Math.abs(x);
  o.hips = Math.min(
    ell(x, y, z, 0, 0.195, -0.012, 0.182 * fat, 0.15, 0.176 * fat),
    ell(ax, y, z, 0.108, 0.115, 0.035, 0.078, 0.092, 0.098) + 0.004,
  );
  o.chest = ell(x, y, z, 0, 0.335, 0, 0.148 * fat, 0.17, 0.138 * fat);
  o.head = smin(
    smin(
      ell(x, y, z, 0, 0.648, 0.0, 0.176, 0.158, 0.163),
      ell(ax, y, z, 0.066, 0.603, 0.098, 0.076, 0.066, 0.07),
      0.05,
    ),
    ell(x, y, z, 0, 0.604, 0.165, 0.058, 0.047, 0.078),
    0.055,
  );
  o.head = smin(o.head, cap(x, y, z, 0, 0.47, 0, 0, 0.56, 0.01, 0.1, 0.12), 0.05);
  o.arm = cap(ax, y, z, 0.12, 0.41, 0.015, 0.2, 0.315, 0.04, 0.048, 0.04);
  o.fore = cap(ax, y, z, 0.2, 0.315, 0.04, 0.232, 0.248, 0.072, 0.04, 0.03);
  return o;
}
const PO = {};
function dist(x, y, z, fat) {
  const p = parts(x, y, z, fat, PO);
  let d = smin(p.hips, p.chest, 0.09);
  d = smin(d, p.head, 0.045);
  d = smin(d, smin(p.arm, p.fore, 0.02), 0.035);
  // eye sockets, a little dent for each eye
  const e = Math.hypot(Math.abs(x) - 0.086, y - 0.672, z - 0.152) - 0.047;
  d = -smin(-d, e, 0.018);
  return d;
}

/** Surface nets: turns the field into a smooth mesh of near-square faces. */
function skin(cell, fat) {
  const lo = [-0.31, 0.0, -0.24],
    hi = [0.31, 0.84, 0.28];
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 2);
  const [nx, ny, nz] = n;
  const f = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        f[at(i, j, k)] = dist(lo[0] + i * cell, lo[1] + (j - 1) * cell, lo[2] + k * cell, fat);
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [],
    idx = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let sx = 0,
          sy = 0,
          sz = 0,
          c = 0;
        for (let a = 0; a < 3; a++)
          for (let e = 0; e < 4; e++) {
            const u = e & 1,
              v = e >> 1;
            const p = a === 0 ? [0, u, v] : a === 1 ? [u, 0, v] : [u, v, 0];
            const q = p.slice();
            q[a] = 1;
            const d0 = f[at(i + p[0], j + p[1], k + p[2])],
              d1 = f[at(i + q[0], j + q[1], k + q[2])];
            if (d0 < 0 === d1 < 0) continue;
            const t = d0 / (d0 - d1);
            sx += i + lerp(p[0], q[0], t);
            sy += j + lerp(p[1], q[1], t);
            sz += k + lerp(p[2], q[2], t);
            c++;
          }
        if (!c) continue;
        id[at(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (sx / c) * cell, lo[1] + (sy / c - 1) * cell, lo[2] + (sz / c) * cell);
      }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = f[at(i, j, k)] < 0;
        if (s !== f[at(i + 1, j, k)] < 0)
          quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
        if (s !== f[at(i, j + 1, k)] < 0)
          quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
        if (s !== f[at(i, j, k + 1)] < 0)
          quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
      }
  // settle each corner exactly on the surface, with the field's own normal
  const P = new Float32Array(pos),
    N = new Float32Array(pos.length);
  const e = 0.002;
  for (let v = 0; v < P.length; v += 3) {
    for (let r = 0; r < 2; r++) {
      const x = P[v],
        y = P[v + 1],
        z = P[v + 2];
      let gx = dist(x + e, y, z, fat) - dist(x - e, y, z, fat),
        gy = dist(x, y + e, z, fat) - dist(x, y - e, z, fat),
        gz = dist(x, y, z + e, fat) - dist(x, y, z - e, fat);
      const l = Math.hypot(gx, gy, gz) || 1;
      gx /= l;
      gy /= l;
      gz /= l;
      const d = clamp(dist(x, y, z, fat), -cell, cell);
      if (!r) {
        P[v] -= gx * d * 0.9;
        P[v + 1] -= gy * d * 0.9;
        P[v + 2] -= gz * d * 0.9;
      }
      N[v] = gx;
      N[v + 1] = gy;
      N[v + 2] = gz;
    }
  }
  return { P, N, idx };
}

/** Which bones move this point of the body, and how much. */
function weights(x, y, z, fat, out) {
  const p = parts(x, y, z, fat, PO);
  const left = x > 0;
  const k = 0.03;
  const w = (d) => Math.exp(-Math.max(0, d + 0.02) / k);
  const all = [
    [B.hips, w(p.hips) * (1 - ss(0.22, 0.34, y))],
    [B.chest, w(p.chest) * ss(0.14, 0.27, y) * (1 - ss(0.47, 0.54, y))],
    [B.head, w(p.head) * ss(0.45, 0.545, y)],
    [left ? B.armL : B.armR, w(p.arm) * 1.4 * ss(0.115, 0.16, Math.abs(x))],
    [left ? B.foreL : B.foreR, w(p.fore) * 1.6 * ss(0.17, 0.205, Math.abs(x))],
    [
      left ? B.legL : B.legR,
      0.8 * w(ell(Math.abs(x), y, z, 0.108, 0.1, 0.04, 0.07, 0.08, 0.09)) * (1 - ss(0.08, 0.18, y)),
    ],
  ];
  all.sort((a, b) => b[1] - a[1]);
  let s = 0;
  for (let i = 0; i < 4; i++) s += all[i][1];
  for (let i = 0; i < 4; i++) {
    out.i[i] = all[i][0];
    out.w[i] = s > 1e-9 ? all[i][1] / s : i === 0 ? 1 : 0;
  }
  return out;
}

/** The coat: base colour, belly, and each rat's own markings. */
function coat(L) {
  const fur = C(L.fur),
    belly = C(L.belly),
    hood = L.hood !== undefined && C(L.hood),
    blaze = L.blaze !== undefined && C(L.blaze),
    pts = L.points !== undefined && C(L.points);
  const c = new THREE.Color();
  const blush = C(0xf0a090);
  return (x, y, z) => {
    const ax = Math.abs(x);
    c.copy(fur);
    // darker along the back, like real rats
    c.multiplyScalar(1 - 0.12 * ss(0.02, -0.14, z) * ss(0.1, 0.3, y));
    const b = ss(0.02, 0.1, z - ax * 0.35 + 0.03) * (1 - ss(0.44, 0.56, y));
    c.lerp(belly, b);
    const m = ss(0.13, 0.2, z) * (1 - ss(0.62, 0.68, y));
    c.lerp(belly, m * 0.9);
    if (hood) {
      const wob = 0.02 * Math.sin(x * 40) + 0.02 * Math.sin(z * 33 + 1);
      const h = ss(0.4, 0.44, y + wob) * (1 - ss(0.028, 0.045, ax + 0.03 * ss(0.7, 0.6, y)) * 0 - 0);
      const stripe = ss(0.045, 0.03, ax + wob * 0.6) * ss(-0.04, -0.09, z);
      c.lerp(hood, clamp(Math.max(h, stripe), 0, 1));
      c.lerp(belly, ss(0.03, 0.018, ax) * ss(0.6, 0.66, y) * ss(0.02, 0.08, z)); // a white blaze up the nose
      c.lerp(belly, m);
    }
    if (blaze)
      c.lerp(blaze, ss(0.045, 0.02, ax - 0.03 * ss(0.68, 0.6, y)) * ss(0.02, 0.09, z) * ss(0.57, 0.62, y));
    if (pts) {
      c.lerp(pts, ss(0.15, 0.225, z) * 0.85);
      c.lerp(pts, ss(0.17, 0.24, ax) * (1 - ss(0.36, 0.45, y)) * 0.8);
      c.lerp(pts, ss(0.12, 0.02, y) * 0.6);
    }
    // pink cheeks
    const q = Math.hypot(ax - 0.118, y - 0.612, z - 0.12);
    c.lerp(blush, ss(0.05, 0.01, q) * (hood ? 0 : 0.35));
    return c;
  };
}

// ---------------------------------------------------------------- the second skin: everything without fur
const KIND = { skin: 0, eye: 1, cloth: 2, plain: 3 };
class Bits {
  constructor() {
    this.list = [];
  }
  /** Adds a shape on a bone (positions are in the standing rat's own space). col: colour or (x, y, z) => colour. */
  add(geo, bone, col, rough = 0.6, metal = 0, kind = KIND.plain, wf = null) {
    const g = geo.index ? geo : geo;
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3),
      p = new Float32Array(n * 3),
      si = new Uint16Array(n * 4),
      sw = new Float32Array(n * 4);
    const base = typeof col === 'function' ? null : C(col);
    const a = g.attributes.position;
    for (let i = 0; i < n; i++) {
      const q = base || col(a.getX(i), a.getY(i), a.getZ(i), i);
      c[i * 3] = q.r;
      c[i * 3 + 1] = q.g;
      c[i * 3 + 2] = q.b;
      p[i * 3] = rough;
      p[i * 3 + 1] = metal;
      p[i * 3 + 2] = kind;
      if (wf) {
        const [b0, b1, t] = wf(a.getX(i), a.getY(i), a.getZ(i), i);
        si[i * 4] = b0;
        si[i * 4 + 1] = b1;
        sw[i * 4] = 1 - t;
        sw[i * 4 + 1] = t;
      } else {
        si[i * 4] = bone;
        sw[i * 4] = 1;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aP', new THREE.BufferAttribute(p, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.list.push(g);
    return this;
  }
  build() {
    for (const g of this.list)
      for (const k of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv', 'color', 'aP', 'skinIndex', 'skinWeight'].includes(k))
          g.deleteAttribute(k);
    const m = mergeGeometries(this.list);
    this.list.forEach((g) => g.dispose());
    return m;
  }
}
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) =>
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      typeof s === 'number' ? V(s, s, s) : V(...s),
    ),
  );
const ball = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
/** A rounded stick between two points. */
function stick(a, b, ra, rb, seg = 8) {
  const d = b.clone().sub(a),
    l = d.length();
  const pts = [];
  for (let i = 0; i <= 4; i++)
    pts.push(
      new THREE.Vector2(Math.sin((i / 4) * (Math.PI / 2)) * ra, -Math.cos((i / 4) * (Math.PI / 2)) * ra),
    );
  for (let i = 0; i <= 4; i++)
    pts.push(
      new THREE.Vector2(
        Math.cos((i / 4) * (Math.PI / 2)) * rb + 1e-5,
        l + Math.sin((i / 4) * (Math.PI / 2)) * rb,
      ),
    );
  const g = new THREE.LatheGeometry(pts, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate(a.x, a.y, a.z);
}
/** Any (u, v) sheet: f(u, v) gives a point. */
function sheet(nu, nv, f) {
  const g = new THREE.PlaneGeometry(1, 1, nu, nv);
  const p = g.attributes.position;
  const t = V(0, 0, 0);
  for (let j = 0, i = 0; j <= nv; j++)
    for (let k = 0; k <= nu; k++, i++) {
      f(k / nu, j / nv, t);
      p.setXYZ(i, t.x, t.y, t.z);
    }
  g.computeVertexNormals();
  return g;
}

function ears(bits, L, fine) {
  const pink = C(L.points !== undefined ? 0xb7766a : L.hood !== undefined ? 0xc98a86 : 0xe58f8c),
    deep = pink.clone().multiplyScalar(0.62).lerp(C(0x8a2f38), 0.25),
    back = C(L.points !== undefined ? L.points : L.hood !== undefined ? L.hood : L.fur);
  const c = new THREE.Color();
  const R = 0.128 * L.ear;
  for (const s of [1, -1]) {
    const nu = fine ? 28 : 16,
      nv = fine ? 9 : 5;
    const at = (front) => (u, v, t) => {
      const a = u * Math.PI * 2,
        r = v;
      // rounder on top, narrower where it meets the head
      const lx = Math.sin(a) * r,
        ly = Math.cos(a) * r;
      const w = R * (0.94 - 0.16 * ss(0, -1, ly));
      const cup = (1 - r * r) * 0.036 - 0.012 * ss(0.8, 1, r);
      const thick = 0.0075 * Math.sqrt(Math.max(0, 1 - r * r * 0.97));
      t.set(lx * w, ly * R + R * 0.8, -cup + (front ? thick : -thick) + 0.018 * (lx * s) * r);
    };
    for (const front of [true, false]) {
      const g = sheet(nu, nv, at(front));
      if (front) {
        const ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
        g.computeVertexNormals();
      }
      // the seam of the sheet: same normals both sides
      const nn = g.attributes.normal;
      for (let j = 0; j <= nv; j++) {
        const a = j * (nu + 1),
          b = a + nu;
        const x = nn.getX(a) + nn.getX(b),
          y = nn.getY(a) + nn.getY(b),
          z = nn.getZ(a) + nn.getZ(b),
          l = Math.hypot(x, y, z) || 1;
        nn.setXYZ(a, x / l, y / l, z / l);
        nn.setXYZ(b, x / l, y / l, z / l);
      }
      const col = [];
      for (let j = 0; j <= nv; j++) for (let k = 0; k <= nu; k++) col.push(j / nv);
      place(g, 0.112 * s, 0.742, -0.012, -0.12, 0.34 * s, -0.5 * s);
      bits.add(
        g,
        s > 0 ? B.earL : B.earR,
        (x, y, z, i) =>
          front
            ? c
                .copy(deep)
                .lerp(pink, ss(0.05, 0.75, col[i]))
                .lerp(back, ss(0.9, 1, col[i]) * 0.7) // short hair at the root, bare skin with a pink rim further out, a few veins
            : c
                .copy(back)
                .multiplyScalar(0.7 + 0.1 * Math.sin(x * 190 + y * 60) * Math.sin(y * 170))
                .lerp(
                  pink,
                  0.1 +
                    0.34 * ss(0.35, 1, col[i]) +
                    (fine
                      ? 0.16 * ss(0.86, 1, Math.abs(Math.sin(x * 95 * s + z * 40))) * ss(0.95, 0.4, col[i])
                      : 0),
                ),
        front ? 0.55 : 0.85,
        0,
        KIND.skin,
        // the root is stiff, the thin rim bends
        (x, y, z) => [
          s > 0 ? B.earL : B.earR,
          s > 0 ? B.tipL : B.tipR,
          ss(
            0.22,
            0.85,
            ((x * s - 0.112) * EAR[0] + (y - 0.742) * EAR[1] + (z + 0.012) * EAR[2]) / (R * 1.8),
          ),
        ],
      );
    }
  }
}

function face(bits, L, fine) {
  const nose = L.points !== undefined || L.hood !== undefined ? 0x7a3b3c : 0xe4797c;
  // eyes: a big dark pupil in a coloured ring, wet and shiny, with two glints
  const iris = C(L.eye),
    c = new THREE.Color();
  for (const s of [1, -1]) {
    const bone = s > 0 ? B.eyeL : B.eyeR;
    const g = ball(0.0465, fine ? 26 : 14, fine ? 20 : 10);
    g.rotateX(Math.PI / 2); // its pole looks ahead
    const pa = g.attributes.position;
    const ang = [];
    for (let i = 0; i < pa.count; i++) ang.push(Math.acos(clamp(pa.getZ(i) / 0.0465, -1, 1)));
    place(g, 0.084 * s, 0.672, 0.12, -0.03, 0.4 * s, 0);
    bits.add(
      g,
      bone,
      (x, y, z, i) => {
        const a = ang[i];
        c.setRGB(0.006, 0.004, 0.004);
        c.lerp(iris, ss(0.62, 0.74, a) * (1 - ss(1.0, 1.12, a)) * (0.55 + 0.45 * ss(0.03, -0.03, y - 0.672)));
        return c;
      },
      0.06,
      0,
      KIND.eye,
    );
    const d = V(0.32, 0.5, 0.86).normalize().multiplyScalar(0.0445);
    bits.add(
      place(ball(0.0105, 8, 6), 0.084 * s + d.x * 0.7 + 0.012 * s, 0.672 + d.y, 0.12 + d.z),
      bone,
      0xffffff,
      0.2,
      0,
      KIND.eye,
    );
    bits.add(
      place(ball(0.005, 6, 5), 0.084 * s - 0.012 + 0.012 * s, 0.672 - 0.018, 0.12 + 0.041),
      bone,
      0xdfe8f5,
      0.2,
      0,
      KIND.eye,
    );
  }
  bits.add(
    place(ball(0.021, 14, 10), 0, 0.622, 0.238, 0.2, 0, 0, [1.2, 0.82, 0.8]),
    B.head,
    nose,
    0.22,
    0,
    KIND.skin,
  );
  // a small smile
  for (const s of [1, -1]) {
    const pts = [
      V(0, 0.5945, 0.2425),
      V(0.007 * s, 0.5835, 0.2415),
      V(0.019 * s, 0.5795, 0.2365),
      V(0.033 * s, 0.587, 0.225),
      V(0.042 * s, 0.6005, 0.213),
    ];
    bits.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.0029, 5), B.smile, 0x4a1c1a, 0.7);
  }
  tease(bits, L, fine);
  for (const s of [1, -1])
    bits.add(
      place(new THREE.BoxGeometry(0.0115, 0.02, 0.006), 0.0064 * s, 0.5745, 0.2345, 0.12),
      B.head,
      0xfff6e2,
      0.3,
    );
  // whiskers
  const wc = L.hood !== undefined || L.fur < 0x808080 ? 0xe9e6e0 : 0x8f857c;
  for (const s of [1, -1])
    for (let i = 0, n = fine ? 5 : 3; i < n; i++) {
      const up = (i - (n - 1) * 0.74) * (fine ? 0.02 : 0.032); // the highest passes below the eye
      const a = V(0.044 * s, 0.603 + up * 0.35, 0.196 - i * 0.004),
        b = V((0.185 + (i % 2) * 0.02) * s, 0.598 + up * 2.4, 0.2 - i * 0.012);
      const mid = a
        .clone()
        .lerp(b, 0.55)
        .add(V(0, 0.012, 0.014));
      bits.add(
        new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 7, 0.0011, 3),
        B.head,
        wc,
        0.5,
      );
    }
}

/** The parts for making faces. They stay folded away until the rat teases someone or gets teased. */
function tease(bits, L, fine) {
  // the open mouth: dark inside, with a soft lip all round
  bits.add(
    place(ball(1, fine ? 18 : 10, fine ? 12 : 7), 0, 0.572, 0.226, 0.1, 0, 0, [0.024, 0.02, 0.013]),
    B.mouth,
    0x2c060b,
    0.45,
    0,
    KIND.skin,
  );
  bits.add(
    place(
      new THREE.TorusGeometry(0.0235, 0.0046, fine ? 8 : 5, fine ? 26 : 14),
      0,
      0.572,
      0.2315,
      0.1,
      0,
      0,
      [1, 0.84, 1],
    ),
    B.mouth,
    0xb4575a,
    0.42,
    0,
    KIND.skin,
  );
  // the tongue: broad and soft, a groove down the middle, round at the tip, wet
  const nu = fine ? 26 : 12,
    nv = fine ? 26 : 12,
    root = C(0xa3243d),
    tip = C(0xf0707f),
    c = new THREE.Color();
  const Z0 = 0.205,
    LEN = 0.19;
  const groove = (x, t) => Math.exp(-((x / 0.0062) ** 2)) * (1 - ss(0.72, 0.95, t));
  const g = sheet(nu, nv, (u, v, o) => {
    const a = (u - 0.25) * Math.PI * 2; // the seam runs along the underside
    const end = v > 0.8 ? Math.sqrt(Math.max(0, 1 - ((v - 0.8) / 0.2) ** 2)) : 1;
    const w = 0.0265 * (1 + 0.2 * Math.sin(Math.PI * Math.min(1, v * 1.15))) * end + 1e-4,
      th = 0.0115 * (1 - 0.3 * v) * (0.35 + 0.65 * end) * (end > 0 ? 1 : 0);
    const ca = Math.cos(a),
      sa = Math.sin(a);
    const x = Math.sign(ca) * Math.abs(ca) ** 0.85 * w;
    o.set(x, 0.568 + sa * th - (sa > 0 ? groove(x, v) * 0.0052 * sa : 0), Z0 + LEN * v);
  });
  bits.add(
    g,
    B.k0,
    (x, y, z) => {
      const t = (z - Z0) / LEN;
      c.copy(root).lerp(tip, ss(0.05, 0.75, t));
      const top = y > 0.569;
      if (top)
        c.multiplyScalar(
          (1 - 0.42 * groove(x, t)) * (0.93 + 0.1 * Math.abs(Math.sin(x * 900) * Math.sin(z * 820))),
        ); // little bumps
      else c.lerp(C(0xf7a3a6), 0.35);
      return c;
    },
    0.16,
    0,
    KIND.skin,
    (x, y, z) => {
      const f = clamp((z - 0.232) / 0.045, 0, 2.999),
        i = Math.floor(f);
      return [B.k0 + i, B.k1 + i, f - i];
    },
  );
  const dark = C(L.hood !== undefined ? 0x8c8a92 : L.points !== undefined ? L.points : L.fur).multiplyScalar(
    L.hood !== undefined ? 1 : 0.34,
  );
  const skin = coat(L);
  for (const s of [1, -1]) {
    // brows: a tuft of short hairs combed outwards
    const n = fine ? 30 : 11;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        row = fine ? (i % 3) - 1 : (i % 2) - 0.5,
        j = Math.sin(i * 12.9) * 0.5;
      const a = V(
        (0.044 + 0.074 * u) * s,
        0.717 + 0.02 * Math.sin(Math.PI * (0.18 + 0.72 * u)) + row * 0.0042,
        0.1655 - 0.036 * u * u - 0.004 * Math.abs(row),
      );
      const l = 0.021 * (1 - 0.3 * u);
      const b = a
        .clone()
        .add(V((0.84 + 0.1 * j) * l * s, (0.42 - 0.75 * u + 0.25 * j) * l, (0.12 - 0.42 * u) * l));
      bits.add(
        stick(a, b, fine ? 0.0031 : 0.0046, 0.0007, fine ? 5 : 4),
        s > 0 ? B.browL : B.browR,
        dark.clone().multiplyScalar(0.85 + 0.3 * Math.abs(j)),
        0.95,
      );
    }
    // eyelids, for an eye squeezed shut: furry skin with a crease and a few crinkles
    const lid = s > 0 ? B.lidL : B.lidR,
      R = [0.0485, 0.043, 0.0445];
    bits.add(
      place(ball(1, fine ? 20 : 12, fine ? 14 : 8), 0.084 * s, 0.672, 0.12, -0.03, 0.4 * s, 0, R),
      lid,
      (x, y, z) => skin(x, y, z).multiplyScalar(0.92),
      0.95,
    );
    const on = (u, v) => V(u * R[0], v * R[1], Math.sqrt(Math.max(0, 1 - u * u - v * v)) * R[2] + 0.0004);
    const line = (P, r) =>
      bits.add(
        place(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(P.map(([u, v]) => on(u * s, v))),
            fine ? 14 : 7,
            r,
            5,
          ),
          0.084 * s,
          0.672,
          0.12,
          -0.03,
          0.4 * s,
          0,
        ),
        lid,
        0x2a1512,
        0.7,
      );
    line(
      [
        [-0.82, -0.22],
        [-0.45, 0.04],
        [0, 0.14],
        [0.45, 0.04],
        [0.86, -0.24],
      ],
      0.0034,
    );
    if (fine) {
      line(
        [
          [0.6, 0.2],
          [0.78, 0.12],
          [0.93, 0.1],
        ],
        0.0016,
      );
      line(
        [
          [0.62, -0.42],
          [0.76, -0.38],
          [0.88, -0.4],
        ],
        0.0016,
      );
      line(
        [
          [-0.5, -0.4],
          [0, -0.3],
          [0.4, -0.42],
        ],
        0.0013,
      );
    }
  }
}

function limbs(bits, L, fine) {
  const skinC = C(L.points !== undefined ? 0xb98577 : PINK),
    dark = skinC.clone().multiplyScalar(0.8);
  const seg = fine ? 9 : 6;
  for (const s of [1, -1]) {
    const fb = s > 0 ? B.foreL : B.foreR,
      lb = s > 0 ? B.legL : B.legR;
    // hands: a small palm and four fingers
    bits.add(
      stick(V(0.23 * s, 0.252, 0.07), V(0.241 * s, 0.224, 0.082), 0.02, 0.0225, seg),
      fb,
      skinC,
      0.55,
      0,
      KIND.skin,
    );
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.36;
      const p = V((0.242 + Math.sin(a) * 0.012) * s, 0.216, 0.084 + Math.sin(a) * 0.017);
      bits.add(
        stick(
          p,
          p.clone().add(V((0.012 + Math.sin(a) * 0.004) * s, -0.028, Math.sin(a) * 0.024 + 0.006)),
          0.0078,
          0.0062,
          5,
        ),
        fb,
        skinC,
        0.55,
        0,
        KIND.skin,
      );
    }
    // legs and long back feet with toes
    bits.add(
      stick(V(0.1 * s, 0.09, 0.03), V(0.1 * s, 0.03, 0.015), 0.034, 0.024, seg),
      lb,
      dark,
      0.6,
      0,
      KIND.skin,
    );
    bits.add(
      place(
        ball(0.034, fine ? 14 : 9, fine ? 10 : 6),
        0.102 * s,
        0.021,
        0.05,
        0,
        0.14 * s,
        0,
        [0.95, 0.56, 1.8],
      ),
      lb,
      skinC,
      0.55,
      0,
      KIND.skin,
    );
    for (let i = 0; i < 4; i++) {
      const q = (i - 1.5) / 1.5;
      const p = V(0.104 * s + q * 0.021, 0.017, 0.1 - Math.abs(q) * 0.008);
      bits.add(
        stick(
          p,
          p.clone().add(V(q * 0.013 + 0.003 * s, -0.004, 0.032 - Math.abs(q) * 0.006)),
          0.0105,
          0.0085,
          6,
        ),
        lb,
        skinC,
        0.5,
        0,
        KIND.skin,
      );
    }
  }
  // the tail: pink, ringed, thinner to the tip
  const n = fine ? 84 : 34;
  const len = 0.01 + LINK * 8;
  const g = sheet(fine ? 10 : 7, n, (u, v, t) => {
    const a = u * Math.PI * 2;
    let r =
      (lerp(0.027, 0.0065, Math.pow(v, 0.75)) + 0.014 * ss(0.09, 0, v)) *
      (1 + (fine ? 0.05 * Math.sin(v * 250) : 0));
    if (v > 0.99) r = 0.0005;
    t.set(Math.cos(a) * r, 0.105 + Math.sin(a) * r, -0.15 - v * len);
  });
  const tc = C(L.points !== undefined ? 0x9c6a5a : 0xe3a09a),
    c = new THREE.Color();
  bits.add(
    g,
    0,
    (x, y, z) => c.copy(tc).multiplyScalar(0.9 + 0.12 * Math.sin(((z + 0.15) / len) * 250)),
    0.6,
    0,
    KIND.skin,
    (x, y, z) => {
      // each ring goes with the two joints next to it, so the tail bends in a curve and not in corners
      const q = clamp((-z - 0.16) / LINK - 0.5, -1, 7);
      if (q < 0) return [B.hips, B.t0, z > -0.16 ? 0.5 * ss(-0.13, -0.16, z) : 0.5 + 0.5 * ss(-0.5, 0, q)];
      const i = Math.min(6, Math.floor(q));
      return [TAIL[i], TAIL[i + 1], ss(0, 1, q - i)];
    },
  );
}

function scarf(bits, L, fine) {
  const [a, b] = L.scarf.map(C);
  const c = new THREE.Color();
  const fat = L.fat || 1;
  const ring = sheet(fine ? 48 : 24, fine ? 14 : 8, (u, v, t) => {
    const q = u * Math.PI * 2,
      w = v * Math.PI * 2;
    // two loose folds round the neck
    const fold = 1 + 0.1 * Math.sin(q * 3 + w * 2) + 0.06 * Math.sin(q * 7 + 1.3);
    const r = 0.036 * fold,
      h = 0.047 * fold;
    const R = 0.118 * (0.55 + 0.45 * fat);
    t.set(
      Math.sin(q) * (R + Math.cos(w) * r),
      0.482 + Math.sin(w) * h + 0.012 * Math.sin(q + 0.6) - 0.012 * Math.cos(q),
      Math.cos(q) * (R + Math.cos(w) * r),
    );
  });
  const uv = ring.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 3);
  bits.add(ring, B.chest, a, 0.95, 0, KIND.cloth);
  // the two ends hang down the back, striped near the tips
  const ends = [
    [0.055, 0.2, 0.066, B.s0, B.s1, 0.12],
    [0.012, 0.165, 0.062, B.q0, B.q1, -0.1],
  ];
  for (const [x0, len, wd, b0, b1, slant] of ends) {
    const g = new THREE.BoxGeometry(wd, len, 0.013, 6, 14, 1);
    const p = g.attributes.position,
      uv2 = g.attributes.uv;
    const along = [];
    for (let i = 0; i < p.count; i++) {
      const v = 0.5 - p.getY(i) / len; // 0 at the neck
      along.push(v);
      const x = p.getX(i) * (0.72 + 0.3 * v);
      uv2.setXY(i, (p.getX(i) / wd) * 2.2, v * 6.5);
      p.setXYZ(
        i,
        x0 + x + slant * v * 0.4,
        0.475 - v * len,
        -0.143 - 0.022 * Math.sin(v * 2.4) + p.getZ(i) + 0.006 * Math.sin(p.getX(i) * 90),
      );
    }
    g.computeVertexNormals();
    bits.add(
      g,
      0,
      (x, y, z, i) => {
        const v = along[i];
        const st = v > 0.55 && Math.floor((v - 0.55) / 0.082) % 2 === 1;
        return c.copy(st ? b : a);
      },
      0.95,
      0,
      KIND.cloth,
      (x, y, z, i) => [b0, b1, ss(0.25, 0.75, along[i])],
    );
  }
  bits.add(
    place(ball(0.036, 12, 9), 0.04, 0.476, -0.143, 0, 0, 0.3, [1.15, 0.9, 0.62]),
    B.chest,
    a,
    0.95,
    0,
    KIND.cloth,
  );
}

function bowTie(bits, L) {
  const col = L.tie;
  for (const s of [1, -1]) {
    const g = sheet(8, 6, (u, v, t) => {
      const w = lerp(0.012, 0.036, ss(0, 0.8, u)) * (1 - 0.12 * ss(0.85, 1, u));
      t.set(
        (0.008 + u * 0.062) * s,
        0.472 + (v - 0.5) * 2 * w,
        0.151 - 0.03 * u * u + 0.012 * Math.sin(v * Math.PI),
      );
    });
    if (s > 0) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
      g.computeVertexNormals();
    }
    const back = g.clone();
    const ix = back.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    back.computeVertexNormals();
    back.translate(0, 0, -0.008);
    bits.add(g, B.chest, col, 0.42, 0, KIND.plain).add(back, B.chest, col, 0.5);
  }
  bits.add(place(ball(0.0155, 10, 8), 0, 0.472, 0.158, 0, 0, 0, [0.85, 1.05, 0.7]), B.chest, col, 0.4);
  const band = new THREE.TorusGeometry(0.117, 0.0095, 6, 36);
  bits.add(
    place(band, 0, 0.475, 0.004, Math.PI / 2, 0, 0, [1.02, 1, 1]),
    B.chest,
    C(col).multiplyScalar(0.7).getHex(),
    0.5,
  );
}

const lathe = (pts, seg = 28) =>
  new THREE.LatheGeometry(
    pts.map(([x, y]) => new THREE.Vector2(x, y)),
    seg,
  );
function hat(bits, L, fine) {
  const H = B.head;
  const seg = fine ? 30 : 16;
  // on top of the head, tipped to one side: hats are built at the origin
  const up = (g, y = 0.795, z = -0.012, rx = -0.1, rz = -0.14, s = 1) => place(g, 0.012, y, z, rx, 0, rz, s);
  if (L.hat === 'chef') {
    bits.add(
      up(
        lathe(
          [
            [0.078, 0],
            [0.08, 0.004],
            [0.08, 0.05],
            [0.074, 0.054],
          ],
          seg,
        ),
        0.775,
        -0.012,
        -0.1,
        -0.14,
        1.18,
      ),
      H,
      0xf4f1ea,
      0.85,
    );
    const g = sheet(fine ? 40 : 20, 10, (u, v, t) => {
      const a = u * Math.PI * 2,
        w = v * Math.PI;
      const r = 0.105 * Math.sin(w) * (1 + 0.09 * Math.sin(a * 7) * Math.sin(w)) + 0.004;
      t.set(Math.sin(a) * r, 0.092 - Math.cos(w) * 0.05 + 0.006 * Math.sin(a * 3), Math.cos(a) * r);
    });
    bits.add(up(g, 0.775, -0.012, -0.1, -0.14, 1.18), H, 0xfaf7f1, 0.9);
  } else if (L.hat === 'goggles') {
    const band = new THREE.TorusGeometry(0.178, 0.011, 6, 40);
    bits.add(place(band, 0, 0.735, -0.004, Math.PI / 2 - 0.38, 0, 0, [1.03, 0.97, 1.5]), H, 0x3a2011, 0.7);
    for (const s of [1, -1]) {
      const rim = lathe(
        [
          [0.03, -0.012],
          [0.045, -0.012],
          [0.047, 0],
          [0.045, 0.014],
          [0.037, 0.016],
          [0.035, 0.008],
        ],
        fine ? 24 : 14,
      );
      bits.add(place(rim, 0.05 * s, 0.806, 0.118, 0.85, 0.22 * s, 0), H, 0xc08a3a, 0.28, 0.95);
      const lens = place(ball(0.038, 16, 8), 0.05 * s, 0.806, 0.118, 0.85, 0.22 * s, 0, [1, 0.32, 1]);
      bits.add(lens, H, 0x1d3b4a, 0.05, 0.35, KIND.eye);
    }
    bits.add(place(new THREE.BoxGeometry(0.024, 0.009, 0.012), 0, 0.812, 0.128, 0.5), H, 0xc08a3a, 0.3, 0.95);
  } else if (L.hat === 'straw') {
    bits.add(
      up(
        lathe(
          [
            [0.001, 0.062],
            [0.055, 0.06],
            [0.07, 0.05],
            [0.074, 0.004],
            [0.13, -0.002],
            [0.133, 0.002],
            [0.13, 0.007],
            [0.076, 0.011],
          ].reverse(),
          seg,
        ),
        0.79,
      ),
      H,
      (x, y, z) => C(0xd9b46a).multiplyScalar(0.86 + 0.14 * Math.sin(Math.hypot(x, z) * 900)),
      0.9,
    );
    bits.add(
      up(
        lathe(
          [
            [0.0745, 0.006],
            [0.0775, 0.008],
            [0.0765, 0.028],
            [0.073, 0.03],
          ],
          seg,
        ),
        0.79,
      ),
      H,
      0x7a1f1a,
      0.8,
    );
  } else if (L.hat === 'top') {
    bits.add(
      up(
        lathe(
          [
            [0.001, 0.13],
            [0.066, 0.13],
            [0.071, 0.126],
            [0.062, 0.05],
            [0.063, 0.008],
            [0.106, 0.004],
            [0.11, 0.009],
            [0.107, 0.0],
            [0.05, -0.004],
          ].reverse(),
          seg,
        ),
        0.785,
      ),
      H,
      0x131216,
      0.36,
    );
    bits.add(
      up(
        lathe(
          [
            [0.063, 0.01],
            [0.0665, 0.012],
            [0.0655, 0.036],
            [0.062, 0.038],
          ],
          seg,
        ),
        0.785,
      ),
      H,
      0xb3121d,
      0.5,
    );
  } else if (L.hat === 'flower') {
    // tucked behind the left ear
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const g = place(ball(0.026, 9, 7), Math.sin(a) * 0.027, Math.cos(a) * 0.027, 0, 0, 0, 0, [1, 1, 0.42]);
      bits.add(place(g, 0.075, 0.79, 0.075, -0.45, 0.5, 0), H, i % 2 ? 0xf7f3ff : 0xffffff, 0.7);
    }
    bits.add(place(ball(0.016, 10, 8), 0.08, 0.795, 0.084), H, 0xf0a818, 0.8);
    for (const a of [-0.8, 2.6]) {
      const g = place(
        ball(0.03, 8, 6),
        Math.sin(a) * 0.05,
        Math.cos(a) * 0.05,
        -0.01,
        0,
        0,
        -a,
        [0.5, 1.1, 0.25],
      );
      bits.add(place(g, 0.075, 0.79, 0.075, -0.45, 0.5, 0), H, 0x3f7a35, 0.7);
    }
  } else if (L.hat === 'phones') {
    const arc = new THREE.TorusGeometry(0.182, 0.0095, 8, 30, Math.PI * 0.86);
    bits.add(place(arc, 0, 0.652, -0.012, 0, 0, Math.PI * 0.07, [1, 0.98, 2.1]), H, 0xe9e7e3, 0.4);
    for (const s of [1, -1]) {
      const cup = lathe(
        [
          [0.001, 0.034],
          [0.036, 0.033],
          [0.046, 0.022],
          [0.047, 0.004],
          [0.043, -0.004],
        ].reverse(),
        fine ? 22 : 12,
      );
      bits.add(place(cup, 0.17 * s, 0.655, -0.012, 0, 0, (-Math.PI / 2) * s), H, 0xd8323c, 0.32);
      bits.add(
        place(new THREE.TorusGeometry(0.036, 0.013, 8, 20), 0.168 * s, 0.655, -0.012, 0, Math.PI / 2, 0),
        H,
        0x1b1a1d,
        0.8,
      );
      bits.add(
        place(
          lathe(
            [
              [0.001, 0.036],
              [0.02, 0.0355],
              [0.021, 0.03],
            ].reverse(),
            14,
          ),
          0.17 * s,
          0.655,
          -0.012,
          0,
          0,
          (-Math.PI / 2) * s,
        ),
        H,
        0xefece6,
        0.3,
      );
    }
  } else if (L.hat === 'crown') {
    const g = sheet(60, 5, (u, v, t) => {
      const a = u * Math.PI * 2;
      const pt = Math.pow(Math.abs(Math.cos(a * 3)), 1.4);
      const h = v * (0.036 + 0.044 * pt);
      const r = 0.07 + h * 0.2;
      t.set(Math.sin(a) * r, h, Math.cos(a) * r);
    });
    const inner = g.clone();
    const ix = inner.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    inner.scale(0.95, 1, 0.95);
    inner.computeVertexNormals();
    bits.add(up(g, 0.788), H, 0xe2ab2c, 0.2, 1).add(up(inner, 0.788), H, 0xb07a1c, 0.3, 1);
    bits.add(
      up(new THREE.TorusGeometry(0.0705, 0.006, 8, 36).rotateX(Math.PI / 2), 0.79),
      H,
      0xf0c04a,
      0.2,
      1,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tip = place(ball(0.0085, 9, 7), Math.sin(a) * 0.087, 0.084, Math.cos(a) * 0.087);
      bits.add(up(tip, 0.788), H, 0xf6d271, 0.18, 1);
      const gem = place(ball(0.0085, 8, 6), Math.sin(a + 0.52) * 0.0755, 0.017, Math.cos(a + 0.52) * 0.0755);
      bits.add(up(gem, 0.788), H, [0xc4122a, 0x1a56c4, 0x1b8f4a][i % 3], 0.08, 0.1, KIND.eye);
    }
  }
}

// ---------------------------------------------------------------- materials (shared by every rat)
const mats = {};
export function furMat(shell) {
  const key = shell ? 'shell' : 'core';
  if (mats[key]) return mats[key];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.9 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = furMat.wind;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aS;\nattribute float aL;\nuniform vec3 uWind;\nvarying float vS;\nvarying vec3 vQ;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vS = aS; vQ = position;
// hair leans down and back towards its tips
vec3 lay = normalize(normal + vec3(0.0, -0.55, -0.25) * aS);
transformed += lay * aS * aL;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vS;
varying vec3 vQ;
float fh(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // hair grows on a lattice turned away from the body's own axes, or its outline looks like a saw
  vec3 q = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6) * vQ * 215.0;
  vec3 i = floor(q), f = fract(q) - 0.5;
  float r = fh(i);
  ${
    shell
      ? `float d = length(f + (vec3(fh(i + 7.1), fh(i + 3.3), fh(i + 5.7)) - 0.5) * 0.6);
  if (r < vS * 0.94 || d > 0.72 * (1.04 - vS * (0.8 + 0.4 * fh(i + 9.3)))) discard;`
      : ''
  }
  float clump = fh(floor(vQ * 55.0));
  diffuseColor.rgb *= mix(0.7, 1.08, vS) * (0.9 + 0.14 * r) * (0.95 + 0.08 * clump);
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `// light catches the tips of the fur round the edges
float rimF = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);
outgoingLight += diffuseColor.rgb * rimF * (0.28 + 0.4 * vS) * (reflectedLight.indirectDiffuse * 1.6 + reflectedLight.directDiffuse * 0.4 + 0.05);
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'fur-' + key;
  return (mats[key] = dissolve(m));
}
furMat.wind = { value: new THREE.Vector3() };
function bitsMat() {
  if (mats.bits) return mats.bits;
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aP;\nvarying vec3 vP;\nvarying vec2 vK;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aP; vK = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP;\nvarying vec2 vK;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (vP.z > 1.5 && vP.z < 2.5) {
  // knitting
  vec2 g = vK * vec2(4.0, 5.0);
  float x = abs(fract(g.x) - 0.5);
  float y = abs(fract(g.y + x * 1.1) - 0.5) * 2.0;
  diffuseColor.rgb *= 0.62 + 0.5 * (1.0 - y * y) * smoothstep(0.5, 0.2, x);
}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vP.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vP.y;')
      .replace(
        '#include <opaque_fragment>',
        `if (vP.z < 0.5) {
  // light shines through thin ears, paws and tail
  outgoingLight += diffuseColor.rgb * vec3(1.0, 0.35, 0.28) * 0.16;
}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'rat-bits';
  return (mats.bits = dissolve(m));
}

// ---------------------------------------------------------------- geometry, shared by rats with the same look
const cache = new Map();
/** lod 0: the one you play. 1: the others. shells: how many layers of fur. */
function geometry(li, lod, shells) {
  const key = `${li}/${lod}/${shells}`;
  if (cache.has(key)) return cache.get(key);
  const L = RATS[li];
  const fat = L.fat || 1;
  const cell = lod === 0 ? 0.0155 : 0.025;
  const { P, N, idx } = skin(cell, fat);
  const n = P.length / 3;
  const col = new Float32Array(n * 3),
    si = new Uint16Array(n * 4),
    sw = new Float32Array(n * 4),
    len = new Float32Array(n);
  const paint = coat(L);
  const w = { i: [0, 0, 0, 0], w: [0, 0, 0, 0] };
  for (let i = 0; i < n; i++) {
    const x = P[i * 3],
      y = P[i * 3 + 1],
      z = P[i * 3 + 2];
    const c = paint(x, y, z);
    col.set([c.r, c.g, c.b], i * 3);
    weights(x, y, z, fat, w);
    si.set(w.i, i * 4);
    sw.set(w.w, i * 4);
    // short on the nose and round the eyes, longer on the body and cheeks
    const eye = Math.hypot(Math.abs(x) - 0.084, y - 0.672, z - 0.135);
    len[i] =
      0.021 *
      lerp(1, 0.32, ss(0.1, 0.2, z) * ss(0.5, 0.56, y)) *
      lerp(0.15, 1, ss(0.045, 0.085, eye)) *
      lerp(1, 0.6, ss(0.17, 0.22, Math.abs(x)));
  }
  const make = (from, to) => {
    const k = to - from + 1;
    const g = new THREE.BufferGeometry();
    const rep = (a, s) => {
      const o = new a.constructor(a.length * k);
      for (let i = 0; i < k; i++) o.set(a, i * a.length);
      return new THREE.BufferAttribute(o, s);
    };
    g.setAttribute('position', rep(P, 3));
    g.setAttribute('normal', rep(N, 3));
    g.setAttribute('color', rep(col, 3));
    g.setAttribute('skinIndex', rep(si, 4));
    g.setAttribute('skinWeight', rep(sw, 4));
    g.setAttribute('aL', rep(len, 1));
    const s = new Float32Array(n * k);
    for (let i = 0; i < k; i++) s.fill((from + i) / Math.max(1, shells), i * n, (i + 1) * n);
    g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const ix = new Uint32Array(idx.length * k);
    for (let i = 0; i < k; i++) for (let j = 0; j < idx.length; j++) ix[i * idx.length + j] = idx[j] + i * n;
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    g.boundingSphere = new THREE.Sphere(V(0, 0.4, 0), 1.45);
    return g;
  };
  const bits = new Bits();
  const fine = lod === 0;
  ears(bits, L, fine);
  face(bits, L, fine);
  limbs(bits, L, fine);
  if (L.scarf) scarf(bits, L, fine);
  if (L.tie) bowTie(bits, L);
  hat(bits, L, fine);
  const bg = bits.build();
  bg.boundingSphere = new THREE.Sphere(V(0, 0.4, 0), 1.45);
  const o = { core: make(0, 0), shell: shells ? make(1, shells) : null, bits: bg, users: 0 };
  cache.set(key, o);
  return o;
}

export class Rat {
  constructor(look, lod = 0, shells = 10) {
    this.look = look;
    const g = geometry(look, lod, shells);
    this.group = new THREE.Group();
    this.bones = BONES.map(() => new THREE.Bone());
    BONES.forEach(([, p, x, y, z], i) => {
      const b = this.bones[i];
      const q = p < 0 ? [0, 0, 0] : BONES[p].slice(2);
      b.position.set(x - q[0], y - q[1], z - q[2]);
      b.userData.rest = b.position.clone();
      if (p >= 0) this.bones[p].add(b);
    });
    this.group.add(this.bones[0]);
    for (const n of ['mouth', 'k0', 'browL', 'browR', 'lidL', 'lidR'])
      this.bones[B[n]].scale.setScalar(0.001);
    this.group.updateMatrixWorld(true);
    const inv = BONES.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    const add = (geo, mat, shadow) => {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.bind(this.skeleton, new THREE.Matrix4());
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.boundingSphere = geo.boundingSphere;
      this.group.add(m);
      return m;
    };
    this.core = add(g.core, furMat(false), true);
    if (g.shell) this.shell = add(g.shell, furMat(true), false);
    this.bitsMesh = add(g.bits, bitsMat(), true);
    this.b = Object.fromEntries(BONES.map((b, i) => [b[0], this.bones[i]]));
    this.t = Math.random() * 10;
    this.ph = 0;
    // ears of thin skin: light, quick, and they swing a few times before they are still
    const ear = (s) =>
      new Loose(
        [this.b[s > 0 ? 'earL' : 'earR'], this.b[s > 0 ? 'tipL' : 'tipR']],
        [V(0.039 * s, 0.074, -0.028), V(EAR[0] * s, EAR[1], EAR[2]).multiplyScalar(0.115)],
        [
          { hz: 4.6, damp: 0.2, air: 3.4, max: 0.75 },
          { hz: 3.9, damp: 0.15, air: 5, max: 0.95 },
        ],
        2,
      );
    this.earL = ear(1);
    this.earR = ear(-1);
    // the tail: strong at the root, whippy at the tip
    this.tail = new Loose(
      TAIL.map((i) => this.bones[i]),
      TAIL.map(() => V(0, 0, -LINK)),
      TAIL.map((_, i) => ({
        hz: lerp(4.4, 2.3, i / 7),
        damp: lerp(0.5, 0.26, i / 7),
        air: lerp(0.5, 1.3, i / 7),
        max: lerp(0.5, 0.8, i / 7),
      })),
      3.2,
    );
    this.flick = [1 + Math.random() * 3, 2 + Math.random() * 3];
    this.air = { wind: V(0, 0, 0), wheel: null, body: null, floor: undefined };
    this.balls = [
      { c: V(0, 0, 0), r: 0.17, on: this.b.chest, at: V(0, 0.02, 0) },
      { c: V(0, 0, 0), r: 0.2, on: this.b.head, at: V(0, 0.15, 0) },
    ];
    this.s = { side: 0, sideV: 0, up: 0, upV: 0, squash: 0, squashV: 0, tongue: 0, tongueV: 0 };
    this.k = { air: 0, flat: 0, idle: 0, face: 0, arms: 0, win: 0, sad: 0 };
    this.blink = 2 + Math.random() * 3;
    this.py = 0;
  }

  /**
   * One frame. o: v speed, turn (+ left), acc, tilt (+ left), air, vy, down (0..1 lying beside the wheel), side,
   * still (seconds without moving), win, sad, wave. bleh (0..1) with blehYaw, blehT (seconds) and wink (1 left, -1
   * right): sticks its tongue out that way. mad (0..1) with madYaw: cross with someone over there.
   */
  update(dt, o) {
    const b = this.b,
      s = this.s,
      k = this.k;
    this.t += dt;
    const t = this.t;
    const to = (key, v, r) => (k[key] += (v - k[key]) * Math.min(1, dt * r));
    const spring = (n, target, stiff, damp) => {
      const v = n + 'V';
      s[v] += ((target - s[n]) * stiff - s[v] * damp) * dt;
      s[n] += s[v] * dt;
      return s[n];
    };
    const real = dt;
    if (dt > 0.05) dt = 0.05;
    const v = o.v || 0,
      speed = Math.abs(v);
    to('air', o.air ? 1 : 0, o.air ? 16 : 11);
    to('win', o.win ? 1 : 0, 6);
    to('sad', o.sad ? 1 : 0, 6);
    to('face', o.still > 3.2 && !o.win ? 1 : 0, 4.5); // left alone it turns round to look at you
    to('idle', speed < 0.6 && !o.air ? 1 : 0, 6);
    to('arms', clamp(Math.abs(o.tilt || 0) * 1.6 + Math.abs(o.turn || 0) * 0.55 + speed * 0.045, 0, 1.15), 8);
    const down = o.down || 0;
    const up = o.air ? clamp((o.vy || 0) / 8, -1, 1) : 0;

    // squash and stretch
    if (o.land) s.squashV -= clamp(o.land, 0, 14) * 0.55;
    spring('squash', 0, 240, 17);
    const flat = k.air * clamp(0.45 + up * 0.75, -0.25, 1); // going up it flattens itself on the wheel
    k.flat += (flat - k.flat) * Math.min(1, dt * 14);
    const sq = clamp(s.squash, -0.34, 0.25) - k.flat * 0.2;

    // feet: the top of the wheel runs forward under them, so they step backwards, like on a rolling log
    const hz = Math.min(4.6, speed * 1.15);
    this.ph += Math.sign(v || 1) * hz * dt * Math.PI * 2 * (o.air ? 0.35 : 1);
    const stride = clamp(speed * 0.16, 0, 0.62) * (1 - k.air * 0.6) * (1 - down);
    const step = (leg, ph) => {
      const q = Math.sin(ph),
        lift = Math.max(0, -Math.cos(ph)) * Math.min(1, speed * 0.4) * (1 - k.air);
      leg.rotation.x = -q * stride - k.flat * 0.5 + down * 0.7;
      leg.position.y = leg.userData.rest.y + lift * 0.045 * (1 - down);
    };
    step(b.legL, this.ph);
    step(b.legR, this.ph + Math.PI);
    b.legL.rotation.z = 0.06 + k.flat * 0.35;
    b.legR.rotation.z = -0.06 - k.flat * 0.35;

    const bob =
      Math.abs(Math.sin(this.ph)) * Math.min(1, speed * 0.3) * 0.012 + Math.sin(t * 2.3) * 0.004 * k.idle;
    b.hips.position.y = b.hips.userData.rest.y + bob + sq * 0.16 - k.flat * 0.03;
    b.hips.scale.set(1 - sq * 0.55, 1 + sq, 1 - sq * 0.55);
    const tilt = o.tilt || 0;
    const turn = o.turn || 0;
    const danger = ss(0.35, 0.75, Math.abs(tilt));
    // it leans against the tilt to stay up
    b.hips.rotation.set(
      clamp(0.05 + speed * 0.014 + (o.acc || 0) * 0.3, -0.35, 0.42) + k.flat * 0.42 - k.win * 0.1,
      Math.PI * 0.94 * k.face + Math.sin(this.ph) * 0.05 * Math.min(1, speed),
      tilt * 0.66 + Math.sin(this.ph) * 0.035 * Math.min(1, speed) + danger * Math.sin(t * 21) * 0.07,
    );
    b.chest.rotation.set(0.04 + Math.sin(t * 2.3) * 0.012 + k.flat * 0.25, 0, tilt * 0.26 - turn * 0.1);
    const look = Math.sin(t * 0.7) * Math.sin(t * 0.31) * k.idle * (1 - k.face);
    const sniff = Math.max(0, Math.sin(t * 0.9)) * Math.sin(t * 19) * 0.02 * k.idle;
    b.head.rotation.set(
      -b.hips.rotation.x * 0.75 -
        b.chest.rotation.x * 0.8 +
        sniff +
        k.sad * 0.4 -
        k.win * 0.2 -
        k.flat * 0.1 +
        Math.sin(t * 9) * 0.1 * down,
      turn * 0.42 + look * 0.6 + Math.sin(t * 6) * 0.35 * down,
      tilt * 0.1 + Math.sin(t * 1.3) * 0.09 * k.face + Math.sin(t * 7) * 0.12 * k.win,
    );

    // arms out for balance, up in the air on the way down, waving when it wins or wants something
    const fl = Math.sin(t * 17) * (danger * 0.5 + k.air * (up < 0 ? 0.35 : 0));
    const raise = k.arms * 1.05 + k.air * (up < 0 ? 0.9 : 0.1) - k.flat * 0.9;
    const wave = k.face * ss(0.3, 0.8, Math.sin(t * 0.8)),
      cheer = k.win;
    b.armL.rotation.set(
      -k.flat * 0.9 - down * 0.9 + Math.sin(this.ph + 2) * 0.12 * Math.min(1, speed * 0.4),
      0,
      raise + fl + tilt * 0.45 + cheer * (1.7 + 0.35 * Math.sin(t * 12)) - 0.3 * k.idle,
    );
    b.armR.rotation.set(
      -k.flat * 0.9 - down * 0.9 - Math.sin(this.ph + 2) * 0.12 * Math.min(1, speed * 0.4),
      0,
      -raise +
        fl +
        tilt * 0.45 -
        cheer * (1.7 + 0.35 * Math.sin(t * 12 + 1)) -
        wave * (1.7 + 0.3 * Math.sin(t * 13)) +
        0.3 * k.idle * (1 - wave),
    );
    b.foreL.rotation.set(-0.25 - k.flat * 0.4, 0, 0.1 + cheer * 0.3);
    b.foreR.rotation.set(
      -0.25 - k.flat * 0.4,
      0,
      -0.1 - cheer * 0.3 - wave * (0.25 + 0.4 * Math.sin(t * 13)),
    );

    // where the muscles hold the ears; the rest is up to how it moves (see loose.js)
    const vy = clamp((o.vy || 0) * (o.air ? 1 : 0), -12, 12);
    const run = Math.min(1, speed / 4);
    this.flick = this.flick.map((q, i) => (q < -0.34 ? 0.8 + Math.random() * 4.5 : q - dt * (i ? 1 : 0.9)));
    const [fl0, fl1] = this.flick.map((q) => (q < 0 ? Math.sin(q * 56) * (1 - run * 0.7) : 0)); // a quick twitch now and then
    b.earL.rotation.set(
      -k.flat * 0.28 - run * 0.08 + fl0 * 0.32,
      fl0 * 0.2,
      tilt * 0.12 - k.sad * 0.5 - k.flat * 0.25,
    );
    b.earR.rotation.set(
      -k.flat * 0.28 - run * 0.08 + fl1 * 0.32,
      -fl1 * 0.2,
      tilt * 0.12 + k.sad * 0.5 + k.flat * 0.25,
    );
    b.tipL.rotation.set(0, 0, 0);
    b.tipR.rotation.set(0, 0, 0);
    // the tail is its balancing pole: over to the other side when it leans or turns, round and round when it falls
    spring('side', clamp(turn * 0.62 + tilt * 1.5, -1.25, 1.25), 70, 11);
    const drop = k.air * ss(1.5, -3, o.vy || 0) + danger * 0.5;
    const beat = this.ph * 0.5;
    for (let i = 0; i < 8; i++) {
      const g = i / 7;
      const lazy = Math.sin(t * 1.5 - i * 0.62) * (0.13 + 0.13 * g) + Math.sin(t * 0.63 - i * 0.4) * 0.1,
        wag = Math.sin(beat - i * 0.8) * (0.2 + 0.16 * g),
        whirl = t * 15 - i * 0.5;
      const yaw = lerp(lazy, wag, run) + s.side * lerp(0.3, 0.06, g) + Math.cos(whirl) * 0.24 * drop;
      // out over the back of the wheel, down along it, and curled up again at the tip
      const pitch =
        (i === 0 ? 0.12 : lerp(-0.36, 0.4, g)) * lerp(1, 0.85, run) +
        Math.sin(t * 1.1 - i * 0.5) * 0.05 * (1 - run) +
        Math.sin(whirl) * 0.24 * drop -
        k.flat * 0.06 -
        k.sad * 0.16 +
        k.win * 0.05;
      this.bones[TAIL[i]].rotation.set(pitch, yaw, 0, 'YXZ');
    }
    const blow = clamp(speed * 0.13 - vy * 0.09, -0.25, 1.35);
    const flap = Math.sin(t * (6 + speed * 1.6)) * (0.05 + speed * 0.022);
    b.s0.rotation.set(blow * 0.85 + flap, 0, s.side * 0.3 - tilt * 0.4);
    b.s1.rotation.set(
      blow * 0.35 + Math.sin(t * (6 + speed * 1.6) - 1.1) * (0.09 + speed * 0.03),
      0,
      s.side * 0.26,
    );
    b.q0.rotation.set(blow * 0.75 + flap * 0.8 + 0.03, 0, s.side * 0.26 - tilt * 0.4);
    b.q1.rotation.set(
      blow * 0.4 + Math.sin(t * (6.4 + speed * 1.7) - 1.6) * (0.09 + speed * 0.03),
      0,
      s.side * 0.22,
    );

    // blinking; eyes shut tight when it hits something
    this.blink -= dt;
    let lid = 1;
    if (this.blink < 0) {
      lid = Math.abs(this.blink + 0.07) / 0.07;
      if (this.blink < -0.14) this.blink = 1.6 + Math.random() * 3.4;
    }
    lid = Math.min(lid, 1 - ss(0.1, 0.5, down) * 0.72);
    b.eyeL.scale.set(1, clamp(lid, 0.08, 1), 1);
    b.eyeR.scale.copy(b.eyeL.scale);
    this.makeFaces(dt, o, spring);

    // and now what hangs loose
    b.head.updateWorldMatrix(true, false);
    const A = this.air;
    A.wheel = o.wheel || null;
    A.floor = o.floor;
    A.wind.set(0, 0, 0);
    A.body = this.balls;
    for (const g of this.balls) g.c.copy(g.at).applyMatrix4(g.on.matrixWorld);
    this.tail.update(real, A);
    // the wind in the ears isn't even: they flutter
    A.wheel = A.body = null;
    A.floor = undefined;
    for (const [e, z] of [
      [this.earL, 0],
      [this.earR, 1.7],
    ]) {
      const gust =
        speed *
        (0.24 * Math.sin(t * 43 + z) + 0.2 * Math.sin(t * 27.3 + z * 2.1) + 0.12 * Math.sin(t * 71 + z));
      A.wind.set(gust * 0.7, gust * 0.45, gust);
      e.update(real, A);
    }
  }

  /** Blehh! And the look of whoever it was meant for. */
  makeFaces(dt, o, spring) {
    const b = this.b,
      t = this.t;
    this.shut();
    const bl = o.bleh || 0,
      md = (o.mad || 0) * (1 - bl);
    const out = Math.max(0, spring('tongue', bl > 0.35 ? 1 : 0, bl > 0.35 ? 420 : 300, bl > 0.35 ? 19 : 30));
    const busy = bl > 0.001 || md > 0.001 || out > 0.01;
    if (!busy && !this.busy) return;
    this.busy = busy;
    const mix = (r, k, v, w) => (r[k] += (v - r[k]) * w);
    // ---- the mouth
    const open = clamp(out * 1.4, 0, 1.12);
    b.mouth.scale.set(Math.max(0.001, open), Math.max(0.001, open), Math.max(0.001, Math.min(1, open)));
    b.smile.scale.set(Math.max(0.001, 1 - open), Math.max(0.001, 1 - open) * (1 - 2 * md), 1);
    b.k0.scale.set(
      Math.max(0.001, Math.min(1, out)),
      Math.max(0.001, Math.min(1, out)),
      Math.max(0.001, out),
    );
    const T = o.blehT || 0,
      sway = Math.sin(T * 9.5),
      brr = bl * ss(0.12, 0.25, T) * (0.55 + 0.45 * Math.sin(T * 13)); // the lips let the air through in bursts
    [b.k0, b.k1, b.k2, b.k3].forEach((k, i) => {
      k.rotation.set(
        0.1 + i * 0.13 + Math.sin(T * 47 - i * 1.15) * (0.05 + 0.085 * i) * brr,
        Math.sin(T * 9.5 - 0.5 - i * 0.75) * 0.25 * (i ? 1 : 0.4),
        0,
      );
    });
    if (bl > 0.001) {
      const y = o.blehYaw || 0;
      // turns to them, leans over, wags its head and wiggles its fingers beside its ears
      b.hips.rotation.y += (y * 0.58 - b.hips.rotation.y) * bl;
      b.hips.rotation.z += sway * 0.09 * bl;
      b.hips.position.y += Math.abs(sway) * 0.018 * bl;
      mix(b.chest.rotation, 'x', 0.2, bl);
      mix(b.chest.rotation, 'y', y * 0.2, bl);
      mix(b.head.rotation, 'x', -0.2 + Math.sin(T * 47) * 0.012 * brr, bl);
      mix(b.head.rotation, 'y', y * 0.22 + Math.cos(T * 9.5) * 0.1, bl);
      mix(b.head.rotation, 'z', -sway * 0.24, bl);
      const w = Math.sin(T * 26) * 0.24;
      for (const [arm, fore, s] of [
        [b.armL, b.foreL, 1],
        [b.armR, b.foreR, -1],
      ]) {
        mix(arm.rotation, 'x', -0.12, bl);
        mix(arm.rotation, 'z', 1.95 * s, bl);
        mix(fore.rotation, 'x', -0.1 + w, bl);
        mix(fore.rotation, 'z', (0.72 + w * 0.6 * s) * s, bl);
      }
      b.earL.rotation.z += Math.sin(T * 19) * 0.22 * bl;
      b.earR.rotation.z += Math.sin(T * 19 + 0.4) * 0.22 * bl;
      // one eye shut tight, the other wide open
      const wink = o.wink || 1;
      const shut = wink > 0 ? b.eyeL : b.eyeR,
        wide = wink > 0 ? b.eyeR : b.eyeL;
      mix(shut.scale, 'y', 0.1, bl);
      for (const k of ['x', 'y']) mix(wide.scale, k, 1.13, bl);
    }
    if (md > 0.001) {
      const y = clamp(o.madYaw || 0, -2.4, 2.4);
      b.hips.rotation.y += (y * 0.4 - b.hips.rotation.y) * md;
      mix(b.chest.rotation, 'x', 0.16, md);
      mix(b.chest.rotation, 'y', y * 0.18, md);
      mix(b.head.rotation, 'x', 0.02, md);
      mix(b.head.rotation, 'y', y * 0.42, md);
      b.head.rotation.z += Math.sin(t * 52) * 0.03 * md; // shaking with rage
      mix(b.eyeL.scale, 'y', 0.66, md);
      mix(b.eyeR.scale, 'y', 0.66, md);
      b.earL.rotation.x -= 0.55 * md;
      b.earR.rotation.x -= 0.55 * md;
      // one paw on the hip, the other shakes a fist
      mix(b.armL.rotation, 'z', 0.25, md);
      mix(b.foreL.rotation, 'z', -0.9, md);
      mix(b.armR.rotation, 'z', -1.45 + Math.sin(t * 21) * 0.24, md);
      mix(b.foreR.rotation, 'z', -0.85 + Math.sin(t * 21 + 0.6) * 0.3, md);
    }
    const puff = 1 + 0.07 * md * (0.7 + 0.3 * Math.sin(t * 9));
    b.head.scale.set(puff, 1, puff);
    // brows: one up and one down for a tease, both down in the middle for a scowl
    const k = Math.max(bl, md);
    for (const [q, s] of [
      [b.browL, 1],
      [b.browR, -1],
    ]) {
      const r = q.userData.rest,
        cheek = (o.wink || 1) === s ? -0.02 : 0.016;
      q.scale.setScalar(Math.max(0.001, k));
      q.position.set(r.x, r.y + cheek * bl - 0.02 * md, r.z + 0.006 * md);
      q.rotation.z = s * (0.1 * bl + 0.5 * md);
    }
    this.shut();
  }
  /** The lids come over an eye that is nearly closed. */
  shut() {
    const b = this.b;
    for (const [eye, lid] of [
      [b.eyeL, b.lidL],
      [b.eyeR, b.lidR],
    ]) {
      const k = ss(0.4, 0.13, eye.scale.y);
      lid.scale.set(k > 0 ? 1 : 0.001, Math.max(0.001, k), k > 0 ? 1 : 0.001);
    }
  }
  dispose() {
    this.skeleton.dispose();
    this.group.removeFromParent();
  }
}
/** Frees the shapes of rats nobody uses any more. */
export function dropRatCache(keep) {
  for (const [k, g] of cache)
    if (!keep.has(Number(k.split('/')[0]))) {
      g.core.dispose();
      g.shell && g.shell.dispose();
      g.bits.dispose();
      cache.delete(k);
    }
}
