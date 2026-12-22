// Small tools for making shapes: turned wood, beams, ropes, and a basket that joins them into one mesh per material.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PLANK_W, PLANK_L } from './bake.js';
import { clamp } from './course.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const C = (h) => new THREE.Color(h);
export const ss = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- shapes
export const M4 = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler();
const NM = new THREE.Matrix3();
/**
 * What geometry.applyMatrix4 does, straight on the arrays: a course is put together from many thousands of small shapes,
 * and it should open in the blink of an eye.
 */
function bake(g, m) {
  const p = g.attributes.position.array,
    e = m.elements;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i],
      y = p[i + 1],
      z = p[i + 2];
    p[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  g.attributes.position.needsUpdate = true;
  if (g.attributes.normal) {
    const n = g.attributes.normal.array,
      k = NM.getNormalMatrix(m).elements;
    for (let i = 0; i < n.length; i += 3) {
      const x = n[i],
        y = n[i + 1],
        z = n[i + 2];
      const a = k[0] * x + k[3] * y + k[6] * z,
        b = k[1] * x + k[4] * y + k[7] * z,
        c = k[2] * x + k[5] * y + k[8] * z;
      const l = 1 / (Math.sqrt(a * a + b * b + c * c) || 1);
      n[i] = a * l;
      n[i + 1] = b * l;
      n[i + 2] = c * l;
    }
    g.attributes.normal.needsUpdate = true;
  }
  if (g.boundingBox) g.computeBoundingBox();
  if (g.boundingSphere) g.computeBoundingSphere();
  return g;
}
/** Every corner of every triangle written out. */
function loose(g) {
  const ix = g.index.array,
    out = new THREE.BufferGeometry();
  for (const k in g.attributes) {
    const a = g.attributes[k],
      w = a.itemSize,
      from = a.array,
      to = new from.constructor(ix.length * w);
    for (let i = 0, o = 0; i < ix.length; i++)
      for (let j = 0, q = ix[i] * w; j < w; j++) to[o++] = from[q + j];
    out.setAttribute(k, new THREE.BufferAttribute(to, w, a.normalized));
  }
  return out;
}
/** Many loose shapes as one, with a sphere round it. (They were never drawn, so there is nothing to free.) */
function join(list) {
  const out = new THREE.BufferGeometry();
  for (const k in list[0].attributes) {
    const w = list[0].attributes[k].itemSize;
    let n = 0;
    for (const g of list) n += g.attributes[k].array.length;
    const to = new Float32Array(n);
    n = 0;
    for (const g of list) {
      to.set(g.attributes[k].array, n);
      n += g.attributes[k].array.length;
    }
    out.setAttribute(k, new THREE.BufferAttribute(to, w));
  }
  const p = out.attributes.position.array,
    a = [1e9, 1e9, 1e9],
    b = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const v = p[i + j];
      if (v < a[j]) a[j] = v;
      if (v > b[j]) b[j] = v;
    }
  const c = V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  let r = 0;
  for (let i = 0; i < p.length; i += 3)
    r = Math.max(r, (p[i] - c.x) ** 2 + (p[i + 1] - c.y) ** 2 + (p[i + 2] - c.z) ** 2);
  out.boundingSphere = new THREE.Sphere(c, Math.sqrt(r));
  return out;
}
export const put = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) =>
  bake(
    g,
    M4.compose(
      V(x, y, z),
      Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')),
      typeof s === 'number' ? V(s, s, s) : V(...s),
    ),
  );
/** Sets uvs in metres from the side each face looks at: long says which way the grain runs. */
export function uvMetres(g, long = 'z', su = 1, sv = 1, ou = 0, ov = 0) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = g.attributes.uv;
  const P = p.array,
    N = n.array,
    T = uv.array;
  for (let i = 0, k = 0, o = 0; i < p.count; i++, k += 3, o += 2) {
    const x = P[k],
      y = P[k + 1],
      z = P[k + 2];
    const ax = Math.abs(N[k]),
      ay = Math.abs(N[k + 1]),
      az = Math.abs(N[k + 2]);
    const flat = ay >= ax && ay >= az;
    let u, v;
    if (long === 'z') {
      u = flat || ax < az ? x : y;
      v = flat || ax >= az ? z : y;
    } else if (long === 'x') {
      u = flat || az < ax ? z : y;
      v = flat || az >= ax ? x : y;
    } else {
      u = ax >= az ? z : x;
      v = y;
    }
    T[o] = (u + ou) * su;
    T[o + 1] = (v + ov) * sv;
  }
  uv.needsUpdate = true;
  return g;
}
const BOXES = new Map();
/** A box with rounded edges. The same sizes come back all the time, so each is worked out once and copied. */
export function box(w, h, d, r = 0.02) {
  const key = `${w},${h},${d},${r}`;
  let a = BOXES.get(key);
  if (!a) {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w * 0.45, h * 0.45, d * 0.45));
    if (BOXES.size > 1500) BOXES.clear();
    BOXES.set(key, (a = [g.attributes.position.array, g.attributes.normal.array, g.attributes.uv.array]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a[0].slice(), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a[1].slice(), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(a[2].slice(), 2));
  return g;
}
export const lathe = (pts, seg = 14) =>
  new THREE.LatheGeometry(
    pts.map(([x, y]) => new THREE.Vector2(x, y)),
    seg,
  );
export const plank = (g, o = 0) => uvMetres(g, 'z', 1 / PLANK_W, 1 / PLANK_L, o, o * 1.7);
export const beamUv = (g, long, o = 0) => uvMetres(g, long, 1 / PLANK_W, 1 / PLANK_L, o * 0.37, o);
export const paintUv = (g, long = 'x') => uvMetres(g, long, 0.9, 0.35);
export const tint = (g, hex) => {
  const c = hex.isColor ? hex : C(hex);
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
/** A rope hanging between two points. */
export function rope(a, b, sag, r = 0.021) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(
      a
        .clone()
        .lerp(b, t)
        .add(V(0, -sag * 4 * t * (1 - t), 0)),
    );
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, r, 6);
  const uv = g.attributes.uv,
    l = a.distanceTo(b);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * l * 3.2);
  return g;
}

const NOSHADE = new Set(['glow', 'boost', 'ember', 'icicle', 'plant', 'flame']);
/** Collects shapes by material and turns them into one mesh each. */
export class Batch {
  constructor(mats) {
    this.mats = mats;
    this.by = {};
  }
  add(mat, g, m) {
    if (g.index) g = loose(g);
    if (m) bake(g, m);
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv', 'color'].includes(k) && !(k === 'aW' && mat === 'plant'))
        g.deleteAttribute(k);
    if (this.mats[mat].vertexColors && !g.attributes.color) tint(g, 0xffffff);
    if (!this.mats[mat].vertexColors && g.attributes.color) g.deleteAttribute('color');
    (this.by[mat] = this.by[mat] || []).push(g);
    return this;
  }
  build(parent, shadow = true) {
    const out = [];
    for (const k of Object.keys(this.by)) {
      const g = join(this.by[k]);
      const m = new THREE.Mesh(g, this.mats[k]);
      m.castShadow = shadow && !NOSHADE.has(k);
      m.receiveShadow = true;
      parent.add(m);
      out.push(m);
    }
    this.by = {};
    return out;
  }
}
