/* Visual effects: sparks, flying scrap, shock rings, flashes, beams, damage numbers and screen shake. */

const FX = { shake: 0, hitstop: 0, slow: 0, slowScale: 1, fov: 0 };

function makePool(geo, mat, n) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false;
  m.count = 0;
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) m.setColorAt(i, col);
  scene.add(m);
  return { m, list: [], max: n };
}
const sparkPool = makePool(
  new THREE.OctahedronGeometry(1, 0),
  // colours are pushed above 1 so sparks glow (bloom) on High quality
  new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2) }),
  LOWFX ? 220 : 420,
);
const chunkPool = makePool(
  BOX,
  new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.4 }),
  LOWFX ? 90 : 160,
);
chunkPool.m.castShadow = true;

function emit(pool, p, o) {
  if (pool.list.length >= pool.max) pool.list.shift();
  pool.list.push({
    x: p.x,
    y: p.y,
    z: p.z,
    vx: o.vx || 0,
    vy: o.vy || 0,
    vz: o.vz || 0,
    life: o.life || 0.6,
    max: o.life || 0.6,
    size: o.size || 0.15,
    grav: o.grav ?? 18,
    drag: o.drag ?? 1.5,
    color: new THREE.Color(o.color || '#fff'),
    spin: rand(-8, 8),
    rx: rand(0, 6),
    bounce: o.bounce || 0,
  });
}
// A burst of sparks at p.
function sparks(p, color, n = 12, speed = 7, size = 0.12, life = 0.45) {
  n = LOWFX ? Math.ceil(n * 0.6) : n;
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2),
      u = rand(-0.3, 1),
      s = speed * rand(0.4, 1);
    emit(sparkPool, p, {
      vx: Math.cos(a) * s * Math.sqrt(1 - u * u),
      vy: u * s + 2,
      vz: Math.sin(a) * s * Math.sqrt(1 - u * u),
      color: Array.isArray(color) ? pick(color) : color,
      size: size * rand(0.6, 1.3),
      life: life * rand(0.6, 1.2),
    });
  }
}
// Robot scrap flying apart.
function scrap(p, colors, n = 10) {
  n = LOWFX ? Math.ceil(n * 0.6) : n;
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2),
      s = rand(3, 9);
    emit(chunkPool, p, {
      vx: Math.cos(a) * s,
      vy: rand(5, 11),
      vz: Math.sin(a) * s,
      color: pick(colors),
      size: rand(0.12, 0.32),
      life: rand(1.2, 2),
      grav: 24,
      drag: 0.4,
      bounce: 0.4,
    });
  }
}
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _s = new V3(),
  _p = new V3();
function updatePool(pool, dt) {
  let n = 0;
  const L = pool.list;
  for (let i = L.length - 1; i >= 0; i--) {
    const q = L[i];
    q.life -= dt;
    if (q.life <= 0) {
      L.splice(i, 1);
      continue;
    }
    const k = Math.exp(-q.drag * dt);
    q.vx *= k;
    q.vz *= k;
    q.vy = q.vy * k - q.grav * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.z += q.vz * dt;
    if (q.y < q.size * 0.5) {
      q.y = q.size * 0.5;
      if (q.bounce) {
        q.vy = -q.vy * q.bounce;
        q.vx *= 0.6;
        q.vz *= 0.6;
        q.spin *= 0.5;
      } else q.vy = 0;
    }
    q.rx += q.spin * dt;
  }
  for (const q of L) {
    const f = Math.min(1, (q.life / q.max) * 3);
    _s.setScalar(q.size * f);
    _e.set(q.rx, q.rx * 0.7, 0);
    _q.setFromEuler(_e);
    _p.set(q.x, q.y, q.z);
    _m.compose(_p, _q, _s);
    pool.m.setMatrixAt(n, _m);
    pool.m.setColorAt(n, q.color);
    n++;
  }
  pool.m.count = n;
  pool.m.instanceMatrix.needsUpdate = true;
  if (pool.m.instanceColor) pool.m.instanceColor.needsUpdate = true;
}

/* rings, flashes and beams (a few at a time, simple meshes) */
const shapes = [];
const RING = new THREE.RingGeometry(0.82, 1, 48);
RING.rotateX(-Math.PI / 2);
const RING_THICK = new THREE.RingGeometry(0.6, 1, 48).rotateX(-Math.PI / 2);
const SHARED_GEO = new Set([RING, RING_THICK]);
/** Remove a finished effect and free what was made just for it (the shared shapes stay). */
function freeShape(s) {
  scene.remove(s.m);
  const g = s.m.geometry;
  if (!SHARED_GEO.has(g) && g !== SPHERE && g !== BOX) g.dispose();
  s.m.material.dispose();
}
function ring(p, color, r1, dur = 0.5, y = 0.15, thick = false) {
  const m = new THREE.Mesh(
    thick ? RING_THICK : RING,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  m.material.color.multiplyScalar(2);
  m.position.set(p.x, y, p.z);
  scene.add(m);
  shapes.push({ m, t: 0, dur, kind: 'ring', r0: 0.3, r1 });
  return m;
}
function flash(p, color, r = 2, dur = 0.25) {
  const m = new THREE.Mesh(
    SPHERE,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
  );
  m.material.color.multiplyScalar(2.5);
  m.position.copy(p);
  scene.add(m);
  shapes.push({ m, t: 0, dur, kind: 'flash', r0: r * 0.3, r1: r });
}
function beam(a, b, color, w = 0.5, dur = 0.35) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(
    BOX,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  m.material.color.multiplyScalar(3);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.lookAt(b);
  m.scale.set(w, w, len);
  scene.add(m);
  shapes.push({ m, t: 0, dur, kind: 'beam', w });
}
function updateShapes(dt) {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    s.t += dt;
    const k = s.t / s.dur;
    if (k >= 1) {
      freeShape(s);
      shapes.splice(i, 1);
      continue;
    }
    if (s.kind === 'ring') {
      const r = lerp(s.r0, s.r1, 1 - (1 - k) * (1 - k));
      s.m.scale.set(r, 1, r);
      s.m.material.opacity = 0.9 * (1 - k);
    } else if (s.kind === 'flash') {
      s.m.scale.setScalar(lerp(s.r0, s.r1, Math.sqrt(k)));
      s.m.material.opacity = 0.8 * (1 - k);
    } else {
      const w = s.w * (1 - k);
      s.m.scale.x = s.m.scale.y = w;
      s.m.material.opacity = 0.9 * (1 - k);
    }
  }
}

/* floating damage numbers and words */
const popLayer = $('pops');
const pops = [];
function pop(p, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.textContent = text;
  popLayer.appendChild(el);
  pops.push({
    el,
    p: p.clone().add(new V3(rand(-0.4, 0.4), 0, rand(-0.4, 0.4))),
    t: 0,
    dur: cls.includes('big') ? 1.1 : 0.8,
  });
  if (pops.length > 30) {
    const o = pops.shift();
    o.el.remove();
  }
}
const _v = new V3();
function updatePops(dt) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const q = pops[i];
    q.t += dt;
    if (q.t >= q.dur) {
      q.el.remove();
      pops.splice(i, 1);
      continue;
    }
    _v.copy(q.p);
    _v.y += q.t * 1.8;
    _v.project(camera);
    if (_v.z > 1) {
      q.el.style.opacity = 0;
      continue;
    }
    const x = (_v.x * 0.5 + 0.5) * innerWidth,
      y = (-_v.y * 0.5 + 0.5) * innerHeight,
      s = q.t < 0.12 ? 0.6 + (q.t / 0.12) * 0.6 : 1.2 - Math.min(0.2, q.t);
    q.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s})`;
    q.el.style.opacity = q.t > q.dur - 0.25 ? (q.dur - q.t) / 0.25 : 1;
  }
}
/* dust puffs (soft sprites that grow and fade) and scorch marks left on the ground */
const gfxSoft = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const gfxDust = [];
for (let i = 0; i < (LOWFX ? 24 : 48); i++) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: gfxSoft, color: '#cdbfa8', transparent: true, depthWrite: false }),
  );
  s.visible = false;
  scene.add(s);
  gfxDust.push({ s, t: 1, dur: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2 });
}
let gfxDustI = 0;
// A ring of ground dust at p (on landings, dodges, slams and robots crashing down).
function dust(p, n = 6, size = 1) {
  for (let i = 0; i < n; i++) {
    const d = gfxDust[gfxDustI++ % gfxDust.length],
      a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3),
      sp = rand(1.5, 3.5) * size;
    d.s.position.set(p.x + Math.cos(a) * 0.4 * size, 0.3 * size, p.z + Math.sin(a) * 0.4 * size);
    d.vx = Math.cos(a) * sp;
    d.vz = Math.sin(a) * sp;
    d.vy = rand(0.3, 1.2);
    d.t = 0;
    d.dur = rand(0.7, 1.2);
    d.s0 = 0.6 * size;
    d.s1 = rand(1.8, 2.6) * size;
    d.s.material.rotation = rand(0, 6);
    d.s.visible = true;
  }
}
const gfxScorchTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(20,12,8,0.85)');
  gr.addColorStop(0.55, 'rgba(30,20,14,0.55)');
  gr.addColorStop(1, 'rgba(30,20,14,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(10,6,4,0.7)';
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const a = rand(0, Math.PI * 2);
    let r = 10,
      x = 64,
      y = 64;
    g.beginPath();
    g.moveTo(x, y);
    while (r < 60) {
      r += rand(6, 12);
      x = 64 + Math.cos(a + rand(-0.25, 0.25)) * r;
      y = 64 + Math.sin(a + rand(-0.25, 0.25)) * r;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
})();
const gfxScorches = [];
const gfxScorchGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
// A burnt, cracked mark on the ground that fades after a while.
function scorch(p, r = 3) {
  if (gfxScorches.length >= (LOWFX ? 6 : 12)) {
    const o = gfxScorches.shift();
    scene.remove(o.m);
    o.m.material.dispose();
  }
  const m = new THREE.Mesh(
    gfxScorchGeo,
    new THREE.MeshBasicMaterial({
      map: gfxScorchTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  m.position.set(p.x, 0.02, p.z);
  m.rotation.y = rand(0, 6);
  m.scale.set(r * 2, 1, r * 2);
  scene.add(m);
  gfxScorches.push({ m, t: 0 });
}
function gfxUpdateDecals(dt) {
  for (const d of gfxDust) {
    if (!d.s.visible) continue;
    d.t += dt;
    const k = d.t / d.dur;
    if (k >= 1) {
      d.s.visible = false;
      continue;
    }
    const drag = Math.exp(-3 * dt);
    d.vx *= drag;
    d.vz *= drag;
    d.s.position.x += d.vx * dt;
    d.s.position.y += d.vy * dt;
    d.s.position.z += d.vz * dt;
    d.s.scale.setScalar(lerp(d.s0, d.s1, 1 - (1 - k) * (1 - k)));
    d.s.material.opacity = 0.32 * (1 - k) * Math.min(1, k * 8);
  }
  for (let i = gfxScorches.length - 1; i >= 0; i--) {
    const o = gfxScorches[i];
    o.t += dt;
    if (o.t > 12) {
      scene.remove(o.m);
      o.m.material.dispose();
      gfxScorches.splice(i, 1);
    } else if (o.t > 9) o.m.material.opacity = (12 - o.t) / 3;
  }
}
function clearFx() {
  FX.slow = FX.fov = FX.shake = FX.hitstop = 0;
  for (const d of gfxDust) d.s.visible = false;
  for (const o of gfxScorches) {
    scene.remove(o.m);
    o.m.material.dispose();
  }
  gfxScorches.length = 0;
  sparkPool.list.length = 0;
  chunkPool.list.length = 0;
  for (const s of shapes) freeShape(s);
  shapes.length = 0;
  for (const q of pops) q.el.remove();
  pops.length = 0;
}
function shake(a) {
  FX.shake = Math.max(FX.shake, a * SETTINGS.shake);
}
// Widen (a > 0) or narrow (a < 0) the camera's field of view for a moment, to sell big impacts.
function fovPunch(a) {
  if (Math.abs(a) > Math.abs(FX.fov)) FX.fov = a * Math.min(1, SETTINGS.shake + 0.3);
}
// A short vibration on phones, if the player allows it.
function buzz(ms) {
  const act = navigator.userActivation;
  if (SETTINGS.haptics && navigator.vibrate && inputMode === 'touch' && (!act || act.hasBeenActive))
    navigator.vibrate(ms);
}
// Slow motion for a short real-time moment (perfect dodges, final blows).
function slowMo(sec, scale = 0.3) {
  FX.slow = Math.max(FX.slow, sec);
  FX.slowScale = scale;
}
function hitstop(t) {
  FX.hitstop = Math.max(FX.hitstop, t);
}
function updateFx(dt) {
  updatePool(sparkPool, dt);
  updatePool(chunkPool, dt);
  updateShapes(dt);
  updatePops(dt);
  gfxUpdateDecals(dt);
  FX.shake = Math.max(0, FX.shake - dt * 2.5);
  FX.fov *= Math.exp(-dt * 7);
}
