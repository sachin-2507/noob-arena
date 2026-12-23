/* global THREE, HUMAN */
// Who the eight rustlers are to look at, and the bandits: faces, clothes and hats from human.js, and what it does not
// have: the rocket pack, waistcoats, bandannas, gun belts, dusters.
const { PI, sin, cos } = Math;
export const TEAM = ['#c2452e', '#2f7f9c'];
const P = [
  { body: 'f', skin: 2, hair: 'braids', hairCol: 4, eyeCol: 0x5b7f4a, top: 'hoodie', topCol: 0xd8a23a, bottom: 'breeches', botCol: 0x5a3c28, shoes: 'boots', shoeCol: 0x3a2417, hat: 'wide', hatCol: 0xc98f3f, vest: 0x6b3a22, scarf: 0xb03a2a },
  { body: 'm', skin: 2, hair: 'bald', hairCol: 1, beard: 'full', eyeCol: 0x6b4426, top: 'tee', topCol: 0xb9b09c, bottom: 'jeans', botCol: 0x3a4a63, shoes: 'boots', shoeCol: 0x2a1c14, hat: 'none', hatCol: 0x4a4a4a, vest: 0x3c2a1e, apron: 1, gloves: 1 },
  { body: 'f', skin: 4, hair: 'afro', hairCol: 0, eyeCol: 0x3b2414, top: 'polo', topCol: 0x3f7f78, bottom: 'cargo', botCol: 0x6a5a44, shoes: 'boots', shoeCol: 0x4a3020, hat: 'none', hatCol: 0x3a3a3a, vest: 0x8a4a2a, goggles: 1, scarf: 0xe0b04a },
  { body: 'm', skin: 2, hair: 'short', hairCol: 3, beard: 'mustache', eyeCol: 0x4f7fb8, top: 'jacket', topCol: 0x4a3a2e, bottom: 'jeans', botCol: 0x2c3444, shoes: 'boots', shoeCol: 0x241812, hat: 'wide', hatCol: 0x2e2620, vest: 0x7a2a22, scarf: 0x2b2b2b },
  { body: 'f', skin: 3, hair: 'long', hairCol: 0, eyeCol: 0x6b4426, top: 'jacket', topCol: 0x7a2f3f, bottom: 'trousers', botCol: 0x2b2a30, shoes: 'boots', shoeCol: 0x1f1512, hat: 'wide', hatCol: 0x1f1b1c, vest: 0xc8a25a, scarf: 0xe8e0d0 },
  { body: 'm', skin: 1, hair: 'quiff', hairCol: 5, beard: 'goatee', eyeCol: 0x7d8b98, top: 'suit', topCol: 0x2a2a2f, bottom: 'trousers', botCol: 0x2a2a2f, shoes: 'boots', shoeCol: 0x141214, hat: 'bowler', hatCol: 0x19181b, vest: 0x5a2230 },
  { body: 'f', skin: 5, hair: 'bun', hairCol: 0, eyeCol: 0x3b2414, top: 'tank', topCol: 0xe6dcc6, bottom: 'breeches', botCol: 0x7a6a4c, shoes: 'boots', shoeCol: 0x50341f, hat: 'straw', hatCol: 0xd8c39a, vest: 0x4a5a3a, scarf: 0xd46a3a },
  { body: 'm', skin: 3, hair: 'spiky', hairCol: 1, beard: 'stubble', eyeCol: 0xa8742c, top: 'tee', topCol: 0xa83e2c, bottom: 'shorts', botCol: 0x5c5a48, shoes: 'boots', shoeCol: 0x4a2e1c, hat: 'cap', hatCol: 0x5a6a4a, vest: 0x3f3226, goggles: 1 },
]; // prettier-ignore
const BANDIT = [
  { body: 'm', skin: 2, hair: 'short', hairCol: 0, beard: 'full', top: 'jacket', topCol: 0x3a3630, bottom: 'jeans', botCol: 0x2f2f33, shoes: 'boots', shoeCol: 0x1d1512, hat: 'wide', hatCol: 0x27221f, scarf: 0x1b1b1d, mask: 1 },
  { body: 'm', skin: 1, hair: 'bald', hairCol: 1, beard: 'mustache', top: 'tee', topCol: 0x6a5a48, bottom: 'cargo', botCol: 0x3a352c, shoes: 'boots', shoeCol: 0x1d1512, hat: 'beanie', hatCol: 0x4a2a22, vest: 0x2a221c, scarf: 0x5a1f1a, mask: 1 },
  { body: 'f', skin: 3, hair: 'ponytail', hairCol: 0, top: 'hoodie', topCol: 0x3f3a35, bottom: 'trousers', botCol: 0x26242a, shoes: 'boots', shoeCol: 0x1d1512, hat: 'wide', hatCol: 0x3a2c22, scarf: 0x2b2b2b, mask: 1 },
]; // prettier-ignore
const BASE = { grip: true, glasses: 'none', beard: 'none' };
const made = new Map();
/** who: 0..7 a rustler, 100.. a bandit; team: -1 none, 0, 1 (their colour goes on the pack and the scarf). */
export function LOOK(who, team = -1) {
  const key = `${who}|${team}`;
  if (made.has(key)) return made.get(key);
  const L = { ...BASE, ...(who >= 100 ? BANDIT[(who - 100) % BANDIT.length] : P[who % P.length]) };
  const col = team >= 0 ? parseInt(TEAM[team].slice(1), 16) : null;
  L.gear = (add, kit) => gear(add, kit, L, col);
  L.gearKey = key;
  made.set(key, L);
  return L;
}
export const colourOf = (who, team) => (team >= 0 ? TEAM[team] : ['#e0a63c', '#b5b0a0', '#3f9f94', '#8a6a52', '#c24a68', '#8c8c9c', '#d9743f', '#7f9a55'][who % 8]); // prettier-ignore

function gear(add, kit, L, col) {
  const { TM, SPH, CYL, CAPG, TOR, geo, shade } = HUMAN.kit;
  const K = HUMAN.KIND;
  const { onTorso, fem } = kit;
  const S = 'spine';
  /* the rocket pack: two boilers of brass and iron, a gauge, pipes, nozzles, straps over the shoulders */
  const main = col ?? [0xb8863a, 0x9a5a34, 0x3f8a80, 0x8a3a30, 0xa8904a, 0x55555f, 0xb06a3a, 0x6a7a48][Math.abs(parseInt(L.gearKey, 10) || 0) % 8]; // prettier-ignore
  const z = -0.235;
  for (const s of [-1, 1]) {
    add(S, CYL(), main, TM(s * 0.115, 0.2, z, 0, 0, 0, [0.088, 0.36, 0.088]), K.metal);
    add(S, SPH(1), 0xc99a4a, TM(s * 0.115, 0.38, z, 0, 0, 0, [0.088, 0.075, 0.088]), K.metal);
    add(S, SPH(1), 0x4a4440, TM(s * 0.115, 0.02, z, 0, 0, 0, [0.086, 0.055, 0.086]), K.metal);
    for (const y of [0.06, 0.2, 0.34]) add(S, TOR(0.09, 0.008), 0xd0a052, TM(s * 0.115, y, z, PI / 2, 0, 0), K.metal); // prettier-ignore
    // a bell under each
    add(S, geo('rr:bell', () => new THREE.CylinderGeometry(0.03, 0.068, 0.11, 14, 1, true)), 0x3a3431, TM(s * 0.115, -0.065, z), K.metal); // prettier-ignore
    add(S, geo('rr:bell2', () => new THREE.CylinderGeometry(0.066, 0.028, 0.1, 14, 1, true).scale(-1, 1, 1)), 0x5a2a14, TM(s * 0.115, -0.062, z), K.metal); // prettier-ignore
    // a strap from the pack over the shoulder and down to the belt
    const way = [[s * 0.108, 0.33, -0.17], [s * 0.106, 0.47, -0.115], [s * 0.106, 0.515, -0.03], [s * 0.104, 0.485, 0.06]]; // prettier-ignore
    for (let i = 0; i < 8; i++) way.push(onTorso(0.42 - i * 0.046, s * (0.62 - i * 0.03), 0.021));
    add(S, ribbon(way, (q) => (q.y > 0.44 ? [0, q.y - 0.4, q.z * 0.8] : [q.x, 0, q.z]), 0.042, 0.008), 0x3f2a1a, TM(), K.leather); // prettier-ignore
  }
  add(S, CYL(), 0x54402c, TM(0, 0.2, z + 0.05, 0, 0, 0, [0.075, 0.3, 0.05]), K.leather);
  add(S, CYL(), 0xd0a052, TM(0, 0.29, z - 0.06, PI / 2, 0, 0, [0.038, 0.02, 0.038]), K.metal);
  add(S, CYL(), 0xf1e8d2, TM(0, 0.29, z - 0.071, PI / 2, 0, 0, [0.031, 0.003, 0.031]), K.cloth);
  add(S, CAPG(0.011, 0.16), 0xb87333, TM(0, 0.41, z, 0, 0, PI / 2), K.metal);
  /* a buckle where the straps meet, and the gun belt */
  const bz = onTorso(0.21, 0, 0.022);
  add(S, CYL(), 0xd6a64f, TM(bz[0], bz[1], bz[2], PI / 2, 0, 0, [0.03, 0.012, 0.03]), K.metal);
  const belt = [];
  const beltAt = (a, d) => onTorso(0.072 - 0.022 * sin(a), a, d);
  for (let i = 0; i < 28; i++) belt.push(beltAt((i / 28) * PI * 2, 0.02));
  add(
    S,
    ribbon(belt, (q) => [q.x, 0, q.z], 0.05, 0.009, true),
    0x4a2f1c,
    TM(),
    K.leather,
  );
  for (let i = 0; i < 34; i++) {
    const a = 0.45 + (i / 33) * (PI * 2 - 0.9);
    const p = beltAt(a, 0.033);
    add(S, CAPG(0.0058, 0.024), i % 7 === 3 ? 0x5a3a22 : 0xd6a64f, TM(...p), K.metal);
  }
  const bk = beltAt(0, 0.034);
  add(S, CYL(), 0xd6a64f, TM(bk[0], bk[1], bk[2], PI / 2, 0, 0, [0.036, 0.01, 0.028]), K.metal);
  // a holster on the hip
  const ho = beltAt(-1.42, 0.05);
  add(
    'hips',
    CAPG(0.036, 0.13),
    0x4a2f1c,
    TM(ho[0] * 1.02, -0.06, ho[2], 0.1, 0, -0.06, [0.62, 1, 1.1]),
    K.leather,
  );
  /* a waistcoat over the shirt */
  if (L.vest) {
    const v = L.vest;
    const open = (y) => 0.13 + 0.55 * Math.max(0, (y - 0.2) / 0.26) ** 1.3;
    const loose = 0.016;
    add(S, sheet(onTorso, 0.045, 0.43, open, loose, 15, 40), v, TM(), K.leather);
    // a darker edge down the front, brass buttons, a watch chain
    for (const s of [-1, 1]) {
      const way = [];
      for (let i = 0; i <= 9; i++)
        way.push(onTorso(0.05 + i * 0.041, s * (open(0.05 + i * 0.041) + 0.02), loose + 0.002));
      add(
        S,
        ribbon(way, (q) => [q.x, 0, q.z], 0.018, 0.004),
        shade(v, 0.66),
        TM(),
        K.leather,
      );
    }
    for (let i = 0; i < 3; i++) add(S, SPH(0), 0xd6a64f, TM(...onTorso(0.1 + i * 0.05, -0.17, loose + 0.006), 0, 0, 0, [0.009, 0.009, 0.006]), K.metal); // prettier-ignore
    const chain = [];
    for (let i = 0; i <= 8; i++)
      chain.push(onTorso(0.155 - 0.028 * sin((i / 8) * PI), -0.2 + 0.75 * (i / 8), loose + 0.008));
    add(
      S,
      ribbon(chain, (q) => [q.x, 0, q.z], 0.006, 0.004),
      0xd6a64f,
      TM(),
      K.metal,
    );
  }
  if (L.apron)
    add(
      S,
      sheet(onTorso, 0.03, 0.4, () => 0.62, 0.021, 10, 14, true),
      0x4d3322,
      TM(),
      K.leather,
    );
  /* a bandanna: knotted round the neck, or pulled up over the nose */
  const sc = col ?? L.scarf;
  if (sc) {
    add(S, TOR(0.076, 0.022), sc, TM(0, 0.548, 0.004, PI / 2 + 0.2, 0, 0, [1.06, 1.12, 1]), K.cloth);
    add(S, SPH(1), sc, TM(0, 0.5, 0.098, 0.5, 0, 0, [0.062, 0.062, 0.017]), K.cloth);
    add(S, SPH(0), shade(sc, 0.8), TM(0, 0.545, -0.088, 0, 0, 0, 0.024), K.cloth);
  }
  if (L.mask && sc) add('head', geo('rr:mask', () => { const g = new THREE.SphereGeometry(1, 20, 12, 0.35, PI - 0.7, 1.42, 1.3); return g; }), sc, TM(0, 0.005, 0.012, 0, 0, 0, [0.131, 0.146, 0.147]), K.cloth); // prettier-ignore
  if (HATS[L.hat]) hat(add, TM, K, shade, L.hat, L.hatCol);
  if (L.goggles) {
    // pushed up on the forehead
    for (const s of [-1, 1]) {
      add(
        'head',
        CYL(),
        0xc99a4a,
        TM(s * 0.042, 0.092, 0.118, PI / 2 - 0.42, 0, 0, [0.034, 0.03, 0.034]),
        K.metal,
      );
      add(
        'head',
        CYL(),
        0x2b4a52,
        TM(s * 0.042, 0.099, 0.133, PI / 2 - 0.42, 0, 0, [0.027, 0.004, 0.027]),
        K.eye,
      );
    }
    add(
      'head',
      TOR(0.134, 0.01),
      0x3a2417,
      TM(0, 0.078, -0.008, PI / 2 - 0.12, 0, 0, [0.95, 1.05, 1]),
      K.leather,
    );
  }
  if (L.gloves) for (const e of ['foreL', 'foreR']) try { add(e, CAPG(0.036, 0.05), 0x4a2f1c, TM(0, -0.22, 0), K.leather); } catch {} // prettier-ignore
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
  wide: { rim: [0.27, 0.275], curl: 0.085, dip: 0.022, high: 0.152, dent: 0.045, in: 0.24 },
  bowler: { rim: [0.2, 0.205], curl: 0.05, dip: 0.01, high: 0.128, dent: 0, in: 0 },
  straw: { rim: [0.31, 0.31], curl: 0.02, dip: 0.04, high: 0.11, dent: 0.02, in: 0.08 },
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
        if (kind === 'bowler' && w === 'c') y = base + H.high * Math.sin((k * PI) / 2.3) * 0.86;
        if (kind === 'bowler' && w === 't') y = base + H.high * 0.84 + 0.034 * Math.sin((k * PI) / 2);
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
