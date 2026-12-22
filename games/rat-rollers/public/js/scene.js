// Builds everything you roll on and everything in your way from a course (course.js), and moves it with the clock.
// All shapes are made here: turned posts, sagging ropes, painted trims, a mallet with iron bands, a cat's paw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  V,
  C,
  ss,
  M4,
  Q,
  E,
  put,
  uvMetres,
  box,
  lathe,
  plank,
  beamUv,
  paintUv,
  tint,
  rope,
  Batch,
} from './parts.js';
import { dissolvePost } from './near.js';
import {
  pose,
  malletAngle,
  pinAngle,
  pawReach,
  orangeRun,
  jetHeight,
  gustForce,
  rngFrom,
  TAU,
  clamp,
  lerp,
} from './course.js';
import { CRUMBLE, CRUMBLE_DROP, REGROW } from './sim.js';
import { ratMark } from './wheel.js';
import { furMat } from './rat.js';
import { worldOf, SEA } from './worlds.js';
import { Life } from './life.js';
import {
  TRIMS,
  CRUMBS,
  STONY,
  PAWS,
  skinMats,
  skinDeck,
  deckTop,
  gate,
  malletHead,
  spinner,
  roller,
  bouncer,
  crabGeo,
  jetMesh,
  gustMesh,
  den,
  byLength,
  cuttable,
} from './skins.js';
import { Land } from './land.js';
import { grow } from './wild.js';

// ---------------------------------------------------------------- pictures on signs and panels
/** The four trim colours of the world being built. */
let TRIM = TRIMS.sky;
const PICS = ['cheese', 'paw', 'arrow', 'rat', 'stripes', 'check', 'crab', 'wind', 'jet', 'ice'];
function picture(renderer) {
  const c = document.createElement('canvas');
  c.width = 256 * PICS.length;
  c.height = 256;
  const g = c.getContext('2d');
  const at = (i, bg, f) => {
    g.save();
    g.beginPath();
    g.rect(i * 256, 0, 256, 256);
    g.clip();
    g.translate(i * 256 + 128, 128);
    g.fillStyle = bg;
    g.fillRect(-128, -128, 256, 256);
    f();
    g.restore();
  };
  at(0, '#f1e4c6', () => {
    g.fillStyle = '#e9a51e';
    g.beginPath();
    g.moveTo(-92, 14);
    g.lineTo(50, -58);
    g.quadraticCurveTo(92, -44, 94, 6);
    g.closePath();
    g.fill();
    g.fillStyle = '#f7c443';
    g.fillRect(-92, 14, 186, 56);
    g.fillStyle = '#c47f12';
    for (const [x, y, r] of [
      [-54, 42, 13],
      [4, 52, 9],
      [48, 34, 15],
      [80, 56, 8],
      [22, -14, 9],
      [58, -26, 7],
    ]) {
      g.beginPath();
      g.ellipse(x, y, r, y < 10 ? r * 0.6 : r, 0, 0, 7);
      g.fill();
    }
  });
  at(1, '#2f6f9f', () => {
    g.fillStyle = '#f3ead6';
    g.beginPath();
    g.ellipse(0, 34, 52, 42, 0, 0, 7);
    g.fill();
    for (const [x, y] of [
      [-62, -18],
      [-24, -56],
      [24, -56],
      [62, -18],
    ]) {
      g.beginPath();
      g.ellipse(x, y, 20, 27, x * 0.006, 0, 7);
      g.fill();
    }
  });
  at(2, '#f1e4c6', () => {
    g.fillStyle = '#b23024';
    g.beginPath();
    g.moveTo(0, -86);
    g.lineTo(78, 0);
    g.lineTo(34, 0);
    g.lineTo(34, 82);
    g.lineTo(-34, 82);
    g.lineTo(-34, 0);
    g.lineTo(-78, 0);
    g.fill();
  });
  at(3, '#8f1f1a', () => ratMark(g, 0, 6, 82, '#f3e3bd', '#8f1f1a'));
  at(4, '#f3efe6', () => {
    g.fillStyle = '#b7271f';
    for (let i = -3; i < 6; i++) {
      g.beginPath();
      g.moveTo(-128, i * 64);
      g.lineTo(128, i * 64 - 64);
      g.lineTo(128, i * 64 - 32);
      g.lineTo(-128, i * 64 + 32);
      g.fill();
    }
  });
  at(5, '#f3efe6', () => {
    g.fillStyle = '#1c1a1b';
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(-128 + i * 64, -128 + j * 64, 64, 64);
  });
  at(6, '#f1e4c6', () => {
    g.fillStyle = g.strokeStyle = '#c4301e';
    g.beginPath();
    g.ellipse(0, 26, 62, 40, 0, 0, 7);
    g.fill();
    g.lineWidth = 11;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(s * 48, 30 + i * 12);
        g.lineTo(s * (84 - i * 4), 36 + i * 22);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(s * 44, 2);
      g.lineTo(s * 76, -30);
      g.stroke();
      g.beginPath();
      g.arc(s * 72, -58, 30, s > 0 ? -0.9 : -2.9, s > 0 ? 4.0 - 6.28 + 5.2 : 1.9);
      g.lineTo(s * 72, -58);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(s * 20, -12, 13, 0, 7);
      g.fill();
      g.fillStyle = '#1c1a1b';
      g.beginPath();
      g.arc(s * 18, -12, 6, 0, 7);
      g.fill();
      g.fillStyle = '#c4301e';
    }
  });
  const swirl = (y, w, r) => {
    g.beginPath();
    g.moveTo(-96, y);
    g.lineTo(w, y);
    g.arc(w, y - r, r, Math.PI / 2, -2.4, true);
    g.stroke();
  };
  at(7, '#2f6f9f', () => {
    g.strokeStyle = '#f3ead6';
    g.lineWidth = 15;
    g.lineCap = 'round';
    swirl(-8, 40, 30);
    swirl(36, 66, 24);
    g.save();
    g.scale(1, -1);
    swirl(-74, 6, 18);
    g.restore();
  });
  at(8, '#f1e4c6', () => {
    g.fillStyle = '#d6491e';
    g.beginPath();
    g.moveTo(-34, 78);
    g.bezierCurveTo(-86, 10, -20, -10, -26, -84);
    g.bezierCurveTo(30, -60, 26, -20, 40, -34);
    g.bezierCurveTo(84, 20, 60, 60, 34, 78);
    g.fill();
    g.fillStyle = '#f2b431';
    g.beginPath();
    g.moveTo(-18, 78);
    g.bezierCurveTo(-46, 30, 2, 20, -2, -18);
    g.bezierCurveTo(40, 20, 40, 56, 20, 78);
    g.fill();
    g.fillStyle = '#4a3b34';
    g.fillRect(-64, 78, 128, 18);
  });
  at(9, '#2f6f9f', () => {
    g.strokeStyle = '#eef6fb';
    g.lineWidth = 12;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.save();
      g.rotate((i / 6) * TAU);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -88);
      g.moveTo(-22, -74);
      g.lineTo(0, -52);
      g.lineTo(22, -74);
      g.stroke();
      g.restore();
    }
  });
  // years outdoors
  const rnd = rngFrom(9);
  for (let i = 0; i < 4300; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(60,35,15,0.09)' : 'rgba(255,250,235,0.08)';
    g.fillRect(rnd() * c.width, rnd() * 256, 2 + rnd() * 26, 1 + rnd() * 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
const picUv = (g, name, flip) => {
  const i = PICS.indexOf(name),
    uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++)
    uv.setXY(k, (i + 0.01 + 0.98 * (flip ? 1 - uv.getX(k) : uv.getX(k))) / PICS.length, uv.getY(k));
  return g;
};
function banner(text, renderer) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#f3efe6';
  g.fillRect(0, 0, 1024, 160);
  g.fillStyle = '#1d1a1b';
  for (let i = 0; i < 32; i++)
    for (const y of [0, 144]) if ((i + (y ? 1 : 0)) % 2) g.fillRect(i * 32, y, 32, 16);
  g.fillStyle = '#b3231c';
  g.fillRect(0, 16, 1024, 128);
  g.fillStyle = '#fff4dc';
  g.font = '800 116px "Grandstander", "Arial Rounded MT Bold", "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 512, 88);
  ratMark(g, 150, 78, 44, '#fff4dc', '#b3231c');
  ratMark(g, 874, 78, 44, '#fff4dc', '#b3231c');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

let MATS = null;
export function materials(tex, renderer) {
  if (MATS) return MATS;
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const n = (k) => new THREE.Vector2(k, k);
  const pics = picture(renderer);
  MATS = {
    planks: std({ ...tex.planks, normalScale: n(1) }),
    beam: std({ ...tex.beam, normalScale: n(0.9) }),
    paint: std({ ...tex.paint, normalScale: n(0.5), vertexColors: true }),
    pic: std({ map: pics, normalMap: tex.paint.normalMap, normalScale: n(0.3), roughness: 0.6 }),
    brass: std({ color: 0xc48a33, metalness: 1, roughness: 0.27 }),
    iron: std({
      color: 0x4b4a4d,
      metalness: 0.9,
      roughness: 0.46,
      normalMap: tex.wax.normalMap,
      normalScale: n(0.4),
    }),
    steel: std({ color: 0xb9bcc2, metalness: 1, roughness: 0.25 }),
    rope: std({ ...tex.rope, normalScale: n(1.1) }),
    cloth: std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
    glow: std({ color: 0xffe2a8, emissive: 0xffb652, emissiveIntensity: 2.6, roughness: 0.4 }),
    cheese: std({
      vertexColors: true,
      map: tex.wax.map,
      normalMap: tex.wax.normalMap,
      normalScale: n(0.5),
      roughness: 0.42,
      emissive: 0xe09a20,
      emissiveIntensity: 0.12,
    }),
    cracker: std({ ...tex.cracker, normalScale: n(1.1) }),
    peel: std({ ...tex.peel, normalScale: n(0.8), roughness: 0.9 }),
    leaf: std({ color: 0x3c6b22, roughness: 0.7 }),
    dark: std({ color: 0x1b100a, roughness: 0.7 }),
    shiny: std({ vertexColors: true, roughness: 0.32, normalMap: tex.wax.normalMap, normalScale: n(0.35) }),
    flame: new THREE.ShaderMaterial({
      // small fires: torches and bowls
      uniforms: { uT: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying float vY, vF, vP; uniform float uT;
void main() { vY = uv.y; vP = position.x * 3.1 + position.z * 1.7;
  vec3 p = position;
  float w = uv.y * uv.y;
  p.x += (sin(uT * 7.3 + vP + uv.y * 4.0) * 0.07 + sin(uT * 15.1 + vP * 2.0) * 0.03) * w;
  p.z += sin(uT * 8.7 + vP * 1.3 + uv.y * 5.0) * 0.08 * w;
  p.y += sin(uT * 11.0 + vP) * 0.05 * w;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vY, vF, vP; uniform float uT;
void main() {
  float core = smoothstep(0.35, 0.95, vF) * (1.0 - vY * 0.7);
  vec3 c = mix(vec3(0.85, 0.12, 0.0), vec3(1.25, 0.6, 0.06), core);
  gl_FragColor = vec4(c, smoothstep(0.0, 0.5, vF) * smoothstep(1.0, 0.7, vY) * 0.95);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
    sponge: std({ vertexColors: true, roughness: 1, normalMap: tex.peel.normalMap, normalScale: n(1.8) }),
    boost: new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
varying vec2 vUv; uniform float uT;
void main() {
  float x = abs(vUv.x - 0.5) * 2.0;
  float y = fract(vUv.y * 3.0 + x * 0.55 - uT * 1.7);
  float a = smoothstep(0.02, 0.08, y) * smoothstep(0.55, 0.49, y);
  float edge = smoothstep(1.0, 0.93, x) * smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.97, vUv.y);
  float run = 0.6 + 0.4 * sin(vUv.y * 9.0 - uT * 6.0);
  vec3 c = mix(vec3(0.05, 0.022, 0.012), vec3(1.25, 0.34, 0.02) * (0.75 + 0.6 * run), a);
  gl_FragColor = vec4(c, edge * 0.93);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
  };
  for (const k of ['beam', 'paint', 'pic', 'brass', 'iron', 'rope', 'cloth', 'glow']) dissolvePost(MATS[k]);
  return MATS;
}

// ---------------------------------------------------------------- parts of the course
const postShape = (h, r = 0.062) => [
  [r * 1.25, 0],
  [r * 1.25, 0.06],
  [r * 0.85, 0.09],
  [r, 0.14],
  [r * 0.8, h * 0.32],
  [r * 1.02, h * 0.42],
  [r * 0.78, h * 0.5],
  [r * 0.94, h * 0.78],
  [r * 1.15, h * 0.84],
  [r * 1.15, h * 0.92],
  [r * 0.8, h * 0.95],
];
function post(b, m, x, z, h = 0.8, r = 0.062) {
  b.add('beam', beamUv(put(lathe(postShape(h, r), 12), x, 0, z), 'y', x + z), m);
  b.add(
    'brass',
    put(
      lathe(
        [
          [r * 0.6, h * 0.93],
          [r * 0.95, h * 0.95],
          [r * 0.6, h * 0.975],
          [r * 1.05, h * 1.03],
          [r * 0.95, h * 1.09],
          [r * 0.5, h * 1.13],
          [0.001, h * 1.14],
        ],
        14,
      ),
      x,
      0,
      z,
    ),
    m,
  );
}
function lantern(b, m, x, z, h = 1.9) {
  b.add(
    'beam',
    beamUv(
      put(
        lathe(
          [
            [0.1, 0],
            [0.1, 0.1],
            [0.062, 0.16],
            [0.055, h * 0.6],
            [0.075, h * 0.62],
            [0.055, h * 0.65],
            [0.05, h * 0.94],
            [0.09, h * 0.97],
            [0.09, h],
          ],
          12,
        ),
        x,
        0,
        z,
      ),
      'y',
      x,
    ),
    m,
  );
  b.add(
    'iron',
    put(
      lathe(
        [
          [0.1, 0],
          [0.11, 0.03],
          [0.05, 0.05],
        ],
        8,
      ),
      x,
      h,
      z,
    ),
    m,
  );
  b.add(
    'glow',
    put(
      lathe(
        [
          [0.05, 0],
          [0.085, 0.05],
          [0.08, 0.17],
          [0.05, 0.21],
        ],
        10,
      ),
      x,
      h + 0.03,
      z,
    ),
    m,
  );
  b.add(
    'iron',
    put(
      lathe(
        [
          [0.13, 0],
          [0.06, 0.08],
          [0.03, 0.1],
          [0.03, 0.13],
          [0.001, 0.15],
        ],
        8,
      ),
      x,
      h + 0.24,
      z,
    ),
    m,
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    b.add(
      'iron',
      put(
        new THREE.CylinderGeometry(0.007, 0.007, 0.23, 5),
        x + Math.sin(a) * 0.09,
        h + 0.135,
        z + Math.cos(a) * 0.09,
      ),
      m,
    );
  }
}
/** Ropes and posts along one side, from a to b (deck space). */
function railing(b, m, ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az),
    n = Math.max(1, Math.round(l / 2.3));
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      x = lerp(ax, bx, t),
      z = lerp(az, bz, t);
    post(b, m, x, z);
    if (i < n) {
      const x2 = lerp(ax, bx, (i + 1) / n),
        z2 = lerp(az, bz, (i + 1) / n);
      b.add('rope', rope(V(x, 0.66, z), V(x2, 0.66, z2), 0.13), m);
      b.add('rope', rope(V(x, 0.36, z), V(x2, 0.36, z2), 0.1, 0.016), m);
    }
  }
}
/** A picture in a painted frame, facing -z. */
function panel(b, m, x, y, z, w, h, pic, col, ry = 0) {
  const k = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).premultiply(m);
  b.add('pic', picUv(put(new THREE.PlaneGeometry(w - 0.12, h - 0.12), 0, 0, -0.022, 0, Math.PI), pic), k);
  b.add('beam', beamUv(put(box(w, h, 0.04), 0, 0, 0.004), 'x'), k);
  for (const s of [-1, 1]) {
    b.add('paint', tint(paintUv(put(box(w + 0.04, 0.1, 0.085), 0, (s * (h - 0.06)) / 2, -0.01)), col), k);
    b.add(
      'paint',
      tint(paintUv(put(box(0.1, h + 0.04, 0.085), (s * (w - 0.06)) / 2, 0, -0.012), 'y'), col),
      k,
    );
  }
}

/** Rope rails where the piece has them. */
function rails(b, p, m) {
  const { hw, hd } = p,
    e = 0.17;
  if (p.rails & 1) railing(b, m, hw - e, -hd + e, hw - e, hd - e);
  if (p.rails & 2) railing(b, m, -hw + e, -hd + e, -hw + e, hd - e);
  const l = p.rails & 1 ? hw - e : hw - 0.4,
    r = p.rails & 2 ? -hw + e : -hw + 0.4;
  if (p.rails & 4) railing(b, m, l, -hd + e, r, -hd + e);
  if (p.rails & 8) railing(b, m, l, hd - e, r, hd - e);
}
function buildDeck(b, p, m, hi, front, world = 'sky', water = 0) {
  if (skinDeck(b, p, m, world, TRIM[p.trim % 4], hi, water)) return p.k === 'deck' && rails(b, p, m);
  const { hw, hd } = p,
    top0 = deckTop(b.mats, p),
    thick = top0 === 'ice' ? 0.24 : 0.13;
  const w = hw * 2,
    d = hd * 2;
  const o = (p.id * 1.37) % 6;
  const col = TRIM[p.trim % 4];
  if (p.k === 'disc') {
    const r = p.r,
      seg = hi ? 64 : 40;
    const top = new THREE.CircleGeometry(r - 0.03, seg).rotateX(-Math.PI / 2);
    b.add(top0, plank(top, o), m);
    b.add(
      top0,
      plank(
        lathe(
          [
            [r - 0.06, -0.13],
            [r, -0.12],
            [r, -0.03],
            [r - 0.03, 0],
          ],
          seg,
        ),
        o,
      ),
      m,
    );
    b.add(
      'frame',
      beamUv(
        lathe(
          [
            [r * 0.4, -0.62],
            [r - 0.32, -0.6],
            [r - 0.13, -0.5],
            [r - 0.1, -0.13],
          ],
          seg,
        ),
        'x',
        o,
      ),
      m,
    );
    b.add(
      'paint',
      tint(
        paintUv(
          lathe(
            [
              [r - 0.095, -0.44],
              [r - 0.07, -0.42],
              [r - 0.07, -0.24],
              [r - 0.095, -0.22],
            ],
            seg,
          ),
        ),
        col,
      ),
      m,
    );
    // a painted ring, so you can see it turn
    const ring = new THREE.RingGeometry(r * 0.72, r * 0.76, seg, 1)
      .rotateX(-Math.PI / 2)
      .translate(0, 0.004, 0);
    b.add('paint', tint(ring, col), m);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      b.add(
        'brass',
        put(
          lathe(
            [
              [0.075, 0],
              [0.07, 0.014],
              [0.001, 0.022],
            ],
            10,
          ),
          Math.sin(a) * (r - 0.35),
          0,
          Math.cos(a) * (r - 0.35),
        ),
        m,
      );
    }
    return;
  }
  if (p.k === 'beam') {
    b.add(top0, plank(put(box(w, 0.16, d, 0.025), 0, -0.08, 0), o), m);
    b.add('frame', beamUv(put(box(w * 0.42, 0.26, d - 0.5), 0, -0.29, 0), 'z', o), m);
    for (const s of [-1, 1]) {
      b.add(
        'paint',
        tint(paintUv(put(box(w + 0.05, 0.2, 0.46, 0.02), 0, -0.083, s * (hd - 0.21))), TRIM[0]),
        m,
      );
      for (const q of [-1, 1])
        b.add(
          'iron',
          put(
            lathe(
              [
                [0.04, 0],
                [0.036, 0.012],
                [0.001, 0.02],
              ],
              8,
            ),
            q * (hw - 0.16),
            0.016,
            s * (hd - 0.21),
          ),
          m,
        );
    }
    return;
  }
  // boards on a frame of dark beams
  b.add(top0, plank(put(box(w, thick, d, 0.022), 0, -thick / 2, 0), o), m);
  const fy = -0.13 - 0.23;
  const ix = hw - 0.17,
    iz = hd - 0.17;
  for (const s of [-1, 1]) {
    b.add('frame', beamUv(put(box(w - 0.2, 0.46, 0.18), 0, fy, s * iz), 'x', o + s), m);
    b.add('frame', beamUv(put(box(0.18, 0.46, d - 0.2), s * ix, fy, 0), 'z', o + 2 + s), m);
    for (const q of [-1, 1]) {
      b.add(
        'frame',
        beamUv(put(box(0.3, 0.54, 0.3, 0.03), s * (hw - 0.14), fy - 0.03, q * (hd - 0.14)), 'y', o),
        m,
      );
      b.add(
        'iron',
        put(
          lathe(
            [
              [0.035, 0],
              [0.03, 0.016],
              [0.001, 0.022],
            ],
            8,
          ).rotateX((q * Math.PI) / 2),
          s * (hw - 0.14),
          fy + 0.05,
          q * (hd + 0.008),
        ),
        m,
      );
    }
    b.add('paint', tint(paintUv(put(box(w - 0.62, 0.2, 0.05), 0, fy + 0.02, s * (iz + 0.085))), col), m);
    b.add('paint', tint(paintUv(put(box(0.05, 0.2, d - 0.62), s * (ix + 0.085), fy + 0.02, 0), 'z'), col), m);
  }
  if (!p.mv)
    for (let i = 1, n = Math.max(1, Math.round(d / 3.4)); i < n; i++)
      b.add('frame', beamUv(put(box(w - 0.4, 0.26, 0.2), 0, -0.26, -hd + (i * d) / n), 'x', i), m);
  rails(b, p, m);
  // pictures hanging under the front edge of the big decks
  if (front && w > 6.4) {
    const n = Math.floor((w - 0.8) / 1.5);
    for (let i = 0; i < n; i++)
      panel(
        b,
        m,
        (i - (n - 1) / 2) * 1.5,
        -1.12,
        -hd + 0.16,
        1.24,
        0.92,
        ['cheese', 'rat', 'cheese', 'paw'][(i + p.id) % 4],
        TRIM[(p.trim + 1) % 4],
      );
  }
}

/** A tall striped pole. */
function striped(b, m, x, z, h, r, y0 = 0) {
  const n = Math.round(h / 0.42);
  for (let i = 0; i < n; i++)
    b.add(
      'paint',
      tint(
        paintUv(
          put(new THREE.CylinderGeometry(r, r, h / n, 14, 1, true), x, y0 + ((i + 0.5) * h) / n, z),
          'y',
        ),
        i % 2 ? 0xf0ebe0 : 0xb0221b,
      ),
      m,
    );
  b.add(
    'brass',
    put(
      lathe(
        [
          [r * 1.2, 0],
          [r * 1.35, 0.04],
          [r * 0.8, 0.09],
          [r * 1.5, 0.2],
          [r * 1.3, 0.31],
          [0.001, 0.38],
        ],
        14,
      ),
      x,
      y0 + h,
      z,
    ),
    m,
  );
  b.add(
    'iron',
    put(
      lathe(
        [
          [r * 1.7, 0],
          [r * 1.7, 0.06],
          [r * 1.2, 0.12],
          [r * 1.1, 0.2],
        ],
        14,
      ),
      x,
      y0,
      z,
    ),
    m,
  );
}

/** The view of a course: the one of the round before if it is the same course, or else a new one. */
let kept = null;
const PART = 60; // metres of course that are drawn or left out together
const keyOf = (c) => `${c.id} ${c.sky} ${c.seed || ''}`;
export function viewOf(stage, course) {
  if (kept && kept.key === keyOf(course) && kept.hi === stage.hi) {
    const v = kept;
    kept = null;
    v.fresh();
    return v;
  }
  letGo();
  const v = new CourseView(stage.scene, course, stage.tex, stage.renderer, stage.hi, stage.sky);
  v.key = keyOf(course);
  return v;
}
/** A round is over: its view waits a moment, in case the same course is rolled again. */
export function keep(view) {
  letGo();
  view.root.visible = false;
  kept = view;
}
export function letGo() {
  kept?.dispose();
  kept = null;
}

export class CourseView {
  constructor(scene, course, tex, renderer, hi, sky) {
    this.course = course;
    this.world = worldOf(course.sky).id;
    this.sky = sky;
    this.tex = tex;
    this.hi = hi;
    this.renderer = renderer;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.mats = skinMats(this.world, materials(tex, renderer), tex, renderer, hi, sky);
    this.crumbs = CRUMBS[this.world];
    this.water = course.low + SEA;
    this.moving = [];
    this.haz = [];
    this.own = [];
    this.flags = [];
    this.squash = new Map();
    this.snap = new Map();
    this.build();
  }
  geo(g) {
    this.own.push(g);
    return g;
  }
  batch() {
    return new Batch(this.mats);
  }
  /**
   * The stretch of the course something stands on. Every stretch is a group of its own, so what is behind you or far
   * away is not drawn: an endless course would be far too much to draw at once.
   */
  part(o) {
    const c = this.course,
      i = c.mode === 'drop' ? 0 : Math.floor(c.locate(o.x, o.y, o.z, -1).s / PART);
    let p = this.parts[i];
    if (!p) {
      const a = c.mode === 'drop' ? { x: 0, y: 0, z: 0 } : c.point(Math.min(c.len, (i + 0.5) * PART), {});
      p = this.parts[i] = {
        g: new THREE.Group(),
        b: this.batch(),
        x: a.x,
        y: a.y,
        z: a.z,
        crackers: [],
        cheese: [],
      };
      this.root.add(p.g);
    }
    return p;
  }
  build() {
    const c = this.course;
    TRIM = TRIMS[this.world];
    const at = (o) => new THREE.Matrix4().makeRotationY(o.yaw || 0).setPosition(o.x, o.y, o.z);
    const cps = new Set(
      c.cps.map(
        (q) =>
          c.pieces.find(
            (p) =>
              p.k !== 'cracker' &&
              Math.hypot(p.x - q.x, p.z - q.z) < Math.max(p.hw, p.hd) &&
              Math.abs(p.y - q.y) < 1,
          )?.id,
      ),
    );
    this.parts = [];
    /** Builds one thing into its stretch, and notes which stretch has to be in sight for it to move. */
    const into = (o, f) => {
      const p = this.part(o),
        n = [this.haz.length, this.flags.length, this.moving.length];
      this.here = p.g;
      f(p.b);
      for (const h of this.haz.slice(n[0])) h.part = p;
      for (const h of this.flags.slice(n[1])) h.part = p;
      for (const h of this.moving.slice(n[2])) h.part = p;
    };
    for (const p of c.pieces) {
      if (p.k === 'cracker') {
        this.part(p).crackers.push(p);
        continue;
      }
      if (p.mv || p.spin) {
        const g = new THREE.Group();
        const q = this.batch();
        buildDeck(q, p, new THREE.Matrix4(), this.hi, false, this.world, this.water);
        q.build(g);
        g.position.set(p.x, p.y, p.z);
        g.rotation.y = p.yaw;
        into(p, () => {
          this.here.add(g);
          this.moving.push({ p, g });
        });
        continue;
      }
      const m = at(p);
      if (p.slope)
        m.multiply(new THREE.Matrix4().makeShear(0, 0, 0, 0, 0, 0)).multiply(
          new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, p.slope, 0, 0, 0, 1, 0, 0, 0, 0, 1),
        );
      const b = this.part(p).b;
      buildDeck(b, p, m, this.hi, cps.has(p.id) && p.id > 0, this.world, this.water);
      if (cps.has(p.id) && p.k === 'deck' && !p.slope) {
        lantern(b, m, p.hw - 0.42, -p.hd + 0.42);
        lantern(b, m, -p.hw + 0.42, -p.hd + 0.42);
      }
    }
    for (const s of c.signs) into(s, (b) => this.sign(b, at(s), s));
    for (const h of c.haz) into(h, (b) => this.hazard(b, at(h), h));
    for (const a of c.arches) into(a, (b) => this.arch(b, at(a), a));
    if (c.end && c.end.trophy) into(c.end.trophy, (b) => this.trophy(b, at(c.end.trophy)));
    c.cheese.forEach((q, i) => this.part(q).cheese.push(i));
    this.taken = new Map();
    this.parts = this.parts.filter(Boolean);
    for (const p of this.parts) {
      p.b.build(p.g);
      if (p.crackers.length) p.cr = this.crackers(p.crackers, p.g);
      if (p.cheese.length) p.ch = this.cheese(p.cheese, p.g);
    }
    if (this.world !== 'sky') {
      this.land = new Land(this.root, c, this.world, this.sky, this.tex, this.renderer, this.hi);
      this.life = new Life(this.land, c, this.renderer, c.sky, TRIM);
      if (this.world === 'desert') this.scenery(true);
      grow(this.land, this.renderer);
    } else if (c.mode === 'race' || c.mode === 'drop') this.scenery();
  }

  sign(b, m, s) {
    post(b, m, 0.52, 0, 0.62, 0.05);
    post(b, m, -0.52, 0, 0.62, 0.05);
    panel(b, m, 0, 1.12, 0, 1.36, 1.06, s.kind, TRIM[1]);
    panel(
      b,
      new THREE.Matrix4().makeRotationY(Math.PI).premultiply(m),
      0,
      1.12,
      -0.03,
      1.36,
      1.06,
      'rat',
      TRIM[1],
    );
  }

  arch(b, m, a) {
    const fin = a.kind === 'finish';
    const w = a.w - (fin ? 0.55 : 0.5),
      h = fin ? 4.1 : 3.1;
    if (fin) {
      striped(b, m, w, 0, h, 0.13);
      striped(b, m, -w, 0, h, 0.13);
    } else if (STONY[this.world]) {
      // two pillars with a bowl of fire on each
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++)
          b.add(
            i % 2 ? 'frame' : 'deck',
            beamUv(
              put(
                box(0.36 + (i % 2) * 0.05, 0.6, 0.36 + (i % 2) * 0.05, 0.04),
                s * w,
                0.3 + i * 0.6,
                0,
                0,
                i * 0.05,
              ),
              'y',
              i + s,
            ),
            m,
          );
        b.add(
          'paint',
          tint(paintUv(put(box(0.46, 0.14, 0.46, 0.03), s * w, h - 0.12, 0)), TRIM[(a.cp || 0) % 4]),
          m,
        );
        b.add(
          'brass',
          put(
            lathe(
              [
                [0.001, 0],
                [0.12, 0.01],
                [0.24, 0.12],
                [0.27, 0.22],
                [0.22, 0.2],
                [0.001, 0.14],
              ],
              16,
            ),
            s * w,
            h - 0.02,
            0,
          ),
          m,
        );
        b.add(
          'flame',
          put(
            lathe(
              [
                [0.13, 0],
                [0.19, 0.12],
                [0.17, 0.26],
                [0.09, 0.44],
                [0.001, 0.62],
              ],
              14,
            ),
            s * w,
            h + 0.1,
            0,
          ),
          m,
        );
        b.add(
          'flame',
          put(
            lathe(
              [
                [0.09, 0],
                [0.12, 0.1],
                [0.08, 0.22],
                [0.001, 0.36],
              ],
              10,
            ),
            s * w + 0.1,
            h + 0.12,
            0.08,
          ),
          m,
        );
        b.add('ember', put(new THREE.CircleGeometry(0.2, 16).rotateX(-Math.PI / 2), s * w, h + 0.15, 0), m);
      }
    } else {
      for (const s of [-1, 1]) {
        b.add(
          'beam',
          beamUv(
            put(
              lathe(
                [
                  [0.13, 0],
                  [0.13, 0.12],
                  [0.08, 0.2],
                  [0.075, h * 0.96],
                  [0.12, h],
                ],
                14,
              ),
              s * w,
              0,
              0,
            ),
            'y',
          ),
          m,
        );
        b.add(
          'brass',
          put(
            lathe(
              [
                [0.1, 0],
                [0.13, 0.08],
                [0.1, 0.18],
                [0.001, 0.23],
              ],
              14,
            ),
            s * w,
            h,
            0,
          ),
          m,
        );
      }
    }
    if (fin) {
      const t = banner('FINISH', this.renderer);
      this.own.push(t);
      const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide });
      this.own.push(mat);
      const g = this.geo(new THREE.PlaneGeometry(w * 2 - 0.3, 1.05, 24, 4).rotateY(Math.PI));
      const q = new THREE.Mesh(g, mat);
      q.castShadow = true;
      q.applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h - 0.75, 0)));
      this.here.add(q);
      this.flags.push({ g, rest: g.attributes.position.array.slice(), w: w * 2, big: 1 });
      b.add('rope', rope(V(w, h - 0.2, 0), V(-w, h - 0.2, 0), 0.02, 0.025), m);
      // a chequered line on the boards
      b.add('pic', this.checkLine(w), m);
    } else {
      // bunting: little flags on a rope
      const g = this.geo(new THREE.BufferGeometry());
      const pos = [],
        col = [],
        n = Math.round(w * 2.6);
      const A = V(w, h - 0.12, 0),
        B = V(-w, h - 0.12, 0),
        sag = 0.5;
      const P = (t) =>
        A.clone()
          .lerp(B, t)
          .add(V(0, -sag * 4 * t * (1 - t), 0));
      for (let i = 0; i < n; i++) {
        const p0 = P((i + 0.08) / n),
          p1 = P((i + 0.92) / n),
          t = p0
            .clone()
            .lerp(p1, 0.5)
            .add(V(0, -0.44, 0));
        const c = C([0xc22a20, 0xf0e6cf, 0x2a68a8, 0xe0a21b][i % 4]);
        const mid0 = p0.clone().lerp(t, 0.5),
          mid1 = p1.clone().lerp(t, 0.5);
        for (const q of [p0, mid0, p1, p1, mid0, mid1, mid0, t, mid1]) {
          pos.push(q.x, q.y, q.z);
          col.push(c.r, c.g, c.b);
        }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const q = new THREE.Mesh(g, this.mats.cloth);
      q.castShadow = true;
      q.applyMatrix4(m);
      this.here.add(q);
      this.flags.push({ g, rest: g.attributes.position.array.slice(), top: h, w });
      b.add('rope', rope(A, B, sag, 0.018), m);
    }
  }
  checkLine(w) {
    const parts = [];
    const n = Math.round(w * 2);
    for (let i = 0; i < n; i++) {
      const g = new THREE.PlaneGeometry((w * 2) / n, 1).rotateX(-Math.PI / 2);
      picUv(g, 'check');
      parts.push(put(g, -w + ((i + 0.5) * w * 2) / n, 0.006, 0));
    }
    return mergeGeometries(parts);
  }

  trophy(b, m) {
    // a giant wedge of cheese on a stand
    b.add(
      'beam',
      beamUv(
        put(
          lathe(
            [
              [1.25, 0],
              [1.25, 0.16],
              [1.1, 0.24],
              [1.0, 0.3],
              [0.98, 0.7],
              [1.15, 0.78],
              [1.15, 0.9],
            ],
            32,
          ),
          0,
          0,
          0,
        ),
        'x',
      ),
      m,
    );
    b.add(
      'paint',
      tint(
        paintUv(
          lathe(
            [
              [0.99, 0.38],
              [1.03, 0.4],
              [1.03, 0.6],
              [0.99, 0.62],
            ],
            32,
          ),
        ),
        TRIM[2],
      ),
      m,
    );
    b.add('beam', beamUv(put(new THREE.CircleGeometry(1.15, 32).rotateX(-Math.PI / 2), 0, 0.9, 0), 'x'), m);
    this.wedge = new THREE.Mesh(this.geo(wedge(1.5, 1.0, true)), this.mats.cheese);
    this.wedge.castShadow = this.wedge.receiveShadow = true;
    this.wedge.applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.42, 0)));
    this.here.add(this.wedge);
  }

  // ---------------------------------------------------------------- things in the way
  hazard(b, m, h) {
    const add = (g) => {
      this.here.add(g);
      return g;
    };
    if (h.k === 'mallet') {
      const w = (h.w || 3.5) + 0.32;
      if (!gate(b, m, this.world, w, h.H, h.id)) {
        striped(b, m, w, 0, h.H + 0.35, 0.12, -0.6);
        striped(b, m, -w, 0, h.H + 0.35, 0.12, -0.6);
        b.add('beam', beamUv(put(box(w * 2 + 0.5, 0.26, 0.26, 0.03), 0, h.H + 0.02, 0), 'x', h.id), m);
        for (const s of [-1, 1]) {
          b.add('beam', beamUv(put(box(0.7, 0.24, 0.24, 0.03), s * (w - 0.24), -0.42, 0), 'x'), m);
          b.add(
            'beam',
            beamUv(put(box(1.15, 0.13, 0.16, 0.02), s * (w - 0.42), h.H - 0.38, 0, 0, 0, s * 0.8), 'x'),
            m,
          );
        }
      }
      const g = new THREE.Group();
      const q = this.batch(),
        I = new THREE.Matrix4();
      q.add('iron', put(new THREE.CylinderGeometry(0.17, 0.17, 0.36, 16).rotateX(Math.PI / 2), 0, 0, 0), I);
      if (!malletHead(q, this.world, h.L, h.id)) {
        q.add(
          'beam',
          beamUv(
            put(
              lathe(
                [
                  [0.075, 0],
                  [0.09, 0.4],
                  [0.075, h.L * 0.5],
                  [0.1, h.L - 0.5],
                ],
                12,
              ),
              0,
              -h.L + 0.45,
              0,
            ),
            'y',
          ),
          I,
        );
        // the head: a barrel on its side, banded with iron
        const L2 = 0.78,
          r = 0.56;
        const prof = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          prof.push([r * (0.88 + 0.12 * Math.sin(t * Math.PI)), -L2 + t * L2 * 2]);
        }
        prof.unshift([0.001, -L2 - 0.02], [r * 0.82, -L2 - 0.02]);
        prof.push([r * 0.82, L2 + 0.02], [0.001, L2 + 0.02]);
        q.add(
          'beam',
          beamUv(
            put(lathe(prof, 28), 0, 0, 0)
              .rotateZ(Math.PI / 2)
              .translate(0, -h.L, 0),
            'x',
            h.id,
          ),
          I,
        );
        for (const x of [-0.58, 0.58])
          q.add(
            'iron',
            put(
              new THREE.CylinderGeometry(r * 0.95 + 0.025, r * 0.95 + 0.025, 0.14, 28, 1, true).rotateZ(
                Math.PI / 2,
              ),
              x,
              -h.L,
              0,
            ),
            I,
          );
        for (const s of [-1, 1]) {
          const cap = lathe(
            [
              [0.001, 0.025],
              [r * 0.5, 0.02],
              [r * 0.62, 0],
            ],
            28,
          ).rotateZ((-s * Math.PI) / 2);
          q.add('paint', tint(put(cap, s * (L2 + 0.02), -h.L, 0), 0xb0221b), I);
        }
      }
      q.build(g);
      const holder = add(new THREE.Group());
      holder.applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h.H, 0)));
      holder.add(g);
      this.haz.push({ h, up: (t) => (g.rotation.z = malletAngle(h, t)) });
    } else if (h.k === 'pin') {
      const g = new THREE.Group(),
        q = this.batch(),
        I = new THREE.Matrix4();
      if (!spinner(b, q, m, this.world, h.arm)) {
        b.add(
          'beam',
          beamUv(
            lathe(
              [
                [0.36, 0],
                [0.36, 0.1],
                [0.27, 0.16],
                [0.24, 0.62],
                [0.3, 0.68],
                [0.3, 0.76],
              ],
              20,
            ),
            'y',
          ),
          m,
        );
        b.add(
          'brass',
          put(
            lathe(
              [
                [0.3, 0],
                [0.24, 0.07],
                [0.12, 0.11],
                [0.15, 0.2],
                [0.1, 0.3],
                [0.001, 0.33],
              ],
              20,
            ),
            0,
            0.76,
            0,
          ),
          m,
        );
        q.add(
          'iron',
          lathe(
            [
              [0.33, -0.12],
              [0.36, -0.1],
              [0.36, 0.1],
              [0.33, 0.12],
            ],
            20,
          ),
          I,
        );
        for (const s of [-1, 1]) {
          const a = h.arm;
          const pin = lathe(
            [
              [0.05, 0.3],
              [0.055, 0.5],
              [0.15, 0.52],
              [0.175, 0.56],
              [0.185, (a + 0.5) / 2],
              [0.175, a - 0.62],
              [0.15, a - 0.58],
              [0.055, a - 0.56],
              [0.05, a - 0.48],
              [0.085, a - 0.36],
              [0.09, a - 0.14],
              [0.06, a - 0.02],
              [0.001, a],
            ],
            18,
          );
          pin.rotateX((s * Math.PI) / 2);
          q.add('planks', uvMetres(pin, 'z', 0.021, 0.05, 0.1, 0.2), I);
          q.add(
            'paint',
            tint(
              put(
                new THREE.CylinderGeometry(0.188, 0.188, 0.12, 18, 1, true).rotateX(Math.PI / 2),
                0,
                0,
                s * (a - 0.9),
              ),
              0xb0221b,
            ),
            I,
          );
        }
      }
      q.build(g);
      const holder = add(new THREE.Group());
      holder.position.set(h.x, h.y + 0.4, h.z);
      holder.add(g);
      this.haz.push({ h, up: (t) => (g.rotation.y = pinAngle(h, t)) });
    } else if (h.k === 'trap') {
      b.add(
        'planks',
        uvMetres(put(box(1.24, 0.09, 1.86, 0.02), 0, 0.045, 0), 'z', 0.05, 0.09, 0.4 + h.id, 0.3),
        m,
      );
      b.add(
        'pic',
        picUv(
          put(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2).rotateY(Math.PI), 0, 0.093, -0.62),
          'rat',
        ),
        m,
      );
      b.add('brass', put(box(0.34, 0.02, 0.3), 0, 0.11, 0.36), m);
      b.add('cheese', put(wedge(0.3, 0.2, true), 0, 0.22, 0.36), m);
      // the spring, coiled on its rod
      const pts = [];
      for (const s of [-1, 1])
        for (let i = 0; i <= 60; i++) {
          const t = i / 60,
            a = t * TAU * 6;
          pts.push(V(s * (0.12 + t * 0.34), 0.15 + Math.sin(a) * 0.062, Math.cos(a) * 0.062));
        }
      for (const s of [0, 1])
        b.add(
          'steel',
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(s * 61, s * 61 + 61)), 90, 0.014, 5),
          m,
        );
      b.add(
        'steel',
        put(new THREE.CylinderGeometry(0.018, 0.018, 1.06, 8).rotateZ(Math.PI / 2), 0, 0.15, 0),
        m,
      );
      const g = new THREE.Group(),
        q = this.batch();
      const bar = new THREE.CatmullRomCurve3(
        [
          V(0.5, 0, 0),
          V(0.5, 0, 0.62),
          V(0.47, 0, 0.74),
          V(0.38, 0, 0.78),
          V(-0.38, 0, 0.78),
          V(-0.47, 0, 0.74),
          V(-0.5, 0, 0.62),
          V(-0.5, 0, 0),
        ],
        false,
        'catmullrom',
        0.1,
      );
      q.add('steel', new THREE.TubeGeometry(bar, 40, 0.026, 7), new THREE.Matrix4());
      q.build(g);
      const holder = add(new THREE.Group());
      holder.applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.15, 0)));
      holder.add(g);
      // open it lies back towards you; when it snaps it swings over
      this.haz.push({
        h,
        up: (t) => {
          const s = t - (this.snap.get(h.id) ?? -99);
          const k = s < 0.07 ? s / 0.07 : s < 1.2 ? 1 : s < 1.8 ? 1 - (s - 1.2) / 0.6 : 0;
          g.rotation.x = -Math.PI + 0.09 + k * (Math.PI - 0.12);
        },
      });
    } else if (h.k === 'paw') {
      const s = h.side; // 1: from the right, which is -x
      const x0 = -s * (h.hw + 1.75);
      // it lives in a little house beside the deck
      const w = m.clone().multiply(new THREE.Matrix4().makeTranslation(-s * (h.hw + 0.78), 0, 0));
      if (s < 0) w.multiply(new THREE.Matrix4().makeRotationY(Math.PI));
      const look = add(new THREE.Group());
      look.applyMatrix4(w);
      const eyes = den(b, look, w, this.world, TRIM);
      const g = new THREE.Group();
      const cut = [];
      let jaw = null,
        fluff = null;
      if (this.world === 'sea') {
        const [arm, pincer] = crabGeo();
        const a = new THREE.Mesh(this.geo(cuttable(arm)), this.mats.shiny);
        cut.push(a.geometry.userData.cut);
        jaw = new THREE.Mesh(pincer, this.mats.shiny);
        a.castShadow = jaw.castShadow = a.receiveShadow = true;
        g.add(a, jaw);
      } else {
        const [core, shell, pads] = pawGeo(this.hi, this.world);
        const a = new THREE.Mesh(this.geo(cuttable(core)), furMat(false)),
          f = new THREE.Mesh(this.geo(cuttable(shell)), furMat(true)),
          q = new THREE.Mesh(pads, this.mats.cloth);
        cut.push(a.geometry.userData.cut, f.geometry.userData.cut);
        fluff = f;
        a.castShadow = true;
        a.receiveShadow = f.receiveShadow = true;
        g.add(a, f, q);
      }
      const flap = new THREE.Group(),
        fb = this.batch();
      fb.add(
        'paint',
        tint(paintUv(put(box(0.05, 1.34, 1.6, 0.02), 0, -0.67, 0), 'z'), TRIM[1]),
        new THREE.Matrix4(),
      );
      fb.build(flap);
      const holder = add(new THREE.Group());
      holder.applyMatrix4(m);
      holder.add(g, flap);
      flap.position.set(-s * (h.hw + 0.8), 1.56, 0);
      g.rotation.y = s > 0 ? 0 : Math.PI;
      this.haz.push({
        h,
        up: (t, cam) => {
          const e = pawReach(h, t);
          // wide awake just before it strikes, else it blinks now and then
          const lid =
            e > 0 ? 1 : 0.62 - 0.6 * Math.max(0, 1 - Math.abs(((t * 0.37 + h.id * 0.31) % 1) - 0.5) * 30);
          for (const q of eyes) q.scale.set(1, lid, 1);
          const u = (((t / h.per + h.ph) % 1) + 1) % 1;
          const wig = u > 0.5 && u < 0.68 ? Math.sin(t * 26) * 0.09 : 0;
          g.visible = e > 0.001;
          g.position.set(x0 + s * (e * (h.reach + 1.3) - 0.1), 0.62 + wig * 0.3 + (e > 0.9 ? 0 : 0.04), 0);
          g.rotation.z = s * (-0.05 + wig) * (s > 0 ? 1 : -1);
          flap.rotation.z = s * Math.min(1.5, e * 9);
          if (e > 0) {
            for (const f of cut) f(-(h.hw + 2.35) - s * g.position.x);
            if (fluff) fluff.visible = !cam || cam.position.distanceToSquared(holder.position) < 2600;
          }
          if (jaw) {
            // snip, snip
            const o = e > 0.2 ? 0.28 + 0.34 * Math.abs(Math.sin(t * 13)) : 0.2;
            jaw.position.set(0.02, 0.02, 0.12);
            jaw.rotation.y = -o;
          }
        },
      });
    } else if (h.k === 'jet') {
      b.add(
        STONY[this.world] ? 'frame' : 'beam',
        beamUv(
          lathe(
            [
              [0.95, 0.002],
              [0.93, 0.05],
              [0.72, 0.06],
              [0.66, 0.02],
            ],
            24,
          ),
          'x',
        ),
        m,
      );
      b.add('dark', put(new THREE.CircleGeometry(0.68, 24).rotateX(-Math.PI / 2), 0, 0.008, 0), m);
      for (let i = 0; i < 5; i++)
        b.add('iron', put(box(0.05, 0.03, 1.3 * Math.cos((i - 2) * 0.36), 0.01), (i - 2) * 0.25, 0.03, 0), m);
      const g = add(jetMesh(this.world));
      g.applyMatrix4(m);
      this.own.push(g.material);
      this.haz.push({
        h,
        up: (t) => {
          const k = jetHeight(h, t);
          g.visible = k > 0.01;
          g.material.uniforms.uK.value = k * (k < 0.2 ? 1.2 + Math.sin(t * 40) * 0.35 : 1);
          g.material.uniforms.uT.value = t % 200;
        },
      });
    } else if (h.k === 'gust') {
      const g = add(gustMesh(this.world, h, this.hi));
      g.applyMatrix4(m);
      this.own.push(g.material);
      // a windsock on the side it blows from
      const x = h.dir * (h.hw - 1.1);
      b.add(
        'beam',
        beamUv(
          put(
            lathe(
              [
                [0.09, -0.6],
                [0.075, 0.2],
                [0.05, 3.1],
                [0.07, 3.16],
                [0.001, 3.2],
              ],
              10,
            ),
            x,
            0,
            0,
          ),
          'y',
          h.id,
        ),
        m,
      );
      const sock = add(new THREE.Group());
      const parts = [];
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Group(),
          q = this.batch(),
          r0 = 0.24 - i * 0.03;
        q.add(
          'cloth',
          tint(
            new THREE.CylinderGeometry(r0 - 0.03, r0, 0.36, 16, 1, true).translate(0, 0.18, 0),
            i % 2 ? 0xf3ead4 : 0xc22a20,
          ),
          new THREE.Matrix4(),
        );
        if (!i)
          q.add('iron', new THREE.TorusGeometry(r0, 0.02, 6, 18).rotateX(Math.PI / 2), new THREE.Matrix4());
        q.build(s);
        s.position.y = i ? 0.35 : 0;
        (parts[i - 1] || sock).add(s);
        parts.push(s);
      }
      sock.applyMatrix4(m.clone().multiply(new THREE.Matrix4().makeTranslation(x - h.dir * 0.12, 3, 0)));
      this.haz.push({
        h,
        up: (t) => {
          const k = gustForce(h, t);
          g.visible = k > 0.01;
          g.material.uniforms.uK.value = k;
          g.material.uniforms.uT.value = t % 500;
          // limp it hangs down, in the wind it stands straight out
          const hang = lerp(2.75, 1.62, Math.min(1, k * 1.3)) + Math.sin(t * 7) * 0.05 * k;
          parts[0].rotation.z = h.dir * hang;
          for (let i = 1; i < 5; i++)
            parts[i].rotation.z = h.dir * (lerp(0.1, 0, k) + Math.sin(t * 13 - i * 1.3) * 0.13 * k);
        },
      });
    } else if (h.k === 'orange') {
      if (!this.oGeo) {
        const R = roller(this.world, h.r, this.hi);
        if (R) {
          this.oGeo = this.geo(R.geo);
          this.oMat = this.mats[R.mat];
          this.leafGeo = R.extra ? this.geo(R.extra) : null;
          this.leafMat = this.mats[R.extraMat];
        }
      }
      if (!this.oGeo) {
        this.oMat = this.mats.peel;
        this.leafMat = this.mats.leaf;
        this.oGeo = this.geo(new THREE.SphereGeometry(h.r, this.hi ? 32 : 20, this.hi ? 24 : 14));
        const p = this.oGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i) / h.r;
          const k = 1 - 0.09 * Math.pow(Math.abs(y), 6);
          p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.97, p.getZ(i) * k);
        }
        this.leafGeo = this.geo(
          mergeGeometries(
            [0, 1, 2, 3, 4].map((i) =>
              put(
                new THREE.ConeGeometry(0.05, 0.16, 5).rotateX(1.35).translate(0, h.r * 0.9, 0.07),
                0,
                0,
                0,
                0,
                (i / 5) * TAU,
              ),
            ),
          ),
        );
      }
      const g = add(new THREE.Group());
      const o = new THREE.Mesh(this.oGeo, this.oMat);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
      if (this.leafGeo) g.add(new THREE.Mesh(this.leafGeo, this.leafMat));
      const ax = V(h.cos, 0, -h.sin);
      const lean = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.9 + h.id);
      this.haz.push({
        h,
        up: (t) => {
          const d = orangeRun(h, t) * h.run;
          const over = Math.max(0, d - h.len);
          g.position.set(
            h.x - h.sin * d,
            h.y -
              h.slope * Math.min(d, h.len) +
              h.r * Math.min(1, d * 1.5 + 0.02) -
              over * over * 0.55 -
              over * 0.3,
            h.z - h.cos * d,
          );
          g.scale.setScalar(Math.min(1, d * 1.5 + 0.02));
          g.quaternion.setFromAxisAngle(ax, -d / h.r).multiply(lean);
        },
      });
    } else if (h.k === 'boost') {
      const g = put(new THREE.PlaneGeometry(1.9, 2.5).rotateX(-Math.PI / 2).rotateY(Math.PI), 0, 0.012, 0);
      b.add('boost', g, m);
      for (const s of [-1, 1])
        b.add('paint', tint(paintUv(put(box(0.09, 0.03, 2.6), s * 1.0, 0.01, 0), 'z'), TRIM[2]), m);
    } else if (h.k === 'sponge') {
      const g = add(new THREE.Group()),
        q = this.batch(),
        I = new THREE.Matrix4();
      if (!bouncer(q, this.world, this.hi)) {
        q.add(
          'sponge',
          tint(uvMetres(put(box(1.9, 0.34, 1.9, 0.07), 0, 0.17, 0), 'z', 0.55, 0.55), 0xe8b32a),
          I,
        );
        q.add('sponge', tint(uvMetres(put(box(1.92, 0.1, 1.92, 0.04), 0, 0.38, 0), 'z', 2, 2), 0x2f7a3f), I);
      }
      q.build(g);
      g.applyMatrix4(m);
      this.haz.push({
        h,
        up: (t) => {
          const s = t - (this.squash.get(h.id) ?? -99);
          g.scale.set(1, s < 1 ? 1 - 0.62 * Math.exp(-s * 5) * Math.cos(s * 20) : 1, 1);
        },
      });
    }
  }

  crackers(list, into) {
    const S = list[0].hw * 2,
      th = 0.17;
    const g = this.geo(box(S, th, S, 0.05).translate(0, -th / 2, 0));
    uvMetres(g, 'z', 1 / S, 1 / S, S / 2, S / 2);
    // the same cracker in pieces
    const sh = this.geo(shards(S, th));
    const cr = {
      list,
      a: new THREE.InstancedMesh(g, this.mats.cracker, list.length),
      b: new THREE.InstancedMesh(sh, this.mats.cracker, list.length),
      key: new Int8Array(list.length).fill(-1),
    };
    for (const m of [cr.a, cr.b]) {
      m.castShadow = m.receiveShadow = true;
      // (they fall: a sphere with room below them)
      m.boundingSphere = new THREE.Box3()
        .setFromPoints(list.map((p) => V(p.x, p.y - 6, p.z).clone()))
        .getBoundingSphere(new THREE.Sphere());
      m.boundingSphere.radius += 9;
      into.add(m);
    }
    return cr;
  }
  updateCrackers(cr, t, w) {
    const { list, a, b, key } = cr;
    const wait = w.sticky ? CRUMBLE_DROP : CRUMBLE;
    let da = false,
      db = false;
    const zero = M4.clone().makeScale(0, 0, 0);
    for (let i = 0; i < list.length; i++) {
      const p = list[i],
        dt = t - w.broken[p.id];
      // 0 whole, 1 cracked, 2 shaking or falling, 3 gone, 4 growing back
      const k =
        dt < 0
          ? t >= w.crack[p.id]
            ? 1
            : 0
          : dt < wait + 1.6
            ? 2
            : !w.sticky && dt > REGROW - 0.35
              ? dt > REGROW
                ? 0
                : 4
              : 3;
      if (k === key[i] && k !== 2 && k !== 4) continue;
      key[i] = k;
      let y = 0,
        rx = 0,
        rz = 0,
        s = 1;
      if (k === 2) {
        const f = Math.max(0, dt - wait);
        const j = f > 0 ? 0 : 0.012 + dt * 0.03;
        y = -0.03 - 11 * f * f + Math.sin(t * 60 + i) * j;
        rx = f * f * 1.6 * Math.sin(i * 3.1) + Math.sin(t * 47 + i) * j;
        rz = f * f * 1.6 * Math.cos(i * 1.7) + Math.cos(t * 53 + i) * j;
        s = 1 - ss(1.2, 1.6, f) * 0.6;
      } else if (k === 4) s = Math.max(0.01, (dt - REGROW + 0.35) / 0.35);
      M4.compose(V(p.x, p.y + y, p.z), Q.setFromEuler(E.set(rx, p.yaw, rz, 'YXZ')), V(s, s, s));
      a.setMatrixAt(i, k === 0 || k === 4 ? M4 : zero);
      b.setMatrixAt(i, k === 1 || k === 2 ? M4 : zero);
      da = db = true;
    }
    if (da) a.instanceMatrix.needsUpdate = true;
    if (db) b.instanceMatrix.needsUpdate = true;
  }

  cheese(list, into) {
    const m = new THREE.InstancedMesh(
      (this.bit ||= this.geo(wedge(0.5, 0.32, this.hi))),
      this.mats.cheese,
      list.length,
    );
    m.castShadow = true;
    m.boundingSphere = new THREE.Box3()
      .setFromPoints(
        list.map((i) => V(this.course.cheese[i].x, this.course.cheese[i].y, this.course.cheese[i].z).clone()),
      )
      .getBoundingSphere(new THREE.Sphere());
    m.boundingSphere.radius += 2;
    into.add(m);
    return { m, list };
  }
  updateCheese(ch, t) {
    const L = this.course.cheese;
    for (let j = 0; j < ch.list.length; j++) {
      const i = ch.list[j],
        c = L[i];
      const got = this.taken.get(i);
      let s = 1,
        y = Math.sin(t * 2.4 + i * 0.7) * 0.07;
      if (got !== undefined) {
        const k = (t - got) / 0.32;
        s = k >= 1 || k < 0 ? 0 : (1 - k) * (1 + k * 1.4);
        y += k * 0.9;
      }
      M4.compose(
        V(c.x, c.y + y, c.z),
        Q.setFromEuler(E.set(0.22, t * 1.9 + i * 0.5, 0.1, 'YXZ')),
        V(s, s, s),
      );
      ch.m.setMatrixAt(j, M4);
    }
    ch.m.instanceMatrix.needsUpdate = true;
  }

  /** Far away: hot-air balloons, and little decks with toy blocks that nobody rolls on. */
  scenery(just = false) {
    const c = this.course,
      rnd = rngFrom(c.len * 7 + 3);
    const P = c.path;
    const mid = (f) => (c.point ? c.point(c.len * f) : P[0]);
    this.balloons = [];
    const cols = [
      [0xb3241c, 0xf3ead4],
      [0x2a68a8, 0xf0c04a],
      [0x2b8c78, 0xf3ead4],
      [0xd9861c, 0x7a2236],
      [0x6b3f8c, 0xf0d9a0],
    ];
    const n = just ? (this.hi ? 5 : 3) : this.hi ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const p =
        c.mode === 'drop'
          ? { x: 0, y: 0, z: 0, dx: Math.sin(i), dz: Math.cos(i) }
          : { ...c.point((c.len * (i + 0.5)) / n) };
      const side = i % 2 ? 1 : -1,
        far = 55 + rnd() * 90;
      const g = new THREE.Group();
      const b = this.batch();
      hotAir(b, cols[i % cols.length], this.hi);
      b.build(g, false).forEach((q) => (q.receiveShadow = false));
      g.position.set(
        p.x - p.dz * side * far + p.dx * 40,
        p.y + (just ? 24 : 6) + rnd() * 26,
        p.z + p.dx * side * far + p.dz * 40,
      );
      g.scale.setScalar(1 + rnd() * 0.7);
      // never right beside the course: out until there is air between
      for (let k = 0; k < 12 && P.some((q) => Math.hypot(q.x - g.position.x, q.z - g.position.z) < 48); k++) {
        g.position.x -= p.dz * side * 12;
        g.position.z += p.dx * side * 12;
      }
      this.root.add(g);
      this.balloons.push({ g, y: g.position.y, ph: rnd() * 9 });
    }
    if (just || c.mode === 'drop') return;
    const b = this.batch();
    const clear = (x, z) => P.every((q) => Math.hypot(q.x - x, q.z - z) > 17);
    for (let i = 0, k = 0; i < 40 && k < (this.hi ? 7 : 4); i++) {
      const p = c.point(rnd() * c.len);
      const side = rnd() < 0.5 ? 1 : -1,
        far = 19 + rnd() * 26;
      const x = p.x - p.dz * side * far,
        z = p.z + p.dx * side * far;
      if (!clear(x, z)) continue;
      k++;
      const o = {
        id: 500 + i * 3,
        k: 'deck',
        hw: 2 + rnd() * 2.4,
        hd: 2 + rnd() * 2.4,
        rails: 0,
        trim: k,
        mv: null,
      };
      const m = new THREE.Matrix4().makeRotationY(rnd() * TAU).setPosition(x, p.y - 3 + rnd() * 6, z);
      buildDeck(b, o, m, this.hi, false);
      toyBlocks(b, m, rnd, o);
      lantern(b, m, o.hw - 0.4, o.hd - 0.4);
      if (rnd() < 0.7) {
        striped(b, m, -o.hw + 0.5, o.hd - 0.5, 2.8, 0.1);
        striped(b, m, -o.hw + 0.5, -o.hd + 0.5, 2.8, 0.1);
        b.add('rope', rope(V(-o.hw + 0.5, 2.7, o.hd - 0.5), V(-o.hw + 0.5, 2.7, -o.hd + 0.5), 0.3), m);
      }
    }
    b.build(this.root, false);
  }

  // ---------------------------------------------------------------- every frame
  /** The top of the water, the lava or the ground here (or nothing but clouds). */
  floor(x, z) {
    return this.land ? Math.max(this.land.liquid, this.land.height(x, z)) : -1e9;
  }
  /** What a rat falls into here: 'water', 'lava', 'snow', 'sand', 'leaves' or 'cloud'. */
  soft(x, z) {
    const { land, world } = this;
    if (!land) return 'cloud';
    if (land.liquid > land.height(x, z)) return land.def.liquid.kind;
    return { snow: 'snow', desert: 'sand', jungle: 'leaves', sea: 'sand', lava: 'ash' }[world];
  }
  update(t, w, cam, h = 700) {
    if (this.land) {
      this.land.update(t, cam);
      this.life.update(t, cam, h);
    }
    // endless courses end in the haze; the others are there to be seen all the way
    const far =
      this.course.id === 'endless'
        ? (this.world === 'sky' ? 290 : 215) - (this.hi ? 0 : 50)
        : this.hi
          ? 1e9
          : 330;
    for (const p of this.parts) {
      p.g.visible = !cam || Math.hypot(p.x - cam.position.x, p.z - cam.position.z) < far + PART / 2;
      if (!p.g.visible) continue;
      if (p.cr) this.updateCrackers(p.cr, t, w);
      if (p.ch) this.updateCheese(p.ch, t);
    }
    for (const { p, g, part } of this.moving) {
      if (!part.g.visible) continue;
      if (p.mv) {
        pose(p, t, g.position);
      }
      if (p.spin) g.rotation.y = p.yaw + p.spin * t;
    }
    for (const h of this.haz) if (h.part.g.visible) h.up(t, cam);
    this.mats.boost.uniforms.uT.value = t % 100;
    this.mats.flame.uniforms.uT.value = t % 200;
    for (const b of this.balloons || []) {
      b.g.position.y = b.y + Math.sin(t * 0.22 + b.ph) * 1.4;
      b.g.rotation.y = t * 0.03 + b.ph;
    }
    for (const f of this.flags) {
      // (cloth far away: nobody sees it move)
      if (
        !f.part.g.visible ||
        (cam && Math.hypot(f.part.x - cam.position.x, f.part.z - cam.position.z) > 110)
      )
        continue;
      const p = f.g.attributes.position,
        r = f.rest;
      for (let i = 0; i < p.count; i++) {
        const x = r[i * 3],
          y = r[i * 3 + 1];
        const loose = f.big
          ? (0.5 - y) * 0.16 + 0.02
          : clamp(f.top - 0.12 - y - 0.5 * (1 - (x / f.w) * (x / f.w)), 0, 0.5) * 0.34;
        p.setZ(
          i,
          r[i * 3 + 2] +
            Math.sin(t * 3.4 + x * 1.7 + y * 2) * loose +
            Math.sin(t * 5.3 + x * 3.1) * loose * 0.4,
        );
      }
      p.needsUpdate = true;
    }
  }
  /** As good as new: the same course from the start. */
  fresh() {
    this.squash.clear();
    this.snap.clear();
    this.taken?.clear();
    this.root.visible = true;
  }
  dispose() {
    this.life?.dispose();
    this.land?.dispose();
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    });
    for (const o of this.own) o.dispose();
  }
}

// ---------------------------------------------------------------- bigger shapes
/** A wedge of cheese with holes in its cut sides, coloured per vertex. */
export function wedge(size, h, fine) {
  const n = fine ? 26 : 9;
  const R = size,
    A = 0.62;
  const parts = [];
  const rind = C(0xc87a12),
    pale = C(0xf4bd3e),
    hole = C(0xa8650c),
    c = new THREE.Color();
  const rnd = rngFrom(5);
  const pits = Array.from({ length: 9 }, () => ({
    u: 0.1 + rnd() * 0.75,
    v: 0.16 + rnd() * 0.68,
    r: 0.05 + rnd() * 0.085,
  }));
  const face = (f, inset, seed, rim) => {
    const g = new THREE.PlaneGeometry(1, 1, n, Math.max(4, Math.round(n * 0.6)));
    const p = g.attributes.position,
      uv = g.attributes.uv,
      col = new Float32Array(p.count * 3);
    const a = V(0, 0, 0),
      nn = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i);
      f(u, v, a, nn);
      let dip = 0,
        dk = 0;
      if (inset)
        for (const q of pits) {
          const d = Math.hypot((u - ((q.u + seed) % 0.9)) * 1.5, v - q.v) / q.r;
          if (d < 1.15) {
            dip = Math.max(dip, q.r * 0.75 * Math.sqrt(Math.max(0, 1 - d * d)));
            dk = Math.max(dk, ss(0, 0.4, 1.12 - d));
          }
        }
      a.addScaledVector(nn, -dip * h);
      p.setXYZ(i, a.x, a.y, a.z);
      c.copy(rim ? rind : pale).lerp(hole, dk * 0.8);
      if (!rim) c.lerp(rind, ss(0.93, 1, u) * 0.7);
      c.toArray(col, i * 3);
      uv.setXY(i, u * 0.9, v * 0.6);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    parts.push(g);
  };
  const flip = (g) => {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    g.computeVertexNormals();
  };
  const cx = R * 0.58;
  const pt = (a, r, y, o) => o.set(Math.cos(a) * r - cx, y, Math.sin(a) * r);
  // cut sides, top, bottom, rind
  face((u, v, o, m) => (pt(A, u * R, (v - 0.5) * h, o), m.set(-Math.sin(A), 0, Math.cos(A))), true, 0);
  face((u, v, o, m) => (pt(-A, u * R, (v - 0.5) * h, o), m.set(-Math.sin(A), 0, -Math.cos(A))), true, 0.37);
  flip(parts[1]);
  face((u, v, o, m) => (pt(lerp(A, -A, v), u * R, h / 2, o), m.set(0, 1, 0)), true, 0.61);
  face((u, v, o, m) => (pt(lerp(A, -A, v), u * R, -h / 2, o), m.set(0, -1, 0)), false, 0);
  flip(parts[3]);
  face((u, v, o, m) => (pt(lerp(A, -A, u), R, (v - 0.5) * h, o), m.set(1, 0, 0)), false, 0, true);
  return mergeGeometries(parts);
}

function shards(S, th) {
  // cut a square along a few cracks that meet near the middle
  const rnd = rngFrom(3);
  const q = S / 2 - 0.02;
  const rim = [
    [-q, -q],
    [-0.1 * S, -q],
    [q, -q],
    [q, 0.16 * S],
    [q, q],
    [0.05 * S, q],
    [-q, q],
    [-q, 0.05 * S],
  ];
  const mid = [0.06 * S, -0.04 * S];
  const parts = [];
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i],
      b = rim[(i + 1) % rim.length];
    const jag = (p) => [
      lerp(mid[0], p[0], 0.5) + (p[1] - mid[1]) * 0.09,
      lerp(mid[1], p[1], 0.5) - (p[0] - mid[0]) * 0.09,
    ];
    const poly = [mid, jag(a), a, b, jag(b)];
    const cx = poly.reduce((s, p) => s + p[0], 0) / 5,
      cy = poly.reduce((s, p) => s + p[1], 0) / 5;
    const s = new THREE.Shape(
      poly.map((p) => new THREE.Vector2(lerp(cx, p[0], 0.965), lerp(cy, p[1], 0.965))),
    );
    const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false });
    g.rotateX(Math.PI / 2).rotateY(0);
    put(g, 0, -0.012 - rnd() * 0.03, 0, (rnd() - 0.5) * 0.035, 0, (rnd() - 0.5) * 0.035);
    parts.push(uvMetres(g, 'z', 1 / S, 1 / S, S / 2, S / 2));
  }
  return mergeGeometries(parts);
}

const PAW = {};
/** A cat's front leg reaching out along +x, with fur, toes, claws and pads: ginger, tiger, snow leopard, panther. */
function pawGeo(hi, world) {
  if (PAW[world]) return PAW[world];
  const [furC, darkC, toeC, stripes, clawC] = PAWS[world] || PAWS.sky;
  const balls = [];
  const add = (x, y, z, rx, ry, rz) => {
    const g = new THREE.SphereGeometry(1, hi ? 24 : 16, hi ? 16 : 10);
    balls.push(put(g, x, y, z, 0, 0, 0, [rx, ry, rz]));
  };
  const arm = new THREE.CylinderGeometry(0.42, 0.52, 9, hi ? 24 : 16, 36, true)
    .rotateZ(-Math.PI / 2)
    .translate(-4.6, 0.02, 0);
  balls.push(arm);
  add(0, 0, 0, 0.62, 0.5, 0.62);
  for (const [z, x] of [
    [-0.42, 0.34],
    [-0.15, 0.5],
    [0.15, 0.5],
    [0.42, 0.34],
  ])
    add(x, -0.06, z, 0.27, 0.26, 0.185);
  const base = mergeGeometries(balls.map((g) => (g.index ? g : g)));
  for (const k of ['uv']) base.deleteAttribute(k);
  const p = base.attributes.position,
    n = p.count;
  const col = new Float32Array(n * 3),
    len = new Float32Array(n).fill(0.075);
  const a = C(furC),
    s = C(darkC),
    w = C(toeC),
    c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    // stripes, or spots like the snow leopard's
    const mark = stripes
      ? ss(
          stripes > 6 ? 0.55 : 0.25,
          0.75,
          Math.sin(x * stripes + Math.sin(z * 5) * 0.5 + Math.abs(y) * 0.8) * 0.5 + 0.5,
        )
      : ss(
          0.2,
          0.5,
          Math.sin(x * 9 + Math.sin(z * 7 + y * 5)) * Math.sin(Math.atan2(z, y) * 4 + Math.sin(x * 3) * 2) -
            0.1,
        );
    c.copy(a).lerp(s, mark * ss(0.2, -0.2, -y - 0.05));
    c.lerp(w, ss(-0.25, 0.12, x));
    c.toArray(col, i * 3);
  }
  base.setAttribute('color', new THREE.BufferAttribute(col, 3));
  base.setAttribute('aL', new THREE.BufferAttribute(len, 1));
  const N = hi ? 9 : 5;
  const layer = (k) => {
    const g = base.clone();
    g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n).fill(k / N), 1));
    return g;
  };
  const core = layer(0),
    shell = mergeGeometries(Array.from({ length: N }, (_, i) => layer(i + 1)));
  const pads = [];
  pads.push(
    tint(put(new THREE.SphereGeometry(1, 16, 10), 0.08, -0.4, 0, 0, 0, 0, [0.28, 0.16, 0.3]), 0xe58a8a),
  );
  for (const [z, x] of [
    [-0.42, 0.46],
    [-0.15, 0.62],
    [0.15, 0.62],
    [0.42, 0.46],
  ]) {
    pads.push(
      tint(put(new THREE.SphereGeometry(1, 12, 8), x, -0.24, z, 0, 0, 0, [0.12, 0.09, 0.09]), 0xe58a8a),
    );
    pads.push(
      tint(put(new THREE.ConeGeometry(0.035, 0.2, 7).rotateZ(-Math.PI / 2 - 0.5), x + 0.3, -0.12, z), clawC),
    );
  }
  byLength(core);
  byLength(shell);
  PAW[world] = [core, shell, mergeGeometries(pads)];
  for (const g of PAW[world]) g.userData.shared = true;
  return PAW[world];
}

function toyBlocks(b, m, rnd, o) {
  const s = 0.95;
  const spots = [
    [0, 0],
    [1.05, 0.1],
    [0.5, 0.05, 1],
  ];
  const x0 = -0.4 + rnd() * 0.6,
    z0 = -0.6 + rnd();
  spots.forEach(([x, z, up], i) => {
    const k = m
      .clone()
      .multiply(
        new THREE.Matrix4().makeRotationY(0.15 - i * 0.2).setPosition(x0 + x, s / 2 + (up ? s : 0), z0 + z),
      );
    b.add('planks', uvMetres(box(s, s, s, 0.05), 'z', 0.02, 0.04, 3 + i, 5 + i), k);
    const pics = ['cheese', 'rat', 'paw'];
    for (let f = 0; f < 4; f++) {
      const q = k.clone().multiply(new THREE.Matrix4().makeRotationY((f * Math.PI) / 2));
      b.add(
        'pic',
        picUv(put(new THREE.PlaneGeometry(s * 0.72, s * 0.72), 0, 0, s / 2 + 0.004), pics[(i + f) % 3]),
        q,
      );
    }
  });
}

function hotAir(b, cols, hi) {
  const I = new THREE.Matrix4();
  const R = 5.4;
  const prof = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22,
      a = t * Math.PI;
    const k = t < 0.5 ? 1 : 1 - 0.32 * ss(0.5, 1, t) * Math.sin(a) - 0;
    prof.push([Math.max(0.9 * ss(0.72, 1, t), Math.sin(a) * R * k), Math.cos(a) * R * (t > 0.5 ? 1.28 : 1)]);
  }
  prof.reverse();
  let g = lathe(prof, hi ? 48 : 32);
  let p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const gore = ((Math.atan2(p.getX(i), p.getZ(i)) / TAU) * 16 + 16) % 1;
    const puff = 1 + 0.028 * Math.sin(gore * Math.PI);
    p.setXYZ(i, p.getX(i) * puff, p.getY(i), p.getZ(i) * puff);
  }
  g.computeVertexNormals();
  // one colour for each triangle, so the seams between the strips stay sharp
  g = g.toNonIndexed();
  p = g.attributes.position;
  const col = new Float32Array(p.count * 3),
    c0 = C(cols[0]),
    c1 = C(cols[1]),
    c2 = c0.clone().multiplyScalar(0.75);
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2),
      y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3,
      z = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2);
    const strip = Math.floor((Math.atan2(x, z) / TAU) * 16 + 16);
    const c = y > 0 && y < 0.95 ? c2 : y < -5.6 ? c2 : strip % 2 ? c0 : c1;
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  b.add('cloth', g, I);
  b.add(
    'beam',
    beamUv(
      put(
        lathe(
          [
            [0.62, 0],
            [0.72, 0.9],
            [0.76, 0.95],
            [0.7, 1.0],
          ],
          12,
        ),
        0,
        -10.2,
        0,
      ),
      'y',
    ),
    I,
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.7;
    b.add(
      'rope',
      rope(
        V(Math.sin(a) * 0.7, -9.25, Math.cos(a) * 0.7),
        V(Math.sin(a) * 0.95, -6.8, Math.cos(a) * 0.95),
        0,
        0.03,
      ),
      I,
    );
  }
}
