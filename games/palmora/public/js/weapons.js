/* Palmora weapons: guns bought at the gun shop, carried and switched on foot, aimed over the shoulder and
   fired as hitscan shots along the camera's aim (or at the nearest person in front, on touch screens and
   controllers). A shot can hit a person, a vehicle, a wall or the ground, each with its own mark; every shot
   scares the people around, and the police come when they hear it or someone is hit.
   The rounds you carry are saved (S.ammo, the magazine included); what is in the magazine is not. */
'use strict';

const WPN_DEFS = {
  pistol: {
    name: 'Pistol',
    blurb: '9 mm semi-automatic · 12-round magazine',
    price: 750,
    mag: 12,
    dmg: 34,
    rate: 0.22, // seconds between shots at the fastest
    spread: 0.008,
    range: 120,
    reload: 1.35,
    box: 36, // rounds in a box of ammunition
    boxPrice: 45,
    max: 360,
    kick: 0.022,
    vdmg: 8, // damage to a vehicle
  },
};
const WPN_LIST = Object.keys(WPN_DEFS); // the order switching goes through, after bare hands
const WPN = {
  cur: null,
  raise: 0, // 0 lowered .. 1 up and aimed
  zoom: 0, // the camera's pull in over the shoulder
  aimHeld: false, // right mouse button
  trig: false, // left mouse button
  cool: 0,
  reloadT: 0,
  mag: {},
  sinceShot: 9,
  target: null, // auto-aim: a person
  tgtT: 0,
  mesh: null,
  meshId: null,
  kick: 0,
  rec: 0, // recoil still to settle back out of the view
  hitT: 0,
  helped: false,
};
const WPN_v = new V3(),
  WPN_o = new V3(),
  WPN_d = new V3(),
  WPN_m = new V3();
const WPN_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 });
const WPN_BOX = new THREE.BoxGeometry(1, 1, 1);

/* ---- the guns themselves: real proportions, merged into one mesh. Gun space: +z down the barrel, +y up,
   origin at the middle of the grip where the hand closes ---- */
function WPN_model(id) {
  const parts = [],
    q = new THREE.Quaternion(),
    e = new THREE.Euler();
  const B = (w, h, d, x, y, z, c, rx) => {
    q.setFromEuler(e.set(rx || 0, 0, 0));
    parts.push({
      g: WPN_BOX,
      m: new THREE.Matrix4().compose(new V3(x, y, z), q, new V3(w, h, d)),
      c: col3(c),
    });
  };
  if (id === 'pistol') {
    const poly = 0x1c1d1f,
      steel = 0x383b40,
      dark = 0x0c0c0d;
    B(0.03, 0.105, 0.046, 0, -0.004, -0.014, poly, 0.22); // grip, raked back like a real one
    B(0.032, 0.01, 0.05, 0, -0.058, -0.026, dark, 0.22); // magazine base plate
    B(0.03, 0.026, 0.158, 0, 0.058, 0.048, poly); // frame
    B(0.031, 0.031, 0.186, 0, 0.085, 0.044, steel); // slide
    B(0.033, 0.024, 0.03, 0, 0.084, -0.02, 0x2c2f33); // rear serrations
    B(0.014, 0.014, 0.006, 0, 0.083, 0.138, dark); // the muzzle
    B(0.024, 0.006, 0.052, 0, 0.03, 0.064, poly); // trigger guard
    B(0.006, 0.026, 0.006, 0, 0.04, 0.09, poly);
    B(0.006, 0.02, 0.008, 0, 0.038, 0.05, dark); // trigger
    B(0.006, 0.009, 0.008, 0, 0.104, 0.128, dark); // front sight
    B(0.026, 0.009, 0.01, 0, 0.104, -0.038, dark); // rear sight
  }
  const m = new THREE.Mesh(mergeParts(parts, true), WPN_MAT);
  m.castShadow = true;
  m.userData.muzzle = new V3(0, 0.084, 0.15);
  return m;
}
// the gun in the right hand: barrel down the forearm, grip across the fist
function WPN_hold(id) {
  if (WPN.meshId === id && WPN.mesh) return WPN.mesh;
  if (WPN.mesh) {
    WPN.mesh.parent && WPN.mesh.parent.remove(WPN.mesh);
    WPN.mesh.geometry.dispose();
  }
  WPN.mesh = id ? WPN_model(id) : null;
  WPN.meshId = id;
  if (WPN.mesh) {
    WPN.mesh.position.set(0, -RIG.fo - 0.05, 0.004);
    WPN.mesh.rotation.x = Math.PI / 2;
  }
  return WPN.mesh;
}
function WPN_muzzle(out) {
  const m = WPN.mesh;
  if (!m || !m.parent) return out.set(PL.x, PL.y + 1.35, PL.z);
  m.updateWorldMatrix(true, false);
  return out.copy(m.userData.muzzle).applyMatrix4(m.matrixWorld);
}

/* ---- owning, switching and ammunition ---- */
function WPN_owned() {
  return WPN_LIST.filter((id) => S.guns.includes(id));
}
function WPN_ammo(id) {
  return (S.ammo && S.ammo[id]) || 0;
}
function WPN_select(id, quiet) {
  if (id && !S.guns.includes(id)) return;
  WPN.cur = id;
  WPN.reloadT = 0;
  WPN.target = null;
  if (id && WPN.mag[id] === undefined) WPN.mag[id] = Math.min(WPN_DEFS[id].mag, WPN_ammo(id));
  if (!quiet) {
    sfx(id ? 'draw' : 'holster');
    toast(id ? WPN_DEFS[id].name : 'Hands free', 900);
  }
  WPN_hud(true);
}
function WPN_cycle(dir) {
  const list = [null, ...WPN_owned()];
  if (list.length < 2) {
    if (!dir) toast('No weapons yet. The gun shop is on the map.', 1800);
    return;
  }
  const i = list.indexOf(WPN.cur);
  WPN_select(list[(i + (dir || 1) + list.length) % list.length]);
}
function WPN_give(id, rounds) {
  if (!S.guns.includes(id)) S.guns.push(id);
  WPN_addAmmo(id, rounds);
}
function WPN_addAmmo(id, n) {
  const d = WPN_DEFS[id];
  S.ammo[id] = Math.min(d.max, WPN_ammo(id) + n);
  if (WPN.mag[id] === undefined || WPN.mag[id] === 0) WPN.mag[id] = Math.min(d.mag, S.ammo[id]);
  WPN_hud(true);
}
function WPN_reload() {
  const id = WPN.cur;
  if (!id || WPN.reloadT > 0) return;
  const d = WPN_DEFS[id];
  if (WPN.mag[id] >= d.mag || WPN_ammo(id) <= WPN.mag[id]) return;
  WPN.reloadT = d.reload;
  sfx('reload');
}

/* ---- keyboard, mouse and controller (touch uses the FIRE button, see input.js) ---- */
addEventListener('keydown', (e) => {
  if (IN.blocked || e.repeat || STATE !== 'play') return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyT') WPN_cycle(1);
  else if (e.code === 'Digit1') WPN_select(null);
  else if (/^Digit[2-9]$/.test(e.code)) {
    const id = WPN_owned()[+e.code.slice(5) - 2];
    if (id) WPN_select(id);
  }
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (IN.blocked || MOBILE) return;
  // the first click only captures the mouse: shots need it captured (or the drag-to-look fallback held)
  if (e.button === 0 && (document.pointerLockElement === renderer.domElement || WPN.aimHeld)) WPN.trig = true;
  if (e.button === 2) WPN.aimHeld = true;
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) WPN.trig = false;
  if (e.button === 2) WPN.aimHeld = false;
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => (WPN.trig = WPN.aimHeld = false));
// can the player use a gun right now?
function WPN_ready() {
  return (
    STATE === 'play' &&
    PL.state === 'foot' &&
    !PL.indoor &&
    !PL.swim &&
    !PL.para &&
    !PL.freefall &&
    !PL.climb &&
    !(PL.knock > 0) &&
    !PL.enter &&
    PL.exitT >= 1
  );
}
// raised: the body turns to the aim and walks instead of running
function WPN_aiming() {
  return WPN.cur !== null && WPN.raise > 0.4;
}
// the heading the body turns to while aiming, or null
function WPN_faceH() {
  if (!WPN.cur || WPN.raise < 0.15) return null;
  const t = WPN.target;
  return t ? Math.atan2(t.x - PL.x, t.z - PL.z) : CAM.yaw;
}

/* ---- auto-aim (touch, controller): the nearest person in front, in plain view ---- */
function WPN_valid(p) {
  return p && !p.gone && p.state !== 'knocked' && !p.dead && d2(p.x, p.z, PL.x, PL.z) < 48 * 48;
}
function WPN_pickTarget() {
  let best = null,
    bs = 1e9;
  const cone = IN.mode === 'touch' ? 0.62 : 0.42;
  for (const p of PEDS) {
    if (!WPN_valid(p)) continue;
    const dx = p.x - PL.x,
      dz = p.z - PL.z,
      dd = Math.hypot(dx, dz);
    if (dd < 0.8 || Math.abs(p.y - PL.y) > 8) continue;
    const da = Math.abs(wrapA(Math.atan2(dx, dz) - CAM.yaw));
    if (da > cone) continue;
    const s = da * 40 + dd + (p.cop && WANTED.level ? -6 : 0);
    if (s >= bs) continue;
    if (segBlock(PL.x, PL.y + 1.45, PL.z, p.x, p.y + 1.25, p.z) < 1) continue;
    best = p;
    bs = s;
  }
  return best;
}

/* ---- a shot: what the ray meets first ---- */
const WPN_HIT = { t: 0, kind: null, obj: null, head: false, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 };
function WPN_cast(O, D, t0, range) {
  const H = WPN_HIT;
  H.t = range;
  H.kind = null;
  H.obj = null;
  H.head = false;
  // walls, roofs and everything solid
  const ax = O.x + D.x * t0,
    ay = O.y + D.y * t0,
    az = O.z + D.z * t0;
  const f = segBlock(ax, ay, az, O.x + D.x * range, O.y + D.y * range, O.z + D.z * range);
  if (f < 1) {
    H.t = t0 + f * (range - t0);
    H.kind = 'world';
  }
  // the ground (the street under the shot, refined once where it lands), and the sea
  if (D.y < -0.004) {
    let g = Math.max(groundAt(PL.x, PL.z, PL.y + 0.5), 0);
    let tg = (O.y - g) / -D.y;
    if (tg > t0 && tg < H.t) {
      g = groundAt(O.x + D.x * tg, O.z + D.z * tg, O.y + D.y * tg + 0.5);
      tg = (O.y - g) / -D.y;
    }
    if (tg > t0 && tg < H.t) {
      H.t = tg;
      H.kind = isWater(O.x + D.x * tg, O.z + D.z * tg) ? 'water' : 'ground';
    }
  }
  // people: an upright capsule each
  const hl = Math.hypot(D.x, D.z);
  if (hl > 1e-4)
    for (const p of PEDS) {
      if (p.state === 'knocked' || p.gone) continue;
      const rx = p.x - O.x,
        rz = p.z - O.z;
      const tc = (rx * D.x + rz * D.z) / (hl * hl);
      if (tc < t0 || tc > H.t + 0.5) continue;
      const cx = O.x + D.x * tc - p.x,
        cz = O.z + D.z * tc - p.z,
        dh = cx * cx + cz * cz,
        r = 0.27;
      if (dh > r * r) continue;
      const t = tc - Math.sqrt(r * r - dh) / hl,
        y = O.y + D.y * t - p.y;
      if (t < t0 || t > H.t || y < 0.05 || y > 1.72) continue;
      H.t = t;
      H.kind = 'ped';
      H.obj = p;
      H.head = y > 1.46;
    }
  // vehicles: a box each, turned with the vehicle
  for (const v of VEHICLES) {
    if (v === PL.veh) continue;
    const rx = v.pos.x - O.x,
      rz = v.pos.z - O.z,
      reach = v.def.len * 0.6 + 1;
    const tc = rx * D.x + rz * D.z;
    if (tc < t0 - reach || tc > H.t + reach) continue;
    const s = Math.sin(v.h),
      c = Math.cos(v.h);
    const ox = O.x - v.pos.x,
      oy = O.y - v.pos.y,
      oz = O.z - v.pos.z;
    const lo = [ox * c - oz * s, oy, ox * s + oz * c],
      ld = [D.x * c - D.z * s, D.y, D.x * s + D.z * c];
    const mn = [-v.def.wid / 2, 0.15, -v.def.len / 2],
      mx = [v.def.wid / 2, v.def.hgt * 0.92, v.def.len / 2];
    let a = t0,
      b = H.t,
      ok = true;
    for (let k = 0; k < 3 && ok; k++) {
      if (Math.abs(ld[k]) < 1e-9) {
        if (lo[k] < mn[k] || lo[k] > mx[k]) ok = false;
        continue;
      }
      let u = (mn[k] - lo[k]) / ld[k],
        w = (mx[k] - lo[k]) / ld[k];
      if (u > w) [u, w] = [w, u];
      a = Math.max(a, u);
      b = Math.min(b, w);
      if (a > b) ok = false;
    }
    if (ok && a < H.t) {
      H.t = a;
      H.kind = 'veh';
      H.obj = v;
    }
  }
  H.x = O.x + D.x * H.t;
  H.y = O.y + D.y * H.t;
  H.z = O.z + D.z * H.t;
  return H;
}

/* ---- firing ---- */
function WPN_fire() {
  const id = WPN.cur,
    d = WPN_DEFS[id];
  if (WPN.mag[id] <= 0) {
    if (WPN_ammo(id) > 0) WPN_reload();
    else if (WPN.cool <= 0) {
      sfx('dry');
      WPN.cool = 0.35;
      toast('Out of ammo. Buy more at the gun shop.', 1500);
    }
    return;
  }
  WPN.mag[id]--;
  S.ammo[id] = Math.max(0, WPN_ammo(id) - 1);
  WPN.cool = d.rate;
  WPN.sinceShot = 0;
  WPN.kick = 1;
  const mz = WPN_muzzle(WPN_m);
  // where the shot goes: the camera's aim, or the target's chest; a little spread, more when moving
  const moving = Math.hypot(PL.vx, PL.vz) > 1;
  const sp = d.spread * (moving ? 2.2 : 1) * (WPN.raise < 0.8 ? 2 : 1);
  let t0;
  const tg = WPN.target;
  if (tg && WPN_valid(tg)) {
    WPN_o.copy(mz);
    WPN_d.set(tg.x, tg.y + 1.22, tg.z)
      .sub(mz)
      .normalize();
    t0 = 0.05;
  } else {
    WPN_o.copy(camera.position);
    camera.getWorldDirection(WPN_d);
    // skip whatever is between the camera and you
    t0 =
      Math.max(
        0,
        (PL.x - WPN_o.x) * WPN_d.x + (PL.y + 1.3 - WPN_o.y) * WPN_d.y + (PL.z - WPN_o.z) * WPN_d.z,
      ) + 0.35;
  }
  WPN_d.x += rand(-sp, sp);
  WPN_d.y += rand(-sp, sp);
  WPN_d.z += rand(-sp, sp);
  WPN_d.normalize();
  const H = WPN_cast(WPN_o, WPN_d, t0, d.range);
  // the bullet itself leaves the muzzle: something right in front of the barrel stops it first
  if (H.kind !== null || !tg) {
    const f = segBlock(mz.x, mz.y, mz.z, H.x, H.y, H.z);
    if (f < 0.98) {
      H.x = mz.x + (H.x - mz.x) * f;
      H.y = mz.y + (H.y - mz.y) * f;
      H.z = mz.z + (H.z - mz.z) * f;
      H.kind = 'world';
      H.obj = null;
    }
  }
  // flash, smoke, the spent case and the tracer
  const fx = WPN_d.x,
    fz = WPN_d.z;
  FX_spawn(FX_KIND.mflash, mz.x + fx * 0.04, mz.y, mz.z + fz * 0.04, 0, 0, 0);
  FX_spawn(FX_KIND.gunsmoke, mz.x, mz.y, mz.z, fx * 0.8, 0.25, fz * 0.8);
  const rx = Math.cos(PL.h),
    rz = -Math.sin(PL.h);
  FX_spawn(FX_KIND.brass, mz.x - fx * 0.12, mz.y + 0.02, mz.z - fz * 0.12, -rx * 2.2, 2.4, -rz * 2.2).gy =
    PL.y + 0.02;
  WPN_tracer(mz, H);
  sfx('shot');
  CAM.shake = Math.min(1, CAM.shake + 0.07);
  // the muzzle climbs, then settles back on target (see updateWeapons)
  if (!WPN.target) {
    const k = d.kick * (0.7 + Math.random() * 0.5);
    CAM.pitch -= k;
    WPN.rec += k;
  }
  WPN_impact(H, d);
  WPN_alarm(H);
  WPN_hud(true);
  if (WPN.mag[id] <= 0 && WPN_ammo(id) > 0) setTimeout(WPN_reload, 180);
}
function WPN_impact(H, d) {
  if (H.kind === 'ped') {
    const p = H.obj,
      dmg = d.dmg * (H.head ? 3.2 : 1);
    p.hp = (p.hp === undefined ? 100 : p.hp) - dmg;
    WPN_flashHit();
    FX_burst('hit', H.x, H.y, H.z, 1.2, 5);
    if (p.hp <= 0) {
      knockPed(p, WPN_d.x * 2.6, WPN_d.z * 2.6, 3);
      p.vy = 0.6;
      p.down = 1e9; // they stay down
      p.dead = true;
      p.spin = 0;
    } else {
      // hit but standing: a stagger, then running for it (an officer keeps coming)
      if (!p.cop) {
        p.thx = PL.x;
        p.thz = PL.z;
        p.state = 'flee';
        p.t = 0;
      }
      p.x += WPN_d.x * 0.12;
      p.z += WPN_d.z * 0.12;
    }
    sfx('hitflesh', Math.hypot(H.x - PL.x, H.z - PL.z));
  } else if (H.kind === 'veh') {
    const v = H.obj;
    v.damage(d.vdmg);
    FX_crash(H.x, H.y, H.z, -WPN_d.x, -WPN_d.z, 6);
    sfx('ricochet', Math.hypot(H.x - PL.x, H.z - PL.z));
  } else if (H.kind === 'water') {
    emit('spray', H.x, WATER_Y + 0.05, H.z, 0, 2.4, 0, 6);
  } else if (H.kind) {
    // a chip off the wall or the street: a puff of grit and a spark or two
    FX_spawn(
      FX_KIND.chip,
      H.x - WPN_d.x * 0.05,
      H.y - WPN_d.y * 0.05,
      H.z - WPN_d.z * 0.05,
      -WPN_d.x,
      0.4,
      -WPN_d.z,
    );
    for (let i = 0; i < 3; i++)
      FX_spawn(
        FX_KIND.spark,
        H.x,
        H.y,
        H.z,
        -WPN_d.x * 3 + rand(-2, 2),
        rand(0.5, 3),
        -WPN_d.z * 3 + rand(-2, 2),
      ).gy = H.y - 2;
    sfx('impact', Math.hypot(H.x - PL.x, H.z - PL.z));
  }
}
// gunfire empties the street; hitting someone, or shooting where the police can hear, is a crime
function WPN_alarm(H) {
  for (const p of PEDS) {
    if (p.cop || p.state === 'knocked' || p.state === 'flee' || p.state === 'getup' || p.state === 'dodge')
      continue;
    const dd = d2(p.x, p.z, PL.x, PL.z);
    if (dd > 38 * 38 && d2(p.x, p.z, H.x, H.z) > 14 * 14) continue;
    p.thx = PL.x;
    p.thz = PL.z;
    p.state = dd < 12 * 12 && Math.random() < 0.5 ? 'cower' : 'flee';
    p.t = 0;
  }
  if (H.kind === 'ped')
    WPN_crime(
      H.obj.cop ? (H.obj.dead ? 4 : 3) : H.obj.dead ? 2 : 1,
      H.obj.cop ? 'Shot an officer' : 'Shot someone',
    );
  else if (policeNear(PL.x, PL.z, 70)) WPN_crime(1, 'Shots fired');
}
function WPN_crime(atLeast, why) {
  if (WANTED.level < atLeast) addWanted(atLeast - WANTED.level, why);
  else TR_witness();
}

/* ---- the tracer: a bright streak from the barrel that fades in a blink ---- */
const WPN_TR = [];
const WPN_TR_MAT = new THREE.MeshBasicMaterial({
  color: 0xffe2a0,
  transparent: true,
  opacity: 0.9,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  fog: false,
});
const WPN_TR_GEO = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
function WPN_tracer(a, H) {
  let m = WPN_TR.find((x) => !x.visible);
  if (!m) {
    if (WPN_TR.length >= 4) m = WPN_TR[0];
    else {
      m = new THREE.Mesh(WPN_TR_GEO, WPN_TR_MAT.clone());
      m.frustumCulled = false;
      m.renderOrder = 4;
      scene.add(m);
      WPN_TR.push(m);
    }
  }
  const len = Math.hypot(H.x - a.x, H.y - a.y, H.z - a.z);
  // only the far part of the path: the streak starts a little out of the barrel, like a real tracer's glow
  const s = Math.min(1.2, len * 0.3);
  m.position.set(a.x + WPN_d.x * s, a.y + WPN_d.y * s, a.z + WPN_d.z * s);
  m.lookAt(H.x, H.y, H.z);
  m.scale.set(0.014, 0.014, Math.max(0.01, len - s));
  m.material.opacity = 0.85;
  m.visible = true;
  m.userData.t = 0.06;
}
function WPN_tracers(dt) {
  for (const m of WPN_TR) {
    if (!m.visible) continue;
    m.userData.t -= dt;
    m.material.opacity = Math.max(0, m.userData.t / 0.06) * 0.85;
    if (m.userData.t <= 0) m.visible = false;
  }
}

/* ---- the arms: both hands on the gun, pointing where you aim ---- */
function WPN_mix(o, x, z, w) {
  o.rotation.x += (x - o.rotation.x) * w;
  if (z !== null) o.rotation.z += (z - o.rotation.z) * w;
}
function WPN_pose(P) {
  if (!WPN.cur || PL.state !== 'foot' || PL.para || PL.freefall || PL.swim) return;
  const AR = P.armR,
    AL = P.armL,
    r = WPN.raise;
  // lowered: the gun hangs by your thigh, pointing at the ground ahead
  const low = 1 - r;
  if (low > 0.01) {
    WPN_mix(AR.g, -0.18, 0.06, low * 0.65);
    WPN_mix(AR.elbow, -0.42, null, low * 0.65);
  }
  if (r <= 0.01) {
    P.head.rotation.x = 0;
    return;
  }
  // up: the shoulder follows the aim, the elbow nearly straight; the left hand cups the right
  const t = WPN.target;
  let pitch = CAM.pitch * 0.92 - 0.14;
  if (t) pitch = Math.atan2(PL.y + 1.4 - (t.y + 1.22), Math.max(1, Math.hypot(t.x - PL.x, t.z - PL.z)));
  pitch = clamp(pitch, -1.1, 1.1);
  const k = WPN.kick * 0.22;
  WPN_mix(AR.g, -Math.PI / 2 + pitch - k, 0.16, r);
  WPN_mix(AR.elbow, -0.06 - k * 0.6, null, r);
  WPN_mix(AL.g, -Math.PI / 2 + pitch + 0.08 - k, -0.5, r);
  WPN_mix(AL.elbow, -0.14, null, r);
  // the head and eyes line up behind the sights
  P.head.rotation.x = pitch * 0.5 * r;
}

/* ---- the HUD: the weapon and its rounds top right, a crosshair while aiming ---- */
let WPN_hudKey = '';
function WPN_hud(force) {
  const el = $('UI_wpn');
  if (!el) return;
  const id = WPN.cur,
    owned = S.guns && S.guns.length;
  const key = !owned ? '' : id ? id + WPN.mag[id] + '/' + WPN_ammo(id) + (WPN.reloadT > 0) : 'fist';
  if (!force && key === WPN_hudKey) return;
  WPN_hudKey = key;
  el.hidden = !owned;
  if (!owned) return;
  if (!id) el.innerHTML = `${UI_icon('fist')}<span class="nm">Hands</span>`;
  else {
    const left = WPN_ammo(id) - WPN.mag[id];
    el.innerHTML = `${UI_icon('pistol')}<span class="am"><b>${WPN.reloadT > 0 ? '··' : WPN.mag[id]}</b><small>${Math.max(0, left)}</small></span>`;
  }
  el.classList.toggle('empty', !!id && WPN_ammo(id) <= 0);
}
function WPN_flashHit() {
  WPN.hitT = 0.18;
}
function WPN_crosshair(dt) {
  const el = $('UI_xh');
  if (!el) return;
  WPN.hitT = Math.max(0, WPN.hitT - dt);
  const t = WPN.target,
    show = WPN.cur && WPN.raise > 0.5 && STATE === 'play';
  if (!show) {
    if (!el.hidden) el.hidden = true;
    return;
  }
  el.hidden = false;
  let x = innerWidth / 2,
    y = innerHeight / 2;
  if (t && WPN_valid(t)) {
    WPN_v.set(t.x, t.y + 1.22, t.z).project(camera);
    if (WPN_v.z < 1) {
      x = (WPN_v.x * 0.5 + 0.5) * innerWidth;
      y = (-WPN_v.y * 0.5 + 0.5) * innerHeight;
    }
  }
  el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  el.classList.toggle('lock', !!t);
  el.classList.toggle('hit', WPN.hitT > 0);
}

/* ---- every frame ---- */
function updateWeapons(dt) {
  WPN_tracers(dt);
  WPN_crosshair(dt);
  WPN.cool -= dt;
  WPN.sinceShot += dt;
  WPN.kick = Math.max(0, WPN.kick - dt * 9);
  if (WPN.rec > 0) {
    const back = Math.min(WPN.rec, WPN.rec * dt * 7 + dt * 0.01);
    CAM.pitch += back;
    WPN.rec -= back;
  }
  const ready = WPN_ready() && WPN.cur !== null;
  // the gun shows in your hand on foot, stays out of sight in vehicles, water and shops
  const show = WPN.cur && PL.state === 'foot' && !PL.indoor && !PL.swim && STATE === 'play';
  const m = WPN_hold(WPN.cur);
  if (m) {
    const hand = PL.P.armR.elbow;
    if (m.parent !== hand) hand.add(m);
    m.visible = !!show;
  }
  // a controller: the left trigger aims, the right fires; the bumpers switch weapons on foot
  let padAim = false,
    padFire = false;
  if (PAD.s && PL.state === 'foot' && !IN.blocked) {
    padAim = PAD.s.b[6] > 0.3;
    padFire = PAD.s.b[7] > 0.3;
    if (PAD.hit && (PAD.hit[4] || PAD.hit[5])) WPN_cycle(PAD.hit[4] ? -1 : 1);
  }
  const touchFire = !!touchHeld.fire;
  const fire = (WPN.trig || padFire || touchFire) && !IN.blocked,
    aim = (WPN.aimHeld || padAim) && !IN.blocked;
  const want = ready && (aim || fire || WPN.sinceShot < 1.1) ? 1 : 0;
  WPN.raise = damp(WPN.raise, want, want ? (fire ? 22 : 12) : 6, dt);
  WPN.zoom = damp(WPN.zoom, !ready ? 0 : aim ? 1 : want ? 0.4 : 0, 7, dt);
  if (!ready) {
    WPN.target = null;
    WPN.reloadT = 0;
    $('touch').classList.toggle('armed', false);
    return;
  }
  $('touch').classList.toggle('armed', true);
  // auto-aim for thumbs and sticks; the mouse aims freely
  if (IN.mode !== 'kb' && (aim || fire)) {
    if ((WPN.tgtT -= dt) <= 0 || !WPN_valid(WPN.target)) {
      WPN.tgtT = 0.2;
      const keep =
        WPN_valid(WPN.target) &&
        segBlock(PL.x, PL.y + 1.45, PL.z, WPN.target.x, WPN.target.y + 1.25, WPN.target.z) >= 1;
      if (!keep) WPN.target = WPN_pickTarget();
    }
    // the view eases round onto the target
    const t = WPN.target;
    if (t) CAM.yaw += wrapA(Math.atan2(t.x - PL.x, t.z - PL.z) - CAM.yaw) * Math.min(1, dt * 4);
  } else WPN.target = null;
  if (WPN.reloadT > 0) {
    WPN.reloadT -= dt;
    if (WPN.reloadT <= 0) {
      const id = WPN.cur;
      WPN.mag[id] = Math.min(WPN_DEFS[id].mag, WPN_ammo(id));
      WPN_hud(true);
    }
  } else if (fire && WPN.cool <= 0 && WPN.raise > 0.45) {
    // semi-automatic: one shot per pull with the mouse; held, a thumb or trigger fires at the gun's rate
    WPN_fire();
    if (WPN.trig && IN.mode === 'kb') WPN.cool = Math.max(WPN.cool, WPN_DEFS[WPN.cur].rate * 1.4);
  }
  if (!WPN.helped && SET.help) {
    WPN.helped = true;
    toast(
      MOBILE
        ? 'Hold FIRE to shoot: it aims at whoever is in front of you. Tap the gun (top right) to switch.'
        : 'Right mouse to aim, left click to shoot, R reloads. T or 1/2 switches weapons.',
      6000,
    );
  }
  WPN_hud(false);
}
// tapping the weapon on the HUD switches (touch)
(() => {
  const el = $('UI_wpn');
  if (el)
    el.addEventListener('click', () => {
      if (STATE === 'play' && !IN.blocked) WPN_cycle(1);
    });
})();
