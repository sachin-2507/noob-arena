// A chameleon you can see: the seamless white body, its paint sheets, poses, the shotgun and the answer-check glow.
import { POSES, clamp } from './logic.js';
import { BONES, PARENT, bodyMatrix, buildBody, paintStroke, posed, span } from './shape.js';
import { Builder } from './builder.js';
import { litMaterial, LOW } from './scene.js';
import { toLinear } from './surfaces.js';

export const SCALE = 1.5; // a standard body is 1.5 m tall
const SIDE = LOW ? 512 : 768;
const WHITE = [236, 235, 232, 255];
const PLAIN = [0, 140, 0, 255]; // glow, roughness, metallic
const RAD = Math.PI / 180;
const MAX_STROKES = 6000;

const geos = new Map();
/** The body of a type as drawn geometry (shared by everyone who wears it). */
function bodyGeometry(type) {
  if (geos.has(type)) return geos.get(type);
  const body = buildBody(type, SIDE);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(body.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(body.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(body.uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(body.skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(body.skinWeight, 4));
  g.setIndex(new THREE.BufferAttribute(body.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.4);
  const out = { body, g };
  geos.set(type, out);
  return out;
}

const skin = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * texture2D( roughnessMap, vUv ).r * 0.55;',
  );
};
skin.key = 'skin';

const sheetTexture = (data, srgb) => {
  const t = new THREE.DataTexture(data, SIDE, SIDE, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = LOW ? 1 : 4;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  t.needsUpdate = true;
  return t;
};

const HOLD = { la: [-66, 0, -34], lf: [-34, 0, 0], ra: [-52, 0, 12], rf: [-62, 0, 22] }; // arms around the gun
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const V = new THREE.Vector3();
const M = new THREE.Matrix4();

export class Avatar {
  constructor({ type = 'standard', size = 1 } = {}) {
    this.root = new THREE.Group(); // at the feet
    this.turn = new THREE.Group(); // turns around the hips
    this.root.add(this.turn);
    this.pos = [0, 0, 0];
    this.yaw = 0;
    this.pitch = 0;
    this.ceiling = false;
    this.pose = 0;
    this.lift = 0;
    this.step = 0;
    this.crouch = 0;
    this.color = new Uint8Array(SIDE * SIDE * 4);
    this.mat = new Uint8Array(SIDE * SIDE * 4);
    this.tex = sheetTexture(this.color, true);
    this.matTex = sheetTexture(this.mat, false);
    this.material = litMaterial(
      { map: this.tex, roughnessMap: this.matTex, metalnessMap: this.matTex, roughness: 1, metalness: 1 },
      skin,
    );
    this.strokes = [];
    this.version = 0; // goes up with every change of paint
    this.dirty = 0;
    this.clean = true;
    this.setBody(type, size);
    this.wipe();
  }

  setBody(type, size) {
    const { body, g } = bodyGeometry(type);
    this.type = body.type;
    this.size = size;
    this.body = body;
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.skeleton.dispose();
      this.glow?.removeFromParent();
      this.glow = null;
    }
    const bones = BONES.map(() => new THREE.Bone());
    bones.forEach((b, i) => {
      const p = PARENT[i];
      const j = body.joints[i];
      const o = p < 0 ? [0, 0, 0] : body.joints[p];
      b.position.set(j[0] - o[0], j[1] - o[1], j[2] - o[2]);
      if (p < 0) b.position.set(...j);
      if (p >= 0) bones[p].add(b);
    });
    this.bones = bones;
    this.mesh = new THREE.SkinnedMesh(g, this.material);
    this.mesh.add(bones[0]);
    this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.k = SCALE * size;
    this.mesh.scale.setScalar(this.k);
    this.mesh.position.set(...body.joints[0].map((v) => -v * this.k));
    this.turn.add(this.mesh);
    const rest = posed(body, 0);
    /** How thick the standing body is: the radius of what bumps into walls. */
    this.radius = Math.max(rest.hi[2], -rest.lo[2]) * this.k;
    this.tall = rest.hi[1] * this.k;
    this.snap();
    this.version++;
    if (this.strokes.length) this.repaint();
  }

  get matrix() {
    return bodyMatrix(this.yaw, this.pitch, this.ceiling);
  }

  /** How high the hips are, so that the lowest point of the pose touches the ground (or the ceiling). */
  hipHeight(pose = this.pose) {
    const [lo, hi] = span(this.body, pose, this.matrix, [0, 1, 0]);
    return this.ceiling ? -hi * this.k : -lo * this.k;
  }
  /** How far the body reaches from its middle in a direction, in metres. */
  reach(d, pose = this.pose) {
    return span(this.body, pose, this.matrix, d)[1] * this.k;
  }

  snap() {
    this.fresh = true;
  }

  /** Moves the bones towards the pose. s: { speed, crouch, gun, air } */
  update(dt, { speed = 0, crouch = false, gun = false, aim = 0, still = false } = {}) {
    const pose = POSES[this.pose] || POSES[0];
    const t = this.fresh ? 1 : 1 - Math.exp(-dt * 16);
    this.step += speed * dt * 5.4;
    this.crouch += ((crouch && !this.pose ? 1 : 0) - this.crouch) * t;
    const walk = this.pose || still ? 0 : clamp(speed / 3.4, 0, 1);
    const s = Math.sin(this.step);
    const c = this.crouch;
    BONES.forEach((name, i) => {
      let [x, y, z] = pose[name];
      if (!this.pose) {
        if (name === 'lt') x += -s * 38 * walk - 62 * c;
        if (name === 'rt') x += s * 38 * walk - 62 * c;
        if (name === 'ls') x += Math.max(0, s + 0.35) * 46 * walk + 104 * c;
        if (name === 'rs') x += Math.max(0, -s + 0.35) * 46 * walk + 104 * c;
        if (name === 'la' && !gun) x += s * 30 * walk;
        if (name === 'ra' && !gun) x += -s * 30 * walk;
        if (name === 'chest') {
          x += 4 * walk + 24 * c;
          y += s * 5 * walk;
        }
        if (name === 'head') x -= 18 * c;
      }
      if (gun && HOLD[name]) {
        [x, y, z] = HOLD[name];
        if (name === 'la' || name === 'ra') x -= aim / RAD;
      }
      E.set(x * RAD, y * RAD, z * RAD);
      Q.setFromEuler(E);
      this.bones[i].quaternion.slerp(Q, t);
    });
    const hip =
      this.hipHeight() - (this.pose ? 0 : c * 0.17 * this.k) + (this.pose ? 0 : Math.abs(s) * 0.018 * walk);
    this.lift += (hip - this.lift) * t;
    const m = this.matrix;
    M.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
    Q.setFromRotationMatrix(M);
    if (this.fresh) this.turn.quaternion.copy(Q);
    else this.turn.quaternion.slerp(Q, 1 - Math.exp(-dt * 22));
    this.turn.position.set(0, this.ceiling ? -Math.abs(this.lift) : this.lift, 0);
    this.root.position.set(...this.pos);
    this.fresh = false;
    this.upload(dt);
  }

  /* ---------- paint ---------- */

  upload(dt, now = false) {
    if (!this.dirty) return;
    this.wait = (this.wait || 0) - dt;
    if (!now && !this.mine && this.wait > 0) return;
    this.wait = 0.3;
    const { gapTo, gapFrom } = this.body;
    const c = new Uint32Array(this.color.buffer);
    const m = new Uint32Array(this.mat.buffer);
    for (let i = 0; i < gapTo.length; i++) {
      c[gapTo[i]] = c[gapFrom[i]];
      m[gapTo[i]] = m[gapFrom[i]];
    }
    this.tex.needsUpdate = true;
    this.matTex.needsUpdate = true;
    this.dirty = 0;
  }

  wipe() {
    new Uint32Array(this.color.buffer).fill(new Uint32Array(new Uint8Array(WHITE).buffer)[0]);
    new Uint32Array(this.mat.buffer).fill(new Uint32Array(new Uint8Array(PLAIN).buffer)[0]);
    this.strokes = [];
    this.clean = true;
    this.dirty = 1;
    this.version++;
  }

  stroke(s, keep = true) {
    const n = paintStroke(this.body, this.color, this.mat, s);
    if (!n) return 0;
    if (keep) {
      this.strokes.push(s);
      if (this.strokes.length > MAX_STROKES) this.strokes.shift();
    }
    this.clean = false;
    this.dirty = 1;
    this.version++;
    return n;
  }
  /** Everything once more, on a body that has changed. */
  repaint() {
    const list = this.strokes;
    this.wipe();
    for (const s of list) this.stroke(s);
  }
  copyPaint(o) {
    this.strokes = o.strokes.slice();
    if (o.type === this.type) {
      this.color.set(o.color);
      this.mat.set(o.mat);
      this.clean = o.clean;
      this.dirty = 1;
      this.version++;
    } else this.repaint();
  }

  /** The paint on one of the body's corners, or at a place on its sheet: { rgb 0..1, rough, metal, glow }. */
  paintAt(vertex, uv = null) {
    const u = this.body.uv;
    const [px, py] = uv || [u[vertex * 2], u[vertex * 2 + 1]];
    const x = clamp(Math.floor(px * SIDE), 0, SIDE - 1);
    const y = clamp(Math.floor(py * SIDE), 0, SIDE - 1);
    const o = (y * SIDE + x) * 4;
    const [c, m] = [this.color, this.mat];
    return {
      rgb: [c[o] / 255, c[o + 1] / 255, c[o + 2] / 255],
      rough: m[o + 1] / 255,
      metal: m[o + 2] / 255,
      glow: m[o] > 127,
    };
  }

  /* ---------- where the body really is ---------- */

  /** Points spread over the skin in the world: [{ p, n, v }]; every n-th of about 360. */
  points(every = 1) {
    const q = posed(this.body, this.pose);
    const m = this.matrix;
    const [cx, cy, cz] = this.body.joints[0];
    const h = this.ceiling ? -Math.abs(this.hipHeight()) : this.hipHeight();
    const out = [];
    for (let i = 0; i < q.pts.length; i += every) {
      const [x, y, z] = [q.pts[i][0] - cx, q.pts[i][1] - cy, q.pts[i][2] - cz].map((v) => v * this.k);
      const n = q.nors[i];
      out.push({
        p: [
          this.pos[0] + m[0] * x + m[1] * y + m[2] * z,
          this.pos[1] + h + m[3] * x + m[4] * y + m[5] * z,
          this.pos[2] + m[6] * x + m[7] * y + m[8] * z,
        ],
        n: [0, 3, 6].map((r) => m[r] * n[0] + m[r + 1] * n[1] + m[r + 2] * n[2]),
        v: q.ids[i],
      });
    }
    return out;
  }
  /** The middle of the body in the world. */
  center() {
    return [
      this.pos[0],
      this.pos[1] + (this.ceiling ? -Math.abs(this.hipHeight()) : this.hipHeight()),
      this.pos[2],
    ];
  }

  /** Where a ray touches the drawn body: { rest, normal (both on the resting body), t, p } or null. */
  touch(o, d) {
    this.root.updateMatrixWorld(true);
    const b = this.body;
    const n = b.position.length / 3;
    const P =
      (this.skinned ||= new Float32Array(0)).length === n * 3
        ? this.skinned
        : (this.skinned = new Float32Array(n * 3));
    const bones = this.bones.map((q, i) => {
      M.makeTranslation(-b.joints[i][0], -b.joints[i][1], -b.joints[i][2]);
      return new THREE.Matrix4().multiplyMatrices(q.matrixWorld, M).elements;
    });
    for (let v = 0; v < n; v++) {
      const [x, y, z] = [b.position[v * 3], b.position[v * 3 + 1], b.position[v * 3 + 2]];
      let [px, py, pz] = [0, 0, 0];
      for (let q = 0; q < 4; q++) {
        const w = b.skinWeight[v * 4 + q];
        if (!w) continue;
        const e = bones[b.skinIndex[v * 4 + q]];
        px += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
        py += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
        pz += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
      }
      P[v * 3] = px;
      P[v * 3 + 1] = py;
      P[v * 3 + 2] = pz;
    }
    let best = null;
    const I = b.index;
    for (let i = 0; i < I.length; i += 3) {
      const [a, q, r] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
      const e1 = [P[q] - P[a], P[q + 1] - P[a + 1], P[q + 2] - P[a + 2]];
      const e2 = [P[r] - P[a], P[r + 1] - P[a + 1], P[r + 2] - P[a + 2]];
      const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (det < 1e-10) continue; // facing away
      const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]];
      const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
      if (u < 0 || u > 1) continue;
      const k = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
      const v = (d[0] * k[0] + d[1] * k[1] + d[2] * k[2]) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (e2[0] * k[0] + e2[1] * k[1] + e2[2] * k[2]) / det;
      if (t > 1e-4 && (!best || t < best.t)) best = { t, a, q, r, u, v };
    }
    if (!best) return null;
    const { a, q, r, u, v, t } = best;
    const mix = (arr) => [0, 1, 2].map((i) => arr[a + i] * (1 - u - v) + arr[q + i] * u + arr[r + i] * v);
    return {
      t,
      rest: mix(b.position),
      normal: mix(b.normal),
      p: [0, 1, 2].map((i) => o[i] + d[i] * t),
      uv: [0, 1].map(
        (i) => b.uv[(a / 3) * 2 + i] * (1 - u - v) + b.uv[(q / 3) * 2 + i] * u + b.uv[(r / 3) * 2 + i] * v,
      ),
    };
  }

  /* ---------- extras ---------- */

  /** Draws the body once more in one color, for a scene shown on top of everything. */
  reveal(scene, color, strong = 1) {
    if (!this.glow) {
      const m = litMaterial({ roughness: 0.35 }, (s) => s);
      this.glow = new THREE.SkinnedMesh(this.mesh.geometry, m);
      this.glow.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      this.glow.frustumCulled = false;
    }
    if (!scene) {
      this.glow.removeFromParent();
      return;
    }
    const m = this.glow.material;
    m.color.set(color).multiplyScalar(0.4);
    m.emissive.set(color).multiplyScalar(0.3 * strong);
    if (this.glow.parent !== scene) scene.add(this.glow);
  }

  setGun(on) {
    if (on && !this.gun) {
      this.gun = makeGun();
      this.gun.scale.setScalar(this.k);
      this.gunAt = new THREE.Group();
      this.gunAt.add(this.gun);
      this.gun.position.set(-0.13 * this.k, 0.12 * this.k, 0.3 * this.k);
      this.turn.add(this.gunAt);
    }
    if (this.gunAt) this.gunAt.visible = !!on;
  }

  dispose() {
    this.root.removeFromParent();
    this.glow?.removeFromParent();
    this.mesh.skeleton.dispose();
    this.tex.dispose();
    this.matTex.dispose();
    this.material.dispose();
  }
}

/* ---------- the paint shotgun ---------- */
let gunParts = null;
/** Pointing to +z, held around its middle. */
export function makeGun() {
  if (!gunParts) {
    const b = new Builder(5);
    const wood = '#8a4a22';
    b.at(0, 0, 0, 0, () => {
      b.box('wood', 0, -0.045, -0.02, 0.045, 0.085, 0.26, { tint: '#6b3518', r: 0.012 });
      b.at(
        0,
        -0.02,
        -0.14,
        0,
        () => b.box('wood', 0, -0.05, -0.12, 0.042, 0.1, 0.27, { tint: wood, r: 0.018 }),
        [-0.28, 0],
      );
      b.box('metal', 0, 0.02, 0.02, 0.046, 0.04, 0.2, { tint: '#5a5f66', r: 0.008 });
      for (const x of [-0.0125, 0.0125])
        b.tube(
          'metal',
          [
            [x, 0.04, 0.06],
            [x, 0.04, 0.6],
          ],
          0.0135,
          { tint: '#6d737b', seg: 14 },
        );
      b.tube(
        'metal',
        [
          [0, 0.012, 0.1],
          [0, 0.012, 0.5],
        ],
        0.012,
        { tint: '#4c5158', seg: 10 },
      );
      b.box('wood', 0, -0.012, 0.32, 0.05, 0.046, 0.17, { tint: wood, r: 0.016 });
      for (let i = 0; i < 6; i++)
        b.box('wood', 0, -0.014, 0.26 + i * 0.024, 0.053, 0.05, 0.008, { tint: '#5a2c12', r: 0.003 });
      b.tube(
        'metal',
        [
          [0, -0.045, 0.02],
          [0, -0.085, 0],
          [0, -0.085, -0.05],
          [0, -0.045, -0.07],
        ],
        0.0045,
        { tint: '#4c5158', seg: 6 },
      );
      b.ball('metal', 0, 0.06, 0.59, 0.006, 0.006, 0.006, { tint: '#d8b050', seg: 8 });
      // drops of paint from earlier rounds
      const c = ['#c8281f', '#3f9a3c', '#1fa098', '#e8b820', '#c8281f', '#1fa098'];
      for (let i = 0; i < 22; i++) {
        const side = i % 2 ? 1 : -1;
        const z = b.range(-0.24, 0.5);
        const y = z > 0.22 ? b.range(-0.005, 0.03) : z < -0.12 ? b.range(-0.09, -0.02) : b.range(-0.03, 0.05);
        b.ball('gloss', side * 0.0235, y, z, 0.003, b.range(0.006, 0.02), b.range(0.008, 0.026), {
          tint: c[i % 6],
          seg: 8,
        });
      }
    });
    gunParts = b.finish().parts;
  }
  return partsGroup(gunParts);
}

const looks = new Map();
/** Small built things (gun, brush) as meshes with plain materials. */
export function partsGroup(parts) {
  const g = new THREE.Group();
  for (const p of parts) {
    if (!looks.has(p.mat)) {
      const metal = p.mat === 'metal';
      looks.set(
        p.mat,
        litMaterial(
          {
            vertexColors: true,
            roughness: metal ? 0.3 : p.mat === 'gloss' ? 0.18 : 0.5,
            metalness: metal ? 1 : 0,
          },
          (s) => s,
        ),
      );
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(p.col, 3));
    geo.setIndex(new THREE.BufferAttribute(p.index, 1));
    const m = new THREE.Mesh(geo, looks.get(p.mat));
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

/** What the hunter sees of themself: a smooth white arm and the shotgun. */
export function firstPersonGun() {
  const g = new THREE.Group();
  const gun = makeGun();
  g.add(gun);
  const arm = litMaterial(
    { color: new THREE.Color(...WHITE.slice(0, 3).map((v) => toLinear(v / 255))), roughness: 0.5 },
    (s) => s,
  );
  const limb = (a, b, r0, r1) => {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const len = p.distanceTo(q);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 20, 1), arm);
    m.position.copy(p).add(q).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V.copy(q).sub(p).normalize());
    g.add(m);
    const s = new THREE.Mesh(new THREE.SphereGeometry(r1 * 1.06, 20, 14), arm);
    s.position.copy(q);
    g.add(s);
  };
  limb([0.22, -0.34, -0.46], [0.03, -0.055, -0.06], 0.062, 0.045);
  limb([-0.34, -0.34, -0.1], [-0.02, -0.02, 0.32], 0.06, 0.044);
  return g;
}

/* ---------- a body breaking apart ---------- */
export class Debris {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      litMaterial({ roughness: 0.6, vertexColors: false }, (s) => s),
      260,
    );
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(260 * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.list = [];
  }
  burst(avatar) {
    const c = avatar.center();
    for (const q of avatar.points(6)) {
      const rgb = avatar.paintAt(q.v).rgb.map(toLinear);
      const away = q.p.map((v, i) => (v - c[i]) * 4 + (Math.random() - 0.5) * 2.4 + (i === 1 ? 2.4 : 0));
      this.list.push({
        p: q.p.slice(),
        v: away,
        s: (0.03 + Math.random() * 0.05) * avatar.size,
        a: Math.random() * 6,
        w: Math.random() * 12 - 6,
        rgb,
        t: 3.4,
      });
    }
    if (this.list.length > 260) this.list.splice(0, this.list.length - 260);
  }
  update(dt, world) {
    this.list = this.list.filter((d) => (d.t -= dt) > 0);
    this.mesh.count = this.list.length;
    if (!this.list.length) return;
    const c = new THREE.Color();
    this.list.forEach((d, i) => {
      d.v[1] -= 11 * dt;
      const floor = world ? world.floor(d.p[0], d.p[2], d.p[1], 0.01, 0.12) : 0;
      for (let k = 0; k < 3; k++) d.p[k] += d.v[k] * dt;
      if (d.p[1] < floor + d.s * 0.6) {
        d.p[1] = floor + d.s * 0.6;
        d.v = [d.v[0] * 0.6, Math.abs(d.v[1]) * 0.3, d.v[2] * 0.6];
        d.w *= 0.6;
      }
      d.a += d.w * dt;
      E.set(d.a, d.a * 0.7, d.a * 1.3);
      M.compose(V.set(...d.p), Q.setFromEuler(E), new THREE.Vector3().setScalar(d.s * Math.min(1, d.t)));
      this.mesh.setMatrixAt(i, M);
      this.mesh.setColorAt(i, c.setRGB(...d.rgb));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
  clear() {
    this.list = [];
    this.mesh.count = 0;
  }
}
