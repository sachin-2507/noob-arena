/* The skyline's own lights after dark, as in photos of a real bay front: strings of LEDs along the big wheel's rims and
   spokes, running slow programmes of colour round a bright hub, and the red warning lamps every tall roof has to carry
   for aircraft, slow flashers on the mast and steady ones at the corners. Each is a soft little card turned to the eye,
   never thinner than a couple of pixels, so they neither flicker nor vanish far out. Two draws, and only at night.
   The sea and the wet streets show them too (mirror.js: userData.mir) */
const NLT = { wheel: null, lamps: null };
const NLT_U = {
  uT: { value: 0 },
  uK: { value: 0 }, // how dark it is
  uPx: { value: 0.0015 }, // a pixel's size at one metre
  uFog: { value: new THREE.Vector2(100, 1000) },
};
const NLT_VERT = `
  attribute vec3 aDir; attribute vec4 aDat;
  uniform float uPx; uniform vec2 uFog; uniform float uT;
  varying vec4 vDat; varying float vAmp; varying float vFar;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = length(mv.xyz);
    vec3 back = -mv.xyz / dist;
    vDat = aDat;
    vFar = dist;
    // a light carries through haze better than what stands round it, but not for ever
    float hz = smoothstep(uFog.x, uFog.y * 1.25, dist);
    vAmp = 1.0 - hz * hz * 0.85;
  #ifdef NLT_LAMP
    float r = max(aDir.x, dist * uPx * 3.4);
    mv.xy += aDat.xy * r;
    mv.xyz += back * 0.7;
    // a slow flash, warming up and dying away like a filament; aDat.w < 0 burns steady
    float ph = fract(uT * 0.5 + aDat.w);
    vAmp *= aDat.w < 0.0 ? 0.5 : 0.06 + 1.1 * smoothstep(0.0, 0.14, ph) * (1.0 - smoothstep(0.34, 0.6, ph));
  #else
    vec3 along = (modelViewMatrix * vec4(aDir, 0.0)).xyz;
    vec3 side = cross(along, back);
    side /= max(length(side), 0.0001);
    float w = max(0.17, dist * uPx * 1.7);
    mv.xyz += side * aDat.x * w + back * 0.45;
    vAmp *= min(1.0, 1.3 / w);
  #endif
  #ifdef NLT_MIR
    vAmp *= NLT_MIR;
  #endif
    gl_Position = projectionMatrix * mv;
  }`;
const NLT_FRAG = `
  uniform float uT; uniform float uK;
  varying vec4 vDat; varying float vAmp; varying float vFar;
  #ifndef NLT_LAMP
  // the wheel's programmes, by radius, angle and time
  vec3 prog(float n, float r, float a) {
    const vec3 PINK = vec3(1.0, 0.07, 0.36), TEAL = vec3(0.03, 0.8, 0.72), VIO = vec3(0.42, 0.1, 1.0), ICE = vec3(0.8, 0.9, 1.0);
    if (n < 0.5) return mix(PINK, TEAL, 0.5 + 0.5 * sin(r * 0.24 - uT * 1.5)); // rings running outwards
    if (n < 1.5) return ICE * (0.16 + 0.95 * pow(0.5 + 0.5 * sin(a * 4.0 + r * 0.28 - uT * 1.3), 3.0)); // white sweeps
    if (n < 2.5) return mix(VIO, PINK, 0.5 + 0.5 * sin(a * 2.0 - r * 0.16 + uT * 0.9)); // a slow swirl
    return mix(TEAL, ICE, step(0.0, sin(a * 8.0 + 0.4)) * 0.85) * (0.55 + 0.45 * sin(r * 0.5 + uT * 2.2)); // a fan
  }
  #endif
  void main() {
  #ifdef NLT_LAMP
    float d = length(vDat.xy);
    if (d > 1.0) discard;
    float core = smoothstep(0.34, 0.12, d), halo = exp(-d * d * 7.0) * (1.0 - d);
    vec3 c = vec3(1.0, 0.03, 0.015) * (halo * 0.8 + core) + vec3(0.5, 0.2, 0.12) * core;
  #else
    float s = uT / 16.0, n = mod(floor(s), 4.0), f = smoothstep(0.9, 1.0, fract(s));
    vec3 c = mix(prog(n, vDat.z, vDat.w), prog(mod(n + 1.0, 4.0), vDat.z, vDat.w), f);
    // from close by it is a string of separate lamps, half a metre apart
    float bead = smoothstep(0.32, 0.12, abs(fract(vDat.y * 2.0) - 0.5));
    float x = vDat.x * vDat.x;
    c *= (exp(-x * 9.0) + 0.22 * exp(-x * 2.5) * (1.0 - x)) * mix(0.25 + bead * 1.6, 1.0, smoothstep(30.0, 85.0, vFar)) * 1.25;
  #endif
    gl_FragColor = vec4(c * vAmp * uK, 1.0);
    #include <encodings_fragment>
  }`;
// (in the mirror a card a few pixels wide is far more light than the little lamp it stands for: mir turns it down)
function NLT_mat(lamp, mir) {
  return new THREE.ShaderMaterial({
    uniforms: NLT_U,
    defines: { ...(lamp ? { NLT_LAMP: 1 } : {}), ...(mir ? { NLT_MIR: mir } : {}) },
    vertexShader: NLT_VERT,
    fragmentShader: NLT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true, // (or each would be drawn twice, back and front)
    toneMapped: false,
  });
}
// cards: [[x, y, z], [dx, dy, dz], four corners' aDat]
function NLT_mesh(cards, lamp, c, r) {
  const pos = [],
    dir = [],
    dat = [],
    idx = [];
  for (const [ends, d, four] of cards) {
    const i = pos.length / 3;
    four.forEach((q, k) => {
      const p = ends[k % ends.length];
      pos.push(p[0], p[1], p[2]);
      dir.push(d[0], d[1], d[2]);
      dat.push(q[0], q[1], q[2], q[3]);
    });
    idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
  g.setAttribute('aDat', new THREE.Float32BufferAttribute(dat, 4));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(c, r);
  const m = new THREE.Mesh(g, NLT_mat(lamp));
  m.visible = false;
  m.renderOrder = 4;
  m.userData.mir = NLT_mat(lamp, lamp ? '0.3' : '0.75'); // what the mirror draws it with
  return m;
}
/* called at the end of buildWorld (world.js) */
function NLT_build() {
  const W = BEACH.wheel,
    R = W.R,
    RI = R - 3.2,
    N = 16;
  const cards = [];
  // a string from a to b, starting at radius r0 and angle a0 and ending at r1 and a1, u metres along its line
  const string = (a, b, r0, a0, r1, a1, u = 0) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      len = Math.hypot(...d);
    cards.push([
      [a, a, b, b],
      d,
      [
        [-1, u, r0, a0],
        [1, u, r0, a0],
        [-1, u + len, r1, a1],
        [1, u + len, r1, a1],
      ],
    ]);
  };
  const at = (x, r, a) => [x, Math.cos(a) * r, Math.sin(a) * r];
  for (const s of [-1, 1]) {
    // the two rings, and three small ones round the hub
    for (const [r, n, x] of [
      [R, 96, 1.5],
      [RI, 96, 1.5],
      [1.0, 12, 2.45],
      [1.9, 20, 2.4],
      [3.0, 28, 2.1],
    ])
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2,
          a1 = ((k + 1) / n) * Math.PI * 2;
        string(at(s * x, r, a0), at(s * x, r, a1), r, a0, r, a1, a0 * r);
      }
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + Math.PI / N;
      string(at(s * 2.16, 1.9, a), at(s * 1.5, RI, a), 1.9, a, RI, a);
    }
  }
  NLT.wheel = NLT_mesh(cards, false, new THREE.Vector3(), R + 2);
  NLT.wheel.userData.mirFar = 1100;
  NLT.wheel.userData.mirMove = true;
  W.wheel.add(NLT.wheel);
  // the warning lamps
  const lamps = [];
  const lamp = (x, y, z, r, ph) =>
    lamps.push([
      [[x, y, z]],
      [r, 0, 0],
      [
        [-1, -1, 0, ph],
        [1, -1, 0, ph],
        [-1, 1, 0, ph],
        [1, 1, 0, ph],
      ],
    ]);
  for (const c of COLS) {
    // (noTop: a box round something open, like the wheel, with no roof to stand a lamp on)
    if (c.r || c.noTop || c.y1 < 58 || c.y1 > 400 || c.x1 - c.x0 < 9 || c.z1 - c.z0 < 9) continue;
    let top = null;
    for (const m of W_MASTS)
      if (m.x > c.x0 && m.x < c.x1 && m.z > c.z0 && m.z < c.z1 && Math.abs(m.y - c.y1) < 6)
        if (!top || m.y + m.h > top.y + top.h) top = m;
    if (top) lamp(top.x, top.y + top.h + 0.15, top.z, 0.7, W_hash(top.x, top.z));
    if (c.y1 > 105 || !top)
      for (const [x, z] of [
        [c.x0 + 0.4, c.z0 + 0.4],
        [c.x1 - 0.4, c.z0 + 0.4],
        [c.x0 + 0.4, c.z1 - 0.4],
        [c.x1 - 0.4, c.z1 - 0.4],
      ])
        lamp(x, c.y1 + 1.3, z, 0.42, -1);
  }
  if (lamps.length) {
    NLT.lamps = NLT_mesh(lamps, true, new THREE.Vector3(), 1500);
    WORLD.add(NLT.lamps);
  }
}
/* every frame, from updateEnv (env.js); glow = how much of the night's lighting is on */
function NLT_update(dt, glow, indoor) {
  if (!NLT.wheel) return;
  const on = glow > 0.03 && !indoor;
  NLT.wheel.visible = on;
  // (Low draws no more than it did: the lamps stay off, and the cabins' thin mullions make way for the wheel's lights)
  if (NLT.lamps) NLT.lamps.visible = on && !!Q().env;
  BEACH.wheel.frame.visible = !!Q().env || !on;
  if (!on) return;
  NLT_U.uT.value = (NLT_U.uT.value + dt) % 3200;
  NLT_U.uK.value = glow;
  NLT_U.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(200, innerHeight);
  if (scene.fog) NLT_U.uFog.value.set(scene.fog.near, scene.fog.far);
}
