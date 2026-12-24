/* global THREE, REAL */
// Draws the ship: every room as a few big meshes, and only the rooms that can be seen from where you are.
import { PLACES, ROOMS, DOORS, WALLS, WINDOWS, STAIRS, TREADS, RUN, FURNITURE, DUCTS, LAMPS, RAILS, STATIONS, DECK_H, DOOR_H, STERN, BOW, beam, cell, cover, minusHoles, tall, roomIndex, place, deckY } from './ship.js'; // prettier-ignore
import { SEEN, SKY } from './pvs.js';
import { PROPS, Pen, mats, PI } from './props.js';
import { lightUp, U as LIT } from './light.js';
const { Batch, C, canvas } = REAL;

/* ---------------- how each room looks ---------------- */
// f floor, w wall above, d wall below (up to 1.05 m), c ceiling: [surface, colour]; pipes under the ceiling
const LOWER = { f: ['plate', '#8a9094'], w: ['paint', '#c9cbb8'], d: ['chip', '#54705f'], c: ['paint', '#a9ada6'], pipes: 3 }; // prettier-ignore
const MAIN = {
  f: ['tiles', '#b9b2a2'],
  w: ['paint', '#e0d8c4'],
  d: ['wood', '#7a4a2a'],
  c: ['paint', '#e6e2d6'],
};
const FINE = { f: ['carpet', '#5a2422'], w: ['wood', '#8a5a36'], d: ['wood', '#6a3e22'], c: ['paint', '#e2dac6'], rail: true }; // prettier-ignore
const STYLE = {
  engine: { ...LOWER, f: ['plate', '#7d8286'], w: ['sheet', '#b7bdb4'], d: ['chip', '#46615a'], pipes: 5 },
  lower: { ...LOWER, pipes: 4, rail: true },
  electrical: { ...LOWER, d: ['chip', '#8a6a24'], f: ['plate', '#75797c'] },
  pumps: { ...LOWER, d: ['chip', '#33607a'] },
  laundry: { f: ['tiles', '#c4cccd'], w: ['tiles', '#dfe6e6'], d: ['tiles', '#7fa3ad'], c: ['paint', '#d9dcd8'], pipes: 2 }, // prettier-ignore
  workshop: { ...LOWER, d: ['chip', '#7a4030'] },
  fuel: { ...LOWER, d: ['chip', '#8a6a24'], w: ['paint', '#bfc0b0'] },
  cold: {
    f: ['tiles', '#a9b8bd'],
    w: ['sheet', '#dfe9ee'],
    d: ['sheet', '#c4d4db'],
    c: ['paint', '#dfe8ec'],
  },
  lockers: { f: ['tiles', '#8f9a9c'], w: ['paint', '#d3d6cc'], d: ['tiles', '#5f7f8e'], c: ['paint', '#c9ccc6'], pipes: 1 }, // prettier-ignore
  cargo: { ...LOWER, f: ['plate', '#6f7579'], w: ['sheet', '#8f9aa0'], d: ['chip', '#7e2c22'], pipes: 2 },
  anchor: { ...LOWER, w: ['paint', '#aeb0a4'], d: ['chip', '#5a3a30'], f: ['rust', '#a59a92'] },
  mess: { ...MAIN, f: ['parquet', '#a8794c'], d: ['wood', '#6a3e22'], rail: true },
  mainaft: { ...MAIN, rail: true },
  mainfore: { ...MAIN, rail: true },
  infirmary: {
    f: ['tiles', '#cfd8d8'],
    w: ['paint', '#e6ecea'],
    d: ['paint', '#7fb0ae'],
    c: ['paint', '#eef0ed'],
  },
  galley: {
    f: ['tiles', '#a4553f'],
    w: ['tiles', '#e4e6e1'],
    d: ['tiles', '#cfd4d1'],
    c: ['paint', '#e0e2dd'],
  },
  bunks: { ...MAIN, f: ['carpet', '#3b4a52'], d: ['paint', '#4b6470'] },
  security: { ...MAIN, f: ['carpet', '#33393d'], w: ['paint', '#8d979a'], d: ['paint', '#4b565b'], c: ['paint', '#8f9698'] }, // prettier-ignore
  lounge: { ...FINE, f: ['parquet', '#7a4a2a'], w: ['wood', '#7a4a2c'] },
  catwalk: { ...LOWER, f: ['grate', '#b0aaa2'], w: ['sheet', '#8f9aa0'] },
  gym: { ...MAIN, f: ['matte', '#2f3538'], d: ['paint', '#a5422e'] },
  cinema: { ...FINE, f: ['carpet', '#2a1416'], w: ['carpet', '#5a1f22'], d: ['wood', '#3a2015'], c: ['paint', '#3a3230'] }, // prettier-ignore
  bridge: {
    f: ['carpet', '#2f3b44'],
    w: ['paint', '#aab2b2'],
    d: ['paint', '#4a5a62'],
    c: ['paint', '#9aa1a0'],
  },
  upper: { ...FINE, f: ['carpet', '#6b2723'] },
  captain: { ...FINE, f: ['carpet', '#27414f'] },
  radio: { ...FINE, f: ['parquet', '#7a5232'], w: ['paint', '#c4bfae'] },
  chart: { ...FINE, f: ['parquet', '#7a5232'], w: ['paint', '#d2c9b0'] },
  garden: {
    f: ['tiles', '#b58a68'],
    w: ['paint', '#dfe4d6'],
    d: ['paint', '#8fa58a'],
    c: ['paint', '#e2e6da'],
  },
  officers: { ...FINE, f: ['carpet', '#3d4a3a'], w: ['paint', '#d6cdb6'] },
  library: { ...FINE, f: ['carpet', '#2f4a3c'] },
};
const STAIR = [
  { ...LOWER, rail: true },
  { ...MAIN, rail: true },
  { ...FINE, f: ['carpet', '#6b2723'] },
];
const styleOf = (r) => STYLE[r.id] || (r.stair ? STAIR[r.deck] : MAIN);
const OUT = { w: ['paint', '#e9e5da'], d: ['paint', '#e9e5da'] };

/* ---------------- name plates ---------------- */
const NAMES = [...new Set(PLACES.map((p) => p.name))];
const ROWS = 24;
let plates = null;
function plate(p, name, x, y, z, ry, w = 1.15) {
  if (!plates) {
    const t = canvas(1024, 1024, (g) => {
      NAMES.forEach((n, i) => {
        const [x0, y0] = [(i % 2) * 512, Math.floor(i / 2) * (1024 / ROWS)];
        const h = 1024 / ROWS;
        g.fillStyle = '#20343c';
        g.fillRect(x0, y0, 512, h);
        g.strokeStyle = '#c9a45a';
        g.lineWidth = 3;
        g.strokeRect(x0 + 5, y0 + 4, 502, h - 8);
        g.fillStyle = '#f3ead2';
        g.font = '700 25px "Barlow Condensed", "Arial Narrow", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.letterSpacing = '4px';
        g.fillText(n.toUpperCase(), x0 + 256, y0 + h / 2 + 1);
      });
    });
    t.anisotropy = 8;
    plates = lightUp(new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, vertexColors: true }));
    // readable in the dark too, like the glowing signs on a real ship
    plates.emissive.setRGB(1, 1, 1);
    plates.emissiveMap = t;
    plates.emissiveIntensity = 0.12;
  }
  const i = NAMES.indexOf(name);
  const [u, v] = [(i % 2) / 2, 1 - (Math.floor(i / 2) + 1) / ROWS];
  const h = w * (1024 / ROWS / 512);
  p.b.at(x, y, z, ry);
  p.box('brass', 0, -h / 2 - 0.012, -0.012, w + 0.024, h + 0.024, 0.016, '#a8823e', 0);
  p.b.quad(plates, [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], null, [u, v, u + 0.5, v + 1 / ROWS]); // prettier-ignore
  p.b.pop();
}

/* ---------------- pictures on the walls ---------------- */
const art = canvas(1024, 512, (g) => {
  const r = REAL.rng(31);
  const [W, H] = [256, 256];
  const sky = (a, b) => {
    const s = g.createLinearGradient(0, 0, 0, H);
    s.addColorStop(0, a);
    s.addColorStop(1, b);
    g.fillStyle = s;
    g.fillRect(0, 0, W, H);
  };
  const sea = (y, c) => {
    g.fillStyle = c;
    g.fillRect(0, y, W, H);
    g.strokeStyle = 'rgba(255,255,255,.22)';
    for (let i = 0; i < 26; i++) {
      const [x, q] = [r() * W, y + r() * (H - y)];
      g.beginPath();
      g.moveTo(x, q);
      g.lineTo(x + 8 + r() * 26, q);
      g.stroke();
    }
  };
  const ship = (x, y, k, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - 60 * k, y - 12 * k);
    g.lineTo(x + 70 * k, y - 16 * k);
    g.lineTo(x + 54 * k, y + 10 * k);
    g.lineTo(x - 54 * k, y + 10 * k);
    g.fill();
    g.fillStyle = '#e9e2cf';
    g.fillRect(x - 34 * k, y - 30 * k, 64 * k, 16 * k);
    g.fillStyle = '#a5281e';
    g.fillRect(x - 10 * k, y - 56 * k, 14 * k, 27 * k);
  };
  const draw = [
    () => (sky('#f0b070', '#8a4a3a'), sea(150, '#40343c'), ship(130, 154, 1, '#20262c')),
    () => (sky('#8fb4c4', '#dfe6dc'), sea(170, '#33657a'), (g.fillStyle = '#f3ead2'), g.fillRect(116, 70, 26, 110), (g.fillStyle = '#a5281e'), g.fillRect(116, 92, 26, 20), g.fillRect(116, 132, 26, 20), (g.fillStyle = '#4a4438'), g.fillRect(70, 172, 130, 40)), // prettier-ignore
    () => {
      sky('#2a2018', '#4a3626');
      g.fillStyle = '#c99a72';
      g.beginPath();
      g.ellipse(128, 104, 34, 44, 0, 0, 7);
      g.fill();
      g.fillStyle = '#16222e';
      g.beginPath();
      g.ellipse(128, 230, 84, 74, 0, 0, 7);
      g.fill();
      g.fillRect(90, 56, 76, 18);
      g.fillStyle = '#e9e2cf';
      g.beginPath();
      g.ellipse(128, 132, 30, 22, 0, 0, 3.15);
      g.fill();
      g.fillStyle = '#c9a45a';
      for (let i = 0; i < 4; i++) g.fillRect(124, 180 + i * 18, 8, 8);
    },
    () => {
      sky('#d9cba2', '#c9b888');
      g.strokeStyle = '#6d5a34';
      g.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        for (let x = 0; x <= W; x += 16) g.lineTo(x, 40 + i * 44 + Math.sin(x * 0.03 + i * 2) * 20);
        g.stroke();
      }
      g.fillStyle = '#8f7a4a';
      g.beginPath();
      g.ellipse(180, 90, 48, 34, 0.4, 0, 7);
      g.fill();
    },
    () => (sky('#16222e', '#33506a'), (g.fillStyle = '#f3ead2'), g.beginPath(), g.arc(186, 62, 24, 0, 7), g.fill(), sea(160, '#0f1d2a'), ship(110, 164, 0.8, '#0a0f14')), // prettier-ignore
    () => {
      sky('#7e2c22', '#a5402e');
      g.fillStyle = '#f3ead2';
      g.font = '700 40px "Barlow Condensed", sans-serif';
      g.textAlign = 'center';
      g.fillText('KEEP', 128, 84);
      g.fillText('WATCH', 128, 128);
      g.lineWidth = 7;
      g.strokeStyle = '#f3ead2';
      g.beginPath();
      g.ellipse(128, 186, 62, 32, 0, 0, 7);
      g.stroke();
      g.beginPath();
      g.arc(128, 186, 17, 0, 7);
      g.fill();
    },
    () => {
      sky('#e6e2d6', '#d6d0c0');
      for (let i = 0; i < 6; i++) {
        g.fillStyle = ['#f6f2e6', '#e8c86a', '#bcd0d6', '#f6f2e6', '#e2a08a', '#f6f2e6'][i];
        g.fillRect(16 + (i % 3) * 78, 22 + Math.floor(i / 3) * 112, 66, 92);
        g.fillStyle = 'rgba(40,40,40,.6)';
        for (let k = 0; k < 6; k++)
          g.fillRect(24 + (i % 3) * 78, 36 + Math.floor(i / 3) * 112 + k * 12, 30 + r() * 22, 3);
      }
    },
    () => {
      sky('#1d3a34', '#12241f');
      g.strokeStyle = '#c9a45a';
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(128, 60);
      g.lineTo(128, 210);
      g.moveTo(84, 96);
      g.lineTo(172, 96);
      g.stroke();
      g.beginPath();
      g.arc(128, 150, 62, 0.25, 2.9);
      g.stroke();
      g.beginPath();
      g.arc(128, 46, 15, 0, 7);
      g.stroke();
    },
  ];
  draw.forEach((f, i) => {
    g.save();
    g.translate((i % 4) * 256, Math.floor(i / 4) * 256);
    g.beginPath();
    g.rect(0, 0, 256, 256);
    g.clip();
    f();
    g.restore();
  });
});
let artMat = null;
/** A framed picture, its middle at x, y, z, facing ry. */
function picture(p, i, x, y, z, ry, w, h) {
  artMat ||= lightUp(new THREE.MeshStandardMaterial({ map: art, roughness: 0.35 }));
  const [u, v] = [(i % 4) / 4, 0.5 - Math.floor(i / 4) / 2];
  const cut = Math.max(0, (1 - h / w) / 2) * 0.5;
  p.b.at(x, y, z, ry);
  p.box('gloss', 0, -h / 2 - 0.045, 0.002, w + 0.09, h + 0.09, 0.035, '#5c3219', 0.008);
  p.box('brass', 0, -h / 2 - 0.012, 0.006, w + 0.024, h + 0.024, 0.036, '#a8823e', 0);
  p.b.quad(artMat, [-w / 2, -h / 2, 0.026], [w / 2, -h / 2, 0.026], [w / 2, h / 2, 0.026], [-w / 2, h / 2, 0.026], null, [u + 0.002, v + cut + 0.002, u + 0.248, v + 0.498 - cut]); // prettier-ignore
  p.b.pop();
}

/* ---------------- soft shade where things meet ---------------- */
const edge = canvas(4, 64, (g) => {
  const s = g.createLinearGradient(0, 0, 0, 64);
  s.addColorStop(0, 'rgba(0,0,0,0)');
  s.addColorStop(0.55, 'rgba(0,0,0,.16)');
  s.addColorStop(1, 'rgba(0,0,0,.62)');
  g.fillStyle = s;
  g.fillRect(0, 0, 4, 64);
});
const blob = canvas(64, 64, (g) => {
  g.filter = 'blur(6px)';
  g.fillStyle = 'rgba(0,0,0,.8)';
  g.fillRect(12, 12, 40, 40);
});
const dark = (map, k) => {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: k, polygonOffsetUnits: k }); // prettier-ignore
  m.userData.noShadow = true;
  return m;
};
const EDGE = dark(edge, -1);
const BLOB = dark(blob, -2);

/** The hull at deck place x0 and height share k (1 at the top): where it is, and how wide. */
const hullAt = (x0, k) => [
  x0 - (x0 > 20 ? (x0 - 20) * (1 - k) * 0.55 : 0),
  Math.max(0.02, (beam(x0) + 0.25) * (x0 > 26 ? 1 - (1 - k) * Math.min(1.6, (x0 - 26) / 12) : 1)),
];
/** Its half width at the waterline, for x = 14, 15 ... 61. */
const WATERLINE = Array.from({ length: 48 }, (_, i) => {
  let [w, last] = [0, null];
  for (let x0 = 10; x0 <= 55.96; x0 += 0.15) {
    const p = hullAt(x0, 0.837);
    if (last && last[0] <= i + 14 && p[0] >= i + 14) w = last[1] + ((p[1] - last[1]) * (i + 14 - last[0])) / Math.max(0.001, p[0] - last[0]); // prettier-ignore
    last = p;
  }
  return w;
});

export class ShipView {
  constructor(scene) {
    this.scene = scene;
    this.groups = PLACES.map(() => {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      scene.add(g);
      return g;
    });
    this.outer = new THREE.Group();
    scene.add(this.outer);
    this.doors = [];
    this.lids = [];
    this.at = -2;
    this.power = 1;
    this.red = 0;
  }

  /** Builds everything, a room at a time; step(0..1) hears how far it is. */
  async build(step, breathe) {
    const pens = PLACES.map(() => new Pen(new Batch()));
    const out = new Pen(new Batch());
    this.rnd = REAL.rng(77);
    this.shell(pens, out);
    await breathe();
    for (let i = 0; i < FURNITURE.length; i++) {
      const f = FURNITURE[i];
      const r = this.roomOf(f);
      const p = pens[r];
      const [w, d] = f.q % 2 ? [f.d, f.w] : [f.w, f.d];
      p.at(f.x, f.y, f.z, f.ry);
      const [sw, sd] = [w * 0.8 + 0.2, d * 0.8 + 0.2];
      if (f.type !== 'pool') p.b.quad(BLOB, [-sw, 0.006, sd], [sw, 0.006, sd], [sw, 0.006, -sd], [-sw, 0.006, -sd], null, [0, 0, 1, 1]); // prettier-ignore
      PROPS[f.type](p, w, f.h, d, REAL.rng(i + 11), { deck: f.deck, room: PLACES[r].id });
      p.pop();
      if (i % 24 === 23) {
        step(0.1 + (0.5 * i) / FURNITURE.length);
        await breathe();
      }
    }
    this.fittings(pens);
    this.stations(pens);
    this.deckThings(pens, out);
    await breathe();
    pens.forEach((p, i) => this.groups[i].add(p.b.build({ cast: false, receive: false })));
    this.outer.add(out.b.build({ cast: false, receive: false }));
    step(0.75);
    await breathe();
    this.hull();
    this.makeDoors();
    this.makeLids();
    this.sea();
    for (const g of [...this.groups, this.outer]) {
      g.traverse((o) => {
        o.matrixAutoUpdate = o.userData.moves || false;
        if (!o.userData.moves) o.updateMatrix();
      });
    }
    step(0.9);
  }
  roomOf(f) {
    const r = cell(f.deck, f.x, f.z);
    if (r >= 0) return r;
    return roomIndex.get(f.x < -30 ? 'aft' : f.x > 22 ? 'fore' : f.z < 0 ? 'port' : 'starboard');
  }

  /* ---------------- floors, walls, ceilings, stairs ---------------- */
  shell(pens, out) {
    // floors and ceilings, room by room
    ROOMS.forEach((r, i) => {
      const s = styleOf(r);
      const p = pens[i];
      const y = deckY(r.deck);
      const rects = cover((x, z) => cell(r.deck, x, z) === i);
      const floors = r.deck ? minusHoles(rects) : rects;
      const top = y + (r.tall ? DECK_H : 0) + 2.9;
      if (r.id === 'catwalk')
        for (const [a, b, c, d] of floors) p.box('plate', (a + b) / 2, y - 0.08, (c + d) / 2, b - a, 0.08, d - c, s.f[1], 0); // prettier-ignore
      else
        for (const [a, b, c, d] of floors)
          p.b.quad(mats[s.f[0]], [a, y, d], [b, y, d], [b, y, c], [a, y, c], s.f[1]);
      const ceil = r.deck < 2 ? minusHoles(rects) : rects;
      for (const [a, b, c, d] of ceil) p.b.quad(mats[s.c[0]], [a, top, c], [b, top, c], [b, top, d], [a, top, d], s.c[1]); // prettier-ignore
    });
    // walls: each side in the colours of the room it faces
    const face = (p, s, axis, at, side, a, b, y0, y1, y) => {
      const line = y + 1.05;
      const put = (m, c, lo, hi) => {
        if (hi - lo < 0.005) return;
        const [q, r] = (axis === 'x') === side > 0 ? [b, a] : [a, b];
        const v = (t, h) => (axis === 'x' ? [at, h, t] : [t, h, at]);
        p.b.quad(mats[m], v(q, lo), v(r, lo), v(r, hi), v(q, hi), c);
      };
      put(s.d[0], s.d[1], y0, Math.min(y1, line));
      put(s.w[0], s.w[1], Math.max(y0, line), y1);
    };
    for (const w of WALLS) {
      const y = deckY(w.deck);
      if (w.kind === 'rail') {
        const p = pens[roomIndex.get('catwalk')];
        for (const h of [0.5, 1.05]) p.bar('iron', [w.a, y + h, w.at], [w.b, y + h, w.at], h > 1 ? 0.028 : 0.018, '#c9a02a'); // prettier-ignore
        for (let x = w.a; x <= w.b + 0.01; x += (w.b - w.a) / Math.round((w.b - w.a) / 1.4)) p.bar('iron', [x, y, w.at], [x, y + 1.05, w.at], 0.02, '#c9a02a'); // prettier-ignore
        continue;
      }
      for (const [side, r] of [
        [-1, w.ra],
        [1, w.rb],
      ]) {
        // prettier-ignore
        if (r < 0 && w.deck < 2) continue; // behind the hull
        const p = r < 0 ? out : pens[r];
        if (w.kind === 'glass') {
          if (side < 0) this.pane(r < 0 ? pens[w.rb] : p, w);
          continue;
        }
        const s = r < 0 ? OUT : styleOf(PLACES[r]);
        // the two halves of a tall room's walls share its colours; only the lower one has the darker band
        const base = r >= 0 && PLACES[r].tall && w.deck > PLACES[r].deck ? y - 9 : y;
        face(p, s, w.axis, w.at + side * 0.08, side, w.a - 0.08, w.b + 0.08, w.y0, w.y1, base);
        if (r >= 0 && w.b - w.a > 0.2) this.edges(p, w, side, y, PLACES[r]);
        // a skirting and the strip where the two colours meet
        if (w.y0 === y && base === y && w.b - w.a > 0.3 && r >= 0) {
          const strip = (h, t, d, c, m) => {
            const [x, z] = w.axis === 'x' ? [w.at + side * (0.08 + d / 2), (w.a + w.b) / 2] : [(w.a + w.b) / 2, w.at + side * (0.08 + d / 2)]; // prettier-ignore
            p.box(m, x, y + h, z, w.axis === 'x' ? d : w.b - w.a, t, w.axis === 'x' ? w.b - w.a : d, c, 0);
          };
          const wood = s.d[0] === 'wood';
          strip(0, 0.1, 0.02, wood ? '#4a2814' : '#3d4648', wood ? 'gloss' : 'plain');
          if (w.y1 - y > 1.1) strip(1.03, 0.05, 0.03, wood ? '#5c3219' : '#e0dccd', wood ? 'gloss' : 'plain');
          if (s.rail && w.y1 - y > 1.1 && w.b - w.a > 0.8) {
            const at = w.at + side * 0.16;
            const v = (t, h, k = at) => (w.axis === 'x' ? [k, y + h, t] : [t, y + h, k]);
            p.bar(wood ? 'gloss' : 'iron', v(w.a + 0.12, 0.92), v(w.b - 0.12, 0.92), 0.022, wood ? '#8a5a30' : '#c4c9c8', 8); // prettier-ignore
            const n = Math.max(1, Math.round((w.b - w.a) / 1.6));
            for (let i = 0; i <= n; i++) {
              const t = w.a + 0.2 + ((w.b - w.a - 0.4) * i) / n;
              p.bar('brass', v(t, 0.86, w.at + side * 0.08), v(t, 0.92), 0.01, '#b08c48', 5);
            }
          }
        }
      }
    }
    // door frames, with the name of what lies behind over each side
    for (const d of DOORS) {
      const [ra, rb] = d.rooms;
      const p = pens[ra];
      const ry = d.axis === 'x' ? PI / 2 : 0; // local x along the opening, z through it
      const fine = d.deck === 2 && !PLACES[ra].out && !PLACES[rb].out;
      const c = d.deck === 0 ? '#5d686b' : fine ? '#4a2814' : '#d2cbb8';
      const m = fine ? 'gloss' : 'paint';
      p.at(d.x, d.y, d.z, ry);
      for (const s of [-1, 1]) p.box(m, s * (d.w / 2 - 0.04), 0, 0, 0.09, DOOR_H, 0.25, c);
      p.box(m, 0, DOOR_H - 0.08, 0, d.w, 0.1, 0.25, c);
      p.box('iron', 0, 0, 0, d.w - 0.1, 0.015, 0.22, '#8d9496', 0);
      p.pop();
      for (const [side, r, other] of [
        [-1, ra, rb],
        [1, rb, ra],
      ]) {
        // prettier-ignore
        const o = PLACES[other];
        const off = side * 0.098;
        const [x, z] = d.axis === 'x' ? [d.x + off, d.z] : [d.x, d.z + off];
        const turn = d.axis === 'x' ? (side * PI) / 2 : side > 0 ? 0 : PI;
        plate(pens[r], o.name, x, d.y + DOOR_H + 0.22, z, turn, Math.min(1.2, d.w - 0.1));
      }
    }
    // stairs
    for (const s of STAIRS)
      for (let d = 0; d < 2; d++) {
        const y = deckY(d);
        const r = cell(d, s.x + 1, s.z);
        const up = cell(d + 1, s.x + 1, s.z);
        const fine = d === 1;
        for (const p of [pens[r]]) {
          for (let i = 0; i < TREADS; i++) {
            const top = y + ((i + 1) * DECK_H) / TREADS;
            const x = s.x + (i + 0.5) * RUN;
            p.box(fine ? 'gloss' : 'plate', x, top - 0.045, s.z, RUN + 0.03, 0.045, s.w - 0.06, fine ? '#6a3e22' : '#a39c94', 0); // prettier-ignore
            p.box('brass', x - RUN / 2, top - 0.012, s.z, 0.03, 0.014, s.w - 0.08, '#c0a058', 0);
          }
          const [a, b] = [[s.x - 0.1, y], [s.x1 + 0.05, y + DECK_H]]; // prettier-ignore
          for (const z of [s.z0 + 0.02, s.z1 - 0.02]) {
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
            p.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.02, z, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])).box(fine ? 'gloss' : 'paint', 0, -0.14, 0, l, 0.26, 0.05, fine ? '#5c3219' : '#5d686b', 0.01).pop(); // prettier-ignore
          }
          const z = s.z1 - 0.02;
          p.bar(fine ? 'gloss' : 'iron', [a[0], a[1] + 0.95, z], [b[0], b[1] + 0.95, z], 0.028, fine ? '#8a5a30' : '#c4c9c8', 8); // prettier-ignore
          for (let i = 0; i <= 8; i++) {
            const t = i / 8;
            const [x, h] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            p.bar('iron', [x, h, z], [x, h + 0.95, z], 0.014, fine ? '#b08c48' : '#8d9496', 5);
          }
        }
        // the banister round the hole, upstairs
        const p = pens[up];
        const Y = deckY(d + 1);
        const rail = (x0, z0, x1, z1) => {
          for (const h of [0.35, 0.68, 1]) p.bar(d ? 'gloss' : 'iron', [x0, Y + h, z0], [x1, Y + h, z1], h === 1 ? 0.03 : 0.014, d ? '#7a4a28' : '#c4c9c8', 7); // prettier-ignore
          const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.1));
          for (let i = 0; i <= n; i++) p.bar('iron', [x0 + ((x1 - x0) * i) / n, Y, z0 + ((z1 - z0) * i) / n], [x0 + ((x1 - x0) * i) / n, Y + 1, z0 + ((z1 - z0) * i) / n], 0.02, d ? '#b08c48' : '#8d9496'); // prettier-ignore
        };
        rail(s.x, s.lane, s.x1, s.lane);
        if (d === 1) rail(s.x, s.z0, s.x, s.lane);
        // the edge of the deck in the hole
        const [zm, zl] = [(s.z0 - 0.1 + s.lane) / 2, s.lane - s.z0 + 0.1];
        p.box('paint', (s.x + s.x1) / 2, Y - 0.3, s.lane + 0.01, s.x1 - s.x, 0.3, 0.03, '#d2cbb8', 0);
        p.box('paint', (s.x + s.x1) / 2, Y - 0.3, s.z0 - 0.1, s.x1 - s.x, 0.3, 0.03, '#d2cbb8', 0);
        p.box('paint', s.x, Y - 0.3, zm, 0.03, 0.3, zl, '#d2cbb8', 0);
        p.box('paint', s.x1, Y - 0.3, zm, 0.03, 0.3, zl, '#d2cbb8', 0);
      }
  }
  /** The soft dark where a wall meets the floor and the ceiling. */
  edges(p, w, side, y, r) {
    const at = w.at + side * 0.083;
    const v = (t, h, off = 0) => (w.axis === 'x' ? [at + side * off, h, t] : [t, h, at + side * off]);
    const [q, e] = (w.axis === 'x') === side > 0 ? [w.b, w.a] : [w.a, w.b];
    const top = y + 2.9;
    const roof = !(r.tall && w.deck === r.deck);
    const foot = !(r.tall && w.deck > r.deck);
    // dark along the first two corners, fading towards the others
    const put = (h, up, out) => p.b.quad(EDGE, v(q, h), v(e, h), v(e, h + up, out), v(q, h + up, out));
    if (w.y0 <= y + 0.01 && foot) {
      put(y + 0.003, 0.42, 0);
      put(y + 0.004, 0, 0.62);
    }
    if (w.y1 >= top - 0.02 && roof) {
      put(top - 0.003, -0.42, 0);
      put(top - 0.004, 0, 0.7);
    }
  }
  /** A window: frame, bars and glass. */
  pane(p, w) {
    const l = w.b - w.a;
    const m = (w.a + w.b) / 2;
    const h = w.y1 - w.y0;
    p.at(w.axis === 'x' ? w.at : m, w.y0, w.axis === 'x' ? m : w.at, w.axis === 'x' ? PI / 2 : 0);
    const c = '#d8d2c0';
    p.box('paint', 0, -0.03, 0, l + 0.06, 0.07, 0.24, c);
    p.box('paint', 0, h - 0.04, 0, l + 0.06, 0.07, 0.2, c);
    const n = Math.max(1, Math.round(l / 1.3));
    for (let i = 0; i <= n; i++) p.box('paint', -l / 2 + (l * i) / n, 0, 0, i % n ? 0.06 : 0.08, h, 0.18, c);
    p.b.quad(mats.glass, [-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, h, 0], [-l / 2, h, 0]);
    p.pop();
  }

  /* ---------------- lamps, pipes, portholes, hatches ---------------- */
  fittings(pens) {
    LAMPS.forEach((l, i) => {
      const p = pens[l.room];
      if (!p) return;
      const r = PLACES[l.room];
      if (l.out) {
        const wall = Math.abs(l.z) > 6 && Math.abs(l.z) < 6.6;
        if (!wall) return;
        const s = Math.sign(l.z);
        p.box('brass', l.x, l.y - 0.02, l.z - s * 0.24, 0.08, 0.1, 0.24, '#b08c48');
        p.ball('lamp', l.x, l.y - 0.04, l.z - s * 0.08, 0.085, '#ffd9a4');
        p.ring('brass', l.x, l.y - 0.04, l.z - s * 0.08, 0.095, 0.008, '#b08c48');
        return;
      }
      const y = l.y + (r.tall ? 0.35 : 0.17);
      const col = l.color;
      if (r.tall) {
        // a big bell lamp on a chain
        p.bar('iron', [l.x, y, l.z], [l.x, l.y + 0.2, l.z], 0.012, '#3a3f41', 5);
        p.cyl('paint', l.x, l.y + 0.12, l.z, 0.3, 0.2, '#4d6a5e', { r2: 0.1, seg: 20 });
        p.cyl('lamp', l.x, l.y + 0.01, l.z, 0.24, 0.02, col, { seg: 20 });
      } else if (
        r.deck === 0 ||
        (r.hall === undefined && ['galley', 'infirmary', 'bunks', 'gym', 'security'].includes(r.id))
      ) {
        // prettier-ignore
        // tubes behind a grille
        const long = Math.abs((r.rects[0][1] - r.rects[0][0]) - 0) >= Math.abs(r.rects[0][3] - r.rects[0][2]);
        p.at(l.x, y - 0.1, l.z, long ? 0 : PI / 2);
        p.box('paint', 0, 0.02, 0, 1.25, 0.08, 0.24, '#d5d8d4');
        for (const s of [-1, 1]) p.cyl('lamp', 0, 0.005, s * 0.05, 0.022, 1.12, col, { axis: 'x', seg: 8 });
        p.pop();
      } else {
        // a round glass in a brass ring
        p.cyl('brass', l.x, y - 0.02, l.z, 0.19, 0.05, '#b08c48', { seg: 24 });
        p.at(l.x, y - 0.045, l.z)
          .ball('lamp', 0, 0, 0, 0.15, col, new THREE.Vector3(1, 0.42, 1))
          .pop();
      }
      // every other one has an emergency lamp beside it
      if (i % 2 === 0) p.box('iron', l.x + 0.75, y - 0.06, l.z, 0.16, 0.08, 0.1, '#3a3f41').box('red', l.x + 0.75, y - 0.1, l.z, 0.12, 0.045, 0.07, '#ff3a2a', 0); // prettier-ignore
    });
    const col = ['#a5281e', '#33688a', '#c4c9c8', '#b98a1e', '#5f7d6b'];
    ROOMS.forEach((r, i) => {
      const s = styleOf(r);
      const p = pens[i];
      const [x0, x1, z0, z1] = r.rects[0];
      // deck beams overhead below, a panelled ceiling with fine joints above
      const roof = deckY(r.deck) + (r.tall ? DECK_H : 0) + 2.9;
      const low = r.deck === 0 || r.tall;
      const beams = (along, a, b, c, d) => {
        const gap = low ? 2.4 : 1.2;
        for (let t = Math.ceil((along ? a : c) / gap) * gap; t < (along ? b : d) - 0.1; t += gap) {
          if (t < (along ? a : c) + 0.15) continue;
          const [x, z, w, l] = along ? [t, (c + d) / 2, low ? 0.12 : 0.016, d - c] : [(a + b) / 2, t, b - a, low ? 0.12 : 0.016]; // prettier-ignore
          if (low)
            p.box('paint', x, roof - 0.16, z, w, 0.16, l, '#8f948c', 0).box('paint', x, roof - 0.17, z, along ? 0.2 : w, 0.02, along ? l : 0.2, '#9a9f97', 0); // prettier-ignore
          else p.box('matte', x, roof - 0.006, z, w, 0.008, l, '#8d8674', 0);
        }
      };
      for (const [a, b, c, d] of r.deck < 2
        ? minusHoles(cover((x, z) => cell(r.deck, x, z) === i))
        : cover((x, z) => cell(r.deck, x, z) === i)) {
        // prettier-ignore
        beams(true, a, b, c, d);
        if (!low) beams(false, a, b, c, d);
      }
      const y = deckY(r.deck) + (r.tall ? DECK_H : 0) + 2.8;
      if (s.pipes) {
        // along both long walls, a hanger every few metres
        for (let k = 0; k < s.pipes; k++) {
          const side = k % 2 ? 1 : -1;
          const z = (side < 0 ? z0 : z1) - side * (0.2 + Math.floor(k / 2) * 0.17);
          const q = 0.045 + ((k * 7) % 3) * 0.018;
          // only where the room really is (stairwells are cut out of some)
          let a = null;
          for (let x = x0; x <= x1 + 0.01; x += 0.5) {
            const ok = x < x1 && cell(r.deck, x + 0.25, z) === i;
            if (ok && a === null) a = x;
            if (!ok && a !== null) {
              p.bar('paint', [a, y, z], [x, y, z], q, col[k % 5], 9);
              for (let h = a + 1; h < x; h += 2.4) p.box('iron', h, y - q - 0.01, z, 0.04, 0.16 + q, q * 2 + 0.05, '#6b7375', 0); // prettier-ignore
              a = null;
            }
          }
        }
        if (r.hall) p.box('grate', (x0 + x1) / 2, y - 0.02, 0.62, x1 - x0, 0.04, 0.34, '#8d9294', 0);
      }
      // portholes where a room has the hull behind its wall
      if (r.deck < 2 && !r.hall && !r.stair) {
        for (const [z, side] of [
          [z0, 1],
          [z1, -1],
        ]) {
          // prettier-ignore
          if (cell(r.deck, x0 + 1, z - side * 0.3) >= 0) continue;
          const n = Math.floor((x1 - x0) / 2.6);
          for (let k = 0; k < n; k++) {
            const x = x0 + ((k + 0.5) * (x1 - x0)) / n;
            if (cell(r.deck, x, z + side * 0.3) !== i || cell(r.deck, x, z - side * 0.3) >= 0) continue;
            const h = deckY(r.deck) + (r.tall ? 4.6 : 1.75);
            if (!r.tall && FURNITURE.some((f) => f.deck === r.deck && f.h > 1.5 && Math.abs(f.x - x) < f.w / 2 + 0.25 && Math.abs(f.z - z) < 1)) continue; // prettier-ignore
            p.ring('brass', x, h, z + side * 0.1, 0.21, 0.035, '#b08c48', { axis: 'z', seg: 26 });
            p.cyl('shine', x, h, z + side * 0.09, 0.2, 0.02, '#0b1420', { axis: 'z', seg: 24 });
            for (let b = 0; b < 6; b++) p.cyl('brass', x + Math.sin(b * 1.047) * 0.21, h + Math.cos(b * 1.047) * 0.21, z + side * 0.13, 0.014, 0.02, '#d9b468', { axis: 'z', seg: 6 }); // prettier-ignore
          }
        }
      }
    });
    // pictures and notices where a wall is bare
    let n = 0;
    for (const w of WALLS) {
      if (w.kind !== 'wall' || w.deck < 1 || w.b - w.a < 1.6 || w.y0 > deckY(w.deck) + 0.1 || w.y1 < deckY(w.deck) + 2.2) continue; // prettier-ignore
      for (const [side, r] of [
        [-1, w.ra],
        [1, w.rb],
      ]) {
        // prettier-ignore
        const o = PLACES[r];
        if (
          !o ||
          o.out ||
          o.tall ||
          o.stair ||
          ['galley', 'catwalk', 'cinema', 'gym', 'garden'].includes(o.id)
        )
          continue;
        const hull = (side < 0 ? w.rb : w.ra) < 0;
        if (hull && w.deck < 2) continue; // portholes
        const count = Math.max(1, Math.floor((w.b - w.a) / 3.4));
        for (let i = 0; i < count; i++) {
          const t = w.a + ((i + 0.5) * (w.b - w.a)) / count;
          const at = w.at + side * 0.09;
          const [x, z] = w.axis === 'x' ? [at, t] : [t, at];
          const off = (q, m) => Math.abs(q.x - x) < m && Math.abs(q.z - z) < m;
          if (STATIONS.some((q) => PLACES[r].id === q.room && off(q, 1.1))) continue;
          if (FURNITURE.some((f) => f.deck === w.deck && f.h > 1.2 && Math.abs(f.x - x) < f.w / 2 + 0.6 && Math.abs(f.z - z) < f.d / 2 + 0.6)) continue; // prettier-ignore
          const ry = w.axis === 'x' ? (side * PI) / 2 : side > 0 ? 0 : PI;
          const k = o.hall && n % 3 === 1 ? 5 : o.deck === 1 && n % 4 === 2 ? 6 : [0, 1, 4, 2, 3, 7][n % 6];
          const big = k === 2 || k === 5 ? [0.52, 0.66] : [0.98, 0.66];
          picture(pens[r], k, x, deckY(w.deck) + 1.72, z, ry, ...big);
          n++;
        }
      }
    }
    // a life ring and an extinguisher here and there
    for (const [id, x, z, ry] of [
      ['lower', -21, 1.4, PI],
      ['lower', -0.5, -1.4, 0],
      ['mainaft', -16, -1.4, 0],
      ['mainfore', 7.6, 1.4, PI],
      ['upper', -12, 1.4, PI],
      ['cargo', 14.12, 3, PI / 2],
      ['engine', -49.9, 3, PI / 2],
      ['mess', 1.8, -8.9, 0],
    ]) {
      // prettier-ignore
      const p = pens[roomIndex.get(id)];
      p.at(x, deckY(place(id).deck), z, ry);
      p.cyl('paint', 0, 0.75, 0.12, 0.075, 0.42, '#b3261b', { seg: 14 }).cyl('iron', 0, 1, 0.12, 0.03, 0.08, '#23282a').bar('rubber', [0, 1, 0.12], [0.12, 0.72, 0.18], 0.012, '#17191a'); // prettier-ignore
      p.box('matte', 0, 1.3, 0.012, 0.22, 0.22, 0.01, '#b3261b', 0);
      p.pop();
    }
  }

  /* ---------------- where jobs are done ---------------- */
  stations(pens) {
    const fuse = (p) => {
      p.box('paint', 0, 1.05, 0.06, 0.62, 0.86, 0.13, '#9aa29f', 0.015).box('paint', 0, 1.1, 0.13, 0.54, 0.74, 0.015, '#b6bcb8', 0.006); // prettier-ignore
      for (let i = 0; i < 6; i++) p.box('matte', -0.16 + (i % 3) * 0.16, 1.24 + Math.floor(i / 3) * 0.28, 0.145, 0.09, 0.16, 0.03, '#23282a', 0.006).box('plain', -0.16 + (i % 3) * 0.16, 1.32 + Math.floor(i / 3) * 0.28, 0.17, 0.03, 0.06, 0.03, '#e0dccd', 0.004); // prettier-ignore
      p.box('matte', 0, 1.82, 0.14, 0.3, 0.05, 0.004, '#d8b23a', 0).led(0.22, 1.82, 0.142, '#ffb040');
    };
    const valve = (p) => {
      p.bar('paint', [0, 0.1, 0.16], [0, 2.4, 0.16], 0.075, '#a5281e', 12);
      p.cyl('iron', 0, 1.2, 0.16, 0.13, 0.16, '#6b7375', { seg: 16 }).wheel(0, 1.2, 0.34, 0.2, '#c9a02a').dial(0, 1.62, 0.25, 0.11); // prettier-ignore
      p.bar('paint', [0, 0.6, 0.16], [0.5, 0.6, 0.16], 0.05, '#33688a', 9);
    };
    const kit = {
      fuseE: fuse,
      fuseS: fuse,
      fuseB: fuse,
      valveE: valve,
      valveP: valve,
      valveL: valve,
      breaker(p) {
        p.box('paint', 0, 0.5, 0.1, 1.3, 1.5, 0.2, '#8a6a24', 0.02).box('matte', 0, 0.62, 0.2, 1.16, 1.26, 0.02, '#23282a', 0.006); // prettier-ignore
        for (let i = 0; i < 6; i++) p.box('plain', -0.45 + i * 0.18, 0.95, 0.24, 0.07, 0.2, 0.07, '#a5281e', 0.012).led(-0.45 + i * 0.18, 1.35, 0.215, i % 2 ? '#46ff8c' : '#ff4030', 0.016); // prettier-ignore
        p.box('matte', 0, 1.6, 0.215, 0.9, 0.12, 0.006, '#d8b23a', 0);
      },
      sort(p) {
        p.box('paint', 0, 0, 0.2, 0.8, 1, 0.4, '#4d565a', 0.02);
        p.at(0, 1, 0.2, 0, 0.5).box('matte', 0, 0, 0, 0.74, 0.05, 0.44, '#23282a').at(0, 0.056, 0, 0, -PI / 2).screen(11, 0, 0, 0, 0.62, 0.34).pop().pop(); // prettier-ignore
      },
      chill(p) {
        p.box('paint', 0, 1.1, 0.05, 0.44, 0.6, 0.1, '#dfe6e8', 0.015).screen(2, 0, 1.52, 0.104, 0.32, 0.2).dial(0, 1.26, 0.11, 0.08); // prettier-ignore
      },
      lamp(p) {
        p.cyl('iron', 0, 0.6, 0, 0.05, 1.2, '#565d5f').cyl('paint', 0, 1.35, 0, 0.26, 0.42, '#6b7375', { axis: 'z', seg: 24 }).cyl('lamp', 0, 1.35, 0.215, 0.22, 0.02, '#fff0d8', { axis: 'z', seg: 24 }); // prettier-ignore
        for (let i = 0; i < 6; i++) p.box('iron', 0, 1.17 + i * 0.07, 0.235, 0.44, 0.012, 0.03, '#3a3f41', 0);
        p.bar('iron', [0.26, 1.35, 0], [0.4, 1.2, 0.1], 0.016, '#a5281e');
      },
      scrub(p) {
        p.cyl('paint', 0, 0.16, 0, 0.17, 0.32, '#33688a', { r2: 0.2, seg: 20 }).cyl('shine', 0, 0.29, 0, 0.18, 0.01, '#9fc0cc', { seg: 20 }); // prettier-ignore
        p.bar('wood', [0.05, 0.2, 0.02], [0.4, 1.5, -0.14], 0.016, '#a5764a').box('fabric', 0.02, 0.1, 0.02, 0.2, 0.14, 0.12, '#d9d2c0', 0.04); // prettier-ignore
      },
      trash(p) {
        p.cyl('chrome', 0, 0.36, 0.3, 0.24, 0.72, '#9aa2a5', { seg: 22 }).ball('chrome', 0, 0.74, 0.3, 0.24, '#aab2b5', new THREE.Vector3(1, 0.35, 1)); // prettier-ignore
        p.ball('rubber', 0.5, 0.2, 0.3, 0.24, '#17191a', new THREE.Vector3(1, 0.85, 0.9));
      },
      chute(p) {
        p.box('paint', 0, 0.75, 0.06, 0.8, 0.8, 0.12, '#8a958f', 0.02).at(0, 0.9, 0.14, 0, 0.16).box('sheet', 0, 0, 0, 0.62, 0.5, 0.04, '#c4553c', 0.01).box('iron', 0, 0.42, 0.05, 0.3, 0.04, 0.05, '#dfe3e3').pop(); // prettier-ignore
      },
      film(p) {
        p.box('iron', 0, 0, 0.3, 0.5, 0.95, 0.4, '#4b5255', 0.02).box(
          'matte',
          0,
          0.95,
          0.3,
          0.34,
          0.34,
          0.5,
          '#2a2e30',
          0.03,
        );
        for (const s of [-1, 1]) p.cyl('iron', 0.2, 1.42 + s * 0.02, 0.3 + s * 0.2, 0.17, 0.04, '#7a8183', { axis: 'x', seg: 26 }); // prettier-ignore
        p.cyl('chrome', -0.24, 1.12, 0.3, 0.06, 0.16, '#c0c5c7', { axis: 'x' });
      },
      bilgeB(p) {
        p.box('steel', 0, 0, 0.3, 1.1, 0.14, 0.6, '#3a4042').cyl('paint', -0.2, 0.42, 0.3, 0.25, 0.62, '#2f6f8f', { axis: 'x', seg: 18 }).cyl('paint', 0.3, 0.42, 0.3, 0.32, 0.24, '#a5281e', { axis: 'x', seg: 20 }); // prettier-ignore
        p.bar('iron', [0.3, 0.7, 0.3], [0.3, 1.25, 0.5], 0.028, '#c4c9c8').box('rubber', 0.3, 1.22, 0.5, 0.34, 0.05, 0.05, '#17191a'); // prettier-ignore
      },
      antenna(p) {
        p.box('paint', 0, 0.7, 0.1, 0.9, 1.2, 0.2, '#5a6468', 0.02).screen(3, -0.14, 1.56, 0.205, 0.5, 0.32);
        for (let i = 0; i < 3; i++) p.cyl('matte', -0.28 + i * 0.24, 1.14, 0.22, 0.06, 0.05, '#1c2022', { axis: 'z', seg: 18 }).box('plain', -0.28 + i * 0.24, 1.15, 0.25, 0.01, 0.05, 0.006, '#f1ece0', 0); // prettier-ignore
      },
    };
    const cool = (p) => p.wheel(0, 1.05, 1.24, 0.26, '#a5281e').bar('paint', [0, 1.05, 0.9], [0, 1.05, 1.2], 0.06, '#a5281e', 10); // prettier-ignore
    kit.coolP = kit.coolS = cool;
    for (const s of STATIONS) {
      if (!kit[s.id]) continue;
      const p = pens[roomIndex.get(s.room)];
      p.at(s.x, s.y, s.z, s.face);
      kit[s.id](p);
      p.pop();
    }
    // the cinema's screen
    const c = pens[roomIndex.get('cinema')];
    c.box('matte', 45.88, deckY(1) + 0.75, 3.75, 0.04, 1.8, 3.4, '#15181a', 0);
    c.screen(8, 45.85, deckY(1) + 1.65, 3.75, 3.2, 1.6, { ry: -PI / 2 });
  }

  /* ---------------- the open deck ---------------- */
  deckThings(pens, out) {
    const Y = deckY(2);
    // planking, cut round the deckhouses
    const inside = (x, z) => cell(2, x, z) >= 0;
    for (const id of ['aft', 'port', 'starboard', 'fore']) {
      const p = pens[roomIndex.get(id)];
      const mine = (x, z) => x > STERN - 0.5 && x < 55 && Math.abs(z) < beam(x) + 0.4 && !inside(x, z) && (id === 'aft' ? x < -30 : id === 'fore' ? x > 22 : x > -30 && x < 22 && (id === 'port' ? z < 0 : z > 0)); // prettier-ignore
      for (const [a, b, c, d] of cover(mine)) p.b.quad(mats.teak, [a, Y, d], [b, Y, d], [b, Y, c], [a, Y, c], '#a48a68'); // prettier-ignore
    }
    // rails
    for (const [x0, z0, x1, z1] of RAILS) {
      const mx = (x0 + x1) / 2;
      const p = pens[roomIndex.get(mx < -30 ? 'aft' : mx > 22 ? 'fore' : z0 < 0 ? 'port' : 'starboard')];
      const l = Math.hypot(x1 - x0, z1 - z0);
      for (const h of [0.3, 0.55, 0.8]) p.bar('paint', [x0, Y + h, z0], [x1, Y + h, z1], 0.013, '#e9e5da', 5);
      p.bar('gloss', [x0, Y + 1.08, z0], [x1, Y + 1.08, z1], 0.036, '#8a5a30', 8);
      const n = Math.max(1, Math.round(l / 1.5));
      for (let i = 0; i <= n; i++) p.bar('paint', [x0 + ((x1 - x0) * i) / n, Y, z0 + ((z1 - z0) * i) / n], [x0 + ((x1 - x0) * i) / n, Y + 1.06, z0 + ((z1 - z0) * i) / n], 0.022, '#e9e5da', 6); // prettier-ignore
    }
    // lifeboats hanging from their davits over the promenades
    for (const s of [-1, 1])
      for (const x of [-20, -8, 4, 16]) {
        const p = pens[roomIndex.get(s < 0 ? 'port' : 'starboard')];
        p.at(x, Y + 2.65, s * 9.9);
        this.lifeboat(p);
        p.pop();
        for (const e of [-2.4, 2.4]) {
          p.bar('paint', [x + e, Y, s * 9.4], [x + e, Y + 3.6, s * 9.3], 0.09, '#e9e5da', 10);
          p.bar('paint', [x + e, Y + 3.6, s * 9.3], [x + e, Y + 4.35, s * 9.9], 0.08, '#e9e5da', 10);
          p.bar('iron', [x + e, Y + 4.35, s * 9.9], [x + e, Y + 3.3, s * 9.9], 0.014, '#3a3f41', 5);
        }
      }
    // the roof of the deckhouse, the funnel and the bridge's top
    const R = Y + 2.9;
    out.box('paint', -4, R, 0, 52.6, 0.2, 12.6, '#dcd7c8', 0.03);
    out.box('paint', 40.5, R, 0, 7.4, 0.2, 3.4, '#dcd7c8', 0.03);
    out.box('paint', 18, R + 0.2, 0, 7, 0.5, 10, '#e9e5da', 0.03);
    const oval = new THREE.Vector3(1.5, 1, 1);
    const cyl = (r, h) => new THREE.CylinderGeometry(r * 0.94, r, h, 36);
    out.b.geo(mats.paint, cyl(1.7, 4.6), '#a5281e', -12, R + 2.5, 0, 0, 0, -0.08, oval);
    out.b.geo(mats.paint, cyl(1.73, 0.9), '#f1ece0', -12, R + 2.9, 0, 0, 0, -0.08, oval);
    out.b.geo(mats.matte, cyl(1.68, 0.7), '#17191a', -11.8, R + 4.95, 0, 0, 0, -0.08, oval);
    for (const [x, z] of [
      [-6, 3],
      [-6, -3],
      [-18, 3],
      [-18, -3],
      [2, 0],
    ])
      out.at(x, R + 0.2, z, PI / 2);
    PROPS.cowl(out);
    for (let i = 0; i < 5; i++) out.pop(); // prettier-ignore
    out.bar('paint', [17, R + 0.7, 0], [17, R + 5.4, 0], 0.13, '#e9e5da', 12);
    out.bar('iron', [17, R + 4.2, -1.8], [17, R + 4.2, 1.8], 0.05, '#c4c9c8');
    out
      .at(17, R + 4.6, 0, 0.7)
      .box('paint', 0, 0, 0, 2.4, 0.16, 0.2, '#e9e5da')
      .pop();
    out.led(17, R + 5.5, 0, '#ffffff', 0.09).led(18, Y + 3.2, 6.1, '#46ff8c', 0.07).led(18, Y + 3.2, -6.1, '#ff3020', 0.07); // prettier-ignore
    // strings of bulbs over the pool
    const a = pens[roomIndex.get('aft')];
    for (const z of [-5.6, 5.6]) {
      a.bar('paint', [-48, Y, z], [-48, Y + 3.4, z], 0.05, '#e9e5da', 8);
      let last = null;
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const q = [-48 + t * 17.8, Y + 3.3 - Math.sin(t * PI) * 0.75, z * (1 - t * 0.1)];
        if (last) a.bar('matte', last, q, 0.008, '#17191a', 4);
        if (i % 2) a.ball('lamp', q[0], q[1] - 0.06, q[2], 0.04, '#ffcf8a');
        last = q;
      }
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(7.3, 4.3), lightUp(REAL.water({ color: '#2f7f8c', waves: 0.35, rough: 0.05 }), { out: true })); // prettier-ignore
    pool.rotation.x = -PI / 2;
    pool.position.set(-40, Y + 0.47, 0);
    this.groups[roomIndex.get('aft')].add(pool);
  }
  lifeboat(p) {
    const n = 9;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = 0.95 * Math.sqrt(Math.max(0, 1 - ((t - 0.5) * 2) ** 4)) + 0.03;
      const x = (t - 0.5) * 6.4;
      for (const [k, h] of [[-1, 0.62], [-0.9, 0.1], [-0.45, -0.3], [0, -0.42], [0.45, -0.3], [0.9, 0.1], [1, 0.62]]) pos.push(x, h * (0.75 + 0.25 * w) + Math.abs(t - 0.5) * 0.3, k * w); // prettier-ignore
      if (i)
        for (let k = 0; k < 6; k++) {
          const a = (i - 1) * 7 + k;
          idx.push(a, a + 1, a + 8, a, a + 8, a + 7);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(3 * 7 + 3) > 0) {
      g.setIndex(idx.reverse());
      g.computeVertexNormals();
    }
    p.b.geo(mats.paint, g, '#e8e3d6');
    p.box('fabric', 0, 0.66, 0, 5.6, 0.22, 1.6, '#c4553c', 0.1);
    p.box('paint', 0, 0.5, 0.93, 4.4, 0.06, 0.05, '#a5281e').box(
      'paint',
      0,
      0.5,
      -0.93,
      4.4,
      0.06,
      0.05,
      '#a5281e',
    );
  }

  /** The hull outside: from the boat deck down into the sea, leaning out towards the bow. */
  hull() {
    const pos = [];
    const col = [];
    const idx = [];
    const rows = [[6.42, 1], [5.6, 0.99], [5.55, 0.99], [3.4, 0.93], [1.9, 0.86], [1.85, 0.86], [-1, 0.76]]; // prettier-ignore
    const shade = ['#e9e5da', '#e9e5da', '#16222e', '#16222e', '#16222e', '#7e2c22', '#7e2c22'].map((c) =>
      C(c),
    );
    const xs = [];
    for (let x = STERN - 0.6; x < 26; x += 4) xs.push(x);
    for (let x = 26; x < 55.9; x += 1.5) xs.push(x);
    xs.push(55.95);
    for (const s of [-1, 1]) {
      const base = pos.length / 3;
      xs.forEach((x, i) => {
        rows.forEach(([y, k], j) => {
          const [hx, hz] = hullAt(x, k);
          pos.push(hx, y, s * hz);
          col.push(shade[j].r, shade[j].g, shade[j].b);
          if (i && j) {
            const [a, b, c, d] = [base + (i - 1) * 7 + j - 1, base + i * 7 + j - 1, base + i * 7 + j, base + (i - 1) * 7 + j]; // prettier-ignore
            if (s > 0) idx.push(a, c, b, a, d, c);
            else idx.push(a, b, c, a, c, d);
          }
        });
      });
    }
    // the flat stern
    const q = pos.length / 3;
    for (const s of [-1, 1]) rows.forEach(([y], j) => (pos.push(STERN - 0.6, y, s * 10.25), col.push(shade[j].r, shade[j].g, shade[j].b))); // prettier-ignore
    for (let j = 1; j < 7; j++) idx.push(q + j - 1, q + 7 + j, q + 7 + j - 1, q + j - 1, q + j, q + 7 + j);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = lightUp(REAL.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide })), { out: true }); // prettier-ignore
    this.outer.add(new THREE.Mesh(g, m));
    // lit portholes in two rows
    const p = new Pen(new Batch());
    for (const s of [-1, 1])
      for (let x = -48; x < 36; x += 2.4)
        for (const y of [2.3, 4.85]) {
          const on = REAL.hash(Math.round(x * 10), y * 10 + s) > 0.3;
          const z = s * ((beam(x) + 0.25) * (x > 26 ? 0.95 : 1) + 0.01);
          p.cyl(on ? 'lamp' : 'shine', x, y, z, 0.2, 0.03, on ? '#8a6234' : '#0b1420', {
            axis: 'z',
            seg: 16,
          });
          p.ring('brass', x, y, z, 0.21, 0.03, '#b08c48', { axis: 'z', seg: 18 });
        }
    this.outer.add(p.b.build({ cast: false, receive: false }));
  }

  /* ---------------- the sea ---------------- */
  sea() {
    const N = 150;
    const pos = new Float32Array((N + 1) * (N + 1) * 3);
    const idx = [];
    const at = (i) => {
      const t = (i / N) * 2 - 1;
      return Math.sign(t) * (Math.abs(t) * 60 + Math.abs(t) ** 5 * 900);
    };
    for (let k = 0, o = 0; k <= N; k++)
      for (let i = 0; i <= N; i++, o += 3) {
        pos[o] = at(i);
        pos[o + 2] = at(k);
        if (i && k) {
          const a = (k - 1) * (N + 1) + i - 1;
          idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // prettier-ignore
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx);
    const ripple = REAL.water({}).normalMap;
    const m = new THREE.MeshStandardMaterial({ color: 0x06121a, roughness: 0.16, metalness: 0, normalMap: ripple, envMapIntensity: 1.5 }); // prettier-ignore
    const time = (this.seaTime = { value: 0 });
    const WAVE = `
float seaH( vec2 p ) { p.x += seaT * 7.0; return sin( p.x * 0.11 + p.y * 0.05 - seaT * 0.9 ) * 0.42 + sin( p.y * 0.17 - p.x * 0.06 + seaT * 1.1 ) * 0.27 + sin( p.x * 0.31 + p.y * 0.23 + seaT * 1.7 ) * 0.12 + sin( p.y * 0.47 - p.x * 0.29 - seaT * 2.1 ) * 0.06; }`;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.seaT = time;
      sh.uniforms.hullLine = { value: WATERLINE };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nuniform float seaT; varying vec3 vSea;${WAVE}`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3( position );
{ vec3 w = ( modelMatrix * vec4( position, 1.0 ) ).xyz; float f = 1.0 / ( 1.0 + length( w.xz ) * 0.006 ); transformed.y += seaH( w.xz ) * f; vSea = w; }`); // prettier-ignore
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float seaT; varying vec3 vSea;${WAVE}
uniform float hullLine[48];
float hullW( float x ) { float t = clamp( x - 14.0, 0.0, 46.99 ); int i = int( t ); return x < -50.6 ? 0.0 : mix( hullLine[i], hullLine[i + 1], t - float( i ) ); }`) // prettier-ignore
        .replace('#include <map_fragment>', `
float sEdge = abs( vSea.z ) - hullW( vSea.x );
if ( sEdge < -0.12 && vSea.x > -50.55 && vSea.x < 54.0 ) discard;
vec2 sP = vSea.xz + vec2( seaT * 7.0, 0.0 );
float sN = texture2D( normalMap, sP * vec2( 0.09, 0.16 ) ).x * 0.6 + texture2D( normalMap, sP * 0.31 + 0.3 ).y * 0.4;
// foam: along the side, thrown out from the bow, and the wake behind
float sF = smoothstep( 2.6, 0.0, sEdge ) * step( -51.0, vSea.x ) * smoothstep( 54.5, 50.0, vSea.x );
float sBow = smoothstep( 1.6, 0.0, abs( sEdge - ( 48.0 - vSea.x ) * 0.17 ) - 0.5 ) * smoothstep( -30.0, 30.0, vSea.x ) * step( vSea.x, 49.0 );
float sBack = -51.0 - vSea.x;
float sWake = sBack > 0.0 ? smoothstep( 9.0 + sBack * 0.1, 2.0, abs( vSea.z ) ) * exp( -sBack * 0.012 ) : 0.0;
float sCap = smoothstep( 0.52, 0.72, seaH( vSea.xz ) + sN * 0.25 - 0.1 ) * 0.5;
float sFoam = clamp( max( max( sF, sBow * 0.8 ), max( sWake * 0.9, sCap ) ) * smoothstep( 0.38, 0.62, sN + max( sF, sWake ) * 0.14 ), 0.0, 1.0 );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.7, 0.74 ), sFoam );`) // prettier-ignore
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, 0.8, sFoam );')
        .replace('#include <normal_fragment_maps>', `{
  float e = 0.6; float h0 = seaH( vSea.xz );
  vec2 d = vec2( seaH( vSea.xz + vec2( e, 0.0 ) ) - h0, seaH( vSea.xz + vec2( 0.0, e ) ) - h0 ) / e;
  vec3 a = texture2D( normalMap, sP * 0.13 + seaT * vec2( 0.01, 0.03 ) ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( normalMap, sP.yx * 0.31 - seaT * vec2( 0.02, 0.03 ) ).xyz * 2.0 - 1.0;
  float f = 1.0 / ( 1.0 + length( vSea.xz - cameraPosition.xz ) * 0.02 );
  vec3 n = normalize( vec3( -d.x + ( a.x + b.x ) * 0.42 * f, 1.0, -d.y + ( a.y + b.y ) * 0.42 * f ) );
  normal = normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz );
}`); // prettier-ignore
    };
    m.customProgramCacheKey = () => 'sea';
    const mesh = new THREE.Mesh(g, lightUp(m, { out: true }));
    mesh.position.y = 1.2;
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    this.outer.add(mesh);
    this.seaMesh = mesh;
  }

  /* ---------------- things that move ---------------- */
  makeDoors() {
    for (const d of DOORS) {
      if (d.open) continue;
      const p = new Pen(new Batch());
      const w = d.w - 0.1;
      const fine = d.deck === 2 && !PLACES[d.rooms[0]].out && !PLACES[d.rooms[1]].out;
      const c = d.deck === 0 ? '#7a8a86' : fine ? '#7a4a2a' : '#c4b896';
      p.box(fine ? 'gloss' : 'paint', 0, 0.01, 0, w, DOOR_H - 0.1, 0.055, c, 0.012);
      for (const z of [-1, 1]) {
        p.box(fine ? 'gloss' : 'paint', 0, 0.2, z * 0.03, w - 0.3, 0.7, 0.012, fine ? '#8a5a36' : c, 0.005);
        p.box('matte', 0, 1.02, z * 0.031, w, 0.1, 0.006, '#d8b23a', 0);
        for (let i = 0; i < 6; i++) p.at(-w / 2 + (i + 0.5) * (w / 6), 1.07, z * 0.035, 0, 0, 0.6).box('matte', 0, -0.05, 0, 0.06, 0.1, 0.004, '#17191a', 0).pop(); // prettier-ignore
        p.ring('chrome', 0, 1.62, z * 0.03, 0.17, 0.022, '#b8bec0', { axis: 'z', seg: 24 });
        p.cyl('shine', 0, 1.62, z * 0.026, 0.16, 0.012, '#1a262e', { axis: 'z', seg: 24 });
        p.box('chrome', w / 2 - 0.14, 0.95, z * 0.05, 0.03, 0.26, 0.03, '#c0c5c7');
      }
      const g = p.b.build({ cast: false, receive: false });
      const o = new THREE.Group();
      o.position.set(d.x, d.y, d.z);
      o.rotation.y = d.axis === 'x' ? PI / 2 : 0;
      o.userData.moves = g.userData.moves = true;
      o.add(g);
      g.position.x = d.w + 0.05; // slid away into the wall
      g.visible = false;
      this.outerless(o, d.rooms[0]);
      this.doors[d.i] = { g, d, k: 0, shut: false, w: d.w + 0.05 };
    }
  }
  outerless(o, room) {
    // shown with either room; the scene keeps it and show() switches it
    o.userData.rooms = [room];
    this.scene.add(o);
    this.loose ||= [];
    this.loose.push(o);
  }
  makeLids() {
    for (const d of DUCTS) {
      const frame = new Pen(new Batch());
      frame
        .box('iron', 0, 0, 0, 1, 0.02, 1, '#4d5558', 0)
        .box('matte', 0, 0.02, 0, 0.84, 0.004, 0.84, '#050607', 0);
      const f = frame.b.build({ cast: false, receive: false });
      f.position.set(d.x, d.y + 0.002, d.z);
      const lid = new Pen(new Batch());
      for (const s of [-1, 1]) lid.box('iron', s * 0.4, 0, 0.42, 0.07, 0.03, 0.86, '#8d9598').box('iron', 0, 0, 0.42 + s * 0.4, 0.84, 0.03, 0.07, '#8d9598'); // prettier-ignore
      for (let i = 0; i < 9; i++) lid.at(0, 0.004, 0.1 + i * 0.08, 0, 0.5).box('iron', 0, 0, 0, 0.76, 0.012, 0.055, '#767e81', 0).pop(); // prettier-ignore
      const g = lid.b.build({ cast: false, receive: false });
      g.position.set(d.x, d.y + 0.025, d.z - 0.42);
      g.userData.moves = true;
      this.groups[roomIndex.get(d.room)].add(f, g);
      this.lids[d.i] = { g, k: 0 };
    }
  }
  /** A hatch swings up and falls shut again. */
  flap(i) {
    if (this.lids[i]) this.lids[i].k = 1;
  }
  setDoors(list) {
    const shut = new Set(list);
    let any = '';
    for (const q of this.doors) {
      if (!q) continue;
      const now = shut.has(q.d.i);
      if (now !== q.shut) any = now ? 'shut' : any || 'open';
      q.shut = now;
    }
    return any;
  }

  /* ---------------- every frame ---------------- */
  /** Shows what can be seen from place i (and from the camera's own place, when that is another). */
  show(i, j = i) {
    const key = i * 100 + j;
    if (this.at === key || i < 0) return;
    this.at = key;
    const on = new Set([...SEEN[i], ...(j >= 0 ? SEEN[j] : [])]);
    this.groups.forEach((g, k) => (g.visible = on.has(k)));
    this.open = !!(SKY[i] || SKY[j]);
    this.outer.visible = this.open;
    this.on = on;
  }
  showAll() {
    this.at = -9;
    this.on = new Set(PLACES.map((_, i) => i));
    for (const g of this.groups) g.visible = true;
    this.open = this.outer.visible = true;
  }
  tick(dt) {
    this.seaTime.value += dt;
    for (const q of this.doors) {
      if (!q) continue;
      const to = q.shut ? 1 : 0;
      if (q.k !== to) {
        q.k = to > q.k ? Math.min(1, q.k + dt * 4.5) : Math.max(0, q.k - dt * 2.2);
        const e = q.k * q.k * (3 - 2 * q.k);
        q.g.position.x = q.w * (1 - e);
      }
      q.g.visible = q.k > 0.02 && (this.on.has(q.d.rooms[0]) || this.on.has(q.d.rooms[1]));
    }
    for (const l of this.lids)
      if (l && l.k > 0) {
        l.k = Math.max(0, l.k - dt * 1.5);
        l.g.rotation.x = -Math.sin(Math.min(1, l.k * 1.15) * PI) * 1.25;
      }
  }
  /** The lamps (0 off, 1 on) and the red emergency lamps. */
  lights(power, red) {
    if (power !== this.power) {
      this.power = power;
      mats.lamp.dim(0.004 + power);
      mats.screen.color.setScalar(0.12 + 1.38 * power);
      LIT.volPow.value = 0.012 + 0.988 * power;
    }
    if (red !== this.red) {
      this.red = red;
      mats.red.color.copy(C('#ff2a1c', 0.12 + red * 5));
      LIT.volRed.value = red * 0.5;
    }
  }
}
/** What the floor of a place sounds like underfoot. */
export const stepOf = (i) => {
  const r = PLACES[i];
  if (!r) return 'wood';
  if (r.out) return 'wood';
  const f = styleOf(r).f[0];
  return (
    { plate: 'metal', grate: 'metal', rust: 'metal', tiles: 'tile', carpet: 'soft', matte: 'soft' }[f] ||
    'wood'
  );
};
export { WINDOWS, BOW };
