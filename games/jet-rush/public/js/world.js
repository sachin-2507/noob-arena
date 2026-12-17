// The 3D world of one track: sky, light, ground, road, tunnels, bridges, water, scenery, start
// gantry, trackside life, boost pads and coins. Built from the track's path (see track.js) and its
// theme (data.js), with a per-track look (LOOK below) for the time of day and the distant scenery.
//
// Phones matter: static geometry that shares a material is merged into one mesh, scenery is
// instanced in patches of ground (so whole patches are frustum-culled, in the shadow pass too), far
// scenery uses cheaper models and casts no shadows, and setQuality() scales shadows, prop density and
// far detail at any time without rebuilding.
import { HW, HOVER } from './data.js';
import { mulberry } from './logic.js';
import { mergeGeos, tint, shareGeo, shape, disposeTree } from './geo.js';
import * as TX from './tex.js';

const V3 = THREE.Vector3;
const col = (h) => new THREE.Color(h);
const WALL_O = HW + 6.2; // lateral position of the barrier walls (m)
// Tunnel cross-section (lateral m, height m), left to right.
const ARCH = [
  [-17.6, 0],
  [-17.6, 5],
  [-16.6, 7.8],
  [-14.2, 10.1],
  [-10.4, 11.8],
  [-5.4, 12.8],
  [0, 13.1],
  [5.4, 12.8],
  [10.4, 11.8],
  [14.2, 10.1],
  [16.6, 7.8],
  [17.6, 5],
  [17.6, 0],
];
const SP = 12; // tunnel ceiling lights: one pair every SP metres
const LIGHT_LAT = 7.5; // and this far either side of the middle
const hashStr = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/*
 * Per-track look. Anything here overrides the theme in data.js for the world (sky, sun, fill, fog);
 * the rest is only used here: skyMid (the band between horizon and zenith), glow (sun or moon halo),
 * kerb colour, ground (macro tint A, tint B, scale), clouds ([lit top, shaded belly, count]),
 * ridges (rings of distant scenery), tunnel light colour.
 */
const LOOK = {
  // golden hour: low warm sun, long shadows, violet hills
  valley: {
    skyTop: '#3a64a6',
    skyMid: '#8eaad0',
    skyHor: '#f2c49a',
    glow: '#ff9c52',
    sunColor: '#ffd3a1',
    sun: 2.7,
    hemi: ['#cddfff', '#5f5438', 1.05],
    kerb: '#c8302c',
    ground: ['#ffffff', '#d4c482', 0.0055],
    clouds: ['#fff1e2', '#c79aa0', 22],
    tunnelLight: '#eaf3ff',
    ridges: [
      { kind: 'peaks', r: 340, depth: 240, h: [45, 150], col: '#4f6a45', top: '#6f7d6a', seed: 1 },
      {
        kind: 'peaks',
        r: 720,
        depth: 320,
        h: [170, 420],
        col: '#4d5372',
        top: '#6b6c8c',
        snow: 0.74,
        seed: 2,
      },
    ],
  },
  // night: moonlight, a purple glow of city light on the horizon
  city: {
    skyTop: '#040817',
    skyMid: '#111637',
    skyHor: '#33285a',
    glow: '#8fa6ff',
    kerb: '#2a63d8',
    ground: ['#ffffff', '#b9bccb', 0.008],
    tunnelLight: '#ffc98a',
    ridges: [{ kind: 'peaks', r: 1050, depth: 300, h: [70, 200], col: '#151431', top: '#1d1b3c', seed: 5 }],
  },
  // crisp clear morning, blue snow shadows
  snow: {
    skyTop: '#4a7fc4',
    skyMid: '#a3c0e6',
    skyHor: '#e6eef8',
    glow: '#fff1da',
    sunColor: '#fff4e6',
    hemi: ['#dde9ff', '#8494b0', 1.15],
    kerb: '#2f6fd0',
    ground: ['#ffffff', '#dfe7f5', 0.006],
    clouds: ['#ffffff', '#b8c6dc', 16],
    tunnelLight: '#e6f0ff',
    ridges: [
      { kind: 'peaks', r: 330, depth: 260, h: [70, 240], col: '#5f687c', top: '#7d8598', snow: 0.6, seed: 3 },
      {
        kind: 'peaks',
        r: 760,
        depth: 360,
        h: [200, 540],
        col: '#76819a',
        top: '#929cb2',
        snow: 0.5,
        seed: 4,
      },
    ],
  },
  // hot afternoon: white sun, dusty haze, red mesas
  canyon: {
    skyTop: '#3c7cc4',
    skyMid: '#8fb5d8',
    skyHor: '#efd5b0',
    glow: '#fff0cc',
    sunColor: '#fff0d6',
    sun: 2.9,
    hemi: ['#e1ecff', '#9a5230', 1.05],
    kerb: '#d8642a',
    ground: ['#ffffff', '#e2b28c', 0.005],
    clouds: ['#ffffff', '#d6c2b0', 9],
    tunnelLight: '#fff0d8',
    ridges: [
      { kind: 'mesa', r: 300, depth: 220, h: [55, 130], col: '#a4532f', top: '#c26c3e', seed: 6 },
      { kind: 'mesa', r: 720, depth: 300, h: [110, 240], col: '#b26a48', top: '#c98a64', seed: 7 },
    ],
  },
  // tropical noon: deep blue sky, turquoise shallows, green islands
  coast: {
    skyTop: '#2c83d6',
    skyMid: '#7dbbe8',
    skyHor: '#d4ecf7',
    glow: '#fff8e6',
    kerb: '#d8302c',
    ground: ['#ffffff', '#b8cd84', 0.007],
    clouds: ['#ffffff', '#c3d3e2', 20],
    tunnelLight: '#fff4e0',
    ridges: [{ kind: 'islands', r: 640, depth: 260, h: [40, 150], col: '#3f7a55', top: '#5e9a5e', seed: 8 }],
  },
};

/** What each quality level costs (see setQuality). */
const LEVELS = {
  low: { shadow: 0, ext: 40, dens: 0.45, far: false, clouds: false, snow: 0.35, flags: false },
  lean: { shadow: 512, ext: 36, dens: 0.45, far: false, clouds: false, snow: 0.35, flags: false },
  medium: { shadow: 1024, ext: 46, dens: 0.7, far: true, clouds: true, snow: 0.7, flags: true },
  high: { shadow: 2048, ext: 58, dens: 1, far: true, clouds: true, snow: 1, flags: true },
};

// Ridge profiles across the ring: [fraction of depth outwards, fraction of the height]
const PROF = {
  peaks: [
    [0, -0.03],
    [0.16, 0.28],
    [0.33, 0.6],
    [0.47, 0.88],
    [0.58, 1],
    [0.76, 0.62],
    [1, 0.12],
  ],
  mesa: [
    [0, -0.03],
    [0.025, 0.5],
    [0.05, 0.86],
    [0.075, 1],
    [0.8, 1],
    [0.88, 0.55],
    [1, 0],
  ],
  islands: [
    [0, -0.2],
    [0.14, 0.22],
    [0.3, 0.62],
    [0.48, 1],
    [0.7, 0.55],
    [1, -0.2],
  ],
};

/** Joins indexed geometries (same attributes) into one, keeping the index. */
function joinIndexed(list) {
  let nv = 0,
    ni = 0;
  for (const g of list) {
    nv += g.attributes.position.count;
    ni += g.index.count;
  }
  const out = new THREE.BufferGeometry();
  for (const k of Object.keys(list[0].attributes)) {
    if (!list.every((g) => g.attributes[k] && g.attributes[k].itemSize === list[0].attributes[k].itemSize))
      continue;
    const s = list[0].attributes[k].itemSize,
      a = new Float32Array(nv * s);
    let o = 0;
    for (const g of list) {
      a.set(g.attributes[k].array, o * s);
      o += g.attributes[k].count;
    }
    out.setAttribute(k, new THREE.BufferAttribute(a, s));
  }
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let o = 0,
    b = 0;
  for (const g of list) {
    const ix = g.index.array;
    for (let k = 0; k < ix.length; k++) idx[o + k] = ix[k] + b;
    o += ix.length;
    b += g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// Smooth periodic noise round a circle (angle a), -1..1.
function ring(a, seed, oct = 5) {
  let v = 0,
    amp = 1,
    tot = 0;
  const F = [2, 5, 9, 17, 31, 53];
  for (let o = 0; o < oct; o++) {
    const f = F[o];
    v += amp * Math.sin(a * f + seed * (o + 1.3) + 0.9 * Math.sin(a * (f + 1) + seed * 2.1));
    tot += amp;
    amp *= 0.52;
  }
  return v / tot;
}

export function buildWorld(renderer, def, theme, path, q = {}) {
  const look = LOOK[def.theme] || {};
  const scene = new THREE.Scene();
  const seed0 = hashStr(def.id);
  const rnd = mulberry(seed0);
  const R = (a, b) => a + rnd() * (b - a);
  const { M, ds, L, X, Y, Z, SX, SZ, TX: TXa, TZ: TZa, TUN, K } = path;
  const night = !!theme.night,
    city = theme.props === 'buildings';
  const sunDir = new V3(...theme.sunDir).normalize();
  const skyTop = col(look.skyTop || theme.skyTop),
    skyHor = col(look.skyHor || theme.skyHor),
    skyMid = look.skyMid ? col(look.skyMid) : skyTop.clone().lerp(skyHor, 0.5);
  // fog is exactly the sky's horizon colour, so distant scenery melts into the sky
  scene.fog = new THREE.Fog(skyHor, theme.fog[0], theme.fog[1]);
  scene.background = skyHor;
  const m4 = new THREE.Matrix4(),
    qt = new THREE.Quaternion(),
    sc = new V3(1, 1, 1),
    ps = new V3(),
    tv = new V3(),
    UP = new V3(0, 1, 0);
  const yawQ = (dx, dz) => qt.setFromAxisAngle(UP, Math.atan2(dx, dz));
  let cx = 0,
    cz = 0,
    ext = 0;
  for (let i = 0; i < M; i++) {
    cx += X[i] / M;
    cz += Z[i] / M;
  }
  for (let i = 0; i < M; i++) ext = Math.max(ext, Math.hypot(X[i] - cx, Z[i] - cz));
  const add = (geo, mat, cast = false, receive = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.matrixAutoUpdate = false;
    scene.add(m);
    return m;
  };
  // how much daylight reaches a road sample: dark deep in tunnels, bright near the portals
  const AO = new Float32Array(M + 1).fill(1);
  for (const [a, b] of path.tunnels)
    for (let i = 0; i <= M; i++) {
      const s = i * ds;
      if (s >= a && s <= b) AO[i] = 1 - 0.68 * smooth(0, 30, Math.min(s - a, b - s));
    }

  /* ---------- sky ---------- */
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: skyTop },
      mid: { value: skyMid },
      hor: { value: skyHor },
      glow: { value: col(look.glow || theme.sunColor) },
      sd: { value: sunDir },
      night: { value: night ? 1 : 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader:
      'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader: `uniform vec3 top,mid,hor,glow,sd;uniform float night;varying vec3 vP;
void main(){vec3 d=normalize(vP);float h=d.y,hp=max(h,0.);
vec3 c=mix(hor,mid,smoothstep(0.,.16,hp));c=mix(c,top,smoothstep(.1,.72,hp));
float s=max(dot(d,sd),0.),up=smoothstep(-.01,.06,h);
if(night>.5){c+=vec3(.9,.93,1.)*smoothstep(.99955,.9997,s)*1.3+glow*(pow(s,30.)*.22+pow(s,400.)*.5)*up;}
else{c+=glow*(pow(s,5.)*.24+pow(s,40.)*.38)*up+vec3(1.,.96,.88)*smoothstep(.99965,.9998,s)*6.*up;}
c=mix(hor,c,smoothstep(-.02,0.,h));
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <encodings_fragment>
}`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  // reflections: the sky (and some city lights at night) baked into an environment map
  const groundCol = col(theme.ground[0]).multiplyScalar(night ? 0.3 : 0.8);
  const envNeon = [];
  if (night)
    for (let i = 0; i < 40; i++) {
      const a = R(0, Math.PI * 2);
      envNeon.push([R(2, 6), R(1, 8), Math.cos(a) * 30, R(-2, 10), Math.sin(a) * 30, i % 4]);
    }
  function rebuildEnv(rr = renderer) {
    freeEnv(scene.environment);
    const pm = new THREE.PMREMGenerator(rr);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), skyMat));
    const g = new THREE.Mesh(
      new THREE.CircleGeometry(39, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: groundCol }),
    );
    g.position.y = -4;
    es.add(g);
    for (const [w, h, x, y, z, c] of envNeon) {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 1),
        new THREE.MeshBasicMaterial({ color: col(['#ff4fa3', '#4fd3ff', '#ffb35c', '#ffffff'][c]) }),
      );
      b.position.set(x, y, z);
      b.lookAt(0, y, 0);
      es.add(b);
    }
    const rt = pm.fromScene(es, 0.02);
    rt.texture.userData.rt = rt;
    scene.environment = rt.texture;
    pm.dispose();
    es.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material !== skyMat) o.material.dispose();
    });
  }
  rebuildEnv();

  /* ---------- light ---------- */
  const hemiDef = look.hemi || theme.hemi,
    sunI = look.sun || theme.sun;
  const hemi = new THREE.HemisphereLight(col(hemiDef[0]), col(hemiDef[1]), hemiDef[2]);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(col(look.sunColor || theme.sunColor), sunI);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.035;
  Object.assign(sun.shadow.camera, { near: 1, far: 600 });
  scene.add(sun, sun.target);
  // the shadow camera's axes (for snapping it to whole texels, so shadow edges don't crawl)
  const lsX = new V3().crossVectors(UP, sunDir).normalize(),
    lsY = new V3().crossVectors(sunDir, lsX).normalize();

  /* ---------- where things may go (keeps scenery off the road) ---------- */
  const CELL = 50,
    grid = new Map(),
    circles = [];
  const gkey = (a, b) => a * 73856093 + b;
  const addBlock = (x, z, r) => {
    const k = gkey(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(x, z, r);
  };
  for (let i = 0; i < M; i += 3) addBlock(X[i], Z[i], TUN[i] ? 86 : WALL_O + 2);
  const clearOf = (x, z, extra) => {
    for (const c of circles) if (Math.hypot(x - c[0], z - c[1]) < c[2] + extra) return false;
    const gx = Math.floor(x / CELL),
      gz = Math.floor(z / CELL);
    for (let a = gx - 2; a <= gx + 2; a++)
      for (let b = gz - 2; b <= gz + 2; b++) {
        const l = grid.get(gkey(a, b));
        if (!l) continue;
        for (let k = 0; k < l.length; k += 3)
          if (Math.hypot(x - l[k], z - l[k + 1]) < l[k + 2] + extra) return false;
      }
    return true;
  };

  /* ---------- ground and water ---------- */
  // large-scale colour variation (fields, dry patches) as vertex colours over the tiling texture
  const [gA, gB, gF] = look.ground || ['#ffffff', '#e6e6e6', 0.006];
  const tA = col(gA),
    tB = col(gB),
    tC = new THREE.Color();
  const macro = (x, z) => {
    const f = gF,
      n =
        0.5 +
        0.5 *
          (0.55 *
            Math.sin(x * f + 1.3 * Math.sin(z * f * 0.7)) *
            Math.cos(z * f * 1.1 + 0.6 * Math.sin(x * f * 0.5)) +
            0.45 * Math.sin((x + z) * f * 2.3 + Math.sin(x * f * 1.7)));
    return tC.copy(tA).lerp(tB, smooth(0.3, 0.75, n));
  };
  const colorize = (g, ox, oz) => {
    const p = g.attributes.position,
      a = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const c = macro(p.getX(k) + ox, p.getZ(k) + oz);
      a[k * 3] = c.r;
      a[k * 3 + 1] = c.g;
      a[k * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const waterN = TX.waterNormalTex();
  const waters = [];
  const waterMat = (repeat, ice, o = {}) => {
    const n = waterN.clone();
    n.needsUpdate = true;
    n.repeat.set(repeat, repeat);
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: ice ? 0.22 : 0.06,
      metalness: ice ? 0.05 : 0.2,
      normalMap: n,
      normalScale: new THREE.Vector2(ice ? 0.15 : 0.5, ice ? 0.15 : 0.5),
      ...o,
    });
    waters.push(m);
    return m;
  };
  // a lake: rings of vertices so the colour can go from shallow at the edge to deep in the middle
  const blob = (rad, ph, deep, shallow, rings = 4, segs = 48) => {
    const pos = [0, 0, 0],
      colr = [deep.r, deep.g, deep.b],
      idx = [];
    for (let r = 1; r <= rings; r++)
      for (let k = 0; k < segs; k++) {
        const t = (k / segs) * Math.PI * 2,
          w = rad * (r / rings) * (0.86 + 0.1 * Math.sin(t * 3 + ph) + 0.05 * Math.sin(t * 7 + ph));
        pos.push(Math.cos(t) * w, 0, -Math.sin(t) * w);
        const c = deep.clone().lerp(shallow, Math.pow(r / rings, 2.2));
        colr.push(c.r, c.g, c.b);
      }
    for (let k = 0; k < segs; k++) idx.push(0, 1 + k, 1 + ((k + 1) % segs));
    for (let r = 1; r < rings; r++)
      for (let k = 0; k < segs; k++) {
        const a = 1 + (r - 1) * segs + k,
          b = 1 + (r - 1) * segs + ((k + 1) % segs),
          c = a + segs,
          d = b + segs;
        idx.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
    const uv = [];
    for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] / (rad * 2) + 0.5, pos[k + 2] / (rad * 2) + 0.5);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const deepW = col(theme.water),
    shallowW = col(theme.water).lerp(col(theme.props === 'pines' ? '#e8f4fa' : '#7fd6c8'), 0.45);
  if (theme.ocean) {
    const RI = ext + 190;
    const gnd = colorize(new THREE.RingGeometry(0.5, RI, 128, 14).rotateX(-Math.PI / 2), cx, cz);
    const gm = add(
      gnd,
      new THREE.MeshStandardMaterial({
        map: TX.groundTex(theme, (RI * 2) / 16),
        roughness: 1,
        vertexColors: true,
      }),
    );
    gm.position.set(cx, 0, cz);
    gm.updateMatrix();
    const beach = new THREE.RingGeometry(RI, RI + 60, 160, 1).rotateX(-Math.PI / 2);
    const bp = beach.attributes.position;
    for (let i = 0; i < bp.count; i++) if (Math.hypot(bp.getX(i), bp.getZ(i)) > RI + 1) bp.setY(i, -4);
    beach.computeVertexNormals();
    const bm = add(beach, new THREE.MeshStandardMaterial({ color: col(theme.ground[3]), roughness: 1 }));
    bm.position.set(cx, 0, cz);
    bm.updateMatrix();
    const sea = new THREE.Mesh(
      tint(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), deepW.clone().multiplyScalar(0.8)),
      waterMat(260),
    );
    sea.position.set(cx, -0.45, cz);
    scene.add(sea);
    // turquoise shallows fading out to sea, and a line of surf where the beach meets the water
    const shoreRing = (r0, r1, segsR, f) => {
      const g = new THREE.RingGeometry(r0, r1, 160, segsR).rotateX(-Math.PI / 2);
      const p = g.attributes.position,
        a = new Float32Array(p.count * 4);
      for (let k = 0; k < p.count; k++) a.set(f(Math.hypot(p.getX(k), p.getZ(k))), k * 4);
      g.setAttribute('color', new THREE.BufferAttribute(a, 4));
      return g;
    };
    const shal = col('#56d2cf');
    const sh = new THREE.Mesh(
      shoreRing(RI + 4, RI + 190, 6, (r) => [
        shal.r,
        shal.g,
        shal.b,
        0.85 * (1 - smooth(RI + 8, RI + 190, r)),
      ]),
      waterMat(40, false, { transparent: true, depthWrite: false }),
    );
    sh.position.set(cx, -0.4, cz);
    scene.add(sh);
    const foam = new THREE.Mesh(
      shoreRing(RI + 4, RI + 10, 2, (r) => [1, 1, 1, 0.7 * Math.sin(Math.PI * smooth(RI + 4, RI + 10, r))]),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
    );
    foam.position.set(cx, -0.36, cz);
    scene.add(foam);
  } else {
    const gnd = colorize(new THREE.PlaneGeometry(9000, 9000, 64, 64).rotateX(-Math.PI / 2), cx, cz);
    const gm = add(
      gnd,
      new THREE.MeshStandardMaterial({
        map: TX.groundTex(theme, 9000 / 18),
        roughness: 1,
        vertexColors: true,
      }),
    );
    gm.position.set(cx, 0, cz);
    gm.updateMatrix();
  }
  // a lake or river under each bridge
  if (!city)
    for (const [a, b] of path.elev) {
      const i = path.idx((a + b) / 2),
        lx = X[i],
        lz = Z[i];
      let r = 95;
      for (let j = 0; j < M; j += 2)
        if (Y[j] < 1.5) r = Math.min(r, Math.hypot(X[j] - lx, Z[j] - lz) - WALL_O - 12);
      if (r < 22) continue;
      const shoreC = col(theme.rock[1]);
      const shore = add(
        blob(r + 7, i, shoreC, shoreC, 1),
        new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true }),
      );
      shore.position.set(lx, 0.05, lz);
      shore.updateMatrix();
      const lake = new THREE.Mesh(blob(r, i, deepW, shallowW), waterMat(r / 14, theme.props === 'pines'));
      lake.position.set(lx, 0.14, lz);
      scene.add(lake);
      circles.push([lx, lz, r + 8]);
    }

  /* ---------- road ---------- */
  // A strip along the track between lateral offsets o1 and o2 (m) at heights y1, y2 above the road,
  // for the samples keep(i) allows. Vertex colours carry the tunnel darkening (or color(i)/alpha(i)).
  function strip(o1, o2, y1, y2, vlen, keep, color, alpha) {
    const pos = [],
      uv = [],
      cl = [],
      idx = [],
      map = new Int32Array(M + 1).fill(-1);
    let n = 0;
    for (let i = 0; i <= M; i++) {
      if (keep && !keep(i % M)) continue;
      map[i] = n++;
      const v = (i * ds) / vlen;
      pos.push(
        X[i] + SX[i] * o1,
        Y[i] + y1,
        Z[i] + SZ[i] * o1,
        X[i] + SX[i] * o2,
        Y[i] + y2,
        Z[i] + SZ[i] * o2,
      );
      uv.push(0, v, 1, v);
      const c = color ? color(i) : AO[i];
      if (alpha) {
        const a = alpha(i);
        cl.push(c, c, c, a, c, c, c, a);
      } else cl.push(c, c, c, c, c, c);
    }
    for (let i = 0; i < M; i++)
      if (map[i] >= 0 && map[i + 1] >= 0) {
        const a = map[i] * 2,
          c = map[i + 1] * 2;
        idx.push(a, a + 1, c, a + 1, c + 1, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cl, alpha ? 4 : 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f * 2 });
  const roadMat = new THREE.MeshStandardMaterial({
    map: TX.asphaltTex(theme),
    roughnessMap: TX.asphaltRoughTex(theme),
    roughness: 1,
    metalness: theme.wet ? 0.12 : 0.02,
    vertexColors: true,
    ...po(-2),
  });
  add(strip(-HW, HW, 0.05, 0.05, 24), roadMat);
  const curbMat = new THREE.MeshStandardMaterial({
    map: TX.curbTex(look.kerb),
    roughness: 0.6,
    vertexColors: true,
    ...po(-2),
  });
  // a real race kerb is not flat paint: it climbs from the track edge to a rounded crest and falls back to the
  // run-off, so each side is two sloped faces (lit and shaded differently by their own normals)
  add(
    joinIndexed([
      strip(-HW - 1.6, -HW - 0.55, 0.07, 0.15, 6),
      strip(-HW - 0.55, -HW, 0.15, 0.055, 6),
      strip(HW, HW + 0.55, 0.055, 0.15, 6),
      strip(HW + 0.55, HW + 1.6, 0.15, 0.07, 6),
    ]),
    curbMat,
  );
  const gravMat = new THREE.MeshStandardMaterial({
    map: TX.gravelTex(theme),
    roughness: 1,
    vertexColors: true,
    ...po(-1),
  });
  add(
    joinIndexed([strip(-WALL_O, -HW - 1.6, 0.04, 0.04, 8), strip(HW + 1.6, WALL_O, 0.04, 0.04, 8)]),
    gravMat,
  );
  const notTun = (i) => !TUN[i];
  const wallMat = new THREE.MeshStandardMaterial({
    map: TX.wallTex(),
    roughness: 0.55,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  {
    const parts = [];
    for (const o of [-WALL_O, WALL_O])
      parts.push(strip(o, o, 0, 1.3, 6, notTun), strip(o - 0.25, o + 0.25, 1.3, 1.3, 6, notTun));
    add(joinIndexed(parts), wallMat, true);
  }
  if (city) {
    // glowing strips along the walls (pink on the left, cyan on the right) and pavements
    const pink = col('#ff4fa3'),
      cyan = col('#3fd8ff');
    const neon = (o, c) => {
      const g = strip(o, o, 0.95, 1.12, 6, notTun);
      tint(g, c);
      return g;
    };
    add(
      joinIndexed([neon(-WALL_O + 0.02, pink), neon(WALL_O - 0.02, cyan)]),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        toneMapped: false,
        side: THREE.DoubleSide,
        ...po(-2),
      }),
      false,
      false,
    );
    const side = new THREE.MeshStandardMaterial({ map: TX.concreteTex(), roughness: 0.9, ...po(-1) });
    side.map.repeat.set(2, 1);
    const low = (i) => !TUN[i] && Y[i] < 0.3;
    add(
      joinIndexed([
        strip(-WALL_O - 9, -WALL_O, 0.06, 0.06, 6, low),
        strip(WALL_O, WALL_O + 9, 0.06, 0.06, 6, low),
      ]),
      side,
    );
  }
  // brake marks before the tight corners
  {
    const zones = [];
    let inC = false;
    for (let i = 0; i < M; i++) {
      const tight = Math.abs(K[i]) > 1 / 150;
      if (tight && !inC) {
        const s1 = i * ds + 10;
        zones.push([s1 - 125, s1]);
      }
      inC = tight;
    }
    const inZone = (i) => {
      const s = i * ds;
      for (const [a, b] of zones) {
        const u = (((s - a) % L) + L) % L;
        if (u <= b - a) return u / (b - a);
      }
      return -1;
    };
    const keep = (i) => inZone(i) >= 0 && !TUN[i];
    if (zones.length) {
      const g = strip(
        -HW + 0.5,
        HW - 0.5,
        0.05,
        0.05,
        30,
        keep,
        () => 1,
        (i) => {
          const u = inZone(i);
          return u < 0 ? 0 : smooth(0, 0.3, u) * (1 - smooth(0.88, 1, u)) * (0.45 + 0.55 * u);
        },
      );
      add(
        g,
        new THREE.MeshStandardMaterial({
          map: TX.skidTex(),
          transparent: true,
          depthWrite: false,
          vertexColors: true,
          roughness: 0.75,
          ...po(-3),
        }),
      );
    }
  }
  // the starting grid: a white bracket in front of each slot (race.js: d = -8 - row * 11, x = ±0.42)
  {
    const pos = [],
      idx = [],
      o = {};
    const quad = (d0, d1, l0, l1) => {
      const n = pos.length / 3;
      for (const [d, l] of [
        [d0, l0],
        [d0, l1],
        [d1, l0],
        [d1, l1],
      ]) {
        path.at(d, o);
        pos.push(o.x + o.sx * l, o.y + 0.065, o.z + o.sz * l);
      }
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    };
    for (let k = 0; k < 6; k++) {
      const d = -8 - Math.floor(k / 2) * 11 + 3.2,
        x = (k % 2 ? 1 : -1) * 0.42 * HW;
      quad(d - 0.35, d, x - 2, x + 2);
      quad(d - 2.2, d - 0.35, x - 2, x - 1.7);
      quad(d - 2.2, d - 0.35, x + 1.7, x + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.7, ...po(-4) }));
  }

  /* ---------- bridges ---------- */
  const concrete = new THREE.MeshStandardMaterial({
    map: TX.concreteTex(),
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const raised = (i) => Y[i] > 0.25;
  if (path.elev.length) {
    const parts = [strip(-WALL_O, WALL_O, -1.9, -1.9, 8, raised)];
    for (const o of [-WALL_O, WALL_O]) parts.push(strip(o, o, 0, -1.9, 8, raised));
    add(joinIndexed(parts), concrete, true);
    const pil = [];
    for (let i = 0; i < M; i += Math.round(16 / ds))
      if (Y[i] > 3) for (const o of [-7, 7]) pil.push([X[i] + SX[i] * o, Z[i] + SZ[i] * o, Y[i] - 1.9]);
    if (pil.length) {
      const g = new THREE.CylinderGeometry(1, 1.25, 1, 10, 1, true).translate(0, 0.5, 0);
      const im = new THREE.InstancedMesh(g, concrete, pil.length);
      pil.forEach(([x, z, h], k) =>
        im.setMatrixAt(k, m4.compose(ps.set(x, 0, z), qt.identity(), sc.set(1, h, 1))),
      );
      im.castShadow = im.receiveShadow = true;
      scene.add(im);
    }
  }

  /* ---------- tunnels ---------- */
  // arc length round the arch, for texture u
  const al = [0];
  for (let k = 1; k < ARCH.length; k++)
    al.push(al[k - 1] + Math.hypot(ARCH[k][0] - ARCH[k - 1][0], ARCH[k][1] - ARCH[k - 1][1]));
  const archTot = al[al.length - 1];
  const archAt = (lat) => {
    for (let k = 1; k < ARCH.length - 2; k++)
      if (lat >= ARCH[k][0] && lat <= ARCH[k + 1][0]) {
        const f = (lat - ARCH[k][0]) / (ARCH[k + 1][0] - ARCH[k][0]);
        return [ARCH[k][1] + (ARCH[k + 1][1] - ARCH[k][1]) * f, (al[k] + (al[k + 1] - al[k]) * f) / archTot];
      }
    return [0, 0];
  };
  const [lightH, lightU] = archAt(LIGHT_LAT);
  const tunCol = col(look.tunnelLight || '#eaf3ff');
  const tunMat = new THREE.MeshStandardMaterial({
    map: TX.tunnelTex(al[1] / archTot),
    emissiveMap: TX.tunnelGlowTex([1 - lightU, lightU]),
    emissive: tunCol,
    emissiveIntensity: 0.85,
    roughness: 0.7,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: TX.rockTex(theme),
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const lining = [],
    hills = [],
    faces = [],
    frames = [],
    fixtures = [],
    exits = [];
  for (const [a, b] of path.tunnels) {
    const i0 = Math.round(a / ds),
      i1 = Math.round(b / ds);
    // inside
    {
      const pos = [],
        uv = [],
        cl = [],
        idx = [];
      const C = ARCH.length;
      for (let i = i0; i <= i1; i++)
        ARCH.forEach(([lat, h], k) => {
          pos.push(X[i] + SX[i] * lat, Y[i] + h, Z[i] + SZ[i] * lat);
          uv.push(al[k] / archTot, (i * ds) / SP);
          const c = AO[i] * (0.8 + 0.2 * Math.min(1, h / 5)); // grimier low down
          cl.push(c, c, c);
        });
      for (let r = 0; r < i1 - i0; r++)
        for (let k = 0; k < C - 1; k++) {
          const p = r * C + k;
          idx.push(p, p + 1, p + C, p + 1, p + C + 1, p + C);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      lining.push(g);
      const o = {};
      for (let k = Math.ceil((a + 3) / SP); k * SP < b - 3; k++) {
        path.at(k * SP, o);
        for (const lat of [-LIGHT_LAT, LIGHT_LAT])
          fixtures.push([o.x + o.sx * lat, o.y + lightH - 0.2, o.z + o.sz * lat, o.tx, o.tz]);
      }
    }
    // the hill (or concrete deck in the city) over it
    const prof = city
      ? [
          [-46, 0],
          [-46, 15],
          [-20, 15.5],
          [0, 15.5],
          [20, 15.5],
          [46, 15],
          [46, 0],
        ]
      : [
          [-80, 0],
          [-62, 9],
          [-44, 17],
          [-28, 22],
          [-20, 24],
          [0, 26],
          [20, 24],
          [28, 22],
          [44, 17],
          [62, 9],
          [80, 0],
        ];
    const profAt = (i) =>
      prof.map(([lat, h], j) => {
        let l = lat;
        const k = K[i];
        if (lat * k > 0 && Math.abs(lat) > 20) {
          const room = 0.8 / Math.abs(k);
          l = Math.sign(lat) * (20 + (Math.abs(lat) - 20) * Math.min(1, Math.max(0.1, (room - 20) / 60)));
        }
        const bump =
          city || h === 0 ? 0 : 3.5 * Math.sin(i * ds * 0.045 + j * 1.7) + 2.2 * Math.sin(i * ds * 0.12 + j);
        return [l, h + bump];
      });
    {
      const C = prof.length,
        pos = [],
        uv = [],
        idx = [];
      for (let i = i0; i <= i1; i++)
        profAt(i).forEach(([lat, h]) => {
          pos.push(X[i] + SX[i] * lat, Y[i] + h, Z[i] + SZ[i] * lat);
          uv.push(lat / 24, (i * ds) / 24 + h / 24);
        });
      for (let r = 0; r < i1 - i0; r++)
        for (let k = 0; k < C - 1; k++) {
          const p = r * C + k;
          idx.push(p, p + 1, p + C, p + 1, p + C + 1, p + C);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      hills.push(g);
    }
    // portals at both ends: rock (or concrete) face with a concrete frame round the arch
    // (outlines dip below the ground so the arch opening never touches their edge)
    const big = ARCH.map(([l, h]) => [l * 1.09, h * 1.09]);
    for (const i of [i0, i1]) {
      const pr = profAt(i);
      const face = shape([...pr, [pr[pr.length - 1][0], -2], [pr[0][0], -2]]);
      face.holes.push(shape(big.slice().reverse()));
      const frame = shape([[big[0][0], -1], ...big, [big[big.length - 1][0], -1]]);
      frame.holes.push(shape(ARCH.slice().reverse()));
      const basis = new THREE.Matrix4().makeBasis(
        new V3(SX[i], 0, SZ[i]),
        UP,
        new V3(TXa[i], 0, TZa[i]).normalize(),
      );
      basis.setPosition(X[i], Y[i], Z[i]);
      faces.push(new THREE.ShapeGeometry(face).applyMatrix4(basis));
      frames.push(new THREE.ShapeGeometry(frame).applyMatrix4(basis));
      // the daylight at the far end, seen from inside: a card over the opening, facing in
      const inward = i === i0 ? 1 : -1;
      const s = i * ds + inward * 2;
      const o = path.at(s, {});
      const nz = new V3(o.tx * inward, 0, o.tz * inward).normalize(),
        nx = new V3().crossVectors(UP, nz);
      const cb = new THREE.Matrix4().makeBasis(nx, UP, nz).setPosition(o.x, o.y, o.z);
      const cg = new THREE.ShapeGeometry(shape(ARCH.map(([l, h]) => [l * 0.995, h * 0.995])));
      const up = cg.attributes.uv;
      for (let k = 0; k < up.count; k++) up.setXY(k, (up.getX(k) + 17.6) / 35.2, up.getY(k) / 13.1);
      cg.applyMatrix4(cb);
      exits.push({ g: cg, x: o.x, y: o.y + 4, z: o.z });
    }
  }
  if (lining.length) {
    add(joinIndexed(lining), tunMat);
    add(joinIndexed(hills), city ? concrete : rockMat, true);
    add(mergeGeos(faces), city ? concrete : rockMat, true);
    add(mergeGeos(frames), concrete, true);
    // light pools on the road under each pair of lights
    const tunAt = (i) => {
      const s = i * ds;
      for (const [a, b] of path.tunnels) if (s >= a && s <= b) return Math.min(s - a, b - s);
      return -1;
    };
    add(
      strip(
        -HW,
        HW,
        0.09,
        0.09,
        SP,
        (i) => TUN[i],
        (i) => smooth(0, 22, tunAt(i)),
      ),
      new THREE.MeshBasicMaterial({
        map: TX.tunnelPoolTex((LIGHT_LAT * 0.8) / (2 * HW)),
        color: tunCol,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        ...po(-4),
      }),
      false,
      false,
    );
    const lm = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.55, 0.14, 2.6),
      new THREE.MeshBasicMaterial({ color: tunCol.clone().multiplyScalar(1.6), toneMapped: false }),
      fixtures.length,
    );
    fixtures.forEach(([x, y, z, tx, tz], k) =>
      lm.setMatrixAt(k, m4.compose(ps.set(x, y, z), yawQ(tx, tz), sc.set(1, 1, 1))),
    );
    scene.add(lm);
    const exTex = TX.exitGlowTex(),
      exCol = skyHor.clone().lerp(col('#ffffff'), 0.4);
    for (const e of exits) {
      e.mat = new THREE.MeshBasicMaterial({
        map: exTex,
        color: exCol,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      e.mesh = add(e.g, e.mat, false, false);
      e.mesh.renderOrder = 2;
    }
  }

  /* ---------- start gantry, grandstand, start line ---------- */
  const startLights = [];
  const flags = []; // [x, y (pole top), z, pole height, colour]
  const FLAG_COLS = ['#d8312c', '#1d6fd6', '#f6d33c', '#0f9c95', '#ffffff', '#5b2bb5', '#f08a24'];
  {
    const i = 0,
      // x points left so the basis is a rotation, not a mirror (keeps the banner text readable)
      basis = new THREE.Matrix4().makeBasis(
        new V3(-SX[i], 0, -SZ[i]),
        UP,
        new V3(TXa[i], 0, TZa[i]).normalize(),
      );
    basis.setPosition(X[i], Y[i], Z[i]);
    const gant = new THREE.Group();
    gant.applyMatrix4(basis);
    const steel = new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.75, roughness: 0.35 });
    // the towers as real circuit gantries stand on (they were solid boxes): square lattice towers, four tube
    // legs braced by a rung and a diagonal on every face every 1.5 m, each tower one merged mesh with the other
    const tube = (a, b, r) => {
      const d = new V3().subVectors(b, a),
        len = d.length();
      return new THREE.CylinderGeometry(r, r, len, 6, 1, true)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()))
        .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    };
    const lattice = [];
    for (const sx of [-1, 1]) {
      const cx = sx * (WALL_O + 1.2),
        h = 0.6,
        H = 12.3,
        step = 1.5;
      const corner = (i) =>
        [
          [cx - h, -h],
          [cx + h, -h],
          [cx + h, h],
          [cx - h, h],
        ][i % 4];
      for (let i = 0; i < 4; i++) {
        const [x, z] = corner(i);
        lattice.push(tube(new V3(x, 0, z), new V3(x, H, z), 0.1));
      }
      for (let y = 0; y < H - 0.5; y += step)
        for (let i = 0; i < 4; i++) {
          const [x0, z0] = corner(i),
            [x1, z1] = corner(i + 1);
          lattice.push(
            tube(new V3(x0, y + step, z0), new V3(x1, y + step, z1), 0.05), // rung
            tube(new V3(x0, y, z0), new V3(x1, y + step, z1), 0.04), // diagonal
          );
        }
      lattice.push(new THREE.BoxGeometry(2.0, 0.3, 2.0).translate(cx, 0.15, 0)); // its foot
    }
    const pillars = new THREE.Mesh(mergeGeos(lattice), steel);
    pillars.castShadow = true;
    gant.add(pillars);
    const bmat = new THREE.MeshStandardMaterial({
      map: TX.bannerTex('JET RUSH  ·  NOOB ARENA'),
      roughness: 0.5,
      emissive: night ? 0xffffff : 0x000000,
      emissiveIntensity: night ? 0.55 : 0,
    });
    if (night) bmat.emissiveMap = bmat.map;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2 * (WALL_O + 1.2) + 1.2, 2.6, 1.2), [
      steel,
      steel,
      steel,
      steel,
      bmat,
      bmat,
    ]);
    beam.position.y = 11;
    beam.castShadow = true;
    gant.add(beam);
    // the start lights as a real circuit hangs them (they were five floating balls): a black panel under the
    // beam with five housings, each with two round lenses under hooded visors. The lenses of a column are one
    // instance, lit by instance colour (see setStartLights)
    const housing = [new THREE.BoxGeometry(7.6, 2.0, 0.16).translate(0, 8.75, -0.05)];
    for (let k = 0; k < 5; k++) {
      const x = (k - 2) * 1.5;
      housing.push(new THREE.BoxGeometry(1.05, 1.85, 0.4).translate(x, 8.8, -0.33));
      for (const ly of [9.22, 8.38])
        housing.push(
          new THREE.CylinderGeometry(0.36, 0.36, 0.32, 12, 1, true, -Math.PI / 2, Math.PI)
            .rotateX(-Math.PI / 2)
            .translate(x, ly, -0.69), // the visor over the lens
        );
    }
    housing.push(
      new THREE.BoxGeometry(0.12, 0.4, 0.12).translate(-3.2, 9.9, -0.05),
      new THREE.BoxGeometry(0.12, 0.4, 0.12).translate(3.2, 9.9, -0.05),
    );
    const hm = new THREE.Mesh(
      mergeGeos(housing),
      new THREE.MeshStandardMaterial({
        color: 0x0b0c0e,
        roughness: 0.55,
        metalness: 0.3,
        side: THREE.DoubleSide,
      }),
    );
    hm.castShadow = true;
    gant.add(hm);
    const lens = mergeGeos(
      [9.22 - 8.8, 8.38 - 8.8].map((ly) =>
        new THREE.CircleGeometry(0.3, 20).rotateY(Math.PI).translate(0, ly, -0.54),
      ),
    );
    const lights = new THREE.InstancedMesh(
      lens,
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      5,
    );
    // the gantry's x points to the driver's left, so light k sits at (2 - k) to come on from left to right as
    // real start lights do (they filled from the right)
    for (let k = 0; k < 5; k++) {
      lights.setMatrixAt(k, m4.makeTranslation((2 - k) * 1.5, 8.8, 0));
      lights.setColorAt(k, col('#2a0606'));
    }
    gant.add(lights);
    startLights.push(lights);
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(2 * HW, 3).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: TX.checkerTex(22, 3), roughness: 0.7, ...po(-4) }),
    );
    line.position.y = 0.06;
    gant.add(line);
    // grandstand on the left of the start straight
    const crowd = new THREE.MeshStandardMaterial({ map: TX.crowdTex(), roughness: 0.9 });
    crowd.map.repeat.set(4, 1);
    const stand = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(110, 11, 2), concrete);
    back.position.set(0, 5.5, -8);
    const seats = new THREE.Mesh(new THREE.PlaneGeometry(110, 15), crowd);
    seats.rotation.x = -0.82;
    seats.position.set(0, 5.2, -1.6);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(112, 0.5, 13), steel);
    roof.position.set(0, 13, -2.5);
    roof.rotation.x = 0.12;
    // what holds it up, as on a real grandstand (the roof floated, and from the side the terrace was a
    // tilted sheet): concrete end walls stepped like the terraces they close, a parapet with a rail along
    // the front, and a cantilevered roof hung from steel masts behind the stand by tie rods to its front edge
    const stepPts = [[3.7, -0.4]];
    for (let k = 0; k < 11; k++) {
      const t0 = k / 11,
        t1 = (k + 1) / 11;
      const z0 = 3.7 - t0 * 10.4,
        z1 = 3.7 - t1 * 10.4,
        y1 = -0.4 + t1 * 11.2;
      stepPts.push([z0, y1], [z1, y1]);
    }
    stepPts.push([-9, 11], [-9, -0.4]);
    const endWall = new THREE.ExtrudeGeometry(shape(stepPts), { depth: 0.7, bevelEnabled: false });
    const concreteParts = [];
    for (const ex of [-55.7, 55])
      concreteParts.push(
        endWall
          .clone()
          .rotateY(-Math.PI / 2)
          .translate(ex + 0.7, 0, 0),
      );
    concreteParts.push(new THREE.BoxGeometry(110, 1.2, 0.35).translate(0, 0.4, 3.95)); // front parapet
    const steelParts = [new THREE.BoxGeometry(110, 0.08, 0.08).translate(0, 1.55, 3.95)]; // its rail
    for (let x = -55; x <= 55; x += 11) {
      steelParts.push(
        new THREE.BoxGeometry(0.06, 0.55, 0.06).translate(x, 1.27, 3.95), // rail post
        new THREE.CylinderGeometry(0.28, 0.34, 15.8, 8).translate(x, 7.9, -9.4), // mast
      );
      // tie rod from the mast head down to the roof's front edge
      const a0 = new THREE.Vector3(x, 15.6, -9.4),
        a1 = new THREE.Vector3(x, 12.35, 3.85),
        len = a0.distanceTo(a1);
      const rod = new THREE.CylinderGeometry(0.07, 0.07, len, 5);
      rod.applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), a1.clone().sub(a0).normalize()),
      );
      rod.translate((a0.x + a1.x) / 2, (a0.y + a1.y) / 2, (a0.z + a1.z) / 2);
      steelParts.push(rod);
    }
    const walls = new THREE.Mesh(mergeGeos(concreteParts), concrete),
      frame = new THREE.Mesh(mergeGeos(steelParts), steel);
    stand.add(back, seats, roof, walls, frame);
    stand.traverse((o) => (o.castShadow = o.receiveShadow = true));
    stand.rotation.y = -Math.PI / 2; // local +x is the left side of the road here
    stand.position.set(WALL_O + 16, 0, -15);
    gant.add(stand);
    scene.add(gant);
    const gx = X[0] - SX[0] * (WALL_O + 16),
      gz = Z[0] - SZ[0] * (WALL_O + 16);
    circles.push([gx, gz, 62]);
    // flags along the roof of the stand and behind the walls of the start straight
    const o = {};
    for (let s = -66, k = 0; s <= 36; s += 11, k++) {
      path.at(s, o);
      flags.push([o.x - o.sx * (WALL_O + 21), o.y + 16.4, o.z - o.sz * (WALL_O + 21), 2.7, FLAG_COLS[k % 7]]);
    }
    for (let s = -110, k = 0; s <= 110; s += 14, k++) {
      if (Math.abs(s) < 6) continue;
      path.at(s, o);
      flags.push([
        o.x + o.sx * (WALL_O + 1.4),
        o.y + 6.5,
        o.z + o.sz * (WALL_O + 1.4),
        6.5,
        FLAG_COLS[(k + 3) % 7],
      ]);
    }
  }

  /* ---------- lamps ---------- */
  const lamps = [];
  for (let s = 20, k = 0; s < L - 20; s += 26, k++) {
    const i = path.idx(s);
    if (TUN[path.idx(s - 35)] || TUN[i] || TUN[path.idx(s + 35)] || Y[i] > 0.25) continue;
    const side = k % 2 ? 1 : -1;
    lamps.push({
      x: X[i] + SX[i] * side * (WALL_O + 0.9),
      z: Z[i] + SZ[i] * side * (WALL_O + 0.9),
      y: Y[i],
      dx: -SX[i] * side,
      dz: -SZ[i] * side,
    });
  }
  if (lamps.length) {
    const steel = new THREE.MeshStandardMaterial({ color: 0x8b9099, metalness: 0.7, roughness: 0.4 });
    const pole = mergeGeos([
      new THREE.CylinderGeometry(0.13, 0.2, 10, 6).translate(0, 5, 0),
      new THREE.BoxGeometry(0.14, 0.14, 4.4).translate(0, 9.9, 2.1),
    ]);
    const head = new THREE.BoxGeometry(0.7, 0.18, 1.4).translate(0, 9.78, 4.1);
    const pm = new THREE.InstancedMesh(pole, steel, lamps.length);
    const hm = new THREE.InstancedMesh(
      head,
      new THREE.MeshBasicMaterial({ color: col(theme.lamp), toneMapped: !night }),
      lamps.length,
    );
    lamps.forEach((l, k) => {
      m4.compose(ps.set(l.x, l.y, l.z), yawQ(l.dx, l.dz), sc.set(1, 1, 1));
      pm.setMatrixAt(k, m4);
      hm.setMatrixAt(k, m4);
    });
    pm.castShadow = true;
    scene.add(pm, hm);
    if (night) {
      const pool = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          map: TX.glowTex('rgba(255,190,110,0.6)', 'rgba(255,150,70,0.16)'),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
        lamps.length,
      );
      lamps.forEach((l, k) =>
        pool.setMatrixAt(
          k,
          m4.compose(ps.set(l.x + l.dx * 5, l.y + 0.12, l.z + l.dz * 5), qt.identity(), sc.set(1, 1, 1)),
        ),
      );
      scene.add(pool);
    }
  }

  /* ---------- billboards (made-up brands, one atlas, one draw call) ---------- */
  {
    const atlas = TX.adAtlas();
    const [fu, fv] = atlas.frame(0);
    const setUV = (g, rect) => {
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++)
        if (rect)
          uv.setXY(k, rect[0] + (rect[2] - rect[0]) * uv.getX(k), rect[1] + (rect[3] - rect[1]) * uv.getY(k));
        else uv.setXY(k, fu, fv);
    };
    const boards = [];
    const board = (row, x, y, z, rot, w = 16, hPost = 5) => {
      const h = w / 4;
      const panel = new THREE.BoxGeometry(w, h, 0.35);
      setUV(panel, null);
      // the +z face (vertices 16..19) carries the advert
      const uv = panel.attributes.uv,
        r = atlas.rect(row),
        base = [
          [0, 1],
          [1, 1],
          [0, 0],
          [1, 0],
        ];
      for (let k = 0; k < 4; k++)
        uv.setXY(16 + k, r[0] + (r[2] - r[0]) * base[k][0], r[1] + (r[3] - r[1]) * base[k][1]);
      panel.translate(0, hPost + h / 2, 0);
      const parts = [panel];
      for (const px of [-w * 0.3, w * 0.3]) {
        const p = new THREE.BoxGeometry(0.45, hPost + h * 0.6, 0.45).translate(
          px,
          (hPost + h * 0.6) / 2,
          -0.4,
        );
        setUV(p, null);
        parts.push(p);
      }
      const g = mergeGeos(parts);
      g.applyMatrix4(m4.compose(ps.set(x, y, z), qt.setFromAxisAngle(UP, rot), sc.set(1, 1, 1)));
      boards.push(g);
    };
    let row = seed0 & 7;
    for (let s = 230, k = 0; s < L - 120; s += 290, k++) {
      const i = path.idx(s);
      if (TUN[path.idx(s - 40)] || TUN[i] || TUN[path.idx(s + 40)] || Y[i] > 0.25) continue;
      const side = k % 2 ? 1 : -1,
        off = WALL_O + 9;
      const x = X[i] + SX[i] * side * off,
        z = Z[i] + SZ[i] * side * off;
      if (!clearOf(x, z, -8)) continue;
      // face the oncoming jets, turned a little towards the road
      const nx = -TXa[i] * 0.75 - SX[i] * side * 0.65,
        nz = -TZa[i] * 0.75 - SZ[i] * side * 0.65;
      board(row++ % TX.BRANDS.length, x, Y[i], z, Math.atan2(nx, nz));
      circles.push([x, z, 12]);
    }
    // a big one across from the grandstand, facing the grid
    {
      const o = path.at(-40, {});
      const x = o.x + o.sx * (WALL_O + 12),
        z = o.z + o.sz * (WALL_O + 12);
      if (clearOf(x, z, -8)) {
        board(5, x, o.y, z, Math.atan2(-o.tx * 0.5 - o.sx * 0.85, -o.tz * 0.5 - o.sz * 0.85), 24, 6);
        circles.push([x, z, 16]);
      }
    }
    if (boards.length) {
      const mat = new THREE.MeshStandardMaterial({
        map: atlas.tex,
        roughness: 0.45,
        metalness: 0.1,
        emissiveMap: night ? atlas.tex : null,
        emissive: night ? 0xffffff : 0x000000,
        emissiveIntensity: night ? 0.85 : 0,
      });
      add(mergeGeos(boards), mat, true);
    }
  }

  /* ---------- marshal posts (each with a waving flag) ---------- */
  {
    const posts = [];
    for (let s = 160, k = 0; s < L - 100; s += 360, k++) {
      const i = path.idx(s);
      if (TUN[path.idx(s - 30)] || TUN[i] || TUN[path.idx(s + 30)] || Y[i] > 0.25) continue;
      const side = k % 2 ? -1 : 1,
        off = WALL_O + 3.2;
      const x = X[i] + SX[i] * side * off,
        z = Z[i] + SZ[i] * side * off;
      if (!clearOf(x, z, -3)) continue;
      const rot = Math.atan2(-SX[i] * side, -SZ[i] * side); // window faces the road
      posts.push({ x, z, y: Y[i], r: rot, s: 1 });
      circles.push([x, z, 5]);
      tv.set(-1.7, 0, 0.6).applyAxisAngle(UP, rot);
      flags.push([x + tv.x, Y[i] + 4.6, z + tv.z, 4.6, k % 2 ? '#f6d33c' : '#1faa4a']);
    }
    if (posts.length) {
      const g = mergeGeos([
        tint(new THREE.BoxGeometry(3, 0.3, 3).translate(0, 0.15, 0), '#6b6f76'),
        tint(new THREE.BoxGeometry(2.4, 2.4, 2.4).translate(0, 1.5, 0), '#e9ecef'),
        tint(new THREE.BoxGeometry(2.46, 0.45, 2.46).translate(0, 2.05, 0), '#f07c1e'),
        tint(new THREE.BoxGeometry(2.9, 0.25, 2.9).translate(0, 2.85, 0), '#3a3f47'),
        tint(new THREE.BoxGeometry(1.7, 0.8, 0.1).translate(0, 1.55, 1.22), '#1c2a3a'),
        tint(new THREE.CylinderGeometry(0.27, 0.23, 1.05, 7).translate(1.7, 0.9, 1.2), '#f26a12'),
        tint(new THREE.SphereGeometry(0.19, 7, 5).translate(1.7, 1.62, 1.2), '#e2b08a'),
        tint(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 7).translate(1.7, 0.35, 1.2), '#2a2e38'),
      ]);
      const im = new THREE.InstancedMesh(
        g,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
        posts.length,
      );
      posts.forEach((p, k) =>
        im.setMatrixAt(k, m4.compose(ps.set(p.x, p.y, p.z), qt.setFromAxisAngle(UP, p.r), sc.set(1, 1, 1))),
      );
      im.castShadow = im.receiveShadow = true;
      scene.add(im);
    }
  }

  /* ---------- flags: cloth waves in the vertex shader, all in one wind ---------- */
  const flagT = { value: 0 };
  let flagMesh = null;
  if (flags.length) {
    const wind = R(0, Math.PI * 2);
    const cloth = new THREE.PlaneGeometry(2.2, 1.3, 10, 1).translate(1.1, -0.65, 0);
    const fm = new THREE.MeshStandardMaterial({ map: TX.flagTex(), roughness: 0.8, side: THREE.DoubleSide });
    fm.onBeforeCompile = (sh) => {
      sh.uniforms.uT = flagT;
      sh.vertexShader =
        'uniform float uT;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
#ifdef USE_INSTANCING
float fph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
#else
float fph = 0.;
#endif
float fk = position.x / 2.2;
transformed.z += sin(uT * 7.0 + fph - position.x * 2.4) * 0.28 * fk;
transformed.y += sin(uT * 4.3 + fph - position.x * 1.7) * 0.07 * fk;`,
        );
    };
    flagMesh = new THREE.InstancedMesh(cloth, fm, flags.length);
    const poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.05, 0.065, 1, 5).translate(0, 0.5, 0),
      new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.6, roughness: 0.4 }),
      flags.length,
    );
    flags.forEach(([x, y, z, h, c], k) => {
      flagMesh.setMatrixAt(
        k,
        m4.compose(ps.set(x, y, z), qt.setFromAxisAngle(UP, wind + R(-0.25, 0.25)), sc.set(1, 1, 1)),
      );
      flagMesh.setColorAt(k, col(c));
      poles.setMatrixAt(k, m4.compose(ps.set(x, y - h, z), qt.identity(), sc.set(1, h + 0.1, 1)));
    });
    scene.add(flagMesh, poles);
  }

  /* ---------- scenery ---------- */
  // Instanced in patches of ground: each patch is frustum-culled on its own (InstancedMesh in r149 is
  // not), so only the scenery in view is drawn, and only patches near the jet go into the shadow map.
  const props = []; // { im, n, far }
  const placeInst = (geo, mat, list, o = {}) => {
    if (!list.length) return;
    const cell = o.cell || 400;
    geo.computeBoundingSphere();
    const gr = geo.boundingSphere.radius + geo.boundingSphere.center.length();
    const buckets = new Map();
    for (const it of list) {
      const k = gkey(Math.floor(it.x / cell), Math.floor(it.z / cell));
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(it);
    }
    for (const l of buckets.values()) {
      let mx = 0,
        mz = 0,
        rad = 0;
      for (const it of l) {
        mx += it.x / l.length;
        mz += it.z / l.length;
      }
      for (const it of l)
        rad = Math.max(
          rad,
          Math.hypot(it.x - mx, (it.y || 0) * 0.5, it.z - mz) +
            gr * Math.max(it.sx || it.s, it.sy || it.s, it.sz || it.s),
        );
      const im = new THREE.InstancedMesh(shareGeo(geo, rad), mat, l.length);
      im.position.set(mx, 0, mz);
      l.forEach((it, k) => {
        im.setMatrixAt(
          k,
          m4.compose(
            ps.set(it.x - mx, it.y || 0, it.z - mz),
            qt.setFromAxisAngle(UP, it.r || 0),
            sc.set(it.sx || it.s, it.sy || it.s, it.sz || it.s),
          ),
        );
        if (it.c) im.setColorAt(k, it.c);
      });
      im.frustumCulled = true;
      im.castShadow = o.shadow !== false;
      im.receiveShadow = true;
      im.matrixAutoUpdate = false;
      im.updateMatrix();
      scene.add(im);
      props.push({ im, n: l.length, far: !!o.far });
    }
  };
  const scatter = (n, minD, maxD, extra, fn) => {
    let placed = 0;
    for (let t = 0; t < n * 8 && placed < n; t++) {
      const i = Math.floor(rnd() * M),
        side = rnd() < 0.5 ? -1 : 1,
        d = WALL_O + minD + (maxD - minD) * Math.pow(rnd(), 1.6);
      const x = X[i] + SX[i] * side * d,
        z = Z[i] + SZ[i] * side * d;
      if (!clearOf(x, z, extra)) continue;
      fn(x, z, R(0, Math.PI * 2), placed++, d);
    }
    return placed;
  };
  const vcMat = (o = {}) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, ...o });
  const near = [],
    far = [];
  const split = (it, d) => (d > WALL_O + 170 ? far : near).push(it);
  {
    const rocks = [];
    scatter(160, 6, 260, 3, (x, z, r) => rocks.push({ x, z, r, s: R(0.6, 2.6), sy: R(0.4, 1.4), y: 0.2 }));
    placeInst(
      new THREE.DodecahedronGeometry(1.3, 0),
      new THREE.MeshStandardMaterial({ map: TX.rockTex(theme), roughness: 1, flatShading: true }),
      rocks,
      { cell: 700 },
    );
  }
  const shade = (h, s, l) => new THREE.Color().setHSL(h, s, l);
  if (theme.props === 'trees') {
    // broadleaf trees: a near model and a cheap far one; some tall poplars near the road
    const leaf = '#5d8a3c',
      bark = '#5a3f2a';
    // near: a broadleaf tree as real ones grow (it was a stick under four smooth balls): a trunk that flares
    // into its roots and forks into two limbs reaching up into the crown, and a crown of lumpy leaf clumps,
    // each lit light on top and dark underneath where the leaves shade each other. ~190 triangles, about what
    // the balls cost
    const lumpy = (r, detail, x, y, z) => {
      const g = new THREE.IcosahedronGeometry(r, detail);
      const P = g.attributes.position,
        cols = new Float32Array(P.count * 3),
        lo = col('#2f4f22'),
        hi = col('#7aa64c'),
        c = new THREE.Color();
      for (let k = 0; k < P.count; k++) {
        const px = P.getX(k),
          py = P.getY(k),
          pz = P.getZ(k);
        // pushed in or out by a hash of where the corner sits, so corners shared by faces stay together
        const h = Math.sin(px * 12.9898 + py * 78.233 + pz * 37.719) * 43758.5453;
        const f = 1 + (h - Math.floor(h) - 0.5) * 0.36;
        P.setXYZ(k, px * f, py * f * (py < 0 ? 0.8 : 1), pz * f); // a little flatter underneath
        c.copy(lo).lerp(hi, Math.min(1, Math.max(0, (py / r) * 0.5 + 0.55)));
        cols.set([c.r, c.g, c.b], k * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.computeVertexNormals();
      return g.translate(x, y, z);
    };
    const trunk = new THREE.CylinderGeometry(0.24, 0.34, 3.8, 6, 2, true);
    {
      const P = trunk.attributes.position;
      for (let k = 0; k < P.count; k++)
        if (P.getY(k) < -1.8) {
          P.setX(k, P.getX(k) * 1.7); // the root flare
          P.setZ(k, P.getZ(k) * 1.7);
        }
      trunk.translate(0, 1.9, 0);
    }
    const limb = (rx, rz) =>
      tint(
        new THREE.CylinderGeometry(0.1, 0.17, 2.2, 5, 1, true)
          .translate(0, 1.1, 0)
          .rotateX(rx)
          .rotateZ(rz)
          .translate(0, 3.4, 0),
        bark,
      );
    const treeHi = mergeGeos([
      tint(trunk, bark),
      limb(0.25, 0.45),
      limb(-0.3, -0.5),
      lumpy(2.3, 1, 0, 5.4, 0),
      lumpy(1.8, 0, 1.4, 4.6, 0.7),
      lumpy(1.7, 0, -1.3, 4.8, -0.6),
      lumpy(1.5, 0, 0.3, 6.8, -0.2),
    ]);
    const treeLo = mergeGeos([
      tint(new THREE.CylinderGeometry(0.25, 0.42, 3.6, 4).translate(0, 1.8, 0), bark),
      tint(new THREE.IcosahedronGeometry(2.6, 0).translate(0, 5.2, 0), leaf),
      tint(new THREE.IcosahedronGeometry(2.0, 0).translate(1.0, 4.4, 0.4), leaf),
    ]);
    const poplar = mergeGeos([
      tint(new THREE.CylinderGeometry(0.2, 0.3, 2.4, 6).translate(0, 1.2, 0), bark),
      tint(new THREE.IcosahedronGeometry(1, 1).scale(1.5, 4.6, 1.5).translate(0, 6, 0), '#4f7d38'),
    ]);
    const pop = [];
    const tints = (gold) =>
      gold
        ? shade(R(0.09, 0.14), R(0.45, 0.65), R(0.72, 0.85))
        : shade(R(0.18, 0.3), R(0.2, 0.4), R(0.68, 0.9));
    scatter(650, 8, 160, 4, (x, z, r, k, d) => {
      const it = { x, z, r, s: R(0.75, 1.6), c: tints(rnd() < 0.12) };
      if (rnd() < 0.18 && d < WALL_O + 60) pop.push({ ...it, s: R(0.8, 1.2) });
      else split(it, d);
    });
    scatter(450, 160, 700, 4, (x, z, r, k, d) =>
      split({ x, z, r, s: R(0.9, 1.7), c: tints(rnd() < 0.15) }, d),
    );
    const tm = vcMat();
    placeInst(treeHi, tm, near.splice(0));
    placeInst(treeLo, tm, far.splice(0), { far: true, shadow: false, cell: 800 });
    placeInst(poplar, tm, pop, { cell: 600 });
    const bushes = [];
    scatter(300, 4, 200, 2, (x, z, r) =>
      bushes.push({ x, z, r, s: R(0.8, 1.8), sy: R(0.6, 1), c: shade(R(0.22, 0.3), 0.45, R(0.2, 0.3)) }),
    );
    placeInst(
      new THREE.IcosahedronGeometry(1.2, 1).translate(0, 0.6, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }),
      bushes,
      { shadow: false, cell: 700 },
    );
  }
  if (theme.props === 'pines') {
    const pine = (sides, tiers) =>
      mergeGeos([
        tint(new THREE.CylinderGeometry(0.22, 0.32, 3, 5).translate(0, 1.5, 0), '#4a3626'),
        ...tiers.flatMap(([r, h, y], k) => [
          tint(new THREE.ConeGeometry(r, h, sides).translate(0, y, 0), k % 2 ? '#2a4a33' : '#24432e'),
          tint(new THREE.ConeGeometry(r * 0.72, h * 0.4, sides).translate(0, y + h * 0.33, 0), '#f1f5fa'),
        ]),
      ]);
    // near: a spruce as real ones stand in snow (it was three smooth cones): four tiers whose rims are jagged
    // (every other corner drawn in) and droop at the branch tips, each with snow lying on top
    // a tier as a plain fan (one triangle a side: three's cone spends two, one of them empty at the tip),
    // with the rim jagged, every other corner drawn in, and the branch tips hanging down
    const tier = (r, h, n, closed) => {
      const pos = [],
        rim = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2,
          rr = i % 2 ? r * 0.68 : r;
        rim.push([Math.sin(a) * rr, -h / 2 - (i % 2 ? 0 : h * 0.14), Math.cos(a) * rr]);
      }
      for (let i = 0; i < n; i++) {
        pos.push(0, h / 2, 0, ...rim[i], ...rim[i + 1]);
        if (closed) pos.push(0, -h / 2, 0, ...rim[i + 1], ...rim[i]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    };
    // ~118 triangles (800 of them stand near the road, fewer than the three smooth cones they replace):
    // 12 sides, and only the lowest tier has a closed underside, as each one above is hidden by the next
    const hi = mergeGeos([
      tint(new THREE.CylinderGeometry(0.2, 0.32, 3, 5, 1, true).translate(0, 1.5, 0), '#4a3626'),
      ...[
        [2.9, 3.4, 3.6],
        [2.3, 3.0, 5.4],
        [1.7, 2.7, 7.0],
        [1.05, 2.4, 8.5],
      ].flatMap(([r, h, y], k) => [
        tint(tier(r, h, 12, k === 0).translate(0, y, 0), k % 2 ? '#2a4a33' : '#22402c'),
        tint(tier(r * 0.78, h * 0.5, 12, false).translate(0, y + h * 0.27, 0), '#eef3f9'),
      ]),
    ]);
    const lo = pine(5, [
      [2.7, 5.5, 4.8],
      [1.7, 4, 7.6],
    ]);
    const fill = (x, z, r, k, d) => split({ x, z, r, s: R(0.8, 1.9), c: shade(0.6, 0.1, R(0.82, 1)) }, d);
    scatter(800, 8, 170, 4, fill);
    scatter(600, 170, 750, 4, fill);
    const pm = vcMat({ roughness: 0.85 });
    placeInst(hi, pm, near.splice(0));
    placeInst(lo, pm, far.splice(0), { far: true, shadow: false, cell: 800 });
  }
  if (theme.props === 'cactus') {
    const list = [];
    scatter(320, 6, 300, 3, (x, z, r, k, d) =>
      list.push({ x, z, r, d, s: R(0.7, 1.4), c: shade(0.25, 0.2, R(0.75, 0.95)) }),
    );
    const g = mergeGeos([
      new THREE.CylinderGeometry(0.45, 0.5, 6.5, 8).translate(0, 3.25, 0),
      new THREE.SphereGeometry(0.45, 8, 6).translate(0, 6.5, 0),
      new THREE.CylinderGeometry(0.28, 0.28, 1.4, 8).rotateZ(Math.PI / 2).translate(0.8, 2.8, 0),
      new THREE.CylinderGeometry(0.3, 0.3, 2.4, 8).translate(1.45, 3.9, 0),
      new THREE.CylinderGeometry(0.26, 0.26, 1.2, 8).rotateZ(Math.PI / 2).translate(-0.7, 3.6, 0),
      new THREE.CylinderGeometry(0.28, 0.28, 1.8, 8).translate(-1.25, 4.4, 0),
    ]);
    // near ones are real saguaros: a pleated column (alternate corners pulled in, so it is ribbed top to
    // bottom), a rounded ribbed crown, and arms that leave the trunk level and bend up at an elbow to
    // their own rounded tips; far ones keep the cheap model above. ~460 triangles each
    const ribbed = (geo, segs) => {
      const P = geo.attributes.position;
      for (let k = 0; k < P.count; k++)
        if ((k % (segs + 1)) % 2) {
          P.setX(k, P.getX(k) * 0.84);
          P.setZ(k, P.getZ(k) * 0.84);
        }
      // faceted on purpose: each face of a pleat turns its own way to the sun, which is what shows the ribs
      // (smooth normals would average back to a plain round column)
      const f = geo.toNonIndexed();
      f.computeVertexNormals();
      return f;
    };
    const arm = (sd, y0, out, up, r) => {
      const c = new THREE.CubicBezierCurve3(
        new THREE.Vector3(0, y0, 0),
        new THREE.Vector3(sd * out * 0.9, y0 - 0.15, 0),
        new THREE.Vector3(sd * out, y0 + 0.1, 0),
        new THREE.Vector3(sd * out, y0 + up, 0),
      );
      return [
        new THREE.TubeGeometry(c, 8, r, 8, false),
        new THREE.SphereGeometry(r, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(sd * out, y0 + up, 0),
      ];
    };
    const saguaro = mergeGeos([
      ribbed(new THREE.CylinderGeometry(0.44, 0.5, 6.5, 20, 1, true).translate(0, 3.25, 0), 20),
      ribbed(new THREE.SphereGeometry(0.44, 20, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 6.5, 0), 20),
      ...arm(1, 2.7, 1.35, 2.3, 0.29),
      ...arm(-1, 3.5, 1.15, 1.7, 0.27),
    ]);
    for (const it of list) split(it, it.d);
    // a real saguaro is a dull olive grey-green, not leaf green
    const cm = new THREE.MeshStandardMaterial({ color: 0x5a6e45, roughness: 0.8 });
    placeInst(saguaro, cm, near.splice(0));
    placeInst(g, cm, far.splice(0), { far: true, shadow: false, cell: 800 });
    // dry scrub
    const scrub = [];
    scatter(380, 3, 260, 2, (x, z, r) =>
      scrub.push({
        x,
        z,
        r,
        s: R(0.6, 1.5),
        sy: R(0.5, 0.9),
        c: shade(R(0.08, 0.14), R(0.25, 0.4), R(0.3, 0.45)),
      }),
    );
    placeInst(
      new THREE.IcosahedronGeometry(1, 0).translate(0, 0.5, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }),
      scrub,
      { shadow: false, cell: 700 },
    );
    // mesas: big flat-topped rocks with layered sides, merged into one mesh
    const mesas = [];
    for (let t = 0, n = 0; t < 400 && n < 46; t++) {
      const i = Math.floor(rnd() * M),
        side = rnd() < 0.5 ? -1 : 1,
        d = WALL_O + R(90, 600),
        rad = R(22, 60),
        h = R(20, 70);
      const x = X[i] + SX[i] * side * d,
        z = Z[i] + SZ[i] * side * d;
      if (!clearOf(x, z, rad + 6)) continue;
      const g2 = new THREE.CylinderGeometry(rad * 0.86, rad, h, 10, 3);
      const p = g2.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const f = 1 + 0.12 * Math.sin(p.getX(k) * 0.2 + p.getZ(k) * 0.13 + n);
        p.setX(k, p.getX(k) * f);
        p.setZ(k, p.getZ(k) * f);
      }
      const uvs = g2.attributes.uv;
      for (let k = 0; k < uvs.count; k++) uvs.setXY(k, uvs.getX(k) * rad * 0.2, (uvs.getY(k) * h) / 24);
      g2.rotateY(R(0, 6)).translate(x, h / 2 - 0.5, z);
      mesas.push(g2);
      circles.push([x, z, rad + 4]);
      n++;
    }
    if (mesas.length) add(mergeGeos(mesas), rockMat, true);
  }
  if (theme.props === 'palms') {
    const list = [];
    scatter(380, 5, 220, 4, (x, z, r) =>
      list.push({ x, z, r, s: R(0.8, 1.35), c: shade(R(0.2, 0.3), 0.3, R(0.75, 0.95)) }),
    );
    const seg = [];
    let tx = 0,
      ty = 0;
    for (let k = 0; k < 7; k++) {
      // open, and a little longer than the step between rings, so each overlaps the next where the trunk bends
      // (caps hid the gap, at 12 triangles a ring)
      const c = new THREE.CylinderGeometry(0.26 - k * 0.015, (k ? 0.3 : 0.4) - k * 0.015, 1.7, 6, 1, true);
      c.rotateZ(-k * 0.06);
      c.translate(tx, ty + 0.75, 0);
      seg.push(tint(c, k % 2 ? '#8a6a48' : '#7a5c3e'));
      tx += Math.sin(k * 0.06) * 1.5 + 0.12;
      ty += Math.cos(k * 0.06) * 1.5;
    }
    // a coconut palm's frond, as real ones arch (they were flattened cones): a midrib that rises out of the
    // crown and bends over and down, carrying a blade of leaflets that hang either side of it (an upside-down
    // V), widest a third of the way out, ragged at the edge where the leaflet tips are, paler along the rib
    const frond = (len, lift, bend, col, ribCol) => {
      const N = 5,
        pos = [],
        colr = [];
      const cA = new THREE.Color(col),
        cR = new THREE.Color(ribCol);
      let x = 0,
        y = 0;
      const pts = [[0, 0, 0]];
      for (let i = 1; i <= N; i++) {
        const t = i / N,
          a = lift - bend * t * t;
        x += Math.cos(a) * (len / N);
        y += Math.sin(a) * (len / N);
        const w = 0.85 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (i % 2 ? 1 : 0.72) + 0.04;
        pts.push([x, y, w]);
      }
      const quad = (a, b, c, d, ca, cb, cc, cd) => {
        pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        colr.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd);
      };
      const R0 = cR.toArray(),
        A0 = cA.toArray();
      for (let i = 0; i < N; i++) {
        const [x0, y0, w0] = pts[i],
          [x1, y1, w1] = pts[i + 1];
        for (const sd of [-1, 1]) {
          // the leaflets hang down from the rib, by half their width
          const e0 = [x0, y0 - w0 * 0.5, sd * w0],
            e1 = [x1, y1 - w1 * 0.5, sd * w1];
          quad([x0, y0, 0], [x1, y1, 0], e1, e0, R0, R0, A0, A0);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
      g.computeVertexNormals();
      return g;
    };
    for (let k = 0; k < 9; k++) {
      // an upper ring that still stands up and a lower one that hangs further over
      const up = k % 2 === 0;
      const f = up ? frond(4.6, 0.75, 1.9, '#3f8f38', '#a8b85a') : frond(5, 0.35, 2.1, '#2f7a32', '#94a64e');
      f.rotateY((k / 9) * Math.PI * 2 + (up ? 0 : 0.3));
      seg.push(f.translate(tx, ty, 0));
    }
    // one dead frond hanging down against the trunk, brown, as most real palms carry
    seg.push(
      frond(3.6, -0.9, 0.6, '#7a5a30', '#9a7a48')
        .rotateY(2.2)
        .translate(tx, ty - 0.1, 0),
    );
    // the cluster of coconuts under the crown
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5;
      seg.push(
        tint(
          new THREE.IcosahedronGeometry(0.22, 0)
            .scale(1, 1.15, 1)
            .translate(tx + Math.cos(a) * 0.3, ty - 0.25 - (k % 2) * 0.15, Math.sin(a) * 0.3),
          k % 2 ? '#6a5a26' : '#5a6a2a',
        ),
      );
    }
    placeInst(mergeGeos(seg), vcMat({ roughness: 0.85, flatShading: false, side: THREE.DoubleSide }), list);
  }
  const blinkers = [];
  if (city) {
    const heights = [28, 48, 76, 110];
    const vars = heights.map((h, k) => {
      const g = new THREE.BoxGeometry(1, h, 1).translate(0, h / 2, 0);
      const uv = g.attributes.uv;
      for (let v = 0; v < uv.count; v++) {
        const face = Math.floor(v / 4);
        if (face === 2 || face === 3) uv.setXY(v, 0, 0);
        else uv.setXY(v, uv.getX(v) * 2.5, uv.getY(v) * (h / 8));
      }
      const t = TX.windowsTex(30 + k, true);
      const m = new THREE.MeshStandardMaterial({
        map: t,
        emissiveMap: t,
        emissive: 0xffffff,
        emissiveIntensity: 1.15,
        roughness: 0.5,
        metalness: 0.3,
      });
      return { g, m, list: [], farList: [], h };
    });
    const signs = [];
    const neon = ['#ff4fa3', '#4fd3ff', '#ffd23f', '#7cff6b', '#b06bff'];
    const put = (row) => {
      for (let s = 0; s < L; s += row ? 30 : 24)
        for (const side of [-1, 1]) {
          const i = path.idx(s + R(-5, 5));
          const w = R(14, 26),
            dep = R(14, 24),
            off = WALL_O + (row ? R(52, 80) : R(13, 22)) + dep / 2;
          const x = X[i] + SX[i] * side * off,
            z = Z[i] + SZ[i] * side * off;
          if (!clearOf(x, z, Math.max(w, dep) * 0.55)) continue;
          const v = vars[row ? 1 + Math.floor(rnd() * 3) : Math.floor(rnd() * 3)];
          const r = Math.atan2(TXa[i], TZa[i]);
          v.list.push({ x, z, r, s: 1, sx: dep, sy: 1, sz: w });
          circles.push([x, z, Math.max(w, dep) * 0.6]);
          if (!row && rnd() < 0.55)
            signs.push({
              x: x - SX[i] * side * (dep / 2 + 0.3),
              z: z - SZ[i] * side * (dep / 2 + 0.3),
              y: R(6, v.h * 0.55),
              r,
              w: w * R(0.4, 0.8),
              c: col(neon[Math.floor(rnd() * neon.length)]),
            });
          if (v.h > 70 && rnd() < 0.6) blinkers.push([x, v.h + 0.6, z]);
        }
    };
    put(0);
    put(1);
    for (let k = 0; k < 160; k++) {
      const a = R(0, Math.PI * 2),
        d = ext + R(250, 900),
        x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d;
      vars[3].farList.push({ x, z, r: a, s: 1, sx: R(20, 40), sz: R(20, 40), sy: R(0.6, 2) });
    }
    for (const v of vars) {
      // boxes are cheap to draw: one instanced mesh per kind beats patches (fewer draw calls)
      placeInst(v.g, v.m, v.list, { cell: 1e5 });
      placeInst(v.g, v.m, v.farList, { cell: 1e5, far: true, shadow: false });
    }
    if (signs.length) {
      const im = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.3, 2.4, 1),
        new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
        signs.length,
      );
      signs.forEach((sg, k) => {
        im.setMatrixAt(
          k,
          m4.compose(ps.set(sg.x, sg.y, sg.z), qt.setFromAxisAngle(UP, sg.r), sc.set(1, 1, sg.w)),
        );
        im.setColorAt(k, sg.c);
      });
      scene.add(im);
    }
  }
  let blink = null;
  if (blinkers.length) {
    blink = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.6, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false }),
      blinkers.length,
    );
    blinkers.forEach(([x, y, z], k) => blink.setMatrixAt(k, m4.makeTranslation(x, y, z)));
    scene.add(blink);
  }

  /* ---------- distant scenery: rings of hills, peaks, mesas or islands (one mesh each) ---------- */
  const ridgeMeshes = [];
  (look.ridges || []).forEach((Ld, li) => {
    const S = 300,
      prof = PROF[Ld.kind],
      Rn = prof.length,
      sd = Ld.seed * 7.3 + (seed0 % 97);
    const pos = new Float32Array((S + 1) * Rn * 3),
      cl = new Float32Array((S + 1) * Rn * 3),
      idx = [];
    const base = col(Ld.col),
      top = col(Ld.top || Ld.col),
      snowC = col(theme.props === 'pines' ? '#f4f7fb' : '#eef0f6'),
      sand = col('#d9c79a'),
      c = new THREE.Color();
    const [h0, h1] = Ld.h;
    for (let s = 0; s <= S; s++) {
      const a = (s / S) * Math.PI * 2,
        n = ring(a, sd);
      let H;
      if (Ld.kind === 'mesa')
        H = smooth(-0.12, 0.06, n) * (h0 + (h1 - h0) * (0.5 + 0.5 * ring(a, sd + 9, 2)));
      else if (Ld.kind === 'islands') H = Math.pow(Math.max(0, n - 0.18) / 0.82, 0.6) * h1;
      else {
        // broad massifs plus sharp ridged peaks
        const rg = 1 - Math.abs(ring(a * 3, sd + 3, 4));
        H = h0 + (h1 - h0) * (0.45 * (0.5 + 0.5 * n) + 0.55 * Math.pow(rg, 1.6));
      }
      const r0 = ext + Ld.r + 45 * Math.sin(a * 2 + sd) + 25 * Math.sin(a * 5 + sd * 2);
      const snowLine = Ld.snow ? Ld.snow * h1 * (0.9 + 0.2 * ring(a, sd + 4, 3)) : 1e9;
      for (let j = 0; j < Rn; j++) {
        const [rf, hf] = prof[j];
        const crag =
          Ld.kind === 'peaks' && j > 0 && j < Rn - 1 ? 1 + 0.16 * ring(a * 1 + j * 0.7, sd + j * 3, 4) : 1;
        const y0 = Ld.kind === 'islands' ? -4 : 0;
        const y = hf < 0 ? y0 - 6 : y0 + hf * H * crag;
        const rr = r0 + rf * Ld.depth;
        const k = (s * Rn + j) * 3;
        pos[k] = cx + Math.cos(a) * rr;
        pos[k + 1] = y;
        pos[k + 2] = cz + Math.sin(a) * rr;
        const t = Math.min(1, Math.max(0, y / (h1 || 1)));
        c.copy(base).lerp(top, t);
        if (Ld.kind === 'mesa') c.multiplyScalar(0.84 + 0.16 * Math.sin(y * 0.33 + sd)); // strata
        if (Ld.kind === 'islands' && y < 2.5) c.copy(sand);
        if (y > snowLine) c.copy(snowC);
        cl[k] = c.r;
        cl[k + 1] = c.g;
        cl[k + 2] = c.b;
      }
    }
    for (let s = 0; s < S; s++)
      for (let j = 0; j < Rn - 1; j++) {
        const a = s * Rn + j,
          b = (s + 1) * Rn + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = add(
      g,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        flatShading: true,
        side: THREE.DoubleSide,
      }),
      false,
      false,
    );
    m.frustumCulled = false;
    ridgeMeshes.push({ m, far: li > 0 });
  });

  /* ---------- clouds (one mesh of quads round the camera), stars, snowfall ---------- */
  const followers = [];
  let clouds = null;
  if (theme.clouds && look.clouds !== null) {
    const [cTop, cBot, nC] = look.clouds || ['#ffffff', '#c3ccd8', 20];
    const ct = col(cTop),
      cb = col(cBot);
    const pos = [],
      uv = [],
      cl = [],
      idx = [];
    for (let k = 0; k < nC; k++) {
      const a = R(0, Math.PI * 2),
        d = R(520, 900),
        y = R(150, 320),
        w = R(260, 480),
        h = w * R(0.3, 0.38),
        op = R(0.55, 0.92),
        cell = k % 4;
      const ox = Math.cos(a) * d,
        oz = Math.sin(a) * d,
        rx = -Math.sin(a) * (w / 2),
        rz = Math.cos(a) * (w / 2);
      const u0 = (cell % 2) / 2,
        v0 = cell < 2 ? 0.5 : 0;
      const n = pos.length / 3;
      pos.push(
        ox - rx,
        y - h / 2,
        oz - rz,
        ox + rx,
        y - h / 2,
        oz + rz,
        ox - rx,
        y + h / 2,
        oz - rz,
        ox + rx,
        y + h / 2,
        oz + rz,
      );
      uv.push(u0, v0, u0 + 0.5, v0, u0, v0 + 0.5, u0 + 0.5, v0 + 0.5);
      cl.push(cb.r, cb.g, cb.b, op, cb.r, cb.g, cb.b, op, ct.r, ct.g, ct.b, op, ct.r, ct.g, ct.b, op);
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 4));
    g.setIndex(idx);
    clouds = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        map: TX.cloudTex(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      }),
    );
    clouds.frustumCulled = false;
    clouds.renderOrder = -5;
    followers.push(clouds);
    scene.add(clouds);
  }
  if (theme.stars) {
    const pts = [];
    for (let k = 0; k < 1600; k++) {
      const a = R(0, Math.PI * 2),
        e = Math.asin(R(0.06, 1));
      pts.push(Math.cos(a) * Math.cos(e) * 900, Math.sin(e) * 900, Math.sin(a) * Math.cos(e) * 900);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const stars = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 1.6,
        sizeAttenuation: false,
        fog: false,
        transparent: true,
        opacity: 0.85,
      }),
    );
    stars.frustumCulled = false;
    followers.push(stars);
    scene.add(stars);
  }
  let snow = null,
    snowN = 0;
  if (theme.snowfall) {
    snowN = 2200;
    const a = new Float32Array(snowN * 3);
    for (let k = 0; k < snowN; k++) a.set([R(-90, 90), R(0, 60), R(-90, 90)], k * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    snow = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.35,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    snow.frustumCulled = false;
    scene.add(snow);
  }

  /* ---------- boost pads and coins ---------- */
  const chev = TX.chevronTex();
  const padMat = new THREE.MeshBasicMaterial({
    map: chev,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  if (path.pads.length) {
    const pads = path.pads.map((p) => {
      const o = path.at(p.s);
      const g = new THREE.PlaneGeometry(4.2, 10).rotateX(-Math.PI / 2);
      const basis = new THREE.Matrix4().makeBasis(
        new V3(-o.sx, 0, -o.sz),
        UP,
        new V3(o.tx, 0, o.tz).normalize(),
      );
      basis.setPosition(o.x + o.sx * p.lane * HW, o.y + 0.1, o.z + o.sz * p.lane * HW);
      return g.applyMatrix4(basis);
    });
    add(mergeGeos(pads), padMat, false, false);
  }
  const coinList = path.coins.map((c) => {
    const o = path.at(c.s);
    return {
      pos: new V3(o.x + o.sx * c.lane * HW, o.y + HOVER + 0.25, o.z + o.sz * c.lane * HW),
      yaw: Math.atan2(o.tx, o.tz),
      on: true,
    };
  });
  const coinMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 0.24, 20).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xffc933, metalness: 1, roughness: 0.22, emissive: 0x4a2c00 }),
    Math.max(1, coinList.length),
  );
  coinMesh.count = coinList.length;
  coinMesh.castShadow = true;
  scene.add(coinMesh);

  /* ---------- quality ---------- */
  let level = q.level || (!q.shadow ? 'low' : q.props >= 0.95 ? 'high' : 'medium');
  if (!LEVELS[level]) level = 'high';
  let lv = LEVELS[level];
  /** 'low' | 'medium' | 'high': shadows, prop density and far detail (clouds, far trees, far ridges). */
  function setQuality(name) {
    if (!LEVELS[name]) name = name === 'auto' ? 'high' : 'medium';
    level = name;
    lv = LEVELS[name];
    sun.castShadow = lv.shadow > 0;
    if (lv.shadow) {
      if (sun.shadow.mapSize.x !== lv.shadow) {
        sun.shadow.mapSize.set(lv.shadow, lv.shadow);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
      }
      Object.assign(sun.shadow.camera, { left: -lv.ext, right: lv.ext, top: lv.ext, bottom: -lv.ext });
      sun.shadow.camera.updateProjectionMatrix();
    }
    for (const p of props) {
      p.im.count = Math.round(p.n * (p.far ? Math.min(1, lv.dens + 0.2) : lv.dens));
      p.im.visible = p.im.count > 0 && (!p.far || lv.far);
    }
    for (const r of ridgeMeshes) r.m.visible = !r.far || lv.far;
    if (clouds) clouds.visible = lv.clouds && q.clouds !== false;
    if (snow) snow.geometry.setDrawRange(0, Math.round(snowN * lv.snow));
  }
  setQuality(level);

  /* ---------- per-frame ---------- */
  let t = 0;
  const camFwd = new V3(0, 0, 1),
    ctr = new V3();
  let cam = null;
  const update = (dt, camera) => {
    t += dt;
    cam = camera;
    sky.position.copy(camera.position);
    for (const f of followers) f.position.copy(camera.position);
    chev.offset.y = (chev.offset.y + dt * 1.8) % 1;
    for (const w of waters) {
      const n = w.normalMap;
      n.offset.x = (n.offset.x + dt * 0.012) % 1;
      n.offset.y = (n.offset.y + dt * 0.008) % 1;
    }
    flagT.value = lv.flags ? t : 0;
    for (const e of exits) {
      const d = Math.hypot(camera.position.x - e.x, camera.position.y - e.y, camera.position.z - e.z);
      e.mat.opacity = 0.75 * smooth(5, 45, d);
      e.mesh.visible = e.mat.opacity > 0.01;
    }
    for (let k = 0; k < coinList.length; k++) {
      const c = coinList[k];
      m4.compose(c.pos, qt.setFromAxisAngle(UP, c.yaw + t * 3), sc.setScalar(c.on ? 1 : 0));
      coinMesh.setMatrixAt(k, m4);
    }
    coinMesh.instanceMatrix.needsUpdate = true;
    if (blink) blink.visible = t % 1.6 < 0.8;
    if (snow) {
      snow.position.set(Math.round(camera.position.x), camera.position.y - 20, Math.round(camera.position.z));
      const a = snow.geometry.attributes.position.array,
        n = snow.geometry.drawRange.count === Infinity ? a.length : snow.geometry.drawRange.count * 3;
      for (let k = 0; k < n; k += 3) {
        a[k + 1] -= dt * 6;
        a[k] += Math.sin(t + k) * dt * 0.8;
        if (a[k + 1] < 0) a[k + 1] += 60;
      }
      snow.geometry.attributes.position.needsUpdate = true;
    }
  };
  // the sun (and its shadow box) follows the jet: centred a little ahead of it, snapped to whole texels
  const follow = (p) => {
    ctr.copy(p);
    if (cam) {
      cam.getWorldDirection(camFwd);
      camFwd.y = 0;
      if (camFwd.lengthSq() > 1e-6) ctr.addScaledVector(camFwd.normalize(), lv.ext * 0.45);
    }
    if (lv.shadow) {
      const texel = (2 * lv.ext) / lv.shadow,
        a = Math.round(ctr.dot(lsX) / texel) * texel,
        b = Math.round(ctr.dot(lsY) / texel) * texel,
        c = ctr.dot(sunDir);
      ctr.set(0, 0, 0).addScaledVector(lsX, a).addScaledVector(lsY, b).addScaledVector(sunDir, c);
    }
    sun.target.position.copy(ctr);
    sun.position.copy(ctr).addScaledVector(sunDir, 260);
  };
  const setStartLights = (n, go) => {
    const lights = startLights[0],
      c = new THREE.Color();
    for (let k = 0; k < 5; k++) {
      const on = go || k < n;
      lights.setColorAt(k, c.setHex(go ? 0x3dff6e : on ? 0xff2a1a : 0x2a0606));
    }
    lights.instanceColor.needsUpdate = true;
  };
  return {
    scene,
    sun,
    hemi,
    base: { sun: sunI, hemi: hemiDef[2] },
    update,
    follow,
    setStartLights,
    setQuality,
    get quality() {
      return level;
    },
    rebuildEnv,
    coins: {
      list: coinList,
      hide: (k) => (coinList[k].on = false),
      showAll: () => coinList.forEach((c) => (c.on = true)),
    },
    dispose: () => {
      disposeTree(scene);
      freeEnv(scene.environment);
      if (sun.shadow.map) sun.shadow.map.dispose(); // the shadow map's render target is not freed by three
      sun.shadow.map = null;
    },
  };
}

/** Free a PMREM environment map completely: its render target (framebuffer included), not just the texture. */
export function freeEnv(tex) {
  if (!tex) return;
  if (tex.userData && tex.userData.rt) tex.userData.rt.dispose();
  else tex.dispose();
}
