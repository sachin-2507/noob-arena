/* Turning player input into movement, throws and actions; the camera. */

/* ================= player ================= */
const keys = {};
let mouseL = false,
  mouseR = false,
  release = false,
  locked = false,
  camYaw = 0,
  camPitch = 0.15,
  aimBlend = 0,
  wantSwap = false;
const tState = { mx: 0, my: 0 };
const camF = new V3(),
  camR = new V3(),
  aimP = new V3(),
  _pp = new V3(),
  _pv = new V3();
function aimDir(out) {
  return out.set(
    Math.sin(camYaw) * Math.cos(camPitch),
    Math.sin(camPitch),
    Math.cos(camYaw) * Math.cos(camPitch),
  );
}
function playerThrowDir(p, speed, out) {
  throwOrigin(p, _pp);
  aimDir(camF);
  aimPoint(camera.position, camF, 140, aimP);
  const t = solveBallistic(_pp, aimP, speed, out);
  if (t > 0 && aimP.distanceTo(camera.position) < 138) return out;
  _pv.subVectors(aimP, _pp).setY(0).normalize();
  const el = clamp(camPitch + 0.14, -1.2, 1.1);
  return out.set(_pv.x * Math.cos(el), Math.sin(el), _pv.z * Math.cos(el));
}
function playerControl(p, dt) {
  p.wish.set(0, 0, 0);
  p.wantJump = false;
  p.wantSprint = false;
  if (state !== 'play') {
    p.charging = false;
    return;
  }
  const f = _ab.set(Math.sin(camYaw), 0, Math.cos(camYaw)),
    r = _ar.set(-Math.cos(camYaw), 0, Math.sin(camYaw));
  const K = SET.kb;
  if (keys[K.fwd]) p.wish.add(f);
  if (keys[K.back]) p.wish.sub(f);
  if (keys[K.right]) p.wish.add(r);
  if (keys[K.left]) p.wish.sub(r);
  if (tState.mx || tState.my) {
    p.wish.addScaledVector(f, -tState.my).addScaledVector(r, tState.mx);
  }
  const wl = p.wish.length();
  if (wl > 1) p.wish.divideScalar(wl);
  if (padMove.x || padMove.y) p.wish.addScaledVector(f, -padMove.y).addScaledVector(r, padMove.x);
  const pw = p.wish.length();
  if (pw > 1) p.wish.divideScalar(pw);
  p.wantSprint =
    ((keys[K.sprint] && keys[K.fwd]) ||
      Math.hypot(tState.mx, tState.my) > 0.92 ||
      Math.hypot(padMove.x, padMove.y) > 0.93) &&
    !p.charging;
  p.wantJump = !!(keys[K.jump] || padJump || tState.jump);
  let dy = camYaw - p.yaw;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  p.yaw += dy * Math.min(1, dt * 16);
  if (keys.ArrowLeft) camYaw += dt * 2.2 * sens;
  if (keys.ArrowRight) camYaw -= dt * 2.2 * sens;
  if (keys.ArrowUp) camPitch = clamp(camPitch + dt * 1.5 * IY(), -1.2, 1.3);
  if (keys.ArrowDown) camPitch = clamp(camPitch - dt * 1.5 * IY(), -1.2, 1.3);
  if (p.sel !== 'water' && !(p.ammo[p.sel] > 0)) {
    p.sel = 'water';
    renderBar();
  }
  if (mouseL && p.throwCd <= 0 && p.frozen <= 0 && p.state === 'alive') {
    p.charging = true;
    p.charge = Math.min(1, p.charge + dt / 0.75);
  }
  const canT = p.throwCd <= 0 && p.frozen <= 0 && p.state === 'alive' && p.active;
  if (release) {
    release = false;
    if (p.state === 'alive' && (p.charging || canT)) {
      const sp = 14 + p.charge * 18 * (p.sel === 'mega' ? 0.8 : 1);
      throwBalloon(p, playerThrowDir(p, sp, _pv).clone(), sp, p.sel);
      p.throwBuf = 0;
    } else if (p.state === 'alive') p.throwBuf = 0.5;
  } else if (p.throwBuf > 0) {
    p.throwBuf -= dt;
    if (canT && !mouseL) {
      p.throwBuf = 0;
      throwBalloon(p, playerThrowDir(p, 14, _pv).clone(), 14, p.sel);
    }
  }
}
function pressAbility() {
  const p = player;
  if (!p.ability || state !== 'play') return;
  aimDir(camF);
  aimPoint(camera.position, camF, 40, aimP);
  if (hdist(aimP, p.pos) > 35) aimP.copy(p.pos).addScaledVector(_ab.set(camF.x, 0, camF.z).normalize(), 30);
  useAbility(p, aimP);
}
function nearCrate(p) {
  let bc = null,
    bd = 2.6;
  for (const cr of crates) {
    if (cr.open) continue;
    const d = hdist(p.pos, cr.pos);
    if (d < bd && Math.abs(cr.pos.y - p.pos.y) < 2.2) {
      bd = d;
      bc = cr;
    }
  }
  return bc;
}
function swapTarget(p) {
  if (!p.ability) return null;
  let best = null,
    bd = 1.8;
  for (const it of items) {
    if (it.d.k !== 'ab' || it.d.t === p.ability || (it.noSwap && time < it.noSwap)) continue;
    const d = hdist(p.pos, it.pos);
    if (d < bd && Math.abs(p.pos.y + 0.7 - it.pos.y) < 1.8) {
      bd = d;
      best = it;
    }
  }
  return best;
}
function pressUse() {
  const p = player;
  if (p.state !== 'alive' || state !== 'play') return;
  const bc = nearCrate(p);
  if (bc) {
    openCrate(bc);
    return;
  }
  const it = swapTarget(p);
  if (it) {
    for (const o of items) o.swap = false;
    it.swap = time + 1.5;
  }
}
function cycleType(d) {
  const p = player,
    av = TYPES.filter((t) => t === 'water' || p.ammo[t] > 0);
  let i = av.indexOf(p.sel);
  i = (i + d + av.length) % av.length;
  p.sel = av[i];
  renderBar();
}
const trajG = new THREE.BufferGeometry();
trajG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(120 * 3), 3));
const traj = new THREE.Line(
  trajG,
  new THREE.LineDashedMaterial({
    color: 0xffffff,
    dashSize: 0.25,
    gapSize: 0.18,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  }),
);
traj.frustumCulled = false;
traj.renderOrder = 5;
scene.add(traj);
const land = new THREE.Mesh(
  new THREE.RingGeometry(0.35, 0.5, 32),
  new THREE.MeshBasicMaterial({
    color: 0xffd23f,
    transparent: true,
    opacity: 0.9,
    depthTest: false,
    side: THREE.DoubleSide,
  }),
);
land.renderOrder = 6;
scene.add(land);
const _tp = new V3(),
  _tvv = new V3(),
  _tn = new V3();
function updTraj() {
  const p = player;
  const show = state === 'play' && p.charging && p.state === 'alive' && p.active;
  traj.visible = land.visible = show;
  if (!show) return;
  const sp = 14 + p.charge * 18 * (p.sel === 'mega' ? 0.8 : 1);
  playerThrowDir(p, sp, _tvv);
  _tvv.multiplyScalar(sp).addScaledVector(p.vel, 0.4);
  throwOrigin(p, _tp);
  const a = trajG.attributes.position;
  let n = 0;
  for (; n < 118; n++) {
    a.setXYZ(n, _tp.x, _tp.y, _tp.z);
    _tvv.y -= G * 0.025;
    _tp.addScaledVector(_tvv, 0.025);
    const g = terrainH(_tp.x, _tp.z);
    let hit = _tp.y < g;
    if (!hit)
      for (const b of near(_tp.x, _tp.z))
        if (!b.off && sphereBox(_tp, 0.05, b, _tn) >= 0) {
          hit = true;
          break;
        }
    if (!hit && isWater(_tp.x, _tp.z) && _tp.y < WATER_Y) {
      hit = true;
      _tn.set(0, 1, 0);
    }
    if (hit) {
      n++;
      a.setXYZ(n, _tp.x, _tp.y, _tp.z);
      n++;
      land.position.copy(_tp);
      if (_tp.y < g + 0.3) tNormal(_tp.x, _tp.z, _tn);
      land.lookAt(_tn.add(_tp));
      land.position.addScaledVector(UP, 0.05);
      break;
    }
  }
  trajG.setDrawRange(0, n);
  a.needsUpdate = true;
  traj.computeLineDistances();
  land.material.color.set(BT[p.sel].c);
}

/* ================= camera ================= */
const _cp2 = new V3(),
  _cd = new V3(),
  _cl = new V3();
let menuAng = 0;
const PREVIEW = (() => {
  for (let i = 0; i < 60; i++) {
    const a = i * 0.7,
      r = 11 + i * 0.2;
    const x = FTN.x + Math.cos(a) * r,
      z = FTN.z + Math.sin(a) * r;
    if (spotFree(x, z, 3.5) && pads.every((p) => hdist(p.pos, { x, z }) > 4) && roadD(x, z) > 4)
      return new V3(x, terrainH(x, z), z);
  }
  return new V3(FTN.x + 12, terrainH(FTN.x + 12, FTN.z), FTN.z);
})();
function updCamera(dt) {
  if (state === 'menu') {
    menuAng += dt * 0.12;
    const a = Math.atan2(FTN.x - PREVIEW.x, FTN.z - PREVIEW.z) + Math.sin(menuAng) * 0.5;
    const wide = innerWidth > 760;
    _cl.set(Math.sin(a), 0, Math.cos(a));
    camera.position.copy(PREVIEW).addScaledVector(_cl, 3.3).addScaledVector(UP, 1.15);
    _cd.set(-_cl.z, 0, _cl.x);
    camera.lookAt(
      _cp2
        .copy(PREVIEW)
        .addScaledVector(UP, 0.75)
        .addScaledVector(_cd, wide ? 1.05 : 0)
        .addScaledVector(_cl, wide ? 0 : -0.6),
    );
    camera.fov = wide ? 52 : 62;
    camera.updateProjectionMatrix();
    return;
  }
  const p = player;
  aimBlend = lerp(aimBlend, mouseR && p.state === 'alive' ? 1 : 0, 1 - Math.exp(-dt * 12));
  const tgt = _cp2;
  if (p.state === 'ragdoll') tgt.copy(p.J[PEL]).addScaledVector(UP, 0.8);
  else tgt.copy(p.pos).addScaledVector(UP, 1.25);
  aimDir(camF);
  camR.set(-Math.cos(camYaw), 0, Math.sin(camYaw));
  const dist = lerp(4, 2, aimBlend),
    side = lerp(0.7, 0.55, aimBlend);
  const pivot = _cl.copy(tgt).addScaledVector(camR, side).addScaledVector(UP, 0.15);
  _cd.copy(camF).negate();
  let d = rayBoxes(pivot, _cd, dist) - 0.25;
  for (let s = 0.3; s < d; s += 0.3) {
    const x = pivot.x + _cd.x * s,
      y = pivot.y + _cd.y * s,
      z = pivot.z + _cd.z * s;
    if (y < terrainH(x, z) + 0.25) {
      d = s - 0.2;
      break;
    }
  }
  d = Math.max(0.3, d);
  camera.position.copy(pivot).addScaledVector(_cd, d);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.6);
    camera.position.x += (Math.random() * 2 - 1) * shake * 0.25;
    camera.position.y += (Math.random() * 2 - 1) * shake * 0.25;
  }
  camera.lookAt(_cd.copy(pivot).addScaledVector(camF, 20));
  const sprint = p.wantSprint && Math.hypot(p.vel.x, p.vel.z) > 6 ? 6 : 0;
  camera.fov = lerp(camera.fov, lerp(72, 55, aimBlend) + sprint, 1 - Math.exp(-dt * 8));
  camera.updateProjectionMatrix();
}
