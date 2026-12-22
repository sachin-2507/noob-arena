// Turns a built map into what three.js draws: one mesh per material and area, all lit by the map's own light grid.
import { clamp } from './logic.js';
import { SURFACES, makeSurface, toLinear, toSrgb } from './surfaces.js';
import { World, bakeLight, lightAt } from './world.js';
import { drawArt } from './art.js';

/** Phones get smaller tiles and pictures. */
export const LOW = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const TILE = LOW ? 256 : 512;

/* ---------- the light every material shares ---------- */
const blank = () => {
  const t = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1);
  t.type = THREE.HalfFloatType;
  t.needsUpdate = true;
  return t;
};
export const uni = {
  uL0: { value: blank() },
  uL1: { value: blank() },
  uL2: { value: blank() },
  uLo: { value: new THREE.Vector3() },
  uSize: { value: new THREE.Vector3(1, 1, 1) },
  uDim: { value: 1 }, // the world goes dark at the answer check
};

const HEAD = `
uniform highp sampler3D uL0;
uniform highp sampler3D uL1;
uniform highp sampler3D uL2;
uniform vec3 uLo;
uniform vec3 uSize;
uniform float uDim;
void main() {`;
const LIGHT = `
{
  vec3 wn = inverseTransformDirection( geometry.normal, viewMatrix );
  vec3 gn = inverseTransformDirection( geometryNormal, viewMatrix );
  vec3 wp = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz;
  vec3 q = ( wp + gn * 0.3 - uLo ) / uSize;
  vec4 lr = texture( uL0, q );
  vec4 lg = texture( uL1, q );
  vec4 lb = texture( uL2, q );
  vec4 n4 = vec4( 1.0, wn );
  vec3 e = max( vec3( 0.0 ), vec3( dot( lr, n4 ), dot( lg, n4 ), dot( lb, n4 ) ) );
  irradiance += e;
  vec3 dom = lr.yzw + lg.yzw + lb.yzw;
  float dl = length( dom );
  if ( dl > 0.001 ) {
    vec3 ld = normalize( ( viewMatrix * vec4( dom / dl, 0.0 ) ).xyz );
    vec3 lc = 2.0 * vec3( length( lr.yzw ), length( lg.yzw ), length( lb.yzw ) );
    reflectedLight.directSpecular += saturate( dot( geometry.normal, ld ) ) * lc *
      BRDF_GGX( ld, geometry.viewDir, geometry.normal, material.specularColor, material.specularF90, max( material.roughness, 0.28 ) );
  }
  radiance += getIBLRadiance( geometry.viewDir, geometry.normal, material.roughness ) * ( lr.x + lg.x + lb.x ) * 0.42;
}
`;

/** A standard material lit by the light grid. extra(shader) may change the code further. */
export function litMaterial(opt, extra = null) {
  const m = new THREE.MeshStandardMaterial(opt);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', HEAD)
      .replace('#include <lights_fragment_maps>', LIGHT);
    if (extra) extra(s);
    else
      s.fragmentShader = s.fragmentShader.replace(
        '#include <output_fragment>',
        'outgoingLight *= uDim;\n#include <output_fragment>',
      );
  };
  m.customProgramCacheKey = () => (extra ? extra.key || 'x' : 'world');
  return m;
}

let env = null;
/** What shiny things mirror: a plain bright room, scaled by the light around them. */
export function makeEnvironment(renderer) {
  if (env) return env;
  const s = new THREE.Scene();
  const mat = (c, i = 1) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.BackSide });
  s.add(
    new THREE.Mesh(new THREE.BoxGeometry(10, 5, 10), [
      mat('#8a8680'),
      mat('#6d6a66'),
      mat('#d8d6d2'),
      mat('#4a4540'),
      mat('#7d7a75'),
      mat('#86827c'),
    ]),
  );
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.8, 4.4) });
  for (const [x, z] of [
    [-2.5, -2],
    [2.5, -2],
    [-2.5, 2.4],
    [2.5, 2.4],
  ]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.7), lampM);
    l.position.set(x, 2.4, z);
    s.add(l);
  }
  const g = new THREE.PMREMGenerator(renderer);
  env = g.fromScene(s, 0.02).texture;
  g.dispose();
  return env;
}

const mats = new Map();
let art = null;
function artSheet() {
  if (art) return art;
  const canvas = drawArt(LOW ? 1024 : 2048);
  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  const { data, width } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  return (art = { tex, data, side: width });
}
const tileTex = (data, side, srgb) => {
  const t = new THREE.DataTexture(data, side, side, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = LOW ? 2 : 6;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  t.needsUpdate = true;
  return t;
};

function worldMaterial(name) {
  if (mats.has(name)) return mats.get(name);
  const s = SURFACES[name];
  const opt = { roughness: s.rough, metalness: s.metal || 0, vertexColors: true, envMapIntensity: 1 };
  let m;
  if (name === 'art')
    m = litMaterial({
      ...opt,
      map: artSheet().tex,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
  else if (s.glow)
    m = new THREE.MeshBasicMaterial({
      vertexColors: true,
      toneMapped: true,
      color: new THREE.Color(2.6, 2.6, 2.6),
    });
  else {
    if (s.bump !== 0) {
      const t = makeSurface(name, TILE);
      opt.map = tileTex(t.color, t.side, true);
      opt.normalMap = tileTex(t.normal, t.side, false);
      opt.normalScale = new THREE.Vector2(0.9, 0.9);
    }
    if (name === 'leaf' || name === 'fabric') opt.side = THREE.FrontSide;
    m = litMaterial(opt);
  }
  mats.set(name, m);
  return m;
}

const half = (v) => THREE.DataUtils.toHalfFloat(v);

/** One map, ready to play in. */
export class Stage {
  constructor(map) {
    this.map = map;
    const { parts, solids, lights, lo, hi } = map;
    this.world = new World({ parts, solids, lo, hi });
    this.bake = bakeLight(this.world, lights, {
      ambient: map.ambient || [0.03, 0.03, 0.03],
      rays: LOW ? 20 : 32,
    });
    this.group = new THREE.Group();
    for (const p of parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(p.col, 3));
      g.setIndex(new THREE.BufferAttribute(p.index, 1));
      const m = new THREE.Mesh(g, worldMaterial(p.mat));
      m.castShadow = p.cast && p.mat !== 'bulb' && p.mat !== 'art';
      m.receiveShadow = p.mat !== 'bulb';
      m.matrixAutoUpdate = false;
      this.group.add(m);
    }
    const { dim, sh, cell } = this.bake;
    this.tex = sh.map((a) => {
      const h = new Uint16Array(a.length);
      for (let i = 0; i < a.length; i++) h[i] = half(a[i]);
      const t = new THREE.Data3DTexture(h, ...dim);
      t.format = THREE.RGBAFormat;
      t.type = THREE.HalfFloatType;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      return t;
    });
    this.lo = new THREE.Vector3(...lo);
    this.size = new THREE.Vector3(...dim).multiplyScalar(cell);
  }

  /** Makes this the map whose light everything is drawn with. */
  use() {
    uni.uL0.value = this.tex[0];
    uni.uL1.value = this.tex[1];
    uni.uL2.value = this.tex[2];
    uni.uLo.value.copy(this.lo);
    uni.uSize.value.copy(this.size);
  }

  /** What is drawn where a ray hit: { rgb (as painted, 0..1), rough, metal, glow, t }. */
  look(o, d, max = 60) {
    let from = o;
    let done = 0;
    for (let tries = 0; tries < 5; tries++) {
      const hit = this.world.cast(from, d, max - done);
      if (!hit) return null;
      const s = this.surface(hit);
      if (s) return { ...s, t: done + hit.t, tri: hit.tri };
      // a see-through bit of a picture: carry on behind it
      const step = hit.t + 1e-3;
      done += step;
      from = [0, 1, 2].map((i) => from[i] + d[i] * step);
    }
    return null;
  }

  surface({ tri, u, v }) {
    const p = this.world.parts[this.world.triPart[tri]];
    const i = this.world.triAt[tri];
    const [a, b, c] = [p.index[i], p.index[i + 1], p.index[i + 2]];
    const w = 1 - u - v;
    const mix = (arr, n, k) => arr[a * n + k] * w + arr[b * n + k] * u + arr[c * n + k] * v;
    const s = SURFACES[p.mat];
    const tx = mix(p.uv, 2, 0);
    const ty = mix(p.uv, 2, 1);
    let texel = [255, 255, 255, 255];
    if (p.mat === 'art') texel = read(artSheet().data, artSheet().side, tx, 1 - ty);
    else if (s.bump !== 0) {
      const t = makeSurface(p.mat, TILE);
      texel = read(t.color, t.side, tx, ty);
    }
    if (texel[3] < 128) return null;
    return {
      rgb: [0, 1, 2].map((k) => toSrgb(clamp(toLinear(texel[k] / 255) * mix(p.col, 3, k), 0, 1))),
      rough: s.rough,
      metal: s.metal || 0,
      glow: !!s.glow,
    };
  }

  light(p, n) {
    return lightAt(this.bake, p, n);
  }

  dispose() {
    for (const m of this.group.children) m.geometry.dispose();
    for (const t of this.tex) t.dispose();
    this.group.removeFromParent();
  }
}

function read(data, side, u, v) {
  const x = (u - Math.floor(u)) * side - 0.5;
  const y = (v - Math.floor(v)) * side - 0.5;
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - x0, y - y0];
  const g = (i, j, k) => data[(((j + side) % side) * side + ((i + side) % side)) * 4 + k];
  return [0, 1, 2, 3].map(
    (k) =>
      (g(x0, y0, k) * (1 - fx) + g(x0 + 1, y0, k) * fx) * (1 - fy) +
      (g(x0, y0 + 1, k) * (1 - fx) + g(x0 + 1, y0 + 1, k) * fx) * fy,
  );
}
