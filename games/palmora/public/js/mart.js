/* Palm Mart from the outside, as a corner store at a filling station really looks: a glass front with the shop there to
   be seen behind it, lit day and night (tiled floor, five aisles of snacks, drinks coolers along the back, the
   counter), offers stuck on the glass, the ice chest and the propane cage by the door. And the porch lamps of the
   houses, which come on at dusk (Medium and High) */
'use strict';

const PORCH = []; // {x, y, z, o}: where a lamp hangs and which way the house faces
/* everything the store is dressed in, on one sheet, 1024 square: [x, y, w, h] of each */
const MART_AT = {
  cooler: [0, 0, 1024, 320],
  shelf: [0, 324, 1024, 236],
  band: [0, 564, 1024, 72],
  floor: [0, 640, 128, 128],
  counter: [132, 640, 380, 128],
  back: [516, 640, 380, 128],
  ice: [0, 772, 256, 168],
  cage: [260, 772, 256, 168],
  white: [904, 644, 40, 40],
  posters: [520, 772, 504, 168], // four of them, 126 wide each
  open: [900, 690, 120, 74],
  paper: [0, 944, 128, 76],
};
function MART_tex() {
  return canvasTex(1024, 1024, (g) => {
    let sd = 24601;
    const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
      box = (c, x, y, w, h) => ((g.fillStyle = c), g.fillRect(x, y, w, h)),
      COL = [
        '#d8262c',
        '#1f63c4',
        '#f2b21a',
        '#2e9a48',
        '#e8641b',
        '#7a2f8f',
        '#f4f1ea',
        '#20a5b8',
        '#c2185b',
        '#6b3f22',
      ],
      col = () => COL[(R() * COL.length) | 0],
      text = (s, x, y, size, c, font) => {
        g.font = `${font || '900'} ${size}px "Arial Narrow", Arial, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = c;
        g.fillText(s, x, y);
      };
    box('#ffffff', 0, 0, 1024, 1024);
    // the coolers: ten doors, five shelves of bottles and cans in each, a lit strip down the frame
    box('#15181b', 0, 0, 1024, 320);
    for (let d = 0; d < 10; d++) {
      const x0 = d * 102.4 + 5,
        w = 92;
      const lit = g.createLinearGradient(x0, 0, x0 + w, 0);
      lit.addColorStop(0, '#f3f8fb');
      lit.addColorStop(0.5, '#aebcc4');
      lit.addColorStop(1, '#f3f8fb');
      g.fillStyle = lit;
      g.fillRect(x0, 8, w, 300);
      for (let s = 0; s < 5; s++) {
        const yb = 64 + s * 60,
          kind = R(),
          bw = kind < 0.4 ? 9.2 : kind < 0.8 ? 11.5 : 18.4,
          bh = kind < 0.4 ? 44 : kind < 0.8 ? 30 : 46;
        let c = col();
        for (let k = 0; k < Math.floor(w / bw); k++) {
          if (k % 3 === 0) c = col();
          const x = x0 + k * bw;
          if (R() < 0.05) continue; // (sold)
          box(c, x + 0.8, yb - bh, bw - 1.6, bh);
          if (kind < 0.4) {
            box('#aebcc4', x + 0.8, yb - bh, bw * 0.24, bh * 0.28);
            box('#aebcc4', x + bw - 0.8 - bw * 0.24, yb - bh, bw * 0.24, bh * 0.28);
          }
          box('rgba(255,255,255,0.85)', x + 1.6, yb - bh * 0.5, bw - 3.2, bh * 0.2);
          box('rgba(255,255,255,0.35)', x + 1.6, yb - bh, 1.4, bh);
          box('rgba(0,0,0,0.25)', x + bw - 2.6, yb - bh, 1.6, bh);
        }
        box('#d7dde0', x0, yb, w, 4);
        box('#ffd84a', x0 + 6 + R() * 50, yb, 16, 4);
      }
      box('rgba(20,24,28,1)', x0 + w - 7, 130, 4, 70); // the handle
      box('rgba(255,255,255,0.10)', x0 + 12, 8, 14, 300); // the door's own glass
    }
    // an aisle: five shelves of packets, crisps hung at the top, price strips
    box('#3a3d40', 0, 324, 1024, 236);
    for (let s = 0; s < 5; s++) {
      const yb = 324 + 44 + s * 47;
      for (let x = 2; x < 1020;) {
        const w = s === 0 ? 24 + R() * 8 : 13 + R() * 22,
          h = 26 + R() * 13,
          n = 1 + ((R() * 4) | 0),
          c = col(),
          c2 = col();
        for (let k = 0; k < n && x < 1020; k++, x += w + 1) {
          const ww = Math.min(w, 1022 - x);
          box(c, x, yb - h, ww, h);
          box(c2, x + ww * 0.16, yb - h * 0.72, ww * 0.68, h * 0.3);
          box('rgba(255,255,255,0.3)', x, yb - h, 1.5, h);
          box('rgba(0,0,0,0.28)', x + ww - 2, yb - h, 2, h);
        }
      }
      box('#e9e6de', 0, yb, 1024, 6);
      for (let x = 6; x < 1020; x += 30 + R() * 26)
        box(R() < 0.3 ? '#ffd84a' : '#ffffff', x, yb + 0.5, 15, 5);
    }
    // the band over the coolers
    box('#0f6b3a', 0, 564, 1024, 72);
    box('#f2c21b', 0, 628, 1024, 8);
    ['COLD DRINKS', 'DAIRY', 'SNACKS', 'HOT COFFEE'].forEach((s, k) =>
      text(s, 128 + k * 256, 597, 32, '#ffffff'),
    );
    // floor tiles, polished
    box('#d9d4c8', 0, 640, 128, 128);
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 2; b++)
        box((a + b) % 2 ? '#cfc9bb' : '#dfdbd1', a * 64 + 1, 640 + b * 64 + 1, 62, 62);
    // the counter's front, sweets racked along it, and the wall behind it
    box('#9c7a52', 132, 640, 380, 128);
    box('#7d6040', 132, 752, 380, 16);
    for (let s = 0; s < 3; s++) for (let x = 150; x < 494; x += 13) box(col(), x, 650 + s * 30, 11.5, 22);
    box('#d8d2c4', 516, 640, 380, 128);
    for (let s = 0; s < 4; s++) for (let x = 520; x < 890; x += 9) box(col(), x, 644 + s * 30, 7.6, 24);
    // the ice chest
    const ig = g.createLinearGradient(0, 772, 0, 940);
    ig.addColorStop(0, '#1d5fc0');
    ig.addColorStop(1, '#0c3a86');
    g.fillStyle = ig;
    g.fillRect(0, 772, 256, 168);
    text('ICE', 128, 846, 118, '#ffffff', 'italic 900');
    g.fillStyle = '#e9f5ff';
    for (let k = 0; k < 13; k++) {
      g.beginPath();
      g.arc(k * 22, 772, 13 + R() * 9, 0, 7);
      g.fill();
    }
    text('BAGS 2.49', 128, 922, 24, '#ffe14d');
    // propane bottles behind a steel mesh
    box('#23272a', 260, 772, 256, 168);
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 5; k++) {
        const x = 268 + k * 49,
          y = 790 + r * 80,
          b = g.createLinearGradient(x, 0, x + 42, 0);
        b.addColorStop(0, '#a9b0b3');
        b.addColorStop(0.35, '#ffffff');
        b.addColorStop(1, '#7f888c');
        g.fillStyle = b;
        g.beginPath();
        g.ellipse(x + 21, y + 36, 21, 32, 0, 0, 7);
        g.fill();
        box('#5d6468', x + 13, y - 4, 16, 10);
        box('#c0281f', x + 6, y + 30, 30, 10);
      }
    box('#6c5a44', 260, 854, 256, 4);
    g.strokeStyle = 'rgba(150,158,162,0.75)';
    g.lineWidth = 1.3;
    for (let k = 260; k <= 516; k += 9) {
      g.beginPath();
      g.moveTo(k, 772);
      g.lineTo(k, 940);
      g.stroke();
    }
    for (let k = 772; k <= 940; k += 9) {
      g.beginPath();
      g.moveTo(260, k);
      g.lineTo(516, k);
      g.stroke();
    }
    // the offers on the glass
    [
      ['#f2c21b', '#b3141b', ['ICE COLD', 'SODA', '2 for 3']],
      ['#4a2415', '#ffe9c2', ['FRESH', 'COFFEE', '1.29']],
      ['#0f6b3a', '#ffffff', ['HOT SUBS', 'MADE', 'TO ORDER']],
      ['#1b4fa0', '#ffffff', ['ATM', 'INSIDE', 'OPEN 24 H']],
    ].forEach(([bg, fg, ls], k) => {
      const x = 520 + k * 126;
      box('#ffffff', x, 772, 124, 168);
      box(bg, x + 5, 777, 114, 158);
      ls.forEach((s, i) => text(s, x + 62, 806 + i * 50, i === 1 ? 31 : 21, fg));
    });
    // the OPEN sign in the window
    box('#0b0d12', 900, 690, 120, 74);
    g.strokeStyle = '#3d8bff';
    g.lineWidth = 5;
    g.strokeRect(907, 697, 106, 60);
    text('OPEN', 960, 729, 40, '#ff4338');
    // a newspaper box's front
    box('#a81c1c', 0, 944, 128, 76);
    box('#f2efe6', 14, 954, 100, 44);
    text('PALMORA POST', 64, 964, 14, '#111111');
    for (let k = 0; k < 4; k++) box('#8a867c', 20, 974 + k * 6, k % 2 ? 40 : 88, 2.5);
  });
}
/* the front: sx0..sx1 the store, sz1 the front wall, G the ground, gx0..gx1 the glass, dx the middle of the doors */
function MART_front(sx0, sx1, sz1, G, gx0, gx1, dx, tr) {
  const tex = MART_tex(),
    IN = new GB(),
    EX = new GB(),
    GL = new GB(),
    q = (g, o, U, V, r, k, part) => {
      // part: [from, to] along the picture, 0..1
      const [x, y, w, h] = MART_AT[r],
        [a, b] = part || [0, 1];
      g.face(
        o,
        U,
        V,
        (x + w * a) / 1024,
        1 - (y + h) / 1024,
        (x + w * b) / 1024,
        1 - y / 1024,
        new THREE.Color(k, k, k),
      );
    },
    plain = (g, o, U, V, c) => {
      const [x, y, w, h] = MART_AT.white,
        u = (x + w / 2) / 1024,
        v = 1 - (y + h / 2) / 1024;
      g.face(o, U, V, u, v, u, v, col3(c));
    },
    wall = col3(0xe8dfcd),
    alu = col3(0x9ba2a6),
    D = 7, // how deep the shop is seen
    zb = sz1 - D,
    yc = G + 3.3; // its ceiling
  // the front wall round the glass
  const strip = (xa, xb, ya, yb) =>
    tr.face([xa, ya, sz1], [xb - xa, 0, 0], [0, yb - ya, 0], 0, 0, 1, 1, wall);
  strip(sx0, gx0, G, G + 4.3);
  strip(gx1, sx1, G, G + 4.3);
  strip(gx0, gx1, yc, G + 4.3);
  // the room: floor, ceiling and its lights, the coolers across the back under their band, the two ends
  const nx = Math.round((gx1 - gx0) / 1.6),
    fw = (gx1 - gx0) / nx;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < 4; j++)
      q(
        IN,
        [gx0 + i * fw, G + 0.03, sz1 - (j * D) / 4],
        [fw, 0, 0],
        [0, 0, -D / 4],
        'floor',
        0.62 - 0.05 * j,
      );
  plain(IN, [gx0, yc, zb], [gx1 - gx0, 0, 0], [0, 0, D], 0xb9b9b4);
  for (let x = gx0 + 1.4; x < gx1 - 1; x += 2.9)
    for (const z of [sz1 - 1.6, sz1 - 4.2])
      plain(IN, [x, yc - 0.01, z - 0.9], [0.55, 0, 0], [0, 0, 1.2], 0xffffff);
  const cw = (gx1 - gx0) / 3;
  for (let k = 0; k < 3; k++) {
    q(IN, [gx0 + k * cw, G + 0.03, zb], [cw, 0, 0], [0, 2.4, 0], 'cooler', 0.92);
    q(IN, [gx0 + k * cw, G + 2.43, zb + 0.02], [cw, 0, 0], [0, 0.62, 0], 'band', 0.85);
  }
  plain(IN, [gx0, G + 3.0, zb], [gx1 - gx0, 0, 0], [0, 0.3, 0], 0x9d9a90);
  q(IN, [gx0, G + 0.03, sz1], [0, 0, -D], [0, 2.0, 0], 'shelf', 0.62, [0, 0.8]);
  q(IN, [gx1, G + 0.03, zb], [0, 0, D], [0, 2.0, 0], 'back', 0.7);
  plain(IN, [gx0, G + 2.03, sz1], [0, 0, -D], [0, 1.3, 0], 0x8d897c);
  plain(IN, [gx1, G + 2.03, zb], [0, 0, D], [0, 1.3, 0], 0x8d897c);
  // the aisles, end on to the glass, and the counter to the right of the doors
  for (const [k, x] of [gx0 + 2.6, gx0 + 5.4, gx0 + 8.2, gx1 - 3.2].entries()) {
    const w = 0.9,
      z0 = sz1 - 5.4,
      z1 = sz1 - 1.7,
      h = 1.45,
      a = k * 0.22;
    q(IN, [x - w / 2, G + 0.03, z1], [w, 0, 0], [0, h, 0], 'shelf', 0.95, [a, a + 0.13]);
    q(IN, [x + w / 2, G + 0.03, z1], [0, 0, z0 - z1], [0, h, 0], 'shelf', 0.7, [a, a + 0.5]);
    q(IN, [x - w / 2, G + 0.03, z0], [0, 0, z1 - z0], [0, h, 0], 'shelf', 0.7, [a, a + 0.5]);
    plain(IN, [x - w / 2, G + h + 0.03, z1], [w, 0, 0], [0, 0, z0 - z1], 0x8e8c86);
  }
  {
    const x0 = dx + 2.4,
      x1 = dx + 6.4,
      za = sz1 - 2.6,
      zc = sz1 - 1.9;
    q(IN, [x0, G + 0.03, zc], [x1 - x0, 0, 0], [0, 1.05, 0], 'counter', 0.85);
    q(IN, [x0, G + 0.03, za], [0, 0, zc - za], [0, 1.05, 0], 'counter', 0.6, [0, 0.2]);
    plain(IN, [x0, G + 1.08, zc], [x1 - x0, 0, 0], [0, 0, za - zc], 0xc9c2b4);
    // the till, its screen to the staff side; a rack of small things
    plain(IN, [x0 + 1.2, G + 1.08, zc - 0.12], [0.42, 0, 0], [0, 0.4, 0], 0x24272b);
    plain(IN, [x0 + 1.62, G + 1.08, zc - 0.12], [0, 0, -0.35], [0, 0.4, 0], 0x17191c);
    q(IN, [x0 + 2.3, G + 1.08, zc - 0.08], [1.1, 0, 0], [0, 0.42, 0], 'shelf', 0.95, [0.5, 0.66]);
    // behind them, the wall of the smokes and the spirits
    q(IN, [x0 - 0.2, G + 1.0, sz1 - 4.2], [x1 - x0 + 0.4, 0, 0], [0, 1.5, 0], 'back', 0.85);
    plain(IN, [x0 - 0.2, G + 0.03, sz1 - 4.2], [x1 - x0 + 0.4, 0, 0], [0, 0.97, 0], 0x6d5a44);
    plain(IN, [x0 - 0.2, G + 2.5, sz1 - 4.2], [x1 - x0 + 0.4, 0, 0], [0, 0.4, 0], 0x0f6b3a);
  }
  // on the inside of the glass: the offers, and OPEN in lights by the door
  const bay = (gx1 - gx0) / 8,
    pw = 126 / 504;
  for (const [i, k, y, s] of [
    [0, 0, 1.0, 0.95],
    [1, 2, 1.0, 0.95],
    [2, 1, 1.75, 0.8],
    [5, 3, 1.75, 0.8],
    [6, 1, 1.0, 0.95],
    [7, 0, 1.0, 0.95],
  ])
    q(IN, [gx0 + (i + 0.5) * bay - s * 0.375, G + y, sz1 - 0.03], [s * 0.75, 0, 0], [0, s, 0], 'posters', 0.86, [k * pw, (k + 1) * pw]); // prettier-ignore
  q(IN, [dx + 1.45, G + 2.2, sz1 - 0.04], [0.9, 0, 0], [0, 0.55, 0], 'open', 1);
  const room = new THREE.Mesh(
    IN.geometry(),
    new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, color: 0xd8d8d4 }),
  );
  WORLD.add(room);
  // the glass itself: clear, a sheen of sky on it (Low goes without)
  if (SET.quality !== 'low') {
    GL.face([gx0, G + 0.1, sz1 + 0.01], [gx1 - gx0, 0, 0], [0, yc - G - 0.1, 0], 0, 0, 1, 1, WHITE);
    const glass = new THREE.Mesh(
      GL.geometry(),
      new THREE.MeshStandardMaterial({
        color: 0xaebfc6,
        metalness: 1,
        roughness: 0.03,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    );
    glass.renderOrder = 1;
    WORLD.add(glass);
  }
  // aluminium frames: sill, head, transom, a mullion to a bay; the doors with their rails, push bars and closers
  tr.box(gx0, G, sz1 - 0.05, dx - 1.1, G + 0.16, sz1 + 0.07, alu);
  tr.box(dx + 1.1, G, sz1 - 0.05, gx1, G + 0.16, sz1 + 0.07, alu);
  tr.box(gx0, yc - 0.1, sz1 - 0.05, gx1, yc, sz1 + 0.07, alu, 4, 4, { bottom: true });
  for (let k = 0; k <= 8; k++) {
    const x = gx0 + k * bay;
    if (Math.abs(x - dx) > 1.2) tr.box(x - 0.035, G, sz1 - 0.05, x + 0.035, yc, sz1 + 0.07, alu);
  }
  for (const x of [dx - 1.1, dx + 1.1]) tr.box(x - 0.05, G, sz1 - 0.05, x + 0.05, yc, sz1 + 0.08, alu);
  tr.box(dx - 1.1, G + 2.32, sz1 - 0.05, dx + 1.1, G + 2.42, sz1 + 0.08, alu, 4, 4, { bottom: true });
  for (const s of [-1, 1]) {
    const a = s < 0 ? dx - 1.05 : dx + 0.01,
      b = a + 1.04;
    tr.box(a, G + 0.02, sz1 + 0.01, a + 0.07, G + 2.32, sz1 + 0.06, alu);
    tr.box(b - 0.07, G + 0.02, sz1 + 0.01, b, G + 2.32, sz1 + 0.06, alu);
    tr.box(a, G + 0.02, sz1 + 0.01, b, G + 0.24, sz1 + 0.06, alu);
    tr.box(a, G + 2.24, sz1 + 0.01, b, G + 2.32, sz1 + 0.06, alu);
    tr.box(a + 0.07, G + 1.02, sz1 + 0.07, b - 0.07, G + 1.07, sz1 + 0.12, col3(0x2a2d30), 4, 4, {
      bottom: true,
    });
  }
  // a concrete walk along the front with a yellow edge, wheel stops at the bays, bollards guarding the glass
  const yel = col3(0xf2c21b),
    con = col3(0xbdb8ac);
  tr.box(sx0, G, sz1 + 0.07, sx1, G + 0.045, sz1 + 2.3, con, 4, 4);
  tr.box(sx0, G, sz1 + 2.3, sx1, G + 0.047, sz1 + 2.42, yel, 4, 4);
  for (let x = sx0 + 2.5; x < sx1 - 1; x += 3)
    tr.box(x - 0.85, G + 0.02, sz1 + 3.3, x + 0.85, G + 0.15, sz1 + 3.46, con, 4, 4);
  const post = new THREE.CylinderGeometry(0.09, 0.09, 1.0, 10, 1, true).translate(0, 0.5, 0),
    dome = new THREE.SphereGeometry(0.09, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1, 0),
    M = new THREE.Matrix4();
  for (const x of [dx - 6.8, dx - 4.4, dx - 2.2, dx + 2.2, dx + 4.4, dx + 6.8]) {
    M.makeTranslation(x, G, sz1 + 2.05);
    W_bake(post, 'trim', x, sz1, M, yel);
    W_bake(dome, 'trim', x, sz1, M, yel);
    addCol({ cx: x, cz: sz1 + 2.05, r: 0.12, y1: G + 1.05, noCam: true });
  }
  // the ice chest, the propane cage, and two newspaper boxes, their fronts from the sheet
  const crate = (x0, x1, h, d, r, side) => {
    const z0 = sz1 + 0.3,
      z1 = z0 + d;
    tr.box(x0, G + 0.04, z0, x1, G + h, z1 - 0.01, col3(side), 4, 4);
    q(EX, [x0, G + 0.1, z1], [x1 - x0, 0, 0], [0, h - 0.1, 0], r, 1);
    if (r !== 'paper') {
      q(
        EX,
        [x1 + 0.004, G + 0.1, z1],
        [0, 0, -d],
        [0, h - 0.1, 0],
        r,
        0.9,
        r === 'cage' ? [0, 0.4] : [0.88, 1],
      );
      q(
        EX,
        [x0 - 0.004, G + 0.1, z0],
        [0, 0, d],
        [0, h - 0.1, 0],
        r,
        0.9,
        r === 'cage' ? [0, 0.4] : [0.88, 1],
      );
    }
  };
  crate(sx1 - 4.2, sx1 - 2.3, 1.65, 0.8, 'ice', 0xe9edf0);
  crate(sx0 + 1.4, sx0 + 3.2, 1.7, 0.8, 'cage', 0x6c777c);
  for (const x of [dx - 3.3, dx - 2.72]) {
    crate(x, x + 0.5, 1.1, 0.42, 'paper', 0x8c1717);
    addCol({ x0: x, x1: x + 0.5, z0: sz1 + 0.3, z1: sz1 + 0.72, y1: G + 1.1, noCam: true });
  }
  const ex = new THREE.Mesh(
    EX.geometry(),
    new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.5 }),
  );
  ex.receiveShadow = true;
  WORLD.add(ex);
  // on the roof, the air conditioning
  for (const x of [sx0 + 6, sx1 - 8]) {
    tr.box(x, G + 4.3, sz1 - 9, x + 2.4, G + 5.7, sz1 - 7.2, col3(0xb4b8b8), 4, 4);
    tr.box(x + 0.3, G + 5.7, sz1 - 8.7, x + 1.5, G + 5.82, sz1 - 7.5, col3(0x3a3d3f), 4, 4);
  }
  if (SET.quality === 'low') return;
  // the light it throws out over the walk at night (GAS_update sets how strong)
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(gx1 - gx0 + 4, 11).rotateX(-Math.PI / 2),
    GAS.glow.material.clone(),
  );
  pool.position.set((gx0 + gx1) / 2, G + 0.07, sz1 + 2.6);
  pool.renderOrder = 1;
  WORLD.add(pool);
  GAS.walk = pool;
}

/* a porch lamp by a front door: a black coach lantern, its glass lit from dusk, and the warm light it throws on the
   wall behind it, the stoop and the garden. (x, y, z) on the wall at the lamp's middle, o the way the house faces */
function PORCH_lamp(tr, x, y, z, o) {
  const blk = col3(0x1c1a18),
    b = (x0, y0, a, x1, y1, c) =>
      tr.box(x0, y0, Math.min(z + o * a, z + o * c), x1, y1, Math.max(z + o * a, z + o * c), blk, 4, 4, {
        bottom: true,
      });
  b(x - 0.06, y - 0.16, 0, x + 0.06, y + 0.16, 0.02); // the plate, the arm, the cap and the foot
  b(x - 0.015, y + 0.14, 0.02, x + 0.015, y + 0.17, 0.12);
  b(x - 0.085, y + 0.12, 0.045, x + 0.085, y + 0.15, 0.215);
  b(x - 0.05, y + 0.15, 0.08, x + 0.05, y + 0.19, 0.18);
  b(x - 0.07, y - 0.15, 0.06, x + 0.07, y - 0.12, 0.2);
  for (const sx of [-0.066, 0.056])
    for (const a of [0.064, 0.186]) b(x + sx, y - 0.12, a, x + sx + 0.01, y + 0.12, a + 0.01);
  PORCH.push({ x, y, z, o });
}
function PORCH_plant() {
  if (!PORCH.length || SET.quality === 'low') return;
  const glass = new THREE.BoxGeometry(0.115, 0.24, 0.115).translate(0, 0, 0.13),
    quad = (w, h) => new THREE.PlaneGeometry(w, h),
    light = mergeGeos([
      quad(3.4, 3.0).translate(0.15, -0.15, 0.035), // on the wall
      quad(5.4, 4.6)
        .rotateX(-Math.PI / 2)
        .translate(0.9, -1.84, 1.9), // on the garden
      quad(1.8, 1.14)
        .rotateX(-Math.PI / 2)
        .translate(0.85, -1.685, 0.585), // on the stoop
    ]),
    uv = light.attributes.uv;
  for (let k = 8; k < 12; k++) uv.setXY(k, 0.25 + uv.getX(k) * 0.5, 0.35 + uv.getY(k) * 0.3); // (the bright middle)
  const lit = PORCH.filter((p) => W_hash(p.x * 0.9, p.z * 1.7) < 0.82),
    gm = new THREE.InstancedMesh(glass, NIGHT.lampMat, lit.length),
    lm = new THREE.InstancedMesh(light, NIGHT.poolMat, lit.length),
    m = new THREE.Matrix4();
  lit.forEach((p, k) => {
    // (turned about, for a house that faces north: its lamp then hangs on the other side of the door)
    m.makeRotationY(p.o < 0 ? Math.PI : 0).setPosition(p.x, p.y, p.z);
    gm.setMatrixAt(k, m);
    lm.setMatrixAt(k, m);
  });
  lm.renderOrder = 2;
  W_split(gm, 600);
  W_split(lm, 600);
}
