/* Water spray and splash particles. */

/* ================= particles ================= */
const ND = MOBILE ? 1400 : 2200,
  dropMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.8,
      envMapIntensity: 1.6,
    }),
    ND,
  );
dropMesh.frustumCulled = false;
dropMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(dropMesh);
const dP = new Float32Array(ND * 3),
  dV = new Float32Array(ND * 3),
  dL = new Float32Array(ND),
  dS = new Float32Array(ND);
let dI = 0;
{
  const z = new THREE.Matrix4().makeScale(0, 0, 0),
    c = new THREE.Color(1, 1, 1);
  for (let i = 0; i < ND; i++) {
    dropMesh.setMatrixAt(i, z);
    dropMesh.setColorAt(i, c);
  }
}
const _dc = new THREE.Color();
function drop(x, y, z, vx, vy, vz, size, color, life = 1.6) {
  const i = dI;
  dI = (dI + 1) % ND;
  dP[i * 3] = x;
  dP[i * 3 + 1] = y;
  dP[i * 3 + 2] = z;
  dV[i * 3] = vx;
  dV[i * 3 + 1] = vy;
  dV[i * 3 + 2] = vz;
  dL[i] = life;
  dS[i] = size;
  dropMesh.setColorAt(i, _dc.set(color));
  dropMesh.instanceColor.needsUpdate = true;
}
function sprayAt(p, n, count, color, spd = 5, size = 0.06, inherit) {
  if (LOWFX) count = Math.ceil(count * 0.6);
  for (let i = 0; i < count; i++) {
    let vx = rand(-1, 1),
      vy = rand(-1, 1),
      vz = rand(-1, 1);
    const l = Math.hypot(vx, vy, vz) || 1;
    const s = rand(0.3, 1) * spd;
    vx = (vx / l) * s + n.x * s * 0.9;
    vy = (vy / l) * s + n.y * s * 0.9 + rand(0, 2);
    vz = (vz / l) * s + n.z * s * 0.9;
    if (inherit) {
      vx += inherit.x * 0.25;
      vy += inherit.y * 0.1;
      vz += inherit.z * 0.25;
    }
    drop(p.x, p.y, p.z, vx, vy, vz, size * rand(0.5, 1.4), color, rand(0.8, 1.8));
  }
}
const _dm = new THREE.Matrix4(),
  _dq = new THREE.Quaternion(),
  _dv = new V3(),
  _dp = new V3(),
  _ds = new V3(),
  _zm = new THREE.Matrix4().makeScale(0, 0, 0);
function updDrops(dt) {
  for (let i = 0; i < ND; i++) {
    if (dL[i] <= 0) continue;
    dL[i] -= dt;
    const k = i * 3;
    if (dL[i] <= 0) {
      dropMesh.setMatrixAt(i, _zm);
      continue;
    }
    dV[k + 1] -= G * 1.2 * dt;
    const dr = 1 - 0.4 * dt;
    dV[k] *= dr;
    dV[k + 2] *= dr;
    dP[k] += dV[k] * dt;
    dP[k + 1] += dV[k + 1] * dt;
    dP[k + 2] += dV[k + 2] * dt;
    const x = dP[k],
      y = dP[k + 1],
      z = dP[k + 2];
    let g = terrainH(x, z);
    if (g < WATER_Y && isWater(x, z)) g = WATER_Y;
    if (y < g + 0.02) {
      dL[i] = 0;
      dropMesh.setMatrixAt(i, _zm);
      continue;
    }
    if (y < g + 15) {
      for (const b of near(x, z))
        if (
          !b.off &&
          x > b.min.x &&
          x < b.max.x &&
          z > b.min.z &&
          z < b.max.z &&
          y < b.max.y &&
          y > b.min.y
        ) {
          dL[i] = 0;
          break;
        }
      if (dL[i] <= 0) {
        dropMesh.setMatrixAt(i, _zm);
        continue;
      }
    }
    _dv.set(dV[k], dV[k + 1], dV[k + 2]);
    const sp = _dv.length();
    if (sp > 0.01) _dq.setFromUnitVectors(UP, _dv.divideScalar(sp));
    const s = dS[i] * Math.min(1, dL[i] * 3);
    _dm.compose(_dp.set(x, y, z), _dq, _ds.set(s, s * (1 + Math.min(sp * 0.09, 2.2)), s));
    dropMesh.setMatrixAt(i, _dm);
  }
  dropMesh.instanceMatrix.needsUpdate = true;
}
function splatTex() {
  return canvasTex(128, 128, (c) => {
    c.fillStyle = '#fff';
    for (let i = 0; i < 14; i++) {
      const a = rng() * 6.28,
        d = rng() * 20;
      c.beginPath();
      c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 10 + rng() * 16, 0, 7);
      c.fill();
    }
    for (let i = 0; i < 9; i++) {
      const a = rng() * 6.28;
      c.save();
      c.translate(64, 64);
      c.rotate(a);
      c.beginPath();
      c.ellipse(36 + rng() * 10, 0, 14, 3 + rng() * 3, 0, 0, 7);
      c.fill();
      c.restore();
    }
    for (let i = 0; i < 30; i++) {
      const a = rng() * 6.28,
        d = 34 + rng() * 26;
      c.beginPath();
      c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1.5 + rng() * 4, 0, 7);
      c.fill();
    }
  });
}
const splats = [splatTex(), splatTex(), splatTex()];
const decals = [];
{
  const g = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        map: splats[i % 3],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
        roughness: 0.06,
        metalness: 0,
      }),
    );
    m.visible = false;
    m.receiveShadow = true;
    scene.add(m);
    decals.push({ m, t: 0, life: 1 });
  }
}
let decI = 0;
const _nl = new V3();
function decal(p, n, size, color, op = 0.75, life = 14) {
  const d = decals[decI];
  decI = (decI + 1) % decals.length;
  d.m.visible = true;
  d.m.position.copy(p).addScaledVector(n, 0.025);
  d.m.lookAt(_nl.copy(d.m.position).add(n));
  d.m.rotateZ(Math.random() * 6.28);
  d.m.scale.setScalar(size);
  d.m.material.color.set(color);
  d.op = op;
  d.m.material.opacity = op;
  d.t = life;
  d.life = life;
}
function updDecals(dt) {
  for (const d of decals) {
    if (!d.m.visible) continue;
    d.t -= dt;
    if (d.t <= 0) {
      d.m.visible = false;
      continue;
    }
    d.m.material.opacity = d.op * Math.min(1, d.t / 4);
  }
}
const ripples = [];
{
  const g = new THREE.RingGeometry(0.85, 1, 40);
  g.rotateX(-Math.PI / 2);
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }),
    );
    m.visible = false;
    scene.add(m);
    ripples.push({ m, t: 0 });
  }
}
let ripI = 0;
function ripple(p, s = 1) {
  const r = ripples[ripI];
  ripI = (ripI + 1) % ripples.length;
  r.m.visible = true;
  r.m.position.set(p.x, WATER_Y + 0.03, p.z);
  r.t = 0;
  r.s = s;
}
function updRipples(dt) {
  for (const r of ripples) {
    if (!r.m.visible) continue;
    r.t += dt;
    if (r.t > 1.4) {
      r.m.visible = false;
      continue;
    }
    r.m.scale.setScalar(0.5 + r.t * 4 * r.s);
    r.m.material.opacity = 0.55 * (1 - r.t / 1.4);
  }
}
