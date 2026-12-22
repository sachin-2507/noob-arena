// Everything that grows (and the rocks between it): one picture with leaves, needles, fronds and bark, painted here,
// and trees made of a few dozen cards of it. Thousands of plants cost a handful of draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rngFrom, lerp, clamp, TAU } from './course.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);

// ---------------------------------------------------------------- the picture
// where things are in it: [x0, y0, x1, y1], from the bottom left
export const CELL = {
  leaves: [0, 0.5, 0.5, 1],
  bough: [0.5, 0.75, 1, 1],
  frond: [0.5, 0.5, 1, 0.75],
  bark: [0, 0.02, 0.24, 0.48],
  fern: [0.26, 0.01, 0.49, 0.49],
  grass: [0.51, 0.26, 0.74, 0.49],
  plain: [0.77, 0.27, 0.98, 0.48],
  vine: [0.51, 0.01, 0.62, 0.24],
  bloom: [0.76, 0.01, 0.99, 0.24],
  moss: [0.64, 0.01, 0.74, 0.24],
};
let TEX = null;
export function atlas(renderer, hi) {
  if (TEX) return TEX;
  const S = hi ? 1024 : 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  const rnd = rngFrom(21);
  const cell = (name, f) => {
    const [x0, y0, x1, y1] = CELL[name];
    g.save();
    g.beginPath();
    g.rect(x0 * S, (1 - y1) * S, (x1 - x0) * S, (y1 - y0) * S);
    g.clip();
    g.translate(x0 * S, (1 - y1) * S);
    g.scale((x1 - x0) * S, (y1 - y0) * S);
    f();
    g.restore();
  };
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  const leaf = (x, y, a, l, w, h, s, li) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const gr = g.createLinearGradient(0, -w, 0, w);
    gr.addColorStop(0, hsl(h, s, li * 1.22));
    gr.addColorStop(0.49, hsl(h, s, li));
    gr.addColorStop(0.51, hsl(h, s, li * 0.74));
    gr.addColorStop(1, hsl(h, s, li * 0.86));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(l * 0.25, -w * 1.25, l * 0.75, -w, l, 0);
    g.bezierCurveTo(l * 0.75, w, l * 0.25, w * 1.25, 0, 0);
    g.fill();
    g.strokeStyle = hsl(h, s * 0.7, li * 1.5);
    g.lineWidth = w * 0.09;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l * 0.92, 0);
    g.stroke();
    g.restore();
  };
  // a twig with many leaves, dark ones behind, light ones in front
  cell('leaves', () => {
    for (let k = 0; k < 230; k++) {
      const t = k / 230;
      const a = rnd() * TAU,
        r = Math.sqrt(rnd()) * 0.4 * (0.82 + 0.18 * Math.sin(a * 5 + 1) + 0.1 * Math.sin(a * 9));
      const l = 0.075 + rnd() * 0.05;
      leaf(
        0.5 + Math.cos(a) * r,
        0.5 + Math.sin(a) * r,
        a + (rnd() - 0.5) * 2.4,
        l,
        l * 0.3,
        78 + rnd() * 34,
        42 + rnd() * 20,
        12 + t * 26 + rnd() * 8,
      );
    }
  });
  // a pine bough under snow: tip on the right
  cell('bough', () => {
    const needles = (li, dy, n) => {
      for (let k = 0; k < n; k++) {
        const t = rnd();
        const x = 0.03 + t * 0.9,
          w = (1 - Math.pow(t, 2.2)) * 0.36 + 0.06;
        const s = rnd() < 0.5 ? -1 : 1;
        const q = rnd();
        const bx = x,
          by = 0.5 + s * q * w;
        g.strokeStyle = hsl(142 + rnd() * 26, 24 + rnd() * 16, li + rnd() * 11);
        g.lineWidth = 0.006 + rnd() * 0.006;
        g.beginPath();
        g.moveTo(bx, by + dy);
        g.lineTo(bx + 0.035 + rnd() * 0.03, by + s * (0.05 + rnd() * 0.07) + dy);
        g.stroke();
      }
    };
    g.strokeStyle = '#33261c';
    g.lineWidth = 0.03;
    g.beginPath();
    g.moveTo(0, 0.5);
    g.lineTo(0.9, 0.5);
    g.stroke();
    needles(21, 0.02, 900);
    needles(28, 0, 800);
    for (let k = 0; k < 210; k++) {
      const t = Math.pow(rnd(), 0.8);
      const w = (1 - Math.pow(t, 2.2)) * 0.27 + 0.03;
      const x = 0.05 + t * 0.86,
        y = 0.5 + (rnd() - 0.5) * 2 * w;
      const r = 0.012 + rnd() * 0.03;
      g.fillStyle = `rgba(${225 + rnd() * 30},${236 + rnd() * 19},255,${0.75 + rnd() * 0.25})`;
      g.beginPath();
      g.ellipse(x, y, r * 1.1, r * 1.5, rnd() * 3, 0, 7);
      g.fill();
    }
    needles(32, 0.03, 120);
  });
  cell('frond', () => {
    for (let k = 0; k < 74; k++) {
      const t = k / 74,
        x = 0.05 + t * 0.9;
      const l = 0.44 * Math.pow(Math.sin(Math.min(1, t * 1.02 + 0.1) * Math.PI), 0.55) + 0.03;
      for (const s of [-1, 1]) {
        g.save();
        g.translate(x, 0.5);
        g.scale(0.55, 1);
        g.restore();
        const dx = 0.05 + 0.05 * (1 - t);
        g.fillStyle = hsl(76 + rnd() * 26, 46 + rnd() * 12, 19 + rnd() * 15);
        g.beginPath();
        g.moveTo(x - 0.006, 0.5);
        g.quadraticCurveTo(x + dx * 0.6, 0.5 + s * l * 0.6, x + dx, 0.5 + s * l);
        g.quadraticCurveTo(x + dx * 0.9, 0.5 + s * l * 0.5, x + 0.008, 0.5);
        g.fill();
      }
    }
    g.strokeStyle = hsl(62, 40, 42);
    g.lineWidth = 0.018;
    g.beginPath();
    g.moveTo(0, 0.5);
    g.lineTo(0.95, 0.5);
    g.stroke();
  });
  cell('bark', () => {
    g.fillStyle = '#8b8178';
    g.fillRect(0, 0, 1, 1);
    for (let k = 0; k < 520; k++) {
      const x = rnd(),
        y = rnd();
      const v = 60 + rnd() * 130;
      g.fillStyle = `rgba(${v * 1.05},${v * 0.95},${v * 0.84},0.4)`;
      g.fillRect(x, y, 0.008 + rnd() * 0.03, 0.05 + rnd() * 0.2);
    }
    for (let k = 0; k < 70; k++) {
      g.strokeStyle = `rgba(30,22,16,${0.3 + rnd() * 0.4})`;
      g.lineWidth = 0.006 + rnd() * 0.012;
      const x = rnd();
      g.beginPath();
      g.moveTo(x, rnd());
      g.bezierCurveTo(x + 0.03, rnd(), x - 0.03, rnd(), x + (rnd() - 0.5) * 0.08, rnd());
      g.stroke();
    }
  });
  cell('fern', () => {
    // one long leaf standing up, slit at the sides
    for (let k = 0; k < 46; k++) {
      const t = k / 46,
        y = 0.98 - t * 0.94;
      const l = 0.46 * Math.pow(Math.sin(clamp(t * 0.9 + 0.12, 0, 1) * Math.PI), 0.7);
      for (const s of [-1, 1]) {
        g.fillStyle = hsl(92 + rnd() * 24, 44 + rnd() * 14, (s > 0 ? 17 : 23) + rnd() * 11);
        g.beginPath();
        g.moveTo(0.5, y + 0.012);
        g.quadraticCurveTo(0.5 + s * l * 0.6, y - 0.02, 0.5 + s * l, y - 0.07);
        g.quadraticCurveTo(0.5 + s * l * 0.6, y + 0.018, 0.5, y - 0.016);
        g.fill();
      }
    }
    g.strokeStyle = hsl(80, 36, 40);
    g.lineWidth = 0.02;
    g.beginPath();
    g.moveTo(0.5, 1);
    g.lineTo(0.5, 0.05);
    g.stroke();
  });
  cell('grass', () => {
    for (let k = 0; k < 130; k++) {
      const x = 0.5 + (rnd() - 0.5) * 0.5,
        b = (rnd() - 0.5) * 0.7;
      g.strokeStyle = hsl(46 + rnd() * 22, 34 + rnd() * 18, 26 + rnd() * 26);
      g.lineWidth = 0.008 + rnd() * 0.012;
      g.beginPath();
      g.moveTo(x, 1);
      g.quadraticCurveTo(x + b * 0.2, 0.6, x + b * 0.7, 0.1 + rnd() * 0.5);
      g.stroke();
    }
  });
  cell('plain', () => {
    g.fillStyle = '#d2d2d2';
    g.fillRect(-0.2, -0.2, 1.4, 1.4);
    for (let k = 0; k < 2200; k++) {
      const v = rnd() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${0.04 + rnd() * 0.1})`;
      g.beginPath();
      g.ellipse(rnd(), rnd(), 0.005 + rnd() * 0.05, 0.005 + rnd() * 0.03, rnd() * 3, 0, 7);
      g.fill();
    }
  });
  cell('vine', () => {
    g.strokeStyle = '#3c3a20';
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(0.5, 0);
    for (let k = 1; k <= 10; k++) g.lineTo(0.5 + (rnd() - 0.5) * 0.16, k / 10);
    g.stroke();
    for (let k = 0; k < 60; k++) {
      const y = rnd() * 0.96,
        s = rnd() < 0.5 ? -1 : 1;
      g.save();
      g.translate(0.5, y);
      g.scale(1, 0.5);
      leaf(
        0,
        0,
        s > 0 ? 0.5 + rnd() * 0.5 : Math.PI - 0.5 - rnd() * 0.5,
        0.26 + rnd() * 0.18,
        0.09,
        84 + rnd() * 26,
        46,
        16 + rnd() * 18,
      );
      g.restore();
    }
  });
  cell('moss', () => {
    for (let k = 0; k < 70; k++) {
      const x = rnd();
      g.strokeStyle = hsl(74 + rnd() * 26, 34, 18 + rnd() * 20);
      g.lineWidth = 0.03 + rnd() * 0.05;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + (rnd() - 0.5) * 0.1, (0.2 + rnd() * 0.75) * (0.5 + 0.5 * Math.sin(x * 9 + 1) ** 2));
      g.stroke();
    }
  });
  cell('bloom', () => {
    for (let k = 0; k < 40; k++)
      leaf(0.5, 0.5, rnd() * TAU, 0.3 + rnd() * 0.16, 0.06, 90 + rnd() * 20, 44, 16 + rnd() * 12);
    for (let i = 0; i < 9; i++) {
      const a = rnd() * TAU,
        r = Math.sqrt(rnd()) * 0.3,
        x = 0.5 + Math.cos(a) * r,
        y = 0.5 + Math.sin(a) * r;
      const h = [340, 8, 48, 292][i % 4];
      for (let k = 0; k < 5; k++) leaf(x, y, (k / 5) * TAU + i, 0.1, 0.045, h, 80, 52 + rnd() * 10);
      g.fillStyle = '#f3c63a';
      g.beginPath();
      g.arc(x, y, 0.018, 0, 7);
      g.fill();
    }
  });
  // what is see-through still needs the colour of the leaves round it, or far trees get pale edges
  const im = g.getImageData(0, 0, S, S),
    d = im.data;
  const out = new Uint8Array(S * S * 4);
  const avg = {};
  for (const [k, [x0, y0, x1, y1]] of Object.entries(CELL)) {
    let r = 0,
      gg = 0,
      b = 0,
      n = 0;
    for (let y = Math.floor((1 - y1) * S); y < (1 - y0) * S; y += 3)
      for (let x = Math.floor(x0 * S); x < x1 * S; x += 3) {
        const i = (y * S + x) * 4;
        if (d[i + 3] > 200) ((r += d[i]), (gg += d[i + 1]), (b += d[i + 2]), n++);
      }
    avg[k] = [r / n, gg / n, b / n];
  }
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4,
        o = ((S - 1 - y) * S + x) * 4;
      const u = x / S,
        v = 1 - y / S;
      const a = d[i + 3] / 255;
      let c0 = avg.leaves;
      if (a < 1)
        for (const k in CELL)
          if (
            u >= CELL[k][0] - 0.01 &&
            u <= CELL[k][2] + 0.01 &&
            v >= CELL[k][1] - 0.01 &&
            v <= CELL[k][3] + 0.01
          )
            c0 = avg[k];
      for (let k = 0; k < 3; k++) out[o + k] = d[i + k] * a + c0[k] * (1 - a);
      out[o + 3] = d[i + 3];
    }
  const t = new THREE.DataTexture(out, S, S);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate = true;
  return (TEX = t);
}

// ---------------------------------------------------------------- shapes
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion();
/** Fits a shape's uvs (0..1) into one cell of the picture. */
export function into(g, name, su = 1, sv = 1) {
  const [x0, y0, x1, y1] = CELL[name],
    uv = g.attributes.uv,
    e = 0.004;
  const f = (v) => {
    const k = Math.abs(v) % 2;
    return k > 1 ? 2 - k : k;
  };
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, lerp(x0 + e, x1 - e, f(uv.getX(i) * su)), lerp(y0 + e, y1 - e, f(uv.getY(i) * sv)));
  return g;
}
export function paint(g, f) {
  const p = g.attributes.position,
    a = new Float32Array(p.count * 3),
    c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    if (typeof f === 'function') f(p.getX(i), p.getY(i), p.getZ(i), c, i);
    else c.copy(f);
    c.toArray(a, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
/** How much the wind moves each corner. */
function sway(g, f) {
  const p = g.attributes.position,
    a = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++)
    a[i] = typeof f === 'function' ? f(p.getX(i), p.getY(i), p.getZ(i), i) : f;
  g.setAttribute('aW', new THREE.BufferAttribute(a, 1));
  return g;
}
/** A round thing along a line of points [x, y, z, radius]. */
export function limb(pts, seg = 7) {
  const pos = [],
    nor = [],
    uv = [],
    ix = [];
  const up = V(0, 1, 0),
    a = V(0, 0, 0),
    b = V(0, 0, 0),
    t = V(0, 0, 0);
  let len = 0;
  pts.forEach((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)],
      o = pts[Math.max(0, i - 1)];
    t.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
    a.crossVectors(Math.abs(t.y) > 0.95 ? V(1, 0, 0) : up, t).normalize();
    b.crossVectors(t, a);
    if (i) len += Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) * (i === pts.length - 1 ? 1 : 0.6);
    for (let k = 0; k <= seg; k++) {
      const w = (k / seg) * TAU,
        c = Math.cos(w),
        s = Math.sin(w);
      const r = p[3] * (p[4] ? 1 + p[4] * Math.cos(w * 5 + 1) : 1);
      nor.push(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s);
      pos.push(
        p[0] + (a.x * c + b.x * s) * r,
        p[1] + (a.y * c + b.y * s) * r,
        p[2] + (a.z * c + b.z * s) * r,
      );
      uv.push((k / seg) * 2, len * 0.35);
      if (i && k) {
        const n = seg + 1,
          q0 = i * n + k;
        ix.push(q0 - n - 1, q0 - 1, q0 - n, q0 - n, q0 - 1, q0);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}
/** A flat card with its normals turned away from the middle of the crown: that makes a ball of leaves look round. */
function card(w, h, m, mid, k = 1) {
  const g = new THREE.PlaneGeometry(w, h).applyMatrix4(m);
  if (mid) {
    const p = g.attributes.position,
      n = g.attributes.normal,
      v = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.set((p.getX(i) - mid.x) * k, p.getY(i) - mid.y + 0.4, (p.getZ(i) - mid.z) * k).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
  }
  return g;
}
const join = (L) => {
  for (const g of L) {
    if (!g.attributes.color) paint(g, C(0xffffff));
    if (!g.attributes.aW) sway(g, 0);
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv', 'color', 'aW'].includes(k)) g.deleteAttribute(k);
  }
  const g = mergeGeometries(L.map((x) => (x.index ? x.toNonIndexed() : x)));
  g.userData.shared = true;
  return g;
};
const BARK = C(0x8a6f58);

const KINDS = {
  /** A broad jungle tree, 11 m tall. */
  tree(hi, seed) {
    const rnd = rngFrom(seed),
      L = [];
    const bend = (rnd() - 0.5) * 1.6;
    const top = V(bend, 7.4, (rnd() - 0.5) * 1.2);
    L.push(
      into(
        paint(
          limb(
            [
              [0, -1.5, 0, 0.75, 0.3],
              [0.05, 0.4, 0, 0.46, 0.2],
              [bend * 0.3, 3, 0, 0.32],
              [bend * 0.7, 5.4, top.z * 0.5, 0.25],
              [top.x, top.y, top.z, 0.12],
            ],
            7,
          ),
          BARK,
        ),
        'bark',
      ),
    );
    const crowns = [[top.x, 8.3, top.z, 3.5, 2.3]];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + rnd(),
        r = 2.3 + rnd() * 0.9,
        y = 6 + rnd() * 1.6;
      const x = bend * 0.6 + Math.sin(a) * r,
        z = Math.cos(a) * r;
      crowns.push([x, y, z, 2.1 + rnd() * 0.6, 1.4 + rnd() * 0.4]);
      if (hi)
        L.push(
          into(
            paint(
              limb(
                [
                  [bend * 0.5, 4 + rnd(), 0, 0.17],
                  [x * 0.6, y - 1, z * 0.6, 0.12],
                  [x, y, z, 0.05],
                ],
                5,
              ),
              BARK,
            ),
            'bark',
          ),
        );
    }
    const mid = V(bend * 0.6, 6.4, 0);
    crowns.forEach(([x, y, z, r, h], q) => {
      const n = Math.round((q ? 8 : 18) * (hi ? 1 : 0.62));
      for (let i = 0; i < n; i++) {
        const u = 1 - ((i + 0.5) / n) * 1.55,
          a = i * 2.4 + q,
          s = Math.sqrt(Math.max(0, 1 - u * u));
        const p = V(x + Math.sin(a) * s * r * 0.8, y + u * h * 0.85, z + Math.cos(a) * s * r * 0.8);
        const size = (hi ? 2.5 : 3.1) * (0.8 + rnd() * 0.45);
        const out = p
          .clone()
          .sub(V(x, y - h * 0.7, z))
          .normalize();
        Q.setFromUnitVectors(
          V(0, 0, 1),
          out.add(V((rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9)).normalize(),
        );
        M.compose(
          p,
          Q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rnd() * TAU)),
          V(1, 1, 1),
        );
        const g = into(card(size, size, M, mid), 'leaves');
        paint(g, (px, py, pz, c) => c.setScalar(clamp(0.42 + (py - 5) * 0.16 + (u + 0.6) * 0.16, 0.3, 1.25)));
        L.push(sway(g, 0.6));
      }
    });
    return join(L);
  },
  /** A pine heavy with snow, 9 m tall. */
  pine(hi, seed) {
    const rnd = rngFrom(seed),
      L = [];
    L.push(
      into(
        paint(
          limb(
            [
              [0, -1.5, 0, 0.36],
              [0, 1, 0, 0.24],
              [0, 5, 0, 0.14],
              [0, 8.6, 0, 0.03],
            ],
            6,
          ),
          C(0x5b4636),
        ),
        'bark',
      ),
    );
    const T = hi ? 11 : 8;
    for (let k = 0; k < T; k++) {
      const t = k / (T - 1),
        y = 1.3 + t * 6.9,
        l = lerp(2.7, 0.55, Math.pow(t, 0.85)) * (0.9 + rnd() * 0.2);
      const n = Math.round(lerp(hi ? 8 : 6, 4, t));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + k * 0.9 + rnd() * 0.3;
        const g = new THREE.PlaneGeometry(l, l * 0.78, 2, 1).translate(l / 2, 0, 0).rotateX(-Math.PI / 2);
        const p = g.attributes.position;
        for (let j = 0; j < p.count; j++) {
          const x = p.getX(j) / l;
          p.setY(j, -x * x * l * 0.3 - Math.abs(p.getZ(j)) * 0.24);
        }
        g.rotateZ(-0.2 + t * 0.55)
          .rotateY(a)
          .translate(0, y, 0);
        const nn = g.attributes.normal;
        for (let j = 0; j < p.count; j++) {
          const q = V(p.getX(j), 0.9 + (p.getY(j) - y) * 0.5, p.getZ(j)).normalize();
          nn.setXYZ(j, q.x, q.y, q.z);
        }
        const r0 = l;
        paint(into(g, 'bough'), (px, py, pz, c) =>
          c.setScalar(clamp(0.5 + 0.62 * (Math.hypot(px, pz) / r0), 0, 1.15)),
        );
        L.push(sway(g, (x, yy, z) => Math.hypot(x, z) * 0.12));
      }
    }
    for (const a of [0, Math.PI / 2])
      L.push(
        sway(
          into(
            paint(
              new THREE.PlaneGeometry(1.7, 0.44)
                .rotateZ(Math.PI / 2)
                .rotateY(a)
                .translate(0, 8.5, 0),
              C(0xffffff),
            ),
            'bough',
          ),
          0.1,
        ),
      );
    return join(L);
  },
  /** A palm leaning out over the beach, 7 m tall. */
  palm(hi, seed) {
    const rnd = rngFrom(seed),
      L = [];
    const lean = 1 + rnd() * 1.8,
      h = 6 + rnd() * 1.6;
    const pts = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      pts.push([
        lean * t * t,
        -1 + t * (h + 1),
        0,
        lerp(0.27, 0.13, Math.pow(t, 0.6)) * (i % 2 ? 1.06 : 0.97) + (i === 0 ? 0.1 : 0),
      ]);
    }
    L.push(
      sway(into(paint(limb(pts, 7), C(0xb39c80)), 'bark', 1, 2), (x, y) => Math.max(0, y / h) ** 2 * 0.5),
    );
    const N = hi ? 15 : 10;
    for (let i = 0; i < N; i++) {
      const a = i * 2.4 + rnd() * 0.3,
        l = 3 + rnd() * 0.7,
        lift = lerp(0.95, -0.35, i / N) + (rnd() - 0.5) * 0.2;
      const g = new THREE.PlaneGeometry(l, 1.25, hi ? 6 : 4, 2).translate(l / 2, 0, 0).rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j),
          k = x / l,
          z = p.getZ(j);
        // rises, bends over and hangs; both halves fold down from the rib
        p.setXYZ(
          j,
          x * Math.cos(lift * (1 - k)) * (1 - 0.16 * k),
          Math.sin(lift) * x * (1 - k * 0.5) - k * k * l * 0.52 - Math.abs(z) * 0.42,
          z,
        );
      }
      g.rotateY(a).translate(lean, h, 0);
      const nn = g.attributes.normal;
      for (let j = 0; j < p.count; j++) {
        const q = V(p.getX(j) - lean, 1.7, p.getZ(j)).normalize();
        nn.setXYZ(j, q.x, q.y, q.z);
      }
      into(g, 'frond');
      paint(g, (px, py, pz, c) =>
        c.setScalar(clamp(0.72 + (py - h) * 0.26 + Math.hypot(px - lean, pz) * 0.1, 0.45, 1.3)),
      );
      L.push(sway(g, (x, y, z) => 0.5 + Math.hypot(x - lean, z) * 0.3));
    }
    for (let i = 0; i < 4; i++)
      L.push(
        into(
          paint(
            new THREE.SphereGeometry(0.17, 8, 6).translate(
              lean + Math.sin(i * 1.7) * 0.25,
              h - 0.28,
              Math.cos(i * 1.7) * 0.25,
            ),
            C(0x6a4524),
          ),
          'plain',
        ),
      );
    return join(L);
  },
  fern(hi, seed) {
    const rnd = rngFrom(seed),
      L = [];
    const N = hi ? 9 : 6;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + rnd() * 0.4,
        l = 1.5 + rnd() * 0.9;
      const g = new THREE.PlaneGeometry(0.8, l, 2, 4).translate(0, l / 2, 0);
      const p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const k = p.getY(j) / l,
          x = p.getX(j);
        p.setXYZ(j, x, Math.sin(k * 1.9) * l * 0.55 - Math.abs(x) * 0.15, k * k * l * 0.62 + k * 0.25);
      }
      g.rotateY(a);
      const nn = g.attributes.normal;
      for (let j = 0; j < p.count; j++) {
        const q = V(p.getX(j) * 0.5, 1, p.getZ(j) * 0.5).normalize();
        nn.setXYZ(j, q.x, q.y, q.z);
      }
      paint(into(g, 'fern'), (x, y, z, c) => c.setScalar(0.6 + Math.hypot(x, z) * 0.35));
      L.push(sway(g, (x, y, z) => Math.hypot(x, z) * 0.35));
    }
    return join(L);
  },
  bush(hi, seed, name = 'leaves') {
    const rnd = rngFrom(seed),
      L = [];
    const N = hi ? 13 : 8,
      mid = V(0, 0.1, 0);
    for (let i = 0; i < N; i++) {
      const a = i * 2.4,
        u = 0.15 + 0.8 * rnd();
      const p = V(Math.sin(a) * (1 - u * 0.6) * 0.9, u * 0.95, Math.cos(a) * (1 - u * 0.6) * 0.9);
      Q.setFromUnitVectors(
        V(0, 0, 1),
        p
          .clone()
          .add(V(0, 0.3, 0))
          .normalize(),
      );
      M.compose(p, Q, V(1, 1, 1));
      const g = into(card(1.5, 1.5, M, mid), name);
      paint(g, (x, y, z, c) => c.setScalar(clamp(0.5 + y * 0.5, 0.35, 1.2)));
      L.push(sway(g, 0.35));
    }
    return join(L);
  },
  bloom: (hi, seed) => KINDS.bush(hi, seed, 'bloom'),
  tuft(hi, seed) {
    const L = [];
    for (let i = 0; i < 3; i++) {
      const g = into(
        card(1.1, 0.9, M.makeRotationY((i / 3) * Math.PI + seed).setPosition(0, 0.4, 0), V(0, -1.2, 0)),
        'grass',
      );
      L.push(sway(g, (x, y) => y * 0.25));
    }
    return join(L);
  },
  cactus(hi, seed) {
    const rnd = rngFrom(seed),
      L = [];
    const seg = hi ? 20 : 12;
    const arm = (pts) => {
      const g = limb(
        pts.map((p) => [...p]),
        seg,
      );
      // ribs
      const p = g.attributes.position,
        n = g.attributes.normal,
        c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const k = i % (seg + 1),
          rib = k % 2 ? 1 : 0;
        const q = pts[Math.floor(i / (seg + 1))];
        const d = rib ? 0.03 : -0.05 * Math.min(1, q[3] * 4);
        p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d);
        C(rib ? 0x8fae62 : 0x37592f).toArray(c, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return into(g, 'plain', 1, 1);
    };
    const h = 3.4 + rnd() * 1.6;
    L.push(
      arm([
        [0, -0.5, 0, 0.3],
        [0, 0.5, 0, 0.36],
        [0, h * 0.6, 0, 0.38],
        [0, h - 0.35, 0, 0.33],
        [0, h - 0.1, 0, 0.22],
        [0, h, 0, 0.02],
      ]),
    );
    const n = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = i * 2.3 + rnd(),
        s = Math.sin(a),
        c = Math.cos(a),
        y = 1.2 + rnd() * 1.1,
        u = 1 + rnd() * 1.1;
      const P = (r, yy, w) => [s * r, yy, c * r, w];
      L.push(
        arm([
          P(0.2, y, 0.16),
          P(0.55, y + 0.02, 0.21),
          P(0.82, y + 0.16, 0.22),
          P(0.93, y + 0.5, 0.22),
          P(0.94, y + u, 0.21),
          P(0.94, y + u + 0.22, 0.13),
          P(0.94, y + u + 0.3, 0.01),
        ]),
      );
    }
    return join(L);
  },
  /** Burnt, bare, black. */
  dead(hi, seed) {
    const rnd = rngFrom(seed),
      L = [];
    const grow = (x, y, z, dx, dy, dz, r, l, k) => {
      const ex = x + dx * l,
        ey = y + dy * l,
        ez = z + dz * l;
      L.push(
        into(
          paint(
            limb(
              [
                [x, y, z, r],
                [
                  x + dx * l * 0.5 + (rnd() - 0.5) * 0.12 * l,
                  y + dy * l * 0.5,
                  z + dz * l * 0.5 + (rnd() - 0.5) * 0.12 * l,
                  r * 0.78,
                ],
                [ex, ey, ez, r * 0.5],
              ],
              k > 1 ? 6 : 4,
            ),
            C(0x4a4040),
          ),
          'bark',
        ),
      );
      if (k <= 0) return;
      const n = 2 + (rnd() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const v = V(dx + (rnd() - 0.5) * 1.5, dy + (rnd() - 0.3) * 0.7, dz + (rnd() - 0.5) * 1.5).normalize();
        grow(ex, ey, ez, v.x, v.y, v.z, r * 0.52, l * (0.55 + rnd() * 0.2), k - 1);
      }
    };
    grow(0, -0.8, 0, 0.08, 1, 0.05, 0.3, 3.2, hi ? 3 : 2);
    return join(L);
  },
  rock(hi, seed) {
    const g = new THREE.IcosahedronGeometry(1, hi ? 3 : 2);
    const p = g.attributes.position;
    const rnd = rngFrom(seed);
    const cuts = Array.from({ length: 9 }, () => [
      V(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).normalize(),
      0.55 + rnd() * 0.35,
    ]);
    const v = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (const [n, d] of cuts) {
        const k = v.dot(n) - d;
        if (k > 0) v.addScaledVector(n, -k * 0.92);
      }
      const w = Math.sin(v.x * 7 + seed) * Math.sin(v.y * 9) * Math.sin(v.z * 8 + seed) * 0.05;
      v.multiplyScalar(1 + w);
      p.setXYZ(i, v.x, v.y * 0.8, v.z);
    }
    g.computeVertexNormals();
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++)
      uv.setXY(i, p.getX(i) * 0.9 + p.getY(i) * 0.4 + 2, p.getZ(i) * 0.9 + p.getY(i) * 0.5 + 2);
    return join([paint(into(g, 'plain'), (x, y, z, c) => c.setScalar(clamp(0.66 + y * 0.45, 0.35, 1.1)))]);
  },
};

const GEO = new Map();
export function plantGeo(kind, hi, variant = 0) {
  const k = kind + variant + hi;
  if (!GEO.has(k)) GEO.set(k, KINDS[kind](hi, 11 + variant * 37));
  return GEO.get(k);
}

let MAT = null;
/** The one material of everything in the picture: leaves let the sun through and move in the wind. */
export function plantMat(sky, renderer, hi) {
  if (MAT) return MAT;
  const m = new THREE.MeshLambertMaterial({
    map: atlas(renderer, hi),
    vertexColors: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const u = { uT: sky.u.uT };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aW; uniform float uT;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
#ifdef USE_INSTANCING
  float f = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.17;
#else
  float f = position.x * 0.4 + position.z * 0.3;
#endif
  float g = sin(uT * 1.3 + f) * 0.6 + sin(uT * 2.9 + f * 2.3 + position.y * 0.7) * 0.3;
  transformed.x += aW * g * 0.16;
  transformed.z += aW * sin(uT * 1.7 + f * 1.4 + position.x) * 0.09;
  transformed.y += aW * sin(uT * 2.3 + position.x * 1.1 + position.z * 1.3 + f) * 0.05; }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;',
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{ float back = pow(clamp(dot(normalize(vViewPosition), -directLight.direction), 0.0, 1.0), 2.0);
  reflectedLight.directDiffuse += diffuseColor.rgb * directLight.color * vec3(0.5, 0.55, 0.2) * back * 0.3 * step(0.02, diffuseColor.g - diffuseColor.b * 1.3); }
#endif
reflectedLight.indirectDiffuse *= 1.7;`,
      );
  };
  m.customProgramCacheKey = () => 'plant';
  return (MAT = sky.hazy(m));
}

/** Many plants of one kind. list: [{ x, y, z, s, yaw, tilt, tint }] */
export function plants(parent, geo, mat, list, shadow = false) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const c = new THREE.Color(),
    e = new THREE.Euler(),
    q = new THREE.Quaternion(),
    p = V(0, 0, 0),
    s = V(0, 0, 0);
  list.forEach((o, i) => {
    q.setFromEuler(e.set(o.tx || 0, o.yaw || 0, o.tz || 0, 'YXZ'));
    const k = o.s || 1;
    M.compose(p.set(o.x, o.y, o.z), q, s.set(k * (o.sx || 1), k * (o.sy || 1), k * (o.sz || o.sx || 1)));
    m.setMatrixAt(i, M);
    m.setColorAt(i, o.tint ? c.copy(o.tint) : c.setScalar(1));
  });
  m.computeBoundingSphere();
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  m.renderOrder = 1;
  parent.add(m);
  return m;
}
