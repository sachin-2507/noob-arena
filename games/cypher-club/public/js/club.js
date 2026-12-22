/* global THREE, REAL */
// The inside of the club: dance floor, stage and DJ booth, the bar, the sofas, the walls and everything on them.
// x runs to the bar, z to the street door; metres. Sizes that the people need to know are in ROOM.
import { PI, V, C, Batch, LOW, canvas, mats as M, glow, picture, round, turned, ring, pipe, under, behind, neonText, strokes, FACE, seeded, wear, lerp } from './kit.js'; // prettier-ignore

export const ROOM = { x0: -10, x1: 10, z0: -9, z1: 8, h: 4.9 };
export const FLOOR = { x: 4.8, z0: -4.6, z1: 4.6 }; // the dance floor
export const STAGE = { x: 4.1, z: -6, y: 0.62 };
export const BARX = 7.35; // the front of the counter
export const DOOR = { x: 0, w: 1.7, h: 2.35 };
/** What nobody can walk through: boxes [x0, z0, x1, z1] and round things [x, z, r]. */
export const SOLID = {
  boxes: [
    [-STAGE.x - 0.15, ROOM.z0, STAGE.x + 0.15, STAGE.z + 0.12],
    [BARX - 0.1, -5.2, ROOM.x1, 4.6],
    [-6.9, ROOM.z0, -4.2, -6.55],
    [4.2, ROOM.z0, 6.9, -6.55],
    [-10, -5.45, -8.7, 5.4],
    [4.4, 7.35, 7.9, 8],
    [-7.4, 6.95, -5.6, 8],
    [2.1, 7.1, 3.05, 8],
  ],
  rounds: [],
};
/** Where people can sit or stand about: x, z, facing, what they do there. */
export const SPOTS = [];

const rnd = seeded(41);

/* ================================ the shell ================================ */
function shell(b) {
  const { x0, x1, z0, z1, h } = ROOM;
  const brick = '#e6cfc4';
  const W = M.brickDark;
  // back, left, right and front walls (the front one has the door in it)
  b.quad(W, [x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0], '#a8958c');
  b.quad(W, [x0, 0, z1], [x0, 0, z0], [x0, h, z0], [x0, h, z1], brick);
  b.quad(M.concrete, [x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0], '#bdb5ac');
  const [a, d] = [-DOOR.w / 2 - 0.12, DOOR.w / 2 + 0.12];
  b.quad(W, [a, 0, z1], [x0, 0, z1], [x0, h, z1], [a, h, z1], brick);
  b.quad(W, [x1, 0, z1], [d, 0, z1], [d, h, z1], [x1, h, z1], brick);
  b.quad(W, [d, DOOR.h + 0.1, z1], [a, DOOR.h + 0.1, z1], [a, h, z1], [d, h, z1], brick);
  // ceiling, painted black long ago, with its beams
  b.quad(M.concrete, [x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], '#4a4540');
  for (const x of [-6.6, -2.2, 2.2, 6.6]) {
    b.box(M.blackMetal, x, h - 0.17, (z0 + z1) / 2, 0.02, 0.3, z1 - z0, '#1d1b1a');
    for (const y of [h - 0.02, h - 0.32])
      b.box(M.blackMetal, x, y, (z0 + z1) / 2, 0.18, 0.025, z1 - z0, '#211f1d');
  }
  // the pillars the beams stand on, brick below, with a rubbed steel guard
  for (const [x, z] of [
    [-6.6, z0 + 0.14],
    [6.6, z0 + 0.14],
    [-6.6, z1 - 0.14],
    [8.4, z1 - 0.14],
  ])
    b.box(M.blackMetal, x, h / 2, z, 0.3, h, 0.28, '#24211f');
  // skirting
  for (const [x, z, w, dd] of [
    [0, z0 + 0.02, x1 - x0, 0.04],
    [x0 + 0.02, 0, 0.04, z1 - z0],
    [(x0 + a) / 2, z1 - 0.02, a - x0, 0.04],
    [(x1 + d) / 2, z1 - 0.02, x1 - d, 0.04],
  ])
    b.box(M.paint, x, 0.09, z, w, 0.18, dd, '#141211');
  // a spiral air duct down each side, on straps, with its grilles
  const duct = turned(
    Array.from({ length: LOW ? 41 : 121 }, (_, i) => [
      0.26 + (i % 4 === 0 ? 0.014 : 0),
      i * (LOW ? 0.36 : 0.12),
    ]),
    LOW ? 12 : 18,
  );
  for (const x of [-8.6, 8.9]) {
    b.geo(M.steel, duct, '#74777a', x, h - 0.52, -7.6, 0, PI / 2);
    for (const z of [-6, -2.6, 0.8, 4.2]) {
      b.geo(M.steel, ring(0.28, 0.012, 20), '#3c3e40', x, h - 0.52, z);
      for (const s of [-1, 1])
        b.bar(M.steel, [x + s * 0.28, h - 0.52, z], [x + s * 0.28, h, z], 0.006, '#3c3e40');
      const gx = x + (x < 0 ? 0.24 : -0.24);
      b.box(M.steel, gx, h - 0.62, z + 1.4, 0.05, 0.16, 0.5, '#55585b');
      for (let i = 0; i < 6; i++)
        b.box(
          M.blackMetal,
          gx + (x < 0 ? 0.03 : -0.03),
          h - 0.68 + i * 0.025,
          z + 1.4,
          0.01,
          0.008,
          0.46,
          '#121212',
        );
    }
  }
  // sprinkler and cable pipes
  for (const [x, r, c] of [
    [-3.9, 0.03, '#7a1e16'],
    [-3.72, 0.018, '#5b5d60'],
    [3.9, 0.022, '#5b5d60'],
  ]) {
    b.bar(M.steel, [x, h - 0.09, z0], [x, h - 0.09, z1], r, c, 8);
    if (c === '#7a1e16')
      for (let z = -7; z < 8; z += 2.4) {
        b.cyl(M.brass, x, h - 0.15, z, 0.012, 0.012, 0.07, '#b58b3c', 8);
        b.cyl(M.brass, x, h - 0.19, z, 0.03, 0.03, 0.004, '#b58b3c', 10);
      }
  }
}

/* ================================ the floor ================================ */
function floors(b) {
  const { x0, x1, z0, z1 } = ROOM;
  const F = FLOOR;
  const q = (m, a, c, e, f, col) => b.quad(m, [a, 0, f], [c, 0, f], [c, 0, e], [a, 0, e], col);
  const S = '#cfc8be';
  q(M.slab, x0, -F.x, z0, z1, S);
  q(M.slab, F.x, x1, z0, z1, S);
  q(M.slab, -F.x, F.x, z0, F.z0, S);
  q(M.slab, -F.x, F.x, F.z1, z1, S);
  q(M.planks, -F.x, F.x, F.z0, F.z1, '#8f5d3b');
}
/** A steel frame with a light strip set in it, all round the dance floor. */
function floorEdge(b, led) {
  const F = FLOOR;
  const zc = (F.z0 + F.z1) / 2;
  const L = F.z1 - F.z0;
  for (const s of [-1, 1]) {
    b.box(M.steel, s * F.x, 0.004, zc, 0.12, 0.012, L + 0.12, '#3a3b3d');
    b.box(led, s * F.x, 0.009, zc, 0.034, 0.008, L, null);
    const z = s < 0 ? F.z0 : F.z1;
    b.box(M.steel, 0, 0.004, z, F.x * 2 + 0.12, 0.012, 0.12, '#3a3b3d');
    b.box(led, 0, 0.009, z, F.x * 2, 0.008, 0.034, null);
  }
}
/** The ring painted in the middle, where you go to be watched. */
function cypherRing() {
  const t = canvas(1024, 1024, (g, w) => {
    const r2 = seeded(5);
    g.translate(w / 2, w / 2);
    g.strokeStyle = '#efe6d6';
    g.fillStyle = '#efe6d6';
    g.lineWidth = 15;
    g.beginPath();
    g.arc(0, 0, 486, 0, 7);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.arc(0, 0, 382, 0, 7);
    g.stroke();
    g.font = `84px ${FACE.block}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const text = 'EVERYBODY GETS A TURN  ★  STEP IN THE CYPHER  ★  ';
    [...text].forEach((c, i) => {
      g.save();
      g.rotate((i / text.length) * PI * 2);
      g.translate(0, -434);
      if (c === '★') g.fillStyle = '#e8402c';
      g.fillText(c, 0, 4);
      g.restore();
    });
    // a boombox in the middle, stencilled
    g.lineWidth = 12;
    g.strokeRect(-150, -58, 300, 150);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * 88, 22, 48, 0, 7);
      g.stroke();
      g.beginPath();
      g.arc(s * 88, 22, 17, 0, 7);
      g.fill();
    }
    g.fillRect(-28, -10, 56, 40);
    for (let i = 0; i < 5; i++) g.fillRect(-26 + i * 12, 48, 7, 22);
    g.beginPath();
    g.moveTo(-110, -58);
    g.lineTo(-110, -112);
    g.lineTo(110, -112);
    g.lineTo(110, -58);
    g.stroke();
    g.translate(-w / 2, -w / 2);
    // thousands of soles have been over it
    wear(g, w, w, 2600, r2);
    g.globalCompositeOperation = 'destination-out';
    g.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      g.globalAlpha = 0.25 + r2() * 0.5;
      g.lineWidth = 1 + r2() * 5;
      const [x, y, a, l] = [r2() * w, r2() * w, r2() * 7, 20 + r2() * 120];
      g.beginPath();
      g.arc(x, y, l, a, a + 0.3 + r2() * 0.8);
      g.stroke();
    }
  });
  const m = new THREE.MeshStandardMaterial({
    map: t,
    transparent: true,
    roughness: 0.5,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-PI / 2), REAL.patch(m));
  o.position.y = 0.006;
  o.receiveShadow = true;
  o.renderOrder = 0;
  return o;
}

/* ================================ the stage ================================ */
function stage(b, G) {
  const { x, z, y } = STAGE;
  const d = z - ROOM.z0;
  const zc = (z + ROOM.z0) / 2;
  b.box(M.matte, 0, y / 2 - 0.02, zc, x * 2, y - 0.04, d, '#171515', 'Yy');
  b.box(M.woodRaw, 0, y - 0.02, zc, x * 2 + 0.06, 0.05, d + 0.04, '#3a332e');
  b.box(M.steel, 0, y - 0.02, z + 0.03, x * 2 + 0.08, 0.055, 0.02, '#83868a');
  // front skirt: black steel panels with bolts, and a light strip under the lip
  const n = 8;
  for (let i = 0; i < n; i++) {
    const w = (x * 2) / n;
    const cx = -x + w * (i + 0.5);
    b.geo(M.plate, round(w - 0.03, y - 0.14, 0.02, 0.012, 2), '#3b3a3a', cx, (y - 0.1) / 2 + 0.02, z + 0.005);
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      b.cyl(
        M.steel,
        cx + u * (w / 2 - 0.05),
        (y - 0.1) / 2 + 0.02 + v * (y / 2 - 0.12),
        z + 0.018,
        0.011,
        0.011,
        0.012,
        '#8b8e92',
        6,
        PI / 2,
      );
  }
  b.box(G.led, 0, y - 0.075, z + 0.015, x * 2 - 0.1, 0.018, 0.02, null);
  under(b, 0, z, x * 2, 0.5);
  // steps at the left
  for (let i = 0; i < 3; i++) {
    const h = (y * (i + 1)) / 4;
    b.box(M.plate, -x - 0.35, h / 2, z - 0.55 - i * 0.26 - 0.1, 0.62, h, 0.27, '#4a4846');
    b.box(M.paint, -x - 0.35, h + 0.002, z - 0.45 - i * 0.26 - 0.08, 0.62, 0.006, 0.035, '#d8b13a');
  }
}

/* A record deck: a heavy plinth, the platter with its strobe dots, the S-shaped arm, pitch slider and buttons. */
function deck(b, G, x, y, z) {
  b.at(x, y, z);
  b.geo(M.steel, round(0.45, 0.09, 0.35, 0.018), '#b9bcc0', 0, 0.075, 0);
  b.geo(M.rubber, round(0.44, 0.03, 0.34, 0.012), '#151515', 0, 0.022, 0);
  for (const [u, v] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    b.cyl(M.rubber, u * 0.18, 0.008, v * 0.13, 0.028, 0.024, 0.024, '#111111', 14);
  b.cyl(M.chrome, -0.045, 0.128, 0, 0.166, 0.162, 0.018, '#c9ccd0', 48);
  // the arm: pivot, S-bend, headshell and the weight behind
  b.cyl(M.steel, 0.165, 0.135, -0.105, 0.034, 0.03, 0.032, '#d4d6d9', 20);
  b.cyl(M.chrome, 0.165, 0.16, -0.105, 0.014, 0.014, 0.03, '#e8e9ea', 14);
  b.geo(
    M.chrome,
    pipe(
      [
        [0.168, 0.168, -0.14],
        [0.165, 0.168, -0.06],
        [0.158, 0.167, 0.02],
        [0.13, 0.165, 0.07],
        [0.092, 0.158, 0.088],
      ],
      0.0042,
      18,
      7,
    ),
    '#e8e9ea',
  );
  b.at(0.078, 0.153, 0.096, 0.55);
  b.geo(M.gloss, round(0.02, 0.008, 0.045, 0.003), '#1a1a1b');
  b.box(M.gloss, 0, -0.008, 0.008, 0.012, 0.012, 0.018, '#c22a1e');
  b.pop();
  b.cyl(M.steel, 0.17, 0.168, -0.155, 0.013, 0.013, 0.035, '#a9acb0', 16, PI / 2);
  // pitch slider, start button, the little popup lamp and the strobe light
  b.box(M.gloss, 0.198, 0.1212, 0.075, 0.024, 0.002, 0.13, '#101010');
  b.geo(M.steel, round(0.02, 0.012, 0.012, 0.003), '#dadcdf', 0.198, 0.127, 0.07);
  b.geo(M.steel, round(0.03, 0.006, 0.03, 0.004), '#cfd1d4', -0.195, 0.122, 0.145);
  for (const s of [0, 1])
    b.geo(M.steel, round(0.02, 0.005, 0.012, 0.003), '#9a9da1', -0.158 + s * 0.028, 0.122, 0.152);
  b.cyl(M.steel, -0.195, 0.134, 0.11, 0.013, 0.013, 0.024, '#c8cacd', 14);
  b.box(G.red, -0.181, 0.137, 0.105, 0.004, 0.008, 0.008, null);
  b.pop();
}
/** The record itself, on its own so it can turn: grooves that catch the light, a label, a slipmat. */
function record(color) {
  const t = canvas(512, 512, (g) => {
    g.fillStyle = '#0b0b0c';
    g.fillRect(0, 0, 512, 512);
    for (let r = 250; r > 92; r -= 1.6) {
      g.strokeStyle = `rgba(255,255,255,${0.02 + 0.07 * ((r * 7.3) % 1)})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(256, 256, r, 0, 7);
      g.stroke();
    }
    for (const r of [212, 171, 133]) {
      g.strokeStyle = '#1e1e20';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(256, 256, r, 0, 7);
      g.stroke();
    }
    g.fillStyle = color;
    g.beginPath();
    g.arc(256, 256, 84, 0, 7);
    g.fill();
    g.fillStyle = '#f4ead8';
    g.textAlign = 'center';
    g.font = `30px ${FACE.block}`;
    g.fillText('CYPHER CUTS', 256, 222);
    g.font = `600 17px ${FACE.body}`;
    g.fillText('SIDE A   33⅓ RPM', 256, 306);
    g.fillRect(200, 316, 112, 3);
    g.fillStyle = '#111';
    g.beginPath();
    g.arc(256, 256, 7, 0, 7);
    g.fill();
  });
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.26, envMapIntensity: 1.3 });
  const o = new THREE.Mesh(turned([[0, 0.004], [0.149, 0.003], [0.151, 0], [0.149, -0.002]], 48), m); // prettier-ignore
  const u = o.geometry.clone();
  const p = u.attributes.position;
  for (let i = 0; i < p.count; i++)
    u.attributes.uv.setXY(i, 0.5 + p.getX(i) / 0.302, 0.5 - p.getZ(i) / 0.302);
  o.geometry = u;
  return o;
}
function mixer(b, G, x, y, z) {
  b.at(x, y, z);
  b.geo(M.blackMetal, round(0.31, 0.1, 0.36, 0.012), '#1c1c1e', 0, 0.06, 0);
  const top = 0.112;
  for (let c = 0; c < 4; c++) {
    const cx = -0.105 + c * 0.07;
    for (let r = 0; r < 4; r++) {
      b.cyl(M.rubber, cx, top + 0.007, -0.14 + r * 0.045, 0.0115, 0.0095, 0.016, '#2a2a2c', 14);
      b.box(M.paint, cx, top + 0.0155, -0.145 + r * 0.045, 0.002, 0.002, 0.009, '#f0efe8');
    }
    b.box(M.gloss, cx, top - 0.0005, 0.08, 0.006, 0.002, 0.1, '#060606');
    b.geo(
      M.steel,
      round(0.022, 0.014, 0.012, 0.003),
      '#d9dadc',
      cx,
      top + 0.007,
      0.055 + ((c * 37) % 5) * 0.012,
    );
    for (let i = 0; i < 7; i++)
      b.box(
        i > 5 ? G.red : i > 3 ? G.amber : G.green,
        cx + 0.022,
        top + 0.001,
        0.03 - i * 0.011,
        0.005,
        0.003,
        0.007,
        null,
      );
  }
  b.box(M.gloss, 0, top - 0.0005, 0.155, 0.1, 0.002, 0.006, '#060606');
  b.geo(M.steel, round(0.012, 0.014, 0.024, 0.003), '#d9dadc', 0.012, top + 0.007, 0.155);
  b.pop();
}
function booth(b, G) {
  const y = STAGE.y;
  const z = -7.05;
  const w = 2.5;
  // the desk: black ply with a folded steel front, its logo cut through and lit from inside
  b.geo(M.wood, round(w, 0.05, 0.72, 0.012), '#2a2320', 0, y + 0.98, z);
  for (const s of [-1, 1]) {
    b.box(M.wood, s * (w / 2 - 0.03), y + 0.48, z, 0.05, 0.96, 0.68, '#221d1a');
    b.box(G.led, s * (w / 2 + 0.012), y + 0.5, z + 0.36, 0.016, 0.94, 0.016, null);
  }
  b.box(M.plate, 0, y + 0.5, z + 0.35, w - 0.06, 0.92, 0.03, '#2f2f31');
  b.box(M.wood, 0, y + 0.55, z - 0.05, w - 0.1, 0.03, 0.55, '#221d1a');
  const logo = canvas(1024, 360, (g, W, H) => {
    g.fillStyle = '#0a0808';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ff4a2e';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `250px ${FACE.tag}`;
    g.fillText('Cypher', W / 2 - 10, H / 2 - 18);
    g.font = `52px ${FACE.block}`;
    g.fillStyle = '#ffd9b8';
    g.fillText('CLUB   ·   EST. LAST NIGHT', W / 2, H - 38);
  });
  b.quad(
    picture(logo, { rough: 0.4, light: 2.4 }),
    [-0.95, y + 0.16, z + 0.367],
    [0.95, y + 0.16, z + 0.367],
    [0.95, y + 0.83, z + 0.367],
    [-0.95, y + 0.83, z + 0.367],
  );
  const top = y + 1.005;
  deck(b, G, -0.56, top, z);
  deck(b, G, 0.56, top, z);
  mixer(b, G, 0, top, z);
  // laptop on a stand, showing the waves of the song
  b.at(-1.02, top, z - 0.1, 0.35);
  for (const s of [-1, 1]) b.bar(M.steel, [s * 0.12, 0, 0.08], [s * 0.12, 0.17, -0.06], 0.006, '#8b8e92');
  b.geo(M.steel, round(0.33, 0.014, 0.23, 0.006), '#9da0a5', 0, 0.18, 0);
  b.at(0, 0.29, -0.13, 0, -0.28);
  b.geo(M.steel, round(0.33, 0.215, 0.008, 0.006), '#9da0a5');
  b.quad(
    G.screen,
    [-0.152, -0.095, 0.006],
    [0.152, -0.095, 0.006],
    [0.152, 0.095, 0.006],
    [-0.152, 0.095, 0.006],
  );
  b.pop().pop();
  // headphones, a cup, a crate of records beside the desk
  b.at(0.27, top + 0.03, z + 0.24, 0.6, PI / 2);
  b.geo(M.gloss, ring(0.075, 0.008, 20, PI), '#141416', 0, 0, 0);
  for (const s of [-1, 1])
    b.geo(
      M.leather,
      turned(
        [
          [0, -0.02],
          [0.03, -0.02],
          [0.038, 0],
          [0.03, 0.02],
          [0, 0.02],
        ],
        16,
      ),
      '#1c1a1a',
      s * 0.075,
      -0.01,
      0,
      0,
      0,
      PI / 2,
    );
  b.pop();
  b.geo(
    M.paint,
    turned(
      [
        [0, 0],
        [0.028, 0],
        [0.037, 0.1],
        [0.034, 0.1],
        [0.027, 0.01],
      ],
      18,
    ),
    '#c9372a',
    1.08,
    top,
    z + 0.2,
  );
  for (const [cx, cz, r] of [
    [-1.75, -7.3, 0.2],
    [1.75, -7.35, -0.3],
    [1.8, -6.85, 0.1],
  ])
    crate(b, cx, y, cz, r);
  // monitor wedges for the DJ
  for (const s of [-1, 1]) {
    b.at(s * 1.42, top - 0.1, z - 0.2, -s * 0.7);
    b.cyl(M.steel, 0, -0.44, 0, 0.018, 0.018, 0.9, '#222224', 10);
    b.cyl(M.steel, 0, -0.895, 0, 0.16, 0.15, 0.015, '#222224', 18);
    b.geo(M.blackMetal, round(0.28, 0.4, 0.26, 0.03), '#19191b', 0, 0.22, 0);
    cone(b, 0, 0.16, 0.132, 0.095);
    cone(b, 0, 0.33, 0.132, 0.032);
    b.pop();
  }
}
/** A loudspeaker cone seen from the front, set in a box facing +z. */
function cone(b, x, y, z, r, color = '#151516') {
  const n = r < 0.04 ? 12 : r < 0.11 ? 18 : LOW ? 18 : 30;
  b.at(x, y, z, 0, PI / 2);
  b.geo(M.rubber, ring(r * 0.92, r * 0.085, n), '#0d0d0e', 0, 0, 0, 0, PI / 2);
  b.geo(M.matte, turned([[r * 0.86, 0.002], [r * 0.6, -r * 0.16], [r * 0.3, -r * 0.34], [r * 0.29, -r * 0.33]], n), color); // prettier-ignore
  b.geo(M.gloss, turned([[r * 0.31, -r * 0.33], [r * 0.24, -r * 0.2], [r * 0.12, -r * 0.13], [0, -r * 0.11]], Math.round(n * 0.7)), '#1f1f21'); // prettier-ignore
  b.pop();
}
/** A plastic crate full of records, the spines showing. */
function crate(b, x, y, z, ry) {
  b.at(x, y, z, ry);
  const c = ['#8f2a1e', '#2c5a48', '#2b2b2d'][Math.floor(rnd() * 3)];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      b.box(M.paint, s * 0.17, 0.05 + i * 0.075, 0, 0.014, 0.03, 0.36, c);
      b.box(M.paint, 0, 0.05 + i * 0.075, s * 0.17, 0.34, 0.03, 0.014, c);
    }
    for (const t of [-1, 1]) b.box(M.paint, s * 0.168, 0.15, t * 0.168, 0.02, 0.3, 0.02, c);
  }
  b.box(M.paint, 0, 0.015, 0, 0.34, 0.02, 0.34, c);
  const S = ['#d9cdb6', '#1a1a1b', '#a83324', '#e7e2d6', '#30594d', '#c98a3a', '#3a3a3e', '#7c2430'];
  for (let i = 0; i < 26; i++) {
    const lean = (rnd() - 0.5) * 0.06;
    b.at(-0.15 + i * 0.0118, 0.185, 0, 0, 0, lean);
    b.box(M.paint, 0, 0, 0, 0.0042 + rnd() * 0.003, 0.312, 0.312, S[Math.floor(rnd() * S.length)]);
    b.pop();
  }
  b.pop();
}

/* ================================ the sound system ================================ */
/* Two double-18 subs, a kick bin and a horn-loaded top on each side of the stage. The cones are drawn apart (they move). */
function stacks(b, cones) {
  const Z = -7.55;
  for (const s of [-1, 1]) {
    const x = s * 5.55;
    under(b, x, Z, 2.5, 1.0);
    const box = (cx, y, w, h, d) => {
      b.geo(M.matte, round(w, h, d, 0.02), '#1b1a1b', cx, y + h / 2, Z);
      // steel corners, recessed handles
      for (const u of [-1, 1])
        for (const v of [0, 1])
          b.geo(
            M.steel,
            round(0.075, 0.075, 0.02, 0.01),
            '#77797d',
            cx + u * (w / 2 - 0.034),
            y + 0.036 + v * (h - 0.072),
            Z + d / 2 - 0.006,
          );
      b.box(M.rubber, cx + s * -1 * (w / 2 + 0.001), y + h / 2, Z, 0.01, 0.1, 0.22, '#050505');
      b.bar(
        M.rubber,
        [cx - s * (w / 2 + 0.012), y + h / 2 + 0.02, Z - 0.08],
        [cx - s * (w / 2 + 0.012), y + h / 2 + 0.02, Z + 0.08],
        0.014,
        '#2a2a2b',
        8,
      );
      return Z + d / 2;
    };
    // subs
    for (let i = 0; i < 2; i++) {
      const y = 0.02 + i * 0.62;
      const f = box(x, y, 1.28, 0.6, 0.92);
      b.box(M.matte, x, y + 0.3, f + 0.001, 1.18, 0.5, 0.004, '#0c0c0d');
      for (const u of [-1, 1]) {
        b.geo(M.steel, ring(0.235, 0.012, 36), '#4c4e51', x + u * 0.3, y + 0.3, f + 0.006);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * PI * 2 + 0.2;
          b.cyl(
            M.steel,
            x + u * 0.3 + Math.cos(a) * 0.235,
            y + 0.3 + Math.sin(a) * 0.235,
            f + 0.016,
            0.009,
            0.009,
            0.01,
            '#8b8e92',
            6,
            PI / 2,
          );
        }
        cones.push([x + u * 0.3, y + 0.3, f + 0.012, 0.225, 1]);
      }
    }
    // kick bins
    {
      const f = box(x, 1.26, 1.1, 0.62, 0.8);
      for (const u of [-1, 1]) {
        b.geo(M.steel, ring(0.2, 0.01, 32), '#4c4e51', x + u * 0.26, 1.57, f + 0.005);
        cones.push([x + u * 0.26, 1.57, f + 0.01, 0.19, 0.7]);
      }
    }
    // tops: two mids and a flared horn between them
    {
      const f = box(x, 1.9, 0.95, 0.72, 0.72);
      for (const v of [-1, 1]) {
        b.geo(M.steel, ring(0.125, 0.007, 28), '#4c4e51', x + 0.29, 2.26 + v * 0.17, f + 0.004);
        cones.push([x + 0.29, 2.26 + v * 0.17, f + 0.008, 0.118, 0.35]);
      }
      const hx = x - 0.15;
      for (let i = 0; i < 5; i++) {
        const k = i / 4;
        const [w, h, z] = [lerp(0.5, 0.07, k ** 0.6), lerp(0.5, 0.05, k ** 0.6), f + 0.006 - k * 0.02];
        b.geo(
          M.gloss,
          round(w, h, 0.012, Math.min(0.03, h * 0.3), 2),
          `#${['2a2a2c', '202022', '151517', '0b0b0c', '020202'][i]}`,
          hx,
          2.26,
          z + i * 0.012,
        );
      }
      b.geo(M.brass, round(0.1, 0.03, 0.006, 0.004), '#c79a3e', x + 0.29, 1.96, f + 0.004);
    }
    // cables on the floor
    b.geo(M.rubber, pipe([[x - s * 0.7, 0.4, Z - 0.3], [x - s * 0.8, 0.03, Z + 0.1], [x - s * 1.1, 0.014, Z + 0.5], [s * 4.25, 0.014, Z + 0.2]], 0.011, 24, 6), '#0c0c0c'); // prettier-ignore
  }
}

/* ================================ the bar ================================ */
const BOTTLES = [
  // [radius, height] from the bottom: whisky, wine, gin, squat rum, beer, syrup
  [
    [0, 0],
    [0.038, 0],
    [0.041, 0.008],
    [0.041, 0.165],
    [0.034, 0.195],
    [0.015, 0.215],
    [0.0145, 0.262],
    [0.018, 0.264],
    [0.018, 0.285],
    [0, 0.287],
  ],
  [
    [0, 0],
    [0.034, 0],
    [0.037, 0.008],
    [0.037, 0.18],
    [0.03, 0.215],
    [0.0145, 0.24],
    [0.0135, 0.305],
    [0.016, 0.307],
    [0.016, 0.32],
    [0, 0.322],
  ],
  [
    [0, 0],
    [0.042, 0],
    [0.045, 0.01],
    [0.04, 0.17],
    [0.03, 0.19],
    [0.016, 0.2],
    [0.015, 0.232],
    [0.021, 0.234],
    [0.021, 0.258],
    [0, 0.26],
  ],
  [
    [0, 0],
    [0.05, 0],
    [0.056, 0.02],
    [0.056, 0.1],
    [0.044, 0.14],
    [0.018, 0.158],
    [0.016, 0.2],
    [0.023, 0.202],
    [0.023, 0.228],
    [0, 0.23],
  ],
  [
    [0, 0],
    [0.028, 0],
    [0.0305, 0.006],
    [0.0305, 0.125],
    [0.024, 0.155],
    [0.0135, 0.185],
    [0.0125, 0.225],
    [0.0145, 0.227],
    [0.0145, 0.236],
    [0, 0.238],
  ],
  [
    [0, 0],
    [0.034, 0],
    [0.036, 0.008],
    [0.036, 0.2],
    [0.028, 0.23],
    [0.016, 0.25],
    [0.012, 0.28],
    [0.012, 0.34],
    [0, 0.342],
  ],
];
const LIQUID = [
  '#b4530e',
  '#7a1410',
  '#c98a1a',
  '#2f6d3a',
  '#8f1c22',
  '#d6c9a0',
  '#3d1a0c',
  '#a83a12',
  '#1f5a52',
  '#e0a23c',
  '#c2402a',
];
/** A tumbler, a tall glass, a stemmed one. */
export const GLASS = {
  tumbler: [[0, 0.008], [0.032, 0.008], [0.037, 0.092], [0.039, 0.092], [0.035, 0], [0, 0]],
  tall: [[0, 0.008], [0.028, 0.008], [0.034, 0.15], [0.036, 0.15], [0.031, 0], [0, 0]],
  stem: [[0, 0.075], [0.012, 0.078], [0.038, 0.11], [0.036, 0.165], [0.0375, 0.165], [0.04, 0.11], [0.006, 0.07], [0.004, 0.008], [0.034, 0.003], [0, 0]],
}; // prettier-ignore
/** Clear glass: seen by its shine and its edges. */
export const clearGlass = () => {
  if (clearGlass.m) return clearGlass.m;
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.2,
    roughness: 0.04,
    metalness: 0,
    envMapIntensity: 2.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <output_fragment>',
      `float rim = pow( 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) ), 2.2 );
diffuseColor.a = clamp( 0.07 + rim * 0.75 + dot( outgoingLight, vec3( 0.12 ) ), 0.0, 0.95 );
#include <output_fragment>`,
    );
  };
  m.userData.noShadow = true;
  return (clearGlass.m = m);
};
/** Coloured bottle glass, lit through from the shelf behind. */
const bottleGlass = () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.09, metalness: 0, envMapIntensity: 1.7 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace(
        '#include <emissivemap_fragment>',
        `float edge = 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
float full = smoothstep( 0.172, 0.165, vH );
diffuseColor.rgb *= mix( 0.35, 1.0, full );
totalEmissiveRadiance += diffuseColor.rgb * ( 0.16 + 0.95 * pow( 1.0 - edge, 1.5 ) ) * mix( 0.22, 1.0, full ) * smoothstep( -0.02, 0.05, vH );`,
      );
  };
  return m;
};
/** Paper labels for them, sixteen on a sheet. */
function labels() {
  const names = [
    'OLD KETTLE',
    'SOUTHPAW',
    'RED HOOK',
    'GULLY GOLD',
    'NO. 808',
    'BLOCK & CO',
    'MONSOON',
    'EASTSIDE',
    'LOW END',
    'TURNTABLE',
    'SNARE',
    'CORNER ST.',
    'DUSTY',
    'HALF TIME',
    'CHAI SPICE',
    'NIGHT BUS',
  ];
  const inks = ['#1a1512', '#7d1d14', '#16382e', '#2a2320'];
  const papers = ['#efe4cc', '#d9c49a', '#f4f0e6', '#1c1a19', '#b9371f', '#e8dcc0'];
  return canvas(1024, 1024, (g) => {
    names.forEach((n, i) => {
      const [x, y] = [(i % 4) * 256, Math.floor(i / 4) * 256];
      const p = papers[i % papers.length];
      const ink = p === '#1c1a19' || p === '#b9371f' ? '#f0e2c0' : inks[i % 4];
      g.fillStyle = p;
      g.fillRect(x, y, 256, 256);
      g.strokeStyle = ink;
      g.lineWidth = 5;
      g.strokeRect(x + 14, y + 14, 228, 228);
      g.lineWidth = 2;
      g.strokeRect(x + 22, y + 22, 212, 212);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let size = 58;
      do g.font = `${size}px ${i % 3 ? FACE.block : FACE.tag}`;
      while (g.measureText(n).width > 196 && --size > 20);
      g.fillText(n, x + 128, y + 108);
      g.font = `600 22px ${FACE.body}`;
      g.fillText(['SMALL BATCH', 'AGED IN OAK', 'BOTTLED LATE', 'HOUSE POUR'][i % 4], x + 128, y + 170);
      g.beginPath();
      if (i % 2) g.arc(x + 128, y + 52, 15, 0, 7);
      else
        for (let k = 0; k < 10; k++)
          g.lineTo(
            x + 128 + Math.sin((k / 5) * PI) * (k % 2 ? 7 : 18),
            y + 52 - Math.cos((k / 5) * PI) * (k % 2 ? 7 : 18),
          );
      g.fill();
      g.fillRect(x + 60, y + 200, 136, 4);
    });
  });
}
function bar(b, G, group) {
  const X = BARX;
  const [z0, z1] = [-4.6, 4.0];
  const L = z1 - z0;
  const zc = (z0 + z1) / 2;
  const H = 1.08;
  under(b, X + 0.3, zc, 0.75, L);
  // counter: panelled front, brass foot rail, a thick polished top with a rounded nose
  b.box(M.wood, X + 0.34, H / 2, zc, 0.56, H - 0.02, L, '#3a2116');
  const n = 9;
  for (let i = 0; i < n; i++) {
    const w = L / n;
    const z = z0 + w * (i + 0.5);
    b.at(X + 0.055, 0.58, z, -PI / 2);
    b.geo(M.wood, round(w - 0.1, 0.74, 0.03, 0.02), '#4a2a1a', 0, 0, 0);
    b.geo(M.wood, round(w - 0.26, 0.58, 0.03, 0.014), '#33190f', 0, 0, 0.012);
    b.geo(M.wood, round(w - 0.34, 0.5, 0.03, 0.03), '#53301d', 0, 0, 0.018);
    b.pop();
    b.box(M.wood, X + 0.04, 0.56, z0 + w * i, 0.05, 0.9, 0.09, '#2d170e');
  }
  b.box(M.wood, X + 0.03, 0.08, zc, 0.06, 0.16, L, '#1f110b');
  b.box(G.warm, X + 0.035, H - 0.085, zc, 0.012, 0.012, L - 0.1, null);
  b.geo(M.bar, round(0.74, 0.06, L + 0.12, 0.028), '#6b3a20', X + 0.32, H + 0.012, zc);
  b.bar(M.brass, [X - 0.13, 0.2, z0 + 0.1], [X - 0.13, 0.2, z1 - 0.1], 0.022, '#c08a3a', 12);
  for (let i = 0; i <= 5; i++) {
    const z = z0 + 0.2 + (i * (L - 0.4)) / 5;
    b.geo(
      M.brass,
      pipe(
        [
          [X - 0.13, 0.2, z],
          [X - 0.06, 0.2, z],
          [X + 0.03, 0.24, z],
        ],
        0.013,
        8,
        7,
      ),
      '#c08a3a',
    );
    b.ball(M.brass, X - 0.13, 0.2, z, 0.031, '#c08a3a', 12);
  }
  // rubber drip mats, coasters, napkins, a bowl of limes, a till and the taps
  for (const z of [-3.1, 1.6]) {
    b.geo(M.rubber, round(0.16, 0.012, 0.6, 0.005), '#121212', X + 0.42, H + 0.05, z);
    for (let i = 0; i < 14; i++)
      b.box(M.rubber, X + 0.42, H + 0.058, z - 0.27 + i * 0.041, 0.14, 0.006, 0.01, '#1e1e1e');
  }
  for (const z of [-4.0, -2.2, -1.2, 0.5, 2.5, 3.4]) {
    b.cyl(M.matte, X + 0.14, H + 0.045, z, 0.047, 0.047, 0.004, '#b98f5a', 20);
    b.cyl(M.matte, X + 0.14, H + 0.0475, z, 0.036, 0.036, 0.002, '#a3341f', 18);
  }
  b.geo(M.chrome, turned([[0, 0.012], [0.05, 0.02], [0.1, 0.075], [0.106, 0.075], [0.06, 0.004], [0, 0]], 24), '#c9ccd0', X + 0.47, H + 0.042, 0.35); // prettier-ignore
  for (let i = 0; i < 9; i++) b.ball(M.gloss, X + 0.47 + Math.sin(i * 2.4) * 0.05, H + 0.1 + (i > 6 ? 0.03 : 0), 0.35 + Math.cos(i * 2.4) * 0.05, [0.027, 0.024, 0.024], i % 3 ? '#5f8a1e' : '#c9a92a', 12); // prettier-ignore
  taps(b, G, X + 0.4, H + 0.04, -0.55);
  till(b, G, X + 0.42, H + 0.04, 3.1);

  // the back bar: cupboards, three lit shelves in front of old mirrors, in a carved frame
  const B = ROOM.x1;
  b.box(M.wood, B - 0.26, 0.46, zc, 0.5, 0.92, L + 0.2, '#33190f');
  b.geo(M.bar, round(0.58, 0.045, L + 0.26, 0.018), '#55301c', B - 0.28, 0.94, zc);
  for (let i = 0; i < 8; i++) {
    const w = L / 8;
    const z = z0 + w * (i + 0.5);
    b.at(B - 0.515, 0.45, z, -PI / 2);
    b.geo(M.wood, round(w - 0.07, 0.76, 0.02, 0.012), '#4a2a1a');
    b.geo(M.wood, round(w - 0.24, 0.58, 0.02, 0.03), '#3a2013', 0, 0, 0.006);
    b.ball(M.brass, w / 2 - 0.08, 0, 0.025, 0.013, '#c08a3a', 10);
    b.pop();
  }
  const mirror = M.chrome;
  for (let i = 0; i < 3; i++) {
    const w = L / 3;
    const z = z0 + w * (i + 0.5);
    b.quad(
      mirror,
      [B - 0.045, 1.0, z - w / 2 + 0.1],
      [B - 0.045, 1.0, z + w / 2 - 0.1],
      [B - 0.045, 2.75, z + w / 2 - 0.1],
      [B - 0.045, 2.75, z - w / 2 + 0.1],
      '#5b5550',
    );
  }
  for (let i = 0; i <= 3; i++) {
    const z = z0 + (i * L) / 3;
    b.box(M.wood, B - 0.15, 1.95, z, 0.3, 2.0, 0.11, '#3f2114');
    b.geo(M.wood, round(0.36, 0.09, 0.17, 0.02), '#4d2b1a', B - 0.17, 2.93, z);
    b.geo(M.wood, round(0.34, 0.06, 0.15, 0.016), '#4d2b1a', B - 0.16, 0.99, z);
  }
  b.geo(M.wood, round(0.42, 0.16, L + 0.36, 0.03), '#432416', B - 0.2, 3.04, zc);
  b.geo(M.wood, round(0.48, 0.05, L + 0.44, 0.02), '#55301c', B - 0.22, 3.14, zc);
  const shelves = [1.42, 1.86, 2.3];
  for (const y of shelves) {
    b.box(M.gloss, B - 0.16, y, zc, 0.26, 0.022, L - 0.1, '#3a2a20');
    b.box(G.shelf, B - 0.05, y + 0.02, zc, 0.012, 0.014, L - 0.12, null);
    b.box(G.warm, B - 0.293, y - 0.004, zc, 0.006, 0.01, L - 0.12, null);
  }
  // bottles: about two hundred and fifty, no two shelves the same
  const mats6 = BOTTLES.map(() => []);
  const caps = [];
  const tags = [];
  const zfree = (z) => [0, 1, 2, 3].every((i) => Math.abs(z - (z0 + (i * L) / 3)) > 0.12);
  for (const [row, y] of [0.965, ...shelves.map((v) => v + 0.011)].entries())
    for (const back of [0, 1]) {
      let z = z0 + 0.12 + rnd() * 0.05;
      while (z < z1 - 0.1) {
        const run = 1 + Math.floor(rnd() * 3); // a few of a kind side by side
        const kind = Math.floor(rnd() * BOTTLES.length);
        const col = LIQUID[Math.floor(rnd() * LIQUID.length)];
        const tag = Math.floor(rnd() * 16);
        const r = BOTTLES[kind][3][0];
        for (let i = 0; i < run && z < z1 - 0.1; i++) {
          z += r + 0.012 + rnd() * 0.01;
          if (zfree(z) && !(row === 0 && back === 0 && rnd() < 0.4)) {
            const x = B - (row ? 0.095 : 0.2) - back * (row ? 0.1 : 0.12) + (rnd() - 0.5) * 0.012;
            mats6[kind].push([x, y, z, rnd() * 6, col]);
            const top = BOTTLES[kind][BOTTLES[kind].length - 1][1];
            caps.push([x, y + top - 0.014, z, BOTTLES[kind][8 - (kind === 5 ? 1 : 0)][0] + 0.0015]);
            if (back && kind !== 4) tags.push([x, y + 0.085, z, r + 0.0012, tag]);
          }
          z += r + 0.01;
        }
        if (rnd() < 0.12) z += 0.09;
      }
    }
  const gm = bottleGlass();
  const o = new THREE.Object3D();
  mats6.forEach((list, k) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(turned(BOTTLES[k], LOW ? 8 : 12), gm, list.length);
    list.forEach(([x, y, z, r, c], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, r, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, C(c, 0.75));
    });
    small(group, im);
  });
  for (const [x, y, z, r] of caps)
    b.cyl(
      M.steel,
      x,
      y,
      z,
      r,
      r,
      0.03,
      ['#1a1a1b', '#a3341f', '#b58b3c', '#c9ccd0'][Math.floor(rnd() * 4)],
      10,
    );
  const lm = picture(labels(), { rough: 0.75, light: 0.12 });
  for (const [x, y, z, r, tag] of tags) {
    // the label wraps round the side that faces the room
    const [u, v] = [(tag % 4) / 4, 1 - (Math.floor(tag / 4) + 1) / 4];
    const N = 4;
    for (let i = 0; i < N; i++) {
      const [a0, a1] = [-0.95 + (1.9 * i) / N, -0.95 + (1.9 * (i + 1)) / N];
      const p = (a, h) => [x - Math.cos(a) * r, y + h, z + Math.sin(a) * r];
      b.quad(lm, p(a0, -0.042), p(a1, -0.042), p(a1, 0.042), p(a0, 0.042), null, [
        u + (i / N) * 0.25,
        v,
        u + ((i + 1) / N) * 0.25,
        v + 0.25,
      ]);
    }
  }
  // glasses: upside down on the mat, stacked, and hanging by their feet from a rack
  const gl = { tumbler: [], tall: [], stem: [] };
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 3; j++) gl.tumbler.push([X + 0.35 + j * 0.085, H + 0.045, -2.6 + i * 0.09, 0]);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 2; j++) gl.tumbler.push([X + 0.39 + j * 0.085, H + 0.14, -2.555 + i * 0.09, 0]);
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 2; j++) gl.tall.push([X + 0.4 + j * 0.08, H + 0.045, 2.0 + i * 0.082, 0]);
  const ry = 2.62;
  for (let r = 0; r < 3; r++) {
    const x = X + 0.18 + r * 0.14;
    b.box(M.brass, x - 0.022, ry, -0.4, 0.006, 0.012, 4.2, '#b98a3a');
    b.box(M.brass, x + 0.022, ry, -0.4, 0.006, 0.012, 4.2, '#b98a3a');
    for (let i = 0; i < 26; i++) if (rnd() < 0.82) gl.stem.push([x, ry + 0.012, -2.4 + i * 0.16, PI]);
  }
  for (const z of [-2.4, -0.4, 1.6]) {
    b.box(M.brass, X + 0.32, ry + 0.02, z, 0.42, 0.014, 0.03, '#b98a3a');
    for (const s of [-1, 1])
      b.bar(M.brass, [X + 0.32 + s * 0.19, ry + 0.02, z], [X + 0.32 + s * 0.19, ROOM.h, z], 0.008, '#b98a3a');
  }
  for (const [k, list] of Object.entries(gl)) {
    const im = new THREE.InstancedMesh(turned(GLASS[k], LOW ? 10 : 18), clearGlass(), list.length);
    list.forEach(([x, y, z, flip], i) => {
      o.position.set(x, y, z);
      o.rotation.set(flip, 0, 0);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    });
    im.renderOrder = 3;
    small(group, im);
  }
  // stools
  for (let i = 0; i < 7; i++) {
    const z = z0 + 0.7 + i * 1.2;
    stool(b, X - 0.5, z);
    SOLID.rounds.push([X - 0.5, z, 0.2]);
    SPOTS.push({ x: X - 0.5, z, ry: PI / 2, kind: 'stool' });
  }
  // pendant lamps
  for (let i = 0; i < 5; i++) pendant(b, G, X + 0.25, 2.25, z0 + 0.95 + i * 1.7);
  // the chalkboard, the sign over it all
  const chalk = canvas(512, 768, (g, W, HH) => {
    g.fillStyle = '#1b1d1c';
    g.fillRect(0, 0, W, HH);
    const r = seeded(9);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.03})`;
      g.beginPath();
      g.ellipse(r() * W, r() * HH, 40 + r() * 120, 10 + r() * 30, r() * 3, 0, 7);
      g.fill();
    }
    g.fillStyle = '#f1ede2';
    g.textAlign = 'center';
    g.font = `84px ${FACE.tag}`;
    g.fillText('Tonight', W / 2, 96);
    g.strokeStyle = '#e8573a';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(110, 122);
    g.quadraticCurveTo(W / 2, 138, 402, 118);
    g.stroke();
    g.font = `600 38px ${FACE.body}`;
    [
      ['MASALA COLA', '4'],
      ['808 LIMEADE', '5'],
      ['MANGO SCRATCH', '6'],
      ['BOOM BAP CHAI', '3'],
      ['LOW END LEMON', '5'],
      ['ICE WATER', 'FREE'],
    ].forEach(([n, p], i) => {
      const y = 200 + i * 74;
      g.fillStyle = i === 5 ? '#8fd0b4' : '#f1ede2';
      g.textAlign = 'left';
      g.fillText(n, 50, y);
      g.textAlign = 'right';
      g.fillText(p, 462, y);
      g.fillStyle = 'rgba(241,237,226,.4)';
      for (let x = 60 + g.measureText(n).width; x < 440 - g.measureText(p).width; x += 13)
        g.fillRect(x, y - 4, 4, 4);
    });
    g.textAlign = 'center';
    g.fillStyle = '#e8b04a';
    g.font = `44px ${FACE.tag}`;
    g.fillText('dance first, pay later', W / 2, 690);
  });
  b.at(B - 0.02, 1.95, 4.95, -PI / 2);
  b.box(M.wood, 0, 0, 0.012, 0.86, 1.24, 0.03, '#4a2a1a');
  b.quad(
    picture(chalk, { rough: 0.95, light: 0.1 }),
    [-0.38, -0.57, 0.03],
    [0.38, -0.57, 0.03],
    [0.38, 0.57, 0.03],
    [-0.38, 0.57, 0.03],
  );
  b.pop();
  neonText(b, G.neonRed, 'FEEL THE BASS', B - 0.36, 3.34, zc, 0.36, { ry: -PI / 2, hold: 0.1 });
}
function taps(b, G, x, y, z) {
  b.at(x, y, z);
  b.geo(M.chrome, round(0.12, 0.34, 0.1, 0.03), '#c9ccd0', 0, 0.17, -0.22);
  b.geo(M.chrome, round(0.12, 0.34, 0.1, 0.03), '#c9ccd0', 0, 0.17, 0.22);
  b.geo(M.chrome, round(0.13, 0.12, 0.62, 0.04), '#d6d8db', 0, 0.38, 0);
  const cols = ['#b0301f', '#1f5a46', '#d8cdb4', '#1b1b1c'];
  cols.forEach((c, i) => {
    const zz = -0.225 + i * 0.15;
    b.geo(
      M.chrome,
      pipe(
        [
          [0.05, 0.38, zz],
          [0.11, 0.38, zz],
          [0.13, 0.35, zz],
          [0.13, 0.29, zz],
        ],
        0.011,
        10,
        8,
      ),
      '#d6d8db',
    );
    b.cyl(M.chrome, 0.1, 0.42, zz, 0.012, 0.01, 0.05, '#d6d8db', 10);
    b.geo(M.gloss, round(0.03, 0.17, 0.05, 0.014), c, 0.1, 0.53, zz);
    b.box(M.brass, 0.1, 0.45, zz, 0.034, 0.014, 0.054, '#c08a3a');
    b.cyl(G.warm, -0.068, 0.38, zz, 0.02, 0.02, 0.004, null, 14, 0, PI / 2);
  });
  b.geo(M.steel, round(0.2, 0.014, 0.66, 0.006), '#8b8e92', 0.13, 0.006, 0);
  for (let i = 0; i < 15; i++)
    b.box(M.blackMetal, 0.13, 0.0145, -0.29 + i * 0.041, 0.16, 0.002, 0.012, '#111111');
  b.pop();
}
function till(b, G, x, y, z) {
  b.at(x, y, z, PI / 2);
  b.geo(M.blackMetal, round(0.36, 0.09, 0.36, 0.012), '#1b1b1d', 0, 0.045, 0);
  b.geo(M.steel, round(0.1, 0.014, 0.02, 0.004), '#7f8286', 0, 0.05, 0.182);
  b.cyl(M.blackMetal, 0, 0.13, -0.05, 0.02, 0.02, 0.1, '#1b1b1d', 12);
  b.at(0, 0.27, -0.02, 0, -0.3);
  b.geo(M.gloss, round(0.34, 0.24, 0.024, 0.012), '#161618');
  b.quad(
    G.pos,
    [-0.155, -0.105, 0.0135],
    [0.155, -0.105, 0.0135],
    [0.155, 0.105, 0.0135],
    [-0.155, 0.105, 0.0135],
  );
  b.pop().pop();
}
function stool(b, x, z) {
  under(b, x, z, 0.3, 0.3);
  b.at(x, 0, z);
  b.geo(
    M.blackMetal,
    turned(
      [
        [0, 0.022],
        [0.06, 0.03],
        [0.17, 0.018],
        [0.2, 0.006],
        [0.2, 0],
        [0, 0],
      ],
      26,
    ),
    '#1c1b1b',
  );
  b.cyl(M.chrome, 0, 0.36, 0, 0.026, 0.024, 0.68, '#b9bcc0', 14);
  b.geo(M.chrome, ring(0.15, 0.011, 28), '#b9bcc0', 0, 0.28, 0, 0, PI / 2);
  for (let i = 0; i < 3; i++)
    b.bar(
      M.chrome,
      [0, 0.28, 0],
      [Math.cos(i * 2.094) * 0.15, 0.28, Math.sin(i * 2.094) * 0.15],
      0.007,
      '#b9bcc0',
    );
  b.geo(
    M.chrome,
    turned(
      [
        [0, 0.69],
        [0.17, 0.69],
        [0.185, 0.7],
        [0.185, 0.725],
        [0.17, 0.73],
      ],
      28,
    ),
    '#b9bcc0',
  );
  b.geo(
    M.leather,
    turned(
      [
        [0.178, 0.722],
        [0.192, 0.74],
        [0.19, 0.775],
        [0.165, 0.797],
        [0.09, 0.803],
        [0, 0.797],
      ],
      28,
    ),
    '#7a2018',
  );
  b.cyl(M.leather, 0, 0.8, 0, 0.012, 0.01, 0.008, '#5a1610', 10);
  b.pop();
}
function pendant(b, G, x, y, z) {
  b.bar(M.rubber, [x, y + 0.2, z], [x, ROOM.h, z], 0.0045, '#0c0c0c');
  b.geo(M.brass, turned([[0.02, 0.2], [0.03, 0.18], [0.032, 0.13], [0.06, 0.12], [0.16, 0.02], [0.175, -0.012], [0.171, -0.012], [0.155, 0.018], [0.056, 0.112]], 28), '#a8752c', x, y, z); // prettier-ignore
  b.geo(
    G.bulb,
    turned(
      [
        [0, -0.03],
        [0.024, -0.02],
        [0.033, 0.01],
        [0.024, 0.05],
        [0.014, 0.08],
      ],
      14,
    ),
    null,
    x,
    y,
    z,
  );
}

/* ================================ sofas ================================ */
function sofa(b, z) {
  const X = ROOM.x0;
  under(b, X + 0.6, z, 1.0, 2.7);
  const red = '#8c2a1e';
  b.at(X + 0.08, 0, z);
  b.box(M.wood, 0.45, 0.09, 0, 0.8, 0.12, 2.55, '#1c100b');
  // seat cushions and a deep buttoned back
  for (let i = 0; i < 3; i++) {
    b.geo(M.leather, round(0.74, 0.2, 0.82, 0.055, 4), red, 0.52, 0.34, -0.84 + i * 0.84);
    b.geo(M.leather, round(0.74, 0.025, 0.8, 0.012, 2), '#53160f', 0.53, 0.238, -0.84 + i * 0.84);
  }
  const N = 9;
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < N - (r % 2); i++) {
      const zz = -1.26 + (i + 0.5 + (r % 2) * 0.5) * (2.52 / N);
      const y = 0.56 + r * 0.17;
      b.ball(M.leather, 0.12 - r * 0.012, y, zz, [0.075, 0.112, 0.155], red, 14);
      if (r) b.ball(M.leather, 0.185 - r * 0.012, y - 0.088, zz + 0.14, 0.012, '#3f0f0a', 8);
    }
  b.box(M.leather, 0.04, 0.68, 0, 0.12, 0.62, 2.56, '#4a130d');
  b.geo(M.leather, round(0.2, 0.12, 2.62, 0.05, 4), red, 0.09, 1.03, 0);
  for (const s of [-1, 1]) {
    b.geo(M.leather, round(0.82, 0.46, 0.17, 0.06, 4), red, 0.47, 0.42, s * 1.33);
    b.cyl(M.leather, 0.48, 0.64, s * 1.33, 0.095, 0.095, 0.8, red, 18, 0, PI / 2);
    b.cyl(M.brass, 0.885, 0.64, s * 1.33, 0.05, 0.05, 0.008, '#a8752c', 18, 0, PI / 2);
  }
  b.pop();
  for (const dz of [-0.75, 0.05, 0.85]) SPOTS.push({ x: X + 0.72, z: z + dz, ry: PI / 2, kind: 'sofa' });
}
function table(b, G, x, z, group) {
  under(b, x, z, 0.4, 0.4);
  b.geo(
    M.blackMetal,
    turned(
      [
        [0, 0.03],
        [0.05, 0.035],
        [0.2, 0.02],
        [0.24, 0.006],
        [0.24, 0],
        [0, 0],
      ],
      26,
    ),
    '#1a1919',
    x,
    0,
    z,
  );
  b.cyl(M.blackMetal, x, 0.25, z, 0.03, 0.026, 0.46, '#1f1e1e', 14);
  b.geo(
    M.bar,
    turned(
      [
        [0, 0.5],
        [0.33, 0.5],
        [0.345, 0.488],
        [0.345, 0.47],
        [0.33, 0.462],
        [0, 0.462],
      ],
      36,
    ),
    '#5a3320',
    x,
    0,
    z,
  );
  b.geo(M.brass, ring(0.345, 0.007, 36), '#a8752c', x, 0.479, z, 0, PI / 2);
  // a candle in red glass, drinks, a phone someone left
  b.geo(
    G.candle,
    turned(
      [
        [0, 0.004],
        [0.026, 0.004],
        [0.036, 0.03],
        [0.032, 0.07],
        [0.028, 0.072],
      ],
      16,
    ),
    null,
    x + 0.06,
    0.5,
    z - 0.05,
  );
  const o = new THREE.Object3D();
  const im = new THREE.InstancedMesh(turned(GLASS.tall, 14), clearGlass(), 2);
  [
    [-0.12, 0.12, '#c2402a'],
    [-0.16, -0.12, '#d08a1c'],
  ].forEach(([dx, dz, c], i) => {
    o.position.set(x + dx, 0.5, z + dz);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
    b.cyl(M.gloss, x + dx, 0.5 + 0.055, z + dz, 0.0265, 0.031, 0.09, c, 14);
    b.bar(M.paint, [x + dx + 0.01, 0.51, z + dz], [x + dx - 0.025, 0.7, z + dz + 0.012], 0.0028, '#e9e4d8');
    b.at(x + dx + 0.034, 0.645, z + dz, 0.4, PI / 2);
    b.cyl(M.gloss, 0, 0, 0, 0.022, 0.022, 0.005, '#8fae2a', 14);
    b.pop();
  });
  im.renderOrder = 3;
  group.add(im);
  b.at(x + 0.15, 0.504, z + 0.14, 0.7);
  b.geo(M.gloss, round(0.072, 0.008, 0.148, 0.004), '#111113');
  b.pop();
  SOLID.rounds.push([x, z, 0.34]);
}

/* ================================ the walls ================================ */
/** The big piece on the brick by the sofas. */
function mural() {
  return canvas(2048, 640, (g, W, H) => {
    const r = seeded(77);
    g.clearRect(0, 0, W, H);
    const spray = (x, y, s, c, n = 260) => {
      g.fillStyle = c;
      for (let i = 0; i < n; i++) {
        const a = r() * 7;
        const d = s * Math.sqrt(-Math.log(1 - r() * 0.98)) * 0.5;
        g.globalAlpha = 0.1 + 0.25 * r();
        g.beginPath();
        g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 1 + r() * 3.4, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    // clouds of colour behind the letters
    for (const [x, y, s, c] of [
      [300, 330, 260, '#e8573a'],
      [640, 250, 250, '#f1a33c'],
      [980, 380, 280, '#c9282f'],
      [1330, 270, 260, '#1fae92'],
      [1700, 350, 270, '#e8573a'],
      [1050, 180, 200, '#1fae92'],
      [500, 440, 200, '#c9282f'],
    ]) {
      const f = g.createRadialGradient(x, y, 10, x, y, s);
      f.addColorStop(0, c);
      f.addColorStop(0.5, `${c}a0`);
      f.addColorStop(1, `${c}00`);
      g.fillStyle = f;
      g.fillRect(x - s, y - s, s * 2, s * 2);
      spray(x, y, s * 1.3, c, 420);
    }
    // the letters: a deep block shadow, a black outline, a fill that fades, shine and a white halo
    const word = 'CYPHER';
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    const X = [250, 560, 860, 1160, 1450, 1755];
    const each = (fn) =>
      [...word].forEach((c, i) => {
        g.save();
        g.translate(X[i], H / 2 + (i % 2 ? 22 : -18));
        g.rotate([-0.09, 0.05, -0.04, 0.06, -0.05, 0.08][i]);
        g.transform(1, 0, -0.14, 1, 0, 0);
        g.font = `${[430, 410, 420, 420, 410, 440][i]}px ${FACE.block}`;
        g.scale(1.42, 1);
        fn(c, i);
        g.restore();
      });
    each((c) => {
      g.strokeStyle = '#f6eee0';
      g.lineWidth = 58;
      g.strokeText(c, 10, 12);
    });
    each((c) => {
      g.fillStyle = '#16100f';
      g.strokeStyle = '#16100f';
      g.lineWidth = 34;
      for (let k = 26; k >= 0; k -= 2) g.strokeText(c, k * 0.8, k);
    });
    each((c, i) => {
      const f = g.createLinearGradient(0, -190, 0, 190);
      const P = [
        ['#ffd27a', '#f0702e', '#b81f2b'],
        ['#ffe9c4', '#f1a33c', '#e0452c'],
        ['#ff9a62', '#dd3130', '#7c1322'],
        ['#c9f5df', '#2bbd9c', '#0d5f56'],
        ['#ffd27a', '#ee6a2d', '#b81f2b'],
        ['#ffe9c4', '#f1a33c', '#d23a2a'],
      ][i];
      f.addColorStop(0.1, P[0]);
      f.addColorStop(0.5, P[1]);
      f.addColorStop(0.92, P[2]);
      g.fillStyle = f;
      g.fillText(c, 0, 0);
      g.strokeStyle = 'rgba(255,250,240,.92)';
      g.lineWidth = 5;
      g.save();
      g.beginPath();
      g.rect(-200, -200, 400, 170);
      g.clip();
      g.strokeText(c, -5, -5);
      g.restore();
      g.strokeStyle = '#16100f';
      g.lineWidth = 9;
      g.strokeText(c, 0, 0);
    });
    // stars of light, arrows, a crown, drips and the names of those who did it
    g.fillStyle = '#fffaf0';
    for (const [x, y, s] of [
      [180, 150, 34],
      [700, 130, 26],
      [1210, 145, 30],
      [1880, 170, 36],
      [1010, 470, 20],
    ]) {
      g.beginPath();
      for (let k = 0; k < 8; k++)
        g.lineTo(
          x + Math.sin((k * PI) / 4) * (k % 2 ? s * 0.16 : s),
          y - Math.cos((k * PI) / 4) * (k % 2 ? s * 0.16 : s),
        );
      g.fill();
    }
    g.lineWidth = 11;
    g.strokeStyle = '#f1a33c';
    g.lineJoin = 'miter';
    g.beginPath();
    for (const [x, y] of [
      [890, 92],
      [872, 30],
      [912, 58],
      [940, 14],
      [968, 58],
      [1008, 30],
      [990, 92],
    ])
      g.lineTo(x, y);
    g.closePath();
    g.stroke();
    for (let i = 0; i < 46; i++) {
      const [x, y, l] = [90 + r() * 1870, 470 + r() * 90, 20 + r() ** 2 * 110];
      g.strokeStyle = ['#16100f', '#c9282f', '#1fae92', '#e8573a', '#f6eee0'][Math.floor(r() * 5)];
      g.lineWidth = 2.5 + r() * 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, Math.min(H - 6, y + l));
      g.stroke();
    }
    g.font = `62px ${FACE.tag}`;
    g.fillStyle = '#f6eee0';
    g.textAlign = 'left';
    g.fillText('all city krew', 1500, 588);
    g.fillStyle = '#16100f';
    g.fillText('one love', 120, 592);
    // the brick shows through where it has flaked
    wear(g, W, H, 900, r);
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = 0.3;
    for (let y = 0; y < H; y += 21) g.fillRect(0, y, W, 2);
  });
}
/** Gig posters, eight on a sheet. */
export function posters() {
  return canvas(1024, 1024, (g) => {
    const P = [
      ['BREAK', 'NIGHT', 'VOL. 7', '#c9302a', '#f3e6cf', '#17110f'],
      ['BEAT', 'BATTLE', '16 PRODUCERS · 1 CROWN', '#f0b04a', '#17110f', '#c9302a'],
      ['ALL', 'STYLES', '2 v 2', '#17110f', '#f3e6cf', '#1fae92'],
      ['OPEN', 'DECKS', 'BRING YOUR OWN WAX', '#1b7a69', '#f3e6cf', '#f0b04a'],
      ['DESI', 'BASS', 'TABLA x 808', '#e8692c', '#17110f', '#fff3da'],
      ['LADIES', 'FIRST', 'B-GIRL JAM', '#8f1a2a', '#f7d9b0', '#f7d9b0'],
      ['SLOW', 'JAMZ', 'SUNDAYS', '#f3e6cf', '#8f1a2a', '#17110f'],
      ['KIDS', 'CYPHER', 'SAT 2 PM', '#2a2523', '#f0b04a', '#e8692c'],
    ];
    const r = seeded(3);
    P.forEach(([a, b2, c, bg, ink, hot], i) => {
      const [w, h] = [256, 512];
      g.save();
      g.translate((i % 4) * w, Math.floor(i / 4) * h);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      // a halftone sun, a record or a pair of speakers
      g.fillStyle = hot;
      if (i % 3 === 0) {
        for (let y = 0; y < 26; y++)
          for (let x = 0; x < 26; x++) {
            const [px, py] = [x * 10 + (y % 2) * 5, 190 + y * 10];
            const d = Math.hypot(px - 128, py - 310) / 122;
            if (d < 1) {
              g.beginPath();
              g.arc(px, py, 5.6 * (1 - d * 0.75), 0, 7);
              g.fill();
            }
          }
      } else if (i % 3 === 1) {
        for (let q = 108; q > 6; q -= 9) {
          g.fillStyle = g.fillStyle === hot ? bg : hot;
          g.beginPath();
          g.arc(128, 318, q, 0, 7);
          g.fill();
          g.fillStyle = (q / 9) % 2 < 1 ? hot : bg;
        }
        g.fillStyle = ink;
        g.beginPath();
        g.arc(128, 318, 22, 0, 7);
        g.fill();
      } else {
        for (const y of [252, 368]) {
          g.strokeStyle = hot;
          g.lineWidth = 9;
          g.beginPath();
          g.arc(128, y, 50, 0, 7);
          g.stroke();
          g.beginPath();
          g.arc(128, y, 18, 0, 7);
          g.fill();
        }
        g.strokeRect(62, 186, 132, 248);
      }
      g.fillStyle = ink;
      g.textAlign = 'center';
      const fit = (t, y, max) => {
        let s = max;
        do g.font = `${s}px ${FACE.block}`;
        while (g.measureText(t).width > 224 && --s > 14);
        g.fillText(t, 128, y);
      };
      fit(a, 92, 96);
      fit(b2, 182, 96);
      g.font = `600 25px ${FACE.body}`;
      g.fillText(c, 128, 462);
      g.font = `600 17px ${FACE.body}`;
      g.fillText('CYPHER CLUB · DOORS 10 PM', 128, 490);
      // creases and grime
      g.globalAlpha = 0.09;
      g.fillStyle = '#000';
      for (let k = 0; k < 40; k++) g.fillRect(r() * w, r() * h, r() * 40, r() * 3);
      g.globalAlpha = 0.13;
      g.fillRect(127, 0, 2, h);
      g.fillRect(0, 255, w, 2);
      g.restore();
    });
  });
}
export function poster(b, m, i, x, y, z, ry, s = 1, tilt = 0) {
  const [u, v] = [(i % 4) / 4, i < 4 ? 0.5 : 0];
  b.at(x, y, z, ry, 0, tilt, s);
  b.quad(m, [-0.25, -0.5, 0.012], [0.25, -0.5, 0.012], [0.25, 0.5, 0.012], [-0.25, 0.5, 0.012], null, [
    u,
    v,
    u + 0.25,
    v + 0.5,
  ]);
  for (const [a, c] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    b.box(M.matte, a * 0.235, c * 0.485, 0.0135, 0.06, 0.028, 0.001, '#cfc3a4');
  b.pop();
}
/** A framed record: mat, disc, brass plate, glass over it. */
function goldDisc(b, x, y, z, ry, metal) {
  behind(b, x, y, z, 0.5, 0.6, ry);
  b.at(x, y, z, ry);
  b.geo(M.wood, round(0.5, 0.6, 0.03, 0.008), '#1a100b', 0, 0, 0.018);
  b.box(M.matte, 0, 0, 0.034, 0.44, 0.54, 0.002, '#1f1b1a');
  const c = metal === 'gold' ? '#d9a13a' : '#c3c8cd';
  b.at(0, 0.055, 0.037, 0, PI / 2);
  for (let r = 0.15; r > 0.055; r -= 0.0085)
    b.geo(
      M.brass,
      turned(
        [
          [r - 0.006, 0.0012],
          [r - 0.002, 0.0024],
          [r, 0],
        ],
        36,
      ),
      c,
    );
  b.geo(
    M.paint,
    turned(
      [
        [0, 0.002],
        [0.05, 0.002],
        [0.052, 0],
      ],
      28,
    ),
    '#a3281c',
  );
  b.pop();
  b.geo(M.brass, round(0.16, 0.05, 0.004, 0.004), c, 0, -0.19, 0.036);
  b.pop();
}

/* A boombox, all its knobs on. w about 0.62. */
function boombox(b, G, x, y, z, ry, body, trim, s = 1) {
  b.at(x, y, z, ry, 0, 0, s);
  b.geo(M.paint, round(0.62, 0.33, 0.15, 0.022), body, 0, 0.175, 0);
  b.geo(M.steel, round(0.6, 0.31, 0.02, 0.016), trim, 0, 0.175, 0.07);
  for (const q of [-1, 1]) {
    const cx = q * 0.195;
    b.geo(M.chrome, ring(0.098, 0.008, 30), '#c9ccd0', cx, 0.14, 0.082);
    cone(b, cx, 0.14, 0.084, 0.092, '#19191a');
    b.geo(M.chrome, ring(0.026, 0.004, 18), '#c9ccd0', cx, 0.27, 0.082);
    cone(b, cx, 0.27, 0.083, 0.024, '#202022');
  }
  // cassette door with a tape in it
  b.geo(M.gloss, round(0.15, 0.1, 0.012, 0.006), '#111113', 0, 0.13, 0.083);
  b.geo(M.paint, round(0.102, 0.06, 0.004, 0.004), '#ddd2ba', 0, 0.132, 0.09);
  for (const q of [-1, 1]) b.cyl(M.matte, q * 0.021, 0.13, 0.093, 0.009, 0.009, 0.003, '#1a1a1b', 12, PI / 2);
  b.box(M.paint, 0, 0.152, 0.0925, 0.09, 0.012, 0.001, '#b8321f');
  // tuner, meters, knobs, piano keys
  b.box(M.gloss, 0, 0.262, 0.0815, 0.2, 0.045, 0.004, '#0c0c0d');
  b.box(G.amber, 0, 0.262, 0.0842, 0.18, 0.004, 0.001, null);
  for (let i = 0; i < 13; i++)
    b.box(M.paint, -0.085 + i * 0.0142, 0.275, 0.0842, 0.0016, 0.008, 0.001, '#d9d4c6');
  b.box(G.red, 0.03, 0.262, 0.0848, 0.002, 0.034, 0.001, null);
  for (let i = 0; i < 6; i++)
    b.geo(M.chrome, round(0.024, 0.016, 0.018, 0.003), '#b9bcc0', -0.0675 + i * 0.027, 0.052, 0.084);
  for (let i = 0; i < 4; i++)
    b.cyl(M.chrome, -0.22 + i * 0.05, 0.349, 0.03, 0.013, 0.011, 0.018, '#b9bcc0', 16);
  for (let i = 0; i < 3; i++)
    b.geo(M.chrome, round(0.03, 0.01, 0.02, 0.003), '#8b8e92', 0.06 + i * 0.045, 0.344, 0.03);
  // handle and aerial
  b.geo(M.chrome, pipe([[-0.27, 0.32, -0.02], [-0.27, 0.41, -0.02], [-0.22, 0.435, -0.02], [0.22, 0.435, -0.02], [0.27, 0.41, -0.02], [0.27, 0.32, -0.02]], 0.0085, 30, 8), '#a9acb0'); // prettier-ignore
  b.bar(M.chrome, [0.24, 0.34, -0.06], [0.34, 0.72, -0.08], 0.0022, '#d6d8db');
  b.ball(M.chrome, 0.34, 0.72, -0.08, 0.005, '#d6d8db', 8);
  b.pop();
}
function boomboxWall(b, G) {
  const z = ROOM.z1;
  const cols = [
    ['#1c1c1e', '#a9acb0'],
    ['#9c2417', '#c9ccd0'],
    ['#b9bcc0', '#1c1c1e'],
    ['#1c1c1e', '#c08a3a'],
    ['#1d5a4b', '#b9bcc0'],
    ['#d8c49a', '#3a3532'],
    ['#b9bcc0', '#d6d8db'],
    ['#2a2a2c', '#8b8e92'],
    ['#c9622a', '#c9ccd0'],
  ];
  under(b, 6.15, z - 0.2, 3.3, 0.45);
  for (let r = 0; r < 4; r++) {
    const y = 0.32 + r * 0.72;
    b.geo(M.woodRaw, round(3.4, 0.045, 0.42, 0.008), '#5a3b28', 6.15, y - 0.024, z - 0.23);
    b.box(G.warm, 6.15, y - 0.05, z - 0.03, 3.2, 0.012, 0.012, null);
    for (let i = 0; i < 4; i++) {
      const [body, trim] = cols[(r * 4 + i * 5 + r) % cols.length];
      const x = 4.95 + i * 0.81 + (rnd() - 0.5) * 0.06;
      boombox(b, G, x, y, z - 0.22, PI + (rnd() - 0.5) * 0.16, body, trim, 1.06);
    }
  }
  for (const x of [4.45, 7.85])
    for (const zz of [0.04, 0.42]) b.box(M.blackMetal, x, 1.45, z - zz, 0.03, 2.9, 0.03, '#19191a');
  neonText(b, G.neonTeal, 'TURN IT UP', 6.15, 3.42, z - 0.1, 0.34, { ry: PI });
}
/** The dressing round the door: curtain, exit lamp, coats, a till for tickets. */
function entrance(b, G) {
  const z = ROOM.z1;
  // velvet curtains drawn to each side
  for (const s of [-1, 1]) {
    const folds = 9;
    const pts = Array.from({ length: folds * 4 + 1 }, (_, i) => {
      const u = i / (folds * 4);
      return [s * (DOOR.w / 2 + 0.02 + u * 0.55), z - 0.16 - 0.05 * Math.sin(u * folds * PI * 2)];
    });
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, c] = s > 0 ? [pts[i + 1], pts[i]] : [pts[i], pts[i + 1]];
      const k = 0.75 + 0.35 * Math.sin((i / 4) * PI * 2);
      const col = `#${new THREE.Color(0.3 * k, 0.035 * k, 0.03 * k).getHexString()}`;
      b.quad(M.fabric, [a[0], 0.03, a[1]], [c[0], 0.03, c[1]], [c[0], 2.62, c[1]], [a[0], 2.62, a[1]], col);
      b.quad(M.fabric, [c[0], 0.03, c[1]], [a[0], 0.03, a[1]], [a[0], 2.62, a[1]], [c[0], 2.62, c[1]], col);
    }
  }
  b.bar(M.brass, [-1.6, 2.64, z - 0.16], [1.6, 2.64, z - 0.16], 0.02, '#a8752c', 10);
  for (const s of [-1, 1]) b.ball(M.brass, s * 1.62, 2.64, z - 0.16, 0.04, '#a8752c', 12);
  // exit sign
  const ex = canvas(256, 96, (g) => {
    g.fillStyle = '#0a5f38';
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#eafff2';
    g.font = `70px ${FACE.block}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('EXIT', 128, 52);
  });
  b.at(0, 2.98, z - 0.05, PI);
  b.geo(M.paint, round(0.5, 0.2, 0.07, 0.012), '#1a1a1b');
  b.quad(
    picture(ex, { light: 2.2 }),
    [-0.23, -0.086, 0.037],
    [0.23, -0.086, 0.037],
    [0.23, 0.086, 0.037],
    [-0.23, 0.086, 0.037],
  );
  b.pop();
  // coat rail with coats, left of the door
  const X = -6.5;
  under(b, X, z - 0.4, 1.7, 0.5);
  for (const s of [-1, 1]) {
    b.bar(M.steel, [X + s * 0.82, 0.03, z - 0.62], [X + s * 0.82, 0.03, z - 0.2], 0.016, '#8b8e92', 8);
    b.bar(M.steel, [X + s * 0.82, 0.03, z - 0.41], [X + s * 0.82, 1.68, z - 0.41], 0.016, '#8b8e92', 10);
  }
  b.bar(M.steel, [X - 0.82, 1.68, z - 0.41], [X + 0.82, 1.68, z - 0.41], 0.016, '#8b8e92', 10);
  const coats = [
    '#1f2a22',
    '#3a1512',
    '#26282c',
    '#5a4632',
    '#141416',
    '#7a2a1c',
    '#4a4d52',
    '#22303a',
    '#8a7452',
    '#1a1716',
  ];
  coats.forEach((c, i) => {
    const x = X - 0.7 + i * 0.155;
    b.geo(M.steel, ring(0.022, 0.0025, 12, PI * 1.4), '#b9bcc0', x, 1.7, z - 0.41, PI / 2);
    b.at(x, 1.6, z - 0.41, (rnd() - 0.5) * 0.24);
    const len = 0.72 + rnd() * 0.35;
    b.geo(M.fabric, turned([[0.012, 0.05], [0.1, 0.01], [0.17, -0.07], [0.16, -0.35], [0.185, -len], [0.15, -len + 0.02]], 14), c, 0, 0, 0, 0, 0, 0, V(0.36, 1, 1.15)); // prettier-ignore
    for (const s of [-1, 1]) b.geo(M.fabric, turned([[0, 0], [0.055, -0.02], [0.062, -0.3], [0.05, -0.56], [0, -0.57]], 10), c, 0.02, -0.06, s * 0.2, 0, s * -0.12, 0, V(0.7, 1, 1)); // prettier-ignore
    b.pop();
  });
  // a cigarette-machine sized token machine beside the door
  b.at(2.57, 0, z - 0.38, PI);
  under(b, 0, 0, 0.8, 0.6);
  b.geo(M.paint, round(0.78, 1.72, 0.55, 0.04), '#8f2418', 0, 0.9, 0);
  b.geo(M.chrome, round(0.7, 0.62, 0.03, 0.02), '#b9bcc0', 0, 1.28, 0.27);
  b.quad(G.jukebox, [-0.32, 1.0, 0.288], [0.32, 1.0, 0.288], [0.32, 1.56, 0.288], [-0.32, 1.56, 0.288]);
  for (let i = 0; i < 6; i++) {
    b.geo(M.gloss, round(0.07, 0.04, 0.03, 0.01), '#f0e6d0', -0.25 + i * 0.1, 0.88, 0.28);
    b.box(G.amber, -0.25 + i * 0.1, 0.84, 0.278, 0.05, 0.006, 0.004, null);
  }
  b.geo(M.blackMetal, round(0.5, 0.18, 0.04, 0.015), '#131314', 0, 0.42, 0.27);
  for (let i = 0; i < 9; i++) b.box(M.chrome, 0, 0.62 + i * 0.018, 0.279, 0.62, 0.006, 0.006, '#c9ccd0');
  b.pop();
}
function wallThings(b, G, group) {
  const X = ROOM.x0;
  // the mural
  const t = mural();
  const m = new THREE.MeshStandardMaterial({
    map: t,
    transparent: true,
    roughness: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const big = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.8), REAL.patch(m));
  big.position.set(X + 0.02, 2.62, 0);
  big.rotation.y = PI / 2;
  group.add(big);
  // picture lights over it
  for (const z of [-3, 0, 3]) {
    b.geo(
      M.brass,
      pipe(
        [
          [X, 4.16, z],
          [X + 0.2, 4.3, z],
          [X + 0.42, 4.26, z],
        ],
        0.012,
        12,
        7,
      ),
      '#a8752c',
    );
    b.cyl(M.brass, X + 0.44, 4.22, z, 0.05, 0.05, 0.7, '#a8752c', 14, PI / 2);
    b.cyl(G.warm, X + 0.43, 4.19, z, 0.034, 0.034, 0.62, null, 10, PI / 2);
  }
  // gold and platinum discs by the stage, posters by the door
  [
    [X + 0.01, 1.75, -6.3, PI / 2, 'gold'],
    [X + 0.01, 1.75, -7.0, PI / 2, 'silver'],
    [X + 0.01, 1.75, -7.7, PI / 2, 'gold'],
    [X + 0.01, 2.5, -6.65, PI / 2, 'silver'],
    [X + 0.01, 2.5, -7.35, PI / 2, 'gold'],
  ].forEach((q) => goldDisc(b, ...q));
  const P = picture(posters(), { rough: 0.85, light: 0.05 });
  group.userData.posters = P;
  [
    [0, X, 1.75, 6.1, PI / 2, 1.05, 0.02],
    [2, X, 1.72, 6.7, PI / 2, 1.05, -0.03],
    [4, X, 1.78, 7.3, PI / 2, 1.05, 0.01],
    [1, -4.7, 1.8, ROOM.z1, PI, 1.1, 0.02],
    [5, -4.05, 1.78, ROOM.z1, PI, 1.1, -0.02],
    [3, -3.4, 1.82, ROOM.z1, PI, 1.1, 0.015],
    [6, -2.75, 1.77, ROOM.z1, PI, 1.1, -0.01],
    [7, 9.0, 1.8, ROOM.z1, PI, 1.1, 0.02],
  ].forEach(([i, x, y, z, ry, s, tilt]) => poster(b, P, i, x, y, z, ry, s, tilt));
  // neon over the coats: a crown and a microphone
  b.at(-6.5, 2.5, ROOM.z1 - 0.1, PI);
  strokes(b, G.neonAmber, ['l0,0 -.1,.62 .22,.34 .45,.8 .68,.34 1,.62 .9,0 0,0'], 0.72, 0.014, -0.32, 0.06);
  b.pop();
  // sockets, a fire bell, an extinguisher, a "wet floor" sign folded by the wall
  b.geo(
    M.paint,
    turned(
      [
        [0, 0.06],
        [0.09, 0.05],
        [0.12, 0.01],
        [0.12, 0],
        [0, 0],
      ],
      24,
    ),
    '#a3261a',
    X + 0.01,
    2.6,
    5.9,
    0,
    0,
    -PI / 2,
  );
  b.at(-8.0, 0, ROOM.z1 - 0.14);
  b.geo(
    M.gloss,
    turned(
      [
        [0, 0.12],
        [0.075, 0.12],
        [0.082, 0.14],
        [0.082, 0.5],
        [0.05, 0.56],
        [0.026, 0.58],
        [0.026, 0.62],
        [0, 0.62],
      ],
      22,
    ),
    '#b3281a',
  );
  b.geo(
    M.rubber,
    pipe(
      [
        [0.02, 0.6, 0],
        [0.1, 0.58, 0],
        [0.12, 0.4, 0],
        [0.09, 0.22, 0],
      ],
      0.01,
      14,
      6,
    ),
    '#101010',
  );
  b.geo(M.blackMetal, round(0.09, 0.02, 0.03, 0.006), '#151515', 0.03, 0.64, 0);
  b.box(M.paint, 0, 0.36, -0.084, 0.09, 0.14, 0.002, '#e9e2d2');
  b.pop();
}

/* ================================ overhead ================================ */
export const TRUSS = { x: 4.2, z0: -4.3, z1: 3.7, y: 4.08 };
function truss(b, G) {
  const { x, z0, z1, y } = TRUSS;
  const s = 0.13;
  const run = (a, c) => {
    // four chords with lacing between them
    const [ax, az] = a;
    const [cx, cz] = c;
    const L = Math.hypot(cx - ax, cz - az);
    b.at((ax + cx) / 2, y, (az + cz) / 2, Math.atan2(cx - ax, cz - az));
    for (const u of [-1, 1])
      for (const v of [-1, 1])
        b.bar(M.steel, [u * s, v * s, -L / 2], [u * s, v * s, L / 2], 0.021, '#4d4f53', 8);
    const n = Math.round(L / 0.42);
    for (let i = 0; i < n; i++) {
      const [p, q] = [-L / 2 + (i * L) / n, -L / 2 + ((i + 1) * L) / n];
      const f = i % 2 ? 1 : -1;
      for (const u of [-1, 1]) {
        b.bar(M.steel, [u * s, -f * s, p], [u * s, f * s, q], 0.009, '#4d4f53', 5);
        b.bar(M.steel, [-f * s, u * s, p], [f * s, u * s, q], 0.009, '#4d4f53', 5);
      }
    }
    b.pop();
  };
  run([-x, z0], [x, z0]);
  run([-x, z1], [x, z1]);
  run([-x, z0], [-x, z1]);
  run([x, z0], [x, z1]);
  for (const u of [-1, 1])
    for (const z of [z0, z1]) {
      b.box(M.blackMetal, u * x, y, z, 0.32, 0.32, 0.32, '#232325');
      b.bar(M.steel, [u * x, y + 0.16, z], [u * x, ROOM.h, z], 0.006, '#8b8e92');
      b.geo(M.steel, ring(0.03, 0.007, 14), '#8b8e92', u * x, y + 0.2, z);
    }
  // par cans along the front and back runs, with barn doors
  for (const z of [z0, z1])
    for (const px of [-3.1, -1.9, 1.9, 3.1]) {
      b.at(px, y - 0.16, z, z < 0 ? 0 : PI, 0.65);
      b.geo(
        M.blackMetal,
        turned(
          [
            [0, 0.17],
            [0.05, 0.17],
            [0.085, 0.1],
            [0.09, -0.06],
            [0.086, -0.06],
            [0.08, 0.09],
          ],
          20,
        ),
        '#161617',
      );
      b.cyl(z < 0 ? G.par : G.par2, 0, 0.02, 0, 0.078, 0.078, 0.006, null, 20);
      for (let k = 0; k < 4; k++) {
        const a = (k * PI) / 2;
        b.at(Math.cos(a) * 0.09, -0.08, Math.sin(a) * 0.09, -a - PI / 2, 0.5);
        b.box(M.blackMetal, 0, -0.03, 0, 0.13, 0.07, 0.003, '#161617');
        b.pop();
      }
      b.pop();
      b.geo(M.blackMetal, ring(0.1, 0.007, 16, PI), '#161617', px, y - 0.15, z);
    }
  // cables looped along it
  for (let i = 0; i < 7; i++) {
    const a = -x + (i * 2 * x) / 7;
    b.geo(
      M.rubber,
      pipe(
        [
          [a, y - 0.14, z0 - 0.1],
          [a + x / 7, y - 0.24 - rnd() * 0.1, z0 - 0.12],
          [a + (2 * x) / 7, y - 0.14, z0 - 0.1],
        ],
        0.009,
        14,
        5,
      ),
      '#0b0b0b',
    );
  }
}
/** Bulbs on a cable, hung in swags over the sofas. */
function festoon(b, G) {
  for (const [xa, z] of [
    [-9.6, -5],
    [-9.6, 1],
  ])
    for (let k = 0; k < 2; k++) {
      const [a, c] = [
        [xa + k * 1.5, 3.95, z],
        [xa + 1.5 + k * 1.5, 3.95, z + 5.6],
      ];
      const pts = Array.from({ length: 9 }, (_, i) => {
        const u = i / 8;
        return [lerp(a[0], c[0], u), 3.95 - 0.55 * 4 * u * (1 - u), lerp(a[2], c[2], u)];
      });
      b.geo(M.rubber, pipe(pts, 0.006, 40, 5), '#0b0b0b');
      for (let i = 1; i < 8; i++) {
        const [x, y, zz] = pts[i];
        b.cyl(M.rubber, x, y - 0.03, zz, 0.014, 0.014, 0.05, '#111111', 10);
        b.geo(
          G.bulb,
          turned(
            [
              [0, -0.03],
              [0.024, -0.02],
              [0.033, 0.01],
              [0.024, 0.05],
              [0.014, 0.08],
            ],
            12,
          ),
          null,
          x,
          y - 0.13,
          zz,
        );
      }
    }
}

/* ================================ all of it ================================ */
/** Many small things in one place: drawn only when that place is in the picture, and never in the floor's reflection. */
function small(group, im) {
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, m);
    box.expandByPoint(v.setFromMatrixPosition(m));
  }
  im.geometry = im.geometry.clone();
  im.geometry.boundingSphere = box.expandByScalar(0.4).getBoundingSphere(new THREE.Sphere());
  group.add(im);
  (group.userData.small ||= []).push(im);
}
/** Cuts big merged pieces into parts of the room, so that what is behind the camera costs nothing. */
function zoned(group) {
  for (const mesh of [...group.children]) {
    const g = mesh.geometry;
    const [ix, p] = [g.index, g.attributes.position];
    if (!ix || ix.count < 6000) continue;
    const zones = new Map();
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i);
      const [x, z] = [p.getX(a), p.getZ(a)];
      const key =
        x < -5
          ? z < 0
            ? 'l0'
            : 'l1'
          : x > 5
            ? z < 0
              ? 'r0'
              : 'r1'
            : z < -4
              ? 'back'
              : z > 4.5
                ? 'front'
                : 'mid';
      let l = zones.get(key);
      if (!l) zones.set(key, (l = { idx: [], box: new THREE.Box3() }));
      for (let k = 0; k < 3; k++) {
        const q = ix.getX(i + k);
        l.idx.push(q);
        l.box.expandByPoint(V(p.getX(q), p.getY(q), p.getZ(q)));
      }
    }
    group.remove(mesh);
    for (const { idx, box } of zones.values()) {
      const part = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(g.attributes)) part.setAttribute(k, a);
      part.setIndex(p.count > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
      part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(part, mesh.material);
      m.castShadow = mesh.castShadow;
      m.receiveShadow = mesh.receiveShadow;
      m.renderOrder = mesh.renderOrder;
      group.add(m);
    }
  }
}

export function buildClub() {
  const group = new THREE.Group();
  const G = {
    led: glow('#ff5a2a', 2.6),
    warm: glow('#ffb066', 2.2),
    shelf: glow('#ffa04a', 3.4),
    bulb: glow('#ffb765', 7),
    red: glow('#ff2a1a', 4),
    amber: glow('#ffa02a', 3),
    green: glow('#3dff7a', 2.4),
    candle: glow('#ff5a26', 2.4),
    par: glow('#ff5a2a', 3),
    par2: glow('#1fc8a8', 3),
    neonRed: glow('#ff2a22', 7),
    neonTeal: glow('#25e0bd', 4.6),
    neonAmber: glow('#ff9a2e', 5),
  };
  const lit = (w, h, draw, k) => {
    const m = new THREE.MeshBasicMaterial({ map: canvas(w, h, draw), fog: false });
    m.color.setScalar(k);
    m.userData.noShadow = true;
    return m;
  };
  G.screen = lit(
    512,
    320,
    (g) => {
      g.fillStyle = '#0b0c0e';
      g.fillRect(0, 0, 512, 320);
      const r = seeded(12);
      [
        ['#ff5a36', 40],
        ['#27d3b0', 120],
      ].forEach(([c, y]) => {
        g.fillStyle = c;
        for (let x = 0; x < 512; x += 3) {
          const h = (0.2 + 0.8 * r()) * (12 + 22 * Math.abs(Math.sin(x * 0.045)));
          g.fillRect(x, y - h, 2, h * 2);
        }
        g.fillStyle = '#fff';
        g.fillRect(255, y - 36, 2, 72);
      });
      g.font = `600 18px ${FACE.body}`;
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i === 1 ? '#3a1712' : i % 2 ? '#141619' : '#101214';
        g.fillRect(0, 176 + i * 24, 512, 23);
        g.fillStyle = i === 1 ? '#ffb9a6' : '#a9aeb4';
        g.fillText(
          [
            'Corner Store',
            'Midnight 808',
            'Cardboard Kings',
            'Gully Sunrise',
            'Sunday Lowrider',
            'Last Train South',
          ][i],
          14,
          193 + i * 24,
        );
        g.fillText(['90', '144', '110', '98', '96', '142'][i], 440, 193 + i * 24);
      }
    },
    1.4,
  );
  G.pos = lit(
    256,
    180,
    (g) => {
      g.fillStyle = '#14161a';
      g.fillRect(0, 0, 256, 180);
      for (let i = 0; i < 12; i++) {
        g.fillStyle = ['#c9432e', '#1f8f78', '#d99a3a', '#3a3f46'][(i * 7) % 4];
        g.fillRect(8 + (i % 4) * 42, 10 + Math.floor(i / 4) * 42, 37, 37);
      }
      g.fillStyle = '#e9ecef';
      g.fillRect(182, 10, 66, 122);
      g.fillStyle = '#2faa72';
      g.fillRect(8, 140, 240, 30);
    },
    1.1,
  );
  G.jukebox = lit(
    256,
    224,
    (g) => {
      const f = g.createLinearGradient(0, 0, 0, 224);
      f.addColorStop(0, '#ffb055');
      f.addColorStop(1, '#d8331f');
      g.fillStyle = f;
      g.fillRect(0, 0, 256, 224);
      g.fillStyle = '#1a0d0a';
      g.textAlign = 'center';
      g.font = `66px ${FACE.tag}`;
      g.fillText('Snacks', 128, 74);
      const S = ['#f7e7c4', '#1f8f78', '#7a1410', '#f0b04a', '#2a2523', '#f7e7c4'];
      S.forEach((c, i) => {
        g.fillStyle = c;
        g.fillRect(20 + i * 37, 108, 31, 88);
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.fillRect(24 + i * 37, 112, 5, 80);
      });
    },
    1.5,
  );

  const b = new Batch();
  const cones = [];
  shell(b);
  floorEdge(b, G.led);
  stage(b, G);
  booth(b, G);
  stacks(b, cones);
  bar(b, G, group);
  for (const z of [-3.6, 0, 3.6]) {
    sofa(b, z);
    table(b, G, -8.25, z, group);
  }
  boomboxWall(b, G);
  entrance(b, G);
  wallThings(b, G, group);
  truss(b, G);
  festoon(b, G);
  const solid = b.build({ cast: false });
  zoned(solid);
  group.add(solid);

  floors(b);
  const floor = b.build({ cast: false });
  floor.name = 'floor';
  group.add(floor);
  const ringMesh = cypherRing();
  group.add(ringMesh);

  // the loudspeaker cones, which move with the kick
  const parts = new Batch();
  cone(parts, 0, 0, 0, 1);
  const coneGroup = parts.build({ cast: false });
  const drivers = coneGroup.children.map((c) => {
    const im = new THREE.InstancedMesh(c.geometry, c.material, cones.length);
    im.frustumCulled = false;
    group.add(im);
    return im;
  });
  const o = new THREE.Object3D();
  let pushed = -1;
  function thump(k) {
    const q = Math.round(k * 40) / 40;
    if (q === pushed) return;
    pushed = q;
    cones.forEach(([x, y, z, r, amt], i) => {
      o.position.set(x, y, z + q * 0.022 * amt);
      o.scale.setScalar(r);
      o.updateMatrix();
      for (const im of drivers) im.setMatrixAt(i, o.matrix);
    });
    for (const im of drivers) im.instanceMatrix.needsUpdate = true;
  }
  thump(0);

  const records = [-1, 1].map((s) => {
    const r = record(s < 0 ? '#c9302a' : '#1f7a69');
    r.position.set(s * 0.56 - 0.045, STAGE.y + 1.005 + 0.141, -7.05);
    group.add(r);
    return r;
  });

  // light on the floor and walls from everything that shines and never moves
  const lamps = [
    ...[0, 1, 2, 3, 4].map((i) => ({
      x: BARX + 0.1,
      z: -3.65 + i * 1.7,
      r: 3.1,
      color: '#ffab5c',
      power: 3.4,
    })),
    ...[-3, -1, 1, 3].map((z) => ({ x: 9.6, z, r: 2.4, color: '#ff9a4a', power: 2.4 })),
    ...[-3.6, 0, 3.6].map((z) => ({ x: -9.2, z, r: 3.6, color: '#ffb473', power: 3.2 })),
    { x: 6.1, z: 7.2, r: 3.4, color: '#7fe0c8', power: 1.3 },
    { x: 6.1, z: 7.6, r: 2.6, color: '#ffb066', power: 1.4 },
    { x: -6.5, z: 7.5, r: 2.8, color: '#ffa550', power: 2 },
    { x: 2.57, z: 7.3, r: 2.2, color: '#ff8a4a', power: 1.8 },
    { x: 0, z: 7.4, r: 2.4, color: '#b8e0b0', power: 0.7 },
    { x: -9, z: -7, r: 3, color: '#ffb473', power: 2 },
  ];
  return {
    group,
    G,
    lamps,
    floor,
    solid,
    ring: ringMesh,
    small: group.userData.small,
    records,
    thump,
    posters: group.userData.posters,
  };
}
