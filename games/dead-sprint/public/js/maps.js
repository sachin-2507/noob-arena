// Handcrafted 160m × 160m 3D Open-World Zombie Escape districts for Dead Sprint:
//   1. Quarantine City   (neon skyscrapers, crosswalks, flashing police cruisers, skyline, glowing chevron ramps)
//   2. Harbor Lockdown   (ribbed shipping containers, open North waterfront ocean, moored cargo ship, rotating lighthouse)
//   3. Pinewood Outbreak (mountain peak horizon, muddy dirt trails, 3-tier pine trees, log cabins, military trucks, campfires)
// Plus shootable explosive red fuel barrels, solidMeshes for bullet wall occlusion, and wide trap-free ramps!
import { MAPS_META, ROAD_X, ROAD_Z, mulberry } from './logic.js';
import { createRescueChopper } from './models.js';
import { bake } from './bake.js';

function makeTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  return t;
}

function groundTex(bg, line, rx = 24, ry = 24) {
  return makeTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = line;
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      for (let i = 0; i < 48; i++) ctx.fillRect((i * 73) % w, (i * 41) % h, 5, 5);
    },
    rx,
    ry,
  );
}

function cityRoadTex(vertical = true) {
  return makeTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#151a25';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let i = 0; i < 30; i++) ctx.fillRect((i * 29) % w, (i * 53) % h, 3, 3);
      ctx.fillStyle = '#facc15';
      if (vertical) {
        ctx.fillRect(w / 2 - 3, 10, 6, 44);
        ctx.fillRect(w / 2 - 3, 72, 6, 44);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(4, 0, 4, h);
        ctx.fillRect(w - 8, 0, 4, h);
      } else {
        ctx.fillRect(10, h / 2 - 3, 44, 6);
        ctx.fillRect(72, h / 2 - 3, 44, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(0, 4, w, 4);
        ctx.fillRect(0, h - 8, w, 4);
      }
    },
    vertical ? 1 : 12,
    vertical ? 12 : 1,
  );
}

function dockLaneTex(vertical = true) {
  return makeTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#252c38';
      ctx.fillRect(0, 0, w, h);
      // Heavy concrete slab joints
      ctx.strokeStyle = 'rgba(15,23,42,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      // Industrial amber border dashes
      ctx.fillStyle = 'rgba(245,158,11,0.55)';
      if (vertical) {
        ctx.fillRect(5, 8, 5, 42);
        ctx.fillRect(5, 72, 5, 42);
        ctx.fillRect(w - 10, 8, 5, 42);
        ctx.fillRect(w - 10, 72, 5, 42);
      } else {
        ctx.fillRect(8, 5, 42, 5);
        ctx.fillRect(72, 5, 42, 5);
        ctx.fillRect(8, h - 10, 42, 5);
        ctx.fillRect(72, h - 10, 42, 5);
      }
    },
    vertical ? 1 : 12,
    vertical ? 12 : 1,
  );
}

function dirtTrailTex(vertical = true) {
  return makeTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#3d3022';
      ctx.fillRect(0, 0, w, h);
      // Tire ruts & mossy grass shoulders (zero highway stripes!)
      ctx.fillStyle = '#2e2419';
      if (vertical) {
        ctx.fillRect(28, 0, 18, h);
        ctx.fillRect(82, 0, 18, h);
        ctx.fillStyle = '#1e3a28';
        ctx.fillRect(0, 0, 10, h);
        ctx.fillRect(w - 10, 0, 10, h);
      } else {
        ctx.fillRect(0, 28, w, 18);
        ctx.fillRect(0, 82, w, 18);
        ctx.fillStyle = '#1e3a28';
        ctx.fillRect(0, 0, w, 10);
        ctx.fillRect(0, h - 10, w, 10);
      }
      ctx.fillStyle = 'rgba(255,235,205,0.06)';
      for (let i = 0; i < 42; i++) ctx.fillRect((i * 37) % w, (i * 61) % h, 5, 4);
    },
    vertical ? 1 : 12,
    vertical ? 12 : 1,
  );
}

function corrugatedContainerTex(base, code = 'PORT-42') {
  return makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    // Vertical corrugated steel ribs
    for (let x = 0; x < w; x += 14) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, 0, 5, h);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(x + 5, 0, 3, h);
    }
    // Frame border & weathered stenciled ID
    ctx.strokeStyle = 'rgba(15,23,42,0.75)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '900 24px "Exo 2", sans-serif';
    ctx.fillText(code, 22, 42);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(w - 58, h - 28, 36, 10);
  });
}

function logCabinTex() {
  return makeTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#5a3d2b';
    ctx.fillRect(0, 0, w, h);
    // Horizontal timber logs
    for (let y = 0; y < h; y += 18) {
      ctx.fillStyle = y % 36 === 0 ? '#694732' : '#533726';
      ctx.fillRect(0, y, w, 15);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, y + 15, w, 3);
    }
    // Warm glowing cabin windows with timber frames
    for (const wx of [40, 156]) {
      ctx.fillStyle = '#291b12';
      ctx.fillRect(wx - 4, 34, 60, 54);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(wx, 38, 52, 46);
      ctx.fillStyle = '#291b12';
      ctx.fillRect(wx + 24, 38, 4, 46);
      ctx.fillRect(wx, 59, 52, 4);
    }
  });
}

function rampTex(mapId, accent) {
  return makeTex(128, 256, (ctx, w, h) => {
    if (mapId === 'forest') {
      // Rugged timber plank boardwalk ramp
      ctx.fillStyle = '#5c4033';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 22) {
        ctx.fillStyle = y % 44 === 0 ? '#6e4c3a' : '#52382a';
        ctx.fillRect(6, y, w - 12, 18);
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(6, y + 18, w - 12, 4);
      }
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 6;
      for (let y = 46; y < h; y += 72) {
        ctx.beginPath();
        ctx.moveTo(28, y + 20);
        ctx.lineTo(w / 2, y);
        ctx.lineTo(w - 28, y + 20);
        ctx.stroke();
      }
      return;
    }
    ctx.fillStyle = mapId === 'docks' ? '#293241' : '#334155';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 10;
    for (let y = 42; y < h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(22, y + 26);
      ctx.lineTo(w / 2, y);
      ctx.lineTo(w - 22, y + 26);
      ctx.stroke();
    }
  });
}

function windowFacadeTex(base, winA, winB, rx = 2, ry = 2) {
  return makeTex(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let r = 0; r < 4; r++) ctx.fillRect(0, r * 32, w, 4);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const lit = (row * 7 + col * 3) % 5 !== 0;
          ctx.fillStyle = lit ? ((row + col) % 3 === 0 ? winB : winA) : '#090f1d';
          ctx.fillRect(10 + col * 30, 12 + row * 30, 18, 16);
          if (lit) {
            ctx.fillStyle = 'rgba(255,255,255,0.28)';
            ctx.fillRect(12 + col * 30, 14 + row * 30, 14, 4);
          }
        }
      }
    },
    rx,
    ry,
  );
}

function helipadTex() {
  return makeTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(74,222,128,0.45)';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(82, 58, 22, 140);
    ctx.fillRect(152, 58, 22, 140);
    ctx.fillRect(82, 117, 92, 22);
  });
}

function neonSignTex(text, fg = '#22d3ee', bg = '#08121f') {
  return makeTex(256, 72, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = fg;
    ctx.font = '900 38px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

function pickupIconTex(symbol, fg) {
  return makeTex(64, 64, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(9,13,22,0.85)';
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = fg;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = '900 34px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, 32, 34);
  });
}

export function buildOpenWorldMap(scene, mapId = 'city') {
  const meta = MAPS_META.find((m) => m.id === mapId) || MAPS_META[0];
  const group = new THREE.Group();
  const colliders = [];
  const solidMeshes = [];
  const ramps = [];
  const beacons = [];
  const pickups = [];
  const barrels = [];
  const minimapRoads = [];
  const minimapBuildings = [];
  const fireOrbs = [];
  const sirenLights = [];
  const disposables = [];
  const rnd = mulberry(mapId === 'city' ? 101 : mapId === 'docks' ? 202 : 303);

  const track = (x) => {
    disposables.push(x);
    return x;
  };
  const mat = (opts) => track(new THREE.MeshStandardMaterial(opts));
  const bmat = (opts) => track(new THREE.MeshBasicMaterial(opts));
  const geo = (g) => track(g);

  const theme =
    mapId === 'docks'
      ? {
          bg: '#091526',
          fog: '#0d1d34',
          ground: '#242b38',
          groundLine: '#1b202b',
          accent: '#f59e0b',
          amb: 0.78,
          skyStar: '#fde68a',
          wall: '#334155',
          particle: '#7dd3fc',
        }
      : mapId === 'forest'
        ? {
            bg: '#071410',
            fog: '#0b1e18',
            ground: '#193222',
            groundLine: '#13261a',
            accent: '#4ade80',
            amb: 0.8,
            skyStar: '#dcfce7',
            wall: '#2c3c31',
            particle: '#86efac',
          }
        : {
            bg: '#080e1d',
            fog: '#0d162c',
            ground: '#1f2738',
            groundLine: '#151b29',
            accent: '#22d3ee',
            amb: 0.76,
            skyStar: '#e0f2fe',
            wall: '#2e384b',
            particle: '#fb923c',
          };

  scene.background = new THREE.Color(theme.bg);
  scene.fog = new THREE.Fog(theme.fog, 48, 168);

  // Lighting
  const amb = new THREE.AmbientLight('#dbeafe', theme.amb);
  const hemi = new THREE.HemisphereLight('#c7d2fe', '#0f172a', 0.62);
  const moonLight = track(new THREE.DirectionalLight('#e2e8f0', 0.86)); // (frees its shadow map)
  moonLight.position.set(55, 85, -45);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.near = 10;
  moonLight.shadow.camera.far = 220;
  const sd = 85;
  moonLight.shadow.camera.left = -sd;
  moonLight.shadow.camera.right = sd;
  moonLight.shadow.camera.top = sd;
  moonLight.shadow.camera.bottom = -sd;
  moonLight.shadow.bias = -0.0012;
  group.add(amb, hemi, moonLight);

  // Moon + halo & starfield
  const moon = new THREE.Mesh(
    geo(new THREE.SphereGeometry(7.5, 20, 16)),
    bmat({ color: '#f8fafc', fog: false }),
  );
  moon.position.set(95, 78, -110);
  const moonHalo = new THREE.Mesh(
    geo(new THREE.SphereGeometry(12.5, 16, 12)),
    bmat({ color: '#93c5fd', transparent: true, opacity: 0.14, fog: false }),
  );
  moonHalo.position.copy(moon.position);
  group.add(moon, moonHalo);

  const starPos = [];
  for (let i = 0; i < 240; i++) {
    const a = rnd() * Math.PI * 2;
    const rad = 115 + rnd() * 70;
    starPos.push(Math.cos(a) * rad, 34 + rnd() * 68, Math.sin(a) * rad);
  }
  const starGeo = geo(new THREE.BufferGeometry());
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  group.add(
    new THREE.Points(
      starGeo,
      track(new THREE.PointsMaterial({ color: theme.skyStar, size: 1.4, fog: false })),
    ),
  );

  // Drifting atmospheric particles
  const atmosCount = 160;
  const atmosArr = new Float32Array(atmosCount * 3);
  for (let i = 0; i < atmosCount; i++) {
    atmosArr[i * 3] = (rnd() - 0.5) * 150;
    atmosArr[i * 3 + 1] = 0.8 + rnd() * 14;
    atmosArr[i * 3 + 2] = (rnd() - 0.5) * 150;
  }
  const atmosGeo = geo(new THREE.BufferGeometry());
  atmosGeo.setAttribute('position', new THREE.BufferAttribute(atmosArr, 3));
  const atmosPoints = new THREE.Points(
    atmosGeo,
    track(
      new THREE.PointsMaterial({
        color: theme.particle,
        size: 0.36,
        transparent: true,
        opacity: 0.62,
      }),
    ),
  );
  group.add(atmosPoints);

  // Distinct Horizon per Map!
  let lighthouseBeam = null;
  let waterMesh = null;
  if (mapId === 'forest') {
    // Jagged dark mountain peaks & evergreen ridge silhouettes around the entire forest!
    const mtnMat = mat({ color: '#0d2219', roughness: 0.96 });
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2;
      const dist = 112 + rnd() * 24;
      const rad = 20 + rnd() * 22;
      const h = 28 + rnd() * 34;
      const peak = new THREE.Mesh(geo(new THREE.ConeGeometry(rad, h, 5)), mtnMat);
      peak.position.set(Math.cos(ang) * dist, h / 2 - 2, Math.sin(ang) * dist);
      peak.rotation.y = rnd() * Math.PI;
      group.add(peak);
    }
  } else if (mapId === 'docks') {
    // Open Moonlit Harbor Ocean along the North waterfront + Moored Cargo Ship + Rotating Lighthouse!
    const waterMat = mat({
      color: '#0c4a6e',
      emissive: '#072a42',
      emissiveIntensity: 0.62,
      roughness: 0.16,
      metalness: 0.72,
    });
    waterMesh = new THREE.Mesh(geo(new THREE.PlaneGeometry(340, 140).rotateX(-Math.PI / 2)), waterMat);
    waterMesh.position.set(0, -0.22, -144);
    group.add(waterMesh);

    // Low concrete pier curb + amber mooring bollards along z = -74 so ocean stays visible across the dock
    const seawallMat = mat({ color: '#475569', roughness: 0.8 });
    const bollardMat = mat({ color: '#f59e0b', roughness: 0.45, metalness: 0.55 });
    const edge = new THREE.Mesh(geo(new THREE.BoxGeometry(164, 0.55, 2.0)), seawallMat);
    edge.position.set(0, -0.1, -74.6);
    group.add(edge);
    for (let bx = -72; bx <= 72; bx += 16) {
      const bol = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.32, 0.38, 0.95, 8)), bollardMat);
      bol.position.set(bx, 0.48, -74.4);
      group.add(bol);
    }

    // Moored Freighter Cargo Ship right off the North pier!
    const shipG = new THREE.Group();
    shipG.position.set(22, 0, -96);
    const hull = new THREE.Mesh(
      geo(new THREE.BoxGeometry(58, 7.5, 16)),
      mat({ color: '#7f1d1d', roughness: 0.65, metalness: 0.35 }),
    );
    hull.position.y = 3.2;
    const deck = new THREE.Mesh(
      geo(new THREE.BoxGeometry(56, 1.2, 15.2)),
      mat({ color: '#1e293b', roughness: 0.75 }),
    );
    deck.position.y = 7.4;
    const bridge = new THREE.Mesh(
      geo(new THREE.BoxGeometry(10, 11, 13)),
      mat({ map: track(windowFacadeTex('#cbd5e1', '#fde68a', '#38bdf8', 2, 2)), roughness: 0.5 }),
    );
    bridge.position.set(19, 13, 0);
    const stack = new THREE.Mesh(
      geo(new THREE.CylinderGeometry(1.6, 2.1, 6.5, 10)),
      mat({ color: '#f59e0b', roughness: 0.5 }),
    );
    stack.position.set(22, 20, 0);
    const shipMastLight = new THREE.Mesh(
      geo(new THREE.SphereGeometry(0.6, 8, 8)),
      bmat({ color: '#ff2e55' }),
    );
    shipMastLight.position.set(19, 21.5, 0);
    shipG.add(hull, deck, bridge, stack, shipMastLight);
    // Containers stacked on ship deck
    const scCols = ['#b91c1c', '#1d4ed8', '#0f766e', '#d97706'];
    for (let i = 0; i < 4; i++) {
      const sc = new THREE.Mesh(
        geo(new THREE.BoxGeometry(9.5, 3.6, 5.2)),
        mat({ map: track(corrugatedContainerTex(scCols[i], `SHIP-${i + 1}`)), roughness: 0.55 }),
      );
      sc.position.set(-18 + i * 10.5, 9.8, 0);
      shipG.add(sc);
    }
    group.add(shipG);

    // Harbor Lighthouse with rotating spotlight cone on NW jetty!
    const lhG = new THREE.Group();
    lhG.position.set(-68, 0, -86);
    const lhTower = new THREE.Mesh(
      geo(new THREE.CylinderGeometry(1.8, 3.2, 24, 12)),
      mat({ color: '#e2e8f0', roughness: 0.6 }),
    );
    lhTower.position.y = 12;
    const lhBand = new THREE.Mesh(
      geo(new THREE.CylinderGeometry(2.3, 2.7, 6, 12)),
      mat({ color: '#dc2626', roughness: 0.55 }),
    );
    lhBand.position.y = 15;
    const lhLamp = new THREE.Mesh(geo(new THREE.SphereGeometry(1.6, 12, 10)), bmat({ color: '#fef08a' }));
    lhLamp.position.y = 25;
    lighthouseBeam = new THREE.Group();
    lighthouseBeam.position.y = 25;
    const beamCone = new THREE.Mesh(
      geo(new THREE.ConeGeometry(8, 56, 16, 1, true).rotateZ(-Math.PI / 2)),
      bmat({
        color: '#fef08a',
        transparent: true,
        opacity: 0.13,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beamCone.position.x = 28;
    lighthouseBeam.add(beamCone);
    lhG.add(lhTower, lhBand, lhLamp, lighthouseBeam);
    group.add(lhG);
  } else {
    // Quarantine City skyline silhouette ring
    const skyMat = mat({ color: '#0b1220', roughness: 0.95 });
    for (let i = 0; i < 30; i++) {
      const ang = (i / 30) * Math.PI * 2;
      const dist = 104 + rnd() * 24;
      const bw = 12 + rnd() * 16;
      const bh = 18 + rnd() * 38;
      const b = new THREE.Mesh(geo(new THREE.BoxGeometry(bw, bh, 12 + rnd() * 10)), skyMat);
      b.position.set(Math.cos(ang) * dist, bh / 2 - 1, Math.sin(ang) * dist);
      b.rotation.y = ang;
      group.add(b);
    }
  }

  // Main ground (clipped cleanly at North seawall on docks so ocean is fully open!)
  const gMat = mat({ map: track(groundTex(theme.ground, theme.groundLine, 24, 24)), roughness: 0.88 });
  const groundW = 240;
  const groundD = mapId === 'docks' ? 160 : 240;
  const ground = new THREE.Mesh(geo(new THREE.PlaneGeometry(groundW, groundD).rotateX(-Math.PI / 2)), gMat);
  ground.position.z = mapId === 'docks' ? 6 : 0;
  ground.receiveShadow = true;
  group.add(ground);

  // Distinct Road Networks per Map!
  const roadVMat = mat({
    map: track(
      mapId === 'forest' ? dirtTrailTex(true) : mapId === 'docks' ? dockLaneTex(true) : cityRoadTex(true),
    ),
    roughness: mapId === 'forest' ? 0.96 : 0.82,
  });
  const roadHMat = mat({
    map: track(
      mapId === 'forest' ? dirtTrailTex(false) : mapId === 'docks' ? dockLaneTex(false) : cityRoadTex(false),
    ),
    roughness: mapId === 'forest' ? 0.96 : 0.82,
  });
  const zebraMat = bmat({ color: '#cbd5e1', transparent: true, opacity: 0.55 });
  const roadW = 12;
  const nsLen = mapId === 'docks' ? 150 : 158;
  const nsMidZ = mapId === 'docks' ? 2 : 0;

  for (const rx of ROAD_X) {
    const rMesh = new THREE.Mesh(geo(new THREE.PlaneGeometry(roadW, nsLen).rotateX(-Math.PI / 2)), roadVMat);
    rMesh.position.set(rx, 0.03, nsMidZ);
    rMesh.receiveShadow = true;
    group.add(rMesh);
    minimapRoads.push({
      minX: rx - roadW / 2,
      maxX: rx + roadW / 2,
      minZ: mapId === 'docks' ? -73 : -79,
      maxZ: 79,
    });
  }
  for (const rz of ROAD_Z) {
    const rMesh = new THREE.Mesh(geo(new THREE.PlaneGeometry(158, roadW).rotateX(-Math.PI / 2)), roadHMat);
    rMesh.position.set(0, 0.04, rz);
    rMesh.receiveShadow = true;
    group.add(rMesh);
    minimapRoads.push({ minX: -79, maxX: 79, minZ: rz - roadW / 2, maxZ: rz + roadW / 2 });
  }
  if (mapId === 'city') {
    for (const rx of ROAD_X) {
      for (const rz of ROAD_Z) {
        for (let s = -4.2; s <= 4.2; s += 2.1) {
          const z1 = new THREE.Mesh(geo(new THREE.PlaneGeometry(0.85, 2.6).rotateX(-Math.PI / 2)), zebraMat);
          z1.position.set(rx + s, 0.055, rz + 7.4);
          const z2 = z1.clone();
          z2.position.set(rx + s, 0.055, rz - 7.4);
          group.add(z1, z2);
        }
      }
    }
  }

  const addSolid = (
    w,
    h,
    d,
    x,
    z,
    material,
    { y = 0, topY, mmColor, roof = false, collide = true, occlude = true } = {},
  ) => {
    const m = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), material);
    m.position.set(x, y + h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    if (occlude) solidMeshes.push(m);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        topY: typeof topY === 'number' ? topY : y + h,
        active: true,
      });
    }
    if (mmColor) {
      minimapBuildings.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        color: mmColor,
        roof,
      });
    }
    return m;
  };

  const rMat = mat({
    map: track(rampTex(mapId, theme.accent)),
    roughness: mapId === 'forest' ? 0.85 : 0.55,
    metalness: mapId === 'forest' ? 0.08 : 0.38,
  });
  const railMat = bmat({
    color: mapId === 'forest' ? '#fbbf24' : theme.accent,
    transparent: true,
    opacity: 0.85,
  });
  const rampSupportMat = mat({
    color: mapId === 'forest' ? '#3d281c' : '#1e293b',
    roughness: 0.8,
  });

  // Wide, trap-free solid-backed ramps!
  const addRamp = ({ x, z, width, length, topY, dir }) => {
    const isZ = dir === 'N' || dir === 'S';
    const sx = isZ ? width : length;
    const sz = isZ ? length : width;
    const slopeLen = Math.hypot(length, topY);
    const angle = Math.atan2(topY, length);

    const mesh = new THREE.Mesh(
      geo(new THREE.BoxGeometry(isZ ? width : slopeLen, 0.28, isZ ? slopeLen : width)),
      rMat,
    );
    mesh.position.set(x, topY / 2 - 0.08, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    if (dir === 'N') mesh.rotation.x = angle;
    else if (dir === 'S') mesh.rotation.x = -angle;
    else if (dir === 'E') mesh.rotation.z = angle;
    else mesh.rotation.z = -angle;
    group.add(mesh);

    // Solid support block under high half so visually & physically players can NEVER crawl underneath!
    const sup = new THREE.Mesh(
      geo(
        new THREE.BoxGeometry(
          isZ ? width - 0.1 : length * 0.45,
          topY * 0.65,
          isZ ? length * 0.45 : width - 0.1,
        ),
      ),
      rampSupportMat,
    );
    const ox = dir === 'E' ? length * 0.26 : dir === 'W' ? -length * 0.26 : 0;
    const oz = dir === 'S' ? length * 0.26 : dir === 'N' ? -length * 0.26 : 0;
    sup.position.set(x + ox, topY * 0.32, z + oz);
    group.add(sup);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        geo(new THREE.BoxGeometry(isZ ? 0.16 : slopeLen, 0.18, isZ ? slopeLen : 0.16)),
        railMat,
      );
      rail.position.set(
        x + (isZ ? side * (width / 2 - 0.1) : 0),
        topY / 2 + 0.16,
        z + (isZ ? 0 : side * (width / 2 - 0.1)),
      );
      rail.rotation.copy(mesh.rotation);
      group.add(rail);
    }

    ramps.push({
      minX: x - sx / 2,
      maxX: x + sx / 2,
      minZ: z - sz / 2,
      maxZ: z + sz / 2,
      axis: isZ ? 'z' : 'x',
      y0: dir === 'N' || dir === 'W' ? topY : 0,
      y1: dir === 'N' || dir === 'W' ? 0 : topY,
    });
  };

  // Perimeter quarantine walls (skip tall North wall on Docks so harbor ocean & ship are wide open!)
  const wallMat = mat({ color: theme.wall, roughness: 0.85, metalness: 0.15 });
  if (mapId !== 'docks') addSolid(162, 5.5, 2, 0, -81, wallMat, { collide: false });
  addSolid(162, 5.5, 2, 0, 81, wallMat, { collide: false });
  addSolid(2, 5.5, 162, -81, 0, wallMat, { collide: false });
  addSolid(2, 5.5, 162, 81, 0, wallMat, { collide: false });
  for (const cx of [-76, 76]) {
    for (const cz of [mapId === 'docks' ? -70 : -76, 76]) {
      addSolid(4.5, 11, 4.5, cx, cz, wallMat, { mmColor: '#475569' });
      const topBeacon = new THREE.Mesh(geo(new THREE.BoxGeometry(2.2, 0.6, 2.2)), bmat({ color: '#ff4f5e' }));
      topBeacon.position.set(cx, 11.4, cz);
      group.add(topBeacon);
    }
  }

  // Shared & themed architectural materials
  const cityMatA = mat({
    map: track(windowFacadeTex('#243044', '#fde68a', '#38bdf8', 2, 3)),
    roughness: 0.65,
  });
  const cityMatB = mat({
    map: track(windowFacadeTex('#1f2937', '#22d3ee', '#f472b6', 2, 2)),
    roughness: 0.65,
  });
  const lowRiseCityMat = mat({
    map: track(windowFacadeTex('#253145', '#38bdf8', '#fde68a', 2, 1)),
    roughness: 0.7,
  });
  const roofMat = mat({ color: '#334155', roughness: 0.78 });
  const ventMat = mat({ color: '#475569', roughness: 0.55, metalness: 0.5 });

  const cargoSpecs = [
    ['#b91c1c', 'CARGO-42'],
    ['#1d4ed8', 'EVAC-09'],
    ['#d97706', 'PORT-17'],
    ['#0f766e', 'BIO-07'],
  ];
  const cargoMats = cargoSpecs.map(([c, code]) =>
    mat({ map: track(corrugatedContainerTex(c, code)), roughness: 0.56, metalness: 0.34 }),
  );
  const cabinWallMat = mat({ map: track(logCabinTex()), roughness: 0.86 });
  const cabinRoofMat = mat({ color: '#3f2e21', roughness: 0.92 });
  const barkMat = mat({ color: '#4b3322', roughness: 0.95 });
  const pineDark = mat({ color: '#14532d', roughness: 0.88 });
  const pineMid = mat({ color: '#166534', roughness: 0.85 });
  const pineTop = mat({ color: '#15803d', roughness: 0.82 });
  const rockMat = mat({ color: '#475569', roughness: 0.92 });

  const rooftopSpecs = [];
  if (mapId === 'city') {
    const tall = [
      [-64, -24, 14, 18, 12],
      [-23, -24, 16, 22, 14],
      [23, -24, 16, 15, 14],
      [64, -24, 14, 20, 12],
      [-64, 26, 14, 14, 12],
      [64, 34, 14, 16, 12],
    ];
    tall.forEach(([x, z, w, h, d], i) => {
      addSolid(w, h, d, x, z, i % 2 === 0 ? cityMatA : cityMatB, { mmColor: '#334155' });
      const ac = new THREE.Mesh(geo(new THREE.BoxGeometry(3.2, 1.4, 2.4)), ventMat);
      ac.position.set(x - 2, h + 0.7, z);
      const spire = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.12, 0.25, 5.5, 6)), ventMat);
      spire.position.set(x + 3, h + 2.75, z);
      group.add(ac, spire);
    });

    const signs = [
      ['CLINIC', '#22d3ee', -23, 18, -16.8],
      ['FUEL', '#f59e0b', 23, 12, -16.8],
      ['EVAC', '#4ade80', 64, 16, -17.8],
      ['METRO', '#f472b6', -64, 14, -17.8],
    ];
    for (const [txt, col, x, y, z] of signs) {
      const s = new THREE.Mesh(
        geo(new THREE.PlaneGeometry(7.2, 2.0)),
        bmat({ map: track(neonSignTex(txt, col)), side: THREE.DoubleSide }),
      );
      s.position.set(x, y, z);
      group.add(s);
    }

    rooftopSpecs.push(
      { x: -23, z: 22, w: 14, d: 12, h: 3.6, rampDir: 'S' },
      { x: 23, z: 22, w: 14, d: 12, h: 3.6, rampDir: 'S' },
      { x: -22, z: -64, w: 12, d: 10, h: 3.6, rampDir: 'S' },
      { x: 22, z: -24, w: 10, d: 10, h: 3.6, rampDir: 'N' },
    );
  } else if (mapId === 'docks') {
    const stacks = [
      [-64, -22, 14, 7.2, 10],
      [-23, -24, 16, 6.8, 12],
      [23, -24, 14, 7.4, 10],
      [64, -20, 14, 8.0, 12],
      [-64, 34, 12, 6.4, 10],
      [64, 34, 14, 6.8, 10],
    ];
    stacks.forEach(([x, z, w, h, d], i) => {
      addSolid(w, h, d, x, z, cargoMats[i % cargoMats.length], {
        mmColor: cargoSpecs[i % cargoSpecs.length][0],
      });
    });

    // Detailed Steel Gantry Crane spanning harbor center + hanging cargo spreader + red beacons
    const craneMat = mat({ color: '#f59e0b', roughness: 0.42, metalness: 0.58 });
    const darkSteel = mat({ color: '#1e293b', roughness: 0.5, metalness: 0.65 });
    for (const sx of [-15, 15]) {
      addSolid(1.8, 18, 1.8, sx, -4, craneMat, { mmColor: '#f59e0b' });
      const brace = new THREE.Mesh(geo(new THREE.BoxGeometry(1.2, 10, 1.2)), darkSteel);
      brace.position.set(sx * 0.85, 13, -4);
      brace.rotation.z = sx > 0 ? 0.45 : -0.45;
      group.add(brace);
    }
    const girder = new THREE.Mesh(geo(new THREE.BoxGeometry(42, 2.0, 2.6)), craneMat);
    girder.position.set(0, 18, -4);
    const trolley = new THREE.Mesh(geo(new THREE.BoxGeometry(5.5, 1.2, 3.2)), darkSteel);
    trolley.position.set(4, 16.5, -4);
    const cableL = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 6)), darkSteel);
    cableL.position.set(2.2, 13.2, -4);
    const cableR = cableL.clone();
    cableR.position.x = 5.8;
    const hangingBox = new THREE.Mesh(geo(new THREE.BoxGeometry(6.5, 2.4, 2.8)), cargoMats[1]);
    hangingBox.position.set(4, 9.8, -4);
    const dockSign = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(8.5, 2.1)),
      bmat({ map: track(neonSignTex('PORT EVAC', '#f59e0b')), side: THREE.DoubleSide }),
    );
    dockSign.position.set(0, 19.8, -2.5);
    group.add(girder, trolley, cableL, cableR, hangingBox, dockSign);

    rooftopSpecs.push(
      { x: -23, z: 22, w: 14, d: 10, h: 3.2, rampDir: 'S' },
      { x: 23, z: 22, w: 14, d: 10, h: 3.2, rampDir: 'S' },
      { x: 18, z: -60, w: 14, d: 10, h: 3.2, rampDir: 'S' },
      { x: -22, z: -24, w: 10, d: 10, h: 3.2, rampDir: 'E' },
    );
  } else {
    // Pinewood Outbreak: layered 3-tier Evergreen Pine Trees, boulders, & Timber Watchtower!
    for (let i = 0; i < 66; i++) {
      const tx = (rnd() - 0.5) * 144;
      const tz = (rnd() - 0.5) * 144;
      if (ROAD_X.some((r) => Math.abs(tx - r) < 9.8) || ROAD_Z.some((r) => Math.abs(tz - r) < 9.8)) continue;
      if (Math.hypot(tx - meta.spawn.x, tz - meta.spawn.z) < 14) continue;
      if (Math.hypot(tx - meta.lz.x, tz - meta.lz.z) < 14) continue;
      if (meta.beacons.some((b) => Math.hypot(tx - b.x, tz - b.z) < 12)) continue;
      if (Math.abs(tx) < 33 && Math.abs(tz) < 36) continue; // keep cabin/ramp clearings crisp
      const sc = 0.85 + rnd() * 0.55;
      addSolid(0.8, 3.0, 0.8, tx, tz, barkMat, { topY: 3.0, occlude: false });
      const c1 = new THREE.Mesh(geo(new THREE.ConeGeometry(2.6 * sc, 3.8 * sc, 7)), pineDark);
      c1.position.set(tx, 3.2 + 1.5 * sc, tz);
      const c2 = new THREE.Mesh(geo(new THREE.ConeGeometry(2.0 * sc, 3.4 * sc, 7)), pineMid);
      c2.position.set(tx, 4.9 + 1.7 * sc, tz);
      const c3 = new THREE.Mesh(geo(new THREE.ConeGeometry(1.3 * sc, 2.8 * sc, 7)), pineTop);
      c3.position.set(tx, 6.5 + 1.8 * sc, tz);
      c1.castShadow = true;
      group.add(c1, c2, c3);
    }
    // Mossy forest boulders
    for (const [bx, bz] of [
      [-12, 30],
      [14, -14],
      [-34, -36],
      [34, 34],
      [-60, 12],
      [60, -24],
    ]) {
      const rock = new THREE.Mesh(geo(new THREE.DodecahedronGeometry(1.5, 0)), rockMat);
      rock.position.set(bx, 0.9, bz);
      rock.scale.set(1.3, 0.8, 1.1);
      group.add(rock);
      colliders.push({
        minX: bx - 1.5,
        maxX: bx + 1.5,
        minZ: bz - 1.4,
        maxZ: bz + 1.4,
        topY: 1.5,
        active: true,
      });
    }
    // Tall Ranger Fire Watchtower landmark overlooking the West woods
    const wtX = -62;
    const wtZ = -26;
    for (const dx of [-2.4, 2.4]) {
      for (const dz of [-2.4, 2.4]) {
        addSolid(0.55, 13, 0.55, wtX + dx, wtZ + dz, barkMat, { occlude: false });
      }
    }
    const wtCabin = new THREE.Mesh(geo(new THREE.BoxGeometry(6.6, 3.6, 6.6)), cabinWallMat);
    wtCabin.position.set(wtX, 14.8, wtZ);
    const wtRoof = new THREE.Mesh(
      geo(new THREE.ConeGeometry(5.6, 2.8, 4).rotateY(Math.PI / 4)),
      cabinRoofMat,
    );
    wtRoof.position.set(wtX, 18.0, wtZ);
    group.add(wtCabin, wtRoof);

    rooftopSpecs.push(
      { x: -23, z: 22, w: 12, d: 10, h: 3.2, rampDir: 'S' },
      { x: 23, z: 22, w: 12, d: 10, h: 3.2, rampDir: 'S' },
      { x: -24, z: -24, w: 12, d: 10, h: 3.2, rampDir: 'E' },
      { x: 24, z: -24, w: 12, d: 10, h: 3.2, rampDir: 'W' },
    );
  }

  // Place 4 ramp-accessible rooftops with wide 5.0m solid ramps!
  for (let i = 0; i < rooftopSpecs.length; i++) {
    const r = rooftopSpecs[i];
    const bodyMat =
      mapId === 'docks'
        ? cargoMats[i % cargoMats.length]
        : mapId === 'forest'
          ? [cabinWallMat, cabinWallMat, cabinRoofMat, cabinRoofMat, cabinWallMat, cabinWallMat]
          : [lowRiseCityMat, lowRiseCityMat, roofMat, roofMat, lowRiseCityMat, lowRiseCityMat];
    addSolid(r.w, r.h, r.d, r.x, r.z, bodyMat, { topY: r.h, mmColor: '#475569', roof: true });
    const trim = new THREE.Mesh(
      geo(new THREE.BoxGeometry(r.w + 0.24, 0.16, r.d + 0.24)),
      bmat({ color: mapId === 'forest' ? '#fbbf24' : theme.accent, transparent: true, opacity: 0.48 }),
    );
    trim.position.set(r.x, r.h + 0.02, r.z);
    const roofProp = new THREE.Mesh(
      geo(new THREE.BoxGeometry(mapId === 'forest' ? 1.2 : 1.8, mapId === 'forest' ? 1.5 : 0.85, 1.2)),
      mapId === 'forest' ? rockMat : ventMat,
    );
    roofProp.position.set(r.x - r.w / 2 + 1.5, r.h + (mapId === 'forest' ? 0.75 : 0.42), r.z - r.d / 2 + 1.4);
    group.add(trim, roofProp);

    const rampLen = 9.2;
    const rampW = 5.0; // Wide forgiving ramp entry!
    if (r.rampDir === 'S') {
      addRamp({ x: r.x, z: r.z + r.d / 2 + rampLen / 2, width: rampW, length: rampLen, topY: r.h, dir: 'N' });
    } else if (r.rampDir === 'N') {
      addRamp({ x: r.x, z: r.z - r.d / 2 - rampLen / 2, width: rampW, length: rampLen, topY: r.h, dir: 'S' });
    } else if (r.rampDir === 'E') {
      addRamp({ x: r.x + r.w / 2 + rampLen / 2, z: r.z, width: rampW, length: rampLen, topY: r.h, dir: 'W' });
    } else {
      addRamp({ x: r.x - r.w / 2 - rampLen / 2, z: r.z, width: rampW, length: rampLen, topY: r.h, dir: 'E' });
    }
  }

  // Themed Vehicles (kept clear of spawn sightline x=0, z=58 -> 20!)
  const carColors =
    mapId === 'forest'
      ? ['#365314', '#3f6212', '#4d5d3b', '#2f3e24']
      : mapId === 'docks'
        ? ['#d97706', '#334155', '#1d4ed8', '#475569']
        : ['#1e293b', '#7f1d1d', '#1e3a5f', '#713f12'];
  const wheelMat = mat({ color: '#090d16', roughness: 0.9 });
  const headLightMat = bmat({ color: '#fef08a' });
  const tailLightMat = bmat({ color: '#ff2e55' });
  const carSpots = [
    [-4.6, 28, 0.12, mapId === 'city'],
    [4.4, 15, -0.25, false],
    [-28, 3.2, Math.PI / 2, false],
    [26, -3.4, Math.PI / 2, mapId === 'city'],
    [-49, -16, 0.15, false],
    [49, -22, -0.2, mapId === 'city'],
    [16, -45, Math.PI / 2, false],
    [-18, -51, Math.PI / 2, false],
    [32, 49, Math.PI / 2, false],
    [-30, 43, Math.PI / 2, false],
  ];
  for (let i = 0; i < carSpots.length; i++) {
    const [cx, cz, ry, isPolice] = carSpots[i];
    const carG = new THREE.Group();
    carG.position.set(cx, 0, cz);
    carG.rotation.y = ry;
    const cm = mat({
      color: isPolice ? '#0f172a' : carColors[i % carColors.length],
      roughness: mapId === 'forest' ? 0.72 : 0.45,
      metalness: mapId === 'forest' ? 0.25 : 0.55,
    });
    const hull = new THREE.Mesh(geo(new THREE.BoxGeometry(2.2, 0.88, 4.5)), cm);
    hull.position.y = 0.68;
    hull.castShadow = true;
    const cab = new THREE.Mesh(
      geo(new THREE.BoxGeometry(1.9, mapId === 'city' ? 0.58 : 0.72, mapId === 'city' ? 2.2 : 2.6)),
      mapId === 'city' ? mat({ color: '#0b1220', roughness: 0.18, metalness: 0.78 }) : cm,
    );
    cab.position.set(0, 1.38, mapId === 'docks' ? 0.6 : -0.15);
    carG.add(hull, cab);

    for (const wx of [-1.08, 1.08]) {
      for (const wz of [-1.35, 1.35]) {
        const wh = new THREE.Mesh(
          geo(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10).rotateZ(Math.PI / 2)),
          wheelMat,
        );
        wh.position.set(wx, 0.36, wz);
        carG.add(wh);
      }
    }
    for (const lx of [-0.72, 0.72]) {
      const hl = new THREE.Mesh(geo(new THREE.BoxGeometry(0.36, 0.16, 0.08)), headLightMat);
      hl.position.set(lx, 0.72, 2.26);
      const tl = new THREE.Mesh(geo(new THREE.BoxGeometry(0.36, 0.14, 0.08)), tailLightMat);
      tl.position.set(lx, 0.72, -2.26);
      carG.add(hl, tl);
    }
    if (isPolice) {
      const sRed = new THREE.Mesh(geo(new THREE.BoxGeometry(0.55, 0.18, 0.24)), bmat({ color: '#ff2e55' }));
      sRed.position.set(-0.32, 1.74, -0.1);
      const sBlue = new THREE.Mesh(geo(new THREE.BoxGeometry(0.55, 0.18, 0.24)), bmat({ color: '#38bdf8' }));
      sBlue.position.set(0.32, 1.74, -0.1);
      carG.add(sRed, sBlue);
      sirenLights.push({ sRed, sBlue, phase: i * 1.3 });
    }
    group.add(carG);

    const halfX = Math.abs(Math.sin(ry)) > 0.5 ? 2.25 : 1.15;
    const halfZ = Math.abs(Math.sin(ry)) > 0.5 ? 1.15 : 2.25;
    colliders.push({
      minX: cx - halfX,
      maxX: cx + halfX,
      minZ: cz - halfZ,
      maxZ: cz + halfZ,
      topY: 1.4,
      active: true,
    });
  }

  // Streetlamps (City/Docks) OR Wooden Trail Lantern Posts (Forest) + Campfires/Braziers
  const lampPoleMat = mat({ color: mapId === 'forest' ? '#4b3322' : '#334155', roughness: 0.65 });
  const lampGlowMat = bmat({ color: mapId === 'forest' ? '#fbbf24' : '#fde68a' });
  const lampConeMat = bmat({
    color: mapId === 'forest' ? '#fbbf24' : '#fde68a',
    transparent: true,
    opacity: 0.075,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const rx of ROAD_X) {
    for (const rz of ROAD_Z) {
      const px = rx + 7.4;
      const pz = rz + 7.4;
      const h = mapId === 'forest' ? 4.4 : 6.2;
      const pole = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.12, 0.16, h, 6)), lampPoleMat);
      pole.position.set(px, h / 2, pz);
      const bulb = new THREE.Mesh(geo(new THREE.SphereGeometry(0.3, 8, 8)), lampGlowMat);
      bulb.position.set(px, h, pz);
      const cone = new THREE.Mesh(geo(new THREE.ConeGeometry(2.8, h - 0.2, 12, 1, true)), lampConeMat);
      cone.position.set(px, h / 2, pz);
      group.add(pole, bulb, cone);
    }
  }
  const fireSpots = [
    [-10, 40],
    [10, 12],
    [-40, -10],
    [40, -10],
    [0, -40],
    [-34, -40],
  ];
  for (const [bx, bz] of fireSpots) {
    if (mapId === 'forest') {
      // Stone-ringed wood campfire
      const ring = new THREE.Mesh(
        geo(new THREE.TorusGeometry(0.7, 0.18, 6, 10).rotateX(Math.PI / 2)),
        rockMat,
      );
      ring.position.set(bx, 0.16, bz);
      group.add(ring);
      const fire = new THREE.Mesh(geo(new THREE.ConeGeometry(0.45, 0.95, 6)), bmat({ color: '#fb923c' }));
      fire.position.set(bx, 0.55, bz);
      group.add(fire);
      fireOrbs.push(fire);
    } else {
      addSolid(0.85, 1.1, 0.85, bx, bz, mat({ color: '#451a03', roughness: 0.7 }), {
        topY: 1.1,
        occlude: false,
      });
      const fire = new THREE.Mesh(geo(new THREE.SphereGeometry(0.4, 8, 8)), bmat({ color: '#fb923c' }));
      fire.position.set(bx, 1.38, bz);
      group.add(fire);
      fireOrbs.push(fire);
    }
  }

  // 8 Shootable Explosive Red Fuel Barrels near choke points & beacons!
  const barrelBodyMat = mat({
    color: '#dc2626',
    emissive: '#7f1d1d',
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.35,
  });
  const barrelBandMat = bmat({ color: '#facc15' });
  const barrelSpots = [
    [0, 36],
    [-36, 12],
    [36, 16],
    [-36, -42],
    [34, -42],
    [0, -6],
    [-46, -12],
    [46, -12],
  ];
  barrelSpots.forEach(([bx, bz], idx) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, bz);
    const cyl = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.48, 0.48, 1.28, 12)), barrelBodyMat);
    cyl.position.y = 0.64;
    cyl.castShadow = true;
    cyl.userData = { barrelId: idx };
    const band = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.5, 0.5, 0.22, 12)), barrelBandMat);
    band.position.y = 0.64;
    band.userData = { barrelId: idx };
    const warnRing = new THREE.Mesh(
      geo(new THREE.RingGeometry(0.65, 0.82, 18).rotateX(-Math.PI / 2)),
      bmat({ color: '#ef4444', transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
    );
    warnRing.position.y = 0.06;
    bg.add(cyl, band, warnRing);
    group.add(bg);
    barrels.push({
      id: idx,
      x: bx,
      z: bz,
      group: bg,
      hitMeshes: [cyl, band],
      active: true,
      respawn: 0,
    });
  });

  // 3 Open-World Evac Beacons with 48m Sky-Beams + Rising Holographic Charge Ring
  for (const b of meta.beacons) {
    const padMat = bmat({ color: '#facc15', transparent: true, opacity: 0.28, side: THREE.DoubleSide });
    const pad = new THREE.Mesh(geo(new THREE.CircleGeometry(b.radius, 32).rotateX(-Math.PI / 2)), padMat);
    pad.position.set(b.x, 0.06, b.z);
    group.add(pad);

    const ringMat = bmat({ color: '#facc15', side: THREE.DoubleSide });
    const ring = new THREE.Mesh(
      geo(new THREE.RingGeometry(b.radius - 0.38, b.radius, 36).rotateX(-Math.PI / 2)),
      ringMat,
    );
    ring.position.set(b.x, 0.08, b.z);
    group.add(ring);

    const progRingMat = bmat({ color: '#ff2e55', transparent: true, opacity: 0.78, side: THREE.DoubleSide });
    const progRing = new THREE.Mesh(
      geo(new THREE.TorusGeometry(b.radius * 0.78, 0.14, 8, 28).rotateX(Math.PI / 2)),
      progRingMat,
    );
    progRing.position.set(b.x, 0.3, b.z);
    progRing.visible = false;
    group.add(progRing);

    const consoleMat = mat({ color: '#334155', roughness: 0.35, metalness: 0.72 });
    const post = new THREE.Mesh(geo(new THREE.BoxGeometry(1.15, 2.3, 1.15)), consoleMat);
    post.position.set(b.x, 1.15, b.z);
    post.castShadow = true;
    group.add(post);

    const dishMat = bmat({ color: '#facc15' });
    const dish = new THREE.Mesh(geo(new THREE.OctahedronGeometry(0.6)), dishMat);
    dish.position.set(b.x, 3.1, b.z);
    group.add(dish);

    const beamMat = bmat({
      color: '#facc15',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.45, 1.7, 48, 14, 1, true)), beamMat);
    beam.position.set(b.x, 24, b.z);
    group.add(beam);

    const label = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(5.6, 1.5)),
      bmat({ map: track(neonSignTex(b.label, '#facc15')), side: THREE.DoubleSide }),
    );
    label.position.set(b.x, 4.7, b.z);
    group.add(label);

    beacons.push({
      ...b,
      padMat,
      ringMat,
      dishMat,
      dish,
      beamMat,
      beam,
      progRing,
      labelMesh: label,
      setState(state, ratio = 0, t = 0) {
        dish.rotation.y = t * (state === 'charging' ? 4.8 : 1.6);
        dish.position.y = 3.1 + Math.sin(t * 3 + b.id) * 0.22;
        if (state === 'online') {
          padMat.color.set('#4ade80');
          ringMat.color.set('#4ade80');
          dishMat.color.set('#4ade80');
          beamMat.color.set('#4ade80');
          beamMat.opacity = 0.14;
          progRing.visible = false;
        } else if (state === 'charging') {
          const pulse = 0.26 + Math.abs(Math.sin(t * 7)) * 0.25;
          padMat.color.set('#ff2e55');
          ringMat.color.set('#ff2e55');
          dishMat.color.set('#ff2e55');
          beamMat.color.set('#ff2e55');
          beamMat.opacity = pulse;
          beam.scale.set(1 + ratio * 0.4, 1, 1 + ratio * 0.4);
          progRing.visible = true;
          progRing.position.y = 0.4 + ratio * 4.4;
          progRing.rotation.z = t * 2.5;
        } else {
          padMat.color.set('#facc15');
          ringMat.color.set('#facc15');
          dishMat.color.set('#facc15');
          beamMat.color.set('#facc15');
          beamMat.opacity = 0.18 + Math.sin(t * 2 + b.id) * 0.05;
          progRing.visible = false;
        }
      },
    });
  }

  // Evac Helipad LZ & Rescue Chopper
  const lz = meta.lz;
  const lzPad = new THREE.Mesh(
    geo(new THREE.PlaneGeometry(lz.radius * 2, lz.radius * 2).rotateX(-Math.PI / 2)),
    mat({ map: track(helipadTex()), roughness: 0.6 }),
  );
  lzPad.position.set(lz.x, 0.05, lz.z);
  group.add(lzPad);

  const lzRing = new THREE.Mesh(
    geo(new THREE.RingGeometry(lz.radius - 0.35, lz.radius + 0.18, 36).rotateX(-Math.PI / 2)),
    bmat({ color: '#4ade80', transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  lzRing.position.set(lz.x, 0.08, lz.z);
  group.add(lzRing);

  const lzBeam = new THREE.Mesh(
    geo(new THREE.CylinderGeometry(1.1, 3.2, 56, 16, 1, true)),
    bmat({
      color: '#4ade80',
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  lzBeam.position.set(lz.x, 28, lz.z);
  group.add(lzBeam);

  const chopper = createRescueChopper();
  chopper.group.position.set(lz.x, 26, lz.z);
  group.add(chopper.group);

  // 14 Scattered Open-World Loot Pickups with Floating 3D Hologram Icons!
  const iconHeal = track(pickupIconTex('+', '#4ade80'));
  const iconBoost = track(pickupIconTex('⚡', '#facc15'));
  const iconAmmo = track(pickupIconTex('★', '#38bdf8'));
  const pickupList = [
    [-23, 22, rooftopSpecs[0].h, 'ammo'],
    [23, 22, rooftopSpecs[1].h, 'heal'],
    [0, 32, 0, 'ammo'],
    [-28, 0, 0, 'heal'],
    [28, 0, 0, 'boost'],
    [-46, 36, 0, 'heal'],
    [46, 38, 0, 'ammo'],
    [-46, -24, 0, 'boost'],
    [46, -22, 0, 'ammo'],
    [0, -24, 0, 'heal'],
    [-24, -48, 0, 'ammo'],
    [20, -48, 0, 'boost'],
    [0, 0, 0, 'boost'],
    [rooftopSpecs[2].x, rooftopSpecs[2].z, rooftopSpecs[2].h, 'heal'],
  ];
  for (const [px, pz, py, kind] of pickupList) {
    const color = kind === 'heal' ? '#4ade80' : kind === 'boost' ? '#facc15' : '#38bdf8';
    const pg = new THREE.Group();
    const box = new THREE.Mesh(
      geo(new THREE.BoxGeometry(0.76, 0.56, 0.76)),
      mat({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.22 }),
    );
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: kind === 'heal' ? iconHeal : kind === 'boost' ? iconBoost : iconAmmo,
          transparent: true,
        }),
      ),
    );
    sp.position.y = 0.85;
    sp.scale.set(0.72, 0.72, 1);
    pg.add(box, sp);
    pg.position.set(px, py + 0.5, pz);
    group.add(pg);
    pickups.push({ x: px, z: pz, y: py, kind, mesh: pg, active: true, respawn: 0 });
  }

  // the scenery never moves: one draw call per material (it was over four hundred on the city map)
  const moving = new Set([chopper.group, lighthouseBeam, waterMesh, lzRing, lzBeam, ...fireOrbs]);
  for (const b of barrels) moving.add(b.group);
  for (const p of pickups) moving.add(p.mesh);
  for (const s of sirenLights) moving.add(s.sRed).add(s.sBlue);
  for (const b of beacons) moving.add(b.dish).add(b.beam).add(b.progRing);
  for (const g of bake(group, moving)) track(g);

  scene.add(group);

  return {
    id: mapId,
    meta,
    group,
    colliders,
    solidMeshes,
    ramps,
    beacons,
    barrels,
    pickups,
    fireOrbs,
    sirenLights,
    atmosPoints,
    chopper,
    lzBeam,
    lzRing,
    bounds: meta.bounds,
    minimapData: {
      roads: minimapRoads,
      buildings: minimapBuildings,
      ramps,
      waterNorthZ: meta.waterNorthZ || null,
    },
    updateAtmosphere(dt, elapsed) {
      for (const s of sirenLights) {
        const flip = Math.sin(elapsed * 11 + s.phase) > 0;
        s.sRed.visible = flip;
        s.sBlue.visible = !flip;
      }
      if (lighthouseBeam) lighthouseBeam.rotation.y += dt * 0.65;
      if (waterMesh) {
        waterMesh.material.emissiveIntensity = 0.55 + Math.sin(elapsed * 2.2) * 0.1;
      }
      const pos = atmosPoints.geometry.attributes.position;
      for (let i = 0; i < atmosCount; i++) {
        let y = pos.getY(i) + (mapId === 'docks' ? -1.4 : 0.65) * dt;
        if (y > 15) y = 0.8;
        if (y < 0.8) y = 14.5;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    },
    dispose() {
      scene.remove(group);
      chopper.dispose();
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {}
      }
    },
  };
}
