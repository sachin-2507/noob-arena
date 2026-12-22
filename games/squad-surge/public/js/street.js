// Cars and trees: their shapes and small pictures, made beforehand in sculpt/street.js, and what they are painted with.
import * as THREE from 'three';
import { loadAsset } from './assets.js';
import { shapes } from './bodies.js';

/** A car's skin: paint in the car's own colour under a clear coat, rubber, glass and lamps, all told by the points. */
function carMaterial(low, pic) {
  const Mat = low ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const m = new Mat({ vertexColors: true, map: pic, roughness: 1, metalness: 1, envMapIntensity: 1.15 });
  if (!low) {
    m.clearcoat = 0.75;
    m.clearcoatRoughness = 0.14;
  }
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aF; attribute vec4 aS; varying vec4 vF; varying vec4 vS; varying vec3 vAt;',
      )
      .replace(
        '#include <color_vertex>',
        `vColor = vec3( color );
#ifdef USE_INSTANCING_COLOR
  vColor *= mix( vec3( 1.0 ), instanceColor, aF.z );
#endif
vF = aF; vS = aS; vAt = position;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vF; varying vec4 vS; varying vec3 vAt;')
      .replace(
        '#include <map_fragment>',
        `vec4 carPic = texture2D( map, vMapUv );
if ( vS.x > 0.5 ) { if ( carPic.a < 0.5 ) discard; diffuseColor.rgb *= carPic.rgb; }
// road dirt, thrown up from below
float carDirt = smoothstep( 0.75, 0.12, vAt.y ) * ( 0.35 + 0.3 * sin( vAt.z * 7.0 + sin( vAt.y * 23.0 ) ) );`,
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.045, 0.04, 0.034 ), carDirt * 0.55 );',
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( vF.x, 0.9, carDirt * 0.6 );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vF.y * ( 1.0 - carDirt * 0.6 );')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vColor * vF.w * vF.w * 5.0;')
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
  material.clearcoat *= vF.z * ( 1.0 - carDirt );
#endif`,
      );
  };
  m.customProgramCacheKey = () => `ss-car-${low}`;
  return m;
}

/** Leaves: lit softly whichever way the card faces, stirring in the wind. */
function leafMaterial(low, map, alpha, time) {
  const m = new THREE.MeshLambertMaterial({
    map,
    alphaMap: alpha,
    vertexColors: true,
    alphaTest: 0.42,
    alphaToCoverage: !low,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.ssTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float ssTime;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
{
  float at = instanceMatrix[ 3 ].x * 0.7 + instanceMatrix[ 3 ].z * 0.9;
  float far = length( position.xz ) * 0.016 + 0.004;
  transformed.x += sin( ssTime * 1.1 + at + position.y * 0.7 ) * far + sin( ssTime * 4.3 + position.z * 5.0 + at ) * 0.012;
  transformed.y += sin( ssTime * 3.1 + position.x * 4.0 + at ) * 0.012;
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize( vNormal ); nonPerturbedNormal = normal;',
      )
      // (the sky and the lit city all round: a plain lamp-free light, bluer from above)
      .replace(
        '#include <emissivemap_fragment>',
        `vec3 leafUp = inverseTransformDirection( normal, viewMatrix );
totalEmissiveRadiance = diffuseColor.rgb * mix( vec3( 0.13, 0.105, 0.085 ), vec3( 0.09, 0.115, 0.17 ), leafUp.y * 0.5 + 0.5 );`,
      );
  };
  m.customProgramCacheKey = () => 'ss-leaf';
  return m;
}

export async function loadStreet({ low = false, time }) {
  const loader = new THREE.TextureLoader();
  const pic = async (name, color = true) => {
    const t = await loadAsset(loader, `assets/street/${name}`);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = low ? 2 : 6;
    return t;
  };
  const [cars, trees, carPic, bark, leaf, leafA] = await Promise.all([
    shapes('assets/street/cars.bin'),
    shapes('assets/street/trees.bin'),
    pic('cars.png'),
    pic('bark.jpg'),
    pic('leaf.jpg'),
    pic('leaf-a.jpg', false),
  ]);
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  bark.repeat.set(10, 10); // (the file keeps its numbers below one)
  return {
    cars: { kinds: cars.kinds, shapes: [cars.geo, ...cars.extra], material: carMaterial(low, carPic) },
    trees: {
      shapes: [trees.geo, ...trees.extra],
      bark: new THREE.MeshStandardMaterial({ map: bark, vertexColors: true, roughness: 0.92 }),
      leaf: leafMaterial(low, leaf, leafA, time),
    },
  };
}
