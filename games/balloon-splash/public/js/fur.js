/* The otter's body: its sculpted shape (assets/otter, made in sculpt/) on bones, real fur that lies along the body,
   goes dark, sleek and spiky when soaked, and wet eyes with lids. FUR.ready is done once the shape is here; FUR.rig()
   gives one otter. Fur up close is a stack of thin shells, each showing only the hairs that reach that high. */

const FUR = (() => {
  const { C, LOW } = REAL;
  const LEN = 0.03; // the longest hair, in metres
  const SHELLS = [18, 7]; // near you, and further off
  let shape = null; // close up
  let plain = null; // the same in a third of the triangles
  let geos = null;

  /* ---------------- the hairs, seen from above ---------------- */
  /** red: how high the hair here reaches; green: its shade; blue: the same for wet locks; alpha: a lock's shade. */
  const hairs = (() => {
    const S = LOW ? 256 : 512;
    const px = new Uint8Array(S * S * 4);
    const field = (n, seed, wide, put) => {
      const r = REAL.rng(seed);
      const p = Float32Array.from({ length: n * n * 4 }, (_, i) =>
        i % 4 < 2 ? 0.15 + r() * 0.7 : i % 4 === 2 ? 0.55 + 0.45 * r() ** 0.7 : r(),
      );
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const [u, v] = [(x / S) * n, (y / S) * n];
          const [cx, cy] = [Math.floor(u), Math.floor(v)];
          let [h, shade] = [0, 0.5];
          for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
              const q = (((cy + j + n) % n) * n + ((cx + i + n) % n)) * 4;
              const d = Math.hypot(cx + i + p[q] - u, cy + j + p[q + 1] - v) / wide;
              const k = p[q + 2] * (1 - d);
              if (k > h) [h, shade] = [k, p[q + 3]];
            }
          put((y * S + x) * 4, h, shade);
        }
    };
    field(Math.round(S / 6.4), 5, 0.82, (i, h, s) => {
      px[i] = h * 255;
      px[i + 1] = s * 255;
    });
    field(Math.round(S / 19), 8, 1.0, (i, h, s) => {
      px[i + 2] = h * 255;
      px[i + 3] = s * 255;
    });
    const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = LOW ? 1 : 4;
    t.needsUpdate = true;
    return t;
  })();

  /** The two materials of one otter: its skin with the undercoat, and the shells of hair. They share `U`. */
  function coat() {
    const U = {
      uHair: { value: hairs },
      uFur: { value: new THREE.Color() },
      uPale: { value: new THREE.Color() },
      uWet: { value: 0 },
      uGlow: { value: new THREE.Color(0, 0, 0) },
      uIce: { value: 0 },
      uNear: { value: 0 }, // 1: hair in shells, 0: only the skin, drawn as fur
      uTile: { value: LOW ? 1 / 0.16 : 1 / 0.25 },
      uTime: REAL.U.time,
    };
    const make = (shell) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
      m.envMapIntensity = 0.9;
      const def = `${shell ? '#define SHELL\n' : ''}${LOW ? '#define FUR_LOW\n' : ''}`;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = (def + sh.vertexShader)
          .replace(
            '#include <common>',
            `#include <common>
attribute vec4 aF, aC;
#ifdef SHELL
attribute float aH;
#endif
uniform float uWet, uNear, uTime;
varying vec3 vRest, vRestN, vHairDir, vComb; varying vec4 vF; varying float vH, vLen;`,
          )
          .replace(
            '#include <begin_vertex>',
            `vec3 transformed = position;
{
  // wet hair is heavy: it lies down and hangs
  float lie = mix( 0.62, 0.74, uWet );
  float len = aC.w * ${LEN.toFixed(4)} * mix( 1.0, 0.74, uWet );
  vec3 cmb = aC.xyz + vec3( 0.0, - 0.45 * uWet, 0.0 );
  #ifdef SHELL
    float h = aH;
    len *= uNear;
  #else
    float h = 0.5 * ( 1.0 - uNear );
  #endif
  vec3 way = normalize( objectNormal + cmb * lie * ( 0.35 + 1.5 * h ) );
  vHairDir = cmb;
  vH = h; vLen = aC.w;
  transformed += way * len * h;
  vRest = position; vRestN = normal; vF = aF; vComb = aC.xyz;
}`,
          )
          .replace(
            '#include <skinnormal_vertex>',
            `#include <skinnormal_vertex>
  #ifdef USE_SKINNING
    vHairDir = normalize( normalMatrix * ( mat3( skinMatrix ) * aC.xyz ) );
  #endif`,
          )
          .replace('  vHairDir = cmb;\n', '');
        sh.fragmentShader = (def + sh.fragmentShader)
          .replace(
            '#include <common>',
            `#include <common>
uniform sampler2D uHair; uniform vec3 uFur, uPale, uGlow; uniform float uWet, uNear, uTile, uIce, uTime;
varying vec3 vRest, vRestN, vHairDir, vComb; varying vec4 vF; varying float vH, vLen;
float otBare, otHigh, otShade, otLock, otSkin;`,
          )
          .replace(
            '#include <map_fragment>',
            `{
  vec3 w = abs( vRestN );
  // the picture is drawn out along the way the hair lies
  const float LONG = 0.4;
  float down = smoothstep( 0.4, 0.75, abs( vComb.y ) );
  vec2 p, q;
  if ( w.x > w.y && w.x > w.z ) { p = vRest.zy; q = vRest.yz; }
  else if ( w.y > w.z ) { p = vRest.xz; q = p; down = 1.0; }
  else { p = vRest.xy; q = vRest.yx; }
  vec2 far = vec2( 1.0, LONG );
  #ifdef FUR_LOW
    vec4 a = texture2D( uHair, mix( q, p, step( 0.5, down ) ) * far * uTile );
  #else
    vec4 a = mix( texture2D( uHair, q * far * uTile ), texture2D( uHair, p * far * uTile ), down );
  #endif
  {
    // finer hairs inside each lock, and on the face nothing but fine ones
    vec4 f = texture2D( uHair, mix( q, p, step( 0.5, down ) ) * far * uTile * 2.4 + 0.31 );
    float fine = smoothstep( 0.5, 0.16, vLen );
    a.r = mix( a.r * ( 0.62 + 0.5 * f.r ), f.r, fine );
    a.g = mix( a.g, f.g, 0.5 + 0.4 * fine );
  }
  // bare skin: pads and creases
  otSkin = texture2D( uHair, vRest.xz * 9.0 + vRest.y * 7.0 ).b;
  float dry = a.r, wet = a.b * ( 0.5 + 0.7 * a.r ) + 0.02;
  otLock = a.b;
  otHigh = mix( dry, wet, uWet );
  otShade = mix( a.g, mix( a.a, a.g, 0.75 ), uWet );
  otBare = vF.x;
}`,
          )
          .replace(
            '#include <color_fragment>',
            `{
  vec3 coat = mix( uFur, uPale, vF.z );
  // roots in the shade of the hairs above them, tips bleached by the sun
  #ifdef SHELL
    float reach = otHigh - vH * 0.94;
    float cover = clamp( reach / max( fwidth( otHigh ) * 1.2, 0.02 ) + 0.5, 0.0, 1.0 ) * step( 0.02, vLen );
    if ( cover < 0.35 ) discard;
    float deep = mix( 0.34, 1.14, pow( vH, 0.8 ) );
  #else
    float deep = mix( mix( 0.5 + 0.5 * otHigh, 0.7, smoothstep( 0.25, 0.0, vLen ) ), 0.34 + 0.5 * smoothstep( 0.3, 0.0, vLen ), uNear );
  #endif
  coat *= vF.w * deep * mix( 0.88 + 0.24 * otShade, 0.72 + 0.56 * otShade, uNear );
  // soaked: darker, and darkest between the locks
  coat = mix( coat, ( coat * coat * 0.5 + coat * 0.32 ) * ( 0.64 + 0.62 * smoothstep( 0.05, 0.5, otLock ) ), uWet );
  diffuseColor.rgb *= mix( coat, vColor * ( 0.62 + 0.6 * otSkin ), otBare );
}`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            'float roughnessFactor = mix( mix( 0.86, 0.38, uWet ), vF.y * mix( 1.0, 0.6, uWet ), otBare );',
          )
          .replace(
            '#include <normal_fragment_maps>',
            `// a hair shines across its length, and each one its own way
{ vec3 along = normalize( vHairDir ); vec3 side = normalize( cross( normal, along ) + 1e-4 );
  float k = ( otShade - 0.5 ) * mix( 0.9, 1.3, uWet ) * ( 1.0 - otBare );
  normal = normalize( normal + side * k * 0.55 + along * ( 0.22 * ( 1.0 - otBare ) ) );
  // each wet lock is a ridge that catches the light on one side
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  float hs = otBare * vF.y * otSkin * 0.0016 + ( otLock * 0.7 + otShade * 0.3 ) * 0.011 * uWet * ( 1.0 - otBare ) * smoothstep( 0.02, 0.2, vLen );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float dt = dot( sx, r1 );
  vec3 g = sign( dt ) * ( dFdx( hs ) * r1 + dFdy( hs ) * r2 );
  normal = normalize( abs( dt ) * normal - clamp( g / max( abs( dt ), 1e-9 ), -1.2, 1.2 ) * abs( dt ) ); }`,
          )
          .replace(
            '#include <lights_physical_fragment>',
            `#include <lights_physical_fragment>
{ float s = mix( mix( 0.35, 1.7, uWet ), 1.0, otBare ); material.specularColor *= s * mix( 1.0, 0.35 + 0.9 * otLock, uWet * ( 1.0 - otBare ) ); material.specularF90 = min( 1.0, s ); }`,
          )
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
{ // light caught in the tips along the edge of the body, most of all against the sun
  float rim = 1.0 - clamp( dot( normalize( vNormal ), normalize( vViewPosition ) ), 0.0, 1.0 );
  float k = rim * rim * rim * ( 1.0 - otBare ) * ( 1.0 - 0.75 * uWet );
  #if NUM_DIR_LIGHTS > 0
    float back = max( 0.0, dot( - normalize( vViewPosition ), directionalLights[ 0 ].direction ) );
    reflectedLight.directDiffuse *= 1.0 + k * ( 0.6 + 2.2 * back );
  #endif
  reflectedLight.indirectDiffuse *= 1.0 + k * 0.9;
}`,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
{ float e = 1.0 - clamp( dot( normalize( vNormal ), normalize( vViewPosition ) ), 0.0, 1.0 );
  totalEmissiveRadiance += uGlow * ( 0.25 + e * e * 1.6 );
  // frozen: rime on the tips
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.62, 0.78, 0.86 ), uIce * smoothstep( 0.25, 0.75, otHigh * 0.7 + vH * 0.5 ) * 0.85 ); }`,
          );
      };
      m.customProgramCacheKey = () => `fur${def}`;
      return REAL.patch(m);
    };
    return { U, skin: make(false), hair: make(true) };
  }

  /** The shells' geometry: the triangles that have hair, drawn n times, each time a little further out. */
  function shells(geo, n) {
    const g = new THREE.InstancedBufferGeometry();
    for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
    if (!geo.userData.hairy) {
      const [I, c] = [geo.index.array, geo.attributes.aC];
      const out = [];
      for (let i = 0; i < I.length; i += 3)
        if (Math.max(c.getW(I[i]), c.getW(I[i + 1]), c.getW(I[i + 2])) > 0.04)
          out.push(I[i], I[i + 1], I[i + 2]);
      const T = geo.attributes.position.count > 65535 ? Uint32Array : Uint16Array;
      geo.userData.hairy = new THREE.BufferAttribute(T.from(out), 1);
    }
    g.setIndex(geo.userData.hairy);
    g.setAttribute(
      'aH',
      new THREE.InstancedBufferAttribute(
        Float32Array.from({ length: n }, (_, i) => (i + 1) / n),
        1,
      ),
    );
    g.instanceCount = n;
    g.boundingSphere = geo.boundingSphere;
    return g;
  }

  /* ---------------- one otter ---------------- */
  /** Bones are placed by hand (see otters.js): every bone's matrixWorld is where it is in the world. */
  function rig() {
    const D = shape;
    const { U, skin, hair } = coat();
    const bones = D.names.map(() => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      b.matrixWorldAutoUpdate = false;
      return b;
    });
    const by = Object.fromEntries(D.names.map((n, i) => [n, bones[i]]));
    const inverse = D.names.map((n) => {
      const p = D.spec[n].p;
      return new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]);
    });
    const skeleton = new THREE.Skeleton(bones, inverse);
    const root = new THREE.Group();
    const part = (geo, mat, shadow) => {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.bind(skeleton, new THREE.Matrix4());
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      root.add(m);
      return m;
    };
    const body = part(D.geo, skin, true);
    const coats = LOW ? [] : geos.map((g) => part(g, hair, false));
    /* what sits on the head goes along with its bone */
    const head = new THREE.Group();
    head.matrixAutoUpdate = false;
    root.add(head);
    const h = D.spec.head.p;
    const e = D.eye;
    const at = (s) => [e.at[0] * s, e.at[1] - h[1], e.at[2] - h[2]];
    head.add(FLESH.eyes(at(1), e.r, EYE_LOOK, 0.62));
    const lidMat = REAL.patch(new THREE.MeshStandardMaterial({ roughness: 0.6 }));
    const lids = [];
    for (const s of [1, -1])
      for (const low of [0, 1]) {
        const l = new THREE.Mesh(lidGeo, lidMat);
        l.scale.setScalar(e.r * (low ? 1.05 : 1.075));
        l.position.set(...at(s));
        l.rotation.order = 'YXZ';
        l.rotation.y = 0.62 * s;
        l.receiveShadow = true;
        head.add(l);
        lids.push(l);
      }
    let level = -1;
    return {
      root,
      by,
      head,
      U,
      /** How closely it is drawn: 0 every hair, 1 fewer of them, 2 no hair but the full shape, 3 the plain shape.
       *  near: how much of the hair is still there (it shrinks into the skin before it goes). */
      detail(n, near = 1) {
        U.uNear.value = n < 2 && !LOW ? near : 0;
        if (n === level) return;
        level = n;
        coats.forEach((c, i) => (c.visible = i === n));
        body.geometry = n === 1 || n === 3 ? plain.geo : D.geo;
      },
      /** The eyes: 1 wide open, 0 shut; up: how far the lower lid is raised (a smile). */
      eyes(open, up = 0) {
        for (const i of [0, 2]) {
          lids[i].rotation.x = 0.16 + (-0.95 - 0.16) * open;
          lids[i + 1].rotation.x = Math.PI - 0.02 + 0.66 * Math.max(0, open - up);
        }
      },
      look(fur, pale) {
        U.uFur.value.copy(fur);
        U.uPale.value.copy(pale);
        lidMat.color.copy(fur).multiplyScalar(0.4);
      },
    };
  }

  /** How far out the head's surface is from a point inside it, in a direction (for what is worn on it). */
  function reach(from, dir) {
    reach.mesh ??= new THREE.Mesh(plain.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    reach.ray ??= new THREE.Raycaster();
    reach.ray.set(from, dir);
    const hits = reach.ray.intersectObject(reach.mesh);
    // (the last wall of the head itself, not an ear or a paw beyond it)
    return hits.length ? hits[0].distance : 0.12;
  }

  const EYE_LOOK = { iris: '#1f1009', slit: 0, white: '#070404', size: 0.34, up: -0.06 };
  const lidGeo = new THREE.SphereGeometry(1, LOW ? 12 : 20, LOW ? 6 : 10, 0, Math.PI * 2, 0, Math.PI * 0.5);

  const file = (low) => FLESH.load(`assets/otter/otter${low ? '-low' : ''}.bin`);
  const ready = Promise.all(LOW ? [file(true)] : [file(false), file(true)]).then(([a, b]) => {
    shape = a;
    plain = b || a;
    if (!LOW) geos = [shells(shape.geo, SHELLS[0]), shells(plain.geo, SHELLS[1])];
  });
  return { ready, rig, reach, SHELLS, LEN, rest: () => shape.spec };
})();
