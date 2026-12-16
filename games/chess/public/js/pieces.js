// Chess piece artwork, drawn with vector paths on a 100 x 100 grid (no image files).
// Each piece is a few simple shapes; they are all outlined first and then all filled,
// so the outline goes round the whole silhouette without lines where the shapes overlap.
import { PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING } from './chess.js';

const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const rrect = (x, y, w, h, r) =>
  `M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + h - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const BASE = rrect(20, 80, 60, 11, 4.5);
const LOW_BODY = 'M37 62C37 70 33 75 30 81L70 81C67 75 63 70 63 62Z';

const SHAPES = {
  [PAWN]: {
    parts: [
      circle(50, 31, 12.5),
      rrect(35, 45, 30, 7.5, 3.75),
      'M40 50C41 62 35 72 30 81L70 81C65 72 59 62 60 50Z',
      rrect(23, 80, 54, 11, 4.5),
    ],
  },
  [ROOK]: {
    parts: [
      'M26 17H37V24H45V17H55V24H63V17H74V37H26Z',
      rrect(28, 34, 44, 8, 2.5),
      'M34 41H66L69 77H31Z',
      rrect(26, 73, 48, 9, 3),
      BASE,
    ],
    detail: ['M34 41H66', 'M31 73H69'],
  },
  [KNIGHT]: {
    parts: [
      'M33 81C33 66 40 58 46 50C40 52 34 54 28 50C22 46 21 40 25.5 35.5L40 22C42 16 46 13 50 12L52.5 4.5L58.5 12C72 16 78.5 32 75.5 52C73.5 64 70.5 72 70.5 81Z',
      BASE,
    ],
    detail: ['M61 17C70 25 72 41 68 61'],
    dots: [
      [45, 26, 3],
      [28.5, 42, 1.8],
    ],
  },
  [BISHOP]: {
    parts: [
      circle(50, 12, 5.5),
      'M50 17C63.5 27 66.5 40 59.5 51.5L40.5 51.5C33.5 40 36.5 27 50 17Z',
      rrect(34, 50, 32, 7.5, 3.75),
      'M41 56C41 66 36 72 33 81L67 81C64 72 59 66 59 56Z',
      BASE,
    ],
    detail: ['M55.5 27L46.5 40'],
  },
  [QUEEN]: {
    parts: [
      circle(23, 27, 5),
      circle(36.5, 20.5, 5),
      circle(50, 16, 5.5),
      circle(63.5, 20.5, 5),
      circle(77, 27, 5),
      'M23 30L33 50L37 24L45 48L50 19L55 48L63 24L67 50L77 30L70 58H30Z',
      rrect(30, 56, 40, 8, 4),
      LOW_BODY,
      BASE,
    ],
    detail: ['M31 58H69'],
  },
  [KING]: {
    parts: [
      rrect(46.5, 3, 7, 23, 2),
      rrect(39.5, 9, 21, 7, 2),
      'M50 26C60 23 75 27 75 38C75 46 69 52 65 58H35C31 52 25 46 25 38C25 27 40 23 50 26Z',
      rrect(30, 56, 40, 8, 4),
      LOW_BODY,
      BASE,
    ],
    detail: ['M50 29V55', 'M35 58H65'],
  },
};
const PATHS = {};
for (const [t, s] of Object.entries(SHAPES))
  PATHS[t] = {
    parts: s.parts.map((d) => new Path2D(d)),
    detail: (s.detail || []).map((d) => new Path2D(d)),
    dots: s.dots || [],
  };

export const PIECE_SETS = {
  classic: { label: 'Classic', w: ['#ffffff', '#dcd7cc', '#2d2a26'], b: ['#55555e', '#1b1b20', '#0b0b0d'] },
  ivory: {
    label: 'Ivory & Ruby',
    w: ['#fffaf0', '#eadcc0', '#3d3122'],
    b: ['#d4424e', '#7d1622', '#3a070d'],
  },
  ocean: {
    label: 'Pearl & Navy',
    w: ['#ffffff', '#d7e5f2', '#22354a'],
    b: ['#3d5f8f', '#15284a', '#081326'],
  },
};

/** Draws a piece (type 1-6, black true/false) centred at x, y in a square of `size` pixels. */
export function drawPiece(c, type, black, x, y, size, set = 'classic', alpha = 1) {
  const P = PATHS[type];
  if (!P) return;
  const col = (PIECE_SETS[set] || PIECE_SETS.classic)[black ? 'b' : 'w'];
  const k = size / 100;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x - size / 2, y - size / 2 + size * 0.02);
  c.scale(k, k);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  // outline pass (with a soft shadow), then fill pass
  c.shadowColor = 'rgba(0,0,0,0.28)';
  c.shadowBlur = 5 * k;
  c.shadowOffsetY = 2.5 * k;
  c.strokeStyle = col[2];
  c.lineWidth = 6.2;
  for (const p of P.parts) c.stroke(p);
  c.shadowColor = 'transparent';
  const g = c.createLinearGradient(25, 5, 75, 95);
  g.addColorStop(0, col[0]);
  g.addColorStop(1, col[1]);
  c.fillStyle = g;
  for (const p of P.parts) c.fill(p);
  c.strokeStyle = black ? 'rgba(255,255,255,0.35)' : col[2];
  c.lineWidth = 2.4;
  for (const d of P.detail) c.stroke(d);
  c.fillStyle = black ? 'rgba(255,255,255,0.7)' : col[2];
  for (const [cx, cy, r] of P.dots) {
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
