/* Water and what it leaves behind: drops, the sheet a bursting balloon throws up, mist, scraps of latex, planks of a
   broken crate, wet marks that dry from their edges, and rings on the lake. */

/* ================= what water looks like ================= */
/** Shared by everything made of water here: the sky it mirrors, the sun in it, and the world bent upside down behind. */
const WATERY = `
uniform vec3 uSun, uSunC;
vec3 skyAt( vec3 d ) {
  vec3 up = mix( vec3( 0.80, 0.72, 0.60 ), vec3( 0.22, 0.43, 0.72 ), smoothstep( 0.0, 0.35, d.y ) );
  up = mix( up, vec3( 0.04, 0.14, 0.40 ), smoothstep( 0.35, 1.0, d.y ) );
  return mix( vec3( 0.27, 0.26, 0.23 ), up, smoothstep( -0.12, 0.06, d.y ) );
}
/** N: surface, V: towards the eye (world). murk: 0 clear water, 1 goo. a: how much it covers what is behind. */
vec3 waterAt( vec3 N, vec3 V, vec3 tint, float murk, out float a ) {
  float nv = clamp( dot( N, V ), 0.0, 1.0 );
  float F = 0.03 + 0.97 * pow( 1.0 - nv, 4.0 );
  vec3 R = reflect( -V, N ), T = refract( -V, N, 0.72 );
  vec3 c = skyAt( T ) * tint * 0.85 + uSunC * tint * pow( max( dot( T, uSun ), 0.0 ), 5.0 ) * 0.42;
  vec3 goo = tint * ( uSunC * ( max( dot( N, uSun ), 0.0 ) * 0.5 + max( dot( -N, uSun ), 0.0 ) * 0.3 + 0.1 ) + vec3( 0.26, 0.3, 0.34 ) );
  c = mix( c, goo, murk ) + skyAt( R ) * F * 0.9;
  float s = pow( max( dot( R, uSun ), 0.0 ), 220.0 );
  a = clamp( mix( 0.34, 0.84, murk ) + F * 0.5 + s, 0.0, 1.0 );
  return c + uSunC * s * 5.0;
}
`;
const WATER_U = {
  uSun: { value: sunDir },
  uSunC: { value: REAL.C(SUN.color).multiplyScalar(SUN.power) },
  uTime: REAL.U.time,
};
const NOISY = `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
/** Noise that repeats every w along x (for what goes round). */
float vn( vec2 p, float w ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  float x0 = mod( i.x, w ), x1 = mod( i.x + 1.0, w );
  return mix( mix( h21( vec2( x0, i.y ) ), h21( vec2( x1, i.y ) ), f.x ), mix( h21( vec2( x0, i.y + 1.0 ) ), h21( vec2( x1, i.y + 1.0 ) ), f.x ), f.y );
}
`;
const OUT_GLSL = `
  #include <tonemapping_fragment>
  #include <encodings_fragment>`;
/** Colours come in as numbers; the same few over and over. */
const inks = new Map();
function ink(hex) {
  let c = inks.get(hex);
  if (!c) {
    c = new THREE.Color().setHex(hex).convertSRGBToLinear();
    const [a, b] = [Math.max(c.r, c.g, c.b), Math.min(c.r, c.g, c.b)];
    c.murk = clamp(((a - b) / (a || 1) - 0.45) * 2.4, 0, 1); // strong colours are goo, pale ones water
    inks.set(hex, c);
  }
  return c;
}

/* ================= drops ================= */
/* Each is one small square turned to the eye and drawn out along its flight, shaded as the bead or streak of water it
   stands for. */
const ND = LOWGFX ? 1100 : 2400,
  dA = new Float32Array(ND * 4), // where, how big
  dB = new Float32Array(ND * 4), // how fast, how murky
  dC = new Float32Array(ND * 3),
  dL = new Float32Array(ND),
  dS = new Float32Array(ND);
let dN = 0;
const dropGeo = new THREE.InstancedBufferGeometry();
{
  dropGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  dropGeo.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, a, n] of [
    ['aP', dA, 4],
    ['aV', dB, 4],
    ['aC', dC, 3],
  ])
    dropGeo.setAttribute(k, new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  dropGeo.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    uniforms: WATER_U,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 aP, aV; attribute vec3 aC;
varying vec2 vQ; varying float vL, vM; varying vec3 vC, vP; varying vec2 vA;
void main() {
  vec4 c = viewMatrix * vec4( aP.xyz, 1.0 );
  vec2 v = ( viewMatrix * vec4( aV.xyz, 0.0 ) ).xy;
  float s = length( v );
  // never thinner than most of a pixel, or it would flicker
  float r = clamp( aP.w, -c.z * 0.0011, -c.z * 0.013 );
  vA = s > 0.05 ? v / s : vec2( 0.0, 1.0 );
  vL = 1.0 + min( s * 0.009 / r, 6.0 );
  c.xy += vA * position.y * r * vL + vec2( vA.y, -vA.x ) * position.x * r;
  vQ = position.xy; vC = aC; vM = aV.w; vP = c.xyz;
  gl_Position = projectionMatrix * c;
}`,
    fragmentShader: `varying vec2 vQ; varying float vL, vM; varying vec3 vC, vP; varying vec2 vA;
${WATERY}
void main() {
  float y = vQ.y * vL, long_ = clamp( ( vL - 1.2 ) * 0.5, 0.0, 1.0 );
  // a streak is a string of beads that thins out behind
  float thin = mix( 1.0, ( 0.62 + 0.38 * vQ.y ) * ( 0.84 + 0.16 * sin( y * 2.6 + vP.x * 40.0 ) ), long_ );
  vec2 q = vec2( vQ.x / max( thin, 0.08 ), vQ.y );
  float d = dot( q, q );
  if ( d > 1.0 ) discard;
  vec3 n = vec3( vA * q.y + vec2( vA.y, -vA.x ) * q.x, sqrt( 1.0 - d ) );
  float a;
  vec3 V = -normalize( vP );
  vec3 c = waterAt( normalize( ( vec4( n, 0.0 ) * viewMatrix ).xyz ), normalize( ( vec4( V, 0.0 ) * viewMatrix ).xyz ), vC, vM, a );
  // a fast one is smeared over its path
  gl_FragColor = vec4( c, min( 1.0, a + 0.12 + 0.5 * smoothstep( 0.45, 1.0, d ) ) * mix( 1.0, 0.72, long_ ) * mix( 1.0, smoothstep( -1.0, 0.1, vQ.y ), long_ ) );${OUT_GLSL}
}`,
  });
  const mesh = new THREE.Mesh(dropGeo, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  scene.add(mesh);
}
let dNext = 0;
function drop(x, y, z, vx, vy, vz, size, color, life = 1.6) {
  let i = dN;
  if (dN < ND) dN++;
  else i = dNext = (dNext + 1) % ND;
  const [k, j] = [i * 4, i * 3];
  dA[k] = x;
  dA[k + 1] = y;
  dA[k + 2] = z;
  dA[k + 3] = dS[i] = size * 0.5;
  dB[k] = vx;
  dB[k + 1] = vy;
  dB[k + 2] = vz;
  const c = ink(color);
  dB[k + 3] = c.murk;
  dC[j] = c.r;
  dC[j + 1] = c.g;
  dC[j + 2] = c.b;
  dL[i] = life;
}
function dropGone(i) {
  const n = --dN;
  if (i === n) return;
  dA.copyWithin(i * 4, n * 4, n * 4 + 4);
  dB.copyWithin(i * 4, n * 4, n * 4 + 4);
  dC.copyWithin(i * 3, n * 3, n * 3 + 3);
  dL[i] = dL[n];
  dS[i] = dS[n];
}
function sprayAt(p, n, count, color, spd = 5, size = 0.06, inherit) {
  if (LOWFX) count = Math.ceil(count * 0.55);
  for (let i = 0; i < count; i++) {
    let vx = rand(-1, 1),
      vy = rand(-1, 1),
      vz = rand(-1, 1);
    const l = Math.hypot(vx, vy, vz) || 1;
    const s = rand(0.3, 1) * spd;
    vx = (vx / l) * s + n.x * s * 0.9;
    vy = (vy / l) * s + n.y * s * 0.9 + rand(0, 2);
    vz = (vz / l) * s + n.z * s * 0.9;
    if (inherit) {
      vx += inherit.x * 0.25;
      vy += inherit.y * 0.1;
      vz += inherit.z * 0.25;
    }
    // most of the water is in a few big drops, most of the drops are small
    const k = rand(0, 1);
    drop(p.x, p.y, p.z, vx, vy, vz, size * (0.35 + k * k * 1.25), color, rand(0.8, 1.8));
  }
}
let dTurn = 0;
function updDrops(dt) {
  dTurn = (dTurn + 1) % 3;
  const g = G * 1.2 * dt,
    slow = 1 - 0.4 * dt;
  for (let i = dN - 1; i >= 0; i--) {
    const k = i * 4;
    dL[i] -= dt;
    dB[k] *= slow;
    dB[k + 1] -= g;
    dB[k + 2] *= slow;
    const x = (dA[k] += dB[k] * dt),
      y = (dA[k + 1] += dB[k + 1] * dt),
      z = (dA[k + 2] += dB[k + 2] * dt);
    let gone = dL[i] <= 0;
    if (!gone) {
      let h = terrainH(x, z);
      if (h < WATER_Y && isWater(x, z)) h = WATER_Y;
      gone = y < h + 0.02;
      // (walls: every drop is looked at one frame in three)
      if (!gone && y < h + 15 && i % 3 === dTurn)
        for (const b of near(x, z))
          if (
            !b.off &&
            x > b.min.x &&
            x < b.max.x &&
            z > b.min.z &&
            z < b.max.z &&
            y < b.max.y &&
            y > b.min.y
          ) {
            gone = true;
            break;
          }
    }
    if (gone) dropGone(i);
    else dA[k + 3] = dS[i] * Math.min(1, dL[i] * 3);
  }
  dropGeo.instanceCount = dN;
  for (const [k, n] of [
    ['aP', 4],
    ['aV', 4],
    ['aC', 3],
  ]) {
    const a = dropGeo.attributes[k];
    a.updateRange.count = dN * n;
    a.needsUpdate = dN > 0;
  }
}

/* ================= mist, dust and cloud ================= */
const NP = LOWGFX ? 70 : 170,
  puffs = [];
const puffGeo = new THREE.InstancedBufferGeometry();
const pA = new Float32Array(NP * 4), // where, how big
  pB = new Float32Array(NP * 4), // colour, how thick
  pC = new Float32Array(NP * 2); // which picture, how turned
{
  puffGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  puffGeo.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, a, n] of [
    ['aP', pA, 4],
    ['aK', pB, 4],
    ['aT', pC, 2],
  ])
    puffGeo.setAttribute(k, new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  puffGeo.instanceCount = 0;
  // four clumps of cloud, thick in the middle, torn at the edge
  const S = LOWGFX ? 64 : 128;
  const px = new Uint8Array(S * S * 4 * 4);
  for (let q = 0; q < 4; q++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const [u, v] = [(x / S) * 2 - 1, (y / S) * 2 - 1];
        const n = REAL.noise.cloud ? puffNoise(u * 2.2 + q * 7.3, v * 2.2 + q * 3.1) : 0.5;
        const d = Math.hypot(u, v);
        const a = clamp((1 - d * 1.08) * 1.7 + (n - 0.5) * 1.5 * (1 - d * 0.6), 0, 1) * sstep(1, 0.8, d);
        const i = (((q >> 1) * S + y) * S * 2 + (q & 1) * S + x) * 4;
        px[i] = px[i + 1] = px[i + 2] = n * 255;
        px[i + 3] = a * 255;
      }
  const t = new THREE.DataTexture(px, S * 2, S * 2, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...WATER_U, uTex: { value: t } },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 aP, aK; attribute vec2 aT;
varying vec2 vT, vQ; varying vec4 vK; varying vec3 vR, vU2, vF;
void main() {
  vec4 c = viewMatrix * vec4( aP.xyz, 1.0 );
  float s = sin( aT.y ), k = cos( aT.y );
  vec2 q = vec2( position.x * k - position.y * s, position.x * s + position.y * k );
  vQ = q;
  vT = ( position.xy * 0.496 + 0.5 + vec2( mod( aT.x, 2.0 ), floor( aT.x * 0.5 ) ) ) * 0.5;
  c.xy += q * aP.w;
  vK = aK;
  // thinner as the eye goes into it
  vK.a *= smoothstep( 0.25, 1.6, -c.z );
  vR = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vU2 = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vF = vec3( viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2] );
  gl_Position = projectionMatrix * c;
}`,
    fragmentShader: `varying vec2 vT, vQ; varying vec4 vK; varying vec3 vR, vU2, vF;
uniform sampler2D uTex; uniform vec3 uSun, uSunC;
void main() {
  vec4 t = texture2D( uTex, vT );
  float a = t.a * vK.a;
  if ( a < 0.004 ) discard;
  vec2 q = vQ * 0.75 + ( t.r - 0.5 ) * 0.7;
  vec3 n = normalize( vR * q.x + vU2 * q.y + vF * sqrt( max( 0.05, 1.0 - dot( q, q ) ) ) );
  float l = dot( n, uSun ) * 0.5 + 0.5;
  float through = pow( max( 0.0, dot( -vF, uSun ) ), 3.0 ) * ( 1.0 - t.a ) * 1.3;
  vec3 c = vK.rgb * ( uSunC * ( l * l * 0.46 + through ) + mix( vec3( 0.2, 0.2, 0.17 ), vec3( 0.36, 0.45, 0.58 ), n.y * 0.5 + 0.5 ) );
  gl_FragColor = vec4( c, a );${OUT_GLSL}
}`,
  });
  const mesh = new THREE.Mesh(puffGeo, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  scene.add(mesh);
}
function puffNoise(x, y) {
  let [s, a] = [0, 0.5];
  for (let o = 0; o < 4; o++) {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [f, g] = [ease(x - i), ease(y - j)];
    const h = (p, q) => {
      const n = Math.sin(p * 127.1 + q * 311.7 + o * 17) * 43758.5453;
      return n - Math.floor(n);
    };
    s += a * lerp(lerp(h(i, j), h(i + 1, j), f), lerp(h(i, j + 1), h(i + 1, j + 1), f), g);
    x *= 2.1;
    y *= 2.1;
    a *= 0.53;
  }
  return s;
}
/** One puff. o: vx vy vz, size, grow (metres a second), life, color, a (how thick), drag, rise (keeps its height). */
function puff(x, y, z, o) {
  if (puffs.length >= NP) puffs.shift();
  puffs.push({
    x,
    y,
    z,
    vx: o.vx || 0,
    vy: o.vy || 0,
    vz: o.vz || 0,
    s: o.size || 0.4,
    g: o.grow || 0,
    t: 0,
    life: o.life || 1,
    c: ink(o.color ?? 0xf2f6f8),
    a: o.a ?? 0.3,
    d: o.drag ?? 2,
    q: Math.floor(Math.random() * 4),
    r: Math.random() * 6.28,
    w: (Math.random() - 0.5) * (o.spin ?? 0.6),
    slow: !!o.slow,
  });
}
function mist(p, n, count, size, a = 0.3, color = 0xf2f6f8) {
  if (LOWFX) count = Math.ceil(count * 0.5);
  for (let i = 0; i < count; i++)
    puff(p.x + n.x * 0.1, p.y + n.y * 0.1, p.z + n.z * 0.1, {
      vx: n.x * 1.6 + rand(-1, 1) * size * 1.6,
      vy: n.y * 1.4 + rand(0, 1) * size * 1.2,
      vz: n.z * 1.6 + rand(-1, 1) * size * 1.6,
      size: size * rand(0.4, 0.8),
      grow: size * rand(0.7, 1.3),
      life: rand(0.45, 0.95),
      a: a * rand(0.6, 1),
      color,
    });
}
/** Dust knocked up by a hard landing. */
function dust(p, k = 1) {
  const wet = isWater(p.x, p.z);
  if (wet) return;
  for (let i = 0; i < (LOWFX ? 5 : 10); i++) {
    const a = (i / 10) * 6.28 + rand(-0.3, 0.3);
    puff(p.x + Math.cos(a) * 0.25, p.y + 0.08, p.z + Math.sin(a) * 0.25, {
      vx: Math.cos(a) * rand(1.4, 2.6) * k,
      vy: rand(0.1, 0.6),
      vz: Math.sin(a) * rand(1.4, 2.6) * k,
      size: rand(0.12, 0.24),
      grow: 0.5,
      life: rand(0.5, 1),
      a: 0.24,
      color: 0xcdbfa6,
      drag: 3.5,
    });
  }
}
const eyeP = new V3();
function updPuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.t += dt;
    if (p.t >= p.life) {
      puffs.splice(i, 1);
      continue;
    }
    const k = Math.exp(-p.d * dt);
    p.vx *= k;
    p.vy *= k;
    p.vz *= k;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.s += p.g * dt;
    p.g *= Math.exp(-1.2 * dt);
    p.r += p.w * dt;
  }
  // the furthest first, so near ones cover them
  eyeP.copy(camera.position);
  for (const p of puffs) p.far = (p.x - eyeP.x) ** 2 + (p.y - eyeP.y) ** 2 + (p.z - eyeP.z) ** 2;
  puffs.sort((a, b) => b.far - a.far);
  puffs.forEach((p, i) => {
    const k = p.t / p.life;
    pA.set([p.x, p.y, p.z, p.s], i * 4);
    const a = p.slow ? sstep(0, 0.09, k) * sstep(1, 0.86, k) : sstep(0, 0.12, k) * (1 - k) ** 1.4;
    pB.set([p.c.r, p.c.g, p.c.b, p.a * a], i * 4);
    pC.set([p.q, p.r], i * 2);
  });
  puffGeo.instanceCount = puffs.length;
  for (const k of ['aP', 'aK', 'aT']) puffGeo.attributes[k].needsUpdate = puffs.length > 0;
}

/* ================= the sheet of water a burst throws up ================= */
const sheets = [];
{
  const [NA, NR] = LOWGFX ? [32, 5] : [72, 9];
  const g = new THREE.BufferGeometry();
  const [pos, idx] = [[], []];
  for (let r = 0; r <= NR; r++) for (let a = 0; a <= NA; a++) pos.push(a / NA, r / NR, 0);
  for (let r = 0; r < NR; r++)
    for (let a = 0; a < NA; a++) {
      const i = r * (NA + 1) + a;
      idx.push(i, i + 1, i + NA + 1, i + 1, i + NA + 2, i + NA + 1);
    }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const vertexShader = `uniform float uT, uR, uH, uSeed; varying vec3 vW; varying vec2 vG; varying float vF;
${NOISY}
void main() {
  float a = position.x, v = position.y;
  // it runs out in fingers: the sheet between them is shorter
  float f = vn( vec2( a * 13.0, uSeed ), 13.0 ) * 0.65 + vn( vec2( a * 29.0, uSeed + 5.0 ), 29.0 ) * 0.35;
  float out1 = 1.0 - exp( -5.2 * uT );
  float r = uR * out1 * ( 0.12 + 0.88 * v ) * ( 0.72 + 0.62 * f * v );
  float up = sin( 3.1416 * min( 1.0, uT * 1.02 ) );
  float h = uH * v * ( 0.35 + 0.95 * f ) * up * ( 1.0 - 0.25 * v );
  h += uH * 0.09 * sin( a * 6.2832 * 5.0 + uSeed * 9.0 + v * 6.0 ) * v * up;
  vec3 p = vec3( cos( a * 6.2832 ) * r, h, sin( a * 6.2832 ) * r );
  vec4 w = modelMatrix * vec4( p, 1.0 );
  vW = w.xyz; vG = vec2( a, v ); vF = f;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
  const fragmentShader = `uniform float uT, uSeed, uMurk; uniform vec3 uTint; varying vec3 vW; varying vec2 vG; varying float vF;
${NOISY}${WATERY}
void main() {
  // holes open and run together until only threads are left
  float n = vn( vec2( vG.x * 26.0, vG.y * 5.0 + uSeed ), 26.0 ) * 0.6 + vn( vec2( vG.x * 61.0, vG.y * 11.0 - uSeed ), 61.0 ) * 0.4;
  float gone = uT * 1.05 + vG.y * 0.28 - 0.22 - vF * 0.12;
  float k = n - gone;
  if ( k < 0.0 ) discard;
  vec3 N = normalize( cross( dFdx( vW ), dFdy( vW ) ) );
  vec3 V = normalize( cameraPosition - vW );
  if ( dot( N, V ) < 0.0 ) N = -N;
  N = normalize( N + ( vec3( n, vn( vG * vec2( 40.0, 14.0 ), 40.0 ), vn( vG.yx * 23.0, 999.0 ) ) - 0.5 ) * 0.9 );
  float a;
  vec3 c = waterAt( N, V, uTint, uMurk, a );
  // thick, and so bright, where it has drawn back from a hole and along the rim
  float rim = max( smoothstep( 0.09, 0.0, k ), smoothstep( 0.86, 1.0, vG.y ) );
  c += ( skyAt( N ) * 0.5 + 0.12 ) * rim * mix( vec3( 1.0 ), uTint, uMurk );
  a = clamp( a * 0.72 + rim * 0.4, 0.0, 1.0 ) * smoothstep( 1.0, 0.72, uT );
  gl_FragColor = vec4( c, a );${OUT_GLSL}
}`;
  for (let i = 0; i < (LOWGFX ? 7 : 14); i++) {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...WATER_U,
        uT: { value: 0 },
        uR: { value: 1 },
        uH: { value: 1 },
        uSeed: { value: 0 },
        uMurk: { value: 0 },
        uTint: { value: new THREE.Color() },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      extensions: { derivatives: true },
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
    sheets.push({ mesh, U: m.uniforms, t: 1, life: 1, v: new V3() });
  }
}
let shI = 0;
/** A crown of water out of p along n: r wide, h high. vel: what it still has of the balloon's flight. */
function sheet(p, n, r, h, color, life = 0.42, vel) {
  const s = sheets[shI];
  shI = (shI + 1) % sheets.length;
  s.t = 0;
  s.life = life;
  s.v.set(0, 0, 0);
  if (vel) s.v.copy(vel).multiplyScalar(0.12);
  s.mesh.visible = true;
  s.mesh.position.copy(p).addScaledVector(n, 0.02);
  s.mesh.quaternion.setFromUnitVectors(UP, n);
  s.mesh.rotateY(Math.random() * 6.28);
  const c = ink(color);
  s.U.uR.value = r;
  s.U.uH.value = h;
  s.U.uSeed.value = Math.random() * 40;
  s.U.uMurk.value = c.murk;
  s.U.uTint.value.copy(c);
  s.U.uT.value = 0.02;
}
function updSheets(dt) {
  for (const s of sheets) {
    if (!s.mesh.visible) continue;
    s.t += dt / s.life;
    if (s.t >= 1) {
      s.mesh.visible = false;
      continue;
    }
    s.mesh.position.addScaledVector(s.v, dt);
    s.U.uT.value = Math.max(0.02, s.t);
  }
}

/* ================= scraps: torn latex, broken planks ================= */
const bitM = new THREE.Matrix4(),
  bitQ = new THREE.Quaternion(),
  bitS = new V3(),
  bitP = new V3(),
  bitN = new V3();
class Bits {
  constructor(geo, mat, n, { shadow = false } = {}) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.max = n;
    this.list = [];
    this.white = new THREE.Color(1, 1, 1);
    this.mesh.setColorAt(0, this.white);
    scene.add(this.mesh);
  }
  /** o: v (speed), size [x, y, z], color, life, drag, spin, bounce, lie (how high its middle lies on the ground). */
  add(p, o) {
    if (this.list.length >= this.max) this.list.shift();
    const r = Math.random;
    this.list.push({
      p: p.clone(),
      v: o.v.clone(),
      q: new THREE.Quaternion(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      w: new V3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(o.spin ?? 14),
      s: new V3(...o.size),
      c: o.color || this.white,
      t: o.life ?? 5,
      drag: o.drag ?? 0.3,
      bounce: o.bounce ?? 0.3,
      lie: o.lie ?? 0.02,
      still: false,
    });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.t -= dt;
      if (b.t <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      if (b.still) continue;
      b.v.y -= G * dt;
      b.v.multiplyScalar(Math.exp(-b.drag * dt));
      const from = b.p.y;
      b.p.addScaledVector(b.v, dt);
      const sp = b.w.length();
      if (sp > 0.01) b.q.premultiply(bitQ.setFromAxisAngle(bitN.copy(b.w).divideScalar(sp), sp * dt));
      const g = groundAt(b.p.x, b.p.z, from) + b.lie;
      const wet = isWater(b.p.x, b.p.z) && g < WATER_Y;
      if (b.p.y < (wet ? WATER_Y : g)) {
        b.p.y = wet ? WATER_Y : g;
        if (b.v.y < -1.2 && !wet && b.bounce) {
          b.v.y *= -b.bounce;
          b.v.x *= 0.6;
          b.v.z *= 0.6;
          b.w.multiplyScalar(0.6);
        } else {
          // it lies flat
          b.still = true;
          bitN.copy(UP).applyQuaternion(b.q);
          b.q.premultiply(bitQ.setFromUnitVectors(bitN, bitN.y < 0 ? bitP.set(0, -1, 0) : UP));
        }
      }
    }
    this.list.forEach((b, i) => {
      const k = Math.min(1, b.t * 1.6);
      this.mesh.setMatrixAt(i, bitM.compose(b.p, b.q, bitS.copy(b.s).multiplyScalar(k)));
      this.mesh.setColorAt(i, b.c);
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
/** A torn scrap of balloon: curled, ragged. */
const scrapGeo = (() => {
  const g = new THREE.CircleGeometry(0.5, 11).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i), p.getY(i)];
    const l = Math.hypot(x, y);
    if (l > 0.1) {
      const a = Math.atan2(y, x);
      const k = 0.72 + 0.5 * Math.sin(a * 3 + 1.7) * Math.sin(a * 5);
      p.setXYZ(i, x * k, (x * x + y * y) * 0.8 * k, y * k * 0.62);
    }
  }
  const back = g.clone();
  g.computeVertexNormals();
  void back;
  return g;
})();
const latexBits = new Bits(
  scrapGeo,
  REAL.patch(new THREE.MeshStandardMaterial({ roughness: 0.28, side: THREE.DoubleSide })),
  LOWGFX ? 40 : 110,
);
const plankBits = new Bits(
  new THREE.BoxGeometry(1, 1, 1),
  REAL.mat('planks', { local: true, tile: 1, color: '#d6c8ad' }),
  LOWGFX ? 28 : 60,
  { shadow: !LOWGFX },
);
const _sh = new V3();
function shreds(p, vel, hex, r) {
  const c = ink(hex);
  for (let i = 0; i < (LOWFX ? 3 : 7); i++) {
    const s = r * rand(0.35, 0.95);
    latexBits.add(p, {
      v: _sh.set(rand(-1, 1) * 4.4, rand(0.4, 4.6), rand(-1, 1) * 4.4).addScaledVector(vel, 0.14),
      size: [s, s, s],
      color: c,
      life: rand(4, 7),
      drag: 1.5,
      bounce: 0,
      lie: 0.012,
      spin: 22,
    });
  }
}

/* ================= wet marks ================= */
/* All in one mesh: each lies over whatever is there, kerbs and slopes and all, and dries from its edges inwards. */
const ND2 = LOWGFX ? 32 : 72,
  GR = LOWGFX ? 6 : 10,
  VPD = (GR + 1) ** 2;
const wetT = { value: 0 };
const wetGeo = new THREE.BufferGeometry();
{
  const idx = [];
  for (let d = 0; d < ND2; d++)
    for (let j = 0; j < GR; j++)
      for (let i = 0; i < GR; i++) {
        const k = d * VPD + j * (GR + 1) + i;
        idx.push(k, k + GR + 1, k + 1, k + 1, k + GR + 1, k + GR + 2);
      }
  wetGeo.setIndex(idx);
  for (const [k, n] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
    ['color', 4], // the tint, and how much it covers
    ['aWet', 4], // when it fell, how long it lasts, is it on anything here, how rough
  ])
    wetGeo.setAttribute(
      k,
      new THREE.BufferAttribute(new Float32Array(ND2 * VPD * n), n).setUsage(THREE.DynamicDrawUsage),
    );
  wetGeo.attributes.aWet.array.fill(-99);

  /* how deep the water stands: four pictures: two splats, a wide puddle, and runs down a wall */
  const S = LOWGFX ? 128 : 256;
  const px = new Uint8Array(S * S * 4);
  const r = REAL.rng(12);
  for (let q = 0; q < 4; q++) {
    const blobs = [];
    if (q < 2) {
      blobs.push([0, 0, 0.36, 0.36, 0]);
      for (let i = 0; i < 17; i++) {
        // tongues flung outwards, with a drop at the end of each
        const a = (i / 17) * 6.28 + (r() - 0.5) * 0.3;
        const l = 0.36 + r() * 0.38;
        blobs.push([Math.cos(a) * l * 0.62, Math.sin(a) * l * 0.62, l * 0.52, 0.035 + r() * 0.05, a]);
        if (r() < 0.8)
          blobs.push([Math.cos(a) * (l + 0.13), Math.sin(a) * (l + 0.13), 0.03 + r() * 0.035, 0.03, a]);
      }
      for (let i = 0; i < 46; i++) {
        const [a, l, s] = [r() * 6.28, 0.45 + r() * 0.48, 0.008 + r() * 0.02];
        blobs.push([Math.cos(a) * l, Math.sin(a) * l, s * 1.5, s, a]);
      }
    } else if (q === 2) {
      blobs.push([0, 0, 0.5, 0.5, 0]);
      for (let i = 0; i < 12; i++) {
        const [a, l, s] = [r() * 6.28, 0.3 + r() * 0.3, 0.14 + r() * 0.14];
        blobs.push([Math.cos(a) * l, Math.sin(a) * l, s, s * 0.8, a]);
      }
    } else {
      blobs.push([0, 0.42, 0.3, 0.28, 0]);
      for (let i = 0; i < 9; i++) {
        const [x, l] = [(r() - 0.5) * 0.62, 0.3 + r() * 0.75];
        blobs.push([x, 0.35 - l / 2, 0.016 + r() * 0.014, l / 2 + 0.06, 0]);
        blobs.push([x, 0.35 - l, 0.028, 0.045, 0]);
      }
      for (let i = 0; i < 30; i++) {
        const [a, l, s] = [r() * 6.28, 0.25 + r() * 0.3, 0.008 + r() * 0.018];
        blobs.push([Math.cos(a) * l, 0.42 + Math.sin(a) * l, s, s * 1.5, 0]);
      }
    }
    const H = S / 2;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < H; x++) {
        const [u, v] = [(x / H) * 2 - 1, (y / H) * 2 - 1];
        const n = puffNoise(u * 3 + q * 11, v * 3 + 5);
        const m = puffNoise(u * 9 + q * 5, v * 9 + 2);
        const [U, V] = [u + (n - 0.5) * 0.16 + (m - 0.5) * 0.05, v + (m - 0.5) * 0.09];
        let h = 0;
        for (const [bx, by, a, b, t] of blobs) {
          const [c, s] = [Math.cos(t), Math.sin(t)];
          const [dx, dy] = [U - bx, V - by];
          const d = Math.hypot((dx * c + dy * s) / a, (dy * c - dx * s) / b);
          if (d < 1) h = Math.max(h, (1 - d * d) * (0.35 + 0.65 * Math.min(1, Math.sqrt(a * b) * 5)));
        }
        const e = Math.max(Math.abs(u), Math.abs(v));
        px[(((q >> 1) * H + y) * S + (q & 1) * H + x) << 2] = h * (0.8 + n * 0.3) * sstep(1, 0.93, e) * 255;
      }
  }
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({
    map: t,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
    roughness: 0.07,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWetT = wetT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWet; varying vec4 vWet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = aWet;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uWetT; varying vec4 vWet; float wetK, wetH;',
      )
      .replace(
        '#include <map_fragment>',
        `{
  float age = clamp( ( uWetT - vWet.x ) / vWet.y, 0.0, 1.0 );
  wetH = texture2D( map, vUv ).r;
  // it runs out in the first moment, then dries
  float low = 0.05 + 0.5 * ( 1.0 - smoothstep( 0.0, 0.012, age ) ) + 0.95 * age * age;
  wetK = smoothstep( low, low + 0.05, wetH ) * vWet.z * smoothstep( 1.0, 0.8, age );
  if ( wetK < 0.01 ) discard;
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{ // the skin of the water bends down at its edge
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float det = dot( sx, r1 );
  float h = smoothstep( 0.0, 0.32, wetH ) * 0.02;
  vec3 gr = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
  normal = normalize( abs( det ) * normal - gr );
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = vWet.w;',
      )
      .replace(
        '#include <output_fragment>',
        `float wetA = wetK * diffuseColor.a;
  // most of what a puddle in a street mirrors is walls and trees, not the bright sky
  vec3 gl = reflectedLight.directSpecular + reflectedLight.indirectSpecular * mix( 0.62, 0.15, smoothstep( 0.3, 0.05, vWet.w ) );
  gl_FragColor = vec4( totalDiffuse * wetA + gl * wetK * smoothstep( 0.05, 0.4, wetH ), wetA );`,
      )
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  const mesh = new THREE.Mesh(wetGeo, m);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  scene.add(mesh);
}
let decI = 0;
const _du = new V3(),
  _dv = new V3(),
  _dw = new V3(),
  _dn = new V3();
const inBox = (p, b, e) =>
  p.x > b.min.x - e &&
  p.x < b.max.x + e &&
  p.y > b.min.y - e &&
  p.y < b.max.y + e &&
  p.z > b.min.z - e &&
  p.z < b.max.z + e;
/** A wet mark at p on whatever faces n. size: across. op: how dark (or how thick) it is. */
function decal(p, n, size, color, op = 0.55, life = 14, rough = 0.07) {
  const d = decI;
  decI = (decI + 1) % ND2;
  // grass and sand drink it: dark, but no mirror
  if (n.y > 0.55 && Math.abs(p.y - terrainH(p.x, p.z)) < 0.4 && (!paved(p.x, p.z) || LAND.lawnAt(p.x, p.z))) {
    rough = Math.max(rough, 0.7);
    op *= 0.62;
  }
  const flat = n.y > 0.55;
  const A = wetGeo.attributes;
  const c = ink(color);
  if (flat) {
    const a = Math.random() * 6.28;
    _du.set(Math.cos(a), 0, Math.sin(a));
    _dv.crossVectors(n, _du).normalize();
    _du.crossVectors(_dv, n);
  } else {
    // on a wall it runs down
    _dv.copy(UP).addScaledVector(n, -n.y);
    if (_dv.lengthSq() < 0.01) _dv.set(1, 0, 0);
    _dv.normalize();
    _du.crossVectors(_dv, n);
    size *= 0.8;
  }
  const q = !flat ? 3 : size > 5 ? 2 : Math.random() < 0.5 ? 0 : 1;
  const walls = flat ? null : near(p.x, p.z);
  let v = d * VPD;
  for (let j = 0; j <= GR; j++)
    for (let i = 0; i <= GR; i++, v++) {
      const [x, y] = [i / GR, j / GR];
      _dw
        .copy(p)
        .addScaledVector(_du, (x - 0.5) * size)
        .addScaledVector(_dv, (y - (flat ? 0.5 : 0.71)) * size * (flat ? 1 : 1.25));
      let on = 1;
      _dn.copy(n);
      if (flat) {
        const g = groundAt(_dw.x, _dw.z, p.y + 0.35);
        if (Math.abs(g - _dw.y) > 0.45 + size * 0.06 || (g < WATER_Y && isWater(_dw.x, _dw.z))) on = 0;
        else _dw.y = g;
        if (on && size > 3) tNormal(_dw.x, _dw.z, _dn);
      } else {
        on = 0;
        for (const b of walls)
          if (!b.off && inBox(_dw, b, 0.06)) {
            on = 1;
            break;
          }
      }
      _dw.addScaledVector(n, 0.012);
      A.position.setXYZ(v, _dw.x, _dw.y, _dw.z);
      A.normal.setXYZ(v, _dn.x, _dn.y, _dn.z);
      A.uv.setXY(v, (0.004 + x * 0.992 + (q & 1)) / 2, (0.004 + y * 0.992 + (q >> 1)) / 2);
      A.color.setXYZW(v, c.r, c.g, c.b, op);
      A.aWet.setXYZW(v, wetT.value, life, on, rough);
    }
  for (const k in A) A[k].needsUpdate = true;
}
function clearDecals() {
  wetGeo.attributes.aWet.array.fill(-99);
  wetGeo.attributes.aWet.needsUpdate = true;
}
function updDecals(dt) {
  wetT.value += dt;
}

/* ================= rings on the lake ================= */
const RINGS = LAND.rings; // (x, z, age, strength): drawn by the lake itself (land.js)
let ripI = 0;
function ripple(p, s = 1) {
  const r = RINGS[ripI];
  ripI = (ripI + 1) % RINGS.length;
  r.set(p.x, p.z, 0, s);
}
function updRipples(dt) {
  for (const r of RINGS) if (r.w > 0 && (r.z += dt) > 3.2) r.w = 0;
}

/** Everything here, one step on (rdt: true time, for what dries). */
function updEffects(dt, rdt) {
  updDrops(dt);
  updPuffs(dt);
  updSheets(dt);
  latexBits.update(dt);
  plankBits.update(dt);
  updDecals(rdt);
  updRipples(dt);
}
function clearEffects() {
  dN = 0;
  puffs.length = 0;
  latexBits.list.length = plankBits.list.length = 0;
  for (const s of sheets) s.mesh.visible = false;
  clearDecals();
}
