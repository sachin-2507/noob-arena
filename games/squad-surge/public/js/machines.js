// The two big machines missions turn on: the rescue transport on its landing place and the relays of the power grid.
// Built here from curves and turned shapes, each one mesh and a few moving parts, all in one kind of paint that knows
// panels, rivets, dirt and lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------------------------------- the paint
let paint = null;
/** aF = [roughness, metal, light it gives, how much it shows panels and rivets]; uv: metres along its skin. */
export function machineMaterial() {
  if (paint) return paint;
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    envMapIntensity: 1.2,
  });
  const U = { mHurt: { value: 0 } };
  m.userData.hurt = U.mHurt;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aF; varying vec4 vF; varying vec2 vM; varying vec3 vAt;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF; vM = uv; vAt = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying vec4 vF; varying vec2 vM; varying vec3 vAt; vec2 mTilt; float mRough;
float mh( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float mn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mh( i ), mh( i + vec2( 1, 0 ) ), f.x ), mix( mh( i + vec2( 0, 1 ) ), mh( i + vec2( 1, 1 ) ), f.x ), f.y ); }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
{
  vec2 s = vec2( 1.45, 0.92 ); vec2 q = vM / s; q.x += 0.37 * floor( q.y ); vec2 id = floor( q ); vec2 f = fract( q ) * s; float r = mh( id );
  // some panels are cut in two
  if ( r > 0.55 ) { float c = s.x * ( 0.35 + 0.3 * mh( id + 4.0 ) ); f.x = f.x < c ? f.x : f.x - c; s.x = f.x < c ? c : s.x - c; }
  vec2 e = min( f, s - f ); float ed = min( e.x, e.y ); float px = max( fwidth( vM.x ), fwidth( vM.y ) );
  float near = smoothstep( 0.02, 0.004, px ) * vF.w;
  float line = ( 1.0 - clamp( ( ed - 0.004 ) / max( px, 0.001 ) + 0.5, 0.0, 1.0 ) ) * vF.w * smoothstep( 0.05, 0.015, px );
  vec2 rv = vec2( e.x < e.y ? e.x - 0.03 : e.y - 0.03, fract( ( e.x < e.y ? f.y : f.x ) / 0.075 ) * 0.075 - 0.0375 );
  float riv = smoothstep( 0.0085, 0.0055, length( rv ) ) * near;
  float dirt = mn( vAt.xy * vec2( 3.0, 0.8 ) + vAt.z * 1.7 ) * 0.6 + mn( vAt.zy * vec2( 9.0, 2.2 ) ) * 0.4;
  float worn = smoothstep( 0.62, 0.8, mn( vM * 7.0 ) * 0.6 + mn( vM * 31.0 ) * 0.4 ) * smoothstep( 0.09, 0.0, ed ) * vF.w;
  diffuseColor.rgb *= ( 1.0 + ( r - 0.5 ) * 0.14 * vF.w ) * ( 0.74 + 0.42 * dirt );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.42, 0.41 ), worn * 0.7 );
  diffuseColor.rgb *= ( 1.0 - 0.72 * line ) * ( 1.0 - 0.25 * riv );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.02 ), mHurt * smoothstep( 0.45, 0.75, mn( vM * 1.3 ) * 0.7 + dirt * 0.3 ) * step( vF.z, 0.01 ) );
  mTilt = ( e.x < e.y ? vec2( f.x < s.x * 0.5 ? 1.0 : - 1.0, 0.0 ) : vec2( 0.0, f.y < s.y * 0.5 ? 1.0 : - 1.0 ) ) * smoothstep( 0.014, 0.004, ed ) * 0.35 * near + rv * riv * 60.0;
  mRough = vF.x * ( 0.85 + 0.35 * dirt ) + worn * 0.1;
}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( mRough, 0.04, 1.0 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vF.y;')
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 mT = dFdx( - vViewPosition ), mB = dFdy( - vViewPosition ); vec2 mU = dFdx( vM ), mW = dFdy( vM ); float mD = mU.x * mW.y - mU.y * mW.x;
if ( abs( mD ) > 1e-9 ) { vec3 tu = ( mT * mW.y - mB * mU.y ) / mD, tv = ( mB * mU.x - mT * mW.x ) / mD; normal = normalize( normal - normalize( tu + 1e-6 ) * mTilt.x - normalize( tv + 1e-6 ) * mTilt.y ); }`,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor * vF.z * vF.z * 6.0;')
      .replace('uniform vec3 emissive;', 'uniform vec3 emissive; uniform float mHurt;');
  };
  m.customProgramCacheKey = () => 'ss-machine';
  return (paint = m);
}

// ------------------------------------------------------------------------------------------- shapes
/** Collects parts into one mesh. o: {c: colour, r: roughness, m: metal, g: light, p: panels, uv: metres for one round of uv}. */
function maker() {
  const list = [];
  const add = (geo, { c = 0x808488, r = 0.5, m = 0.4, g = 0, p = 0, uv = [1, 1], at } = {}) => {
    const q = geo.index ? geo.toNonIndexed() : geo.clone();
    if (at) q.applyMatrix4(at);
    const n = q.attributes.position.count;
    const col = new THREE.Color(c);
    const C = new Float32Array(n * 3);
    const F = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      col.toArray(C, i * 3);
      F.set([r, m, g, p], i * 4);
    }
    const U = new Float32Array(n * 2);
    const u0 = q.attributes.uv;
    if (u0) for (let i = 0; i < n; i++) U.set([u0.getX(i) * uv[0], u0.getY(i) * uv[1]], i * 2);
    const out = new THREE.BufferGeometry();
    out.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(Float32Array.from(q.attributes.position.array), 3),
    );
    out.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(Float32Array.from(q.attributes.normal.array), 3),
    );
    out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    out.setAttribute('color', new THREE.BufferAttribute(C, 3));
    out.setAttribute('aF', new THREE.BufferAttribute(F, 4));
    list.push(out);
  };
  const mesh = (shadow = true) => {
    const o = new THREE.Mesh(mergeGeometries(list), machineMaterial());
    o.castShadow = o.receiveShadow = shadow;
    return o;
  };
  const box = (w, h, d, x, y, z, o = {}) => {
    const rad = Math.min(w, h, d) * 0.18;
    const s = new THREE.Shape();
    const [a, b] = [w / 2 - rad, h / 2 - rad];
    s.moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).lineTo(-a, -b);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: d - rad * 2,
      bevelEnabled: true,
      bevelSize: rad,
      bevelThickness: rad,
      bevelSegments: 2,
    }).translate(0, 0, -d / 2 + rad);
    if (o.turn) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.turn)));
    add(geo.translate(x, y, z), o);
  };
  /** A round bar between two points. */
  const bar = (a, b, r, o = {}, r2 = r, n = 10) => {
    const l = a.distanceTo(b);
    const geo = new THREE.CylinderGeometry(r2, r, l, n);
    geo.applyMatrix4(
      new THREE.Matrix4().compose(
        a.clone().lerp(b, 0.5),
        new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()),
        V(1, 1, 1),
      ),
    );
    add(geo, { uv: [r * 6.3, l], ...o });
  };
  const pipe = (pts, r, o = {}, n = 24) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 8), o);
  /** Turned on a lathe, from the foot up: [[radius, height], …]. Corners stay sharp where a point is given twice. */
  const turn = (prof, o = {}, n = 28) => {
    let len = 0;
    for (let i = 1; i < prof.length; i++)
      len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]);
    add(
      new THREE.LatheGeometry(
        prof.map(([r, y]) => new THREE.Vector2(r, y)),
        n,
      ),
      { uv: [Math.max(...prof.map((p) => p[0])) * 6.28, len], ...o },
    );
  };
  return { add, mesh, box, bar, pipe, turn, list };
}

/**
 * A skin over cross sections. S: [{z, w, y0, y1, e}] (half its width, foot, top, how square), N points round, counted from
 * the +x side over the top. take(i, k): whether to make the piece between sections i, i+1 and points k, k+1.
 */
function skin(S, N, take = () => true, { grow = 0, inside = false, unit = false } = {}) {
  const P = S.map((s) => {
    const ring = [];
    for (let k = 0; k <= N; k++) {
      const a = (k / N) * Math.PI * 2;
      const c = Math.cos(a);
      const d = Math.sin(a);
      const e = 2 / (s.e || 2.4);
      const [cy, h] = [(s.y0 + s.y1) / 2, (s.y1 - s.y0) / 2 + grow];
      ring.push(
        V((s.w + grow) * Math.sign(c) * Math.abs(c) ** e, cy + h * Math.sign(d) * Math.abs(d) ** e, s.z),
      );
    }
    return ring;
  });
  const normal = (i, k) => {
    const du = P[i][(k + 1) % N].clone().sub(P[i][(k + N - 1) % N]);
    const dv = P[Math.min(i + 1, S.length - 1)][k].clone().sub(P[Math.max(i - 1, 0)][k]);
    return du
      .cross(dv)
      .normalize()
      .multiplyScalar(inside ? -1 : 1);
  };
  const G = S.map((_, i) => Array.from({ length: N + 1 }, (_, k) => normal(i, k % N)));
  const [pos, nor, uv] = [[], [], []];
  const along = [0];
  const round = P.map((ring) => {
    const o = [0];
    for (let k = 1; k <= N; k++) o.push(o[k - 1] + ring[k].distanceTo(ring[k - 1]));
    return o;
  });
  for (let i = 1; i < S.length; i++) along.push(along[i - 1] + Math.abs(S[i].z - S[i - 1].z));
  let box = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < S.length - 1; i++)
    for (let k = 0; k < N; k++)
      if (take(i, k))
        box = [Math.min(box[0], i), Math.max(box[1], i + 1), Math.min(box[2], k), Math.max(box[3], k + 1)];
  for (let i = 0; i < S.length - 1; i++)
    for (let k = 0; k < N; k++) {
      if (!take(i, k)) continue;
      const q = [
        [i, k],
        [i, k + 1],
        [i + 1, k + 1],
        [i, k],
        [i + 1, k + 1],
        [i + 1, k],
      ];
      if (inside) q.reverse();
      for (const [a, b] of q) {
        pos.push(...P[a][b].toArray());
        nor.push(...G[a][b].toArray());
        if (unit)
          uv.push(
            (along[a] - along[box[0]]) / (along[box[1]] - along[box[0]]),
            (b - box[2]) / (box[3] - box[2]),
          );
        else uv.push(along[a], round[a][b]);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.userData.points = P;
  return g;
}

/** A wing: [{x, y, z (its nose), c (depth), t (thickness)}], along x; standing: along y instead. */
function wing(S, standing) {
  const prof = [];
  const n = 9;
  const half = (u) =>
    5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
  for (let i = 0; i <= n; i++) prof.push([1 - (i / n) ** 0.7, 1]);
  for (let i = 1; i <= n; i++) prof.push([(i / n) ** 1.4, -1]);
  const [pos, uv] = [[], []];
  const at = (s, [u, side]) => {
    const h = half(u) * s.t * side * (side > 0 ? 1.15 : 0.85);
    return standing ? V(s.x + h, s.y, s.z + u * s.c) : V(s.x, s.y + h, s.z + u * s.c);
  };
  for (let i = 0; i < S.length - 1; i++)
    for (let k = 0; k < prof.length - 1; k++) {
      const [a, b, c, d] = [
        at(S[i], prof[k]),
        at(S[i], prof[k + 1]),
        at(S[i + 1], prof[k + 1]),
        at(S[i + 1], prof[k]),
      ];
      const run = (s) => (standing ? s.y : s.x);
      const ua = [run(S[i]), prof[k][0] * S[i].c + (prof[k][1] > 0 ? 0 : 9)];
      const ub = [run(S[i]), prof[k + 1][0] * S[i].c + (prof[k + 1][1] > 0 ? 0 : 9)];
      const uc = [run(S[i + 1]), prof[k + 1][0] * S[i + 1].c + (prof[k + 1][1] > 0 ? 0 : 9)];
      const ud = [run(S[i + 1]), prof[k][0] * S[i + 1].c + (prof[k][1] > 0 ? 0 : 9)];
      for (const [p, t] of standing
        ? [
            [a, ua],
            [c, uc],
            [b, ub],
            [a, ua],
            [d, ud],
            [c, uc],
          ]
        : [
            [a, ua],
            [b, ub],
            [c, uc],
            [a, ua],
            [c, uc],
            [d, ud],
          ]) {
        pos.push(...p.toArray());
        uv.push(...t);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // smooth over the nose: points at one place share their direction
  g.computeVertexNormals();
  const [p, nn] = [g.attributes.position, g.attributes.normal];
  const sum = new Map();
  const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i)) || sum.set(key(i), V(0, 0, 0)).get(key(i));
    v.x += nn.getX(i);
    v.y += nn.getY(i);
    v.z += nn.getZ(i);
  }
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i)).clone().normalize();
    nn.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

const picture = (w, h, draw) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
/** Lettering is worn like the paint under it. */
function wear(g, w, h, n = 260) {
  g.globalCompositeOperation = 'destination-out';
  let s = 99;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.2 + R() * 0.7;
    g.beginPath();
    g.ellipse(R() * w, R() * h, 1 + R() * 7, 0.6 + R() * 1.6, R() * 0.5, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------------------------------------- the rescue transport
/** Nose towards -z, its ramp down behind; 20 m from fan to fan. */
export function buildTransport() {
  const root = new THREE.Group();
  const B = maker();
  const WHITE = 0xc9cbc8;
  const GREY = 0x6d7276;
  const DARK = 0x1d2023;
  const S = [
    { z: -8.75, w: 0.12, y0: 2.72, y1: 2.9, e: 2 },
    { z: -8.6, w: 0.52, y0: 2.45, y1: 3.12, e: 2 },
    { z: -8.2, w: 0.98, y0: 2.2, y1: 3.38, e: 2.1 },
    { z: -7.5, w: 1.4, y0: 2.0, y1: 3.66, e: 2.2 },
    { z: -6.9, w: 1.66, y0: 1.9, y1: 4.12, e: 2.3 },
    { z: -6.2, w: 1.86, y0: 1.8, y1: 4.66, e: 2.4 },
    { z: -5.4, w: 2.02, y0: 1.74, y1: 5.06, e: 2.7 },
    { z: -4.6, w: 2.12, y0: 1.68, y1: 5.26, e: 3 },
    { z: -3.5, w: 2.2, y0: 1.65, y1: 5.35, e: 3.4 },
    { z: -1.7, w: 2.2, y0: 1.65, y1: 5.35, e: 3.4 },
    { z: 0.2, w: 2.2, y0: 1.65, y1: 5.35, e: 3.4 },
    { z: 2.0, w: 2.2, y0: 1.65, y1: 5.35, e: 3.4 },
    { z: 3.4, w: 2.2, y0: 1.65, y1: 5.35, e: 3.4 },
    { z: 4.4, w: 2.16, y0: 2.0, y1: 5.35, e: 3.3 },
    { z: 5.6, w: 2.02, y0: 2.72, y1: 5.34, e: 3 },
    { z: 6.9, w: 1.74, y0: 3.4, y1: 5.3, e: 2.7 },
    { z: 8.2, w: 1.3, y0: 3.95, y1: 5.22, e: 2.4 },
    { z: 9.6, w: 0.74, y0: 4.36, y1: 5.1, e: 2.1 },
    { z: 10.3, w: 0.2, y0: 4.6, y1: 4.9, e: 2 },
  ];
  const N = 48;
  const door = (i, k) => i === 8 && (k >= 44 || k < 7); // the open door on its right side
  const hatch = (i, k) => i >= 12 && i < 15 && k >= 29 && k < 43; // where the ramp was
  const pane = (i, k) =>
    (i >= 3 && i < 6 && k >= 5 && k < 19) || (i === 6 && ((k >= 4 && k < 9) || (k >= 15 && k < 20)));
  const hole = (i, k) => door(i, k) || hatch(i, k);
  const belly = (i, k) => k >= 28 && k < 44;
  B.add(
    skin(S, N, (i, k) => !hole(i, k) && !pane(i, k) && !belly(i, k)),
    { c: WHITE, r: 0.42, m: 0.25, p: 1 },
  );
  B.add(
    skin(S, N, (i, k) => !hole(i, k) && belly(i, k)),
    { c: 0x3b4045, r: 0.55, m: 0.3, p: 1 },
  );
  B.add(skin(S, N, pane), { c: 0x10161b, r: 0.05, m: 0.75 });
  // the frames between the panes
  const P = skin(S, N, () => false).userData.points;
  for (const k of [5, 9, 12, 15, 19])
    B.pipe(
      [3, 4, 5, 6].map((i) => P[i][k].clone()),
      0.035,
      { c: DARK, r: 0.5 },
      14,
    );
  for (const [i, a, b] of [
    [3, 5, 19],
    [6, 5, 19],
  ])
    B.pipe(
      Array.from({ length: b - a + 1 }, (_, j) => P[i][a + j].clone()),
      0.04,
      { c: DARK, r: 0.5 },
      30,
    );
  // inside: a quilted hold, benches, strips of light
  B.add(
    skin(S, N, (i, k) => i >= 6 && i < 15 && !hole(i, k), { grow: -0.12, inside: true }),
    { c: 0x6a6f70, r: 0.9, m: 0, p: 0.5, g: 0.1 },
  );
  B.box(3.5, 0.08, 7.6, 0, 1.96, -0.7, { c: 0x34383b, r: 0.7, m: 0.4 });
  {
    const wall = new THREE.Shape(P[7].map((q) => new THREE.Vector2(q.x * 0.97, 3.47 + (q.y - 3.47) * 0.97)));
    B.add(new THREE.ShapeGeometry(wall).translate(0, 0, -4.55), { c: 0x4a4e50, r: 0.8 });
  }
  for (const s of [-1, 1]) {
    B.box(0.5, 0.09, 5.2, s * 1.72, 2.42, 0.9, { c: 0x9a3a1a, r: 0.85, m: 0 });
    B.box(0.08, 0.62, 5.2, s * 1.94, 2.85, 0.9, { c: 0x9a3a1a, r: 0.85, m: 0 });
    B.box(0.09, 0.05, 7.4, s * 0.9, 5.17, 0, { c: 0xffe8c8, g: 0.85, r: 0.4 });
  }
  // door frame, a step, and the door slid back along the hull
  const rim = [44, 45, 46, 47, 0, 1, 2, 3, 4, 5, 6, 7];
  for (const i of [8, 9])
    B.pipe(
      rim.map((k) => P[i][k].clone()),
      0.05,
      { c: 0xd8641c, r: 0.5, m: 0.2 },
      24,
    );
  B.add(
    skin(S, N, (i, k) => i === 9 && (k >= 44 || k < 7), { grow: 0.09 }),
    { c: WHITE, r: 0.42, m: 0.25, p: 1 },
  );
  B.box(0.4, 0.06, 1.5, 2.42, 1.62, -2.6, { c: DARK, r: 0.7 });
  // sponsons with the gear in them
  for (const s of [-1, 1]) {
    B.add(
      skin(
        [
          { z: -1.6, w: 0.05, y0: 2.0, y1: 2.12, e: 2 },
          { z: -1.2, w: 0.36, y0: 1.72, y1: 2.42, e: 2.2 },
          { z: 0, w: 0.52, y0: 1.5, y1: 2.6, e: 2.6 },
          { z: 3, w: 0.52, y0: 1.5, y1: 2.6, e: 2.6 },
          { z: 4.4, w: 0.34, y0: 1.7, y1: 2.45, e: 2.2 },
          { z: 5.2, w: 0.04, y0: 1.98, y1: 2.1, e: 2 },
        ],
        24,
      ).translate(s * 2.32, 0, 0),
      { c: 0x3b4045, r: 0.5, m: 0.3, p: 1 },
    );
    for (const z of [0.6, 2.4]) {
      B.bar(V(s * 2.3, 1.6, z), V(s * 2.36, 0.12, z), 0.085, { c: 0xb8bcbf, r: 0.25, m: 0.9 });
      B.bar(V(s * 2.3, 1.55, z - 0.5), V(s * 2.36, 0.4, z), 0.05, { c: GREY });
      B.turn(
        [
          [0.12, -0.15],
          [0.3, -0.15],
          [0.42, -0.12],
          [0.47, -0.05],
          [0.47, 0.05],
          [0.42, 0.12],
          [0.3, 0.15],
          [0.12, 0.15],
        ],
        {
          c: 0x17181a,
          r: 0.95,
          m: 0,
          at: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 2.36, 0.07, z),
        },
        24,
      );
      B.turn(
        [
          [0, -0.16],
          [0.2, -0.16],
          [0.24, -0.1],
          [0.24, 0.1],
          [0.2, 0.16],
          [0, 0.16],
        ],
        {
          c: 0x9a9ea2,
          r: 0.4,
          m: 0.7,
          at: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 2.36, 0.07, z),
        },
        16,
      );
    }
    B.turn(
      [
        [0.1, -0.1],
        [0.27, -0.1],
        [0.36, -0.05],
        [0.36, 0.05],
        [0.27, 0.1],
        [0.1, 0.1],
      ],
      {
        c: 0x17181a,
        r: 0.95,
        m: 0,
        at: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 0.22, -0.04, -6),
      },
      22,
    );
  }
  B.bar(V(0, 1.9, -5.8), V(0, 0, -6), 0.08, { c: 0xb8bcbf, r: 0.25, m: 0.9 });
  B.bar(V(-0.24, -0.04, -6), V(0.24, -0.04, -6), 0.05, { c: GREY });
  // the wing over the hull, its fairing, and the fans at its ends
  B.add(
    wing([
      { x: 7.6, y: 5.5, z: -0.55, c: 2.5, t: 0.36 },
      { x: 2.4, y: 5.42, z: -1.05, c: 3.3, t: 0.52 },
      { x: -2.4, y: 5.42, z: -1.05, c: 3.3, t: 0.52 },
      { x: -7.6, y: 5.5, z: -0.55, c: 2.5, t: 0.36 },
    ]),
    { c: WHITE, r: 0.42, m: 0.25, p: 1 },
  );
  B.add(
    skin(
      [
        { z: -2.6, w: 0.1, y0: 5.3, y1: 5.4, e: 2 },
        { z: -1.6, w: 0.9, y0: 5.1, y1: 5.72, e: 2.2 },
        { z: 0.4, w: 1.15, y0: 5.1, y1: 5.86, e: 2.4 },
        { z: 2.6, w: 0.85, y0: 5.1, y1: 5.7, e: 2.2 },
        { z: 4.4, w: 0.1, y0: 5.25, y1: 5.38, e: 2 },
      ],
      24,
    ),
    { c: WHITE, r: 0.42, m: 0.25, p: 1 },
  );
  for (const s of [-1, 1]) {
    B.box(0.42, 0.26, 0.9, s * 0.62, 5.72, -1.75, { c: DARK, r: 0.8 }); // intakes
    const at = new THREE.Matrix4().setPosition(s * 9, 5.35, 0.5);
    B.turn(
      [
        [1.62, -0.72],
        [1.72, -0.75],
        [1.86, -0.6],
        [1.93, 0],
        [1.88, 0.5],
        [1.76, 0.68],
        [1.62, 0.6],
        [1.55, 0.35],
        [1.55, -0.5],
        [1.62, -0.72],
      ],
      { c: WHITE, r: 0.4, m: 0.25, p: 1, at },
      48,
    );
    B.turn(
      [
        [1.545, 0.3],
        [1.545, -0.2],
      ],
      { c: 0x24282b, r: 0.6, m: 0.4, at },
      48,
    );
    B.turn(
      [
        [1.54, -0.42],
        [1.5, -0.45],
        [1.5, -0.5],
        [1.54, -0.53],
      ],
      { c: 0x9fdcff, g: 0.62, r: 0.4, at },
      48,
    );
    B.turn(
      [
        [0, 0.62],
        [0.16, 0.56],
        [0.3, 0.34],
        [0.34, 0.1],
        [0.34, -0.5],
        [0.2, -0.85],
        [0, -0.95],
      ].reverse(),
      { c: GREY, r: 0.4, m: 0.6, at },
      20,
    );
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      B.box(1.35, 0.42, 0.06, s * 9 + Math.cos(a) * 0.92, 5.0, 0.5 + Math.sin(a) * 0.92, {
        c: GREY,
        r: 0.45,
        m: 0.5,
        turn: [0, -a, 0],
      });
    }
    // tail: two fins on the tailplane's ends
    B.add(
      wing(
        [
          { x: s * 3.5, y: 5.1, z: 8.5, c: 1.7, t: 0.12 },
          { x: s * 3.5, y: 6.5, z: 8.3, c: 2.0, t: 0.18 },
          { x: s * 3.5, y: 7.9, z: 9.1, c: 1.2, t: 0.1 },
        ],
        true,
      ),
      { c: 0xd8641c, r: 0.42, m: 0.2, p: 1 },
    );
  }
  B.add(
    wing([
      { x: 3.5, y: 6.1, z: 8.5, c: 1.6, t: 0.16 },
      { x: 0, y: 6.05, z: 8.2, c: 1.9, t: 0.2 },
      { x: -3.5, y: 6.1, z: 8.5, c: 1.6, t: 0.16 },
    ]),
    { c: WHITE, r: 0.42, m: 0.25, p: 1 },
  );
  B.add(
    wing(
      [
        { x: 0, y: 5.0, z: 7.4, c: 2.6, t: 0.3 },
        { x: 0, y: 6.1, z: 8.15, c: 1.9, t: 0.24 },
      ],
      true,
    ),
    { c: WHITE, r: 0.42, m: 0.25, p: 1 },
  );
  // the ramp, let down, with treads and its two rams
  const slope = 0.36;
  B.box(3.0, 0.13, 4.6, 0, 1.0, 5.55, { c: 0x4a5054, r: 0.65, m: 0.5, turn: [slope, 0, 0] });
  for (let i = 0; i < 13; i++) {
    const d = -2.1 + i * 0.35;
    B.box(2.7, 0.04, 0.06, 0, 1.0 - Math.sin(slope) * d + 0.085, 5.55 + Math.cos(slope) * d, {
      c: i % 2 ? 0x8a8e90 : 0xd6a41e,
      r: 0.6,
      m: 0.4,
      turn: [slope, 0, 0],
    });
  }
  for (const s of [-1, 1]) {
    B.bar(V(s * 1.62, 3.3, 5.9), V(s * 1.46, 1.15, 5.5), 0.045, { c: 0xc8ccce, r: 0.2, m: 1 });
    B.bar(V(s * 1.62, 3.3, 5.9), V(s * 1.55, 2.3, 5.7), 0.08, { c: GREY });
  }
  // small things: aerials, a camera ball under the nose, lamps
  B.box(0.04, 0.5, 0.3, 0, 5.55, -4, { c: DARK });
  B.box(0.04, 0.4, 0.26, 0.5, 5.5, 3.4, { c: DARK });
  B.add(new THREE.SphereGeometry(0.3, 18, 12).translate(0, 1.98, -7.4), { c: 0x141618, r: 0.15, m: 0.6 });
  B.add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 14).rotateX(Math.PI / 2).translate(0, 1.95, -7.7), {
    c: 0x223a4a,
    r: 0.04,
    m: 0.9,
  });
  for (const s of [-1, 1])
    B.add(new THREE.SphereGeometry(0.13, 12, 8).scale(1, 1, 0.5).translate(s * 0.62, 2.5, -8.42), {
      c: 0xfff2dc,
      g: 1,
    });
  const body = B.mesh();
  root.add(body);

  // the name on both sides and the tail
  const decal = (geo, map) => {
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        roughness: 0.5,
        metalness: 0.1,
      }),
    );
    m.receiveShadow = true;
    root.add(m);
  };
  const strip = (s) => {
    const [pos, nor, uv] = [[], [], []];
    const ks = s > 0 ? [-3, -2, -1, 0, 1, 2, 3, 4, 5] : [27, 26, 25, 24, 23, 22, 21, 20, 19];
    const at = (i, k) => {
      const p = P[i][(k + N) % N].clone();
      p.x += s * 0.014;
      return p;
    };
    for (let i = 10; i < 13; i++)
      for (let j = 0; j < ks.length - 1; j++) {
        const q = [
          [i, j],
          [i, j + 1],
          [i + 1, j + 1],
          [i, j],
          [i + 1, j + 1],
          [i + 1, j],
        ];
        if (s < 0) q.reverse();
        for (const [a, b] of q) {
          pos.push(...at(a, ks[b]).toArray());
          nor.push(s, 0, 0);
          const u = (S[a].z - S[10].z) / (S[13].z - S[10].z);
          uv.push(s > 0 ? 1 - u : u, b / (ks.length - 1));
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  };
  const name = picture(1024, 512, (g, w, h) => {
    g.fillStyle = '#d8641c';
    g.fillRect(0, 330, w, 58);
    g.fillRect(0, 398, w, 12);
    g.fillStyle = '#20262b';
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = '800 170px Arial, sans-serif';
    g.fillText('RESCUE', w * 0.5, 212, w * 0.86);
    g.font = '700 44px Arial, sans-serif';
    g.fillText('CITY AIR AMBULANCE   SS-07', w * 0.5, 82, w * 0.86);
    wear(g, w, h);
  });
  decal(strip(1), name);
  decal(strip(-1), name);

  // the fans' blades
  const fans = [-1, 1].map((s) => {
    const F = maker();
    for (let i = 0; i < 6; i++) {
      const b = new THREE.BoxGeometry(1.2, 0.035, 0.26, 6, 1, 1).translate(0.92, 0, 0);
      const p = b.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)];
        const a = 0.75 - 0.42 * (x / 1.5);
        const w = 1.15 - 0.3 * (x / 1.5);
        p.setXYZ(k, x, y * Math.cos(a) + z * w * Math.sin(a), z * w * Math.cos(a) - y * Math.sin(a));
      }
      b.computeVertexNormals();
      F.add(b, { c: 0x202427, r: 0.4, m: 0.4, at: new THREE.Matrix4().makeRotationY((i * Math.PI) / 3) });
    }
    const m = F.mesh(false);
    m.position.set(s * 9, 5.4, 0.5);
    m.rotation.y = s;
    root.add(m);
    return m;
  });
  return { root, fans };
}

// ------------------------------------------------------------------------------------------- a relay of the grid
/** A mast 13 m high: a column of plasma in glass, held by coils, fed from cabinets at its foot. */
export function buildRelay() {
  const root = new THREE.Group();
  const B = maker();
  const STEEL = 0x767c81;
  const DARK = 0x24282c;
  const COPPER = 0xb5622e;
  const PALE = 0xd9d4c6;
  // the plinth, with warning stripes round its foot
  B.turn(
    [
      [0, 1.0],
      [2.35, 1.0],
      [2.5, 0.92],
      [2.5, 0.92],
      [2.62, 0.55],
      [2.62, 0.55],
      [2.95, 0.42],
      [2.95, 0.42],
      [3.0, 0],
    ].reverse(),
    { c: 0x7f7c74, r: 0.9, m: 0, p: 0.35 },
    8,
  );
  for (let i = 0; i < 40; i++) {
    const g = new THREE.LatheGeometry(
      [new THREE.Vector2(2.63, 0.56), new THREE.Vector2(2.515, 0.9)],
      1,
      (Math.floor(i / 5) * Math.PI) / 4 + ((i % 5) * Math.PI) / 20,
      Math.PI / 20,
    );
    // (the plinth has eight flat sides: the stripes lie flat on them)
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const [x, z] = [p.getX(k), p.getZ(k)];
      const a = Math.atan2(x, z);
      const m = (Math.floor(a / (Math.PI / 4) + 1e-4) + 0.5) * (Math.PI / 4);
      const f = Math.cos(Math.PI / 8) / Math.max(0.5, Math.cos(a - m));
      p.setX(k, x * f);
      p.setZ(k, z * f);
    }
    g.computeVertexNormals();
    B.add(g, { c: i % 2 ? 0xd6a41e : 0x17181a, r: 0.6, m: 0.1 });
  }
  // feet of the column and of the head
  const collar = (y, up) => {
    const f = (r, h) => [r, y + h * up];
    B.turn(
      [
        f(1.35, 0),
        f(1.35, 0.3),
        f(1.35, 0.3),
        f(1.15, 0.36),
        f(1.02, 0.9),
        f(1.02, 0.9),
        f(0.8, 1.0),
        f(0.74, 1.35),
        f(0.62, 1.35),
      ].sort((a, b) => a[1] - b[1]),
      { c: STEEL, r: 0.35, m: 0.8, p: 0.6 },
      32,
    );
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      B.add(
        new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6).translate(
          Math.cos(a) * 1.24,
          y + 0.33 * up,
          Math.sin(a) * 1.24,
        ),
        { c: 0xb8bcc0, r: 0.3, m: 0.9 },
      );
    }
  };
  collar(1.0, 1);
  collar(11.6, -1);
  // four legs of lattice, leaning in
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dir = V(Math.cos(a), 0, Math.sin(a));
    const tan = V(-Math.sin(a), 0, Math.cos(a));
    const at = (y, o) =>
      dir
        .clone()
        .multiplyScalar(2.15 - (y / 12) * 0.62)
        .addScaledVector(tan, o)
        .setY(y);
    for (const o of [-0.2, 0.2]) {
      const [p, q] = [at(0.95, o), at(11.7, o)];
      B.bar(p, q, 0.075, { c: STEEL, r: 0.45, m: 0.7 }, 0.06, 6);
    }
    for (let k = 0; k < 11; k++) {
      const y = 1.4 + k * 0.92;
      B.bar(
        at(y, k % 2 ? -0.2 : 0.2),
        at(y + 0.92, k % 2 ? 0.2 : -0.2),
        0.028,
        { c: STEEL, r: 0.5, m: 0.6 },
        0.028,
        5,
      );
      B.bar(at(y, -0.2), at(y, 0.2), 0.024, { c: STEEL, r: 0.5, m: 0.6 }, 0.024, 5);
    }
    // a lamp down each leg
    B.add(new THREE.BoxGeometry(0.05, 1.1, 0.05).translate(...at(3.4, 0).toArray()), { c: 0xbfeeff, g: 0.7 });
    // a cabinet between two legs: fins, a door, small lamps, thick cables up to the collar
    const b = a + Math.PI / 4;
    const [cx, cz] = [Math.cos(b), Math.sin(b)];
    const turn = [0, Math.PI / 2 - b, 0];
    const M = new THREE.Matrix4().makeRotationY(Math.PI / 2 - b).setPosition(cx * 1.95, 0, cz * 1.95);
    const put = (w, h, d, x, y, z, o) => B.box(w, h, d, x, y, z, { ...o, at: M, turn: o.tilt });
    put(1.15, 1.5, 0.62, 0, 1.76, 0, { c: i % 2 ? 0x59636a : 0x6b6f6a, r: 0.55, m: 0.3, p: 0.4 });
    for (let k = 0; k < 9; k++)
      put(0.05, 1.1, 0.13, -0.42 + k * 0.105, 1.8, 0.36, { c: DARK, r: 0.5, m: 0.6 });
    put(1.22, 0.1, 0.72, 0, 2.55, 0, { c: DARK, r: 0.5, m: 0.5 });
    for (let k = 0; k < 3; k++)
      put(0.06, 0.06, 0.03, -0.42 + k * 0.12, 2.4, 0.32, { c: [0x40ff90, 0x40ff90, 0xffb020][k], g: 0.8 });
    B.pipe(
      [
        V(cx * 1.75, 2.6, cz * 1.75),
        V(cx * 1.7, 3.1, cz * 1.7),
        V(cx * 1.2, 3.0, cz * 1.2),
        V(cx * 0.95, 2.3, cz * 0.95),
      ],
      0.07,
      { c: 0x141517, r: 0.7, m: 0 },
      18,
    );
    // insulators: brown glazed discs, one over the other, carrying the head's cables
    const ix = Math.cos(a) * 1.0;
    const iz = Math.sin(a) * 1.0;
    const disc = [];
    for (let k = 0; k < 7; k++)
      disc.push([0.09, 9.1 + k * 0.2], [0.22, 9.12 + k * 0.2], [0.24, 9.16 + k * 0.2], [0.1, 9.24 + k * 0.2]);
    B.turn(disc, { c: 0x5a2c1a, r: 0.14, m: 0.1, at: new THREE.Matrix4().setPosition(ix, 0, iz) }, 18);
    B.pipe(
      [
        V(ix, 9.1, iz),
        V(ix * 1.5, 8.2, iz * 1.5),
        V(ix * 1.75, 5.5, iz * 1.75),
        V(ix * 1.9, 2.6, iz * 1.9),
        V(ix * 2.0, 1.0, iz * 2.0),
      ],
      0.045,
      { c: 0x141517, r: 0.7, m: 0 },
      30,
    );
  }
  // braces round the legs
  for (const y of [4.2, 7.6, 10.4]) {
    const r = 2.15 - (y / 12) * 0.62;
    for (let i = 0; i < 4; i++) {
      const [a, b] = [(i / 4) * Math.PI * 2 + Math.PI / 4, ((i + 1) / 4) * Math.PI * 2 + Math.PI / 4];
      B.bar(
        V(Math.cos(a) * r, y, Math.sin(a) * r),
        V(Math.cos(b) * r, y, Math.sin(b) * r),
        0.045,
        { c: STEEL, r: 0.45, m: 0.7 },
        0.045,
        6,
      );
    }
  }
  root.add(B.mesh());

  // the head: a steel bell with an aerial, falls when the relay dies
  const H = maker();
  H.turn(
    [
      [0, 0.95],
      [0.5, 0.9],
      [1.05, 0.68],
      [1.35, 0.3],
      [1.35, 0.3],
      [1.95, 0.12],
      [2.05, -0.1],
      [2.05, -0.1],
      [1.98, -0.5],
      [1.98, -0.5],
      [1.2, -0.62],
      [0, -0.62],
    ].reverse(),
    { c: STEEL, r: 0.38, m: 0.75, p: 0.7 },
    24,
  );
  H.turn(
    [
      [2.07, -0.16],
      [2.1, -0.24],
      [2.07, -0.32],
    ].reverse(),
    { c: 0x9fe8ff, g: 0.7 },
    24,
  );
  H.bar(V(0, 0.9, 0), V(0, 2.9, 0), 0.05, { c: DARK }, 0.015, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    H.box(0.5, 0.34, 0.1, Math.cos(a) * 1.72, 0.33, Math.sin(a) * 1.72, {
      c: DARK,
      r: 0.5,
      m: 0.5,
      turn: [0, -a, 0],
    });
  }
  const cap = H.mesh();
  cap.position.y = 12.4;
  root.add(cap);

  // the coils round the glass: copper wound on a pale core, in clamps
  const rings = [0, 1, 2].map((i) => {
    const C = maker();
    const R = 0.98 + i * 0.05;
    C.add(new THREE.TorusGeometry(R, 0.17, 10, 48).rotateX(Math.PI / 2), { c: COPPER, r: 0.32, m: 0.9 });
    for (let k = 0; k < 56; k++) {
      const a = (k / 56) * Math.PI * 2;
      C.add(
        new THREE.TorusGeometry(0.178, 0.016, 5, 14)
          .rotateY(-a + Math.PI)
          .translate(Math.cos(a) * R, 0, Math.sin(a) * R),
        { c: 0xd9824a, r: 0.28, m: 0.95 },
      );
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      C.box(0.52, 0.46, 0.2, Math.cos(a) * R, 0, Math.sin(a) * R, {
        c: PALE,
        r: 0.5,
        m: 0.05,
        turn: [0, -a, 0],
      });
      C.box(0.1, 0.06, 0.06, Math.cos(a) * (R + 0.27), 0.1, Math.sin(a) * (R + 0.27), {
        c: 0x8fe4ff,
        g: 0.8,
        turn: [0, -a, 0],
      });
    }
    const m = C.mesh();
    m.position.y = 3 + i * 3.2;
    root.add(m);
    return m;
  });

  // the plasma: threads of light that twist upwards inside the glass
  const U = { uTime: { value: 0 }, uColor: { value: new THREE.Color(0.25, 0.88, 1) }, uPower: { value: 1 } };
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 9.2, 28, 1, true).translate(0, 6.3, 0),
    new THREE.ShaderMaterial({
      uniforms: U,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader:
        'varying vec3 vP; varying vec3 vN; varying vec3 vE; void main() { vP = position; vec4 v = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vE = normalize( - v.xyz ); gl_Position = projectionMatrix * v; }',
      fragmentShader: /* glsl */ `
uniform float uTime, uPower; uniform vec3 uColor; varying vec3 vP; varying vec3 vN; varying vec3 vE;
void main() {
  float a = atan( vP.z, vP.x ), y = vP.y; float k = 0.0;
  for ( int i = 0; i < 4; i ++ ) { float f = float( i ); float w = a + y * ( 1.1 + f * 0.35 ) * ( mod( f, 2.0 ) * 2.0 - 1.0 ) - uTime * ( 2.2 + f ) + 0.5 * sin( y * 3.1 + uTime * 3.7 + f * 2.0 ); k += pow( max( 0.0, cos( w * 0.5 + f * 1.57 ) ), 60.0 - f * 8.0 ); }
  float mid = abs( dot( vN, vE ) );
  float body = pow( mid, 2.4 ) * ( 0.75 + 0.25 * sin( y * 5.0 - uTime * 9.0 ) );
  gl_FragColor = vec4( ( uColor * ( body * 1.5 + k * 1.6 ) + vec3( 0.8, 0.95, 1.0 ) * pow( mid, 14.0 ) * 1.8 ) * uPower, 1.0 );
}`,
    }),
  );
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.7, 9.4, 32, 1, true).translate(0, 6.3, 0),
    new THREE.MeshStandardMaterial({
      color: 0xbfe6f2,
      transparent: true,
      opacity: 0.16,
      roughness: 0.03,
      metalness: 0.2,
      depthWrite: false,
      envMapIntensity: 1.6,
    }),
  );
  root.add(core, tube);
  return { root, cap, rings, core, tube, U };
}
