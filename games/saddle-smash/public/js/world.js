// Everything you see that isn't a horse: sky, hills, the dirt track, the stream, the jumps, fences,
// trees, the grandstand and the start arch. Built once from the course.

import { TRACK_W } from './course.js';
import { C } from './sim.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const SUN_DIR = V(-0.55, 0.62, -0.42).normalize();
const SKY_TOP = new THREE.Color(0x3d7fd6);
const SKY_HORIZON = new THREE.Color(0xcfe3f2);

function rngFrom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  t.encoding = THREE.sRGBEncoding;
  return t;
}

function speckle(g, n, rand, size, colors, rMin, rMax, alpha) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.4 + rand() * 0.6);
    g.fillStyle = colors[(rand() * colors.length) | 0];
    const r = rMin + rand() * (rMax - rMin);
    const x = rand() * size,
      y = rand() * size;
    for (const ox of [0, -size, size])
      for (const oy of [0, -size, size]) {
        g.beginPath();
        g.ellipse(x + ox, y + oy, r, r * (0.6 + rand() * 0.6), rand() * 3, 0, Math.PI * 2);
        g.fill();
      }
  }
  g.globalAlpha = 1;
}

function dirtTexture() {
  const rand = rngFrom(7);
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#a67c52';
    g.fillRect(0, 0, S, S);
    speckle(g, 260, rand, S, ['#8f6640', '#b88d60', '#9c7148', '#c29a6c'], 4, 18, 0.5);
    speckle(g, 900, rand, S, ['#6d4c2e', '#d2b088', '#7a5634'], 0.8, 2.2, 0.8);
    // hoof marks: little crescents churned into the dirt
    for (let i = 0; i < 70; i++) {
      g.globalAlpha = 0.25 + rand() * 0.2;
      g.strokeStyle = '#5e3f24';
      g.lineWidth = 2;
      const x = rand() * S,
        y = rand() * S,
        a = rand() * 0.6 - 0.3;
      g.beginPath();
      g.arc(x, y, 5, a + Math.PI * 0.15, a + Math.PI * 0.85);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

function grassTexture() {
  const rand = rngFrom(11);
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#e8e8e8';
    g.fillRect(0, 0, S, S);
    speckle(g, 300, rand, S, ['#d0d0d0', '#f6f6f6', '#c4c4c4'], 6, 22, 0.45);
    // blades
    for (let i = 0; i < 2600; i++) {
      const x = rand() * S,
        y = rand() * S;
      g.strokeStyle = rand() < 0.5 ? '#bdbdbd' : '#ffffff';
      g.globalAlpha = 0.35;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 3, y - 2 - rand() * 4);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

function waterTexture() {
  const rand = rngFrom(3);
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#6f939c';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) {
      g.globalAlpha = 0.2 + rand() * 0.3;
      g.strokeStyle = rand() < 0.5 ? '#dfeef2' : '#45676f';
      g.lineWidth = 1 + rand() * 2;
      const x = rand() * S,
        y = rand() * S,
        w = 10 + rand() * 30;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + w * 0.3, y - 3, x + w * 0.7, y + 3, x + w, y);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

function bannerTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#7a1f1f';
  g.fillRect(0, 0, 1024, 160);
  g.fillStyle = '#f4d58d';
  g.fillRect(0, 10, 1024, 6);
  g.fillRect(0, 144, 1024, 6);
  for (let i = 0; i < 2; i++) {
    for (let k = 0; k < 6; k++) {
      g.fillStyle = (k + i) % 2 ? '#111' : '#fff';
      g.fillRect(i ? 1024 - 120 + (k % 3) * 40 : (k % 3) * 40, 40 + Math.floor(k / 3) * 40, 40, 40);
    }
  }
  g.fillStyle = '#fff4dc';
  g.font = '900 92px "Baloo 2", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SADDLE SMASH', 512, 86);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}

function checkerTexture() {
  return canvasTex(64, (g, S) => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        g.fillStyle = (x + y) % 2 ? '#141414' : '#f5f5f5';
        g.fillRect((x * S) / 4, (y * S) / 4, S / 4, S / 4);
      }
  });
}

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function buildWorld(scene, course, quality = 1) {
  const c = course;
  const rand = rngFrom(1234);
  const disposables = [];
  const keep = (o) => (disposables.push(o), o);
  const hi = quality >= 1;

  // ---- sky and fog
  const skyMat = keep(
    new THREE.ShaderMaterial({
      uniforms: { top: { value: SKY_TOP }, horizon: { value: SKY_HORIZON }, sunDir: { value: SUN_DIR } },
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vW;
        void main(){ vec3 d = normalize(vW - cameraPosition); float h = max(d.y, 0.0);
          vec3 c = mix(horizon, top, pow(h, 0.55));
          float s = max(dot(d, sunDir), 0.0);
          c += vec3(1.0, 0.92, 0.75) * pow(s, 900.0) * 3.0 + vec3(1.0, 0.85, 0.6) * pow(s, 10.0) * 0.28;
          if (d.y < 0.0) c = horizon;
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(1800, 32, 16)), skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.fog = new THREE.Fog(SKY_HORIZON.clone(), 150, 820);
  scene.background = SKY_HORIZON.clone();

  // ---- lights
  const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6a5a3c, 0.75);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.55);
  sun.castShadow = true;
  const sm = hi ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -42;
  sc.right = sc.top = 42;
  sc.near = 1;
  sc.far = 320;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ---- terrain from the course's height grid, coloured by what's there
  const G = c.grid;
  const tPos = new Float32Array(G.nx * G.nz * 3),
    tCol = new Float32Array(G.nx * G.nz * 3),
    tUv = new Float32Array(G.nx * G.nz * 2);
  const grassA = new THREE.Color(0x5d8c36),
    grassB = new THREE.Color(0x7a9c3e),
    grassDry = new THREE.Color(0x9a9a52),
    worn = new THREE.Color(0x8a7a4c),
    dirt = new THREE.Color(0xa67c52),
    sand = new THREE.Color(0xa89068),
    mudC = new THREE.Color(0x5a4430),
    tmp = new THREE.Color();
  const trackDist = new Float32Array(G.nx * G.nz);
  for (let iz = 0; iz < G.nz; iz++)
    for (let ix = 0; ix < G.nx; ix++) {
      const k = iz * G.nx + ix;
      const x = G.x0 + ix * G.cell,
        z = G.z0 + iz * G.cell,
        y = G.h[k];
      tPos.set([x, y, z], k * 3);
      tUv.set([x / 9, z / 9], k * 2);
      const near = c.nearestSample(x, z, 3);
      const dT = near ? near.dist : 999;
      trackDist[k] = dT;
      const n = Math.sin(x * 0.07 + Math.sin(z * 0.05) * 2) * 0.5 + 0.5;
      const n2 = Math.sin(x * 0.31 - z * 0.27) * 0.5 + 0.5;
      tmp
        .copy(grassA)
        .lerp(grassB, n * 0.8)
        .lerp(grassDry, Math.max(0, (y - 6) / 20) + n2 * 0.12);
      // worn grass along the track, dirt under it
      tmp.lerp(worn, 1 - smooth(TRACK_W / 2 + 1, TRACK_W / 2 + 6, dT));
      tmp.lerp(dirt, 1 - smooth(TRACK_W / 2 - 0.5, TRACK_W / 2 + 1.5, dT));
      if (near) {
        const s = near.i * c.ds;
        if (c.surfaceAt(s, 0) === 'mud') tmp.lerp(mudC, 1 - smooth(TRACK_W / 2, TRACK_W / 2 + 4, dT));
      }
      const st = c.distToStream(x, z);
      tmp.lerp(sand, 1 - smooth(4.5, 8, st.d));
      tCol.set([tmp.r, tmp.g, tmp.b], k * 3);
    }
  // full detail near the track; away from it the ground is drawn in big blocks of B x B cells. Where a
  // detailed block meets a big one, the in-between points on their shared edge are put on the big
  // block's straight edge, so no cracks open between them.
  const idx = [];
  const B = hi ? 2 : 4;
  const bx = Math.floor((G.nx - 1) / B),
    bz = Math.floor((G.nz - 1) / B);
  const fine = new Uint8Array(bx * bz);
  for (let j = 0; j < bz; j++)
    for (let i = 0; i < bx; i++) {
      let near = false;
      for (let v = 0; v <= B && !near; v++)
        for (let u = 0; u <= B && !near; u++)
          near =
            trackDist[(j * B + v) * G.nx + i * B + u] < 45 ||
            c.distToStream(G.x0 + (i * B + u) * G.cell, G.z0 + (j * B + v) * G.cell).d < 14;
      // a big block must also lie close to the real ground everywhere, or trees and rocks would sink in it
      const h = (u, v) => G.h[(j * B + v) * G.nx + i * B + u];
      const h00 = h(0, 0),
        h10 = h(B, 0),
        h01 = h(0, B),
        h11 = h(B, B);
      for (let v = 0; v <= B && !near; v++)
        for (let u = 0; u <= B && !near; u++) {
          const fu = u / B,
            fv = v / B;
          const plane =
            fu + fv <= 1
              ? h00 + (h10 - h00) * fu + (h01 - h00) * fv
              : h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv);
          near = Math.abs(plane - h(u, v)) > 0.15;
        }
      fine[j * bx + i] = near ? 1 : 0;
    }
  const isFine = (i, j) => i < 0 || j < 0 || i >= bx || j >= bz || fine[j * bx + i] === 1;
  const vtx = (ix, iz) => iz * G.nx + ix;
  const flatten = (a, b, n, stride) => {
    // straighten the points between a and b (n steps of stride apart)
    for (let k = 1; k < n; k++)
      tPos[(a + k * stride) * 3 + 1] = tPos[a * 3 + 1] + ((tPos[b * 3 + 1] - tPos[a * 3 + 1]) * k) / n;
  };
  for (let j = 0; j < bz; j++)
    for (let i = 0; i < bx; i++) {
      const x0 = i * B,
        z0 = j * B;
      if (fine[j * bx + i]) {
        for (let v = 0; v < B; v++)
          for (let u = 0; u < B; u++) {
            const a = vtx(x0 + u, z0 + v),
              b = a + 1,
              d = a + G.nx,
              e = d + 1;
            idx.push(a, d, b, b, d, e);
          }
        if (!isFine(i - 1, j)) flatten(vtx(x0, z0), vtx(x0, z0 + B), B, G.nx);
        if (!isFine(i + 1, j)) flatten(vtx(x0 + B, z0), vtx(x0 + B, z0 + B), B, G.nx);
        if (!isFine(i, j - 1)) flatten(vtx(x0, z0), vtx(x0 + B, z0), B, 1);
        if (!isFine(i, j + 1)) flatten(vtx(x0, z0 + B), vtx(x0 + B, z0 + B), B, 1);
      } else {
        const a = vtx(x0, z0),
          b = vtx(x0 + B, z0),
          d = vtx(x0, z0 + B),
          e = vtx(x0 + B, z0 + B);
        idx.push(a, d, b, b, d, e);
      }
    }
  const tg = keep(new THREE.BufferGeometry());
  tg.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
  tg.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  tg.setAttribute('uv', new THREE.BufferAttribute(tUv, 2));
  tg.setIndex(idx);
  tg.computeVertexNormals();
  const grassTex = keep(grassTexture());
  const terrain = new THREE.Mesh(
    tg,
    keep(new THREE.MeshLambertMaterial({ vertexColors: true, map: grassTex })),
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // ---- the dirt track: a ribbon that hugs the ground
  {
    const K = 12,
      half = TRACK_W / 2 + 1.2;
    const N = c.N;
    const pos = new Float32Array((N + 1) * (K + 1) * 3),
      col = new Float32Array((N + 1) * (K + 1) * 3),
      uv = new Float32Array((N + 1) * (K + 1) * 2);
    for (let i = 0; i <= N; i++) {
      const ii = i % N;
      const surf = c.surfaceAt(ii * c.ds, 0);
      for (let k = 0; k <= K; k++) {
        const d = -half + (2 * half * k) / K;
        const x = c.px[ii] + c.nx[ii] * d,
          z = c.pz[ii] + c.nz[ii] * d;
        const v = i * (K + 1) + k;
        pos.set([x, c.ground(x, z) + 0.05, z], v * 3);
        uv.set([(d + half) / 5, (i * c.ds) / 5], v * 2);
        const edge = smooth(TRACK_W / 2 - 1.2, half, Math.abs(d));
        tmp.setRGB(1, 1, 1);
        if (surf === 'mud') tmp.setRGB(0.55, 0.47, 0.4);
        // racing line: a little darker and more churned in the middle
        tmp.multiplyScalar(1 - (1 - Math.abs(d) / half) * 0.08);
        tmp.lerp(worn.clone().multiplyScalar(1.15), edge * 0.85);
        col.set([tmp.r, tmp.g, tmp.b], v * 3);
      }
    }
    const ix = [];
    for (let i = 0; i < N; i++)
      for (let k = 0; k < K; k++) {
        const a = i * (K + 1) + k,
          b = a + 1,
          d = a + K + 1,
          e = d + 1;
        ix.push(a, b, d, b, e, d);
      }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const m = keep(
      new THREE.MeshLambertMaterial({
        map: keep(dirtTexture()),
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    );
    const track = new THREE.Mesh(g, m);
    track.receiveShadow = true;
    // puddles in the mud: dark water that catches the sun
    const pudM = keep(
      new THREE.MeshStandardMaterial({
        // shallow water over mud: a shiny middle that shows the sky, wet dark mud round it, soft edges
        map: keep(
          canvasTex(128, (g, S) => {
            const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
            r.addColorStop(0, 'rgba(100,108,110,0.88)');
            r.addColorStop(0.45, 'rgba(76,76,72,0.85)');
            r.addColorStop(0.7, 'rgba(52,38,26,0.7)');
            r.addColorStop(1, 'rgba(52,38,26,0)');
            g.clearRect(0, 0, S, S);
            g.fillStyle = r;
            g.fillRect(0, 0, S, S);
          }),
        ),
        roughness: 0.15,
        metalness: 0,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
      }),
    );
    const pudG = keep(new THREE.CircleGeometry(1, 14));
    pudG.rotateX(-Math.PI / 2);
    for (let k = 0; k < (hi ? 14 : 8); k++) {
      const s0 = c.mud.a + 4 + rand() * (c.mud.b - c.mud.a - 8);
      const i = c.index(s0),
        d = (rand() - 0.5) * (TRACK_W - 4);
      const x = c.px[i] + c.nx[i] * d,
        z = c.pz[i] + c.nz[i] * d;
      const p = new THREE.Mesh(pudG, pudM);
      p.position.set(x, c.ground(x, z) + 0.065, z);
      p.scale.set(0.6 + rand() * 1.2, 1, 0.45 + rand() * 0.9);
      p.rotation.y = rand() * 3;
      p.receiveShadow = true;
      scene.add(p);
    }
    scene.add(track);
  }

  // ---- the stream
  const waterTex = keep(waterTexture());
  let pondReeds = [];
  waterTex.repeat.set(1, 1);
  {
    const L = c.water.line;
    const W = 5.2;
    const pos = [],
      uv = [],
      ix = [];
    for (let k = 0; k < L.length; k++) {
      const a = L[Math.max(0, k - 1)],
        b = L[Math.min(L.length - 1, k + 1)];
      let dx = b[0] - a[0],
        dz = b[1] - a[1];
      const l = Math.hypot(dx, dz);
      dx /= l;
      dz /= l;
      for (const s of [-1, 1]) {
        pos.push(L[k][0] + dz * W * s, L[k][2], L[k][1] - dx * W * s);
        uv.push(s * 0.5 + 0.5, k * 0.45);
      }
      if (k) {
        const p = (k - 1) * 2;
        ix.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
      }
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const m = keep(
      new THREE.MeshStandardMaterial({
        // a clear country stream: grey-green, the gravel bed showing through at the edges
        color: 0x86a3a3,
        map: waterTex,
        transparent: true,
        opacity: 0.82,
        roughness: 0.08,
        metalness: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const water = new THREE.Mesh(g, m);
    water.renderOrder = 2;
    water.receiveShadow = true;
    scene.add(water);
    // the pond the stream flows out of, with reeds round its edge
    const P = c.water.pond;
    const pond = new THREE.Mesh(keep(new THREE.CircleGeometry(P.r + 1, 40)), m);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(P.x, P.y + 0.01, P.z);
    pond.renderOrder = 2;
    scene.add(pond);
    const reeds = [];
    for (let k = 0; k < 70; k++) {
      const a = rand() * Math.PI * 2,
        r = P.r + 0.5 + rand() * 2.5;
      const x = P.x + Math.cos(a) * r,
        z = P.z + Math.sin(a) * r;
      reeds.push({ x, y: c.ground(x, z), z, s: 0.8 + rand() * 0.8, ry: rand() * 6 });
    }
    pondReeds = reeds;
  }

  // ---- jumps
  const jumpGroups = [];
  {
    // bark in furrows running along the log, and the sawn ends showing their growth rings and a crack or two,
    // as on a real cross-country log (they were plain brown and plain tan)
    const barkTex = keep(
      canvasTex(128, (g, S) => {
        g.fillStyle = '#6b4a2b';
        g.fillRect(0, 0, S, S);
        for (let k = 0; k < 60; k++) {
          const x = Math.random() * S,
            w = 1 + Math.random() * 3;
          g.fillStyle = `rgba(${30 + Math.random() * 20}, ${18 + Math.random() * 12}, 8, ${0.5 + Math.random() * 0.4})`;
          g.fillRect(x, 0, w, S);
          g.fillStyle = `rgba(150, 118, 84, ${0.15 + Math.random() * 0.2})`;
          g.fillRect(x + w, 0, 1, S);
        }
        for (let k = 0; k < 40; k++) {
          g.fillStyle = 'rgba(25, 15, 6, 0.5)';
          g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 5, 1 + Math.random() * 2);
        }
      }),
    );
    barkTex.repeat.set(3, 10);
    const ringTex = keep(
      canvasTex(128, (g, S) => {
        const c = S / 2;
        g.fillStyle = '#c99a62';
        g.fillRect(0, 0, S, S);
        for (let r = 4; r < c; r += 3 + Math.random() * 3) {
          g.strokeStyle = `rgba(120, 78, 40, ${0.35 + Math.random() * 0.35})`;
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(c + 1, c - 1, r, r * 0.96, 0.3, 0, Math.PI * 2);
          g.stroke();
        }
        g.strokeStyle = 'rgba(70, 40, 18, 0.7)';
        g.lineWidth = 1.5;
        for (const a of [0.6, 2.4, 4.4]) {
          g.beginPath();
          g.moveTo(c + Math.cos(a) * 10, c + Math.sin(a) * 10);
          g.lineTo(c + Math.cos(a) * (c - 6), c + Math.sin(a) * (c - 6));
          g.stroke();
        }
        g.strokeStyle = '#5b3d22';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(c, c, c - 3, 0, Math.PI * 2); // the bark ring round the cut
        g.stroke();
      }),
    );
    const bark = keep(new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95 }));
    const cut = keep(new THREE.MeshStandardMaterial({ map: ringTex, roughness: 0.8 }));
    // the hedge's colour is in its vertices: darker and browner low down, fresh green on the clipped top
    const hedgeM = keep(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.95,
        flatShading: true,
      }),
    );
    const woodM = keep(new THREE.MeshStandardMaterial({ color: 0x8a6239, roughness: 0.8 }));
    const whiteM = keep(new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.6 }));
    // packed straw: fine golden stalks lying along the bale, lighter and darker ones mixed (the grass texture
    // it borrowed made the bales olive green)
    const strawTex = keep(
      canvasTex(128, (g, S) => {
        g.fillStyle = '#c9a54e';
        g.fillRect(0, 0, S, S);
        for (let k = 0; k < 900; k++) {
          const l = 40 + Math.random() * 50,
            hue = 38 + Math.random() * 10;
          g.strokeStyle = `hsla(${hue}, ${45 + Math.random() * 25}%, ${48 + Math.random() * 30}%, 0.85)`;
          g.lineWidth = 0.8 + Math.random() * 1.2;
          const x = Math.random() * S,
            y = Math.random() * S,
            a = (Math.random() - 0.5) * 0.35;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
          g.stroke();
        }
      }),
    );
    const strawM = keep(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, map: strawTex, vertexColors: true }),
    );
    let baleGeo = null,
      wingKit = null;
    const redM = keep(
      new THREE.MeshStandardMaterial({ color: 0xd8342c, roughness: 0.6, side: THREE.DoubleSide }),
    );
    const flagW = keep(
      new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 0.6, side: THREE.DoubleSide }),
    );
    // painted bands round the pole, as on real show-jumping poles: the bands must run along the texture's v
    // (a cylinder's length); along u they wrapped round it and the poles showed lengthwise stripes instead
    const span0 = TRACK_W / 2 + 1.6;
    const stripeTex = keep(
      canvasTex(64, (g, S) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? '#f5f5f5' : '#d8342c';
          g.fillRect(0, (i * S) / 8, S, S / 8);
        }
      }),
    );
    stripeTex.repeat.set(1, Math.round((span0 * 2) / 4.8)); // bands about 0.6 m long
    const poleM = keep(new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.5 }));
    const span = span0;
    const shadow = (o) => (
      o.traverse((m) => m.isMesh && ((m.castShadow = true), (m.receiveShadow = true))),
      o
    );
    for (const j of c.jumps) {
      const i = c.index(j.s);
      const grp = new THREE.Group();
      grp.position.set(c.px[i], c.py[i], c.pz[i]);
      grp.rotation.y = c.yawAt[i];
      if (j.kind === 'log') {
        for (const [r, y, z] of [
          [0.3, 0.3, 0],
          [0.25, 0.6, 0.06],
        ]) {
          // a real trunk is never a true cylinder: it swells and narrows along its length and is a little
          // out of round, with a knot here and there
          const lg = keep(new THREE.CylinderGeometry(r, r * 1.05, span * 2, 14, 12));
          const P = lg.attributes.position;
          for (let v = 0; v < P.count; v++) {
            const x = P.getX(v),
              yy = P.getY(v),
              zz = P.getZ(v),
              rr = Math.hypot(x, zz);
            if (rr < 1e-3) continue;
            const a = Math.atan2(zz, x);
            const f =
              1 +
              0.06 * Math.sin(yy * 0.9 + r * 10) +
              0.04 * Math.sin(a * 2 + yy * 0.3) +
              0.03 * Math.sin(a * 5 + yy * 2.1);
            P.setX(v, x * f);
            P.setZ(v, zz * f);
          }
          lg.computeVertexNormals();
          const log = new THREE.Mesh(lg, [bark, cut, cut]);
          log.rotation.z = Math.PI / 2;
          log.position.set(0, y, z);
          grp.add(log);
        }
        // stakes driven in at both ends, before and behind the logs, to hold them
        const stake = keep(new THREE.CylinderGeometry(0.05, 0.06, 1.05, 6));
        for (const sx of [-1, 1])
          for (const sz of [-1, 1]) {
            const st = new THREE.Mesh(stake, bark);
            st.position.set(sx * (span - 0.5), 0.5, sz * 0.4 + 0.03);
            st.rotation.x = sz * 0.08;
            grp.add(st);
          }
      } else if (j.kind === 'hedge') {
        // a real cross-country brush hedge: a clipped hedge, wider at the foot than the top, whose top swells
        // in soft lumps where the bushes grow (it was a box roughened at random), dark and woody low down and
        // fresh green on top, with brush (thin twigs) sticking up out of it, and a groundline rail on stakes on
        // the take-off side
        const hg = new THREE.BoxGeometry(span * 2, j.h, 1.1, 70, 8, 5).toNonIndexed();
        const p = hg.attributes.position;
        const lump = (x) =>
          0.07 * Math.sin(x * 2.3 + j.s) + 0.05 * Math.sin(x * 5.1 + 1.7) + 0.03 * Math.sin(x * 11);
        for (let v = 0; v < p.count; v++) {
          const x = p.getX(v),
            y = p.getY(v),
            t = (y + j.h / 2) / j.h;
          if (t > 0.02) {
            p.setY(v, y + (t > 0.98 ? lump(x) + (rand() - 0.5) * 0.05 : 0));
            p.setZ(v, p.getZ(v) * (1.1 - 0.22 * t + lump(x * 1.3 + 3) * 0.8 + (rand() - 0.5) * 0.08));
            p.setX(v, x + (rand() - 0.5) * 0.05);
          }
        }
        const cols = [],
          lo = new THREE.Color(0x121c08),
          hi = new THREE.Color(0x34581a),
          cc = new THREE.Color();
        for (let v = 0; v < p.count; v += 3) {
          // one colour a face (flat shaded), by its height, with a patch of lighter or darker growth here and there
          const t = (p.getY(v) + p.getY(v + 1) + p.getY(v + 2)) / 3 / j.h + 0.5;
          cc.copy(lo).lerp(hi, Math.min(1, Math.max(0, t * t * 0.95 + (rand() - 0.5) * 0.3)));
          for (let k = 0; k < 3; k++) cols.push(cc.r, cc.g, cc.b);
        }
        hg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
        // brush: twigs (thin three-sided spikes) standing up out of the top, leaning every way
        const twigs = [];
        const tw = new THREE.Color(0x6b5a3e);
        for (let x = -span + 0.1; x < span; x += 0.16) {
          const h = 0.18 + rand() * 0.25,
            zz = (rand() - 0.5) * 0.6,
            tw0 = new THREE.ConeGeometry(0.025, h, 3, 1, true)
              .translate(0, h / 2, 0)
              .rotateX((rand() - 0.5) * 0.7)
              .rotateZ((rand() - 0.5) * 0.7)
              .translate(x, j.h / 2 + lump(x) - 0.05, zz)
              .toNonIndexed();
          const n = tw0.attributes.position.count,
            c3 = [];
          for (let k = 0; k < n; k++) c3.push(tw.r, tw.g, tw.b);
          tw0.setAttribute('color', new THREE.Float32BufferAttribute(c3, 3));
          twigs.push(tw0);
        }
        const merged = new THREE.BufferGeometry();
        const all = [hg, ...twigs];
        for (const [name, size] of [
          ['position', 3],
          ['color', 3],
        ]) {
          const arr = new Float32Array(all.reduce((n, g) => n + g.attributes.position.count, 0) * size);
          let o = 0;
          for (const g of all) {
            arr.set(g.attributes[name].array, o);
            o += g.attributes[name].array.length;
          }
          merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
        }
        merged.computeVertexNormals();
        const hedge = new THREE.Mesh(keep(merged), hedgeM);
        hedge.position.y = j.h / 2;
        const nStake = Math.max(2, Math.round(span / 1.5) + 1);
        const railG = keep(
          mergeSimple([
            new THREE.BoxGeometry(span * 2, 0.14, 0.12).translate(0, 0.25, -0.66),
            ...Array.from({ length: nStake }, (_, k) =>
              new THREE.BoxGeometry(0.08, 0.42, 0.08).translate(
                -span + 0.2 + (k * (span * 2 - 0.4)) / (nStake - 1),
                0.21,
                -0.74,
              ),
            ),
          ]),
        );
        const rail = new THREE.Mesh(railG, woodM);
        grp.add(hedge, rail);
      } else if (j.kind === 'poles') {
        for (const y of [0.35, 0.65, 0.95]) {
          const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.065, 0.065, span * 2, 10)), poleM);
          pole.rotation.z = Math.PI / 2;
          pole.position.y = y;
          grp.add(pole);
        }
        // a wing standard at each end (a post with a sloped, slatted panel fanning outward and a foot),
        // plain standards between, and a metal cup under each pole on every post, as on a real course
        if (!wingKit) wingKit = makeWingKit(keep);
        for (let k = -2; k <= 2; k++) {
          const end = Math.abs(k) === 2;
          const w = new THREE.Mesh(end ? wingKit.wing : wingKit.std, whiteM);
          const cups = new THREE.Mesh(end ? wingKit.cupsEnd : wingKit.cupsMid, wingKit.cupM);
          for (const o of [w, cups]) {
            o.position.x = (k * span) / 2;
            if (k < 0) o.scale.x = -1; // the left wing is the right one mirrored
            grp.add(o);
          }
        }
      } else {
        const bale = baleGeo || (baleGeo = keep(makeBale(rand)));
        let x = -span + 0.6;
        while (x < span) {
          const b = new THREE.Mesh(bale, strawM);
          b.position.set(x, 0.225, 0);
          b.rotation.y = (rand() - 0.5) * 0.06;
          grp.add(b);
          x += 1.22;
        }
        x = -span + 1.2;
        while (x < span - 0.5) {
          const b = new THREE.Mesh(bale, strawM);
          b.position.set(x, 0.675, 0.02);
          b.rotation.y = (rand() - 0.5) * 0.08;
          grp.add(b);
          x += 1.22;
        }
      }
      // red flag on the right, white on the left, as on a real course
      for (const [sx, m] of [
        [-1, redM],
        [1, flagW],
      ]) {
        const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6)), whiteM);
        post.position.set(sx * (span + 0.4), 1.1, 0);
        const flag = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.6, 0.4)), m);
        flag.position.set(sx * (span + 0.4) + sx * -0.0, 1.95, -0.3);
        flag.rotation.y = Math.PI / 2;
        grp.add(post, flag);
      }
      scene.add(shadow(grp));
      jumpGroups.push(grp);
    }
  }

  // ---- instanced helpers
  const dummy = new THREE.Object3D();
  function instanced(geo, mat, list, shadow = true, colorFn = null) {
    const m = new THREE.InstancedMesh(keep(geo), mat, list.length);
    list.forEach((t, k) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
      dummy.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
      dummy.updateMatrix();
      m.setMatrixAt(k, dummy.matrix);
      if (colorFn) m.setColorAt(k, colorFn(t, k));
    });
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // ---- edge posts and the outer fence
  {
    const posts = [];
    for (let s = 0; s < c.L; s += 9) {
      const i = c.index(s);
      for (const sd of [-1, 1]) {
        const d = sd * (TRACK_W / 2 + 0.9);
        const x = c.px[i] + c.nx[i] * d,
          z = c.pz[i] + c.nz[i] * d;
        posts.push({ x, y: c.ground(x, z), z });
      }
    }
    const pm = keep(new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.6 }));
    const pg = new THREE.CylinderGeometry(0.06, 0.07, 0.8, 6);
    pg.translate(0, 0.4, 0);
    instanced(pg, pm, posts, false);
    const tops = posts.map((p) => ({ ...p, y: p.y + 0.8 }));
    instanced(
      new THREE.SphereGeometry(0.09, 8, 6),
      keep(new THREE.MeshStandardMaterial({ color: 0xd8342c })),
      tops,
      false,
    );

    // outer fence: post and rail, kept off the track where bends fold back on themselves
    const fd = C.fence + 1.2;
    const fposts = [];
    for (const sd of [-1, 1]) {
      let prev = null;
      for (let s = 0; s <= c.L; s += 5) {
        const i = c.index(s);
        const x = c.px[i] + c.nx[i] * fd * sd,
          z = c.pz[i] + c.nz[i] * fd * sd;
        const near = c.nearestSample(x, z, 3);
        const ok = near && near.dist > C.fence + 0.5;
        const p = ok ? { x, y: c.ground(x, z), z } : null;
        if (p) fposts.push(p);
        if (p && prev) {
          const dx = p.x - prev.x,
            dz = p.z - prev.z,
            len = Math.hypot(dx, dz);
          if (len < 9) {
            for (const h of [0.55, 1.05]) {
              (fposts.rails || (fposts.rails = [])).push({
                x: (p.x + prev.x) / 2,
                y: (p.y + prev.y) / 2 + h,
                z: (p.z + prev.z) / 2,
                ry: Math.atan2(dx, dz),
                rx: -Math.atan2(p.y - prev.y, len),
                sz: len,
              });
            }
          }
        }
        prev = p;
      }
    }
    const wood = keep(new THREE.MeshStandardMaterial({ color: 0x8b6a45, roughness: 0.85 }));
    const fp = new THREE.BoxGeometry(0.16, 1.3, 0.16);
    fp.translate(0, 0.65, 0);
    instanced(fp, wood, fposts, hi);
    instanced(new THREE.BoxGeometry(0.07, 0.14, 1), wood, fposts.rails || [], hi);
  }

  // ---- start line, arch, grandstand
  {
    const i0 = c.index(0);
    const yaw = c.yawAt[i0];
    const line = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(TRACK_W + 1, 1.4)),
      keep(
        new THREE.MeshLambertMaterial({
          map: keep(checkerTexture()),
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -8,
        }),
      ),
    );
    line.material.map.repeat.set((TRACK_W + 1) / 1.4, 1);
    line.rotation.set(-Math.PI / 2, 0, -yaw + Math.PI / 2);
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, yaw + Math.PI / 2, 0);
    line.position.set(c.px[i0], c.ground(c.px[i0], c.pz[i0]) + 0.08, c.pz[i0]);
    line.receiveShadow = true;
    scene.add(line);

    const arch = new THREE.Group();
    arch.position.set(c.px[i0], c.py[i0], c.pz[i0]);
    arch.rotation.y = yaw;
    const pillarM = keep(new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.8 }));
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(keep(new THREE.BoxGeometry(0.6, 6.4, 0.6)), pillarM);
      p.position.set(sx * (TRACK_W / 2 + 1.6), 3.2, 0);
      arch.add(p);
    }
    const ban = new THREE.Mesh(keep(new THREE.BoxGeometry(TRACK_W + 4, 1.5, 0.25)), [
      pillarM,
      pillarM,
      pillarM,
      pillarM,
      keep(new THREE.MeshStandardMaterial({ map: keep(bannerTexture()), roughness: 0.7 })),
      keep(new THREE.MeshStandardMaterial({ map: keep(bannerTexture()), roughness: 0.7 })),
    ]);
    ban.position.y = 5.7;
    arch.add(ban);
    arch.traverse((m) => m.isMesh && (m.castShadow = true));
    scene.add(arch);

    /* The grandstand as real racecourse stands are built (it was six pale blocks under a floating roof, with
       pill-shaped people standing on the steps): concrete terraces closed by end walls that step up with
       them and a back wall, a front parapet with a steel rail, rows of tip-up seats, and a roof cantilevered
       on tapered steel beams from columns behind the stand, its front edge higher so the back rows see out.
       The crowd sits in the seats: shirt and sleeves, trousers and shoes, a head with hair. The stand is one
       mesh a material (it was twelve); the seats and the crowd are culled with the stand as a whole */
    const stand = new THREE.Group();
    const side = 1; // the outside of the loop is on the riders' left here
    const iS = c.index(-12);
    stand.position.set(c.px[iS] + c.nx[iS] * 36 * side, 0, c.pz[iS] + c.nz[iS] * 36 * side);
    stand.position.y = c.ground(stand.position.x, stand.position.z) - 0.3;
    stand.rotation.y = c.yawAt[iS] + Math.PI / 2;
    const Wd = 46,
      ROWS = 6,
      RD = 1.6, // a row's depth
      rowY = (k) => 0.9 + k * 0.9, // its tread
      BACK = ROWS * RD - RD / 2, // the back of the top row
      FRONT = -RD / 2, // the front of the bottom one
      R_Z0 = FRONT - 0.8, // the roof's front and back edges, and the height of its underside there
      R_Z1 = BACK + 0.9,
      R_F = 10.1,
      R_B = 9.3,
      roofY = (z) => R_F + ((z - R_Z0) / (R_Z1 - R_Z0)) * (R_B - R_F);
    const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const conc = [],
      steel = [],
      roof = [];
    for (let k = 0; k < ROWS; k++) {
      conc.push(B(Wd, rowY(k), RD, 0, rowY(k) / 2, k * RD));
      for (const sx of [-1, 1])
        conc.push(B(0.4, rowY(k) + 1, RD, sx * (Wd / 2 + 0.2), (rowY(k) + 1) / 2, k * RD));
    }
    conc.push(
      B(Wd + 0.8, R_B, 0.4, 0, R_B / 2, BACK + 0.2), // the back wall, up to the roof
      B(Wd + 0.8, 1.15, 0.3, 0, 1.15 / 2, FRONT - 0.15), // the front parapet
    );
    // the rail along the parapet
    steel.push(B(Wd + 0.6, 0.06, 0.06, 0, 1.7, FRONT - 0.15));
    for (let k = 0; k <= 20; k++)
      steel.push(B(0.05, 0.55, 0.05, -Wd / 2 + (k * Wd) / 20, 1.43, FRONT - 0.15));
    // the columns and the tapered beams they cantilever the roof on
    const beam = new THREE.Shape();
    beam.moveTo(R_Z1, R_B - 1.3);
    beam.lineTo(R_Z1, R_B);
    beam.lineTo(R_Z0 + 0.2, roofY(R_Z0 + 0.2));
    beam.lineTo(R_Z0 + 0.2, roofY(R_Z0 + 0.2) - 0.25);
    const beamG = new THREE.ExtrudeGeometry(beam, { depth: 0.22, bevelEnabled: false }).rotateY(-Math.PI / 2);
    for (const x of [-Wd / 2, -Wd / 4, 0, Wd / 4, Wd / 2])
      steel.push(B(0.4, R_B, 0.4, x, R_B / 2, R_Z1 - 0.2), beamG.clone().translate(x + 0.11, 0, 0));
    const rl = Math.hypot(R_Z1 - R_Z0, R_F - R_B);
    roof.push(
      new THREE.BoxGeometry(Wd + 2, 0.22, rl)
        .rotateX(Math.atan2(R_F - R_B, R_Z1 - R_Z0))
        .translate(0, (R_F + R_B) / 2 + 0.11, (R_Z0 + R_Z1) / 2),
      B(Wd + 2, 0.6, 0.12, 0, R_F - 0.05, R_Z0), // the fascia along its front
    );
    // dark on purpose: this sun is hot, and the old pale concrete blew out to white
    for (const [list, mat] of [
      [conc, new THREE.MeshStandardMaterial({ color: 0x86817a, roughness: 0.9 })],
      [steel, new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.45, metalness: 0.6 })],
      [roof, new THREE.MeshStandardMaterial({ color: 0x1d4a6e, roughness: 0.6 })],
    ]) {
      const m = new THREE.Mesh(keep(mergeSimple(list)), keep(mat));
      m.castShadow = m.receiveShadow = true;
      stand.add(m);
    }
    scene.add(stand);

    // a seat on every place of every row, and the crowd in most of them. Shapes face +z: turned by the
    // stand's yaw + PI that is towards the track. A person's origin is the top of the seat, under the hips
    const seats = [],
      people = [];
    stand.updateMatrixWorld(true);
    const pv = V();
    for (let k = 0; k < ROWS; k++)
      for (let x = -Wd / 2 + 0.6; x < Wd / 2 - 0.4; x += 0.75) {
        pv.set(x, rowY(k), k * RD + 0.25);
        stand.localToWorld(pv);
        const ry = stand.rotation.y + Math.PI;
        seats.push({ x: pv.x, y: pv.y, z: pv.z, ry });
        // (the same draws from rand as ever, so the scenery after the stand is placed as it was)
        if (rand() < 0.18) continue;
        pv.set(x + (rand() - 0.5) * 0.04, rowY(k) + 0.45, k * RD + 0.27);
        stand.localToWorld(pv);
        people.push({ x: pv.x, y: pv.y, z: pv.z, ry, s: 0.95 + rand() * 0.1 });
      }
    const paint = (g, v) => {
      g.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(v), 3),
      );
      return g;
    };
    // a round limb from a to b, r0 thick at a and r1 at b (low quality: fewer sides all round)
    const lq = hi ? 0 : 1;
    const limb = (a, b, r0, r1, seg = 5 - lq) => {
      const d = V().subVectors(b, a),
        len = d.length();
      return new THREE.CylinderGeometry(r1, r0, len, seg)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
        .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    };
    const seatG = mergeSimple([
      B(0.46, 0.05, 0.4, 0, 0.42, 0), // the pan
      B(0.46, 0.42, 0.05, 0, 0.66, -0.2).rotateX(-0.12), // the back, leaning back
      B(0.08, 0.4, 0.08, 0, 0.2, -0.05), // its pedestal
    ]);
    const torso = [
      new THREE.CylinderGeometry(0.19, 0.15, 0.5, 6 - lq)
        .scale(1, 1, 0.62)
        .translate(0, 0.25, 0)
        .rotateX(-0.08)
        .translate(0, 0.02, -0.06),
    ];
    const legs = [];
    for (const sx of [-1, 1]) {
      const sh = V(sx * 0.19, 0.47, -0.08),
        el = V(sx * 0.22, 0.2, -0.02),
        wr = V(sx * 0.13, 0.14, 0.25);
      torso.push(limb(sh, el, 0.055, 0.047, 4 - lq), limb(el, wr, 0.047, 0.038, 4 - lq));
      const hip = V(sx * 0.1, 0.08, -0.02),
        kn = V(sx * 0.11, 0.1, 0.42),
        an = V(sx * 0.11, -0.38, 0.47);
      legs.push(
        paint(limb(hip, kn, 0.078, 0.065), 1),
        paint(limb(kn, an, 0.062, 0.048), 1),
        paint(B(0.1, 0.08, 0.25, sx * 0.11, -0.41, 0.53), 0.22), // the shoe
      );
    }
    const headG = mergeSimple([
      paint(new THREE.SphereGeometry(0.11, 7 - lq, 5 - lq).scale(1, 1.12, 1.02).translate(0, 0.71, -0.07), 1),
      paint(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 5, 1, true).translate(0, 0.58, -0.08), 1), // neck
      // hair: a cap over the crown and down the back of the head
      paint(
        new THREE.SphereGeometry(0.118, 7 - lq, 2, 0, Math.PI * 2, 0, 1.25)
          .rotateX(-0.35)
          .scale(1, 1.12, 1.02)
          .translate(0, 0.72, -0.085),
        0.22,
      ),
      // hands resting at the ends of the sleeves (skin, so they go with the head)
      ...[-1, 1].map((sx) =>
        paint(
          new THREE.SphereGeometry(0.042, 4, 3).scale(0.85, 0.7, 1.25).translate(sx * 0.125, 0.13, 0.29),
          1,
        ),
      ),
    ]);
    const shirt = [0xc9423e, 0x2f6aa6, 0xdf9f3e, 0x4f9e52, 0xe8e6e0, 0x7d3f9e, 0x26282c, 0xd5742a, 0x1f9d8a];
    const trousers = [0x2b3a55, 0x1c1d20, 0x7d705a, 0x4a4d52, 0x3a4c6c];
    const skin = [0xe2b08a, 0xc68b62, 0x8d5a3b, 0xf0c9a5];
    const vc = () => keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const seatM = instanced(
      seatG,
      keep(new THREE.MeshStandardMaterial({ color: 0x1f5a3a, roughness: 0.55 })),
      seats,
      false,
    );
    const crowd = instanced(
      mergeSimple(torso),
      keep(new THREE.MeshLambertMaterial()),
      people,
      false,
      (t, k) => tmp.setHex(shirt[k % shirt.length]),
    );
    const legsM = instanced(mergeSimple(legs), vc(), people, false, (t, k) =>
      tmp.setHex(trousers[(k * 7 + (k >> 2)) % trousers.length]),
    );
    const heads = instanced(headG, vc(), people, false, (t, k) => tmp.setHex(skin[(k * 3 + (k >> 1)) % 4]));
    // InstancedMesh in r149 is never frustum-culled (it was drawn when the stand was behind the camera):
    // cull all four with one sphere round the stand, in world space as their matrices are identity
    const centre = stand.localToWorld(V(0, 4, 4));
    for (const m of [seatM, crowd, legsM, heads]) {
      m.frustumCulled = true;
      m.geometry.boundingSphere = new THREE.Sphere(centre.clone(), Wd / 2 + 8);
    }
    crowd.userData.people = people;
    heads.userData.people = people;
    stand.userData = { crowd, heads, people };
    scene.userData.crowd = { crowd, heads, people };

    // bunting along the home straight
    const flagCols = [0xd8342c, 0xf2c230, 0x2f6fdb, 0x2fa65a, 0xffffff];
    const flags = [];
    for (let s = -60; s < 40; s += 1.2) {
      const i = c.index(s);
      const d = (TRACK_W / 2 + 0.9) * side;
      const x = c.px[i] + c.nx[i] * d,
        z = c.pz[i] + c.nz[i] * d;
      flags.push({ x, y: c.ground(x, z) + 1.25, z, ry: c.yawAt[i], rx: Math.PI, s: 1 });
    }
    instanced(
      new THREE.ConeGeometry(0.18, 0.32, 3),
      keep(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })),
      flags,
      false,
      (t, k) => tmp.setHex(flagCols[k % flagCols.length]),
    );
  }

  // ---- trees, rocks, bushes and grass tufts
  {
    const pines = [],
      leafy = [],
      rocks = [],
      bushes = [],
      tufts = [];
    const area = { x0: G.x0, z0: G.z0, w: (G.nx - 1) * G.cell, h: (G.nz - 1) * G.cell };
    const sIdx = c.index(-12);
    const standX = c.px[sIdx] + c.nx[sIdx] * 40,
      standZ = c.pz[sIdx] + c.nz[sIdx] * 40;
    const want = hi ? 900 : 450;
    for (let tries = 0; tries < want * 4 && pines.length + leafy.length < want; tries++) {
      const x = area.x0 + rand() * area.w,
        z = area.z0 + rand() * area.h;
      const near = c.nearestSample(x, z, 3);
      const dT = near ? near.dist : 999;
      if (dT < C.fence + 4) continue;
      if (c.distToStream(x, z).d < 7) continue;
      if (Math.hypot(x - standX, z - standZ) < 40) continue;
      // forest gets thicker away from the course
      if (rand() > 0.35 + Math.min(0.65, (dT - 30) / 60)) continue;
      const y = c.ground(x, z);
      const s = 0.8 + rand() * 0.7;
      if (rand() < 0.55) pines.push({ x, y, z, s, ry: rand() * 6 });
      else leafy.push({ x, y, z, s, ry: rand() * 6 });
    }
    for (let k = 0; k < (hi ? 160 : 70); k++) {
      const x = area.x0 + rand() * area.w,
        z = area.z0 + rand() * area.h;
      const near = c.nearestSample(x, z, 3);
      if (near && near.dist < C.fence + 2) continue;
      rocks.push({
        x,
        y: c.ground(x, z) - 0.2,
        z,
        s: 0.5 + rand() * 1.6,
        rx: rand() * 3,
        ry: rand() * 3,
        sy: 0.4 + rand() * 0.6,
      });
    }
    for (let k = 0; k < (hi ? 300 : 120); k++) {
      const x = area.x0 + rand() * area.w,
        z = area.z0 + rand() * area.h;
      const near = c.nearestSample(x, z, 3);
      if (!near || near.dist < C.fence + 2 || near.dist > 60) continue;
      bushes.push({ x, y: c.ground(x, z), z, s: 0.7 + rand() * 0.9, ry: rand() * 6, sy: 0.7 });
    }
    // grass tufts in the rough beside the track (you can ride through these)
    for (let k = 0; k < (hi ? 2600 : 900); k++) {
      const s = rand() * c.L,
        i = c.index(s);
      const d = (rand() < 0.5 ? -1 : 1) * (TRACK_W / 2 + 1.5 + rand() * (C.fence - TRACK_W / 2));
      const x = c.px[i] + c.nx[i] * d,
        z = c.pz[i] + c.nz[i] * d;
      const near = c.nearestSample(x, z, 3);
      if (!near || near.dist < TRACK_W / 2 + 1.3) continue;
      if (c.distToStream(x, z).d < 5) continue;
      tufts.push({ x, y: c.ground(x, z), z, s: 0.6 + rand() * 0.8, ry: rand() * 6 });
    }
    const trunk = keep(new THREE.MeshLambertMaterial({ color: 0x5a3f28 }));
    const tg = new THREE.CylinderGeometry(0.18, 0.28, 3, 6);
    tg.translate(0, 1.5, 0);
    instanced(tg, trunk, pines.concat(leafy), hi);
    // a spruce as they stand round real courses (it was two smooth cones): four tiers of boughs whose rims
    // are jagged with the drooping bough tips, lit brighter at the tips than in the shaded heart and dark
    // underneath, the top tier drawn up into the leader. The shading is in the vertex colours, times each
    // tree's own green. 80 triangles, one draw call for every spruce
    const spruceG = (() => {
      const pos = [],
        cl = [];
      const tri = (a, b, d, ca, cb, cd) => {
        pos.push(...a, ...b, ...d);
        cl.push(ca, ca, ca, cb, cb, cb, cd, cd, cd);
      };
      const N = 10;
      [
        [2.0, 2.2, 2.6],
        [3.6, 1.75, 2.3],
        [5.0, 1.3, 2.1],
        [6.3, 0.85, 3.3],
      ].forEach(([y0, r, h], t) => {
        const apex = [0, y0 + h, 0],
          heart = [0, y0 + 0.5, 0];
        const rim = [];
        for (let k = 0; k < N; k++) {
          const a = (k / N) * Math.PI * 2 + t * 0.9,
            tip = k % 2 === 0,
            rr = tip ? r : r * 0.74;
          rim.push({
            p: [Math.cos(a) * rr, y0 + (tip ? -0.32 : 0.12), Math.sin(a) * rr],
            c: tip ? 1.05 : 0.8,
          });
        }
        for (let k = 0; k < N; k++) {
          const A = rim[k],
            B = rim[(k + 1) % N];
          tri(apex, B.p, A.p, 0.62, B.c, A.c); // the top, facing out and up
          tri(heart, A.p, B.p, 0.28, 0.5, 0.5); // the shaded underside
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
      g.computeVertexNormals();
      return g;
    })();
    const pineM = keep(new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true }));
    const green = (t, k) => tmp.setHSL(0.31 + ((k * 37) % 10) / 160, 0.45, 0.1 + ((k * 13) % 7) / 110); // spruce's dark blue-green
    instanced(spruceG, pineM, pines, hi, green);
    // a broadleaf crown as real ones grow (it was one smooth ball): lumpy clumps of leaves, a big one and two
    // smaller ones on its flanks, each corner pushed in or out by a hash of where it sits (so shared corners
    // stay together) and lit light on top, dark underneath where the leaves shade each other
    const clump = (r, detail, x, y, z) => {
      const g = new THREE.IcosahedronGeometry(r, detail);
      const P = g.attributes.position,
        cl = new Float32Array(P.count * 3);
      for (let k = 0; k < P.count; k++) {
        const px = P.getX(k),
          py = P.getY(k),
          pz = P.getZ(k);
        const hsh = Math.sin(px * 12.9898 + py * 78.233 + pz * 37.719) * 43758.5453;
        const f = 1 + (hsh - Math.floor(hsh) - 0.5) * 0.34;
        P.setXYZ(k, px * f, py * f * (py < 0 ? 0.78 : 0.95), pz * f);
        const v = 0.5 + 0.55 * Math.min(1, Math.max(0, (py / r) * 0.5 + 0.5));
        cl.set([v, v, v], k * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      return g.translate(x, y, z);
    };
    const leafG = (() => {
      const parts = [clump(2.5, 1, 0, 4.7, 0), clump(1.9, 0, 1.8, 3.8, 0.6), clump(1.8, 0, -1.6, 4.0, -0.8)];
      let n = 0;
      for (const g of parts) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3),
        cl = new Float32Array(n * 3);
      let o = 0;
      for (const g of parts) {
        pos.set(g.attributes.position.array, o * 3);
        cl.set(g.attributes.color.array, o * 3);
        o += g.attributes.position.count;
        g.dispose();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      g.computeVertexNormals();
      return g;
    })();
    const leafM = keep(new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true }));
    instanced(leafG, leafM, leafy, hi, (t, k) =>
      tmp.setHSL(0.2 + ((k * 29) % 10) / 120, 0.5, 0.33 + ((k * 7) % 5) / 60),
    );
    instanced(
      new THREE.DodecahedronGeometry(1, 0),
      keep(new THREE.MeshLambertMaterial({ color: 0x8c8a84, flatShading: true })),
      rocks,
      hi,
    );
    const bushG = new THREE.IcosahedronGeometry(1, 1);
    bushG.translate(0, 0.5, 0);
    instanced(
      bushG,
      keep(new THREE.MeshLambertMaterial({ color: 0x4d7a2e, flatShading: true })),
      bushes,
      false,
    );
    const reedG = new THREE.CylinderGeometry(0.02, 0.03, 1.4, 4);
    reedG.translate(0, 0.7, 0);
    instanced(reedG, keep(new THREE.MeshLambertMaterial({ color: 0x5d7a2e })), pondReeds, false);
    const tuftG = new THREE.ConeGeometry(0.22, 0.55, 4, 1, true);
    tuftG.translate(0, 0.25, 0);
    instanced(
      tuftG,
      keep(new THREE.MeshLambertMaterial({ color: 0x6f9a3a, side: THREE.DoubleSide })),
      tufts,
      false,
      (t, k) => tmp.setHSL(0.22 + (k % 5) / 80, 0.5, 0.32 + (k % 3) / 30),
    );
  }

  // ---- distant mountains and clouds
  {
    // two ranges all the way round: a nearer, bluer one and a taller, paler one behind it with snow on
    // the peaks. Each is one ring of ridges; the farther, the more the air washes the colour out.
    const cx = 30,
      cz = 100;
    const haze = new THREE.Color(0xb4cadb);
    const rangeM = keep(new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
    for (const [R, base, amp, rockHex, wash, snowLine] of [
      [700, 50, 1, 0x3f5a44, 0.32, 999],
      [980, 120, 1.6, 0x56687a, 0.4, 300],
    ]) {
      const M = 220;
      const ph = [0, 1, 2, 3, 4, 5].map(() => rand() * 6.28);
      const rows = [
        [R - 90, -30, 0],
        [R - 45, 0.5, 1],
        [R, 1, 2],
        [R + 70, 0.25, 3],
      ];
      const pos = [],
        col = [],
        idx = [];
      const rock = new THREE.Color(rockHex),
        snow = new THREE.Color(0xf4f7fa),
        cc = new THREE.Color();
      for (let i = 0; i <= M; i++) {
        const a = (i / M) * Math.PI * 2;
        let h =
          base +
          amp *
            (40 * Math.sin(2 * a + ph[0]) +
              55 * Math.abs(Math.sin(5 * a + ph[1])) +
              38 * Math.abs(Math.sin(11 * a + ph[2])) +
              16 * Math.abs(Math.sin(27 * a + ph[3])) +
              6 * Math.sin(61 * a + ph[4]));
        h = Math.max(base * 0.6, h);
        for (const [r, f, row] of rows) {
          const y = row === 0 ? f : h * f - 20;
          pos.push(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
          cc.copy(rock).lerp(haze, wash + (row === 0 ? 0.1 : 0));
          if (y > snowLine) cc.copy(snow).lerp(haze, 0.25);
          else if (y > snowLine - 30) cc.lerp(snow, ((y - snowLine + 30) / 30) * 0.6);
          col.push(cc.r, cc.g, cc.b);
        }
      }
      for (let i = 0; i < M; i++)
        for (let k = 0; k < rows.length - 1; k++) {
          const a = i * rows.length + k,
            b = a + 1,
            d = a + rows.length,
            e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
      const g = keep(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, rangeM);
      m.material.side = THREE.DoubleSide;
      m.frustumCulled = false;
      scene.add(m);
    }
    const cloudM = keep(
      new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0x9aa4b0,
        transparent: true,
        opacity: 0.92,
        fog: false,
      }),
    );
    const cg = keep(new THREE.IcosahedronGeometry(1, 1));
    for (let k = 0; k < 14; k++) {
      const a = rand() * Math.PI * 2,
        r = 400 + rand() * 500;
      const cl = new THREE.Group();
      for (let b = 0; b < 5; b++) {
        const m = new THREE.Mesh(cg, cloudM);
        m.position.set((b - 2) * 18 + rand() * 8, rand() * 6, rand() * 14);
        m.scale.set(18 + rand() * 12, 9 + rand() * 6, 14 + rand() * 8);
        cl.add(m);
      }
      cl.position.set(cx + Math.cos(a) * r, 170 + rand() * 90, cz + Math.sin(a) * r);
      cl.rotation.y = rand() * 3;
      scene.add(cl);
    }
  }

  return {
    sun,
    sky,
    jumpGroups,
    waterTex,
    update(focus, t) {
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(SUN_DIR, 160);
      sky.position.copy(focus);
      waterTex.offset.y = -t * 0.12;
      waterTex.offset.x = Math.sin(t * 0.7) * 0.02;
    },
    dispose() {
      for (const d of disposables) d.dispose && d.dispose();
    },
  };
}

/* A small square hay bale, as real ones are (it was a box): slightly pillowed, the sides bulging where the
   baler packed them, edges rounded off, the surface rough with loose straw, and the two baling twines that
   run lengthwise round it (vertex colour: one material, still one mesh). 1.2 x 0.45 x 0.6 m. */
// Merge geometries (position, normal, uv, and colour if all have it) into one non-indexed geometry.
function mergeSimple(list) {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  const names = [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ];
  if (flat.every((g) => g.attributes.color)) names.push(['color', 3]); // vertex colours, when every part has them
  for (const [name, size] of names) {
    const arr = new Float32Array(flat.reduce((n, g) => n + g.attributes.position.count, 0) * size);
    let o = 0;
    for (const g of flat) {
      arr.set(g.attributes[name].array, o);
      o += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  out.computeBoundingSphere();
  return out;
}

// The show-jump standards, built once: a wing (post at x 0, its panel fanning out along +x), a plain
// standard, and the cups the poles rest in (at heights 0.35 / 0.65 / 0.95, on the track side of each post)
function makeWingKit(keep) {
  const B = (w, h, d, x, y, z, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);
  const rail = Math.hypot(1, 0.65);
  const wing = mergeSimple([
    B(0.12, 1.6, 0.12, 0, 0.8, 0), // post
    B(0.08, 0.85, 0.08, 1, 0.425, 0), // outer upright
    B(rail, 0.1, 0.05, 0.5, 1.175, 0, Math.atan2(-0.65, 1)), // sloped top rail
    ...[0.3, 0.55, 0.8].map((y) => B(1, 0.09, 0.03, 0.5, y, 0)), // slats
    B(0.12, 0.06, 0.7, 0, 0.03, 0), // feet
    B(0.08, 0.06, 0.6, 1, 0.03, 0),
  ]);
  const std = mergeSimple([B(0.1, 1.3, 0.1, 0, 0.65, 0), B(0.1, 0.06, 0.6, 0, 0.03, 0)]);
  const cup = (x) => [0.35, 0.65, 0.95].map((y) => B(0.1, 0.05, 0.13, x, y - 0.09, 0));
  return {
    wing: keep(wing),
    std: keep(std),
    cupsEnd: keep(mergeSimple(cup(-0.1))),
    cupsMid: keep(mergeSimple([...cup(-0.1), ...cup(0.1)])),
    cupM: keep(new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.4, metalness: 0.7 })),
  };
}

function makeBale(rand) {
  const L = 0.6,
    H = 0.225,
    W = 0.3;
  const body = new THREE.BoxGeometry(2 * L, 2 * H, 2 * W, 10, 4, 6).toNonIndexed();
  const p = body.attributes.position;
  // jitter must agree for vertices that share a position, or the faces would tear apart: key by position
  const jit = new Map();
  for (let k = 0; k < p.count; k++) {
    let x = p.getX(k),
      y = p.getY(k),
      z = p.getZ(k);
    const u = x / L,
      v = y / H,
      w = z / W;
    // round the long edges and the corners in
    const edge = Math.max(0, Math.abs(v) * Math.abs(w) - 0.55) / 0.45;
    y *= 1 - 0.1 * edge;
    z *= 1 - 0.1 * edge;
    const endEdge = Math.max(0, Math.abs(u) * Math.max(Math.abs(v), Math.abs(w)) - 0.8) / 0.2;
    x *= 1 - 0.03 * endEdge;
    // the pillow: sides bulge out toward the middle of the length
    const bulge = 1 + 0.05 * (1 - u * u);
    y *= bulge;
    z *= bulge;
    const key = `${p.getX(k).toFixed(3)},${p.getY(k).toFixed(3)},${p.getZ(k).toFixed(3)}`;
    if (!jit.has(key)) jit.set(key, [(rand() - 0.5) * 0.018, (rand() - 0.5) * 0.018, (rand() - 0.5) * 0.018]);
    const j = jit.get(key);
    p.setXYZ(k, x + j[0], y + j[1], z + j[2]);
  }
  body.computeVertexNormals();
  const col = (g, c) => {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(c), 3));
    return g.index ? g.toNonIndexed() : g;
  };
  const parts = [col(body, 1)];
  for (const tz of [-0.1, 0.1]) {
    parts.push(
      col(new THREE.BoxGeometry(2 * L + 0.02, 0.014, 0.022).translate(0, H * 1.05 + 0.006, tz), 0.42),
      col(new THREE.BoxGeometry(2 * L + 0.02, 0.014, 0.022).translate(0, -H - 0.004, tz), 0.42),
      col(new THREE.BoxGeometry(0.014, 2 * H + 0.02, 0.022).translate(L + 0.008, 0, tz), 0.42),
      col(new THREE.BoxGeometry(0.014, 2 * H + 0.02, 0.022).translate(-L - 0.008, 0, tz), 0.42),
    );
  }
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
    ['color', 3],
  ]) {
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const g of parts) {
      arr.set(g.attributes[name].array, o);
      o += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
