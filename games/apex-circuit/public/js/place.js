// What people have built round the road: pits, garages, start lights, grandstands and those who sit in them, boards,
// a bridge, marshals, lorries in the paddock and cars in the car park. All of it is still, but for flags, lights and
// the crowd, so it is joined into few meshes.
import { HALF, clamp, lerp, mulberry } from './track.js';
import { TEAMS } from './livery.js';
/* global REAL, HUMAN */
const V3 = THREE.Vector3;
const PI = Math.PI;
const V = (x, y, z) => new V3(x, y, z);

/* ---------------- printed things: boards, numbers, screens ---------------- */
const NAMES = [
  ['VELOCE', '#c3151c', '#ffffff', 'TYRES'],
  ['TORQUE OIL', '#f2b705', '#15161a', ''],
  ['KESTREL', '#0d2340', '#f2efe8', 'WATCHES'],
  ['HILLCREST', '#f4f3ee', '#c3151c', 'CIRCUIT'],
  ['NORDLYS', '#0c6ea8', '#ffffff', 'ENERGY'],
  ['MERIDIAN', '#15161a', '#e9e6dd', 'AUDIO'],
  ['ARGENT', '#d9dcdf', '#1a2a52', 'BANK'],
  ['PIKE & SONS', '#0d6b4a', '#f0e6c8', ''],
];
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
let sheet = null;
function boards() {
  if (sheet) return sheet;
  const map = REAL.canvas(
    1024,
    1536,
    (g, w) => {
      NAMES.forEach(([t, bg, ink, sub], k) => {
        const y = k * 128;
        g.fillStyle = bg;
        g.fillRect(0, y, w, 128);
        g.fillStyle = ink;
        g.textBaseline = 'middle';
        g.textAlign = 'center';
        g.font = `italic 800 112px ${FONT}`;
        const wide = Math.min(620, g.measureText(t).width);
        for (const x of sub ? [w * 0.4] : [w * 0.5]) g.fillText(t, x, y + 68, 620);
        if (sub) {
          g.font = `600 58px ${FONT}`;
          g.fillText(sub, w * 0.4 + wide / 2 + 130, y + 78, 220);
        }
        g.globalAlpha = 0.85;
        g.fillRect(28, y + 26, 10, 76);
        g.fillRect(w - 38, y + 26, 10, 76);
        g.globalAlpha = 1;
        // a little dirt from the road
        const q = g.createLinearGradient(0, y + 70, 0, y + 128);
        q.addColorStop(0, 'rgba(70,62,50,0)');
        q.addColorStop(1, 'rgba(70,62,50,.35)');
        g.fillStyle = q;
        g.fillRect(0, y + 70, w, 58);
      });
      // distance boards, garage numbers
      ['150', '100', '50', 'PIT'].forEach((t, k) => {
        g.fillStyle = '#f2f1ec';
        g.fillRect(k * 256, 1024, 256, 256);
        g.fillStyle = '#15161a';
        g.font = `800 ${t.length > 2 ? 150 : 180}px ${FONT}`;
        g.textAlign = 'center';
        g.fillText(t, k * 256 + 128, 1160);
        g.fillStyle = '#c3151c';
        g.fillRect(k * 256, 1024, 256, 22);
        g.fillRect(k * 256, 1258, 256, 22);
      });
      TEAMS.concat(TEAMS)
        .slice(0, 16)
        .forEach((t, k) => {
          const [x, y] = [(k % 8) * 128, 1280 + Math.floor(k / 8) * 128];
          g.fillStyle = k > 8 ? '#26282c' : t.a;
          g.fillRect(x, y, 128, 128);
          g.fillStyle = k > 8 ? '#dfe1e4' : t.b;
          g.font = `italic 800 84px ${FONT}`;
          g.textAlign = 'center';
          g.fillText(String(k + 1), x + 60, y + 68);
        });
    },
    { srgb: true },
  );
  map.anisotropy = REAL.LOW ? 2 : 8;
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, vertexColors: true });
  m.name = 'boards';
  sheet = REAL.patch(m, {});
  return sheet;
}
const H = 1536;
const uvName = (k) => [0.002, 1 - (k * 128 + 127) / H, 0.998, 1 - (k * 128 + 1) / H];
const uvSign = (k) => [(k * 256 + 2) / 1024, 1 - 1278 / H, (k * 256 + 254) / 1024, 1 - 1026 / H];
const uvBay = (k) => [
  ((k % 8) * 128 + 2) / 1024,
  1 - (1406 + Math.floor(k / 8) * 128) / H,
  ((k % 8) * 128 + 126) / 1024,
  1 - (1282 + Math.floor(k / 8) * 128) / H,
];

/** An upright sheet at x that looks towards -x. */
const face = (b, m, x, y0, y1, z0, z1, color, uv) =>
  b.quad(m, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], color, uv);
const PL = (r = 0.6, m = 0) => REAL.vm('plain', { rough: r, metal: m });
const glass = () => PL(0.07, 0.92);

/** Cloth that moves in the wind: x along the flag from its pole. */
let cloth = null;
function clothMat() {
  if (cloth) return cloth;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.flT = REAL.U.time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float flT;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
float flW = sin( flT * 6.0 - uv.x * 5.0 + position.x * 0.7 + position.z * 0.9 ) * 0.16 + sin( flT * 9.7 - uv.x * 9.0 + position.z ) * 0.05;
transformed.xz += normal.xz * flW * uv.x; transformed.y += flW * 0.25 * uv.x;`,
      );
  };
  m.customProgramCacheKey = () => 'cloth';
  m.userData.noShadow = true;
  cloth = REAL.patch(m, {});
  return cloth;
}
function flag(b, x, y, z, ry, w, h, colors) {
  const M = clothMat();
  b.at(x, y, z, ry);
  const n = 8;
  const rows = colors.length;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < rows; k++) {
      const [x0, x1] = [(i / n) * w, ((i + 1) / n) * w];
      const [y0, y1] = [h * (1 - (k + 1) / rows), h * (1 - k / rows)];
      b.quad(M, [x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], colors[k], [i / n, 0, (i + 1) / n, 1]);
    }
  b.pop();
}
const truss = (b, m, A, B, w, color, step = 1.1) => {
  // a square lattice beam from A to B (level, along x)
  const [x0, y, z] = A;
  const x1 = B[0];
  const h = w / 2;
  for (const [dy, dz] of [
    [-h, -h],
    [h, -h],
    [-h, h],
    [h, h],
  ])
    b.bar(m, [x0, y + dy, z + dz], [x1, y + dy, z + dz], 0.045, color, 6);
  const n = Math.max(1, Math.round(Math.abs(x1 - x0) / step));
  for (let i = 0; i < n; i++) {
    const [a, c] = [lerp(x0, x1, i / n), lerp(x0, x1, (i + 1) / n)];
    const s = i % 2 ? 1 : -1;
    for (const d of [-h, h]) {
      b.bar(m, [a, y - h * s, z + d], [c, y + h * s, z + d], 0.024, color, 4);
      b.bar(m, [a, y + d, z - h * s], [c, y + d, z + h * s], 0.024, color, 4);
    }
  }
};

/* ================================ people ================================ */
const LIVELY = [0xb3202a, 0x1f4f9c, 0xe8e4da, 0x2f7d57, 0xd97a1e, 0x202227, 0x86b7d6, 0xd9b63c];
const PLAIN = [0x2a2d33, 0xe6e3da, 0x5a6068, 0x31435f, 0x8d8674, 0x9a2b2b, 0xf2f0ea];
function guest(rnd) {
  const one = (l) => l[Math.floor(rnd() * l.length)];
  const L = HUMAN.random();
  const fem = L.body === 'f';
  L.top = one(fem ? ['tee', 'tank', 'dress', 'polo', 'hoodie'] : ['tee', 'tee', 'polo', 'hoodie', 'jacket']);
  L.topCol = one(rnd() < 0.5 ? LIVELY : PLAIN);
  L.bottom = one(['jeans', 'shorts', 'trousers', 'jeans']);
  L.botCol = one([0x2c3f63, 0x3a3d42, 0xb9a98a, 0x22252a, 0x5b6b85]);
  L.shoes = 'sneakers';
  L.hat = rnd() < 0.45 ? 'cap' : 'none';
  L.hatCol = one([0xb3202a, 0x202227, 0xf2f0ea, 0x1f4f9c, 0xd9b63c]);
  return L;
}
function worker(color, hat = 'cap') {
  const L = HUMAN.random();
  L.top = 'jacket';
  L.topCol = color;
  L.bottom = 'trousers';
  L.botCol = color;
  L.shoes = 'boots';
  L.hat = hat;
  L.hatCol = color;
  return L;
}
const HOP = { t: { value: 0 }, heat: { value: 0 } };
let hopping = false;
/** People with an aHop (when in the wave they jump) get off their feet when it gets loud. */
function teachToHop() {
  if (hopping) return;
  hopping = true;
  for (const m of HUMAN.mats) {
    const before = m.onBeforeCompile;
    const key = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      if (before) before.call(this, sh, r);
      sh.uniforms.hopT = HOP.t;
      sh.uniforms.hopH = HOP.heat;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aHop; uniform float hopT, hopH;')
        .replace(
          '#include <project_vertex>',
          'transformed.y += step( 0.001, aHop ) * max( 0.0, sin( hopT * ( 6.0 + fract( aHop * 7.0 ) * 3.0 ) + aHop * 6.283 ) ) * 0.24 * hopH;\n#include <project_vertex>',
        );
    };
    m.customProgramCacheKey = function () {
      return `${key ? key.call(this) : ''}hop`;
    };
    m.needsUpdate = true;
  }
}

/* ================================ a grandstand ================================ */
const ROWS = 13;
const RD = 0.85;
const RH = 0.4;
/** Built in its own frame: x along the road, z away from it, its front row at z 0. Gives the places to sit. */
function stand(b, L, { color = '#1f3f7a', roof = true, sign = 0 } = {}) {
  const conc = REAL.vm('concrete', { tile: 2.4, macro: 0.25, foot: 0.5 });
  const steel = REAL.vm('steel', { rough: 0.5, metal: 0.5 });
  const seat = PL(0.45);
  const front = 1.5;
  const y = (k) => front + k * RH;
  const X = L / 2;
  const back = ROWS * RD + 1.6;
  const top = y(ROWS - 1);
  /* steps */
  for (let k = 0; k < ROWS; k++) {
    const z = k * RD;
    b.quad(
      conc,
      [-X, k ? y(k - 1) : -1, z],
      [-X, y(k), z],
      [X, y(k), z],
      [X, k ? y(k - 1) : -1, z],
      '#b9b6ae',
    );
    b.quad(conc, [-X, y(k), z], [-X, y(k), z + RD], [X, y(k), z + RD], [X, y(k), z], '#a8a59c');
  }
  b.box(conc, 0, top, ROWS * RD + 0.8, L, 0.2, 1.6, '#aaa79e');
  // the ends and the back
  for (const s of [-1, 1])
    for (let k = 0; k < ROWS; k++)
      b.box(
        conc,
        s * (X + 0.1),
        (y(k) + 0.9) / 2 - 0.5,
        k * RD + RD / 2,
        0.2,
        y(k) + 1.9,
        RD,
        '#b5b2a9',
        'y',
      );
  b.box(
    REAL.vm('metalSheet', { macro: 0.2, foot: 0.5 }),
    0,
    top / 2 + 0.1,
    back,
    L + 0.4,
    top + 2.2,
    0.15,
    '#9ba1a5',
    'y',
  );
  for (let i = 0; i < Math.round(L / 5); i++) {
    // doors and lit ways through, seen from behind
    const x = -X + 2.5 + i * 5;
    b.box(PL(0.8), x, 1.1, back + 0.09, 1.8, 2.3, 0.05, i % 3 ? '#2b2e33' : '#0f1012');
  }
  b.box(boards(), 0, front - 0.62, -0.06, L, 1.0, 0.05, '#ffffff', 'xXyYzZ');
  const n = Math.round(L / 8);
  for (let i = 0; i < n; i++) {
    const w = L / n;
    const x = -X + i * w;
    b.quad(
      boards(),
      [x + w, front - 1.12, -0.05],
      [x, front - 1.12, -0.05],
      [x, front - 0.12, -0.05],
      [x + w, front - 0.12, -0.05],
      '#ffffff',
      uvName((i + sign) % 8),
    );
  }
  /* seats */
  const spots = [];
  const aisle = L > 32 ? [-L / 4, L / 4] : [0];
  for (let k = 0; k < ROWS; k++) {
    for (let x = -X + 0.4; x < X - 0.2; x += 0.54) {
      if (aisle.some((a) => Math.abs(x - a) < 0.75)) continue;
      const v = REAL.hash(Math.round(x * 20), k);
      const c = v < 0.03 ? '#cfcdc6' : color;
      const z = k * RD + 0.5;
      b.quad(
        seat,
        [x - 0.22, y(k) + 0.42, z - 0.2],
        [x - 0.22, y(k) + 0.42, z + 0.2],
        [x + 0.22, y(k) + 0.42, z + 0.2],
        [x + 0.22, y(k) + 0.42, z - 0.2],
        c,
      );
      b.quad(
        seat,
        [x + 0.22, y(k) + 0.42, z + 0.2],
        [x - 0.22, y(k) + 0.42, z + 0.2],
        [x - 0.22, y(k) + 0.82, z + 0.28],
        [x + 0.22, y(k) + 0.82, z + 0.28],
        c,
      );
      spots.push([x, y(k), k * RD]);
    }
    for (const a of aisle)
      b.box(conc, a, y(k) + RH / 4, k * RD + RD - 0.2, 1.2, RH / 2, 0.4, '#d6c98f', 'yZ');
  }
  // rails in front
  for (const h of [0.5, 0.95]) b.bar(steel, [-X, front + h, 0.02], [X, front + h, 0.02], 0.022, '#c9cccd', 5);
  for (let x = -X; x <= X + 0.01; x += L / Math.round(L / 2))
    b.bar(steel, [x, front, 0.02], [x, front + 0.95, 0.02], 0.02, '#c9cccd', 5);
  /* a roof on ribs that lean out over the seats */
  if (roof) {
    const [ZF, ZB, YF, YB] = [-1.4, back + 0.3, top + 5.0, top + 3.6];
    const ry = (z) => YF + ((z - ZF) / (ZB - ZF)) * (YB - YF);
    const m = Math.round(L / 6);
    for (let i = 0; i <= m; i++) {
      const x = -X + (i / m) * L;
      b.box(steel, x, YB / 2, back - 0.1, 0.24, YB, 0.34, '#dfe2e3');
      b.bar(steel, [x, top + 0.8, back - 0.2], [x, ry(ZF + 3.4) - 0.12, ZF + 3.4], 0.07, '#dfe2e3', 7);
      for (const s of [-0.07, 0.07]) {
        const q = [
          [x + s, ry(ZF) - 0.16, ZF],
          [x + s, ry(back) - 0.55, back],
          [x + s, ry(back) - 0.04, back],
          [x + s, ry(ZF) - 0.04, ZF],
        ];
        b.quad(steel, ...(s > 0 ? q.slice().reverse() : q), '#dfe2e3');
      }
    }
    const R = X + 0.8;
    const M = REAL.vm('metalSheet', { macro: 0.2 });
    b.quad(M, [R, YF, ZF], [-R, YF, ZF], [-R, YB, ZB], [R, YB, ZB], '#d5d8d9', [0, 0, 20, 6]);
    b.quad(
      M,
      [-R, YF - 0.04, ZF],
      [R, YF - 0.04, ZF],
      [R, YB - 0.04, ZB],
      [-R, YB - 0.04, ZB],
      '#c4c8ca',
      [0, 0, 20, 6],
    );
    b.box(PL(0.4), 0, YF - 0.12, ZF, R * 2, 0.6, 0.08, color);
    for (let i = 0; i < Math.round(L / 9); i++) {
      const x = -X + 4.5 + i * 9;
      b.cyl(PL(0.4, 0.4), x, YF + 1.4, ZF + 0.3, 0.035, 0.025, 2.8, '#e6e8e8', 6);
      const t = TEAMS[(i * 2 + sign) % TEAMS.length];
      flag(b, x, YF + 1.8, ZF + 0.3, 0.5, 1.5, 0.95, [t.a, t.b, t.a]);
    }
  }
  return spots;
}

/* ================================ all of it ================================ */
export function furnish(G, sect, kind, { low, scene }) {
  const { T } = G;
  const { N, DS } = T;
  const rnd = mulberry(31);
  const busy = []; // circles nobody plants trees in: x, z, r
  const at = (s) => {
    // the stretch a place belongs to
    const i = T.at(s);
    return sect.find((g) => i >= g.userData.from && i < g.userData.to) || sect[sect.length - 1];
  };
  /** Puts what draw(b) makes at s, lat, turned with the road (z along it, x to the left). */
  const here = (s, lat, up, draw, turn = 0) => {
    const p = G.spot(s, lat, up);
    const b = at(s).userData.b;
    b.at(p.x, p.y, p.z, p.yaw + turn);
    draw(b, p);
    b.pop();
    return p;
  };
  const steel = REAL.vm('steel', { rough: 0.5, metal: 0.5 });
  const paint = REAL.linePaint();
  const V0 = T.speeds({ mu: 1.24, cl: 0.0014, brake: 11 });
  const people = []; // [look, pose, x, y, z, ry]
  const person = (s, lat, look, pose, face, up = 0) => {
    const p = G.spot(s, lat, up);
    people.push([look, pose, p.x, p.y, p.z, p.yaw + face, at(s)]);
  };

  /* ---------- lines on the road ---------- */
  const lay = (s0, s1, l0, l1, color = '#dedbd2') => {
    // a painted box that follows the road
    const n = Math.max(1, Math.ceil((s1 - s0) / 1.5));
    const b = at((s0 + s1) / 2).userData.b;
    for (let k = 0; k < n; k++) {
      const [a, c] = [lerp(s0, s1, k / n), lerp(s0, s1, (k + 1) / n)];
      const P = (s, lat) => {
        const f = s / DS;
        const i = ((Math.floor(f) % N) + N) % N;
        const t = f - Math.floor(f);
        const j = (i + 1) % N;
        const m = (A) => lerp(A[i], A[j], t);
        return [m(T.PX) + m(T.LX) * lat, m(T.PY) - m(T.BANK) * lat + 0.012, m(T.PZ) + m(T.LZ) * lat];
      };
      b.quad(paint, P(a, l0), P(a, l1), P(c, l1), P(c, l0), color, [l0 / 2.2, a / 2.2, l1 / 2.2, c / 2.2]);
    }
  };
  lay(-0.25, 0.25, 6.2, -6.2);
  for (let k = 0; k < 14; k++) {
    const s = -7 - k * 8 + 2.75;
    const l = k % 2 ? -2.9 : 2.9;
    lay(s - 0.16, s, l + 1.3, l - 1.3);
    for (const e of [1.3, -1.18]) lay(s - 1.1, s - 0.16, l + e, l + e - 0.12);
  }

  /* ---------- pits ---------- */
  const BAY = 12;
  const S0 = -96;
  const BAYS = low ? 14 : 18;
  {
    const tar = REAL.vm('tarmac', { tile: 1.9, macro: 0.2, color: '#b4b4b6' });
    const floorC = REAL.vm('concreteFloor', { tile: 3, macro: 0.2 });
    // the lane, level with the edge of the road
    const [a, z] = [T.pit.from * DS + 6, T.pit.to * DS - 4];
    for (let s = a; s < z; s += 6) {
      const e = Math.min(z, s + 6);
      const [p, q] = [G.spot(s, 0), G.spot(e, 0)];
      const b = at(s + 1).userData.b;
      const P = (o, lat) => [
        T.PX[o.i] + T.LX[o.i] * lat,
        G.beside(o.i, 11) + 0.03,
        T.PZ[o.i] + T.LZ[o.i] * lat,
      ];
      const inside = s > S0 - 16 && s < S0 + BAYS * BAY + 10;
      const wide = inside
        ? 24.2
        : lerp(17, 24, clamp(1 - Math.max(S0 - 16 - s, s - S0 - BAYS * BAY - 10) / 40, 0, 1));
      b.quad(tar, P(p, 10.5), P(q, 10.5), P(q, wide), P(p, wide), '#ffffff');
      const up = 0.012;
      const Q = (o, lat) => {
        const v = P(o, lat);
        v[1] += up;
        return v;
      };
      b.quad(paint, Q(p, 16.2), Q(q, 16.2), Q(q, 16.35), Q(p, 16.35), '#dedbd2', [0, 0, 0.1, 2.6]);
      if (inside) b.quad(tar, P(p, 24.1), P(q, 24.1), P(q, 62), P(p, 62), '#e2e0da');
      busy.push([p.x + T.LX[p.i] * 24, p.z + T.LZ[p.i] * 24, 12]);
      if (inside) for (const l of [44, 60]) busy.push([p.x + T.LX[p.i] * l, p.z + T.LZ[p.i] * l, 13]);
    }
    for (let k = 0; k < BAYS; k++) {
      const s = S0 + (k + 0.5) * BAY;
      const p = G.spot(s, 0);
      const y = G.beside(p.i, 11) - G.spot(s, 24).y + 0.03;
      const team = TEAMS[k % TEAMS.length];
      const own = k < TEAMS.length;
      // in this frame: x away from the road, z along it
      here(s, 24.2, y, (b) => {
        const W = PL(0.7);
        const w = BAY / 2;
        const deep = 13;
        // floor, inside walls, ceiling with lights
        b.box(floorC, deep / 2, 0.02, 0, deep, 0.08, BAY, own ? '#dfe0e0' : '#b9b8b4', 'y');
        for (const sd of [-1, 1]) {
          const open = (k + (sd > 0 ? 1 : 0)) % 4 !== 3 && own;
          const z = sd * 3;
          // pillars
          b.box(W, 0.15, 2.1, sd * 5.8, 0.3, 4.2, 0.42, '#e3e4e4', 'y');
          if (open) {
            face(b, W, 8, 0, 3.6, z - 2.9, z + 2.9, '#cfd2d4');
            face(b, PL(0.5), 7.96, 0, 1.1, z - 2.9, z + 2.9, team.a);
            face(b, boards(), 7.94, 1.5, 1.98, z - 1.9, z + 1.9, '#ffffff', uvName((k + 3) % 8));
            for (const o of [-2.95, 2.95]) b.box(W, 4, 1.8, z + o, 8, 3.6, 0.1, '#c4c7c9', 'yY');
            b.quad(W, [0, 3.6, z - 2.9], [8, 3.6, z - 2.9], [8, 3.6, z + 2.9], [0, 3.6, z + 2.9], '#9ea2a5');
            for (const l of [1.6, 4.2]) b.box(REAL.glowMat(2.2), l, 3.56, z, 0.22, 0.05, 4.6, '#eef4ff');
            // tool chests, tyres on racks, a trolley
            b.box(PL(0.35, 0.3), 6.9, 0.55, z + 1.6, 0.6, 1.0, 1.7, team.b);
            b.box(PL(0.35, 0.3), 6.9, 0.55, z - 1.4, 0.6, 1.0, 1.3, team.a);
            for (let q = 0; q < 4; q++)
              b.cyl(
                PL(0.9),
                1.6 + (q % 2) * 0.75,
                0.18 + Math.floor(q / 2) * 0.3,
                z + 2.3,
                0.33,
                0.33,
                0.28,
                '#1a1a1b',
                12,
              );
          } else {
            face(
              b,
              REAL.vm('shutter', { macro: 0.2 }),
              0.2,
              0,
              3.7,
              z - 2.8,
              z + 2.8,
              '#c9cdd0',
              [0, 0, 3.4, 2.3],
            );
          }
          face(b, W, 0, 3.6, 4.3, z - 3, z + 3, own ? team.a : '#d9dbdc');
          face(
            b,
            boards(),
            -0.02,
            3.68,
            4.24,
            z - 0.3,
            z + 0.3,
            '#ffffff',
            uvBay((k * 2 + (sd > 0 ? 1 : 0)) % 16),
          );
        }
        b.box(W, 0, 2.1, 0, 0.35, 4.2, 0.3, '#e3e4e4', 'y');
        // the shell behind and above
        b.box(W, deep, 4.3, 0, 0.2, 8.6, BAY, '#c9cccd', 'yY');
        b.box(W, deep / 2 - 0.8, 4.4, 0, deep + 1.6, 0.26, BAY, '#c3c6c7');
        // glass upstairs with a gallery before it
        face(b, glass(), 1.4, 4.5, 7.5, -w, w, '#4c6270');
        for (let q = 0; q <= 6; q++)
          b.box(PL(0.4, 0.4), 1.36, 6, -w + q * 2, 0.09, 3, 0.06, '#d9dcdd', 'yYX');
        b.box(PL(0.4, 0.4), 1.36, 5.4, 0, 0.09, 0.05, BAY, '#d9dcdd', 'zZX');
        for (const h of [0.5, 1.05])
          b.bar(steel, [-1.5, 4.5 + h, -w], [-1.5, 4.5 + h, w], 0.022, '#c9cccd', 5);
        for (let q = 0; q < 6; q++)
          b.bar(steel, [-1.5, 4.5, -w + q * 2], [-1.5, 5.55, -w + q * 2], 0.02, '#c9cccd', 5);
        // roof with a deep, thin edge
        b.box(W, deep / 2 - 1.2, 7.75, 0, deep + 3.6, 0.3, BAY, '#c9cbcc');
        b.box(PL(0.4), -3.02, 7.75, 0, 0.06, 0.34, BAY, '#c3151c');
        if (k % 3 === 1) REAL.acUnit(b, 8, 7.9, 1, 0, 1.4);
        if (k % 6 === 0) {
          b.cyl(PL(0.4, 0.4), -2.6, 9.6, 0, 0.05, 0.035, 3.6, '#e6e8e8', 7);
          flag(b, -2.6, 10.1, 0, 0.9, 2, 1.25, [team.a, team.b, team.c]);
        }
        // the end walls
        if (k === 0 || k === BAYS - 1) {
          const zz = k ? w : -w;
          b.box(W, deep / 2, 4, zz, deep, 8, 0.2, '#d9dbdc', 'y');
        }
      });
      // the stand where the team sits, at the pit wall
      if (k % 2 === 0 && own)
        here(s, 11.6, 0.03, (b) => {
          b.box(PL(0.5), 0, 0.5, 0, 0.7, 1, 3.4, '#1b1d21');
          b.box(PL(0.5), -0.1, 1.35, 0, 0.1, 0.62, 3.2, '#0c0d0f');
          for (let q = 0; q < 4; q++)
            b.box(
              REAL.glowMat(1.1),
              -0.03,
              1.38,
              -1.2 + q * 0.8,
              0.02,
              0.4,
              0.66,
              ['#274a7a', '#1d5a46', '#3a3f47', '#5a2a2a'][q],
            );
          for (const z of [-1.7, 1.7]) b.box(PL(0.4, 0.4), 0.2, 1.4, z, 0.06, 2.8, 0.06, '#c4c7c9');
          b.box(PL(0.5), 0.3, 2.82, 0, 1.9, 0.08, 3.8, team.a);
          for (let q = 0; q < 3; q++)
            b.cyl(PL(0.5, 0.4), 0.8, 0.45, -1.1 + q * 1.1, 0.14, 0.14, 0.9, '#2b2d31', 8);
        });
    }
    // race control at the end of the building
    here(S0 - 9, 30, 0.05, (b) => {
      const W = PL(0.6);
      b.box(W, 0, 7, 0, 9, 14, 11, '#d9dbdc', 'y');
      for (let f = 0; f < 4; f++) {
        const y = 1.2 + f * 3.3;
        for (const [x, z, w, r] of [
          [-4.54, 0, 10.4, -PI / 2],
          [0, 5.54, 8.4, 0],
          [0, -5.54, 8.4, PI],
        ]) {
          b.at(x, y, z, r);
          b.quad(glass(), [-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 2.1, 0], [-w / 2, 2.1, 0], '#4c6270');
          for (let q = 0; q <= 5; q++)
            b.box(PL(0.4, 0.4), -w / 2 + (q * w) / 5, 1.05, 0.02, 0.08, 2.1, 0.06, '#e3e5e6', 'yYz');
          b.pop();
        }
      }
      b.box(W, -0.3, 14.2, 0, 10.6, 0.35, 12.4, '#eceded');
      face(b, boards(), -5.64, 13.05, 14.0, -4, 4, '#ffffff', uvName(3));
      b.cyl(steel, 2, 17.4, 0, 0.09, 0.05, 6.4, '#c9cccd', 8);
    });
    // pit crews and stewards
    const rn = mulberry(8);
    for (let k = 0; k < (low ? 8 : 22); k++) {
      const s = S0 + rn() * TEAMS.length * BAY;
      const t = TEAMS[clamp(Math.floor((s - S0) / BAY), 0, TEAMS.length - 1)];
      const wall = rn() < 0.4;
      person(
        s,
        wall ? 12.5 : 19 + rn() * 4,
        worker(parseInt(t.a.slice(1), 16)),
        rn() < 0.3 ? 'hands' : 'idle',
        wall ? -PI / 2 : -PI / 2 + (rn() - 0.5) * 1.6,
        0.05,
      );
    }
    // the way in and out is shut while the race is on
    for (const s of [a + 3, z - 3])
      here(s, 13.6, 0.03, (b) => {
        for (const x of [-1.7, 1.7]) REAL.props.jersey(b, x, 0, 0, 0, 3, '#d9d6cc');
        b.box(PL(0.5), 0, 1.15, 0.05, 3.4, 0.5, 0.05, '#c3151c');
      });
    /* lorries and tents in the paddock */
    for (let k = 0; k < (low ? 7 : 13); k++) {
      const t = TEAMS[k % TEAMS.length];
      const s = S0 + 8 + k * 15.5;
      here(s, 52, 0.06, (b) => lorry(b, t), PI / 2);
      if (k % 2)
        here(s + 7.7, 46, 0.06, (b) => {
          const C = PL(0.7, 0, true);
          for (const [x, z] of [
            [-2.4, -2.4],
            [2.4, -2.4],
            [-2.4, 2.4],
            [2.4, 2.4],
          ])
            b.cyl(PL(0.5, 0.5), x, 1.2, z, 0.03, 0.03, 2.4, '#c9cccd', 6);
          for (let q = 0; q < 4; q++) {
            b.at(0, 2.4, 0, (q * PI) / 2);
            b.quad(C, [-2.5, 0, 2.5], [2.5, 0, 2.5], [0, 1.2, 0], [0, 1.2, 0], q % 2 ? '#e9e8e3' : t.a);
            b.box(PL(0.7), 0, -0.12, 2.5, 5, 0.26, 0.03, t.a);
            b.pop();
          }
        });
    }
    for (let k = 0; k < 6; k++)
      here(S0 - 20 + k * 46, 41, 0, (b) => {
        b.cyl(steel, 0, 9, 0, 0.22, 0.12, 18, '#a4a9ac', 9);
        b.box(steel, -0.2, 18, 0, 0.5, 1.6, 3.2, '#6b7074');
        for (let q = 0; q < 6; q++)
          b.box(
            PL(0.1, 0.5),
            -0.48,
            17.6 + Math.floor(q / 3) * 0.8,
            -1 + (q % 3),
            0.06,
            0.55,
            0.7,
            '#dfe6ea',
          );
      });
  }

  /* ---------- the start lights ---------- */
  const lamps = [];
  {
    const s = 3;
    const w = [T.wall[0][T.at(s)] + 0.75, T.wall[1][T.at(s)] + 0.9];
    here(s, 0, 0, (b) => {
      const c = '#2a2d31';
      const y = 6.4;
      for (const x of [w[0], -w[1]]) {
        for (const [dx, dz] of [
          [-0.35, -0.35],
          [0.35, -0.35],
          [-0.35, 0.35],
          [0.35, 0.35],
        ])
          b.bar(steel, [x + dx, -0.5, dz], [x + dx, y + 0.4, dz], 0.05, c, 6);
        for (let q = 0; q < 8; q++) {
          const [a, e] = [q * 0.8, (q + 1) * 0.8];
          const f = q % 2 ? 1 : -1;
          for (const d of [-0.35, 0.35]) {
            b.bar(steel, [x - 0.35 * f, a, d], [x + 0.35 * f, e, d], 0.025, c, 4);
            b.bar(steel, [x + d, a, -0.35 * f], [x + d, e, 0.35 * f], 0.025, c, 4);
          }
        }
      }
      truss(b, steel, [-w[1], y, 0], [w[0], y, 0], 0.7, c, 0.9);
      // the board over it, readable from both sides
      for (const r of [0, PI]) {
        b.at(0, y + 1.05, 0, r);
        b.box(PL(0.6), 0, 0, 0.2, 15, 1.35, 0.1, '#c3151c', 'z');
        for (const [x, k] of [
          [-3.75, 3],
          [3.75, 0],
        ])
          b.quad(
            boards(),
            [x - 3.65, -0.45, 0.26],
            [x + 3.65, -0.45, 0.26],
            [x + 3.65, 0.45, 0.26],
            [x - 3.65, 0.45, 0.26],
            '#ffffff',
            uvName(k),
          );
        b.pop();
      }
      // five boxes with two red lamps each, facing the grid
      for (let q = 0; q < 5; q++) {
        const x = 3.2 - q * 1.6;
        b.box(PL(0.6), x, y - 0.95, -0.35, 0.62, 1.15, 0.3, '#0d0e10');
        for (const d of [0.27, -0.27]) {
          b.cyl(PL(0.6), x, y - 0.95 + d, -0.53, 0.2, 0.2, 0.1, '#0a0a0b', 14, PI / 2);
          const p = G.spot(s, 0);
          lamps.push(
            V(x, y - 0.95 + d, -0.585)
              .applyAxisAngle(V(0, 1, 0), p.yaw)
              .add(V(p.x, p.y, p.z)),
          );
        }
      }
    });
  }
  const lampYaw = G.spot(3, 0).yaw;
  const lampIM = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.17, 18),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    lamps.length,
  );
  const M = new THREE.Matrix4();
  lamps.forEach((p, k) => {
    lampIM.setMatrixAt(k, M.makeRotationY(lampYaw + PI).setPosition(p));
    lampIM.setColorAt(k, new THREE.Color(0.03, 0.004, 0.004));
  });
  lampIM.frustumCulled = false;
  scene.add(lampIM);

  /* ---------- a bridge over the road ---------- */
  const bridge = (s, k) => {
    const i = T.at(s);
    const [a, e] = [T.wall[0][i] + 1.6, T.wall[1][i] + 1.6];
    here(s, 0, 0, (b) => {
      const y = 5.6;
      const W = PL(0.5);
      b.box(W, (a - e) / 2, y + 0.15, 0, a + e, 0.3, 3, '#cfd1d2');
      for (const r of [0, PI]) {
        b.at((a - e) / 2, y + 0.95, 0, r);
        const w = a + e;
        b.box(W, 0, 0, 1.5, w, 1.9, 0.08, r ? NAMES[(k + 1) % 8][1] : NAMES[k][1], 'z');
        const n = Math.max(1, Math.round(w / 13));
        for (let q = 0; q < n; q++) {
          const x = -w / 2 + ((q + 0.5) * w) / n;
          b.quad(
            boards(),
            [x - 6, -0.75, 1.56],
            [x + 6, -0.75, 1.56],
            [x + 6, 0.75, 1.56],
            [x - 6, 0.75, 1.56],
            '#ffffff',
            uvName(r ? (k + 1) % 8 : k),
          );
        }
        b.pop();
      }
      for (const x of [a, -e]) {
        b.box(
          REAL.vm('concrete', { tile: 2.4, foot: 0.6 }),
          x + Math.sign(x) * 0.6,
          y / 2 - 0.5,
          0,
          1.2,
          y + 1,
          3.2,
          '#c4c1b8',
          'y',
        );
        // stairs down behind
        for (let q = 0; q < 14; q++)
          b.box(
            steel,
            x + Math.sign(x) * (1.4 + q * 0.36),
            y - 0.2 - q * 0.42,
            0,
            0.36,
            0.08,
            1.6,
            '#8d9295',
          );
      }
    });
    for (const l of [a + 4, -e - 4]) {
      const p = G.spot(s, l);
      busy.push([p.x, p.z, 7]);
    }
  };
  bridge(402, 0);
  bridge(1905, 4);

  /* ---------- boards ---------- */
  const row = (s0, s1, side, k0, big = false) => {
    let k = k0;
    for (let s = s0; s + 6.4 <= s1; s += 6.4, k++) {
      const sg = side ? -1 : 1;
      const [i, j] = [T.at(s), T.at(s + 6.2)];
      const off = big ? 3.4 : -0.035;
      const P = (q, up) => {
        const lat = sg * (T.wall[side][q] + off);
        return [T.PX[q] + T.LX[q] * lat, G.beside(q, sg * T.wall[side][q]) + up, T.PZ[q] + T.LZ[q] * lat];
      };
      const b = at(s).userData.b;
      const [lo, hi] = big ? [2.6, 5.2] : [0.2, 0.98];
      // read from the road: on the left side the words run against the way we drive
      const [a, c] = side ? [j, i] : [i, j];
      const q = [P(a, lo), P(c, lo), P(c, hi), P(a, hi)];
      b.quad(
        boards(),
        ...(side ? [q[1], q[0], q[3], q[2]] : [q[1], q[0], q[3], q[2]]).slice(),
        '#ffffff',
        uvName(k % 8),
      );
    }
  };
  // (kept to stretches of plain rail)
  const rails = [];
  for (const side of [0, 1]) {
    let from = -1;
    for (let i = 0; i <= N; i++) {
      const ok = i < N && kind[side][i] === 0;
      if (ok && from < 0) from = i;
      if (!ok && from >= 0) {
        if ((i - from) * DS > 40) rails.push([from * DS + 8, i * DS - 8, side]);
        from = -1;
      }
    }
  }
  rails.forEach(([a, z, side], k) => {
    // some of each stretch, in groups
    for (let s = a; s < z - 26; s += 70 + REAL.hash(k, Math.round(s)) * 60)
      row(s, Math.min(z, s + 26 + REAL.hash(k, 5) * 14), side, Math.floor(REAL.hash(Math.round(s), k) * 8));
  });
  row(-88, 160, 1, 2);

  /* ---------- by the corners ---------- */
  T.corners.forEach((c, n) => {
    const out = c.dir > 0 ? 1 : 0;
    const sg = out ? -1 : 1;
    const s0 = c.from * DS;
    /* boards that count down to the braking point */
    const slow = V0[(c.from - 90 + N) % N] - V0[(c.from + 20) % N];
    if (slow > 9)
      [150, 100, 50].forEach((d, k) => {
        const s = s0 - d + 22;
        const w = T.wall[out][T.at(s)];
        here(s, sg * (w - 0.3), 0, (b) => {
          b.box(steel, 0, 0.6, 0.03, 0.06, 1.2, 0.05, '#8d9295');
          b.box(PL(0.6), 0, 1.5, 0.03, 1.02, 1.02, 0.04, '#d9d8d2', 'z');
          b.quad(
            boards(),
            [0.5, 1.0, 0],
            [-0.5, 1.0, 0],
            [-0.5, 2.0, 0],
            [0.5, 2.0, 0],
            '#ffffff',
            uvSign(k),
          );
        });
      });
    /* a marshals' post */
    const sm = s0 + Math.min(c.n * DS * 0.35, 50);
    const w = T.wall[out][T.at(sm)];
    here(sm, sg * (w + 4.2), 0, (b) => {
      const W = PL(0.7);
      b.box(REAL.vm('planks', { macro: 0.2 }), 0, 0.55, 0, 2.4, 0.12, 3, '#b59f7d');
      for (const [x, z] of [
        [-1.1, -1.4],
        [1.1, -1.4],
        [-1.1, 1.4],
        [1.1, 1.4],
      ])
        b.box(W, x, 1.4, z, 0.09, 3.2, 0.09, '#d9d6cc');
      b.box(W, 0, 3.05, 0, 2.9, 0.1, 3.5, '#d2561c');
      b.box(W, sg * 1.1, 1.1, 0, 0.05, 1, 2.8, '#d9d6cc');
      b.cyl(PL(0.5, 0.4), -sg * 1.25, 2.6, 1.5, 0.03, 0.02, 4.2, '#e6e8e8', 6);
      flag(b, -sg * 1.25, 3.9, 1.5, n, 1.1, 0.75, ['#1f9a4a']);
    });
    const face = sg > 0 ? -PI / 2 : PI / 2;
    person(sm - 0.7, sg * (w + 3.9), worker(0xd2561c), 'idle', face, 0.62);
    person(sm + 0.8, sg * (w + 4), worker(0xe8e4da), 'hands', face + 0.3, 0.62);
    const p = G.spot(sm, sg * (w + 5));
    busy.push([p.x, p.z, 9]);
    /* people at the fence */
    if (!low && n % 2 === 0)
      for (let k = 0; k < 16; k++) {
        const s = sm + 14 + k * 1.3 + rnd() * 0.8;
        person(
          s,
          sg * (T.wall[out][T.at(s)] + 3 + rnd() * 1.6),
          guest(rnd),
          rnd() < 0.35 ? 'cheer' : rnd() < 0.5 ? 'hands' : 'idle',
          face + (rnd() - 0.5) * 0.6,
        );
      }
  });

  /* ---------- the stands ---------- */
  teachToHop();
  const stands = [];
  const build = (s, side, L, o = {}) => {
    const sg = side ? -1 : 1;
    const i = T.at(s);
    // clear of the fence all along its front, also where the road bends towards it
    let need = 0;
    for (let d = -L / 2; d <= L / 2; d += 3) {
      const j = T.at(s + d);
      const x = T.PX[j] + T.LX[j] * sg * T.wall[side][j] - T.PX[i];
      const z = T.PZ[j] + T.LZ[j] * sg * T.wall[side][j] - T.PZ[i];
      need = Math.max(need, (x * T.LX[i] + z * T.LZ[i]) * sg);
    }
    const lat = sg * (need + 3.6);
    let y = -1e9;
    for (const d of [-L / 2, 0, L / 2]) {
      const p = G.spot(s + d, lat);
      y = Math.max(y, p.y);
    }
    const p = G.spot(s, lat);
    const yaw = p.yaw + (side ? -PI / 2 : PI / 2);
    const b = at(s).userData.b;
    b.at(p.x, y, p.z, yaw);
    const seats = stand(b, L, o);
    b.pop();
    const base = new THREE.Matrix4().compose(
      V(p.x, y, p.z),
      new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw),
      V(1, 1, 1),
    );
    for (let q = -L / 2; q <= L / 2; q += 8) {
      const v = V(q, 0, 7).applyMatrix4(base);
      busy.push([v.x, v.z, 14]);
    }
    stands.push({ base, seats, L, mid: V(0, 5, 6).applyMatrix4(base), r: L / 2 + 9 });
  };
  build(-52, 1, 44, { color: '#1f3f7a', sign: 0 });
  build(-3, 1, 44, { color: '#8f1a20', sign: 3 });
  build(46, 1, 44, { color: '#1f3f7a', sign: 5 });
  build(95, 1, 44, { color: '#33373d', sign: 1 });
  if (!low) {
    build(660, 0, 36, { color: '#8f1a20', roof: false, sign: 2 });
    build(1520, 0, 40, { color: '#1f3f7a', sign: 6 });
    build(2765, 1, 36, { color: '#33373d', roof: false, sign: 4 });
  }
  const crowd = seat(stands, scene, low);

  /* ---------- a car park behind the main stand ---------- */
  {
    const list = [];
    for (let r = 0; r < (low ? 2 : 4); r++)
      for (let k = 0; k < 46; k++) {
        if (rnd() < 0.14) continue;
        const p = G.spot(-78 + k * 4.4 - k * 1.6, -(47 + r * 8.5));
        list.push([p.x, p.z, p.yaw + PI / 2 + (rnd() < 0.5 ? PI : 0) + (rnd() - 0.5) * 0.06]);
        if (k % 4 === 0) busy.push([p.x, p.z, 8]);
      }
    scene.add(parked(list, G));
  }

  /* people who stand about, one mesh for each stretch */
  const by = new Map();
  for (const [look, pose, x, y, z, ry, g] of people) {
    if (!by.has(g)) by.set(g, []);
    by.get(g).push([look, pose, x, y, z, ry]);
  }
  for (const [g, list] of by) {
    const m = HUMAN.crowd(list, { near: false, cell: low ? 0.06 : 0.045 });
    REAL.patch(m.material);
    m.geometry.computeBoundingSphere();
    m.castShadow = !low;
    g.add(m);
  }

  const red = new THREE.Color();
  let shown = -1;
  return {
    stands,
    taken: (x, z, r) => busy.some(([a, c, q]) => (x - a) ** 2 + (z - c) ** 2 < (q + r) ** 2),
    light() {},
    /** People and lamps are left out of the big picture the sun takes. */
    hide(on) {
      crowd.hide(on);
      lampIM.visible = !on;
    },
    /** n: how many of the five red lights are lit. */
    lights(n) {
      if (n === shown) return;
      shown = n;
      for (let k = 0; k < lamps.length; k++) {
        const on = Math.floor(k / 2) < n;
        lampIM.setColorAt(k, red.setRGB(on ? 7 : 0.03, on ? 0.25 : 0.004, on ? 0.12 : 0.004));
      }
      lampIM.instanceColor.needsUpdate = true;
    },
    /** 0..1: how loud the stands are. */
    set heat(v) {
      HOP.heat.value = v;
    },
    update(camera, t) {
      HOP.t.value = t % 1000;
      crowd.update(camera);
    },
  };
}

/** A race team's lorry, its nose towards -x, standing along x. */
function lorry(b, t) {
  const W = PL(0.35);
  const K = PL(0.85);
  b.box(W, 1.6, 2.35, 0, 12.4, 2.9, 2.5, t.a);
  for (const z of [1.262, -1.262]) {
    b.at(1.6, 2.4, z, z > 0 ? 0 : PI);
    b.quad(W, [-6.1, -0.5, 0.002], [6.1, -0.5, 0.002], [6.1, 0.5, 0.002], [-6.1, 0.5, 0.002], t.b);
    b.quad(
      boards(),
      [-4.6, -0.42, 0.006],
      [2.2, -0.42, 0.006],
      [2.2, 0.42, 0.006],
      [-4.6, 0.42, 0.006],
      '#ffffff',
      uvName(t.num % 8),
    );
    b.pop();
  }
  b.box(K, 1.6, 0.78, 0, 12, 0.3, 2.2, '#1a1b1d');
  // the cab
  b.box(W, -6.0, 1.95, 0, 2.1, 2.7, 2.45, t.a);
  b.quad(glass(), [-7.06, 2.0, -1.1], [-7.06, 2.0, 1.1], [-7.06, 2.95, 1.1], [-7.06, 2.95, -1.1], '#31404a');
  for (const s of [1, -1])
    b.quad(
      glass(),
      ...(s > 0
        ? [
            [-6.95, 1.95, 1.232],
            [-5.7, 1.95, 1.232],
            [-5.7, 2.85, 1.232],
            [-6.75, 2.85, 1.232],
          ]
        : [
            [-5.7, 1.95, -1.232],
            [-6.95, 1.95, -1.232],
            [-6.75, 2.85, -1.232],
            [-5.7, 2.85, -1.232],
          ]),
      '#31404a',
    );
  b.box(K, -7.02, 0.8, 0, 0.14, 0.6, 2.4, '#26282b');
  for (const x of [-6.2, -3.6, 4.6, 5.9, 7.1])
    for (const z of [-1.08, 1.08]) {
      b.cyl(K, x, 0.5, z, 0.5, 0.5, 0.32, '#151516', 16, PI / 2);
      b.cyl(PL(0.35, 0.8), x, 0.5, z * 1.16, 0.26, 0.26, 0.02, '#a4a9ae', 12, PI / 2);
    }
}

/** Ordinary cars, seen from afar: one shape in many colours. */
function parked(list, G) {
  const b = new REAL.Batch();
  const P = PL(0.3, 0.2);
  // cross-sections from nose to tail: z, half width, belt height, roof half width, roof height
  const S = [
    [2.05, 0.74, 0.62, 0.72, 0.64],
    [1.95, 0.84, 0.74, 0.8, 0.76],
    [0.95, 0.88, 0.9, 0.78, 0.94],
    [0.25, 0.88, 0.94, 0.6, 1.42],
    [-1.1, 0.88, 0.96, 0.6, 1.44],
    [-1.85, 0.86, 0.95, 0.72, 1.0],
    [-2.02, 0.8, 0.86, 0.72, 0.88],
  ];
  for (let i = 0; i < S.length - 1; i++) {
    const [a, c] = [S[i], S[i + 1]];
    const win = i >= 2 && i <= 4;
    for (const s of [1, -1]) {
      const side = [
        [s * a[1], 0.26, a[0]],
        [s * c[1], 0.26, c[0]],
        [s * c[1], c[2], c[0]],
        [s * a[1], a[2], a[0]],
      ];
      b.quad(P, ...(s > 0 ? side : side.slice().reverse()), '#ffffff');
      const up = [
        [s * a[1], a[2], a[0]],
        [s * c[1], c[2], c[0]],
        [s * c[3], c[4], c[0]],
        [s * a[3], a[4], a[0]],
      ];
      b.quad(P, ...(s > 0 ? up : up.slice().reverse()), win ? '#0b0d10' : '#ffffff');
    }
    b.quad(
      P,
      [a[3], a[4], a[0]],
      [c[3], c[4], c[0]],
      [-c[3], c[4], c[0]],
      [-a[3], a[4], a[0]],
      i === 2 || i === 4 ? '#0b0d10' : '#ffffff',
    );
  }
  b.quad(P, [-0.74, 0.26, 2.05], [0.74, 0.26, 2.05], [0.74, 0.62, 2.05], [-0.74, 0.62, 2.05], '#c9cccd');
  b.quad(P, [0.8, 0.26, -2.02], [-0.8, 0.26, -2.02], [-0.8, 0.86, -2.02], [0.8, 0.86, -2.02], '#b8b2b2');
  for (const x of [0.78, -0.78])
    for (const z of [1.28, -1.3]) b.cyl(P, x, 0.31, z, 0.31, 0.31, 0.22, '#0c0c0d', 10, 0, PI / 2);
  const src = b.build().children[0];
  const m = REAL.vm('plain', { rough: 0.32, metal: 0.25, parked: 1 });
  const im = new THREE.InstancedMesh(src.geometry, m, list.length);
  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = ['#d9dadb', '#26282b', '#8a8f94', '#1d3a66', '#7c1c20', '#e9e8e4', '#3d4a44', '#5a6068'];
  list.forEach(([x, z, ry], i) => {
    im.setMatrixAt(
      i,
      M.compose(
        V(x, G.height(x, z) + 0.02, z),
        q.setFromAxisAngle(V(0, 1, 0), ry),
        V(1, 0.96 + REAL.hash(i, 1) * 0.12, 1),
      ),
    );
    im.setColorAt(i, REAL.C(c[Math.floor(REAL.hash(i, 2) * c.length)]));
  });
  im.castShadow = true;
  im.receiveShadow = true;
  im.frustumCulled = false;
  return im;
}

/**
 * Fills the stands. Far off, all who sit in one stand are a single mesh of few triangles; in the stand nearest to you
 * they are proper people.
 */
function seat(stands, scene, low) {
  const rnd = mulberry(99);
  const N = low ? 8 : 16;
  const looks = [];
  for (let i = 0; i < N; i++) {
    const pose = i % 8 < 5 ? 'sit' : i % 2 ? 'cheer' : 'hands';
    const levels = HUMAN.crowd([[guest(rnd), pose, 0, 0, 0, 0]], {
      near: false,
      cell: [0.1, low ? 0.26 : 0.22],
    });
    REAL.patch(levels[0].material);
    looks.push({ pose, near: levels[0], far: levels[1] });
  }
  const q = new THREE.Quaternion();
  const Y = V(0, 1, 0);
  const most = new Array(N).fill(0);
  for (const st of stands) {
    st.who = looks.map(() => []);
    for (const [x, y, z] of st.seats) {
      if (rnd() < (low ? 0.55 : 0.22)) continue;
      const k = Math.floor(rnd() * N);
      const up = looks[k].pose !== 'sit';
      const s = 0.94 + rnd() * 0.12;
      const m = new THREE.Matrix4()
        .compose(
          V(x + (rnd() - 0.5) * 0.08, y, z + (up ? 0.12 : 0.55)),
          q.setFromAxisAngle(Y, PI + (rnd() - 0.5) * 0.5),
          V(s, s, s),
        )
        .premultiply(st.base);
      st.who[k].push([m, up ? 0.05 + rnd() * 0.95 : rnd() < 0.25 ? 0.05 + rnd() * 0.3 : 0]);
    }
    st.who.forEach((l, k) => (most[k] = Math.max(most[k], l.length)));
    /* the whole stand as one mesh */
    let [nv, ni] = [0, 0];
    st.who.forEach((l, k) => {
      const g = looks[k].far.geometry;
      nv += l.length * g.attributes.position.count;
      ni += l.length * g.index.count;
    });
    const [pos, nor, col, ak, hop] = [
      new Float32Array(nv * 3),
      new Float32Array(nv * 3),
      new Float32Array(nv * 3),
      new Float32Array(nv),
      new Float32Array(nv),
    ];
    const idx = new Uint32Array(ni);
    let [a, b] = [0, 0];
    const p = new V3();
    const n3 = new THREE.Matrix3();
    st.who.forEach((l, k) => {
      const g = looks[k].far.geometry;
      const { position, normal, color, aK } = g.attributes;
      for (const [m, h] of l) {
        n3.setFromMatrix4(m);
        for (let i = 0; i < position.count; i++) {
          p.fromBufferAttribute(position, i)
            .applyMatrix4(m)
            .toArray(pos, (a + i) * 3);
          p.fromBufferAttribute(normal, i)
            .applyMatrix3(n3)
            .normalize()
            .toArray(nor, (a + i) * 3);
          col[(a + i) * 3] = color.getX(i);
          col[(a + i) * 3 + 1] = color.getY(i);
          col[(a + i) * 3 + 2] = color.getZ(i);
          ak[a + i] = aK.getX(i);
          hop[a + i] = h;
        }
        for (let i = 0; i < g.index.count; i++) idx[b++] = a + g.index.getX(i);
        a += position.count;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aK', new THREE.BufferAttribute(ak, 1));
    g.setAttribute('aHop', new THREE.BufferAttribute(hop, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(st.mid, st.r);
    st.far = new THREE.Mesh(g, looks[0].far.material);
    st.far.receiveShadow = true;
    scene.add(st.far);
  }
  /* those near by */
  const near = low
    ? []
    : looks.map((l, k) => {
        const g = l.near.geometry.clone();
        g.setAttribute('aHop', new THREE.InstancedBufferAttribute(new Float32Array(most[k]), 1));
        const m = new THREE.InstancedMesh(g, l.near.material, Math.max(1, most[k]));
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.count = 0;
        scene.add(m);
        return m;
      });
  let now = null;
  return {
    hide(on) {
      for (const st of stands) st.far.visible = !on && st !== now;
      for (const m of near) m.visible = !on;
    },
    update(camera) {
      if (low) return;
      let best = null;
      let bd = 46;
      for (const st of stands) {
        const d = st.mid.distanceTo(camera.position) - (st === now ? 5 : 0);
        if (d < bd) {
          bd = d;
          best = st;
        }
      }
      if (best === now) return;
      now = best;
      for (const st of stands) st.far.visible = st !== now;
      near.forEach((m, k) => {
        const l = now ? now.who[k] : [];
        l.forEach(([x, h], i) => {
          m.setMatrixAt(i, x);
          m.geometry.attributes.aHop.setX(i, h);
        });
        m.count = l.length;
        m.instanceMatrix.needsUpdate = true;
        m.geometry.attributes.aHop.needsUpdate = true;
      });
    },
  };
}
export { HALF };
