// Rocks, cliffs and frozen falls: the sculpted shapes of bake/rocks.mjs, standing where mountain.js put them.
import { GROUND } from './land.js';
import { LIGHT, material } from './light.js';
import { put, room, seal } from './trees.js';

const VERT = /* glsl */ `
in vec3 position; in vec4 normal, aA, aB; in float ao;
uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uLo, uHi;
${GROUND}
out vec3 vW, vN, vP; out float vUp, vSnow, vAo; flat out float vSeed;
void main() {
  vec3 p = mix( uLo, uHi, position ); vP = p;
  mat2 r = mat2( aB.x, - aB.y, aB.y, aB.x );
  vec3 n = normal.xyz; p.xz = r * p.xz; n.xz = r * n.xz; n.y /= aB.z;
  p.y *= aB.z; vW = p * aA.w + aA.xyz; vN = n; vSnow = normal.w * 1.008; vAo = ao; vSeed = aB.w;
  vUp = vW.y - groundH( vec2( vW.x, - vW.z ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1.0 );
}`;
const IN = 'in vec3 vW, vN, vP; in float vUp, vSnow, vAo; flat in float vSeed;';
const ROCK = /* glsl */ `
${IN}
${LIGHT}
void main() {
  vec3 d = vW - uCam; float dist = length( d ); vec3 v = d / dist;
  vec3 n = normalize( vN ), g = n;
  float near = 1.0 - smoothstep( 25.0, 110.0, dist );
  vec4 sn = texture( uSnowT, vW.xz / 2.7 + vW.y * 0.11 );
  float edge = texture( uNoiseT, vW.xz * 0.21 + vW.y * 0.17 ).b;
  float snow = smoothstep( 0.35, 0.65, vSnow + ( sn.b - 0.5 ) * 0.5 );
  vec3 col = vec3( 0.0 ); float s, ao = vAo * vAo * 0.55 + vAo * 0.5;
  // drifts have piled up against its foot
  snow = max( snow, smoothstep( 0.75, 0.05, vUp + ( edge - 0.5 ) * 1.6 ) );
  if ( snow < 0.995 ) {
    vec3 r = rockAt( vW + vSeed * 3.7, n, 5.2, 1.5 );
    if ( near > 0.0 ) { vec3 m = n; r *= mix( 1.0, 0.5 + dot( rockAt( vW.zyx + vSeed, m, 1.35, 1.5 ), vec3( 4.6 ) ), near ); n = normalize( mix( n, m, near * 0.65 ) ); }
    r *= 0.72 + 0.56 * fract( vSeed * 0.618 );
    // powder caught on every little ledge
    float dust = smoothstep( 0.42, 0.72, n.y * 0.75 + ( edge - 0.5 ) * 0.9 + ( sn.b - 0.5 ) * 0.5 ) * 0.85;
    s = lit( vW, g, vUp );
    float nl = dot( n, uSunDir );
    col = r * ( uSun * s * sat( nl ) * 1.1 + skyLight( n ) * ao );
    vec3 h = normalize( uSunDir - v ); col += uSun * s * sat( nl * 3.0 ) * pow( sat( dot( n, h ) ), 22.0 ) * 0.05;
    col = mix( col, snowLit( normalize( n + vec3( 0.0, 0.5, 0.0 ) ), v, s, ao, vW, dist ), dust );
  } else s = lit( vW, g, vUp );
  if ( snow > 0.005 ) {
    vec2 k = ( sn.xy - 0.5 ) * 0.9 + ( texture( uSnowT, vW.xz / 0.9 ).xy - 0.5 ) * 0.6 * near;
    vec3 m = normalize( g - vec3( k.x, 0.0, k.y ) );
    col = mix( col, snowLit( m, v, s, 0.25 + 0.8 * vAo, vW, dist ), snow );
  }
  outC = vec4( inAir( col, vW ), 1.0 );
}`;
const FALL = /* glsl */ `
${IN}
${LIGHT}
void main() {
  vec3 d = vW - uCam; float dist = length( d ); vec3 v = d / dist;
  vec4 a = texture( uNoiseT, vec2( vP.x * 5.0 + vSeed, vP.y * 0.8 ) ), b = texture( uSnowT, vec2( vP.x * 3.0, vP.y * 0.7 + vSeed ) );
  vec3 g = normalize( vN ), n = normalize( g + vec3( a.b - 0.5, ( b.y - 0.5 ) * 0.3, a.a - 0.5 ) * 1.15 );
  float s = lit( vW, g, vUp );
  // light wanders through ice: thin edges bright and green, thick parts deep blue
  float thin = pow( 1.0 - abs( dot( g, v ) ), 1.6 );
  float white = smoothstep( 0.42, 0.75, a.b * 0.6 + b.b * 0.5 );
  float vein = texture( uNoiseT, vec2( ( vP.x + vP.z ) * 3.1 + vSeed, vP.y * 0.22 ) ).a;
  vec3 alb = mix( vec3( 0.12, 0.24, 0.29 ), vec3( 0.6, 0.72, 0.76 ), sat( white * 0.7 + thin * 0.3 + smoothstep( 0.45, 0.7, vein ) * 0.6 ) );
  float nl = dot( n, uSunDir );
  vec3 c = alb * ( uSun * s * sat( nl * 0.65 + 0.35 ) + skyLight( n ) * ( 0.25 + 0.95 * vAo ) * 1.15 );
  c += uSun * s * pow( max( 0.0, dot( v, uSunDir ) ), 3.0 ) * vec3( 0.16, 0.3, 0.3 ) * vAo;
  vec3 r = reflect( v, n ); float fr = 0.05 + 0.95 * pow( 1.0 - sat( - dot( v, n ) ), 5.0 );
  c = mix( c, mix( airCol( r ), uSky * 1.4, sat( r.y * 1.5 ) ) * ( 0.35 + 0.65 * vAo ), min( 0.6, fr ) );
  float q = max( 0.0, dot( r, uSunDir ) ); c += uSun * s * ( pow( q, 90.0 ) * 1.6 + pow( q, 14.0 ) * 0.1 );
  float snow = max( smoothstep( 0.4, 0.7, vSnow + ( b.b - 0.5 ) * 0.5 ), smoothstep( 0.9, 0.0, vUp + ( a.b - 0.5 ) ) );
  c = mix( c, snowLit( g, v, s, 0.3 + 0.75 * vAo, vW, dist ), snow );
  outC = vec4( inAir( c, vW ), 1.0 );
}`;

/** One sculpted shape at one level of detail, with room for `max` of them. */
function shape(files, id, max) {
  const p = files[`${id}.pos`];
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.data, 3, true));
  g.setAttribute('normal', new THREE.BufferAttribute(files[`${id}.nor`].data, 4, true));
  g.setAttribute('ao', new THREE.BufferAttribute(files[`${id}.ao`].data, 1, true));
  g.setIndex(new THREE.BufferAttribute(files[`${id}.idx`].data, 1));
  return { g, r: room(g, max), lo: new THREE.Vector3(...p.lo), hi: new THREE.Vector3(...p.hi) };
}

export function makeRocks(M, lay, files) {
  const ground = { uH: lay.uH, uFH: lay.uFH };
  const meshes = [];
  const casts = [];
  const kinds = { stone: [], crag: [], wall: [] };
  for (let i = 0; files[`rock${i}.0.pos`]; i++) kinds[files[`rock${i}.0.pos`].kind].push(i);
  const CV = VERT.replace(
    'projectionMatrix * viewMatrix * vec4( vW, 1.0 )',
    'uShM * vec4( vW, 1.0 )',
  ).replace('uniform vec3 uLo, uHi;', 'uniform vec3 uLo, uHi; uniform mat4 uShM;');
  const add = (id, frag, levels, max) => {
    const out = [];
    for (let l = 0; l < levels; l++) {
      const q = shape(files, `${id}.${l}`, max);
      const u = { ...ground, uLo: { value: q.lo }, uHi: { value: q.hi } };
      const mesh = new THREE.Mesh(q.g, material(VERT, frag, u));
      mesh.frustumCulled = false;
      meshes.push(mesh);
      out.push(q.r);
      if (l === 1) {
        const g = new THREE.InstancedBufferGeometry();
        for (const a of ['position', 'normal', 'ao']) g.setAttribute(a, q.g.attributes[a]);
        g.setIndex(q.g.index);
        const c = new THREE.Mesh(
          g,
          material(CV, `${IN}\nvoid main() { outC = vec4( 1.0 ); }`, u, { side: THREE.DoubleSide }),
        );
        c.frustumCulled = false;
        casts.push(c);
        out.cast = room(g, 60);
      }
    }
    return out;
  };
  const rock = Object.values(kinds)
    .flat()
    .sort((a, b) => a - b)
    .map((i) => add(`rock${i}`, ROCK, 3, 150));
  const fall = [0, 1, 2].map((i) => add(`fall${i}`, FALL, 2, 12));
  const place = (o, ry, tall) => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    o.lay = (a, b, k) => {
      a[k] = o.x;
      a[k + 1] = o.y;
      a[k + 2] = o.z;
      a[k + 3] = o.size;
      b[k] = c;
      b[k + 1] = s;
      b[k + 2] = tall;
      b[k + 3] = o.v;
    };
  };
  for (const o of M.rocks) {
    const list = kinds[o.kind];
    o.set = rock[list[o.v % list.length]];
    place(o, o.ry, o.tall);
  }
  for (const o of M.falls) {
    o.set = fall[o.v % 3];
    place(o, o.ry, 1);
  }
  const lists = [...rock, ...fall].flatMap((s) => [...s, s.cast]);
  return {
    meshes,
    casts,
    update(eye, fwd, box) {
      for (const l of lists) l.n = 0;
      for (const o of [...M.rocks, ...M.falls]) {
        const dx = o.x - eye.x;
        const dz = o.z - eye.z;
        const size = o.size;
        if (box && box(o.x, o.y, o.z, size * 0.7)) put(o.set.cast, o);
        const on = dx * fwd.x + dz * fwd.z + size * 0.5;
        if (on < 0 || Math.abs(dx * fwd.z - dz * fwd.x) > on * fwd.w + size) continue;
        const d = Math.hypot(dx, o.y - eye.y, dz) - size * 0.5;
        if (d > 60 + size * 95) continue;
        const l = d < 9 + size * 2.4 ? 0 : d < 26 + size * 9 ? 1 : 2;
        put(o.set[Math.min(l, o.set.length - 1)], o);
      }
      for (const l of lists) seal(l);
    },
    dispose() {
      for (const m of [...meshes, ...casts]) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
