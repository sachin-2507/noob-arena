// The art sheet: 8 × 8 small pictures drawn on one canvas (paintings, rugs, posters, signs, graffiti, labels...).
// props.js says which picture is where (PIC). See-through parts stay see-through.
import { mulberry } from './logic.js';

const FONT = '"Arial Black", Impact, sans-serif';

export function drawArt(size = 2048) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const S = size / 8;
  const rnd = mulberry(77);
  const r = (a, b) => a + (b - a) * rnd();
  /** Draws picture n in a 256 × 256 space. */
  const pic = (n, fn, wide = 1) => {
    c.save();
    c.translate((n % 8) * S, Math.floor(n / 8) * S);
    c.scale(S / 256, S / 256);
    c.beginPath();
    c.rect(0, 0, 256 * wide, 256);
    c.clip();
    fn();
    c.restore();
  };
  const bg = (f) => {
    c.fillStyle = f;
    c.fillRect(0, 0, 256, 256);
  };
  const fade = (...stops) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  };
  const dot = (x, y, a, b, f, rot = 0) => {
    c.fillStyle = f;
    c.beginPath();
    c.ellipse(x, y, a, b, rot, 0, 7);
    c.fill();
  };
  const poly = (f, ...p) => {
    c.fillStyle = f;
    c.beginPath();
    p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  };
  const line = (f, w, ...p) => {
    c.strokeStyle = f;
    c.lineWidth = w;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  const text = (t, x, y, px, f, { max = 236, align = 'center', font = FONT, stroke } = {}) => {
    c.font = `900 ${px}px ${font}`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = px * 0.18;
      c.lineJoin = 'round';
      c.strokeText(t, x, y, max);
    }
    c.fillStyle = f;
    c.fillText(t, x, y, max);
  };
  /** Many short brush marks, so a painting looks painted. */
  const strokes = (n, a = 0.16) => {
    for (let i = 0; i < n; i++) {
      c.globalAlpha = a * rnd();
      dot(r(0, 256), r(0, 256), r(5, 18), r(1.5, 4), rnd() > 0.5 ? '#fff4d8' : '#1a120a', r(-0.5, 0.5));
    }
    c.globalAlpha = 1;
  };
  const chameleon = (x, y, s, body, dark, eye = '#fff') => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.strokeStyle = body;
    c.lineWidth = 11;
    c.lineCap = 'round';
    c.beginPath();
    for (let a = 0; a < 13; a += 0.3)
      c.lineTo(66 + Math.cos(a) * (22 - a * 1.6), 22 + Math.sin(a) * (22 - a * 1.6));
    c.stroke();
    line(body, 13, [30, 8], [70, 4], [88, 22]);
    dot(0, 0, 46, 27, body, -0.06);
    poly(body, [-30, -18], [-62, -46], [-54, -8], [-84, 6], [-56, 20], [-22, 18]);
    line(dark, 7, [-16, 20], [-22, 40], [-32, 42]);
    line(dark, 7, [20, 20], [22, 40], [12, 44]);
    for (let i = 0; i < 5; i++) line(dark, 5, [-22 + i * 14, -20 + Math.abs(i - 2) * 2], [-18 + i * 14, 14]);
    dot(-55, -8, 11, 11, eye);
    dot(-58, -9, 5, 5, '#111');
    c.restore();
  };

  /* ---------- paintings ---------- */
  pic(0, () => {
    bg(fade('#e58a4a', '#f2c078', '#e9a35c'));
    dot(128, 128, 26, 26, '#fff0c0');
    poly('#7a5a6a', [0, 170], [60, 110], [110, 160], [170, 96], [256, 170], [256, 256], [0, 256]);
    poly('#4a3a4c', [0, 196], [90, 150], [180, 200], [256, 168], [256, 256], [0, 256]);
    poly('#2a2430', [0, 230], [120, 206], [256, 232], [256, 256], [0, 256]);
    strokes(260);
  });
  pic(1, () => {
    bg(fade('#9ec4d8', '#d8e4e0', '#3f6f86', '#24485c'));
    poly('#f0e6d0', [140, 60], [140, 156], [84, 156]);
    poly('#d8c8a8', [148, 78], [148, 156], [186, 156]);
    poly('#5a3018', [70, 162], [200, 162], [180, 190], [92, 190]);
    for (let i = 0; i < 26; i++) {
      const [x, y] = [r(0, 230), r(192, 250)];
      line('rgba(230,240,240,.5)', 2, [x, y], [x + r(10, 40), y]);
    }
    strokes(200);
  });
  pic(2, () => {
    bg(fade('#3a2c20', '#5a4028'));
    poly('#241a14', [40, 256], [70, 180], [128, 160], [190, 180], [220, 256]);
    poly('#e8e0d0', [112, 168], [148, 168], [128, 210]);
    chameleon(140, 116, 1, '#7a9a4a', '#5a7a34', '#f0e2b0');
    strokes(260);
  });
  pic(3, () => {
    bg('#e8dcc4');
    poly('#c0392b', [20, 40], [140, 20], [110, 150]);
    dot(170, 150, 62, 62, '#23507a');
    dot(150, 90, 30, 30, '#e0a52c');
    poly('#1d1d1d', [60, 170], [220, 210], [216, 226], [56, 186]);
    line('#1d1d1d', 5, [30, 220], [90, 60], [230, 40]);
    strokes(90, 0.1);
  });
  pic(4, () => {
    bg(fade('#4a3424', '#2e2018'));
    poly('#7a5232', [0, 176], [256, 176], [256, 256], [0, 256]);
    dot(128, 186, 92, 24, '#c9c2b0');
    dot(90, 150, 32, 30, '#b03020');
    dot(142, 146, 34, 32, '#d88a28');
    dot(186, 156, 26, 24, '#7a9a38');
    for (let i = 0; i < 9; i++) dot(112 + (i % 4) * 12, 112 + Math.floor(i / 4) * 12, 9, 9, '#4a2850');
    strokes(220);
  });
  pic(5, () => {
    bg(fade('#6a92b4', '#c8d8dc', '#a8bca0'));
    poly('#e8ecf0', [40, 170], [110, 50], [180, 170]);
    poly('#8a98a8', [110, 50], [180, 170], [120, 170]);
    poly('#c0ccd4', [140, 170], [200, 80], [256, 170]);
    poly('#4a6a48', [0, 166], [256, 160], [256, 256], [0, 256]);
    for (let i = 0; i < 20; i++) {
      const x = r(0, 256);
      const y = r(170, 230);
      poly('#26422c', [x - 9, y + 20], [x + 9, y + 20], [x, y - 16]);
    }
    strokes(200);
  });
  pic(6, () => {
    bg(fade('#7a2a2a', '#4a1a1e'));
    dot(128, 210, 74, 80, '#3a3634');
    dot(128, 118, 50, 46, '#46423e');
    poly('#46423e', [84, 100], [82, 44], [122, 80]);
    poly('#46423e', [172, 100], [174, 44], [134, 80]);
    dot(108, 114, 10, 12, '#d8c040');
    dot(148, 114, 10, 12, '#d8c040');
    dot(108, 114, 3, 11, '#111');
    dot(148, 114, 3, 11, '#111');
    poly('#d88a8a', [122, 134], [134, 134], [128, 141]);
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        line('#ddd', 1.4, [128 + s * 14, 140 + i * 3], [128 + s * 62, 130 + i * 11]);
    poly('#e8e0d0', [96, 168], [160, 168], [128, 196]);
    strokes(200);
  });
  pic(7, () => {
    bg(fade('#c8d4c0', '#9ab0a0'));
    for (let i = 0; i < 14; i++) line('#4a7040', 4, [128 + r(-20, 20), 230], [r(50, 206), r(60, 150)]);
    for (let i = 0; i < 13; i++) {
      const [x, y, k] = [r(44, 212), r(36, 146), rnd()];
      for (let a = 0; a < 6; a++)
        dot(
          x + Math.cos(a * 1.05) * 13,
          y + Math.sin(a * 1.05) * 13,
          10,
          8,
          k < 0.35 ? '#d86a7a' : k < 0.7 ? '#f0ead8' : '#8a6ab0',
          a,
        );
      dot(x, y, 7, 7, '#e8b83a');
    }
    poly('#3a5a7a', [96, 180], [160, 180], [150, 250], [106, 250]);
    strokes(180);
  });

  /* ---------- rugs ---------- */
  const persian = (a, b, d) => {
    bg(a);
    for (const [m, f, w] of [
      [6, d, 3],
      [14, b, 14],
      [30, d, 3],
      [38, a, 6],
    ]) {
      c.strokeStyle = f;
      c.lineWidth = w;
      c.strokeRect(m, m, 256 - m * 2, 256 - m * 2);
    }
    for (let i = 0; i < 15; i++)
      for (const p of [14, 242]) {
        dot(18 + i * 15.7, p, 3.4, 3.4, d);
        dot(p, 18 + i * 15.7, 3.4, 3.4, d);
      }
    poly(b, [128, 52], [204, 128], [128, 204], [52, 128]);
    poly(d, [128, 70], [186, 128], [128, 186], [70, 128]);
    poly(a, [128, 80], [176, 128], [128, 176], [80, 128]);
    for (let i = 0; i < 8; i++)
      dot(128 + Math.cos(i * 0.785) * 22, 128 + Math.sin(i * 0.785) * 22, 11, 5, i % 2 ? b : d, i * 0.785);
    dot(128, 128, 8, 8, d);
    for (const x of [66, 190])
      for (const y of [66, 190])
        for (let i = 0; i < 5; i++)
          dot(x + Math.cos(i * 1.257) * 9, y + Math.sin(i * 1.257) * 9, 6, 4, i % 2 ? d : b, i);
    for (let y = 0; y < 256; y += 2) {
      c.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.05})`;
      c.fillRect(0, y, 256, 1);
    }
  };
  pic(8, () => persian('#7a1f22', '#23304a', '#d8b878'));
  pic(9, () => persian('#24405c', '#8a2a26', '#e0c890'));
  pic(10, () => {
    bg('#6fae5c');
    line('#55585c', 44, [40, 40], [216, 40], [216, 216], [40, 216], [40, 40]);
    line('#55585c', 34, [40, 128], [216, 128]);
    c.setLineDash([12, 12]);
    line('#f0ead8', 3, [40, 40], [216, 40], [216, 216], [40, 216], [40, 40]);
    line('#f0ead8', 3, [40, 128], [216, 128]);
    c.setLineDash([]);
    dot(100, 84, 14, 12, '#4a86c0');
    c.fillStyle = '#c8322b';
    c.fillRect(140, 152, 36, 28);
    poly('#7a3a22', [134, 154], [158, 136], [182, 154]);
  });
  pic(11, () => {
    bg('#d8cdb8');
    for (let i = 0; i < 8; i++) {
      c.fillStyle = ['#8a4a3a', '#d8cdb8', '#4a6a6a', '#c89a4a'][i % 4];
      c.fillRect(0, i * 32, 256, 32);
      for (let x = 0; x < 256; x += 32)
        poly(
          ['#e8dcc4', '#8a4a3a', '#e0c070', '#3a4a50'][i % 4],
          [x + 4, i * 32 + 16],
          [x + 16, i * 32 + 5],
          [x + 28, i * 32 + 16],
          [x + 16, i * 32 + 27],
        );
    }
  });

  /* ---------- posters ---------- */
  pic(12, () => {
    bg(fade('#1f6f8a', '#8ac8c0', '#f0d8a0'));
    dot(190, 70, 30, 30, '#f8f0d0');
    poly('#1a4a50', [0, 190], [90, 140], [170, 186], [256, 150], [256, 256], [0, 256]);
    chameleon(118, 128, 0.9, '#e0502e', '#a83018');
    text('STAY STILL', 128, 226, 34, '#fff6dc');
  });
  pic(13, () => {
    bg('#e9dfc8');
    c.fillStyle = '#b3261e';
    c.fillRect(0, 0, 256, 62);
    text('BIG CHEESE', 128, 33, 32, '#fff3d8');
    poly('#e8b030', [40, 200], [216, 200], [216, 150], [60, 104]);
    poly('#f4cc58', [40, 200], [60, 104], [216, 150]);
    for (const [x, y, q] of [
      [96, 170, 13],
      [140, 160, 9],
      [180, 180, 12],
      [84, 138, 8],
    ])
      dot(x, y, q, q * 0.85, '#c88a1a');
    text('every sunday', 128, 230, 20, '#5a3a20', { font: 'Georgia, serif' });
  });
  pic(14, () => {
    bg('#14181f');
    dot(128, 104, 74, 74, '#e8c84a');
    poly('#14181f', [90, 200], [100, 120], [128, 70], [156, 120], [166, 200]);
    dot(128, 66, 18, 20, '#14181f');
    text('WHO MOVED?', 128, 224, 30, '#f0ead8');
  });
  pic(15, () => {
    bg('#2f6a4a');
    for (let i = 0; i < 12; i++)
      poly(
        i % 2 ? '#3a7d58' : '#2f6a4a',
        [128, 118],
        [128 + Math.cos(i * 0.524) * 260, 118 + Math.sin(i * 0.524) * 260],
        [128 + Math.cos((i + 1) * 0.524) * 260, 118 + Math.sin((i + 1) * 0.524) * 260],
      );
    dot(128, 118, 52, 52, '#f0e2b0');
    text('?', 128, 122, 84, '#c0392b');
    text('FOUND YOU', 128, 220, 32, '#f0e2b0');
  });

  /* ---------- road signs ---------- */
  const round = (ring, inside) => {
    dot(128, 128, 124, 124, ring);
    dot(128, 128, 96, 96, inside);
  };
  pic(16, () => {
    round('#c8201e', '#f4f2ea');
    text('30', 128, 134, 112, '#181818', { max: 160 });
  });
  pic(17, () => {
    dot(128, 128, 124, 124, '#c8201e');
    c.fillStyle = '#f4f2ea';
    c.fillRect(36, 104, 184, 48);
  });
  pic(18, () => {
    dot(128, 128, 124, 124, '#1f58a8');
    poly('#f4f2ea', [128, 36], [200, 122], [152, 122], [152, 216], [104, 216], [104, 122], [56, 122]);
  });
  pic(19, () => {
    poly('#1a1a1a', [128, 2], [254, 128], [128, 254], [2, 128]);
    poly('#f0b81e', [128, 14], [242, 128], [128, 242], [14, 128]);
    text('!', 128, 132, 150, '#1a1a1a');
  });
  pic(20, () => {
    bg('#1f58a8');
    c.strokeStyle = '#f4f2ea';
    c.lineWidth = 10;
    c.strokeRect(12, 12, 232, 232);
    text('P', 128, 138, 190, '#f4f2ea');
  });
  pic(21, () => {
    const o = Array.from({ length: 8 }, (_, i) => [
      128 + Math.cos(0.3927 + i * 0.7854) * 126,
      128 + Math.sin(0.3927 + i * 0.7854) * 126,
    ]);
    poly('#f4f2ea', ...o);
    poly('#c8201e', ...o.map(([x, y]) => [128 + (x - 128) * 0.92, 128 + (y - 128) * 0.92]));
    text('STOP', 128, 134, 76, '#f4f2ea', { max: 200 });
  });
  pic(22, () => {
    poly('#c8201e', [128, 14], [252, 236], [4, 236]);
    poly('#f4f2ea', [128, 62], [212, 212], [44, 212]);
    chameleon(134, 164, 0.72, '#222', '#222', '#f4f2ea');
  });
  pic(23, () => {
    c.fillStyle = '#127a45';
    c.fillRect(0, 64, 256, 128);
    text('EXIT', 98, 132, 74, '#f4f2ea', { max: 160 });
    line('#f4f2ea', 14, [192, 128], [236, 128]);
    line('#f4f2ea', 14, [216, 104], [238, 128], [216, 152]);
  });

  /* ---------- graffiti ---------- */
  const drip = (x, y, f) => {
    const h = r(14, 50);
    line(f, r(3, 6), [x, y], [x, y + h]);
  };
  pic(24, () => {
    chameleon(134, 122, 1.35, '#56b04a', '#2f7a38', '#f4f2ea');
    for (let i = 0; i < 6; i++) drip(r(80, 190), 150, '#56b04a');
  });
  pic(25, () => {
    text('HIDE', 128, 118, 104, '#e8d23a', { stroke: '#1b1b1f', max: 226 });
    for (let i = 0; i < 6; i++) drip(r(30, 226), 152, '#e8d23a');
  });
  pic(26, () => {
    line(
      '#d8445a',
      13,
      ...[0, 2, 4, 1, 3, 0].map((k) => [128 + Math.sin(k * 1.2566) * 104, 134 - Math.cos(k * 1.2566) * 104]),
    );
  });
  pic(27, () => {
    poly('#e8b020', [30, 200], [18, 70], [78, 130], [128, 44], [178, 130], [238, 70], [226, 200]);
    line(
      '#1b1b1f',
      9,
      [30, 200],
      [18, 70],
      [78, 130],
      [128, 44],
      [178, 130],
      [238, 70],
      [226, 200],
      [30, 200],
    );
  });
  pic(28, () => {
    text('RUN!', 128, 128, 110, '#4aa8d8', { stroke: '#f0ead8', max: 220 });
    for (let i = 0; i < 7; i++) drip(r(30, 226), 164, '#4aa8d8');
  });
  pic(29, () => {
    for (const x of [72, 184]) {
      dot(x, 128, 58, 66, '#f0ead8');
      dot(x + 12, 140, 24, 28, '#17181c');
      dot(x + 20, 128, 8, 8, '#f0ead8');
    }
  });
  pic(30, () => {
    line('#e0602a', 24, [30, 180], [90, 90], [140, 160], [214, 60]);
    line('#e0602a', 24, [150, 54], [218, 54], [222, 122]);
  });
  pic(31, () => {
    for (let k = 0; k < 3; k++)
      line(
        ['#8a4ab0', '#c86ad0', '#f0ead8'][k],
        [44, 28, 6][k],
        [36, 170],
        [60, 70],
        [96, 160],
        [130, 74],
        [150, 176],
        [190, 84],
        [224, 150],
      );
  });

  /* ---------- boards, clocks, screens ---------- */
  pic(32, () => {
    bg('#21382f');
    for (let i = 0; i < 40; i++) {
      c.globalAlpha = 0.05;
      dot(r(0, 256), r(0, 256), r(20, 60), r(6, 14), '#fff', r(-0.4, 0.4));
    }
    c.globalAlpha = 0.92;
    const k = { font: '"Comic Sans MS", "Segoe Print", cursive', align: 'left', max: 226 };
    text('How to vanish', 18, 30, 25, '#f4f2ea', k);
    line('#e8c84a', 2.5, [18, 50], [196, 48]);
    ['1. find a good spot', '2. copy the colors', '3. strike a pose', '4. do NOT giggle'].forEach((t, i) =>
      text(t, 20, 82 + i * 33, 18, i === 3 ? '#f0a0a0' : '#e4ece4', k),
    );
    c.globalAlpha = 0.85;
    line('#e4ece4', 3, [190, 226], [196, 190], [218, 176], [214, 214], [230, 232]);
    dot(219, 164, 10, 10, '#e4ece4');
    c.globalAlpha = 1;
  });
  pic(33, () => {
    dot(128, 128, 126, 126, '#b48a3a');
    dot(128, 128, 114, 114, '#f2ead6');
    for (let i = 0; i < 12; i++)
      text(
        ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][i],
        128 + Math.sin(i * 0.5236) * 90,
        128 - Math.cos(i * 0.5236) * 90,
        24,
        '#2a1c10',
        { font: 'Georgia, serif', max: 40 },
      );
    line('#1a120a', 9, [128, 128], [92, 92]);
    line('#1a120a', 6, [128, 128], [176, 74]);
    dot(128, 128, 9, 9, '#1a120a');
  });
  pic(34, () => {
    bg('#a8c4c8');
    for (let i = 0; i < 9; i++)
      dot(r(20, 236), r(40, 216), r(18, 46), r(14, 34), ['#c8b888', '#b0a870', '#d0c0a0'][i % 3], r(0, 3));
    for (let i = 1; i < 8; i++) {
      line('rgba(60,80,90,.35)', 1, [i * 32, 0], [i * 32, 256]);
      line('rgba(60,80,90,.35)', 1, [0, i * 32], [256, i * 32]);
    }
    line('#b03020', 3, [40, 200], [90, 150], [150, 170], [206, 70]);
    text('x', 206, 68, 30, '#b03020');
  });
  pic(35, () => {
    bg('#f4f0e4');
    c.fillStyle = '#b3261e';
    c.fillRect(0, 0, 256, 56);
    text('MONDAY', 128, 30, 30, '#fff');
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 7; x++)
        text(String(y * 7 + x + 1), 26 + x * 34, 82 + y * 35, 17, x > 4 ? '#b3261e' : '#333', { max: 30 });
  });
  pic(36, () => {
    bg('#0f1a12');
    for (let i = 0; i < 13; i++)
      text(
        '> ' + 'findthem lookbehind wall 0x3f door'.slice(i, i + 9 + ((i * 7) % 14)),
        12,
        18 + i * 18,
        14,
        '#6fe07a',
        { align: 'left', font: 'monospace' },
      );
  });
  pic(37, () => {
    bg('#2a7a80');
    c.fillStyle = '#c8c8c8';
    c.fillRect(48, 50, 170, 130);
    c.fillStyle = '#16307a';
    c.fillRect(52, 54, 162, 20);
    text('Hello', 60, 65, 13, '#fff', { align: 'left' });
    text('You look lost.', 132, 116, 18, '#111', { font: 'Arial' });
    c.fillStyle = '#e0e0e0';
    c.fillRect(104, 140, 56, 24);
    text('OK', 132, 153, 14, '#111');
    c.fillStyle = '#c8c8c8';
    c.fillRect(0, 236, 256, 20);
    for (let i = 0; i < 4; i++) dot(24, 34 + i * 44, 10, 10, '#e8d23a');
  });
  pic(38, () => {
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const v = Math.floor(rnd() * 150 + 30);
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(x * 4, y * 4, 4.2, 4.2);
      }
  });
  pic(39, () => {
    bg('#c4bda8');
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 15; x++) {
        c.fillStyle = '#e8e2d0';
        c.fillRect(8 + x * 16, 12 + y * 48, 13, 40);
      }
  });

  /* ---------- labels ---------- */
  [
    ['BEANS', '#2f6a3a', '#f0e2b0'],
    ['FLAKES', '#d88a1e', '#fff6dc'],
    ['RICE', '#24507a', '#f4f2ea'],
    ['SOUP', '#b3261e', '#f8ecc8'],
  ].forEach(([t, a, b], i) =>
    pic(40 + i, () => {
      bg(a);
      dot(128, 150, 74, 62, b);
      for (let k = 0; k < 5; k++) dot(100 + k * 15, 150 + (k % 2) * 16, 13, 9, a, k);
      text(t, 128, 48, 50, b);
    }),
  );
  pic(44, () => {
    bg('#e8b81e');
    for (let i = -2; i < 8; i++)
      poly('#1b1b1b', [i * 50, 256], [i * 50 + 25, 256], [i * 50 + 85, 0], [i * 50 + 60, 0]);
    poly('#1b1b1b', [128, 40], [226, 210], [30, 210]);
    poly('#f0c020', [128, 62], [208, 200], [48, 200]);
    text('!', 128, 146, 96, '#1b1b1b');
  });
  pic(45, () => {
    c.strokeStyle = '#7a1f16';
    c.lineWidth = 9;
    c.strokeRect(16, 58, 224, 140);
    text('FRAGILE', 128, 102, 46, '#7a1f16', { max: 200 });
    text('THIS WAY UP', 128, 158, 26, '#7a1f16', { max: 200 });
  });
  pic(46, () => {
    dot(128, 128, 126, 126, '#3a3d40');
    dot(128, 128, 108, 108, '#f2efe4');
    for (let i = 0; i < 11; i++) {
      const a = 2.3 + i * 0.47;
      line(
        '#222',
        5,
        [128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92],
        [128 + Math.cos(a) * 74, 128 + Math.sin(a) * 74],
      );
    }
    line('#c8201e', 8, [128, 128], [186, 88]);
    dot(128, 128, 12, 12, '#222');
  });
  pic(47, () => {
    bg(fade('#0e1a34', '#1f3560', '#3a5480'));
    dot(186, 62, 24, 24, '#f4eecf');
    dot(196, 56, 22, 22, '#14233f');
    for (let i = 0; i < 40; i++) dot(r(0, 256), r(0, 170), r(0.7, 1.8), r(0.7, 1.8), '#e8ecff');
    poly('#0a1424', [0, 210], [60, 176], [120, 204], [180, 170], [256, 206], [256, 256], [0, 256]);
    for (let i = 0; i < 9; i++)
      poly('#070f1c', [i * 32 - 12, 256], [i * 32 + 12, 256], [i * 32, 190 + ((i * 13) % 26)]);
  });

  /* ---------- paint splats ---------- */
  ['#3f9a3c', '#e07a1f', '#7a3fa0', '#c8281f', '#2a62b8', '#f2f0ea', '#e8b820', '#1fa098'].forEach((f, i) =>
    pic(48 + i, () => {
      for (let k = 0; k < 9; k++) dot(128 + r(-34, 34), 128 + r(-34, 34), r(26, 52), r(26, 52), f);
      for (let k = 0; k < 15; k++) {
        const a = r(0, 6.28);
        const d = r(62, 112);
        line(
          f,
          r(5, 15),
          [128 + Math.cos(a) * 34, 128 + Math.sin(a) * 34],
          [128 + Math.cos(a) * d * 0.86, 128 + Math.sin(a) * d * 0.86],
        );
        const q = r(5, 13);
        dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, q, q, f);
      }
    }),
  );

  /* ---------- the words around the hunter circle ---------- */
  pic(
    56,
    () => {
      c.fillStyle = '#c21d17';
      c.fillRect(0, 0, 2048, 256);
      for (let i = 0; i < 70; i++)
        dot(r(0, 2048), r(0, 256), r(3, 26), r(3, 22), rnd() > 0.35 ? '#f4f2ea' : '#8e1410');
      for (const x of [512, 1536])
        text('WANT TO HUNT?  STAND HERE', x, 134, 104, '#ffffff', { stroke: '#7c0f0b', max: 940 });
    },
    8,
  );
  return canvas;
}
