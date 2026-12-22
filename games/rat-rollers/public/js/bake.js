// Every texture in the game is drawn by the graphics card when the game starts, from the little programs below:
// planks with grain, knots and nails, painted wood, cloth, clouds. Nothing to download, and sharp at any size.
import * as THREE from 'three';

const LIB = /* glsl */ `
precision highp float;
varying vec2 vUv;
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n + 3.7)); }
// value noise that repeats every per cells, so textures tile
float vn(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, per), b = mod(i + 1.0, per);
  return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y);
}
float fbm(vec2 p, vec2 per) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vn(p, per); p *= 2.0; per *= 2.0; a *= 0.5; }
  return s;
}
// distance to the nearest scattered point, repeating
float cell(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p);
  float d = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = h22(mod(i + g, per));
    d = min(d, length(g + o - f));
  }
  return d;
}
`;

let quad = null;
function draw(renderer, frag, w, h, o = {}) {
  if (!quad) {
    quad = {
      cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      mesh: new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
      scene: new THREE.Scene(),
    };
    quad.mesh.frustumCulled = false;
    quad.scene.add(quad.mesh);
  }
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: LIB + frag,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const rt = new THREE.WebGLRenderTarget(w, h, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: Math.min(o.aniso || 8, renderer.capabilities.getMaxAnisotropy()),
    colorSpace: o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace,
  });
  quad.mesh.material = mat;
  const old = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(quad.scene, quad.cam);
  renderer.setRenderTarget(old);
  mat.dispose();
  return rt.texture;
}

/** A colour, a normal and a roughness texture from GLSL: float H(vec2 uv) is the height, vec4 C(vec2 uv) rgb + roughness. */
function surface(renderer, w, h, code, bump, o = {}) {
  const px = `vec2 px = vec2(${(1 / w).toFixed(8)}, ${(1 / h).toFixed(8)});`;
  const asp = (h / w / ((o.mh || 1) / (o.mw || 1))).toFixed(5);
  return {
    map: draw(renderer, code + 'void main() { gl_FragColor = vec4(C(vUv).rgb, 1.0); }', w, h, {
      srgb: true,
      ...o,
    }),
    normalMap: draw(
      renderer,
      code +
        `void main() { ${px}
  float a = H(vUv - vec2(px.x, 0.0)), b = H(vUv + vec2(px.x, 0.0)), c = H(vUv - vec2(0.0, px.y)), d = H(vUv + vec2(0.0, px.y));
  gl_FragColor = vec4(normalize(vec3((a - b) * ${bump.toFixed(3)}, (c - d) * ${bump.toFixed(3)} * ${asp}, 1.0)) * 0.5 + 0.5, 1.0); }`,
      w,
      h,
      o,
    ),
    roughnessMap: draw(
      renderer,
      code + 'void main() { gl_FragColor = vec4(1.0, C(vUv).a, 0.0, 1.0); }',
      w / 2,
      h / 2,
      o,
    ),
  };
}

// ---- wood: uv covers PLANK_W x PLANK_L metres; n boards side by side
export const PLANK_W = 6,
  PLANK_L = 12;
const WOOD = (n, seg, light, dark, vary, nails) => /* glsl */ `
struct Board { vec2 id; vec2 p; vec2 e; float r; };
Board board(vec2 uv) {
  Board b;
  float x = uv.x * ${n.toFixed(1)};
  float c = floor(x);
  float off = h11(c + 3.0) * ${seg.toFixed(1)};
  float y = uv.y * ${PLANK_L.toFixed(1)} + off;
  float s = floor(y / ${seg.toFixed(1)});
  float cnt = ${(PLANK_L / seg).toFixed(1)};
  b.id = vec2(c, mod(s, cnt));
  b.p = vec2(fract(x) - 0.5, y - s * ${seg.toFixed(1)}); // across -.5..5 boards, along in metres
  b.e = vec2((0.5 - abs(b.p.x)) * ${(PLANK_W / n).toFixed(4)}, min(b.p.y, ${seg.toFixed(1)} - b.p.y)); // metres to the edges
  b.r = h21(b.id + 11.3);
  return b;
}
float rings(Board b, out float knot) {
  vec2 q = b.p * vec2(${(PLANK_W / n).toFixed(4)}, 1.0);
  float s1 = h21(b.id + 1.7), s2 = h21(b.id + 5.1), s3 = h21(b.id + 9.4);
  q.x += (vn(vec2(q.y * 0.9 + s1 * 40.0, s2 * 9.0), vec2(997.0)) - 0.5) * 0.16;
  // a knot or none: the grain flows round it
  vec2 k = q - vec2((s1 - 0.5) * 0.5, 0.8 + s2 * ${(seg - 1.6).toFixed(2)});
  float kd = length(k * vec2(1.0, 0.42));
  knot = s3 > 0.42 ? smoothstep(0.075, 0.02, kd) : 0.0;
  float bend = s3 > 0.42 ? exp(-kd * kd * 26.0) : 0.0;
  // cutting a tree lengthwise gives long arches: circles seen at a very flat angle
  float cx = (s2 - 0.5) * 0.7;
  float d = length(vec2(q.x - cx, (q.y - ${(seg / 2).toFixed(2)} * (0.4 + s1)) * 0.085 + 0.12));
  d = mix(d, kd * 1.1, bend);
  float w = d * (34.0 + 16.0 * s1) + vn(q * vec2(7.0, 1.1) + s1 * 30.0, vec2(997.0)) * 1.3;
  float f = fract(w);
  return smoothstep(0.0, 0.72, f) * (1.0 - smoothstep(0.8, 1.0, f)); // soft early wood, a sharp dark late line
}
float fibre(Board b) {
  vec2 q = b.p * vec2(${(PLANK_W / n).toFixed(4)}, 1.0);
  return vn(vec2(q.x * 150.0, q.y * 5.0) + b.r * 50.0, vec2(997.0)) * 0.6 + vn(vec2(q.x * 60.0, q.y * 1.4) + b.r * 90.0, vec2(997.0)) * 0.4;
}
float nail(Board b, out float rim) {
  float r = 9.0;
  vec2 q = vec2(abs(b.p.x) * ${(PLANK_W / n).toFixed(4)}, b.e.y);
  r = length(q - vec2(${((PLANK_W / n) * 0.3).toFixed(4)}, 0.14));
  rim = ${nails ? 'smoothstep(0.046, 0.026, r)' : '0.0'};
  return ${nails ? 'smoothstep(0.028, 0.022, r)' : '0.0'};
}
float gapd(Board b) { return min(b.e.x, b.e.y); }
float H(vec2 uv) {
  Board b = board(uv);
  float k, rim;
  float g = rings(b, k), n = nail(b, rim);
  float e = smoothstep(0.004, 0.03, gapd(b));
  return e * 2.6 + g * 0.16 + fibre(b) * 0.22 + b.r * 0.5 * e - k * 0.3 - rim * 0.5 + n * 0.4;
}
vec4 C(vec2 uv) {
  Board b = board(uv);
  float k, rim;
  float g = rings(b, k), n = nail(b, rim), f = fibre(b);
  vec3 lite = ${light}, dk = ${dark};
  vec3 c = mix(dk, lite, 0.46 + 0.46 * g);
  c *= 0.84 + 0.3 * f;
  float v = h21(b.id + 2.2);
  c *= mix(1.0 - ${vary}, 1.0 + ${vary} * 0.75, v);
  c = mix(c, c * vec3(1.05, 0.86, 0.74), h21(b.id + 7.7)); // some boards are redder
  c = mix(c, dk * 0.42, k * 0.85);
  c *= 0.93 + 0.14 * fbm(uv * vec2(4.0, 8.0), vec2(4.0, 8.0)); // years of weather
  c = mix(c, c * 0.35, rim * 0.8);
  c = mix(c, vec3(0.085, 0.07, 0.06), n);
  float gp = gapd(b);
  c *= mix(0.05, 1.0, smoothstep(0.003, 0.011, gp));
  c *= mix(0.78, 1.0, smoothstep(0.0, 0.05, gp));
  float ro = 0.62 + 0.2 * (1.0 - g) - 0.08 * f - n * 0.25;
  return vec4(c, ro);
}
`;

const PAINT = /* glsl */ `
// painted wood: brush strokes, small chips. White, so the colour comes from the vertices
float chip(vec2 uv) { return smoothstep(0.70, 0.76, fbm(uv * vec2(10.0, 24.0), vec2(10.0, 24.0)) + 0.06 * vn(uv * 90.0, vec2(90.0))); }
float H(vec2 uv) { return vn(uv * vec2(8.0, 190.0), vec2(8.0, 190.0)) * 0.5 + fbm(uv * 8.0, vec2(8.0)) * 0.6 - chip(uv) * 1.0; }
vec4 C(vec2 uv) {
  float s = vn(uv * vec2(6.0, 130.0), vec2(6.0, 130.0));
  vec3 c = vec3(0.86 + 0.16 * s) * (0.88 + 0.2 * fbm(uv * 5.0, vec2(5.0)));
  float k = chip(uv);
  return vec4(mix(c, vec3(0.42, 0.3, 0.2), k), 0.42 + 0.2 * s + k * 0.3);
}
`;

const WAX = /* glsl */ `
// cheese rind: waxy, lumpy, with tiny pits
float H(vec2 uv) {
  float p = smoothstep(0.16, 0.05, cell(uv * 26.0, vec2(26.0)));
  return fbm(uv * 7.0, vec2(7.0)) * 1.3 + fbm(uv * 34.0, vec2(34.0)) * 0.3 - p * 0.5;
}
vec4 C(vec2 uv) {
  float n = fbm(uv * 5.0, vec2(5.0)), m = fbm(uv * 26.0 + 3.0, vec2(26.0));
  float p = smoothstep(0.16, 0.05, cell(uv * 26.0, vec2(26.0)));
  vec3 c = vec3(0.86 + 0.24 * n) * (0.92 + 0.14 * m);
  c.b *= 0.9 + 0.2 * n;
  c *= 1.0 - p * 0.28;
  return vec4(c, 0.34 + 0.24 * m + p * 0.2);
}
`;

const CRACKER = /* glsl */ `
float holes(vec2 uv) {
  vec2 g = uv * 5.0;
  vec2 f = fract(g) - 0.5;
  return smoothstep(0.13, 0.08, length(f + 0.03 * (h22(floor(g)) - 0.5)));
}
float scallop(vec2 uv) {
  vec2 d = min(uv, 1.0 - uv);
  float wave = 0.018 + 0.012 * sin((uv.x + uv.y) * 100.5) * sin((uv.x - uv.y) * 100.5);
  return smoothstep(wave, wave + 0.03, min(d.x, d.y));
}
float H(vec2 uv) {
  float b = fbm(uv * 7.0, vec2(7.0));
  return scallop(uv) * 2.0 + b * 2.2 + fbm(uv * 40.0, vec2(40.0)) * 0.6 - holes(uv) * 2.4;
}
vec4 C(vec2 uv) {
  float b = fbm(uv * 7.0, vec2(7.0));
  vec3 pale = vec3(0.86, 0.60, 0.28), toast = vec3(0.50, 0.23, 0.065);
  float t = smoothstep(0.42, 0.72, b) * 0.75 + (1.0 - scallop(uv)) * 0.7;
  vec3 c = mix(pale, toast, clamp(t, 0.0, 1.0));
  c *= 0.86 + 0.24 * fbm(uv * 60.0, vec2(60.0));
  c = mix(c, toast * 0.4, holes(uv));
  // grains of salt
  float s = smoothstep(0.1, 0.05, cell(uv * 18.0 + 0.5, vec2(18.0))) * step(0.55, h21(floor(uv * 18.0)));
  c = mix(c, vec3(0.95), s * 0.8);
  return vec4(c, 0.78 - s * 0.4);
}
`;

const PEEL = /* glsl */ `
float H(vec2 uv) { return smoothstep(0.0, 0.5, cell(uv * vec2(44.0, 22.0), vec2(44.0, 22.0))) * 1.2 + fbm(uv * 6.0, vec2(6.0)) * 0.5; }
vec4 C(vec2 uv) {
  float d = smoothstep(0.0, 0.3, cell(uv * vec2(44.0, 22.0), vec2(44.0, 22.0)));
  vec3 c = mix(vec3(0.72, 0.17, 0.005), vec3(0.93, 0.31, 0.012), 0.35 + 0.65 * d);
  c *= 0.86 + 0.26 * fbm(uv * 4.0, vec2(4.0));
  return vec4(c, 0.42);
}
`;

const CLOTH = /* glsl */ `
float H(vec2 uv) {
  // knitted: rows of little v shapes
  vec2 g = uv * vec2(26.0, 26.0);
  float x = abs(fract(g.x) - 0.5);
  float y = fract(g.y + x * 1.1);
  return (1.0 - abs(y - 0.5) * 2.0) * smoothstep(0.5, 0.3, x) * 1.6;
}
vec4 C(vec2 uv) { float h = H(uv); return vec4(vec3(0.62 + 0.3 * h), 0.95); }
`;

const ROPE = /* glsl */ `
float H(vec2 uv) { return pow(abs(sin((uv.x + uv.y * 1.0) * 3.14159 * 3.0)), 0.6) * 1.6; }
vec4 C(vec2 uv) {
  float h = pow(abs(sin((uv.x + uv.y) * 3.14159 * 3.0)), 0.6);
  vec3 c = mix(vec3(0.20, 0.12, 0.05), vec3(0.62, 0.45, 0.23), h);
  return vec4(c * (0.85 + 0.3 * vn(uv * vec2(20.0, 90.0), vec2(20.0, 90.0))), 0.92);
}
`;

/** Cloud tops: height in r, finer height in g, and the slope of both in b and a. */
const CLOUD = /* glsl */ `
float puff(vec2 p, vec2 per) { float d = cell(p, per); return sqrt(max(0.0, 1.0 - d * d * 1.15)); }
float lowish(vec2 uv) {
  vec2 w = uv + 0.03 * vec2(fbm(uv * 6.0, vec2(6.0)) - 0.5, fbm(uv * 6.0 + 3.0, vec2(6.0)) - 0.5);
  float big = fbm(w * 3.0, vec2(3.0));
  float a = puff(w * 6.0, vec2(6.0)), b = puff(w * 13.0 + 0.3, vec2(13.0));
  return clamp((a * 0.6 + b * 0.27 + 0.1) * smoothstep(0.2, 0.66, big), 0.0, 1.0);
}
float detail(vec2 uv) {
  vec2 w = uv + 0.02 * vec2(fbm(uv * 12.0, vec2(12.0)) - 0.5, fbm(uv * 12.0 + 3.0, vec2(12.0)) - 0.5);
  return clamp(puff(w * 26.0, vec2(26.0)) * 0.45 + puff(w * 53.0, vec2(53.0)) * 0.25 + fbm(w * 30.0, vec2(30.0)) * 0.4, 0.0, 1.0);
}
void main() {
  float e = 1.0 / 512.0;
  float h = lowish(vUv);
  float dx = lowish(vUv + vec2(e, 0.0)) - lowish(vUv - vec2(e, 0.0)), dy = lowish(vUv + vec2(0.0, e)) - lowish(vUv - vec2(0.0, e));
  gl_FragColor = vec4(h, detail(vUv), clamp(dx * 4.0 + 0.5, 0.0, 1.0), clamp(dy * 4.0 + 0.5, 0.0, 1.0));
}
`;

/**
 * The ground of the far landscapes, four greys in one picture: rock (r), turf (g), sand ripples (b), big blotches (a).
 * The colours are mixed in by land.js, so every world gets by with this one.
 */
const GROUND = /* glsl */ `
vec2 cell2(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), o = h22(mod(i + g, per));
    float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else b = min(b, d);
  }
  return vec2(a, b);
}
void main() {
  vec2 uv = vUv;
  vec2 w = uv + 0.05 * vec2(fbm(uv * 5.0, vec2(5.0)) - 0.5, fbm(uv * 5.0 + 9.0, vec2(5.0)) - 0.5);
  // rock: broken blocks in layers, each block tilted its own way
  vec2 w2 = w + 0.035 * vec2(fbm(uv * 14.0, vec2(14.0)) - 0.5, fbm(uv * 14.0 + 4.0, vec2(14.0)) - 0.5);
  vec2 c1 = cell2(w2 * vec2(4.0, 6.0), vec2(4.0, 6.0)), c2 = cell2(w2 * vec2(11.0, 15.0) + 0.4, vec2(11.0, 15.0));
  // cracks only here and there, and creases that wander
  float some = smoothstep(0.42, 0.62, fbm(uv * 6.0 + 7.0, vec2(6.0)));
  float crack = mix(1.0, smoothstep(0.0, 0.12, c1.y - c1.x), some), crack2 = mix(1.0, smoothstep(0.0, 0.16, c2.y - c2.x), 0.7 - 0.6 * some);
  float cr1 = smoothstep(0.0, 0.07, abs(fbm(w * vec2(5.0, 8.0) + 2.0, vec2(5.0, 8.0)) - 0.5)), cr2 = smoothstep(0.0, 0.06, abs(fbm(w * vec2(12.0, 17.0) + 5.0, vec2(12.0, 17.0)) - 0.5));
  float layer = fbm(vec2(w.x * 3.0, w.y * 24.0), vec2(3.0, 24.0));
  float rock = 0.12 + 0.36 * layer + 0.26 * fbm(w * 7.0 + 1.0, vec2(7.0)) + 0.12 * (1.0 - c1.x) + 0.08 * (1.0 - c2.x) + 0.3 * (fbm(w * 26.0, vec2(26.0)) - 0.5);
  rock *= (0.55 + 0.45 * crack) * (0.78 + 0.22 * crack2) * (0.62 + 0.38 * cr1) * (0.8 + 0.2 * cr2);
  // turf: tufts over tufts
  float t1 = cell(uv * 34.0, vec2(34.0)), t2 = cell(uv * 71.0 + 0.3, vec2(71.0));
  float turf = 0.5 * (1.0 - t1) + 0.3 * (1.0 - t2) + 0.45 * (fbm(uv * 12.0, vec2(12.0)) - 0.3);
  // sand: ripples the wind made, bending and splitting
  float bend = fbm(uv * 4.0, vec2(4.0)) * 9.0 + fbm(uv * 11.0, vec2(11.0)) * 2.0;
  float rip = 0.5 + 0.5 * sin(uv.y * 6.28318 * 22.0 + bend * 2.4);
  rip = pow(rip, 1.5) * (0.45 + 0.75 * fbm(uv * 6.0 + 2.0, vec2(6.0))) + 0.12 * vn(uv * 200.0, vec2(200.0));
  gl_FragColor = clamp(vec4(rock * 1.25, turf, rip, (fbm(uv * 4.0 + 1.0, vec2(4.0)) - 0.5) * 1.9 + 0.5), 0.0, 1.0);
}
`;

/** Water: small waves, twice the same field shifted, as slopes (rg) with their height (b) and flecks of foam (a). */
const RIPPLE = /* glsl */ `
float hgt(vec2 uv) {
  float s = 0.0;
  s += sqrt(cell(uv * 7.0 + 0.2, vec2(7.0))) * 0.5;
  s += sqrt(cell(uv * 15.0, vec2(15.0))) * 0.28;
  s += fbm(uv * 10.0, vec2(10.0)) * 0.6;
  return s;
}
void main() {
  float e = 1.0 / 512.0, h = hgt(vUv);
  float dx = hgt(vUv + vec2(e, 0.0)) - hgt(vUv - vec2(e, 0.0)), dy = hgt(vUv + vec2(0.0, e)) - hgt(vUv - vec2(0.0, e));
  vec2 q = vUv + 0.03 * (vec2(fbm(vUv * 8.0, vec2(8.0)), fbm(vUv * 8.0 + 5.0, vec2(8.0))) - 0.5);
  float d = cell(q * 14.0, vec2(14.0)), foam = smoothstep(0.35, 0.75, d) * smoothstep(0.3, 0.7, fbm(vUv * 9.0, vec2(9.0)) + 0.12);
  gl_FragColor = clamp(vec4(dx * 6.0 + 0.5, dy * 6.0 + 0.5, h * 0.62, foam), 0.0, 1.0);
}
`;

// ---- decks of the other worlds. Like the planks, one picture covers 6 x 12 metres
/** Old stone slabs, n side by side and m along; soft: what lies in the joints and creeps over the edges. */
const SLAB = (n, m, light, dark, soft, much, carve) => /* glsl */ `
struct Slab { vec2 id; vec2 p; float d; float r; };
Slab slab(vec2 uv) {
  Slab s;
  float y = uv.y * ${m.toFixed(1)}, row = floor(y);
  float x = uv.x * ${n.toFixed(1)} + mod(row, 2.0) * 0.5 + 0.18 * sin(row * 2.6);
  float c = floor(x);
  s.id = vec2(mod(c, ${n.toFixed(1)}), mod(row, ${m.toFixed(1)}));
  s.p = (vec2(fract(x), fract(y)) - 0.5) * vec2(${(6 / n).toFixed(4)}, ${(12 / m).toFixed(4)});
  vec2 h = vec2(${(3 / n).toFixed(4)}, ${(6 / m).toFixed(4)});
  float w = (fbm(uv * vec2(18.0, 36.0), vec2(18.0, 36.0)) - 0.5) * 0.11 + (vn(uv * vec2(60.0, 120.0), vec2(60.0, 120.0)) - 0.5) * 0.02;
  vec2 q = abs(s.p) - (h - 0.16);
  s.d = 0.13 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)) + w; // metres in from the edge
  s.r = h21(s.id + 3.1);
  return s;
}
float rune(Slab s) {
  // rings, a paw or a wedge cut into some of the slabs, worn almost flat
  float k = h21(s.id + 8.8);
  if (k > ${carve.toFixed(2)}) return 0.0;
  float r = length(s.p), a = atan(s.p.x, s.p.y);
  float g;
  if (k < ${(carve * 0.5).toFixed(3)}) g = smoothstep(0.03, 0.012, abs(fract(r * 5.0 + a / 6.28318) - 0.5) / 5.0) * step(r, 0.58);
  else {
    g = smoothstep(0.02, -0.01, length((s.p - vec2(0.0, -0.14)) * vec2(0.9, 1.1)) - 0.21);
    for (int i = 0; i < 4; i++) { float b = (float(i) - 1.5) * 0.52; g = max(g, smoothstep(0.02, -0.01, length(s.p - vec2(sin(b), cos(b)) * 0.36 + vec2(0.0, 0.1)) - 0.085)); }
  }
  return g * (0.55 + 0.45 * vn(s.p * 30.0, vec2(997.0)));
}
float creep(vec2 uv, Slab s) { return smoothstep(0.5, 0.64, fbm(uv * vec2(9.0, 18.0) + 3.0, vec2(9.0, 18.0)) * 0.72 + (1.0 - smoothstep(-0.02, 0.13, s.d)) * 0.42 + ${(much - 0.5).toFixed(2)} * 0.4); }
float H(vec2 uv) {
  Slab s = slab(uv);
  float e = smoothstep(-0.01, 0.05, s.d);
  float pit = smoothstep(0.62, 0.72, fbm(uv * vec2(30.0, 60.0), vec2(30.0, 60.0)));
  float h = e * (2.6 + s.r * 0.6) + fbm(uv * vec2(24.0, 48.0), vec2(24.0, 48.0)) * 1.5 + vn(uv * vec2(130.0, 260.0), vec2(130.0, 260.0)) * 0.25 - pit * 0.6 - rune(s) * 1.5;
  float c = creep(uv, s);
  return mix(h, 2.3 + fbm(uv * vec2(70.0, 140.0), vec2(70.0, 140.0)) * 1.6, c * 0.85);
}
vec4 C(vec2 uv) {
  Slab s = slab(uv);
  float f = fbm(uv * vec2(10.0, 20.0), vec2(10.0, 20.0)), g = fbm(uv * vec2(40.0, 80.0), vec2(40.0, 80.0));
  vec3 c = mix(${dark}, ${light}, clamp(0.12 + 0.6 * f + 0.5 * g * g + (s.r - 0.5) * 0.42, 0.0, 1.0));
  c = mix(c, c * vec3(1.08, 0.95, 0.82), h21(s.id + 5.5) * 0.8);
  c *= mix(0.32, 1.0, smoothstep(-0.02, 0.05, s.d)) * (1.0 - 0.42 * rune(s));
  float k = creep(uv, s), t = fbm(uv * vec2(60.0, 120.0), vec2(60.0, 120.0));
  c = mix(c, ${soft} * (0.55 + 0.95 * t), k * 0.94);
  return vec4(c, 0.82 + 0.14 * k);
}
`;

/** The planks again, in winter: snow blown over them, thickest in the joints. */
const FROST = (wood) =>
  wood
    .replace('float H(vec2 uv) {', 'float H0(vec2 uv) {')
    .replace('vec4 C(vec2 uv) {', 'vec4 C0(vec2 uv) {') +
  /* glsl */ `
float snow(vec2 uv) {
  Board b = board(uv);
  return smoothstep(0.5, 0.6, fbm(uv * vec2(4.0, 6.0) + 1.0, vec2(4.0, 6.0)) * 0.8 + 0.22 * fbm(uv * vec2(40.0, 60.0), vec2(40.0, 60.0)) + 0.17 * (1.0 - smoothstep(0.0, 0.06, gapd(b))));
}
float H(vec2 uv) { float s = snow(uv); return mix(H0(uv), 3.2 + s * 1.2 + fbm(uv * vec2(50.0, 100.0), vec2(50.0, 100.0)) * 0.8, s); }
vec4 C(vec2 uv) {
  float s = snow(uv);
  vec4 c = C0(uv);
  c.rgb = mix(c.rgb, vec3(0.62, 0.66, 0.74), 0.16 * fbm(uv * vec2(20.0, 40.0), vec2(20.0, 40.0)));
  return mix(c, vec4(vec3(0.83, 0.88, 0.96) * (0.88 + 0.14 * fbm(uv * vec2(30.0, 60.0), vec2(30.0, 60.0))), 0.88), s);
}
`;

const ICE = /* glsl */ `
float vein(vec2 p, vec2 per, float w) { return smoothstep(w, 0.0, abs(fbm(p, per) - 0.5)); }
float scr(vec2 uv) { return smoothstep(0.985, 1.0, vn(uv * vec2(230.0, 4.0) + vn(uv * 4.0, vec2(4.0)) * 6.0, vec2(230.0, 997.0))); }
float H(vec2 uv) { return fbm(uv * vec2(4.0, 8.0), vec2(4.0, 8.0)) * 1.6 - scr(uv) * 0.5 - vein(uv * vec2(5.0, 10.0), vec2(5.0, 10.0), 0.012) * 0.7; }
vec4 C(vec2 uv) {
  float d = fbm(uv * vec2(3.0, 6.0) + 5.0, vec2(3.0, 6.0)), k = vein(uv * vec2(5.0, 10.0), vec2(5.0, 10.0), 0.014), k2 = vein(uv * vec2(11.0, 22.0) + 3.0, vec2(11.0, 22.0), 0.02);
  float fog = fbm(uv * vec2(14.0, 28.0), vec2(14.0, 28.0));
  vec3 c = mix(vec3(0.14, 0.40, 0.58), vec3(0.50, 0.76, 0.88), smoothstep(0.25, 0.75, d * 0.7 + fog * 0.4));
  float bub = smoothstep(0.13, 0.05, cell(uv * vec2(24.0, 48.0), vec2(24.0, 48.0))) * step(0.6, d + fog * 0.3);
  c = mix(c, vec3(0.88, 0.96, 1.0), clamp(k * 0.85 + k2 * 0.3 + bub * 0.4 + scr(uv) * 0.35, 0.0, 1.0));
  return vec4(c, 0.07 + 0.2 * fog * fog + k * 0.3 + scr(uv) * 0.3);
}
`;

const SAND = /* glsl */ `
float rip(vec2 uv) {
  float b = fbm(uv * vec2(3.0, 6.0), vec2(3.0, 6.0)) * 7.0 + fbm(uv * vec2(9.0, 18.0), vec2(9.0, 18.0)) * 1.6;
  return pow(0.5 + 0.5 * sin(uv.y * 6.28318 * 34.0 + b * 2.0), 1.4) * (0.4 + 0.9 * fbm(uv * vec2(5.0, 10.0) + 2.0, vec2(5.0, 10.0)));
}
float H(vec2 uv) { return rip(uv) * 2.4 + fbm(uv * vec2(4.0, 8.0), vec2(4.0, 8.0)) * 3.0 + vn(uv * vec2(256.0, 512.0), vec2(256.0, 512.0)) * 0.35; }
vec4 C(vec2 uv) {
  float g = vn(uv * vec2(256.0, 512.0), vec2(256.0, 512.0));
  vec3 c = mix(vec3(0.60, 0.33, 0.15), vec3(0.88, 0.60, 0.33), 0.25 + 0.6 * rip(uv) + 0.25 * fbm(uv * vec2(6.0, 12.0), vec2(6.0, 12.0)));
  return vec4(c * (0.86 + 0.24 * g), 0.96);
}
`;

/** Six-sided columns of cooled lava, seen from above; heat still shows in some of the joints. */
const HEX = /* glsl */ `
vec3 hex(vec2 uv, out vec2 id) {
  vec2 g = uv * vec2(7.0, 16.0);
  float a = 9.0, b = 9.0;
  vec2 o = floor(g);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = o + vec2(x, y);
    vec2 w = mod(c, vec2(7.0, 16.0));
    vec2 m = c + vec2(0.5 + 0.5 * mod(c.y, 2.0) - 0.25, 0.5) + (h22(w) - 0.5) * vec2(0.24, 0.24);
    vec2 q = (g - m) * vec2(0.857, 0.75);
    float d = length(q);
    if (d < a) { b = a; a = d; id = w; } else b = min(b, d);
  }
  return vec3(a, b, (b - a) * 0.5);
}
float H(vec2 uv) {
  vec2 id; vec3 h = hex(uv, id);
  float e = smoothstep(0.0, 0.05, h.z);
  return e * (2.4 + h21(id) * 1.1) + fbm(uv * vec2(26.0, 52.0), vec2(26.0, 52.0)) * 1.5 - smoothstep(0.35, 0.0, h.x) * 0.25;
}
vec4 C(vec2 uv) {
  vec2 id; vec3 h = hex(uv, id);
  float f = fbm(uv * vec2(20.0, 40.0), vec2(20.0, 40.0));
  vec3 c = mix(vec3(0.060, 0.052, 0.054), vec3(0.235, 0.205, 0.20), clamp(0.7 * f + 0.55 * h21(id + 2.0) - 0.1, 0.0, 1.0));
  c = mix(c, c * vec3(1.35, 0.92, 0.72), h21(id + 7.0) * 0.6);
  c *= mix(0.22, 1.0, smoothstep(0.0, 0.05, h.z));
  float ash = smoothstep(0.56, 0.7, fbm(uv * vec2(6.0, 12.0) + 4.0, vec2(6.0, 12.0)));
  c = mix(c, vec3(0.27, 0.25, 0.245), ash * 0.45);
  return vec4(c, 0.66 + 0.24 * f);
}
`;
const HEXGLOW = /* glsl */ `
void main() {
  vec2 id; vec3 h = hex(vUv, id);
  float hot = smoothstep(0.52, 0.72, fbm(vUv * vec2(4.0, 8.0) + 9.0, vec2(4.0, 8.0)));
  float k = smoothstep(0.045, 0.004, h.z) * hot;
  gl_FragColor = vec4(mix(vec3(0.9, 0.09, 0.0), vec3(1.0, 0.5, 0.1), k) * k + vec3(0.3, 0.02, 0.0) * hot * smoothstep(0.12, 0.0, h.z), 1.0);
}
`;

/** Rough-hewn blocks for walls and frames, grey, to be tinted. */
const BLOCK = /* glsl */ `
float edge(vec2 uv, out vec2 id) {
  float x = uv.x * 12.0, r = floor(x), y = uv.y * 12.0 + mod(r, 2.0) * 0.5;
  id = vec2(r, mod(floor(y), 12.0));
  vec2 p = vec2(fract(x), fract(y));
  vec2 e = min(p, 1.0 - p) * vec2(0.5, 1.0);
  return min(e.x, e.y) + (fbm(uv * vec2(40.0, 60.0), vec2(40.0, 60.0)) - 0.5) * 0.05;
}
float H(vec2 uv) { vec2 id; float e = edge(uv, id); return smoothstep(0.0, 0.06, e) * 2.4 + fbm(uv * vec2(30.0, 50.0), vec2(30.0, 50.0)) * 2.4 + h21(id) * 0.6; }
vec4 C(vec2 uv) {
  vec2 id; float e = edge(uv, id);
  float f = fbm(uv * vec2(22.0, 40.0), vec2(22.0, 40.0));
  vec3 c = vec3(0.42 + 0.62 * f) * (0.8 + 0.34 * h21(id + 1.0));
  return vec4(c * mix(0.35, 1.0, smoothstep(0.0, 0.05, e)), 0.92);
}
`;

/** A boulder's skin, grey, to be tinted; the same cracks as a glow for lava. */
const STONE = /* glsl */ `
float crk(vec2 uv) { return smoothstep(0.05, 0.0, abs(fbm(uv * 5.0 + 2.0, vec2(5.0)) - 0.5)) ; }
float H(vec2 uv) { return fbm(uv * 6.0, vec2(6.0)) * 3.4 + fbm(uv * 30.0, vec2(30.0)) * 1.3 - crk(uv) * 1.6; }
vec4 C(vec2 uv) { float f = fbm(uv * 9.0, vec2(9.0)), g = fbm(uv * 40.0, vec2(40.0)); return vec4(vec3(0.4 + 0.5 * f + 0.34 * g) * (1.0 - 0.6 * crk(uv)), 0.9); }
`;
const STONEGLOW =
  'void main() { float k = crk(vUv); k *= 0.5 + fbm(vUv * 7.0, vec2(7.0)); gl_FragColor = vec4(mix(vec3(0.7, 0.05, 0.0), vec3(1.0, 0.55, 0.12), smoothstep(0.3, 0.9, k)) * smoothstep(0.02, 0.5, k), 1.0); }';

const BARK = /* glsl */ `
float rid(vec2 uv) {
  vec2 p = uv * vec2(9.0, 5.0);
  p.x += (fbm(uv * vec2(6.0, 8.0), vec2(6.0, 8.0)) - 0.5) * 1.5;
  float a = abs(fract(p.x + 0.4 * vn(vec2(floor(p.x), p.y), vec2(9.0, 5.0))) - 0.5) * 2.0;
  return a * (0.6 + 0.5 * vn(uv * vec2(9.0, 26.0), vec2(9.0, 26.0)));
}
float H(vec2 uv) { return rid(uv) * 3.6 + fbm(uv * vec2(30.0, 20.0), vec2(30.0, 20.0)) * 1.4; }
vec4 C(vec2 uv) {
  float r = rid(uv), f = fbm(uv * vec2(24.0, 14.0), vec2(24.0, 14.0));
  vec3 c = mix(vec3(0.075, 0.045, 0.026), vec3(0.34, 0.235, 0.145), clamp(r * 0.75 + f * 0.45 - 0.1, 0.0, 1.0));
  float m = smoothstep(0.52, 0.68, fbm(uv * vec2(5.0, 4.0) + 8.0, vec2(5.0, 4.0)));
  return vec4(mix(c, vec3(0.12, 0.17, 0.035) * (0.6 + f), m * 0.8), 0.95);
}
`;

const long = (r, hi, code, bump, o = {}) =>
  surface(r, hi ? 1024 : 512, hi ? 2048 : 1024, code, hi ? bump : bump * 0.6, {
    mw: PLANK_W,
    mh: PLANK_L,
    aniso: 16,
    ...o,
  });
const EXTRA = {
  temple: (r, hi) =>
    long(
      r,
      hi,
      SLAB(3, 7, 'vec3(0.44, 0.43, 0.35)', 'vec3(0.16, 0.16, 0.125)', 'vec3(0.105, 0.17, 0.03)', 0.56, 0.34),
      1.7,
    ),
  sandstone: (r, hi) =>
    long(
      r,
      hi,
      SLAB(3, 6, 'vec3(0.70, 0.43, 0.235)', 'vec3(0.36, 0.165, 0.075)', 'vec3(0.62, 0.36, 0.17)', 0.48, 0.3),
      1.5,
    ),
  frost: (r, hi) =>
    long(r, hi, FROST(WOOD(5, 6, 'vec3(0.33, 0.185, 0.105)', 'vec3(0.145, 0.072, 0.04)', '0.34', true)), 1.5),
  drift: (r, hi) =>
    long(r, hi, WOOD(7, 4, 'vec3(0.56, 0.47, 0.36)', 'vec3(0.25, 0.19, 0.135)', '0.32', true), 1.6),
  ice: (r, hi) => long(r, hi, ICE, 0.9),
  sand: (r, hi) => long(r, hi, SAND, 1.5),
  hex: (r, hi) => {
    const s = hi ? 1024 : 512;
    return {
      ...long(r, hi, HEX, 1.8),
      emissiveMap: draw(r, HEX + HEXGLOW, s, s * 2, { srgb: true, aniso: 8 }),
    };
  },
  block: (r, hi) => surface(r, 512, 1024, BLOCK, 1.5, { mw: PLANK_W, mh: PLANK_L }),
  stone: (r) => surface(r, 512, 512, STONE, 1.7),
  magma: (r) => draw(r, STONE + STONEGLOW, 512, 512, { srgb: true }),
  bark: (r) => surface(r, 512, 512, BARK, 1.7),
  ground: (r, hi) => draw(r, GROUND, hi ? 1024 : 512, hi ? 1024 : 512, { aniso: hi ? 8 : 3 }),
  ripple: (r, hi) => draw(r, RIPPLE, hi ? 512 : 256, hi ? 512 : 256, { aniso: hi ? 8 : 4 }),
};
/** Textures only some worlds need are drawn when the first course asks for them, and kept in tex. */
export function also(tex, renderer, hi, ...names) {
  for (const n of names) if (!tex[n]) tex[n] = EXTRA[n](renderer, hi);
  return tex;
}

export function bakeAll(renderer, hi) {
  const big = hi ? 2048 : 1024;
  const m = { mw: PLANK_W, mh: PLANK_L };
  return {
    planks: surface(
      renderer,
      big / 2,
      big,
      WOOD(5, 6, 'vec3(0.40, 0.205, 0.100)', 'vec3(0.185, 0.080, 0.036)', '0.40', true),
      hi ? 1.5 : 0.9,
      { ...m, aniso: 16 },
    ),
    beam: surface(
      renderer,
      512,
      1024,
      WOOD(12, 12, 'vec3(0.215, 0.075, 0.032)', 'vec3(0.085, 0.026, 0.012)', '0.12', false),
      0.9,
      m,
    ),
    paint: surface(renderer, 512, 512, PAINT, 0.8),
    wax: surface(renderer, 512, 512, WAX, 1.5),
    cracker: surface(renderer, 512, 512, CRACKER, 1.6),
    peel: surface(renderer, 512, 256, PEEL, 1.4),
    cloth: surface(renderer, 256, 256, CLOTH, 1.4),
    rope: surface(renderer, 64, 256, ROPE, 1.2),
    cloud: draw(renderer, CLOUD, hi ? 1024 : 512, hi ? 1024 : 512, { aniso: 4 }),
  };
}
