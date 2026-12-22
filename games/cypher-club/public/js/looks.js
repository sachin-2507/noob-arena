/* global THREE, HUMAN */
// Makes what people wear that HUMAN does not have: snapbacks, bucket hats, rope chains, prints, varsity sleeves,
// headphones, hoops, pads, high tops.
import { FACE } from './kit.js';
import { COLOURS, KEYS, PARTS, pack } from './wardrobe.js';
export * from './wardrobe.js';

const PI = Math.PI;
/* ================================ prints ================================ */
/* Words and pictures are drawn small, then every run of ink becomes a strip of cloth-coloured skin on the shirt. */
const bits = new Map();
function inkOf(what, nx, ny) {
  const key = `${what}|${nx}|${ny}`;
  if (bits.has(key)) return bits.get(key);
  const c = document.createElement('canvas');
  c.width = nx;
  c.height = ny;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.translate(nx / 2, ny / 2);
  const R = Math.min(nx, ny) / 2;
  if (what === '#star') {
    for (let k = 0; k < 10; k++)
      g.lineTo(
        Math.sin((k * PI) / 5) * (k % 2 ? 0.4 : 0.98) * R,
        -Math.cos((k * PI) / 5) * (k % 2 ? 0.4 : 0.98) * R,
      );
    g.fill();
  } else if (what === '#disc') {
    g.arc(0, 0, R * 0.96, 0, 7);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (const q of [0.78, 0.62]) {
      g.lineWidth = Math.max(1, R * 0.045);
      g.beginPath();
      g.arc(0, 0, R * q, 0, 7);
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, R * 0.42, 0, 7);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    g.beginPath();
    g.arc(0, 0, R * 0.3, 0, 7);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(0, 0, R * 0.07, 0, 7);
    g.fill();
  } else if (what === '#box') {
    const w = nx * 0.48;
    const h = ny * 0.34;
    g.lineWidth = R * 0.1;
    g.strokeRect(-w * 0.6, -h * 1.3, w * 1.2, h);
    g.fillRect(-w, -h * 0.75, w * 2, h * 2);
    g.globalCompositeOperation = 'destination-out';
    for (const s of [-1, 1]) {
      g.lineWidth = R * 0.09;
      g.beginPath();
      g.arc(s * w * 0.56, h * 0.35, h * 0.62, 0, 7);
      g.stroke();
      g.beginPath();
      g.arc(s * w * 0.56, h * 0.35, h * 0.2, 0, 7);
      g.fill();
    }
    g.fillRect(-w * 0.13, h * 0.1, w * 0.26, h * 0.5);
    g.fillRect(-w * 0.8, -h * 0.55, w * 1.6, h * 0.16);
  } else if (what === '#crown') {
    const [w, h] = [nx * 0.46, ny * 0.44];
    for (const [x, y] of [[-1, 1], [-1, -0.55], [-0.5, 0.2], [0, -1], [0.5, 0.2], [1, -0.55], [1, 1]]) g.lineTo(x * w, y * h); // prettier-ignore
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.fillRect(-w, h * 0.55, w * 2, h * 0.14);
  } else {
    let s = ny * 1.02;
    do g.font = `${s}px ${FACE.block}`;
    while (g.measureText(what).width > nx * 0.98 && (s *= 0.96) > 4);
    g.fillText(what, 0, ny * 0.05);
  }
  const d = g.getImageData(0, 0, nx, ny).data;
  const runs = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      if (d[(j * nx + i) * 4 + 3] < 110) continue;
      const a = i;
      while (i < nx && d[(j * nx + i) * 4 + 3] >= 110) i++;
      runs.push([a, i, j]);
    }
  bits.set(key, runs);
  return runs;
}
/** Runs of ink laid on a surface: map(u, v) gives a point, u and v from -0.5 to 0.5. */
function stamp(runs, nx, ny, map, flip = 1) {
  const pos = [];
  const idx = [];
  const step = Math.max(2, Math.round(nx / 16));
  for (const [a, b, j] of runs)
    for (let i = a; i < b; i += step) {
      const e = Math.min(b, i + step);
      const n = pos.length / 3;
      for (const [x, y] of [[i, j + 1], [e, j + 1], [e, j], [i, j]]) pos.push(...map(((x / nx) - 0.5) * flip, 0.5 - y / ny)); // prettier-ignore
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** A print on the chest (back false) or the back of a shirt: w and h in metres, its middle at height y. */
function onShirt(k, what, y, w, h, back, d = 0.0065) {
  const cell = 0.0029;
  const nx = Math.round(w / cell);
  const ny = Math.round(h / cell);
  const base = back ? PI : 0;
  // the angle on the body for a distance across it, row by row
  const rows = new Map();
  const row = (v) => {
    const q = Math.round(v * 200);
    if (rows.has(q)) return rows.get(q);
    const yy = y + v * h;
    const pts = [];
    for (let i = -20; i <= 20; i++) pts.push(k.onTorso(yy, base + (i / 20) * 1.35, k.loose + d));
    rows.set(q, pts);
    return pts;
  };
  return stamp(inkOf(what, nx, ny), nx, ny, (u, v) => {
    const x = u * w * (back ? -1 : 1);
    const p = row(v);
    const s = back ? -1 : 1;
    let i = 0;
    while (i < p.length - 2 && p[i + 1][0] * s < x * s) i++;
    const [a, b] = [p[i], p[i + 1]];
    const t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1)));
    return [x, a[1], a[2] + (b[2] - a[2]) * t];
  });
}

/* ================================ things worn ================================ */
const made = new Map();
const keep = (k, f) => made.get(k) || made.set(k, f()).get(k);
/** A ring of knitted ribs: radius r, height h, standing on y 0. */
const ribbed = (n, far) =>
  keep(`rib${n}${far}`, () => {
    const m = far ? n : n * 3;
    const rows = far ? [[0.97, 0], [1.03, 0.5], [0.97, 1]] : [[0.9, 0], [1, 0.03], [1.03, 0.25], [1.03, 0.75], [1, 0.97], [0.9, 1]]; // prettier-ignore
    const pos = [];
    const idx = [];
    rows.forEach(([r, y], j) => {
      for (let i = 0; i <= m; i++) {
        const a = (i / m) * PI * 2;
        const q = r * (1 + (far ? 0 : 0.022 * Math.cos(a * n)));
        pos.push(Math.sin(a) * q, y, Math.cos(a) * q);
        if (j && i) {
          const e = j * (m + 1) + i;
          idx.push(e - m - 2, e - m - 1, e - 1, e - 1, e - m - 1, e);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
const lathed = (key, pts, n) =>
  keep(`${key}${n}`, () => {
    if (pts[0][1] > pts[pts.length - 1][1]) pts.reverse(); // (from the bottom up, or it is inside out)
    const g = new THREE.LatheGeometry(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      n,
    );
    g.deleteAttribute('uv');
    return g;
  });
/** A cap's peak: nearly flat, thin, curved a little across. */
const peak = (far) =>
  keep(`peak${far}`, () => {
    const pos = [];
    const idx = [];
    const [U, W] = far ? [8, 2] : [22, 6];
    for (const s of [1, -1])
      for (let j = 0; j <= W; j++)
        for (let i = 0; i <= U; i++) {
          const a = -PI / 2 + (i / U) * PI;
          const k = j / W;
          // from the edge of the crown out to a squared-off front
          const [x0, z0] = [Math.sin(a) * 0.146, Math.cos(a) * 0.15];
          const sq = 1 / Math.pow(Math.abs(Math.sin(a)) ** 3 + Math.abs(Math.cos(a)) ** 3, 1 / 3);
          const [x1, z1] = [Math.sin(a) * 0.128 * sq, 0.05 + Math.cos(a) * 0.2 * sq];
          const x = x0 + (x1 - x0) * k;
          const z = z0 + (z1 - z0) * k * Math.max(0, Math.cos(a)) ** 0.35;
          pos.push(x, 0.012 - x * x * 1.1 + s * 0.0035 * (1 - 0.6 * k ** 4), z);
          if (i && j) {
            const e = (s > 0 ? 0 : (U + 1) * (W + 1)) + j * (U + 1) + i;
            const q = [e - U - 2, e - 1, e - U - 1, e - 1, e, e - U - 1];
            idx.push(...(s > 0 ? q : q.reverse()));
          }
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });

/* HUMAN calls this for every body it builds, with this = the look. */
function gear(add, k) {
  const { kit, KIND } = HUMAN;
  const { TM, SPH, CAPG, CYL, TOR, DOME } = kit;
  const X = this.worn;
  const far = kit.TOR(0.0503, 0.0102).parameters.radialSegments === 3;
  const { D, fem } = k;
  const trim = COLOURS[X.trim].hex;
  const gold = 0xd9a13a;
  const silver = 0xc9ced3;
  const V3 = THREE.Vector3;

  /* ---- prints ---- */
  if (X.print && !far) {
    const pic = X.print[0] === '#';
    const num = /^\d\d$/.test(X.print);
    const wide = fem ? 0.9 : 1;
    const put = (y, w, h, back, d) => add('spine', onShirt(k, X.print, y, w * wide, h, back, d), trim, TM());
    if (X.top === 'jersey') {
      put(0.33, 0.13, 0.15, false);
      put(0.3, 0.2, 0.22, true);
    } else if (X.top === 'hoodie') {
      if (pic || num) put(0.33, 0.13, 0.115, false);
      else put(0.33, 0.22, 0.075, false);
      put(0.29, 0.23, pic || num ? 0.2 : 0.1, true);
    } else if (X.top === 'varsity' || X.top === 'track' || X.top === 'jacket')
      put(0.32, 0.25, pic || num ? 0.2 : 0.11, true, 0.008);
    else if (X.top === 'tank') put(0.28, 0.16, pic || num ? 0.13 : 0.065, false);
    else if (X.top !== 'polo') {
      if (pic || num) put(0.34, 0.15, 0.14, false);
      else put(0.36, 0.23, 0.08, false);
    }
  }
  /* ---- tops with sleeves or stripes in a second colour ---- */
  const B = fem ? 'f' : 'm';
  for (const [side, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const [up, fo, th, sh] = [`upper${side}`, `fore${side}`, `thigh${side}`, `shin${side}`];
    if (X.top === 'varsity') {
      add(up, kit.sleeve(B, 'upper', 0.0165, 0.0165, -0.288, 0, s), trim, TM()).sewn = 1;
      add(fo, kit.sleeve(B, 'fore', 0.0165, 0.013, -0.225), trim, TM());
      for (const y of [-0.215, -0.232])
        add(fo, TOR(0.047 * (fem ? 0.88 : 1), 0.0032), trim, TM(0, y, 0, PI / 2, 0, 0));
    }
    if (X.top === 'track') {
      for (const z of [-0.018, 0.004, 0.026]) {
        add(
          up,
          kit.sleeve(B, 'upper', 0.0165, 0.0165, -0.28, 0, s),
          trim,
          TM(s * 0.002, 0, z, 0, 0, 0, [1, 1, 0.09]),
        );
        add(
          fo,
          kit.sleeve(B, 'fore', 0.0165, 0.0145, -0.215),
          trim,
          TM(s * 0.002, 0, z * 0.85, 0, 0, 0, [1, 1, 0.09]),
        );
      }
    }
    if (X.top === 'jersey')
      add(up, TOR(0.073 * (fem ? 0.86 : 1), 0.006), trim, TM(0, -0.135, 0, PI / 2, 0, 0));
    if (X.bottom === 'trackpants')
      for (const z of [-0.026, 0, 0.026]) {
        add(
          th,
          kit.sleeve(B, 'thigh', 0.011, 0.018, -0.48),
          trim,
          TM(s * 0.001, 0, z, 0, 0, 0, [1, 1, 0.065]),
        );
        add(
          sh,
          kit.sleeve(B, 'shin', 0.018, 0.012, -0.36, 0.8),
          trim,
          TM(s * 0.001, 0, z * 0.9, 0, 0, 0, [1, 1, 0.075]),
        );
      }
    /* ---- high tops: a padded collar over the ankle, more laces, a strap ---- */
    if (X.shoes === 'high') {
      const c = COLOURS[X.shoeCol].hex;
      const pale = new THREE.Color(c).getHSL({}).l > 0.5;
      add(sh, lathed('hi', [[0.05, 0], [0.058, 0.02], [0.064, 0.05], [0.0645, 0.08], [0.069, 0.1], [0.068, 0.112], [0.056, 0.116], [0.05, 0.1]], far ? 9 : 22), c, TM(0, -HUMAN.RIG.shin - 0.045, -0.004, 0.05, 0, 0, [0.92, 1, 1.14]), KIND.leather); // prettier-ignore
      if (!far) {
        for (let i = 0; i < 3; i++) add(sh, CAPG(0.003, 0.036), pale ? 0xc9c5bc : 0xf0eee8, TM(0.02, -HUMAN.RIG.shin - 0.012 + i * 0.02, 0.064 + i * 0.0035, 0.2, 0, -PI / 2)); // prettier-ignore
        add(sh, CYL(), kit.shade(c, pale ? 0.75 : 1.6), TM(0, -HUMAN.RIG.shin + 0.024, -0.003, 0.05, 0, 0, [0.0615, 0.016, 0.0755]), KIND.leather); // prettier-ignore
        add(
          sh,
          SPH(0),
          trim,
          TM(s * 0.06, -HUMAN.RIG.shin - 0.004, -0.004, 0, 0, 0, [0.004, 0.012, 0.012]),
          KIND.leather,
        );
      }
    }
    /* ---- wrists and knees ---- */
    if (X.extra === 'bands' || X.extra === 'all')
      if (s > 0 || X.extra === 'bands') {
        const long = X.top === 'hoodie' || X.top === 'varsity' || X.top === 'track' || X.top === 'jacket';
        const r = (long ? 0.05 : 0.039) * (fem ? 0.88 : 1);
        add(fo, ribbed(26, far), trim, TM(0, long ? -0.2 : -0.225, 0, 0, 0, 0, [r * 0.94, 0.062, r]));
      }
    if (X.extra === 'pads' || X.extra === 'all') {
      const r = X.bottom === 'shorts' ? 0 : 0.012;
      add(sh, SPH(1), 0x1a1b1d, TM(0, -0.012, 0.03 + r, 0, 0, 0, [0.062 + r, 0.082, 0.046]), KIND.leather);
      add(sh, SPH(1), 0x2c2e31, TM(0, -0.008, 0.055 + r, 0.1, 0, 0, [0.04, 0.052, 0.028]), KIND.leather);
      for (const y of [-0.055, 0.03])
        add(sh, TOR(0.063 + r, 0.006), 0x101113, TM(0, y, 0, PI / 2, 0, 0, [1, 1, 1]), KIND.leather);
    }
  }
  /* ---- chains ---- */
  const C = X.chain;
  if (C !== 'none') {
    const hi = C === 'silver' ? silver : C === 'star' ? 0xe8f4f6 : gold;
    const drop = { rope: 0.17, silver: 0.1, mic: 0.21, star: 0.19, c: 0.2 }[C];
    const top = D.topY;
    const cover =
      X.top === 'hoodie'
        ? 0.03
        : X.top === 'varsity' || X.top === 'track' || X.top === 'jacket'
          ? 0.006
          : 0.004;
    // round the back of the neck, over the collar bones and down the chest
    const spot = (t) => {
      const a = t * PI * 2;
      const f = 0.5 + 0.5 * Math.cos(a); // 1 at the front
      const y = top - 0.004 - f ** 1.7 * drop + (1 - f) * 0.012;
      const wide = X.top === 'hoodie' ? 0.098 : 0.079;
      const x = Math.sin(a) * wide * (1 - 0.2 * f ** 3);
      const neck = [x, y, 0.004 + Math.cos(a) * (X.top === 'hoodie' ? 0.092 : 0.074)];
      if (f < 0.34) return new V3(...neck);
      const p = k.onTorso(y, 0, k.loose + cover);
      const q = k.onTorso(y, Math.sin(a) * 0.62, k.loose + cover);
      const lay = new V3(x, y, Math.max(p[2] * 0.4 + q[2] * 0.6, q[2]) - x * x * 1.5);
      const w = Math.min(1, (f - 0.34) / 0.25);
      return new V3(...neck).lerp(lay, w * w * (3 - 2 * w));
    };
    const n = far ? 14 : C === 'silver' ? 44 : C === 'rope' ? 62 : 54;
    const fat = C === 'silver' ? 1.15 : C === 'rope' ? 1.25 : 0.85;
    const m = new THREE.Matrix4();
    const [a, b, z, x, y] = Array.from({ length: 5 }, () => new V3());
    for (let i = 0; i < n; i++) {
      const p = spot(i / n);
      a.copy(spot((i + 0.5) / n)).sub(spot((i - 0.5) / n));
      const len = a.length();
      y.copy(a).normalize();
      z.set(p.x, 0.25, p.z)
        .addScaledVector(y, -z.set(p.x, 0.25, p.z).dot(y))
        .normalize();
      x.crossVectors(y, z);
      m.makeBasis(x, y, z).setPosition(p);
      if (far) {
        add('spine', CAPG(0.0045, len * 1.1), hi, m.clone().multiply(TM(0, len * 0.5, 0)), KIND.metal);
        continue;
      }
      // links: each a flattened ring, every other one turned on its side; a rope's are small and twisted
      const turn = C === 'rope' ? i * 0.9 : i % 2 ? 0.5 : -0.5;
      m.multiply(TM(0, 0, 0.003, 0, turn, C === 'rope' ? 0.6 : 0));
      const r = (len / 0.0137) * 0.82;
      add('spine', TOR(0.0085, C === 'silver' ? 0.0028 : 0.0031), hi, m.clone().multiply(TM(0, 0, 0, 0, 0, 0, [0.72 * fat, r, 0.9 * fat])), KIND.metal); // prettier-ignore
    }
    b.copy(spot(0));
    const P = (g, c, mm) =>
      add('spine', g, c, TM(b.x, b.y, b.z + 0.004, -0.1, 0, 0).multiply(mm), KIND.metal);
    if (C === 'mic') {
      P(TOR(0.007, 0.002), hi, TM(0, -0.01, 0));
      P(SPH(1), hi, TM(0, -0.03, 0.006, 0, 0, 0, [0.0135, 0.0145, 0.0135]));
      if (!far)
        for (const q of [-0.35, 0, 0.35])
          P(TOR(0.0137, 0.0011), 0x8a6420, TM(0, -0.03, 0.006, PI / 2 + q, 0, 0));
      P(CYL(), 0x8a6420, TM(0, -0.0445, 0.006, 0, 0, 0, [0.0115, 0.004, 0.0115]));
      P(CYL(), hi, TM(0, -0.066, 0.006, 0, 0, 0, [0.0078, 0.04, 0.0078]));
    } else if (C === 'star') {
      const g = keep('star', () => {
        const s = new THREE.Shape();
        for (let i = 0; i < 10; i++)
          s.lineTo(
            Math.sin((i * PI) / 5) * (i % 2 ? 0.0125 : 0.028),
            Math.cos((i * PI) / 5) * (i % 2 ? 0.0125 : 0.028),
          );
        const e = new THREE.ExtrudeGeometry(s, {
          depth: 0.004,
          bevelThickness: 0.003,
          bevelSize: 0.002,
          bevelSegments: 1,
          curveSegments: 1,
        });
        e.deleteAttribute('uv');
        return e;
      });
      P(g, silver, TM(0, -0.03, 0.002));
      if (!far)
        for (let i = 0; i < 15; i++) {
          const [q, r] = [(i / 15) * PI * 2, i % 3 ? 0.0095 : 0.0185];
          P(SPH(0), 0xffffff, TM(Math.sin(q) * r, -0.03 + Math.cos(q) * r, 0.0095, 0, 0, 0, 0.0028));
        }
    } else if (C === 'c') {
      P(TOR(0.024, 0.0065, PI * 1.45), hi, TM(0, -0.034, 0.005, 0, 0, PI * 0.275));
      if (!far) for (let i = 0; i < 12; i++) P(SPH(0), 0xfff3d0, TM(Math.cos(0.86 + i * 0.414) * 0.024, -0.034 + Math.sin(0.86 + i * 0.414) * 0.024, 0.0118, 0, 0, 0, 0.0026)); // prettier-ignore
    }
  }

  /* ---- on the head ---- */
  if (X.ears !== 'none')
    for (const s of [-1, 1]) {
      const c = X.ears === 'hoops' ? gold : silver;
      if (X.ears === 'studs')
        add('head', SPH(0), 0xf4fbff, TM(s * 0.124, -0.057, -0.014, 0, 0, 0, 0.0055), KIND.metal);
      else
        add(
          'head',
          TOR(0.0235, 0.0024),
          c,
          TM(s * 0.123, -0.083, -0.014, 0, PI / 2 - s * 0.25, 0),
          KIND.metal,
        );
    }
  const H = X.hat;
  const hc = COLOURS[X.hatCol].hex;
  const T = (g, c, m, kind = KIND.cloth) => add('head', g, c, m, kind);
  if (H === 'snap' || H === 'back') {
    const f = H === 'snap' ? 0 : PI;
    const o = TM(0, 0.036, -0.004, -0.1, 0, 0).multiply(TM(0, 0, 0, 0, f, 0));
    const O = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => o.clone().multiply(TM(x, y, z, rx, ry, rz, s));
    T(DOME(0.5), hc, O(0, 0, 0, 0, 0, 0, [0.151, 0.158, 0.16]));
    T(TOR(0.1505, 0.004), kit.shade(hc, 0.8), O(0, 0.002, 0, PI / 2, 0, 0, [1, 1.06, 1]));
    T(peak(far), H === 'back' ? kit.shade(hc, 0.9) : hc, O(0, 0.002, 0, -0.03));
    T(SPH(0), trim, O(0, 0.159, 0, 0, 0, 0, [0.011, 0.007, 0.011]));
    if (!far) {
      // seams, eyelets, rows of stitching round the peak, the strap at the back
      for (let i = 0; i < 3; i++)
        T(
          TOR(0.1518, 0.0013, PI),
          kit.shade(hc, 0.72),
          O(0, 0, 0, 0, (i * PI) / 3 + PI / 6, 0, [1, 1.045, 1]),
        );
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2;
        T(
          TOR(0.005, 0.0014),
          kit.shade(hc, 0.6),
          O(Math.sin(a) * 0.108, 0.114, Math.cos(a) * 0.114, -0.75 * Math.cos(a), a, 0),
        );
      }
      T(TOR(0.034, 0.0035, PI), kit.shade(hc, 0.55), O(0, 0.004, -0.158, 0.1, PI, 0));
      T(CYL(), kit.shade(hc, 0.4), O(0, 0.008, -0.1565, 0.04, 0, 0, [0.034, 0.011, 0.004]));
      for (let i = -2; i <= 2; i++) T(SPH(0), 0x111213, O(i * 0.011, 0.008, -0.1605, 0, 0, 0, 0.0028));
      const n = 26;
      T(stamp(inkOf('C', n, n), n, n, (u, v) => {
        const [xx, yy] = [u * 0.07, 0.066 + v * 0.072];
        return [xx, yy, 0.1615 * Math.sqrt(Math.max(0, 1 - (xx / 0.151) ** 2 - (yy / 0.158) ** 2)) + 0.0025];
      }), trim, O(0, 0, 0)); // prettier-ignore
    }
  } else if (H === 'bucket') {
    const o = (s = 1) => TM(0, 0.03, -0.004, -0.06, 0, 0, s);
    T(lathed('bucket', [[0, 0.142], [0.1, 0.14], [0.121, 0.132], [0.137, 0.06], [0.149, 0.03], [0.178, -0.006], [0.206, -0.036], [0.2065, -0.04], [0.2, -0.038], [0.172, -0.011], [0.14, 0.02]], far ? 12 : 34), hc, o([1, 1, 1.07])); // prettier-ignore
    if (!far) {
      for (const [r, y] of [[0.16, 0.0175], [0.171, 0.0045], [0.182, -0.0075], [0.193, -0.0205]]) T(TOR(r, 0.0011), kit.shade(hc, 0.72), o([1, 1, 1.07]).multiply(TM(0, y, 0, PI / 2))); // prettier-ignore
      T(TOR(0.122, 0.0022), kit.shade(hc, 0.75), o([1, 1, 1.07]).multiply(TM(0, 0.131, 0, PI / 2)));
      T(TOR(0.1465, 0.0035), trim, o([1, 1, 1.07]).multiply(TM(0, 0.039, 0, PI / 2)));
      for (const s of [-1, 1])
        for (const z of [-0.03, 0.03])
          T(TOR(0.0055, 0.0015), silver, o().multiply(TM(s * 0.135, 0.072, z, 0, PI / 2, 0)), KIND.metal);
    }
  } else if (H === 'knit') {
    T(DOME(0.56), hc, TM(0, 0.03, -0.008, -0.16, 0, 0, [0.145, 0.172, 0.155]));
    T(ribbed(44, far), kit.shade(hc, 0.92), TM(0, 0.012, 0.004, -0.16, 0, 0, [0.15, 0.062, 0.162]));
    if (!far) {
      T(CYL(), trim, TM(0, 0.056, 0.1665, PI / 2 - 0.16, 0, 0, [0.022, 0.004, 0.015]));
      for (let i = 0; i < 9; i++)
        T(
          TOR(0.1455, 0.0012, PI),
          kit.shade(hc, 0.82),
          TM(0, 0.03, -0.008, -0.16, (i * PI) / 9, 0, [1, 1.185, 1.05]),
        );
    }
  } else if (H === 'band') {
    const o = TM(0, 0.052, -0.008, -0.14);
    T(lathed('band', [[0.139, -0.02], [0.1465, -0.018], [0.148, 0], [0.1455, 0.018], [0.138, 0.02]], far ? 12 : 30), hc, o.clone().multiply(TM(0, 0, 0, 0, 0, 0, [1, 1, 1.1]))); // prettier-ignore
    T(SPH(1), hc, o.clone().multiply(TM(0, 0, -0.166, 0, 0, 0, [0.02, 0.015, 0.013])));
    for (const s of [-1, 1])
      T(
        SPH(1),
        kit.shade(hc, 0.92),
        o.clone().multiply(TM(s * 0.017, -0.045, -0.176, 0.25, 0, s * 0.35, [0.013, 0.047, 0.005])),
      );
    if (!far)
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * PI * 2;
        T(
          SPH(0),
          trim,
          o
            .clone()
            .multiply(
              TM(
                Math.sin(a) * 0.1475,
                i % 2 ? 0.007 : -0.007,
                Math.cos(a) * 0.1622,
                0,
                a,
                0,
                [0.0036, 0.0036, 0.0016],
              ),
            ),
        );
      }
  } else if (H === 'cans') {
    T(TOR(0.157, 0.009, PI), hc, TM(0, 0.012, -0.004, -0.06, 0, 0, [0.97, 1.13, 1.7]), KIND.leather);
    T(
      TOR(0.151, 0.007, PI * 0.6),
      0x151618,
      TM(0, 0.012, -0.004, -0.06, 0, PI * 0.2, [0.97, 1.13, 2]),
      KIND.leather,
    );
    for (const s of [-1, 1]) {
      T(CYL(), silver, TM(s * 0.152, 0.03, -0.006, 0, 0, 0, [0.004, 0.07, 0.009]), KIND.metal);
      T(CYL(), 0x141517, TM(s * 0.128, -0.022, -0.008, 0, 0, PI / 2, [0.05, 0.026, 0.043]), KIND.leather);
      T(CYL(), hc, TM(s * 0.148, -0.022, -0.008, 0, 0, PI / 2, [0.044, 0.02, 0.038]), KIND.leather);
      T(TOR(0.032, 0.0035), silver, TM(s * 0.159, -0.022, -0.008, 0, PI / 2, 0, [0.88, 1, 1]), KIND.metal);
      T(CYL(), trim, TM(s * 0.159, -0.022, -0.008, 0, 0, PI / 2, [0.02, 0.003, 0.018]), KIND.leather);
    }
  }
}
/** What HUMAN needs to make somebody with this look. */
export function dress(l) {
  const v = Object.fromEntries(
    KEYS.map((k) => [k, PARTS[k].list[l[k]] ? PARTS[k].list[l[k]].v : PARTS[k].list[0].v]),
  );
  const c = (k) => COLOURS[l[k]].hex;
  const covers = { none: 'none', cans: 'none', band: 'none' }[v.hat];
  return {
    ...HUMAN.look(v.body === 'f'),
    skin: v.skin,
    hair: v.hair,
    hairCol: v.hairCol,
    beard: v.body === 'f' ? 'none' : v.beard,
    eyeCol: v.skin > 2 ? 0x3b2414 : 0x5a3d26,
    top: { track: 'jacket', varsity: 'jacket', jersey: 'tee' }[v.top] || v.top,
    shut: v.top === 'track' || v.top === 'varsity' || v.top === 'jacket',
    topCol: c('topCol'),
    bottom: v.bottom === 'trackpants' ? 'trousers' : v.bottom,
    botCol: c('botCol'),
    shoes: v.shoes === 'high' ? 'sneakers' : v.shoes,
    shoeCol: c('shoeCol'),
    hat: covers || 'own', // (a hat HUMAN does not know: it tucks the hair in and leaves the hat to gear)
    glasses: v.glasses,
    jewel: v.extra === 'watch' || v.extra === 'all' ? 'watch' : 'none',
    worn: { ...v, trim: l.trim, topCol: l.topCol, hatCol: l.hatCol, shoeCol: l.shoeCol },
    gear,
    gearKey: pack(l),
  };
}
