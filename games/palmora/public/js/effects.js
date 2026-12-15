/* Palmora effects: one particle system for smoke, dust, spray, sparks and fire, skid marks, explosions,
   and the glowing markers used by shops and missions. */
'use strict';

const FX_N = MOBILE ? 700 : 1600;
const fxGeo = new THREE.BufferGeometry();
const fxPos = new Float32Array(FX_N * 3),
  fxCol = new Float32Array(FX_N * 3),
  fxSize = new Float32Array(FX_N),
  fxAlpha = new Float32Array(FX_N);
fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3));
fxGeo.setAttribute('color', new THREE.BufferAttribute(fxCol, 3));
fxGeo.setAttribute('size', new THREE.BufferAttribute(fxSize, 1));
fxGeo.setAttribute('alpha', new THREE.BufferAttribute(fxAlpha, 1));
const fxMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: TX.glow }, scale: { value: innerHeight / 2 } },
  transparent: true,
  depthWrite: false,
  vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vC;
    uniform float scale;
    void main(){ vA = alpha; vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
      gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC;
    void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); if (gl_FragColor.a < 0.01) discard; }`,
});
const FXP = new THREE.Points(fxGeo, fxMat);
FXP.frustumCulled = false;
FXP.renderOrder = 5;
scene.add(FXP);
const fxP = [];
for (let k = 0; k < FX_N; k++) fxP.push({ life: 0 });
let fxHead = 0;
const FX_KIND = {
  smoke: { c: [0.55, 0.55, 0.55], s0: 1.2, s1: 5, a: 0.35, g: -1.2, drag: 1.2, life: 2.5 },
  black: { c: [0.08, 0.08, 0.08], s0: 1.5, s1: 7, a: 0.55, g: -2.5, drag: 0.8, life: 3 },
  dust: { c: [0.72, 0.66, 0.55], s0: 0.8, s1: 3.5, a: 0.3, g: -0.3, drag: 2, life: 1.4 },
  tire: { c: [0.85, 0.85, 0.85], s0: 0.8, s1: 4, a: 0.35, g: -0.5, drag: 2, life: 1.6 },
  spray: { c: [0.85, 0.93, 1], s0: 0.5, s1: 1.8, a: 0.55, g: 9, drag: 0.6, life: 0.9 },
  fire: { c: [1, 0.55, 0.15], s0: 1.4, s1: 0.4, a: 0.9, g: -3, drag: 1, life: 0.7 },
  spark: { c: [1, 0.85, 0.4], s0: 0.25, s1: 0.1, a: 1, g: 12, drag: 0.4, life: 0.5 },
  exhaust: { c: [0.6, 0.6, 0.62], s0: 0.3, s1: 1.4, a: 0.18, g: -0.5, drag: 1.5, life: 0.9 },
  cash: { c: [0.35, 0.85, 0.4], s0: 0.5, s1: 0.5, a: 1, g: 6, drag: 0.5, life: 1.2 },
};
function emit(kind, x, y, z, vx, vy, vz, n) {
  const K = FX_KIND[kind];
  for (let i = 0; i < (n || 1); i++) {
    const p = fxP[fxHead];
    fxHead = (fxHead + 1) % FX_N;
    p.k = K;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx + rand(-1, 1) * (n > 1 ? 2 : 0.4);
    p.vy = vy + rand(-0.5, 1) * (n > 1 ? 2 : 0.4);
    p.vz = vz + rand(-1, 1) * (n > 1 ? 2 : 0.4);
    p.life = p.max = K.life * rand(0.7, 1.2);
  }
}
function updateFX(dt) {
  for (let k = 0; k < FX_N; k++) {
    const p = fxP[k];
    if (p.life <= 0) {
      fxAlpha[k] = 0;
      continue;
    }
    p.life -= dt;
    const K = p.k,
      t = 1 - p.life / p.max;
    const dr = Math.exp(-K.drag * dt);
    p.vx *= dr;
    p.vz *= dr;
    p.vy = p.vy * dr - K.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    fxPos[k * 3] = p.x;
    fxPos[k * 3 + 1] = p.y;
    fxPos[k * 3 + 2] = p.z;
    const fire = K === FX_KIND.fire;
    fxCol[k * 3] = fire ? lerp(1, 0.3, t) : K.c[0];
    fxCol[k * 3 + 1] = fire ? lerp(0.75, 0.1, t) : K.c[1];
    fxCol[k * 3 + 2] = fire ? lerp(0.3, 0.05, t) : K.c[2];
    fxSize[k] = lerp(K.s0, K.s1, t);
    fxAlpha[k] = K.a * (t < 0.1 ? t * 10 : 1 - (t - 0.1) / 0.9);
  }
  fxGeo.attributes.position.needsUpdate = true;
  fxGeo.attributes.color.needsUpdate = true;
  fxGeo.attributes.size.needsUpdate = true;
  fxGeo.attributes.alpha.needsUpdate = true;
  fxMat.uniforms.scale.value = innerHeight * 0.6;
}
fxMat.blending = THREE.NormalBlending;

/* skid marks: a ring buffer of dark quads on the road */
const SKID_N = 600;
const skGeo = new THREE.BufferGeometry();
const skPos = new Float32Array(SKID_N * 4 * 3);
const skIdx = [];
for (let k = 0; k < SKID_N; k++) skIdx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
skGeo.setAttribute('position', new THREE.BufferAttribute(skPos, 3));
skGeo.setIndex(skIdx);
const SKID = new THREE.Mesh(
  skGeo,
  new THREE.MeshBasicMaterial({
    color: 0x111111,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  }),
);
SKID.frustumCulled = false;
scene.add(SKID);
let skHead = 0;
function skid(ax, az, bx, bz, y, w) {
  const dx = bx - ax,
    dz = bz - az,
    l = Math.hypot(dx, dz);
  if (l < 0.05 || l > 3) return;
  const px = (-dz / l) * w,
    pz = (dx / l) * w;
  const o = skHead * 12;
  skPos.set([ax - px, y, az - pz, ax + px, y, az + pz, bx + px, y, bz + pz, bx - px, y, bz - pz], o);
  skHead = (skHead + 1) % SKID_N;
  skGeo.attributes.position.needsUpdate = true;
}

/* explosions */
const BOOM_LIGHT = new THREE.PointLight(0xffa040, 0, 60);
scene.add(BOOM_LIGHT);
let boomT = 0;
function explode(x, y, z) {
  emit('fire', x, y + 1, z, 0, 4, 0, 40);
  emit('black', x, y + 2, z, 0, 3, 0, 25);
  emit('spark', x, y + 1, z, 0, 6, 0, 30);
  BOOM_LIGHT.position.set(x, y + 3, z);
  BOOM_LIGHT.intensity = 8;
  boomT = 0.6;
  if (typeof sfx === 'function') sfx('boom', Math.hypot(x - camera.position.x, z - camera.position.z));
  if (typeof shake === 'function')
    shake(Math.max(0, 1 - Math.hypot(x - camera.position.x, z - camera.position.z) / 80));
}
function updateBoom(dt) {
  if (boomT > 0) {
    boomT -= dt;
    BOOM_LIGHT.intensity = Math.max(0, boomT / 0.6) * 8;
  }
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
