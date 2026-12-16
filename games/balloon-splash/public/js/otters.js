/* The otter characters: model, skeleton, poses, faces and ragdoll physics. */

/* ================= otters ================= */
const PEL = 0,
  CH = 1,
  HD = 2,
  LS = 3,
  LE = 4,
  LH = 5,
  RS = 6,
  RE = 7,
  RH = 8,
  LP = 9,
  LK = 10,
  LF = 11,
  RP = 12,
  RK = 13,
  RF = 14;
const UA = 0.15,
  FA = 0.13,
  TH = 0.17,
  SH = 0.16,
  PH = 0.4,
  TL = 0.4,
  NL = 0.3,
  SW = 0.17,
  HW = 0.09,
  RAD = 0.38,
  H = 1 / 90;
const CONS = [
  [PEL, CH, 0],
  [CH, HD, 0],
  [CH, LS, 0],
  [CH, RS, 0],
  [LS, RS, 0],
  [LS, LE, 0],
  [LE, LH, 0],
  [RS, RE, 0],
  [RE, RH, 0],
  [PEL, LP, 0],
  [PEL, RP, 0],
  [LP, RP, 0],
  [LP, LK, 0],
  [LK, LF, 0],
  [RP, RK, 0],
  [RK, RF, 0],
  [LS, PEL, 0],
  [RS, PEL, 0],
  [LP, CH, 0],
  [RP, CH, 0],
  [LS, RP, 0],
  [RS, LP, 0],
  [HD, LS, 0],
  [HD, RS, 0],
  [LP, LF, 1, 0.55],
  [RP, RF, 1, 0.55],
  [LS, LH, 1, 0.4],
  [RS, RH, 1, 0.4],
  [LF, RF, 1, 0.6],
  [HD, PEL, 1, 0.85],
  [LK, RK, 1, 0.6],
];
const PRAD = [0.17, 0.19, 0.22, 0.08, 0.07, 0.07, 0.08, 0.07, 0.07, 0.1, 0.08, 0.06, 0.1, 0.08, 0.06];
const FURS = [0x7a5230, 0x553825, 0x9a6436, 0xb08a5a, 0x6f6459, 0x2f2620],
  FURN = ['Chestnut', 'Cocoa', 'Caramel', 'Sandy', 'Smoky', 'Midnight'];
const ACCS = ['Goggles', 'Bucket hat', 'Swim ring'];
const ACCENTS = [0xffc914, 0xff4f8b, 0x2ea7ff, 0x7be33a, 0xff8c2a, 0xb45cff, 0x2fd1b8, 0xef476f];
const hexs = (c) => '#' + c.toString(16).padStart(6, '0');
const ringTex = canvasTex(64, 8, (c) => {
  for (let i = 0; i < 8; i++) {
    c.fillStyle = i % 2 ? '#ffffff' : '#e8343f';
    c.fillRect(i * 8, 0, 8, 8);
  }
});
const LENS_DARK = new THREE.Color(0x0a1a2a);
const SHEEN_WHITE = new THREE.Color(0xffffff);
/* Fur that reads like fur: a velvety sheen at grazing angles (the soft light rim real fur shows against
   the light) and a fine strand-scale mottle in the colour, faded out with distance so it never shimmers.
   Wetness (wetLook) flattens the sheen, as soaked fur loses it. */
function furMat(color, rough) {
  const m = new THREE.MeshPhysicalMaterial({
    color,
    roughness: rough,
    sheen: 0.85,
    sheenRoughness: 0.45,
    sheenColor: 0xffffff,
  });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFurP;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFurP = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vFurP;
        float furH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float furN(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(furH(i), furH(i + vec3(1, 0, 0)), f.x), mix(furH(i + vec3(0, 1, 0)), furH(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(furH(i + vec3(0, 0, 1)), furH(i + vec3(1, 0, 1)), f.x), mix(furH(i + vec3(0, 1, 1)), furH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // strands run mostly down the body: stretch the noise along y
          vec3 q = vFurP * vec3(90.0, 28.0, 90.0);
          float fw = length(fwidth(q));
          float k = 1.0 - smoothstep(0.35, 1.2, fw);
          float n = furN(q) * 0.65 + furN(q * 2.3) * 0.35;
          diffuseColor.rgb *= 1.0 + (n - 0.5) * 0.32 * k;
        }`,
      );
  };
  m.customProgramCacheKey = () => 'otterFur';
  return m;
}
/* Five toes fanned across the front of a paw or foot (+z is forward): small pads with the webbing between
   them implied by the paw itself, each with a tiny claw. Merged into the paw's own geometry. */
function withToes(g, r, spread, y, z) {
  const parts = [g];
  for (let k = 0; k < 5; k++) {
    const u = k / 4 - 0.5; // -0.5 .. 0.5 across the paw
    const x = u * spread * 2,
      zz = z - Math.abs(u) * r * 1.6; // the outer toes sit further back, in an arc
    parts.push(new THREE.SphereGeometry(r, 7, 5).scale(1, 0.75, 1.25).translate(x, y, zz));
    parts.push(
      new THREE.ConeGeometry(r * 0.32, r * 0.9, 4)
        .rotateX(Math.PI / 2)
        .translate(x, y - r * 0.2, zz + r * 1.25),
    );
  }
  return mergeIdx(parts);
}
/* An otter's nose pad as it really is (matched to a sea otter photo): a leathery inverted heart, wide and
   flat on top and narrowing below, with a nostril slit pressed in on each side and a groove running down
   from it to the mouth. A shaped unit sphere; the face scales it. */
function otterNose() {
  const g = new THREE.SphereGeometry(1, 20, 14);
  const P = g.attributes.position;
  for (let k = 0; k < P.count; k++) {
    let x = P.getX(k),
      y = P.getY(k),
      z = P.getZ(k);
    const low = Math.max(0, -y);
    x *= 1 - 0.62 * low ** 1.4; // narrows to a point below
    if (y > 0) y *= 0.78; // flat broad top
    const ax = Math.abs(x);
    if (z > 0) {
      z -= 0.5 * Math.exp(-((ax - 0.5) ** 2) / 0.03 - (y + 0.05) ** 2 / 0.02) * z; // nostril slits
      z -= 0.35 * Math.exp(-(x * x) / 0.01) * Math.max(0, -y - 0.1) * z; // the groove down the middle
    }
    P.setXYZ(k, x, y, z);
  }
  g.computeVertexNormals();
  return g;
}
/* Whiskers as on a real otter: many long pale whiskers fanning out from each side of the muzzle, thick at
   the root and fine at the tip, drooping as they go. All of them are one mesh (they were six, a draw call
   each per otter). Each starts at its root on the muzzle (face space). */
function otterWhiskers() {
  const parts = [];
  for (const s of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const L = 0.19 + 0.06 * Math.sin((k / 5) * Math.PI),
        g = new THREE.CylinderGeometry(0.0009, 0.0028, L, 3, 4).translate(0, L / 2, 0),
        P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const t = P.getY(i) / L;
        P.setX(i, P.getX(i) + s * 0.22 * L * t * t); // droops toward the tip
      }
      g.rotateZ(-s * (Math.PI / 2 - (0.42 - k * 0.15)))
        .rotateY(s * (0.38 + k * 0.03))
        .translate(s * (0.07 + (k % 2) * 0.008), -0.072 - k * 0.0085, 0.222 - k * 0.004);
      g.computeVertexNormals();
      parts.push(g);
    }
  return mergeIdx(parts);
}
const GEO = {
  torso: new THREE.CapsuleGeometry(0.205, 0.16, 12, 32),
  belly: new THREE.SphereGeometry(1, 40, 30),
  hips: new THREE.CapsuleGeometry(0.15, 0.08, 4, 12),
  neck: new THREE.CapsuleGeometry(0.12, 0.02, 4, 10),
  skull: new THREE.SphereGeometry(0.25, 32, 24),
  puff: new THREE.SphereGeometry(0.066, 18, 14),
  nose: otterNose(),
  omouth: new THREE.SphereGeometry(1, 14, 10),
  eye: new THREE.SphereGeometry(0.052, 18, 14),
  glint: new THREE.SphereGeometry(1, 10, 8),
  ear: new THREE.SphereGeometry(1, 14, 10),
  whisk: otterWhiskers(),
  blush: new THREE.SphereGeometry(1, 16, 10),
  arc: new THREE.TorusGeometry(0.036, 0.011, 6, 16, Math.PI),
  xbar: new THREE.CapsuleGeometry(0.009, 0.06, 2, 6),
  strap: new THREE.TorusGeometry(0.25, 0.015, 6, 44),
  rim: new THREE.TorusGeometry(0.044, 0.012, 8, 24),
  lens: new THREE.SphereGeometry(0.042, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  crown: new THREE.CylinderGeometry(0.19, 0.238, 0.15, 26),
  brim: new THREE.CylinderGeometry(0.37, 0.37, 0.018, 32),
  band: new THREE.CylinderGeometry(0.24, 0.244, 0.04, 26),
  ring: new THREE.TorusGeometry(0.25, 0.078, 12, 30),
  ua: new THREE.CapsuleGeometry(0.062, UA - 0.05, 4, 10),
  fa: new THREE.CapsuleGeometry(0.057, FA - 0.06, 4, 10),
  // webbed paws with five toe pads, like a real otter's (part of the same mesh: no extra draw calls)
  paw: withToes(new THREE.SphereGeometry(0.066, 14, 10).scale(1, 0.85, 1.1), 0.019, 0.045, -0.018, 0.064),
  th: new THREE.CapsuleGeometry(0.092, TH - 0.07, 4, 10),
  sh: new THREE.CapsuleGeometry(0.078, SH - 0.07, 4, 10),
  foot: withToes(new THREE.SphereGeometry(1, 14, 10).scale(0.082, 0.048, 0.12), 0.024, 0.062, -0.016, 0.112),
  // thick at the body, tapering to a rounded tip and a little flat, like an otter's. It was a cylinder with
  // the wide end at the tip (seg() points +Y at the body), so every otter had a bat sticking out behind it.
  tail: new THREE.LatheGeometry(
    [
      [0, -0.27],
      [0.018, -0.262],
      [0.03, -0.235],
      [0.045, -0.16],
      [0.062, -0.05],
      [0.078, 0.07],
      [0.09, 0.18],
      [0.094, 0.23],
      [0.07, 0.255],
      [0, 0.265],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    12,
  )
    .scale(1.2, 1, 0.85)
    .translate(0, 0.06, 0), // the root tucks into the rump instead of ending just behind it
};
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x030101 }),
  glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff }),
  noseMat = new THREE.MeshStandardMaterial({ color: 0x1c0f0a, roughness: 0.3, envMapIntensity: 0.3 }),
  mouthMat = new THREE.MeshStandardMaterial({ color: 0x2a1410, roughness: 0.6 }),
  whiskMat = new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.5 }),
  bandMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
  blushMat = new THREE.MeshStandardMaterial({
    color: 0xff7f98,
    roughness: 0.9,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  }),
  pinkMat = new THREE.MeshStandardMaterial({ color: 0xf2a0a8, roughness: 0.8 }),
  omMat = new THREE.MeshStandardMaterial({ color: 0x5a1f24, roughness: 0.6 }),
  ringMat = new THREE.MeshPhysicalMaterial({ map: ringTex, roughness: 0.25, clearcoat: 0.8 });
const bubMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  roughness: 0,
  transparent: true,
  opacity: 0.22,
  iridescence: 1,
  iridescenceIOR: 1.3,
  clearcoat: 1,
  depthWrite: false,
});
const BOTN = ['Pebble', 'Kelp', 'Bubbles', 'Paddle', 'Whisker', 'Splashy', 'Mossy', 'Drift', 'Ripple'];
const chars = [],
  bots = [],
  charById = new Map();
let player = null;
const mk = (g, m, parent, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = true;
  o.receiveShadow = true;
  o.position.set(x, y, z);
  if (parent) parent.add(o);
  return o;
};
class Char {
  constructor(id, kind, name, look) {
    this.id = id;
    this.kind = kind;
    this.isPlayer = kind === 'me';
    this.name = name;
    this.pos = new V3();
    this.vel = new V3();
    this.yaw = 0;
    this.onGround = true;
    this.J = [];
    this.P = [];
    this.T = [];
    this.S = [];
    for (let k = 0; k < 15; k++) {
      this.J.push(new V3());
      this.P.push(new V3());
      this.T.push(new V3());
      this.S.push(new V3());
    }
    this.hOff = new V3();
    this.hVel = new V3();
    this.tOff = new V3();
    this.tVel = new V3();
    this.wish = new V3();
    this.dodgeDir = new V3();
    this.np = new V3();
    this.nyaw = 0;
    this.nJ = null;
    this.kos = 0;
    this.deaths = 0;
    this.faces = 0;
    this.score = 0;
    this.walkPhase = Math.random() * 6;
    this.active = false;
    this.acc = 0;
    this.wetT = 0;
    this.blink = 2;
    this.idle = Math.random() * 6;
    const S = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    this.mats = {
      fur: furMat(0x7a5230, 0.92),
      belly: furMat(0xead7b6, 0.92),
      dark: S(0x3a2618, 0.85),
      acc: S(0xffc914, 0.35),
      lens: new THREE.MeshPhysicalMaterial({
        color: 0xffc914,
        roughness: 0.03,
        transparent: true,
        opacity: 0.88,
        clearcoat: 1,
        envMapIntensity: 2,
      }),
    };
    const M = this.mats,
      g = (this.root = new THREE.Group());
    scene.add(g);
    const P = (geo, mat) => {
      const o = mk(geo, mat, g);
      o.matrixAutoUpdate = false;
      return o;
    };
    const tg = new THREE.Group();
    tg.matrixAutoUpdate = false;
    g.add(tg);
    mk(GEO.torso, M.fur, tg);
    const bl = mk(GEO.belly, M.belly, tg, 0, -0.01, 0.112);
    bl.scale.set(0.15, 0.2, 0.115);
    this.ring = mk(GEO.ring, ringMat, tg, 0, -0.13, 0);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.scale.set(1, 1.15, 1);
    this.m = {
      torso: tg,
      hips: P(GEO.hips, M.fur),
      neck: P(GEO.neck, M.fur),
      lua: P(GEO.ua, M.fur),
      lfa: P(GEO.fa, M.fur),
      rua: P(GEO.ua, M.fur),
      rfa: P(GEO.fa, M.fur),
      lth: P(GEO.th, M.fur),
      lsh: P(GEO.sh, M.fur),
      rth: P(GEO.th, M.fur),
      rsh: P(GEO.sh, M.fur),
      lhd: P(GEO.paw, M.dark),
      rhd: P(GEO.paw, M.dark),
      lft: P(GEO.foot, M.dark),
      rft: P(GEO.foot, M.dark),
      tail: P(GEO.tail, M.fur),
    };
    const hg = (this.head = new THREE.Group());
    hg.matrixAutoUpdate = false;
    g.add(hg);
    mk(GEO.skull, M.fur, hg).scale.set(1.1, 0.92, 1);
    // Small face details live in their own group: they cast no shadow (each shadow is another draw call per
    // part) and phones hide them on far-away otters, where they cover a few pixels (see drawChar).
    const face = (this.face = new THREE.Group());
    hg.add(face);
    for (const s of [-1, 1]) {
      const pf = mk(GEO.puff, M.belly, face, s * 0.046, -0.088, 0.2);
      pf.scale.set(1, 0.82, 0.8);
    }
    mk(GEO.puff, M.belly, face, 0, -0.125, 0.185).scale.set(0.62, 0.5, 0.6);
    mk(GEO.nose, noseMat, face, 0, -0.05, 0.254).scale.set(0.04, 0.026, 0.027);
    mk(GEO.glint, glintMat, face, -0.011, -0.04, 0.279).scale.setScalar(0.007);
    this.om = mk(GEO.omouth, omMat, face, 0, -0.13, 0.226);
    this.om.scale.set(0.026, 0.03, 0.012);
    this.om.visible = false;
    this.eyes = [];
    this.happy = [];
    this.xeyes = [];
    for (const s of [-1, 1]) {
      const eg = new THREE.Group();
      eg.position.set(s * 0.1, 0.02, 0.214);
      eg.rotation.y = s * 0.28;
      face.add(eg);
      const e = mk(GEO.eye, eyeMat, eg);
      e.scale.set(1, 1.12, 0.55);
      e.castShadow = false;
      mk(GEO.glint, glintMat, eg, 0.017, 0.026, 0.026).scale.setScalar(0.016);
      mk(GEO.glint, glintMat, eg, -0.016, -0.022, 0.025).scale.setScalar(0.0075);
      this.eyes.push(eg);
      const hp = mk(GEO.arc, eyeMat, face, s * 0.1, 0.005, 0.236);
      hp.rotation.y = s * 0.28;
      hp.visible = false;
      this.happy.push(hp);
      const xg = new THREE.Group();
      xg.position.set(s * 0.1, 0.02, 0.236);
      xg.rotation.y = s * 0.28;
      face.add(xg);
      for (const r of [-1, 1]) {
        const b = mk(GEO.xbar, eyeMat, xg);
        b.rotation.z = (r * Math.PI) / 4;
      }
      xg.visible = false;
      this.xeyes.push(xg);
      const bl = mk(GEO.blush, blushMat, face, s * 0.168, -0.05, 0.188);
      bl.scale.set(0.046, 0.028, 0.01);
      bl.rotation.y = s * 0.68;
      bl.castShadow = false;
      const ear = mk(GEO.ear, M.dark, hg, s * 0.205, 0.135, -0.05);
      ear.scale.set(0.058, 0.054, 0.032);
      ear.rotation.y = s * 0.45;
      const ei = mk(GEO.ear, pinkMat, face, s * 0.212, 0.13, -0.028);
      ei.scale.set(0.032, 0.03, 0.012);
      ei.rotation.y = s * 0.45;
    }
    mk(GEO.whisk, whiskMat, face);
    face.traverse((o) => (o.castShadow = false));
    const gog = (this.gog = new THREE.Group());
    hg.add(gog);
    const st = mk(GEO.strap, M.acc, gog, 0, 0.1, -0.01);
    st.rotation.x = Math.PI / 2 + 0.3;
    st.scale.set(1.04, 0.97, 1);
    for (const s of [-1, 1]) {
      const lg = new THREE.Group();
      lg.position.set(s * 0.088, 0.152, 0.178);
      lg.rotation.x = -0.62;
      lg.rotation.y = s * 0.3;
      gog.add(lg);
      mk(GEO.rim, M.acc, lg);
      const ln = mk(GEO.lens, M.lens, lg, 0, 0, 0.005);
      ln.rotation.x = Math.PI / 2;
    }
    const hat = (this.hat = new THREE.Group());
    hg.add(hat);
    mk(GEO.crown, M.acc, hat, 0, 0.21, -0.01);
    mk(GEO.brim, M.acc, hat, 0, 0.14, -0.01);
    mk(GEO.band, bandMat, hat, 0, 0.16, -0.01);
    hat.rotation.x = -0.14;
    this.held = new THREE.Mesh(balloonGeo, bMats.water);
    this.held.castShadow = true;
    this.held.visible = false;
    scene.add(this.held);
    this.bub = new THREE.Mesh(new THREE.SphereGeometry(1.1, 28, 20), bubMat);
    this.bub.visible = false;
    scene.add(this.bub);
    if (kind !== 'me') {
      const t = document.createElement('div');
      t.className = 'tag';
      t.innerHTML = '<b></b><i><u></u></i>';
      $('tags').appendChild(t);
      this.tag = t;
      this.tagName = t.firstChild;
      this.tagBar = t.querySelector('u');
    }
    this.setName(name);
    this.setLook(look);
    this.reset();
    this.pos.set(0, 0, 0);
    this.restMode = true;
    this.pose(0);
    this.restMode = false;
    this.cons = CONS.map(([a, b, t, f]) => {
      const l = this.T[a].distanceTo(this.T[b]);
      return [a, b, t, t ? l * f : l];
    });
    this.root.visible = false;
    chars.push(this);
    charById.set(id, this);
  }
  setName(n) {
    this.name = n;
    if (this.tagName) {
      this.tagName.textContent = n;
      this.tagName.style.color = this.kind === 'remote' ? hexs(ACCENTS[this.look ? this.look.col : 0]) : '';
    }
  }
  setLook(lk) {
    lk = {
      fur: clamp(lk.fur | 0, 0, FURS.length - 1),
      acc: clamp(lk.acc | 0, 0, ACCS.length - 1),
      col: clamp(lk.col | 0, 0, ACCENTS.length - 1),
    };
    this.look = lk;
    const M = this.mats,
      f = new THREE.Color(FURS[lk.fur]).convertSRGBToLinear();
    M.fur.color.copy(f);
    M.fur.sheenColor.copy(f).lerp(SHEEN_WHITE, 0.55);
    M.dark.color.copy(f).multiplyScalar(0.45);
    M.belly.color.set(0xf0dfc2).convertSRGBToLinear().lerp(f, 0.1);
    M.belly.sheenColor.copy(M.belly.color).lerp(SHEEN_WHITE, 0.4);
    M.acc.color.set(ACCENTS[lk.col]).convertSRGBToLinear();
    // a deeper tint of the accent: at the strap's own colour and half see-through the lenses vanished
    // against the fur and the goggles read as two empty hoops
    M.lens.color.copy(M.acc.color).lerp(LENS_DARK, 0.35);
    this.gog.visible = lk.acc !== 1;
    this.hat.visible = lk.acc === 1;
    this.ring.visible = lk.acc === 2;
    this.wm = [M.fur, M.belly, M.dark];
    this.base = this.wm.map((m) => ({ c: m.color.clone(), r: m.roughness }));
    if (this.tagName && this.kind === 'remote') this.tagName.style.color = hexs(ACCENTS[lk.col]);
  }
  reset() {
    this.hp = 100;
    this.armor = 0;
    this.speedMul = 1;
    this.ammo = { water: Infinity, jelly: 0, frost: 0, cluster: 0, mega: 0 };
    this.sel = 'water';
    this.ability = null;
    this.abCd = 0;
    this.slow = 0;
    this.frozen = 0;
    this.shield = 0;
    this.stun = 0;
    this.squint = 0;
    this.charge = 0;
    this.charging = false;
    this.wind = 0;
    this.throwCd = 0.5;
    this.throwAnim = 0;
    this.state = 'alive';
    this.ko = false;
    this.spawnProt = 2;
    this.hOff.set(0, 0, 0);
    this.hVel.set(0, 0, 0);
    this.tOff.set(0, 0, 0);
    this.tVel.set(0, 0, 0);
    this.target = null;
    this.goal = null;
    this.aiT = 0;
    this.stuckT = 0;
    this.dodgeT = 0;
    this.strafe = 1;
    this.range = 12;
    this.lastAttacker = null;
  }
  spawn(p) {
    this.reset();
    this.active = true;
    this.root.visible = true;
    this.pos.copy(p);
    this.pos.y = terrainH(p.x, p.z);
    this.vel.set(0, 0, 0);
    this.yaw = Math.random() * 6.28;
    this.onGround = true;
    this.pose(0);
    for (let i = 0; i < 15; i++) {
      this.J[i].copy(this.T[i]);
      this.P[i].copy(this.T[i]);
    }
  }
  hide() {
    this.active = false;
    this.root.visible = false;
    this.held.visible = false;
    this.bub.visible = false;
  }
  fwd(o) {
    return o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  destroy() {
    scene.remove(this.root, this.held, this.bub);
    if (this.tag) this.tag.remove();
    chars.splice(chars.indexOf(this), 1);
    charById.delete(this.id);
  }
}
const pf = new V3(),
  pl = new V3(),
  pt = new V3(),
  pu = new V3(),
  pk = new V3(),
  pb = new V3(),
  ikD = new V3(),
  ikB = new V3();
function ik(out, a, c, l1, l2, bend) {
  ikD.subVectors(c, a);
  let d = ikD.length();
  const mx = l1 + l2 - 0.002;
  if (d > mx) {
    ikD.multiplyScalar(mx / d);
    c.copy(a).add(ikD);
    d = mx;
  }
  if (d < 0.02) {
    ikD.set(0, -0.02, 0);
    d = 0.02;
  }
  ikD.divideScalar(d);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    y = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  ikB.copy(bend).addScaledVector(ikD, -bend.dot(ikD));
  if (ikB.lengthSq() < 1e-6) ikB.set(0, 0, 1);
  ikB.normalize();
  out.copy(a).addScaledVector(ikD, x).addScaledVector(ikB, y);
}
Char.prototype.pose = function (dt) {
  const T = this.T,
    f = pf.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)),
    L = pl.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  const hs = Math.hypot(this.vel.x, this.vel.z),
    sp = this.onGround ? hs : 0,
    amp = Math.min(sp / 6, 1);
  this.walkPhase += dt * (sp > 0.3 ? 2.4 + sp * 1.6 : 0);
  this.idle += dt;
  const ph = this.walkPhase;
  const bob = this.onGround ? Math.abs(Math.cos(ph)) * 0.05 * amp : 0,
    breathe = Math.sin(this.idle * 2.2) * 0.012 * (1 - amp);
  T[PEL].copy(this.pos).addScaledVector(UP, PH - bob - (this.onGround ? amp * 0.03 : 0));
  const fs = this.vel.x * f.x + this.vel.z * f.z,
    ss = this.vel.x * L.x + this.vel.z * L.z;
  pt.copy(UP)
    .multiplyScalar(TL)
    .addScaledVector(f, clamp(fs * 0.02, -0.08, 0.16))
    .addScaledVector(L, clamp(ss * 0.012, -0.06, 0.06) + Math.sin(ph) * 0.05 * amp)
    .add(this.tOff);
  if (this.charging) pt.addScaledVector(f, -0.05);
  if (this.throwAnim > 0) pt.addScaledVector(f, (0.09 * this.throwAnim) / 0.3);
  pt.setLength(TL + breathe);
  T[CH].copy(T[PEL]).add(pt);
  const tu = pu.copy(pt).normalize();
  pk.copy(tu)
    .multiplyScalar(NL)
    .add(this.hOff)
    .addScaledVector(L, Math.sin(this.idle * 0.9) * 0.02 * (1 - amp))
    .setLength(NL);
  T[HD].copy(T[CH]).add(pk);
  const tw = Math.sin(ph) * 0.05 * amp;
  T[LS].copy(T[CH]).addScaledVector(L, SW).addScaledVector(f, -tw).addScaledVector(tu, -0.09);
  T[RS].copy(T[CH]).addScaledVector(L, -SW).addScaledVector(f, tw).addScaledVector(tu, -0.09);
  T[LP].copy(T[PEL]).addScaledVector(L, HW).addScaledVector(UP, -0.04);
  T[RP].copy(T[PEL]).addScaledVector(L, -HW).addScaledVector(UP, -0.04);
  for (const [hp, kn, ft, sd, off] of [
    [LP, LK, LF, 1, 0],
    [RP, RK, RF, -1, Math.PI],
  ]) {
    const s = ph + off,
      foot = T[ft];
    if (this.onGround || this.restMode) {
      foot
        .copy(T[hp])
        .addScaledVector(L, sd * 0.035)
        .addScaledVector(f, Math.sin(s) * 0.2 * amp);
      foot.y =
        (this.restMode ? this.pos.y : groundAt(foot.x, foot.z, this.pos.y + 0.4)) +
        0.045 +
        Math.max(0, Math.cos(s)) * 0.1 * amp;
    } else {
      foot
        .copy(T[hp])
        .addScaledVector(UP, -0.29)
        .addScaledVector(f, sd > 0 ? 0.12 : -0.04);
    }
    ik(T[kn], T[hp], foot, TH, SH, pb.copy(f).addScaledVector(L, sd * 0.15));
  }
  const R = pk.copy(L).negate();
  const lh = T[LH];
  const wv = time - (this.waveT || -9);
  if (wv < 1.6 && !this.charging) {
    lh.copy(T[LS])
      .addScaledVector(UP, 0.24)
      .addScaledVector(L, 0.1 + Math.sin(wv * 14) * 0.07)
      .addScaledVector(f, 0.06);
  } else {
    lh.copy(T[LS])
      .addScaledVector(UP, this.onGround ? -0.26 : -0.06)
      .addScaledVector(f, -Math.sin(ph) * 0.17 * amp + (this.charging ? 0.16 : 0))
      .addScaledVector(L, this.onGround ? 0.09 : 0.22);
    if (this.stun > 0) lh.addScaledVector(UP, 0.24).addScaledVector(L, 0.12);
  }
  ik(
    T[LE],
    T[LS],
    lh,
    UA,
    FA,
    pb.copy(f).multiplyScalar(-1).addScaledVector(L, 0.4).addScaledVector(UP, -0.3),
  );
  const rh = T[RH];
  if (this.charging) {
    rh.copy(T[RS]).addScaledVector(UP, 0.22).addScaledVector(f, -0.17).addScaledVector(R, 0.05);
    ik(T[RE], T[RS], rh, UA, FA, pb.copy(R).addScaledVector(UP, -0.4).addScaledVector(f, -0.3));
  } else if (this.throwAnim > 0) {
    rh.copy(T[RS]).addScaledVector(f, 0.3).addScaledVector(UP, 0.05).addScaledVector(R, -0.04);
    ik(T[RE], T[RS], rh, UA, FA, pb.copy(R).addScaledVector(UP, -0.6));
  } else {
    rh.copy(T[RS])
      .addScaledVector(UP, this.onGround ? -0.26 : -0.06)
      .addScaledVector(f, Math.sin(ph) * 0.17 * amp)
      .addScaledVector(R, this.onGround ? 0.09 : 0.22);
    if (this.stun > 0) rh.addScaledVector(UP, 0.24).addScaledVector(R, 0.12);
    ik(
      T[RE],
      T[RS],
      rh,
      UA,
      FA,
      pb.copy(f).multiplyScalar(-1).addScaledVector(R, 0.4).addScaledVector(UP, -0.3),
    );
  }
};
const mX = new V3(),
  mY = new V3(),
  mZ = new V3(),
  mP = new V3(),
  bU = new V3(),
  bL = new V3(),
  bF = new V3(),
  hU = new V3(),
  hL = new V3(),
  hF = new V3(),
  tA = new V3(),
  tB = new V3();
function seg(m, a, b) {
  mY.subVectors(b, a);
  const l = mY.length();
  if (l < 1e-6) mY.set(0, 1, 0);
  else mY.divideScalar(l);
  if (Math.abs(mY.y) < 0.95) mX.crossVectors(mY, UP).normalize();
  else mX.crossVectors(mY, XA).normalize();
  mZ.crossVectors(mX, mY);
  m.matrix.makeBasis(mX, mY, mZ);
  mP.addVectors(a, b).multiplyScalar(0.5);
  m.matrix.setPosition(mP);
}
function drawChar(c, time) {
  const J = c.J,
    m = c.m;
  // phones: no face details on otters further than ~22 m (hundreds of draw calls saved with a full lobby)
  if (c.face) c.face.visible = !MOBILE || camera.position.distanceToSquared(c.pos) < 22 * 22;
  bU.subVectors(J[CH], J[PEL]).normalize();
  bL.subVectors(J[LS], J[RS]);
  bL.addScaledVector(bU, -bL.dot(bU)).normalize();
  bF.crossVectors(bL, bU);
  mZ.copy(bF).multiplyScalar(0.88);
  m.torso.matrix.makeBasis(bL, bU, mZ);
  mP.addVectors(J[PEL], J[CH]).multiplyScalar(0.5).addScaledVector(bU, 0.02);
  m.torso.matrix.setPosition(mP);
  seg(m.hips, J[LP], J[RP]);
  seg(m.neck, J[CH], J[HD]);
  hU.subVectors(J[HD], J[CH]).normalize();
  hL.copy(bL).addScaledVector(hU, -bL.dot(hU)).normalize();
  hF.crossVectors(hL, hU);
  {
    const jt = time - (c.jigT || -9),
      j = jt < 1.2 ? 0.14 * Math.exp(-jt * 5) * Math.sin(jt * 34) : 0;
    mX.copy(hL).multiplyScalar(1 + j);
    mY.copy(hU).multiplyScalar(1 - j);
    mZ.copy(hF).multiplyScalar(1 + j * 0.5);
    c.head.matrix.makeBasis(mX, mY, mZ);
    c.head.matrix.setPosition(J[HD]);
  }
  seg(m.lua, J[LS], J[LE]);
  seg(m.lfa, J[LE], J[LH]);
  seg(m.rua, J[RS], J[RE]);
  seg(m.rfa, J[RE], J[RH]);
  seg(m.lth, J[LP], J[LK]);
  seg(m.lsh, J[LK], J[LF]);
  seg(m.rth, J[RP], J[RK]);
  seg(m.rsh, J[RK], J[RF]);
  const rag = c.state === 'ragdoll';
  tA.copy(J[PEL]).addScaledVector(bF, -0.15).addScaledVector(bU, -0.1);
  const wag = rag ? 0 : Math.sin(time * 5 + c.idle) * 0.1;
  tB.copy(bF)
    .multiplyScalar(-0.75)
    .addScaledVector(bU, rag ? -0.3 : -0.55)
    .addScaledVector(bL, wag)
    .normalize();
  seg(m.tail, mP.copy(tA).addScaledVector(tB, 0.62), tA);
  for (const [mm, j] of [
    [m.lhd, LH],
    [m.rhd, RH],
  ]) {
    mm.matrix.makeBasis(bL, bU, bF);
    mm.matrix.setPosition(J[j]);
  }
  let fl, fu, ff;
  if (rag) {
    fl = bL;
    fu = bF;
    ff = mZ.copy(bU).negate();
  } else {
    fl = mX.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw));
    fu = UP;
    ff = mZ.set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
  }
  for (const [mm, j] of [
    [m.lft, LF],
    [m.rft, RF],
  ]) {
    mm.matrix.makeBasis(fl, fu, ff);
    mP.copy(J[j]).addScaledVector(ff, 0.05).addScaledVector(fu, -0.01);
    mm.matrix.setPosition(mP);
  }
  const ko = c.ko && c.state !== 'alive',
    hap = !ko && time - (c.happyT || -9) < 1.3,
    hurt = !ko && c.squint > 0,
    sq = hurt ? 0.18 : c.blink < 0.12 ? 0.1 : 1;
  for (let i = 0; i < 2; i++) {
    c.eyes[i].visible = !ko && !hap;
    c.eyes[i].scale.y = sq;
    c.happy[i].visible = hap;
    c.xeyes[i].visible = ko;
  }
  c.om.visible = ko || hurt;
  const showHeld =
    c.active &&
    !c.ko &&
    c.state === 'alive' &&
    (c.charging || (c.isPlayer && c.throwCd <= 0 && c.frozen <= 0));
  c.held.visible = showHeld;
  if (showHeld) {
    const bt = BT[c.sel] || BT.water,
      r = bt.r * (1 + 0.06 * Math.sin(time * 16)) * (1 + c.charge * 0.12);
    c.held.material = bMats[c.sel] || bMats.water;
    c.held.position
      .copy(J[RH])
      .addScaledVector(bF, 0.06)
      .addScaledVector(bU, r * 0.8);
    c.held.scale.set(r, r * 1.1, r);
  }
  c.bub.visible = c.shield > 0 && !c.ko && c.active;
  if (c.bub.visible) {
    c.bub.position.copy(J[CH]).addScaledVector(UP, -0.2);
    c.bub.scale.setScalar(1 + 0.03 * Math.sin(time * 9));
  }
}
function wetLook(c) {
  const w = clamp(1 - c.hp / 100, 0, 1) * 0.9 + (c.ko ? 0.1 : 0);
  c.wm.forEach((m, i) => {
    const b = c.base[i];
    m.color.copy(b.c).multiplyScalar(1 - 0.5 * w);
    m.color.b += 0.004 * w;
    m.roughness = Math.max(0.15, b.r - 0.6 * w);
    if (m.isMeshPhysicalMaterial) m.sheen = 0.85 * (1 - w); // soaked fur loses its velvet
    if (c.frozen > 0) m.emissive.setRGB(0.15, 0.4, 0.55);
    else if (c.slow > 0) m.emissive.setRGB(0.08, 0.28, 0.02);
    else if (c.spawnProt > 0 && c.active) {
      const k = 0.05 + 0.05 * Math.sin(time * 12);
      m.emissive.setRGB(k, k * 1.2, k * 1.5);
    } else m.emissive.setRGB(0, 0, 0);
  });
}
const _rn = new V3();
function startRagdoll(c) {
  if (c.state === 'ragdoll') return;
  c.state = 'ragdoll';
  c.ragT = 0;
  c.acc = 0;
  c.charging = false;
  c.wind = 0;
  for (let i = 0; i < 15; i++) c.P[i].copy(c.J[i]).addScaledVector(c.vel, -H);
}
function ragPush(c, v, center, rad) {
  if (!owned(c)) return;
  for (let i = 0; i < 15; i++) {
    let w = 1;
    if (center) {
      const d = c.J[i].distanceTo(center);
      w = clamp(1.3 - d / rad, 0.3, 1.3);
    }
    c.P[i].addScaledVector(v, -H * w);
  }
}
function ragStep(c) {
  const J = c.J,
    P = c.P;
  for (let i = 0; i < 15; i++) {
    const x = J[i],
      p = P[i];
    let vx = (x.x - p.x) * 0.996,
      vy = (x.y - p.y) * 0.996,
      vz = (x.z - p.z) * 0.996;
    p.copy(x);
    if (x.y < WATER_Y && isWater(x.x, x.z)) {
      vx *= 0.95;
      vy *= 0.92;
      vz *= 0.95;
      vy += (i === PEL || i === CH ? 30 : 22) * H * H * Math.min(1, (WATER_Y - x.y) * 4);
    }
    x.x += vx;
    x.y += vy - G * 1.45 * H * H;
    x.z += vz;
  }
  for (let it = 0; it < 6; it++) {
    for (const k of c.cons) {
      const a = J[k[0]],
        b = J[k[1]];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      if (k[2] === 1 && d >= k[3]) continue;
      const s = ((d - k[3]) / d) * 0.5;
      a.x += dx * s;
      a.y += dy * s;
      a.z += dz * s;
      b.x -= dx * s;
      b.y -= dy * s;
      b.z -= dz * s;
    }
    if (it % 2)
      for (let i = 0; i < 15; i++) {
        const x = J[i],
          p = P[i],
          r = PRAD[i];
        const g = groundAt(x.x, x.z, x.y) + r;
        if (x.y < g) {
          x.y = g;
          p.x = lerp(p.x, x.x, 0.25);
          p.z = lerp(p.z, x.z, 0.25);
          if (p.y < x.y) p.y = lerp(p.y, x.y, 0.6);
        }
        for (const b of near(x.x, x.z)) {
          if (b.off) continue;
          const pen = sphereBox(x, r, b, _rn);
          if (pen > 0) x.addScaledVector(_rn, pen);
        }
      }
  }
}
function ragSpeed(c) {
  let s = 0;
  for (let i = 0; i < 15; i++) s += c.J[i].distanceTo(c.P[i]);
  return s / 15 / H;
}
