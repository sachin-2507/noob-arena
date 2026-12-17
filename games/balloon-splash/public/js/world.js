/* The lakeside town: sky, lighting, terrain, collision boxes and buildings. */

/* ================= sky, light ================= */
const FOG = new THREE.Color(0xa6c9e6);
scene.fog = new THREE.Fog(FOG, 90, 430);
const sunDir = new V3(0.55, 0.72, 0.32).normalize();
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: { uSun: { value: sunDir }, uHor: { value: FOG }, uTop: { value: new THREE.Color(0x0c3a95) } },
  vertexShader:
    'varying vec3 vP;void main(){vP=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader:
    'uniform vec3 uSun,uHor,uTop;varying vec3 vP;void main(){float h=vP.y;vec3 c=mix(uHor,uTop,pow(clamp(h,0.,1.),.5));c=mix(c,uHor*.8,clamp(-h*3.,0.,1.));float s=max(dot(vP,uSun),0.);c+=vec3(1.,.9,.7)*(pow(s,1200.)*30.+pow(s,10.)*.3);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}',
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), skyMat);
sky.frustumCulled = false;
scene.add(sky);
{
  const pm = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene();
  const em = skyMat.clone();
  em.uniforms = {
    uSun: { value: new V3(0, -1, 0) },
    uHor: { value: FOG.clone().multiplyScalar(0.75) },
    uTop: { value: new THREE.Color(0x0c3a95).multiplyScalar(0.75) },
  };
  es.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), em));
  const gr = new THREE.Mesh(
    new THREE.CircleGeometry(90, 24),
    new THREE.MeshBasicMaterial({ color: 0x2a3a1a }),
  );
  gr.rotation.x = -Math.PI / 2;
  gr.position.y = -8;
  es.add(gr);
  scene.environment = pm.fromScene(es, 0.03).texture;
}
const sun = new THREE.DirectionalLight(0xfff0dc, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x4d5a32, 0.45));

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (rep) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
  }
  return t;
}

/* ================= terrain ================= */
const W = 170,
  WATER_Y = -0.8,
  LAKE = { x: 78, z: 62, r: 30 },
  TOWN = { x: -20, z: -20 };
function terrainH(x, z) {
  let h =
    1.6 * Math.sin(x * 0.029 + 0.5) * Math.cos(z * 0.025) +
    0.7 * Math.sin(x * 0.071 + 1.3) * Math.sin(z * 0.066 + 0.4) +
    0.25 * Math.sin(x * 0.19 + z * 0.15) +
    0.4;
  const tx = Math.abs(x - TOWN.x + 15),
    tz = Math.abs(z - TOWN.z + 15);
  h *= 1 - 0.95 * sstep(84, 60, Math.max(tx, tz));
  const ld = Math.hypot(x - LAKE.x, z - LAKE.z);
  h = lerp(h, -2.1, sstep(LAKE.r + 9, LAKE.r - 7, ld));
  const e = Math.max(Math.abs(x), Math.abs(z)) - (W - 32);
  if (e > 0) h += e * e * 0.006 + e * 0.22;
  return h;
}
function tNormal(x, z, o) {
  const e = 0.4;
  return o
    .set(terrainH(x - e, z) - terrainH(x + e, z), 2 * e, terrainH(x, z - e) - terrainH(x, z + e))
    .normalize();
}
const isWater = (x, z) => terrainH(x, z) < WATER_Y;
function roadD(x, z) {
  const u = x - TOWN.x,
    v = z - TOWN.z;
  if (u < -79 || u > 49 || v < -79 || v > 49) return 99;
  const m = (s) => Math.abs((((s % 30) + 30) % 30) - 15);
  return Math.min(m(u), m(v));
}
{
  const S = 2 * W + 80,
    N = MOBILE ? 160 : 230,
    g = new THREE.PlaneGeometry(S, S, N, N);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position,
    cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      h = terrainH(x, z);
    p.setY(i, h);
    const n =
      Math.sin(x * 0.31) * Math.sin(z * 0.27) * 0.5 +
      Math.sin(x * 0.93 + z * 0.71) * 0.3 +
      Math.sin(x * 0.05 - z * 0.04) * 0.4;
    let r, gg, b;
    const rd = roadD(x, z),
      u = x - TOWN.x,
      v = z - TOWN.z;
    if (h < WATER_Y + 0.45) {
      r = 0.36;
      gg = 0.29;
      b = 0.17;
    } else if (rd < 3.2) {
      r = gg = b = 0.04 + (rd > 2.9 ? 0.12 : 0);
    } else if (Math.abs(u) < 12 && Math.abs(v) < 12) {
      r = 0.33;
      gg = 0.3;
      b = 0.27;
    } else if (rd < 5) {
      r = 0.25;
      gg = 0.24;
      b = 0.22;
    } else if (h > 5) {
      r = 0.14;
      gg = 0.17;
      b = 0.08;
    } else {
      r = 0.085 + n * 0.02;
      gg = 0.2 + n * 0.045;
      b = 0.045;
    }
    cols[i * 3] = r;
    cols[i * 3 + 1] = gg;
    cols[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const tex = canvasTex(
    256,
    256,
    (c, w, h) => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 12000; i++) {
        const v = (205 + rng() * 50) | 0;
        c.fillStyle = `rgb(${v},${v},${v})`;
        c.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 4);
      }
    },
    150,
  );
  const m = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.95 }),
  );
  m.receiveShadow = true;
  scene.add(m);
}
const water = (() => {
  const s = LAKE.r * 2 + 26,
    g = new THREE.PlaneGeometry(s, s, 40, 40);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(
    g,
    new THREE.MeshPhysicalMaterial({
      color: 0x0f5a78,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.84,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    }),
  );
  m.position.set(LAKE.x, WATER_Y, LAKE.z);
  m.receiveShadow = true;
  scene.add(m);
  m.userData.base = Float32Array.from(g.attributes.position.array);
  return m;
})();

/* ================= colliders ================= */
const boxes = [],
  grid = new Map(),
  GS = 16,
  EMPTY = [];
const gk = (i, j) => (i + 64) * 256 + (j + 64);
function addCollider(x0, y0, z0, x1, y1, z1) {
  const b = { min: new V3(x0, y0, z0), max: new V3(x1, y1, z1), off: false };
  boxes.push(b);
  for (let i = Math.floor((x0 - 1) / GS); i <= Math.floor((x1 + 1) / GS); i++)
    for (let j = Math.floor((z0 - 1) / GS); j <= Math.floor((z1 + 1) / GS); j++) {
      const k = gk(i, j);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(b);
    }
  return b;
}
const near = (x, z) => grid.get(gk(Math.floor(x / GS), Math.floor(z / GS))) || EMPTY;
function groundAt(x, z, y) {
  let g = terrainH(x, z);
  for (const b of near(x, z)) {
    if (b.off) continue;
    if (
      x > b.min.x - 0.05 &&
      x < b.max.x + 0.05 &&
      z > b.min.z - 0.05 &&
      z < b.max.z + 0.05 &&
      b.max.y <= y + 0.5 &&
      b.max.y > g
    )
      g = b.max.y;
  }
  return g;
}
function sphereBox(p, r, b, n) {
  const cx = clamp(p.x, b.min.x, b.max.x),
    cy = clamp(p.y, b.min.y, b.max.y),
    cz = clamp(p.z, b.min.z, b.max.z);
  const dx = p.x - cx,
    dy = p.y - cy,
    dz = p.z - cz,
    d2 = dx * dx + dy * dy + dz * dz;
  if (d2 > r * r) return -1;
  if (d2 > 1e-9) {
    const d = Math.sqrt(d2);
    n.set(dx / d, dy / d, dz / d);
    return r - d;
  }
  const o = [p.x - b.min.x, b.max.x - p.x, p.y - b.min.y, b.max.y - p.y, p.z - b.min.z, b.max.z - p.z];
  let mi = 0;
  for (let i = 1; i < 6; i++) if (o[i] < o[mi]) mi = i;
  n.set(0, 0, 0);
  n[['x', 'x', 'y', 'y', 'z', 'z'][mi]] = mi % 2 ? 1 : -1;
  return o[mi] + r;
}
function segBox(o, d, len, b) {
  let t0 = 0,
    t1 = len;
  for (const a of ['x', 'y', 'z']) {
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < b.min[a] || o[a] > b.max[a]) return Infinity;
    } else {
      let ta = (b.min[a] - o[a]) / d[a],
        tb = (b.max[a] - o[a]) / d[a];
      if (ta > tb) {
        const q = ta;
        ta = tb;
        tb = q;
      }
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 > t1) return Infinity;
    }
  }
  return t0;
}
function rayBoxes(o, d, len) {
  let best = len;
  for (const b of boxes) {
    if (b.off) continue;
    const t = segBox(o, d, best, b);
    if (t < best) best = t;
  }
  return best;
}
const _ld = new V3();
function los(a, b) {
  _ld.subVectors(b, a);
  const len = _ld.length();
  if (len < 0.01) return true;
  _ld.divideScalar(len);
  if (rayBoxes(a, _ld, len) < len - 0.05) return false;
  for (let s = 0.15; s < 1; s += 0.15) {
    const x = a.x + (b.x - a.x) * s,
      y = a.y + (b.y - a.y) * s,
      z = a.z + (b.z - a.z) * s;
    if (y < terrainH(x, z) + 0.1) return false;
  }
  return true;
}
function aimPoint(o, d, max, out) {
  let t = rayBoxes(o, d, max);
  for (let s = 0.5; s < t; s += 0.5) {
    const x = o.x + d.x * s,
      y = o.y + d.y * s,
      z = o.z + d.z * s;
    if (y < terrainH(x, z) || (y < WATER_Y && isWater(x, z))) {
      t = s;
      break;
    }
  }
  return out.copy(o).addScaledVector(d, t);
}
function spotFree(x, z, r) {
  if (terrainH(x, z) < WATER_Y + 0.3 || Math.abs(x) > W - 36 || Math.abs(z) > W - 36) return false;
  for (const b of boxes)
    if (!b.off && x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r) return false;
  return true;
}
function randSpot(r = 1.5, filter) {
  for (let i = 0; i < 300; i++) {
    const x = rand(-W + 40, W - 40),
      z = rand(-W + 40, W - 40);
    if (spotFree(x, z, r) && (!filter || filter(x, z))) return new V3(x, terrainH(x, z), z);
  }
  return new V3(TOWN.x + 20, terrainH(TOWN.x + 20, TOWN.z), TOWN.z);
}

/* ================= town ================= */
function facade(wall) {
  return canvasTex(128, 128, (c) => {
    c.fillStyle = wall;
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 600; i++) {
      c.fillStyle = `rgba(0,0,0,${rng() * 0.07})`;
      c.fillRect(rng() * 128, rng() * 128, 2, 2);
    }
    c.fillStyle = 'rgba(0,0,0,.18)';
    c.fillRect(26, 100, 78, 6);
    c.fillStyle = '#f4f1ea';
    c.fillRect(30, 24, 68, 76);
    c.fillStyle = '#e6e1d6';
    c.fillRect(26, 98, 76, 5);
    const g = c.createLinearGradient(34, 28, 96, 98);
    g.addColorStop(0, '#a9cbe4');
    g.addColorStop(0.45, '#33587d');
    g.addColorStop(1, '#1a334d');
    c.fillStyle = g;
    c.fillRect(35, 29, 58, 66);
    c.fillStyle = '#f4f1ea';
    c.fillRect(62, 29, 4, 66);
    c.fillRect(35, 58, 58, 4);
    c.fillStyle = 'rgba(255,255,255,.2)';
    c.beginPath();
    c.moveTo(35, 72);
    c.lineTo(72, 29);
    c.lineTo(82, 29);
    c.lineTo(35, 84);
    c.fill();
  });
}
const WALLS = ['#e9dcc4', '#d98d6c', '#f3f0ea', '#a5c7dc', '#e8c56f', '#c9a6c6', '#bdd29e', '#f0b7a4'];
const facades = WALLS.map(facade);
const roofMat = new THREE.MeshStandardMaterial({ color: 0x5b5f66, roughness: 0.9 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.8 });
const acMat = new THREE.MeshStandardMaterial({ color: 0xb9bec6, roughness: 0.5, metalness: 0.4 });
const awnCols = [0xe63946, 0x2a9d8f, 0x3a86ff, 0xffbe0b, 0xff6b9a];
const roofTops = [];
function texFor(base, rx, ry) {
  const t = base.clone();
  t.needsUpdate = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(Math.max(1, Math.round(rx)), Math.max(1, Math.round(ry)));
  return t;
}
function building(cx, cz, w, d, h) {
  let base = Infinity;
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [0, 0],
  ])
    base = Math.min(base, terrainH(cx + (a * w) / 2, cz + (b * d) / 2));
  base -= 0.4;
  const fi = Math.floor(rng() * facades.length);
  const mx = new THREE.MeshStandardMaterial({ map: texFor(facades[fi], d / 4, h / 3.2), roughness: 0.85 }),
    mz = new THREE.MeshStandardMaterial({ map: texFor(facades[fi], w / 4, h / 3.2), roughness: 0.85 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [mx, mx, roofMat, roofMat, mz, mz]);
  m.position.set(cx, base + h / 2, cz);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.35, d + 0.4), trimMat);
  r.position.set(cx, base + h + 0.17, cz);
  r.castShadow = r.receiveShadow = true;
  scene.add(r);
  for (let i = 0; i < randi(0, 2); i++) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.1), acMat);
    a.position.set(cx + rand(-w / 3, w / 3), base + h + 0.8, cz + rand(-d / 3, d / 3));
    a.castShadow = true;
    scene.add(a);
  }
  if (rng() < 0.6) {
    const side = rng() < 0.5 ? 1 : -1,
      ax = rng() < 0.5;
    const aw = new THREE.Mesh(
      new THREE.BoxGeometry(ax ? w * 0.6 : 1.6, 0.12, ax ? 1.6 : d * 0.6),
      new THREE.MeshStandardMaterial({ color: pick(awnCols), roughness: 0.7 }),
    );
    aw.position.set(cx + (ax ? 0 : side * (w / 2 + 0.8)), base + 3, cz + (ax ? side * (d / 2 + 0.8) : 0));
    aw.rotation[ax ? 'x' : 'z'] = side * (ax ? 0.25 : -0.25);
    aw.castShadow = true;
    scene.add(aw);
  }
  addCollider(cx - w / 2, base, cz - d / 2, cx + w / 2, base + h + 0.35, cz + d / 2);
  roofTops.push(new V3(cx, base + h + 0.35, cz));
}
for (let i = -2; i <= 1; i++)
  for (let j = -2; j <= 1; j++) {
    if (i === 0 && j === 0) continue;
    if (rng() < 0.1) continue;
    const cx = TOWN.x + i * 30 + rand(-2, 2),
      cz = TOWN.z + j * 30 + rand(-2, 2);
    if (rng() < 0.35) {
      building(cx - 5.5, cz + rand(-2, 2), rand(8, 10), rand(10, 16), pick([4.2, 7.4, 7.4]));
      building(cx + 6, cz + rand(-2, 2), rand(8, 10), rand(10, 16), pick([4.2, 7.4, 10.6]));
    } else building(cx, cz, rand(12, 19), rand(12, 19), pick([4.2, 7.4, 7.4, 10.6, 13.8]));
  }
const FTN = new V3(TOWN.x, terrainH(TOWN.x, TOWN.z), TOWN.z);
/* The town-square fountain as real ones are built (it was four boxes, a cylinder and a flat bowl): a square
   basin with a plinth and an overhanging moulded coping, capped piers at its corners, a turned baluster
   pedestal and a lathe-turned bowl holding water, a streaked sheet of water spilling from the bowl's lip
   and scrolling down as it falls, foam where it lands, and a jet on top. The stone is one mesh; the colliders
   are as before */
// the falling sheet's streaks (main.js scrolls them down)
const ftnSheetTex = canvasTex(
  64,
  128,
  (c, w, h) => {
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * w,
        wd = 1 + Math.random() * 2.5;
      let y = -Math.random() * h;
      while (y < h) {
        const len = 10 + Math.random() * 50;
        c.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.5})`;
        c.fillRect(x, y, wd, len);
        y += len + Math.random() * 14;
      }
    }
  },
  1,
);
ftnSheetTex.repeat.set(5, 1);
{
  // dark on purpose, like the concrete: this sun turned the old pale stone white
  const stone = new THREE.MeshStandardMaterial({ color: 0x4f4a43, roughness: 0.85 });
  const y = FTN.y;
  const B = (w, h, d, x, yy, z) => new THREE.BoxGeometry(w, h, d).translate(x, yy, z);
  const parts = [];
  for (const [x, z, w, d] of [
    [0, -4, 8.6, 0.6],
    [0, 4, 8.6, 0.6],
    [-4, 0, 0.6, 8.6],
    [4, 0, 0.6, 8.6],
  ]) {
    // a run of wall, built along x and turned for the runs along z
    const len = Math.max(w, d),
      th = Math.min(w, d),
      run = (dl, h, dt, yy) =>
        B(len + dl, h, th + dt, 0, 0, 0)
          .rotateY(w > d ? 0 : Math.PI / 2)
          .translate(x, yy, z);
    parts.push(
      run(0, 0.6, 0, 0.3), // the wall
      run(0.2, 0.12, 0.2, 0.06), // the plinth
      run(0.16, 0.09, 0.24, 0.645), // the coping, overhanging both faces
      run(0.1, 0.05, 0.16, 0.715), // its upper step
    );
    addCollider(
      FTN.x + x - w / 2,
      y - 0.5,
      FTN.z + z - d / 2,
      FTN.x + x + w / 2,
      y + 0.75,
      FTN.z + z + d / 2,
    );
  }
  // capped piers at the corners
  for (const x of [-4, 4])
    for (const z of [-4, 4]) parts.push(B(0.8, 0.95, 0.8, x, 0.475, z), B(0.92, 0.1, 0.92, x, 1.0, z));
  const lathe = (pts, seg) =>
    new THREE.LatheGeometry(
      pts.map(([r, h]) => new THREE.Vector2(r, h)),
      seg,
    );
  // the pedestal: a turned baluster from a square-ish base up to the bowl
  parts.push(
    B(1.3, 0.3, 1.3, 0, 0.15, 0),
    lathe(
      [
        [0.58, 0.3],
        [0.58, 0.42],
        [0.46, 0.5],
        [0.4, 0.8],
        [0.5, 1.15],
        [0.44, 1.45],
        [0.3, 1.75],
        [0.27, 2.05],
        [0.38, 2.15],
        [0.38, 2.25],
        [0.3, 2.3],
      ],
      18,
    ),
    // the bowl: up its underside to a rolled lip, then down inside to the water
    lathe(
      [
        [0.3, 2.3],
        [0.7, 2.38],
        [1.25, 2.55],
        [1.62, 2.72],
        [1.7, 2.82],
        [1.64, 2.88],
        [1.5, 2.86],
        [1.45, 2.75],
        [0, 2.72],
      ],
      28,
    ),
    // a finial in the bowl that the top jet rises from
    lathe(
      [
        [0.22, 2.72],
        [0.16, 2.95],
        [0.2, 3.05],
        [0.08, 3.2],
        [0.0, 3.25],
      ],
      12,
    ),
  );
  const st = new THREE.Mesh(mergeFlat(parts), stone);
  st.position.copy(FTN);
  st.castShadow = st.receiveShadow = true;
  scene.add(st);
  addCollider(FTN.x - 0.5, y - 0.5, FTN.z - 0.5, FTN.x + 0.5, y + 2.6, FTN.z + 0.5);
  const fw = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 7.4),
    new THREE.MeshPhysicalMaterial({
      color: 0x2a7fa0,
      roughness: 0.05,
      transparent: true,
      opacity: 0.8,
      clearcoat: 1,
    }),
  );
  fw.rotation.x = -Math.PI / 2;
  fw.position.set(FTN.x, y + 0.5, FTN.z);
  scene.add(fw);
  // water standing in the bowl
  const bw = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28).rotateX(-Math.PI / 2), fw.material);
  bw.position.set(FTN.x, y + 2.8, FTN.z);
  scene.add(bw);
  // the sheet spilling from the bowl's lip, flaring as it falls into the basin, and the foam where it lands
  const sheet = new THREE.Mesh(
    new THREE.CylinderGeometry(1.72, 1.85, 2.84 - 0.5, 40, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xdff3ff,
      map: ftnSheetTex,
      roughness: 0.1,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  sheet.position.set(FTN.x, y + (2.84 + 0.5) / 2, FTN.z);
  scene.add(sheet);
  const foam = new THREE.Mesh(
    new THREE.RingGeometry(1.65, 2.3, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: canvasTex(128, 32, (c, w, h) => {
        for (let i = 0; i < 500; i++) {
          c.fillStyle = `rgba(255,255,255,${Math.random() * 0.6})`;
          c.beginPath();
          c.arc(Math.random() * w, Math.random() * h, 0.5 + Math.random() * 2, 0, 7);
          c.fill();
        }
      }),
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    }),
  );
  foam.position.set(FTN.x, y + 0.51, FTN.z);
  scene.add(foam);
}
// dark on purpose: this scene's sun is strong (2.4 under ACES), so a mid grey washed out to white
const concrete = new THREE.MeshStandardMaterial({ color: 0x3e3c38, roughness: 0.92, vertexColors: true });
const woodTex = canvasTex(128, 128, (c) => {
  c.fillStyle = '#a8743f';
  c.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    c.fillStyle = '#8a5a2c';
    c.fillRect(0, y, 128, 3);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(60,30,10,${rng() * 0.25})`;
      c.fillRect(rng() * 128, y + rng() * 30, 20 + rng() * 40, 1);
    }
  }
  c.strokeStyle = '#6b4420';
  c.lineWidth = 8;
  c.strokeRect(4, 4, 120, 120);
  c.beginPath();
  c.moveTo(8, 8);
  c.lineTo(120, 120);
  c.stroke();
});
const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85 });
/* Concrete cover, as real Jersey barriers are (they were plain slabs): a wide foot, a short steep kerb face,
   a sloped lower face and a near-vertical upper face up to a narrow top, cast in ~2.5 m sections with a
   chamfered gap at each joint. All of them, and all the crates, are merged into one mesh per material
   (they were a mesh, and a draw call, each). */
const JERSEY = (() => {
  const sh = new THREE.Shape();
  const half = [
    [0.3, -0.13],
    [0.3, 0.1],
    [0.19, 0.34],
    [0.11, 1.08],
    [0.08, 1.13],
  ];
  sh.moveTo(-half[0][0], half[0][1]);
  for (const [x, y] of half.slice(1)) sh.lineTo(-x, y);
  for (let i = half.length - 1; i >= 0; i--) sh.lineTo(half[i][0], half[i][1]);
  return sh;
})();
function jerseyRun(len) {
  const n = Math.max(1, Math.round(len / 2.5)),
    seg = len / n,
    parts = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.ExtrudeGeometry(JERSEY, {
      depth: seg - 0.1,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 1,
    });
    g.translate(0, 0, -len / 2 + i * seg + 0.03);
    // grime: road dirt darkens the foot and fades out up the face, and each cast section is a slightly
    // different grey
    const gp = g.attributes.position,
      col = new Float32Array(gp.count * 3),
      tint = 0.92 + rng() * 0.1;
    for (let k = 0; k < gp.count; k++) {
      const t = Math.min(1, Math.max(0, (gp.getY(k) + 0.13) / 0.6));
      const v = tint * (0.5 + 0.5 * t * t * (3 - 2 * t));
      col.set([v, v * 0.98, v * 0.95], k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  return parts;
}
const coverGeos = { concrete: [], wood: [] };
function mergeFlat(list) {
  let n = 0;
  const flat = list.map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    n += f.attributes.position.count;
    return f;
  });
  const out = new THREE.BufferGeometry();
  const names = [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ];
  if (flat.every((f) => f.attributes.color)) names.push(['color', 3]);
  for (const [name, size] of names) {
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const f of flat) {
      arr.set(f.attributes[name].array, o);
      o += f.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  return out;
}
for (let n = 0, tries = 0; n < 55 && tries < 900; tries++) {
  const inTown = rng() < 0.6,
    x = inTown ? TOWN.x + rand(-75, 45) : rand(-W + 45, W - 45),
    z = inTown ? TOWN.z + rand(-75, 45) : rand(-W + 45, W - 45);
  if (!spotFree(x, z, 3)) continue;
  if (roadD(x, z) < 3.3 && rng() < 0.7) continue;
  const y = terrainH(x, z);
  if (rng() < 0.55) {
    const l = rand(4, 7),
      ax = rng() < 0.5,
      w = ax ? l : 0.5,
      d = ax ? 0.5 : l;
    for (const g of jerseyRun(l)) {
      if (ax) g.rotateY(Math.PI / 2); // the run lies along x
      coverGeos.concrete.push(g.translate(x, y, z));
    }
    addCollider(x - w / 2, y - 0.5, z - d / 2, x + w / 2, y + 1.13, z + d / 2);
  } else {
    const s = 1.3,
      k = randi(1, 2);
    for (let i = 0; i < k; i++)
      coverGeos.wood.push(
        new THREE.BoxGeometry(s, s, s).rotateY(i * 0.3).translate(x, y + s / 2 + i * s - 0.05, z),
      );
    addCollider(
      x - s / 2 - 0.1,
      y - 0.5,
      z - s / 2 - 0.1,
      x + s / 2 + 0.1,
      y + s * k - 0.05,
      z + s / 2 + 0.1,
    );
  }
  n++;
}
for (const [key, mat] of [
  ['concrete', concrete],
  ['wood', woodMat],
]) {
  if (!coverGeos[key].length) continue;
  const m = new THREE.Mesh(mergeFlat(coverGeos[key]), mat);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}
{
  const spots = [];
  for (let t = 0; t < 2000 && spots.length < 120; t++) {
    const x = rand(-W + 30, W - 30),
      z = rand(-W + 30, W - 30);
    const u = x - TOWN.x,
      v = z - TOWN.z;
    const town = u > -80 && u < 50 && v > -80 && v < 50;
    if (town && rng() < 0.8) continue;
    if (!spotFree(x, z, 1.6) || roadD(x, z) < 4) continue;
    spots.push([x, z]);
  }
  // an oak, as in a real park (it was a cylinder under four smooth balls): a short thick grey-brown trunk
  // with a flared root base that splits into three limbs, under a broad canopy of lumpy leaf clumps, each
  // lit lighter on top and darker underneath. The trunk is built 5 m tall and scaled evenly per tree
  const trunkG = mergeFlat([
    new THREE.CylinderGeometry(0.2, 0.32, 3.6, 8).translate(0, 1.8, 0),
    new THREE.CylinderGeometry(0.32, 0.52, 0.5, 8).translate(0, 0.25, 0), // root flare
    ...[0, 2.1, 4.2].map((a) =>
      new THREE.CylinderGeometry(0.07, 0.16, 2.2, 6)
        .translate(0, 1.1, 0)
        .rotateZ(0.62)
        .rotateY(a)
        .translate(0, 3.3, 0),
    ),
  ]);
  const NT = spots.length,
    trunk = new THREE.InstancedMesh(
      trunkG,
      // near black on purpose: this scene is lit hot (0x2b241e rendered as light beige), and this reads back as
      // sunlit grey-brown bark, about (115, 102, 88) on screen
      new THREE.MeshStandardMaterial({ color: 0x110d0a, roughness: 0.95 }),
      NT,
    );
  // a leaf clump: a lumpy ball (each corner pushed in or out by a hash of where it sits, so shared
  // corners stay welded), a little flat underneath, shaded light on top to dark below
  const clump = new THREE.IcosahedronGeometry(1, 1);
  {
    const P = clump.attributes.position,
      col = new Float32Array(P.count * 3),
      v = new V3();
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k);
      const h = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453;
      v.multiplyScalar(0.82 + 0.32 * (h - Math.floor(h)));
      if (v.y < 0) v.y *= 0.78;
      P.setXYZ(k, v.x, v.y, v.z);
      const t = 0.42 + 0.68 * THREE.MathUtils.smoothstep(v.y, -0.8, 0.9);
      col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = t;
    }
    clump.setAttribute('color', new THREE.BufferAttribute(col, 3));
    clump.computeVertexNormals();
  }
  const NC = 5,
    fol = new THREE.InstancedMesh(
      clump,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.85,
        flatShading: true,
        vertexColors: true,
      }),
      NT * NC,
    );
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    s = new V3(),
    p = new V3(),
    c = new THREE.Color();
  let fi = 0;
  const e = new THREE.Euler();
  spots.forEach(([x, z], i) => {
    const y = terrainH(x, z),
      h = rand(3.5, 6.5),
      sc = h / 5,
      turn = rand(0, 6.28);
    m.compose(p.set(x, y - 0.2, z), q.setFromEuler(e.set(0, turn, 0)), s.set(sc, sc, sc));
    trunk.setMatrixAt(i, m);
    // one clump crowning the trunk and the rest round it over the ends of the limbs: a broad dome
    for (let k = 0; k < NC; k++) {
      const r = rand(1.5, 2.1) * (k ? 0.9 : 1.2) * (0.8 + 0.2 * sc),
        a = turn + (k - 1) * ((Math.PI * 2) / (NC - 1)) + rand(-0.3, 0.3),
        out = k ? rand(1.9, 2.4) * sc : 0;
      m.compose(
        p.set(x + Math.cos(a) * out, y + h + (k ? rand(-1.0, -0.3) * sc : 0.5 * sc), z + Math.sin(a) * out),
        q.setFromEuler(e.set(rand(0, 3), rand(0, 3), 0)),
        s.set(r, r * 0.8, r),
      );
      fol.setMatrixAt(fi, m);
      c.setRGB(rand(0.06, 0.12), rand(0.2, 0.33), rand(0.03, 0.07));
      fol.setColorAt(fi++, c);
    }
    addCollider(x - 0.3, y - 0.5, z - 0.3, x + 0.3, y + h, z + 0.3);
  });
  trunk.castShadow = fol.castShadow = true;
  fol.receiveShadow = true;
  scene.add(trunk, fol);
  // bushes: lumpy and shaded like the oak clumps (light on top, dark underneath)
  const NB = 180,
    bush = new THREE.InstancedMesh(
      clump.clone(),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9,
        flatShading: true,
        vertexColors: true,
      }),
      NB,
    );
  for (let i = 0; i < NB; i++) {
    let x,
      z,
      t = 0;
    do {
      x = rand(-W + 30, W - 30);
      z = rand(-W + 30, W - 30);
    } while ((!spotFree(x, z, 1) || roadD(x, z) < 4) && ++t < 50);
    const r = rand(0.4, 0.9);
    m.compose(
      p.set(x, terrainH(x, z) + r * 0.3, z),
      q.setFromEuler(e.set(0, rand(0, 6.28), 0)),
      s.set(r * 1.3, r, r * 1.2),
    );
    bush.setMatrixAt(i, m);
    c.setRGB(rand(0.05, 0.1), rand(0.17, 0.28), rand(0.03, 0.06));
    bush.setColorAt(i, c);
  }
  bush.castShadow = true;
  scene.add(bush);
  // lakeshore boulders, as real weathered ones lie (they were tumbled dodecahedra): rounded and irregular,
  // half buried with a flat base, sun-bleached on top with a hint of lichen, darker and damp low down
  const rockG = new THREE.IcosahedronGeometry(1, 1);
  {
    const P = rockG.attributes.position,
      col = new Float32Array(P.count * 3),
      v = new V3();
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k);
      const h = Math.sin(v.x * 41.31 + v.y * 17.17 + v.z * 63.73) * 24634.6345;
      v.multiplyScalar(0.78 + 0.36 * (h - Math.floor(h)));
      if (v.y < -0.1) v.y = -0.1 + (v.y + 0.1) * 0.25; // the buried, flattened base
      P.setXYZ(k, v.x, v.y, v.z);
      const t = THREE.MathUtils.smoothstep(v.y, -0.2, 0.8);
      col[k * 3] = 0.55 + 0.5 * t;
      col[k * 3 + 1] = 0.55 + 0.52 * t; // a touch of green lichen on the sunlit top
      col[k * 3 + 2] = 0.55 + 0.42 * t;
    }
    rockG.setAttribute('color', new THREE.BufferAttribute(col, 3));
    rockG.computeVertexNormals();
  }
  const NR = 46,
    rock = new THREE.InstancedMesh(
      rockG,
      // dark on purpose (the scene is lit hot): reads back as sunlit grey granite, ~(150, 150, 145)
      new THREE.MeshStandardMaterial({
        color: 0x24231f,
        roughness: 0.95,
        flatShading: true,
        vertexColors: true,
      }),
      NR,
    );
  for (let i = 0; i < NR; i++) {
    // keep clear of the trees: a trunk used to grow straight up through a boulder on the shore
    let x,
      z,
      sc,
      t = 0;
    do {
      const a = rng() * 6.28,
        r = LAKE.r + rand(-3, 6);
      x = LAKE.x + Math.cos(a) * r;
      z = LAKE.z + Math.sin(a) * r;
      sc = rand(0.3, 1.1);
    } while (spots.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < sc * 1.5 + 0.7) && ++t < 30);
    m.compose(
      p.set(x, terrainH(x, z) + sc * 0.05, z),
      q.setFromEuler(e.set(rand(-0.15, 0.15), rand(0, 6.28), rand(-0.15, 0.15))),
      s.set(sc * 1.4, sc * rand(0.7, 1), sc * 1.2),
    );
    rock.setMatrixAt(i, m);
    const g = rand(0.85, 1.1);
    rock.setColorAt(i, c.setRGB(g, g * rand(0.97, 1.02), g * rand(0.94, 1)));
  }
  rock.castShadow = rock.receiveShadow = true;
  scene.add(rock);
  const cl = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      emissive: 0xb8c6d6,
      emissiveIntensity: 0.55,
      fog: false,
      flatShading: true,
    }),
    90,
  );
  for (let i = 0, k = 0; i < 18; i++) {
    const cx = rand(-300, 300),
      cz = rand(-300, 300),
      cy = rand(95, 130);
    for (let j = 0; j < 5; j++) {
      const r = rand(8, 16);
      m.compose(
        p.set(cx + rand(-14, 14), cy + rand(-2, 3), cz + rand(-8, 8)),
        q.identity(),
        s.set(r * 1.6, r * 0.55, r),
      );
      cl.setMatrixAt(k++, m);
    }
  }
  scene.add(cl);
  // lily pads on the lake
  const lp = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.6, 14, 0.3, 5.8).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2f6b2a, roughness: 0.6, side: THREE.DoubleSide }),
    30,
  );
  for (let i = 0; i < 30; i++) {
    const a = rng() * 6.28,
      r = rand(4, LAKE.r - 6);
    const sc = rand(0.6, 1.3);
    m.compose(
      p.set(LAKE.x + Math.cos(a) * r, WATER_Y + 0.03, LAKE.z + Math.sin(a) * r),
      q.setFromEuler(new THREE.Euler(0, rand(0, 6.28), 0)),
      s.set(sc, 1, sc),
    );
    lp.setMatrixAt(i, m);
  }
  scene.add(lp);
}
const jellyPad = new THREE.MeshPhysicalMaterial({
  color: 0xff4f8b,
  roughness: 0.15,
  clearcoat: 1,
  transparent: true,
  opacity: 0.92,
});
const pads = [];
for (const p of [
  randSpot(2.5),
  randSpot(2.5),
  randSpot(2.5),
  randSpot(2.5),
  new V3(FTN.x + 9, 0, FTN.z + 9),
  randSpot(2.5, (x, z) => hdist({ x, z }, TOWN) < 60),
]) {
  p.y = terrainH(p.x, p.z);
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 0.35, 28), jellyPad);
  m.position.y = 0.17;
  m.castShadow = m.receiveShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.12, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  g.add(m, ring);
  g.position.copy(p);
  scene.add(g);
  pads.push({ pos: p, mesh: m, wob: 0 });
}
const hydrants = [];
{
  // a real fire hydrant (it was a capsule with a bar through it): a bolted foot flange, the barrel, a
  // collar under a domed bonnet with the five-sided operating nut on top, two hose outlets on the sides and
  // the big pumper outlet facing the road, their caps and nuts in bare metal. Built once, placed per hydrant
  // and merged: two draw calls for all ten (they were three each)
  // dark on purpose, like the bark: under this sun a true red albedo came out salmon pink
  const red = new THREE.MeshStandardMaterial({ color: 0x8a0c0c, roughness: 0.5, metalness: 0.15 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d9298, roughness: 0.35, metalness: 0.7 });
  const cyl = (r0, r1, h, n) => new THREE.CylinderGeometry(r0, r1, h, n);
  const bodyParts = [
    cyl(0.27, 0.28, 0.06, 14).translate(0, 0.03, 0),
    cyl(0.19, 0.205, 0.64, 14).translate(0, 0.38, 0),
    cyl(0.225, 0.225, 0.06, 14).translate(0, 0.7, 0),
    // the side hose outlets and the pumper outlet's stub
    cyl(0.065, 0.07, 0.16, 10)
      .rotateZ(Math.PI / 2)
      .translate(0.25, 0.52, 0),
    cyl(0.065, 0.07, 0.16, 10)
      .rotateZ(-Math.PI / 2)
      .translate(-0.25, 0.52, 0),
    cyl(0.1, 0.11, 0.14, 12)
      .rotateX(Math.PI / 2)
      .translate(0, 0.46, 0.24),
  ];
  const metalParts = [
    new THREE.SphereGeometry(0.215, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(1, 0.75, 1)
      .translate(0, 0.73, 0),
    cyl(0.05, 0.06, 0.08, 5).translate(0, 0.92, 0), // the operating nut
    cyl(0.078, 0.078, 0.05, 10)
      .rotateZ(Math.PI / 2)
      .translate(0.355, 0.52, 0),
    cyl(0.078, 0.078, 0.05, 10)
      .rotateZ(Math.PI / 2)
      .translate(-0.355, 0.52, 0),
    cyl(0.03, 0.03, 0.05, 5)
      .rotateZ(Math.PI / 2)
      .translate(0.4, 0.52, 0),
    cyl(0.03, 0.03, 0.05, 5)
      .rotateZ(Math.PI / 2)
      .translate(-0.4, 0.52, 0),
    cyl(0.12, 0.12, 0.06, 12)
      .rotateX(Math.PI / 2)
      .translate(0, 0.46, 0.34),
    cyl(0.04, 0.04, 0.06, 5)
      .rotateX(Math.PI / 2)
      .translate(0, 0.46, 0.39),
  ];
  // the flange's bolts
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    metalParts.push(cyl(0.022, 0.022, 0.04, 6).translate(Math.cos(a) * 0.235, 0.075, Math.sin(a) * 0.235));
  }
  const bodyG = mergeFlat(bodyParts),
    metalG = mergeFlat(metalParts);
  const allBody = [],
    allMetal = [],
    hm = new THREE.Matrix4();
  for (let n = 0, t = 0; n < 10 && t < 500; t++) {
    const x = TOWN.x + rand(-78, 48),
      z = TOWN.z + rand(-78, 48),
      r = roadD(x, z);
    if (r < 3.6 || r > 4.6 || !spotFree(x, z, 0.8)) continue;
    const y = terrainH(x, z);
    // turn the pumper outlet toward the road: down the slope of the distance to it
    const gx = roadD(x + 0.5, z) - roadD(x - 0.5, z),
      gz = roadD(x, z + 0.5) - roadD(x, z - 0.5);
    hm.makeRotationY(Math.atan2(-gx, -gz)).setPosition(x, y, z);
    allBody.push(bodyG.clone().applyMatrix4(hm));
    allMetal.push(metalG.clone().applyMatrix4(hm));
    addCollider(x - 0.25, y - 0.3, z - 0.25, x + 0.25, y + 0.95, z + 0.25);
    hydrants.push({ pos: new V3(x, y, z), t: 0, cd: 0, acc: 0 });
    n++;
  }
  for (const [list, mat] of [
    [allBody, red],
    [allMetal, steel],
  ])
    if (list.length) {
      const mesh = new THREE.Mesh(mergeFlat(list), mat);
      mesh.castShadow = true;
      scene.add(mesh);
    }
}
