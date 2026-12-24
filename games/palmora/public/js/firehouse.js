/* Fire Station 1, looked into: the engine hall behind the open bays (a sealed floor with its lanes, the crew's coats
   and helmets in open lockers, hoses rolled on their rack, tools on the wall, the pole down from the storey above),
   the rooms behind the windows of the officers' wing, lanterns on the piers. The building is W_fireStation's */
'use strict';

/* where things are on the sheet, 1024 square: [x, y, w, h] */
const FIRE_AT = {
  gear: [0, 0, 1024, 512],
  hose: [0, 516, 512, 300],
  tools: [516, 516, 508, 300],
  door: [0, 820, 150, 204],
  board: [154, 820, 300, 200],
  winA: [458, 820, 113, 200],
  winB: [575, 820, 113, 200],
  slit: [692, 820, 200, 60],
  white: [692, 900, 40, 40],
  badge: [896, 820, 124, 124],
};
function FIRE_tex() {
  return canvasTex(1024, 1024, (g) => {
    let sd = 911;
    const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
      box = (c, x, y, w, h) => ((g.fillStyle = c), g.fillRect(x, y, w, h)),
      poly = (c, p) => {
        g.fillStyle = c;
        g.beginPath();
        p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.fill();
      },
      disc = (c, x, y, r) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      },
      text = (s, x, y, size, c, w) => {
        g.font = `${w || '900'} ${size}px "Arial Narrow", Arial, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = c;
        g.fillText(s, x, y);
      };
    box('#ffffff', 0, 0, 1024, 1024);
    // the lockers: open steel frames, a helmet on the shelf, the coat on its hook, trousers dropped over the boots
    const NAMES = ['REYES', 'OKAFOR', 'LUND', 'MARSH', 'IBARRA', 'COLE'];
    for (let k = 0; k < 6; k++) {
      const x = k * 170.6,
        c = x + 85,
        tan = ['#b8955a', '#c2a063', '#ab8a52'][k % 3],
        dk = '#7d6236';
      box('#2a2d31', x, 0, 171, 512);
      g.strokeStyle = 'rgba(150,158,164,0.22)';
      g.lineWidth = 1;
      for (let q = 0; q < 171; q += 10) {
        g.beginPath();
        g.moveTo(x + q, 92);
        g.lineTo(x + q, 512);
        g.stroke();
      }
      for (let q = 92; q < 512; q += 10) {
        g.beginPath();
        g.moveTo(x, q);
        g.lineTo(x + 171, q);
        g.stroke();
      }
      box('#c4262b', x, 0, 7, 512); // the frame, red as they are
      box('#c4262b', x + 164, 0, 7, 512);
      box('#c4262b', x, 84, 171, 8);
      box('#eceae4', x + 45, 86, 80, 18);
      text(NAMES[k], c, 95, 15, '#1b1b1b');
      // the helmet: brim, dome, ridge, the badge in front
      const hc = k % 3 === 1 ? '#e6b325' : k === 3 ? '#b3202a' : '#1d1f22';
      g.fillStyle = hc;
      g.beginPath();
      g.ellipse(c, 74, 52, 9, 0, 0, 7);
      g.fill();
      g.beginPath();
      g.ellipse(c, 70, 35, 40, 0, Math.PI, 0);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.28)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c - 6, 66, 27, 3.5, 4.5);
      g.stroke();
      poly('#e9dfc4', [[c - 10, 38], [c + 10, 38], [c + 12, 62], [c, 70], [c - 12, 62]]); // prettier-ignore
      // the coat
      poly(tan, [[c - 22, 116], [c + 22, 116], [c + 52, 142], [c + 58, 300], [c + 38, 304], [c + 36, 332], [c - 36, 332], [c - 38, 304], [c - 58, 300], [c - 52, 142]]); // prettier-ignore
      poly(dk, [
        [c - 12, 114],
        [c + 12, 114],
        [c + 5, 134],
        [c - 5, 134],
      ]);
      box('rgba(60,42,18,0.5)', c - 1.5, 134, 3, 198);
      box('rgba(60,42,18,0.4)', c - 38, 160, 2, 172);
      box('rgba(60,42,18,0.4)', c + 36, 160, 2, 172);
      for (const [y, h] of [
        [196, 15],
        [304, 15],
      ]) {
        const w = y > 300 ? 36 : 56;
        box('#d7e34a', c - w, y, w * 2, h);
        box('#eef0ee', c - w, y + 5, w * 2, 5);
      }
      box('#d7e34a', c - 57, 268, 19, 11);
      box('#d7e34a', c + 38, 268, 19, 11);
      box('rgba(0,0,0,0.18)', c + 14, 142, 40, 162);
      // trousers and boots
      poly(tan, [[c - 40, 392], [c + 40, 392], [c + 44, 462], [c + 4, 466], [c - 4, 466], [c - 44, 462]]); // prettier-ignore
      box('#c4262b', c - 26, 372, 7, 26);
      box('#c4262b', c + 19, 372, 7, 26);
      box('#d7e34a', c - 43, 438, 38, 10);
      box('#d7e34a', c + 5, 438, 38, 10);
      for (const s of [-1, 1]) {
        box('#15161a', c + s * 23 - 17, 460, 34, 40);
        box('#d9b23a', c + s * 23 - 19, 494, 38, 6);
      }
    }
    // hoses, rolled, on three shelves
    box('#d9d6cc', 0, 516, 512, 300);
    for (let s = 0; s < 3; s++) {
      const yb = 516 + 96 + s * 98;
      box('rgba(0,0,0,0.22)', 0, yb - 92, 512, 92);
      for (let k = 0; k < 6; k++) {
        const x = 43 + k * 85,
          y = yb - 41,
          c = ['#e8dfc6', '#e3b72c', '#c23a2c', '#e8dfc6'][(R() * 4) | 0];
        disc('rgba(0,0,0,0.35)', x + 3, y + 3, 41);
        for (let r = 40; r > 7; r -= 5) {
          disc(c, x, y, r);
          disc('rgba(0,0,0,0.3)', x, y, r - 3.6);
        }
        disc('#b9a24a', x, y, 8);
        disc('#5f5220', x, y, 4);
      }
      box('#8d9398', 0, yb, 512, 6);
    }
    // the tool wall: a white board, an outline behind each thing
    box('#e9e9e4', 516, 516, 508, 300);
    for (let k = 0; k < 26; k++)
      for (let q = 0; q < 15; q++) box('rgba(0,0,0,0.14)', 526 + k * 19.5, 526 + q * 20, 2, 2);
    for (const x of [548, 600, 652]) {
      box('#a9743a', x, 556, 9, 210); // axes
      poly('#c4262b', [[x - 16, 552], [x + 26, 548], [x + 26, 580], [x - 6, 574]]); // prettier-ignore
      box('#d5d9db', x + 24, 547, 6, 34);
    }
    for (const x of [712, 752]) {
      box('#4a4f54', x, 548, 8, 226); // the bars
      box('#4a4f54', x - 12, 548, 32, 9);
      poly('#4a4f54', [[x - 8, 774], [x + 4, 760], [x + 16, 774], [x + 10, 780], [x + 4, 772], [x - 2, 780]]); // prettier-ignore
    }
    for (const x of [806, 850, 894]) {
      box('#c4262b', x, 640, 32, 118); // extinguishers
      disc('#c4262b', x + 16, 641, 16);
      box('#1c1d20', x + 9, 612, 14, 16);
      box('#1c1d20', x + 20, 616, 18, 5);
      box('#f2f0ea', x + 4, 674, 24, 34);
      box('rgba(255,255,255,0.3)', x + 5, 645, 4, 108);
    }
    for (let r = 36; r > 16; r -= 5) {
      disc('#e08a28', 974, 650, r); // rope
      disc('#8f5414', 974, 650, r - 3.5);
    }
    disc('#e9e9e4', 974, 650, 14);
    box('#f0c419', 936, 730, 76, 50); // a kit box
    box('#c4262b', 966, 740, 16, 30);
    box('#c4262b', 959, 747, 30, 16);
    // the door through to the rooms
    box('#8f969b', 0, 820, 150, 204);
    box('#b3262c', 10, 846, 130, 178);
    box('#18212a', 44, 868, 62, 60);
    box('#dfe8ee', 48, 872, 54, 52);
    box('#d9c27a', 118, 940, 10, 20);
    box('#0e7d3f', 40, 823, 70, 20);
    text('EXIT', 75, 833, 18, '#ffffff');
    // the board: a map of the district, the shift chalked up
    box('#8a6a42', 154, 820, 300, 200);
    box('#e4ead9', 162, 828, 160, 184);
    box('#8fc0d8', 286, 828, 36, 184);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3;
    for (let k = 0; k < 7; k++) {
      g.beginPath();
      g.moveTo(170 + k * 18, 828);
      g.lineTo(170 + k * 18, 1012);
      g.moveTo(162, 836 + k * 27);
      g.lineTo(286, 836 + k * 27);
      g.stroke();
    }
    disc('#d21f26', 214, 900, 5);
    disc('#1f55c4', 250, 960, 4);
    disc('#1f55c4', 188, 860, 4);
    box('#27332c', 330, 828, 116, 184);
    ['SHIFT B', 'ENGINE 1', 'REYES', 'LUND', 'ENGINE 2', 'COLE', 'MARSH'].forEach((s, k) =>
      text(s, 388, 844 + k * 25, k === 0 ? 20 : 16, k % 3 === 1 || !k ? '#ffe27a' : '#e8efe9', '700'),
    );
    // two windows of the wing, looked into: an office, the crew's kitchen
    for (const [x, kit] of [
      [458, false],
      [575, true],
    ]) {
      const w = g.createLinearGradient(0, 820, 0, 1020);
      w.addColorStop(0, kit ? '#f0e4c8' : '#efe6d2');
      w.addColorStop(1, kit ? '#c9b68f' : '#c6b792');
      g.fillStyle = w;
      g.fillRect(x, 820, 113, 200);
      if (kit) {
        box('#f7f5ee', x, 868, 70, 40);
        box('#b7b3a8', x + 34, 868, 2, 40);
        box('#f7f5ee', x, 948, 80, 72);
        box('#6d5a44', x, 942, 84, 7);
        box('#c9ced1', x + 84, 878, 29, 142);
        box('#8b9195', x + 88, 930, 3, 40);
        box('#2a2d31', x + 14, 926, 20, 16);
        box('#c4262b', x + 46, 930, 9, 12);
      } else {
        box('#2f6fb0', x + 58, 862, 42, 30);
        box('#ffffff', x + 62, 866, 34, 22);
        box('#5a4632', x, 962, 113, 58);
        box('#7a6046', x, 956, 113, 8);
        box('#17191c', x + 14, 926, 40, 27);
        box('#5b8fc0', x + 17, 929, 34, 20);
        box('#17191c', x + 31, 952, 6, 5);
        for (let y = 820; y < 872; y += 6) box('#f6f1e4', x, y, 113, 4.4); // the blind, half down
      }
      box('#f4f2ea', x, 820, 113, 7); // the sashes
      box('#f4f2ea', x, 1013, 113, 7);
      box('#f4f2ea', x, 820, 6, 200);
      box('#f4f2ea', x + 107, 820, 6, 200);
      box('#f4f2ea', x + 53, 820, 6, 200);
      box('#f4f2ea', x, 912, 113, 7);
      poly('rgba(255,255,255,0.16)', [[x + 8, 1010], [x + 50, 828], [x + 74, 828], [x + 32, 1010]]); // prettier-ignore
    }
    // the hall, through a pane of the shut door
    box('#cfd5d6', 692, 820, 200, 60);
    box('#f8faf8', 692, 826, 200, 5);
    box('#c4262b', 692, 852, 200, 9);
    box('#8d9498', 692, 861, 200, 19);
    box('#ffffff', 692, 900, 40, 40);
    // the badge: a cross with flared arms, gold on red
    const X = 958,
      Y = 882;
    for (const [c, r, q] of [
      ['#e2b63a', 60, 15],
      ['#b3202a', 54, 11],
    ])
      for (let a = 0; a < 4; a++) {
        const t = (a * Math.PI) / 2,
          P = (u, v) => [X + u * Math.cos(t) - v * Math.sin(t), Y + u * Math.sin(t) + v * Math.cos(t)];
        poly(c, [P(0, -q), P(r, -r * 0.62), P(r * 0.93, 0), P(r, r * 0.62), P(0, q)]);
      }
    disc('#e2b63a', X, Y, 27);
    disc('#f4efe0', X, Y, 23);
    text('1', X, Y + 2, 40, '#b3202a');
  });
}
/* light on the apron at night, seen from any distance. Laid once the whole city is up (buildWorld): the street lamps,
   whose light it is, come after this building */
function FIRE_glow() {
  const L = OUT_LAMPS.find((l) => l.apron);
  if (!L) return;
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(L.apron, 15).rotateX(-Math.PI / 2), NIGHT.poolMat);
  pool.position.set(L.x, CURB + 0.07, L.z + 5.4);
  pool.renderOrder = 1;
  WORLD.add(pool);
}
/* the hall. wx..E its width, B its back, F the front, HB its height, OPEN and bays (their left edges), bw: the doors */
function FIRE_hall(wx, E, W0, B, F, G, HB, OPEN, bays, bw, piers, pw, tr) {
  const g = new GB(),
    q = (o, U, V, r, k, part) => {
      const [x, y, w, h] = FIRE_AT[r],
        [a, b] = part || [0, 1];
      g.face(o, U, V, (x + w * a) / 1024, 1 - (y + h) / 1024, (x + w * b) / 1024, 1 - y / 1024, new THREE.Color(k, k, k)); // prettier-ignore
    },
    [ax, ay, aw, ah] = FIRE_AT.white,
    u = (ax + aw / 2) / 1024,
    v = 1 - (ay + ah / 2) / 1024,
    plain = (o, U, V, c) => g.face(o, U, V, u, v, u, v, col3(c)),
    box = (x0, y0, z0, x1, y1, z1, c, c2) => {
      plain([x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], c);
      plain([x1, y0, z1], [0, 0, z0 - z1], [0, y1 - y0, 0], c2 || c);
      plain([x0, y0, z0], [0, 0, z1 - z0], [0, y1 - y0, 0], c2 || c);
      plain([x0, y0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], c2 || c);
    },
    x1 = E - 0.4,
    zb = B + 0.4,
    zf = F - 0.6,
    top = G + HB - 0.3;
  // the floor: sealed grey, red walks between the lanes, yellow lines, lighter toward the doors
  const nz = 6,
    dz = (zf - zb) / nz,
    y = G + 0.02;
  for (let k = 0; k < nz; k++) {
    const s = 0.34 + 0.035 * k;
    plain([wx, y, zb + (k + 1) * dz], [x1 - wx, 0, 0], [0, 0, -dz], new THREE.Color(s, s * 1.01, s * 1.02));
  }
  for (const x of piers.slice(1, 3)) {
    plain([x, y + 0.004, zf], [pw, 0, 0], [0, 0, zb - zf], 0x8e3a34);
    for (const e of [x - 0.1, x + pw]) plain([e, y + 0.005, zf], [0.1, 0, 0], [0, 0, zb - zf], 0xe8bc2a);
  }
  // the walls: white above a red dado line
  const wall = (o, U, k) => {
    plain(o, U, [0, top - G, 0], new THREE.Color(k, k * 0.99, k * 0.96));
    const n = [U[2] > 0 ? -0.004 : U[2] < 0 ? 0.004 : 0, 0, U[0] ? 0.004 : 0];
    plain([o[0] - n[0], G + 2.3, o[2] + n[2]], U, [0, 0.16, 0], 0xb3262c);
  };
  wall([wx, G, zb + 0.01], [x1 - wx, 0, 0], 0.72);
  wall([wx + 0.01, G, zf], [0, 0, zb - zf], 0.6);
  wall([x1 - 0.01, G, zb], [0, 0, zf - zb], 0.6);
  // the ceiling: steel beams across it, strips of light over each lane
  plain([wx, top - 0.01, zb], [x1 - wx, 0, 0], [0, 0, zf - zb], 0x9aa0a4);
  for (let z = zb + 1.6; z < zf; z += 2.6) box(wx, top - 0.34, z, x1, top, z + 0.2, 0x6f767b, 0x5a6166);
  for (const x of bays)
    for (const e of [0.7, bw - 0.95])
      for (let z = zb + 0.6; z < zf - 2; z += 3.1)
        plain([x + e, top - 0.36, z], [0.25, 0, 0], [0, 0, 2.3], 0xffffff);
  // along the back: lockers, the door through, hoses, lockers; the board, and the badge above it all
  q([wx + 0.35, G + 0.03, zb + 0.05], [4.1, 0, 0], [0, 2.05, 0], 'gear', 0.92);
  q([wx + 4.75, G + 0.03, zb + 0.03], [1.15, 0, 0], [0, 2.2, 0], 'door', 0.85, [0, 1]);
  q([wx + 6.2, G + 0.4, zb + 0.05], [2.9, 0, 0], [0, 1.7, 0], 'hose', 0.86);
  q([wx + 9.5, G + 1.05, zb + 0.04], [1.7, 0, 0], [0, 1.13, 0], 'board', 0.9);
  q([wx + 11.6, G + 0.03, zb + 0.05], [4.1, 0, 0], [0, 2.05, 0], 'gear', 0.88);
  q([(wx + x1) / 2 - 0.75, G + 2.75, zb + 0.04], [1.5, 0, 0], [0, 1.5, 0], 'badge', 0.95);
  // tools down both sides
  q([wx + 0.05, G + 0.6, zb + 6.4], [0, 0, -3.4], [0, 1.65, 0], 'tools', 0.85);
  q([x1 - 0.05, G + 0.6, zb + 3], [0, 0, 3.4], [0, 1.65, 0], 'tools', 0.85);
  q([x1 - 0.05, G + 0.03, zb + 7], [0, 0, 3.8], [0, 1.9, 0], 'gear', 0.8);
  // the pole down from the storey above, brass, a red mat under it; the exhaust hoses hung over the engines' tails
  const px = piers[1] + pw / 2,
    pz = zb + 1.7;
  box(px - 0.035, G + 0.02, pz - 0.035, px + 0.035, top, pz + 0.035, 0xd9a93a, 0xa57a20);
  box(px - 0.6, top - 0.4, pz - 0.6, px + 0.6, top - 0.02, pz + 0.6, 0x3a3f43, 0x2a2e31);
  plain([px - 0.5, G + 0.03, pz + 0.5], [1, 0, 0], [0, 0, -1], 0xc4262b);
  for (const x of bays.slice(0, 2))
    box(x + 0.25, G + 0.9, zb + 1.1, x + 0.39, top, zb + 1.24, 0xe8bc2a, 0xb08a14);
  // the shut door's row of panes, lit from inside; the wing's windows and the light over its door
  for (let c = 0; c < 4; c++)
    q([bays[2] + 0.2 + c * 1.02, G + 2.95, F - 0.584], [0.84, 0, 0], [0, 0.5, 0], 'slit', 0.85);
  for (const [k, x] of [W0 + 3.4, W0 + 5.3].entries())
    q([x, G + 1.1, F + 0.035], [1.3, 0, 0], [0, 2.3, 0], k ? 'winB' : 'winA', 0.8);
  // lanterns on the piers and by the wing's door: black iron, pale glass
  const blk = col3(0x1c1c1c);
  for (const [x, z] of [
    ...piers.map((p, k) => [k === 3 ? E - pw / 2 : p + pw / 2, F + 0.12]),
    [W0 + 0.55, F],
  ]) {
    tr.box(x - 0.09, G + 2.95, z, x + 0.09, G + 3.5, z + 0.04, blk, 4, 4);
    tr.box(x - 0.14, G + 3.42, z + 0.02, x + 0.14, G + 3.48, z + 0.3, blk, 4, 4, { bottom: true });
    tr.box(x - 0.1, G + 2.98, z + 0.06, x + 0.1, G + 3.02, z + 0.26, blk, 4, 4, { bottom: true });
    box(x - 0.08, G + 3.02, z + 0.08, x + 0.08, G + 3.42, z + 0.24, 0xfff0cc);
  }
  WORLD.add(
    new THREE.Mesh(
      g.geometry(),
      new THREE.MeshBasicMaterial({ map: FIRE_tex(), vertexColors: true, color: 0xe2e2de }),
    ),
  );
  // the wing's door: raised panels, a brass handle, a kick plate
  const red2 = col3(0x5e1216),
    brass = col3(0xc9a24a);
  for (const [a, b, h] of [
    [1.24, 1.66, 0.62],
    [1.74, 2.16, 0.62],
  ])
    tr.box(W0 + a, G + 0.5, F + 0.1, W0 + b, G + 0.5 + h, F + 0.115, red2, 4, 4);
  tr.box(W0 + 1.12, G + 0.06, F + 0.1, W0 + 2.28, G + 0.3, F + 0.112, brass, 4, 4);
  tr.box(W0 + 2.17, G + 1.12, F + 0.1, W0 + 2.23, G + 1.34, F + 0.17, brass, 4, 4, { bottom: true });
  addCol({ cx: px, cz: pz, r: 0.08, y1: top, noCam: true }); // the pole
  // after dark, close by, the lamp that lights what stands there; the light spilt on the apron is FIRE_glow's
  OUT_LAMPS.push({
    x: (wx + E) / 2,
    z: F - 3, // (from deep in the hall to over the apron)
    hx: 6,
    hz: 5,
    y: G + 4.4,
    i: 1.1,
    dist: 19,
    decay: 1.1,
    far: 65,
    apron: E - wx + 6,
  });
}
