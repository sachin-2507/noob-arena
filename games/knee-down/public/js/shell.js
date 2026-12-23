// Tools for modelling a motorcycle in code: skins stretched over cross-sections, tubes, plates, wings and turned
// parts, all joined into one mesh. Every point carries its colour and what it is made of (roughness, metal, carbon
// weave), so a whole bike is a handful of draw calls. x: + is the rider's left, y: up, z: forward; metres.
const V3 = THREE.Vector3;
const PI = Math.PI;
const lin = (hex) => {
  const c = new THREE.Color();
  const n = typeof hex === 'number' ? hex : parseInt(hex.slice(1), 16);
  const f = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return c.setRGB(f(((n >> 16) & 255) / 255), f(((n >> 8) & 255) / 255), f((n & 255) / 255));
};
export { lin };

/** What things are made of: [roughness, metal, carbon weave]. */
export const M = {
  carbon: [0.34, 0.1, 1],
  matt: [0.62, 0, 0],
  rubber: [0.86, 0, 0],
  plastic: [0.45, 0, 0],
  alu: [0.36, 0.92, 0],
  steel: [0.24, 1, 0],
  titan: [0.3, 1, 0],
  anod: [0.3, 0.85, 0],
  seat: [0.92, 0, 0],
  disc: [0.55, 0.35, 0],
};

/** Smooth curve through values, t in 0..1 (Catmull-Rom). */
const curve = (P, t) => {
  const n = P.length - 1;
  const u = Math.min(n - 1e-6, Math.max(0, t * n));
  const i = Math.floor(u);
  const f = u - i;
  const g = (k) => P[Math.min(n, Math.max(0, k))];
  const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
  return b.map(
    (_, q) =>
      b[q] +
      0.5 *
        f *
        (c[q] - a[q] + f * (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q] + f * (3 * (b[q] - c[q]) + d[q] - a[q]))),
  );
};

export class Shell {
  /** fine: 1 for a bike you look at closely, less for one far off. uv(x, y, z, side): where the paint comes from. */
  constructor({ fine = 1, uv = null } = {}) {
    this.fine = fine;
    this.uvOf = uv;
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.mat = [];
    this.idx = [];
    this.m = new THREE.Matrix4();
    this.stack = [];
    this.c = lin('#ffffff');
    this.k = M.plastic;
  }
  /** Colour and material of what comes next. */
  as(color, kind = this.k) {
    this.c = color && color.isColor ? color : lin(color);
    this.k = Array.isArray(kind) ? kind : M[kind];
    return this;
  }
  seg(n, min = 3) {
    return Math.max(min, Math.round(n * this.fine));
  }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    this.stack.push(this.m.clone());
    this.m.multiply(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z),
    );
    return this;
  }
  pop() {
    this.m.copy(this.stack.pop());
    return this;
  }
  /** Adds a geometry (indexed or not) as it stands. side: for the paint (1 left, -1 right). uvs: its own instead. */
  geo(g, { side = 0, uvs = null, flat = false } = {}) {
    if (flat && g.index) g = g.toNonIndexed();
    if (!g.attributes.normal || flat) g.computeVertexNormals();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(this.m);
    const base = this.pos.length / 3;
    const v = new V3();
    const w = new V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(this.m);
      w.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(w.x, w.y, w.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
      this.mat.push(...this.k);
      if (uvs) this.uv.push(uvs[i * 2], uvs[i * 2 + 1]);
      else if (this.uvOf) this.uv.push(...this.uvOf(v.x, v.y, v.z, side || Math.sign(v.x) || 1));
      else this.uv.push(v.z * 40, (v.y + v.x) * 40);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    return this;
  }
  /**
   * A skin over cross-sections, drawn on the left and mirrored to the right. S: [z, [[x, y, dz], ...]] each with the
   * same number of points, front to back (dz: how far that point sits ahead of the rest of its section). Returns the surface: f(a, b, side) = [x, y, z], a along, b round.
   */
  skin(S, { na = 18, nb = 14, both = true, inside = false, cut = null } = {}) {
    const Q = S.map(([z, P]) => P.map((p) => [p[0], p[1], z + (p[2] || 0)]));
    return this.surf(
      (a, b, side = 1) => {
        const [x, y, z] = curve(
          Q.map((P) => curve(P, b)),
          a,
        );
        return [x * side, y, z];
      },
      { na: Math.max(na, S.length), nb, both, inside, cut },
    );
  }
  /** Any surface given as f(a, b, side) = [x, y, z]; returns f. */
  surf(f, { na = 18, nb = 14, both = true, inside = false, cut = null } = {}) {
    na = this.seg(na, 3);
    nb = this.seg(nb, 4);
    for (const side of both ? [1, -1] : [1]) {
      const pos = [];
      const idx = [];
      for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) pos.push(...f(i / na, j / nb, side));
      for (let i = 0; i < na; i++)
        for (let j = 0; j < nb; j++) {
          if (cut && cut((i + 0.5) / na, (j + 0.5) / nb)) continue;
          const p = i * (nb + 1) + j;
          idx.push(p, p + nb + 1, p + 1, p + 1, p + nb + 1, p + nb + 2);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      // outwards is away from the middle of the piece
      const n = g.attributes.normal;
      let out = 0;
      const mid = [0, 0, 0];
      for (let i = 0; i < pos.length; i++) mid[i % 3] += pos[i] / (pos.length / 3);
      mid[0] = 0;
      for (let i = 0; i < n.count; i++)
        out += n.getX(i) * (pos[i * 3] - mid[0]) * 3 + n.getY(i) * (pos[i * 3 + 1] - mid[1]);
      if (out < 0 !== inside) {
        for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
        g.setIndex(idx);
        g.computeVertexNormals();
      }
      if (!both || pos.some((_, i) => i % 3 === 0 && Math.abs(pos[i]) < 1e-6)) {
        // where the halves meet in the middle the light must not show a seam
        const q = g.attributes.normal;
        for (let i = 0; i < q.count; i++)
          if (Math.abs(pos[i * 3]) < 1e-6) {
            const l = Math.hypot(q.getY(i), q.getZ(i)) || 1;
            q.setXYZ(i, 0, q.getY(i) / l, q.getZ(i) / l);
          }
      }
      this.geo(g, { side });
    }
    return f;
  }
  /** A sticker that follows a skin: f from skin(), over a0..a1 and b0..b1 (b may run through 0 to the other side). */
  sticker(f, a0, a1, b0, b1, rect, { lift = 0.002, n = 8, turn = false } = {}) {
    const pos = [];
    const idx = [];
    const uv = [];
    const at = (a, b) => f(a, Math.abs(b), b < 0 ? -1 : 1);
    const e = 0.004;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const a = a0 + ((a1 - a0) * i) / n;
        const b = b0 + ((b1 - b0) * j) / n;
        const p = new V3(...at(a, b));
        const da = new V3(...at(a + e, b)).sub(new V3(...at(a - e, b)));
        const db = new V3(...at(a, b + e)).sub(new V3(...at(a, b - e)));
        const nn = da.cross(db).normalize();
        if (nn.dot(new V3(p.x, p.y - 0.72, p.z > 0.6 ? p.z - 0.6 : 0)) < 0) nn.negate();
        p.addScaledVector(nn, lift);
        pos.push(p.x, p.y, p.z);
        const [u, v] = turn ? [j / n, i / n] : [i / n, j / n];
        uv.push(rect[0] + (rect[2] - rect[0]) * u, rect[1] + (rect[3] - rect[1]) * v);
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const p = i * (n + 1) + j;
        idx.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const q = g.attributes.normal;
    let out = 0;
    for (let i = 0; i < q.count; i++)
      out +=
        q.getX(i) * pos[i * 3] +
        q.getY(i) * (pos[i * 3 + 1] - 0.72) +
        q.getZ(i) * Math.max(0, pos[i * 3 + 2] - 0.6);
    if (out < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
      g.setIndex(idx);
      g.computeVertexNormals();
    }
    return this.geo(g, { uvs: uv });
  }
  /** A round pipe through points, its radius a number or one for every point. */
  pipe(P, r, { seg = 10, n = 0, close = true } = {}) {
    const rs = Array.isArray(r) ? r : P.map(() => r);
    const c =
      P.length > 2
        ? new THREE.CatmullRomCurve3(
            P.map((p) => new V3(...p)),
            false,
            'centripetal',
          )
        : null;
    const m = c ? n || this.seg((P.length - 1) * 5, P.length) : 1;
    seg = this.seg(seg, 4);
    const pos = [];
    const nor = [];
    const idx = [];
    const [A, B] = [new V3(...P[0]), new V3(...P[P.length - 1])];
    let side = null;
    for (let i = 0; i <= m; i++) {
      const t = i / m;
      const p = c ? c.getPoint(t) : A.clone().lerp(B, t);
      const d = c ? c.getTangent(t) : B.clone().sub(A).normalize();
      if (!side) side = new V3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0);
      side = side.addScaledVector(d, -side.dot(d)).normalize();
      const up = new V3().crossVectors(d, side);
      const q = t * (rs.length - 1);
      const k = Math.min(rs.length - 2, Math.floor(q));
      const R = rs.length > 1 ? rs[k] + (rs[k + 1] - rs[k]) * (q - k) : rs[0];
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * PI * 2;
        const w = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        nor.push(w.x, w.y, w.z);
        pos.push(p.x + w.x * R, p.y + w.y * R, p.z + w.z * R);
      }
    }
    for (let i = 0; i < m; i++)
      for (let j = 0; j < seg; j++) {
        const p = i * (seg + 1) + j;
        idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    this.geo(g);
    if (close)
      for (const [p, q, R] of [
        [A, c ? c.getTangent(0).negate() : A.clone().sub(B), rs[0]],
        [B, c ? c.getTangent(1) : B.clone().sub(A), rs[rs.length - 1]],
      ]) {
        if (R < 0.004) continue;
        const cap = new THREE.CircleGeometry(R, seg);
        cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), q.normalize()));
        cap.translate(p.x, p.y, p.z);
        this.geo(cap);
        cap.dispose();
      }
    g.dispose();
    return this;
  }
  /** A box with its edges knocked off. */
  box(x, y, z, w, h, d, { rx = 0, ry = 0, rz = 0, r = 0 } = {}) {
    let g;
    if (r > 0 && this.fine > 0.6) {
      const s = new THREE.Shape();
      const [a, b] = [w / 2 - r, h / 2 - r];
      s.moveTo(-a, -b);
      s.lineTo(a, -b);
      s.lineTo(a, b);
      s.lineTo(-a, b);
      g = new THREE.ExtrudeGeometry(s, {
        depth: Math.max(0.0005, d - r * 2),
        bevelThickness: r,
        bevelSize: r,
        bevelSegments: 2,
      }).translate(0, 0, -d / 2 + r);
    } else g = new THREE.BoxGeometry(w, h, d);
    this.at(x, y, z, rx, ry, rz).geo(g).pop();
    g.dispose();
    return this;
  }
  /** Something turned on a lathe about the axle (x). P: [radius, x] from one end to the other. */
  turn(P, x, y, z, { seg = 28, smooth = false, a0 = 0, a1 = PI * 2 } = {}) {
    let g = new THREE.LatheGeometry(
      P.map(([r, q]) => new THREE.Vector2(Math.max(1e-4, r), q)),
      this.seg(seg, 8),
      a0,
      a1 - a0,
    ).rotateZ(-PI / 2);
    if (!smooth) g = g.toNonIndexed();
    g.computeVertexNormals();
    if (!smooth) {
      // round about the axle, sharp between the steps
      const p = g.attributes.position;
      const n = g.attributes.normal;
      for (let i = 0; i < p.count; i += 3) {
        const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)];
        const rr = Math.hypot(ny, nz);
        const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
        const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
        const sg = ny * cy + nz * cz < 0 ? -1 : 1;
        for (let k = 0; k < 3; k++) {
          const [y1, z1] = [p.getY(i + k), p.getZ(i + k)];
          const l = Math.hypot(y1, z1) || 1;
          n.setXYZ(i + k, nx, (rr * sg * y1) / l, (rr * sg * z1) / l);
        }
      }
    }
    this.at(x, y, z).geo(g).pop();
    g.dispose();
    return this;
  }
  /** A flat plate cut to an outline [[z, y], ...], t thick, standing at x. */
  plate(P, x, t, { bevel = 0.0025, holes = [] } = {}) {
    const s = new THREE.Shape(P.map(([z, y]) => new THREE.Vector2(z, y)));
    for (const [z, y, r] of holes) {
      const h = new THREE.Path();
      h.absarc(z, y, r, 0, PI * 2, true);
      s.holes.push(h);
    }
    const g = new THREE.ExtrudeGeometry(s, {
      depth: t,
      bevelEnabled: this.fine > 0.6 && bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      curveSegments: this.seg(8, 3),
    });
    // the outline's z is the bike's z; its depth goes along x
    g.translate(0, 0, -t / 2).applyMatrix4(
      new THREE.Matrix4().makeBasis(new V3(0, 0, 1), new V3(0, 1, 0), new V3(-1, 0, 0)),
    );
    this.at(x, 0, 0).geo(g).pop();
    g.dispose();
    return this;
  }
  /** A wing from root to tip: each end { p: [x, y, z] of its leading edge, c: chord, a: angle (rad, nose down +), t }. */
  wing(ends, { n = 8, side = 1 } = {}) {
    const foil = [];
    const m = this.seg(7, 4);
    for (let i = 0; i <= m; i++) foil.push([i / m, 1]);
    for (let i = m - 1; i > 0; i--) foil.push([i / m, -1]);
    const pos = [];
    const idx = [];
    const W = foil.length;
    const q = Math.max(1, this.seg(n * (ends.length - 1), ends.length - 1));
    for (let i = 0; i <= q; i++) {
      const [x, y, z, c, a, t] = curve(
        ends.map((e) => [...e.p, e.c, e.a || 0, e.t || 0.1]),
        i / q,
      );
      for (const [s, f] of foil) {
        // round in front, sharp behind, hollow on top: it pushes down
        const th =
          2.6 * t * (0.3 * Math.sqrt(s) - 0.126 * s - 0.35 * s * s + 0.284 * s ** 3 - 0.1 * s ** 4) +
          (s >= 1 ? 0.004 : 0);
        const cam = -0.09 * 4 * s * (1 - s);
        const [px, py] = [-s * c, (cam + f * th) * c];
        pos.push(x * side, y + py * Math.cos(a) - px * Math.sin(a), z + px * Math.cos(a) + py * Math.sin(a));
      }
    }
    for (let i = 0; i < q; i++)
      for (let j = 0; j < W; j++) {
        const [a, b] = [i * W + j, i * W + ((j + 1) % W)];
        if (side > 0) idx.push(a, b, a + W, b, b + W, a + W);
        else idx.push(b, a, a + W, b, a + W, b + W);
      }
    for (const [e, f] of [
      [0, 1],
      [q, -1],
    ])
      for (let j = 1; j < W - 1; j++) {
        const o = e * W;
        if (f * side > 0) idx.push(o, o + j + 1, o + j);
        else idx.push(o, o + j, o + j + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.geo(g, { side });
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
