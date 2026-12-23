/* global THREE, REAL */
// The four places: a loading dock in the harbour, the loft behind a clock, two roofs over the market, a windmill's
// terrace. What you can stand on comes from stages.js; everything else is only there to be looked at.
import { ledgeAt } from './stages.js';

const { min, max, abs, sin, cos, floor, hypot, PI, sign } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sst = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const { C, vm, Batch, rng, LOW } = REAL;
const V3 = THREE.Vector3;
const TAU = PI * 2;

const LOOKS = {
  quay: {
    sky: { top: '#2f6cae', mid: '#93bfe0', low: '#ffe3bf', ground: '#4c6470', sun: { dir: [-0.5, 0.42, 0.6], color: '#ffedcf', size: 0.024 }, glow: { dir: [-1, -0.5], color: '#ffb067', power: 0.35, high: 0.3 }, clouds: 0.42, cloud: '#fff6ea', shade: '#b9bfcc' },
    sun: { dir: [-0.46, 0.66, 0.6], color: '#ffe4bd', power: 3 }, hemi: [0xc7dcf2, 0x6f7f86, 0.72], fog: ['#dfe3e0', 0.0052], env: 0.62, dust: [0.72, 0.64, 0.52], air: ['dust', '#fff0cf', 0.35],
  },
  loft: {
    sky: { top: '#0c0a0b', mid: '#17110f', low: '#2a1c14', ground: '#100c0a', sun: { dir: [0, 0.4, -1], color: '#000000' }, clouds: 0 },
    sun: { dir: [0.34, 0.8, 0.78], color: '#ffdcb0', power: 2.9 }, hemi: [0xf0cfa4, 0x6a5240, 1.2], fog: ['#2a1b12', 0.009], env: 0.55, dust: [0.6, 0.5, 0.38], air: ['dust', '#ffd08a', 0.9],
    panels: [[0, 7, -13, 15, 15, '#ffb860', 2.6], [-9, 5, 8, 6, 5, '#ffcf98', 1.3], [9, 10, 6, 5, 5, '#c98a55', 1.1]],
  },
  roofs: {
    sky: { top: '#33538c', mid: '#c79fae', low: '#ffc18a', ground: '#7a6258', sun: { dir: [0.62, 0.2, -0.5], color: '#ffd29a', size: 0.03 }, glow: { dir: [1, -0.6], color: '#ff8a4a', power: 0.6, high: 0.34 }, clouds: 0.5, cloud: '#ffd9bd', shade: '#8d7f98' },
    sun: { dir: [0.56, 0.52, 0.66], color: '#ffcf9a', power: 2.7 }, hemi: [0xd4c4dc, 0x8a6250, 0.8], fog: ['#dcb7a2', 0.0062], env: 0.56, dust: [0.72, 0.6, 0.5], air: ['dust', '#ffdcae', 0.4],
  },
  mill: {
    sky: { top: '#2166b8', mid: '#63a9e4', low: '#cfe7f2', ground: '#7f9a62', sun: { dir: [-0.4, 0.7, 0.55], color: '#fff6df', size: 0.02 }, clouds: 0.55, cloud: '#ffffff', shade: '#b8c4d2' },
    sun: { dir: [-0.42, 0.78, 0.55], color: '#fff0cf', power: 3.1 }, hemi: [0xcbe2f7, 0x7f9a55, 0.78], fog: ['#d5e6ec', 0.0044], env: 0.62, dust: [0.6, 0.62, 0.4], air: ['dust', '#fffbe0', 0.4],
  },
}; // prettier-ignore

/* ---------------- what things are made of ---------------- */
const WOOD = () => vm('planks', { macro: 0.16, tile: 1.1 });
const BEAM = () => vm('wood', { macro: 0.18 });
const IRON = () => vm('steel', { rough: 0.5, metal: 0.6 });
const BRASS = () => vm('steel', { rough: 0.26, metal: 0.92, env: 1.3 });
const RUST = () => vm('rust', { macro: 0.25 });
const STONE = () => vm('stone', { macro: 0.2 });
const ROCK = () => vm('rock', { macro: 0.24, tile: 3 });
const CRAG = () => vm('rock', { macro: 0.3, tile: 4.2, nrm: 0.55 });
const BRICK = () => vm('brick', { macro: 0.24 });
const CLOTH = () => REAL.mat('fabric', { vc: true, side: true, macro: 0.12 });
const PLAIN = (o) => vm('plain', { rough: 0.7, ...o });
const BOARDS = ['#a67c50', '#94693f', '#b58a5c', '#87603b'];

/** Boards from x0 to x1, lying across, each cut a little differently. y: their top. */
function boards(b, x0, x1, y, z0, z1, r, { w = 0.36, shades = BOARDS, thick = 0.09 } = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / w));
  const q = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const e = r() * 0.12;
    b.box(WOOD(), x0 + (i + 0.5) * q, y - thick / 2 - r() * 0.008, (z0 + z1) / 2 + (r() - 0.5) * 0.1, q - 0.018, thick, z1 - z0 + e, shades[floor(r() * shades.length)]); // prettier-ignore
  }
}
function chain(b, x, y0, y1, z, c = '#6a6660', s = 0.05) {
  const n = Math.min(90, Math.round((y1 - y0) / (s * 2.1)));
  const g = REAL.shape('tb:link', () => new THREE.TorusGeometry(1, 0.26, 5, 9).scale(0.62, 1, 1));
  for (let i = 0; i < n; i++) b.geo(IRON(), g, c, x, y0 + ((i + 0.5) / n) * (y1 - y0), z, i % 2 ? PI / 2 : 0, 0, 0, new V3(s, ((y1 - y0) / n) * 0.68, s)); // prettier-ignore
}
function barrel(b, x, y, z, c = '#8a6038', lie = false, s = 1) {
  const g = REAL.shape('cask', () => {
    const p = [];
    for (let i = 0; i <= 10; i++) p.push(new THREE.Vector2(0.29 + 0.07 * sin((i / 10) * PI), i / 10 - 0.5));
    return new THREE.LatheGeometry([new THREE.Vector2(0.001, -0.47), new THREE.Vector2(0.27, -0.47), ...p, new THREE.Vector2(0.27, 0.47), new THREE.Vector2(0.001, 0.47)], 18); // prettier-ignore
  });
  b.at(x, y + (lie ? 0.35 : 0.5) * s, z, 0, 0, lie ? PI / 2 : 0, s);
  b.geo(BEAM(), g, c);
  for (const h of [-0.33, -0.16, 0.16, 0.33]) b.geo(IRON(), REAL.shape('hoop', () => new THREE.TorusGeometry(1, 0.045, 5, 20)), '#4b4744', 0, h, 0, 0, PI / 2, 0, new V3(0.355 - abs(h) * 0.12, 0.355 - abs(h) * 0.12, 0.5)); // prettier-ignore
  b.pop();
}
function lampPost(b, x, y, z, glow = '#ffb65c', h = 2.4) {
  const I = IRON();
  b.cyl(I, x, y + 0.12, z, 0.13, 0.09, 0.24, '#2c3034', 12);
  b.cyl(I, x, y + h / 2, z, 0.05, 0.036, h, '#2c3034', 10);
  b.cyl(I, x, y + h, z, 0.05, 0.12, 0.06, '#2c3034', 10);
  b.cyl(REAL.glowMat(2.3), x, y + h + 0.19, z, 0.095, 0.135, 0.3, glow, 8);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; b.bar(I, [x + cos(a) * 0.105, y + h, z + sin(a) * 0.105], [x + cos(a) * 0.15, y + h + 0.36, z + sin(a) * 0.15], 0.011, '#2c3034', 4); } // prettier-ignore
  b.cyl(I, x, y + h + 0.41, z, 0.19, 0.05, 0.13, '#2c3034', 8);
  b.ball(I, x, y + h + 0.5, z, 0.035, '#2c3034', 8);
  return [x, y + h + 0.2, z];
}
/** A cloth hanging or stretched between points given by f(u, v) -> [x, y, z]. */
function cloth(b, nu, nv, f, col) {
  const m = CLOTH();
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) b.quad(m, f(i / nu, j / nv), f((i + 1) / nu, j / nv), f((i + 1) / nu, (j + 1) / nv), f(i / nu, (j + 1) / nv), col(i, j)); // prettier-ignore
}
const COLS = ['#d8553f', '#f0e2c4', '#3f7f8c', '#e6b04a', '#7f9a55'];
/** Little flags on a line that sags between two points. */
function bunting(b, a, e, r, n = 14, sag = 0.9) {
  const at = (t) => [lerp(a[0], e[0], t), lerp(a[1], e[1], t) - sag * 4 * t * (1 - t), lerp(a[2], e[2], t)];
  for (let i = 0; i < n; i++) {
    const p = at(i / n);
    const q = at((i + 1) / n);
    b.bar(PLAIN(), p, q, 0.012, '#efe6d2', 4);
    const m = at((i + 0.5) / n);
    const w = hypot(q[0] - p[0], q[2] - p[2]) * 0.36;
    const c = COLS[floor(r() * 5)];
    const tip = [m[0] + 0.03, m[1] - 0.42, m[2] + 0.1 * (r() - 0.3)];
    b.quad(
      CLOTH(),
      [tip[0] - 0.02, tip[1], tip[2]],
      [tip[0] + 0.02, tip[1], tip[2]],
      [m[0] + w, m[1], m[2]],
      [m[0] - w, m[1], m[2]],
      c,
    );
  }
}
/** A cogwheel: teeth, rim, spokes, hub; lying in the x-y plane. */
function gear(R, teeth, w = 0.4, spokes = 5) {
  const s = new THREE.Shape();
  const h = (TAU * R) / teeth / 4;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    const p = [[R - h * 1.1, -0.5], [R - h * 1.1, -0.27], [R + h * 0.9, -0.13], [R + h * 0.9, 0.13], [R - h * 1.1, 0.27]]; // prettier-ignore
    for (const [q, u] of p) {
      const t = a + (u * TAU) / teeth;
      if (!i && u === -0.5) s.moveTo(cos(t) * q, sin(t) * q);
      else s.lineTo(cos(t) * q, sin(t) * q);
    }
  }
  s.closePath();
  const r0 = R * 0.2;
  const r1 = R - h * 1.1 - R * 0.13;
  for (let i = 0; i < spokes; i++) {
    const hole = new THREE.Path();
    const g = 0.09 * R;
    const [a, e] = [(i / spokes) * TAU, ((i + 1) / spokes) * TAU];
    const [i0, i1] = [a + g / (r0 * 1.6), e - g / (r0 * 1.6)];
    const [o0, o1] = [a + g / r1, e - g / r1];
    hole.absarc(0, 0, r1, o0, o1, false);
    hole.absarc(0, 0, r0 * 1.6, i1, i0, true);
    hole.closePath();
    s.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: w,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 1,
    curveSegments: 8,
  });
  return g.translate(0, 0, -w / 2);
}
/** Gulls or pigeons gliding round, wings beating: one draw call. */
function birds(n, box, color) {
  const g = new THREE.InstancedBufferGeometry();
  // body and two wings; w: how far out on the wing (-1..1)
  const P = [];
  const W = [];
  const tri = (...p) => p.forEach(([x, y, z, w]) => (P.push(x, y, z), W.push(w)));
  tri(
    [0, 0, 0.3, 0],
    [0.06, 0, -0.1, 0],
    [-0.06, 0, -0.1, 0],
    [0.06, 0, -0.1, 0],
    [0, 0, -0.34, 0],
    [-0.06, 0, -0.1, 0],
  );
  for (const s of [-1, 1]) tri([0, 0.01, 0.14, 0], [s * 0.42, 0.01, 0.1, s * 0.55], [0, 0.01, -0.08, 0], [s * 0.42, 0.01, 0.1, s * 0.55], [s * 0.42, 0.01, -0.05, s * 0.55], [0, 0.01, -0.08, 0], [s * 0.42, 0.01, 0.1, s * 0.55], [s * 0.86, 0.01, -0.12, s], [s * 0.42, 0.01, -0.05, s * 0.55]); // prettier-ignore
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('w', new THREE.Float32BufferAttribute(W, 1));
  const r = rng(n * 3 + 1);
  const at = [];
  for (let i = 0; i < n; i++) at.push(r() * TAU, 0.6 + r() * 0.7, r(), r() * 9);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
  g.instanceCount = n;
  const [cx, cy, cz, rx, ry, rz] = box;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { t: REAL.U.time, c: { value: C(color) } },
    vertexShader: `attribute float w; attribute vec4 at; uniform float t; varying float k;
void main(){ float a = at.x + t * 0.16 * at.y; vec3 p = position * 1.15; float f = sin( t * ( 6.0 + at.z * 3.0 ) + at.w ) * ( 0.35 + 0.65 * step( 0.0, sin( t * 0.5 + at.w ) ) );
 p.y += abs( w ) * ( 0.12 + f * 0.36 ); float s = sin( a ), o = cos( a ); vec3 d = vec3( -s, 0.0, o ); vec3 n = vec3( o, 0.0, s );
 vec3 q = vec3( ${cx.toFixed(1)}, ${cy.toFixed(1)}, ${cz.toFixed(1)} ) + vec3( o * ${rx.toFixed(1)} * at.y, ( at.z - 0.5 ) * ${ry.toFixed(1)} + sin( t * 0.4 + at.w ), s * ${rz.toFixed(1)} * at.y ) + n * p.x + vec3( 0, p.y, 0 ) + d * p.z;
 k = 0.72 + 0.28 * ( 1.0 - abs( w ) ) + f * 0.08; gl_Position = projectionMatrix * viewMatrix * vec4( q, 1.0 ); }`,
    fragmentShader:
      'uniform vec3 c; varying float k; void main(){ gl_FragColor = vec4( c * k, 1.0 );\n#include <encodings_fragment>\n}',
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  return o;
}
/** Land: a strip of ground from x0 to x1 and z0 to z1 with its height and colour from f(x, z) -> y and col(x, z, y). */
function land(x0, x1, z0, z1, nx, nz, f, col, mat) {
  const g = new THREE.PlaneGeometry(1, 1, nx, nz);
  const p = g.attributes.position;
  const c = [];
  const uv = [];
  for (let i = 0; i < p.count; i++) {
    const x = lerp(x0, x1, p.getX(i) + 0.5);
    const z = lerp(z1, z0, (p.getY(i) + 0.5) ** 1.7); // (closer together near by)
    const y = f(x, z);
    p.setXYZ(i, x, y, z);
    const k = col(x, z, y);
    c.push(k.r, k.g, k.b);
    uv.push(x, z);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(Array.from(g.index.array).reduce((o, v, i, A) => (i % 3 ? o : (o.push(A[i], A[i + 2], A[i + 1]), o)), []).map((v) => v)); // prettier-ignore
  g.computeVertexNormals();
  // (whichever way round it came out, the ground faces up)
  const n = g.attributes.normal;
  let up = 0;
  for (let i = 0; i < n.count; i += 37) up += n.getY(i);
  if (up < 0) {
    const a = g.index.array;
    for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
    g.computeVertexNormals();
  }
  const o = new THREE.Mesh(g, mat);
  o.receiveShadow = true;
  o.frustumCulled = false;
  return o;
}

/** A broken rock face going round three sides of something x wide each way, from y0 down to y1, its front at z. */
function cliff(m, x, y0, y1, z) {
  const back = 5.5;
  const L = 2 * (back + x);
  const nu = LOW ? 90 : 170;
  const nv = LOW ? 34 : 64;
  const h2 = (a, b, c) => {
    const v = sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return v - floor(v);
  };
  // blocks: every point belongs to the nearest of some scattered middles, each with its own depth and tilt
  const block = (u, v, k) => {
    let best = 9;
    let o = 0;
    const [i0, j0] = [floor(u), floor(v)];
    for (let i = i0 - 1; i <= i0 + 1; i++)
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const [du, dv] = [u - i - h2(i, j, k), v - j - h2(i, j, k + 1)];
        const d = du * du + dv * dv;
        if (d < best)
          [best, o] = [
            d,
            h2(i, j, k + 2) + (h2(i, j, k + 3) - 0.5) * du * 0.9 + (h2(i, j, k + 4) - 0.3) * dv * 0.9,
          ];
      }
    return o;
  };
  const P = [];
  const U = [];
  const K = [];
  const c = new THREE.Color();
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * L;
      const f = j / nv;
      const y = lerp(y0, y1, f);
      const fall = f * f;
      const a = block(u * 0.42, y * 0.62, 1);
      const d = a * 1.5 + block(u * 1.15, y * 1.5, 9) * 0.42 - 1.25 + fall * 5.5 - sst(0.16, 0, f) * 0.35;
      // along the left side, the front, the right side
      const [q, w] = [u - back, u - back - 2 * x];
      const [px, pz, nx, nz] = q < 0 ? [-x, z + q, -1, 0] : w > 0 ? [x, z - w, 1, 0] : [q - x, z, 0, 1];
      const e = min(1, min(abs(q), abs(w)) / 1.4); // round the corners
      const [ax, az] = [lerp(sign(px) * 0.7, nx, e), lerp(0.7, nz, e)];
      P.push(px + ax * d, y + (block(u * 0.9, y * 1.2, 20) - 0.5) * 0.2, pz + az * d);
      U.push(u / 4.2, y / 4.2);
      const t = 0.62 + 0.3 * a + 0.12 * block(u * 1.15, y * 1.5, 9) - sst(0.12, 0, f) * 0.3;
      c.setRGB(0.36 * t, 0.32 * t, 0.26 * t).lerp(
        new THREE.Color(0.1, 0.16, 0.04),
        sst(0.55, 0.9, f + (a - 0.5) * 0.3) * 0.75,
      );
      K.push(c.r, c.g, c.b);
    }
  const I = [];
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = j * (nu + 1) + i;
      I.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const o = new THREE.Mesh(g, m);
  o.castShadow = o.receiveShadow = true;
  return o;
}
/* ================================ the harbour ================================ */
function boat(b, x, y, z, ry, s, hull, r, sail) {
  b.at(x, y, z, ry, 0, 0, s);
  const P = PLAIN({ rough: 0.45 });
  const N = 14;
  const at = (u, v) => {
    // u along the boat, v from the keel up to the rail
    const t = u * 2 - 1;
    const w = (1 - abs(t) ** 2.6) * 0.95;
    return [t * 3.6 * (0.92 + 0.08 * v), -0.5 + v * (1.15 + 0.32 * t * t), w * (0.35 + 0.65 * v ** 0.5)];
  };
  for (const q of [-1, 1])
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 4; j++) {
        const c = j === 3 ? '#f2ead8' : j === 0 ? '#7a2f26' : hull;
        const p = [at(i / N, j / 4), at((i + 1) / N, j / 4), at((i + 1) / N, (j + 1) / 4), at(i / N, (j + 1) / 4)].map(([a, e, w]) => [a, e, w * q]); // prettier-ignore
        if (q > 0) b.quad(P, ...p, c);
        else b.quad(P, p[1], p[0], p[3], p[2], c);
      }
  boards(b, -3, 3, 0.42, -0.72, 0.72, r, { w: 0.4 });
  if (sail) {
    b.cyl(BEAM(), -0.3, 3.7, 0, 0.07, 0.04, 6.8, '#a5794a', 8);
    b.bar(BEAM(), [-0.3, 1.25, 0], [2.9, 1.1, 0], 0.05, '#a5794a');
    cloth(b, 6, 9, (u, v) => { const w = 1 - v; return [-0.2 + u * w * 3, 1.35 + v * 5.4, 0.34 * sin(u * PI) * sin(min(1, v * 1.3) * PI * 0.8)]; }, (i, j) => (j === 6 || j === 5 ? sail : '#f4ecdc')); // prettier-ignore
    cloth(b, 5, 8, (u, v) => { const w = 1 - v; return [-0.45 - u * w * 2.9, 0.9 + v * 5.2, 0.3 * sin(u * PI) * sin(v * PI)]; }, () => '#efe5d2'); // prettier-ignore
    b.bar(PLAIN(), [-3.5, 0.9, 0], [-0.3, 6.9, 0], 0.012, '#5a4a3a', 4);
    b.bar(PLAIN(), [3.4, 0.9, 0], [-0.3, 7, 0], 0.012, '#5a4a3a', 4);
  } else {
    b.box(P, 0.9, 1.05, 0, 1.5, 1.2, 1, '#f2ead8');
    b.box(PLAIN({ rough: 0.15 }), 0.9, 1.25, 0.505, 1.1, 0.42, 0.02, '#2c3a44');
    b.box(P, 0.9, 1.7, 0, 1.8, 0.1, 1.25, hull);
    b.cyl(P, 0.6, 2.2, 0, 0.17, 0.15, 0.95, '#c8452f', 14);
    b.cyl(BEAM(), -1.7, 1.9, 0, 0.05, 0.03, 3, '#a5794a', 8);
  }
  b.pop();
}
function quay(b, S, r, W) {
  const [x0, x1] = [S.solid[0][0], S.solid[0][1]];
  boards(b, x0, x1, 0, -5.4, 1.5, r, { w: 0.44, thick: 0.14 });
  const T = BEAM();
  // the dock: heavy timbers under the boards, iron straps, fenders, piles down into the water
  for (const z of [1.38, -0.6, -2.8, -5]) b.box(T, 0, -0.38, z, x1 - x0 - 0.1, 0.46, 0.34, '#6f4e32');
  for (let x = x0 + 0.5; x <= x1 - 0.4; x += (x1 - x0 - 1) / 6) {
    b.box(T, x, -0.86, -1.8, 0.4, 0.5, 6.6, '#60432b');
    b.box(IRON(), x, -0.38, 1.57, 0.2, 0.52, 0.03, '#3d3f42');
    for (const y of [-0.24, -0.52]) b.ball(IRON(), x, y, 1.6, 0.035, '#585b5f', 6);
  }
  for (const z of [1.1, -4.6]) b.box(T, 0, -1.35, z, x1 - x0 - 0.5, 0.5, 0.4, '#573d28');
  b.box(T, 0, -1.92, -1.8, x1 - x0 - 1.2, 0.5, 5.6, '#4a3423');
  for (let i = 0; i < 6; i++) {
    const x = lerp(x0 + 1, x1 - 1, i / 5);
    for (const z of [-1.9, -4.8]) {
      b.cyl(T, x, -6, z, 0.3, 0.27, 8.6, '#54402e', 12);
      b.cyl(ROCK(), x, -7.1, z, 0.34, 0.33, 1.3, '#4d5a44', 12); // weed at the waterline
      b.geo(
        IRON(),
        REAL.shape('tb:band', () => new THREE.TorusGeometry(0.3, 0.03, 6, 18)),
        '#4a4c50',
        x,
        -2.7,
        z,
        0,
        PI / 2,
      );
    }
    if (i < 5) for (const q of [0, 1]) b.bar(T, [x, q ? -2.6 : -6.4, -4.8], [x + (x1 - x0 - 2) / 5, q ? -6.4 : -2.6, -4.8], 0.09, '#5c452f', 6); // prettier-ignore
  }
  for (const x of [-8.6, -4.4, 0, 4.4, 8.6]) {
    b.geo(
      PLAIN({ rough: 0.95 }),
      REAL.shape('tb:tyre', () => new THREE.TorusGeometry(0.36, 0.14, 10, 24)),
      '#1f2022',
      x,
      -0.95,
      1.72,
    );
    chain(b, x, -0.6, -0.12, 1.66, '#55575a', 0.03);
  }
  // along the back of the dock: cargo, ropes, bollards, lamps
  for (const x of [-9.7, -3.2, 3.2, 9.7]) {
    b.cyl(IRON(), x, 0.24, -4.9, 0.2, 0.15, 0.48, '#2e3236', 14);
    b.cyl(IRON(), x, 0.5, -4.9, 0.17, 0.25, 0.1, '#2e3236', 14);
    b.cyl(IRON(), x, 0.57, -4.9, 0.25, 0.22, 0.06, '#2e3236', 14);
  }
  for (const [x, z, s, q] of [[-8.7, -4, 1.1, 0.1], [-7.4, -4.4, 0.95, -0.2], [-8.4, -4.2, 0.75, 0.3], [7.9, -4.3, 1.15, -0.1], [9, -4, 0.8, 0.4], [1.6, -4.6, 0.9, 0.15]]) REAL.props.crate(b, x, x === -8.4 ? 1.1 : 0, z, q, s); // prettier-ignore
  for (const [x, z, l] of [[-5.6, -4.4, 0], [-4.8, -4.7, 0], [-5.2, -3.7, 1], [6.3, -4.6, 0], [5.6, -4.1, 0]]) barrel(b, x, 0, z, ['#8a6038', '#7a5230', '#96693f'][floor(r() * 3)], !!l); // prettier-ignore
  for (let k = 0; k < 5; k++) b.geo(CLOTH(), REAL.shape('tb:coil', () => new THREE.TorusGeometry(0.4, 0.05, 7, 26)), '#c9ab74', -1.3, 0.05 + k * 0.085, -4.4, 0, PI / 2, 0, 1 - k * 0.05); // prettier-ignore
  // a net hung out to dry, with its floats
  for (let i = 0; i <= 14; i++) b.bar(PLAIN(), [2.6 + i * 0.16, 2 - 0.5 * sin((i / 14) * PI), -4.95], [2.5 + i * 0.18, 0.15, -4.8 + 0.1 * sin(i)], 0.011, '#8fa39a', 4); // prettier-ignore
  for (let j = 0; j < 8; j++) for (let i = 0; i < 7; i++) { const f = (u, v) => [2.6 + u * 2.24, lerp(2 - 0.5 * sin(u * PI), 0.15, v), -4.95 + 0.12 * v]; b.bar(PLAIN(), f(i / 7, j / 8), f((i + 1) / 7, j / 8), 0.01, '#8fa39a', 4); } // prettier-ignore
  for (const x of [2.6, 4.84]) b.cyl(BEAM(), x, 1.05, -4.98, 0.06, 0.05, 2.1, '#7a5a3a', 8);
  for (let i = 0; i < 6; i++) b.ball(PLAIN(), 2.75 + i * 0.38, 1.98 - 0.5 * sin(((i + 0.5) / 6) * PI), -4.9, 0.085, i % 2 ? '#d8553f' : '#f0e2c4', 10); // prettier-ignore
  W.lamps.push(lampPost(b, -10, 0, -3.6), lampPost(b, 10, 0, -3.6));

  /* two loading decks of steel and boards */
  for (const p of S.ledge.slice(0, 2)) {
    const s = sign(p.x);
    boards(b, p.x - p.l, p.x + p.l, p.y, -2.6, 1.05, r);
    for (const z of [0.95, -2.5]) b.box(IRON(), p.x, p.y - 0.2, z, p.l * 2 + 0.06, 0.2, 0.1, '#3f6f78');
    for (const q of [-1, 1]) {
      const x = p.x + q * (p.l - 0.12);
      b.box(IRON(), x, p.y - 0.2, -0.78, 0.1, 0.2, 3.5, '#3f6f78');
      b.box(IRON(), x, p.y / 2 - 0.1, -2.5, 0.16, p.y - 0.1, 0.16, '#3f6f78');
      b.bar(IRON(), [x, p.y - 1.5, -2.5], [x, p.y - 0.25, 0.7], 0.045, '#3f6f78', 6);
      for (let i = 0; i < 4; i++) b.ball(IRON(), x + 0.03, 0.4 + i * 0.7, -2.4, 0.026, '#7fa3a8', 6);
    }
    b.bar(IRON(), [p.x - p.l + 0.2, 0.2, -2.5], [p.x + p.l - 0.2, p.y - 0.4, -2.5], 0.035, '#3f6f78', 6);
    b.bar(IRON(), [p.x + p.l - 0.2, 0.2, -2.5], [p.x - p.l + 0.2, p.y - 0.4, -2.5], 0.035, '#3f6f78', 6);
    // a ladder at the outer post, a rail at the back
    for (let i = 0; i < 9; i++)
      b.bar(
        IRON(),
        [p.x + s * 1.2, 0.3 + i * 0.36, -2.72],
        [p.x + s * 1.62, 0.3 + i * 0.36, -2.72],
        0.018,
        '#c8a13e',
        5,
      );
    for (const q of [1.2, 1.62])
      b.bar(IRON(), [p.x + s * q, 0, -2.72], [p.x + s * q, p.y + 0.9, -2.72], 0.024, '#c8a13e', 6);
    for (const y of [0.5, 0.95])
      b.bar(
        IRON(),
        [p.x - p.l + 0.1, p.y + y, -2.55],
        [p.x + p.l - 0.1, p.y + y, -2.55],
        0.026,
        '#c8a13e',
        6,
      );
    for (let i = 0; i < 4; i++) b.bar(IRON(), [p.x - p.l + 0.1 + (i / 3) * (p.l * 2 - 0.2), p.y, -2.55], [p.x - p.l + 0.1 + (i / 3) * (p.l * 2 - 0.2), p.y + 0.95, -2.55], 0.024, '#c8a13e', 6); // prettier-ignore
  }

  /* the crane that carries the pallet: two legs behind the dock, an arm across, a trolley */
  const top = 14.6;
  for (const x of [-15.5, 15.5]) {
    for (const [dx, z] of [[-1.1, -8.4], [1.1, -8.4], [-1.1, -11.4], [1.1, -11.4]]) b.bar(IRON(), [x + dx, -8, z], [x + dx * 0.5, top, z + (z < -9 ? 0.8 : -0.4)], 0.17, '#b8452f', 6); // prettier-ignore
    for (let y = -6; y < top - 1; y += 2.7) {
      const w = (v) => lerp(1.1, 0.55, (v + 8) / (top + 8));
      b.bar(IRON(), [x - w(y), y, -8.5], [x + w(y + 2.7), y + 2.7, -8.6], 0.06, '#a33c29', 5);
      b.bar(IRON(), [x + w(y), y, -8.5], [x - w(y + 2.7), y + 2.7, -8.6], 0.06, '#a33c29', 5);
      b.bar(IRON(), [x - w(y), y, -8.5], [x + w(y), y, -8.5], 0.06, '#a33c29', 5);
    }
    b.box(IRON(), x, top + 0.2, -5.2, 0.7, 0.6, 11.6, '#b8452f');
  }
  for (const y of [top, top + 1.2])
    for (const z of [-0.45, 0.45]) b.box(IRON(), 0, y, z, 32, 0.18, 0.18, '#b8452f');
  for (let x = -16; x < 16; x += 1.6) for (const z of [-0.45, 0.45]) (b.bar(IRON(), [x, top, z], [x + 0.8, top + 1.2, z], 0.045, '#a33c29', 5), b.bar(IRON(), [x + 0.8, top + 1.2, z], [x + 1.6, top, z], 0.045, '#a33c29', 5)); // prettier-ignore

  /* the town across the water */
  const foot = -6.2;
  b.box(STONE(), 0, foot - 3, -46, 190, 6.4, 22, '#a39a8c');
  const tints = ['#b9705a', '#c98f62', '#a8604c', '#d0b48e', '#8f5b4a', '#bfa27e'];
  let x = -66;
  let i = 0;
  while (x < 66) {
    const w = 7 + r() * 5;
    const h = 9 + r() * 8;
    b.at(x + w / 2, foot + 0.2, -43 - r() * 2);
    REAL.building(b, w - 0.2, h, 9, { seed: 11 + i, style: ['brick', 'plaster', 'stone'][floor(r() * 3)], color: tints[floor(r() * 6)], shop: 3.6, lit: 0.12 }); // prettier-ignore
    // a pitched roof
    const ro = ['#7a3d2e', '#5b4a44', '#8a4a34', '#4f5358'][floor(r() * 4)];
    const RM = vm('roof', { tile: 1.6 });
    b.quad(
      RM,
      [-w / 2 - 0.3, h, 4.9],
      [w / 2 + 0.3, h, 4.9],
      [w / 2 + 0.3, h + 3.1, 0],
      [-w / 2 - 0.3, h + 3.1, 0],
      ro,
    );
    b.quad(
      RM,
      [w / 2 + 0.3, h, -4.9],
      [-w / 2 - 0.3, h, -4.9],
      [-w / 2 - 0.3, h + 3.1, 0],
      [w / 2 + 0.3, h + 3.1, 0],
      ro,
    );
    for (const q of [-1, 1]) b.quad(BRICK(), ...(q > 0 ? [[w / 2, h, 4.7], [w / 2, h, -4.7], [w / 2, h + 3, 0], [w / 2, h + 3, 0]] : [[-w / 2, h, -4.7], [-w / 2, h, 4.7], [-w / 2, h + 3, 0], [-w / 2, h + 3, 0]]), '#a8705a'); // prettier-ignore
    b.box(BRICK(), w * 0.24, h + 2.9, 1.2, 0.8, 2.4, 0.8, '#9a5f4c');
    b.pop();
    x += w;
    i++;
  }
  // a lighthouse on its rock, a steamer lying at anchor
  b.at(41, foot - 1, -34);
  for (let k = 0; k < 6; k++)
    b.geo(ROCK(), REAL.rock(k + 1), '#7d776c', cos(k) * 2.6, -0.2, sin(k) * 2, k, 0, 0, 3.4);
  for (let k = 0; k < 6; k++)
    b.cyl(
      PLAIN({ rough: 0.55 }),
      0,
      2 + k * 2.6,
      0,
      1.75 - k * 0.14,
      1.61 - k * 0.14,
      2.6,
      k % 2 ? '#c8452f' : '#f4eee0',
      24,
    );
  b.cyl(IRON(), 0, 16.8, 0, 1.5, 1.5, 0.24, '#33373b', 24);
  b.cyl(REAL.glowMat(1.8), 0, 17.8, 0, 0.62, 0.62, 1.5, '#ffe7a8', 14);
  for (let k = 0; k < 8; k++)
    b.bar(
      IRON(),
      [cos(k * 0.785) * 0.9, 16.9, sin(k * 0.785) * 0.9],
      [cos(k * 0.785) * 0.9, 18.7, sin(k * 0.785) * 0.9],
      0.04,
      '#33373b',
      5,
    );
  b.cyl(PLAIN(), 0, 19.3, 0, 1.15, 0.1, 1.2, '#c8452f', 20);
  b.pop();
  b.at(-31, foot - 0.4, -30, 0.16);
  const H = PLAIN({ rough: 0.5 });
  const L = 13;
  for (let k = 0; k < 20; k++)
    for (const q of [-1, 1])
      for (const [y0, y1, c] of [
        [-1, 0.4, '#8a2f26'],
        [0.4, 3.2, '#23303a'],
        [3.2, 3.6, '#f0e6d0'],
      ]) {
        const w = (u, y) => (1 - abs(u) ** 3) * 2.5 * (0.7 + 0.1 * y);
        const u0 = (k / 20) * 2 - 1;
        const u1 = ((k + 1) / 20) * 2 - 1;
        const e = (u, y) => [u * L * (0.95 + 0.02 * y), y + (y > 1 ? 0.9 * u * u : 0), q * w(u, y)];
        const p = [e(u0, y0), e(u1, y0), e(u1, y1), e(u0, y1)];
        if (q > 0) b.quad(H, ...p, c);
        else b.quad(H, p[1], p[0], p[3], p[2], c);
      }
  b.box(H, 0, 4.6, 0, 11, 2, 3, '#f3ebda');
  b.box(H, 0.5, 6.4, 0, 8, 1.6, 2.6, '#f3ebda');
  b.box(H, 3.4, 7.8, 0, 2.6, 1.4, 2.6, '#e9dfca');
  for (let k = 0; k < 11; k++)
    b.cyl(PLAIN({ rough: 0.12 }), -4.7 + k * 0.94, 4.7, 1.51, 0.23, 0.23, 0.04, '#24323c', 14, PI / 2);
  for (const X of [-1.9, 1]) {
    b.cyl(H, X, 9.1, 0, 0.75, 0.68, 4, '#c8452f', 18);
    b.cyl(H, X, 10.7, 0, 0.7, 0.68, 0.9, '#23262a', 18);
    W.smoke.push([X - 31, 5.4, -30]);
  }
  for (const X of [-8, 8]) b.cyl(BEAM(), X, 7.4, 0, 0.14, 0.08, 8, '#a5794a', 8);
  b.pop();
  boat(b, 15, foot - 0.35, -17, -0.35, 1.05, '#2f6f7c', r, '#d8553f');
  boat(b, -14, foot - 0.35, -15, 2.7, 0.9, '#d8a53f', r, null);
  boat(b, 27, foot - 0.35, -24, 0.4, 1.2, '#7a3f55', r, '#e6b04a');
  boat(b, -6, foot - 0.35, -27, 0.2, 1, '#3f5f8c', r, '#3f7f8c');
  for (const [X, z] of [
    [-19, -10],
    [5, -12],
    [19, -9],
    [34, -20],
  ]) {
    // buoys
    b.ball(PLAIN({ rough: 0.4 }), X, foot - 0.4, z, 0.5, '#d8452f', 14);
    b.cyl(PLAIN({ rough: 0.4 }), X, foot + 0.4, z, 0.24, 0.1, 1.2, '#f2ead8', 12);
  }
}

/* ================================ behind the clock ================================ */
function clockFace(R) {
  // the glass seen from inside, so the numbers are the wrong way round
  return REAL.canvas(1024, 1024, (g, W) => {
    const c = W / 2;
    const gr = g.createRadialGradient(c * 0.86, c * 1.16, 40, c, c, c);
    gr.addColorStop(0, '#fff3cf');
    gr.addColorStop(0.45, '#ffd588');
    gr.addColorStop(1, '#e8923f');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, W);
    // panes, each a little different
    for (let i = 0; i < 12; i++)
      for (let k = 0; k < 3; k++) {
        g.fillStyle = `rgba(${k % 2 ? '255,250,230' : '150,70,20'},${0.03 + ((i * 7 + k * 5) % 5) * 0.022})`;
        g.beginPath();
        g.arc(c, c, c * (0.36 + k * 0.32), (i / 12) * TAU, ((i + 1) / 12) * TAU);
        g.arc(c, c, c * (0.04 + k * 0.32), ((i + 1) / 12) * TAU, (i / 12) * TAU, true);
        g.fill();
      }
    g.translate(c, c);
    g.scale(-1, 1);
    g.strokeStyle = g.fillStyle = '#2a1710';
    for (const [q, w] of [
      [0.97, 26],
      [0.86, 6],
      [0.62, 6],
      [0.34, 9],
    ]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, c * q, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      g.save();
      g.rotate((i / 60) * TAU);
      g.fillRect(-(i % 5 ? 3 : 8), -c * 0.945, i % 5 ? 6 : 16, c * 0.07);
      g.restore();
    }
    g.font = '700 118px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => {
      g.save();
      g.rotate((i / 12) * TAU);
      g.translate(0, -c * 0.745);
      g.scale(0.8, 1.05);
      g.fillText(s, 0, 0);
      g.restore();
    });
    for (let i = 0; i < 12; i++) {
      g.save();
      g.rotate(((i + 0.5) / 12) * TAU);
      g.fillRect(-4, -c * 0.62, 8, c * 0.28);
      g.restore();
    }
  });
}
function loft(b, S, r, W) {
  const [x0, x1] = S.solid[0];
  const T = BEAM();
  const oak = ['#8a6240', '#7a5434', '#966c46', '#6f4b2f'];
  boards(b, x0, x1, 0, -4.8, 1.4, r, { w: 0.5, shades: oak, thick: 0.13 });
  for (const z of [1.28, -1.6, -4.5]) b.box(T, 0, -0.42, z, x1 - x0 - 0.06, 0.58, 0.36, '#5a3f2a');
  b.box(BRASS(), 0, -0.2, 1.48, x1 - x0 - 0.1, 0.07, 0.03, '#d09a44');
  b.box(BRASS(), 0, -0.64, 1.48, x1 - x0 - 0.1, 0.07, 0.03, '#d09a44');
  for (let i = 0; i < 9; i++) {
    const x = lerp(x0 + 0.5, x1 - 0.5, i / 8);
    b.box(T, x, -0.98, -1.6, 0.34, 0.54, 6, '#4f3724');
    b.box(IRON(), x, -0.42, 1.48, 0.16, 0.62, 0.03, '#33302e');
    for (const y of [-0.24, -0.6]) b.ball(BRASS(), x, y, 1.51, 0.036, '#e0b05a', 8);
  }
  b.box(T, 0, -1.5, -1.6, x1 - x0 - 1, 0.5, 5.4, '#442f20');
  for (const s of [-1, 1]) {
    // held by the walls: braces and tie rods
    b.bar(T, [s * 8.6, -1.5, -3.6], [s * 17, -7.4, -6], 0.3, '#54392a', 6);
    b.bar(IRON(), [s * 8.9, -0.1, -4.2], [s * 17, 8, -7], 0.05, '#4a4644', 6);
  }
  /* brick all round, and the great window of the clock */
  const R = 9.4;
  const wall = new THREE.Shape(
    [
      [-46, -34],
      [46, -34],
      [46, 34],
      [-46, 34],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const hole = new THREE.Path();
  hole.absarc(0, 0, R + 0.2, 0, TAU, true);
  wall.holes.push(hole);
  b.geo(
    BRICK(),
    new THREE.ExtrudeGeometry(wall, { depth: 1.2, bevelEnabled: false, curveSegments: 48 }),
    '#8a5f4c',
    0,
    7.2,
    -15.6,
  );
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * TAU;
    b.box(
      STONE(),
      cos(a) * (R + 0.72),
      7.2 + sin(a) * (R + 0.72),
      -14.35,
      1.05,
      1.32,
      0.5,
      ['#b7a78f', '#a89880', '#c2b39b'][i % 3],
    );
    b.geo(STONE(), REAL.shape('tb:vous', () => new THREE.BoxGeometry(1, 1.28, 0.5)), ['#b7a78f', '#a89880', '#c2b39b'][i % 3], cos(a) * (R + 0.7), 7.2 + sin(a) * (R + 0.7), -14.3, 0, 0, a); // prettier-ignore
  }
  const tor = (q, w, c, z) => b.geo(IRON(), new THREE.TorusGeometry(q, w, 8, 90), c, 0, 7.2, z);
  tor(R, 0.3, '#3a2c24', -14.5);
  tor(R * 0.62, 0.09, '#2c211b', -14.55);
  tor(R * 0.34, 0.12, '#2c211b', -14.55);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    b.bar(
      IRON(),
      [cos(a) * R * 0.34, 7.2 + sin(a) * R * 0.34, -14.55],
      [cos(a) * R, 7.2 + sin(a) * R, -14.55],
      0.075,
      '#2c211b',
      6,
    );
  }
  for (const s of [-1, 1]) {
    b.box(BRICK(), s * 19, 4, -6, 1.6, 60, 20, '#7c5342');
    for (const y of [-9, 13.4]) b.box(T, s * 17.9, y, -6, 0.7, 0.8, 19, '#4f3727');
  }
  // posts and roof timbers
  for (const s of [-1, 1]) {
    b.box(T, s * 12.6, 3, -8.8, 0.8, 44, 0.8, '#5d4230');
    b.bar(T, [s * 12.6, 9.4, -8.8], [s * 6.4, 16, -8.8], 0.28, '#5d4230', 6);
    b.box(IRON(), s * 12.6, 9.2, -8.36, 0.9, 0.5, 0.06, '#33302e');
  }
  b.box(T, 0, 15.6, -8.8, 27, 0.9, 0.9, '#54392a');
  b.box(T, 0, 16.4, 0, 1, 1, 20, '#4a3324');
  for (const x of [-9, 9]) b.box(T, x, 16.2, -2, 0.7, 0.7, 14, '#4a3324');
  /* the top ledge: the frame the bells hang from */
  const p = S.ledge[2];
  boards(b, p.x - p.l, p.x + p.l, p.y, -2, 0.95, r, { shades: oak });
  for (const z of [0.85, -1.9]) b.box(T, p.x, p.y - 0.24, z, p.l * 2 + 0.3, 0.3, 0.22, '#5a3f2a');
  for (const s of [-1, 1]) for (const z of [0.85, -1.9]) { b.bar(IRON(), [p.x + s * (p.l - 0.1), p.y - 0.3, z], [p.x + s * (p.l - 0.1), 15.9, z - 0.4], 0.032, '#5d5650', 6); b.box(BRASS(), p.x + s * (p.l - 0.1), p.y - 0.24, z + (z > 0 ? 0.13 : -0.13), 0.2, 0.2, 0.03, '#d09a44'); } // prettier-ignore
  // workbench, oil cans, spare wheels, lamps
  b.box(T, -7, 0.92, -4.2, 2.6, 0.12, 1, '#8a6240');
  for (const x of [-8.1, -5.9])
    for (const z of [-3.85, -4.55]) b.box(T, x, 0.44, z, 0.12, 0.88, 0.12, '#6f4b2f');
  b.geo(BRASS(), gear(0.42, 14, 0.07, 4), '#d6a04a', -7.5, 1.03, -4.15, 0, PI / 2);
  b.geo(BRASS(), gear(0.62, 18, 0.09, 5), '#b98538', -5.6, 0.6, -4.72, 0.1, -0.2);
  b.geo(IRON(), gear(0.85, 22, 0.1, 6), '#6b625a', 7.6, 0.82, -4.6, -0.1, -0.16);
  b.cyl(BRASS(), -6.5, 1.12, -4.1, 0.13, 0.11, 0.28, '#c98a3a', 14);
  b.cyl(BRASS(), -6.5, 1.34, -4.1, 0.09, 0.02, 0.16, '#c98a3a', 14);
  b.bar(BRASS(), [-6.45, 1.36, -4.1], [-6.2, 1.55, -4.1], 0.014, '#c98a3a', 6);
  barrel(b, 6.1, 0, -4.4, '#6f4b2f');
  REAL.props.crate(b, 8.6, 0, -4.2, 0.2, 0.8, '#8a6a48');
  W.lamps.push(lampPost(b, -8.9, 0, -3.4, '#ffb65c', 2), lampPost(b, 8.9, 0, -3.4, '#ffb65c', 2));
  for (const s of [-1, 1]) {
    // lanterns on the walls
    b.box(IRON(), s * 12.1, 5.2, -8.2, 0.12, 0.5, 0.12, '#2c2a29');
    b.cyl(REAL.glowMat(2.3), s * 11.9, 5, -8, 0.13, 0.13, 0.34, '#ffb65c', 10);
    W.lamps.push([s * 11.9, 5, -8]);
  }

  /* what moves: the works, the hands, the pendulum, the bells */
  const live = W.live;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(R, 72),
    new THREE.MeshBasicMaterial({ map: clockFace(R), fog: false }),
  );
  face.material.color.setScalar(1.18);
  face.position.set(0, 7.2, -14.9);
  live.add(face);
  const hand = (l, w) => {
    const s = new THREE.Shape([[-w, -l * 0.2], [w, -l * 0.2], [w * 0.7, 0], [w * 1.7, l * 0.62], [0, l], [-w * 1.7, l * 0.62], [-w * 0.7, 0]].map(([x, y]) => new THREE.Vector2(x, y))); // prettier-ignore
    const m = new THREE.Mesh(
      new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0x1a100b, roughness: 0.6 }),
    );
    m.position.set(0, 7.2, -14.75);
    live.add(m);
    return m;
  };
  const [h1, h2] = [hand(R * 0.86, 0.2), hand(R * 0.56, 0.3)];
  const wheels = [];
  const wheel = (x, y, z, q, n, c, dir, k = 5, w = 0.42) => {
    const B = new Batch();
    B.geo(c === 'iron' ? IRON() : BRASS(), gear(q, n, w, k), c === 'iron' ? '#5f5750' : c, 0, 0, 0);
    B.cyl(BRASS(), 0, 0, 0, q * 0.13, q * 0.13, w + 0.3, '#e0ac55', 18, PI / 2);
    B.cyl(IRON(), 0, 0, 0, q * 0.06, q * 0.06, w + 0.9, '#3a3532', 12, PI / 2);
    for (let i = 0; i < k; i++) B.ball(BRASS(), cos((i / k) * TAU + 0.02) * q * 0.72, sin((i / k) * TAU + 0.02) * q * 0.72, w / 2 + 0.03, q * 0.035, '#f0cd84', 8); // prettier-ignore
    const g = B.build();
    g.position.set(x, y, z);
    live.add(g);
    wheels.push([g, dir * (9 / n)]);
    // the axle back to the wall
    b.cyl(IRON(), x, y, (z - 13) / 2, 0.09, 0.09, abs(-13 - z), '#3a3532', 10, PI / 2);
  };
  wheel(-10.6, 1.4, -9.6, 3.5, 36, '#c08a3c', 1, 6);
  wheel(-6.0, -1.6, -9.6, 1.95, 20, 'iron', -1, 5);
  wheel(-14.4, 6.2, -9.8, 2.55, 26, 'iron', -1, 5);
  wheel(10.9, 2.2, -9.8, 3.9, 40, '#a8742f', -1, 6);
  wheel(5.6, -1.9, -9.8, 2.75, 28, '#c9984a', 1, 5);
  wheel(14.2, 8.4, -9.9, 3.1, 32, 'iron', 1, 6);
  wheel(-1.4, -6.8, -8, 4.2, 42, '#a8742f', 1, 7);
  wheel(8.4, 12.6, -10.4, 2.3, 24, '#c08a3c', 1, 5);
  wheel(-8.2, 12.4, -10.4, 2.7, 28, '#b98538', -1, 5);
  wheel(5.6, -9.2, -8, 3.1, 30, 'iron', -1, 6);
  const pend = new THREE.Group();
  {
    const B = new Batch();
    B.bar(BRASS(), [0, 0, 0], [0, -13, 0], 0.09, '#c98f3f', 8);
    B.geo(
      BRASS(),
      new THREE.SphereGeometry(1, 34, 18),
      '#e0a94f',
      0,
      -14,
      0,
      0,
      0,
      0,
      new V3(1.7, 1.7, 0.34),
    );
    B.geo(BRASS(), new THREE.TorusGeometry(1.55, 0.1, 8, 50), '#f3cd80', 0, -14, 0.14);
    pend.add(B.build());
    pend.position.set(1, 6, -6.6);
  }
  live.add(pend);
  const bells = [];
  for (const [x, y, q] of [
    [-3.9, 14.6, 1.25],
    [0, 15, 1.5],
    [3.9, 14.6, 1.1],
  ]) {
    const B = new Batch();
    const prof = [[0.001, 0], [0.32, -0.02], [0.5, -0.16], [0.56, -0.5], [0.64, -0.95], [0.86, -1.28], [0.98, -1.42], [0.95, -1.5], [0.82, -1.42], [0.001, -1.2]]; // prettier-ignore
    B.geo(
      BRASS(),
      new THREE.LatheGeometry(
        prof.map(([a, e]) => new THREE.Vector2(a * q * 0.8, e * q * 0.8)),
        36,
      ),
      '#c08d45',
    );
    for (const e of [-0.42, -1.18]) B.geo(BRASS(), new THREE.TorusGeometry((e < -1 ? 0.75 : 0.56) * q * 0.8, 0.025, 6, 40), '#e3b566', 0, e * q * 0.8, 0, 0, PI / 2); // prettier-ignore
    B.ball(IRON(), 0, -1.5 * q * 0.8, 0, 0.15 * q, '#3a3532', 12);
    B.box(T, 0, 0.18, 0, 1.5 * q, 0.32, 0.4, '#5a3f2a');
    const g = B.build();
    g.position.set(x, y, -4.4);
    live.add(g);
    bells.push(g);
  }
  b.box(T, 0, 15.6, -4.4, 14, 0.5, 0.5, '#54392a');
  // light falling in through the glass
  const ray = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0),
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: REAL.U.time }, vertexShader: 'varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec2 q; uniform float t; void main(){ float w = sin( q.x * 3.1416 ); float s = 0.6 + 0.4 * sin( q.x * 23.0 + sin( t * 0.2 ) ) * sin( q.x * 11.0 - t * 0.13 ); gl_FragColor = vec4( vec3( 1.0, 0.66, 0.3 ) * w * w * s * q.y * q.y * 0.16, 1.0 ); }' }),
  ); // prettier-ignore
  ray.scale.set(17, 21, 1);
  ray.position.set(-1, 14.5, -12.4);
  ray.rotation.set(-0.62, 0, 0.14);
  ray.renderOrder = 3;
  live.add(ray);
  W.tick.push((dt, t) => {
    for (const [g, v] of wheels) g.rotation.z = t * v * 0.5;
    h1.rotation.z = t * 0.05 + 0.5;
    h2.rotation.z = t * 0.0042 + 1.7;
    pend.rotation.z = sin(t * 1.35) * 0.3;
    bells.forEach((g, i) => (g.rotation.z = sin(t * 1.1 + i) * 0.035));
  });
}

/* ================================ the market roofs ================================ */
function roofs(b, S, r, W) {
  const H = 17;
  S.solid.forEach(([x0, x1], i) => {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    b.at(cx, -H, -3.1);
    REAL.building(b, w - 0.3, H - 0.5, 9, {
      seed: 5 + i * 3,
      style: 'brick',
      color: ['#b5695a', '#c59a72'][i],
      shop: 3.8,
      lit: 0.45,
      flat: 1,
    });
    b.pop();
    // the edge: stone coping, a moulding under it, brackets
    b.box(STONE(), cx, -0.15, -3.1, w, 0.3, 9.5, '#cdbfa8');
    b.box(STONE(), cx, -0.42, 1.42, w - 0.12, 0.24, 0.5, '#b8aa93');
    b.box(STONE(), cx, -0.62, 1.4, w - 0.3, 0.16, 0.3, '#a89a84');
    for (let x = x0 + 0.5; x < x1 - 0.3; x += 0.82) b.box(STONE(), x, -0.72, 1.46, 0.2, 0.3, 0.34, '#c2b49d');
    for (const [q, x] of [
      [-1, x0],
      [1, x1],
    ])
      b.box(STONE(), x - q * 0.08, -0.42, -3.1, 0.3, 0.24, 9.3, '#b8aa93');
    // gravel and lead on top, tiles by the edge
    b.box(vm('dirt', { macro: 0.2 }), cx, 0.0, -3.4, w - 0.7, 0.02, 7.6, '#d8ccba');
    const s = i ? 1 : -1;
    // chimneys, a skylight, a stair head, pots
    for (const [x, h] of [
      [cx + s * 3.4, 2.6],
      [cx - s * 1.2, 1.9],
    ]) {
      b.box(BRICK(), x, h / 2, -5.4, 1.5, h, 0.9, '#b0705c');
      b.box(STONE(), x, h + 0.08, -5.4, 1.7, 0.16, 1.1, '#cdbfa8');
      for (const q of [-0.42, 0, 0.42]) { b.cyl(PLAIN({ rough: 0.8 }), x + q, h + 0.45, -5.4, 0.17, 0.14, 0.62, '#c0694a', 12); b.cyl(PLAIN(), x + q, h + 0.77, -5.4, 0.12, 0.12, 0.02, '#2a2220', 10); } // prettier-ignore
      W.smoke.push([x, h + 0.9, -5.4]);
    }
    b.box(PLAIN({ rough: 0.6 }), cx + s * 0.9, 0.3, -4.6, 1.8, 0.6, 1.4, '#6d7f7a');
    b.quad(REAL.glowMat(0.95), [cx + s * 0.9 - 0.8, 0.62, -3.95], [cx + s * 0.9 + 0.8, 0.62, -3.95], [cx + s * 0.9 + 0.8, 1.05, -4.7], [cx + s * 0.9 - 0.8, 1.05, -4.7], '#ffcf87'); // prettier-ignore
    for (const q of [-0.8, -0.27, 0.27, 0.8])
      b.bar(IRON(), [cx + s * 0.9 + q, 0.63, -3.93], [cx + s * 0.9 + q, 1.07, -4.7], 0.03, '#4c5a56', 5);
    for (let k = 0; k < 6; k++) {
      const x = cx - s * (2.5 + k * 0.42);
      b.cyl(
        PLAIN({ rough: 0.85 }),
        x,
        0.16,
        -4.9 + (k % 2) * 0.35,
        0.12,
        0.17,
        0.32,
        ['#b8623f', '#c9774f'][k % 2],
        12,
      );
      W.green.push([x, 0.3, -4.9 + (k % 2) * 0.35, 0.34]);
      for (let q = 0; q < 4; q++) b.ball(PLAIN(), x + (r() - 0.5) * 0.24, 0.42 + r() * 0.16, -4.85 + (k % 2) * 0.35 + (r() - 0.5) * 0.2, 0.045, ['#e8506a', '#ffd24a', '#f4f0ea', '#c65fae'][floor(r() * 4)], 7); // prettier-ignore
    }
  });
  /* pigeon lofts to stand on */
  for (const p of S.ledge.slice(1)) {
    const s = sign(p.x);
    boards(b, p.x - p.l, p.x + p.l, p.y, -2.5, 1, r);
    for (const z of [0.9, -2.4]) b.box(BEAM(), p.x, p.y - 0.2, z, p.l * 2 + 0.24, 0.2, 0.16, '#7a5636');
    for (const q of [-1, 1]) {
      b.box(BEAM(), p.x + q * (p.l - 0.2), p.y / 2 - 0.1, -2.4, 0.2, p.y - 0.1, 0.2, '#6e4d31');
      b.bar(
        BEAM(),
        [p.x + q * (p.l - 0.2), p.y - 1.3, -2.35],
        [p.x + q * (p.l - 0.2), p.y - 0.2, 0.6],
        0.06,
        '#6e4d31',
        6,
      );
    }
    b.box(WOOD(), p.x, p.y - 1.35, -2.9, p.l * 1.7, 1.7, 0.9, '#8fa39a');
    for (let k = 0; k < 4; k++) { const x = p.x - 1.05 + k * 0.7; b.cyl(PLAIN(), x, p.y - 1.1, -2.44, 0.14, 0.14, 0.03, '#241d1a', 16, PI / 2); b.box(BEAM(), x, p.y - 1.3, -2.35, 0.34, 0.03, 0.2, '#b58a5c'); } // prettier-ignore
    // washing on a line from the loft to a pole
    const e = [p.x + s * 3.6, 3.1, -3];
    const a = [p.x + s * p.l, p.y - 0.5, -2.6];
    b.cyl(BEAM(), e[0], 1.6, -3, 0.06, 0.05, 3.2, '#7a5636', 8);
    const at = (t) => [lerp(a[0], e[0], t), lerp(a[1], e[1], t) - 0.3 * 4 * t * (1 - t), lerp(a[2], e[2], t)];
    for (let k = 0; k < 8; k++) b.bar(PLAIN(), at(k / 8), at((k + 1) / 8), 0.01, '#efe6d2', 4);
  }
  /* the awning over the alley */
  const p = S.ledge[0];
  for (const s of [-1, 1]) for (const z of [1, -1.9]) { b.cyl(BEAM(), s * 3.05, p.y / 2 - 0.1, z - (z > 0 ? 1.9 : 0), 0.08, 0.07, p.y + 0.2, '#8a6038', 10); b.ball(BRASS(), s * 3.05, p.y + 0.1, z - (z > 0 ? 1.9 : 0), 0.1, '#e0ac55', 10); } // prettier-ignore
  for (const z of [1.02, -1.95])
    b.bar(BEAM(), [-p.l - 0.35, p.y - 0.05, z], [p.l + 0.35, p.y - 0.05, z], 0.05, '#8a6038', 8);
  for (const s of [-1, 1])
    b.bar(BEAM(), [s * 3.05, p.y - 0.05, -1.95], [s * (p.l + 0.1), p.y - 0.05, 1.02], 0.045, '#8a6038', 8);
  cloth(b, 18, 6, (u, v) => [lerp(-p.l, p.l, u), p.y - 0.02 - 0.07 * sin(u * PI * 3) ** 2 * sin(v * PI), lerp(1.02, -1.95, v)], (i) => (i % 2 ? '#f2e6cc' : '#c8452f')); // prettier-ignore
  cloth(b, 18, 1, (u, v) => [lerp(-p.l, p.l, u), p.y - 0.02 - (1 - v) * (0.34 + 0.08 * abs(sin(u * 18 * PI))), 1.03 + (1 - v) * 0.06], (i) => (i % 2 ? '#f2e6cc' : '#c8452f')); // prettier-ignore
  bunting(b, [-2.9, 0.9, 0.9], [2.9, 0.9, 0.9], r, 11, 0.45);
  bunting(b, [-12.4, 4.6, -4.6], [-2.9, 3.9, -3], r, 18, 0.55);
  bunting(b, [12.4, 4.6, -4.6], [2.9, 3.9, -3], r, 18, 0.55);

  /* the street and the town */
  b.box(STONE(), 0, -H - 0.25, -24, 160, 0.5, 60, '#a08f7e');
  for (let k = 0; k < 9; k++) {
    const x = -30 + k * 7.4 + r() * 2;
    if (abs(x) < 13.5 && abs(x) > 2) continue;
    b.at(x, -H, -11.5 - r() * 2.5, (r() - 0.5) * 0.3);
    for (const s of [-1, 1])
      for (const z of [-0.9, 0.9]) b.cyl(BEAM(), s * 1.5, 1.2, z, 0.06, 0.06, 2.4, '#7a5636', 6);
    b.box(WOOD(), 0, 0.9, 0.3, 3.1, 0.12, 1.4, '#a67c50');
    REAL.awning(b, 0, 2.7, 0.3, 3.4, ['#c8452f', '#3f7f8c', '#7f9a55', '#d99a2f'][k % 4]);
    for (let q = 0; q < 12; q++) b.ball(PLAIN(), -1.3 + (q % 6) * 0.5, 1.08, 0.1 + floor(q / 6) * 0.45, 0.17, ['#d8553f', '#e6b04a', '#7f9a55', '#e8864a'][(k + q) % 4], 7); // prettier-ignore
    b.pop();
  }
  const tints = ['#b9705a', '#d0a87a', '#a8604c', '#d9c09a', '#a9b0a0', '#c98f62', '#9a7f8c'];
  const row = (z, y0, h0, h1, n0, sc) => {
    let x = -62 * sc;
    let i = n0;
    while (x < 62 * sc) {
      const w = 7 + r() * 5;
      const h = h0 + r() * (h1 - h0);
      if (!(sc === 1 && abs(x + w / 2 - 21) < 6)) {
        b.at(x + w / 2, y0, z - r() * 2);
        REAL.building(b, w - 0.15, h, 8, { seed: 30 + i, style: ['brick', 'plaster', 'plaster', 'stone'][floor(r() * 4)], color: tints[floor(r() * 7)], shop: 3.6, lit: 0.42 }); // prettier-ignore
        const ro = ['#8a4a34', '#6a4a44', '#9a5a3c', '#5a5358'][floor(r() * 4)];
        const RM = vm('roof', { tile: 1.6 });
        const up = 2.4 + r() * 1.6;
        b.quad(
          RM,
          [-w / 2 - 0.3, h, 4.4],
          [w / 2 + 0.3, h, 4.4],
          [w / 2 + 0.3, h + up, 0],
          [-w / 2 - 0.3, h + up, 0],
          ro,
        );
        b.quad(
          RM,
          [w / 2 + 0.3, h, -4.4],
          [-w / 2 - 0.3, h, -4.4],
          [-w / 2 - 0.3, h + up, 0],
          [w / 2 + 0.3, h + up, 0],
          ro,
        );
        for (const q of [-1, 1]) b.quad(BRICK(), ...(q > 0 ? [[w / 2, h, 4.2], [w / 2, h, -4.2], [w / 2, h + up - 0.1, 0], [w / 2, h + up - 0.1, 0]] : [[-w / 2, h, -4.2], [-w / 2, h, 4.2], [-w / 2, h + up - 0.1, 0], [-w / 2, h + up - 0.1, 0]]), '#a8705a'); // prettier-ignore
        // dormers and a chimney
        for (const q of [-0.25, 0.25]) { b.box(PLAIN(), w * q, h + 1, 3, 1.1, 1.3, 1.6, '#efe4cf'); b.box(REAL.glowMat(r() < 0.5 ? 0.9 : 0.12), w * q, h + 1.05, 3.81, 0.7, 0.8, 0.02, '#ffc877'); b.box(RM, w * q, h + 1.72, 3, 1.35, 0.14, 1.9, ro); } // prettier-ignore
        b.box(BRICK(), w * 0.3, h + up, -1, 0.8, 2, 0.8, '#9a5f4c');
        b.pop();
      }
      x += w;
      i++;
    }
  };
  row(-25, -H, 12, 17.5, 0, 1);
  row(-42, -H, 18, 25, 20, 1.35);
  // the church with its green spire
  b.at(21, -H, -27);
  b.box(STONE(), 0, 13, 0, 6, 26, 6, '#cbb9a0');
  for (const y of [9, 18, 25.7]) b.box(STONE(), 0, y, 0, 6.6, 0.5, 6.6, '#b8a68e');
  for (const x of [-1.2, 1.2]) { b.box(PLAIN(), x, 13.2, 3.02, 1.2, 3.8, 0.1, '#2b2320'); b.cyl(PLAIN(), x, 15.1, 3.02, 0.6, 0.6, 0.1, '#2b2320', 18, PI / 2); } // prettier-ignore
  b.cyl(REAL.glowMat(1.1), 0, 21.8, 3.05, 1.5, 1.5, 0.1, '#ffe3b0', 30, PI / 2);
  b.bar(IRON(), [0, 21.8, 3.14], [0.6, 22.7, 3.14], 0.06, '#241d1a', 4);
  b.bar(IRON(), [0, 21.8, 3.14], [-0.3, 21, 3.14], 0.08, '#241d1a', 4);
  b.geo(PLAIN({ rough: 0.5 }), new THREE.ConeGeometry(4.1, 12, 4, 1).rotateY(PI / 4), '#5f8f80', 0, 32, 0);
  b.ball(BRASS(), 0, 38.4, 0, 0.35, '#e8b85a', 12);
  b.pop();
  /* balloons drifting over it all */
  const list = [];
  for (const [x, y, z, s, c1, c2] of [
    [-17, 11, -34, 1.15, '#d8553f', '#f3e2c0'],
    [8, 17, -52, 1.3, '#3f7f8c', '#e6b04a'],
    [33, 9, -46, 1, '#7a4f8a', '#f0c9a0'],
  ]) {
    const B = new Batch();
    const N = 16;
    const prof = (v) =>
      (v < 0.62
        ? sin((v / 0.62) * PI * 0.5) ** 0.55
        : cos(((v - 0.62) / 0.38) * PI * 0.5) ** 0.75 * 0.8 + 0.2 * (1 - (v - 0.62) / 0.38)) * 3;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 12; j++) {
        const f = (u, v) => { const a = (u / N) * TAU; const q = max(v === 0 ? 0.45 : 0, prof(1 - v / 12)); return [cos(a) * q, (v / 12) * 7, sin(a) * q]; }; // prettier-ignore
        B.quad(CLOTH(), f(i + 1, j), f(i, j), f(i, j + 1), f(i + 1, j + 1), (i >> 1) % 2 ? c1 : c2);
      }
    for (let i = 0; i < 4; i++) B.bar(PLAIN(), [cos(i * 1.571 + 0.78) * 0.5, 0, sin(i * 1.571 + 0.78) * 0.5], [cos(i * 1.571 + 0.78) * 0.42, -1.5, sin(i * 1.571 + 0.78) * 0.42], 0.02, '#4a3a2a', 4); // prettier-ignore
    B.box(WOOD(), 0, -1.8, 0, 0.95, 0.75, 0.95, '#a5794a');
    const g = B.build();
    g.scale.setScalar(s);
    g.position.set(x, y, z);
    W.live.add(g);
    list.push([g, x, y]);
  }
  W.tick.push((dt, t) => list.forEach(([g, x, y], i) => (g.position.set(x + sin(t * 0.05 + i * 2) * 3, y + sin(t * 0.3 + i) * 0.5, g.position.z), (g.rotation.y = t * 0.05 + i)))); // prettier-ignore
}

/* ================================ the windmill ================================ */
function mill(b, S, r, W) {
  const [x0, x1, , low] = S.solid[0];
  const root = W.live;
  const hillY = (x, z) => {
    // the hill the terrace sticks out of, falling away to fields and rolling up again far off
    const d = max(0, -z - 5);
    const near = -1.4 - 0.035 * x * x * sst(0, 8, d + 3) - d * 0.06;
    const far = -13 + 5.5 * sin(x * 0.045 + 1.2) + 4 * sin(z * 0.06 + x * 0.02) + sst(60, 170, -z) * 16;
    const y = lerp(max(near, far), far, sst(9, 40, d + abs(x) * 0.45)) + 0.25 * sin(x * 0.9) * sin(z * 0.7);
    // in front it drops away under the terrace to the meadow below
    return z > -5.5 ? lerp(y, -15 + sin(x * 0.2) * 1.2, sst(-5.5, 1.5, z)) : y;
  };
  const greens = ['#7fa548', '#93b552', '#6c9440', '#b6bf5a', '#d3bd62', '#88a94c'].map((c) => C(c));
  const c = new THREE.Color();
  const field = (x, z) => {
    if (z > -26) return c.copy(greens[0]).lerp(greens[1], 0.5 + 0.5 * sin(x * 0.7 + z * 0.4));
    const u = x * 0.055 + sin(z * 0.03) * 0.8;
    const v = z * 0.06 + sin(x * 0.02) * 0.6;
    const k = abs(floor(u) * 7 + floor(v) * 13) % 6;
    c.copy(greens[k]);
    const e = min(u - floor(u), v - floor(v));
    if (e < 0.05)
      c.multiplyScalar(0.5); // hedges
    else c.multiplyScalar(0.94 + 0.08 * sin((k % 2 ? x : z) * 2.6)); // furrows
    return c;
  };
  root.add(land(-150, 150, -230, 34, 170, 150, hillY, field, vm('grass', { macro: 0.2, matte: true })));
  /* the terrace: turf on a dry stone wall on rock, jutting out of the hill */
  const G = vm('grass', { macro: 0.16, matte: true, tile: 1.6 });
  b.box(G, 0, -0.09, -2.3, x1 - x0, 0.18, 7.6, '#86ab4c');
  for (let i = 0; i < 40; i++) {
    // turf hanging over the edge
    const x = lerp(x0 + 0.2, x1 - 0.2, i / 39);
    b.ball(G, x, -0.12, 1.42, [0.34, 0.14 + 0.08 * r(), 0.2], '#7a9f44', 8);
  }
  const rows = 4;
  for (let j = 0; j < rows; j++) {
    let x = x0 + 0.05;
    const h = 0.3;
    while (x < x1 - 0.1) {
      const w = min(0.35 + r() * 0.55, x1 - 0.05 - x);
      for (const z of [1.28]) b.geo(ROCK(), REAL.shape('tb:stone', () => { const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new V3().fromBufferAttribute(p, i); const l = v.length(); v.multiplyScalar(lerp(1, 0.62 / l, 0.32)); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }), ['#b9ae9c', '#a39a8a', '#c7bca8', '#958c7e'][floor(r() * 4)], x + w / 2, -0.32 - j * h, z - r() * 0.05, 0, 0, (r() - 0.5) * 0.05, new V3(w * 1.04, h * 1.06, 0.6)); // prettier-ignore
      x += w;
    }
    for (const s of [-1, 1]) for (let z = 1; z > -5; z -= 0.7) b.geo(ROCK(), REAL.shape('tb:stone', () => new THREE.BoxGeometry(1, 1, 1)), ['#b9ae9c', '#a39a8a', '#c7bca8'][floor(r() * 3)], s * (x1 - 0.3), -0.32 - j * h, z, 0, 0, 0, new V3(0.62, h * 1.06, 0.72)); // prettier-ignore
  }
  b.box(ROCK(), 0, (low - 1.2) / 2, -2.5, x1 - x0 - 0.5, abs(low) - 1.2, 7, '#8d8474');
  // the crag underneath: one broken face, going round three sides and down into the slope
  root.add(cliff(CRAG(), x1 - 0.55, low + 0.35, -16, 0.95));

  /* the mill */
  const mz = -8.2;
  const [mh, m0, m1] = [10.4, 3.5, 2.35];
  const taper = new THREE.LatheGeometry(
    Array.from(
      { length: 14 },
      (_, i) => new THREE.Vector2(lerp(m0, m1, i / 13) + 0.05 * sin(i), (i / 13) * mh),
    ),
    40,
  );
  b.geo(vm('plaster', { macro: 0.24 }), taper, '#f3ead6', 0, -1.4, mz);
  for (let j = 0; j < 5; j++) for (let i = 0; i < 30; i++) { const a = (i + (j % 2) * 0.5) * (TAU / 30); const q = lerp(m0, m1, j / 26) + 0.02; b.geo(ROCK(), REAL.shape('tb:stone', () => new THREE.BoxGeometry(1, 1, 1)), ['#b9ae9c', '#a39a8a', '#c7bca8'][(i * 7 + j) % 3], cos(a) * q, -1.1 + j * 0.36, mz + sin(a) * q, -a + PI / 2, 0, 0, new V3(0.72, 0.36, 0.26)); } // prettier-ignore
  const onWall = (y, x, f) => {
    const q = lerp(m0, m1, (y + 1.4) / mh);
    const a = Math.asin(x / q);
    b.at(sin(a) * q, y, mz + cos(a) * q, a);
    f();
    b.pop();
  };
  // door, windows, a gallery
  onWall(0.95, -1.75, () => {
    b.box(WOOD(), 0, 0, 0, 1.15, 2, 0.24, '#3f7468');
    b.box(BEAM(), 0, 1.07, 0.04, 1.5, 0.18, 0.4, '#6e4d31');
    for (const q of [-0.66, 0.66]) b.box(BEAM(), q, 0, 0.02, 0.16, 2, 0.32, '#6e4d31');
    b.ball(BRASS(), 0.4, -0.05, 0.16, 0.05, '#e8b85a', 8);
  });
  for (const [x, y] of [[1.7, 2.4], [-1.2, 4.4], [1.15, 6]])
    onWall(y, x, () => {
      b.box(PLAIN({ rough: 0.15 }), 0, 0, 0, 0.66, 0.9, 0.12, '#2c3a44');
      for (const q of [-0.38, 0, 0.38]) b.box(BEAM(), q, 0, 0.05, q ? 0.1 : 0.05, 1.04, 0.14, '#3f7468');
      for (const q of [-0.5, 0, 0.5]) b.box(BEAM(), 0, q, 0.05, 0.86, q ? 0.1 : 0.05, q ? 0.18 : 0.13, '#3f7468');
      b.box(BEAM(), 0, -0.64, 0.16, 0.96, 0.22, 0.28, '#8a6038');
      for (let q = 0; q < 6; q++) b.ball(PLAIN(), -0.36 + q * 0.145, -0.48 + (q % 2) * 0.05, 0.2, 0.08, ['#e8506a', '#f4f0ea', '#ffd24a'][q % 3], 7);
    }); // prettier-ignore
  // the cap: boarded, turning into the wind, with its axle
  b.geo(
    vm('roof', { tile: 0.9 }),
    new THREE.SphereGeometry(1, 34, 14, 0, TAU, 0, PI / 2),
    '#7a4a3a',
    0,
    mh - 1.5,
    mz,
    0,
    0,
    0,
    new V3(m1 + 0.4, 2.7, m1 + 0.4),
  );
  b.cyl(BEAM(), 0, mh - 1.5, mz, m1 + 0.45, m1 + 0.5, 0.34, '#8a6038', 36);
  b.ball(BRASS(), 0, mh + 1.35, mz, 0.17, '#e8b85a', 12);
  const hub = 7.5;
  b.box(BEAM(), 0, hub, -4.9, 0.95, 0.95, 2.4, '#8a6038');
  b.cyl(IRON(), 0, hub, -3, 0.24, 0.24, 3.4, '#4a4c50', 16, PI / 2);

  /* the sails, going round with the match's clock; the benches hang from them (ledges(), below) */
  const sails = new THREE.Group();
  {
    const B = new Batch();
    for (let i = 0; i < 4; i++) {
      B.at(0, 0, 0, 0, 0, (i * PI) / 2);
      B.bar(BEAM(), [0, 0, 0], [6.9, 0, 0], 0.13, '#8a5f3a', 6);
      for (let x = 1.3; x <= 6.8; x += 0.5) B.box(BEAM(), x, 0.62, 0.02, 0.055, 1.3, 0.05, '#a5794a');
      for (const y of [0.42, 0.84, 1.26]) B.box(BEAM(), 4.05, y, 0.02, 5.6, 0.05, 0.05, '#a5794a');
      cloth(B, 12, 3, (u, v) => [1.35 + u * 5.4, 0.1 + v * 1.16, 0.07 + 0.06 * sin(u * PI * 6) ** 2 + 0.1 * sin(v * PI)], (k) => (k > 9 ? '#c8452f' : '#f6eedc')); // prettier-ignore
      B.cyl(IRON(), 4.2, 0, 0.35, 0.09, 0.09, 1.1, '#4a4c50', 12, PI / 2);
      B.pop();
    }
    B.cyl(BRASS(), 0, 0, 0.1, 0.5, 0.42, 0.5, '#c9973f', 24, PI / 2);
    B.ball(BRASS(), 0, 0, 0.36, [0.3, 0.3, 0.18], '#e8b85a', 16);
    sails.add(B.build());
    sails.position.set(0, hub, -1.45);
  }
  root.add(sails);
  W.tick.push((dt, t) => (sails.rotation.z = t * 0.26 + 0.4));

  /* on the terrace, at the back: sacks, a cart wheel, a fence, a bench; trees and sheep further off */
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) { const x = s * (3.9 + i * 1.02); b.box(BEAM(), x, 0.5, -5.4, 0.12, 1.05, 0.12, '#cbb48c'); if (i < 5) for (const y of [0.35, 0.75]) b.box(BEAM(), x + s * 0.51, y, -5.38, 1.05, 0.11, 0.05, '#d9c49c'); } // prettier-ignore
  }
  for (const [x, z, q] of [
    [6.3, -4.6, 0],
    [7, -4.7, 0],
    [6.6, -4.2, 0],
    [6.65, -4.55, 0.55],
  ]) {
    b.ball(CLOTH(), x, 0.33 + q, z, [0.38, 0.36, 0.3], '#d9c7a0', 14);
    b.ball(CLOTH(), x + 0.02, 0.7 + q, z, [0.1, 0.12, 0.1], '#cbb88f', 8);
  }
  b.geo(
    BEAM(),
    REAL.shape('tb:wheel', () => new THREE.TorusGeometry(0.62, 0.05, 8, 26)),
    '#8a5f3a',
    -7.4,
    0.62,
    -5.1,
    0,
    -0.18,
  );
  for (let k = 0; k < 10; k++) b.bar(BEAM(), [-7.4, 0.62, -5.1], [-7.4 + cos(k * 0.628) * 0.6, 0.62 + sin(k * 0.628) * 0.59, -5.1 - sin(k * 0.628) * 0.1], 0.02, '#a5794a', 5); // prettier-ignore
  REAL.props.bench(b, -5, 0, -4.8, 0);
  barrel(b, 8.5, 0, -4.8, '#8a6038');
  for (let i = 0; i < 150; i++) {
    // flowers in the grass
    const x = lerp(x0 + 0.3, x1 - 0.3, r());
    const z = -1.9 - r() * 3.6;
    b.ball(
      PLAIN(),
      x,
      0.13 + r() * 0.1,
      z,
      0.035 + r() * 0.02,
      ['#f6f2ea', '#ffd24a', '#e8506a', '#b98ad8'][floor(r() * 4)],
      5,
    );
  }
  for (let i = 0; i < (LOW ? 260 : 520); i++)
    W.tufts.push([
      lerp(x0 + 0.1, x1 - 0.1, r()),
      -0.02,
      r() < 0.14 ? 1.15 + r() * 0.2 : -1.5 - r() * 4.2,
      0.4 + r() * 0.5,
    ]);
  const flock = [];
  for (let i = 0; i < 26; i++) {
    const x = -34 + r() * 68;
    const z = -20 - r() * 24;
    flock.push([x, hillY(x, z), z, r() * TAU]);
  }
  for (const [x, y, z, a] of flock) {
    b.at(x, y, z, a);
    b.ball(CLOTH(), 0, 0.62, 0, [0.52, 0.36, 0.34], '#f1ebdd', 9);
    b.ball(PLAIN(), 0.55, 0.78, 0, [0.17, 0.15, 0.12], '#3a332e', 8);
    for (const p of [-0.28, 0.28])
      for (const q of [-0.14, 0.14]) b.box(PLAIN(), p, 0.2, q, 0.07, 0.42, 0.07, '#3a332e');
    b.pop();
  }
  // a village in the valley
  for (let i = 0; i < 17; i++) {
    const x = -56 + (i % 9) * 6.4 + r() * 3.4;
    const z = -66 - floor(i / 9) * 13 - r() * 13;
    const y = hillY(x, z) - 0.5;
    b.at(x, y, z, (r() - 0.5) * 0.7);
    const [w, h] = [3.6 + r() * 1.6, 2.6 + r()];
    b.box(PLAIN(), 0, h / 2, 0, w, h, 3.4, ['#f1e6cf', '#e3cfae', '#d9b690'][i % 3]);
    const RM = vm('roof', { tile: 1.6 });
    b.quad(
      RM,
      [-w / 2 - 0.2, h, 1.95],
      [w / 2 + 0.2, h, 1.95],
      [w / 2 + 0.2, h + 1.9, 0],
      [-w / 2 - 0.2, h + 1.9, 0],
      '#a5523a',
    );
    b.quad(
      RM,
      [w / 2 + 0.2, h, -1.95],
      [-w / 2 - 0.2, h, -1.95],
      [-w / 2 - 0.2, h + 1.9, 0],
      [w / 2 + 0.2, h + 1.9, 0],
      '#a5523a',
    );
    for (const q of [-0.8, 0.8]) b.box(PLAIN({ rough: 0.2 }), q, h * 0.55, 1.72, 0.6, 0.8, 0.04, '#3a4650');
    b.pop();
  }
  const trees = [];
  for (let i = 0; i < 70; i++) {
    const x = -90 + r() * 180;
    const z = -24 - r() * 100;
    if (abs(x) < 9 && z > -34) continue;
    const far = z < -58 && r() < 0.5;
    trees.push({
      kind: far ? 'pine' : 'bush',
      x,
      y: hillY(x, z) - 0.2,
      z,
      s: far ? 0.45 + r() * 0.35 : 2 + r() * 1.8,
    });
  }
  for (const [x, z, s] of [
    [-11.8, -9, 1.5],
    [12.4, -9.5, 1.7],
    [-15, -13, 2],
    [16.4, -14, 1.9],
  ])
    trees.push({ kind: 'bush', x, y: hillY(x, z) - 0.2, z, s });
  W.trees.push(...trees);
}

const BUILD = { quay, loft, roofs, mill };

/* ---------------- the ledges that move, each a group of its own ---------------- */
function movers(S, r) {
  const out = [];
  S.ledge.forEach((p, i) => {
    if (!p.at) return;
    const b = new Batch();
    const l = p.l;
    if (S.id === 'quay') {
      // a pallet on four ropes under the crane's hook
      boards(b, -l, l, 0, -1.2, 1, r);
      for (const z of [0.75, -0.1, -0.95]) b.box(BEAM(), 0, -0.17, z, l * 2 - 0.1, 0.16, 0.2, '#7a5636');
      boards(b, -l, l, -0.25, -1.1, 0.9, r, { thick: 0.05 });
      for (const s of [-1, 1]) for (const z of [0.9, -1.1]) { b.bar(CLOTH(), [s * (l - 0.06), -0.1, z], [0, 3.1, -0.1], 0.026, '#c9ab74', 6); b.ball(IRON(), s * (l - 0.06), -0.08, z, 0.07, '#55575a', 8); } // prettier-ignore
      b.geo(
        IRON(),
        REAL.shape('tb:hook', () => new THREE.TorusGeometry(0.17, 0.05, 8, 18, 4.6)),
        '#d8a53f',
        0,
        3.22,
        -0.1,
        0,
        0,
        2.2,
      );
      b.box(IRON(), 0, 3.7, -0.1, 0.5, 0.66, 0.3, '#d8a53f');
      for (const s of [-0.16, 0.16]) b.bar(IRON(), [s, 4, -0.1], [s, 12, -0.1], 0.022, '#3d3f42', 5);
    } else if (S.id === 'loft') {
      boards(b, -l, l, 0, -1.9, 1, r, { shades: ['#8a6240', '#7a5434', '#966c46'] });
      for (const z of [0.9, -1.8]) b.box(BEAM(), 0, -0.22, z, l * 2 + 0.1, 0.26, 0.2, '#5a3f2a');
      for (const z of [1.02, -1.92]) b.box(BRASS(), 0, -0.22, z, l * 2 - 0.1, 0.05, 0.02, '#d09a44');
      for (const s of [-1, 1]) for (const z of [0.9, -1.8]) { b.box(BRASS(), s * (l - 0.05), -0.2, z, 0.2, 0.34, 0.26, '#c08d3f'); chain(b, s * (l - 0.05), 0, 7.5, z, '#8a7f70', 0.055); } // prettier-ignore
      // the weight underneath that keeps it level
      b.bar(IRON(), [0, -0.3, -0.45], [0, -1.1, -0.45], 0.03, '#5d5650', 6);
      b.geo(BRASS(), new THREE.LatheGeometry([[0.001, 0], [0.3, 0.04], [0.36, 0.2], [0.33, 0.75], [0.1, 0.9], [0.001, 0.92]].map(([x, y]) => new THREE.Vector2(x, y)), 24), '#b98538', 0, -2, -0.45); // prettier-ignore
    } else if (S.id === 'mill') {
      boards(b, -l, l, 0, -1.05, 0.95, r, { shades: ['#c9a06a', '#b88d56', '#d6b07c'] });
      for (const z of [0.85, -0.95]) b.box(BEAM(), 0, -0.17, z, l * 2 + 0.06, 0.16, 0.14, '#8a5f3a');
      for (const s of [-1, 1]) {
        b.bar(IRON(), [s * (l - 0.1), -0.05, -0.95], [0, 1, -1.02], 0.034, '#4a4c50', 6);
        b.bar(CLOTH(), [s * (l - 0.1), -0.05, 0.86], [0, 1, 0.3], 0.02, '#c9ab74', 6);
      }
      b.cyl(IRON(), 0, 1, -0.4, 0.075, 0.075, 1.5, '#4a4c50', 12, PI / 2);
      b.ball(BRASS(), 0, 1, 0.36, 0.11, '#e8b85a', 12);
      // a striped cushion hung over the front
      cloth(b, 10, 1, (u, v) => [lerp(-l + 0.1, l - 0.1, u), -0.08 - (1 - v) * (0.24 + 0.05 * abs(sin(u * 10 * PI))), 0.98], (k) => (k % 2 ? '#f6eedc' : ['#c8452f', '#3f7f8c', '#e6b04a', '#7f9a55'][i])); // prettier-ignore
    }
    const g = b.build();
    g.traverse((o) => (o.frustumCulled = false));
    out.push([g, p]);
  });
  return out;
}

/** Builds a stage. Gives back what the game needs to run it. */
export async function buildWorld(scene, S, renderer, { step = async () => {} } = {}) {
  const L = LOOKS[S.id];
  const root = new THREE.Group();
  scene.add(root);
  const r = rng(S.i * 31 + 5);
  const dome = REAL.sky(L.sky);
  scene.add(dome);
  scene.environment = REAL.env(renderer, dome, { gain: L.env, key: 'tb' + S.id, panels: L.panels || [] });
  scene.fog = new THREE.FogExp2(0xffffff, L.fog[1]);
  scene.fog.color.copy(C(L.fog[0]));
  const sun = REAL.sunLight({ ...L.sun, span: LOW ? 22 : 26 });
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(...L.hemi);
  scene.add(hemi);
  await step(0.1);

  const W = { live: new THREE.Group(), lamps: [], smoke: [], tick: [], green: [], tufts: [], trees: [] };
  const b = new Batch();
  BUILD[S.id](b, S, r, W);
  await step(0.45);
  root.add(b.build(), W.live);
  const move = movers(S, r);
  for (const [g] of move) root.add(g);
  await step(0.65);
  if (W.trees.length) root.add(REAL.forest(W.trees, { variants: 2 }));
  if (W.tufts.length) root.add(REAL.tufts(W.tufts, { color: '#a9c860', h: 0.36 }));
  if (W.green.length) root.add(REAL.tufts(W.green, { color: '#8fb35a', h: 0.8, w: 0.6 }));
  if (W.lamps.length) root.add(REAL.halos(W.lamps.map(([x, y, z]) => ({ x, y, z, r: S.id === 'loft' ? 1.7 : 1, color: '#ffa94f', power: S.id === 'loft' ? 0.6 : 0.4 })))); // prettier-ignore
  if (S.id === 'quay') {
    const w = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 420).rotateX(-PI / 2),
      REAL.water({ color: '#1f5560', waves: 0.5, rough: 0.07, env: 1.35 }),
    );
    w.position.set(0, -6.6, -120);
    w.receiveShadow = true;
    root.add(w, birds(LOW ? 9 : 16, [0, 9, -20, 19, 9, 11], '#f4f1ea'));
  } else if (S.id === 'roofs') root.add(birds(LOW ? 8 : 14, [0, 7, -15, 17, 7, 7], '#8d8f9c'));
  else if (S.id === 'mill') root.add(birds(LOW ? 6 : 11, [0, 11, -30, 24, 9, 14], '#33363c'));
  const [kind, color, power] = L.air;
  const air = REAL.weather(kind, { n: LOW ? 100 : 220, box: 32, color, power });
  scene.add(air);
  await step(0.85);
  const o = { x: 0, y: 0 };
  return {
    L,
    root,
    sun,
    hemi,
    /** Where chimneys smoke: [x, y, z][]. */
    smoke: W.smoke,
    /** t: the match clock in seconds, so what moves is in the same place on every device. */
    tick(dt, t, x, y) {
      REAL.tick(dt);
      sun.follow(x, 0, y);
      for (const [g, p] of move) {
        ledgeAt(p, t, o);
        g.position.set(o.x, o.y, 0);
      }
      for (const f of W.tick) f(dt, t);
    },
    dispose() {
      for (const q of [root, dome, sun, sun.target, hemi, air]) scene.remove(q);
      root.traverse((q) => {
        if (q.isInstancedMesh) q.dispose?.();
        else if (q.isMesh) q.geometry.dispose();
      });
      sun.shadow.map?.dispose();
    },
  };
}
