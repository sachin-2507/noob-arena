// The sky and the sun of every world, in two or three kinds of light each, far hills on the horizon, and for the high
// places the sea of clouds below.
import * as THREE from 'three';

const col = (h) => new THREE.Color(h);
export const SKIES = {
  morning: {
    top: col(0x2f5580),
    mid: col(0x7d9fbd),
    low: col(0xd6cfc6),
    sun: col(0xffe3bd),
    sunI: 3.5,
    dir: new THREE.Vector3(0.7, 0.62, -0.36),
    hemiT: col(0xb9d3ee),
    hemiB: col(0xbfa793),
    hemiI: 0.5,
    lit: col(0xf4e6df),
    shade: col(0x737a9f),
    gap: col(0x3f5f94),
    env: 0.62,
  },
  gold: {
    top: col(0x3f6396),
    mid: col(0xb9a79c),
    low: col(0xf6c78c),
    sun: col(0xffc37a),
    sunI: 3.9,
    dir: new THREE.Vector3(0.8, 0.44, -0.4),
    hemiT: col(0xc9c4da),
    hemiB: col(0xd9a878),
    hemiI: 0.5,
    lit: col(0xffdcb4),
    shade: col(0x8d7b9e),
    gap: col(0x565a90),
    env: 0.62,
  },
  dusk: {
    top: col(0x1d2350),
    mid: col(0x6b5f96),
    low: col(0xe2a08e),
    sun: col(0xffc9a4),
    sunI: 2.6,
    dir: new THREE.Vector3(0.8, 0.4, -0.42),
    hemiT: col(0x8f86c9),
    hemiB: col(0x8d7486),
    hemiI: 0.75,
    lit: col(0xe8b3a6),
    shade: col(0x57528c),
    gap: col(0x272a5e),
    env: 0.75,
  },
  // ---- the other worlds. ridge: height, how jagged, how clear; haze: density, mist up to (above course.low), over, amount
  jungle: {
    top: col(0x3f7f9d),
    mid: col(0x94bfb6),
    low: col(0xcfe0bd),
    sun: col(0xffeebb),
    sunI: 3.7,
    dir: new THREE.Vector3(0.66, 0.66, -0.4),
    hemiT: col(0xb7dbe0),
    hemiB: col(0x7f9a55),
    hemiI: 0.62,
    env: 0.56,
    fog: 0.0052,
    ridge: [0.2, 0.25, 0.5],
    ridgeC: col(0x33604a),
    haze: [0.0042, -14, 22, 0.42],
  },
  monsoon: {
    top: col(0x33505c),
    mid: col(0x7d9c93),
    low: col(0xc9cfa4),
    sun: col(0xffd994),
    sunI: 3.1,
    dir: new THREE.Vector3(0.78, 0.46, -0.42),
    hemiT: col(0x9fbfbd),
    hemiB: col(0x6f8850),
    hemiI: 0.7,
    env: 0.6,
    fog: 0.0072,
    ridge: [0.22, 0.25, 0.4],
    ridgeC: col(0x2c4f45),
    haze: [0.006, -11, 20, 0.62],
  },
  snow: {
    top: col(0x1c5597),
    mid: col(0x74a9d6),
    low: col(0xd9e6ef),
    sun: col(0xfff0d8),
    sunI: 3.7,
    dir: new THREE.Vector3(0.74, 0.5, -0.4),
    hemiT: col(0xa9ccf2),
    hemiB: col(0xd4dfee),
    hemiI: 0.6,
    lit: col(0xfaf6f2),
    shade: col(0x8597bd),
    gap: col(0x51719f),
    env: 0.6,
    fog: 0.0036,
    clouds: true,
    ridge: [0.3, 0.9, 0.62],
    ridgeC: col(0x5c7ea8),
    haze: [0.0026, -17, 9, 1],
  },
  alpenglow: {
    top: col(0x2e3a78),
    mid: col(0xa983a8),
    low: col(0xffc7a2),
    sun: col(0xffa674),
    sunI: 3.7,
    dir: new THREE.Vector3(0.82, 0.34, -0.36),
    hemiT: col(0x9ea0de),
    hemiB: col(0xcfa3b2),
    hemiI: 0.7,
    lit: col(0xffd3bc),
    shade: col(0x7470a6),
    gap: col(0x454a88),
    env: 0.7,
    fog: 0.0038,
    clouds: true,
    ridge: [0.3, 0.9, 0.66],
    ridgeC: col(0x5a5690),
    haze: [0.0028, -17, 9, 1],
  },
  sea: {
    top: col(0x1a66b2),
    mid: col(0x6bb6df),
    low: col(0xd3ecf1),
    sun: col(0xfff2d6),
    sunI: 3.9,
    dir: new THREE.Vector3(0.68, 0.62, -0.4),
    hemiT: col(0xa9d6f0),
    hemiB: col(0x8fc4c0),
    hemiI: 0.62,
    env: 0.62,
    fog: 0.0036,
    ridge: [0.055, 0.35, 0.42],
    ridgeC: col(0x3f7f94),
    haze: [0.0034, 0, 1, 0],
  },
  sunset: {
    top: col(0x2b3c78),
    mid: col(0xc98578),
    low: col(0xffbc7e),
    sun: col(0xffa861),
    sunI: 3.9,
    dir: new THREE.Vector3(0.84, 0.3, -0.36),
    hemiT: col(0xa99cd2),
    hemiB: col(0xb58a86),
    hemiI: 0.7,
    env: 0.68,
    fog: 0.004,
    ridge: [0.06, 0.35, 0.5],
    ridgeC: col(0x6a4f7c),
    haze: [0.0038, 0, 1, 0],
  },
  desert: {
    top: col(0x2a6cae),
    mid: col(0x96bdd2),
    low: col(0xf1d9b8),
    sun: col(0xffe8c0),
    sunI: 4.1,
    dir: new THREE.Vector3(0.72, 0.56, -0.4),
    hemiT: col(0xb4d0ea),
    hemiB: col(0xd99a6a),
    hemiI: 0.62,
    env: 0.56,
    fog: 0.0036,
    ridge: [0.13, 0.12, 0.55],
    ridgeC: col(0xa86446),
    haze: [0.0038, -16, 12, 0.25],
  },
  evening: {
    top: col(0x33437c),
    mid: col(0xb88487),
    low: col(0xffbd84),
    sun: col(0xffac66),
    sunI: 4,
    dir: new THREE.Vector3(0.84, 0.33, -0.36),
    hemiT: col(0xa79ed0),
    hemiB: col(0xd0815c),
    hemiI: 0.72,
    env: 0.66,
    fog: 0.0042,
    ridge: [0.13, 0.12, 0.66],
    ridgeC: col(0x7a4358),
    haze: [0.0044, -16, 12, 0.3],
  },
  lava: {
    top: col(0x231d22),
    mid: col(0x54363a),
    low: col(0x9c5638),
    sun: col(0xffc79a),
    sunI: 3.4,
    dir: new THREE.Vector3(0.78, 0.46, -0.4),
    hemiT: col(0x8d7470),
    hemiB: col(0xff7a35),
    hemiI: 0.72,
    env: 0.7,
    fog: 0.0036,
    ridge: [0.26, 0.85, 0.8],
    ridgeC: col(0x2a1512),
    haze: [0.0027, -12, 9, 0.12],
    smoke: 1,
  },
  embers: {
    top: col(0x0a0d1f),
    mid: col(0x2b2140),
    low: col(0x6b2f26),
    sun: col(0xb9c9ff),
    sunI: 2.1,
    dir: new THREE.Vector3(0.7, 0.6, -0.4),
    hemiT: col(0x5b6cae),
    hemiB: col(0xff6a2a),
    hemiI: 0.95,
    env: 0.95,
    fog: 0.0036,
    ridge: [0.26, 0.85, 0.85],
    ridgeC: col(0x140c14),
    haze: [0.0027, -12, 9, 0.12],
    smoke: 0.7,
    stars: 1,
  },
};
const GREY = col(0x808080);

const SKYFN = /* glsl */ `
uniform vec3 uTop, uMid, uLow, uSun, uDir;
vec3 skyColor(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.14, h));
  c = mix(c, uTop, smoothstep(0.05, 0.62, h));
  float s = max(dot(d, uDir), 0.0);
  c += uSun * (pow(s, 6.0) * 0.10 + pow(s, 40.0) * 0.22);
  return c;
}
`;
export { SKYFN };

export class Sky {
  constructor(scene, renderer, tex, hi) {
    this.scene = scene;
    this.renderer = renderer;
    this.hi = hi;
    const p = SKIES.morning;
    this.u = {
      uTop: { value: p.top.clone() },
      uMid: { value: p.mid.clone() },
      uLow: { value: p.low.clone() },
      uSun: { value: p.sun.clone() },
      uDir: { value: p.dir.clone().normalize() },
      uLit: { value: p.lit.clone() },
      uShade: { value: p.shade.clone() },
      uGap: { value: p.gap.clone() },
      uT: { value: 0 },
      uTex: { value: tex.cloud },
      uSize: { value: tex.cloud.image.width },
      uDisc: { value: 1 },
      uRidge: { value: new THREE.Vector4(0, 0, 0, 0) },
      uRidgeC: { value: new THREE.Color() },
      uAir: { value: new THREE.Vector2(0, 0) }, // smoke, stars
    };
    // Sky and clouds are soft, so they are drawn small and laid behind everything, enlarged: a quarter of the work
    this.back = new THREE.Scene();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { uB: { value: this.rt.texture } },
        depthTest: false,
        depthWrite: false,
        vertexShader:
          'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: `varying vec2 vUv; uniform sampler2D uB;
void main() { gl_FragColor = vec4(texture2D(uB, vUv).rgb, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      }),
    );
    this.quad.frustumCulled = false;
    this.quad.renderOrder = -10;
    scene.add(this.quad);
    /** What hazy() needs: the finished sky behind each pixel, the size of the screen, and how thick the air is. */
    this.hz = {
      uBack: { value: this.rt.texture },
      uRes: { value: new THREE.Vector2(1, 1) },
      uHaze: { value: new THREE.Vector4(0.004, 0, 1, 0) },
      uAirL: this.u.uLow,
      uAirM: this.u.uMid,
      uAirS: this.u.uSun,
      uAirD: this.u.uDir,
    };
    // ---- the dome
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        vertexShader: /* glsl */ `
varying vec3 vD;
void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 100.0, 1.0); gl_Position = p.xyww; }`,
        fragmentShader: /* glsl */ `
varying vec3 vD;
uniform sampler2D uTex;
uniform float uT, uDisc;
uniform vec4 uRidge;
uniform vec3 uRidgeC;
uniform vec2 uAir;
${SKYFN}
float hh(float n) { return fract(sin(n * 91.17) * 43758.5453); }
float n1(float x, float per) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hh(mod(i, per)), hh(mod(i + 1.0, per)), f); }
// a skyline all the way round (u: 0..1), rolling or jagged
float crest(float u, float s) {
  float h = 0.0, a = 0.5, p = 9.0;
  for (int i = 0; i < 6; i++) {
    float n = n1(u * p + s * 3.7 + float(i) * 11.0, p);
    h += a * mix(n, 1.0 - abs(2.0 * n - 1.0), uRidge.y);
    p *= 2.0;
    a *= 0.52;
  }
  return h;
}
void main() {
  vec3 d = normalize(vD);
  vec3 c = skyColor(d);
  if (uAir.y > 0.0 && d.y > 0.0) {
    vec3 q = d * 190.0, i = floor(q);
    float n = fract(sin(dot(i, vec3(12.99, 78.23, 37.72))) * 43758.5);
    if (n > 0.991) c += vec3(0.85, 0.9, 1.0) * smoothstep(0.42, 0.05, length(fract(q) - 0.5)) * (n - 0.991) * 130.0 * (0.7 + 0.3 * sin(uT * 2.0 + n * 900.0)) * smoothstep(0.05, 0.4, d.y);
  }
  if (uAir.x > 0.0) {
    // smoke drifting up from the fire
    vec2 q = d.xz / (abs(d.y) + 0.22);
    float w = texture2D(uTex, q * vec2(0.09, 0.2) + uT * vec2(0.0011, 0.0004)).r * 0.65 + texture2D(uTex, q * vec2(0.23, 0.41) - uT * 0.0009).g * 0.35;
    c = mix(c, mix(uTop * 0.7, uLow * 0.42, smoothstep(0.35, 0.0, d.y)), smoothstep(0.32, 0.85, w) * 0.75 * uAir.x);
  }
  if (d.y > 0.02) {
    // thin high cloud, streaked by the wind
    vec2 q = d.xz / (d.y + 0.16);
    float w = texture2D(uTex, q * vec2(0.05, 0.16) + uT * 0.0004).g * 0.6 + texture2D(uTex, q * vec2(0.13, 0.34) - uT * 0.0003).g * 0.4;
    c = mix(c, mix(uLow, vec3(1.0), 0.35), smoothstep(0.55, 0.95, w) * 0.2 * smoothstep(0.02, 0.3, d.y));
  }
  float s = dot(d, uDir);
  c += uSun * smoothstep(0.99935, 0.9996, s) * 9.0 * uDisc;
  if (uRidge.x > 0.0 && d.y < uRidge.x) {
    float u = atan(d.x, d.z) / 6.2831853 + 0.5;
    vec3 air = skyColor(normalize(vec3(d.x, 0.015, d.z)));
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float h = uRidge.x * (crest(u, k + 1.0) - 0.22) * (1.0 - 0.24 * k);
      float in_ = smoothstep(0.0022, -0.0022, d.y - h);
      // the sun side of each slope is lighter, and the valleys fill up with haze
      float lit = crest(u + 0.0035 * (uDir.x > 0.0 ? 1.0 : -1.0), k + 1.0) - crest(u, k + 1.0);
      vec3 m = uRidgeC * (1.0 + clamp(lit * 9.0, -0.35, 0.6)) ;
      m = mix(air, m, uRidge.z * (0.34 + 0.3 * k) * smoothstep(-0.05, 0.1, d.y / uRidge.x + 0.03));
      c = mix(c, m, in_);
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    this.back.add(this.dome);

    // ---- the sea of clouds: a flat disc whose shader looks down into the height of the cloud tops
    const steps = hi ? 30 : 13;
    this.sea = new THREE.Mesh(
      new THREE.RingGeometry(0.001, 2600, 48, 14),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: /* glsl */ `
varying vec3 vW;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
varying vec3 vW;
uniform sampler2D uTex;
uniform float uT;
uniform vec3 uLit, uShade, uGap;
uniform float uSize;
${SKYFN}
const float DEEP = 30.0;
vec2 ua(vec2 p) { return p / 270.0 + uT * vec2(0.0008, 0.0004); }
vec2 ub(vec2 p) { return p.yx / 113.0 - uT * vec2(0.0006, 0.0012); }
// how blurred to read the cloud map: by hand, because the scattered steps would confuse the graphics card's own guess
float lodA, lodB;
float top(vec2 p) { return textureLod(uTex, ua(p), lodA).r * 0.68 + textureLod(uTex, ub(p), lodB).r * 0.32 + 0.05; }
float fluff(vec3 p) { return textureLod(uTex, p.xz / 71.0 + p.y * 0.006 + uT * vec2(0.0018, -0.0010), lodB + 0.7).g * 0.62 + textureLod(uTex, p.zx / 29.0 - p.y * 0.012 - uT * vec2(0.0014, 0.0024), lodB + 2.0).g * 0.38; }
void main() {
  vec3 v = vW - cameraPosition;
  float dist = length(v);
  vec3 d = v / dist;
  // march down through the cloud, front to back, gathering light: each pixel starts a little differently, which
  // turns the steps into softness
  float n0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float base = vW.y;
  float foot = dist * 0.0032 / sqrt(max(-d.y, 0.04));
  lodA = max(0.0, log2(foot * uSize / 270.0));
  lodB = max(0.0, log2(foot * uSize / 113.0));
  vec3 c = vec3(0.0);
  float a = 0.0;
  if (dist < 1500.0) {
    float len = min(DEEP / max(-d.y, 0.03), 520.0);
    float st = len / float(${steps});
    vec3 p = vW + d * st * n0;
    float thick = 1.0 - exp(-st * 0.42);
    vec2 to = uDir.xz * 7.0;
    float up = uDir.y * 7.0 / DEEP;
    for (int i = 0; i < ${steps}; i++) {
      float y = (p.y - base) / DEEP + 1.0;
      float h = top(p.xz);
      if (h > y - 0.12) {
        float f = fluff(p) - 0.42;
        float dn = h - y + f * 0.2;
        float den = clamp(dn * 5.5, 0.0, 1.0);
        if (den > 0.004) {
          // thinner towards the sun means this side is lit
          float ds = top(p.xz + to) - y - up + f * 0.2;
          float lit = clamp(0.52 + (dn - ds) * 1.5, 0.0, 1.0);
          float tall = smoothstep(0.06, 0.62, y);
          vec3 k = mix(uShade, uLit, lit * (0.25 + 0.75 * tall));
          k = mix(uGap, k, smoothstep(-0.05, 0.34, y));
          float al = den * thick * (1.0 - a);
          c += k * al;
          a += al;
          if (a > 0.97) break;
        }
      }
      p += d * st;
    }
  }
  c += uGap * (1.0 - a);
  float back = pow(max(dot(d, uDir), 0.0), 5.0);
  c += uSun * back * 0.05;
  // far off, one even sheet
  float far = smoothstep(0.1, 0.75, top(vW.xz + d.xz * 60.0));
  c = mix(c, mix(uShade, uLit, 0.25 + 0.5 * far), smoothstep(330.0, 900.0, dist));
  float haze = 1.0 - exp(-dist * 0.0021);
  haze = mix(haze, 1.0, smoothstep(900.0, 2300.0, dist));
  c = mix(c, skyColor(normalize(vec3(d.x, 0.012, d.z))), haze);
  gl_FragColor = vec4(c, 1.0);
}`,
      }),
    );
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.frustumCulled = false;
    this.sea.renderOrder = -5;
    this.back.add(this.sea);

    // ---- lights
    this.sunLight = new THREE.DirectionalLight(0xffffff, 3);
    const sl = this.sunLight.shadow;
    this.sunLight.castShadow = true;
    sl.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    this.span = hi ? 24 : 18;
    Object.assign(sl.camera, {
      left: -this.span,
      right: this.span,
      top: this.span,
      bottom: -this.span,
      near: 1,
      far: 120,
    });
    sl.bias = -0.0004;
    sl.normalBias = 0.035;
    sl.radius = 2.4;
    scene.add(this.sunLight, this.sunLight.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.0042);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.set('morning');
  }

  set(name) {
    const p = SKIES[name] || SKIES.morning;
    if (this.name === name) return;
    this.name = name;
    const u = this.u;
    u.uTop.value.copy(p.top);
    u.uMid.value.copy(p.mid);
    u.uLow.value.copy(p.low);
    u.uSun.value.copy(p.sun);
    u.uDir.value.copy(p.dir).normalize();
    u.uLit.value.copy(p.lit || GREY);
    u.uShade.value.copy(p.shade || GREY);
    u.uGap.value.copy(p.gap || GREY);
    u.uRidge.value.set(...(p.ridge || [0, 0, 0]), 0);
    u.uRidgeC.value.copy(p.ridgeC || GREY);
    u.uAir.value.set(p.smoke || 0, p.stars || 0);
    this.p = p;
    this.sea.visible = !p.ridge || !!p.clouds;
    this.scene.fog.density = p.fog || 0.0042;
    this.dir = u.uDir.value;
    this.sunLight.color.copy(p.sun);
    this.sunLight.intensity = p.sunI;
    this.hemi.color.copy(p.hemiT);
    this.hemi.groundColor.copy(p.hemiB);
    this.hemi.intensity = p.hemiI;
    this.scene.fog.color.copy(p.low).lerp(p.mid, 0.35);
    // what shiny things reflect: this sky and the clouds
    const s = new THREE.Scene();
    const under = p.lit
      ? p.shade.clone().lerp(p.lit, 0.55)
      : p.hemiB.clone().multiplyScalar(p.smoke ? 1.5 : 0.75);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 24),
      new THREE.ShaderMaterial({
        uniforms: { ...u, uUnder: { value: under } },
        side: THREE.BackSide,
        toneMapped: false,
        vertexShader:
          'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec3 vD; uniform vec3 uUnder; ${SKYFN}
void main() { vec3 d = normalize(vD); vec3 c = d.y > 0.0 ? skyColor(d) : mix(uLow, uUnder, smoothstep(0.0, -0.4, d.y));
c += uSun * smoothstep(0.985, 0.998, dot(d, uDir)) * 14.0; gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    s.add(dome);
    if (this.env) this.env.dispose();
    this.env = this.pmrem.fromScene(s, 0.01);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = p.env;
    dome.geometry.dispose();
    dome.material.dispose();
  }

  /**
   * Makes a material fade into the very piece of sky that is behind it (clouds, sun and all) instead of into one grey,
   * and sink into the mist lower down.
   */
  hazy(m) {
    const old = m.onBeforeCompile;
    m.fog = false;
    m.onBeforeCompile = (sh, r) => {
      old?.call(m, sh, r);
      Object.assign(sh.uniforms, this.hz);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHz;')
        .replace(
          '#include <fog_vertex>',
          `{ vec4 q = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
q = instanceMatrix * q;
#endif
vHz = (modelMatrix * q).xyz; }`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vHz; uniform sampler2D uBack; uniform vec2 uRes; uniform vec4 uHaze; uniform vec3 uAirL, uAirM, uAirS, uAirD;',
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
{ float dist = length(vHz - cameraPosition), k = dist * uHaze.x;
float f = 1.0 - exp(-k * k);
float mist = clamp((uHaze.y - vHz.y) / uHaze.z, 0.0, 1.0);
mist = mist * mist * (3.0 - 2.0 * mist) * uHaze.w * smoothstep(4.0, 60.0, dist);
vec3 look = (vHz - cameraPosition) / dist, back = texture2D(uBack, gl_FragCoord.xy / uRes).rgb;
vec3 air = mix(uAirL, uAirM, 0.28 + 0.4 * clamp(look.y * 5.0, 0.0, 1.0)) + uAirS * pow(max(dot(look, uAirD), 0.0), 6.0) * 0.12;
// first plain air, and only at the very end the sky itself: or you would see the clouds through the mountain
gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(air, back, smoothstep(0.72, 1.0, f)), f);
gl_FragColor.rgb = mix(gl_FragColor.rgb, back, mist); }`,
        );
    };
    const key = m.customProgramCacheKey?.bind(m);
    m.customProgramCacheKey = () => 'hazy' + (key ? key() : '') + (old || '');
    return m;
  }

  /** Draws sky and clouds into their own small picture. */
  paint(w, h) {
    const k = this.hi ? 0.5 : 0.4;
    w = Math.max(2, Math.round(w * k));
    h = Math.max(2, Math.round(h * k));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    this.hz.uRes.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
    const r = this.renderer,
      old = r.getRenderTarget(),
      sh = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt);
    r.render(this.back, this.cam);
    r.setRenderTarget(old);
    r.shadowMap.autoUpdate = sh;
  }

  /** Follows the player: the shadow box and the cloud sheet move along. */
  update(t, focus, low, camera) {
    this.u.uT.value = t;
    this.cam = camera;
    this.sea.position.set(camera.position.x, low - (this.p.ridge ? 17 : 12), camera.position.z);
    const h = this.p.haze;
    if (h) this.hz.uHaze.value.set(h[0], low + h[1], h[2], h[3]);
    const L = this.sunLight;
    // move in whole shadow pixels, or the shadow edges crawl
    const px = (this.span * 2) / L.shadow.mapSize.x;
    const q = this.q || (this.q = { r: new THREE.Vector3(), u: new THREE.Vector3(), m: new THREE.Matrix4() });
    q.m.lookAt(this.dir, new THREE.Vector3(), THREE.Object3D.DEFAULT_UP);
    q.r.setFromMatrixColumn(q.m, 0);
    q.u.setFromMatrixColumn(q.m, 1);
    const a = Math.round(focus.dot(q.r) / px) * px - focus.dot(q.r),
      b = Math.round(focus.dot(q.u) / px) * px - focus.dot(q.u);
    L.target.position.copy(focus).addScaledVector(q.r, a).addScaledVector(q.u, b);
    L.position.copy(L.target.position).addScaledVector(this.dir, 60);
  }
}
