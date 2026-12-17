/* The level: Sunset Plaza, a city square ringed by buildings, with things to bump into and crates to smash. */

const ARENA = 38; // the play area is -ARENA..ARENA on x and z
const colliders = []; // {c:true,x,z,r} circles and {x0,x1,z0,z1} boxes
const crates = [];

function canvasTex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep[0], rep[1]);
  t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  return t;
}

// Speckle noise drawn into a canvas, for worn, natural-looking surfaces.
function gfxNoise(g, w, h, n, alpha, light = '#fff', dark = '#000') {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = Math.random() * alpha;
    g.fillStyle = Math.random() < 0.5 ? light : dark;
    const s = Math.random() < 0.9 ? 1 : 2 + Math.random() * 3;
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
  g.globalAlpha = 1;
}
const TEX = HQ ? 512 : 256;

/* ---------- ground ---------- */
{
  // stone paving: staggered slabs in warm sandstone shades, dark grout, wear and stains
  const pave = canvasTex(
    TEX,
    TEX,
    (g, w, h) => {
      g.fillStyle = '#6e5f52';
      g.fillRect(0, 0, w, h);
      const rows = 4,
        rh = h / rows,
        tones = ['#cdb59a', '#c4a98b', '#d6c0a4', '#bba083', '#d1b796', '#c7b29a'];
      for (let r = 0; r < rows; r++) {
        const off = r % 2 ? w / 4 : 0;
        for (let c = -1; c < 3; c++) {
          const x = c * (w / 2) + off;
          g.fillStyle = pick(tones);
          g.fillRect(x + 2, r * rh + 2, w / 2 - 4, rh - 4);
          // soft edge darkening on each slab
          const gr = g.createLinearGradient(0, r * rh, 0, r * rh + rh);
          gr.addColorStop(0, 'rgba(255,255,255,0.08)');
          gr.addColorStop(1, 'rgba(0,0,0,0.12)');
          g.fillStyle = gr;
          g.fillRect(x + 2, r * rh + 2, w / 2 - 4, rh - 4);
        }
      }
      gfxNoise(g, w, h, w * h * 0.08, 0.18, '#fff6e6', '#3a2e24');
      for (let i = 0; i < 6; i++) {
        g.globalAlpha = 0.07;
        g.fillStyle = '#2e241c';
        g.beginPath();
        g.ellipse(rand(0, w), rand(0, h), rand(8, 30), rand(6, 20), rand(0, 3), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    },
    [14, 14],
  );
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA * 2 + 4, ARENA * 2 + 4),
    pbr('#ffe9cc', { map: pave, rough: 0.88 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // a ring of darker stone around the fountain
  const inlay = new THREE.Mesh(new THREE.RingGeometry(5.2, 7.2, 64), pbr('#8d7a66', { rough: 0.8 }));
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.y = 0.01;
  inlay.receiveShadow = true;
  scene.add(inlay);

  // asphalt road around the plaza
  const asphalt = canvasTex(
    TEX,
    TEX,
    (g, w, h) => {
      g.fillStyle = '#3d3f45';
      g.fillRect(0, 0, w, h);
      gfxNoise(g, w, h, w * h * 0.25, 0.35, '#8a8c92', '#1c1d21');
      g.strokeStyle = 'rgba(20,20,24,0.6)';
      g.lineWidth = 1.2;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        let x = rand(0, w),
          y = rand(0, h);
        g.moveTo(x, y);
        for (let k = 0; k < 6; k++) g.lineTo((x += rand(-18, 18)), (y += rand(-18, 18)));
        g.stroke();
      }
    },
    [40, 40],
  );
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    pbr('#ffffff', { map: asphalt, rough: 0.92 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = -0.02;
  road.receiveShadow = true;
  scene.add(road);
  const curb = pbr('#b7b1a8', { rough: 0.85 });
  for (const [sx, sz, x, z] of [
    [ARENA * 2 + 6, 1, 0, ARENA + 2.5],
    [ARENA * 2 + 6, 1, 0, -ARENA - 2.5],
    [1, ARENA * 2 + 6, ARENA + 2.5, 0],
    [1, ARENA * 2 + 6, -ARENA - 2.5, 0],
  ])
    part(BOX, curb, sx, 0.35, sz, x, 0.17, z, scene);
  // road markings, all in one instanced mesh
  const marks = [];
  for (let i = -6; i <= 6; i++)
    for (const s of [1, -1]) marks.push([i * 7, s * (ARENA + 8), 0], [s * (ARENA + 8), i * 7, 1]);
  const im = new THREE.InstancedMesh(BOX, pbr('#e8d8a0', { rough: 0.6 }), marks.length);
  const m4 = new THREE.Matrix4();
  marks.forEach(([x, z, r], i) =>
    im.setMatrixAt(
      i,
      m4.compose(new V3(x, 0.01, z), new THREE.Quaternion(), new V3(r ? 0.3 : 3, 0.02, r ? 3 : 0.3)),
    ),
  );
  im.receiveShadow = true;
  scene.add(im);
}

/* ---------- buildings ---------- */
{
  // facade: plaster with window frames, sills and glass; the glass part is shiny (low roughness)
  const drawFacade = (g, w, h, rough) => {
    g.fillStyle = rough ? '#e6e6e6' : '#ffffff';
    g.fillRect(0, 0, w, h);
    if (!rough) gfxNoise(g, w, h, w * h * 0.05, 0.12, '#ffffff', '#555');
    const cw = w / 2,
      ch = h / 2;
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const x = i * cw + cw * 0.2,
          y = j * ch + ch * 0.18,
          ww = cw * 0.6,
          wh = ch * 0.62;
        if (rough) {
          g.fillStyle = '#1a1a1a'; // glass: shiny
          g.fillRect(x, y, ww, wh);
          continue;
        }
        g.fillStyle = '#d9d4cc';
        g.fillRect(x - 4, y - 4, ww + 8, wh + 10);
        const gr = g.createLinearGradient(0, y, 0, y + wh);
        gr.addColorStop(0, '#9cc6ec');
        gr.addColorStop(0.5, '#4d6f97');
        gr.addColorStop(1, '#2b3c58');
        g.fillStyle = gr;
        g.fillRect(x, y, ww, wh);
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.moveTo(x, y + wh * 0.6);
        g.lineTo(x + ww * 0.5, y);
        g.lineTo(x + ww * 0.75, y);
        g.lineTo(x, y + wh);
        g.fill();
        g.fillStyle = '#e9e5de';
        g.fillRect(x + ww / 2 - 1.5, y, 3, wh);
        g.fillStyle = '#bdb6aa';
        g.fillRect(x - 6, y + wh + 4, ww + 12, 6);
      }
  };
  const facadeMap = canvasTex(TEX / 2, TEX / 2, (g, w, h) => drawFacade(g, w, h, false));
  const facadeRough = canvasTex(TEX / 2, TEX / 2, (g, w, h) => drawFacade(g, w, h, true));
  facadeRough.encoding = THREE.LinearEncoding;

  // made-up shop signs
  const SHOPS = [
    ['CAFE LUNA', '#2f6f5e', '#f6e7c8'],
    ['NOODLE BAR', '#b8322a', '#fff1d6'],
    ['PIXEL TOYS', '#3b4fb8', '#ffe066'],
    ['BAKERY', '#8a5a2b', '#fff4e0'],
    ['BOOKS', '#2a2a3a', '#f0d9a8'],
    ['ARCADE', '#6a2fb8', '#7ff6ff'],
    ['FLOWERS', '#2f8a4a', '#ffd1e8'],
    ['PIZZA', '#c4462a', '#fff1c8'],
  ];
  const awningCols = ['#c8423a', '#2f7a5a', '#3a5fb8', '#d98a2a', '#7a3ab8', '#2a8a9a'];
  const colors = ['#e8b48f', '#ead29a', '#a9d3c6', '#c3b6e6', '#eaa7b8', '#b5cfe6', '#e9c08f', '#cfe0a8'];
  let k = 0;
  const shopTex = (name, bg, fg) =>
    canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      g.font = 'bold 34px Nunito, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(name, w / 2, h / 2 + 2);
    });
  const storefront = canvasTex(TEX / 2, TEX / 4, (g, w, h) => {
    g.fillStyle = '#3a3530';
    g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#f3dcb0');
    gr.addColorStop(1, '#8a6a4a');
    g.fillStyle = gr; // warm lit interior seen through the glass
    g.fillRect(w * 0.06, h * 0.12, w * 0.5, h * 0.8);
    g.fillStyle = '#5a4030';
    g.fillRect(w * 0.66, h * 0.2, w * 0.24, h * 0.8); // door
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(w * 0.06, h * 0.12, w * 0.5, 4);
  });
  const building = (x, z, w, d, h, face) => {
    const map = facadeMap.clone(),
      rmap = facadeRough.clone();
    map.needsUpdate = rmap.needsUpdate = true;
    map.repeat.set(Math.max(1, Math.round(w / 5)), Math.max(1, Math.round(h / 5)));
    rmap.repeat.copy(map.repeat);
    const mat = new THREE.MeshStandardMaterial({
      color: colors[k % colors.length],
      map,
      roughnessMap: rmap,
      roughness: 1,
      metalness: 0.05,
    });
    const m = part(BOX, mat, w, h, d, x, h / 2, z, scene);
    m.castShadow = false;
    part(BOX, pbr('#5b4e62', { rough: 0.8 }), w + 0.6, 0.6, d + 0.6, x, h + 0.3, z, scene).castShadow = false;
    part(BOX, pbr('#d8d2c8', { rough: 0.9 }), w + 0.3, 0.35, d + 0.3, x, 4.4, z, scene).castShadow = false;
    // roof details: water tank, vents, an aerial
    if (k % 2) part(CYL, pbr('#8a7f78', { rough: 0.7 }), 1.3, 2.2, 1.3, x + w / 4, h + 1.7, z, scene);
    part(BOX, pbr('#c9c5bf', { rough: 0.6, metal: 0.4 }), 1.6, 1, 1.2, x - w / 4, h + 1.1, z + 1, scene);
    part(CYL, pbr('#444', { metal: 0.8, rough: 0.4 }), 0.05, 4, 0.05, x, h + 2.6, z - 1, scene);
    // the shop on the ground floor, facing the plaza
    const [sx, sz] = face;
    const shop = SHOPS[k % SHOPS.length];
    const fw = (sx ? d : w) * 0.8;
    const fx = x + sx * (w / 2 + 0.05),
      fz = z + sz * (d / 2 + 0.05);
    const front = new THREE.Mesh(
      new THREE.PlaneGeometry(fw, 3.4),
      pbr('#ffffff', { map: storefront, rough: 0.25 }),
    );
    front.position.set(fx, 1.7, fz);
    front.lookAt(fx + sx, 1.7, fz + sz);
    scene.add(front);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(fw * 0.7, fw * 0.7 * 0.25),
      new THREE.MeshStandardMaterial({
        map: shopTex(...shop),
        emissive: '#ffffff',
        emissiveMap: null,
        emissiveIntensity: 0.15,
        roughness: 0.5,
      }),
    );
    sign.position.set(fx + sx * 0.02, 3.95, fz + sz * 0.02);
    sign.lookAt(fx + sx * 2, 3.95, fz + sz * 2);
    scene.add(sign);
    const awn = part(
      BOX,
      pbr(awningCols[k % awningCols.length], { rough: 0.95 }),
      sx ? 1.6 : fw,
      0.08,
      sx ? fw : 1.6,
      fx + sx * 0.75,
      3.45,
      fz + sz * 0.75,
      scene,
    );
    awn.rotation.set(sz * 0.3, 0, -sx * 0.3);
    awn.castShadow = false;
    k++;
  };
  const R = ARENA + 14;
  for (let i = -3; i <= 3; i++) {
    building(i * 13, R, 12, 10, rand(14, 30), [0, -1]);
    building(i * 13, -R, 12, 10, rand(14, 30), [0, 1]);
    building(R, i * 13, 10, 12, rand(14, 30), [-1, 0]);
    building(-R, i * 13, 10, 12, rand(14, 30), [1, 0]);
  }
  // far skyline (lost in the haze), one instanced mesh
  const n = 40,
    far = new THREE.InstancedMesh(BOX, farTowerMat(), n),
    m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      r = rand(100, 140),
      hh = rand(25, 70);
    far.setMatrixAt(
      i,
      m4.compose(
        new V3(Math.cos(a) * r, hh / 2, Math.sin(a) * r),
        new THREE.Quaternion(),
        new V3(rand(8, 16), hh, rand(8, 16)),
      ),
    );
  }
  scene.add(far);
  // soft clouds
  const cloud = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#ffffff',
    emissiveIntensity: 0.35,
    roughness: 1,
    fog: false,
  });
  for (let i = 0; i < 10; i++) {
    const c = group(scene, rand(-180, 180), rand(70, 100), rand(-180, 180));
    for (let j = 0; j < 5; j++) {
      const s = rand(5, 9);
      const b = part(SPHERE, cloud, s * 1.5, s * 0.7, s, j * 7 - 14, rand(-1, 1.5), rand(-3, 3), c);
      b.castShadow = b.receiveShadow = false;
    }
  }
}

/* Far towers had no windows at all: pale blank boxes behind every shot of the plaza. Faint window rows are
   drawn in the shader from world position, so every tower gets the same 3 m floors whatever its height
   (no texture, no extra draw call); the roof stays plain and the haze keeps them soft. */
function farTowerMat() {
  const m = pbr('#9fb2cc', { rough: 0.9, unique: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFarW;\nvarying vec3 vFarN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vFarW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        #else
          vFarW = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif
        vFarN = normal;`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFarW;\nvarying vec3 vFarN;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float side = 1.0 - step(0.5, abs(vFarN.y));
          float u = abs(vFarN.x) > 0.5 ? vFarW.z : vFarW.x;
          vec2 c = vec2(u / 3.0, vFarW.y / 3.4);
          vec2 f = fract(c);
          vec2 aa = fwidth(c) * 1.5;
          float win = smoothstep(0.2, 0.2 + aa.x, f.x) * (1.0 - smoothstep(0.78 - aa.x, 0.78, f.x))
            * smoothstep(0.32, 0.32 + aa.y, f.y) * (1.0 - smoothstep(0.8 - aa.y, 0.8, f.y));
          // a few windows catch the sky a little brighter, so the grid is not a flat pattern
          float lit = step(0.86, fract(sin(dot(floor(c), vec2(12.9898, 78.233))) * 43758.5453));
          float ground = step(3.0, vFarW.y);
          diffuseColor.rgb *= mix(1.0, mix(0.68, 1.12, lit), win * side * ground);
        }`,
      );
  };
  m.customProgramCacheKey = () => 'farTower';
  return m;
}

/* ---------- props ---------- */
function addCircle(x, z, r) {
  colliders.push({ c: true, x, z, r });
}
function addBox(x, z, w, d) {
  colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
}
// fountain in the middle, as real tiered plaza fountains are (the basin was a ring on a drum and the water just
// eight arcs): a moulded stone basin (a plinth, the wall and a rounded coping lip over it), the tiered column,
// water standing in both bowls and spilling over their lips as thin sheets streaked with flow, foam where the
// sheets land, and the arcing jets into the basin
const gfxWaterMat = new THREE.MeshStandardMaterial({
  color: '#3a8fc0',
  roughness: 0.05,
  metalness: 0.2,
  transparent: true,
  opacity: 0.85,
});
const gfxJetMat = new THREE.MeshStandardMaterial({
  color: '#dff6ff',
  emissive: '#9fdcff',
  emissiveIntensity: 0.25,
  roughness: 0.1,
  transparent: true,
  opacity: 0.6,
  depthWrite: false,
});
const gfxJets = [];
// a falling sheet of water: broken vertical streaks, scrolled downwards to flow
const gfxSheetTex = canvasTex(
  64,
  128,
  (g, w, h) => {
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * w,
        wd = 1 + Math.random() * 2.5;
      let y = -Math.random() * h;
      while (y < h) {
        const len = 10 + Math.random() * 50;
        g.fillStyle = `rgba(255,255,255,${0.18 + Math.random() * 0.5})`;
        g.fillRect(x, y, wd, len);
        y += len + Math.random() * 14;
      }
    }
  },
  [6, 1],
);
const gfxSheetMat = new THREE.MeshStandardMaterial({
  color: '#e8f8ff',
  emissive: '#9fdcff',
  emissiveIntensity: 0.2,
  map: gfxSheetTex,
  roughness: 0.1,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const gfxFoamMat = new THREE.MeshBasicMaterial({
  map: canvasTex(
    128,
    32,
    (g, w, h) => {
      for (let i = 0; i < 500; i++) {
        g.fillStyle = `rgba(255,255,255,${Math.random() * 0.6})`;
        g.beginPath();
        g.arc(Math.random() * w, Math.random() * h, 0.5 + Math.random() * 2, 0, 7);
        g.fill();
      }
    },
    [8, 1],
  ),
  transparent: true,
  opacity: 0.7,
  depthWrite: false,
});
let gfxFoam = null;
{
  const stone = pbr('#978c7b', { rough: 0.8 }); // weathered limestone (paler blew out to white in this sun)
  const f = group(scene);
  const V2 = (pts) => pts.map(([r, y]) => new THREE.Vector2(r, y));
  // the basin, turned in one: up the plinth and the wall, over the rounded coping, down inside to the floor
  const basin = new THREE.Mesh(
    new THREE.LatheGeometry(
      V2([
        [4.36, 0],
        [4.36, 0.15],
        [4.2, 0.2],
        [4.2, 0.74],
        [4.3, 0.78],
        [4.38, 0.84],
        [4.37, 0.93],
        [4.28, 0.99],
        [4.08, 1.0],
        [3.8, 0.96],
        [3.8, 0.6],
        [0, 0.6],
      ]),
      48,
    ),
    stone,
  );
  basin.castShadow = basin.receiveShadow = true;
  f.add(basin);
  const WY = 0.88; // the basin's water
  const lathe = new THREE.LatheGeometry(
    V2([
      [0.9, 0],
      [0.5, 0.3],
      [0.35, 1.4],
      [1.5, 1.6],
      [1.6, 1.75],
      [0.3, 1.8],
      [0.25, 2.6],
      [0.8, 2.75],
      [0.15, 2.9],
    ]),
    24,
  );
  const col = new THREE.Mesh(lathe, stone);
  col.position.y = 0.7;
  col.castShadow = col.receiveShadow = true;
  f.add(col);
  const flat = (g, y) => g.rotateX(-Math.PI / 2).translate(0, y, 0);
  // water standing in the basin and in both bowls
  f.add(
    new THREE.Mesh(
      mergeBufferGeos([
        flat(new THREE.CircleGeometry(3.8, 48), WY),
        flat(new THREE.CircleGeometry(1.52, 32), 2.52),
        flat(new THREE.CircleGeometry(0.74, 24), 3.48),
      ]),
      gfxWaterMat,
    ),
  );
  // the sheets spilling over each bowl's lip, flaring a little as they fall
  const sheets = new THREE.Mesh(
    mergeBufferGeos([
      new THREE.CylinderGeometry(1.63, 1.74, 2.45 - WY, 40, 1, true).translate(0, (2.45 + WY) / 2, 0),
      new THREE.CylinderGeometry(0.82, 0.9, 3.45 - 2.52, 28, 1, true).translate(0, (3.45 + 2.52) / 2, 0),
    ]),
    gfxSheetMat,
  );
  sheets.userData.dynamic = true;
  f.add(sheets);
  // foam where they land
  gfxFoam = new THREE.Mesh(
    mergeBufferGeos([
      flat(new THREE.RingGeometry(1.6, 2.15, 40), WY + 0.01),
      flat(new THREE.RingGeometry(0.8, 1.1, 28), 2.53),
    ]),
    gfxFoamMat,
  );
  gfxFoam.userData.dynamic = true;
  f.add(gfxFoam);
  // arcing jets from the upper bowl into the basin, one mesh (they were eight)
  const arcs = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pts = [];
    for (let t = 0; t <= 1.001; t += 0.1) {
      const r = 1.5 + t * 1.9;
      pts.push(new V3(Math.cos(a) * r, 2.45 + Math.sin(t * Math.PI) * 0.7 - t * 1.6, Math.sin(a) * r));
    }
    arcs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.06, 5));
  }
  const jets = new THREE.Mesh(mergeBufferGeos(arcs), gfxJetMat);
  jets.userData.dynamic = true;
  f.add(jets);
  gfxJets.push(jets);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 1.1, 6), gfxJetMat);
  top.position.y = 4.1;
  f.add(top);
  top.userData.dynamic = true;
  gfxJets.push(top);
  addCircle(0, 0, 4.4);
}
// Moving water: the jets shimmer and spray drops into the basin.
function updateWorld(dt, t) {
  gfxJetMat.opacity = 0.5 + Math.sin(t * 9) * 0.08;
  gfxJetMat.emissiveIntensity = 0.2 + Math.sin(t * 13) * 0.08;
  gfxJets[gfxJets.length - 1].scale.y = 1 + Math.sin(t * 7) * 0.12;
  gfxSheetTex.offset.y = (t * 0.9) % 1; // the sheets flow down
  gfxFoam.rotation.y = t * 0.25;
  gfxFoamMat.opacity = 0.6 + Math.sin(t * 5) * 0.1;
  if (Math.random() < dt * (LOWFX ? 10 : 25)) {
    const a = rand(0, Math.PI * 2);
    emit(sparkPool, new V3(Math.cos(a) * 3.4, 0.95, Math.sin(a) * 3.4), {
      vx: Math.cos(a) * 0.5,
      vy: rand(1.5, 3),
      vz: Math.sin(a) * 0.5,
      color: '#d8f3ff',
      size: 0.05,
      life: 0.5,
      grav: 14,
    });
  }
}
// trees in planters: a trunk with branches and clumps of leaves
const treeMat = [
  pbr('#4f9a4a', { rough: 0.9, flatShading: true, vertexColors: true }),
  pbr('#5fae4f', { rough: 0.9, flatShading: true, vertexColors: true }),
  pbr('#3f8a45', { rough: 0.9, flatShading: true, vertexColors: true }),
];
// a leaf clump as a real tree's canopy has them: lumpy (each corner pushed in or out by a hash of where it
// sits, so shared corners stay welded) and lit lighter on top, darker underneath where the leaves shade
// each other. The clumps only turn about the vertical, so the shading stays the right way up
const LEAF = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1),
    P = g.attributes.position,
    col = new Float32Array(P.count * 3),
    v = new V3();
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k);
    const h = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453;
    v.multiplyScalar(0.84 + 0.3 * (h - Math.floor(h)));
    if (v.y < 0) v.y *= 0.8;
    P.setXYZ(k, v.x, v.y, v.z);
    col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = 0.5 + 0.62 * THREE.MathUtils.smoothstep(v.y, -0.8, 0.9);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
})();
// the planter's coping: a flat stone ring over the wall's lip, the soil showing inside it
const COPING = new THREE.LatheGeometry(
  [
    [1.12, 0.1],
    [1.12, 0],
    [1.42, 0],
    [1.42, 0.1],
    [1.12, 0.1],
  ].map(([r, y]) => new THREE.Vector2(r, y)),
  28,
);
function tree(x, z) {
  const t = group(scene, x, 0, z);
  part(CYL, pbr('#b8ae9e', { rough: 0.85 }), 1.3, 0.7, 1.3, 0, 0.35, 0, t);
  // a dressed stone coping round the planter's lip, a little wider than its wall, as on a real plaza
  part(COPING, pbr('#d6cdbf', { rough: 0.7 }), 1, 1, 1, 0, 0.68, 0, t);
  part(CYL, pbr('#4a3a2a', { rough: 1 }), 1.15, 0.08, 1.15, 0, 0.71, 0, t);
  const bark = pbr('#6b4a32', { rough: 0.95 });
  part(CYL, bark, 0.22, 3, 0.22, 0, 2.1, 0, t);
  for (const [bx, by, bz, rz, rx] of [
    [0.4, 3.1, 0, -0.7, 0],
    [-0.35, 3.3, 0.2, 0.7, 0.3],
    [0, 3.5, -0.4, 0, -0.7],
  ])
    part(CYL, bark, 0.1, 1.2, 0.1, bx, by, bz, t).rotation.set(rx, 0, rz);
  for (const [lx, ly, lz, s] of [
    [0, 4.3, 0, 1.6],
    [0.9, 3.9, 0.2, 1.1],
    [-0.9, 4.0, 0.3, 1.15],
    [0.2, 4.0, -0.9, 1.1],
    [-0.2, 5.1, 0.1, 1.0],
  ]) {
    const l = part(LEAF, pick(treeMat), s, s * 0.85, s, lx, ly, lz, t);
    l.rotation.y = rand(0, 6.28);
  }
  addCircle(x, z, 1.4);
}
// a classic cast-iron town-square lamppost, as real ones stand (it was a pole with an arm, a cone and a
// little ball): a moulded base, a slim shaft with collars, a frosted acorn globe that glows, and a cap with a
// finial. Each part is a lathe turned once and shared by every lamp; one material for every globe (glow()
// made a new one per call, which kept them from batching)
const lampGlobeMat = new THREE.MeshStandardMaterial({
  color: '#f3eee0',
  emissive: '#ffe2a0',
  emissiveIntensity: 0.75,
  roughness: 0.35,
});
let LAMP_G = null;
function lampGeos() {
  if (LAMP_G) return LAMP_G;
  const lathe = (pts, n) =>
    new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(r, y)),
      n,
    );
  LAMP_G = {
    post: mergeBufferGeos([
      lathe(
        [
          [0.001, 0],
          [0.34, 0],
          [0.34, 0.1],
          [0.29, 0.15],
          [0.27, 0.62],
          [0.31, 0.68],
          [0.31, 0.74],
          [0.2, 0.82],
          [0.17, 0.95],
          [0.12, 1.08],
          [0.09, 1.2],
          [0.08, 3.85],
          [0.115, 3.9],
          [0.115, 3.98],
          [0.08, 4.03],
          [0.09, 4.18],
          [0.17, 4.3],
          [0.19, 4.36],
          [0.001, 4.36],
        ],
        12,
      ),
      // the cap over the globe, flaring out and up to a pointed finial
      lathe(
        [
          [0.001, 5.1],
          [0.22, 5.1],
          [0.29, 5.15],
          [0.22, 5.22],
          [0.07, 5.3],
          [0.045, 5.44],
          [0.075, 5.5],
          [0.001, 5.64],
        ],
        12,
      ),
    ]),
    // an acorn: wide low down, narrowing to the cap
    globe: lathe(
      [
        [0.001, 4.36],
        [0.18, 4.38],
        [0.29, 4.5],
        [0.33, 4.68],
        [0.31, 4.86],
        [0.25, 5.0],
        [0.2, 5.1],
        [0.001, 5.11],
      ],
      16,
    ),
  };
  return LAMP_G;
}
function lamp(x, z) {
  const l = group(scene, x, 0, z);
  const G = lampGeos();
  part(G.post, pbr('#2e2a33', { rough: 0.45, metal: 0.7 }), 1, 1, 1, 0, 0, 0, l);
  part(G.globe, lampGlobeMat, 1, 1, 1, 0, 0, 0, l).castShadow = false;
  addCircle(x, z, 0.35);
}
/* A parked saloon car, modelled on a real one (it was three boxes on cylinders): a body drawn from its side
   profile (low nose, hood, boot, bumpers) with round wheel arches cut in, a glass cabin narrower than the
   body as real cars taper in above the waist, a painted roof and pillar over it, tyres with silver hubs set
   into the arches, and head and tail lights. Shapes are built once and shared by every car. */
let CAR_G = null;
function carGeos() {
  if (CAR_G) return CAR_G;
  const shapeOf = (pts) => {
    const sh = new THREE.Shape();
    pts.forEach(([zz, yy], i) => (i ? sh.lineTo(zz, yy) : sh.moveTo(zz, yy)));
    return sh;
  };
  const body = new THREE.Shape();
  body.moveTo(-2.0, 0.34);
  for (const cz of [-1.3, 1.3]) {
    body.lineTo(cz - 0.5, 0.34);
    body.lineTo(cz - 0.5, 0.42);
    body.absarc(cz, 0.42, 0.5, Math.PI, 0, true);
    body.lineTo(cz + 0.5, 0.34);
  }
  for (const [zz, yy] of [
    [2.08, 0.34],
    [2.17, 0.6],
    [2.13, 0.82],
    [1.95, 0.95],
    [0.95, 1.08],
    [-1.6, 1.08],
    [-2.03, 1.03],
    [-2.15, 0.8],
    [-2.12, 0.5],
  ])
    body.lineTo(zz, yy);
  const opts = (depth, bev) => ({
    depth,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: 8,
  });
  const bodyG = new THREE.ExtrudeGeometry(body, opts(1.7, 0.1)).translate(0, 0, -0.85).rotateY(-Math.PI / 2);
  const cabin = shapeOf([
    [0.98, 1.05],
    [0.18, 1.55],
    [-0.95, 1.57],
    [-1.66, 1.05],
  ]);
  const glassG = new THREE.ExtrudeGeometry(cabin, opts(1.5, 0.06))
    .translate(0, 0, -0.75)
    .rotateY(-Math.PI / 2);
  const roofG = mergeBufferGeos([
    new THREE.BoxGeometry(1.56, 0.05, 1.05).translate(0, 1.6, -0.4),
    new THREE.BoxGeometry(1.64, 0.5, 0.1).translate(0, 1.32, -0.4), // the B pillar between the doors
  ]);
  const tyre = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 16).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 10).rotateZ(Math.PI / 2);
  const tyres = [],
    hubs = [];
  for (const [wx, wz] of [
    [0.86, 1.3],
    [-0.86, 1.3],
    [0.86, -1.3],
    [-0.86, -1.3],
  ]) {
    tyres.push(tyre.clone().translate(wx, 0.38, wz));
    hubs.push(hub.clone().translate(wx, 0.38, wz));
  }
  const head = [],
    tail = [];
  for (const sx of [-1, 1]) {
    // on the body's skin (the bevel pushes the outline 0.1 out past the profile)
    head.push(new THREE.BoxGeometry(0.42, 0.13, 0.06).translate(sx * 0.6, 0.82, 2.25));
    tail.push(new THREE.BoxGeometry(0.4, 0.12, 0.06).translate(sx * 0.62, 0.86, -2.27));
  }
  CAR_G = {
    body: bodyG,
    glass: glassG,
    roof: roofG,
    // the grille between the headlights and the dark sills under the doors share the tyres' black
    tyres: mergeBufferGeos([
      ...tyres,
      new THREE.BoxGeometry(0.66, 0.15, 0.05).translate(0, 0.74, 2.25),
      new THREE.BoxGeometry(1.92, 0.1, 1.5).translate(0, 0.3, 0),
    ]),
    hubs: mergeBufferGeos(hubs),
    head: mergeBufferGeos(head),
    tail: mergeBufferGeos(tail),
  };
  return CAR_G;
}
// a small merge of plain geometries (position, normal, uv) into one
function mergeBufferGeos(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = geos[0].attributes[name].itemSize;
    const arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[name].count * size, 0));
    let o = 0;
    for (const g of geos) {
      arr.set(g.attributes[name].array, o);
      o += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
const carHeadMat = glow('#fff4d6', 0.9),
  carTailMat = glow('#ff2a1a', 1.1);
function car(x, z, rot, color) {
  const c = group(scene, x, 0, z);
  c.rotation.y = rot;
  const G = carGeos();
  const paint = pbr(color, { rough: 0.25, metal: 0.5 });
  for (const [g, m] of [
    [G.body, paint],
    [G.roof, paint],
    [G.glass, pbr('#16202b', { rough: 0.06, metal: 0.7 })],
    [G.tyres, pbr('#1b1b1e', { rough: 0.85 })],
    [G.hubs, pbr('#c9ccd2', { rough: 0.3, metal: 0.9 })],
    [G.head, carHeadMat],
    [G.tail, carTailMat],
  ])
    part(g, m, 1, 1, 1, 0, 0, 0, c);
  const horiz = Math.abs(Math.sin(rot)) > 0.5;
  addBox(x, z, horiz ? 4.4 : 2.2, horiz ? 2.2 : 4.4);
}
for (const [x, z] of [
  [-16, -16],
  [16, -16],
  [-16, 16],
  [16, 16],
  [-30, 0],
  [30, 0],
  [0, -30],
  [0, 30],
])
  tree(x, z);
for (const [x, z] of [
  [-9, -9],
  [9, -9],
  [-9, 9],
  [9, 9],
  [-34, -34],
  [34, -34],
  [-34, 34],
  [34, 34],
])
  lamp(x, z);
car(-26, -24, 0, '#ff5d73');
car(25, 26, Math.PI / 2, '#4aa8ff');
car(27, -19, 0.1, '#ffcf3a');
{
  // a park bench, as in a real square (it was two boards on two blocks): wooden slats with gaps between
  // them on the seat and on a backrest that leans back, on cast-iron ends: a front leg, a rear leg that
  // carries on up as the back post, a seat rail and a curved-off armrest, plus a middle support. Shapes are
  // built once and shared by every bench, and they batch with the rest of the plaza
  const wood = [],
    iron = [];
  for (const z of [-0.27, -0.09, 0.09, 0.27])
    wood.push(new THREE.BoxGeometry(3, 0.05, 0.15).translate(0, 0.6, z));
  for (const y of [0.84, 1.0, 1.16])
    wood.push(
      new THREE.BoxGeometry(3, 0.12, 0.04)
        .rotateX(-0.2) // leaning back
        .translate(0, y, -0.36 - (y - 0.6) * 0.2),
    );
  for (const x of [-1.3, 0, 1.3]) {
    iron.push(new THREE.BoxGeometry(0.07, 0.06, 0.74).translate(x, 0.55, 0)); // seat rail
    iron.push(new THREE.BoxGeometry(0.07, 1.32, 0.07).rotateX(-0.2).translate(x, 0.64, -0.39)); // rear leg into the back post
    if (!x) continue;
    iron.push(new THREE.BoxGeometry(0.07, 0.55, 0.07).translate(x, 0.27, 0.3)); // front leg
    iron.push(new THREE.BoxGeometry(0.08, 0.3, 0.06).translate(x, 0.75, 0.3)); // arm post
    iron.push(new THREE.BoxGeometry(0.09, 0.05, 0.66).translate(x, 0.9, 0.02)); // armrest
    iron.push(new THREE.BoxGeometry(0.2, 0.03, 0.12).translate(x, 0.015, 0.3)); // feet
    iron.push(new THREE.BoxGeometry(0.2, 0.03, 0.12).translate(x, 0.015, -0.26));
  }
  const woodG = mergeBufferGeos(wood),
    ironG = mergeBufferGeos(iron);
  const bench = pbr('#9a6a42', { rough: 0.8 }),
    castIron = pbr('#2e2a33', { rough: 0.45, metal: 0.7 });
  for (const [x, z, r] of [
    [-6, -20, 0],
    [6, 20, 0],
    [-20, 6, Math.PI / 2],
    [20, -6, Math.PI / 2],
  ]) {
    const b = group(scene, x, 0, z);
    b.rotation.y = r;
    part(woodG, bench, 1, 1, 1, 0, 0, 0, b);
    part(ironG, castIron, 1, 1, 1, 0, 0, 0, b);
  }
}

/* ---------- smashable crates ---------- */
// a wooden shipping crate as real ones are nailed up (it was a plain box with four bars on two faces): each
// side boarded with planks, the gaps between them dark and the grain running along them, a batten along every
// one of its twelve edges and a diagonal brace across each side, and a stencilled mark. Shapes and materials
// are built once and shared by every crate
const crateMat = new THREE.MeshStandardMaterial({
  map: canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#3a2412';
    g.fillRect(0, 0, w, h);
    const n = 5,
      ph = h / n,
      tones = ['#c48a4a', '#b97f42', '#cf9655', '#bd8648', '#c99050'];
    for (let i = 0; i < n; i++) {
      g.fillStyle = tones[i];
      g.fillRect(0, i * ph + 1.5, w, ph - 3);
      // grain along the board, and a knot now and then
      for (let k = 0; k < 9; k++) {
        g.globalAlpha = 0.18 + Math.random() * 0.2;
        g.fillStyle = Math.random() < 0.5 ? '#8a5a2a' : '#e0aa6a';
        g.fillRect(0, i * ph + 3 + Math.random() * (ph - 6), w, 1);
      }
      g.globalAlpha = 0.5;
      g.fillStyle = '#6a4020';
      g.beginPath();
      g.ellipse(Math.random() * w, i * ph + ph / 2, 3, 1.6, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      // nail heads near both ends of every board
      g.fillStyle = '#3b3b40';
      for (const x of [9, w - 9]) g.fillRect(x, i * ph + ph / 2 - 1, 2, 2);
    }
    // a stencilled "this way up" mark
    g.globalAlpha = 0.55;
    g.fillStyle = '#2a1a0e';
    for (const x of [w * 0.38, w * 0.56]) {
      g.fillRect(x - 1.5, h * 0.42, 3, h * 0.2);
      g.beginPath();
      g.moveTo(x - 6, h * 0.44);
      g.lineTo(x, h * 0.34);
      g.lineTo(x + 6, h * 0.44);
      g.fill();
    }
    g.globalAlpha = 1;
    gfxNoise(g, w, h, 500, 0.12);
  }),
  roughness: 0.85,
});
const crateEdge = pbr('#7a4a22', { rough: 0.9 });
let CRATE_FRAME = null;
function crateFrame() {
  if (CRATE_FRAME) return CRATE_FRAME;
  const S = 1.2,
    e = S / 2 - 0.05,
    b = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const parts = [];
  for (const u of [-e, e])
    for (const v of [-e, e]) {
      parts.push(
        b(S + 0.04, 0.14, 0.14, 0, u, v),
        b(0.14, S + 0.04, 0.14, u, 0, v),
        b(0.14, 0.14, S + 0.04, u, v, 0),
      );
    }
  // a diagonal brace across each of the four sides
  const L = Math.hypot(S - 0.2, S - 0.2);
  for (const [ry, sgn] of [
    [0, 1],
    [Math.PI / 2, -1],
    [Math.PI, 1],
    [-Math.PI / 2, -1],
  ])
    parts.push(
      new THREE.BoxGeometry(L, 0.12, 0.05)
        .rotateZ((sgn * Math.PI) / 4)
        .translate(0, 0, S / 2 + 0.02)
        .rotateY(ry),
    );
  CRATE_FRAME = mergeBufferGeos(parts);
  return CRATE_FRAME;
}
function addCrate(x, z, y = 0) {
  const c = group(scene, x, y + 0.6, z);
  part(BOX, crateMat, 1.2, 1.2, 1.2, 0, 0, 0, c);
  part(crateFrame(), crateEdge, 1, 1, 1, 0, 0, 0, c);
  c.rotation.y = rand(0, 1);
  gfxBatchRig({ root: c });
  const cr = { mesh: c, x, z, r: 0.85, hp: 1, alive: true };
  crates.push(cr);
  return cr;
}
/** Take an object out of the scene and free the geometry made just for it (shared shapes stay). */
function freeRig(root) {
  if (!root) return;
  if (root.parent) root.parent.remove(root);
  root.traverse((o) => {
    if (o.isMesh && o.geometry.userData.own) o.geometry.dispose();
  });
}
function removeCrateMesh(c) {
  freeRig(c.mesh);
}
function resetCrates() {
  for (const c of crates) if (c.alive) removeCrateMesh(c); // broken ones were freed when they broke
  crates.length = 0;
  for (const [x, z] of [
    [-22, -8],
    [-21, -9.4],
    [22, 10],
    [12, -27],
    [-12, 27],
    [33, 14],
    [-33, -14],
  ])
    addCrate(x, z);
}

/* ---------- collision ---------- */
// Push a circle (pos, radius r) out of the walls, props and crates.
function collideWorld(p, r, big) {
  const lim = ARENA - r;
  p.x = clamp(p.x, -lim, lim);
  p.z = clamp(p.z, -lim, lim);
  if (big) return; // the boss walks through small things
  for (const c of colliders) {
    if (c.c) {
      const dx = p.x - c.x,
        dz = p.z - c.z,
        d = Math.hypot(dx, dz),
        m = c.r + r;
      if (d < m && d > 1e-5) {
        p.x = c.x + (dx / d) * m;
        p.z = c.z + (dz / d) * m;
      }
    } else {
      const cx = clamp(p.x, c.x0, c.x1),
        cz = clamp(p.z, c.z0, c.z1),
        dx = p.x - cx,
        dz = p.z - cz,
        d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) {
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          const l = p.x - c.x0,
            rr = c.x1 - p.x,
            f = p.z - c.z0,
            b = c.z1 - p.z,
            m = Math.min(l, rr, f, b);
          if (m === l) p.x = c.x0 - r;
          else if (m === rr) p.x = c.x1 + r;
          else if (m === f) p.z = c.z0 - r;
          else p.z = c.z1 + r;
        }
      }
    }
  }
  for (const c of crates) {
    if (!c.alive) continue;
    const dx = p.x - c.x,
      dz = p.z - c.z,
      d = Math.hypot(dx, dz),
      m = c.r + r;
    if (d < m && d > 1e-5) {
      p.x = c.x + (dx / d) * m;
      p.z = c.z + (dz / d) * m;
    }
  }
}
// A free spot for a robot to walk in from, near the edge of the plaza.
function spawnSpot(awayFrom) {
  for (let i = 0; i < 30; i++) {
    const side = Math.floor(Math.random() * 4),
      t = rand(-ARENA + 4, ARENA - 4),
      e = ARENA - 2;
    const p = new V3(side === 0 ? e : side === 1 ? -e : t, 0, side === 2 ? e : side === 3 ? -e : t);
    const q = p.clone();
    collideWorld(q, 0.8);
    if (q.distanceTo(p) < 0.01 && (!awayFrom || hdist(p, awayFrom) > 14)) return p;
  }
  return new V3(ARENA - 3, 0, 0);
}

/* ---------- batching: merge the static city into a few big meshes ----------
   The plaza is built from hundreds of small parts. Drawing each one separately costs a draw call
   (twice, with shadows), so every static mesh that shares a material is baked into one mesh. */
// Bake a list of meshes (same material) into one mesh. local = use each mesh's own matrix (siblings
// under one joint) instead of its world matrix.
function gfxMerge(list, local) {
  let n = 0;
  const parts = list.map((o) => {
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(
      local ? o.matrix : o.matrixWorld,
    );
    n += g.attributes.position.count;
    return g;
  });
  const pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    uv = new Float32Array(n * 2);
  // vertex colours come along when any part has them (white where a part has none), so shaded shapes such
  // as the leaf clumps keep their shading once baked
  const col = parts.some((g) => g.attributes.color) ? new Float32Array(n * 3).fill(1) : null;
  let k = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, k * 3);
    nor.set(g.attributes.normal.array, k * 3);
    uv.set(g.attributes.uv.array, k * 2);
    if (col && g.attributes.color) col.set(g.attributes.color.array, k * 3);
    k += g.attributes.position.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.userData.own = true; // made for this one object: freeRig() frees it with the object
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, list[0].material);
  m.castShadow = list[0].castShadow;
  m.receiveShadow = list[0].receiveShadow;
  return m;
}
const gfxMergeable = (o) =>
  o.isMesh &&
  !o.isInstancedMesh &&
  !o.userData.dynamic &&
  !o.children.length &&
  o.material.isMeshStandardMaterial &&
  o.geometry.attributes.normal &&
  o.geometry.attributes.uv;
const gfxKey = (o) => o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
function gfxBatchStatic() {
  scene.updateMatrixWorld(true);
  const groups = new Map();
  scene.traverse((o) => {
    if (!gfxMergeable(o)) return;
    const key = gfxKey(o);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const m = gfxMerge(list, false);
    m.matrixAutoUpdate = false;
    scene.add(m);
    for (const o of list) o.parent.remove(o);
  }
}
// The same for a character: parts that share a material and hang from the same joint become one mesh,
// so the rig still bends at every joint. Meshes the game code holds on to are left alone.
function gfxBatchRig(r) {
  for (const k in r) {
    const v = r[k];
    if (v && v.isMesh) v.userData.dynamic = true;
    if (Array.isArray(v)) for (const x of v) if (x && x.isMesh) x.userData.dynamic = true;
  }
  const parents = [];
  r.root.traverse((o) => {
    if (!o.isMesh) parents.push(o);
  });
  for (const p of parents) {
    const groups = new Map();
    for (const o of p.children) {
      if (!gfxMergeable(o)) continue;
      o.updateMatrix();
      const key = gfxKey(o);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      p.add(gfxMerge(list, true));
      for (const o of list) p.remove(o);
    }
  }
  return r;
}
gfxBatchStatic();
