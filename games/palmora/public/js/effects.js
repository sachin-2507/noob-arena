/* Palmora effects: one particle system for smoke, dust, spray, sparks and fire, skid marks and scorch
   marks, explosions, and the glowing markers used by shops and missions. */
'use strict';

/* ---- particle atlas, made once: four 64px cells = smoke puff, round glow, water droplet, debris chip ---- */
const FX_ATLAS = (() => {
  const C = 64;
  const c = document.createElement('canvas');
  c.width = C * 4;
  c.height = C;
  const g = c.getContext('2d');
  const rng = seeded(4242);
  // 0: a lumpy smoke puff, lit a little from above so it reads as a volume
  for (let i = 0; i < 22; i++) {
    const a = rng() * Math.PI * 2,
      r = Math.sqrt(rng()) * C * 0.2;
    const x = C / 2 + Math.cos(a) * r,
      y = C / 2 + Math.sin(a) * r,
      R = C * (0.12 + rng() * 0.16);
    const sh = Math.round(clamp(262 - (y / C) * 90, 175, 255));
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, `rgba(${sh},${sh},${sh},0.42)`);
    gr.addColorStop(1, `rgba(${sh},${sh},${sh},0)`);
    g.fillStyle = gr;
    g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  g.globalCompositeOperation = 'destination-in';
  let gr = g.createRadialGradient(C / 2, C / 2, C * 0.12, C / 2, C / 2, C * 0.48);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, C, C);
  g.globalCompositeOperation = 'source-over';
  // 1: round glow
  gr = g.createRadialGradient(C * 1.5, C / 2, 0, C * 1.5, C / 2, C / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(C, 0, C, C);
  // 2: a water droplet: small bright core with a soft rim
  gr = g.createRadialGradient(C * 2.5, C / 2, 0, C * 2.5, C / 2, C * 0.3);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(235,245,255,0.75)');
  gr.addColorStop(1, 'rgba(220,235,255,0)');
  g.fillStyle = gr;
  g.fillRect(C * 2, 0, C, C);
  // 3: a jagged debris chip
  g.fillStyle = '#d8d8d8';
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2,
      r = C * (0.16 + rng() * 0.16);
    g.lineTo(C * 3.5 + Math.cos(a) * r, C / 2 + Math.sin(a) * r);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 1;
  return t;
})();

/* ---------------- particles ----------------
   One Points draw call. Colours are premultiplied in the shader, so the same draw can do soft smoke
   (normal blending) and glowing fire and sparks (additive) side by side. */
const FX_N = MOBILE ? 700 : 1600;
const fxGeo = new THREE.BufferGeometry();
const fxPos = new Float32Array(FX_N * 3),
  fxCol = new Float32Array(FX_N * 3),
  FX_SA = new Float32Array(FX_N * 4); // size, alpha, rotation, cell + 4 x (how much it glows, in tenths)
fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3).setUsage(THREE.DynamicDrawUsage));
fxGeo.setAttribute('color', new THREE.BufferAttribute(fxCol, 3).setUsage(THREE.DynamicDrawUsage));
fxGeo.setAttribute('fxS', new THREE.BufferAttribute(FX_SA, 4).setUsage(THREE.DynamicDrawUsage));
// the GPU's largest point size, asked for on first use: asked at load it was the first question to the GPU,
// which waits for it to finish starting up (~85 ms of a desktop's load; the city builds meanwhile instead)
let FX_ptMax = 0;
function FX_pointMax() {
  if (!FX_ptMax) {
    const gl = renderer.getContext(),
      r = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
    FX_ptMax = r && r[1] ? r[1] : 64;
  }
  return FX_ptMax;
}
const fxMat = new THREE.ShaderMaterial({
  uniforms: {
    map: { value: FX_ATLAS },
    scale: { value: 500 },
    maxPx: { value: 256 },
    fogNear: { value: 100 },
    fogFar: { value: 1000 },
  },
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `attribute vec4 fxS; attribute vec3 color;
    uniform float scale; uniform float maxPx; uniform float fogNear; uniform float fogFar;
    varying vec3 vC; varying float vA; varying float vAdd; varying float vCell; varying vec2 vRot;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      float z = -mv.z;
      float ab = floor(fxS.w / 4.0 + 0.01);
      vAdd = ab * 0.1;
      vCell = fxS.w - ab * 4.0;
      vC = color;
      vA = fxS.y * (1.0 - smoothstep(fogNear, fogFar, z)) * smoothstep(0.3, 1.6, z);
      vRot = vec2(cos(fxS.z), sin(fxS.z));
      gl_PointSize = min(maxPx, fxS.x * scale / max(0.1, z));
      gl_Position = vA < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
    }`,
  fragmentShader: `uniform sampler2D map;
    varying vec3 vC; varying float vA; varying float vAdd; varying float vCell; varying vec2 vRot;
    void main(){
      vec2 p = gl_PointCoord - 0.5;
      p = clamp(vec2(p.x * vRot.x - p.y * vRot.y, p.x * vRot.y + p.y * vRot.x) + 0.5, 0.02, 0.98);
      vec4 t = texture2D(map, vec2((vCell + p.x) * 0.25, p.y));
      float a = t.a * vA;
      if (a < 0.004) discard;
      gl_FragColor = vec4(vC * t.rgb * a, a * (1.0 - vAdd));
    }`,
});
const FXP = new THREE.Points(fxGeo, fxMat);
FXP.frustumCulled = false;
FXP.renderOrder = 5;
scene.add(FXP);
const fxP = [];
for (let k = 0; k < FX_N; k++)
  fxP.push({
    life: 0,
    max: 1,
    k: null,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rot: 0,
    spin: 0,
    s: 1,
    b: 1,
    gy: -1e9,
    wait: 0,
  });
let fxHead = 0,
  FX_alive = 0;
/* c colour, s0/s1 start/end size in metres, a alpha, g gravity (negative rises), drag, life in seconds,
   cell in the atlas, add = how much it glows (0 = soft smoke, 1 = pure light), lit = takes the colour of the
   daylight, ramp = fire colours */
const FX_KIND = {
  smoke: { c: [0.62, 0.62, 0.62], s0: 0.8, s1: 4.2, a: 0.34, g: -1.0, drag: 1.2, life: 2.6, cell: 0, lit: 1 },
  black: { c: [0.09, 0.085, 0.08], s0: 1.2, s1: 6.5, a: 0.7, g: -2.2, drag: 0.8, life: 3.4, cell: 0, lit: 1 },
  // a smoke grenade's cloud: dense white, billowing out low and slow, hanging for a long while
  smk: {
    c: [1, 1, 0.98],
    s0: 1.1,
    s1: 7.5,
    a: 0.82,
    g: -0.16,
    drag: 1.3,
    life: 11,
    hold: 0.55,
    cell: 0,
    lit: 1,
  },
  // the soil a blast on the ground throws up: dark brown clods and dust in a fountain that falls back
  dirt: { c: [0.34, 0.28, 0.2], s0: 0.5, s1: 2.3, a: 0.78, g: 9.8, drag: 1.5, life: 1.25, cell: 0, lit: 1 },
  // an anti-aircraft shell's burst: a ball of sooty smoke that hangs where it burst and spreads slowly
  flak: { c: [0.15, 0.14, 0.135], s0: 3.2, s1: 9, a: 0.72, g: -0.15, drag: 2.2, life: 4.2, cell: 0, lit: 1 },
  dust: { c: [0.78, 0.7, 0.57], s0: 0.6, s1: 3.2, a: 0.3, g: -0.2, drag: 2.2, life: 1.6, cell: 0, lit: 1 },
  tire: { c: [0.9, 0.9, 0.92], s0: 0.7, s1: 3.8, a: 0.36, g: -0.4, drag: 2.2, life: 1.9, cell: 0, lit: 1 },
  spray: { c: [0.92, 0.96, 1], s0: 0.3, s1: 0.85, a: 0.8, g: 9.8, drag: 0.6, life: 0.95, cell: 2, lit: 1 },
  // off a boat: fine drops, the haze over its churn, and the plume from a jet ski's nozzle
  fleck: { c: [0.95, 0.98, 1], s0: 0.1, s1: 0.2, a: 0.8, g: 9.8, drag: 0.7, life: 0.7, cell: 2, lit: 1 },
  spume: { c: [0.94, 0.97, 1], s0: 0.5, s1: 1.9, a: 0.32, g: 3, drag: 1.8, life: 0.8, cell: 0, lit: 1 },
  plume: { c: [0.94, 0.97, 1], s0: 0.2, s1: 0.75, a: 0.6, g: 9.8, drag: 0.5, life: 1.0, cell: 0, lit: 1 },
  mist: { c: [0.93, 0.96, 1], s0: 0.8, s1: 3.4, a: 0.3, g: -0.1, drag: 2.5, life: 1.3, cell: 0, lit: 1 },
  // a fire hose's jet: a solid white stream breaking up into spray as it falls
  jet: { c: [0.92, 0.96, 1], s0: 0.3, s1: 1.0, a: 0.9, g: 9.8, drag: 0.04, life: 0.75, cell: 2, lit: 1 },
  // the fine spray a tyre throws up off a wet road: grey-white, low, gone in under a second
  wet: { c: [0.8, 0.83, 0.86], s0: 0.45, s1: 2.3, a: 0.26, g: -0.15, drag: 3, life: 0.85, cell: 0, lit: 1 },
  // the little drops a shoe kicks up off a wet pavement
  drop: { c: [0.95, 0.97, 1], s0: 0.1, s1: 0.05, a: 0.9, g: 9.8, drag: 0.4, life: 0.34, cell: 2, lit: 1 },
  // and the faint bloom of spray right where the sole lands
  splat: { c: [0.86, 0.89, 0.93], s0: 0.14, s1: 0.5, a: 0.24, g: 0, drag: 4, life: 0.4, cell: 0, lit: 1 },
  fire: {
    c: [1, 0.55, 0.15],
    s0: 1.3,
    s1: 0.5,
    a: 0.9,
    g: -3,
    drag: 1,
    life: 0.7,
    cell: 0,
    add: 0.7,
    ramp: 1,
  },
  // a flamethrower's stream: small and fast at the nozzle, billowing out and up as it slows over ten metres or so
  flame: {
    c: [1, 0.6, 0.2],
    s0: 0.3,
    s1: 2.6,
    a: 0.95,
    g: -1.6,
    drag: 0.6,
    life: 0.85,
    cell: 0,
    add: 0.75,
    ramp: 1,
  },
  // its pilot light, a little blue-and-orange flame flickering at the nozzle
  pilot: { c: [1, 0.72, 0.4], s0: 0.07, s1: 0.02, a: 0.9, g: -1.2, drag: 2, life: 0.22, cell: 0, add: 0.9 },
  fireball: {
    c: [1, 0.6, 0.2],
    s0: 2.2,
    s1: 6.5,
    a: 1,
    g: -2.5,
    drag: 3.0,
    life: 1.3,
    cell: 0,
    add: 0.5,
    ramp: 1,
  },
  flash: { c: [1, 0.86, 0.62], s0: 7, s1: 18, a: 1, g: 0, drag: 0, life: 0.26, cell: 1, add: 1 },
  spark: { c: [1, 0.8, 0.38], s0: 0.2, s1: 0.06, a: 1, g: 12, drag: 0.5, life: 0.55, cell: 1, add: 1 },
  chunk: { c: [0.16, 0.15, 0.14], s0: 0.4, s1: 0.35, a: 1, g: 16, drag: 0.3, life: 1.8, cell: 3, lit: 1 },
  exhaust: { c: [0.62, 0.62, 0.64], s0: 0.3, s1: 1.5, a: 0.16, g: -0.5, drag: 1.5, life: 1, cell: 0, lit: 1 },
  // tailpipe puff when a healthy car pulls away: lighter and denser than damage exhaust so it shows on asphalt
  puff: { c: [0.86, 0.86, 0.88], s0: 0.22, s1: 1.2, a: 0.34, g: -0.4, drag: 2.2, life: 0.9, cell: 0, lit: 1 },
  cash: { c: [0.35, 0.85, 0.4], s0: 0.5, s1: 0.5, a: 1, g: 6, drag: 0.5, life: 1.2, cell: 1 },
  // gunfire: the muzzle flash, a wisp of smoke, the spent brass case, grit off a wall and a hit on someone
  mflash: { c: [1, 0.8, 0.42], s0: 0.42, s1: 0.18, a: 1, g: 0, drag: 0, life: 0.05, cell: 1, add: 1 },
  gunsmoke: {
    c: [0.82, 0.82, 0.82],
    s0: 0.1,
    s1: 0.75,
    a: 0.26,
    g: -0.3,
    drag: 3,
    life: 0.9,
    cell: 0,
    lit: 1,
  },
  // a hot barrel's smoke after a long burst: a thin grey thread that rises, curls and spreads as it cools
  wisp: { c: [0.9, 0.91, 0.95], s0: 0.05, s1: 0.42, a: 0.5, g: -0.5, drag: 1.6, life: 1.5, cell: 0, lit: 1 },
  brass: { c: [0.86, 0.66, 0.26], s0: 0.035, s1: 0.035, a: 1, g: 9.8, drag: 0.3, life: 1.1, cell: 3, lit: 1 },
  shell: { c: [0.72, 0.12, 0.1], s0: 0.06, s1: 0.06, a: 1, g: 9.8, drag: 0.3, life: 1.2, cell: 3, lit: 1 },
  chip: { c: [0.72, 0.7, 0.66], s0: 0.1, s1: 0.6, a: 0.55, g: 1.5, drag: 4, life: 0.5, cell: 0, lit: 1 },
  hit: { c: [0.42, 0.05, 0.04], s0: 0.06, s1: 0.2, a: 0.6, g: 6, drag: 2, life: 0.3, cell: 0, lit: 1 },
};
function FX_spawn(K, x, y, z, vx, vy, vz) {
  const p = fxP[fxHead];
  fxHead = (fxHead + 1) % FX_N;
  p.k = K;
  p.x = x;
  p.y = y;
  p.z = z;
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.life = p.max = K.life * rand(0.7, 1.2);
  p.rot = Math.random() * 6.283;
  p.spin = rand(-1, 1) * (K.cell === 3 ? 8 : 0.8);
  p.s = rand(0.8, 1.2);
  p.b = rand(0.88, 1.08);
  p.gy = -1e9;
  p.wait = 0;
  return p;
}
function emit(kind, x, y, z, vx, vy, vz, n) {
  const K = FX_KIND[kind];
  if (!K) return;
  const m = n || 1,
    sp = m > 1 ? 2 : 0.4;
  for (let i = 0; i < m; i++)
    FX_spawn(K, x, y, z, vx + rand(-1, 1) * sp, vy + rand(-0.5, 1) * sp, vz + rand(-1, 1) * sp);
  // a big splash also throws up a soft cloud of mist
  if (kind === 'spray' && m >= 8)
    for (let i = 0; i < m / 4; i++)
      FX_spawn(
        FX_KIND.mist,
        x + rand(-1, 1),
        y + 0.5,
        z + rand(-1, 1),
        rand(-2, 2),
        rand(0.5, 2),
        rand(-2, 2),
      );
}
/* a heel coming down on wet ground: a few drops flicked up and forward round the foot, a few more when
   running. P is the person (side from the stride phase), h their heading. FX_stepBudget caps the people
   splashing in one frame so a crowd in the rain never crowds smoke or fire out of the pool */
let FX_stepBudget = 0;
function FX_footSplash(P, h, run) {
  if (FX_stepBudget <= 0) return;
  FX_stepBudget--;
  const r = P.root.position,
    side = P.ph < Math.PI ? 1 : -1, // the foot that has just landed
    fx = Math.sin(h),
    fz = Math.cos(h),
    x = r.x + fx * 0.18 + fz * side * 0.1,
    z = r.z + fz * 0.18 - fx * side * 0.1,
    n = run ? 7 : 4,
    v = run ? 1.6 : 1;
  FX_spawn(FX_KIND.splat, x, r.y + 0.05, z, fx * v * 0.4, 0.15, fz * v * 0.4);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283,
      o = rand(0.3, 0.9) * v;
    FX_spawn(
      FX_KIND.drop,
      x,
      r.y + 0.03,
      z,
      Math.cos(a) * o + fx * v * 0.6,
      rand(0.9, 1.7) * v,
      Math.sin(a) * o + fz * v * 0.6,
    );
  }
}
/* throw n particles out in all directions (upper half when up is set), speed metres per second */
function FX_burst(kind, x, y, z, speed, n, up, gy, wait) {
  const K = FX_KIND[kind];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283,
      c = up ? Math.random() : rand(-1, 1),
      s = Math.sqrt(1 - c * c),
      v = speed * rand(0.4, 1);
    const p = FX_spawn(K, x, y, z, Math.cos(a) * s * v, c * v, Math.sin(a) * s * v);
    if (gy !== undefined) p.gy = gy;
    if (wait) p.wait = Math.random() * wait;
  }
}
/* sparks and a puff of dust where something hits hard (any file may call this) */
function FX_crash(x, y, z, nx, nz, power) {
  const n = Math.min(24, Math.round(power * 0.8));
  for (let i = 0; i < n; i++)
    FX_spawn(
      FX_KIND.spark,
      x,
      y,
      z,
      nx * rand(2, 7) + rand(-3, 3),
      rand(1, 5),
      nz * rand(2, 7) + rand(-3, 3),
    ).gy = y - 0.9;
  if (power > 10) emit('dust', x, y - 0.4, z, nx, 0.6, nz, 3);
}
const FX_RAMP = [
  [1, 0.9, 0.6],
  [1, 0.55, 0.15],
  [0.7, 0.2, 0.05],
  [0.16, 0.06, 0.03],
];
function updateFX(dt) {
  FX_stepBudget = 2; // feet that may splash in the coming frame (the player's and the nearest people's)
  const lr = Math.min(1.2, FX_LIGHT.r),
    lg = Math.min(1.2, FX_LIGHT.g),
    lb = Math.min(1.2, FX_LIGHT.b);
  let alive = 0;
  for (let k = 0; k < FX_N; k++) {
    const p = fxP[k];
    if (p.life <= 0) continue;
    const o = k * 4;
    if (p.wait > 0) {
      // not born yet (explosions stagger their smoke behind the fire)
      p.wait -= dt;
      FX_SA[o + 1] = 0;
      alive++;
      continue;
    }
    p.life -= dt;
    if (p.life <= 0) {
      FX_SA[o + 1] = 0;
      continue;
    }
    alive++;
    const K = p.k,
      t = 1 - p.life / p.max;
    const dr = Math.exp(-K.drag * dt);
    p.vx *= dr;
    p.vz *= dr;
    p.vy = p.vy * dr - K.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.y < p.gy) {
      // debris and sparks bounce off the ground
      p.y = p.gy;
      p.vy *= -0.3;
      p.vx *= 0.55;
      p.vz *= 0.55;
      p.spin *= 0.5;
    }
    p.rot += p.spin * dt;
    const i3 = k * 3;
    fxPos[i3] = p.x;
    fxPos[i3 + 1] = p.y;
    fxPos[i3 + 2] = p.z;
    let r, g, b;
    if (K.ramp) {
      const f = Math.min(2.999, t * 3),
        j = Math.floor(f),
        u = f - j,
        A = FX_RAMP[j],
        B = FX_RAMP[j + 1];
      r = A[0] + (B[0] - A[0]) * u;
      g = A[1] + (B[1] - A[1]) * u;
      b = A[2] + (B[2] - A[2]) * u;
    } else {
      r = K.c[0] * p.b;
      g = K.c[1] * p.b;
      b = K.c[2] * p.b;
      if (K.lit) {
        r *= lr;
        g *= lg;
        b *= lb;
      }
    }
    fxCol[i3] = r;
    fxCol[i3 + 1] = g;
    fxCol[i3 + 2] = b;
    const grow = 1 - (1 - t) * (1 - t);
    FX_SA[o] = (K.s0 + (K.s1 - K.s0) * grow) * p.s;
    // (fades in fast, then out over the rest of its life; a kind with a hold stays thick until then)
    const hd = K.hold || 0.08;
    FX_SA[o + 1] = K.a * (t < 0.08 ? t * 12.5 : t < hd ? 1 : Math.pow(1 - (t - hd) / (1 - hd), 1.3));
    FX_SA[o + 2] = p.rot;
    FX_SA[o + 3] = K.cell + (K.add ? Math.round(K.add * 10) * 4 : 0);
  }
  // only upload when something is (or just was) on screen
  if (alive || FX_alive) {
    fxGeo.attributes.position.needsUpdate = true;
    fxGeo.attributes.color.needsUpdate = true;
    fxGeo.attributes.fxS.needsUpdate = true;
  }
  FX_alive = alive;
  FXP.visible = alive > 0;
  const H = renderer.domElement.height || innerHeight;
  fxMat.uniforms.scale.value = camera.projectionMatrix.elements[5] * H * 0.5;
  fxMat.uniforms.maxPx.value = Math.min(FX_pointMax(), H * 0.45);
  fxMat.uniforms.fogNear.value = scene.fog ? scene.fog.near : 100;
  fxMat.uniforms.fogFar.value = scene.fog ? scene.fog.far : 1000;
  FX_updateMarks(dt);
}

/* ---------------- skid marks, scorch marks and track prints: one ring buffer of quads on the ground ----------------
   Tyre marks fade out after a minute or so, scorch marks and a tank's track prints after two. The atlas: the tyre
   mark's profile across u 0-0.25, the scorch 0.25-0.5, the track print 0.5-0.75 (its pattern runs along v, which
   repeats: a tile is two links) */
const FX_MARK_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 64);
  const rng = seeded(777);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      let a;
      if (x >= 192) a = 0;
      else if (x >= 128) {
        // a track print: the band of the shoes pressed in, a deep bar across it where each grouser bit, the
        // ground squeezed up a little at the edges, and the faint line of the guide horns down the middle
        const u = (x - 128 + 0.5) / 64,
          p = (((y + 0.5) / 64) * 2) % 1,
          edge = sstep(0.0, 0.08, u) * sstep(1.0, 0.92, u),
          bar = sstep(0.0, 0.05, p) * sstep(0.3, 0.24, p),
          guide = Math.abs(u - 0.5) < 0.035 ? 0.6 : 1,
          lip = 1 + 0.35 * (sstep(0.1, 0.02, u) + sstep(0.9, 0.98, u));
        a = Math.min(1, edge * (0.38 + 0.55 * bar) * guide * lip * (0.82 + rng() * 0.18));
      } else if (x < 64) {
        // tyre mark: soft edges and lengthwise grooves
        const u = (x + 0.5) / 64;
        const edge = sstep(0.0, 0.18, u) * sstep(1.0, 0.82, u);
        const groove = 0.78 + 0.22 * Math.abs(Math.sin(u * Math.PI * 5));
        a = edge * groove * (0.85 + rng() * 0.15);
      } else {
        // scorch: dark blot with a ragged edge
        const dx = (x - 95.5) / 32,
          dy = (y - 31.5) / 32,
          d = Math.hypot(dx, dy),
          ang = Math.atan2(dy, dx);
        const rim = 0.72 + 0.12 * Math.sin(ang * 5 + 1) + 0.08 * Math.sin(ang * 11);
        a = sstep(rim, rim * 0.35, d) * (0.75 + rng() * 0.25);
      }
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = a * 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.wrapT = THREE.RepeatWrapping;
  return t;
})();
const SKID_N = 1000;
const skGeo = new THREE.BufferGeometry();
const skPos = new Float32Array(SKID_N * 4 * 3);
const FX_SK_UV = new Float32Array(SKID_N * 4 * 2),
  FX_SK_B = new Float32Array(SKID_N * 4 * 2);
const skIdx = [];
for (let k = 0; k < SKID_N; k++) skIdx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
skGeo.setAttribute('position', new THREE.BufferAttribute(skPos, 3).setUsage(THREE.DynamicDrawUsage));
skGeo.setAttribute('uv', new THREE.BufferAttribute(FX_SK_UV, 2).setUsage(THREE.DynamicDrawUsage));
skGeo.setAttribute('fxB', new THREE.BufferAttribute(FX_SK_B, 2).setUsage(THREE.DynamicDrawUsage));
skGeo.setIndex(skIdx);
const FX_SK_U = {
  map: { value: FX_MARK_TEX },
  time: { value: 0 },
  fogNear: { value: 100 },
  fogFar: { value: 1000 },
};
const SKID = new THREE.Mesh(
  skGeo,
  new THREE.ShaderMaterial({
    uniforms: FX_SK_U,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    vertexShader: `attribute vec2 fxB; uniform float time; uniform float fogNear; uniform float fogFar;
      varying vec2 vUv; varying float vA;
      void main(){
        vUv = uv;
        float age = time - fxB.x;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vA = (1.0 - smoothstep(fxB.y * 0.5, fxB.y, age)) * step(0.001, fxB.y) * (1.0 - smoothstep(fogNear, fogFar * 0.6, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA;
      void main(){ float a = texture2D(map, vUv).a * vA * 0.62; if (a < 0.01) discard; gl_FragColor = vec4(0.03, 0.03, 0.03, a); }`,
  }),
);
SKID.frustumCulled = false;
SKID.renderOrder = 1;
scene.add(SKID);
let skHead = 0,
  FX_skDirty = false;
/* bullet strikes on a wall or the street, as they really look: a dark pit where the round went in, a ragged chip
   of the pale concrete or stone under the paint knocked out round it, and a faint grey bloom of the dust it threw.
   One mesh of the last FX_POCK_N, oldest overwritten (only building fronts, whose collision boxes are their walls,
   and paved ground; the round trunks and posts would leave a mark hanging in the air) */
// a bullet's hole in toughened glass, drawn centred on (x, y) of a 64 px cell: crushed white glass round the hole,
// cracks running out from it and rings of cracks across them (cars' windows use it too: vehicles.js)
function FX_drawCrack(g, x0, y0, seed) {
  let sd = seed || 7;
  const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  g.strokeStyle = 'rgba(245,248,250,0.85)';
  g.lineWidth = 1;
  for (let i = 0; i < 11; i++) {
    let a = (i / 11) * Math.PI * 2 + rnd() * 0.4,
      x = x0,
      y = y0;
    const len = 16 + rnd() * 14;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 1; k <= 3; k++) {
      a += (rnd() - 0.5) * 0.35;
      x = x0 + (Math.cos(a) * (len * k)) / 3;
      y = y0 + (Math.sin(a) * (len * k)) / 3;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (const r of [9, 16]) {
    g.beginPath();
    g.arc(x0, y0, r, rnd() * 6, rnd() * 6 + 3.6);
    g.stroke();
  }
  const cr = g.createRadialGradient(x0, y0, 1, x0, y0, 6);
  cr.addColorStop(0, 'rgba(40,44,48,1)');
  cr.addColorStop(0.45, 'rgba(235,240,244,0.95)');
  cr.addColorStop(1, 'rgba(235,240,244,0)');
  g.fillStyle = cr;
  g.beginPath();
  g.arc(x0, y0, 6, 0, Math.PI * 2);
  g.fill();
}
const FX_POCK_N = 120;
const FX_POCK = (() => {
  const g = new THREE.BufferGeometry(),
    N = FX_POCK_N,
    idx = new Uint16Array(N * 6);
  for (let i = 0; i < N; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 12), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 8), 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setDrawRange(0, 0);
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      map: canvasTex(128, 64, (c) => {
        let sd = 11;
        const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        const du = c.createRadialGradient(32, 32, 6, 32, 32, 31);
        du.addColorStop(0, 'rgba(120,116,110,0.34)');
        du.addColorStop(1, 'rgba(120,116,110,0)');
        c.fillStyle = du;
        c.fillRect(0, 0, 64, 64);
        c.beginPath();
        for (let i = 0; i <= 14; i++) {
          const a = (i / 14) * Math.PI * 2,
            r = 7 + rnd() * 6;
          c[i ? 'lineTo' : 'moveTo'](32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
        }
        const ch = c.createRadialGradient(32, 32, 2, 32, 32, 12);
        ch.addColorStop(0, '#8d8880');
        ch.addColorStop(1, '#d2cdc4');
        c.fillStyle = ch;
        c.fill();
        // the crater's shadowed side, then the pit
        c.fillStyle = 'rgba(70,66,61,0.75)';
        c.beginPath();
        c.arc(32.6, 33.2, 6.2, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(24,22,20,0.97)';
        c.beginPath();
        c.arc(32, 32, 3.8, 0, Math.PI * 2);
        c.fill();
        FX_drawCrack(c, 96, 32, 7); // a shop window's
      }),
      transparent: true,
      depthWrite: false,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  m.frustumCulled = false; // (they are anywhere)
  m.renderOrder = 1;
  scene.add(m);
  return { m, g, n: 0 };
})();
function FX_pock(x, y, z, kind) {
  let nx = 0,
    ny = 0,
    nz = 0;
  let glass = false;
  if (kind === 'ground') {
    if (!inCity(x, z)) return; // (grass and sand just take it)
    ny = 1;
  } else {
    // the building whose wall this is, and which of its faces is nearest the hit
    let wall = null;
    for (const c of colsNear(x - 0.05, z - 0.05, x + 0.05, z + 0.05))
      if (
        c.x0 - 0.03 <= x &&
        x <= c.x1 + 0.03 &&
        c.z0 - 0.03 <= z &&
        z <= c.z1 + 0.03 &&
        y >= c.y0 &&
        y <= c.y1 + 0.03
      ) {
        if (!c.bld) return;
        wall = c;
        break;
      }
    if (!wall) return;
    const f = [x - wall.x0, wall.x1 - x, z - wall.z0, wall.z1 - z, wall.y1 - y];
    let k = 0;
    for (let i = 1; i < 5; i++) if (f[i] < f[k]) k = i;
    if (f[k] > 0.08) return;
    if (k === 0) ((nx = -1), (x = wall.x0));
    else if (k === 1) ((nx = 1), (x = wall.x1));
    else if (k === 2) ((nz = -1), (z = wall.z0));
    else if (k === 3) ((nz = 1), (z = wall.z1));
    else ((ny = 1), (y = wall.y1));
    // a shop's ground floor is its plate-glass windows above a low stall riser
    glass = k < 4 && wall.shop !== undefined && y > wall.shop - 3.9 && y < wall.shop - 0.9;
  }
  // the quad in the surface: one edge across it, the other up it (or along the ground), turned at random
  // (wound so the quad faces out of the surface: across x up = out)
  const tx = ny ? 1 : nz,
    tz = ny ? 0 : -nx,
    bx = 0,
    by = ny ? 0 : 1,
    bz = ny ? -1 : 0;
  const a = Math.random() * 6.283,
    ca = Math.cos(a),
    sa = Math.sin(a),
    hs = glass ? rand(0.14, 0.19) : rand(0.08, 0.11);
  const ux = (tx * ca + bx * sa) * hs,
    uy = by * sa * hs,
    uz = (tz * ca + bz * sa) * hs,
    vx = (bx * ca - tx * sa) * hs,
    vy = by * ca * hs,
    vz = (bz * ca - tz * sa) * hs;
  const ox = x + nx * 0.012,
    oy = y + ny * 0.012,
    oz = z + nz * 0.012;
  const P = FX_POCK.g.attributes.position,
    Nm = FX_POCK.g.attributes.normal,
    U = FX_POCK.g.attributes.uv,
    i = FX_POCK.n % FX_POCK_N;
  P.setXYZ(i * 4, ox - ux - vx, oy - uy - vy, oz - uz - vz);
  P.setXYZ(i * 4 + 1, ox + ux - vx, oy + uy - vy, oz + uz - vz);
  P.setXYZ(i * 4 + 2, ox + ux + vx, oy + uy + vy, oz + uz + vz);
  P.setXYZ(i * 4 + 3, ox - ux + vx, oy - uy + vy, oz - uz + vz);
  for (let k = 0; k < 4; k++) Nm.setXYZ(i * 4 + k, nx, ny, nz);
  const u0 = glass ? 0.5 : 0;
  U.setXY(i * 4, u0, 0);
  U.setXY(i * 4 + 1, u0 + 0.5, 0);
  U.setXY(i * 4 + 2, u0 + 0.5, 1);
  U.setXY(i * 4 + 3, u0, 1);
  P.needsUpdate = Nm.needsUpdate = U.needsUpdate = true;
  FX_POCK.n++;
  FX_POCK.g.setDrawRange(0, Math.min(FX_POCK.n, FX_POCK_N) * 6);
}
function FX_markQuad(ax, az, bx, bz, cx, cz, dx, dz, y, u0, u1, life, v0 = 0, v1 = 1) {
  const o = skHead * 12,
    ou = skHead * 8;
  skPos[o] = ax;
  skPos[o + 1] = y;
  skPos[o + 2] = az;
  skPos[o + 3] = bx;
  skPos[o + 4] = y;
  skPos[o + 5] = bz;
  skPos[o + 6] = cx;
  skPos[o + 7] = y;
  skPos[o + 8] = cz;
  skPos[o + 9] = dx;
  skPos[o + 10] = y;
  skPos[o + 11] = dz;
  FX_SK_UV[ou] = u0;
  FX_SK_UV[ou + 1] = v0;
  FX_SK_UV[ou + 2] = u1;
  FX_SK_UV[ou + 3] = v0;
  FX_SK_UV[ou + 4] = u1;
  FX_SK_UV[ou + 5] = v1;
  FX_SK_UV[ou + 6] = u0;
  FX_SK_UV[ou + 7] = v1;
  const t = FX_SK_U.time.value;
  for (let i = 0; i < 4; i++) {
    FX_SK_B[ou + i * 2] = t;
    FX_SK_B[ou + i * 2 + 1] = life;
  }
  skHead = (skHead + 1) % SKID_N;
  FX_skDirty = true;
}
function skid(ax, az, bx, bz, y, w) {
  const dx = bx - ax,
    dz = bz - az,
    l = Math.hypot(dx, dz);
  if (l < 0.05 || l > 3) return;
  // wet roads hardly take marks
  const wet = typeof WEATHER === 'object' ? WEATHER.wet : 0;
  if (wet > 0.6 && Math.random() < wet) return;
  const px = (-dz / l) * w,
    pz = (dx / l) * w;
  FX_markQuad(ax - px, az - pz, ax + px, az + pz, bx + px, bz + pz, bx - px, bz - pz, y, 0.005, 0.245, 70);
}
// a tank track's print from a to b, w either side of the line; v0 to v1 along the pattern (a tile is 0.5 m)
function FX_track(ax, az, bx, bz, y, w, v0, v1) {
  const dx = bx - ax,
    dz = bz - az,
    l = Math.hypot(dx, dz);
  if (l < 0.05 || l > 4) return;
  const px = (-dz / l) * w,
    pz = (dx / l) * w;
  FX_markQuad(
    ax - px,
    az - pz,
    ax + px,
    az + pz,
    bx + px,
    bz + pz,
    bx - px,
    bz - pz,
    y,
    0.505,
    0.745,
    130,
    v0,
    v1,
  );
}
function FX_scorch(x, y, z, r) {
  const a = Math.random() * 6.283,
    c = Math.cos(a) * r,
    s = Math.sin(a) * r;
  FX_markQuad(
    x - c + s,
    z - s - c,
    x + c + s,
    z + s - c,
    x + c - s,
    z + s + c,
    x - c - s,
    z - s + c,
    y + 0.03,
    0.255,
    0.495,
    150,
  );
}
function FX_updateMarks(dt) {
  FX_SK_U.time.value += dt;
  if (scene.fog) {
    FX_SK_U.fogNear.value = scene.fog.near;
    FX_SK_U.fogFar.value = scene.fog.far;
  }
  if (FX_skDirty) {
    FX_skDirty = false;
    skGeo.attributes.position.needsUpdate = true;
    skGeo.attributes.uv.needsUpdate = true;
    skGeo.attributes.fxB.needsUpdate = true;
  }
  // the shock ring of the last explosion
  if (FX_RING.visible) {
    FX_ringT += dt;
    const f = FX_ringT / 0.55;
    if (f >= 1) FX_RING.visible = false;
    else {
      const s = 1 + (1 - (1 - f) * (1 - f)) * 15 * FX_ringK;
      FX_RING.scale.set(s, s, s);
      FX_RING.material.opacity = 0.3 * (1 - f) * (1 - f);
    }
  }
}

/* ---------------- explosions ---------------- */
const BOOM_LIGHT = new THREE.PointLight(0xffa040, 0, 60, 1.6);
scene.add(BOOM_LIGHT);
const FX_RING = new THREE.Mesh(
  new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0xb9a98c, // the shock front shows as a wave of kicked-up dust, not a glowing ring
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
);
FX_RING.visible = false;
FX_RING.renderOrder = 5;
scene.add(FX_RING);
let FX_ringT = 0,
  FX_ringK = 1;
let boomT = 0;
// k: the size, 1 for a car going up; a grenade is about half of that, mostly flash, dust and grit
function explode(x, y, z, k = 1) {
  BRD_scare(x, z, 90);
  const gy = groundAt(x, z, y + 1);
  const g = Math.abs(gy - y) < 3 ? gy : y;
  const n = (c) => Math.max(2, Math.round(c * k)),
    sq = Math.sqrt(k);
  // smoke first so the fire (drawn later in the same batch) glows on top of it
  // (a real blast's smoke rises as a column over the fireball, not a wide thin veil: slower outward, denser)
  FX_burst('black', x, y + 2 * k, z, 2.3 * sq, n(MOBILE ? 14 : 22), true, undefined, 0.6);
  FX_burst('smoke', x, y + k, z, 2, n(6), true, undefined, 1.2);
  FX_spawn(FX_KIND.flash, x, y + 1.5 * k, z, 0, 0, 0).s *= k;
  // the fireball: a dense billowing ball, its particles held close (they flew apart into a thin orange haze)
  FX_burst('fireball', x, y + 1.3 * k, z, 4.6 * sq, n(MOBILE ? 14 : 22), true);
  // on the ground, a fountain of soil thrown up and falling back; on water, a column of spray
  if (Math.abs(g - y) < 1.5) {
    const wet = typeof isWater === 'function' && isWater(x, z);
    for (let i = 0, m = n(MOBILE ? 6 : 11); i < m; i++) {
      const a = Math.random() * 6.283,
        r = rand(0.5, 3.2) * sq;
      FX_spawn(
        wet ? FX_KIND.spray : FX_KIND.dirt,
        x,
        g + 0.3,
        z,
        Math.cos(a) * r,
        rand(7, 14) * sq,
        Math.sin(a) * r,
      ).gy = g;
    }
  }
  FX_burst('fire', x, y + k, z, 5 * sq, n(14), true);
  FX_burst('spark', x, y + k, z, 16, n(MOBILE ? 24 : 40), true, g + 0.05);
  FX_burst('chunk', x, y + k, z, 11 * sq, n(MOBILE ? 8 : 14), true, g + 0.1);
  // a ring of dust rolling out along the ground
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283;
    FX_spawn(FX_KIND.dust, x, g + 0.4, z, Math.cos(a) * 9 * sq, 0.4, Math.sin(a) * 9 * sq).s = 1.6 * sq;
  }
  FX_RING.position.set(x, g + 0.15, z);
  FX_RING.scale.set(1, 1, 1);
  FX_RING.visible = true;
  FX_ringT = 0;
  FX_ringK = k;
  FX_scorch(x, g, z, 3.4 * sq);
  BOOM_LIGHT.position.set(x, y + 3 * k, z);
  BOOM_LIGHT.intensity = 10 * sq;
  boomT = 0.8;
  const dist = Math.hypot(x - camera.position.x, z - camera.position.z);
  if (typeof sfx === 'function') sfx('boom', dist / sq);
  if (typeof CAM === 'object' && CAM)
    CAM.shake = Math.min(1, (CAM.shake || 0) + Math.max(0, 1 - dist / (80 * sq)));
}
function updateBoom(dt) {
  if (boomT > 0) {
    boomT -= dt;
    // a bright flash, then a flicker as it burns down
    const f = Math.max(0, boomT / 0.8);
    BOOM_LIGHT.intensity = f * f * 10 * (0.8 + Math.random() * 0.4);
  } else BOOM_LIGHT.intensity = 0;
}

/* markers: a soft glowing column with a bobbing chevron */
const MARK_MAT = {};
function markerMat(color) {
  if (!MARK_MAT[color])
    MARK_MAT[color] = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
  return MARK_MAT[color];
}
const CHEV_G = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.6, 0.3);
  s.lineTo(0, -0.4);
  s.lineTo(0.6, 0.3);
  s.lineTo(0.35, 0.3);
  s.lineTo(0, -0.1);
  s.lineTo(-0.35, 0.3);
  return new THREE.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: false }).translate(0, 0, -0.075);
})();
function makeMarker(color, r, h) {
  const g = new THREE.Group();
  const col = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h || 3, 28, 1, true), markerMat(color));
  col.position.y = (h || 3) / 2;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.85, r, 32),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  const chev = new THREE.Mesh(CHEV_G, new THREE.MeshBasicMaterial({ color, fog: false }));
  chev.position.y = (h || 3) + 1;
  g.add(col, ring, chev);
  g.userData.chev = chev;
  g.renderOrder = 3;
  scene.add(g);
  return g;
}
function makeRing(color, r) {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(r, 0.6, 8, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, fog: false }),
  );
  scene.add(m);
  return m;
}
function animMarker(m, t) {
  if (m.userData.chev) {
    m.userData.chev.position.y = (m.children[0].geometry.parameters.height || 3) + 1 + Math.sin(t * 3) * 0.25;
    m.userData.chev.rotation.y = t * 2;
  }
}
