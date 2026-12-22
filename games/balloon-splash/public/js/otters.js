/* The otters: their fifteen joints, how they stand, run, gallop, swim and throw, what they wear, their faces, and the
   ragdoll. The body itself (sculpted shape, fur, eyes) is in fur.js; here its bones are laid along the joints. */

/* ================= joints ================= */
const PEL = 0,
  CH = 1,
  HD = 2,
  LS = 3,
  LE = 4,
  LH = 5,
  RS = 6,
  RE = 7,
  RH = 8,
  LP = 9,
  LK = 10,
  LF = 11,
  RP = 12,
  RK = 13,
  RF = 14;
/* Lengths as in the sculpted body: upper arm, forearm, thigh, shin, hip height, back, neck, half the shoulders, half
   the hips. RAD: how wide the otter is for walls. H: one step of the ragdoll. */
const UA = 0.16,
  FA = 0.151,
  TH = 0.149,
  SH = 0.159,
  PH = 0.37,
  TL = 0.47,
  NL = 0.3,
  SW = 0.135,
  HW = 0.085,
  RAD = 0.38,
  H = 1 / 90;
const CONS = [
  [PEL, CH, 0],
  [CH, HD, 0],
  [CH, LS, 0],
  [CH, RS, 0],
  [LS, RS, 0],
  [LS, LE, 0],
  [LE, LH, 0],
  [RS, RE, 0],
  [RE, RH, 0],
  [PEL, LP, 0],
  [PEL, RP, 0],
  [LP, RP, 0],
  [LP, LK, 0],
  [LK, LF, 0],
  [RP, RK, 0],
  [RK, RF, 0],
  [LS, PEL, 0],
  [RS, PEL, 0],
  [LP, CH, 0],
  [RP, CH, 0],
  [LS, RP, 0],
  [RS, LP, 0],
  [HD, LS, 0],
  [HD, RS, 0],
  [LP, LF, 1, 0.55],
  [RP, RF, 1, 0.55],
  [LS, LH, 1, 0.4],
  [RS, RH, 1, 0.4],
  [LF, RF, 1, 0.6],
  [HD, PEL, 1, 0.85],
  [LK, RK, 1, 0.6],
];
const PRAD = [0.15, 0.15, 0.16, 0.07, 0.06, 0.05, 0.07, 0.06, 0.05, 0.09, 0.07, 0.05, 0.09, 0.07, 0.05];
const FURS = [0x5f4634, 0x44322a, 0x7c5a3e, 0x988064, 0x68625c, 0x2c2726],
  FURN = ['Chestnut', 'Cocoa', 'Caramel', 'Sandy', 'Smoky', 'Midnight'];
const ACCS = ['Goggles', 'Bucket hat', 'Swim ring'];
const ACCENTS = [0xe2a12a, 0xd4476f, 0x2f86c4, 0x76a83c, 0xe06f2c, 0x8659b8, 0x2fa394, 0xc23a40];
const hexs = (c) => '#' + c.toString(16).padStart(6, '0');
const BOTN = ['Pebble', 'Kelp', 'Bubbles', 'Paddle', 'Whisker', 'Splashy', 'Mossy', 'Drift', 'Ripple'];
const chars = [],
  bots = [],
  charById = new Map();
let player = null;

/* ================= what they wear ================= */
const WEAR = (() => {
  const O = new V3(0, 1.14, 0); // the head's joint: things on the head are drawn from there
  /** A closed band of a given cross-section [out, up] along points with their outward and upward directions. */
  function band(pts, section) {
    const [n, m] = [pts.length, section.length];
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const { p, o, u } = pts[i % n];
      section.forEach(([a, b], k) => {
        pos.push(p.x + o.x * a + u.x * b, p.y + o.y * a + u.y * b, p.z + o.z * a + u.z * b);
        uv.push((i / n) * 12, k / m);
      });
      if (i < n)
        for (let k = 0; k < m; k++) {
          const [a, b, c, d] = [
            i * m + k,
            i * m + ((k + 1) % m),
            (i + 1) * m + k,
            (i + 1) * m + ((k + 1) % m),
          ];
          idx.push(a, c, b, b, c, d);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const rubber = REAL.mat('paint', { color: '#1c1d20', rough: 1.1 });
  const chrome = REAL.mat('steel', { color: '#c9ced4', rough: 0.7 });
  const shapes = {};
  function make() {
    if (shapes.strap) return;
    /* the goggles' strap: round the head, under the ears, measured on the head itself */
    const tilt = 0.5;
    const from = new V3(0, 1.168, 0.004);
    const [u, w] = [new V3(1, 0, 0), new V3(0, Math.sin(tilt), Math.cos(tilt))];
    const up = new V3(0, Math.cos(tilt), -Math.sin(tilt));
    const N = LOWGFX ? 28 : 56;
    let d = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      return FUR.reach(from, new V3().addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a)));
    });
    for (let k = 0; k < 3; k++) d = d.map((v, i) => Math.max(v, (d[(i + 1) % N] + d[(i + N - 1) % N]) / 2));
    const pts = d.map((v, i) => {
      const a = (i / N) * Math.PI * 2;
      const o = new V3().addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a));
      return {
        p: from
          .clone()
          .addScaledVector(o, v + 0.012)
          .sub(O),
        o,
        u: up,
      };
    });
    shapes.strap = band(pts, [
      [0, -0.0105],
      [0.004, -0.0095],
      [0.0045, 0],
      [0.004, 0.0095],
      [0, 0.0105],
      [-0.003, 0],
    ]);
    /* the two cups on the forehead */
    const cup = (s) => {
      const o = new V3(0.43 * s, 0.78, 0.86).normalize();
      const at = from
        .clone()
        .addScaledVector(o, FUR.reach(from, o) + 0.014)
        .sub(O);
      const q = new THREE.Quaternion().setFromUnitVectors(
        new V3(0, 0, 1),
        o
          .clone()
          .add(new V3(0, 0.12, 0))
          .normalize(),
      );
      return new THREE.Matrix4().compose(at, q, new V3(1.16, 0.92, 1));
    };
    shapes.cups = [cup(1), cup(-1)];
    const lathe = (list, seg) =>
      new THREE.LatheGeometry(
        list.map(([a, b]) => new THREE.Vector2(a, b)),
        seg,
      ).rotateX(Math.PI / 2);
    const seg = LOWGFX ? 16 : 34;
    shapes.skirt = lathe(
      [
        [0.036, -0.016],
        [0.041, -0.012],
        [0.0385, -0.002],
        [0.0375, 0.004],
        [0.0405, 0.007],
        [0.041, 0.012],
        [0.0385, 0.0155],
        [0.0345, 0.015],
        [0.0335, 0.011],
      ],
      seg,
    );
    shapes.lens = lathe(
      [
        [0, 0.0155],
        [0.014, 0.015],
        [0.026, 0.0132],
        [0.0342, 0.0105],
      ],
      seg,
    );
    /* bucket hat: soft cotton, a stitched brim that hangs a little */
    const hat = new THREE.LatheGeometry(
      [
        [0.001, 0.117],
        [0.05, 0.119],
        [0.088, 0.113],
        [0.099, 0.1],
        [0.108, 0.07],
        [0.121, 0.026],
        [0.128, 0.002],
        [0.133, -0.004],
        [0.152, -0.018],
        [0.178, -0.041],
        [0.201, -0.066],
        [0.203, -0.071],
        [0.199, -0.07],
        [0.176, -0.046],
        [0.15, -0.023],
        [0.128, -0.009],
      ].map(([a, b]) => new THREE.Vector2(a, b)),
      LOWGFX ? 26 : 60,
    );
    const P = hat.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
      const a = Math.atan2(z, x);
      const rim = clamp((Math.hypot(x, z) - 0.128) / 0.07, 0, 1);
      const sag = Math.sin(a * 3 + 1) * 0.011 * rim + Math.sin(a * 7) * 0.003 * rim;
      const crush = Math.sin(a * 2 + 0.6) * 0.006 * clamp(y / 0.1, 0, 1);
      P.setXYZ(i, x * (1 + crush), y + sag + crush, z * 1.14 * (1 - crush));
    }
    hat.computeVertexNormals();
    shapes.hat = hat;
    const hem = [];
    for (const [a, b] of [
      [0.147, -0.0145],
      [0.161, -0.0265],
      [0.175, -0.0385],
      [0.189, -0.0525],
    ]) {
      const g = new THREE.TorusGeometry(a, 0.0011, 3, LOWGFX ? 20 : 60)
        .rotateX(Math.PI / 2)
        .translate(0, b + 0.002, 0);
      const Q = g.attributes.position;
      for (let i = 0; i < Q.count; i++) {
        const t = Math.atan2(Q.getZ(i), Q.getX(i));
        const rim = clamp((a - 0.128) / 0.07, 0, 1);
        Q.setXYZ(
          i,
          Q.getX(i),
          Q.getY(i) + Math.sin(t * 3 + 1) * 0.011 * rim + Math.sin(t * 7) * 0.003 * rim,
          Q.getZ(i) * 1.14,
        );
      }
      hem.push(g);
    }
    shapes.hem = mergeIdx(hem);
    /* the swim ring: a vinyl tube with its welded seams and a valve */
    const ring = new THREE.TorusGeometry(0.212, 0.064, LOWGFX ? 10 : 20, LOWGFX ? 30 : 64).rotateX(
      Math.PI / 2,
    );
    const R = ring.attributes.position;
    for (let i = 0; i < R.count; i++) {
      const [x, y, z] = [R.getX(i), R.getY(i), R.getZ(i)];
      const a = Math.atan2(z, x);
      const l = Math.hypot(x, z);
      const pinch = 1 - 0.012 * Math.max(0, Math.cos(a * 16)) ** 8;
      const k = (0.212 + (l - 0.212) * pinch) / l;
      R.setXYZ(i, x * k, y * pinch, z * k * 1.06);
    }
    ring.computeVertexNormals();
    shapes.ring = ring;
    shapes.seam = new THREE.TorusGeometry(0.2765, 0.0022, 4, LOWGFX ? 30 : 64)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 1.055);
    shapes.valve = new THREE.CylinderGeometry(0.0075, 0.0095, 0.02, 10).translate(0.06, 0.068, -0.2);
  }
  const vinyl = (color) =>
    REAL.canvas(512, 64, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? '#f3efe6' : color;
        g.fillRect(i * 64, 0, 64, 64);
        g.fillStyle = 'rgba(0,0,0,.16)';
        g.fillRect(i * 64 - 1, 0, 2, 64);
      }
      // creases in the thin vinyl
      const r = REAL.rng(5);
      for (let i = 0; i < 130; i++) {
        g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + r() * 0.06})`;
        g.beginPath();
        const [x, y] = [r() * 512, r() * 64];
        g.moveTo(x, y);
        g.lineTo(x + r() * 14 - 7, y + r() * 18 - 9);
        g.stroke();
      }
    });
  const colours = new Map();
  /** The materials in one of the accent colours. */
  function dye(c) {
    if (colours.has(c)) return colours.get(c);
    const color = hexs(c);
    const deep = REAL.C(color).multiplyScalar(0.16);
    const m = {
      strap: REAL.mat('paint', { color, rough: 1.25 }),
      cloth: REAL.mat('fabric', { color, side: 2, tile: 0.1, local: true }),
      thread: REAL.mat('fabric', { color: '#efe7d6', tile: 0.1, local: true }),
      lens: new THREE.MeshPhysicalMaterial({
        color: deep,
        roughness: 0.04,
        metalness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        envMapIntensity: 1.8,
      }),
      vinyl: new THREE.MeshPhysicalMaterial({
        map: vinyl(color),
        roughness: 0.3,
        clearcoat: 0.8,
        clearcoatRoughness: 0.12,
      }),
    };
    REAL.patch(m.lens);
    REAL.patch(m.vinyl);
    colours.set(c, m);
    return m;
  }
  const put = (parent, g, m) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  /** Dresses an otter: groups for the head and for the waist. */
  function dress(kind, c) {
    make();
    const D = dye(c);
    const head = new THREE.Group();
    const waist = new THREE.Group();
    if (kind === 1) {
      put(head, shapes.hat, D.cloth);
      put(head, shapes.hem, D.thread).castShadow = false;
      head.position.set(0, 0.062, -0.006);
      head.rotation.x = -0.1;
    } else {
      put(head, shapes.strap, D.strap);
      for (const m of shapes.cups) {
        const g = new THREE.Group();
        m.decompose(g.position, g.quaternion, g.scale);
        put(g, shapes.skirt, rubber);
        put(g, shapes.lens, D.lens).castShadow = false;
        head.add(g);
      }
    }
    if (kind === 2) {
      put(waist, shapes.ring, D.vinyl);
      put(waist, shapes.seam, D.vinyl).castShadow = false;
      put(waist, shapes.valve, chrome).castShadow = false;
      waist.position.y = -0.105;
    }
    return { head, waist };
  }
  return { dress };
})();

/* the shield: a big soap bubble */
const bubMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  roughness: 0.02,
  transparent: true,
  opacity: 0.16,
  iridescence: 1,
  iridescenceIOR: 1.33,
  iridescenceThicknessRange: [120, 520],
  clearcoat: 1,
  envMapIntensity: 0.9,
  depthWrite: false,
});
bubMat.onBeforeCompile = (sh) => {
  // thin in the middle, bright at the rim, the colours of the film drifting down it
  sh.uniforms.uT = REAL.U.time;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vB;')
    .replace(
      '#include <begin_vertex>',
      `vB = position;
      float w = sin( position.y * 5.0 + uT * 5.0 ) * 0.012 + sin( position.x * 7.0 - uT * 4.0 + position.z * 4.0 ) * 0.01;
      vec3 transformed = position * ( 1.0 + w );`,
    );
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vB;')
    .replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      float rim = 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
      float glint = max( 0.0, dot( gl_FragColor.rgb, vec3( 0.333 ) ) - 0.93 ) * 4.0;
      float film = vB.y * 5.0 + sin( vB.x * 4.0 + uT * 0.8 ) * 0.9 + sin( vB.z * 5.0 - uT * 0.6 ) * 0.7 - uT * 0.5;
      vec3 hue = 0.5 + 0.5 * cos( film + vec3( 0.0, 2.1, 4.2 ) );
      gl_FragColor.rgb += hue * pow( rim, 2.0 ) * 0.32;
      gl_FragColor.a = clamp( 0.035 + pow( rim, 3.2 ) * 0.62 + glint, 0.0, 0.9 );`,
    );
};
const bubGeo = new THREE.SphereGeometry(1.1, LOWGFX ? 28 : 56, LOWGFX ? 18 : 36);

/* ================= an otter ================= */
class Char {
  constructor(id, kind, name, look) {
    this.id = id;
    this.kind = kind;
    this.isPlayer = kind === 'me';
    this.name = name;
    this.pos = new V3();
    this.vel = new V3();
    this.yaw = 0;
    this.onGround = true;
    // the joints: where they are, were a step ago (ragdoll), should be, and were when it began to get up
    for (const k of 'JPTS') this[k] = Array.from({ length: 15 }, () => new V3());
    this.hOff = new V3();
    this.hVel = new V3();
    this.tOff = new V3();
    this.tVel = new V3();
    this.wish = new V3();
    this.dodgeDir = new V3();
    this.np = new V3();
    this.nyaw = 0;
    this.nJ = null;
    this.kos = 0;
    this.deaths = 0;
    this.score = 0;
    this.walkPhase = Math.random() * 6;
    this.active = false;
    this.acc = 0;
    this.fresh = true;
    this.blink = 2;
    this.idle = Math.random() * 60;
    this.way = new V3(); // which way it is going, softened
    this.gal = 0; // on all fours, 0..1
    this.flt = 0; // stretched out swimming, 0..1
    this.air = 0;
    this.land = 0; // knees bent after a jump
    this.dunk = 0; // wet from a swim
    this.arch = 0; // the back's bend in a gallop
    this.feet = [0, 0]; // how far each foot is tipped onto its toes
    this.open = 1; // eyes, smile, jaw
    this.smile = 0;
    this.gape = 0;
    this.wetNow = 0;
    this.q = {}; // turns of the parts that follow a little late
    for (const k of ['head', 'lh', 'rh', 'lf', 'rf']) this.q[k] = new THREE.Quaternion();
    this.tail = Array.from({ length: 8 }, () => new V3()); // four points of the tail, and where they were
    this.lit = 0;
    this.R = FUR.rig();
    this.root = this.R.root;
    scene.add(this.root);
    this.belt = new THREE.Group();
    this.belt.matrixAutoUpdate = false;
    this.root.add(this.belt);
    this.held = new THREE.Mesh(balloonGeo, bMats.water);
    this.held.castShadow = true;
    this.held.visible = false;
    scene.add(this.held);
    this.bub = new THREE.Mesh(bubGeo, bubMat);
    this.bub.visible = false;
    scene.add(this.bub);
    if (kind !== 'me') {
      const t = document.createElement('div');
      t.className = 'tag';
      t.innerHTML = '<b></b><i><u></u></i>';
      $('tags').appendChild(t);
      this.tag = t;
      this.tagName = t.firstChild;
      this.tagBar = t.querySelector('u');
    }
    this.setName(name);
    this.setLook(look);
    this.reset();
    this.restMode = true;
    this.pose(0);
    this.restMode = false;
    this.cons = CONS.map(([a, b, t, f]) => {
      const l = this.T[a].distanceTo(this.T[b]);
      return [a, b, t, t ? l * f : l];
    });
    this.here = this.root.visible = false; // here: in the world at all (drawn or not is drawChars' business)
    chars.push(this);
    charById.set(id, this);
  }
  setName(n) {
    this.name = n;
    if (this.tagName) {
      this.tagName.textContent = n;
      this.tagName.style.color = this.kind === 'remote' ? hexs(ACCENTS[this.look ? this.look.col : 0]) : '';
    }
  }
  setLook(lk) {
    lk = {
      fur: clamp(lk.fur | 0, 0, FURS.length - 1),
      acc: clamp(lk.acc | 0, 0, ACCS.length - 1),
      col: clamp(lk.col | 0, 0, ACCENTS.length - 1),
    };
    const old = this.look;
    this.look = lk;
    const f = REAL.C(hexs(FURS[lk.fur]));
    this.R.look(f, REAL.C('#cbb89c').lerp(f, 0.12));
    if (!old || old.acc !== lk.acc || old.col !== lk.col) {
      if (this.worn) {
        this.R.head.remove(this.worn.head);
        this.belt.remove(this.worn.waist);
      }
      this.worn = WEAR.dress(lk.acc, ACCENTS[lk.col]);
      this.R.head.add(this.worn.head);
      this.belt.add(this.worn.waist);
    }
    if (this.tagName && this.kind === 'remote') this.tagName.style.color = hexs(ACCENTS[lk.col]);
  }
  reset() {
    this.hp = 100;
    this.armor = 0;
    this.speedMul = 1;
    this.ammo = { water: Infinity, jelly: 0, frost: 0, cluster: 0, mega: 0 };
    this.sel = 'water';
    this.ability = null;
    this.abCd = 0;
    this.slow = 0;
    this.frozen = 0;
    this.shield = 0;
    this.stun = 0;
    this.squint = 0;
    this.charge = 0;
    this.charging = false;
    this.wind = 0;
    this.throwCd = 0.5;
    this.throwAnim = 0;
    this.state = 'alive';
    this.ko = false;
    this.swim = false;
    this.dunk = 0;
    this.gal = this.flt = this.land = 0;
    this.spawnProt = 2;
    this.hOff.set(0, 0, 0);
    this.hVel.set(0, 0, 0);
    this.tOff.set(0, 0, 0);
    this.tVel.set(0, 0, 0);
    this.target = null;
    this.goal = null;
    this.aiT = 0;
    this.stuckT = 0;
    this.dodgeT = 0;
    this.strafe = 1;
    this.range = 12;
    this.lastAttacker = null;
  }
  spawn(p) {
    this.reset();
    this.active = true;
    this.here = this.root.visible = true;
    this.pos.copy(p);
    this.pos.y = groundAt(p.x, p.z, p.y + 0.1);
    this.vel.set(0, 0, 0);
    this.yaw = Math.random() * 6.28;
    this.onGround = true;
    this.pose(0);
    for (let i = 0; i < 15; i++) {
      this.J[i].copy(this.T[i]);
      this.P[i].copy(this.T[i]);
    }
    this.fresh = true;
  }
  hide() {
    this.active = false;
    this.here = this.root.visible = false; // here: in the world at all (drawn or not is drawChars' business)
    this.held.visible = false;
    this.bub.visible = false;
  }
  fwd(o) {
    return o.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  destroy() {
    scene.remove(this.root, this.held, this.bub);
    if (this.tag) this.tag.remove();
    chars.splice(chars.indexOf(this), 1);
    charById.delete(this.id);
  }
}

/* ================= how it moves ================= */
const pf = new V3(),
  pl = new V3(),
  pt = new V3(),
  pu = new V3(),
  pk = new V3(),
  pb = new V3(),
  pw = new V3(),
  ikD = new V3(),
  ikB = new V3();
function ik(out, a, c, l1, l2, bend) {
  ikD.subVectors(c, a);
  let d = ikD.length();
  const mx = l1 + l2 - 0.002;
  if (d > mx) {
    ikD.multiplyScalar(mx / d);
    c.copy(a).add(ikD);
    d = mx;
  }
  if (d < 0.03) {
    ikD.set(0, -0.03, 0);
    d = 0.03;
  }
  ikD.divideScalar(d);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    y = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
  ikB.copy(bend).addScaledVector(ikD, -bend.dot(ikD));
  if (ikB.lengthSq() < 1e-6) ikB.set(0, 0, 1);
  ikB.normalize();
  out.copy(a).addScaledVector(ikD, x).addScaledVector(ikB, y);
}
/** Where a foot is in its step u (0..1): on the ground, going back with it, for the share s of the step, then swung
 *  forward. A: half the way it covers. */
const gait = { x: 0, y: 0, tip: 0 };
function step(u, s, A, lift) {
  u -= Math.floor(u);
  if (u < s) {
    const t = u / s;
    gait.x = A * (1 - 2 * t);
    gait.y = 0;
    gait.tip = Math.max(0, t - 0.6) * 1.6;
  } else {
    const t = (u - s) / (1 - s);
    gait.x = A * (2 * ease(t) - 1);
    gait.y = Math.sin(Math.PI * t ** 0.85) * lift;
    gait.tip = 0.64 * (1 - t) - 0.35 * Math.sin(Math.PI * t);
  }
  return gait;
}
const B4 = Array.from({ length: 15 }, () => new V3()); // the pose on all fours, or stretched out in the water
const TWO_PI = Math.PI * 2;

Char.prototype.pose = function (dt) {
  const T = this.T,
    still = this.restMode,
    f = pf.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)),
    L = pl.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)),
    k = (r) => 1 - Math.exp(-r * dt);
  const hs = Math.hypot(this.vel.x, this.vel.z),
    ground = this.onGround || still,
    go = ground || this.swim ? hs : 0,
    amp = Math.min(go / 5, 1),
    busy = this.charging || this.throwAnim > 0;
  this.idle += dt;
  this.gal += ((ground && !this.swim && hs > 6.6 && !busy && this.stun <= 0 ? 1 : 0) - this.gal) * k(9);
  this.flt += ((this.swim && hs > 0.8 && !busy ? 1 : 0) - this.flt) * k(5);
  this.air += ((ground || this.swim ? 0 : 1) - this.air) * k(12);
  this.land = Math.max(0, this.land - dt * 0.55);
  if (hs > 0.25) this.way.lerp(pw.set(this.vel.x / hs, 0, this.vel.z / hs), dt ? k(13) : 1);
  /* the step: how long a foot stays down, how far it goes, and so how fast the legs must turn to keep up */
  const down = lerp(0.62, 0.34, amp),
    A = lerp(0.06, 0.2, amp),
    pace = this.swim ? 1.1 + hs * 0.25 : lerp((go * down) / (2 * A), go / 2.75, this.gal);
  if (go > 0.15) this.walkPhase = (this.walkPhase + dt * pace * TWO_PI) % (TWO_PI * 64);
  const u = this.walkPhase / TWO_PI;
  const calm = 1 - amp;
  const breathe = Math.sin(this.idle * 2.1) * 0.006 * (0.4 + 0.6 * calm);

  /* ---------------- upright ---------------- */
  const bob = still ? 0 : -Math.cos(4 * Math.PI * (u - down / 2)) * 0.024 * amp,
    sway = still ? 0 : Math.sin(TWO_PI * (u - down / 2) + Math.PI / 2) * 0.022 * amp,
    shift = still ? 0 : Math.sin(this.idle * 0.55) * 0.012 * calm;
  T[PEL].copy(this.pos)
    .addScaledVector(UP, PH + bob - amp * 0.03 - this.land - (this.lag || 0))
    .addScaledVector(L, sway + shift);
  const fs = this.vel.x * f.x + this.vel.z * f.z,
    ss = this.vel.x * L.x + this.vel.z * L.z;
  pt.copy(UP)
    .multiplyScalar(TL)
    .addScaledVector(f, clamp(fs * 0.024, -0.07, 0.15) + this.land * 0.9 + (still ? 0 : 0.012))
    .addScaledVector(L, clamp(ss * 0.014, -0.07, 0.07) - sway * 0.8 - shift * 0.5)
    .add(this.tOff);
  if (this.charging) pt.addScaledVector(f, -0.07);
  if (this.throwAnim > 0) pt.addScaledVector(f, (0.17 * this.throwAnim) / 0.3);
  if (this.air > 0.01 && !busy) pt.addScaledVector(f, 0.1 * this.air);
  pt.setLength(TL + breathe);
  T[CH].copy(T[PEL]).add(pt);
  const tu = pu.copy(pt).normalize();
  pk.copy(tu)
    .multiplyScalar(NL)
    .addScaledVector(f, still ? 0 : 0.02 + 0.03 * amp)
    .addScaledVector(L, Math.sin(this.idle * 0.7) * 0.012 * calm)
    .add(this.hOff)
    .setLength(NL);
  T[HD].copy(T[CH]).add(pk);
  // the shoulders turn against the hips; a throw winds them up and lets go
  let twist = still ? 0 : Math.sin(TWO_PI * (u - down / 2)) * 0.2 * amp;
  if (this.charging) twist = -0.5;
  else if (this.throwAnim > 0) twist = lerp(0.55, 0.1, 1 - this.throwAnim / 0.3);
  this.twist = (this.twist || 0) + (twist - (this.twist || 0)) * (still || !dt ? 1 : k(22));
  const [cs, sn] = [Math.cos(this.twist), Math.sin(this.twist)];
  pw.copy(L).multiplyScalar(cs).addScaledVector(f, -sn);
  T[LS].copy(T[CH]).addScaledVector(pw, SW).addScaledVector(tu, -0.02);
  T[RS].copy(T[CH]).addScaledVector(pw, -SW).addScaledVector(tu, -0.02);
  const hip = this.twist * -0.35;
  pw.copy(L).addScaledVector(f, -hip).normalize();
  T[LP].copy(T[PEL]).addScaledVector(pw, HW).addScaledVector(UP, -0.04);
  T[RP].copy(T[PEL]).addScaledVector(pw, -HW).addScaledVector(UP, -0.04);
  for (let i = 0; i < 2; i++) {
    const [hp, kn, ft, sd] = i ? [RP, RK, RF, -1] : [LP, LK, LF, 1];
    const foot = T[ft];
    if (this.swim) {
      // treading water
      const a = this.idle * 7 + i * Math.PI;
      foot
        .copy(T[hp])
        .addScaledVector(UP, -0.24 + Math.cos(a) * 0.03)
        .addScaledVector(L, sd * (0.05 + Math.sin(a) * 0.03))
        .addScaledVector(f, Math.sin(a) * 0.11);
      this.feet[i] = 0.7;
    } else {
      const s = step(u + i * 0.5, down, A, 0.03 + 0.1 * amp);
      foot
        .copy(this.pos)
        .addScaledVector(L, sd * (0.112 - 0.03 * amp) + sway * 0.5)
        .addScaledVector(this.way, still ? 0 : gait.x * (amp > 0.02 ? 1 : 0))
        .addScaledVector(f, still ? 0 : 0.015);
      const g = still ? this.pos.y : groundAt(foot.x, foot.z, this.pos.y + 0.4);
      // (a step up or down is met with the leg, a cliff is not)
      foot.y = (Math.abs(g - this.pos.y) < 0.36 ? g : this.pos.y) + 0.055 + s.y * amp;
      this.feet[i] = still ? 0 : s.tip * amp;
      if (s.tip > 0) foot.y += s.tip * 0.07 * amp;
      if (this.air > 0.01) {
        // off the ground: one knee up, the other leg trailing
        pw.copy(T[hp])
          .addScaledVector(UP, i ? -0.25 : -0.2)
          .addScaledVector(f, i ? -0.11 : 0.12)
          .addScaledVector(L, sd * 0.02);
        foot.lerp(pw, this.air);
        this.feet[i] = lerp(this.feet[i], i ? 0.95 : 0.35, this.air);
      }
    }
    ik(T[kn], T[hp], foot, TH, SH, pb.copy(f).addScaledVector(L, sd * 0.28));
  }
  const wv = time - (this.waveT || -9);
  const paws = still ? 0 : calm * (0.5 + 0.5 * Math.sin(this.idle * 0.37 + this.idle * 0.11));
  for (let i = 0; i < 2; i++) {
    const [sh, el, h, sd] = i ? [RS, RE, RH, -1] : [LS, LE, LH, 1];
    const hand = T[h].copy(T[sh]);
    pb.copy(f)
      .multiplyScalar(-0.75)
      .addScaledVector(L, sd * 0.55)
      .addScaledVector(UP, -0.4);
    if (still)
      hand
        .addScaledVector(L, sd * 0.149)
        .addScaledVector(UP, -0.267)
        .addScaledVector(f, 0.018);
    else if (i && this.charging)
      hand
        .addScaledVector(UP, 0.19 + 0.02 * this.charge)
        .addScaledVector(f, -0.13 - 0.05 * this.charge)
        .addScaledVector(L, -0.13);
    else if (i && this.throwAnim > 0) {
      // over the top and through
      const t = 1 - this.throwAnim / 0.3;
      hand
        .addScaledVector(UP, lerp(0.27, -0.16, ease(t)))
        .addScaledVector(f, lerp(0.08, 0.26, Math.min(1, t * 2)))
        .addScaledVector(L, lerp(-0.06, 0.08, t));
      pb.copy(L).multiplyScalar(-1).addScaledVector(UP, -0.5);
    } else if (!i && wv < 1.6 && !busy) {
      hand
        .addScaledVector(UP, 0.25)
        .addScaledVector(L, 0.1 + Math.sin(wv * 13) * 0.06)
        .addScaledVector(f, 0.06);
      pb.copy(L).addScaledVector(UP, -0.6);
    } else if (!i && busy)
      // the other arm points at the target, then pulls in
      hand
        .addScaledVector(f, this.charging ? 0.26 : 0.1)
        .addScaledVector(UP, this.charging ? 0.03 : -0.17)
        .addScaledVector(L, 0.02);
    else if (this.stun > 0)
      hand
        .addScaledVector(UP, 0.16 + Math.sin(this.idle * 21 + i * 2) * 0.05)
        .addScaledVector(L, sd * 0.2)
        .addScaledVector(f, 0.05);
    else if (this.swim) {
      const a = this.idle * 5 + i * 1.4;
      hand
        .addScaledVector(L, sd * (0.17 + Math.sin(a) * 0.06))
        .addScaledVector(UP, -0.12)
        .addScaledVector(f, 0.12 + Math.cos(a) * 0.07);
    } else {
      // paws held before the chest, as an otter stands; a swim ring keeps them higher
      const swing = Math.sin(TWO_PI * (u + 0.5 + i * 0.5)) * 0.1 * amp;
      const rub = Math.sin(this.idle * 9 + i * Math.PI) * 0.016 * (paws > 0.86 ? 1 : 0);
      hand
        .addScaledVector(f, 0.165 + swing + rub * 0.7 + 0.02 * amp)
        .addScaledVector(UP, -0.165 + swing * 0.5 + 0.05 * amp + rub + (this.look?.acc === 2 ? 0.05 : 0))
        .addScaledVector(L, -sd * lerp(0.062, 0.03, amp));
      if (this.air > 0.01)
        hand
          .addScaledVector(UP, 0.17 * this.air)
          .addScaledVector(L, sd * 0.2 * this.air)
          .addScaledVector(f, -0.05 * this.air);
    }
    ik(T[el], T[sh], hand, UA, FA, pb);
  }
  this.arch = 0;
  if (this.gal > 0.004) this.allFours(u, f, L);
  if (this.flt > 0.004) this.paddle(u, f, L);
};
/** The bounding gallop of an otter in a hurry: forepaws land, the back arches, the hind feet come down where the
 *  forepaws were and push it out long again. */
Char.prototype.allFours = function (u, f, L) {
  const T = this.T,
    Q = B4,
    a = TWO_PI * u,
    y = this.pos.y;
  // u = 0: the hind feet come down; 0.5: the forepaws
  const fold = Math.cos(a - 0.35); // 1: gathered, -1: stretched
  this.arch = Math.max(-0.25, fold) * 0.16 * this.gal;
  const [hy, sy] = [0.262 + Math.sin(a + 0.9) * 0.045, 0.27 + Math.sin(a - 2.2) * 0.05];
  Q[PEL].copy(this.pos)
    .addScaledVector(f, -0.25 + fold * 0.035)
    .setY(y + hy + Math.max(0, fold) * 0.02 - (this.lag || 0));
  Q[CH].copy(this.pos)
    .addScaledVector(f, 0.2 - fold * 0.02)
    .setY(y + sy - (this.lag || 0))
    .addScaledVector(this.tOff, 0.6);
  pt.subVectors(Q[CH], Q[PEL]).normalize(); // along the back
  Q[HD].copy(Q[CH])
    .addScaledVector(f, 0.215)
    .addScaledVector(UP, 0.185 - Math.sin(a - 2.2) * 0.025)
    .addScaledVector(this.hOff, 0.6);
  pw.crossVectors(L, pt); // toward the belly
  for (const [j, sd] of [
    [LS, 1],
    [RS, -1],
  ])
    Q[j]
      .copy(Q[CH])
      .addScaledVector(L, sd * SW * 0.86)
      .addScaledVector(pt, -0.02)
      .addScaledVector(pw, 0.03);
  for (const [j, sd] of [
    [LP, 1],
    [RP, -1],
  ])
    Q[j]
      .copy(Q[PEL])
      .addScaledVector(L, sd * HW)
      .addScaledVector(pt, -0.04);
  const g = this.gal;
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1;
    const [hp, kn, ft] = i ? [RP, RK, RF] : [LP, LK, LF];
    let s = step(u - i * 0.05, 0.27, 0.2, 0.11);
    Q[ft]
      .copy(Q[hp])
      .addScaledVector(f, s.x + 0.03)
      .addScaledVector(L, sd * 0.03);
    Q[ft].y = groundAt(Q[ft].x, Q[ft].z, y + 0.3) + 0.055 + s.y + Math.max(0, s.tip) * 0.05;
    if (Math.abs(Q[ft].y - y) > 0.5) Q[ft].y = y + 0.055 + s.y;
    this.feet[i] = lerp(this.feet[i], s.tip * 1.5, g);
    ik(Q[kn], Q[hp], Q[ft], TH, SH, pb.copy(f).addScaledVector(L, sd * 0.3));
    const [sh, el, h] = i ? [RS, RE, RH] : [LS, LE, LH];
    s = step(u + 0.47 - i * 0.07, 0.27, 0.19, 0.1);
    Q[h]
      .copy(Q[sh])
      .addScaledVector(f, s.x + 0.02)
      .addScaledVector(L, sd * 0.01);
    Q[h].y = groundAt(Q[h].x, Q[h].z, y + 0.3) + 0.05 + s.y;
    if (Math.abs(Q[h].y - y) > 0.5) Q[h].y = y + 0.05 + s.y;
    ik(
      Q[el],
      Q[sh],
      Q[h],
      UA,
      FA,
      pb
        .copy(f)
        .multiplyScalar(-1)
        .addScaledVector(L, sd * 0.35),
    );
  }
  for (let i = 0; i < 15; i++) T[i].lerp(Q[i], g);
};
/** Swimming: stretched out just under the surface with the head up, hind feet kicking, forepaws paddling. */
Char.prototype.paddle = function (u, f, L) {
  const T = this.T,
    Q = B4,
    a = TWO_PI * u,
    s = this.flt,
    top = Math.max(WATER_Y, this.pos.y + 0.5);
  const roll = Math.sin(a) * 0.05;
  Q[PEL].copy(this.pos)
    .addScaledVector(f, -0.24)
    .setY(top - 0.13 + Math.sin(a + 1) * 0.025);
  Q[CH].copy(this.pos)
    .addScaledVector(f, 0.22)
    .setY(top - 0.075 + Math.sin(a) * 0.018)
    .addScaledVector(this.tOff, 0.6);
  pt.subVectors(Q[CH], Q[PEL]).normalize();
  Q[HD].copy(Q[CH]).addScaledVector(f, 0.225).addScaledVector(UP, 0.165).addScaledVector(this.hOff, 0.6);
  for (let i = 0; i < 2; i++) {
    const sd = i ? -1 : 1;
    const [sh, el, h, hp, kn, ft] = i ? [RS, RE, RH, RP, RK, RF] : [LS, LE, LH, LP, LK, LF];
    const b = a + i * Math.PI;
    Q[sh]
      .copy(Q[CH])
      .addScaledVector(L, sd * SW * 0.9)
      .addScaledVector(UP, sd * roll - 0.03);
    Q[hp]
      .copy(Q[PEL])
      .addScaledVector(L, sd * HW)
      .addScaledVector(pt, -0.04);
    Q[ft]
      .copy(Q[hp])
      .addScaledVector(f, -0.22 + Math.cos(b) * 0.06)
      .addScaledVector(UP, -0.05 + Math.sin(b) * 0.1)
      .addScaledVector(L, sd * 0.05);
    ik(Q[kn], Q[hp], Q[ft], TH, SH, pb.set(0, -1, 0).addScaledVector(L, sd * 0.5));
    Q[h]
      .copy(Q[sh])
      .addScaledVector(f, 0.12 + Math.cos(b) * 0.13)
      .addScaledVector(UP, -0.15 + Math.max(0, Math.sin(b)) * 0.08)
      .addScaledVector(L, sd * 0.02);
    ik(
      Q[el],
      Q[sh],
      Q[h],
      UA,
      FA,
      pb.copy(f).multiplyScalar(-0.5).addScaledVector(L, sd).addScaledVector(UP, -0.4),
    );
    this.feet[i] = lerp(this.feet[i], 1.35, s);
  }
  for (let i = 0; i < 15; i++) T[i].lerp(Q[i], s);
};

/* ================= laying the body along the joints ================= */
const bU = new V3(),
  bL = new V3(),
  bF = new V3(),
  hU = new V3(),
  hL = new V3(),
  hF = new V3(),
  vA = new V3(),
  vB = new V3(),
  vC = new V3(),
  vD = new V3(),
  ONE = new V3(1, 1, 1),
  mA = new THREE.Matrix4(),
  mB = new THREE.Matrix4(),
  qHip = new THREE.Quaternion(),
  qBel = new THREE.Quaternion(),
  qChest = new THREE.Quaternion(),
  qNeck = new THREE.Quaternion(),
  qA = new THREE.Quaternion(),
  qB = new THREE.Quaternion(),
  qC = new THREE.Quaternion(),
  qS = new THREE.Quaternion();
/** What the bones look like at rest: directions from each to the next, and the paws' own axes. */
const REST = {};
function restPose() {
  if (REST.armR) return;
  const S = FUR.rest();
  const at = (n) => new V3(...S[n].p);
  for (const s of 'RL') {
    REST['arm' + s] = at('elbow' + s)
      .sub(at('arm' + s))
      .normalize();
    REST['elbow' + s] = at('hand' + s)
      .sub(at('elbow' + s))
      .normalize();
    REST['leg' + s] = at('knee' + s)
      .sub(at('leg' + s))
      .normalize();
    REST['knee' + s] = at('foot' + s)
      .sub(at('knee' + s))
      .normalize();
    // the paw: along the fingers, and out of the palm (it faces the body)
    const y = REST['elbow' + s];
    const z = new V3(0, 0, 1).addScaledVector(y, -y.z).normalize();
    const x = new V3().crossVectors(y, z);
    if (x.x * (s === 'R' ? 1 : -1) > 0) (x.negate(), z.negate());
    REST['paw' + s] = new THREE.Quaternion().setFromRotationMatrix(mA.makeBasis(x, y, z)).invert();
  }
  REST.tail = [0, 1, 2, 3].map((i) => {
    const a = at('tail' + i);
    const b = i < 3 ? at('tail' + (i + 1)) : new V3(0, 0.06, -0.76);
    return { len: a.distanceTo(b), dir: b.sub(a).normalize() };
  });
  REST.root = at('tail0').sub(at('hips'));
  REST.jaw = at('jaw').sub(at('head'));
}
const basis = (q, x, y, z) => q.setFromRotationMatrix(mA.makeBasis(x, y, z));
/** Turns `from` (a turn) further so that the rest direction d ends up along a→b. */
function aim(out, from, d, a, b) {
  vA.copy(d).applyQuaternion(from);
  vB.subVectors(b, a);
  if (vB.lengthSq() < 1e-8) return out.copy(from);
  return out.copy(qS.setFromUnitVectors(vA, vB.normalize())).multiply(from);
}
const lay = (bone, p, q) => bone.matrixWorld.compose(p, q, ONE);

function drawChar(c, time) {
  restPose();
  const J = c.J,
    by = c.R.by,
    rag = c.state === 'ragdoll',
    dt = Math.min(0.1, Math.max(0, time - (c.drawn ?? time))),
    k = (r) => (c.fresh ? 1 : 1 - Math.exp(-r * dt));
  c.drawn = time;
  /* the trunk */
  bU.subVectors(J[CH], J[PEL]).normalize();
  bL.subVectors(J[LS], J[RS]);
  bL.addScaledVector(bU, -bL.dot(bU)).normalize();
  bF.crossVectors(bL, bU);
  const bend = c.arch * 2.2;
  vC.copy(bU).addScaledVector(bF, bend).normalize();
  basis(qChest, bL, vC, vD.crossVectors(bL, vC));
  lay(by.chest, vB.copy(J[CH]).addScaledVector(vC, -0.04), qChest);
  hL.subVectors(J[LP], J[RP]);
  vC.copy(bU).addScaledVector(bF, -bend);
  hL.addScaledVector(vC, -hL.dot(vC) / vC.lengthSq()).normalize();
  vC.normalize();
  basis(qHip, hL, vC, vD.crossVectors(hL, vC));
  lay(by.hips, J[PEL], qHip);
  qBel.copy(qHip).slerp(qChest, 0.48);
  vB.lerpVectors(J[PEL], J[CH], 0.447).addScaledVector(bF, -Math.max(0, c.arch) * 0.5);
  lay(by.belly, vB, qBel);
  c.belt.matrix.copy(by.belly.matrixWorld);
  /* neck and head */
  hU.subVectors(J[HD], J[CH]).normalize();
  aim(qNeck, qChest, UP, J[CH], J[HD]);
  if (rag) {
    hL.copy(bL).addScaledVector(hU, -bL.dot(hU)).normalize();
    hF.crossVectors(hL, hU);
    basis(qA, hL, hU, hF);
  } else {
    // it looks where it aims, and tips with the neck; idle, it looks about
    const calm = c.vel.lengthSq() < 0.5 && !c.charging && c.state === 'alive' ? 1 : 0;
    const look =
      Math.sin(c.idle * 0.43) *
      Math.sin(c.idle * 0.19 + 1) *
      0.6 *
      calm *
      (c.isPlayer && state !== 'menu' ? 0.35 : 1);
    const y = c.yaw + look;
    const p = clamp(c.gaze || 0, -0.7, 0.7) * 0.75 + Math.sin(c.idle * 0.31) * 0.06 * calm;
    hF.set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
    vC.copy(UP)
      .addScaledVector(c.hOff, 3)
      .addScaledVector(bL, bL.y * -0.3 + Math.sin(c.idle * 0.61) * 0.05 * calm);
    hL.crossVectors(vC, hF).normalize();
    basis(qA, hL, vC.crossVectors(hF, hL), hF);
  }
  c.q.head.slerp(qA, k(rag ? 14 : 24));
  qNeck.slerp(c.q.head, 0.4);
  lay(by.neck, vB.lerpVectors(J[CH], J[HD], 0.367), qNeck);
  const jt = time - (c.jigT || -9),
    jig = jt < 0.7 ? 0.35 * Math.exp(-jt * 6) * Math.sin(jt * 38) : 0; // it shakes the water off
  qB.setFromAxisAngle(vA.set(0, 0, 1), jig);
  qB.premultiply(c.q.head);
  lay(by.head, J[HD], qB);
  c.R.head.matrix.copy(by.head.matrixWorld);
  c.R.head.matrixWorldNeedsUpdate = c.belt.matrixWorldNeedsUpdate = true;
  /* arms and legs */
  for (let i = 0; i < 2; i++) {
    const s = i ? 'L' : 'R'; // (the sculpted half at +x is called R)
    const [sh, el, h, hp, kn, ft] = i ? [RS, RE, RH, RP, RK, RF] : [LS, LE, LH, LP, LK, LF];
    aim(qA, qChest, REST['arm' + s], J[sh], J[el]);
    lay(by['arm' + s], J[sh], qA);
    aim(qB, qA, REST['elbow' + s], J[el], J[h]);
    lay(by['elbow' + s], J[el], qB);
    // the paw: loose at the wrist, or flat on the ground, or under a balloon
    vC.subVectors(J[h], J[el]).normalize();
    const flat = rag ? 0 : c.gal;
    vC.addScaledVector(UP, rag ? 0 : -0.55 * (1 - flat) * (c.charging && i ? -1.6 : 1));
    qC.copy(qB);
    vD.copy(REST['elbow' + s]).applyQuaternion(qB);
    qC.premultiply(qS.setFromUnitVectors(vD, vC.normalize()));
    if (flat > 0.02) {
      vD.set(Math.sin(c.yaw), -0.12, Math.cos(c.yaw)).normalize();
      vB.set(0, -1, 0).addScaledVector(vD, vD.y).normalize();
      qS.setFromRotationMatrix(mB.makeBasis(vB, vD, vA.crossVectors(vB, vD))).multiply(REST['paw' + s]);
      qC.slerp(qS, flat);
    }
    const paw = c.q[i ? 'rh' : 'lh'].slerp(qC, k(30));
    lay(by['hand' + s], J[h], paw);
    aim(qA, qHip, REST['leg' + s], J[hp], J[kn]);
    lay(by['leg' + s], J[hp], qA);
    aim(qB, qA, REST['knee' + s], J[kn], J[ft]);
    lay(by['knee' + s], J[kn], qB);
    if (rag) qC.copy(qB);
    else {
      const y = c.yaw + (i ? -0.16 : 0.16) * (1 - c.gal);
      qC.setFromAxisAngle(UP, y).multiply(qS.setFromAxisAngle(XA, c.feet[i]));
    }
    const foot = c.q[i ? 'rf' : 'lf'].slerp(qC, k(rag ? 14 : 34));
    lay(by['foot' + s], J[ft], foot);
  }
  tailOf(c, dt, rag, time);
  c.fresh = false;
  faceOf(c, time, dt);
  /* what it holds */
  const showHeld =
    c.active &&
    !c.ko &&
    c.state === 'alive' &&
    (c.charging || (c.isPlayer && c.throwCd <= 0 && c.frozen <= 0 && c.gal < 0.3 && c.flt < 0.3));
  c.held.visible = showHeld;
  if (showHeld) {
    const bt = BT[c.sel] || BT.water;
    const slosh =
      Math.sin(time * 9 + c.idle) * 0.03 + Math.sin(c.walkPhase * 2) * 0.05 * Math.min(1, c.vel.length() / 5);
    const r = bt.r * (1 + c.charge * 0.1);
    c.held.material = bMats[c.sel] || bMats.water;
    vC.set(0, 0, 0)
      .addScaledVector(bF, c.charging ? 0 : 0.05)
      .addScaledVector(UP, r * 0.86 + 0.01);
    if (!c.charging) vC.addScaledVector(bL, 0.05);
    c.held.position.copy(J[RH]).add(vC);
    c.held.quaternion.setFromAxisAngle(vA.set(1, 0, 0), slosh * 2.5);
    c.held.scale.set(r * (1 + slosh * 0.6), r * (1 - slosh), r * (1 + slosh * 0.6));
  }
  c.bub.visible = c.shield > 0 && !c.ko && c.active;
  if (c.bub.visible) {
    c.bub.position.copy(J[CH]).addScaledVector(UP, -0.12);
    const grow = Math.min(1, (5 - Math.min(5, c.shield)) * 6 + 0.2);
    c.bub.scale.setScalar(grow * (c.shield < 0.6 ? 1 + 0.04 * Math.sin(time * 30) : 1));
  }
}
/** The tail: four links that follow the hips, each a little later than the one before. */
const tDir = new V3(),
  tRoot = new V3();
function tailOf(c, dt, rag, time) {
  const by = c.R.by,
    p = c.tail,
    far = c.gal + c.flt;
  tRoot.copy(REST.root).applyQuaternion(qHip).add(c.J[PEL]);
  const n = Math.min(3, Math.ceil(dt / 0.02));
  const h = n ? dt / n : 0;
  const floor = groundAt(tRoot.x, tRoot.z, tRoot.y) + 0.035;
  const wag = rag ? 0 : c.flt > 0.1 ? 0.5 : 0.12 + 0.1 * Math.min(1, c.vel.length() / 4);
  const rate = c.flt > 0.1 ? 7 : c.vel.lengthSq() > 1 ? 9 : 2.2;
  for (let it = 0; it < Math.max(1, n); it++) {
    for (let i = 0; i < 4; i++) {
      const at = p[i],
        was = p[i + 4],
        from = i ? p[i - 1] : tRoot,
        R = REST.tail[i];
      // where it would lie: as sculpted when it stands, streaming out behind on all fours and in the water
      tDir.copy(R.dir).applyQuaternion(qHip);
      if (far > 0.01 && !rag) {
        vD.set(-Math.sin(c.yaw), 0.1 - i * 0.09 - c.flt * 0.12, -Math.cos(c.yaw)).normalize();
        tDir.lerp(vD, Math.min(1, far));
      }
      tDir
        .addScaledVector(bL, Math.sin(time * rate + c.idle * 0.2 - i * 0.9) * wag * (0.4 + i * 0.3))
        .normalize();
      vC.copy(from).addScaledVector(tDir, R.len);
      if (c.fresh || !dt || at.distanceToSquared(vC) > 1) {
        at.copy(vC);
        was.copy(vC);
      } else {
        vD.subVectors(at, was).multiplyScalar(Math.exp(-7 * h));
        was.copy(at);
        at.add(vD);
        at.y -= 9 * h * h;
        at.lerp(vC, 1 - Math.exp(-(rag ? 5 : 26 - i * 5) * h));
        vD.subVectors(at, from).setLength(R.len);
        at.copy(from).add(vD);
      }
      if (at.y < floor) at.y = floor;
    }
  }
  qA.copy(qHip);
  for (let i = 0; i < 4; i++) {
    const from = i ? p[i - 1] : tRoot;
    aim(qB, qA, REST.tail[i].dir, from, p[i]);
    lay(by['tail' + i], from, qB);
    qA.copy(qB);
  }
}
/** Lids, jaw and the state of the coat. */
function faceOf(c, time, dt) {
  const ko = c.ko && c.state !== 'alive',
    happy = !ko && time - (c.happyT || -9) < 1.3,
    hurt = !ko && c.squint > 0,
    ease = 1 - Math.exp(-dt * 26);
  let open = 0.86;
  if (ko) open = 0;
  else if (c.blink < 0.13) open = 0;
  else if (hurt) open = 0.22;
  else if (happy) open = 0.66;
  else if (c.frozen > 0 || c.stun > 0) open = 1.08;
  else if (c.charging) open = 0.74;
  c.open += (open - c.open) * ease;
  c.smile += ((happy ? 0.5 : c.charging ? 0.16 : 0) - c.smile) * ease;
  let gape = 0;
  if (ko) gape = 0.34;
  else if (hurt) gape = 0.42;
  else if (happy) gape = 0.24 + 0.08 * Math.sin(time * 16);
  else if (c.stun > 0) gape = 0.36;
  else if (c.throwAnim > 0) gape = 0.3;
  else if (c.gal > 0.4) gape = 0.1 + 0.05 * Math.sin(time * 17);
  c.gape += (gape - c.gape) * (1 - Math.exp(-dt * 18));
  c.R.eyes(c.open, c.smile);
  const by = c.R.by;
  by.jaw.matrixWorld
    .copy(by.head.matrixWorld)
    .multiply(mB.makeRotationX(c.gape).setPosition(REST.jaw.x, REST.jaw.y, REST.jaw.z));
  /* soaked by hits, and by a swim */
  const U = c.R.U;
  c.dunk = c.swim ? 1 : Math.max(0, c.dunk - dt / 14);
  const wet = Math.max(
    clamp(1 - c.hp / 100, 0, 1) * 0.92 + (c.ko ? 0.08 : 0),
    Math.min(1, c.dunk * 1.5) * 0.9,
  );
  c.wetNow += (wet - c.wetNow) * (1 - Math.exp(-dt * (wet > c.wetNow ? 9 : 1.6)));
  U.uWet.value = c.wetNow;
  U.uIce.value += ((c.frozen > 0 ? 1 : 0) - U.uIce.value) * (1 - Math.exp(-dt * 8));
  if (c.slow > 0) U.uGlow.value.setRGB(0.02, 0.075, 0.006);
  else if (c.spawnProt > 0 && c.active && !c.ko) U.uGlow.value.setScalar(0.09 + 0.05 * Math.sin(time * 10));
  else U.uGlow.value.setRGB(0, 0, 0);
}
/** All the otters: laid along their joints, the nearest with the most hair. */
const seen = [],
  frustum = new THREE.Frustum(),
  ball = new THREE.Sphere(new V3(), 1.1);
function drawChars(time) {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(mA.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  seen.length = 0;
  for (const c of chars) {
    if (!c.here) continue;
    // the menu's picture is of your otter: the others play on, but not in front of it
    if (state === 'menu' && c !== player && hdist(c.pos, PREVIEW) < 7) {
      c.root.visible = c.held.visible = c.bub.visible = false;
      continue;
    }
    drawChar(c, time);
    ball.center.copy(c.J[CH]);
    c.away = camera.position.distanceTo(c.J[CH]);
    const inView = frustum.intersectsSphere(ball);
    // (behind you or far off, only its shadow could still be seen)
    c.root.visible = inView || c.away < 26;
    if (inView) seen.push(c);
    else c.R.detail(3);
  }
  seen.sort((a, b) => a.away - b.away);
  let [fine, some] = [2, 5];
  for (const c of seen) {
    if (LOWGFX) c.R.detail(2);
    else if (c.away < 5.6 && fine-- > 0) c.R.detail(0);
    else if (c.away < 17 && some-- > 0) c.R.detail(1, clamp((17 - c.away) / 5, 0, 1));
    else c.R.detail(3);
  }
}

/* ================= ragdoll ================= */
const _rn = new V3();
function startRagdoll(c) {
  if (c.state === 'ragdoll') return;
  c.state = 'ragdoll';
  c.ragT = 0;
  c.acc = 0;
  c.charging = false;
  c.wind = 0;
  c.swim = false;
  c.gal = c.flt = c.arch = 0;
  for (let i = 0; i < 15; i++) c.P[i].copy(c.J[i]).addScaledVector(c.vel, -H);
}
function ragPush(c, v, center, rad) {
  if (!owned(c)) return;
  for (let i = 0; i < 15; i++) {
    let w = 1;
    if (center) {
      const d = c.J[i].distanceTo(center);
      w = clamp(1.3 - d / rad, 0.3, 1.3);
    }
    c.P[i].addScaledVector(v, -H * w);
  }
}
function ragStep(c) {
  const J = c.J,
    P = c.P;
  for (let i = 0; i < 15; i++) {
    const x = J[i],
      p = P[i];
    let vx = (x.x - p.x) * 0.996,
      vy = (x.y - p.y) * 0.996,
      vz = (x.z - p.z) * 0.996;
    // (never faster than 30 m/s: a joint cannot jump through a wall)
    const v = Math.hypot(vx, vy, vz);
    if (v > 0.33) {
      vx *= 0.33 / v;
      vy *= 0.33 / v;
      vz *= 0.33 / v;
    }
    p.copy(x);
    if (x.y < WATER_Y && isWater(x.x, x.z)) {
      vx *= 0.95;
      vy *= 0.92;
      vz *= 0.95;
      vy += (i === PEL || i === CH ? 30 : 22) * H * H * Math.min(1, (WATER_Y - x.y) * 4);
      c.dunk = 1;
    }
    x.x += vx;
    x.y += vy - G * 1.45 * H * H;
    x.z += vz;
  }
  for (let it = 0; it < 6; it++) {
    for (const k of c.cons) {
      const a = J[k[0]],
        b = J[k[1]];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dz = b.z - a.z,
        d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      if (k[2] === 1 && d >= k[3]) continue;
      const s = ((d - k[3]) / d) * 0.5;
      a.x += dx * s;
      a.y += dy * s;
      a.z += dz * s;
      b.x -= dx * s;
      b.y -= dy * s;
      b.z -= dz * s;
    }
    if (it % 2)
      for (let i = 0; i < 15; i++) {
        const x = J[i],
          p = P[i],
          r = PRAD[i];
        const g = groundAt(x.x, x.z, x.y) + r;
        if (x.y < g) {
          x.y = g;
          p.x = lerp(p.x, x.x, 0.25);
          p.z = lerp(p.z, x.z, 0.25);
          if (p.y < x.y) p.y = lerp(p.y, x.y, 0.6);
        }
        for (const b of near(x.x, x.z)) {
          if (b.off) continue;
          const pen = sphereBox(x, r, b, _rn);
          if (pen > 0) x.addScaledVector(_rn, pen);
        }
      }
  }
}
function ragSpeed(c) {
  let s = 0;
  for (let i = 0; i < 15; i++) s += c.J[i].distanceTo(c.P[i]);
  return s / 15 / H;
}
