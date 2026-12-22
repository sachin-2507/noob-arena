/* global THREE */
// Hearts and kisses in the air: a kiss that leaves the hand and lands on somebody's cheek, hearts that rise and fade.
import { canvas } from './kit.js';

const V3 = THREE.Vector3;
const MAX = 56;
const PI = Math.PI;

const heart = (g, S) => {
  const c = S / 2;
  g.beginPath();
  g.moveTo(c, S * 0.9);
  g.bezierCurveTo(S * 0.02, S * 0.58, S * 0.04, S * 0.1, S * 0.31, S * 0.1);
  g.bezierCurveTo(S * 0.42, S * 0.1, c, S * 0.19, c, S * 0.27);
  g.bezierCurveTo(c, S * 0.19, S * 0.58, S * 0.1, S * 0.69, S * 0.1);
  g.bezierCurveTo(S * 0.96, S * 0.1, S * 0.98, S * 0.58, c, S * 0.9);
  g.closePath();
};
/** Two lips as lipstick leaves them: a bow above, a fuller one below, creases across. */
const lips = (g, S) => {
  const up = new Path2D(`M${0.04 * S} ${0.5 * S} C${0.2 * S} ${0.36 * S} ${0.32 * S} ${0.2 * S} ${0.41 * S} ${0.23 * S} C${0.46 * S} ${0.24 * S} ${0.48 * S} ${0.29 * S} ${0.5 * S} ${0.29 * S} C${0.52 * S} ${0.29 * S} ${0.54 * S} ${0.24 * S} ${0.59 * S} ${0.23 * S} C${0.68 * S} ${0.2 * S} ${0.8 * S} ${0.36 * S} ${0.96 * S} ${0.5 * S} C${0.78 * S} ${0.47 * S} ${0.62 * S} ${0.46 * S} ${0.5 * S} ${0.475 * S} C${0.38 * S} ${0.46 * S} ${0.22 * S} ${0.47 * S} ${0.04 * S} ${0.5 * S} Z`); // prettier-ignore
  const low = new Path2D(`M${0.06 * S} ${0.525 * S} C${0.22 * S} ${0.53 * S} ${0.38 * S} ${0.545 * S} ${0.5 * S} ${0.545 * S} C${0.62 * S} ${0.545 * S} ${0.78 * S} ${0.53 * S} ${0.94 * S} ${0.525 * S} C${0.82 * S} ${0.7 * S} ${0.66 * S} ${0.81 * S} ${0.5 * S} ${0.81 * S} C${0.34 * S} ${0.81 * S} ${0.18 * S} ${0.7 * S} ${0.06 * S} ${0.525 * S} Z`); // prettier-ignore
  return [up, low];
};
function pictures() {
  const S = 128;
  const h = canvas(S, S, (g) => {
    g.shadowColor = 'rgba(255,40,50,.7)';
    g.shadowBlur = 9;
    heart(g, S);
    const f = g.createLinearGradient(0, 10, 0, S);
    f.addColorStop(0, '#ff5a58');
    f.addColorStop(1, '#c80f24');
    g.fillStyle = f;
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,235,230,.75)';
    g.beginPath();
    g.ellipse(S * 0.29, S * 0.29, S * 0.095, S * 0.055, -0.7, 0, 7);
    g.fill();
  });
  const l = canvas(S * 2, S * 2, (g) => {
    const paths = lips(g, S * 2);
    g.fillStyle = '#d8142c';
    g.shadowColor = 'rgba(255,40,50,.8)';
    g.shadowBlur = 14;
    for (const p of paths) g.fill(p);
    g.shadowBlur = 0;
    for (const [i, p] of paths.entries()) {
      g.save();
      g.clip(p);
      for (let k = 0; k < 15; k++) {
        const x = S * 2 * (0.1 + (k / 14) * 0.8);
        const lean = (x / (S * 2) - 0.5) * 40 * (i ? -1 : 1);
        g.strokeStyle = k % 2 ? 'rgba(110,0,14,.5)' : 'rgba(255,150,140,.5)';
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(x, S * (i ? 1.04 : 0.98));
        g.quadraticCurveTo(x + lean * 0.4, S * (i ? 1.3 : 0.75), x + lean, S * (i ? 1.62 : 0.4));
        g.stroke();
      }
      g.restore();
    }
  });
  return [h, l].map((c) => {
    const t = c.isTexture ? c : new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  });
}

export class Hearts {
  constructor(scene) {
    const [h, l] = pictures();
    this.map = { heart: h, lips: l };
    this.list = Array.from({ length: MAX }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: h, transparent: true, depthWrite: false }));
      s.visible = false;
      s.renderOrder = 6;
      s.material.color.setScalar(1.25);
      scene.add(s);
      return { s, life: 0 };
    });
    this.flying = [];
    this.next = 0;
  }
  one(kind, at, size, life, v, o = {}) {
    const q = this.list[this.next++ % MAX];
    if (q.s.material.map !== this.map[kind]) q.s.material.map = this.map[kind];
    q.s.position.copy(at);
    Object.assign(q, {
      t: -(o.wait || 0),
      life,
      size,
      v: v.clone(),
      sway: o.sway ?? 0.12,
      seed: Math.random() * 9,
      path: o.path || null,
    });
    q.s.visible = false;
    return q;
  }
  /** A handful of hearts round a point. */
  burst(at, n = 8, size = 0.1, spread = 0.75) {
    const v = new V3();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2 + Math.random();
      v.set(Math.cos(a) * spread, 0.35 + Math.random() * 0.75, Math.sin(a) * spread);
      this.one('heart', at, size * (0.65 + Math.random() * 0.7), 1.1 + Math.random() * 0.8, v, {
        wait: i * 0.025,
      });
    }
  }
  /** Sends one from a point to somebody (a function that gives where they are now), hearts behind it. done: when it lands. */
  fly(kind, from, to, done, size = 0.24) {
    const a = from.clone();
    const b = to(new V3());
    const sec = 0.55 + a.distanceTo(b) * 0.17;
    const lift = 0.16 + a.distanceTo(b) * 0.07;
    const path = (k, out) => {
      to(b);
      const e = k * k * (3 - 2 * k);
      return out.lerpVectors(a, b, e).setY(out.y + Math.sin(PI * k) * lift + Math.sin(k * 15) * 0.025);
    };
    this.one(kind, a, size, sec, new V3(), { path });
    this.flying.push({ t: 0, sec, path, done, drop: 0 });
  }
  update(dt) {
    const p = new V3();
    for (const f of this.flying) {
      f.t += dt;
      f.drop -= dt;
      if (f.t < f.sec && f.drop <= 0) {
        f.drop = 0.075;
        this.one('heart', f.path(f.t / f.sec, p), 0.045 + Math.random() * 0.045, 0.75, new V3(0, 0.12, 0));
      }
      if (f.t >= f.sec) f.done?.(f.path(1, p));
    }
    this.flying = this.flying.filter((f) => f.t < f.sec);
    for (const q of this.list) {
      if (!q.life) continue;
      q.t += dt;
      const k = q.t / q.life;
      if (k >= 1) {
        q.life = 0;
        q.s.visible = false;
        continue;
      }
      if (k < 0) continue;
      q.s.visible = true;
      if (q.path) q.path(k, q.s.position);
      else {
        q.v.multiplyScalar(Math.exp(-dt * 1.9));
        q.s.position.addScaledVector(q.v, dt);
        q.s.position.y += dt * 0.16;
        q.s.position.x += Math.sin(q.t * 4 + q.seed) * q.sway * dt;
      }
      const pop = Math.min(1, q.t / 0.14);
      const beat = 1 + 0.09 * Math.sin(q.t * 11 + q.seed);
      q.s.scale.setScalar(q.size * pop * (2 - pop) * beat);
      q.s.material.rotation = Math.sin(q.t * 3 + q.seed) * 0.22;
      q.s.material.opacity = q.path ? 1 : Math.min(1, (1 - k) * 2.4);
    }
  }
  clear() {
    this.flying = [];
    for (const q of this.list) {
      q.life = 0;
      q.s.visible = false;
    }
  }
}
