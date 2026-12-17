/* Loot crates, items, pickups and supply drops. */

/* ================= loot ================= */
// the left half is a side of the crate (the blue shell and the white drop: its yellow border is now the 3D rails);
// the right half holds flat swatches the case's hardware samples: yellow plastic, bare metal and the dark
// rubber of the lid seal. Darker than they look: under this sun a true yellow and blue came out cream and sky
const crateTex = canvasTex(256, 128, (c) => {
  c.fillStyle = '#d99a00';
  c.fillRect(128, 0, 64, 128);
  c.fillStyle = '#7d858e';
  c.fillRect(192, 0, 64, 64);
  c.fillStyle = '#12191f';
  c.fillRect(192, 64, 64, 64);
  c.fillStyle = '#0f5a99';
  c.fillRect(0, 0, 128, 128);
  // a little moulded texture on the shell
  for (let i = 0; i < 300; i++) {
    c.fillStyle = `rgba(0,20,50,${Math.random() * 0.12})`;
    c.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(64, 32);
  c.bezierCurveTo(86, 62, 88, 72, 88, 80);
  c.arc(64, 80, 24, 0, Math.PI);
  c.bezierCurveTo(40, 72, 42, 62, 64, 32);
  c.fill();
  c.fillStyle = '#0f5a99';
  c.beginPath();
  c.arc(56, 82, 6, 0, 7);
  c.fill();
});
// a faint glow in the crate's own colours, so it stands out in shade (a flat blue glow turned the yellow
// bumpers beige)
const crateMat = new THREE.MeshStandardMaterial({
  map: crateTex,
  roughness: 0.5,
  metalness: 0.1,
  emissive: 0xffffff,
  emissiveMap: crateTex,
  emissiveIntensity: 0.18,
});
const dropTex = canvasTex(128, 128, (c) => {
  c.fillStyle = '#e8a10c';
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#c0392b';
  c.fillRect(0, 54, 128, 20);
  c.fillRect(54, 0, 20, 128);
  c.strokeStyle = '#7a4a00';
  c.lineWidth = 8;
  c.strokeRect(4, 4, 120, 120);
});
const dropMat = new THREE.MeshStandardMaterial({
  map: dropTex,
  roughness: 0.45,
  metalness: 0.3,
  emissive: 0x442200,
  emissiveIntensity: 0.5,
});
const crateGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
/* A loot crate built like a real rugged equipment case (it was a plain painted box): the blue shell, a yellow
   bumper moulded over every corner and a rail along every edge between them, the lid's dark rubber seal
   running round it, two metal latches on the front and the back, and a carry handle on each end. One shape
   and one material (the hardware picks its colour from swatches beside the side's picture), so still one draw
   call a crate. */
const lootCaseGeo = (() => {
  const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const swatch = (g, u, v) => {
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u, v);
    return g;
  };
  const shell = B(1, 1, 1, 0, 0, 0);
  const uv = shell.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 0.5);
  const yellow = [],
    metal = [],
    dark = [];
  const e = 0.47;
  for (const x of [-e, e])
    for (const y of [-e, e])
      for (const z of [-e, e]) {
        yellow.push(B(0.24, 0.24, 0.24, x, y, z)); // corner bumpers
      }
  for (const u of [-0.48, 0.48])
    for (const v of [-0.48, 0.48]) {
      yellow.push(B(0.72, 0.09, 0.09, 0, u, v), B(0.09, 0.72, 0.09, u, 0, v), B(0.09, 0.09, 0.72, u, v, 0));
    }
  dark.push(B(1.012, 0.03, 1.012, 0, 0.28, 0)); // the lid's seal
  for (const z of [-0.505, 0.505])
    for (const x of [-0.24, 0.24])
      metal.push(B(0.13, 0.17, 0.035, x, 0.24, z), B(0.09, 0.05, 0.05, x, 0.33, z));
  for (const x of [-0.53, 0.53]) {
    metal.push(B(0.05, 0.05, 0.42, x + Math.sign(x) * 0.03, 0.12, 0));
    for (const z of [-0.19, 0.19]) metal.push(B(0.07, 0.06, 0.06, x, 0.12, z));
  }
  return mergeFlat([
    shell,
    ...yellow.map((g) => swatch(g, 0.75, 0.5)),
    ...metal.map((g) => swatch(g, 0.875, 0.75)),
    ...dark.map((g) => swatch(g, 0.875, 0.25)),
  ]).scale(0.94, 0.94, 0.94); // the bumpers' outer faces on the 1.1 m collider
})();
function makeCrate(p) {
  const y = p.y;
  const m = new THREE.Mesh(lootCaseGeo, crateMat);
  m.position.set(p.x, y + 0.55, p.z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  crates.push({
    id: crates.length,
    mesh: m,
    pos: m.position,
    open: false,
    t: 0,
    box: addCollider(p.x - 0.55, y - 0.3, p.z - 0.55, p.x + 0.55, y + 1.1, p.z + 0.55),
  });
}
for (let i = 0; i < 30; i++)
  makeCrate(
    randSpot(2, (x, z) => (i < 18 ? hdist({ x, z }, { x: TOWN.x - 15, z: TOWN.z - 15 }) < 75 : true)),
  );
roofTops
  .slice()
  .sort(() => rng() - 0.5)
  .slice(0, 7)
  .forEach((p) => makeCrate(p.clone()));
const crateById = (id) => crates.find((c) => c.id === id);
function rollRar(luck = 0) {
  const r = Math.random() + luck;
  return r > 0.965 ? 3 : r > 0.84 ? 2 : r > 0.55 ? 1 : 0;
}
const pickR = (a) => a[Math.floor(Math.random() * a.length)];
function rollLoot(r) {
  const L = [
    [
      { k: 'ammo', t: 'jelly', n: 5 },
      { k: 'ammo', t: 'frost', n: 4 },
      { k: 'ammo', t: 'jelly', n: 6 },
      { k: 'towel', n: 30 },
      { k: 'ammo', t: 'cluster', n: 2 },
    ],
    [
      { k: 'ammo', t: 'cluster', n: 4 },
      { k: 'ammo', t: 'frost', n: 6 },
      { k: 'ammo', t: 'jelly', n: 9 },
      { k: 'shoes' },
      { k: 'coat', n: 0.15 },
      { k: 'ab', t: 'geyser' },
      { k: 'ab', t: 'shield' },
      { k: 'towel', n: 50 },
    ],
    [
      { k: 'ab', t: 'tidal' },
      { k: 'ab', t: 'whirl' },
      { k: 'ab', t: 'rain' },
      { k: 'ammo', t: 'cluster', n: 7 },
      { k: 'coat', n: 0.3 },
      { k: 'ammo', t: 'mega', n: 1 },
    ],
    [
      { k: 'ammo', t: 'mega', n: 2 },
      { k: 'ab', t: 'slowmo' },
      { k: 'coat', n: 0.45, gold: true },
      { k: 'ab', t: 'tidal' },
      { k: 'ab', t: 'whirl' },
    ],
  ];
  return Object.assign({ rar: r }, pickR(L[r]));
}
const beamGeo = new THREE.CylinderGeometry(0.06, 0.28, 8, 10, 1, true);
function itemMesh(d) {
  const g = new THREE.Group();
  if (d.k === 'ammo') {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(balloonGeo, bMats[d.t] || bMats.water);
      const r = (BT[d.t] || BT.water).r * (d.t === 'mega' ? 0.9 : 1.25);
      m.scale.set(r, r * 1.12, r);
      m.position.set(Math.cos(i * 2.1) * 0.2, i === 1 ? 0.12 : 0, Math.sin(i * 2.1) * 0.2);
      g.add(m);
    }
  } else if (d.k === 'ab') {
    const ab = AB[d.t] || AB.geyser;
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.3, 1),
      new THREE.MeshStandardMaterial({
        color: ab.c,
        emissive: ab.c,
        emissiveIntensity: 0.7,
        roughness: 0.2,
        flatShading: true,
      }),
    );
    const t = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.04, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.4 }),
    );
    t.rotation.x = 1.2;
    g.add(m, t);
  } else if (d.k === 'towel') {
    const a = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.16, 0.4),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    );
    const s = new THREE.Mesh(
      new THREE.BoxGeometry(0.61, 0.17, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x2e86de, roughness: 1 }),
    );
    g.add(a, s);
  } else if (d.k === 'coat') {
    const mat = new THREE.MeshStandardMaterial({
      color: d.gold ? 0xffc400 : 0xffe14d,
      roughness: 0.3,
      metalness: d.gold ? 0.6 : 0,
    });
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.25, 4, 10), mat);
    b.scale.z = 0.7;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8, 0, 6.3, 0, 1.7), mat);
    h.position.y = 0.32;
    g.add(b, h);
  } else {
    const mat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, roughness: 0.4 });
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.36), mat);
      m.position.x = s * 0.12;
      g.add(m);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: RAR[d.rar] || RAR[0],
      transparent: true,
      opacity: d.rar === 3 ? 0.55 : 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  beam.position.y = 4;
  g.add(beam);
  scene.add(g);
  return g;
}
function validItem(d) {
  return (
    d &&
    ((d.k === 'ammo' && MAXA[d.t]) ||
      (d.k === 'ab' && AB[d.t]) ||
      d.k === 'towel' ||
      d.k === 'coat' ||
      d.k === 'shoes')
  );
}
function addItem(o) {
  if (!validItem(o.d) || items.some((x) => x.id === o.id)) return;
  const it = { id: o.id, d: o.d, pos: V(o.p), vel: V(o.v), m: itemMesh(o.d), t: 0, landed: false, pend: -9 };
  it.m.position.copy(it.pos);
  items.push(it);
}
/** Take a loot object out of the scene and free the shapes and materials made just for it
    (the shared balloon, beam and crate ones stay). Safe to call twice. */
function freeLoot(root) {
  if (!root.parent) return;
  root.parent.remove(root);
  const keep = new Set([bGeo, balloonGeo, beamGeo, crateGeo, dropMat, ...Object.values(bMats)]);
  root.traverse((o) => {
    if (o.geometry && !keep.has(o.geometry)) o.geometry.dispose();
    for (const m of o.material ? [].concat(o.material) : []) if (!keep.has(m)) m.dispose();
  });
}
function removeItem(it) {
  freeLoot(it.m);
  const i = items.indexOf(it);
  if (i >= 0) items.splice(i, 1);
}
function itemLabel(d) {
  return d.k === 'ammo'
    ? `+${d.n} ${BT[d.t].n} balloon${d.n > 1 ? 's' : ''}`
    : d.k === 'ab'
      ? `${AB[d.t].n} ability (${inputMode === 'pad' ? padLabel(SET.pad.ability) + ' button' : isTouch() ? 'Q button' : keyLabel(SET.kb.ability)})`
      : d.k === 'towel'
        ? `Towel: +${d.n} dryness`
        : d.k === 'coat'
          ? `${d.gold ? 'Golden raincoat' : 'Raincoat'}: ${Math.round(d.n * 100)}% splash guard`
          : 'Speed sneakers: +22% speed';
}
function applyItem(c, d) {
  if (d.k === 'ammo') c.ammo[d.t] = Math.min(MAXA[d.t], c.ammo[d.t] + d.n);
  else if (d.k === 'ab') {
    const old = c.ability;
    c.ability = d.t;
    c.abCd = 0;
    if (old && old !== d.t && c.isPlayer) {
      const a = c.yaw + Math.PI + rand(-0.6, 0.6),
        o = {
          id: newId(),
          d: { k: 'ab', t: old, rar: abRar(old) },
          p: v3(c.J[CH]),
          v: [r2(Math.sin(a) * 2.6), 4, r2(Math.cos(a) * 2.6)],
        };
      addItem(o);
      const ni = items.find((x) => x.id === o.id);
      if (ni) ni.noSwap = time + 1.2;
      if (NET.on) send({ t: 'it', it: [o] });
    }
  } else if (d.k === 'towel') c.hp = Math.min(100, c.hp + d.n);
  else if (d.k === 'coat') c.armor = Math.max(c.armor, d.n);
  else c.speedMul = 1.22;
  if (c.isPlayer) {
    toast(itemLabel(d), RAR[d.rar]);
    sfx('pick', null, 1);
    renderBar();
    renderAbil();
  }
}
function grantPick(id, cid) {
  const it = items.find((x) => x.id === id);
  if (!it) return;
  removeItem(it);
  send({ t: 'pd', id, c: cid, d: it.d });
  const c = charById.get(cid);
  if (c && owned(c)) applyItem(c, it.d);
}
function crateFx(cr, quiet) {
  cr.open = true;
  cr.mesh.visible = false;
  if (cr.box) cr.box.off = true;
  if (quiet) return;
  sfx('crate', cr.pos, 1.2);
  for (let i = 0; i < 30; i++)
    drop(cr.pos.x, cr.pos.y, cr.pos.z, rand(-4, 4), rand(2, 7), rand(-4, 4), rand(0.05, 0.12), 0x8a5a2c, 1.2);
}
function crateBack(cr) {
  cr.open = false;
  cr.mesh.visible = true;
  if (cr.box) cr.box.off = false;
}
function openCrate(cr) {
  if (cr.open) return;
  if (NET.on && !isHost()) {
    if (time - (cr.req || -9) > 1) {
      cr.req = time;
      send({ t: 'op', i: cr.id });
    }
    return;
  }
  const n = cr.drop ? 3 : Math.random() < 0.4 ? 2 : 1,
    its = [];
  for (let i = 0; i < n; i++) {
    let r = rollRar(cr.drop ? 0.25 : 0);
    if (cr.drop && i === 0) r = 3;
    its.push({
      id: newId(),
      d: rollLoot(r),
      p: v3(_kv.copy(cr.pos).addScaledVector(UP, 0.3)),
      v: [r2(rand(-2.5, 2.5)), r2(rand(4, 6.5)), r2(rand(-2.5, 2.5))],
    });
  }
  crateFx(cr);
  its.forEach(addItem);
  if (NET.on) send({ t: 'cr', i: cr.id, it: its });
  cr.t = cr.drop ? -1 : 40;
}
function updLoot(dt) {
  if (isHost())
    for (const cr of crates) {
      if (cr.open && cr.t > 0) {
        cr.t -= dt;
        if (cr.t <= 0) {
          crateBack(cr);
          if (NET.on) send({ t: 'crb', i: cr.id });
        }
      }
    }
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    it.t += dt;
    if (!it.landed) {
      it.vel.y -= G * dt;
      it.pos.addScaledVector(it.vel, dt);
      const g = groundAt(it.pos.x, it.pos.z, it.pos.y) + 0.45;
      const gw = isWater(it.pos.x, it.pos.z) ? Math.max(g, WATER_Y + 0.35) : g;
      if (it.pos.y < gw) {
        it.pos.y = gw;
        it.landed = true;
        it.base = gw;
      }
    }
    it.m.position.copy(it.pos);
    if (it.landed) it.m.position.y = it.base + Math.sin(it.t * 2.5) * 0.12;
    it.m.rotation.y += dt * 1.6;
    if (it.t < 0.5 || time - it.pend < 1.5) continue;
    for (const c of chars) {
      if (!c.active || c.ko || c.state !== 'alive' || !owned(c)) continue;
      const sw = c.isPlayer && it.swap && time < it.swap;
      if (hdist(c.pos, it.pos) < (sw ? 1.9 : 1.3) && Math.abs(c.pos.y + 0.7 - it.pos.y) < (sw ? 1.9 : 1.6)) {
        if (it.d.k === 'ab' && c.ability && c.ability !== it.d.t) {
          if (c.isPlayer && !sw) continue;
          if (!c.isPlayer && it.d.rar <= 1) continue;
        }
        if (!NET.on) {
          applyItem(c, it.d);
          removeItem(it);
        } else if (isHost()) grantPick(it.id, c.id);
        else {
          it.pend = time;
          send({ t: 'pk', id: it.id, c: c.id });
        }
        break;
      }
    }
    if (it.t > 90 && items[i] === it && isHost()) removeItem(it);
  }
  if ((state === 'play' || (state === 'paused' && NET.on)) && isHost()) {
    supplyT -= dt;
    if (supplyT <= 0 && !supply) {
      supplyT = 55;
      const p = randSpot(3, (x, z) => !player.active || hdist({ x, z }, player.pos) < 90);
      supplyN++;
      spawnSupply(p, supplyN);
      if (NET.on) send({ t: 'sp', p: v3(p), n: supplyN });
    }
  }
  if (supply) {
    const s = supply;
    if (s.falling) {
      s.pos.y -= s.fallV * dt;
      s.m.position.copy(s.pos);
      s.bg.position.copy(s.pos).addScaledVector(UP, 2.2);
      s.bc.copy(s.bg.position).addScaledVector(UP, 1.4);
      s.bg.rotation.y += dt * 0.4;
      s.bg.children.forEach((b, i) => {
        if (i < 8) b.visible = i < s.nb;
      });
      const g = groundAt(s.pos.x, s.pos.z, s.pos.y) + 0.55;
      if (s.pos.y <= g) {
        s.pos.y = g;
        s.m.position.copy(s.pos);
        s.falling = false;
        s.fly = 0;
        sfx('crate', s.pos, 2);
        sprayAt(s.pos, UP, 40, 0xd9c79a, 5);
        const cr = {
          id: 'S' + s.n,
          mesh: s.m,
          pos: s.m.position,
          open: false,
          t: 0,
          drop: true,
          box: addCollider(
            s.pos.x - 0.55,
            s.pos.y - 0.85,
            s.pos.z - 0.55,
            s.pos.x + 0.55,
            s.pos.y + 0.55,
            s.pos.z + 0.55,
          ),
        };
        crates.push(cr);
        s.cr = cr;
      }
    } else {
      s.fly += dt;
      s.bg.position.y += dt * (3 + s.fly * 3);
      if (s.fly > 6) freeLoot(s.bg);
      if (s.cr.open) {
        freeLoot(s.beam);
        if (s.fly > 6) {
          crates.splice(crates.indexOf(s.cr), 1);
          supply = null;
        }
      }
    }
    if (supply) s.beam.position.set(s.pos.x, s.pos.y + 30, s.pos.z);
  }
}
function spawnSupply(p, n) {
  if (supply) clearSupply();
  p = p.clone();
  p.y = terrainH(p.x, p.z) + 70;
  const m = new THREE.Mesh(crateGeo, dropMat);
  m.castShadow = true;
  m.scale.setScalar(1.2);
  scene.add(m);
  const bg = new THREE.Group();
  const cols = [0xff4f8b, 0x2ea7ff, 0xffd23f, 0x7be33a, 0xff8c2a, 0xb45cff, 0x2fd1b8, 0xffffff];
  cols.forEach((c, i) => {
    const b = new THREE.Mesh(
      balloonGeo,
      new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.12, clearcoat: 1 }),
    );
    const a = (i / 8) * 6.28;
    b.position.set(Math.cos(a) * 0.7, 1.3 + (i % 3) * 0.35, Math.sin(a) * 0.7);
    b.scale.set(0.55, 0.65, 0.55);
    b.castShadow = true;
    bg.add(b);
  });
  bg.add(
    new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(
        cols.flatMap((c, i) => {
          const a = (i / 8) * 6.28;
          return [new V3(0, -0.4, 0), new V3(Math.cos(a) * 0.7, 1 + (i % 3) * 0.35, Math.sin(a) * 0.7)];
        }),
      ),
      new THREE.LineBasicMaterial({ color: 0xffffff }),
    ),
  );
  scene.add(bg);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 60, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffb700,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scene.add(beam);
  supply = { pos: p, m, bg, beam, falling: true, fallV: 3.2, nb: 8, bc: new V3(), n };
  if (state === 'play') {
    banner('SUPPLY DROP', 'Legendary loot incoming. Pop its balloons to drop it faster');
    feed(null, 'Supply drop incoming', true, true);
  }
}
function clearSupply() {
  if (!supply) return;
  scene.remove(supply.m); // shared crate shape
  freeLoot(supply.bg);
  freeLoot(supply.beam);
  if (supply.cr) {
    const i = crates.indexOf(supply.cr);
    if (i >= 0) crates.splice(i, 1);
    if (supply.cr.box) supply.cr.box.off = true;
  }
  supply = null;
}
{
  const tex = canvasTex(256, 128, (c) => {
    const cs = ['#ff4f4f', '#ffffff', '#2e86de', '#ffd23f', '#ffffff', '#2ecc71'];
    cs.forEach((k, i) => {
      c.fillStyle = k;
      c.fillRect((i * 256) / 6, 0, 256 / 6 + 1, 128);
    });
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 256, 12);
    c.fillRect(0, 116, 256, 12);
  });
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25, clearcoat: 0.8 });
  for (let i = 0; i < 8; i++) {
    const p =
      i < 4
        ? randSpot(2, (x, z) => hdist({ x, z }, LAKE) < LAKE.r + 14)
        : randSpot(2, (x, z) => hdist({ x, z }, TOWN) < 40);
    p.y += 1;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.7, 24, 16), mat);
    m.castShadow = true;
    scene.add(m);
    balls.push({ pos: p, vel: new V3(), r: 0.7, m, np: null });
  }
}
const _bb = new V3(),
  _bx = new V3();
function updBalls(dt) {
  for (const b of balls) {
    b.vel.y -= G * 0.7 * dt;
    b.vel.multiplyScalar(1 - 0.25 * dt);
    b.pos.addScaledVector(b.vel, dt);
    if (b.np) {
      b.pos.lerp(b.np, 1 - Math.exp(-dt * 6));
    }
    if (isWater(b.pos.x, b.pos.z) && b.pos.y < WATER_Y + 0.25) {
      b.vel.y += (WATER_Y + 0.25 - b.pos.y) * 30 * dt;
      b.vel.multiplyScalar(1 - 2 * dt);
    }
    const g = groundAt(b.pos.x, b.pos.z, b.pos.y) + b.r;
    if (b.pos.y < g) {
      b.pos.y = g;
      if (b.vel.y < 0) b.vel.y *= -0.62;
      b.vel.x *= 1 - 1.2 * dt;
      b.vel.z *= 1 - 1.2 * dt;
    }
    for (const bx of near(b.pos.x, b.pos.z)) {
      if (bx.off) continue;
      const pen = sphereBox(b.pos, b.r, bx, _bb);
      if (pen > 0 && _bb.y < 0.7) {
        b.pos.addScaledVector(_bb, pen);
        const vn = b.vel.dot(_bb);
        if (vn < 0) b.vel.addScaledVector(_bb, -1.7 * vn);
      }
    }
    for (const c of chars) {
      if (!c.active) continue;
      const d = hdist(c.J[PEL], b.pos);
      if (d < b.r + 0.35 && Math.abs(c.J[PEL].y - b.pos.y) < 1.3) {
        _bb.subVectors(b.pos, c.J[PEL]).setY(0).normalize();
        b.vel.addScaledVector(_bb, 2.5 + Math.max(0, c.vel.dot(_bb)) * 1.1);
        b.vel.y = Math.max(b.vel.y, 3);
        b.pos.addScaledVector(_bb, b.r + 0.35 - d);
      }
    }
    b.pos.x = clamp(b.pos.x, -W + 20, W - 20);
    b.pos.z = clamp(b.pos.z, -W + 20, W - 20);
    const hv = Math.hypot(b.vel.x, b.vel.z);
    if (hv > 0.01) {
      _bx.set(b.vel.z, 0, -b.vel.x).normalize();
      b.m.rotateOnWorldAxis(_bx, (hv * dt) / b.r);
    }
    b.m.position.copy(b.pos);
  }
}
function updHydrants(dt) {
  for (const h of hydrants) {
    h.cd -= dt;
    if (h.t <= 0) continue;
    h.t -= dt;
    for (let i = 0; i < (LOWFX ? 9 : 16); i++)
      drop(
        h.pos.x + rand(-0.15, 0.15),
        h.pos.y + 0.9,
        h.pos.z + rand(-0.15, 0.15),
        rand(-1.6, 1.6),
        rand(12, 18),
        rand(-1.6, 1.6),
        rand(0.05, 0.1),
        0xbfe8ff,
        2,
      );
    h.acc += dt;
    const tick = h.acc > 0.4;
    if (tick) h.acc = 0;
    for (const c of chars) {
      if (!c.active || !owned(c)) continue;
      if (hdist(c.pos, h.pos) < 1.5 && c.pos.y < h.pos.y + 7) {
        if (c.state === 'ragdoll') ragPush(c, _ab.set(0, 40, 0).multiplyScalar(dt));
        else {
          c.vel.y = Math.max(c.vel.y, 13);
          c.onGround = false;
        }
        if (tick) damage(c, 4, null, _ab.set(0, 1, 0), 0, false, null);
      }
    }
    for (const b of balls) if (hdist(b.pos, h.pos) < 1.5) b.vel.y = Math.max(b.vel.y, 14);
  }
}
