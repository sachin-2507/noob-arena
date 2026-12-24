/* global THREE, HUMAN, REAL */
// The people on board: their clothes, how they move, their names over their heads, and the dead.
import { lightUp } from './light.js';
const { C, canvas, LOW } = REAL;

// Everyone can be told apart by their clothes: fifteen colours, each once all over and once with pale trousers.
export const COLORS = [
  ['Red', '#c4262a'], ['Blue', '#2456c8'], ['Green', '#1f8a3c'], ['Orange', '#ef7a1a'], ['White', '#eef0ee'],
  ['Black', '#23262a'], ['Yellow', '#f0c81e'], ['Purple', '#7436b8'], ['Teal', '#11918f'], ['Pink', '#ee7fb0'],
  ['Brown', '#7a4a26'], ['Lime', '#8ccc2a'], ['Sky', '#6fbbe8'], ['Maroon', '#6e1430'], ['Grey', '#8b949a'],
]; // prettier-ignore
export const colorOf = (i) => COLORS[i % 15][1];
export const colorName = (i) => (i >= 15 ? 'Light ' : '') + COLORS[i % 15][0];
const num = (h) => parseInt(h.slice(1), 16);
const HAIR = { m: ['short', 'buzz', 'quiff', 'curly', 'afro', 'bald', 'spiky'], f: ['long', 'ponytail', 'bun', 'bob', 'curly', 'braids', 'afro'] }; // prettier-ignore
export const HATS = ['none', 'beanie', 'cap', 'helmet', 'sunhat', 'fedora', 'cowboy', 'fire'];
export const HAIRS = [...new Set([...HAIR.m, ...HAIR.f])];
/** A look made up from a number (bots, and players who have not chosen one). */
export function lookFrom(seed) {
  const r = REAL.rng(seed + 3);
  const body = r() < 0.5 ? 'f' : 'm';
  const skin = Math.floor(r() * 6);
  return {
    body,
    skin,
    hair: HAIR[body][Math.floor(r() * HAIR[body].length)],
    hairCol: skin > 3 ? Math.floor(r() * 2) : Math.floor(r() * 6),
    hat: r() < 0.5 ? 'none' : HATS[1 + Math.floor(r() * 3)],
    beard: body === 'm' && r() < 0.4 ? 'full' : 'none',
    glasses: r() < 0.2 ? 'round' : 'none',
  };
}
export function dress(i, l = {}) {
  const k = l.body ? l : lookFrom(l.seed ?? i * 37 + 5);
  const main = num(colorOf(i));
  const pale = i >= 15;
  return {
    ...HUMAN.look(k.body === 'f'),
    body: k.body === 'f' ? 'f' : 'm',
    skin: Math.min(5, k.skin | 0),
    hair: HAIRS.includes(k.hair) ? k.hair : 'short',
    hairCol: Math.min(11, k.hairCol | 0),
    beard: k.beard && k.beard !== 'none' ? k.beard : 'none',
    glasses: k.glasses && k.glasses !== 'none' ? k.glasses : 'none',
    hat: HATS.includes(k.hat) ? k.hat : 'none',
    hatCol: pale ? 0xe6e1d2 : main,
    top: pale ? 'hoodie' : 'jacket',
    topCol: main,
    bottom: 'cargo',
    botCol: pale ? 0xe6e1d2 : new THREE.Color(main).multiplyScalar(0.72).getHex(),
    shoes: 'boots',
    shoeCol: 0x26211c,
  };
}

const spot = canvas(64, 64, (g) => {
  const s = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  s.addColorStop(0, 'rgba(0,0,0,.85)');
  s.addColorStop(0.5, 'rgba(0,0,0,.42)');
  s.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, 64, 64);
});
const stain = canvas(128, 128, (g) => {
  const r = REAL.rng(9);
  g.fillStyle = 'rgba(70,6,8,.9)';
  for (let i = 0; i < 26; i++) {
    const a = r() * 7;
    const d = r() * 30;
    g.beginPath();
    g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 8 + r() * 14, 0, 7);
    g.fill();
  }
});

const turn = (a, b, k) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
};

export class People {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map(); // player number -> figure
    this.bodies = new Map();
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shade = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: spot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 64); // prettier-ignore
    this.shade.frustumCulled = false;
    this.shade.count = 0;
    scene.add(this.shade);
    this.stainMat = new THREE.MeshBasicMaterial({ map: stain, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); // prettier-ignore
    this.stainGeo = g;
    this.m = new THREE.Matrix4();
    this.names = true;
  }
  light() {
    for (const m of HUMAN.mats) lightUp(m);
  }
  make(i, name, look, { ghost = false } = {}) {
    const P = HUMAN.make(dress(i, look), { own: ghost });
    if (ghost) {
      P.mat.transparent = true;
      P.mat.opacity = 0.34;
      P.mat.depthWrite = false;
      P.mat.emissive.setRGB(0.12, 0.2, 0.26);
    }
    // (the simple body for far away is made now too, not in the middle of a chase)
    HUMAN.near(P, false);
    this.light();
    const f = { i, P, name, look: JSON.stringify(look || {}), ghost, x: 0, y: 0, z: 0, ry: 0, mode: 0, spd: 0, q: [], seen: false, tag: this.tag(name, i), work: 0, step: 0 }; // prettier-ignore
    P.root.add(f.tag);
    f.tag.position.y = 2.12;
    this.scene.add(P.root);
    return f;
  }
  tag(name, i) {
    const t = canvas(512, 96, (g) => {
      g.font = '700 50px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 9;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(6,10,14,.85)';
      const w = Math.min(420, g.measureText(name).width);
      g.strokeText(name, 268, 50, 420);
      g.fillStyle = '#fff';
      g.fillText(name, 268, 50, 420);
      g.beginPath();
      g.arc(268 - w / 2 - 26, 50, 13, 0, 7);
      g.fillStyle = colorOf(i);
      g.fill();
      g.lineWidth = 5;
      g.stroke();
    });
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }),
    );
    s.scale.set(1.5, 0.28, 1);
    s.renderOrder = 5;
    return s;
  }
  drop(f) {
    if (!f) return;
    f.tag.material.map.dispose();
    f.tag.material.dispose();
    HUMAN.dispose(f.P);
  }
  get(i, info, ghost) {
    let f = this.map.get(i);
    const look = JSON.stringify(info.l || {});
    if (f && (f.name !== info.n || f.look !== look || f.ghost !== ghost)) {
      const old = f;
      this.drop(f);
      f = this.make(i, info.n, info.l, { ghost });
      Object.assign(f, { x: old.x, y: old.y, z: old.z, ry: old.ry, q: old.q });
      this.map.set(i, f);
    }
    if (!f) {
      f = this.make(i, info.n, info.l, { ghost });
      this.map.set(i, f);
    }
    return f;
  }
  remove(i) {
    this.drop(this.map.get(i));
    this.map.delete(i);
  }
  clear() {
    for (const f of this.map.values()) this.drop(f);
    this.map.clear();
    this.setBodies([], () => null);
  }
  /** list: [player, x, y, z, ry][] */
  setBodies(list, info) {
    const now = new Set(list.map((b) => b[0]));
    for (const [i, b] of this.bodies)
      if (!now.has(i)) {
        this.scene.remove(b.stain);
        this.drop(b);
        this.bodies.delete(i);
      }
    for (const [i, x, y, z, ry] of list) {
      if (this.bodies.has(i)) continue;
      const p = info(i);
      if (!p) continue;
      const f = this.make(i, p.n, p.l);
      f.tag.visible = false;
      f.P.root.position.set(x, y, z);
      f.P.root.rotation.y = ry;
      f.fall = 0;
      Object.assign(f, { x, y, z });
      for (let k = 0; k < 40; k++) HUMAN.anim(f.P, 0.05, 'idle', 0);
      f.stain = new THREE.Mesh(this.stainGeo, this.stainMat);
      f.stain.position.set(x, y + 0.012, z);
      f.stain.scale.setScalar(0.01);
      this.scene.add(f.stain);
      this.bodies.set(i, f);
    }
  }
  /** Moves everyone; eye is the camera's place. on(x, y, z) says whether a spot is in view at all. */
  tick(dt, eye, on, talking) {
    let n = 0;
    const put = (x, y, z, s) => {
      if (n >= 64) return;
      this.m.makeScale(s, 1, s).setPosition(x, y + 0.02, z);
      this.shade.setMatrixAt(n++, this.m);
    };
    // the full detail is for the few who are nearest: thirty round one table would be a lot to draw
    const far = (f) => (f.x - eye.x) ** 2 + (f.y - eye.y) ** 2 + (f.z - eye.z) ** 2;
    const by = [...this.map.values()].filter((f) => f.seen).map(far).sort((a, b) => a - b); // prettier-ignore
    const fine = Math.min((LOW ? 7 : 14) ** 2, by[LOW ? 3 : 6] ?? 1e9);
    for (const f of this.map.values()) {
      const r = f.P.root;
      r.visible = f.seen && on(f.x, f.y, f.z);
      if (!r.visible) continue;
      r.position.set(f.x, f.y, f.z);
      r.rotation.y = f.ry;
      const d = Math.hypot(f.x - eye.x, f.y - eye.y, f.z - eye.z);
      if (!f.own) HUMAN.near(f.P, d * d <= fine);
      this.pose(f, dt);
      f.tag.visible = this.names && d < 13 && !f.own;
      if (f.tag.visible) {
        const k = 0.4 + Math.min(1.1, d * 0.085);
        const t = talking?.(f.i) ? 1.16 : 1;
        f.tag.scale.set(1.5 * k * t, 0.28 * k * t, 1);
        f.tag.material.opacity = Math.min(1, (13 - d) / 3) * (f.ghost ? 0.6 : 1);
      }
      if (!f.ghost) put(f.x, f.y, f.z, 0.95);
    }
    for (const f of this.bodies.values()) {
      f.P.root.visible = f.stain.visible = on(f.x, f.y, f.z);
      if (f.fall < 1) {
        f.fall = Math.min(1, f.fall + dt * 1.5);
        const e = f.fall * f.fall;
        // knees give way, then flat on the back
        HUMAN.anim(f.P, dt * 1.4, f.fall < 0.35 ? 'crouch' : 'lie', 0);
        f.stain.scale.setScalar(0.01 + e * 0.95);
      } else if (!f.still) {
        for (let k = 0; k < 30; k++) HUMAN.anim(f.P, 0.05, 'lie', 0);
        f.still = true;
      }
      if (f.P.root.visible) put(f.x, f.y, f.z, 1.7);
    }
    this.shade.count = n;
    this.shade.instanceMatrix.needsUpdate = true;
  }
  pose(f, dt) {
    const P = f.P;
    const v = f.spd;
    if (f.mode === 4) HUMAN.anim(P, dt, 'sit', 0);
    else if (v > 0.35) HUMAN.anim(P, dt, v > 2.6 ? 'run' : 'walk', v);
    else {
      HUMAN.anim(P, dt, f.mode === 5 ? 'hands' : 'idle', 0);
      if (f.mode === 3) {
        // hands at work in front of them
        f.work += dt;
        const k = 1 - Math.exp(-9 * dt);
        const w = Math.sin(f.work * 5) * 0.12;
        for (const [arm, s] of [
          [P.armL, 1],
          [P.armR, -1],
        ]) {
          // prettier-ignore
          arm.g.rotation.x += (-0.75 + w * s - arm.g.rotation.x) * Math.min(1, k * 3);
          arm.elbow.rotation.x += (-0.95 - w * s - arm.elbow.rotation.x) * Math.min(1, k * 3);
        }
      }
    }
  }
}
export { turn, C };
