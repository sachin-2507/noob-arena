// Pines under snow. Each is grown branch by branch: a spray of twigs, a fringe of twigs hanging below it, and a
// lumpy load of snow on top. Far away a tree is a picture of itself, taken from eight sides while the game loads.
import { makeNoise, rng } from './noise.js';
import { GROUND } from './land.js';
import { LIGHT, material } from './light.js';

const KINDS = [
  { r: 0.17, whorls: 25, per: 6, droop: 0.5, snow: 1, seed: 1 },
  { r: 0.125, whorls: 27, per: 5, droop: 0.7, snow: 1.1, seed: 2 },
  { r: 0.2, whorls: 21, per: 6, droop: 0.42, snow: 0.85, seed: 3, gaps: 0.2 },
  { r: 0.235, whorls: 17, per: 7, droop: 0.36, snow: 1.25, seed: 4 },
];
const ART = 0.36; // half the width of a far picture, for a tree 1 high

function grow(kind, lod) {
  const R = rng(kind.seed * 71);
  const N = makeNoise(kind.seed + 40);
  const pos = [];
  const nor = [];
  const tex = []; // across, up, what it is (0 bark, 1 needles, 2 snow), how open it stands
  const idx = [];
  const v = (x, y, z, nx, ny, nz, u, w, k, ao) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    pos.push(x, y, z);
    nor.push(nx / l, ny / l, nz / l);
    tex.push(u, w, k, ao);
    return pos.length / 3 - 1;
  };
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  // the trunk, leaning a little
  const lean = (y) => [0.012 * N.n2(y * 2.2, 1), 0.012 * N.n2(y * 2.2, 7)];
  const sides = lod ? 4 : 7;
  const rings = lod ? 3 : 6;
  for (let j = 0; j <= rings; j++) {
    const y = -0.04 + (1.02 * j) / rings;
    const r = 0.0125 * (1 - y * 0.94) + (j ? 0 : 0.007);
    const [lx, lz] = lean(y);
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * 6.2832;
      v(
        lx + Math.cos(a) * r,
        y,
        lz + Math.sin(a) * r,
        Math.cos(a),
        0.1,
        Math.sin(a),
        i / sides,
        y * 6,
        0,
        0.5,
      );
    }
  }
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < sides; i++) {
      const a = j * (sides + 1) + i;
      quad(a, a + sides + 1, a + sides + 2, a + 1);
    }
  const whorls = lod ? Math.round(kind.whorls * 0.62) : kind.whorls;
  const per = lod ? kind.per - 1 : kind.per;
  const wide = lod ? 1.42 : 1;
  for (let w = 0; w < whorls; w++) {
    const f = (w + 0.5) / whorls;
    const y0 = 0.055 + 0.925 * f ** 0.93;
    // a spire: widest low down, never quite even
    const out = kind.r * (1 - f) ** 0.8 * (0.86 + 0.3 * N.n2(w * 0.9, 3)) + 0.012;
    for (let b = 0; b < per; b++) {
      if (kind.gaps && R() < kind.gaps) continue;
      const a = ((b + 0.5 * (w & 1)) / per) * 6.2832 + (R() - 0.5) * 0.7;
      const L = out * (0.78 + 0.46 * R());
      const y = y0 + (R() - 0.5) * 0.02;
      const [lx, lz] = lean(y);
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const drop = kind.droop * L * (0.75 + 0.5 * R()) * (1.15 - 0.6 * f);
      const seg = lod ? 2 : 3;
      // out along the branch: up a touch, then bending down under the load, the tip lifting again
      const at = (t) => {
        const d = L * t;
        const h = y + 0.12 * L * t - drop * t * t + 0.16 * drop * t ** 4;
        return [lx + cx * d, h, lz + cz * d];
      };
      const W = L * 0.34 * wide + 0.006;
      const open = (t) => 0.22 + 0.78 * Math.min(1, t * 1.15) * (0.75 + 0.25 * f);
      let was = null;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        const [x, h, z] = at(t);
        const e = W * (i === seg ? 0.8 : 1);
        const row = [
          v(
            x - cz * e,
            h - e * 0.34,
            z + cx * e,
            cx * 0.5 - cz * 0.55,
            0.75,
            cz * 0.5 + cx * 0.55,
            t,
            0.985,
            1,
            open(t),
          ),
          v(x, h + e * 0.06, z, cx * 0.5, 0.85, cz * 0.5, t, 0.75, 1, open(t)),
          v(
            x + cz * e,
            h - e * 0.34,
            z - cx * e,
            cx * 0.5 + cz * 0.55,
            0.75,
            cz * 0.5 - cx * 0.55,
            t,
            0.515,
            1,
            open(t),
          ),
        ];
        if (was) {
          quad(was[0], row[0], row[1], was[1]);
          quad(was[1], row[1], row[2], was[2]);
        }
        was = row;
      }
      // the fringe hangs from it, turned a little so that it shows from every side
      const hang = L * 0.52 + 0.01;
      const sway = (R() - 0.5) * 0.5;
      was = null;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        const [x, h, z] = at(t);
        const q = hang * (1 - 0.35 * t);
        const row = [
          v(x, h + 0.004, z, cx * 0.8, 0.45, cz * 0.8, t, 0.482, 1, open(t) * 0.85),
          v(x - cz * sway * q, h - q, z + cx * sway * q, cx, 0.05, cz, t, 0.015, 1, open(t) * 0.62),
        ];
        if (was) quad(was[0], was[1], row[1], row[0]);
        was = row;
      }
      // side twigs: smaller sprays that fork off and droop
      if (!lod)
        for (const [t0, sg] of [
          [0.3, 1],
          [0.42, -1],
          [0.62, 1],
          [0.74, -1],
        ]) {
          const [x, h, z] = at(t0);
          const turn = sg * (0.75 + 0.35 * R());
          const [tx, tz] = [
            cx * Math.cos(turn) - cz * Math.sin(turn),
            cz * Math.cos(turn) + cx * Math.sin(turn),
          ];
          const l = L * (0.5 - 0.18 * t0) * (0.8 + 0.5 * R());
          const w2 = l * 0.36;
          const dip = l * (0.3 + 0.45 * R());
          was = null;
          for (let i = 0; i <= 2; i++) {
            const t = i / 2;
            const [px, py, pz] = [x + tx * l * t, h - dip * t * t - 0.002, z + tz * l * t];
            const row = [
              v(
                px - tz * w2,
                py - w2 * 0.45,
                pz + tx * w2,
                tx * 0.4 - tz * 0.5,
                0.75,
                tz * 0.4 + tx * 0.5,
                t,
                0.985,
                1,
                open(t0) * 0.8,
              ),
              v(
                px + tz * w2,
                py - w2 * 0.45,
                pz - tx * w2,
                tx * 0.4 + tz * 0.5,
                0.75,
                tz * 0.4 - tx * 0.5,
                t,
                0.515,
                1,
                open(t0) * 0.8,
              ),
            ];
            if (was) quad(was[0], row[0], row[1], was[1]);
            was = row;
          }
        }
      // snow: clumps heaped along the top, big ones near the trunk, crumbs at the tip, some branches shaken bare
      const load = kind.snow * (R() < 0.2 ? 0.3 : 0.62 + 0.55 * R());
      const clumps = lod ? 3 : 6;
      for (let k = 0; k < clumps; k++) {
        const t = (k + 0.55 + (R() - 0.5) * 0.7) / clumps;
        if (R() < 0.22) continue;
        const [x, h, z] = at(Math.min(0.97, t));
        const big = load * (0.7 + 0.6 * R()) * (1.12 - 0.42 * t);
        const ra = (L / clumps) * 1.15 * big + 0.003; // along the branch
        const rc = W * 0.46 * big + 0.003; // across it
        const rh = (Math.min(ra, rc) * 0.46 + 0.003) * (0.8 + 0.5 * R());
        const off = (R() - 0.5) * W * 0.95;
        const [ox, oz] = [x - cz * off, z + cx * off];
        const dn = -Math.abs(off) * 0.34;
        const segs = lod ? 5 : 8;
        const rings = lod ? 2 : 3;
        const sd = w * 13.7 + b * 5.1 + k * 2.3;
        const tilt = -drop * 2 * t * 0.55; // lies along the bend of the branch
        const o = pos.length / 3;
        const lump = (a, e) => 1 + 0.42 * N.n3(Math.cos(a) * 1.5 + sd, Math.sin(a) * 1.5, e * 1.7 + sd * 0.3);
        v(ox, h + dn + rh * lump(0, 1.5) + 0.002, oz, 0, 1, 0, 0, 0, 2, Math.min(1, open(t) + 0.2));
        for (let j = 1; j <= rings; j++) {
          const e = (j / rings) * 1.95; // from the top down, tucked under at the rim
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * 6.2832 + j * 0.35;
            const m = lump(a, 1.6 - e);
            const [u, c, y] = [
              Math.sin(e) * Math.cos(a) * ra * m,
              Math.sin(e) * Math.sin(a) * rc * m,
              Math.cos(e) * rh * (0.75 + 0.25 * m),
            ];
            const n1 = Math.sin(e) * Math.cos(a) + (m - 1) * 0.6;
            const n2 = Math.sin(e) * Math.sin(a) - (m - 1) * 0.5;
            v(
              ox + cx * u - cz * c,
              h + dn + y + (tilt * u) / L - Math.abs(c) * 0.22 + 0.002,
              oz + cz * u + cx * c,
              cx * n1 - cz * n2,
              Math.cos(e) * 0.95 + 0.12,
              cz * n1 + cx * n2,
              a,
              e,
              2,
              Math.min(1, open(t) + 0.12) * (j === rings ? 0.5 : j === rings - 1 && rings > 2 ? 0.86 : 1),
            );
          }
        }
        for (let i = 0; i < segs; i++) {
          const i2 = (i + 1) % segs;
          idx.push(o, o + 1 + i2, o + 1 + i);
          for (let j = 0; j < rings - 1; j++) {
            const p = o + 1 + j * segs;
            quad(p + i, p + i2, p + segs + i2, p + segs + i);
          }
        }
      }
    }
  }
  // a cap on the very top
  {
    const [lx, lz] = lean(1);
    const c = v(lx, 1.012, lz, 0, 1, 0, 0, 0, 2, 1);
    const first = c + 1;
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * 6.2832;
      v(lx + Math.cos(a) * 0.008, 0.985, lz + Math.sin(a) * 0.008, Math.cos(a), 0.5, Math.sin(a), 0, 0, 2, 1);
      if (i) idx.push(c, first + i, first + i - 1);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute(
    'normal',
    new THREE.BufferAttribute(
      Int8Array.from(nor, (x) => x * 127),
      3,
      true,
    ),
  );
  g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(tex), 4));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : idx);
  return g;
}

/** Room for `max` things in a shape; returns the two lists that say where each one is and how it is turned. */
export function room(g, max) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aA', a);
  g.setAttribute('aB', b);
  g.instanceCount = 0;
  return { a, b, max, n: 0, g };
}
export const put = (r, t) => {
  if (r.n >= r.max) return;
  t.lay(r.a.array, r.b.array, r.n++ * 4);
};
export const seal = (r) => {
  r.g.instanceCount = r.n;
  if (!r.n) return;
  for (const q of [r.a, r.b]) {
    q.updateRange.count = r.n * 4;
    q.needsUpdate = true;
  }
};

const VERT = /* glsl */ `
in vec3 position, normal; in vec4 aT, aA, aB;
uniform mat4 viewMatrix, projectionMatrix; uniform float uTime; uniform vec3 uCam; uniform vec4 uFade;
${GROUND}
out vec3 vW, vN; out vec4 vT; out float vUp, vFade;
void main() {
  vec3 p = position; mat2 r = mat2( aB.x, - aB.y, aB.y, aB.x );
  p.xz = r * p.xz; vec3 n = normal; n.xz = r * n.xz;
  p *= vec3( aB.z, 1.0, aB.z ) * aA.w;
  if ( aT.z == 1.0 ) { float s = sin( uTime * 1.7 + aA.x + position.y * 9.0 ) * 0.02 + sin( uTime * 4.3 + aA.z + position.x * 40.0 ) * 0.006; p.xz += s * aT.x * aT.x; p.y += s * 0.6 * aT.x; }
  vW = p + aA.xyz; vN = n; vT = aT;
  vUp = vW.y - groundH( vec2( vW.x, - vW.z ) );
  float d = distance( aA.xyz, uCam );
  // (coming in: below zero. The one going out keeps just the dots that the one coming in leaves free)
  float in_ = smoothstep( uFade.x, uFade.y, d ); vFade = in_ < 0.999 ? - in_ : 1.0 - smoothstep( uFade.z, uFade.w, d );
  gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1.0 );
}`;
/** How a bit of a tree looks in the light: used close up and for the far pictures. */
const LOOK = /* glsl */ `
vec3 treeCol( vec3 alb, vec3 n, vec3 v, float kind, float ao, float s, vec3 w, float dist ) {
  if ( kind > 1.5 ) { vec3 c = snowLit( n, v, s, ao, w, max( dist, 30.0 ) ); float t = pow( max( 0.0, dot( v, uSunDir ) ), 6.0 ); return c + uSun * s * t * 0.1; }
  float nl = dot( n, uSunDir );
  vec3 c = alb * ( uSun * s * sat( nl * 0.7 + 0.3 ) + skyLight( n ) * ao * 1.15 );
  // needles against the sun light up at their edges
  if ( kind > 0.5 ) c += uSun * s * pow( max( 0.0, dot( v, uSunDir ) ), 6.0 ) * alb * vec3( 1.1, 0.95, 0.6 ) * 0.6;
  return c;
}`;
const FRAG = /* glsl */ `
in vec3 vW, vN; in vec4 vT; in float vUp, vFade;
${LIGHT}
uniform sampler2D uNeedle;
${LOOK}
void main() {
  float a = 1.0, kind = vT.z;
  vec3 n = normalize( vN ), alb = vec3( 0.075, 0.055, 0.046 );
  vec3 d = vW - uCam; float dist = length( d ); vec3 v = d / dist;
  if ( vFade < 0.999 ) { float q = ign( gl_FragCoord.xy + 3.0 ); if ( vFade <= 0.0 ? - vFade <= 1.0 - q : vFade <= q ) discard; }
  if ( kind == 1.0 ) {
    vec4 t = texture( uNeedle, vT.xy );
    float lod = max( 0.0, log2( max( length( dFdx( vT.xy ) ), length( dFdy( vT.xy ) ) ) * 1024.0 ) );
    a = clamp( ( t.a * ( 1.0 + lod * 0.28 ) - 0.42 ) / max( fwidth( t.a ), 0.12 ) + 0.5, 0.0, 1.0 );
    if ( a < 0.06 ) discard;
    alb = t.rgb * t.rgb;
    if ( dot( n, v ) > 0.0 ) n = normalize( n - v * dot( n, v ) * 1.4 );
    // rime on the upper needles
    float rime = smoothstep( 0.45, 0.8, texture( uNoiseT, vW.xz * 0.8 + vW.y * 0.6 ).b + n.y * 0.16 ) * 0.16;
    alb = mix( alb * 0.52, vec3( 0.55, 0.6, 0.68 ), rime );
  } else if ( kind > 1.5 ) {
    vec4 t = texture( uSnowT, vW.xz * 0.55 + vW.y * 0.4 ), f = texture( uSnowT, vW.zy * 1.6 );
    vec2 g = ( t.xy - 0.5 ) * 0.9 + ( f.xy - 0.5 ) * 0.7; vec3 e = normalize( cross( n, vec3( 0.0, 0.3, 1.0 ) ) );
    n = normalize( n - e * g.x - cross( e, n ) * g.y );
  } else { float b = texture( uRockT, vec2( vT.x * 1.0, vT.y * 1.2 ) ).b; alb *= 0.4 + 1.3 * b; }
  float s = lit( vW, n, vUp );
  vec3 c = treeCol( alb, n, v, kind, vT.w, s, vW, dist );
  outC = vec4( inAir( c, vW ), a );
}`;
const CAST = /* glsl */ `
in vec3 vW, vN; in vec4 vT; in float vUp, vFade; uniform sampler2D uNeedle;
void main() { if ( vT.z == 1.0 && texture( uNeedle, vT.xy ).a < 0.45 ) discard; outC = vec4( 1.0 ); }`;

export function makeTrees(P, renderer, M, lay, needle, { near = 36, mid = 104, far = 5000 } = {}) {
  needle.wrapS = needle.wrapT = THREE.ClampToEdgeWrapping;
  needle.generateMipmaps = true;
  needle.minFilter = THREE.LinearMipmapLinearFilter;
  needle.anisotropy = 4;
  const uNeedle = { value: needle };
  const ground = { uH: lay.uH, uFH: lay.uFH };
  const shapes = KINDS.map((k) => [grow(k, 0), grow(k, 1)]);

  // ---- pictures for far away: colour and cover, then which way it faces and what it is
  const [CW, CH] = [128, 256];
  const art = [0, 1].map(() => {
    const t = P.target(CW * 8, CH * KINDS.length, {
      depthBuffer: true,
      samples: 4,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: true,
      anisotropy: 2,
    });
    return t;
  });
  {
    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-ART, ART, 1.03, -0.05, -2, 2);
    const m = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: `precision highp float; in vec3 position, normal; in vec4 aT; uniform mat4 projectionMatrix; uniform float yaw; out vec3 vN; out vec4 vT;
void main() { mat2 r = mat2( cos( yaw ), - sin( yaw ), sin( yaw ), cos( yaw ) ); vec3 p = position; p.xz = r * p.xz; vN = normal; vN.xz = r * vN.xz; vT = aT; p.y += p.z * 0.12; gl_Position = projectionMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: `precision highp float; precision highp sampler2D; in vec3 vN; in vec4 vT; uniform sampler2D uNeedle; uniform float which; out vec4 outC;
void main() { vec3 n = normalize( vN ); vec3 c = vec3( 0.27, 0.23, 0.21 ); float a = 1.0; if ( vT.z == 1.0 ) { vec4 t = texture( uNeedle, vT.xy ); a = smoothstep( 0.2, 0.5, t.a ); if ( a < 0.1 ) discard; c = t.rgb; if ( n.z < 0.0 ) n.z = - n.z * 0.4; }
  if ( vT.z > 1.5 ) c = vec3( 1.0 );
  outC = which < 0.5 ? vec4( c, a ) : vec4( n * 0.5 + 0.5, vT.w ); }`,
      uniforms: { uNeedle, yaw: { value: 0 }, which: { value: 0 } },
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(shapes[0][0], m);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    art.forEach((t, w) => {
      m.uniforms.which.value = w;
      renderer.setRenderTarget(t);
      if (w) renderer.setClearColor(0x8080ff, 1);
      else renderer.setClearColor(0x3c4a3c, 0);
      renderer.clear();
      KINDS.forEach((k, j) => {
        const g = shapes[j][0];
        const plain = new THREE.BufferGeometry();
        for (const a of ['position', 'normal', 'aT']) plain.setAttribute(a, g.attributes[a]);
        plain.setIndex(g.index);
        mesh.geometry = plain;
        for (let i = 0; i < 8; i++) {
          m.uniforms.yaw.value = (i / 8) * Math.PI * 2;
          t.viewport.set(i * CW, j * CH, CW, CH);
          renderer.setRenderTarget(t);
          renderer.render(scene, cam);
        }
      });
    });
    renderer.setRenderTarget(null);
    renderer.autoClear = auto;
    m.dispose();
  }

  // ---- the trees themselves
  for (const t of M.trees) {
    t.k = t.h < 5.8 ? 3 : t.v % 3;
    t.c = Math.cos(t.ry);
    t.n = Math.sin(t.ry);
    t.fat = 0.88 + ((t.v * 7) % 13) / 40;
    t.lay = (a, b, o) => {
      a[o] = t.x;
      a[o + 1] = t.y;
      a[o + 2] = t.z;
      a[o + 3] = t.h;
      b[o] = t.c;
      b[o + 1] = t.n;
      b[o + 2] = t.fat;
      b[o + 3] = t.v;
    };
  }
  const meshes = [];
  const casts = [];
  const fades = [
    { value: new THREE.Vector4(-2, -1, near - 1.5, near) },
    { value: new THREE.Vector4(near - 1.5, near, mid - 4, mid) },
  ];
  const levels = [0, 1].map((l) => {
    const m = material(
      VERT,
      FRAG,
      {
        ...ground,
        uNeedle,
        uFade: fades[l],
      },
      { side: THREE.DoubleSide, alphaToCoverage: true },
    );
    return shapes.map((s) => {
      const r = room(s[l], l ? 420 : 90);
      const mesh = new THREE.Mesh(s[l], m);
      mesh.frustumCulled = false;
      meshes.push(mesh);
      return r;
    });
  });
  const castM = material(
    VERT.replace('projectionMatrix * viewMatrix * vec4( vW, 1.0 )', 'uShM * vec4( vW, 1.0 )').replace(
      'uniform vec4 uFade;',
      'uniform vec4 uFade; uniform mat4 uShM;',
    ),
    CAST,
    { ...ground, uNeedle, uFade: { value: new THREE.Vector4(-2, -1, 1e6, 1e7) } },
    { side: THREE.DoubleSide },
  );
  const shade = shapes.map((s) => {
    const g = new THREE.InstancedBufferGeometry();
    for (const a of ['position', 'normal', 'aT']) g.setAttribute(a, s[1].attributes[a]);
    g.setIndex(s[1].index);
    const mesh = new THREE.Mesh(g, castM);
    mesh.frustumCulled = false;
    casts.push(mesh);
    return room(g, 160);
  });

  // ---- and the far ones: every tree of the mountain, all the time; the card hides those that are near
  const woods = M.farWoods(far);
  const all = [
    ...M.trees.map((t) => [t.x, t.y, t.z, t.h * 1, t.k, t.ry, t.fat]),
    ...woods.map((t) => [t.x, t.y, t.z, t.h, t.v % 3, t.v, 1]),
  ];
  const fg = new THREE.InstancedBufferGeometry();
  fg.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3),
  );
  fg.setIndex([0, 1, 2, 0, 2, 3]);
  fg.setAttribute(
    'aA',
    new THREE.InstancedBufferAttribute(Float32Array.from(all.flatMap((t) => t.slice(0, 4))), 4),
  );
  fg.setAttribute(
    'aB',
    new THREE.InstancedBufferAttribute(Float32Array.from(all.flatMap((t) => t.slice(4))), 3),
  );
  fg.instanceCount = all.length;
  const farM = material(
    /* glsl */ `
in vec3 position; in vec4 aA; in vec3 aB; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; uniform vec4 uFade;
${GROUND}
out vec3 vW, vR, vF; out vec2 vT; out float vUp, vFade;
void main() {
  vec3 to = uCam - aA.xyz; float d = length( to ); vec2 f = normalize( to.xz );
  vFade = smoothstep( uFade.x, uFade.y, d );
  if ( vFade <= 0.0 || d > 4200.0 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }
  vR = vec3( f.y, 0.0, - f.x ); vF = vec3( f.x, 0.0, f.y );
  vec3 p = aA.xyz + vR * position.x * ${ART} * aB.z * aA.w + vec3( 0.0, ( position.y * 1.08 - 0.05 ) * aA.w, 0.0 );
  // which of the eight pictures: how the tree is turned, seen from here
  float turn = ( aB.y + atan( f.x, f.y ) ) / 6.2832; float i = mod( floor( turn * 8.0 + 0.5 ), 8.0 );
  vT = vec2( ( i + position.x * 0.492 + 0.5 ) / 8.0, ( aB.x + position.y * 0.992 + 0.004 ) / ${KINDS.length}.0 );
  vW = p; vUp = p.y - groundH( vec2( p.x, - p.z ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`,
    /* glsl */ `
in vec3 vW, vR, vF; in vec2 vT; in float vUp, vFade;
${LIGHT}
uniform sampler2D uArt, uArtN;
${LOOK}
void main() {
  if ( vFade < 0.999 && vFade <= 1.0 - ign( gl_FragCoord.xy + 3.0 ) ) discard;
  vec4 t = texture( uArt, vT ); float a = clamp( ( t.a - 0.36 ) / max( fwidth( t.a ), 0.18 ) + 0.5, 0.0, 1.0 ); if ( a < 0.06 ) discard;
  vec4 q = texture( uArtN, vT ); vec3 k = q.xyz * 2.0 - 1.0; vec3 n = normalize( vR * k.x + vec3( 0.0, k.y, 0.0 ) + vF * k.z );
  vec3 d = vW - uCam; float dist = length( d ); vec3 v = d / dist;
  float white = smoothstep( 0.45, 0.85, min( t.r, t.b ) );
  float s = lit( vW, n, vUp );
  vec3 c = mix( treeCol( t.rgb * t.rgb, n, v, 1.0, q.a, s, vW, dist ), treeCol( t.rgb, n, v, 2.0, q.a, s, vW, dist ), white );
  outC = vec4( inAir( c, vW ), a );
}`,
    {
      ...ground,
      uArt: { value: art[0].texture },
      uArtN: { value: art[1].texture },
      uFade: { value: new THREE.Vector4(mid - 4, mid, 0, 0) },
    },
    { side: THREE.DoubleSide, alphaToCoverage: true },
  );
  const farMesh = new THREE.Mesh(fg, farM);
  farMesh.frustumCulled = false;
  meshes.push(farMesh);

  const zs = M.trees; // from the top of the mountain down
  const from = (z) => {
    let a = 0;
    let b = zs.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (zs[m].z > z) a = m + 1;
      else b = m;
    }
    return a;
  };
  return {
    meshes,
    casts,
    art,
    /** How far the fine and the plainer trees reach before the pictures take over. */
    reach(n, m) {
      near = n;
      mid = m;
      fades[0].value.set(-2, -1, n - 1.5, n);
      fades[1].value.set(n - 1.5, n, m - 4, m);
      farM.uniforms.uFade.value.set(m - 4, m, 0, 0);
    },
    /** Picks who is drawn how, from the eye; and who throws a sharp shadow (inside `box`, see world.js). */
    update(eye, fwd, box) {
      for (const l of [...levels.flat(), ...shade]) l.n = 0;
      for (let i = from(eye.z + mid + 4); i < zs.length; i++) {
        const t = zs[i];
        const dz = t.z - eye.z;
        if (dz < -mid - 4) break;
        const dx = t.x - eye.x;
        const d2 = dx * dx + dz * dz;
        if (d2 > (mid + 2) ** 2) continue;
        if (box && box(t.x, t.y + t.h * 0.5, t.z, t.h * 0.55)) put(shade[t.k], t);
        // (behind you or out at the sides: nothing to draw)
        const on = dx * fwd.x + dz * fwd.z + 3;
        if (on < 0 || Math.abs(dx * fwd.z - dz * fwd.x) > on * fwd.w + t.h * 0.3 + 1) continue;
        const d = Math.hypot(dx, t.y - eye.y, dz);
        if (d < near) put(levels[0][t.k], t);
        if (d > near - 1.5 && d < mid) put(levels[1][t.k], t);
      }
      for (const l of [...levels.flat(), ...shade]) seal(l);
    },
    dispose() {
      for (const s of shapes.flat()) s.dispose();
      for (const c of casts) c.geometry.dispose();
      fg.dispose();
      for (const t of art) t.dispose();
      for (const m of [...meshes, ...casts]) m.material.dispose();
    },
  };
}
