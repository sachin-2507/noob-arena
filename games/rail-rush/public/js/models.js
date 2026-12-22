// What stands or moves on the line in Rail Rush: trains and loading ramps, track-work barriers and clearance gates,
// coins, power-ups, the gravity gate and the police drone. Each kind is built once and cloned, so a new one costs nothing.
import { TRAIN_H, TRAIN_LEN, RAMP_LEN, LOW_BARRIER_H, HIGH_BARRIER_BOT, HIGH_BARRIER_TOP } from './data.js';
import { car } from './trains.js';
import { hoverboard, jetpack, glowDisc } from './people.js';

const PI = Math.PI;
const { vm } = REAL;
const V2 = THREE.Vector2;
const steel = (o) => vm('steel', { rough: 0.45, metal: 0.65, macro: 0.12, ...o });
const paint = (o) => vm('paint', { rough: 0.45, metal: 0.1, macro: 0.14, ...o });
const plain = (o) => vm('plain', o);

const once = new Map();
const keep = (k, f) => {
  if (!once.has(k)) once.set(k, f());
  return once.get(k);
};
/** Build once, then hand out copies that share the shapes and materials. */
const copyOf = (key, make) =>
  keep(key, () => {
    const b = new REAL.Batch();
    const more = make(b) || [];
    const g = b.build();
    for (const o of more) g.add(o);
    return g;
  }).clone();

/* ---------------- striped boards ---------------- */
/** Slanting stripes in two colours, scuffed and dirty; reflective, so they stay bright in the dark. */
const stripes = (a, c, key) =>
  keep(`stripes${key}`, () => {
    const map = REAL.canvas(
      512,
      128,
      (g, W, H) => {
        g.fillStyle = a;
        g.fillRect(0, 0, W, H);
        g.fillStyle = c;
        for (let i = -2; i < 6; i++) {
          g.beginPath();
          g.moveTo(i * 128, H);
          g.lineTo(i * 128 + 64, H);
          g.lineTo(i * 128 + 64 + 128, 0);
          g.lineTo(i * 128 + 128, 0);
          g.fill();
        }
        const r = REAL.rng(key.length * 7 + 3);
        for (let i = 0; i < 260; i++) {
          g.fillStyle = `rgba(${r() < 0.6 ? '30,26,22' : '190,186,176'},${0.05 + r() * 0.22})`;
          const s = r() * r() * 26;
          g.fillRect(r() * W, r() * H, 1 + s, 1 + r() * 2.4);
        }
        const l = g.createLinearGradient(0, H, 0, 0);
        l.addColorStop(0, 'rgba(40,32,24,.42)');
        l.addColorStop(0.5, 'rgba(40,32,24,0)');
        g.fillStyle = l;
        g.fillRect(0, 0, W, H);
      },
      { repeat: true },
    );
    const m = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.16,
      roughness: 0.42,
      vertexColors: true,
    });
    return REAL.patch(m);
  });
const RED = () => stripes('#e6e2d8', '#b3231b', 'red');
const YEL = () => stripes('#e3b021', '#17171a', 'yellow');
/** A board with the stripes on both faces: x along it. */
function board(b, m, x, y, z, w, h, d = 0.035) {
  const u = w / 1.1;
  b.box(paint(), x, y, z, w, h, d, '#8f8b82');
  for (const s of [1, -1]) {
    const e = z + s * (d / 2 + 0.002);
    b.quad(
      m,
      [x - (s * w) / 2 + 0.01 * s, y - h / 2 + 0.01, e],
      [x + (s * w) / 2 - 0.01 * s, y - h / 2 + 0.01, e],
      [x + (s * w) / 2 - 0.01 * s, y + h / 2 - 0.01, e],
      [x - (s * w) / 2 + 0.01 * s, y + h / 2 - 0.01, e],
      '#ffffff',
      [0, 0, u, 1],
    );
  }
}
/** The amber lamp road crews hang on a barrier. */
function flasher(b, x, y, z) {
  b.box(paint(), x, y + 0.07, z, 0.15, 0.14, 0.08, '#c98a12');
  b.box(plain({ rough: 0.8 }), x, y + 0.012, z, 0.17, 0.025, 0.1, '#1c1d1f');
  for (const s of [1, -1]) {
    b.cyl(plain({ rough: 0.6 }), x, y + 0.235, z + s * 0.032, 0.1, 0.1, 0.03, '#1c1d1f', 18, PI / 2);
    b.geo(
      REAL.glowMat(2.4),
      keep('lens', () =>
        new THREE.SphereGeometry(0.086, 16, 8, 0, PI * 2, 0, PI / 2).scale(1, 0.4, 1).rotateX(PI / 2),
      ),
      '#ff9a1c',
      x,
      y + 0.235,
      z + s * 0.046,
      s > 0 ? 0 : PI,
    );
  }
}
const plate = (key, w, h, draw) =>
  keep(`plate${key}`, () => {
    const m = new THREE.MeshStandardMaterial({
      map: REAL.canvas(w, h, draw),
      roughness: 0.4,
      vertexColors: true,
    });
    return REAL.patch(m);
  });
const danger = () =>
  plate('danger', 512, 160, (g, W, H) => {
    g.fillStyle = '#e9e6dd';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#17181a';
    g.lineWidth = 6;
    g.strokeStyle = '#17181a';
    g.strokeRect(7, 7, W - 14, H - 14);
    g.fillStyle = '#b3231b';
    g.fillRect(14, 14, 132, H - 28);
    g.fillStyle = '#fff';
    g.font = '700 118px "Barlow Semi Condensed", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('!', 80, H / 2 + 6);
    g.fillStyle = '#17181a';
    g.font = '700 56px "Barlow Semi Condensed", Arial, sans-serif';
    g.fillText('LOW CLEARANCE', 330, 56, 340);
    g.font = '600 46px "Barlow Semi Condensed", Arial, sans-serif';
    g.fillText('1.4 m · KEEP DOWN', 330, 112, 330);
    const r = REAL.rng(5);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(110,72,40,${r() * 0.2})`;
      g.fillRect(r() * W, r() * H, 2 + r() * 22, 1 + r() * 3);
    }
  });

/* ---------------- trains and ramps ---------------- */
function ramp(b) {
  const L = Math.hypot(RAMP_LEN, TRAIN_H);
  const a = Math.atan2(TRAIN_H, RAMP_LEN);
  const S = steel({ foot: 0.4 });
  const Y = paint({ foot: 0.5 });
  // everything on the slope: x across, z down the slope from its middle, y off it
  b.at(0, TRAIN_H / 2, -RAMP_LEN / 2, 0, a);
  b.box(vm('grate', { macro: 0.2, tile: 0.8, rough: 0.9 }), 0, -0.05, 0, 2.16, 0.06, L, '#c9c4bc');
  for (let i = 0; i < 17; i++) b.box(S, 0, -0.012, L / 2 - 0.3 - i * 0.47, 2.1, 0.022, 0.05, '#b8bcbe');
  for (const s of [-1, 1]) {
    b.box(Y, s * 1.13, -0.06, 0, 0.1, 0.24, L, '#d9a11d');
    b.box(S, s * 1.13, 0.065, 0, 0.12, 0.015, L, '#7e8284');
  }
  // the lip at the foot, striped, and a warning strip at the top
  board(b, YEL(), 0, 0.0, L / 2 - 0.1, 2.1, 0.14, 0.03);
  b.at(0, 0.002, -L / 2 + 0.28, 0, -PI / 2);
  b.quad(
    YEL(),
    [-1.05, -0.14, 0],
    [1.05, -0.14, 0],
    [1.05, 0.14, 0],
    [-1.05, 0.14, 0],
    '#ffffff',
    [0, 0, 1.9, 1],
  );
  b.pop();
  // handrails with posts
  for (const s of [-1, 1]) {
    for (const [y, r] of [
      [0.56, 0.026],
      [0.3, 0.018],
    ])
      b.bar(Y, [s * 1.16, y, L / 2 - 0.7], [s * 1.16, y, -L / 2 + 0.15], r, '#d9a11d', 8);
    b.bar(Y, [s * 1.16, 0.56, L / 2 - 0.7], [s * 1.16, 0.02, L / 2 - 0.42], 0.026, '#d9a11d', 8);
  }
  b.pop();
  for (const f of [0.14, 0.36, 0.58, 0.8, 0.98])
    for (const s of [-1, 1])
      b.cyl(Y, s * 1.16, TRAIN_H * f + 0.24, -RAMP_LEN * f, 0.022, 0.022, 0.62, '#d9a11d', 8);
  // the frame under it: legs, cross braces, feet on timber
  for (const f of [0.42, 0.7, 0.97]) {
    const h = TRAIN_H * f - 0.16;
    const z = -RAMP_LEN * f;
    for (const s of [-1, 1]) {
      b.box(S, s * 1.02, h / 2, z, 0.12, h, 0.12, '#6f7476');
      b.box(vm('planks', { macro: 0.2 }), s * 1.02, 0.05, z, 0.36, 0.1, 0.5, '#8f7452');
    }
    b.box(S, 0, h - 0.05, z, 2.04, 0.14, 0.1, '#6f7476');
    if (f > 0.5) {
      b.bar(S, [-1.0, 0.15, z], [1.0, h - 0.12, z], 0.022, '#7d8284');
      b.bar(S, [1.0, 0.15, z], [-1.0, h - 0.12, z], 0.022, '#7d8284');
    }
  }
  for (const s of [-1, 1]) {
    b.bar(
      S,
      [s * 1.02, 0.2, -RAMP_LEN * 0.42],
      [s * 1.02, TRAIN_H * 0.68 - 0.2, -RAMP_LEN * 0.7],
      0.022,
      '#7d8284',
    );
    b.bar(
      S,
      [s * 1.02, 0.2, -RAMP_LEN * 0.7],
      [s * 1.02, TRAIN_H * 0.95 - 0.2, -RAMP_LEN * 0.97],
      0.022,
      '#7d8284',
    );
  }
  for (const s of [-1, 1]) flasher(b, s * 1.16, 0.6, -0.78);
}

/** kind: 'train' or 'ramp'; its front is at z 0 and it runs back along -z. */
export function createTrain(kind, color = 0, coming = false) {
  return copyOf(`${kind}${color}${coming}`, (b) => {
    if (kind === 'ramp') {
      ramp(b);
      b.at(0, 0, -RAMP_LEN);
      car(b, { line: color, plainEnd: true });
      b.pop();
      return [];
    }
    car(b, {
      line: color,
      lit: coming,
      art: !coming && color === 3 ? 0 : !coming && color === 1 ? 2 : undefined,
    });
    if (!coming) return [];
    const h = REAL.halos(
      [-0.85, -0.67, 0.67, 0.85].map((x) => ({ x, y: 1.17, z: 0.12, r: 2.1, color: '#ffe9bd', power: 0.62 })),
    );
    // the light it throws on the track ahead
    const pool = new THREE.Mesh(
      keep('pool', () => new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)),
      keep('poolM', () => glowDisc('#ffe2ac', 0.34)),
    );
    pool.scale.set(4.6, 1, 15);
    pool.position.set(0, 0.17, 7);
    return [h, pool];
  });
}
export { TRAIN_LEN };

/* ---------------- barriers ---------------- */
export function createBarrier(kind) {
  return copyOf(kind, (b) => {
    const S = steel({ foot: 0.3 });
    if (kind === 'low') {
      // a folding road barrier: two A-frames, two striped boards, lamps on top, a sandbag to hold it down
      const W = vm('planks', { macro: 0.2, tile: 0.7 });
      for (const x of [-1.06, 1.06]) {
        for (const s of [-1, 1]) {
          b.at(x, 0.67, s * 0.21, 0, s * 0.3);
          b.box(W, 0, 0, 0, 0.09, 1.4, 0.045, '#c9b591');
          b.pop();
        }
        b.box(S, x, 0.42, 0, 0.03, 0.03, 0.55, '#7d8184');
        b.cyl(S, x, 1.27, 0, 0.018, 0.018, 0.2, '#a9adaf', 8, 0, PI / 2);
      }
      board(b, RED(), 0, LOW_BARRIER_H - 0.2, 0.075, 2.66, 0.32);
      board(b, RED(), 0, LOW_BARRIER_H - 0.72, 0.2, 2.6, 0.24);
      board(b, RED(), 0, LOW_BARRIER_H - 0.2, -0.075, 2.66, 0.32);
      b.box(W, 0, 0.3, 0, 2.2, 0.09, 0.05, '#b39d78');
      REAL.props.sandbags(b, 0, 0.0, 0.05, 0, 3, 1);
      for (const x of [-1.06, 1.06]) flasher(b, x, LOW_BARRIER_H - 0.03, 0);
      return;
    }
    // a clearance gate: two posts in concrete feet, a striped beam across, the warning plate, chains hanging from it
    const bot = HIGH_BARRIER_BOT;
    const h = HIGH_BARRIER_TOP - bot;
    for (const x of [-1.34, 1.34]) {
      b.box(vm('concrete', { macro: 0.2, foot: 0.4 }), x, 0.17, 0, 0.44, 0.34, 0.8, '#b7b3a9');
      b.box(
        paint({ foot: 0.4 }),
        x,
        HIGH_BARRIER_TOP / 2 + 0.1,
        0,
        0.15,
        HIGH_BARRIER_TOP - 0.1,
        0.15,
        '#d9a11d',
      );
      for (let i = 0; i < 5; i++)
        b.box(plain({ rough: 0.6 }), x, 0.62 + i * 0.62, 0, 0.156, 0.26, 0.156, '#1b1c1e');
      b.bar(S, [x, 0.36, 0.34], [x, 1.2, 0.07], 0.02, '#8e9294');
      b.bar(S, [x, 0.36, -0.34], [x, 1.2, -0.07], 0.02, '#8e9294');
      b.cyl(S, x, HIGH_BARRIER_TOP + 0.08, 0, 0.1, 0.02, 0.06, '#8e9294', 10);
    }
    board(b, YEL(), 0, bot + 0.3, 0, 2.56, 0.52, 0.16);
    board(b, YEL(), 0, HIGH_BARRIER_TOP - 0.18, 0, 2.56, 0.26, 0.12);
    for (const s of [1, -1]) {
      b.at(0, bot + h * 0.62, s * 0.05, s > 0 ? 0 : PI);
      b.quad(danger(), [-0.95, -0.29, 0], [0.95, -0.29, 0], [0.95, 0.29, 0], [-0.95, 0.29, 0], '#ffffff');
      b.pop();
    }
    b.box(S, 0, bot + h * 0.62, 0, 1.94, 0.62, 0.08, '#6d7173', 'zZ');
    for (const x of [-1.1, 1.1]) b.box(S, x, bot + h * 0.6, 0, 0.05, h - 0.4, 0.05, '#7d8184');
    b.box(REAL.glowMat(1.7), 0, bot + 0.02, 0.085, 2.3, 0.022, 0.012, '#ffb52e');
    b.box(REAL.glowMat(1.7), 0, bot + 0.02, -0.085, 2.3, 0.022, 0.012, '#ffb52e');
    for (const x of [-1.34, 1.34]) flasher(b, x, HIGH_BARRIER_TOP + 0.1, 0);
  });
}

/* ---------------- coins ---------------- */
// struck like a real one: a rim round a sunk field, a star standing up from it, a reeded edge
const coinGeo = () =>
  keep('coin', () => {
    const N = REAL.LOW ? 28 : 56;
    const prof = [
      [0, -0.034],
      [0.325, -0.034],
      [0.34, -0.05],
      [0.4, -0.052],
      [0.417, -0.04],
      [0.417, 0.04],
      [0.4, 0.052],
      [0.34, 0.05],
      [0.325, 0.034],
      [0, 0.034],
    ];
    const body = new THREE.LatheGeometry(
      prof.map(([r, y]) => new V2(r, y)),
      N,
    );
    const p = body.attributes.position;
    for (let i = 0; i <= N; i++)
      if (i % 2)
        for (const j of [4, 5]) {
          const k = i * prof.length + j;
          p.setX(k, p.getX(k) * 0.972);
          p.setZ(k, p.getZ(k) * 0.972);
        }
    const flat = body.toNonIndexed();
    flat.computeVertexNormals();
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * PI * 2 + PI / 2;
      const r = i % 2 ? 0.092 : 0.21;
      star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    const up = () =>
      new THREE.ExtrudeGeometry(star, {
        depth: 0.008,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
    const b = new REAL.Batch();
    const m = vm('plain', {});
    b.geo(m, flat);
    b.geo(m, up(), '#ffffff', 0, 0.026, 0, 0, -PI / 2);
    b.geo(m, up(), '#ffffff', 0, -0.026, 0, 0, PI / 2);
    const beads = new THREE.SphereGeometry(0.0115, 6, 4);
    for (let i = 0; i < 30; i++)
      for (const y of [0.034, -0.034])
        b.geo(
          m,
          beads,
          '#ffffff',
          Math.cos((i / 30) * PI * 2) * 0.297,
          y,
          Math.sin((i / 30) * PI * 2) * 0.297,
        );
    return b.build().children[0].geometry.rotateZ(PI / 2);
  });
const gold = () =>
  keep('gold', () => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.27, metalness: 0.86, envMapIntensity: 1.6 });
    m.color.copy(REAL.C('#f6bd42'));
    m.emissive.copy(REAL.C('#a8700f'));
    m.emissiveIntensity = 0.2; // so a row of them still reads in the dark
    return REAL.patch(m);
  });
/** All coins are one instanced mesh. */
export function createCoins(max) {
  const m = new THREE.InstancedMesh(coinGeo(), gold(), max);
  m.count = 0;
  m.frustumCulled = false;
  m.castShadow = true;
  return m;
}

/* ---------------- power-ups ---------------- */
const GLOW = { magnet: '#ff5a3c', jetpack: '#ffa040', sneakers: '#5fe0b0', x2: '#ffd36a', board: '#6ac8ff' };
export function createPowerup(kind) {
  const g = copyOf(`pu${kind}`, (b) => {
    if (kind === 'magnet') {
      const P = paint({ rough: 0.3 });
      b.geo(
        P,
        keep('arch', () => new THREE.TorusGeometry(0.27, 0.105, 14, 30, PI)),
        '#b3231b',
        0,
        0.06,
        0,
      );
      for (const s of [-1, 1]) {
        b.cyl(P, s * 0.27, -0.06, 0, 0.105, 0.105, 0.24, '#b3231b', 22);
        b.cyl(steel({ rough: 0.2, metal: 0.95 }), s * 0.27, -0.25, 0, 0.107, 0.107, 0.15, '#dfe3e4', 22);
      }
    } else if (kind === 'jetpack') {
      b.at(0, 0.02, 0.1, PI, 0, 0, 1.25);
      jetpack(b);
      b.pop();
    } else if (kind === 'sneakers') {
      for (const s of [-1, 1]) shoe(b, s * 0.17, -0.12, s * 0.05, s * 0.16);
    } else if (kind === 'x2') {
      // a heavy gold medal with 2x struck into it, on a ribbon
      const G = gold();
      b.geo(
        G,
        keep('medal', () => {
          const q = new THREE.LatheGeometry(
            [
              [0, -0.045],
              [0.33, -0.045],
              [0.35, -0.065],
              [0.42, -0.065],
              [0.435, -0.04],
              [0.435, 0.04],
              [0.42, 0.065],
              [0.35, 0.065],
              [0.33, 0.045],
              [0, 0.045],
            ].map(([r, y]) => new V2(r, y)),
            48,
          ).rotateX(PI / 2);
          return q;
        }),
        '#ffffff',
      );
      const T = plate('x2', 256, 256, (c, W) => {
        const l = c.createRadialGradient(100, 80, 10, 128, 128, 180);
        l.addColorStop(0, '#f6cf73');
        l.addColorStop(1, '#a56a14');
        c.fillStyle = l;
        c.fillRect(0, 0, W, W);
        c.font = '900 150px "Arial Black", Arial, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = '#5a3405';
        c.fillText('2×', 131, 138);
        c.fillStyle = '#ffe9b0';
        c.fillText('2×', 126, 131);
        c.fillStyle = '#c98a22';
        c.fillText('2×', 128, 134);
      });
      for (const s of [1, -1])
        b.geo(
          T,
          keep('disc2', () => new THREE.CircleGeometry(0.325, 40)),
          '#ffffff',
          0,
          0,
          s * 0.047,
          s > 0 ? 0 : PI,
        );
      b.geo(
        G,
        keep('loop', () => new THREE.TorusGeometry(0.07, 0.018, 8, 18)),
        '#ffffff',
        0,
        0.49,
        0,
      );
      const F = vm('fabric', { rough: 0.8 });
      for (const s of [-1, 1]) {
        b.at(s * 0.1, 0.68, 0, 0, 0, -s * 0.42);
        b.box(F, 0, 0, 0, 0.13, 0.34, 0.012, '#7d1f2a');
        b.box(F, 0, 0, 0, 0.03, 0.342, 0.016, '#e6e0d2');
        b.pop();
      }
    } else {
      b.at(0, 0, 0, 0.5, 0.5, 0.35, 0.72);
      hoverboard(b, '#6ac8ff', REAL.glowMat(2));
      b.pop();
    }
  });
  // a soft light round it, to be seen from afar
  const h = keep(`puHalo${kind}`, () =>
    REAL.halos([{ x: 0, y: 0, z: 0, r: 3, color: GLOW[kind], power: 0.34 }]),
  );
  g.add(h.clone());
  return g;
}
/** A running shoe, toe to +z. */
function shoe(b, x, y, z, ry) {
  const side = (pts, d, bev) => {
    const sh = new THREE.Shape();
    pts.forEach((q, i) => {
      if (q.length === 4) sh.quadraticCurveTo(...q);
      else sh[i ? 'lineTo' : 'moveTo'](...q);
    });
    return new THREE.ExtrudeGeometry(sh, {
      depth: d,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 4,
      curveSegments: 12,
    })
      .translate(0, 0, -d / 2)
      .rotateY(-PI / 2);
  };
  const F = vm('fabric', { rough: 0.75, tile: 0.12 });
  const L = plain({ rough: 0.45 });
  b.at(x, y, z, ry, 0, 0, 1.15);
  b.geo(
    F,
    keep('upper', () =>
      side(
        [
          [-0.25, -0.05],
          [0.24, -0.05],
          [0.29, 0.0, 0.2, 0.035],
          [0.06, 0.075],
          [-0.05, 0.17],
          [-0.13, 0.16],
          [-0.27, 0.17, -0.27, 0.05],
        ],
        0.085,
        0.045,
      ),
    ),
    '#2f8f78',
  );
  b.geo(
    L,
    keep('mid', () =>
      side(
        [
          [-0.28, -0.115],
          [0.2, -0.115],
          [0.33, -0.1, 0.33, -0.04],
          [0.1, -0.055],
          [-0.3, -0.045],
        ],
        0.12,
        0.035,
      ),
    ),
    '#eef0ec',
  );
  b.geo(
    L,
    keep('out', () =>
      side(
        [
          [-0.27, -0.155],
          [0.18, -0.155],
          [0.27, -0.15, 0.31, -0.12],
          [-0.29, -0.125],
        ],
        0.13,
        0.03,
      ),
    ),
    '#22262a',
  );
  b.geo(
    plain({ rough: 0.9 }),
    keep('mouth', () => new THREE.SphereGeometry(0.062, 14, 8).scale(0.8, 0.3, 1.25)),
    '#15191a',
    0,
    0.2,
    -0.12,
    0,
    0.12,
  );
  // laces, a stripe down each side, the heel tab
  for (let i = 0; i < 5; i++)
    b.geo(
      L,
      keep('lace', () => new THREE.CapsuleGeometry(0.0075, 0.1, 3, 6).rotateZ(PI / 2)),
      '#f4f5f1',
      0,
      0.205 - i * 0.026,
      -0.03 + i * 0.034,
      i % 2 ? 0.2 : -0.2,
    );
  for (const s of [-1, 1])
    for (const d of [0, 0.045]) {
      b.at(s * 0.089, 0.03, -0.02 + d, 0, 0.5);
      b.box(L, 0, 0, 0, 0.006, 0.14, 0.02, '#eef0ec');
      b.pop();
    }
  b.box(F, 0, 0.18, -0.305, 0.03, 0.07, 0.012, '#e2653a');
  b.pop();
}

/* ---------------- the gravity gate ---------------- */
const film = () =>
  keep('film', () => {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { t: REAL.U.time },
      vertexShader: `varying vec2 v; void main() { v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
      fragmentShader: `varying vec2 v; uniform float t;
float h( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  float r = length( v ) / 1.28; float a = atan( v.y, v.x );
  float s = a + 2.6 * log( r + 0.08 ) - t * 1.6;
  vec2 q = vec2( cos( s ), sin( s ) ) * ( 1.4 + r * 2.0 );
  float w = n( q * 1.7 + t * 0.4 ) * 0.6 + n( q * 4.3 - t * 0.7 ) * 0.4;
  float e = smoothstep( 1.0, 0.72, r );
  float arc = pow( 1.0 - abs( w - 0.5 ) * 2.0, 7.0 );
  vec3 c = mix( vec3( 0.1, 0.36, 0.55 ), vec3( 0.75, 0.92, 1.0 ), arc ) * ( 0.14 + arc * 1.3 );
  c += vec3( 0.5, 0.8, 1.0 ) * smoothstep( 0.8, 1.0, r ) * smoothstep( 1.02, 0.97, r ) * 1.4;
  c *= mix( 0.55, 1.0, e ) * smoothstep( 1.03, 0.98, r );
  gl_FragColor = vec4( c, 1.0 );
}`,
    });
    return m;
  });
/** Stands on the track; its ring turns (children[0]). */
export function createPortal() {
  const g = new THREE.Group();
  const Y = 1.72;
  const ring = copyOf('ring', (b) => {
    const S = steel({ rough: 0.32, metal: 0.85 });
    const D = paint({ rough: 0.4, metal: 0.4 });
    b.geo(
      S,
      keep('t1', () => new THREE.TorusGeometry(1.4, 0.085, 14, 72)),
      '#b3b8ba',
    );
    for (const z of [-0.12, 0.12])
      b.geo(
        D,
        keep('t2', () => new THREE.TorusGeometry(1.4, 0.06, 10, 72)),
        '#2c3136',
        0,
        0,
        z,
      );
    // copper coils wound on it, with clamps and lamps between
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      b.at(Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0, 0, 0, a);
      b.geo(
        S,
        keep('coil', () => {
          const c = new REAL.Batch();
          for (let k = 0; k < 7; k++)
            c.geo(
              steel(),
              new THREE.TorusGeometry(0.155, 0.017, 7, 22).rotateX(PI / 2),
              '#ffffff',
              0,
              (k - 3) * 0.036,
              0,
            );
          return c.build().children[0].geometry;
        }),
        '#c4763f',
      );
      b.pop();
      const c = a + PI / 12;
      b.at(Math.cos(c) * 1.4, Math.sin(c) * 1.4, 0, 0, 0, c);
      b.box(D, 0, 0, 0, 0.3, 0.1, 0.36, '#3a4046');
      b.box(REAL.glowMat(2.4), -0.152, 0, 0, 0.012, 0.05, 0.2, '#8fd8ff');
      for (const z of [-1, 1]) b.cyl(S, 0.02, 0, z * 0.19, 0.03, 0.03, 0.03, '#d5d9da', 6, PI / 2);
      b.pop();
    }
  });
  ring.position.y = Y;
  const f = new THREE.Mesh(
    keep('disc3', () => new THREE.CircleGeometry(1.32, 48)),
    film(),
  );
  f.position.y = Y;
  f.renderOrder = 3;
  const still = copyOf('gate', (b) => {
    const D = paint({ rough: 0.42, metal: 0.4, foot: 0.3 });
    const S = steel({ rough: 0.35, metal: 0.85 });
    for (const s of [-1, 1]) {
      // the cradle it turns in: feet, struts, rollers, cables
      b.box(D, s * 1.5, 0.16, 0, 0.5, 0.32, 1.3, '#31363b');
      b.box(YEL(), s * 1.5, 0.16, 0.655, 0.48, 0.3, 0.006, '#ffffff', 'zxXyY');
      for (const z of [-0.4, 0.4])
        b.bar(D, [s * 1.56, 0.3, z], [s * 1.66, 1.75, z * 0.45], 0.06, '#3d444a', 10);
      b.box(D, s * 1.69, 1.78, 0, 0.2, 0.42, 0.62, '#31363b');
      b.cyl(S, s * 1.53, 1.78, 0, 0.1, 0.1, 0.4, '#b9bec0', 16, PI / 2);
      b.box(REAL.glowMat(2.4), s * 1.69, 1.92, 0.315, 0.1, 0.035, 0.01, '#ff7d3a');
      for (const z of [-0.2, 0, 0.2])
        b.geo(
          plain({ rough: 0.8 }),
          keep(
            'cable',
            () =>
              new THREE.TubeGeometry(
                new THREE.CatmullRomCurve3([
                  new THREE.Vector3(0.12, 1.6, 0),
                  new THREE.Vector3(0.3, 1.1, 0),
                  new THREE.Vector3(0.22, 0.5, 0),
                  new THREE.Vector3(0.1, 0.1, 0),
                ]),
                14,
                0.026,
                7,
              ),
          ),
          '#17181a',
          s * 1.62,
          0,
          z,
          s > 0 ? 0 : PI,
        );
    }
    // chevrons painted on the sleepers in front of it
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) REAL.line(b, s * 0.42, 0.02, 2.2 + i * 1.5, 0.22, 1.15, s * 0.75, '#bfe6ff');
  });
  g.add(ring, f, still);
  g.add(
    keep('gateHalo', () => REAL.halos([{ x: 0, y: Y, z: 0, r: 5, color: '#7fc8ff', power: 0.34 }])).clone(),
  );
  return g;
}

/* ---------------- the police drone ---------------- */
export function createDrone() {
  const group = new THREE.Group();
  const f = new THREE.Group();
  f.position.y = 1.5;
  f.rotation.x = -0.12;
  f.scale.setScalar(0.62);
  group.add(f);
  const b = new REAL.Batch();
  const C = vm('fabric', { rough: 0.3, metal: 0.4, tile: 0.08 });
  const P = paint({ rough: 0.3 });
  const S = steel({ rough: 0.25, metal: 0.9 });
  const D = plain({ rough: 0.6 });
  const hull = keep('hull', () => new THREE.SphereGeometry(1, 28, 18));
  b.geo(P, hull, '#e4e6e5', 0, 0.02, 0, 0, 0, 0, new THREE.Vector3(0.23, 0.115, 0.39));
  b.geo(C, hull, '#24282c', 0, -0.015, 0, 0, 0, 0, new THREE.Vector3(0.245, 0.1, 0.405));
  b.box(D, 0, 0.115, 0.08, 0.15, 0.05, 0.3, '#191b1d'); // battery
  b.box(REAL.glowMat(2), 0.045, 0.142, 0.1, 0.012, 0.004, 0.1, '#6dffa0');
  const T = plate('police', 256, 64, (g, W, H) => {
    g.fillStyle = '#1f3f73';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.font = '700 50px "Barlow Semi Condensed", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('POLICE', W / 2, H / 2 + 3, W - 20);
  });
  for (const s of [-1, 1]) {
    b.at(s * 0.235, 0.03, 0.02, (s * PI) / 2);
    b.quad(T, [-0.17, -0.035, 0], [0.17, -0.035, 0], [0.17, 0.035, 0], [-0.17, 0.035, 0], '#ffffff');
    b.pop();
    b.cyl(C, s * 0.26, -0.31, 0, 0.013, 0.013, 0.56, '#1b1d1f', 8, PI / 2);
    for (const z of [-0.16, 0.16]) b.bar(C, [s * 0.13, -0.08, z], [s * 0.26, -0.31, z], 0.011, '#1b1d1f');
  }
  const rotors = [];
  const blur = glowDisc('#ffffff');
  blur.blending = THREE.NormalBlending;
  blur.color.setRGB(0.55, 0.6, 0.64);
  blur.opacity = 0.32;
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const [x, z] = [sx * 0.52, sz * 0.5];
    b.bar(C, [sx * 0.14, 0.02, sz * 0.2], [x, 0.05, z], 0.024, '#202327', 10);
    b.cyl(S, x, 0.075, z, 0.05, 0.045, 0.09, '#a8adaf', 18);
    b.cyl(C, x, 0.03, z, 0.052, 0.056, 0.03, '#1b1d1f', 18);
    b.box(D, x, -0.0, z, 0.05, 0.03, 0.05, '#141618');
    const spin = new THREE.Group();
    spin.position.set(x, 0.135, z);
    const blade = new REAL.Batch();
    for (const q of [0, PI]) {
      blade.at(0, 0, 0, q);
      blade.geo(
        C,
        keep('prop', () =>
          new THREE.SphereGeometry(1, 10, 6).scale(0.155, 0.005, 0.022).translate(0.155, 0, 0),
        ),
        '#17191b',
      );
      blade.pop();
    }
    blade.cyl(S, 0, 0.004, 0, 0.018, 0.016, 0.02, '#d2d6d7', 10);
    spin.add(blade.build({ cast: false }));
    const o = new THREE.Mesh(
      keep('flat2', () => new THREE.PlaneGeometry(0.72, 0.72).rotateX(-PI / 2)),
      blur,
    );
    spin.add(o);
    f.add(spin);
    rotors.push({ spin, dir: sx * sz });
  }
  // the camera ball under the nose, and the lamp beside it
  b.box(C, 0, -0.12, -0.27, 0.15, 0.02, 0.1, '#1b1d1f');
  for (const s of [-1, 1]) b.box(C, s * 0.085, -0.18, -0.29, 0.014, 0.12, 0.05, '#1b1d1f');
  b.ball(P, 0, -0.2, -0.29, 0.07, '#33383c', 18);
  b.cyl(plain({ rough: 0.08 }), 0, -0.2, -0.355, 0.034, 0.034, 0.02, '#0a1016', 16, PI / 2);
  b.cyl(REAL.glowMat(6), 0.0, -0.13, -0.375, 0.032, 0.032, 0.02, '#fff1cf', 14, PI / 2);
  f.add(b.build());
  const lamp = (x, c) => {
    const h = REAL.halos([{ x, y: 0.02, z: -0.3, r: 1.5, color: c, power: 1.2 }]);
    f.add(h);
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
    m.color.copy(REAL.C(c, 3));
    const o = new THREE.Mesh(
      keep('strobe', () => new THREE.BoxGeometry(0.1, 0.025, 0.03)),
      m,
    );
    o.position.set(x, 0.035, -0.33);
    f.add(o);
    return { h, o };
  };
  const red = lamp(-0.13, '#ff2216');
  const blue = lamp(0.13, '#2a62ff');
  // its searchlight: a pool on the ground ahead of it, sweeping
  const pool = new THREE.Mesh(
    keep('pool', () => new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2)),
    glowDisc('#fff0cc', 0.4),
  );
  pool.scale.set(3.2, 1, 5);
  group.add(pool);
  return {
    group,
    pool,
    animate(t) {
      for (const r of rotors) r.spin.rotation.y = t * 41 * r.dir;
      const on = (t * 3.2) % 1 < 0.5;
      const beat = (t * 13) % 1 < 0.6;
      red.h.visible = red.o.visible = on && beat;
      blue.h.visible = blue.o.visible = !on && beat;
      f.rotation.z = Math.sin(t * 2.1) * 0.05;
      f.rotation.x = -0.14 + Math.sin(t * 1.7) * 0.03;
    },
  };
}
