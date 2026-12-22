/* global THREE, REAL, CARS */
// Outside, before you go in: the wet lane, the club's front with its sign, the queue rope and the door, and a
// lowrider hopping at the kerb. It stands beyond the club's front wall (z from 8.35 on), so walking in is just that.
import { PI, V, Batch, canvas, mats as M, glow, picture, round, turned, ring, pipe, under, neonText, strokes, FACE, seeded, lerp } from './kit.js'; // prettier-ignore
import { ROOM, DOOR, poster } from './club.js';

const Z = ROOM.z1 + 0.42; // the front of the building
export const LANE = { z0: Z, z1: Z + 11 };

function front(b, G, posters) {
  const H = 7.4;
  const [a, d] = [-DOOR.w / 2 - 0.12, DOOR.w / 2 + 0.12];
  const top = DOOR.h + 0.12;
  const c = '#f0d8cc';
  b.quad(M.brick, [-16, 0, Z], [a, 0, Z], [a, H, Z], [-16, H, Z], c);
  b.quad(M.brick, [d, 0, Z], [16, 0, Z], [16, H, Z], [d, H, Z], c);
  b.quad(M.brick, [a, top, Z], [d, top, Z], [d, H, Z], [a, H, Z], c);
  // the thickness of the wall where the door is, and the frame
  b.quad(M.concrete, [a, 0, ROOM.z1], [a, 0, Z], [a, top, Z], [a, top, ROOM.z1], '#8d857c');
  b.quad(M.concrete, [d, 0, Z], [d, 0, ROOM.z1], [d, top, ROOM.z1], [d, top, Z], '#8d857c');
  b.quad(M.concrete, [a, top, Z], [d, top, Z], [d, top, ROOM.z1], [a, top, ROOM.z1], '#5a544e');
  b.box(M.steel, 0, 0.008, (ROOM.z1 + Z) / 2, DOOR.w + 0.24, 0.016, Z - ROOM.z1, '#77797d');
  for (const s of [-1, 1])
    b.box(M.blackMetal, s * (DOOR.w / 2 + 0.06), top / 2, Z - 0.02, 0.12, top, 0.16, '#1b1b1c');
  b.box(M.blackMetal, 0, top - 0.06, Z - 0.02, DOOR.w + 0.24, 0.12, 0.16, '#1b1b1c');
  // stone: a base course, a band over the door, a cornice
  b.box(M.concrete, (-16 + a) / 2, 0.28, Z + 0.03, a + 16, 0.56, 0.08, '#8d857c');
  b.box(M.concrete, (16 + d) / 2, 0.28, Z + 0.03, 16 - d, 0.56, 0.08, '#8d857c');
  b.box(M.concrete, 0, 5.15, Z + 0.05, 32, 0.2, 0.14, '#9c948a');
  b.box(M.concrete, 0, H, Z + 0.16, 32, 0.3, 0.44, '#9c948a');
  for (let i = 0; i < 40; i++)
    b.box(M.concrete, -15.6 + i * 0.8, H - 0.24, Z + 0.12, 0.2, 0.2, 0.26, '#857d74');
  // upstairs windows, some with somebody home
  const r = seeded(8);
  for (const x of [-12.6, -9.8, -7, 7, 9.8, 12.6]) {
    const on = r() < 0.45;
    b.box(M.concrete, x, 5.35, Z + 0.07, 1.5, 0.1, 0.2, '#9c948a');
    b.box(M.blackMetal, x, 6.2, Z + 0.01, 1.24, 1.6, 0.04, '#171718');
    b.quad(
      on ? G.window : M.gloss,
      [x - 0.56, 5.46, Z + 0.035],
      [x + 0.56, 5.46, Z + 0.035],
      [x + 0.56, 6.94, Z + 0.035],
      [x - 0.56, 6.94, Z + 0.035],
      on ? null : '#0d1012',
    );
    b.box(M.blackMetal, x, 6.2, Z + 0.045, 0.035, 1.5, 0.02, '#171718');
    for (const y of [5.95, 6.45]) b.box(M.blackMetal, x, y, Z + 0.045, 1.14, 0.03, 0.02, '#171718');
  }
  // the ground-floor shop front next door, shut for the night, and a second one tagged over
  for (const [x, col] of [
    [-8.4, '#5a5f5c'],
    [8.6, '#6d4a40'],
  ]) {
    b.box(M.concrete, x, 1.6, Z + 0.05, 4.2, 0.14 + 3.1, 0.06, '#6b645c');
    b.quad(
      M.shutter,
      [x - 1.9, 0.05, Z + 0.09],
      [x + 1.9, 0.05, Z + 0.09],
      [x + 1.9, 2.85, Z + 0.09],
      [x - 1.9, 2.85, Z + 0.09],
      col,
    );
    b.box(M.steel, x, 2.93, Z + 0.17, 4.0, 0.24, 0.26, '#4a4d50');
    b.box(M.steel, x, 0.07, Z + 0.11, 3.8, 0.08, 0.05, '#8b8e92');
  }
  const tag = canvas(1024, 640, (g, W) => {
    g.textAlign = 'center';
    g.lineJoin = 'round';
    for (const [t, y, s, c2, r0] of [
      ['Boom', 250, 270, '#f3e6d0', -0.07],
      ['Bap', 480, 270, '#e8573a', 0.04],
    ]) {
      g.save();
      g.translate(W / 2, y);
      g.rotate(r0);
      g.font = `${s}px ${FACE.tag}`;
      g.strokeStyle = '#15100f';
      g.lineWidth = 40;
      g.strokeText(t, 6, 8);
      g.fillStyle = c2;
      g.fillText(t, 0, 0);
      g.restore();
    }
  });
  for (const [x, w] of [[8.6, 3.4]])
    b.quad(
      picture(tag, { alpha: true, rough: 0.6 }),
      [x - w / 2, 0.45, Z + 0.1],
      [x + w / 2, 0.45, Z + 0.1],
      [x + w / 2, 2.6, Z + 0.1],
      [x - w / 2, 2.6, Z + 0.1],
    );
  // gig posters pasted by the door, over older ones
  [
    [1, -2.35, 1.62, 1.35, 0.01],
    [4, -3.05, 1.6, 1.35, -0.015],
    [6, -3.75, 1.64, 1.35, 0.02],
    [0, 2.5, 1.62, 1.35, -0.01],
    [2, 3.2, 1.6, 1.35, 0.02],
    [5, 3.9, 1.63, 1.35, -0.02],
  ].forEach(([i, x, y, s, t]) => poster(b, posters, i, x, y, Z + 0.005, 0, s, t));

  // the canopy with bulbs under it
  b.box(M.blackMetal, 0, 2.86, Z + 0.8, 3.5, 0.2, 1.6, '#1a1919');
  b.box(M.steel, 0, 2.97, Z + 0.8, 3.56, 0.03, 1.66, '#6d7074');
  b.box(M.steel, 0, 2.755, Z + 0.8, 3.56, 0.03, 1.66, '#8b8e92');
  b.box(M.paint, 0, 2.738, Z + 0.8, 3.4, 0.008, 1.5, '#cfc4b0');
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 3; j++) {
      const [x, z] = [-1.44 + i * 0.48, Z + 0.26 + j * 0.5];
      b.cyl(M.brass, x, 2.73, z, 0.03, 0.035, 0.02, '#a8752c', 12);
      b.ball(G.bulbs[(i + j) % 2], x, 2.7, z, 0.028, null, 10);
    }
  for (const s of [-1, 1]) {
    b.bar(M.steel, [s * 1.6, 2.97, Z + 1.45], [s * 1.6, 4.3, Z + 0.02], 0.014, '#8b8e92', 8);
    b.geo(
      M.steel,
      turned(
        [
          [0, 0.03],
          [0.07, 0.02],
          [0.07, 0],
          [0, 0],
        ],
        14,
      ),
      '#8b8e92',
      s * 1.6,
      4.3,
      Z + 0.01,
      0,
      PI / 2,
    );
  }
  // letters along its edge
  const edge = canvas(1024, 64, (g) => {
    g.fillStyle = '#f7ead2';
    g.fillRect(0, 0, 1024, 64);
    g.fillStyle = '#17110f';
    g.font = `50px ${FACE.block}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('TONIGHT   ALL NIGHT   HIP HOP   OPEN FLOOR', 512, 34);
  });
  b.quad(
    picture(edge, { light: 0.85 }),
    [-1.72, 2.77, Z + 1.606],
    [1.72, 2.77, Z + 1.606],
    [1.72, 2.955, Z + 1.606],
    [-1.72, 2.955, Z + 1.606],
  );

  // the sign: neon on a black board, with a dancer upside down on one hand
  b.geo(M.blackMetal, round(5.7, 1.62, 0.12, 0.05), '#121212', 0, 4.18, Z + 0.12);
  b.geo(M.steel, round(5.8, 1.72, 0.06, 0.06), '#55585b', 0, 4.18, Z + 0.07);
  neonText(b, G.sign, 'CYPHER', -0.52, 4.42, Z + 0.24, 0.72, { hold: 0.05 });
  neonText(b, G.sign2, 'CLUB', -0.52, 3.72, Z + 0.24, 0.4, { hold: 0.05 });
  b.at(2.05, 3.55, Z + 0.24);
  strokes(
    b,
    G.sign2,
    [
      's.36,0 .5,.22 .52,.42 .47,.62',
      's.47,.62 .3,.86 .08,.98 -.08,.9',
      's.47,.62 .62,.84 .86,.86 1,.72',
      's.52,.42 .7,.3 .78,.12',
    ],
    1.15,
    0.014,
    -0.45,
    0.05,
  );
  strokes(
    b,
    G.sign,
    ['l.36,.2 .3,.13 .22,.13 .17,.2 .2,.28 .28,.31 .35,.27 .36,.2'],
    1.15,
    0.014,
    -0.45,
    0.05,
  );
  b.pop();

  // a lamp each side of the door, a bell box, a camera, the house rules
  for (const s of [-1, 1]) {
    b.at(s * 1.42, 2.1, Z + 0.02);
    b.geo(M.blackMetal, round(0.1, 0.2, 0.05, 0.012), '#1b1b1c');
    b.geo(
      M.blackMetal,
      pipe(
        [
          [0, 0.02, 0],
          [0, 0.06, 0.12],
          [0, 0, 0.18],
        ],
        0.012,
        10,
        7,
      ),
      '#1b1b1c',
    );
    b.geo(
      M.blackMetal,
      turned(
        [
          [0.02, 0.06],
          [0.09, 0],
          [0.1, -0.03],
          [0.094, -0.03],
          [0.02, 0.05],
        ],
        18,
      ),
      '#1b1b1c',
      0,
      -0.03,
      0.18,
    );
    b.ball(G.warm, 0, -0.055, 0.18, 0.04, null, 12);
    b.pop();
  }
  const rules = canvas(256, 384, (g) => {
    g.fillStyle = '#f1e8d8';
    g.fillRect(0, 0, 256, 384);
    g.fillStyle = '#b8281b';
    g.fillRect(0, 0, 256, 74);
    g.fillStyle = '#f7efe0';
    g.textAlign = 'center';
    g.font = `46px ${FACE.block}`;
    g.fillText('HOUSE RULES', 128, 54);
    g.fillStyle = '#1b1614';
    g.font = `600 30px ${FACE.body}`;
    [
      '1  Respect the circle',
      '2  Everybody dances',
      '3  Big it up',
      '4  No beef, only beats',
      '5  Water is free',
    ].forEach((t, i) => g.fillText(t, 128, 130 + i * 50));
  });
  b.at(-1.5, 1.4, Z + 0.012);
  b.geo(M.steel, round(0.36, 0.52, 0.02, 0.01), '#8b8e92');
  b.quad(
    picture(rules, { light: 0.05 }),
    [-0.165, -0.245, 0.0115],
    [0.165, -0.245, 0.0115],
    [0.165, 0.245, 0.0115],
    [-0.165, 0.245, 0.0115],
  );
  b.pop();
  b.at(1.95, 2.55, Z + 0.02, 0.5, 0.3);
  b.geo(M.paint, round(0.09, 0.09, 0.24, 0.02), '#c9c5bc', 0, 0, 0.16);
  b.cyl(M.gloss, 0, 0, 0.285, 0.032, 0.032, 0.01, '#08080a', 16, PI / 2);
  b.box(G.red, 0.03, 0.03, 0.282, 0.008, 0.008, 0.004, null);
  b.bar(M.paint, [0, 0.03, 0.1], [0, 0.05, -0.02], 0.014, '#c9c5bc');
  b.pop();
  // drainpipes, a meter box, cables stapled along the wall
  for (const x of [-5.3, 5.5]) {
    b.bar(M.steel, [x, 0.12, Z + 0.09], [x, H - 0.3, Z + 0.09], 0.05, '#3c3f42', 12);
    for (const y of [0.9, 2.6, 4.3, 6])
      b.geo(M.steel, ring(0.058, 0.01, 16), '#5b5e61', x, y, Z + 0.09, 0, PI / 2);
    b.geo(
      M.steel,
      pipe(
        [
          [x, 0.2, Z + 0.09],
          [x, 0.1, Z + 0.13],
          [x, 0.06, Z + 0.28],
        ],
        0.05,
        10,
        10,
      ),
      '#3c3f42',
    );
  }
  b.geo(M.steel, round(0.4, 0.55, 0.18, 0.015), '#6a6d6b', 4.9, 1.2, Z + 0.09);
  b.geo(
    M.rubber,
    pipe(
      [
        [4.9, 1.48, Z + 0.05],
        [4.9, 2.4, Z + 0.03],
        [4.2, 3.25, Z + 0.04],
        [2.9, 3.3, Z + 0.05],
      ],
      0.012,
      24,
      6,
    ),
    '#0c0c0c',
  );
}
function ground(b) {
  const w = 16;
  // pavement, a stone kerb, the road
  b.quad(M.slabOut, [-w, 0, Z + 3.2], [w, 0, Z + 3.2], [w, 0, Z - 0.05], [-w, 0, Z - 0.05], '#e2dcd2');
  b.box(M.concrete, 0, -0.06, Z + 3.3, w * 2, 0.14, 0.2, '#b8b0a6');
  for (let i = 0; i < 27; i++)
    b.box(M.matte, -15.6 + i * 1.2, -0.055, Z + 3.3, 0.012, 0.142, 0.203, '#26221f');
  b.quad(
    M.asphalt,
    [-w, -0.12, Z + 12],
    [w, -0.12, Z + 12],
    [w, -0.12, Z + 3.4],
    [-w, -0.12, Z + 3.4],
    '#ffffff',
  );
  // iron: a drain and a manhole
  b.at(-3.1, -0.115, Z + 3.7);
  b.box(M.blackMetal, 0, 0, 0, 0.7, 0.02, 0.4, '#2c2d2f');
  for (let i = 0; i < 9; i++) b.box(M.matte, -0.28 + i * 0.07, 0.008, 0, 0.03, 0.01, 0.32, '#030303');
  b.pop();
  b.cyl(M.steel, 2.7, -0.112, Z + 6.6, 0.36, 0.36, 0.02, '#3a3b3d', 32);
  for (let r = 0.08; r < 0.34; r += 0.06)
    b.geo(M.steel, ring(r, 0.008, 30), '#55585b', 2.7, -0.1, Z + 6.6, 0, PI / 2);
}
function things(b, G) {
  // brass posts and a velvet rope for the queue
  const posts = [
    [1.7, 0.5],
    [1.7, 1.75],
    [1.7, 3.0],
    [-1.7, 1.75],
    [-1.7, 3.0],
  ].map(([x, z]) => [x, Z + z]);
  for (const [x, z] of posts) {
    under(b, x, z, 0.24, 0.24);
    b.geo(
      M.brass,
      turned(
        [
          [0, 0.05],
          [0.05, 0.05],
          [0.15, 0.02],
          [0.16, 0],
          [0, 0],
        ],
        26,
      ),
      '#c79a3e',
      x,
      0,
      z,
    );
    b.cyl(M.brass, x, 0.5, z, 0.022, 0.022, 0.9, '#c79a3e', 16);
    b.geo(
      M.brass,
      turned(
        [
          [0.022, 0],
          [0.04, 0.01],
          [0.04, 0.045],
          [0.026, 0.055],
          [0.036, 0.09],
          [0.026, 0.12],
          [0, 0.128],
        ],
        20,
      ),
      '#c79a3e',
      x,
      0.92,
      z,
    );
  }
  for (const [i, j] of [
    [0, 1],
    [1, 2],
    [3, 4],
  ]) {
    const [p, q] = [posts[i], posts[j]];
    b.geo(M.fabric, pipe([[p[0], 0.93, p[1] + 0.04], [p[0], 0.72, lerp(p[1], q[1], 0.28)], [p[0], 0.64, lerp(p[1], q[1], 0.5)], [p[0], 0.72, lerp(p[1], q[1], 0.72)], [q[0], 0.93, q[1] - 0.04]], 0.024, 26, 9), '#7d1a14'); // prettier-ignore
  }
  // the carpet
  b.box(M.fabric, 0, 0.009, Z + 1.75, 1.9, 0.014, 3.2, '#6e1712');
  for (const s of [-1, 1]) b.box(M.fabric, s * 0.88, 0.0165, Z + 1.75, 0.05, 0.002, 3.2, '#b98a3a');
  // the lane's own clutter: a skip, bags, crates, a hydrant, an A-board
  b.at(-6.3, 0, Z + 0.85, 0.05);
  under(b, 0, 0, 2.0, 1.2);
  b.geo(M.paint, round(1.9, 1.0, 1.05, 0.03), '#2f4a40', 0, 0.68, 0);
  for (let i = 0; i < 6; i++) b.box(M.paint, -0.8 + i * 0.32, 0.66, 0.535, 0.05, 0.9, 0.04, '#28403a');
  b.geo(M.rubber, round(0.97, 0.05, 1.12, 0.015), '#171818', -0.48, 1.21, 0.01, 0, 0.07);
  b.geo(M.rubber, round(0.97, 0.05, 1.12, 0.015), '#171818', 0.48, 1.29, -0.02, 0, 0.18);
  for (const s of [-1, 1])
    for (const t of [-1, 1])
      b.cyl(M.rubber, s * 0.75, 0.09, t * 0.36, 0.09, 0.09, 0.06, '#101010', 16, 0, PI / 2);
  b.pop();
  const r = seeded(21);
  for (const [x, z, s] of [
    [-4.95, 0.5, 1],
    [-4.7, 0.95, 0.8],
    [-5.05, 1.2, 0.72],
  ]) {
    under(b, x, Z + z, 0.5 * s, 0.5 * s);
    b.geo(
      M.gloss,
      turned(
        [
          [0, 0],
          [0.2, 0.01],
          [0.29, 0.12],
          [0.3, 0.27],
          [0.2, 0.43],
          [0.07, 0.52],
          [0.05, 0.56],
          [0.1, 0.62],
          [0, 0.6],
        ],
        13,
      ),
      '#0e0e10',
      x,
      0,
      Z + z,
      r() * 6,
      0,
      0,
      V(s, s, s * 0.9),
    );
  }
  b.at(5.0, 0, Z + 2.8);
  under(b, 0, 0, 0.4, 0.4);
  b.geo(
    M.paint,
    turned(
      [
        [0, 0],
        [0.16, 0],
        [0.16, 0.05],
        [0.11, 0.06],
        [0.11, 0.46],
        [0.14, 0.48],
        [0.14, 0.53],
        [0.12, 0.56],
        [0.09, 0.66],
        [0.03, 0.71],
        [0.03, 0.76],
        [0, 0.76],
      ],
      22,
    ),
    '#b3281a',
  );
  for (const s of [-1, 1]) b.cyl(M.paint, s * 0.14, 0.38, 0, 0.05, 0.05, 0.08, '#c9b9a0', 14, 0, PI / 2);
  b.cyl(M.paint, 0, 0.36, 0.13, 0.062, 0.062, 0.08, '#c9b9a0', 16, PI / 2);
  b.pop();
  const board = canvas(384, 512, (g) => {
    g.fillStyle = '#17181a';
    g.fillRect(0, 0, 384, 512);
    g.textAlign = 'center';
    g.fillStyle = '#f3ece0';
    g.font = `80px ${FACE.tag}`;
    g.fillText('no dress', 192, 110);
    g.fillText('code.', 192, 190);
    g.fillStyle = '#e8573a';
    g.font = `64px ${FACE.block}`;
    g.fillText('JUST SHOES', 192, 300);
    g.fillText('THAT SLIDE', 192, 372);
    g.fillStyle = '#7fcdb2';
    g.font = `46px ${FACE.tag}`;
    g.fillText('come on in', 192, 455);
  });
  b.at(2.65, 0, Z + 2.3, -0.35);
  under(b, 0, 0, 0.6, 0.5);
  for (const s of [-1, 1]) {
    b.at(0, 0.45, s * 0.13, s > 0 ? 0 : PI, -0.24);
    b.box(M.wood, 0, 0, 0, 0.6, 0.92, 0.025, '#4a2a1a');
    b.quad(
      picture(board, { rough: 0.95, light: 0.05 }),
      [-0.26, -0.36, 0.0135],
      [0.26, -0.36, 0.0135],
      [0.26, 0.42, 0.0135],
      [-0.26, 0.42, 0.0135],
    );
    b.pop();
  }
  b.pop();
  // a street lamp
  b.at(-4.1, 0, Z + 3.0);
  b.geo(
    M.blackMetal,
    turned(
      [
        [0, 0],
        [0.15, 0],
        [0.15, 0.08],
        [0.1, 0.14],
        [0.085, 0.7],
        [0.055, 0.8],
        [0.045, 5.0],
        [0, 5.0],
      ],
      18,
    ),
    '#1c1f1e',
  );
  b.geo(
    M.blackMetal,
    pipe(
      [
        [0, 4.9, 0],
        [0, 5.35, 0.1],
        [0, 5.5, 0.7],
        [0, 5.42, 1.1],
      ],
      0.035,
      18,
      8,
    ),
    '#1c1f1e',
  );
  b.geo(M.blackMetal, round(0.26, 0.1, 0.62, 0.04), '#1c1f1e', 0, 5.4, 1.3);
  b.box(G.lamp, 0, 5.345, 1.3, 0.18, 0.012, 0.46, null);
  b.pop();
}
/** The lane's far side: dark fronts seen only past the camera, and the sky over it. */
function beyond(b, G) {
  const r = seeded(4);
  for (const s of [-1, 1]) {
    // the street goes on: buildings stepping away on both sides
    for (let i = 0; i < 4; i++) {
      const x = s * (18 + i * 6.5);
      const h = 7 + r() * 7;
      b.box(M.brick, x, h / 2, Z - 2 - r(), 6.3, h, 4, i % 2 ? '#8a7468' : '#9c9088');
      for (let f = 0; f < 3; f++)
        for (let k = 0; k < 3; k++) {
          const on = r() < 0.3;
          b.box(
            on ? G.window2 : M.gloss,
            x - 2 + k * 2,
            2.6 + f * 2.3,
            Z + 0.02 - r() * 0.02,
            0.9,
            1.3,
            0.06,
            on ? null : '#0b0d10',
          );
        }
    }
  }
}

export function buildStreet(posters) {
  const group = new THREE.Group();
  if (!M.slabOut)
    M.slabOut = REAL.vm('concreteFloor', { macro: 0.3, wet: 0.55, puddles: 0.3, tile: 3.2, rough: 0.8 });
  const G = {
    sign: glow('#ff2a20', 8),
    sign2: glow('#ff9a3a', 5),
    warm: glow('#ffb066', 6),
    bulbs: [glow('#ffb765', 7), glow('#ffb765', 7)],
    red: glow('#ff2a1a', 4),
    lamp: glow('#ffd2a0', 12),
    window: glow('#ffb670', 1.1),
    window2: glow('#ffb670', 0.7),
  };
  const b = new Batch();
  front(b, G, posters);
  ground(b);
  things(b, G);
  beyond(b, G);

  const doors = new THREE.Group();
  // the two leaves of the door, each on its hinge: steel, riveted, a round window with wire in the glass
  const leaves = [-1, 1].map((s) => {
    const q = new Batch();
    const w = DOOR.w / 2 - 0.01;
    q.at((-s * w) / 2, DOOR.h / 2, 0);
    q.geo(M.paint, round(w, DOOR.h - 0.02, 0.055, 0.008), '#8f2419');
    for (const y of [-0.98, -0.32, 0.98])
      q.geo(M.steel, round(w - 0.06, 0.07, 0.07, 0.006), '#4a4d50', 0, y, 0);
    q.geo(M.steel, round(w - 0.12, 0.26, 0.06, 0.006), '#8b8e92', 0, -0.98, 0);
    for (let i = 0; i < 6; i++)
      for (const y of [-0.32, 0.98])
        for (const f of [-1, 1])
          q.ball(M.steel, -w / 2 + 0.08 + (i * (w - 0.16)) / 5, y, f * 0.036, 0.01, '#9a9da1', 8);
    q.geo(M.chrome, ring(0.15, 0.018, 28), '#b9bcc0', 0, 0.42, 0.028);
    q.geo(M.chrome, ring(0.15, 0.018, 28), '#b9bcc0', 0, 0.42, -0.028);
    q.cyl(
      G.warm.port || (G.warm.port = glow('#ff6a3a', 1.7)),
      0,
      0.42,
      0,
      0.145,
      0.145,
      0.062,
      null,
      26,
      PI / 2,
    );
    for (let i = -3; i <= 3; i++)
      for (const f of [-1, 1]) {
        const h = Math.sqrt(0.145 ** 2 - (i * 0.038) ** 2);
        q.bar(
          M.blackMetal,
          [i * 0.038, 0.42 - h, f * 0.033],
          [i * 0.038, 0.42 + h, f * 0.033],
          0.0018,
          '#101010',
          4,
        );
        q.bar(
          M.blackMetal,
          [-h, 0.42 + i * 0.038, f * 0.033],
          [h, 0.42 + i * 0.038, f * 0.033],
          0.0018,
          '#101010',
          4,
        );
      }
    // pull bar
    for (const f of [-1, 1]) q.geo(M.brass, pipe([[-s * (w / 2 - 0.09), -0.22, f * 0.03], [-s * (w / 2 - 0.09), -0.21, f * 0.085], [-s * (w / 2 - 0.09), 0.13, f * 0.085], [-s * (w / 2 - 0.09), 0.14, f * 0.03]], 0.014, 18, 8), '#c79a3e'); // prettier-ignore
    q.pop();
    const leaf = q.build({ cast: true });
    leaf.position.set(s * (DOOR.w / 2), 0, Z - 0.06);
    doors.add(leaf);
    return leaf;
  });
  let open = 0;
  const door = (k) => {
    open = k;
    leaves.forEach((l, i) => (l.rotation.y = (i ? 1 : -1) * -k * 1.75));
  };
  door(0);

  // the lowrider at the kerb: long, low, candy red, on wire wheels with white walls
  const car = new THREE.Group();
  car.position.set(5.6, -0.12, Z + 5.2);
  car.rotation.y = -PI / 2 - 0.12;
  {
    const q = new Batch();
    CARS.add(q, 'muscle', 0, 0, 0, 0, { color: '#8a1216', lights: true, wheels: false });
    const d = CARS.SIZES.muscle;
    for (const [x, y, w] of CARS.wheelSpots(d)) wireWheel(q, x, y, w, d.wr);
    // chrome along the sills, a stripe of gold leaf
    for (const f of [-1, 1]) {
      q.box(M.chrome, f * (d.wid / 2 - 0.005), 0.27, 0, 0.02, 0.05, d.len * 0.44, '#d6d8db');
      q.box(M.brass, f * (d.wid / 2 + 0.004), 0.72, 0.1, 0.006, 0.012, d.len * 0.62, '#d0a040');
    }
    car.add(q.build({ cast: true }));
    under(b, 5.6, Z + 5.2, 5.2, 2.5);
    group.add(car);
  }

  const lamps = [
    { x: 0, z: Z + 0.9, r: 3.4, color: '#ffbf80', power: 3.2 },
    { x: 0, z: Z + 2.6, r: 5, color: '#ff4a30', power: 1.6 },
    { x: -4.1, z: Z + 4.3, r: 5.5, color: '#ffcf9a', power: 2.6 },
    { x: 9, z: Z + 2, r: 5, color: '#ffb87a', power: 0.9 },
    { x: -11, z: Z + 2, r: 5, color: '#ffb87a', power: 0.7 },
  ];
  group.add(b.build({ cast: false }));

  const buzz = seeded(2);
  let dip = 0;
  /** t seconds, beat 0..1 within the count, kick 0..1. */
  function update(t, dt, beat, kick, count, easy) {
    if (buzz() < dt * 0.25 && !easy) dip = 0.18;
    dip = Math.max(0, dip - dt);
    G.sign.dim((dip > 0 && Math.sin(t * 90) > 0 ? 0.35 : 1) * (0.92 + 0.12 * kick));
    G.sign2.dim(0.95 + 0.08 * kick);
    const step = Math.floor(count) % 2;
    G.bulbs[0].dim(easy ? 0.8 : step ? 1 : 0.35);
    G.bulbs[1].dim(easy ? 0.8 : step ? 0.35 : 1);
    G.warm.port.dim(0.7 + 0.6 * kick);
    hop(car, count, easy);
  }
  return { group, doors, lamps, door, update, car, Z, get open() { return open; } }; // prettier-ignore
}
function wireWheel(b, x, y, z, r) {
  const f = Math.sign(x);
  b.at(x, y, z, (f * PI) / 2);
  b.geo(
    M.rubber,
    turned(
      [
        [r * 0.66, -0.1],
        [r * 0.95, -0.1],
        [r, -0.06],
        [r, 0.06],
        [r * 0.95, 0.1],
        [r * 0.66, 0.1],
      ],
      34,
    ),
    '#131313',
    0,
    0,
    0,
    0,
    PI / 2,
  );
  b.geo(
    M.paint,
    turned(
      [
        [r * 0.92, 0.1015],
        [r * 0.7, 0.1035],
      ],
      34,
    ),
    '#e9e4d8',
    0,
    0,
    0,
    0,
    PI / 2,
  );
  b.geo(
    M.chrome,
    turned(
      [
        [r * 0.7, 0.104],
        [r * 0.64, 0.09],
        [r * 0.6, 0.02],
      ],
      34,
    ),
    '#d6d8db',
    0,
    0,
    0,
    0,
    PI / 2,
  );
  b.geo(
    M.chrome,
    turned(
      [
        [r * 0.17, 0.02],
        [r * 0.16, 0.09],
        [r * 0.09, 0.115],
        [0, 0.118],
      ],
      18,
    ),
    '#d6d8db',
    0,
    0,
    0,
    0,
    PI / 2,
  );
  for (let i = 0; i < 36; i++) {
    const [a, c] = [(i / 36) * PI * 2, ((i + (i % 2 ? 2.4 : -2.4)) / 36) * PI * 2];
    b.bar(
      M.chrome,
      [Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15, i % 3 ? 0.075 : 0.04],
      [Math.cos(c) * r * 0.62, Math.sin(c) * r * 0.62, 0.045],
      0.0032,
      '#e3e5e7',
      4,
    );
  }
  b.pop();
}
/** Its springs answer the beat: nose up on one, tail up on three, a hard hop now and then. */
function hop(g, count, easy) {
  const bar = Math.floor(count / 4) % 4;
  const b = count % 4;
  const up = (x) => (x < 0 || x > 1 ? 0 : 4 * x * (1 - x));
  const k = easy ? 0.4 : 1;
  const nose = k * (bar === 3 ? 0.34 * up(b % 1) : 0.13 * up((b % 2) / 1.1));
  const tail = k * (bar === 2 ? 0.16 * up((b % 2) - 0.9) : 0.03 * up(b % 1));
  g.position.y = -0.12 + (nose + tail) / 2;
  g.rotation.order = 'YXZ';
  g.rotation.x = -Math.atan2(nose - tail, 3);
}
