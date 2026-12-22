// Everything lettered or painted in Rail Rush, drawn once on two sheets: enamel station signs, posters and hoardings
// on the first, neon tubes on the second. sign() and neon() put one of them up; every name and brand is made up.
const { vm } = REAL;
const PI = Math.PI;
const once = new Map();
const keep = (k, f) => {
  if (!once.has(k)) once.set(k, f());
  return once.get(k);
};
const F = '"Barlow Semi Condensed", "Arial Narrow", Arial, sans-serif';
const S = 1024;

/* where each one is on the sheet: x, y, w, h in pixels */
const CELL = {
  yard: [0, 0, 512, 80],
  lime: [0, 80, 512, 80],
  harbor: [0, 160, 512, 80],
  tunnel: [0, 240, 512, 80],
  up: [0, 320, 256, 64],
  exit: [256, 320, 256, 64],
  danger: [0, 384, 128, 128],
  speed: [128, 384, 128, 128],
  km: [256, 384, 128, 128],
  live: [384, 384, 128, 128],
  ad0: [512, 0, 256, 128],
  ad1: [768, 0, 256, 128],
  ad2: [512, 128, 256, 128],
  ad3: [768, 128, 256, 128],
  board0: [512, 256, 512, 192],
  board1: [512, 448, 512, 192],
  po0: [0, 512, 128, 192],
  po1: [128, 512, 128, 192],
  po2: [256, 512, 128, 192],
  po3: [384, 512, 128, 192],
  mosaic: [0, 704, 1024, 64],
  stone: [0, 768, 1024, 96],
  clock: [512, 640, 64, 64],
  vend: [576, 640, 128, 64],
  shelf: [704, 640, 320, 64],
  bridge: [0, 864, 1024, 80],
  board2: [0, 944, 512, 80],
  board3: [512, 944, 512, 80],
};

function paint(g) {
  const r = REAL.rng(41);
  const cell = (k, bg, f) => {
    const [x, y, w, h] = CELL[k];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.textBaseline = 'middle';
    f(w, h);
    // rust from the corners, dust, a few chips
    for (let i = 0; i < (w * h) / 900; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '92,62,40' : '215,208,192'},${r() * 0.12})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 7, 1 + r() * 3);
    }
    g.restore();
  };
  const text = (s, x, y, px, col = '#fff', { w = 600, a = 'left', max } = {}) => {
    g.font = `${w} ${px}px ${F}`;
    g.textAlign = a;
    g.fillStyle = col;
    g.fillText(s, x, y, max);
  };
  const dot = (x, y, q, col, s) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, q, 0, 7);
    g.fill();
    text(s, x, y + q * 0.08, q * 1.4, '#fff', { w: 700, a: 'center' });
  };
  const name = (k, s, list) =>
    cell(k, '#121314', (w, h) => {
      g.fillStyle = '#e9e7df';
      g.fillRect(0, 7, w, 3);
      text(s, 20, h / 2 + 5, 46, '#f3f1ea', { max: w - 60 - list.length * 50 });
      list.forEach(([n, c], i) => dot(w - 34 - i * 50, h / 2 + 4, 21, c, n));
    });
  name('yard', 'Sunset Yard', [
    ['7', '#2461a3'],
    ['A', '#c0302a'],
  ]);
  name('lime', 'Lime Street', [
    ['K', '#d0691d'],
    ['G', '#2f7d52'],
  ]);
  name('harbor', 'Harbor Terminal', [['A', '#c0302a']]);
  name('tunnel', 'Canal Court', [
    ['G', '#2f7d52'],
    ['7', '#2461a3'],
  ]);
  cell('up', '#121314', (w, h) => text('↑ Uptown & North', 14, h / 2 + 2, 32, '#fff', { max: w - 28 }));
  cell('exit', '#8d211c', (w, h) =>
    text('EXIT ↗ Mill St', 14, h / 2 + 2, 34, '#fff', { w: 700, max: w - 28 }),
  );
  cell('danger', '#e9e4d6', (w) => {
    g.fillStyle = '#b3231b';
    g.fillRect(6, 6, w - 12, 34);
    text('DANGER', w / 2, 24, 28, '#fff', { w: 700, a: 'center' });
    text('KEEP OFF', w / 2, 62, 25, '#17181a', { a: 'center' });
    text('THE TRACKS', w / 2, 90, 23, '#17181a', { a: 'center' });
  });
  cell('speed', '#e3b021', (w, h) => {
    g.strokeStyle = '#17181a';
    g.lineWidth = 6;
    g.strokeRect(8, 8, w - 16, h - 16);
    text('45', w / 2, h / 2 + 5, 86, '#17181a', { w: 700, a: 'center' });
  });
  cell('km', '#e6e3da', (w) => {
    text('KM', w / 2, 34, 34, '#17181a', { a: 'center' });
    text('12', w / 2, 84, 66, '#17181a', { w: 700, a: 'center' });
  });
  cell('live', '#e3b021', (w) => {
    g.fillStyle = '#17181a';
    g.beginPath();
    for (const [i, [x, y]] of [
      [70, 14],
      [40, 62],
      [62, 62],
      [48, 104],
      [92, 48],
      [68, 48],
      [84, 14],
    ].entries())
      g[i ? 'lineTo' : 'moveTo'](x, y);
    g.fill();
    text('750 V', w / 2, 116, 20, '#17181a', { w: 700, a: 'center' });
  });

  /* posters and hoardings: skies, hills, cups, shoes, faces in flat print */
  const sun = (x, y, q, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, q, 0, 7);
    g.fill();
  };
  const hills = (w, h, y, a, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 6)
      g.lineTo(x, y + Math.sin(x * 0.021 + a) * 13 + Math.sin(x * 0.053 + a * 2) * 6);
    g.lineTo(w, h);
    g.fill();
  };
  const coast = (w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h);
    l.addColorStop(0, '#29616e');
    l.addColorStop(0.6, '#e6a266');
    l.addColorStop(1, '#f0cf98');
    g.fillStyle = l;
    g.fillRect(0, 0, w, h);
    sun(w * 0.7, h * 0.48, h * 0.13, '#fbeec6');
    hills(w, h, h * 0.62, 1, '#8b4a3c');
    hills(w, h, h * 0.76, 3, '#43303a');
  };
  const cup = (x, y, s) => {
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.beginPath();
    g.ellipse(x + 8 * s, y + 62 * s, 46 * s, 10 * s, 0, 0, 7);
    g.fill();
    g.fillStyle = '#f2ede1';
    g.beginPath();
    g.moveTo(x - 36 * s, y - 40 * s);
    g.lineTo(x + 36 * s, y - 40 * s);
    g.lineTo(x + 26 * s, y + 60 * s);
    g.lineTo(x - 26 * s, y + 60 * s);
    g.fill();
    g.fillStyle = '#8a4b26';
    g.fillRect(x - 33 * s, y - 10 * s, 66 * s, 38 * s);
    g.fillStyle = '#2a211c';
    g.beginPath();
    g.roundRect(x - 40 * s, y - 52 * s, 80 * s, 14 * s, 5 * s);
    g.fill();
  };
  const shoe = (x, y, s, c) => {
    g.save();
    g.translate(x, y);
    g.rotate(-0.22);
    g.scale(s, s);
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(-60, -34);
    g.quadraticCurveTo(-30, -30, -16, -22);
    g.lineTo(26, 4);
    g.quadraticCurveTo(66, 8, 68, 26);
    g.lineTo(-62, 26);
    g.quadraticCurveTo(-70, 0, -60, -34);
    g.fill();
    g.fillStyle = '#f4f2ea';
    g.beginPath();
    g.roundRect(-66, 22, 136, 14, 7);
    g.fill();
    g.strokeStyle = '#f4f2ea';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-34, 14);
    g.quadraticCurveTo(0, 16, 18, -4);
    g.stroke();
    g.restore();
  };
  cell('ad0', '#c9502d', (w, h) => {
    cup(w * 0.2, h * 0.5, 0.72);
    text('KETTLE', w * 0.4, h * 0.36, 44, '#fbf3df', { w: 700 });
    text('coffee that wakes the city', w * 0.4, h * 0.68, 17, '#fbe3c6', { max: w * 0.56 });
  });
  cell('ad1', '#1f2f3c', (w, h) => {
    shoe(w * 0.7, h * 0.46, 0.8, '#d9a032');
    text('STRIDE', 14, h * 0.34, 38, '#fff', { w: 700 });
    text('run lighter', 14, h * 0.64, 20, '#c8d3da');
  });
  cell('ad2', '#e9e2d0', (w, h) => {
    g.fillStyle = '#22543f';
    g.fillRect(0, 0, w * 0.36, h);
    text('FM', w * 0.18, h * 0.34, 40, '#f1e7cb', { w: 700, a: 'center' });
    text('98.4', w * 0.18, h * 0.7, 36, '#f1e7cb', { a: 'center' });
    text('Night Line', w * 0.42, h * 0.38, 32, '#1b1c1e', { w: 700, max: w * 0.54 });
    text('music till the last train', w * 0.42, h * 0.68, 16, '#1b1c1e', { max: w * 0.54 });
  });
  cell('ad3', '#29616e', (w, h) => {
    coast(w, h);
    text('Marisol Coast', w / 2, 30, 30, '#fff', { w: 700, a: 'center' });
  });
  cell('board0', '#29616e', (w, h) => {
    coast(w, h);
    text('MARISOL COAST', 26, 46, 54, '#fff', { w: 700 });
    text('two hours by rail', 28, 86, 27, '#fdf0d4');
  });
  cell('board1', '#e4b23c', (w, h) => {
    shoe(w * 0.72, h * 0.5, 1.5, '#1f2f3c');
    text('STRIDE', 26, 62, 82, '#17181a', { w: 700 });
    text('catch the next one', 28, 124, 31, '#17181a');
  });
  cell('po0', '#20242a', (w, h) => {
    sun(w * 0.5, h * 0.42, 42, '#d6452c');
    g.fillStyle = '#0d0f12';
    for (let i = 0; i < 9; i++) g.fillRect(i * 15, h * (0.44 + ((i * 7) % 5) * 0.035), 13, h);
    text('MIDNIGHT', w / 2, 24, 25, '#f0e6d2', { w: 700, a: 'center' });
    text('EXPRESS', w / 2, h - 32, 25, '#f0e6d2', { w: 700, a: 'center' });
    text('in cinemas friday', w / 2, h - 12, 11, '#cfc4b0', { a: 'center' });
  });
  cell('po1', '#e7dfcc', (w, h) => {
    cup(w / 2, h * 0.46, 0.9);
    text('KETTLE', w / 2, 24, 28, '#a13e20', { w: 700, a: 'center' });
    text('on every platform', w / 2, h - 18, 13, '#3a2c22', { a: 'center' });
  });
  cell('po2', '#7d2438', (w, h) => {
    for (let i = 0; i < 6; i++) {
      g.strokeStyle = `rgba(240,200,120,${0.9 - i * 0.12})`;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(w / 2, h * 0.54, 12 + i * 10, 0, 7);
      g.stroke();
    }
    text('JAZZ', w / 2, 27, 40, '#f3dfae', { w: 700, a: 'center' });
    text('at the Lantern', w / 2, h - 16, 15, '#f3dfae', { a: 'center' });
  });
  cell('po3', '#315c4a', (w, h) => {
    hills(w, h, h * 0.5, 2, '#234436');
    hills(w, h, h * 0.66, 5, '#17302a');
    sun(w * 0.32, h * 0.32, 17, '#ecd9a0');
    text('Get out', w / 2, 24, 26, '#f1ead6', { w: 700, a: 'center' });
    text('of town', w / 2, h - 18, 22, '#f1ead6', { a: 'center' });
  });
  // a band of old wall mosaic
  cell('mosaic', '#d9d2c0', (w, h) => {
    const q = 8;
    for (let y = 0; y < h; y += q)
      for (let x = 0; x < w; x += q) {
        const X = x / q;
        const Y = y / q;
        const d = Math.abs((X % 16) - 8) + Math.abs(Y - 3.5);
        let c = ['#d8d1bf', '#cfc7b3', '#e2dccb'][Math.floor(r() * 3)];
        if (Y === 0 || Y === 7) c = ['#1f5346', '#23604f'][X & 1];
        else if (d < 2.6) c = ['#a8482a', '#b9582f'][X & 1];
        else if (d < 4.2) c = '#c99a3c';
        else if (Y === 1 || Y === 6) c = '#c99a3c';
        g.fillStyle = c;
        g.fillRect(x + 0.7, y + 0.7, q - 1.4, q - 1.4);
      }
  });
  // letters cut in stone, and riveted on steel
  cell('stone', '#b9ae98', (w, h) => {
    g.save();
    g.font = '600 62px Georgia, "Times New Roman", serif';
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,250,235,.7)';
    g.fillText('H A R B O R   T U N N E L  ·  1 9 3 1', w / 2 + 2, h / 2 + 6, w - 40);
    g.fillStyle = '#2f281d';
    g.fillText('H A R B O R   T U N N E L  ·  1 9 3 1', w / 2, h / 2 + 3, w - 40);
    g.restore();
  });
  cell('bridge', '#6f2a1c', (w, h) =>
    text('MERIDIAN  BRIDGE', w / 2, h / 2 + 4, 66, '#ead9c4', { w: 700, a: 'center', max: w - 80 }),
  );
  cell('board2', '#5a1f1b', (w, h) =>
    text('DORSEY & SONS  ·  COLD STORAGE', w / 2, h / 2 + 3, 36, '#ecdcc0', {
      w: 700,
      a: 'center',
      max: w - 24,
    }),
  );
  cell('board3', '#23353f', (w, h) =>
    text('UNION FREIGHT  ·  DOCK 9', w / 2, h / 2 + 3, 40, '#e3dcc8', { w: 700, a: 'center', max: w - 24 }),
  );
  cell('clock', '#111214', (w, h) => {
    sun(w / 2, h / 2, 29, '#f2efe4');
    g.strokeStyle = '#17181a';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      g.lineWidth = i % 3 ? 1.5 : 3.5;
      g.beginPath();
      g.moveTo(w / 2 + Math.cos(a) * 21, h / 2 + Math.sin(a) * 21);
      g.lineTo(w / 2 + Math.cos(a) * 26, h / 2 + Math.sin(a) * 26);
      g.stroke();
    }
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(w / 2 + 12, h / 2 + 7);
    g.lineTo(w / 2, h / 2);
    g.lineTo(w / 2 - 6, h / 2 - 22);
    g.stroke();
  });
  // a lit cabinet of cans, and shelves of bottles, jars and boxes
  const can = (x, y, w, h, c) => {
    const l = g.createLinearGradient(x, 0, x + w, 0);
    l.addColorStop(0, 'rgba(0,0,0,.45)');
    l.addColorStop(0.35, 'rgba(255,255,255,.35)');
    l.addColorStop(1, 'rgba(0,0,0,.5)');
    for (const f of [c, l]) {
      g.fillStyle = f;
      g.fillRect(x, y - h, w, h);
    }
    g.fillStyle = 'rgba(245,240,225,.8)';
    g.fillRect(x, y - h * 0.62, w, h * 0.26);
    g.fillStyle = '#b9bdbf';
    g.fillRect(x, y - h, w, 1);
  };
  const cols = ['#a32a20', '#c98f1c', '#2f6f4a', '#8f8b80', '#2b557c', '#b55a20', '#4a2f55', '#1d1f22'];
  const any = () => cols[Math.floor(r() * 8)];
  cell('vend', '#0f1a22', (w) => {
    for (let y = 0; y < 4; y++) {
      g.fillStyle = '#d9e0e2';
      g.fillRect(0, 15 + y * 16, w, 1);
      const c = any();
      for (let x = 0; x < 16; x++) can(2 + x * 8, 15 + y * 16, 6, 11, x % 4 === 0 ? any() : c);
    }
  });
  cell('shelf', '#2a1f17', (w) => {
    for (let y = 0; y < 3; y++) {
      const b = 20 + y * 21;
      let x = 2;
      while (x < w - 10) {
        const k = r();
        const c = any();
        const m = 2 + Math.floor(r() * 5);
        for (let i = 0; i < m && x < w - 10; i++) {
          if (k < 0.45) {
            can(x, b, 5, 11, c);
            g.fillStyle = c;
            g.fillRect(x + 1.6, b - 16, 1.8, 5);
            x += 6.4;
          } else if (k < 0.75) {
            can(x, b, 8, 10, c);
            x += 9;
          } else {
            g.fillStyle = c;
            g.fillRect(x, b - 14, 10, 14);
            g.fillStyle = 'rgba(245,238,220,.75)';
            g.fillRect(x + 1.5, b - 11, 7, 4);
            x += 11;
          }
        }
        x += 2;
      }
      g.fillStyle = '#6b4a2c';
      g.fillRect(0, b, w, 2);
      const l = g.createLinearGradient(0, b - 19, 0, b - 8);
      l.addColorStop(0, 'rgba(0,0,0,.55)');
      l.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = l;
      g.fillRect(0, b - 19, w, 11);
    }
  });
}

/** The lettering's own typeface may still be on its way when a sheet is drawn: it is drawn again once it is here. */
const typeface = document.fonts
  ? Promise.all(['600 32px', '700 32px'].map((f) => document.fonts.load(`${f} "Barlow Semi Condensed"`)))
  : Promise.resolve([]);
function lettered(tex, draw) {
  if (document.fonts?.check('600 32px "Barlow Semi Condensed"')) return tex;
  typeface
    .then((got) => {
      if (!got.some((f) => f.length)) return;
      const g = tex.image.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, tex.image.width, tex.image.height);
      draw(g, tex.image.width);
      tex.needsUpdate = true;
    })
    .catch(() => {});
  return tex;
}

/** The sheet as a surface: lit 0 (a painted board) or brighter (a light box). */
const sheet = (lit = 0) =>
  keep(`sheet${lit}`, () => {
    const map = keep('sheetTex', () => lettered(REAL.canvas(S, S, paint), paint));
    const m = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: lit ? map : null,
      emissive: lit ? 0xffffff : 0,
      emissiveIntensity: lit,
      roughness: 0.42,
      vertexColors: true,
    });
    return REAL.patch(m);
  });
/** Puts sign k up: its middle at x, y, z, facing ry, w wide (its height follows, unless given). */
export function sign(
  b,
  k,
  x,
  y,
  z,
  ry,
  w,
  { h, lit = 0, color = '#ffffff', repeat = 0, back = true, d = 0.06 } = {},
) {
  const [cx, cy, cw, ch] = CELL[k];
  const H = h || (w * ch) / cw;
  b.at(x, y, z, ry);
  if (back)
    b.box(vm('steel', { rough: 0.6, metal: 0.4 }), 0, 0, -d / 2 - 0.005, w + 0.06, H + 0.06, d, '#3a3d3f');
  const n = repeat || 1;
  for (let i = 0; i < n; i++)
    b.quad(
      sheet(lit),
      [-w / 2 + (w * i) / n, -H / 2, 0.006],
      [-w / 2 + (w * (i + 1)) / n, -H / 2, 0.006],
      [-w / 2 + (w * (i + 1)) / n, H / 2, 0.006],
      [-w / 2 + (w * i) / n, H / 2, 0.006],
      color,
      [(cx + 1) / S, 1 - (cy + ch - 1) / S, (cx + cw - 1) / S, 1 - (cy + 1) / S],
    );
  b.pop();
}

/* ---------------- neon ---------------- */
const NEON = {
  ramen: [0, 0, 512, 128, 'RAMEN', '#ff4a2a', 104],
  open: [512, 0, 256, 128, 'OPEN', '#ff5a3c', 84],
  h24: [768, 0, 256, 128, '24 H', '#53e0c8', 88],
  jazz: [0, 128, 256, 128, 'JAZZ', '#ff9a3a', 96],
  bar: [256, 128, 256, 128, 'BAR', '#ff3f6a', 100],
  hotel: [512, 128, 512, 128, 'HOTEL', '#ff4436', 104],
  records: [0, 256, 512, 128, 'RECORDS', '#5fd2ff', 96],
  arrow: [512, 256, 256, 128, '', '#ffb23c', 0],
  bowl: [768, 256, 256, 128, '', '#ffb23c', 0],
  frame: [0, 384, 512, 128, '', '#5fd2ff', 0],
  tacos: [512, 384, 512, 128, 'TACOS', '#7dff9a', 104],
};
export const NEON_COL = Object.fromEntries(Object.entries(NEON).map(([k, v]) => [k, v[5]]));
const neonMat = () =>
  keep('neon', () => {
    const draw = (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 1024, 512);
      g.lineJoin = g.lineCap = 'round';
      for (const [k, [x, y, w, h, s, c, px]] of Object.entries(NEON)) {
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.translate(x + w / 2, y + h / 2);
        const path = () => {
          g.beginPath();
          if (k === 'arrow') {
            g.moveTo(-90, 0);
            g.lineTo(80, 0);
            g.moveTo(40, -36);
            g.lineTo(84, 0);
            g.lineTo(40, 36);
          } else if (k === 'bowl') {
            g.arc(0, 0, 44, 0, PI);
            g.closePath();
            for (const q of [-18, 0, 18]) {
              g.moveTo(q, -12);
              g.quadraticCurveTo(q + 9, -24, q, -34);
              g.quadraticCurveTo(q - 8, -42, q, -50);
            }
          } else if (k === 'frame') g.roundRect(-240, -50, 480, 100, 26);
          g.stroke();
        };
        const pass = (lw, col, blur) => {
          g.lineWidth = lw;
          g.strokeStyle = col;
          g.shadowColor = c;
          g.shadowBlur = blur;
          if (!s) return path();
          g.font = `600 ${px}px ${F}`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.strokeText(s, 0, 6, w - 40);
        };
        pass(7, c, 26);
        pass(6, c, 10);
        pass(2, '#fff6ea', 3);
        g.restore();
      }
    };
    const map = lettered(REAL.canvas(1024, 512, draw), draw);
    const m = new THREE.MeshBasicMaterial({
      map,
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    m.color.setScalar(2.1);
    m.userData.noShadow = true;
    return m;
  });
/** A neon sign: w wide, its tubes standing off a dark board. */
export function neon(b, k, x, y, z, ry, w, { board = true } = {}) {
  const [cx, cy, cw, ch] = NEON[k];
  const h = (w * ch) / cw;
  b.at(x, y, z, ry);
  if (board) {
    b.box(vm('paint', { rough: 0.4 }), 0, 0, -0.07, w, h * 0.96, 0.08, '#121315');
    for (const s of [-1, 1])
      b.bar(
        vm('steel', { rough: 0.5 }),
        [s * w * 0.4, h * 0.48, -0.07],
        [s * w * 0.4, h * 0.48 + 0.5, -0.12],
        0.012,
        '#55585a',
      );
  }
  b.quad(
    neonMat(),
    [-w / 2, -h / 2, 0.02],
    [w / 2, -h / 2, 0.02],
    [w / 2, h / 2, 0.02],
    [-w / 2, h / 2, 0.02],
    '#ffffff',
    [cx / 1024 + 0.001, 1 - (cy + ch) / 512 + 0.002, (cx + cw) / 1024 - 0.001, 1 - cy / 512 - 0.002],
  );
  b.pop();
}
