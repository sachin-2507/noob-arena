// Cheese wheels: a waxy rind with soft shoulders, faces full of real holes, a paper band round the middle and a
// round label on each side.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rngFrom } from './course.js';
import { WHEELS } from './looks.js';
import { dissolve } from './near.js';
export { WHEELS };

export const WR = 0.55, // radius, the same as in sim.js
  WW = 0.215; // half its width

const lin = (h) => new THREE.Color(h);

/** The face of a rat, drawn in one colour: the maker's mark on bands, badges and signs. */
export function ratMark(g, x, y, r, ink, paper) {
  g.save();
  g.translate(x, y);
  g.fillStyle = ink;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * r * 0.62, -r * 0.5, r * 0.46, 0, 7);
    g.fill();
  }
  g.beginPath();
  g.moveTo(-r * 0.66, -r * 0.18);
  g.bezierCurveTo(-r * 0.7, r * 0.5, -r * 0.26, r * 0.86, 0, r * 0.88);
  g.bezierCurveTo(r * 0.26, r * 0.86, r * 0.7, r * 0.5, r * 0.66, -r * 0.18);
  g.bezierCurveTo(r * 0.5, -r * 0.66, -r * 0.5, -r * 0.66, -r * 0.66, -r * 0.18);
  g.fill();
  g.fillStyle = paper;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(s * r * 0.64, -r * 0.52, r * 0.25, 0, 7);
    g.fill();
    g.beginPath();
    g.ellipse(s * r * 0.27, r * 0.05, r * 0.1, r * 0.14, 0, 0, 7);
    g.fill();
  }
  g.beginPath();
  g.ellipse(0, r * 0.62, r * 0.13, r * 0.09, 0, 0, 7);
  g.fill();
  g.restore();
}

function labelTexture(w, renderer) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const g = c.getContext('2d');
  // the band: top 128 px, round the whole wheel
  g.fillStyle = w.band;
  g.fillRect(0, 0, 2048, 512);
  const rnd = rngFrom(4);
  g.globalAlpha = 0.05;
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rnd() < 0.5 ? '#000' : '#fff';
    g.fillRect(rnd() * 2048, rnd() * 128, 20 + rnd() * 90, 1);
  }
  g.globalAlpha = 1;
  g.fillStyle = w.ink;
  g.fillRect(0, 7, 2048, 4);
  g.fillRect(0, 117, 2048, 4);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 2; i++) {
    const x = 512 + i * 1024;
    g.font = '800 92px "Grandstander", "Arial Rounded MT Bold", "Arial Black", sans-serif';
    g.fillStyle = w.ink;
    g.fillText('ROLLER', x - 180, 70);
    ratMark(g, x + 330, 62, 40, w.ink, w.band);
  }
  // the badge: a 384 px square below
  g.save();
  g.translate(192, 320);
  g.fillStyle = w.band;
  g.beginPath();
  g.arc(0, 0, 190, 0, 7);
  g.fill();
  g.strokeStyle = w.ink;
  g.lineWidth = 9;
  g.beginPath();
  g.arc(0, 0, 170, 0, 7);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 154, 0, 7);
  g.stroke();
  ratMark(g, 0, 10, 100, w.ink, w.band);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function holesOf(w, side) {
  const rnd = rngFrom(17 + side * 31 + w.holes);
  const list = [];
  for (let n = 0; list.length < w.holes && n < 900; n++) {
    const a = rnd() * Math.PI * 2,
      d = 0.2 + Math.sqrt(rnd()) * 0.27,
      r = (0.018 + rnd() * rnd() * 0.05) * w.size;
    const h = { y: Math.sin(a) * d, z: Math.cos(a) * d, r };
    if (d + r > 0.485 || d - r < 0.155) continue;
    if (list.every((o) => Math.hypot(o.y - h.y, o.z - h.z) > o.r + h.r + 0.012)) list.push(h);
  }
  return list;
}

function buildGeo(w, fine) {
  const rind = lin(w.rind),
    faceC = lin(w.face),
    holeC = lin(w.hole);
  const c = new THREE.Color();
  const parts = [];
  // ---- the rind, turned on a lathe and then nudged a little out of true
  const seg = fine ? 96 : 40,
    pts = [];
  const shoulder = fine ? 9 : 5;
  const rr = 0.075;
  const prof = (s) => {
    for (let i = 0; i <= shoulder; i++) {
      const a = (i / shoulder) * (Math.PI / 2);
      const p = [WR - rr + Math.sin(a) * rr, (WW - rr + Math.cos(a) * rr) * s];
      s > 0 ? pts.push(p) : pts.unshift(p);
    }
  };
  prof(-1);
  pts.length && pts.reverse();
  const lower = pts.splice(0).sort((a, b) => a[1] - b[1]);
  prof(1);
  const upper = pts.splice(0).sort((a, b) => a[1] - b[1]);
  const line = [...lower, ...upper].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(line, seg);
  g.rotateZ(-Math.PI / 2); // axis along x
  const p = g.attributes.position,
    uv = g.attributes.uv;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const a = Math.atan2(y, z),
      r = Math.hypot(y, z);
    const edge = Math.min(1, Math.abs(x) / WW);
    const lump =
      1 +
      edge *
        edge *
        (0.006 * Math.sin(a * 5 + x * 9) + 0.0045 * Math.sin(a * 13 + 2) + 0.003 * Math.sin(a * 23));
    p.setXYZ(i, x * (1 - 0.012 * (1 + Math.sin(a * 7 + 1))), y * lump, z * lump);
    c.copy(rind).lerp(faceC, r < WR - rr * 0.6 ? 0.35 : 0);
    c.toArray(col, i * 3);
    uv.setXY(i, (a / (Math.PI * 2)) * 4, x * 1.4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  // join the normals over the lathe's seam
  const nn = g.attributes.normal,
    row = line.length;
  for (let i = 0; i < row; i++) {
    const a = i,
      b = seg * row + i;
    const v = new THREE.Vector3(
      nn.getX(a) + nn.getX(b),
      nn.getY(a) + nn.getY(b),
      nn.getZ(a) + nn.getZ(b),
    ).normalize();
    nn.setXYZ(a, v.x, v.y, v.z);
    nn.setXYZ(b, v.x, v.y, v.z);
  }
  parts.push(g.toNonIndexed ? g : g);
  // ---- both faces, with the holes pressed in
  for (const s of [1, -1]) {
    const hs = holesOf(w, s);
    const nr = fine ? 30 : 12,
      na = fine ? 110 : 40;
    const f = new THREE.PlaneGeometry(1, 1, na, nr);
    const q = f.attributes.position,
      fu = f.attributes.uv;
    const fc = new Float32Array(q.count * 3);
    const R = WR - rr + 0.016; // tucked under the rind, so there is never a gap
    for (let i = 0; i < q.count; i++) {
      const u = fu.getX(i),
        v = fu.getY(i);
      const a = u * Math.PI * 2,
        r = v * R;
      const y = Math.sin(a) * r,
        z = Math.cos(a) * r;
      let dip = 0,
        dark = 0;
      for (const h of hs) {
        const d = Math.hypot(y - h.y, z - h.z) / h.r;
        if (d < 1.25) {
          dip = Math.max(dip, h.r * 0.85 * Math.sqrt(Math.max(0, 1 - d * d)));
          dark = Math.max(dark, THREE.MathUtils.smoothstep(1.12 - d, 0, 0.35));
        }
      }
      const bulge = 0.006 * (1 - v * v) + 0.003 * Math.sin(y * 21) * Math.sin(z * 17);
      q.setXYZ(i, s * (WW - 0.001 + bulge - dip - 0.03 * THREE.MathUtils.smoothstep(v, 0.945, 1)), y, z);
      c.copy(faceC).lerp(rind, THREE.MathUtils.smoothstep(v, 0.72, 1) * 0.8);
      c.lerp(holeC, dark * 0.85);
      c.toArray(fc, i * 3);
      fu.setXY(i, z * 1.5, y * 1.5);
    }
    if (s < 0) {
      const ix = f.index.array;
      for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    }
    f.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    f.computeVertexNormals();
    parts.push(f);
  }
  const cheese = mergeGeometries(parts);
  // ---- the paper: band and badges on one texture
  const paper = [];
  const bh = 0.118;
  const band = new THREE.CylinderGeometry(WR + 0.004, WR + 0.004, bh * 2, fine ? 96 : 40, 1, true);
  const bu = band.attributes.uv;
  for (let i = 0; i < bu.count; i++) bu.setXY(i, bu.getX(i), 0.75 + bu.getY(i) * 0.25);
  band.rotateZ(-Math.PI / 2);
  paper.push(band);
  for (const s of [1, -1]) {
    const d = new THREE.CircleGeometry(0.118, fine ? 40 : 20);
    const u = d.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * 380 + 2) / 2048, (u.getY(i) * 380 + 2) / 512);
    d.rotateY((s * Math.PI) / 2);
    d.translate(s * (WW + 0.0095), 0, 0);
    paper.push(d);
  }
  return { cheese, paper: mergeGeometries(paper) };
}

const cache = new Map();
export function wheelParts(i, fine, tex, renderer) {
  const key = i + (fine ? 'f' : 'c');
  if (cache.has(key)) return cache.get(key);
  const w = WHEELS[i];
  const other = cache.get(i + (fine ? 'c' : 'f'));
  const mats = other
    ? other.mats
    : [
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          map: tex.wax.map,
          normalMap: tex.wax.normalMap,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: tex.wax.roughnessMap,
          roughness: 1.05 + (w.rough || 0) * 1.6,
          metalness: w.metal || 0,
          emissive: w.metal ? 0 : w.face,
          emissiveIntensity: w.metal ? 0 : 0.035, // cheese lets a little light through
        }),
        new THREE.MeshStandardMaterial({
          map: labelTexture(w, renderer),
          roughness: 0.62,
          normalMap: tex.wax.normalMap,
          normalScale: new THREE.Vector2(0.12, 0.12),
        }),
      ];
  if (!other) mats.forEach((m) => dissolve(m));
  const o = { ...buildGeo(w, fine), mats };
  cache.set(key, o);
  return o;
}

/** A wheel standing on its rim: the group's origin is the wheel's middle, and it rolls about x. */
export class Wheel {
  constructor(i, fine, tex, renderer) {
    const p = wheelParts(i, fine, tex, renderer);
    this.group = new THREE.Group();
    for (const [g, m] of [
      [p.cheese, p.mats[0]],
      [p.paper, p.mats[1]],
    ]) {
      const q = new THREE.Mesh(g, m);
      q.castShadow = g === p.cheese;
      q.receiveShadow = true;
      this.group.add(q);
    }
  }
}
