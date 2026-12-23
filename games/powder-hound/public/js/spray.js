// Snow in the air: the plumes a board throws up, lumps and glitter in them, the smoke that wind draws over the
// ground, what falls out of a tree when you brush it, and the flakes that drift past the eye.
import { GROUND } from './land.js';
import { LIGHT, material } from './light.js';

const F = 13; // numbers for each bit: x y z, vx vy vz, age, life, size, growth, thickness, kind, seed
export function makeSpray(P, lay, M, { puffs = 620, bits = 800, flakes = 900 } = {}) {
  const ground = { uH: lay.uH, uFH: lay.uFH };
  const art = P.puffs(1024);
  const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
  const make = (max) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    g.setAttribute('aA', a);
    g.setAttribute('aB', b);
    g.instanceCount = 0;
    return { g, a, b, d: new Float32Array(max * F), n: 0, max };
  };
  const soft = make(puffs);
  const hard = make(bits);
  const over = {
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  };
  const uPuff = { value: art };
  const uMe = { value: new THREE.Vector3() }; // the one to be seen
  // is this point in the sun? (worked out at the corners: a puff is soft anyway)
  const SUNNY = `uniform sampler2D uShade; uniform vec4 uShadeBox;
float sunny( vec3 w, float up ) { vec4 h = texture( uShade, ( vec2( w.x, - w.z ) - uShadeBox.xy ) * uShadeBox.zw ); return smoothstep( -0.6, 1.2, up - h.r ) * smoothstep( -0.8, 1.6, up - h.g + 0.3 ); }`;
  const softM = material(
    /* glsl */ `
in vec3 position; in vec4 aA, aB; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam, uMe;
${GROUND}${SUNNY}
out vec3 vW; out vec2 vT, vQ; out float vA, vS, vUp, vRot;
void main() {
  float c = cos( aB.x ), s = sin( aB.x ); vec2 q = mat2( c, s, - s, c ) * position.xy;
  vec3 r = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), u = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
  vW = aA.xyz + ( r * q.x + u * q.y ) * aA.w; vQ = q;
  float k = floor( aB.z ); vT = ( vec2( mod( k, 4.0 ), floor( k / 4.0 ) ) + position.xy * 0.485 + 0.5 ) / 4.0;
  vA = aB.y * smoothstep( 0.35, 1.7, distance( uCam, aA.xyz ) - aA.w * 0.3 ); vRot = aB.x;
  // however thick it gets, the rider can be made out: powder right in the line of sight is thinner
  vec3 e = uMe - uCam; float l = clamp( dot( aA.xyz - uCam, e ) / dot( e, e ), 0.0, 1.0 );
  vA *= mix( 0.12, 1.0, max( smoothstep( 0.0, 0.7 + aA.w * 0.42, distance( aA.xyz, uCam + e * l ) ), smoothstep( 0.97, 1.1, dot( aA.xyz - uCam, e ) / dot( e, e ) ) ) );
  float gy = groundH( vec2( vW.x, - vW.z ) ); vUp = vW.y - gy; vS = sunny( vW, max( vUp, 0.0 ) + 0.4 );
  gl_Position = projectionMatrix * viewMatrix * vec4( vW, 1.0 );
}`,
    /* glsl */ `
in vec3 vW; in vec2 vT, vQ; in float vA, vS, vUp, vRot; uniform sampler2D uPuff; uniform mat4 viewMatrix;
${LIGHT}
void main() {
  vec4 t = texture( uPuff, vT ); float a = t.r * t.r * vA * smoothstep( -0.12, 0.35, vUp ); if ( a < 0.004 ) discard;
  vec3 v = normalize( vW - uCam );
  vec2 q = t.gb * 2.0 - 1.0; float c = cos( vRot ), s = sin( vRot ); q = mat2( c, s, - s, c ) * q;
  vec3 r = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), u = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
  vec3 n = normalize( r * q.x + u * q.y - v * 0.55 );
  float g = max( 0.0, dot( v, uSunDir ) );
  // light goes a long way through powder: bright where it is thin and the sun stands behind it
  float thin = 1.0 - t.r;
  vec3 white = mix( uSun, vec3( dot( uSun, vec3( 0.3, 0.5, 0.2 ) ) ), uSun.r > uSun.b ? 0.45 : 0.0 ) * ( uSun.r > uSun.b ? vec3( 1.0 ) : vec3( 0.72, 0.86, 1.05 ) );
  vec3 col = white * vS * ( 0.16 + 0.3 * sat( dot( n, uSunDir ) * 0.5 + 0.5 ) + ( 0.3 + thin ) * ( 0.5 * pow( g, 4.0 ) + 0.9 * pow( g, 24.0 ) ) );
  col += skyLight( normalize( n + vec3( 0.0, 1.1, 0.0 ) ) ) * ( 0.8 + 0.4 * t.a ) + white * vS * 0.08;
  a = min( a, 0.94 );
  outC = vec4( inAir( col, vW ) * a, a );
}`,
    { ...ground, uPuff, uMe },
    over,
  );
  const hardM = material(
    /* glsl */ `
in vec3 position; in vec4 aA, aB; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam; uniform float uTime;
${GROUND}${SUNNY}
out vec3 vW; out vec2 vQ; out float vA, vS, vK;
void main() {
  // streaked along the way it flies
  vec4 c = viewMatrix * vec4( aA.xyz, 1.0 ); vec2 d = ( mat3( viewMatrix ) * aB.xyz ).xy; float l = length( d ); d = l > 0.01 ? d / l : vec2( 0.0, 1.0 );
  float size = abs( aA.w ); float w = max( size, - c.z * 0.0011 ); float thin = size / w;
  c.xy += d * position.y * ( w + l * 0.006 ) + vec2( d.y, - d.x ) * position.x * w;
  vQ = position.xy; vW = aA.xyz; vK = step( aA.w, 0.0 );
  vA = fract( aB.w ) * thin * smoothstep( 0.2, 0.9, - c.z );
  vA *= mix( 1.0, 0.35 + 1.6 * pow( 0.5 + 0.5 * sin( uTime * 9.0 + aB.w * 71.0 ), 6.0 ), vK );
  float up = aA.y - groundH( vec2( aA.x, - aA.z ) ); vS = sunny( aA.xyz, max( 0.0, up ) + 0.3 );
  gl_Position = projectionMatrix * c;
}`,
    /* glsl */ `
in vec3 vW; in vec2 vQ; in float vA, vS, vK; uniform mat4 viewMatrix;
${LIGHT}
void main() {
  float r = dot( vQ, vQ ); if ( r > 1.0 ) discard;
  float a = sat( vA * ( 1.0 - r * mix( r, 1.0, vK ) ) );
  vec3 v = normalize( vW - uCam ); float g = max( 0.0, dot( v, uSunDir ) );
  vec3 rt = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ), u = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
  vec3 n = normalize( rt * vQ.x + u * vQ.y - v * 0.6 );
  vec3 c = uSun * vS * ( 0.5 * sat( dot( n, uSunDir ) * 0.7 + 0.3 ) + 0.6 * pow( g, 6.0 ) + vK * 0.7 ) + skyLight( normalize( n + vec3( 0.0, 1.4, 0.0 ) ) ) * 1.1;
  outC = vec4( inAir( c, vW ) * a, a );
}`,
    ground,
    over,
  );
  // flakes: the same few hundred for ever, wrapped round the eye in a box
  const fg = new THREE.InstancedBufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(quad, 3));
  fg.setIndex([0, 1, 2, 0, 2, 3]);
  const fr = new Float32Array(flakes * 4);
  for (let i = 0; i < fr.length; i++) fr[i] = Math.random();
  fg.setAttribute('aA', new THREE.InstancedBufferAttribute(fr, 4));
  fg.instanceCount = flakes;
  const own = {
    uDrift: { value: new THREE.Vector3() },
    uGo: { value: new THREE.Vector3() },
    uMany: { value: 0.4 },
  };
  const flakeM = material(
    /* glsl */ `
in vec3 position; in vec4 aA; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam, uDrift, uGo; uniform float uTime, uMany;
out vec3 vW; out vec2 vQ; out float vA;
void main() {
  vec3 box = vec3( 26.0, 15.0, 26.0 ); vec3 w = aA.xyz * box + uDrift + vec3( sin( uTime * 0.9 + aA.w * 40.0 ), 0.0, cos( uTime * 0.7 + aA.x * 50.0 ) ) * 0.4;
  w = mod( w - uCam + box * 0.5, box ) - box * 0.5; float r = length( w / box ) * 2.0; vW = w + uCam;
  vec4 c = viewMatrix * vec4( vW, 1.0 ); vec2 d = ( mat3( viewMatrix ) * uGo ).xy; float l = length( d ); d = l > 0.01 ? d / l : vec2( 0.0, 1.0 );
  float size = 0.0055 + 0.008 * aA.w * aA.w, s = max( size, - c.z * 0.0012 );
  c.xy += d * position.y * ( s + l * 0.0035 ) + vec2( d.y, - d.x ) * position.x * s;
  vQ = position.xy; vA = step( fract( aA.w * 17.0 ), uMany ) * ( size / s ) * smoothstep( 1.0, 0.7, r ) * smoothstep( 0.5, 1.6, - c.z ) * 0.85;
  gl_Position = vA > 0.0 ? projectionMatrix * c : vec4( 0.0, 0.0, 2.0, 1.0 );
}`,
    /* glsl */ `
in vec3 vW; in vec2 vQ; in float vA;
${LIGHT}
void main() { float a = vA * smoothstep( 1.0, 0.1, dot( vQ, vQ ) ); if ( a < 0.01 ) discard; vec3 v = normalize( vW - uCam ); float g = max( 0.0, dot( v, uSunDir ) );
  vec3 c = uSun * ( 0.3 + 0.8 * pow( g, 5.0 ) ) + uSky * 1.2; outC = vec4( c * a, a ); }`,
    own,
    over,
  );
  const meshes = [
    [hard.g, hardM, 8],
    [soft.g, softM, 9],
    [fg, flakeM, 10],
  ].map(([g, m, o]) => {
    const q = new THREE.Mesh(g, m);
    q.frustumCulled = false;
    q.renderOrder = o;
    return q;
  });

  const R = Math.random;
  const wind = [1.6, 0, 0.5];
  const emit = (S, x, y, z, vx, vy, vz, life, size, grow, thick, kind) => {
    // full: the oldest makes room
    const i = S.n < S.max ? S.n++ : (Math.random() * S.max) | 0;
    S.d.set([x, y, z, vx, vy, vz, 0, life, size, grow, thick, kind, R()], i * F);
  };
  let share = 1; // fewer on slow machines
  const some = (n) => Math.floor(n * share + R());
  const puff = (...a) => emit(soft, ...a);
  const bit = (...a) => emit(hard, ...a);
  return {
    meshes,
    soft,
    hard,
    set share(v) {
      share = v;
      fg.instanceCount = Math.round(flakes * Math.min(1, v));
    },
    look(at) {
      uMe.value.copy(at);
    },
    set flakes(v) {
      own.uMany.value = v;
    },
    clear() {
      soft.n = hard.n = 0;
    },
    /** A board on its edge. at: where it cuts; v: how it moves; out: which way the snow goes; k: how much, 0..2. */
    carve(x, y, z, vx, vy, vz, ox, oz, k, dt) {
      const sp = Math.hypot(vx, vz);
      const up = 1.3 + sp * 0.17 * k;
      const away = 0.8 + sp * 0.12 * k;
      for (let i = some(dt * 135 * k); i > 0; i--) {
        const t = R();
        const a = 0.45 + 0.9 * R();
        const b = (R() - 0.5) * 0.9;
        puff(
          x - vx * dt * t + (R() - 0.5) * 0.35,
          y + 0.06 + R() * 0.12,
          z - vz * dt * t + (R() - 0.5) * 0.35,
          vx * (0.42 + 0.28 * R()) + ox * away * a - oz * b,
          vy * 0.4 + up * (0.35 + 1.05 * R()),
          vz * (0.42 + 0.28 * R()) + oz * away * a + ox * b,
          1.1 + 1.7 * R(),
          0.13 + 0.12 * R(),
          0.85 + 1.5 * R() * Math.min(1.3, k),
          0.74 * Math.min(1, 0.4 + 0.45 * k),
          0,
        );
      }
      for (let i = some(dt * 210 * k); i > 0; i--) {
        const t = R();
        const a = 0.5 + 1.3 * R();
        const b = (R() - 0.5) * 2.4;
        const glit = R() < 0.4;
        bit(
          x - vx * dt * t + (R() - 0.5) * 0.4,
          y + 0.05 + R() * 0.1,
          z - vz * dt * t + (R() - 0.5) * 0.4,
          vx * (0.5 + 0.35 * R()) + ox * away * a - oz * b,
          vy * 0.4 + up * (0.4 + 1.5 * R()),
          vz * (0.5 + 0.35 * R()) + oz * away * a + ox * b,
          0.5 + 1.1 * R(),
          glit ? 0.006 + 0.006 * R() : 0.009 + 0.024 * R() * R(),
          0,
          0.95,
          glit ? 2 : 1,
        );
      }
    },
    /** Snow thrown up all round: a landing, a fall. */
    burst(x, y, z, vx, vy, vz, k) {
      for (let i = some(16 + 46 * k); i > 0; i--) {
        const a = R() * 6.283;
        const s = (0.8 + 3.8 * R()) * (0.5 + 0.7 * k);
        puff(
          x + Math.cos(a) * 0.4,
          y + 0.1,
          z + Math.sin(a) * 0.4,
          vx * (0.3 + 0.4 * R()) + Math.cos(a) * s,
          vy * 0.2 + (0.6 + 3.1 * R()) * (0.5 + 0.6 * k),
          vz * (0.3 + 0.4 * R()) + Math.sin(a) * s,
          1 + 1.6 * R(),
          0.2 + 0.2 * R(),
          1.1 + 1.9 * R() * (0.6 + 0.5 * k),
          0.55,
          0,
        );
      }
      for (let i = some(60 + 130 * k); i > 0; i--) {
        const a = R() * 6.283;
        const s = (1 + 6 * R()) * (0.5 + 0.6 * k);
        bit(
          x + Math.cos(a) * 0.3,
          y + 0.1,
          z + Math.sin(a) * 0.3,
          vx * (0.4 + 0.4 * R()) + Math.cos(a) * s,
          (1 + 5 * R()) * (0.6 + 0.5 * k),
          vz * (0.4 + 0.4 * R()) + Math.sin(a) * s,
          0.6 + 1.2 * R(),
          0.008 + 0.032 * R() * R(),
          0,
          1,
          R() < 0.3 ? 2 : 1,
        );
      }
    },
    /** A tree lets go of its snow. h: how tall it is. */
    shed(x, y, z, h, k) {
      for (let i = some(26 * k); i > 0; i--) {
        const f = 0.12 + 0.5 * R();
        const a = R() * 6.283;
        const r = h * 0.17 * (1 - f);
        puff(
          x + Math.cos(a) * r,
          y + h * f,
          z + Math.sin(a) * r,
          Math.cos(a) * 0.8,
          -0.6 - 1.6 * R(),
          Math.sin(a) * 0.8,
          1.2 + 1.8 * R(),
          0.25,
          1 + 1.2 * R(),
          0.5,
          0,
        );
        for (let j = 0; j < 3; j++)
          bit(
            x + Math.cos(a) * r,
            y + h * f,
            z + Math.sin(a) * r,
            Math.cos(a) * R() * 2,
            -R() * 2,
            Math.sin(a) * R() * 2,
            0.8 + R(),
            0.015 + 0.045 * R() * R(),
            0,
            1,
            1,
          );
      }
    },
    /** One big cloud: for the avalanche. */
    cloud(x, y, z, vx, vy, vz, size, life, thick) {
      puff(x, y, z, vx, vy, vz, life, size, size * 0.9, thick, 1);
    },
    /** One flying block of snow. */
    lump(x, y, z, vx, vy, vz, size, life) {
      bit(x, y, z, vx, vy, vz, life, size, 0, 1, 1);
    },
    /** dt seconds later. eye and rider: where the smoke over the ground is worth having. */
    update(dt, eye, ahead, gust = 1) {
      // the wind draws thin smoke off the crests
      if (dt > 0 && gust > 0)
        for (let i = some(dt * 7 * gust); i > 0; i--) {
          const d = 6 + 46 * R();
          const a = (R() - 0.5) * 1.5;
          const x = eye.x + (ahead.x * Math.cos(a) - ahead.z * Math.sin(a)) * d;
          const z = eye.z + (ahead.z * Math.cos(a) + ahead.x * Math.sin(a)) * d;
          puff(
            x,
            M.ground(x, z) + 0.25 + 0.3 * R(),
            z,
            3.4 + 3 * R(),
            0.3,
            1 + R(),
            2.2 + 2 * R(),
            0.5 + 0.6 * R(),
            1.3 + 1.6 * R(),
            0.09 + 0.09 * R(),
            2,
          );
        }
      for (const S of [soft, hard]) {
        const d = S.d;
        const isSoft = S === soft;
        for (let i = 0; i < S.n; i++) {
          let o = i * F;
          d[o + 6] += dt;
          if (d[o + 6] >= d[o + 7]) {
            S.n--;
            if (i < S.n) d.copyWithin(o, S.n * F, S.n * F + F);
            i--;
            continue;
          }
          const kind = d[o + 11];
          // powder stops in the air almost at once and hangs there; lumps fly on and fall
          const drag = Math.exp(-dt * (isSoft ? (kind === 1 ? 0.35 : 2.3) : kind === 2 ? 2.6 : 0.7));
          const g = isSoft ? (kind === 1 ? 0.2 : 1.15) : kind === 2 ? 2.2 : 9.2;
          d[o + 3] = wind[0] * (isSoft ? 0.6 : 0.3) + (d[o + 3] - wind[0] * (isSoft ? 0.6 : 0.3)) * drag;
          d[o + 4] = (d[o + 4] - g * dt) * (isSoft || kind === 2 ? drag : 1);
          d[o + 5] = wind[2] + (d[o + 5] - wind[2]) * drag;
          d[o] += d[o + 3] * dt;
          d[o + 1] += d[o + 4] * dt;
          d[o + 2] += d[o + 5] * dt;
          const t = d[o + 6] / d[o + 7];
          if (!isSoft && t > 0.12) {
            // lumps end where they land
            const y = M.ground(d[o], d[o + 2]);
            if (d[o + 1] < y) d[o + 6] = d[o + 7];
          }
          const j = i * 4;
          const A = S.a.array;
          const B = S.b.array;
          A[j] = d[o];
          A[j + 1] = d[o + 1];
          A[j + 2] = d[o + 2];
          const seed = d[o + 12];
          if (isSoft) {
            A[j + 3] = d[o + 8] + d[o + 9] * (1 - (1 - t) * (1 - t));
            B[j] = seed * 6.283 + (seed - 0.5) * 1.6 * d[o + 6];
            const come = Math.min(1, d[o + 6] / (kind === 2 ? 0.6 : 0.07));
            B[j + 1] = d[o + 10] * come * (1 - t) ** 1.35;
            B[j + 2] = Math.floor(seed * 15.99);
          } else {
            A[j + 3] = (kind === 2 ? -1 : 1) * d[o + 8];
            B[j] = d[o + 3];
            B[j + 1] = d[o + 4];
            B[j + 2] = d[o + 5];
            B[j + 3] = Math.floor(seed * 60) + Math.min(0.99, (1 - t * t) * d[o + 10]);
          }
        }
        S.g.instanceCount = S.n;
        for (const q of [S.a, S.b]) {
          q.updateRange.count = S.n * 4;
          q.needsUpdate = S.n > 0;
        }
      }
      own.uDrift.value.x += wind[0] * dt;
      own.uDrift.value.y -= 0.75 * dt;
      own.uDrift.value.z += wind[2] * dt;
    },
    /** How the eye moves: flakes streak by. */
    pass(vx, vy, vz) {
      own.uGo.value.set(wind[0] - vx, -0.75 - vy, wind[2] - vz);
    },
    dispose() {
      art.dispose?.();
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
