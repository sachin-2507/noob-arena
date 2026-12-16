// 3D jet models, built from simple shapes. Forward is +z, up is +y (so the jet's left is +x).
// Draw calls per jet: the hull (paint, trim and dark metal in one mesh with vertex colours), the canopy,
// one additive "lamps" mesh (flames, nozzle glow, hover pads, nav lights, glow halos, all drawn by one
// small shader) and the glow on the road. Bots add a name label.
import { HOVER } from './data.js';
import { mergeGeos, shape, mirrored } from './geo.js';
import { glowTex, labelTex } from './tex.js';

let GLOW = null;
const WINGS = {
  swept: [
    [0.4, -0.8],
    [3.4, 1.6],
    [3.5, 2.4],
    [0.4, 1.8],
  ],
  delta: [
    [0.3, -1.7],
    [3.5, 2.1],
    [3.6, 2.6],
    [0.3, 2.4],
  ],
  forward: [
    [0.4, 0.5],
    [3.2, -0.7],
    [3.5, 0.1],
    [0.4, 2.0],
  ],
};
const DARK = 0x1b1e24;

const lightness = (hex) => {
  const n = parseInt(String(hex).slice(1), 16);
  return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
const trimFor = (c) => (lightness(c) > 0.6 ? 0x24272e : 0xf2f2f0);
const lerp = (a, b, t) => a + (b - a) * t;
// a wing outline edge at span x: the leading edge runs p0 -> p1, the trailing edge p3 -> p2
const edgeAt = (a, b, x) => lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));

/* ---------- the lamps shader: flames, nozzle glow, pads, nav lights, halos ----------
   aInfo = (cx, cy, kind, extra). kind 0 outer flame, 1 flame core, 2 nozzle disc, 3 nav light (extra =
   0 red, 1 green, 2 white strobe), 4 nozzle halo, 5 hover pad. Flames are built with z in [-1, 0] and
   stretched here; halos and lights are camera-facing quads (all four corners share one position). */
const LAMP_VERT = /* glsl */ `
uniform float uT, uLen, uWide, uZ, uThr, uBoost, uKick;
attribute vec4 aInfo;
varying vec2 vUv;
varying float vK, vT, vE, vF;
void main() {
  vec3 p = position;
  float k = aInfo.z;
  vUv = uv; vK = k; vE = aInfo.w; vT = 0.0; vF = 1.0;
  vec4 mv;
  if (k < 1.5) {
    float t = clamp(-p.z, 0.0, 1.0);
    vT = t;
    float fl = 1.0 + 0.11 * sin(uT * 61.0 + aInfo.w * 5.0 + t * 7.0) + 0.07 * sin(uT * 37.0 + aInfo.w * 11.0);
    float L = uLen * (k > 0.5 ? 0.62 : 1.0) * fl;
    float sw = uWide * (1.0 + 0.08 * sin(uT * 45.0 + t * 14.0 + aInfo.w * 3.0));
    p.xy = aInfo.xy + (p.xy - aInfo.xy) * sw;
    p.z = uZ - t * L;
    mv = modelViewMatrix * vec4(p, 1.0);
    vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  } else if (k > 2.5 && k < 4.5) {
    mv = modelViewMatrix * vec4(p, 1.0);
    float s = aInfo.x;
    if (k > 3.5) s *= 0.55 + 0.45 * uThr + 1.1 * uBoost + 1.6 * uKick;
    mv.xy += (uv - 0.5) * s;
  } else {
    mv = modelViewMatrix * vec4(p, 1.0);
  }
  gl_Position = projectionMatrix * mv;
}`;
const LAMP_FRAG = /* glsl */ `
uniform vec3 uCold, uHot, uCore, uPad;
uniform float uT, uThr, uBoost, uKick, uSeed;
varying vec2 vUv;
varying float vK, vT, vE, vF;
void main() {
  vec3 flame = mix(uCold, uHot, uBoost);
  vec3 col;
  float r = length(vUv - 0.5) * 2.0;
  if (vK < 1.5) {
    float t = vT;
    float body = pow(1.0 - t, 1.5) * smoothstep(0.0, 0.08, t + 0.03);
    float edge = 0.3 + 0.7 * vF;
    vec3 c = vK > 0.5 ? mix(flame, uCore, 0.7) : flame;
    // shock diamonds: bright knots that stay put along a boosting flame
    float dia = (uBoost + uKick) * pow(max(0.0, cos(t * 23.0)), 12.0) * (1.0 - t) * (vK > 0.5 ? 2.2 : 0.8);
    float power = (vK > 0.5 ? 1.25 : 0.7) * (0.45 + 0.65 * uThr + 0.7 * uBoost + 0.6 * uKick);
    col = c * body * edge * power + uCore * dia * edge;
  } else if (vK < 2.5) {
    col = mix(uCore * 1.3, flame, smoothstep(0.1, 1.0, r)) * (0.5 + 0.9 * uThr + 0.9 * uBoost + uKick);
  } else if (vK < 3.5) {
    float g = max(0.0, 1.0 - r);
    float core = smoothstep(0.32, 0.12, r);
    vec3 c = vE < 0.5 ? vec3(1.0, 0.14, 0.1) : vE < 1.5 ? vec3(0.15, 1.0, 0.35) : vec3(1.0);
    float on = 1.0;
    if (vE > 1.5) {
      float ph = fract(uT * 0.85 + uSeed);
      on = step(ph, 0.045) + step(abs(ph - 0.13), 0.025);
    }
    col = c * (g * g * 0.55 + core) * on;
  } else if (vK < 4.5) {
    float g = max(0.0, 1.0 - r);
    col = flame * g * g * (0.18 + 0.3 * uThr + 0.75 * uBoost + 1.2 * uKick);
  } else {
    float ring = smoothstep(0.55, 0.9, r) * smoothstep(1.0, 0.9, r);
    float puls = 0.75 + 0.25 * sin(uT * 9.0 + uSeed * 6.0);
    col = uPad * (0.35 + ring * 1.3) * puls;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/** Packs pieces (each with one aInfo for all its vertices) into one indexed geometry. */
function lampGeometry(parts) {
  let nv = 0,
    ni = 0;
  for (const { g } of parts) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3),
    nor = new Float32Array(nv * 3),
    uv = new Float32Array(nv * 2),
    info = new Float32Array(nv * 4),
    idx = new Uint16Array(ni);
  let o = 0,
    oi = 0;
  for (const { g, info: f } of parts) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    uv.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < n; i++) info.set(f, (o + i) * 4);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi++] = g.index.array[i] + o;
    else for (let i = 0; i < n; i++) idx[oi++] = o + i;
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -2), 9);
  return out;
}

/** A camera-facing quad: every corner sits at (x, y, z); the shader spreads them out by uv. */
function billboard(x, y, z) {
  const g = new THREE.PlaneGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, x, y, z);
  return g;
}

/* Panel lines, as on a real jet's skin: thin dark seams every ~0.85 m along the body and ~0.7 m across it
   (in the jet's own metres, so they ride with it), a touch rougher than the paint, plus a faint satin
   unevenness in the finish. Anti-aliased and faded with distance so they never shimmer. */
function panelLines(m, tailZ) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTail = { value: tailZ };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPanP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPanP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vPanP;\nuniform float uTail;\nfloat panSeam = 0.0;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec2 q = vec2(vPanP.z / 0.85, vPanP.x / 0.7 + 0.5);
          vec2 w = fwidth(q);
          vec2 d = abs(fract(q) - 0.5) * 2.0; // 1 at a seam
          vec2 l = smoothstep(vec2(1.0) - w * 1.5 - 0.012, vec2(0.998), d);
          float fade = 1.0 - smoothstep(0.08, 0.25, max(w.x, w.y));
          panSeam = max(l.x, l.y) * fade;
          diffuseColor.rgb *= 1.0 - panSeam * 0.42;
          // exhaust soot, as on any real jet that has flown: the skin darkens over the last two metres or so before
          // the nozzles, in uneven streaks running back along the body
          float st = smoothstep(uTail + 2.7, uTail + 0.5, vPanP.z) * 0.85;
          float sn = fract(sin(floor(vPanP.x * 9.0) * 91.3 + floor(vPanP.z * 2.5) * 17.1) * 4375.5);
          panSeam = max(panSeam, st * 0.5);
          diffuseColor.rgb *= 1.0 - st * (0.38 + 0.22 * sn);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + panSeam * 0.3 + (fract(sin(dot(floor(vPanP * 1.7), vec3(12.9, 78.2, 37.7))) * 43758.5) - 0.5) * 0.08, 0.04, 1.0);`,
      );
  };
  m.customProgramCacheKey = () => 'jetPanels';
}

/**
 * def: a jet from data.js, color: paint ('#rrggbb'), opts: { label, seed, quality: 'low'|'medium'|'high' }.
 * Returns { group, ship, flames, label, nozzles, tips, pads, len, setPaint(c), update(s) }; nozzles, tips
 * (left, right) and pads are positions in the ship's own frame, for effects.
 */
export function makeJet(def, color, opts = {}) {
  const sh = def.shape,
    len = sh.len || 1,
    low = opts.quality === 'low';
  const seg = low ? 14 : 28;
  if (!GLOW) GLOW = glowTex();
  const group = new THREE.Group(),
    ship = new THREE.Group();
  group.add(ship);
  const body = [],
    dark = [],
    accent = [],
    m4 = new THREE.Matrix4();
  const outline = WINGS[sh.wing] || WINGS.swept;

  // fuselage: a turned (lathe) profile, flattened
  const fus = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.5, 0.05],
      [0.72, 0.8],
      [0.76, 2.2],
      [0.64, 3.6],
      [0.4, 4.6],
      [0.15, 5.25],
      [0, 5.5],
    ].map(([r, y]) => new THREE.Vector2(r, y * len)),
    seg,
  );
  fus.rotateX(Math.PI / 2);
  fus.translate(0, 0, -2.75 * len);
  fus.scale(1.15, 0.62, 1);
  body.push(fus);
  // sensor probe on the nose
  const probe = new THREE.CylinderGeometry(0.025, 0.05, 0.7, 6);
  probe.rotateX(Math.PI / 2);
  probe.translate(0, 0, 2.75 * len + 0.25);
  dark.push(probe);
  // keel strake under the belly
  const keel = new THREE.BoxGeometry(0.1, 0.22, 2.6 * len);
  keel.translate(0, -0.48, -0.6 * len);
  dark.push(keel);

  // wings (outline drawn in x / -z, then laid flat)
  const wg = new THREE.ExtrudeGeometry(shape(mirrored(outline)), {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.05,
    bevelSegments: 1,
  });
  wg.rotateX(-Math.PI / 2);
  wg.translate(0, -0.14, 0);
  body.push(wg);
  const tip = outline[2];
  for (const sx of [-1, 1]) {
    // wing tip plates and a racing stripe along each leading edge, in the trim colour
    const b = new THREE.BoxGeometry(0.08, 0.5, 1.1);
    b.translate(sx * (tip[0] + 0.02), 0.08, -tip[1] + 0.35);
    accent.push(b);
    const [p0, p1] = outline;
    const x0 = p0[0] + 0.35,
      x1 = p1[0] - 0.25;
    const y0 = edgeAt(p0, p1, x0),
      y1 = edgeAt(p0, p1, x1);
    const quad = [
      [x0, y0 + 0.12],
      [x1, y1 + 0.12],
      [x1, y1 + 0.42],
      [x0, y0 + 0.42],
    ];
    // mirror the outline (not the mesh) for the right wing, so the faces keep pointing outwards
    const pts = sx > 0 ? quad : quad.map(([x, y]) => [-x, y]).reverse();
    const st = new THREE.ExtrudeGeometry(shape(pts), { depth: 0.02, bevelEnabled: false });
    st.rotateX(-Math.PI / 2);
    st.translate(0, 0.035, 0);
    accent.push(st);
  }

  // hover pods under the wings, mid-chord
  const padSpots = [];
  {
    const px = Math.min(1.6, tip[0] * 0.5);
    const zl = -edgeAt(outline[0], outline[1], px),
      zt = -edgeAt(outline[3], outline[2], px);
    const zm = (zl + zt) / 2,
      podLen = Math.max(0.6, Math.abs(zl - zt) * 0.62);
    for (const sx of [-1, 1]) {
      const pod = new THREE.CapsuleGeometry(0.22, podLen, low ? 3 : 5, low ? 8 : 12);
      pod.rotateX(Math.PI / 2);
      pod.scale(1, 0.72, 1);
      pod.translate(sx * px, -0.3, zm);
      body.push(pod);
      const ring = new THREE.TorusGeometry(0.2, 0.045, 6, low ? 10 : 16);
      ring.rotateX(Math.PI / 2);
      ring.translate(sx * px, -0.45, zm);
      dark.push(ring);
      padSpots.push([sx * px, -0.47, zm, 0.2]);
    }
    for (const sx of [-1, 1]) padSpots.push([sx * 0.5, -0.43, 1.7 * len, 0.24]);
  }

  // tail fins, each with a trim-coloured cap; the strobe lights sit on top
  const finShape = shape([
    [1.4, 0],
    [2.3, 1.3],
    [2.85, 1.3],
    [2.75, 0],
  ]);
  const strobes = [];
  const fin = (mat) => {
    const f = new THREE.ExtrudeGeometry(finShape, { depth: 0.08, bevelEnabled: false });
    f.rotateY(Math.PI / 2);
    const cap = new THREE.BoxGeometry(0.13, 0.07, 0.62);
    cap.translate(0.04, 1.32, -2.56);
    const top = new THREE.Vector3(0.04, 1.42, -2.75);
    for (const g of [f, cap]) g.applyMatrix4(mat);
    body.push(f);
    accent.push(cap);
    strobes.push(top.applyMatrix4(mat));
  };
  if (sh.fins === 'single')
    fin(new THREE.Matrix4().makeTranslation(-0.04, 0.25, 0).multiply(m4.makeScale(1, 1.15, len)));
  else
    for (const sx of [-1, 1])
      fin(
        new THREE.Matrix4()
          .makeTranslation(sx * 0.5, 0.18, 0)
          .multiply(new THREE.Matrix4().makeRotationZ(-sx * 0.32))
          .multiply(m4.makeScale(1, 1, len)),
      );

  // canards near the nose
  if (sh.canards) {
    const cg = new THREE.ExtrudeGeometry(
      shape(
        mirrored([
          [0.5, -0.3],
          [1.45, 0.35],
          [1.45, 0.6],
          [0.5, 0.5],
        ]),
      ),
      { depth: 0.06, bevelEnabled: false },
    );
    cg.rotateX(-Math.PI / 2);
    cg.translate(0, 0.0, 1.9 * len);
    body.push(cg);
  }

  // side intakes, a spine stripe and the canopy frame
  for (const sx of [-1, 1]) {
    const b = new THREE.BoxGeometry(0.28, 0.32, 1.3);
    b.translate(sx * 0.78, -0.02, 0.35);
    dark.push(b);
  }
  const stripe = new THREE.BoxGeometry(0.18, 0.03, 2.6 * len);
  stripe.translate(0, 0.47, -1.1 * len);
  accent.push(stripe);
  // canopy frame: a spine that follows the bubble's curve and one hoop across it. It was a straight bar laid
  // over the round canopy, so it floated above both ends like a stray stick.
  {
    const cz = 1.05 * len,
      hz = 0.85 * len, // the canopy's half length (see ck below)
      tubeSeg = low ? 10 : 18;
    const spine = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (0.1 + 0.8 * (i / 12));
      spine.push(new THREE.Vector3(0, 0.33 + Math.sin(a) * 0.272, cz + Math.cos(a) * hz));
    }
    dark.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spine), tubeSeg, 0.026, 5));
    const hzPos = cz + hz * 0.38,
      k = Math.sqrt(1 - 0.38 * 0.38);
    const hoop = [];
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (i / 10);
      hoop.push(new THREE.Vector3(Math.cos(a) * 0.365 * k, 0.33 + Math.sin(a) * 0.272 * k, hzPos));
    }
    dark.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hoop), low ? 8 : 12, 0.024, 5));
  }

  // the pilot under the glass, as in a real fighter: a helmet in the team (paint) colour with a dark visor down, the
  // shoulders of the flight suit and the ejection seat's headrest behind (merged into the hull, no draw call)
  {
    const pz = 0.98 * len,
      seg = low ? 8 : 14;
    body.push(new THREE.SphereGeometry(0.1, seg, seg - 4).scale(1, 1.04, 1.12).translate(0, 0.46, pz));
    dark.push(
      new THREE.SphereGeometry(0.103, seg, 6, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.36, Math.PI * 0.3)
        .scale(1, 1.04, 1.12)
        .translate(0, 0.46, pz), // the visor, over the front of the helmet
      new THREE.BoxGeometry(0.06, 0.05, 0.05).translate(0, 0.39, pz + 0.1), // oxygen mask
      new THREE.BoxGeometry(0.38, 0.12, 0.2).translate(0, 0.33, pz - 0.04), // shoulders
      new THREE.BoxGeometry(0.22, 0.3, 0.07).translate(0, 0.45, pz - 0.17), // seat headrest
    );
  }

  // engines: housings and rims in dark metal; flames and glow go in the lamps mesh
  const ex = sh.engines === 3 ? [-0.78, 0, 0.78] : [-0.62, 0.62];
  const tailZ = -2.95 * len;
  const lamps = [],
    nozzles = [];
  ex.forEach((x, k) => {
    const y = x === 0 ? 0.12 : -0.05;
    const n = new THREE.CylinderGeometry(0.34, 0.4, 1.9, seg, 1, true);
    n.rotateX(Math.PI / 2);
    n.translate(x, y, tailZ + 0.9);
    dark.push(n);
    const r = new THREE.TorusGeometry(0.34, 0.07, low ? 6 : 8, seg);
    r.translate(x, y, tailZ);
    dark.push(r);
    // afterburner petals: a ring of overlapping flaps past the rim, angled in a touch, so the exit reads as
    // a real variable nozzle rather than a bare tube (merged into the dark mesh: no extra draw call)
    const np = low ? 8 : 12;
    for (let i = 0; i < np; i++) {
      const f = new THREE.BoxGeometry(0.2, 0.028, 0.32);
      f.rotateX(-0.14);
      f.translate(0, 0.375, 0);
      f.rotateZ((i / np) * Math.PI * 2);
      f.translate(x, y, tailZ - 0.1);
      dark.push(f);
    }
    nozzles.push(new THREE.Vector3(x, y, tailZ - 0.1));
    const disc = new THREE.CircleGeometry(0.31, seg);
    disc.rotateY(Math.PI);
    disc.translate(x, y, tailZ - 0.01);
    lamps.push({ g: disc, info: [x, y, 2, k] });
    for (const [rad, kind] of [
      [0.3, 0],
      [0.17, 1],
    ]) {
      const c = new THREE.ConeGeometry(rad, 1, low ? 8 : 14, 4, true);
      c.rotateX(-Math.PI / 2);
      c.translate(x, y, -0.5);
      lamps.push({ g: c, info: [x, y, kind, k * 1.7 + kind] });
    }
    lamps.push({ g: billboard(x, y, tailZ - 0.4), info: [2.2, 0, 4, k] });
  });
  // nav lights: red on the left tip, green on the right, white strobes on the fins
  const tips = [
    new THREE.Vector3(tip[0] + 0.05, 0.05, -tip[1] + 0.1),
    new THREE.Vector3(-tip[0] - 0.05, 0.05, -tip[1] + 0.1),
  ];
  lamps.push({ g: billboard(tip[0] + 0.07, 0.12, -tip[1] + 0.7), info: [0.75, 0, 3, 0] });
  lamps.push({ g: billboard(-tip[0] - 0.07, 0.12, -tip[1] + 0.7), info: [0.75, 0, 3, 1] });
  for (const s of strobes) lamps.push({ g: billboard(s.x, s.y, s.z), info: [0.9, 0, 3, 2] });
  // hover pads underneath
  const pads = [];
  for (const [x, y, z, rad] of padSpots) {
    const c = new THREE.CircleGeometry(rad, low ? 10 : 16);
    c.rotateX(Math.PI / 2);
    c.translate(x, y, z);
    lamps.push({ g: c, info: [x, y, 5, 0] });
    pads.push(new THREE.Vector3(x, y, z));
  }

  const U = {
    uT: { value: 0 },
    uLen: { value: 1.5 },
    uWide: { value: 1 },
    uZ: { value: tailZ - 0.06 },
    uThr: { value: 0.5 },
    uBoost: { value: 0 },
    uKick: { value: 0 },
    uSeed: { value: ((opts.seed || 0) * 0.37) % 1 },
    uCold: { value: new THREE.Vector3(0.3, 0.72, 1.0) },
    uHot: { value: new THREE.Vector3(1.0, 0.5, 0.16) },
    uCore: { value: new THREE.Vector3(0.75, 0.92, 1.0) },
    uPad: { value: new THREE.Vector3(0.35, 0.8, 1.0) },
  };
  const lampMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: LAMP_VERT,
    fragmentShader: LAMP_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const flames = new THREE.Mesh(lampGeometry(lamps), lampMat);
  flames.renderOrder = 2;

  // the hull: paint, trim and dark metal in one mesh, coloured per vertex
  const parts = [mergeGeos(body), mergeGeos(dark), mergeGeos(accent)];
  const counts = parts.map((g) => g.attributes.position.count);
  const hull = mergeGeos(parts);
  const colors = new Float32Array(hull.attributes.position.count * 3);
  hull.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const tc = new THREE.Color();
  const fill = (from, n, hex) => {
    tc.set(hex);
    for (let i = from; i < from + n; i++) colors.set([tc.r, tc.g, tc.b], i * 3);
  };
  const paint = (c) => {
    fill(0, counts[0], c);
    fill(counts[0] + counts[1], counts[2], trimFor(c));
    hull.attributes.color.needsUpdate = true;
  };
  fill(counts[0], counts[1], DARK);
  paint(color);
  for (const g of parts) g.dispose();
  const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.3 });
  if (!low) panelLines(hullMat, tailZ);
  const hullMesh = new THREE.Mesh(hull, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = !low;
  ship.add(hullMesh);
  const ck = new THREE.SphereGeometry(0.5, low ? 14 : 24, low ? 10 : 16);
  ck.scale(0.72, 0.52, 1.7 * len);
  ck.translate(0, 0.33, 1.05 * len);
  // a coated canopy, like a real jet's: dark glass whose thin-film coating throws a gold-violet sheen
  const glass = low
    ? new THREE.MeshStandardMaterial({ color: 0x0c1a2c, metalness: 1, roughness: 0.06 })
    : new THREE.MeshPhysicalMaterial({
        color: 0x1c180c,
        metalness: 0.75,
        roughness: 0.05,
        iridescence: 1,
        iridescenceIOR: 1.6,
        iridescenceThicknessRange: [260, 480],
        // tinted but see-through, so the pilot shows inside (the low setting keeps it solid)
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
  const canopy = new THREE.Mesh(ck, glass);
  canopy.renderOrder = 1;
  ship.add(canopy);
  ship.add(flames);

  // blue glow on the road under the jet
  const glowMat = new THREE.MeshBasicMaterial({
    map: GLOW,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 9).rotateX(-Math.PI / 2), glowMat);
  glow.position.y = -HOVER;
  group.add(glow);

  let label = null;
  if (opts.label) {
    label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(opts.label), depthWrite: false }));
    label.scale.set(5, 1.25, 1);
    label.position.y = 3.4;
    group.add(label);
  }

  let lastT = null,
    wasBoost = false,
    thrS = 0.5,
    boostS = 0,
    offT = 9; // seconds since the boost went off
  const seed = opts.seed || 0;
  const jet = {
    group,
    ship,
    flames,
    label,
    nozzles,
    tips,
    pads,
    len,
    setPaint(c) {
      paint(c);
    },
    /**
     * s: { hv (hover height), tilt, pitch, v01 (speed 0..1), boost, t (clock, s),
     *      thrust (optional, throttle 0..1), dt (optional) }
     */
    update(s) {
      const dt = s.dt != null ? s.dt : lastT === null ? 0 : Math.min(0.1, Math.max(0, s.t - lastT));
      lastT = s.t;
      const hv = s.hv;
      // the road glow: dimmer and wider the higher the jet floats, with a slow heat ripple
      const up = Math.max(0, hv - HOVER);
      const near = Math.max(0, 1 - up * 0.3);
      glow.position.y = -hv + 0.12;
      const rip = 1 + 0.04 * Math.sin(s.t * 7 + seed) + up * 0.12;
      glow.scale.set(rip, 1, rip);
      glowMat.opacity = near * (0.62 + 0.14 * Math.sin(s.t * 9 + seed) + 0.1 * thrS);
      ship.rotation.z = s.tilt;
      ship.rotation.x = s.pitch || 0;
      // engine: thrust and boost ease in, the boost lights with a kick
      const thr = s.thrust != null ? s.thrust : 0.35 + 0.65 * (s.v01 || 0);
      const kf = dt > 0 ? 1 - Math.exp(-dt * 9) : 1;
      thrS += (thr - thrS) * kf;
      boostS += ((s.boost ? 1 : 0) - boostS) * (dt > 0 ? 1 - Math.exp(-dt * (s.boost ? 14 : 5)) : 1);
      // the ignition kick only after a real pause (an empty tank flickers the boost on and off)
      if (s.boost && !wasBoost && offT > 0.4) U.uKick.value = 1;
      offT = s.boost ? 0 : offT + dt;
      wasBoost = !!s.boost;
      U.uKick.value = Math.max(0, U.uKick.value - dt * 3.2);
      const v01 = s.v01 || 0;
      U.uT.value = s.t + seed;
      U.uThr.value = thrS;
      U.uBoost.value = boostS;
      U.uLen.value = 2.6 * (0.3 + 0.75 * v01 + 1.35 * boostS + 0.8 * U.uKick.value) * (0.55 + 0.45 * thrS);
      U.uWide.value = 0.85 + 0.2 * thrS + 0.3 * boostS + 0.35 * U.uKick.value;
    },
  };
  return jet;
}
