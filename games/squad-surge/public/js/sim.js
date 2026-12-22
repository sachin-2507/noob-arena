// The world simulation, run by the host only: missions and waves, enemy AI, projectiles, explosions,
// Bulwark's barriers, power zones, Gravia's thrown cars, and the WARDEN-9 titan. Everyone else draws
// its snapshots. Pure: no Three.js, no DOM, deterministic for a seed (tests run whole missions).

import { ENEMIES, SHOTS, MISSIONS, missionById, scaledCount, bossHp, GRAVITY } from './data.js';
import { rng, clamp, dist2D, yawTo, wrapAngle, q } from './vec.js';

export const ENEMY_TYPES = ['drone', 'trooper', 'brute', 'bomber', 'titan', 'pylon'];
export const STATES = [
  'spawn',
  'idle',
  'move',
  'aim',
  'fire',
  'melee',
  'charge',
  'stagger',
  'lifted',
  'stunned',
  'dead',
];
export const SHOT_KINDS = ['laser', 'plasma', 'rocket'];
const PHASES = ['intro', 'fight', 'won', 'lost'];
const ZONE_KINDS = ['overload', 'singularity', 'dome'];
const MASS = { drone: 0.8, trooper: 1, brute: 3, bomber: 0.7, titan: 1000, pylon: 1000 };
const PYLON = { id: 'pylon', name: 'Relay Pylon', hp: 900, radius: 2.4, height: 12, flying: false, score: 0 };
const INTRO = 3;
const TITAN_ARMOR = 0.4;
const LOSE_AFTER = 6; // seconds with every hero down at once

const heroAlive = (h) => h && !h.down && h.hp > 0;
const def = (type) => (type === 'pylon' ? PYLON : ENEMIES[type]);

export function createSim({ missionId, seed = 1, layout, heroCount = 4 }) {
  const mission = missionById(missionId);
  const R = rng((seed ^ 0x5eed) >>> 0);
  const area = layout.areas[mission.area] || layout.areas.plaza;
  const heroesN = clamp(heroCount, 1, 4);
  let nextId = 1;
  let events = [];
  const emit = (e) => events.push(e);

  const S = {
    time: 0,
    phase: 'intro',
    phaseT: 0,
    wave: 0,
    waves: mission.waves.length,
    waveBreak: 0,
    queue: [], // {type, at, spawn}
    enemies: [],
    shots: [],
    props: new Map(), // id → dynamic prop state
    movedProps: new Set(),
    barriers: [],
    zones: [],
    objective: { type: mission.objective.type, text: '', progress: 0 },
    boss: null,
    downAllT: 0,
    kills: 0,
    loopT: 0,
    dmgLog: {},
    heroDmg: {}, // damage that actually landed, per hero id (results use this, not each client's tally)
  };

  // ------------------------------------------------------------------------------- objective setup
  const obj = S.objective;
  layout.placeObjective?.(obj.type, mission.area);
  if (obj.type === 'destroy') {
    obj.targets = (area.targets || []).map((p) => {
      const e = makeEnemy('pylon', { x: p.x, y: layout.groundAt(p.x, p.z), z: p.z });
      e.hp = e.maxHp = bossHp(mission.objective.hp || PYLON.hp, heroesN);
      e.state = 'idle';
      S.enemies.push(e);
      return e.id;
    });
  } else if (obj.type === 'defend') {
    const p = area.defend || area.center;
    obj.defend = {
      pos: { x: p.x, y: layout.groundAt(p.x, p.z), z: p.z },
      hp: mission.objective.hp,
      maxHp: mission.objective.hp,
      radius: 6,
    };
    obj.timeLeft = mission.objective.time;
  }
  setObjectiveText();

  function setObjectiveText() {
    const t = obj.type;
    if (S.phase === 'intro') obj.text = mission.brief;
    else if (t === 'waves')
      obj.text = `Defeat the attack wave ${Math.min(S.wave + 1, S.waves)} of ${S.waves}`;
    else if (t === 'destroy') {
      const left = obj.targets.filter((id) => find(id)).length;
      obj.text = `Destroy the relay pylons (${obj.targets.length - left}/${obj.targets.length})`;
      obj.progress = 1 - left / obj.targets.length;
    } else if (t === 'defend') obj.text = `Protect the evac transport: ${Math.ceil(obj.timeLeft)} s`;
    else if (t === 'boss') obj.text = S.boss ? 'Bring down WARDEN-9' : 'Something big is coming…';
  }

  function makeEnemy(type, pos) {
    const d = def(type);
    const hp = d.boss ? bossHp(d.hp, heroesN) : d.hp;
    return {
      id: nextId++,
      type,
      pos: { x: pos.x, y: pos.y ?? 0, z: pos.z },
      vel: { x: 0, y: 0, z: 0 },
      kv: { x: 0, y: 0, z: 0 }, // knockback velocity
      yaw: 0,
      hp,
      maxHp: hp,
      radius: d.radius,
      height: d.height,
      state: 'spawn',
      t: 0,
      target: null,
      targetT: 0,
      fireT: 1 + R() * 1.5,
      burst: 0,
      lifted: 0,
      liftH: 0,
      stunned: 0,
      wp: null,
      navT: 0,
      side: R() < 0.5 ? -1 : 1,
      sideT: 2 + R() * 3,
      chargeCd: 3 + R() * 3,
      orbit: R() * Math.PI * 2,
      dmgWin: 0,
      flying: !!d.flying,
      aim: null,
    };
  }
  const find = (id) => S.enemies.find((e) => e.id === id && e.state !== 'dead');

  // ------------------------------------------------------------------------------- spawning
  function queueWave(i) {
    const w = mission.waves[i % mission.waves.length];
    let at = S.time + 0.4;
    const spawns = area.spawns && area.spawns.length ? area.spawns : [area.center];
    for (const [type, count] of w) {
      const n = scaledCount(count, heroesN);
      for (let k = 0; k < n; k++) {
        S.queue.push({ type, at, spawn: spawns[Math.floor(R() * spawns.length)] });
        at += 0.25 + R() * 0.35;
      }
    }
    emit({ type: 'wave', n: i + 1, of: S.waves });
  }
  function spawnQueued() {
    for (let i = S.queue.length - 1; i >= 0; i--) {
      const qd = S.queue[i];
      if (qd.at > S.time) continue;
      S.queue.splice(i, 1);
      spawnAt(qd.type, qd.spawn);
    }
  }
  function spawnAt(type, at, extra = 0) {
    const d = def(type);
    const ox = (R() - 0.5) * 6 * (1 + extra);
    const oz = (R() - 0.5) * 6 * (1 + extra);
    let x = at.x + ox;
    let z = at.z + oz;
    if (layout.walkable && !layout.walkable(x, z)) {
      x = at.x;
      z = at.z;
    }
    const g = layout.groundAt(x, z);
    const e = makeEnemy(type, { x, y: d.flying ? g + d.hover + 14 : g, z });
    e.t = 0;
    S.enemies.push(e);
    emit({ type: 'spawn', id: e.id, enemyType: type, pos: { ...e.pos } });
    return e;
  }

  // ------------------------------------------------------------------------------- targeting
  function pickTarget(e, heroes) {
    let best = null;
    let bd = Infinity;
    for (const h of heroes) {
      if (!heroAlive(h)) continue;
      const d = dist2D(h.pos, e.pos) + (h.bot ? 4 : 0) * 0;
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    // the evac ship draws fire
    if (obj.defend && obj.defend.hp > 0 && e.type !== 'drone') {
      const dd = dist2D(obj.defend.pos, e.pos);
      if (!best || dd < bd * (e.type === 'bomber' ? 1.6 : 0.8) || (e.id % 3 === 0 && dd < 45))
        return 'defend';
    }
    return best ? best.id : null;
  }
  function targetPos(e, heroes) {
    if (e.target === 'defend') return obj.defend ? obj.defend.pos : null;
    const h = heroes.find((x) => x.id === e.target);
    return h && heroAlive(h) ? h.pos : null;
  }
  function targetVel(e, heroes) {
    if (e.target === 'defend') return { x: 0, y: 0, z: 0 };
    const h = heroes.find((x) => x.id === e.target);
    return h ? h.vel || { x: 0, y: 0, z: 0 } : { x: 0, y: 0, z: 0 };
  }

  // ------------------------------------------------------------------------------- damage
  function damageEnemy(e, dmg, by, extra = {}) {
    if (!e || e.state === 'dead' || dmg <= 0) return;
    // the titan's plating shrugs off most damage until it staggers and exposes its core
    if (e.type === 'titan') dmg *= e.state === 'stagger' ? 1.6 : TITAN_ARMOR;
    const key = e.type + ':' + (extra.power || (by ? 'zone' : 'world'));
    const landed = Math.min(dmg, Math.max(0, e.hp));
    S.dmgLog[key] = (S.dmgLog[key] || 0) + landed;
    if (by) S.heroDmg[by] = (S.heroDmg[by] || 0) + landed;
    e.hp -= dmg;
    if (e.state !== 'stagger') e.dmgWin += dmg;
    if (e.hp <= 0) {
      kill(e, by);
      return;
    }
    if (
      extra.flinch &&
      e.type !== 'titan' &&
      e.type !== 'pylon' &&
      e.type !== 'brute' &&
      e.state !== 'lifted' &&
      e.state !== 'charge'
    ) {
      e.state = 'stagger';
      e.t = 0;
    }
    if (
      e.type === 'titan' &&
      e.dmgWin > e.maxHp * 0.12 &&
      e.state !== 'stagger' &&
      S.time > (e.staggerCd || 0)
    ) {
      e.staggerCd = S.time + 14;
      e.state = 'stagger';
      e.t = 0;
      e.dmgWin = 0;
      emit({ type: 'boss', id: e.id, phase: S.boss?.phase || 0, attack: 'stagger' });
    }
  }
  function kill(e, by) {
    e.hp = 0;
    e.state = 'dead';
    e.t = 0;
    if (e.type !== 'pylon') S.kills++;
    emit({ type: 'death', id: e.id, enemyType: e.type, pos: { ...e.pos }, by });
    if (e.type === 'bomber')
      explode(e.pos, ENEMIES.bomber.explode.radius, ENEMIES.bomber.explode.dmg * 0.6, 'bomber', e.id);
    if (e.type === 'pylon') {
      emit({ type: 'explode', pos: { x: e.pos.x, y: e.pos.y + 6, z: e.pos.z }, radius: 8, kind: 'pylon' });
      setObjectiveText();
      emit({ type: 'objective', text: obj.text, progress: obj.progress });
    }
    if (e.type === 'titan')
      emit({ type: 'explode', pos: { x: e.pos.x, y: e.pos.y + 5, z: e.pos.z }, radius: 14, kind: 'titan' });
  }
  function hurtHero(heroes, h, dmg, from, knock, pos) {
    if (!heroAlive(h)) return;
    // last stand: the final hero on their feet is tougher, so a comeback is always possible
    if (heroes.length > 1 && heroes.filter(heroAlive).length === 1) dmg *= 0.6;
    emit({
      type: 'dmgHero',
      heroId: h.id,
      dmg: Math.round(dmg),
      knock: knock || { x: 0, y: 0, z: 0 },
      from,
      pos: pos ? { x: q(pos.x), y: q(pos.y), z: q(pos.z) } : null,
    });
  }
  function explode(pos, radius, dmg, kind, sourceId, heroes = lastHeroes) {
    emit({ type: 'explode', pos: { ...pos }, radius, kind });
    for (const h of heroes) {
      if (!heroAlive(h)) continue;
      const d = Math.hypot(h.pos.x - pos.x, h.pos.y + 0.9 - pos.y, h.pos.z - pos.z);
      if (d > radius) continue;
      const k = 1 - (d / radius) * 0.6;
      const dir = norm2(h.pos.x - pos.x, h.pos.z - pos.z);
      hurtHero(heroes, h, dmg * k, kind, { x: dir.x * 9 * k, y: 5 * k, z: dir.z * 9 * k }, pos);
    }
    if (obj.defend && obj.defend.hp > 0 && dist2D(obj.defend.pos, pos) < radius + obj.defend.radius)
      damageDefend(dmg);
    // chain: other enemies take some, props too
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.id === sourceId || e.type === 'titan') continue;
      const d = dist2D(e.pos, pos);
      if (d < radius) damageEnemy(e, dmg * 0.5 * (1 - d / radius), null);
    }
    for (const p of layout.props) {
      if (!p.hp || brokenSet.has(p.id)) continue;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < radius) damageProp(p, dmg * (1 - d / radius) * 1.5);
    }
  }
  function damageDefend(dmg) {
    obj.defend.hp = Math.max(0, obj.defend.hp - dmg);
    obj.progress = 1 - obj.timeLeft / mission.objective.time;
  }
  const brokenSet = new Set();
  const propHp = new Map();
  function damageProp(p, dmg) {
    const hp = (propHp.get(p.id) ?? p.hp) - dmg;
    propHp.set(p.id, hp);
    if (hp > 0) return;
    brokenSet.add(p.id);
    S.movedProps.add(p.id);
    const st = propState(p);
    st.broken = true;
    if (layout.removeProp) layout.removeProp(p.id);
    emit({ type: 'propBroken', propId: p.id, pos: { x: p.x, y: p.y, z: p.z }, propType: p.type });
    if (p.type === 'car' || p.type === 'van' || p.type === 'bus') {
      // fuel tanks go up a moment later
      pendingBooms.push({ at: S.time + 0.35 + R() * 0.4, pos: { x: p.x, y: p.y + 0.8, z: p.z }, id: p.id });
    }
  }
  const pendingBooms = [];
  function propState(p) {
    let st = S.props.get(p.id);
    if (!st) {
      st = {
        id: p.id,
        pos: { x: p.x, y: p.y, z: p.z },
        vel: { x: 0, y: 0, z: 0 },
        yaw: p.yaw,
        pitch: 0,
        roll: 0,
        spin: 0,
        lift: 0,
        liftH: 0,
        flying: false,
        broken: false,
        by: null,
      };
      S.props.set(p.id, st);
    }
    return st;
  }

  // ------------------------------------------------------------------------------- hero → sim
  function applyHit(hit) {
    const e = S.enemies.find((x) => x.id === hit.enemyId);
    if (!e || e.state === 'dead') return;
    const big = e.type === 'titan' || e.type === 'pylon';
    if (hit.knock && !big) {
      const m = MASS[e.type] || 1;
      e.kv.x += hit.knock.x / m;
      e.kv.y += (hit.knock.y || 0) / m;
      e.kv.z += hit.knock.z / m;
    }
    if (hit.lift && !big) {
      e.lifted = hit.lift;
      e.liftH = hit.liftHeight || 4;
      e.state = 'lifted';
      e.t = 0;
    }
    if (hit.stun && !big && e.state !== 'lifted') {
      e.stunned = Math.max(e.stunned, hit.stun);
      if (hit.stun > 0.5) {
        e.state = 'stunned';
        e.t = 0;
      }
    }
    damageEnemy(e, hit.dmg || 0, hit.by, { flinch: (hit.dmg || 0) >= 25, power: hit.power });
  }
  function applyEvent(ev) {
    if (ev.type === 'hit') return applyHit(ev);
    if (ev.type === 'barrier') {
      S.barriers.push({
        id: ev.id,
        pos: { ...ev.pos },
        yaw: ev.yaw,
        width: ev.width,
        height: ev.height,
        hp: ev.hp,
        maxHp: ev.hp,
        t: ev.dur,
        by: ev.by,
      });
      return;
    }
    if (ev.type === 'zone') {
      S.zones.push({
        kind: ev.kind,
        pos: { ...ev.pos },
        radius: ev.radius,
        t: ev.dur,
        dps: ev.dps || 0,
        pull: ev.pull || 0,
        follow: ev.follow || null,
        by: ev.by,
        tick: 0,
      });
      return;
    }
    if (ev.type === 'prop') {
      const p = layout.props[ev.propId];
      if (!p || brokenSet.has(p.id)) return;
      const st = propState(p);
      S.movedProps.add(p.id);
      if (ev.action === 'lift') {
        st.lift = ev.dur || 3;
        st.liftH = ev.height || 4;
        st.flying = true;
        st.spin = (R() - 0.5) * 2;
        if (layout.removeProp) layout.removeProp(p.id);
      } else if (ev.action === 'throw') {
        st.lift = 0;
        st.flying = true;
        st.vel = { ...ev.vel };
        st.spin = (R() - 0.5) * 6;
        st.by = ev.by;
        st.thrown = true;
        if (layout.removeProp) layout.removeProp(p.id);
      }
    }
  }

  // ------------------------------------------------------------------------------- per-type AI
  function steer(e, dest, speed, dt, accel = 14) {
    let dx = dest.x - e.pos.x;
    let dz = dest.z - e.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01) {
      dx /= d;
      dz /= d;
    }
    const want = Math.min(speed, d * 3);
    e.vel.x += (dx * want - e.vel.x) * Math.min(1, accel * dt * 0.25);
    e.vel.z += (dz * want - e.vel.z) * Math.min(1, accel * dt * 0.25);
  }
  function pathTo(e, goal, dt) {
    // straight line when we can see it, street pathing when we cannot
    e.navT -= dt;
    if (e.navT <= 0 || !e.wp) {
      e.navT = 0.35 + R() * 0.2;
      const eye = { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z };
      const tg = { x: goal.x, y: (goal.y || 0) + 1, z: goal.z };
      e.wp =
        dist2D(e.pos, goal) < 10 || layout.lineOfSight(eye, tg)
          ? { x: goal.x, z: goal.z }
          : layout.navNext(e.pos, goal) || { x: goal.x, z: goal.z };
    }
    return e.wp;
  }
  function separation(e) {
    let sx = 0;
    let sz = 0;
    for (const o of S.enemies) {
      if (o === e || o.state === 'dead' || o.type === 'pylon') continue;
      const dx = e.pos.x - o.pos.x;
      const dz = e.pos.z - o.pos.z;
      const r = e.radius + o.radius + 1.2;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-4) {
        const d = Math.sqrt(d2);
        sx += (dx / d) * (r - d);
        sz += (dz / d) * (r - d);
      }
    }
    return { x: sx, z: sz };
  }
  function fireShot(e, kind, from, at, spread = 0, extra = {}) {
    const sd = SHOTS[kind];
    let dx = at.x - from.x;
    let dy = at.y - from.y;
    let dz = at.z - from.z;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx = dx / l + (R() - 0.5) * spread;
    dy = dy / l + (R() - 0.5) * spread * 0.5;
    dz = dz / l + (R() - 0.5) * spread;
    const n = Math.hypot(dx, dy, dz) || 1;
    const s = {
      id: nextId++,
      kind,
      pos: { ...from },
      vel: { x: (dx / n) * sd.speed, y: (dy / n) * sd.speed, z: (dz / n) * sd.speed },
      life: sd.life,
      dmg: extra.dmg ?? def(e.type).dmg,
      radius: sd.radius,
      splash: sd.splash || 0,
      homing: extra.homing ? { ...extra.homing } : null,
      from: e.type,
      owner: e.id,
    };
    S.shots.push(s);
    emit({
      type: 'shot',
      id: s.id,
      kind,
      pos: { x: q(from.x), y: q(from.y), z: q(from.z) },
      vel: { x: q(s.vel.x), y: q(s.vel.y), z: q(s.vel.z) },
      by: e.id,
    });
  }
  /** Attack tokens: only a couple of shooters may be aiming at one hero at a time (the rest reposition). */
  function hasToken(e) {
    const limit = e.target === 'defend' ? 4 : 2;
    let n = 0;
    for (const o of S.enemies)
      if (o !== e && o.target === e.target && (o.state === 'aim' || o.state === 'fire') && o.state !== 'dead')
        n++;
    return n < limit;
  }
  const muzzle = (e) => ({
    x: e.pos.x - Math.sin(e.yaw) * (e.radius + 0.3),
    y: e.pos.y + e.height * (e.type === 'drone' ? 0.4 : 0.72),
    z: e.pos.z - Math.cos(e.yaw) * (e.radius + 0.3),
  });
  function leadAim(e, tp, tv, speed, skill = 0.6) {
    const d = dist2D(e.pos, tp);
    const t = (d / speed) * skill;
    return { x: tp.x + tv.x * t, y: tp.y + 1.1, z: tp.z + tv.z * t };
  }

  function thinkGround(e, d, heroes, dt) {
    const tp = targetPos(e, heroes);
    if (!tp) {
      e.vel.x *= 0.9;
      e.vel.z *= 0.9;
      return;
    }
    const dist = dist2D(e.pos, tp);
    const seeT = layout.lineOfSight(
      { x: e.pos.x, y: e.pos.y + 1.6, z: e.pos.z },
      { x: tp.x, y: tp.y + 1.2, z: tp.z },
    );
    if (e.type === 'trooper') {
      e.sideT -= dt;
      if (e.sideT <= 0) {
        e.side *= -1;
        e.sideT = 2 + R() * 3;
      }
      const want = d.range * (e.hp < e.maxHp * 0.4 ? 0.85 : 0.6);
      let goal;
      if (!seeT || dist > want + 6) goal = pathTo(e, tp, dt);
      else {
        // strafe around the target, backing off when too close
        const ax = e.pos.x - tp.x;
        const az = e.pos.z - tp.z;
        const l = Math.hypot(ax, az) || 1;
        const back = dist < want - 4 ? 4 : 0;
        goal = {
          x: e.pos.x + (-az / l) * e.side * 4 + (ax / l) * back,
          z: e.pos.z + (ax / l) * e.side * 4 + (az / l) * back,
        };
      }
      steer(e, goal, e.state === 'aim' || e.state === 'fire' ? d.speed * 0.35 : d.speed, dt);
      e.yaw = yawTo(e.pos, seeT ? tp : e.wp || tp);
      // shooting: telegraph (aim laser), then a burst
      e.fireT -= dt;
      if (e.state === 'move' && e.fireT <= 0 && seeT && dist < d.range && hasToken(e)) {
        e.state = 'aim';
        e.t = 0;
        e.aim = leadAim(e, tp, targetVel(e, heroes), SHOTS.plasma.speed, 0.5);
      }
      if (e.state === 'aim') {
        e.yaw = yawTo(e.pos, tp);
        e.aim = leadAim(e, tp, targetVel(e, heroes), SHOTS.plasma.speed, 0.5);
        if (e.t > 0.65) {
          e.state = 'fire';
          e.t = 0;
          e.burst = d.burst || 1;
        }
      }
      if (e.state === 'fire') {
        if (e.burst > 0 && e.t >= 0.13 * ((d.burst || 1) - e.burst)) {
          fireShot(e, 'plasma', muzzle(e), e.aim || { x: tp.x, y: tp.y + 1, z: tp.z }, 0.09);
          e.burst--;
        }
        if (e.burst <= 0 && e.t > 0.4) {
          e.state = 'move';
          e.fireT = d.fireRate * (0.9 + R() * 0.9);
        }
      }
    } else if (e.type === 'brute') {
      e.chargeCd -= dt;
      if (e.state === 'charge') {
        if (e.t < 0.85) {
          // wind-up: plant and roar, turning toward the target
          e.vel.x *= 0.8;
          e.vel.z *= 0.8;
          e.yaw = yawTo(e.pos, tp);
          e.chargeDir = { x: -Math.sin(e.yaw), z: -Math.cos(e.yaw) };
          e.chargeLeft = d.charge.dist;
          e.chargeHit = new Set();
        } else {
          const sp = d.charge.speed;
          e.vel.x = e.chargeDir.x * sp;
          e.vel.z = e.chargeDir.z * sp;
          e.chargeLeft -= sp * dt;
          for (const h of heroes) {
            if (!heroAlive(h) || e.chargeHit.has(h.id)) continue;
            if (dist2D(h.pos, e.pos) < e.radius + 0.8 && Math.abs(h.pos.y - e.pos.y) < 2.5) {
              e.chargeHit.add(h.id);
              hurtHero(
                heroes,
                h,
                d.charge.dmg,
                'brute',
                { x: e.chargeDir.x * 16, y: 7, z: e.chargeDir.z * 16 },
                e.pos,
              );
            }
          }
          if (e.target === 'defend' && obj.defend && dist2D(obj.defend.pos, e.pos) < obj.defend.radius + 1) {
            damageDefend(d.charge.dmg);
            e.chargeLeft = 0;
          }
          if (e.chargeLeft <= 0 || e.hitWall) {
            e.state = e.hitWall ? 'stagger' : 'move';
            e.t = 0;
            e.chargeCd = d.charge.cd;
          }
        }
        return;
      }
      if (e.state === 'melee') {
        e.vel.x *= 0.7;
        e.vel.z *= 0.7;
        if (e.t > 0.55 && !e.swung) {
          e.swung = true;
          for (const h of heroes) {
            if (!heroAlive(h)) continue;
            if (
              dist2D(h.pos, e.pos) < d.range + 0.6 &&
              Math.abs(wrapAngle(yawTo(e.pos, h.pos) - e.yaw)) < 1.2
            ) {
              const k = norm2(h.pos.x - e.pos.x, h.pos.z - e.pos.z);
              hurtHero(heroes, h, d.dmg, 'brute', { x: k.x * 10, y: 4, z: k.z * 10 }, e.pos);
            }
          }
          if (
            e.target === 'defend' &&
            obj.defend &&
            dist2D(obj.defend.pos, e.pos) < obj.defend.radius + d.range
          )
            damageDefend(d.dmg);
        }
        if (e.t > 1.1) {
          e.state = 'move';
          e.swung = false;
        }
        return;
      }
      const reach = e.target === 'defend' ? obj.defend.radius + d.range : d.range;
      if (dist < reach) {
        e.state = 'melee';
        e.t = 0;
        e.swung = false;
        e.yaw = yawTo(e.pos, tp);
        return;
      }
      if (e.chargeCd <= 0 && seeT && dist > 6 && dist < d.charge.dist && e.target !== 'defend') {
        e.state = 'charge';
        e.t = 0;
        return;
      }
      const goal = pathTo(e, tp, dt);
      steer(e, goal, d.speed, dt);
      e.yaw = yawTo(e.pos, goal);
    } else if (e.type === 'bomber') {
      if (e.state === 'aim') {
        // blinking, about to blow
        e.vel.x *= 0.85;
        e.vel.z *= 0.85;
        if (e.t > 0.6) kill(e, null);
        return;
      }
      const reach = e.target === 'defend' ? obj.defend.radius + 1.5 : d.range;
      if (dist < reach) {
        e.state = 'aim';
        e.t = 0;
        return;
      }
      const goal = pathTo(e, tp, dt);
      steer(e, goal, d.speed, dt, 20);
      e.yaw = yawTo(e.pos, goal);
    }
  }

  function thinkDrone(e, d, heroes, dt) {
    const tp = targetPos(e, heroes);
    const g = layout.groundAt(e.pos.x, e.pos.z);
    const hover = g + d.hover + Math.sin(S.time * 1.3 + e.id) * 0.6;
    if (!tp) {
      e.vel.x *= 0.95;
      e.vel.z *= 0.95;
      e.vel.y += (hover - e.pos.y) * dt * 2;
      return;
    }
    e.orbit += dt * 0.45 * e.side;
    const r = 11 + (e.id % 4) * 2;
    const goal = { x: tp.x + Math.cos(e.orbit) * r, z: tp.z + Math.sin(e.orbit) * r };
    steer(e, goal, d.speed, dt, 10);
    e.vel.y += (hover - e.pos.y) * dt * 3 - e.vel.y * dt * 2;
    e.fireT -= dt;
    const see = layout.lineOfSight(
      { x: e.pos.x, y: e.pos.y, z: e.pos.z },
      { x: tp.x, y: tp.y + 1.2, z: tp.z },
    );
    if (e.state === 'move') e.yaw = yawTo(e.pos, tp);
    if (e.state === 'move' && e.fireT <= 0 && see && dist2D(e.pos, tp) < d.range && hasToken(e)) {
      e.state = 'aim';
      e.t = 0;
    }
    if (e.state === 'aim') {
      e.yaw = yawTo(e.pos, tp);
      e.aim = leadAim(e, tp, targetVel(e, heroes), SHOTS.laser.speed, 0.4);
      if (e.t > 0.45) {
        fireShot(e, 'laser', muzzle(e), e.aim, 0.04);
        e.state = 'move';
        e.fireT = d.fireRate * (0.8 + R() * 0.8);
      }
    }
  }

  // ------------------------------------------------------------------------------- titan
  function thinkTitan(e, d, heroes, dt) {
    const B = S.boss;
    const frac = e.hp / e.maxHp;
    let ph = 0;
    d.phases.forEach((p, i) => {
      if (frac <= p.at) ph = i;
    });
    if (ph !== B.phase) {
      B.phase = ph;
      emit({ type: 'boss', id: e.id, phase: ph, attack: 'phase' });
      if (d.phases[ph].enraged)
        emit({ type: 'objective', text: 'WARDEN-9 is overheating. Finish it!', progress: 1 - frac });
    }
    const P = d.phases[ph];
    const rage = P.enraged ? 1.35 : 1;
    if (e.state === 'stagger') {
      e.vel.x *= 0.8;
      e.vel.z *= 0.8;
      if (e.t > 3.2) {
        e.state = 'move';
        e.t = 0;
      }
      return;
    }
    const alive = heroes.filter(heroAlive);
    const center = alive.length
      ? {
          x: alive.reduce((s, h) => s + h.pos.x, 0) / alive.length,
          z: alive.reduce((s, h) => s + h.pos.z, 0) / alive.length,
        }
      : area.center;
    if (!B.attack) {
      // walk toward the squad, never far from the arena
      const toC = dist2D(e.pos, area.center);
      const goal = toC > area.radius * 0.7 ? area.center : center;
      if (dist2D(e.pos, goal) > 10) steer(e, goal, d.speed * rage, dt, 4);
      else {
        e.vel.x *= 0.9;
        e.vel.z *= 0.9;
      }
      e.yaw = e.yaw + wrapAngle(yawTo(e.pos, center) - e.yaw) * Math.min(1, dt * 1.2);
      B.cd -= dt * rage;
      if (B.cd <= 0 && alive.length) {
        const near = alive.filter((h) => dist2D(h.pos, e.pos) < 13).length;
        let options = P.attacks.slice();
        if (!near) options = options.filter((a) => a !== 'stomp');
        if (S.enemies.filter((x) => x.state !== 'dead' && x.type !== 'titan').length > 6)
          options = options.filter((a) => a !== 'summon');
        const pick =
          near >= 2 && options.includes('stomp') && R() < 0.5
            ? 'stomp'
            : options[Math.floor(R() * options.length)] || 'rockets';
        startAttack(e, pick, alive);
      }
      return;
    }
    B.atkT += dt;
    const t = B.atkT;
    e.vel.x *= 0.85;
    e.vel.z *= 0.85;
    switch (B.attack) {
      case 'rockets':
        if (t > 1.3 && !B.fired) {
          B.fired = true;
          for (const m of B.marks) {
            const from = { x: e.pos.x + (R() - 0.5) * 3, y: e.pos.y + 10, z: e.pos.z + (R() - 0.5) * 3 };
            const at = { x: m.x, y: layout.groundAt(m.x, m.z), z: m.z };
            fireShot(
              e,
              'rocket',
              from,
              { x: (from.x + at.x) / 2, y: from.y + 14, z: (from.z + at.z) / 2 },
              0.1,
              { homing: at, dmg: d.dmg * 1.4 },
            );
          }
        }
        if (t > 2.4) endAttack(2.4);
        break;
      case 'stomp':
        if (t > 1.05 && !B.fired) {
          B.fired = true;
          emit({ type: 'explode', pos: { x: e.pos.x, y: e.pos.y, z: e.pos.z }, radius: 13, kind: 'stomp' });
          for (const h of heroes) {
            if (!heroAlive(h)) continue;
            const dd = dist2D(h.pos, e.pos);
            const air = h.pos.y - layout.groundAt(h.pos.x, h.pos.z) > 0.9;
            if (dd < 13 && !air) {
              const k = norm2(h.pos.x - e.pos.x, h.pos.z - e.pos.z);
              hurtHero(heroes, h, 30 * rage, 'titan', { x: k.x * 14, y: 9, z: k.z * 14 }, e.pos);
            }
          }
        }
        if (t > 1.9) endAttack(1.6);
        break;
      case 'beam': {
        const on = t > 1.0 && t < 4.0;
        const k = clamp((t - 1.0) / 3.0, 0, 1);
        B.beamYaw = B.beamFrom + (B.beamTo - B.beamFrom) * k;
        B.beamOn = on;
        e.yaw = B.beamYaw;
        if (on) {
          B.tick -= dt;
          if (B.tick <= 0) {
            B.tick = 0.2;
            const dir = { x: -Math.sin(B.beamYaw), z: -Math.cos(B.beamYaw) };
            for (const h of heroes) {
              if (!heroAlive(h)) continue;
              const rx = h.pos.x - e.pos.x;
              const rz = h.pos.z - e.pos.z;
              const along = rx * dir.x + rz * dir.z;
              const side = Math.abs(rx * dir.z - rz * dir.x);
              if (along > 2 && along < 60 && side < 1.6 && h.pos.y - layout.groundAt(h.pos.x, h.pos.z) < 2.2)
                hurtHero(heroes, h, 9 * rage, 'titan', { x: dir.x * 3, y: 1, z: dir.z * 3 }, e.pos);
            }
          }
        }
        if (t > 4.3) {
          B.beamOn = false;
          endAttack(2);
        }
        break;
      }
      case 'summon':
        if (t > 1.2 && !B.fired) {
          B.fired = true;
          const w = mission.waves[B.summons++ % mission.waves.length || 0];
          for (const [type, count] of w)
            for (let i = 0; i < Math.max(1, Math.round(count * 0.6)); i++)
              spawnAt(type, { x: e.pos.x + (R() - 0.5) * 16, z: e.pos.z + (R() - 0.5) * 16 }, 1);
        }
        if (t > 2) endAttack(2.5);
        break;
      case 'charge': {
        if (t < 1.2) {
          e.yaw = yawTo(e.pos, B.chargeAt);
          break;
        }
        const dir = norm2(B.chargeAt.x - e.pos.x, B.chargeAt.z - e.pos.z);
        e.vel.x = dir.x * 14;
        e.vel.z = dir.z * 14;
        for (const h of heroes) {
          if (!heroAlive(h) || B.hit.has(h.id)) continue;
          if (dist2D(h.pos, e.pos) < e.radius + 1) {
            B.hit.add(h.id);
            hurtHero(heroes, h, 40, 'titan', { x: dir.x * 18, y: 8, z: dir.z * 18 }, e.pos);
          }
        }
        if (dist2D(e.pos, B.chargeAt) < 2 || t > 3.4 || e.hitWall) {
          emit({ type: 'explode', pos: { ...e.pos }, radius: 6, kind: 'stomp' });
          endAttack(2.5);
        }
        break;
      }
    }
  }
  function startAttack(e, kind, alive) {
    const B = S.boss;
    B.attack = kind;
    B.atkT = 0;
    B.fired = false;
    B.marks = [];
    B.hit = new Set();
    B.tick = 0;
    if (kind === 'rockets') {
      for (const h of alive) {
        for (let i = 0; i < 2; i++)
          B.marks.push({
            x: q(h.pos.x + (h.vel?.x || 0) * 1.2 + (R() - 0.5) * 6),
            z: q(h.pos.z + (h.vel?.z || 0) * 1.2 + (R() - 0.5) * 6),
            r: 4,
          });
      }
    } else if (kind === 'stomp') {
      B.marks.push({ x: q(e.pos.x), z: q(e.pos.z), r: 13 });
    } else if (kind === 'beam') {
      const tgt = alive[Math.floor(R() * alive.length)];
      const base = yawTo(e.pos, tgt.pos);
      const sgn = R() < 0.5 ? -1 : 1;
      B.beamFrom = base - sgn * 0.8;
      B.beamTo = base + sgn * 0.8;
      B.beamYaw = B.beamFrom;
    } else if (kind === 'charge') {
      const tgt = alive[Math.floor(R() * alive.length)];
      B.chargeAt = { x: tgt.pos.x, z: tgt.pos.z };
      B.marks.push({ x: q(tgt.pos.x), z: q(tgt.pos.z), r: 4 });
    }
    emit({ type: 'boss', id: e.id, phase: B.phase, attack: kind, marks: B.marks.slice() });
  }
  function endAttack(cd) {
    const B = S.boss;
    B.attack = null;
    B.marks = [];
    B.beamOn = false;
    B.cd = cd;
  }

  // ------------------------------------------------------------------------------- physics + states
  let lastHeroes = [];
  function stepEnemy(e, heroes, dt) {
    const d = def(e.type);
    e.t += dt;
    if (e.type === 'pylon') return;
    if (e.state === 'dead') return;
    if (e.state === 'spawn') {
      if (e.flying) e.pos.y -= Math.min(e.pos.y - (layout.groundAt(e.pos.x, e.pos.z) + d.hover), 14 * dt);
      if (e.t > (e.type === 'titan' ? 2.5 : 0.9)) {
        e.state = 'move';
        e.t = 0;
      }
      return;
    }
    e.targetT -= dt;
    if (e.targetT <= 0 || !targetPos(e, heroes)) {
      e.targetT = 1.2 + R();
      e.target = pickTarget(e, heroes);
    }
    // lifted: float helpless, then drop
    if (e.state === 'lifted') {
      e.lifted -= dt;
      const g = layout.groundAt(e.pos.x, e.pos.z);
      const top = g + e.liftH;
      e.pos.y += (top - e.pos.y) * Math.min(1, dt * 3);
      e.vel.x *= 0.9;
      e.vel.z *= 0.9;
      e.yaw += dt * 1.5;
      applyZones(e, dt);
      if (e.lifted <= 0) {
        e.state = 'stunned';
        e.stunned = 0.6;
        e.t = 0;
        e.vel.y = 0;
        e.falling = true;
      }
      moveAndCollide(e, d, dt);
      return;
    }
    if (e.stunned > 0) e.stunned -= dt;
    if (e.state === 'stunned' || e.state === 'stagger') {
      e.vel.x *= 0.85;
      e.vel.z *= 0.85;
      const len = e.state === 'stagger' ? (e.type === 'titan' ? 3.2 : 0.35) : 0;
      if ((e.state === 'stunned' && e.stunned <= 0) || (e.state === 'stagger' && e.t > len)) {
        e.state = 'move';
        e.t = 0;
      }
      if (e.type === 'titan' && e.state === 'stagger') thinkTitan(e, d, heroes, dt);
    } else if (e.type === 'titan') thinkTitan(e, d, heroes, dt);
    else if (e.flying) thinkDrone(e, d, heroes, dt);
    else {
      if (e.state === 'idle') e.state = 'move';
      thinkGround(e, d, heroes, dt);
    }
    if (e.type !== 'titan' && !e.flying && e.state !== 'charge') {
      const sp = separation(e);
      e.vel.x += sp.x * dt * 6;
      e.vel.z += sp.z * dt * 6;
    }
    applyZones(e, dt);
    moveAndCollide(e, d, dt);
    if (!e.flying) letOut(e, dt);
  }
  function applyZones(e, dt) {
    for (const z of S.zones) {
      if (z.kind === 'dome') continue;
      const dd = dist2D(e.pos, z.pos);
      if (dd > z.radius + e.radius) continue;
      if (z.kind === 'singularity' && e.type !== 'titan') {
        const k = norm2(z.pos.x - e.pos.x, z.pos.z - e.pos.z);
        const pull = z.pull * (1 - dd / (z.radius + 1));
        e.pos.x += k.x * pull * dt;
        e.pos.z += k.z * pull * dt;
        if (!e.flying) e.pos.y += (z.pos.y - 0.5 - e.pos.y) * Math.min(1, dt * 1.5) * 0.6;
      }
    }
  }
  /** Thrown over the roofs into a yard with no way out, a robot would never be found and the wave never end. */
  function letOut(e, dt) {
    e.shutT = (e.shutT || 0) + dt;
    if (e.shutT < 4) return;
    e.shutT = 0;
    const to = e.pos.y < 1.6 && layout.exitFrom ? layout.exitFrom(e.pos) : null;
    e.shut = to ? (e.shut || 0) + 1 : 0;
    if (e.shut < 2) return;
    e.shut = 0;
    Object.assign(e.pos, to);
  }
  function moveAndCollide(e, d, dt) {
    const kv = e.kv;
    e.pos.x += (e.vel.x + kv.x) * dt;
    e.pos.z += (e.vel.z + kv.z) * dt;
    kv.x *= Math.exp(-5 * dt);
    kv.z *= Math.exp(-5 * dt);
    const g = layout.groundAt(e.pos.x, e.pos.z);
    if (e.flying) {
      e.pos.y += (e.vel.y + kv.y) * dt;
      kv.y *= Math.exp(-4 * dt);
      if (e.pos.y < g + 1) e.pos.y = g + 1;
    } else if (e.state !== 'lifted') {
      if (e.pos.y > g + 0.05 || kv.y > 0) {
        e.vel.y = (e.vel.y || 0) - GRAVITY * dt;
        e.pos.y += (e.vel.y + kv.y) * dt;
        kv.y *= Math.exp(-6 * dt);
        if (e.pos.y <= g) {
          if (e.falling && e.vel.y < -8) damageEnemy(e, 18, null);
          e.falling = false;
          e.pos.y = g;
          e.vel.y = 0;
          kv.y = 0;
        }
      } else {
        e.pos.y = g;
        e.vel.y = 0;
      }
    }
    const before = { x: e.pos.x, z: e.pos.z };
    const res = layout.collide(e.pos, e.radius, e.height, null);
    e.hitWall = !!(res && res.hitWall) && Math.hypot(e.pos.x - before.x, e.pos.z - before.z) > 0.01;
    if (!e.flying && res && res.grounded && e.state !== 'lifted' && e.pos.y < res.groundY)
      e.pos.y = res.groundY;
  }

  function stepShots(heroes, dt) {
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i];
      s.life -= dt;
      if (s.homing) {
        const dx = s.homing.x - s.pos.x;
        const dy = s.homing.y - s.pos.y;
        const dz = s.homing.z - s.pos.z;
        const l = Math.hypot(dx, dy, dz) || 1;
        const sp = Math.hypot(s.vel.x, s.vel.y, s.vel.z);
        const k = Math.min(1, dt * 2.2);
        s.vel.x += ((dx / l) * sp - s.vel.x) * k;
        s.vel.y += ((dy / l) * sp - s.vel.y) * k;
        s.vel.z += ((dz / l) * sp - s.vel.z) * k;
      }
      const sp = Math.hypot(s.vel.x, s.vel.y, s.vel.z) || 1;
      const step = sp * dt;
      const dir = { x: s.vel.x / sp, y: s.vel.y / sp, z: s.vel.z / sp };
      let end = { x: s.pos.x + s.vel.x * dt, y: s.pos.y + s.vel.y * dt, z: s.pos.z + s.vel.z * dt };
      let done = false;
      let hitPos = null;
      // barriers block
      for (const b of S.barriers) {
        const hit = segBarrier(s.pos, end, b);
        if (hit) {
          b.hp -= s.dmg;
          done = true;
          hitPos = hit;
          emit({ type: 'blocked', pos: hit, barrierId: b.id });
          break;
        }
      }
      // heroes
      if (!done) {
        for (const h of heroes) {
          if (!heroAlive(h)) continue;
          if (segCapsule(s.pos, end, h.pos, 0.5 + s.radius, 1.85)) {
            done = true;
            hitPos = { ...end };
            if (!s.splash)
              hurtHero(heroes, h, s.dmg, s.from, { x: dir.x * 2.5, y: 0.5, z: dir.z * 2.5 }, s.pos);
            break;
          }
        }
      }
      // defend target
      if (
        !done &&
        obj.defend &&
        obj.defend.hp > 0 &&
        dist2D(end, obj.defend.pos) < obj.defend.radius &&
        end.y < obj.defend.pos.y + 7
      ) {
        done = true;
        hitPos = { ...end };
        damageDefend(s.dmg);
      }
      // world
      if (!done) {
        const w = layout.raycast(s.pos, dir, step, { props: true });
        if (w) {
          done = true;
          hitPos = w.point;
          end = w.point;
        } else if (end.y < layout.groundAt(end.x, end.z)) {
          done = true;
          hitPos = { x: end.x, y: layout.groundAt(end.x, end.z), z: end.z };
        }
      }
      if (s.homing && !done && Math.hypot(end.x - s.homing.x, end.y - s.homing.y, end.z - s.homing.z) < 1.2) {
        done = true;
        hitPos = { ...end };
      }
      if (done || s.life <= 0) {
        S.shots.splice(i, 1);
        if (hitPos) {
          if (s.splash) explode(hitPos, s.splash, s.dmg, s.kind, null, heroes);
          else
            emit({
              type: 'impact',
              kind: s.kind,
              pos: { x: q(hitPos.x), y: q(hitPos.y), z: q(hitPos.z) },
              id: s.id,
            });
        }
        continue;
      }
      s.pos = end;
    }
  }

  function stepProps(dt) {
    for (const st of S.props.values()) {
      if (st.broken || !st.flying) continue;
      const p = layout.props[st.id];
      const g = layout.groundAt(st.pos.x, st.pos.z);
      if (st.lift > 0) {
        st.lift -= dt;
        st.pos.y += (g + st.liftH - st.pos.y) * Math.min(1, dt * 2.5);
        st.roll += st.spin * dt * 0.5;
        st.pitch += st.spin * dt * 0.3;
        if (st.lift <= 0) st.vel = { x: 0, y: 0, z: 0 };
        continue;
      }
      st.vel.y -= GRAVITY * dt;
      st.pos.x += st.vel.x * dt;
      st.pos.y += st.vel.y * dt;
      st.pos.z += st.vel.z * dt;
      st.roll += st.spin * dt;
      st.pitch += st.spin * dt * 0.4;
      // thrown props smash through enemies (heroDamage: the thrower already dealt the hit damage)
      if (st.thrown) {
        for (const e of S.enemies) {
          if (e.state === 'dead' || e.type === 'pylon' || e.type === 'titan') continue;
          if (
            Math.hypot(e.pos.x - st.pos.x, e.pos.z - st.pos.z) < e.radius + 1.6 &&
            Math.abs(e.pos.y + e.height / 2 - st.pos.y) < 2
          ) {
            e.kv.x += st.vel.x * 0.5;
            e.kv.z += st.vel.z * 0.5;
            e.kv.y += 4;
          }
        }
      }
      const wall = layout.raycast(st.pos, norm3(st.vel), Math.hypot(st.vel.x, st.vel.y, st.vel.z) * dt + 1, {
        props: false,
      });
      if (st.pos.y <= g || wall) {
        if (wall) {
          st.pos.x -= st.vel.x * dt * 2;
          st.pos.z -= st.vel.z * dt * 2;
        }
        const impact = Math.hypot(st.vel.x, st.vel.y, st.vel.z);
        st.pos.y = layout.groundAt(st.pos.x, st.pos.z);
        st.flying = false;
        st.thrown = false;
        st.pitch = 0;
        st.roll = impact > 14 ? Math.PI : 0;
        st.vel = { x: 0, y: 0, z: 0 };
        emit({ type: 'propLand', propId: st.id, pos: { ...st.pos }, impact: q(impact) });
        if (impact > 14 && p) damageProp(p, 10000);
        else if (layout.moveProp && p) {
          // the layout's collision follows the prop to where it landed (re-linked on move)
          layout.moveProp(st.id, st.pos, st.yaw);
        }
      }
    }
  }

  function stepZonesBarriers(heroes, dt) {
    for (let i = S.zones.length - 1; i >= 0; i--) {
      const z = S.zones[i];
      z.t -= dt;
      if (z.follow) {
        const h = heroes.find((x) => x.id === z.follow);
        if (h) z.pos = { x: h.pos.x, y: h.pos.y, z: h.pos.z };
      }
      if (z.dps > 0) {
        z.tick -= dt;
        if (z.tick <= 0) {
          z.tick = 0.25;
          for (const e of S.enemies) {
            if (e.state === 'dead' || e.type === 'pylon') continue;
            if (dist2D(e.pos, z.pos) < z.radius + e.radius && Math.abs(e.pos.y - z.pos.y) < 6)
              damageEnemy(e, z.dps * 0.25, z.by);
          }
          // pylons are big targets: zones hurt them too
          for (const e of S.enemies)
            if (e.type === 'pylon' && e.state !== 'dead' && dist2D(e.pos, z.pos) < z.radius + 2)
              damageEnemy(e, z.dps * 0.25, z.by);
        }
      }
      if (z.t <= 0) S.zones.splice(i, 1);
    }
    for (let i = S.barriers.length - 1; i >= 0; i--) {
      const b = S.barriers[i];
      b.t -= dt;
      if (b.t <= 0 || b.hp <= 0) {
        if (b.hp <= 0) emit({ type: 'barrierDown', id: b.id, pos: b.pos });
        S.barriers.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------------------------------- mission flow
  function stepMission(heroes, dt) {
    S.phaseT += dt;
    if (S.phase === 'intro') {
      if (S.phaseT >= INTRO) {
        S.phase = 'fight';
        S.phaseT = 0;
        if (obj.type === 'boss') {
          const at = area.center;
          const e = spawnAt(mission.boss || 'titan', { x: at.x, z: at.z - area.radius * 0.35 });
          S.boss = {
            id: e.id,
            phase: 0,
            attack: null,
            atkT: 0,
            cd: 4,
            marks: [],
            beamYaw: 0,
            beamOn: false,
            summons: 0,
          };
          emit({ type: 'boss', id: e.id, phase: 0, attack: 'arrive' });
          queueWave(0);
        } else queueWave(0);
        setObjectiveText();
        emit({ type: 'objective', text: obj.text, progress: 0 });
      }
      return;
    }
    if (S.phase !== 'fight') return;
    spawnQueued();
    const hostiles = S.enemies.filter(
      (e) => e.state !== 'dead' && e.type !== 'pylon' && e.type !== 'titan',
    ).length;
    if (obj.type === 'waves') {
      if (!S.queue.length && hostiles === 0) {
        if (S.wave + 1 >= S.waves) return win();
        S.waveBreak += dt;
        if (S.waveBreak > 3) {
          S.waveBreak = 0;
          S.wave++;
          queueWave(S.wave);
          setObjectiveText();
          emit({ type: 'objective', text: obj.text, progress: S.wave / S.waves });
        }
      }
      obj.progress = S.wave / S.waves;
    } else {
      // looping pressure: next wave when the field thins out or after a while (the titan calls its own)
      S.loopT += dt;
      if (obj.type !== 'boss' && !S.queue.length && ((hostiles <= 1 && S.loopT > 12) || S.loopT > 45)) {
        S.loopT = 0;
        S.wave++;
        queueWave(S.wave);
      }
      if (obj.type === 'destroy') {
        if (obj.targets.every((id) => !find(id))) return win();
        setObjectiveText();
      } else if (obj.type === 'defend') {
        obj.timeLeft = Math.max(0, obj.timeLeft - dt);
        obj.progress = 1 - obj.timeLeft / mission.objective.time;
        setObjectiveText();
        if (obj.defend.hp <= 0) return lose('The evac transport was destroyed');
        if (obj.timeLeft <= 0) return win();
      } else if (obj.type === 'boss') {
        const b = S.boss && S.enemies.find((e) => e.id === S.boss.id);
        if (b && b.state === 'dead') return win();
        if (b) obj.progress = 1 - b.hp / b.maxHp;
        setObjectiveText();
      }
    }
    // everyone down at the same time for a while: mission failed
    if (heroes.length && heroes.every((h) => !heroAlive(h))) {
      S.downAllT += dt;
      if (S.downAllT > LOSE_AFTER) lose('The whole squad went down');
    } else S.downAllT = 0;
  }
  function win() {
    S.phase = 'won';
    S.phaseT = 0;
    obj.progress = 1;
    emit({ type: 'won' });
  }
  function lose(reason) {
    S.phase = 'lost';
    S.phaseT = 0;
    emit({ type: 'lost', reason });
  }

  // ------------------------------------------------------------------------------- public API
  const sim = {
    mission,
    get state() {
      return {
        time: S.time,
        phase: S.phase,
        wave: S.wave,
        waves: S.waves,
        objective: obj,
        boss: S.boss,
        kills: S.kills,
        area,
        dmgLog: S.dmgLog,
        heroDmg: S.heroDmg,
      };
    },
    enemies: () => S.enemies,
    /** Props the fight has moved or broken (host draws them every frame). */
    props() {
      const out = [];
      for (const id of S.movedProps) {
        const st = S.props.get(id);
        if (st) out.push({ id, pos: st.pos, yaw: st.yaw, pitch: st.pitch, roll: st.roll, broken: st.broken });
      }
      return out;
    },
    shots: () => S.shots,
    barriers: () => S.barriers,
    step(dt, heroes) {
      dt = Math.min(dt, 0.1);
      lastHeroes = heroes;
      S.time += dt;
      stepMission(heroes, dt);
      for (const e of S.enemies) stepEnemy(e, heroes, dt);
      stepShots(heroes, dt);
      stepProps(dt);
      stepZonesBarriers(heroes, dt);
      for (let i = pendingBooms.length - 1; i >= 0; i--) {
        const b = pendingBooms[i];
        if (b.at > S.time) continue;
        pendingBooms.splice(i, 1);
        explode(b.pos, 6, 55, 'car', null, heroes);
      }
      // forget the dead after their death animation
      for (let i = S.enemies.length - 1; i >= 0; i--) {
        const e = S.enemies[i];
        if (e.state === 'dead' && e.t > 3 && e.type !== 'pylon') S.enemies.splice(i, 1);
        else if (e.state === 'dead') e.t += dt;
      }
      const out = events;
      events = [];
      return out;
    },
    applyHit,
    applyEvent,
    /** Enemies as heroes see them (also what bots read). */
    views() {
      return S.enemies.map(enemyView);
    },
    snapshot() {
      return {
        t: q(S.time, 100),
        ph: PHASES.indexOf(S.phase),
        w: S.wave,
        ws: S.waves,
        k: S.kills,
        e: S.enemies.map((e) => [
          e.id,
          ENEMY_TYPES.indexOf(e.type),
          q(e.pos.x),
          q(e.pos.y),
          q(e.pos.z),
          q(e.yaw, 100),
          Math.round(e.hp),
          e.maxHp,
          STATES.indexOf(e.state),
          (e.state === 'lifted' ? 1 : 0) | (e.stunned > 0 || e.state === 'stunned' ? 2 : 0),
          q(e.t, 100),
          e.aim && (e.state === 'aim' || e.state === 'fire')
            ? [q(e.aim.x, 10), q(e.aim.y, 10), q(e.aim.z, 10)]
            : 0,
          typeof e.target === 'string' ? -1 : e.target || 0,
        ]),
        s: S.shots.map((s) => [
          s.id,
          SHOT_KINDS.indexOf(s.kind),
          q(s.pos.x),
          q(s.pos.y),
          q(s.pos.z),
          q(s.vel.x, 10),
          q(s.vel.y, 10),
          q(s.vel.z, 10),
        ]),
        p: [...S.movedProps].map((id) => {
          const st = S.props.get(id);
          return st
            ? [
                id,
                q(st.pos.x),
                q(st.pos.y),
                q(st.pos.z),
                q(st.yaw, 100),
                q(st.pitch, 100),
                q(st.roll, 100),
                st.broken ? 1 : 0,
              ]
            : [id, 0, 0, 0, 0, 0, 0, 1];
        }),
        o: {
          type: obj.type,
          text: obj.text,
          pr: q(obj.progress, 1000),
          tg: obj.targets
            ? obj.targets
                .map((id) => S.enemies.find((e) => e.id === id))
                .filter(Boolean)
                .map((e) => [e.id, q(e.pos.x), q(e.pos.z), q(Math.max(0, e.hp) / e.maxHp, 1000)])
            : null,
          df: obj.defend
            ? [q(obj.defend.pos.x), q(obj.defend.pos.z), q(obj.defend.hp / obj.defend.maxHp, 1000)]
            : null,
          tl: obj.timeLeft != null ? q(obj.timeLeft, 10) : null,
        },
        b: S.boss
          ? {
              id: S.boss.id,
              ph: S.boss.phase,
              a: S.boss.attack || '',
              at: q(S.boss.atkT, 100),
              m: S.boss.marks || [],
              by: q(S.boss.beamYaw || 0, 100),
              bo: S.boss.beamOn ? 1 : 0,
            }
          : null,
        br: S.barriers.map((b) => [
          b.id,
          q(b.pos.x),
          q(b.pos.y),
          q(b.pos.z),
          q(b.yaw, 100),
          b.width,
          b.height,
          q(b.hp / b.maxHp, 100),
        ]),
        z: S.zones.map((z) => [
          ZONE_KINDS.indexOf(z.kind),
          q(z.pos.x),
          q(z.pos.y),
          q(z.pos.z),
          z.radius,
          q(z.t, 10),
        ]),
      };
    },
    /** A new host takes over from the last snapshot it received. */
    load(snap) {
      const d = decodeSnap(snap);
      S.time = d.time;
      S.phase = d.phase;
      S.wave = d.wave;
      S.kills = d.kills || 0;
      S.enemies = d.enemies.map((x) => {
        const e = makeEnemy(x.type, x.pos);
        Object.assign(e, {
          id: x.id,
          yaw: x.yaw,
          hp: x.hp,
          maxHp: x.maxHp,
          state: x.state === 'spawn' ? 'move' : x.state,
          t: x.t,
        });
        if (x.lifted) {
          e.state = 'lifted';
          e.lifted = 1;
          e.liftH = 3;
        }
        nextId = Math.max(nextId, x.id + 1);
        return e;
      });
      S.shots = [];
      for (const p of d.props) {
        const lp = layout.props[p.id];
        if (!lp) continue;
        const st = propState(lp);
        Object.assign(st, {
          pos: p.pos,
          yaw: p.yaw,
          pitch: p.pitch,
          roll: p.roll,
          broken: p.broken,
          flying: false,
        });
        S.movedProps.add(p.id);
        if (p.broken) brokenSet.add(p.id);
      }
      if (d.objective) {
        obj.text = d.objective.text;
        obj.progress = d.objective.progress;
        if (obj.defend && d.objective.defend) obj.defend.hp = d.objective.defend.hp * obj.defend.maxHp;
        if (d.objective.timeLeft != null) obj.timeLeft = d.objective.timeLeft;
        if (obj.targets && d.objective.targets) obj.targets = d.objective.targets.map((t) => t.id);
      }
      if (d.boss)
        S.boss = {
          id: d.boss.id,
          phase: d.boss.phase,
          attack: null,
          atkT: 0,
          cd: 3,
          marks: [],
          beamYaw: 0,
          beamOn: false,
          summons: 0,
        };
    },
  };
  return sim;
}

/** Enemy object as heroes and bots read it (hero.js ctx.enemies). */
function enemyView(e) {
  return {
    id: e.id,
    type: e.type,
    pos: e.pos,
    yaw: e.yaw,
    hp: e.hp,
    maxHp: e.maxHp,
    radius: e.radius,
    height: e.height,
    state: e.state,
    lifted: e.state === 'lifted',
    stunned: e.stunned > 0 || e.state === 'stunned',
    flying: e.flying,
    t: e.t,
    target: e.target,
  };
}

/** Readable form of a snapshot (clients and host migration). */
export function decodeSnap(s) {
  if (!s) return null;
  return {
    time: s.t,
    phase: PHASES[s.ph] || 'fight',
    wave: s.w,
    waves: s.ws,
    kills: s.k,
    enemies: (s.e || []).map((a) => {
      const type = ENEMY_TYPES[a[1]];
      const d = def(type) || {};
      return {
        id: a[0],
        type,
        pos: { x: a[2], y: a[3], z: a[4] },
        yaw: a[5],
        hp: a[6],
        maxHp: a[7],
        state: STATES[a[8]] || 'idle',
        lifted: !!(a[9] & 1),
        stunned: !!(a[9] & 2),
        t: a[10],
        aim: a[11] ? { x: a[11][0], y: a[11][1], z: a[11][2] } : null,
        target: a[12] === -1 ? 'defend' : a[12] || null,
        radius: d.radius || 0.5,
        height: d.height || 1.8,
        flying: !!d.flying,
      };
    }),
    shots: (s.s || []).map((a) => ({
      id: a[0],
      kind: SHOT_KINDS[a[1]],
      pos: { x: a[2], y: a[3], z: a[4] },
      vel: { x: a[5], y: a[6], z: a[7] },
    })),
    props: (s.p || []).map((a) => ({
      id: a[0],
      pos: { x: a[1], y: a[2], z: a[3] },
      yaw: a[4],
      pitch: a[5],
      roll: a[6],
      broken: !!a[7],
    })),
    objective: s.o
      ? {
          type: s.o.type,
          text: s.o.text,
          progress: s.o.pr,
          targets: s.o.tg
            ? s.o.tg.map((t) => ({ id: t[0], pos: { x: t[1], y: 0, z: t[2] }, hp: t[3] }))
            : null,
          defend: s.o.df ? { pos: { x: s.o.df[0], y: 0, z: s.o.df[1] }, hp: s.o.df[2] } : null,
          timeLeft: s.o.tl,
        }
      : null,
    boss: s.b
      ? {
          id: s.b.id,
          phase: s.b.ph,
          attack: s.b.a || null,
          atkT: s.b.at,
          marks: s.b.m || [],
          beamYaw: s.b.by,
          beamOn: !!s.b.bo,
        }
      : null,
    barriers: (s.br || []).map((a) => ({
      id: a[0],
      pos: { x: a[1], y: a[2], z: a[3] },
      yaw: a[4],
      width: a[5],
      height: a[6],
      hp: a[7],
    })),
    zones: (s.z || []).map((a) => ({
      kind: ZONE_KINDS[a[0]],
      pos: { x: a[1], y: a[2], z: a[3] },
      radius: a[4],
      t: a[5],
    })),
  };
}

// ------------------------------------------------------------------------------- geometry helpers
function norm2(x, z) {
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
}
function norm3(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
/** Does segment a→b pass within r of the vertical capsule at p (feet) with height h? */
function segCapsule(a, b, p, r, h) {
  // closest approach in 2D, then check height at that point
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 1e-8 ? ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2 : 0;
  t = clamp(t, 0, 1);
  const cx = a.x + dx * t;
  const cz = a.z + dz * t;
  const cy = a.y + (b.y - a.y) * t;
  if ((cx - p.x) ** 2 + (cz - p.z) ** 2 > r * r) return false;
  return cy > p.y - r * 0.5 && cy < p.y + h + r * 0.5;
}
/** Segment vs. a vertical rectangle barrier (centre pos at its feet, yaw, width, height). */
function segBarrier(a, b, br) {
  const nx = -Math.sin(br.yaw);
  const nz = -Math.cos(br.yaw);
  const da = (a.x - br.pos.x) * nx + (a.z - br.pos.z) * nz;
  const db = (b.x - br.pos.x) * nx + (b.z - br.pos.z) * nz;
  if ((da > 0 && db > 0) || (da < 0 && db < 0)) return null;
  const t = da / (da - db || 1e-6);
  const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
  const along = Math.abs((p.x - br.pos.x) * nz - (p.z - br.pos.z) * nx);
  if (along > br.width / 2 || p.y < br.pos.y - 0.2 || p.y > br.pos.y + br.height) return null;
  return p;
}

export { MISSIONS };
