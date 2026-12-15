// The 3D world of one track: sky, light, ground, road, tunnels, bridges, water, scenery, start
// gantry, boost pads and coins. Built from the track's path (see track.js) and its theme (data.js).
import { HW, HOVER } from './data.js';
import { mulberry } from './logic.js';
import { mergeGeos, shape, disposeTree } from './geo.js';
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
const hashStr = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

export function buildWorld(renderer, def, theme, path, q) {
  const scene = new THREE.Scene();
  const rnd = mulberry(hashStr(def.id));
  const R = (a, b) => a + rnd() * (b - a);
  const { M, ds, L, X, Y, Z, SX, SZ, TX: TXa, TZ: TZa, TUN, K } = path;
  const night = !!theme.night;
  const sunDir = new V3(...theme.sunDir).normalize();
  const fogCol = col(theme.skyHor);
  scene.fog = new THREE.Fog(fogCol, theme.fog[0], theme.fog[1]);
  scene.background = fogCol;
  const m4 = new THREE.Matrix4(),
    qt = new THREE.Quaternion(),
    sc = new V3(1, 1, 1),
    ps = new V3(),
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

  /* ---------- sky ---------- */
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: col(theme.skyTop) },
      hor: { value: col(theme.skyHor) },
      sd: { value: sunDir },
      night: { value: night ? 1 : 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader:
      'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
    fragmentShader: `uniform vec3 top,hor,sd;uniform float night;varying vec3 vP;
void main(){float h=clamp(vP.y,0.,1.);vec3 c=mix(hor,top,pow(h,.45));if(vP.y<0.)c=hor;float s=max(dot(vP,sd),0.);
if(night>.5){c+=vec3(.85,.9,1.)*smoothstep(.9993,.9996,s)*1.4+vec3(.3,.35,.6)*pow(s,40.)*.3;}
else{c+=vec3(1.,.92,.75)*smoothstep(.9989,.9993,s)*4.+vec3(1.,.72,.45)*pow(s,8.)*.32+vec3(1.,.85,.7)*pow(s,90.)*.5;}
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
  {
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), skyMat));
    const g = new THREE.Mesh(
      new THREE.CircleGeometry(39, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: col(theme.ground[0]).multiplyScalar(night ? 0.3 : 0.8) }),
    );
    g.position.y = -4;
    es.add(g);
    if (night)
      for (let i = 0; i < 40; i++) {
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(R(2, 6), R(1, 8), 1),
          new THREE.MeshBasicMaterial({ color: col(['#ff4fa3', '#4fd3ff', '#ffb35c', '#ffffff'][i % 4]) }),
        );
        const a = R(0, Math.PI * 2);
        b.position.set(Math.cos(a) * 30, R(-2, 10), Math.sin(a) * 30);
        b.lookAt(0, b.position.y, 0);
        es.add(b);
      }
    scene.environment = pm.fromScene(es, 0.02).texture;
    pm.dispose();
    es.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material !== skyMat) o.material.dispose();
    });
  }

  /* ---------- light ---------- */
  const hemi = new THREE.HemisphereLight(col(theme.hemi[0]), col(theme.hemi[1]), theme.hemi[2]);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(col(theme.sunColor), theme.sun);
  if (q.shadow) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 600 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  scene.add(sun, sun.target);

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
  const waterN = TX.waterNormalTex();
  const waterMat = (repeat, ice) => {
    const n = waterN.clone();
    n.needsUpdate = true;
    n.repeat.set(repeat, repeat);
    return new THREE.MeshStandardMaterial({
      color: col(theme.water),
      roughness: ice ? 0.22 : 0.05,
      metalness: ice ? 0.05 : 0.2,
      normalMap: n,
      normalScale: new THREE.Vector2(ice ? 0.15 : 0.5, ice ? 0.15 : 0.5),
    });
  };
  const waters = [];
  if (theme.ocean) {
    const RI = ext + 190;
    const gnd = new THREE.Mesh(
      new THREE.CircleGeometry(RI, 160).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: TX.groundTex(theme, (RI * 2) / 16), roughness: 1 }),
    );
    gnd.position.set(cx, 0, cz);
    gnd.receiveShadow = true;
    scene.add(gnd);
    const beach = new THREE.RingGeometry(RI, RI + 60, 160, 1).rotateX(-Math.PI / 2);
    const bp = beach.attributes.position;
    for (let i = 0; i < bp.count; i++) if (Math.hypot(bp.getX(i), bp.getZ(i)) > RI + 1) bp.setY(i, -4);
    beach.computeVertexNormals();
    const bm = new THREE.Mesh(
      beach,
      new THREE.MeshStandardMaterial({ color: col(theme.ground[3]), roughness: 1 }),
    );
    bm.position.set(cx, 0, cz);
    scene.add(bm);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), waterMat(260));
    sea.position.set(cx, -0.45, cz);
    scene.add(sea);
    waters.push(sea);
  } else {
    const gnd = new THREE.Mesh(
      new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: TX.groundTex(theme, 9000 / 18), roughness: 1 }),
    );
    gnd.position.set(cx, 0, cz);
    gnd.receiveShadow = true;
    scene.add(gnd);
  }
  // a lake or river under each bridge
  if (theme.props !== 'buildings')
    for (const [a, b] of path.elev) {
      const i = path.idx((a + b) / 2),
        lx = X[i],
        lz = Z[i];
      let r = 95;
      for (let j = 0; j < M; j += 2)
        if (Y[j] < 1.5) r = Math.min(r, Math.hypot(X[j] - lx, Z[j] - lz) - WALL_O - 12);
      if (r < 22) continue;
      const ring = (rad, n) =>
        shape(
          Array.from({ length: n }, (_, k) => {
            const t = (k / n) * Math.PI * 2;
            const w = rad * (0.86 + 0.1 * Math.sin(t * 3 + i) + 0.05 * Math.sin(t * 7));
            return [Math.cos(t) * w, Math.sin(t) * w];
          }),
        );
      const shore = new THREE.Mesh(
        new THREE.ShapeGeometry(ring(r + 7, 48)).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: col(theme.rock[1]), roughness: 1 }),
      );
      shore.position.set(lx, 0.05, lz);
      scene.add(shore);
      const lake = new THREE.Mesh(
        new THREE.ShapeGeometry(ring(r, 48)).rotateX(-Math.PI / 2),
        waterMat(r / 14, theme.props === 'pines'),
      );
      lake.position.set(lx, 0.14, lz);
      scene.add(lake);
      waters.push(lake);
      circles.push([lx, lz, r + 8]);
    }

  /* ---------- road ---------- */
  function ribbon(o1, o2, y1, y2, vlen, mat, keep) {
    const pos = [],
      uv = [],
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
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f * 2 });
  const roadMat = new THREE.MeshStandardMaterial({
    map: TX.asphaltTex(theme),
    roughness: theme.wet ? 0.38 : 0.86,
    metalness: theme.wet ? 0.18 : 0.02,
    ...po(-2),
  });
  ribbon(-HW, HW, 0.05, 0.05, 24, roadMat);
  const curbMat = new THREE.MeshStandardMaterial({ map: TX.curbTex(), roughness: 0.6, ...po(-2) });
  ribbon(-HW - 1.6, -HW, 0.07, 0.07, 6, curbMat);
  ribbon(HW, HW + 1.6, 0.07, 0.07, 6, curbMat);
  const gravMat = new THREE.MeshStandardMaterial({ map: TX.gravelTex(theme), roughness: 1, ...po(-1) });
  ribbon(-WALL_O, -HW - 1.6, 0.04, 0.04, 8, gravMat);
  ribbon(HW + 1.6, WALL_O, 0.04, 0.04, 8, gravMat);
  const notTun = (i) => !TUN[i];
  const wallMat = new THREE.MeshStandardMaterial({
    map: TX.wallTex(),
    roughness: 0.55,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  for (const o of [-WALL_O, WALL_O]) {
    const w = ribbon(o, o, 0, 1.3, 6, wallMat, notTun);
    w.castShadow = true;
    const cap = ribbon(o - 0.25, o + 0.25, 1.3, 1.3, 6, wallMat, notTun);
    cap.castShadow = false;
  }
  if (theme.props === 'buildings') {
    const side = new THREE.MeshStandardMaterial({ map: TX.concreteTex(), roughness: 0.9, ...po(-1) });
    side.map.repeat.set(2, 1);
    ribbon(-WALL_O - 9, -WALL_O, 0.06, 0.06, 6, side, (i) => !TUN[i] && Y[i] < 0.3);
    ribbon(WALL_O, WALL_O + 9, 0.06, 0.06, 6, side, (i) => !TUN[i] && Y[i] < 0.3);
  }

  /* ---------- bridges ---------- */
  const concrete = new THREE.MeshStandardMaterial({
    map: TX.concreteTex(),
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const raised = (i) => Y[i] > 0.25;
  for (const o of [-WALL_O, WALL_O]) ribbon(o, o, 0, -1.9, 8, concrete, raised).castShadow = true;
  ribbon(-WALL_O, WALL_O, -1.9, -1.9, 8, concrete, raised);
  {
    const pil = [];
    for (let i = 0; i < M; i += Math.round(16 / ds))
      if (Y[i] > 3) for (const o of [-7, 7]) pil.push([X[i] + SX[i] * o, Z[i] + SZ[i] * o, Y[i] - 1.9]);
    if (pil.length) {
      const g = new THREE.CylinderGeometry(1, 1.25, 1, 14).translate(0, 0.5, 0);
      const im = new THREE.InstancedMesh(g, concrete, pil.length);
      pil.forEach(([x, z, h], k) =>
        im.setMatrixAt(k, m4.compose(ps.set(x, 0, z), qt.identity(), sc.set(1, h, 1))),
      );
      im.castShadow = im.receiveShadow = true;
      scene.add(im);
    }
  }

  /* ---------- tunnels ---------- */
  const tunMat = new THREE.MeshStandardMaterial({
    map: TX.tunnelTex(),
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: TX.rockTex(theme),
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  const city = theme.props === 'buildings';
  const lightsTun = [],
    poolsTun = [];
  for (const [a, b] of path.tunnels) {
    const i0 = Math.round(a / ds),
      i1 = Math.round(b / ds);
    // inside
    {
      const pos = [],
        uv = [],
        idx = [];
      const al = [0];
      for (let k = 1; k < ARCH.length; k++)
        al.push(al[k - 1] + Math.hypot(ARCH[k][0] - ARCH[k - 1][0], ARCH[k][1] - ARCH[k - 1][1]));
      const tot = al[al.length - 1],
        C = ARCH.length;
      for (let i = i0; i <= i1; i++)
        ARCH.forEach(([lat, h], k) => {
          pos.push(X[i] + SX[i] * lat, Y[i] + h, Z[i] + SZ[i] * lat);
          uv.push(al[k] / tot, (i * ds) / 12);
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
      const m = new THREE.Mesh(g, tunMat);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      for (let i = i0 + 4; i < i1 - 2; i += Math.round(9 / ds))
        for (const lat of [-7.5, 7.5]) {
          lightsTun.push([X[i] + SX[i] * lat, Y[i] + 12.2, Z[i] + SZ[i] * lat, TXa[i], TZa[i]]);
          poolsTun.push([X[i] + SX[i] * lat * 0.8, Y[i] + 0.11, Z[i] + SZ[i] * lat * 0.8, TXa[i], TZa[i]]);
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
      const m = new THREE.Mesh(g, city ? concrete : rockMat);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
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
      for (const [s, mat] of [
        [face, city ? concrete : rockMat],
        [frame, concrete],
      ]) {
        const g = new THREE.ShapeGeometry(s);
        g.applyMatrix4(basis);
        const m = new THREE.Mesh(g, mat);
        m.castShadow = true;
        scene.add(m);
      }
    }
  }
  if (lightsTun.length) {
    const lm = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.6, 0.14, 2.8),
      new THREE.MeshBasicMaterial({ color: col(city ? '#ffd28a' : '#eaf4ff') }),
      lightsTun.length,
    );
    lightsTun.forEach(([x, y, z, tx, tz], k) =>
      lm.setMatrixAt(k, m4.compose(ps.set(x, y, z), yawQ(tx, tz), sc.set(1, 1, 1))),
    );
    scene.add(lm);
    const pool = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: TX.glowTex(city ? 'rgba(255,200,120,0.55)' : 'rgba(225,240,255,0.5)', 'rgba(120,120,120,0.12)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      poolsTun.length,
    );
    poolsTun.forEach(([x, y, z, tx, tz], k) =>
      pool.setMatrixAt(k, m4.compose(ps.set(x, y, z), yawQ(tx, tz), sc.set(1, 1, 1))),
    );
    scene.add(pool);
  }

  /* ---------- start gantry, grandstand, start line ---------- */
  const startLights = [];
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
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 12, 1.2), steel);
      p.position.set(sx * (WALL_O + 1.2), 6, 0);
      p.castShadow = true;
      gant.add(p);
    }
    const bmat = new THREE.MeshStandardMaterial({
      map: TX.bannerTex('JET RUSH  ·  NOOB ARENA'),
      roughness: 0.5,
    });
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
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0x000000, roughness: 0.3 });
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 10), m);
      s.position.set((k - 2) * 1.5, 9.2, -0.75);
      gant.add(s);
      startLights.push(m);
    }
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
    stand.add(back, seats, roof);
    stand.traverse((o) => (o.castShadow = o.receiveShadow = true));
    stand.rotation.y = -Math.PI / 2; // local +x is the left side of the road here
    stand.position.set(WALL_O + 16, 0, -15);
    gant.add(stand);
    scene.add(gant);
    const gx = X[0] - SX[0] * (WALL_O + 16),
      gz = Z[0] - SZ[0] * (WALL_O + 16);
    circles.push([gx, gz, 62]);
  }

  /* ---------- lamps, billboards ---------- */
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
      new THREE.CylinderGeometry(0.13, 0.2, 10, 8).translate(0, 5, 0),
      new THREE.BoxGeometry(0.14, 0.14, 4.4).translate(0, 9.9, 2.1),
    ]);
    const head = new THREE.BoxGeometry(0.7, 0.18, 1.4).translate(0, 9.78, 4.1);
    const pm = new THREE.InstancedMesh(pole, steel, lamps.length);
    const hm = new THREE.InstancedMesh(
      head,
      new THREE.MeshBasicMaterial({ color: col(theme.lamp) }),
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
        new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2),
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
  {
    const texts = ['JET RUSH', 'NOOB ARENA', 'BOOST UP', 'HOVER HARD', 'NOOB ARENA'];
    const colors = ['#d63b36', '#1d6fd6', '#ef9f27', '#7f4fdd', '#1d9e75'];
    const post = new THREE.MeshStandardMaterial({ color: 0x5c6068, metalness: 0.6, roughness: 0.5 });
    for (let s = 260, k = 0; s < L - 150; s += 340, k++) {
      const i = path.idx(s);
      if (TUN[path.idx(s - 40)] || TUN[i] || TUN[path.idx(s + 40)] || Y[i] > 0.25) continue;
      const side = k % 2 ? 1 : -1,
        off = WALL_O + 9;
      const x = X[i] + SX[i] * side * off,
        z = Z[i] + SZ[i] * side * off;
      if (!clearOf(x, z, -8)) continue;
      const tex = TX.bannerTex(texts[k % texts.length], colors[k % colors.length]);
      const g = new THREE.Group();
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(16, 3.2, 0.3),
        night
          ? new THREE.MeshBasicMaterial({ map: tex })
          : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }),
      );
      panel.position.y = 7;
      g.add(panel);
      for (const px of [-5, 5]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), post);
        p.position.set(px, 3.5, 0);
        g.add(p);
      }
      g.traverse((o) => (o.castShadow = true));
      g.position.set(x, Y[i], z);
      // face the oncoming jets, turned a little towards the road
      const nx = -TXa[i] * 0.75 - SX[i] * side * 0.65,
        nz = -TZa[i] * 0.75 - SZ[i] * side * 0.65;
      g.rotation.y = Math.atan2(nx, nz);
      scene.add(g);
      circles.push([x, z, 12]);
    }
  }

  /* ---------- scenery ---------- */
  const scatter = (n, minD, maxD, extra, fn) => {
    let placed = 0;
    for (let t = 0; t < n * 8 && placed < n; t++) {
      const i = Math.floor(rnd() * M),
        side = rnd() < 0.5 ? -1 : 1,
        d = WALL_O + minD + (maxD - minD) * Math.pow(rnd(), 1.6);
      const x = X[i] + SX[i] * side * d,
        z = Z[i] + SZ[i] * side * d;
      if (!clearOf(x, z, extra)) continue;
      fn(x, z, R(0, Math.PI * 2), placed++);
    }
    return placed;
  };
  const instanced = (geo, mat, list, shadow = true) => {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, k) => {
      im.setMatrixAt(
        k,
        m4.compose(
          ps.set(it.x, it.y || 0, it.z),
          qt.setFromAxisAngle(UP, it.r || 0),
          sc.set(it.s, it.sy || it.s, it.s),
        ),
      );
      if (it.c) im.setColorAt(k, it.c);
    });
    im.castShadow = shadow;
    im.receiveShadow = true;
    scene.add(im);
    return im;
  };
  const N = (n) => Math.round(n * q.props);
  const rockG = new THREE.DodecahedronGeometry(1.3, 0);
  const rocks = [];
  scatter(N(160), 6, 260, 3, (x, z, r) => rocks.push({ x, z, r, s: R(0.6, 2.6), sy: R(0.4, 1.4), y: 0.2 }));
  instanced(
    rockG,
    new THREE.MeshStandardMaterial({ map: TX.rockTex(theme), roughness: 1, flatShading: true }),
    rocks,
  );

  if (theme.props === 'trees') {
    const trunks = [],
      crowns = [];
    const crownG = mergeGeos([
      new THREE.IcosahedronGeometry(2.4, 1).translate(0, 5.2, 0),
      new THREE.IcosahedronGeometry(1.8, 1).translate(1.2, 4.4, 0.6),
      new THREE.IcosahedronGeometry(1.7, 1).translate(-1.1, 4.6, -0.5),
      new THREE.IcosahedronGeometry(1.5, 1).translate(0.2, 6.6, 0.2),
    ]);
    const fill = (x, z, r) => {
      const s = R(0.75, 1.6),
        c = new THREE.Color().setHSL(R(0.2, 0.3), R(0.35, 0.55), R(0.2, 0.32));
      trunks.push({ x, z, r, s });
      crowns.push({ x, z, r, s, c });
    };
    scatter(N(650), 8, 160, 4, fill);
    scatter(N(450), 160, 700, 4, fill);
    instanced(
      new THREE.CylinderGeometry(0.25, 0.42, 3.6, 7).translate(0, 1.8, 0),
      new THREE.MeshStandardMaterial({ color: 0x5a3f2a, roughness: 1 }),
      trunks,
    );
    instanced(
      crownG,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }),
      crowns,
    );
    const bushes = [];
    scatter(N(300), 4, 200, 2, (x, z, r) =>
      bushes.push({
        x,
        z,
        r,
        s: R(0.8, 1.8),
        sy: R(0.6, 1),
        c: new THREE.Color().setHSL(R(0.22, 0.3), 0.45, R(0.2, 0.3)),
      }),
    );
    instanced(
      new THREE.IcosahedronGeometry(1.2, 1).translate(0, 0.6, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }),
      bushes,
    );
  }
  if (theme.props === 'pines') {
    const list = [];
    const fill = (x, z, r) => list.push({ x, z, r, s: R(0.8, 1.9) });
    scatter(N(800), 8, 170, 4, fill);
    scatter(N(600), 170, 750, 4, fill);
    const green = mergeGeos([
      new THREE.CylinderGeometry(0.22, 0.32, 3, 6).translate(0, 1.5, 0),
      new THREE.ConeGeometry(2.8, 4.2, 8).translate(0, 4.2, 0),
      new THREE.ConeGeometry(2.2, 3.6, 8).translate(0, 6.3, 0),
      new THREE.ConeGeometry(1.5, 3, 8).translate(0, 8.2, 0),
    ]);
    const snowG = mergeGeos([
      new THREE.ConeGeometry(2.0, 1.6, 8).translate(0, 5.6, 0),
      new THREE.ConeGeometry(1.5, 1.4, 8).translate(0, 7.5, 0),
      new THREE.ConeGeometry(0.9, 1.3, 8).translate(0, 9.2, 0),
    ]);
    instanced(
      green,
      new THREE.MeshStandardMaterial({ color: 0x24432e, roughness: 0.9, flatShading: true }),
      list,
    );
    instanced(
      snowG,
      new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.7, flatShading: true }),
      list,
      false,
    );
  }
  if (theme.props === 'cactus') {
    const list = [];
    scatter(N(320), 6, 300, 3, (x, z, r) => list.push({ x, z, r, s: R(0.7, 1.4) }));
    const g = mergeGeos([
      new THREE.CylinderGeometry(0.45, 0.5, 6.5, 8).translate(0, 3.25, 0),
      new THREE.SphereGeometry(0.45, 8, 6).translate(0, 6.5, 0),
      new THREE.CylinderGeometry(0.28, 0.28, 1.4, 8).rotateZ(Math.PI / 2).translate(0.8, 2.8, 0),
      new THREE.CylinderGeometry(0.3, 0.3, 2.4, 8).translate(1.45, 3.9, 0),
      new THREE.CylinderGeometry(0.26, 0.26, 1.2, 8).rotateZ(Math.PI / 2).translate(-0.7, 3.6, 0),
      new THREE.CylinderGeometry(0.28, 0.28, 1.8, 8).translate(-1.25, 4.4, 0),
    ]);
    instanced(g, new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 0.8 }), list);
    // mesas: big flat-topped rocks with layered sides
    let n = 0;
    for (let t = 0; t < 400 && n < N(46); t++) {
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
      g2.computeVertexNormals();
      const uvs = g2.attributes.uv;
      for (let k = 0; k < uvs.count; k++) uvs.setXY(k, uvs.getX(k) * rad * 0.2, (uvs.getY(k) * h) / 24);
      const m = new THREE.Mesh(g2, rockMat);
      m.position.set(x, h / 2 - 0.5, z);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      circles.push([x, z, rad + 4]);
      n++;
    }
  }
  if (theme.props === 'palms') {
    const list = [];
    scatter(N(380), 5, 220, 4, (x, z, r) => list.push({ x, z, r, s: R(0.8, 1.35) }));
    const seg = [];
    let tx = 0,
      ty = 0;
    for (let k = 0; k < 7; k++) {
      const c = new THREE.CylinderGeometry(0.26 - k * 0.015, 0.3 - k * 0.015, 1.5, 7);
      c.rotateZ(-k * 0.06);
      c.translate(tx, ty + 0.75, 0);
      seg.push(c);
      tx += Math.sin(k * 0.06) * 1.5 + 0.12;
      ty += Math.cos(k * 0.06) * 1.5;
    }
    const fr = [];
    for (let k = 0; k < 8; k++) {
      const leaf = new THREE.ConeGeometry(0.7, 5, 4, 1);
      leaf.scale(1, 1, 0.18);
      leaf.translate(0, 2.5, 0);
      leaf.rotateZ(-1.25 - (k % 2) * 0.25);
      leaf.rotateY((k / 8) * Math.PI * 2);
      leaf.translate(tx, ty, 0);
      fr.push(leaf);
    }
    instanced(mergeGeos(seg), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 1 }), list);
    instanced(
      mergeGeos(fr),
      new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 0.85, side: THREE.DoubleSide }),
      list,
    );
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
      return { g, m, list: [], h };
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
          v.list.push({ x, z, r, s: 1, sx: dep, sz: w });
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
    for (let k = 0; k < N(160); k++) {
      const a = R(0, Math.PI * 2),
        d = ext + R(250, 900),
        x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d;
      vars[3].list.push({ x, z, r: a, s: 1, sx: R(20, 40), sz: R(20, 40), sy: R(0.6, 2) });
    }
    for (const v of vars) {
      if (!v.list.length) continue;
      const im = new THREE.InstancedMesh(v.g, v.m, v.list.length);
      v.list.forEach((it, k) =>
        im.setMatrixAt(
          k,
          m4.compose(ps.set(it.x, 0, it.z), qt.setFromAxisAngle(UP, it.r), sc.set(it.sx, it.sy || 1, it.sz)),
        ),
      );
      im.castShadow = im.receiveShadow = true;
      scene.add(im);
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
      new THREE.SphereGeometry(0.6, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false }),
      blinkers.length,
    );
    blinkers.forEach(([x, y, z], k) => blink.setMatrixAt(k, m4.makeTranslation(x, y, z)));
    scene.add(blink);
  }

  // distant hills / mountains (snowy tops where it suits)
  if (!city) {
    const list = [];
    const n = theme.ocean ? 18 : 56;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R(-0.05, 0.05),
        d = ext + (theme.ocean ? R(700, 1300) : R(420, 950));
      const h = theme.ocean ? R(40, 140) : R(120, 420),
        rad = theme.props === 'cactus' ? R(90, 220) : h * R(1.1, 1.8);
      const x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d;
      // keep the foot of every mountain well away from the road
      let near = 1e9;
      for (let i = 0; i < M; i += 8) near = Math.min(near, Math.hypot(X[i] - x, Z[i] - z));
      const fit = Math.min(rad, (near - 90) / 1.2); // the base is noised up to +15%
      if (fit < 60) continue;
      list.push({ x, z, h: h * (fit / rad), rad: fit });
    }
    const snowy = theme.props === 'pines' || theme.props === 'trees';
    for (const it of list) {
      const g =
        theme.props === 'cactus'
          ? new THREE.CylinderGeometry(it.rad * 0.85, it.rad, it.h * 0.5, 9, 1)
          : new THREE.ConeGeometry(it.rad, it.h, 9, 4);
      const p = g.attributes.position,
        colors = [];
      const base = col(theme.hills),
        top = col(snowy ? '#f2f5fa' : theme.hills);
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k);
        if (y < it.h * 0.45 && theme.props !== 'cactus') {
          p.setX(k, p.getX(k) * (1 + 0.15 * Math.sin(k * 1.7)));
          p.setZ(k, p.getZ(k) * (1 + 0.15 * Math.cos(k * 1.3)));
        }
        const f = (y / it.h + 0.5) * (snowy ? 1 : 0);
        const c = base.clone().lerp(top, f > 0.62 ? 1 : 0);
        colors.push(c.r, c.g, c.b);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
      );
      m.position.set(it.x, theme.props === 'cactus' ? it.h * 0.25 - 1 : it.h / 2 - 2, it.z);
      m.rotation.y = R(0, 6);
      scene.add(m);
    }
  }

  // clouds, stars, snowfall
  const followers = [];
  if (theme.clouds && q.clouds) {
    const ct = TX.cloudTex();
    for (let k = 0; k < 26; k++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: ct,
          transparent: true,
          opacity: R(0.55, 0.9),
          fog: false,
          depthWrite: false,
        }),
      );
      const a = R(0, Math.PI * 2),
        d = R(500, 900);
      s.scale.set(R(260, 480), R(90, 160), 1);
      s.userData.off = new V3(Math.cos(a) * d, R(160, 320), Math.sin(a) * d);
      s.renderOrder = -5;
      followers.push(s);
      scene.add(s);
    }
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
    stars.userData.off = new V3();
    followers.push(stars);
    scene.add(stars);
  }
  let snow = null;
  if (theme.snowfall) {
    const n = Math.round(2200 * q.props),
      a = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) a.set([R(-90, 90), R(0, 60), R(-90, 90)], k * 3);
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
  for (const p of path.pads) {
    const o = path.at(p.s);
    const g = new THREE.PlaneGeometry(4.2, 10).rotateX(-Math.PI / 2);
    const basis = new THREE.Matrix4().makeBasis(
      new V3(-o.sx, 0, -o.sz),
      UP,
      new V3(o.tx, 0, o.tz).normalize(),
    );
    basis.setPosition(o.x + o.sx * p.lane * HW, o.y + 0.1, o.z + o.sz * p.lane * HW);
    g.applyMatrix4(basis);
    scene.add(new THREE.Mesh(g, padMat));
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
    new THREE.CylinderGeometry(1, 1, 0.24, 24).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xffc933, metalness: 1, roughness: 0.22, emissive: 0x4a2c00 }),
    Math.max(1, coinList.length),
  );
  coinMesh.count = coinList.length;
  coinMesh.castShadow = true;
  scene.add(coinMesh);

  /* ---------- per-frame ---------- */
  let t = 0;
  const update = (dt, cam) => {
    t += dt;
    sky.position.copy(cam.position);
    for (const f of followers) f.position.copy(cam.position).add(f.userData.off);
    chev.offset.y = (chev.offset.y + dt * 1.8) % 1;
    for (const w of waters) {
      const n = w.material.normalMap;
      n.offset.x = (n.offset.x + dt * 0.012) % 1;
      n.offset.y = (n.offset.y + dt * 0.008) % 1;
    }
    coinList.forEach((c, k) => {
      m4.compose(c.pos, qt.setFromAxisAngle(UP, c.yaw + t * 3), sc.setScalar(c.on ? 1 : 0));
      coinMesh.setMatrixAt(k, m4);
    });
    coinMesh.instanceMatrix.needsUpdate = true;
    if (blink) blink.visible = t % 1.6 < 0.8;
    if (snow) {
      snow.position.set(Math.round(cam.position.x), cam.position.y - 20, Math.round(cam.position.z));
      const a = snow.geometry.attributes.position.array;
      for (let k = 0; k < a.length; k += 3) {
        a[k + 1] -= dt * 6;
        a[k] += Math.sin(t + k) * dt * 0.8;
        if (a[k + 1] < 0) a[k + 1] += 60;
      }
      snow.geometry.attributes.position.needsUpdate = true;
    }
  };
  const follow = (p) => {
    sun.position.copy(p).addScaledVector(sunDir, 260);
    sun.target.position.copy(p);
  };
  const setStartLights = (n, go) => {
    startLights.forEach((m, k) => {
      const on = go || k < n;
      m.emissive.setHex(go ? 0x22ff55 : on ? 0xff2222 : 0x000000);
      m.emissiveIntensity = on ? 2.2 : 0;
      m.color.setHex(go ? 0x0a3a12 : 0x220000);
    });
  };
  return {
    scene,
    sun,
    hemi,
    base: { sun: theme.sun, hemi: theme.hemi[2] },
    update,
    follow,
    setStartLights,
    coins: {
      list: coinList,
      hide: (k) => (coinList[k].on = false),
      showAll: () => coinList.forEach((c) => (c.on = true)),
    },
    dispose: () => {
      disposeTree(scene);
      if (scene.environment) scene.environment.dispose();
    },
  };
}
