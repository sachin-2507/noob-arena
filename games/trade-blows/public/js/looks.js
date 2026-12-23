/* global THREE, HUMAN */
// The eight craftspeople to look at: faces and clothes from human.js, and what it does not have: aprons, dungarees, a
// cook's hat, oilskins, a tool belt, a tape measure, the courier's strap.
const { PI, sin, cos } = Math;
/** Each seat's colour (names, rings, the little map), and the two sides' colours. */
export const SEAT = ['#ff5a3c', '#4aa8ff', '#ffc23d', '#58d08c'];
export const TEAM = ['#ff5a3c', '#4aa8ff'];
export const colourOf = (seat, team, teams) => (teams ? TEAM[team] : SEAT[seat % 4]);

const P = [
  { body: 'm', skin: 2, hair: 'bald', hairCol: 6, beard: 'full', eyeCol: 0x4f7fb8, top: 'tank', topCol: 0xcfc4ae, bottom: 'jeans', botCol: 0x3a3f4a, shoes: 'boots', shoeCol: 0x2b1c13, wide: 1.16, tall: 1.03, apron: 0x5b3420, gloves: 0x4a2f1c, scarf: 0xb2402c },
  { body: 'f', skin: 3, hair: 'bun', hairCol: 0, eyeCol: 0x6b4426, top: 'polo', topCol: 0xf4f0e6, bottom: 'trousers', botCol: 0x3a4456, shoes: 'loafers', shoeCol: 0x1f1a18, hat: 'toque', hatCol: 0xfaf7ef, wide: 1.07, tall: 0.97, apron: 0xf7f3ea, buttons: 0x2c2c31, scarf: 0xd98c2b },
  { body: 'f', skin: 1, hair: 'braids', hairCol: 4, eyeCol: 0x4f7fb8, top: 'hoodie', topCol: 0x2f5566, bottom: 'trousers', botCol: 0xd9a92e, shoes: 'boots', shoeCol: 0x26323a, hat: 'oilskin', hatCol: 0xe0b12f, wide: 1, tall: 1, bib: 0xd9a92e, rope: 1 },
  { body: 'm', skin: 5, hair: 'short', hairCol: 5, beard: 'full', eyeCol: 0x3b2414, top: 'tee', topCol: 0x9b4a3a, bottom: 'jeans', botCol: 0x4a6a44, shoes: 'boots', shoeCol: 0x4a3423, hat: 'straw', hatCol: 0xd9bf85, wide: 1.06, tall: 1, bib: 0x4a6a44, gloves: 0xb99a62, flower: 1 },
  { body: 'm', skin: 1, hair: 'quiff', hairCol: 1, beard: 'mustache', eyeCol: 0x7d8b98, top: 'suit', topCol: 0x33384a, bottom: 'trousers', botCol: 0x2a2d3a, shoes: 'loafers', shoeCol: 0x17151a, hat: 'bowler', hatCol: 0x23232c, wide: 0.95, tall: 1.05, scarf: 0xe08a34, keys: 1 },
  { body: 'f', skin: 2, hair: 'ponytail', hairCol: 6, eyeCol: 0x5b7f4a, top: 'jacket', topCol: 0xc23a2c, bottom: 'shorts', botCol: 0x2b3550, shoes: 'sneakers', shoeCol: 0xf4efe4, hat: 'cap', hatCol: 0xc23a2c, wide: 0.94, tall: 0.94, strap: 0x6b4022, goggles: 1 },
  { body: 'f', skin: 2, hair: 'bun', hairCol: 3, eyeCol: 0x8a6a3a, top: 'polo', topCol: 0x3f6f74, bottom: 'cargo', botCol: 0x8a7350, shoes: 'boots', shoeCol: 0x6a4425, wide: 1.09, tall: 1.02, belt: 1, vest: 0x8f5a2c, pencil: 1, bandana: 0xc9563a },
  { body: 'f', skin: 4, hair: 'afro', hairCol: 0, eyeCol: 0x3b2414, top: 'polo', topCol: 0xf0e4e6, bottom: 'trousers', botCol: 0x2a2430, shoes: 'loafers', shoeCol: 0x6e1f40, wide: 0.95, tall: 1.02, vest: 0x9c2f5c, tape: 1, cushion: 1 },
]; // prettier-ignore
const BASE = { grip: true, glasses: 'none', beard: 'none', hat: 'none', hatCol: 0x222222, jewel: 'none' };
const made = new Map();
const _c = new THREE.Color();
const turn = (hex, by) => {
  const h = _c.setHex(hex).getHSL({ h: 0, s: 0, l: 0 });
  return _c.setHSL((h.h + by + 1) % 1, h.s, h.l).getHex();
};
/** who: 0..7; alt: 0..3, other colours for the second, third... of the same trade in one match. */
export function LOOK(who, alt = 0) {
  const key = `${who}|${alt}`;
  if (made.has(key)) return made.get(key);
  const L = { ...BASE, ...P[who % P.length] };
  if (alt) {
    const by = [0, 0.42, 0.62, 0.2][alt % 4];
    for (const k of ['topCol', 'botCol', 'hatCol', 'vest', 'scarf', 'bib', 'bandana'])
      if (L[k]) L[k] = turn(L[k], by);
    if (L.apron) L.apron = [0, 0x3a4a5c, 0x46603f, 0x6a3a52][alt % 4];
    if (who === 1) L.topCol = [0, 0x9db6cc, 0xa9c2a0, 0xd7a9b6][alt % 4];
  }
  L.gear = (add, kit) => gear(add, kit, L);
  L.gearKey = 'tb' + key;
  made.set(key, L);
  return L;
}

function gear(add, kit, L) {
  const { TM, SPH, CYL, CAPG, TOR, geo, shade } = HUMAN.kit;
  const K = HUMAN.KIND;
  const { onTorso } = kit;
  const S = 'spine';
  const flat = (q) => [q.x, 0, q.z];
  const round = (y, d, n = 26) => Array.from({ length: n }, (_, i) => onTorso(y, (i / n) * PI * 2, d));
  const line = (pts, w, t, col, kind, loop) => add(S, ribbon(pts, flat, w, t, loop), col, TM(), kind);
  /* aprons: a bib, a skirt that hangs over the thighs, straps round neck and waist */
  if (L.apron) {
    const c = L.apron;
    const kind = c === 0x5b3420 ? K.leather : K.cloth;
    add(
      S,
      sheet(onTorso, 0.03, 0.41, (y) => 0.86 - 0.62 * Math.max(0, (y - 0.14) / 0.27), 0.022, 12, 18, true),
      c,
      TM(),
      kind,
    );
    add('hips', skirt(0.52, 0.36, 1.05), c, TM(), kind);
    for (const s of [-1, 1]) line([onTorso(0.4, s * 0.26, 0.022), onTorso(0.46, s * 0.42, 0.02), [s * 0.09, 0.535, 0.03], [s * 0.075, 0.555, -0.03]], 0.026, 0.006, shade(c, 0.75), kind); // prettier-ignore
    line(round(0.075, 0.026), 0.034, 0.007, shade(c, 0.7), kind, true);
    // a pocket with something in it
    add('hips', geo('tb:pocket', () => new THREE.BoxGeometry(0.17, 0.1, 0.012, 3, 2, 1)), shade(c, 0.84), TM(0, -0.13, 0.178, -0.06), kind); // prettier-ignore
    if (kind === K.leather) for (let i = 0; i < 3; i++) add('hips', CAPG(0.007, 0.13), 0x8a8f96, TM(-0.05 + i * 0.045, -0.07, 0.186, 0.1, 0, 0.05 * (i - 1)), K.metal); // prettier-ignore
    else add('hips', geo('tb:cloth', () => new THREE.BoxGeometry(0.1, 0.24, 0.02, 3, 5, 1)), 0xd9d2c2, TM(0.13, -0.16, 0.16, -0.1, 0.3, 0.04), K.cloth); // prettier-ignore
  }
  if (L.buttons) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(S, SPH(0), L.buttons, TM(...onTorso(0.3 + i * 0.062, s * 0.26, 0.012 + (i ? 0 : 0.012)), 0, 0, 0, [0.011, 0.011, 0.007]), K.metal); // prettier-ignore
  /* dungarees: a bib that belongs to the trousers, with straps over the shoulders */
  if (L.bib) {
    add(S, sheet(onTorso, 0.02, 0.36, (y) => 1.25 - 0.85 * Math.min(1, Math.max(0, (y - 0.06) / 0.16)), 0.017, 12, 22, true), L.bib, TM(), K.cloth); // prettier-ignore
    line(round(0.07, 0.018), 0.05, 0.007, shade(L.bib, 0.85), K.cloth, true);
    for (const s of [-1, 1]) {
      const way = [
        onTorso(0.35, s * 0.36, 0.019),
        onTorso(0.42, s * 0.44, 0.019),
        [s * 0.1, 0.515, 0.04],
        [s * 0.1, 0.52, -0.06],
      ];
      for (let i = 0; i < 6; i++) way.push(onTorso(0.42 - i * 0.065, PI - s * (0.5 - i * 0.05), 0.017));
      add(S, ribbon(way, (q) => (q.y > 0.46 ? [0, q.y - 0.42, q.z * 0.8] : [q.x, 0, q.z]), 0.038, 0.007), shade(L.bib, 0.86), TM(), K.cloth); // prettier-ignore
      const p = onTorso(0.345, s * 0.36, 0.028);
      add(S, CYL(), 0xd6a64f, TM(p[0], p[1], p[2], PI / 2, 0, 0, [0.017, 0.008, 0.017]), K.metal);
    }
    const q = onTorso(0.25, 0, 0.024);
    add(
      S,
      geo('tb:bp', () => new THREE.BoxGeometry(0.12, 0.1, 0.01, 3, 2, 1)),
      shade(L.bib, 0.88),
      TM(q[0], q[1], q[2], -0.08),
      K.cloth,
    );
  }
  if (L.flower) {
    // a rose in the bib pocket
    const q = onTorso(0.32, 0.12, 0.045);
    for (let i = 0; i < 7; i++) add(S, SPH(0), i ? 0xc22f45 : 0x8f1c30, TM(q[0] + (i ? cos(i * 1.05) * 0.017 : 0), q[1] + (i ? sin(i * 1.05) * 0.017 : 0), q[2] + (i ? 0 : 0.01), 0, 0, 0, [0.017, 0.017, 0.012]), K.cloth); // prettier-ignore
    add(S, CAPG(0.004, 0.08), 0x4f7a3a, TM(q[0], q[1] - 0.05, q[2] - 0.004), K.cloth);
  }
  if (L.rope) {
    // a coil of line across the chest, and a cork float at the hip
    for (const d of [0.03, 0.043]) {
      const way = [];
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * PI * 2;
        way.push(onTorso(0.26 + 0.17 * cos(a - 0.75), a, d + 0.012 * sin(a * 3)));
      }
      line(way, 0.02, 0.012, 0xc9ab74, K.cloth, true);
    }
    add('hips', SPH(1), 0xc2542f, TM(-0.18, -0.05, 0.05, 0, 0, 0, [0.045, 0.06, 0.045]), K.cloth);
    add('hips', SPH(1), 0xf1ead8, TM(-0.18, -0.03, 0.05, 0, 0, 0, [0.046, 0.022, 0.046]), K.cloth);
  }
  if (L.vest) {
    const v = L.vest;
    const open = (y) => 0.1 + 0.55 * Math.max(0, (y - 0.24) / 0.22) ** 1.3;
    add(S, sheet(onTorso, 0.04, 0.43, open, 0.016, 15, 40), v, TM(), L.belt ? K.leather : K.cloth);
    for (const s of [-1, 1]) {
      const way = [];
      for (let i = 0; i <= 9; i++)
        way.push(onTorso(0.045 + i * 0.041, s * (open(0.045 + i * 0.041) + 0.02), 0.018));
      line(way, 0.018, 0.004, shade(v, 0.66), K.cloth);
    }
    for (let i = 0; i < 4; i++) add(S, SPH(0), 0xe0b559, TM(...onTorso(0.075 + i * 0.045, -0.13, 0.022), 0, 0, 0, [0.009, 0.009, 0.006]), K.metal); // prettier-ignore
  }
  if (L.belt) {
    // the tool belt: pouches, a chisel, a folding rule, a tape
    line(round(0.06, 0.024), 0.055, 0.01, 0x5a3518, K.leather, true);
    add(S, CYL(), 0xd6a64f, TM(...onTorso(0.06, 0, 0.036), PI / 2, 0, 0, [0.034, 0.01, 0.027]), K.metal);
    for (const s of [-1, 1]) {
      const p = onTorso(0.03, s * 1.25, 0.055);
      add(
        'hips',
        geo('tb:pouch', () => new THREE.BoxGeometry(0.075, 0.15, 0.14, 3, 4, 3)),
        0x7a4a24,
        TM(p[0], -0.07, p[2]),
        K.leather,
      );
      for (let i = 0; i < 3; i++) add('hips', CAPG(0.011, 0.1), [0xc9302c, 0xd6b04a, 0x3f5d8a][i], TM(p[0], 0.03, p[2] - 0.04 + i * 0.04, 0.12 * (i - 1), 0, 0), K.cloth); // prettier-ignore
    }
  }
  if (L.pencil)
    add('head', CAPG(0.0065, 0.13), 0xe0a22e, TM(0.128, 0.035, 0.02, PI / 2 - 0.25, 0, 0.1), K.cloth);
  if (L.bandana) {
    add('head', geo('tb:band', () => new THREE.SphereGeometry(1, 28, 12, 0, PI * 2, 0, 1.18)), L.bandana, TM(0, 0.012, -0.004, -0.2, 0, 0, [0.137, 0.156, 0.158]), K.cloth); // prettier-ignore
    for (const s of [-1, 1]) add('head', SPH(1), shade(L.bandana, 0.85), TM(s * 0.035, 0.045, -0.165, 0.5, 0, s * 0.7, [0.045, 0.018, 0.02]), K.cloth); // prettier-ignore
  }
  if (L.strap !== undefined) {
    // the courier's strap from the left shoulder to the right hip
    const way = [];
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * PI * 2;
      way.push(onTorso(0.25 + 0.2 * sin(a) * (cos(a) > 0 ? 1 : 1), a, 0.03));
    }
    line(way, 0.045, 0.008, L.strap, K.leather, true);
    const b = onTorso(0.3, 0.26, 0.042);
    add(S, CYL(), 0xe0b559, TM(b[0], b[1], b[2], PI / 2, 0, 0, [0.026, 0.01, 0.026]), K.metal);
    // elbow and knee pads
    for (const j of ['shinL', 'shinR'])
      add(j, SPH(1), 0x2b2f38, TM(0, -0.01, 0.05, 0, 0, 0, [0.055, 0.07, 0.035]), K.leather);
  }
  if (L.goggles) {
    for (const s of [-1, 1]) {
      add(
        'head',
        CYL(),
        0xc99a4a,
        TM(s * 0.04, 0.075, 0.137, PI / 2 - 0.3, 0, 0, [0.033, 0.03, 0.033]),
        K.metal,
      );
      add(
        'head',
        CYL(),
        0x3a7486,
        TM(s * 0.04, 0.08, 0.153, PI / 2 - 0.3, 0, 0, [0.026, 0.004, 0.026]),
        K.eye,
      );
    }
    add(
      'head',
      TOR(0.142, 0.011),
      0x3a2417,
      TM(0, 0.065, -0.004, PI / 2 - 0.1, 0, 0, [0.96, 1.06, 1]),
      K.leather,
    );
  }
  if (L.tape) {
    // the tape round the neck, both ends hanging down in front, marked every inch
    for (const s of [-1, 1]) {
      const way = [
        [s * 0.062, 0.555, -0.05],
        [s * 0.088, 0.54, 0.02],
      ];
      for (let i = 0; i < 8; i++)
        way.push(onTorso(0.47 - i * 0.043 - (s > 0 ? 0 : i * 0.008), s * (0.42 - i * 0.012), 0.026));
      line(way, 0.024, 0.004, 0xf3d24a, K.cloth);
      for (let i = 0; i < 9; i++) add(S, SPH(0), 0x2a2a2a, TM(...onTorso(0.45 - i * 0.03, s * (0.415 - i * 0.009), 0.031), 0, 0, 0, [0.008, 0.0016, 0.002]), K.cloth); // prettier-ignore
    }
  }
  if (L.cushion) {
    add('foreL', SPH(1), 0xc73a4e, TM(0, -0.2, 0.045, 0, 0, 0, [0.036, 0.04, 0.024]), K.cloth);
    for (let i = 0; i < 6; i++) add('foreL', SPH(0), 0xf3f0e8, TM(cos(i) * 0.018, -0.2 + sin(i) * 0.02, 0.073, 0, 0, 0, 0.0042), K.metal);
  } // prettier-ignore
  if (L.keys) {
    // a watch chain, a ring of keys at the hip
    const chain = [];
    for (let i = 0; i <= 8; i++)
      chain.push(onTorso(0.12 - 0.026 * sin((i / 8) * PI), -0.1 - 0.8 * (i / 8), 0.026));
    line(chain, 0.006, 0.004, 0xe0b559, K.metal);
    add('hips', TOR(0.035, 0.004), 0xd6a64f, TM(-0.17, -0.06, 0.07, 0, 0.6, 0), K.metal);
    for (let i = 0; i < 4; i++) add('hips', CAPG(0.006, 0.06), [0xb8bcc2, 0xd6a64f][i % 2], TM(-0.17 + (i - 1.5) * 0.008, -0.125, 0.075, 0, 0, 0.2 * (i - 1.5)), K.metal); // prettier-ignore
  }
  if (L.scarf) {
    add(S, TOR(0.078, 0.024), L.scarf, TM(0, 0.548, 0.004, PI / 2 + 0.2, 0, 0, [1.06, 1.12, 1]), K.cloth);
    if (L.keys)
      for (const s of [-1, 1]) add(S, CAPG(0.026, 0.2), shade(L.scarf, s > 0 ? 1 : 0.86), TM(0.03 + s * 0.022, 0.42, 0.135, -0.12, 0, s * 0.1, [1, 1, 0.4]), K.cloth); // prettier-ignore
    else add(S, SPH(1), L.scarf, TM(0, 0.505, 0.098, 0.5, 0, 0, [0.055, 0.05, 0.017]), K.cloth);
  }
  if (L.gloves)
    for (const e of ['foreL', 'foreR']) add(e, CAPG(0.043, 0.05), L.gloves, TM(0, -0.215, 0), K.leather);
  if (L.hat === 'toque') {
    // a tall white hat: a stiff band, and the cloth puffed out over it in folds
    const g = geo('tb:toque', () => {
      const pos = [];
      const idx = [];
      const NU = 60;
      const prof = [[1, 0], [1.02, 0.32], [1.0, 0.62], [1.17, 0.72], [1.3, 0.92], [1.27, 1.1], [1.02, 1.22], [0.55, 1.27], [0, 1.25]]; // prettier-ignore
      prof.forEach(([r, y], j) => {
        for (let u = 0; u < NU; u++) {
          const a = (u / NU) * PI * 2;
          const f = j > 2 && j < 8 ? 1 + 0.055 * sin(a * 11 + sin(a * 3)) * (j > 6 ? 0.6 : 1) : 1;
          pos.push(
            sin(a) * 0.131 * r * f,
            y * 0.155,
            cos(a) * 0.15 * r * f - (j > 2 ? 0.012 * (y - 0.6) : 0),
          );
        }
      });
      for (let j = 0; j < prof.length - 1; j++)
        for (let u = 0; u < NU; u++) {
          const v = (u + 1) % NU;
          idx.push(j * NU + u, j * NU + v, (j + 1) * NU + v, j * NU + u, (j + 1) * NU + v, (j + 1) * NU + u);
        }
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      q.setIndex(idx);
      q.computeVertexNormals();
      return q;
    });
    add('head', g, L.hatCol, TM(0, 0.082, -0.006, -0.08, 0, 0.05), K.cloth);
  }
  if (HATS[L.hat]) hat(add, TM, K, shade, L.hat, L.hatCol);
}
/** The part of an apron below the waist: a curved piece hanging in front of the thighs. */
function skirt(len, w, spread) {
  const pos = [];
  const nor = [];
  const idx = [];
  const [NY, NX] = [9, 14];
  for (let j = 0; j <= NY; j++)
    for (let i = 0; i <= NX; i++) {
      const v = j / NY;
      const u = (i / NX) * 2 - 1;
      const a = u * (0.95 + 0.12 * v);
      const fold = 0.009 * sin(u * 9 + 1) * v;
      const rx = 0.182 + 0.02 * v * spread;
      const rz = 0.158 + 0.035 * v * spread + fold;
      pos.push(sin(a) * rx, 0.07 - len * v, cos(a) * rz);
      nor.push(sin(a), 0.1, cos(a));
    }
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i;
      const b = a + NX + 1;
      idx.push(a, b, b + 1, a, b + 1, a + 1, a, b + 1, b, a, a + 1, b + 1);
    }
  return made3(pos, nor, idx);
}

/* ---------------- cut and sewn ---------------- */
/** A piece of cloth or leather round the body, open in front from open(y) on either side (or only the front, inner). */
function sheet(at, y0, y1, open, d, rows, cols, front = false) {
  const pos = [];
  const nor = [];
  const idx = [];
  const n = new THREE.Vector3();
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      // cut out under the arms
      const turn = (i / cols) * PI * 2;
      const arm = front
        ? 0
        : 0.125 * Math.exp(-(((Math.abs(turn > PI ? turn - PI * 2 : turn) - 1.5) / 0.52) ** 2));
      const y = y0 + ((y1 - arm - y0) * j) / rows;
      const o = open(y);
      const a = front ? -o + (2 * o * i) / cols : o + ((PI * 2 - 2 * o) * i) / cols;
      // the hem stands off a little, and the cloth is never quite smooth
      const w = d + 0.0022 * sin(a * 9 + y * 30) + (j === 0 ? 0.004 : 0);
      const p = at(y, a, w);
      const q = at(y, a, w + 0.02);
      const u = at(y + 0.012, a, w);
      pos.push(...p);
      n.set(q[0] - p[0], (-(u[0] - p[0]) * sin(a) - (u[2] - p[2]) * cos(a)) * 0.8, q[2] - p[2]).normalize();
      nor.push(n.x, n.y, n.z);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const b = a + cols + 1;
      idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
  return made3(pos, nor, idx);
}
/** A strap along points; up(q) says which way is out. w wide, t thick. */
function ribbon(way, up, w, t, loop = false) {
  const c = new THREE.CatmullRomCurve3(
    way.map((p) => new THREE.Vector3(...p)),
    loop,
  );
  const n = way.length * 3;
  const pos = [];
  const nor = [];
  const idx = [];
  const [T, N, B] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i <= n; i++) {
    const q = c.getPoint(i / n);
    c.getTangent(i / n, T);
    N.set(...up(q)).normalize();
    B.crossVectors(T, N).normalize();
    N.crossVectors(B, T).normalize();
    // edge, two on top, edge
    for (const [x, h, s] of [
      [-1, 0, -1],
      [-0.8, 1, -0.35],
      [0.8, 1, 0.35],
      [1, 0, 1],
    ]) {
      // prettier-ignore
      pos.push(q.x + (B.x * x * w) / 2 + N.x * h * t, q.y + (B.y * x * w) / 2 + N.y * h * t, q.z + (B.z * x * w) / 2 + N.z * h * t); // prettier-ignore
      const l = Math.hypot(1, s);
      nor.push((N.x + B.x * s) / l, (N.y + B.y * s) / l, (N.z + B.z * s) / l);
    }
  }
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const a = i * 4 + k;
      idx.push(a, a + 1, a + 5, a, a + 5, a + 4);
      idx.push(a, a + 5, a + 1, a, a + 4, a + 5); // (seen from either side)
    }
  return made3(pos, nor, idx);
}
function made3(pos, nor, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
/* Hats: brim and crown in one piece, bent into shape. rim: how far the brim goes to the side and to the front, curl: how
   far its sides turn up, high: the crown, dent: how deep the crease on top is. */
const HATS = {
  bowler: { rim: [0.2, 0.205], curl: 0.05, dip: 0.01, high: 0.128, dent: 0, in: 0 },
  straw: { rim: [0.31, 0.31], curl: 0.02, dip: 0.04, high: 0.11, dent: 0.02, in: 0.08 },
  oilskin: { rim: [0.19, 0.2], curl: -0.03, dip: 0.05, high: 0.135, dent: 0, in: 0.02 },
};
function hat(add, TM, K, shade, kind, col) {
  const H = HATS[kind];
  const [ix, iz] = [0.128, 0.148]; // where it sits on the head
  const base = 0.088;
  // from the sweatband out under the brim, round its edge, back in on top, up the crown and in to the middle
  const line = [];
  for (let i = 0; i <= 6; i++) line.push(['b', i / 6, -0.006]);
  for (let i = 6; i >= 0; i--) line.push(['b', i / 6, 0.004]);
  for (let i = 1; i <= 5; i++) line.push(['c', i / 5]);
  for (let i = 1; i <= 7; i++) line.push(['t', i / 7]);
  const NU = 44;
  const pos = [];
  const idx = [];
  for (const [w, k, off] of line)
    for (let u = 0; u < NU; u++) {
      const a = (u / NU) * PI * 2;
      const sx = sin(a);
      const cz = cos(a);
      let x, y, z; // prettier-ignore
      if (w === 'b') {
        x = sx * (ix + (H.rim[0] - ix) * k);
        z = cz * (iz + (H.rim[1] - iz) * k);
        y = base + off + H.curl * k ** 1.7 * sx * sx - H.dip * k * k * cz * cz;
        x *= 1 - 0.1 * k * sx * sx * (H.curl / 0.085);
      } else {
        const front = Math.max(0, cz);
        const up = w === 'c' ? k : 1;
        const lean = 1 - 0.1 * up ** 1.5 - H.in * front ** 2 * up * 0.55;
        const r = w === 'c' ? 1 : Math.cos((k * PI) / 2) ** 0.62;
        x = sx * ix * lean * r;
        z = cz * iz * (1 - 0.09 * up) * r;
        y = base + H.high * up + (w === 't' ? 0.02 * (1 - (1 - k) ** 2) : 0);
        if (w === 't') y -= H.dent * Math.exp(-((x / 0.038) ** 2)) * Math.min(1, k * 1.8);
        if (kind !== 'straw' && w === 'c') y = base + H.high * Math.sin((k * PI) / 2.3) * 0.86;
        if (kind !== 'straw' && w === 't') y = base + H.high * 0.84 + 0.034 * Math.sin((k * PI) / 2);
      }
      pos.push(x, y, z);
    }
  for (let j = 0; j < line.length - 1; j++)
    for (let u = 0; u < NU; u++) {
      const v = (u + 1) % NU;
      const [a, b, c, d] = [j * NU + u, j * NU + v, (j + 1) * NU + v, (j + 1) * NU + u];
      idx.push(a, b, c, a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  add('head', g, col, TM(0, 0, -0.006, -0.06, 0, 0), K.cloth);
  // the band, a buckle at its side
  const way = [];
  for (let i = 0; i < 24; i++) way.push([sin((i / 24) * PI * 2) * (ix + 0.001), base + 0.022, cos((i / 24) * PI * 2) * (iz + 0.001)]); // prettier-ignore
  add('head', ribbon(way, (q) => [q.x, 0, q.z], 0.026, 0.005, true), shade(col, 0.45), TM(0, 0, -0.006, -0.06, 0, 0), K.leather); // prettier-ignore
}
