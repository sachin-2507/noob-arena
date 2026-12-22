// The robots of VEXX Industries: their joints (the game animates those), the bodies made in sculpt/ hung on them, and
// the one material they all wear: factory paint that chips at the edges, rusts and runs, stencils, warning stripes,
// lenses that burn.
import * as THREE from 'three';
import { wear } from './bodies.js';

export const ROBOTS = ['drone', 'trooper', 'brute', 'bomber', 'titan'];
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);

// ------------------------------------------------------------------------------------------- pictures
/** What the paint has been through. Red: where it chips first (spread evenly 0..1), green: grime, blue: rust, alpha: age. */
let wearTex;
function wearPicture(low) {
  if (wearTex) return wearTex;
  const S = low ? 256 : 512;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // soft lumps that tile, nx by ny of them
  const lumps = (nx, ny = nx) => {
    const g = Float32Array.from({ length: nx * ny }, rnd);
    const s = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const [u, v] = [(x / S) * nx, (y / S) * ny];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [s(u - i), s(v - j)];
      const at = (p, q) => g[(q % ny) * nx + (p % nx)];
      return (
        (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) +
        (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
      );
    };
  };
  const many = (n, k = 4) => {
    const L = Array.from({ length: k }, (_, i) => lumps(n << i));
    return (x, y) => L.reduce((v, f, i) => v + f(x, y) / (2 << i), 0) / (1 - 1 / (1 << k));
  };
  const [cloud, blob, rust, age] = [many(8, 5), many(16, 4), many(6, 5), many(4, 5)];
  const [run, run2, brush] = [lumps(96, 6), lumps(40, 3), lumps(220, 10)];
  const n = S * S;
  const raw = new Float32Array(n);
  const px = new Uint8Array(n * 4);
  const far = (v, k) => clamp((v - 0.5) * k + 0.5);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      raw[i] = cloud(x, y) * 0.6 + blob(x, y) * 0.4;
      px[i * 4 + 1] = 255 * far(cloud(x, y) * 0.68 + run(x, y) * 0.12 + run2(x, y) * 0.2, 2.1);
      px[i * 4 + 2] = 255 * far(rust(x, y), 2.3);
      px[i * 4 + 3] = 255 * far(age(x, y) * 0.86 + brush(x, y) * 0.14, 1.9);
    }
  // (so that a wear of 0.2 bares just a fifth of the surface)
  const bins = new Uint32Array(4096);
  const bin = (v) => Math.min(4095, Math.floor(v * 4096));
  for (let i = 0; i < n; i++) bins[bin(raw[i])]++;
  for (let i = 1; i < 4096; i++) bins[i] += bins[i - 1];
  for (let i = 0; i < n; i++) px[i * 4] = (bins[bin(raw[i])] / n) * 255;
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = low ? 1 : 4;
  t.needsUpdate = true;
  return (wearTex = t);
}

/** Stencils and labels: name to its place in one picture (the same places as in sculpt/kit.js). */
const SIGNS = {
  vx: [0, 0, 512, 128],
  vexx: [0, 128, 512, 128],
  n3: [512, 0, 128, 256],
  n7: [640, 0, 128, 256],
  n9: [768, 0, 128, 256],
  tri: [896, 0, 128, 128],
  bolt: [896, 128, 128, 128],
  text: [0, 256, 384, 128],
  arrow: [384, 256, 128, 128],
  gauge: [512, 256, 128, 128],
  crush: [640, 256, 384, 128],
  skull: [0, 384, 128, 128],
  bars: [128, 384, 256, 128],
  volt: [384, 384, 384, 128],
};
let signTex;
function signPicture(low) {
  if (signTex) return signTex;
  const c = document.createElement('canvas');
  [c.width, c.height] = [1024, 512];
  const g = c.getContext('2d');
  const box = (n, fn) => {
    const [x, y, w, h] = SIGNS[n];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    fn(w, h);
    g.restore();
  };
  const say = (t, w, h, size, color, font = '900') => {
    g.fillStyle = color;
    g.font = `${font} ${size}px "Arial Narrow", Impact, Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, w / 2, h / 2 + size * 0.04, w * 0.94);
  };
  const cuts = (w, h, n = 2) => {
    // the bridges a stencil leaves
    for (let i = 1; i <= n; i++) g.clearRect((w / (n + 1)) * i - 3, 0, 5, h);
  };
  box('vexx', (w, h) => {
    say('VEXX', w, h * 0.8, 92, '#1b1a19');
    say('INDUSTRIES', w, h * 1.72, 26, '#1b1a19');
    cuts(w, h, 3);
  });
  for (const [n, t] of [
    ['n3', '3'],
    ['n7', '7'],
    ['n9', '9'],
  ])
    box(n, (w, h) => {
      say(t, w, h, 230, '#efe9da');
      g.clearRect(0, h / 2 - 3, w, 6);
    });
  box('tri', (w, h) => {
    g.fillStyle = '#d99a16';
    g.strokeStyle = '#141313';
    g.lineWidth = 10;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(w / 2, 14);
    g.lineTo(w - 12, h - 16);
    g.lineTo(12, h - 16);
    g.closePath();
    g.fill();
    g.stroke();
    say('!', w, h * 1.2, 74, '#141313');
  });
  box('skull', (w, h) => {
    g.fillStyle = '#efe9da';
    g.beginPath();
    g.ellipse(w / 2, 52, 44, 42, 0, 0, 7);
    g.fill();
    g.fillRect(40, 76, 48, 34);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.ellipse(46, 56, 13, 15, 0.2, 0, 7);
    g.ellipse(82, 56, 13, 15, -0.2, 0, 7);
    g.fill();
    g.fillRect(60, 72, 8, 12);
    for (let i = 0; i < 4; i++) g.fillRect(47 + i * 11, 92, 3, 20);
    g.globalCompositeOperation = 'source-over';
  });
  box('volt', (w, h) => {
    g.fillStyle = '#b3291c';
    g.fillRect(4, 14, w - 8, h - 28);
    say('DANGER 40 000 V', w, h, 44, '#efe9da');
  });
  signTex = new THREE.CanvasTexture(c);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = low ? 2 : 8;
  return signTex;
}

// ------------------------------------------------------------------------------------------- the material
/** One robot's own: uniforms eye (how hard its lenses burn), hot (glowing metal), flash (just hit), char (burnt out). */
export function robotMaterial(engine, scale = 1) {
  const low = engine.quality === 'low';
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.envMapIntensity = 1.15;
  const U = {
    rbWear: { value: wearPicture(low) },
    rbSign: { value: signPicture(low) },
    rbEye: { value: new THREE.Color(1, 0.055, 0.02) },
    eye: { value: 9 },
    flash: { value: 0 },
    char: { value: 0 },
    rbScale: { value: scale }, // a metre of it, beside a robot the size of a person
    rbRim: { value: new THREE.Color('#8c9cb8') },
  };
  m.userData.uniforms = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aF, aS; varying vec4 vF, vS; varying vec2 vRu; varying vec3 vRp, vRn;`,
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vF = aF; vS = aS; vRu = uv; vRp = position; vRn = normal;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vF, vS; varying vec2 vRu; varying vec3 vRp, vRn;
uniform sampler2D rbWear, rbSign; uniform vec3 rbEye, rbRim; uniform float eye, flash, char, rbScale;
float rbBare, rbRust, rbH;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 w = pow( abs( normalize( vRn ) ), vec3( 6.0 ) ); w /= w.x + w.y + w.z;
  vec3 q = vRp * rbScale;
  vec4 g = texture2D( rbWear, q.zy ) * w.x + texture2D( rbWear, q.xz ) * w.y + texture2D( rbWear, q.xy ) * w.z;
  #ifndef RB_LOW
    vec3 q2 = q * 3.7 + 0.31;
    vec4 g2 = texture2D( rbWear, q2.zy ) * w.x + texture2D( rbWear, q2.xz ) * w.y + texture2D( rbWear, q2.xy ) * w.z;
    g = mix( g, g2, vec4( 0.38, 0.3, 0.35, 0.4 ) );
  #endif
  vec3 paint = diffuseColor.rgb;
  if ( vS.y > 0.01 ) { // warning stripes
    float k = vS.y * 20.0 * rbScale;
    float s = dot( vRp, vec3( 1.0 ) ) * k, a = fwidth( s );
    s = fract( s );
    float on = mix( smoothstep( 0.0, a, s ) - smoothstep( 0.5, 0.5 + a, s ), 0.5, clamp( a * 1.5 - 0.5, 0.0, 1.0 ) );
    paint = mix( vec3( 0.014 ), vec3( 0.62, 0.3, 0.016 ), on );
  }
  if ( vS.x > 0.5 ) { vec4 s = texture2D( rbSign, vRu ); paint = mix( paint, s.rgb, s.a * 0.92 ); }
  // paint fades, dirt gathers and runs
  paint *= 0.72 + g.a * 0.5;
  paint = mix( paint, vec3( 0.03, 0.026, 0.021 ), smoothstep( 0.42, 0.95, g.g ) * 0.62 );
  // the edges first: down to the steel, a brown rim round every chip
  float k = vF.z * min( 1.0, rbScale ), t = 1.0 - k; // (on the giant the chips are small for its size, and fewer)
  float on = step( 0.004, k );
  rbBare = on * smoothstep( t - 0.03, t + 0.03, g.r );
  float rim = on * smoothstep( t - 0.2, t - 0.02, g.r ) * ( 1.0 - rbBare );
  rbRust = clamp( rim * smoothstep( 0.35, 0.7, g.b ) + rbBare * smoothstep( 0.55, 0.78, g.b ) + vF.y * smoothstep( 0.66, 0.9, g.b ) * 0.7, 0.0, 1.0 );
  vec3 c = mix( paint, vec3( 0.4, 0.385, 0.37 ) * ( 0.65 + g.a * 0.6 ), rbBare );
  c = mix( c, mix( vec3( 0.085, 0.03, 0.013 ), vec3( 0.2, 0.076, 0.024 ), g.a ), rbRust );
  rbH = ( 1.0 - rbBare ) * 0.0011 + rbRust * g.r * 0.0014 + g.a * 0.0032;
  diffuseColor.rgb = mix( c, vec3( 0.013 ), char * ( 0.55 + 0.45 * g.r ) );
  rbBare = max( rbBare, vF.y );
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = mix( vF.x, 0.36, rbBare * ( 1.0 - vF.y ) );
  roughnessFactor = clamp( mix( roughnessFactor, 0.92, max( rbRust, char * 0.8 ) ), 0.05, 1.0 );`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = rbBare * ( 1.0 - rbRust ) * ( 1.0 - char );',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#ifndef RB_LOW
{
  float h = rbH / rbScale;
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float det = dot( sx, r1 );
  normal = normalize( abs( det ) * normal - sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ) );
}
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float lit = max( 0.0, vF.w * 2.0 - 1.02 );
  totalEmissiveRadiance += rbEye * eye * lit;
  float e = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
  totalEmissiveRadiance += rbRim * e * ( 0.05 + diffuseColor.rgb * 0.4 ) * ( 1.0 - char );
  totalEmissiveRadiance += vec3( 1.0, 0.72, 0.42 ) * flash * ( 0.05 + 0.7 * e );
}`,
      );
    if (low) sh.fragmentShader = '#define RB_LOW\n' + sh.fragmentShader;
  };
  m.customProgramCacheKey = () => (low ? 'robot-low' : 'robot');
  return m;
}

// ------------------------------------------------------------------------------------------- the joints
function joint(parent, x, y, z) {
  const j = new THREE.Object3D();
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}
const SIDES = [
  [-1, 'L'],
  [1, 'R'],
];
/** Joints that belong to nobody else: root, and body, which leans, bobs and falls over as a whole. */
const start = (y = 0) => {
  const root = new THREE.Group();
  return { root, body: joint(root, 0, y, 0) };
};

const JOINTS = {
  drone({ blur }) {
    const { root, body } = start();
    const eye = joint(body, 0, -0.05, -0.48);
    const gun = joint(body, 0, -0.22, -0.1);
    const j = { body, eye, gun };
    const rotors = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const blades = joint(body, Math.cos(a) * 0.62, 0.06, Math.sin(a) * 0.62);
      j['hub' + i] = blades;
      rotors.push({ blades });
    }
    // what is seen of blades that turn too fast to see
    const disc = new THREE.Mesh(blur.geometry, blur.material);
    body.add(disc);
    return { root, body, eye, gun, rotors, disc, muzzleY: -0.22, joints: j };
  },
  trooper() {
    const { root, body } = start();
    const J = {};
    J.hips = joint(body, 0, 1.12, 0);
    J.spine = joint(J.hips, 0, 0.1, 0);
    J.chest = joint(J.spine, 0, 0.24, 0);
    J.head = joint(J.chest, 0, 0.42, -0.02);
    for (const [s, k] of SIDES) {
      J['sh' + k] = joint(J.chest, s * 0.3, 0.27, 0);
      J['el' + k] = joint(J['sh' + k], 0, -0.3, 0);
      J['ha' + k] = joint(J['el' + k], 0, -0.3, 0);
      J['th' + k] = joint(J.hips, s * 0.13, -0.05, 0);
      J['kn' + k] = joint(J['th' + k], 0, -0.46, -0.06);
      J['an' + k] = joint(J['kn' + k], 0, -0.42, 0);
      J['ft' + k] = joint(J['an' + k], 0, 0, 0);
    }
    const rifle = joint(J.haR, 0, -0.04, 0);
    return { root, body, J, rifle, height: 2.1, joints: { ...J, rifle } };
  },
  brute() {
    const { root, body } = start();
    const J = {};
    J.hips = joint(body, 0, 1.35, 0);
    J.spine = joint(J.hips, 0, 0.2, 0);
    J.chest = joint(J.spine, 0, 0.35, -0.1);
    J.head = joint(J.chest, 0, 0.98, -0.42);
    const vent = joint(J.chest, 0, 0.62, 0.77);
    for (const [s, k] of SIDES) {
      J['sh' + k] = joint(J.chest, s * 0.85, 0.6, -0.05);
      J['el' + k] = joint(J['sh' + k], 0, -0.75, 0);
      J['ha' + k] = joint(J['el' + k], 0, -0.72, 0);
      J['th' + k] = joint(J.hips, s * 0.36, -0.1, 0);
      J['kn' + k] = joint(J['th' + k], 0, -0.62, 0);
      J['ft' + k] = joint(J['kn' + k], 0, -0.6, 0);
    }
    return { root, body, J, vent, height: 3.4, joints: { ...J, vent } };
  },
  bomber() {
    const { root, body } = start(0.45);
    const core = joint(body, 0, 0.22, 0);
    const j = { body, core };
    const legs = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      const hip = joint(body, Math.cos(a) * 0.26, -0.05, Math.sin(a) * 0.26);
      hip.rotation.y = -a;
      const up = (j['up' + i] = joint(hip, 0, 0, 0));
      const knee = (j['knee' + i] = joint(up, 0.36, 0, 0));
      legs.push({ up, knee, phase: i % 2 ? Math.PI : 0 });
    }
    return { root, body, core, legs, height: 0.7, joints: j };
  },
  titan({ core: fire }) {
    const { root, body } = start();
    const J = {};
    J.hips = joint(body, 0, 5.4, 0);
    J.torso = joint(J.hips, 0, 0.7, 0);
    J.chest = joint(J.torso, 0, 1.0, 0);
    J.head = joint(J.chest, 0, 2.9, -0.4);
    const eye = joint(J.head, 0, 0.4, -1.05);
    // the furnace behind the doors
    const core = new THREE.Mesh(fire.geometry, fire.material);
    core.position.set(0, 1.3, -0.72);
    core.scale.set(1, 1, 0.42);
    J.chest.add(core);
    const j = {};
    const plates = [];
    const pods = [];
    for (const [s, k] of SIDES) {
      plates.push({ p: (j['plate' + k] = joint(J.chest, s * 0.75, 1.3, -1.25)), s });
      pods.push((j['pod' + k] = joint(J.chest, s * 2.6, 2.7, 0.3)));
      J['sh' + k] = joint(J.chest, s * 2.5, 1.7, 0);
      J['el' + k] = joint(J['sh' + k], s * 0.2, -2.1, 0);
      J['th' + k] = joint(J.hips, s * 1.4, -0.3, 0);
      J['kn' + k] = joint(J['th' + k], 0, -2.6, -0.8);
      J['an' + k] = joint(J['kn' + k], 0, -2.0, 0.75);
      J['ft' + k] = joint(J['an' + k], 0, 0, 0);
    }
    J.claw = joint(J.elR, 0, -2.1, 0);
    return { root, body, J, eye, core, plates, pods, height: 11, joints: { ...J, ...j } };
  },
};
const SCALE = { drone: 1.2, trooper: 1, brute: 0.75, bomber: 1.6, titan: 0.62 };

/** A robot, ready to animate: root, body, the joints its kind has, and u, the uniforms of its own material. */
export function buildRobot(type, engine, parts) {
  if (!JOINTS[type]) return null;
  const { joints, ...rig } = JOINTS[type](parts);
  const mat = robotMaterial(engine, SCALE[type]);
  rig.mesh = wear(rig.root, joints, type, mat, true);
  rig.u = mat.userData.uniforms;
  return rig;
}
