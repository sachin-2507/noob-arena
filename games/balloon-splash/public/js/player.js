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
  p.gaze = camPitch;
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
const _white = new THREE.Color(1, 1, 1);
/* Where a throw would go: a string of clear drops running along the way, and a ring where it comes down. */
const BEADS = 44;
const trajG = new THREE.BufferGeometry();
trajG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BEADS * 3), 3));
trajG.setAttribute('color', new THREE.BufferAttribute(new Float32Array(BEADS * 4), 4));
const aimPic = (w, draw) => {
  const c = document.createElement('canvas');
  c.width = c.height = w;
  draw(c.getContext('2d'), w / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.encoding = THREE.sRGBEncoding;
  return t;
};
const traj = new THREE.Points(
  trajG,
  new THREE.PointsMaterial({
    size: 0.17,
    vertexColors: true,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    map: aimPic(64, (g, r) => {
      const a = g.createRadialGradient(r, r, 0, r, r, r);
      a.addColorStop(0, 'rgba(255,255,255,1)');
      a.addColorStop(0.55, 'rgba(255,255,255,1)');
      a.addColorStop(0.72, 'rgba(20,40,50,0.75)');
      a.addColorStop(1, 'rgba(20,40,50,0)');
      g.fillStyle = a;
      g.fillRect(0, 0, r * 2, r * 2);
    }),
  }),
);
// never smaller than a few pixels, however far off
traj.material.onBeforeCompile = (o) => {
  o.vertexShader = o.vertexShader.replace(
    'gl_PointSize *= ( scale / - mvPosition.z );',
    'gl_PointSize = max( gl_PointSize * scale / - mvPosition.z, scale * 0.019 );',
  );
};
traj.frustumCulled = false;
traj.renderOrder = 5;
scene.add(traj);
const land = new THREE.Mesh(
  new THREE.PlaneGeometry(1.5, 1.5),
  new THREE.MeshBasicMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    map: aimPic(256, (g, r) => {
      const a = g.createRadialGradient(r, r, 0, r, r, r * 0.8);
      a.addColorStop(0, 'rgba(255,255,255,0.05)');
      a.addColorStop(1, 'rgba(255,255,255,0.3)');
      g.fillStyle = a;
      g.arc(r, r, r * 0.8, 0, 7);
      g.fill();
      for (const [w, c] of [
        [r * 0.2, 'rgba(15,32,40,0.5)'],
        [r * 0.11, '#fff'],
      ]) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.arc(r, r, r * 0.8, 0, 7);
        g.stroke();
      }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(r, r, r * 0.09, 0, 7);
      g.fill();
    }),
  }),
);
land.renderOrder = 6;
scene.add(land);
const _tp = new V3(),
  _tvv = new V3(),
  _tn = new V3(),
  _to = new V3(),
  _tb = new V3();
function updTraj() {
  const p = player;
  const show = state === 'play' && p.charging && p.state === 'alive' && p.active;
  traj.visible = land.visible = show;
  if (!show) return;
  const sp = 14 + p.charge * 18 * (p.sel === 'mega' ? 0.8 : 1);
  playerThrowDir(p, sp, _tvv);
  _tvv.multiplyScalar(sp).addScaledVector(p.vel, 0.4);
  throwOrigin(p, _tp);
  const { position: a, color: k } = trajG.attributes;
  const SPACE = 0.62;
  let n = 0,
    run = 0, // how far along
    next = 0.5 + ((time * 1.6) % 1) * SPACE,
    hit = false;
  for (let i = 0; i < 150 && !hit; i++) {
    _to.copy(_tp);
    _tvv.y -= G * 0.025;
    _tp.addScaledVector(_tvv, 0.025);
    const l = _to.distanceTo(_tp);
    const g = terrainH(_tp.x, _tp.z);
    hit = _tp.y < g;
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
    for (; next < run + l && n < BEADS; next += next < 12 ? SPACE : SPACE * 1.6) {
      _tb.copy(_to).lerp(_tp, (next - run) / l);
      a.setXYZ(n, _tb.x, _tb.y, _tb.z);
      k.setXYZW(n++, 1, 1, 1, Math.min(0.95, (next - 0.4) * 0.7));
    }
    run += l;
    if (hit) {
      land.position.copy(_tp);
      if (_tp.y < g + 0.3) tNormal(_tp.x, _tp.z, _tn);
      // as easy to see far off as near by: bigger, and turned a little to the eye
      const d = camera.position.distanceTo(_tp);
      _tb.subVectors(camera.position, _tp).multiplyScalar(clamp(d / 40, 0, 0.6) / d);
      land.lookAt(_tn.add(_tb).add(_tp));
      land.position.addScaledVector(UP, 0.05);
      land.scale.setScalar(clamp(d / 14, 0.8, 5));
    }
  }
  land.visible = hit;
  trajG.setDrawRange(0, n);
  a.needsUpdate = k.needsUpdate = true;
  land.material.color.set(BT[p.sel].c).lerp(_white, 0.35);
}

/* ================= camera ================= */
const _cp2 = new V3(),
  _cd = new V3(),
  _cl = new V3();
let menuAng = 0;
/* The menu: your otter on the promenade in the low sun, the town and the mountains behind it. */
const PREVIEW_YAW = 0.86;
const PREVIEW = (() => {
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4,
      r = Math.sqrt(i) * 1.2;
    const x = 34 + Math.cos(a) * r,
      z = 33 + Math.sin(a) * r;
    if (spotFree(x, z, 2.4) && pads.every((p) => hdist(p.pos, { x, z }) > 5) && roadD(x, z) > 2)
      return new V3(x, groundAt(x, z, 2), z);
  }
  return new V3(FTN.x + 12, terrainH(FTN.x + 12, FTN.z), FTN.z);
})();
function updCamera(dt) {
  if (state === 'menu') {
    menuAng += dt * 0.12;
    const a = PREVIEW_YAW + Math.sin(menuAng) * 0.16;
    const wide = innerWidth > 760;
    _cl.set(Math.sin(a), 0, Math.cos(a));
    camera.position.copy(PREVIEW).addScaledVector(_cl, 3.3).addScaledVector(UP, 1.15);
    _cd.set(-_cl.z, 0, _cl.x);
    camera.lookAt(
      _cp2
        .copy(PREVIEW)
        // on a phone held upright it stands over the menu, not behind it
        .addScaledVector(UP, wide ? 0.75 : -0.42)
        .addScaledVector(_cd, wide ? 1.05 : 0),
    );
    camera.fov = wide ? 52 : 60;
    camera.updateProjectionMatrix();
    return;
  }
  const p = player;
  aimBlend = lerp(aimBlend, mouseR && p.state === 'alive' ? 1 : 0, 1 - Math.exp(-dt * 12));
  const tgt = _cp2;
  if (p.state === 'ragdoll') tgt.copy(p.J[PEL]).addScaledVector(UP, 0.8);
  else tgt.copy(p.pos).addScaledVector(UP, 1.25 - (p.lag || 0));
  aimDir(camF);
  camR.set(-Math.cos(camYaw), 0, Math.sin(camYaw));
  const dist = lerp(4, 2, aimBlend);
  // over the right shoulder, unless a wall or a pillar is right there
  tgt.y += 0.15;
  const side = Math.max(0, Math.min(lerp(0.7, 0.55, aimBlend), rayBoxes(tgt, camR, 1.1) - 0.32));
  const pivot = _cl.copy(tgt).addScaledVector(camR, side);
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
  for (const b of balls) {
    // (a beach ball behind you must not swallow the lens)
    const k = (b.pos.x - pivot.x) * _cd.x + (b.pos.y - pivot.y) * _cd.y + (b.pos.z - pivot.z) * _cd.z;
    const off2 = pivot.distanceToSquared(b.pos) - k * k,
      R = b.r + 0.3;
    if (k > 0 && off2 < R * R) d = Math.min(d, k - Math.sqrt(R * R - off2));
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
