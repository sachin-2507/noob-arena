// A longboarder: the arena's people (human.js) with three more pairs of joints (chest, wrists, ankles), a helmet, a
// printed shirt and a board. Nothing is played back from a file: every frame the hips, chest and hands are put where
// the ride wants them and the arms and legs are solved to reach, so the feet never leave the deck.
// Forward is +z, the rider's left is +x. Regular stance: left foot in front.
import { clamp, lerp, damp, sm, mulberry } from './road.js';
import { blob } from './fx.js';
/* global REAL, HUMAN */

const V3 = THREE.Vector3;
const Q4 = THREE.Quaternion;
const PI = Math.PI;
const D = PI / 180;
const SC = 0.93; // how big human.js makes people
const DECK = 0.112; // top of the deck over the road
const { RIG } = HUMAN;
const CHEST = 0.27; // where the back bends a second time

/* ---------- things that stay sharp when the world streaks past (post.js reads the alpha) ---------- */
/** 0 while post.js draws; 1 when the picture goes straight to the screen, where alpha means see-through. */
export const SOLID = { value: 1 };
export function sharpen(m) {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    before.call(this, sh, r);
    sh.uniforms.hbSolid = SOLID;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float hbSolid;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = hbSolid;');
  };
  m.customProgramCacheKey = function () {
    return `${key.call(this)}|sharp`;
  };
  m.needsUpdate = true;
  return m;
}

/* ================================ the board ================================ */
const boards = new Map();
function boardGeo(wheel) {
  if (boards.has(wheel)) return boards.get(wheel);
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  const { C } = REAL;
  const put = (g, c, m) => {
    const q = g.index ? g : g;
    const p = q.attributes.position;
    const n = q.attributes.normal;
    const base = pos.length / 3;
    const v = new V3();
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pos, pos.length);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nor, nor.length);
      const k = typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i), n.getY(i)) : c;
      col.push(k.r, k.g, k.b);
    }
    if (q.index) for (let i = 0; i < q.index.count; i++) idx.push(base + q.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
  };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(
      new V3(x, y, z),
      new Q4().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new V3(sx, sy, sz),
    );
  /* the deck: a long outline, dished across, its nose and tail turned up */
  const L = 0.5;
  const half = (z) =>
    0.121 *
    Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(z) - 0.33) / (L - 0.33)) ** 2.4)) *
    (1 - 0.1 * Math.exp(-(((Math.abs(z) - 0.33) / 0.05) ** 2)));
  const rise = (z, x) => 0.034 * sm(0.34, 0.52, Math.abs(z)) + 0.35 * x * x;
  const NZ = 44;
  const NX = 8;
  const grip = C('#131313');
  const gripHi = C('#1f1e1d');
  const ply = C('#b98a55');
  const under = C('#c9a878');
  const sheet = (top) => {
    const g = new THREE.BufferGeometry();
    const p = [];
    const id = [];
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const z = lerp(-L, L, j / NZ);
        const x = (i / NX - 0.5) * 2 * half(z);
        p.push(x, rise(z, x) + (top ? 0 : -0.0125), z);
        if (j < NZ && i < NX) {
          const a = j * (NX + 1) + i;
          const b = a + NX + 1;
          if (top) id.push(a, b, a + 1, a + 1, b, b + 1);
          else id.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(id);
    g.computeVertexNormals();
    return g;
  };
  const r = mulberry(3);
  const y0 = DECK;
  put(sheet(true), () => (r() > 0.6 ? gripHi : grip), M(0, y0, 0));
  put(
    sheet(false),
    (x, y, z) => (Math.abs(z) < 0.2 && Math.abs(x) < 0.05 ? C('#c4472b') : under),
    M(0, y0, 0),
  );
  {
    const g = new THREE.BufferGeometry();
    const p = [];
    const id = [];
    const ring = [];
    for (let j = 0; j <= NZ; j++) ring.push([half(lerp(-L, L, j / NZ)), lerp(-L, L, j / NZ)]);
    for (let j = NZ; j >= 0; j--) ring.push([-half(lerp(-L, L, j / NZ)), lerp(-L, L, j / NZ)]);
    ring.forEach(([x, z], i) => {
      p.push(x, rise(z, x), z, x, rise(z, x) - 0.0125, z);
      const a = i * 2;
      const b = ((i + 1) % ring.length) * 2;
      id.push(a, a + 1, b, b, a + 1, b + 1);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(id);
    g.computeVertexNormals();
    put(g, ply, M(0, y0, 0));
  }
  /* trucks and wheels */
  const metal = C('#8d9196');
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
  const prof = [
    [0.0, -0.5],
    [0.62, -0.5],
    [0.9, -0.44],
    [1, -0.3],
    [1, 0.3],
    [0.9, 0.44],
    [0.62, 0.5],
    [0, 0.5],
  ].map(([a, b]) => new THREE.Vector2(a, b));
  const tyre = new THREE.LatheGeometry(prof, 22);
  const w = C(wheel);
  const core = C('#e8e4da');
  for (const s of [1, -1]) {
    const z = s * 0.315;
    put(box, metal, M(0, y0 - 0.019, z, 0, 0, 0, 0.055, 0.008, 0.085));
    put(box, metal, M(0, y0 - 0.036, z - s * 0.012, s * 0.5, 0, 0, 0.04, 0.03, 0.045));
    put(cyl, metal, M(0, 0.047, z, 0, 0, PI / 2, 0.013, 0.17, 0.013));
    put(cyl, C('#5d6064'), M(0, 0.043, z, 0, 0, PI / 2, 0.004, 0.265, 0.004));
    for (const x of [1, -1]) {
      put(tyre, w, M(x * 0.107, 0.043, z, 0, 0, PI / 2, 0.043, 0.056, 0.043));
      put(cyl, core, M(x * 0.107, 0.043, z, 0, 0, PI / 2, 0.021, 0.0575, 0.021));
      put(cyl, C('#26282b'), M(x * 0.107, 0.043, z, 0, 0, PI / 2, 0.009, 0.0595, 0.009));
      for (const o of [-0.026, 0.026])
        put(cyl, metal, M(x * 0.021, y0 + 0.001, z + o, 0, 0, 0, 0.004, 0.004, 0.004));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  boards.set(wheel, g);
  return g;
}
let boardM = null;
const boardMat = () =>
  (boardM ||= sharpen(
    REAL.patch(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.82,
        metalness: 0,
        envMapIntensity: 0.5,
        side: THREE.DoubleSide,
      }),
      {},
    ),
  ));

/* ================================ the helmet ================================ */
let shellG = null;
/** A full-face shell round the head, its neck open, a lip at the back. */
function shellGeo() {
  if (shellG) return shellG;
  const g = new THREE.SphereGeometry(1, 48, 36, 0, PI * 2, 0, PI * 0.8);
  const p = g.attributes.position;
  const v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const back = Math.max(0, -v.z);
    const jaw = Math.max(0, v.z) * sm(0.1, -0.6, v.y);
    const k = 1 + 0.075 * back * Math.exp(-(((v.y + 0.12) / 0.2) ** 2)) + jaw * 0.13;
    v.x *= 0.141 * k * (1 - 0.1 * jaw);
    v.y *= v.y < 0 ? 0.176 : 0.168;
    v.z *= 0.17 * k;
    p.setXYZ(i, v.x, v.y + 0.008, v.z + 0.004);
  }
  g.computeVertexNormals();
  // (the seam at the back: the same normal on both sides)
  const n = g.attributes.normal;
  for (let j = 0; j <= 36; j++) {
    const a = j * 49;
    const b = a + 48;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return (shellG = g);
}
function helmetMat({ a, b, c }) {
  const m = new THREE.MeshPhysicalMaterial({
    roughness: 0.34,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    side: THREE.DoubleSide,
    envMapIntensity: 1.1,
  });
  const u = { cA: { value: REAL.C(a) }, cB: { value: REAL.C(b) }, cC: { value: REAL.C(c) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vH; uniform vec3 cA, cB, cC; float hbV;\nfloat hbE( float d ) { float w = fwidth( d ) + 0.0004; return smoothstep( - w, w, d ); }',
      )
      .replace(
        '#include <color_fragment>',
        `
{
  float x = abs( vH.x ); vec3 c = cA;
  c = mix( c, cB, hbE( 0.027 - abs( x - 0.043 ) ) * hbE( vH.y + 0.075 ) );
  c = mix( c, cC, hbE( - 0.078 - vH.y ) );
  c = mix( c, vec3( 0.012 ), hbE( 0.004 - abs( vH.y + 0.078 ) ) );
  // the opening: a dark visor in a black rubber edge
  vec2 q = vec2( x / 0.135, ( vH.y - 0.012 ) / 0.056 );
  float o = 1.0 - pow( pow( q.x, 6.0 ) + pow( abs( q.y ), 4.0 ), 0.25 );
  float f = step( 0.0, vH.z );
  hbV = hbE( o - 0.06 ) * f;
  c = mix( c, vec3( 0.012 ), hbE( o ) * f );
  c = mix( c, vec3( 0.02, 0.021, 0.024 ), hbV );
  if ( ! gl_FrontFacing ) c = vec3( 0.012 );
  diffuseColor.rgb = c;
}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, 0.06, hbV );');
  };
  m.customProgramCacheKey = () => 'hb-helmet';
  return sharpen(REAL.patch(m, {}));
}

/* ================================ prints ================================ */
const ART = {
  dusk(g, w) {
    const cx = w / 2;
    const cy = w * 0.36;
    const R = w * 0.27;
    g.save();
    g.beginPath();
    g.arc(cx, cy, R, PI, 0);
    g.lineTo(cx + R, cy + R * 0.55);
    g.lineTo(cx - R, cy + R * 0.55);
    g.clip();
    ['#8e1f1d', '#c2341f', '#e2611f', '#f0912a', '#f8c04a'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(cx, cy + R * 0.16, R * (1.12 - i * 0.2), 0, 7);
      g.fill();
    });
    g.fillStyle = '#23211f';
    g.beginPath();
    for (const [x, y] of [
      [-1.1, 0.6],
      [-0.62, 0.16],
      [-0.38, 0.3],
      [0.05, -0.12],
      [0.3, 0.2],
      [0.5, 0.06],
      [1.1, 0.6],
    ])
      g.lineTo(cx + x * R, cy + y * R);
    g.fill();
    g.restore();
    text(g, 'LONG DUSK', cx, w * 0.67, w * 0.125, '#cf4f22');
    text(g, 'DOWNHILL CLUB', cx, w * 0.78, w * 0.052, '#5b534b');
  },
  wave(g, w) {
    g.strokeStyle = '#e9e2d0';
    g.lineWidth = w * 0.022;
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      for (let x = 0.16; x <= 0.84; x += 0.01)
        g.lineTo(x * w, (0.24 + i * 0.062 + Math.sin(x * 11 + i * 0.55) * 0.026) * w);
      g.stroke();
    }
    g.fillStyle = '#e06a4a';
    g.beginPath();
    g.arc(w * 0.62, w * 0.17, w * 0.07, 0, 7);
    g.fill();
    text(g, 'SLOW WAVE', w / 2, w * 0.8, w * 0.115, '#e9e2d0');
  },
  moon(g, w) {
    g.fillStyle = '#23262e';
    g.beginPath();
    g.arc(w / 2, w * 0.36, w * 0.27, 0, 7);
    g.fill();
    g.fillStyle = '#efe6cf';
    g.beginPath();
    g.arc(w * 0.56, w * 0.3, w * 0.12, 0, 7);
    g.fill();
    g.fillStyle = '#23262e';
    g.beginPath();
    g.arc(w * 0.605, w * 0.28, w * 0.105, 0, 7);
    g.fill();
    const r = mulberry(8);
    g.fillStyle = '#efe6cf';
    for (let i = 0; i < 26; i++)
      g.fillRect(w * (0.3 + r() * 0.4), w * (0.16 + r() * 0.3), 2 + r() * 2, 2 + r() * 2);
    g.beginPath();
    for (const [x, y] of [
      [0.25, 0.47],
      [0.36, 0.4],
      [0.45, 0.46],
      [0.58, 0.38],
      [0.75, 0.47],
      [0.66, 0.58],
      [0.5, 0.63],
      [0.34, 0.58],
    ])
      g.lineTo(x * w, y * w);
    g.fillStyle = '#a23e24';
    g.fill();
    text(g, 'NIGHT SHIFT', w / 2, w * 0.79, w * 0.11, '#23262e');
  },
  noob(g, w) {
    text(g, 'NOOB', w / 2, w * 0.36, w * 0.27, '#f6f2ec');
    text(g, 'ARENA', w / 2, w * 0.58, w * 0.222, '#ff4338');
    text(g, 'NO BRAKES', w / 2, w * 0.76, w * 0.07, '#b9b3aa');
  },
};
function text(g, t, x, y, size, color) {
  g.fillStyle = color;
  g.font = `900 ${size}px "Arial Black", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, x, y);
}
const prints = new Map();
function printMat(art) {
  if (prints.has(art)) return prints.get(art);
  const map = REAL.canvas(512, 512, (g, w) => {
    ART[art](g, w);
    // washed a hundred times: the ink has cracked
    g.globalCompositeOperation = 'destination-out';
    const r = mulberry(2);
    for (let i = 0; i < 900; i++) {
      g.globalAlpha = 0.3 + r() * 0.6;
      g.fillRect(r() * w, r() * w, 1 + r() * 2, 1 + r() * 3);
    }
  });
  map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.5,
    roughness: 0.85,
    envMapIntensity: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  sharpen(REAL.patch(m, {}));
  prints.set(art, m);
  return m;
}

/* ================================ solving arms and legs ================================ */
const [a1, a2, a3, a4, a5] = [0, 0, 0, 0, 0].map(() => new V3());
const [q1, q2, q3] = [0, 0, 0].map(() => new Q4());
const m1 = new THREE.Matrix4();
/**
 * Turns `up` (and bends `low`) so that a limb of lengths A + B that starts at `from` ends at `to`; the joint between
 * points towards `pole`. All in the space of the person's root. dir: 1 for a knee, -1 for an elbow. parent: how the
 * thing the limb hangs from is turned. Leaves the turn of the lower half in out.
 */
function reach(up, low, from, to, pole, A, B, dir, parent, out) {
  a1.subVectors(to, from);
  const len = clamp(a1.length(), 0.08, (A + B) * 0.998);
  a1.normalize();
  a2.copy(pole).addScaledVector(a1, -pole.dot(a1));
  if (a2.lengthSq() < 1e-6) a2.set(0, 0, 1);
  a2.normalize();
  const c = clamp((A * A + len * len - B * B) / (2 * A * len), -1, 1);
  const s = Math.sqrt(1 - c * c);
  a3.copy(a1).multiplyScalar(c).addScaledVector(a2, s); // along the upper half
  a4.copy(a2).multiplyScalar(c).addScaledVector(a1, -s).multiplyScalar(dir); // its front
  a3.negate();
  a5.crossVectors(a3, a4);
  q1.setFromRotationMatrix(m1.makeBasis(a5, a3, a4));
  up.quaternion.copy(q2.copy(parent).invert()).multiply(q1);
  const k = PI - Math.acos(clamp((A * A + B * B - len * len) / (2 * A * B), -1, 1));
  low.rotation.set(dir * k, 0, 0);
  out.copy(q1).multiply(low.quaternion);
}

/* ================================ how to stand ================================ */
// Hands: in the chest's own space (x out to the left, y up from the middle of the back, z in front).
const P0 = {
  board: 0,
  hx: 0.02,
  hy: 0.83,
  hz: -0.02,
  hyaw: -52,
  hpit: 6,
  hrol: 0,
  spit: 9,
  syaw: 22,
  srol: 0,
  cpit: 6,
  cyaw: 20,
  crol: 0,
  lx: 0.42,
  ly: -0.12,
  lz: 0.1,
  rx: -0.42,
  ry: -0.14,
  rz: 0.12,
  gx: 0,
  gy: 0,
  gz: 0,
  gl: 0,
  gr: 0, // a hand on the road: where, and which
  f: 0.29,
  fy: -58,
  ry2: -82,
  hdy: 0,
  hdp: 0,
};
export const POSES = {
  stand: P0,
  // leaning into a bend: the outside arm goes up and back, the inside one hangs down
  left: {
    ...P0,
    hy: 0.79,
    hyaw: -46,
    spit: 8,
    cpit: 4,
    cyaw: 28,
    crol: 6,
    lx: 0.33,
    ly: -0.24,
    lz: 0.16,
    rx: -0.5,
    ry: 0.36,
    rz: -0.12,
    hdy: 14,
  },
  right: {
    ...P0,
    hy: 0.8,
    hyaw: -52,
    spit: 8,
    cpit: 4,
    cyaw: 14,
    crol: -6,
    lx: 0.5,
    ly: 0.4,
    lz: -0.14,
    rx: -0.32,
    ry: -0.24,
    rz: 0.14,
    hdy: -14,
  },
  // chest on the knee, hands behind the back
  tuck: {
    ...P0,
    hx: 0.03,
    hy: 0.755,
    hz: -0.13,
    hyaw: -30,
    hpit: 26,
    spit: 38,
    syaw: 18,
    cpit: 22,
    cyaw: 12,
    lx: 0.05,
    ly: -0.42,
    lz: -0.12,
    rx: -0.035,
    ry: -0.44,
    rz: -0.13,
    f: 0.25,
    fy: -44,
    ry2: -66,
    hdp: 6,
  },
  // the board across the road, low on the inside, one glove down
  slideL: {
    ...P0,
    board: 76,
    hx: 0.24,
    hy: 0.38,
    hz: -0.17,
    hyaw: 4,
    hpit: 14,
    hrol: -7,
    spit: 16,
    syaw: 6,
    srol: -15,
    cpit: 12,
    cyaw: 8,
    crol: -11,
    lx: 0.4,
    ly: -0.3,
    lz: 0.05,
    rx: -0.52,
    ry: 0.02,
    rz: 0.2,
    gx: 0.78,
    gy: 0.092,
    gz: 0.02,
    gl: 1,
    f: 0.28,
    fy: -52,
    ry2: -84,
    hdy: 14,
  },
  slideR: {
    ...P0,
    board: 103,
    hx: -0.24,
    hy: 0.38,
    hz: -0.17,
    hyaw: -4,
    hpit: 14,
    hrol: 7,
    spit: 16,
    syaw: -6,
    srol: 15,
    cpit: 12,
    cyaw: -8,
    crol: 11,
    lx: 0.52,
    ly: 0.02,
    lz: 0.2,
    rx: -0.4,
    ry: -0.3,
    rz: 0.05,
    gx: -0.78,
    gy: 0.092,
    gz: 0.02,
    gr: 1,
    f: 0.28,
    fy: -96,
    ry2: -128,
    hdy: -14,
  },
  // standing by, one foot on the ground
  wait: {
    ...P0,
    hx: -0.1,
    hy: 0.915,
    hz: -0.02,
    hyaw: -24,
    hpit: 0,
    spit: 2,
    syaw: 8,
    cpit: 2,
    cyaw: 8,
    lx: 0.27,
    ly: -0.27,
    lz: 0.05,
    rx: -0.27,
    ry: -0.27,
    rz: 0.03,
    f: 0.2,
    fy: -22,
    ry2: -34,
    hdy: 6,
  },
  push: {
    ...P0,
    hx: -0.03,
    hy: 0.85,
    hz: 0.06,
    hyaw: -10,
    hpit: 14,
    spit: 16,
    syaw: 4,
    cpit: 10,
    cyaw: 4,
    lx: 0.36,
    ly: -0.14,
    lz: 0.24,
    rx: -0.36,
    ry: -0.14,
    rz: 0.2,
    f: 0.2,
    fy: -16,
    ry2: -10,
  },
};
const KEYS = Object.keys(P0);

/* ================================ a rider ================================ */
export function makeRider({
  body = 'm',
  skin = 2,
  shirt = '#d9d6cd',
  art = '',
  legs = '#2f3c55',
  helmet,
  wheels = '#d4262a',
  shoes = '#1a1a1c',
  shadow = true,
}) {
  const back = [];
  const hex = (c) => parseInt(c.slice(1), 16);
  const look = {
    ...HUMAN.look(body === 'f'),
    body,
    skin,
    hair: body === 'f' ? 'long' : 'none',
    top: 'tee',
    topCol: hex(shirt),
    bottom: 'jeans',
    botCol: hex(legs),
    shoes: 'sneakers',
    shoeCol: hex(shoes),
    gloveCol: 0x17181a,
    gearKey: `${shirt}${art}`,
    // where the back of the shirt is, for the print
    gear(add, kit) {
      const rows = 12;
      const cols = 16;
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++)
          back.push(
            kit.onTorso(
              0.115 + (0.355 * j) / rows,
              PI + (i / cols - 0.5) * 1.75,
              (kit.loose || 0.008) + 0.0035,
            ),
          );
      back.cols = cols;
      back.rows = rows;
    },
  };
  const P = HUMAN.make(look, { own: true });
  const root = new THREE.Group();
  root.add(P.root);
  P.root.rotation.order = 'YXZ';
  sharpen(REAL.patch(P.mat, {}));

  /* three more joints: the chest carries arms and head; ankles and wrists turn by themselves */
  P.root.updateMatrixWorld(true);
  const inv = P.root.matrixWorld.clone().invert();
  const chest = new THREE.Group();
  chest.position.y = CHEST;
  P.spine.add(chest);
  for (const j of [P.armL.g, P.armR.g, P.head]) {
    j.position.y -= CHEST;
    chest.add(j);
  }
  const joint = (p, y) => {
    const g = new THREE.Group();
    g.position.y = y;
    p.add(g);
    return g;
  };
  const footL = joint(P.legL.knee, -RIG.shin);
  const footR = joint(P.legR.knee, -RIG.shin);
  const handL = joint(P.armL.elbow, -RIG.fo);
  const handR = joint(P.armR.elbow, -RIG.fo);
  P.root.updateMatrixWorld(true);
  const geo = P.mesh.geometry.clone();
  {
    const si = geo.attributes.skinIndex.array;
    const sw = geo.attributes.skinWeight.array;
    const p = geo.attributes.position;
    const el = [P.armL.elbow, P.armR.elbow].map((e) =>
      new THREE.Matrix4().multiplyMatrices(inv, e.matrixWorld).invert(),
    );
    const v = new V3();
    for (let i = 0; i < p.count; i++)
      for (let k = 0; k < 3; k++) {
        const w = sw[i * 4 + k];
        if (!w) continue;
        const b = si[i * 4 + k];
        let t = 0;
        let to = 0;
        v.fromBufferAttribute(p, i);
        if (b === 1) {
          t = sm(RIG.hipY + CHEST - 0.13, RIG.hipY + CHEST + 0.13, v.y);
          to = 13;
        } else if (b === 6 || b === 8) {
          t = sm(0.135, 0.075, v.y);
          to = b === 6 ? 14 : 15;
        } else if (b === 10 || b === 12) {
          t = sm(-RIG.fo + 0.02, -RIG.fo - 0.02, v.applyMatrix4(el[b === 10 ? 0 : 1]).y);
          to = b === 10 ? 16 : 17;
        }
        if (!t) continue;
        sw[i * 4 + k] = w * (1 - t);
        si[i * 4 + 3] = to;
        sw[i * 4 + 3] += w * t;
      }
  }
  const bones = [...P.skeleton.bones, chest, footL, footR, handL, handR];
  const skel = new THREE.Skeleton(
    bones,
    bones.map((b) => new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert()),
  );
  P.skeleton.dispose();
  P.skeleton = skel;
  P.mesh.geometry = geo;
  P.mesh.bind(skel, new THREE.Matrix4());
  P.mesh.castShadow = shadow;
  P.mesh.receiveShadow = true;
  P.mesh.frustumCulled = false;

  /* the print on the back */
  let print = null;
  if (art && back.length) {
    const g = new THREE.BufferGeometry();
    const n = back.length;
    const { cols, rows } = back;
    const [pos, uv, si, sw, idx] = [[], [], [], [], []];
    const wide = back.reduce((m, q) => Math.max(m, Math.abs(q[0])), 0) * 1.02;
    back.forEach(([x, y, z], i) => {
      pos.push(x, RIG.hipY + y, z);
      const row = Math.floor(i / (cols + 1));
      const col = i % (cols + 1);
      const dir = back[row * (cols + 1)][0] > 0 ? 1 : -1;
      uv.push(dir > 0 ? col / cols : 1 - col / cols, row / rows);
      const t = sm(RIG.hipY + CHEST - 0.13, RIG.hipY + CHEST + 0.13, RIG.hipY + y);
      si.push(1, 13, 0, 0);
      sw.push(1 - t, t, 0, 0);
      if (row < rows && col < cols) {
        const [p, q] = [i, i + cols + 1];
        if (dir > 0) idx.push(p, p + 1, q, p + 1, q + 1, q);
        else idx.push(p, q, p + 1, p + 1, q, q + 1);
      }
    });
    void wide;
    void n;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx);
    g.computeVertexNormals();
    print = new THREE.SkinnedMesh(g, printMat(art));
    print.bind(skel, new THREE.Matrix4());
    print.frustumCulled = false;
    print.receiveShadow = true;
    P.root.add(print);
  }

  /* helmet, slide pucks, board */
  const hm = helmetMat(helmet);
  const hat = new THREE.Mesh(shellGeo(), hm);
  hat.castShadow = shadow;
  P.headC.add(hat);
  const pucks = [handL, handR].map((h, i) => {
    const m = new THREE.Mesh(PUCK(), boardMat());
    m.position.set(i ? 0.022 : -0.022, -0.075, 0);
    m.rotation.z = PI / 2;
    h.add(m);
    return m;
  });
  const board = new THREE.Group();
  const deck = new THREE.Mesh(boardGeo(wheels), boardMat());
  deck.castShadow = shadow;
  deck.receiveShadow = true;
  board.add(deck);
  root.add(board);
  const under = blob(0.72, 1.25, 0.5);
  under.position.y = 0.012;
  board.add(under);

  /* ---------- every frame ---------- */
  const pose = { ...P0 };
  const w = Object.fromEntries(Object.keys(POSES).map((k) => [k, 0]));
  w.stand = 1;
  const S = { lean: 0, kick: 0, bump: 0, t: Math.random() * 9, first: true };
  const hip = new V3();
  const hipQ = new Q4();
  const spQ = new Q4();
  const chQ = new Q4();
  const boardQ = new Q4();
  const [t1, t2, t3, pole] = [0, 0, 0, 0].map(() => new V3());
  const lowQ = new Q4();
  const tmpQ = new Q4();
  const eu = new THREE.Euler(0, 0, 0, 'YXZ');
  const Z = new V3(0, 0, 1);
  const Y = new V3(0, 1, 0);
  const u = 1 / SC;

  function solve(o) {
    const c = pose;
    // the board, in the root's space (metres)
    const roll = S.lean * 0.42 * (1 - w.slideL - w.slideR);
    boardQ.setFromAxisAngle(Y, c.board * D + (o.shake || 0)).multiply(tmpQ.setFromAxisAngle(Z, -roll));
    board.quaternion.copy(boardQ);
    if (o.board !== false) board.position.set(0, 0, 0);
    // hips: leaned over together with everything above them
    tmpQ.setFromAxisAngle(Z, -S.lean);
    hip.set(c.hx, c.hy + S.bump, c.hz).applyQuaternion(tmpQ);
    hipQ.setFromEuler(eu.set(c.hpit * D, c.hyaw * D, c.hrol * D, 'YXZ')).premultiply(tmpQ);
    P.hips.position.copy(hip);
    P.body.position.set(0, 0, 0);
    P.hips.quaternion.copy(hipQ);
    P.spine.rotation.order = 'YXZ';
    P.spine.rotation.set(c.spit * D, c.syaw * D, c.srol * D);
    chest.rotation.order = 'YXZ';
    chest.rotation.set(c.cpit * D, c.cyaw * D, c.crol * D);
    spQ.copy(hipQ).multiply(P.spine.quaternion);
    chQ.copy(spQ).multiply(chest.quaternion);
    // eyes on the road ahead, whatever the back does
    q3.setFromEuler(
      eu.set(c.hdp * D + (o.lookP || 0), c.hdy * D * 0.8 + (o.look || 0), S.lean * -0.45, 'YXZ'),
    );
    tmpQ.copy(chQ).invert().multiply(q3);
    // (a neck only turns so far)
    const ang = 2 * Math.acos(clamp(Math.abs(tmpQ.w), 0, 1));
    if (ang > 1.35) tmpQ.slerp(q2.identity(), 1 - 1.35 / ang);
    P.head.quaternion.copy(tmpQ);
    P.headC.rotation.set(0, 0, 0);
    // feet
    const deckY = (DECK + 0.0) * u + (RIG.hipY - RIG.thigh - RIG.shin);
    for (const s of [1, -1]) {
      const leg = s > 0 ? P.legL : P.legR;
      const foot = s > 0 ? footL : footR;
      const yaw = (s > 0 ? c.fy : c.ry2) * D;
      t1.set(0, deckY, s * c.f * u).applyQuaternion(boardQ);
      q3.copy(boardQ).multiply(tmpQ.setFromAxisAngle(Y, yaw));
      if (s < 0 && o.kick) {
        t1.lerp(o.kick.at, o.kick.k);
        q3.slerp(o.kick.q, o.kick.k);
      }
      t2.copy(leg.g.position).applyQuaternion(hipQ).add(hip);
      // knees go where the toes point, a little apart
      pole.set(s * 0.18, 0.12, 1).applyQuaternion(q3);
      reach(leg.g, leg.knee, t2, t1, pole, RIG.thigh, RIG.shin, 1, hipQ, lowQ);
      foot.quaternion.copy(lowQ).invert().multiply(q3);
    }
    // hands
    t3.set(0, CHEST, 0).applyQuaternion(spQ).add(hip);
    for (const s of [1, -1]) {
      const arm = s > 0 ? P.armL : P.armR;
      const hand = s > 0 ? handL : handR;
      const g = s > 0 ? c.gl : c.gr;
      t2.copy(arm.g.position).applyQuaternion(chQ).add(t3);
      t1.set(s > 0 ? c.lx : c.rx, s > 0 ? c.ly : c.ry, s > 0 ? c.lz : c.rz);
      t1.y += 0.2;
      if (o.sway) t1.x += o.sway * s * 0.02;
      t1.applyQuaternion(chQ).add(t3);
      if (g > 0) t1.lerp(a5.set(c.gx * u, c.gy * u, c.gz * u), g * g * (3 - 2 * g));
      pole.set(s * (0.55 + 0.7 * w.tuck), -0.25, -1 + 0.95 * w.tuck).applyQuaternion(chQ);
      reach(arm.g, arm.elbow, t2, t1, pole, RIG.up, RIG.fo, -1, chQ, lowQ);
      if (g > 0.02) {
        // palm flat on the road, fingers up
        q3.setFromEuler(eu.set(-1.15, s * 0.5, s * 0.35, 'YXZ'));
        hand.quaternion.copy(q2.identity()).slerp(tmpQ.copy(lowQ).invert().multiply(q3), g);
      } else hand.quaternion.identity();
    }
  }

  const kick = { k: 0, at: new V3(), q: new Q4() };
  const api = {
    root,
    P,
    hands: [handL, handR],
    board,
    S,
    w,
    pose,
    hat,
    /**
     * r: { steer, tuck, slide, side, push, grip, v, wob, state, t } from sim.js.
     */
    update(dt, r) {
      S.t += dt;
      const k = S.first ? 1e9 : 1;
      const sl = r.slide * r.slide * (3 - 2 * r.slide);
      const pushing = r.push > 0.02 && r.state !== 'wait' ? r.push * (1 - sl) : 0;
      const waiting = r.state === 'wait' ? 1 : 0;
      const free = (1 - sl) * (1 - r.tuck) * (1 - pushing) * (1 - waiting);
      const bend = clamp((r.grip || 0) / 7, -1, 1) * 0.75 - r.steer * 0.35;
      const go = (n, to, rate) => (w[n] = damp(w[n], to, rate * k, dt));
      go('left', free * clamp(bend), 7);
      go('right', free * clamp(-bend), 7);
      go('stand', free * (1 - Math.min(1, Math.abs(bend))), 7);
      go('tuck', r.tuck * (1 - sl) * (1 - pushing), 11);
      go('slideL', r.side > 0 ? sl : 0, 16);
      go('slideR', r.side < 0 ? sl : 0, 16);
      go('push', pushing, 8);
      go('wait', waiting, 4);
      let sum = 0;
      for (const n in w) sum += w[n];
      for (const key of KEYS) {
        let v = 0;
        for (const n in w) if (w[n] > 0.0005) v += POSES[n][key] * w[n];
        pose[key] = v / sum;
      }
      // a hand reaches the road only near the end of the way down
      const side = w.slideL > w.slideR ? 1 : -1;
      const down = sm(0.62, 0.97, (w.slideL + w.slideR) / sum);
      pose.gl = side > 0 ? down : 0;
      pose.gr = side < 0 ? down : 0;
      if (down > 0) {
        pose.gx = side * 0.78;
        pose.gy = 0.092;
        pose.gz = 0.02;
      }
      const lean =
        clamp(Math.atan((r.grip || 0) / 9.8) * 0.86, -0.62, 0.62) * (1 - 0.75 * sl) * (1 - 0.35 * r.tuck);
      S.lean = damp(S.lean, r.state === 'bail' ? 0 : lean, 9 * k, dt);
      // the road comes up through the board
      const v = r.v || 0;
      const buzz = clamp(v / 26) * 0.0035;
      S.bump =
        Math.sin(S.t * 5.1) * 0.006 * clamp(v / 12) + (Math.sin(S.t * 47) + Math.sin(S.t * 61)) * buzz * 0.5;
      const wob = r.wob || 0;
      const o = {
        shake: Math.sin(S.t * 38) * wob * wob * 0.16,
        sway: Math.sin(S.t * 2.3) + wob * Math.sin(S.t * 21) * 2.5,
        look: clamp(-(r.steer || 0) * 0.18, -0.3, 0.3) + (r.look || 0),
        lookP: r.lookP || 0,
      };
      if (wob > 0.3) pose.crol += Math.sin(S.t * 19) * wob * 6;
      kick.k = Math.min(1, w.push + w.wait);
      if (kick.k > 0.01) {
        // the right foot: down in front, back along the road, up and round again
        S.kick = (S.kick + dt * lerp(0.95, 1.35, clamp(v / 8)) * (w.push > 0.05 ? 1 : 0)) % 1;
        const q = S.kick;
        const on = w.wait > w.push;
        const ground = q < 0.5;
        const z = on
          ? -0.05
          : ground
            ? lerp(0.36, -0.5, q / 0.5)
            : lerp(-0.5, 0.36, sm(0, 1, (q - 0.5) / 0.5));
        const y = on || ground ? 0 : Math.sin(((q - 0.5) / 0.5) * PI) * 0.2;
        kick.at.set(on ? -0.235 : -0.21, RIG.hipY - RIG.thigh - RIG.shin + y, z);
        kick.q.setFromEuler(eu.set(on ? 0 : z < -0.2 ? (-z - 0.2) * 1.6 : 0, (on ? -24 : -6) * D, 0, 'YXZ'));
        o.kick = kick;
        if (!on) pose.hy -= 0.03 * Math.cos(q * PI * 4) * w.push;
      }
      if (r.state === 'bail') tumble(dt, r, o);
      else if (S.fell) {
        S.fell = false;
        S.first = true;
        P.root.position.set(0, 0, 0);
        P.root.quaternion.identity();
        board.position.set(0, 0, 0);
      }
      solve(o);
      if (r.state === 'bail') {
        const [bx, by, bz, spin, slew] = api.boardFree;
        board.position.set(bx, by, bz);
        board.quaternion.setFromEuler(eu.set(0, slew, spin, 'YXZ'));
      }
      S.first = false;
    },
    snap() {
      S.first = true;
    },
    dispose() {
      HUMAN.dispose(P);
      geo.dispose();
      hm.dispose();
      if (print) print.geometry.dispose();
      void pucks;
      root.removeFromParent();
    },
  };

  /* down: over the shoulder, then sliding along on the back, arms and legs loose; the board goes its own way */
  function tumble(dt, r, o) {
    if (!S.fell) {
      S.fell = true;
      S.roll = 0;
      S.dir = Math.random() > 0.5 ? 1 : -1;
      S.bx = (Math.random() - 0.5) * 3;
      S.bz = 2 + Math.random() * 3;
      S.rate = clamp(r.v0 || r.v || 8, 5, 22);
    }
    const t = r.t;
    const fast = Math.exp(-t * 1.9);
    S.roll += dt * S.rate * 0.62 * fast;
    const settle = sm(0.7, 1.3, t);
    // comes to rest on the back
    const rest = Math.round(S.roll / (2 * PI)) * 2 * PI + PI * 0.52;
    const a = lerp(S.roll, rest, settle);
    const hop = Math.abs(Math.sin(t * 7)) * 0.42 * fast;
    P.root.quaternion.setFromEuler(eu.set(-a * 0.9, S.dir * a * 0.32, 0, 'YXZ'));
    // (turned about the hips, not the feet)
    t1.set(0, 0.62, 0).applyQuaternion(P.root.quaternion);
    P.root.position.set(-t1.x, 0.2 + hop + 0.12 * (1 - settle) - t1.y, -t1.z);
    const f = (n, s = 1) => Math.sin(t * (9 + n * 2.1) + n * 1.7) * s * fast;
    Object.assign(pose, {
      hx: 0,
      hy: 0.62,
      hz: 0,
      hyaw: 0,
      hpit: 0,
      hrol: 0,
      spit: 26 * fast + 6,
      syaw: f(1, 24),
      srol: f(2, 18),
      cpit: 18 * fast,
      cyaw: f(3, 20),
      crol: 0,
      lx: 0.36 + f(4, 0.16),
      ly: 0.1 + f(5, 0.4),
      lz: 0.18 + f(6, 0.2),
      rx: -0.4 + f(7, 0.16),
      ry: 0.02 + f(8, 0.4),
      rz: 0.16 + f(9, 0.2),
      gl: 0,
      gr: 0,
      hdy: 0,
      hdp: 0,
    });
    S.lean = 0;
    // the feet come off the deck
    o.board = false;
    pose.board = 0;
    kick.k = 1;
    kick.at.set(-0.16 + f(2, 0.12), 0.12 + f(1, 0.18) + 0.1 * fast, 0.2 + f(3, 0.24));
    kick.q.identity();
    o.kick = kick;
    api.boardFree = [
      S.bx * (1 - fast),
      0.02 + Math.abs(Math.sin(t * 5.3)) * 0.34 * fast,
      S.bz * (1 - fast) * 1.6,
      t * 7 * fast + 1.2,
      (1 - fast) * 9 * S.dir,
    ];
  }
  return api;
}
let puck = null;
function PUCK() {
  if (puck) return puck;
  puck = new THREE.CylinderGeometry(0.036, 0.036, 0.016, 16);
  const n = puck.attributes.position.count;
  const c = REAL.C('#e9e6df');
  puck.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3),
  );
  return puck;
}
