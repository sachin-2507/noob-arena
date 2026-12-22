/* A kit for robots, put together as machines are: chamfered plates, turned joints, hoses, bolts and rams, each piece on
   one bone (the kit Morph Mayhem's robots were made with). Metres. Here a robot faces
   +z; the game's face -z, so finish() turns it over front to back. `both` also makes the mirror image. */
/* global THREE, REAL */
window.KIT = (() => {
  const { C } = REAL;
  const PI = Math.PI;
  const V3 = THREE.Vector3;
  let LOW = false;
  /** Stencils and labels: name to its place in one picture. */
  const SIGNS = {
    vx: [0, 0, 512, 128],
    vexx: [0, 128, 512, 128],
    n3: [512, 0, 128, 256],
    n7: [640, 0, 128, 256],
    n9: [768, 0, 128, 256],
    tri: [896, 0, 128, 128],
    bolt: [896, 128, 128, 128],
    text: [0, 256, 384, 128],
    arrow: [384, 256, 128, 128],
    gauge: [512, 256, 128, 128],
    crush: [640, 256, 384, 128],
    skull: [0, 384, 128, 128],
    bars: [128, 384, 256, 128],
    volt: [384, 384, 384, 128],
  };
  /* ---------------- shapes: loose triangles with, at each corner, how worn it is ---------------- */
  const V = (x, y, z) => new V3(x, y, z);
  const soup = () => ({ p: [], n: [], e: [], t: [] });
  const _a = V(),
    _b = V(),
    _c = V();
  function tri(S, a, b, c, e, n) {
    if (!n) {
      _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      _c.crossVectors(_a, _b).normalize();
      n = [_c, _c, _c].map((v) => [v.x, v.y, v.z]);
    }
    [a, b, c].forEach((v, i) => {
      S.p.push(...v);
      S.n.push(...n[i]);
      S.e.push(Array.isArray(e) ? e[i] : e);
    });
  }
  const quad = (S, a, b, c, d, e = [0, 0, 0, 0], n) => {
    tri(S, a, b, c, [e[0], e[1], e[2]], n && [n[0], n[1], n[2]]);
    tri(S, a, c, d, [e[0], e[2], e[3]], n && [n[0], n[2], n[3]]);
  };
  /** A plate: its outline [x, y] going left round, d thick along z, edges cut back by ch. */
  function plate(pts, d, ch = 0.012, rim = 0.035) {
    const S = soup();
    const n = pts.length;
    const shrink = (k) =>
      pts.map(([x, y], i) => {
        const [a, b] = [pts[(i + n - 1) % n], pts[(i + 1) % n]];
        const u = [y - a[1], a[0] - x];
        const v = [b[1] - y, x - b[0]];
        const [lu, lv] = [Math.hypot(...u) || 1, Math.hypot(...v) || 1];
        const m = [u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv];
        const q = 1 + (u[0] * v[0] + u[1] * v[1]) / (lu * lv);
        return [x - (m[0] / Math.max(0.35, q)) * k, y - (m[1] / Math.max(0.35, q)) * k];
      });
    const z = d / 2;
    const at = (r, zz) => r.map(([x, y]) => [x, y, zz]);
    const [cut, inner] = [shrink(ch), shrink(ch + rim)];
    const F = [at(cut, z), at(pts, z - ch), at(pts, ch - z), at(cut, -z)];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad(S, F[1][i], F[1][j], F[0][j], F[0][i], [0.8, 0.8, 1, 1]);
      quad(S, F[2][i], F[2][j], F[1][j], F[1][i], [0.55, 0.55, 0.55, 0.55]);
      quad(S, F[3][i], F[3][j], F[2][j], F[2][i], [1, 1, 0.8, 0.8]);
      for (const s of [1, -1]) {
        const [o, k] = [at(cut, z * s), at(inner, z * s)];
        if (s > 0) quad(S, o[i], o[j], k[j], k[i], [0.75, 0.75, 0.12, 0.12]);
        else quad(S, o[j], o[i], k[i], k[j], [0.75, 0.75, 0.12, 0.12]);
        if (i > 1) tri(S, k[0], s > 0 ? k[i - 1] : k[i], s > 0 ? k[i] : k[i - 1], 0.12);
      }
    }
    return S;
  }
  const rect = (w, h, c = 0) => {
    const [x, y] = [w / 2, h / 2];
    if (!c)
      return [
        [-x, -y],
        [x, -y],
        [x, y],
        [-x, y],
      ];
    return [
      [-x + c, -y],
      [x - c, -y],
      [x, -y + c],
      [x, y - c],
      [x - c, y],
      [-x + c, y],
      [-x, y - c],
      [-x, -y + c],
    ];
  };
  /** Something turned on a lathe: [radius, height] from the bottom up; sharp at its corners. */
  function turn(prof, seg, plain) {
    const S = soup();
    // a point a little in from each corner keeps the wear at the corner
    const P = [];
    prof.forEach((q, i) => {
      const prev = prof[i - 1];
      if (prev) {
        const l = Math.hypot(q[0] - prev[0], q[1] - prev[1]);
        const k = Math.min(0.3, 0.03 / (l || 1));
        const on = (t) => [prev[0] + (q[0] - prev[0]) * t, prev[1] + (q[1] - prev[1]) * t];
        if (l > 0.03 && !plain && !LOW)
          P.push([prev, 0.85, on(k), 0.12], [on(k), 0.12, on(1 - k), 0.12], [on(1 - k), 0.12, q, 0.85]);
        else P.push([prev, l > 0.03 ? 0.4 : 0.8, q, l > 0.03 ? 0.4 : 0.8]);
      }
    });
    for (const [a, ea, b, eb] of P) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nr, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      for (let i = 0; i < seg; i++) {
        const [u, v] = [(i / seg) * PI * 2, ((i + 1) / seg) * PI * 2];
        const [cu, su, cv, sv] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)];
        const [nu, nv] = [
          [cu * nr, ny, -su * nr],
          [cv * nr, ny, -sv * nr],
        ];
        const [p0, p1, p2, p3] = [
          [cu * a[0], a[1], -su * a[0]],
          [cv * a[0], a[1], -sv * a[0]],
          [cv * b[0], b[1], -sv * b[0]],
          [cu * b[0], b[1], -su * b[0]],
        ];
        if (a[0] > 1e-5) tri(S, p0, p1, p2, [ea, ea, eb], [nu, nv, nv]);
        if (b[0] > 1e-5) tri(S, p0, p2, p3, [ea, eb, eb], [nu, nv, nu]);
      }
    }
    return S;
  }
  /** Any geometry as loose triangles. */
  function loose(g, e = 0.1) {
    const S = soup();
    const [P, N, I] = [g.attributes.position, g.attributes.normal, g.index];
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i++) {
      const k = I ? I.getX(i) : i;
      S.p.push(P.getX(k), P.getY(k), P.getZ(k));
      S.n.push(N.getX(k), N.getY(k), N.getZ(k));
      S.e.push(e);
    }
    return S;
  }

  /* ---------------- putting one together ---------------- */
  const STEEL = { c: '#8d8b87', rough: 0.36, metal: 1, k: 0 };
  const DARK = { c: '#3c3b3c', rough: 0.52, metal: 0.85, k: 0.4 };
  const IRON = { c: '#565250', rough: 0.6, metal: 1, k: 0 };
  const CHROME = { c: '#c9c9cb', rough: 0.14, metal: 1, k: 0 };
  const RUBBER = { c: '#17171a', rough: 0.82, metal: 0, k: 0 };
  const COPPER = { c: '#b8713d', rough: 0.3, metal: 1, k: 0 };
  const BLACK = { c: '#0b0b0c', rough: 0.9, metal: 0, k: 0 };
  const paint = (c, k = 1, rough = 0.42) => ({ c, rough, metal: 0, k });
  class Kit {
    constructor(bones, fine = 1) {
      this.fine = fine; // how big a metre of it looks beside a robot of a man's size
      this.names = [];
      this.spec = {};
      this.A = { p: [], n: [], c: [], m: [], t: [], b: [] };
      for (const [n, [up, p]] of Object.entries(bones)) this.bone(n, up, p);
    }
    bone(n, up, p) {
      this.names.push(n);
      this.spec[n] = { up, p };
      if (!n.endsWith('R')) return;
      const l = n.slice(0, -1) + 'L';
      this.names.push(l);
      this.spec[l] = { up: up && (up.endsWith('R') ? up.slice(0, -1) + 'L' : up), p: [-p[0], p[1], p[2]] };
    }
    on(name) {
      this.cur = name;
      return this;
    }
    /** Lays loose triangles down. M: where; m: made of; o: {both, glow, ao, stripe, sign}. */
    add(S, M, m, o = {}) {
      const c = C(o.c || m.c);
      const N = new THREE.Matrix3().getNormalMatrix(M);
      const n = S.p.length / 3;
      const v = V();
      const ao = o.ao ?? 1;
      for (const side of o.both ? [1, -1] : [1]) {
        let name = o.on || this.cur;
        if (side < 0 && name.endsWith('R')) name = name.slice(0, -1) + 'L';
        const b = this.names.indexOf(name);
        for (let i = 0; i < n; i++) {
          // (the mirror image goes round the other way)
          const k = side < 0 ? i - (i % 3) + [0, 2, 1][i % 3] : i;
          v.fromArray(S.p, k * 3).applyMatrix4(M);
          this.A.p.push(v.x * side, v.y, v.z);
          v.fromArray(S.n, k * 3)
            .applyMatrix3(N)
            .normalize();
          this.A.n.push(v.x * side, v.y, v.z);
          this.A.c.push(c.r * ao, c.g * ao, c.b * ao);
          this.A.m.push(m.rough, m.metal, Math.min(1, S.e[k] * (m.k ?? 1)), 0.5 + 0.5 * (o.glow || 0));
          // (turning it over mirrors writing: the right side is the one to put straight)
          if (S.t.length) this.A.t.push(side > 0 ? S.turn - S.t[k * 2] : S.t[k * 2], S.t[k * 2 + 1], -1);
          else this.A.t.push(0, 0, o.stripe || 0);
          this.A.b.push(b);
        }
      }
      return this;
    }
    /** A block, its corners cut: middle, size, material, {r: [rx, ry, rz], ch, cut: corners seen from the front}. */
    box([x, y, z], [w, h, d], m, o = {}) {
      const s = Math.min(w, h, d);
      return this.add(
        plate(rect(w, h, o.cut || 0), d, Math.min(o.ch ?? 0.012, s * 0.3), Math.min(0.035, s * 0.25)),
        this.place([x, y, z], o.r),
        m,
        o,
      );
    }
    /** A plate with an outline of its own, facing +z before it is turned. */
    plate(pts, d, at, m, o = {}) {
      return this.add(plate(pts, d, o.ch ?? 0.01, o.rim ?? 0.03), this.place(at, o.r), m, o);
    }
    place([x, y, z], r = [0, 0, 0]) {
      return new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ'))
        .setPosition(x, y, z);
    }
    /** A turned part standing on `a`, pointing to `b`: prof as [radius, how far along 0..1 or metres (o.abs)]. */
    turn(a, b, prof, m, o = {}) {
      const A = V(...a);
      const d = V(...b).sub(A);
      const L = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
      const M = new THREE.Matrix4().compose(A, q, V(1, 1, 1));
      const P = o.abs ? prof : prof.map(([r, y]) => [r, y * L]);
      const wide = Math.max(...P.map((p) => p[0])) * this.fine;
      const seg = o.seg || (wide < 0.02 ? 6 : wide < 0.04 ? 8 : wide < 0.07 ? 12 : 18);
      return this.add(turn(P, LOW ? Math.max(5, Math.round(seg * 0.6)) : seg, wide < 0.045), M, m, o);
    }
    /** A plain rod or drum from a to b. */
    rod(a, b, r, m, o = {}) {
      const e = o.edge ?? Math.min(0.012, r * 0.25);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      return this.turn(
        a,
        b,
        [
          [0, 0],
          [r - e, 0],
          [r, e],
          [o.r1 ?? r, L - e],
          [(o.r1 ?? r) - e, L],
          [0, L],
        ],
        m,
        { ...o, abs: true },
      );
    }
    ball([x, y, z], r, m, o = {}) {
      const n = (Array.isArray(r) ? r[0] : r) * this.fine < 0.05 ? 8 : 16;
      const g = new THREE.SphereGeometry(1, LOW ? 8 : n, LOW ? 6 : Math.round(n * 0.7));
      const s = Array.isArray(r) ? r : [r, r, r];
      return this.add(loose(g, 0.2), this.place([x, y, z], o.r).scale(V(...s)), m, o);
    }
    /** A hose or cable through some points. */
    hose(pts, r, m = RUBBER, o = {}) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
      const g = new THREE.TubeGeometry(c, LOW ? 6 : 12, r, LOW ? 4 : 7);
      return this.add(loose(g, 0), new THREE.Matrix4(), m, o);
    }
    /** Hex bolts at some points, their heads towards n. */
    bolts(pts, n, r = 0.012, o = {}) {
      for (const p of pts)
        this.rod(p, [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], r, STEEL, {
          seg: 6,
          edge: r * 0.2,
          ...o,
        });
      return this;
    }
    /** Bolts round a circle about `at`, facing n (along x or z). */
    ring(at, R, n, count, r = 0.01, o = {}) {
      const pts = [];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * PI * 2;
        const [s, c] = [Math.sin(a) * R, Math.cos(a) * R];
        pts.push(Math.abs(n[0]) > 0.5 ? [at[0], at[1] + c, at[2] + s] : [at[0] + s, at[1] + c, at[2]]);
      }
      return this.bolts(pts, n, r, o);
    }
    /** A label: name from SIGNS, middle, width (its height follows), turned r; m: the paint under it. */
    sign(name, at, w, m, o = {}) {
      const [x, y, sw, sh] = SIGNS[name];
      const h = (w * sh) / sw;
      const S = soup();
      quad(
        S,
        [-w / 2, -h / 2, 0],
        [w / 2, -h / 2, 0],
        [w / 2, h / 2, 0],
        [-w / 2, h / 2, 0],
        [0.16, 0.16, 0.16, 0.16],
      );
      const [u0, u1, v0, v1] = [x / 1024, (x + sw) / 1024, 1 - (y + sh) / 512 + 0.0005, 1 - y / 512];
      S.t.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      S.turn = u0 + u1; // (writing reads the right way round in the mirror image too)
      return this.add(S, this.place(at, o.r), m, o);
    }
    /** A hydraulic ram that stands still: its barrel at a, its rod to b. */
    ram(a, b, r, o = {}) {
      const at = (t) => a.map((v, i) => v + (b[i] - v) * t);
      this.rod(a, at(0.58), r, o.m || DARK, o);
      this.turn(
        at(0.5),
        at(0.6),
        [
          [0, 0],
          [r * 1.25, 0.05],
          [r * 1.25, 0.95],
          [0, 1],
        ],
        STEEL,
        o,
      );
      this.rod(at(0.3), b, r * 0.55, CHROME, o);
      for (const p of [a, b])
        this.rod([p[0] - r * 1.1, p[1], p[2]], [p[0] + r * 1.1, p[1], p[2]], r * 0.95, STEEL, {
          seg: 10,
          ...o,
        });
      return this;
    }
    finish(more) {
      const A = this.A;
      const n = A.p.length / 3;
      for (let i = 0; i < n; i++) {
        A.p[i * 3 + 2] *= -1;
        A.n[i * 3 + 2] *= -1;
      }
      for (const s of Object.values(this.spec)) s.p = [s.p[0], s.p[1], -s.p[2]];
      const seen = new Map();
      const keep = [];
      const idx = new Uint32Array(n);
      for (let i = 0; i < n; i++) {
        let key = A.b[i] + ',';
        for (const [a, w, s] of [
          [A.p, 3, 4000],
          [A.n, 3, 50],
          [A.m, 4, 60],
          [A.c, 3, 400],
          [A.t, 3, 2000],
        ])
          for (let c = 0; c < w; c++) key += Math.round(a[i * w + c] * s) + ',';
        let k = seen.get(key);
        if (k === undefined) {
          seen.set(key, (k = keep.length));
          keep.push(i);
        }
        idx[i] = k;
      }
      const g = new THREE.BufferGeometry();
      const put = (name, a, w) => {
        const out = new Float32Array(keep.length * w);
        keep.forEach((i, k) => {
          for (let c = 0; c < w; c++) out[k * w + c] = a[i * w + c];
        });
        g.setAttribute(name, new THREE.BufferAttribute(out, w));
      };
      put('position', A.p, 3);
      put('normal', A.n, 3);
      put('color', A.c, 3);
      put('aF', A.m, 4);
      const [uv, marks] = [[], []];
      for (let i = 0; i < n; i++) {
        const s = A.t[i * 3 + 2];
        uv.push(A.t[i * 3], A.t[i * 3 + 1]);
        marks.push(s < 0 ? 1 : 0, Math.max(0, s) / 20, 0, 1); // a label? stripes to the metre
      }
      put('uv', uv, 2);
      put('aS', marks, 4);
      const [si, sw] = [new Uint8Array(keep.length * 4), new Uint8Array(keep.length * 4)];
      keep.forEach((i, k) => {
        si[k * 4] = A.b[i];
        sw[k * 4] = 255;
      });
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute(
        'skinWeight',
        new THREE.BufferAttribute(
          Float32Array.from(sw, (v) => v / 255),
          4,
        ),
      );
      for (let i = 0; i < n; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      this.A = null;
      return { geo: g, names: this.names, spec: this.spec, more };
    }
  }

  return {
    Kit,
    STEEL,
    DARK,
    IRON,
    CHROME,
    RUBBER,
    COPPER,
    BLACK,
    paint,
    rect,
    /** Fewer sides to round things, for phones. */
    set low(v) {
      LOW = v;
    },
  };
})();
