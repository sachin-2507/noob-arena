// The ground of the city: streets worn where the wheels run, with patches, drains and manholes; pavements of concrete
// slabs behind a granite kerb; squares laid in granite; car parks and yards. Then the paint on the road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_POS } from './city-layout.js';

// (all told in metres on the ground: ssP; diffuseColor, ssRg (roughness) and ssTilt (slope) may be changed)
const LINE = /* glsl */ `
float ssPx = max( 0.003, 0.7 * ( fwidth( ssP.x ) + fwidth( ssP.y ) ) );
#define BAND( x, a, b ) ( clamp( ( ( x ) - ( a ) ) / ssPx + 0.5, 0.0, 1.0 ) * clamp( ( ( b ) - ( x ) ) / ssPx + 0.5, 0.0, 1.0 ) )
float ssNear = smoothstep( 0.09, 0.02, ssPx );
`;
const ROAD = /* glsl */ `
${LINE}
{
  // the photograph laid twice, turned and in another size, so it is never seen to repeat
  vec3 a2 = texture2D( map, vMapUv.yx * 0.61 + 0.37 ).rgb;
  diffuseColor.rgb = mix( diffuseColor.rgb, diffuse * a2, smoothstep( 0.35, 0.65, ssNoise( ssP * 0.17 ) ) );
  diffuseColor.rgb *= 0.78 + 0.45 * ssNoise( ssP * 0.6 ) * ssNoise( ssP * 0.045 + 3.0 ) + 0.1 * ssNoise( ssP * 5.0 );
  vec2 mid = clamp( floor( ssP / 70.0 + 0.5 ), -3.0, 3.0 ) * 70.0;
  vec2 off = ssP - mid; vec2 hw = vec2( abs( mid.x ) < 1.0 ? 10.0 : 7.0, abs( mid.y ) < 1.0 ? 10.0 : 7.0 );
  bool onZ = abs( off.x ) < hw.x, onX = abs( off.y ) < hw.y;
  if ( onZ != onX ) {
    float ac = onZ ? off.x : off.y, al = onZ ? ssP.y : ssP.x, h = onZ ? hw.x : hw.y; // across and along the street
    float lw = h > 8.0 ? 3.3333 : 3.5; float ln = floor( ( ac + h ) / lw ), x = ( ac + h ) - ln * lw;
    // tyres polish two tracks in every lane; oil drips between them
    float tr = exp( - pow( ( x - lw * 0.26 ) / 0.36, 2.0 ) ) + exp( - pow( ( x - lw * 0.74 ) / 0.36, 2.0 ) );
    diffuseColor.rgb *= 1.0 + 0.16 * tr - 0.22 * exp( - pow( ( x - lw * 0.5 ) / 0.3, 2.0 ) ) * ( 0.4 + 0.6 * ssNoise( vec2( ac * 3.0, al * 0.9 ) ) );
    ssRg *= 1.0 - 0.2 * tr;
    // mended places, a rim of tar round each
    vec2 c = vec2( ln + ( onZ ? 20.0 : 60.0 ) + mid.x + mid.y, floor( al / 8.0 ) ); float r = ssHash( c );
    if ( r < 0.16 ) {
      vec2 s = vec2( 0.7 + 1.1 * ssHash( c + 1.0 ), 1.0 + 2.4 * ssHash( c + 2.0 ) ); vec2 q = abs( vec2( x - lw * 0.5, fract( al / 8.0 ) * 8.0 - 4.0 ) + ( ssNoise( ssP * 2.0 ) - 0.5 ) * 0.1 ) - s * 0.75;
      float e = max( q.x, q.y ); diffuseColor.rgb *= mix( 1.0, 0.68, clamp( - e / ssPx, 0.0, 1.0 ) ); float tar = BAND( e, - 0.03, 0.05 ); diffuseColor.rgb *= 1.0 - 0.6 * tar; ssRg *= 1.0 - 0.45 * tar;
    }
    // the gutter: a strip of concrete along the kerb, with a drain now and then
    float g = h - abs( ac );
    float gut = BAND( g, - 1.0, 0.38 ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.195, 0.185 ) * ( 0.6 + 0.5 * ssNoise( ssP * 1.4 ) ), gut ); diffuseColor.rgb *= 1.0 - 0.6 * BAND( g, 0.37, 0.4 );
    vec2 dr = vec2( g - 0.19, fract( al / 23.0 ) * 23.0 - 11.5 );
    if ( abs( dr.x ) < 0.17 && abs( dr.y ) < 0.32 ) { float slot = BAND( fract( dr.y / 0.08 ), 0.3, 0.7 ); diffuseColor.rgb = mix( vec3( 0.075, 0.07, 0.065 ), vec3( 0.004 ), slot * step( abs( dr.x ), 0.14 ) * step( abs( dr.y ), 0.29 ) ); ssRg = 0.7; }
    // iron covers
    vec2 mc = vec2( ln * 3.0 + mid.x * 0.3 + mid.y * 0.7, floor( al / 26.0 ) );
    if ( ssHash( mc + 9.0 ) < 0.34 ) {
      vec2 m = vec2( x - lw * 0.5, fract( al / 26.0 ) * 26.0 - 8.0 - 9.0 * ssHash( mc ) ); float d = length( m );
      if ( d < 0.62 ) {
        float iron = clamp( ( 0.36 - d ) / ssPx, 0.0, 1.0 );
        vec2 k = fract( m / 0.09 ) - 0.5; float stud = smoothstep( 0.32, 0.22, max( abs( k.x ), abs( k.y ) ) ) * step( d, 0.3 );
        vec3 c3 = vec3( 0.085, 0.078, 0.07 ) * ( 0.7 + 0.8 * stud * ssNear ) * ( 1.0 - 0.6 * BAND( d, 0.3, 0.325 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb * mix( 0.8, 1.0, smoothstep( 0.4, 0.62, d ) ), c3, iron ); diffuseColor.rgb *= 1.0 - 0.75 * BAND( d, 0.355, 0.385 ); ssRg = mix( ssRg, 0.55, iron );
      }
    }
  }
}
`;
const SLABS = /* glsl */ `
${LINE}
{
  // slabs 1.5 m wide, each a little lighter or darker, a groove between them; chewing gum trodden flat
  vec2 q = ssP / 1.5; vec2 id = floor( q ), f = ( fract( q ) - 0.5 ) * 1.5; float r = ssHash( id );
  vec3 a2 = texture2D( map, vMapUv.yx * 0.43 + r ).rgb;
  diffuseColor.rgb = diffuse * mix( diffuseColor.rgb / max( diffuse, vec3( 0.001 ) ), a2, 0.5 );
  diffuseColor.rgb *= ( 0.82 + 0.3 * r ) * ( 0.72 + 0.5 * ssNoise( ssP * 0.7 ) ) * ( 0.92 + 0.16 * ssNoise( ssP * 38.0 ) );
  vec2 e = 0.75 - abs( f ); float ed = min( e.x, e.y );
  diffuseColor.rgb *= 1.0 - 0.72 * ( 1.0 - clamp( ( ed - 0.004 ) / ssPx + 0.5, 0.0, 1.0 ) );
  float lip = smoothstep( 0.03, 0.006, ed ) * ssNear; ssTilt = ( e.x < e.y ? vec2( sign( f.x ), 0.0 ) : vec2( 0.0, sign( f.y ) ) ) * lip * 0.35;
  vec2 g = ssP / 0.55; vec2 gi = floor( g ); vec2 gp = fract( g ) - 0.2 - 0.6 * vec2( ssHash( gi ), ssHash( gi + 3.0 ) ); float gr = ssHash( gi + 5.0 );
  if ( gr > 0.72 ) diffuseColor.rgb *= 1.0 - 0.45 * ssNear * smoothstep( 0.055, 0.035, length( gp ) );
}
`;
const SQUARE = /* glsl */ `
${LINE}
{
  // granite: long slabs in courses, bands of dark stone every six metres, small setts beside them
  vec2 b = abs( fract( ssP / 6.0 + 0.5 ) - 0.5 ) * 6.0; float bd = min( b.x, b.y );
  vec2 size = vec2( 1.2, 0.6 ); vec2 q = ssP / size; q.x += 0.5 * mod( floor( q.y ), 2.0 );
  if ( bd < 0.45 ) { size = vec2( 0.15 ); q = ssP / size; }
  vec2 id = floor( q ), f = ( fract( q ) - 0.5 ) * size; float r = ssHash( id );
  vec3 st = bd < 0.45 ? vec3( 0.075, 0.077, 0.082 ) * ( 0.7 + 0.6 * r ) : mix( vec3( 0.24, 0.232, 0.22 ), vec3( 0.19, 0.165, 0.15 ), step( 0.78, r ) ) * ( 0.82 + 0.36 * ssHash( id + 7.0 ) );
  float sp = ssNoise( ssP * 95.0 ) * 0.6 + ssNoise( ssP * 210.0 ) * 0.4;
  st *= mix( 1.0, 0.62 + 0.76 * sp, smoothstep( 0.02, 0.006, ssPx ) );
  diffuseColor.rgb = st * ( 0.7 + 0.55 * ssNoise( ssP * 0.5 ) ) * ( 0.75 + diffuseColor.rgb * 2.0 );
  vec2 e = size * 0.5 - abs( f ); float ed = min( e.x, e.y ); float gap = bd < 0.45 ? 0.006 : 0.004;
  diffuseColor.rgb *= 1.0 - 0.7 * ( 1.0 - clamp( ( ed - gap ) / ssPx + 0.5, 0.0, 1.0 ) ) * smoothstep( 0.12, 0.03, ssPx );
  ssTilt = ( e.x < e.y ? vec2( sign( f.x ), 0.0 ) : vec2( 0.0, sign( f.y ) ) ) * smoothstep( bd < 0.45 ? 0.04 : 0.02, 0.004, ed ) * 0.4 * ssNear + ( vec2( r, ssHash( id + 3.0 ) ) - 0.5 ) * 0.02;
  ssRg *= 0.62 + 0.2 * r;
}
`;

const LOT = /* glsl */ `
${LINE}
{
  // concrete poured in fields of five metres, tar in the joints; oil, tyre marks, patches where it was dug up
  vec2 id = floor( ssP / 5.0 ); vec2 f = abs( fract( ssP / 5.0 ) - 0.5 ) * 5.0; float r = ssHash( id );
  diffuseColor.rgb *= ( 0.68 + 0.3 * r ) * ( 0.7 + 0.5 * ssNoise( ssP * 0.6 ) ) * ( 0.88 + 0.24 * ssNoise( ssP * 24.0 ) );
  float jo = 2.5 - max( f.x, f.y ) + ( ssNoise( ssP * 3.0 ) - 0.5 ) * 0.02;
  diffuseColor.rgb *= 1.0 - 0.7 * ( 1.0 - clamp( ( jo - 0.018 ) / ssPx + 0.5, 0.0, 1.0 ) );
  vec2 g = ssP / 3.1; vec2 gi = floor( g ); vec2 gp = fract( g ) - 0.3 - 0.4 * vec2( ssHash( gi + 2.0 ), ssHash( gi + 9.0 ) );
  float oil = smoothstep( 0.2, 0.05, length( gp ) + ( ssNoise( ssP * 5.0 ) - 0.5 ) * 0.14 ) * step( 0.62, ssHash( gi + 5.0 ) );
  diffuseColor.rgb *= 1.0 - 0.62 * oil; ssRg *= 1.0 - 0.4 * oil;
  float arc = abs( length( ssP - ( floor( ssP / 21.0 ) + 0.5 ) * 21.0 + 6.0 * ssHash( floor( ssP / 21.0 ) ) ) - 6.5 ); arc = min( arc, abs( arc - 1.55 ) );
  diffuseColor.rgb *= 1.0 - 0.38 * smoothstep( 0.13, 0.07, arc ) * smoothstep( 0.35, 0.7, ssNoise( ssP * 0.8 + 4.0 ) );
}
`;

/** A surface from the library with more drawn on it. */
function dressed(base, key, code) {
  const m = base.clone();
  m.onBeforeCompile = (sh, r) => {
    base.onBeforeCompile(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('/*SS_DRESS*/', code);
  };
  m.customProgramCacheKey = () => `${base.customProgramCacheKey()}-${key}`;
  return m;
}

export function buildStreets(engine, layout, group) {
  const { mats } = engine;
  const add = (geos, material, shadow = true) => {
    if (!geos.length) return;
    const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], material);
    m.receiveShadow = shadow;
    m.renderOrder = 2; // (after all that stands on it)
    m.matrixAutoUpdate = false;
    group.add(m);
  };

  add(
    [new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2)],
    dressed(mats.get('asphalt', { world: 4.5, color: 0xd8dade }), 'road', ROAD),
  );

  // ---- blocks: slabs inside a granite kerb; squares, car parks and yards on them
  const slabs = [];
  const kerbs = [];
  const square = [];
  const lots = [];
  const C = layout.curb;
  for (const b of layout.blocks) {
    slabs.push(new THREE.PlaneGeometry(b.w, b.d).rotateX(-Math.PI / 2).translate(b.x, C, b.z));
    // the kerb: its top a hand wide, its face to the road leaning back a little
    const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2];
    const ring = (o, y) => [
      [x0 + o, y, z0 + o],
      [x1 - o, y, z0 + o],
      [x1 - o, y, z1 - o],
      [x0 + o, y, z1 - o],
    ];
    const rings = [
      ring(0, 0),
      ring(0.025, C - 0.02),
      ring(0.05, C + 0.006),
      ring(0.3, C + 0.006),
      ring(0.305, C - 0.01),
    ];
    const pos = [];
    for (let i = 0; i < rings.length - 1; i++)
      for (let k = 0; k < 4; k++) {
        const [p, q] = [rings[i], rings[i + 1]];
        const n = (k + 1) % 4;
        pos.push(...p[k], ...q[k], ...q[n], ...p[k], ...q[n], ...p[n]);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    kerbs.push(g);
    for (const lot of b.lots) {
      if (lot.use === 'building') continue;
      const p = new THREE.PlaneGeometry(lot.w, lot.d)
        .rotateX(-Math.PI / 2)
        .translate(lot.x, C + 0.008, lot.z);
      (lot.use === 'plaza' && lot.area !== 'grid' && lot.area !== 'evac' ? square : lots).push(p);
    }
  }
  add(
    slabs,
    dressed(mats.get('concreteFloor', { world: 3, color: 0xffffff, puddles: 0.24 }), 'slabs', SLABS),
  );
  {
    const m = mats.get('concreteFloor', { world: 1.3, color: 0xffffff, puddles: 0 });
    add(kerbs, m);
  }
  add(
    square,
    dressed(mats.get('concreteFloor', { world: 4, color: 0xfefefe, puddles: 0.24 }), 'square', SQUARE),
  );
  add(lots, dressed(mats.get('concreteFloor', { world: 5, color: 0xe6e2da, puddles: 0.3 }), 'lot', LOT));

  // ---- paint
  const white = [];
  const yellow = [];
  const quad = (arr, x, z, w, d) =>
    arr.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0.006, z));
  const half = layout.size / 2;
  for (const r of layout.roads) {
    const along = r.dir === 'z';
    const w = along ? r.w : r.d;
    const c = along ? r.x : r.z;
    const { lanes } = r;
    const put = (arr, a, s, wide, long) =>
      along ? quad(arr, a, s, wide, long) : quad(arr, s, a, long, wide);
    // lines run from crossing to crossing in whole pieces
    const stops = [
      -half,
      ...ROAD_POS.flatMap((p) => [p - (p === 0 ? 10 : 7) - 3, p + (p === 0 ? 10 : 7) + 3]),
      half,
    ];
    for (let i = 0; i < stops.length; i += 2) {
      const [a, b] = [stops[i], stops[i + 1]];
      if (b - a < 4) continue;
      if (lanes >= 6) for (const o of [-0.18, 0.18]) put(yellow, c + o, (a + b) / 2, 0.12, b - a);
      else for (let s = a + 1; s < b - 3; s += 9) put(yellow, c, s + 1.5, 0.14, 3);
      const laneW = w / lanes;
      for (let k = 1; k < lanes; k++) {
        if (k === lanes / 2) continue;
        for (let s = a + 1; s < b - 3; s += 9) put(white, c - w / 2 + k * laneW, s + 1.5, 0.13, 3);
      }
    }
    // crosswalks and stop lines at every crossing
    for (const p of ROAD_POS) {
      const cw = (p === 0 ? 20 : 14) / 2;
      for (const side of [-1, 1]) {
        const at = p + side * (cw + 2.2);
        for (let k = -w / 2 + 0.7; k < w / 2 - 0.5; k += 1.1) put(white, c + k, at, 0.55, 3.2);
        put(
          white,
          c + (side > 0 ? 1 : -1) * w * 0.25 * (along ? 1 : -1),
          p + side * (cw + 4.3),
          w * 0.46,
          0.4,
        );
      }
    }
  }
  // on the lots: bays for the cars, the landing place, a yellow frame round each relay
  const flat = (arr, g) => arr.push(g.rotateX(-Math.PI / 2));
  const Y = C + 0.016;
  for (const b of layout.blocks)
    for (const lot of b.lots)
      if (lot.use === 'parking')
        for (let r = 0; r < Math.max(1, Math.floor(lot.d / 7)); r++)
          for (let x = lot.x - lot.w / 2 + 0.4; x < lot.x + lot.w / 2 - 0.2; x += 2.8)
            white.push(
              new THREE.PlaneGeometry(0.11, 5)
                .rotateX(-Math.PI / 2)
                .translate(x, Y, lot.z - lot.d / 2 + 3.5 + r * 7),
            );
  {
    const e = layout.areas.evac.center;
    const put3 = (arr, w, d, x, z) =>
      arr.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(e.x + x, Y, e.z + z));
    flat(yellow, new THREE.RingGeometry(9.3, 9.9, 72));
    yellow.at(-1).translate(e.x, Y, e.z);
    flat(white, new THREE.RingGeometry(10.6, 10.8, 72));
    white.at(-1).translate(e.x, Y, e.z);
    for (const x of [-2.1, 2.1]) put3(white, 0.95, 7, x, 0);
    put3(white, 3.25, 0.95, 0, 0);
    for (const t of layout.areas.grid.targets)
      for (const [w, d, x, z] of [
        [6, 0.22, 0, -2.9],
        [6, 0.22, 0, 2.9],
        [0.22, 5.6, -2.9, 0],
        [0.22, 5.6, 2.9, 0],
      ])
        yellow.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(t.x + x, Y, t.z + z));
  }
  // worn through where the wheels go
  const paint = (color) => {
    const base = mats.get('asphalt', { world: 4.5, color: 0xd8dade });
    const m = dressed(
      base,
      'paint',
      `${LINE}
      vec3 ssRoad = diffuseColor.rgb;
      float ssWorn = ssNoise( ssP * 1.1 ) * 0.5 + ssNoise( ssP * 7.0 ) * 0.3 + ssNoise( ssP * 31.0 ) * 0.2;
      diffuseColor.rgb = mix( ssPaint * ( 0.75 + 0.35 * ssNoise( ssP * 3.0 ) ), ssRoad * 1.15, smoothstep( 0.5, 0.62, ssWorn + ( ssRoad.g - 0.09 ) * 0.8 ) );
      ssRg = 0.75;`,
    );
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      before(sh, r);
      sh.uniforms.ssPaint = { value: new THREE.Color(color) };
      sh.fragmentShader = `uniform vec3 ssPaint;\n${sh.fragmentShader}`;
    };
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -4;
    return m;
  };
  add(white, paint(0xc4c1b8));
  add(yellow, paint(0xc2932a));
}
