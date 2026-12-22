// The jets: bodies lofted from the cross-sections in airframes.js, wings with a real profile, petals on the
// nozzles, a pilot under tinted glass. Forward is +z, up is +y (so the jet's left is +x). One mesh with a colour
// and a finish per corner is the whole hull; stripes, numbers, panel lines and rivets come from one picture laid
// on from above and from the sides. On top of that: the canopy, one additive mesh of lamps (flames, nozzle glow,
// hover fans, navigation lights) and a glow on the road. Bots carry a name label.
import { HOVER } from './data.js';
import { AIRFRAMES } from './airframes.js';
import { glowTex, labelTex } from './tex.js';
/* global REAL */

const V3 = THREE.Vector3;
const PI = Math.PI;
let GLOW = null;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lightness = (hex) => {
  const n = parseInt(String(hex).slice(1), 16);
  return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
const trimFor = (c) => (lightness(c) > 0.6 ? '#20242c' : '#f0efea');

/* ---------- shapes ---------- */
/** A body drawn through cross-sections (see airframes.js). o: seg, more (rings between two sections), inside, half, flat */
function loft(
  sections,
  { seg = 24, more = 3, inside = false, half = false, flat = false, len = 1, cap = false } = {},
) {
  // rings between the given ones, on a smooth curve through them
  const rings = [];
  const S = sections;
  const cr = (k, i, t) => {
    const p = (j) => S[clamp(j, 0, S.length - 1)][k];
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  };
  for (let i = 0; i < S.length - 1; i++)
    for (let q = 0; q < more; q++)
      rings.push(
        [0, 1, 2, 3, 4, 5].map((k) =>
          more === 1 ? S[i][k] : k ? cr(k, i, q / more) : lerp(S[i][0], S[i + 1][0], q / more),
        ),
      );
  rings.push(S[S.length - 1].slice(0, 6));
  const pos = [];
  const idx = [];
  const n = seg + 1;
  for (const [z, w, u, d, y, e] of rings)
    for (let k = 0; k <= seg; k++) {
      const a = half ? (k / seg) * PI : (k / seg) * PI * 2 - PI / 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const x = Math.max(0.001, w) * Math.sign(c) * Math.abs(c) ** (2 / e);
      const h = (s > 0 ? Math.max(0.001, u) : Math.max(0.001, d)) * Math.sign(s) * Math.abs(s) ** (2 / e);
      pos.push(x, y + h, z * len);
    }
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < seg; k++) {
      const a = i * n + k;
      // (rings run from the nose back, corners from the belly up the left side)
      if (inside) idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      else idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  if (cap) {
    // close the last ring
    const o = (rings.length - 1) * n;
    const c = pos.length / 3;
    pos.push(0, rings[rings.length - 1][4], rings[rings.length - 1][0] * len);
    for (let k = 0; k < seg; k++) idx.push(o + k + 1, o + k, c);
  }
  return finish(pos, idx, half ? 0 : n, rings.length, flat);
}
/** Joins the seam (first and last corner of each ring) so the light runs over it, and gives normals. */
function finish(pos, idx, n, rows, flat) {
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (flat) {
    g = g.toNonIndexed();
    g.computeVertexNormals();
    return g;
  }
  g.computeVertexNormals();
  if (n) {
    const N = g.attributes.normal;
    const [a, b] = [new V3(), new V3()];
    for (let i = 0; i < rows; i++) {
      a.fromBufferAttribute(N, i * n);
      b.fromBufferAttribute(N, i * n + n - 1);
      a.add(b).normalize();
      N.setXYZ(i * n, a.x, a.y, a.z);
      N.setXYZ(i * n + n - 1, a.x, a.y, a.z);
    }
  }
  return g;
}
/** A wing (one side, out along +x): stations [x, z leading, z trailing, thickness, y]. */
function foil(line, { len = 1, low = false, split = 1 } = {}) {
  const C = low ? [0, 0.08, 0.35, 0.7, 1] : [0, 0.015, 0.06, 0.16, 0.32, 0.52, 0.76, 1];
  const thick = (c) =>
    5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4);
  const rows = [];
  for (let i = 0; i < line.length - 1; i++)
    for (let q = 0; q < split; q++)
      rows.push(line[i].map((v, k) => lerp(v || 0, line[i + 1][k] || 0, q / split)));
  rows.push(line[line.length - 1].map((v) => v || 0));
  const pos = [];
  const idx = [];
  const n = C.length;
  for (const up of [1, -1]) {
    const base = pos.length / 3;
    for (const [x, zl, zt, th, y = 0] of rows)
      for (const c of C) pos.push(x, y + up * thick(c) * th * (up > 0 ? 1 : 0.75), lerp(zl, zt, c) * len);
    for (let i = 0; i < rows.length - 1; i++)
      for (let k = 0; k < n - 1; k++) {
        const a = base + i * n + k;
        if (up > 0) idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
        else idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
  }
  // the tip, closed
  const t = (rows.length - 1) * n;
  const m = rows.length * n;
  for (let k = 0; k < n - 1; k++) idx.push(t + k, t + k + 1 + m, t + k + 1, t + k, t + k + m, t + k + 1 + m);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx.reverse()); // (as listed they face inwards)
  g.computeVertexNormals();
  return g;
}
/** The other side of a shape: mirrored, and still facing out. */
function mirror(g) {
  const m = g.clone();
  const [P, N] = [m.attributes.position, m.attributes.normal];
  for (let i = 0; i < P.count; i++) {
    P.setX(i, -P.getX(i));
    N.setX(i, -N.getX(i));
  }
  if (m.index) m.setIndex(Array.from(m.index.array).reverse());
  else
    for (const a of [P, N])
      for (let i = 0; i < a.count; i += 3) {
        const t = [a.getX(i), a.getY(i), a.getZ(i)];
        a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1));
        a.setXYZ(i + 1, ...t);
      }
  return m;
}
const bar = (a, b, r, seg = 6) => {
  const A = new V3(...a);
  const d = new V3(...b).sub(A);
  const l = d.length();
  return new THREE.CylinderGeometry(r, r, l, seg, 1, false)
    .translate(0, l / 2, 0)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()))
    .translate(...a);
};
/** A turned shape round z: [z, radius][]. */
const turned = (pts, seg, x = 0, y = 0) =>
  new THREE.LatheGeometry(
    pts.map(([z, r]) => new THREE.Vector2(r, z)),
    seg,
  )
    .rotateX(PI / 2)
    .translate(x, y, 0);

/* ---------- the picture on the skin ----------
   Three things in three channels: red where the second colour goes, green what is dark (seams, soot, grilles),
   blue the small red-and-yellow warnings. Left half: seen from above, nose up, 8 m square. Right half: the jet's
   left side (upper) and right side (lower), 8 x 4 m. */
const pictures = new Map();
function skin(def, number, big) {
  const key = `${def.id}|${number}|${big}`;
  const had = pictures.get(key);
  pictures.delete(key);
  if (had) pictures.set(key, had); // (the newest last)
  if (had) return had;
  // only so many are kept: the oldest go (one that is still worn is simply sent to the card again)
  for (const [k, t] of pictures) {
    if (pictures.size < 14) break;
    pictures.delete(k);
    t.dispose();
  }
  const A = AIRFRAMES[def.id];
  const len = def.shape.len || 1;
  const H = big ? 1024 : 512;
  const t = REAL.canvas(
    H * 2,
    H,
    (g) => {
      const k = H / 8;
      g.fillStyle = '#000';
      g.fillRect(0, 0, H * 2, H);
      g.globalCompositeOperation = 'lighter';
      const [TRIM, SEAM, WARN] = ['#f00', 'rgb(0,120,0)', '#00f'];
      const rnd = REAL.rng(def.id.length * 7 + 3);
      const px = (x) => H / 2 - x * k;
      const pz = (z) => H / 2 - z * len * k;
      const poly = (pts, c, close = true) => {
        g.beginPath();
        pts.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z))));
        if (close) g.closePath();
        if (c) {
          g.fillStyle = c;
          g.fill();
        }
      };
      const line = (pts, c = SEAM, w = 0.012) => {
        poly(pts, null, false);
        g.strokeStyle = c;
        g.lineWidth = Math.max(1, w * k);
        g.stroke();
      };
      g.save();
      g.beginPath();
      g.rect(0, 0, H, H);
      g.clip();
      const chord = (w, x, c) => {
        // a point on a wing: x out, c along its chord
        for (let i = 0; i < w.length - 1; i++)
          if (x <= w[i + 1][0] || i === w.length - 2) {
            const q = (x - w[i][0]) / (w[i + 1][0] - w[i][0]);
            return [x, lerp(lerp(w[i][1], w[i + 1][1], q), lerp(w[i][2], w[i + 1][2], q), c)];
          }
      };
      const W = A.wing;
      const [xr, xt] = [W[W.length - 2][0], W[W.length - 1][0]];
      const strip = (f, x0, x1, c0, c1, c) => {
        const a = [];
        const b = [];
        for (let i = 0; i <= 8; i++) {
          const x = lerp(x0, x1, i / 8);
          const [p, q] = [chord(W, x, c0), chord(W, x, c1)];
          a.push([p[0] * f, p[1]]);
          b.push([q[0] * f, q[1]]);
        }
        poly([...a, ...b.reverse()], c);
      };
      /* the livery */
      for (const f of [-1, 1]) {
        if (def.id === 'falcon') {
          strip(f, xt - 0.42, xt + 0.1, 0, 1, TRIM);
          strip(f, xt - 0.66, xt - 0.54, 0, 1, TRIM);
          strip(f, xr + 0.05, xt - 0.8, 0, 0.09, TRIM);
          poly(
            [
              [0.05 * f, 2.6],
              [0.2 * f, 2.1],
              [0.2 * f, 1.9],
              [0.05 * f, 2.3],
            ],
            TRIM,
          );
        } else if (def.id === 'viper') {
          strip(f, 0.95, xt + 0.1, 0.8, 1, TRIM);
          strip(f, 1.5, xt - 0.2, 0, 0.1, TRIM);
          poly(
            [
              [0, 3.2],
              [0.16 * f, 2.6],
              [0.24 * f, 1.9],
              [0.12 * f, 1.95],
              [0, 2.4],
            ],
            TRIM,
          );
        } else if (def.id === 'raptor') {
          for (let i = 0; i < 4; i++) strip(f, 1.55 + i * 0.44, 1.55 + i * 0.44 + 0.3 - i * 0.05, 0, 1, TRIM);
          poly(
            [
              [0.1 * f, 0.4],
              [0.34 * f, -0.1],
              [0.34 * f, -2.3],
              [0.1 * f, -2.5],
            ],
            TRIM,
          );
        } else if (def.id === 'phantom') {
          strip(f, 1.1, xt + 0.1, 0, 0.035, 'rgb(150,0,0)');
          strip(f, 1.1, xt + 0.1, 0.97, 1, 'rgb(150,0,0)');
          line(
            [
              [0.12 * f, 0.1],
              [0.5 * f, -0.6],
              [0.5 * f, -2.2],
            ],
            'rgb(120,0,0)',
            0.035,
          );
        } else {
          poly(
            [
              [0, 0.35],
              [2.2 * f, -1.55],
              [2.2 * f, -1.95],
              [0, -0.05],
            ],
            TRIM,
          );
          poly(
            [
              [0, -0.25],
              [1.95 * f, -1.95],
              [1.95 * f, -2.1],
              [0, -0.4],
            ],
            TRIM,
          );
          strip(f, xt - 0.34, xt + 0.1, 0, 1, TRIM);
          line(
            [
              [0.24 * f, 2.3],
              [0.44 * f, 1.3],
              [0.6 * f, 0.6],
            ],
            TRIM,
            0.045,
          );
        }
      }
      if (def.id === 'falcon')
        poly(
          [
            [-0.09, 0],
            [0.09, 0],
            [0.09, -2.6],
            [-0.09, -2.6],
          ],
          TRIM,
        );
      /* seams: slats and flaps, ribs, frames round the body, hatches with their screws */
      const rivets = (a, b, s = 0.075) => {
        const d = Math.hypot(b[0] - a[0], (b[1] - a[1]) * len);
        g.fillStyle = 'rgb(0,64,0)';
        for (let q = s / 2; q < d; q += s) {
          const p = [lerp(a[0], b[0], q / d), lerp(a[1], b[1], q / d)];
          g.beginPath();
          g.arc(px(p[0]), pz(p[1]), Math.max(0.6, 0.007 * k), 0, 7);
          g.fill();
        }
      };
      const wingLines = (w, x0) => {
        const [a, z] = [Math.max(x0, w[0][0]), w[w.length - 1][0]];
        for (const f of [-1, 1]) {
          const L = (c, xa, xb, ww) => {
            const p = [];
            for (let i = 0; i <= 10; i++) {
              const q = chord(w, lerp(xa, xb, i / 10), c);
              p.push([q[0] * f, q[1]]);
            }
            line(p, SEAM, ww);
            for (let i = 0; i < 10; i++) rivets([p[i][0], p[i][1] - 0.03], [p[i + 1][0], p[i + 1][1] - 0.03]);
          };
          L(0.13, a, z, 0.012);
          L(0.74, a, z, 0.018);
          L(0.42, a, z - 0.15, 0.008);
          const n = Math.max(2, Math.round((z - a) / 0.46));
          for (let i = 1; i <= n; i++) {
            const x = lerp(a, z, i / n) - 0.03;
            const [p, q] = [chord(w, x, i % 2 ? 0.13 : 0), chord(w, x, i % 3 ? 0.74 : 1)];
            line(
              [
                [p[0] * f, p[1]],
                [q[0] * f, q[1]],
              ],
              SEAM,
              i % 3 ? 0.008 : 0.016,
            );
            if (i % 2) rivets([(p[0] - 0.03) * f, p[1]], [(q[0] - 0.03) * f, q[1]]);
          }
        }
      };
      wingLines(W, xr * 0.98);
      if (A.canard) wingLines(A.canard, A.canard[0][0]);
      if (A.tail) wingLines(A.tail, A.tail[0][0]);
      const wide = (z) => {
        const S = A.body;
        for (let i = 0; i < S.length - 1; i++)
          if (z <= S[i][0] && z >= S[i + 1][0])
            return lerp(S[i][1], S[i + 1][1], (S[i][0] - z) / (S[i][0] - S[i + 1][0]));
        return S[S.length - 1][1];
      };
      for (let z = 2.75; z > -2.5; z -= 0.3 + rnd() * 0.32) {
        const w = wide(z);
        line(
          [
            [-w, z],
            [w, z],
          ],
          SEAM,
          0.009,
        );
        rivets([-w, z - 0.035], [w, z - 0.035]);
      }
      for (const x of [0.3, 0.62])
        for (const f of [-1, 1])
          line(
            [
              [x * f, -0.1],
              [x * f, -2.4],
            ],
            SEAM,
            0.009,
          );
      const hatch = (x, z, w, h) => {
        g.strokeStyle = SEAM;
        g.lineWidth = Math.max(1, 0.01 * k);
        g.beginPath();
        const r = 0.05 * k;
        const [X, Y, ww, hh] = [px(x) - (w * k) / 2, pz(z) - (h * k) / 2, w * k, h * k];
        g.moveTo(X + r, Y);
        g.arcTo(X + ww, Y, X + ww, Y + hh, r);
        g.arcTo(X + ww, Y + hh, X, Y + hh, r);
        g.arcTo(X, Y + hh, X, Y, r);
        g.arcTo(X, Y, X + ww, Y, r);
        g.stroke();
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          g.fillStyle = 'rgb(0,110,0)';
          g.beginPath();
          g.arc(
            px(x) + a * (ww / 2 - 0.035 * k),
            pz(z) + b * (hh / 2 - 0.035 * k),
            Math.max(0.7, 0.012 * k),
            0,
            7,
          );
          g.fill();
        }
      };
      for (const f of [-1, 1]) {
        hatch(0.46 * f, -0.6, 0.24, 0.5);
        hatch(0.46 * f, -1.35, 0.24, 0.34);
        hatch(0.16 * f, -1.75, 0.2, 0.46);
        hatch(0.12 * f, 2.35, 0.13, 0.3);
      }
      /* the lift fan in its well behind the cockpit, and one in each wing root */
      const fan = (x, z, r) => {
        const [X, Y] = [px(x), pz(z)];
        g.globalCompositeOperation = 'source-over';
        const q = g.createRadialGradient(X, Y, 0, X, Y, r * k);
        q.addColorStop(0, 'rgb(0,150,0)');
        q.addColorStop(0.25, 'rgb(0,225,0)');
        q.addColorStop(0.94, 'rgb(0,238,0)');
        q.addColorStop(1, 'rgb(0,120,0)');
        g.fillStyle = q;
        g.beginPath();
        g.arc(X, Y, r * k, 0, 7);
        g.fill();
        g.strokeStyle = 'rgb(0,150,0)';
        g.lineWidth = Math.max(1, 0.022 * k);
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * PI * 2;
          g.beginPath();
          g.moveTo(X + Math.cos(a) * r * k * 0.22, Y + Math.sin(a) * r * k * 0.22);
          g.quadraticCurveTo(
            X + Math.cos(a + 0.25) * r * k * 0.6,
            Y + Math.sin(a + 0.25) * r * k * 0.6,
            X + Math.cos(a + 0.3) * r * k * 0.95,
            Y + Math.sin(a + 0.3) * r * k * 0.95,
          );
          g.stroke();
        }
        // slats across it
        g.strokeStyle = 'rgb(0,70,0)';
        g.lineWidth = Math.max(1, 0.02 * k);
        for (let i = -2; i <= 2; i++) {
          const h = Math.sqrt(1 - (i * 0.36) ** 2) * r * k;
          g.beginPath();
          g.moveTo(X + i * 0.36 * r * k, Y - h);
          g.lineTo(X + i * 0.36 * r * k, Y + h);
          g.stroke();
        }
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = WARN;
        g.lineWidth = Math.max(1, 0.025 * k);
        g.setLineDash([0.07 * k, 0.05 * k]);
        g.beginPath();
        g.arc(X, Y, (r + 0.05) * k, 0, 7);
        g.stroke();
        g.setLineDash([]);
      };
      const pod = podAt(A);
      for (const f of [-1, 1]) fan(pod[0] * f, pod[1], 0.27);
      /* words and numbers */
      const text = (s, x, z, size, c, turn = 0, font = '900') => {
        g.save();
        g.translate(px(x), pz(z));
        g.rotate(turn);
        g.font = `${font} ${size * k}px "Exo 2", system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = c;
        g.fillText(s, 0, 0);
        g.restore();
      };
      const mid = chord(W, lerp(xr, xt, 0.42), 0.46);
      const plain = def.id === 'raptor' || def.id === 'nova';
      const nc = def.id === 'phantom' ? 'rgb(170,0,0)' : TRIM;
      if (!plain) {
        text(number, mid[0], mid[1], 0.62, nc, 0, 'italic 900');
        text('JET RUSH', -mid[0], mid[1] + 0.02, 0.24, nc, 0, 'italic 900');
      } else text(number, 0, -1.0, 0.44, nc, 0, 'italic 900');
      for (const f of [-1, 1]) {
        const p = chord(W, xr + 0.22, 0.24);
        text('NO STEP', p[0] * f, p[1], 0.055, WARN, 0, '700');
        text('RESCUE', 0.3 * f, 1.95, 0.045, WARN, 0, '700');
        poly(
          [
            [0.3 * f, 1.86],
            [0.35 * f, 1.78],
            [0.25 * f, 1.78],
          ],
          WARN,
        );
      }
      /* soot, back from the nozzles over the tail; grime along the seams */
      const s = g.createLinearGradient(0, pz(-1.5), 0, pz(-2.7));
      s.addColorStop(0, 'rgba(0,140,0,0)');
      s.addColorStop(1, 'rgba(0,140,0,.75)');
      g.fillStyle = s;
      g.fillRect(px(1.3), pz(-1.5), 2.6 * k, 1.5 * len * k);
      for (let i = 0; i < 130; i++) {
        const [x, z] = [(rnd() - 0.5) * 6.4, 1 - rnd() * 3.4];
        const l = 0.1 + rnd() * 0.5;
        const q = g.createLinearGradient(0, pz(z), 0, pz(z - l));
        q.addColorStop(0, `rgba(0,80,0,${0.12 + rnd() * 0.3})`);
        q.addColorStop(1, 'rgba(0,80,0,0)');
        g.fillStyle = q;
        g.fillRect(px(x), pz(z), (0.01 + rnd() * 0.05) * k, l * len * k);
      }
      g.restore();
      /* the sides: f = 1 the left one (nose to the left), -1 the right one */
      for (const f of [1, -1]) {
        const y0 = f > 0 ? 0 : H / 2;
        g.save();
        g.beginPath();
        g.rect(H, y0, H, H / 2);
        g.clip();
        const sx = (z) => H * 1.5 - f * z * len * k;
        const sy = (y) => y0 + (2.4 - y) * k;
        const F = A.fin.line;
        const top = F[F.length - 1];
        const tilt = Math.cos(A.fin.cant);
        const fy = (h) => A.fin.at[1] + h * tilt;
        const fz = (h, c) => {
          const q = clamp(h / top[0]);
          return lerp(lerp(F[0][1], top[1], q), lerp(F[0][2], top[2], q), c);
        };
        const band = (h0, h1, c) => {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(sx(fz(h0, 0) + 0.1), sy(fy(h0)));
          g.lineTo(sx(fz(h0, 1) - 0.1), sy(fy(h0)));
          g.lineTo(sx(fz(h1, 1) - 0.1), sy(fy(h1)));
          g.lineTo(sx(fz(h1, 0) + 0.1), sy(fy(h1)));
          g.fill();
        };
        if (def.id === 'phantom') band(top[0] - 0.1, top[0] + 0.1, 'rgb(150,0,0)');
        else {
          band(top[0] - 0.3, top[0] + 0.1, TRIM);
          band(top[0] - 0.46, top[0] - 0.38, TRIM);
        }
        const sline = (a, b, w = 0.012) => {
          g.strokeStyle = SEAM;
          g.lineWidth = Math.max(1, w * k);
          g.beginPath();
          g.moveTo(sx(a[0]), sy(a[1]));
          g.lineTo(sx(b[0]), sy(b[1]));
          g.stroke();
        };
        sline([fz(0, 0.7), fy(0)], [fz(top[0], 0.7), fy(top[0])], 0.018);
        for (const h of [0.35, 0.8]) sline([fz(h, 0.05), fy(h)], [fz(h, 0.98), fy(h)]);
        const st = (s2, z, y, size, c, font = 'italic 900') => {
          g.font = `${font} ${size * k}px "Exo 2", system-ui, sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = c;
          g.fillText(s2, sx(z), sy(y));
        };
        st(number, fz(0.52, 0.42), fy(0.5), 0.4, nc);
        // along the body: a stripe from the nose, name of the type, warnings by the intakes
        if (def.id !== 'phantom') {
          g.fillStyle = TRIM;
          g.beginPath();
          g.moveTo(sx(2.7), sy(0.0));
          g.lineTo(sx(1.0), sy(0.06));
          g.lineTo(sx(1.0), sy(-0.03));
          g.lineTo(sx(2.7), sy(-0.02));
          g.fill();
        }
        st(def.name.toUpperCase(), 1.45, -0.12, 0.11, nc, 'italic 800');
        st('DANGER · INTAKE', 0.62, 0.02, 0.05, WARN, '700');
        for (let z = 2.6; z > -2.4; z -= 0.34) sline([z, 0.4], [z, -0.5], 0.008);
        sline([2.4, 0.14], [-2.4, 0.16], 0.008);
        sline([1.0, -0.2], [-2.4, -0.2], 0.008);
        g.restore();
      }
    },
    { srgb: false },
  );
  t.anisotropy = REAL.LOW ? 2 : 8;
  t.needsUpdate = true;
  pictures.set(key, t);
  return t;
}
/** Where the fans in the wing roots sit: x, z. */
const podAt = (A) => {
  const w = A.wing;
  const x = A.nacelle ? 2.25 : 1.6;
  for (let i = 0; i < w.length - 1; i++)
    if (x <= w[i + 1][0]) {
      const q = (x - w[i][0]) / (w[i + 1][0] - w[i][0]);
      return [x, lerp(lerp(w[i][1], w[i + 1][1], q), lerp(w[i][2], w[i + 1][2], q), 0.48)];
    }
  return [x, -1];
};

/* ---------- the lamps shader: flames, nozzle glow, fans, navigation lights, halos ----------
   aInfo = (cx, cy, kind, extra). kind 0 outer flame, 1 flame core, 2 nozzle disc, 3 navigation light (extra =
   0 red, 1 green, 2 white strobe), 4 nozzle halo, 5 hover fan. Flames are built with z in [-1, 0] and
   stretched here; halos and lights are quads that face you (all four corners share one position). */
const LAMP_VERT = /* glsl */ `
uniform float uT, uLen, uWide, uZ, uThr, uBoost, uKick;
attribute vec4 aInfo;
varying vec2 vUv;
varying float vK, vT, vE, vF;
void main() {
  vec3 p = position;
  float k = aInfo.z;
  vUv = uv; vK = k; vE = aInfo.w; vT = 0.0; vF = 1.0;
  vec4 mv;
  if (k < 1.5) {
    float t = clamp(-p.z, 0.0, 1.0);
    vT = t;
    float fl = 1.0 + 0.07 * sin(uT * 61.0 + aInfo.w * 5.0 + t * 7.0) + 0.05 * sin(uT * 37.0 + aInfo.w * 11.0);
    float L = uLen * (k > 0.5 ? 0.6 : 1.0) * fl;
    // it leaves the nozzle a little wider than it is, pinches, and frays towards the end
    float sw = uWide * (1.0 + 0.1 * sin(t * 9.0) * (1.0 - t) + 0.05 * sin(uT * 45.0 + t * 14.0 + aInfo.w * 3.0));
    p.xy = aInfo.xy + (p.xy - aInfo.xy) * sw;
    p.z = uZ - t * L;
    mv = modelViewMatrix * vec4(p, 1.0);
    vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  } else if (k > 2.5 && k < 4.5) {
    mv = modelViewMatrix * vec4(p, 1.0);
    float s = aInfo.x;
    if (k > 3.5) s *= 0.5 + 0.35 * uThr + 0.6 * uBoost + 0.9 * uKick;
    mv.xy += (uv - 0.5) * s;
    mv.xyz *= 1.0 - (k > 3.5 ? 1.1 : 0.25) / max(2.0, length(mv.xyz)); // (towards you, so the road does not cut it)
  } else {
    mv = modelViewMatrix * vec4(p, 1.0);
  }
  gl_Position = projectionMatrix * mv;
}`;
const LAMP_FRAG = /* glsl */ `
uniform vec3 uCold, uHot, uCore, uPad;
uniform float uT, uThr, uBoost, uKick, uSeed;
varying vec2 vUv;
varying float vK, vT, vE, vF;
void main() {
  vec3 col;
  float r = length(vUv - 0.5) * 2.0;
  float lit = 0.35 + 0.65 * uThr;
  if (vK < 1.5) {
    // the burner: blue and barely there at cruise; on boost white at the nozzle, then amber, violet at the rim
    float t = vT;
    float body = pow(1.0 - t, 2.1) * smoothstep(0.0, 0.05, t + 0.03);
    float edge = vF * vF * (3.0 - 2.0 * vF);
    vec3 hot = mix(vec3(1.0, 0.78, 0.46), uHot, smoothstep(0.0, 0.45, t));
    hot = mix(hot, vec3(0.42, 0.26, 0.95), (1.0 - edge) * 0.55);
    vec3 c = mix(uCold, hot, uBoost);
    if (vK > 0.5) c = mix(c, uCore, 0.45 * (1.0 - t));
    float dia = (0.25 + uBoost + uKick) * pow(max(0.0, cos(t * 26.0)), 14.0) * (1.0 - t) * (1.0 - t) * (vK > 0.5 ? 5.0 : 0.6);
    float power = (vK > 0.5 ? 0.75 : 0.3) * (0.5 * lit + 1.2 * uBoost + 1.0 * uKick);
    col = c * body * edge * power + mix(c, uCore, 0.6) * dia * edge * lit;
  } else if (vK < 2.5) {
    // down the pipe: the glowing ring of the flame holder round a white-hot middle
    float ring = smoothstep(0.1, 0.03, abs(r - 0.62)) + smoothstep(0.08, 0.02, abs(r - 0.3)) * 0.6;
    float spoke = 0.6 + 0.4 * smoothstep(0.2, 0.9, abs(sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 6.0)));
    vec3 idle = mix(vec3(1.0, 0.3, 0.07), uCold, 0.12);
    vec3 fire = mix(idle, vec3(1.0, 0.72, 0.42), uBoost);
    col = fire * (0.2 + 0.9 * smoothstep(1.0, 0.0, r) + ring * spoke * 1.4) * (0.5 * lit + 2.2 * uBoost + 2.0 * uKick);
    col += uCore * smoothstep(0.55, 0.0, r) * (0.35 * lit + 3.0 * uBoost);
  } else if (vK < 3.5) {
    float g = max(0.0, 1.0 - r);
    float core = smoothstep(0.2, 0.06, r);
    vec3 c = vE < 0.5 ? vec3(1.0, 0.06, 0.03) : vE < 1.5 ? vec3(0.05, 1.0, 0.3) : vec3(1.0);
    float on = 1.0;
    if (vE > 1.5) {
      float ph = fract(uT * 0.85 + uSeed);
      on = (step(ph, 0.045) + step(abs(ph - 0.13), 0.025)) * 1.6;
    }
    col = c * (g * g * g * 0.5 + core * 5.0) * on;
  } else if (vK < 4.5) {
    float g = max(0.0, 1.0 - r);
    vec3 flame = mix(uCold, uHot, uBoost);
    col = flame * g * g * g * (0.03 + 0.05 * uThr + 0.4 * uBoost + 0.8 * uKick);
  } else {
    float blades = 0.55 + 0.45 * sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 9.0 + uT * 31.0);
    float ring = smoothstep(0.6, 0.92, r) * smoothstep(1.0, 0.94, r);
    col = uPad * (0.16 * blades + ring * 1.6);
  }
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

/** Packs pieces (each with one aInfo for all its corners) into one indexed geometry. */
function lampGeometry(parts) {
  let nv = 0,
    ni = 0;
  for (const { g } of parts) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3),
    nor = new Float32Array(nv * 3),
    uv = new Float32Array(nv * 2),
    info = new Float32Array(nv * 4),
    idx = new Uint16Array(ni);
  let o = 0,
    oi = 0;
  for (const { g, info: f } of parts) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < n; i++) info.set(f, (o + i) * 4);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.array[i] + o;
    else for (let i = 0; i < n; i++) idx[oi++] = o + i;
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -2), 9);
  return out;
}
/** A quad that faces you: every corner sits at (x, y, z); the shader spreads them out by uv. */
function billboard(x, y, z) {
  const g = new THREE.PlaneGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, x, y, z);
  return g;
}

/* ---------- the hull's surface ---------- */
/** What a hull writes as alpha: 0 tells post.js to leave it out of the motion blur. Straight to the screen it
 *  has to be 1, or the browser takes the jet for see-through (and shows it black). main.js sets it. */
export const HULL_ALPHA = { value: 1 };
function hullMaterial(picture) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.2,
    roughness: 0.35,
    envMapIntensity: 0.8,
  });
  const u = { jtPic: { value: picture }, jtTrim: { value: new THREE.Color(1, 1, 1) }, jtAlpha: HULL_ALPHA };
  m.userData.trim = u.jtTrim.value;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aFin; varying vec3 vFin, vJp, vJn;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFin = aFin; vJp = position; vJn = normal;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vFin, vJp, vJn; uniform sampler2D jtPic; uniform vec3 jtTrim; uniform float jtAlpha; float jtSeam;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  jtSeam = 0.0;
  if ( vFin.z > 0.5 ) {
    vec3 n = abs( vJn ); vec4 q;
    vec2 a = vec2( 0.25 - vJp.x / 16.0, 0.5 + vJp.z / 8.0 );
    float f = vJn.x > 0.0 ? 1.0 : -1.0;
    vec2 b = vec2( 0.75 - f * vJp.z / 16.0, ( f > 0.0 ? 0.5 : 0.0 ) + ( vJp.y + 1.6 ) / 8.0 );
    vec4 qa = texture2D( jtPic, a ), qb = texture2D( jtPic, b );
    float w = smoothstep( 0.62, 0.74, n.x ); q = mix( qa, qb, w );
    if ( vJn.y < -0.3 ) q.r *= w; // (no numbers underneath)
    float worn = rlNoise( vJp.xz * 2.3 + vJp.y ) * 0.6 + rlNoise( vJp.zx * 7.1 ) * 0.4;
    diffuseColor.rgb = mix( diffuseColor.rgb, jtTrim, smoothstep( 0.25, 0.75, q.r ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75, 0.1, 0.02 ), q.b * 0.9 );
    diffuseColor.rgb *= 0.9 + 0.16 * worn;
    jtSeam = q.g; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), clamp( q.g * 1.05, 0.0, 0.97 ) );
  }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = vFin.y;
  if ( vFin.z > 0.5 ) roughnessFactor = clamp( roughnessFactor + jtSeam * 0.4 + ( rlNoise( vJp.xz * 3.1 + 9.0 ) - 0.5 ) * 0.16, 0.05, 1.0 );`,
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFin.x * ( 1.0 - jtSeam );')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.a = jtAlpha;');
  };
  m.customProgramCacheKey = () => 'hull';
  return REAL.patch(m, {});
}
// blending that leaves the picture's alpha (what the motion blur goes by) as it was
const KEEP = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
};
const OVER = { ...KEEP, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
export const GLOWING = { ...KEEP, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor };
let GLASS = null;
const glassMaterial = () => {
  if (GLASS) return GLASS;
  // gold-tinted glass: dark where you look straight in, a mirror of the sky towards the edges
  const m = new THREE.MeshStandardMaterial({
    color: 0x0a0906,
    metalness: 0,
    roughness: 0.03,
    transparent: true,
    depthWrite: false,
    envMapIntensity: 1.6,
    ...OVER,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <output_fragment>',
      `{ float f = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ); f = f * f * f;
  outgoingLight += radiance * vec3( 0.34, 0.27, 0.16 ) * ( 0.18 + 0.8 * f );
  diffuseColor.a = clamp( 0.34 + 0.6 * f + dot( outgoingLight, vec3( 0.33 ) ) * 0.4, 0.0, 1.0 ); }
#include <output_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'canopy';
  return (GLASS = REAL.patch(m, {}));
};

/* ---------- putting one together ---------- */
const hulls = new Map();
/** The hull of a type: one geometry (colour per corner: filled in later) and which corners take the paint. */
function hullOf(def, low) {
  const key = def.id + low;
  if (hulls.has(key)) return hulls.get(key);
  const A = AIRFRAMES[def.id];
  const len = def.shape.len || 1;
  const parts = []; // { g, c (colour, null = paint), fin }
  const PAINT = [0.06, 0.4, 1];
  const add = (g, c = null, fin = c ? [0.1, 0.6, 0] : PAINT) =>
    parts.push({ g: g.index ? g.toNonIndexed() : g, c, fin });
  const both = (g, c, fin) => {
    add(g, c, fin);
    add(mirror(g), c, fin);
  };
  const DARK = '#15171a';
  const STEEL = '#8d8f92';
  const seg = low ? 14 : 30;
  /* body, wings, tail, fins */
  add(
    loft(A.body, {
      seg: A.facets ? 8 : seg,
      more: A.facets ? 1 : low ? 2 : 4,
      len,
      flat: A.facets,
      cap: true,
    }),
  );
  const F = { len, low, split: low ? 1 : 2 };
  for (const w of [A.wing, A.tail, A.canard]) if (w) both(foil(w, F));
  {
    const { at, cant, line } = A.fin;
    const g = foil(line, F);
    const one = (s) =>
      g
        .clone()
        .applyMatrix4(new THREE.Matrix4().makeRotationZ(PI / 2 - cant * s).setPosition(at[0] * s, at[1], 0));
    add(one(1));
    if (at[0]) add(one(-1));
  }
  /* the intakes: a lip, and a dark duct behind it */
  for (const [x, y, w, h, z0, z1, rake] of A.intake || []) {
    const S = (k) => [
      [z0, w * k, h * k, h * k, 0, 5],
      [z0 - 0.35, w * k * 1.04, h * k * 1.04, h * k * 1.04, 0, 5],
      [lerp(z0, z1, 0.6), w * k, h * k, h * k, 0, 4],
      [z1, w * 0.7 * k, h * 0.5 * k, h * 0.6 * k, 0, 3],
    ];
    const place = (g) => {
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const z = P.getZ(i) / len;
        const lean = clamp((z - (z0 - 0.5)) / 0.5);
        P.setXYZ(
          i,
          P.getX(i) + x - (1 - clamp((z - z1) / (z0 - z1))) * x * 0.18,
          P.getY(i) + y,
          P.getZ(i) + P.getY(i) * rake * 1.4 * lean,
        );
      }
      g.computeVertexNormals();
      return g;
    };
    const o = { seg: low ? 12 : 20, more: low ? 1 : 2, len };
    both(place(loft(S(1), o)));
    both(
      place(
        loft(
          [
            [z0, w * 0.9, h * 0.88, h * 0.88, 0, 5],
            [z0 - 0.9, w * 0.7, h * 0.7, h * 0.7, 0, 3],
          ],
          { ...o, inside: true, more: 1 },
        ),
      ),
      '#08090a',
      [0, 0.8, 0],
    );
    // the lip itself, bare metal
    both(
      place(
        loft(
          [
            [z0 + 0.004, w * 0.89, h * 0.87, h * 0.87, 0, 5],
            [z0 + 0.012, w * 0.95, h * 0.94, h * 0.94, 0, 5],
            [z0 - 0.02, w * 1.012, h * 1.015, h * 1.015, 0, 5],
          ],
          { ...o, more: 1, inside: false },
        ),
      ),
      '#5c6066',
      [0.7, 0.35, 0],
    );
    // blades deep inside
    const fan = new THREE.CircleGeometry(Math.min(w, h) * 0.66, low ? 10 : 20).translate(
      x * 0.97,
      y,
      (z0 - 0.86) * len,
    );
    both(fan, '#2a2d31', [0.8, 0.4, 0]);
  }
  if (A.nacelle) {
    const { x, y, r, z0 } = A.nacelle;
    const g = turned(
      [
        [-2.55, r * 0.92],
        [-1.7, r * 1.02],
        [-0.8, r * 1.04],
        [0, r * 0.98],
        [z0 - 0.25, r * 0.86],
        [z0, r * 0.74],
      ].map(([z, q]) => [z * len, q]),
      low ? 14 : 28,
      x,
      y,
    );
    both(g);
    both(
      turned(
        [
          [z0 * len, r * 0.74],
          [z0 * len + 0.01, r * 0.7],
          [(z0 - 0.7) * len, r * 0.62],
        ],
        low ? 14 : 28,
        x,
        y,
      ),
      '#0b0c0d',
      [0.3, 0.6, 0],
    );
    // the spike that stands in its mouth
    both(
      turned(
        [
          [(z0 - 0.8) * len, r * 0.5],
          [(z0 - 0.1) * len, r * 0.4],
          [(z0 + 0.45) * len, 0.004],
        ],
        low ? 12 : 22,
        x,
        y,
      ),
      '#23262b',
      [0.6, 0.35, 0],
    );
  }
  /* engines: burnt metal petals round a pipe */
  const tz = -2.95 * len;
  for (const [x, y, r] of A.engine) {
    add(
      turned(
        [
          [tz + 0.34, r * 0.98],
          [tz + 0.62, r * 1.05],
          [tz + 1.1, r * 1.0],
        ],
        seg,
        x,
        y,
      ),
      '#4b4e52',
      [0.85, 0.42, 0],
    );
    const n = low ? 10 : 18;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * PI * 2;
      const a1 = ((i + 0.94) / n) * PI * 2;
      const P = (a, rr, z) => [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z];
      const rows = [
        [tz + 0.36, r * 1.0],
        [tz + 0.16, r * 0.97],
        [tz - 0.12, r * 0.83],
      ];
      const cs = ['#6f6a66', '#84705c', '#5a5f78'];
      for (let j = 0; j < 2; j++) {
        const q = [
          P(a0, rows[j][1], rows[j][0]),
          P(a1, rows[j][1] * 0.985, rows[j][0]),
          P(a1, rows[j + 1][1] * 0.985, rows[j + 1][0]),
          P(a0, rows[j + 1][1], rows[j + 1][0]),
        ];
        const g = new THREE.BufferGeometry();
        g.setAttribute(
          'position',
          new THREE.Float32BufferAttribute([...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]], 3),
        );
        g.computeVertexNormals();
        add(g, cs[(i % 2) + j], [0.9, 0.38 + (i % 3) * 0.06, 0]);
      }
    }
    // inside of the petals and the pipe, blackened
    add(
      turned(
        [
          [tz + 0.5, r * 0.88],
          [tz + 0.14, r * 0.8],
          [tz - 0.12, r * 0.81],
        ],
        seg,
        x,
        y,
      ),
      '#1d1a18',
      [0.6, 0.6, 0],
    );
  }
  /* the fans under the wing roots, each in a ring */
  const pod = podAt(A);
  const spots = [];
  const th = -0.12;
  for (const s of [-1, 1]) {
    add(
      new THREE.TorusGeometry(0.27, 0.05, low ? 6 : 8, low ? 14 : 26)
        .rotateX(PI / 2)
        .translate(s * pod[0], th, pod[1] * len),
      '#3a3e43',
      [0.8, 0.4, 0],
    );
    spots.push([s * pod[0], th - 0.045, pod[1] * len, 0.25]);
  }
  for (const s of [-1, 1]) {
    const y = -A.body[5][3] + A.body[5][4] - 0.02;
    add(
      new THREE.TorusGeometry(0.2, 0.04, low ? 6 : 8, low ? 12 : 22)
        .rotateX(PI / 2)
        .translate(s * 0.26, y, 0.95 * len),
      '#3a3e43',
      [0.8, 0.4, 0],
    );
    spots.push([s * 0.26, y - 0.035, 0.95 * len, 0.18]);
  }
  /* small things: probe on the nose, blade aerials, static wicks, a camera pod by the canopy */
  const nose = A.body[0][0] * len;
  add(bar([0, A.body[0][4], nose - 0.05], [0, A.body[0][4], nose + 0.26], 0.012), STEEL, [0.9, 0.3, 0]);
  add(
    foil(
      [
        [0, -0.6, -0.78, 0.03],
        [0.17, -0.7, -0.8, 0.015],
      ],
      { len, low: true },
    ).applyMatrix4(new THREE.Matrix4().makeRotationZ(PI / 2).setPosition(0, 0.3, 0.2)),
  );
  add(
    foil(
      [
        [0, 1.5, 1.2, 0.03],
        [0.16, 1.38, 1.18, 0.015],
      ],
      { len, low: true },
    ).applyMatrix4(new THREE.Matrix4().makeRotationZ(-PI / 2).setPosition(0, -0.24, 0)),
    DARK,
  );
  const T = A.wing[A.wing.length - 1];
  if (!low)
    for (let i = 0; i < 3; i++) {
      const x = T[0] - 0.12 - i * 0.34;
      const w = A.wing[A.wing.length - 2];
      const z = lerp(T[2], w[2], (T[0] - x) / (T[0] - w[0])) * len;
      both(bar([x, T[4], z], [x, T[4], z - 0.16], 0.006, 4), '#1a1a1a');
    }
  // a rail along each tip, where the smoke comes from and the lights sit
  both(
    loft(
      [
        [T[1] + 0.34, 0.008, 0.008, 0.008, T[4], 2],
        [T[1] + 0.2, 0.04, 0.04, 0.04, T[4], 2],
        [T[2] - 0.05, 0.045, 0.045, 0.045, T[4], 2],
        [T[2] - 0.16, 0.01, 0.01, 0.01, T[4], 2],
      ],
      { seg: low ? 6 : 10, more: 1, len },
    ).translate(T[0] + 0.02, 0, 0),
    DARK,
    [0.4, 0.4, 0],
  );
  /* the cockpit: sill, seat, someone in it */
  const C = A.canopy;
  const cz = C.z * len;
  const hz = C.half * len;
  add(
    loft(
      [
        [1, 0.02, 0.01, 0.01, 0, 2],
        [0.7, 0.7, 0.12, 0.05, 0, 2],
        [0, 0.97, 0.13, 0.05, 0, 2.4],
        [-0.7, 0.75, 0.12, 0.05, 0, 2.2],
        [-1, 0.02, 0.01, 0.01, 0, 2],
      ],
      { seg: low ? 8 : 16, more: 2 },
    )
      .scale(C.w, 1, hz)
      .translate(0, C.y, cz),
    '#0d0e10',
    [0, 0.85, 0],
  );
  {
    const z = cz - hz * 0.06;
    const y = C.y + 0.02;
    const s = low ? 10 : 18;
    add(
      new THREE.SphereGeometry(0.1, s, s - 4).scale(0.96, 1.06, 1.14).translate(0, y + 0.225, z),
      null,
      [0.05, 0.2, 0],
    );
    add(
      new THREE.SphereGeometry(0.104, s, 8, -PI * 0.43, PI * 0.86, PI * 0.34, PI * 0.32)
        .scale(0.96, 1.06, 1.14)
        .translate(0, y + 0.225, z),
      '#0a0b0d',
      [0.8, 0.08, 0],
    );
    add(new THREE.SphereGeometry(0.05, 10, 8).scale(0.9, 1.1, 1).translate(0, y + 0.15, z + 0.1), '#1d2023'); // the mask
    add(bar([0, y + 0.13, z + 0.12], [0.08, y + 0.02, z + 0.16], 0.018), '#2a2d30');
    for (const f of [-1, 1]) {
      add(
        new THREE.SphereGeometry(0.1, 10, 8).scale(1.05, 0.8, 0.8).translate(f * 0.12, y + 0.07, z - 0.02),
        '#4a5038',
        [0, 0.9, 0],
      );
      add(bar([f * 0.19, y + 0.05, z], [f * 0.17, y - 0.02, z + 0.24], 0.042), '#4a5038', [0, 0.9, 0]);
      add(bar([f * 0.075, y + 0.13, z + 0.045], [f * 0.09, y, z + 0.09], 0.012, 4), '#a8742a', [0, 0.9, 0]);
    }
    add(new THREE.BoxGeometry(0.24, 0.32, 0.07).translate(0, y + 0.13, z - 0.16), '#191b1e', [0.1, 0.7, 0]); // the seat's head
    add(new THREE.BoxGeometry(0.27, 0.05, 0.12).translate(0, y + 0.3, z - 0.15), '#c9a01c', [0, 0.6, 0]);
    // the shroud over the instruments and the glass that shows the aim
    add(new THREE.BoxGeometry(0.3, 0.09, 0.16).translate(0, y + 0.1, z + hz * 0.52), '#0e0f11', [0, 0.9, 0]);
    add(
      new THREE.BoxGeometry(0.11, 0.1, 0.006).rotateX(-0.5).translate(0, y + 0.19, z + hz * 0.5),
      '#2c4038',
      [0.3, 0.1, 0],
    );
  }
  /* the frame round the glass: a rail along the sill, a hoop behind the windscreen, one at the back */
  const hoop = (t) => {
    const k = Math.sqrt(Math.max(0, 1 - t * t));
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const a = PI * (i / 12);
      pts.push(new V3(Math.cos(a) * C.w * 1.01 * k, C.y + Math.sin(a) * C.h * k * 1.01, cz + hz * t));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), low ? 8 : 18, 0.017, 5);
  };
  add(hoop(0.42), '#1a1c1f', [0.3, 0.5, 0]);
  add(hoop(-0.66), '#1a1c1f', [0.3, 0.5, 0]);
  {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * PI * 2;
      pts.push(new V3(Math.cos(a) * C.w * 1.02, C.y + 0.012, cz + Math.sin(a) * hz * 1.01));
    }
    add(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), low ? 24 : 56, 0.02, 5, true),
      '#22252a',
      [0.4, 0.45, 0],
    );
  }

  /* all in one */
  let n = 0;
  for (const { g } of parts) n += g.attributes.position.count;
  const [pos, nor, col, fin] = [3, 3, 3, 3].map((w) => new Float32Array(n * w));
  const painted = [];
  let o = 0;
  for (const { g, c, fin: f } of parts) {
    const m = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    const cc = c && REAL.C(c);
    for (let i = o; i < o + m; i++) {
      if (cc) col.set([cc.r, cc.g, cc.b], i * 3);
      fin.set(f, i * 3);
    }
    if (!c) painted.push([o, m]);
    o += m;
    g.dispose();
  }
  const out = { pos, nor, col, fin, painted, spots, tz };
  hulls.set(key, out);
  return out;
}
const numberOf = (seed, label) => {
  let h = 7 + Math.round((seed || 0) * 10);
  for (const c of String(label || '')) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return String((h % 98) + 1).padStart(2, '0');
};

/**
 * def: a jet from data.js, color: paint ('#rrggbb'), opts: { label, seed, quality: 'low'|'medium'|'high',
 * show (true: seen close up, in the garage) }.
 * Returns { group, ship, flames, label, nozzles, tips, pads, len, setPaint(c), update(s) }; nozzles, tips
 * (left, right) and pads are positions in the ship's own frame, for effects.
 */
export function makeJet(def, color, opts = {}) {
  const len = def.shape.len || 1;
  const low = opts.quality === 'low' || REAL.LOW;
  const A = AIRFRAMES[def.id];
  if (!GLOW) GLOW = glowTex();
  const group = new THREE.Group();
  const ship = new THREE.Group();
  group.add(ship);
  const H = hullOf(def, low);
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.BufferAttribute(H.pos, 3));
  hull.setAttribute('normal', new THREE.BufferAttribute(H.nor, 3));
  hull.setAttribute('aFin', new THREE.BufferAttribute(H.fin, 3));
  const colors = H.col.slice();
  hull.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const number = opts.label ? numberOf(opts.seed, opts.label) : '01';
  const hullMat = hullMaterial(skin(def, number, !low && !!opts.show));
  const paint = (c) => {
    // (paint takes in a good part of the light: a jet in full sun keeps its colour)
    const p = REAL.C(c, 0.62);
    for (const [from, n] of H.painted)
      for (let i = from; i < from + n; i++) colors.set([p.r, p.g, p.b], i * 3);
    hull.attributes.color.needsUpdate = true;
    hullMat.userData.trim.copy(REAL.C(trimFor(c), 0.72));
  };
  paint(color);
  const hullMesh = new THREE.Mesh(hull, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = !low;
  hullMesh.userData.live = true;
  ship.add(hullMesh);
  const C = A.canopy;
  const ck = new THREE.SphereGeometry(1, low ? 16 : 30, low ? 8 : 14, 0, PI * 2, 0, PI / 2)
    .scale(C.w, C.h, C.half * len)
    .translate(0, C.y, C.z * len);
  const canopy = new THREE.Mesh(ck, glassMaterial());
  canopy.renderOrder = 1;
  canopy.userData.live = true;
  ship.add(canopy);

  /* engines, lights, fans */
  const lamps = [];
  const nozzles = [];
  const seg = low ? 12 : 22;
  const tz = H.tz;
  A.engine.forEach(([x, y, r], k) => {
    nozzles.push(new V3(x, y, tz - 0.1));
    const disc = new THREE.CircleGeometry(r * 0.8, seg).rotateY(PI).translate(x, y, tz + 0.1);
    lamps.push({ g: disc, info: [x, y, 2, k] });
    for (const [rad, kind] of [
      [r * 0.74, 0],
      [r * 0.42, 1],
    ]) {
      const c = new THREE.ConeGeometry(rad, 1, low ? 10 : 18, 8, true).rotateX(-PI / 2).translate(x, y, -0.5);
      // rounder at the root than a plain cone
      const P = c.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const t = -P.getZ(i);
        const w = t < 0.999 ? (1 - t * t) / Math.max(1e-3, 1 - t) / 1.25 : 1;
        P.setXYZ(
          i,
          x + (P.getX(i) - x) * Math.min(1.25, w),
          y + (P.getY(i) - y) * Math.min(1.25, w),
          P.getZ(i),
        );
      }
      lamps.push({ g: c, info: [x, y, kind, k * 1.7 + kind] });
    }
    lamps.push({ g: billboard(x, y, tz - 0.35), info: [1.9, 0, 4, k] });
  });
  const T = A.wing[A.wing.length - 1];
  // red on the left tip, green on the right, white strobes on the fins
  const zt = ((T[1] + T[2]) / 2) * len;
  const tips = [new V3(T[0] + 0.05, T[4], T[2] * len), new V3(-T[0] - 0.05, T[4], T[2] * len)];
  lamps.push({ g: billboard(T[0] + 0.08, T[4] + 0.03, zt + 0.15), info: [0.62, 0, 3, 0] });
  lamps.push({ g: billboard(-T[0] - 0.08, T[4] + 0.03, zt + 0.15), info: [0.62, 0, 3, 1] });
  {
    const { at, cant, line } = A.fin;
    const e = line[line.length - 1];
    for (const s of at[0] ? [-1, 1] : [1])
      lamps.push({
        g: billboard(
          (at[0] + Math.sin(cant) * (e[0] + 0.04)) * s,
          at[1] + Math.cos(cant) * (e[0] + 0.04),
          e[2] * len + 0.12,
        ),
        info: [0.85, 0, 3, 2],
      });
  }
  const pads = [];
  for (const [x, y, z, r] of H.spots) {
    lamps.push({
      g: new THREE.CircleGeometry(r, low ? 12 : 20).rotateX(PI / 2).translate(x, y, z),
      info: [x, y, 5, 0],
    });
    pads.push(new V3(x, y, z));
  }
  const U = {
    uT: { value: 0 },
    uLen: { value: 1.5 },
    uWide: { value: 1 },
    uZ: { value: tz + 0.05 },
    uThr: { value: 0.5 },
    uBoost: { value: 0 },
    uKick: { value: 0 },
    uSeed: { value: ((opts.seed || 0) * 0.37) % 1 },
    uCold: { value: new V3(0.16, 0.42, 1.0) },
    uHot: { value: new V3(1.0, 0.34, 0.07) },
    uCore: { value: new V3(0.8, 0.9, 1.0) },
    uPad: { value: new V3(0.22, 0.6, 1.0) },
  };
  const lampMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: LAMP_VERT,
    fragmentShader: LAMP_FRAG,
    transparent: true,
    depthWrite: false,
    ...GLOWING,
    side: THREE.DoubleSide,
  });
  const flames = new THREE.Mesh(lampGeometry(lamps), lampMat);
  flames.renderOrder = 2;
  flames.userData.live = true;
  ship.add(flames);

  // the light of fans and burners on the road under the jet
  const glowMat = new THREE.MeshBasicMaterial({
    map: GLOW,
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 9).rotateX(-PI / 2), glowMat);
  glow.position.y = -HOVER;
  glow.userData.live = true;
  glow.renderOrder = 1;
  group.add(glow);

  let label = null;
  if (opts.label) {
    label = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: labelTex(opts.label), depthWrite: false, fog: false }),
    );
    label.scale.set(5, 1.25, 1);
    label.position.y = 3.2;
    label.renderOrder = 9;
    group.add(label);
  }

  let lastT = null,
    wasBoost = false,
    thrS = 0.5,
    boostS = 0,
    offT = 9; // seconds since the boost went off
  const seed = opts.seed || 0;
  const jet = {
    group,
    ship,
    flames,
    label,
    nozzles,
    tips,
    pads,
    len,
    number,
    /** How hard it burns right now (0..1), for the shimmer behind it. */
    get heat() {
      return clamp(0.25 + 0.35 * thrS + 0.7 * boostS);
    },
    setPaint: paint,
    dispose() {
      hull.dispose();
      hullMat.dispose();
      ck.dispose();
      flames.geometry.dispose();
      lampMat.dispose();
      glow.geometry.dispose();
      glowMat.dispose();
      if (label) {
        label.material.map.dispose();
        label.material.dispose();
      }
    },
    /**
     * s: { hv (hover height), tilt, pitch, v01 (speed 0..1), boost, t (clock, s),
     *      thrust (optional, throttle 0..1), dt (optional) }
     */
    update(s) {
      const dt = s.dt != null ? s.dt : lastT === null ? 0 : Math.min(0.1, Math.max(0, s.t - lastT));
      lastT = s.t;
      const hv = s.hv;
      // the light on the road: dimmer and wider the higher the jet floats, with a slow ripple
      const up = Math.max(0, hv - HOVER);
      const near = Math.max(0, 1 - up * 0.3);
      glow.position.y = -hv + 0.12;
      const rip = 1 + 0.04 * Math.sin(s.t * 7 + seed) + up * 0.12;
      glow.scale.set(rip, 1, rip);
      ship.rotation.z = s.tilt;
      ship.rotation.x = s.pitch || 0;
      // engine: thrust and boost ease in, the boost lights with a kick
      const thr = s.thrust != null ? s.thrust : 0.35 + 0.65 * (s.v01 || 0);
      const kf = dt > 0 ? 1 - Math.exp(-dt * 9) : 1;
      thrS += (thr - thrS) * kf;
      boostS += ((s.boost ? 1 : 0) - boostS) * (dt > 0 ? 1 - Math.exp(-dt * (s.boost ? 14 : 5)) : 1);
      // the ignition kick only after a real pause (an empty tank flickers the boost on and off)
      if (s.boost && !wasBoost && offT > 0.4) U.uKick.value = 1;
      offT = s.boost ? 0 : offT + dt;
      wasBoost = !!s.boost;
      U.uKick.value = Math.max(0, U.uKick.value - dt * 3.2);
      const v01 = s.v01 || 0;
      U.uT.value = s.t + seed;
      U.uThr.value = thrS;
      U.uBoost.value = boostS;
      U.uLen.value = 2.4 * (0.35 + 0.6 * v01 + 1.25 * boostS + 0.8 * U.uKick.value) * (0.55 + 0.45 * thrS);
      U.uWide.value = 0.9 + 0.12 * thrS + 0.16 * boostS + 0.25 * U.uKick.value;
      glowMat.opacity = near * (0.13 + 0.03 * Math.sin(s.t * 9 + seed) + 0.05 * thrS + 0.28 * boostS);
      glowMat.color.setRGB(lerp(0.6, 1.9, boostS), lerp(0.8, 1, boostS), lerp(1, 0.45, boostS));
    },
  };
  return jet;
}
