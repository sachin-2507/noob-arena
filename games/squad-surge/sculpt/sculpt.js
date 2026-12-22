/* Sculpting bodies with one unbroken skin (the tool Morph Mayhem's creatures were made with, and a few things more:
   plates that lie on a body, and a second set of four numbers for every point). A creature is told as a solid: bones, and the muscles, sections and
   joints laid over them, all melted together. The skin is drawn round the outside, goes with the bones it lies over,
   and darkens where the body shades itself. This runs on our side only (open index.html); the game gets the finished
   shapes as files and reads them with flesh.js.

   Shapes are given for the right half (x >= 0) in metres, standing, facing +z; the left half is its mirror. A bone
   whose name ends in R gets a twin ending in L. */
/* global THREE, REAL */
(function () {
  'use strict';
  let LOW = false;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const step = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const smin = (a, b, k) => {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  };
  const smax = (a, b, k) => -smin(-a, -b, k);

  /* ================================ solids ================================ */
  /** Sections [s, front, back, half width] along a line, smoothly joined, looked up fast. */
  function sections(list, n = 120) {
    const [a, z] = [list[0][0], list[list.length - 1][0]];
    const t = new Float32Array((n + 1) * 3);
    const slope = (i, c) => {
      const d = (j) => (list[j + 1][c] - list[j][c]) / (list[j + 1][0] - list[j][0]);
      if (i === 0) return d(0);
      if (i === list.length - 1) return d(i - 1);
      const [p, q] = [d(i - 1), d(i)];
      return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
    };
    let i = 0;
    for (let k = 0; k <= n; k++) {
      const s = a + ((z - a) * k) / n;
      while (i < list.length - 2 && s > list[i + 1][0]) i++;
      const h = list[i + 1][0] - list[i][0];
      const u = (s - list[i][0]) / h;
      for (let c = 1; c < 4; c++) {
        const [p, q, m, o] = [list[i][c], list[i + 1][c], slope(i, c) * h, slope(i + 1, c) * h];
        const [u2, u3] = [u * u, u * u * u];
        t[k * 3 + c - 1] =
          (2 * u3 - 3 * u2 + 1) * p + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * q + (u3 - u2) * o;
      }
    }
    return { a, z, n, t };
  }
  function inSection(S, s, x, v, mid, nu, nl) {
    const k = ((s - S.a) / (S.z - S.a)) * S.n;
    const c = Math.min(S.n - 0.001, Math.max(0, k));
    const i = Math.floor(c);
    const f = c - i;
    const t = S.t;
    const top = mix(t[i * 3], t[i * 3 + 3], f);
    const bot = mix(t[i * 3 + 1], t[i * 3 + 4], f);
    const hw = mix(t[i * 3 + 2], t[i * 3 + 5], f);
    const cy = bot + (top - bot) * mid;
    const up = v > cy;
    const hh = up ? top - cy : cy - bot;
    const n = up ? nu : nl;
    const a = x / hw;
    const b = Math.abs(v - cy) / hh;
    const q = (a ** n + b ** n) ** (1 / n);
    let d;
    if (q < 0.05) d = -Math.min(hw, hh);
    else {
      const ga = (a / q) ** (n - 1) / hw;
      const gb = (b / q) ** (n - 1) / hh;
      d = Math.max(-Math.min(hw, hh), (q - 1) / Math.sqrt(ga * ga + gb * gb));
    }
    const over = Math.max(S.a - s, s - S.z);
    return over > 0 ? (d > 0 ? Math.hypot(d, over) : Math.max(d, over)) : d;
  }
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  /** Each kind of part: its numbers to a function of a point, and a ball it fits in. */
  const KINDS = {
    /** A bone with flesh on it: [x, y, z, r] to [x, y, z, r]. */
    rod([ax, ay, az, r], [bx, by, bz, q]) {
      const [vx, vy, vz] = [bx - ax, by - ay, bz - az];
      const L = 1 / (vx * vx + vy * vy + vz * vz || 1);
      return {
        c: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2],
        R: Math.hypot(vx, vy, vz) / 2 + Math.max(r, q),
        f(x, y, z) {
          const [dx, dy, dz] = [x - ax, y - ay, z - az];
          let t = (dx * vx + dy * vy + dz * vz) * L;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          return Math.sqrt((dx - vx * t) ** 2 + (dy - vy * t) ** 2 + (dz - vz * t) ** 2) - (r + (q - r) * t);
        },
      };
    },
    /** An egg: centre, half sizes, turned [rx, ry, rz]. */
    egg([cx, cy, cz], [rx, ry, rz], turn = 0) {
      let m = null;
      if (turn) {
        const e = Array.isArray(turn) ? turn : [turn, 0, 0];
        m = new THREE.Matrix4()
          .makeRotationFromQuaternion(_q.setFromEuler(_e.set(e[0], e[1], e[2])))
          .invert().elements;
      }
      const small = -Math.min(rx, ry, rz);
      return {
        c: [cx, cy, cz],
        R: Math.max(rx, ry, rz),
        f(X, Y, Z) {
          let x = X - cx;
          let y = Y - cy;
          let z = Z - cz;
          if (m) {
            const [a, b, c] = [x, y, z];
            x = m[0] * a + m[4] * b + m[8] * c;
            y = m[1] * a + m[5] * b + m[9] * c;
            z = m[2] * a + m[6] * b + m[10] * c;
          }
          const [p, q, r] = [x / rx, y / ry, z / rz];
          const k = Math.sqrt(p * p + q * q + r * r);
          if (k < 1e-4) return small;
          const g = Math.sqrt((p / rx) ** 2 + (q / ry) ** 2 + (r / rz) ** 2);
          return (k * (k - 1)) / g;
        },
      };
    },
    /** Sections along a line in the middle plane. o: at [y, z], along [uy, uz], list, mid, sq [front, back] (how
     *  square), flip (front is the other side). Upright, front is +z; lying forward, front is up with flip. */
    loft(o) {
      const S = sections(o.list);
      const l = Math.hypot(...o.along);
      const [uy, uz] = [o.along[0] / l, o.along[1] / l];
      const w = o.flip ? -1 : 1;
      const [nu, nl] = o.sq || [2, 2];
      const mid = o.mid ?? 0.5;
      let far = 0;
      for (const q of o.list) far = Math.max(far, Math.hypot(Math.max(Math.abs(q[1]), Math.abs(q[2])), q[3]));
      const h = (S.a + S.z) / 2;
      const inner = (x, y, z) => {
        const [dy, dz] = [y - o.at[0], z - o.at[1]];
        return [dy * uy + dz * uz, (dz * uy - dy * uz) * w];
      };
      return {
        c: [0, o.at[0] + uy * h, o.at[1] + uz * h],
        R: (S.z - S.a) / 2 + far,
        along: (x, y, z) => inner(x, y, z)[0],
        f(x, y, z) {
          const [dy, dz] = [y - o.at[0], z - o.at[1]];
          return inSection(S, dy * uy + dz * uz, x, (dz * uy - dy * uz) * w, mid, nu, nl);
        },
      };
    },
  };

  /** One solid from its parts: [kind, ...numbers, {k: how softly it joins, on: bone or {bone: share} or f(x, y, z)}].
   *  hollows: the same, taken away. shape(x, y, z, d): the last word on the distance (folds, wrinkles). */
  function solid({ parts, hollows = [], shape }) {
    const make = (p) => {
      const o = p[p.length - 1];
      const s = KINDS[p[0]](...p.slice(1, -1));
      const on = typeof o.on === 'string' ? { [o.on]: 1 } : o.on;
      return { ...s, k: o.k ?? 0.05, on, soft: o.soft };
    };
    const P = parts.map(make);
    const H = hollows.map(make);
    function f(X, y, z) {
      const x = X < 0 ? -X : X;
      let d = 99;
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        const c = p.c;
        const far = d + p.k + p.R;
        const [dx, dy, dz] = [x - c[0], y - c[1], z - c[2]];
        if (far <= 0) continue;
        if (dx * dx + dy * dy + dz * dz > far * far && d < 90) continue;
        const e = p.f(x, y, z);
        d = d > 90 ? e : smin(d, e, p.k);
      }
      for (let i = 0; i < H.length; i++) {
        const p = H[i];
        const [dx, dy, dz] = [x - p.c[0], y - p.c[1], z - p.c[2]];
        const r = p.R + p.k - d;
        if (r > 0 && dx * dx + dy * dy + dz * dz < r * r) d = smax(d, -p.f(x, y, z), p.k);
      }
      return shape ? shape(x, y, z, d) : d;
    }
    f.parts = P;
    return f;
  }
  const _n = [0, 0, 0];
  function facing(f, x, y, z, e = 0.003) {
    const a = f(x + e, y, z) - f(x - e, y, z);
    const b = f(x, y + e, z) - f(x, y - e, z);
    const c = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(a, b, c) || 1;
    _n[0] = a / l;
    _n[1] = b / l;
    _n[2] = c / l;
    return _n;
  }
  /** The nearest point of a solid's skin, held `off` away from it: [x, y, z, nx, ny, nz]. */
  function press(f, [x, y, z], off = 0, turns = 6) {
    for (let i = 0; i < turns; i++) {
      const d = f(x, y, z) - off;
      const n = facing(f, x, y, z);
      x -= n[0] * d;
      y -= n[1] * d;
      z -= n[2] * d;
    }
    return [x, y, z, ...facing(f, x, y, z)];
  }

  /* ================================ the skin ================================ */
  /** The surface of f in a box, in cells of size c: a point in every cell it passes through, then moved onto it. The
   *  left half is the right one in a mirror. */
  function skin(f, [x1, y0, z0], [, y1, z1], c) {
    const nx = 2 * Math.ceil(x1 / c) + 1;
    const x0 = -((nx - 1) / 2) * c;
    const ny = Math.ceil((y1 - y0) / c) + 1;
    const nz = Math.ceil((z1 - z0) / c) + 1;
    const F = new Float32Array(nx * ny * nz);
    const at = (i, j, k) => (k * ny + j) * nx + i;
    const half = (nx - 1) / 2;
    const Q = 4;
    const far = 1.5 * Math.sqrt(3) * c * 1.5;
    for (let k0 = 0; k0 < nz; k0 += Q)
      for (let j0 = 0; j0 < ny; j0 += Q)
        for (let i0 = half; i0 < nx; i0 += Q) {
          const d = f(x0 + (i0 + 1.5) * c, y0 + (j0 + 1.5) * c, z0 + (k0 + 1.5) * c);
          const skip = Math.abs(d) > far;
          for (let k = k0; k < Math.min(nz, k0 + Q); k++)
            for (let j = j0; j < Math.min(ny, j0 + Q); j++)
              for (let i = i0; i < Math.min(nx, i0 + Q); i++)
                F[at(i, j, k)] = skip ? d : f(x0 + i * c, y0 + j * c, z0 + k * c);
        }
    const id = new Int32Array(nx * ny * nz).fill(-1);
    const pos = [];
    for (let k = 0; k < nz - 1; k++)
      for (let j = 0; j < ny - 1; j++)
        for (let i = half; i < nx - 1; i++) {
          let m = 0;
          for (let q = 0; q < 8; q++) if (F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))] < 0) m++;
          if (!m || m === 8) continue;
          let [sx, sy, sz, n] = [0, 0, 0, 0];
          for (let q = 0; q < 8; q++)
            for (let o = 1; o < 8; o <<= 1) {
              if (q & o) continue;
              const a = F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
              const r = q | o;
              const b = F[at(i + (r & 1), j + ((r >> 1) & 1), k + (r >> 2))];
              if (a < 0 === b < 0) continue;
              const t = a / (a - b);
              sx += i + (q & 1) + (o === 1 ? t : 0);
              sy += j + ((q >> 1) & 1) + (o === 2 ? t : 0);
              sz += k + (q >> 2) + (o === 4 ? t : 0);
              n++;
            }
          id[at(i, j, k)] = pos.length / 3;
          pos.push(x0 + (sx / n) * c, y0 + (sy / n) * c, z0 + (sz / n) * c);
        }
    const nor = [];
    const g = [0, 0, 0, 0];
    const four = (x, y, z, e) => {
      const a = f(x + e, y - e, z - e);
      const b = f(x - e, y - e, z + e);
      const d = f(x - e, y + e, z - e);
      const h = f(x + e, y + e, z + e);
      g[0] = a - b - d + h;
      g[1] = d + h - a - b;
      g[2] = b + h - a - d;
      const l = Math.hypot(g[0], g[1], g[2]) || 1;
      g[0] /= l;
      g[1] /= l;
      g[2] /= l;
      g[3] = (a + b + d + h) / 4;
    };
    for (let v = 0; v < pos.length; v += 3) {
      four(pos[v], pos[v + 1], pos[v + 2], 0.002);
      const d = clamp(g[3], -c, c);
      pos[v] -= g[0] * d;
      pos[v + 1] -= g[1] * d;
      pos[v + 2] -= g[2] * d;
      four(pos[v], pos[v + 1], pos[v + 2], Math.min(0.006, c * 0.16));
      nor.push(g[0], g[1], g[2]);
    }
    const n = pos.length / 3;
    for (let v = 0; v < n; v++) {
      pos.push(-pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      nor.push(-nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
    }
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < half; i++) {
          F[at(i, j, k)] = F[at(nx - 1 - i, j, k)];
          const m = id[at(nx - 2 - i, j, k)];
          if (m >= 0) id[at(i, j, k)] = m + n;
        }
    const idx = [];
    const quad = (a, b, d, e, turn) => {
      if (a < 0 || b < 0 || d < 0 || e < 0) return;
      if (turn) idx.push(a, d, b, a, e, d);
      else idx.push(a, b, d, a, d, e);
    };
    for (let k = 1; k < nz - 1; k++)
      for (let j = 1; j < ny - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const a = F[at(i, j, k)] < 0;
          if (a !== F[at(i + 1, j, k)] < 0)
            quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
          if (a !== F[at(i, j + 1, k)] < 0)
            quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
          if (a !== F[at(i, j, k + 1)] < 0)
            quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a);
        }
    return { pos, nor, idx, half: n };
  }

  /* ================================ a creature ================================ */
  const other = (n) => (n.endsWith('R') ? `${n.slice(0, -1)}L` : n);
  /**
   * o: bones {name: [parent or null, [x, y, z]]}
   *    solids [{parts, hollows, shape, box [[x], [y0, y1], [z0, z1]], cell, paint(p, out), grip}]
   *       paint: p = {x, y, z, nx, ny, nz, ao, X (signed)}, out = {c (a THREE.Color), rough, scale, glow, fine}
   *    bits [{g, on: bone, color, rough, glow, scale, fine, both}]: claws, teeth, plates (both: and in a mirror)
   *    mat: options for material()
   * Gives {geo, bones: spec, material: () => material}; body() makes one that can move.
   */
  function shape(o) {
    const names = [];
    const spec = {};
    for (const [n, [up, p]] of Object.entries(o.bones)) {
      names.push(n);
      spec[n] = { up, p };
      if (n.endsWith('R')) {
        const l = other(n);
        names.push(l);
        spec[l] = { up: up && other(up), p: [-p[0], p[1], p[2]] };
      }
    }
    const no = Object.fromEntries(names.map((n, i) => [n, i]));
    const A = { pos: [], nor: [], col: [], aF: [], aS: [], si: [], sw: [], idx: [] };
    const out = { c: new THREE.Color(), rough: 0.6, scale: 1, glow: 0, fine: 0, s: [0, 0, 0, 0] };
    const p = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, ao: 1, X: 0 };
    const w = new Float32Array(names.length);
    const follow = (f, X, y, z, soft) => {
      const x = Math.abs(X);
      w.fill(0);
      if (f.on) {
        // (a hard plate: all of it goes with the same bones)
        const on = typeof f.on === 'function' ? f.on(x, y, z) : f.on;
        for (const n in on) w[no[n]] = on[n];
        return settle(X);
      }
      let near = 9;
      const got = [];
      for (const q of f.parts) {
        const e = q.f(x, y, z);
        if (e < near) near = e;
        got.push(e);
      }
      f.parts.forEach((q, i) => {
        if (!q.on) return;
        const k = Math.exp(-Math.max(0, got[i] - near) / (q.soft || soft));
        if (k < 0.01) return;
        const on = typeof q.on === 'function' ? q.on(x, y, z, q.along && q.along(x, y, z)) : q.on;
        for (const n in on) if (on[n] > 0) w[no[n]] += on[n] * k;
      });
      settle(X);
    };
    const settle = (X) => {
      const best = [];
      for (let i = 0; i < w.length; i++) if (w[i] > 0.002) best.push([w[i], X < 0 ? no[other(names[i])] : i]);
      best.sort((a, b) => b[0] - a[0]);
      best.length = Math.min(4, best.length);
      const t = best.reduce((l, q) => l + q[0], 0) || 1;
      for (let i = 0; i < 4; i++) {
        A.si.push(best[i] ? best[i][1] : 0);
        A.sw.push(best[i] ? best[i][0] / t : i ? 0 : 1);
      }
    };
    const solids = o.solids.map((s) => ({ ...s, f: Object.assign(solid(s), { on: s.on }) }));
    for (const s of solids) {
      const [[x1], [y0, y1], [z0, z1]] = s.box;
      const S = skin(s.f, [x1, y0, z0], [0, y1, z1], (LOW ? 1.6 : 1) * s.cell);
      const base = A.pos.length / 3;
      const n = S.pos.length / 3;
      const size = s.shade ?? 0.12;
      const half = [];
      for (let v = 0; v < n; v++) {
        const [x, y, z] = [S.pos[v * 3], S.pos[v * 3 + 1], S.pos[v * 3 + 2]];
        const [a, b, c] = [S.nor[v * 3], S.nor[v * 3 + 1], S.nor[v * 3 + 2]];
        let ao;
        if (v < S.half) {
          // how much of the body stands in the way of the light here
          let t = 0;
          for (const [h, g] of [
            [size * 0.35, 0.5],
            [size, 0.35],
            [size * 2.4, 0.25],
          ])
            t += g * clamp(1 - s.f(x + a * h, y + b * h, z + c * h) / h);
          half.push((ao = clamp(1 - t * 0.95)));
        } else ao = half[v - S.half];
        Object.assign(p, {
          x: Math.abs(x),
          y,
          z,
          nx: Math.abs(x) < 1e-5 ? 0 : a * Math.sign(x),
          ny: b,
          nz: c,
        });
        p.ao = ao;
        p.X = x;
        Object.assign(out, { rough: 0.6, scale: 1, glow: 0, fine: 0 });
        out.s.fill(0);
        s.paint(p, out);
        const k = 0.28 + 0.72 * ao;
        A.pos.push(x, y, z);
        A.nor.push(a, b, c);
        A.col.push(out.c.r * k, out.c.g * k, out.c.b * k);
        A.aF.push(out.rough, out.scale, out.glow, out.fine);
        A.aS.push(...out.s);
        follow(s.f, x, y, z, s.grip ?? 0.03);
      }
      // (what lies this far under another solid is never seen)
      const hid = s.under
        ? Array.from({ length: n }, (_, v) => s.under(S.pos[v * 3], S.pos[v * 3 + 1], S.pos[v * 3 + 2]))
        : null;
      for (let i = 0; i < S.idx.length; i += 3) {
        const [a, b, c] = [S.idx[i], S.idx[i + 1], S.idx[i + 2]];
        if (!hid || !(hid[a] && hid[b] && hid[c])) A.idx.push(base + a, base + b, base + c);
      }
    }
    for (const q of (typeof o.bits === 'function' ? o.bits(...solids.map((s) => s.f)) : o.bits) || [])
      for (const side of q.both ? [1, -1] : [1]) {
        const base = A.pos.length / 3;
        const { position: P, normal: N, color: K, aS: Q } = q.g.attributes;
        const c = q.color?.isColor ? q.color : REAL.C(q.color || '#ffffff');
        for (let i = 0; i < P.count; i++) {
          const [x, y, z] = [P.getX(i) * side, P.getY(i), P.getZ(i)];
          A.pos.push(x, y, z);
          A.nor.push(N.getX(i) * side, N.getY(i), N.getZ(i));
          A.col.push(c.r * (K ? K.getX(i) : 1), c.g * (K ? K.getY(i) : 1), c.b * (K ? K.getZ(i) : 1));
          A.aF.push(q.rough ?? 0.4, q.scale ?? 0, q.glow ?? 0, q.fine ?? 0);
          A.aS.push(...(Q ? [Q.getX(i), Q.getY(i), Q.getZ(i), Q.getW(i)] : q.s || [0, 0, 0, 0]));
          if (q.on) {
            A.si.push(no[side < 0 ? other(q.on) : q.on], 0, 0, 0);
            A.sw.push(1, 0, 0, 0);
          } else follow(q.f || solids[0].f, ...(q.at ? [q.at[0] * side, q.at[1], q.at[2]] : [x, y, z]), 0.03);
        }
        const I = q.g.index ? q.g.index.array : [...Array(P.count).keys()];
        for (let i = 0; i < I.length; i += 3)
          A.idx.push(base + I[i], base + I[i + (side > 0 ? 1 : 2)], base + I[i + (side > 0 ? 2 : 1)]);
      }
    tidy(A);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(A.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(A.col, 3));
    g.setAttribute('aF', new THREE.Float32BufferAttribute(A.aF, 4));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(A.aS, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(A.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(A.sw, 4));
    g.setIndex(A.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(A.idx, 1) : A.idx);
    g.computeBoundingSphere();
    g.boundingSphere.radius *= 1.5;
    return { geo: g, names, spec, solids: solids.map((s) => s.f), look: o.mat };
  }
  /** Leaves out the points no triangle uses. */
  function tidy(A) {
    const to = new Int32Array(A.pos.length / 3).fill(-1);
    let n = 0;
    const old = [];
    for (let i = 0; i < A.idx.length; i++) {
      const v = A.idx[i];
      if (to[v] < 0) {
        to[v] = n++;
        old.push(v);
      }
      A.idx[i] = to[v];
    }
    for (const [k, w] of Object.entries({ pos: 3, nor: 3, col: 3, aF: 4, aS: 4, si: 4, sw: 4 })) {
      const from = A[k];
      const out = new Array(n * w);
      for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) out[i * w + c] = from[old[i] * w + c];
      A[k] = out;
    }
  }

  /* ================================ claws and teeth ================================ */
  const turned = (g, a, b, up = [0, 1, 0]) => {
    // a shape made along +y from 0 to 1, laid from a to b
    const A = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(A);
    const L = d.length();
    const y = d.normalize();
    const x = new THREE.Vector3(...up).cross(y);
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
    x.normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(A);
    return g.applyMatrix4(new THREE.Matrix4().makeScale(1, L, 1)).applyMatrix4(m);
  };
  /** A claw or a tooth from a to b, r wide at the root, bent by `bend` (share of its length). */
  function claw(a, b, r, bend = 0.2, up, seg = LOW ? 5 : 8) {
    const rows = LOW ? 3 : 6;
    const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, false).translate(0, 0.5, 0);
    const P = g.attributes.position;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    for (let i = 0; i < P.count; i++) {
      const t = P.getY(i);
      const k = r * (1 - t) ** 0.7 + 0.0008;
      P.setXYZ(i, P.getX(i) * k * 0.8, t, P.getZ(i) * k + bend * L * (t * t - t) * -1);
    }
    const out = turned(g, a, b, up);
    out.computeVertexNormals();
    return out;
  }

  /* ================================ the file ================================ */
  /** A shape as the bytes FLESH.unpack reads, not yet squeezed. extra: plain geometries that go with it. */
  function pack(S, extra = []) {
    const blocks = [];
    const put = (count, wide, bytes, signed, at) => {
      const out = new Uint8Array(count * wide * bytes);
      let o = 0;
      for (let c = 0; c < wide; c++) {
        let last = 0;
        for (let i = 0; i < count; i++) {
          const v = at(i, c);
          const d = v - last;
          last = v;
          for (let b = 0; b < bytes; b++) out[o + b * count + i] = (d >> (8 * b)) & 255;
        }
        o += count * bytes;
      }
      blocks.push(out);
      return [count, wide, bytes, signed];
    };
    const mesh = (g) => {
      // an eighth of a millimetre, or as fine as two bytes go for something big
      const scale = Math.max(
        1 / 8000,
        g.attributes.position.array.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32000,
      );
      const A = g.attributes;
      const n = A.position.count;
      const m = { attributes: [], scale };
      const add = (name, wide, bytes, signed, norm, fn) =>
        m.attributes.push([name, put(n, wide, bytes, signed, fn), norm]);
      const v = (a) => (i, c) => a.array[i * a.itemSize + c];
      const byte = (a) => (i, c) => Math.round(clamp(v(a)(i, c)) * 255);
      add('position', 3, 2, true, false, (i, c) => Math.round(v(A.position)(i, c) / scale));
      add('normal', 3, 1, true, true, (i, c) => Math.round(v(A.normal)(i, c) * 127));
      if (A.color) add('color', 3, 1, false, true, byte(A.color));
      if (A.uv) add('uv', 2, 2, false, true, (i, c) => Math.round(clamp(A.uv.array[i * 2 + c]) * 65535));
      if (A.aF) add('aF', 4, 1, false, true, byte(A.aF));
      if (A.aS) add('aS', 4, 1, false, true, byte(A.aS));
      if (A.skinIndex) {
        add('skinIndex', 4, 1, false, false, v(A.skinIndex));
        const w = new Uint8Array(n * 4);
        for (let i = 0; i < n; i++) {
          let rest = 255;
          for (let c = 3; c > 0; c--) rest -= w[i * 4 + c] = Math.round(A.skinWeight.array[i * 4 + c] * 255);
          w[i * 4] = rest;
        }
        add('skinWeight', 4, 1, false, true, (i, c) => w[i * 4 + c]);
      }
      const I = g.index.array;
      m.index = put(I.length, 1, n > 65535 ? 4 : 2, false, (i) => I[i]);
      g.computeBoundingSphere();
      const { center: q, radius } = g.boundingSphere;
      m.ball = [q.x, q.y, q.z, radius * (A.skinIndex ? 1.5 : 1)].map((x) => +x.toFixed(4));
      return m;
    };
    const H = { names: S.names, spec: S.spec, look: S.look, ...S.more };
    H.skin = mesh(S.geo);
    H.extra = extra.map(mesh);
    const head = new TextEncoder().encode(JSON.stringify(H));
    const size = blocks.reduce((l, b) => l + b.length, 4 + head.length);
    const out = new Uint8Array(size);
    new DataView(out.buffer).setUint32(0, head.length, true);
    out.set(head, 4);
    let o = 4 + head.length;
    for (const b of blocks) {
      out.set(b, o);
      o += b.length;
    }
    return out;
  }
  /** The finished file: its full size, then the bytes squeezed. */
  async function file(bytes) {
    const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const n = new Uint8Array(4);
    new DataView(n.buffer).setUint32(0, bytes.length, true);
    return new Blob([n, await new Response(s).arrayBuffer()]);
  }

  window.SCULPT = {
    smin,
    smax,
    solid,
    press,
    shape,
    claw,
    turned,
    pack,
    file,
    mix,
    step,
    clamp,
    /** Coarser shapes for phones. */
    set low(v) {
      LOW = v;
    },
    get low() {
      return LOW;
    },
  };
})();
