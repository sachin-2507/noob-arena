// Hero controller and powers. Pure (no Three.js, no DOM): it runs on the client that owns the hero (the
// host also runs it for bots) and in Node for the tests. Everything the rest of the game needs to know
// leaves through ctx.emit as plain events (see SPEC.md "HEROES"):
//   hit     → the host's sim applies damage / stun / lift to an enemy
//   fx      → cosmetic, every client's hero model plays it
//   prop    → Gravia lifts / throws a movable prop
//   ally    → a heal / buff / revive for a hero someone else owns (route to its owner, applyAlly there)
//   barrier → Bulwark's hard-light wall (the sim blocks shots with it)
//   zone    → persistent areas the sim applies (overload, singularity, dome)
// `by` on every event is the hero's unique id (hero.id); `hero` carries the hero type ('volt', ...).

import { GRAVITY, HEROES, REVIVE_TIME, DOWN_TIME, ULT_MAX, COMBO_LIFTED_MULT } from './data.js';
import { v3, copy, clamp, damp, dampAngle, wrapAngle, yawDir, yawTo, aimDir, q, dist2D } from './vec.js';

export const ANIMS = [
  'idle',
  'run',
  'sprint',
  'jump',
  'fall',
  'land',
  'glide',
  'fly',
  'attack1',
  'attack2',
  'attack3',
  'p1',
  'p2',
  'ult',
  'hit',
  'down',
  'revive',
  'dash',
];
export const FORMS = ['human', 'beast', 'raptor'];
export const HERO_RADIUS = 0.45;
export const HERO_HEIGHT = 1.85;

// Feel. Tuned by hand: snappy starts, a little slide on stops, generous jump forgiveness.
export const TUNE = {
  accel: 58, // m/s² on the ground toward the target speed
  decel: 42, // m/s² braking on the ground
  airAccel: 15, // air control
  turnRate: 14, // how fast the body turns toward the move direction (1/s)
  coyote: 0.12, // s after leaving a ledge you can still jump
  jumpBuffer: 0.14, // s a jump press is remembered before landing
  jumpCut: 0.5, // vertical speed kept when jump is released early (short hops)
  maxFall: 45, // terminal fall speed
  stepUp: 0.45, // ledges this high are stepped onto
  snapDown: 0.35, // stick to the ground over small drops when walking
  landSoft: 6.5, // fall speed that plays a soft landing
  landHard: 14, // fall speed that plays a heavy landing (knee bend, short stagger)
  crawl: 0.9, // m/s when down
  reviveRange: 2.5,
  regenDelay: 4, // seconds without damage before health regenerates
  regenRate: 0.05, // of max health per second
  hoverMax: 4, // Gravia hover budget (s)
  glideFall: 2, // Gravia max fall speed while gliding
  glideSpeed: 1.25, // Gravia horizontal speed multiplier while gliding
  comboWindow: 0.55, // s after a swing ends in which the next press continues the combo
  meleeLockRange: 3.6, // extra metres beyond reach where melee magnetises to a target
  diveSpeed: 34,
  dashTime: 0.2,
  ceiling: 70, // raptor flight ceiling above the ground
};

// Melee timing per hero: windup (anticipation) before the impact frame, per combo step.
const MELEE = {
  volt: { windup: [0.07, 0.07, 0.14], lunge: 12 },
  bulwark: { windup: [0.13, 0.12, 0.2], lunge: 8 },
  morph: { windup: [0.08, 0.08, 0.15], lunge: 11 },
  beast: { windup: [0.1, 0.1, 0.18], lunge: 14 },
};

const NO_INPUT = { mx: 0, my: 0, yaw: undefined, pitch: 0 };
const noop = () => {};
const FLAT = {
  groundAt: () => 0,
  collide: (pos) => ({ grounded: pos.y <= 0.001, groundY: 0, hitWall: false }),
  raycast: () => null,
};

export function createHero({ id, heroId, name, bot = false, pos = v3() } = {}) {
  const def = HEROES[heroId] || HEROES.volt;
  return {
    id: id ?? def.id,
    heroId: def.id,
    name: name || def.name,
    bot,
    pos: copy(pos),
    vel: v3(),
    yaw: 0,
    pitch: 0,
    grounded: true,
    hp: def.hp,
    maxHp: def.hp,
    ult: 0,
    down: false,
    downT: 0, // seconds spent down
    reviveT: 0, // revive progress (s, up to REVIVE_TIME)
    deadT: 0, // seconds left until respawn while down
    cd: { attack: 0, p1: 0, p2: 0, ult: 0 },
    anim: 'idle',
    animT: 0,
    form: 'human',
    state: freshState(pos),
    buffs: { dome: 0, roar: 0 },
    stats: { dmg: 0, kills: 0, downs: 0, revives: 0 },
  };
}

function freshState(pos) {
  return {
    spawn: copy(pos),
    aimYaw: 0,
    faceYaw: null,
    coyote: 0,
    jumpBuf: 0,
    jumped: false,
    jumpCut: false,
    jumpHeld: false,
    airT: 0,
    landT: 0,
    landHard: false,
    hoverLeft: TUNE.hoverMax,
    gliding: false,
    hovering: false,
    sprinting: false,
    speed: 0,
    act: null, // the running action: melee swing, power cast...
    actSeq: 0, // bumps on every new action so the model restarts the animation
    combo: -1, // last combo step done (0..2)
    comboT: 0, // window left to continue the combo
    queued: false, // a buffered attack press
    fireT: 0, // Gravia: time until the next pulse
    hand: 0,
    hitT: 0, // hit reaction
    blockT: 0, // Bulwark blocked a shot (shield flash)
    dash: null,
    overload: 0,
    arcT: 0,
    lift: null, // Gravia: {ids, propIds, t}
    raptorT: 0,
    dive: null,
    dome: null, // Bulwark: {pos, t, pulse}
    reviving: null, // id of the ally this hero is reviving
    shots: [], // own projectiles (Gravia pulses, hurl bolts)
    seq: 0,
  };
}

const powerOf = (hero, key) => HEROES[hero.heroId].powers[key];

// ---------------------------------------------------------------------------------------------------------
// Step

export function stepHero(hero, input, dt, ctx = {}) {
  dt = Math.min(Math.max(dt, 0), 0.1);
  input = input || NO_INPUT;
  const s = hero.state;
  const c = {
    layout: ctx.layout || FLAT,
    enemies: ctx.enemies || [],
    heroes: ctx.heroes || [],
    props: ctx.props || [],
    emit: ctx.emit || noop,
    time: ctx.time || 0,
    respawn: ctx.respawn,
    aimAssist: ctx.aimAssist !== false,
  };
  tickTimers(hero, dt);
  if (input.yaw !== undefined) s.aimYaw = input.yaw;
  else if (s.aimYaw === undefined) s.aimYaw = hero.yaw;
  hero.pitch = input.pitch || 0;

  if (hero.down) {
    stepDown(hero, input, dt, c);
    pickAnim(hero, dt);
    return hero;
  }

  if (s.overload <= 0) hero.ult = Math.min(ULT_MAX, hero.ult + dt);
  if (input.jumpPressed) s.jumpBuf = TUNE.jumpBuffer;

  const reviving = stepRevive(hero, input, dt, c);
  if (!reviving) handlePresses(hero, input, c);
  updateAction(hero, input, dt, c);
  updatePersistent(hero, dt, c);
  updateShots(hero, dt, c);

  if (s.dash) moveDash(hero, dt, c);
  else if (hero.form === 'raptor') moveFly(hero, input, dt, c);
  else {
    moveGround(hero, input, dt, c, reviving);
    letOut(hero, input, dt, c);
  }

  pickAnim(hero, dt);
  return hero;
}

/** Fell off a roof into a yard with no way out on foot, and walked about in it for a while: back on the street. */
function letOut(hero, input, dt, c) {
  const s = hero.state;
  if (!c.layout.exitFrom || !hero.grounded || hero.pos.y > 1.6) return;
  if (Math.hypot(input.mx || 0, input.my || 0) < 0.3) return;
  s.shutT = (s.shutT || 0) + dt;
  if (s.shutT < 1) return;
  s.shutT = 0;
  const to = c.layout.exitFrom(hero.pos);
  s.shut = to ? (s.shut || 0) + 1 : 0;
  if (s.shut < 3) return;
  s.shut = 0;
  Object.assign(hero.pos, to);
  hero.vel.x = hero.vel.y = hero.vel.z = 0;
  c.emit({ type: 'fx', kind: 'respawn', by: hero.id, hero: hero.heroId, pos: copy(hero.pos) });
}

function tickTimers(hero, dt) {
  const s = hero.state;
  for (const k in hero.cd) hero.cd[k] = Math.max(0, hero.cd[k] - dt);
  for (const k in hero.buffs) hero.buffs[k] = Math.max(0, hero.buffs[k] - dt);
  s.jumpBuf = Math.max(0, s.jumpBuf - dt);
  s.hitT = Math.max(0, s.hitT - dt);
  s.blockT = Math.max(0, s.blockT - dt);
  s.landT = Math.max(0, s.landT - dt);
  s.comboT = Math.max(0, s.comboT - dt);
  s.fireT = Math.max(0, s.fireT - dt);
  // Out of the fight for a few seconds: the suit patches you up.
  s.safeT = (s.safeT || 0) + dt;
  if (!hero.down && s.safeT > TUNE.regenDelay && hero.hp < hero.maxHp)
    hero.hp = Math.min(hero.maxHp, hero.hp + hero.maxHp * TUNE.regenRate * dt);
}

// ---------------------------------------------------------------------------------------------------------
// Input → actions

function busy(s) {
  return s.act && s.act.kind !== 'melee' && s.act.kind !== 'pulse';
}

function handlePresses(hero, input, c) {
  const s = hero.state;
  const def = HEROES[hero.heroId];
  if (s.dash || s.dive) return;

  if (input.ultPressed && hero.ult >= ULT_MAX && hero.cd.ult <= 0 && !busy(s)) {
    hero.ult = 0;
    hero.cd.ult = 1;
    startAction(hero, ultAction(hero));
    return;
  }
  if (input.p1Pressed && hero.cd.p1 <= 0 && !busy(s)) {
    const a = p1Action(hero, c);
    if (a) {
      startAction(hero, a);
      return;
    }
  }
  if (input.p2Pressed && hero.cd.p2 <= 0 && !busy(s)) {
    const a = p2Action(hero, c);
    if (a) {
      startAction(hero, a);
      return;
    }
  }

  const wantsAttack = input.attackPressed || input.attack;
  if (!wantsAttack) return;
  if (hero.form === 'raptor') {
    if (input.attackPressed) startDive(hero, input, c);
    return;
  }
  if (def.id === 'gravia') {
    if (s.fireT <= 0 && !busy(s)) firePulse(hero, input, c);
    return;
  }
  // Melee: a press during a swing is buffered and chains at the right frame; holding attack auto-chains.
  if (s.act && s.act.kind === 'melee') {
    if (input.attackPressed || input.attack) s.queued = true;
    return;
  }
  if (!s.act) {
    const next = s.comboT > 0 && s.combo < 2 ? s.combo + 1 : 0;
    startMelee(hero, next, input, c);
  }
}

function startAction(hero, a) {
  const s = hero.state;
  s.act = { t: 0, done: false, moveMult: 0.35, face: true, ...a };
  s.actSeq = (s.actSeq + 1) % 1000;
  s.queued = false;
}

function faceDirFromInput(hero, input) {
  const mx = input.mx || 0;
  const my = input.my || 0;
  if (Math.hypot(mx, my) > 0.3) {
    const f = yawDir(hero.state.aimYaw);
    const dx = f.x * my - f.z * mx;
    const dz = f.z * my + f.x * mx;
    return Math.atan2(-dx, -dz);
  }
  return hero.state.aimYaw;
}

function startMelee(hero, step, input, c) {
  const s = hero.state;
  const p = powerOf(hero, 'attack');
  const key = hero.form === 'beast' ? 'beast' : hero.heroId;
  const m = MELEE[key] || MELEE.volt;
  const reach = meleeReach(hero);
  const windup = m.windup[step];
  const dur = step === 2 ? p.rate * 1.75 : p.rate + 0.08;
  // Soft lock-on: magnetise toward the best target in front and lunge to close the gap.
  const target = findTarget(hero, c.enemies, reach + TUNE.meleeLockRange, 0.95);
  let faceYaw = faceDirFromInput(hero, input);
  let lunge = 2.5;
  if (target) {
    faceYaw = yawTo(hero.pos, target.pos);
    const gap = dist2D(hero.pos, target.pos) - (target.radius || 0.5) - reach * 0.65;
    lunge = clamp(gap / (windup + 0.06), 0, m.lunge);
  }
  startAction(hero, {
    kind: 'melee',
    anim: 'attack' + (step + 1),
    step,
    dur,
    impact: windup,
    chainAt: windup + 0.07,
    faceYaw,
    lunge,
    moveMult: 0.25,
  });
  s.combo = step;
}

function meleeReach(hero) {
  return powerOf(hero, 'attack').reach + (hero.form === 'beast' ? 0.9 : 0);
}

function ultAction(hero) {
  switch (hero.heroId) {
    case 'volt':
      return { kind: 'overload', anim: 'ult', dur: 0.8, impact: 0.3, moveMult: 0.1 };
    case 'bulwark':
      return { kind: 'aegis', anim: 'ult', dur: 0.9, impact: 0.42, moveMult: 0 };
    case 'gravia':
      return { kind: 'singularity', anim: 'ult', dur: 0.85, impact: 0.38, moveMult: 0.2 };
    default:
      return { kind: 'roar', anim: 'ult', dur: 1.05, impact: 0.38, moveMult: 0 };
  }
}

function p1Action(hero, c) {
  switch (hero.heroId) {
    case 'volt':
      return { kind: 'dashStart', anim: 'dash', dur: 0.02, impact: 0, moveMult: 1, face: false };
    case 'bulwark':
      return { kind: 'barrier', anim: 'p1', dur: 0.55, impact: 0.22, moveMult: 0.15 };
    case 'gravia':
      return { kind: 'lift', anim: 'p1', dur: 0.6, impact: 0.26, moveMult: 0.3 };
    default:
      // Beast form toggles. From raptor it lands you as a beast.
      return { kind: 'shift', anim: 'p1', dur: 0.5, impact: 0.18, moveMult: 0.4, face: false };
  }
}

function p2Action(hero) {
  switch (hero.heroId) {
    case 'volt':
      return { kind: 'chain', anim: 'p2', dur: 0.42, impact: 0.12, moveMult: 0.45 };
    case 'bulwark':
      return { kind: 'slam', anim: 'p2', dur: 0.95, impact: 9, moveMult: 0.5, airborne: true };
    case 'gravia':
      return { kind: 'hurl', anim: 'p2', dur: 0.55, impact: 0.24, moveMult: 0.35 };
    default:
      if (hero.form === 'raptor') return null;
      return { kind: 'raptor', anim: 'p2', dur: 0.4, impact: 0.12, moveMult: 0.6, face: false };
  }
}

function updateAction(hero, input, dt, c) {
  const s = hero.state;
  const a = s.act;
  if (!a) return;
  a.t += dt;
  if (a.kind === 'slam') return updateSlam(hero, a, dt, c);
  if (!a.done && a.t >= a.impact) {
    a.done = true;
    doImpact(hero, a, input, c);
  }
  if (s.act !== a) return; // impact started a new action
  if (a.kind === 'melee' && s.queued && a.t >= a.chainAt && a.step < 2) {
    startMelee(hero, a.step + 1, input, c);
    return;
  }
  if (a.t >= a.dur) {
    if (a.kind === 'melee') s.comboT = a.step < 2 ? TUNE.comboWindow : 0;
    if (a.kind === 'melee' && a.step === 2) s.combo = -1;
    s.act = null;
    s.queued = false;
  }
}

function doImpact(hero, a, input, c) {
  switch (a.kind) {
    case 'melee':
      return meleeImpact(hero, a, c);
    case 'pulse':
      return;
    case 'dashStart':
      return startDash(hero, input, c);
    case 'chain':
      return chainBolt(hero, input, c);
    case 'overload':
      return overload(hero, c);
    case 'barrier':
      return barrierWall(hero, c);
    case 'aegis':
      return aegis(hero, c);
    case 'lift':
      return lift(hero, input, c);
    case 'hurl':
      return hurl(hero, input, c);
    case 'singularity':
      return singularity(hero, input, c);
    case 'shift':
      return shiftBeast(hero, c);
    case 'raptor':
      return becomeRaptor(hero, c);
    case 'roar':
      return roar(hero, c);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Damage helpers

function dmgMult(hero, melee) {
  let m = 1;
  if (hero.buffs.roar > 0) m *= HEROES.morph.powers.ult.buffDmg;
  if (melee && hero.form === 'beast') m *= HEROES.morph.powers.p1.dmgMult;
  return m;
}

const centerOf = (e) => ({ x: e.pos.x, y: e.pos.y + (e.height || 1.8) * 0.5, z: e.pos.z });
const alive = (e) => e && e.pos && !(e.hp <= 0) && e.state !== 'dead';

/** Emit a hit on an enemy, applying buffs and the lifted/stunned combo. Returns the damage dealt. */
function hitEnemy(hero, c, e, base, power, extra = {}) {
  let dmg = base > 0 ? base * dmgMult(hero, extra.melee) : 0;
  const combo = dmg > 0 && (e.lifted || e.stunned);
  if (combo) {
    dmg *= COMBO_LIFTED_MULT;
    c.emit({
      type: 'fx',
      kind: 'combo',
      by: hero.id,
      hero: hero.heroId,
      pos: centerOf(e),
      enemyId: e.id,
      power,
    });
  }
  dmg = Math.round(dmg);
  const ev = {
    type: 'hit',
    enemyId: e.id,
    dmg,
    knock: extra.knock || v3(),
    by: hero.id,
    hero: hero.heroId,
    power,
  };
  if (extra.stun) ev.stun = extra.stun;
  if (extra.lift) ev.lift = extra.lift;
  if (extra.liftHeight) ev.liftHeight = extra.liftHeight;
  if (combo) ev.combo = true;
  c.emit(ev);
  if (dmg > 0) {
    hero.stats.dmg += dmg;
    if (hero.state.overload <= 0) hero.ult = Math.min(ULT_MAX, hero.ult + dmg / 4);
  }
  return dmg;
}

const knockFrom = (from, e, h, up = 0) => {
  const dx = e.pos.x - from.x;
  const dz = e.pos.z - from.z;
  const l = Math.hypot(dx, dz) || 1;
  return { x: (dx / l) * h, y: up, z: (dz / l) * h };
};

// ---------------------------------------------------------------------------------------------------------
// Melee

function meleeImpact(hero, a, c) {
  const p = powerOf(hero, 'attack');
  const reach = meleeReach(hero);
  const fwd = yawDir(hero.yaw);
  const base = p.combo[a.step];
  const heavy = a.step === 2;
  const kb = (p.knock || 2.5) * (heavy ? 2 : 1);
  let n = 0;
  const hits = [];
  for (const e of c.enemies) {
    if (!alive(e)) continue;
    const d = dist2D(hero.pos, e.pos) - (e.radius || 0.5);
    if (d > reach) continue;
    if (e.pos.y > hero.pos.y + 2.4 || e.pos.y + (e.height || 1.8) < hero.pos.y - 0.4) continue;
    const ang = Math.abs(wrapAngle(yawTo(hero.pos, e.pos) - hero.yaw));
    if (ang > 1.2 && d > 0.4) continue;
    hits.push([d, e]);
  }
  hits.sort((x, y) => x[0] - y[0]);
  for (const [, e] of hits.slice(0, 4)) {
    hitEnemy(hero, c, e, base, p.id, {
      melee: true,
      knock: knockFrom(hero.pos, e, kb, heavy ? 3.5 : 0.5),
    });
    n++;
  }
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: {
      x: hero.pos.x + fwd.x * 1.1,
      y: hero.pos.y + (hero.form === 'beast' ? 1.1 : 1.25),
      z: hero.pos.z + fwd.z * 1.1,
    },
    dir: fwd,
    step: a.step,
    hit: n,
    targets: hits.slice(0, 4).map((h) => h[1].id),
    form: hero.form,
  });
}

// ---------------------------------------------------------------------------------------------------------
// Volt

function startDash(hero, input, c) {
  const s = hero.state;
  const p = powerOf(hero, 'p1');
  const yaw = faceDirFromInput(hero, input);
  hero.yaw = yaw;
  const dir = yawDir(yaw);
  s.dash = { dir, left: p.dist, from: copy(hero.pos), hit: [], t: 0 };
  hero.cd.p1 = p.cd;
  s.act = null;
  hero.vel.y = 0;
}

function moveDash(hero, dt, c) {
  const s = hero.state;
  const d = s.dash;
  const p = powerOf(hero, 'p1');
  const speed = p.dist / TUNE.dashTime;
  let move = Math.min(d.left, speed * dt);
  d.t += dt;
  let blocked = false;
  while (move > 1e-6) {
    const stepLen = Math.min(0.5, move);
    move -= stepLen;
    d.left -= stepLen;
    hero.pos.x += d.dir.x * stepLen;
    hero.pos.z += d.dir.z * stepLen;
    const vel = { x: d.dir.x * speed, y: 0, z: d.dir.z * speed };
    const res = c.layout.collide(hero.pos, HERO_RADIUS, HERO_HEIGHT, vel) || {};
    const g = res.groundY ?? c.layout.groundAt(hero.pos.x, hero.pos.z);
    if (hero.pos.y < g && g - hero.pos.y <= TUNE.stepUp) hero.pos.y = g;
    // Passing through enemies: everyone within the dash's width takes the hit once.
    for (const e of c.enemies) {
      if (!alive(e) || d.hit.includes(e.id)) continue;
      if (dist2D(hero.pos, e.pos) > p.width / 2 + (e.radius || 0.5)) continue;
      if (Math.abs(e.pos.y + (e.height || 1.8) / 2 - (hero.pos.y + 1)) > 2.2) continue;
      d.hit.push(e.id);
      const side = { x: -d.dir.z, z: d.dir.x };
      const sgn = (e.pos.x - hero.pos.x) * side.x + (e.pos.z - hero.pos.z) * side.z >= 0 ? 1 : -1;
      hitEnemy(hero, c, e, p.dmg, p.id, {
        knock: { x: side.x * sgn * 4 + d.dir.x * 2, y: 2.5, z: side.z * sgn * 4 + d.dir.z * 2 },
        stun: 0.35,
      });
    }
    if (res.hitWall) {
      blocked = true;
      break;
    }
  }
  if (blocked || d.left <= 1e-6 || d.t > TUNE.dashTime * 2) {
    c.emit({
      type: 'fx',
      kind: p.fx,
      by: hero.id,
      hero: hero.heroId,
      power: p.id,
      pos: d.from,
      to: copy(hero.pos),
      targets: d.hit.slice(),
      dir: d.dir,
    });
    const keep = HEROES.volt.sprint * 0.8;
    hero.vel.x = d.dir.x * keep;
    hero.vel.z = d.dir.z * keep;
    hero.vel.y = 0;
    s.dash = null;
    s.sprinting = true;
  }
  hero.state.speed = speed;
}

function handPos(hero, side = 1) {
  const f = yawDir(hero.yaw);
  const r = { x: -f.z, z: f.x };
  return {
    x: hero.pos.x + f.x * 0.55 + r.x * 0.25 * side,
    y: hero.pos.y + 1.4,
    z: hero.pos.z + f.z * 0.55 + r.z * 0.25 * side,
  };
}

function aimPointOf(hero, input, c, range) {
  const s = hero.state;
  const from = { x: hero.pos.x, y: hero.pos.y + 1.5, z: hero.pos.z };
  let p = input.aimPoint;
  if (!p) {
    const d = aimDir(s.aimYaw, hero.pitch || 0);
    const hit = c.layout.raycast(from, d, range, { props: true });
    p = hit ? hit.point : { x: from.x + d.x * range, y: from.y + d.y * range, z: from.z + d.z * range };
  }
  // Clip to the power's range.
  const dx = p.x - from.x;
  const dy = p.y - from.y;
  const dz = p.z - from.z;
  const l = Math.hypot(dx, dy, dz);
  if (l > range) {
    const k = range / l;
    p = { x: from.x + dx * k, y: from.y + dy * k, z: from.z + dz * k };
  }
  return copy(p);
}

function chainBolt(hero, input, c) {
  const p = powerOf(hero, 'p2');
  const s = hero.state;
  hero.yaw = s.aimYaw;
  let first = findTarget(hero, c.enemies, p.range, 0.45);
  if (!first) {
    // Fall back to the enemy closest to where the crosshair lands.
    const ap = aimPointOf(hero, input, c, p.range);
    let best = 4;
    for (const e of c.enemies) {
      if (!alive(e)) continue;
      const d = Math.hypot(e.pos.x - ap.x, centerOf(e).y - ap.y, e.pos.z - ap.z);
      if (d < best) ((best = d), (first = e));
    }
  }
  const from = handPos(hero, 1);
  if (!first) {
    // Nothing to arc to: a short discharge toward the crosshair and a quick recharge.
    hero.cd.p2 = 1.5;
    c.emit({
      type: 'fx',
      kind: p.fx,
      by: hero.id,
      hero: hero.heroId,
      power: p.id,
      pos: from,
      to: aimPointOf(hero, input, c, p.range * 0.6),
      targets: [],
      points: [],
    });
    return;
  }
  hero.cd.p2 = p.cd;
  const chain = [first];
  let cur = first;
  while (chain.length < p.jumps) {
    let next = null;
    let best = p.jumpRange;
    for (const e of c.enemies) {
      if (!alive(e) || chain.includes(e)) continue;
      const d = Math.hypot(e.pos.x - cur.pos.x, e.pos.y - cur.pos.y, e.pos.z - cur.pos.z);
      if (d < best) ((best = d), (next = e));
    }
    if (!next) break;
    chain.push(next);
    cur = next;
  }
  let dmg = p.dmg;
  let prev = from;
  for (const e of chain) {
    const k = knockFrom(prev, e, 2, 1);
    hitEnemy(hero, c, e, dmg, p.id, { knock: k, stun: 0.25 });
    dmg *= p.falloff;
    prev = e.pos;
  }
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: from,
    targets: chain.map((e) => e.id),
    points: chain.map(centerOf),
  });
}

function overload(hero, c) {
  const p = powerOf(hero, 'ult');
  hero.state.overload = p.dur;
  hero.state.arcT = 0;
  c.emit({
    type: 'zone',
    kind: 'overload',
    pos: copy(hero.pos),
    radius: p.radius,
    dur: p.dur,
    dps: p.dps,
    follow: hero.id,
    by: hero.id,
    hero: hero.heroId,
  });
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: copy(hero.pos),
    radius: p.radius,
    dur: p.dur,
  });
}

// ---------------------------------------------------------------------------------------------------------
// Bulwark

function barrierWall(hero, c) {
  const p = powerOf(hero, 'p1');
  const s = hero.state;
  hero.yaw = s.aimYaw;
  const f = yawDir(hero.yaw);
  const pos = { x: hero.pos.x + f.x * 2.6, y: 0, z: hero.pos.z + f.z * 2.6 };
  pos.y = c.layout.groundAt(pos.x, pos.z);
  if (Math.abs(pos.y - hero.pos.y) > 1.5) pos.y = hero.pos.y;
  hero.cd.p1 = p.cd;
  s.seq++;
  const id = `${hero.id}:w${s.seq}`;
  c.emit({
    type: 'barrier',
    id,
    pos,
    yaw: hero.yaw,
    width: p.width,
    height: p.height,
    hp: p.hp,
    dur: p.dur,
    by: hero.id,
    hero: hero.heroId,
  });
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos,
    yaw: hero.yaw,
    width: p.width,
    height: p.height,
    dur: p.dur,
    barrierId: id,
  });
}

function updateSlam(hero, a, dt, c) {
  const p = powerOf(hero, 'p2');
  const s = hero.state;
  if (!a.started) {
    a.started = true;
    hero.cd.p2 = p.cd;
    hero.yaw = s.aimYaw;
    // On the ground: a short heavy hop. In the air: plunge straight down.
    if (hero.grounded) {
      hero.vel.y = 7.5;
      hero.grounded = false;
      a.hopT = 0;
    } else {
      hero.vel.y = -22;
    }
  }
  if (!a.done) {
    // After the apex, drive down hard.
    if (a.t > 0.28 && hero.vel.y > -26) hero.vel.y -= 70 * dt;
    if ((hero.grounded && a.t > 0.12) || a.t > 1.6) {
      a.done = true;
      a.landedAt = a.t;
      const pos = copy(hero.pos);
      for (const e of c.enemies) {
        if (!alive(e)) continue;
        const d = dist2D(pos, e.pos);
        if (d > p.radius + (e.radius || 0.5) || Math.abs(e.pos.y - pos.y) > 3) continue;
        const fall = 1 - d / (p.radius + 1);
        hitEnemy(hero, c, e, p.dmg * (0.6 + 0.4 * fall), p.id, {
          knock: knockFrom(pos, e, 3 + 4 * fall, p.lift * 1.6),
          stun: p.stun,
        });
      }
      c.emit({
        type: 'fx',
        kind: p.fx,
        by: hero.id,
        hero: hero.heroId,
        power: p.id,
        pos,
        radius: p.radius,
      });
    }
    return;
  }
  if (a.t - a.landedAt > 0.45) hero.state.act = null;
}

function aegis(hero, c) {
  const p = powerOf(hero, 'ult');
  const pos = copy(hero.pos);
  hero.state.dome = { pos, t: p.dur, pulse: 0 };
  c.emit({
    type: 'zone',
    kind: 'dome',
    pos,
    radius: p.radius,
    dur: p.dur,
    dmgTaken: p.dmgTaken,
    hps: p.hps,
    by: hero.id,
    hero: hero.heroId,
  });
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos,
    radius: p.radius,
    dur: p.dur,
  });
}

// ---------------------------------------------------------------------------------------------------------
// Gravia

function firePulse(hero, input, c) {
  const p = powerOf(hero, 'attack');
  const s = hero.state;
  s.fireT = p.rate;
  s.hand = 1 - s.hand;
  hero.yaw = s.aimYaw;
  const from = handPos(hero, s.hand ? 1 : -1);
  let to = aimPointOf(hero, input, c, p.range);
  // Aim assist: snap to an enemy very close to the crosshair line.
  if (c.aimAssist) {
    const t = findTarget(hero, c.enemies, p.range, 0.09);
    if (t) to = centerOf(t);
  }
  launchShot(hero, c, {
    kind: 'pulse',
    from,
    to,
    speed: p.speed,
    dmg: p.dmg,
    radius: 0.35,
    splash: 0,
    power: p.id,
    maxDist: p.range,
  });
  startAction(hero, {
    kind: 'pulse',
    anim: s.hand ? 'attack1' : 'attack2',
    dur: Math.min(0.26, p.rate),
    impact: 0,
    moveMult: 0.8,
    faceYaw: s.aimYaw,
  });
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: from,
    to,
    speed: p.speed,
  });
}

function launchShot(hero, c, o) {
  const dx = o.to.x - o.from.x;
  const dy = o.to.y - o.from.y;
  const dz = o.to.z - o.from.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  const dir = { x: dx / l, y: dy / l, z: dz / l };
  // Buildings stop shots: clip the flight to the first wall.
  let maxDist = Math.min(o.maxDist || 60, l + 0.5);
  const hit = c.layout.raycast(o.from, dir, maxDist, { props: true });
  if (hit && hit.dist < maxDist) maxDist = hit.dist;
  hero.state.shots.push({
    kind: o.kind,
    pos: copy(o.from),
    dir,
    speed: o.speed,
    dmg: o.dmg,
    radius: o.radius,
    splash: o.splash,
    power: o.power,
    left: maxDist,
  });
}

function updateShots(hero, dt, c) {
  const shots = hero.state.shots;
  for (let i = shots.length - 1; i >= 0; i--) {
    const sh = shots[i];
    let move = Math.min(sh.left, sh.speed * dt);
    let done = false;
    while (move > 1e-6 && !done) {
      const st = Math.min(0.6, move);
      move -= st;
      sh.left -= st;
      sh.pos.x += sh.dir.x * st;
      sh.pos.y += sh.dir.y * st;
      sh.pos.z += sh.dir.z * st;
      for (const e of c.enemies) {
        if (!alive(e)) continue;
        const ce = centerOf(e);
        const r = (e.radius || 0.5) + sh.radius;
        const hh = (e.height || 1.8) / 2;
        if (Math.hypot(ce.x - sh.pos.x, ce.z - sh.pos.z) > r) continue;
        if (Math.abs(ce.y - sh.pos.y) > hh + sh.radius) continue;
        done = true;
        if (!sh.splash) hitEnemy(hero, c, e, sh.dmg, sh.power, { knock: scaleDir(sh.dir, 1.5) });
        break;
      }
    }
    if (sh.left <= 1e-6) done = true;
    if (!done) continue;
    if (sh.splash) {
      for (const e of c.enemies) {
        if (!alive(e)) continue;
        const ce = centerOf(e);
        const d = Math.hypot(ce.x - sh.pos.x, ce.y - sh.pos.y, ce.z - sh.pos.z);
        if (d > sh.splash + (e.radius || 0.5)) continue;
        const k = 1 - Math.min(1, d / (sh.splash + 1));
        hitEnemy(hero, c, e, sh.dmg * (0.5 + 0.5 * k), sh.power, {
          knock: knockFrom(sh.pos, e, 6 * k + 2, 4 * k + 1),
        });
      }
      c.emit({
        type: 'fx',
        kind: 'graviaImpact',
        by: hero.id,
        hero: hero.heroId,
        power: sh.power,
        pos: copy(sh.pos),
        radius: sh.splash,
      });
    }
    shots.splice(i, 1);
  }
}

const scaleDir = (d, k) => ({ x: d.x * k, y: d.y * k, z: d.z * k });

function lift(hero, input, c) {
  const p = powerOf(hero, 'p1');
  const s = hero.state;
  hero.yaw = s.aimYaw;
  const at = aimPointOf(hero, input, c, p.range);
  at.y = c.layout.groundAt(at.x, at.z);
  hero.cd.p1 = p.cd;
  const ids = [];
  for (const e of c.enemies) {
    if (!alive(e)) continue;
    if (dist2D(at, e.pos) > p.radius + (e.radius || 0.5)) continue;
    if (e.pos.y - at.y > p.height + 6) continue;
    ids.push(e.id);
    hitEnemy(hero, c, e, 0, p.id, { lift: p.dur, liftHeight: p.height, knock: { x: 0, y: 5, z: 0 } });
  }
  const propIds = [];
  for (const pr of c.props) {
    if (!pr.movable || propIds.length >= 3) continue;
    if (dist2D(at, pr.pos) > p.radius) continue;
    propIds.push(pr.id);
    c.emit({ type: 'prop', propId: pr.id, action: 'lift', height: p.height, dur: p.dur, by: hero.id });
  }
  s.lift = { ids, propIds, t: p.dur, pos: at };
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: at,
    radius: p.radius,
    dur: p.dur,
    height: p.height,
    targets: ids,
    propIds,
  });
}

function hurl(hero, input, c) {
  const p = powerOf(hero, 'p2');
  const s = hero.state;
  hero.yaw = s.aimYaw;
  hero.cd.p2 = p.cd;
  const to = aimPointOf(hero, input, c, p.range);
  const propIds = [];
  const thrown = [];
  // 1) Whatever Lift is holding: props fly at the crosshair, lifted enemies get slammed along.
  if (s.lift && s.lift.t > 0) {
    for (const id of s.lift.propIds) {
      const pr = c.props.find((x) => x.id === id);
      if (pr) propIds.push(pr);
    }
    for (const id of s.lift.ids) {
      const e = c.enemies.find((x) => x.id === id);
      if (alive(e)) thrown.push(e);
    }
    s.lift = null;
  }
  // 2) Otherwise grab the nearest movable prop (a car, a dumpster) within reach.
  if (!propIds.length && !thrown.length) {
    let best = null;
    let bd = 14;
    for (const pr of c.props) {
      if (!pr.movable) continue;
      const d = dist2D(hero.pos, pr.pos);
      if (d < bd) ((bd = d), (best = pr));
    }
    if (best) propIds.push(best);
  }
  for (const pr of propIds) {
    const from = { x: pr.pos.x, y: (pr.pos.y || 0) + 2.5, z: pr.pos.z };
    const d = norm3(to.x - from.x, to.y - from.y, to.z - from.z);
    c.emit({
      type: 'prop',
      propId: pr.id,
      action: 'throw',
      vel: { x: d.x * p.speed, y: d.y * p.speed + 2, z: d.z * p.speed },
      by: hero.id,
      heroDamage: true, // the hero applies the impact damage (below); the sim only moves the prop
    });
    launchShot(hero, c, {
      kind: 'prop',
      from,
      to,
      speed: p.speed,
      dmg: p.dmg,
      radius: 1.2,
      splash: p.radius,
      power: p.id,
      maxDist: p.range + 15,
    });
  }
  for (const e of thrown) {
    const d = norm3(to.x - e.pos.x, 0, to.z - e.pos.z);
    hitEnemy(hero, c, e, p.dmg, p.id, { knock: { x: d.x * 18, y: 5, z: d.z * 18 }, stun: 0.8 });
  }
  // 3) Nothing to throw: a dense graviton bolt that bursts on impact.
  if (!propIds.length && !thrown.length) {
    launchShot(hero, c, {
      kind: 'bolt',
      from: handPos(hero, 1),
      to,
      speed: p.speed,
      dmg: p.dmg,
      radius: 0.6,
      splash: p.radius,
      power: p.id,
      maxDist: p.range,
    });
  }
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: handPos(hero, 1),
    to,
    speed: p.speed,
    propIds: propIds.map((x) => x.id),
    targets: thrown.map((e) => e.id),
  });
}

const norm3 = (x, y, z) => {
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
};

function singularity(hero, input, c) {
  const p = powerOf(hero, 'ult');
  hero.yaw = hero.state.aimYaw;
  const at = aimPointOf(hero, input, c, p.range);
  const g = c.layout.groundAt(at.x, at.z);
  at.y = Math.max(at.y, g + 1.8);
  c.emit({
    type: 'zone',
    kind: 'singularity',
    pos: at,
    radius: p.radius,
    dur: p.dur,
    pull: p.pull,
    dps: p.dps,
    by: hero.id,
    hero: hero.heroId,
  });
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: at,
    from: handPos(hero, 1),
    radius: p.radius,
    dur: p.dur,
  });
}

// ---------------------------------------------------------------------------------------------------------
// Morph

function setForm(hero, form) {
  if (hero.form === form) return;
  const mult = HEROES.morph.powers.p1.hpMult;
  if (hero.form === 'beast') {
    hero.maxHp = Math.round(hero.maxHp / mult);
    hero.hp = Math.min(hero.maxHp, hero.hp / mult);
  }
  if (form === 'beast') {
    hero.maxHp = Math.round(hero.maxHp * mult);
    hero.hp = hero.hp * mult;
  }
  hero.form = form;
}

function shiftBeast(hero, c) {
  const p = powerOf(hero, 'p1');
  const from = hero.form;
  const to = hero.form === 'beast' ? 'human' : 'beast';
  if (from === 'raptor') endRaptor(hero, c, false);
  setForm(hero, to);
  hero.cd.p1 = p.cd;
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: copy(hero.pos),
    from,
    form: to,
  });
}

function becomeRaptor(hero, c) {
  const p = powerOf(hero, 'p2');
  const from = hero.form;
  setForm(hero, 'raptor');
  hero.state.raptorT = p.dur;
  hero.vel.y = Math.max(hero.vel.y, 9); // a powerful first wingbeat
  hero.grounded = false;
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos: copy(hero.pos),
    from,
    form: 'raptor',
  });
}

function endRaptor(hero, c, fx = true) {
  const p = powerOf(hero, 'p2');
  hero.state.raptorT = 0;
  hero.state.dive = null;
  hero.cd.p2 = p.cd;
  if (hero.form === 'raptor') hero.form = 'human';
  if (fx)
    c.emit({
      type: 'fx',
      kind: 'morphShift',
      by: hero.id,
      hero: hero.heroId,
      power: p.id,
      pos: copy(hero.pos),
      from: 'raptor',
      form: 'human',
    });
}

function startDive(hero, input, c) {
  const s = hero.state;
  const to = aimPointOf(hero, input, c, 60);
  let d = norm3(to.x - hero.pos.x, to.y - hero.pos.y, to.z - hero.pos.z);
  // Dives always go down at least a little, so a dive never turns into a climb.
  if (d.y > -0.3) d = norm3(d.x, -0.3, d.z);
  s.dive = { dir: d, t: 0 };
  s.actSeq = (s.actSeq + 1) % 1000;
  c.emit({
    type: 'fx',
    kind: 'morphDiveStart',
    by: hero.id,
    hero: hero.heroId,
    power: 'raptor',
    pos: copy(hero.pos),
    dir: d,
  });
}

function diveImpact(hero, c) {
  const p = powerOf(hero, 'p2');
  const pos = copy(hero.pos);
  for (const e of c.enemies) {
    if (!alive(e)) continue;
    const ce = centerOf(e);
    const d = Math.hypot(ce.x - pos.x, ce.y - pos.y - 0.5, ce.z - pos.z);
    if (d > p.diveRadius + (e.radius || 0.5)) continue;
    const k = 1 - Math.min(1, d / (p.diveRadius + 1));
    hitEnemy(hero, c, e, p.diveDmg * (0.6 + 0.4 * k), p.id, {
      knock: knockFrom(pos, e, 4 + 5 * k, 4 * k + 1),
      stun: 0.6,
    });
  }
  c.emit({
    type: 'fx',
    kind: 'morphDive',
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos,
    radius: p.diveRadius,
  });
  endRaptor(hero, c, false);
  hero.vel.x *= 0.2;
  hero.vel.z *= 0.2;
  hero.vel.y = Math.max(hero.vel.y, 4);
  hero.state.landT = 0.35;
  hero.state.landHard = true;
}

function roar(hero, c) {
  const p = powerOf(hero, 'ult');
  const pos = copy(hero.pos);
  for (const e of c.enemies) {
    if (!alive(e)) continue;
    if (Math.hypot(e.pos.x - pos.x, e.pos.y - pos.y, e.pos.z - pos.z) > p.radius + (e.radius || 0.5))
      continue;
    hitEnemy(hero, c, e, 10, p.id, { knock: knockFrom(pos, e, 5, 1.5), stun: p.stun });
  }
  applyBuff(hero, 'roar', p.buffDur);
  for (const h of c.heroes) {
    if (!h || h.id === hero.id || h.down) continue;
    if (dist2D(h.pos, pos) > p.radius) continue;
    c.emit({ type: 'ally', heroId: h.id, kind: 'roar', secs: p.buffDur, by: hero.id });
  }
  c.emit({
    type: 'fx',
    kind: p.fx,
    by: hero.id,
    hero: hero.heroId,
    power: p.id,
    pos,
    radius: p.radius,
    form: hero.form,
  });
}

// ---------------------------------------------------------------------------------------------------------
// Persistent power state (overload arcs, lift timer, dome pulses, raptor timer)

function updatePersistent(hero, dt, c) {
  const s = hero.state;
  if (s.overload > 0) {
    s.overload = Math.max(0, s.overload - dt);
    s.arcT -= dt;
    if (s.arcT <= 0) {
      // Cosmetic arcs to whatever is close; the sim applies the zone's damage.
      s.arcT = 0.3;
      const r = HEROES.volt.powers.ult.radius;
      const near = c.enemies.filter((e) => alive(e) && dist2D(e.pos, hero.pos) < r).slice(0, 3);
      c.emit({
        type: 'fx',
        kind: 'voltArc',
        by: hero.id,
        hero: hero.heroId,
        power: 'overload',
        pos: { x: hero.pos.x, y: hero.pos.y + 1.1, z: hero.pos.z },
        targets: near.map((e) => e.id),
        points: near.map(centerOf),
      });
    }
  }
  if (s.lift) {
    s.lift.t -= dt;
    if (s.lift.t <= 0) s.lift = null;
  }
  if (s.dome) {
    const p = HEROES.bulwark.powers.ult;
    s.dome.t -= dt;
    s.dome.pulse -= dt;
    if (s.dome.pulse <= 0) {
      s.dome.pulse = 0.5;
      for (const h of [hero, ...c.heroes]) {
        if (!h || h.down || (h !== hero && h.id === hero.id)) continue;
        if (dist2D(h.pos, s.dome.pos) > p.radius) continue;
        if (h === hero) {
          applyBuff(hero, 'dome', 0.75);
          healHero(hero, p.hps * 0.5);
        } else {
          c.emit({ type: 'ally', heroId: h.id, kind: 'dome', secs: 0.75, by: hero.id });
          c.emit({ type: 'ally', heroId: h.id, kind: 'heal', amount: p.hps * 0.5, by: hero.id });
        }
      }
    }
    if (s.dome.t <= 0) s.dome = null;
  }
  if (hero.form === 'raptor' && !s.dive) {
    s.raptorT -= dt;
    if (s.raptorT <= 0) endRaptor(hero, c, true);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Movement

function speedMult(hero) {
  let m = 1;
  if (hero.state.overload > 0) m *= HEROES.volt.powers.ult.speedMult;
  if (hero.form === 'beast') m *= HEROES.morph.powers.p1.speedMult;
  return m;
}

function moveGround(hero, input, dt, c, reviving) {
  const s = hero.state;
  const def = HEROES[hero.heroId];
  const vel = hero.vel;
  let mx = input.mx || 0;
  let my = input.my || 0;
  const ml = Math.hypot(mx, my);
  if (ml > 1) ((mx /= ml), (my /= ml));
  const f = yawDir(s.aimYaw);
  const dx = f.x * my - f.z * mx;
  const dz = f.z * my + f.x * mx;
  const inten = Math.min(1, Math.hypot(dx, dz));

  let mult = speedMult(hero);
  if (s.act) mult *= s.act.moveMult;
  if (reviving) mult = 0;
  if (s.landT > 0 && s.landHard) mult *= 0.35;
  if (s.hitT > 0) mult *= 0.4;
  s.sprinting = !!input.sprint && inten > 0.3 && (!s.act || s.act.moveMult >= 0.8) && !reviving;
  let top = (s.sprinting ? def.sprint : def.speed) * mult;
  s.gliding = false;
  s.hovering = false;

  // Gravia: hold jump while falling to glide; with no stick input she hovers in place (limited).
  if (!hero.grounded && def.glide && input.jump && vel.y <= 0.5 && s.airT > 0.08) {
    if (inten < 0.2 && s.hoverLeft > 0) {
      s.hovering = true;
      s.hoverLeft -= dt;
      vel.y = damp(vel.y, 0.15 * Math.sin(c.time * 3), 7, dt);
      top = Math.min(top, 3);
    } else {
      s.gliding = true;
      top *= TUNE.glideSpeed;
    }
  }

  // Horizontal velocity: accelerate toward the target, brake harder than you speed up for weight.
  const tx = dx * top;
  const tz = dz * top;
  const ex = tx - vel.x;
  const ez = tz - vel.z;
  const el = Math.hypot(ex, ez);
  if (el > 1e-5) {
    const speeding = tx * vel.x + tz * vel.z >= vel.x * vel.x + vel.z * vel.z;
    let a = hero.grounded ? (speeding ? TUNE.accel : TUNE.decel) : TUNE.airAccel;
    if (s.gliding || s.hovering) a = TUNE.airAccel * 1.6;
    const k = Math.min(1, (a * dt) / el);
    vel.x += ex * k;
    vel.z += ez * k;
  }

  // Melee lunge: carry the swing into the target during the windup.
  const act = s.act;
  if (act && act.kind === 'melee' && act.t < act.impact + 0.05 && act.lunge) {
    const lf = yawDir(act.faceYaw);
    vel.x = lf.x * act.lunge;
    vel.z = lf.z * act.lunge;
  }

  // Facing: attacks and powers face the aim (or the lock-on target); otherwise turn toward the movement.
  if (act && act.face !== false) {
    const goal = act.faceYaw ?? s.aimYaw;
    hero.yaw = dampAngle(hero.yaw, goal, 30, dt);
  } else if (inten > 0.1 && !reviving) {
    const goal = Math.atan2(-dx, -dz);
    hero.yaw = dampAngle(hero.yaw, goal, s.sprinting ? TUNE.turnRate * 0.75 : TUNE.turnRate, dt);
  }

  // Jump (with coyote time and buffering) and short hops when released early.
  const canJump = !reviving && (!s.act || s.act.kind === 'melee' || s.act.kind === 'pulse');
  if (s.jumpBuf > 0 && (hero.grounded || s.coyote > 0) && canJump) {
    vel.y = def.jump * (hero.form === 'beast' ? 1.05 : 1);
    hero.grounded = false;
    s.coyote = 0;
    s.jumpBuf = 0;
    s.jumped = true;
    s.jumpCut = false;
    s.jumpHeld = false;
    if (s.act && s.act.kind === 'melee') s.act = null;
  }
  // Short hop only when the button was really held and then let go (bots that just tap get full jumps).
  if (s.jumped && input.jump) s.jumpHeld = true;
  if (s.jumped && s.jumpHeld && !input.jump && vel.y > 0 && !s.jumpCut) {
    vel.y *= TUNE.jumpCut;
    s.jumpCut = true;
  }

  if (!hero.grounded) {
    if (!s.hovering) vel.y -= GRAVITY * dt;
    if (s.gliding) vel.y = Math.max(vel.y, -TUNE.glideFall);
    vel.y = Math.max(vel.y, -TUNE.maxFall);
  }
  integrate(hero, dt, c);
  s.speed = Math.hypot(vel.x, vel.z);
}

function moveFly(hero, input, dt, c) {
  const s = hero.state;
  const p = powerOf(hero, 'p2');
  const vel = hero.vel;
  if (s.dive) {
    s.dive.t += dt;
    const sp = TUNE.diveSpeed;
    vel.x = s.dive.dir.x * sp;
    vel.y = s.dive.dir.y * sp;
    vel.z = s.dive.dir.z * sp;
    hero.yaw = dampAngle(hero.yaw, Math.atan2(-s.dive.dir.x, -s.dive.dir.z), 20, dt);
    // Contact with an enemy ends the dive early.
    let contact = false;
    for (const e of c.enemies) {
      if (!alive(e)) continue;
      const ce = centerOf(e);
      if (
        Math.hypot(ce.x - hero.pos.x, ce.y - hero.pos.y - 0.6, ce.z - hero.pos.z) <
        (e.radius || 0.5) + 1.3
      ) {
        contact = true;
        break;
      }
    }
    integrate(hero, dt, c);
    if (contact || hero.grounded || s.dive.t > 1.8) diveImpact(hero, c);
    s.speed = Math.hypot(vel.x, vel.z);
    return;
  }
  let mx = input.mx || 0;
  let my = input.my || 0;
  const ml = Math.hypot(mx, my);
  if (ml > 1) ((mx /= ml), (my /= ml));
  const pitch = clamp(hero.pitch || 0, -1.1, 1.1);
  const fwd = aimDir(s.aimYaw, pitch);
  const f2 = yawDir(s.aimYaw);
  const sp = p.flySpeed * (input.sprint ? 1.35 : 1);
  let tx = (fwd.x * my - f2.z * mx * 0.75) * sp;
  let tz = (fwd.z * my + f2.x * mx * 0.75) * sp;
  let ty = my > 0 ? fwd.y * my * sp : -0.6;
  if (input.jump) ty += 7;
  const g = c.layout.groundAt(hero.pos.x, hero.pos.z);
  if (hero.pos.y > g + TUNE.ceiling) ty = Math.min(ty, 0);
  // Heavy wings: velocity eases toward the target.
  vel.x = damp(vel.x, tx, 3.2, dt);
  vel.y = damp(vel.y, ty, 3.2, dt);
  vel.z = damp(vel.z, tz, 3.2, dt);
  hero.yaw = dampAngle(hero.yaw, s.aimYaw, 7, dt);
  integrate(hero, dt, c);
  if (hero.grounded && vel.y < 0.5) vel.y = 0;
  s.speed = Math.hypot(vel.x, vel.z);
}

/** Move by vel with sub-steps against the layout; handles ground, step-up, snap-down and landing. */
function integrate(hero, dt, c) {
  const s = hero.state;
  const vel = hero.vel;
  const wasGrounded = hero.grounded;
  const vyBefore = vel.y;
  const steps = Math.max(1, Math.ceil((Math.hypot(vel.x, vel.y, vel.z) * dt) / 0.4));
  const h = dt / steps;
  let grounded = false;
  for (let i = 0; i < steps; i++) {
    const prevY = hero.pos.y;
    hero.pos.x += vel.x * h;
    hero.pos.y += vel.y * h;
    hero.pos.z += vel.z * h;
    const res = c.layout.collide(hero.pos, HERO_RADIUS, HERO_HEIGHT, vel) || {};
    const g = res.groundY ?? c.layout.groundAt(hero.pos.x, hero.pos.z);
    grounded = false;
    if (vel.y <= 0.01) {
      if (hero.pos.y <= g + 0.02 && prevY >= g - TUNE.stepUp) {
        hero.pos.y = g;
        grounded = true;
      } else if (res.grounded) {
        grounded = true;
      } else if (wasGrounded && !s.jumped && hero.form !== 'raptor' && hero.pos.y - g <= TUNE.snapDown) {
        hero.pos.y = g;
        grounded = true;
      }
      if (grounded) vel.y = 0;
    } else if (hero.pos.y < g && g - hero.pos.y <= TUNE.stepUp) {
      hero.pos.y = g;
    }
  }
  hero.grounded = grounded;
  if (grounded) {
    s.coyote = TUNE.coyote;
    s.jumped = false;
    s.hoverLeft = TUNE.hoverMax;
    if (!wasGrounded) land(hero, -vyBefore, s.airT, c);
    s.airT = 0;
  } else {
    s.coyote = Math.max(0, s.coyote - dt);
    s.airT += dt;
  }
}

function land(hero, impact, airT, c) {
  const s = hero.state;
  if (s.act && s.act.kind === 'slam') return; // the slam plays its own impact
  if (impact >= TUNE.landHard) {
    s.landT = 0.34;
    s.landHard = true;
    c.emit({
      type: 'fx',
      kind: 'land',
      by: hero.id,
      hero: hero.heroId,
      pos: copy(hero.pos),
      heavy: true,
      power: 'land',
      speed: impact,
    });
  } else if (impact >= TUNE.landSoft || airT > 0.45) {
    s.landT = 0.18;
    s.landHard = false;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Down, revive, respawn

function goDown(hero) {
  const s = hero.state;
  if (hero.form === 'beast') setForm(hero, 'human');
  hero.form = 'human';
  hero.down = true;
  hero.hp = 0;
  hero.downT = 0;
  hero.reviveT = 0;
  hero.deadT = DOWN_TIME;
  hero.stats.downs++;
  s.act = null;
  s.dash = null;
  s.dive = null;
  s.raptorT = 0;
  s.overload = 0;
  s.reviving = null;
  s.queued = false;
}

function stepDown(hero, input, dt, c) {
  const s = hero.state;
  hero.downT += dt;
  hero.deadT = Math.max(0, DOWN_TIME - hero.downT);
  // Allies holding interact next to us (as seen in their snapshots) fill our revive bar.
  let helped = false;
  for (const h of c.heroes) {
    if (!h || h.id === hero.id || h.down) continue;
    if (h.state && h.state.reviving === hero.id && dist2D(h.pos, hero.pos) <= TUNE.reviveRange + 0.5)
      helped = true;
  }
  hero.reviveT = helped ? hero.reviveT + dt : Math.max(0, hero.reviveT - dt * 0.5);
  if (hero.reviveT >= REVIVE_TIME) {
    revive(hero, 0.4, c);
    return;
  }
  if (hero.deadT <= 0) {
    respawn(hero, c);
    return;
  }
  // Crawl slowly; no actions.
  let mx = input.mx || 0;
  let my = input.my || 0;
  const ml = Math.hypot(mx, my);
  if (ml > 1) ((mx /= ml), (my /= ml));
  const f = yawDir(s.aimYaw);
  const dx = f.x * my - f.z * mx;
  const dz = f.z * my + f.x * mx;
  const sp = helped ? 0 : TUNE.crawl;
  hero.vel.x = damp(hero.vel.x, dx * sp, 6, dt);
  hero.vel.z = damp(hero.vel.z, dz * sp, 6, dt);
  if (!hero.grounded) hero.vel.y = Math.max(hero.vel.y - GRAVITY * dt, -TUNE.maxFall);
  if (Math.hypot(dx, dz) > 0.1 && !helped) hero.yaw = dampAngle(hero.yaw, Math.atan2(-dx, -dz), 3, dt);
  integrate(hero, dt, c);
  s.speed = Math.hypot(hero.vel.x, hero.vel.z);
}

function revive(hero, frac, c) {
  hero.down = false;
  hero.hp = Math.max(1, Math.round(hero.maxHp * frac));
  hero.downT = 0;
  hero.reviveT = 0;
  hero.deadT = 0;
  hero.state.hitT = 0;
  hero.state.landT = 0.3;
  hero.state.landHard = false;
  if (c && c.emit)
    c.emit({ type: 'fx', kind: 'revived', by: hero.id, hero: hero.heroId, pos: copy(hero.pos) });
}

function respawn(hero, c) {
  const p = c.respawn || hero.state.spawn;
  hero.pos.x = p.x;
  hero.pos.y = p.y || 0;
  hero.pos.z = p.z;
  hero.vel.x = hero.vel.y = hero.vel.z = 0;
  revive(hero, 0.6, null);
  hero.ult = Math.min(hero.ult, ULT_MAX);
  c.emit({ type: 'fx', kind: 'respawn', by: hero.id, hero: hero.heroId, pos: copy(hero.pos) });
}

function stepRevive(hero, input, dt, c) {
  const s = hero.state;
  if (!input.interact || s.act || !hero.grounded) {
    if (s.reviving) ((s.reviving = null), (hero.reviveT = 0));
    return false;
  }
  let target = null;
  let best = TUNE.reviveRange;
  for (const h of c.heroes) {
    if (!h || h.id === hero.id || !h.down) continue;
    const d = dist2D(h.pos, hero.pos);
    if (d <= best) ((best = d), (target = h));
  }
  if (!target) {
    s.reviving = null;
    return false;
  }
  if (s.reviving !== target.id) hero.reviveT = 0;
  s.reviving = target.id;
  hero.reviveT += dt; // the reviver's own progress, for its HUD
  hero.yaw = dampAngle(hero.yaw, yawTo(hero.pos, target.pos), 10, dt);
  if (hero.reviveT >= REVIVE_TIME) {
    hero.stats.revives++;
    c.emit({ type: 'ally', heroId: target.id, kind: 'revive', amount: 0.4, by: hero.id });
    s.reviving = null;
    hero.reviveT = 0;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------
// Animation state

function pickAnim(hero, dt) {
  const s = hero.state;
  let anim;
  if (hero.down) anim = 'down';
  else if (s.reviving) anim = 'revive';
  else if (s.dash) anim = 'dash';
  else if (s.act && s.act.anim && s.act.kind !== 'pulse' && s.act.kind !== 'dashStart') anim = s.act.anim;
  else if (s.hitT > 0) anim = 'hit';
  else if (s.act && s.act.kind === 'pulse') anim = s.act.anim;
  else if (hero.form === 'raptor') anim = 'fly';
  else if (!hero.grounded && (s.gliding || s.hovering)) anim = 'glide';
  else if (!hero.grounded && s.airT > 0.06) anim = hero.vel.y > 0 ? 'jump' : 'fall';
  else if (s.landT > 0) anim = 'land';
  else if (s.speed > 0.6) anim = s.sprinting && s.speed > HEROES[hero.heroId].speed * 1.05 ? 'sprint' : 'run';
  else anim = 'idle';
  const key = anim + ':' + s.actSeq;
  if (anim !== hero.anim || (key !== s.animKey && isAction(anim))) {
    hero.anim = anim;
    hero.animT = 0;
  } else hero.animT += dt;
  s.animKey = key;
}

const isAction = (a) => a.startsWith('attack') || a === 'p1' || a === 'p2' || a === 'ult' || a === 'fly';

// ---------------------------------------------------------------------------------------------------------
// Damage, heals, buffs (called by the owner of the hero)

export function damageHero(hero, dmg, { knock, from } = {}) {
  const s = hero.state;
  if (hero.down || hero.hp <= 0 || !(dmg > 0)) return 0;
  if (s.dash) return 0; // Arc Dash is untouchable
  const def = HEROES[hero.heroId];
  // Bulwark blocks shots from the front while swinging the shield.
  if (def.id === 'bulwark' && from && s.act && s.act.kind === 'melee') {
    const ang = Math.abs(wrapAngle(yawTo(hero.pos, from) - hero.yaw));
    if (ang < 1.2) {
      s.blockT = 0.25;
      return 0;
    }
  }
  s.safeT = 0;
  let d = dmg * (1 - (def.armor || 0));
  if (hero.buffs.dome > 0) d *= HEROES.bulwark.powers.ult.dmgTaken;
  if (hero.form === 'beast') d *= 0.9;
  hero.hp -= d;
  if (knock) {
    const mass = def.id === 'bulwark' ? 0.45 : hero.form === 'beast' ? 0.6 : 1;
    hero.vel.x += (knock.x || 0) * mass;
    hero.vel.y += (knock.y || 0) * mass;
    hero.vel.z += (knock.z || 0) * mass;
    if ((knock.y || 0) > 0.5) hero.grounded = false;
  }
  const heavyAction = s.act && s.act.kind !== 'melee' && s.act.kind !== 'pulse';
  if (
    !heavyAction &&
    hero.form !== 'raptor' &&
    (d >= hero.maxHp * 0.06 || (knock && Math.hypot(knock.x || 0, knock.z || 0) > 4))
  ) {
    s.hitT = 0.32;
    s.hitFrom = from ? yawTo(hero.pos, from) : hero.yaw;
    if (s.act && s.act.kind === 'melee') s.act = null;
  }
  if (hero.hp <= 0) goDown(hero);
  return d;
}

export function healHero(hero, amount) {
  if (hero.down || !(amount > 0)) return 0;
  const before = hero.hp;
  hero.hp = Math.min(hero.maxHp, hero.hp + amount);
  return hero.hp - before;
}

export function applyBuff(hero, kind, secs) {
  hero.buffs[kind] = Math.max(hero.buffs[kind] || 0, secs);
}

/** Apply an 'ally' event to the hero it targets (on that hero's owner). */
export function applyAlly(hero, ev) {
  if (!ev || ev.heroId !== hero.id) return;
  if (ev.kind === 'heal') healHero(hero, ev.amount || 0);
  else if (ev.kind === 'dome' || ev.kind === 'roar') {
    if (!hero.down) applyBuff(hero, ev.kind, ev.secs || 0);
  } else if (ev.kind === 'revive' && hero.down) revive(hero, ev.amount || 0.4, null);
}

/** The sim reported a takedown by this hero: count it (Morph heals 3% of max health). */
export function creditKill(hero) {
  hero.stats.kills++;
  if (hero.heroId === 'morph' && !hero.down) healHero(hero, hero.maxHp * 0.03);
}

/** Soft lock-on: the enemy that best matches where the hero aims (angle and distance), or null. */
export function findTarget(hero, enemies, range, coneRad) {
  const yaw = hero.state && hero.state.aimYaw !== undefined ? hero.state.aimYaw : hero.yaw;
  const pitch = hero.pitch || 0;
  const eye = { x: hero.pos.x, y: hero.pos.y + 1.5, z: hero.pos.z };
  let best = null;
  let bestScore = Infinity;
  for (const e of enemies || []) {
    if (!alive(e)) continue;
    const ce = centerOf(e);
    const dx = ce.x - eye.x;
    const dy = ce.y - eye.y;
    const dz = ce.z - eye.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > range + (e.radius || 0.5)) continue;
    const yawErr = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yaw));
    // Pitch only matters for targets well above or below (drones overhead).
    const pitchErr = Math.max(0, Math.abs(Math.atan2(dy, Math.hypot(dx, dz)) - pitch) - 0.35);
    const ang = Math.hypot(yawErr, pitchErr);
    const slack = Math.atan2(e.radius || 0.5, Math.max(d, 0.5));
    if (ang > coneRad + slack && d > 1.2) continue;
    const score = d / range + (ang / Math.max(coneRad, 0.05)) * 0.7;
    if (score < bestScore) ((bestScore = score), (best = e));
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------
// Network snapshot: a compact array of everything a remote client needs to draw this hero.

const F_GROUNDED = 1;
const F_DOWN = 2;
const F_GLIDE = 4;
const F_HOVER = 8;
const F_DIVE = 16;
const F_BLOCK = 32;
const F_BOT = 64;
const F_SPRINT = 128;
const F_DOME = 256;

export function heroSnapshot(hero) {
  const s = hero.state;
  const flags =
    (hero.grounded ? F_GROUNDED : 0) |
    (hero.down ? F_DOWN : 0) |
    (s.gliding ? F_GLIDE : 0) |
    (s.hovering ? F_HOVER : 0) |
    (s.dive ? F_DIVE : 0) |
    (s.blockT > 0 ? F_BLOCK : 0) |
    (hero.bot ? F_BOT : 0) |
    (s.sprinting ? F_SPRINT : 0) |
    (s.dome ? F_DOME : 0);
  return [
    q(hero.pos.x),
    q(hero.pos.y),
    q(hero.pos.z),
    q(hero.vel.x, 10),
    q(hero.vel.y, 10),
    q(hero.vel.z, 10),
    q(hero.yaw, 1000),
    q(hero.pitch, 1000),
    Math.round(hero.hp),
    Math.round(hero.maxHp),
    Math.round(hero.ult),
    flags,
    ANIMS.indexOf(hero.anim),
    q(hero.animT),
    FORMS.indexOf(hero.form),
    q(s.overload, 10),
    q(s.raptorT, 10),
    q(hero.buffs.dome, 10),
    q(hero.buffs.roar, 10),
    s.reviving ?? 0,
    q(hero.reviveT),
    q(hero.deadT, 10),
    s.act && s.act.step !== undefined ? s.act.step : -1,
    s.actSeq,
    q(s.aimYaw ?? hero.yaw, 1000),
    hero.stats.kills,
    hero.stats.downs,
    hero.stats.revives,
    Math.round(hero.stats.dmg),
  ];
}

export function applyHeroSnapshot(hero, a) {
  if (!Array.isArray(a) || a.length < 25) return hero;
  const s = hero.state;
  hero.pos.x = a[0];
  hero.pos.y = a[1];
  hero.pos.z = a[2];
  hero.vel.x = a[3];
  hero.vel.y = a[4];
  hero.vel.z = a[5];
  hero.yaw = a[6];
  hero.pitch = a[7];
  hero.hp = a[8];
  hero.maxHp = a[9];
  hero.ult = a[10];
  const f = a[11];
  hero.grounded = !!(f & F_GROUNDED);
  hero.down = !!(f & F_DOWN);
  s.gliding = !!(f & F_GLIDE);
  s.hovering = !!(f & F_HOVER);
  s.dive = f & F_DIVE ? s.dive || { dir: { x: 0, y: -1, z: 0 }, t: 0 } : null;
  s.blockT = f & F_BLOCK ? 0.1 : 0;
  hero.bot = !!(f & F_BOT);
  s.sprinting = !!(f & F_SPRINT);
  s.dome = f & F_DOME ? s.dome || { pos: copy(hero.pos), t: 1, pulse: 1 } : null;
  hero.anim = ANIMS[a[12]] || 'idle';
  hero.animT = a[13];
  hero.form = FORMS[a[14]] || 'human';
  s.overload = a[15];
  s.raptorT = a[16];
  hero.buffs.dome = a[17];
  hero.buffs.roar = a[18];
  s.reviving = a[19] === 0 ? null : a[19];
  hero.reviveT = a[20];
  hero.deadT = a[21];
  s.step = a[22];
  s.actSeq = a[23];
  s.aimYaw = a[24];
  if (a.length >= 29) {
    hero.stats.kills = a[25];
    hero.stats.downs = a[26];
    hero.stats.revives = a[27];
    hero.stats.dmg = a[28];
  }
  s.speed = Math.hypot(hero.vel.x, hero.vel.z);
  return hero;
}
