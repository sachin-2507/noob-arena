// The land the race is run over: turf, the dirt track with a thousand hoofprints in it, the mud, the stream and its
// pond, grass and flowers that stand up round the camera and lie down where a horse goes, and hills with mountains
// behind them. Heights all come from course.js, so what you see is what you ride on.
import { TRACK_W } from './course.js';
import { field as fieldAt } from './hills.js';
import { C as RULES } from './sim.js';

const { LOW, C, mat, U } = REAL;
const PI = Math.PI;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/* ---------------- surfaces of our own ---------------- */
const { cloud, grain, streak, blob, at } = REAL.noise;
const S = 512;
/** A height picture that joins up at its edges: paint(g, random, put(x, y, reach, draw)). */
function relief(seed, base, paint) {
  let d = null;
  return () => {
    if (d) return d;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    paint(g, REAL.rng(seed), (x, y, R, f) => {
      for (const dx of x < R ? [0, S] : x > S - R ? [0, -S] : [0])
        for (const dy of y < R ? [0, S] : y > S - R ? [0, -S] : [0]) {
          g.save();
          g.translate(x + dx, y + dy);
          f();
          g.restore();
        }
    });
    const p = g.getImageData(0, 0, S, S).data;
    return (d = Float32Array.from({ length: S * S }, (_, i) => p[i * 4] / 255));
  };
}
/** Hoofprints: a crescent cut deep by the wall of the hoof, the ridge it threw up behind, clods kicked out. */
const prints = relief(41, '#808080', (g, r, put) => {
  // churned earth first: soft hollows and heaps lying every way
  for (let i = 0; i < 900; i++) {
    const [w, h, v] = [4 + r() * 16, 3 + r() * 8, r() < 0.52 ? 40 + r() * 50 : 165 + r() * 60];
    put(r() * S, r() * S, 24, () => {
      g.rotate(r() * 3.14);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, w);
      q.addColorStop(0, `rgba(${v},${v},${v},0.34)`);
      q.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.scale(1, h / w);
      g.fillStyle = q;
      g.fillRect(-w, -w, w * 2, w * 2);
    });
  }
  const hoof = (deep) => {
    // they all run the way of the race (down the picture), give or take
    g.rotate(PI + (r() - 0.5) * 0.8);
    const k = 0.72 + r() * 0.34;
    g.scale(k * (0.86 + r() * 0.2), k);
    // the floor of the print, dug deepest at the toe
    const q = g.createLinearGradient(0, -14, 0, 13);
    q.addColorStop(0, `rgba(30,30,30,${0.85 * deep})`);
    q.addColorStop(0.45, `rgba(74,74,74,${0.6 * deep})`);
    q.addColorStop(1, 'rgba(120,120,120,0)');
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(-9, 11);
    g.bezierCurveTo(-13, 2, -11, -13, 0, -13.5);
    g.bezierCurveTo(11, -13, 13, 2, 9, 11);
    g.quadraticCurveTo(0, 5, -9, 11);
    g.fill();
    // earth thrown back behind the heel
    for (let i = 0; i < 5; i++) {
      const v = 175 + r() * 70;
      g.fillStyle = `rgba(${v},${v},${v},${(0.3 + r() * 0.4) * deep})`;
      g.beginPath();
      g.ellipse((r() - 0.5) * 20, 14 + r() * 9, 2 + r() * 4, 1.6 + r() * 2.6, r() * 3, 0, 7);
      g.fill();
    }
  };
  for (let i = 0; i < 330; i++) put(r() * S, r() * S, 32, () => hoof(0.18 + r() ** 2 * 0.5));
  for (let i = 0; i < 46; i++) put(r() * S, r() * S, 32, () => hoof(0.75 + r() * 0.25));
  // clods
  for (let i = 0; i < 520; i++) {
    const [R, v] = [0.8 + r() ** 3 * 5, 170 + r() * 80];
    put(r() * S, r() * S, 8, () => {
      g.fillStyle = 'rgba(30,30,30,0.4)';
      g.beginPath();
      g.ellipse(R * 0.4, R * 0.5, R * 1.1, R * 0.8, 0, 0, 7);
      g.fill();
      g.fillStyle = `rgba(${v},${v},${v},0.8)`;
      g.beginPath();
      g.ellipse(0, 0, R, R * 0.75, r() * 3, 0, 7);
      g.fill();
    });
  }
});
const stalks = relief(52, '#606060', (g, r, put) => {
  g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const v = Math.round(70 + 170 * (i / 5200) * (0.4 + r() * 0.6));
    const l = 26 + r() * 62;
    const a = (r() - 0.5) * (r() < 0.2 ? 2.4 : 0.5);
    const w = 1.1 + r() * 2;
    put(r() * S, r() * S, 70, () => {
      g.rotate(a);
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(-l / 2, 0);
      g.quadraticCurveTo(0, (r() - 0.5) * 7, l / 2, 0);
      g.stroke();
    });
  }
});
const twigs = relief(63, '#141414', (g, r, put) => {
  g.lineCap = 'round';
  for (let i = 0; i < 4200; i++) {
    const v = Math.round(38 + 190 * (i / 4200) * (0.3 + r() * 0.7));
    const l = 60 + r() * 120;
    const a = (r() - 0.5) * 0.42;
    const w = 0.9 + r() * 1.9;
    put(r() * S, r() * S, 120, () => {
      g.rotate(a);
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(0, -l / 2);
      g.quadraticCurveTo((r() - 0.5) * 12, 0, 0, l / 2);
      g.stroke();
    });
  }
});
const lawn = relief(74, '#1c1c1c', (g, r, put) => {
  g.lineCap = 'round';
  const n = 9500;
  for (let i = 0; i < n; i++) {
    const v = Math.round(48 + 180 * (i / n) * (0.45 + r() * 0.55));
    const l = 8 + r() * 15;
    const a = r() * 6.283;
    const w = 0.9 + r() * 1.3;
    put(r() * S, r() * S, 26, () => {
      g.rotate(a);
      g.strokeStyle = `rgb(${v},${v},${v})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(l / 2, (r() - 0.5) * 8, l, 0);
      g.stroke();
    });
  }
});
const rgb = (o, r, g, b, v = 1) => {
  o.r = (r / 255) * v;
  o.g = (g / 255) * v;
  o.b = (b / 255) * v;
};
Object.assign(REAL.RECIPES, {
  track: {
    tile: 3.1,
    rough: 0.96,
    bump: 2.6,
    px(o, x, y) {
      const n = at(cloud(), x, y) * 0.55 + at(blob(), x, y) * 0.45;
      const g = at(grain(), x, y);
      const p = at(prints(), x, y);
      // the harrow's teeth, half worn away
      const rake = 0.5 + 0.5 * Math.sin(x * 0.3927 + at(blob(), x, y >> 2) * 3);
      const v = 0.5 + n * 0.42 + (g - 0.5) * 0.34 + (p - 0.5) * 0.8 + (rake - 0.5) * 0.06;
      const clod = smooth(0.7, 0.86, at(blob(), x + 77, y + 31) * 0.6 + g * 0.4);
      rgb(o, 144, 117, 90, v + clod * 0.1);
      o.h = p * 0.72 + n * 0.16 + g * 0.1 + clod * 0.12 + rake * 0.04;
    },
  },
  turf: {
    tile: 1.5,
    rough: 0.96,
    bump: 1.7,
    px(o, x, y) {
      const l = at(lawn(), x, y);
      const n = at(cloud(), x + 200, y + 77);
      const dry = clamp(smooth(0.55, 0.8, n) + (at(blob(), x, y) - 0.5) * 0.4);
      rgb(
        o,
        mix(84, 128, dry),
        mix(112, 124, dry),
        mix(47, 66, dry),
        0.3 + l * 1.0 + (at(grain(), x, y) - 0.5) * 0.12,
      );
      o.h = l;
    },
  },
  straw: {
    tile: 0.9,
    rough: 0.92,
    bump: 2.4,
    px(o, x, y) {
      const l = at(stalks(), x, y);
      const n = at(cloud(), x, y);
      rgb(o, mix(186, 206, n), mix(158, 176, n), mix(106, 122, n), 0.16 + l * 0.98);
      o.h = l;
    },
  },
  birch: {
    tile: 1.1,
    rough: 0.92,
    bump: 2.6,
    px(o, x, y) {
      const l = at(twigs(), x, y);
      const n = at(cloud(), x, y);
      rgb(o, mix(118, 142, n), mix(84, 98, n), mix(62, 66, n), 0.1 + l * 1.05);
      o.h = l;
    },
  },
  // round river stones and gravel
  gravel: {
    tile: 1.8,
    rough: 0.8,
    bump: 2.2,
    px(o, x, y) {
      const a = REAL.RECIPES.dirt;
      a.px(o, (x * 2) % S, (y * 2) % S);
      const n = at(streak(), y, x);
      o.r = o.r * 0.9 + n * 0.05;
      o.g = o.g * 0.93 + n * 0.05;
      o.b = o.b * 1.0 + n * 0.05;
    },
  },
});

/** A sheet that thins out raggedly, not along a drawn line (its vertex alpha says how thick it lies). */
function ragged(m, wild = 0.8) {
  if (m.userData.ragged) return m;
  m.userData.ragged = true;
  const [before, key] = [m.onBeforeCompile, m.customProgramCacheKey];
  m.onBeforeCompile = function (sh, r) {
    before.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
{
  float e = rlNoise( vRlT.xz * 1.9 ) * 0.5 + rlNoise( vRlT.xz * 7.3 ) * 0.32 + rlNoise( vRlT.xz * 23.0 ) * 0.18;
  diffuseColor.a = smoothstep( 0.32, 0.66, vColor.a + ( e - 0.5 ) * ${wild.toFixed(2)} * step( vColor.a, 0.985 ) );
}`,
    );
  };
  m.customProgramCacheKey = function () {
    return `ragged${wild}${key.call(this)}`;
  };
  m.depthWrite = false;
  m.polygonOffset = true;
  return m;
}
const geoOf = ({ pos, nor, col, uv, idx }, n = 3) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Float32Array((pos.length / 3) * 2), 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, n));
  g.setIndex(
    pos.length / 3 > 65535
      ? new THREE.Uint32BufferAttribute(idx, 1)
      : new THREE.Uint16BufferAttribute(idx, 1),
  );
  if (!nor) g.computeVertexNormals();
  return g;
};

/** Where the horses are: grass and marker posts bend away from them. x, z, how strongly. */
export const HOOVES = { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) };
export const PUSH = `
uniform vec3 uHoof[ 8 ];
vec3 pushed( vec2 p, float reach ) {
  vec2 o = vec2( 0.0 ); float k = 0.0;
  for ( int i = 0; i < 8; i ++ ) {
    if ( uHoof[ i ].z <= 0.0 ) continue;
    vec2 d = p - uHoof[ i ].xy; float l = length( d );
    float w = smoothstep( reach, 0.0, l ) * uHoof[ i ].z;
    o += ( d / max( l, 0.05 ) ) * w; k = max( k, w );
  }
  return vec3( o, k );
}`;

/**
 * Everything underfoot. shade(x, z) 0..1: how deep in the shade of trees the ground there is; tidy(x, z) 0..1: how
 * closely it is mown (round the stand).
 */
export function buildLand(scene, c, { shade = () => 0, tidy = () => 0, keep }) {
  const G = c.grid;
  const n = G.nx * G.nz;
  const half = TRACK_W / 2;
  const rnd = REAL.rng(31);

  /* ---------------- what lies where ---------------- */
  const far = new Float32Array(n); // from the middle of the track
  const wet = new Float32Array(n); // from the middle of the stream
  const tone = new Float32Array(n * 3);
  const tall = new Float32Array(n);
  const k0 = new THREE.Color();
  const [green, lush, dry, dark, bare] = ['#ffffff', '#d3ecbb', '#f1dfa6', '#5d6a4d', '#b39a74'].map((h) =>
    C(h),
  );
  const [hayC, soilC] = [C('#fff0b4', 1.45), C('#e2b98f', 1.1)];
  for (let iz = 0; iz < G.nz; iz++)
    for (let ix = 0; ix < G.nx; ix++) {
      const k = iz * G.nx + ix;
      const x = G.x0 + ix * G.cell;
      const z = G.z0 + iz * G.cell;
      const near = c.nearestSample(x, z, 3);
      const d = (far[k] = near ? near.dist : 99);
      const w = (wet[k] = c.distToStream(x, z).d);
      const n1 = Math.sin(x * 0.043 + Math.sin(z * 0.031) * 2) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.17 - z * 0.13) * Math.sin(x * 0.07 + z * 0.19) * 0.5 + 0.5;
      const sh = shade(x, z);
      const t = tidy(x, z);
      k0.copy(green)
        .lerp(lush, clamp(n1 * 0.8 + smooth(18, 7, w) * 0.6))
        .lerp(dry, clamp(n2 * 0.5 + smooth(6, 24, G.h[k]) * 0.35 - smooth(20, 8, w) * 0.5 - t * 0.4))
        .lerp(dark, sh * 0.85)
        .lerp(bare, smooth(half + 4, half + 0.5, d) * 0.5);
      // mown in stripes along the course, inside the rails
      if (near && d < RULES.fence + 1 && d > half) {
        const s = Math.floor((d - half) / 2.8) % 2;
        k0.multiplyScalar(s ? 0.9 : 1.08);
      } // beyond the rails the fields are as they are further off: hay, pasture, a ploughed one
      const f = fieldAt(x, z);
      const past = smooth(RULES.fence + 1, RULES.fence + 9, d) * (1 - t);
      if (past > 0) {
        const hay = f.id >= 0.58 && f.id < 0.8 ? 1 : f.id >= 0.9 ? 0.45 : 0;
        const soil = f.id >= 0.8 && f.id < 0.9 ? 1 : 0;
        k0.lerp(hayC, hay * past * 0.85);
        k0.lerp(soilC, soil * past * 0.8);
        if (f.id >= 0.36 && f.id < 0.58) k0.multiplyScalar(1 - 0.22 * past);
      }
      tone[k * 3] = k0.r;
      tone[k * 3 + 1] = k0.g;
      tone[k * 3 + 2] = k0.b;
      const lawnH = mix(0.36, 0.2, t);
      tall[k] =
        smooth(half + 0.6, half + 2.6, d) *
        smooth(3.4, 6, w) *
        mix(lawnH, mix(0.95, 0.24, t), smooth(RULES.fence, RULES.fence + 3, d)) *
        (1 - sh * 0.55) *
        (past > 0 && f.id >= 0.58 && f.id < 0.9 ? 1 - 0.6 * past : 1);
    }

  /* ---------------- the ground itself ---------------- */
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const H = (ix, iz) => G.h[clamp(iz, 0, G.nz - 1) * G.nx + clamp(ix, 0, G.nx - 1)];
  for (let iz = 0; iz < G.nz; iz++)
    for (let ix = 0; ix < G.nx; ix++) {
      const k = (iz * G.nx + ix) * 3;
      pos[k] = G.x0 + ix * G.cell;
      pos[k + 1] = H(ix, iz);
      pos[k + 2] = G.z0 + iz * G.cell;
      const a = (H(ix - 1, iz) - H(ix + 1, iz)) / (2 * G.cell);
      const b = (H(ix, iz - 1) - H(ix, iz + 1)) / (2 * G.cell);
      const l = 1 / Math.hypot(a, b, 1);
      nor[k] = a * l;
      nor[k + 1] = l;
      nor[k + 2] = b * l;
    }
  // full detail near the track; away from it the ground is drawn in big blocks of B x B cells. Where a detailed
  // block meets a big one, the in-between points on their shared edge are put on the big block's straight edge,
  // so no cracks open between them.
  const idx = [];
  const B = LOW ? 4 : 2;
  const bx = Math.floor((G.nx - 1) / B);
  const bz = Math.floor((G.nz - 1) / B);
  const fine = new Uint8Array(bx * bz);
  for (let j = 0; j < bz; j++)
    for (let i = 0; i < bx; i++) {
      let near = false;
      const h = (u, v) => G.h[(j * B + v) * G.nx + i * B + u];
      const [h00, h10, h01, h11] = [h(0, 0), h(B, 0), h(0, B), h(B, B)];
      for (let v = 0; v <= B && !near; v++)
        for (let u = 0; u <= B && !near; u++) {
          const k = (j * B + v) * G.nx + i * B + u;
          const [fu, fv] = [u / B, v / B];
          const plane =
            fu + fv <= 1
              ? h00 + (h10 - h00) * fu + (h01 - h00) * fv
              : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
          near = far[k] < 45 || wet[k] < 14 || Math.abs(plane - h(u, v)) > 0.15;
        }
      fine[j * bx + i] = near ? 1 : 0;
    }
  const isFine = (i, j) => i < 0 || j < 0 || i >= bx || j >= bz || fine[j * bx + i] === 1;
  const vtx = (ix, iz) => iz * G.nx + ix;
  const flatten = (a, b, m, stride) => {
    for (let k = 1; k < m; k++)
      pos[(a + k * stride) * 3 + 1] = pos[a * 3 + 1] + ((pos[b * 3 + 1] - pos[a * 3 + 1]) * k) / m;
  };
  const cells = []; // the small cells, for sheets laid over the ground
  for (let j = 0; j < bz; j++)
    for (let i = 0; i < bx; i++) {
      const [x0, z0] = [i * B, j * B];
      if (fine[j * bx + i]) {
        for (let v = 0; v < B; v++)
          for (let u = 0; u < B; u++) {
            const a = vtx(x0 + u, z0 + v);
            const [b, d, e] = [a + 1, a + G.nx, a + G.nx + 1];
            idx.push(a, d, b, b, d, e);
            cells.push(a);
          }
        if (!isFine(i - 1, j)) flatten(vtx(x0, z0), vtx(x0, z0 + B), B, G.nx);
        if (!isFine(i + 1, j)) flatten(vtx(x0 + B, z0), vtx(x0 + B, z0 + B), B, G.nx);
        if (!isFine(i, j - 1)) flatten(vtx(x0, z0), vtx(x0 + B, z0), B, 1);
        if (!isFine(i, j + 1)) flatten(vtx(x0, z0 + B), vtx(x0 + B, z0 + B), B, 1);
      } else {
        const [a, b, d, e] = [vtx(x0, z0), vtx(x0 + B, z0), vtx(x0, z0 + B), vtx(x0 + B, z0 + B)];
        idx.push(a, d, b, b, d, e);
      }
    }
  const land = new THREE.Mesh(
    geoOf({ pos, nor, col: tone, idx }),
    mat('turf', { vc: true, macro: 0.3, matte: true }),
  );
  land.receiveShadow = true;
  keep(land.geometry);
  scene.add(land);

  /** A sheet of something else over the ground, thickness a(k) at grid point k. */
  const sheet = (m, a, color = '#ffffff', up = 0.012) => {
    const id = new Map();
    const o = { pos: [], nor: [], col: [], idx: [] };
    const q = C(color);
    const at2 = (k) => {
      if (!id.has(k)) {
        id.set(k, o.pos.length / 3);
        o.pos.push(pos[k * 3], pos[k * 3 + 1] + up, pos[k * 3 + 2]);
        o.nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]);
        o.col.push(q.r, q.g, q.b, a(k));
      }
      return id.get(k);
    };
    for (const k of cells) {
      const [b, d, e] = [k + 1, k + G.nx, k + G.nx + 1];
      if (a(k) + a(b) + a(d) + a(e) <= 0.02) continue;
      o.idx.push(at2(k), at2(d), at2(b), at2(b), at2(d), at2(e));
    }
    const g = geoOf(o, 4);
    keep(g);
    const s = new THREE.Mesh(g, m);
    s.receiveShadow = true;
    scene.add(s);
    return s;
  };
  // the bed and banks of the stream: gravel under the water, trodden earth above it
  const bed = ragged(
    mat('gravel', { vc: true, matte: true, transparent: true, opacity: 1, macro: 0.3 }),
    0.7,
  );
  bed.polygonOffsetFactor = -1;
  bed.polygonOffsetUnits = -2;
  sheet(bed, (k) => smooth(7.4, 4.6, wet[k]) * smooth(half - 1, half + 1.5, far[k]), '#b3a994').renderOrder =
    -8;
  // leaf litter under the trees
  const litter = ragged(
    mat('forest', { vc: true, matte: true, transparent: true, opacity: 1, macro: 0.35, tile: 3 }),
    0.9,
  );
  litter.polygonOffsetFactor = -1;
  litter.polygonOffsetUnits = -2;
  sheet(
    litter,
    (k) =>
      smooth(0.25, 0.8, shade(pos[k * 3], pos[k * 3 + 2])) * smooth(RULES.fence, RULES.fence + 6, far[k]),
    '#c9b996',
    0.008,
  ).renderOrder = -9;

  /* ---------------- the track: a ribbon that hugs the ground ---------------- */
  const ribbon = (m, s0, s1, reach, K, up, color, alpha, order) => {
    const o = { pos: [], nor: [], col: [], uv: [], idx: [] };
    const q = new THREE.Color();
    const N = Math.round((s1 - s0) / c.ds);
    const i0 = Math.round(s0 / c.ds);
    const T = REAL.RECIPES.track.tile;
    // a whole number of pictures round the lap, so the last one meets the first
    const lap = Math.max(1, Math.round(c.L / T));
    for (let i = 0; i <= N; i++) {
      const ii = (((i + i0) % c.N) + c.N) % c.N;
      for (let k = 0; k <= K; k++) {
        const d = -reach + (2 * reach * k) / K;
        const x = c.px[ii] + c.nx[ii] * d;
        const z = c.pz[ii] + c.nz[ii] * d;
        const y = c.ground(x, z);
        o.pos.push(x, y + up, z);
        const e = 1.2;
        const a = (c.ground(x - e, z) - c.ground(x + e, z)) / (2 * e);
        const b = (c.ground(x, z - e) - c.ground(x, z + e)) / (2 * e);
        const l = 1 / Math.hypot(a, b, 1);
        o.nor.push(a * l, l, b * l);
        o.uv.push(d / T, ((i + i0) / c.N) * lap);
        color(q, ii * c.ds, d);
        o.col.push(q.r, q.g, q.b, alpha((i + i0) * c.ds, d));
      }
    }
    for (let i = 0; i < N; i++)
      for (let k = 0; k < K; k++) {
        const a = i * (K + 1) + k;
        o.idx.push(a, a + K + 1, a + 1, a + 1, a + K + 1, a + K + 2);
      }
    const g = geoOf(o, 4);
    keep(g);
    const r = new THREE.Mesh(g, m);
    r.receiveShadow = true;
    r.renderOrder = order;
    scene.add(r);
    return r;
  };
  /** The same picture laid twice, once turned over and larger, in drifting patches: no pattern shows down the straight. */
  const untile = (m) => {
    const was = m.onBeforeCompile;
    const key = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      was.call(m, sh, r);
      const chunk = THREE.ShaderChunk;
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `vec2 lwUv = vec2( - vUv.x, vUv.y ) * 0.71 + 0.37;
float lwMix = smoothstep( 0.38, 0.62, texture2D( map, vUv * 0.083 + 0.21 ).r * 0.9 + texture2D( map, vUv.yx * 0.031 ).g * 0.9 - 0.32 );
vec4 sampledDiffuseColor = mix( texture2D( map, vUv ), texture2D( map, lwUv ), lwMix );
diffuseColor *= sampledDiffuseColor;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          chunk.normal_fragment_maps.replace(
            'texture2D( normalMap, vUv ).xyz * 2.0 - 1.0',
            'mix( texture2D( normalMap, vUv ).xyz * 2.0 - 1.0, ( texture2D( normalMap, lwUv ).xyz * 2.0 - 1.0 ) * vec3( - 1.0, 1.0, 1.0 ), lwMix )',
          ),
        );
    };
    m.customProgramCacheKey = () => key.call(m) + 'untile';
    return m;
  };
  const dirt = ragged(
    mat('track', { vc: true, matte: true, local: true, transparent: true, opacity: 1, macro: 0.2 }),
    0.85,
  );
  untile(dirt);
  dirt.polygonOffsetFactor = -2;
  dirt.polygonOffsetUnits = -4;
  const sand = C('#ffffff');
  const churned = C('#c9b8a4');
  ribbon(
    dirt,
    0,
    c.L,
    half + 2.4,
    LOW ? 10 : 18,
    0.04,
    (q, s, d) => {
      // dark and churned where they all ride, paler and drier to the sides, damp by the stream
      const line = 0.5 + 0.5 * Math.sin(s * 0.021 + 1.3) * 0.6;
      const w = Math.exp(-(((d - (line - 0.5) * 8) / 4.2) ** 2));
      q.copy(sand).lerp(churned, w * 0.75);
      const off = Math.abs(((s - c.water.s + c.L * 1.5) % c.L) - c.L / 2);
      if (off < 30) {
        // soaked where it goes under and a hand's breadth above, where they come out dripping
        const i = c.index(s);
        const up = c.ground(c.px[i] + c.nx[i] * d, c.pz[i] + c.nz[i] * d) - c.water.y;
        q.multiplyScalar(1 - 0.52 * smooth(0.34, 0.06, up) - 0.12 * smooth(26, 10, off));
      }
    },
    (s, d) => smooth(half + 2.4, half - 0.6, Math.abs(d)),
    -6,
  );
  // the mud: the same earth soaked, with water standing in the holes
  const mud = ragged(
    mat('track', {
      vc: true,
      matte: true,
      local: true,
      transparent: true,
      opacity: 1,
      macro: 0.25,
      wet: 0.95,
      puddles: 0.8,
      nrm: 1.5,
      color: '#7b6350',
    }),
    0.8,
  );
  mud.polygonOffsetFactor = -3;
  mud.polygonOffsetUnits = -6;
  ribbon(
    mud,
    c.mud.a - 5,
    c.mud.b + 5,
    half + 1.6,
    LOW ? 8 : 16,
    0.05,
    (q) => q.setRGB(1, 1, 1),
    (s, d) =>
      smooth(c.mud.a - 5, c.mud.a + 2, s) *
      smooth(c.mud.b + 5, c.mud.b - 2, s) *
      smooth(half + 1.4, half - 1.2, Math.abs(d)),
    -5,
  );

  /* ---------------- water ---------------- */
  const river = REAL.water({ color: '#33453f', waves: 0.34, rough: 0.05, env: 1.25 });
  river.vertexColors = true;
  river.transparent = true;
  river.depthWrite = false;
  river.polygonOffset = true;
  river.polygonOffsetFactor = -4;
  river.polygonOffsetUnits = -8;
  // the edge is worked out for every dot from how deep it is there: it laps in and out of the bank with a line of
  // froth, clear over the stones and dark in the middle
  const flow = river.onBeforeCompile;
  river.onBeforeCompile = (sh, r) => {
    flow(sh, r);
    Object.assign(sh.uniforms, {
      uHigh: { value: heights },
      uGrid: { value: new THREE.Vector4(G.x0, G.z0, G.cell, 0) },
      uSide: { value: new THREE.Vector2(G.nx, G.nz) },
    });
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec4 uGrid; uniform vec2 uSide; uniform highp sampler2D uHigh;
float highAt( vec2 p ) {
  vec2 q = clamp( ( p - uGrid.xy ) / uGrid.z, vec2( 0.0 ), uSide - 1.001 );
  ivec2 i = ivec2( floor( q ) ); vec2 f = fract( q );
  float a = texelFetch( uHigh, i, 0 ).r, b = texelFetch( uHigh, i + ivec2( 1, 0 ), 0 ).r;
  float c = texelFetch( uHigh, i + ivec2( 0, 1 ), 0 ).r, d = texelFetch( uHigh, i + ivec2( 1, 1 ), 0 ).r;
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
}`,
      )
      .replace(
        '#include <color_fragment>',
        `{
  vec2 q = vRlW.xz;
  vec2 w1 = texture2D( normalMap, q * 0.13 ).xy - 0.5, w2 = texture2D( normalMap, q * 0.47 + rlTime * vec2( 0.05, 0.03 ) ).xy - 0.5;
  float lap = sin( rlTime * 0.9 + q.x * 0.35 + q.y * 0.22 ) * 0.012;
  float deep = vRlW.y - highAt( q ) + ( w1.x + w1.y ) * 0.16 + ( w2.x + w2.y ) * 0.07 + lap;
  float t = smoothstep( 0.05, 0.75, deep );
  diffuseColor.rgb *= mix( vec3( 1.7, 1.5, 1.15 ), vec3( 1.0 ), t );
  diffuseColor.a *= smoothstep( 0.0, 0.05, deep ) * mix( 0.3, 0.94, t );
  float froth = smoothstep( 0.0, 0.03, deep ) * smoothstep( 0.12, 0.03, deep ) * smoothstep( 0.02, 0.2, abs( w2.x ) + abs( w1.y ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75, 0.76, 0.72 ), froth * 0.55 );
  diffuseColor.a = max( diffuseColor.a, froth * 0.5 );
}`,
      );
  };
  river.customProgramCacheKey = () => 'river';
  {
    const o = { pos: [], nor: [], col: [], idx: [] };
    const L = c.water.line;
    const K = 12;
    const W = 11;
    const put = (x, y, z) => {
      o.pos.push(x, y, z);
      o.nor.push(0, 1, 0);
      o.col.push(1, 1, 1, 1);
    };
    for (let k = 0; k < L.length; k++) {
      const [a, b] = [L[Math.max(0, k - 1)], L[Math.min(L.length - 1, k + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (let i = 0; i <= K; i++) {
        const w = (i / K - 0.5) * 2 * W;
        put(L[k][0] + dz * w, L[k][2] + 0.01, L[k][1] - dx * w);
      }
      if (k)
        for (let i = 0; i < K; i++) {
          const p = (k - 1) * (K + 1) + i;
          o.idx.push(p, p + 1, p + K + 1, p + 1, p + K + 2, p + K + 1);
        }
    }
    const P = c.water.pond;
    const base = o.pos.length / 3;
    const [R, A] = [7, 40];
    for (let r = 0; r <= R; r++)
      for (let a = 0; a <= A; a++) {
        const q = (a / A) * PI * 2;
        const d = ((P.r + 7) * r) / R;
        put(P.x + Math.sin(q) * d, P.y + 0.005, P.z + Math.cos(q) * d);
      }
    for (let r = 0; r < R; r++)
      for (let a = 0; a < A; a++) {
        const p = base + r * (A + 1) + a;
        o.idx.push(p, p + A + 1, p + 1, p + 1, p + A + 1, p + A + 2);
      }
    const g = geoOf(o, 4);
    keep(g);
    river.side = THREE.DoubleSide;
    const w = new THREE.Mesh(g, river);
    w.receiveShadow = true;
    w.renderOrder = 2;
    scene.add(w);
  }

  /* ---------------- stones along the water ---------------- */
  {
    const b = new REAL.Batch();
    const R = [1, 2, 3, 4].map((s) => REAL.rock(s, LOW ? 8 : 12));
    const stone = REAL.vm('rock', { macro: 0.25 });
    const L = c.water.line;
    for (let i = 0; i < (LOW ? 150 : 420); i++) {
      const onPond = rnd() < 0.2;
      let x;
      let z;
      if (onPond) {
        const a = rnd() * PI * 2;
        const r = c.water.pond.r + 0.5 + rnd() * 2.6;
        [x, z] = [c.water.pond.x + Math.sin(a) * r, c.water.pond.z + Math.cos(a) * r];
      } else {
        const p = L[Math.floor(rnd() * L.length)];
        const w = (3.2 + rnd() * 3) * (rnd() < 0.5 ? -1 : 1);
        [x, z] = [p[0] + w + (rnd() - 0.5) * 4, p[1] + w * 0.4 + (rnd() - 0.5) * 5];
      }
      const near = c.nearestSample(x, z, 3);
      // (nothing to trip over on the track)
      if (near && near.dist < half + 1.6) continue;
      const d = c.distToStream(x, z).d;
      if (d < 2.6 || d > 6.5) continue;
      const s = 0.16 + rnd() ** 3 * 0.95;
      const v = 0.72 + rnd() * 0.4;
      b.geo(
        stone,
        R[i % 4],
        new THREE.Color(v, v * 0.98, v * 0.93),
        x,
        c.ground(x, z) - s * 0.16,
        z,
        rnd() * 6,
        0,
        0,
        s,
      );
    }
    const g = b.build();
    g.traverse((o) => o.geometry && keep(o.geometry));
    scene.add(g);
  }

  /* ---------------- grass that stands up ---------------- */
  const heights = new THREE.DataTexture(G.h, G.nx, G.nz, THREE.RedFormat, THREE.FloatType);
  heights.needsUpdate = true;
  keep(heights);
  const info = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) {
    for (let q = 0; q < 3; q++) info[k * 4 + q] = clamp(Math.sqrt(tone[k * 3 + q]) * 0.8) * 255;
    info[k * 4 + 3] = clamp(tall[k]) * 255;
  }
  const cover = new THREE.DataTexture(info, G.nx, G.nz, THREE.RGBAFormat);
  cover.minFilter = cover.magFilter = THREE.LinearFilter;
  cover.needsUpdate = true;
  keep(cover);
  const eye = { value: new THREE.Vector3() };
  const fields = [];
  /** A square of tufts that goes along with the camera; every tuft stays where it is until it is far behind, then
   *  turns up in front. min: only where the grass is at least this tall. */
  const field = ({ kind, map, count, size, w, h, color, min = 0, seed, tint = 1 }) => {
    const r = REAL.rng(seed);
    const o = { pos: [], nor: [], uv: [], col: [], idx: [] };
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI + 0.3;
      const [x, z] = [Math.cos(a) * w * 0.5, Math.sin(a) * w * 0.5];
      const b = i * 4;
      o.pos.push(-x, 0, -z, x, 0, z, x, h, z, -x, h, -z);
      for (let q = 0; q < 4; q++) o.nor.push(0, 1, 0);
      o.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (const v of [0.5, 0.5, 1.12, 1.12]) o.col.push(v, v, v * 0.97);
      o.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g0 = geoOf(o);
    const g = new THREE.InstancedBufferGeometry();
    for (const k of Object.keys(g0.attributes)) g.setAttribute(k, g0.attributes[k]);
    g.setIndex(g0.index);
    const spot = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) spot.set([r() * size, r() * size, r() * 6.283, 0.65 + r() * 0.75], i * 4);
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 4));
    g.instanceCount = count;
    keep(g);
    const m = new THREE.MeshStandardMaterial({
      map: map || REAL.leafMat(kind).map,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.9,
      vertexColors: true,
      envMapIntensity: 0.75,
      color: C(color),
    });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uEye: eye,
        uHoof: HOOVES,
        uHigh: { value: heights },
        uCover: { value: cover },
        uGrid: { value: new THREE.Vector4(G.x0, G.z0, G.cell, 0) },
        uSide: { value: new THREE.Vector2(G.nx, G.nz) },
        uTime: U.time,
      });
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aSpot;
uniform vec3 uEye; uniform vec4 uGrid; uniform vec2 uSide; uniform float uTime;
uniform highp sampler2D uHigh; uniform sampler2D uCover;
${PUSH}
float highAt( vec2 p ) {
  vec2 q = clamp( ( p - uGrid.xy ) / uGrid.z, vec2( 0.0 ), uSide - 1.001 );
  ivec2 i = ivec2( floor( q ) ); vec2 f = fract( q );
  float a = texelFetch( uHigh, i, 0 ).r, b = texelFetch( uHigh, i + ivec2( 1, 0 ), 0 ).r;
  float c = texelFetch( uHigh, i + ivec2( 0, 1 ), 0 ).r, d = texelFetch( uHigh, i + ivec2( 1, 1 ), 0 ).r;
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
}
vec4 lwTone;`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed;
{
  float S = ${size.toFixed(1)};
  vec2 p = uEye.xy + mod( aSpot.xy - uEye.xy + S * 0.5, S ) - S * 0.5;
  lwTone = texture2D( uCover, ( ( p - uGrid.xy ) / uGrid.z + 0.5 ) / uSide );
  float d = length( p - uEye.xy );
  float tall = lwTone.a * ${min > 0 ? `smoothstep( ${min.toFixed(2)}, ${(min + 0.15).toFixed(2)}, lwTone.a )` : '1.0'};
  float s = aSpot.w * tall * smoothstep( S * 0.5, S * 0.4, d );
  float cs = cos( aSpot.z ), sn = sin( aSpot.z );
  vec3 q = vec3( position.x * cs + position.z * sn, position.y, position.z * cs - position.x * sn );
  q.xz *= mix( 0.55, 1.0, tall ) * step( 0.02, s );
  q.y *= s;
  float top = position.y / ${h.toFixed(3)};
  float gust = sin( uTime * 1.5 + p.x * 0.17 + p.y * 0.11 ) * 0.5 + 0.5;
  float sway = ( 0.03 + 0.1 * gust ) * sin( uTime * 2.6 + p.x * 0.9 + p.y * 0.7 + aSpot.z ) + gust * 0.07;
  q.xz += vec2( 0.9, 0.45 ) * sway * top * s;
  vec3 k = pushed( p, 0.85 );
  q.xz += k.xy * top * 0.28 * s;
  q.y *= 1.0 - 0.72 * k.z;
  transformed = q + vec3( p.x, highAt( p ) - 0.015, p.y );
}`,
        )
        .replace(
          '#include <color_vertex>',
          `#include <color_vertex>
vColor.rgb *= mix( vec3( 1.0 ), lwTone.rgb * lwTone.rgb * 1.5625, ${tint.toFixed(2)} ) * ( 0.8 + 0.4 * fract( aSpot.z * 7.31 ) );`,
        )
        // (the colour needs what is worked out with the position, so it comes after it)
        .replace(
          /(#include <color_vertex>[\s\S]*?7\.31 \) \);)([\s\S]*?)(transformed = q \+ [^}]*\})/,
          '$2$3\n$1',
        );
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
normal = normalize( vNormal );
geometryNormal = normal;`,
      );
      REAL.thin(sh);
    };
    m.customProgramCacheKey = () => `field${size}|${h}|${min}|${tint}`;
    keep(m);
    const f = new THREE.Mesh(g, m);
    f.frustumCulled = false;
    f.receiveShadow = !LOW;
    scene.add(f);
    fields.push({ f, size });
    return f;
  };
  field({
    kind: 'blades',
    count: LOW ? 3600 : 17000,
    size: LOW ? 38 : 66,
    w: 0.62,
    h: 0.42,
    color: '#ffffff',
    seed: 5,
  });
  // meadow flowers in the long grass: daisies, buttercups, poppies, cornflowers
  const flowers = REAL.cutout(
    256,
    128,
    (g, w, h) => {
      const r = REAL.rng(9);
      for (let i = 0; i < 26; i++) {
        const x = 12 + r() * (w - 24);
        const y = h * (0.06 + r() * 0.5);
        g.strokeStyle = '#4d6b2c';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x + (r() - 0.5) * 16, h);
        g.quadraticCurveTo(x, h * 0.7, x, y);
        g.stroke();
        const k = r();
        const R = 4 + r() * 3.5;
        if (k < 0.5) {
          g.fillStyle = '#f4f1e6';
          for (let p = 0; p < 9; p++) {
            g.save();
            g.translate(x, y);
            g.rotate((p / 9) * PI * 2);
            g.fillRect(-1.2, 0, 2.4, R);
            g.restore();
          }
          g.fillStyle = '#e0aa1e';
          g.beginPath();
          g.arc(x, y, R * 0.36, 0, PI * 2);
          g.fill();
        } else {
          g.fillStyle = k < 0.72 ? '#e8c21c' : k < 0.88 ? '#c4311e' : '#6d7fc4';
          for (let p = 0; p < 5; p++) {
            g.beginPath();
            g.arc(
              x + Math.cos((p / 5) * 6.28) * R * 0.5,
              y + Math.sin((p / 5) * 6.28) * R * 0.45,
              R * 0.55,
              0,
              PI * 2,
            );
            g.fill();
          }
          g.fillStyle = 'rgba(40,25,5,0.5)';
          g.beginPath();
          g.arc(x, y, R * 0.24, 0, PI * 2);
          g.fill();
        }
      }
    },
    [96, 112, 60],
  );
  keep(flowers);
  field({
    map: flowers,
    count: LOW ? 260 : 1100,
    size: LOW ? 38 : 66,
    w: 0.8,
    h: 0.46,
    color: '#ffffff',
    min: 0.7,
    seed: 6,
    tint: 0,
  });

  return {
    /** at: where the camera is; way: which way it looks (both flat). */
    update(x, z, fx, fz) {
      const k = LOW ? 13 : 22;
      eye.value.set(x + fx * k, z + fz * k, 0);
    },
  };
}
