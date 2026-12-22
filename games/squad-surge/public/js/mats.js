// Material library: physically based materials over the photo-scanned Poly Haven sets in assets/tex,
// plus suit trim, car paint and emissive lights. Every material can be requested before
// its textures finish loading: it starts on neutral 4x4 placeholders and updates in place when the
// real images arrive (no shader recompiles, because the set of maps never changes).

import * as THREE from 'three';
import { loadAsset } from './assets.js';
import { HEROES } from './data.js';
import { PUDDLE } from './post.js';

const TEX_DIR = 'assets/tex/';

// name → texture set + tuning. rough/metal are multipliers on the ARM map (G = roughness, B = metalness).
const SETS = {
  asphalt: { file: 'asphalt_02', rough: 0.82, tint: 1, puddles: 0.55, wet: 1 },
  concrete: { file: 'concrete_wall_008', rough: 1, tint: 0.9 },
  brick: { file: 'red_brick_03', rough: 1, tint: 0.85 },
  metalPlate: { file: 'metal_plate', rough: 0.85, metal: 0.6 },
  blueMetal: { file: 'blue_metal_plate', rough: 0.85, metal: 0.35 },
  metalSheet: { file: 'box_profile_metal_sheet', rough: 0.9, metal: 0.4 },
  concreteFloor: { file: 'concrete_floor_worn_001', rough: 0.9, puddles: 0.3, wet: 0.5 },
  grate: { file: 'metal_grate_rusty', rough: 1 },
};
export const MATERIAL_NAMES = Object.keys(SETS);

// Untextured utility materials (cheap, handy for props).
const PLAIN = {
  chrome: { color: 0xd8dde2, rough: 0.12, metal: 1 },
  rubber: { color: 0x0c0c0d, rough: 0.82, metal: 0 },
  darkPlastic: { color: 0x15171a, rough: 0.45, metal: 0 },
  gunmetal: { color: 0x3a3e43, rough: 0.46, metal: 0.55 },
  roadPaint: { color: 0xb9b6ad, rough: 0.55, metal: 0 },
  roadPaintYellow: { color: 0xb88a1c, rough: 0.55, metal: 0 },
};

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {{quality?: 'low'|'medium'|'high', onProgress?: (frac: number) => void}} opts
 */
export function createMaterials(renderer, { quality = 'high', onProgress } = {}) {
  const physical = quality !== 'low';
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const aniso = Math.min(maxAniso, quality === 'high' ? 16 : quality === 'medium' ? 8 : 4);
  const loader = new THREE.TextureLoader();
  // phones get a 512px set: a quarter of the GPU memory (the full set could make mobile browsers drop the page)
  const dir = quality === 'low' ? 'assets/tex-512/' : TEX_DIR;

  // ---- texture registry: one Source per file, clones per repeat share the GPU upload ----
  const files = new Map(); // file → {tex: base texture, clones: [], loaded}
  const placeholders = {
    diff: solidCanvas('#7a7a7a'),
    nor: solidCanvas('#8080ff'),
    arm: solidCanvas('#ffc800'), // AO 1, roughness ~0.78, metal 0
  };
  let total = 0;
  let done = 0;
  const pending = [];

  function fileTex(file, kind) {
    const key = `${file}_${kind}`;
    let rec = files.get(key);
    if (rec) return rec;
    const tex = new THREE.Texture(placeholders[kind]);
    tex.colorSpace = kind === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    rec = { tex, clones: [], loaded: false };
    files.set(key, rec);
    total++;
    pending.push(
      loadAsset(loader, `${dir}${key}.jpg`)
        .then((t) => {
          rec.loaded = true;
          for (const x of [rec.tex, ...rec.clones]) {
            x.dispose(); // (the little stand-in's place on the graphics card is too small for it)
            x.image = t.image;
            x.needsUpdate = true;
          }
          t.dispose();
        })
        .catch(() => console.warn('[mats] failed to load', key))
        .then(() => {
          done++;
          onProgress?.(done / total);
        }),
    );
    return rec;
  }

  function texFor(file, kind, repeat) {
    const rec = fileTex(file, kind);
    if (!repeat || (repeat[0] === 1 && repeat[1] === 1)) return rec.tex;
    const t = rec.tex.clone();
    t.repeat.set(repeat[0], repeat[1]);
    t.needsUpdate = true;
    rec.clones.push(t);
    return t;
  }

  // Load all sets up front so mats.ready means "every scanned texture is on the GPU-side".
  for (const name of MATERIAL_NAMES) for (const k of ['diff', 'nor', 'arm']) fileTex(SETS[name].file, k);

  const cache = new Map();
  const cached = (key, make) => {
    let m = cache.get(key);
    if (!m) {
      m = make();
      m.name = key;
      cache.set(key, m);
    }
    return m;
  };

  /** A material by name (see SETS / PLAIN). opts: repeat [u,v]; world: metres per tile (world-space
   *  box-projected UVs, ignores mesh UVs); color: tint multiplier; puddles: override 0..1. */
  function get(name, opts = {}) {
    const repeat = opts.repeat || null;
    const world = opts.world || 0;
    const tint = opts.color !== undefined ? new THREE.Color(opts.color) : null;
    const key = `${name}|${repeat ? repeat.join('x') : ''}|${world}|${tint ? tint.getHexString() : ''}|${opts.puddles ?? ''}`;
    return cached(key, () => {
      const plain = PLAIN[name];
      if (plain) {
        const m = new THREE.MeshStandardMaterial({
          color: plain.color,
          roughness: plain.rough,
          metalness: plain.metal,
        });
        if (tint) m.color.multiply(tint);
        return m;
      }
      const def = SETS[name];
      if (!def) {
        console.warn('[mats] unknown material', name);
        return new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.8 });
      }
      const rep = world ? null : repeat;
      const arm = texFor(def.file, 'arm', rep);
      const m = new THREE.MeshStandardMaterial({
        map: texFor(def.file, 'diff', rep),
        normalMap: texFor(def.file, 'nor', rep),
        aoMap: arm,
        roughnessMap: arm,
        metalnessMap: arm,
        roughness: def.rough ?? 1,
        metalness: def.metal ?? 1,
        aoMapIntensity: 1,
      });
      m.color.setScalar(def.tint ?? 1);
      if (tint) m.color.multiply(tint);
      patchSurface(m, { world, puddles: opts.puddles ?? def.puddles ?? 0, wet: def.wet ?? 0 });
      return m;
    });
  }

  // ---- hero suits ----
  function suit(heroId, part) {
    const hero = HEROES[heroId] || HEROES.volt;
    return cached(`suit|${hero.id}|${part}`, () => {
      const c = hero.suit;
      const Mat = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      const plate = SETS.metalPlate.file;
      switch (part) {
        case 'accent': {
          // light strips: emissive core over a dark glossy body so it still reads lit when off-angle
          const m = new Mat({ color: 0x050607, roughness: 0.3, metalness: 0.2 });
          m.emissive = new THREE.Color(c.accent);
          m.emissiveIntensity = 2.6;
          return m;
        }
        case 'trim':
        default: {
          // machined metal: joints, rims, belts
          const m = new Mat({
            color: new THREE.Color(c.trim),
            normalMap: texFor(plate, 'nor', [2, 2]),
            roughness: 0.32,
            metalness: 0.9,
          });
          m.normalScale.set(0.2, 0.2);
          if (physical) {
            m.anisotropy = 0.5; // brushed metal edges
          }
          return m;
        }
      }
    });
  }

  // ---- emissive ----
  function emissive(color = 0xffffff, intensity = 4) {
    const col = new THREE.Color(color);
    return cached(`emis|${col.getHexString()}|${intensity}`, () => {
      const m = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(intensity) });
      m.userData.emissive = true;
      return m;
    });
  }

  /** Clearcoated car paint (extra, for city cars). */
  function carPaint(color = 0x30343a) {
    const col = new THREE.Color(color);
    return cached(`car|${col.getHexString()}`, () => {
      const Mat = physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      const m = new Mat({ color: col, metalness: 0.6, roughness: 0.38 });
      if (physical) {
        m.clearcoat = 1;
        m.clearcoatRoughness = 0.06;
      }
      return m;
    });
  }

  const ready = Promise.all(pending).then(() => mats);

  const mats = {
    ready,
    names: MATERIAL_NAMES,
    get,
    suit,
    emissive,
    carPaint,
    /** Raw texture of a set (kind: 'diff'|'nor'|'arm'), shared, for custom shaders. */
    texture: (name, kind = 'diff', repeat) => texFor((SETS[name] || SETS.concrete).file, kind, repeat),
    progress: () => (total ? done / total : 1),
    dispose() {
      for (const m of cache.values()) m.dispose();
      for (const r of files.values()) {
        r.tex.dispose();
        r.clones.forEach((c) => c.dispose());
      }
      cache.clear();
    },
  };
  return mats;
}

// ---------------------------------------------------------------------------------------------------
// Shader patch: world-space box-projected UVs and wet surfaces with puddles.

const WORLD_VERT = /* glsl */ `
  vec4 ssW = vec4( transformed, 1.0 );
  vec3 ssN = objectNormal;
  #ifdef USE_INSTANCING
    ssW = instanceMatrix * ssW;
    ssN = mat3( instanceMatrix ) * ssN;
  #endif
  ssW = modelMatrix * ssW;
  vSsWorld = ssW.xyz;
  #ifdef SS_WORLD_UV
    ssN = normalize( mat3( modelMatrix ) * ssN );
    vec3 ssA = abs( ssN );
    vec2 ssUv = ssA.y > max( ssA.x, ssA.z ) ? vec2( ssW.x, -ssW.z )
      : ( ssA.x > ssA.z ? vec2( -ssW.z * sign( ssN.x ), ssW.y ) : vec2( ssW.x * sign( ssN.z ), ssW.y ) );
    ssUv /= ssWorldTile;
    #ifdef USE_MAP
      vMapUv = ssUv;
    #endif
    #ifdef USE_NORMALMAP
      vNormalMapUv = ssUv;
    #endif
    #ifdef USE_AOMAP
      vAoMapUv = ssUv;
    #endif
    #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv = ssUv;
    #endif
    #ifdef USE_METALNESSMAP
      vMetalnessMapUv = ssUv;
    #endif
  #endif
`;

function patchSurface(m, { world = 0, puddles = 0, wet = 0 }) {
  if (!world && !puddles && !wet) return;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.ssWorldTile = { value: world || 1 };
    sh.uniforms.ssPuddles = { value: puddles };
    sh.uniforms.ssWet = { value: wet };
    const defs = `${world ? '#define SS_WORLD_UV\n' : ''}${puddles || wet ? '#define SS_WET\n' : ''}`;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `${defs}#include <common>\nvarying vec3 vSsWorld;\nuniform float ssWorldTile;`,
      )
      .replace('#include <fog_vertex>', `#include <fog_vertex>\n${WORLD_VERT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `${defs}#include <common>\nvarying vec3 vSsWorld;\nuniform float ssPuddles;\nuniform float ssWet;\n${PUDDLE}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float ssPud = 0.0;
        float ssDamp = 0.0;
        float ssRg = 1.0;
        vec2 ssTilt = vec2( 0.0 );
        vec2 ssP = vSsWorld.xz;
        /*SS_DRESS*/
        #ifdef SS_WET
          float ssN1 = ssPool( ssP );
          float ssT = 0.72 - ssPuddles * 0.22;
          ssPud = ssPuddles > 0.0 ? smoothstep( ssT, ssT + 0.035, ssN1 ) : 0.0;
          ssDamp = smoothstep( ssT - 0.16, ssT, ssN1 ) * ssWet;
          diffuseColor.rgb *= mix( 1.0, 0.62, max( ssPud, ssDamp * 0.6 ) );
        #endif`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        #ifdef SS_WET
          roughnessFactor *= ssRg * mix( 1.0, 0.72, ssWet * 0.6 + ssDamp * 0.4 );
          roughnessFactor = mix( roughnessFactor, 0.035, ssPud );
        #endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef SS_WET
          normal = normalize( normal + ( viewMatrix * vec4( ssTilt.x, 0.0, ssTilt.y, 0.0 ) ).xyz );
          normal = normalize( mix( normal, nonPerturbedNormal, ssPud * 0.92 ) );
        #endif`,
      );
  };
  m.customProgramCacheKey = () => `ss-surf-${world ? 1 : 0}-${puddles || wet ? 1 : 0}`;
}

function solidCanvas(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 4;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 4, 4);
  return c;
}
