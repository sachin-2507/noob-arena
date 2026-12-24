/* global THREE, REAL */
// Everything that stands about on the ship, piece by piece. Each builder draws in its own space: x to the right,
// z towards whoever stands in front of it, y up from the floor.
import { lightUp } from './light.js';
const { C, canvas } = REAL;
REAL.init({ dir: 'assets/tex/' });
export const PI = Math.PI;
const M = (name, o) => lightUp(REAL.vm(name, o));

export const mats = {
  steel: M('steel', { rough: 0.5, macro: 0.12 }),
  paint: M('plain', { rough: 0.5, macro: 0.1 }),
  chip: M('paint', { rough: 0.55, macro: 0.16, tile: 1.1 }),
  sheet: M('metalSheet', { macro: 0.16 }),
  plate: M('metalPlate', { macro: 0.2, tile: 1.6 }),
  grate: M('grate', { macro: 0.1 }),
  rust: M('rust', { macro: 0.2 }),
  tiles: M('tiles', { rough: 0.32, macro: 0.08 }),
  planks: M('planks', { rough: 0.6, macro: 0.2 }),
  teak: M('planks', { rough: 0.55, macro: 0.25, wet: 0.35, puddles: 0.3 }),
  parquet: M('planks', { rough: 0.32, macro: 0.12, nrm: 0.4, tile: 1.5 }),
  wood: M('wood', { rough: 0.42, nrm: 0.45 }),
  gloss: M('wood', { rough: 0.2, nrm: 0.12, tile: 1.5 }),
  carpet: M('fabric', { rough: 0.98, macro: 0.2, tile: 0.7 }),
  fabric: M('fabric', { rough: 0.95 }),
  leather: M('leather', { macro: 0.1 }),
  plain: M('plain', { rough: 0.55 }),
  matte: M('plain', { rough: 0.9 }),
  shine: M('plain', { rough: 0.18, env: 1.2 }),
  rubber: M('plain', { rough: 0.8 }),
  iron: M('plain', { rough: 0.45, metal: 0.35, env: 1.1 }),
  chrome: M('plain', { rough: 0.2, metal: 0.45, env: 1.6 }),
  brass: M('plain', { rough: 0.28, metal: 0.55, env: 1.5 }),
};
mats.glass = lightUp(new THREE.MeshStandardMaterial({ color: 0x9fb4bd, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 2, side: THREE.DoubleSide })); // prettier-ignore
mats.glass.userData.noShadow = true;

/** Things that shine by themselves. dim(k) turns all of one kind down together. */
const glow = (hex, power) => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  m.userData = { base: C(hex, power).clone(), noShadow: true };
  m.color.copy(m.userData.base);
  m.dim = (k) => m.color.copy(m.userData.base).multiplyScalar(k);
  return m;
};
mats.lamp = glow('#fff0d6', 5); // the ship's lamps
mats.red = glow('#ff2a1c', 0); // emergency lamps, lit only when there is trouble
mats.led = glow('#ffffff', 2.4); // small lights with colours of their own; never go out

/* ---------------- screens ---------------- */
const CELLS = 4;
const screenPic = canvas(1024, 1024, (g) => {
  const S = 256;
  const cell = (i, draw) => {
    g.save();
    g.translate((i % CELLS) * S, Math.floor(i / CELLS) * S);
    g.beginPath();
    g.rect(0, 0, S, S);
    g.clip();
    draw();
    g.restore();
  };
  const rnd = REAL.rng(5);
  const bg = (c) => {
    g.fillStyle = c;
    g.fillRect(0, 0, S, S);
  };
  const line = (c, w, pts) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  // 0 radar, 1 sea chart, 2 engine figures, 3 waves of a radio
  cell(0, () => {
    bg('#04150d');
    for (const r of [30, 60, 90, 118]) {
      g.strokeStyle = '#1f7d4b';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(128, 128, r, 0, 7);
      g.stroke();
    }
    line('#1f7d4b', 1, [[10, 128], [246, 128]]); // prettier-ignore
    line('#1f7d4b', 1, [[128, 10], [128, 246]]); // prettier-ignore
    const s = g.createConicGradient ? g.createConicGradient(-0.6, 128, 128) : null;
    if (s) {
      s.addColorStop(0, 'rgba(70,255,150,0.6)');
      s.addColorStop(0.16, 'rgba(70,255,150,0)');
      s.addColorStop(1, 'rgba(70,255,150,0)');
      g.fillStyle = s;
      g.beginPath();
      g.arc(128, 128, 118, 0, 7);
      g.fill();
    }
    g.fillStyle = '#9dffc6';
    for (let i = 0; i < 9; i++) g.fillRect(40 + rnd() * 170, 40 + rnd() * 170, 5, 5);
  });
  cell(1, () => {
    bg('#0d2a3c');
    g.fillStyle = '#5c5a3a';
    g.beginPath();
    g.moveTo(0, 0);
    for (let i = 0; i <= 12; i++) g.lineTo(30 + Math.sin(i * 1.7) * 22 + i * 4, i * 21);
    g.lineTo(0, 256);
    g.fill();
    for (let i = 0; i < 6; i++) line('#1d4a63', 1, Array.from({ length: 14 }, (_, k) => [k * 20, 40 + i * 36 + Math.sin(k + i) * 9])); // prettier-ignore
    line('#ffb14a', 3, [[90, 236], [130, 170], [176, 128], [226, 40]]); // prettier-ignore
  });
  cell(2, () => {
    bg('#081018');
    for (let i = 0; i < 5; i++) {
      g.fillStyle = '#15303f';
      g.fillRect(18, 24 + i * 44, 220, 24);
      g.fillStyle = ['#4fd08b', '#4fd08b', '#ffb14a', '#4fd08b', '#ff5a48'][i];
      g.fillRect(18, 24 + i * 44, 60 + rnd() * 140, 24);
    }
  });
  cell(3, () => {
    bg('#0b0f14');
    line('#7fd6ff', 3, Array.from({ length: 128 }, (_, k) => [k * 2, 90 + Math.sin(k * 0.4) * 38 * Math.sin(k * 0.05)])); // prettier-ignore
    line('#ff9d5c', 3, Array.from({ length: 128 }, (_, k) => [k * 2, 190 + Math.sin(k * 0.9) * 22 * Math.sin(k * 0.024 + 1)])); // prettier-ignore
  });
  // 4-7 what the cameras show (grey corridors), 8 a film, 9 a heartbeat, 10 text, 11 a map of the decks
  for (let i = 4; i < 8; i++)
    cell(i, () => {
      bg('#20262a');
      const [cx, cy] = [90 + rnd() * 80, 90 + rnd() * 50];
      for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]]) line('#5d6a70', 2, [[x, y], [cx + (x ? 28 : -28), cy + (y ? 30 : -22)]]); // prettier-ignore
      g.fillStyle = '#39444a';
      g.fillRect(cx - 28, cy - 22, 56, 52);
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.font = '700 18px monospace';
      g.fillText(`CAM ${i - 3}`, 12, 26);
    });
  cell(8, () => {
    const s = g.createLinearGradient(0, 0, 0, 256);
    s.addColorStop(0, '#2a1a2e');
    s.addColorStop(0.55, '#c8643c');
    s.addColorStop(1, '#1a1014');
    g.fillStyle = s;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#ffd9a0';
    g.beginPath();
    g.arc(150, 132, 26, 0, 7);
    g.fill();
    g.fillStyle = '#120b0e';
    g.fillRect(0, 160, 256, 96);
    g.fillRect(60, 110, 14, 60);
  });
  cell(9, () => {
    bg('#04120f');
    line('#54f0a8', 3, Array.from({ length: 128 }, (_, k) => [k * 2, 128 - (k % 32 === 14 ? 70 : k % 32 === 16 ? -34 : k % 32 === 24 ? 14 : 0)])); // prettier-ignore
  });
  cell(10, () => {
    bg('#0a0d10');
    for (let i = 0; i < 15; i++) {
      g.fillStyle = i % 5 ? '#8ea3ad' : '#ffb14a';
      g.fillRect(14, 14 + i * 16, 40 + rnd() * 180, 7);
    }
  });
  cell(11, () => {
    bg('#0c1a22');
    for (let i = 0; i < 3; i++) {
      g.strokeStyle = '#7fd6ff';
      g.lineWidth = 2;
      g.strokeRect(20, 24 + i * 76, 210, 52);
      for (let k = 1; k < 6; k++) line('#3d7d95', 2, [[20 + k * 35, 24 + i * 76], [20 + k * 35, 76 + i * 76]]); // prettier-ignore
    }
  });
});
mats.screen = new THREE.MeshBasicMaterial({ map: screenPic, vertexColors: true, fog: false });
mats.screen.color.setScalar(1.5);
mats.screen.userData.noShadow = true;

/* ---------------- shapes ---------------- */
const shapes = new Map();
const once = (k, f) => shapes.get(k) || shapes.set(k, f()).get(k);
/** A box whose edges are taken off, so that they catch the light. Centred. */
function chamfer(w, h, d, r) {
  return once(`${w}|${h}|${d}|${r}`, () => {
    const H = [w / 2, h / 2, d / 2];
    const [pos, nor, uv, idx] = [[], [], [], []];
    const id = (a, s) => ((s[0] > 0 ? 1 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 4 : 0)) * 3 + a;
    for (let q = 0; q < 8; q++) {
      const s = [q & 1 ? 1 : -1, q & 2 ? 1 : -1, q & 4 ? 1 : -1];
      for (let a = 0; a < 3; a++) {
        const p = s.map((v, i) => v * (i === a ? H[i] : H[i] - r));
        pos.push(...p);
        nor.push(...s.map((v, i) => (i === a ? v : 0)));
        uv.push(p[(a + 1) % 3] / 2 + 0.5, p[(a + 2) % 3] / 2 + 0.5);
      }
    }
    const v = (i) => new THREE.Vector3(...pos.slice(i * 3, i * 3 + 3));
    const n = (i) => new THREE.Vector3(...nor.slice(i * 3, i * 3 + 3));
    const tri = (a, b, c) => {
      const f = v(b)
        .sub(v(a))
        .cross(v(c).sub(v(a)));
      idx.push(...(f.dot(n(a).add(n(b)).add(n(c))) >= 0 ? [a, b, c] : [a, c, b]));
    };
    const quad = (a, b, c, e) => (tri(a, b, c), tri(a, c, e));
    const at = (o) => [0, 1, 2].map((i) => o[i]);
    for (let a = 0; a < 3; a++) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      for (const s of [-1, 1]) {
        quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => id(a, at({ [a]: s, [b]: x, [c]: y })))); // prettier-ignore
        for (const t of [-1, 1]) {
          const e = (ax, k) => id(ax, at({ [a]: s, [b]: t, [c]: k }));
          quad(e(a, -1), e(a, 1), e(b, 1), e(b, -1));
        }
      }
    }
    for (let q = 0; q < 8; q++) tri(q * 3, q * 3 + 1, q * 3 + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  });
}
/** The pen everything is drawn with: b a Batch; every call names a surface, a place (middle), sizes and a colour. */
export class Pen {
  constructor(b) {
    this.b = b;
  }
  at(x, y, z, ry = 0, rx = 0, rz = 0) {
    this.b.at(x, y, z, ry, rx, rz);
    return this;
  }
  pop() {
    this.b.pop();
    return this;
  }
  /** A box standing on y. */
  box(m, x, y, z, w, h, d, c, r = Math.min(0.018, w * 0.2, h * 0.2, d * 0.2)) {
    if (r <= 0) this.b.box(mats[m], x, y + h / 2, z, w, h, d, c);
    else this.b.geo(mats[m], chamfer(w, h, d, r), c, x, y + h / 2, z);
    return this;
  }
  /** A round thing, its middle at x, y, z; axis 'y' upright, or lying along 'x' or 'z'. */
  cyl(m, x, y, z, r, h, c, { r2 = r, axis = 'y', seg = 14 } = {}) {
    const g = once(`c${r}|${r2}|${h}|${seg}`, () => new THREE.CylinderGeometry(r2, r, h, seg));
    this.b.geo(mats[m], g, c, x, y, z, 0, axis === 'z' ? PI / 2 : 0, axis === 'x' ? PI / 2 : 0);
    return this;
  }
  ball(m, x, y, z, r, c, s = 1) {
    const g = once(`s${r}`, () => new THREE.SphereGeometry(r, 14, 10));
    this.b.geo(mats[m], g, c, x, y, z, 0, 0, 0, s);
    return this;
  }
  ring(m, x, y, z, r, t, c, { axis = 'y', arc = PI * 2, seg = 22 } = {}) {
    const g = once(`t${r}|${t}|${arc}|${seg}`, () => new THREE.TorusGeometry(r, t, 7, seg, arc));
    this.b.geo(mats[m], g, c, x, y, z, axis === 'x' ? PI / 2 : 0, axis === 'y' ? PI / 2 : 0, 0);
    return this;
  }
  bar(m, a, b, r, c, seg = 7) {
    this.b.bar(mats[m], a, b, r, c, seg);
    return this;
  }
  /** A lit picture (a cell of the screen sheet), its middle at x, y, z, leaning back by rx. */
  screen(i, x, y, z, w, h, { ry = 0, rx = 0, c } = {}) {
    const [u, v] = [(i % CELLS) / CELLS, 1 - Math.floor(i / CELLS) / CELLS - 1 / CELLS];
    const e = 0.004;
    this.b.at(x, y, z, ry, rx);
    this.b.quad(mats.screen, [-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], c, [u + e, v + e, u + 1 / CELLS - e, v + 1 / CELLS - e]); // prettier-ignore
    this.b.pop();
    return this;
  }
  led(x, y, z, c, r = 0.012) {
    this.b.box(mats.led, x, y, z, r * 2, r * 2, r * 2, c);
    return this;
  }
  /** A round dial with a needle, facing +z. */
  dial(x, y, z, r = 0.07, turn = 0.6) {
    this.cyl('brass', x, y, z, r * 1.14, 0.03, '#c9a45a', { axis: 'z', seg: 16 });
    this.cyl('matte', x, y, z + 0.016, r, 0.004, '#efe9da', { axis: 'z', seg: 16 });
    this.at(x, y, z + 0.02, 0, 0, turn)
      .box('matte', 0, 0, 0, 0.008, r * 0.8, 0.004, '#a32020', 0)
      .pop();
    return this;
  }
  /** A hand wheel facing +z. */
  wheel(x, y, z, r, c = '#a5281e') {
    this.ring('plain', x, y, z, r, r * 0.12, c, { axis: 'z' });
    for (let i = 0; i < 2; i++) this.at(x, y, z, 0, 0, (i * PI) / 2 + 0.4).box('plain', 0, -r, 0, r * 0.16, r * 2, r * 0.12, c, 0).pop(); // prettier-ignore
    this.cyl('iron', x, y, z - 0.03, r * 0.16, 0.12, '#6d7276', { axis: 'z', seg: 8 });
    return this;
  }
}

/* ---------------- furniture ---------------- */
const CREAM = '#ded6c2';
const DARKWOOD = '#7a4a2a';
const legs = (p, w, d, h, r, c, m = 'iron') => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.cyl(m, x * (w / 2 - r * 2), h / 2, z * (d / 2 - r * 2), r, h, c, { seg: 8 }); // prettier-ignore
};
const books = (p, rnd, x0, x1, y, z, d = 0.2) => {
  for (let x = x0; x < x1 - 0.05;) {
    const w = 0.025 + rnd() * 0.035;
    const h = 0.19 + rnd() * 0.09;
    if (rnd() < 0.94) p.b.box(mats.matte, x + w / 2, y + h / 2, z, w - 0.003, h, d * (0.8 + rnd() * 0.2), ['#6d2a22', '#27415a', '#3c5a3a', '#8a6a34', '#4a3448', '#c9bda0', '#26292c', '#7a3c1e'][Math.floor(rnd() * 8)]); // prettier-ignore
    x += w;
  }
};
export const PROPS = {
  diesel(p, w, h, d, rnd) {
    // a marine diesel: bedplate, crankcase with doors, eight cylinder heads, exhaust, catwalk and pipes
    const G = '#54705f';
    p.box('steel', 0, 0, 0, w, 0.3, d, '#3d4446', 0.03);
    p.box('paint', -0.3, 0.3, 0, w - 1.6, 1.05, d * 0.62, G, 0.05);
    p.box('paint', -0.3, 1.35, 0, w - 1.9, 0.45, d * 0.46, '#5f7d6b', 0.05);
    for (let i = 0; i < 8; i++) {
      const x = -3.55 + i * 0.93;
      for (const s of [-1, 1]) {
        p.box('paint', x, 0.45, s * d * 0.318, 0.62, 0.62, 0.05, '#4a6455', 0.02);
        for (const [a, b] of [[-0.26, 0.52], [0.26, 0.52], [-0.26, 0.98], [0.26, 0.98]]) p.cyl('iron', x + a, b, s * d * 0.33, 0.022, 0.05, '#8d9294', { axis: 'z', seg: 6 }); // prettier-ignore
        p.box('iron', x, 0.72, s * d * 0.345, 0.16, 0.03, 0.04, '#a4a9ab', 0.006);
      }
      p.cyl('paint', x, 1.98, 0, 0.32, 0.36, '#6f8c7a', { seg: 14 });
      p.cyl('iron', x, 2.2, 0, 0.26, 0.12, '#8f9698', { seg: 14 });
      for (const s of [-1, 1]) p.box('iron', x + s * 0.12, 2.24, 0, 0.09, 0.16, 0.3, '#7c8385', 0.01);
      p.bar('brass', [x, 2.1, 0.3], [x, 1.55, 0.62], 0.022, '#c08a4a');
      p.bar('rust', [x, 2.12, -0.24], [x, 2.62, -0.62], 0.085, '#a08a7c', 9);
    }
    p.cyl('rust', -0.3, 2.68, -0.66, 0.2, w - 1.7, '#b09a88', { axis: 'x' });
    p.cyl('paint', -0.3, 1.52, 0.66, 0.07, w - 1.8, '#a5281e', { axis: 'x', seg: 10 });
    p.cyl('paint', -0.3, 1.36, 0.78, 0.05, w - 1.8, '#33688a', { axis: 'x', seg: 10 });
    // flywheel guard and the shaft, turbo at the other end
    p.cyl('paint', w / 2 - 0.55, 0.98, 0, 0.82, 0.34, '#b98a1e', { axis: 'x', seg: 24 });
    p.cyl('iron', w / 2 - 0.2, 0.98, 0, 0.16, 0.7, '#a9aeb0', { axis: 'x' });
    p.cyl('rust', -w / 2 + 0.55, 1.9, -0.3, 0.42, 0.5, '#9c8a7a', { axis: 'x', seg: 18 });
    p.cyl('iron', -w / 2 + 0.3, 1.9, -0.3, 0.3, 0.4, '#7e8486', { axis: 'x', seg: 18 });
    p.box('paint', -w / 2 + 0.6, 0.3, 0.55, 0.5, 1.2, 0.3, '#cfc7b2');
    for (let i = 0; i < 3; i++)
      p.dial(-w / 2 + 0.46 + (i % 2) * 0.24, 1.32 - i * 0.2, 0.72, 0.075, 0.9 - i * rnd());
  },
  genset(p, w, h, d) {
    p.box('steel', 0, 0, 0, w, 0.18, d, '#3a3f42');
    p.box('paint', -0.5, 0.18, 0, 1.6, 1.0, 0.95, '#3f6a86', 0.04);
    p.cyl('paint', 0.85, 0.72, 0, 0.46, 1.05, '#4f7d9a', { axis: 'x', seg: 20 });
    for (let i = 0; i < 6; i++)
      p.ring('iron', 0.5 + i * 0.14, 0.72, 0, 0.465, 0.014, '#39505f', { axis: 'x' });
    p.box('paint', 0.85, 1.12, 0, 0.6, 0.4, 0.5, '#d6cfba');
    p.cyl('rust', -0.9, 1.45, 0.1, 0.1, 0.55, '#9c8a7a');
    p.cyl('plain', -0.1, 1.25, 0.2, 0.12, 0.14, '#a5281e');
    for (let i = 0; i < 9; i++) p.box('matte', -1.31, 0.3 + i * 0.09, 0, 0.02, 0.04, 0.8, '#1f2a31', 0);
    p.dial(0.74, 1.36, 0.26, 0.07).dial(0.96, 1.36, 0.26, 0.07, -0.5);
  },
  tank(p, w, h) {
    p.cyl('paint', 0, h / 2, 0, w / 2 - 0.05, h - 0.5, '#8c9aa0', { seg: 24 });
    p.ball('paint', 0, h - 0.27, 0, w / 2 - 0.06, '#8c9aa0', new THREE.Vector3(1, 0.32, 1));
    for (const y of [0.45, h / 2, h - 0.5])
      p.ring('iron', 0, y, 0, w / 2 - 0.04, 0.025, '#6b7579', { seg: 28 });
    for (let i = 0; i < 4; i++) p.at(0, 0, 0, (i * PI) / 2 + 0.5).box('steel', 0, 0, w / 2 - 0.15, 0.14, 0.4, 0.14, '#4a5154').pop(); // prettier-ignore
    p.dial(0, 1.45, w / 2 - 0.03, 0.09, -0.4);
    p.bar('brass', [0.3, 0.5, w / 2 - 0.12], [0.3, 1.9, w / 2 - 0.12], 0.025, '#b98a4a');
    p.box('matte', -0.3, 1.2, w / 2 - 0.075, 0.24, 0.16, 0.02, '#d8b23a', 0);
  },
  console(p, w, h, d) {
    p.box('paint', 0, 0, 0, w, 0.82, d, '#7e8b8e', 0.02);
    p.at(0, 0.82, 0.02, 0, 0.62).box('paint', 0, 0, 0, w, 0.05, d * 0.95, '#98a4a6', 0.012);
    for (let i = 0; i < 4; i++)
      p.at(-0.66 + i * 0.34, 0.055, -0.14, 0, -PI / 2)
        .dial(0, 0, 0, 0.085, 1.2 - i * 0.7)
        .pop();
    for (let i = 0; i < 12; i++) {
      p.cyl('plain', -0.7 + (i % 6) * 0.2, 0.065, 0.1 + Math.floor(i / 6) * 0.12, 0.024, 0.04, ['#c23a2c', '#2f8a52', '#d8b23a', '#33688a'][(i * 5) % 4], { seg: 10 }); // prettier-ignore
      if (i % 3 === 0) p.led(0.66, 0.07, -0.16 + i * 0.03, ['#ff4030', '#46ff8c'][i % 2], 0.014);
    }
    p.pop();
  },
  cabinet(p, w, h, d, rnd) {
    p.box('paint', 0, 0.06, 0, w - 0.01, h - 0.06, d, '#a7adab', 0.012);
    p.box('steel', 0, 0, 0, w - 0.06, 0.08, d - 0.06, '#34393b', 0);
    p.box('paint', 0, 0.16, d / 2, w - 0.09, h - 0.28, 0.018, '#b3b9b6', 0.006);
    p.box('iron', w / 2 - 0.12, h * 0.5, d / 2 + 0.02, 0.03, 0.18, 0.03, '#5b6163');
    p.box('matte', 0, h - 0.42, d / 2 + 0.01, w * 0.5, 0.14, 0.012, '#d8b23a', 0);
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) p.led(-w * 0.3 + i * 0.1, h - 0.56, d / 2 + 0.018, rnd() < 0.25 ? '#ff4030' : rnd() < 0.4 ? '#ffb040' : '#46ff8c'); // prettier-ignore
    for (let i = 0; i < 5; i++)
      p.box('matte', 0, 0.3 + i * 0.05, d / 2 + 0.008, w * 0.6, 0.016, 0.01, '#5d6462', 0);
  },
  pump(p, w, h, d) {
    p.box('steel', 0, 0, 0, w, 0.16, d, '#3b4143');
    p.cyl('paint', -0.32, 0.52, 0, 0.27, 0.8, '#2f6f8f', { axis: 'x', seg: 18 });
    for (let i = 0; i < 6; i++)
      p.ring('paint', -0.62 + i * 0.12, 0.52, 0, 0.275, 0.014, '#275a74', { axis: 'x', seg: 18 });
    p.cyl('paint', 0.36, 0.52, 0, 0.36, 0.3, '#a5281e', { axis: 'x', seg: 20 });
    p.cyl('paint', 0.36, 1.0, 0, 0.13, 0.5, '#a5281e');
    p.cyl('iron', 0.36, 1.2, 0, 0.2, 0.05, '#8b9092');
    p.bar('paint', [0.52, 0.52, 0], [0.74, 0.52, 0], 0.13, '#a5281e', 12);
    p.dial(0.36, 0.95, 0.15, 0.06);
    p.wheel(0.36, 0.62, 0.42, 0.13);
  },
  washer(p, w, h, d) {
    p.box('paint', 0, 0, 0, w, h, d, '#e6e7e3', 0.02);
    p.ring('chrome', 0, 0.42, d / 2 + 0.01, 0.2, 0.028, '#c9cdce', { axis: 'z', seg: 24 });
    p.cyl('shine', 0, 0.42, d / 2 + 0.004, 0.18, 0.02, '#1c2830', { axis: 'z', seg: 24 });
    p.box('matte', 0, h - 0.17, d / 2 + 0.002, w - 0.06, 0.12, 0.01, '#33393c', 0);
    p.cyl('chrome', -0.22, h - 0.11, d / 2 + 0.02, 0.032, 0.03, '#c9cdce', { axis: 'z' });
    p.led(0.2, h - 0.11, d / 2 + 0.012, '#5cc8ff');
  },
  table(p, w, h, d) {
    p.box('wood', 0, h - 0.05, 0, w, 0.05, d, DARKWOOD);
    p.box('wood', 0, h - 0.13, 0, w - 0.16, 0.08, d - 0.16, '#643b20');
    legs(p, w - 0.1, d - 0.1, h - 0.05, 0.032, '#4b4f52');
  },
  round(p, w, h, d, rnd, o) {
    p.cyl('gloss', 0, h - 0.025, 0, w / 2, 0.05, DARKWOOD, { seg: 32 });
    p.ring('brass', 0, h - 0.025, 0, w / 2, 0.012, '#b9924c', { seg: 36 });
    p.cyl('iron', 0, h / 2, 0, 0.05, h - 0.06, '#54595c');
    p.cyl('iron', 0, 0.02, 0, 0.34, 0.04, '#3f4447', { r2: 0.3, seg: 20 });
    if (o.deck === 2) return;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + 0.4;
      // plates, mugs and cutlery left where they were
      if (rnd() < 0.8) {
        p.cyl('shine', Math.sin(a) * 0.5, h + 0.008, Math.cos(a) * 0.5, 0.115, 0.014, '#e9e7e0', {
          r2: 0.13,
          seg: 20,
        });
        p.box(
          'chrome',
          Math.sin(a + 0.35) * 0.52,
          h,
          Math.cos(a + 0.35) * 0.52,
          0.014,
          0.006,
          0.17,
          '#cfd3d5',
          0,
        );
      }
      if (rnd() < 0.7) p.cyl('shine', Math.sin(a + 0.6) * 0.42, h + 0.045, Math.cos(a + 0.6) * 0.42, 0.036, 0.09, ['#27415a', '#a5281e', '#e9e7e0'][Math.floor(rnd() * 3)]); // prettier-ignore
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 + 0.2;
      stool(p, Math.sin(a) * 0.98, Math.cos(a) * 0.98);
    }
  },
  bell(p, w, h) {
    // the ship's bell on its table: what everybody runs to
    p.cyl('gloss', 0, h - 0.03, 0, w / 2, 0.06, '#5c3219', { seg: 40 });
    p.ring('brass', 0, h - 0.03, 0, w / 2, 0.018, '#c79a4a', { seg: 44 });
    p.cyl('gloss', 0, h / 2 - 0.03, 0, 0.3, h - 0.06, '#4a2814', { r2: 0.24, seg: 20 });
    p.cyl('gloss', 0, 0.04, 0, 0.6, 0.08, '#4a2814', { r2: 0.5, seg: 28 });
    for (const s of [-1, 1]) p.bar('brass', [s * 0.27, h, 0], [s * 0.24, h + 0.52, 0], 0.024, '#c79a4a', 10);
    p.bar('brass', [-0.28, h + 0.52, 0], [0.28, h + 0.52, 0], 0.026, '#c79a4a', 10);
    const pts = [[0.02, 0.3], [0.07, 0.295], [0.095, 0.25], [0.1, 0.16], [0.125, 0.06], [0.175, 0]].map(([x, y]) => new THREE.Vector2(x, y)); // prettier-ignore
    p.b.geo(
      mats.brass,
      once('bell', () => new THREE.LatheGeometry(pts.reverse(), 28)),
      '#dcae58',
      0,
      h + 0.2,
      0,
    );
    p.ball('iron', 0, h + 0.2, 0, 0.032, '#6d6250');
    p.bar('fabric', [0, h + 0.2, 0], [0, h + 0.06, 0], 0.014, '#e6e0cf');
  },
  bench(p, w, h, d, rnd) {
    p.box('wood', 0, h - 0.08, 0, w, 0.08, d, '#8a5c36');
    p.box('steel', 0, 0.2, 0, w - 0.2, 0.04, d - 0.14, '#5b6467');
    legs(p, w, d, h - 0.08, 0.035, '#4a5255');
    p.box('iron', -w * 0.34, h, 0.2, 0.18, 0.17, 0.24, '#33688a');
    p.box('iron', -w * 0.34, h + 0.08, 0.35, 0.14, 0.08, 0.05, '#7d8486');
    for (let i = 0; i < 6; i++) p.box(i % 2 ? 'iron' : 'plain', -w * 0.1 + i * 0.22 + rnd() * 0.05, h, (rnd() - 0.4) * d * 0.4, 0.04 + rnd() * 0.05, 0.03 + rnd() * 0.04, 0.12 + rnd() * 0.14, ['#8d9497', '#a5281e', '#8d9497', '#d8b23a'][i % 4]); // prettier-ignore
    p.box('plain', w * 0.36, h, -0.1, 0.42, 0.2, 0.24, '#a5281e');
  },
  lathe(p, w, h, d) {
    p.box('paint', -w * 0.33, 0, 0, w * 0.3, 0.8, d * 0.7, '#4f6b5c');
    p.box('paint', w * 0.33, 0, 0, w * 0.26, 0.8, d * 0.7, '#4f6b5c');
    p.box('iron', 0, 0.8, 0, w, 0.12, d * 0.5, '#8a9092');
    p.box('paint', -w * 0.36, 0.92, 0, w * 0.26, 0.42, d * 0.56, '#5c7a69', 0.03);
    p.cyl('chrome', -w * 0.18, 1.12, 0, 0.13, 0.12, '#b9bfc1', { axis: 'x', seg: 20 });
    p.cyl('chrome', 0.1, 1.12, 0, 0.035, 0.9, '#cfd4d6', { axis: 'x' });
    p.box('iron', 0.62, 0.92, 0, 0.26, 0.26, 0.26, '#7a8183');
    p.wheel(0.12, 0.86, d * 0.42, 0.12, '#33383a');
    p.box('chrome', 0, 0.58, 0.1, w * 0.4, 0.03, d * 0.6, '#9aa0a2');
  },
  shelf(p, w, h, d, rnd, o) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.box('iron', x * (w / 2 - 0.02), 0, z * (d / 2 - 0.02), 0.04, h, 0.04, '#5a6366', 0.006); // prettier-ignore
    const cold = o.room === 'cold';
    for (let i = 0; i < 4; i++) {
      const y = 0.12 + i * 0.58;
      p.box('iron', 0, y, 0, w, 0.03, d, '#79838a', 0.006);
      if (i === 3) break;
      for (let x = -w / 2 + 0.05; x < w / 2 - 0.2;) {
        const s = 0.2 + rnd() * 0.28;
        const e = 0.16 + rnd() * 0.3;
        if (x + s > w / 2 - 0.03) break;
        if (rnd() < 0.88) p.box(cold && rnd() < 0.6 ? 'plain' : 'matte', x + s / 2, y + 0.03, (rnd() - 0.5) * 0.06, s, e, d * 0.75, cold ? ['#dfe6e8', '#b8cbd3', '#e9e4d4', '#7fa3b5'][Math.floor(rnd() * 4)] : ['#a98a5e', '#8f744c', '#3f5f73', '#7a2e24', '#c9b48a'][Math.floor(rnd() * 5)]); // prettier-ignore
        x += s + 0.02 + rnd() * 0.05;
      }
    }
  },
  drums(p, w, h, d, rnd) {
    for (const [x, z] of [[-0.32, -0.3], [0.32, -0.32], [-0.02, 0.32]]) drum(p, x, z, ['#7d2b22', '#2f5f7a', '#a87f22', '#4c5a4a'][Math.floor(rnd() * 4)]); // prettier-ignore
  },
  bigtank(p, w, h, d) {
    p.cyl('paint', 0, 1.15, 0, d / 2, w - 0.5, '#a88324', { axis: 'x', seg: 28 });
    for (const s of [-1, 1]) {
      p.ball('paint', s * (w / 2 - 0.25), 1.15, 0, d / 2, '#a88324', new THREE.Vector3(0.28, 1, 1));
      p.box('steel', s * 1.5, 0, 0, 0.3, 0.6, d * 0.85, '#3f4649');
      p.ring('iron', s * 1.5, 1.15, 0, d / 2 + 0.01, 0.025, '#6e5714', { axis: 'x', seg: 30 });
    }
    p.box('matte', 0, 1, d / 2 - 0.03, 1.3, 0.34, 0.06, '#e9e2cf', 0);
    p.wheel(-1.2, 0.75, d / 2 + 0.05, 0.14);
    p.dial(1.2, 1.3, d / 2 - 0.02, 0.1);
  },
  crates(p, w, h, d, rnd) {
    crate(p, -0.38, 0, -0.36, 0.82, 0.05);
    crate(p, 0.42, 0, -0.38, 0.76, -0.04);
    crate(p, -0.05, 0, 0.42, 0.74, 0.12);
    crate(p, -0.08, 0.8, -0.3, 0.78, 0.3 + rnd() * 0.2);
  },
  crate(p, w) {
    crate(p, 0, 0, 0, w, 0);
  },
  locker(p, w, h, d, rnd) {
    const n = Math.round(w / 0.5);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n);
      p.box('paint', x, 0.08, 0, w / n - 0.01, h - 0.08, d, i % 2 ? '#5f7f8e' : '#668896', 0.01);
      p.box('paint', x, 0.12, d / 2, w / n - 0.05, h - 0.18, 0.014, '#6f93a2', 0.004);
      for (let k = 0; k < 4; k++) p.box('matte', x, h - 0.32 + k * 0.035, d / 2 + 0.008, w / n - 0.2, 0.012, 0.006, '#2d3c44', 0); // prettier-ignore
      p.box('chrome', x + w / n / 2 - 0.09, h * 0.52, d / 2 + 0.02, 0.022, 0.09, 0.022, '#c0c5c7', 0.004);
      if (rnd() < 0.5) p.box('matte', x, h - 0.5, d / 2 + 0.009, 0.1, 0.06, 0.004, '#e8e2d0', 0);
    }
    p.box('steel', 0, 0, 0, w - 0.04, 0.08, d - 0.06, '#33393b', 0);
  },
  form(p, w, h, d) {
    for (const z of [-1, 0, 1]) p.box('wood', 0, h - 0.04, z * d * 0.33, w, 0.04, d * 0.3, '#9a6a3e');
    for (const s of [-1, 1]) {
      p.box('iron', s * (w / 2 - 0.25), 0, 0, 0.05, h - 0.04, d * 0.8, '#4b5255');
    }
  },
  container(p, w, h, d, rnd) {
    box40(p, 0, w, h, d, ['#8a3a26', '#27506b', '#3f6b4a', '#a8762a'][Math.floor(rnd() * 4)]);
  },
  stack(p, w, h, d, rnd) {
    const c = ['#27506b', '#8a3a26', '#6c6f70', '#3f6b4a'];
    const i = Math.floor(rnd() * 4);
    box40(p, 0, w, h / 2, d, c[i]);
    box40(p, h / 2, w, h / 2, d, c[(i + 1) % 4]);
  },
  windlass(p, w, h, d) {
    p.box('steel', 0, 0, 0, w, 0.18, d, '#3a4042');
    p.cyl('iron', 0, 0.82, 0, 0.34, 1.0, '#6f7577', { axis: 'x', seg: 20 });
    for (const s of [-1, 1]) {
      p.cyl('paint', s * 0.55, 0.82, 0, 0.62, 0.1, '#a5281e', { axis: 'x', seg: 26 });
      p.box('paint', s * 0.95, 0.18, 0, 0.34, 1.1, 0.7, '#4d6a78', 0.03);
    }
    for (let i = 0; i < 6; i++)
      p.ring('rust', -0.36 + i * 0.14, 0.82, 0, 0.4, 0.045, '#8d7868', { axis: 'x' });
    p.wheel(0.95, 0.9, 0.44, 0.24);
  },
  chain(p, w, h, d, rnd) {
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 7;
      const r = rnd();
      const g = once('link', () => new THREE.TorusGeometry(0.12, 0.034, 6, 12));
      p.b.geo(mats.rust, g, '#8d7868', Math.sin(a) * r * w * 0.42, 0.06 + (1 - r) * h * 0.75 * rnd(), Math.cos(a) * r * d * 0.42, rnd() * 6, rnd() * 6, rnd() * 6, new THREE.Vector3(1, 1.4, 1)); // prettier-ignore
    }
  },
  counter(p, w, h, d, rnd) {
    p.box('paint', 0, 0.08, 0, w, h - 0.12, d - 0.04, '#c4c9c8');
    p.box('chrome', 0, h - 0.04, 0, w + 0.02, 0.04, d, '#c2c8ca');
    const n = Math.round(w / 0.75);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n);
      p.box('paint', x, 0.14, d / 2 - 0.02, w / n - 0.04, h - 0.24, 0.02, '#d5d9d7', 0.005);
      p.box('chrome', x, h - 0.2, d / 2 + 0.01, 0.2, 0.02, 0.025, '#b8bec0', 0.004);
    }
    for (let i = 0; i < 4; i++) {
      const x = -w * 0.4 + i * w * 0.24 + rnd() * 0.1;
      if (rnd() < 0.5)
        for (let k = 0; k < 5; k++) p.cyl('shine', x, h + 0.01 + k * 0.016, -0.12, 0.13, 0.012, '#ece9e1', { seg: 18 }); // prettier-ignore
      else p.cyl('chrome', x, h + 0.1, -0.12, 0.12, 0.2, '#aab0b2', { seg: 18 });
    }
  },
  stove(p, w, h, d) {
    p.box('chrome', 0, 0.08, 0, w, h - 0.08, d, '#a9afb1');
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + 0.5 + i;
      p.box('matte', x, h, 0, 0.86, 0.02, d - 0.16, '#24282a', 0);
      for (const z of [-0.25, 0.25]) p.ring('iron', x, h + 0.03, z, 0.13, 0.016, '#15181a', { seg: 18 });
      for (const s of [-1, 1]) {
        p.box('shine', x, 0.26, s * (d / 2 + 0.002), 0.72, 0.38, 0.02, '#1c2225', 0.006);
        p.box('chrome', x, 0.7, s * (d / 2 + 0.03), 0.6, 0.025, 0.03, '#cdd2d4', 0.006);
        for (let k = 0; k < 3; k++) p.cyl('matte', x - 0.2 + k * 0.2, 0.8, s * (d / 2 + 0.02), 0.026, 0.04, '#24282a', { axis: 'z', seg: 10 }); // prettier-ignore
      }
    }
    p.cyl('chrome', -1.5, h + 0.18, -0.25, 0.19, 0.3, '#c2c8ca', { seg: 22 });
    p.cyl('chrome', -0.5, h + 0.13, 0.25, 0.15, 0.2, '#c2c8ca', { seg: 22 });
    p.cyl('iron', 0.5, h + 0.06, -0.25, 0.17, 0.05, '#2a2e30', { r2: 0.19, seg: 22 });
    p.bar('iron', [0.6, h + 0.08, -0.15], [0.85, h + 0.13, 0.1], 0.014, '#2a2e30');
    // the hood hangs over it
    p.box('chrome', 0, 2.1, 0, w + 0.2, 0.16, d + 0.2, '#b4babc', 0.02);
    p.box('chrome', 0, 2.26, 0, w * 0.7, 0.62, d * 0.6, '#a4aaac', 0.02);
  },
  fridge(p, w, h, d) {
    p.box('chrome', 0, 0.06, 0, w, h - 0.06, d, '#b3b9bb', 0.02);
    for (const s of [-1, 1]) {
      p.box('chrome', s * w * 0.25, 0.1, d / 2, w / 2 - 0.03, h - 0.18, 0.03, '#c2c8ca', 0.008);
      p.box('iron', s * 0.05, 0.8, d / 2 + 0.05, 0.025, 0.6, 0.03, '#70777a');
    }
    p.led(w * 0.36, h - 0.16, d / 2 + 0.02, '#5cc8ff');
  },
  bed(p, w, h, d) {
    p.box('wood', 0, 0.12, 0, w, 0.24, d, DARKWOOD);
    p.box('wood', 0, 0, -d / 2 + 0.03, w, 1, 0.06, DARKWOOD);
    p.box('fabric', 0, 0.36, 0, w - 0.06, 0.2, d - 0.1, '#e8e4d8', 0.05);
    p.box('fabric', 0, 0.42, 0.3, w - 0.02, 0.17, d - 0.72, '#6b2f2a', 0.05);
    p.box('fabric', 0, 0.55, -d / 2 + 0.32, w * 0.66, 0.13, 0.36, '#f1eee6', 0.06);
  },
  medbed(p, w, h, d) {
    legs(p, w - 0.06, d - 0.3, 0.56, 0.022, '#b9bfc1', 'chrome');
    p.box('paint', 0, 0.52, 0, w - 0.08, 0.06, d - 0.06, '#c9cfd0');
    p.box('fabric', 0, 0.58, 0, w - 0.12, 0.13, d - 0.12, '#dfe9ea', 0.05);
    p.box('fabric', 0, 0.7, -d / 2 + 0.34, w * 0.6, 0.1, 0.36, '#f4f6f5', 0.045);
    p.box('fabric', 0, 0.62, 0.42, w - 0.09, 0.115, 0.95, '#7fb0ae', 0.04);
    for (const s of [-1, 1]) p.bar('chrome', [s * (w / 2 - 0.03), 0.84, -0.5], [s * (w / 2 - 0.03), 0.84, 0.35], 0.014, '#c6cccd'); // prettier-ignore
    p.bar('chrome', [w / 2 + 0.05, 0, -d / 2 + 0.1], [w / 2 + 0.05, 1.85, -d / 2 + 0.1], 0.014, '#c6cccd');
    p.box('shine', w / 2 + 0.05, 1.45, -d / 2 + 0.12, 0.13, 0.24, 0.05, '#dff0f2', 0.02);
    p.box('matte', -0.1, 1.25, -d / 2 + 0.02, 0.46, 0.32, 0.06, '#22282b');
    p.screen(9, -0.1, 1.41, -d / 2 + 0.056, 0.42, 0.27);
  },
  scanner(p, w) {
    p.cyl('paint', 0, 0.05, 0, w / 2, 0.1, '#cdd6d8', { r2: w / 2 - 0.05, seg: 36 });
    p.ring('led', 0, 0.105, 0, w / 2 - 0.1, 0.014, '#5cf0ff', { seg: 40 });
    p.box('paint', 0, 0, -w / 2 - 0.14, 0.4, 2.3, 0.16, '#d9e0e1', 0.03);
    p.screen(9, 0, 1.5, -w / 2 - 0.055, 0.3, 0.4);
  },
  bunk(p, w, h, d) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.box('iron', x * (w / 2 - 0.025), 0, z * (d / 2 - 0.025), 0.05, h, 0.05, '#4d585c', 0.008); // prettier-ignore
    for (const [y, c] of [
      [0.32, '#3f5a4a'],
      [1.22, '#394e63'],
    ]) {
      // prettier-ignore
      p.box('iron', 0, y, 0, w - 0.04, 0.05, d - 0.04, '#5a666a');
      p.box('fabric', 0, y + 0.05, 0, w - 0.1, 0.14, d - 0.1, '#ddd8ca', 0.04);
      p.box('fabric', 0, y + 0.1, 0.24, w - 0.07, 0.12, d - 0.6, c, 0.04);
      p.box('fabric', 0, y + 0.18, -d / 2 + 0.28, w * 0.6, 0.1, 0.32, '#eeeae0', 0.045);
    }
    for (let i = 0; i < 4; i++) p.bar('iron', [w / 2 + 0.01, 0.35 + i * 0.3, d / 2 - 0.5], [w / 2 + 0.01, 0.35 + i * 0.3, d / 2 - 0.1], 0.014, '#7a868a'); // prettier-ignore
  },
  monitors(p, w, h, d) {
    p.box('paint', 0, 0, 0, w, 0.76, d - 0.12, '#4d565a');
    p.box('wood', 0, 0.76, 0.02, w + 0.04, 0.04, d, '#6e4527');
    for (let i = 0; i < 4; i++) {
      const x = -1.14 + i * 0.76;
      for (const y of [0.98, 1.44]) {
        p.box('matte', x, y - 0.02, -0.26, 0.72, 0.43, 0.08, '#15181a', 0.012);
        p.screen(y > 1.2 ? 4 + i : [11, 10, 2, 5][i], x, y + 0.195, -0.216, 0.66, 0.37);
      }
    }
    p.box('matte', 0, 0.8, 0.2, 0.5, 0.025, 0.17, '#1d2123');
    p.box('matte', 0.8, 0.8, 0.18, 0.22, 0.05, 0.2, '#262b2d');
    p.cyl('shine', -0.8, 0.85, 0.2, 0.04, 0.1, '#e9e7e0');
  },
  bar(p, w, h, d, rnd) {
    p.box('gloss', 0, 0.08, 0, w, h - 0.14, d - 0.16, '#5c3219', 0.02);
    p.box('gloss', 0, h - 0.06, 0, w + 0.1, 0.06, d + 0.06, '#74421f', 0.025);
    for (let i = 0; i < 6; i++)
      p.box('gloss', -w / 2 + 0.35 + i * 0.7, 0.2, d / 2 - 0.08, 0.56, 0.66, 0.03, '#6b3c1f', 0.012);
    p.bar('brass', [-w / 2, 0.2, d / 2 + 0.06], [w / 2, 0.2, d / 2 + 0.06], 0.022, '#c79a4a', 10);
    for (let i = 0; i < 5; i++) p.cyl('shine', -1.6 + i * 0.7 + rnd() * 0.2, h + 0.06, 0.1, 0.032, 0.12, ['#d9e6e8', '#c98a2a', '#d9e6e8'][i % 3]); // prettier-ignore
    for (const x of [0.4, 0.55, 0.7]) {
      p.cyl('chrome', x, h + 0.14, -0.1, 0.018, 0.28, '#c9ced0');
      p.box('gloss', x, h + 0.26, -0.08, 0.035, 0.14, 0.035, '#a5281e');
    }
    for (let i = 0; i < 4; i++) barstool(p, -1.5 + i, d / 2 + 0.42);
  },
  barback(p, w, h, d, rnd) {
    p.box('gloss', 0, 0, 0, w, 0.95, d, '#4a2814', 0.015);
    p.box('gloss', 0, 0.95, -d / 2 + 0.03, w, h - 0.95, 0.06, '#3a1f10', 0.01);
    for (let r = 0; r < 3; r++) {
      const y = 0.98 + r * 0.4;
      if (r) p.box('gloss', 0, y - 0.03, -0.02, w - 0.1, 0.03, d - 0.12, '#5c3219', 0.006);
      for (let x = -w / 2 + 0.16; x < w / 2 - 0.1; x += 0.1 + rnd() * 0.04) {
        if (rnd() < 0.14) continue;
        const c = ['#2f5a34', '#8a5216', '#c9d6d8', '#5a1f18', '#c98a2a', '#21506b'][Math.floor(rnd() * 6)];
        p.cyl('shine', x, y + 0.09, 0, 0.033, 0.18, c, { seg: 9 });
        p.cyl('shine', x, y + 0.22, 0, 0.012, 0.08, c, { seg: 7 });
      }
      p.box('lamp', 0, y + 0.36, -d / 2 + 0.08, w - 0.3, 0.008, 0.012, '#7a4a20', 0);
    }
  },
  sofa(p, w, h, d) {
    const c = '#7a3327';
    p.box('leather', 0, 0.12, 0.02, w - 0.08, 0.24, d - 0.12, c, 0.03);
    for (const s of [-1, 0, 1]) p.box('leather', s * (w / 3 - 0.06), 0.34, 0.08, w / 3 - 0.09, 0.14, d - 0.3, '#8a3c2e', 0.05); // prettier-ignore
    p.at(0, 0.36, -d / 2 + 0.16, 0, -0.16)
      .box('leather', 0, 0, 0, w - 0.1, 0.5, 0.2, c, 0.07)
      .pop();
    for (const s of [-1, 1]) p.box('leather', s * (w / 2 - 0.1), 0.12, 0.02, 0.2, 0.48, d - 0.08, c, 0.07);
    legs(p, w - 0.1, d - 0.14, 0.12, 0.022, '#3a2414', 'wood');
  },
  chair(p, w, h, d) {
    p.cyl('iron', 0, 0.24, 0, 0.03, 0.42, '#7b8285');
    for (let i = 0; i < 5; i++)
      p.at(0, 0.05, 0, (i / 5) * PI * 2)
        .box('iron', 0, 0, 0.14, 0.04, 0.03, 0.28, '#4a5053')
        .pop();
    p.box('leather', 0, 0.44, 0.02, 0.5, 0.09, 0.48, '#2b2f31', 0.035);
    p.at(0, 0.52, -0.24, 0, -0.12).box('leather', 0, 0, 0, 0.46, 0.5, 0.08, '#2b2f31', 0.035).pop();
  },
  piano(p, w, h, d) {
    p.box('shine', 0, 0.62, -0.18, w, 0.3, d - 0.4, '#101113', 0.04);
    p.box('shine', 0, 0.62, d / 2 - 0.28, w - 0.04, 0.1, 0.34, '#101113', 0.02);
    p.box('plain', 0, 0.72, d / 2 - 0.22, w - 0.2, 0.02, 0.16, '#f1eee4', 0.004);
    for (let i = 0; i < 26; i++) if (![2, 6].includes(i % 7)) p.box('plain', -w / 2 + 0.14 + i * 0.049, 0.735, d / 2 - 0.25, 0.022, 0.014, 0.09, '#141518', 0); // prettier-ignore
    p.at(-w / 2 + 0.03, 0.93, -0.2, 0, 0, 0.62)
      .box('shine', w / 2 - 0.06, 0, 0, w - 0.08, 0.025, d - 0.46, '#141518', 0.01)
      .pop();
    p.bar('brass', [w / 2 - 0.3, 0.92, -0.2], [w / 2 - 0.42, 1.62, -0.2], 0.01, '#c79a4a');
    for (const [x, z] of [[-0.62, 0.5], [0.62, 0.5], [0, -0.62]]) p.cyl('shine', x, 0.31, z, 0.045, 0.62, '#101113', { r2: 0.07 }); // prettier-ignore
    p.box('leather', 0, 0.42, d / 2 + 0.42, 0.7, 0.09, 0.34, '#2b2f31', 0.03);
    for (const s of [-1, 1]) p.cyl('shine', s * 0.28, 0.21, d / 2 + 0.42, 0.025, 0.42, '#101113');
  },
  treadmill(p, w, h, d) {
    p.box('matte', 0, 0.06, 0.05, w - 0.1, 0.12, d - 0.1, '#2a2e30', 0.02);
    p.box('rubber', 0, 0.18, 0.12, w - 0.3, 0.012, d - 0.4, '#17191a', 0);
    for (const s of [-1, 1]) p.bar('iron', [s * (w / 2 - 0.08), 0.12, -d / 2 + 0.3], [s * (w / 2 - 0.08), 1.18, -d / 2 + 0.12], 0.028, '#8b9294'); // prettier-ignore
    p.at(0, 1.12, -d / 2 + 0.12, 0, -0.5).box('matte', 0, 0, 0, w - 0.08, 0.3, 0.06, '#2a2e30', 0.02).screen(2, 0, 0.15, 0.034, 0.36, 0.2).pop(); // prettier-ignore
    for (const s of [-1, 1]) p.bar('rubber', [s * (w / 2 - 0.08), 1.0, -d / 2 + 0.16], [s * (w / 2 - 0.08), 0.95, -d / 2 + 0.6], 0.02, '#1c1f20'); // prettier-ignore
  },
  weights(p, w, h, d) {
    for (const s of [-1, 1]) p.box('iron', s * (w / 2 - 0.05), 0, 0, 0.07, h, d, '#3e4548');
    for (let r = 0; r < 3; r++) {
      const y = 0.22 + r * 0.36;
      p.box('iron', 0, y, 0, w - 0.1, 0.03, d - 0.2, '#586164');
      for (let i = 0; i < 5; i++) {
        const x = -w / 2 + 0.28 + i * 0.36;
        const q = 0.09 - r * 0.018;
        p.cyl('chrome', x, y + 0.03 + q, 0, 0.016, 0.2, '#bfc5c7', { axis: 'z' });
        for (const s of [-1, 1])
          p.cyl('rubber', x, y + 0.03 + q, s * 0.13, q, 0.09, '#1b1e1f', { axis: 'z', seg: 6 });
      }
    }
  },
  seats(p, w, h, d) {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n);
      p.box('fabric', x, 0.34, 0.06, w / n - 0.12, 0.14, 0.5, '#6e1f22', 0.045);
      p.at(x, 0.42, -0.22, 0, -0.14)
        .box('fabric', 0, 0, 0, w / n - 0.12, 0.58, 0.13, '#6e1f22', 0.05)
        .pop();
    }
    for (let i = 0; i <= n; i++) p.box('wood', -w / 2 + i * (w / n), 0, 0.02, 0.07, 0.62, 0.52, '#3a2015');
  },
  helm(p, w, h, d) {
    // the bridge console right across the front windows
    p.box('paint', 0, 0, -0.05, w, 0.78, d - 0.1, '#4a5558', 0.02);
    p.at(0, 0.78, 0.02, 0, 0.42).box('paint', 0, 0, 0, w, 0.05, d, '#39434a', 0.012);
    [0, 1, 2, 11, 3].forEach((c, i) => {
      const x = -2.6 + i * 1.3;
      p.b.at(x, 0.056, -0.12, 0, -PI / 2);
      p.box('matte', 0, -0.17, -0.01, 0.52, 0.34, 0.02, '#14171a', 0.005).screen(c, 0, 0, 0.012, 0.48, 0.3);
      p.b.pop();
      for (let k = 0; k < 5; k++) p.cyl('plain', x - 0.2 + k * 0.1, 0.065, 0.2, 0.016, 0.03, ['#c23a2c', '#2f8a52', '#d8b23a', '#d9dcdc', '#33688a'][(k + i) % 5], { seg: 8 }); // prettier-ignore
      p.led(x + 0.32, 0.06, 0.2, i % 2 ? '#46ff8c' : '#ffb040');
    });
    p.pop();
    // the wheel, and the engine telegraph beside it
    p.box('gloss', 0, 0.6, d / 2 + 0.04, 0.2, 0.36, 0.14, '#5c3219');
    p.ring('gloss', 0, 0.98, d / 2 + 0.16, 0.3, 0.022, '#7a4a24', { axis: 'z', seg: 32 });
    for (let i = 0; i < 4; i++) p.at(0, 0.98, d / 2 + 0.16, 0, 0, (i * PI) / 4).box('gloss', 0, -0.39, 0, 0.026, 0.78, 0.026, '#7a4a24', 0.006).pop(); // prettier-ignore
    p.cyl('brass', 0, 0.98, d / 2 + 0.16, 0.06, 0.06, '#c79a4a', { axis: 'z' });
    p.cyl('brass', 1.3, 0.5, d / 2 + 0.1, 0.05, 1, '#c79a4a');
    p.cyl('brass', 1.3, 1.06, d / 2 + 0.1, 0.17, 0.1, '#c79a4a', { axis: 'z', seg: 24 });
    p.cyl('matte', 1.3, 1.06, d / 2 + 0.155, 0.145, 0.01, '#efe9da', { axis: 'z', seg: 24 });
    p.bar('brass', [1.3, 1.06, d / 2 + 0.18], [1.42, 1.28, d / 2 + 0.18], 0.014, '#a5281e');
  },
  desk(p, w, h, d, rnd, o) {
    p.box('gloss', 0, h - 0.05, 0, w, 0.05, d, DARKWOOD, 0.012);
    for (const s of [-1, 1]) {
      p.box('wood', s * (w / 2 - 0.22), 0, 0, 0.4, h - 0.05, d - 0.08, '#643b20');
      for (let i = 0; i < 3; i++) p.box('wood', s * (w / 2 - 0.22), 0.06 + i * 0.22, d / 2 - 0.035, 0.34, 0.19, 0.02, '#734626', 0.005).cyl('brass', s * (w / 2 - 0.22), 0.155 + i * 0.22, d / 2 - 0.01, 0.014, 0.03, '#c79a4a', { axis: 'z', seg: 8 }); // prettier-ignore
    }
    if (o.room === 'radio') {
      p.box('paint', -0.3, h, -0.14, 0.7, 0.42, 0.4, '#5a6468', 0.012);
      p.screen(3, -0.42, h + 0.26, 0.064, 0.36, 0.2);
      for (let i = 0; i < 3; i++)
        p.cyl('matte', -0.12, h + 0.32 - i * 0.12, 0.075, 0.034, 0.04, '#1c2022', { axis: 'z' });
      p.box('paint', 0.42, h, -0.16, 0.5, 0.3, 0.34, '#4a5357', 0.012).dial(0.32, h + 0.18, 0.02, 0.06).dial(0.52, h + 0.18, 0.02, 0.06, -0.7); // prettier-ignore
      p.ring('matte', 0.36, h + 0.04, 0.22, 0.09, 0.02, '#1c2022');
      p.cyl('iron', -0.02, h + 0.16, 0.24, 0.012, 0.3, '#3b4144').cyl('iron', -0.02, h + 0.33, 0.26, 0.03, 0.09, '#8b9294', { axis: 'z' }); // prettier-ignore
    } else {
      p.box('matte', -0.1, h, 0.08, 0.42, 0.012, 0.3, '#e6dfca', 0).box(
        'matte',
        0.24,
        h,
        0,
        0.22,
        0.03,
        0.16,
        '#5a1f18',
      );
      p.cyl('brass', 0.56, h + 0.02, -0.2, 0.08, 0.03, '#c79a4a').cyl('brass', 0.56, h + 0.2, -0.2, 0.01, 0.36, '#c79a4a'); // prettier-ignore
      p.cyl('shine', 0.56, h + 0.4, -0.14, 0.09, 0.13, '#2f5a34', { r2: 0.05 });
      p.cyl('lamp', 0.56, h + 0.335, -0.14, 0.05, 0.01, '#ffcf8a');
    }
  },
  safe(p, w, h, d) {
    p.box('paint', 0, 0.05, 0, w, h - 0.05, d, '#30383c', 0.03);
    p.box('paint', 0, 0.13, d / 2, w - 0.12, h - 0.22, 0.05, '#3a4449', 0.02);
    p.cyl('chrome', -0.06, 0.62, d / 2 + 0.05, 0.075, 0.05, '#c6cbcd', { axis: 'z', seg: 24 });
    p.wheel(0.12, 0.42, d / 2 + 0.07, 0.08, '#c79a4a');
    p.box('brass', 0, 0.82, d / 2 + 0.03, 0.2, 0.06, 0.01, '#c79a4a', 0);
  },
  rack(p, w, h, d, rnd) {
    p.box('matte', 0, 0, 0, w, h, d, '#23282b', 0.012);
    for (let i = 0; i < 9; i++) {
      const y = 0.16 + i * 0.2;
      p.box('iron', 0, y, d / 2, w - 0.08, 0.17, 0.02, i % 3 ? '#3d464a' : '#525d61', 0.004);
      for (let k = 0; k < 6; k++) if (rnd() < 0.65) p.led(-0.22 + k * 0.05, y + 0.12, d / 2 + 0.014, ['#46ff8c', '#ffb040', '#5cc8ff', '#46ff8c'][Math.floor(rnd() * 4)], 0.007); // prettier-ignore
      p.cyl('chrome', 0.18, y + 0.08, d / 2 + 0.02, 0.022, 0.03, '#9aa2a5', { axis: 'z', seg: 10 });
    }
  },
  charts(p, w, h, d) {
    p.box('gloss', 0, 0, 0, w - 0.16, h - 0.06, d - 0.16, '#643b20', 0.015);
    p.box('gloss', 0, h - 0.06, 0, w, 0.06, d, DARKWOOD, 0.014);
    for (let i = 0; i < 5; i++) p.box('gloss', 0, 0.08 + i * 0.155, d / 2 - 0.075, w - 0.26, 0.13, 0.02, '#74462a', 0.005).box('brass', 0, 0.13 + i * 0.155, d / 2 - 0.055, 0.2, 0.02, 0.025, '#c79a4a', 0.004); // prettier-ignore
    p.at(0, h + 0.004, 0, 0.06, -PI / 2)
      .screen(1, 0, 0, 0, 1.7, 1, { c: '#8f8a70' })
      .pop();
    p.bar('brass', [-0.4, h + 0.012, 0.2], [-0.1, h + 0.012, -0.1], 0.006, '#c79a4a');
    p.bar('brass', [-0.4, h + 0.012, -0.05], [-0.1, h + 0.012, -0.1], 0.006, '#c79a4a');
    p.cyl('brass', 0.95, h + 0.04, 0.45, 0.07, 0.08, '#c79a4a', { seg: 20 }).cyl('shine', 0.95, h + 0.083, 0.45, 0.058, 0.004, '#f1ece0', { seg: 20 }); // prettier-ignore
  },
  planter(p, w, h, d, rnd) {
    p.box('wood', 0, 0, 0, w, h - 0.18, d, '#6e4527', 0.02);
    p.box('matte', 0, h - 0.2, 0, w - 0.1, 0.03, d - 0.1, '#2c2119', 0);
    for (let i = 0; i < 16; i++)
      fern(p, (rnd() - 0.5) * (w - 0.4), h - 0.18, (rnd() - 0.5) * (d - 0.4), 0.35 + rnd() * 0.4, rnd);
  },
  palm(p, w, h, d, rnd) {
    p.cyl('plain', 0, 0.23, 0, 0.21, 0.46, '#8a4f34', { r2: 0.28, seg: 20 });
    p.cyl('matte', 0, 0.45, 0, 0.25, 0.02, '#2c2119', { seg: 20 });
    p.cyl('wood', 0, 1.0, 0, 0.05, 1.1, '#8a7350', { r2: 0.035, seg: 9 });
    for (let i = 0; i < 11; i++)
      frond(p, 0, 1.52, 0, (i / 11) * PI * 2 + rnd() * 0.3, 0.75 + rnd() * 0.3, 0.7 - rnd() * 0.9);
  },
  books(p, w, h, d, rnd) {
    for (const s of [-1, 1]) p.box('gloss', s * (w / 2 - 0.02), 0, 0, 0.04, h, d, '#5c3219');
    p.box('gloss', 0, 0, -d / 2 + 0.015, w - 0.06, h, 0.03, '#46260f', 0);
    for (let i = 0; i < 7; i++) {
      p.box('gloss', 0, i * (h / 6 - 0.006), 0, w - 0.06, 0.03, d - 0.02, '#5c3219', 0.004);
      if (i < 6) books(p, rnd, -w / 2 + 0.05, w / 2 - 0.05, i * (h / 6 - 0.006) + 0.03, 0.03, 0.26);
    }
  },
  armchair(p, w, h, d) {
    const c = '#3f5a4a';
    p.box('fabric', 0, 0.14, 0, w - 0.1, 0.24, d - 0.1, c, 0.04);
    p.box('fabric', 0, 0.36, 0.07, w - 0.3, 0.13, d - 0.24, '#4a6a57', 0.055);
    p.at(0, 0.34, -d / 2 + 0.15, 0, -0.18)
      .box('fabric', 0, 0, 0, w - 0.12, 0.66, 0.18, c, 0.08)
      .pop();
    for (const s of [-1, 1]) p.box('fabric', s * (w / 2 - 0.1), 0.14, 0.02, 0.19, 0.48, d - 0.12, c, 0.08);
    legs(p, w - 0.12, d - 0.12, 0.14, 0.022, '#3a2414', 'wood');
  },
  pool(p, w, h, d) {
    p.box('tiles', 0, 0, 0, w, h - 0.06, d, '#cfe0e2', 0);
    for (const [x, z, a, b] of [[0, d / 2 - 0.2, w, 0.4], [0, -d / 2 + 0.2, w, 0.4], [w / 2 - 0.2, 0, 0.4, d], [-w / 2 + 0.2, 0, 0.4, d]]) p.box('planks', x, h - 0.06, z, a, 0.07, b, '#b98d5e', 0.01); // prettier-ignore
  },
  lounger(p, w, h, d) {
    for (let i = 0; i < 8; i++)
      p.box('wood', 0, 0.3, 0.75 - i * 0.16, w - 0.04, 0.03, 0.12, '#a5764a', 0.006);
    p.at(0, 0.3, -0.5, 0, 0.62);
    for (let i = 0; i < 4; i++) p.box('wood', 0, 0, -i * 0.15, w - 0.04, 0.03, 0.12, '#a5764a', 0.006);
    p.pop();
    for (const x of [-1, 1]) for (const z of [0.7, -0.4]) p.box('wood', x * (w / 2 - 0.05), 0, z, 0.05, 0.3, 0.05, '#8a5f3a', 0.006); // prettier-ignore
    p.box('fabric', 0, 0.33, 0.24, w - 0.1, 0.05, 1.1, '#c4553c', 0.022);
  },
  hatch(p, w, h, d) {
    p.box('paint', 0, 0, 0, w, h - 0.16, d, '#7e2c22', 0.03);
    for (let i = 0; i < 4; i++)
      p.box(
        'sheet',
        -w / 2 + w / 8 + (i * w) / 4,
        h - 0.16,
        0,
        w / 4 - 0.04,
        0.14,
        d + 0.12,
        '#8a958f',
        0.02,
      );
    for (const x of [-1, 1]) for (let i = 0; i < 5; i++) p.box('iron', x * (w / 2 + 0.05), h - 0.42, -d / 2 + 0.6 + i * 1.2, 0.1, 0.3, 0.12, '#565d5f'); // prettier-ignore
  },
  winch(p, w, h, d) {
    p.box('steel', 0, 0, 0, w, 0.14, d, '#3a4042');
    p.cyl('iron', 0, 0.62, 0, 0.26, 0.9, '#7a8183', { axis: 'x', seg: 20 });
    for (const s of [-1, 1]) p.cyl('paint', s * 0.46, 0.62, 0, 0.44, 0.07, '#3f6a55', { axis: 'x', seg: 24 });
    for (let i = 0; i < 9; i++)
      p.ring('fabric', -0.36 + i * 0.09, 0.62, 0, 0.3, 0.042, '#c0aa7c', { axis: 'x' });
    p.box('paint', 0.68, 0.14, 0, 0.26, 0.8, 0.6, '#3f6a55', 0.03);
  },
  cowl(p) {
    p.cyl('paint', 0, 0.7, 0, 0.27, 1.4, '#e6e2d6', { seg: 20 });
    p.at(0, 1.4, 0).ball('paint', 0, 0.12, 0, 0.36, '#e6e2d6').pop();
    p.cyl('paint', 0, 1.58, 0.24, 0.3, 0.3, '#e6e2d6', { axis: 'z', r2: 0.42, seg: 22 });
    p.cyl('matte', 0, 1.58, 0.385, 0.38, 0.02, '#8a2a20', { axis: 'z', seg: 22 });
    p.ring('paint', 0, 0.08, 0, 0.3, 0.04, '#cfcabc');
  },
  mast(p, w, h) {
    p.cyl('paint', 0, h / 2, 0, 0.24, h, '#d9c79a', { r2: 0.15, seg: 16 });
    p.box('paint', 0, 0, 0, 0.7, 0.4, 0.7, '#cfcabc');
    p.bar('paint', [0, 1.6, 0], [7, 5.4, 0], 0.11, '#d9c79a', 12);
    p.bar('iron', [0, h - 0.4, 0], [7, 5.4, 0], 0.016, '#3a3f41');
    p.bar('iron', [7, 5.4, 0], [6.4, 1.3, 0], 0.014, '#3a3f41');
    p.box('iron', 0, h - 1.2, 0, 0.14, 0.1, 2.4, '#7a8183');
    for (const z of [-1.1, 1.1]) p.box('lamp', 0.1, h - 1.35, z, 0.16, 0.14, 0.24, '#fff0d8');
    p.led(0, h + 0.05, 0, '#ff3020', 0.05);
  },
  boatbox(p, w, h, d) {
    p.box('paint', 0, 0, 0, w, h - 0.08, d, '#c4553c', 0.02);
    p.box('paint', 0, h - 0.08, 0, w + 0.06, 0.08, d + 0.06, '#d9694c', 0.02);
    p.box('matte', 0, 0.36, d / 2 + 0.006, 0.7, 0.2, 0.01, '#f1ece0', 0);
    for (const s of [-1, 1]) p.box('chrome', s * 0.5, h - 0.2, d / 2 + 0.02, 0.07, 0.14, 0.03, '#c0c5c7');
  },
};

/* ---------------- smaller pieces ---------------- */
function stool(p, x, z) {
  p.cyl('leather', x, 0.46, z, 0.17, 0.06, '#7a3327', { seg: 18 });
  p.cyl('iron', x, 0.23, z, 0.024, 0.42, '#8b9294', { seg: 8 });
  p.cyl('iron', x, 0.015, z, 0.15, 0.03, '#555c5f', { seg: 16 });
}
function barstool(p, x, z) {
  p.cyl('leather', x, 0.76, z, 0.18, 0.08, '#7a3327', { seg: 20 });
  p.cyl('brass', x, 0.71, z, 0.185, 0.02, '#c79a4a', { seg: 20 });
  p.cyl('chrome', x, 0.36, z, 0.026, 0.7, '#c0c5c7', { seg: 10 });
  p.ring('chrome', x, 0.26, z, 0.15, 0.012, '#c0c5c7');
  p.cyl('chrome', x, 0.015, z, 0.19, 0.03, '#9aa0a2', { seg: 20 });
}
export function drum(p, x, z, c, y = 0) {
  p.cyl('paint', x, y + 0.45, z, 0.285, 0.88, c, { seg: 22 });
  for (const h of [0.02, 0.3, 0.6, 0.89]) p.ring('paint', x, y + h, z, 0.288, 0.013, c, { seg: 24 });
  p.cyl('iron', x, y + 0.895, z, 0.27, 0.012, '#6b7173', { seg: 22 });
  p.cyl('iron', x + 0.14, y + 0.91, z, 0.035, 0.03, '#43484a', { seg: 8 });
}
export function crate(p, x, y, z, s, ry) {
  p.at(x, y, z, ry);
  p.box('wood', 0, 0.02, 0, s - 0.05, s - 0.04, s - 0.05, '#a47e50', 0);
  const t = 0.09;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      p.box('wood', (a * (s - t)) / 2, 0, (b * (s - t)) / 2, t, s, t, '#8f6a40', 0.008);
      p.box('wood', 0, a > 0 ? s - t : 0, (b * (s - 0.03)) / 2, s - t * 2, t, 0.03, '#96704a', 0.006);
      p.box('wood', (b * (s - 0.03)) / 2, a > 0 ? s - t : 0, 0, 0.03, t, s - t * 2, '#96704a', 0.006);
    }
  for (const q of [0, PI / 2, PI, -PI / 2]) p.at(0, s / 2, 0, q).at(0, 0, s / 2 - 0.016, 0, 0, PI / 4).box('wood', 0, -s * 0.55, 0, t * 0.9, s * 1.1, 0.02, '#8f6a40', 0.005).pop().pop(); // prettier-ignore
  p.pop();
}
/** A shipping container with ribbed sides, doors at +x. */
function box40(p, y, w, h, d, c) {
  const dark = '#' + new THREE.Color(c).multiplyScalar(0.72).getHexString();
  p.at(0, y, 0);
  p.box('paint', 0, 0.06, 0, w - 0.1, h - 0.12, d - 0.12, c, 0);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      p.box('paint', a * (w / 2 - 0.08), 0, b * (d / 2 - 0.08), 0.16, h, 0.16, dark, 0.012);
      p.box('paint', 0, a > 0 ? h - 0.14 : 0, b * (d / 2 - 0.05), w - 0.3, 0.14, 0.1, dark, 0.01);
    }
  for (const s of [-1, 1]) for (let i = 0; i < 20; i++) p.box('paint', -w / 2 + 0.42 + i * ((w - 0.84) / 19), 0.14, s * (d / 2 - 0.045), 0.13, h - 0.28, 0.05, c, 0.018); // prettier-ignore
  for (const s of [-1, 1]) {
    p.box('paint', w / 2 - 0.03, 0.14, s * 0.55, 0.05, h - 0.28, 1.04, c, 0.012);
    for (const q of [0.24, 0.8]) p.bar('iron', [w / 2 + 0.02, 0.12, s * q], [w / 2 + 0.02, h - 0.12, s * q], 0.02, '#9aa2a5'); // prettier-ignore
  }
  p.pop();
}
const leaf = () =>
  once('leaf', () => {
    // a long leaf, folded along its rib and bending over
    const pos = [];
    const idx = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const w = 0.09 * Math.sin(Math.min(1, t * 1.15 + 0.12) * PI) + 0.004;
      const [y, z] = [0.12 * Math.sin(t * PI) - t * t * 0.3, t];
      pos.push(-w, y + 0.02, z, 0, y, z, w, y + 0.02, z);
      if (i) {
        const a = (i - 1) * 3;
        idx.push(a, a + 1, a + 4, a, a + 4, a + 3, a + 1, a + 2, a + 5, a + 1, a + 5, a + 4);
      }
    }
    const g = new THREE.BufferGeometry();
    const n = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 2));
    g.setIndex([...idx, ...idx.map((v) => v + n).reverse()]);
    g.computeVertexNormals();
    return g;
  });
function frond(p, x, y, z, ry, len, rx) {
  p.b.geo(mats.plain, leaf(), ['#3f6b34', '#4a7a3a', '#355c2e'][Math.abs(Math.floor(ry * 7)) % 3], x, y, z, ry, -rx, 0, new THREE.Vector3(len * 1.3, len, len)); // prettier-ignore
}
function fern(p, x, y, z, s, rnd) {
  for (let i = 0; i < 6; i++) frond(p, x, y, z, rnd() * 7, s * (0.7 + rnd() * 0.5), 0.5 + rnd() * 0.7);
}
export { CREAM, stool };
