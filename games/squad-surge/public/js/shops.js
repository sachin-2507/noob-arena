// What is inside the shops along the streets: for each kind of shop three pictures, one behind the other, that the
// front's glass shows at their depth: the wall at the back, what stands half way in, and what is laid out in the window.
// Drawn here once, all in one picture of 4 x 4 cells; a cell is 6.2 m wide: 3.1 m of wall, then 1.92 m, then 1.55 m.
import * as THREE from 'three';

export const KIND = [
  'ramen',
  'clothes',
  'grocery',
  'pharmacy',
  'lamps',
  'screens',
  'cafe',
  'bakery',
  'laundry',
  'books',
  'bank',
  'pizza',
  'flowers',
  'hall',
];

const M = 512 / 6.2; // units in a metre
let g, R; // the canvas and the dice in use
const pick = (a) => a[Math.floor(R() * a.length)];
const between = (a, b) => a + R() * (b - a);
const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;

function rect(x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}
/** A solid thing: lit from above, darker below. */
function box(x, y, w, h, c, r = 0) {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
  const s = g.createLinearGradient(0, y, 0, y + h);
  s.addColorStop(0, 'rgba(255,255,255,0.22)');
  s.addColorStop(0.12, 'rgba(255,255,255,0.05)');
  s.addColorStop(1, 'rgba(0,0,0,0.32)');
  g.fillStyle = s;
  g.fill();
}
/** Something round, with its light side and its dark side. */
function round(x, y, w, h, c, r = Math.min(w, h) / 2) {
  g.fillStyle = c;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
  const s = g.createLinearGradient(x, 0, x + w, 0);
  s.addColorStop(0, 'rgba(0,0,0,0.4)');
  s.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  s.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = s;
  g.fill();
}
function ball(x, y, r, c) {
  const s = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  s.addColorStop(0, 'rgba(255,255,255,0.5)');
  s.addColorStop(0.4, 'rgba(255,255,255,0)');
  s.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = c;
  g.fill();
  g.fillStyle = s;
  g.fill();
}
function glow(x, y, r, c, a = 0.5) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, `rgba(${c},${a})`);
  s.addColorStop(1, `rgba(${c},0)`);
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function line(pts, w, c) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}
function write(s, x, y, size, c, face = 'Arial, sans-serif', weight = 700) {
  g.font = `${weight} ${size}px ${face}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = c;
  g.fillText(s, x, y);
}
function wall(c, foot = 'rgba(0,0,0,0.25)') {
  rect(0, 0, 512, 256, c);
  for (let i = 0; i < 260; i++)
    rect(R() * 512, R() * 256, between(6, 40), 1, `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},0.025)`);
  rect(0, 244, 512, 12, foot);
}
function tiles(c, w, h, y0 = 0, y1 = 256) {
  for (let y = y0, k = 0; y < y1; y += h, k++)
    for (let x = -(k % 2) * w * 0.5; x < 512; x += w) {
      rect(x, y, w - 1, h - 1, c);
      rect(x, y, w - 1, h - 1, `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.07})`);
      rect(x, y, w - 1, 1, 'rgba(255,255,255,0.18)');
    }
}
function planks(c, n, y0, y1) {
  for (let i = 0; i < n; i++) {
    rect((i * 512) / n, y0, 512 / n - 1, y1 - y0, c);
    rect((i * 512) / n, y0, 512 / n - 1, y1 - y0, `rgba(0,0,0,${R() * 0.22})`);
    for (let k = 0; k < 4; k++) rect((i * 512) / n + R() * (512 / n), y0, 0.8, y1 - y0, 'rgba(0,0,0,0.1)');
  }
}
/** A shelf with rows, each filled by put(x, foot, height) which tells how far along it went. */
function shelf(x, y, w, h, rows, put, wood = '#6b5138') {
  rect(x, y, w, h, '#1d1915');
  const s = h / rows;
  for (let i = 0; i < rows; i++) {
    const foot = y + (i + 1) * s - 3;
    g.save();
    g.beginPath();
    g.rect(x + 2, y, w - 4, h);
    g.clip();
    let at = x + 3;
    while (at < x + w - 4) at += put(at, foot, s - 7, i) || 5;
    g.restore();
    const d = g.createLinearGradient(0, foot - s + 3, 0, foot - s + 16);
    d.addColorStop(0, 'rgba(0,0,0,0.6)');
    d.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = d;
    g.fillRect(x, foot - s + 3, w, 14);
    box(x, foot, w, 3.4, wood);
  }
  rect(x, y, 2.5, h, wood);
  rect(x + w - 2.5, y, 2.5, h, wood);
}
const goods = {
  bottle(x, f, h, c = hsl(pick([95, 130, 30, 20, 210]), 45, between(16, 34))) {
    const w = 6.5;
    round(x, f - h * 0.55, w, h * 0.55, c, 1.5);
    round(x + w * 0.32, f - h * 0.86, w * 0.36, h * 0.36, c, 1);
    rect(x + 0.4, f - h * 0.4, w - 0.8, h * 0.2, pick(['#e8dcc0', '#d8c08a', '#c44a34', '#eee']));
    return w + 1;
  },
  can(x, f, h, c = hsl(between(0, 360), 55, between(28, 50))) {
    const n = h > 26 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      round(x, f - 11 * (k + 1), 8, 10.4, c, 1);
      rect(x + 0.6, f - 11 * (k + 1) + 3, 6.8, 3.4, 'rgba(245,238,220,0.8)');
    }
    return 8.8;
  },
  carton(x, f, h, c = hsl(between(0, 360), 50, between(30, 58))) {
    const [w, t] = [between(9, 17), h * between(0.6, 0.95)];
    box(x, f - t, w, t, c);
    rect(x + 1.5, f - t * 0.75, w - 3, t * 0.28, 'rgba(250,245,232,0.8)');
    rect(x + 2, f - t * 0.35, w * 0.5, 1.4, 'rgba(20,20,20,0.5)');
    return w + 1;
  },
  book(x, f, h) {
    const [w, t] = [between(2.4, 6), h * between(0.62, 0.96)];
    box(x, f - t, w, t, hsl(pick([8, 20, 32, 45, 140, 200, 215, 350]), between(18, 48), between(14, 46)));
    rect(x + 0.5, f - t * 0.85, w - 1, 1.2, 'rgba(235,205,140,0.65)');
    rect(x + 0.5, f - t * 0.2, w - 1, 1, 'rgba(235,205,140,0.5)');
    return w + 0.35;
  },
  loaf(x, f, h) {
    const w = between(15, 24);
    for (let k = 0; k < 2; k++) {
      ball(x + w * 0.5, f - 6 - k * 7, 7, hsl(between(26, 34), 58, between(30, 46)));
      round(x + 1, f - 11 - k * 8, w - 2, 10, hsl(between(25, 34), 60, between(32, 50)), 5);
      for (let i = 0; i < 3; i++)
        line(
          [
            [x + 5 + i * 5, f - 10 - k * 8],
            [x + 8 + i * 5, f - 5 - k * 8],
          ],
          1,
          'rgba(255,225,170,0.6)',
        );
    }
    return h > 0 ? w + 2 : w;
  },
  cup(x, f) {
    round(x, f - 8, 8, 8, pick(['#e9e4da', '#d7cfc0', '#3d5a5a', '#a6482e']), 2);
    return 9.5;
  },
  folded(x, f, h) {
    const n = Math.floor(h / 5);
    const c = pick([
      [210, 16],
      [28, 20],
      [0, 0],
      [350, 30],
      [90, 12],
    ]);
    for (let k = 0; k < n; k++)
      box(x, f - 5 * (k + 1), 25, 4.7, hsl(c[0], c[1], 18 + k * between(4, 9)), 1.6);
    return 29;
  },
};

/** Somebody who works here or is buying something. x: the middle, f: the floor. */
function person(
  x,
  f,
  {
    top = '#33404c',
    legs = '#20242c',
    skin = pick(['#c68e6c', '#8d5a3c', '#e0ac88', '#6b412b']),
    hair = pick(['#17110d', '#3a2417', '#5c4128']),
    apron,
    hat,
    side = 1,
  } = {},
) {
  const h = between(1.62, 1.82) * M;
  const y = (k) => f - h * k;
  round(x - 11, y(0.49), 10, h * 0.49, legs, 3);
  round(x + 1, y(0.49), 10, h * 0.49, legs, 3);
  round(x - 14, y(0.83), 28, h * 0.36, top, 8);
  round(x - 19 * side - 3.5, y(0.81), 7.5, h * 0.34, top, 4);
  line(
    [
      [x + 15 * side, y(0.78)],
      [x + 18 * side, y(0.62)],
      [x + 27 * side, y(0.56)],
    ],
    7,
    top,
  );
  ball(x + 28 * side, y(0.555), 3.6, skin);
  if (apron) box(x - 10, y(0.74), 20, h * 0.36, apron, 2);
  round(x - 3.4, y(0.87), 7, 8, skin, 2);
  ball(x, y(0.925), 9.2, skin);
  g.beginPath();
  g.arc(x, y(0.935), 9.7, Math.PI * 0.95, Math.PI * 2.05);
  g.fillStyle = hat || hair;
  g.fill();
  if (hat) box(x - 9, y(1.03), 18, 9, hat, 3);
}
function counter(x, w, h, front, top = '#b99a6c') {
  box(x, 128 - h, w, h, front);
  for (let i = x + 14; i < x + w; i += 26) rect(i, 128 - h + 7, 1, h - 10, 'rgba(0,0,0,0.35)');
  box(x - 3, 128 - h - 4, w + 6, 6, top, 1);
}
const table = (x, w, h = 62, c = '#8a6a44') => {
  box(x, 128 - h, w, 4.5, c, 1);
  for (const k of [x + 4, x + w - 7]) rect(k, 128 - h + 4, 3, h - 4, '#1d1a18');
};
const chair = (x, c = '#2a2320') => {
  box(x, 128 - 38, 26, 4, c, 1);
  box(x, 128 - 72, 4, 38, c, 1);
  rect(x + 1, 128 - 36, 2.4, 36, c);
  rect(x + 22, 128 - 36, 2.4, 36, c);
};
const plant = (x, f, h, pot = '#a8583a') => {
  for (let i = 0; i < 26; i++) {
    const a = between(-1.3, 1.3);
    const l = h * between(0.4, 0.78);
    line(
      [
        [x, f - h * 0.22],
        [x + Math.sin(a) * l * 0.6, f - h * 0.25 - Math.cos(a) * l * 0.7],
        [x + Math.sin(a) * l, f - h * 0.2 - Math.cos(a) * l],
      ],
      between(1.6, 3.6),
      hsl(between(88, 128), 36, between(14, 34)),
    );
  }
  round(x - h * 0.12, f - h * 0.25, h * 0.24, h * 0.25, pot, 2);
};
const flower = (x, f, h, c) => {
  for (let i = 0; i < 8; i++) {
    const a = between(-0.6, 0.6);
    const [tx, ty] = [x + Math.sin(a) * h, f - 10 - Math.cos(a) * h * 0.8];
    line(
      [
        [x, f - 8],
        [tx, ty],
      ],
      1.1,
      '#3c6a34',
    );
    ball(tx, ty, between(3, 4.8), Array.isArray(c) ? pick(c) : c);
  }
  round(x - 7, f - 14, 14, 14, pick(['#8b9499', '#6c5140', '#d8d2c4']), 2);
};
const screen = (x, y, w, h, hue = between(0, 360)) => {
  box(x - 1.5, y - 1.5, w + 3, h + 3, '#08090a', 1);
  const s = g.createLinearGradient(x, y, x + w, y + h);
  s.addColorStop(0, hsl(hue, 70, 62));
  s.addColorStop(0.5, hsl(hue + 40, 65, 38));
  s.addColorStop(1, hsl(hue + 90, 70, 22));
  g.fillStyle = s;
  g.fillRect(x, y, w, h);
  for (let i = 0; i < 4; i++) glow(x + R() * w, y + R() * h, h * 0.3, '255,240,220', 0.35);
};
const pendant = (x, y, r, c = '255,214,150') => {
  rect(x - 0.6, 0, 1.2, y, '#181614');
  glow(x, y, r * 4.5, c, 0.55);
  ball(x, y, r, `rgb(${c})`);
  ball(x, y, r * 0.8, '#fff6e2');
};
const poster = (x, y, w, h, hue, words) => {
  rect(x, y, w, h, hsl(hue, 45, 80));
  rect(x + 2, y + 2, w - 4, h * 0.55, hsl(hue, 60, 42));
  ball(x + w / 2, y + h * 0.33, w * 0.24, hsl(hue + 40, 70, 60));
  write(words, x + w / 2, y + h * 0.75, w * 0.2, '#1c1a18');
};

// Every shop: [the wall behind (512 x 256), half way in (512 x 128, open round it), in the window (512 x 128)]
const DRAW = {
  ramen: [
    () => {
      wall('#5a3a22');
      planks('#74492a', 24, 60, 256);
      rect(120, 70, 260, 110, '#2a2c2e');
      tiles('#aab0ae', 14, 8, 74, 176);
      rect(0, 70, 120, 110, '#6c4527');
      rect(380, 70, 132, 110, '#6c4527');
      box(150, 66, 200, 30, '#9aa0a2', 2);
      for (let i = 0; i < 6; i++)
        round(
          140 + i * 38,
          150 - (i % 3) * 5,
          28,
          28 + (i % 3) * 5,
          pick(['#8d9294', '#5a5e60', '#b0b4b4']),
          3,
        );
      shelf(18, 84, 88, 88, 3, goods.cup);
      for (let i = 0; i < 7; i++) {
        rect(394 + i * 16, 84, 12, 80, '#e9dfc6');
        for (let k = 0; k < 6; k++)
          line(
            [
              [397 + i * 16, 92 + k * 12],
              [403 + i * 16, 90 + k * 12 + R() * 5],
              [400 + i * 16, 98 + k * 12],
            ],
            1.4,
            '#241a14',
          );
      }
      for (let i = 0; i < 9; i++) {
        glow(30 + i * 57, 36, 40, '255,90,40', 0.4);
        round(16 + i * 57, 18, 28, 36, '#e2402a', 12);
        for (let k = 0; k < 5; k++) rect(17 + i * 57, 23 + k * 6, 26, 0.8, 'rgba(60,0,0,0.5)');
      }
      box(0, 180, 512, 76, '#4a2d1a');
    },
    () => {
      person(150, 132, { top: '#e8e6e0', hat: '#f1efe8', apron: '#22303a' });
      counter(70, 380, 82, '#5a3520', '#c99a5c');
      for (let i = 0; i < 5; i++) {
        round(110 + i * 72, 30, 22, 11, '#f0ebe0', 5);
        round(116 + i * 72, 74, 26, 7, '#8a2f22', 3);
        rect(127 + i * 72, 81, 3.4, 47, '#26221f');
      }
    },
    () => {
      for (let i = 0; i < 6; i++) {
        box(28 + i * 80, 96, 60, 32, '#3a2418', 1);
        round(36 + i * 80, 76, 44, 20, pick(['#c8402c', '#e8e2d2', '#27323c']), 9);
        ball(50 + i * 80, 77, 7, '#d99a3c');
        ball(64 + i * 80, 76, 7, '#f3ead2');
        line(
          [
            [44 + i * 80, 79],
            [72 + i * 80, 74],
          ],
          3,
          '#5c8a3c',
        );
      }
    },
  ],
  clothes: [
    () => {
      wall('#b9b2a6');
      rect(0, 0, 512, 34, '#2c2a28');
      for (let u = 0; u < 3; u++) {
        const x = 16 + u * 168;
        rect(x, 52, 140, 192, '#3a332c');
        glow(x + 70, 56, 90, '255,226,180', 0.5);
        if (u === 1) shelf(x, 52, 140, 192, 5, goods.folded, '#8a6c4a');
        else
          for (const [y, l] of [
            [62, 78],
            [156, 80],
          ]) {
            rect(x + 4, y, 132, 2.4, '#c9ccce');
            for (let k = 0; k < 15; k++) {
              const c = pick([
                '#1d232c',
                '#2e3440',
                '#5a4632',
                '#8a7a62',
                '#6b2226',
                '#d6d0c2',
                '#3d4a3c',
                '#101114',
              ]);
              box(x + 7 + k * 8.6, y + 5 + R() * 2, 7.6, l * between(0.75, 1), c, 3);
            }
          }
      }
    },
    () => {
      table(60, 150, 66, '#7a5c3c');
      for (let i = 0; i < 4; i++) goods.folded(68 + i * 34, 61, between(12, 26));
      rect(300, 20, 150, 3, '#c6c9cb');
      rect(306, 22, 3, 106, '#aeb2b4');
      rect(441, 22, 3, 106, '#aeb2b4');
      for (let k = 0; k < 14; k++)
        box(
          314 + k * 9,
          25,
          8,
          between(62, 84),
          pick(['#23303f', '#6a5a46', '#8c2f2f', '#c9c2b2', '#16181c', '#44543f']),
          3,
        );
      person(250, 132, { top: '#5a2a34', side: -1 });
    },
    () => {
      for (const [x, coat, under] of [
        [80, '#26303e', '#e4dfd4'],
        [230, '#7c6243', '#2a2a2c'],
        [400, '#4a1f26', '#d8c9a8'],
      ]) {
        round(x - 3, 90, 6, 38, '#9a9ea0', 1);
        round(x - 13, 74, 11, 50, '#1b1e23', 3);
        round(x + 2, 74, 11, 50, '#1b1e23', 3);
        round(x - 18, 14, 36, 68, coat, 9);
        g.beginPath();
        g.moveTo(x - 7, 14);
        g.lineTo(x + 7, 14);
        g.lineTo(x, 46);
        g.fillStyle = under;
        g.fill();
        round(x - 25, 18, 9, 56, coat, 4);
        round(x + 16, 18, 9, 56, coat, 4);
        round(x - 4, 2, 8, 13, '#d9d3c8', 3);
      }
    },
  ],
  grocery: [
    () => {
      wall('#cfc9ba');
      rect(0, 0, 512, 40, '#24543a');
      write('FRESH EVERY DAY', 256, 22, 22, '#f0ead4');
      for (let i = 0; i < 3; i++)
        shelf(
          8 + i * 118,
          50,
          112,
          196,
          6,
          (x, f, h, k) => goods[['bottle', 'can', 'carton', 'can', 'carton', 'bottle'][(k + i) % 6]](x, f, h),
          '#a9adaa',
        );
      rect(366, 46, 140, 204, '#c8ccce');
      rect(371, 52, 130, 192, '#dff0f4');
      for (let k = 0; k < 5; k++)
        for (let x = 374; x < 494; x += 7.6)
          goods.bottle(x, 88 + k * 38, 32, hsl(pick([0, 30, 50, 110, 200, 210]), 60, between(35, 60)));
      for (const x of [370, 435, 500]) rect(x, 46, 3, 204, '#6f7678');
    },
    () => {
      for (let u = 0; u < 2; u++) {
        const x = 40 + u * 150;
        box(x, 74, 132, 54, '#6a4c30');
        for (let r = 0; r < 2; r++)
          for (let c = 0; c < 3; c++) {
            box(x + 3 + c * 43, 40 + r * 26, 40, 25, '#8c6a44');
            const f = pick(['#c7331f', '#e08a1e', '#7fa83a', '#e3c23a', '#5a2a4a', '#3f7a34']);
            for (let i = 0; i < 26; i++) ball(x + 8 + c * 43 + R() * 30, 42 + r * 26 + R() * 14, 4.4, f);
          }
      }
      person(400, 130, { top: '#ded8c8', apron: '#2a5c3c' });
      counter(360, 130, 72, '#7d8a86', '#c9cbc6');
      box(448, 34, 26, 20, '#17191b', 2);
    },
    () => {
      for (let i = 0; i < 5; i++) {
        box(20 + i * 98, 84, 84, 44, '#93703f');
        const f = pick(['#d0341f', '#ea9a24', '#8fb23c', '#6d2c55', '#e6c93c']);
        for (let k = 0; k < 40; k++) ball(28 + i * 98 + R() * 68, 82 + R() * 10 - 4, 5.4, f);
        rect(48 + i * 98, 100, 30, 15, '#f4efdc');
        write(`${1 + Math.floor(R() * 4)}.${Math.floor(R() * 9)}9`, 63 + i * 98, 108, 11, '#1a1a1a');
      }
    },
  ],
  pharmacy: [
    () => {
      wall('#e2ebe7');
      rect(0, 0, 512, 40, '#0f6a54');
      write('DISPENSARY', 256, 22, 20, '#f2fffa');
      for (let i = 0; i < 4; i++)
        if (i !== 1)
          shelf(
            8 + i * 126,
            50,
            118,
            150,
            6,
            (x, f, h) =>
              goods.carton(
                x,
                f,
                h * 0.8,
                pick(['#f4f4f0', '#dfe9f2', '#f0e4d4', '#cfe6dc', '#e8d0d0', '#a8c8dc']),
              ),
            '#f0f2f0',
          );
      glow(193, 116, 70, '60,255,170', 0.6);
      rect(179, 80, 28, 74, '#28e08c');
      rect(156, 103, 74, 28, '#28e08c');
      for (let i = 0; i < 16; i++)
        for (let k = 0; k < 2; k++) box(8 + i * 31.4, 204 + k * 21, 29, 19, '#d5dbd8', 1);
    },
    () => {
      person(210, 130, { top: '#f2f4f2', apron: '#f7f9f7' });
      counter(110, 290, 76, '#e6ece9', '#2c8a6c');
      box(300, 28, 30, 22, '#17191b', 2);
      for (let i = 0; i < 6; i++) goods.carton(130 + i * 16, 47, 26);
    },
    () => {
      for (let i = 0; i < 4; i++) {
        box(24 + i * 124, 92, 96, 36, '#dfe6e2', 1);
        for (let k = 0; k < 6; k++)
          (k % 2 ? goods.bottle : goods.carton)(30 + i * 124 + k * 15, 92, between(26, 44));
      }
      poster(220, 6, 56, 80, 150, 'CARE');
    },
  ],
  lamps: [
    () => {
      wall('#3b3631');
      for (let i = 0; i < 4; i++)
        shelf(
          14 + i * 126,
          110,
          112,
          128,
          3,
          (x, f, h) => {
            glow(x + 9, f - h * 0.6, 26, '255,205,130', 0.55);
            rect(x + 8, f - h * 0.5, 2, h * 0.5, '#b08a4c');
            round(x + 1, f - h * 0.95, 16, h * 0.5, '#ffe6b4', 4);
            return 24;
          },
          '#7a5f42',
        );
      for (let i = 0; i < 13; i++)
        pendant(
          20 + i * 39,
          between(34, 88),
          between(6, 13),
          pick(['255,214,150', '255,196,120', '255,232,196']),
        );
    },
    () => {
      for (const x of [60, 180, 330, 450]) {
        glow(x, 20, 60, '255,210,140', 0.4);
        rect(x - 1.4, 24, 2.8, 100, '#22201e');
        box(x - 14, 124, 28, 4, '#22201e', 2);
        g.beginPath();
        g.moveTo(x - 12, 2);
        g.lineTo(x + 12, 2);
        g.lineTo(x + 21, 28);
        g.lineTo(x - 21, 28);
        g.fillStyle = '#ffe9bf';
        g.fill();
      }
      person(256, 130, { top: '#46505a' });
    },
    () => {
      for (let i = 0; i < 6; i++) {
        const [x, h] = [44 + i * 84, between(50, 84)];
        box(x - 26, 108, 52, 20, '#4a3a2c', 1);
        glow(x, 108 - h + 8, 44, '255,206,130', 0.5);
        round(x - 4, 108 - h * 0.6, 8, h * 0.6, pick(['#b88f4e', '#e2ddd2', '#35505a']), 3);
        round(x - 17, 108 - h, 34, 26, '#fff0cc', 6);
      }
    },
  ],
  screens: [
    () => {
      wall('#1e2226');
      rect(0, 0, 512, 6, '#dff2ff');
      for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) screen(14 + i * 125, 26 + k * 68, 108, 58);
      for (let i = 0; i < 4; i++)
        shelf(
          14 + i * 125,
          166,
          108,
          80,
          2,
          (x, f, h) => goods.carton(x, f, h, pick(['#f2f2f0', '#22262a', '#d8dde0', '#3a6ea8'])),
          '#5a6066',
        );
    },
    () => {
      for (const x of [30, 280]) {
        table(x, 200, 70, '#a88a5e');
        for (let i = 0; i < 6; i++) {
          line(
            [
              [x + 20 + i * 32, 57],
              [x + 23 + i * 32, 46],
            ],
            2,
            '#777c80',
          );
          screen(x + 15 + i * 32, 34, i % 3 ? 9 : 24, 17);
        }
      }
      person(256, 130, { top: '#1f6a9a' });
    },
    () => {
      for (let i = 0; i < 6; i++) {
        box(26 + i * 82, 100, 58, 28, '#e8eaec', 1);
        screen(i % 2 ? 44 + i * 82 : 32 + i * 82, i % 2 ? 54 : 62, i % 2 ? 22 : 46, i % 2 ? 44 : 34);
      }
    },
  ],
  cafe: [
    () => {
      wall('#8a4a34');
      tiles('#8c4d36', 20, 8, 0, 256);
      box(140, 24, 232, 84, '#161a18', 2);
      write('COFFEE', 256, 40, 16, '#efe7d6', 'Georgia, serif');
      for (let k = 0; k < 5; k++)
        for (const x of [152, 262]) {
          rect(x, 56 + k * 10, between(42, 66), 2, 'rgba(240,232,214,0.75)');
          rect(x + 84, 56 + k * 10, 12, 2, 'rgba(240,232,214,0.75)');
        }
      shelf(12, 40, 118, 108, 3, goods.cup);
      shelf(384, 40, 118, 108, 3, goods.bottle);
      box(0, 170, 512, 86, '#3a2a1e');
      box(180, 126, 104, 44, '#b8bcbe', 4);
      for (let i = 0; i < 3; i++) round(192 + i * 32, 138, 16, 9, '#26282a', 2);
      goods.cup(196, 126);
      goods.cup(216, 126);
      for (let i = 0; i < 6; i++) pendant(44 + i * 85, 60 - (i % 2) * 10, 7);
    },
    () => {
      person(120, 130, { top: '#2a2c30', apron: '#6a4a30' });
      counter(40, 250, 74, '#4c3524', '#d0ac78');
      rect(170, 14, 108, 36, 'rgba(225,240,240,0.35)');
      for (let i = 0; i < 6; i++)
        ball(182 + i * 17, 43, 6.5, pick(['#8a4a24', '#e6c39a', '#d0506a', '#4a2a1c']));
      rect(170, 30, 108, 1.4, '#e9eef0');
      table(350, 74, 62, '#9a744a');
      chair(326);
      goods.cup(380, 66);
      person(462, 134, { side: -1, top: '#7a8a94' });
    },
    () => {
      table(50, 84, 60);
      chair(20);
      goods.cup(84, 68);
      table(290, 84, 60);
      chair(380);
      goods.cup(320, 68);
      goods.cup(344, 68);
      plant(210, 128, 100);
      plant(470, 128, 84, '#5a6266');
    },
  ],
  bakery: [
    () => {
      wall('#d9c7a4');
      tiles('#e8dec8', 26, 13, 0, 60);
      write('BAKED THIS MORNING', 256, 30, 20, '#6a3a22', 'Georgia, serif');
      for (let i = 0; i < 4; i++) shelf(10 + i * 125, 64, 116, 184, 4, goods.loaf, '#9c7448');
      for (let i = 0; i < 6; i++) glow(44 + i * 86, 64, 60, '255,214,150', 0.35);
    },
    () => {
      person(330, 130, { top: '#e8e2d6', hat: '#f4f0e8', apron: '#f4efe4' });
      counter(70, 340, 74, '#8a5c38', '#e6cda0');
      rect(90, 8, 190, 42, 'rgba(230,240,238,0.3)');
      for (let k = 0; k < 2; k++) {
        rect(90, 28 + k * 21, 190, 1.4, '#f0f2f0');
        for (let i = 0; i < 11; i++)
          ball(100 + i * 17, 22 + k * 21, 6.6, pick(['#a8622c', '#d89a4c', '#f0dcb8', '#c84a5a', '#5a2f1c']));
      }
    },
    () => {
      for (let i = 0; i < 5; i++) {
        box(18 + i * 100, 94, 84, 34, '#7a5434', 1);
        round(24 + i * 100, 82, 72, 16, '#a88250', 4);
        for (let k = 0; k < 4; k++) goods.loaf(26 + i * 100 + k * 16, 88, 0);
      }
    },
  ],
  laundry: [
    () => {
      wall('#dfe6e8');
      rect(0, 0, 512, 34, '#2b7a9c');
      write('WASH   DRY   FOLD', 256, 18, 18, '#ffffff');
      for (let i = 0; i < 9; i++)
        for (let k = 0; k < 2; k++) {
          const [x, y] = [6 + i * 56, 50 + k * 98];
          box(x, y, 53, 95, k ? '#e8ebec' : '#ccd2d5', 2);
          rect(x + 4, y + 5, 45, 13, '#2f363b');
          rect(x + 8, y + 9, 12, 5, R() < 0.6 ? '#7dffb0' : '#ff9a5a');
          ball(x + 41, y + 11.5, 3.4, '#c9cdd0');
          ball(x + 26.5, y + 54, 21, '#aab1b5');
          ball(x + 26.5, y + 54, 16, '#26313a');
          if (R() < 0.6)
            for (let n = 0; n < 9; n++)
              ball(
                x + 26.5 + between(-9, 9),
                y + 58 + between(-7, 8),
                between(3, 6),
                hsl(between(0, 360), 35, between(40, 72)),
              );
          g.strokeStyle = 'rgba(255,255,255,0.5)';
          g.lineWidth = 1.6;
          g.beginPath();
          g.arc(x + 26.5, y + 54, 13, 3.6, 4.7);
          g.stroke();
        }
    },
    () => {
      box(60, 92, 190, 9, '#c8763a', 2);
      for (const x of [74, 230]) rect(x, 100, 5, 28, '#4a5054');
      person(300, 131, { top: '#a8503c', side: -1 });
      round(320, 64, 46, 26, '#e4e8ea', 5);
      for (let i = 0; i < 7; i++) ball(326 + i * 6, 64, 6, hsl(between(0, 360), 30, between(45, 75)));
      table(390, 100, 66, '#d8dcdd');
      for (let i = 0; i < 3; i++) goods.folded(396 + i * 31, 61, 18);
    },
    () => {
      for (const x of [40, 210, 390]) {
        round(x, 78, 74, 50, pick(['#e6e8e8', '#5a9ab8', '#d8c8a8']), 6);
        for (let k = 0; k < 6; k++) rect(x + 8 + k * 10, 92, 4, 26, 'rgba(0,0,0,0.25)');
        for (let i = 0; i < 10; i++) ball(x + 8 + i * 6.4, 78, 7, hsl(between(0, 360), 28, between(45, 78)));
      }
    },
  ],
  books: [
    () => {
      wall('#4a3524');
      for (let i = 0; i < 4; i++) shelf(8 + i * 126, 14, 118, 236, 8, goods.book, '#7a5636');
      line(
        [
          [300, 250],
          [330, 30],
        ],
        4,
        '#a87c4c',
      );
      line(
        [
          [330, 250],
          [348, 30],
        ],
        4,
        '#a87c4c',
      );
      for (let k = 0; k < 8; k++) rect(304 + k * 3.6, 232 - k * 26, 30 - k * 1.4, 3, '#a87c4c');
      for (let i = 0; i < 4; i++) glow(66 + i * 126, 20, 70, '255,206,140', 0.3);
    },
    () => {
      for (const x of [60, 310]) {
        table(x, 140, 60, '#6a4a2e');
        for (let i = 0; i < 6; i++)
          for (let k = 0; k < 2 + (i % 3) * 2; k++)
            box(
              x + 6 + i * 22,
              62 - k * 4,
              19,
              3.8,
              hsl(pick([8, 32, 200, 350, 140]), 35, between(20, 50)),
              0.5,
            );
      }
      person(256, 130, { top: '#4a5a44', side: -1 });
    },
    () => {
      for (let i = 0; i < 9; i++) {
        box(14 + i * 55, 98, 46, 30, '#5c3f28', 1);
        const h = pick([8, 30, 130, 205, 345]);
        box(24 + i * 55, 60, 27, 39, hsl(h, 45, 32), 1);
        rect(28 + i * 55, 67, 19, 6, hsl(h, 40, 80));
        ball(37.5 + i * 55, 84, 6, hsl(h + 40, 55, 60));
      }
    },
  ],
  bank: [
    () => {
      wall('#c9c5bc');
      for (let i = 0; i < 5; i++) box(i * 103, 0, 101, 150, '#b7b1a4');
      write('ATLAS', 256, 70, 46, '#1d3557', 'Georgia, serif');
      rect(176, 100, 160, 2, '#a88a4c');
      for (const x of [20, 420]) {
        box(x, 108, 70, 140, '#22344a', 4);
        screen(x + 12, 124, 46, 32, 205);
        for (let i = 0; i < 9; i++) rect(x + 20 + (i % 3) * 11, 168 + Math.floor(i / 3) * 9, 8, 6, '#c8ccd0');
      }
      box(110, 170, 292, 86, '#8a7a62');
    },
    () => {
      person(200, 130, { top: '#22304a' });
      person(330, 130, { top: '#5a5e66', side: -1 });
      counter(120, 280, 74, '#e4dfd4', '#3a3f46');
      for (const x of [186, 300]) screen(x, 28, 26, 18, 210);
      plant(50, 128, 110, '#e0dcd2');
      plant(464, 128, 104, '#e0dcd2');
    },
    () => {
      poster(60, 14, 64, 92, 205, 'SAVE');
      poster(390, 14, 64, 92, 32, 'HOME');
      plant(256, 128, 70, '#d8d4ca');
    },
  ],
  pizza: [
    () => {
      wall('#a8a294');
      tiles('#ece6d8', 18, 18, 0, 170);
      for (let i = 0; i < 30; i++) rect((i * 36) % 1024, 152 + (i % 2) * 18, 18, 18, '#a8261c');
      g.fillStyle = '#8c4a34';
      g.beginPath();
      g.arc(256, 176, 92, Math.PI, 0);
      g.fill();
      for (let i = 0; i < 16; i++)
        line(
          [
            [256 - Math.cos((i / 15) * Math.PI) * 60, 176 - Math.sin((i / 15) * Math.PI) * 60],
            [256 - Math.cos((i / 15) * Math.PI) * 91, 176 - Math.sin((i / 15) * Math.PI) * 91],
          ],
          1.4,
          'rgba(30,10,5,0.6)',
        );
      g.fillStyle = '#1a0d08';
      g.beginPath();
      g.arc(256, 176, 52, Math.PI, 0);
      g.fill();
      glow(256, 168, 66, '255,120,30', 0.95);
      for (let i = 0; i < 16; i++)
        line(
          [
            [224 + i * 4, 176],
            [226 + i * 4 + between(-4, 4), 160 - R() * 16],
          ],
          4,
          pick(['#ffb040', '#ff7a20', '#ffe08a']),
        );
      for (const x of [16, 392]) {
        box(x, 26, 104, 90, '#1a1c1a', 2);
        for (let k = 0; k < 7; k++) rect(x + 10, 40 + k * 10, between(46, 80), 2.2, 'rgba(240,232,214,0.75)');
      }
      box(0, 176, 512, 80, '#6a2a1e');
    },
    () => {
      person(210, 130, { top: '#f0ece2', hat: '#f4f0e8', apron: '#a8261c' });
      counter(100, 250, 76, '#7a2c20', '#e0d4bc');
      for (let i = 0; i < 4; i++) {
        round(116 + i * 58, 41, 46, 7, '#d99a4c', 3);
        round(120 + i * 58, 39, 38, 5, '#c8402c', 2);
      }
      table(400, 74, 60, '#a8261c');
      chair(380);
    },
    () => {
      for (const x of [70, 330]) {
        table(x, 100, 62, '#a8261c');
        chair(x - 28);
        round(x + 30, 60, 46, 6, '#e0a050', 3);
        goods.bottle(x + 14, 66, 30, '#234a2c');
      }
      for (let i = 0; i < 5; i++) box(232, 118 - i * 10, 48, 9.4, '#c8a878', 1);
    },
  ],
  flowers: [
    () => {
      wall('#7a8a78');
      planks('#5e6e5c', 30, 0, 256);
      for (let r = 0; r < 4; r++) {
        const y = 88 + r * 50;
        for (let i = 0; i < 17; i++)
          flower(
            16 + i * 30 + between(-4, 4),
            y - 2,
            between(20, 34),
            pick(['#e85a7a', '#f2c33a', '#f4f0ea', '#b04ad0', '#e8402c', '#f49ab0', '#ef8a2a']),
          );
        box(0, y, 512, 5, '#8a6a48');
      }
      for (let i = 0; i < 7; i++) plant(38 + i * 74, 44, 44, '#d8d0be');
    },
    () => {
      person(330, 130, { top: '#6a7a5c', apron: '#33483a' });
      table(270, 150, 64, '#8a6a48');
      for (let i = 0; i < 4; i++) flower(286 + i * 38, 64, 30, ['#e85a7a', '#f4f0ea', '#f2c33a']);
      for (let i = 0; i < 4; i++)
        plant(40 + i * 52, 128, between(70, 110), pick(['#a8583a', '#5a6266', '#e0dcd2']));
    },
    () => {
      for (let i = 0; i < 13; i++)
        flower(
          24 + i * 39,
          128 - (i % 2) * 20,
          between(34, 50),
          pick([
            ['#e85a7a', '#f49ab0'],
            ['#f2c33a', '#ef8a2a'],
            ['#f4f0ea', '#e6e0ff'],
            ['#c8281c', '#e8402c'],
            ['#b04ad0', '#7a4ad0'],
          ]),
        );
    },
  ],
  hall: [
    () => {
      wall('#8a8274');
      for (let i = 0; i < 6; i++) {
        box(i * 86, 0, 84, 256, '#9c9486');
        for (let k = 0; k < 4; k++)
          line(
            [
              [i * 86 + R() * 80, 0],
              [i * 86 + R() * 80, 120],
              [i * 86 + R() * 80, 256],
            ],
            0.8,
            'rgba(60,50,40,0.25)',
          );
      }
      for (const x of [110, 300]) {
        box(x - 8, 66, 118, 190, '#4a4640');
        box(x, 74, 50, 182, '#b6babc');
        box(x + 52, 74, 50, 182, '#b6babc');
        rect(x + 36, 50, 30, 10, '#1a0a08');
        write(String(1 + Math.floor(R() * 9)), x + 51, 55.5, 9, '#ff5a3a');
      }
      glow(160, 20, 120, '255,220,170', 0.4);
      glow(350, 20, 120, '255,220,170', 0.4);
    },
    () => {
      person(256, 130, { top: '#1f2a3c' });
      counter(150, 210, 78, '#3a3029', '#c9c2b4');
      plant(60, 128, 116, '#2a2c2e');
      plant(450, 128, 116, '#2a2c2e');
    },
    () => {},
  ],
};

/** All the pictures in one. size: units to a picture's point (1: 83 points a metre). */
export function shopInsides(size = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = 2048 * size;
  g = c.getContext('2d');
  g.scale(size, size);
  KIND.forEach((name, i) => {
    let seed = 77 + i * 131;
    R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 20; k++) R();
    DRAW[name].forEach((draw, part) => {
      g.save();
      g.translate((i % 4) * 512, (i >> 2) * 512 + (part ? 128 + part * 128 : 0));
      g.beginPath();
      g.rect(0, 0, 512, part ? 128 : 256);
      g.clip();
      if (part === 1) g.transform(1, 0, 0, 1.55 / 1.92, 0, 128 - (128 * 1.55) / 1.92); // (people stand here: 1.92 m of height)
      draw();
      g.restore();
    });
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.premultiplyAlpha = false;
  t.anisotropy = 4;
  g = null;
  return t;
}
