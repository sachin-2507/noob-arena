/* 3D models built from rounded shapes: Kiro, the creature forms, the Scrapbots and the Junk Titan.
   Every model stands on y = 0 and faces +z. Limbs are joint groups: shoulder -> elbow and hip -> knee,
   so arms and legs can bend (rig.armL.elbow, rig.legL.knee). */

const CAPS = {};
// A capsule of radius r and total length L, cached by size.
function caps(r, L) {
  const k = r.toFixed(3) + ':' + L.toFixed(3);
  return CAPS[k] || (CAPS[k] = new THREE.CapsuleGeometry(r, Math.max(0.001, L - 2 * r), 5, 12));
}
// A limb segment hanging down from its joint (length L along -y).
function seg(parent, r, L, mat, x = 0, z = 0, sx = 1, sz = 1) {
  const m = new THREE.Mesh(caps(r, L), mat);
  m.position.set(x, -L / 2, z);
  m.scale.set(sx, 1, sz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
// A two-part limb: joint -> upper segment -> lower joint -> lower segment. Returns the top joint, with .elbow/.knee set.
function limb2(parent, x, y, z, r1, L1, r2, L2, mat1, mat2, lowerName) {
  const top = group(parent, x, y, z);
  seg(top, r1, L1, mat1);
  const low = group(top, 0, -L1 + r1 * 0.3, 0);
  seg(low, r2, L2, mat2 || mat1);
  top[lowerName] = low;
  top.end = group(low, 0, -L2 + r2 * 0.4, 0); // wrist / ankle
  return top;
}
const DODECA = new THREE.DodecahedronGeometry(1, 0);
const ICO = new THREE.IcosahedronGeometry(1, 1);
const EYE_RING = new THREE.TorusGeometry(1, 0.2, 6, 18);
// An eye: white ball, coloured iris, pupil (round or a slit) and a tiny highlight.
/* Eyes as they really look (matched to a close-up of a human iris): the iris is not a flat disc of colour but
   radial fibres, darker near the pupil, a paler collarette ring around it and a dark limbal ring at its edge;
   the white is not paper white but warms and darkens toward the corners where the lids shade it. Drawn in
   the shader from the part's own unit-sphere position (it faces +z), one material per colour. */
const eyeMats = {};
function irisMat(color) {
  const key = 'iris' + color;
  if (eyeMats[key]) return eyeMats[key];
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.2 });
  m.onBeforeCompile = (sh) => {
    mmVary(sh, 'vEyeP', 'position');
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
        {
          float rho = length(vEyeP.xy);
          float ang = atan(vEyeP.y, vEyeP.x);
          // fibres: fine radial streaks with a coarser wander, as in a real stroma
          float fib = 0.5 + 0.5 * sin(ang * 46.0 + sin(ang * 7.0) * 2.0 + rho * 9.0);
          float fib2 = 0.5 + 0.5 * sin(ang * 19.0 - rho * 5.0);
          float collar = exp(-pow((rho - 0.42) / 0.08, 2.0));
          float limbal = smoothstep(0.74, 0.97, rho);
          float inner = 1.0 - smoothstep(0.2, 0.42, rho);
          diffuseColor.rgb *= (0.74 + 0.22 * fib + 0.12 * fib2) * (1.0 - limbal * 0.72) * (1.0 - inner * 0.22);
          diffuseColor.rgb += collar * 0.16 * vec3(1.0, 0.85, 0.55) * diffuseColor.rgb * 2.0;
        }`,
    );
  };
  m.customProgramCacheKey = () => 'mmIris';
  return (eyeMats[key] = m);
}
function scleraMat() {
  if (eyeMats.sclera) return eyeMats.sclera;
  const m = new THREE.MeshStandardMaterial({ color: '#f7f4ee', roughness: 0.18 });
  m.onBeforeCompile = (sh) => {
    mmVary(sh, 'vEyeP', 'position');
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
        {
          float side = 1.0 - smoothstep(0.15, 0.85, vEyeP.z);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.7, 0.68), side);
        }`,
    );
  };
  m.customProgramCacheKey = () => 'mmSclera';
  return (eyeMats.sclera = m);
}
function eyeball(parent, x, y, z, r, iris = '#5a3a20', slit = false) {
  const g = group(parent, x, y, z);
  part(SPHERE, scleraMat(), r, r, r, 0, 0, 0, g);
  part(SPHERE, irisMat(iris), r * 0.62, r * 0.62, r * 0.3, 0, 0, r * 0.78, g);
  part(
    SPHERE,
    pbr('#0c0a10', { rough: 0.1 }),
    slit ? r * 0.14 : r * 0.27, // a reptile's slit, or a round pupil as a real person's
    slit ? r * 0.5 : r * 0.27,
    r * 0.2,
    0,
    0,
    r * 0.92,
    g,
  );
  const hl = part(
    SPHERE,
    glow('#ffffff', 1.2),
    r * 0.12,
    r * 0.12,
    r * 0.06,
    r * 0.22,
    r * 0.25,
    r * 0.97,
    g,
  );
  hl.castShadow = false;
  return g;
}

/* ---------- Kiro (about 1.6 m) ---------- */
function makeKiro() {
  const root = group(),
    body = group(root, 0, 0.82, 0);
  const skin = pbr('#e9b48e', { rough: 0.55 }),
    hoodie = pbr('#5b45d6', { rough: 0.92 }),
    hoodieD = pbr('#4532a8', { rough: 0.95 }),
    stripe = pbr('#ff8a2a', { rough: 0.9 }),
    jeans = pbr('#2d4678', { rough: 0.95 }),
    shoe = pbr('#f2f2f2', { rough: 0.5 }),
    sole = pbr('#2b2b30', { rough: 0.8 }),
    hair = pbr('#4a2c1a', { rough: 0.75, flatShading: true }),
    dark = pbr('#2a1a14', { rough: 0.8 });
  part(SPHERE, jeans, 0.19, 0.12, 0.13, 0, 0.02, 0, body);
  const torso = new THREE.Mesh(caps(0.19, 0.56), hoodie);
  torso.position.y = 0.3;
  torso.scale.set(1.25, 1, 0.78);
  torso.castShadow = torso.receiveShadow = true;
  body.add(torso);
  part(CYL, stripe, 0.238, 0.07, 0.15, 0, 0.34, 0, body);
  part(BOX, hoodieD, 0.26, 0.12, 0.04, 0, 0.12, 0.13, body); // front pocket
  part(SPHERE, hoodieD, 0.2, 0.1, 0.12, 0, 0.53, -0.1, body); // hood
  for (const s of [-1, 1]) part(CYL, shoe, 0.008, 0.14, 0.008, s * 0.05, 0.43, 0.15, body);
  part(CYL, skin, 0.06, 0.1, 0.06, 0, 0.6, 0, body);
  const head = group(body, 0, 0.8, 0);
  part(SPHERE, skin, 0.2, 0.22, 0.2, 0, 0, 0, head);
  part(SPHERE, skin, 0.15, 0.11, 0.14, 0, -0.1, 0.04, head); // chin and cheeks
  for (const s of [-1, 1]) part(SPHERE, skin, 0.035, 0.06, 0.03, s * 0.2, -0.01, 0, head);
  part(SPHERE, skin, 0.03, 0.035, 0.035, 0, -0.03, 0.2, head); // nose
  eyeball(head, -0.07, 0.03, 0.155, 0.045, '#6a4426');
  eyeball(head, 0.07, 0.03, 0.155, 0.045, '#6a4426');
  for (const s of [-1, 1])
    part(BOX, dark, 0.07, 0.015, 0.02, s * 0.07, 0.09, 0.19, head).rotation.z = s * -0.15;
  part(BOX, pbr('#9a4a3a', { rough: 0.6 }), 0.07, 0.012, 0.02, 0, -0.1, 0.19, head); // mouth
  part(SPHERE, hair, 0.215, 0.17, 0.215, 0, 0.08, -0.02, head);
  const spikes = [];
  for (let i = 0; i < 9; i++) {
    const a = -0.9 + (i % 5) * 0.45,
      back = i >= 5;
    const c = part(
      CONE,
      hair,
      0.09,
      0.26,
      0.09,
      Math.sin(a) * 0.14,
      0.2 - (back ? 0.05 : 0),
      (back ? -0.12 : 0.06) + Math.cos(a) * 0.02,
      head,
    );
    c.rotation.set(back ? -1.2 : 0.5, 0, -a * 0.6);
    spikes.push(c);
  }
  const armL = limb2(body, -0.27, 0.48, 0, 0.07, 0.28, 0.062, 0.26, hoodie, hoodie, 'elbow'),
    armR = limb2(body, 0.27, 0.48, 0, 0.07, 0.28, 0.062, 0.26, hoodie, hoodie, 'elbow');
  for (const a of [armL, armR]) {
    part(SPHERE, skin, 0.055, 0.075, 0.045, 0, -0.03, 0, a.end);
    part(SPHERE, skin, 0.022, 0.04, 0.022, a === armL ? 0.04 : -0.04, 0.0, 0.03, a.end);
  }
  // the Morphband on the left wrist
  const band = part(
    CYL,
    pbr('#ff7a1a', { rough: 0.35, metal: 0.2 }),
    0.075,
    0.08,
    0.075,
    0,
    -0.19,
    0,
    armL.elbow,
  );
  part(CYL, pbr('#3a3a44', { rough: 0.3, metal: 0.8 }), 0.078, 0.02, 0.078, 0, -0.15, 0, armL.elbow);
  const crystal = new THREE.MeshStandardMaterial({
    color: '#000',
    emissive: '#3cf0ff',
    emissiveIntensity: 2,
  });
  const hex = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 6), crystal);
  hex.rotation.z = Math.PI / 2;
  hex.position.set(-0.075, -0.19, 0);
  armL.elbow.add(hex);
  const legL = limb2(root, -0.1, 0.82, 0, 0.085, 0.42, 0.072, 0.38, jeans, jeans, 'knee'),
    legR = limb2(root, 0.1, 0.82, 0, 0.085, 0.42, 0.072, 0.38, jeans, jeans, 'knee');
  for (const l of [legL, legR]) {
    const sh = new THREE.Mesh(caps(0.065, 0.26), shoe);
    sh.rotation.x = Math.PI / 2;
    sh.position.set(0, 0.0, 0.05);
    sh.castShadow = true;
    l.end.add(sh);
    part(BOX, sole, 0.12, 0.03, 0.26, 0, -0.055, 0.05, l.end);
    l.foot = l.end;
  }
  return { root, body, head, armL, armR, legL, legR, band, crystal, hip: 0.82 };
}

/* Magmaw's hide: rough, dark volcanic rock split by a network of glowing lava cracks (3D Voronoi edges in
   the part's own metres, so the cracks move with the body and keep one size across parts). It was a plain
   dark red-brown that crushed to a black blob from the front. */
/* Shared GLSL: a 3D cell (Voronoi) field. mmCrackEdge is 0 on a seam between cells and grows toward each
   cell's middle; the lava cracks and the reptile scales are both drawn from it. */
const MM_VORONOI = `
        vec3 mmHash3(vec3 p) {
          p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
          return fract(sin(p) * 43758.5453);
        }
        float mmCrackEdge(vec3 x) {
          vec3 n = floor(x), f = fract(x);
          float d1 = 8.0, d2 = 8.0;
          for (int k = -1; k <= 1; k++)
            for (int j = -1; j <= 1; j++)
              for (int i = -1; i <= 1; i++) {
                vec3 g = vec3(float(i), float(j), float(k));
                vec3 r = g + mmHash3(n + g) - f;
                float d = dot(r, r);
                if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
              }
          return sqrt(d2) - sqrt(d1);
        }`;
/* The part's own position in metres (its scale applied), so a pattern keeps its size on big and small parts. */
const MM_LOCAL_P = `vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz))`;
/* Pass a per-vertex vec3 (named name, computed by expr from the vertex's position) to the fragment shader. */
function mmVary(sh, name, expr) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 ${name};`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${name} = ${expr};`);
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <common>',
    `#include <common>\nvarying vec3 ${name};`,
  );
}

function lavaHideMat(color, rough) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, flatShading: true });
  m.onBeforeCompile = (sh) => {
    mmVary(sh, 'vCrackP', `position * ${MM_LOCAL_P}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${MM_VORONOI}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float mmE = mmCrackEdge(vCrackP * 6.5);
        // crack width wanders along each seam (a coarser cell field), so they read as torn rock, not tiles
        float mmV = mmHash3(floor(vCrackP * 2.2)).x;
        float mmT = 0.008 + 0.022 * mmV;
        float mmW = max(fwidth(mmE), 0.003);
        float mmCrack = 1.0 - smoothstep(mmT, mmT + mmW * 1.5 + 0.012, mmE);
        float mmRim = 1.0 - smoothstep(0.0, 0.14, mmE);
        diffuseColor.rgb *= 1.0 - mmRim * 0.5;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += mix(vec3(0.9, 0.12, 0.01), vec3(1.0, 0.38, 0.04), mmCrack) * mmCrack * 1.5
          + vec3(0.45, 0.05, 0.0) * mmRim * 0.18;`,
      );
  };
  m.customProgramCacheKey = () => 'lavaHide';
  return m;
}

/* Reptile skin, matched to a real giant tortoise: the hide is a pavement of small domed scales with dark
   grooves between them, each scale a slightly different shade, the grooves a touch rougher. Faded out with
   distance so it never shimmers. */
function scaleSkinMat(color, rough, density = 9, groove = 0.38) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough });
  m.onBeforeCompile = (sh) => {
    mmVary(sh, 'vScaleP', `position * ${MM_LOCAL_P}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nfloat mmGroove = 0.0;\n${MM_VORONOI}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 q = vScaleP * ${density.toFixed(1)};
          float e = mmCrackEdge(q);
          float w = max(fwidth(e), 0.002);
          float k = 1.0 - smoothstep(0.18, 0.45, w); // fade out when the scales get smaller than a pixel
          mmGroove = (1.0 - smoothstep(0.03, 0.03 + w * 1.5 + 0.07, e)) * k;
          float dome = smoothstep(0.08, 0.6, e) * k;
          float shade = (mmHash3(floor(q * 0.5 + 0.5)).x - 0.5) * 0.14 * k;
          diffuseColor.rgb *= (1.0 - mmGroove * ${groove.toFixed(2)}) * (1.0 - ${(groove * 0.16).toFixed(3)} + dome * ${(groove * 0.26).toFixed(3)} + shade);
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = min(1.0, roughnessFactor + mmGroove * 0.15);',
      );
  };
  m.customProgramCacheKey = () => 'scaleSkin' + density + '/' + groove;
  return m;
}

/* ---------- Magmaw: lava crocodile (about 2.4 m) ---------- */
function makeMagmaw() {
  const root = group(),
    body = group(root, 0, 1.05, 0);
  const hide = lavaHideMat('#4a3833', 0.86),
    hideD = pbr('#2b211e', { rough: 0.9, flatShading: true }),
    belly = pbr('#d69a5c', { rough: 0.6 }),
    lava = glow('#ff5a0a', 3),
    lavaY = glow('#ffb020', 2.6),
    tooth = pbr('#fff4dc', { rough: 0.3 });
  part(SPHERE, hide, 0.45, 0.32, 0.36, 0, 0.05, 0, body);
  const torso = new THREE.Mesh(caps(0.52, 1.35), hide);
  torso.position.set(0, 0.72, 0.02);
  torso.scale.set(1.15, 1, 0.85);
  torso.rotation.x = 0.12;
  torso.castShadow = torso.receiveShadow = true;
  body.add(torso);
  for (let i = 0; i < 5; i++)
    part(
      BOX,
      belly,
      0.52 - Math.abs(i - 2) * 0.06,
      0.16,
      0.08,
      0,
      0.28 + i * 0.19,
      0.42 + Math.sin(i * 0.7) * 0.02,
      body,
    );
  // back ridges with glowing lava between them
  for (let i = 0; i < 7; i++) {
    const y = 0.15 + i * 0.2;
    const sp = part(CONE, hideD, 0.11, 0.28, 0.11, 0, y, -0.46 + i * 0.02, body);
    sp.rotation.x = -0.9;
    part(
      BOX,
      i % 2 ? lavaY : lava,
      0.4 - i * 0.03,
      0.025,
      0.05,
      0,
      y + 0.1,
      -0.45 + i * 0.02,
      body,
    ).castShadow = false;
  }
  for (const s of [-1, 1]) part(BOX, lava, 0.025, 0.5, 0.05, s * 0.38, 0.8, -0.3, body).rotation.z = s * 0.3;
  const head = group(body, 0, 1.42, 0.32);
  part(SPHERE, hide, 0.3, 0.24, 0.32, 0, 0.02, 0, head);
  const snout = new THREE.Mesh(caps(0.17, 0.8), hide);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.02, 0.45);
  snout.scale.set(1.2, 1, 0.75);
  snout.castShadow = true;
  head.add(snout);
  for (const s of [-1, 1]) {
    part(SPHERE, hideD, 0.035, 0.03, 0.04, s * 0.07, 0.07, 0.8, head); // nostrils
    part(SPHERE, hide, 0.12, 0.09, 0.12, s * 0.15, 0.17, 0.08, head); // eye bumps
    eyeball(head, s * 0.15, 0.2, 0.14, 0.07, '#ffb020', true);
    part(BOX, hideD, 0.14, 0.035, 0.06, s * 0.15, 0.27, 0.15, head).rotation.z = s * 0.3;
  }
  const jaw = group(head, 0, -0.13, 0.02);
  const jm = new THREE.Mesh(caps(0.14, 0.78), belly);
  jm.rotation.x = Math.PI / 2;
  jm.position.set(0, -0.02, 0.38);
  jm.scale.set(1.25, 1, 0.55);
  jm.castShadow = true;
  jaw.add(jm);
  part(BOX, glow('#ff7a20', 1.4), 0.26, 0.02, 0.6, 0, 0.04, 0.4, jaw).castShadow = false; // fiery mouth
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const t = part(CONE, tooth, 0.03, 0.09, 0.03, s * 0.16, -0.12, 0.25 + i * 0.12, head);
      t.rotation.x = Math.PI;
      part(CONE, tooth, 0.025, 0.07, 0.025, s * 0.14, 0.06, 0.25 + i * 0.12, jaw);
    }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = limb2(body, s * 0.72, 1.12, 0.05, 0.2, 0.55, 0.21, 0.5, hide, hide, 'elbow');
    part(SPHERE, hide, 0.3, 0.28, 0.3, 0, 0, 0, a); // shoulder
    part(CYL, lava, 0.215, 0.05, 0.215, 0, -0.2, 0, a.elbow).castShadow = false;
    part(DODECA, hideD, 0.25, 0.23, 0.25, 0, -0.05, 0.03, a.end); // fist
    for (let k = -1; k <= 1; k++)
      part(SPHERE, lavaY, 0.05, 0.05, 0.05, k * 0.1, -0.02, 0.24, a.end).castShadow = false;
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = limb2(root, s * 0.36, 1.05, 0, 0.22, 0.58, 0.18, 0.47, hide, hide, 'knee');
    part(BOX, hideD, 0.36, 0.12, 0.5, 0, -0.02, 0.1, l.end);
    for (let k = -1; k <= 1; k++)
      part(CONE, tooth, 0.04, 0.12, 0.04, k * 0.11, -0.03, 0.38, l.end).rotation.x = Math.PI / 2;
    legs.push(l);
  }
  // tail: a chain of segments that sway and lag behind
  const tail = group(body, 0, 0.2, -0.42);
  const tailSegs = [];
  let parent = tail;
  for (let i = 0; i < 5; i++) {
    const g = group(parent, 0, 0, i ? -0.38 : 0);
    const r = 0.3 - i * 0.05;
    const m = new THREE.Mesh(caps(r, 0.5), hide);
    m.rotation.x = Math.PI / 2 + 0.15;
    m.position.set(0, -0.03, -0.2);
    m.castShadow = true;
    g.add(m);
    if (i < 4) part(BOX, lava, r * 0.8, 0.025, 0.05, 0, r * 0.75, -0.2, g).castShadow = false;
    tailSegs.push(g);
    parent = g;
  }
  part(SPHERE, lavaY, 0.1, 0.1, 0.16, 0, -0.04, -0.48, tailSegs[4]).castShadow = false;
  return {
    root,
    body,
    head,
    jaw,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    tail,
    tailSegs,
    hip: 1.05,
  };
}

/* ---------- Zippit: lightning gecko (about 1.2 m) ---------- */
function makeZippit() {
  const root = group(),
    body = group(root, 0, 0.6, 0);
  // a real gecko's hide is a fine pavement of tiny granular scales with a satin sheen (matched to a day gecko)
  const skin = scaleSkinMat('#ffcf1f', 0.42, 60, 0.16),
    skinD = scaleSkinMat('#e0a810', 0.46, 48, 0.18),
    stripe = pbr('#2459e6', { rough: 0.35 }),
    bolt = glow('#7fe9ff', 3),
    pad = pbr('#ffe98a', { rough: 0.4 });
  const torso = new THREE.Mesh(caps(0.18, 0.6), skin);
  torso.position.set(0, 0.25, 0.02);
  torso.rotation.x = 0.45;
  torso.scale.set(1, 1, 1.05);
  torso.castShadow = true;
  body.add(torso);
  part(SPHERE, pad, 0.13, 0.2, 0.08, 0, 0.2, 0.13, body);
  for (let i = 0; i < 3; i++) {
    const b = part(CYL, stripe, 0.185, 0.045, 0.19, 0, 0.12 + i * 0.13, 0.0 - i * 0.05, body);
    b.rotation.x = 0.45;
    part(BOX, bolt, 0.03, 0.12, 0.02, 0, 0.16 + i * 0.13, -0.17 + i * 0.0, body).rotation.z =
      i % 2 ? 0.5 : -0.5;
  }
  const head = group(body, 0, 0.6, 0.26);
  part(SPHERE, skin, 0.24, 0.2, 0.26, 0, 0, 0, head);
  part(SPHERE, skin, 0.17, 0.12, 0.18, 0, -0.06, 0.17, head); // snout
  part(BOX, pbr('#6a2a1a', { rough: 0.5 }), 0.2, 0.012, 0.02, 0, -0.08, 0.31, head).rotation.x = 0.2; // smile
  for (const s of [-1, 1]) {
    part(SPHERE, skinD, 0.11, 0.11, 0.11, s * 0.15, 0.06, 0.09, head);
    eyeball(head, s * 0.16, 0.07, 0.12, 0.085, '#9ae62a', true);
    const f = part(CONE, bolt, 0.035, 0.2, 0.035, s * 0.1, 0.2, -0.1, head);
    f.rotation.set(-0.8, 0, s * -0.5);
    f.castShadow = false;
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = limb2(body, s * 0.2, 0.42, 0.16, 0.045, 0.2, 0.04, 0.19, skin, skin, 'elbow');
    for (let i = -1; i <= 1; i++) part(SPHERE, pad, 0.025, 0.025, 0.025, i * 0.035, -0.03, 0.03, a.end);
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = limb2(root, s * 0.14, 0.6, -0.05, 0.07, 0.3, 0.055, 0.29, skin, skin, 'knee');
    part(BOX, skinD, 0.11, 0.04, 0.18, 0, -0.01, 0.06, l.end);
    for (let i = -1; i <= 1; i++) part(SPHERE, pad, 0.03, 0.025, 0.03, i * 0.045, -0.01, 0.16, l.end);
    legs.push(l);
  }
  // long tail ending in a lightning bolt
  const tail = group(body, 0, 0.05, -0.2);
  const segs = [];
  let parent = tail;
  for (let i = 0; i < 5; i++) {
    const g = group(parent, 0, 0, i ? -0.24 : 0);
    const r = 0.11 - i * 0.017;
    const m = new THREE.Mesh(caps(r, 0.32), i % 2 ? stripe : skin);
    m.rotation.x = Math.PI / 2 - 0.2;
    m.position.z = -0.14;
    m.castShadow = true;
    g.add(m);
    segs.push(g);
    parent = g;
  }
  const tip = group(segs[4], 0, 0.06, -0.3);
  part(BOX, bolt, 0.05, 0.26, 0.04, 0, 0.08, 0, tip).rotation.z = 0.6;
  part(BOX, bolt, 0.05, 0.26, 0.04, 0.07, -0.08, 0, tip).rotation.z = -0.6;
  return {
    root,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    tail,
    segs,
    hip: 0.6,
  };
}

/* ---------- Boulderback: rock tortoise (about 2.6 m) ---------- */
function makeBoulderback() {
  const root = group(),
    body = group(root, 0, 1.0, 0);
  const skin = scaleSkinMat('#6a9a6c', 0.78),
    skinD = scaleSkinMat('#4c7650', 0.82, 6), // the bigger plates on the fore legs
    shellM = pbr('#6e6a62', { rough: 0.9, flatShading: true }),
    rock = pbr('#8f949c', { rough: 0.95, flatShading: true }),
    moss = pbr('#5a8a3a', { rough: 1, flatShading: true }),
    plastron = pbr('#d6c58a', { rough: 0.7 }),
    nail = pbr('#f0ead8', { rough: 0.4 });
  const shell = group(body, 0, 0.8, -0.15);
  part(ICO, shellM, 1.1, 1.0, 1.0, 0, 0, -0.12, shell);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const r = part(
      DODECA,
      i % 4 ? rock : moss,
      rand(0.25, 0.38),
      rand(0.22, 0.32),
      rand(0.25, 0.38),
      Math.cos(a) * 0.75,
      0.5 + (i % 3) * 0.12,
      Math.sin(a) * 0.6 - 0.35,
      shell,
    );
    r.rotation.set(rand(0, 3), rand(0, 3), 0);
  }
  part(DODECA, rock, 0.5, 0.4, 0.5, 0, 0.95, -0.3, shell);
  part(DODECA, moss, 0.3, 0.12, 0.3, 0.2, 1.15, -0.2, shell);
  part(SPHERE, plastron, 0.82, 0.9, 0.32, 0, -0.05, 0.6, shell);
  for (let i = 0; i < 3; i++)
    part(
      BOX,
      pbr('#a8975e', { rough: 0.8 }),
      1.1,
      0.03,
      0.08,
      0,
      -0.35 + i * 0.35,
      0.88 - Math.abs(i - 1) * 0.04,
      shell,
    );
  const neck = new THREE.Mesh(caps(0.2, 0.5), skin);
  neck.position.set(0, 1.4, 0.62);
  neck.rotation.x = 0.9;
  neck.castShadow = true;
  body.add(neck);
  const head = group(body, 0, 1.58, 0.82);
  part(SPHERE, skin, 0.3, 0.27, 0.35, 0, 0, 0, head);
  const beak = part(CONE, pbr('#d9c47a', { rough: 0.4 }), 0.13, 0.22, 0.12, 0, -0.07, 0.36, head);
  beak.rotation.x = Math.PI / 2 + 0.3;
  for (const s of [-1, 1]) {
    eyeball(head, s * 0.17, 0.07, 0.2, 0.065, '#c27a1a');
    part(BOX, skinD, 0.16, 0.05, 0.08, s * 0.16, 0.15, 0.22, head).rotation.z = s * 0.25; // heavy brow
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = limb2(body, s * 1.0, 1.2, 0.25, 0.22, 0.48, 0.24, 0.46, skin, skin, 'elbow');
    part(DODECA, rock, 0.32, 0.28, 0.32, 0, -0.02, 0.03, a.end); // stone fist
    part(DODECA, rock, 0.2, 0.14, 0.2, s * 0.12, 0.05, 0, a); // shoulder rock
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = limb2(root, s * 0.52, 1.0, 0.1, 0.27, 0.52, 0.26, 0.46, skin, skinD, 'knee');
    part(CYL, skinD, 0.3, 0.12, 0.32, 0, -0.02, 0.04, l.end);
    for (let k = -1; k <= 1; k++) part(SPHERE, nail, 0.06, 0.05, 0.07, k * 0.13, -0.04, 0.3, l.end);
    legs.push(l);
  }
  return { root, body, head, shell, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1], hip: 1.0 };
}

const MODEL = {
  kiro: () => gfxBatchRig(makeKiro()),
  magmaw: () => gfxBatchRig(makeMagmaw()),
  zippit: () => gfxBatchRig(makeZippit()),
  boulderback: () => gfxBatchRig(makeBoulderback()),
};

/* ---------- Scrapbots: painted, dented metal robots ---------- */
// shared by every bot: glow() makes a new material per call, so each spawn added two more materials (a few
// hundred over a long session) and kept the tips from sharing state with each other
// the Shieldbot's shield: built once (each spawn made two shapes and a material that were never freed,
// as freeRig only frees shapes marked as the object's own: five Shieldbots left eight shapes behind)
const BOT_SHIELD_GEO = new THREE.CylinderGeometry(0.85, 0.85, 0.12, 6),
  BOT_SHIELD_IN_GEO = new THREE.CylinderGeometry(0.6, 0.6, 0.14, 6),
  BOT_SHIELD_IN_M = new THREE.MeshStandardMaterial({
    color: '#163a6a',
    emissive: '#2a8cff',
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
const BOT_ANTENNA_M = glow('#ffd23a', 2),
  BOT_ZAP_M = glow('#4cf2ff', 2.6);
function makeBot(type) {
  const root = group(),
    body = group(root, 0, 0.75, 0);
  const paint = pbr(type === 'zapper' ? '#3f6fbf' : type === 'shield' ? '#5f7f4f' : '#c8682a', {
      rough: 0.45,
      metal: 0.55,
    }),
    steel = pbr('#5c5a66', { rough: 0.35, metal: 0.9 }),
    dark = pbr('#24222c', { rough: 0.6, metal: 0.6 }),
    rivet = pbr('#c9c4d4', { rough: 0.3, metal: 1 }),
    eyeM = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ff1206', emissiveIntensity: 1.5 });
  const s = type === 'shield' ? 1.25 : 1,
    slim = type === 'zapper' ? 0.85 : 1;
  body.scale.setScalar(s);
  // barrel torso with panel rings, a chest plate and rivets
  part(CYL, paint, 0.36 * slim, 0.62, 0.3, 0, 0.36, 0, body);
  for (const y of [0.08, 0.64]) part(CYL, dark, 0.375 * slim, 0.05, 0.315, 0, y, 0, body);
  part(BOX, steel, 0.4 * slim, 0.28, 0.04, 0, 0.4, 0.3, body);
  for (const x of [-0.15, 0.15])
    for (const y of [0.3, 0.5]) part(SPHERE, rivet, 0.02, 0.02, 0.02, x * slim, y, 0.32, body);
  for (const x of [-0.12, 0.12]) part(CYL, steel, 0.05, 0.3, 0.05, x, 0.7, -0.25, body); // exhaust pipes
  const head = group(body, 0, 0.88, 0);
  part(SPHERE, paint, 0.27, 0.22, 0.25, 0, 0, 0, head);
  part(CYL, dark, 0.28, 0.08, 0.26, 0, -0.04, 0, head); // visor band
  const eyeBall = part(SPHERE, eyeM, 0.09, 0.09, 0.05, 0, -0.03, 0.25, head);
  eyeBall.castShadow = false;
  part(EYE_RING, steel, 0.1, 0.1, 0.1, 0, -0.03, 0.28, head).castShadow = false; // lens bezel
  part(CYL, dark, 0.015, 0.3, 0.015, 0.13, 0.3, -0.05, head);
  part(SPHERE, BOT_ANTENNA_M, 0.04, 0.04, 0.04, 0.13, 0.46, -0.05, head).castShadow = false;
  const arms = [];
  for (const sd of [-1, 1]) {
    const a = limb2(body, sd * 0.44 * slim, 0.55, 0, 0.06, 0.28, 0.055, 0.28, steel, paint, 'elbow');
    part(SPHERE, dark, 0.1, 0.1, 0.1, 0, 0, 0, a);
    part(SPHERE, dark, 0.07, 0.07, 0.07, 0, 0.27, 0, a.elbow);
    if (type === 'zapper' && sd === 1) {
      part(CYL, dark, 0.09, 0.3, 0.09, 0, -0.08, 0, a.end).castShadow = true;
      part(SPHERE, BOT_ZAP_M, 0.07, 0.07, 0.07, 0, -0.24, 0, a.end).castShadow = false;
    } else {
      part(BOX, steel, 0.16, 0.08, 0.14, 0, 0, 0, a.end);
      part(BOX, steel, 0.04, 0.14, 0.05, -0.05, -0.1, 0.03, a.end);
      part(BOX, steel, 0.04, 0.14, 0.05, 0.05, -0.1, 0.03, a.end);
    }
    arms.push(a);
  }
  const legs = [];
  for (const sd of [-1, 1]) {
    const l = limb2(
      root,
      sd * 0.2 * s,
      0.75 * s,
      0,
      0.07 * s,
      0.38 * s,
      0.06 * s,
      0.36 * s,
      steel,
      dark,
      'knee',
    );
    part(SPHERE, dark, 0.08 * s, 0.08 * s, 0.08 * s, 0, 0.36 * s, 0, l.knee);
    part(BOX, paint, 0.22 * s, 0.1 * s, 0.32 * s, 0, -0.02, 0.05 * s, l.end);
    legs.push(l);
  }
  let shield = null;
  if (type === 'shield') {
    shield = group(root, 0, 1.15, 0.78);
    const sh = new THREE.Mesh(BOT_SHIELD_GEO, pbr('#c8d6e8', { rough: 0.25, metal: 0.8 }));
    sh.rotation.x = Math.PI / 2;
    sh.castShadow = true;
    shield.add(sh);
    const inner = new THREE.Mesh(BOT_SHIELD_IN_GEO, BOT_SHIELD_IN_M);
    inner.rotation.x = Math.PI / 2;
    shield.add(inner);
  }
  return {
    root,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    eye: eyeBall,
    eyeM,
    shield,
    hip: 0.75 * s,
  };
}

/* ---------- Junk Titan (the boss, about 7 m) ---------- */
const gfxHazard = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f2c230';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#1c1a20';
  for (let i = -64; i < 128; i += 22) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 11, 0);
    g.lineTo(i + 75, 64);
    g.lineTo(i + 64, 64);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();
function makeTitan() {
  const root = group(),
    body = group(root, 0, 3.6, 0);
  const plate = pbr('#7a6a8c', { rough: 0.4, metal: 0.7 }),
    rust = pbr('#9a4f26', { rough: 0.95, metal: 0.2 }),
    dark = pbr('#26232e', { rough: 0.5, metal: 0.8 }),
    warn = pbr('#ffffff', { map: gfxHazard, rough: 0.6, metal: 0.3 }),
    patch = pbr('#5f7f8a', { rough: 0.6, metal: 0.5 });
  part(BOX, plate, 3.4, 2.6, 2.2, 0, 1.4, 0, body);
  part(BOX, warn, 3.6, 0.5, 2.4, 0, 0.1, 0, body);
  part(BOX, rust, 1.2, 0.9, 0.3, -1, 2.3, 1.05, body).rotation.z = 0.2;
  part(BOX, patch, 0.9, 0.7, 0.3, 1.1, 0.8, 1.1, body).rotation.z = -0.15;
  for (let i = 0; i < 10; i++)
    part(SPHERE, dark, 0.06, 0.06, 0.06, -1.5 + (i % 5) * 0.75, i < 5 ? 2.6 : 0.5, 1.11, body);
  for (const sx of [-1, 1]) part(CYL, dark, 0.18, 1.2, 0.18, sx * 1.2, 2.9, -0.9, body).rotation.x = -0.3; // smokestacks
  const coreM = new THREE.MeshStandardMaterial({
    color: '#000',
    emissive: '#3cf0ff',
    emissiveIntensity: 1.6,
  });
  const core = part(SPHERE, coreM, 0.55, 0.55, 0.3, 0, 1.4, 1.12, body);
  part(new THREE.TorusGeometry(0.62, 0.12, 8, 24), dark, 1, 1, 1, 0, 1.4, 1.1, body);
  const head = group(body, 0, 3.05, 0.2);
  part(BOX, plate, 1.4, 0.9, 1.2, 0, 0, 0, head);
  part(BOX, dark, 1.5, 0.2, 1.3, 0, 0.45, 0, head);
  const visorM = new THREE.MeshStandardMaterial({
    color: '#000',
    emissive: '#ff2a2a',
    emissiveIntensity: 2.4,
  });
  part(BOX, visorM, 1.1, 0.22, 0.1, 0, 0.05, 0.62, head).castShadow = false;
  part(CYL, dark, 0.05, 0.8, 0.05, 0.45, 0.8, -0.2, head);
  part(SPHERE, glow('#ff3a3a', 2), 0.1, 0.1, 0.1, 0.45, 1.2, -0.2, head).castShadow = false;
  // shoulder missile pods
  const pods = [];
  for (const s of [-1, 1]) {
    const p = group(body, s * 1.6, 2.95, -0.2);
    part(BOX, dark, 0.9, 0.7, 1.1, 0, 0, 0, p);
    for (let i = 0; i < 4; i++)
      part(CYL, warn, 0.12, 0.2, 0.12, -0.2 + (i % 2) * 0.4, 0.36, -0.25 + Math.floor(i / 2) * 0.5, p);
    pods.push(p);
  }
  const arms = [];
  for (const s of [-1, 1]) {
    const a = group(body, s * 2.1, 2.4, 0);
    part(SPHERE, rust, 0.6, 0.6, 0.6, 0, 0, 0, a);
    part(CYL, steelTitan(), 0.25, 1.6, 0.25, 0, -1, 0, a);
    part(BOX, plate, 1.1, 1.1, 1.1, 0, -2.1, 0.1, a);
    part(BOX, warn, 1.14, 0.2, 1.14, 0, -1.7, 0.1, a);
    arms.push(a);
  }
  const legs = [];
  for (const s of [-1, 1]) {
    const l = group(root, s * 1.0, 3.6, 0);
    part(CYL, steelTitan(), 0.35, 2.2, 0.35, 0, -1.4, 0, l);
    part(BOX, plate, 1.0, 0.9, 1.0, 0, -1.7, 0.1, l);
    part(BOX, rust, 1.3, 0.6, 1.8, 0, -3.3, 0.25, l);
    legs.push(l);
  }
  return {
    root,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    core,
    coreM,
    visorM,
    pods,
    hip: 3.6,
  };
}
function steelTitan() {
  return pbr('#4a4854', { rough: 0.3, metal: 0.95 });
}
