// The people round a circuit and the flags above them.
/* global REAL */

const V3 = THREE.Vector3;
const PI = Math.PI;
const UP = new V3(0, 1, 0);

/* ================================ people ================================ */
const SHIRTS = [
  '#8e2f30',
  '#d4d1ca',
  '#2b3850',
  '#a87f45',
  '#3f5e52',
  '#34373c',
  '#64384a',
  '#5f7688',
  '#bdb498',
  '#7f8286',
  '#23262b',
  '#c6c4bd',
  '#4a4038',
  '#a33b33',
];
const SKINS = ['#e0ac86', '#c68a62', '#9a6642', '#6b4530', '#f0c4a0', '#7f5438'];
let folk = null;
/** People by the dozen, sitting or standing, some of them waving: one draw call. spots: [x, y, z, turn]. */
export function crowd(spots, { stand, seed = 1, low }) {
  // people strung out along a whole track go by squares of ground, so only those near by are drawn
  const cells = new Map();
  for (const p of spots) {
    const k = `${Math.floor(p[0] / 170)}|${Math.floor(p[2] / 170)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(p);
  }
  const all = new THREE.Group();
  let i = 0;
  for (const l of cells.values()) all.add(people(l, { stand, seed: seed * 7 + i++, low }));
  return all;
}
function people(spots, { stand, seed, low }) {
  // far: a body, a head and arms of a few faces each, for a stand seen from down the road
  const make = (up, far) => {
    const tiny = far === 2; // (across the track: a body, a head and two arms that wave)
    const parts = [];
    const P = (g, part) => {
      const n = g.attributes.position.count;
      g = g.index ? g.toNonIndexed() : g;
      g.setAttribute(
        'aPart',
        new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1),
      );
      parts.push(g);
      void n;
    };
    const s = far ? 4 : low ? 5 : 8;
    const hip = up ? 0.88 : 0.12;
    P(
      new THREE.CylinderGeometry(0.2, 0.15, 0.56, s, 1, tiny).scale(1, 1, 0.62).translate(0, hip + 0.3, 0),
      0,
    );
    if (!far)
      P(
        new THREE.SphereGeometry(0.2, s, 4, 0, 7, 0, PI / 2).scale(1, 0.45, 0.62).translate(0, hip + 0.58, 0),
        0,
      );
    if (!far) P(new THREE.CylinderGeometry(0.055, 0.06, 0.12, 5, 1, true).translate(0, hip + 0.68, 0), 1);
    if (tiny) P(new THREE.OctahedronGeometry(0.125).scale(0.92, 1.25, 1).translate(0, hip + 0.82, 0.01), 1);
    else
      P(
        new THREE.SphereGeometry(0.105, s, far ? 3 : 6).scale(0.92, 1.18, 1).translate(0, hip + 0.82, 0.01),
        1,
      );
    P(
      (tiny
        ? new THREE.ConeGeometry(0.13, 0.13, 4, 1, true).translate(0, 0.05, 0)
        : new THREE.SphereGeometry(0.115, s, far ? 2 : 5, 0, 7, 0, PI * 0.52)
      )
        .scale(0.96, 1.15, 1.04)
        .rotateX(-0.35)
        .translate(0, hip + 0.835, -0.012),
      3,
    );
    const limb = (r, a, c, part) => {
      const A = new V3(...a);
      const d = new V3(...c).sub(A);
      const l = d.length();
      const g = new THREE.CylinderGeometry(r * 0.8, r, l, far ? 3 : 5, 1, true).applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()),
      );
      P(g.translate(...A.addScaledVector(d, l / 2).toArray()), part);
    };
    for (const f of [-1, 1]) {
      if (up) limb(0.085, [f * 0.09, 0, 0], [f * 0.09, hip + 0.05, 0], 2);
      else {
        if (!tiny) limb(0.08, [f * 0.1, 0.09, 0], [f * 0.12, 0.1, 0.44], 2);
        else if (f > 0) limb(0.15, [0, 0.09, 0], [0, 0.1, 0.44], 2);
        if (!far) limb(0.065, [f * 0.12, 0.1, 0.44], [f * 0.12, -0.36, 0.4], 2);
      }
      // the arms: part 4 and 5 lift when their owner cheers
      limb(0.05, [f * 0.22, hip + 0.55, 0], [f * 0.27, hip + 0.28, 0.06], f < 0 ? 4 : 5);
      if (!far) limb(0.042, [f * 0.27, hip + 0.28, 0.06], [f * 0.18, hip + 0.16, 0.26], f < 0 ? 6 : 7);
    }
    let n = 0;
    for (const g of parts) n += g.attributes.position.count;
    const out = new THREE.BufferGeometry();
    for (const [k, w] of [
      ['position', 3],
      ['normal', 3],
      ['aPart', 1],
    ]) {
      const a = new Float32Array(n * w);
      let o = 0;
      for (const g of parts) {
        a.set(g.attributes[k].array, o * w);
        o += g.attributes.position.count;
      }
      out.setAttribute(k, new THREE.BufferAttribute(a, w));
    }
    for (const g of parts) g.dispose();
    return out;
  };
  if (!folk) {
    folk = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    folk.onBeforeCompile = (sh) => {
      sh.uniforms.rlTime = REAL.U.time;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aPart; attribute vec3 aShirt, aSkin; attribute vec2 aWho; varying vec3 vWear;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
// (darker towards the seat, where bodies shade each other)
vWear = aPart < 0.5 ? aShirt * mix( 0.55, 1.0, smoothstep( SHOULDER - 0.5, SHOULDER - 0.1, position.y ) ) * ( aWho.y > 0.72 && fract( position.y * 9.0 ) > 0.55 ? 0.45 : 1.0 ) : aPart < 1.5 ? aSkin : aPart < 2.5 ? mix( vec3( 0.02, 0.025, 0.045 ), vec3( 0.12, 0.1, 0.08 ), aWho.y ) : aPart < 3.5 ? mix( vec3( 0.012, 0.009, 0.007 ), vec3( 0.2, 0.12, 0.05 ), aWho.y * aWho.y ) : aPart < 5.5 ? aShirt : aSkin;
{
  // now and then someone gets up on their toes and waves
  float on = smoothstep( 0.25, 0.75, sin( rlTime * 0.6 + aWho.x * 40.0 ) ) * step( 0.45, fract( aWho.x * 7.3 ) );
  transformed.y += on * 0.05 * abs( sin( rlTime * 7.0 + aWho.x * 30.0 ) );
  if ( aPart > 3.5 ) {
    float s = mod( aPart, 2.0 ) < 0.5 ? -1.0 : 1.0; vec3 j = vec3( 0.22 * s, 0.0, 0.0 ); j.y = SHOULDER;
    float a = on * ( 2.5 + 0.35 * sin( rlTime * 9.0 + aWho.x * 20.0 + s ) );
    vec3 q = transformed - j; float c = cos( - a ), d = sin( - a );
    transformed = j + vec3( q.x, c * q.y - d * q.z, d * q.y + c * q.z );
  }
}`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWear;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vWear;');
    };
    folk.customProgramCacheKey = () => 'folk';
    REAL.patch(folk, {});
  }
  const mat = folk;
  const geo = make(stand);
  const lite = make(stand, true);
  const tiny = make(stand, 2);
  // (the height of the shoulder goes along as a colourless constant)
  const m = mat.clone();
  m.onBeforeCompile = (sh, r) => {
    mat.onBeforeCompile(sh, r);
    sh.vertexShader = sh.vertexShader.replaceAll('SHOULDER', stand ? '1.43' : '0.67');
  };
  m.customProgramCacheKey = () => `${mat.customProgramCacheKey()}${stand}`;
  m.userData = { real: true, look: mat.userData.look };
  const im = new THREE.InstancedMesh(geo, m, spots.length);
  const rnd = REAL.rng(seed * 13 + 1);
  const sh = new Float32Array(spots.length * 3);
  const sk = new Float32Array(spots.length * 3);
  const who = new Float32Array(spots.length * 2);
  const q = new THREE.Quaternion();
  const mt = new THREE.Matrix4();
  spots.forEach(([x, y, z, ry], i) => {
    const s = 0.93 + rnd() * 0.14;
    mt.compose(new V3(x, y, z), q.setFromAxisAngle(UP, ry + (rnd() - 0.5) * 0.5), new V3(s, s, s));
    im.setMatrixAt(i, mt);
    REAL.C(SHIRTS[Math.floor(rnd() * SHIRTS.length)]).toArray(sh, i * 3);
    REAL.C(SKINS[Math.floor(rnd() * SKINS.length)]).toArray(sk, i * 3);
    who.set([rnd(), rnd()], i * 2);
  });
  const own = { aShirt: [sh, 3], aSkin: [sk, 3], aWho: [who, 2] };
  for (const k in own) {
    const a = new THREE.InstancedBufferAttribute(...own[k]);
    geo.setAttribute(k, a);
    lite.setAttribute(k, a);
    tiny.setAttribute(k, a);
  }
  // one sphere round all of them, so the whole crowd is skipped when out of view
  const box = new THREE.Box3();
  for (const p of spots) box.expandByPoint(new V3(p[0], p[1], p[2]));
  geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  geo.boundingSphere.radius += 2;
  lite.boundingSphere = tiny.boundingSphere = geo.boundingSphere;
  im.frustumCulled = true; // (three.js leaves that off for instances)
  /** Called now and then: which of the two to draw from here, if any. */
  im.userData.lod = (eye, lens = 1) => {
    const d = (eye.distanceTo(geo.boundingSphere.center) - geo.boundingSphere.radius) * lens;
    im.visible = d < 520;
    im.geometry = d < (low ? 14 : 34) ? geo : d < (low ? 50 : 85) ? lite : tiny;
  };
  im.userData.also = [lite, tiny];
  im.receiveShadow = true;
  im.userData.live = true;
  im.name = 'crowd';
  return im;
}

/* ================================ flags ================================ */
/** Four cloths side by side: the arena's name, a chequered one, a star, a plain one. White: each flag brings its colour. */
const flagSheet = () =>
  REAL.canvas(1024, 160, (g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#16181c';
    g.fillRect(0, 0, 256, 22);
    g.fillRect(0, h - 22, 256, 22);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'italic 900 52px "Exo 2", system-ui, sans-serif';
    g.fillText('KNEE DOWN', 128, h / 2 + 3, 236);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(256 + x * 32, y * 32, 32, 32);
    g.save();
    g.translate(640, h / 2);
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * PI * 2 - PI / 2;
      g.lineTo(Math.cos(a) * (k % 2 ? 24 : 58), Math.sin(a) * (k % 2 ? 24 : 58));
    }
    g.fill();
    g.restore();
    // the weave, and the hem where it is tied
    g.fillStyle = 'rgba(0,0,0,.06)';
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(k * 256 + 2, 0, 5, h);
    }
  });
const FLAGS = ['#c22a2a', '#e8e6e0', '#27457c', '#e0a42c', '#2b7d5c', '#e8e6e0', '#22252b'];
export function flags(ctx) {
  const { flagList, group } = ctx;
  const time = { value: 0 };
  if (!flagList.length) return time;
  const cloth = new THREE.PlaneGeometry(2.4, 1.45, 12, 3).translate(1.2, -0.72, 0);
  const fm = new THREE.MeshStandardMaterial({ map: flagSheet(), roughness: 0.85, side: THREE.DoubleSide });
  fm.onBeforeCompile = (sh) => {
    sh.uniforms.uT = time;
    sh.vertexShader = `uniform float uT;\n${sh.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `float fph = instanceMatrix[ 3 ].x * 0.37 + instanceMatrix[ 3 ].z * 0.23, fk = position.x / 2.4;
float fa = uT * 7.0 + fph - position.x * 2.4 + position.y * 0.5;
vec3 objectNormal = normalize( vec3( ( cos( fa ) * 0.67 ) * fk - sin( fa ) * 0.12, 0.0, 1.0 ) );`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{ float w = instanceMatrix[ 0 ].x * instanceMatrix[ 0 ].x + instanceMatrix[ 0 ].z * instanceMatrix[ 0 ].z; float q = w < 0.3 ? 3.0 : floor( fract( instanceMatrix[ 3 ].x * 1.37 + instanceMatrix[ 3 ].z * 2.11 ) * 3.0 ); vUv = vec2( ( uv.x * 0.98 + 0.01 + q ) / 4.0, uv.y ); }
transformed.z += sin( fa ) * 0.28 * fk;
transformed.y += sin( uT * 4.3 + fph - position.x * 1.7 ) * 0.08 * fk - fk * fk * 0.16;`,
      )}`;
  };
  fm.customProgramCacheKey = () => 'flag';
  REAL.patch(fm, {});
  const list = flagList;
  const flag = new THREE.InstancedMesh(cloth, fm, list.length);
  const pole = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.045, 0.06, 1, 7).translate(0, 0.5, 0),
    REAL.mat('steel', { rough: 0.35 }),
    list.length,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(UP, ctx.wind);
  const col = new THREE.Color();
  list.forEach(([x, y, z, h, c], k) => {
    const s = h < 1.5 ? 0.42 : h < 4 ? 0.8 : 0.9;
    flag.setMatrixAt(k, m.compose(new V3(x, y, z), q, new V3(s, s, s)));
    flag.setColorAt(k, col.copy(REAL.C(c === 'y' ? '#f0c020' : c === 'g' ? '#1f9a48' : FLAGS[c % 7])));
    pole.setMatrixAt(k, m.compose(new V3(x, y - h, z), new THREE.Quaternion(), new V3(1, h + 0.1, 1)));
  });
  for (const o of [flag, pole]) {
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    group.add(o);
  }
  flag.userData.live = true;
  flag.name = 'flags';
  return time;
}
