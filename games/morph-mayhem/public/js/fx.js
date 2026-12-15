/* Visual effects: sparks, flying scrap, shock rings, flashes, beams, damage numbers and screen shake. */

const FX = { shake: 0, hitstop: 0, slow: 1 };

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
  new THREE.MeshBasicMaterial({ toneMapped: false }),
  LOWFX ? 220 : 420,
);
const chunkPool = makePool(BOX, new THREE.MeshToonMaterial({ gradientMap: toonRamp }), LOWFX ? 90 : 160);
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
function ring(p, color, r1, dur = 0.5, y = 0.15, thick = false) {
  const m = new THREE.Mesh(
    thick ? new THREE.RingGeometry(0.6, 1, 48).rotateX(-Math.PI / 2) : RING,
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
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
      toneMapped: false,
    }),
  );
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
      toneMapped: false,
    }),
  );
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
      scene.remove(s.m);
      if (s.m.geometry !== RING && s.m.geometry !== SPHERE && s.m.geometry !== BOX) s.m.geometry.dispose();
      s.m.material.dispose();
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
function clearFx() {
  sparkPool.list.length = 0;
  chunkPool.list.length = 0;
  for (const s of shapes) scene.remove(s.m);
  shapes.length = 0;
  for (const q of pops) q.el.remove();
  pops.length = 0;
}
function shake(a) {
  FX.shake = Math.max(FX.shake, a);
}
function hitstop(t) {
  FX.hitstop = Math.max(FX.hitstop, t);
}
function updateFx(dt) {
  updatePool(sparkPool, dt);
  updatePool(chunkPool, dt);
  updateShapes(dt);
  updatePops(dt);
  FX.shake = Math.max(0, FX.shake - dt * 2.5);
}
