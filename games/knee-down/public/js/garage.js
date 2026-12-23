// Your pit box, behind the menus: white panels and light bars, tool chests, tyres in their warmers, screens with
// the last laps, a second bike being worked on, and the door up on the pit lane with a grandstand across the track
// in the evening sun. Built once; your bike goes on the turntable (`turn`), put there by main.js.
import { AIR, NO_FIELD, dropSun } from './air.js';
import { crowd } from './crowd.js';
import { makeBike, RR, RZ, FZ, RF } from './bikes.js';
import { BIKES } from './data.js';
/* global REAL */

const V3 = THREE.Vector3;
const PI = Math.PI;
const [W, BACK, FRONT, H] = [5.6, -5.4, 7.6, 3.75]; // half width, the door, the back wall (behind the camera), height
export const TABLE = 0.075; // how high the turntable is

export function makeGarage(renderer, { low = false } = {}) {
  low = low || REAL.LOW;
  const scene = new THREE.Scene();
  const b = new REAL.Batch();
  const V = (n, o) => REAL.vm(n, o);
  const plain = V('plain', { rough: 0.6 });
  const gloss = V('plain', { rough: 0.24 });
  const paint = V('plain', { rough: 0.42 });
  const steel = V('plain', { rough: 0.36, metal: 0.8 });
  const rubber = V('plain', { rough: 0.88 });
  const cloth = V('plain', { rough: 1 });
  const glow = REAL.glowMat(5.5);
  const [WHITE, COAL, RED] = ['#d3d0c8', '#1b1c1f', '#b3241c'];

  /* ---------- the box: floor, walls, ceiling ---------- */
  const floor = V('plain', { rough: 0.2 });
  b.quad(floor, [-W, 0, FRONT], [W, 0, FRONT], [W, 0, BACK], [-W, 0, BACK], '#74767a');
  // tiles you can put together, a dark border and a red line round the turntable
  const mark = V('plain', { rough: 0.3 });
  const flat = (x0, z0, x1, z1, c, y = 0.004) =>
    b.quad(mark, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c);
  for (let x = -W; x < W; x += 1.12) flat(x - 0.004, BACK, x + 0.004, FRONT, '#4b4d51');
  for (let z = BACK; z < FRONT; z += 1.08) flat(-W, z - 0.004, W, z + 0.004, '#4b4d51');
  flat(-W, BACK, W, BACK + 0.5, COAL, 0.006);
  flat(-W, BACK + 0.5, W, BACK + 0.56, RED, 0.007);
  for (const s of [-1, 1]) flat(s > 0 ? W - 0.9 : -W, BACK, s > 0 ? W : -W + 0.9, FRONT, COAL, 0.005);
  for (const s of [-1, 1]) flat(s * (W - 0.93) - 0.03, BACK, s * (W - 0.93) + 0.03, FRONT, RED, 0.007);
  const wall = (s, y0, y1, c, m = paint) => {
    const [a, z] = s > 0 ? [FRONT, BACK] : [BACK, FRONT];
    b.quad(m, [W * s, y0, z], [W * s, y0, a], [W * s, y1, a], [W * s, y1, z], c);
  };
  for (const s of [-1, 1]) {
    wall(s, 0, 0.32, COAL);
    wall(s, 0.32, 2.62, WHITE);
    wall(s, 2.62, 2.7, RED);
    wall(s, 2.7, H, COAL);
    // the joints of the panels, their frames
    for (let z = BACK; z <= FRONT + 0.1; z += 1.3) {
      b.box(steel, s * (W - 0.02), H / 2, z, 0.05, H, 0.045, '#9ea2a5');
      b.box(plain, s * (W - 0.004), 1.47, z + 0.65, 0.01, 0.006, 1.28, '#a9a69e');
    }
    b.box(steel, s * (W - 0.05), 0.33, (BACK + FRONT) / 2, 0.08, 0.05, FRONT - BACK, '#a4a8ab');
  }
  // over the door: the shutter rolled up, a light bar, the frame
  b.box(paint, 0, H - 0.2, BACK + 0.12, 2 * W, 0.4, 0.24, COAL);
  b.box(paint, 0, H - 0.43, BACK + 0.12, 2 * W, 0.06, 0.26, RED);
  b.cyl(steel, 0, H - 0.18, BACK + 0.4, 0.17, 0.17, 2 * W - 0.4, '#8c9195', 18, 0, PI / 2);
  for (const s of [-1, 1]) {
    b.box(paint, s * (W - 0.16), H / 2, BACK + 0.08, 0.32, H, 0.2, COAL);
    b.box(steel, s * (W - 0.34), H / 2, BACK + 0.05, 0.05, H, 0.12, '#a4a8ab');
  }
  const roof = new REAL.Batch();
  roof.quad(plain, [-W, H, BACK], [W, H, BACK], [W, H, FRONT], [-W, H, FRONT], '#2a2c30');
  // a truss each way with bars of light between
  for (const z of [-3.9, -1.3, 1.3, 3.9, 6.3]) {
    for (const [y, r] of [
      [H - 0.12, 0.026],
      [H - 0.42, 0.026],
    ])
      for (const f of [-0.12, 0.12]) roof.bar(steel, [-W, y, z + f], [W, y, z + f], r, '#b9bdc0', 6);
    for (let x = -W, i = 0; x < W - 0.1; x += 0.36, i++)
      for (const f of [-0.12, 0.12])
        roof.bar(
          steel,
          [x, i % 2 ? H - 0.12 : H - 0.42, z + f],
          [x + 0.36, i % 2 ? H - 0.42 : H - 0.12, z + f],
          0.012,
          '#aab0b3',
          4,
        );
  }
  for (const x of [-3.5, -1.2, 1.2, 3.5]) {
    roof.box(plain, x, H - 0.46, 1.1, 0.2, 0.06, 11, '#d8dada');
    roof.box(glow, x, H - 0.5, 1.1, 0.12, 0.03, 10.9, '#fff6ea');
  }

  /* ---------- the team's things ---------- */
  const chest = (x, z, ry, c = COAL, l = 1.5, h = 0.98) => {
    b.at(x, 0, z, ry);
    b.box(gloss, 0, h / 2 + 0.11, 0, l, h, 0.58, c);
    b.box(rubber, 0, h + 0.125, 0, l + 0.03, 0.03, 0.62, '#26282b');
    b.box(gloss, 0, h + 0.085, 0.3, l + 0.01, 0.03, 0.015, RED);
    const cols = Math.round(l / 0.5);
    for (let j = 0; j < cols; j++)
      for (let i = 0; i < 6; i++) {
        const w = l / cols;
        const y = 0.17 + (i + 0.5) * ((h - 0.1) / 6);
        const q = -l / 2 + w * (j + 0.5);
        b.box(gloss, q, y, 0.294, w - 0.02, (h - 0.1) / 6 - 0.014, 0.012, c);
        b.box(steel, q, y + 0.045, 0.308, w - 0.1, 0.014, 0.022, '#c9cccf');
      }
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        b.cyl(rubber, i * (l / 2 - 0.12), 0.055, j * 0.2, 0.055, 0.055, 0.04, '#141414', 12, 0, PI / 2);
    // what lies on top: spanners in a row, a torque wrench, a cloth, a bottle
    const r = REAL.rng(Math.round(Math.abs(x * 13 + z * 5) * 10));
    for (let i = 0; i < 7; i++)
      b.bar(
        steel,
        [-l * 0.42 + i * 0.055, h + 0.15, -0.1],
        [-l * 0.42 + i * 0.055 + 0.01, h + 0.15, 0.02 + i * 0.014],
        0.007,
        '#d2d5d7',
        5,
      );
    b.bar(steel, [0.02, h + 0.155, 0.16], [0.44, h + 0.155, 0.1], 0.013, '#c9ccce', 7);
    b.bar(rubber, [0.36, h + 0.155, 0.112], [0.48, h + 0.155, 0.094], 0.019, '#a8261d', 7);
    b.box(cloth, 0.2, h + 0.15, -0.12, 0.22, 0.02, 0.17, '#7d1f19');
    b.cyl(plain, l * 0.42, h + 0.24, -0.14, 0.035, 0.035, 0.2, ['#e4e1d8', '#a8261d'][r() < 0.5 ? 0 : 1], 14);
    b.pop();
  };
  /** A slick on its wheel, standing or lying: r radius, w width. */
  const wheel = (x, y, z, r, w, rz, wrapped) => {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10 - 0.5) * 2;
      pts.push(new THREE.Vector2(r - (wrapped ? 0.02 : 0.055) * a * a * (1 + a * a) - 0.002, (a * w) / 2));
    }
    pts.unshift(new THREE.Vector2(0.215, -w * 0.42));
    pts.push(new THREE.Vector2(0.215, w * 0.42));
    const g = new THREE.LatheGeometry(pts, low ? 24 : 44).rotateZ(rz);
    b.geo(wrapped ? cloth : rubber, g, wrapped ? '#17181b' : '#141415', x, y, z);
    b.geo(
      steel,
      new THREE.CylinderGeometry(0.217, 0.217, w * 0.72, 30, 1, true).rotateZ(rz),
      '#26282b',
      x,
      y,
      z,
    );
    b.geo(
      gloss,
      new THREE.CylinderGeometry(0.2, 0.2, 0.012, 30).rotateZ(rz),
      wrapped ? '#1d1f22' : '#2a2c30',
      x,
      y,
      z,
    );
    if (wrapped)
      b.geo(
        cloth,
        new THREE.CylinderGeometry(r + 0.003, r + 0.003, 0.035, 40, 1, true).rotateZ(rz),
        RED,
        x,
        y,
        z,
      );
  };
  // tyres in their blankets on a rack, bare ones beside it
  const rack = (x, z, ry) => {
    b.at(x, 0, z, ry);
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        b.bar(steel, [i * 1.05, 0, j * 0.22], [i * 1.05, 1.62, j * 0.22], 0.02, RED, 7);
    for (const y of [0.42, 1.2])
      for (const j of [-1, 1])
        b.bar(steel, [-1.05, y - 0.27, j * 0.17], [1.05, y - 0.27, j * 0.17], 0.017, '#b9bdc0', 7);
    for (const [y, k] of [
      [0.42, 0],
      [1.2, 1],
    ])
      for (let i = 0; i < 4; i++)
        wheel(-0.79 + i * 0.52, y + 0.02, 0, k ? RF : RR, k ? 0.12 : 0.2, PI / 2 + 0.03, true);
    b.box(gloss, 0, 1.68, 0, 2.15, 0.1, 0.46, COAL);
    for (let i = 0; i < 4; i++)
      b.box(glow, -0.79 + i * 0.52, 1.68, 0.236, 0.09, 0.035, 0.006, i === 2 ? '#ff5a45' : '#ff9a70');
    b.pop();
  };
  const bench = (x, z, ry) => {
    b.at(x, 0, z, ry);
    b.box(gloss, 0, 0.92, 0, 2.2, 0.05, 0.62, '#2b2d31');
    for (const i of [-1, 1]) b.box(gloss, i * 0.86, 0.45, 0, 0.44, 0.9, 0.58, COAL);
    for (const i of [-1, 1])
      for (let k = 0; k < 3; k++) b.box(steel, i * 0.86, 0.24 + k * 0.27, 0.3, 0.32, 0.016, 0.02, '#c9cccf');
    // two laptops, a data logger, a helmet, gloves
    for (const q of [-0.6, 0.12]) {
      b.box(steel, q, 0.955, 0.04, 0.34, 0.016, 0.24, '#3b3e43');
      b.box(plain, q, 1.07, -0.1, 0.34, 0.22, 0.012, '#0d0f11');
    }
    b.box(steel, 0.52, 0.985, 0.02, 0.2, 0.08, 0.15, '#7f8488');
    b.ball(gloss, 0.86, 1.08, 0, [0.125, 0.13, 0.155], WHITE, 26);
    b.ball(gloss, 0.86, 1.085, 0.045, [0.11, 0.055, 0.122], '#08090b', 22);
    b.box(gloss, 0.86, 1.14, -0.01, 0.06, 0.145, 0.26, RED);
    b.pop();
  };
  /** Fairing and tail of a bike hung on the wall. */
  chest(-W + 0.36, -2.7, PI / 2);
  chest(-W + 0.36, -1.0, PI / 2, RED);
  bench(-W + 0.38, 1.4, PI / 2);
  chest(W - 0.36, 0.1, -PI / 2, COAL, 2.0);
  rack(W - 0.36, -2.9, -PI / 2);
  rack(W - 0.36, 3.4, -PI / 2);
  chest(-W + 0.36, 4.0, PI / 2, COAL, 2.0);
  for (const [x, z, r, w] of [
    [3.95, -4.25, RR, 0.2],
    [3.95, -4.25, RR, 0.2],
  ].slice(0, 1)) {
    wheel(x, w / 2, z, r, w, 0);
    wheel(x + 0.02, w + 0.1, z + 0.01, r, w, 0);
    wheel(x - 0.01, w * 2 + 0.06, z, RF, 0.12, 0);
  }
  wheel(3.2, RR, -4.6, RR, 0.2, PI / 2 + 0.16);
  // extinguishers, a cable from the ceiling, hoses
  for (const [x, z] of [
    [-W + 0.14, BACK + 0.55],
    [W - 0.14, BACK + 0.5],
  ]) {
    b.cyl(gloss, x, 0.62, z, 0.075, 0.075, 0.42, '#b3201a', 16);
    b.cyl(steel, x, 0.87, z, 0.02, 0.045, 0.09, '#1b1c1d', 9);
  }
  for (const [x, z] of [
    [-2.6, -1.4],
    [2.9, -1.2],
  ]) {
    const p = [];
    for (let i = 0; i <= 26; i++)
      p.push(new V3(x + Math.cos(i * 1.6) * 0.07, H - 0.5 - i * 0.047, z + Math.sin(i * 1.6) * 0.07));
    b.geo(rubber, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 150, 0.009, 5), '#a8261d');
    b.cyl(steel, x + 0.05, H - 1.82, z + 0.04, 0.022, 0.03, 0.2, '#30343a', 10);
  }

  /* ---------- the turntable ---------- */
  const turn = new THREE.Group();
  scene.add(turn);
  const t = new REAL.Batch();
  t.cyl(gloss, 0, TABLE / 2, 0, 1.38, 1.4, TABLE, '#202226', 90);
  t.cyl(steel, 0, TABLE - 0.004, 0, 1.4, 1.41, 0.012, '#a4a8ab', 90);
  t.geo(glow, new THREE.TorusGeometry(1.43, 0.008, 6, 110).rotateX(PI / 2), '#ff5648', 0, 0.02, 0);
  t.geo(mark, new THREE.RingGeometry(1.18, 1.2, 90).rotateX(-PI / 2), RED, 0, TABLE + 0.003, 0);
  // paddock stands: the back one under the swingarm, the front one under the forks
  const lift = 0.028;
  const y = TABLE + lift;
  for (const s of [-1, 1]) {
    t.bar(steel, [s * 0.205, RR + y - 0.03, RZ + 0.02], [s * 0.2, TABLE + 0.1, RZ - 0.06], 0.014, RED, 9);
    t.bar(steel, [s * 0.2, TABLE + 0.1, RZ - 0.06], [s * 0.2, TABLE + 0.05, RZ - 0.52], 0.014, RED, 9);
    t.bar(steel, [s * 0.2, TABLE + 0.1, RZ - 0.06], [s * 0.2, TABLE + 0.04, RZ + 0.16], 0.014, RED, 9);
    t.cyl(rubber, s * 0.235, TABLE + 0.04, RZ + 0.05, 0.04, 0.04, 0.03, '#141414', 16, 0, PI / 2);
    t.cyl(rubber, s * 0.205, RR + y - 0.035, RZ, 0.026, 0.026, 0.04, '#141414', 12, 0, PI / 2);
    t.bar(steel, [s * 0.155, RF + y - 0.1, FZ + 0.05], [s * 0.19, TABLE + 0.09, FZ + 0.14], 0.013, RED, 9);
    t.bar(steel, [s * 0.19, TABLE + 0.09, FZ + 0.14], [s * 0.19, TABLE + 0.05, FZ + 0.52], 0.013, RED, 9);
    t.cyl(rubber, s * 0.22, TABLE + 0.04, FZ + 0.12, 0.04, 0.04, 0.03, '#141414', 16, 0, PI / 2);
  }
  t.bar(steel, [-0.2, TABLE + 0.05, RZ - 0.52], [0.2, TABLE + 0.05, RZ - 0.52], 0.014, RED, 9);
  t.bar(steel, [-0.19, TABLE + 0.05, FZ + 0.52], [0.19, TABLE + 0.05, FZ + 0.52], 0.013, RED, 9);
  t.bar(steel, [-0.2, TABLE + 0.1, RZ - 0.4], [0.2, TABLE + 0.1, RZ - 0.4], 0.01, RED, 7);
  const disc = t.build();
  disc.traverse((o) => (o.userData.live = true));
  turn.add(disc);

  /* ---------- pictures ---------- */
  const poster = (tex, w, h, x, yy, z, ry, lit = 0) => {
    const m = REAL.patch(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, transparent: false }));
    if (lit)
      Object.assign(m, { emissive: new THREE.Color(lit, lit, lit), emissiveMap: tex, roughness: 0.25 });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    o.position.set(x, yy, z);
    o.rotation.y = ry;
    o.receiveShadow = true;
    scene.add(o);
    return o;
  };
  const font = (s, w = 900) => `italic ${w} ${s}px "Exo 2", system-ui, sans-serif`;
  const banner = REAL.canvas(2048, 512, (g) => {
    g.fillStyle = '#17181b';
    g.fillRect(0, 0, 2048, 512);
    g.fillStyle = '#b3241c';
    g.beginPath();
    g.moveTo(1420, 0);
    g.lineTo(2048, 0);
    g.lineTo(2048, 512);
    g.lineTo(1230, 512);
    g.fill();
    g.fillStyle = '#d3d0c8';
    g.fillRect(0, 476, 2048, 36);
    g.fillStyle = '#efece4';
    g.font = font(250);
    g.textBaseline = 'middle';
    g.fillText('KNEE DOWN', 70, 214, 1180);
    g.font = font(70, 700);
    g.fillText('GRAND PRIX RACING', 80, 390);
    g.font = font(150, 800);
    g.fillText('NOOB', 1480, 175);
    g.fillText('ARENA', 1440, 330);
  });
  for (const s of [-1, 1])
    for (const z of [-2.2, 3.2])
      poster(banner, 4.2, 1.05, s * (W - 0.035), 3.2 - 0.02, z, s > 0 ? -PI / 2 : PI / 2);
  const screenPic = (k) =>
    REAL.canvas(512, 300, (g) => {
      const r = REAL.rng(8 + k);
      g.fillStyle = '#0a0b0d';
      g.fillRect(0, 0, 512, 300);
      if (k === 1) {
        // the times
        g.fillStyle = '#b3241c';
        g.fillRect(0, 0, 512, 38);
        g.fillStyle = '#f2efe8';
        g.font = font(24, 800);
        g.fillText('PRACTICE 2', 14, 27);
        ['VAL', 'KEL', 'MOR', 'SAT', 'LUN', 'BRA', 'DUV', 'HAL'].forEach((c, i) => {
          g.fillStyle = i % 2 ? '#141619' : '#1b1e22';
          g.fillRect(0, 42 + i * 32, 512, 31);
          g.fillStyle = '#f2efe8';
          g.font = font(21, 800);
          g.fillText(String(i + 1), 14, 65 + i * 32);
          g.fillText(c, 58, 65 + i * 32);
          g.font = font(21, 600);
          g.fillText(
            i ? `+0.${String(Math.floor(90 + i * 71 + r() * 40)).padStart(3, '0')}` : '1:18.402',
            380,
            65 + i * 32,
          );
        });
        return;
      }
      g.strokeStyle = 'rgba(255,255,255,.1)';
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        g.moveTo(0, 20 + i * 33);
        g.lineTo(512, 20 + i * 33);
        g.stroke();
      }
      // speed, throttle and lean along a lap
      [
        ['#efece4', 60, 1],
        ['#ff5648', 158, 2.3],
        ['#8a8f96', 246, 1.7],
      ].forEach(([c, y0, f], j) => {
        g.strokeStyle = c;
        g.lineWidth = 2.6;
        g.beginPath();
        for (let x = 0; x <= 512; x += 4) {
          const q = Math.sin(x * 0.021 * f + k + j) + Math.sin(x * 0.053 * f + k * 2) * 0.6;
          const yy = y0 + (j === 1 ? (q > 0 ? -26 : 26) : q * 20) + (r() - 0.5) * 3;
          x ? g.lineTo(x, yy) : g.moveTo(x, yy);
        }
        g.stroke();
      });
    });
  const [p0, p1, p2] = [screenPic(0), screenPic(1), screenPic(2)];
  const frame = (x, yy, z, w, h, s) => b.box(plain, x + s * 0.02, yy, z, 0.04, h + 0.06, w + 0.06, '#0c0d0f');
  for (const [s, z, tex] of [
    [-1, 0.86, p1],
    [-1, 1.98, p0],
    [1, -0.3, p2],
    [1, 0.82, p1],
    [-1, -1.9, p0],
  ]) {
    frame(s * (W - 0.09), 1.95, z, 1.0, 0.59, s);
    poster(tex, 1.0, 0.59, s * (W - 0.112), 1.95, z, s > 0 ? -PI / 2 : PI / 2, 1.1);
  }
  for (const [z, tex] of [
    [2.0, p0],
    [1.28, p2],
  ])
    poster(tex, 0.32, 0.2, -W + 0.38 - 0.092, 1.07, z, PI / 2, 1.1);

  /* ---------- outside: the pit lane, its wall, the straight, a grandstand in the evening sun ---------- */
  const dir = new V3(-0.62, 0.24, -0.75).normalize();
  scene.add(
    REAL.sky({
      top: '#3f6596',
      mid: '#a9b6c6',
      low: '#f1c39a',
      ground: '#6b675c',
      cloud: '#ffe3c4',
      shade: '#94899a',
      clouds: 0.45,
      cloudSize: 0.9,
      glow: { dir: [dir.x, dir.z], color: '#ffb066', power: 0.6, high: 0.35 },
      sun: { dir: dir.toArray(), color: '#ffd9a8', size: 0.012, halo: 0.45, power: 1 },
    }),
  );
  const road = V('asphalt', { tile: 2.6 });
  const lane = (z0, z1, c, m = road, yy = -0.004, w = 90) =>
    b.quad(m, [-w, yy, z0], [w, yy, z0], [w, yy, z1], [-w, yy, z1], c);
  lane(BACK, -13.6, '#b9b7b1');
  lane(-13.6, -28, '#a5a4a0');
  lane(-28, -33, '#7c8a54', V('grass', { tile: 3 }), -0.02);
  lane(-33, -60, '#8c8b86', V('concrete', { tile: 4 }), -0.03);
  for (const z of [-7.4, -12.4]) lane(z, z - 0.12, '#dedbd2', mark, 0.004);
  lane(-14.4, -14.55, '#dedbd2', mark, 0.004);
  lane(-27.2, -27.35, '#dedbd2', mark, 0.004);
  // the pit wall with its fence and the teams' stands on it
  b.box(V('concrete', { tile: 2 }), 0, 0.55, -13.6, 150, 1.1, 0.3, '#cfccc4');
  b.box(paint, 0, 1.0, -13.44, 150, 0.2, 0.02, RED);
  for (let x = -40; x <= 40; x += 2.5) b.bar(steel, [x, 1.1, -13.6], [x, 2.3, -13.6], 0.022, '#a9adb0', 6);
  for (const yy of [1.35, 1.7, 2.05, 2.3])
    b.bar(steel, [-40, yy, -13.6], [40, yy, -13.6], 0.008, '#a9adb0', 4);
  for (const x of [-9, 2.5, 13]) {
    b.box(gloss, x, 1.02, -12.7, 3.4, 0.08, 1.5, '#2a2c30');
    for (const i of [-1, 1]) b.box(steel, x + i * 1.6, 0.5, -12.7, 0.08, 1.0, 1.3, '#8d9296');
    for (const i of [-1, 1])
      b.bar(steel, [x + i * 1.6, 1.0, -13.3], [x + i * 1.6, 3.0, -13.3], 0.03, '#a9adb0', 6);
    b.box(gloss, x, 3.05, -12.8, 3.6, 0.08, 1.7, RED);
    for (let i = 0; i < 3; i++) {
      b.box(plain, x - 1 + i, 1.75, -13.2, 0.7, 0.42, 0.05, '#0c0d0f');
      b.box(glow, x - 1 + i, 1.75, -13.17, 0.62, 0.35, 0.004, '#3a424c');
      b.cyl(cloth, x - 1 + i, 1.52, -12.55, 0.17, 0.17, 0.06, '#1b1c1f', 14);
    }
  }
  // the stand: rows, a roof on masts, people
  const spots = [];
  const r = REAL.rng(4);
  for (let i = 0; i < 13; i++) {
    const [z, yy] = [-37 - i * 0.85, 1.1 + i * 0.46];
    b.box(V('concrete', { tile: 3 }), 0, yy / 2, z, 84, yy, 0.86, i % 2 ? '#a19e97' : '#96938c');
    for (let x = -41; x < 41; x += 0.55)
      if (r() < 0.76 && Math.abs((x % 14) + 0.2) > 0.7) spots.push([x, yy, z + 0.1, 0]);
  }
  b.box(steel, 0, 11.6, -42.5, 88, 0.3, 14, '#8f9498');
  b.box(paint, 0, 11.7, -35.4, 88, 0.9, 0.3, RED);
  for (let x = -42; x <= 42; x += 14) b.box(steel, x, 6, -48, 0.5, 12, 0.5, '#7f8488');
  if (!low || spots.length < 900)
    scene.add(crowd(low ? spots.filter((_, i) => i % 2) : spots, { stand: false, seed: 3, low: true }));
  // trees past both ends of it
  const woods = REAL.canvas(2048, 256, (g) => {
    g.clearRect(0, 0, 2048, 256);
    const q = REAL.rng(12);
    for (let i = 0; i < 1500; i++) {
      const [x, h, l] = [q() * 2048, 40 + q() * 90, 40 + q() * 34];
      for (let j = 0; j < 22; j++) {
        const u = q();
        const w = Math.sqrt(Math.max(0, 1 - (u * 1.5 - 0.72) ** 2)) * h * 0.4;
        const k = l * (0.6 + u * 0.7);
        g.fillStyle = `rgb(${k * 1.15},${k * 1.12},${k * 0.72})`;
        g.beginPath();
        g.ellipse(x + (q() - 0.5) * 2 * w, 256 - h * (0.1 + u * 0.9), 2 + q() * 5, 1.6 + q() * 3.4, 0, 0, 7);
        g.fill();
      }
    }
  });
  const far = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 34),
    new THREE.MeshBasicMaterial({ map: woods, transparent: true, alphaTest: 0.4 }),
  );
  far.position.set(0, 16, -82);
  scene.add(far);

  scene.add(b.build());
  scene.add(roof.build({ cast: false }));

  /* ---------- people, and the other bike ---------- */
  scene.add(
    crowd(
      [
        [-3.4, 0, -4.4, 2.2],
        [-4.0, 0, 1.2, -1.5],
        [4.2, 0, -1.4, 1.4],
        [2.3, 0, -7.9, 0.5],
        [-1.4, 1.06, -12.7, PI],
        [9.4, 0, -8.6, -0.4],
      ],
      { stand: true, seed: 21, low },
    ),
  );
  const second = makeBike(BIKES[2], { no: 14, code: 'KEL', quality: 'low' });
  second.group.position.set(-2.9, 0.028, -3.2);
  second.group.rotation.y = 2.35;
  second.update({ lean: 0, u: 0, rpm: 0, gear: 0 }, 1, { t: 1 });
  scene.add(second.group);

  /* ---------- light ---------- */
  scene.add(new THREE.HemisphereLight(REAL.C('#e9edf2'), REAL.C('#7a7670'), 0.2));
  const key = new THREE.DirectionalLight(REAL.C('#fff6ea'), 1.5);
  key.position.set(1.6, 6.4, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 7;
  Object.assign(key.shadow.camera, { left: -5.4, right: 5.4, top: 6, bottom: -5.4, near: 2, far: 13 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(REAL.C('#ffc795'), 0.75);
  rim.position.copy(dir).multiplyScalar(30);
  scene.add(rim);

  /** What shiny things see in here: bars of light overhead, white walls, the evening through the door. */
  let env = null;
  const light = (rr = renderer) => {
    if (env) env.dispose();
    const room = new THREE.Scene();
    const quad = (x, yy, z, w, h, rx, ry, c, k) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h).rotateX(rx).rotateY(ry),
        new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      );
      m.material.color.copy(REAL.C(c, k));
      m.position.set(x, yy, z);
      room.add(m);
    };
    for (const s of [-1, 1]) {
      quad(s * W, 0.8, 1, FRONT - BACK, 2.3, 0, PI / 2, WHITE, 0.34);
      quad(s * W, 2.6, 1, FRONT - BACK, 1.2, 0, PI / 2, COAL, 0.4);
    }
    quad(0, 1.4, FRONT, 2 * W, H, 0, 0, '#6a6a6a', 0.22);
    quad(0, H - 0.6, 1, 2 * W, FRONT - BACK, PI / 2, 0, '#2a2c30', 0.4);
    quad(0, -0.6, 1, 2 * W, FRONT - BACK, PI / 2, 0, '#74767a', 0.34);
    for (const x of [-3.5, -1.2, 1.2, 3.5]) quad(x, H - 0.75, 1.1, 0.3, 11, PI / 2, 0, '#fff6ea', 11);
    quad(0, 1.0, BACK - 0.1, 2 * W, 2.4, 0, 0, '#ffd0a2', 1.5);
    const pm = new THREE.PMREMGenerator(rr);
    env = pm.fromScene(room, 0.008, 0.1, 100);
    pm.dispose();
    room.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.dispose();
    });
    scene.environment = env.texture;
  };
  light();
  return {
    scene,
    turn,
    /** Where the tyres stand on the turntable, up on the stands. */
    ride: y,
    light,
    shafts: { dir, color: REAL.C('#ffc48c'), power: 0.22 },
    grade: { glow: 0.24, vig: 0.62, sat: 1.02, cool: [0.98, 0.99, 1.02], warm: [1.02, 1, 0.98] },
    /** Surfaces go by the light of the last circuit until this says otherwise. */
    enter() {
      AIR.field.value = NO_FIELD;
      AIR.box.value.set(0, 0, 0);
      AIR.sunDir.value.copy(dir);
      dropSun();
      REAL.U.lampBox.value.w = 0;
    },
  };
}
