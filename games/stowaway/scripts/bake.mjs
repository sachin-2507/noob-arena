// Works out how the ship's lamps light every bit of air on board, once, and saves it for the game:
//   node scripts/bake.mjs   (after any change to public/js/ship.js)
// For each point: the light from every lamp it can see (walls and decks stop it), then what the walls throw back.
// First texture: red, green, blue, emergency lamps. Second: the way most light comes from, and how much sky is seen.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { makeWorld, LAMPS } from '../public/js/ship.js';
import { GRID, FULL } from '../public/js/lightgrid.js';

const t0 = performance.now();
const world = makeWorld();
const { nx, ny, nz } = GRID;
const N = nx * ny * nz;
const at = (i, j, k) => i + nx * (j + ny * k);
const pos = (i, j, k) => ({ x: GRID.x + i * GRID.step, y: GRID.y + j * GRID.up, z: GRID.z + k * GRID.step });
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
const lamps = LAMPS.map((l, i) => ({ ...l, c: rgb(l.color), red: !l.out && i % 2 === 0 }));

const E = new Float32Array(N * 3);
const R = new Float32Array(N);
const D = new Float32Array(N * 3);
const sky = new Float32Array(N);
const solid = new Uint8Array(N);
const inside = (p) => world.near(p.x, p.z).some((s) => !s.see && s.door < 0 && p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && p.y > s.y0 && p.y < s.y1); // prettier-ignore
for (let k = 0; k < nz; k++)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const q = at(i, j, k);
      const p = pos(i, j, k);
      if (inside(p)) {
        solid[q] = 1;
        continue;
      }
      for (const l of lamps) {
        const [dx, dy, dz] = [l.x - p.x, l.y - p.y, l.z - p.z];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > l.reach * l.reach) continue;
        // straight below a lamp is brightest; a point above it (the ceiling) gets only a little
        if (!world.clear(p, { x: l.x, y: l.y - 0.05, z: l.z })) continue;
        const d = Math.sqrt(d2) || 0.01;
        const edge = (1 - (d2 / (l.reach * l.reach)) ** 2) ** 2;
        const e = ((l.power * 2.6) / (0.9 + d2 * 0.42)) * edge * (0.35 + 0.65 * Math.max(0, dy / d));
        for (let c = 0; c < 3; c++) E[q * 3 + c] += e * l.c[c];
        if (l.red) R[q] += e;
        D[q * 3] += (e * dx) / d;
        D[q * 3 + 1] += (e * dy) / d;
        D[q * 3 + 2] += (e * dz) / d;
      }
      let open = 0;
      for (const [a, b] of [
        [0, 0],
        [0.6, 0],
        [-0.6, 0],
        [0, 0.6],
        [0, -0.6],
      ]) {
        // prettier-ignore
        const l = Math.hypot(a, 1, b);
        if (world.ray(p, { x: a / l, y: 1 / l, z: b / l }, 14) >= 14) open += 0.2;
      }
      sky[q] = open;
    }
// light thrown back: it creeps on from point to point wherever nothing is in between
const ways = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; // prettier-ignore
const open = new Uint8Array(N * 3);
for (let k = 0; k < nz; k++)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      ways.forEach(([a, b, c], w) => {
        if (i + a >= nx || j + b >= ny || k + c >= nz) return;
        const [p, q] = [at(i, j, k), at(i + a, j + b, k + c)];
        if (!solid[p] && !solid[q] && world.clear(pos(i, j, k), pos(i + a, j + b, k + c)))
          open[p * 3 + w] = 1;
      });
const spread = (src, n, keep, gain) => {
  const first = src.slice();
  let cur = src;
  for (let it = 0; it < 7; it++) {
    const next = new Float32Array(cur.length);
    const cnt = new Uint8Array(N);
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++)
          for (let w = 0; w < 3; w++) {
            const p = at(i, j, k);
            if (!open[p * 3 + w]) continue;
            const q = at(i + ways[w][0], j + ways[w][1], k + ways[w][2]);
            for (let c = 0; c < n; c++) {
              next[p * n + c] += cur[q * n + c];
              next[q * n + c] += cur[p * n + c];
            }
            cnt[p]++;
            cnt[q]++;
          }
    for (let p = 0; p < N; p++)
      if (cnt[p]) for (let c = 0; c < n; c++) next[p * n + c] = first[p * n + c] * keep + (next[p * n + c] / cnt[p]) * gain; // prettier-ignore
    cur = next;
  }
  return cur;
};
const E2 = spread(E, 3, 0.72, 0.52);
const R2 = spread(R, 1, 0.75, 0.45);
// points inside walls take the light of the air next to them, so that nothing bleeds dark lines
for (let pass = 0; pass < 2; pass++) {
  const was = solid.slice();
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = at(i, j, k);
        if (!was[q]) continue;
        let n = 0;
        const s = new Float64Array(8);
        for (const [a, b, c] of [
          [1, 0, 0],
          [-1, 0, 0],
          [0, 0, 1],
          [0, 0, -1],
          [0, 1, 0],
          [0, -1, 0],
        ]) {
          // prettier-ignore
          if (i + a < 0 || j + b < 0 || k + c < 0 || i + a >= nx || j + b >= ny || k + c >= nz) continue;
          const o = at(i + a, j + b, k + c);
          if (was[o]) continue;
          n++;
          for (let e = 0; e < 3; e++) {
            s[e] += E2[o * 3 + e];
            s[e + 3] += D[o * 3 + e];
          }
          s[6] += R2[o];
          s[7] += sky[o];
        }
        if (!n) continue;
        solid[q] = 0;
        for (let e = 0; e < 3; e++) {
          E2[q * 3 + e] = s[e] / n;
          D[q * 3 + e] = s[e + 3] / n;
        }
        R2[q] = s[6] / n;
        sky[q] = s[7] / n;
      }
}
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
const out = new Uint8Array(N * 8);
let [top, sum, cnt] = [0, 0, 0];
for (let q = 0; q < N; q++) {
  for (let c = 0; c < 3; c++) out[q * 4 + c] = byte(Math.sqrt(E2[q * 3 + c] / FULL));
  out[q * 4 + 3] = byte(Math.sqrt(R2[q] / FULL));
  const l = Math.hypot(D[q * 3], D[q * 3 + 1], D[q * 3 + 2]);
  const lum = E2[q * 3 + 1];
  const k = l > 1e-5 ? 1 / l : 0;
  // (the length of the direction says how much of the light comes that way)
  const way = Math.min(1, l / (lum * 1.4 + 1e-4));
  for (let c = 0; c < 3; c++) out[N * 4 + q * 4 + c] = byte(D[q * 3 + c] * k * way * 0.5 + 0.5);
  out[N * 4 + q * 4 + 3] = byte(sky[q]);
  top = Math.max(top, lum);
  if (lum > 0.02) {
    sum += lum;
    cnt++;
  }
}
const gz = gzipSync(out, { level: 9 });
writeFileSync(new URL('../public/assets/light.bin.gz', import.meta.url), gz);
console.log(`${N} points, ${lamps.length} lamps, brightest ${top.toFixed(2)}, mean ${(sum / cnt).toFixed(2)}, ${(gz.length / 1024).toFixed(0)} kB, ${((performance.now() - t0) / 1000).toFixed(1)} s`); // prettier-ignore
