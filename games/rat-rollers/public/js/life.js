// What lives and moves in each world: birds, butterflies, sails and dolphins, cabins and cable cars, waterfalls, a
// volcano that spits, and a giant stone rat somewhere in the country. And the weather round the camera.
import * as THREE from 'three';
import { paint, limb } from './flora.js';
import { vn, ss } from './land.js';
import { V, C, put, box, lathe, tint } from './parts.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rngFrom, lerp, clamp, TAU } from './course.js';

const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3();
const NOISE = /* glsl */ `
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }`;

/** A little of its own colour even where no light falls: far things in the shade would be black holes otherwise. */
function lifted(m, k) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`,
    );
  };
  m.customProgramCacheKey = () => 'lift' + k;
  return m;
}
/** Rough rock, the same grain in every size: worked out in the shader from where it stands. band: layers, as in a canyon. */
function rocky(sky, band) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec3 rp = vHz + 200.0;
float far = clamp(1.0 - length(vHz - cameraPosition) / 90.0, 0.0, 1.0);
float ra = n3(rp * vec3(0.7, 1.1, 0.7)), rb = n3(rp * vec3(2.3, 4.6, 2.3)), rc = n3(rp * 11.0);
float crack = smoothstep(0.07, 0.0, abs(n3(rp * vec3(0.9, 1.5, 0.9) + 40.0) - 0.5)) * 0.8;
${band ? 'float bed = rp.y * 1.5 + ra * 1.6; float ledge = smoothstep(0.0, 0.16, fract(bed)) * smoothstep(1.0, 0.7, fract(bed)); float lay = h3(vec3(floor(bed), 3.0, 7.0));' : 'float ledge = 1.0, lay = 0.5;'}
float rh = ra * 0.5 + rb * 0.34 + rc * 0.1 * far - crack * 0.3 + ledge * 0.3;
diffuseColor.rgb *= (0.66 + 0.5 * rb + 0.16 * rc) * (1.0 - 0.45 * crack) * (0.72 + 0.28 * ledge) * (0.8 + 0.4 * lay);
{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
vec3 r1 = cross(py, normal), r2 = cross(normal, px);
float det = dot(px, r1);
vec3 gr = sign(det) * (dFdx(rh) * r1 + dFdy(rh) * r2);
normal = normalize(abs(det) * normal - 0.34 * gr * smoothstep(0.0, 0.5, far + 0.2)); }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;',
      );
  };
  m.customProgramCacheKey = () => 'rock' + band;
  return sky.hazy(m);
}
let MAT = null;
function mats(sky) {
  if (MAT) return MAT;
  MAT = {
    rock: rocky(sky, 0),
    beds: rocky(sky, 1),
    solid: sky.hazy(
      lifted(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.16),
    ),
    glow: sky.hazy(new THREE.MeshBasicMaterial({ vertexColors: true })),
  };
  return MAT;
}
/** Many coloured shapes as one: colour is a number, or a function (x, y, z, c) as in paint(). */
class Pile {
  constructor(base = 'solid') {
    this.base = base;
    this.L = { solid: [], glow: [], rock: [], beds: [] };
  }
  add(g, col, k = this.base) {
    if (g.index) g = g.toNonIndexed();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal'].includes(a)) g.deleteAttribute(a);
    if (typeof col === 'function') paint(g, col);
    else tint(g, col);
    this.L[k].push(g);
    return this;
  }
  geo(k = 'solid') {
    const g = mergeGeometries(this.L[k]);
    this.L[k].forEach((q) => q.dispose());
    return g;
  }
}
/** Weathered stone: darker low down and in patches, green or white on top. */
const stone = (a, b, top, k = 1) => {
  const A = C(a),
    B = C(b),
    T = top === null ? null : C(top);
  return (x, y, z, c) => {
    const n =
      vn(x * 0.9 + z * 0.4 + 40, y * 0.9 + z * 0.7 + 40) * 0.6 +
      vn(x * 2.7 + 90, y * 2.7 + z * 2.1 + 90) * 0.4;
    c.copy(A).lerp(B, n);
    if (T) c.lerp(T, ss(0.5, 0.62, vn(x * 0.7 + 12, z * 0.7 + y * 0.35 + 12)) * 0.8 * k);
  };
};

/** The giant rat with its cheese, 11 m high, looking along +z. */
function idol(pile, col, dark, eye, cheese, m = new THREE.Matrix4()) {
  const on = (g, c, k) => pile.add(g.applyMatrix4(m), c, k);
  const ball = (x, y, z, sx, sy, sz, c = col, k) =>
    on(put(new THREE.SphereGeometry(1, 22, 15), x, y, z, 0, 0, 0, [sx, sy, sz]), c, k);
  ball(0, 3.3, -0.2, 3.1, 3.7, 2.9);
  ball(0, 7.5, 0.4, 2.45, 2.15, 2.3);
  on(
    limb(
      [
        [0, 7.2, 1.4, 1.75],
        [0, 7.05, 2.5, 1.3],
        [0, 6.95, 3.5, 0.72],
        [0, 7.0, 4.05, 0.3],
      ],
      14,
    ),
    col,
  );
  ball(0, 7.2, 4.1, 0.44, 0.36, 0.34, dark);
  for (const s of [-1, 1]) {
    on(
      put(
        new THREE.CylinderGeometry(1.75, 1.65, 0.55, 26).rotateX(Math.PI / 2),
        s * 2.25,
        9.5,
        0,
        -0.1,
        s * 0.35,
        0,
      ),
      col,
    );
    on(
      put(
        new THREE.CylinderGeometry(1.25, 1.25, 0.1, 24).rotateX(Math.PI / 2),
        s * 2.35,
        9.5,
        0.29,
        -0.1,
        s * 0.35,
        0,
      ),
      dark,
    );
    ball(s * 1.12, 8.05, 2.22, 0.46, 0.5, 0.34, dark);
    ball(s * 1.14, 8.05, 2.4, 0.3, 0.36, 0.26, eye, eye === dark ? undefined : 'glow');
    on(
      limb(
        [
          [s * 2.5, 5.2, 0.6, 0.85],
          [s * 2.6, 4.4, 1.9, 0.75],
          [s * 1.7, 4.1, 3.1, 0.6],
          [s * 1.2, 4.2, 3.4, 0.35],
        ],
        10,
      ),
      col,
    );
    ball(s * 1.7, 0.6, 2.5, 1.05, 0.7, 1.7);
    for (let i = -1; i < 2; i++) ball(s * 1.7 + i * 0.6, 0.45, 4.05, 0.34, 0.36, 0.4);
    on(put(box(0.34, 0.6, 0.16, 0.05), s * 0.2, 6.35, 3.62, 0.2), 0xe9e2cf);
    for (const k of [-1, 0, 1])
      on(
        put(
          new THREE.CylinderGeometry(0.05, 0.02, 2.2, 5).rotateZ(Math.PI / 2),
          s * 1.7,
          7.05 + k * 0.3,
          3.1,
          0,
          s * 0.3,
          s * k * 0.16,
        ),
        dark,
      );
  }
  on(put(new THREE.CylinderGeometry(1.75, 1.75, 0.8, 32).rotateX(Math.PI / 2), 0, 4.1, 3.5, -0.12), cheese);
  for (const [x, y, r] of [
    [-0.7, 0.5, 0.3],
    [0.6, 0.75, 0.22],
    [0.35, -0.6, 0.38],
    [-0.5, -0.7, 0.2],
    [0.95, -0.05, 0.16],
  ])
    on(put(new THREE.SphereGeometry(r, 10, 7), x, 4.1 + y, 3.86 + y * 0.12, 0, 0, 0, [1, 1, 0.4]), dark);
  on(
    limb(
      [
        [0, 1, -2.6, 0.55],
        [1.6, 0.6, -3.8, 0.45],
        [3.6, 0.5, -3, 0.36],
        [4.4, 0.5, -0.6, 0.28],
        [4.1, 0.6, 1.6, 0.16],
        [3.5, 0.9, 2.6, 0.05],
      ],
      9,
    ),
    col,
  );
}

const KINDS = {
  snow: {
    n: [1100, 380],
    box: [36, 22, 36],
    v: [0.7, -1.5, 0.4],
    size: 0.075,
    col: [1, 1, 1],
    a: 0.85,
    wob: 0.5,
  },
  rain: {
    n: [1000, 380],
    box: [30, 20, 30],
    v: [1.6, -15, 0.5],
    size: 0.62,
    col: [0.78, 0.86, 0.86],
    a: 0.3,
    wob: 0,
    streak: 1,
  },
  pollen: {
    n: [240, 90],
    box: [30, 14, 30],
    v: [0.2, 0.06, 0.14],
    size: 0.05,
    col: [1, 0.95, 0.62],
    a: 0.6,
    wob: 0.8,
  },
  dust: {
    n: [420, 150],
    box: [34, 14, 34],
    v: [2.4, 0.05, 0.9],
    size: 0.06,
    col: [0.98, 0.76, 0.5],
    a: 0.4,
    wob: 0.5,
  },
  ember: {
    n: [420, 160],
    box: [36, 22, 36],
    v: [0.5, 1.2, 0.3],
    size: 0.075,
    col: [1.6, 0.42, 0.06],
    a: 1,
    wob: 0.7,
    flick: 1,
  },
};
const WEATHER = {
  jungle: 'pollen',
  monsoon: 'rain',
  snow: 'snow',
  alpenglow: 'snow',
  desert: 'dust',
  evening: 'dust',
  lava: 'ember',
  embers: 'ember',
};
/** Flakes, drops, sparks: a box of them that goes round and round the camera. */
function weather(kind, hi) {
  const k = KINDS[kind],
    n = hi ? k.n[0] : k.n[1],
    r = rngFrom(5);
  const s = new Float32Array(n * 3),
    q = new Float32Array(n);
  for (let i = 0; i < n * 3; i++) s[i] = r();
  for (let i = 0; i < n; i++) q[i] = r();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(s, 3));
  g.setAttribute('aQ', new THREE.BufferAttribute(q, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 },
      uH: { value: 600 },
      uB: { value: V(...k.box) },
      uV: { value: V(...k.v) },
      uC: { value: V(...k.col) },
      uP: { value: new THREE.Vector4(k.size, k.a, k.wob, 0) },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float aQ; varying float vA; uniform float uT, uH; uniform vec3 uB, uV; uniform vec4 uP;
void main() {
  vec3 p = position * uB + uV * uT * (0.7 + 0.6 * aQ);
  p += uP.z * vec3(sin(uT * (0.7 + aQ) + position.y * 40.0), 0.3 * sin(uT * 1.3 + position.x * 50.0), cos(uT * (0.6 + aQ) + position.x * 40.0));
  p = mod(p - cameraPosition, uB) - uB * 0.5;
  vec3 e = abs(p) / (uB * 0.5);
  vA = uP.y * smoothstep(1.0, 0.7, max(e.x, max(e.y, e.z)))${k.flick ? ' * (0.45 + 0.55 * sin(uT * 9.0 * (0.5 + aQ) + aQ * 60.0))' : ''};
  vec4 q = viewMatrix * vec4(p + cameraPosition, 1.0);
  float d = max(0.1, -q.z);
  vA *= smoothstep(${k.streak ? '1.5, 3.5' : '0.5, 1.6'}, d);
  gl_PointSize = min(${k.streak ? '150.0' : '30.0'}, max(1.5, uP.x * (0.5 + 0.8 * aQ) * uH / d));
  gl_Position = projectionMatrix * q; }`,
    fragmentShader: `varying float vA; uniform vec3 uC;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0;
${k.streak ? 'float a = smoothstep(0.045, 0.0, abs(q.x + q.y * 0.07)) * (1.0 - q.y * q.y);' : 'float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r); a *= a;'}
  if (a * vA < 0.01) discard;
  gl_FragColor = vec4(uC, a * vA);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 6;
  return o;
}

/** Soft clouds that stay in one place and boil: spray, smoke, steam. L: [x, y, z, size, rise] */
function steam(L, col, alpha, hi) {
  const per = hi ? 9 : 5,
    n = L.length * per;
  const a = new Float32Array(n * 3),
    b = new Float32Array(n * 3);
  const r = rngFrom(8);
  L.forEach(([x, y, z, s, rise], i) => {
    for (let k = 0; k < per; k++) {
      a.set([x, y, z], (i * per + k) * 3);
      b.set([k / per + r() * 0.05, s, rise], (i * per + k) * 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  g.setAttribute('aB', new THREE.BufferAttribute(b, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uH: { value: 600 }, uC: { value: C(col) }, uA: { value: alpha } },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec3 aB; varying float vA; varying float vR; uniform float uT, uH, uA;
void main() { float k = fract(aB.x + uT * 0.13); vR = aB.x * 6.0;
  vec3 p = position + vec3(sin(aB.x * 40.0 + k * 2.0) * aB.y * 0.5 + k * k * aB.z * 0.5, k * aB.z, cos(aB.x * 31.0 + k) * aB.y * 0.5);
  vec4 q = viewMatrix * vec4(p, 1.0); float d = max(0.5, -q.z);
  vA = uA * sin(k * 3.1416) * smoothstep(3.0, 9.0, d) * exp(-d * 0.006);
  gl_PointSize = min(400.0, aB.y * (0.6 + 1.3 * k) * uH / d); gl_Position = projectionMatrix * q; }`,
    fragmentShader: `varying float vA; varying float vR; uniform vec3 uC;
${NOISE}
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r) * (0.55 + 0.45 * nn(q * 2.3 + vR)); gl_FragColor = vec4(uC * (0.9 - 0.12 * q.y), a * vA);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 5;
  return o;
}

// ---------------------------------------------------------------- wings
function wingGeo(kind) {
  const L = [];
  const add = (g, c, w) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position,
      a = new Float32Array(p.count);
    if (w) for (let i = 0; i < p.count; i++) a[i] = Math.abs(p.getX(i));
    g.setAttribute('aW', new THREE.BufferAttribute(a, 1));
    L.push(typeof c === 'function' ? paint(g, c) : tint(g, c));
  };
  const tri = (...p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.flat()), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((p.length / 1) * 2), 2));
    g.computeVertexNormals();
    return g;
  };
  if (kind === 'fly') {
    add(
      limb(
        [
          [0, 0, -0.35, 0.01],
          [0, 0, 0, 0.045],
          [0, 0, 0.3, 0.03],
        ],
        5,
      ),
      0x1a1210,
    );
    for (const s of [-1, 1]) {
      const a = [s * 0.03, 0, 0.25],
        b = [s * 0.95, 0, 0.62],
        c = [s * 0.9, 0, 0.05],
        d = [s * 0.03, 0, -0.05],
        e = [s * 0.7, 0, -0.62],
        f = [s * 0.25, 0, -0.6];
      const mark = (x, y, z, q) => q.setScalar(Math.abs(x) > 0.8 ? 0.16 : 1);
      add(tri(a, b, c, a, c, d, d, c, e, d, e, f), mark, true);
    }
  } else {
    const bat = kind === 'bat';
    add(
      limb(
        [
          [0, 0, -0.42, 0.015],
          [0, 0.01, -0.2, 0.09],
          [0, 0.02, 0.12, 0.115],
          [0, 0.05, 0.32, 0.085],
          [0, 0.05, 0.42, 0.05],
          [0, 0.03, 0.54, 0.008],
        ],
        8,
      ),
      (x, y, z, c) => c.setRGB(1, 1, 1).multiplyScalar(z > 0.4 ? 0.9 : 1),
    );
    if (!bat)
      add(
        limb(
          [
            [0, 0.04, 0.42, 0.03],
            [0, 0.02, 0.58, 0.004],
          ],
          5,
        ),
        0xffa020,
      );
    add(tri([0, 0.02, -0.3], [0.14, 0, -0.66], [-0.14, 0, -0.66]), 0xd8d8d8);
    for (const s of [-1, 1]) {
      const p = [
        [s * 0.06, 0.05, 0.2],
        [s * 0.52, 0.07, 0.27],
        [s * 1.05, 0.03, bat ? -0.05 : -0.02],
        [s * 0.55, 0.05, bat ? -0.22 : -0.03],
        [s * 0.06, 0.03, -0.16],
        [s * 0.8, 0.04, bat ? -0.3 : 0.0],
      ];
      add(
        tri(p[0], p[1], p[3], p[0], p[3], p[4], p[1], p[2], p[5], p[1], p[5], p[3]),
        (x, y, z, c) => c.setScalar(Math.abs(x) > 0.78 ? 0.22 : 0.92),
        true,
      );
    }
  }
  return mergeGeometries(L);
}
let WMAT = null;
function wingMat(sky) {
  if (WMAT) return WMAT;
  const u = { uT: { value: 0 } };
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = u.uT;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aW; attribute vec4 aA, aB; attribute vec3 aC3; uniform float uT;',
      )
      .replace(
        '#include <beginnormal_vertex>',
        `float th = aB.y + uT * aB.x;
float flap = sin(uT * aB.w + aB.y * 7.0);
if (aB.w < 14.0) flap = mix(flap, 0.12, smoothstep(0.1, 0.6, sin(uT * 0.7 + aB.y * 3.0)));
else th += 0.35 * sin(uT * 1.7 + aB.y * 5.0);
vec3 mid = aA.xyz + vec3(sin(th) * aA.w, sin(th * 2.3 + aB.y * 5.0) * (0.3 + aA.w * 0.07), cos(th) * aA.w * (0.75 + 0.25 * sin(aB.y * 9.0)));
vec3 fw = normalize(vec3(cos(th), 0.0, -sin(th))) * sign(aB.x);
vec3 rt = normalize(vec3(fw.z, 0.35 * sign(aB.x), -fw.x));
vec3 upv = normalize(cross(fw, rt));
vec3 lp = position; float an = flap * 0.75;
lp.y += aW * sin(an); lp.x *= mix(1.0, cos(an), step(0.02, aW));
vec3 nl = normalize(vec3(-sign(position.x) * sin(an) * step(0.02, aW) + normal.x, normal.y, normal.z));
vec3 objectNormal = rt * nl.x + upv * nl.y + fw * nl.z;`,
      )
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed = mid + aB.z * smoothstep(1.6, 4.0, distance(mid, cameraPosition)) * (rt * lp.x + upv * lp.y + fw * lp.z);\nvColor.rgb *= aC3;',
      );
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.3;',
    );
  };
  m.customProgramCacheKey = () => 'wings';
  sky.hazy(m);
  m.userData.u = u;
  return (WMAT = m);
}
/** L: { x, y, z, r, sp, ph, size, flap, col } */
function wings(kind, L, sky) {
  const src = wingGeo(kind),
    g = new THREE.InstancedBufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
  g.instanceCount = L.length;
  const a = new Float32Array(L.length * 4),
    b = new Float32Array(L.length * 4),
    c = new Float32Array(L.length * 3);
  L.forEach((o, i) => {
    a.set([o.x, o.y, o.z, o.r], i * 4);
    b.set([o.sp, o.ph, o.size, o.flap], i * 4);
    C(o.col).toArray(c, i * 3);
  });
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4));
  g.setAttribute('aC3', new THREE.InstancedBufferAttribute(c, 3));
  const m = new THREE.Mesh(g, wingMat(sky));
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- what falls down rocks
/** A stream down the side of a tower: water, or lava. */
function cascade(land, q, a, w, lava) {
  const s = Math.sin(a),
    c = Math.cos(a);
  let r = q.r * 0.3,
    h0 = land.height(q.x + s * r, q.z + c * r);
  for (let k = 0; k < 60; k++) {
    const h = land.height(q.x + s * (r + 0.4), q.z + c * (r + 0.4));
    if (h0 - h > 0.6) break;
    h0 = h;
    r += 0.4;
  }
  const pts = [[r - 1.2, land.height(q.x + s * (r - 1.2), q.z + c * (r - 1.2)) + 0.12]];
  const end = land.liquid > -1e8 ? land.liquid : land.low - 40;
  let out = r,
    y = h0 + 0.1;
  for (let k = 0; k < 70; k++) {
    // it shoots out a little and then follows the rock
    pts.push([out + 0.35, y]);
    y -= 1.1;
    while (out < q.r * 2.6 && land.height(q.x + s * out, q.z + c * out) > y) out += 0.2;
    if (y < end || out >= q.r * 2.6) break;
  }
  if (pts.length < 6) return null;
  const n = pts.length,
    pos = [],
    uv = [],
    ix = [];
  let l = 0;
  pts.forEach(([e, h], i) => {
    if (i) l += Math.hypot(e - pts[i - 1][0], h - pts[i - 1][1]);
    const wd = w * (0.55 + 0.45 * Math.min(1, i / 4) + (i / n) * 0.5);
    for (const k of [-1, -0.33, 0.33, 1]) {
      const o = e - Math.abs(k) * 0.35;
      pos.push(q.x + s * o + c * k * wd * 0.5, h, q.z + c * o - s * k * wd * 0.5);
      uv.push(k * 0.5 + 0.5, l);
    }
    if (i)
      for (let k = 0; k < 3; k++) {
        const b = i * 4 + k;
        ix.push(b - 4, b, b - 3, b - 3, b, b + 1);
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  const z = pts[n - 1];
  return { g, foot: [q.x + s * (z[0] + 0.6), Math.max(z[1], end), q.z + c * (z[0] + 0.6)] };
}
const RUN = {};
function runMat(sky, lava) {
  const key = lava ? 'l' : 'w';
  if (RUN[key]) return RUN[key];
  const m = lava
    ? new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide })
    : new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, emissive: 0x31404a });
  const u = { value: 0 };
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = u;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uT;${NOISE}`)
      .replace(
        '#include <map_fragment>',
        lava
          ? `{ float y = vUv.y - uT * 1.1; float a = nn(vec2(vUv.x * 5.0, y * 0.45)) * 0.6 + nn(vec2(vUv.x * 13.0, y * 1.3)) * 0.4;
float side = 1.0 - abs(vUv.x * 2.0 - 1.0);
diffuseColor.rgb = mix(vec3(0.5, 0.03, 0.0), vec3(1.9, 0.62, 0.05), smoothstep(0.3, 0.7, a * 0.8 + side * 0.25));
diffuseColor.a = smoothstep(0.02, 0.3, side + a * 0.25 - 0.12); }`
          : `{ float y = vUv.y - uT * 7.0; float a = nn(vec2(vUv.x * 11.0, y * 0.3)) * 0.55 + nn(vec2(vUv.x * 31.0, y * 0.8)) * 0.45;
float side = 1.0 - abs(vUv.x * 2.0 - 1.0);
diffuseColor.rgb = mix(vec3(0.42, 0.62, 0.66), vec3(1.0), smoothstep(0.3, 0.7, a));
diffuseColor.a = smoothstep(0.05, 0.5, side + a * 0.7 - 0.35) * 0.92; }`,
      );
  };
  m.customProgramCacheKey = () => 'run' + key;
  sky.hazy(m);
  m.userData.u = u;
  return (RUN[key] = m);
}

// ---------------------------------------------------------------- things people built
function boat(p, hull, sail, big) {
  // the hull: ribs from stern to bow
  const N = 12,
    K = 8,
    L = big ? 11 : 6.5,
    W = big ? 1.75 : 1.15,
    H = big ? 1.9 : 1.15;
  const pos = [],
    ix = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N,
      z = (u - 0.5) * L,
      w = W * Math.pow(Math.sin(Math.PI * (0.22 + 0.78 * u)), 0.75),
      top = H * (0.5 + 0.35 * u * u + 0.12 * (1 - u));
    for (let k = 0; k <= K; k++) {
      const a = (k / K - 0.5) * Math.PI;
      pos.push(
        Math.sin(a) * w,
        -Math.cos(a) * H * 0.6 * (1 - 0.5 * u * u) + (1 - Math.cos(a)) * top,
        z + (1 - Math.cos(a)) * 0.5 * u * u,
      );
      if (i && k) {
        const q = i * (K + 1) + k;
        ix.push(q - K - 2, q - 1, q - K - 1, q - K - 1, q - 1, q);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  const h = C(hull),
    wh = C(0xf4efe4),
    low = C(0x7c1f18);
  p.add(g, (x, y, z, c) => c.copy(y > H * 0.52 ? wh : y > H * 0.08 ? h : low));
  p.add(put(box(W * 1.5, 0.08, L * 0.8, 0.02), 0, H * 0.42, -0.1), 0xb98a58);
  p.add(put(box(W * 0.9, H * 0.5, L * 0.24, 0.08), 0, H * 0.66, -L * 0.12), 0xf4efe4);
  for (const s of [-1, 1])
    p.add(put(box(0.04, H * 0.16, L * 0.15, 0.01), s * W * 0.46, H * 0.74, -L * 0.12), 0x24333c);
  const T = L * 1.05;
  p.add(put(new THREE.CylinderGeometry(0.05, 0.08, T, 7), 0, T / 2 + 0.3, L * 0.08), 0xcaa06a);
  p.add(
    put(new THREE.CylinderGeometry(0.045, 0.045, L * 0.44, 6).rotateX(Math.PI / 2), 0, H + 0.45, -L * 0.14),
    0xcaa06a,
  );
  // two sails, full of wind
  const cloth = (z0, z1, y0, y1, col, belly) => {
    const n = 6,
      q = [],
      jx = [];
    for (let i = 0; i <= n; i++)
      for (let k = 0; k <= n; k++) {
        const v = i / n,
          w = (k / n) * (1 - v);
        q.push(
          Math.sin(Math.min(1, (k / n) * 1.0) * Math.PI) * belly * (1 - v) * (0.3 + v),
          lerp(y0, y1, v),
          lerp(z0, z1, w),
        );
        if (i && k) {
          const a = i * (n + 1) + k;
          jx.push(a - n - 2, a - 1, a - n - 1, a - n - 1, a - 1, a);
        }
      }
    const f = new THREE.BufferGeometry();
    f.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    f.setIndex(jx);
    f.computeVertexNormals();
    const a = C(col),
      b = C(0xf6f1e6);
    p.add(f, (x, y, z, c) => c.copy(Math.floor((y - y0) / (T * 0.14)) % 2 ? a : b));
  };
  cloth(L * 0.05, -L * 0.36, H + 0.55, T * 0.98, sail, 0.9);
  cloth(L * 0.12, L * 0.5, H + 0.3, T * 0.82, 0xf6f1e6, 0.7);
  p.add(put(box(0.02, 0.3, 0.6, 0.005), 0, T + 0.3, -0.2), sail);
}
function lighthouse(p) {
  const h = 15;
  for (let i = 0; i < 6; i++) {
    const a = lerp(2.1, 1.35, i / 6),
      b = lerp(2.1, 1.35, (i + 1) / 6);
    p.add(
      put(new THREE.CylinderGeometry(b, a, h / 6, 26, 1, true), 0, (i + 0.5) * (h / 6), 0),
      i % 2 ? 0xf5f1e8 : 0xc22a20,
    );
  }
  p.add(put(new THREE.CylinderGeometry(3.2, 4.2, 5, 14), 0, -2.3, 0), stone(0x6a6254, 0xa89c86, null));
  p.add(put(new THREE.CylinderGeometry(2.1, 1.7, 0.4, 26), 0, h + 0.1, 0), 0x2b2b30);
  for (let i = 0; i < 16; i++)
    p.add(
      put(
        new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5),
        Math.sin((i / 16) * TAU) * 1.98,
        h + 0.75,
        Math.cos((i / 16) * TAU) * 1.98,
      ),
      0x2b2b30,
    );
  p.add(put(new THREE.TorusGeometry(1.98, 0.05, 5, 28).rotateX(Math.PI / 2), 0, h + 1.2, 0), 0x2b2b30);
  p.add(put(new THREE.CylinderGeometry(0.95, 0.95, 1.7, 12), 0, h + 1.15, 0), 0xffe6a0, 'glow');
  for (let i = 0; i < 8; i++)
    p.add(
      put(box(0.07, 1.8, 0.07, 0.01), Math.sin((i / 8) * TAU) * 1.0, h + 1.2, Math.cos((i / 8) * TAU) * 1.0),
      0x2b2b30,
    );
  p.add(put(new THREE.ConeGeometry(1.45, 1.3, 20), 0, h + 2.7, 0), 0xa8221a);
  p.add(put(new THREE.SphereGeometry(0.2, 10, 8), 0, h + 3.45, 0), 0xc9a24a);
  for (const [y, a] of [
    [3, 0.4],
    [7, -0.6],
    [11, 0.9],
  ])
    p.add(
      put(
        box(0.6, 1, 0.3, 0.05),
        Math.sin(a) * lerp(2.02, 1.4, y / h),
        y,
        Math.cos(a) * lerp(2.02, 1.4, y / h),
        0,
        a,
      ),
      0x24333c,
    );
  p.add(put(box(1.2, 2.2, 0.5, 0.06), 0, 1.1, 2.0), 0x3a4a3a);
}
function cabin(p, r) {
  const wood = (x, y, z, c) =>
    c
      .setHex(0x5b3520)
      .lerp(C(0x8a5632), vn(x * 2 + 9, y * 5 + z * 2 + 9))
      .multiplyScalar(Math.abs((y * 2.6) % 1) < 0.14 ? 0.5 : 1);
  p.add(put(box(6.4, 4, 5.2, 0.05), 0, -1.9, 0), stone(0x4a4a52, 0x8a8a92, 0xe8eef6));
  p.add(put(box(6, 2.7, 4.8, 0.05), 0, 1.4, 0), wood);
  for (const s of [-1, 1]) {
    const g = new THREE.Shape();
    g.moveTo(-2.4, 0);
    g.lineTo(2.4, 0);
    g.lineTo(0, 2.1);
    p.add(
      new THREE.ExtrudeGeometry(g, { depth: 0.15, bevelEnabled: false })
        .rotateY(Math.PI / 2)
        .translate(s * 2.9 - 0.07, 2.72, 0),
      wood,
    );
    p.add(put(box(7.2, 0.18, 3.7, 0.04), 0, 3.72, s * 1.42, s * 0.72), 0x4a2c1c);
    p.add(put(box(7.4, 0.42, 3.8, 0.2), 0, 3.98, s * 1.44, s * 0.72), 0xf2f6fc);
    for (const x of [-1.7, 1.7]) {
      p.add(put(box(1.2, 1.1, 0.08, 0.02), x, 1.55, s * 2.41), 0x3a2114);
      p.add(put(box(1.0, 0.9, 0.06, 0.02), x, 1.55, s * 2.45), 0xffc25a, 'glow');
      p.add(put(box(0.07, 0.92, 0.1, 0.01), x, 1.55, s * 2.47), 0x3a2114);
      p.add(put(box(1.02, 0.07, 0.1, 0.01), x, 1.55, s * 2.47), 0x3a2114);
      p.add(put(box(1.4, 0.16, 0.3, 0.06), x, 0.98, s * 2.52), 0xf2f6fc);
    }
    p.add(put(box(0.08, 0.95, 1.0, 0.02), s * 3.02, 3.4, 0), 0xffc25a, 'glow');
  }
  p.add(put(box(1.1, 2, 0.1, 0.02), 0, 1.05, 2.43), 0x7a2a1c);
  p.add(put(box(0.8, 2.6, 0.8, 0.05), 1.6, 4.9, -1.1), stone(0x4a4a52, 0x7c7a80, null));
  p.add(put(box(0.95, 0.24, 0.95, 0.1), 1.6, 6.25, -1.1), 0xf2f6fc);
  if (r > 0.5)
    for (let i = 0; i < 5; i++)
      for (let k = 0; k < 5 - i; k++)
        p.add(
          put(
            new THREE.CylinderGeometry(0.16, 0.16, 1.2, 8).rotateX(Math.PI / 2),
            3.6 + (k + i * 0.5) * 0.33,
            0.25 + i * 0.29,
            0.2,
          ),
          k % 2 ? 0x9a6a40 : 0x7a4c2a,
        );
}
/** A temple in steps with a stair up the front; the giant rat sits on top. */
function temple(p) {
  const st = stone(0x55564a, 0x9a9880, 0x3f5a22, 1),
    dk = stone(0x34362c, 0x5a5a4a, 0x2c4418, 1);
  let y = -4;
  const N = 5;
  for (let i = 0; i < N; i++) {
    const w = 27 - i * 4.4,
      h = i ? 3 : 7;
    const nx = 7 - i;
    // each step of big blocks, with a darker groove under the rim
    p.add(put(box(w, h - 0.6, w, 0.12), 0, y + (h - 0.6) / 2, 0), st);
    p.add(put(box(w - 0.7, 0.3, w - 0.7, 0.05), 0, y + h - 0.5, 0), dk);
    p.add(put(box(w + 0.35, 0.4, w + 0.35, 0.08), 0, y + h - 0.2, 0), st);
    for (let k = 0; k < nx; k++)
      for (let s = 0; s < 4; s++) {
        const o = ((k + 0.5) / nx - 0.5) * (w - 1.5);
        if (s === 0 && Math.abs(o) < 3.4) continue;
        const g = put(box(1.15, 1.15, 0.24, 0.05), o, y + h - 1.75, w / 2 + 0.03).applyMatrix4(
          M.makeRotationY((s * Math.PI) / 2),
        );
        p.add(g, k % 2 ? dk : st);
      }
    y += h;
  }
  const top = y;
  // the stair
  const n = 30;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    p.add(
      put(box(5, (top + 1) / n + 0.16, 1.1, 0.04), 0, lerp(-0.6, top - 0.25, t), lerp(16.4, 5.6, t)),
      i % 2 ? st : dk,
    );
  }
  for (const s of [-1, 1]) {
    p.add(
      limb(
        [
          [s * 3, -0.4, 16.6, 0.75],
          [s * 3, top - 0.1, 5.4, 0.7],
        ],
        4,
      ),
      st,
    );
    p.add(put(new THREE.CylinderGeometry(0.8, 0.45, 0.8, 12), s * 4.1, top + 0.4, 4), dk);
    p.add(put(new THREE.ConeGeometry(0.55, 1.6, 9), s * 4.1, top + 1.5, 4), 0xff9a2a, 'glow');
  }
  return top;
}

export class Life {
  constructor(land, course, renderer, skyName, trim) {
    Object.assign(this, { land, course, trim, sky: land.sky, hi: land.hi });
    this.root = new THREE.Group();
    land.root.add(this.root);
    this.own = [];
    this.move = [];
    this.pts = [];
    this.runs = [];
    this.m = mats(this.sky);
    this.rnd = rngFrom(Math.floor(course.len * 13) + 11);
    this.keep = land.keep = [];
    const kind = WEATHER[skyName];
    if (kind) this.points(weather(kind, this.hi));
    this[land.world]?.();
    this.renderer = renderer;
  }
  points(o) {
    this.root.add(o);
    // (the material may go on its own: throwing it away here would take its shader along, to be built again next time)
    this.own.push(o.geometry);
    this.pts.push(o);
    return o;
  }
  /** One or two meshes from a pile of shapes. */
  mesh(pile, parent = this.root, shadow = false) {
    for (const k of Object.keys(pile.L))
      if (pile.L[k].length) {
        const g = pile.geo(k);
        this.own.push(g);
        const m = new THREE.Mesh(g, this.m[k]);
        m.castShadow = shadow;
        m.receiveShadow = false;
        parent.add(m);
      }
    return parent;
  }
  group(x, y, z, yaw = 0, s = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.scale.setScalar(s);
    this.root.add(g);
    return g;
  }
  /** The best of many spots: level ground, dry, not too near. wish(o) → points, or -1e9. */
  place(near, far, r, wish, tall = 5) {
    let best = null,
      top = -1e8;
    const f = {};
    for (let i = 0; i < 160; i++) {
      const p = this.land.spot(near, far, {});
      if (!p || this.keep.some((k) => Math.hypot(k.x - p.x, k.z - p.z) < k.r + r)) continue;
      this.land.feel(p.x, p.z, f);
      let lo = f.h,
        up = f.h;
      for (let k = 0; k < 6; k++) {
        const h = this.land.height(p.x + Math.sin(k * 1.05) * r * 0.8, p.z + Math.cos(k * 1.05) * r * 0.8);
        lo = Math.min(lo, h);
        up = Math.max(up, h);
      }
      const q =
        wish({ ...p, h: f.h, lo, up, sun: f.sun, over: lo - this.land.liquid }) -
        (up - lo) * 1.2 -
        (top > -1e8 || i > 60 ? this.hidden(p.x, p.z, f.h + tall) * 14 : 0);
      if (q > top) ((top = q), (best = { x: p.x, z: p.z, d: p.d, h: f.h, lo, up }));
    }
    if (best) this.keep.push({ x: best.x, z: best.z, r });
    return best;
  }
  /** How much ground stands between this spot and the course: 0 nothing, 1 or more: out of sight. */
  hidden(x, z, y) {
    let b = 1e9,
      q = null;
    for (const p of this.land.Q) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < b) ((b = d), (q = p));
    }
    let bad = 0;
    for (let k = 1; k < 9; k++) {
      const t = k / 9;
      bad = Math.max(bad, this.land.height(lerp(x, q.x, t), lerp(z, q.z, t)) - lerp(y, q.y + 2.5, t));
    }
    return clamp(bad, 0, 2);
  }
  /** Which way to look to see the course. */
  facing(x, z) {
    let b = 1e9,
      a = 0;
    for (const p of this.land.Q) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < b) ((b = d), (a = Math.atan2(p.x - x, p.z - z)));
    }
    return a;
  }
  birds(kind, n, o) {
    const L = [];
    const { rnd } = this;
    for (let i = 0; i < n; i++) {
      const p = this.land.Q[Math.floor(rnd() * this.land.Q.length)];
      const a = rnd() * TAU,
        far = lerp(o.near, o.far, rnd()) + this.land.pad;
      L.push({
        x: p.x + Math.sin(a) * far,
        y: p.y + lerp(o.y[0], o.y[1], rnd()),
        z: p.z + Math.cos(a) * far,
        r: lerp(o.r[0], o.r[1], rnd()),
        sp: (o.v / lerp(o.r[0], o.r[1], 0.5)) * (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 0.4),
        ph: rnd() * TAU,
        size: lerp(o.size[0], o.size[1], rnd()),
        flap: o.flap * (0.85 + rnd() * 0.3),
        col: o.col[i % o.col.length],
      });
    }
    const m = wings(kind, L, this.sky);
    this.own.push(m.geometry);
    this.root.add(m);
    this.wing = true;
  }
  falls(n, wide, lava) {
    const { land } = this;
    const L = (land.stacks || []).slice().sort((a, b) => a.d - b.d);
    const foot = [];
    for (const q of L) {
      if (foot.length >= n) break;
      if (q.h < land.low - 4) continue;
      const a = this.facing(q.x, q.z) + (this.rnd() - 0.5) * 0.9;
      const c = cascade(land, q, a, wide * (0.75 + this.rnd() * 0.6), lava);
      if (!c) continue;
      this.own.push(c.g);
      const m = new THREE.Mesh(c.g, runMat(this.sky, lava));
      m.renderOrder = 3;
      this.root.add(m);
      foot.push([...c.foot, lava ? 3.5 : 5.5, lava ? 7 : 5]);
    }
    if (foot.length) this.points(steam(foot, lava ? 0x5a3a34 : 0xe6f0f0, lava ? 0.35 : 0.42, this.hi));
    this.run = runMat(this.sky, lava);
  }

  // ---------------------------------------------------------------- the worlds
  jungle() {
    const { land } = this;
    const t = this.place(
      land.pad ? 30 : 38,
      105,
      15,
      (o) => (o.over < 1.5 ? -1e9 : 20 - o.d * 0.12 - Math.abs(o.h - land.low + 14) * 0.5),
      14,
    );
    if (t) {
      // no tall trees in front of it
      const a = this.facing(t.x, t.z);
      for (const k of [0.35, 0.6])
        this.keep.push({ x: t.x + Math.sin(a) * t.d * k, z: t.z + Math.cos(a) * t.d * k, r: 8 });
      const p = new Pile('rock');
      const top = temple(p);
      idol(
        p,
        stone(0x5a5a4c, 0xa09c84, 0x466324, 1),
        stone(0x2c2e24, 0x4a4a3c, null),
        0xffb03a,
        stone(0xa87c2c, 0xd8ac4a, 0x466324, 0.6),
        new THREE.Matrix4()
          .makeTranslation(0, top, -0.8)
          .multiply(new THREE.Matrix4().makeScale(0.92, 0.92, 0.92)),
      );
      this.mesh(p, this.group(t.x, t.lo + 0.4, t.z, this.facing(t.x, t.z)));
    }
    this.falls(this.hi ? 4 : 2, 3.4, false);
    this.birds('bird', this.hi ? 26 : 12, {
      near: 6,
      far: 60,
      y: [4, 20],
      r: [9, 24],
      v: 7.5,
      size: [0.55, 0.85],
      flap: 9,
      col: [0xd8231c, 0x1f7fd0, 0xf0b020, 0x2fa04a, 0xf4f0e6],
    });
    this.birds('fly', this.hi ? 60 : 24, {
      near: 3.5,
      far: 12,
      y: [0.4, 3.2],
      r: [0.8, 2.6],
      v: 1.5,
      size: [0.16, 0.28],
      flap: 19,
      col: [0x2a7cf0, 0xf0a020, 0xf4e8d0, 0xe0457a, 0x7ad0f0],
    });
  }
  snow() {
    const { land, course } = this;
    const L = [];
    for (let i = 0; i < (this.hi ? 5 : 3); i++) {
      const c = this.place(9, 85, 5, (o) => (o.up - o.lo > 5 || o.h < land.low - 24 ? -1e9 : 10 - o.d * 0.1));
      if (!c) continue;
      const p = new Pile();
      cabin(p, this.rnd());
      const yaw = this.facing(c.x, c.z) + (this.rnd() - 0.5) * 0.6,
        s = clamp((this.roomy(c) - 1) / 6.6, 0.45, 1.05);
      this.mesh(p, this.group(c.x, c.h, c.z, yaw, s));
      L.push([
        c.x + (1.6 * Math.cos(yaw) - 1.1 * Math.sin(yaw)) * s,
        c.h + 6.4 * s,
        c.z + (-1.6 * Math.sin(yaw) - 1.1 * Math.cos(yaw)) * s,
        1.1,
        5,
      ]);
    }
    if (L.length) this.points(steam(L, 0xdfe4ee, 0.5, this.hi));
    // the snow rat
    const r = this.place(14, 90, 5, (o) => (o.h < land.low - 26 ? -1e9 : 14 - o.d * 0.12));
    if (r) {
      const p = new Pile();
      const white = (x, y, z, c) => c.setHex(0xdfe9f6).lerp(C(0xffffff), vn(x * 2 + 30, y * 2 + z + 30));
      idol(p, white, (x, y, z, c) => c.setHex(0x1c1a20), 0xffffff, stone(0xd89a2c, 0xf0bc4c, null));
      p.add(
        put(new THREE.TorusGeometry(2.15, 0.42, 9, 26).rotateX(Math.PI / 2), 0, 5.9, 0.3, 0.12),
        (x, y, z, c) => c.setHex(Math.floor(Math.atan2(x, z) * 4) % 2 ? 0xc4212b : 0xf3e8d2),
      );
      p.add(put(box(0.9, 2.6, 0.3, 0.1), 1.5, 4.7, 2.5, -0.1, 0.2, 0.1), 0xc4212b);
      const s = clamp((this.roomy(r) - 1) / 11.5, 0.3, 0.85);
      this.mesh(p, this.group(r.x, r.h - 0.3, r.z, this.facing(r.x, r.z), s));
    }
    this.cable();
    this.birds('bird', this.hi ? 7 : 4, {
      near: 14,
      far: 60,
      y: [10, 26],
      r: [14, 34],
      v: 8,
      size: [0.9, 1.3],
      flap: 6,
      col: [0x4a3424, 0x2f2622],
    });
  }
  /** Metres of air above this spot before it would be in the way of a deck close by. */
  roomy(o) {
    const at = this.land.from(o.x, o.z, {});
    return at.d > 16 ? 99 : at.y - 1.5 - o.h;
  }
  cable() {
    const { land } = this;
    const m = land.Q[Math.floor(land.Q.length * 0.45)];
    let best = null;
    for (let k = 0; k < 7; k++) {
      const a = Math.atan2(m.dx, m.dz) + Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.24;
      const y = m.y + 17;
      const end = [-1, 1].map((s) => {
        for (let r = 20; r < 230; r += 3) {
          const x = m.x + Math.sin(a) * r * s,
            z = m.z + Math.cos(a) * r * s;
          if (land.height(x, z) > y - 4) return { x, z, r, h: land.height(x, z) };
        }
        return null;
      });
      const l = end[0] && end[1] ? end[0].r + end[1].r : 1e9;
      if (l < 1e8 && (!best || l < best.l)) best = { l, a: end[0], b: end[1], y };
    }
    if (!best) return;
    const { a, b, y } = best;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const at = (t, o) =>
      o.set(lerp(a.x, b.x, t), y + 2 - Math.sin(t * Math.PI) * best.l * 0.03, lerp(a.z, b.z, t));
    const p = new Pile();
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        at(i / 20, P);
        pts.push([P.x + Math.cos(yaw) * s * 1.6, P.y, P.z - Math.sin(yaw) * s * 1.6, 0.05]);
      }
      p.add(limb(pts, 5), 0x202226);
    }
    for (const e of [a, b]) {
      const h = y + 2.6 - e.h;
      for (const s of [-1, 1])
        p.add(
          limb(
            [
              [e.x + Math.cos(yaw) * s * 2.4, e.h - 2, e.z - Math.sin(yaw) * s * 2.4, 0.2],
              [e.x + Math.cos(yaw) * s * 1.2, e.h + h, e.z - Math.sin(yaw) * s * 1.2, 0.15],
            ],
            7,
          ),
          0x8a2a20,
        );
      p.add(put(box(4.6, 0.3, 0.5, 0.05), e.x, y + 2.2, e.z, 0, yaw), 0x8a2a20);
    }
    this.mesh(p);
    const n = this.hi ? 6 : 4;
    const cols = [0xc4212b, 0xe9a823, 0x2d6aa8];
    for (let i = 0; i < n; i++) {
      const q = new Pile();
      const c = cols[i % 3];
      q.add(put(box(1.9, 1.0, 2.5, 0.25), 0, -2.9, 0), c);
      q.add(put(box(1.86, 0.95, 2.46, 0.12), 0, -2.0, 0), 0x22303a);
      for (const [x, z] of [
        [-0.9, -1.2],
        [0.9, -1.2],
        [-0.9, 1.2],
        [0.9, 1.2],
      ])
        q.add(put(box(0.12, 1.0, 0.12, 0.02), x, -2.0, z), c);
      q.add(put(box(2.0, 0.28, 2.6, 0.12), 0, -1.42, 0), 0xf2f6fc);
      q.add(
        limb(
          [
            [0, -1.3, 0, 0.06],
            [0, -0.5, 0, 0.05],
            [0, 0.05, 0, 0.05],
          ],
          6,
        ),
        0x202226,
      );
      q.add(put(box(0.2, 0.22, 0.9, 0.05), 0, 0.02, 0), 0x202226);
      const g = this.mesh(q, this.group(0, 0, 0, yaw));
      this.move.push((t) => {
        const k = (t * 0.0045 * (230 / best.l) + i / n) % 1;
        const back = k > 0.5,
          u = back ? 2 - k * 2 : k * 2;
        at(u, g.position);
        const s = back ? 1 : -1;
        g.position.x += Math.cos(yaw) * s * 1.6;
        g.position.z -= Math.sin(yaw) * s * 1.6;
        g.rotation.set(Math.sin(t * 0.9 + i) * 0.03, yaw, Math.sin(t * 0.7 + i * 2) * 0.05);
      });
    }
  }
  sea() {
    const { land } = this;
    const sun = this.course.sky === 'sunset';
    // the lighthouse on some small hill
    const l = this.place(32, 130, 4, (o) =>
      o.over < 1.2 ? -1e9 : 20 - o.d * 0.1 + Math.min(8, o.h - land.liquid),
    );
    if (l) {
      const p = new Pile();
      lighthouse(p);
      const g = this.mesh(p, this.group(l.x, l.h, l.z, this.facing(l.x, l.z)));
      const beam = new THREE.Group();
      const geo = new THREE.CylinderGeometry(0.5, 5.5, 70, 14, 1, true)
        .rotateX(-Math.PI / 2)
        .translate(0, 0, 35);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uA: { value: sun ? 0.3 : 0.07 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader:
          'varying float vZ; void main() { vZ = position.z / 70.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying float vZ; uniform float uA; void main() { gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * uA * (1.0 - vZ) * (1.0 - vZ), 1.0); }',
      });
      this.own.push(geo);
      for (const r of [0, Math.PI]) {
        const m = new THREE.Mesh(geo, mat);
        m.rotation.y = r;
        m.renderOrder = 6;
        beam.add(m);
      }
      beam.position.y = 16.2;
      g.add(beam);
      this.move.push((t) => (beam.rotation.y = t * 0.6));
    }
    const isle = this.place(26, 130, 7, (o) => (o.over < 1.4 ? -1e9 : 16 - o.d * 0.1));
    if (isle) {
      const p = new Pile('rock');
      idol(
        p,
        stone(0x6a665c, 0xb4ac98, 0x5f7a30, 0.8),
        stone(0x34342e, 0x55534a, null),
        0x1c1a18,
        stone(0xb8862e, 0xe0b24e, null),
        new THREE.Matrix4(),
      );
      this.mesh(p, this.group(isle.x, isle.lo - 0.4, isle.z, this.facing(isle.x, isle.z), 0.85));
    }
    // sails
    const cols = [
      [0x1f5f8f, 0xd8402c],
      [0x8a2a20, 0x2a8fa0],
      [0xf0b63a, 0x3a5fa0],
      [0x2c6e4a, 0xe08a2a],
    ];
    for (let i = 0; i < (this.hi ? 5 : 3); i++) {
      const s = this.place(15, 120, 8, (o) =>
        o.up > land.liquid - 1.6
          ? -1e9
          : 10 + (o.up - o.lo) * 1.2 - o.d * 0.05 - (i < 2 ? Math.abs(o.d - 24) * 0.3 : 0),
      );
      if (!s) continue;
      const p = new Pile();
      boat(p, cols[i % 4][0], cols[i % 4][1], i % 2 === 0);
      const g = this.mesh(p, this.group(s.x, land.liquid, s.z)),
        yaw = this.rnd() * TAU,
        f = this.rnd() * 9;
      this.move.push((t) => {
        g.position.y = land.liquid + 0.1 + Math.sin(t * 0.8 + f) * 0.14;
        g.rotation.set(
          Math.sin(t * 0.7 + f) * 0.045,
          yaw + Math.sin(t * 0.07 + f) * 0.5,
          Math.sin(t * 0.9 + f * 2) * 0.07,
        );
      });
    }
    // buoys
    const p = new Pile();
    p.add(put(new THREE.CylinderGeometry(0.62, 0.45, 0.5, 14), 0, 0.05, 0), 0xc22a20);
    p.add(put(new THREE.ConeGeometry(0.42, 1.5, 12), 0, 1.0, 0), 0xf5f1e8);
    p.add(put(new THREE.CylinderGeometry(0.27, 0.34, 0.4, 12), 0, 0.85, 0), 0xc22a20);
    p.add(put(new THREE.SphereGeometry(0.14, 8, 6), 0, 1.85, 0), 0xffd070, 'glow');
    const B = [];
    for (let i = 0; i < 40 && B.length < (this.hi ? 9 : 5); i++) {
      const s = land.spot(7, 22, {});
      if (s && land.height(s.x, s.z) < land.liquid - 1) B.push([s.x, s.z, this.rnd() * 9]);
    }
    if (B.length)
      for (const k of ['solid', 'glow']) {
        const g = p.geo(k);
        this.own.push(g);
        const m = new THREE.InstancedMesh(g, this.m[k], B.length);
        m.frustumCulled = false;
        this.root.add(m);
        this.own.push({ dispose: () => m.dispose() });
        this.move.push((t) => {
          B.forEach(([x, z, f], i) =>
            m.setMatrixAt(
              i,
              M.compose(
                P.set(x, land.liquid + 0.05 + Math.sin(t * 1.1 + f) * 0.12, z),
                Q.setFromEuler(E.set(Math.sin(t * 1.3 + f) * 0.16, f, Math.cos(t * 1.1 + f) * 0.16)),
                S.setScalar(1.15),
              ),
            ),
          );
          m.instanceMatrix.needsUpdate = true;
        });
      }
    this.dolphins();
    this.birds('bird', this.hi ? 26 : 12, {
      near: 6,
      far: 70,
      y: [3.5, 17],
      r: [8, 26],
      v: 8,
      size: [0.75, 1.05],
      flap: 7,
      col: [0xffffff, 0xf2f2ee, 0xe6e8ea],
    });
  }
  dolphins() {
    const { land } = this;
    const L = [];
    const skin = (x, y, z, c) => c.setHex(0x3c5a70).lerp(C(0xdfe8ea), ss(0.02, -0.16, y));
    L.push(
      paint(
        limb(
          [
            [0, 0, -1.25, 0.06],
            [0, 0.03, -0.9, 0.13],
            [0, 0.02, -0.3, 0.27],
            [0, 0, 0.25, 0.32],
            [0, 0, 0.7, 0.27],
            [0, 0.0, 0.98, 0.16],
            [0, -0.04, 1.1, 0.085],
            [0, -0.06, 1.34, 0.05],
            [0, -0.06, 1.38, 0.005],
          ],
          14,
        ),
        skin,
      ),
    );
    const fin = (pts, m) => {
      const s = new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])));
      const g = new THREE.ExtrudeGeometry(s, {
        depth: 0.03,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 1,
      }).translate(0, 0, -0.015);
      return paint(g.applyMatrix4(m), (x, y, z, c) => c.setHex(0x34506a));
    };
    L.push(
      fin(
        [
          [-0.22, 0],
          [0.2, 0],
          [-0.16, 0.36],
        ],
        new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(0, 0.26, 0.05),
      ),
    );
    for (const s of [-1, 1]) {
      L.push(
        fin(
          [
            [-0.14, 0],
            [0.14, 0],
            [-0.18, 0.42],
          ],
          new THREE.Matrix4()
            .makeRotationFromEuler(new THREE.Euler(0, -Math.PI / 2, s * 2.1, 'ZYX'))
            .setPosition(s * 0.24, -0.12, 0.45),
        ),
      );
      L.push(
        fin(
          [
            [0, 0],
            [0.3, 0.06],
            [0.5, -0.24],
            [0.1, -0.12],
          ],
          new THREE.Matrix4()
            .makeRotationFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
            .scale(new THREE.Vector3(s, 1, 1))
            .setPosition(0, 0, -1.2),
        ),
      );
      L.push(tint(put(new THREE.SphereGeometry(0.028, 8, 6), s * 0.18, 0.05, 0.93), 0x0b0b0c));
    }
    const g = mergeGeometries(
      L.map((q) => {
        q = q.index ? q.toNonIndexed() : q;
        for (const a of Object.keys(q.attributes))
          if (!['position', 'normal', 'color'].includes(a)) q.deleteAttribute(a);
        return q;
      }),
    );
    this.own.push(g);
    const D = [];
    for (let i = 0; i < 60 && D.length < (this.hi ? 7 : 4); i++) {
      const s = land.spot(8, 26, {});
      if (!s) continue;
      const a = this.rnd() * TAU,
        x1 = s.x + Math.sin(a) * 6,
        z1 = s.z + Math.cos(a) * 6;
      if (land.dist(x1, z1) < 7 || Math.max(land.height(s.x, s.z), land.height(x1, z1)) > land.liquid - 1.6)
        continue;
      D.push({
        x: s.x,
        z: s.z,
        a,
        ph: this.rnd() * 7,
        per: 5 + this.rnd() * 4,
        h: 1.8 + this.rnd() * 1.4,
        up: false,
      });
    }
    if (!D.length) return;
    const m = new THREE.InstancedMesh(g, this.m.solid, D.length);
    m.frustumCulled = false;
    this.root.add(m);
    this.own.push({ dispose: () => m.dispose() });
    this.move.push((t) => {
      D.forEach((d, i) => {
        const u = ((t + d.ph) % d.per) / 1.5;
        const out = u > 0 && u < 1;
        if (out !== d.up) {
          d.up = out;
          const k = out ? 0.6 : 5.4;
          if (this.splash && t > 0)
            this.splash(d.x + Math.sin(d.a) * k, land.liquid, d.z + Math.cos(d.a) * k, 0.8);
        }
        const v = clamp(u, 0, 1);
        const y = out ? -0.7 + Math.sin(v * Math.PI) * (d.h + 0.7) : -3;
        m.setMatrixAt(
          i,
          M.compose(
            P.set(d.x + Math.sin(d.a) * v * 6, land.liquid + y, d.z + Math.cos(d.a) * v * 6),
            Q.setFromEuler(E.set(-Math.cos(v * Math.PI) * 0.95, d.a, 0, 'YXZ')),
            S.setScalar(1.25),
          ),
        );
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }
  desert() {
    const { land } = this;
    const r = this.place(24, 100, 8, (o) => (o.h > land.low + 2 ? -1e9 : 16 - o.d * 0.12));
    if (r) {
      const p = new Pile('beds');
      const layers = (a, b) => (x, y, z, c) =>
        c
          .setHex(a)
          .lerp(
            C(b),
            ss(0.35, 0.65, vn(y * 1.4 + vn(x * 0.4 + 5, z * 0.4 + 5) * 1.6 + 7, 3.3)) * 0.75 +
              vn(x * 2 + 9, y * 2 + z * 2 + 9) * 0.25,
          );
      idol(p, layers(0xa8542c, 0xe0935a), layers(0x5c2a18, 0x7c3c22), 0x1b0e08, layers(0xc88a3a, 0xe8b45a));
      // it sits on a stepped block of the same rock
      p.add(put(box(12, 6, 12, 0.3), 0, -2.9, 0.4), layers(0x9a4c28, 0xd8874e));
      p.add(put(box(9.6, 0.7, 9.8, 0.16), 0, 0.1, 0.4), layers(0x8a4022, 0xc87a48));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + this.rnd() * 0.4,
          s = 0.5 + this.rnd() * 0.9;
        p.add(
          put(
            new THREE.DodecahedronGeometry(s, 1),
            Math.sin(a) * (7.6 + this.rnd() * 2),
            -0.7,
            Math.cos(a) * (7.6 + this.rnd() * 2),
            this.rnd() * 3,
            this.rnd() * 3,
            0,
            [1, 0.7, 1],
          ),
          layers(0x8a4022, 0xc87a48),
        );
      }
      this.mesh(p, this.group(r.x, r.lo + 0.2, r.z, this.facing(r.x, r.z), 1.25));
    }
    // arches the wind has left standing
    for (let i = 0; i < (this.hi ? 3 : 2); i++) {
      const a = this.place(26, 130, 12, (o) => (o.h > land.low + 4 ? -1e9 : 16 - o.d * 0.06));
      if (!a) continue;
      const R = 9 + this.rnd() * 5,
        pts = [];
      for (let k = 0; k <= 40; k++) {
        const t = (k / 40) * Math.PI;
        pts.push([
          -Math.cos(t) * R * (1 + 0.05 * Math.sin(k * 0.5)),
          Math.sin(t) * R * 1.15 - 4 + Math.sin(k * 0.85) * 0.3,
          Math.sin(k * 0.4) * 0.7,
          lerp(4.4, 2.1, Math.pow(Math.sin(t), 0.7)) * (0.85 + 0.3 * vn(k * 0.35 + 3, i + 5)),
        ]);
      }
      // rings round the arch, roughened and layered
      const g = new THREE.CylinderGeometry(1, 1, 1, this.hi ? 26 : 16, pts.length - 1, true);
      const q = g.attributes.position,
        W = (this.hi ? 26 : 16) + 1;
      for (let k = 0; k < q.count; k++) {
        const j = Math.floor(k / W),
          [cx, cy, cz, r] = pts[j],
          t = (j / (pts.length - 1)) * Math.PI,
          w = ((k % W) / (W - 1)) * TAU;
        const x = cx - Math.cos(t) * Math.cos(w) * r,
          y = cy + Math.sin(t) * Math.cos(w) * r;
        const e =
          r *
          (0.86 +
            0.34 * vn(Math.cos(w) * 1.7 + j * 0.35 + 20, Math.sin(w) * 1.7 + 20) +
            (Math.sin(y * 2.1) > 0.2 ? 0.05 : -0.03));
        q.setXYZ(k, lerp(cx, x, e / r), lerp(cy, y, e / r), cz + Math.sin(w) * e);
      }
      g.computeVertexNormals();
      const p = new Pile('beds');
      p.add(g, (x, y, z, c) =>
        c
          .setHex(0x9a4424)
          .lerp(
            C(0xe39a62),
            ss(0.3, 0.7, vn(y * 0.8 + vn(x * 0.2 + 5, z * 0.2 + 5) + 7, 1.7)) * 0.8 +
              0.2 * vn(x + 9, y * 2 + z + 9),
          ),
      );
      this.mesh(p, this.group(a.x, a.lo, a.z, this.facing(a.x, a.z) + (this.rnd() - 0.5) * 0.9));
    }
    this.birds('bird', this.hi ? 9 : 5, {
      near: 8,
      far: 60,
      y: [12, 28],
      r: [10, 26],
      v: 7,
      size: [1.1, 1.6],
      flap: 4,
      col: [0x2a211d, 0x3a2c26],
    });
  }
  lava() {
    const { land } = this;
    const r = this.place(24, 110, 7, (o) => (o.over < 0.6 ? -1e9 : 16 - o.d * 0.1));
    if (r) {
      const p = new Pile('rock');
      const fire = C(0xff5a18);
      const ob = (x, y, z, c) =>
        c
          .setHex(0x2c252e)
          .lerp(C(0x7a6670), Math.pow(vn(x * 1.2 + 9, y * 1.2 + z * 0.8 + 9), 2))
          .lerp(fire, 0.4 * ss(5.5, -1, y));
      idol(p, ob, 0x0b090b, 0xff5a10, 0x3a2c22);
      // cracks that glow
      for (let i = 0; i < 26; i++) {
        const a = this.rnd() * TAU,
          y = 1 + this.rnd() * 5;
        const k = Math.sqrt(Math.max(0.05, 1 - ((y - 3.3) / 3.75) ** 2));
        p.add(
          put(
            box(0.09, 0.5 + this.rnd() * 1.1, 0.06, 0.01),
            Math.sin(a) * 3.1 * k,
            y,
            Math.cos(a) * 2.92 * k - 0.2,
            0,
            a,
            (this.rnd() - 0.5) * 1.6,
          ),
          0xff4a08,
          'glow',
        );
      }
      p.add(put(new THREE.CylinderGeometry(6.2, 7.5, 7, 9), 0, -3.3, 0.5), ob);
      this.mesh(p, this.group(r.x, r.lo + 0.2, r.z, this.facing(r.x, r.z), 1.15));
    }
    this.falls(this.hi ? 4 : 2, 2.6, true);
    // the mountain spits
    const c = land.cone;
    if (c) {
      const n = this.hi ? 260 : 110,
        s = new Float32Array(n * 3),
        q = this.rnd;
      for (let i = 0; i < n * 3; i++) s[i] = q();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(s, 3));
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uT: { value: 0 },
          uH: { value: 600 },
          uO: { value: V(c.x, land.height(c.x, c.z) + 2, c.z) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying float vA; uniform float uT, uH; uniform vec3 uO;
void main() { float per = 3.6; float k = fract(position.x + uT / per); float t = k * per;
  float burst = 0.55 + 0.45 * sin(floor(position.x + uT / per) * 1.7 + 1.0);
  vec3 v = vec3((position.y - 0.5) * 17.0, 26.0 + 16.0 * position.z, (fract(position.y * 37.0) - 0.5) * 17.0) * (0.6 + 0.5 * burst);
  vec3 p = uO + v * t - vec3(0.0, 8.5, 0.0) * t * t;
  vA = (1.0 - k) * (1.0 - k) * 1.5;
  vec4 q = viewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp((0.8 + 1.6 * position.z) * uH / max(1.0, -q.z), 2.0, 40.0); gl_Position = projectionMatrix * q; }`,
        fragmentShader:
          'varying float vA; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.3 + 0.35 * vA, 0.05) * vA * (1.0 - r), 1.0); }',
      });
      const o = new THREE.Points(g, m);
      o.frustumCulled = false;
      o.renderOrder = 4;
      this.points(o);
      this.points(
        steam(
          [
            [c.x, land.height(c.x, c.z) + 6, c.z, 46, 120],
            [c.x + 8, land.height(c.x, c.z) + 10, c.z, 60, 150],
          ],
          0x2c2024,
          1.5,
          this.hi,
        ),
      );
    }
    // bubbles on the melt
    const N = this.hi ? 46 : 20,
      B = [];
    for (let i = 0; i < 200 && B.length < N; i++) {
      const s = land.spot(1, 26, {});
      if (s && land.height(s.x, s.z) < land.liquid - 0.6)
        B.push([s.x, s.z, this.rnd(), 0.35 + this.rnd() * 0.9, 1.6 + this.rnd() * 2.6]);
    }
    if (B.length) {
      const g = new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2);
      paint(g, (x, y, z, k) => k.setRGB(1.5, 0.42, 0.05).lerp(C(0x2a0a04), ss(0.2, 0.95, y)));
      this.own.push(g);
      const m = new THREE.InstancedMesh(g, this.m.glow, B.length);
      m.frustumCulled = false;
      this.root.add(m);
      this.own.push({ dispose: () => m.dispose() });
      this.move.push((t) => {
        B.forEach(([x, z, f, s, per], i) => {
          const k = (t / per + f) % 1;
          const a = k < 0.72 ? Math.pow(Math.max(0, k) / 0.72, 0.6) : k < 0.78 ? 1.12 : 0;
          m.setMatrixAt(
            i,
            M.compose(
              P.set(x, land.liquid - 0.06, z),
              Q.identity(),
              S.set(s * a + 1e-4, s * a * 0.75 + 1e-4, s * a + 1e-4),
            ),
          );
        });
        m.instanceMatrix.needsUpdate = true;
      });
    }
    this.birds('bat', this.hi ? 22 : 10, {
      near: 6,
      far: 50,
      y: [4, 16],
      r: [6, 18],
      v: 8,
      size: [0.5, 0.8],
      flap: 13,
      col: [0x2a1c20, 0x1c1418],
    });
  }

  update(t, cam, h) {
    for (const f of this.move) f(t);
    const H = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    for (const o of this.pts) {
      o.material.uniforms.uT.value = t + 50;
      o.material.uniforms.uH.value = H;
    }
    if (this.wing) wingMat(this.sky).userData.u.uT.value = t;
    if (this.run) this.run.userData.u.value = t;
  }
  dispose() {
    this.root.removeFromParent();
    for (const o of this.own) o.dispose();
  }
}
