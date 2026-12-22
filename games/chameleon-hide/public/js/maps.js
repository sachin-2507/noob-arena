// The places you hide in: four big maps, the start room and the small gallery, each built from rooms and props.
// Furniture, colors and clutter change with the seed, so no two rounds look the same. Pure (no DOM, no three.js).
import { Builder } from './builder.js';
import * as F from './props.js';
import { shuffle } from './logic.js';
import { gap } from './world.js';

const { PIC, BRIGHT, WOODS } = F;
const PI = Math.PI;
const T = 0.15; // wall thickness on each side; rooms next to each other are 2 T apart

/* ---------- rooms, walls and doors ---------- */

/** Floors, walls (with holes for the doors), ceilings and trims. */
function shell(b, rooms, doors) {
  for (const r of rooms) {
    const [w, d] = [r.x1 - r.x0, r.z1 - r.z0];
    const [cx, cz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
    b.cast = false;
    if (r.floor) {
      b.box(r.floor[0], cx, -0.3, cz, w, 0.3, d, { tint: r.floor[1], r: 0, world: true });
      b.solid(cx, -0.5, cz, w + T, 0.5, d + T, { mat: r.floor[0], tint: r.floor[1] });
    }
    if (r.ceil) b.box(r.ceil[0], cx, r.h, cz, w, 0.2, d, { tint: r.ceil[1], r: 0, world: true });
    b.solid(cx, r.h, cz, w + 2 * T, 0.5, d + 2 * T, {
      mat: r.ceil?.[0] || 'paint',
      tint: r.ceil?.[1] || '#888888',
    });
    for (const side of 'nswe') {
      const alongX = side === 'n' || side === 's';
      const line = { n: r.z0, s: r.z1, w: r.x0, e: r.x1 }[side];
      const out = side === 'n' || side === 'w' ? -1 : 1;
      const [a, z] = alongX ? [r.x0 - T, r.x1 + T] : [r.z0 - T, r.z1 + T];
      const look = r.walls?.[side] || r.wall;
      const holes = doors
        .filter((q) => (q.axis === 'z') === alongX && Math.abs((alongX ? q.z : q.x) - line) < 0.4)
        .map((q) => ({ at: alongX ? q.x : q.z, w: q.w || 1.5, h: q.h || 2.3 }))
        .filter((q) => q.at > a && q.at < z)
        .sort((p, q) => p.at - q.at);
      const piece = (from, to, y0, y1) => {
        if (to - from < 0.01) return;
        const [mx, mz] = alongX
          ? [(from + to) / 2, line + (out * T) / 2]
          : [line + (out * T) / 2, (from + to) / 2];
        const [sx, sz] = alongX ? [to - from, T] : [T, to - from];
        b.box(look[0], mx, y0, mz, sx, y1 - y0, sz, { tint: look[1], r: 0, world: true });
        b.solid(mx, y0, mz, sx, y1 - y0, sz, { mat: look[0], tint: look[1] });
        const trim = (h, y, t, k) => {
          const e = line - (out * t) / 2;
          const [f, g] = [Math.max(from, a + T), Math.min(to, z - T)];
          if (g - f < 0.02) return;
          if (alongX) b.box(k[0], (f + g) / 2, y, e, g - f, h, t, { tint: k[1], r: 0.006 });
          else b.box(k[0], e, y, (f + g) / 2, t, h, g - f, { tint: k[1], r: 0.006 });
        };
        if (r.base && y0 === 0) trim(r.baseH || 0.14, 0, 0.022, r.base);
        if (r.crown && y1 === r.h) trim(0.12, r.h - 0.12, 0.05, r.crown);
      };
      let from = a;
      for (const q of holes) {
        piece(from, q.at - q.w / 2, 0, r.h);
        piece(q.at - q.w / 2, q.at + q.w / 2, q.h, r.h);
        from = q.at + q.w / 2;
      }
      piece(from, z, 0, r.h);
    }
  }
  for (const q of doors) {
    const [w, h] = [q.w || 1.5, q.h || 2.3];
    b.at(q.x, 0, q.z, q.axis === 'z' ? 0 : PI / 2, () => {
      const f = q.floor || ['wood', '#4a2e1a'];
      b.box(f[0], 0, -0.3, 0, w, 0.3, T * 2 + 0.02, { tint: f[1], r: 0 });
      b.solid(0, -0.5, 0, w, 0.5, T * 4, { mat: f[0], tint: f[1] });
      const k = q.frame;
      if (!k) return;
      for (const s of [-1, 1]) b.box(k[0], s * (w / 2 - 0.03), 0, 0, 0.09, h, T * 2 + 0.08, { tint: k[1] });
      b.box(k[0], 0, h - 0.06, 0, w + 0.03, 0.1, T * 2 + 0.08, { tint: k[1] });
      for (const s of [-1, 1]) {
        for (const e of [-1, 1])
          b.box(k[0], s * (w / 2 + 0.05), 0, e * (T + 0.02), 0.13, h + 0.1, 0.04, { tint: k[1] });
        b.box(k[0], 0, h + 0.04, s * (T + 0.02), w + 0.34, 0.14, 0.05, { tint: k[1] });
      }
    });
  }
  b.cast = true;
}

/** Puts something against a wall of a room: side n/s/w/e, t = place along it, off = distance from it. */
function against(b, r, side, t, off, fn, y = 0) {
  if (side === 'n') b.at(t, y, r.z0 + off, 0, fn);
  else if (side === 's') b.at(t, y, r.z1 - off, PI, fn);
  else if (side === 'w') b.at(r.x0 + off, y, t, PI / 2, fn);
  else b.at(r.x1 - off, y, t, -PI / 2, fn);
}

const done = (b, id, lo, hi, more) => ({ id, ...b.finish(), lo, hi, ...more });

/* ---------- Hide-and-Seek Manor ---------- */
function mansion(seed) {
  const b = new Builder(seed);
  const oak = ['wood', '#6b3f22'];
  const white = ['paint', '#e6dfd0'];
  const hall = {
    x0: 10,
    z0: 6,
    x1: 24,
    z1: 20,
    h: 6.4,
    floor: ['parquet', '#a8713f'],
    wall: ['panel', '#8a5230'],
    ceil: ['plaster', '#d9cdb4'],
    base: oak,
    crown: oak,
  };
  const gallery = {
    x0: 10,
    z0: 0,
    x1: 24,
    z1: 5.7,
    h: 4,
    floor: ['marble', '#e8e0d0'],
    wall: ['damask', '#8f2f2c'],
    ceil: ['plaster', '#e8e0cf'],
    base: oak,
    crown: ['paint', '#d8b868'],
  };
  const corridor = {
    x0: 0,
    z0: 11,
    x1: 9.7,
    z1: 15,
    h: 3.5,
    floor: ['checker', '#ffffff'],
    wall: ['damask', '#3f7a54'],
    ceil: ['plaster', '#e6e0cc'],
    base: oak,
    crown: oak,
  };
  const laundry = {
    x0: 0,
    z0: 0,
    x1: 9.7,
    z1: 10.7,
    h: 3.3,
    floor: ['tiles', '#d8cbb8'],
    wall: ['plaster', '#b8332c'],
    ceil: ['plaster', '#e8dccb'],
    base: white,
    crown: white,
  };
  const bedroom = {
    x0: 0,
    z0: 15.3,
    x1: 9.7,
    z1: 26,
    h: 3.3,
    floor: ['planks', '#a87546'],
    wall: ['stripe', '#6f9cc4'],
    ceil: ['plaster', '#eae6da'],
    base: white,
    crown: white,
  };
  const attic = {
    x0: 10,
    z0: 20.3,
    x1: 24,
    z1: 26,
    h: 3.3,
    floor: ['planks', '#7d5a3a'],
    wall: ['brick', '#ffffff'],
    ceil: ['planks', '#6a4a30'],
  };
  const library = {
    x0: 24.3,
    z0: 0,
    x1: 34,
    z1: 12.7,
    h: 4,
    floor: ['carpet', '#5a2a2c'],
    wall: ['panel', '#6b4026'],
    ceil: ['plaster', '#d6c8ac'],
    base: oak,
    crown: oak,
  };
  const kitchen = {
    x0: 24.3,
    z0: 13,
    x1: 34,
    z1: 26,
    h: 3.3,
    floor: ['checker', '#e8dcc8'],
    wall: ['tiles', '#e6d9b0'],
    ceil: ['plaster', '#eee8da'],
    base: white,
    crown: white,
  };
  const D = (x, z, axis, w = 1.6) => ({ x, z, axis, w, h: 2.35, frame: oak });
  shell(
    b,
    [hall, gallery, corridor, laundry, bedroom, attic, library, kitchen],
    [
      D(17, 5.85, 'z', 2.4),
      D(9.85, 13, 'x', 2),
      D(24.15, 7.3, 'x'),
      D(24.15, 17.4, 'x'),
      D(14, 20.15, 'z'),
      D(3, 10.85, 'z'),
      D(9.85, 3, 'x'),
      D(6.4, 15.15, 'z'),
      D(9.85, 23, 'x'),
      D(24.15, 23, 'x'),
      D(24.15, 3, 'x'),
      D(31, 12.85, 'z'),
    ],
  );

  /* the party hall */
  b.cast = false;
  b.block('wood', 17, 2.8, 7.3, 14, 0.2, 2.6, { tint: '#6b3f22' });
  b.box('planks', 17, 3, 7.3, 14, 0.012, 2.6, { tint: '#9a6a40', r: 0, world: true });
  b.cast = true;
  b.at(22.75, 0, 13.1, 0, () => F.stairs(b, { w: 2.2, n: 15 }));
  b.at(15.8, 3.01, 8.5, 0, () => F.railing(b, { w: 11.4 }));
  for (const x of [10.4, 13.6, 20.6]) {
    b.box('wood', x, 0, 8.45, 0.3, 0.3, 0.3, { tint: '#5a3018' });
    b.lathe(
      'wood',
      x,
      0.3,
      8.45,
      [
        [0.13, 0],
        [0.11, 0.08],
        [0.1, 2.2],
        [0.13, 2.3],
        [0.17, 2.5],
      ],
      { tint: '#6b3f22' },
    );
    b.solid(x, 0, 8.45, 0.28, 2.8, 0.28, { mat: 'wood', tint: '#6b3f22' });
  }
  for (const [x, z] of [
    [14, 14.5],
    [20, 16.5],
  ])
    b.at(x, 6.4, z, 0.3, () => b.at(0, -1.5, 0, 0, () => F.chandelier(b, { drop: 1.5, power: 19, r: 0.75 })));
  for (const x of [11.5, 16, 20])
    b.at(x, 2.55, 7.1, 0, () =>
      b
        .ball('bulb', 0, 0, 0, 0.12, 0.09, 0.12, { tint: '#ffe0a8' })
        .lamp(0, -0.3, 0, { power: 2.4, range: 6 }),
    );
  for (const x of [12, 18]) b.at(x, 4.75, 6, 0, () => F.wallLamp(b, { power: 4.4 }));
  const rugAt = b.pick([8, 9]);
  b.at(16.5, 0, 14, 0, () => F.rug(b, rugAt, 6.5, 6.5));
  const partyTables = shuffle(
    [
      [13, 11.2],
      [12.4, 16.6],
      [17, 11.6],
      [16.6, 17.4],
      [20.4, 14.6],
    ],
    b.rnd,
  );
  const cloth = b.pick(['#efe7d6', '#d9c7e0', '#c8d8e6', '#e8c8bc']);
  const over = b.pick(['#c8322b', '#2b62a8', '#2f7d4f']);
  partyTables.slice(0, 4).forEach(([x, z], i) =>
    b.at(x, 0, z, b.range(0, 6), () => {
      F.clothTable(b, { cloth, top: over });
      for (let k = 0; k < 4; k++)
        if (b.chance(0.85))
          b.at(
            Math.cos(k * 1.57) * 1.12,
            0,
            Math.sin(k * 1.57) * 1.12,
            -k * 1.57 - PI / 2 + b.range(-0.3, 0.3),
            () => F.chair(b, { seat: over, wood: '#5a3018' }),
          );
      if (i % 2) b.at(0, 0.78, 0, 0, () => F.vase(b, { h: 0.34, color: over }));
      else {
        b.cyl('paint', 0, 0.78, 0, 0.17, 0.12, { tint: '#f6ece0', seg: 24 });
        b.cyl('paint', 0, 0.9, 0, 0.12, 0.1, { tint: '#e8a0a8', seg: 24 });
        for (let k = 0; k < 5; k++)
          b.cyl('bulb', Math.cos(k * 1.26) * 0.08, 1, Math.sin(k * 1.26) * 0.08, 0.007, 0.06, {
            tint: '#ffd890',
            seg: 6,
          });
      }
      for (let k = 0; k < 4; k++)
        b.cyl('gloss', Math.cos(k * 1.57 + 0.5) * 0.5, 0.782, Math.sin(k * 1.57 + 0.5) * 0.5, 0.1, 0.012, {
          tint: '#f4f1ea',
          seg: 20,
        });
    }),
  );
  const [px, pz] = partyTables[4];
  b.at(11.6, 0, 9.9, 0, () => F.plant(b));
  if (Math.hypot(px - 13, pz - 11.2) < 0.1) b.at(12.6, 0, 11, PI / 2, () => F.piano(b));
  else
    b.at(px, 0, pz, b.pick([0, PI / 2, PI]), () =>
      F.piano(b, { color: b.pick(['#141012', '#3a1c12', '#f0ece2']) }),
    );
  against(b, hall, 'w', 17.6, 0.02, () => F.fireplace(b));
  against(b, hall, 'w', 17.6, 0.01, () =>
    F.frame(b, b.pick(PIC.paintings), 1.3, 1.3, { y: 2.5, wood: '#c0943c' }),
  );
  against(b, hall, 's', 18, 0.45, () => F.sofa(b, { color: '#7a2a2c' }));
  against(b, hall, 's', 21.6, 0.3, () => F.cabinet(b, { w: 1.3 }));
  against(b, hall, 's', 11.4, 0.22, () => F.grandClock(b));
  against(b, hall, 'e', 14.6, 0.32, () => F.bookshelf(b, { w: 1.8 }));
  against(b, hall, 'e', 19.2, 0.4, () => F.plant(b, { h: 1.6 }));
  for (const [x, n] of [
    [16.4, 0],
    [19, 1],
    [22.4, 2],
  ])
    against(b, hall, 's', x, 0, () =>
      F.frame(b, PIC.paintings[(n * 3 + Math.floor(b.rnd() * 3)) % 8], 0.95, 0.95, {
        y: 2.6,
        wood: '#c0943c',
      }),
    );
  against(b, hall, 'w', 10.2, 0, () => F.frame(b, b.pick(PIC.paintings), 0.9, 0.9, { y: 1.8 }));
  for (const [x, z, r] of [
    [10.8, 15.4, 0],
    [19, 19.2, 1],
    [23.4, 16, 2],
  ])
    b.at(x, 0, z, r, () => F.balloons(b, { n: 4 + r }));
  F.bunting(b, [10.1, 4.5, 9], [23.9, 4.5, 14]);
  F.bunting(b, [10.1, 4.5, 19.5], [23.9, 4.4, 14]);
  F.bunting(b, [10.1, 4.6, 14], [18, 4.6, 19.9]);
  // up on the balcony
  b.at(12, 3.01, 7, 0, () => F.sofa(b, { color: '#2f5b43', w: 1.9 }));
  b.at(14.3, 3.01, 6.5, 0, () => F.bookshelf(b, { w: 2, h: 2.1 }));
  b.at(16.6, 3.01, 6.45, 0, () => F.trunk(b));
  b.at(18.6, 3.01, 6.9, 0.4, () => F.armchair(b, { color: '#7a2f2a' }));
  b.at(20, 3.01, 6.6, 0, () => F.plant(b));
  b.at(10.7, 3.01, 8, 0, () => F.vase(b, { h: 0.9 }));

  /* the red gallery */
  b.at(17, 0, 2.85, 0, () => {
    b.box('carpet', 0, 0, 0, 13.4, 0.015, 1.7, { tint: '#8a2226', r: 0.004 });
    for (const s of [-1, 1])
      b.box('carpet', 0, 0.013, s * 0.75, 13.4, 0.006, 0.06, { tint: '#d8b050', r: 0 });
  });
  for (const x of [12.5, 17, 21.5])
    b.at(x, 4, 2.85, 0, () =>
      b.at(0, -0.9, 0, 0, () => F.chandelier(b, { drop: 0.9, power: 9.5, r: 0.5, arms: 6 })),
    );
  shuffle([11.3, 13.4, 15.2, 18.8, 20.6, 22.7], b.rnd).forEach((x, i) => {
    if (i < 4)
      against(b, gallery, 'n', x, 0.42, () => {
        F.pedestal(b, { h: 0.8 });
        b.at(0, 0.8, 0, 0, () =>
          i % 2
            ? F.vase(b, { h: 0.55, color: b.pick(['#2c5f8a', '#7a2a2a', '#2f6a4a']) })
            : b.at(0, 0, 0, 0, () => bust(b)),
        );
      });
    else against(b, gallery, 'n', x, 0.3, () => F.bench(b, { seat: '#7a1f24' }));
  });
  for (let i = 0; i < 5; i++)
    against(b, gallery, 'n', 11.9 + i * 2.55, 0, () =>
      F.frame(b, PIC.paintings[(i + seed) % 8], 1, 1.15, { y: 2.3, wood: '#c0943c' }),
    );
  against(b, gallery, 's', 12.4, 0.75, () => F.horse(b, { s: 0.9 }));
  against(b, gallery, 's', 21.8, 0.32, () => F.bench(b, { w: 2, seat: '#7a1f24' }));
  for (const x of [11, 14.6, 19.4, 23]) against(b, gallery, 's', x, 0, () => F.wallLamp(b), 1.7);

  /* the green corridor */
  for (const x of [1.4, 4.7, 8]) {
    against(b, corridor, 'n', x, 0, () => F.wallLamp(b, { power: 3.2 }), 1.75);
    if (x !== 4.7) against(b, corridor, 's', x, 0, () => F.wallLamp(b, { power: 3.2 }), 1.75);
  }
  const cs = shuffle([0, 1, 2, 3], b.rnd);
  const cw = [
    () => F.bench(b, { seat: '#2f5b43' }),
    () => {
      F.pedestal(b, { h: 0.75 });
      b.at(0, 0.75, 0, 0, () => F.vase(b, { h: 0.7 }));
    },
    () => F.dresser(b, { w: 1.1, wood: '#5a3018' }),
    () => F.plant(b, { h: 1.5 }),
  ];
  [
    ['n', 5.2],
    ['n', 7],
    ['s', 1.2],
    ['s', 3.6],
  ].forEach(([side, x], i) => against(b, corridor, side, x, 0.34, cw[cs[i]]));
  for (const [side, x, n] of [
    ['n', 5.6, 12],
    ['n', 7.2, 3],
    ['s', 2.6, 6],
    ['s', 4.4, 0],
    ['s', 8.8, 4],
  ])
    against(b, corridor, side, x, 0, () => F.frame(b, n, 0.75, 0.75, { y: 1.9 }));
  against(b, corridor, 'w', 13, 0.24, () => F.grandClock(b));
  against(b, corridor, 'w', 11.8, 0.4, () => F.plant(b));

  /* the red laundry */
  for (const [x, z] of [
    [2.6, 3],
    [7, 3],
    [2.6, 7.6],
    [7, 7.6],
  ])
    b.at(x, 3.3, z, 0, () => F.tubePanel(b, { w: 1.2, d: 0.35, power: 8 }));
  for (let i = 0; i < 4; i++)
    against(b, laundry, 'w', 1.1 + i * 0.72, 0.36, () =>
      F.washer(b, { color: b.pick(['#eceae4', '#e4e0d4']) }),
    );
  against(b, laundry, 'w', 4.6, 0.36, () => F.counter(b, { w: 1.3, color: '#e4ddcc', sink: true }));
  const towelColors = shuffle(
    ['#c8322b', '#e8e2d2', '#b84a3a', '#e0a021', '#7a1f24', '#2b62a8'],
    b.rnd,
  ).slice(0, 4);
  against(b, laundry, 'n', 5, 0.24, () => F.towelShelf(b, { w: 2.2, colors: towelColors }));
  against(b, laundry, 'n', 7.4, 0.24, () => F.towelShelf(b, { w: 2.2, colors: towelColors }));
  against(b, laundry, 'e', 6, 0.24, () => F.towelShelf(b, { w: 2.4, colors: towelColors }));
  against(b, laundry, 'e', 8.8, 0.3, () => F.cabinet(b, { w: 1.4, d: 0.5, wood: '#c9b48c' }));
  b.at(4.6, 0, 4.6, 0, () => F.clothesLine(b, { w: 4.6, colors: BRIGHT }));
  b.at(4.6, 0, 6.6, 0.12, () => F.clothesLine(b, { w: 4.8, colors: BRIGHT }));
  b.at(4.6, 0, 8.6, -0.08, () => F.clothesLine(b, { w: 4.4, colors: towelColors }));
  for (let i = 0; i < 5; i++)
    b.at(b.range(1, 8.4), 0, b.range(5.6, 9.6), b.range(0, 6), () => F.basket(b, { r: b.range(0.22, 0.32) }));
  for (let i = 0; i < 3; i++)
    b.at(b.range(2, 8), 0, b.range(5, 9.4), b.range(0, 6), () =>
      F.towels(b, { n: 5, w: 0.5, d: 0.4, colors: towelColors }),
    );
  against(b, laundry, 's', 7.6, 0.4, () => F.table(b, { w: 2, d: 0.7, wood: '#c9b48c' }));
  against(b, laundry, 's', 7.6, 0.4, () =>
    b.at(0, 0.74, 0, 0, () => {
      for (const x of [-0.7, -0.2, 0.35, 0.75])
        b.at(x, 0, 0, 0, () => F.towels(b, { n: 4, colors: towelColors }));
    }),
  );

  b.at(8.2, 0, 4.4, PI / 2, () => {
    F.table(b, { w: 1.7, d: 0.8, h: 0.86, wood: '#e6dfd0' });
    b.at(-0.5, 0.86, 0, 0.1, () => F.towels(b, { n: 5, colors: towelColors }));
    b.at(0.2, 0.86, 0.05, -0.1, () => F.towels(b, { n: 3, colors: towelColors }));
  });
  against(b, laundry, 'w', 7.4, 0.24, () => F.towelShelf(b, { w: 2, colors: towelColors }));
  against(b, laundry, 'w', 9.6, 0.3, () => F.cabinet(b, { w: 1.2, d: 0.5, wood: '#c9b48c', h: 1.7 }));
  for (const [x, z] of [
    [6.2, 5.4],
    [3.4, 7.6],
    [6.8, 9.4],
  ])
    b.at(x, 0, z, b.range(0, 6), () => {
      // a heap of washing
      const c = shuffle(BRIGHT, b.rnd);
      for (let i = 0; i < 6; i++)
        b.ball(
          'fabric',
          Math.cos(i * 1.05) * 0.28,
          0.08 + (i % 3) * 0.05,
          Math.sin(i * 1.05) * 0.28,
          0.3,
          0.13,
          0.25,
          { tint: c[i % 5], seg: 12 },
        );
      b.ball('fabric', 0, 0.24, 0, 0.34, 0.16, 0.3, { tint: c[5], seg: 12 });
    });

  /* the blue bedroom */
  b.at(4.9, 3.3, 20.6, 0, () =>
    b.at(0, -0.75, 0, 0, () => F.chandelier(b, { drop: 0.75, power: 11, r: 0.45, arms: 5 })),
  );
  const flip = b.chance(0.5);
  against(b, bedroom, flip ? 'w' : 's', flip ? 21 : 3, 1.18, () =>
    F.bed(b, { w: 1.7, sheet: b.pick(['#3f6f9f', '#c8d8e6', '#2f4f7a', '#d9b04a']) }),
  );
  against(b, bedroom, flip ? 's' : 'w', flip ? 3 : 20, 0.32, () =>
    F.cabinet(b, { w: 1.6, h: 2.1, wood: b.pick(WOODS) }),
  );
  against(b, bedroom, flip ? 'w' : 'w', flip ? 18.2 : 23.8, 0.28, () =>
    F.dresser(b, { wood: b.pick(WOODS) }),
  );
  against(b, bedroom, 'e', 18.4, 0.4, () => F.desk(b, { wood: b.pick(WOODS) }));
  against(b, bedroom, 'e', 18.4, 1, () => F.chair(b, { seat: '#3f6f9f' }));
  against(b, bedroom, 'e', 20.6, 0.2, () => F.bookshelf(b, { w: 1.6, h: 1.9 }));
  against(b, bedroom, 's', 6.4, 0, () => F.windowFrame(b));
  against(b, bedroom, 's', 6.4, 0, () => F.curtain(b, { w: 2.1, color: '#4f7fae' }));
  against(b, bedroom, 'n', 2, 0, () => F.windowFrame(b));
  against(b, bedroom, 'n', 2, 0, () => F.curtain(b, { w: 2.1, color: '#4f7fae' }));
  b.at(5.4, 0, 21, 0, () => F.rug(b, 10, 3, 3));
  b.at(5.6, 0, 20.4, 0, () => F.toyBlocks(b));
  b.at(7.6, 0, 24.6, PI + 0.5, () => F.teddy(b, { s: b.pick([1.3, 1.8]) }));
  b.at(8.7, 0, 25.2, 0, () => F.floorLamp(b));
  against(b, bedroom, 'n', 8.6, 0.6, () => F.armchair(b, { color: '#5a86b0' }));
  for (const [side, t, n] of [
    ['w', 16.6, 5],
    ['e', 24.8, 1],
    ['n', 4.2, 7],
    ['s', 1.1, 34],
  ])
    against(b, bedroom, side, t, 0, () => F.frame(b, n, 0.8, 0.8, { wood: '#e8e0d0', mat: 'paint' }));

  b.at(4.6, 0, 18, 0.5, () => {
    // a play tent
    const c = b.pick(['#c8322b', '#e0a021', '#2f7d4f']);
    for (let i = 0; i < 6; i++)
      b.at(0, 0, 0, (i * PI) / 3, () =>
        b.sheet(
          'fabric',
          2,
          6,
          (u, v) => [(u - 0.5) * 1.15 * (1 - v * 0.96), v * 1.7, 0.98 * (1 - v * 0.96)],
          { tint: i % 2 ? '#efe7d6' : c, two: true, size: [1.1, 1.8] },
        ),
      );
    b.solid(0, 0, 0, 1.7, 0.6, 0, { cyl: true, mat: 'fabric', tint: c });
    b.solid(0, 0.6, 0, 1, 0.6, 0, { cyl: true, mat: 'fabric', tint: c });
  });
  against(b, bedroom, 'e', 25.2, 0.3, () => F.dresser(b, { w: 1, h: 0.7, wood: '#e8e2d2' }));
  against(b, bedroom, 's', 8.4, 0.22, () => F.towelShelf(b, { w: 1.5, h: 1.5, wood: '#e8e2d2' }));
  b.at(2.4, 0, 17.4, 0.3, () => F.teddy(b, { s: 1, color: '#d8c8b0' }));
  b.at(7.4, 0, 22.6, 0.8, () => F.trunk(b, { wood: '#3f6f9f' }));
  for (let i = 0; i < 4; i++)
    b.at(b.range(3.4, 8), 0, b.range(21.8, 24.4), b.range(0, 6), () =>
      i % 2 ? F.toyBlocks(b) : F.cardbox(b),
    );

  /* the brick attic */
  for (const x of [12.2, 15.8, 19.4, 23]) b.box('wood', x, 3.02, 23.15, 0.2, 0.28, 5.7, { tint: '#4a2e1a' });
  for (const x of [13.9, 20.8]) b.at(x, 3.28, 23, 0, () => F.cageLamp(b, { power: 11, range: 9 }));
  b.at(b.pick([17, 18.4]), 0, 23.6, b.pick([PI / 2, -PI / 2, 0.6]), () => F.horse(b));
  const pile = (x, z) =>
    b.at(x, 0, z, b.range(-0.2, 0.2), () => {
      F.crate(b, { s: 0.85, label: b.chance(0.5), wood: b.pick(WOODS) });
      b.at(0.86, 0, 0.05, 0.1, () => F.crate(b, { s: 0.7, wood: b.pick(WOODS) }));
      if (b.chance(0.7)) b.at(0.1, 0.85, 0, 0.3, () => F.crate(b, { s: 0.6, wood: b.pick(WOODS) }));
    });
  pile(11, 25.2);
  pile(21.8, 21.2);
  pile(20.4, 25.3);
  against(b, attic, 's', 13.4, 0.32, () => F.trunk(b));
  against(b, attic, 's', 14.7, 0.32, () => F.trunk(b, { wood: '#4a3a2c', w: 1.1 }));
  against(b, attic, 'n', 11, 0.5, () => F.sofa(b, { color: '#8a7a5a', w: 1.7 }));
  against(b, attic, 'n', 16.6, 0.2, () => F.bookshelf(b, { w: 1.7, h: 2, fill: 0.6 }));
  against(b, attic, 'n', 18.8, 0.3, () => F.cabinet(b, { w: 1.2, h: 1.7 }));
  against(b, attic, 's', 17, 0.1, () => F.ladder(b, { h: 2.6, lean: -0.22 }));
  against(b, attic, 'e', 25.2, 0.3, () => F.dresser(b, { wood: '#6b4226' }));
  for (let i = 0; i < 6; i++)
    b.at(b.range(14.6, 23), 0, b.range(21.6, 25), b.range(0, 3), () =>
      F.cardbox(b, { w: b.range(0.35, 0.6), h: b.range(0.25, 0.5) }),
    );
  b.at(15.4, 0.6, 26 - 0.12, PI, () => F.frame(b, 2, 0.9, 0.9, { y: 0.55 }));

  /* the library */
  for (const [x, z] of [
    [27, 3.4],
    [31.4, 3.4],
    [29.2, 9.4],
  ])
    b.at(x, 4, z, 0, () =>
      b.at(0, -0.85, 0, 0, () => F.chandelier(b, { drop: 0.85, power: 10, r: 0.48, arms: 6 })),
    );
  for (let i = 0; i < 4; i++)
    against(b, library, 'n', 25.6 + i * 2.1, 0.19, () => F.bookshelf(b, { w: 2, h: 2.7 }));
  for (const z of [2, 4.1, 8.9, 11])
    against(b, library, 'e', z, 0.19, () => F.bookshelf(b, { w: 2, h: 2.7 }));
  const rowsZ = b.pick([
    [5.2, 7.4],
    [4.8, 7.8],
  ]);
  for (const z of rowsZ)
    for (const s of [0, PI])
      b.at(29.8, 0, z + (s ? -0.18 : 0.18), s, () => F.bookshelf(b, { w: 2.6, h: 2.1 }));
  against(b, library, 'e', 6.5, 1.4, () => F.ladder(b, { h: 2.6, lean: 0, solid: false }));
  b.at(27.2, 0, 10.4, 0, () => F.rug(b, 8, 3.4, 3.4));
  b.at(27.2, 0, 10.2, PI, () => F.desk(b, { w: 1.7, wood: '#5a3018' }));
  b.at(27.2, 0, 11.2, PI, () => F.armchair(b, { color: '#5a2a22' }));
  b.at(25.3, 0, 11.7, 0, () => F.globe(b));
  b.at(27.6, 0.75, 10.1, 0.4, () =>
    F.towels(b, { n: 3, w: 0.2, d: 0.28, colors: ['#7c2320', '#23405f', '#2e5a3a'] }),
  );
  against(b, library, 'w', 5.6, 0.45, () => F.sofa(b, { color: '#3a5a48', w: 1.8 }));
  against(b, library, 'w', 9.4, 0.4, () => F.floorLamp(b, { power: 3.5 }));
  against(b, library, 's', 33, 0.4, () => F.plant(b, { h: 1.7 }));
  against(b, library, 's', 26.4, 0, () => F.frame(b, 5, 1.2, 1, { y: 2.2 }));

  /* the kitchen */
  for (const [x, z] of [
    [27, 16.4],
    [31.4, 16.4],
    [27, 22.4],
    [31.4, 22.4],
  ])
    b.at(x, 3.3, z, 0, () => F.tubePanel(b, { w: 1.2, d: 0.6, power: 7, color: '#fff0d0' }));
  const kc = b.pick(['#5f8a78', '#e4ddcc', '#8fa8b8', '#c98a3c']);
  against(b, kitchen, 'e', 15.2, 0.34, () => F.counter(b, { w: 2, color: kc, sink: true }));
  against(b, kitchen, 'e', 16.65, 0.34, () => F.stove(b));
  against(b, kitchen, 'e', 18.05, 0.34, () => F.counter(b, { w: 2, color: kc }));
  against(b, kitchen, 'e', 19.6, 0.4, () =>
    F.fridge(b, { color: b.pick(['#c9302c', '#e8e4d8', '#2f6f86']) }),
  );
  against(b, kitchen, 'e', 16.6, 0, () => F.pans(b, { w: 2 }), 1.95);
  against(b, kitchen, 'e', 22, 0.26, () => F.rack(b, { w: 2.2 }));
  against(b, kitchen, 'e', 24.5, 0.26, () => F.rack(b, { w: 2.2, h: 2.2 }));
  against(b, kitchen, 's', 26, 0.26, () => F.rack(b, { w: 2.2 }));
  against(b, kitchen, 's', 28.5, 0.34, () => F.counter(b, { w: 2.2, color: kc }));
  against(b, kitchen, 'w', 14.6, 0.26, () => F.rack(b, { w: 2, mat: 'wood', color: '#9a6a3c' }));
  against(b, kitchen, 'w', 20, 0.3, () => F.cabinet(b, { w: 1.6, wood: kc }));
  b.at(29.2, 0, 21, b.pick([0, PI / 2]), () => {
    F.table(b, { w: 2.2, d: 1, wood: '#a87546' });
    for (const [x, z, r] of [
      [-0.6, 0.8, PI],
      [0.6, 0.8, PI],
      [-0.6, -0.8, 0],
      [0.6, -0.8, 0],
    ])
      b.at(x, 0, z, r, () => F.chair(b, { wood: '#a87546', seat: '#c9b48c' }));
    for (let i = 0; i < 5; i++)
      b.ball('paint', -0.7 + i * 0.17, 0.79, 0.05 * (i % 2), 0.055, undefined, undefined, {
        tint: b.pick(['#c8322b', '#e0a021', '#7a9a38']),
        seg: 12,
      });
  });
  for (let i = 0; i < 3; i++)
    b.at(30.4 + i * 0.4, 0, 25.6, 0, () =>
      F.gasBottle(b, { color: b.pick(['#c8322b', '#2b62a8', '#e0a021', '#8a8d90']) }),
    );
  for (let i = 0; i < 3; i++)
    b.at(b.range(26, 28), 0, b.range(16.5, 18.6), b.range(0, 3), () =>
      i ? F.vegCrate(b, { kind: i }) : F.basket(b),
    );
  b.at(28.8, 0, 17.6, 0, () => {
    F.counter(b, { w: 2.6, color: kc, d: 0.9, top: '#e8e2d4' });
    b.at(-0.8, 0.905, 0, 0.2, () => F.vegCrate(b, { kind: 0 }));
    b.at(0.4, 0.905, 0.1, 0, () => F.vase(b, { h: 0.32, color: '#e0a021' }));
  });
  against(b, kitchen, 'w', 25.2, 0.4, () => F.crate(b, { s: 0.75 }));
  against(b, kitchen, 'w', 21.6, 0.34, () => F.counter(b, { w: 1.3, color: kc }));
  against(b, kitchen, 's', 33, 0.4, () => F.barrel(b, { color: '#8a5a34', mat: 'wood' }));
  against(b, kitchen, 'n', 33.2, 0.4, () => F.plant(b));
  b.at(26.2, 0, 23.6, 0.3, () => F.vegCrate(b, { kind: 3 }));
  b.at(26.2, 0.37, 23.6, 0.35, () => F.vegCrate(b, { kind: 2 }));
  against(b, kitchen, 'n', 27.4, 0, () => F.poster(b, 13, 0.9, 0.9));
  against(b, kitchen, 'n', 28.8, 0, () => F.poster(b, 35, 0.6, 0.6));

  return done(b, 'mansion', [-0.5, -0.5, -0.5], [34.5, 7, 26.5], {
    hide: [17, 0, 14],
    hunt: [17, 0, 3],
    ambient: [0.05, 0.045, 0.04],
  });
}

function bust(b) {
  b.lathe(
    'marble',
    0,
    0,
    0,
    [
      [0, 0],
      [0.12, 0],
      [0.12, 0.05],
      [0.06, 0.09],
      [0.06, 0.13],
      [0.17, 0.24],
      [0.17, 0.3],
      [0.07, 0.36],
      [0.065, 0.42],
    ],
    { tint: '#efe9dc', seg: 20 },
  );
  b.ball('marble', 0, 0.52, 0, 0.105, 0.135, 0.12, { tint: '#efe9dc' });
}

/** Is something already standing (almost) here? */
const crowded = (b, x, z, m = 0.75) =>
  b.solids.some(
    (q) =>
      q.c[1] - q.h[1] < 1.2 &&
      q.c[1] + q.h[1] > 0.05 &&
      gap({ ...q, cos: Math.cos(q.yaw), sin: Math.sin(q.yaw) }, x, z) < m,
  );

const DRUMS = ['#2f5f8f', '#a5562a', '#3f6a4a', '#8a8d90', '#b0902a'];
const LOOSE = [
  (b) => F.crate(b, { s: b.range(0.6, 0.95), label: b.chance(0.4) }),
  (b) => {
    F.crate(b, { s: 0.9 });
    b.at(0.05, 0.9, 0, 0.3, () => F.crate(b, { s: 0.6 }));
  },
  (b) => F.barrel(b, { color: b.pick(DRUMS), mat: b.chance(0.4) ? 'rust' : 'enamel', hazard: b.chance(0.3) }),
  (b) => F.barrel(b, { color: b.pick(DRUMS), lying: true }),
  (b) => F.sandbags(b, { w: b.range(1.2, 2), rows: b.pick([2, 3, 4]) }),
  (b) =>
    F.spool(b, { r: b.range(0.4, 0.6), up: b.chance(0.6), cable: b.pick(['#1f2326', '#a5382c', '#c98a1e']) }),
  (b) => F.cone(b),
  (b) => F.gasBottle(b, { color: b.pick(DRUMS) }),
  (b) => {
    F.pallet(b);
    b.at(0, 0.112, 0, 0.1, () => F.cardbox(b, { w: 0.8, h: 0.5, d: 0.7 }));
  },
];

/* ---------- Old Sewer ---------- */
function sewer(seed) {
  const b = new Builder(seed);
  const brick = ['brick', '#f0dccb'];
  const dark = ['brick', '#cbbdb2'];
  const stone = ['stone', '#a39a8c'];
  const R = (x0, z0, x1, z1, h, more = {}) => ({
    x0,
    z0,
    x1,
    z1,
    h,
    floor: stone,
    wall: brick,
    ceil: ['brick', '#a89a8e'],
    ...more,
  });
  const canalW = R(0, 0, 7.7, 26, 3.6, { wall: dark });
  const mid = R(8, 0, 19.7, 12.7, 4.2);
  const store = R(8, 13, 19.7, 26, 3.4, { wall: ['concrete', '#a8a294'] });
  const pump = R(20, 0, 34, 9.7, 4.4, { wall: ['concrete', '#9aa19a'], floor: ['concrete', '#a7a296'] });
  const tunnel = R(20, 10, 34, 15.7, 3.4);
  const depot = R(20, 16, 34, 26, 3.8, { wall: dark });
  const D = (x, z, axis, w = 2) => ({ x, z, axis, w, h: 2.4, floor: stone });
  const doors = [
    D(7.85, 5, 'x', 2.4),
    D(7.85, 20, 'x', 2.4),
    D(13, 12.85, 'z', 2.2),
    D(19.85, 4, 'x'),
    D(19.85, 12.2, 'x', 2.2),
    D(19.85, 21, 'x'),
    D(27, 9.85, 'z', 2.2),
    D(25, 15.85, 'z', 2.2),
    D(32, 15.85, 'z', 1.6),
  ];
  shell(b, [canalW, mid, store, pump, tunnel, depot], doors);
  // brick arches around the openings and ribs across the tunnels
  for (const q of doors)
    b.at(q.x, 0, q.z, q.axis === 'z' ? 0 : PI / 2, () => {
      for (const s of [-1, 1])
        for (const e of [-1, 1]) {
          b.box('stone', s * (q.w / 2 + 0.12), 0, e * 0.19, 0.28, 2.35, 0.12, { tint: '#8a8276' });
          for (let i = 0; i < 6; i++) {
            const a = ((i + 0.5) / 12) * PI;
            b.at(
              s * Math.cos(a) * (q.w / 2 + 0.12),
              2.35 + Math.sin(a) * 0.5,
              e * 0.19,
              0,
              () => b.box('stone', 0, -0.13, 0, 0.3, 0.26, 0.13, { tint: i % 2 ? '#8a8276' : '#9a9184' }),
              [0, s * (PI / 2 - a) * -0.6],
            );
          }
        }
    });
  const rib = (r, along, t) => {
    const [w, c] = along === 'z' ? [r.x1 - r.x0, (r.x0 + r.x1) / 2] : [r.z1 - r.z0, (r.z0 + r.z1) / 2];
    b.at(along === 'z' ? c : t, 0, along === 'z' ? t : c, along === 'z' ? 0 : PI / 2, () => {
      for (const s of [-1, 1])
        b.block('stone', s * (w / 2 - 0.17), 0, 0, 0.34, r.h - 0.5, 0.5, { tint: '#8d867a' });
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * PI;
        const p = [-Math.cos(a) * (w / 2 - 0.17), r.h - 0.62 + Math.sin(a) * 0.46];
        b.at(
          p[0],
          p[1],
          0,
          0,
          () =>
            b.box('stone', 0, -0.17, 0, ((w - 0.3) / n) * 1.12, 0.34, 0.5, {
              tint: i % 2 ? '#8d867a' : '#7f786d',
              r: 0.02,
            }),
          [0, Math.atan2(Math.cos(a) * 0.46, Math.sin(a) * (w / 2))],
        );
      }
    });
  };
  for (const z of [2.2, 8.6, 13, 17.4, 23.6]) rib(canalW, 'z', z);
  for (const x of [22.6, 29.6]) rib(tunnel, 'x', x);

  /* the canal: a sunken look made with a raised walkway on both sides of the water */
  b.cast = false;
  b.box('water', 3.85, 0.02, 13, 3, 0.03, 26, { r: 0, world: true, tint: '#c8d8c8' });
  b.cast = true;
  for (const s of [-1, 1]) {
    for (let z = 0; z < 26; z += 2) {
      b.box('stone', 3.85 + s * 2.72, 0, z + 1, 2.42, 0.28, 1.98, {
        tint: z % 4 ? '#9a9184' : '#8f877a',
        world: true,
      });
    }
    b.solid(3.85 + s * 2.72, 0, 13, 2.42, 0.28, 26, { mat: 'stone', tint: '#9a9184' });
  }
  for (const z of [5, 13.2, 20.4]) {
    for (let i = 0; i < 5; i++)
      b.box('wood', 3.85, 0.27, z - 0.44 + i * 0.22, 3.4, 0.05, 0.2, {
        tint: b.pick(['#7a5a38', '#8a6844', '#6d4f30']),
      });
    b.solid(3.85, 0.05, z, 3.4, 0.27, 1.1, { mat: 'wood', tint: '#7a5a38' });
  }
  const L = (x, y, z, power = 8) =>
    b.at(x, y - 0.45, z, 0, () => {
      b.cyl('metal', 0, 0, 0, 0.012, 0.45, { tint: '#444444', seg: 6 });
      F.cageLamp(b, { power: power * 1.75, range: 10, color: b.pick(['#ffdca0', '#ffd8a6', '#ffe6c0']) });
    });
  for (const z of [4, 10.8, 15.4, 21]) L(3.85, 3.58, z, 8);
  for (const x of [1.5, 6.6]) b.box('stone', x, 0, 25.4, 0.8, 0.9, 0.9, { tint: '#8d867a' });
  F.pipe(
    b,
    [
      [0.35, 2.7, 0],
      [0.35, 2.7, 26],
    ],
    0.2,
  );
  F.pipe(
    b,
    [
      [0.32, 2.2, 0],
      [0.32, 2.2, 11.4],
      [0.32, 0.3, 11.4],
    ],
    0.1,
    { mat: 'enamel', tint: '#5f7f6a' },
  );
  F.pipe(
    b,
    [
      [7.4, 2.75, 7],
      [7.4, 2.75, 18],
    ],
    0.14,
    { tint: '#b8a898' },
  );
  for (const z of [1.2, 24.8]) {
    b.at(3.85, 0, z < 5 ? 0.03 : 25.97, z < 5 ? 0 : PI, () => {
      b.cyl('stone', 0, 0, 0, 0.01, 0.01, {});
      b.at(
        0,
        1.35,
        0.02,
        0,
        () =>
          b.lathe(
            'concrete',
            0,
            0,
            0,
            [
              [1, 0],
              [1.25, 0],
              [1.25, 0.25],
              [1, 0.25],
              [1, 0],
            ],
            { seg: 32, tint: '#8f887c' },
          ),
        [PI / 2, 0],
      );
      b.at(0, 1.35, 0.03, 0, () => b.cyl('paint', 0, 0, 0, 1.0, 0.02, { tint: '#0f1210', seg: 32 }), [
        PI / 2,
        0,
      ]);
      for (let i = -3; i <= 3; i++)
        b.box(
          'rust',
          i * 0.27,
          1.35 - Math.sqrt(1 - (i * 0.27) ** 2),
          0.16,
          0.045,
          2 * Math.sqrt(1 - (i * 0.27) ** 2),
          0.045,
        );
    });
  }
  const barrels = ['#2f5f8f', '#a5562a', '#3f6a4a', '#8a8d90', '#b0902a'];
  const cluster = (x, z, n) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const q = i ? 0.62 : 0;
      b.at(x + Math.cos(a) * q, 0, z + Math.sin(a) * q, b.range(0, 6), () =>
        F.barrel(b, {
          color: b.pick(barrels),
          mat: b.chance(0.35) ? 'rust' : 'enamel',
          hazard: b.chance(0.35),
        }),
      );
    }
  };
  const rise = (x, z, fn) => b.at(x, 0.28, z, b.range(-0.2, 0.2), fn);
  rise(0.7, 7, () => F.crate(b, { s: 0.7 }));
  rise(0.8, 15.4, () => F.sandbags(b, { w: 1.4 }));
  rise(6.9, 11, () => F.barrel(b, { color: b.pick(barrels) }));
  rise(6.95, 11.7, () => F.barrel(b, { color: b.pick(barrels), mat: 'rust' }));
  rise(6.9, 15, () => F.crate(b, { s: 0.8 }));
  rise(0.8, 19.2, () => F.spool(b, { r: 0.5 }));
  rise(6.9, 24.4, () => F.crate(b, { s: 0.7 }));

  /* the big brick chamber */
  for (const [x, z] of [
    [11, 3.4],
    [16.6, 3.4],
    [11, 9.2],
    [16.6, 9.2],
  ])
    L(x, 4.18, z, 9);
  for (const [x, z] of [
    [11.4, 6.3],
    [16.2, 6.3],
  ]) {
    b.block('brick', x, 0, z, 0.8, 4.2, 0.8, { tint: '#b8a89a', world: true, r: 0.02 });
    b.box('stone', x, 0, z, 0.95, 0.3, 0.95, { tint: '#8a8276' });
    b.box('stone', x, 3.8, z, 0.95, 0.4, 0.95, { tint: '#8a8276' });
  }
  F.pipe(
    b,
    [
      [8, 3.5, 1],
      [19.7, 3.5, 1],
    ],
    0.24,
  );
  F.pipe(
    b,
    [
      [8, 3.6, 1.8],
      [14, 3.6, 1.8],
      [14, 3.6, 12.7],
    ],
    0.13,
    { mat: 'enamel', tint: '#4f7a8a' },
  );
  F.pipe(
    b,
    [
      [19.35, 0.2, 9],
      [19.35, 2.8, 9],
      [19.35, 2.8, 5.2],
    ],
    0.16,
  );
  against(b, mid, 'e', 9, 0.52, () => F.valve(b), 1.2);
  cluster(9, 1.6, 4);
  cluster(18.6, 11.6, 3);
  b.at(13.6, 0, 9.8, 0.3, () => F.pallet(b));
  b.at(13.6, 0.112, 9.8, 0.3, () => F.crate(b, { s: 0.8 }));
  b.at(9.2, 0, 11.2, 0.4, () => F.spool(b, { up: b.chance(0.5) }));
  b.at(17.8, 0, 1.6, -0.2, () => F.sandbags(b, { w: 2.2, rows: 4 }));
  b.at(b.range(12.5, 15), 0, b.range(1.8, 4), b.range(0, 3), () => F.crate(b, { s: 0.9 }));
  b.at(b.range(12.8, 15), 0, 6.3, b.range(0, 3), () => F.barrel(b, { lying: true, color: b.pick(barrels) }));
  b.at(10.2, 0, 4.4, 0.4, () => F.cone(b));

  /* the store room */
  for (const [x, z] of [
    [11, 16],
    [16.6, 16],
    [11, 22.6],
    [16.6, 22.6],
  ])
    b.at(x, 3.4, z, 0, () =>
      F.tubePanel(b, { w: 1.3, d: 0.3, power: 7, color: '#eaf4e0', on: b.chance(0.85) }),
    );
  const goods = (q, x, y, room, d) => {
    if (q.chance(0.5)) {
      const w = q.range(0.25, 0.45);
      q.box('paint', x + w / 2, y, 0, w, Math.min(room, q.range(0.2, 0.36)), d * 0.8, {
        tint: q.pick(['#b98d5a', '#a87c4b', '#5f7f6a', '#8a8d90']),
        r: 0.006,
      });
      return w;
    }
    q.cyl('enamel', x + 0.11, y, 0, 0.1, 0.24, {
      tint: q.pick(['#c8322b', '#e0a021', '#2f5f8f', '#e8e2d2']),
      seg: 14,
    });
    return 0.22;
  };
  for (const [z, x] of shuffle(
    [
      [15.6, 10.6],
      [18, 10.6],
      [20.4, 14],
      [15.6, 16.4],
      [22.8, 16.4],
    ],
    b.rnd,
  ).slice(0, 4))
    b.at(x, 0, z, 0, () =>
      F.rack(b, { w: 2.4, d: 0.55, color: b.pick(['#a5562a', '#5f7f8a']), things: goods }),
    );
  against(b, store, 's', 9.6, 0.4, () => F.officeDesk(b));
  against(b, store, 's', 9.6, 1.1, () => F.officeChair(b, { color: '#5a5a4a' }));
  against(b, store, 's', 12, 0.35, () => F.filing(b));
  against(b, store, 's', 12.6, 0.35, () => F.filing(b, { n: 3 }));
  cluster(18.8, 25, 3);
  for (let i = 0; i < 5; i++)
    b.at(b.range(9, 18.6), 0, b.range(23.6, 25.2), b.range(0, 3), () =>
      F.cardbox(b, { w: b.range(0.4, 0.7), h: b.range(0.3, 0.5) }),
    );
  b.at(18.9, 0, 14, 0.5, () => F.spool(b, { r: 0.6 }));
  against(b, store, 'w', 16, 0.3, () => F.cabinet(b, { w: 1.2, wood: '#6f7f74' }));

  /* the pump room */
  for (const [x, z] of [
    [23, 3],
    [27.4, 6.6],
    [31.4, 3],
  ])
    L(x, 4.38, z, 11);
  const pumpAt = (x, z) =>
    b.at(x, 0, z, 0, () => {
      b.block('concrete', 0, 0, 0, 1.7, 0.25, 2.4, { tint: '#8f8a80' });
      b.at(0, 0.95, -0.9, 0, () => b.cyl('enamel', 0, 0, 0, 0.6, 1.7, { tint: '#3f7a5a', seg: 30 }), [
        PI / 2,
        0,
      ]);
      for (let i = 0; i < 5; i++)
        b.at(
          0,
          0.95,
          -0.7 + i * 0.3,
          0,
          () =>
            b.lathe(
              'enamel',
              0,
              0,
              0,
              [
                [0.6, 0],
                [0.66, 0],
                [0.66, 0.05],
                [0.6, 0.05],
              ],
              { tint: '#356a4e', seg: 30 },
            ),
          [PI / 2, 0],
        );
      b.solid(0, 0.25, 0, 1.24, 1.3, 1.8, { mat: 'enamel', tint: '#3f7a5a' });
      b.box('rust', 0, 0.25, -0.5, 0.9, 0.25, 0.2);
      b.box('rust', 0, 0.25, 0.5, 0.9, 0.25, 0.2);
      F.pipe(
        b,
        [
          [0, 1.5, 0],
          [0, 4.4, 0],
        ],
        0.16,
      );
      b.picture(PIC.dial, 0, 1.15, 0.84, 0.34, 0.34);
    });
  pumpAt(24.4, 5.4);
  pumpAt(b.pick([28.6, 29.4]), 3.2);
  F.pipe(
    b,
    [
      [20, 3.6, 0.5],
      [33.5, 3.6, 0.5],
      [33.5, 3.6, 9.7],
    ],
    0.26,
  );
  F.pipe(
    b,
    [
      [20, 2.9, 0.4],
      [26.5, 2.9, 0.4],
      [26.5, 0, 0.4],
    ],
    0.12,
    { mat: 'enamel', tint: '#a53a2a' },
  );
  F.pipe(
    b,
    [
      [33.6, 1, 0.4],
      [33.6, 1, 8],
    ],
    0.18,
    { mat: 'enamel', tint: '#4f7a8a' },
  );
  for (const z of [2.4, 4, 5.6])
    against(b, pump, 'e', z, 0.62, () => F.valve(b, { color: b.pick(['#b32a22', '#d8a020', '#2f5f8f']) }), 1);
  against(b, pump, 'n', 30, 0.3, () => F.cabinet(b, { w: 1.4, wood: '#6f7f74' }));
  cluster(32.4, 8.4, 3);
  cluster(21.2, 8.6, 2);
  b.at(30.8, 0, 7.6, 0.2, () => F.crate(b, { s: 0.9 }));
  b.at(21.4, 0, 1.4, 0, () => F.sandbags(b, { w: 1.7 }));

  /* the low tunnel and the depot */
  for (const x of [21.4, 26, 32.4]) L(x, 3.38, 12.8, 7);
  F.pipe(
    b,
    [
      [20, 2.9, 10.35],
      [34, 2.9, 10.35],
    ],
    0.2,
  );
  F.pipe(
    b,
    [
      [20, 2.95, 15.4],
      [34, 2.95, 15.4],
    ],
    0.14,
    { mat: 'enamel', tint: '#7a8a4a' },
  );
  against(b, tunnel, 'e', 12.8, 0.6, () => F.sandbags(b, { w: 2.4, rows: 4 }));
  cluster(24, 14.7, 2);
  b.at(30.9, 0, 11.2, 0.1, () => F.spool(b, { up: false, r: 0.5 }));
  b.at(28, 0, 14.8, 0, () => F.pallet(b));
  for (let i = 0; i < 2; i++) b.at(28, 0.112 + i * 0.112, 14.8, 0.05 * i, () => F.pallet(b));
  for (const [x, z] of [
    [23, 18.6],
    [30.6, 18.6],
    [23, 23.6],
    [30.6, 23.6],
  ])
    L(x, 3.78, z, 9);
  const spots = shuffle(
    [
      [22, 18],
      [26.8, 19],
      [31.6, 19.6],
      [22.6, 23],
      [27.4, 23.6],
      [32, 24.2],
    ],
    b.rnd,
  );
  spots.forEach(([x, z], i) =>
    b.at(x, 0, z, b.range(-0.3, 0.3), () => {
      if (i === 0) {
        for (const q of [-0.55, 0.55])
          b.at(q, 0, 0, 0, () =>
            F.spool(b, { up: true, r: 0.52, cable: b.pick(['#1f2326', '#a5382c', '#c98a1e']) }),
          );
        b.at(0, 0.6, 0, 0, () => F.spool(b, { up: true, r: 0.45, w: 0.5 }));
      } else if (i < 3) {
        F.crate(b, { s: 0.95, label: true });
        b.at(0.96, 0, 0.1, 0.1, () => F.crate(b, { s: 0.75 }));
        b.at(0.05, 0.95, 0, 0.2, () => F.crate(b, { s: 0.65 }));
      } else if (i < 5) {
        F.pallet(b);
        for (const [p, q] of [
          [-0.3, -0.25],
          [0.3, -0.25],
          [-0.3, 0.3],
          [0.32, 0.28],
        ])
          b.at(p, 0.112, q, b.range(0, 6), () =>
            F.barrel(b, { color: b.pick(barrels), mat: b.chance(0.4) ? 'rust' : 'enamel' }),
          );
      } else F.sandbags(b, { w: 2.4, rows: 4 });
    }),
  );
  against(b, depot, 's', 24.6, 0.1, () => F.ladder(b, { h: 3.2, lean: -0.16 }));
  against(b, depot, 'n', 28.6, 0.32, () => F.filing(b));
  F.pipe(
    b,
    [
      [20, 3.3, 25.6],
      [34, 3.3, 25.6],
    ],
    0.22,
  );
  for (const [x, z] of [
    [25.2, 21.2],
    [29.6, 21.4],
  ])
    b.at(x, 0, z, 0, () => F.cone(b));

  // odds and ends everywhere, so there is always something to stand next to
  const loose = (r, n) => {
    for (let i = 0; i < n; i++) {
      const [x, z] = [b.range(r.x0 + 1, r.x1 - 1), b.range(r.z0 + 1, r.z1 - 1)];
      if (crowded(b, x, z) || doors.some((q) => Math.hypot(q.x - x, q.z - z) < 1.9)) continue;
      if (Math.hypot(x - 14, z - 4.6) < 1.2 || Math.hypot(x - 14, z - 15) < 1.2) continue;
      b.at(x, 0, z, b.range(0, 6), () => b.pick(LOOSE)(b));
    }
  };
  loose(mid, 16);
  loose(store, 14);
  loose(pump, 20);
  loose(tunnel, 12);
  loose(depot, 16);

  // paint on the walls
  const g = shuffle([...PIC.graffiti], b.rnd);
  [
    [canalW, 'w', 13, 1.5, 1.8],
    [canalW, 'e', 8.2, 1.4, 1.7],
    [mid, 'n', 13, 1.7, 2],
    [mid, 'w', 9, 1.6, 1.7],
    [mid, 's', 16.4, 1.7, 1.9],
    [tunnel, 'n', 22.6, 1.5, 1.6],
    [tunnel, 's', 28.8, 1.5, 1.7],
    [depot, 'e', 19, 1.7, 2],
  ].forEach(([r, side, t, y, s], i) => against(b, r, side, t, 0, () => F.poster(b, g[i], s, s, y)));
  for (const [r, side, t, n] of [
    [store, 'n', 10.4, 12],
    [store, 'e', 17.4, 44],
    [store, 'w', 24.4, 14],
    [pump, 'n', 23.4, 44],
    [pump, 's', 30.6, 15],
    [depot, 'w', 18.4, 13],
    [depot, 's', 29.6, 12],
  ])
    against(b, r, side, t, 0, () => F.poster(b, n, 0.8, 0.8));

  return done(b, 'sewer', [-0.5, -0.5, -0.5], [34.5, 4.9, 26.5], {
    hide: [14, 0, 4.6],
    hunt: [14, 0, 15],
    ambient: [0.045, 0.045, 0.04],
  });
}

/* ---------- Yellow Rooms ---------- */
function yellow(seed) {
  const b = new Builder(seed);
  const wall = ['yellow', '#ffffff'];
  const base = ['paint', '#c9b26a'];
  const room = {
    x0: 0,
    z0: 0,
    x1: 34,
    z1: 26,
    h: 3,
    floor: ['carpet', '#b39a55'],
    wall,
    ceil: ['ceil', '#e8dfb8'],
    base,
    baseH: 0.1,
  };
  shell(b, [room], []);
  const H = 3;
  // walls standing about: [x, z, length, along]
  const put = (x, z, w, along, t = 0.24) => {
    b.cast = false;
    const [sx, sz] = along === 'x' ? [w, t] : [t, w];
    b.block('yellow', x, 0, z, sx, H, sz, { r: 0, world: true });
    b.box('paint', x, 0, z, sx + 0.03, 0.1, sz + 0.03, { tint: '#c9b26a', r: 0.005 });
    b.cast = true;
  };
  const layout = b.pick([0, 1]);
  const W = layout
    ? [
        [5, 4, 5, 'z'],
        [8, 6.5, 6, 'x'],
        [11, 3, 4, 'z'],
        [5, 11.5, 5, 'z'],
        [3.2, 16, 6.4, 'x'],
        [8.6, 14, 4, 'x'],
        [10.6, 16.6, 5.2, 'z'],
        [6.4, 21.4, 5, 'z'],
        [13.4, 21.6, 5.6, 'x'],
        [16, 5.2, 6.4, 'z'],
        [15.6, 11, 5.6, 'x'],
        [18.6, 14.2, 6.4, 'z'],
        [20.6, 3.6, 5.2, 'x'],
        [22.8, 8.6, 5, 'z'],
        [21, 20, 4.6, 'z'],
        [25.6, 11.4, 5.6, 'x'],
        [25.4, 17.6, 6, 'x'],
        [28.6, 5.4, 4.8, 'z'],
        [29.6, 21, 5, 'z'],
        [31.6, 14.6, 4.6, 'x'],
        [26, 23, 4, 'x'],
        [31.4, 8, 5, 'x'],
      ]
    : [
        [4, 5, 6, 'x'],
        [9.4, 3, 6, 'z'],
        [7, 9.4, 5, 'z'],
        [3, 13, 5, 'x'],
        [10.6, 12, 6, 'x'],
        [6, 18, 6, 'z'],
        [10.4, 20.4, 5.4, 'x'],
        [14.6, 8, 5.6, 'z'],
        [17, 4, 4.8, 'x'],
        [14.8, 16.6, 5.4, 'z'],
        [19.6, 10.4, 6, 'z'],
        [18.4, 21.6, 5, 'z'],
        [22.8, 6.4, 5.4, 'x'],
        [23.4, 14.6, 6, 'x'],
        [27, 3, 5, 'z'],
        [28.4, 10.4, 5.6, 'z'],
        [31.2, 7.4, 4.4, 'x'],
        [23.4, 20.4, 5, 'z'],
        [28.6, 18.6, 5, 'x'],
        [31, 23, 4.4, 'z'],
        [26.6, 23.4, 4, 'x'],
        [31.6, 14, 4.2, 'x'],
      ];
  for (const w of W) put(...w);
  const free = (x, z, m = 0.75) =>
    x > m &&
    z > m &&
    x < 34 - m &&
    z < 26 - m &&
    !W.some(
      ([wx, wz, l, a]) =>
        Math.abs(x - wx) < (a === 'x' ? l / 2 : 0.12) + m &&
        Math.abs(z - wz) < (a === 'z' ? l / 2 : 0.12) + m,
    );
  const cols = [
    [13, 13.6],
    [24.6, 8.8],
    [8, 23.6],
    [16.4, 19],
    [31.4, 18],
    [2.4, 8.8],
  ].filter(([x, z]) => free(x, z, 0.5));
  for (const [x, z] of cols) {
    b.block('yellow', x, 0, z, 0.6, H, 0.6, { r: 0, world: true });
    b.box('paint', x, 0, z, 0.64, 0.1, 0.64, { tint: '#c9b26a' });
  }
  for (let x = 2.4; x < 34; x += 4.2)
    for (let z = 2.4; z < 26; z += 4.2) {
      const on = b.chance(0.88);
      b.at(x, H, z, b.chance(0.5) ? 0 : PI / 2, () =>
        F.tubePanel(b, { w: 1.2, d: 0.6, power: 6.6, on, color: '#fff2c0', range: 7 }),
      );
    }
  // desks, cabinets and other things that do not quite belong
  const taken = [...cols.map((c) => [...c, 0.9])];
  const room4 = (r) => {
    for (let i = 0; i < 80; i++) {
      const [x, z] = [b.range(1, 33), b.range(1, 25)];
      if (!free(x, z, r + 0.15) || taken.some(([tx, tz, tr]) => Math.hypot(tx - x, tz - z) < tr + r + 0.35))
        continue;
      if (Math.hypot(x - 17, z - 1.6) < 1.8) continue;
      taken.push([x, z, r]);
      return [x, z];
    }
    return null;
  };
  const drop = (n, r, fn, turn = PI / 2) => {
    for (let i = 0; i < n; i++) {
      const p = room4(r);
      if (p) b.at(p[0], 0, p[1], turn ? Math.floor(b.rnd() * 4) * turn : b.range(0, 6), () => fn(i));
    }
  };
  drop(9, 1.05, () => {
    F.officeDesk(b);
    b.at(b.range(-0.2, 0.2), 0, 0.72, PI + b.range(-0.6, 0.6), () =>
      F.officeChair(b, { color: b.pick(['#2f4a63', '#6a5a34', '#5a3a34', '#8a7a3a']) }),
    );
  });
  drop(3, 1.3, () => {
    for (const s of [-1, 1]) b.at(0, 0, s * 0.42, s < 0 ? PI : 0, () => F.officeDesk(b, { w: 1.6 }));
    b.block('fabric', 0, 0, 0, 1.7, 1.35, 0.06, { tint: '#a39458' });
  });
  drop(7, 0.5, () => {
    for (const x of [-0.25, 0.25])
      b.at(x, 0, 0, 0, () =>
        F.filing(b, { color: b.pick(['#9c9a86', '#b8a86a', '#8a8d74']), n: b.pick([3, 4]) }),
      );
  });
  drop(
    13,
    0.35,
    (i) =>
      F.roadSign(b, PIC.signs[(i + seed) % 8], {
        h: b.range(1.3, 2.3),
        lean: b.chance(0.3) ? b.range(-0.2, 0.2) : 0,
        s: b.range(0.5, 0.8),
      }),
    0,
  );
  drop(9, 0.55, () => {
    for (let k = 0; k < 4; k++)
      b.at(b.range(-0.35, 0.35), 0, b.range(-0.35, 0.35), b.range(0, 3), () =>
        F.cardbox(b, { w: b.range(0.35, 0.55), h: b.range(0.25, 0.45) }),
      );
  });
  drop(3, 0.35, () => F.cooler(b));
  drop(3, 0.4, () => F.floorLamp(b, { power: 2.4 }));
  drop(3, 0.8, () => F.table(b, { w: 1.5, wood: '#b09550' }));
  drop(2, 0.6, () => F.copier(b));
  drop(3, 1.1, () => F.sofa(b, { color: b.pick(['#8a7a3a', '#a5863a', '#6a5a34']), w: 1.8 }));
  drop(3, 0.45, () => F.plant(b, { pot: '#8a7a4a' }));
  drop(6, 0.35, () => F.cone(b), 0);
  drop(3, 0.4, () => F.barrel(b, { color: '#d8b040', hazard: true }), 0);
  drop(2, 0.8, () => F.bookshelf(b, { w: 1.4, h: 1.8, wood: '#a58a4a', fill: 0.5 }));
  drop(5, 0.4, () => F.chair(b, { wood: '#a58a4a', seat: '#8a7a3a' }), 0);
  drop(1, 0.9, () => {
    F.pallet(b);
    b.at(0, 0.112, 0, 0, () => F.crate(b, { s: 0.8, wood: '#b89a55' }));
  });
  const free4 = shuffle(
    W.filter((w) => w[2] > 4.5),
    b.rnd,
  );
  [23, 14, 35, 15, 29, 34, 12].forEach((n, i) => {
    const [x, z, , a] = free4[i];
    const s = b.chance(0.5) ? 1 : -1;
    b.at(
      x + (a === 'z' ? s * 0.12 : 0),
      0,
      z + (a === 'x' ? s * 0.12 : 0),
      a === 'x' ? (s > 0 ? 0 : PI) : (s * PI) / 2,
      () => F.poster(b, n, n === 23 ? 0.7 : 0.75, n === 23 ? 0.7 : 0.75, n === 23 ? 2.3 : 1.6),
    );
  });
  against(b, room, 's', 17, 0, () => F.poster(b, 32, 1.6, 1.2, 1.5));
  return done(b, 'yellow', [-0.5, -0.5, -0.5], [34.5, 3.5, 26.5], {
    hide: [17, 0, 1.6],
    hunt: [17, 0, 1.6],
    ambient: [0.07, 0.065, 0.045],
  });
}

/* ---------- Indoor Farm ---------- */
function farm(seed) {
  const b = new Builder(seed);
  const H = 5;
  const room = {
    x0: 0,
    z0: 0,
    x1: 34,
    z1: 26,
    h: H,
    floor: ['grass', '#ffffff'],
    wall: ['mural', '#ffffff'],
    ceil: ['ceil', '#e4ecec'],
    base: ['paint', '#e8e4d8'],
  };
  shell(b, [room], []);
  for (let x = 3.2; x < 34; x += 5.5)
    for (let z = 3; z < 26; z += 5)
      b.at(x, H, z, 0, () => F.tubePanel(b, { w: 2, d: 0.7, power: 16, color: '#fffbea', range: 10.5 }));
  // a dirt path
  const path = (x, z, w, d) => b.box('dirt', x, 0, z, w, 0.014, d, { r: 0.004, world: true });
  path(17, 13, 32, 1.9);
  path(12.2, 6.4, 1.7, 11.6);
  path(22, 19.4, 1.7, 11);
  const slots = shuffle([0, 1, 2, 3], b.rnd);
  const corners = [
    [4, 4, 0],
    [29.6, 4, 0],
    [4.4, 21.8, PI / 2],
    [29.4, 21.6, -PI / 2],
  ];
  const fill = [
    () => {
      F.barn(b);
      b.at(-1.2, 0, -0.8, 0, () => F.hayBale(b));
      b.at(-1.2, 0.46, -0.85, 0.1, () => F.hayBale(b));
      b.at(1.2, 0, -1, PI / 2, () => F.hayBale(b));
      b.at(1.3, 0, 0.6, 0, () => F.milkCan(b));
    },
    () => {
      F.barn(b, { w: 3.8, d: 3, color: '#8f2a20' });
      b.at(-1, 0, -0.6, 0.2, () => F.crate(b, { s: 0.8 }));
      b.at(1, 0, -0.7, 0, () => F.vegCrate(b, { kind: 1 }));
      b.at(1, 0.37, -0.7, 0.1, () => F.vegCrate(b, { kind: 0 }));
    },
    () => {
      for (const [x, z, y, r] of [
        [-1.6, -0.6, 0, 0],
        [-0.55, -0.6, 0, 0],
        [0.5, -0.6, 0, 0],
        [-1.1, -0.6, 0.46, 0],
        [0, -0.6, 0.46, 0],
        [-0.55, -0.6, 0.92, 0],
        [1.5, 0, 0, PI / 2],
        [-1.7, 0.6, 0, PI / 2],
        [0.2, 0.9, 0, 0.5],
      ])
        b.at(x, y, z, r + b.range(-0.05, 0.05), () => F.hayBale(b));
      b.at(2.2, 0, 1.2, 0.6, () => F.hayRoll(b));
    },
    () => {
      b.at(0, 0, 0, 0.5, () => F.tractor(b, { color: b.pick(['#b5291f', '#2f7a3a', '#2b62a8']) }));
      b.at(-2, 0, 1.4, 0, () => F.milkCan(b));
      b.at(-2.3, 0, 1, 0, () => F.milkCan(b));
      b.at(2, 0, -1.2, 0.3, () => F.crate(b, { s: 0.8 }));
    },
  ];
  corners.forEach(([x, z, r], i) => b.at(x, 0, z, r, fill[slots[i]]));

  // the cow field
  const fx = b.pick([17.2, 17]);
  b.at(fx, 0, 4.4, 0, () => {
    b.at(0, 0, 3.2, 0, () => {
      F.fence(b, { w: 3 });
    });
    b.at(-3.2, 0, 3.2, 0, () => F.fence(b, { w: 2 }));
    b.at(4.2, 0, 1.2, PI / 2, () => F.fence(b, { w: 4 }));
    b.at(3.2, 0, 3.2, 0, () => F.fence(b, { w: 2 }));
    b.at(-1.6, 0, 0.2, 1.2, () => F.cow(b, { seed: seed % 9 }));
    b.at(1.6, 0, -1.4, -0.7, () => F.cow(b, { seed: (seed % 7) + 3 }));
    if (b.chance(0.6)) b.at(2.3, 0, 1.5, 2.6, () => F.cow(b, { s: 0.7, seed: 5, spots: '#7a4a2a' }));
    b.at(-0.2, 0, -3.4, 0, () => {
      b.block('wood', 0, 0, 0, 1.8, 0.4, 0.5, { tint: '#8a6238' });
      b.box('hay', 0, 0.3, 0, 1.66, 0.16, 0.38, { r: 0.04 });
    });
  });
  // vegetables
  const kinds = shuffle(['carrot', 'cabbage', 'pumpkin', 'carrot', 'cabbage'], b.rnd);
  [
    [8.6, 16.2, 0],
    [8.6, 18.6, 0],
    [8.6, 21, 0],
    [15.8, 17.2, PI / 2],
    [18, 17.2, PI / 2],
  ].forEach(([x, z, r], i) => b.at(x, 0, z, r, () => F.patch(b, { w: 3.2, d: 1.35, kind: kinds[i] })));
  b.at(12.6, 0, 18.4, 0.3, () => F.scarecrow(b));
  for (const [x, z] of shuffle(
    [
      [13.4, 23.4],
      [25.6, 10],
      [8.4, 9.6],
      [31.6, 12],
      [2, 13],
      [24.8, 23.8],
    ],
    b.rnd,
  ).slice(0, 4))
    b.at(x, 0, z, b.range(0, 6), () => F.tree(b, { h: b.range(2.6, 3.1) }));
  for (const [x, z] of [
    [25.4, 15.6],
    [20, 23.4],
    [6.6, 11],
  ])
    b.at(x, 0, z, b.pick([0, PI / 2, 0.6]), () => F.hayRoll(b));
  for (const [x, z] of shuffle(
    [
      [24.4, 5.4],
      [28.2, 10.6],
      [16, 21.8],
      [11, 24.6],
      [19.8, 10.4],
      [31.8, 16.4],
      [1.4, 9],
    ],
    b.rnd,
  ).slice(0, 5))
    b.at(x, 0, z, b.range(0, 3), () => {
      F.crate(b, { s: 0.7, wood: '#b98d55' });
      b.at(0.8, 0, 0.1, 0.2, () => F.vegCrate(b, { kind: Math.floor(b.rnd() * 4) }));
      if (b.chance(0.6)) b.at(0, 0.7, 0, 0.2, () => F.vegCrate(b, { kind: Math.floor(b.rnd() * 4) }));
    });
  for (let i = 0; i < 12; i++)
    b.at(b.pick([b.range(1, 7), b.range(24, 33)]), 0, b.range(8.6, 17.4), b.range(0, 6), () =>
      F.pumpkin(b, { r: b.range(0.18, 0.4) }),
    );
  for (let i = 0; i < 9; i++)
    b.at(20.4 + i * 0.42, 0, 25.4 + (i % 2) * 0.2, PI + b.range(-0.4, 0.4), () =>
      F.sunflower(b, { h: b.range(1.2, 1.7) }),
    );
  for (let i = 0; i < 7; i++)
    b.at(0.5 + (i % 2) * 0.2, 0, 14.6 + i * 0.45, PI / 2 + b.range(-0.4, 0.4), () =>
      F.sunflower(b, { h: b.range(1.2, 1.7) }),
    );
  b.at(26.6, 0, 18.6, 0, () => F.fence(b, { w: 3 }));
  b.at(6.6, 0, 13.9 + 0.9, 0, () => F.fence(b, { w: 4 }));
  // the well
  b.at(b.pick([23.8, 24.2]), 0, 12.4 - 3.4, 0, () => {
    b.lathe(
      'stone',
      0,
      0,
      0,
      [
        [0.75, 0],
        [0.75, 0.7],
        [0.56, 0.7],
        [0.56, 0.05],
        [0, 0.05],
      ],
      { tint: '#b0a898', seg: 26 },
    );
    b.solid(0, 0, 0, 1.5, 0.7, 0, { cyl: true, mat: 'stone', tint: '#b0a898' });
    for (const s of [-1, 1]) b.box('wood', s * 0.66, 0.6, 0, 0.1, 1.3, 0.1, { tint: '#8a6238' });
    for (const s of [-1, 1])
      b.at(s * 0.36, 1.95, 0, 0, () => b.box('planks', 0, 0, 0, 0.95, 0.05, 1.2, { tint: '#8a3a2a' }), [
        0,
        -s * 0.6,
      ]);
    b.at(0, 1.55, 0, 0, () =>
      b.tube(
        'wood',
        [
          [-0.66, 0, 0],
          [0.66, 0, 0],
        ],
        0.05,
        { tint: '#8a6238' },
      ),
    );
  });
  for (let i = 0; i < 40; i++) {
    const [x, z] = [b.range(1.2, 32.8), b.range(1.2, 24.8)];
    if (crowded(b, x, z, 0.85) || Math.hypot(x - 17, z - 13) < 2) continue;
    b.at(x, 0, z, b.range(0, 6), () =>
      b.pick([
        () => F.hayBale(b),
        () => {
          F.hayBale(b);
          b.at(0.1, 0.46, 0, 0.2, () => F.hayBale(b));
        },
        () => F.crate(b, { s: b.range(0.55, 0.85), wood: '#b98d55' }),
        () => F.milkCan(b),
        () => F.vegCrate(b, { kind: Math.floor(b.rnd() * 4) }),
        () => F.barrel(b, { color: '#9a6a3c', mat: 'wood' }),
        () => F.hayRoll(b, { r: 0.6, w: 0.9 }),
        () => F.basket(b),
      ])(),
    );
  }
  // clouds and balloons on strings
  for (const [x, z, s] of [
    [5, 8, 1.1],
    [11, 3, 0.9],
    [16, 11, 1.2],
    [21, 7, 1],
    [27, 13, 1.2],
    [9, 14, 1],
    [14, 19, 1.1],
    [24, 21, 1.2],
    [31, 9, 0.9],
  ])
    b.at(x, H - b.range(0.9, 1.5), z, b.range(0, 3), () => F.hangingCloud(b, { s, up: 1.6 }));
  b.cast = false;
  b.at(9.4, 2.4, 6.4, 0, () => F.airBalloon(b, { up: 0.7, s: 0.95 }));
  b.at(27.6, 2.3, 15.4, 0, () =>
    F.airBalloon(b, { up: 0.7, s: 1, colors: ['#2b62a8', '#e0a021', '#f1ece2'] }),
  );
  b.cast = true;
  return done(b, 'farm', [-0.5, -0.5, -0.5], [34.5, 5.5, 26.5], {
    hide: [17, 0, 13],
    hunt: [17, 0, 13],
    ambient: [0.08, 0.09, 0.09],
  });
}

/* ---------- the start room ---------- */
export const HUNT_CIRCLE = { x: 16.6, z: 9, r: 1.9 };
export const STAND = { x: 11, z: 3.4 };
function start(seed) {
  const b = new Builder(seed);
  const H = 6.5;
  const room = {
    x0: 0,
    z0: 0,
    x1: 22,
    z1: 16,
    h: H,
    floor: ['checker', '#ffffff'],
    wall: ['plaster', '#efece4'],
    ceil: ['plaster', '#f4f2ec'],
  };
  shell(b, [room], []);
  for (const [x, z] of [
    [5, 4.5],
    [11, 4.5],
    [17, 4.5],
    [5, 11.5],
    [11, 11.5],
    [17, 11.5],
  ])
    b.at(x, H, z, 0, () => F.tubePanel(b, { w: 2.2, d: 1.1, power: 31, color: '#fff8ec', range: 14 }));
  // big soft heaps of paint along the walls
  const heap = (w, h, color, k) => {
    const f = (px, py, pz) => {
      const wob =
        Math.sin(px * 2.1 + k) * 0.22 + Math.sin(px * 4.7 + k * 2) * 0.1 + Math.sin(py * 3 + k) * 0.08;
      const y = Math.max(0, py);
      return (
        Math.hypot(px / (w * 0.5 * (1 - y / (h * 2.4))), y / h, pz / (0.75 + wob * 0.8)) - 1 - wob * 0.35
      );
    };
    b.lump(
      'gloss',
      (px, py, pz) => f(px, py, pz) * 0.45,
      [-w * 0.75, -0.15, -1.6],
      [w * 0.75, h * 1.35, 1.6],
      0.17,
      { tint: color },
    );
    b.solid(0, 0, 0, w * 0.8, h * 0.75, 1.2, { mat: 'gloss', tint: color });
  };
  const heaps = [
    [2.8, 0.4, 0, 4.6, 3.1, '#3f9a3c'],
    [6.9, 0.3, 0, 3.8, 2.3, '#e07a1f'],
    [19, 0.4, 0, 5, 3, '#7a3fa0'],
    [15.2, 0.3, 0, 3.4, 2, '#e8b820'],
    [0.4, 7.4, PI / 2, 5.4, 2.7, '#c8281f'],
    [0.4, 12.6, PI / 2, 4.2, 3.2, '#2a62b8'],
    [21.6, 5.4, -PI / 2, 4.4, 2.4, '#1fa098'],
    [21.6, 12.8, -PI / 2, 4.6, 3.1, '#e07a1f'],
    [4.4, 15.6, PI, 5, 2.6, '#7a3fa0'],
    [17.6, 15.6, PI, 5.4, 2.9, '#3f9a3c'],
  ];
  heaps.forEach(([x, z, r, w, h, c], i) => b.at(x, 0, z, r, () => heap(w, h, c, i * 1.7)));
  for (let i = 0; i < 26; i++) {
    const s = b.range(0.5, 1.9);
    b.flat(48 + (i % 8), b.range(1, 21), 0.004 + i * 0.0006, b.range(1, 15), s, s);
  }
  for (let i = 0; i < 16; i++) {
    const side = 'nswe'[i % 4];
    const t = side === 'n' || side === 's' ? b.range(1.5, 20.5) : b.range(1.5, 14.5);
    against(b, room, side, t, 0, () =>
      F.poster(b, 48 + ((i * 3) % 8), b.range(0.9, 2.2), b.range(0.9, 2.2), b.range(2.2, 5)),
    );
  }
  // the red circle
  const C = HUNT_CIRCLE;
  b.at(C.x, 0, C.z, 0, () => {
    b.cyl('gloss', 0, 0, 0, C.r, 0.16, { tint: '#c21d17', seg: 64, r: 0.03 });
    b.solid(0, 0, 0, C.r * 2, 0.16, 0, { cyl: true, mat: 'gloss', tint: '#c21d17' });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const s = 0.5 + (i % 3) * 0.35;
      b.flat(53, Math.cos(a) * (0.35 + i * 0.12), 0.163 + i * 0.0005, Math.sin(a) * (0.35 + i * 0.12), s, s);
    }
    // the words stand around its back edge
    b.sheet(
      'art',
      72,
      1,
      (u, v) => {
        const a = PI * 0.96 + u * PI * 1.08;
        return [Math.cos(a) * (C.r + 0.12), 0.18 + v * 0.62, Math.sin(a) * (C.r + 0.12)];
      },
      { two: true, uv: (u, v) => [0.004 + u * 0.992, 1 - (7 + 0.98 - v * 0.96) / 8] },
    );
    for (let i = 0; i <= 12; i++) {
      const a = PI * 0.96 + (i / 12) * PI * 1.08;
      b.cyl('metal', Math.cos(a) * (C.r + 0.12), 0, Math.sin(a) * (C.r + 0.12), 0.018, 0.82, {
        tint: '#d8d8d8',
        seg: 8,
      });
    }
  });
  // the stand with the room settings under a white arch
  b.at(STAND.x, 0, STAND.z - 1, 0, () => {
    const arch = Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * PI;
      return [-Math.cos(a) * 1.5, Math.sin(a) ** 0.7 * 2.9, 0];
    });
    b.tube(
      'gloss',
      arch,
      arch.map((_, i) => 0.17 + 0.05 * Math.sin(i * 1.9)),
      { tint: '#f4f3ee', seg: 14 },
    );
    for (const s of [-1, 1]) {
      b.ball('gloss', s * 1.5, 0.05, 0, 0.42, 0.14, 0.36, { tint: '#f4f3ee' });
      b.solid(s * 1.5, 0, 0, 0.4, 2, 0.4, { mat: 'gloss', tint: '#f4f3ee' });
    }
    b.cyl('paint', 0, 0, 0.4, 0.24, 0.06, { tint: '#2a2b2e' });
    b.cyl('paint', 0, 0.06, 0.4, 0.07, 0.86, { tint: '#2a2b2e' });
    b.at(
      0,
      0.96,
      0.4,
      0,
      () => {
        b.box('paint', 0, 0, 0, 0.86, 0.06, 0.56, { tint: '#2a2b2e', r: 0.02 });
        b.box('bulb', 0, 0.058, 0, 0.74, 0.006, 0.44, { tint: '#3a7ab8', r: 0 });
      },
      [0.45, 0],
    );
    b.solid(0, 0, 0.4, 0.5, 1.05, 0.4, { tint: '#2a2b2e' });
  });
  b.at(6.6, 0, 3, 0.25, () => F.chalkboard(b));
  // furniture that floats
  b.at(8, 2.9, 12.4, 0.7, () => F.piano(b), [0.2, 0.16]);
  b.at(3.4, 2.4, 5, 0.5, () => F.armchair(b, { color: '#c8322b' }), [-0.25, 0.2]);
  b.at(12.8, 3.6, 7.4, 2.1, () => F.chair(b, { seat: '#2b62a8' }), [0.4, 0.5]);
  b.at(19.6, 3.3, 7.6, -1, () => F.chair(b, { seat: '#e0a021', wood: '#a06f42' }), [-0.5, 0.3]);
  b.at(5.8, 3.8, 9, 1, () => F.dresser(b), [0.3, -0.4]);
  b.at(14.6, 3.2, 13.2, 0.3, () => F.vase(b, { flowers: false }), [0.6, 0.4]);
  // things to paint yourself like
  b.at(9.4, 0, 14.6, PI, () => F.sofa(b, { color: '#e8e2d2' }));
  b.at(12.6, 0, 14.9, PI, () => F.bookshelf(b, { w: 1.6, h: 1.9 }));
  b.at(2.6, 0, 3.2, 0.4, () => F.crate(b, { s: 0.8 }));
  b.at(20, 0, 2.6, 0, () => F.barrel(b));
  for (const [x, z, c] of [
    [13.4, 3, '#c8281f'],
    [13.9, 3.3, '#2a62b8'],
    [13.5, 3.7, '#e8b820'],
  ])
    b.at(x, 0, z, 0, () => {
      b.lathe(
        'metal',
        0,
        0,
        0,
        [
          [0, 0],
          [0.17, 0],
          [0.18, 0.36],
          [0.19, 0.37],
          [0.17, 0.37],
          [0.165, 0.3],
          [0, 0.3],
        ],
        { tint: '#d0d2d4', seg: 22 },
      );
      b.cyl('gloss', 0, 0.29, 0, 0.166, 0.025, { tint: c, seg: 22 });
      b.solid(0, 0, 0, 0.36, 0.37, 0, { cyl: true, mat: 'metal' });
    });
  return done(b, 'start', [-0.5, -0.5, -0.5], [22.5, 7, 16.5], {
    hide: [10.6, 0, 8.6],
    hunt: [10.6, 0, 8.6],
    ambient: [0.1, 0.1, 0.1],
  });
}

/* ---------- the white gallery where a disguise is put on show ---------- */
export const PLINTH = { x: 5, y: 0.62, z: 4.2 };
function gallery(seed) {
  const b = new Builder(seed);
  const room = {
    x0: 0,
    z0: 0,
    x1: 10,
    z1: 10,
    h: 4.4,
    floor: ['marble', '#f4f2ee'],
    wall: ['plaster', '#f0eee9'],
    ceil: ['plaster', '#f6f5f1'],
    base: ['paint', '#e4e1d8'],
  };
  shell(b, [room], []);
  for (const x of [2.6, 7.4])
    for (const z of [2.4, 7])
      b.at(x, 4.4, z, 0, () => F.tubePanel(b, { w: 1.6, d: 0.8, power: 13, color: '#fffaf0', range: 11 }));
  b.cyl('paint', PLINTH.x, 0, PLINTH.z, 1.05, 0.14, { tint: '#f4f3ef', seg: 48 });
  b.cyl('paint', PLINTH.x, 0.14, PLINTH.z, 0.82, PLINTH.y - 0.14, { tint: '#f7f6f2', seg: 48 });
  b.solid(PLINTH.x, 0, PLINTH.z, 1.64, PLINTH.y, 0, { cyl: true, tint: '#f4f3ef' });
  const posts = Array.from({ length: 8 }, (_, i) => [
    PLINTH.x + Math.cos((i + 0.5) * 0.7854) * 2,
    PLINTH.z + Math.sin((i + 0.5) * 0.7854) * 2,
  ]);
  posts.forEach(([x, z], i) => {
    b.lathe(
      'metal',
      x,
      0,
      z,
      [
        [0, 0],
        [0.16, 0],
        [0.16, 0.02],
        [0.03, 0.05],
        [0.022, 0.85],
        [0.04, 0.88],
        [0.045, 0.93],
        [0, 0.97],
      ],
      { tint: '#d8b050', seg: 18 },
    );
    if (i === 1) return; // open towards the watcher
    const [nx, nz] = posts[(i + 1) % 8];
    b.tube(
      'fabric',
      Array.from({ length: 11 }, (_, k) => [
        x + ((nx - x) * k) / 10,
        0.84 - Math.sin((k / 10) * PI) * 0.22,
        z + ((nz - z) * k) / 10,
      ]),
      0.026,
      { tint: '#9a1a20', seg: 10 },
    );
  });
  for (const [side, t, n] of [
    ['n', 2.2, 0],
    ['n', 7.8, 3],
    ['w', 5, 5],
    ['e', 5, 4],
  ])
    against(b, room, side, t, 0, () => F.frame(b, n, 1.3, 1.3, { y: 2, wood: '#d8b868' }));
  return done(b, 'gallery', [-0.5, -0.5, -0.5], [10.5, 4.9, 10.5], {
    hide: [5, 0, 8.6],
    hunt: [5, 0, 8.6],
    ambient: [0.12, 0.12, 0.12],
  });
}

const MAKE = { mansion, sewer, yellow, farm, start, gallery };
/** Builds a map: geometry, solids, lamps, hiding spots, corners and start places. */
export const buildMap = (id, seed = 1) => (MAKE[id] || mansion)(seed >>> 0 || 1);
