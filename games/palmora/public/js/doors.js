/* PALMORA: car doors that open. A car is one shape for its body, one for its glass and one for all its fittings; when
   somebody gets in or out, the front door is cut out of all of them along its shut lines and round its window, given
   the edges you see when it stands open (and the frame it closes against), and hung on its hinges. Shut again, the
   car goes back to the shapes it had, so a closed door costs nothing. What is cut is kept for each model */

/* where a car's front door is, taken as it is built (cars.js CAR_near): the shut lines below the window, the lines
   between the pillars and the glass above */
function DOOR_lines(c, foot, eave) {
  const { S, sf, L } = c;
  if (!S.shut || !S.win || !c.q) return null;
  const low = (l) => {
      const p = l[0][1] < l[l.length - 1][1] ? l : [...l].reverse(),
        o = [];
      for (let i = 1; i < p.length; i++)
        for (let k = i > 1 ? 1 : 0; k <= 4; k++) {
          const f = k / 4,
            q = sf.at(c.s(lerp(p[i - 1][0], p[i][0], f)), lerp(p[i - 1][1], p[i][1], f));
          o.push([q[0], q[1], q[2]]);
        }
      return o;
    },
    W = S.win,
    up = (a, b, k) => {
      const B = foot(lerp(a[0], b[0], k) * L),
        T = eave(lerp(a[1], b[1], k) * L);
      return [B, CAR_mix(B, T, 0.965)];
    },
    f = low(S.shut[0]),
    r = low(S.shut[1]),
    ft = [];
  for (let i = 0; i <= 10; i++) ft.push(foot(lerp(r[0][2] - 0.25, f[0][2] + 0.25, i / 10)));
  return { f, r, uf: up(W[1], W[0], 0.3), ur: up(W[2], W[3], W[2][2] === 'b' ? 0.5 : 0.25), foot: ft };
}
// along a line of points by one of their numbers (i), the value of another (o)
function DOOR_at(l, i, v, o) {
  const n = l.length - 1,
    up = l[n][i] > l[0][i];
  for (let k = 1; k <= n; k++) {
    const a = l[k - 1],
      b = l[k];
    if (k === n || (up ? v <= b[i] : v >= b[i])) return lerp(a[o], b[o], (v - a[i]) / (b[i] - a[i] || 1e-6));
  }
  return l[0][o];
}

/* a shape cut in two by the door on each of the given sides (1 the left, -1 the right).
   rest: what stays, using the same points as before; bits: the slivers along the cut; door: { side: shape } */
function DOOR_cut(geo, D, sides, deep) {
  const A = geo.attributes,
    names = Object.keys(A),
    src = names.map((n) => A[n].array),
    size = names.map((n) => A[n].itemSize),
    P = A.position.array,
    ix = geo.index ? geo.index.array : null,
    total = Math.min(ix ? ix.length : A.position.count, geo.drawRange.count),
    rest = [],
    kit = () => ({ d: names.map(() => []), i: [], at: new Map(), n: 0 }),
    bits = kit(),
    door = {};
  for (const s of sides) door[s] = kit();
  const old = (K, i) => {
      let k = K.at.get(i);
      if (k === undefined) {
        K.at.set(i, (k = K.n++));
        for (let a = 0; a < names.length; a++)
          for (let e = 0; e < size[a]; e++) K.d[a].push(src[a][i * size[a] + e]);
      }
      return k;
    },
    // (a corner made by a cut: all its values)
    add = (K, q) => {
      for (let a = 0; a < names.length; a++) K.d[a].push(...q.v[a]);
      return K.n++;
    },
    full = (i) => ({ v: names.map((_, a) => Array.from(src[a].subarray(i * size[a], (i + 1) * size[a]))) }),
    put = (K, poly) => {
      if (poly.length < 3) return;
      const k = poly.map((q) => add(K, q));
      for (let i = 2; i < k.length; i++) K.i.push(k[0], k[i - 1], k[i]);
    };
  const yb = (z) => {
    const a = D.r[0],
      b = D.f[0];
    return lerp(a[1], b[1], (z - a[2]) / (b[2] - a[2]));
  };
  // how far inside the door each edge has it (more than nothing: inside)
  const LOW = [(y, z) => DOOR_at(D.f, 1, y, 2) - z, (y, z) => z - DOOR_at(D.r, 1, y, 2), (y, z) => y - yb(z)],
    UP = [
      (y, z) => DOOR_at(D.uf, 1, y, 2) - z,
      (y, z) => z - DOOR_at(D.ur, 1, y, 2),
      (y, z) => lerp(D.ur[1][1], D.uf[1][1], (z - D.ur[1][2]) / (D.uf[1][2] - D.ur[1][2])) - y,
    ],
    z0 = Math.min(...D.r.map((p) => p[2]), D.ur[0][2], D.ur[1][2]),
    z1 = Math.max(...D.f.map((p) => p[2]), D.uf[0][2], D.uf[1][2]);
  for (let t = 0; t < total; t += 3) {
    const i0 = ix ? ix[t] : t,
      i1 = ix ? ix[t + 1] : t + 1,
      i2 = ix ? ix[t + 2] : t + 2,
      stay = () => rest.push(i0, i1, i2),
      za = P[i0 * 3 + 2],
      zb = P[i1 * 3 + 2],
      zc = P[i2 * 3 + 2];
    if (Math.max(za, zb, zc) < z0 || Math.min(za, zb, zc) > z1) {
      stay();
      continue;
    }
    const cx = (P[i0 * 3] + P[i1 * 3] + P[i2 * 3]) / 3,
      cy = (P[i0 * 3 + 1] + P[i1 * 3 + 1] + P[i2 * 3 + 1]) / 3,
      cz = (za + zb + zc) / 3,
      s = cx > 0 ? 1 : -1,
      x = Math.abs(cx);
    if (!door[s]) {
      stay();
      continue;
    }
    const fy = DOOR_at(D.foot, 2, cz, 1),
      fx = DOOR_at(D.foot, 2, cz, 0),
      low = cy < fy - 0.002,
      // (only the skin of the car and what hangs on the inside of it. deep: all skin, however far it is pushed in)
      skin = low
        ? x > fx - (deep ? 0.5 : 0.135)
        : x >
          lerp(D.ur[0][0], D.ur[1][0], clamp((cy - fy) / (D.ur[1][1] - fy || 1), 0, 1.1)) -
            (deep ? 0.2 : 0.07);
    if (!skin) {
      stay();
      continue;
    }
    const E = low ? LOW : UP,
      ii = [i0, i1, i2];
    let out = false,
      cut = false;
    const val = E.map((e) => {
      const v = ii.map((i) => e(P[i * 3 + 1], P[i * 3 + 2]));
      if (v[0] <= 0 && v[1] <= 0 && v[2] <= 0) out = true;
      else if (v[0] < 0 || v[1] < 0 || v[2] < 0) cut = true;
      return v;
    });
    if (out) stay();
    else if (!cut) for (const i of ii) door[s].i.push(old(door[s], i));
    else {
      let poly = ii.map((i, k) => ({ ...full(i), f: val.map((v) => v[k]) }));
      for (let e = 0; e < E.length && poly.length > 2; e++) {
        const a = [],
          b = [];
        for (let k = 0; k < poly.length; k++) {
          const p = poly[k],
            q = poly[(k + 1) % poly.length];
          (p.f[e] >= 0 ? a : b).push(p);
          if (p.f[e] >= 0 !== q.f[e] >= 0) {
            const u = p.f[e] / (p.f[e] - q.f[e]),
              m = {
                v: p.v.map((w, n) => w.map((o, j) => lerp(o, q.v[n][j], u))),
                f: p.f.map((o, j) => lerp(o, q.f[j], u)),
              };
            a.push(m);
            b.push(m);
          }
        }
        put(bits, b);
        poly = a;
      }
      put(door[s], poly);
    }
  }
  const make = (K) => {
      if (!K.i.length) return null;
      const g = new THREE.BufferGeometry();
      names.forEach((n, a) => g.setAttribute(n, new THREE.Float32BufferAttribute(K.d[a], size[a])));
      g.setIndex(K.i);
      for (const q of geo.groups.slice(0, 1)) g.addGroup(0, K.i.length, q.materialIndex);
      return g;
    },
    g = new THREE.BufferGeometry();
  // (the same points, on the card already: only which of them are drawn is new)
  for (const n of names) g.setAttribute(n, A[n]);
  g.setIndex(rest);
  for (const q of geo.groups.slice(0, 1)) g.addGroup(0, rest.length, q.materialIndex);
  g.boundingSphere = geo.boundingSphere;
  const o = { rest: g, bits: make(bits), door: {} };
  for (const s of sides) o.door[s] = make(door[s]);
  return o;
}
// the edges: a band in from a line of points on the skin, for the door itself (out: 1) or the frame round the hole
function DOOR_edges(D, s, frame) {
  const pos = [],
    nor = [],
    idx = [];
  const band = (l, deep, n, off) => {
    const at = pos.length / 3;
    for (const p of l)
      for (const k of [0, 1]) {
        pos.push(s * (p[0] - 0.003 - k * deep), p[1] + (off ? off[0] : 0), p[2] + (off ? off[1] : 0));
        nor.push(0, n[0], n[1]);
      }
    for (let i = 0; i < l.length - 1; i++) {
      const a = at + i * 2,
        q = [a, a + 2, a + 1, a + 1, a + 2, a + 3];
      // (whichever way round has it facing n)
      const A = [0, 1, 2].map((e) => pos.slice(q[e] * 3, q[e] * 3 + 3)),
        c = CAR_x(
          A[1].map((v, e) => v - A[0][e]),
          A[2].map((v, e) => v - A[0][e]),
        );
      if (c[1] * n[0] + c[2] * n[1] < 0) idx.push(q[0], q[2], q[1], q[3], q[5], q[4]);
      else idx.push(...q);
    }
  };
  const sill = [];
  for (let i = 0; i <= 6; i++) sill.push(D.r[0].map((v, e) => lerp(v, D.f[0][e], i / 6)));
  const g = frame ? -1 : 1,
    d = frame ? 0.17 : 0.085,
    e = frame ? 0.05 : 0.035,
    o = frame ? 0.004 : 0;
  // (n: up or down, forward or back)
  band(D.f, d, [0, g], [0, o]);
  band(D.r, d, [0, -g], [0, -o]);
  band(sill, d, [-g, 0], [-o, 0]);
  band(D.uf, e, [0, g], [0, o]);
  band(D.ur, e, [0, -g], [0, -o]);
  band([D.ur[1], D.uf[1]], e, [g, 0], [o, 0]);
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  b.setIndex(idx);
  return b;
}
// what there is to see on an open door and round its frame: its lining, a speaker, the pull, a pocket, the switches;
// the latch and what it closes on, the hinges, and the rubber seal all the way round
function DOOR_fit(D, s, N, frame) {
  const B = CAR_kit(),
    mid = Math.floor(D.r.length * 0.62),
    X = (z, k) => s * (DOOR_at(D.foot, 2, z, 0) - k),
    belt = DOOR_at(D.foot, 2, D.r[mid][2], 1),
    sill = D.r[0][1],
    zf = D.f[mid][2],
    zr = D.r[mid][2],
    len = zf - zr;
  if (frame) {
    CAR_as(B, CAR_K.rubber);
    const strip = (l, n, o) => {
      for (let i = 1; i < l.length; i++) {
        const q = (p, k) => [s * (p[0] - k), p[1] + n[1] * o, p[2] + n[2] * o],
          c = [q(l[i - 1], 0.05), q(l[i], 0.05), q(l[i], 0.078), q(l[i - 1], 0.078)];
        CAR_quad(B, c, [n, n, n, n], 0x0a0a0b);
      }
    };
    strip(D.f, [0, 0, -1], 0.006);
    strip(D.r, [0, 0, 1], 0.006);
    strip([D.r[0], D.f[0]], [0, 1, 0], 0.006);
    // the loop the latch shuts on
    CAR_as(B, CAR_K.steel);
    const [x, y, z] = D.r[mid];
    CAR_rb(B, 0x9a9da2, 0.05, 0.075, 0.006, 0.002, s * (x - 0.055), y - 0.02, z + 0.004);
    CAR_rb(B, 0xb4b8bd, 0.034, 0.012, 0.034, 0.005, s * (x - 0.055), y - 0.02, z + 0.02);
    for (const t of [0.3, 0.72]) {
      const [hx, hy, hz] = D.f[Math.round((D.f.length - 1) * t)];
      CAR_rb(B, 0x55585d, 0.05, 0.075, 0.05, 0.008, s * (hx - 0.07), hy, hz - 0.012);
    }
    return CAR_bake(B);
  }
  // the lining, from the edge at one end to the edge at the other
  CAR_as(B, CAR_K.leather);
  const n = [-s, 0, 0],
    at = (i, k) => {
      const a = D.r[i],
        b = D.f[i],
        z = lerp(a[2], b[2], k),
        y = lerp(a[1], b[1], k);
      return [s * (lerp(a[0], b[0], k) - 0.086), Math.min(y, DOOR_at(D.foot, 2, z, 1)), z];
    };
  for (let i = 1; i < D.r.length; i++)
    for (let k = 0; k < 4; k++)
      CAR_quad(
        B,
        [at(i - 1, k / 4), at(i - 1, (k + 1) / 4), at(i, (k + 1) / 4), at(i, k / 4)],
        [n, n, n, n],
        0x1d1e21,
      );
  // a speaker low down at the front, in its ring; the pocket behind it
  CAR_as(B, CAR_K.cloth);
  const zs = zf - Math.min(0.3, len * 0.26),
    ys = lerp(sill, belt, 0.3);
  VH_cyl(B, 0x101012, 0.08, 0.08, 0.016, X(zs, 0.082), ys, zs, 0, 0, Math.PI / 2, 18);
  CAR_as(B, CAR_K.alu);
  VH_cyl(B, 0x5d6167, 0.088, 0.088, 0.01, X(zs, 0.079), ys, zs, 0, 0, Math.PI / 2, 18);
  CAR_as(B, CAR_K.leather);
  const zp = zr + len * 0.36;
  CAR_rb(B, 0x17181a, 0.05, 0.11, len * 0.42, 0.015, X(zp, 0.095), lerp(sill, belt, 0.22), zp);
  // the pull, in its cup, and the switches along the arm rest
  const zh = zf - len * 0.38,
    yh = belt - 0.115;
  CAR_rb(B, 0x0c0c0d, 0.012, 0.06, 0.15, 0.005, X(zh, 0.058), yh, zh);
  CAR_as(B, CAR_K.chrome);
  CAR_rb(B, 0xd0d4d8, 0.012, 0.022, 0.1, 0.005, X(zh, 0.068), yh + 0.004, zh + 0.01);
  CAR_as(B, CAR_K.gloss);
  for (let i = 0; i < 3; i++) {
    const z = N.seat.z + 0.24 + i * 0.04;
    CAR_rb(B, 0x2c2e32, 0.02, 0.01, 0.028, 0.003, X(z, 0.1), N.hip + 0.248, z);
  }
  // the latch in its edge, and a red lamp under it
  CAR_as(B, CAR_K.steel);
  const [x, y, z] = D.r[mid];
  CAR_rb(B, 0x8d9196, 0.05, 0.09, 0.006, 0.002, s * (x - 0.05), y - 0.02, z - 0.001);
  CAR_rb(B, 0x151517, 0.026, 0.03, 0.008, 0.002, s * (x - 0.055), y - 0.02, z - 0.002);
  CAR_as(B, CAR_K.lens);
  CAR_rb(B, 0xc01018, 0.03, 0.028, 0.006, 0.002, s * (D.r[2][0] - 0.05), D.r[2][1] + 0.02, D.r[2][2] - 0.001);
  return CAR_bake(B);
}
// everything for a model with the doors on these sides cut: made the first time it is wanted
const DOOR_PARTS = ['body', 'trim', 'glass', 'decal', 'on'];
// the outline of a vehicle's front door, if it has one: a car's, or one of the big ones made with its doors apart
const DOOR_of = (v) => (v.carG || v.armG ? ((v.carG || v.armG).near || {}).door : null) || null;
// a shape whose doors were put in last (D.at: which points are whose), told apart
function DOOR_split(g, at, sides) {
  const n = g.attributes.position.count,
    pick_ = (ok) => {
      const I = [];
      for (let i = 0; i < n; i++) if (ok(i)) I.push(i);
      const o = new THREE.BufferGeometry();
      for (const k in g.attributes) o.setAttribute(k, g.attributes[k]);
      o.setIndex(I);
      o.boundingSphere = g.boundingSphere;
      return o;
    },
    of = (s) => (i) => (at[s] || []).some(([a, b]) => i >= a && i < b),
    door = {};
  for (const s of sides) door[s] = pick_(of(s));
  return { rest: pick_((i) => !sides.some((s) => of(s)(i))), bits: null, door };
}
function DOOR_kit(v, sides, one) {
  if (!v.carG) {
    const N = v.armG.near,
      all = (N.doors = N.doors || {}),
      key = sides.join();
    if (!all[key]) {
      all[key] = {};
      for (const k in N.door.at) all[key][k] = DOOR_split(N[k], N.door.at[k], sides);
    }
    return one ? null : all[key];
  }
  const N = v.carG.near,
    D = N.door,
    all = (v.carG.doors = v.carG.doors || {}),
    key = sides.join(),
    K = (all[key] = all[key] || {}),
    make = (k) => {
      if (k !== 'on') return N[k] ? DOOR_cut(N[k], D, sides) : null;
      const o = {};
      for (const s of sides)
        o[s] = {
          edge: DOOR_edges(D, s, false),
          frame: DOOR_edges(D, s, true),
          fit: DOOR_fit(D, s, N, false),
          jamb: DOOR_fit(D, s, N, true),
        };
      return o;
    };
  for (const k of DOOR_PARTS) {
    if (K[k] !== undefined || (k === 'body' && v.ownGeo && !one)) continue;
    K[k] = make(k);
    if (one) return null; // (a piece at a time, ahead of when it is wanted: DOOR_tick)
  }
  // (a dented body is its own shape)
  if (v.ownGeo && !one) return { ...K, body: DOOR_cut(v.bodyMesh.geometry, D, sides, true), own: true };
  return K;
}

/* ---- on the car ---- */
const DOORS = [],
  DOOR_MAX = 1.08; // how far it opens (radians)
// can this one's doors be opened where it is now?
const DOOR_ok = (v) => !!(v && v.lodCar && !v.dead && !v.sink && v.vis && DOOR_of(v));
function DOOR_hang(v, sides) {
  const old = v.doors;
  if (old) DOOR_off(v);
  const K = DOOR_kit(v, sides),
    D = DOOR_of(v),
    M = v.carG ? null : v.armM,
    O = { K, side: {}, extra: [], was: [], own: K.own ? [K.body] : [], quiet: 0 };
  const swap = (m, g) => {
      if (!m || !g) return;
      O.was.push([m, m.geometry]);
      m.geometry = g.rest;
      if (g.bits) O.extra.push(VH_mesh(v.vis, g.bits, m.material, false));
    },
    paint = M ? null : v.bodyMesh.material;
  if (M) for (const k in K) swap(M[k], K[k]);
  else {
    swap(v.bodyMesh, K.body);
    swap(v.trimMesh, K.trim);
    swap(v.glassMesh, K.glass);
    if (v.decalMesh && K.decal) swap(v.decalMesh, K.decal);
  }
  // (bullet holes in the door go with it)
  const holes = v.holes && !M ? DOOR_cut(v.holes.g, D, sides, true) : null;
  if (holes) {
    O.own.push(holes);
    swap(v.holes.m, holes);
  }
  for (const s of sides) {
    // hung at the foot of its front edge, a little in from the skin
    const h = new THREE.Group(),
      y = D.f[Math.floor(D.f.length / 2)],
      px = s * (y[0] - 0.03),
      pz = y[2] - 0.01;
    h.position.set(px, 0, pz);
    v.vis.add(h);
    const add = (g, mat, sh) => {
      if (!g) return;
      const m = VH_mesh(h, g, mat, sh);
      m.position.set(-px, 0, -pz);
      return m;
    };
    if (M) {
      for (const k in K) add(K[k].door[s], M[k].material, k === 'body');
      O.extra.push(h);
    } else {
      add(K.body.door[s], paint, true);
      add(K.on[s].edge, v.paint, false);
      add(K.trim.door[s], CAR_TRIM, false);
      // (stove in: its lining is pushed in with it, or it would show through the paint)
      add(K.on[s].fit, CAR_TRIM, false).position.x -= s * DOOR_dent(v, D, s);
      add(K.glass.door[s], v.glassMesh.material, false);
      if (K.decal) add(K.decal.door[s], VH_MAT.decal, false);
      if (holes) add(holes.door[s], VH_HOLE_MAT, false);
      O.extra.push(
        VH_mesh(v.vis, K.on[s].frame, v.paint, false),
        VH_mesh(v.vis, K.on[s].jamb, CAR_TRIM, false),
        h,
      );
    }
    const w = old && old.side[s];
    O.side[s] = {
      h,
      a: w ? w.a : 0,
      v: w ? w.v : 0,
      hold: w ? w.hold : 0,
      max: w ? w.max : D.max || DOOR_MAX,
    };
    h.rotation.y = -s * O.side[s].a;
  }
  v.doors = O;
  if (!DOORS.includes(v)) DOORS.push(v);
}
// how far in the door has been knocked, at its worst
function DOOR_dent(v, D, s) {
  if (!v.ownGeo) return 0;
  const a = v.bodyGeo.attributes.position.array,
    b = v.bodyMesh.geometry.attributes.position.array;
  let m = 0;
  for (let i = 0; i < a.length; i += 3)
    if (a[i] * s > 0.4 && a[i + 2] < D.f[0][2] && a[i + 2] > D.r[0][2]) m = Math.max(m, (a[i] - b[i]) * s);
  return clamp(m - 0.07, 0, 0.08); // (what is more than the room behind the paint)
}
// back to the shapes it had
function DOOR_off(v) {
  const O = v.doors;
  if (!O) return;
  v.doors = null;
  for (const [m, g] of O.was) m.geometry = g;
  for (const m of O.extra) v.vis.remove(m);
  // (cut from this one car's own dents and bullet holes: nothing else uses them. The points are the car's: left alone)
  for (const B of O.own) {
    for (const n of Object.keys(B.rest.attributes)) B.rest.deleteAttribute(n);
    B.rest.dispose();
    for (const g of [B.bits, ...Object.values(B.door)]) if (g) g.dispose();
  }
}
/* open the front door on a side (1 the driver's, -1 the other) and shut it after a while. False if it can't be */
function DOOR_open(v, side, hold = 0.9) {
  if (!DOOR_ok(v)) return false;
  if (!v.doors || !v.doors.side[side]) {
    const s = v.doors ? [...Object.keys(v.doors.side).map(Number), side].sort((a, b) => b - a) : [side];
    DOOR_hang(v, s);
  }
  const d = v.doors.side[side];
  d.hold = Math.max(d.hold, hold);
  // room for it: something close alongside stops it short
  const D = DOOR_of(v),
    c = Math.cos(v.h),
    s = Math.sin(v.h);
  for (const a of [1, 0.66, 0.4]) {
    d.max = (D.max || DOOR_MAX) * a;
    const l = D.f[0][2] - D.r[0][2],
      x = side * (D.f[4][0] + Math.sin(d.max) * l),
      z = D.f[4][2] - Math.cos(d.max) * l;
    GMV_a.set(v.pos.x + x * c + z * s, 0, v.pos.z - x * s + z * c);
    if (CLB_clear(v, GMV_a.x, GMV_a.z, 0.1)) break;
  }
  if (d.a < 0.02) sfx('dooropen', v.pos.distanceTo(camera.position));
  return true;
}
let DOOR_warmT = 0;
function DOOR_tick(dt) {
  // walking up to a car: its door is made ready, a piece at a time
  if ((DOOR_warmT -= dt) <= 0) {
    DOOR_warmT = 0.1;
    if (PL.state === 'foot' && !PL.indoor) {
      const v = nearestVehicle(5);
      if (v && v.kind === 'car' && DOOR_ok(v)) DOOR_kit(v, [v.seat.x < 0 ? -1 : 1], true);
    }
  }
  for (let i = DOORS.length - 1; i >= 0; i--) {
    const v = DOORS[i],
      O = v.doors;
    if (!O || !DOOR_ok(v) || !VEHICLES.includes(v)) {
      DOOR_off(v);
      DOORS.splice(i, 1);
      continue;
    }
    let shut = true;
    for (const k in O.side) {
      const d = O.side[k];
      d.hold -= dt;
      // pulled open, swinging to its stop; pushed shut, or by the wind once the car is moving
      const open = d.hold > 0 && v.speed < 4,
        to = open ? d.max * (d.pull || 1) : -0.12,
        w = open ? 11 : 9 + Math.min(8, v.speed);
      d.v += ((to - d.a) * w * w - d.v * w * 1.7) * Math.min(dt, 0.03);
      d.a += d.v * Math.min(dt, 0.03);
      if (d.a <= 0) {
        if (!open && d.v < -0.4) {
          sfx('door', v.pos.distanceTo(camera.position));
          SPR_dip(v, Number(k), 0.07); // (the car rocks as it shuts)
        }
        d.a = d.v = 0;
      }
      if (d.a > 0 || open) shut = false;
      d.h.rotation.y = -Number(k) * d.a;
    }
    O.quiet = shut ? O.quiet + dt : 0;
    if (O.quiet > 0.1) {
      DOOR_off(v);
      DOORS.splice(i, 1);
    }
  }
}

/* ---- climbing in and out ----
   How people really do it: the hand to the door, the inside foot over the sill, down on to the seat with the head
   ducked under the roof, the other foot in after it, and the door pulled to. Out is the same the other way. Worked
   out in the car's own frame from where the hips are and where each foot is, moment by moment, and ending exactly
   as they sit (CAR_seat, VH_hands) */
const CLB_M = new THREE.Matrix4(),
  CLB_T = new V3(),
  CLB_A = new V3(),
  CLB_P = new V3(),
  CLB_Q = Array.from({ length: 16 }, () => new THREE.Quaternion()),
  CLB_joints = (P) => [...RAG_joints(P), P.armL.hand[0], P.armR.hand[0]];
// a value through [time, value] points, smoothly
function CLB_key(k, u) {
  const n = k.length - 1;
  if (u <= k[0][0]) return k[0][1];
  if (u >= k[n][0]) return k[n][1];
  let i = 1;
  while (u > k[i][0]) i++;
  const a = k[i - 1],
    b = k[i],
    h = b[0] - a[0],
    t = (u - a[0]) / h,
    sl = (j) => (j <= 0 || j >= n ? 0 : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0])),
    t2 = t * t,
    t3 = t2 * t;
  return (
    a[1] * (2 * t3 - 3 * t2 + 1) +
    b[1] * (3 * t2 - 2 * t3) +
    h * (sl(i - 1) * (t3 - 2 * t2 + t) + sl(i) * (t3 - t2))
  );
}
/* begin. side: which door (1 the left); o: { out, driver, at: {x, z, h} where they stand (or end up) in the world,
   wait: before they move (the door opening), T: how long it takes } */
function CLB_start(P, v, side, o) {
  // (up into a high cab, or down from one: it takes longer, and you come down facing it)
  const tall = DOOR_of(v).tall;
  if (tall && o.out) o.at.h = v.h - side * 1.4;
  const C = {
    v,
    side,
    out: !!o.out,
    driver: !!o.driver,
    t: 0,
    wait: o.wait + (tall && o.grab ? 0.34 : 0), // (it is further down for whoever is hauled out)
    T: o.T * (tall ? 1.45 : 1),
    at: { x: o.at.x, z: o.at.z, h: o.at.h },
    q0: o.out ? null : CLB_joints(P).map((j) => j.quaternion.clone()),
    end: o.end,
    grab: o.grab || null, // (whoever they have by the arm)
  };
  DOOR_open(v, side, 0.3);
  return C;
}
// room for somebody beside v at (x, z): no wall there, and no other vehicle
function CLB_clear(v, x, z, r = 0.27) {
  if (collideCircle({ x, z }, r, v.pos.y, 1.7)) return false;
  for (const o of VEHICLES) {
    if (o === v || Math.abs(o.pos.y - v.pos.y) > 2) continue;
    const dx = x - o.pos.x,
      dz = z - o.pos.z,
      L = (o.def.len || 3) / 2 + r;
    if (dx * dx + dz * dz > (L + 2) * (L + 2)) continue;
    const c = Math.cos(o.h),
      s = Math.sin(o.h);
    if (Math.abs(dx * c - dz * s) < (o.def.wid || 1) / 2 + r && Math.abs(dx * s + dz * c) < L) return false;
  }
  return true;
}
// where to stand to get in or out by a front door: beside the shut line behind it, clear of the door as it swings
function CLB_spot(v, side, out, more = 0, on = 0) {
  const D = DOOR_of(v),
    r = D.r[Math.floor(D.r.length / 2)],
    lx = side * (r[0] + 0.5 + more),
    lz = r[2] - 0.05 + on + (D.tall ? 0.2 : 0),
    c = Math.cos(v.h),
    s = Math.sin(v.h);
  out.x = v.pos.x + lx * c + lz * s;
  out.z = v.pos.z - lx * s + lz * c;
  return out;
}
// a frame of it: true once it is over
function CLB_tick(P, C, dt) {
  const v = C.v;
  C.t += dt;
  const e = clamp((C.t - C.wait) / C.T, 0, 1),
    u = C.out ? 1 - e : e,
    d = v.doors && v.doors.side[C.side];
  C.u = u;
  if (d) {
    const late = DOOR_of(v).tall ? 0.14 : 0;
    if (C.out ? u > 0.1 : u < 0.74 + late) d.hold = Math.max(d.hold, 0.08);
    // (pulled in after them as they sit, to where they can reach it)
    d.pull = C.out ? 1 : 1 - 0.68 * sstep(0.36 + late * 2.2, 0.72 + late, u);
  }
  CLB_pose(P, v, C, u);
  return e >= 1;
}
function CLB_pose(P, v, C, u) {
  const R = P.root,
    was = R.parent,
    sc = R.scale.y,
    D = DOOR_of(v),
    s = C.side,
    in_ = C.driver ? v.seat.x : -v.seat.x,
    near = Math.abs(v.seat.x),
    J = CLB_joints(P);
  // first as they sit when it is done (in the car's frame, whoever they belong to)
  R.parent = v.vis;
  v.vis.updateWorldMatrix(true, false);
  R.position.set(in_, v.seat.y, v.seat.z);
  R.rotation.set(0, 0, 0);
  for (let k = C.t < 0.02 || C.out ? 3 : 1; k > 0; k--) animPerson(P, 0.5, 'drive', 0);
  if (!C.driver) GC_sit(P);
  CAR_seat(P, v, C.driver);
  if (C.driver) VH_hands(P, v);
  const hy1 = v.seat.y + (P.body.position.y + RIG.hipY) * sc,
    hz1 = v.seat.z + P.body.position.z * sc;
  if (u < 1 && D.tall) CLB_up(P, v, C, u, D, J, hy1, hz1);
  else if (u < 1) {
    J.forEach((j, i) => CLB_Q[i].copy(j.quaternion));
    R.updateMatrixWorld(true);
    CLB_M.copy(v.vis.matrixWorld).invert();
    const sit = [P.legL, P.legR].map((L) =>
      CLB_T.set(0, -RIG.shin, 0).applyMatrix4(L.knee.matrixWorld).applyMatrix4(CLB_M).toArray(),
    );
    // where they stand, in the car's frame
    CLB_T.set(C.at.x, v.pos.y, C.at.z).applyMatrix4(CLB_M);
    const X0 = s * CLB_T.x,
      Z0 = CLB_T.z,
      g = groundAt(C.at.x, C.at.z, v.pos.y + 0.6) - v.pos.y,
      yaw0 = wrapA(C.at.h - v.h),
      // (as they turn to face the way in, or the way they are off to)
      yawS = C.out ? s * 0.75 : -s * 1.05,
      w0 = C.out ? 1 : sstep(0, 1, C.t / Math.max(0.15, C.wait)),
      r = D.r[Math.floor(D.r.length / 2)],
      skin = r[0],
      rz = r[2],
      st = RIG.hipY * sc,
      top = D.ur[1][1],
      low = clamp((1.5 - top) / 0.4, 0, 1), // (something low: down sooner, and in head first and sideways)
      // (hauling somebody out first: back a step to let them by)
      by = C.grab ? sstep(0.02, 0.2, C.t) * (1 - sstep(C.wait - 0.1, C.wait + 0.12, C.t)) : 0,
      px = C.out ? X0 : lerp(X0, skin + 0.48, w0) + by * 0.12,
      pz = C.out ? Z0 : lerp(Z0, rz - 0.05, w0) - by * 0.42,
      hx1 = s * in_,
      far = hx1 < 0; // (in by the other door, and across)
    const X = CLB_key([[0, px], [0.16, skin + 0.38], [0.4, skin + 0.1], [0.64, near + 0.13], [0.86, far ? 0 : near + 0.02], [1, hx1]], u), // prettier-ignore
      Y = CLB_key([[0, g + st], [0.16, g + st - 0.03], [0.4, lerp(g + st, hy1, 0.38 + low * 0.34)], [0.64, hy1 + 0.05], [0.86, hy1 + 0.01], [1, hy1]], u), // prettier-ignore
      Z = CLB_key([[0, pz], [0.16, rz + 0.12], [0.4, Math.max(rz + 0.27, hz1 + 0.06)], [0.64, hz1 + 0.07], [0.86, hz1 + 0.01], [1, hz1]], u), // prettier-ignore
      duck = Math.acos(clamp((top - 0.05 - lerp(g + st, hy1, 0.62)) / (0.84 * sc), 0.42, 0.94)),
      lean = CLB_key([[0, 0.04], [0.2, 0.22], [0.46, duck * (1 - low * 0.68)], [0.68, duck * (0.72 - low * 0.4)], [0.9, 0.04], [1, 0]], u),
      roll = s * CLB_key([[0, 0], [0.22, 0.06], [0.44, 0.26 + low * 0.66], [0.7, 0.12 + low * 0.28], [0.9, 0], [1, 0]], u),
      yaw = CLB_key([[0, lerp(yaw0, yaw0 + wrapA(yawS - yaw0), w0)], [0.26, s * 0.05], [0.6, s * 0.42], [0.88, s * 0.06], [1, 0]], u); // prettier-ignore
    R.position.set(s * X, g, Z);
    R.rotation.set(0, yaw, 0);
    P.body.position.set(0, (Y - g) / sc - RIG.hipY, 0);
    P.spine.rotation.set(lean, 0, roll);
    P.head.rotation.set(-lean * 0.45, -s * 0.35 * sstep(0, 0.2, u) * (1 - sstep(0.5, 0.8, u)), -roll * 0.6);
    R.updateMatrixWorld(true);
    CLB_M.copy(P.hips.matrixWorld).invert().multiply(v.vis.matrixWorld);
    // the feet: the outside one steps up to the sill and waits there; the inside one goes in first
    const ank = (RIG.hipY - RIG.thigh - RIG.shin) * sc,
      sill = D.r[0][1],
      cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      stand = (k) => [s * px + k * 0.1 * cy, g + ank, pz - k * 0.1 * sy],
      go = (a, b, f, h) => {
        const e = sstep(0, 1, f),
          m = Math.sin(Math.PI * clamp(f, 0, 1));
        return [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + m * h, lerp(a[2], b[2], e)];
      };
    for (const [L, k] of [
      [P.legL, 1],
      [P.legR, -1],
    ]) {
      const S1 = sit[k > 0 ? 0 : 1],
        S0 = stand(k);
      let f;
      if (k === s) {
        const on = [s * (skin + 0.2), g + ank, rz + 0.4],
          lift = Math.max(0.08, sill + 0.24 - (g + S1[1]) / 2);
        f = u < 0.57 ? go(S0, on, u / 0.2, 0.07) : go(on, S1, (u - 0.57) / 0.3, lift);
      } else {
        const on = [s * near, S1[1], Math.max(rz + 0.62, hz1 + 0.44)],
          lift = Math.max(0.1, sill + 0.28 - (g + S1[1]) / 2);
        f = u < 0.52 ? go(S0, on, (u - 0.12) / 0.32, lift) : go(on, S1, (u - 0.52) / 0.36, 0.04);
      }
      BK_leg(L, CLB_T.set(f[0], f[1], f[2]).applyMatrix4(CLB_M).sub(L.g.position));
      if (L.foot) {
        L.foot.x = clamp(-L.g.rotation.x - L.knee.rotation.x, -0.5, 0.8);
        L.foot.y = L.foot.z = L.foot.toe = 0;
      }
    }
    // the hands: one on the wheel once they are over the sill, the other on the door all the way
    P.spine.updateMatrixWorld(true);
    if (C.driver && u > 0.25) VH_hands(P, v);
    const wOut = 1 - sstep(0.9, 1, u);
    for (const arm of [P.armL, P.armR]) {
      const mine = arm.s === s,
        k = mine ? 0 : C.driver ? sstep(0.3, 0.52, u) : 0;
      CLB_Q[14].setFromEuler(CLB_E.set(-0.12 - lean * 0.75, 0, arm.s * 0.14));
      CLB_Q[15].setFromEuler(CLB_E.set(-0.35, 0, 0));
      if (k < 1) {
        arm.g.quaternion.slerpQuaternions(CLB_Q[14], arm.g.quaternion, k);
        arm.elbow.quaternion.slerpQuaternions(CLB_Q[15], arm.elbow.quaternion, k);
        arm.hand[0].quaternion.slerpQuaternions(HAND_ID, arm.hand[0].quaternion, k);
        arm.held = true;
      }
      const w = !mine && C.grab ? sstep(0.05, 0.18, C.t) * (1 - sstep(C.wait - 0.2, C.wait - 0.04, C.t)) : 0;
      if (w > 0) {
        CLB_M.copy(P.spine.matrixWorld).invert();
        CLB_T.set(arm.s * -0.16, 0.34, 0)
          .applyMatrix4(C.grab.spine.matrixWorld)
          .applyMatrix4(CLB_M);
        CLB_A.set(0, 1, 0).transformDirection(CLB_M);
        HAND_hold(arm, CLB_T, CLB_A, null, CLB_P.set(arm.s * 0.6, -1, -0.3), w, 0.9);
      }
      const d = mine && v.doors && v.doors.side[s];
      if (d && !(C.out && u < 0.06)) {
        // (the handle outside, the top corner of the door, then the pull inside)
        const e = D.r[D.r.length - 1],
          f = D.r[Math.floor(D.r.length * 0.72)],
          a = C.out ? 1 : sstep(0.35, 0.8, C.t / Math.max(0.1, C.wait)),
          b = sstep(0.55, 0.78, u),
          q = [
            lerp(lerp(f[0] + 0.03, e[0] - 0.02, a), e[0] - 0.13, b),
            lerp(lerp(f[1], e[1] + 0.01, a), e[1] - 0.2, b),
            lerp(lerp(f[2] + 0.13, e[2] + 0.06, a), e[2] + 0.5, b),
          ],
          hx = d.h.position.x,
          hz = d.h.position.z,
          c = Math.cos(d.h.rotation.y),
          n = Math.sin(d.h.rotation.y),
          x = s * q[0] - hx,
          z = q[2] - hz;
        CLB_T.set(hx + x * c + z * n, q[1], hz - x * n + z * c);
        CLB_A.set(n, 0, c);
        CLB_M.copy(P.spine.matrixWorld).invert().multiply(v.vis.matrixWorld);
        CLB_T.applyMatrix4(CLB_M);
        CLB_A.transformDirection(CLB_M);
        HAND_hold(
          arm,
          CLB_T,
          CLB_A,
          null,
          CLB_P.set(s * 0.6, -1, -0.3),
          C.out ? sstep(0.06, 0.2, u) : 1,
          0.85,
        );
      }
    }
    // and into the way they sit; out of the way they stood
    const w = sstep(0.8, 1, u),
      wa = 1 - wOut,
      q0 = C.q0 && C.t < 0.2 ? 1 - sstep(0, 0.2, C.t) : 0,
      out = s > 0 ? [P.armL.g, P.armL.elbow, P.armL.hand[0]] : [P.armR.g, P.armR.elbow, P.armR.hand[0]];
    J.forEach((j, i) => {
      const k = out.includes(j) ? wa : w;
      if (k > 0) j.quaternion.slerp(CLB_Q[i], k);
      if (q0 > 0) j.quaternion.slerp(C.q0[i], q0);
    });
    for (const a of [P.armL, P.armR]) a.hand[0].updateMatrix();
  }
  R.parent = was;
  if (was !== v.vis) {
    // (somebody of the world's: back into it)
    const h = R.rotation.y;
    R.position.applyMatrix4(v.vis.matrixWorld);
    R.rotation.set(0, v.h + h, 0);
  }
}
const CLB_E = new THREE.Euler();
/* up into a cab whose floor is at chest height, as drivers do it: the outside foot on the step and a hand on the
   rail behind the door, a pull up facing the cab, the inside foot across on to the floor, and round into the seat
   with the other foot after it. Down again the same way backwards, facing it all the way to the ground
   (hy1, hz1: where the hips end up; J: the joints, as they are when sat) */
function CLB_up(P, v, C, u, D, J, hy1, hz1) {
  const R = P.root,
    sc = R.scale.y,
    s = C.side,
    K = D.tall,
    in_ = C.driver ? v.seat.x : -v.seat.x,
    near = Math.abs(v.seat.x);
  J.forEach((j, i) => CLB_Q[i].copy(j.quaternion));
  R.updateMatrixWorld(true);
  CLB_M.copy(v.vis.matrixWorld).invert();
  const sit = [P.legL, P.legR].map((L) =>
    CLB_T.set(0, -RIG.shin, 0).applyMatrix4(L.knee.matrixWorld).applyMatrix4(CLB_M).toArray(),
  );
  CLB_T.set(C.at.x, v.pos.y, C.at.z).applyMatrix4(CLB_M);
  const g = groundAt(C.at.x, C.at.z, v.pos.y + 0.6) - v.pos.y,
    w0 = C.out ? 1 : sstep(0, 1, C.t / Math.max(0.15, C.wait)),
    [stx, sty, stz] = K.step,
    skin = D.r[0][0],
    st = RIG.hipY * sc,
    ank = (RIG.hipY - RIG.thigh - RIG.shin) * sc,
    // (hauling somebody out first: back a step to let them by)
    by = C.grab ? sstep(0.02, 0.2, C.t) * (1 - sstep(C.wait - 0.1, C.wait + 0.12, C.t)) : 0,
    px = (C.out ? s * CLB_T.x : lerp(s * CLB_T.x, skin + 0.5, w0)) + by * 0.42,
    pz = (C.out ? CLB_T.z : lerp(CLB_T.z, stz - 0.1, w0)) - by * 0.62,
    hx1 = s * in_,
    far = hx1 < 0,
    face = -s * 1.45,
    yaw0 = wrapA(C.at.h - v.h),
    on = sty + st - 0.05, // the hips' height, stood on the step
    X = CLB_key([[0, px], [0.13, skin + 0.36], [0.36, skin + 0.2], [0.5, skin + 0.02], [0.72, near + 0.1], [0.88, far ? 0 : near + 0.02], [1, hx1]], u), // prettier-ignore
    Y = CLB_key([[0, g + st], [0.13, g + st - 0.05], [0.36, on], [0.5, on + 0.03], [0.72, Math.max(hy1 + 0.09, on - 0.04)], [0.88, hy1 + (far ? 0.12 : 0.02)], [1, hy1]], u), // prettier-ignore
    Z = CLB_key([[0, pz], [0.13, stz - 0.06], [0.36, stz - 0.04], [0.5, stz - 0.1], [0.72, hz1 + 0.08], [0.88, hz1 + 0.01], [1, hz1]], u), // prettier-ignore
    top = D.ur[1][1],
    duck = clamp((Y + 0.86 * sc - top) * 1.6, 0, 0.5) * sstep(0.3, 0.45, u) * (1 - sstep(0.8, 0.92, u)),
    lean = duck + CLB_key([[0, 0.03], [0.16, 0.2], [0.36, 0.13], [0.52, 0.2], [0.74, 0.16], [0.92, 0.02], [1, 0]], u), // prettier-ignore
    turn = yaw0 + wrapA(face - yaw0),
    yaw = CLB_key([[0, lerp(yaw0, turn, w0)], [0.12, turn], [0.44, turn], [0.62, turn * 0.62], [0.84, turn * 0.1], [1, 0]], u); // prettier-ignore
  R.position.set(s * X, g, Z);
  R.rotation.set(0, yaw, 0);
  P.body.position.set(0, (Y - g) / sc - RIG.hipY, 0);
  P.spine.rotation.set(lean, 0, 0);
  P.head.rotation.set(-lean * 0.5 + (C.out ? 0.3 * (1 - sstep(0.1, 0.5, u)) : 0), 0, 0);
  R.updateMatrixWorld(true);
  CLB_M.copy(P.hips.matrixWorld).invert().multiply(v.vis.matrixWorld);
  const cy = Math.cos(turn),
    sy = Math.sin(turn),
    stand = (k) => [s * px + k * 0.1 * cy, g + ank, pz - k * 0.1 * sy],
    go = (a, b, f, h) => {
      const e = sstep(0, 1, f),
        m = Math.sin(Math.PI * clamp(f, 0, 1));
      return [lerp(a[0], b[0], e), lerp(a[1], b[1], e) + m * h, lerp(a[2], b[2], e)];
    };
  for (const [L, k] of [
    [P.legL, 1],
    [P.legR, -1],
  ]) {
    const S1 = sit[k > 0 ? 0 : 1],
      S0 = stand(k);
    let f, toe;
    if (k === s) {
      // the outside foot: on to the step, where it stays till they are nearly sat
      const a = [s * (stx + 0.02), sty + ank + 0.02, stz + 0.12];
      f = u < 0.6 ? go(S0, a, (u - 0.02) / 0.16, 0.16) : go(a, S1, (u - 0.6) / 0.3, 0.24);
      toe = u > 0.12 && u < 0.62 ? 0.12 : 0;
    } else {
      // the inside one: off the ground, up over the sill and across on to the floor
      const a = [s * (near + 0.16), K.floor + ank + 0.02, stz + 0.02];
      f = u < 0.56 ? go(S0, a, (u - 0.2) / 0.3, 0.22) : go(a, S1, (u - 0.58) / 0.3, 0.07);
      toe = u > 0.14 && u < 0.3 ? 0.4 * Math.sin(((u - 0.14) / 0.16) * Math.PI) : 0;
    }
    BK_leg(L, CLB_T.set(f[0], f[1], f[2]).applyMatrix4(CLB_M).sub(L.g.position));
    if (L.foot) {
      L.foot.x = clamp(-L.g.rotation.x - L.knee.rotation.x + toe, -0.6, 0.9);
      L.foot.y = L.foot.z = L.foot.toe = 0;
    }
  }
  /* the hands. Behind (away from the door): on the rail till they are in, then the wheel. By the door: its handle
     from the ground, the wheel or the frame to pull up by, then the pull, to shut it */
  P.spine.updateMatrixWorld(true);
  if (C.driver && u > 0.2) VH_hands(P, v);
  CLB_M.copy(P.spine.matrixWorld).invert().multiply(v.vis.matrixWorld);
  const d = v.doors && v.doors.side[s];
  for (const arm of [P.armL, P.armR]) {
    const mine = arm.s === s,
      k = !C.driver ? 0 : mine ? sstep(0.24, 0.38, u) * (1 - sstep(0.66, 0.76, u)) : sstep(0.56, 0.7, u);
    CLB_Q[14].setFromEuler(CLB_E.set(-0.2 - lean, 0, arm.s * 0.14));
    CLB_Q[15].setFromEuler(CLB_E.set(-0.4, 0, 0));
    if (k < 1) {
      arm.g.quaternion.slerpQuaternions(CLB_Q[14], arm.g.quaternion, k);
      arm.elbow.quaternion.slerpQuaternions(CLB_Q[15], arm.elbow.quaternion, k);
      arm.hand[0].quaternion.slerpQuaternions(HAND_ID, arm.hand[0].quaternion, k);
      arm.held = true;
    }
    const take = (x, y, z, ax, ay, az, w) => {
      if (w <= 0) return;
      CLB_T.set(x, y, z).applyMatrix4(CLB_M);
      CLB_A.set(ax, ay, az).transformDirection(CLB_M);
      HAND_hold(arm, CLB_T, CLB_A, null, CLB_P.set(arm.s * 0.6, -1, -0.3), w, 0.95);
    };
    if (!mine) {
      const w = C.grab ? sstep(0.05, 0.18, C.t) * (1 - sstep(C.wait - 0.2, C.wait - 0.04, C.t)) : 0;
      if (w > 0) {
        const M = CLB_P.set(arm.s * -0.16, 0.34, 0).applyMatrix4(C.grab.spine.matrixWorld);
        CLB_T.copy(M).applyMatrix4(CLB_M.copy(P.spine.matrixWorld).invert());
        CLB_A.set(0, 1, 0).transformDirection(CLB_M);
        HAND_hold(arm, CLB_T, CLB_A, null, CLB_P.set(arm.s * 0.6, -1, -0.3), w, 0.9);
        CLB_M.copy(P.spine.matrixWorld).invert().multiply(v.vis.matrixWorld);
        continue;
      }
      // (up the rail as they rise, down it as they come down)
      const h = K.grab[1] + clamp((Y - on) * 0.3, -0.2, 0.12);
      take(s * K.grab[0], h, K.grab[2], 0, 1, 0, sstep(0.05, 0.16, u) * (1 - sstep(0.52, 0.64, u)));
      continue;
    }
    if (!d) continue;
    const c = Math.cos(d.h.rotation.y),
      n = Math.sin(d.h.rotation.y),
      swing = (q) => {
        const x = s * q[0] - d.h.position.x,
          z = q[2] - d.h.position.z;
        return [d.h.position.x + x * c + z * n, q[1], d.h.position.z - x * n + z * c];
      },
      a = swing(K.handle),
      b = swing(K.pull),
      first = C.out ? 0 : (1 - sstep(0.1, 0.2, u)) * sstep(0, 0.12, C.t);
    take(a[0], a[1], a[2], n, 0, c, first);
    if (!C.driver) take(s * (skin - 0.12), D.uf[0][1] + 0.22, D.uf[0][2] - 0.02, 0, 1, 0, sstep(0.2, 0.32, u) * (1 - sstep(0.62, 0.72, u))); // prettier-ignore
    const shut = C.out ? 0 : sstep(0.68, 0.78, u) * (1 - sstep(0.93, 0.99, u));
    take(b[0], b[1], b[2], 0, 1, 0, shut);
  }
  // and into the way they sit; out of the way they stood
  const w = sstep(0.86, 1, u),
    q0 = C.q0 && C.t < 0.2 ? 1 - sstep(0, 0.2, C.t) : 0;
  J.forEach((j, i) => {
    if (w > 0) j.quaternion.slerp(CLB_Q[i], w);
    if (q0 > 0) j.quaternion.slerp(C.q0[i], q0);
  });
  for (const a of [P.armL, P.armR]) a.hand[0].updateMatrix();
}
/* somebody on the pavement getting out of a car (from updatePeds): true while they are at it */
function CLB_ped(p, dt) {
  const C = p.climb;
  if (p.state === 'knocked' || p.dead || C.v.dead || !VEHICLES.includes(C.v) || C.v.speed > 4) {
    p.climb = null;
    p.P.root.visible = true;
    return false;
  }
  if (C.hop) return CLB_hopTick(p, C, dt);
  const over = CLB_tick(p.P, C, dt),
    R = p.P.root;
  p.x = R.position.x;
  p.z = R.position.z;
  p.h = R.rotation.y;
  p.y = groundAt(p.x, p.z, C.v.pos.y + 0.6);
  setPersonNear(p.P, true);
  if (over) {
    p.climb = null;
    if (C.out) {
      p.x = C.at.x;
      p.z = C.at.z;
    } else {
      // (sat down in there: whoever draws the ones inside has them now)
      p.inCar = true;
      R.visible = false;
      if (C.driver) C.v.drvOut = false;
    }
    if (C.end) C.end(p);
  }
  return true;
}
/* and somebody walking up to it getting in (side 1: the driver's); p.inCar once they are. False if they can't, and
   the caller does without */
function CLB_in(p, v, side) {
  if (!DOOR_ok(v) || v.kind !== 'car' || v.speed > 1.5) return false;
  p.climb = CLB_start(p.P, v, side, {
    driver: (v.seat.x < 0 ? -1 : 1) === side,
    at: { x: p.x, z: p.z, h: p.h },
    wait: 0.26,
    T: 0.85,
  });
  return true;
}
/* somebody on foot (p) on their way to (gx, gz) with vehicle v about: where to make for now, in p.gx and p.gz: there,
   or the corner of it to go round first. True while it is a corner */
function CLB_round(p, v, gx, gz) {
  p.gx = gx;
  p.gz = gz;
  p.via = false;
  const c = Math.cos(v.h),
    s = Math.sin(v.h),
    loc = (x, z) => [(x - v.pos.x) * c - (z - v.pos.z) * s, (x - v.pos.x) * s + (z - v.pos.z) * c],
    W = (v.def.wid || 1.8) / 2 + 0.42,
    L = (v.def.len || 4) / 2 + 0.42,
    // does the way from a to b cross it?
    hit = (a, b) => {
      let t0 = 0,
        t1 = 1;
      for (const [k, h] of [
        [0, W - 0.14],
        [1, L - 0.14],
      ]) {
        const d = b[k] - a[k];
        if (Math.abs(d) < 1e-6) {
          if (Math.abs(a[k]) > h) return false;
          continue;
        }
        const u = (-h - a[k]) / d,
          w = (h - a[k]) / d;
        t0 = Math.max(t0, Math.min(u, w));
        t1 = Math.min(t1, Math.max(u, w));
      }
      return t0 < t1 - 0.02;
    },
    A = loc(p.x, p.z),
    B = loc(gx, gz);
  if (!hit(A, B)) return false;
  let best = 1e9,
    to = null;
  for (const x of [-W, W])
    for (const z of [-L, L]) {
      const a = Math.hypot(x - A[0], z - A[1]),
        b = Math.hypot(x - B[0], z - B[1]) + (hit([x, z], B) ? 4 : 0);
      if (a < 0.5 || (hit(A, [x, z]) && a > 0.9) || a + b >= best) continue;
      best = a + b;
      to = [x, z];
    }
  if (!to) return false;
  p.gx = v.pos.x + to[0] * c + to[1] * s;
  p.gz = v.pos.z - to[0] * s + to[1] * c;
  p.via = true;
  return true;
}
/* back to the front door they got out by (p.side) and in: true once they are in, false on the way, null if it can't
   be done (moved off, in the way, taking too long: t, the time they have been about it) */
function CLB_board(p, v, t) {
  if (p.inCar) return true;
  if (p.climb) return false;
  if (!p.side || t > 18 || v.speed > 1.5 || !DOOR_ok(v)) return null;
  const q = CLB_spot(v, p.side, CLB_BD);
  if (CLB_round(p, v, q.x, q.z)) return false;
  if (d2(p.x, p.z, q.x, q.z) > 0.36 * 0.36) return false;
  return CLB_in(p, v, p.side) ? false : null;
}
const CLB_BD = { x: 0, z: 0 };
/* ---- down from the back of a truck: over the tailgate and a jump, landing with bent knees ---- */
function CLB_hop(p, v, lx, wait) {
  p.climb = { v, hop: true, lx, wait, t: 0 };
  p.P.root.visible = false;
}
function CLB_hopTick(p, C, dt) {
  const v = C.v,
    P = p.P,
    R = P.root,
    u = clamp(((C.t += dt) - C.wait) / 1.05, 0, 1),
    c = Math.cos(v.h),
    s = Math.sin(v.h),
    at = (x, y, z) => CLB_T.set(v.pos.x + x * c + z * s, y, v.pos.z - x * s + z * c),
    lz = CLB_key([[0, -3.18], [0.3, -3.46], [0.5, -3.86], [0.66, -4.2], [1, -4.28]], u), // prettier-ignore
    g = groundAt(v.pos.x + C.lx * c - 4.2 * s, v.pos.z - C.lx * s - 4.2 * c, v.pos.y + 0.6),
    b = v.pos.y;
  at(C.lx, g, lz);
  p.x = CLB_T.x;
  p.z = CLB_T.z;
  p.y = g;
  p.h = v.h + Math.PI;
  if (u <= 0) return true;
  if (!R.visible) R.visible = true;
  setPersonNear(P, true);
  R.position.set(p.x, g, p.z);
  R.rotation.set(0, p.h, 0);
  animPerson(P, dt, 'idle', 0);
  const sc = R.scale.y,
    st = RIG.hipY * sc,
    ank = (RIG.hipY - RIG.thigh - RIG.shin) * sc,
    hip = CLB_key([[0, b + 1.96], [0.16, b + 2.12], [0.32, b + 2.52], [0.48, b + 2.0], [0.66, g + 0.72 * st], [0.76, g + 0.62 * st], [1, g + st]], u), // prettier-ignore
    fy = CLB_key(
      [
        [0, b + 1.3],
        [0.1, b + 1.3],
        [0.3, b + 1.99],
        [0.42, b + 1.7],
        [0.64, g],
        [1, g],
      ],
      u,
    ),
    fz = CLB_key(
      [
        [0, -3.22],
        [0.1, -3.22],
        [0.31, -3.62],
        [0.46, -3.98],
        [0.64, -4.24],
        [1, -4.28],
      ],
      u,
    ),
    lean = CLB_key(
      [
        [0, 0.55],
        [0.3, 0.75],
        [0.5, 0.25],
        [0.74, 0.62],
        [1, 0.03],
      ],
      u,
    ),
    air = sstep(0.24, 0.42, u) * (1 - sstep(0.62, 0.95, u));
  P.body.position.set(0, (hip - g) / sc - RIG.hipY, 0);
  P.spine.rotation.set(lean, 0, 0);
  P.head.rotation.set(-lean * 0.35, 0, 0);
  R.updateMatrixWorld(true);
  CLB_M.copy(P.hips.matrixWorld).invert();
  for (const [L, k] of [
    [P.legL, 1],
    [P.legR, -1],
  ]) {
    // (facing out of the back: their left is the truck's right; the feet not quite together)
    at(C.lx - k * 0.11, Math.max(g, fy + k * 0.04 * air) + ank, fz + k * 0.07 * (0.4 + air));
    BK_leg(L, CLB_T.applyMatrix4(CLB_M).sub(L.g.position));
    if (L.foot) {
      L.foot.x = clamp(-L.g.rotation.x - L.knee.rotation.x + 0.45 * air, -0.6, 0.9);
      L.foot.y = L.foot.z = L.foot.toe = 0;
    }
  }
  for (const arm of [P.armL, P.armR]) {
    arm.g.quaternion.setFromEuler(CLB_E.set(-0.35 - lean * 0.6 + 0.3 * air, 0, arm.s * (0.2 + 0.55 * air)));
    arm.elbow.quaternion.setFromEuler(CLB_E.set(-0.9 + 0.3 * air, 0, 0));
    arm.held = true;
  }
  if (!C.down && u > 0.63) {
    C.down = true;
    sfx('land', Math.hypot(p.x - camera.position.x, p.z - camera.position.z));
  }
  if (u >= 1) p.climb = null;
  return true;
}
// out of a front door and on to their feet (side 1: the driver's), if anybody is close enough to see it
function CLB_out(p, v, side, o = {}) {
  if (!DOOR_ok(v) || v.kind !== 'car' || v.speed > 3) return false;
  const q = CLB_spot(v, side, { x: 0, z: 0 }, o.more || 0, o.on || 0);
  if (!CLB_clear(v, q.x, q.z, 0.2)) return false;
  const driver = (v.seat.x < 0 ? -1 : 1) === side;
  if (driver) v.drvOut = true; // (nobody in the seat they get out of)
  p.climb = CLB_start(p.P, v, side, {
    out: true,
    driver,
    at: { x: q.x, z: q.z, h: v.h + side * 0.75 },
    wait: o.wait === undefined ? 0.22 : o.wait,
    T: o.T || 0.8,
    end: o.end,
  });
  CLB_ped(p, 0);
  return true;
}
