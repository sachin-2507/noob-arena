/* Fewer triangles where nobody would see the difference: THIN(geometry, metres of error allowed).
   Points are taken away one by one, each time the one that is missed least: how far the skin moves, and how much the
   colour, the shine, the lines and the way it bends (all of them numbers at the points) change by it (after Garland and
   Heckbert, and Hoppe). A point only ever goes to a neighbour, so whatever is left is as it was made. */
/* global THREE */
window.THIN = (geo, limit) => {
  const A = geo.attributes;
  const n = A.position.count;
  const P = A.position.array;
  let I = Array.from(geo.index.array);
  // what counts, and how many metres of error one whole unit of it is worth
  const F = [];
  const take = (name, w) => A[name] && w.forEach((k, c) => k && F.push({ a: A[name], c, k }));
  take('normal', [0.0045, 0.0045, 0.0045]);
  take('color', [0.012, 0.012, 0.012]);
  take('aF', [0.004, 0.03, 0.03, 0.004]);
  take('aS', [0.03, 0.022, 0.08, 0.004]);
  const m = F.length;
  // (a face is looked at more closely than a boot, and its eyes more than anything)
  const face = geo.userData.face;
  const val = new Float32Array(n * m);
  F.forEach((f, j) => {
    const s = f.a.itemSize;
    const near = f.a === A.color ? 3 : f.a === A.normal ? 1.6 : 1;
    for (let i = 0; i < n; i++)
      val[i * m + j] = f.a.array[i * s + f.c] * f.k * (face && i >= face ? near : 1);
  });
  const S = 11 + m * 4; // the sums kept for each point
  const Q = new Float64Array(n * S);
  const tris = new Int32Array(I);
  const T = tris.length / 3;
  const dead = new Uint8Array(T);
  const of = Array.from({ length: n }, () => []);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) of[tris[t * 3 + k]].push(t);
  const p = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const q = new Float64Array(S);
  const plane = (g, d, w) => {
    q[0] += w * g[0] * g[0];
    q[1] += w * g[0] * g[1];
    q[2] += w * g[0] * g[2];
    q[3] += w * g[1] * g[1];
    q[4] += w * g[1] * g[2];
    q[5] += w * g[2] * g[2];
    q[6] += w * d * g[0];
    q[7] += w * d * g[1];
    q[8] += w * d * g[2];
    q[9] += w * d * d;
  };
  const edges = new Map();
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]];
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    const [e1, e2] = [sub(pb, pa), sub(pc, pa)];
    const nn = cross(e1, e2);
    const l = Math.hypot(...nn);
    for (const [x, y] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const k = x < y ? x * n + y : y * n + x;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
    if (l < 1e-14) continue;
    const u = nn.map((v) => v / l);
    const w = l / 2;
    q.fill(0);
    plane(u, -dot(u, pa), w);
    q[10] = w;
    const [d11, d12, d22] = [dot(e1, e1), dot(e1, e2), dot(e2, e2)];
    const det = d11 * d22 - d12 * d12;
    for (let j = 0; j < m; j++) {
      const s = val[a * m + j];
      const [f1, f2] = [val[b * m + j] - s, val[c * m + j] - s];
      const [x, y] = [(f1 * d22 - f2 * d12) / det, (f2 * d11 - f1 * d12) / det];
      const g = [e1[0] * x + e2[0] * y, e1[1] * x + e2[1] * y, e1[2] * x + e2[2] * y];
      const d = s - dot(g, pa);
      plane(g, d, w);
      const o = 11 + j * 4;
      q[o] = w * g[0];
      q[o + 1] = w * g[1];
      q[o + 2] = w * g[2];
      q[o + 3] = w * d;
    }
    for (const v of [a, b, c]) for (let i = 0; i < S; i++) Q[v * S + i] += q[i];
  }
  // open edges stay where they are
  const rim = new Uint8Array(n);
  for (const [k, c] of edges) if (c === 1) rim[Math.floor(k / n)] = rim[k % n] = 1;
  if (face && limit < 0.001)
    for (let i = face; i < n; i++) if (Math.abs(A.aS.array[i * 4 + 2] - 0.5) < 0.05) rim[i] = 1;
  const cost = (u, v) => {
    // what is lost when u goes to v
    let e = 0;
    let W = 0;
    const [x, y, z] = p(v);
    for (const o of [u * S, v * S]) {
      e +=
        Q[o] * x * x +
        2 * Q[o + 1] * x * y +
        2 * Q[o + 2] * x * z +
        Q[o + 3] * y * y +
        2 * Q[o + 4] * y * z +
        Q[o + 5] * z * z +
        2 * (Q[o + 6] * x + Q[o + 7] * y + Q[o + 8] * z) +
        Q[o + 9];
      W += Q[o + 10];
      for (let j = 0; j < m; j++) {
        const s = val[v * m + j];
        const r = o + 11 + j * 4;
        e += Q[o + 10] * s * s - 2 * s * (Q[r] * x + Q[r + 1] * y + Q[r + 2] * z + Q[r + 3]);
      }
    }
    return Math.max(0, e) / (W || 1e-12);
  };
  const bones = (u, v) => {
    // how differently two points go with the bones
    if (!A.skinIndex) return 0;
    const w = {};
    for (let c = 0; c < 4; c++) {
      const [i, j] = [A.skinIndex.array[u * 4 + c], A.skinIndex.array[v * 4 + c]];
      w[i] = (w[i] || 0) + A.skinWeight.array[u * 4 + c];
      w[j] = (w[j] || 0) - A.skinWeight.array[v * 4 + c];
    }
    return Object.values(w).reduce((s, x) => s + Math.abs(x), 0) / 2;
  };
  // a heap of [cost, from, to, how often either had changed]
  const H = [];
  const age = new Uint32Array(n);
  const push = (e) => {
    let i = H.push(e) - 1;
    while (i) {
      const k = (i - 1) >> 1;
      if (H[k][0] <= e[0]) break;
      H[i] = H[k];
      i = k;
    }
    H[i] = e;
  };
  const pop = () => {
    const top = H[0];
    const e = H.pop();
    if (H.length) {
      let i = 0;
      for (;;) {
        let k = i * 2 + 1;
        if (k >= H.length) break;
        if (k + 1 < H.length && H[k + 1][0] < H[k][0]) k++;
        if (H[k][0] >= e[0]) break;
        H[i] = H[k];
        i = k;
      }
      H[i] = e;
    }
    return top;
  };
  const most = limit * limit;
  const offer = (u, v) => {
    for (const [a, b] of [
      [u, v],
      [v, u],
    ]) {
      if (rim[a]) continue;
      const far = bones(a, b);
      if (far > 0.34) continue;
      const c = cost(a, b) + (far * limit) ** 2 * 1.5;
      if (c < most) push([c, a, b, age[a] + age[b]]);
    }
  };
  for (const k of edges.keys()) offer(Math.floor(k / n), k % n);
  const near = (v) => {
    const s = new Set();
    for (const t of of[v])
      if (!dead[t]) for (let k = 0; k < 3; k++) if (tris[t * 3 + k] !== v) s.add(tris[t * 3 + k]);
    return s;
  };
  const gone = new Uint8Array(n);
  while (H.length) {
    const [, u, v, when] = pop();
    if (gone[u] || gone[v] || when !== age[u] + age[v]) continue;
    const [nu, nv] = [near(u), near(v)];
    let shared = 0;
    for (const x of nu) if (nv.has(x)) shared++;
    if (!nu.has(v) || shared !== 2) continue;
    const pv = p(v);
    const pu = p(u);
    let ok = true;
    for (const t of of[u]) {
      if (dead[t]) continue;
      const c = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]];
      if (c.includes(v)) continue;
      const k = c.indexOf(u);
      const [b, d] = [p(c[(k + 1) % 3]), p(c[(k + 2) % 3])];
      const [x, y] = [cross(sub(b, pu), sub(d, pu)), cross(sub(b, pv), sub(d, pv))];
      const [lx, ly] = [Math.hypot(...x), Math.hypot(...y)];
      const long = Math.max(
        dot(sub(b, d), sub(b, d)),
        dot(sub(b, pv), sub(b, pv)),
        dot(sub(d, pv), sub(d, pv)),
      );
      if (dot(x, y) < 0.5 * lx * ly || ly < 0.05 * long) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    for (const t of of[u]) {
      if (dead[t]) continue;
      const k = [0, 1, 2].find((i) => tris[t * 3 + i] === u);
      if ([0, 1, 2].some((i) => tris[t * 3 + i] === v)) dead[t] = 1;
      else {
        tris[t * 3 + k] = v;
        of[v].push(t);
      }
    }
    gone[u] = 1;
    of[u] = [];
    of[v] = of[v].filter((t) => !dead[t]);
    for (let i = 0; i < S; i++) Q[v * S + i] += Q[u * S + i];
    age[v]++;
    for (const x of near(v)) offer(x, v);
  }
  // what is left, in the order it is drawn
  I = [];
  const to = new Int32Array(n).fill(-1);
  const old = [];
  for (let t = 0; t < T; t++)
    if (!dead[t])
      for (let k = 0; k < 3; k++) {
        const v = tris[t * 3 + k];
        if (to[v] < 0) to[v] = old.push(v) - 1;
        I.push(to[v]);
      }
  const g = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(A)) {
    const out = new a.array.constructor(old.length * a.itemSize);
    old.forEach((v, i) => {
      for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.array[v * a.itemSize + c];
    });
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
  }
  g.setIndex(old.length > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : I);
  g.computeBoundingSphere();
  return g;
};
