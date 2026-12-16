// Bot teammates: they play through the same input a human does (stick, aim, buttons), so the same hero
// code runs for everyone. Each hero has a role: Volt, Bulwark and Morph close in to brawl, Gravia keeps
// range and controls. Bots revive downed allies, use powers when they will matter, hold the objective,
// sidestep the titan's telegraphs and unstick themselves. Pure, no DOM.

import { HEROES } from './data.js';
import { rng, dist2D, yawTo, yawDir, clamp, wrapAngle } from './vec.js';

const ROLE = {
  volt: { range: 2.4, keep: 0, aggro: 1 },
  bulwark: { range: 2.6, keep: 0, aggro: 0.85 },
  gravia: { range: 22, keep: 13, aggro: 0.7 },
  morph: { range: 2.6, keep: 0, aggro: 1 },
};
const alive = (e) => e && e.state !== 'dead' && e.hp > 0;
const centerOf = (e) => ({ x: e.pos.x, y: e.pos.y + (e.height || 1.8) * 0.55, z: e.pos.z });

export function createBotBrain(hero, { seed = 1, skill = 0.8 } = {}) {
  const R = rng((seed * 7919 + 13) >>> 0);
  const role = ROLE[hero.heroId] || ROLE.volt;
  const def = HEROES[hero.heroId];
  const B = {
    target: null,
    retarget: 0,
    wp: null,
    navT: 0,
    stuckT: 0,
    last: { x: hero.pos.x, z: hero.pos.z },
    strafe: R() < 0.5 ? -1 : 1,
    strafeT: 1,
    react: 0,
    holdAttack: 0,
    jumpT: 0,
    yaw: hero.yaw || 0,
    unstick: 0,
    unstickDir: 1,
    prevAttack: false,
    powerT: 0.5 + R(),
  };

  function pickTarget(enemies, world) {
    let best = null;
    let bs = Infinity;
    const anchor = world.anchor;
    for (const e of enemies) {
      if (!alive(e)) continue;
      let d = dist2D(e.pos, hero.pos);
      if (e.type === 'pylon') d += world.close > 1 ? 30 : -12; // pylons unless something is on top of us
      if (e.type === 'titan') d -= 8;
      if (e.type === 'bomber') d -= 6; // pop seeker mines before they arrive
      if (e.lifted || e.stunned) d -= 4; // combo the controlled ones
      if (anchor) d += dist2D(e.pos, anchor) * 0.35; // defend: care about what threatens the anchor
      if (e.flying && role.range < 5) d += 10; // brawlers can't reach drones well
      if (d < bs) {
        bs = d;
        best = e;
      }
    }
    return best;
  }

  /** Turn a world direction into stick input relative to the aim yaw. */
  function stick(wx, wz, yaw) {
    const f = yawDir(yaw);
    const my = wx * f.x + wz * f.z;
    const mx = wx * -f.z + wz * f.x;
    const l = Math.hypot(mx, my);
    return l > 1 ? { mx: mx / l, my: my / l } : { mx, my };
  }

  function route(goal, world, dt) {
    B.navT -= dt;
    if (B.navT <= 0 || !B.wp) {
      B.navT = 0.4;
      const L = world.layout;
      const see = L.lineOfSight(
        { x: hero.pos.x, y: hero.pos.y + 1.2, z: hero.pos.z },
        { x: goal.x, y: (goal.y || 0) + 1.2, z: goal.z },
      );
      B.wp = dist2D(hero.pos, goal) < 8 || see ? goal : L.navNext(hero.pos, goal) || goal;
    }
    return B.wp;
  }

  /**
   * One decision tick. `world`: {heroes, enemies, layout, objective, boss, dt}.
   * Returns the input object stepHero reads.
   */
  function think(world) {
    const dt = world.dt || 1 / 30;
    const input = {
      mx: 0,
      my: 0,
      yaw: B.yaw,
      pitch: 0,
      sprint: false,
      jump: false,
      jumpPressed: false,
      attack: false,
      attackPressed: false,
      p1Pressed: false,
      p2Pressed: false,
      ultPressed: false,
      interact: false,
      aimPoint: null,
    };
    if (hero.down) return input;
    const enemies = world.enemies || [];
    const hostiles = enemies.filter((e) => alive(e) && e.type !== 'pylon');
    const obj = world.objective || {};
    const anchor = obj.defend ? obj.defend.pos : null;
    world.hostiles = hostiles.length;
    world.close = hostiles.filter((e) => dist2D(e.pos, hero.pos) < 10).length;
    world.anchor = anchor;

    // 1. dodge the titan's telegraphed attacks
    const boss = world.boss;
    let dodge = null;
    if (boss && boss.marks && boss.attack && boss.attack !== 'arrive') {
      for (const m of boss.marks) {
        const d = Math.hypot(hero.pos.x - m.x, hero.pos.z - m.z);
        if (d < (m.r || 4) + 1.5) {
          const k = d > 0.01 ? 1 / d : 1;
          dodge = { x: (hero.pos.x - m.x) * k, z: (hero.pos.z - m.z) * k };
        }
      }
      if (boss.attack === 'stomp' && boss.atkT > 0.7 && boss.atkT < 1.1 && hero.grounded)
        input.jumpPressed = input.jump = true;
    }

    // 2. revive a downed ally if it is reasonably safe (or nobody else is up)
    const downed = (world.heroes || [])
      .filter((h) => h.id !== hero.id && h.down)
      .sort((a, b) => dist2D(a.pos, hero.pos) - dist2D(b.pos, hero.pos))[0];
    const threat = hostiles.filter((e) => dist2D(e.pos, hero.pos) < 9).length;
    let goal = null;
    let wantRevive = false;
    const upCount = (world.heroes || []).filter((h) => !h.down).length;
    if (downed && !dodge && (threat < 3 || upCount <= 2)) {
      const d = dist2D(downed.pos, hero.pos);
      // the closest standing hero goes; everyone goes when the squad is falling apart
      const closer = (world.heroes || []).some(
        (h) => h.id !== hero.id && !h.down && dist2D(h.pos, downed.pos) < d - 2,
      );
      if (d < 60 && (!closer || upCount <= 2)) {
        wantRevive = true;
        if (d < 1.8) {
          input.interact = true;
          B.yaw = yawTo(hero.pos, downed.pos);
          input.yaw = B.yaw;
          return input;
        }
        goal = downed.pos;
      }
    }

    // 3. choose and track a target
    B.retarget -= dt;
    if (B.retarget <= 0 || !alive(B.target) || !enemies.includes(B.target)) {
      B.retarget = 0.8 + R() * 0.6;
      B.target = pickTarget(enemies, world);
    }
    const t = B.target;
    let dist = Infinity;
    if (t) {
      dist = dist2D(t.pos, hero.pos);
      const c = centerOf(t);
      const wantYaw = yawTo(hero.pos, c);
      // human-like aim: turn quickly but not instantly, with a little wobble
      const turn =
        clamp(wrapAngle(wantYaw - B.yaw), -9 * dt, 9 * dt) * skill +
        (1 - skill) * wrapAngle(wantYaw - B.yaw) * 0.04;
      B.yaw = wrapAngle(B.yaw + turn + (R() - 0.5) * 0.02);
      const dy = c.y - (hero.pos.y + 1.5);
      input.pitch = Math.atan2(dy, Math.max(1, dist));
      input.aimPoint = c;
      if (!goal) {
        const reach =
          t.type === 'titan'
            ? role.range + 3
            : t.type === 'pylon'
              ? role.range + 2.5
              : role.range + (t.radius || 0.5);
        if (role.keep > 0) {
          // ranged: hold distance, strafe
          B.strafeT -= dt;
          if (B.strafeT <= 0) {
            B.strafeT = 1.2 + R() * 1.8;
            B.strafe *= -1;
          }
          const ax = hero.pos.x - t.pos.x;
          const az = hero.pos.z - t.pos.z;
          const l = Math.hypot(ax, az) || 1;
          const back = dist < role.keep ? 1 : dist > role.range ? -1 : 0;
          goal = {
            x: hero.pos.x + (-az / l) * B.strafe * 3 + (ax / l) * back * 4,
            z: hero.pos.z + (ax / l) * B.strafe * 3 + (az / l) * back * 4,
          };
          if (dist > role.range + 6) goal = t.pos;
        } else if (dist > reach * 0.85) goal = t.pos;
        else if (t.type === 'titan') {
          // circle the titan's legs
          const a = Math.atan2(hero.pos.z - t.pos.z, hero.pos.x - t.pos.x) + 0.6 * B.strafe * dt * 3;
          goal = { x: t.pos.x + Math.cos(a) * reach * 0.8, z: t.pos.z + Math.sin(a) * reach * 0.8 };
        }
      }
      // attack when in reach and facing roughly the right way
      const facing = Math.abs(wrapAngle(wantYaw - B.yaw)) < 0.5;
      const canHit =
        role.keep > 0
          ? dist < role.range + 14 &&
            world.layout.lineOfSight({ x: hero.pos.x, y: hero.pos.y + 1.5, z: hero.pos.z }, c)
          : dist < role.range + (t.radius || 0.5) + (t.type === 'titan' ? 3 : 1) &&
            Math.abs(c.y - hero.pos.y) < (t.height || 2) + 1.5;
      if (canHit && facing && !wantRevive) {
        input.attack = true;
        input.attackPressed = !B.prevAttack || R() < 0.25;
      }
      // brawlers jump at drones that hover low
      if (t.flying && role.keep === 0 && dist < 6 && hero.grounded && R() < 0.05)
        input.jumpPressed = input.jump = true;
      powers(input, t, dist, hostiles, dt);
    } else if (!goal) {
      // nothing to fight: regroup on the objective or the nearest teammate
      goal = anchor || obj.pos || null;
      if (!goal) {
        const mate = (world.heroes || []).filter((h) => h.id !== hero.id && !h.bot && !h.down)[0];
        if (mate && dist2D(mate.pos, hero.pos) > 6) goal = mate.pos;
      }
    }
    // defend: never wander too far from the evac
    if (anchor && !wantRevive && dist2D(hero.pos, anchor) > 34) goal = anchor;

    // 4. movement (a world direction, turned into stick input against the final aim yaw)
    let wdir = null;
    if (dodge) {
      wdir = dodge;
      input.sprint = true;
    } else if (goal) {
      const wp = role.keep > 0 && t && !wantRevive && dist <= role.range + 6 ? goal : route(goal, world, dt);
      let wx = wp.x - hero.pos.x;
      let wz = wp.z - hero.pos.z;
      const l = Math.hypot(wx, wz);
      if (l > 0.3) {
        wx /= l;
        wz /= l;
        if (B.unstick > 0) {
          // slide sideways along whatever is blocking us
          const sx = -wz * B.unstickDir;
          const sz = wx * B.unstickDir;
          wx = wx * 0.3 + sx;
          wz = wz * 0.3 + sz;
        }
        wdir = { x: wx, z: wz };
        input.sprint = l > 12 || wantRevive;
      }
      // face where we are going when there is nothing to aim at
      if (!t || wantRevive)
        B.yaw = wrapAngle(B.yaw + clamp(wrapAngle(yawTo(hero.pos, wp) - B.yaw), -8 * dt, 8 * dt));
    }
    input.yaw = B.yaw;
    if (wdir) {
      const s = stick(wdir.x, wdir.z, B.yaw);
      input.mx = s.mx;
      input.my = s.my;
    }

    // 5. stuck detection: moving but not getting anywhere → sidestep and hop
    const moved = Math.hypot(hero.pos.x - B.last.x, hero.pos.z - B.last.z);
    const wants = Math.hypot(input.mx, input.my) > 0.4;
    if (wants && moved < 0.6 * dt && hero.grounded && !hero.state?.act) B.stuckT += dt;
    else B.stuckT = Math.max(0, B.stuckT - dt * 2);
    B.last = { x: hero.pos.x, z: hero.pos.z };
    if (B.stuckT > 0.6) {
      B.stuckT = 0;
      B.unstick = 0.9;
      B.unstickDir = R() < 0.5 ? -1 : 1;
      B.wp = null;
      B.navT = 0;
      if (hero.grounded) input.jumpPressed = input.jump = true;
    }
    B.unstick = Math.max(0, B.unstick - dt);
    B.prevAttack = input.attack;
    return input;
  }

  function powers(input, t, dist, hostiles, dt) {
    B.powerT -= dt;
    if (B.powerT > 0) return;
    const near = (r) => hostiles.filter((e) => dist2D(e.pos, hero.pos) < r).length;
    const P = def.powers;
    const id = hero.heroId;
    const ready = (k) => hero.cd[k] <= 0;
    const ult = hero.ult >= 100 && hero.cd.ult <= 0;
    let used = false;
    const big = t.type === 'titan' || t.type === 'brute';
    if (id === 'volt') {
      if (ult && (near(P.ult.radius) >= 3 || (big && dist < 8))) input.ultPressed = used = true;
      else if (
        ready('p2') &&
        dist < P.p2.range &&
        hostiles.filter((e) => dist2D(e.pos, t.pos) < 12).length >= 2
      )
        input.p2Pressed = used = true;
      else if (ready('p1') && dist > 6 && dist < 20 && !t.flying) input.p1Pressed = used = true;
    } else if (id === 'bulwark') {
      if (ult && near(12) >= 4) input.ultPressed = used = true;
      else if (ready('p2') && near(P.p2.radius || 8) >= 2) input.p2Pressed = used = true;
      else if (
        ready('p1') &&
        hostiles
          .filter((e) => e.type === 'trooper' || e.type === 'drone' || e.type === 'titan')
          .some((e) => dist2D(e.pos, hero.pos) < 30) &&
        hero.hp < hero.maxHp * 0.75
      )
        input.p1Pressed = used = true;
    } else if (id === 'gravia') {
      if (ult && hostiles.filter((e) => dist2D(e.pos, t.pos) < 12).length >= 3 && dist < P.ult.range)
        input.ultPressed = used = true;
      else if (
        ready('p1') &&
        dist < P.p1.range &&
        !big &&
        hostiles.filter((e) => dist2D(e.pos, t.pos) < P.p1.radius).length >= 2
      )
        input.p1Pressed = used = true;
      else if (ready('p2') && dist < P.p2.range) input.p2Pressed = used = true;
    } else if (id === 'morph') {
      const form = hero.form || 'human';
      if (ult && near(14) >= 3) input.ultPressed = used = true;
      else if (ready('p1') && form === 'human' && (near(8) >= 2 || big)) input.p1Pressed = used = true;
      else if (ready('p2') && form !== 'raptor' && t.flying) input.p2Pressed = used = true;
      else if (form === 'raptor' && !t.flying && dist < 14) input.attackPressed = used = true;
    }
    B.powerT = used ? 1.2 + R() * 1.5 : 0.3 + R() * 0.4;
  }

  return {
    think,
    get target() {
      return B.target;
    },
  };
}
