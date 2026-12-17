// The visible city, built from the layout: facades with a window shader (lit apartments and offices,
// storefronts, curtain-wall towers), wet streets with markings, sidewalks and plazas, street lamps with
// light pools, parked cars, buses, trees, rooftop clutter, neon signs with made-up brands, and the
// mission objectives (relay pylons, the evac transport). Static geometry is merged by material and
// repeated things are instanced, so the whole city is a few dozen draw calls.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROP_TYPES, ROAD_POS } from './city-layout.js';

const PAINTS = [
  0x0d0f12, 0xd4d4d0, 0x868b91, 0x464b51, 0x1a2842, 0x5a0f12, 0x22352a, 0x5f6366, 0x9c9a92, 0x10202f,
  0x6e1812, 0x2a2a2e,
];
const BRANDS = [
  ['NOVA', '#ff3d7f'],
  ['KAIJU RAMEN', '#ffb02e'],
  ['HELIX', '#3fd8ff'],
  ['OPEN 24H', '#ff4040'],
  ['BLUE ORBIT', '#4f8bff'],
  ['VEGA HOTEL', '#ff6ad5'],
  ['LUMEN', '#7dffb3'],
  ['ATLAS BANK', '#e8f1ff'],
];

export function buildCity(engine, layout) {
  const { scene, mats, quality } = engine;
  const group = new THREE.Group();
  group.name = 'city';
  scene.add(group);
  const hi = quality === 'high';
  const shadowProps = quality !== 'low';
  const uTime = { value: 0 };

  // ----------------------------------------------------------------------------------- ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2),
    mats.get('asphalt', { world: 7 }),
  );
  ground.receiveShadow = true;
  group.add(ground);

  // sidewalks: block slabs, plus plazas/parking overlays
  const slabGeos = [];
  const plazaGeos = [];
  for (const b of layout.blocks) {
    const g = new THREE.BoxGeometry(b.w, layout.curb, b.d);
    g.translate(b.x, layout.curb / 2, b.z);
    slabGeos.push(g);
    for (const lot of b.lots) {
      if (lot.use === 'building') continue;
      const p = new THREE.PlaneGeometry(lot.w, lot.d).rotateX(-Math.PI / 2);
      p.translate(lot.x, layout.curb + 0.01, lot.z);
      plazaGeos.push(p);
    }
  }
  // the edge of the playable city: a sidewalk ring
  const slabs = new THREE.Mesh(
    mergeGeometries(slabGeos),
    mats.get('pavement', { world: 2, color: 0x8c8884 }),
  );
  slabs.receiveShadow = true;
  group.add(slabs);
  if (plazaGeos.length) {
    const plazas = new THREE.Mesh(
      mergeGeometries(plazaGeos),
      mats.get('concreteFloor', { world: 4, color: 0x6e6c6a }),
    );
    plazas.receiveShadow = true;
    group.add(plazas);
  }

  // ----------------------------------------------------------------------------------- road markings
  const white = [];
  const yellow = [];
  const quad = (arr, x, z, w, d) => {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    g.translate(x, 0.012, z);
    arr.push(g);
  };
  const nearCross = (c, pad) => ROAD_POS.some((p) => Math.abs(c - p) < (p === 0 ? 10 : 7) + pad);
  const half = layout.size / 2;
  for (const r of layout.roads) {
    const along = r.dir === 'z';
    const w = along ? r.w : r.d;
    const c = along ? r.x : r.z;
    const lanes = r.lanes;
    for (let s = -half; s < half; s += 1) {
      if (nearCross(s, 3)) continue;
      // centre: double yellow on avenues, dashed yellow elsewhere
      if (lanes >= 6) {
        if (along) {
          quad(yellow, c - 0.18, s + 0.5, 0.12, 1);
          quad(yellow, c + 0.18, s + 0.5, 0.12, 1);
        } else {
          quad(yellow, s + 0.5, c - 0.18, 1, 0.12);
          quad(yellow, s + 0.5, c + 0.18, 1, 0.12);
        }
      } else if (((s % 9) + 9) % 9 < 3) {
        if (along) quad(yellow, c, s + 0.5, 0.14, 1);
        else quad(yellow, s + 0.5, c, 1, 0.14);
      }
      // lane dividers (dashed white)
      if (((s % 10) + 10) % 10 < 3) {
        const laneW = w / lanes;
        for (let k = 1; k < lanes; k++) {
          if (k === lanes / 2) continue;
          const o = -w / 2 + k * laneW;
          if (along) quad(white, c + o, s + 0.5, 0.13, 1);
          else quad(white, s + 0.5, c + o, 1, 0.13);
        }
      }
    }
    // crosswalks and stop lines at every crossing
    for (const p of ROAD_POS) {
      const cw = (p === 0 ? 20 : 14) / 2;
      for (const side of [-1, 1]) {
        const at = p + side * (cw + 2.2);
        for (let k = -w / 2 + 0.6; k < w / 2 - 0.4; k += 1.1) {
          if (along) quad(white, c + k, at, 0.55, 3.2);
          else quad(white, at, c + k, 3.2, 0.55);
        }
        const stop = p + side * (cw + 4.3);
        if (along) quad(white, c + (side > 0 ? 1 : -1) * w * 0.25, stop, w * 0.48, 0.4);
        else quad(white, stop, c + (side > 0 ? -1 : 1) * w * 0.25, 0.4, w * 0.48);
      }
    }
  }
  const paintMat = (name) => {
    const m = mats.get(name).clone();
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.roughness = 0.6;
    return m;
  };
  const markW = new THREE.Mesh(mergeGeometries(white), paintMat('roadPaint'));
  const markY = new THREE.Mesh(mergeGeometries(yellow), paintMat('roadPaintYellow'));
  markW.receiveShadow = markY.receiveShadow = true;
  group.add(markW, markY);
  white.concat(yellow).forEach((g) => g.dispose());

  // ----------------------------------------------------------------------------------- buildings
  const STYLE = {
    glass: {
      tex: 'concrete',
      tile: 3,
      tint: [0.16, 0.18, 0.21],
      win: [0.04, 0.96, 0.12, 0.96],
      col: 1.6,
      lit: 0.22,
      rough: 0.8,
    },
    office: {
      tex: 'concrete',
      tile: 3.5,
      tint: [0.55, 0.56, 0.58],
      win: [0.1, 0.9, 0.22, 0.86],
      col: 2.4,
      lit: 0.3,
      rough: 1,
    },
    brick: {
      tex: 'brick',
      tile: 2.6,
      tint: [0.62, 0.52, 0.46],
      win: [0.27, 0.73, 0.22, 0.8],
      col: 3.2,
      lit: 0.42,
      rough: 1,
    },
    concrete: {
      tex: 'concrete',
      tile: 4,
      tint: [0.48, 0.47, 0.45],
      win: [0.18, 0.82, 0.25, 0.82],
      col: 3,
      lit: 0.36,
      rough: 1,
    },
    warehouse: {
      tex: 'metalSheet',
      tile: 3,
      tint: [0.42, 0.44, 0.45],
      win: [0.3, 0.7, 0.55, 0.85],
      col: 6,
      lit: 0.12,
      rough: 1,
    },
  };
  const byStyle = {};
  const ledges = [];
  for (const b of layout.buildings) {
    const st = STYLE[b.style] || STYLE.concrete;
    const list = (byStyle[b.style] ||= []);
    const seed = (b.id * 7.31) % 97;
    const lit = st.lit * (0.6 + ((b.id * 37) % 10) / 12);
    for (const t of b.tiers) {
      const h = t.y1 - t.y0;
      if (h <= 0.05) continue;
      const g = new THREE.BoxGeometry(t.w, h, t.d);
      g.translate(t.x, t.y0 + h / 2, t.z);
      const n = g.attributes.position.count;
      const A = new Float32Array(n * 4);
      const B = new Float32Array(n * 4);
      const I = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        A.set([t.x - t.w / 2, t.z - t.d / 2, t.w, t.d], i * 4);
        B.set([t.y0, t.y1, b.floorH || 3.6, st.col], i * 4);
        I.set([seed, lit, t.crown ? 1 : 0, b.style === 'warehouse' ? 1 : 0], i * 4);
      }
      g.setAttribute('aTierA', new THREE.BufferAttribute(A, 4));
      g.setAttribute('aTierB', new THREE.BufferAttribute(B, 4));
      g.setAttribute('aInfo', new THREE.BufferAttribute(I, 4));
      g.deleteAttribute('uv');
      list.push(g);
      // cornice / parapet ledge at the top of every tier (not on glass curtain walls)
      if (b.style !== 'glass' && b.style !== 'warehouse' && !t.crown) {
        const lg = new THREE.BoxGeometry(t.w + 0.5, 0.55, t.d + 0.5);
        lg.translate(t.x, t.y1 - 0.2, t.z);
        lg.deleteAttribute('uv');
        ledges.push(lg);
        if (h > 12) {
          const base = new THREE.BoxGeometry(t.w + 0.3, 0.35, t.d + 0.3);
          base.translate(t.x, t.y0 + Math.min(4.6, (b.floorH || 3.6) * 1.15), t.z);
          base.deleteAttribute('uv');
          ledges.push(base);
        }
      }
    }
  }
  const buildingMeshes = [];
  for (const [style, geos] of Object.entries(byStyle)) {
    const st = STYLE[style] || STYLE.concrete;
    const mesh = new THREE.Mesh(mergeGeometries(geos), facadeMaterial(st, style));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    buildingMeshes.push(mesh);
    geos.forEach((g) => g.dispose());
  }
  if (ledges.length) {
    const lm = new THREE.Mesh(mergeGeometries(ledges), mats.get('concrete', { world: 2.5, color: 0x9a9a98 }));
    lm.castShadow = lm.receiveShadow = true;
    group.add(lm);
  }

  function facadeMaterial(st, style) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    const uniforms = {
      tDiff: { value: mats.texture(st.tex, 'diff') },
      tNor: { value: mats.texture(st.tex, 'nor') },
      tArm: { value: mats.texture(st.tex, 'arm') },
      uTint: { value: new THREE.Vector3(...st.tint) },
      uWin: { value: new THREE.Vector4(...st.win) },
      uTile: { value: st.tile },
      uTime: uTime,
      uGlass: { value: style === 'glass' ? 1 : 0 },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec4 aTierA; attribute vec4 aTierB; attribute vec4 aInfo;
          varying vec3 vWP; varying vec3 vWN; varying vec4 vTA; varying vec4 vTB; varying vec4 vInfo;`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);
          vTA = aTierA; vTB = aTierB; vInfo = aInfo;`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D tDiff; uniform sampler2D tNor; uniform sampler2D tArm;
          uniform vec3 uTint; uniform vec4 uWin; uniform float uTile; uniform float uTime; uniform float uGlass;
          varying vec3 vWP; varying vec3 vWN; varying vec4 vTA; varying vec4 vTB; varying vec4 vInfo;
          float fh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }`,
        )
        .replace(
          '#include <map_fragment>',
          `
          vec3 fN = normalize(vWN);
          bool roof = abs(fN.y) > 0.5;
          bool xFace = abs(fN.x) > 0.5;
          float faceW = xFace ? vTA.w : vTA.z;
          float u01 = xFace ? (vWP.z - vTA.y) / vTA.w : (vWP.x - vTA.x) / vTA.z;
          if (xFace && fN.x < 0.0) u01 = 1.0 - u01;
          if (!xFace && fN.z > 0.0) u01 = 1.0 - u01;
          vec2 tuv = roof ? vWP.xz / (uTile * 1.6) : vec2(u01 * faceW, vWP.y) / uTile;
          vec3 alb = texture2D(tDiff, tuv).rgb * uTint;
          vec3 arm = texture2D(tArm, tuv).rgb;
          vec3 nm = texture2D(tNor, tuv).xyz * 2.0 - 1.0;
          float fRough = clamp(arm.g * 1.05, 0.35, 1.0);
          float fMetal = 0.0;
          vec3 fEmis = vec3(0.0);
          float fNs = 1.0;
          if (roof) { alb *= 0.55; }
          else {
            float floorH = vTB.z;
            float y = vWP.y - vTB.x;
            float rows = floor((vTB.y - vTB.x) / floorH);
            float cols = max(1.0, floor(faceW / vTB.w + 0.5));
            vec2 cell = vec2(floor(u01 * cols), floor(y / floorH));
            vec2 f = vec2(fract(u01 * cols), fract(y / floorH));
            float faceId = xFace ? (fN.x > 0.0 ? 1.0 : 2.0) : (fN.z > 0.0 ? 3.0 : 4.0);
            float r1 = fh(cell + vInfo.x * 13.7 + faceId * 7.1);
            float r2 = fh(cell * 1.31 + vInfo.x + faceId);
            float r3 = fh(cell * 2.7 - vInfo.x * 3.3);
            bool ground = cell.y < 0.5 && vInfo.w < 0.5 && uGlass < 0.5;
            vec4 W = ground ? vec4(0.06, 0.94, 0.04, 0.78) : uWin;
            float edge = min(u01 * faceW, (1.0 - u01) * faceW);
            bool inWin = f.x > W.x && f.x < W.y && f.y > W.z && f.y < W.w && cell.y < rows && edge > 0.7;
            if (vInfo.w > 0.5 && cell.y < 0.5 && f.x > 0.15 && f.x < 0.85 && f.y < 0.75) {
              // warehouse roller doors
              alb = vec3(0.16) * (0.85 + 0.15 * step(0.5, fract(y * 6.0)));
              fRough = 0.6; fMetal = 0.7; fNs = 0.3;
            } else if (inWin) {
              vec2 wf = vec2((f.x - W.x) / (W.y - W.x), (f.y - W.z) / (W.w - W.z));
              float frame = step(0.04, wf.x) * step(wf.x, 0.96) * step(0.05, wf.y) * step(wf.y, 0.95);
              // mullions on wide glass
              float mull = uGlass > 0.5 ? step(0.03, abs(fract(wf.x * 2.0) - 0.5) * 2.0 - 0.0) : 1.0;
              float pane = frame * mull;
              alb = mix(vec3(0.05), vec3(0.03, 0.035, 0.04), pane);
              fRough = mix(0.5, 0.06, pane); fMetal = mix(0.6, 0.85, pane); fNs = 0.0;
              if (uGlass > 0.5 && f.y < 0.18) { alb = vec3(0.025, 0.03, 0.035); fRough = 0.3; }
              bool on = r1 < (ground ? 0.55 : vInfo.y);
              if (on && pane > 0.5) {
                vec3 warm = vec3(1.0, 0.62, 0.32);
                vec3 cool = vec3(0.7, 0.82, 1.0);
                vec3 lc = mix(warm, cool, step(0.62, r2));
                float k = (0.35 + 1.1 * r3) * (0.55 + 0.45 * smoothstep(0.0, 1.0, wf.y));
                if (r2 > 0.3 && r2 < 0.45) k *= 0.6 + 0.4 * step(0.5, fract(wf.y * 12.0)); // blinds
                if (r3 > 0.965) { lc = vec3(0.45, 0.6, 1.0); k *= 0.6 + 0.4 * sin(uTime * (6.0 + r1 * 20.0) + r2 * 9.0); } // TV
                if (ground) {
                  // a lit shop: warm or cool light, shelving silhouettes and a dark counter along the bottom
                  lc = mix(vec3(1.0, 0.84, 0.66), vec3(0.82, 0.9, 1.0), step(0.5, r2));
                  float shelf = 0.55 + 0.45 * step(0.12, abs(fract(wf.x * 4.0 + r1) - 0.5));
                  float rows2 = 0.8 + 0.2 * step(0.5, fract(wf.y * 5.0));
                  k = (0.55 + r3 * 0.45) * mix(shelf * rows2, 1.0, smoothstep(0.7, 0.95, wf.y));
                  k *= mix(0.25, 1.0, smoothstep(0.18, 0.26, wf.y));
                }
                // a darker interior band at the back of the room fakes depth
                k *= 0.75 + 0.25 * smoothstep(0.0, 0.25, min(wf.x, 1.0 - wf.x));
                fEmis = lc * k;
                alb *= 0.3;
              }
            } else if (uGlass > 0.5) {
              alb *= 0.9; fRough = 0.45; fMetal = 0.6;
            }
            // floor slab line
            if (uGlass < 0.5 && !inWin && f.y < 0.04 && cell.y > 0.5) alb *= 0.7;
            // crown light band
            if (vInfo.z > 0.5 && vWP.y > vTB.y - 1.2) fEmis += vec3(0.6, 0.8, 1.0) * 2.5;
            // grime: darker near the ground and streaks under windows
            alb *= mix(0.65, 1.0, smoothstep(0.0, 6.0, vWP.y));
          }
          vec4 diffuseColor = vec4(alb, 1.0);
          `,
        )
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', '')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
        .replace(
          '#include <normal_fragment_maps>',
          `{
            vec3 T = roof ? vec3(1.0, 0.0, 0.0) : (xFace ? vec3(0.0, 0.0, -sign(fN.x)) : vec3(sign(fN.z), 0.0, 0.0));
            vec3 Bt = roof ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
            vec3 wn = normalize(T * nm.x * fNs + Bt * nm.y * fNs + fN * nm.z);
            normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
          }`,
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = fEmis;');
    };
    m.customProgramCacheKey = () => 'ss-facade';
    return m;
  }

  // ----------------------------------------------------------------------------------- instanced props
  const propSlots = new Map(); // propId → [{mesh, index}]
  const propBase = new Map(); // propId → {x,y,z,yaw,scale}
  const instanced = [];
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();

  function propMatrix(p, out, s = 1, extra) {
    _e.set(extra?.pitch || 0, p.yaw || 0, extra?.roll || 0, 'YXZ');
    _q.setFromEuler(_e);
    _s.set(p.sx || s, p.sy || s, p.sz || s);
    out.compose(_p.set(p.x, p.y, p.z), _q, _s);
    return out;
  }

  // Props are batched per city block, not across the whole city: a batch that spans
  // the city is always on screen, so every car and lamp was drawn every frame (~900k triangles on phones).
  // a 3 x 3 grid over the city: few enough extra draw calls, while most of the city is culled
  let ext = 1;
  for (const p of layout.props) ext = Math.max(ext, Math.abs(p.x), Math.abs(p.z));
  const BLOCK = (2 * ext + 1) / 3;
  function byBlock(list) {
    const cells = new Map();
    for (const p of list) {
      const k = Math.floor((p.x + ext) / BLOCK) + ',' + Math.floor((p.z + ext) / BLOCK);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    }
    return [...cells.values()];
  }

  /** parts: [{geo, mat, shadow?, color?: (prop) → hex}] in prop-local space (yaw 0 faces -Z, feet at y 0). */
  function instance(list, parts, { castShadow = shadowProps, track = false, scaleOf } = {}) {
    if (!list.length) return;
    for (const part of parts)
      for (const block of byBlock(list)) instanceBlock(block, part, castShadow, track, scaleOf);
  }
  function instanceBlock(list, part, castShadow, track, scaleOf) {
    {
      const mesh = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      mesh.castShadow = castShadow && part.shadow !== false;
      mesh.receiveShadow = part.receive !== false;
      list.forEach((p, i) => {
        const sc = scaleOf ? scaleOf(p) : null;
        mesh.setMatrixAt(i, propMatrix(sc ? { ...p, ...sc } : p, _m));
        if (part.color) mesh.setColorAt(i, new THREE.Color(part.color(p)));
        if (track) {
          if (!propSlots.has(p.id)) propSlots.set(p.id, []);
          propSlots.get(p.id).push({ mesh, index: i });
          propBase.set(p.id, { ...p, ...(sc || {}) });
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      instanced.push(mesh);
    }
  }

  const byType = {};
  for (const p of layout.props) (byType[p.type] ||= []).push(p);

  const M = {
    gun: mats.get('gunmetal'),
    rubber: mats.get('rubber'),
    chrome: mats.get('chrome'),
    plastic: mats.get('darkPlastic'),
    concrete: mats.get('concrete', { repeat: [1, 1] }),
    paint: mats.carPaint(0xffffff),
    // tinted glass: darker than any paint so the windows read as windows (at 1.6 it mirrored the grey night
    // sky and the cabin looked like a matte grey lump)
    carGlass: new THREE.MeshStandardMaterial({
      color: 0x05070a,
      roughness: 0.05,
      metalness: 0.8,
      envMapIntensity: 0.85,
    }),
    head: new THREE.MeshStandardMaterial({
      color: 0x9a9a94,
      emissive: 0xfff1dc,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    }),
    tail: new THREE.MeshStandardMaterial({
      color: 0x400606,
      emissive: 0xff1508,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    }),
    bark: new THREE.MeshStandardMaterial({ color: 0x3a2d22, roughness: 0.92 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true }),
    sodium: mats.emissive(0xffa04a, 4),
    led: mats.emissive(0xd8e8ff, 4),
    red: mats.emissive(0xff2010, 6),
    green: mats.emissive(0x20ff70, 5),
    amber: mats.emissive(0xffa000, 5),
    hydrant: new THREE.MeshStandardMaterial({ color: 0x8a1812, roughness: 0.55, metalness: 0.2 }),
    container: mats.get('metalSheet', { repeat: [1, 1] }),
    dumpster: mats.get('blueMetal', { repeat: [1, 1] }),
    adPanel: null,
  };

  // --- cars, vans, buses
  const carGeo = makeCarParts('car');
  const vanGeo = makeCarParts('van');
  const paintOf = (p) => PAINTS[(p.paint ?? p.id) % PAINTS.length];
  const carScale = (p) =>
    p.variant === 2
      ? { sx: 1.05, sy: 1.12, sz: 1.02 }
      : p.variant === 3
        ? { sx: 0.96, sy: 0.95, sz: 0.88 }
        : null;
  instance(
    byType.car || [],
    [
      { geo: carGeo.body, mat: M.paint, color: paintOf },
      { geo: carGeo.glass, mat: M.carGlass },
      { geo: carGeo.wheels, mat: M.rubber },
      { geo: carGeo.rims, mat: M.chrome, shadow: false },
      { geo: carGeo.head, mat: M.head, shadow: false },
      { geo: carGeo.tail, mat: M.tail, shadow: false },
      { geo: carGeo.trim, mat: M.plastic },
    ],
    { track: true, scaleOf: carScale },
  );
  instance(
    byType.van || [],
    [
      { geo: vanGeo.body, mat: M.paint, color: (p) => [0xc9c9c4, 0x2e3238, 0x1d2a3d, 0x6a6e70][p.id % 4] },
      { geo: vanGeo.glass, mat: M.carGlass },
      { geo: vanGeo.wheels, mat: M.rubber },
      { geo: vanGeo.rims, mat: M.chrome, shadow: false },
      { geo: vanGeo.head, mat: M.head, shadow: false },
      { geo: vanGeo.tail, mat: M.tail, shadow: false },
      { geo: vanGeo.trim, mat: M.plastic },
    ],
    { track: true },
  );
  {
    const T = PROP_TYPES.bus;
    /* A low-floor city bus as they run on real streets (it was a box with a band of windows). The body is its
       side profile extruded across its width, the bevel rounding every edge: wheel arches cut over both axles,
       the front drawn up into a raked windscreen and round into the roof. On it an air-con pod, flush glazing
       in framed panes, two glass double doors on the kerb (+x) side, the route display glowing over the
       windscreen, bumpers, mirrors on stalks, and head and tail lamps. The front is the -z end. Five draws
       a block of buses: paint, glass, black (tyres, trim), chrome rims and the lamps */
    const L = T.d / 2,
      hw = T.w / 2,
      bev = 0.12,
      axF = -L + 2.6,
      axR = L - 3.3,
      ar = 0.62 + bev; // the arch radius before the bevel grows the outline into it
    // in the profile, s runs from the back (-L) to the front (+L) and is drawn bev inside the real outline,
    // which the bevel then grows back out
    const yb = 0.3 + bev,
      yt = 3.05 - bev,
      sb = -L + bev,
      sf = L - bev;
    const prof = new THREE.Shape();
    prof.moveTo(sb, yb);
    for (const ax of [-axR, -axF]) {
      prof.lineTo(ax - ar, yb);
      prof.absarc(ax, yb, ar, Math.PI, 0, true);
    }
    prof.lineTo(sf, yb);
    prof.lineTo(sf, 1.0);
    prof.lineTo(sf - 0.1, yt - 0.3); // the windscreen's rake
    prof.quadraticCurveTo(sf - 0.13, yt, sf - 0.45, yt);
    prof.lineTo(sb + 0.3, yt);
    prof.quadraticCurveTo(sb, yt, sb, yt - 0.3);
    prof.lineTo(sb, yb);
    const depth = T.w - 2 * bev;
    const shell = new THREE.ExtrudeGeometry(prof, {
      depth,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 2,
      curveSegments: 10,
    })
      .rotateY(Math.PI / 2) // s -> -z, the extrusion -> x
      .translate(-depth / 2, 0, 0);
    const body = mergeGeometries([
      toPlain(shell),
      toPlain(new THREE.BoxGeometry(1.9, 0.26, 3.2).translate(0, 3.05 + 0.13, 0.8)), // the air-con pod
    ]);
    const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const glass = [],
      dark = [],
      lamps = [];
    // side glazing: framed panes over a black band, so the pillars between them read black
    const G0 = 1.42,
      G1 = 2.8;
    const panes = (sx, z0, z1, n) => {
      const len = (z1 - z0) / n;
      for (let k = 0; k < n; k++)
        glass.push(B(0.03, G1 - G0, len - 0.09, sx * (hw + 0.006), (G0 + G1) / 2, z0 + len * (k + 0.5)));
      dark.push(B(0.02, G1 - G0 + 0.06, z1 - z0 + 0.04, sx * (hw + 0.002), (G0 + G1) / 2, (z0 + z1) / 2));
    };
    // a glass double door, framed in black, on the kerb side
    const door = (z0, z1) => {
      glass.push(B(0.03, 2.4, z1 - z0 - 0.08, hw + 0.006, 1.56, (z0 + z1) / 2));
      for (const z of [z0, (z0 + z1) / 2, z1]) dark.push(B(0.035, 2.46, 0.06, hw + 0.012, 1.56, z));
      for (const y of [1.0, 2.79]) dark.push(B(0.035, 0.06, z1 - z0, hw + 0.012, y, (z0 + z1) / 2));
    };
    door(-L + 0.35, -L + 1.45);
    door(-0.65, 0.65);
    panes(1, -L + 1.55, -0.75, 3);
    panes(1, 0.75, L - 0.35, 4);
    panes(-1, -L + 0.3, -L + 1.5, 1); // the driver's window
    panes(-1, -L + 1.6, L - 0.35, 8);
    glass.push(
      new THREE.BoxGeometry(T.w - 0.32, 1.62, 0.03).rotateX(0.061).translate(0, 1.81, -L + 0.03), // windscreen
      B(T.w - 0.5, 0.9, 0.03, 0, 2.2, L + 0.005), // rear window
    );
    for (const z of [-L - 0.03, L + 0.03]) dark.push(B(T.w - 0.06, 0.3, 0.12, 0, 0.42, z)); // bumpers
    for (const sx of [-1, 1]) {
      // a mirror on a stalk reaching forward from the roof's front corner
      dark.push(
        new THREE.BoxGeometry(0.04, 0.04, 0.5)
          .rotateY(sx * 0.45)
          .translate(sx * (hw + 0.06), 2.74, -L - 0.17),
        B(0.03, 0.2, 0.03, sx * (hw + 0.17), 2.63, -L - 0.38),
        B(0.06, 0.42, 0.24, sx * (hw + 0.17), 2.36, -L - 0.38),
      );
    }
    const lamp = (g, hex) => {
      const c = new THREE.Color(hex),
        n = g.attributes.position.count,
        col = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) c.toArray(col, k * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      lamps.push(g);
    };
    for (const sx of [-1, 1]) {
      lamp(B(0.42, 0.14, 0.04, sx * (hw - 0.4), 0.68, -L - 0.005), 0xfff4e0); // headlamps
      lamp(B(0.14, 0.1, 0.04, sx * (hw - 0.1), 0.68, -L - 0.005), 0xffa000); // indicators
      lamp(B(0.14, 0.6, 0.04, sx * (hw - 0.14), 1.25, L + 0.005), 0xff1a10); // tail lamps
    }
    lamp(B(T.w - 0.7, 0.2, 0.03, 0, 2.74, -L + 0.1), 0xffa21c); // the route display
    const wheels = wheelSet(hw - 0.2, [axF, axR], 0.5, 0.32);
    // tinted glass over the lit cabin, as a bus at night looks from the street (a flat glow read as paper):
    // each pane shows the strip light along the ceiling, the warm cabin fading darker towards the floor, the
    // backs of two seats and a yellow grab pole
    const cabin = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, 128);
      grd.addColorStop(0, '#ffe6bc');
      grd.addColorStop(0.45, '#a8804f');
      grd.addColorStop(1, '#2a1f15');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#fff8e8';
      g.fillRect(0, 0, 128, 9);
      for (const x of [8, 68]) {
        g.fillStyle = '#17110c';
        g.beginPath();
        g.roundRect(x, 70, 52, 62, 10);
        g.fill();
        g.fillStyle = '#4a3a2c';
        g.fillRect(x + 6, 72, 40, 3); // light catching the seat-back's top
      }
      g.fillStyle = '#e0b420';
      g.fillRect(62, 9, 4, 119);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const busWin = new THREE.MeshStandardMaterial({
      color: 0x0d1116,
      emissive: 0xffffff,
      emissiveMap: cabin,
      emissiveIntensity: 0.32,
      roughness: 0.08,
      metalness: 0.5,
    });
    instance(
      byType.bus || [],
      [
        { geo: body, mat: M.paint, color: () => 0x23466e },
        { geo: mergeGeometries(glass), mat: busWin },
        { geo: mergeGeometries([wheels.tires, ...dark.map(toPlain)]), mat: M.rubber },
        { geo: wheels.rims, mat: M.chrome, shadow: false },
        {
          geo: mergeGeometries(lamps),
          mat: new THREE.MeshBasicMaterial({ vertexColors: true }),
          shadow: false,
        },
      ],
      { track: true },
    );
  }

  // --- containers, dumpsters, barriers
  {
    const T = PROP_TYPES.container;
    // corrugated steel, as on a real ISO container (the walls were flat): trapezoid ribs about 0.28 m apart
    // pressed 4 cm deep along both long sides and across the front end, over an inner box that closes it
    const corrugated = (len, along, side, out) => {
      // a wall `len` long running along `along` ('x' or 'z'), standing at `side` on the other axis, facing
      // `out` (+1 / -1); single-sided, facing out
      const pts = [];
      const pitch = 0.28,
        n = Math.max(1, Math.round(len / pitch)),
        p = len / n;
      for (let i = 0; i < n; i++) {
        const u = -len / 2 + i * p;
        pts.push([u, 0], [u + p * 0.3, 0], [u + p * 0.42, -0.04], [u + p * 0.88, -0.04]);
      }
      pts.push([len / 2, 0]);
      const pos = [],
        uv = [],
        y0 = 0.12,
        y1 = T.h - 0.12;
      const at = (u, d, y) => (along === 'z' ? [side + out * d, y, u] : [u, y, side + out * d]);
      for (let i = 0; i < pts.length - 1; i++) {
        const [ua, da] = pts[i],
          [ub, db] = pts[i + 1];
        let A = at(ua, da, y0),
          B = at(ub, db, y0),
          C = at(ub, db, y1),
          D = at(ua, da, y1);
        // wind so the face looks outward
        const flip = (along === 'z') === out > 0;
        if (flip) [A, B, C, D] = [B, A, D, C];
        pos.push(...A, ...B, ...C, ...A, ...C, ...D);
        // one column of the sheet texture along the whole wall: painted steel is one even colour, and the
        // texture's own streaks stretched over 6 m read as random stripes across the ribs
        uv.push(0.5, 0, 0.5, 0, 0.5, 1, 0.5, 0, 0.5, 1, 0.5, 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      return geo;
    };
    const hw = T.w / 2 - 0.05,
      hd = T.d / 2 - 0.05;
    const g = mergeGeometries([
      new THREE.BoxGeometry(T.w - 0.2, T.h - 0.1, T.d - 0.2).translate(0, T.h / 2, 0).toNonIndexed(),
      // the roof sits on the frame, flush with the walls' outer face
      new THREE.BoxGeometry(T.w - 0.1, 0.04, T.d - 0.1).translate(0, T.h - 0.07, 0).toNonIndexed(),
      corrugated(T.d - 0.2, 'z', hw, 1),
      corrugated(T.d - 0.2, 'z', -hw, -1),
      corrugated(T.w - 0.2, 'x', -hd, -1),
    ]);
    // steel frame: corner posts, top and bottom rails, and locking bars on the doors
    const bars = [];
    const post = (x, z) => bars.push(new THREE.BoxGeometry(0.16, T.h, 0.16).translate(x, T.h / 2, z));
    const railX = (y, z) => bars.push(new THREE.BoxGeometry(T.w, 0.14, 0.16).translate(0, y, z));
    const railZ = (y, x) => bars.push(new THREE.BoxGeometry(0.16, 0.14, T.d).translate(x, y, 0));
    for (const x of [-T.w / 2 + 0.08, T.w / 2 - 0.08])
      for (const z of [-T.d / 2 + 0.08, T.d / 2 - 0.08]) post(x, z);
    for (const y of [0.07, T.h - 0.07]) {
      for (const z of [-T.d / 2 + 0.08, T.d / 2 - 0.08]) railX(y, z);
      for (const x of [-T.w / 2 + 0.08, T.w / 2 - 0.08]) railZ(y, x);
    }
    for (const x of [-0.75, -0.3, 0.3, 0.75])
      bars.push(new THREE.CylinderGeometry(0.03, 0.03, T.h - 0.3, 6).translate(x, T.h / 2, T.d / 2 + 0.02));
    // the cast corner fittings a crane's twistlocks grab, at all eight corners
    for (const x of [-T.w / 2 + 0.09, T.w / 2 - 0.09])
      for (const z of [-T.d / 2 + 0.09, T.d / 2 - 0.09])
        for (const y of [0.09, T.h - 0.09])
          bars.push(new THREE.BoxGeometry(0.2, 0.18, 0.2).translate(x, y, z));
    instance(
      byType.container || [],
      [
        { geo: g, mat: M.container, color: (p) => [0x7a2a1e, 0x24456a, 0x3e5a2c, 0x8a6a2a][p.id % 4] },
        { geo: mergeGeometries(bars.map((b) => b.toNonIndexed())), mat: M.gun },
      ],
      { track: true },
    );
  }
  {
    const T = PROP_TYPES.dumpster;
    // a front-load commercial dumpster, as on a real back street (it was a box with a lid): the body drawn
    // from its side profile, the front sloping in toward the bottom; a rolled rim round the top, two
    // reinforcing ribs round the body, the steel fork pockets on both sides that the truck lifts it by, and
    // two black plastic lids, one a little open; on casters
    const B = 0.15,
      H = 1.3,
      hd = T.d / 2,
      hw = T.w / 2;
    const prof = new THREE.Shape();
    [
      [hd, B],
      [hd, H],
      [-hd, H],
      [-hd, H * 0.58],
      [-hd + 0.42, B],
    ].forEach(([z, y], i) => (i ? prof.lineTo(z, y) : prof.moveTo(z, y)));
    // extrude across the width, then turn so the profile's z is the prop's z
    const body = new THREE.ExtrudeGeometry(prof, { depth: T.w, bevelEnabled: false })
      .translate(0, 0, -hw)
      .rotateY(-Math.PI / 2);
    // depth of the body at height y (the front slopes in below 58% of the height)
    const frontZ = (y) => (y >= H * 0.58 ? -hd : -hd + 0.42 * (1 - (y - B) / (H * 0.58 - B)));
    const steel = [body];
    steel.push(new THREE.BoxGeometry(T.w + 0.08, 0.07, T.d + 0.08).translate(0, H - 0.02, 0)); // rim
    for (const y of [0.5, 0.92]) {
      const fz = frontZ(y);
      steel.push(new THREE.BoxGeometry(T.w + 0.05, 0.06, 0.05).translate(0, y, hd + 0.02)); // back rib
      for (const sx of [-1, 1])
        steel.push(
          new THREE.BoxGeometry(0.05, 0.06, hd - fz + 0.04).translate(sx * (hw + 0.02), y, (hd + fz) / 2),
        );
    }
    for (const sx of [-1, 1])
      for (const z of [-0.32, 0.32])
        steel.push(new THREE.BoxGeometry(0.14, 0.17, 0.3).translate(sx * (hw + 0.08), 0.72, z)); // fork pocket
    const lids = mergeGeometries([
      new THREE.BoxGeometry(hw - 0.03, 0.05, T.d + 0.1).rotateX(-0.06).translate(-hw / 2, H + 0.05, 0),
      // the other lid propped open a little at the front
      new THREE.BoxGeometry(hw - 0.03, 0.05, T.d + 0.1)
        .translate(0, 0, -(T.d + 0.1) / 2)
        .rotateX(0.22)
        .translate(hw / 2, H + 0.05, (T.d + 0.1) / 2),
    ]);
    const legs = wheelSet(hw - 0.2, [-hd + 0.3, hd - 0.25], 0.12, 0.08);
    instance(
      byType.dumpster || [],
      [
        {
          geo: mergeGeometries(steel.map((x) => (x.index ? x.toNonIndexed() : x))),
          mat: M.dumpster,
          color: (p) => [0x2d5a3a, 0x2a3d5c, 0x5a4a2a][p.id % 3],
        },
        { geo: lids, mat: M.rubber },
        { geo: legs.tires, mat: M.rubber, shadow: false },
      ],
      { track: true },
    );
  }
  {
    // concrete jersey barrier
    const T = PROP_TYPES.barrier;
    const s = new THREE.Shape();
    s.moveTo(-0.35, 0);
    s.lineTo(0.35, 0);
    s.lineTo(0.28, 0.25);
    s.lineTo(0.12, 0.38);
    s.lineTo(0.09, T.h);
    s.lineTo(-0.09, T.h);
    s.lineTo(-0.12, 0.38);
    s.lineTo(-0.28, 0.25);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: T.d, bevelEnabled: false });
    g.translate(0, 0, -T.d / 2);
    // amber reflectors near the top of both faces, as on real road barriers: at night a bare grey slab
    // melted into the street, these catch the eye (one instanced part, no shadow)
    const refl = mergeGeometries(
      [-1, 1].flatMap((sd) =>
        [-0.3, 0.3].map((fz) =>
          toPlain(new THREE.BoxGeometry(0.012, 0.07, 0.2).translate(sd * 0.104, 0.76, fz * T.d)),
        ),
      ),
    );
    instance(
      byType.barrier || [],
      [
        { geo: g, mat: mats.get('concrete', { repeat: [0.5, 1], color: 0xb8b6b0 }) },
        {
          geo: refl,
          mat: new THREE.MeshStandardMaterial({
            color: 0xffa21a,
            emissive: 0xff8a00,
            emissiveIntensity: 0.7,
            roughness: 0.3,
          }),
          shadow: false,
        },
      ],
      { track: true },
    );
  }

  // --- street lamps (+ light pools on the ground)
  const lamps = byType.lamp || [];
  {
    // a modern LED street light, matched to a photo: a tapered pole on a flared base, a slim arm that rises
    // off the pole and curves out over the road (it was a straight box), and a rounded teardrop head (it was a
    // box) with a flat oval lens on its underside
    const pole = new THREE.CylinderGeometry(0.075, 0.14, 7.9, 8);
    pole.translate(0, 3.95, 0);
    const base = new THREE.CylinderGeometry(0.17, 0.27, 0.7, 8);
    base.translate(0, 0.35, 0);
    const arm = new THREE.TubeGeometry(
      new THREE.CubicBezierCurve3(
        new THREE.Vector3(0, 7.7, 0),
        new THREE.Vector3(0, 8.45, -0.05),
        new THREE.Vector3(0, 8.62, -0.8),
        new THREE.Vector3(0, 8.56, -1.62),
      ),
      10,
      0.05,
      6,
    );
    // the head: a squashed sphere, round at the back where the arm enters and drawn out to a flatter nose, its
    // underside flat for the lens
    const head = new THREE.SphereGeometry(1, 12, 8);
    {
      const hp = head.attributes.position;
      for (let i = 0; i < hp.count; i++) {
        const x = hp.getX(i),
          y = hp.getY(i),
          z = hp.getZ(i);
        const t = (z + 1) / 2; // 0 at the nose, 1 at the back
        const w = 0.2 + 0.07 * Math.sin(Math.PI * Math.min(1, t * 1.25));
        hp.setXYZ(i, x * w, y < 0 ? y * 0.05 : y * (0.08 + 0.06 * t), z * 0.56);
      }
      head.computeVertexNormals();
      head.rotateX(-0.06);
      head.translate(0, 8.5, -2.12);
    }
    const bulb = new THREE.CircleGeometry(1, 14);
    bulb.rotateX(Math.PI / 2);
    bulb.scale(0.17, 1, 0.42);
    bulb.translate(0, 8.442, -2.1); // just under the flat belly of the head
    const sodium = lamps.filter((p) => p.variant !== 'led');
    const led = lamps.filter((p) => p.variant === 'led');
    instance(lamps, [{ geo: mergeGeometries([pole, base, arm, head]), mat: M.gun }]);
    instance(sodium, [{ geo: bulb, mat: M.sodium, shadow: false }]);
    instance(led, [{ geo: bulb, mat: M.led, shadow: false }]);
    // light pools: additive soft discs under each lamp head
    const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const poolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vC; void main(){ float r = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.2); gl_FragColor = vec4(vC * a, 1.0); }`,
    });
    const pools = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length);
    const c1 = new THREE.Color(0xff8c3a).multiplyScalar(0.16);
    const c2 = new THREE.Color(0xb8d0ff).multiplyScalar(0.12);
    lamps.forEach((p, i) => {
      const ox = p.x + -Math.sin(p.yaw) * 2.1;
      const oz = p.z + -Math.cos(p.yaw) * 2.1;
      _m.compose(_p.set(ox, layout.groundAt(ox, oz) + 0.02, oz), _q.identity(), _s.set(15, 1, 15));
      pools.setMatrixAt(i, _m);
      pools.setColorAt(i, p.variant === 'led' ? c2 : c1);
    });
    pools.renderOrder = 2;
    pools.frustumCulled = false;
    group.add(pools);
  }

  // --- traffic lights
  {
    const list = byType.trafficLight || [];
    const pole = new THREE.CylinderGeometry(0.08, 0.1, 6.2, 8);
    pole.translate(0, 3.1, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 4.5);
    arm.translate(0, 6.0, -2.25);
    const box = new THREE.BoxGeometry(0.34, 1.0, 0.3);
    box.translate(0, 5.4, -4.3);
    const box2 = new THREE.BoxGeometry(0.34, 1.0, 0.3);
    box2.translate(0, 2.6, 0.2);
    // each head as on a real signal: a backboard behind it, a hood over each of its three lenses, and the
    // unlit lenses showing as dark glass (the lit one sits just over its dark lens)
    const headParts = (cy, face, dir) => {
      const out = [new THREE.BoxGeometry(0.6, 1.24, 0.025).translate(0, cy, face - dir * 0.31)];
      for (const dy of [0.32, 0, -0.32]) {
        const y = cy + dy;
        out.push(
          new THREE.BoxGeometry(0.27, 0.022, 0.22).translate(0, y + 0.135, face + dir * 0.11),
          new THREE.BoxGeometry(0.02, 0.15, 0.22).translate(-0.13, y + 0.065, face + dir * 0.11),
          new THREE.BoxGeometry(0.02, 0.15, 0.22).translate(0.13, y + 0.065, face + dir * 0.11),
          new THREE.SphereGeometry(0.082, 8, 6).translate(0, y, face + dir * 0.01),
        );
      }
      return out;
    };
    instance(list, [
      {
        geo: mergeGeometries([
          pole,
          arm,
          box,
          box2,
          ...headParts(5.4, -4.45, -1),
          ...headParts(2.6, 0.35, 1),
        ]),
        mat: M.gun,
      },
    ]);
    const lens = (y, z) => new THREE.SphereGeometry(0.092, 8, 6).translate(0, y, z);
    const redG = mergeGeometries([lens(5.72, -4.46), lens(2.92, 0.36)]);
    const greenG = mergeGeometries([lens(5.08, -4.46), lens(2.28, 0.36)]);
    instance(
      list.filter((p) => p.id % 2 === 0),
      [{ geo: redG, mat: M.red, shadow: false }],
    );
    instance(
      list.filter((p) => p.id % 2 === 1),
      [{ geo: greenG, mat: M.green, shadow: false }],
    );
  }

  // --- trees: a branched trunk and a crown of leaf-cluster cards (alpha-cut, with normals bent
  // outward from the crown's centre so the foliage shades like a soft volume, not like flat cards)
  {
    const list = byType.tree || [];
    const R = rnd(5);
    const trunk = new THREE.CylinderGeometry(0.1, 0.19, 4.2, 9, 4);
    {
      const pos = trunk.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const y = pos.getY(k) + 2.1;
        pos.setX(k, pos.getX(k) + Math.sin(y * 0.9) * 0.06);
        pos.setZ(k, pos.getZ(k) + Math.cos(y * 0.7) * 0.05);
      }
      trunk.translate(0, 2.1, 0);
      trunk.computeVertexNormals();
    }
    const branches = [trunk];
    for (let b = 0; b < 5; b++) {
      const len = 1.4 + R() * 0.9;
      const g = new THREE.CylinderGeometry(0.035, 0.075, len, 6);
      g.translate(0, len / 2, 0);
      g.rotateZ(0.6 + R() * 0.45);
      g.rotateY((b / 5) * Math.PI * 2 + R() * 0.6);
      g.translate(0, 2.9 + R() * 1.1, 0);
      branches.push(g);
    }
    const leafTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d');
      const L = rnd(11);
      for (let i = 0; i < 170; i++) {
        const a = L() * Math.PI * 2;
        const r = Math.sqrt(L()) * 104;
        const x = 128 + Math.cos(a) * r;
        const y = 128 + Math.sin(a) * r * 0.92;
        const len = 9 + L() * 8;
        const k = 0.55 + L() * 0.45;
        g.save();
        g.translate(x, y);
        g.rotate(L() * Math.PI * 2);
        g.fillStyle = `rgb(${Math.round(70 * k)},${Math.round(104 * k)},${Math.round(44 * k)})`;
        g.beginPath();
        g.ellipse(0, 0, len, len * 0.42, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(20,30,10,0.35)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(-len, 0);
        g.lineTo(len, 0);
        g.stroke();
        g.restore();
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    })();
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.5,
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0.25,
    });
    const cards = [];
    const centre = new THREE.Vector3(0, 5.2, 0);
    for (let i = 0; i < 84; i++) {
      // points in an ellipsoid, denser near the outside so the silhouette is full
      const a = R() * Math.PI * 2;
      const u = R() * 2 - 1;
      const rr = 0.55 + Math.pow(R(), 0.5) * 0.45;
      const sx = Math.sqrt(1 - u * u) * Math.cos(a) * rr * 2.3;
      const sz = Math.sqrt(1 - u * u) * Math.sin(a) * rr * 2.3;
      const sy = u * rr * 1.55;
      const size = 1.3 + R() * 0.8;
      const g = new THREE.PlaneGeometry(size, size);
      g.rotateX((R() - 0.5) * Math.PI);
      g.rotateY(R() * Math.PI);
      g.rotateZ((R() - 0.5) * 0.8);
      g.translate(centre.x + sx, centre.y + sy, centre.z + sz);
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const v = new THREE.Vector3();
      for (let k = 0; k < pos.count; k++) {
        v.set(pos.getX(k), pos.getY(k), pos.getZ(k)).sub(centre);
        v.y *= 0.8;
        v.normalize();
        nor.setXYZ(k, v.x, v.y, v.z);
      }
      cards.push(g);
      // the back face as real geometry (reversed winding, same outward normals): with DoubleSide the
      // renderer would flip the normal and the undersides would catch the city's glow from below
      const back = g.clone();
      const idx = back.index.array;
      for (let t = 0; t < idx.length; t += 3) {
        const tmp = idx[t + 1];
        idx[t + 1] = idx[t + 2];
        idx[t + 2] = tmp;
      }
      cards.push(back);
    }
    const grate = new THREE.BoxGeometry(1.5, 0.04, 1.5);
    grate.translate(0, 0.02, 0);
    instance(list, [
      { geo: mergeGeometries(branches), mat: M.bark },
      { geo: mergeGeometries(cards), mat: leafMat, color: (p) => [0x5d6b48, 0x4f5e40, 0x6a6748][p.id % 3] },
      { geo: grate, mat: mats.get('grate', { repeat: [1, 1] }), shadow: false },
    ]);
  }

  // --- small street furniture
  {
    // a park bench, as on a real street: wooden slats with gaps between them, a slatted backrest leaning back
    // a little, and black cast-iron ends with legs and armrests. Wood and iron are vertex colours in one
    // mesh, so it is still one instanced draw per block.
    const benchParts = [];
    const tc = new THREE.Color();
    const piece = (geo, hex) => {
      tc.setHex(hex);
      const n = geo.attributes.position.count,
        col = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) tc.toArray(col, k * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      benchParts.push(geo);
    };
    const woods = [0x8d5430, 0x9a5c34, 0x83502e, 0x965a35];
    [-0.165, -0.055, 0.055, 0.165].forEach((z, k) =>
      piece(new THREE.BoxGeometry(1.8, 0.035, 0.09).translate(0, 0.46, z), woods[k]),
    );
    [0.6, 0.71, 0.82].forEach((y, k) =>
      piece(
        new THREE.BoxGeometry(1.8, 0.075, 0.03).rotateX(-0.15).translate(0, y, 0.235 + (y - 0.46) * 0.15),
        woods[(k + 1) % 4],
      ),
    );
    const iron = 0x1c1d20;
    for (const x of [-0.78, 0, 0.78]) {
      piece(new THREE.BoxGeometry(0.05, 0.04, 0.47).translate(x, 0.425, 0.01), iron); // seat rail
      if (!x) continue;
      piece(new THREE.BoxGeometry(0.05, 0.43, 0.05).translate(x, 0.215, -0.19), iron); // front leg
      piece(new THREE.BoxGeometry(0.05, 0.9, 0.05).rotateX(-0.15).translate(x, 0.45, 0.25), iron); // rear leg + back post
      piece(new THREE.BoxGeometry(0.05, 0.22, 0.04).translate(x, 0.55, -0.17), iron); // arm post
      piece(new THREE.BoxGeometry(0.06, 0.04, 0.4).translate(x, 0.665, 0.02), iron); // armrest
    }
    const benchMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 });
    instance(byType.bench || [], [{ geo: mergeGeometries(benchParts), mat: benchMat }]);
    // a fire hydrant, as on a real street: a bolted base flange, a banded barrel, a wide upper flange, the
    // domed bonnet with its operating nut, two capped hose outlets on the sides and the big pumper outlet
    // facing the road (one lathe + a few cylinders, ~500 triangles, instanced)
    const hy = new THREE.LatheGeometry(
      [
        [0, 0],
        [0.2, 0],
        [0.2, 0.035],
        [0.172, 0.055],
        [0.152, 0.075],
        [0.152, 0.16],
        [0.166, 0.17],
        [0.166, 0.19],
        [0.15, 0.2],
        [0.145, 0.55],
        [0.19, 0.56],
        [0.19, 0.6],
        [0.158, 0.612],
        [0.148, 0.64],
        [0.118, 0.695],
        [0.07, 0.726],
        [0.046, 0.73],
        [0.046, 0.775],
        [0.03, 0.79],
        [0, 0.79],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      10,
    );
    const outlet = (r, len, y, dir) => {
      const g = [
        new THREE.CylinderGeometry(r, r * 1.1, len, 8).translate(0, len / 2, 0),
        new THREE.CylinderGeometry(r * 1.18, r * 1.18, 0.035, 8).translate(0, len + 0.017, 0), // the cap
        new THREE.CylinderGeometry(r * 0.42, r * 0.42, 0.03, 5).translate(0, len + 0.05, 0), // its nut
      ];
      for (const x of g) {
        if (dir === 'x') x.rotateZ(-Math.PI / 2);
        else if (dir === '-x') x.rotateZ(Math.PI / 2);
        else x.rotateX(-Math.PI / 2); // -z: the side the prop's yaw turns to the road
        x.translate(0, y, 0);
      }
      return g;
    };
    const hyGeo = mergeGeometries([
      hy,
      ...outlet(0.045, 0.2, 0.47, 'x'),
      ...outlet(0.045, 0.2, 0.47, '-x'),
      ...outlet(0.068, 0.21, 0.36, 'z'),
    ]);
    instance(byType.hydrant || [], [{ geo: hyGeo, mat: M.hydrant }]);
    // bus stop: frame, roof, glass side, lit ad panel
    const T = PROP_TYPES.busStop;
    // a city bus shelter, as on a real street (it was two posts, a slab and one sheet of glass): four corner
    // posts, a roof with a deep fascia along the road side, a glass back of three framed panes and a glass end
    // screen, a perforated metal bench along the back on two legs, and the lit ad panel in its own frame
    // closing the other end. The road is on the -z side
    const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const hw = T.w / 2,
      hd = T.d / 2,
      H = T.h,
      bz = hd - 0.08; // the back wall's line
    const frame = [];
    for (const x of [-hw + 0.05, hw - 0.05])
      for (const z of [-hd + 0.12, bz]) frame.push(B(0.07, H, 0.07, x, H / 2, z));
    frame.push(B(T.w + 0.16, 0.06, T.d + 0.12, 0, H + 0.03, 0)); // roof
    frame.push(B(T.w + 0.16, 0.22, 0.05, 0, H - 0.05, -hd - 0.04)); // fascia
    // the back's rails and the mullions between its panes
    for (const y of [0.14, H - 0.16]) frame.push(B(T.w - 0.1, 0.05, 0.05, 0, y, bz));
    for (const x of [-T.w / 6, T.w / 6]) frame.push(B(0.04, H - 0.3, 0.04, x, H / 2 - 0.01, bz));
    // the end screen's rails
    for (const y of [0.14, H - 0.16]) frame.push(B(0.05, 0.05, T.d - 0.25, -hw + 0.05, y, 0.04));
    // bench: a slatted metal seat on two legs
    for (const z of [bz - 0.36, bz - 0.26, bz - 0.16]) frame.push(B(T.w * 0.5, 0.03, 0.08, -0.25, 0.46, z));
    for (const x of [-0.25 - T.w * 0.2, -0.25 + T.w * 0.2])
      frame.push(B(0.05, 0.44, 0.3, x, 0.22, bz - 0.26));
    // the ad panel's frame, closing the +x end
    frame.push(B(0.16, H - 0.55, 1.42, hw - 0.1, H / 2 + 0.06, 0.05));
    const glass = mergeGeometries([
      B(T.w - 0.14, H - 0.36, 0.02, 0, H / 2 - 0.01, bz), // back panes
      B(0.02, H - 0.36, T.d - 0.28, -hw + 0.05, H / 2 - 0.01, 0.04), // end screen
    ]);
    const ad = B(0.18, H - 0.75, 1.24, hw - 0.1, H / 2 + 0.06, 0.05);
    instance(byType.busStop || [], [
      { geo: mergeGeometries(frame), mat: M.gun },
      { geo: glass, mat: M.carGlass, shadow: false },
      { geo: ad, mat: mats.emissive(0xa8c8ff, 0.75), shadow: false },
    ]);
  }

  // --- rooftop clutter
  {
    const rb = {};
    for (const p of layout.roofProps) (rb[p.type] ||= []).push(p);
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
    const sized = (list) => list.map((p) => ({ ...p, sx: p.w, sy: p.h, sz: p.d }));
    instance(
      sized(rb.vent || []),
      [{ geo: box(1, 1, 1), mat: mats.get('metalSheet', { repeat: [0.5, 0.5] }) }],
      { castShadow: hi },
    );
    const ac = box(1, 0.85, 1);
    const fan = new THREE.CylinderGeometry(0.32, 0.32, 0.18, 14).translate(0, 0.9, 0);
    instance(
      sized(rb.ac || []),
      [
        {
          geo: mergeGeometries([ac, fan]),
          mat: mats.get('metalPlate', { repeat: [0.6, 0.6], color: 0x9aa0a4 }),
        },
      ],
      { castShadow: hi },
    );
    // a rooftop water tower as they stand on real city roofs (it was a rusty drum on four sticks): a barrel of
    // weathered wooden staves bound by steel hoops, under a conical roof with a finial, on a steel stand of
    // four legs braced crosswise under a deck. Built 1 unit tall and wide, sized per roof. The staves are the
    // ribbed sheet texture wrapped round, stained grey-brown; the steel is one instanced part
    const tankWood = mergeGeometries([
      new THREE.CylinderGeometry(0.44, 0.45, 0.52, 20, 1, true).translate(0, 0.56, 0),
      new THREE.CircleGeometry(0.45, 20).rotateX(Math.PI / 2).translate(0, 0.3, 0),
      new THREE.ConeGeometry(0.48, 0.17, 20, 1, true).translate(0, 0.905, 0),
      new THREE.CircleGeometry(0.48, 20).rotateX(Math.PI / 2).translate(0, 0.82, 0), // the roof's eaves, from below
    ]);
    const steel = [];
    for (const y of [0.36, 0.47, 0.6, 0.74])
      steel.push(new THREE.CylinderGeometry(0.452, 0.456, 0.014, 20, 1, true).translate(0, y, 0));
    steel.push(new THREE.CylinderGeometry(0.008, 0.02, 0.05, 5).translate(0, 1.01, 0)); // finial
    steel.push(new THREE.BoxGeometry(0.96, 0.02, 0.96).translate(0, 0.29, 0)); // deck
    for (const [x, z] of [
      [-0.3, -0.3],
      [0.3, -0.3],
      [-0.3, 0.3],
      [0.3, 0.3],
    ])
      steel.push(new THREE.BoxGeometry(0.035, 0.29, 0.035).translate(x, 0.145, z));
    // cross bracing on all four sides of the stand
    const brL = Math.hypot(0.6, 0.25),
      brA = Math.atan2(0.25, 0.6);
    for (const [ry, off] of [
      [0, 0.3],
      [0, -0.3],
      [Math.PI / 2, 0.3],
      [Math.PI / 2, -0.3],
    ])
      for (const sg of [-1, 1])
        steel.push(
          new THREE.BoxGeometry(brL, 0.018, 0.018)
            .rotateZ(sg * brA)
            .translate(0, 0.15, off)
            .rotateY(ry),
        );
    instance(
      sized(rb.tank || []),
      [
        { geo: tankWood, mat: mats.get('metalSheet', { repeat: [3, 1], color: 0x7d6a55 }) },
        { geo: mergeGeometries(steel), mat: M.gun },
      ],
      { castShadow: hi },
    );
    instance(
      sized(rb.stair || []),
      [{ geo: box(1, 1, 1), mat: mats.get('concrete', { repeat: [1, 1], color: 0x8a8a88 }) }],
      { castShadow: hi },
    );
    const ant = new THREE.CylinderGeometry(0.015, 0.03, 1, 5).translate(0, 0.5, 0);
    const antList = (rb.antenna || []).map((p) => ({ ...p, sx: 1, sy: p.h, sz: 1 }));
    instance(antList, [{ geo: ant, mat: M.gun }], { castShadow: false });
    const tips = (rb.antenna || []).map((p) => ({ ...p, y: p.y + p.h }));
    instance(tips, [{ geo: new THREE.SphereGeometry(0.12, 8, 6), mat: M.red, shadow: false }], {
      castShadow: false,
    });
    // rooftop billboards: steel frame + lit ad (atlas)
    const bb = rb.billboard || [];
    if (bb.length) {
      const frame = [];
      const panels = [];
      bb.forEach((p, i) => {
        const w = Math.max(p.w, p.d);
        const h = p.h;
        const yaw = p.yaw || (p.w >= p.d ? 0 : Math.PI / 2);
        const m4 = new THREE.Matrix4().compose(
          _p.set(p.x, p.y, p.z),
          _q.setFromEuler(_e.set(0, yaw, 0)),
          _s.set(1, 1, 1),
        );
        for (const x of [-w / 2 + 0.3, w / 2 - 0.3])
          frame.push(new THREE.BoxGeometry(0.15, h * 0.45, 0.15).translate(x, h * 0.225, 0).applyMatrix4(m4));
        frame.push(new THREE.BoxGeometry(w, h * 0.55, 0.2).translate(0, h * 0.72, 0.12).applyMatrix4(m4));
        const pg = new THREE.PlaneGeometry(w - 0.3, h * 0.5);
        setAtlasUV(pg, i);
        pg.translate(0, h * 0.72, -0.01)
          .rotateY(Math.PI)
          .applyMatrix4(m4);
        panels.push(pg);
      });
      const fm = new THREE.Mesh(mergeGeometries(frame), M.gun);
      fm.castShadow = hi;
      group.add(fm);
      group.add(new THREE.Mesh(mergeGeometries(panels), signMaterial(1.6)));
    }
  }

  // --- neon signs on facades facing the street (core and mid districts)
  {
    const geos = [];
    const R = rnd(31);
    const blockOf = new Map(layout.blocks.map((b) => [b.id, b]));
    for (const b of layout.buildings) {
      const blk = blockOf.get(b.block);
      if (!blk || (blk.district !== 'core' && blk.district !== 'mid') || b.style === 'warehouse') continue;
      if (R() > 0.55) continue;
      const t = b.tiers[0];
      const dx = b.x - blk.x;
      const dz = b.z - blk.z;
      let nx = 0;
      let nz = 0;
      if (Math.abs(dx) / blk.w > Math.abs(dz) / blk.d) nx = Math.sign(dx) || 1;
      else nz = Math.sign(dz) || 1;
      const vertical = R() < 0.45;
      const sw = vertical ? 1.1 : 5 + R() * 3;
      const sh = vertical ? 4.5 + R() * 2 : 1.3;
      const y = vertical ? 6 + R() * 3 : 4.6 + R() * 1.2;
      const g = new THREE.PlaneGeometry(vertical ? sh : sw, vertical ? sw : sh);
      setAtlasUV(g, Math.floor(R() * BRANDS.length));
      if (vertical) g.rotateZ(Math.PI / 2);
      const off = (R() - 0.5) * (nx ? t.d : t.w) * 0.5;
      const yaw = nx ? (nx > 0 ? Math.PI / 2 : -Math.PI / 2) : nz > 0 ? 0 : Math.PI;
      const px = nx ? t.x + nx * (t.w / 2 + (vertical ? 0.6 : 0.06)) : t.x + off;
      const pz = nz ? t.z + nz * (t.d / 2 + (vertical ? 0.6 : 0.06)) : t.z + off;
      if (vertical) g.rotateY(Math.PI / 2);
      g.rotateY(yaw);
      g.translate(px, y, pz);
      geos.push(g);
    }
    if (geos.length) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), signMaterial(2.2));
      mesh.renderOrder = 3;
      group.add(mesh);
    }
  }

  // ----------------------------------------------------------------------------------- real lights near the player
  const lampHeads = lamps.map((p) => ({
    x: p.x - Math.sin(p.yaw) * 2.1,
    y: p.y + 8.2,
    z: p.z - Math.cos(p.yaw) * 2.1,
    led: p.variant === 'led',
  }));
  const LIGHTS = quality === 'low' ? 4 : quality === 'medium' ? 6 : 8;
  const pls = [];
  for (let i = 0; i < LIGHTS; i++) {
    const l = new THREE.PointLight(0xffa050, 0, 30, 2);
    group.add(l);
    pls.push(l);
  }
  let lightT = 0;
  function placeLights(focus) {
    const near = lampHeads
      .map((h) => ({ h, d: (h.x - focus.x) ** 2 + (h.z - focus.z) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, LIGHTS);
    near.forEach(({ h }, i) => {
      const l = pls[i];
      l.position.set(h.x, h.y, h.z);
      l.color.set(h.led ? 0xcfe0ff : 0xffa25a);
      l.userData.target = h.led ? 260 : 320;
    });
  }

  // ----------------------------------------------------------------------------------- objectives
  const objectives = [];
  const markers = new THREE.Group();
  group.add(markers);
  // Objective lights come from a pool that never leaves the scene: a light added or removed mid-mission
  // changes the scene's light count, and every lit material then recompiles its shader (a freeze on phones).
  const objLights = [];
  for (let i = 0; i < 5; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 18, 2);
    l.userData.free = true;
    markers.add(l);
    objLights.push(l);
  }
  const noLight = { intensity: 0 };
  function poolLight(root, x, y, z, color, intensity, distance) {
    const l = objLights.find((o) => o.userData.free);
    if (!l) return noLight;
    l.userData.free = false;
    root.updateMatrix();
    l.position.set(x, y, z).applyMatrix4(root.matrix);
    l.color.set(color);
    l.intensity = intensity;
    l.distance = distance;
    return l;
  }

  function addObjective(kind, pos) {
    const o = kind === 'evac' ? makeEvac(pos) : makePylon(pos);
    markers.add(o.object);
    objectives.push(o);
    return o;
  }

  function makePylon(pos) {
    const root = new THREE.Group();
    root.position.set(pos.x, pos.y ?? 0, pos.z);
    const metal = mats.get('metalPlate', { repeat: [1, 2] });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3, 1.1, 8), metal);
    base.position.y = 0.55;
    const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40e0ff).multiplyScalar(1.8) });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 10, 16), coreMat);
    core.position.y = 6;
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 10, 12, 1, true),
      mats.glass(0x40e0ff, { opacity: 0.25 }),
    );
    sleeve.position.y = 6;
    root.add(base, core, sleeve);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.35, 12, 0.35), M.gun);
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      s.position.set(Math.cos(a) * 1.6, 6.5, Math.sin(a) * 1.6);
      s.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
      s.castShadow = true;
      root.add(s);
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 1.2, 8), metal);
    cap.position.y = 12.6;
    root.add(cap);
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(1.5 + i * 0.25, 0.06, 6, 40), coreMat);
      r.rotation.x = Math.PI / 2;
      r.position.y = 3 + i * 3.2;
      root.add(r);
      rings.push(r);
    }
    [base, cap].forEach((m) => (m.castShadow = m.receiveShadow = true));
    const light = poolLight(root, 0, 6, 0, 0x40e0ff, 120, 18);
    let hp = 1;
    let dead = false;
    return {
      kind: 'pylon',
      object: root,
      setHp(f) {
        hp = f;
      },
      destroy() {
        if (dead) return;
        dead = true;
        core.visible = sleeve.visible = false;
        rings.forEach((r) => (r.visible = false));
        light.intensity = 0;
        cap.position.y = 1.8;
        cap.rotation.set(0.6, 0, 0.3);
      },
      update(dt, t) {
        if (dead) return;
        rings.forEach((r, i) => {
          r.rotation.z += dt * (0.6 + i * 0.4) * (i % 2 ? -1 : 1);
          r.position.y = 3 + i * 3.2 + Math.sin(t * 1.5 + i) * 0.25;
        });
        const flick = hp < 0.35 ? (Math.sin(t * 40) > 0 ? 1 : 0.3) : 1;
        coreMat.color
          .setRGB(0.25 + (1 - hp) * 0.75, 0.88 * hp + 0.1, 1 * hp + 0.1)
          .multiplyScalar(1.8 * flick);
        light.intensity = 120 * flick;
      },
    };
  }

  function makeEvac(pos) {
    const root = new THREE.Group();
    root.position.set(pos.x, (pos.y ?? 0) + 0.4, pos.z);
    const hull = mats.carPaint(0x3a3f44);
    const dark = M.gun;
    const fus = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 11, 8, 16).rotateX(Math.PI / 2), hull);
    fus.position.y = 3.4;
    fus.scale.set(1, 0.85, 1);
    const cock = new THREE.Mesh(
      new THREE.SphereGeometry(1.7, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.2),
      M.carGlass,
    );
    cock.position.set(0, 4.2, -6.4);
    cock.rotation.x = -0.9;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(20, 0.35, 3.4), hull);
    wing.position.set(0, 4.8, 0.5);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 2.6), hull);
    tail.position.set(0, 6.4, 7.4);
    const tailW = new THREE.Mesh(new THREE.BoxGeometry(7, 0.25, 1.8), hull);
    tailW.position.set(0, 7.8, 7.6);
    root.add(fus, cock, wing, tail, tailW);
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x60c8ff).multiplyScalar(4) });
    for (const x of [-9, 9]) {
      const nac = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.3, 3, 16), dark);
      nac.position.set(x, 4.6, 0.5);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.12, 8, 24).rotateX(Math.PI / 2), glowMat);
      ring.position.set(x, 3.05, 0.5);
      root.add(nac, ring);
    }
    const gear = [
      [-1.6, -4],
      [1.6, -4],
      [-1.8, 4],
      [1.8, 4],
    ].map(([x, z]) => {
      const g = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 6), dark);
      g.position.set(x, 0.8, z);
      return g;
    });
    root.add(...gear);
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(3, 0.2, 4.5),
      mats.get('metalPlate', { repeat: [1, 2] }),
    );
    ramp.position.set(0, 1.1, 7.6);
    ramp.rotation.x = -0.42;
    poolLight(root, 0, 2.2, 7, 0xffe2b0, 90, 14);
    root.add(ramp);
    root.traverse((m) => {
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
    });
    const nav = [
      new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), M.red),
      new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), M.green),
    ];
    nav[0].position.set(-10, 4.8, 0.5);
    nav[1].position.set(10, 4.8, 0.5);
    root.add(...nav);
    let hp = 1;
    return {
      kind: 'evac',
      object: root,
      setHp(f) {
        hp = f;
      },
      destroy() {
        root.rotation.z = 0.15;
        glowMat.color.setRGB(0.4, 0.05, 0);
      },
      update(dt, t) {
        const on = Math.sin(t * 4) > 0.6;
        nav.forEach((n) => (n.visible = on));
        glowMat.color.setRGB(0.38, 0.78, 1).multiplyScalar(3 + Math.sin(t * 7) * 0.6);
        if (hp < 0.4) glowMat.color.multiplyScalar(Math.random() < 0.2 ? 0.2 : 1);
      },
    };
  }

  // ----------------------------------------------------------------------------------- props from the sim
  function setPropState(id, st) {
    const slots = propSlots.get(id);
    const base = propBase.get(id);
    if (!slots || !base) return;
    if (st.broken) {
      _m.makeScale(0, 0, 0);
    } else {
      propMatrix({ ...base, x: st.pos.x, y: st.pos.y, z: st.pos.z, yaw: st.yaw ?? base.yaw }, _m, 1, {
        pitch: st.pitch || 0,
        roll: st.roll || 0,
      });
    }
    for (const { mesh, index } of slots) {
      mesh.setMatrixAt(index, _m);
      mesh.instanceMatrix.needsUpdate = true;
      // a prop thrown out of its block: grow the block's bounds so it is never culled while in view
      if (!st.broken) {
        const bs = mesh.boundingSphere;
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        const need =
          bs.center.distanceTo(_p.set(st.pos.x, st.pos.y, st.pos.z)) +
          mesh.geometry.boundingSphere.radius * 2;
        if (need > bs.radius) bs.radius = need;
      }
    }
  }

  const city = {
    group,
    markers,
    addObjective,
    setPropState,
    propObject: () => null,
    clearObjectives() {
      for (const o of objectives) markers.remove(o.object);
      objectives.length = 0;
      for (const l of objLights) {
        l.intensity = 0;
        l.userData.free = true;
      }
    },
    resetProps() {
      for (const [id, base] of propBase) setPropState(id, { pos: base, yaw: base.yaw });
      for (const m of instanced) m.computeBoundingSphere(); // every prop is back in its block
    },
    update(dt, focus) {
      uTime.value += dt;
      lightT -= dt;
      if (lightT <= 0 && focus) {
        lightT = 0.35;
        placeLights(focus);
      }
      for (const l of pls) l.intensity += ((l.userData.target || 0) - l.intensity) * Math.min(1, dt * 3);
      for (const o of objectives) o.update(dt, uTime.value);
    },
    stats() {
      return { instanced: instanced.length };
    },
  };
  return city;

  // ----------------------------------------------------------------------------------- helpers
  function signMaterial(k) {
    if (!M.atlas) M.atlas = makeAtlas();
    return new THREE.MeshBasicMaterial({
      map: M.atlas,
      color: new THREE.Color(k, k, k),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: true,
    });
  }

  function makeCarParts(kind) {
    const van = kind === 'van';
    const T = PROP_TYPES[kind];
    const L = T.d;
    const W = T.w * 0.94;
    const s = new THREE.Shape();
    const hf = L / 2;
    if (!van) {
      s.moveTo(-hf, 0.32);
      s.lineTo(-hf, 0.66);
      s.quadraticCurveTo(-hf + 0.05, 0.8, -hf + 0.35, 0.84);
      s.lineTo(-hf + 1.3, 0.96);
      s.lineTo(hf - 0.9, 1.0);
      s.quadraticCurveTo(hf - 0.05, 0.98, hf, 0.82);
      s.lineTo(hf, 0.4);
      s.lineTo(hf - 0.1, 0.3);
      s.lineTo(-hf + 0.1, 0.3);
    } else {
      s.moveTo(-hf, 0.36);
      s.lineTo(-hf, 0.95);
      s.quadraticCurveTo(-hf + 0.1, 1.1, -hf + 0.6, 1.12);
      s.lineTo(-hf + 1.3, 2.15);
      s.lineTo(hf - 0.05, 2.25);
      s.lineTo(hf, 2.2);
      s.lineTo(hf, 0.36);
    }
    s.closePath();
    const bev = 0.05;
    const body = new THREE.ExtrudeGeometry(s, {
      depth: W - bev * 2,
      bevelEnabled: true,
      bevelSize: bev,
      bevelThickness: bev,
      bevelSegments: 2,
      curveSegments: 6,
    });
    body.translate(0, 0, -(W - bev * 2) / 2);
    body.rotateY(-Math.PI / 2);
    let glass;
    const trim = [];
    if (!van) {
      const g = new THREE.Shape();
      g.moveTo(-hf + 1.35, 0.97);
      g.lineTo(-hf + 2.1, 1.42);
      g.lineTo(hf - 1.45, 1.44);
      g.lineTo(hf - 0.85, 1.0);
      g.closePath();
      const gw = W * 0.86;
      glass = new THREE.ExtrudeGeometry(g, {
        depth: gw,
        bevelEnabled: true,
        bevelSize: 0.03,
        bevelThickness: 0.04,
        bevelSegments: 1,
      });
      glass.translate(0, 0, -gw / 2);
      glass.rotateY(-Math.PI / 2);
      const roof = new THREE.BoxGeometry(gw * 0.98, 0.05, L - 3.5).translate(
        0,
        1.46,
        (-hf + 2.1 + (hf - 1.45)) / 2,
      );
      trim.push(roof);
    } else {
      const parts = [
        new THREE.BoxGeometry(W + 0.02, 0.7, 1.4).translate(0, 1.6, -hf + 1.6),
        new THREE.BoxGeometry(W * 0.92, 0.85, 0.05).rotateX(-0.75).translate(0, 1.6, -hf + 0.95),
      ];
      glass = mergeGeometries(parts);
    }
    const ax = W / 2 - 0.08;
    const zs = van ? [-hf + 0.95, hf - 1.0] : [-hf + 0.85, hf - 0.8];
    const r = van ? 0.36 : 0.33;
    const ws = wheelSet(ax, zs, r, 0.24);
    const head = mergeGeometries(
      [-1, 1].map((sd) =>
        new THREE.BoxGeometry(0.42, 0.13, 0.06).translate(sd * (W / 2 - 0.35), van ? 0.85 : 0.7, -hf - 0.03),
      ),
    );
    const tail = mergeGeometries(
      [-1, 1].map((sd) =>
        new THREE.BoxGeometry(0.35, van ? 0.35 : 0.12, 0.06).translate(
          sd * (W / 2 - 0.25),
          van ? 1.1 : 0.8,
          hf + 0.02,
        ),
      ),
    );
    // body detail, merged into the trim (same draw call): dark wheel arches framing the tyres, a sill along
    // each side between them, mirrors at the A-pillars and door handles, so a parked car stops reading as a
    // slab with discs stuck on (cheap: ~200 triangles a car, all instanced)
    for (const z of zs)
      for (const sd of [-1, 1])
        trim.push(
          new THREE.TorusGeometry(r + 0.07, 0.05, 3, 7, Math.PI)
            .scale(1, 1, 0.6)
            .rotateY(Math.PI / 2)
            .translate(sd * (W / 2 + 0.01), r, z),
        );
    const sill = zs[1] - zs[0] - 2 * (r + 0.14);
    for (const sd of [-1, 1]) {
      trim.push(
        new THREE.BoxGeometry(0.05, 0.1, sill).translate(sd * (W / 2 + 0.005), 0.36, (zs[0] + zs[1]) / 2),
      );
      trim.push(
        new THREE.BoxGeometry(0.16, 0.1, 0.18).translate(
          sd * (W / 2 + 0.07),
          van ? 1.55 : 1.0,
          van ? -hf + 1.25 : -hf + 1.45,
        ),
      );
      if (!van)
        for (const z of [-0.15, 0.85])
          trim.push(new THREE.BoxGeometry(0.03, 0.04, 0.2).translate(sd * (W / 2 + 0.012), 0.84, z));
    }
    trim.push(new THREE.BoxGeometry(W - 0.1, 0.16, 0.12).translate(0, 0.38, -hf - 0.02));
    trim.push(new THREE.BoxGeometry(W - 0.1, 0.16, 0.12).translate(0, 0.38, hf + 0.02));
    trim.push(new THREE.BoxGeometry(W * 0.5, 0.18, 0.04).translate(0, van ? 0.75 : 0.55, -hf - 0.04));
    for (const g of [body, glass]) {
      g.deleteAttribute('uv');
    }
    return {
      body: toPlain(body),
      glass: toPlain(glass),
      wheels: ws.tires,
      rims: ws.rims,
      head: toPlain(head),
      tail: toPlain(tail),
      trim: toPlain(mergeGeometries(trim.map(toPlain))),
    };
  }

  function wheelSet(ax, zs, r, w) {
    const tires = [];
    const rims = [];
    for (const z of zs)
      for (const sd of [-1, 1]) {
        tires.push(new THREE.CylinderGeometry(r, r, w, 18).rotateZ(Math.PI / 2).translate(sd * ax, r, z));
        // rim face stands proud of the tyre wall with a raised hub, so the chrome catches light (it sat
        // 1 cm out before and the wheels read as plain black discs)
        rims.push(
          new THREE.CylinderGeometry(r * 0.64, r * 0.64, w + 0.05, 12)
            .rotateZ(Math.PI / 2)
            .translate(sd * ax, r, z),
          new THREE.CylinderGeometry(r * 0.2, r * 0.26, 0.06, 8)
            .rotateZ((-sd * Math.PI) / 2)
            .translate(sd * (ax + w / 2 + 0.045), r, z),
        );
      }
    return {
      tires: toPlain(mergeGeometries(tires.map(toPlain))),
      rims: toPlain(mergeGeometries(rims.map(toPlain))),
    };
  }
}

function toPlain(g) {
  // keep only position/normal (+uv when present on all) so differently built geometries merge
  const out = new THREE.BufferGeometry();
  const ng = g.index ? g.toNonIndexed() : g;
  out.setAttribute('position', ng.attributes.position);
  if (ng.attributes.normal) out.setAttribute('normal', ng.attributes.normal);
  else out.computeVertexNormals();
  return out;
}

function setAtlasUV(g, i) {
  const cols = 2;
  const rows = 4;
  const cx = i % cols;
  const cy = Math.floor(i / cols) % rows;
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) {
    uv.setXY(k, (cx + uv.getX(k)) / cols, 1 - (cy + 1 - uv.getY(k)) / rows);
  }
}

function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 512);
  BRANDS.forEach(([text, col], i) => {
    const x = (i % 2) * 512;
    const y = Math.floor(i / 2) * 128;
    g.save();
    g.translate(x + 256, y + 64);
    // frame tube
    g.strokeStyle = col;
    g.lineWidth = 3;
    g.shadowColor = col;
    g.shadowBlur = 18;
    g.globalAlpha = 0.55;
    g.strokeRect(-240, -52, 480, 104);
    g.globalAlpha = 1;
    const size = text.length > 8 ? 54 : 70;
    g.font = `700 ${size}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [blur, w, a] of [
      [30, 10, 0.5],
      [14, 5, 0.8],
      [0, 2, 1],
    ]) {
      g.shadowBlur = blur;
      g.lineWidth = w;
      g.globalAlpha = a;
      g.strokeStyle = col;
      g.strokeText(text, 0, 4);
    }
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.shadowBlur = 6;
    g.fillText(text, 0, 4);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rnd(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
