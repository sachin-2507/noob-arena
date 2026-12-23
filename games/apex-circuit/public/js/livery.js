// Race liveries painted on a canvas: both flanks and the car from above, in true proportions, so writing reads the
// right way round on either side. Teams and sponsors are made up.
/* global REAL */
export const TEAMS = [
  { name: 'Moreau', team: 'Équipe Moreau', num: 7, look: 1, a: '#16409c', b: '#f1f1ec', c: '#e0342a' },
  { name: 'Kade', team: 'Kade Racing', num: 14, look: 3, a: '#e8a90c', b: '#141518', c: '#f3f2ee' },
  { name: 'Lindqvist', team: 'Nordhavn GT', num: 22, look: 2, a: '#e9e9e4', b: '#0c6ea8', c: '#101216' },
  { name: 'Okafor', team: 'Greenline', num: 31, look: 4, a: '#0d6b4a', b: '#d9c48a', c: '#0b1210' },
  { name: 'Sato', team: 'Team Kitsune', num: 44, look: 0, a: '#f0ede6', b: '#c4161c', c: '#17181b' },
  { name: 'Ferreira', team: 'Rio Verde', num: 58, look: 2, a: '#1a1c20', b: '#38b36a', c: '#f1c40f' },
  { name: 'Novak', team: 'Novak Motors', num: 63, look: 1, a: '#d9541a', b: '#17191d', c: '#f4efe4' },
  { name: 'Brandt', team: 'Brandt Sport', num: 77, look: 4, a: '#8f959c', b: '#c81e25', c: '#121316' },
  { name: 'Achebe', team: 'Blue Heron', num: 86, look: 3, a: '#5db4d8', b: '#0d2340', c: '#f2efe8' },
];
/** Paints for the player: base, second, third colour. */
export const PAINTS = [
  { name: 'Red', a: '#ab1410', b: '#f2f0ea', c: '#15161a' },
  { name: 'Racing green', a: '#0b3f2c', b: '#d8b04a', c: '#f0ece0' },
  { name: 'Midnight blue', a: '#0d1f4a', b: '#e8e6df', c: '#e2562a' },
  { name: 'White', a: '#ecebe6', b: '#c8161d', c: '#15161a' },
  { name: 'Graphite', a: '#25282d', b: '#d7d9dc', c: '#e0342a' },
  { name: 'Orange', a: '#e4570f', b: '#101319', c: '#f3efe6' },
  { name: 'Silver', a: '#aeb3b8', b: '#14161a', c: '#c3151c' },
];
export const LOOKS = ['Slash', 'Stripes', 'Blade', 'Blocks', 'Pinline'];
const SPONSORS = [
  'VELOCE',
  'TORQUE OIL',
  'HILLCREST',
  'KESTREL',
  'NORDLYS',
  'MERIDIAN',
  'ARGENT',
  'PIKE & SONS',
];
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

export function livery(size, { a, b, c, look = 0, num = 1, name = '', seed = 1 }) {
  return REAL.canvas(
    size,
    size,
    (g) => {
      const M = size / 4.8; // pixels in a metre along the car
      const N = size / 4.6; // and across
      g.fillStyle = a;
      g.fillRect(0, 0, size, size);
      const path = (P, map) => {
        g.beginPath();
        P.forEach((p, i) => (i ? g.lineTo(...map(p)) : g.moveTo(...map(p))));
        g.closePath();
        g.fill();
      };
      const left = ([z, y]) => [(2.4 - z) * M, (1.3 - y) * N];
      const right = ([z, y]) => [(z + 2.4) * M, (2.6 - y) * N];
      const top = ([z, x]) => [(z + 2.4) * M, (3.6 - x) * N];
      const side = (color, P) => {
        g.fillStyle = color;
        for (const [map, y] of [
          [left, 0],
          [right, 1.3],
        ]) {
          g.save();
          g.beginPath();
          g.rect(0, y * N, size, 1.3 * N);
          g.clip();
          path(P, map);
          g.restore();
        }
      };
      const above = (color, P, both = true) => {
        g.save();
        g.beginPath();
        g.rect(0, 2.6 * N, size, 2 * N);
        g.clip();
        g.fillStyle = color;
        path(P, top);
        if (both)
          path(
            P.map(([z, x]) => [z, -x]),
            top,
          );
        g.restore();
      };
      const band = (color, z0, z1, lean = 0.35) => {
        side(color, [
          [z0, -0.1],
          [z1, -0.1],
          [z1 - lean, 1.4],
          [z0 - lean, 1.4],
        ]);
        above(color, [
          [z0 - lean * 0.62, 0],
          [z1 - lean * 0.62, 0],
          [z1 - lean * 0.55, 1.1],
          [z0 - lean * 0.55, 1.1],
        ]);
      };
      if (look === 0) {
        // a broad slash over the tail
        band(b, -2.6, -0.62, 0.7);
        band(c, -0.6, -0.5, 0.7);
        above(b, [
          [1.0, 0],
          [2.6, 0],
          [2.6, 0.3],
          [1.3, 0.2],
        ]);
      } else if (look === 1) {
        // two stripes over the top
        for (const [x0, x1] of [[0.09, 0.36]])
          above(b, [
            [-2.6, x0],
            [2.6, x0],
            [2.6, x1],
            [-2.6, x1],
          ]);
        above(c, [
          [-2.6, 0.39],
          [2.6, 0.39],
          [2.6, 0.415],
          [-2.6, 0.415],
        ]);
        side(b, [
          [-2.6, 0.1],
          [2.6, 0.1],
          [2.6, 0.215],
          [-2.6, 0.215],
        ]);
      } else if (look === 2) {
        // a blade that widens towards the tail
        side(b, [
          [2.5, 0.42],
          [0.4, 0.4],
          [-2.6, 0.02],
          [-2.6, 0.72],
          [0.4, 0.56],
        ]);
        side(c, [
          [2.5, 0.45],
          [0.4, 0.58],
          [-2.6, 0.76],
          [-2.6, 0.82],
          [0.4, 0.6],
        ]);
        above(b, [
          [2.6, 0],
          [2.6, 0.5],
          [0.8, 0.2],
          [-1, 0],
        ]);
      } else if (look === 3) {
        // the front half in another colour, broken into blocks
        band(b, 0.95, 2.8, -0.25);
        band(b, 0.62, 0.82, -0.25);
        band(b, 0.44, 0.52, -0.25);
        band(c, -1.95, -1.86, -0.25);
        band(b, -2.6, -2.02, -0.25);
      } else {
        // one fine line, a coloured skirt and a coloured roof
        side(b, [
          [-2.6, 0.05],
          [2.6, 0.05],
          [2.6, 0.25],
          [-2.6, 0.33],
        ]);
        side(c, [
          [-2.6, 0.35],
          [2.6, 0.268],
          [2.6, 0.285],
          [-2.6, 0.372],
        ]);
        above(b, [
          [0.2, 0],
          [0.2, 0.52],
          [-1.9, 0.42],
          [-1.9, 0],
        ]);
        above(c, [
          [0.9, 0.02],
          [2.6, 0.02],
          [2.6, 0.05],
          [0.9, 0.05],
        ]);
      }
      const light = (h) => {
        const v = parseInt(h.slice(1), 16);
        return ((v >> 16) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11) / 255;
      };
      const ink = (bg) => (light(bg) > 0.5 ? '#121317' : '#f4f3ee');
      /* writing: at z, y on both flanks; h metres tall */
      const words = (t, z, y, h, color, { font = 'italic 800', max = 1.2 } = {}) => {
        g.fillStyle = color;
        g.font = `${font} ${h * N * 1.35}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const map of [left, right]) {
          const [x, q] = map([z, y]);
          g.save();
          g.translate(x, q);
          g.scale(M / N, 1);
          g.fillText(t, 0, 0, max * N);
          g.restore();
        }
      };
      const S = (k) => SPONSORS[(seed * 3 + k) % SPONSORS.length];
      const low = look === 4 ? b : look === 1 ? b : a;
      words(
        S(0),
        0.1,
        look === 2 ? 0.3 : 0.31,
        0.085,
        ink(look === 2 ? a : low === b && look === 4 ? a : a),
        { max: 0.95 },
      );
      words(S(1), -1.34, 0.825, 0.05, ink(look === 0 || look === 3 ? (look === 0 ? b : a) : a), {
        max: 0.55,
      });
      words(S(2), 1.32, 0.775, 0.042, ink(look === 3 ? b : a), { max: 0.42 });
      words(S(3), -2.0, look === 2 ? 0.45 : 0.56, 0.05, ink(look === 0 || look === 2 || look === 3 ? b : a), {
        max: 0.4,
      });
      words(S(4), 1.98, 0.5, 0.04, ink(look === 3 ? b : a), { max: 0.3 });
      words(name.toUpperCase(), 0.12, 0.84, 0.042, ink(a), { font: '700', max: 0.7 });
      /* the number: a white panel on each door and on the bonnet */
      const plate = (x, y, w, h, turn) => {
        g.save();
        g.translate(x, y);
        g.rotate(turn);
        g.fillStyle = '#f4f3ee';
        g.fillRect(-w / 2, -h / 2, w, h);
        g.fillStyle = '#c3151c';
        g.fillRect(-w / 2, h / 2 - h * 0.17, w, h * 0.17);
        g.fillStyle = '#f4f3ee';
        g.font = `700 ${h * 0.13}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('HILLCREST GT CUP', 0, h / 2 - h * 0.077, w * 0.9);
        g.fillStyle = '#121317';
        g.font = `italic 800 ${h * 0.86}px ${FONT}`;
        g.fillText(String(num), -w * 0.02, -h * 0.06, w * 0.88);
        g.restore();
      };
      plate(...left([0.12, 0.575]), 0.5 * M, 0.37 * N, 0);
      plate(...right([0.12, 0.575]), 0.5 * M, 0.37 * N, 0);
      // on the bonnet it is read from in front
      plate(...top([1.42, look === 1 ? -0.0 : 0]), 0.36 * M, 0.3 * M, -Math.PI / 2);
      // and the roof number from the stands
      g.save();
      g.translate(...top([-0.42, 0]));
      g.rotate(-Math.PI / 2);
      g.fillStyle = ink(look === 4 ? b : look === 0 ? b : look === 1 ? b : a);
      if (look !== 1) {
        g.font = `italic 800 ${0.5 * M}px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(num), 0, 0);
      }
      g.restore();
      // small marks real cars carry: tow hook and cut-off arrows, the tyre maker by the wheels
      words('▲', 2.12, 0.44, 0.03, '#e8202a', { font: '700', max: 0.1 });
      g.fillStyle = '#e8202a';
      g.beginPath();
      g.arc(...top([0.78, 0.5]), 0.03 * M, 0, 7);
      g.fill();
    },
    { srgb: true },
  );
}
