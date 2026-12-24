// Works out what can be seen from where, so that the game draws only that:
//   node scripts/pvs.mjs   (after any change to public/js/ship.js)
import { writeFileSync } from 'node:fs';
import { makeWorld, PLACES, SEATS, DOORS, whereAt, STAIRS, deckY } from '../public/js/ship.js';
import { Nav } from '../public/js/nav.js';
const world = makeWorld();
const nav = new Nav(world, SEATS[0]);
const spots = PLACES.map(() => []);
for (const n of nav.nodes) spots[whereAt(n.x, n.y, n.z)]?.push(n);
let a = 12345;
const rnd = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff), a / 0x7fffffff);
const seen = PLACES.map((_, i) => new Set([i]));
const sky = PLACES.map((p) => (p.out ? 1 : 0));
for (const d of DOORS) {
  const [p, q] = d.rooms;
  seen[p].add(q);
  seen[q].add(p);
}
for (const s of STAIRS)
  for (let d = 0; d < 2; d++) {
    const [p, q] = [0, 1].map((e) => whereAt(s.x1 + 0.5, deckY(d + e), s.z));
    seen[p].add(q);
    seen[q].add(p);
  }
spots.forEach((list, r) => {
  for (let i = 0; i < 26; i++) {
    const n = list[Math.floor(rnd() * list.length)];
    const o = { x: n.x, y: n.y + 1.6, z: n.z };
    for (let k = 0; k < 420; k++) {
      const t = rnd() * Math.PI * 2;
      const y = (rnd() - 0.5) * (rnd() < 0.3 ? 1.8 : 0.4);
      const l = Math.hypot(1, y);
      const d = { x: Math.cos(t) / l, y: y / l, z: Math.sin(t) / l };
      const far = world.ray(o, d, 60) - 0.05;
      for (let s = 0.6; s < far; s += 0.6) {
        const [x, py, z] = [o.x + d.x * s, o.y + d.y * s, o.z + d.z * s];
        // (by the deck the point is really on: a floor is 0.3 thick, the air above it goes up to the next one)
        const w = py > -0.3 && py < 9.4 ? whereAt(x, deckY(Math.floor((py + 0.3) / 3.2)), z) : -1;
        if (w >= 0) {
          seen[r].add(w);
          seen[w].add(r);
          if (PLACES[w].out) sky[r] = 1;
        } else {
          if (py > 6.4 || Math.abs(z) > 9.7) sky[r] = 1;
          break;
        }
      }
    }
  }
});
// under the open sky every part of the deck is in view
const outs = PLACES.flatMap((p, i) => (p.out ? [i] : []));
for (const i of outs) for (const j of outs) seen[i].add(j);
writeFileSync(
  new URL('../public/js/pvs.js', import.meta.url),
  `// Written by scripts/pvs.mjs: for each place, the places in view from it; and whether the sky is.\n// prettier-ignore\nexport const SEEN = ${JSON.stringify(seen.map((s) => [...s].sort((p, q) => p - q)))};\n// prettier-ignore\nexport const SKY = ${JSON.stringify(sky)};\n`,
);
console.log('in view, on average', (seen.reduce((n, s) => n + s.size, 0) / seen.length).toFixed(1), 'most', Math.max(...seen.map((s) => s.size)), 'with sky', sky.reduce((x, y) => x + y)); // prettier-ignore
