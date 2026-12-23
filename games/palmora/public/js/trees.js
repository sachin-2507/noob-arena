/* Palmora's trees: the live oak, the shade tree of every old street in Florida. Low and broad, forking a little above
   head height into thick limbs that wander outward, each ending in separate clumps of small leaves with the sky
   between them. Grown here from a seed: trunk, limbs, a clump at the end of every branch, sprays of leaves on it.
   Two of each: the near one, for the few dozen trees round you, and a far one with a quarter of the leaves. Each
   leaves itself out where the other is drawn (the vertex shader, by the distance to the eye) */
'use strict';

const TREE_U = { treT: { value: 0 }, treEye: { value: new V3() }, treR: { value: 40 } },
  PALM_U = { treT: TREE_U.treT, treEye: TREE_U.treEye, treR: { value: 40 } };
const TREE_N = { high: 60, medium: 34 }; // near trees drawn at most
/* a spray of oak leaves on its twig, standing on the bottom edge of the picture: the twig, side twigs off it, and
   leaves along them, longish and blunt, dark and glossy with paler ones at the tips. Greyish, so that each tree's own
   green shows */
function TREE_spray(o) {
  const t = canvasTex(o.size, o.size, (g, w) => {
    g.clearRect(0, 0, w, w);
    g.scale(w / 512, w / 512);
    let sd = 4711;
    const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646;
    const leaves = [];
    const twig = (x, y, a, L, lw, d) => {
      const n = Math.max(4, Math.round(L / o.step));
      g.strokeStyle = d ? 'rgba(96,82,62,1)' : 'rgba(84,72,56,1)';
      g.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const t2 = i / n,
          x1 = x + (Math.cos(a) * L) / n,
          y1 = y + (Math.sin(a) * L) / n;
        g.lineWidth = lw * (1 - 0.7 * t2);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x1, y1);
        g.stroke();
        x = x1;
        y = y1;
        a += (R() - 0.5) * 0.34;
        if (d < 2 && i > (d ? 0 : 1) && R() < (d ? 0.5 : 0.85))
          twig(
            x,
            y,
            a + (i % 2 ? 1 : -1) * (0.55 + R() * 0.5),
            L * (0.3 + 0.32 * R()) * (1 - t2 * 0.4),
            lw * 0.55,
            d + 1,
          );
        if (d || i > n * 0.35)
          for (let k = 0; k < o.per; k++)
            leaves.push([
              x,
              y,
              a + (k - (o.per - 1) / 2) * (0.7 + R() * 0.5) * (o.per > 2 ? 1 : 1.7) + (R() - 0.5) * 0.5,
              (13 + R() * 13) * o.leaf,
              t2,
              R(),
            ]);
      }
      leaves.push(
        [x, y, a, (20 + R() * 8) * o.leaf, 1, R()],
        [x, y, a + 0.6, 18 * o.leaf, 1, R()],
        [x, y, a - 0.6, 18 * o.leaf, 1, R()],
      );
    };
    twig(256, 508, -Math.PI / 2, 400, 9, 0);
    twig(256, 470, -Math.PI / 2 - 0.75, 270, 6, 1);
    twig(256, 470, -Math.PI / 2 + 0.75, 270, 6, 1);
    leaves.sort((a, b) => a[5] - b[5]);
    leaves.forEach(([x, y, a, L, tip, r], i) => {
      const W = L * (0.3 + 0.12 * r) * o.wide,
        lt = 0.52 + 0.5 * (i / leaves.length) + 0.12 * tip,
        c = [116 + 26 * tip, 138 + 18 * tip, 74 + 4 * tip].map((v) => Math.min(255, Math.round(v * lt)));
      const cx = Math.cos(a),
        sy = Math.sin(a),
        P = (u, v) => [x + cx * u - sy * v, y + sy * u + cx * v];
      g.fillStyle = `rgb(${c})`;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(...P(L * 0.25, W), ...P(L * 0.85, W * 0.9), ...P(L, 0));
      g.bezierCurveTo(...P(L * 0.85, -W * 0.9), ...P(L * 0.25, -W), x, y);
      g.fill();
      // one half in a little shade, the midrib pale
      g.fillStyle = 'rgba(20,28,12,0.2)';
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(...P(L * 0.25, W), ...P(L * 0.85, W * 0.9), ...P(L, 0));
      g.fill();
      g.strokeStyle = 'rgba(205,212,170,0.35)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(...P(L * 0.9, 0));
      g.stroke();
    });
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
const TREE_sprig = TREE_spray({ size: 512, leaf: 1, wide: 1, step: 13, per: 3 });

/* the tree, crown's middle 4.7 m up and about 3.4 m across each way. lv: 'near', 'far' or 'low', n how many sprays to a clump */
function TREE_grow(seed, lv, n) {
  let sd = seed;
  const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
    near = lv === 'near',
    low = lv === 'low'; // (phones: fewer clumps, each spray one flat card)
  const wood = { p: [], n: [], u: [], i: [] },
    leaf = { p: [], n: [], u: [], c: [], i: [] };
  // a limb: a tube along a bent line, each ring square to it. rad(t) its radius
  const tube = (pts, rad, sides, v0) => {
    const T = new V3(),
      A = new V3(1, 0, 0.3).normalize(),
      B = new V3(),
      N = pts.length,
      base = wood.p.length / 3;
    let v = v0 || 0;
    for (let k = 0; k < N; k++) {
      T.copy(pts[Math.min(k + 1, N - 1)])
        .sub(pts[Math.max(k - 1, 0)])
        .normalize();
      A.addScaledVector(T, -A.dot(T)).normalize();
      B.crossVectors(T, A);
      if (k) v += pts[k].distanceTo(pts[k - 1]);
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2,
          c = Math.cos(a),
          d = Math.sin(a),
          r = rad(k / (N - 1), a);
        wood.p.push(
          pts[k].x + (A.x * c + B.x * d) * r,
          pts[k].y + (A.y * c + B.y * d) * r,
          pts[k].z + (A.z * c + B.z * d) * r,
        );
        wood.n.push(A.x * c + B.x * d, A.y * c + B.y * d, A.z * c + B.z * d);
        wood.u.push((s / sides) * Math.max(1, Math.round(rad(0.5, 0) * 9)), v * 0.7);
      }
      if (k)
        for (let s = 0; s < sides; s++) {
          const a = base + (k - 1) * (sides + 1) + s,
            b = a + sides + 1;
          wood.i.push(a, a + 1, b, b, a + 1, b + 1);
        }
    }
  };
  const bend = (a, b, c, k) => {
    // a to c by way of b
    const out = [];
    for (let i = 0; i <= k; i++) {
      const t = i / k,
        s = 1 - t;
      out.push(
        new V3(
          s * s * a.x + 2 * s * t * b.x + t * t * c.x,
          s * s * a.y + 2 * s * t * b.y + t * t * c.y,
          s * s * a.z + 2 * s * t * b.z + t * t * c.z,
        ),
      );
    }
    return out;
  };
  // the trunk: roots spreading at its foot, a slight lean, forking at a little over two metres
  const fork = new V3(0.09, 2.15, 0.03);
  tube(
    [
      new V3(0, -0.08, 0),
      new V3(0, 0.1, 0),
      new V3(0.01, 0.35, 0),
      new V3(0.04, 1, 0.02),
      new V3(0.06, 1.7, 0.03),
      new V3(0.09, 2.4, 0.03),
    ],
    (t, a) => {
      const root = Math.max(0, 1 - t * 4.2);
      return (
        (0.215 - 0.03 * t) *
        (1 + root * root * (0.75 + 0.4 * Math.sin(a * 5 + 0.6))) *
        (1 + 0.05 * Math.sin(a * 3 + t * 4))
      );
    },
    near ? 14 : low ? 5 : 6,
  );
  // the limbs: five going out and up, and the leader
  const limbs = [],
    C = new V3(0.05, 4.65, 0.03);
  for (let k = 0; k < 6; k++) {
    const lead = k === 5,
      a = k * 1.2566 + (R() - 0.5) * 0.5,
      out = lead ? 0.35 : 1.75 + R() * 0.5,
      up = lead ? 5.7 : 3.9 + R() * 0.95,
      e = new V3(fork.x + Math.cos(a) * out, up, fork.z + Math.sin(a) * out),
      b = new V3(
        fork.x + Math.cos(a + 0.35) * out * (lead ? 1 : 0.42),
        fork.y + (up - fork.y) * (lead ? 0.5 : 0.72),
        fork.z + Math.sin(a + 0.35) * out * (lead ? 1 : 0.42),
      ),
      r0 = lead ? 0.12 : 0.105 + R() * 0.035;
    const pts = bend(fork, b, e, near ? 9 : low ? 2 : 3);
    // (crooked: an oak's limbs never run straight)
    if (near)
      pts.forEach((p, i) => {
        if (i && i < 9) p.add(new V3((R() - 0.5) * 0.12, (R() - 0.5) * 0.1, (R() - 0.5) * 0.12));
      });
    tube(pts, (t) => r0 * (1 - 0.68 * t), near ? 8 : low ? 3 : 4);
    limbs.push(pts);
  }
  // a clump of leaves at the end of every branch: spread evenly over the crown, broader than it is tall, flat below
  const NC = low ? 24 : 30,
    v = new V3(),
    D = new V3(),
    S = new V3(),
    F = new V3(),
    nn = new V3();
  for (let k = 0; k < NC; k++) {
    const y = 1 - ((k + 0.5) / NC) * 1.42,
      sr = Math.sqrt(Math.max(0, 1 - y * y)),
      a = k * 2.39996 + (R() - 0.5) * 0.5,
      far = 0.8 + 0.26 * R(),
      cc = new V3(
        C.x + Math.cos(a) * sr * 2.75 * far,
        C.y + y * (y > 0 ? 1.95 : 1.5) * far,
        C.z + Math.sin(a) * sr * 2.75 * far,
      ),
      rr = 0.78 + 0.3 * R();
    // its branch, from the nearest limb
    let best = 1e9,
      from = null;
    for (const L of limbs)
      for (let i = Math.floor(L.length * 0.45); i < L.length; i++) {
        const d = L[i].distanceTo(cc) + (L[i].y > cc.y ? 0.5 : 0);
        if (d < best) {
          best = d;
          from = L[i];
        }
      }
    if (near) {
      const mid = from.clone().lerp(cc, 0.5);
      mid.y += 0.12 + 0.2 * R();
      mid.x += (R() - 0.5) * 0.35;
      mid.z += (R() - 0.5) * 0.35;
      tube(bend(from, mid, cc, 4), (t) => 0.036 * (1 - 0.7 * t), 5);
    }
    for (let i = 0; i < n; i++) {
      // out of the clump in every direction, more upward and outward than back in
      const th = R() * Math.PI * 2,
        cy = -0.55 + R() * 1.55,
        cr = Math.sqrt(Math.max(0, 1 - cy * cy));
      D.set(Math.cos(th) * cr, cy, Math.sin(th) * cr);
      v.copy(cc).sub(C).normalize();
      D.addScaledVector(v, 0.35).normalize();
      const L = rr * (near ? 0.95 + 0.35 * R() : (low ? 1.95 : 1.5) + 0.3 * R()),
        o = v.copy(cc).addScaledVector(D, rr * (near ? 0.12 + 0.3 * R() : -0.12)),
        ox = o.x,
        oy = o.y,
        oz = o.z;
      S.set(R() - 0.5, R() - 0.5, R() - 0.5).cross(D);
      if (S.lengthSq() < 1e-5) S.set(1, 0, 0).cross(D);
      S.normalize();
      F.crossVectors(D, S);
      const W = L * 0.5,
        b = leaf.p.length / 3;
      // (two halves folded a little along the twig: a flat card shows as a line edge on)
      for (const [s, h] of low
        ? [
            [-1, 0],
            [1, 0],
            [-1, 1],
            [1, 1],
          ]
        : [
            [-1, 0],
            [0, 0],
            [1, 0],
            [-1, 1],
            [0, 1],
            [1, 1],
          ]) {
        const fo = s && !low ? 0.24 * W : 0,
          px = ox + D.x * L * h + S.x * W * s + F.x * fo,
          py = oy + D.y * L * h + S.y * W * s + F.y * fo - h * h * 0.1 * L,
          pz = oz + D.z * L * h + S.z * W * s + F.z * fo;
        leaf.p.push(px, py, pz);
        leaf.u.push(0.5 + s * 0.5, h);
        // it is lit as the clump is, a round thing, not as a card; and the clump as part of the crown
        nn.set(px - cc.x, (py - cc.y) * 1.15 + 0.25, pz - cc.z).normalize();
        v.set(px - C.x, (py - C.y) * 1.3 + 0.4, pz - C.z).normalize();
        nn.multiplyScalar(0.75).addScaledVector(v, 0.6).normalize();
        leaf.n.push(nn.x, nn.y, nn.z);
        // deep in the clump, and low under the crown, it is dark
        const dep = Math.min(1, Math.hypot(px - cc.x, py - cc.y, pz - cc.z) / rr),
          cd = Math.min(1, Math.hypot((px - C.x) / 2.9, (py - C.y) / 2.1, (pz - C.z) / 2.9)),
          up = Math.min(1, Math.max(0, (py - 2.9) / 3.4)),
          kk = (0.28 + 0.5 * dep * dep + 0.22 * cd) * (0.62 + 0.5 * up) * (0.9 + 0.2 * R());
        leaf.c.push(kk, kk, kk * 0.9);
      }
      if (low) leaf.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      else leaf.i.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4);
    }
  }
  const geo = (o) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
    if (o.c) g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
    g.setIndex(o.i);
    return g;
  };
  return { wood: geo(wood), leaf: geo(leaf) };
}
/* near: +1 the near trees, drawn only within treR of the eye; -1 the far ones, only beyond it; 0 always.
   Leaves stir in the wind; lit by the sun from behind they glow */
function TREE_patch(m, near, leaves, depth, U) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U || TREE_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float treT, treR;\nuniform vec3 treEye;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 trO = modelMatrix * instanceMatrix[3];
${
  leaves
    ? `float trP = trO.x * 0.7 + trO.z * 0.9;
transformed += (vec3(sin(treT * 1.3 + trP), 0.0, cos(treT * 1.1 + trP)) * 0.035
  + vec3(sin(treT * 3.1 + position.x * 2.3 + position.y * 3.1), sin(treT * 2.7 + position.z * 2.9), cos(treT * 3.4 + position.z * 2.1)) * 0.022 * uv.y) * ${U ? 'min(1.5, length(position.xz) * 0.55)' : 'smoothstep(2.4, 5.0, position.y)'};`
    : ''
}
${near ? `if (distance(trO.xz, treEye.xz) ${near > 0 ? '>=' : '<'} treR) transformed = vec3(0.0, -50.0, 0.0);` : ''}`,
      );
    if (leaves && !depth)
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
        )
        .replace(
          '#include <lights_physical_fragment>',
          // (their gloss is broken up over thousands of leaves: no white sheen over the whole crown)
          '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.3; material.specularF90 = 0.04;',
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  // the sun through the leaves, seen from the shaded side
  float trB = pow(max(dot(-geometry.viewDir, directionalLights[0].direction), 0.0), 3.0) * 0.5 + max(-dot(normal, directionalLights[0].direction), 0.0) * 0.12;
  reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(0.42, 0.46, 0.12) * trB * ${U ? '0.35' : '1.0'};
}
#endif`,
        );
  };
  m.customProgramCacheKey = () => `tree${near}${leaves ? 'L' : ''}${depth ? 'd' : ''}${U ? 'p' : ''}`;
  return m;
}
const TREE = { sets: [], at: null };
/* put them up: list of {m: Matrix4, c: Color}, one for each tree */
function TREE_plant(list) {
  const low = SET.quality === 'low' || !renderer.capabilities.isWebGL2,
    med = SET.quality === 'medium',
    F = low ? TREE_grow(1973, 'low', 2) : TREE_grow(1973, 'far', med ? 3 : 4),
    fd = low ? 0 : -1; // (Low has no near ones, so the far ones are always drawn)
  const wm = (near) =>
      TREE_patch(
        new THREE.MeshStandardMaterial({
          map: TX.bark,
          bumpMap: near > 0 ? TX.bark : null,
          bumpScale: 0.03,
          roughness: 1,
        }),
        near,
        false,
      ),
    lm = (near) =>
      TREE_patch(
        new THREE.MeshStandardMaterial({
          map: TREE_sprig,
          color: 0xe6d6d2, // (a live oak is a dull, dark olive)
          vertexColors: true,
          roughness: 0.72,
          alphaTest: near > 0 ? 0.4 : 0.28,
          side: THREE.DoubleSide,
        }),
        near,
        true,
      ),
    dm = (near, leaves) =>
      TREE_patch(
        new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking,
          map: leaves ? TREE_sprig : null,
          alphaTest: leaves ? 0.35 : 0,
          side: THREE.DoubleSide,
        }),
        near,
        leaves,
        true,
      );
  const set = (g, mat, dep, n) => {
    const im = new THREE.InstancedMesh(g, mat, n);
    im.castShadow = true;
    im.customDepthMaterial = dep;
    return im;
  };
  const fw = set(F.wood, wm(fd), dm(fd, false), list.length),
    fl = set(F.leaf, lm(fd), dm(fd, true), list.length);
  list.forEach((t, k) => {
    fw.setMatrixAt(k, t.m);
    fl.setMatrixAt(k, t.m);
    fl.setColorAt(k, t.c);
  });
  W_split(fw);
  W_split(fl);
  if (low) return;
  const N = TREE_grow(1973, 'near', med ? 9 : 15);
  TREE_near(
    list.map((t) => ({ m: [t.m, t.m], c: t.c })),
    [
      [N.wood, wm(1), dm(1, false)],
      [N.leaf, lm(1), dm(1, true)],
    ],
    TREE_N[SET.quality] || 34,
    TREE_U.treR,
    [52, 36],
  );
}
// the near ones of a kind. list: {m: a matrix for each part, c: the last part's colour}, or its place, turn and size
// (x, y, z, r, sx, sy, sz) in place of m; parts: [shape, material, depth]
function TREE_near(list, parts, cap, R, reach) {
  cap = Math.min(cap, list.length);
  const ims = parts.map(([g, mat, dep], i) => {
    const im = new THREE.InstancedMesh(g, mat, cap);
    im.castShadow = !!dep;
    im.receiveShadow = true;
    if (dep) im.customDepthMaterial = dep;
    im.frustumCulled = false;
    im.count = 0;
    if (i === parts.length - 1 && list[0].c) im.setColorAt(0, list[0].c);
    WORLD.add(im);
    return im;
  });
  // (kept by squares of the map, so that looking for the near ones never goes through them all)
  const cells = new Map();
  for (const t of list) {
    if (t.m) {
      t.x = t.m[0].elements[12];
      t.z = t.m[0].elements[14];
    }
    const k = Math.floor(t.x / TREE_CELL) * 4096 + Math.floor(t.z / TREE_CELL),
      a = cells.get(k);
    if (a) a.push(t);
    else cells.set(k, [t]);
  }
  TREE.sets.push({ cells, ims, cap, R, reach });
}
/* a coconut palm close up. The crown: long fronds set round it at the golden angle, the young ones standing, the old
   ones arching over and hanging, each a rib with some seventy narrow leaflets, longest a third of the way out, that
   droop from it on both sides; a couple of dead brown ones under them, and the nuts */
function PALM_crown(nf, nl) {
  let sd = 6151;
  const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
    o = { p: [], n: [], u: [], c: [], i: [] },
    T = new V3(),
    U = new V3(),
    S = new V3(),
    P = new V3(),
    D = new V3(),
    n = new V3(),
    a = new V3(),
    b = new V3();
  const vert = (v, nn, u, c) => {
    o.p.push(v.x, v.y, v.z);
    o.n.push(nn.x, nn.y, nn.z);
    o.u.push(0.5, u);
    o.c.push(c[0], c[1], c[2]);
    return o.p.length / 3 - 1;
  };
  const frond = (az, e, droop, L, dead) => {
    const ca = Math.cos(az),
      sa = Math.sin(az),
      N = 12,
      pts = [];
    let r = 0.1,
      y = 0;
    for (let i = 0; i <= N; i++) {
      const th = e - droop * (i / N) ** 1.4;
      if (i) {
        r += (Math.cos(th) * L) / N;
        y += (Math.sin(th) * L) / N;
      }
      pts.push([r, y, th]);
    }
    const at = (t) => {
      const f = Math.min(N - 0.001, t * N),
        i = Math.floor(f),
        k = f - i,
        A = pts[i],
        B = pts[i + 1],
        th = A[2] + (B[2] - A[2]) * k;
      P.set((A[0] + (B[0] - A[0]) * k) * ca, A[1] + (B[1] - A[1]) * k, (A[0] + (B[0] - A[0]) * k) * sa);
      T.set(Math.cos(th) * ca, Math.sin(th), Math.cos(th) * sa);
      U.set(-Math.sin(th) * ca, Math.cos(th), -Math.sin(th) * sa);
      S.set(-sa, 0, ca);
    };
    // the rib: three-sided, thick at its foot
    const rc = dead ? [0.3, 0.19, 0.09] : [0.2, 0.21, 0.06];
    let last = null;
    for (let i = 0; i <= N; i++) {
      at(i / N);
      const w = 0.04 * (1 - i / N) ** 1.3 + 0.005,
        row = [
          vert(a.copy(P).addScaledVector(S, w), n.copy(S).addScaledVector(U, 0.6).normalize(), 0, rc),
          vert(
            a.copy(P).addScaledVector(S, -w),
            n.copy(S).multiplyScalar(-1).addScaledVector(U, 0.6).normalize(),
            0,
            rc,
          ),
          vert(a.copy(P).addScaledVector(U, -w * 1.1), n.copy(U).multiplyScalar(-1), 0, rc),
        ];
      if (last)
        for (let k = 0; k < 3; k++) {
          const m = (k + 1) % 3;
          o.i.push(last[k], row[k], last[m], last[m], row[k], row[m]);
        }
      last = row;
    }
    for (let i = 0; i < nl; i++)
      for (const s of [-1, 1]) {
        if (R() < (dead ? 0.35 : 0.03)) continue;
        const t = 0.13 + 0.86 * ((i + 0.3 + 0.4 * R()) / nl),
          len = (dead ? 0.62 : 0.98) * FROND_W(t) * (0.88 + 0.16 * R()) * (R() < 0.05 ? 0.6 : 1),
          w = (0.027 + 0.009 * R()) * (nl < 30 ? 1.5 : 1) * (dead ? 0.6 : 1),
          hang = (dead ? 0.9 : 0.36) + 0.3 * t + 0.16 * R();
        at(t);
        // out to the side and forward along the rib, rising a little from it, then bending under its own weight
        D.copy(S)
          .multiplyScalar(s * 0.83)
          .addScaledVector(T, 0.5 + 0.35 * t)
          .addScaledVector(U, 0.16)
          .normalize();
        a.copy(P).addScaledVector(D, len * 0.45);
        a.y -= hang * len * 0.14;
        b.copy(P).addScaledVector(D, len * 0.92);
        b.y -= hang * len * 0.62;
        n.copy(U)
          .addScaledVector(S, s * 0.35)
          .addScaledVector(D, 0.12)
          .normalize();
        const tn = 0.8 + 0.4 * R(),
          c0 = dead ? [0.2 * tn, 0.13 * tn, 0.065 * tn] : [0.045 * tn, 0.092 * tn, 0.02 * tn],
          c1 = dead ? [0.27 * tn, 0.18 * tn, 0.09 * tn] : [0.095 * tn, 0.145 * tn, 0.032 * tn],
          k0 = vert(P, n, 0.2, c0);
        T.multiplyScalar(w);
        const m1 = vert(U.copy(a).add(T), n, 0.6, c0),
          m2 = vert(U.copy(a).sub(T), n, 0.6, c0),
          tip = vert(b, n, 1, c1);
        o.i.push(k0, m1, m2, m1, tip, m2);
      }
  };
  for (let k = 0; k < nf; k++) {
    const age = k / (nf - 1);
    frond(
      k * 2.39996,
      1.32 - age * 1.55,
      0.42 + age * 1.42,
      3.2 + Math.min(1, age * 2.5) * 1.35 + Math.sin(k * 7.1) * 0.25,
      false,
    );
  }
  for (const az of [0.7, 3.4]) frond(az, -0.9, 0.55, 2.7, true);
  // the nuts, green and gold, hung in a ring close under the crown
  const add = (g, c) => {
    const base = o.p.length / 3,
      p = g.attributes.position,
      m = g.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      o.p.push(p.getX(k), p.getY(k), p.getZ(k));
      o.n.push(m.getX(k), m.getY(k), m.getZ(k));
      o.u.push(0.5, 0);
      o.c.push(...c);
    }
    for (let k = 0; k < g.index.count; k++) o.i.push(base + g.index.getX(k));
  };
  for (let k = 0; k < 9; k++) {
    const an = k * 0.698 + 0.2;
    add(
      new THREE.SphereGeometry(0.125, 8, 6)
        .scale(1, 1.2, 1)
        .translate(
          Math.cos(an) * (0.27 + 0.06 * (k % 2)),
          -0.3 - (k % 3) * 0.11,
          Math.sin(an) * (0.27 + 0.06 * (k % 2)),
        ),
      k % 3 ? [0.16, 0.24, 0.05] : [0.42, 0.26, 0.05],
    );
  }
  // the brown fibre the fronds' feet are wrapped in
  add(new THREE.CylinderGeometry(0.13, 0.17, 0.75, 9, 1).translate(0, -0.12, 0), [0.17, 0.115, 0.06]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
  g.setIndex(o.i);
  return g;
}
// its trunk: slender, swollen at the foot, a scar running round it where each old frond fell
function PALM_trunk() {
  const g = new THREE.CylinderGeometry(1, 1, 9, 12, 96, true),
    p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k) + 4.5,
      a = Math.atan2(p.getZ(k), p.getX(k)),
      f = ((y + 0.03 * Math.sin(a + y)) / (0.16 + 0.05 * Math.sin(y * 0.8))) % 1,
      r =
        (0.205 - 0.007 * y) *
        (1 + (y < 1.2 ? 0.75 * (1 - y / 1.2) ** 2 : 0)) *
        (1 + 0.075 * (f > 0.7 ? (f - 0.7) / 0.3 : 0)) *
        (1 + 0.03 * Math.sin(a * 5 + y * 3));
    p.setXYZ(k, Math.cos(a) * r + 0.02 * y * y, y, Math.sin(a) * r);
  }
  g.computeVertexNormals();
  return g;
}
/* trunks, fronds: the far palms, already placed (buildProps); the near ones stand in the same spots */
function PALM_plant(trunks, fronds, n) {
  const med = SET.quality === 'medium',
    list = [];
  for (let k = 0; k < n; k++) {
    const a = new THREE.Matrix4(),
      b = new THREE.Matrix4();
    trunks.getMatrixAt(k, a);
    fronds.getMatrixAt(k, b);
    list.push({ m: [a, b] });
  }
  const depth = (near, leaves) =>
    TREE_patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), near, leaves, true, PALM_U); // prettier-ignore
  TREE_near(
    list,
    [
      [
        PALM_trunk(),
        TREE_patch(new THREE.MeshStandardMaterial({ map: TX.palmBark, color: 0xc9bfb2, roughness: 1 }), 1, false, false, PALM_U), // prettier-ignore
        depth(1, false),
      ],
      [
        med ? PALM_crown(16, 26) : PALM_crown(25, 38),
        TREE_patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), 1, true, false, PALM_U), // prettier-ignore
        depth(1, true),
      ],
    ],
    med ? 16 : 32,
    PALM_U.treR,
    [55, 38],
  );
  // the far ones step aside for them (and are as light and thin of leaf as they are)
  fronds.material.color.setRGB(1.5, 1.42, 1.25);
  fronds.material.alphaTest = 0.52;
  TREE_patch(trunks.material, -1, false, false, PALM_U);
  TREE_patch(fronds.material, -1, true, false, PALM_U);
  TREE_patch(fronds.customDepthMaterial, -1, true, true, PALM_U);
  trunks.customDepthMaterial = depth(-1, false);
}
const TREE_CELL = 32,
  TREE_m4 = new THREE.Matrix4();
// those of a set within r of (x, z), nearest first
function TREE_round(s, x, z, r) {
  const out = [];
  for (let i = Math.floor((x - r) / TREE_CELL); i <= Math.floor((x + r) / TREE_CELL); i++)
    for (let j = Math.floor((z - r) / TREE_CELL); j <= Math.floor((z + r) / TREE_CELL); j++)
      for (const t of s.cells.get(i * 4096 + j) || [])
        if ((t.d = Math.hypot(t.x - x, t.z - z)) < r) out.push(t);
  return out.sort((a, b) => a.d - b.d);
}
function TREE_place(t) {
  const c = Math.cos(t.r),
    s = Math.sin(t.r);
  return TREE_m4.set(c * t.sx, 0, s * t.sz, t.x, 0, t.sy, 0, t.y, -s * t.sx, 0, c * t.sz, t.z, 0, 0, 0, 1);
}
// which trees are the near ones: the closest, as many as there is room for, looked over again every few metres
function TREE_update(dt) {
  TREE_U.treT.value = (TREE_U.treT.value + dt) % 3600;
  if (!TREE.sets.length) return;
  if (SET.quality === 'low') {
    // (turned down to Low since: the far ones everywhere)
    for (const s of TREE.sets) {
      s.R.value = 0;
      s.ims.forEach((im) => (im.count = 0));
    }
    TREE.at = null;
    return;
  }
  const x = camera.position.x,
    z = camera.position.z;
  TREE_U.treEye.value.copy(camera.position);
  if (TREE.at && Math.hypot(x - TREE.at.x, z - TREE.at.z) < 4) return;
  TREE.at = { x, z };
  for (const s of TREE.sets) {
    const far = s.reach[SET.quality === 'medium' ? 1 : 0],
      L = TREE_round(s, x, z, far + 10),
      n = Math.min(L.length, s.cap);
    // (the far ones step aside exactly as far out as the near ones reach, less the way walked before the next look)
    s.R.value = Math.min(far, L.length > n ? L[n].d - 6 : 99);
    s.ims.forEach((im, i) => {
      for (let k = 0; k < n; k++) {
        im.setMatrixAt(k, L[k].m ? L[k].m[i] : TREE_place(L[k]));
        if (im.instanceColor) im.setColorAt(k, L[k].c);
      }
      im.count = n;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
  }
}
