/* Loot crates, items, pickups and supply drops. */

/* ================= loot ================= */
/** A crate on the ground at p. (goods.js draws them all together.) */
function makeCrate(p) {
  crates.push({
    id: crates.length,
    pos: new V3(p.x, p.y + 0.55, p.z),
    open: false,
    t: 0,
    box: addCollider(p.x - 0.55, p.y - 0.3, p.z - 0.55, p.x + 0.55, p.y + 1.1, p.z + 0.55),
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
  const it = {
    id: o.id,
    d: o.d,
    pos: V(o.p),
    vel: V(o.v),
    m: GOODS.item(o.d),
    t: 0,
    landed: false,
    pend: -9,
  };
  it.m.position.copy(it.pos);
  items.push(it);
}
function removeItem(it) {
  scene.remove(it.m); // (its shapes and surfaces are shared)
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
  if (cr.m) cr.m.visible = false;
  GOODS.drawCrates(0, true);
  if (cr.box) cr.box.off = true;
  if (quiet) return;
  sfx('crate', cr.pos, 1.2);
  GOODS.smash(cr.pos, cr.drop ? '#a8442f' : undefined);
}
function crateBack(cr) {
  cr.open = false;
  GOODS.drawCrates(0, true);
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
const _in = new V3();
function updLoot(dt) {
  GOODS.drawCrates(dt);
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
      // back off a wall, never through it: what lay inside a house could not be picked up
      for (const b of near(it.pos.x, it.pos.z)) {
        if (b.off || it.pos.y > b.max.y || it.pos.y < b.min.y) continue;
        const deep = sphereBox(it.pos, 0.3, b, _in);
        if (deep <= 0 || _in.y > 0.5) continue;
        it.pos.addScaledVector(_in, deep);
        const into = it.vel.dot(_in);
        if (into < 0) it.vel.addScaledVector(_in, -1.4 * into);
      }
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
      s.bg.rotation.y += dt * 0.25;
      s.bg.rotation.z = Math.sin(time * 1.1) * 0.05;
      s.m.rotation.copy(s.bg.rotation);
      s.bg.children.forEach((b, i) => {
        if (i >= 8 || b.visible === i < s.nb) return;
        b.visible = i < s.nb;
        if (!b.visible)
          shreds(b.getWorldPosition(_kv), UP, b.material.color.getHex(THREE.SRGBColorSpace), 0.5);
      });
      const g = groundAt(s.pos.x, s.pos.z, s.pos.y) + 0.55;
      if (s.pos.y <= g) {
        s.pos.y = g;
        s.m.position.copy(s.pos);
        s.falling = false;
        s.fly = 0;
        sfx('crate', s.pos, 2);
        s.m.rotation.set(0, s.m.rotation.y, 0);
        dust(_kv.copy(s.pos).setY(s.pos.y - 0.5), 1.6);
        const cr = {
          id: 'S' + s.n,
          m: s.m,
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
      if (s.fly > 6) scene.remove(s.bg);
      if (s.cr.open) {
        if (s.fly > 6) {
          scene.remove(s.m);
          crates.splice(crates.indexOf(s.cr), 1);
          supply = null;
        }
      }
    }
    // a smoke flare tied to it: seen from right across the town
    if (supply && !(s.cr && s.cr.open) && (s.puff = (s.puff || 0) - dt) <= 0) {
      s.puff = LOWGFX ? 0.34 : 0.17;
      puff(s.pos.x, s.pos.y + 0.7, s.pos.z, {
        vx: rand(0.5, 1.1),
        vy: s.falling ? rand(0.4, 1.2) : rand(2.6, 3.8),
        vz: rand(0.3, 0.8),
        size: 0.35,
        grow: 0.85,
        life: LOWGFX ? 5 : 6.5,
        a: 0.6,
        color: 0xe2683a,
        drag: 0.06,
      });
    }
  }
}
function spawnSupply(p, n) {
  if (supply) clearSupply();
  p = p.clone();
  p.y = terrainH(p.x, p.z) + 70;
  const m = GOODS.supplyCrate();
  scene.add(m);
  const bg = GOODS.bunch();
  scene.add(bg);
  supply = { pos: p, m, bg, falling: true, fallV: 3.2, nb: 8, bc: new V3(), n };
  if (state === 'play') {
    banner('SUPPLY DROP', 'Legendary loot incoming. Pop its balloons to drop it faster');
    feed(null, 'Supply drop incoming', true, true);
  }
}
function clearSupply() {
  if (!supply) return;
  scene.remove(supply.m, supply.bg);
  if (supply.cr) {
    const i = crates.indexOf(supply.cr);
    if (i >= 0) crates.splice(i, 1);
    if (supply.cr.box) supply.cr.box.off = true;
  }
  supply = null;
}
{
  for (let i = 0; i < 8; i++) {
    const p =
      i < 4
        ? randSpot(2, (x, z) => Math.abs(shoreD(x, z)) < 14)
        : randSpot(2, (x, z) => hdist({ x, z }, TOWN) < 40);
    p.y += 1;
    balls.push({ pos: p, vel: new V3(), r: 0.7, m: GOODS.beachBall(), np: null });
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
        rand(0.03, 0.1),
        BT.water.w,
        2,
      );
    if (Math.random() < 0.3)
      puff(h.pos.x, h.pos.y + rand(1, 6), h.pos.z, {
        vx: rand(-0.6, 0.6),
        vy: rand(2, 5),
        vz: rand(-0.6, 0.6),
        size: 0.4,
        grow: 1.1,
        life: 0.9,
        a: 0.24,
      });
    if ((h.wet = (h.wet || 0) - dt) <= 0) {
      h.wet = 1.5;
      decal(_ab.copy(h.pos).setY(terrainH(h.pos.x, h.pos.z)), UP, 5.5, MARK.water[0], 0.45, 24);
    }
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
