// The motorcycles. Everything a grand prix bike has is modelled in metres with shell.js: fairings, wings and ducts,
// a V4 or an inline four with its exhausts, frame, forks, swingarm, carbon brakes, slicks, levers and a working dash.
// A type is modelled once; a bike is that model in its own livery (painted on a canvas), with springs, wheels and
// steering that move. Forward is +z, the rider's left is +x, the ground is y = 0 halfway between the wheels.
import { Shell, M, lin } from './shell.js';
import { sharpAll } from './mask.js';
/* global REAL */

const PI = Math.PI;
const V3 = THREE.Vector3;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

export const FZ = 0.725; // front axle
export const RZ = -0.715; // rear axle
export const RF = 0.302; // wheels with their tyres
export const RR = 0.328;
const HEAD = new V3(0, 0.88, 0.43); // where it steers
const RAKE = 0.41;
const PIVOT = [0.4, -0.235]; // of the swingarm (y, z)
/** Where a rider holds on, sits and stands. */
export const GRIPS = { x: 0.268, y: 0.872, z: 0.352 };
export const PEGS = { x: 0.2, y: 0.455, z: -0.355 };
export const SEAT = { y: 0.872, z: -0.36 };

// what a surface is, on top of M in shell.js: third number 2 = painted from the livery, 3 = a sticker cut out of it,
// 1 = carbon weave, -1 = brake disc (glows), -2 = spokes (blur when they spin), -3 = the red lamp at the back
const PAINT = [0.2, 0, 2];
const STICK = [0.35, 0, 3];
const DISC = [0.62, 0.15, -1];
const SPOKE = [0.36, 0.5, -2];
const LAMP = [0.3, 0, -3];

/* ================================ the livery ================================ */
// one square picture: the left side of the bike above, the right side below, 2.1 m long and 1.05 m high each. The
// corners in front of and behind the wheels hold the stickers.
const LONG = 2.1;
const TOP = 1.17;
const sideUV = (x, y, z, s) => {
  const v = (TOP - y) / LONG;
  return s > 0 ? [(LONG / 2 - z) / LONG, 1 - v] : [(z + LONG / 2) / LONG, 0.5 - v];
};
const PLATE = [0.004, 0.505, 0.2, 0.7]; // the number on the nose (u0, v0, u1, v1)
const RUMP = [0.8, 0.505, 0.996, 0.6]; // the word across the tail
const BADGE = [0.8, 0.604, 0.996, 0.66]; // on the calipers
const TYRE = [0.004, 0.005, 0.2, 0.05];
const lum = (c) => {
  const n = parseInt(c.slice(1), 16);
  return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
const mix = (a, b, t) => {
  const [p, q] = [a, b].map((c) => parseInt(c.slice(1), 16));
  const f = (s) => Math.round(lerp((p >> s) & 255, (q >> s) & 255, t));
  return `rgb(${f(16)},${f(8)},${f(0)})`;
};

function livery(def, color, no, code, size) {
  const W = size;
  const k = W / LONG;
  const base = color;
  const dark = def.dark;
  // the second colour has to stand out from the first, whatever paint was picked
  let acc = def.accent;
  if (Math.abs(lum(acc) - lum(base)) < 0.22) acc = lum(base) > 0.5 ? '#14161a' : '#f2f0ea';
  const ink = lum(base) > 0.55 ? '#121417' : '#f6f4ef';
  return REAL.canvas(
    W,
    W,
    (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, W, W);
      const font = (px, st = 'italic 900') => `${st} ${px * k}px "Exo 2", system-ui, sans-serif`;
      for (const s of [1, -1]) {
        const y0 = s > 0 ? 0 : W / 2;
        const X = (z) => (s > 0 ? LONG / 2 - z : z + LONG / 2) * k;
        const Y = (y) => y0 + (TOP - y) * k;
        g.save();
        g.beginPath();
        g.rect(0, y0, W, W / 2);
        g.clip();
        const area = (P, c) => {
          g.beginPath();
          P.forEach((p, i) => {
            if (!i) g.moveTo(X(p[0]), Y(p[1]));
            else if (p.length === 4) g.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3]));
            else g.lineTo(X(p[0]), Y(p[1]));
          });
          g.closePath();
          g.fillStyle = c;
          g.fill();
        };
        const text = (
          t,
          z,
          y,
          h,
          c,
          { turn = 0, st, out = null, squash = 1, align = 'center', fit = 0 } = {},
        ) => {
          g.save();
          g.translate(X(z), Y(y));
          g.rotate(-turn * s);
          g.scale(squash, 1);
          g.font = font(h, st);
          if (fit) g.scale(Math.min(1.1, (fit * k) / g.measureText(t).width), 1);
          g.textAlign = align;
          g.textBaseline = 'middle';
          if (out) {
            g.strokeStyle = out;
            g.lineJoin = 'round';
            g.lineWidth = h * k * 0.16;
            g.strokeText(t, 0, 0);
          }
          g.fillStyle = c;
          g.fillText(t, 0, 0);
          g.restore();
        };
        const name = def.maker.split(' ')[0].toUpperCase();
        const small = (list) => {
          for (const [t, z, y, h, c, o] of list) text(t, z, y, h, c, { st: '800', ...o });
        };
        if (def.id === 'falcone') {
          // a white blade from the nose down to the belly, black below it
          area(
            [
              [1.05, 0.2],
              [0.62, 0.47],
              [0.3, 0.4, -0.35, 0.33],
              [-1.05, 0.33],
              [-1.05, 0.1],
              [1.05, 0.1],
            ],
            dark,
          );
          area(
            [
              [0.62, 0.5],
              [0.3, 0.44, -0.35, 0.36],
              [-0.35, 0.325],
              [0.25, 0.4, 0.62, 0.455],
            ],
            acc,
          );
          area(
            [
              [1.05, 0.855],
              [0.7, 0.84, 0.42, 0.74],
              [0.42, 0.705],
              [0.7, 0.8, 1.05, 0.828],
            ],
            acc,
          );
          area(
            [
              [-0.3, 0.83],
              [-0.62, 0.9, -1.05, 1.115],
              [-1.05, 1.05],
              [-0.62, 0.86, -0.3, 0.8],
            ],
            acc,
          );
          area(
            [
              [0.4, 0.83],
              [0.1, 0.88, -0.2, 0.79],
              [-0.2, 0.7],
              [0.4, 0.7],
            ],
            dark,
          );
          text(name, 0.295, 0.6, 0.118, ink, { fit: 0.38, turn: 0.04 });
          small([
            ['OILIX', 0.1, 0.385, 0.085, acc],
            ['GRIPPA', 0.16, 0.22, 0.046, '#ffffff'],
            ['BRAKKO', 0.36, 0.44, 0.03, '#ffffff'],
          ]);
        } else if (def.id === 'tsubame') {
          area(
            [
              [0.46, 0.8],
              [0.2, 0.45, -0.4, 0.42],
              [-1.05, 0.42],
              [-1.05, 0.1],
              [0.9, 0.1],
            ],
            dark,
          );
          area(
            [
              [0.52, 0.8],
              [0.26, 0.47, -0.4, 0.445],
              [-0.4, 0.42],
              [0.2, 0.44, 0.46, 0.8],
            ],
            acc,
          );
          area(
            [
              [1.05, 0.8],
              [0.8, 0.86, 0.45, 0.98],
              [0.45, 1.05],
              [1.05, 1.05],
            ],
            dark,
          );
          area(
            [
              [1.05, 0.785],
              [0.8, 0.845, 0.45, 0.955],
              [0.45, 0.98],
              [0.8, 0.86, 1.05, 0.8],
            ],
            acc,
          );
          area(
            [
              [-0.5, 1.17],
              [-0.6, 0.97],
              [-1.05, 1.02],
              [-1.05, 1.17],
            ],
            dark,
          );
          // the swallow
          g.save();
          g.translate(X(0.12), Y(0.735));
          g.scale(-s * k, -k);
          g.beginPath();
          g.moveTo(0.1, 0.02);
          g.bezierCurveTo(0.03, 0.05, -0.02, 0.07, -0.1, 0.12);
          g.bezierCurveTo(-0.05, 0.05, -0.04, 0.03, -0.03, 0.01);
          g.bezierCurveTo(-0.08, 0.0, -0.13, 0.01, -0.19, 0.045);
          g.bezierCurveTo(-0.13, -0.01, -0.1, -0.02, -0.06, -0.025);
          g.bezierCurveTo(-0.1, -0.05, -0.12, -0.07, -0.15, -0.115);
          g.bezierCurveTo(-0.07, -0.06, -0.02, -0.04, 0.03, -0.02);
          g.bezierCurveTo(0.06, -0.01, 0.08, 0, 0.1, 0.02);
          g.fillStyle = acc;
          g.fill();
          g.restore();
          text(name, 0.29, 0.6, 0.105, ink, { fit: 0.38 });
          small([
            ['KINTEKO', 0.12, 0.36, 0.085, '#ffffff'],
            ['GRIPPA', 0.14, 0.22, 0.042, acc],
            ['VOLTRA', 0.34, 0.46, 0.034, acc],
          ]);
        } else if (def.id === 'kessler') {
          area(
            [
              [1.05, 0.6],
              [0.55, 0.62],
              [0.34, 0.1],
              [1.05, 0.1],
            ],
            dark,
          );
          area(
            [
              [0.42, 0.1],
              [0.08, 0.86],
              [-0.12, 0.86],
              [0.22, 0.1],
            ],
            dark,
          );
          area(
            [
              [0.16, 0.1],
              [-0.18, 0.86],
              [-0.22, 0.86],
              [0.12, 0.1],
            ],
            '#f4f2ec',
          );
          area(
            [
              [1.05, 1.1],
              [0.66, 1.1],
              [0.6, 0.86],
              [1.05, 0.72],
            ],
            dark,
          );
          area(
            [
              [-0.3, 0.7],
              [-0.62, 1.17],
              [-0.8, 1.17],
              [-0.5, 0.7],
            ],
            dark,
          );
          text(name, 0.29, 0.605, 0.11, '#f6f4ef', { fit: 0.37, st: '900', out: dark });
          small([
            ['TURNWERK', 0.1, 0.39, 0.07, '#f6f4ef', { out: dark }],
            ['GRIPPA', 0.2, 0.22, 0.042, '#f6f4ef'],
            ['K4', -0.3, 0.8, 0.07, dark],
          ]);
        } else if (def.id === 'aurelia') {
          area(
            [
              [1.05, 0.79],
              [0.7, 0.74, 0.45, 0.6],
              [0.2, 0.42, -0.4, 0.46],
              [-0.4, 0.415],
              [0.2, 0.37, 0.48, 0.55],
              [0.7, 0.69, 1.05, 0.755],
            ],
            acc,
          );
          area(
            [
              [0.4, 0.2],
              [0.1, 0.3, -0.35, 0.24],
              [-0.35, 0.1],
              [0.4, 0.1],
            ],
            acc,
          );
          area(
            [
              [-0.2, 0.84],
              [-0.62, 0.89, -1.05, 1.1],
              [-1.05, 1.06],
              [-0.62, 0.85, -0.2, 0.8],
            ],
            acc,
          );
          area(
            [
              [0.42, 0.93],
              [0.1, 1.0, -0.2, 0.86],
              [-0.2, 0.838],
              [0.1, 0.965, 0.42, 0.905],
            ],
            acc,
          );
          text(name, 0.29, 0.6, 0.11, '#f4f2ec', { fit: 0.37 });
          small([
            ['VELOTTI', 0.1, 0.35, 0.08, '#f4f2ec'],
            ['GRIPPA', 0.16, 0.225, 0.042, '#f4f2ec'],
            ['RS-4', -0.32, 0.79, 0.045, '#f4f2ec'],
          ]);
        } else {
          area(
            [
              [1.05, 0.1],
              [0.52, 0.52],
              [0.3, 0.36],
              [-0.4, 0.36],
              [-0.4, 0.1],
            ],
            dark,
          );
          area(
            [
              [0.52, 0.56],
              [0.3, 0.395],
              [-0.4, 0.395],
              [-0.4, 0.36],
              [0.3, 0.36],
              [0.56, 0.52],
            ],
            acc,
          );
          area(
            [
              [0.44, 1.1],
              [0.3, 0.74],
              [-0.3, 0.7],
              [-0.2, 1.1],
            ],
            acc,
          );
          area(
            [
              [1.05, 0.9],
              [0.72, 1.06],
              [0.62, 1.06],
              [0.96, 0.7],
              [1.05, 0.7],
            ],
            acc,
          );
          area(
            [
              [-0.5, 1.17],
              [-0.62, 0.82],
              [-0.76, 0.86],
              [-0.68, 1.17],
            ],
            acc,
          );
          text(name, 0.29, 0.6, 0.11, dark, { fit: 0.37, st: '900' });
          small([
            ['NORDLYS', 0.1, 0.33, 0.08, '#f4f2ec'],
            ['GRIPPA', 0.16, 0.225, 0.042, '#f4f2ec'],
            ['N1', 0.03, 0.85, 0.075, '#f4f2ec'],
          ]);
        }
        // the rider's number, big on the nose and on the tail
        const on = def.id === 'kessler' || def.id === 'tsubame' ? '#f6f4ef' : ink;
        const edge = lum(on) > 0.5 ? '#111317' : '#f4f2ec';
        text(no, 0.62, 0.8, 0.115, on, { out: edge, squash: 0.92 });
        text(no, -0.8, 1.02, 0.088, def.id === 'kessler' ? dark : on, { squash: 0.95 });
        small([
          ['NOOB ARENA', -0.38, 0.822, 0.026, def.id === 'norrvik' ? dark : '#f6f4ef'],
          ['OILIX', 0.12, 0.905, 0.03, ink],
          ['VOLTRA', -0.74, 0.945, 0.024, def.id === 'kessler' ? dark : ink, { turn: -0.3 }],
        ]);
        // on the mudguard
        text(def.maker.split(' ')[0].toUpperCase(), FZ - 0.14, 0.545, 0.03, ink, { st: '800', turn: 0.5 });
        // panel edges, fasteners, and what a race weekend leaves on the paint
        g.strokeStyle = 'rgba(0,0,0,.45)';
        g.lineWidth = Math.max(1, 0.0018 * k);
        for (const P of [
          [
            [0.44, 0.66],
            [0.2, 0.655],
            [-0.1, 0.63],
          ],
          [
            [0.34, 0.2],
            [0.33, 0.4],
          ],
          [
            [-0.02, 0.2],
            [0, 0.4],
          ],
        ]) {
          g.beginPath();
          P.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
          g.stroke();
        }
        for (const [z, y] of [
          [0.42, 0.65],
          [0.3, 0.665],
          [0.1, 0.65],
          [-0.08, 0.62],
          [0.33, 0.3],
          [0.2, 0.2],
          [0, 0.3],
          [-0.16, 0.3],
          [0.52, 0.72],
          [-0.24, 0.79],
          [-0.5, 0.81],
        ]) {
          g.fillStyle = 'rgba(0,0,0,.6)';
          g.beginPath();
          g.arc(X(z), Y(y), 0.0075 * k, 0, 7);
          g.fill();
          g.fillStyle = '#9a9da1';
          g.beginPath();
          g.arc(X(z), Y(y), 0.0052 * k, 0, 7);
          g.fill();
        }
        const dirt = g.createLinearGradient(0, Y(0.42), 0, Y(0.14));
        dirt.addColorStop(0, 'rgba(24,20,16,0)');
        dirt.addColorStop(1, 'rgba(24,20,16,.42)');
        g.fillStyle = dirt;
        g.fillRect(0, Y(0.42), W, 0.4 * k);
        g.restore();
      }
      /* the stickers */
      const box = ([u0, v0, u1, v1], f) => {
        g.save();
        g.beginPath();
        g.rect(u0 * W, (1 - v1) * W, (u1 - u0) * W, (v1 - v0) * W);
        g.clip();
        g.clearRect(u0 * W, (1 - v1) * W, (u1 - u0) * W, (v1 - v0) * W);
        g.translate(((u0 + u1) / 2) * W, (1 - (v0 + v1) / 2) * W);
        f((u1 - u0) * W, (v1 - v0) * W);
        g.restore();
      };
      const word = (t, h, c, max, out) => {
        g.font = `italic 900 ${h}px "Exo 2", system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const w = g.measureText(t).width;
        g.save();
        g.scale(Math.min(1, max / w), 1);
        if (out) {
          g.strokeStyle = out;
          g.lineJoin = 'round';
          g.lineWidth = h * 0.14;
          g.strokeText(t, 0, 0);
        }
        g.fillStyle = c;
        g.fillText(t, 0, 0);
        g.restore();
      };
      const plate = def.id === 'norrvik' || def.id === 'falcone' ? '#f4f2ec' : dark;
      const ink2 = lum(plate) > 0.5 ? '#111317' : '#f6f4ef';
      box(PLATE, (w, h) => {
        g.beginPath();
        g.moveTo(-w * 0.47, -h * 0.46);
        g.lineTo(w * 0.47, -h * 0.46);
        g.quadraticCurveTo(w * 0.46, h * 0.2, w * 0.2, h * 0.47);
        g.lineTo(-w * 0.2, h * 0.47);
        g.quadraticCurveTo(-w * 0.46, h * 0.2, -w * 0.47, -h * 0.46);
        g.fillStyle = plate;
        g.fill();
        g.translate(0, -h * 0.06);
        word(no, h * 0.72, ink2, w * 0.78);
      });
      box(RUMP, (w, h) => word(code || 'KNEE DOWN', h * 0.7, ink, w * 0.9, dark));
      box(BADGE, (w, h) => word('BRAKKO', h * 0.8, '#f4f2ec', w * 0.9));
      box(TYRE, (w, h) => word('GRIPPA', h * 0.8, '#e9e6df', w * 0.95));
    },
    { srgb: true },
  );
}

/* ================================ the parts ================================ */
/** The bodywork, engine and frame: everything that hangs between the springs. */
function chassis(def, fine) {
  const s = new Shell({ fine, uv: sideUV });
  const { nose, wing, duct, tail, pipes, can } = def.shape;
  const paint = () => s.as('#ffffff', PAINT);
  const carbon = (c = '#1b1c1f') => s.as(c, M.carbon);
  const both = (f) => [1, -1].forEach(f);
  const hi = fine > 0.6;

  /* ---------- the nose ---------- */
  // from the mouth of the airbox back to the hands; the top opens for the screen
  const w = [1, 0.95, 1.06][nose];
  const dy = [0, 0.012, -0.008][nose];
  const cut = nose === 2; // the third nose is hard-edged
  const sec = (z, P) => [z, P.map(([x, y, d]) => [x * w, y + dy * clamp((z - 0.4) * 3), d])];
  paint();
  const N = s.skin(
    [
      sec(0.878, [
        [0, 0.822],
        [0.05, 0.818],
        [0.074, 0.804],
        [0.08, 0.782],
        [0.058, 0.76],
        [0, 0.754],
      ]),
      sec(0.858, [
        [0, 0.849],
        [0.066, 0.845],
        [cut ? 0.116 : 0.107, 0.822],
        [0.108, 0.782],
        [0.06, 0.746],
        [0, 0.732],
      ]),
      sec(0.812, [
        [0, 0.898],
        [0.078, 0.893],
        [cut ? 0.152 : 0.141, 0.862],
        [0.148, 0.806],
        [0.09, 0.744],
        [0.012, 0.706],
      ]),
      sec(0.752, [
        [0.012, 0.952],
        [0.092, 0.942],
        [cut ? 0.182 : 0.171, 0.9],
        [0.186, 0.826],
        [0.136, 0.742],
        [0.05, 0.69],
      ]),
      sec(0.678, [
        [0.088, 0.994],
        [0.137, 0.968],
        [cut ? 0.204 : 0.194, 0.906],
        [0.213, 0.83],
        [0.182, 0.736],
        [0.112, 0.672],
      ]),
      sec(0.57, [
        [0.138, 1.002],
        [0.168, 0.97],
        [cut ? 0.217 : 0.208, 0.905],
        [0.222, 0.82],
        [0.213, 0.732],
        [0.172, 0.672],
      ]),
      sec(0.45, [
        [0.166, 0.982, 0.02],
        [0.186, 0.955, 0.01],
        [0.216, 0.9],
        [0.23, 0.835, -0.01],
        [0.23, 0.765, 0],
        [0.2, 0.69, 0.03],
      ]),
    ],
    { na: 30, nb: 22 },
  );
  // the mouth: a lip, and black behind it
  carbon('#0c0d0f');
  s.skin(
    [
      sec(0.8805, [
        [0, 0.817],
        [0.047, 0.813],
        [0.069, 0.801],
        [0.074, 0.782],
        [0.054, 0.764],
        [0, 0.759],
      ]),
      sec(0.8, [
        [0, 0.814],
        [0.037, 0.812],
        [0.064, 0.8],
        [0.069, 0.786],
        [0.05, 0.77],
        [0, 0.767],
      ]),
    ],
    { na: 4, nb: 14, inside: true },
  );
  s.as('#050506', M.matt).box(0, 0.79, 0.8, 0.124, 0.044, 0.002);
  // the number
  s.as('#ffffff', STICK).sticker(N, 0.24, 0.49, -0.37, 0.37, PLATE, {
    turn: true,
    n: hi ? 12 : 5,
    lift: 0.0022,
  });
  // the edge the screen sits in
  carbon();
  both((q) =>
    s.pipe(
      [
        [0.014 * q * w, 0.954 + dy, 0.752],
        [0.089 * q * w, 0.997 + dy, 0.678],
        [0.139 * q * w, 1.005, 0.57],
        [0.167 * q * w, 0.988, 0.47],
      ],
      0.0042,
      { seg: 6 },
    ),
  );

  /* ---------- the sides ---------- */
  paint();
  const gill = (a, b) => a > 0.66 && a < 0.9 && b > 0.2 && b < 0.36;
  const P = s.skin(
    [
      [
        0.5,
        [
          [0.2, 0.775, 0.12],
          [0.212, 0.69, 0.085],
          [0.212, 0.58, 0.025],
          [0.2, 0.47, -0.035],
          [0.178, 0.36, -0.065],
          [0.14, 0.25, -0.085],
          [0.095, 0.186, -0.09],
          [0, 0.178, -0.1],
        ],
      ],
      [
        0.36,
        [
          [0.206, 0.812],
          [0.243, 0.715],
          [0.247, 0.6],
          [0.237, 0.48],
          [0.213, 0.36],
          [0.165, 0.245],
          [0.1, 0.172],
          [0, 0.152],
        ],
      ],
      [
        0.2,
        [
          [0.199, 0.808],
          [0.239, 0.7],
          [0.25, 0.59],
          [0.242, 0.47],
          [0.217, 0.345],
          [0.168, 0.226],
          [0.092, 0.15],
          [0, 0.133],
        ],
      ],
      [
        0.02,
        [
          [0.18, 0.775],
          [0.216, 0.68],
          [0.234, 0.57],
          [0.23, 0.455],
          [0.209, 0.335],
          [0.162, 0.216],
          [0.086, 0.141],
          [0, 0.126],
        ],
      ],
      [
        -0.14,
        [
          [0.16, 0.722, 0.05],
          [0.192, 0.64, 0.02],
          [0.208, 0.54, -0.02],
          [0.208, 0.44, -0.06],
          [0.195, 0.33, -0.11],
          [0.154, 0.216, -0.17],
          [0.082, 0.144, -0.21],
          [0, 0.13, -0.22],
        ],
      ],
    ],
    { na: 30, nb: 28, cut: fine > 0.4 ? gill : null },
  );
  // behind the gills: dark, with blades
  if (fine > 0.4) {
    s.as('#08090a', M.matt);
    both((q) => s.box(0.186 * q, 0.6, -0.025, 0.004, 0.17, 0.2));
    carbon('#141518');
    both((q) => {
      for (let i = 0; i < 4; i++)
        s.box(q * (0.213 - i * 0.005), 0.61 - i * 0.006, 0.05 - i * 0.04, 0.03, 0.12, 0.004, {
          ry: q * 0.75,
          rx: -0.16,
        });
    });
  }
  // ground effect: a duct low on each side, or a whole side pod
  if (duct) {
    paint();
    const b = duct === 2 ? 0.72 : 0.3;
    const o = (x) => 0.205 + (x - 0.205) * b;
    const top = duct === 2 ? 0 : -0.045;
    s.skin(
      [
        [
          0.33,
          [
            [0.236, 0.535 + top, -0.05],
            [o(0.285), 0.52 + top, 0],
            [o(0.318), 0.45 + top / 2, 0.005],
            [o(0.3), 0.36, -0.01],
            [o(0.24), 0.285, -0.05],
            [0.17, 0.262, -0.09],
          ],
        ],
        [
          0.2,
          [
            [0.242, 0.53 + top],
            [o(0.292), 0.512 + top],
            [o(0.328), 0.44 + top / 2],
            [o(0.306), 0.345],
            [o(0.24), 0.258],
            [0.165, 0.232],
          ],
        ],
        [
          0.03,
          [
            [0.232, 0.5 + top / 2],
            [o(0.27), 0.487 + top / 2],
            [o(0.298), 0.42],
            [o(0.278), 0.325],
            [o(0.223), 0.238],
            [0.157, 0.212],
          ],
        ],
        [
          -0.14,
          [
            [0.21, 0.45],
            [0.215, 0.444],
            [0.221, 0.4],
            [0.211, 0.32],
            [0.182, 0.25],
            [0.152, 0.216],
          ],
        ],
      ],
      { na: 18, nb: 14 },
    );
    carbon();
    both((q) =>
      s.pipe(
        [
          [0.236 * q, 0.537 + top, 0.28],
          [o(0.286) * q, 0.521 + top, 0.331],
          [o(0.319) * q, 0.45 + top / 2, 0.336],
          [o(0.301) * q, 0.36, 0.321],
          [o(0.241) * q, 0.284, 0.28],
          [0.171 * q, 0.262, 0.24],
        ],
        0.0038,
        { seg: 6 },
      ),
    );
  }

  /* ---------- wings ---------- */
  const lite = duct === 2 ? '#1b1c1f' : null;
  const wingPaint = () => (lite ? carbon() : paint());
  both((q) => {
    if (wing === 'bi') {
      wingPaint();
      s.wing(
        [
          { p: [0.165 * w, 0.85, 0.808], c: 0.13, a: 0.2, t: 0.09 },
          { p: [0.25, 0.868, 0.768], c: 0.115, a: 0.24, t: 0.08 },
          { p: [0.335, 0.862, 0.723], c: 0.098, a: 0.28, t: 0.07 },
        ],
        { side: q },
      );
      s.wing(
        [
          { p: [0.205 * w, 0.735, 0.708], c: 0.12, a: 0.16, t: 0.09 },
          { p: [0.275, 0.737, 0.678], c: 0.108, a: 0.2, t: 0.08 },
          { p: [0.337, 0.752, 0.648], c: 0.095, a: 0.24, t: 0.07 },
        ],
        { side: q },
      );
      s.plate(
        [
          [0.735, 0.872],
          [0.655, 0.89],
          [0.612, 0.876],
          [0.556, 0.782],
          [0.566, 0.752],
          [0.655, 0.742],
        ],
        q * 0.338,
        0.004,
      );
    } else if (wing === 'arc') {
      // one blade that leaves the nose, curves over and comes back in lower down
      paint();
      s.wing(
        [
          { p: [0.15 * w, 0.878, 0.808], c: 0.13, a: 0.2, t: 0.09 },
          { p: [0.24, 0.895, 0.778], c: 0.12, a: 0.24, t: 0.08 },
          { p: [0.322, 0.86, 0.738], c: 0.105, a: 0.22, t: 0.075 },
          { p: [0.342, 0.785, 0.703], c: 0.1, a: 0.12, t: 0.08 },
          { p: [0.29, 0.725, 0.688], c: 0.105, a: 0.16, t: 0.08 },
          { p: [0.2 * w, 0.715, 0.698], c: 0.12, a: 0.18, t: 0.09 },
        ],
        { side: q, n: 5 },
      );
      carbon();
      s.wing(
        [
          { p: [0.19 * w, 0.8, 0.718], c: 0.075, a: 0.24, t: 0.09 },
          { p: [0.325, 0.805, 0.698], c: 0.065, a: 0.28, t: 0.08 },
        ],
        { side: q },
      );
    } else {
      wingPaint();
      s.wing(
        [
          { p: [0.165 * w, 0.87, 0.828], c: 0.15, a: 0.2, t: 0.075 },
          { p: [0.345, 0.87, 0.778], c: 0.13, a: 0.26, t: 0.065 },
        ],
        { side: q },
      );
      s.wing(
        [
          { p: [0.17 * w, 0.905, 0.748], c: 0.075, a: 0.42, t: 0.08 },
          { p: [0.345, 0.91, 0.703], c: 0.065, a: 0.46, t: 0.07 },
        ],
        { side: q },
      );
      s.wing(
        [
          { p: [0.2 * w, 0.74, 0.738], c: 0.13, a: 0.15, t: 0.075 },
          { p: [0.345, 0.742, 0.703], c: 0.12, a: 0.2, t: 0.065 },
        ],
        { side: q },
      );
      carbon();
      s.plate(
        [
          [0.806, 0.875],
          [0.738, 0.925],
          [0.603, 0.945],
          [0.558, 0.93],
          [0.558, 0.74],
          [0.708, 0.722],
        ],
        q * 0.347,
        0.004,
      );
    }
    // the small blade low on the side
    if (duct < 2) {
      carbon();
      s.wing(
        [
          { p: [0.232, 0.41, 0.31], c: 0.12, a: 0.14, t: 0.08 },
          { p: [0.315, 0.43, 0.27], c: 0.09, a: 0.2, t: 0.07 },
        ],
        { side: q },
      );
    }
  });

  /* ---------- tank, seat, tail ---------- */
  paint();
  s.skin(
    [
      [
        0.41,
        [
          [0, 0.925],
          [0.06, 0.921],
          [0.115, 0.9],
          [0.148, 0.85],
          [0.152, 0.79],
        ],
      ],
      [
        0.3,
        [
          [0, 0.962],
          [0.078, 0.957],
          [0.147, 0.932],
          [0.181, 0.874],
          [0.178, 0.795],
        ],
      ],
      [
        0.16,
        [
          [0, 0.978],
          [0.088, 0.972],
          [0.163, 0.942],
          [0.199, 0.877],
          [0.188, 0.775],
        ],
      ],
      [
        0.03,
        [
          [0, 0.956],
          [0.078, 0.951],
          [0.142, 0.922],
          [0.172, 0.85],
          [0.166, 0.75],
        ],
      ],
      [
        -0.09,
        [
          [0, 0.905],
          [0.062, 0.901],
          [0.112, 0.88],
          [0.137, 0.82],
          [0.142, 0.73],
        ],
      ],
      [
        -0.19,
        [
          [0, 0.866],
          [0.056, 0.864],
          [0.102, 0.852],
          [0.124, 0.808],
          [0.132, 0.715],
        ],
      ],
    ],
    { na: 24, nb: 18 },
  );
  // the grippy pads for the knees, the filler cap, the chin pad of foam
  s.as('#101113', M.seat);
  if (hi) {
    s.skin(
      [
        [
          0.15,
          [
            [0.19, 0.89],
            [0.2035, 0.862],
            [0.2005, 0.82],
            [0.193, 0.785],
          ],
        ],
        [
          0.03,
          [
            [0.163, 0.882],
            [0.177, 0.85],
            [0.174, 0.8],
            [0.17, 0.765],
          ],
        ],
        [
          -0.07,
          [
            [0.128, 0.858],
            [0.1425, 0.83],
            [0.146, 0.785],
            [0.146, 0.75],
          ],
        ],
      ],
      { na: 8, nb: 8 },
    );
    s.as('#26282c', M.anod);
    s.at(0, 0.9745, 0.235, 0.1)
      .geo(new THREE.CylinderGeometry(0.036, 0.04, 0.012, s.seg(24)))
      .pop();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2;
      s.at(Math.sin(a) * 0.029, 0.982 - Math.cos(a) * 0.003, 0.235 + Math.cos(a) * 0.029, 0.1)
        .as('#8d9095', M.steel)
        .geo(new THREE.CylinderGeometry(0.0035, 0.0035, 0.006, 6))
        .pop();
    }
  }
  paint();
  s.skin(
    [
      [
        -0.13,
        [
          [0, 0.846],
          [0.06, 0.845],
          [0.118, 0.832],
          [0.14, 0.788],
          [0.13, 0.725],
        ],
      ],
      [
        -0.32,
        [
          [0, 0.852],
          [0.078, 0.85],
          [0.14, 0.836],
          [0.16, 0.798],
          [0.134, 0.742],
        ],
      ],
      [
        -0.5,
        [
          [0, 0.878],
          [0.08, 0.876],
          [0.136, 0.864],
          [0.151, 0.828],
          [0.116, 0.772],
        ],
      ],
      [
        -0.66,
        [
          [0, 0.93],
          [0.06, 0.928],
          [0.1, 0.915],
          [0.113, 0.88],
          [0.088, 0.826],
        ],
      ],
    ],
    { na: 14, nb: 14 },
  );
  s.skin(
    [
      [
        -0.545,
        [
          [0, 0.9],
          [0.052, 0.9],
          [0.098, 0.89],
          [0.119, 0.862],
          [0.105, 0.82],
        ],
      ],
      [
        -0.58,
        [
          [0, 0.99],
          [0.056, 0.986],
          [0.098, 0.96],
          [0.12, 0.9],
          [0.102, 0.832],
        ],
      ],
      [
        -0.66,
        [
          [0, 1.04],
          [0.056, 1.034],
          [0.096, 1.004],
          [0.115, 0.936],
          [0.095, 0.858],
        ],
      ],
      [
        -0.77,
        [
          [0, 1.085],
          [0.05, 1.08],
          [0.086, 1.052],
          [0.102, 0.985],
          [0.082, 0.905],
        ],
      ],
      [
        -0.88,
        [
          [0, 1.122],
          [0.044, 1.118],
          [0.074, 1.094],
          [0.087, 1.036],
          [0.068, 0.962],
        ],
      ],
      [
        -0.955,
        [
          [0, 1.142, -0.012],
          [0.037, 1.139, -0.012],
          [0.062, 1.118, -0.008],
          [0.072, 1.068],
          [0.056, 1.004, 0.012],
        ],
      ],
    ],
    { na: 20, nb: 14 },
  );
  // seat pad and the pad the rider's back pushes against
  s.as('#141416', M.seat);
  s.skin(
    [
      [
        -0.2,
        [
          [0, 0.872],
          [0.05, 0.871],
          [0.084, 0.862],
          [0.092, 0.846],
        ],
      ],
      [
        -0.34,
        [
          [0, 0.872],
          [0.07, 0.871],
          [0.116, 0.86],
          [0.128, 0.836],
        ],
      ],
      [
        -0.5,
        [
          [0, 0.896],
          [0.072, 0.895],
          [0.114, 0.884],
          [0.126, 0.86],
        ],
      ],
      [
        -0.55,
        [
          [0, 0.912],
          [0.06, 0.911],
          [0.096, 0.9],
          [0.108, 0.872],
        ],
      ],
    ],
    { na: 10, nb: 10 },
  );
  s.skin(
    [
      [
        -0.538,
        [
          [0, 0.965, -0.03],
          [0.045, 0.962, -0.03],
          [0.08, 0.942, -0.025],
          [0.094, 0.9, -0.012],
        ],
      ],
      [
        -0.556,
        [
          [0, 0.985, -0.03],
          [0.05, 0.98, -0.03],
          [0.09, 0.952, -0.025],
          [0.106, 0.9, -0.012],
        ],
      ],
    ],
    { na: 3, nb: 10 },
  );
  // the word across the back, the rain lamp
  s.as('#ffffff', STICK);
  carbon('#0d0e10');
  s.surf(
    (u, v, q) => [
      q * u * (0.069 - 0.012 * Math.abs(v * 2 - 1) ** 3),
      1.014 + v * 0.122,
      -0.946 - v * 0.018 + u * 0.004,
    ],
    { na: 3, nb: 8 },
  );
  s.as('#ff2a1a', LAMP).box(0, 1.072, -0.9625, 0.058, 0.03, 0.008, { rx: 0.12 });
  // little wings at the back
  carbon();
  if (tail === 'wings')
    both((q) => {
      s.wing(
        [
          { p: [0.07, 1.062, -0.76], c: 0.14, a: 0.16, t: 0.08 },
          { p: [0.17, 1.12, -0.82], c: 0.1, a: 0.26, t: 0.07 },
        ],
        { side: q },
      );
      s.plate(
        [
          [-0.8, 1.15],
          [-0.925, 1.168],
          [-0.94, 1.075],
          [-0.84, 1.085],
        ],
        q * 0.171,
        0.003,
      );
    });
  else if (tail === 'fin') {
    both((q) =>
      s.plate(
        [
          [-0.74, 1.06],
          [-0.82, 1.175],
          [-0.95, 1.19],
          [-0.92, 1.12],
        ],
        q * 0.022,
        0.003,
      ),
    );
    both((q) =>
      s.wing(
        [
          { p: [0, 1.178, -0.8], c: 0.13, a: 0.2, t: 0.08 },
          { p: [0.15, 1.186, -0.83], c: 0.1, a: 0.26, t: 0.07 },
        ],
        { side: q },
      ),
    );
    both((q) =>
      s.plate(
        [
          [-0.82, 1.21],
          [-0.94, 1.225],
          [-0.94, 1.15],
          [-0.84, 1.155],
        ],
        q * 0.151,
        0.003,
      ),
    );
  } else
    for (let i = 0; i < 4; i++)
      both((q) =>
        s
          .at(q * (0.056 - i * 0.004), 1.028 + i * 0.027, 0, 0, 0, q * -0.42)
          .plate(
            [
              [-0.66 - i * 0.085, 0],
              [-0.7 - i * 0.085, 0.052],
              [-0.732 - i * 0.085, 0.055],
              [-0.735 - i * 0.085, 0],
            ],
            0,
            0.003,
          )
          .pop(),
      );

  /* ---------- frame ---------- */
  const alu = '#6b6e73';
  if (def.id === 'kessler') {
    // a cage of steel tubes, painted
    s.as(def.color, [0.35, 0.1, 0]);
    both((q) => {
      const A = [0.045 * q, 0.9, 0.4];
      const B = [0.05 * q, 0.79, 0.42];
      const T = [0.165 * q, 0.74, 0.08];
      const L = [0.16 * q, 0.55, 0.02];
      const E = [0.142 * q, 0.6, -0.2];
      const F = [0.135 * q, 0.4, -0.23];
      for (const [a, b] of [
        [A, T],
        [B, T],
        [B, L],
        [T, L],
        [T, E],
        [L, E],
        [E, F],
        [L, F],
        [A, B],
      ])
        s.pipe([a, b], 0.0125, { seg: 8 });
    });
  } else {
    s.as(
      def.id === 'tsubame' ? '#17181b' : alu,
      def.id === 'aurelia' || def.id === 'norrvik' ? M.carbon : [0.42, 0.75, 0],
    );
    if (def.id === 'aurelia' || def.id === 'norrvik') s.c = lin('#222327');
    both((q) => {
      s.at(q * 0.148, 0, 0.02, 0, q * -0.16)
        .plate(
          [
            [0.42, 0.92],
            [0.45, 0.8],
            [0.28, 0.715],
            [0.1, 0.655],
            [-0.08, 0.56],
            [-0.17, 0.42],
            [-0.16, 0.34],
            [-0.26, 0.335],
            [-0.31, 0.4],
            [-0.27, 0.56],
            [-0.16, 0.7],
            [0.02, 0.79],
            [0.22, 0.86],
          ],
          0,
          0.034,
          { bevel: 0.005, holes: hi ? [[-0.215, 0.4, 0.028]] : [] },
        )
        .pop();
    });
  }
  s.as('#8a8d92', M.alu);
  s.pipe(
    [
      [0, 0.93, 0.405],
      [0, 0.78, 0.468],
    ],
    0.036,
    { seg: 14 },
  );
  // subframe
  s.as('#17181b', M.carbon);
  both((q) =>
    s.pipe(
      [
        [0.12 * q, 0.68, -0.16],
        [0.085 * q, 0.8, -0.5],
        [0.05 * q, 0.98, -0.85],
      ],
      [0.016, 0.014, 0.01],
      { seg: 6 },
    ),
  );

  /* ---------- engine ---------- */
  const cast = '#3c3e42';
  s.as(cast, [0.5, 0.7, 0]);
  s.box(0, 0.39, 0.0, 0.3, 0.17, 0.34, { r: 0.02 });
  s.box(0, 0.44, -0.17, 0.24, 0.16, 0.16, { r: 0.02 });
  s.as('#2a2b2e', [0.55, 0.6, 0]).box(0, 0.26, 0.02, 0.2, 0.12, 0.3, { r: 0.02 }); // sump
  s.as('#4a4c50', [0.45, 0.75, 0]);
  if (pipes === 'v4') {
    for (const [z, y, a] of [
      [0.17, 0.46, 1.12],
      [-0.02, 0.6, -0.36],
    ]) {
      s.at(0, y, z, a);
      s.box(0, 0.02, 0, 0.27, 0.13, 0.13, { r: 0.012 });
      s.as('#1b1c1f', M.matt).box(0, 0.1, 0, 0.28, 0.05, 0.15, { r: 0.012 }).as('#4a4c50', [0.45, 0.75, 0]);
      if (hi) for (let i = 0; i < 5; i++) s.box(0, -0.03 + i * 0.022, 0, 0.282, 0.004, 0.142);
      s.pop();
    }
  } else {
    s.at(0, 0.55, 0.09, 0.42);
    s.box(0, 0.02, 0, 0.38, 0.17, 0.15, { r: 0.012 });
    s.as('#1b1c1f', M.matt).box(0, 0.13, 0, 0.39, 0.06, 0.17, { r: 0.012 }).as('#4a4c50', [0.45, 0.75, 0]);
    if (hi) for (let i = 0; i < 6; i++) s.box(0, -0.04 + i * 0.022, 0, 0.392, 0.004, 0.162);
    s.pop();
  }
  // covers with their screws; the first bike's dry clutch runs in the open
  const dry = def.id === 'falcone';
  s.as('#8b6a2c', M.anod);
  s.turn(
    [
      [0.03, -0.215],
      [0.078, -0.212],
      [0.088, -0.2],
      [0.09, -0.15],
    ],
    0,
    0.42,
    -0.06,
    { seg: 26 },
  );
  if (hi) {
    s.as('#c9ccd0', M.steel);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      s.box(-0.215, 0.42 + Math.cos(a) * 0.07, -0.06 + Math.sin(a) * 0.07, 0.006, 0.01, 0.01, { rx: a });
    }
    if (dry) {
      s.as('#0c0d0f', M.matt).turn(
        [
          [0.0, -0.217],
          [0.055, -0.217],
        ],
        0,
        0.42,
        -0.06,
        { seg: 20 },
      );
      s.as('#d0d2d5', M.steel);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * PI * 2 + 0.3;
        s.box(-0.221, 0.42 + Math.cos(a) * 0.036, -0.06 + Math.sin(a) * 0.036, 0.006, 0.02, 0.02, { rx: a });
      }
    }
  }
  s.as('#2f3135', [0.42, 0.8, 0]).turn(
    [
      [0.0, 0.2],
      [0.06, 0.2],
      [0.072, 0.188],
      [0.074, 0.14],
    ],
    0,
    0.4,
    0.06,
    { seg: 24 },
  );
  // sprocket under its guard
  s.as('#17181b', M.carbon).plate(
    [
      [-0.12, 0.47],
      [-0.2, 0.475],
      [-0.27, 0.43],
      [-0.25, 0.35],
      [-0.15, 0.345],
      [-0.1, 0.4],
    ],
    0.15,
    0.006,
  );
  // radiator and oil cooler behind the front wheel
  s.as('#1c1d20', [0.6, 0.5, 0]);
  s.surf((a, b, q) => [q * a * 0.17, 0.68 - b * 0.3, 0.385 - 0.05 * a * a - b * 0.07], { na: 6, nb: 6 });
  if (hi) {
    s.as('#4a4d51', [0.5, 0.7, 0]);
    for (let i = 0; i < 16; i++) s.box(0, 0.67 - i * 0.0185, 0.389 - i * 0.0043, 0.29, 0.0035, 0.004);
    s.as('#26282b', M.anod);
    both((q) => s.box(q * 0.172, 0.53, 0.32, 0.024, 0.3, 0.036, { rx: 0.23, r: 0.006 }));
  }
  s.as('#15161a', M.rubber);
  both((q) =>
    s.pipe(
      [
        [0.165 * q, 0.65, 0.33],
        [0.19 * q, 0.6, 0.25],
        [0.16 * q, 0.5, 0.16],
      ],
      0.015,
      { seg: 7 },
    ),
  );

  /* ---------- exhaust: titanium, blue and straw where it runs hot ---------- */
  const heat = ['#7b6a52', '#8a6f8c', '#5a6c9a', '#9a8c74', '#a39f98'];
  const tube = (Q, r, cols = heat) => {
    // in bands along its length
    const c = new THREE.CatmullRomCurve3(
      Q.map((p) => new V3(...p)),
      false,
      'centripetal',
    );
    const n = hi ? cols.length : 2;
    for (let i = 0; i < n; i++) {
      s.as(cols[Math.min(cols.length - 1, i)], M.titan);
      const pts = [0, 1, 2, 3].map((j) => c.getPoint((i + j / 3) / n).toArray());
      s.pipe(pts, r, { seg: 10, close: false, n: hi ? 4 : 2 });
    }
  };
  const muffler = (A, B, r0, r1) => {
    s.as('#a5a19a', M.titan).pipe([A, [0, 1, 2].map((i) => lerp(A[i], B[i], 0.35)), B], [r0, r1, r1 * 1.05], {
      seg: 16,
      close: false,
    });
    const d = new V3(...B).sub(new V3(...A)).normalize();
    s.as('#0b0b0c', M.matt).pipe(
      [B, [B[0] - d.x * 0.09, B[1] - d.y * 0.09, B[2] - d.z * 0.09]],
      [r1 * 0.98, r1 * 0.6],
      { seg: 16 },
    );
    s.as('#6f6c68', M.titan)
      .at(...B)
      .geo(
        new THREE.TorusGeometry(r1 * 1.04, 0.003, 6, s.seg(20)).applyQuaternion(
          new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), d),
        ),
      )
      .pop();
  };
  const heads = pipes === 'v4' ? [-0.075, 0.075] : [-0.14, -0.047, 0.047, 0.14];
  for (const x of heads)
    tube(
      [
        [x, 0.47, 0.26],
        [x * 0.95, 0.4, 0.315],
        [x * 0.8, 0.27, 0.27],
        [x * 0.5 - 0.03, 0.19, 0.12],
        [-0.05, 0.18, -0.05],
      ],
      0.022,
    );
  tube(
    [
      [-0.05, 0.18, -0.05],
      [-0.07, 0.185, -0.2],
      [-0.105, 0.23, -0.34],
    ],
    0.031,
    heat.slice(3),
  );
  if (pipes === 'v4')
    for (const x of heads)
      tube(
        [
          [x, 0.63, -0.1],
          [x, 0.68, -0.2],
          [x * 0.8, 0.765, -0.36],
          [x * 0.55, 0.86, -0.62],
        ],
        0.02,
      );
  if (can === 'side') muffler([-0.115, 0.25, -0.36], [-0.2, 0.42, -0.86], 0.031, 0.052);
  else muffler([-0.105, 0.23, -0.34], [-0.165, 0.29, -0.58], 0.031, 0.046);
  if (pipes === 'v4') {
    if (can === 'under')
      both((q) => muffler([q * 0.043, 0.862, -0.63], [q * 0.044, 0.975, -0.9], 0.022, 0.035));
    else both((q) => muffler([q * 0.043, 0.862, -0.63], [q * 0.043, 0.945, -0.83], 0.022, 0.031));
  }

  /* ---------- rests, levers, small things ---------- */
  both((q) => {
    s.as('#2b2d31', M.anod);
    s.plate(
      [
        [-0.2, 0.6],
        [-0.26, 0.6],
        [-0.39, 0.47],
        [-0.4, 0.43],
        [-0.34, 0.42],
        [-0.29, 0.47],
        [-0.22, 0.5],
      ],
      q * 0.152,
      0.008,
      {
        holes: hi
          ? [
              [-0.25, 0.555, 0.012],
              [-0.31, 0.487, 0.012],
            ]
          : [],
      },
    );
    s.as('#9a9da2', M.alu).pipe(
      [
        [q * 0.15, PEGS.y - 0.012, PEGS.z],
        [q * 0.245, PEGS.y - 0.012, PEGS.z],
      ],
      0.0105,
      { seg: 10 },
    );
    if (hi)
      for (let i = 0; i < 5; i++)
        s.as('#6d7075', M.alu).turn(
          [
            [0.0128, 0.17 + i * 0.015],
            [0.0128, 0.176 + i * 0.015],
          ],
          0,
          PEGS.y - 0.012,
          PEGS.z,
          { seg: 8 },
        );
    s.as('#17181b', M.carbon).plate(
      [
        [-0.33, 0.5],
        [-0.42, 0.56],
        [-0.46, 0.52],
        [-0.42, 0.46],
        [-0.36, 0.45],
      ],
      q * 0.165,
      0.003,
    ); // heel guard
  });
  s.as('#9a9da2', M.alu);
  s.pipe(
    [
      [0.17, 0.455, -0.33],
      [0.175, 0.43, -0.2],
      [0.2, 0.432, -0.19],
    ],
    0.006,
    { seg: 6 },
  ); // gear lever, left
  s.pipe(
    [
      [0.2, 0.432, -0.205],
      [0.225, 0.432, -0.205],
    ],
    0.008,
    { seg: 8 },
  );
  s.pipe(
    [
      [-0.17, 0.455, -0.33],
      [-0.172, 0.425, -0.2],
      [-0.215, 0.425, -0.19],
    ],
    0.006,
    { seg: 6 },
  ); // back brake, right
  // rear shock
  s.as('#c79a3a', M.anod).pipe(
    [
      [0, 0.62, -0.2],
      [0, 0.44, -0.3],
    ],
    0.024,
    { seg: 12 },
  );
  if (hi) {
    s.as('#d8d9db', M.steel);
    const Q = [];
    for (let i = 0; i <= 42; i++) {
      const a = i * 0.9;
      Q.push([Math.cos(a) * 0.036, 0.605 - i * 0.0036, -0.208 - i * 0.002 + Math.sin(a) * 0.034]);
    }
    s.pipe(Q, 0.0052, { seg: 5, n: 120 });
  }
  // the dash behind the screen, on its bracket; aerial and camera
  s.as('#17181b', M.carbon).box(0, 0.957, 0.548, 0.15, 0.088, 0.012, { rx: 0.62, r: 0.004 });
  s.pipe(
    [
      [0, 0.93, 0.56],
      [0, 0.88, 0.66],
      [0, 0.84, 0.82],
    ],
    0.007,
    { seg: 6 },
  );
  s.as('#1d1f22', M.plastic).box(0, 1.106, -0.79, 0.03, 0.03, 0.05, { r: 0.006 });
  s.as('#0a0c10', [0.05, 0, 0]).box(0, 1.109, -0.818, 0.018, 0.018, 0.004);
  if (tail !== 'fin')
    s.as('#1d1f22', M.plastic).pipe(
      [
        [0.02, 1.12, -0.87],
        [0.022, 1.185, -0.9],
      ],
      0.0035,
      { seg: 5 },
    );
  s.as('#ffffff', STICK);
  void P;
  return s.build();
}

/** The screen: thin clear plastic. */
function screenOf(def, fine) {
  const s = new Shell({ fine });
  const { nose } = def.shape;
  const w = [1, 0.95, 1.06][nose];
  const dy = [0, 0.012, -0.008][nose];
  s.as('#ffffff', [0.03, 0, 0]);
  s.skin(
    [
      [
        0.76,
        [
          [0, 0.95 + dy],
          [0.005, 0.95 + dy],
          [0.01 * w, 0.95 + dy],
        ],
      ],
      [
        0.678,
        [
          [0, 1.044 + dy],
          [0.052 * w, 1.034 + dy],
          [0.088 * w, 0.995 + dy],
        ],
      ],
      [
        0.57,
        [
          [0, 1.112],
          [0.088 * w, 1.088],
          [0.138 * w, 1.004],
        ],
      ],
      [
        0.475,
        [
          [0, 1.152],
          [0.108 * w, 1.118],
          [0.167 * w, 0.988],
        ],
      ],
      [
        0.436,
        [
          [0, 1.163, 0],
          [0.115 * w, 1.125, 0.01],
          [0.172 * w, 0.987, 0.02],
        ],
      ],
    ],
    { na: 14, nb: 12 },
  );
  return s.build();
}

/** What turns with the bars and stays up: clamps, outer tubes, handlebars, levers. */
function bars(def, fine) {
  const s = new Shell({ fine, uv: sideUV });
  const both = (f) => [1, -1].forEach(f);
  const hi = fine > 0.6;
  const along = (y) => HEAD.z + (HEAD.y - y) * Math.tan(RAKE) + 0.012; // the leg's line
  s.as('#3a3c40', M.anod);
  for (const y of [0.905, 0.76]) {
    s.box(0, y, along(y) - 0.02, 0.25, 0.022, 0.062, { rx: RAKE, r: 0.006 });
  }
  s.as('#c9ccd0', M.steel).pipe(
    [
      [0, 0.9, along(0.9) - 0.03],
      [0, 0.93, along(0.93) - 0.03],
    ],
    0.016,
    { seg: 6 },
  );
  both((q) => {
    s.as(def.fork, M.anod).pipe(
      [
        [q * 0.108, 0.935, along(0.935)],
        [q * 0.108, 0.555, along(0.555)],
      ],
      0.0275,
      { seg: 18 },
    );
    s.as('#1c4a8c', M.anod).pipe(
      [
        [q * 0.108, 0.935, along(0.935)],
        [q * 0.108, 0.947, along(0.947)],
      ],
      0.019,
      { seg: 10 },
    );
    s.as('#24262a', M.anod).pipe(
      [
        [q * 0.108, 0.575, along(0.575)],
        [q * 0.108, 0.548, along(0.548)],
      ],
      0.0305,
      { seg: 18 },
    );
    // clip-ons, swept back and down, and a rubber grip
    const A = [q * 0.12, GRIPS.y + 0.004, along(0.87) - 0.004];
    const B = [q * 0.33, GRIPS.y - 0.012, GRIPS.z - 0.034];
    const on = (t) => A.map((v, i) => lerp(v, B[i], t));
    s.as('#24262a', M.anod).pipe([A, B], 0.0112, { seg: 10 });
    s.as('#24262a', M.anod).box(q * 0.12, GRIPS.y + 0.004, along(0.87) - 0.004, 0.062, 0.03, 0.062, {
      rx: RAKE,
      r: 0.006,
    });
    s.as('#0e0f10', M.rubber).pipe([on(0.44), on(0.97)], 0.0158, { seg: 12 });
    s.as('#9a9da2', M.alu).pipe([on(0.97), on(1.02)], 0.017, { seg: 10 });
    // lever and the guard in front of it
    s.as(q < 0 ? '#b9bcc0' : '#2b2d31', M.alu);
    s.pipe(
      [
        [q * 0.165, GRIPS.y + 0.002, 0.445],
        [q * 0.22, GRIPS.y - 0.002, 0.447],
        [q * 0.29, GRIPS.y - 0.008, 0.418],
        [q * 0.335, GRIPS.y - 0.012, 0.402],
      ],
      [0.0085, 0.0065, 0.0055, 0.007],
      { seg: 7 },
    );
    s.as('#17181b', M.carbon).pipe(
      [
        [q * 0.338, GRIPS.y - 0.012, GRIPS.z - 0.034],
        [q * 0.352, GRIPS.y - 0.01, 0.38],
        [q * 0.338, GRIPS.y - 0.006, 0.46],
        [q * 0.28, GRIPS.y - 0.004, 0.488],
      ],
      [0.008, 0.009, 0.0085, 0.006],
      { seg: 7 },
    );
    // the button box
    s.as('#121316', M.plastic).box(q * 0.186, GRIPS.y + 0.012, 0.383, 0.04, 0.034, 0.034, {
      ry: q * -0.1,
      r: 0.005,
    });
    if (hi)
      ['#c8141c', '#1d8a4e', '#e8d22a', '#e9ecef'].forEach((c, i) =>
        s
          .as(c, M.plastic)
          .box(q * (0.176 + (i % 2) * 0.02), GRIPS.y + 0.021 - (i >> 1) * 0.016, 0.3645, 0.009, 0.009, 0.005),
      );
  });
  // master cylinder and its little tank, right; thumb brake, left
  s.as('#8d6a2e', M.anod).box(-0.172, GRIPS.y + 0.004, 0.43, 0.05, 0.026, 0.028, { r: 0.005 });
  s.as('#d9d3b8', [0.3, 0, 0])
    .at(-0.176, 0.935, 0.44)
    .geo(new THREE.CylinderGeometry(0.0165, 0.0165, 0.04, s.seg(14)))
    .pop();
  s.as('#121316', M.plastic)
    .at(-0.176, 0.958, 0.44)
    .geo(new THREE.CylinderGeometry(0.0185, 0.0185, 0.009, s.seg(14)))
    .pop();
  s.as('#8d6a2e', M.anod).pipe(
    [
      [0.2, GRIPS.y - 0.02, 0.36],
      [0.235, GRIPS.y - 0.032, 0.335],
    ],
    0.006,
    { seg: 6 },
  );
  // brake lines
  s.as('#1a1b1e', M.rubber).pipe(
    [
      [-0.18, 0.88, 0.45],
      [-0.12, 0.84, 0.54],
      [-0.05, 0.72, 0.56],
      [-0.085, 0.56, 0.57],
    ],
    0.0045,
    { seg: 5 },
  );
  // steering damper across the front
  s.as('#c79a3a', M.anod).pipe(
    [
      [0.06, 0.935, 0.44],
      [-0.05, 0.935, 0.46],
    ],
    0.011,
    { seg: 8 },
  );
  s.as('#d8d9db', M.steel).pipe(
    [
      [0.06, 0.935, 0.44],
      [0.12, 0.935, 0.43],
    ],
    0.005,
    { seg: 6 },
  );
  return s.build();
}

/** What goes up and down with the front wheel: sliders, axle, calipers, mudguard, brake ducts. */
function legs(def, fine) {
  const s = new Shell({ fine, uv: sideUV });
  const both = (f) => [1, -1].forEach(f);
  const hi = fine > 0.6;
  const along = (y) => HEAD.z + (HEAD.y - y) * Math.tan(RAKE) + 0.012;
  both((q) => {
    s.as('#1a1a1c', M.steel).pipe(
      [
        [q * 0.108, 0.66, along(0.66)],
        [q * 0.108, 0.36, along(0.36)],
      ],
      0.0225,
      { seg: 14 },
    );
    s.as('#2b2d31', M.anod);
    s.pipe(
      [
        [q * 0.108, 0.42, along(0.42)],
        [q * 0.108, 0.33, along(0.33) + 0.004],
        [q * 0.108, RF, FZ],
      ],
      [0.027, 0.029, 0.031],
      { seg: 12 },
    );
    s.turn(
      [
        [0.0, 0.026],
        [0.03, 0.026],
        [0.03, -0.026],
        [0.0, -0.026],
      ],
      q * 0.108,
      RF,
      FZ,
      { seg: 18 },
    );
    s.as('#c9ccd0', M.steel).turn(
      [
        [0, 0.034],
        [0.014, 0.034],
        [0.016, 0.02],
      ],
      q * 0.108,
      RF,
      FZ,
      { seg: 6 },
    );
    // the caliper: two halves gripping the disc from behind, pistons, bridge
    const a = 2.72; // where on the disc it sits (from +z over the top)
    const [cy, cz] = [RF + Math.sin(a) * 0.146, FZ + Math.cos(a) * 0.146];
    s.at(q * 0.0745, cy, cz, -(a - PI / 2));
    s.as('#a8772c', M.anod);
    s.box(q * 0.021, 0, 0, 0.022, 0.062, 0.128, { r: 0.007 });
    s.box(q * -0.021, 0, 0, 0.022, 0.062, 0.128, { r: 0.007 });
    s.box(0, 0.03, 0, 0.06, 0.016, 0.1, { r: 0.004 });
    if (hi) {
      s.as('#d9dadc', M.steel);
      for (const z of [-0.036, 0.036])
        s.turn(
          [
            [0, 0.036],
            [0.014, 0.036],
            [0.016, 0.03],
          ],
          0,
          0,
          z,
          { seg: 12 },
        );
      for (const z of [-0.036, 0.036])
        s.turn(
          [
            [0.016, -0.03],
            [0.014, -0.036],
            [0, -0.036],
          ],
          0,
          0,
          z,
          { seg: 12 },
        );
    }
    s.pop();
    s.as('#2b2d31', M.anod).pipe(
      [
        [q * 0.105, cy + 0.05, cz + 0.06],
        [q * 0.105, cy - 0.05, cz + 0.05],
      ],
      0.01,
      { seg: 6 },
    );
    // the scoop that feeds it air
    s.as('#1b1c1f', M.carbon);
    s.surf(
      (u, v) => {
        const an = 1.05 + u * 1.5;
        const r = 0.175 + 0.012 * Math.sin(v * PI);
        return [
          q * (0.112 + 0.036 * Math.sin(v * PI) * (1 - u * 0.4)),
          RF + Math.sin(an) * r * (0.72 + v * 0.42),
          FZ + Math.cos(an) * r * (0.72 + v * 0.42),
        ];
      },
      { na: 10, nb: 6, both: false, inside: q < 0 },
    );
  });
  // mudguard
  if (def.id === 'aurelia' || def.id === 'norrvik') s.as('#1b1c1f', M.carbon);
  else s.as(def.color, [0.24, 0, 0]);
  s.surf(
    (u, v, q) => {
      const an = 0.78 + u * 1.95;
      const half = 0.069 * (0.5 + 0.5 * Math.sin(clamp(0.1 + u * 0.95) * PI) ** 0.6);
      const t = v * PI * 0.5;
      const r =
        RF + 0.009 - 0.052 * (1 - Math.cos(t)) - (v > 0.72 ? (v - 0.72) * 0.32 * Math.sin(u * PI) ** 0.7 : 0);
      return [q * Math.sin(t) * half, RF + Math.sin(an) * r, FZ + Math.cos(an) * r];
    },
    { na: 26, nb: 10 },
  );
  s.as('#1b1c1f', M.carbon);
  both((q) =>
    s.plate(
      [
        [FZ - 0.05, RF + 0.3],
        [FZ - 0.19, RF + 0.24],
        [FZ - 0.16, RF + 0.1],
        [FZ - 0.07, RF + 0.12],
      ],
      q * 0.083,
      0.004,
    ),
  );
  return s.build();
}

/** The swingarm with chain, back brake and the scoop under it. Modelled where it stands; it turns about PIVOT. */
function swing(def, fine) {
  const s = new Shell({ fine, uv: sideUV });
  const hi = fine > 0.6;
  const fibre = def.shape.duct === 2 || def.shape.nose === 1;
  if (fibre) s.as('#1e1f23', M.carbon);
  else s.as('#8b8e93', [0.38, 0.85, 0]);
  for (const q of [1, -1])
    s.at(q * 0.128, 0, 0, 0, q * 0.02)
      .plate(
        q > 0
          ? [
              [-0.2, 0.45],
              [-0.19, 0.36],
              [-0.3, 0.315],
              [-0.5, 0.285],
              [-0.72, 0.278],
              [-0.79, 0.3],
              [-0.795, 0.355],
              [-0.72, 0.372],
              [-0.56, 0.41],
              [-0.44, 0.475],
              [-0.31, 0.49],
            ]
          : [
              [-0.2, 0.45],
              [-0.19, 0.36],
              [-0.3, 0.32],
              [-0.5, 0.3],
              [-0.72, 0.284],
              [-0.79, 0.3],
              [-0.795, 0.355],
              [-0.72, 0.372],
              [-0.56, 0.4],
              [-0.42, 0.45],
              [-0.3, 0.46],
            ],
        0,
        0.03,
        { bevel: 0.006 },
      )
      .pop();
  s.box(0, 0.42, -0.315, 0.25, 0.1, 0.06, { r: 0.012 });
  s.box(0, 0.36, -0.27, 0.25, 0.05, 0.05, { r: 0.01 });
  // axle, adjusters, paddock stand hooks
  s.as('#c9ccd0', M.steel).turn(
    [
      [0, -0.165],
      [0.016, -0.165],
      [0.018, -0.15],
    ],
    0,
    RR,
    RZ,
    { seg: 6 },
  );
  s.turn(
    [
      [0.018, 0.15],
      [0.016, 0.165],
      [0, 0.165],
    ],
    0,
    RR,
    RZ,
    { seg: 6 },
  );
  s.as('#2b2d31', M.anod);
  for (const q of [1, -1]) s.box(q * 0.146, RR, RZ, 0.008, 0.05, 0.075, { r: 0.002 });
  s.as('#c8141c', M.anod);
  for (const q of [1, -1])
    s.pipe(
      [
        [q * 0.145, 0.29, -0.66],
        [q * 0.172, 0.29, -0.66],
      ],
      0.009,
      { seg: 8 },
    );
  // chain: two runs and a guard of carbon over the top
  s.as('#8d8268', [0.45, 0.85, 0]);
  const [r1, r2, z1] = [0.036, 0.094, -0.2];
  for (const q of [1, -1]) {
    const A = [0.108, 0.402 + q * r1, z1];
    const B = [0.108, RR + q * r2, RZ];
    if (hi) {
      const n = 34;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const y = lerp(A[1], B[1], t) - (q < 0 ? Math.sin(t * PI) * 0.012 : 0);
        s.box(0.108, y, lerp(A[2], B[2], t), i % 2 ? 0.017 : 0.011, 0.0125, 0.0165, {
          rx: Math.atan2(A[1] - B[1], A[2] - B[2]) * -1,
        });
      }
    } else
      s.box(0.108, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2, 0.014, 0.012, 0.52, {
        rx: -Math.atan2(A[1] - B[1], A[2] - B[2]),
      });
  }
  s.as('#1b1c1f', M.carbon);
  s.plate(
    [
      [-0.34, 0.5],
      [-0.7, 0.45],
      [-0.76, 0.44],
      [-0.76, 0.425],
      [-0.4, 0.47],
    ],
    0.125,
    0.004,
  );
  s.plate(
    [
      [-0.6, 0.29],
      [-0.72, 0.24],
      [-0.8, 0.24],
      [-0.8, 0.26],
      [-0.66, 0.3],
    ],
    0.12,
    0.005,
  ); // the fin that keeps fingers out
  // hugger over the tyre
  s.surf(
    (u, v, q) => {
      const an = 0.2 + u * 1.5;
      const t = v * PI * 0.5;
      const r = RR + 0.016 - 0.055 * (1 - Math.cos(t));
      return [q * Math.sin(t) * 0.108, RR + Math.sin(an) * r, RZ + Math.cos(an) * r];
    },
    { na: 12, nb: 8 },
  );
  // the scoop in front of the tyre, low down
  s.skin(
    [
      [
        -0.27,
        [
          [0, 0.255],
          [0.07, 0.253],
          [0.095, 0.235],
          [0.09, 0.2],
          [0, 0.192],
        ],
      ],
      [
        -0.36,
        [
          [0, 0.235],
          [0.075, 0.233],
          [0.1, 0.215],
          [0.095, 0.175],
          [0, 0.165],
        ],
      ],
      [
        -0.42,
        [
          [0, 0.2, 0.02],
          [0.075, 0.198, 0.02],
          [0.1, 0.185, 0.01],
          [0.095, 0.15],
          [0, 0.14],
        ],
      ],
    ],
    { na: 6, nb: 12 },
  );
  s.pipe(
    [
      [0.1, 0.23, -0.31],
      [0.12, 0.31, -0.36],
    ],
    0.006,
    { seg: 5 },
  );
  s.pipe(
    [
      [-0.1, 0.23, -0.31],
      [-0.12, 0.31, -0.36],
    ],
    0.006,
    { seg: 5 },
  );
  // back caliper, hanging under the arm on the right
  s.as('#a8772c', M.anod).box(-0.098, RR - 0.075, RZ + 0.072, 0.05, 0.05, 0.07, { rx: 0.8, r: 0.006 });
  return s.build();
}

/** A wheel about its own axle, tyre and brakes with it. */
function wheel(def, fine, front, stripe) {
  const s = new Shell({ fine, uv: () => [0.5, 0.5] });
  const hi = fine > 0.6;
  const [R, W, rim] = front ? [RF, 0.06, 0.222] : [RR, 0.1, 0.222];
  // slicks: round from edge to edge, scrubbed grey where they work
  const prof = [];
  const n = hi ? 9 : 5;
  const th = R - rim;
  for (let i = -n; i <= n; i++) {
    const t = i / n;
    const a = (t * PI) / 2;
    prof.push([rim + th * (0.18 + 0.82 * Math.cos(a) ** (front ? 0.62 : 0.5)), Math.sin(a) * W]);
  }
  const part = (P, c, k) => s.as(c, k).turn(P, 0, 0, 0, { seg: hi ? 56 : 26, smooth: true });
  const e = Math.round(n * 0.34);
  part([[rim - 0.004, -W * 0.8], [rim + th * 0.1, -W * 0.97], ...prof.slice(0, e + 1)], '#0c0c0d', M.rubber);
  part(prof.slice(e, prof.length - e), '#161617', [0.7, 0, 0]);
  part(
    [...prof.slice(prof.length - e - 1), [rim + th * 0.1, W * 0.97], [rim - 0.004, W * 0.8]],
    '#0c0c0d',
    M.rubber,
  );
  // the coloured band that tells the compound
  for (const q of [1, -1]) {
    const P = [
      [rim + th * 0.17, q * W * 0.992],
      [rim + th * 0.235, q * W * 1.002],
    ];
    s.as(stripe, [0.7, 0, 0]).turn(q > 0 ? P : P.reverse(), 0, 0, 0, {
      seg: hi ? 56 : 26,
      smooth: true,
      a0: 0.2,
      a1: 2.6,
    });
    s.turn(q > 0 ? P : P, 0, 0, 0, { seg: hi ? 56 : 26, smooth: true, a0: 0.2 + PI, a1: 2.6 + PI });
  }
  // rim: a barrel with rolled lips
  const rw = front ? 0.048 : 0.082;
  s.as(def.rim, [0.36, 0.55, 0]);
  const barrel = [
    [rim + 0.003, -rw - 0.004],
    [rim - 0.006, -rw - 0.006],
    [rim - 0.017, -rw + 0.004],
    [rim - 0.022, -rw * 0.6],
    [rim - 0.028, 0],
    [rim - 0.022, rw * 0.6],
    [rim - 0.017, rw - 0.004],
    [rim - 0.006, rw + 0.006],
    [rim + 0.003, rw + 0.004],
  ];
  s.turn(barrel, 0, 0, 0, { seg: hi ? 48 : 22, smooth: true });
  // spokes: thin blades in pairs
  s.as(def.rim, SPOKE);
  const pairs = def.shape.nose === 2 ? 5 : front ? 5 : 6;
  for (let i = 0; i < pairs; i++)
    for (const q of [1, -1]) {
      const a = (i / pairs) * PI * 2;
      const a1 = a + q * (def.shape.nose === 1 ? 0.06 : 0.16);
      const a2 = a + q * 0.27;
      const lx = front ? 0.012 : 0.03;
      const p = (r, an, x) => [x, Math.cos(an) * r, Math.sin(an) * r];
      const o = q * (front ? 1 : 1);
      s.pipe(
        [p(0.03, a1 * 1, o * lx), p(0.11, lerp(a1, a2, 0.4), o * lx * 0.8), p(rim - 0.02, a2, 0)],
        [0.013, 0.009, 0.011],
        { seg: 6, n: hi ? 5 : 2, close: false },
      );
    }
  // hub and axle
  s.as('#5a5d62', [0.36, 0.85, 0]).turn(
    [
      [0, -0.08],
      [0.02, -0.08],
      [0.026, -0.05],
      [0.036, -0.03],
      [0.036, 0.03],
      [0.026, 0.05],
      [0.02, 0.08],
      [0, 0.08],
    ],
    0,
    0,
    0,
    { seg: 20 },
  );
  // carbon discs on their carriers
  const disc = (x, r0, r1, t) => {
    s.as('#2f2f31', DISC);
    s.turn(
      [
        [r0, x - t],
        [r1, x - t],
        [r1, x + t],
        [r0, x + t],
        [r0, x - t],
      ],
      0,
      0,
      0,
      { seg: hi ? 52 : 24 },
    );
    s.as('#24262a', M.anod);
    const m = hi ? 9 : 5;
    for (let i = 0; i < m; i++) {
      const a = (i / m) * PI * 2;
      s.pipe(
        [
          [x * 0.8, Math.cos(a) * 0.03, Math.sin(a) * 0.03],
          [x, Math.cos(a + 0.22) * (r0 + 0.006), Math.sin(a + 0.22) * (r0 + 0.006)],
        ],
        [0.0085, 0.0065],
        { seg: 5, close: false },
      );
      if (hi)
        s.as('#c79a3a', M.anod)
          .turn(
            [
              [0, x - t - 0.003],
              [0.0075, x - t - 0.003],
              [0.0075, x + t + 0.003],
              [0, x + t + 0.003],
            ],
            0,
            Math.cos(a + 0.22) * r0,
            Math.sin(a + 0.22) * r0,
            { seg: 8 },
          )
          .as('#24262a', M.anod);
    }
  };
  if (front) for (const q of [1, -1]) disc(q * 0.0745, 0.118, 0.17, 0.0038);
  else {
    disc(-0.098, 0.07, 0.11, 0.0028);
    // the big sprocket, left
    s.as('#8a7a4a', M.anod);
    const P = [];
    const m = hi ? 40 : 20;
    for (let i = 0; i < m * 2; i++) {
      const a = (i / m) * PI;
      const r = i % 2 ? 0.0985 : 0.09;
      P.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
    s.plate(P, 0.108, 0.006, {
      bevel: 0,
      holes: hi
        ? [0, 1, 2, 3, 4].map((i) => [Math.sin(i * 1.2566) * 0.06, Math.cos(i * 1.2566) * 0.06, 0.018])
        : [],
    });
  }
  return s.build();
}

/* ================================ surfaces ================================ */
const FRAG = {
  color: /* glsl */ `#include <color_fragment>
  float bkS = vMat.z; float bkCarbon = 0.0; float bkGlow = 0.0;
  if ( bkS > 2.5 ) { vec4 q = texture2D( bkPic, vUv ); if ( q.a < 0.5 ) discard; diffuseColor.rgb = q.rgb; }
  else if ( bkS > 1.5 ) {
    diffuseColor.rgb = texture2D( bkPic, vUv ).rgb * 0.72;
    if ( ! gl_FrontFacing ) { bkCarbon = 1.0; diffuseColor.rgb = vec3( 0.012 ); }
  } else if ( bkS > 0.5 ) bkCarbon = 1.0;
  else if ( bkS < -1.5 && bkS > -2.5 ) {
    // spokes going round too fast to see one by one
    float n = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    if ( n < bkSpin * 0.62 ) discard;
  } else if ( bkS < -2.5 ) bkGlow = 1.0;
  if ( bkCarbon > 0.5 ) {
    // twill: bundles of fibre crossing over and under, two by two
    vec2 q = vJp.zy * 210.0 + vJp.x * vec2( 170.0, 60.0 ); vec2 c = floor( q );
    float over = step( 1.5, mod( c.x + c.y, 4.0 ) );
    vec2 f = fract( q );
    float th = over > 0.5 ? f.x : f.y;
    float near = 1.0 - smoothstep( 1.2, 5.0, length( vViewPosition ) );
    diffuseColor.rgb *= mix( 1.0, ( over > 0.5 ? 1.35 : 0.62 ) * ( 0.75 + 0.5 * sin( th * 3.1416 ) ), near );
  }`,
  rough: `float roughnessFactor = vMat.x;
  if ( bkS > 1.5 && ! gl_FrontFacing ) roughnessFactor = 0.6;
  roughnessFactor = clamp( roughnessFactor + ( rlNoise( vJp.zy * 23.0 + vJp.x * 9.0 ) - 0.5 ) * 0.1, 0.05, 1.0 );`,
  glow: `#include <emissivemap_fragment>
  if ( bkS < -0.5 && bkS > -1.5 ) {
    // carbon brakes run at up to a thousand degrees: dull red first, orange when they have really worked
    float h = bkHot * ( 0.75 + 0.25 * rlNoise( vJp.zy * 60.0 ) );
    totalEmissiveRadiance += vec3( 2.6, 0.3 * h, 0.02 ) * h * h * 0.9;
  }
  totalEmissiveRadiance += vec3( 5.0, 0.16, 0.08 ) * bkGlow * bkLamp;`,
};
/** Everything on a bike in one material. o.coat: a layer of clear lacquer (costs a little; close-ups and good cards). */
function bikeMaterial(picture, coat) {
  const m = new (coat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0,
    envMapIntensity: 1,
    side: THREE.DoubleSide,
    ...(coat ? { clearcoat: 1, clearcoatRoughness: 0.04 } : {}),
  });
  const u = { bkPic: { value: picture }, bkHot: { value: 0 }, bkSpin: { value: 0 }, bkLamp: { value: 0 } };
  m.userData.u = u;
  m.userData.shiny = true;
  m.defines = { ...(m.defines || {}), USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat, vJp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vJp = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vMat, vJp; uniform sampler2D bkPic; uniform float bkHot, bkSpin, bkLamp;',
      )
      .replace('#include <color_fragment>', FRAG.color)
      .replace('#include <roughnessmap_fragment>', FRAG.rough)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', FRAG.glow);
    if (coat)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\n  material.clearcoat *= bkS > 0.5 && gl_FrontFacing ? ( bkS > 1.5 ? 1.0 : 0.6 ) : 0.0;',
      );
  };
  m.customProgramCacheKey = () => `bike${coat ? 1 : 0}`;
  return REAL.patch(m, {});
}
let GLASS = null;
function glass() {
  if (GLASS) return GLASS;
  const m = new THREE.MeshStandardMaterial({
    color: 0x0c0e10,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.2,
  });
  m.userData.shiny = true;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <output_fragment>',
      `{ float f = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ); f = f * f * f;
  outgoingLight += radiance * ( 0.05 + 0.75 * f );
  diffuseColor.a = clamp( 0.13 + 0.55 * f + dot( outgoingLight, vec3( 0.33 ) ) * 0.3, 0.0, 0.9 ); }
#include <output_fragment>`,
    );
  };
  m.customProgramCacheKey = () => 'screen';
  return (GLASS = REAL.patch(m, {}));
}

/* ================================ putting one together ================================ */
const models = new Map();
/** All geometry of a type, once. fine: 1 close up, 0.5 in the pack, 0.24 far off (then in one piece). */
function model(def, fine, stripe) {
  const key = `${def.id}|${fine}|${stripe}`;
  if (models.has(key)) return models.get(key);
  const m = {
    body: chassis(def, fine),
    screen: screenOf(def, fine),
    bars: bars(def, fine),
    legs: legs(def, fine),
    swing: swing(def, fine),
    front: wheel(def, fine, true, stripe),
    rear: wheel(def, fine, false, stripe),
  };
  models.set(key, m);
  return m;
}
const farModels = new Map();
/** The whole bike as one mesh, for when it is only a few pixels high. */
function farModel(def, stripe) {
  const key = def.id + stripe;
  if (farModels.has(key)) return farModels.get(key);
  const m = model(def, 0.26, stripe);
  const list = [
    [m.body, 0, 0, 0],
    [m.bars, 0, 0, 0],
    [m.legs, 0, 0, 0],
    [m.swing, 0, 0, 0],
    [m.front, 0, RF, FZ],
    [m.rear, 0, RR, RZ],
  ];
  const g = new THREE.BufferGeometry();
  const idx = [];
  let base = 0;
  const out = {};
  for (const [q, x, y, z] of list) {
    const c = q.clone().translate(x, y, z);
    for (const k of ['position', 'normal', 'uv', 'color', 'aMat'])
      (out[k] = out[k] || []).push(c.attributes[k].array);
    for (const i of c.index.array) idx.push(i + base);
    base += c.attributes.position.count;
  }
  for (const k in out) {
    const n = out[k].reduce((a, b) => a + b.length, 0);
    const A = new Float32Array(n);
    let o = 0;
    for (const a of out[k]) (A.set(a, o), (o += a.length));
    g.setAttribute(k, new THREE.BufferAttribute(A, k === 'uv' ? 2 : 3));
  }
  g.setIndex(idx.length && base > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
  g.computeBoundingSphere();
  farModels.set(key, g);
  return g;
}

/** The dash: what the rider sees, drawn on a small canvas a few times a second. */
function makeDash() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 144;
  const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.138, 0.078),
    new THREE.MeshBasicMaterial({ map: t, toneMapped: false }),
  );
  m.position.set(0, 0.9615, 0.5405);
  m.rotation.set(0.62, PI, 0);
  let last = -1;
  return {
    mesh: m,
    draw(b, o, time) {
      if (time - last < 0.066 && time >= last) return;
      last = time;
      g.fillStyle = '#05070a';
      g.fillRect(0, 0, 256, 144);
      const r = clamp((b.rpm - 5000) / 13200);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = i / 26 < r ? (i > 21 ? '#ff3b30' : i > 16 ? '#ffb01f' : '#e9ecef') : '#22262c';
        g.fillRect(8 + i * 9.3, 8 + (i < 10 ? 10 - i : 0), 7, 22 - (i < 10 ? 10 - i : 0));
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = b.rpm > 17300 ? '#ff3b30' : '#f6f4ef';
      g.font = '900 84px "Exo 2", sans-serif';
      g.fillText(b.u < 0.5 && b.gas < 0.1 ? 'N' : String((b.gear || 0) + 1), 128, 88);
      g.fillStyle = '#f6f4ef';
      g.font = '800 34px "Exo 2", sans-serif';
      g.fillText(String(Math.round(b.u * 3.6)), 48, 74);
      g.fillText(o.lapText || '--', 212, 74);
      g.fillStyle = '#8b9098';
      g.font = '700 14px "Exo 2", sans-serif';
      g.fillText('KM/H', 48, 100);
      g.fillText('LAP', 212, 100);
      g.fillStyle = o.warn ? '#ff3b30' : '#3a3f47';
      g.fillRect(8, 122, 240, 16);
      g.fillStyle = '#05070a';
      g.font = '800 13px "Exo 2", sans-serif';
      g.fillText(o.warn || o.note || 'MAP 2   TC 3   EB 2', 128, 131);
      t.needsUpdate = true;
    },
    dispose() {
      t.dispose();
      m.geometry.dispose();
      m.material.dispose();
    },
  };
}

/**
 * def: a bike from data.js. o: { color, no (number), code (three letters), tyre (colour of the band), quality: 'low' |
 * 'medium' | 'high', show (seen close up), dash (true: with a working display) }.
 * Returns { group, lean (the frame that leans), chassis (the frame the rider sits in), bars (turns with the handlebars),
 * update(body, dt, o), setPaint, setFar, dispose }.
 */
export function makeBike(def, o = {}) {
  const low = o.quality === 'low' || REAL.LOW;
  const fine = o.show ? (low ? 0.7 : 1.25) : o.mine ? (low ? 0.62 : 1) : low ? 0.4 : 0.62;
  const stripe = o.tyre || '#e33b32';
  const G = model(def, fine, stripe);
  const group = new THREE.Group();
  const lean = new THREE.Group();
  const pitch = new THREE.Group();
  const frame = new THREE.Group();
  group.add(lean);
  lean.add(pitch);
  pitch.add(frame);

  let color = o.color || def.color;
  const size = o.show || o.mine ? (low ? 1024 : 2048) : low ? 512 : 1024;
  const no = String(o.no ?? 1);
  let pic = livery(def, color, no, o.code, size);
  pic.anisotropy = low ? 2 : 8;
  const mat = bikeMaterial(pic, !low && !!(o.show || o.mine));
  const U = mat.userData.u;
  const mesh = (g, parent, m = mat, cast = true) => {
    const e = new THREE.Mesh(g, m);
    e.castShadow = cast;
    e.receiveShadow = m === mat && !low;
    e.userData.live = true;
    parent.add(e);
    return e;
  };
  const parts = [mesh(G.body, frame)];
  const screen = mesh(G.screen, frame, glass(), false);
  screen.renderOrder = 2;
  parts.push(screen);
  // the front end: turns about the steering head, which leans back
  const head = new THREE.Group();
  head.position.copy(HEAD);
  head.rotation.x = -RAKE;
  frame.add(head);
  const steer = new THREE.Group();
  head.add(steer);
  const back = new THREE.Group(); // (undoes the rake, so everything is modelled upright)
  back.rotation.x = RAKE;
  back.position.copy(
    HEAD.clone()
      .negate()
      .applyAxisAngle(new V3(1, 0, 0), RAKE),
  );
  steer.add(back);
  parts.push(mesh(G.bars, back));
  const slider = new THREE.Group(); // the lower half, on its springs
  back.add(slider);
  parts.push(mesh(G.legs, slider));
  const wf = new THREE.Group();
  wf.position.set(0, RF, FZ);
  slider.add(wf);
  parts.push(mesh(G.front, wf));
  // the back end
  const arm = new THREE.Group();
  arm.position.set(0, PIVOT[0], PIVOT[1]);
  frame.add(arm);
  const armIn = new THREE.Group();
  armIn.position.set(0, -PIVOT[0], -PIVOT[1]);
  arm.add(armIn);
  parts.push(mesh(G.swing, armIn));
  const wr = new THREE.Group();
  wr.position.set(0, RR, RZ);
  armIn.add(wr);
  parts.push(mesh(G.rear, wr));
  const dash = o.dash ? makeDash() : null;
  if (dash) frame.add(dash.mesh);
  const far = mesh(farModel(def, stripe), pitch, mat, true);
  far.visible = false;

  sharpAll(group);

  let [spinF, spinR, fk, rk, hot, st] = [0, 0, 0, 0, 0, 0];
  let isFar = false;
  const bike = {
    def,
    group,
    lean,
    pitch,
    chassis: frame,
    bars: back,
    steer,
    mat,
    parts,
    get far() {
      return isFar;
    },
    setFar(on) {
      if (on === isFar) return;
      isFar = on;
      far.visible = on;
      frame.visible = !on;
    },
    setPaint(c, n = no) {
      color = c;
      const was = pic;
      pic = livery(def, color, String(n), o.code, size);
      pic.anisotropy = was.anisotropy;
      U.bkPic.value = pic;
      was.dispose();
    },
    /**
     * Shapes it to a body from ride.js: lean, wheelie, springs, wheels, bars, brakes. x: { t, steer (handlebar, rad),
     * lapText, warn, note, lamp }.
     */
    update(b, dt, x = {}) {
      const t = x.t || 0;
      const a = b.lean || 0;
      lean.rotation.z = a;
      // the tyres are round: leaning, the bike rolls onto their side
      lean.position.y = 0.085 * (1 - Math.cos(a));
      lean.position.x = -0.085 * Math.sin(a) * 0.4;
      // front wheel up: about where the back tyre stands; back wheel up: about the front
      const up = b.wh || 0;
      const st1 = b.stop || 0;
      const zc = up > st1 ? RZ : FZ;
      const an = up > st1 ? -up : st1;
      pitch.rotation.set(an, 0, 0);
      pitch.position.set(0, zc * Math.sin(an), zc - zc * Math.cos(an));
      // the back steps out: the bike turns about its front tyre
      const yaw = -(b.slide || 0);
      pitch.rotation.y = yaw;
      pitch.position.x -= FZ * Math.sin(yaw);
      if (isFar) return;
      // springs
      const load = Math.min(1, Math.abs(b.aLat || 0) / 17);
      const buzz =
        Math.sin(t * 71) * 0.0025 * Math.min(1, b.u / 40) + (b.shake || 0) * Math.sin(t * 47) * 0.008;
      fk = damp(
        fk,
        clamp(
          (b.brake || 0) * 0.062 * Math.min(1, b.u / 12) +
            load * 0.034 +
            0.012 -
            up * 0.3 -
            (b.gas || 0) * 0.014,
          -0.012,
          0.085,
        ),
        14,
        dt,
      );
      rk = damp(
        rk,
        clamp(
          (b.gas || 0) * 0.018 +
            load * 0.03 +
            0.01 +
            (b.low || 0) * 0.052 -
            (b.brake || 0) * 0.026 -
            st1 * 0.5,
          -0.03,
          0.085,
        ),
        11,
        dt,
      );
      const [f, r] = [fk + buzz, rk - buzz];
      // both wheels stay on the ground, the body comes down over them
      frame.position.y = -((f * -RZ + r * FZ) / (FZ - RZ));
      frame.rotation.x = Math.atan((f - r) / (FZ - RZ));
      slider.position.set(0, f * Math.cos(RAKE) ** 2, -f * Math.sin(RAKE) * Math.cos(RAKE));
      arm.rotation.x = Math.asin(clamp(r / (PIVOT[1] - RZ), -0.3, 0.3)) * 1;
      // bars: into the bend at walking pace, against the slide, slapping when it goes light
      const want =
        clamp((x.steer || 0) - (b.slide || 0) * 0.9, -0.42, 0.42) + (b.shake || 0) * Math.sin(t * 58) * 0.075;
      st = damp(st, want, 24, dt);
      steer.rotation.y = -st;
      // wheels (never so fast that they seem to turn backwards)
      const v = b.u || 0;
      spinF = (spinF + Math.min(v / RF, 74 + (v % 7)) * dt * (up > 0.12 ? 0.85 : 1)) % (PI * 2);
      spinR = (spinR + Math.min((v / RR) * (1 + (b.spin || 0) * 0.3), 71 + (v % 5)) * dt) % (PI * 2);
      wf.rotation.x = spinF;
      wr.rotation.x = spinR;
      U.bkSpin.value = clamp((v - 9) / 22);
      hot = clamp(hot + ((b.brake || 0) * Math.min(1, v / 55) * 0.62 - hot * (0.16 + v * 0.0035)) * dt, 0, 1);
      U.bkHot.value = hot;
      U.bkLamp.value = x.lamp ? (Math.sin(t * 24) > 0 ? 1.2 : 0.1) : 0.05;
      if (dash) dash.draw(b, x, t);
    },
    get hot() {
      return hot;
    },
    dispose() {
      pic.dispose();
      mat.dispose();
      if (dash) dash.dispose();
      group.removeFromParent();
    },
  };
  return bike;
}
/** Frees every model (not needed between races: they are shared). */
export function dropModels() {
  for (const m of models.values()) for (const g of Object.values(m)) g.dispose();
  for (const g of farModels.values()) g.dispose();
  models.clear();
  farModels.clear();
}
