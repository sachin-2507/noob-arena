/* Balloon types and abilities: names, damage, cooldowns, colours; and what a filled balloon looks like. */

/* ================= balloon + ability defs ================= */
/* c: the latex (and its colour in the bar), w: what is inside it. */
const BT = {
  water: { n: 'Water', c: 0x2f8fd8, w: 0xe2eff4, r: 0.17, dmg: 24, spl: 8, rad: 1.9, push: 3.5, drops: 42 },
  jelly: {
    n: 'Jelly',
    c: 0x78c832,
    w: 0x5fae1e,
    r: 0.19,
    dmg: 20,
    spl: 7,
    rad: 2.3,
    push: 4,
    drops: 46,
    bounce: 3,
  },
  frost: { n: 'Frost', c: 0xb9e6ee, w: 0xf1fafc, r: 0.17, dmg: 16, spl: 6, rad: 2.5, push: 2, drops: 40 },
  cluster: { n: 'Cluster', c: 0xe0437f, w: 0xf4d9e2, r: 0.21, dmg: 16, spl: 8, rad: 2.2, push: 4, drops: 34 },
  mega: { n: 'Mega', c: 0xe8a11c, w: 0xe6f0f2, r: 0.42, dmg: 60, spl: 40, rad: 5.2, push: 13, drops: 170 },
  mini: { n: 'Mini', c: 0xee7fae, w: 0xf4d9e2, r: 0.11, dmg: 12, spl: 5, rad: 1.6, push: 3, drops: 18 },
};
const TYPES = ['water', 'jelly', 'frost', 'cluster', 'mega'],
  MAXA = { jelly: 24, frost: 20, cluster: 16, mega: 4 };
/* The mark each leaves: colour, how much it covers, how rough. (Plain water only makes things darker and glossy.) */
const MARK = {
  water: [0x0a0c0d, 0.52, 0.06],
  jelly: [0x4f9a1c, 0.9, 0.1],
  frost: [0xdfeef2, 0.66, 0.5],
  cluster: [0x1a0d11, 0.5, 0.06],
  mega: [0x0a0c0d, 0.58, 0.05],
  mini: [0x1a0d11, 0.46, 0.06],
};
/**
 * Stretched latex full of water. The ball of water is a lens: it shows the world behind it small and upside down in
 * the latex's own colour, deepest at the rim where the light goes through most of it, and gathers the sun into a bright
 * spot on the side away from it. murk: 1 is thick jelly. ice: frosted.
 */
function latex(hex, { murk = 0, ice = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: REAL.C(hexs2(hex)),
    roughness: ice ? 0.34 : 0.11,
    envMapIntensity: 1,
  });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vB;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vB;')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
{
  vec3 V = normalize( vViewPosition );
  float nv = clamp( dot( normal, V ), 0.0, 1.0 );
  float si = sqrt( 1.0 - nv * nv );
  float knot = smoothstep( -0.94, -1.06, vB.y );
  // light through a ball of water leaves it turned by twice what each side bends it
  float turn = 2.0 * ( asin( min( si, 0.999 ) ) - asin( si * 0.752 ) );
  vec3 side = normalize( normal - V * nv + vec3( 1e-5 ) );
  vec3 D = -V * cos( turn ) - side * sin( turn );
  vec3 W = inverseTransformDirection( D, viewMatrix );
  vec3 tone = pow( diffuseColor.rgb, vec3( ${(0.55 + murk * 0.2).toFixed(2)} + 1.1 * si * si ) );
  vec3 behind = vec3( 0.5 );
  #ifdef ENVMAP_TYPE_CUBE_UV
    behind = textureCubeUV( envMap, W, ${(0.12 + murk * 0.5 + ice * 0.45).toFixed(2)} ).rgb;
  #endif
  // the ground and the houses are not in that picture: below the skyline it is darker and warmer
  behind *= mix( vec3( 0.5, 0.45, 0.37 ), vec3( 1.0 ), smoothstep( -0.15, 0.2, W.y ) );
  float lens = 0.0;
  #if NUM_DIR_LIGHTS > 0
    vec3 S = directionalLights[ 0 ].direction;
    float b = clamp( dot( normal, -S ) * 0.5 + 0.5, 0.0, 1.0 );
    lens = pow( b, 7.0 ) * 0.62 + pow( b, 40.0 ) * 1.1;
    behind += directionalLights[ 0 ].color * lens;
  #endif
  float clear = ${(0.86 - murk * 0.42 - ice * 0.3).toFixed(2)} * ( 1.0 - 0.75 * knot );
  reflectedLight.directDiffuse *= 1.0 - clear;
  reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, tone * behind, clear );
  ${murk ? '// bubbles hang in it\n  { vec3 q = vB * 5.0; vec3 i = floor( q ), f = fract( q ) - 0.5; float h = fract( sin( dot( i, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5 ); float d = length( f - ( h - 0.5 ) * 0.5 ); reflectedLight.indirectDiffuse += tone * smoothstep( 0.2, 0.12, d ) * smoothstep( 0.05, 0.13, d ) * step( 0.55, h ) * 0.7; }' : ''}
}`,
      );
  };
  m.customProgramCacheKey = () => `latex${murk}|${ice}`;
  return REAL.patch(m);
}
function hexs2(c) {
  return '#' + c.toString(16).padStart(6, '0');
}
const bMats = {};
for (const k in BT) bMats[k] = latex(BT[k].c, { murk: k === 'jelly' ? 1 : 0, ice: k === 'frost' ? 1 : 0 });
/* Merge indexed geometries (position, normal, uv) into one. */
function mergeIdx(parts) {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  let base = 0;
  for (const q of parts) {
    const P = q.attributes.position,
      N = q.attributes.normal,
      U = q.attributes.uv;
    for (let k = 0; k < P.count; k++) {
      pos.push(P.getX(k), P.getY(k), P.getZ(k));
      nor.push(N.getX(k), N.getY(k), N.getZ(k));
      uv.push(U.getX(k), U.getY(k));
    }
    for (let k = 0; k < q.index.count; k++) idx.push(q.index.getX(k) + base);
    base += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
/* A water balloon as it really looks: a full round body drawing in to a narrow neck, the rolled ring of the
   tied knot and a little tail of latex below it, all one mesh (the knot used to be a second mesh per balloon). */
const balloonGeo = (() => {
  const body = new THREE.SphereGeometry(1, LOWGFX ? 20 : 36, LOWGFX ? 14 : 26);
  const P = body.attributes.position;
  for (let k = 0; k < P.count; k++) {
    const y = P.getY(k);
    if (y >= 0) continue;
    const t = -y,
      r = 1 - 0.8 * t ** 5; // the neck draws in only near the bottom, the body stays round
    P.setXYZ(k, P.getX(k) * r, y * (1 + 0.1 * t * t), P.getZ(k) * r);
  }
  body.computeVertexNormals();
  return mergeIdx([
    body,
    new THREE.TorusGeometry(0.1, 0.05, LOWGFX ? 5 : 8, LOWGFX ? 10 : 18)
      .rotateX(Math.PI / 2)
      .translate(0, -1.1, 0),
    new THREE.ConeGeometry(0.085, 0.2, 8).rotateX(Math.PI).translate(0, -1.24, 0),
  ]);
})();
const AB = {
  geyser: { n: 'Geyser Jump', cd: 6, c: '#5cb7d6', d: 'Blast yourself sky-high' },
  shield: { n: 'Bubble Shield', cd: 13, c: '#cfe3e8', d: 'Blocks every splash for 5s' },
  tidal: { n: 'Tidal Wave', cd: 11, c: '#2f79c2', d: 'Wash away everyone ahead' },
  whirl: { n: 'Whirlpool', cd: 13, c: '#2a9f90', d: 'Drop a vortex at your aim' },
  rain: { n: 'Storm Cloud', cd: 14, c: '#7d8796', d: 'Rain on the spot you aim at' },
  slowmo: { n: 'Hydro Time', cd: 20, c: '#e0a02a', d: 'Slow the world for 4.5s' },
};
const RAR = ['#dfe3e8', '#4f9fdc', '#a56be0', '#f0ab2a'];
