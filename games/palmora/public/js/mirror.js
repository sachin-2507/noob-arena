/* Wet streets at night, as in any photo of one: every lit window, sign, street lamp, signal and tail light stands on
   its head in the road, sharp in a puddle and drawn out into a long streak on the rough asphalt round it.
   What glows is drawn once more, from below the road looking up, into a small picture of its own (MIR.rt), and the
   ground's shader (FX_wetPatch in env.js) lays that picture over the wet. The second drawing is cheap: a scene of
   twins (MIR.scene) sharing the city's shapes, each in the plainest material there is, with no lights or shadows; walls
   are black and only hide what is behind them. It is done only at night, in the wet, out of doors */
const MIR = { scene: null, cam: null, rt: null, twins: [], mats: new Map(), cars: null, out: true };
const MIR_U = { fxMir: { value: null }, fxMirK: { value: 0 }, fxMirR: { value: new THREE.Vector2(1, 1) } };
const MIR_CARS = 40, // vehicles whose lamps show, at most, four lamps each
  MIR_M = new THREE.Matrix4(),
  MIR_FLIP = new THREE.Matrix4().makeScale(1, -1, 1),
  MIR_S = new THREE.Vector2();
const MIR_can = () => !!Q().mir && renderer.capabilities.isWebGL2;

// how many looks at the picture each bit of ground or sea takes, by quality
const MIR_taps = () => `\n#define MIR_TAPS ${Q().aa ? 9 : 6}\n`,
  MIR_key = () => (MIR_can() ? 'm' + (Q().aa ? 9 : 6) : '');

// the plain stand-in for one of the city's materials, or null if it neither glows nor hides anything
function MIR_mat(src) {
  let e = MIR.mats.get(src);
  if (e !== undefined) return e;
  e = null;
  const o = { side: THREE.BackSide, toneMapped: false }; // (a mirrored view turns every triangle inside out)
  if (src.isMeshBasicMaterial && !src.transparent) {
    const m = new THREE.MeshBasicMaterial({
      ...o,
      map: src.map,
      color: src.color,
      vertexColors: src.vertexColors,
    });
    m.onBeforeCompile = src.onBeforeCompile;
    m.customProgramCacheKey = src.customProgramCacheKey;
    e = { m, src: null };
  } else if (src.emissiveMap || (src.emissive && src.emissive.getHex()))
    e = { m: new THREE.MeshBasicMaterial({ ...o, map: src.emissiveMap }), src };
  else if (src === WMAT.bricks || src === WMAT.container)
    e = { m: new THREE.MeshBasicMaterial({ ...o, color: 0 }), src: null };
  MIR.mats.set(src, e);
  return e;
}
function MIR_build() {
  MIR.scene = new THREE.Scene();
  MIR.scene.background = new THREE.Color(0);
  MIR.scene.fog = new THREE.Fog(0, 100, 900);
  // (both keep the matrices they are given here: drawing would work them out again, and put the eye at 0, 0, 0)
  MIR.scene.updateMatrixWorld = () => {};
  MIR.cam = new THREE.PerspectiveCamera();
  MIR.cam.updateMatrixWorld = () => {};
  WORLD.updateMatrixWorld();
  WORLD.traverse((s) => {
    if (!s.isMesh || Array.isArray(s.material)) return;
    const e = s.userData.mir ? { m: s.userData.mir } : MIR_mat(s.material);
    if (!e) return;
    let t;
    if (s.isInstancedMesh) {
      t = new THREE.InstancedMesh(s.geometry, e.m, 0);
      t.instanceMatrix = s.instanceMatrix;
      t.instanceColor = s.instanceColor;
    } else t = new THREE.Mesh(s.geometry, e.m);
    t.frustumCulled = s.frustumCulled;
    t.matrixAutoUpdate = false;
    t.matrixWorld.copy(s.matrixWorld);
    MIR.scene.add(t);
    // where it is and how far off it still counts: a lone sign or a lamp not as far as a street of windows
    let at = null,
      far = 1e9;
    if (s.userData.mirFar) {
      at = s.geometry.boundingSphere.clone().applyMatrix4(s.matrixWorld);
      far = s.userData.mirFar;
    } else if (s.frustumCulled) {
      if (!s.geometry.boundingSphere) s.geometry.computeBoundingSphere();
      at = s.geometry.boundingSphere.clone().applyMatrix4(s.matrixWorld);
      far = at.radius + (s.material.map && !s.isInstancedMesh && at.radius > 30 ? 420 : 190);
    }
    MIR.twins.push([t, s, at, far]);
  });
  // every solid block of the city, a hand's breadth inside its walls, so that nothing shines through a building.
  // (not the ones with a lit room drawn inside them: the store, the engine hall)
  const rooms = [];
  for (const [t] of MIR.twins)
    if (
      !t.isInstancedMesh &&
      t.material.map &&
      t.geometry.boundingSphere &&
      t.geometry.boundingSphere.radius < 20
    )
      rooms.push(t.geometry.boundingSphere.center);
  const solid = COLS.filter(
    (c) =>
      !c.r &&
      c.y1 - Math.max(c.y0, 0) > 2.4 &&
      Math.max(c.x1 - c.x0, c.z1 - c.z0) > 3 &&
      Math.min(c.x1 - c.x0, c.z1 - c.z0) > 0.15 &&
      !rooms.some((p) => p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1),
  );
  const box = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0, side: THREE.BackSide }),
    solid.length,
  );
  solid.forEach((c, i) => {
    const y0 = Math.max(c.y0, 0),
      sx = Math.max(0.1, c.x1 - c.x0 - 0.5),
      sz = Math.max(0.1, c.z1 - c.z0 - 0.5),
      sy = c.y1 - y0 - 0.2;
    MIR_M.makeScale(sx, sy, sz).setPosition((c.x0 + c.x1) / 2, y0 + sy / 2, (c.z0 + c.z1) / 2);
    box.setMatrixAt(i, MIR_M);
  });
  box.frustumCulled = false;
  MIR.scene.add(box);
  // the lamps of the vehicles about
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'color'])
    g.setAttribute(
      k,
      new THREE.BufferAttribute(new Float32Array(MIR_CARS * 12), 3).setUsage(THREE.DynamicDrawUsage),
    );
  MIR.cars = new THREE.Points(
    g,
    new THREE.PointsMaterial({ vertexColors: true, sizeAttenuation: true, toneMapped: false }),
  );
  MIR.cars.frustumCulled = false;
  MIR.scene.add(MIR.cars);
}
function MIR_lamps(eye) {
  const p = MIR.cars.geometry.attributes.position,
    c = MIR.cars.geometry.attributes.color;
  let n = 0;
  for (const v of VEHICLES) {
    if (n > MIR_CARS * 4 - 4) break;
    if (
      v.dead ||
      v.parked ||
      !v.driver ||
      !v.def.len ||
      v.kind === 'heli' ||
      v.kind === 'plane' ||
      v.kind === 'boat'
    )
      continue;
    const f = Math.sin(v.h),
      k = Math.cos(v.h),
      dx = eye.position.x - v.pos.x,
      dz = eye.position.z - v.pos.z,
      d = Math.hypot(dx, dz) || 1;
    if (d > 160) continue;
    const ahead = (dx * f + dz * k) / d, // 1: we look it in the face, -1: at its back
      front = ahead > 0,
      power = Math.pow(Math.abs(ahead), 0.6) * (front ? 9 : v.ctl.brk > 0 || v.ctl.hb > 0 ? 5 : 2),
      end = (v.def.len / 2) * (front ? 1 : -1),
      wid = v.kind === 'bike' ? 0 : (v.def.wid || 1.8) * 0.38;
    for (const s of [-1, 1]) {
      p.setXYZ(n, v.pos.x + f * end + k * wid * s, v.pos.y + 0.72, v.pos.z + k * end - f * wid * s);
      if (front) c.setXYZ(n, power, power * 0.92, power * 0.78);
      else c.setXYZ(n, power, power * 0.06, power * 0.04);
      n++;
      if (!wid) break;
    }
  }
  p.needsUpdate = c.needsUpdate = true;
  MIR.cars.geometry.setDrawRange(0, n);
}
// is the sea near enough, from here, to show the city in it?
function MIR_seaNear(p) {
  if (!MIR.out || p.y > 260 || p.y < WATER_Y) return false;
  const inland = Math.min(p.x - LAND.x0, LAND.x1 - p.x, p.z - LAND.z0, LAND.z1 - p.z);
  return inland < (p.y > 14 ? 520 : 170);
}
/* called before every frame is drawn (main.js) */
function MIR_render(eye = camera, force = false) {
  const wet = FX_WET_U.value > 0.02 && eye.position.y < 70,
    sea = MIR_seaNear(eye.position),
    k = force ? 1 : MIR_can() && (wet || sea) ? clamp((NIGHTF - 0.1) / 0.4, 0, 1) : 0;
  MIR_U.fxMirK.value = k;
  if (!k || !MIR_can()) return;
  if (!MIR.scene) MIR_build();
  renderer.getDrawingBufferSize(MIR_S);
  MIR_U.fxMirR.value.set(1 / MIR_S.x, 1 / MIR_S.y);
  const sc = Q().mir,
    w = Math.max(2, Math.round(MIR_S.x * sc)),
    h = Math.max(2, Math.round(MIR_S.y * sc));
  if (!MIR.rt) {
    const half = renderer.extensions.has('EXT_color_buffer_float');
    MIR.rt = new THREE.WebGLRenderTarget(w, h, {
      type: half ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearMipmapLinearFilter,
      generateMipmaps: true,
    });
    MIR_U.fxMir.value = MIR.rt.texture;
  } else if (MIR.rt.width !== w || MIR.rt.height !== h) MIR.rt.setSize(w, h);
  for (const e of MIR.mats.values())
    if (e && e.src) e.m.color.copy(e.src.emissive).multiplyScalar(e.src.emissiveIntensity * (sea ? 1.7 : 1));
  for (const [t, s, at, far] of MIR.twins) {
    let on = !at || at.center.distanceToSquared(eye.position) < far * far * (sea ? 9 : 1); // (a skyline shows from far out)
    for (let q = s; q && q !== WORLD; q = q.parent) if (!q.visible) on = false;
    t.visible = on;
    if (s.isInstancedMesh) t.count = s.count;
    if (s.userData.mirMove) t.matrixWorld.copy(s.matrixWorld);
  }
  MIR_lamps(eye);
  MIR.cars.material.size = 0.5 * sc;
  if (scene.fog) {
    MIR.scene.fog.near = scene.fog.near * (sea ? 2 : 0.5);
    MIR.scene.fog.far = scene.fog.far * (sea ? 1.6 : 1);
  }
  // the same eye, as far below the road (or the sea) as it is above it
  eye.updateMatrixWorld();
  const C = MIR.cam;
  // (about the sea's level by the shore, which is near enough the road's as well)
  MIR_FLIP.elements[13] = sea ? 2 * WATER_Y : 0;
  C.matrixWorld.copy(MIR_FLIP).multiply(eye.matrixWorld);
  C.matrixWorldInverse.copy(C.matrixWorld).invert();
  C.projectionMatrix.copy(eye.projectionMatrix);
  C.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
  renderer.setRenderTarget(MIR.rt);
  renderer.render(MIR.scene, C);
  renderer.setRenderTarget(null);
}
/* the ground's side of it, after the wet patch has worked out fxPud (how much of a puddle this is) */
// (the one borrowed lamp, ROOM_LIGHT, must not flash in the wet as well: the lamps it stands for are in the picture)
const MIR_LAMP = '\nreflectedLight.directSpecular *= 1.0 - 0.92 * fxWet * fxMirK;';
const MIR_HEAD = 'uniform sampler2D fxMir; uniform float fxMirK; uniform vec2 fxMirR;';
const MIR_CODE = `
        if (fxMirK > 0.001 && fxWet > 0.001) {
          vec3 mU = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          float mC = clamp(dot(normalize(vViewPosition), mU), 0.0, 1.0);
          // the ripples and the stones push it about, more up and down than sideways
          vec3 mN = normal - mU * dot(normal, mU);
          vec2 mP = gl_FragCoord.xy * fxMirR + clamp(mN.xy * vec2(0.12, 0.3), -0.06, 0.06);
          float mG = texture2D(fxNoise, vFxP * 3.1).r - 0.5, mD = texture2D(fxNoise, vFxP * 0.13).g;
          // the film of water lies unevenly
          float mW = mix(mix(0.3, 0.85, smoothstep(0.3, 0.7, mD)), 1.0, fxPud);
          // (a puddle is a clear mirror once the rain stops; while it falls the rings break it up)
          float mS = mix(0.13, mix(0.004, 0.03, fxRainI), fxPud), mL = mix(2.2, fxRainI * 0.8, fxPud), mT = 0.0;
          vec3 mA = vec3(0.0);
          for (int i = 0; i < MIR_TAPS; i++) {
            float t = (float(i) + 0.5 + mG) / float(MIR_TAPS) * 2.0 - 1.0, q = exp(-t * t * 2.5);
            mA += texture2DLodEXT(fxMir, mP + vec2(0.0, t * mS), mL).rgb * q;
            mT += q;
          }
          totalEmissiveRadiance += mA / mT * (0.02 + 0.98 * pow(1.0 - mC, 5.0)) * mW * fxWet * fxMirK;
        }`;
/* and the sea's: every wave tips the picture its own way, and further out, where the waves are smaller than a pixel,
   a long smear stands in for them. That is what draws each light out into a path across the bay */
const MIR_SEA = `
        if (fxMirK > 0.001) {
          vec3 sU = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, sN = normal - sU * dot(normal, sU);
          float sD = length(vViewPosition), sS = mix(0.2, 0.27, smoothstep(10.0, 260.0, sD)), sT = 0.0;
          vec2 sP = gl_FragCoord.xy * fxMirR + clamp(sN.xy * vec2(0.22, 0.9), -0.24, 0.24);
          float sJ = texture2D(fxNoise, vFxW.xz * 0.21 + vec2(fxTime * 0.03, -fxTime * 0.02)).g - 0.5;
          vec3 sA = vec3(0.0);
          // (the slopes that lean this way are the ones we see, so it reaches towards the horizon more than away)
          for (int i = 0; i < MIR_TAPS; i++) {
            float t = (float(i) + 0.5 + sJ) / float(MIR_TAPS) * 2.0 - 1.0, q = exp(-t * t * 2.0);
            sA += texture2DLodEXT(fxMir, sP + vec2(sJ * 0.012, (t + 0.45) * sS), 2.6).rgb * q;
            sT += q;
          }
          totalEmissiveRadiance += sA / sT * (0.02 + 0.98 * fxF) * (1.0 - fxFoam) * fxMirK * 6.5;
        }`;
