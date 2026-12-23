// Everything that stands still (and the birds): the road with its paint and cracks, cliffs, grass, trees, poles and
// wires, signs, the sea and the sky. land.js makes the ground they stand on.
import { HW, EDGE } from './data.js';
import { clamp, lerp, sm, mulberry } from './road.js';
import { AIR, more, haze, sunMap, dropSun } from './air.js';
import { makeField, buildGround, rockMat } from './land.js';
import { LOOKS } from './looks.js';
/* global REAL, HUMAN */

const V3 = THREE.Vector3;
const PI = Math.PI;
const UP = new V3(0, 1, 0);
const CUT = 64; // metres of road in one piece

export function startWorld({ aniso, msaa }) {
  REAL.init({ dir: 'assets/tex/', aniso, msaa, more, leaf: 0.6 });
}

/** Pictures that every road shares are drawn once. */
const drawn = new Map();
const once = (key, make) => {
  if (!drawn.has(key)) drawn.set(key, make());
  return drawn.get(key);
};

/* ================================ the road ================================ */
/** What happened to the tarmac: tar run into its cracks (red), patches (green), hair cracks (blue). 8.7 × 40 m. */
const scars = () =>
  REAL.canvas(
    512,
    2048,
    (g, w, h) => {
      const r = mulberry(77);
      const mx = w / 8.7;
      const my = h / 40;
      g.fillStyle = 'rgb(0,128,0)';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      const thrice = (f) => {
        for (const o of [-h, 0, h]) {
          g.save();
          g.translate(0, o);
          f();
          g.restore();
        }
      };
      // patches: a trench filled in, a square made good
      for (const [x, y, a, b, v] of [
        [4.6, 3, 3.1, 7.5, 92],
        [0.5, 14, 3.4, 4.2, 150],
        [1.1, 24, 1.4, 12, 108],
        [5.2, 30, 2.6, 3.4, 84],
      ])
        thrice(() => {
          g.fillStyle = `rgb(0,${v},0)`;
          g.fillRect(x * mx, y * my, a * mx, b * my);
          g.strokeStyle = `rgb(120,${v},60)`;
          g.lineWidth = 2;
          g.strokeRect(x * mx, y * my, a * mx, b * my);
        });
      const snake = (pts, width, style) =>
        thrice(() => {
          g.strokeStyle = style;
          g.lineCap = g.lineJoin = 'round';
          for (let i = 1; i < pts.length; i++) {
            g.lineWidth = width * (0.6 + r() * 0.8);
            g.beginPath();
            g.moveTo(...pts[i - 1]);
            g.lineTo(...pts[i]);
            g.stroke();
          }
        });
      const walk = (x, y, a, len, wild) => {
        const pts = [[x * mx, y * my]];
        let q = a;
        for (let l = 0; l < len; l += 0.16) {
          q = a + (q - a) * 0.86 + (r() - 0.5) * wild;
          x += Math.sin(q) * 0.16;
          y += Math.cos(q) * 0.16;
          pts.push([x * mx, y * my]);
        }
        return pts;
      };
      g.globalCompositeOperation = 'lighten';
      // long snakes of tar down the lanes, short ones across
      snake(walk(5.9, 1, 0.02, 17, 0.75), 3.4, 'rgb(235,0,0)');
      snake(walk(2.5, 19, -0.04, 13, 0.8), 3, 'rgb(225,0,0)');
      snake(walk(6.8, 25, -0.06, 11, 0.8), 2.8, 'rgb(230,0,0)');
      snake(walk(1.2, 5, 0.1, 6, 0.9), 2.4, 'rgb(210,0,0)');
      for (const [x, y, a, l] of [
        [0.2, 9, 1.45, 5],
        [4.3, 21.5, 1.62, 4.2],
        [0.3, 35.5, 1.5, 8.2],
        [5, 13, 1.7, 3.4],
      ])
        snake(walk(x, y, a, l, 0.9), 2.6, 'rgb(220,0,0)');
      // hair cracks, branching
      for (let i = 0; i < 46; i++) {
        const p = walk(r() * 8.7, r() * 40, r() * 6.28, 0.7 + r() * 2.4, 1.5);
        snake(p, 1.1, 'rgb(0,0,215)');
        if (r() > 0.4)
          snake(
            walk(p[p.length >> 1][0] / mx, p[p.length >> 1][1] / my, r() * 6.28, 0.5 + r(), 1.4),
            0.9,
            'rgb(0,0,190)',
          );
      }
      // stains
      for (let i = 0; i < 16; i++) {
        const [x, y, q] = [(1.6 + r() * 5.6) * mx, r() * h, 6 + r() * 22];
        thrice(() => {
          const s = g.createRadialGradient(x, y, 0, x, y, q);
          s.addColorStop(0, `rgba(${40 + r() * 50},0,0,0.8)`);
          s.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = s;
          g.fillRect(x - q, y - q, q * 2, q * 2);
        });
      }
    },
    { srgb: false, repeat: true },
  );
function roadMat(road) {
  const A = REAL.mat('asphalt');
  const m = new THREE.MeshStandardMaterial({
    map: A.map,
    normalMap: A.normalMap,
    roughness: 0.8,
    envMapIntensity: 0.55,
  });
  m.normalScale.set(0.9, 0.9);
  const u = {
    tS: { value: once('scars', scars) },
    vEnds: { value: new THREE.Vector2(road.start, road.finish) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRd;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRd = uv; vUv = uv / 3.3;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec2 vRd; uniform sampler2D tS; uniform vec2 vEnds; float hbTar = 0.0, hbPaint = 0.0;
float hbBand( float x, float at, float w ) { float a = fwidth( x ) * 0.75 + 0.004; return smoothstep( w + a, w - a, abs( x - at ) ) * min( 1.0, w * 2.0 / a ); }`,
      )
      .replace(
        '#include <map_fragment>',
        `
{
  float x = vRd.x, s = vRd.y; vec2 p = vRd;
  vec3 a = texture2D( map, vUv ).rgb * 0.62 + texture2D( map, vUv.yx * 0.31 ).rgb * 0.38;
  float l = dot( a, vec3( 0.33 ) ) / 0.15;
  vec3 c = vec3( 0.088, 0.081, 0.074 ) * mix( 0.5, 1.0, l );
  // pale where wheels have polished it, dark down the middle of each lane, dusty towards the edge
  float lane = abs( abs( x ) - 1.95 );
  float tracks = smoothstep( 0.42, 0.0, abs( lane - 0.78 ) );
  c *= 1.0 + tracks * 0.13 - smoothstep( 0.36, 0.0, lane ) * 0.14;
  float n = rlNoise( p * vec2( 0.55, 0.06 ) + 3.0 ) * 0.6 + rlNoise( p * vec2( 1.7, 0.31 ) ) * 0.4;
  c *= 0.8 + 0.42 * n;
  vec3 sc = texture2D( tS, vec2( x / 8.7 + 0.5, s / 40.0 ) ).rgb;
  float sc2 = texture2D( tS, vec2( 0.5 - x / 8.7, s / 67.0 + 0.37 ) ).g;
  float patchy = ( sc.g - 0.5 ) * 1.2 + ( sc2 - 0.5 ) * 0.7;
  c *= 1.0 + patchy;
  hbTar = smoothstep( 0.25, 0.7, sc.r );
  c = mix( c, vec3( 0.016, 0.0155, 0.016 ), hbTar * 0.86 );
  c *= 1.0 - 0.55 * smoothstep( 0.3, 0.8, sc.b );
  // paint: worn off where the stones stand up
  float worn = smoothstep( 0.18, 0.62, rlNoise( p * vec2( 5.0, 1.3 ) ) * 0.55 + rlNoise( p * 14.0 ) * 0.2 + l * 0.22 );
  float yel = max( hbBand( x, 0.13, 0.055 ), hbBand( x, -0.13, 0.055 ) );
  float whi = max( hbBand( x, ${EDGE.toFixed(2)}, 0.06 ), hbBand( x, -${EDGE.toFixed(2)}, 0.06 ) );
  // start and finish: a chequered band right across
  float ends = max( step( abs( s - vEnds.x ), 0.45 ), step( abs( s - vEnds.y ), 0.9 ) ) * step( abs( x ), ${EDGE.toFixed(2)} );
  float chk = mod( floor( x / 0.45 ) + floor( s / 0.45 ), 2.0 );
  hbPaint = max( yel, whi ) * ( 0.35 + 0.65 * worn );
  c = mix( c, vec3( 0.50, 0.27, 0.035 ) * ( 0.75 + 0.3 * l ), yel * ( 0.35 + 0.65 * worn ) );
  c = mix( c, vec3( 0.47, 0.45, 0.41 ) * ( 0.75 + 0.3 * l ), whi * ( 0.35 + 0.65 * worn ) );
  c = mix( c, mix( vec3( 0.03 ), vec3( 0.62, 0.6, 0.55 ), chk ), ends * ( 0.5 + 0.5 * worn ) );
  // dust and grit blown in from the sides
  float dust = smoothstep( 3.35, 4.7, abs( x ) + ( rlNoise( p * vec2( 1.4, 0.4 ) ) - 0.5 ) * 1.3 );
  c = mix( c, HB_DUST * ( 0.55 + 0.45 * l ), dust * 0.93 );
  hbTar *= 1.0 - dust;
  diffuseColor.rgb = c;
}
/*map*/`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix( mix( 0.9, 0.84, hbTar ), 0.94, hbPaint );\n#include <hb_none>',
      )
      .replace('#include <hb_none>', '')
      .replace(/HB_DUST/g, 'vec3( ' + road.look.dust.map((v) => v.toFixed(3)).join(', ') + ' )');
  };
  m.customProgramCacheKey = () => `hb-road${road.look.dust}`;
  return REAL.patch(m, { macro: 0.1 });
}
/** The tarmac, in pieces along the way. */
function buildRoad(road) {
  const g = new THREE.Group();
  const mat = roadMat(road);
  const across = [-HW - 0.7, -HW - 0.12, -HW * 0.5, 0, HW * 0.5, HW + 0.12, HW + 0.7];
  const p = new V3();
  for (let s0 = 0; s0 < road.len; s0 += CUT) {
    const s1 = Math.min(road.len, s0 + CUT);
    const n = Math.ceil((s1 - s0) / 1.6);
    const pos = [];
    const uv = [];
    const idx = [];
    const w = across.length;
    for (let i = 0; i <= n; i++) {
      const s = lerp(s0, s1, i / n);
      across.forEach((d, j) => {
        road.pos(s, d, p);
        // a little higher in the middle; the rim dips into the dirt
        const y = p.y + 0.035 * (1 - (d / HW) ** 2) - (j === 0 || j === w - 1 ? 0.24 : 0);
        pos.push(p.x, y, p.z);
        uv.push(d, s);
        if (i < n && j < w - 1) {
          const a = i * w + j;
          idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
        }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/* ================================ stone ================================ */
/** A crag: slabs of rock that broke along straight lines, standing shoulder to shoulder. About 1 × 1 × 1, its face
 *  towards +z, its foot at y 0. */
function cragGeo(seed, detail) {
  const r = mulberry(seed * 77 + 3);
  const parts = [];
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const w = (0.92 / n) * (0.85 + r() * 0.9);
    const h = 0.42 + r() * 0.58;
    const dp = 0.26 + r() * 0.2;
    const x = ((i + 0.5) / n - 0.5) * 0.9 + (r() - 0.5) * 0.08;
    const z = (r() - 0.5) * 0.2 - (1 - h) * -0.08;
    parts.push({
      x,
      z,
      w,
      h,
      dp,
      ry: (r() - 0.5) * 0.8,
      rz: (r() - 0.5) * 0.24,
      rx: -0.05 - r() * 0.16,
      r: r() * 99,
    });
  }
  // a few blocks fallen at the foot
  for (let i = 0; i < 2; i++)
    parts.push({
      x: (r() - 0.5) * 0.9,
      z: 0.26 + r() * 0.14,
      w: 0.16 + r() * 0.16,
      h: 0.1 + r() * 0.16,
      dp: 0.13 + r() * 0.1,
      ry: r() * 3,
      rz: (r() - 0.5) * 0.6,
      rx: 0,
      r: r() * 99,
    });
  const pos = [];
  const col = [];
  const idx = [];
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const v = new V3();
  for (const p of parts) {
    const rr = mulberry(Math.floor(p.r * 1000));
    const cuts = [];
    // the sides of a rough box, each a bit askew, with its corners knocked off
    for (const [a, b, c] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ])
      cuts.push([
        new V3(a + (rr() - 0.5) * 0.4, b + (rr() - 0.5) * 0.4, c + (rr() - 0.5) * 0.4).normalize(),
        0.86 + rr() * 0.14,
      ]);
    for (let i = 0; i < 9; i++) {
      const a = rr() * 6.28;
      const y = rr() * 1.3 - 0.4;
      cuts.push([new V3(Math.cos(a), y, Math.sin(a)).normalize(), 0.98 + rr() * 0.26]);
    }
    const crack = [rr() * 6.28, rr() * 6.28, rr() * 1.4 - 0.7];
    const N = Math.max(6, Math.round(detail * Math.sqrt(p.h)));
    const M = N * 2;
    const base = pos.length / 3;
    m.compose(new V3(p.x, 0, p.z), q.setFromEuler(e.set(p.rx, p.ry, p.rz)), new V3(1, 1, 1));
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= M; i++) {
        const t = (j / N) * PI;
        const a = (i / M) * 2 * PI;
        v.set(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
        let d = 1.5;
        let d2 = 1.5;
        for (const [k, o] of cuts) {
          const c = v.dot(k);
          if (c < 0.06) continue;
          const l = o / c;
          if (l < d) {
            d2 = d;
            d = l;
          } else if (l < d2) d2 = l;
        }
        // worn edges, and ledges and cracks that run round it
        d -= 0.05 * Math.exp(-(d2 - d) * 16);
        const y = v.y * d;
        const led = Math.sin(y * 9 + p.r + Math.sin(a * 2 + p.r) * 0.8);
        const ck = Math.min(
          ...crack.slice(0, 2).map((c) => Math.abs(((a - c - y * crack[2] + 9.42) % 6.28) - 3.14)),
        );
        const cr = Math.exp(-((ck / 0.09) ** 2));
        const le = Math.exp(-(((1 - led) / 0.05) ** 2));
        d *=
          1 -
          0.13 * cr -
          0.045 * le +
          0.018 * Math.sin(a * 11 + y * 7) * Math.sin(y * 17 + p.r) +
          (rr() - 0.5) * 0.012;
        const yy = v.y * d;
        v.multiplyScalar(d);
        v.set(v.x * p.w * 0.62, (v.y * 0.5 + 0.36) * p.h * 1.16, v.z * p.dp * 0.9).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        // darker in the cracks and at the foot, and every slab its own shade
        const sh =
          (0.84 + (p.r % 1) * 0.26) * (1 - 0.6 * cr) * (1 - 0.4 * le) * lerp(0.55, 1, sm(-0.75, 0.1, yy));
        col.push(sh, sh, sh);
        if (j < N && i < M) {
          const k = base + j * (M + 1) + i;
          idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1);
        }
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  // flat faces with soft corners: normals from the true shape, split where it turns sharply
  const flat = g.toNonIndexed();
  g.dispose();
  crease(flat, 0.72);
  flat.computeBoundingSphere();
  return flat;
}
/** Normals of an unindexed shape: averaged only with faces that look nearly the same way. */
function crease(g, cos) {
  const p = g.attributes.position;
  const n = p.count;
  const fn = new Float32Array(n);
  const map = new Map();
  const [a, b, c] = [new V3(), new V3(), new V3()];
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    b.toArray(fn, i);
    for (let k = 0; k < 3; k++) {
      const key = `${Math.round(p.getX(i + k) * 2e3)},${Math.round(p.getY(i + k) * 2e3)},${Math.round(p.getZ(i + k) * 2e3)}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(i, i + k);
    }
  }
  const nor = new Float32Array(n * 3);
  for (const list of map.values())
    for (let x = 0; x < list.length; x += 2) {
      a.fromArray(fn, list[x]);
      const la = a.length() || 1e-9;
      c.set(0, 0, 0);
      for (let y = 0; y < list.length; y += 2) {
        b.fromArray(fn, list[y]);
        if (a.dot(b) > cos * la * (b.length() || 1e-9)) c.add(b);
      }
      c.normalize().toArray(nor, list[x + 1] * 3);
    }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
}
/** Many of one shape, cut along the road so that only what is near is drawn. */
/* Things strewn along the road, in lengths of `piece` metres: each length is drawn only when it can be seen, casts a
   shadow only near the rider, and further off is made of the plainer `far` shapes. */
function strew(shapes, mat, list, { cast = true, receive = true, piece = CUT, far = null } = {}) {
  const g = new THREE.Group();
  const p0 = new V3();
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  const sets = new Map();
  for (const it of list) {
    const k = `${it.k % shapes.length}|${Math.floor(it.at / piece)}`;
    if (!sets.has(k)) sets.set(k, []);
    sets.get(k).push(it);
  }
  for (const [k, its] of sets) {
    const im = new THREE.InstancedMesh(shapes[+k.split('|')[0]], mat, its.length);
    let lo = 1e9;
    let hi = -1e9;
    const box = new THREE.Box3();
    let big = 0;
    its.forEach((it, i) => {
      im.setMatrixAt(i, m.compose(it.p, it.q, it.s));
      box.expandByPoint(it.p);
      big = Math.max(big, it.s.x, it.s.y, it.s.z);
      if (it.c) im.setColorAt(i, col.fromArray(it.c));
      else im.setColorAt(i, col.setScalar(it.v ?? 1));
      lo = Math.min(lo, it.at);
      hi = Math.max(hi, it.at);
    });
    im.castShadow = cast;
    im.receiveShadow = receive;
    im.frustumCulled = false;
    im.userData.span = [lo, hi];
    im.userData.shade = cast;
    im.userData.ball = new THREE.Sphere(box.getCenter(new V3()), box.getSize(p0).length() / 2 + big);
    g.add(im);
    if (far) {
      const f = new THREE.InstancedMesh(far[+k.split('|')[0]], mat, its.length);
      f.instanceMatrix.copy(im.instanceMatrix);
      f.instanceColor = im.instanceColor.clone();
      f.receiveShadow = receive;
      f.castShadow = false;
      f.frustumCulled = false;
      f.userData = { span: im.userData.span, ball: im.userData.ball, far: true };
      im.userData.near = true;
      g.add(f);
    }
  }
  return g;
}

/* ================================ grass ================================ */
/** Long dry stalks with heavy heads. */
const straw = () =>
  REAL.cutout(
    512,
    256,
    (g, w, h) => {
      const r = mulberry(5);
      g.lineCap = 'round';
      for (let i = 0; i < 260; i++) {
        // (three clumps side by side in the picture, each tall in the middle and thin at its edges)
        const cl = i % 3;
        const u = (r() + r() + r()) / 1.5 - 1;
        const x = ((cl + 0.5 + u * 0.46) / 3) * w;
        const l = h * (0.2 + 0.78 * r() ** 0.7 * (1 - 0.72 * Math.abs(u) ** 1.5));
        const lean = (u * 0.7 + (r() - 0.5) * 0.9) * 74 * (l / h);
        const v = 0.5 + r() * 0.62;
        const [X, Y] = [x + lean, h - l];
        const tone = r();
        const c = (k) =>
          `rgb(${Math.round(lerp(120, 208, tone) * v * k)},${Math.round(lerp(102, 182, tone) * v * k)},${Math.round(lerp(72, 146, tone) * v * k)})`;
        const gr = g.createLinearGradient(0, h, 0, Y);
        gr.addColorStop(0, c(0.42));
        gr.addColorStop(0.5, c(0.9));
        gr.addColorStop(1, c(1.12));
        g.strokeStyle = gr;
        g.lineWidth = 1 + r() * 1.3;
        g.beginPath();
        g.moveTo(x, h + 2);
        g.quadraticCurveTo(x + lean * 0.2, h - l * 0.6, X, Y);
        g.stroke();
        if (r() > 0.55 && l > h * 0.5) {
          g.fillStyle = c(1.18);
          for (let k = 0; k < 6; k++) {
            g.beginPath();
            g.ellipse(
              X - lean * 0.035 * k + (k % 2 ? 1.8 : -1.8),
              Y + k * 5,
              1.9,
              4.4,
              lean * 0.008 + (k % 2 ? 0.4 : -0.4),
              0,
              7,
            );
            g.fill();
          }
        }
      }
    },
    [150, 134, 92],
  );
function strawMat(look) {
  const m = new THREE.MeshStandardMaterial({
    map: once('straw', straw),
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.95,
    vertexColors: true,
    envMapIntensity: 0.55,
  });
  m.color.copy(REAL.C(look.grass.color));
  REAL.coverage(m);
  m.onBeforeCompile = (sh) => {
    REAL.softEdge(sh);
    REAL.thin(sh, 0.42);
    sh.uniforms.hbT = REAL.U.time;
    sh.uniforms.hbGust = GUST;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float hbT; uniform vec4 hbGust;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec3 o = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  float a = sin( hbT * 1.7 + o.x * 0.21 + o.z * 0.17 ) * 0.5 + sin( hbT * 3.9 + o.x * 1.3 + o.z ) * 0.22 + 0.35;
  // the air a car or a rider drags along
  vec3 d = o - hbGust.xyz; float k = hbGust.w * exp( - dot( d, d ) * 0.045 );
  transformed.xz += ( vec2( 0.13, 0.07 ) * a + normalize( d.xz + 0.001 ) * k * ( 0.6 + 0.4 * sin( hbT * 31.0 + o.x * 9.0 ) ) ) * uv.y * uv.y;
}`,
      );
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal = normalize( vNormal ); geometryNormal = normal;',
    );
  };
  m.customProgramCacheKey = () => 'hb-straw';
  return REAL.patch(m, {});
}
export const GUST = { value: new THREE.Vector4(0, 0, 0, 0) };
function tuftGeo(cards) {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const idx = [];
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * PI + 0.3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const o = (i - 1) * 0.11;
    const n = pos.length / 3;
    const u0 = (i % 3) / 3;
    for (const [t, y] of [
      [-0.5, 0],
      [0.5, 0],
      [0.5, 1],
      [-0.5, 1],
    ]) {
      pos.push(c * t - s * o, y, s * t + c * o);
      nor.push(c * t * 0.5, 1, s * t * 0.5);
      uv.push(u0 + (t + 0.5) / 3, y);
      const v = 0.6 + y * 0.45;
      col.push(v, v, v);
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/* ================================ poles, wires, signs ================================ */
const plate = (draw, w = 256, h = 256) => {
  const t = REAL.canvas(w, h, draw);
  t.anisotropy = 8;
  return t;
};
const yellow = (g, w, h) => {
  g.fillStyle = '#e8a616';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(120,70,20,0.16)';
  const r = mulberry(9);
  for (let i = 0; i < 26; i++) g.fillRect(r() * w, r() * h, 2 + r() * 5, 10 + r() * 60);
};
function signs() {
  const arrow = (flip) =>
    plate((g, w, h) => {
      yellow(g, w, h);
      g.strokeStyle = '#17140f';
      g.lineWidth = 7;
      g.strokeRect(12, 12, w - 24, h - 24);
      g.translate(w / 2, h / 2);
      g.rotate(-PI / 4);
      if (flip) g.scale(-1, 1);
      g.lineWidth = 25;
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(22, 88);
      g.lineTo(22, 26);
      g.quadraticCurveTo(22, -8, -14, -34);
      g.stroke();
      g.fillStyle = '#17140f';
      g.beginPath();
      g.moveTo(-58, -66);
      g.lineTo(-2, -66);
      g.lineTo(-38, -10);
      g.fill();
    });
  const chev = (flip) =>
    plate(
      (g, w, h) => {
        yellow(g, w, h);
        if (flip) {
          g.translate(w, 0);
          g.scale(-1, 1);
        }
        g.fillStyle = '#17140f';
        g.beginPath();
        for (const [x, y] of [
          [0.72, 0.08],
          [0.3, 0.5],
          [0.72, 0.92],
          [0.98, 0.92],
          [0.56, 0.5],
          [0.98, 0.08],
        ])
          g.lineTo(x * w, y * h);
        g.fill();
      },
      192,
      256,
    );
  const m = (map) =>
    REAL.patch(
      new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.1, side: THREE.DoubleSide }),
    );
  return { left: m(arrow(false)), right: m(arrow(true)), chevL: m(chev(false)), chevR: m(chev(true)) };
}

/* ================================ all of it ================================ */
/** Builds a world; yields how far it is (0..1). */
export function* makeWorld({ renderer, road, low }) {
  const look = LOOKS[road.def.look];
  road.look = {
    dust: REAL.C(look.ground.dirt)
      .toArray()
      .map((v) => v * 0.9),
  };
  const { C } = REAL;
  const scene = new THREE.Scene();
  const own = [];
  const S = look.sun;
  const sunDir = new V3(...S.dir).normalize();
  const rnd = mulberry(road.def.seed * 17 + 1);

  /* light and air */
  const dome = REAL.sky({
    ...look.sky,
    sun: { dir: S.dir, color: S.color, size: S.size, halo: S.halo, power: 1.15 },
    glow: { dir: [S.dir[0], S.dir[2]], color: S.color, power: 0.34, high: 0.2 },
    drift: 0.004,
  });
  scene.add(dome);
  scene.environment = REAL.env(renderer, dome, { gain: 1, key: road.def.look });
  const [hc, hd, hs] = look.haze;
  scene.fog = new THREE.FogExp2(0xffffff, hd);
  scene.fog.color.copy(C(hc));
  AIR.sunDir.value.copy(sunDir);
  AIR.hazeSun.value.copy(C(S.color, hs));
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, look.hemi[2]);
  hemi.color.copy(C(look.hemi[0]));
  hemi.groundColor.copy(C(look.hemi[1]));
  scene.add(hemi);
  const SPAN = low ? 24 : 34;
  const sun = REAL.sunLight({
    dir: S.dir,
    color: S.color,
    power: S.power,
    span: SPAN,
    map: low ? 1024 : 3072,
  });
  sun.shadow.radius = low ? 1.4 : 2;
  scene.add(sun, sun.target);

  /* ground */
  const field = makeField(road, look);
  const it = buildGround(field, look, { low });
  let step = it.next();
  while (!step.done) {
    yield step.value * 0.5;
    step = it.next();
  }
  const ground = step.value;
  const land = ground.group;
  scene.add(land);
  const tarmac = buildRoad(road);
  scene.add(tarmac);
  yield 0.52;

  /* the sea */
  if (look.land.sea) {
    const w = new THREE.Mesh(
      new THREE.PlaneGeometry(16000, 16000, 1, 1).rotateX(-PI / 2),
      REAL.water({ color: '#0f5480', rough: 0.17, waves: 0.42, env: 0.9 }),
    );
    w.position.set(field.box.x0 - 4000, 0, field.box.z0);
    w.renderOrder = -2;
    scene.add(w);
  }

  /* poles come first: rocks and trees keep clear of them */
  const p = new V3();
  const poles = [];
  {
    let side = 1;
    for (let s = 24; s < road.len - 20; s += 43 + rnd() * 5) {
      const k = road.k(s);
      if (Math.abs(k) > 0.012) side = Math.sign(k) > 0 ? 1 : -1; // on the outside of a bend the wires stay clear of the road
      road.pos(s, side * (HW + 3.1 + rnd() * 0.5), p);
      poles.push({ s, side, x: p.x, y: field.height(p.x, p.z), z: p.z, th: road.th(s) });
    }
  }
  const nearPole = (s, side, gap) => poles.some((q) => q.side === side && Math.abs(q.s - s) < gap);

  /* cliffs: crags along every bank that is cut into the rock, boulders on the hill */
  const stone = rockMat(look);
  const Q = new THREE.Quaternion();
  const E = new THREE.Euler();
  const crags = [];
  const kerb = [];
  for (const side of [1, -1]) {
    let s = 4;
    while (s < road.len - 8) {
      const c = field.cliff(s, side);
      const f = HW + field.foot(s, side);
      road.pos(s, side * (f + 5), p);
      field.look1(p.x, p.z);
      const rise = field.wild(p.x, p.z, field.look1(p.x, p.z).ys, field.look1(p.x, p.z).xs) - road.y(s);
      const h = Math.min(rise * 0.95 + 1.2, 11.5) * (0.72 + rnd() * 0.5);
      let on = 5;
      // (on the inside of a tight bend there is less room)
      const inner = Math.sign(road.k(s)) === -side ? Math.min(1, 0.012 / Math.abs(road.k(s) || 1e-6)) : 1;
      if (c > 0.32 && h > 1.9 && !nearPole(s, side, 3.4)) {
        const w = 5.2 + rnd() * 4.4;
        const dp = (3.6 + rnd() * 2 + h * 0.2) * lerp(0.75, 1, inner);
        const d = side * (f + 0.1 + dp * 0.42 + rnd() * 0.8);
        road.pos(s, d, p);
        Q.setFromEuler(E.set(0, road.th(s) + (side > 0 ? -PI / 2 : PI / 2) + (rnd() - 0.5) * 0.34, 0));
        crags.push({
          k: Math.floor(rnd() * 99),
          at: s,
          p: new V3(p.x, road.y(s) - 0.7, p.z),
          q: Q.clone(),
          s: new V3(w, h + 0.7, dp),
          v: 0.86 + rnd() * 0.26,
        });
        // a second row higher up and further back
        if (h > 4.5 && rnd() > 0.3) {
          road.pos(s + rnd() * 3, side * (f + dp + 2.6 + rnd() * 3), p);
          const y = field.height(p.x, p.z);
          crags.push({
            k: Math.floor(rnd() * 99),
            at: s,
            p: new V3(p.x, y - 1.6, p.z),
            q: Q.clone(),
            s: new V3(w * 1.1, h * (0.6 + rnd() * 0.5), dp * 1.3),
            v: 0.86 + rnd() * 0.26,
          });
        }
        on = w * 0.6;
      }
      s += on;
    }
  }
  // boulders and outcrops up and down the slopes
  for (let i = 0; i < (low ? 240 : 620); i++) {
    const s = rnd() * road.len;
    const side = rnd() > 0.35 ? 1 : -1;
    const r = 14 + 190 * rnd() ** 1.6;
    road.pos(s, side * r, p);
    const h = field.height(p.x, p.z);
    if (field.at.r < 11 || (look.land.sea && h < 9)) continue;
    const big = (1 + 5.5 * rnd() ** 2.4) * (0.7 + r / 130);
    Q.setFromEuler(E.set((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4));
    crags.push({
      k: Math.floor(rnd() * 99),
      at: s,
      p: new V3(p.x, h - big * 0.22, p.z),
      q: Q.clone(),
      s: new V3(big * (1 + rnd()), big * (0.6 + rnd() * 0.5), big * (0.8 + rnd() * 0.5)),
      v: 0.82 + rnd() * 0.3,
    });
  }
  yield 0.56;
  const shapes = Array.from({ length: low ? 4 : 7 }, (_, i) => cragGeo(i + 1 + road.def.seed, low ? 9 : 15));
  own.push(...shapes);
  const plain = Array.from({ length: shapes.length }, (_, i) => cragGeo(i + 1 + road.def.seed, low ? 5 : 7));
  own.push(...plain, ...shapes);
  const cliffs = strew(shapes, stone, crags, { far: plain });
  scene.add(cliffs);
  yield 0.6;
  // loose stones at the foot of the bank
  const every = low ? 1.1 : 0.42;
  for (let s = 2; s < road.len - 4; s += every) {
    const side = rnd() > 0.3 ? 1 : -1;
    const c = field.cliff(s, side);
    if (rnd() > 0.25 + c * 0.75) continue;
    const d = HW + 0.45 + rnd() ** 1.5 * 3.4;
    road.pos(s, side * d, p);
    const z = 0.05 + 0.3 * rnd() ** 4 * (d > HW + 1 ? 1.5 : 0.6);
    Q.setFromEuler(E.set(rnd() * 6, rnd() * 6, rnd() * 6));
    kerb.push({
      k: Math.floor(rnd() * 99),
      at: s,
      p: new V3(p.x, field.height(p.x, p.z) + z * 0.05, p.z),
      q: Q.clone(),
      s: new V3(z * (1.4 + rnd()), z * 1.1, z * (1.2 + rnd())),
      v: 0.8 + rnd() * 0.4,
    });
  }
  const pebbles = [1, 2, 3, 4].map((i) => REAL.rock(i + 40, 7).clone());
  for (const g of pebbles) {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  }
  const stones = strew(pebbles, stone, kerb, { cast: !low });
  stones.children.forEach((m) => (m.userData.shade = false));
  scene.add(stones);
  yield 0.64;

  /* dry grass, thick by the road */
  const blades = [];
  const T = look.grass;
  const perM = (low ? 8 : 30) * T.thick;
  for (let s = 0; s < road.len; s += 1 / perM) {
    const side = rnd() > 0.5 ? 1 : -1;
    const r = HW + 0.75 + (rnd() < 0.55 ? rnd() * 6 : 4 + 34 * rnd() ** 1.7);
    road.pos(s, side * r, p);
    p.x += (rnd() - 0.5) * 2;
    p.z += (rnd() - 0.5) * 2;
    const h = field.height(p.x, p.z);
    const e = field.at.r - HW;
    if (e < 0.7) continue;
    // in drifts, and not on bare rock
    const n = field.n2(p.x / 6.5 + 9, p.z / 6.5);
    if (n < 0.3 + field.at.cliff * 0.24 * (e < 7 ? 1 : 0.3)) continue;
    const y2 = field.height(p.x + 0.8, p.z);
    if (Math.abs(y2 - h) > 1.15) continue;
    const z = (0.34 + 0.5 * n * rnd() + 0.28 * sm(0.7, 2.6, e)) * T.tall * (e < 1.5 ? 0.7 : 1);
    Q.setFromEuler(E.set((rnd() - 0.5) * 0.25, rnd() * 6.28, (rnd() - 0.5) * 0.25));
    // some of it still green at the root of the year, most of it bleached
    const v = 0.62 + 0.55 * field.n2(p.x / 14, p.z / 14 + 50);
    const gr =
      clamp(sm(0.5, 0.75, field.n2(p.x / 21 + 70, p.z / 21)) + (rnd() - 0.6) * 0.5) * (T.green ?? 0.8);
    blades.push({
      k: 0,
      at: s,
      p: new V3(p.x, h - 0.05, p.z),
      q: Q.clone(),
      s: new V3(z * (0.95 + rnd() * 0.7), z * 1.2, z * (0.95 + rnd() * 0.7)),
      c: [v * lerp(1, 0.6, gr), v * lerp(1, 0.78, gr), v * lerp(1, 0.5, gr)],
    });
  }
  const tuft = tuftGeo(low ? 2 : 3);
  own.push(tuft);
  const grass = strew([tuft], strawMat(look), blades, { cast: false });
  scene.add(grass);
  yield 0.72;

  /* trees */
  const list = [];
  {
    const G = look.trees;
    const cellS = 9;
    const R = low ? 170 : 330;
    const { box } = field;
    const dense = (G.dense || 1) * (low ? 0.6 : 1);
    for (let x = box.x0 - R; x < box.x1 + R * 1.4; x += cellS)
      for (let z = box.z0 - R; z < box.z1 + 60; z += cellS) {
        const X = x + rnd() * cellS;
        const Z = z + rnd() * cellS;
        const { r } = field.look1(X, Z);
        if (r < HW + 5 || r > R) continue;
        const near = 1 - sm(12, 70, r);
        const w = field.fb(X / 74 + 11, Z / 74, 3) - G.at + near * 0.02 - sm(150, R, r) * 0.04;
        if (rnd() > clamp(w * 7) * 0.6 * dense) continue;
        const h = field.height(X, Z);
        if (look.land.sea && h < 14) continue;
        const sl = Math.hypot(field.height(X + 1.5, Z) - h, field.height(X, Z + 1.5) - h) / 1.5;
        if (sl > 0.95) continue;
        let t = rnd();
        let kind = G.near[0][0];
        for (const [k, share] of G.near)
          if ((t -= share) < 0) {
            kind = k;
            break;
          }
        if (kind !== 'bush' && field.look1(X, Z).r < HW + 6.5) kind = 'bush';
        const s =
          (G.small || 1) *
          (kind === 'bush' ? 0.8 + rnd() * 1.3 : kind === 'pine' ? 0.8 + rnd() * 0.75 : 0.55 + rnd() * 0.42);
        list.push({ kind, x: X, y: h - 0.25, z: Z, s, sy: kind === 'bush' ? 0.75 : 0.86 + rnd() * 0.24 });
      }
  }
  REAL.leafMat('broad').color.copy(C(look.trees.tint, look.trees.lit ?? 3.3));
  yield 0.8;
  const wood = REAL.grove(renderer, list, {
    sun,
    sky: hemi,
    environment: scene.environment,
    near: low ? 30 : look.trees.full || 56,
    variants: low ? 2 : 4,
    opts: { oak: { h: 7.4, r: 3.5, cards: low ? 0.7 : 1, bark: '#6d5a46' } },
  });
  for (const m of wood.children)
    if (m.material.isShaderMaterial) {
      haze(m.material, 'aAt - cameraPosition');
      m.userData.live = true;
    }
  scene.add(wood);
  yield 0.88;

  /* poles and their wires, signs, the finish */
  const b = new REAL.Batch();
  const dark = REAL.vm('bark', { local: true, tile: 1 });
  const steel = REAL.vm('steel', { rough: 0.55, metal: 0.6 });
  const wires = [];
  const tops = [];
  for (const q of poles) {
    const lean = (rnd() - 0.5) * 0.04;
    b.at(q.x, q.y - 0.4, q.z, q.th, lean, (rnd() - 0.5) * 0.05);
    b.cyl(dark, 0, 4.9, 0, 0.115, 0.16, 9.8, '#8a7156', 9);
    b.box(dark, 0, 9.05, 0, 2.3, 0.12, 0.11, '#7c654e');
    b.box(dark, 0, 8.25, 0, 1.7, 0.11, 0.1, '#7c654e');
    for (const x of [-1.05, -0.45, 0.45, 1.05]) b.cyl(steel, x, 9.2, 0, 0.035, 0.05, 0.16, '#8fa3a0', 6);
    if (rnd() > 0.72) b.cyl(steel, 0.32, 7.5, 0, 0.24, 0.24, 0.8, '#8b9092', 12);
    b.pop();
    const [c, s] = [Math.cos(q.th), Math.sin(q.th)];
    tops.push(
      [
        [-1.05, 8.9],
        [-0.45, 8.9],
        [0.45, 8.9],
        [1.05, 8.9],
        [-0.8, 7.95],
        [0.8, 7.95],
      ].map(([x, y]) => new V3(q.x + c * x, q.y + y, q.z - s * x)),
    );
  }
  for (let i = 1; i < tops.length; i++)
    tops[i].forEach((B, j) => {
      const A = tops[i - 1][j];
      const sag = 0.7 + (j % 3) * 0.22;
      for (let k = 0; k < 10; k++)
        for (const t of [k / 10, (k + 1) / 10])
          wires.push(lerp(A.x, B.x, t), lerp(A.y, B.y, t) - sag * 4 * t * (1 - t), lerp(A.z, B.z, t));
    });
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  const wire = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x15130f }));
  wire.frustumCulled = false;
  scene.add(wire);
  const SG = once('signs', signs);
  const post = (s, d, mat2, w, h, up, turn = 0) => {
    road.pos(s, d, p);
    const y = field.height(p.x, p.z);
    b.at(p.x, y, p.z, road.th(s) + turn);
    b.cyl(steel, 0, up / 2 - 0.2, -0.03, 0.03, 0.03, up + 0.4, '#8a8d8c', 6);
    b.pop();
    const m = new THREE.Mesh(shape(w, h), mat2);
    m.position.set(p.x, y + up, p.z);
    m.rotation.set(0, road.th(s) + turn, w === h ? PI / 4 : 0, 'YXZ');
    m.castShadow = true;
    scene.add(m);
  };
  const plates = {};
  const shape = (w, h) => (plates[`${w}|${h}`] ||= new THREE.PlaneGeometry(w, h).translate(0, 0, 0.012));
  for (const bend of road.bends) {
    if (bend.r > 105) continue;
    const L = bend.side > 0;
    if (bend.from > 60) post(bend.from - 26, HW + 1.35, L ? SG.left : SG.right, 0.78, 0.78, 2.15);
    if (bend.r < 52)
      for (let s = bend.from + 8; s < bend.to + 4; s += 10)
        post(s, (L ? 1 : -1) * (HW + 1.5), L ? SG.chevL : SG.chevR, 0.62, 0.8, 1.35, (L ? 1 : -1) * 0.25);
  }
  const crowd = finishLine(scene, b, road, field, { low });
  const fixed = b.build();
  scene.add(fixed);
  yield 0.92;

  /* birds */
  const flock = birds(look.birds, road);
  scene.add(flock.mesh);

  /* the sun's shadow of the whole country, once */
  const { box } = field;
  const half = Math.max(box.x1 - box.x0, box.z1 - box.z0) / 2 + 420;
  const mid = new V3((box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2);
  dropSun();
  sunMap(renderer, scene, sunDir, {
    x: mid.x,
    z: mid.z,
    half,
    top: road.Y[0] + 260,
    low: -10,
    size: low ? [2048, 1024] : [4096, 4096],
  });
  AIR.sunK.value.w = SPAN;
  yield 0.97;

  const at = new V3();
  const f = new V3();
  const eye = new THREE.Frustum();
  const m4 = new THREE.Matrix4();
  return {
    scene,
    road,
    field,
    look,
    sun,
    sunDir,
    exposure: look.exposure,
    shafts: { dir: sunDir, color: C(S.color), power: look.rays },
    trees: list.length,
    /** Every frame: light and shadow follow the rider at road metre s; far pieces are not drawn. */
    update(camera, s, dt) {
      REAL.tick(dt);
      road.pos(s + SPAN * 0.42, 0, at);
      sun.follow(at.x, at.z, at.y);
      AIR.sunAt.value.copy(at);
      wood.userData.update(camera);
      ground.update(camera);
      crowd.visible = s > road.finish - 420;
      const see = low ? 150 : 300;
      camera.updateMatrixWorld();
      eye.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const cull = (g, far, back = 40) => {
        for (const m of g.children) {
          const { span, ball, shade, near, far: plainer } = m.userData;
          const [a, z] = span;
          const close = z > s - 40 && a < s + (low ? 60 : 110);
          // (what is behind the camera can still throw its shadow into the picture)
          const cast = !!shade && z > s - 30 && a < s + SPAN;
          m.visible =
            z > s - back &&
            a < s + far &&
            (near ? close : plainer ? !close : true) &&
            (cast || eye.intersectsSphere(ball));
          m.castShadow = cast;
        }
      };
      cull(grass, low ? 90 : 190, 24);
      cull(stones, low ? 60 : 110, 16);
      cull(cliffs, see * 2.2, 160);
      flock.update(dt, s, camera);
      camera.getWorldDirection(f);
    },
    dispose() {
      dropSun();
      wood.userData.dispose();
      for (const o of own) o.dispose();
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry && !o.userData.sky) o.geometry.dispose();
        if (o.isLight && o.shadow) o.shadow.dispose();
      });
      scene.environment = null;
    },
  };
}

/** Two poles with a cloth between them, some people who came to watch, and the van that brings you back up. */
function finishLine(scene, b, road, field, { low }) {
  const s = road.finish;
  const wood = REAL.vm('bark', { local: true, tile: 1 });
  const p = new V3();
  const [A, B] = [-1, 1].map((k) => {
    road.pos(s, k * (HW + 1.1), p);
    const y = field.height(p.x, p.z);
    b.at(p.x, y - 0.3, p.z);
    b.cyl(wood, 0, 3, 0, 0.07, 0.09, 6, '#a08a68', 8);
    b.pop();
    return new V3(p.x, road.y(s) + 5.1, p.z);
  });
  const tex = once('finish', () =>
    REAL.canvas(1024, 128, (g, w, h) => {
      g.fillStyle = '#c93a2a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4ecdc';
      g.font = '900 96px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('FINISH', w / 2, h / 2 + 6);
      for (const x of [0, w - 160])
        for (let i = 0; i < 5; i++)
          for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(x + i * 32, j * 32, 32, 32);
    }),
  );
  const len = A.distanceTo(B);
  const g = new THREE.PlaneGeometry(len, 1, 24, 2);
  const q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const t = q.getX(i) / len;
    q.setY(i, q.getY(i) * 0.95 - 0.28 * (1 - 4 * t * t));
    q.setZ(i, Math.sin(t * 9) * 0.09);
  }
  g.computeVertexNormals();
  const cloth = new THREE.Mesh(
    g,
    REAL.patch(new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.85 })),
  );
  cloth.position.copy(A).add(B).multiplyScalar(0.5);
  cloth.rotation.y = road.th(s);
  cloth.castShadow = true;
  scene.add(cloth);
  // people
  const r = mulberry(12);
  const list = [];
  const modes = ['cheer', 'idle', 'cheer', 'hands'];
  for (let i = 0; i < (low ? 8 : 18); i++) {
    const side = i % 3 ? 1 : -1;
    const at = s - 14 + r() * 34;
    road.pos(at, side * (HW + 1.7 + r() * 2.6), p);
    list.push([
      HUMAN.random(),
      modes[i % 4],
      p.x,
      field.height(p.x, p.z),
      p.z,
      road.th(at) + (side > 0 ? -PI / 2 : PI / 2) + (r() - 0.5) * 0.7 + (side > 0 ? 0 : 0),
    ]);
  }
  const crowd = HUMAN.crowd(list, { receive: true });
  scene.add(crowd);
  for (const m of HUMAN.mats) REAL.patch(m, {});
  return crowd;
}

function birds(color, road) {
  const n = 14;
  const g = new THREE.BufferGeometry();
  // two bent wings and a body; the wings beat in the shader
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0.22, 0, 0, -0.2, 0.34, 0, 0.02, 0.34, 0, 0.02, 0, 0, -0.12, 0.72, 0, -0.14, 0, 0, 0.22, -0.34,
        0, 0.02, 0, 0, -0.2, -0.34, 0, 0.02, -0.72, 0, -0.14, 0, 0, -0.12,
      ],
      3,
    ),
  );
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: true });
  m.color.copy(REAL.C(color));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.hbT = REAL.U.time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float hbT;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n{ float a = sin( hbT * 11.0 + float( gl_InstanceID ) * 1.9 ) * 0.55 + 0.15; transformed.y += abs( position.x ) * a; }',
      );
  };
  const mesh = new THREE.InstancedMesh(g, m, n);
  mesh.frustumCulled = false;
  const r = mulberry(4);
  const off = Array.from({ length: n }, () => [(r() - 0.5) * 13, (r() - 0.5) * 3, (r() - 0.5) * 11]);
  const c = new V3(0, -999, 0);
  const v = new V3();
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  let wait = 6;
  let t = 99;
  return {
    mesh,
    update(dt, s) {
      t += dt;
      wait -= dt;
      if (wait < 0) {
        // up from the bushes on the low side, over the road ahead and away
        wait = 15 + Math.random() * 14;
        t = 0;
        const side = Math.random() > 0.4 ? -1 : 1;
        road.pos(s + 85 + Math.random() * 40, side * 24, c);
        const th = road.th(s) + side * (0.7 + Math.random() * 0.7);
        v.set(-Math.sin(th) * 9, 1.7, -Math.cos(th) * 9);
      }
      mesh.visible = t < 14;
      if (!mesh.visible) return;
      Q.setFromAxisAngle(UP, Math.atan2(v.x, v.z));
      off.forEach(([x, y, z], i) => {
        const k = 0.45 + 0.55 * sm(0, 4, t);
        M.makeRotationFromQuaternion(Q).setPosition(
          c.x + v.x * t + x * k + Math.sin(t * 0.9 + i) * 0.7,
          c.y + 2 + v.y * t + y * k,
          c.z + v.z * t + z * k + Math.cos(t * 0.7 + i) * 0.7,
        );
        mesh.setMatrixAt(i, M);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
