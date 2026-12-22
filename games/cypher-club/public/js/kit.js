/* global THREE, REAL */
// Small things everything in the club is made with: materials, lettering, neon tubes, soft shadows, posters.
export const { C, Batch, LOW, canvas } = REAL;
REAL.init({ dir: 'assets/tex/' });
export const PI = Math.PI;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

const M = REAL.vm;
/** The surfaces in here, by what they are. */
export const mats = {
  brick: M('brick', { foot: 0.7, macro: 0.3, tile: 2.1 }),
  brickDark: M('brick', { macro: 0.35, tile: 2.1, foot: 0.5, nrm: 1.2 }),
  concrete: M('concrete', { macro: 0.25, foot: 0.6 }),
  slab: M('concreteFloor', { macro: 0.3, rough: 0.55, tile: 3.4 }),
  planks: M('planks', { macro: 0.22, rough: 0.42, nrm: 0.5 }),
  wood: M('wood', { rough: 0.42, nrm: 0.4 }),
  woodRaw: M('wood', { rough: 0.8 }),
  bar: M('wood', { rough: 0.16, nrm: 0.12, tile: 1.6 }),
  plate: M('metalPlate', { macro: 0.1 }),
  shutter: M('shutter', { macro: 0.15 }),
  leather: M('leather', { macro: 0.12, tile: 0.7 }),
  fabric: M('fabric', { rough: 0.95 }),
  asphalt: M('asphalt', { wet: 0.75, puddles: 0.75, macro: 0.3 }),
  paint: M('plain', { rough: 0.55 }),
  matte: M('plain', { rough: 0.92 }),
  gloss: M('plain', { rough: 0.16, env: 1.3 }),
  rubber: M('plain', { rough: 0.82 }),
  chrome: M('plain', { rough: 0.14, metal: 1, env: 1.5 }),
  brass: M('plain', { rough: 0.24, metal: 1, env: 1.4 }),
  steel: M('plain', { rough: 0.42, metal: 0.85, env: 1.2 }),
  blackMetal: M('plain', { rough: 0.5, metal: 0.5 }),
};
/** Something that shines by itself; colour times power, well above 1 so the camera blooms. */
export function glow(color, power = 3) {
  const m = new THREE.MeshBasicMaterial({ fog: false });
  m.color.copy(C(color, power));
  m.userData = { base: C(color, power).clone(), noShadow: true };
  m.dim = (k) => m.color.copy(m.userData.base).multiplyScalar(k);
  return m;
}
/** A picture on something flat; own light adds a glow of its own. */
export function picture(tex, { rough = 0.8, light = 0, metal = 0, alpha = false, bump } = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: rough,
    metalness: metal,
    vertexColors: true,
    transparent: alpha,
    depthWrite: !alpha,
  });
  if (alpha) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
  }
  if (light) {
    m.emissive.setRGB(1, 1, 1);
    m.emissiveMap = tex;
    m.emissiveIntensity = light;
  }
  if (bump) {
    m.bumpMap = tex;
    m.bumpScale = bump;
  }
  m.userData.noShadow = true;
  return REAL.patch(m);
}

/* ---------------- shapes ---------------- */
const shapes = new Map();
const once = (k, f) => shapes.get(k) || shapes.set(k, f()).get(k);
/** A box with its edges rounded off, centred. */
export function round(w, h, d, r = 0.02, s = 0) {
  // small things need fewer steps round their corners
  const big = Math.max(w, h, d);
  s = s || (LOW || big < 0.12 ? 1 : big < 0.45 ? 2 : 3);
  return once(`r${w}|${h}|${d}|${r}|${s}`, () => {
    const a = new THREE.Shape();
    const [X, Y] = [w / 2 - r, h / 2 - r];
    a.moveTo(-X, -h / 2);
    a.lineTo(X, -h / 2);
    a.absarc(X, -Y, r, -PI / 2, 0);
    a.lineTo(w / 2, Y);
    a.absarc(X, Y, r, 0, PI / 2);
    a.lineTo(-X, h / 2);
    a.absarc(-X, Y, r, PI / 2, PI);
    a.lineTo(-w / 2, -Y);
    a.absarc(-X, -Y, r, PI, PI * 1.5);
    const b = Math.min(r * 0.7, d * 0.4);
    const g = new THREE.ExtrudeGeometry(a, {
      depth: d - b * 2,
      bevelThickness: b,
      bevelSize: b,
      bevelOffset: -b,
      bevelSegments: s,
      curveSegments: s * 2,
    });
    g.translate(0, 0, -(d - b * 2) / 2);
    return g;
  });
}
/** Turned on a lathe from [radius, height] points; smooth. */
export function turned(pts, seg = LOW ? 14 : 22) {
  return once(`l${JSON.stringify(pts)}${seg}`, () => {
    const g = new THREE.LatheGeometry(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      seg,
    );
    g.computeVertexNormals();
    return g;
  });
}
export function ring(R, r, seg = LOW ? 20 : 32, arc = PI * 2) {
  seg = Math.max(8, Math.min(seg, Math.round(R < 0.04 ? 14 : R < 0.12 ? 24 : seg)));
  return once(
    `t${R}|${r}|${seg}|${arc}`,
    () => new THREE.TorusGeometry(R, r, LOW || r < 0.012 ? 5 : 8, seg, arc),
  );
}
/** A hose, cable or bent pipe through points. */
export function pipe(points, r, seg = 24, side = 7) {
  return new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      points.map((p) => V(...p)),
      false,
      'catmullrom',
      0.35,
    ),
    seg,
    r,
    side,
  );
}

/* ---------------- soft shadows where things stand ---------------- */
const shade = canvas(
  128,
  128,
  (g) => {
    const d = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const q = (v) => {
          const e = Math.min(v, 127 - v) / 34;
          return e >= 1 ? 1 : e * e * (3 - 2 * e);
        };
        d.data[(y * 128 + x) * 4 + 3] = 235 * q(x) * q(y);
      }
    g.putImageData(d, 0, 0);
  },
  { srgb: false },
);
const shadeMat = new THREE.MeshBasicMaterial({
  map: shade,
  transparent: true,
  depthWrite: false,
  fog: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
shadeMat.userData.noShadow = true;
/** Darkens the floor under a w by d thing. */
export function under(b, x, z, w, d, y = 0.004, ry = 0) {
  const [X, Z] = [w / 2 + 0.16, d / 2 + 0.16];
  b.at(x, y, z, ry);
  b.quad(shadeMat, [-X, 0, Z], [X, 0, Z], [X, 0, -Z], [-X, 0, -Z]);
  b.pop();
}
/** And a wall behind something hung on it (facing +z before turning). */
export function behind(b, x, y, z, w, h, ry = 0) {
  const [X, Y] = [w / 2 + 0.12, h / 2 + 0.12];
  b.at(x, y, z, ry);
  b.quad(
    shadeMat,
    [-X, -Y - 0.04, 0.006],
    [X, -Y - 0.04, 0.006],
    [X, Y - 0.04, 0.006],
    [-X, Y - 0.04, 0.006],
  );
  b.pop();
}
/** Dark round spots that follow people's feet. */
export function blobs(n) {
  const t = canvas(
    64,
    64,
    (g) => {
      const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
      r.addColorStop(0, 'rgba(0,0,0,.72)');
      r.addColorStop(0.45, 'rgba(0,0,0,.4)');
      r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
    },
    { srgb: false },
  );
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false });
  const o = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), m, n);
  o.frustumCulled = false;
  o.count = 0;
  o.renderOrder = 1;
  return o;
}

/* ---------------- neon ---------------- */
/* One stroke of the glass-bender's torch each: s bends smoothly through its points, l goes straight. */
const FONT = {
  A: [0.7, 'l0,0 .35,1 .7,0', 'l.14,.38 .56,.38'],
  B: [0.66, 'l0,0 0,1', 's0,1 .36,1 .56,.78 .36,.53 0,.53', 's0,.53 .4,.53 .64,.27 .4,0 0,0'],
  C: [0.66, 's.66,.8 .52,.95 .32,1 .1,.86 0,.5 .1,.14 .32,0 .52,.05 .66,.2'],
  D: [0.68, 'l0,0 0,1', 's0,1 .28,1 .58,.82 .68,.5 .58,.18 .28,0 0,0'],
  E: [0.56, 'l.56,1 0,1 0,0 .56,0', 'l0,.52 .46,.52'],
  F: [0.54, 'l.54,1 0,1 0,0', 'l0,.52 .44,.52'],
  G: [0.7, 's.66,.82 .5,.96 .32,1 .1,.86 0,.5 .1,.14 .34,0 .56,.06 .68,.24', 'l.68,.24 .68,.48 .42,.48'],
  H: [0.66, 'l0,0 0,1', 'l.66,0 .66,1', 'l0,.52 .66,.52'],
  I: [0.02, 'l0,0 0,1'],
  K: [0.64, 'l0,0 0,1', 'l.62,1 0,.44', 'l.2,.62 .64,0'],
  L: [0.54, 'l0,1 0,0 .54,0'],
  M: [0.82, 'l0,0 0,1 .41,.34 .82,1 .82,0'],
  N: [0.68, 'l0,0 0,1 .68,0 .68,1'],
  O: [0.72, 's.36,1 .1,.86 0,.5 .1,.14 .36,0 .62,.14 .72,.5 .62,.86 .36,1'],
  P: [0.64, 'l0,0 0,1', 's0,1 .38,1 .63,.74 .38,.47 0,.47'],
  R: [0.66, 'l0,0 0,1', 's0,1 .38,1 .62,.75 .38,.5 0,.5', 'l.3,.5 .66,0'],
  S: [0.62, 's.6,.82 .46,.97 .28,1 .06,.88 .06,.66 .32,.52 .58,.38 .58,.13 .34,0 .14,.03 0,.18'],
  T: [0.66, 'l0,1 .66,1', 'l.33,1 .33,0'],
  U: [0.68, 's0,1 0,.4 .1,.1 .34,0 .58,.1 .68,.4 .68,1'],
  V: [0.68, 'l0,1 .34,0 .68,1'],
  W: [0.94, 'l0,1 .22,0 .47,.72 .72,0 .94,1'],
  X: [0.66, 'l0,0 .66,1', 'l0,1 .66,0'],
  Y: [0.7, 'l0,1 .35,.5 .7,1', 'l.35,.5 .35,0'],
  '&': [0.72, 's.72,0 .3,.5 .16,.8 .34,1 .5,.8 .1,.42 .04,.16 .28,0 .56,.12 .7,.42'],
  '!': [0.02, 'l0,1 0,.32', 'l0,.06 0,.03'],
  ' ': [0.3],
};
const tubeOf = (path) => {
  const smooth = path[0] === 's';
  const p = path
    .slice(1)
    .split(' ')
    .map((q) => q.split(',').map(Number));
  return { smooth, p };
};
/** Draws tubes into a batch: strokes in the font's units, h high, r thick. Each stroke stands a little off the wall. */
export function strokes(b, m, list, h, r, x0 = 0, hold = null) {
  for (const path of list) {
    const { smooth, p } = tubeOf(path);
    const q = p.map(([x, y]) => [x0 + x * h, y * h, 0]);
    if (smooth) b.geo(m, pipe(q, r, q.length * 4, 6));
    else {
      for (let i = 0; i < q.length - 1; i++) b.bar(m, q[i], q[i + 1], r);
      for (let i = 1; i < q.length - 1; i++) b.ball(m, ...q[i], r, null, 8);
    }
    const ends = [q[0], q[q.length - 1]];
    for (const e of ends) {
      b.ball(m, ...e, r, null, 8);
      if (hold) {
        // the blacked-out ends turn back to the wall, held by a glass stand
        b.bar(mats.gloss, e, [e[0], e[1], -hold], r * 0.9, '#0d0d0e');
        b.cyl(mats.steel, e[0], e[1], -hold + 0.004, r * 2.2, r * 2.2, 0.008, '#8a8f94', 8, PI / 2);
      }
    }
  }
}
export function neonWidth(text, h, gap = 0.24) {
  let x = 0;
  for (const c of text) x += (FONT[c][0] + gap) * h;
  return x - gap * h;
}
/** A line of neon lettering centred at x, y, z (facing +z before turning). */
export function neonText(b, m, text, x, y, z, h, { ry = 0, r = h * 0.034, gap = 0.24, hold = 0.05 } = {}) {
  b.at(x, y, z, ry);
  let at = -neonWidth(text, h, gap) / 2;
  for (const c of text) {
    if (!FONT[c]) throw new Error(`no neon letter ${c}`);
    strokes(b, m, FONT[c].slice(1), h, r, at, hold);
    at += (FONT[c][0] + gap) * h;
  }
  b.pop();
}
export { FONT };

/* ---------------- printed things ---------------- */
export const FACE = {
  tag: '"Sedgwick Ave Display", "Permanent Marker", "Comic Sans MS", cursive',
  block: '"Anton", "Arial Narrow", Impact, sans-serif',
  body: '"Barlow Condensed", "Arial Narrow", sans-serif',
};
/** Waits (not for long) for the lettering to arrive, so signs are not painted in a stand-in face. */
export async function faces() {
  if (!document.fonts) return;
  const all = ['64px "Sedgwick Ave Display"', '64px Anton', '600 32px "Barlow Condensed"'].map((f) =>
    document.fonts.load(f).catch(() => 0),
  );
  await Promise.race([Promise.all(all), new Promise((ok) => setTimeout(ok, 3500))]);
}
export const seeded = REAL.rng;
/** Scuffs, dust and rubbed spots over a drawn picture. */
export function wear(g, w, h, n, rnd, out = true) {
  g.save();
  if (out) g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.1 + rnd() * 0.5;
    const s = rnd() ** 3 * 26 + 1;
    g.beginPath();
    g.ellipse(rnd() * w, rnd() * h, s * (1 + rnd() * 3), s * 0.5, rnd() * 3, 0, 7);
    g.fill();
  }
  g.restore();
}
