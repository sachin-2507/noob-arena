// The sculpted bodies (heroes, creatures, robots): made beforehand in sculpt/, each a small file. This fetches and
// unpacks them, hangs them on the joints the game animates, and gives them their materials: painted armour, cloth,
// skin, hair, and lines of light that stay sharp however close the camera comes.
import * as THREE from 'three';
import { assetUrls } from './assets.js';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const BODIES = [
  'volt',
  'bulwark',
  'gravia',
  'morph',
  'beast',
  'raptor',
  'drone',
  'trooper',
  'brute',
  'bomber',
  'titan',
];

// ------------------------------------------------------------------------------------------- the files
/** Unpacks a deflate stream (for browsers that cannot do it themselves). */
function inflate(src, size) {
  const out = new Uint8Array(size);
  let [at, bits, have, o] = [0, 0, 0, 0];
  const take = (n) => {
    while (have < n) {
      bits |= src[at++] << have;
      have += 8;
    }
    const v = bits & ((1 << n) - 1);
    bits >>>= n;
    have -= n;
    return v;
  };
  const tree = (len) => {
    const count = new Uint16Array(16);
    const first = new Uint16Array(16);
    for (const l of len) count[l]++;
    count[0] = 0;
    for (let i = 1; i < 16; i++) first[i] = first[i - 1] + count[i - 1];
    const sym = new Uint16Array(len.length);
    const next = first.slice();
    len.forEach((l, i) => l && (sym[next[l]++] = i));
    return { count, sym };
  };
  const read = (t) => {
    let [code, first, index] = [0, 0, 0];
    for (let l = 1; l < 16; l++) {
      code |= take(1);
      const c = t.count[l];
      if (code - c < first) return t.sym[index + code - first];
      index += c;
      first = (first + c) << 1;
      code <<= 1;
    }
    throw new Error('bad shape file');
  };
  const LEN = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195,
    227, 258,
  ];
  const DIST = Array.from({ length: 30 }, (_, i) => (i < 4 ? i + 1 : 1 + ((2 + (i & 1)) << ((i >> 1) - 1))));
  const lx = (i) => (i < 8 || i === 28 ? 0 : (i >> 2) - 1);
  const dx = (i) => (i < 4 ? 0 : (i >> 1) - 1);
  for (let last = 0; !last;) {
    last = take(1);
    const kind = take(2);
    if (!kind) {
      have = bits = 0;
      const n = src[at] | (src[at + 1] << 8);
      out.set(src.subarray(at + 4, at + 4 + n), o);
      at += 4 + n;
      o += n;
      continue;
    }
    let [lit, dist] = [];
    if (kind === 1) {
      lit = tree(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
      dist = tree(new Array(30).fill(5));
    } else {
      const [a, b, c] = [take(5) + 257, take(5) + 1, take(4) + 4];
      const l = new Array(19).fill(0);
      for (let i = 0; i < c; i++)
        l[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = take(3);
      const t = tree(l);
      const all = [];
      while (all.length < a + b) {
        const s = read(t);
        if (s < 16) all.push(s);
        else {
          const v = s === 16 ? all[all.length - 1] : 0;
          for (let n = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7); n; n--) all.push(v);
        }
      }
      lit = tree(all.slice(0, a));
      dist = tree(all.slice(a));
    }
    for (let s = read(lit); s !== 256; s = read(lit)) {
      if (s < 256) out[o++] = s;
      else {
        const n = LEN[s - 257] + take(lx(s - 257));
        const d = read(dist);
        const back = DIST[d] + take(dx(d));
        for (let i = 0; i < n; i++, o++) out[o] = out[o - back];
      }
    }
  }
  return out;
}

/** What sculpt/ packed: a line of JSON, then numbers one kind after another, each as the step from the last. */
function unpack(buf) {
  const n = new DataView(buf.buffer, buf.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + n)));
  let at = 4 + n;
  const get = ([count, wide, bytes, signed]) => {
    const T = { 1: signed ? Int8Array : Uint8Array, 2: signed ? Int16Array : Uint16Array, 4: Uint32Array }[
      bytes
    ];
    const out = new T(count * wide);
    for (let c = 0; c < wide; c++) {
      let v = 0;
      for (let i = 0; i < count; i++) {
        let d = 0;
        for (let b = 0; b < bytes; b++) d |= buf[at + b * count + i] << (8 * b);
        out[i * wide + c] = v = (v + d) | 0;
      }
      at += count * bytes;
    }
    return out;
  };
  const shape = (m) => {
    const geo = new THREE.BufferGeometry();
    for (const [name, spec, norm] of m.attributes) {
      let a = get(spec);
      if (name === 'position') a = Float32Array.from(a, (v) => v * m.scale);
      geo.setAttribute(name, new THREE.BufferAttribute(a, spec[1], !!norm));
    }
    geo.setIndex(new THREE.BufferAttribute(get(m.index), 1));
    // (big enough for any pose, so nobody is dropped at the edge of the screen with an arm out)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(m.ball[0], m.ball[1], m.ball[2]), m.ball[3]);
    geo.userData.shared = true;
    return geo;
  };
  const geo = shape(head.skin);
  return {
    ...head,
    names: head.names,
    spec: head.spec,
    lean: head.lean || 0,
    geo,
    extra: (head.extra || []).map(shape),
  };
}

/** Fetches one of the files that sculpt/ made: {geo, extra: [geometry], and what its first line says}. */
export async function shapes(path) {
  let err;
  for (const url of [...assetUrls(path), ...assetUrls(path)])
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      const b = new Uint8Array(await r.arrayBuffer());
      const size = new DataView(b.buffer).getUint32(0, true);
      const body = b.subarray(4);
      if (window.DecompressionStream)
        try {
          const s = new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
          return unpack(new Uint8Array(await new Response(s).arrayBuffer()));
        } catch {
          // (an older browser that knows the name but not this kind)
        }
      return unpack(inflate(body, size));
    } catch (e) {
      err = e;
    }
  throw err;
}

const files = new Map(); // 'volt' or 'volt-low' -> {names, spec, lean, geo}
let small = false;
/** Fetches every body: the light ones for all, and the fine ones too where the machine can show them. Call before making any hero or robot. */
export async function loadBodies({ low = false, onProgress } = {}) {
  small = low;
  let done = 0;
  await Promise.all(
    BODIES.map(async (id) => {
      const fetchOne = async (key) =>
        files.has(key) || files.set(key, await shapes(`assets/bodies/${key}.bin`));
      await Promise.all([fetchOne(`${id}-low`), low || fetchOne(id)]);
      onProgress && onProgress(++done / BODIES.length);
    }),
  );
}
export const bodyOf = (id) => {
  const b = files.get(id + (small ? '-low' : '')) || files.get(id) || files.get(id + '-low');
  if (!b) throw new Error(`the body of ${id} is not loaded`);
  return b;
};

// ------------------------------------------------------------------------------------------- near and far
const worn = new Set(); // weak links to every body in use that has a light shape too
/** Before a picture, with its camera: those near it wear the fine shape. 'far': all wear the light one, 'back': as before. */
export function dress(camera) {
  for (const ref of worn) {
    const m = ref.deref();
    if (!m) {
      worn.delete(ref);
      continue;
    }
    const L = m.userData.shapes;
    if (camera === 'fine') {
      L.near = true;
      m.geometry = L.fine;
      continue;
    }
    if (camera === 'far' || camera === 'back') {
      m.geometry = camera === 'far' || !L.near ? L.far : L.fine;
      continue;
    }
    // (how large it stands in the picture decides; a little slack, so nobody flips back and forth at the border)
    const e = m.matrixWorld.elements;
    const d = Math.hypot(e[12] - camera.position.x, e[13] + 1 - camera.position.y, e[14] - camera.position.z);
    const at = (L.size * 5) / Math.tan((camera.fov * Math.PI) / 360);
    L.near = d < at * (L.near ? 1.08 : 1);
    m.geometry = L.near ? L.fine : L.far;
  }
}

// ------------------------------------------------------------------------------------------- on the joints
/**
 * A body on the joints that carry it. joints: {name: Object3D}, as in the file. lean: how far the arms were held out when
 * it was sculpted. The geometry belongs to the file: never dispose it with one hero. asBuilt: the joints stand right now
 * as they did when it was made (robots, whose joints are turned as well as moved).
 */
export function wear(root, joints, id, material, asBuilt) {
  const B = bodyOf(id);
  const bones = [];
  const back = [];
  const turn = new THREE.Matrix4();
  const home = new THREE.Matrix4();
  if (asBuilt) {
    root.updateMatrixWorld(true);
    home.copy(root.matrixWorld);
  }
  for (const n of B.names) {
    if (!joints[n]) throw new Error(`${id} has no joint ${n}`);
    bones.push(joints[n]);
    const m = new THREE.Matrix4();
    if (asBuilt) {
      back.push(m.copy(joints[n].matrixWorld).invert().multiply(home));
      continue;
    }
    if (B.lean && /^(up|fo|ha)[LR]$/.test(n))
      m.multiply(turn.makeRotationZ(n.endsWith('R') ? B.lean : -B.lean));
    m.setPosition(...B.spec[n].p);
    back.push(m.invert());
  }
  const mesh = new THREE.SkinnedMesh(B.geo, material);
  mesh.bind(new THREE.Skeleton(bones, back), new THREE.Matrix4());
  mesh.boundingSphere = B.geo.boundingSphere.clone();
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.renderOrder = -2; // (who stands in front is drawn first: what they cover is then not worked out)
  const far = files.get(`${id}-low`);
  if (far && far.geo !== B.geo) {
    mesh.userData.shapes = {
      fine: B.geo,
      far: far.geo,
      size: Math.max(0.8, B.geo.boundingSphere.radius),
      near: true,
    };
    worn.add(new WeakRef(mesh));
  }
  root.add(mesh);
  return mesh;
}

// ------------------------------------------------------------------------------------------- what they are made of
/* A pattern is one picture that tiles: bumps (red, green), height (blue), each cell's own shade (alpha). */
const patterns = new Map();
function pattern(name, S, aniso) {
  const key = name + S;
  if (patterns.has(key)) return patterns.get(key);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const h = new Float32Array(S * S);
  const id = new Float32Array(S * S).fill(0.5);
  // soft lumps that tile
  const lumps = (n) => {
    const g = Array.from({ length: n * n }, rnd);
    return (x, y) => {
      const [u, v] = [(x / S) * n, (y / S) * n];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const s = (t) => t * t * (3 - 2 * t);
      const [a, b] = [s(u - i), s(v - j)];
      const at = (p, q) => g[(q % n) * n + (p % n)];
      return (
        (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) +
        (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
      );
    };
  };
  let bump = 3;
  if (name === 'mesh') {
    // stretch cloth: small hexagons, each a little cushion
    bump = 2.6;
    const n = 14; // hexagons across
    const m = 16; // rows, near enough to regular
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        let [a, b] = [9, 9];
        let who = 0;
        const [u, v] = [(x / S) * n, (y / S) * m];
        const j0 = Math.floor(v);
        for (let j = j0 - 1; j <= j0 + 2; j++) {
          const off = j & 1 ? 0.5 : 0;
          const i0 = Math.round(u - off);
          for (let i = i0 - 1; i <= i0 + 1; i++) {
            const d = Math.hypot(i + off - u, (j - v) * 0.866);
            if (d < a) {
              b = a;
              a = d;
              who = (((i + n) % n) * 7 + ((j + m) % m) * 13) % 17;
            } else if (d < b) b = d;
          }
        }
        const e = clamp((b - a) / 0.34);
        h[y * S + x] = e * (2 - e);
        id[y * S + x] = who / 16;
      }
  } else if (name === 'scales') {
    // a pangolin's: broad shields in rows, each lying on the next, ribbed along
    bump = 7;
    const n = 6;
    const m = 8;
    const rough = lumps(48);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const [u, v] = [(x / S) * n, (y / S) * m];
        // the lowest row whose shield reaches here lies on top
        let best = 0;
        let who = 0;
        for (let k = 1; k >= -1; k--) {
          const j = Math.floor(v) + k;
          const c = u - (j & 1 ? 0.5 : 0);
          const i = Math.floor(c);
          const q = (c - i - 0.5) * 2;
          const tip = j + 1.35 - 0.75 * q * q; // where this shield ends
          const t = tip - v;
          if (t < 0 || t > 1.7) continue;
          const z =
            clamp(1 - t * 0.42) * (0.82 + 0.18 * (1 - q * q)) - 0.02 * Math.cos(q * 15) * clamp(t * 3);
          if (z > best) {
            best = z;
            who = ((((i % n) + n) % n) * 5 + (((j % m) + m) % m) * 11) % 13;
          }
        }
        h[y * S + x] = best + 0.05 * rough(x, y);
        id[y * S + x] = who / 12;
      }
  } else {
    // painted metal: the faintest orange peel, fine scratches
    bump = 1.5;
    const [a, b, c] = [lumps(64), lumps(24), lumps(6)];
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        h[y * S + x] = 0.55 + 0.1 * a(x, y) + 0.08 * b(x, y);
        id[y * S + x] = c(x, y) * 0.6 + b(x, y) * 0.4;
      }
    for (let i = 0; i < 260; i++) {
      let [x, y] = [rnd() * S, rnd() * S];
      const t = rnd() * 6.283;
      const deep = 0.05 + rnd() * 0.16;
      const L = S * (0.02 + rnd() * rnd() * 0.22);
      for (let k = 0; k < L; k++) {
        const p = ((Math.floor(y) + S * 4) % S) * S + ((Math.floor(x) + S * 4) % S);
        h[p] -= deep * (1 - k / L);
        x += Math.cos(t);
        y += Math.sin(t);
      }
    }
  }
  const px = new Uint8Array(S * S * 4);
  const m = S - 1;
  const k = bump * (S / 512);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (h[y * S + ((x - 1) & m)] - h[y * S + ((x + 1) & m)]) * k;
      const dy = (h[((y - 1) & m) * S + x] - h[((y + 1) & m) * S + x]) * k;
      const l = 1 / Math.hypot(dx, dy, 1);
      const i = (y * S + x) * 4;
      px[i] = (dx * l * 0.5 + 0.5) * 255;
      px[i + 1] = (dy * l * 0.5 + 0.5) * 255;
      px[i + 2] = clamp(h[y * S + x]) * 255;
      px[i + 3] = clamp(id[y * S + x]) * 255;
    }
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  patterns.set(key, t);
  return t;
}

/** o: panel (the suit's second colour), glow, armour ('paint' or 'scales'), tile (metres one picture of it covers). */
export function bodyMaterial(engine, o) {
  const low = engine.quality === 'low';
  const Mat = low ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const m = new Mat({ vertexColors: true, roughness: 1, metalness: 1 });
  m.emissive = new THREE.Color(o.glow || '#000000');
  m.emissiveIntensity = o.power ?? 2.6;
  if (!low) {
    m.clearcoat = 1;
    m.clearcoatRoughness = 0.12;
  }
  m.envMapIntensity = o.env ?? 1.15;
  const S = low ? 256 : 512;
  const U = {
    bdPanel: { value: new THREE.Color(o.panel || '#14171c') },
    bdCloth: { value: pattern('mesh', S, low ? 2 : 6) },
    bdHard: { value: pattern(o.armour || 'paint', S, low ? 2 : 6) },
    bdTile: { value: new THREE.Vector2(1 / 0.085, 1 / (o.tile || 0.3)) },
    bdBump: { value: new THREE.Vector2(0.55, o.bump ?? 0.5) },
    bdCoat: { value: o.coat ?? 1 },
    bdRim: { value: new THREE.Color(o.rim || '#7f93b5') },
  };
  m.userData.uniforms = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aF, aS; varying vec4 vF, vS; varying vec3 vBp, vBn, vBa, vBb, vBc;`,
      )
      .replace(
        '#include <skinnormal_vertex>',
        `#include <skinnormal_vertex>
  vF = aF; vS = aS; vBp = position; vBn = normal;
  { mat3 bdM = normalMatrix;
  #ifdef USE_SKINNING
    bdM = bdM * mat3( skinMatrix );
  #endif
  vBa = bdM[0]; vBb = bdM[1]; vBc = bdM[2]; }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vF, vS; varying vec3 vBp, vBn, vBa, vBb, vBc;
uniform sampler2D bdCloth, bdHard; uniform vec3 bdPanel, bdRim; uniform vec2 bdTile, bdBump; uniform float bdCoat;
float bdPaint;
// distances to lines and edges, in metres
float bdOn( float v ) { float d = ( v - 0.5 ) * 0.04; float w = max( fwidth( d ) * 0.7, 0.0002 ); return smoothstep( - w, w, d ); }
float bdLine( float v, float h ) { float d = abs( ( v - 0.5 ) * 0.04 ); float w = max( fwidth( d ), 0.0002 ); return ( 1.0 - smoothstep( h, h + w, d ) ) * min( 1.0, 2.0 * h / w ); }
vec3 bdG; vec2 bdH;
void bdLook( sampler2D t, float tile, float k ) {
  vec3 w = pow( abs( normalize( vBn ) ), vec3( 6.0 ) ); w /= w.x + w.y + w.z;
  vec3 p = vBp * tile;
  vec4 a = texture2D( t, vec2( p.z, - p.y ) ), b = texture2D( t, p.xz ), c = texture2D( t, vec2( p.x, - p.y ) );
  bdG = k * ( vec3( 0.0, 1.0 - a.y * 2.0, a.x * 2.0 - 1.0 ) * w.x + vec3( b.x * 2.0 - 1.0, 0.0, b.y * 2.0 - 1.0 ) * w.y + vec3( c.x * 2.0 - 1.0, 1.0 - c.y * 2.0, 0.0 ) * w.z );
  bdH = a.zw * w.x + b.zw * w.y + c.zw * w.z;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  int bdKind = int( vS.z * 8.0 + 0.5 ); // cloth, paint, skin, hair, eye, feather, horn
  float bdSeam = bdLine( vS.y, 0.0011 );
  bdPaint = 0.0; bdG = vec3( 0.0 ); bdH = vec2( 0.6, 0.5 );
  float bdStrand = 0.5;
  if ( bdKind == 5 ) bdSeam = 0.0;
  if ( bdKind < 2 ) {
    diffuseColor.rgb = mix( diffuseColor.rgb, bdPanel * vS.w, bdOn( vS.x ) );
    if ( bdKind == 0 ) {
      bdLook( bdCloth, bdTile.x, bdBump.x );
      diffuseColor.rgb *= 0.62 + 0.5 * bdH.x;
    } else {
      bdLook( bdHard, bdTile.y, bdBump.y );
      bdPaint = bdCoat;
      diffuseColor.rgb *= 0.8 + 0.4 * bdH.y;
    }
    diffuseColor.rgb *= 1.0 - 0.8 * bdSeam;
    bdPaint *= 1.0 - bdSeam;
  } else if ( bdKind == 3 ) {
    // strands: back over the top of the head, down the sides and the fall of it
    vec2 q = abs( vBn.x ) > 0.6 ? vec2( vBp.z, vBp.y ) : vec2( vBp.x, vBp.y + vBp.z );
    q.x += 0.004 * sin( q.y * 34.0 );
    float s = texture2D( bdHard, vec2( q.x * 21.0, q.y * 0.9 ) ).w * 0.5 + texture2D( bdHard, vec2( q.x * 57.0 + 0.3, q.y * 1.7 ) ).w * 0.5;
    bdStrand = clamp( ( s - 0.5 ) * 2.4 + 0.5, 0.0, 1.0 );
    diffuseColor.rgb *= 0.55 + 0.75 * bdStrand;
  } else if ( bdKind == 5 ) {
    // a feather: a pale shaft, barbs running out and on from it, here and there a split
    float a = abs( vS.y * 2.0 - 1.0 ), l = vS.x;
    float t = l * 5.0 - a * 0.16;
    float s = texture2D( bdHard, vec2( t * 1.7, 0.37 ) ).w * 0.5 + texture2D( bdHard, vec2( t * 6.1, 0.71 ) ).w * 0.5;
    bdStrand = clamp( ( s - 0.5 ) * 2.6 + 0.5, 0.0, 1.0 );
    float w = max( fwidth( a ), 0.02 );
    diffuseColor.rgb *= 0.6 + 0.7 * bdStrand;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.18, 0.12 ), ( 1.0 - smoothstep( 0.05, 0.05 + w, a ) ) * 0.7 * min( 1.0, 0.09 / w ) );
  } else if ( bdKind == 6 ) {
    // horn: darker at the root, fine lines along it
    float s = texture2D( bdHard, vBp.xy * 7.0 ).w * 0.6 + texture2D( bdHard, vec2( vBp.z, vBp.y ) * 19.0 ).w * 0.4;
    diffuseColor.rgb *= vec3( 0.55, 0.5, 0.42 ) + s * vec3( 0.75, 0.8, 0.85 );
  } else if ( bdKind == 2 ) {
    float s = texture2D( bdHard, vBp.xy * 9.0 ).w;
    diffuseColor.rgb *= vec3( 1.0 ) + ( s - 0.5 ) * vec3( 0.1, 0.16, 0.16 );
  }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float roughnessFactor = vF.x;
  if ( bdKind == 1 ) roughnessFactor = clamp( roughnessFactor + ( bdH.y - 0.5 ) * 0.28, 0.04, 1.0 );
  if ( bdKind == 3 ) roughnessFactor = mix( 0.62, 0.38, bdStrand );
  if ( bdKind == 5 ) roughnessFactor = mix( 0.75, 0.48, bdStrand );
  roughnessFactor = mix( roughnessFactor, 0.8, bdSeam );`,
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vF.w * ( 1.0 - bdSeam );')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
  if ( bdKind < 2 ) normal = normalize( mat3( vBa, vBb, vBc ) * normalize( normalize( vBn ) + bdG ) ) * faceDirection;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  { float d = ( vF.z - 0.5 ) * 0.04;
    float run = smoothstep( -0.0165, -0.0135, d );
    totalEmissiveRadiance *= max( bdOn( vF.z ), run * bdLine( vF.y, 0.0021 ) );
    // (what light there is at the edge of things, so that nobody drowns in the night)
    float e = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
    totalEmissiveRadiance += bdRim * e * ( 0.06 + diffuseColor.rgb * 0.5 ) * vS.w;
  }`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoat *= bdKind == 4 ? 1.0 : bdKind == 6 ? 0.5 : bdPaint;
  #endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  if ( bdKind == 2 ) {
    // skin lets light through: the edge of a shadow on it is soft and red
    float nl = dot( normal, directionalLights[ 0 ].direction );
    float wr = max( 0.0, ( nl + 0.4 ) / 1.4 ) - max( 0.0, nl );
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 1.0, 0.5, 0.36 ) * directionalLights[ 0 ].color * wr * 0.2 * RECIPROCAL_PI;
  }
  #endif`,
      );
  };
  m.customProgramCacheKey = () => 'body';
  return m;
}
