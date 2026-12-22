// What the heroes look like: armoured suits built from many procedural parts on a joint hierarchy,
// animated procedurally (foot-planted run cycles, anticipation → impact → follow-through on attacks,
// landings, hit reactions, crawling when down), Morph's beast and raptor forms, and every power's
// visual effect (createPowerFx) driven by the heroes' 'fx' events.

import * as THREE from 'three';
import { Glow } from './light.js';
import { HEROES } from './data.js';
import { wear, bodyMaterial, bodyOf } from './bodies.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, t) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const mixOf = (a, b, t) => a + (b - a) * t;
const ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);

// Per-hero body proportions (as they were sculpted: sculpt/cast.js), and what the suit is made of.
const BUILD = {
  volt: { sw: 0.2, hip: 0.095, height: 1, suit: { panel: '#12161d' } },
  bulwark: { sw: 0.25, hip: 0.115, height: 1.04, suit: { panel: '#26292d', bump: 0.8, coat: 0.55 } },
  gravia: { sw: 0.18, hip: 0.1, height: 0.98, suit: { panel: '#17131f', bump: 0.3 } },
  morph: {
    sw: 0.205,
    hip: 0.1,
    height: 1.01,
    suit: { panel: '#10201a', armour: 'scales', tile: 0.27, bump: 1, coat: 0.35 },
  },
};

const JOINTS = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'shL',
  'upL',
  'foL',
  'haL',
  'shR',
  'upR',
  'foR',
  'haR',
  'thL',
  'knL',
  'ftL',
  'thR',
  'knR',
  'ftR',
];

// ------------------------------------------------------------------------------------------- parts
function mesh(geo, mat, parent, pos, rot, scl) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  if (scl) m.scale.set(...scl);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function joint(parent, x, y, z) {
  const j = new THREE.Object3D();
  j.position.set(x, y, z);
  parent.add(j);
  return j;
}

// ------------------------------------------------------------------------------------------- humanoid
function buildHuman(engine, heroId) {
  const B = BUILD[heroId] || BUILD.volt;
  const root = new THREE.Group();
  const body = joint(root, 0, 0, 0);
  const J = {};
  J.hips = joint(body, 0, 0.98 * B.height, 0);
  J.spine = joint(J.hips, 0, 0.1, 0);
  J.chest = joint(J.spine, 0, 0.2, 0);
  J.neck = joint(J.chest, 0, 0.22, 0);
  J.head = joint(J.neck, 0, 0.075, 0);
  for (const [s, k] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    J['sh' + k] = joint(J.chest, s * B.sw, 0.17, 0.005);
    J['up' + k] = joint(J['sh' + k], 0, 0, 0);
    J['fo' + k] = joint(J['up' + k], 0, -0.29, 0);
    J['ha' + k] = joint(J['fo' + k], 0, -0.26, 0);
    J['th' + k] = joint(J.hips, s * B.hip, -0.04, 0);
    J['kn' + k] = joint(J['th' + k], 0, -0.45 * B.height, 0);
    J['ft' + k] = joint(J['kn' + k], 0, -0.44 * B.height, 0);
  }

  const mat = suitOf(engine, heroId);
  wear(root, { ...J }, heroId, mat);
  extras(heroId, engine, J, root);
  return { root, body, J, m: { acc: mat } };
}
const suits = new Map(); // one material for each hero, kept from mission to mission
function suitOf(engine, heroId) {
  const key = `${heroId}|${engine.quality === 'low'}`;
  if (!suits.has(key))
    suits.set(key, bodyMaterial(engine, { glow: HEROES[heroId].suit.accent, ...BUILD[heroId].suit }));
  return suits.get(key);
}

/** What moves on its own: the shield's projector on Bulwark's arm, Gravia's rings. */
function extras(heroId, engine, J, root) {
  const trim = engine.mats.suit(heroId, 'trim');
  const acc = engine.mats.suit(heroId, 'accent');
  if (heroId === 'bulwark') {
    const em = new THREE.Group();
    J.foL.add(em);
    em.position.set(-0.088, -0.13, 0);
    const hex = (r0, r1, w, mat, x) =>
      mesh(new THREE.CylinderGeometry(r1, r0, w, 6), mat, em, [x, 0, 0], [0, 0, Math.PI / 2]);
    hex(0.1, 0.112, 0.014, trim, 0);
    hex(0.112, 0.094, 0.012, trim, -0.013);
    hex(0.062, 0.058, 0.012, acc, -0.018);
    hex(0.046, 0.04, 0.012, trim, -0.022);
    root.userData.emitter = em;
  }
  if (heroId === 'gravia') {
    const rings = new THREE.Group();
    J.chest.add(rings);
    rings.position.set(0, 0.12, 0.3);
    const r1 = mesh(new THREE.TorusGeometry(0.23, 0.0065, 10, 72), acc, rings);
    const r2 = mesh(new THREE.TorusGeometry(0.31, 0.0045, 10, 80), acc, rings);
    const r3 = mesh(new THREE.TorusGeometry(0.16, 0.01, 10, 56), trim, rings);
    const orbs = [0, 1, 2].map(() => mesh(new THREE.SphereGeometry(0.022, 16, 12), acc, rings));
    [r1, r2, r3, ...orbs].forEach((x) => (x.castShadow = false));
    root.userData.rings = { group: rings, r1, r2, r3, orbs };
  }
}

// ------------------------------------------------------------------------------------------- beast & raptor
/** Joints as the sculpted file tells them, each under its own. */
function skeletonOf(id) {
  const root = new THREE.Group();
  const J = {};
  const { names, spec } = bodyOf(id);
  for (const n of names) {
    const { up, p } = spec[n];
    const o = up ? spec[up].p : [0, 0, 0];
    J[n] = joint(up ? J[up] : root, p[0] - o[0], p[1] - o[1], p[2] - o[2]);
  }
  return { root, J };
}
function buildCreature(engine, id) {
  const { root, J } = skeletonOf(id);
  wear(root, J, id, suitOf(engine, 'morph'));
  root.visible = false;
  return { root, J, home: J.body.position.y };
}

// ------------------------------------------------------------------------------------------- model
export function createHeroModel(engine, heroId) {
  const def = HEROES[heroId] || HEROES.volt;
  const root = new THREE.Group();
  root.name = 'hero-' + def.id;
  const human = buildHuman(engine, def.id);
  root.add(human.root);
  let beast = null;
  let raptor = null;
  if (def.id === 'morph') {
    beast = buildCreature(engine, 'beast');
    raptor = buildCreature(engine, 'raptor');
    root.add(beast.root, raptor.root);
  }
  // accent light: a small coloured glow that lights the ground around the hero
  // It lives in the scene, not in the model: hiding the model (camera too close, a form change) would change
  // how many lights the scene has, and every lit material recompiles its shader when that number changes.
  const glow = new Glow(new THREE.Color(def.color), 0, 4);
  engine.scene.add(glow);
  // Volt overload / Bulwark shield flash helpers
  const accColor = new THREE.Color(def.color);
  const accMat = human.m.acc;
  const baseEm = accMat.emissiveIntensity;

  const cur = {};
  const tgt = {};
  for (const k of JOINTS) {
    cur[k] = new THREE.Euler();
    tgt[k] = { x: 0, y: 0, z: 0 };
  }
  const st = {
    phase: 0,
    t: 0,
    hipY: 0,
    bodyX: 0,
    bodyY: 0,
    lastAnim: '',
    form: 'human',
    formT: 1,
    lastSeq: -1,
    swing: 0,
    blink: 0,
    beastPhase: 0,
    flap: 0,
  };
  let arcT = 0;

  function setT(k, x = 0, y = 0, z = 0) {
    tgt[k].x = x;
    tgt[k].y = y;
    tgt[k].z = z;
  }
  function addT(k, x = 0, y = 0, z = 0) {
    tgt[k].x += x;
    tgt[k].y += y;
    tgt[k].z += z;
  }

  function poseHuman(h, dt) {
    const s = h.state || {};
    const speed = s.speed ?? Math.hypot(h.vel?.x || 0, h.vel?.z || 0);
    const anim = h.anim || 'idle';
    const at = h.animT || 0;
    st.t += dt;
    for (const k of JOINTS) setT(k);
    let hipY = 0;
    let bodyX = 0;
    let bodyY = 0;
    let lambda = 14;
    // natural stance
    setT('shL', 0, 0, 0);
    setT('upL', 0.05, 0, -0.14);
    setT('upR', 0.05, 0, 0.14);
    setT('foL', 0.18);
    setT('foR', 0.18);
    setT('thL', 0, 0, -0.04);
    setT('thR', 0, 0, 0.04);

    const runish =
      anim === 'run' ||
      anim === 'sprint' ||
      ((anim === 'idle' || anim.startsWith('attack') || anim === 'p1' || anim === 'p2' || anim === 'ult') &&
        speed > 0.6 &&
        h.grounded !== false);
    if (runish) {
      const sprint = anim === 'sprint' || speed > 9;
      const stride = sprint ? 2.6 : 1.9;
      st.phase = (st.phase + (speed * dt * TAU) / stride) % TAU;
      const k = clamp(speed / 7, 0.25, 1.15);
      const A = (sprint ? 0.95 : 0.72) * k;
      const ph = st.phase;
      for (const [leg, off] of [
        ['L', 0],
        ['R', Math.PI],
      ]) {
        const p = ph + off;
        addT('th' + leg, A * Math.sin(p));
        addT('kn' + leg, -(0.15 + (sprint ? 1.35 : 1.0) * k * Math.max(0, Math.cos(p - 0.35)) ** 1.2));
        addT('ft' + leg, 0.25 * k * Math.max(0, -Math.sin(p)) - 0.1 * Math.max(0, Math.cos(p)));
        // arms swing opposite
        addT('up' + leg, -A * 0.8 * Math.sin(p));
        addT('fo' + leg, (sprint ? 1.25 : 0.9) * k + 0.2 * Math.sin(p));
      }
      hipY = -0.035 * k + 0.05 * k * Math.abs(Math.cos(ph));
      addT('hips', 0, 0.12 * k * Math.sin(ph), 0);
      addT('chest', 0, -0.16 * k * Math.sin(ph), 0);
      addT('spine', -(sprint ? 0.32 : 0.14) * k);
      addT('head', (sprint ? 0.2 : 0.08) * k);
    } else if (anim === 'idle') {
      const b = Math.sin(st.t * 1.7);
      addT('chest', 0.02 * b);
      addT('upL', 0, 0, -0.02 * b);
      addT('upR', 0, 0, 0.02 * b);
      addT('head', 0.02 * Math.sin(st.t * 0.6), 0.1 * Math.sin(st.t * 0.37));
      addT('thL', 0.04, 0.12, -0.05);
      addT('thR', -0.03, -0.1, 0.05);
      addT('knL', -0.08);
      addT('knR', -0.06);
      hipY = -0.012 + 0.006 * b;
    }

    switch (anim) {
      case 'jump': {
        const k = ease(at / 0.25);
        addT('thL', 0.9 * k);
        addT('knL', -1.4 * k);
        addT('thR', 0.15 * k);
        addT('knR', -0.5 * k);
        addT('upL', -0.6 * k, 0, -0.3 * k);
        addT('upR', 0.5 * k, 0, 0.3 * k);
        addT('spine', -0.1 * k);
        break;
      }
      case 'fall':
        addT('thL', 0.35);
        addT('knL', -0.6);
        addT('thR', -0.1);
        addT('knR', -0.3);
        addT('upL', -0.3, 0, -0.75);
        addT('upR', -0.3, 0, 0.75);
        addT('foL', 0.4);
        addT('foR', 0.4);
        break;
      case 'land': {
        const k = 1 - smooth(0, s.landHard ? 0.45 : 0.22, at);
        const d = s.landHard ? 1 : 0.5;
        hipY -= 0.28 * k * d;
        addT('thL', 0.9 * k * d);
        addT('thR', 0.9 * k * d);
        addT('knL', -1.6 * k * d);
        addT('knR', -1.6 * k * d);
        addT('ftL', 0.7 * k * d);
        addT('ftR', 0.7 * k * d);
        addT('spine', -0.4 * k * d);
        addT('upL', 0.4 * k, 0, -0.35 * k);
        addT('upR', 0.4 * k, 0, 0.35 * k);
        lambda = 26;
        break;
      }
      case 'glide':
        bodyX = -1.05;
        hipY += 0.1;
        addT('upL', 0.2, 0, -1.35);
        addT('upR', 0.2, 0, 1.35);
        addT('foL', 0.1);
        addT('foR', 0.1);
        addT('thL', -0.1, 0, -0.08);
        addT('thR', -0.15, 0, 0.08);
        addT('knL', -0.25);
        addT('knR', -0.15);
        addT('head', 0.8);
        break;
      case 'dash':
        bodyX = -0.75;
        addT('upL', -1.0, 0, -0.25);
        addT('upR', -1.0, 0, 0.25);
        addT('foL', 0.2);
        addT('foR', 0.2);
        addT('thL', 0.6);
        addT('knL', -1.2);
        addT('thR', -0.6);
        addT('knR', -0.5);
        addT('head', 0.6);
        lambda = 30;
        break;
      case 'hit': {
        const k = 1 - smooth(0.05, 0.4, at);
        addT('spine', 0.3 * k);
        addT('chest', 0.25 * k, 0.2 * k);
        addT('head', 0.3 * k);
        addT('upL', 0.5 * k, 0, -0.4 * k);
        addT('upR', 0.5 * k, 0, 0.4 * k);
        lambda = 28;
        break;
      }
      case 'down': {
        bodyX = -1.42;
        hipY = -0.72;
        const c = st.t * 3;
        addT('upL', 2.6 + 0.4 * Math.sin(c), 0, -0.3);
        addT('upR', 2.6 + 0.4 * Math.sin(c + Math.PI), 0, 0.3);
        addT('foL', 0.6);
        addT('foR', 0.6);
        addT('thL', 0.3 * Math.sin(c + Math.PI));
        addT('thR', 0.3 * Math.sin(c));
        addT('knL', -0.6);
        addT('knR', -0.6);
        addT('head', 0.9);
        lambda = 6;
        break;
      }
      case 'revive':
        hipY = -0.42;
        addT('thL', 1.5);
        addT('knL', -1.55);
        addT('thR', 0.2);
        addT('knR', -1.9);
        addT('ftR', 0.6);
        addT('spine', -0.35);
        addT('upL', 1.1, 0, -0.1);
        addT('upR', 1.2, 0, 0.1);
        addT('foL', 0.4);
        addT('foR', 0.3);
        break;
    }
    if (anim.startsWith('attack')) lambda = poseAttack(h, anim, at, lambda);
    if (anim === 'p1' || anim === 'p2' || anim === 'ult') lambda = posePower(h, anim, at, lambda);
    // aim: look up/down with the head and chest
    const pitch = h.pitch || 0;
    if (anim !== 'down' && anim !== 'glide') {
      addT('chest', -pitch * 0.25);
      addT('head', -pitch * 0.35);
    }
    st.hipY += (hipY - st.hipY) * (1 - Math.exp(-lambda * dt));
    st.bodyX += (bodyX - st.bodyX) * (1 - Math.exp(-8 * dt));
    st.bodyY += (bodyY - st.bodyY) * (1 - Math.exp(-8 * dt));
    const a = 1 - Math.exp(-lambda * dt);
    for (const k of JOINTS) {
      const c = cur[k];
      const t = tgt[k];
      c.x += (t.x - c.x) * a;
      c.y += (t.y - c.y) * a;
      c.z += (t.z - c.z) * a;
      human.J[k].rotation.set(c.x, c.y, c.z);
    }
    human.J.hips.position.y = 0.98 * (BUILD[def.id] || BUILD.volt).height + st.hipY;
    human.body.rotation.x = st.bodyX;
    human.body.position.y = st.bodyY + (st.bodyX < -0.5 && anim === 'glide' ? 0.6 : 0);
    human.body.position.z = st.bodyX < -1 ? 0.35 : 0;
  }

  function poseAttack(h, anim, at, lambda) {
    const step = anim === 'attack1' ? 0 : anim === 'attack2' ? 1 : 2;
    if (def.id === 'gravia') {
      // casting: arm snaps forward toward the aim, small recoil
      const side = step === 1 ? 'L' : 'R';
      const other = side === 'L' ? 'R' : 'L';
      const k = 1 - smooth(0.08, 0.35, at);
      setT('up' + side, 1.45 + (h.pitch || 0), 0, side === 'R' ? -0.15 : 0.15);
      setT('fo' + side, 0.05 + 0.25 * (1 - k));
      setT('up' + other, 0.4, 0, side === 'R' ? -0.2 : 0.2);
      setT('fo' + other, 1.4);
      addT('chest', 0, side === 'R' ? 0.35 : -0.35);
      addT('spine', 0.08 * k);
      return 30;
    }
    const dur = step === 2 ? 0.48 : 0.32;
    const p = at / dur;
    const wind = smooth(0, 0.3, p) * (1 - smooth(0.3, 0.42, p));
    const hit = smooth(0.3, 0.45, p) * (1 - smooth(0.7, 1.0, p));
    if (def.id === 'bulwark' && step !== 2) {
      // shield bash with the left forearm, or a right hook
      const side = step === 0 ? 'L' : 'R';
      const sg = side === 'R' ? 1 : -1;
      setT('up' + side, -0.3 * wind + 1.35 * hit, 0, sg * (0.5 * wind + 0.1));
      setT('fo' + side, 1.6 * wind + 0.6 * hit + 0.3);
      addT('chest', 0, sg * (-0.5 * wind + 0.55 * hit));
      addT('spine', -0.15 * hit);
      addT('th' + (side === 'L' ? 'L' : 'R'), 0.35 * hit);
      addT('kn' + (side === 'L' ? 'L' : 'R'), -0.35 * hit);
      return 26;
    }
    if (step === 2) {
      // heavy finisher: both arms overhead, then hammer down with a step in
      const up = smooth(0, 0.35, p) * (1 - smooth(0.38, 0.5, p));
      const down = smooth(0.38, 0.52, p) * (1 - smooth(0.8, 1.05, p));
      setT('upL', -2.7 * up + 1.0 * down, 0, -0.25);
      setT('upR', -2.7 * up + 1.0 * down, 0, 0.25);
      setT('foL', 0.5 * up + 0.3);
      setT('foR', 0.5 * up + 0.3);
      addT('spine', 0.2 * up - 0.55 * down);
      addT('thL', 0.7 * down);
      addT('knL', -0.8 * down);
      addT('thR', -0.3 * down);
      st.hipY -= 0.0;
      return 28;
    }
    const side = step === 0 ? 'R' : 'L';
    const other = side === 'R' ? 'L' : 'R';
    const sg = side === 'R' ? 1 : -1;
    // jab/cross: shoulder back, then drive through
    setT('up' + side, -0.35 * wind + 1.5 * hit + 0.2, 0, sg * (0.2 * wind));
    setT('fo' + side, 1.9 * wind + 0.05 * hit + 0.4 * (1 - wind - hit));
    setT('up' + other, 0.55, 0, -sg * 0.25);
    setT('fo' + other, 1.9);
    addT('chest', 0, sg * (-0.5 * wind + 0.5 * hit));
    addT('hips', 0, sg * (-0.15 * wind + 0.2 * hit));
    addT('spine', -0.12 * hit);
    addT('th' + other, 0.35 * hit);
    addT('kn' + other, -0.4 * hit);
    if (def.id === 'morph') {
      // claws rake across instead of straight punches
      addT('up' + side, 0, 0, sg * -0.6 * hit);
      addT('fo' + side, 0, sg * 0.6 * hit, 0);
    }
    return 30;
  }

  function posePower(h, anim, at, lambda) {
    const key = anim;
    const id = def.id;
    const k = ease(at / 0.2);
    if (id === 'volt') {
      if (key === 'p2') {
        setT('upR', 1.5 + (h.pitch || 0), 0, -0.1);
        setT('foR', 0.05);
        setT('upL', -0.4, 0, -0.4);
        setT('foL', 0.6);
        addT('chest', 0, 0.5);
        addT('thL', 0.4);
        addT('knL', -0.5);
      } else if (key === 'ult') {
        setT('upL', -0.3, 0, -1.3 * k);
        setT('upR', -0.3, 0, 1.3 * k);
        addT('head', 0.4 * k);
        addT('chest', 0.15 * k);
        st.bodyY = 0.25 * k;
      }
    } else if (id === 'bulwark') {
      if (key === 'p1') {
        setT('upL', 1.45 * k, 0, 0.1);
        setT('upR', 1.45 * k, 0, -0.1);
        setT('foL', 0.25);
        setT('foR', 0.25);
        addT('thL', 0.5 * k);
        addT('knL', -0.6 * k);
        addT('spine', -0.2 * k);
      } else if (key === 'p2') {
        const up = smooth(0, 0.3, at) * (1 - smooth(0.35, 0.5, at));
        const dn = smooth(0.35, 0.5, at);
        setT('upL', -2.8 * up + 0.9 * dn, 0, -0.3);
        setT('upR', -2.8 * up + 0.9 * dn, 0, 0.3);
        addT('spine', -0.7 * dn);
        addT('thL', 1.1 * dn);
        addT('thR', 1.1 * dn);
        addT('knL', -1.7 * dn);
        addT('knR', -1.7 * dn);
        st.hipY = -0.35 * dn;
        return 24;
      } else if (key === 'ult') {
        setT('upL', -2.4 * k, 0, -0.5);
        setT('upR', -2.4 * k, 0, 0.5);
        setT('foL', 0.3);
        setT('foR', 0.3);
        addT('head', 0.4 * k);
      }
    } else if (id === 'gravia') {
      if (key === 'p1') {
        const r = smooth(0, 0.5, at);
        setT('upL', 0.6 + 1.2 * r, 0, -0.35);
        setT('upR', 0.6 + 1.2 * r, 0, 0.35);
        setT('foL', 0.6 - 0.4 * r);
        setT('foR', 0.6 - 0.4 * r);
        addT('head', 0.25 * r);
      } else if (key === 'p2') {
        const w = smooth(0, 0.2, at) * (1 - smooth(0.2, 0.3, at));
        const t = smooth(0.2, 0.32, at);
        setT('upR', -2.6 * w + 1.4 * t, 0, 0.2);
        setT('foR', 1.0 * w + 0.1);
        setT('upL', 0.8, 0, -0.4);
        addT('chest', 0, -0.4 * w + 0.5 * t);
        addT('thL', 0.4 * t);
      } else if (key === 'ult') {
        setT('upL', 1.4, 0.3, -0.1);
        setT('upR', 1.4, -0.3, 0.1);
        setT('foL', 0.5 * k);
        setT('foR', 0.5 * k);
        st.bodyY = 0.4 * k;
      }
    } else if (id === 'morph') {
      if (key === 'ult') {
        setT('upL', -0.4, 0, -0.9 * k);
        setT('upR', -0.4, 0, 0.9 * k);
        setT('foL', 0.9);
        setT('foR', 0.9);
        addT('chest', -0.25 * k);
        addT('head', 0.45 * k);
        addT('thL', 0.3 * k, 0, -0.25 * k);
        addT('thR', 0.3 * k, 0, 0.25 * k);
        st.hipY = -0.12 * k;
      } else {
        st.hipY = -0.3 * k;
        addT('spine', -0.5 * k);
        addT('thL', 0.9 * k);
        addT('thR', 0.9 * k);
        addT('knL', -1.4 * k);
        addT('knR', -1.4 * k);
      }
    }
    return lambda;
  }

  /** Turns joints of a creature towards a pose {joint: [x, y, z]}; what is not named goes back to rest. */
  function settle(J, T, k) {
    for (const n in J) {
      const t = T[n];
      const r = J[n].rotation;
      r.x += ((t ? t[0] : 0) - r.x) * k;
      r.y += ((t ? t[1] || 0 : 0) - r.y) * k;
      r.z += ((t ? t[2] || 0 : 0) - r.z) * k;
    }
  }
  /** How fast it is turning, smoothed (for leaning into a turn). */
  function turning(yaw, dt) {
    let d = yaw - (st.yaw ?? yaw);
    d -= Math.round(d / TAU) * TAU;
    st.yaw = yaw;
    const w = dt > 0 ? clamp(d / dt, -6, 6) : 0;
    return (st.turn = (st.turn || 0) + (w - (st.turn || 0)) * (1 - Math.exp(-6 * dt)));
  }

  /* About x: positive lifts a limb to the front, or the nose. */
  function poseBeast(h, dt) {
    const { J, home } = beast;
    st.t += dt;
    const speed = h.state?.speed ?? Math.hypot(h.vel?.x || 0, h.vel?.z || 0);
    const anim = h.anim || 'idle';
    const at = h.animT || 0;
    const turn = turning(h.yaw || 0, dt);
    const k = clamp(speed / 5, 0, 1); // standing to trotting
    const run = clamp((speed - 5) / 3, 0, 1); // trotting to galloping
    st.beastPhase = (st.beastPhase + (speed * dt * TAU) / mixOf(1.9, 3.6, run)) % TAU;
    const ph = st.beastPhase;
    const T = {};
    const breath = Math.sin(st.t * 1.9);
    // each foot's own moment: pairs across the body at a trot, hind and then front feet at a gallop
    const late = { bR: [0, 0], bL: [0.5, 0.12], aL: [0.0, 0.5], aR: [0.5, 0.64] };
    for (const [leg, [trot, gallop]] of Object.entries(late)) {
      const p = ph - TAU * mixOf(trot, gallop, run);
      const reach = Math.cos(p) * mixOf(0.36, 0.72, run) * k;
      const lift = Math.max(0, -Math.sin(p)) * k * mixOf(0.75, 1, run);
      const s = leg[1];
      if (leg[0] === 'a') {
        T['aa' + s] = [reach - 0.25 * lift];
        T['ab' + s] = [0.12 * k + 1.05 * lift];
        T['ac' + s] = [-1.15 * lift];
        T['ad' + s] = [-(reach + 0.12 * k - 0.35 * lift) * 0.8];
      } else {
        T['ba' + s] = [reach + 0.45 * lift];
        T['bb' + s] = [-0.9 * lift];
        T['bc' + s] = [0.75 * lift];
        T['bd' + s] = [-(reach + 0.3 * lift) * 0.8];
      }
    }
    const bend = Math.sin(ph + 0.6) * 0.17 * run;
    T.chest = [bend + 0.012 * breath, 0.08 * turn, 0.03 * Math.sin(ph) * k];
    T.hind = [-bend, -0.05 * turn, -0.03 * Math.sin(ph) * k];
    T.body = [0.05 * Math.sin(ph) * run, 0, clamp(turn * 0.045, -0.2, 0.2)];
    T.neck = [0.03 * breath - bend * 0.8 - 0.12 * run, 0.1 * turn + (1 - k) * 0.12 * Math.sin(st.t * 0.6)];
    T.head = [-0.1 + 0.08 * run - bend * 0.4, 0.12 * turn + (1 - k) * 0.14 * Math.sin(st.t * 0.6 + 0.5)];
    T.jaw = [-(0.05 + 0.03 * breath + 0.1 * run)];
    for (let i = 0; i < 5; i++)
      T['t' + i] = [
        0.05 + 0.1 * run + 0.05 * Math.sin(ph - i * 0.7) * k,
        Math.sin(st.t * 1.7 - i * 0.7) * 0.13 - turn * 0.07,
      ];
    let y =
      home +
      0.006 * breath +
      (0.03 * Math.abs(Math.sin(ph)) * k * (1 - run) + 0.07 * Math.sin(ph + 1.2) * run);
    let quick = 16;
    const all = (o) => Object.assign(T, o);
    const crouch = (c) => {
      y -= 0.36 * c;
      for (const s of ['L', 'R'])
        all({
          ['aa' + s]: [-0.55 * c],
          ['ab' + s]: [1.15 * c],
          ['ac' + s]: [-0.75 * c],
          ['ad' + s]: [0.15 * c],
          ['ba' + s]: [0.75 * c],
          ['bb' + s]: [-1.05 * c],
          ['bc' + s]: [0.65 * c],
          ['bd' + s]: [-0.35 * c],
        });
    };
    if (anim.startsWith('attack')) {
      // a paw, the other paw, then both and the teeth
      const n = Number(anim.slice(6)) || 1;
      const up = smooth(0, n === 3 ? 0.18 : 0.1, at);
      const hit = smooth(n === 3 ? 0.18 : 0.1, n === 3 ? 0.28 : 0.19, at);
      const back = 1 - smooth(0.3, 0.5, at);
      quick = 30;
      const paw = (s, w) => {
        T['aa' + s] = [
          w * (1.5 * up - 0.75 * hit) * back,
          0,
          (s === 'L' ? -1 : 1) * w * (0.55 * up - 1.0 * hit) * back,
        ];
        T['ab' + s] = [w * (0.9 * up - 0.75 * hit) * back];
        T['ac' + s] = [w * (0.5 * up - 0.9 * hit) * back];
        T['ad' + s] = [w * 0.4 * up * back];
      };
      if (n !== 2) paw('R', 1);
      if (n !== 1) paw('L', 1);
      const side = n === 1 ? 1 : n === 2 ? -1 : 0;
      T.chest = [(0.3 * up - 0.42 * hit) * back, side * (-0.2 * up + 0.42 * hit) * back, 0];
      T.neck = [(0.12 * up - 0.3 * hit) * back, side * 0.25 * hit * back];
      T.head = [(0.25 * up - 0.12 * hit) * back];
      T.jaw = [-(0.65 * up - (n === 3 ? 0.55 : 0.2) * hit) * back];
      if (n === 3) for (const s of ['L', 'R']) T['ba' + s] = [-0.35 * hit * back];
    } else if (anim === 'ult' || anim === 'p1') {
      // it rears its head and roars
      const a = smooth(0, 0.25, at) * (1 - smooth(0.9, 1.3, at));
      T.chest = [0.24 * a, 0, 0.03 * Math.sin(st.t * 40) * a];
      T.neck = [0.35 * a];
      T.head = [0.15 * a, 0, 0.05 * Math.sin(st.t * 47) * a];
      T.jaw = [-0.85 * a];
      for (const s of ['L', 'R']) all({ ['aa' + s]: [-0.2 * a], ['ab' + s]: [0.1 * a] });
    } else if (anim === 'jump' || anim === 'fall' || (h.vel && Math.abs(h.vel.y) > 2.5)) {
      // stretched out going up, feet reaching for the ground coming down
      const up = clamp((h.vel?.y || 0) / 8, -1, 1);
      const f = up > 0 ? up : 0;
      const d = up < 0 ? -up : 0;
      T.body = [0.3 * f - 0.22 * d];
      T.chest = [0.12 * f];
      for (const s of ['L', 'R'])
        all({
          ['aa' + s]: [0.9 * f + 0.65 * d + 0.25],
          ['ab' + s]: [0.55 * f],
          ['ac' + s]: [-0.7 * f + 0.1 * d],
          ['ad' + s]: [0.25],
          ['ba' + s]: [-0.75 * f + 0.45 * d],
          ['bb' + s]: [0.1 * f - 0.5 * d],
          ['bc' + s]: [-0.25 * f + 0.35 * d],
          ['bd' + s]: [-0.4 * f],
        });
    } else if (anim === 'land') crouch(1 - smooth(0.1, 0.4, at));
    else if (anim === 'hit') {
      const a = Math.sin(clamp(at / 0.35, 0, 1) * Math.PI);
      T.chest = [0.1 * a, 0.22 * a];
      T.neck = [0.2 * a, 0.35 * a, 0.2 * a];
      T.jaw = [-0.5 * a];
    } else if (anim === 'down') {
      crouch(1);
      y = home - 0.72;
      T.body = [0, 0, 1.25];
      T.neck = [-0.3, 0.1, 0.2];
      T.head = [-0.25];
    }
    settle(J, T, 1 - Math.exp(-quick * dt));
    J.body.position.y += (y - J.body.position.y) * (1 - Math.exp(-18 * dt));
  }

  function poseRaptor(h, dt) {
    const { J, home } = raptor;
    st.t += dt;
    const vy = h.vel?.y || 0;
    const speed = Math.hypot(h.vel?.x || 0, h.vel?.z || 0);
    const turn = turning(h.yaw || 0, dt);
    const dive = h.state?.dive ? 1 : 0;
    const climb = clamp(vy / 6, 0, 1);
    // it beats its wings to climb and to hover; with speed it holds them out and sails
    const sail = clamp((speed - 9) / 6, 0, 1) * (1 - climb);
    st.sail = (st.sail || 0) + (sail - (st.sail || 0)) * (1 - Math.exp(-2.5 * dt));
    st.fold = (st.fold || 0) + (dive - (st.fold || 0)) * (1 - Math.exp(-9 * dt));
    st.flap += dt * mixOf(mixOf(7, 3.2, st.sail), 10, climb);
    const f = st.flap;
    const amp = mixOf(mixOf(0.55, 0.12, st.sail), 0.8, climb) * (1 - st.fold);
    const up = Math.max(0, Math.cos(f)); // the wings come up half closed
    const T = {};
    for (const [s, n] of [
      [1, 'R'],
      [-1, 'L'],
    ]) {
      const close = up * 0.28 * (1 - st.sail) * (1 - st.fold);
      T['wa' + n] = [
        -0.12 * Math.cos(f) * amp,
        -s * (close * 0.6 + 0.75 * st.fold),
        s * (0.1 + amp * Math.sin(f) + 0.06 * st.sail - 0.12 * st.fold),
      ];
      T['wb' + n] = [0, s * (close * 1.1 + 1.15 * st.fold), s * (0.6 * amp * Math.sin(f - 0.75) - 0.04)];
      T['wc' + n] = [
        -0.15 * Math.cos(f - 0.4) * amp,
        -s * (close * 1.3 + 1.5 * st.fold),
        s * (0.8 * amp * Math.sin(f - 1.35) + 0.1 * st.sail),
      ];
      // legs tucked back; thrown forward, claws open, at the end of a dive
      T['la' + n] = [mixOf(-0.9, 0.7, st.fold), 0, s * 0.05];
      T['lb' + n] = [mixOf(-0.5, 0.5, st.fold)];
      T['lc' + n] = [mixOf(-0.9, 0.5, st.fold)];
    }
    const pitch = dive ? -1.0 : clamp(vy * 0.045, -0.5, 0.45) + 0.12 * (1 - st.sail);
    T.body = [pitch, 0, clamp(turn * 0.22, -0.7, 0.7)];
    T.neck = [-pitch * 0.45 + 0.05 * Math.sin(f + 1), 0.1 * turn];
    T.head = [-pitch * 0.35, 0.16 * turn];
    T.tail = [-0.1 - pitch * 0.2 + 0.05 * Math.sin(f + 2), 0, clamp(turn * 0.12, -0.4, 0.4)];
    settle(J, T, 1 - Math.exp(-22 * dt));
    J.body.position.y = home - Math.sin(f - 0.3) * 0.13 * amp;
  }

  function setForm(form) {
    if (form === st.form) return;
    st.form = form;
    st.formT = 0;
    human.root.visible = form === 'human';
    if (beast) beast.root.visible = form === 'beast';
    if (raptor) raptor.root.visible = form === 'raptor';
  }

  const model = {
    root,
    heroId: def.id,
    update(h, dt) {
      if (!h) return;
      root.position.set(h.pos.x, h.pos.y, h.pos.z);
      root.rotation.y = h.yaw || 0;
      glow.position.set(h.pos.x, h.pos.y + 1.1, h.pos.z);
      setForm(h.form || 'human');
      st.formT = Math.min(1, st.formT + dt * 4);
      const pop = 0.6 + 0.4 * ease(st.formT);
      const cur = st.form === 'beast' ? beast.root : st.form === 'raptor' ? raptor.root : human.root;
      cur.scale.setScalar(pop);
      if (st.form === 'beast') poseBeast(h, dt);
      else if (st.form === 'raptor') poseRaptor(h, dt);
      else poseHuman(h, dt);
      // accents: pulse when the ultimate is ready, flare during powers
      const s = h.state || {};
      const ready = (h.ult || 0) >= 100;
      const powerOn = h.anim === 'p1' || h.anim === 'p2' || h.anim === 'ult' || (s.overload || 0) > 0;
      const target =
        baseEm * (h.down ? 0.25 : 1) * (ready ? 1.2 + 0.5 * Math.sin(st.t * 6) : 1) * (powerOn ? 1.8 : 1);
      accMat.emissiveIntensity += (target - accMat.emissiveIntensity) * Math.min(1, dt * 10);
      glow.intensity = (powerOn ? 4 : 0.35) * (h.down ? 0.2 : 1);
      // gravia rings orbit
      const rg = human.root.userData.rings;
      if (rg) {
        rg.r1.rotation.y += dt * 1.1;
        rg.r2.rotation.x += dt * 0.7;
        rg.r3.rotation.z += dt * 1.6;
        rg.orbs.forEach((o, i) => {
          const a = st.t * (0.8 + i * 0.3) + i * 2.1;
          o.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.sin(a * 2) * 0.05);
        });
        const lifting = s.lift || h.anim === 'p1' || h.anim === 'ult';
        rg.group.scale.setScalar(lifting ? 1.25 : 1);
      }
      // Volt overload aura: random arcs crawling over the body
      if (def.id === 'volt' && (s.overload || 0) > 0) {
        arcT -= dt;
        if (arcT <= 0) {
          arcT = 0.06;
          const c = { x: h.pos.x, y: h.pos.y + 1 + Math.random() * 0.6, z: h.pos.z };
          const e = {
            x: c.x + (Math.random() - 0.5) * 2.2,
            y: c.y + (Math.random() - 0.5) * 1.6,
            z: c.z + (Math.random() - 0.5) * 2.2,
          };
          engine.fx.beam('lightning', c, e, { life: 0.08, width: 0.03, color: 0x7fd0ff });
        }
      }
      // Bulwark: shield flash when a shot is blocked
      const em = human.root.userData.emitter;
      if (em) em.scale.setScalar(1 + (s.blockT > 0 ? 0.6 : 0));
    },
    /** Hand position in world space (for effects that start at the hand). */
    hand(side = 'R') {
      const v = new THREE.Vector3();
      (human.J['ha' + side] || human.root).getWorldPosition(v);
      return { x: v.x, y: v.y, z: v.z };
    },
    setHighlight() {},
    /** Its small glow on the ground, for a model that comes and goes. */
    lit(on) {
      if (on) engine.scene.add(glow);
      else glow.removeFromParent();
    },
    dispose() {
      // skinned parts share one skeleton per rig; its bone texture lives on the GPU until disposed
      // (a hero model is built for every mission: without this, four textures leaked per mission)
      const skeletons = new Set();
      root.traverse((o) => {
        if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose();
        if (o.isSkinnedMesh && o.skeleton) skeletons.add(o.skeleton);
      });
      for (const sk of skeletons) sk.dispose();
      root.removeFromParent();
      glow.removeFromParent();
    },
  };
  return model;
}

// ------------------------------------------------------------------------------------------- power effects
/** World-space power visuals (walls, domes, singularities, projectiles, lightning...). One per game. */
export function createPowerFx(engine) {
  const { scene, fx } = engine;
  const live = new Set();
  const COL = { volt: 0x6fc8ff, bulwark: 0xffb02e, gravia: 0xb46bff, morph: 0x3dff8f };
  // the singularity's light stays in the scene at zero brightness: adding and removing a light changes the
  // scene's light count, which makes every lit material recompile (a long freeze on phones)
  const ultLight = new Glow(0xffffff, 0, 25);
  scene.add(ultLight);

  // hard-light hex shield (walls and domes)
  const hexMat = (color) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCol: { value: new THREE.Color(color) },
        uT: { value: 0 },
        uA: { value: 1 },
        uHit: { value: 0 },
      },
      vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;
        void main(){ vUv = uv; vP = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uT, uA, uHit; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying vec3 vP;
        vec2 hexd(vec2 p){ p *= vec2(1.0, 1.1547); vec2 a = mod(p, vec2(1.0, 1.732)) - vec2(0.5, 0.866); vec2 b = mod(p - vec2(0.5, 0.866), vec2(1.0, 1.732)) - vec2(0.5, 0.866);
          vec2 g = dot(a,a) < dot(b,b) ? a : b; return g; }
        void main(){
          float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.5);
          vec2 g = hexd(vUv * vec2(28.0, 14.0));
          float edge = smoothstep(0.38, 0.47, length(g) * 1.0);
          float scan = 0.5 + 0.5 * sin(vP.y * 6.0 - uT * 4.0);
          float a = (0.06 + edge * 0.35 + fres * 0.9 + scan * 0.05 + uHit * 0.5) * uA;
          gl_FragColor = vec4(uCol * (1.5 + edge * 2.0), a);
        }`,
    });

  function add(obj, life, update) {
    const h = { obj, life, t: 0, update };
    if (obj) scene.add(obj);
    live.add(h);
    return h;
  }

  function lightningChain(from, points, color = 0x8fd0ff) {
    let a = from;
    for (const p of points) {
      fx.beam('lightning', a, p, { life: 0.22, width: 0.07, color });
      fx.burst('electric', p, { color });
      a = p;
    }
  }

  function projectile(from, to, speed, { color, size = 0.25, onArrive } = {}) {
    const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const dur = d / Math.max(1, speed);
    const pos = { ...from };
    let last = { ...from };
    add(null, dur, (h) => {
      const k = Math.min(1, h.t / dur);
      pos.x = from.x + (to.x - from.x) * k;
      pos.y = from.y + (to.y - from.y) * k;
      pos.z = from.z + (to.z - from.z) * k;
      fx.segment(last, pos, size * 2.2, color, 1.2, 0.12);
      fx.segment(last, pos, size * 0.6, 0xffffff, 5, 0.05, color);
      last = { ...pos };
      if (k >= 1 && onArrive) onArrive(pos);
    });
  }

  const powerFx = {
    play(ev, model) {
      const c = COL[ev.hero] || 0xffffff;
      const p = ev.pos;
      switch (ev.kind) {
        // ---------------- volt
        case 'voltPunch':
          fx.burst('electric', p, { color: c });
          fx.burst('sparks', p, { dir: ev.dir, color: 0x9fdcff, count: 10 });
          if (ev.hit !== false && (ev.step === 2 || ev.heavy))
            fx.ring({ x: p.x, y: p.y - 1.2, z: p.z }, { radius: 3, color: c, life: 0.3 });
          break;
        case 'voltDash':
          fx.beam(
            'lightning',
            ev.pos,
            { x: ev.to.x, y: ev.to.y + 1, z: ev.to.z },
            { life: 0.3, width: 0.1, color: c },
          );
          fx.burst('electric', { x: ev.to.x, y: ev.to.y + 1, z: ev.to.z }, { color: c, count: 20 });
          fx.ring(ev.to, { radius: 4, color: c, life: 0.35 });
          break;
        case 'voltChain':
          if (ev.points && ev.points.length) lightningChain(ev.pos, ev.points, c);
          else if (ev.to) fx.beam('lightning', ev.pos, ev.to, { life: 0.2, width: 0.06, color: c });
          fx.shake(0.15);
          break;
        case 'voltArc':
          if (ev.points)
            for (const pt of ev.points)
              fx.beam('lightning', ev.pos, pt, { life: 0.12, width: 0.05, color: c });
          break;
        case 'voltStorm':
          fx.ring(p, { radius: ev.radius || 9, color: c, life: 0.6, intensity: 4 });
          fx.burst('electric', { x: p.x, y: p.y + 1, z: p.z }, { color: c, count: 40 });
          fx.shake(0.4);
          engine.pulse && engine.pulse('ult');
          break;
        // ---------------- bulwark
        case 'bulwarkBash':
          fx.burst('sparks', p, { dir: ev.dir, color: 0xffc070, count: 14 });
          fx.burst('plasmaHit', p, { color: c, scale: 0.8 });
          break;
        case 'bulwarkWall': {
          const w = ev.width || 9;
          const hh = ev.height || 4;
          const mat = hexMat(c);
          const g = new THREE.PlaneGeometry(w, hh, 1, 1);
          const m = new THREE.Mesh(g, mat);
          m.position.set(p.x, p.y + hh / 2, p.z);
          m.rotation.y = ev.yaw || 0;
          const dur = ev.dur || 8;
          const h = add(m, dur, (hh2) => {
            mat.uniforms.uT.value = hh2.t;
            const k = hh2.t < 0.25 ? hh2.t / 0.25 : hh2.t > dur - 0.5 ? (dur - hh2.t) / 0.5 : 1;
            mat.uniforms.uA.value = k;
            m.scale.y = Math.min(1, hh2.t / 0.2);
          });
          h.barrierId = ev.barrierId;
          fx.burst('sparks', { x: p.x, y: p.y + 0.2, z: p.z }, { color: c, count: 20 });
          break;
        }
        case 'bulwarkSlam':
          fx.ring(p, { radius: ev.radius || 8, color: c, life: 0.5, intensity: 4 });
          fx.ring(p, { radius: (ev.radius || 8) * 0.6, color: 0xffffff, life: 0.3 });
          fx.burst('dust', p, { scale: 1.5, count: 20 });
          fx.burst('debris', { x: p.x, y: p.y + 0.3, z: p.z }, { count: 10 });
          fx.decal(p, null, 'crack', 5);
          fx.light({ x: p.x, y: p.y + 1, z: p.z }, { color: c, intensity: 300, distance: 16, life: 0.4 });
          fx.shake(0.6);
          fx.hitStop(0.06);
          break;
        case 'bulwarkDome':
        case 'aegis': {
          const r = ev.radius || 10;
          const mat = hexMat(c);
          const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24, 0, TAU, 0, Math.PI / 2), mat);
          m.position.set(p.x, p.y, p.z);
          const dur = ev.dur || 8;
          add(m, dur, (h) => {
            mat.uniforms.uT.value = h.t;
            const k = Math.min(1, h.t / 0.35);
            m.scale.setScalar(ease(k));
            mat.uniforms.uA.value = h.t > dur - 0.6 ? (dur - h.t) / 0.6 : 1;
          });
          fx.ring(p, { radius: r, color: c, life: 0.6, intensity: 4 });
          engine.pulse && engine.pulse('ult');
          break;
        }
        // ---------------- gravia
        case 'graviaPulse':
          if (ev.to) projectile(ev.pos, ev.to, ev.speed || 70, { color: c, size: 0.12 });
          fx.burst('muzzle', ev.pos, { color: c });
          break;
        case 'graviaImpact':
          fx.burst('gravity', p, { color: c, count: 16, scale: 0.6 });
          fx.burst('plasmaHit', p, { color: c, scale: 0.7 });
          if ((ev.radius || 0) > 2) {
            fx.ring(p, { radius: ev.radius, color: c, life: 0.4, y: 0 });
            fx.shake(0.3);
          }
          break;
        case 'graviaLift': {
          const r = ev.radius || 6;
          const dur = ev.dur || 3;
          const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: { uT: { value: 0 }, uA: { value: 1 }, uCol: { value: new THREE.Color(c) } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
            fragmentShader: /* glsl */ `uniform float uT, uA; uniform vec3 uCol; varying vec2 vUv;
              void main(){ float bands = 0.5 + 0.5 * sin(vUv.y * 30.0 - uT * 6.0); float a = (1.0 - vUv.y) * (0.15 + 0.35 * bands) * uA; gl_FragColor = vec4(uCol * 2.0, a); }`,
          });
          const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 6, 48, 1, true), mat);
          m.position.set(p.x, p.y + 3, p.z);
          add(m, dur, (h) => {
            mat.uniforms.uT.value = h.t;
            mat.uniforms.uA.value = h.t > dur - 0.4 ? (dur - h.t) / 0.4 : Math.min(1, h.t / 0.2);
            if (Math.random() < 0.5)
              fx.burst(
                'gravity',
                {
                  x: p.x + (Math.random() - 0.5) * r,
                  y: p.y + Math.random() * 4,
                  z: p.z + (Math.random() - 0.5) * r,
                },
                { color: c, count: 3, scale: 0.4 },
              );
          });
          fx.ring(p, { radius: r, color: c, life: 0.5 });
          break;
        }
        case 'graviaHurl':
          if (ev.to)
            projectile(ev.pos, ev.to, ev.speed || 45, {
              color: c,
              size: 0.35,
              onArrive: (q) => fx.burst('gravity', q, { color: c, count: 20 }),
            });
          break;
        case 'graviaHole': {
          const r = ev.radius || 14;
          const dur = ev.dur || 5;
          const group = new THREE.Group();
          group.position.set(p.x, p.y + 2.5, p.z);
          const core = new THREE.Mesh(
            new THREE.SphereGeometry(1.2, 32, 16),
            new THREE.MeshBasicMaterial({ color: 0x000000 }),
          );
          const ringMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: { uT: { value: 0 }, uCol: { value: new THREE.Color(c) } },
            vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
            fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uCol; varying vec2 vUv;
              void main(){ vec2 c = vUv - 0.5; float r = length(c) * 2.0; float a = atan(c.y, c.x);
                float sw = 0.5 + 0.5 * sin(a * 3.0 + r * 14.0 - uT * 9.0);
                float k = smoothstep(1.0, 0.35, r) * smoothstep(0.18, 0.32, r) * (0.4 + 0.8 * sw);
                gl_FragColor = vec4(mix(uCol, vec3(1.0, 0.9, 1.0), smoothstep(0.5, 0.25, r)) * 3.0 * k, k); }`,
          });
          const disk = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), ringMat);
          disk.rotation.x = -Math.PI / 2 + 0.3;
          const halo = new THREE.Mesh(new THREE.SphereGeometry(1.45, 32, 16), hexMat(c));
          group.add(core, disk, halo);
          ultLight.color.set(c);
          ultLight.position.copy(group.position);
          add(group, dur, (h) => {
            ringMat.uniforms.uT.value = h.t;
            const s = h.t < 0.4 ? ease(h.t / 0.4) : h.t > dur - 0.3 ? Math.max(0.01, (dur - h.t) / 0.3) : 1;
            group.scale.setScalar(s);
            ultLight.intensity = h.t >= dur - 0.05 ? 0 : 300 * s;
            disk.rotation.z += 0.05;
            if (Math.random() < 0.8) {
              const a = Math.random() * TAU;
              const rr = r * (0.6 + Math.random() * 0.4);
              const from = {
                x: p.x + Math.cos(a) * rr,
                y: p.y + Math.random() * 4,
                z: p.z + Math.sin(a) * rr,
              };
              fx.spawn('add', {
                x: from.x,
                y: from.y,
                z: from.z,
                vx: (p.x - from.x) * 1.4,
                vy: (p.y + 2.5 - from.y) * 1.4,
                vz: (p.z - from.z) * 1.4,
                life: 0.7,
                s0: 0.06,
                s1: 0.02,
                c: fx.color(c, 6),
                mode: 1,
                stretch: 0.08,
              });
            }
            if (h.t > dur - 0.05 && !h.boom) {
              h.boom = true;
              fx.burst('bigExplosion', { x: p.x, y: p.y + 2, z: p.z }, { scale: 0.6 });
              fx.burst('gravity', { x: p.x, y: p.y + 2, z: p.z }, { color: c, count: 40, scale: 2 });
            }
          });
          fx.shake(0.5);
          engine.pulse && engine.pulse('ult');
          break;
        }
        // ---------------- morph
        case 'morphClaw': {
          const d = ev.dir || { x: 0, z: -1 };
          const rx = -d.z;
          const rz = d.x;
          for (let i = -1; i <= 1; i++) {
            const a = {
              x: p.x + rx * 0.6 + d.x * 0.2 * i,
              y: p.y + 0.5 + i * 0.15,
              z: p.z + rz * 0.6 + d.z * 0.2 * i,
            };
            const b = {
              x: p.x - rx * 0.6 + d.x * 0.2 * i,
              y: p.y - 0.4 + i * 0.15,
              z: p.z - rz * 0.6 + d.z * 0.2 * i,
            };
            fx.segment(a, b, 0.05, c, 5, 0.14);
          }
          fx.burst('sparks', p, { dir: ev.dir, color: 0xbfffd8, count: 8 });
          break;
        }
        case 'morphShift':
        case 'morphRaptor':
        case 'shift':
          fx.burst('gravity', { x: p.x, y: p.y + 1, z: p.z }, { color: c, count: 30, scale: 1.3 });
          fx.burst('smoke', { x: p.x, y: p.y + 0.6, z: p.z }, { count: 6, color: 0x1e2a22 });
          fx.ring(p, { radius: 4, color: c, life: 0.4 });
          fx.light({ x: p.x, y: p.y + 1, z: p.z }, { color: c, intensity: 150, distance: 10, life: 0.3 });
          break;
        case 'morphDiveStart':
          fx.burst('gravity', p, { color: c, count: 12 });
          break;
        case 'morphDive':
          fx.ring(p, { radius: ev.radius || 5, color: c, life: 0.45, intensity: 4 });
          fx.burst('dust', p, { scale: 1.3 });
          fx.burst('debris', p, { count: 8 });
          fx.decal(p, null, 'crack', 4);
          fx.shake(0.55);
          break;
        case 'morphRoar':
          fx.ring(p, { radius: ev.radius || 14, color: c, life: 0.7, intensity: 3 });
          fx.ring(p, { radius: (ev.radius || 14) * 0.6, color: 0xffffff, life: 0.45, intensity: 2 });
          fx.burst('dust', p, { scale: 1.6, count: 24 });
          fx.shake(0.7);
          engine.pulse && engine.pulse('ult');
          break;
        // ---------------- shared
        case 'land':
          if (ev.heavy) {
            fx.burst('dust', p, { scale: 1 });
            fx.ring(p, { radius: 3, color: 0xffffff, life: 0.3, intensity: 0.6 });
            fx.shake(0.25);
          }
          break;
        case 'revived':
        case 'respawn':
        case 'heal':
          fx.burst('heal', p, { color: 0x5dff9a });
          fx.ring(p, { radius: 2.5, color: 0x5dff9a, life: 0.5 });
          break;
        default:
          if (ev.kind && ev.kind.toLowerCase().includes('punch'))
            fx.burst('sparks', p || { x: 0, y: 0, z: 0 });
      }
      void model;
    },
    /** Every power once, down under the street, for the warm-up: nothing is built for the first time in a fight. */
    rehearse(pos) {
      const to = { x: pos.x + 4, y: pos.y, z: pos.z + 4 };
      const dir = { x: 0, y: 0, z: -1 };
      const kinds =
        'voltPunch voltDash voltChain voltStorm bulwarkBash bulwarkWall bulwarkSlam bulwarkDome graviaPulse graviaImpact graviaLift graviaHurl graviaHole morphClaw morphShift morphDive revived';
      for (const kind of kinds.split(' '))
        powerFx.play({ kind, hero: 'gravia', pos, to, dir, points: [to], heavy: true, step: 2, radius: 5 });
      for (const kind of ['bigExplosion', 'shards', 'oil']) fx.burst(kind, pos, {});
      powerFx.update(1 / 60);
    },
    /** A barrier was destroyed early (sim): fade it out. */
    killBarrier(id) {
      for (const h of live) if (h.barrierId === id) h.life = Math.min(h.life, h.t + 0.3);
    },
    update(dt) {
      for (const h of live) {
        h.t += dt;
        if (h.update) h.update(h);
        if (h.t >= h.life) {
          if (h.obj) {
            scene.remove(h.obj);
            h.obj.traverse((o) => {
              // geometry only: disposing the material would delete its compiled shader once no other
              // material uses it, and the next use of the same power would stall while it recompiles
              if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose();
            });
          }
          live.delete(h);
        }
      }
    },
    clear() {
      for (const h of live) h.life = 0;
      powerFx.update(0);
      ultLight.intensity = 0;
    },
  };
  return powerFx;
}
