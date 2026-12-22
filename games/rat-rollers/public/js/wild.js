// Puts the plants and rocks of each world where they would grow: palms on the beach, pines on the ledges, never in the
// way of the course or of the camera behind the rat.
import * as THREE from 'three';
import { plantGeo, plantMat, plants, paint, into } from './flora.js';
import { vn } from './land.js';
import { lerp, clamp, TAU } from './course.js';

const C = (h) => new THREE.Color(h);

/**
 * Looks for places for n plants. o: near, far (metres from the course), size [a, b], tall (metres at size 1), steep
 * (the steepest it grows on), over (metres above the water), upto, clump (0 anywhere .. 1 only in groves), sink
 */
function sow(land, n, o) {
  const out = [],
    f = {},
    at = {},
    s0 = {};
  const { rnd } = land;
  const seed = o.seed || 1;
  for (let k = 0; k < n * 5 && out.length < n; k++) {
    const p = land.spot(o.near, o.far, s0);
    if (!p) continue;
    if (o.clump && vn(p.x * 0.03 + seed * 9, p.z * 0.03) < 0.5 * o.clump) continue;
    if (land.keep && land.keep.some((k) => (k.x - p.x) ** 2 + (k.z - p.z) ** 2 < k.r * k.r)) continue;
    land.feel(p.x, p.z, f);
    if (f.steep > (o.steep ?? 0.3)) continue;
    const over = f.h - (land.liquid > -1e8 ? land.liquid : land.low - 100);
    if (over < (o.over ?? 0.8) || over > (o.upto ?? 1e9)) continue;
    if (o.least !== undefined && f.h < land.low + o.least) continue;
    land.from(p.x, p.z, at);
    let s = lerp(o.size[0], o.size[1], rnd());
    // close to the course it has to stay under the decks
    if (at.d < (o.free ?? 15)) {
      const room = at.y - (o.gap ?? 3.4) - f.h;
      if (room < o.tall * o.size[0] * 0.7) continue;
      s = Math.min(s, room / o.tall);
    }
    const k2 = 0.78 + rnd() * 0.34;
    const tint = C(0xffffff).setScalar(k2 * lerp(0.4, 1, f.sun));
    if (o.warm) tint.multiply(C(0xffffff).lerp(C(o.warm), rnd()));
    out.push({
      x: p.x,
      y: f.h - (o.sink || 0) * s,
      z: p.z,
      s,
      d: at.d,
      sy: 0.9 + rnd() * 0.25,
      yaw: rnd() * TAU,
      tx: (rnd() - 0.5) * (o.tip || 0.08),
      tz: (rnd() - 0.5) * (o.tip || 0.08),
      tint,
    });
    if (o.shade) land.shade(p.x, p.z, o.shade);
  }
  return out;
}

/** One kind of plant, in a few shapes, in sectors so that the ones behind you are not drawn. */
function set(land, mat, kind, list, forms = 2, wide = 130) {
  const by = new Map();
  list.forEach((p, i) => {
    const fine = land.hi && p.d < (kind === 'tree' ? 75 : 95);
    const k = `${Math.floor(p.x / wide)},${Math.floor(p.z / wide)},${i % forms},${fine ? 1 : 0}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(p);
  });
  for (const [k, l] of by) {
    const [, , v, fine] = k.split(',').map(Number);
    const m = plants(land.root, plantGeo(kind, !!fine, v), mat, l);
    land.own.push({ dispose: () => m.dispose() });
  }
}

/** Vines and moss hanging down the rock towers. */
function hanging(land, mat, n) {
  const L = land.stacks || [];
  if (!L.length) return;
  const geos = ['vine', 'moss'].map((k) => {
    const g = new THREE.PlaneGeometry(1, 1, 1, 5).translate(0, -0.5, 0);
    const p = g.attributes.position,
      a = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      p.setZ(i, -0.02 + p.getY(i) * 0.02);
      a[i] = -p.getY(i) * 0.5;
    }
    into(g, k);
    paint(g, (x, y, z, c) => c.setScalar(1 + y * 0.35));
    g.setAttribute('aW', new THREE.BufferAttribute(a, 1));
    return g;
  });
  land.own.push(...geos);
  const lists = [[], []];
  const { rnd } = land;
  for (let i = 0; i < n; i++) {
    const q = L[Math.floor(rnd() * L.length)],
      a = rnd() * TAU,
      s = Math.sin(a),
      c = Math.cos(a);
    // walk outwards to where it starts to drop
    let r = q.r * 0.35,
      h0 = land.height(q.x + s * r, q.z + c * r);
    for (let k = 0; k < 40; k++) {
      const h = land.height(q.x + s * (r + 0.5), q.z + c * (r + 0.5));
      if (h0 - h > 0.95) break;
      h0 = h;
      r += 0.5;
    }
    const k = rnd() < 0.6 ? 0 : 1,
      len = k ? 2.5 + rnd() * 4 : 4 + rnd() * 9;
    // the rock gets wider further down: the vine leans out with it
    const out = [];
    let r1 = r;
    for (const f of [0.25, 0.5, 0.75, 1]) {
      while (r1 < r + 9 && land.height(q.x + s * r1, q.z + c * r1) > h0 - len * f) r1 += 0.25;
      out.push(r1 - r);
    }
    const lean = Math.min(out[3], len * 0.7);
    let off = 0.2;
    out.forEach((o, i) => (off = Math.max(off, o - (lean * (i + 1)) / 4 + 0.2)));
    if (off > 2.4) continue;
    lists[k].push({
      x: q.x + s * (r + off),
      y: h0 + 0.1,
      z: q.z + c * (r + off),
      yaw: a,
      sx: k ? 2.4 + rnd() * 3.4 : 1.1 + rnd() * 1.1,
      sy: Math.hypot(len, lean),
      sz: 1,
      tx: -Math.atan2(lean, len),
      tint: C(0xffffff).setScalar(0.75 + rnd() * 0.6),
    });
  }
  lists.forEach((l, k) => {
    const m = plants(land.root, geos[k], mat, l);
    if (m) land.own.push({ dispose: () => m.dispose() });
  });
}

export function grow(land, renderer) {
  const { hi, world } = land;
  const mat = plantMat(land.sky, renderer, hi);
  const N = (a, b) => (hi ? a : b);
  // the longer the course, the more there is to plant
  const k = clamp(land.course.len / 210, 0.8, 2.6);
  const n = (a, b) => Math.round(N(a, b) * k);
  if (world === 'jungle') {
    set(
      land,
      mat,
      'tree',
      sow(land, n(560, 190), {
        near: 0,
        far: 150,
        size: [0.75, 1.5],
        tall: 11.5,
        steep: 0.36,
        over: 0.6,
        free: 17,
        sink: 0.4,
        shade: 0.72,
        warm: 0xe9f0a0,
      }),
      3,
    );
    set(
      land,
      mat,
      'palm',
      sow(land, n(70, 26), {
        near: 0,
        far: 70,
        size: [0.8, 1.35],
        tall: 8,
        steep: 0.3,
        over: 0.4,
        free: 15,
        shade: 0.85,
      }),
      2,
    );
    set(
      land,
      mat,
      'bush',
      sow(land, n(220, 70), {
        near: 0,
        far: 90,
        size: [1.1, 2.6],
        tall: 1.7,
        steep: 0.45,
        over: 0.3,
        seed: 3,
      }),
      2,
    );
    set(
      land,
      mat,
      'bloom',
      sow(land, n(46, 16), {
        near: 0,
        far: 60,
        size: [0.9, 1.7],
        tall: 1.7,
        steep: 0.45,
        over: 0.4,
        seed: 5,
      }),
      1,
    );
    hanging(land, mat, N(170, 60));
  } else if (world === 'snow') {
    set(
      land,
      mat,
      'pine',
      sow(land, n(420, 150), {
        near: 3,
        far: 150,
        size: [0.55, 1.3],
        tall: 9.2,
        steep: 0.33,
        least: -15,
        over: -1e9,
        free: 10.5,
        gap: 2.6,
        clump: 0.8,
        shade: 0.72,
        tip: 0.05,
      }),
      2,
    );
    set(
      land,
      mat,
      'rock',
      sow(land, n(90, 34), {
        near: 2,
        far: 60,
        size: [0.4, 2.2],
        tall: 1,
        steep: 0.6,
        over: -1e9,
        least: -18,
        sink: 0.4,
        tip: 0.9,
        warm: 0xaab4c8,
      }).map((p) => (p.tint.multiplyScalar(0.62), p)),
      2,
    );
  } else if (world === 'sea') {
    set(
      land,
      mat,
      'palm',
      sow(land, n(190, 70), {
        near: 12,
        far: 190,
        size: [0.8, 1.45],
        tall: 8,
        steep: 0.3,
        over: 0.9,
        upto: 9,
        free: 17,
        shade: 0.7,
        tip: 0.2,
      }),
      3,
    );
    set(
      land,
      mat,
      'tree',
      sow(land, n(170, 55), {
        near: 24,
        far: 190,
        size: [0.45, 0.85],
        tall: 11,
        steep: 0.4,
        over: 4.5,
        shade: 0.72,
        warm: 0xe9f0a0,
      }),
      2,
    );
    set(
      land,
      mat,
      'bush',
      sow(land, n(170, 55), {
        near: 14,
        far: 150,
        size: [0.8, 2],
        tall: 1.6,
        steep: 0.5,
        over: 1.9,
        seed: 3,
      }),
      2,
    );
    set(
      land,
      mat,
      'bloom',
      sow(land, n(30, 12), { near: 14, far: 90, size: [0.8, 1.4], tall: 1.6, steep: 0.4, over: 1.8 }),
      1,
    );
    set(
      land,
      mat,
      'rock',
      sow(land, n(70, 28), {
        near: 13,
        far: 130,
        size: [0.5, 2.6],
        tall: 1,
        steep: 0.7,
        over: -0.7,
        upto: 2.5,
        sink: 0.35,
        tip: 0.9,
        warm: 0xd8c8a4,
      }),
      2,
    );
    hanging(land, mat, N(110, 40));
  } else if (world === 'desert') {
    set(
      land,
      mat,
      'cactus',
      sow(land, n(52, 24), {
        near: 0,
        far: 120,
        size: [0.7, 1.7],
        tall: 4.8,
        steep: 0.16,
        over: -1e9,
        shade: 0.75,
        tip: 0.1,
        clump: 0.6,
        seed: 4,
      }).map((p) => (p.tint.multiply(C(0xe6d8b8)), p)),
      3,
    );
    set(
      land,
      mat,
      'tuft',
      sow(land, n(230, 80), {
        near: 0,
        far: 70,
        size: [0.8, 2],
        tall: 0.9,
        steep: 0.28,
        over: -1e9,
        clump: 0.7,
      }),
      2,
    );
    set(
      land,
      mat,
      'rock',
      sow(land, n(150, 60), {
        near: 0,
        far: 90,
        size: [0.35, 2.4],
        tall: 1,
        steep: 0.5,
        over: -1e9,
        sink: 0.35,
        tip: 0.9,
        warm: 0xe8955c,
        shade: 0.85,
      }).map((p) => (p.tint.multiply(C(0xf0a070)), p)),
      2,
    );
  } else if (world === 'lava') {
    set(
      land,
      mat,
      'dead',
      sow(land, n(80, 34), {
        near: 6,
        far: 120,
        size: [0.7, 1.5],
        tall: 8,
        steep: 0.4,
        over: 1,
        free: 14,
        tip: 0.25,
      }),
      3,
    );
    set(
      land,
      mat,
      'rock',
      sow(land, n(150, 60), {
        near: 3,
        far: 100,
        size: [0.4, 2.6],
        tall: 1,
        steep: 0.6,
        over: -0.3,
        sink: 0.35,
        tip: 0.9,
      }).map((p) => (p.tint.multiplyScalar(0.2), p)),
      2,
    );
  }
  // what stands there darkens the ground
  land.A.aL.needsUpdate = true;
}
