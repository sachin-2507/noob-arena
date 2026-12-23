// A pine's branches, drawn needle by needle: on top a flat spray of twigs, below it the twigs that hang under a
// branch. The trunk is on the left. Colour, and in the fourth channel where there is something at all.
import { rng, clamp, lerp } from '../public/js/noise.js';
import { picture } from './lib.mjs';

export function bakeNeedles() {
  const W = 1024;
  const H = 1024;
  const S = 2; // drawn at twice the size
  const w = W * S;
  const h = H * S;
  const C = new Float32Array(w * h * 4);
  const r = rng(5);
  const stroke = (x0, y0, x1, y1, r0, r1, c, z = 1) => {
    const lx = Math.max(0, Math.floor(Math.min(x0, x1) - 3));
    const hx = Math.min(w - 1, Math.ceil(Math.max(x0, x1) + 3));
    const ly = Math.max(0, Math.floor(Math.min(y0, y1) - 3));
    const hy = Math.min(h - 1, Math.ceil(Math.max(y0, y1) + 3));
    const [dx, dy] = [x1 - x0, y1 - y0];
    const q = dx * dx + dy * dy || 1;
    for (let y = ly; y <= hy; y++)
      for (let x = lx; x <= hx; x++) {
        const t = clamp(((x - x0) * dx + (y - y0) * dy) / q);
        const d = Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
        const a = clamp(lerp(r0, r1, t) - d + 0.5);
        if (a <= 0) continue;
        const o = (y * w + x) * 4;
        // round needles: lighter in the middle, darker to the sides
        const k = z * (0.72 + 0.36 * a * (1 - d / (r0 + 0.6)));
        for (let i = 0; i < 3; i++) C[o + i] = lerp(C[o + i], c[i] * k, a);
        C[o + 3] = Math.max(C[o + 3], a);
      }
  };
  const green = (tip, z) => {
    const v = 0.8 + 0.4 * r();
    const dry = r() < 0.05 ? 1 : 0;
    return [
      lerp(0.085, 0.2, tip) * v + dry * 0.16,
      lerp(0.135, 0.25, tip) * v + dry * 0.07,
      lerp(0.1, 0.12, tip) * v,
    ].map((c) => c * z);
  };
  const bark = [0.2, 0.15, 0.12];
  /** A twig with needles all along it, pointing forward. */
  const twig = (x, y, a, len, z, droop = 0) => {
    const n = Math.ceil(len / 5);
    let [px, py] = [x, y];
    const pts = [[x, y, a]];
    for (let i = 1; i <= n; i++) {
      a += droop / n + (r() - 0.5) * 0.05;
      px += (Math.cos(a) * len) / n;
      py += (Math.sin(a) * len) / n;
      pts.push([px, py, a]);
    }
    for (let i = 1; i <= n; i++)
      stroke(
        pts[i - 1][0],
        pts[i - 1][1],
        pts[i][0],
        pts[i][1],
        2.6 - (1.6 * i) / n,
        2.4 - (1.6 * i) / n,
        bark,
        z,
      );
    for (let i = 0; i <= n; i++)
      for (let k = 0; k < 5; k++) {
        const side = r() < 0.5 ? -1 : 1;
        const [qx, qy, qa] = pts[i];
        const t = i / n;
        const b = qa + side * (0.35 + 0.65 * r()) * (1 - 0.5 * t);
        const l = (19 + 13 * r()) * (1 - 0.35 * t);
        const j = r() * 5;
        const [sx, sy] = [qx + Math.cos(qa) * j, qy + Math.sin(qa) * j];
        stroke(
          sx,
          sy,
          sx + Math.cos(b) * l,
          sy + Math.sin(b) * l,
          1.75,
          0.7,
          green(0.25 * t + 0.75 * r() * r(), z),
          1,
        );
      }
  };
  // the flat spray
  const mid = h * 0.25;
  for (const [z, n] of [
    [0.55, 34],
    [0.8, 40],
    [1, 46],
  ])
    for (let i = 0; i < n; i++) {
      const t = 0.03 + 0.95 * r();
      const side = i & 1 ? 1 : -1;
      const reach = Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.7;
      twig(t * w * 0.93, mid, side * (0.55 + 0.5 * r()), h * (0.1 + 0.15 * r()) * reach, z, -side * 0.35);
    }
  stroke(0, mid, w * 0.95, mid, 8, 2, bark);
  twig(w * 0.8, mid, 0, w * 0.18, 1);
  // the fringe: twigs that hang
  const top = h * 0.525;
  for (const [z, n] of [
    [0.5, 44],
    [0.75, 48],
    [1, 52],
  ])
    for (let i = 0; i < n; i++) {
      const t = r();
      const l = h * (0.12 + 0.3 * r() ** 1.4) * (0.55 + 0.45 * Math.sin(Math.PI * clamp(0.12 + t * 0.8)));
      twig(t * w * 0.97, top + r() * 26, 1.2 + 0.5 * r(), l, z, 0.35 * (r() - 0.3));
    }
  stroke(0, top + 8, w, top + 8, 7, 3, bark);
  // down to size; empty spots take the colour of their neighbours, so that no edge turns black
  const out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let a = 0;
      const c = [0, 0, 0];
      for (let j = 0; j < S; j++)
        for (let i = 0; i < S; i++) {
          const o = ((y * S + j) * w + x * S + i) * 4;
          a += C[o + 3];
          for (let k = 0; k < 3; k++) c[k] += C[o + k] * C[o + 3];
        }
      const o = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) out[o + k] = a ? Math.sqrt(c[k] / a) : Math.sqrt([0.1, 0.15, 0.1][k]);
      out[o + 3] = a / (S * S);
    }
  picture('needles.webp', W, H, 4, out, 80);
}
