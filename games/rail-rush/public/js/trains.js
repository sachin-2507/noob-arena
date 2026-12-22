// The rolling stock of Rail Rush, after real stainless steel metro cars: fluted sides, sliding doors, windows with the
// lit saloon behind them, a glazed cab end, bogies and all the boxes underneath. Built into a REAL.Batch with the
// front at z 0 (facing +z) and the car running back along -z; the roof is at TRAIN_H, where the runner runs.
import { TRAIN_H, TRAIN_LEN } from './data.js';

const PI = Math.PI;
const { vm } = REAL;
const HW = 1.24; // half the width
const FLOOR = 0.66; // the bottom of the body
const COVE = 0.27; // how far down the roof rounds off into the sides

/** What tells the lines apart. */
export const LINES = [
  { name: 'A', col: '#9c2320', dark: '#571412', dest: 'HARBOR TERMINAL', bullet: '#c0302a' },
  { name: '7', col: '#1d4c80', dark: '#102c4d', dest: 'NORTH YARDS', bullet: '#2461a3' },
  { name: 'G', col: '#24603f', dark: '#123423', dest: 'CANAL COURT', bullet: '#2f7d52' },
  { name: 'K', col: '#b85a16', dark: '#6b330c', dest: 'LIME STREET', bullet: '#d0691d' },
];

const once = new Map();
const keep = (k, f) => {
  if (!once.has(k)) once.set(k, f());
  return once.get(k);
};

/* ---------------- surfaces ---------------- */
// stainless steel rolled into flutes, four to a picture; and the same plate left plain
REAL.RECIPES.flute = {
  tile: 0.34,
  rough: 0.36,
  metal: 0.85,
  bump: 1.5,
  px(o, x, y) {
    const t = ((y % 128) / 128) * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(t) * 1.18) ** 2));
    const { streak, cloud, at } = REAL.noise;
    o.v = 0.66 + r * 0.2 + at(streak(), y * 2, x) * 0.08 + at(cloud(), x, y) * 0.06;
    o.h = r;
  },
};
const M = {
  flute: () => vm('flute', { macro: 0.1, foot: 0.32, rough: 0.4, metal: 0.72 }),
  plate: () => vm('steel', { macro: 0.1, rough: 0.36, metal: 0.78, tile: 1.4 }),
  paint: () => vm('paint', { macro: 0.1, rough: 0.34, metal: 0.05, foot: 0.25 }),
  frame: () => vm('plain', { rough: 0.55, metal: 0.55, macro: 0.2, foot: 0.4 }),
  rubber: () => vm('plain', { rough: 0.88 }),
  iron: () => vm('rust', { macro: 0.25, rough: 0.9, metal: 0.25 }),
  bright: () => vm('steel', { rough: 0.22, metal: 0.95 }),
};

/** What you see through the windows: a lit saloon with seats, poles and people, four different views. */
const saloon = () =>
  keep('saloon', () => {
    const W = 1024;
    const H = 192;
    const draw = (glow) => (g) => {
      const r = REAL.rng(77);
      for (let c = 0; c < 4; c++) {
        const x = c * 256;
        g.save();
        g.beginPath();
        g.rect(x, 0, 256, H);
        g.clip();
        const l = g.createLinearGradient(0, 0, 0, H);
        l.addColorStop(0, glow ? '#f4ecd6' : '#cfc9b8');
        l.addColorStop(0.16, glow ? '#c9c0a8' : '#a8a292');
        l.addColorStop(0.2, glow ? '#8d8a80' : '#7f7d76');
        l.addColorStop(1, glow ? '#3f3e3b' : '#3b3a38');
        g.fillStyle = l;
        g.fillRect(x, 0, 256, H);
        // the windows on the far side, and the advert cards above them
        g.fillStyle = glow ? '#0b0d10' : '#22282d';
        for (let i = 0; i < 2; i++) g.fillRect(x + 14 + i * 124, 56, 104, 62);
        for (let i = 0; i < 4; i++) {
          g.fillStyle = ['#8c3b2e', '#2f5673', '#a98b3a', '#3f6b4c', '#7b7468'][Math.floor(r() * 5)];
          g.fillRect(x + 10 + i * 62, 26, 54, 20);
          g.fillStyle = 'rgba(255,255,255,.55)';
          g.fillRect(x + 16 + i * 62, 31, 30, 3);
          g.fillRect(x + 16 + i * 62, 37, 20, 2);
        }
        // seats
        g.fillStyle = glow ? '#7a4a22' : '#6d4425';
        g.fillRect(x, 132, 256, 60);
        g.fillStyle = 'rgba(0,0,0,.35)';
        for (let i = 0; i < 6; i++) g.fillRect(x + 6 + i * 43, 132, 3, 60);
        // people: sitting and standing, a little out of focus
        g.filter = 'blur(1.6px)';
        const n = 2 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          const px = x + 26 + ((i + r() * 0.6) * 214) / n;
          const up = r() < 0.4;
          const y = up ? 52 : 92;
          const s = up ? 1.12 : 1;
          g.fillStyle = ['#23262b', '#3c4652', '#5d3b34', '#6b6a60', '#2f4237', '#837868'][
            Math.floor(r() * 6)
          ];
          g.beginPath();
          g.ellipse(px, y + 66 * s, 22 * s, 44 * s, 0, 0, 7);
          g.fill();
          g.fillStyle = ['#d8ab8a', '#a87450', '#6d4630', '#e6c1a4'][Math.floor(r() * 4)];
          g.beginPath();
          g.ellipse(px, y + 8, 10 * s, 13 * s, 0, 0, 7);
          g.fill();
          g.fillStyle = ['#17120f', '#3a2618', '#7a5a34', '#1d1d1f'][Math.floor(r() * 4)];
          g.beginPath();
          g.ellipse(px, y + 2, 11 * s, 9 * s, 0, PI, 0);
          g.fill();
        }
        g.filter = 'none';
        // poles
        g.fillStyle = glow ? '#d6d2c6' : '#b9b6ad';
        for (const p of [70, 188]) g.fillRect(x + p, 0, 4, H);
        // dirt running down the glass
        for (let i = 0; i < 16; i++) {
          g.fillStyle = `rgba(20,18,15,${0.03 + r() * 0.05})`;
          g.fillRect(x + r() * 256, 0, 2 + r() * 14, H);
        }
        g.restore();
      }
    };
    const m = new THREE.MeshStandardMaterial({
      map: REAL.canvas(W, H, draw(0)),
      emissiveMap: REAL.canvas(W, H, draw(1)),
      emissive: 0xffffff,
      emissiveIntensity: 0.62,
      roughness: 0.07,
      metalness: 0,
      envMapIntensity: 1.25,
      vertexColors: true,
    });
    m.color.setScalar(0.35);
    return REAL.patch(m);
  });
/** The driver's window: dark, with the cab just made out behind it. */
const windscreen = () => vm('plain', { rough: 0.05, env: 1.5 });

/** Signs on a car: line bullets, destinations and car numbers, one picture for all. */
const signs = () =>
  keep('signs', () => {
    const draw = (glow) => (g, W, H) => {
      g.fillStyle = glow ? '#000' : '#0b0b0c';
      g.fillRect(0, 0, W, H);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      LINES.forEach((l, i) => {
        const y = i * 64;
        g.fillStyle = l.bullet;
        g.beginPath();
        g.arc(32, y + 32, 29, 0, 7);
        g.fill();
        g.fillStyle = '#fff';
        g.font = '700 42px "Barlow Semi Condensed", Arial, sans-serif';
        g.fillText(l.name, 32, y + 34);
        // the destination in amber dots
        g.save();
        g.fillStyle = '#ff9b2e';
        g.font = '700 38px "Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif';
        g.fillText(l.dest, 246, y + 34, 330);
        g.fillStyle = glow ? 'rgba(0,0,0,.62)' : 'rgba(0,0,0,.5)';
        for (let x = 68; x < 424; x += 4) g.fillRect(x, y, 1.6, 64);
        for (let q = 0; q < 64; q += 4) g.fillRect(68, y + q, 356, 1.6);
        g.restore();
        if (!glow) {
          g.fillStyle = '#c9ccce';
          g.fillRect(428, y, 84, 64);
          g.fillStyle = '#1a1c1e';
          g.font = '600 34px "Barlow Semi Condensed", Arial, sans-serif';
          g.fillText(String(5104 + i * 737), 470, y + 34);
        }
      });
    };
    const m = new THREE.MeshStandardMaterial({
      map: REAL.canvas(512, 256, draw(0)),
      emissiveMap: REAL.canvas(512, 256, draw(1)),
      emissive: 0xffffff,
      emissiveIntensity: 1.7,
      roughness: 0.3,
      vertexColors: true,
    });
    return REAL.patch(m);
  });
const signUV = (line, a, b) => [a / 512, 1 - (line * 64 + 63) / 256, b / 512, 1 - (line * 64 + 1) / 256];

/** Painted pieces, as they turn up on parked trains and on walls: four in one picture. */
export const graffiti = () =>
  keep('graffiti', () => {
    const words = [
      ['RUSH', ['#e8e4da', '#d64a2f', '#7a1d14'], '#141414', '#f2c14b'],
      ['ZEPH', ['#cfe8e4', '#2f8f8a', '#0f3f45'], '#101820', '#e8e4da'],
      ['7RAIN', ['#f0d9a0', '#c98a1e', '#5a3208'], '#1a1210', '#d9e2e6'],
      ['KOLT', ['#e6d5e2', '#8d3f68', '#3a1230'], '#120a10', '#9fd0c4'],
    ];
    const t = REAL.cutout(
      1024,
      512,
      (g) => {
        const r = REAL.rng(9);
        words.forEach(([w, cols, line, hi], k) => {
          const X = (k % 2) * 512 + 256;
          const Y = Math.floor(k / 2) * 256 + 134;
          // a cloud of mist behind, then drips
          for (let i = 0; i < 60; i++) {
            const a = r() * 6.28;
            const q = r();
            const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
            G.addColorStop(0, `${cols[1]}38`);
            G.addColorStop(1, `${cols[1]}00`);
            g.save();
            g.translate(X + Math.cos(a) * 170 * q, Y + Math.sin(a) * 66 * q);
            g.scale(60, 40);
            g.fillStyle = G;
            g.fillRect(-1, -1, 2, 2);
            g.restore();
          }
          const n = w.length;
          const step = Math.min(118, 430 / n);
          const each = (f) => {
            for (let i = 0; i < n; i++) {
              g.save();
              g.translate(X + (i - (n - 1) / 2) * step, Y + Math.sin(i * 2.1 + k) * 12);
              g.rotate(Math.sin(i * 1.7 + k * 2) * 0.13);
              g.transform(1, 0, -0.14, 1, 0, 0);
              f(w[i]);
              g.restore();
            }
          };
          g.font = '900 172px "Arial Black", Impact, sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.lineJoin = 'round';
          // the block shadow, the outline, the fill with its fade, the shine
          for (let d = 14; d > 0; d -= 2)
            each((c) => {
              g.strokeStyle = g.fillStyle = cols[2];
              g.lineWidth = 20;
              g.strokeText(c, -d, d);
            });
          each((c) => {
            g.strokeStyle = hi;
            g.lineWidth = 27;
            g.strokeText(c, 0, 0);
          });
          each((c) => {
            g.strokeStyle = line;
            g.lineWidth = 19;
            g.strokeText(c, 0, 0);
          });
          each((c) => {
            const G = g.createLinearGradient(0, -70, 0, 70);
            G.addColorStop(0, cols[0]);
            G.addColorStop(0.5, cols[1]);
            G.addColorStop(1, cols[2]);
            g.fillStyle = G;
            g.fillText(c, 0, 0);
            g.strokeStyle = 'rgba(255,255,255,.75)';
            g.lineWidth = 3.5;
            g.save();
            g.clip?.();
            g.restore();
            g.beginPath();
            g.arc(-22, -34, 11, 3.4, 5.2);
            g.stroke();
          });
          for (let i = 0; i < 9; i++) {
            const x = X - 200 + r() * 400;
            g.strokeStyle = r() < 0.5 ? cols[1] : cols[2];
            g.lineWidth = 2.5 + r() * 2;
            g.beginPath();
            g.moveTo(x, Y + 50);
            g.lineTo(x, Y + 74 + r() * 40);
            g.stroke();
          }
        });
      },
      [70, 50, 40],
    );
    const m = new THREE.MeshStandardMaterial({
      map: t,
      transparent: true,
      depthWrite: false,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexColors: true,
    });
    m.userData.noShadow = true;
    return REAL.patch(m);
  });
/** One piece of it (0..3) on a wall: centre, width and height, facing along ry. */
export function piece(b, k, x, y, z, ry, w, h, color = '#d8d4cc') {
  const [u, v] = [(k % 2) * 0.5, k < 2 ? 0.5 : 0];
  b.at(x, y, z, ry);
  b.quad(graffiti(), [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], color, [
    u + 0.004,
    v + 0.004,
    u + 0.496,
    v + 0.496,
  ]);
  b.pop();
}

/* ---------------- the running gear ---------------- */
const wheelGeo = () =>
  keep('wheel', () => {
    const p = [
      [0.07, -0.07],
      [0.12, -0.06],
      [0.14, -0.02],
      [0.25, -0.03],
      [0.27, -0.065],
      [0.32, -0.065],
      [0.325, 0.045],
      [0.352, 0.05],
      [0.352, 0.075],
      [0.27, 0.075],
      [0.25, 0.03],
      [0.14, 0.03],
      [0.12, 0.07],
      [0, 0.07],
    ];
    return new THREE.LatheGeometry(
      p.map(([r, y]) => new THREE.Vector2(r, y)),
      REAL.LOW ? 14 : 24,
    ).rotateZ(PI / 2);
  });
function bogie(b, z) {
  const I = M.iron();
  const F = M.frame();
  const dk = '#3f3a35';
  b.at(0, 0, z);
  for (const wz of [-0.78, 0.78]) {
    for (const s of [-1, 1]) b.geo(M.bright(), wheelGeo(), '#8d9092', s * 0.72, 0.47, wz, s > 0 ? PI : 0);
    b.cyl(F, 0, 0.47, wz, 0.06, 0.06, 1.44, dk, 8, 0, PI / 2);
    b.cyl(F, 0.16, 0.47, wz, 0.2, 0.2, 0.34, '#2c2a28', 12, 0, PI / 2); // the motor's gearbox
    for (const s of [-1, 1]) {
      b.box(I, s * 0.96, 0.47, wz, 0.13, 0.24, 0.26, '#6a625a'); // axle box and its cover
      b.cyl(F, s * 1.035, 0.47, wz, 0.085, 0.085, 0.03, '#4c4946', 10, 0, PI / 2);
      for (const d of [-0.17, 0.17])
        b.geo(
          F,
          keep('spring', () => new THREE.TubeGeometry(new Coil(0.05, 0.17, 4), REAL.LOW ? 24 : 48, 0.013, 5)),
          '#50504e',
          s * 0.96,
          0.58,
          wz + d,
        );
    }
  }
  for (const s of [-1, 1]) {
    // the side frame, dropped in the middle, with the brake cylinder hung on it
    b.box(I, s * 0.96, 0.7, 0, 0.13, 0.13, 2.2, '#6a625a');
    b.box(I, s * 0.96, 0.57, 0, 0.12, 0.2, 0.8, '#625a52');
    b.cyl(F, s * 1.02, 0.6, 0, 0.13, 0.13, 0.3, '#33302d', 12); // air spring
    b.cyl(F, s * 1.04, 0.52, 0.42, 0.055, 0.055, 0.24, '#57534e', 8, PI / 2);
    for (const wz of [-0.4, 0.4]) b.box(F, s * 0.74, 0.47, wz, 0.1, 0.22, 0.07, '#4a4541');
    // the shoe that runs on the third rail
    b.box(M.rubber(), s * 1.12, 0.33, 0, 0.16, 0.04, 0.7, '#6b5638');
    b.box(I, s * 1.2, 0.3, 0, 0.12, 0.04, 0.24, '#8a8178');
  }
  b.pop();
}
class Coil extends THREE.Curve {
  constructor(r, h, n) {
    super();
    Object.assign(this, { r, h, n });
  }
  getPoint(t, o = new THREE.Vector3()) {
    const a = t * this.n * PI * 2;
    return o.set(Math.cos(a) * this.r, t * this.h - this.h / 2, Math.sin(a) * this.r);
  }
}

/* ---------------- the body ---------------- */
/** A ring of points round the car from the bottom of one side over the roof to the other: [x, y, nx, ny][]. */
const roofRing = keep('ring', () => {
  const out = [];
  const n = REAL.LOW ? 4 : 7;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (PI / 2);
    out.push([HW - 0.34 + Math.cos(a) * 0.34, TRAIN_H - COVE + Math.sin(a) * COVE, Math.cos(a), Math.sin(a)]);
  }
  return out;
});
/** A strip of the outside between two heights, from z a to z b, on one side. */
function skin(b, m, s, y0, y1, z0, z1, color, x = HW) {
  if (s > 0) b.quad(m, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], color);
  else b.quad(m, [-x, y0, z1], [-x, y0, z0], [-x, y1, z0], [-x, y1, z1], color);
}
const WIN = [1.62, 2.42]; // the windows, from and to
const DOORS = [-3.55, -9, -14.45];

/**
 * One car. o: line (0..3), lit (headlamps on), art (a painted side: 0..3), plainEnd (no cab at the front: a closed
 * steel end), detail (false: only the outside shell, for trains far off on the side tracks).
 */
export function car(b, o = {}) {
  const L = LINES[o.line || 0];
  const [F, P, C, K, R] = [M.flute(), M.plate(), M.paint(), M.frame(), M.rubber()];
  const st = '#c6cacc';
  const len = o.len || TRAIN_LEN;
  const zb = -len;
  const cr = 0.2; // the rounded corners at both ends
  const [w0, w1] = WIN;
  const rnd = REAL.rng(17 + (o.line || 0) * 5);

  for (const s of [-1, 1]) {
    // below and above the windows
    skin(b, F, s, FLOOR, 1.36, -cr, zb + cr, st);
    skin(b, C, s, 1.36, 1.5, -cr, zb + cr, L.col, HW + 0.004);
    skin(b, P, s, 1.5, w0, -cr, zb + cr, st);
    skin(b, P, s, w1, 2.6, -cr, zb + cr, st);
    skin(b, F, s, 2.6, TRAIN_H - COVE, -cr, zb + cr, st);
    b.box(P, s * (HW + 0.012), 1.36, (zb - 0) / 2, 0.02, 0.03, len - 2 * cr, '#aeb2b4');
    b.box(P, s * (HW + 0.012), 1.5, (zb - 0) / 2, 0.02, 0.03, len - 2 * cr, '#aeb2b4');
    b.box(K, s * (HW - 0.05), FLOOR - 0.04, zb / 2, 0.1, 0.14, len - 0.3, '#3c3d3e'); // the sill
    // the window band: posts between, glass a little way in
    let z = -cr;
    const glass = (z0, z1) => {
      const x = HW - 0.035;
      skin(b, R, s, w0, w1, z0, z1, '#17181a', HW - 0.05);
      const k = Math.floor(rnd() * 4);
      const u0 = k / 4 + 0.004;
      const u1 = u0 + 0.242 * Math.min(1, (z0 - z1) / 1.7);
      const g = 0.045;
      const [a, c, e, f] = [z0 - g, z1 + g, w0 + g, w1 - g];
      if (s > 0)
        b.quad(saloon(), [x, e, a], [x, e, c], [x, f, c], [x, f, a], '#ffffff', [u0, 0.02, u1, 0.98]);
      else b.quad(saloon(), [-x, e, c], [-x, e, a], [-x, f, a], [-x, f, c], '#ffffff', [u1, 0.02, u0, 0.98]);
      // the rail across the opening part, and the rubber's shine along the bottom
      b.box(P, s * (x + 0.008), w1 - 0.24, (z0 + z1) / 2, 0.016, 0.022, z0 - z1 - 0.09, '#9ea3a5');
      b.box(P, s * HW, w0 - 0.012, (z0 + z1) / 2, 0.03, 0.024, z0 - z1 + 0.05, '#d0d4d5');
    };
    const post = (z0, z1) => skin(b, P, s, w0, w1, z0, z1, st);
    for (const d of [...DOORS, null]) {
      const to = d === null ? zb + cr : d + 0.72;
      const run = z - to;
      const n = Math.max(1, Math.round(run / 1.75));
      const g = 0.2;
      const w = (run - g * (n + 1)) / n;
      for (let i = 0; i < n; i++) {
        post(z, z - g);
        glass(z - g, z - g - w);
        z -= g + w;
      }
      post(z, to);
      z = to;
      if (d === null) break;
      // a pair of sliding doors, set in, with their windows, the step plate and the guard strip over them
      const dx = HW - 0.055;
      const [a, c] = [d + 0.72, d - 0.72];
      b.box(K, s * (HW - 0.02), 2.5, d, 0.05, 0.06, 1.5, '#55595b');
      skin(b, R, s, FLOOR, 2.5, a, c, '#1a1b1d', dx - 0.012);
      for (const q of [0, 1]) {
        const e0 = q ? d - 0.012 : a - 0.02;
        const e1 = q ? c + 0.02 : d + 0.012;
        const mid = (e0 + e1) / 2;
        skin(b, P, s, FLOOR + 0.03, 2.47, e0, e1, '#d3d7d9', dx);
        skin(b, C, s, 1.36, 1.5, e0, e1, L.col, dx + 0.004);
        skin(b, R, s, 1.6, 2.32, mid + 0.21, mid - 0.21, '#131416', dx + 0.005);
        const u = Math.floor(rnd() * 4) / 4 + 0.05;
        const uv = [u, 0.1, u + 0.08, 0.95];
        const gx = dx + 0.009;
        if (s > 0)
          b.quad(
            saloon(),
            [gx, 1.63, mid + 0.18],
            [gx, 1.63, mid - 0.18],
            [gx, 2.29, mid - 0.18],
            [gx, 2.29, mid + 0.18],
            '#ffffff',
            uv,
          );
        else
          b.quad(
            saloon(),
            [-gx, 1.63, mid - 0.18],
            [-gx, 1.63, mid + 0.18],
            [-gx, 2.29, mid + 0.18],
            [-gx, 2.29, mid - 0.18],
            '#ffffff',
            uv,
          );
      }
      b.box(P, s * (HW + 0.02), FLOOR + 0.02, d, 0.1, 0.035, 1.5, '#8e9294');
      for (const e of [a, c])
        b.box(P, s * (HW - 0.02), (FLOOR + 2.5) / 2, e, 0.07, 2.5 - FLOOR, 0.035, '#b4b8ba');
      b.box(REAL.glowMat(1.2), s * (HW + 0.012), 2.68, d, 0.03, 0.05, 0.09, o.lit ? '#ffb050' : '#7a2a12');
    }
    // the destination on the side, the number by the end, rows of rivets
    const sg = (z0, w, h, y, a, c) => {
      const x = HW + 0.006;
      const uv = signUV(o.line || 0, a, c);
      if (s > 0) b.quad(signs(), [x, y, z0], [x, y, z0 - w], [x, y + h, z0 - w], [x, y + h, z0], null, uv);
      else b.quad(signs(), [-x, y, z0 - w], [-x, y, z0], [-x, y + h, z0], [-x, y + h, z0 - w], null, uv);
    };
    sg(-5.6, 1.3, 0.22, 2.64, 68, 424);
    sg(-0.6, 0.42, 0.2, 1.06, 429, 511);
    sg(zb + 1.1, 0.42, 0.2, 1.06, 429, 511);
    if (!REAL.LOW)
      for (let q = -0.5; q > zb + 0.4; q -= 0.28)
        b.box(P, s * (HW + 0.004), 2.555, q, 0.012, 0.018, 0.018, '#e2e5e6', s > 0 ? 'x' : 'X');
    if (o.art !== undefined)
      piece(b, (o.art + (s > 0 ? 0 : 1)) % 4, s * (HW + 0.02), 1.55, -7.2, (s * PI) / 2, 5.6, 1.9);
  }

  // the roof: the rounded edge, the crown with its ribs, and what stands on it (all of it low, to run on)
  const ring = roofRing;
  for (const s of [-1, 1])
    for (let i = 0; i < ring.length - 1; i++) {
      const [p, q] = [ring[i], ring[i + 1]];
      const A = [s * p[0], p[1]];
      const B = [s * q[0], q[1]];
      if (s > 0) b.quad(P, [...A, 0], [...A, zb], [...B, zb], [...B, 0], '#a7abad');
      else b.quad(P, [...A, zb], [...A, 0], [...B, 0], [...B, zb], '#a7abad');
    }
  const rx = HW - 0.34;
  const T = vm('metalPlate', { macro: 0.2, tile: 1.1, metal: 0.35, rough: 0.9 });
  b.quad(T, [-rx, TRAIN_H, 0], [rx, TRAIN_H, 0], [rx, TRAIN_H, zb], [-rx, TRAIN_H, zb], '#9a9c9b');
  for (let z = -0.6; z > zb + 0.4; z -= 1.12)
    b.box(P, 0, TRAIN_H + 0.004, z, rx * 2 + 0.2, 0.02, 0.05, '#b2b5b5');
  for (const s of [-1, 1]) b.box(P, s * 0.86, TRAIN_H + 0.02, zb / 2, 0.035, 0.05, len - 0.6, '#8e9192');
  for (const z of [-5.2, -12.8]) {
    // an air conditioner let into the roof: its lid, two fans under wire guards, the intake louvres
    b.box(C, 0, TRAIN_H + 0.03, z, 1.5, 0.08, 2.7, '#8f9493', 'y');
    for (const d of [-0.62, 0.62]) {
      b.cyl(K, 0, TRAIN_H + 0.076, z + d, 0.43, 0.43, 0.015, '#101213', 20);
      for (let i = 0; i < 6; i++)
        b.geo(
          K,
          keep('blade', () => new THREE.BoxGeometry(0.36, 0.01, 0.13).translate(0.22, 0, 0)),
          '#3a3d3f',
          0,
          TRAIN_H + 0.084,
          z + d,
          (i / 6) * PI * 2,
        );
      for (const r of [0.16, 0.3, 0.43])
        b.geo(
          P,
          keep(`guard${r}`, () => new THREE.TorusGeometry(r, 0.009, 4, REAL.LOW ? 14 : 26).rotateX(PI / 2)),
          '#b9bcbc',
          0,
          TRAIN_H + 0.1,
          z + d,
        );
    }
    for (let i = 0; i < 5; i++)
      b.box(K, 0, TRAIN_H + 0.076, z - 0.13 + i * 0.065, 1.2, 0.012, 0.03, '#2b2e30');
  }
  b.cyl(P, 0.5, TRAIN_H + 0.05, -9, 0.045, 0.045, 0.1, '#5d6163', 10);
  b.box(C, -0.5, TRAIN_H + 0.04, -9.2, 0.3, 0.09, 0.5, '#4d5254', 'y');

  // the ends
  end(b, L, o, 0, 1);
  end(b, L, { ...o, lit: false, back: true }, zb, -1);

  // below the floor
  b.box(K, 0, FLOOR + 0.02, zb / 2, 2.3, 0.08, len - 0.3, '#1b1a19');
  if (o.detail !== false) {
    bogie(b, -2.9);
    bogie(b, zb + 2.9);
    const box = (z, l, h, col, x = 0.62, w = 0.9) => {
      for (const s of [-1, 1]) {
        b.box(K, s * x, FLOOR - 0.04 - h / 2, z, w, h, l, col);
        b.box(P, s * (x + w / 2 + 0.005), FLOOR - 0.04 - h / 2, z, 0.012, h * 0.8, l * 0.9, '#4d4c4a');
        for (const q of [-0.35, 0.35])
          b.box(K, s * (x + w / 2 + 0.014), FLOOR - 0.1, z + q * l, 0.02, 0.05, 0.08, '#77746f');
      }
    };
    box(-5.6, 1.1, 0.4, '#35332f');
    box(-7.3, 1.7, 0.36, '#3d3a35');
    box(-10.6, 1.4, 0.42, '#312f2c');
    box(-12.3, 1.1, 0.34, '#3a3732');
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) b.box(K, s * 1.0, 0.42, -8.65 - i * 0.12, 0.1, 0.34, 0.03, '#58524b'); // resistor grid
      b.cyl(K, s * 0.5, 0.42, -9.1, 0.14, 0.14, 1.1, '#46423d', 12, PI / 2); // air tank
      b.bar(K, [s * 1.12, 0.56, -4.4], [s * 1.12, 0.56, zb + 4.4], 0.02, '#4a4743');
    }
  }
}

/** One end of a car, at z, facing dir (1: +z). */
function end(b, L, o, z, dir) {
  const [F, P, C, K, R] = [M.flute(), M.plate(), M.paint(), M.frame(), M.rubber()];
  b.at(0, 0, z, dir > 0 ? 0 : PI);
  const cr = 0.2;
  const top = TRAIN_H - COVE;
  const cab = !o.plainEnd;
  const col = cab ? L.col : '#b9bdbf';
  // the rounded corners
  const n = REAL.LOW ? 3 : 5;
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const p = (k) => {
        const a = (k / n) * (PI / 2);
        return [s * (HW - cr + Math.cos(a) * cr), -cr + Math.sin(a) * cr];
      };
      const [A, B] = [p(i), p(i + 1)];
      for (const [y0, y1, m, c] of [
        [FLOOR, 1.36, F, '#c6cacc'],
        [1.36, 1.5, C, L.col],
        [1.5, top, P, '#c6cacc'],
      ])
        if (s > 0) b.quad(m, [B[0], y0, B[1]], [A[0], y0, A[1]], [A[0], y1, A[1]], [B[0], y1, B[1]], c);
        else b.quad(m, [A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], c);
    }
  const X = HW - cr;
  const face = (m, x0, y0, x1, y1, c, d = 0) =>
    b.quad(m, [x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d], c);
  // the flat of the end, in panels round the glass
  face(C, -X, FLOOR, X, 1.5, col);
  face(P, -X, 1.5, X, 1.66, '#c6cacc');
  face(C, -X, 2.5, X, top, L.dark);
  // the domed top, up to the roof line
  const ring = roofRing;
  for (let i = 0; i < ring.length - 1; i++) {
    const [p, q] = [ring[i], ring[i + 1]];
    b.quad(C, [-p[0], p[1], 0], [p[0], p[1], 0], [q[0], q[1], 0], [-q[0], q[1], 0], L.dark);
  }
  for (const s of [-1, 1]) face(C, s > 0 ? X : -HW, top - 0.01, s > 0 ? HW : -X, top, L.dark);
  // three openings: a windscreen either side of the door through to the next car
  face(R, -X, 1.66, X, 2.5, '#101113');
  const W = windscreen();
  for (const s of [-1, 1]) {
    const [a, c] = s > 0 ? [0.4, X - 0.03] : [-X + 0.03, -0.4];
    face(W, a + 0.03, 1.7, c - 0.03, 2.46, '#12191d', 0.012);
    b.box(R, (a + c) / 2, 1.68, 0.02, c - a, 0.04, 0.05, '#0d0e0f');
    b.box(R, (a + c) / 2, 2.48, 0.02, c - a, 0.04, 0.05, '#0d0e0f');
    for (const e of [a, c]) b.box(R, e, 2.08, 0.02, 0.04, 0.84, 0.05, '#0d0e0f');
    if (cab) {
      // wipers
      b.bar(K, [s * 0.62, 1.7, 0.05], [s * 0.86, 2.2, 0.045], 0.011, '#0b0c0d', 5);
      b.bar(R, [s * 0.77, 1.86, 0.035], [s * 0.93, 2.4, 0.035], 0.012, '#0b0c0d', 5);
      b.cyl(K, s * 0.62, 1.67, 0.05, 0.03, 0.03, 0.05, '#2b2d2f', 8, PI / 2);
      // a sun blind pulled halfway down on the driver's side
      if (s > 0) face(R, a + 0.04, 2.24, c - 0.04, 2.45, '#3b3d3c', 0.014);
    }
  }
  // the end door
  b.box(P, 0, 1.6, 0.012, 0.72, 1.84, 0.03, '#b9bdbf', 'zy');
  face(R, -0.25, 1.72, 0.25, 2.44, '#101113', 0.03);
  face(W, -0.22, 1.75, 0.22, 2.41, '#161d21', 0.034);
  b.box(P, 0.29, 1.5, 0.05, 0.03, 0.18, 0.04, '#e0e3e4');
  for (const y of [0.98, 1.24]) b.box(P, 0, y, 0.032, 0.6, 0.02, 0.012, '#989c9e');
  // grab rails, safety chains, the ribbed buffer that keeps cars from climbing each other
  for (const s of [-1, 1]) {
    b.bar(P, [s * 0.44, 0.95, 0.07], [s * 0.44, 1.56, 0.07], 0.013, '#dfe2e3', 6);
    for (const y of [0.95, 1.56]) b.bar(P, [s * 0.44, y, 0], [s * 0.44, y, 0.07], 0.012, '#dfe2e3', 5);
    b.bar(P, [s * 1.1, 1.72, 0.05], [s * 1.1, 2.4, 0.05], 0.012, '#dfe2e3', 6);
  }
  for (let i = 0; i < 3; i++) b.box(K, 0, FLOOR - 0.02 + i * 0.075, 0.07, 1.9, 0.045, 0.16, '#4b4e50');
  b.box(K, 0, FLOOR + 0.05, 0.03, 1.96, 0.24, 0.08, '#2b2d2f');
  // coupler, hoses and the step plates
  b.box(M.iron(), 0, 0.46, 0.05, 0.26, 0.2, 0.5, '#5b534b');
  b.box(M.iron(), 0, 0.46, 0.3, 0.38, 0.3, 0.12, '#6b6259');
  b.cyl(M.bright(), 0, 0.5, 0.37, 0.07, 0.07, 0.03, '#8b8d8f', 10, PI / 2);
  for (const s of [-1, 1]) {
    b.geo(
      R,
      keep(
        'hose',
        () =>
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3([
              new THREE.Vector3(0, 0.62, 0.04),
              new THREE.Vector3(0.02, 0.44, 0.18),
              new THREE.Vector3(0.05, 0.3, 0.2),
              new THREE.Vector3(0.08, 0.34, 0.16),
            ]),
            10,
            0.022,
            6,
          ),
      ),
      '#141415',
      s * 0.34,
      0,
      0,
      s > 0 ? 0 : PI * 0.12,
    );
    b.box(K, s * 0.86, 0.36, 0.05, 0.34, 0.03, 0.2, '#56524c');
    b.box(K, s * 0.86, 0.48, -0.02, 0.03, 0.26, 0.05, '#4a4641');
  }
  // the lamps: a pair of white ones over a pair of red, in round bezels
  const G = REAL.glowMat(o.lit ? 6 : 1);
  for (const s of [-1, 1]) {
    b.box(K, s * 0.76, 1.17, 0.015, 0.4, 0.2, 0.05, '#2a2c2e');
    for (const [dx, c, rr] of [
      [-0.09 * s, o.lit ? '#fff4d8' : '#a9aca9', 0.075],
      [0.1 * s, o.lit ? '#401010' : o.back ? '#a81410' : '#b8201a', 0.06],
    ]) {
      b.cyl(P, s * 0.76 + dx, 1.17, 0.045, rr + 0.016, rr + 0.016, 0.03, '#c9cccd', 16, PI / 2);
      b.cyl(c === '#a9aca9' ? W : G, s * 0.76 + dx, 1.17, 0.056, rr, rr, 0.03, c, 16, PI / 2);
    }
  }
  if (cab) {
    // the line's bullet and the destination over the windscreens
    const uv = (a, c) => signUV(o.line || 0, a, c);
    b.box(K, 0, 2.72, 0.01, 1.62, 0.28, 0.04, '#0c0d0e');
    b.quad(
      signs(),
      [-0.78, 2.6, 0.034],
      [-0.54, 2.6, 0.034],
      [-0.54, 2.84, 0.034],
      [-0.78, 2.84, 0.034],
      null,
      uv(1, 63),
    );
    b.quad(
      signs(),
      [-0.48, 2.61, 0.034],
      [0.78, 2.61, 0.034],
      [0.78, 2.83, 0.034],
      [-0.48, 2.83, 0.034],
      null,
      uv(68, 424),
    );
    b.quad(
      signs(),
      [0.52, 0.86, 0.004],
      [0.94, 0.86, 0.004],
      [0.94, 1.03, 0.004],
      [0.52, 1.03, 0.004],
      null,
      uv(429, 511),
    );
  }
  b.pop();
}
