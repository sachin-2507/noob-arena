// What the decks and the things in your way are made of in each world. The course and the physics are the same
// everywhere; here a mallet becomes a swinging log, an anchor or a spiked ball, and an orange a snowball or a boulder.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { also } from './bake.js';
import { dissolvePost } from './near.js';
import { limb, paint, into, plantGeo, plantMat } from './flora.js';
import { V, C, ss, put, uvMetres, box, lathe, plank, beamUv, paintUv, tint, rope, Batch } from './parts.js';
import { rngFrom, TAU, clamp, lerp } from './course.js';

export const TRIMS = {
  sky: [0xd99a16, 0x2a68a8, 0xae2a22, 0x23857c],
  jungle: [0xa8672a, 0x1f7f74, 0xb4482a, 0x6d8f2c],
  snow: [0xb8281f, 0x2a68a8, 0x2c6e4a, 0xd8a02c],
  sea: [0xe2604a, 0x1f8f9c, 0xf0b63a, 0x274f86],
  desert: [0x1f8f8f, 0xb8402a, 0xe0a030, 0x6a3f7c],
  lava: [0x9c1f14, 0xc8641a, 0x54484a, 0xb88a34],
};
/** What flies off when a cracker breaks here. */
export const CRUMBS = {
  sky: [0xd9a868, 0xb87f40],
  jungle: [0x8a8c74, 0x4f6a2a],
  snow: [0xcfeaf6, 0x8fc4dc],
  sea: [0xd9a868, 0xb87f40],
  desert: [0xdc9458, 0xb0663a],
  lava: [0x3a3032, 0xff7a24],
};
export const STONY = { jungle: 1, desert: 1, lava: 1 };

const std = (o) => new THREE.MeshStandardMaterial(o);
const n2 = (k) => new THREE.Vector2(k, k);
const MADE = {};
/** The basic materials with this world's own on top. */
export function skinMats(world, base, tex, renderer, hi, sky) {
  if (MADE[world]) return MADE[world];
  const m = { ...base, deck: base.planks, frame: base.beam };
  if (world === 'sky') return (MADE.sky = m);
  const need = {
    jungle: ['temple', 'block', 'drift', 'bark', 'stone'],
    snow: ['frost', 'ice', 'stone', 'drift'],
    sea: ['drift', 'stone', 'bark'],
    desert: ['sandstone', 'block', 'drift', 'sand', 'stone', 'bark'],
    lava: ['hex', 'block', 'stone', 'magma', 'bark'],
  }[world];
  also(tex, renderer, hi, ...need);
  const skin = (t, o = {}) =>
    std({
      ...tex[t],
      normalScale: n2(o.bump ?? 1),
      color: C(o.color ?? 0xffffff).multiplyScalar(o.up ?? 1),
      ...(o.more || {}),
    });
  m.steelBlue = std({
    color: 0x51606e,
    metalness: 0.75,
    roughness: 0.42,
    normalMap: tex.wax.normalMap,
    normalScale: n2(0.5),
  });
  m.ember = std({ color: 0x200800, emissive: 0xff4a0c, emissiveIntensity: 1.7 });
  m.plant = plantMat(sky, renderer, hi);
  m.shiny = std({ vertexColors: true, roughness: 0.32, normalMap: tex.wax.normalMap, normalScale: n2(0.35) });
  if (world === 'jungle') {
    m.deck = skin('temple');
    m.frame = skin('block', { color: 0x9c9a80 });
    m.beam = skin('drift', { color: 0xa07c50 });
    m.log = skin('bark', { up: 1.25 });
    m.ball = skin('bark', { color: 0xc89a6a, up: 1.3 });
    m.cracker = skin('stone', { color: 0x9a9a7c });
    m.gate = m.log;
  } else if (world === 'snow') {
    m.deck = skin('frost');
    m.ice = skin('ice', { more: { envMapIntensity: 1.5 } });
    m.block = std({
      ...tex.ice,
      normalScale: n2(0.6),
      transparent: true,
      opacity: 0.62,
      envMapIntensity: 1.8,
      color: 0xd6f0ff,
      depthWrite: false,
    });
    m.icicle = std({
      color: 0xc8e6f6,
      roughness: 0.08,
      transparent: true,
      opacity: 0.8,
      envMapIntensity: 1.6,
    });
    m.snow = std({ color: 0xe9eff8, roughness: 0.9, normalMap: tex.stone.normalMap, normalScale: n2(0.35) });
    m.ball = m.snow;
    m.cracker = skin('ice', { more: { envMapIntensity: 1.3 } });
    m.gate = m.beam;
  } else if (world === 'sea') {
    m.deck = skin('drift');
    m.frame = skin('drift', { color: 0x8a6a4c });
    m.beam = skin('drift', { color: 0xc8a884 });
    m.pile = skin('drift', { color: 0xa68a6c, more: { vertexColors: true } });
    m.jelly = std({
      vertexColors: true,
      roughness: 0.16,
      transparent: true,
      opacity: 0.86,
      emissive: 0xff5a8a,
      emissiveIntensity: 0.16,
      envMapIntensity: 1.4,
    });
    m.gate = m.frame;
  } else if (world === 'desert') {
    m.deck = skin('sandstone');
    m.sand = skin('sand');
    m.frame = skin('block', { color: 0xd98f58 });
    m.beam = skin('drift', { color: 0xc89660 });
    m.log = skin('bark', { color: 0xffc890, up: 1.5 });
    m.ball = skin('stone', { color: 0xdc8c52, bump: 1.4 });
    m.cracker = skin('stone', { color: 0xe09a5e });
    m.gate = m.frame;
  } else if (world === 'lava') {
    m.deck = skin('hex', { more: { emissive: 0xffffff, emissiveIntensity: 1.5 } });
    m.frame = skin('block', { color: 0x54494a });
    m.beam = skin('block', { color: 0x6a5c5a });
    m.log = skin('bark', { color: 0x6a6060 });
    m.rope = std({ ...tex.rope, color: 0x8c8280, metalness: 0.85, roughness: 0.5, normalScale: n2(1.4) });
    m.ball = skin('stone', {
      color: 0x4a3c3a,
      bump: 1.4,
      more: { emissiveMap: tex.magma, emissive: 0xffa060, emissiveIntensity: 1.7 },
    });
    m.cracker = skin('stone', {
      color: 0x3c3232,
      more: { emissiveMap: tex.magma, emissive: 0xff8a4a, emissiveIntensity: 0.8 },
    });
    m.gate = m.frame;
  }
  for (const k of ['beam', 'rope', 'log', 'pile']) if (m[k] && m[k] !== base[k]) dissolvePost(m[k]);
  return (MADE[world] = m);
}

// ---------------------------------------------------------------- decks
const flatTop = (g) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > -0.03) p.setY(i, -0.03);
  g.computeVertexNormals();
  return g;
};
const topMat = (mats, p) =>
  p.surf === 'ice' && mats.ice ? 'ice' : p.surf === 'sand' && mats.sand ? 'sand' : 'deck';

/** Floating pieces of old walls: slabs on a carved band, broken off below. */
function stoneDeck(b, p, m, world, col, hi) {
  const { hw, hd } = p,
    w = hw * 2,
    d = hd * 2,
    o = (p.id * 1.37) % 6,
    rnd = rngFrom(p.id * 31 + 5);
  const top = topMat(b.mats, p);
  const lite = C(col).lerp(C(0xffffff), 0.25);
  if (p.k === 'disc') {
    const r = p.r,
      seg = hi ? 56 : 36;
    b.add(top, plank(new THREE.CircleGeometry(r - 0.05, seg).rotateX(-Math.PI / 2), o), m);
    b.add(
      top,
      plank(
        lathe(
          [
            [r - 0.1, -0.3],
            [r, -0.27],
            [r, -0.05],
            [r - 0.05, 0],
          ],
          seg,
        ),
        o,
      ),
      m,
    );
    b.add(
      'frame',
      beamUv(
        lathe(
          [
            [0.01, -2.1],
            [r * 0.26, -1.95],
            [r * 0.42, -1.5],
            [r * 0.7, -1.3],
            [r - 0.75, -0.86],
            [r - 0.35, -0.8],
            [r - 0.16, -0.72],
            [r - 0.16, -0.3],
          ],
          seg,
        ),
        'x',
        o,
      ),
      m,
    );
    const N = Math.round(r * 5);
    for (let i = 0; i < N; i++)
      b.add(
        'paint',
        tint(
          paintUv(
            put(
              box(0.42, 0.22, 0.08),
              Math.sin((i / N) * TAU) * (r - 0.14),
              -0.5,
              Math.cos((i / N) * TAU) * (r - 0.14),
              0,
              (i / N) * TAU,
            ),
          ),
          i % 2 ? col : lite,
        ),
        m,
      );
    const ring = new THREE.RingGeometry(r * 0.7, r * 0.76, seg, 1)
      .rotateX(-Math.PI / 2)
      .translate(0, 0.005, 0);
    b.add('paint', tint(ring, col), m);
    for (let i = 0; i < 6; i++)
      b.add(
        'paint',
        tint(
          put(
            new THREE.CircleGeometry(0.16, 4).rotateX(-Math.PI / 2),
            Math.sin((i / 6) * TAU) * r * 0.87,
            0.006,
            Math.cos((i / 6) * TAU) * r * 0.87,
            0,
            (i / 6) * TAU,
          ),
          lite,
        ),
        m,
      );
    if (world === 'lava')
      b.add(
        'ember',
        lathe(
          [
            [r - 0.4, -0.81],
            [r - 0.13, -0.8],
            [r - 0.13, -0.74],
            [r - 0.2, -0.73],
          ],
          seg,
        ),
        m,
      );
    if (world === 'jungle')
      fringe(b, m, rnd, (t) => [Math.sin(t * TAU) * r, Math.cos(t * TAU) * r, t * TAU], Math.round(r * 4.4));
    return;
  }
  if (p.k === 'beam') {
    if (b.mats.log && world !== 'desert') {
      // a fallen tree with its top worn flat
      const r = hw * 1.02;
      const g = flatTop(
        new THREE.CylinderGeometry(r, r * 1.05, d, hi ? 18 : 12, 6, true)
          .rotateX(Math.PI / 2)
          .translate(0, -r * 0.55, 0),
      );
      const uv = g.attributes.uv,
        q = g.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, q.getZ(i) * 0.4);
      b.add('log', g, m);
      b.add(
        world === 'lava' ? 'frame' : 'beam',
        plank(put(box(w * 0.96, 0.05, d - 0.1, 0.02), 0, -0.025, 0), o),
        m,
      );
      for (const s of [-1, 1])
        b.add(
          'beam',
          plank(
            put(
              new THREE.CircleGeometry(r * 0.98, 18).rotateY(s < 0 ? Math.PI : 0),
              0,
              -r * 0.6 - 0.02,
              s * hd,
              0,
              0,
              0,
              [1, 0.94, 1],
            ),
            o,
          ),
          m,
        );
      for (const s of [-1, 1]) {
        const g = put(
          new THREE.TorusGeometry(r + 0.03, 0.045, 6, 28),
          0,
          -r * 0.55,
          s * (hd - 0.55),
          0,
          0,
          0,
          [1, 0.99, 1.6],
        );
        const q = g.attributes.position;
        for (let i = 0; i < q.count; i++) if (q.getY(i) > 0.012) q.setY(i, 0.012);
        b.add('rope', g, m);
      }
      if (world === 'jungle')
        fringe(
          b,
          m,
          rnd,
          (t) => [
            (t < 0.5 ? 1 : -1) * r * 0.9,
            (((t * 2) % 1) - 0.5) * d * 0.9,
            t < 0.5 ? Math.PI / 2 : -Math.PI / 2,
            -0.35,
          ],
          Math.round(d * 0.5),
        );
      return;
    }
    b.add('deck', plank(put(box(w, 0.24, d, 0.04), 0, -0.12, 0), o), m);
    b.add('frame', beamUv(put(box(w * 0.6, 0.4, d - 0.5, 0.04), 0, -0.42, 0), 'z', o), m);
    for (const s of [-1, 1])
      b.add('paint', tint(paintUv(put(box(w + 0.05, 0.26, 0.4, 0.03), 0, -0.118, s * (hd - 0.18))), col), m);
    return;
  }
  b.add(top, plank(put(box(w, 0.3, d, 0.045), 0, -0.15, 0), o), m);
  if (top === 'sand') {
    // low drifts along the sides
    for (let i = 0, n = Math.round(d * 0.8); i < n; i++) {
      const s = i % 2 ? 1 : -1;
      b.add(
        'sand',
        plank(
          put(
            new THREE.SphereGeometry(1, 12, 5, 0, TAU, 0, Math.PI / 2),
            s * (hw - 0.25 - rnd() * 0.2),
            -0.03,
            -hd + 0.6 + rnd() * (d - 1.2),
            0,
            0,
            0,
            [0.3 + rnd() * 0.3, 0.1 + rnd() * 0.12, 0.7 + rnd() * 0.9],
          ),
          o,
        ),
        m,
      );
    }
  }
  b.add('frame', beamUv(put(box(w - 0.3, 0.46, d - 0.3, 0.03), 0, -0.52, 0), 'x', o), m);
  b.add('frame', beamUv(put(box(w - 0.08, 0.13, d - 0.08, 0.03), 0, -0.8, 0), 'x', o + 1), m);
  if (!p.mv && hw > 1.4 && hd > 1.4) {
    b.add('frame', beamUv(put(box(w - 1.1, 0.5, d - 1.1, 0.05), 0, -1.08, 0), 'z', o + 2), m);
    b.add(
      'frame',
      beamUv(
        put(
          box((w - 1.1) * 0.62, 0.55, (d - 1.1) * 0.7, 0.08),
          (rnd() - 0.5) * 0.4,
          -1.55,
          (rnd() - 0.5) * 0.6,
          0,
          (rnd() - 0.5) * 0.1,
        ),
        'x',
        o + 3,
      ),
      m,
    );
    const rock = plantGeo('rock', false, p.id % 2);
    for (let i = 0; i < 3; i++) {
      const g = rock.clone();
      g.deleteAttribute('aW');
      b.add(
        'frame',
        beamUv(
          put(
            g,
            (rnd() - 0.5) * hw,
            -1.8 - rnd() * 0.5,
            (rnd() - 0.5) * hd,
            rnd() * 3,
            rnd() * 3,
            0,
            0.35 + rnd() * 0.5,
          ),
          'z',
          i,
        ),
        m,
      );
    }
  }
  // a carved band all round
  const band = (len, f) => {
    const n = Math.max(2, Math.round(len / 0.62));
    for (let i = 0; i < n; i++) f(((i + 0.5) / n - 0.5) * len, i);
  };
  for (const s of [-1, 1]) {
    band(w - 0.7, (x, i) =>
      b.add(
        'paint',
        tint(
          paintUv(
            put(
              box(0.4, 0.24, 0.07, 0.02),
              x,
              -0.52,
              s * (hd - 0.13),
              0,
              0,
              i % 2 ? Math.PI / 4 : 0,
              i % 2 ? [0.5, 0.85, 1] : 1,
            ),
          ),
          i % 2 ? lite : col,
        ),
        m,
      ),
    );
    band(d - 0.7, (z, i) =>
      b.add(
        'paint',
        tint(
          paintUv(
            put(
              box(0.07, 0.24, 0.4, 0.02),
              s * (hw - 0.13),
              -0.52,
              z,
              i % 2 ? Math.PI / 4 : 0,
              0,
              0,
              i % 2 ? [1, 0.85, 0.5] : 1,
            ),
            'z',
          ),
          i % 2 ? lite : col,
        ),
        m,
      ),
    );
  }
  if (world === 'lava') {
    b.add('ember', put(box(w - 0.2, 0.05, d - 0.2, 0.01), 0, -0.885, 0), m);
    b.add('ember', put(box(w - 0.24, 0.03, d - 0.24, 0.01), 0, -0.312, 0), m);
  }
  if (world === 'jungle') {
    const per = (w + d) * 2;
    fringe(
      b,
      m,
      rnd,
      (t) => {
        let k = t * per;
        if (k < w) return [k - hw, hd, 0];
        if ((k -= w) < d) return [hw, hd - k, Math.PI / 2];
        if ((k -= d) < w) return [hw - k, -hd, Math.PI];
        return [-hw, k - w - hd, -Math.PI / 2];
      },
      Math.round(per * (hi ? 0.62 : 0.34)),
    );
  }
}
/** Moss, vines and little ferns over the edge. at(t) gives [x, z, which way it faces, y]. */
function fringe(b, m, rnd, at, n) {
  for (let i = 0; i < n; i++) {
    const [x, z, a, y = 0] = at((i + rnd() * 0.8) / n);
    const vine = rnd() < 0.42;
    const len = vine ? 0.9 + rnd() * 2.4 : 0.35 + rnd() * 0.75,
      w = vine ? 0.42 + rnd() * 0.25 : 0.7 + rnd() * 0.9;
    const g = new THREE.PlaneGeometry(w, len, 1, 3).translate(0, -len / 2, 0.035);
    into(g, vine ? 'vine' : 'moss');
    const q = g.attributes.position,
      s = new Float32Array(q.count);
    for (let k = 0; k < q.count; k++) s[k] = -q.getY(k) * 0.4;
    g.setAttribute('aW', new THREE.BufferAttribute(s, 1));
    b.add('plant', tint(put(g, x, y + 0.012, z, 0, a), C(0xffffff).setScalar(0.75 + rnd() * 0.5)), m);
  }
}

/** Snow on the edges, icicles under them. */
function winter(b, p, m, hi) {
  const { hw, hd } = p,
    rnd = rngFrom(p.id * 17 + 3);
  const disc = p.k === 'disc';
  const per = disc ? TAU * p.r : (hw + hd) * 4;
  const at = (t) => {
    if (disc) return [Math.sin(t * TAU) * p.r, Math.cos(t * TAU) * p.r, t * TAU];
    let k = t * per;
    if (k < hw * 2) return [k - hw, hd, 0];
    if ((k -= hw * 2) < hd * 2) return [hw, hd - k, Math.PI / 2];
    if ((k -= hd * 2) < hw * 2) return [hw - k, -hd, Math.PI];
    return [-hw, k - hw * 2 - hd, -Math.PI / 2];
  };
  const n = Math.round(per * (hi ? 1.5 : 0.9));
  for (let i = 0; i < n; i++) {
    const t = (i + rnd() * 0.7) / n,
      [x, z, a] = at(t);
    if (rnd() < 0.72) {
      const g = new THREE.SphereGeometry(1, hi ? 9 : 6, hi ? 6 : 4);
      b.add(
        'snow',
        put(g, x, -0.05 - rnd() * 0.02, z, 0, a, 0, [
          0.34 + rnd() * 0.42,
          0.055 + rnd() * 0.05,
          0.075 + rnd() * 0.05,
        ]),
        m,
      );
    }
    const l = 0.12 + Math.pow(rnd(), 2.2) * 0.75;
    b.add(
      'icicle',
      put(
        new THREE.ConeGeometry(0.018 + l * 0.055, l, 6).rotateX(Math.PI).translate(0, -l / 2, 0),
        x * (disc ? 0.965 : 1) - Math.sin(a) * 0.09,
        (p.k === 'beam' ? -0.17 : -0.56) + 0.02,
        z * (disc ? 0.965 : 1) - Math.cos(a) * 0.09,
      ),
      m,
    );
  }
}

/** Legs down into the sea, with braces, ropes and weed; decks that move ride on barrels. */
function pier(b, p, m, hi, water) {
  const { hw, hd } = p,
    rnd = rngFrom(p.id * 13 + 7);
  const deep = p.y - water + 1.4;
  const leg = (x, z, r = 0.15) => {
    const lift = p.slope * z;
    const h = deep + lift;
    const g = new THREE.CylinderGeometry(r * 0.94, r * 1.08, h, hi ? 10 : 7, 5, true).translate(
      0,
      -h / 2 + 0.05,
      0,
    );
    const c = new THREE.Color(),
      wet = -(h - 1.4) + 0.05;
    beamUv(g, 'y', x + z);
    paint(g, (gx, gy, gz, q) => {
      const k = ss(wet + 1.1, wet + 0.2, gy);
      q.setRGB(1, 1, 1).lerp(c.setRGB(0.24, 0.3, 0.16), k);
    });
    b.add('pile', put(g, x, -0.3, z), m);
    for (const y of [0.55, 0.62])
      b.add(
        'rope',
        put(new THREE.TorusGeometry(r + 0.012, 0.03, 5, 12).rotateX(Math.PI / 2), x, -y - 0.25, z),
        m,
      );
    if (h > 3)
      b.add(
        'rope',
        put(new THREE.TorusGeometry(r + 0.012, 0.034, 5, 12).rotateX(Math.PI / 2), x, wet + 1.2 - 0.3, z),
        m,
      );
  };
  if (p.mv || p.spin) {
    // barrels under a raft
    const n = Math.max(2, Math.round((hd * 2) / 2.2));
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) {
        const g = lathe(
          [
            [0.001, -0.62],
            [0.34, -0.62],
            [0.4, -0.3],
            [0.42, 0],
            [0.4, 0.3],
            [0.34, 0.62],
            [0.001, 0.62],
          ],
          hi ? 16 : 10,
        ).rotateX(Math.PI / 2);
        const z = -hd + ((i + 0.5) * hd * 2) / n,
          x = s * (hw - 0.75);
        b.add('beam', beamUv(put(g, x, -0.98, z), 'z', i + s), m);
        for (const q of [-0.36, 0.36])
          b.add(
            'iron',
            put(
              new THREE.CylinderGeometry(0.405, 0.405, 0.07, 16, 1, true).rotateX(Math.PI / 2),
              x,
              -0.98,
              z + q,
            ),
            m,
          );
      }
    return;
  }
  if (p.k === 'disc') {
    for (let i = 0; i < 6; i++)
      leg(Math.sin((i / 6) * TAU) * (p.r - 0.5), Math.cos((i / 6) * TAU) * (p.r - 0.5), 0.17);
    return;
  }
  const nz = Math.max(1, Math.round((hd * 2) / 4.6)),
    x = p.k === 'beam' ? hw * 0.62 : hw - 0.3;
  for (let i = 0; i <= nz; i++) {
    const z = lerp(-hd + 0.35, hd - 0.35, i / nz);
    for (const s of [-1, 1]) leg(s * x, z);
    if (p.k !== 'beam' && deep > 3) {
      const l = Math.hypot(x * 2, 1.5);
      const y = -1.7 + p.slope * z;
      b.add(
        'beam',
        beamUv(put(box(l, 0.13, 0.07, 0.02), 0, y, z + 0.17, 0, 0, Math.atan2(1.5, x * 2)), 'x', i),
        m,
      );
      b.add(
        'beam',
        beamUv(put(box(l, 0.13, 0.07, 0.02), 0, y, z - 0.17, 0, 0, -Math.atan2(1.5, x * 2)), 'x', i + 1),
        m,
      );
    }
  }
  if (p.rails & 3 && rnd() < 0.8) {
    // a lifebelt on the side
    const s = p.rails & 1 ? 1 : -1,
      z = (rnd() - 0.5) * hd;
    for (let i = 0; i < 8; i++)
      b.add(
        'paint',
        tint(
          paintUv(
            put(
              new THREE.TorusGeometry(0.3, 0.085, 8, 5, TAU / 8).rotateZ((i / 8) * TAU).rotateY(Math.PI / 2),
              s * (hw + 0.02),
              0.32,
              z,
            ),
          ),
          i % 2 ? 0xf3efe6 : 0xd23a2a,
        ),
        m,
      );
  }
  if (rnd() < 0.5 && p.k === 'deck') {
    // mussels of old tyres: buffers along the edge
    for (let i = 0; i < 2; i++)
      b.add('iron', put(new THREE.TorusGeometry(0.26, 0.1, 8, 16), (i - 0.5) * hw, -0.45, -hd - 0.02), m);
  }
}

/** Decks as this world builds them. Returns false where the wooden ones will do (with pier or snow added). */
export function skinDeck(b, p, m, world, col, hi, water) {
  if (STONY[world]) {
    stoneDeck(b, p, m, world, col, hi);
    return true;
  }
  if (world === 'snow') winter(b, p, m, hi);
  if (world === 'sea') pier(b, p, m, hi, water);
  return false;
}
export const deckTop = topMat;

// ---------------------------------------------------------------- things in the way
const I = new THREE.Matrix4();
/** The frame a mallet swings in. */
export function gate(b, m, world, w, H, id) {
  if (world === 'jungle') {
    for (const s of [-1, 1]) {
      const g = limb(
        [
          [s * w, -0.8, 0, 0.26],
          [s * (w + 0.05), 1.4, 0.03, 0.2],
          [s * (w - 0.03), 3.2, -0.03, 0.18],
          [s * w, H + 0.5, 0, 0.16],
        ],
        9,
      );
      b.add('log', g, m);
      b.add(
        'rope',
        put(new THREE.TorusGeometry(0.2, 0.05, 6, 14).rotateX(Math.PI / 2), s * w, H - 0.16, 0),
        m,
      );
      b.add(
        'rope',
        put(new THREE.TorusGeometry(0.2, 0.05, 6, 14).rotateX(Math.PI / 2), s * w, H + 0.2, 0),
        m,
      );
    }
    b.add(
      'log',
      limb(
        [
          [-w - 0.5, H + 0.02, 0, 0.15],
          [0, H + 0.1, 0, 0.17],
          [w + 0.5, H + 0.02, 0, 0.15],
        ],
        9,
      ),
      m,
    );
    return true;
  }
  if (world === 'desert' || world === 'lava') {
    for (const s of [-1, 1]) {
      let y = -0.9;
      for (let i = 0; y < H + 0.1; i++) {
        const h = 0.62;
        b.add(
          'frame',
          beamUv(
            put(
              box(0.46 - i * 0.012, h - 0.03, 0.46 - i * 0.012, 0.05),
              s * w,
              y + h / 2,
              0,
              0,
              (i * 0.7) % 0.12,
            ),
            'y',
            i + id,
          ),
          m,
        );
        y += h;
      }
      b.add('paint', tint(paintUv(put(box(0.52, 0.16, 0.52, 0.03), s * w, 1.0, 0)), TRIMS[world][0]), m);
      b.add('paint', tint(paintUv(put(box(0.52, 0.16, 0.52, 0.03), s * w, 3.2, 0)), TRIMS[world][1]), m);
    }
    b.add('frame', beamUv(put(box(w * 2 + 1.2, 0.4, 0.5, 0.05), 0, H + 0.12, 0), 'x', id), m);
    return true;
  }
  return false;
}
const chain = (q, len, k = 0.11) => {
  const n = Math.round(len / (k * 1.45));
  for (let i = 0; i < n; i++)
    q.add(
      'iron',
      put(
        new THREE.TorusGeometry(k * 0.62, k * 0.2, 5, 10).scale(1, 1.45, 1),
        0,
        -0.1 - (i * len) / n,
        0,
        0,
        i % 2 ? Math.PI / 2 : 0,
      ),
      I,
    );
};
const fish = (q, y) => {
  const c = 0xf07a1e;
  q.add(
    'shiny',
    tint(put(new THREE.SphereGeometry(1, 16, 12), 0.06, y, 0, 0, 0, 0, [0.34, 0.2, 0.11]), c),
    I,
  );
  q.add(
    'shiny',
    tint(
      put(new THREE.ConeGeometry(0.19, 0.3, 4).rotateZ(-Math.PI / 2), -0.36, y, 0, 0, 0, 0, [1, 1, 0.25]),
      c,
    ),
    I,
  );
  q.add(
    'shiny',
    tint(
      put(
        new THREE.CylinderGeometry(0.193, 0.193, 0.07, 16, 1, true).rotateZ(Math.PI / 2),
        0.14,
        y,
        0,
        0,
        0,
        0,
        [1, 1, 0.56],
      ),
      0xffffff,
    ),
    I,
  );
  for (const s of [-1, 1]) {
    q.add('shiny', tint(put(new THREE.SphereGeometry(0.045, 8, 6), 0.27, y + 0.05, s * 0.068), 0xffffff), I);
    q.add('shiny', tint(put(new THREE.SphereGeometry(0.024, 8, 6), 0.29, y + 0.055, s * 0.098), 0x111111), I);
  }
};
/** What swings: the pivot is at 0, the middle of the head L below. Returns false for the barrel of the sky courses. */
export function malletHead(q, world, L, id) {
  if (world === 'jungle') {
    for (const s of [-1, 1]) q.add('rope', rope(V(s * 0.3, 0, 0), V(s * 0.62, -L + 0.42, 0), 0, 0.045), I);
    const g = new THREE.CylinderGeometry(0.5, 0.54, 1.72, 18, 3, true).rotateZ(Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.05 * Math.sin(p.getX(i) * 5 + Math.atan2(p.getY(i), p.getZ(i)) * 3);
      p.setY(i, p.getY(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 0.8);
    q.add('log', put(g, 0, -L, 0), I);
    for (const s of [-1, 1]) {
      q.add(
        'beam',
        plank(put(new THREE.CircleGeometry(0.53, 18).rotateY((s * Math.PI) / 2), s * 0.862, -L, 0), id),
        I,
      );
      q.add(
        'paint',
        tint(
          put(new THREE.RingGeometry(0.2, 0.28, 20).rotateY((s * Math.PI) / 2), s * 0.868, -L, 0),
          0xf1e4c6,
        ),
        I,
      );
      q.add(
        'paint',
        tint(
          put(
            new THREE.CylinderGeometry(0.556, 0.556, 0.13, 18, 1, true).rotateZ(Math.PI / 2),
            s * 0.36,
            -L,
            0,
          ),
          0xc23a1e,
        ),
        I,
      );
      q.add(
        'rope',
        put(new THREE.TorusGeometry(0.555, 0.05, 6, 20).rotateY(Math.PI / 2), s * 0.62, -L, 0),
        I,
      );
    }
    return true;
  }
  if (world === 'snow') {
    chain(q, L - 0.55);
    fish(q, -L);
    q.add('block', uvMetres(put(box(1.62, 1.08, 1.0, 0.1), 0, -L, 0), 'x', 0.5, 0.4), I);
    for (const s of [-0.5, 0.5])
      for (const [w, h, d, x, y, z] of [
        [0.12, 1.14, 0.03, s, 0, 0.51],
        [0.12, 1.14, 0.03, s, 0, -0.51],
        [0.12, 0.03, 1.05, s, 0.555, 0],
        [0.12, 0.03, 1.05, s, -0.555, 0],
      ])
        q.add('iron', put(box(w, h, d, 0.01), x, y - L, z), I);
    q.add('snow', put(new THREE.SphereGeometry(1, 14, 8), 0, -L + 0.55, 0, 0, 0, 0, [0.72, 0.13, 0.44]), I);
    return true;
  }
  if (world === 'sea') {
    chain(q, L - 1.05);
    const y = -L - 0.42;
    q.add('steelBlue', put(new THREE.CylinderGeometry(0.1, 0.13, 1.7, 12), 0, y + 0.85, 0), I);
    q.add('steelBlue', put(new THREE.TorusGeometry(0.17, 0.05, 8, 18), 0, y + 1.86, 0), I);
    q.add(
      'beam',
      beamUv(
        put(
          lathe(
            [
              [0.001, -0.62],
              [0.06, -0.62],
              [0.1, 0],
              [0.06, 0.62],
              [0.001, 0.62],
            ],
            10,
          ).rotateX(Math.PI / 2),
          0,
          y + 1.45,
          0,
        ),
        'z',
      ),
      I,
    );
    q.add(
      'steelBlue',
      limb(
        [
          [-0.92, y + 0.62, 0, 0.04],
          [-0.72, y + 0.24, 0, 0.11],
          [-0.36, y + 0.02, 0, 0.14],
          [0, y - 0.06, 0, 0.17],
          [0.36, y + 0.02, 0, 0.14],
          [0.72, y + 0.24, 0, 0.11],
          [0.92, y + 0.62, 0, 0.04],
        ],
        10,
      ),
      I,
    );
    for (const s of [-1, 1])
      q.add(
        'steelBlue',
        put(
          new THREE.ConeGeometry(0.27, 0.52, 4).rotateY(Math.PI / 4),
          s * 0.84,
          y + 0.52,
          0,
          0,
          0,
          s * -0.42,
          [1, 1, 0.34],
        ),
        I,
      );
    q.add('rope', rope(V(0.12, y + 1.75, 0.03), V(-0.12, y + 0.4, 0.12), -0.05, 0.035), I);
    for (let i = 0; i < 4; i++)
      q.add(
        'rope',
        put(new THREE.TorusGeometry(0.135, 0.035, 5, 12).rotateX(Math.PI / 2), 0, y + 0.42 + i * 0.07, 0),
        I,
      );
    return true;
  }
  if (world === 'desert') {
    for (const s of [-1, 1]) q.add('rope', rope(V(0, 0, s * 0.02), V(0, -L + 0.72, s * 0.28), 0, 0.05), I);
    const g = plantGeo('rock', true, 1).clone();
    g.deleteAttribute('aW');
    q.add('ball', uvMetres(put(g, 0, -L, 0, 0.4, id, 0, [0.88, 0.86, 0.8]), 'z', 0.5, 0.5), I);
    for (let i = 0; i < 3; i++)
      q.add('rope', put(new THREE.TorusGeometry(0.79, 0.045, 6, 26), 0, -L, 0, 0, (i / 3) * Math.PI), I);
    q.add('rope', put(new THREE.TorusGeometry(0.79, 0.045, 6, 26).rotateX(Math.PI / 2), 0, -L, 0), I);
    return true;
  }
  if (world === 'lava') {
    chain(q, L - 0.6, 0.13);
    q.add('iron', put(new THREE.SphereGeometry(0.62, 26, 20), 0, -L, 0), I);
    q.add('ember', put(new THREE.CylinderGeometry(0.628, 0.628, 0.07, 28, 1, true), 0, -L, 0), I);
    for (let i = 0; i < 18; i++) {
      const y = 1 - ((i + 0.5) / 18) * 2,
        a = i * 2.4,
        s = Math.sqrt(1 - y * y);
      const d = V(Math.sin(a) * s, y, Math.cos(a) * s);
      const g = new THREE.ConeGeometry(0.1, 0.36, 8)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d))
        .translate(d.x * 0.76, d.y * 0.76 - L, d.z * 0.76);
      q.add('steel', g, I);
    }
    return true;
  }
  return false;
}

/** The turning arms on a post. Returns false for the rolling pins. */
export function spinner(b, q, m, world, arm) {
  if (world === 'sky') return false;
  if (STONY[world]) {
    b.add(
      'frame',
      beamUv(
        lathe(
          [
            [0.42, 0],
            [0.42, 0.12],
            [0.3, 0.2],
            [0.27, 0.6],
            [0.36, 0.68],
            [0.36, 0.8],
            [0.2, 0.9],
            [0.001, 0.94],
          ],
          8,
        ),
        'y',
      ),
      m,
    );
    b.add(
      'paint',
      tint(paintUv(put(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 8), 0, 0.28, 0)), TRIMS[world][1]),
      m,
    );
  } else {
    b.add(
      'beam',
      beamUv(
        lathe(
          [
            [0.36, 0],
            [0.36, 0.1],
            [0.27, 0.16],
            [0.24, 0.62],
            [0.3, 0.68],
            [0.3, 0.76],
          ],
          20,
        ),
        'y',
      ),
      m,
    );
    b.add(
      world === 'snow' ? 'snow' : 'brass',
      put(new THREE.SphereGeometry(0.3, 18, 10, 0, TAU, 0, Math.PI / 2), 0, 0.76, 0, 0, 0, 0, [1, 0.7, 1]),
      m,
    );
  }
  q.add(
    'iron',
    lathe(
      [
        [0.33, -0.12],
        [0.37, -0.1],
        [0.37, 0.1],
        [0.33, 0.12],
      ],
      20,
    ),
    I,
  );
  for (const s of [-1, 1]) {
    const turn = (g) => g.rotateX((s * Math.PI) / 2);
    if (world === 'jungle') {
      const g = turn(
        limb(
          [
            [0, 0.28, 0, 0.13],
            [0.03, arm * 0.4, 0.01, 0.17],
            [-0.03, arm * 0.75, 0, 0.18],
            [0, arm - 0.02, 0, 0.15],
          ],
          10,
        ),
      );
      q.add('log', g, I);
      q.add(
        'beam',
        plank(turn(new THREE.CircleGeometry(0.15, 12).rotateX(-Math.PI / 2).translate(0, arm - 0.015, 0)), 1),
        I,
      );
      for (const k of [0.45, 0.85])
        q.add(
          'paint',
          tint(
            turn(new THREE.CylinderGeometry(0.187, 0.187, 0.13, 14, 1, true).translate(0, arm * k, 0)),
            k > 0.5 ? 0xc23a1e : 0xf1e4c6,
          ),
          I,
        );
    } else if (world === 'snow') {
      // sticks of rock candy
      const n = Math.round((arm - 0.3) / 0.13);
      for (let i = 0; i < n; i++)
        q.add(
          'shiny',
          tint(
            turn(
              new THREE.CylinderGeometry(0.165, 0.165, (arm - 0.3) / n + 0.002, 16, 1, true).translate(
                0,
                0.3 + ((i + 0.5) * (arm - 0.3)) / n,
                0,
              ),
            ),
            [0xc9221e, 0xf6f2ea, 0xf6f2ea][i % 3],
          ),
          I,
        );
      q.add('shiny', tint(turn(new THREE.SphereGeometry(0.165, 16, 8).translate(0, arm, 0)), 0xc9221e), I);
    } else if (world === 'sea') {
      q.add(
        'beam',
        beamUv(
          turn(
            lathe(
              [
                [0.05, 0.3],
                [0.075, 0.5],
                [0.075, arm - 1.1],
                [0.06, arm - 0.9],
              ],
              12,
            ),
          ),
          'z',
          1,
        ),
        I,
      );
      const g = box(0.05, 1.25, 0.44, 0.02).rotateY(Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (p.getY(i) > 0 ? 1 : 0.6));
      q.add('paint', tint(paintUv(turn(g.translate(0, arm - 0.6, 0)), 'z'), 0xf3efe6), I);
      q.add(
        'paint',
        tint(paintUv(turn(box(0.46, 0.34, 0.056, 0.02).translate(0, arm - 0.22, 0)), 'z'), 0xd23a2a),
        I,
      );
    } else {
      q.add(
        'iron',
        turn(
          lathe(
            [
              [0.09, 0.3],
              [0.09, arm - 0.5],
              [0.13, arm - 0.44],
              [0.13, arm - 0.3],
              [0.06, arm - 0.24],
              [0.001, arm],
            ],
            12,
          ),
        ),
        I,
      );
      const mat = world === 'lava' ? 'ember' : 'brass';
      for (const k of [0.45, 0.62, 0.79])
        q.add(
          mat,
          turn(new THREE.TorusGeometry(0.115, 0.045, 7, 14).rotateX(Math.PI / 2).translate(0, arm * k, 0)),
          I,
        );
      if (world === 'desert')
        q.add(
          'paint',
          tint(
            turn(new THREE.CylinderGeometry(0.17, 0.17, arm * 0.16, 14).translate(0, arm * 0.7, 0)),
            TRIMS.desert[1],
          ),
          I,
        );
      else
        for (let i = 0; i < 6; i++)
          q.add(
            'steel',
            turn(
              new THREE.ConeGeometry(0.045, 0.2, 6)
                .rotateX(Math.PI / 2)
                .translate(0, 0, 0.16)
                .rotateY(i * 2.1)
                .translate(0, arm * (0.36 + i * 0.09), 0),
            ),
            I,
          );
    }
  }
  return true;
}

/** What rolls down the ramps: { geo, mat, extra } or null for an orange. */
export function roller(world, r, hi) {
  if (world === 'sky') return null;
  const g = new THREE.SphereGeometry(r, hi ? 34 : 20, hi ? 24 : 14);
  const p = g.attributes.position;
  const bump = { jungle: 0.03, snow: 0.06, desert: 0.12, lava: 0.1, sea: 0 }[world];
  const v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const k =
      1 +
      bump *
        (Math.sin(v.x * 5 + 1) * Math.sin(v.y * 6 + 2) +
          0.6 * Math.sin(v.z * 9 + v.x * 7) * Math.sin(v.y * 11));
    p.setXYZ(i, v.x * r * k, v.y * r * k, v.z * r * k);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  if (world === 'sea') {
    // a beach ball
    const cols = [0xe23a2c, 0xf6f2ea, 0x1f86c8, 0xf6c22c, 0xf6f2ea, 0x2fa36a].map(C);
    const h = g.toNonIndexed();
    const q = h.attributes.position,
      a = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i += 3) {
      const x = q.getX(i) + q.getX(i + 1) + q.getX(i + 2),
        z = q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2),
        y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3;
      const c =
        Math.abs(y) > r * 0.94 ? cols[1] : cols[Math.floor(((Math.atan2(x, z) + Math.PI) / TAU) * 5.999)];
      for (let k = 0; k < 3; k++) c.toArray(a, (i + k) * 3);
    }
    h.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return { geo: h, mat: 'shiny' };
  }
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i));
  if (world === 'jungle') {
    // a coconut with its three eyes: it looks as surprised as you are
    const e = [];
    for (const [x, y, s] of [
      [-0.24, 0.2, 0.12],
      [0.24, 0.2, 0.12],
      [0, -0.13, 0.17],
    ]) {
      const d = V(x, y, 0.9).normalize();
      e.push(
        put(new THREE.SphereGeometry(1, 12, 8), d.x * r * 0.985, d.y * r * 0.985, d.z * r * 0.985, 0, 0, 0, [
          s,
          s,
          0.04,
        ]),
      );
    }
    return { geo: g, mat: 'ball', extra: mergeGeometries(e), extraMat: 'dark' };
  }
  return { geo: g, mat: 'ball' };
}

/** What throws you up in the air. Returns false for the washing-up sponge. */
export function bouncer(q, world, hi) {
  const seg = hi ? 40 : 24;
  if (world === 'jungle') {
    // a fat toadstool
    q.add(
      'shiny',
      tint(
        lathe(
          [
            [0.3, 0],
            [0.34, 0.08],
            [0.3, 0.2],
          ],
          20,
        ),
        0xf0e6d0,
      ),
      I,
    );
    q.add(
      'shiny',
      tint(
        lathe(
          [
            [0.3, 0.2],
            [0.98, 0.14],
            [1.02, 0.17],
            [1.0, 0.24],
            [0.84, 0.35],
            [0.5, 0.43],
            [0.001, 0.45],
          ],
          seg,
        ),
        0xc4231a,
      ),
      I,
    );
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        r = 0.16 + Math.sqrt(i / 13) * 0.72;
      const y = lerp(0.45, 0.33, ss(0.2, 0.86, r)) - ss(0.75, 1, r) * 0.04;
      q.add(
        'shiny',
        tint(
          put(new THREE.SphereGeometry(1, 12, 7), Math.sin(a) * r, y - 0.012, Math.cos(a) * r, 0, 0, 0, [
            0.07 + (i % 3) * 0.03,
            0.025,
            0.07 + (i % 3) * 0.03,
          ]),
          0xf8f0e0,
        ),
        I,
      );
    }
    return true;
  }
  if (world === 'sea') {
    // a jellyfish that fell asleep
    const g = lathe(
      [
        [1.0, 0.03],
        [1.04, 0.08],
        [1.0, 0.2],
        [0.82, 0.34],
        [0.45, 0.43],
        [0.001, 0.46],
      ],
      seg,
    );
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)),
        r = Math.hypot(p.getX(i), p.getZ(i));
      const k = 1 + 0.05 * Math.cos(a * 10) * ss(0.7, 1, r);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    q.add(
      'jelly',
      paint(g, (x, y, z, c) =>
        c
          .set(0xf0588c)
          .lerp(C(0xffd0dc), 0.5 + 0.5 * Math.cos(Math.atan2(x, z) * 10) * ss(0.2, 1, Math.hypot(x, z))),
      ),
      I,
    );
    for (let i = 0; i < 4; i++)
      q.add(
        'shiny',
        tint(
          put(
            new THREE.TorusGeometry(0.16, 0.035, 6, 16).rotateX(Math.PI / 2),
            Math.sin((i / 4) * TAU) * 0.34,
            0.44,
            Math.cos((i / 4) * TAU) * 0.34,
          ),
          0xffeaf0,
        ),
        I,
      );
    return true;
  }
  if (world === 'sky') return false;
  // a drum, or a trampoline in the snow
  const col = TRIMS[world];
  const mat = STONY[world] ? 'frame' : 'beam';
  q.add(
    mat,
    beamUv(
      lathe(
        [
          [0.86, 0],
          [0.96, 0.03],
          [0.92, 0.2],
          [0.96, 0.36],
          [0.9, 0.38],
        ],
        seg,
      ),
      'x',
    ),
    I,
  );
  q.add(
    'paint',
    tint(paintUv(put(new THREE.TorusGeometry(0.95, 0.055, 8, seg).rotateX(Math.PI / 2), 0, 0.37, 0)), col[0]),
    I,
  );
  q.add(
    'shiny',
    tint(
      lathe(
        [
          [0.95, 0.38],
          [0.5, 0.41],
          [0.001, 0.42],
        ],
        seg,
      ),
      world === 'lava' ? 0xd8501a : world === 'snow' ? 0x2a68a8 : 0xe8cda0,
    ),
    I,
  );
  for (let i = 0; i < 6; i++)
    q.add(
      'paint',
      tint(
        put(
          new THREE.PlaneGeometry(0.1, world === 'snow' ? 0.6 : 0.34)
            .rotateX(-Math.PI / 2)
            .translate(0, 0, world === 'snow' ? 0.3 : 0.55),
          0,
          0.425,
          0,
          0,
          (i / 6) * TAU,
        ),
        world === 'snow' ? 0xffffff : col[1],
      ),
      I,
    );
  for (let i = 0; i < 16; i++)
    q.add(
      'rope',
      put(
        new THREE.CylinderGeometry(0.018, 0.018, 0.36, 5),
        Math.sin((i / 16) * TAU) * 0.965,
        0.19,
        Math.cos((i / 16) * TAU) * 0.965,
        0,
        0,
        i % 2 ? 0.3 : -0.3,
      ),
      I,
    );
  return true;
}

/** The colours of the paw that swipes: fur, stripes, toes, how striped, claws. */
export const PAWS = {
  sky: [0xd98236, 0x9b4c14, 0xf6ead6, 5.2, 0xf4ecdc],
  jungle: [0xe87a1c, 0x1a100a, 0xf8eedc, 6.4, 0xf4ecdc],
  snow: [0xe4e6ec, 0x565660, 0xffffff, 0, 0xd8dce4],
  desert: [0xe0b880, 0x9c6a3c, 0xf8ead2, 5.2, 0x5a4634],
  lava: [0x3a3136, 0x120d10, 0x5a4a4c, 4.6, 0xff6a1a],
};

/** The little house a paw comes out of: a cat's face, and its mouth is the flap. In the bay a crab lives there.
 * Built facing +x; returns the eyes, which blink. */
export function den(b, eyes, m, world, trim) {
  const [fur, dark, pale] = (PAWS[world] || [0xd6371f, 0x4a0f0a, 0xf6dcae]).map((c) => c);
  const crab = world === 'sea';
  const wall = crab ? 0xd6452c : fur;
  // the body: boards all round, a floor, a roof of two halves
  for (const s of [-1, 1])
    b.add('beam', beamUv(put(box(1.75, 2.0, 0.12, 0.02), -0.95, 0.65, s * 1.12), 'x', s), m);
  b.add('beam', beamUv(put(box(0.12, 2.5, 2.3, 0.02), -1.8, 0.85, 0), 'z', 1), m);
  b.add('beam', beamUv(put(box(1.9, 0.14, 2.36, 0.02), -0.95, -0.4, 0), 'x', 2), m);
  for (const s of [-1, 1]) {
    b.add(
      'paint',
      tint(paintUv(put(box(2.05, 0.1, 1.5, 0.02), -0.98, 2.12, s * 0.66, s * 0.5, 0, 0)), trim[0]),
      m,
    );
    for (let i = 0; i < 3; i++)
      b.add(
        'paint',
        tint(
          paintUv(
            put(box(2.09, 0.05, 0.09, 0.02), -0.98, 2.42 - i * 0.24, s * (0.28 + i * 0.44), s * 0.5, 0, 0),
          ),
          C(trim[0]).multiplyScalar(0.72),
        ),
        m,
      );
    b.add('beam', beamUv(put(box(1.2, 0.2, 0.2, 0.03), 0.42, -0.55, s * 0.98), 'x'), m);
    b.add('beam', beamUv(put(box(1.35, 0.14, 0.14, 0.03), 0.05, -0.95, s * 0.98, 0, 0, 0.6), 'x'), m);
  }
  b.add('paint', tint(paintUv(put(box(2.12, 0.12, 0.2, 0.04), -0.98, 2.47, 0)), trim[1]), m);
  // the dark inside
  b.add('dark', put(box(0.04, 1.7, 2.1, 0.01), -1.7, 0.6, 0), m);
  // the face: one board cut to shape
  const f = new THREE.Shape();
  if (crab) {
    f.moveTo(-1.34, 1.42);
    f.bezierCurveTo(-1.62, 2.3, -0.9, 2.78, 0, 2.78);
    f.bezierCurveTo(0.9, 2.78, 1.62, 2.3, 1.34, 1.42);
  } else {
    f.moveTo(-1.24, 1.42);
    f.quadraticCurveTo(-1.46, 1.9, -1.32, 2.5);
    f.lineTo(-1.27, 3.32);
    f.quadraticCurveTo(-0.86, 3.12, -0.6, 2.8);
    f.quadraticCurveTo(0, 2.9, 0.6, 2.8);
    f.quadraticCurveTo(0.86, 3.12, 1.27, 3.32);
    f.lineTo(1.32, 2.5);
    f.quadraticCurveTo(1.46, 1.9, 1.24, 1.42);
  }
  f.closePath();
  const board = new THREE.ExtrudeGeometry(f, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 2,
    curveSegments: 8,
  }).rotateY(Math.PI / 2);
  b.add('paint', tint(uvMetres(board, 'z', 0.4, 0.4), wall), m);
  for (const s of [-1, 1]) {
    // the posts of the mouth, in the same colour
    b.add('paint', tint(paintUv(put(box(0.2, 2.0, 0.34, 0.05), 0.05, 0.55, s * 1.1), 'z'), wall), m);
    if (!crab) {
      const ear = new THREE.Shape();
      ear.moveTo(s * 1.18, 3.12);
      ear.lineTo(s * 0.8, 2.86);
      ear.lineTo(s * 1.2, 2.6);
      const g = new THREE.ExtrudeGeometry(ear, { depth: 0.03, bevelEnabled: false })
        .rotateY(Math.PI / 2)
        .translate(0.13, 0, 0);
      b.add('paint', tint(uvMetres(g, 'z', 0.4, 0.4), 0xe58a8a), m);
      // whiskers
      for (const k of [-1, 0, 1])
        b.add(
          'iron',
          put(
            new THREE.CylinderGeometry(0.012, 0.006, 0.8, 5).rotateX((s * Math.PI) / 2),
            0.2,
            1.7 + k * 0.05,
            s * 0.72,
            -s * k * 0.16,
            s * 0.2,
            0,
          ),
          m,
        );
      b.add(
        'paint',
        tint(
          put(new THREE.SphereGeometry(1, 14, 8), 0.14, 1.62, s * 0.17, 0, 0, 0, [0.07, 0.15, 0.24]),
          pale,
        ),
        m,
      );
    }
    for (let i = 0; i < 3; i++) {
      if (crab)
        b.add(
          'paint',
          tint(
            put(
              new THREE.SphereGeometry(1, 12, 8),
              0.13,
              1.72 + (i % 2) * 0.62,
              s * (1.0 - i * 0.24),
              0,
              0,
              0,
              [0.03, 0.09, 0.09],
            ),
            pale,
          ),
          m,
        );
      else
        b.add(
          'paint',
          tint(
            put(box(0.03, 0.07, 0.36, 0.01), 0.14, 2.0 + i * 0.19, s * 1.18, s * (0.35 - i * 0.2), 0, 0),
            dark,
          ),
          m,
        );
    }
  }
  if (!crab) {
    b.add(
      'shiny',
      tint(put(new THREE.SphereGeometry(1, 14, 10), 0.17, 1.8, 0, 0, 0, 0, [0.07, 0.085, 0.13]), 0xd8707a),
      m,
    );
    for (const z of [-0.2, 0, 0.2])
      b.add('paint', tint(put(box(0.03, 0.42 - Math.abs(z) * 0.6, 0.09, 0.01), 0.14, 2.66, z), dark), m);
  }
  // eyes: on the board, or up on stalks
  const out = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    const q = new Batch(b.mats);
    if (crab) {
      b.add(
        'shiny',
        tint(put(new THREE.CylinderGeometry(0.075, 0.11, 0.6, 12), 0.05, 2.9, s * 0.5, s * 0.14, 0, 0), wall),
        m,
      );
      q.add('shiny', tint(new THREE.SphereGeometry(0.2, 18, 14), 0xffffff));
      q.add('shiny', tint(put(new THREE.SphereGeometry(0.125, 14, 10), 0.105, 0, 0), 0x120c0a));
      q.add('shiny', tint(put(new THREE.SphereGeometry(0.03, 8, 6), 0.215, 0.06, 0.05), 0xffffff));
      g.position.set(0.05, 3.28, s * 0.55);
    } else {
      b.add(
        'dark',
        put(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 24).rotateZ(Math.PI / 2), 0.135, 2.22, s * 0.52),
        m,
      );
      q.add(
        'shiny',
        tint(
          put(new THREE.SphereGeometry(1, 20, 14), 0, 0, 0, 0, 0, 0, [0.09, 0.235, 0.235]),
          world === 'lava' ? 0xffa41c : world === 'snow' ? 0x8fd0e8 : 0xb8d23a,
        ),
      );
      q.add(
        'shiny',
        tint(put(new THREE.SphereGeometry(1, 14, 10), 0.062, 0, 0, 0, 0, 0, [0.045, 0.19, 0.06]), 0x0b0807),
      );
      q.add('shiny', tint(put(new THREE.SphereGeometry(0.03, 8, 6), 0.1, 0.09, 0.07), 0xffffff));
      g.position.set(0.15, 2.22, s * 0.52);
    }
    q.build(g, false);
    eyes.add(g);
    out.push(g);
  }
  return out;
}

/** Sorts the triangles from the tip backwards, so that an arm can be cut off anywhere inside its house. */
export function byLength(g) {
  const p = g.attributes.position,
    ix = g.index ? g.index.array : Uint32Array.from({ length: p.count }, (_, i) => i),
    n = ix.length / 3;
  const T = Array.from({ length: n }, (_, i) => [
    Math.min(p.getX(ix[i * 3]), p.getX(ix[i * 3 + 1]), p.getX(ix[i * 3 + 2])),
    i,
  ]).sort((a, b) => b[0] - a[0]);
  const out = new Uint32Array(ix.length);
  T.forEach(([, i], k) => out.set([ix[i * 3], ix[i * 3 + 1], ix[i * 3 + 2]], k * 3));
  g.setIndex(new THREE.BufferAttribute(out, 1));
  g.userData.back = Float32Array.from(T, (t) => t[0]);
  return g;
}
/** The same shape again with an end of its own. */
export function cuttable(src) {
  const g = new THREE.BufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index);
  g.boundingSphere = new THREE.Sphere(V(-3, 0, 0), 5);
  g.userData.cut = (x) => {
    const B = src.userData.back;
    let a = 0,
      b = B.length;
    while (a < b) {
      const k = (a + b) >> 1;
      if (B[k] >= x) a = k + 1;
      else b = k;
    }
    g.setDrawRange(0, a * 3);
  };
  return g;
}

/** A crab's arm reaching out along +x. Returns [arm, the pincer that moves]. */
let CRAB = null;
export function crabGeo() {
  if (CRAB) return CRAB;
  const top = C(0xd6371f),
    low = C(0xf6dcae),
    dark = C(0x4a0f0a);
  const col = (g) =>
    paint(g, (x, y, z, c) => {
      c.copy(top).lerp(low, ss(-0.16, -0.42, y) * 0.8);
      const s = Math.sin(x * 13) * Math.sin(z * 15 + 1) * Math.sin(y * 12);
      c.lerp(dark, ss(0.5, 0.8, s) * 0.5 * ss(-0.05, 0.1, y));
    });
  const arm = [],
    jaw = [];
  arm.push(
    limb(
      [
        ...Array.from({ length: 16 }, (_, i) => [-9 + i * 0.4, 0, 0, 0.36]),
        [-2.6, 0.02, 0, 0.36],
        [-2.3, 0.04, 0, 0.42],
        [-1.5, 0.04, 0, 0.3],
        [-1.25, 0.02, 0, 0.24],
      ],
      16,
    ),
  );
  arm.push(
    limb(
      [
        [-1.3, 0.02, 0, 0.2],
        [-1.0, 0.02, 0, 0.36],
        [-0.5, 0.02, -0.06, 0.5],
        [0, 0.02, -0.26, 0.45],
        [0.42, 0.02, -0.4, 0.3],
        [0.78, 0.02, -0.32, 0.18],
        [1.0, 0.02, -0.12, 0.03],
      ],
      18,
    ),
  );
  jaw.push(
    limb(
      [
        [-0.1, 0, 0, 0.22],
        [0.2, 0, 0.16, 0.24],
        [0.55, 0, 0.18, 0.18],
        [0.85, 0, 0.06, 0.1],
        [0.98, 0, -0.06, 0.02],
      ],
      14,
    ),
  );
  for (let i = 0; i < 6; i++)
    arm.push(
      put(
        new THREE.ConeGeometry(0.06, 0.18, 7),
        -2.2 + i * 0.32,
        0.38 - Math.abs(i - 2) * 0.02,
        i % 2 ? 0.1 : -0.12,
      ),
    );
  for (let i = 0; i < 4; i++) {
    arm.push(put(new THREE.SphereGeometry(0.07, 8, 6), 0.25 + i * 0.16, 0.02, -0.16 - i * 0.01));
    jaw.push(put(new THREE.SphereGeometry(0.055, 8, 6), 0.26 + i * 0.15, 0, -0.04 - i * 0.02));
  }
  const fin = (L) => {
    const g = byLength(mergeGeometries(L.map((x) => col(x.index ? x.toNonIndexed() : x))));
    g.userData.shared = true;
    return g;
  };
  return (CRAB = [fin(arm), fin(jaw)]);
}

// ---------------------------------------------------------------- spouts and gusts
const NOISE = /* glsl */ `
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }`;
let JET = null;
/** A column of water or fire: uK is how high it is right now. */
export function jetMesh(world) {
  if (!JET) JET = new THREE.CylinderGeometry(0.62, 0.42, 1, 22, 14, true).translate(0, 0.5, 0);
  JET.userData.shared = true;
  const fire = world === 'lava';
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vQ; varying float vF; uniform float uT, uK;
${NOISE}
void main() { vQ = vec2(uv.x, position.y);
  vec3 p = position;
  float w = nn(vec2(uv.x * 7.0, p.y * 3.0 - uT * 5.0)) - 0.5;
  p.xz *= 1.0 + w * 0.5 * p.y + ${fire ? '0.25 * sin(p.y * 3.1416)' : 'smoothstep(0.72, 1.0, p.y) * 0.9'};
  p.y *= 3.5 * uK;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec3 n = normalize(normalMatrix * vec3(normal.x, 0.0, normal.z));
  vF = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vQ; varying float vF; uniform float uT, uK;
${NOISE}
void main() {
  float y = vQ.y * 3.5 * uK;
  float a = nn(vec2(vQ.x * 9.0, y * 2.2 - uT * 9.0)) * 0.6 + nn(vec2(vQ.x * 21.0, y * 5.0 - uT * 13.0)) * 0.4;
  float up = vQ.y;
  ${
    fire
      ? `float d = smoothstep(0.1 + up * 0.55, 0.75, a + 0.25 - up * 0.15) * smoothstep(0.0, 0.55, vF);
  d *= smoothstep(1.0, 0.45, up + (a - 0.5) * 0.7);
  vec3 c = mix(vec3(0.42, 0.02, 0.0), vec3(0.95, 0.2, 0.0), smoothstep(0.15, 0.55, d));
  c = mix(c, vec3(1.15, 0.52, 0.04), smoothstep(0.5, 0.95, d * (0.5 + 0.5 * vF) + (0.5 - up) * 0.35));
  c = mix(c, vec3(1.3, 1.0, 0.42), smoothstep(0.85, 1.25, d * vF + (0.5 - up) * 0.6));
  gl_FragColor = vec4(c, smoothstep(0.02, 0.35, d) * 0.96);`
      : `float d = smoothstep(0.18, 0.62, a + 0.16 - up * 0.12) * (0.35 + 0.65 * (1.0 - vF * 0.5));
  vec3 c = mix(vec3(0.25, 0.62, 0.78), vec3(1.0), smoothstep(0.35, 0.8, a + up * 0.2));
  gl_FragColor = vec4(c, d * 0.9 * smoothstep(1.0, 0.86, up));`
  }
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const g = new THREE.Mesh(JET, m);
  g.renderOrder = 4;
  g.frustumCulled = false;
  return g;
}

/** Streaks of snow or sand in a side wind. */
export function gustMesh(world, h, hi) {
  const n = hi ? 90 : 46;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 12),
    dat = new Float32Array(n * 16),
    ix = [];
  const rnd = rngFrom(h.id * 7 + 1);
  for (let i = 0; i < n; i++) {
    const a = rnd(),
      b = rnd(),
      c = rnd(),
      d = rnd();
    for (let k = 0; k < 4; k++) {
      pos.set([k & 1 ? 1 : -1, k & 2 ? 1 : -1, 0], (i * 4 + k) * 3);
      dat.set([a, b, c, d], (i * 4 + k) * 4);
    }
    const q = i * 4;
    ix.push(q, q + 1, q + 2, q + 2, q + 1, q + 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aD', new THREE.BufferAttribute(dat, 4));
  g.setIndex(ix);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 },
      uK: { value: 0 },
      uC: {
        value: C({ snow: 0xffffff, desert: 0xf0b878, lava: 0xb0a49c, sea: 0xffffff }[world] || 0xffffff),
      },
      uS: { value: new THREE.Vector3(h.hw + 1.5, h.hd, h.dir) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aD; varying vec2 vQ; varying float vA; uniform float uT, uK; uniform vec3 uS;
void main() {
  float sp = 0.55 + aD.w * 0.5;
  float x = fract(aD.x + uT * sp) * 2.0 - 1.0;
  float len = 0.45 + aD.w * 0.8;
  vec3 p = vec3(-uS.z * (x * uS.x + position.x * len), 0.12 + aD.y * aD.y * 2.6 + sin(uT * 3.0 + aD.x * 20.0 + x * 4.0) * 0.12, (aD.z * 2.0 - 1.0) * uS.y);
  vQ = position.xy;
  vA = smoothstep(1.0, 0.8, abs(x)) * uK * (0.35 + 0.65 * aD.w);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  mv.y += position.y * (0.012 + 0.02 * aD.y);
  gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vQ; varying float vA; uniform vec3 uC;
void main() { float a = (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uC, a * 0.85);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const q = new THREE.Mesh(g, m);
  q.frustumCulled = false;
  q.renderOrder = 4;
  return q;
}
