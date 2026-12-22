// Short-lived things you see: names over heads, the shotgun's star and rainbow, smoke and specks of paint.
import { BRIGHT } from './props.js';

const canvasTexture = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
};
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** A name above a head, always the same size on the screen. */
export class NameTag {
  constructor() {
    this.sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }),
    );
    this.sprite.material.sizeAttenuation = false;
    this.sprite.renderOrder = 20;
    this.sprite.visible = false;
    this.key = '';
  }
  set(text, color = '#ffffff', sub = '') {
    const key = `${text}|${color}|${sub}`;
    if (key === this.key) return;
    this.key = key;
    const c = canvas(512, 96);
    const g = c.getContext('2d');
    g.font = '700 44px "Zen Maru Gothic", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(0,0,0,.72)';
    const full = sub ? `${text}  ${sub}` : text;
    g.strokeText(full, 256, 50, 500);
    g.fillStyle = color;
    g.fillText(full, 256, 50, 500);
    this.sprite.material.map?.dispose();
    this.sprite.material.map = canvasTexture(c);
    this.sprite.material.needsUpdate = true;
    this.sprite.scale.set(0.3, 0.056, 1);
  }
  dispose() {
    this.sprite.material.map?.dispose();
    this.sprite.material.dispose();
  }
}

let art = null;
function pictures() {
  if (art) return art;
  // a big yellow star with an orange rim
  const s = canvas(256, 256);
  let g = s.getContext('2d');
  const star = (n, r0, r1, fill, turn) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 + turn;
      const r = i % 2 ? r0 : r1 * (0.82 + 0.18 * Math.sin(i * 2.7));
      g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  star(9, 62, 126, '#ff9a1f', 0.2);
  star(9, 50, 112, '#ffd91f', 0.2);
  star(7, 26, 66, '#fffbe0', 0.5);
  // a soft round puff
  const p = canvas(128, 128);
  g = p.getContext('2d');
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  r.addColorStop(0, 'rgba(255,255,255,.95)');
  r.addColorStop(0.5, 'rgba(255,255,255,.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return (art = { star: canvasTexture(s), puff: canvasTexture(p) });
}

const RAINBOW = ['#ff3b30', '#ff9500', '#ffe11f', '#34d158', '#28b8f0', '#9a5cf0'];
const V = (a) => new THREE.Vector3(...a);

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
  }

  add(obj, life, step) {
    this.scene.add(obj);
    this.list.push({ obj, life, t: 0, step });
  }

  sprite(map, color, p, size) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false }),
    );
    s.position.copy(p);
    s.scale.setScalar(size);
    s.material.rotation = Math.random() * 6;
    return s;
  }

  /** from: the muzzle, to: where it ended, n: out of the surface there. */
  shot(from, to, n = [0, 1, 0], hit = false) {
    const { star, puff } = pictures();
    const [a, b] = [V(from), V(to)];
    const flash = this.sprite(star, '#ffffff', a, 0.9);
    this.add(flash, 0.13, (k) => {
      flash.scale.setScalar(0.55 + k * 0.7);
      flash.material.opacity = 1 - k * k;
    });
    // rainbow streaks, spread a little like shot
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    const up = side.clone().cross(dir);
    RAINBOW.forEach((c, i) => {
      const an = (i / 6) * Math.PI * 2;
      const off = side
        .clone()
        .multiplyScalar(Math.cos(an) * 0.018 * len ** 0.6)
        .add(up.clone().multiplyScalar(Math.sin(an) * 0.018 * len ** 0.6));
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.004, 1, 6, 1, true),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, toneMapped: false }),
      );
      const end = b.clone().add(off);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(a).normalize());
      const far = end.distanceTo(a);
      this.add(m, 0.22 + i * 0.012, (k) => {
        const head = Math.min(1, k * 2.2);
        const tail = Math.max(0, k * 2 - 0.9);
        m.scale.set(1, Math.max(0.01, (head - tail) * far), 1);
        m.position.lerpVectors(a, end, (head + tail) / 2);
        m.material.opacity = 1 - k * 0.7;
      });
    });
    // orange smoke at both ends
    const smoke = (at, size, color, n0) => {
      for (let i = 0; i < n0; i++) {
        const s = this.sprite(puff, color, at, size);
        const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5);
        v.addScaledVector(V(n), 0.5);
        const life = 0.5 + Math.random() * 0.5;
        this.add(s, life, (k, dt) => {
          s.position.addScaledVector(v, dt * (1 - k));
          s.scale.setScalar(size * (0.6 + k * 1.5));
          s.material.opacity = 0.6 * (1 - k) ** 1.5;
        });
      }
    };
    smoke(a, 0.16, '#ffb35a', 4);
    smoke(b, hit ? 0.5 : 0.26, hit ? '#ffffff' : '#f0a060', hit ? 8 : 5);
    this.specks(to, n, hit ? 26 : 12);
  }

  specks(at, n, count) {
    const m = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 6, 5),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      count,
    );
    m.frustumCulled = false;
    const M = new THREE.Matrix4();
    const c = new THREE.Color();
    const bits = Array.from({ length: count }, (_, i) => {
      m.setColorAt(i, c.set(BRIGHT[i % BRIGHT.length]).multiplyScalar(0.8));
      return {
        p: [...at],
        v: n.map((q) => q * (1 + Math.random() * 2) + (Math.random() - 0.5) * 3),
        s: 0.008 + Math.random() * 0.016,
      };
    });
    this.add(m, 0.9, (k, dt) => {
      bits.forEach((q, i) => {
        q.v[1] -= 9 * dt;
        for (let a = 0; a < 3; a++) q.p[a] += q.v[a] * dt;
        M.makeScale(q.s * (1 - k), q.s * (1 - k), q.s * (1 - k)).setPosition(...q.p);
        m.setMatrixAt(i, M);
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }

  update(dt) {
    this.list = this.list.filter((e) => {
      e.t += dt;
      if (e.t >= e.life) {
        e.obj.removeFromParent();
        if (e.obj.isMesh) e.obj.geometry.dispose();
        e.obj.material.dispose();
        return false;
      }
      e.step(e.t / e.life, dt);
      return true;
    });
  }
  clear() {
    for (const e of this.list) e.life = 0;
    this.update(0);
  }
}
