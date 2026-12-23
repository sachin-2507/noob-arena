// What stands round a circuit: the gantry with its lights, grandstands, the pits with their garages and paddock,
// a bridge in the shape of a tyre, marshals with light panels, braking boards, big screens, floodlights.
import { HW } from './data.js';
import { gridSlot, STAND_D, PITLANE } from './track.js';
import { mergeGeos } from './geo.js';
import { crowd } from './crowd.js';
import * as TX from './tex.js';
/* global REAL */

const V3 = THREE.Vector3;
const PI = Math.PI;
const UP = new V3(0, 1, 0);
const TEAMS = ['#8a1015', '#132c70', '#a8420a', '#0d5f57', '#1b1d21', '#b9b7b1'];

export function buildVenue(ctx, kit) {
  const signs = signSheet();
  ctx.own.push(signs.tex);
  const k = { ...kit, signs, seats: [], standing: [], b: new REAL.Batch() };
  const lights = gantry(ctx, k);
  stands(ctx, k);
  if (ctx.city) k.garage = pits(ctx, k);
  else k.garage = pits(ctx, k);
  arch(ctx, k);
  roadside(ctx, k);
  const panels = marshals(ctx, k);
  if (ctx.night) floodlights(ctx, k);
  banks(ctx, k);
  grid(ctx, k);
  const g = k.b.build();
  g.traverse((m) => (m.matrixAutoUpdate = false));
  ctx.group.add(g);
  if (k.seats.length) ctx.group.add(crowd(k.seats, { stand: false, seed: 3, low: ctx.low }));
  if (k.standing.length) ctx.group.add(crowd(k.standing, { stand: true, seed: 5, low: ctx.low }));
  return { startLights: lights, panels };
}

/* ================================ pictures ================================ */
/** Numbers and words for boards: braking distances, corner numbers, team names over the garages. */
function signSheet() {
  const [C, R] = [8, 6];
  const list = ['300', '200', '100', '50', ...Array.from({ length: 16 }, (_, i) => `T${i + 1}`)];
  const wide = [
    'FALCONE CORSE',
    'TSUBAME RACING',
    'KESSLER WERKE',
    'AURELIA',
    'NORRVIK',
    'RACE CONTROL',
    'NOOB ARENA',
    'MEDICAL',
  ];
  const tex = REAL.canvas(1024, 768, (g) => {
    const s = 128;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    list.forEach((t, i) => {
      const [x, y] = [(i % C) * s, Math.floor(i / C) * s];
      const brake = i < 4;
      g.fillStyle = brake ? '#f3f1ea' : '#15171b';
      g.fillRect(x, y, s, s);
      g.strokeStyle = brake ? '#16181c' : '#c8201c';
      g.lineWidth = 8;
      g.strokeRect(x + 5, y + 5, s - 10, s - 10);
      g.fillStyle = brake ? '#14161a' : '#f4f2ec';
      g.font = `900 ${brake ? 60 : 56}px "Exo 2", system-ui, sans-serif`;
      g.fillText(t, x + s / 2, y + s / 2 + 4, s - 22);
    });
    wide.forEach((t, i) => {
      const [x, y] = [(i % 4) * 256, 3 * s + Math.floor(i / 4) * s];
      g.fillStyle = i < 5 ? ['#8f1016', '#13307c', '#b0460a', '#0d655d', '#1c1f23'][i] : '#17191d';
      g.fillRect(x, y, 256, s);
      g.fillStyle = 'rgba(255,255,255,.14)';
      g.beginPath();
      g.moveTo(x + 180, y);
      g.lineTo(x + 256, y);
      g.lineTo(x + 256, y + s);
      g.lineTo(x + 130, y + s);
      g.fill();
      g.fillStyle = '#f6f4ee';
      g.font = 'italic 800 34px "Exo 2", system-ui, sans-serif';
      g.fillText(t, x + 128, y + s / 2 + 2, 232);
    });
  });
  const at = (x, y, w, h) => [(x + 1) / 1024, 1 - (y + h - 1) / 768, (x + w - 1) / 1024, 1 - (y + 1) / 768];
  const mat = REAL.patch(
    new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }),
  );
  void R;
  return {
    tex,
    mat,
    small: (i) => at((i % C) * 128, Math.floor(i / C) * 128, 128, 128),
    wide: (i) => at((i % 4) * 256, 384 + Math.floor(i / 4) * 128, 256, 128),
  };
}
const startTex = () =>
  REAL.canvas(2048, 208, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#c4272a');
    q.addColorStop(1, '#8e1518');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    for (const s of [0, 1])
      for (let y = 0; y < 5; y++)
        for (let x = 0; x < 9; x++) {
          g.fillStyle = (x + y) % 2 ? '#111' : '#eee';
          g.globalAlpha = 1 - x / 9;
          g.fillRect(s ? w - (x + 1) * 42 : x * 42, (y * h) / 5, 42, h / 5);
        }
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.font = 'italic 900 150px "Exo 2", system-ui, sans-serif';
    // side by side, whatever the letters measure on this device
    const big = Math.min(g.measureText('KNEE DOWN').width, 760);
    g.font = '800 66px "Exo 2", system-ui, sans-serif';
    const small = Math.min(g.measureText('NOOB ARENA GRAND PRIX').width, 620);
    const x0 = (w - big - small - 50) / 2;
    g.textAlign = 'left';
    g.fillText('NOOB ARENA GRAND PRIX', x0 + big + 50, h / 2 + 6, small);
    g.font = 'italic 900 150px "Exo 2", system-ui, sans-serif';
    g.fillText('KNEE DOWN', x0, h / 2 + 8, big);
  });
/** What the big screens show: the broadcast, with a bike leaning into view and the order of the race. */
const screenTex = () =>
  REAL.canvas(1024, 576, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#7fa8cf');
    q.addColorStop(0.42, '#c9d6de');
    q.addColorStop(0.43, '#4d6a35');
    q.addColorStop(0.56, '#6a8544');
    q.addColorStop(0.57, '#4b4d50');
    q.addColorStop(1, '#3a3b3e');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = i % 2 ? '#c4231f' : '#eeeae0';
      g.beginPath();
      g.moveTo(i * 60 - 200, 340);
      g.lineTo(i * 60 - 140, 340);
      g.lineTo(i * 60 - 60, 372);
      g.lineTo(i * 60 - 130, 372);
      g.fill();
    }
    // the bike, simplified, leaning
    g.save();
    g.translate(640, 440);
    g.rotate(-0.72);
    g.fillStyle = '#111';
    g.beginPath();
    g.ellipse(0, 40, 26, 70, 0, 0, 7);
    g.fill();
    g.fillStyle = '#c8141c';
    g.beginPath();
    g.moveTo(-52, -20);
    g.lineTo(-30, -130);
    g.lineTo(30, -130);
    g.lineTo(52, -20);
    g.lineTo(24, 26);
    g.lineTo(-24, 26);
    g.fill();
    g.fillStyle = '#f2f0ea';
    g.fillRect(-26, -72, 52, 46);
    g.fillStyle = '#141519';
    g.font = '900 40px system-ui';
    g.textAlign = 'center';
    g.fillText('77', 0, -34);
    g.fillStyle = '#e9e7e0';
    g.beginPath();
    g.arc(-18, -160, 38, 0, 7);
    g.fill();
    g.fillStyle = '#15171b';
    g.fillRect(-48, -170, 60, 22);
    g.fillStyle = '#b3161c';
    g.fillRect(-96, -120, 60, 60);
    g.restore();
    // the order
    g.textAlign = 'left';
    g.fillStyle = 'rgba(16,17,20,.88)';
    g.fillRect(34, 34, 290, 330);
    g.fillStyle = '#d8241f';
    g.fillRect(34, 34, 290, 46);
    g.fillStyle = '#fff';
    g.font = '900 28px "Exo 2", system-ui, sans-serif';
    g.fillText('KNEE DOWN GP', 48, 67);
    ['VAL', 'KRU', 'SAT', 'DUB', 'LIN', 'OKA', 'MOR'].forEach((n, i) => {
      g.fillStyle = TEAMS[i % 5];
      g.fillRect(48, 94 + i * 38, 8, 28);
      g.fillStyle = '#f4f2ec';
      g.font = '800 25px "Exo 2", system-ui, sans-serif';
      g.fillText(`${i + 1}  ${n}`, 68, 117 + i * 38);
      g.font = '600 21px "Exo 2", system-ui, sans-serif';
      g.fillText(i ? `+${(i * 0.41 + 0.2).toFixed(3)}` : 'LEADER', 196, 117 + i * 38);
    });
    // rows of diodes
    g.fillStyle = 'rgba(0,0,0,.13)';
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
    for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h);
  });

/* ================================ the gantry ================================ */
/** Everything after this is placed in the frame of the road at s: x to the driver's LEFT, z along the way. */
const onRoad = (b, path, s, lat = 0) => {
  const o = path.at(s, {});
  return b.at(o.x + o.sx * lat, o.y, o.z + o.sz * lat, Math.atan2(o.tx, o.tz));
};
/** A square tower of lattice, h high, at (x, z). */
function lattice(b, mat, x, z, h, w, c, step = 1.65) {
  const cr = (i) =>
    [
      [x - w, z - w],
      [x + w, z - w],
      [x + w, z + w],
      [x - w, z + w],
    ][i % 4];
  for (let i = 0; i < 4; i++) {
    const [a, e] = cr(i);
    const [a1, e1] = cr(i + 1);
    b.bar(mat, [a, 0, e], [a, h, e], 0.09, c, 6);
    for (let y = 0; y < h - 0.5; y += step) {
      b.bar(mat, [a, y + step, e], [a1, y + step, e1], 0.045, c, 4);
      b.bar(mat, i % 2 ? [a, y, e] : [a1, y, e1], i % 2 ? [a1, y + step, e1] : [a, y + step, e], 0.04, c, 4);
    }
  }
}
function gantry(ctx, { b, steel, plain, conc }) {
  const { path, night, group } = ctx;
  onRoad(b, path, 0);
  const c = '#3a3e44';
  const TL = path.wall(0, -1) + 1.6; // (x to the left)
  const TR = -(path.wall(0, 1) + 1.6);
  for (const x of [TL, TR]) {
    lattice(b, steel, x, 0, 11.55, 0.7, c);
    b.box(conc, x, 0.3, 0, 2.6, 0.7, 2.6, '#bfbab0');
  }
  const [y0, y1] = [9.3, 11.3];
  for (const y of [y0, y1]) for (const z of [-0.7, 0.7]) b.bar(steel, [TR, y, z], [TL, y, z], 0.09, c, 7);
  const n = 20;
  for (let k = 0; k < n; k++) {
    const a = TR + (k * (TL - TR)) / n;
    const e = TR + ((k + 1) * (TL - TR)) / n;
    for (const z of [-0.7, 0.7]) b.bar(steel, [a, k % 2 ? y0 : y1, z], [e, k % 2 ? y1 : y0, z], 0.05, c, 4);
    b.bar(steel, [a, y0, -0.7], [a, y0, 0.7], 0.045, c, 4);
    b.bar(steel, [a, y1, -0.7], [a, y1, 0.7], 0.045, c, 4);
  }
  const map = startTex();
  const sign = REAL.patch(
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      roughness: 0.4,
      emissive: 0xffffff,
      emissiveIntensity: night ? 0.7 : 0.12,
    }),
  );
  const W = 22;
  b.quad(sign, [W / 2, 9.2, -0.95], [-W / 2, 9.2, -0.95], [-W / 2, 11.44, -0.95], [W / 2, 11.44, -0.95]);
  b.quad(sign, [-W / 2, 9.2, 0.95], [W / 2, 9.2, 0.95], [W / 2, 11.44, 0.95], [-W / 2, 11.44, 0.95]);
  b.box(plain, 0, 10.32, 0, W + 0.3, 2.5, 1.8, '#15171b', 'Zz');
  /* the start lights: five housings of two hooded lenses under the truss */
  b.box(plain, 0, 8.25, -0.05, 7.8, 2.1, 0.16, '#0b0c0e');
  for (let k = 0; k < 5; k++) {
    const x = (k - 2) * 1.5;
    b.box(plain, x, 8.3, -0.33, 1.08, 1.9, 0.42, '#111316');
    for (const ly of [8.72, 7.88])
      b.geo(
        REAL.vm('plain', { rough: 0.6, side: true }),
        new THREE.CylinderGeometry(0.37, 0.37, 0.34, 14, 1, true, -PI / 2, PI).rotateX(-PI / 2),
        '#0b0c0e',
        x,
        ly,
        -0.7,
      );
  }
  b.pop();
  const lens = mergeGeos(
    [0.42, -0.42].map((y) => new THREE.CircleGeometry(0.31, 22).rotateY(PI).translate(0, y, -0.56)),
  );
  const lights = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({ color: 0xffffff }), 5);
  const o = path.at(0, {});
  const base = new THREE.Matrix4().makeRotationY(Math.atan2(o.tx, o.tz)).setPosition(o.x, o.y, o.z);
  // (x is to the driver's left, so light k sits at (2 - k) to come on from left to right)
  for (let k = 0; k < 5; k++) {
    lights.setMatrixAt(k, base.clone().multiply(new THREE.Matrix4().makeTranslation((2 - k) * 1.5, 8.3, 0)));
    lights.setColorAt(k, new THREE.Color(0x2a0606));
  }
  lights.frustumCulled = false;
  lights.userData.live = true;
  group.add(lights);
  return lights;
}
/** The line across the road and the box every rider waits in. */
function grid(ctx, { po }) {
  const { path, scene } = ctx;
  const paint = REAL.patch(
    new THREE.MeshStandardMaterial({ map: TX.checkerTex(28, 2), roughness: 0.7, ...po(-4) }),
  );
  const o = path.at(0.5, {});
  const line = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, 1).rotateX(-PI / 2), paint);
  line.position.set(o.x, o.y + 0.058, o.z);
  line.rotation.y = Math.atan2(o.tx, o.tz);
  line.receiveShadow = true;
  scene.add(line);
  const pos = [];
  const idx = [];
  const quad = (d0, d1, l0, l1) => {
    const n = pos.length / 3;
    for (const [d, l] of [
      [d0, l0],
      [d0, l1],
      [d1, l0],
      [d1, l1],
    ]) {
      path.at(d, o);
      pos.push(o.x + o.sx * l, o.y + 0.06, o.z + o.sz * l);
    }
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  };
  for (let k = 0; k < 18; k++) {
    const g = gridSlot(k);
    const d = g.d + 1.25;
    quad(d - 0.14, d, g.x - 0.75, g.x + 0.75);
    quad(d - 1.1, d - 0.14, g.x - 0.75, g.x - 0.61);
    quad(d - 1.1, d - 0.14, g.x + 0.61, g.x + 0.75);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xc9c9c4, roughness: 0.7, ...po(-4) });
  const q = new THREE.Mesh(g, REAL.patch(m, {}));
  q.receiveShadow = true;
  scene.add(q);
}

/* ================================ grandstands ================================ */
/** One stand, its front in the middle of x at z = 0, rising away from the road (+z). Fills seats. */
function stand(ctx, k, p, { rows, roof = true, trim }) {
  const { b, steel, plain, conc, seats, ads, adMat } = k;
  const { night, low, rnd } = ctx;
  const { len } = p;
  const ry = Math.atan2(p.nx, p.nz);
  const y0 = 1.9;
  const [D, H] = [0.84, 0.42];
  b.at(p.x, p.y, p.z, ry);
  const top = y0 + rows * H;
  const back = rows * D + 0.6;
  const X = len / 2;
  const white = '#d9d7d1';
  // the front wall with its boards, the steps, the flanks and the back
  b.box(conc, 0, (y0 + 1) / 2 - 1.4, -0.12, len, y0 + 3.8, 0.24, '#c9c5bb', 'y');
  for (let x = -X; x < X - 5; x += 8) {
    const w = Math.min(8, X - x);
    b.quad(
      adMat,
      [x + w, 0.35, -0.26],
      [x, 0.35, -0.26],
      [x, 0.35 + w / 4, -0.26],
      [x + w, 0.35 + w / 4, -0.26],
      null,
      ads.rect(Math.floor(rnd() * ads.rows)),
    );
  }
  const block = 11.6;
  const n = Math.max(1, Math.round(len / block));
  const bw = len / n;
  const cols = [look2(ctx.look.seat?.[0], '#7d1214'), look2(ctx.look.seat?.[1], '#dedbd3')];
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * H;
    const z = r * D;
    b.quad(conc, [X, y, z], [-X, y, z], [-X, y, z + D], [X, y, z + D], '#b7b3aa');
    b.quad(conc, [X, y - H, z], [-X, y - H, z], [-X, y, z], [X, y, z], '#a5a198');
    for (let q = 0; q < n; q++) {
      const xc = -X + (q + 0.5) * bw;
      const w = bw - 1.15;
      const c = cols[(q + (r > rows - 4 ? 1 : 0)) % 2];
      b.box(plain, xc, y + 0.4, z + 0.5, w, 0.05, 0.38, c, 'yxXZ');
      b.box(plain, xc, y + 0.6, z + 0.72, w, 0.42, 0.05, c, 'yxX');
      if (r === 0) b.bar(steel, [xc - w / 2, y + 0.95, z], [xc + w / 2, y + 0.95, z], 0.035, '#d3d6d8', 5);
      const step = low ? 1.5 : 0.56;
      for (let x = xc - w / 2 + 0.3; x < xc + w / 2 - 0.2; x += step) {
        if (rnd() > (ctx.full ?? 0.86)) continue;
        // (in the world: the stand's own axes turned by ry)
        const [lx, lz] = [x + (rnd() - 0.5) * 0.12, z + 0.42];
        seats.push([
          p.x + lx * Math.cos(ry) + lz * Math.sin(ry),
          p.y + y + 0.34,
          p.z - lx * Math.sin(ry) + lz * Math.cos(ry),
          ry + PI,
        ]);
      }
    }
  }
  for (const f of [-1, 1]) {
    const A = [X * f, -2, 0];
    const B = [X * f, -2, back];
    const C = [X * f, top, back];
    const E = [X * f, y0, 0];
    if (f > 0) b.quad(conc, B, A, E, C, '#c2beb4');
    else b.quad(conc, A, B, C, E, '#c2beb4');
    b.bar(steel, [X * f, y0 + 1, 0], [X * f, top + 1, back - 0.6], 0.04, '#d3d6d8', 5);
  }
  b.box(
    REAL.vm('metalSheet', { macro: 0.1 }),
    0,
    (top + 1.3) / 2 - 1,
    back + 0.1,
    len,
    top + 3.3,
    0.2,
    white,
    'y',
  );
  if (roof) {
    const R = top + 5.2;
    const m = Math.max(2, Math.round(len / 11));
    for (let q = 0; q <= m; q++) {
      const x = -X + (q * len) / m;
      b.bar(steel, [x, 0, back + 1.6], [x, R + 2.6, back + 1.6], 0.24, '#e2e3e2', 9);
      b.bar(steel, [x, R, back + 1.6], [x, R + 0.8, 0.8], 0.12, '#e2e3e2', 7);
      b.bar(steel, [x, R + 2.5, back + 1.6], [x, R + 0.9, 1.4], 0.055, '#cfd2d3', 5);
      b.bar(steel, [x, R + 2.5, back + 1.6], [x, 0.2, back + 5.6], 0.065, '#cfd2d3', 5);
      if (!low)
        for (let e = 0; e < 5; e++) {
          const z = (t) => back + 1.6 + (0.8 - back - 1.6) * t;
          b.bar(
            steel,
            [x, R + 0.8 * (e / 5) - 0.9 * (1 - e / 5), z(e / 5)],
            [x, R + 0.16 * (e + 1), z((e + 1) / 5)],
            0.045,
            '#cfd2d3',
            4,
          );
        }
    }
    const skin = REAL.vm('plain', { rough: 0.5, side: true });
    b.quad(
      skin,
      [X + 0.8, R + 1.02, 0.4],
      [-X - 0.8, R + 1.02, 0.4],
      [-X - 0.8, R + 0.2, back + 2],
      [X + 0.8, R + 0.2, back + 2],
      '#c9c8c3',
    );
    b.box(plain, 0, R + 0.85, 0.4, len + 1.6, 0.8, 0.18, trim);
    if (night)
      for (let x = -X + 5; x < X; x += 10) b.box(REAL.glowMat(5), x, R + 0.4, 3, 2.2, 0.08, 0.5, '#fff1d6');
  }
  b.pop();
  const at = (x, z) => [p.x + x * Math.cos(ry) + z * Math.sin(ry), p.z - x * Math.sin(ry) + z * Math.cos(ry)];
  if (roof)
    for (let x = -X, q = 0; x <= X + 0.1; x += len / Math.max(3, Math.round(len / 15)), q++) {
      const [fx, fz] = at(x, back + 1.6);
      ctx.flagList.push([fx, p.y + top + 11.6, fz, 3.8, q]);
    }
  for (let x = -X; x <= X + 0.1; x += 16) {
    const [cx, cz] = at(Math.min(X, x), STAND_D / 2);
    ctx.circles.push([cx, cz, 15]);
  }
  if (night) {
    const [lx, lz] = at(0, 6);
    ctx.lamps.push({ x: lx, z: lz, r: Math.min(46, len * 0.6), power: 0.42, color: '#ffe9c8' });
  }
}
const look2 = (c, d) => c || d;
function stands(ctx, k) {
  const { path, look, low } = ctx;
  const o = path.at(0, {});
  const len = 156;
  const w = path.wall(0, -1) + 5;
  // the long one opposite the pits: three blocks with a gap to walk through
  for (let q = -1; q <= 1; q++) {
    const s = q * 54 - 6;
    path.at(s, o);
    stand(
      ctx,
      k,
      { x: o.x - o.sx * w, y: o.y, z: o.z - o.sz * w, nx: -o.sx, nz: -o.sz, len: len / 3 - 1 },
      { rows: low ? 10 : 15, trim: look.trim || '#8f1518' },
    );
  }
  for (const [i, p] of path.stands.entries()) {
    if (low && i > 2) break;
    stand(ctx, k, p, {
      rows: low ? 7 : 11 - (i % 2) * 2,
      roof: i % 3 !== 2,
      trim: ['#16264a', '#8f1518', '#1b1d21'][i % 3],
    });
  }
}

/* ================================ the pits ================================ */
function pits(ctx, k) {
  const { path, night, low, rnd, look, group, circles, lamps } = ctx;
  const { b, steel, plain, conc, ads, adMat, ribbons, signs, standing, std } = k;
  const { L, ds } = path;
  const wall = path.wall(0, 1);
  const bay = 8.4;
  const n = 14;
  const len = n * bay;
  const zc = -24;
  const x0 = -(wall + PITLANE); // where the garages open (x to the driver's left)
  /* the lane itself, along the back of the pit wall, with its lines */
  const lane = REAL.vm('track', { local: true, macro: 0.2 });
  const inLane = (a, e) => (i) => {
    const s = i * ds > L / 2 ? i * ds - L : i * ds;
    return s > path.pit.a - a && s < path.pit.b + e;
  };
  ribbons.add(
    lane,
    [
      [wall + 0.3, 0.05],
      [wall + 58, 0.05],
    ],
    { ul: 1.1, vl: 1.1, cast: false, keep: inLane(10, 10), color: () => [1.12, 1.1, 1.08] },
  );
  const line = (a, w, c) =>
    ribbons.add(
      plain,
      [
        [wall + a, 0.062],
        [wall + a + w, 0.062],
      ],
      { cast: false, keep: inLane(6, 6), color: () => c },
    );
  line(1.4, 0.12, [0.8, 0.8, 0.77]);
  line(5.4, 0.16, [0.8, 0.8, 0.77]);
  line(8.9, 0.12, [0.7, 0.06, 0.04]);
  onRoad(b, path, 0);
  /* the pit wall: screens and stools under a roof for every team */
  for (let q = 0; q < 5; q++) {
    const z = zc - len / 2 + 14 + q * 22;
    const x = -(wall + 1.5);
    const c = TEAMS[q];
    b.box(plain, x, 0.5, z, 1.1, 0.12, 5.4, '#2a2d31');
    b.box(plain, x + 0.35, 1.25, z, 0.5, 0.1, 5.2, '#e5e3dd');
    for (let e = -2; e <= 2; e++) {
      b.box(plain, x + 0.5, 1.62, z + e * 1.02, 0.06, 0.52, 0.86, '#101215');
      b.box(
        REAL.glowMat(night ? 1.6 : 0.8),
        x + 0.465,
        1.62,
        z + e * 1.02,
        0.02,
        0.44,
        0.78,
        e % 2 ? '#7fb0d8' : '#c8d6de',
      );
      b.cyl(steel, x - 0.4, 0.86, z + e * 1.02, 0.16, 0.16, 0.6, '#33373b', 8);
      if (rnd() < 0.75)
        standing.push([
          ...world(path, 0, x - 0.4, z + e * 1.02),
          PI / 2 + Math.atan2(path.TX[0], path.TZ[0]),
        ]);
    }
    b.box(plain, x, 2.75, z, 1.9, 0.14, 5.8, c);
    for (const e of [-2.7, 2.7]) b.box(steel, x - 0.5, 1.6, z + e, 0.08, 2.3, 0.08, '#d8dadb');
  }
  /* the garages */
  b.at(0, 0, zc);
  const F = REAL.vm('concreteFloor', { macro: 0.2 });
  const pl = REAL.vm('plaster', { foot: 0.3, macro: 0.1 });
  const win = REAL.sheet('window', night ? 1.4 : 0.5);
  const cell = (i) => {
    const [u, v] = [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 4];
    return [u + 0.004, v + 0.004, u + 0.246, v + 0.246];
  };
  const white = '#dcdad4';
  const [H, D] = [4.6, 14];
  for (let q = 0; q < n; q++) {
    const z = -len / 2 + (q + 0.5) * bay;
    const t = Math.floor(q / 3) % 5;
    const c = TEAMS[t];
    b.box(pl, x0, H / 2, z - bay / 2, 0.5, H, 0.5, white);
    b.quad(
      F,
      [x0, 0.07, z + bay / 2],
      [x0, 0.07, z - bay / 2],
      [x0 - 9, 0.07, z - bay / 2],
      [x0 - 9, 0.07, z + bay / 2],
      ['#a4a7aa', '#8f9296', '#b7b4ad'][t % 3],
    );
    // panels in the team's colours, tool chests, screens, tyres in their warmers
    b.box(plain, x0 - 8.6, H / 2, z, 0.1, H, bay, '#e9e8e4', 'x');
    b.box(plain, x0 - 8.5, 1.5, z, 0.06, 2.4, bay - 0.8, c);
    b.quad(
      signs.mat,
      [x0 - 8.46, 2.0, z + 1.9],
      [x0 - 8.46, 2.0, z - 1.9],
      [x0 - 8.46, 3.6, z - 1.9],
      [x0 - 8.46, 3.6, z + 1.9],
      null,
      signs.wide(t),
    );
    for (const f of [-1, 1]) b.box(plain, x0 - 4.4, H / 2, z + f * (bay / 2 - 0.12), 8.4, H, 0.12, '#dfddd7');
    for (const f of [-1, 1]) {
      const zz = z + f * (bay / 2 - 0.24);
      b.box(plain, x0 - 3.9, 1.2, zz, 6.4, 2.1, 0.08, '#1b1d21');
      b.box(plain, x0 - 3.9, 2.3, zz, 6.4, 0.12, 0.1, c);
      b.box(plain, x0 - 3.9, 0.7, zz - f * 0.3, 3.4, 1.2, 0.5, '#3a3e44');
      for (let e = 0; e < 3; e++)
        b.box(steel, x0 - 5.05 + e * 1.13, 0.7, zz - f * 0.56, 1.02, 1.1, 0.03, e === 1 ? c : '#565b61');
    }
    b.box(steel, x0 - 7.7, 0.55, z - 2.2, 0.8, 1.0, 2.6, '#8b1d20');
    b.box(steel, x0 - 7.7, 0.55, z + 1.2, 0.8, 1.0, 1.8, '#2c3034');
    b.box(plain, x0 - 7.6, 1.35, z + 1.2, 0.1, 0.55, 1.0, '#0f1114');
    b.box(REAL.glowMat(1), x0 - 7.54, 1.35, z + 1.2, 0.02, 0.47, 0.92, '#9cc4de');
    for (let e = 0; e < 4; e++)
      b.cyl(
        plain,
        x0 - 1.6 - (e % 2) * 0.75,
        0.36 + Math.floor(e / 2) * 0.66,
        z + bay / 2 - 0.85,
        0.32,
        0.32,
        0.6,
        c,
        14,
        0,
        PI / 2,
      );
    b.box(REAL.glowMat(night ? 5 : 2.6), x0 - 4.2, H - 0.3, z, 5.4, 0.05, 0.35, '#f3f8ff');
    b.quad(
      signs.mat,
      [x0 + 0.28, H - 0.02, z + 2.1],
      [x0 + 0.28, H - 0.02, z - 2.1],
      [x0 + 0.28, H + 1.0, z - 2.1],
      [x0 + 0.28, H + 1.0, z + 2.1],
      null,
      signs.wide(t),
    );
    // the marked places in front where a bike stops
    for (const f of [-1, 1])
      for (const [px, pz, w, d] of [
        [x0 + 2.4, z + f * 0.7, 4, 0.1],
        [x0 + 2.4, z + f * 3.3, 4, 0.1],
        [x0 + 4.4, z + f * 2, 0.1, 2.7],
        [x0 + 2.9, z + f * 2, 0.7, 0.08],
      ])
        b.quad(
          plain,
          [px + w / 2, 0.066, pz + d / 2],
          [px + w / 2, 0.066, pz - d / 2],
          [px - w / 2, 0.066, pz - d / 2],
          [px - w / 2, 0.066, pz + d / 2],
          '#c9c7c0',
        );
    // people at work
    for (let e = 0; e < (low ? 1 : 3); e++)
      if (rnd() < 0.8)
        standing.push([
          ...world(path, 0, x0 + 0.6 + rnd() * 2.6, zc + z + (rnd() - 0.5) * 6, 0.05),
          rnd() * 6.3,
        ]);
    // glass above, a balcony before it
    for (let e = 0; e < 3; e++) {
      const zz = z - bay / 2 + (e + 0.5) * (bay / 3);
      b.quad(
        win,
        [x0 - 2.6, H + 0.9, zz + bay / 6 - 0.06],
        [x0 - 2.6, H + 0.9, zz - bay / 6 + 0.06],
        [x0 - 2.6, H + 3.8, zz - bay / 6 + 0.06],
        [x0 - 2.6, H + 3.8, zz + bay / 6 - 0.06],
        null,
        cell(8 + ((q * 3 + e) % 6)),
      );
      b.quad(
        win,
        [x0 - 2.6, H + 4.6, zz + bay / 6 - 0.06],
        [x0 - 2.6, H + 4.6, zz - bay / 6 + 0.06],
        [x0 - 2.6, H + 7.3, zz - bay / 6 + 0.06],
        [x0 - 2.6, H + 7.3, zz + bay / 6 - 0.06],
        null,
        cell(8 + ((q * 5 + e * 2) % 6)),
      );
    }
  }
  b.box(pl, x0, H / 2, len / 2, 0.5, H, 0.5, white);
  b.box(conc, x0 - D / 2, H + 0.25, 0, D + 0.7, 0.5, len + 0.6, '#cfccc4');
  b.box(plain, x0 + 0.3, H + 0.55, 0, 0.12, 1.05, len + 0.6, look.trim || '#8f1518');
  b.box(pl, x0 - 2.75 - (D - 2.8) / 2, H + 4.1, 0, D - 2.9, 7.6, len, white, 'X');
  for (const y of [H + 0.5, H + 4.05, H + 7.55]) b.box(pl, x0 - 2.7, y + 0.12, 0, 0.2, 0.55, len, white);
  // the roof sweeps out over the lane
  const skin = REAL.vm('plain', { rough: 0.45, side: true });
  for (let e = 0; e < 8; e++) {
    const at = (t) => [x0 - D + t * (D + 6.4), H + 8.1 + 2.2 * Math.sin(t * 1.9) + 0.5 * t];
    const [p, q] = [at(e / 8), at((e + 1) / 8)];
    b.quad(
      skin,
      [q[0], q[1], len / 2 + 2],
      [q[0], q[1], -len / 2 - 2],
      [p[0], p[1], -len / 2 - 2],
      [p[0], p[1], len / 2 + 2],
      '#eceae4',
    );
    b.quad(
      skin,
      [p[0], p[1] - 0.3, len / 2 + 2],
      [p[0], p[1] - 0.3, -len / 2 - 2],
      [q[0], q[1] - 0.3, -len / 2 - 2],
      [q[0], q[1] - 0.3, len / 2 + 2],
      '#c7c5bf',
    );
  }
  b.box(plain, x0 + 6.4, H + 10.55, 0, 0.16, 0.5, len + 4, look.trim || '#8f1518');
  for (let z = -len / 2; z <= len / 2 + 0.1; z += bay * 2)
    b.bar(steel, [x0 - 1.4, H + 0.5, z], [x0 + 4.6, H + 10.1, z], 0.13, '#e2e3e2', 7);
  b.box(pl, x0 - D + 0.4, H / 2, 0, 0.4, H, len, white);
  b.bar(steel, [x0 + 0.24, H + 1.6, -len / 2], [x0 + 0.24, H + 1.6, len / 2], 0.04, '#d6dadc', 6);
  for (let q = 0; q < (low ? 30 : 90); q++)
    standing.push([
      ...world(path, 0, x0 - 0.4 - rnd() * 1.6, zc + (rnd() - 0.5) * (len - 4), H + 0.5),
      PI / 2 + (rnd() - 0.5) + yaw(path),
    ]);
  /* race control: a tower with a band of glass round its head */
  const tz = len / 2 + 9;
  b.box(pl, x0 - 6, 9, tz, 7, 18, 7, white);
  b.box(REAL.vm('plain', { rough: 0.08, metal: 0.6 }), x0 - 6, 16, tz, 9.4, 3, 9.4, '#1c2a33');
  b.box(conc, x0 - 6, 17.8, tz, 10.4, 0.6, 10.4, '#e4e1d9');
  b.box(conc, x0 - 6, 14.3, tz, 10, 0.5, 10, '#e4e1d9');
  b.bar(steel, [x0 - 6, 18, tz], [x0 - 6, 25, tz], 0.07, '#aeb3b6', 6);
  b.quad(
    signs.mat,
    [x0 - 2.46, 9, tz + 3],
    [x0 - 2.46, 9, tz - 3],
    [x0 - 2.46, 12, tz - 3],
    [x0 - 2.46, 12, tz + 3],
    null,
    signs.wide(5),
  );
  b.quad(
    adMat,
    [x0 - 2.46, 3.2, tz + 3.2],
    [x0 - 2.46, 3.2, tz - 3.2],
    [x0 - 2.46, 4.8, tz - 3.2],
    [x0 - 2.46, 4.8, tz + 3.2],
    null,
    ads.rect(5),
  );
  /* the big screen beyond it, turned to the long stand */
  const map = screenTex();
  const scr = std({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: night ? 1.1 : 0.85,
    roughness: 0.3,
    color: 0x333333,
  });
  k.screen = scr;
  bigScreen(b, k, x0 + 2, 0, tz + 22, PI / 2 + 0.25);
  /* the paddock: lorries side by side, the teams' houses of glass */
  const back = x0 - D;
  for (let q = 0; q < (low ? 7 : 13); q++)
    lorry(b, k, back - 15, -len / 2 + 6 + q * 8.6, -PI / 2, TEAMS[(q >> 1) % 6], (q >> 1) % 5);
  for (let q = 0; q < (low ? 3 : 6); q++) {
    const z = -len / 2 + 12 + q * 19;
    const c = TEAMS[q % 5];
    b.box(plain, back - 36, 3.3, z, 11, 6.6, 15, '#e4e2dc', 'y');
    b.box(REAL.vm('plain', { rough: 0.08, metal: 0.5 }), back - 30.4, 1.75, z, 0.3, 2.5, 13.6, '#22313a');
    b.box(REAL.vm('plain', { rough: 0.08, metal: 0.5 }), back - 30.4, 4.9, z, 0.3, 2.3, 13.6, '#22313a');
    b.box(plain, back - 30.2, 3.35, z, 0.4, 0.7, 15, c);
    b.box(plain, back - 36, 6.85, z, 11.6, 0.5, 15.6, c);
    for (let e = -1; e <= 1; e++) b.box(plain, back - 27.4, 2.8, z + e * 5, 0.09, 0.09, 4.2, '#d9dbdc');
    b.quad(
      REAL.vm('fabric', { side: true, tile: 0.7 }),
      [back - 25, 2.6, z + 6.6],
      [back - 25, 2.6, z - 6.6],
      [back - 30.2, 3.5, z - 6.6],
      [back - 30.2, 3.5, z + 6.6],
      '#efece4',
    );
    for (const e of [-6.4, 6.4])
      b.bar(steel, [back - 25, 0, z + e], [back - 25, 2.6, z + e], 0.05, '#d9dbdc', 6);
    for (let e = 0; e < (low ? 2 : 6); e++)
      standing.push([
        ...world(path, 0, back - 21 + rnd() * 5, zc + z + (rnd() - 0.5) * 14, 0.05),
        rnd() * 6.3,
      ]);
  }
  b.pop();
  b.pop();
  for (let s = path.pit.a; s <= path.pit.b; s += 22) {
    const o = path.at(s, {});
    for (const [q, r] of [
      [wall + 12, 16],
      [wall + 32, 22],
      [wall + 52, 20],
    ])
      circles.push([o.x + o.sx * q, o.z + o.sz * q, r]);
    if (night) {
      lamps.push({
        x: o.x + o.sx * (wall + 9),
        z: o.z + o.sz * (wall + 9),
        r: 20,
        power: 0.8,
        color: '#fff0da',
      });
      lamps.push({
        x: o.x + o.sx * (wall + 44),
        z: o.z + o.sz * (wall + 44),
        r: 24,
        power: 0.4,
        color: '#ffe2b8',
      });
    }
  }
  for (let s = zc - len / 2, q = 0; s <= zc + len / 2 + 1; s += len / 9, q++) {
    const p = world(path, 0, x0 - 4, s, H + 14.4);
    ctx.flagList.push([...p, 4.2, q]);
  }
  void group;
  return { x: x0, z: zc };
}
const yaw = (path, s = 0) => {
  const o = path.at(s, {});
  return Math.atan2(o.tx, o.tz);
};
/** A place in the frame of onRoad(path, s), as x, y, z in the world. */
function world(path, s, x, z, y = 0) {
  const o = path.at(s, {});
  return [o.x - o.sx * x + o.tx * z, o.y + y, o.z - o.sz * x + o.tz * z];
}
/** A lorry of the paddock, nose along +z. */
function lorry(b, { plain, steel, signs }, x, z, ry, c, team) {
  b.at(x, 0, z, ry);
  const P = REAL.vm('plain', { rough: 0.3 });
  b.box(P, 0, 2.55, -3.2, 2.5, 2.9, 13.2, c);
  b.box(P, 0, 1.0, -3.2, 2.42, 0.36, 13, '#23262a');
  for (const f of [-1, 1]) {
    const e = f > 0 ? [2.6, -9] : [-9, 2.6];
    b.quad(
      signs.mat,
      [f * 1.262, 1.9, e[0]],
      [f * 1.262, 1.9, e[1]],
      [f * 1.262, 3.6, e[1]],
      [f * 1.262, 3.6, e[0]],
      null,
      signs.wide(team),
    );
  }
  b.box(P, 0, 2.1, 5.2, 2.46, 2.7, 2.1, '#e9e7e1');
  b.box(P, 0, 3.6, 4.9, 2.3, 0.7, 1.5, '#e9e7e1');
  b.box(REAL.vm('plain', { rough: 0.08, metal: 0.5 }), 0, 2.55, 6.27, 2.2, 0.95, 0.06, '#1a242b');
  for (const f of [-1, 1])
    b.box(REAL.vm('plain', { rough: 0.08, metal: 0.5 }), f * 1.235, 2.55, 5.5, 0.03, 0.85, 1.1, '#1a242b');
  b.box(plain, 0, 0.95, 6.3, 2.44, 0.5, 0.2, '#33373b');
  for (const wz of [5.3, 1.6, -6.4, -7.7])
    for (const f of [-1, 1]) {
      b.cyl(plain, f * 1.05, 0.5, wz, 0.5, 0.5, 0.36, '#17181a', 18, 0, PI / 2);
      b.cyl(steel, f * 1.24, 0.5, wz, 0.27, 0.27, 0.02, '#a9adb0', 12, 0, PI / 2);
    }
  b.pop();
}
/** A screen on two legs, 9 m wide, its face towards +z before it is turned by ry. */
function bigScreen(b, { steel, plain, conc, screen }, x, y, z, ry) {
  b.at(x, y, z, ry);
  for (const f of [-1, 1]) {
    lattice(b, steel, f * 3.1, -0.9, 4.95, 0.42, '#4a4f55');
    b.box(conc, f * 3.1, 0.2, -0.9, 2, 1.4, 2, '#b4b0a6');
  }
  b.box(plain, 0, 6.2, -0.35, 9.5, 5.5, 0.6, '#101215');
  b.quad(screen, [-4.5, 3.66, 0], [4.5, 3.66, 0], [4.5, 8.72, 0], [-4.5, 8.72, 0]);
  b.pop();
}

/* ================================ over and beside the road ================================ */
/** A footbridge in the shape of half a tyre, sidewall letters and all, over a straight. */
function arch(ctx, k) {
  const { path, low } = ctx;
  const { b, conc } = k;
  const { M, ds, L, K } = path;
  let best = null;
  for (let i = 0; i < M; i += 8) {
    const s = i * ds;
    if (s < 260 || s > L - 320) continue;
    let bend = 0;
    for (let q = -24; q <= 24; q += 4) bend = Math.max(bend, Math.abs(K[(i + q + M) % M]));
    let w = 0;
    for (const q of [-4, 0, 4])
      w = Math.max(w, path.wall((i + q + M) % M, 1) + path.wall((i + q + M) % M, -1));
    if (bend > 1 / 420 || w > 46) continue;
    if (path.stands.some((p) => Math.abs(p.s - s) < p.len / 2 + 26)) continue;
    const score = w + bend * 3000;
    if (!best || score < best.score) best = { s, w, score, c: (path.wall(i, 1) - path.wall(i, -1)) / 2 };
  }
  if (!best) return;
  ctx.archAt = best.s;
  const tex = REAL.canvas(
    2048,
    256,
    (g, w, h) => {
      g.fillStyle = '#1b1c1e';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#2c2e31';
      g.lineWidth = 5;
      for (const y of [16, 30, h - 22, h - 36]) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      g.fillStyle = '#f0c62c';
      g.fillRect(0, h - 58, w, 9);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'italic 900 128px "Exo 2", system-ui, sans-serif';
      for (const [t, x] of [
        ['GRIPPA', 380],
        ['GRIPPA', 1024],
        ['GRIPPA', 1668],
      ])
        g.fillText(t, x, 112);
      const r = REAL.rng(3);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(${r() < 0.5 ? '120,116,108' : '0,0,0'},${r() * 0.14})`;
        g.fillRect(r() * w, r() * h, 20 + r() * 90, 1 + r() * 4);
      }
    },
    { aniso: 8 },
  );
  const face = k.std({ map: tex, roughness: 0.62 });
  const tread = REAL.vm('plain', { rough: 0.85 });
  const a = best.w / 2 + 2.6; // inside, across
  const h = 8.2; // and up
  const T = 2.5;
  const D = 5.2;
  onRoad(b, path, best.s, best.c);
  const n = low ? 26 : 48;
  const pt = (t, r) => {
    const q = PI * t;
    // flat sided near the ground, as a tyre pressed on the road
    return [Math.cos(q) * (a + r), Math.max(-0.6, Math.sin(q) ** 0.8 * (h + r))];
  };
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const [A, B] = [pt(t0, 0), pt(t1, 0)];
    const [C, E] = [pt(t1, T), pt(t0, T)];
    const f = (p, z) => [p[0], p[1], z];
    // t runs from the driver's left to the right
    b.quad(face, f(A, -D / 2), f(B, -D / 2), f(C, -D / 2), f(E, -D / 2), null, [t0, 0, t1, 1]);
    b.quad(face, f(B, D / 2), f(A, D / 2), f(E, D / 2), f(C, D / 2), null, [1 - t1, 0, 1 - t0, 1]);
    b.quad(tread, f(B, -D / 2), f(A, -D / 2), f(A, D / 2), f(B, D / 2), '#222326');
    // blocks of tread on the outside
    const w = D / 4;
    for (let q = 0; q < 4; q++) {
      const z = -D / 2 + q * w;
      const up = i % 2 === q % 2 ? 0.1 : 0;
      const [C2, E2] = [pt(t1, T + up), pt(t0, T + up)];
      b.quad(tread, f(E2, z), f(C2, z), f(C2, z + w), f(E2, z + w), up ? '#2a2b2e' : '#18191b');
    }
  }
  for (const q of [-1, 1]) b.box(conc, q * (a + T / 2), -0.6, 0, T + 1.6, 2, D + 1.4, '#bdb9b0');
  b.pop();
  const o = path.at(best.s, {});
  for (const q of [-1, 1]) {
    const lat = best.c + q * (a + T / 2);
    ctx.circles.push([o.x + o.sx * lat, o.z + o.sz * lat, 7]);
  }
}
/** Boards that count down to a corner, its number, screens and hoardings on legs. */
function roadside(ctx, k) {
  const { path, land, clearOf, circles, night, low, seed } = ctx;
  const { b, steel, plain, conc, signs, ads, adMat } = k;
  const { L, ds, M, VP, corners, PL, PR } = path;
  const post = (s, f, lat, row, w, up) => {
    const o = path.at(s, {});
    b.at(o.x + o.sx * f * lat, o.y, o.z + o.sz * f * lat, Math.atan2(-o.tx, -o.tz) + f * 0.12);
    for (const e of [-0.32, 0.32]) b.box(steel, e * w, up / 2 + 0.1, -0.04, 0.05, up + 0.3, 0.05, '#8d9296');
    b.box(plain, 0, up + w / 2, -0.03, w + 0.06, w + 0.06, 0.05, '#25282c');
    b.quad(
      signs.mat,
      [-w / 2, up, 0],
      [w / 2, up, 0],
      [w / 2, up + w, 0],
      [-w / 2, up + w, 0],
      null,
      signs.small(row),
    );
    b.pop();
  };
  for (const c of corners) {
    const f = -c.side;
    const from = VP[(c.a - Math.round(110 / ds) + M) % M] - VP[c.apex];
    const s = c.a * ds;
    const P = f > 0 ? PR : PL;
    if (from > 17)
      for (const [q, d] of [300, 200, 100, 50].entries()) {
        const at = s + 18 - d;
        if (at < 60 && at > -60) continue;
        // (none in the middle of the corner before)
        const i = path.idx(at);
        if (Math.abs(path.K[i]) > 1 / 220 || path.inPit(((at % L) + L) % L)) continue;
        post(at, f, Math.min(path.face(i, f) - 0.9, HW + P[i] + 2.4), q, 1.05, 0.35);
      }
    // its number, on the inside
    const i = c.apex;
    post(i * ds, c.side, Math.min(path.wall(i, c.side) - 0.7, HW + 5.2), 3 + c.no, 0.8, 0.45);
  }
  /* a screen near the busiest corner stand */
  for (const p of path.stands.slice(0, low ? 1 : 2)) {
    const lat = path.wall(p.i, -p.f) + 6;
    const o = path.at(p.s, {});
    const [x, z] = [o.x - o.sx * p.f * lat, o.z - o.sz * p.f * lat];
    if (!clearOf(x, z, 3) || path.outside(x, z) < 4.5) continue;
    bigScreen(b, k, x, o.y, z, Math.atan2(p.nx, p.nz));
    circles.push([x, z, 7]);
  }
  /* hoardings */
  let row = seed & 7;
  for (let s = 240, q = 0; s < L - 220; s += 265, q++) {
    const i = path.idx(s);
    const f = q % 2 ? 1 : -1;
    const w = 15;
    const lat = path.wall(i, f) + 9;
    const o = path.at(s, {});
    const [x, z] = [o.x + o.sx * f * lat, o.z + o.sz * f * lat];
    if (!clearOf(x, z, 8) || path.outside(x, z) < 8.5) continue;
    const y = land.height(x, z) - 0.2;
    b.at(x, y, z, Math.atan2(-o.tx * 0.75 - o.sx * f * 0.65, -o.tz * 0.75 - o.sz * f * 0.65));
    const [y0, h] = [3.6, w / 4];
    b.box(plain, 0, y0 + h / 2, -0.18, w + 0.4, h + 0.4, 0.3, '#2a2d31');
    b.quad(
      adMat,
      [-w / 2, y0, 0],
      [w / 2, y0, 0],
      [w / 2, y0 + h, 0],
      [-w / 2, y0 + h, 0],
      null,
      ads.rect(row++ % ads.rows),
    );
    for (const px of [-w * 0.33, 0, w * 0.33]) {
      b.box(steel, px, (y0 + h) / 2 - 1, -0.55, 0.28, y0 + h + 2, 0.32, '#5f656a');
      b.bar(steel, [px, 0, -2.8], [px, y0 + h * 0.6, -0.6], 0.08, '#5f656a', 5);
      b.box(conc, px, 0.1, -0.55, 1, 0.9, 1, '#b4b0a6');
    }
    b.pop();
    circles.push([x, z, 9]);
    if (night) ctx.lamps.push({ x, z, r: 9, power: 0.4, color: '#ffe9c8' });
  }
}
/** Marshals in orange at their posts, each with a panel of lights race.js can switch (green, yellow). */
function marshals(ctx, k) {
  const { path, clearOf, circles, night } = ctx;
  const { b, plain, steel, conc } = k;
  const { L, ds, corners } = path;
  const at = [];
  const want = corners.map((c) => (c.a + c.len) * ds + 26);
  for (let s = 90; s < L - 60; s += 150) if (!want.some((w) => Math.abs(w - s) < 110)) want.push(s);
  const people = [];
  for (const s of want.sort((p, q) => p - q)) {
    const i = path.idx(s);
    if (path.inPit(((s % L) + L) % L)) continue;
    for (const f of [path.K[path.idx(s - 30)] > 0 ? -1 : 1, path.K[path.idx(s - 30)] > 0 ? 1 : -1]) {
      const o = path.at(s, {});
      const lat = path.wall(i, f) + 2.1;
      const [x, z] = [o.x + o.sx * f * lat, o.z + o.sz * f * lat];
      if (path.outside(x, z) < 1.4 || !clearOf(x, z, 1)) continue;
      const ry = Math.atan2(-o.sx * f, -o.sz * f);
      b.at(x, o.y, z, ry);
      b.box(conc, 0, 0.1, 0, 3, 0.4, 2.2, '#a9a59b');
      b.box(REAL.vm('metalPlate', { macro: 0.1 }), 0, 0.85, 0.1, 2.6, 1.1, 1.8, '#d85a22');
      b.box(plain, 0, 2.75, 0.1, 3, 0.12, 2.6, '#e9e7e2');
      for (const e of [-1, 1])
        for (const g of [-0.75, 0.95]) b.box(steel, e * 1.25, 2.05, g, 0.06, 1.4, 0.06, '#d8dadb');
      b.pop();
      // the panel: on its own mast, turned to those who come
      const side = new V3(1.9, 0, 0.9).applyAxisAngle(UP, ry);
      const way = Math.atan2(-o.tx * 0.93 - o.sx * f * 0.36, -o.tz * 0.93 - o.sz * f * 0.36);
      b.at(x + side.x, o.y, z + side.z, way);
      b.cyl(steel, 0, 1.6, -0.16, 0.06, 0.06, 3.4, '#8d9296', 7);
      b.box(plain, 0, 2.95, -0.07, 1.3, 1.0, 0.14, '#0c0d0f');
      b.pop();
      at.push({
        s: ((s % L) + L) % L,
        m: new THREE.Matrix4().makeRotationY(way).setPosition(x + side.x, o.y + 2.95, z + side.z),
      });
      const v = new V3(-0.7, 0, 0.2).applyAxisAngle(UP, ry);
      people.push([x + v.x, o.y + 0.3, z + v.z, ry]);
      if (f > 0 === at.length % 2 > 0) people.push([x - v.x, o.y + 0.3, z - v.z * 0.2, ry + 0.4]);
      circles.push([x, z, 3.5]);
      break;
    }
  }
  k.standing.push(...people);
  if (!at.length) return null;
  const mat = new THREE.MeshBasicMaterial({ map: panelTex() });
  const im = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.16, 0.86).translate(0, 0, 0.012),
    mat,
    at.length,
  );
  const off = new THREE.Color(0.02, 0.022, 0.02);
  at.forEach((p, i) => {
    im.setMatrixAt(i, p.m);
    im.setColorAt(i, off);
  });
  im.frustumCulled = false;
  im.userData.live = true;
  ctx.group.add(im);
  const bright = night ? 3.2 : 2.2;
  const cols = {
    off,
    green: new THREE.Color(0.05, 1, 0.12).multiplyScalar(bright),
    yellow: new THREE.Color(1, 0.62, 0.02).multiplyScalar(bright),
    red: new THREE.Color(1, 0.04, 0.02).multiplyScalar(bright),
    white: new THREE.Color(1, 1, 1).multiplyScalar(bright * 0.8),
  };
  return {
    at: at.map((p) => p.s),
    set(i, name) {
      im.setColorAt(i, cols[name] || off);
      im.instanceColor.needsUpdate = true;
    },
  };
}
const panelTex = () =>
  REAL.canvas(128, 96, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    for (let y = 3; y < h; y += 6)
      for (let x = 3; x < w; x += 6) {
        g.beginPath();
        g.arc(x, y, 2.3, 0, 7);
        g.fill();
      }
  });
/** Masts with banks of lamps, for a race at night. */
function floodlights(ctx, k) {
  const { path, lamps, low } = ctx;
  const { steel, plain } = k;
  const { L } = path;
  const list = [];
  const step = 34;
  for (let s = 10, q = 0; s < L - 10; s += step, q++) {
    const i = path.idx(s);
    const f = q % 2 ? 1 : -1;
    const o = path.at(s, {});
    // the light falls on the road itself, wherever the mast has to stand
    for (const e of [-1, 1])
      lamps.push({ x: o.x + o.sx * 3.4 * e, z: o.z + o.sz * 3.4 * e, r: 25, power: 0.62, color: '#fff2dc' });
    const w = path.wall(i, f);
    if (w > 16)
      lamps.push({
        x: o.x + o.sx * f * (w - 6),
        z: o.z + o.sz * f * (w - 6),
        r: 17,
        power: 0.4,
        color: '#ffeccc',
      });
    if (f > 0 && path.inPit(s)) continue;
    const lat = w + 1.5;
    const [x, z] = [o.x + o.sx * f * lat, o.z + o.sz * f * lat];
    if (path.outside(x, z) < 1) continue;
    list.push({ x, y: o.y, z, r: Math.atan2(-o.sx * f, -o.sz * f), s: 1 });
    ctx.circles.push([x, z, 2]);
  }
  const b = new REAL.Batch();
  const c = '#5a6067';
  b.cyl(steel, 0, 0.5, 0, 0.26, 0.26, 1.2, c, 10);
  b.cyl(steel, 0, 7.4, 0, 0.17, 0.1, 13.6, c, low ? 7 : 10);
  b.bar(steel, [-1.5, 14, 0.2], [1.5, 14, 0.2], 0.07, c, 6);
  b.bar(steel, [-1.5, 13.2, 0.3], [1.5, 13.2, 0.3], 0.07, c, 6);
  for (const y of [14.15, 13.35])
    for (let q = -1; q <= 1; q++) {
      b.at(q * 1.05, y, 0.4, 0, 0.62);
      b.box(plain, 0, 0, 0, 0.82, 0.56, 0.22, '#2a2e33');
      b.box(REAL.glowMat(11), 0, 0, 0.12, 0.7, 0.44, 0.02, '#fff3dd');
      b.pop();
    }
  for (const o of b.build().children)
    ctx.placeInst(o.geometry, o.material, list, { shadow: false, cell: 500, keep: true });
}
/** Those without a seat: on the grass banks outside the corners, some with a flag. */
function banks(ctx, k) {
  const { path, land, rnd, low, city, clearOf } = ctx;
  if (city) return;
  const { ds, corners } = path;
  const all = [];
  for (const c of corners) {
    const f = -c.side;
    const n = low ? 9 : 46;
    for (let q = 0; q < n; q++) {
      const s = (c.a + rnd() * c.len) * ds + (rnd() - 0.5) * 60;
      const i = path.idx(s);
      const lat = path.wall(i, f) + 6.5 + rnd() ** 1.5 * 20;
      const o = path.at(s, {});
      const [x, z] = [o.x + o.sx * f * lat, o.z + o.sz * f * lat];
      if (land.about(x, z).out < 6 || !clearOf(x, z, 0.5)) continue;
      const y = land.height(x, z);
      if (Math.abs(y - o.y) > 9) continue;
      all.push([x, y - 0.03, z, Math.atan2(-o.sx * f, -o.sz * f) + (rnd() - 0.5) * 0.6]);
      if (rnd() < 0.09) ctx.flagList.push([x + 0.4, y + 3, z, 2.9, Math.floor(rnd() * 7)]);
    }
  }
  if (all.length) ctx.group.add(crowd(all, { stand: true, seed: 21, low: true }));
}
