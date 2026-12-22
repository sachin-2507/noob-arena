// What the race throws up: dust that drifts and thins, clods of earth and turf flung back by the hooves, mud, water
// that breaks into drops and rings, straw and twigs from a fence someone hit.
const { LOW } = REAL;
const PI = Math.PI;
const R = Math.random;
const MAX = LOW ? 420 : 1100;
const LUMPS = LOW ? 70 : 220;
const RINGS = LOW ? 10 : 26;

// linear colours, as lit by an afternoon sun
const EARTH = [0.36, 0.25, 0.155];
const CHAFF = [0.42, 0.36, 0.22];
const MUD = [0.075, 0.05, 0.033];
const SPRAY = [0.72, 0.8, 0.86];

/** Four different puffs of smoke and one round drop, side by side. */
const sheet = () => {
  const n = 128;
  const { cloud, blob, at } = REAL.noise;
  const c = document.createElement('canvas');
  c.width = n * 4;
  c.height = n;
  const g = c.getContext('2d');
  const d = g.createImageData(n * 4, n);
  const [A, B] = [cloud(), blob()];
  for (let k = 0; k < 4; k++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const [u, v] = [(x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5];
        const r = Math.hypot(u, v) * 2;
        const m = at(A, x * 2 + k * 97, y * 2 + k * 41) * 0.6 + at(B, x * 3 + k * 31, y * 3) * 0.4;
        const a =
          k < 3
            ? Math.max(0, 1 - r - (m - 0.5) * 1.1) ** 1.25 * Math.max(0, 1 - r) ** 0.35
            : r < 0.8
              ? 1
              : Math.max(0, (1 - r) * 5);
        const i = (y * n * 4 + k * n + x) * 4;
        // lit from above
        const l = k < 3 ? 0.72 + (0.5 - v) * 0.36 + (m - 0.5) * 0.3 : 0.8 + (0.5 - v) * 0.5;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.min(255, l * 235);
        d.data[i + 3] = Math.min(1, a * 1.5) * 255;
      }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
};

export class Particles {
  constructor(scene, ground = () => 0) {
    this.ground = ground;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 4);
    this.look = new Float32Array(MAX * 3); // size, turn, which picture
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('aLook', new THREE.BufferAttribute(this.look, 3));
    const m = (this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 600 }, map: { value: sheet() } },
      vertexShader: `attribute vec4 aCol; attribute vec3 aLook; varying vec4 vC; varying vec2 vT; uniform float scale;
void main() { vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vC = aCol; vT = aLook.yz;
  // (a puff right in front of the eye would fill the screen)
  vC.a *= smoothstep( 0.5, 2.2, - mv.z );
  gl_PointSize = min( 420.0, aLook.x * scale / max( 0.5, - mv.z ) ); gl_Position = projectionMatrix * mv; if ( aCol.a <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
      fragmentShader: `varying vec4 vC; varying vec2 vT; uniform sampler2D map;
#include <common>
void main() { vec2 p = gl_PointCoord - 0.5; float c = cos( vT.x ), s = sin( vT.x ); p = vec2( p.x * c - p.y * s, p.x * s + p.y * c ) + 0.5;
  if ( p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ) discard;
  vec4 t = texture2D( map, vec2( ( vT.y + clamp( p.x, 0.02, 0.98 ) ) * 0.25, 1.0 - p.y ) );
  gl_FragColor = vec4( vC.rgb * t.r * 1.15, vC.a * t.a );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
      transparent: true,
      depthWrite: false,
    }));
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.p = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.next = 0;

    /* clods, splinters and stalks: solid, they fall, bounce and lie */
    const lump = REAL.rock(7, 6);
    this.lumpM = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.5 });
    this.lumps = new THREE.InstancedMesh(lump, this.lumpM, LUMPS);
    this.lumps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lumps.frustumCulled = false;
    this.lumps.castShadow = !LOW;
    this.lumps.setColorAt(0, new THREE.Color(1, 1, 1));
    this.q = Array.from({ length: LUMPS }, () => ({
      life: 0,
      x: 0,
      y: -99,
      z: 0,
      sx: 0,
      sy: 0,
      sz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
    }));
    this.nextL = 0;
    scene.add(this.lumps);

    /* rings that spread on the water */
    const rg = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2);
    this.ringM = new THREE.MeshBasicMaterial({
      map: REAL.canvas(128, 128, (c, w) => {
        for (const [r, a, l] of [
          [0.86, 0.75, 5],
          [0.62, 0.45, 4],
          [0.4, 0.25, 3],
        ]) {
          c.strokeStyle = `rgba(255,255,255,${a})`;
          c.lineWidth = l;
          c.filter = 'blur(1.5px)';
          c.beginPath();
          c.arc(w / 2, w / 2, (w / 2) * r, 0, 7);
          c.stroke();
        }
      }),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.rings = new THREE.InstancedMesh(rg, this.ringM, RINGS);
    this.rings.frustumCulled = false;
    this.rings.renderOrder = 4;
    this.rings.setColorAt(0, new THREE.Color(1, 1, 1));
    this.o = Array.from({ length: RINGS }, () => ({ life: 0 }));
    this.nextR = 0;
    scene.add(this.rings);
    this.M = new THREE.Matrix4();
    this.E = new THREE.Euler();
    this.Q = new THREE.Quaternion();
    this.V = new THREE.Vector3();
    this.W = new THREE.Vector3();
    this.K = new THREE.Color();
    this.update(0);
  }

  setScale(h) {
    this.mat.uniforms.scale.value = h * 0.9;
  }

  emit(
    x,
    y,
    z,
    vx,
    vy,
    vz,
    life,
    size,
    grow,
    color,
    alpha = 0.6,
    grav = 0,
    drag = 1.5,
    kind = (R() * 3) | 0,
  ) {
    const p = this.p[this.next];
    this.next = (this.next + 1) % MAX;
    Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, size, grow, a: alpha, grav, drag, kind });
    const k = 0.85 + R() * 0.3;
    p.r = color[0] * k;
    p.g = color[1] * k;
    p.b = color[2] * k;
    p.turn = R() * 6.28;
    p.spin = kind === 3 ? 0 : (R() - 0.5) * 1.1;
  }
  lump(x, y, z, vx, vy, vz, sx, sy, sz, color, life = 1.6) {
    const q = this.q[this.nextL];
    const k = 0.7 + R() * 0.6;
    this.lumps.setColorAt(this.nextL, this.K.setRGB(color[0] * k, color[1] * k, color[2] * k));
    this.lumps.instanceColor.needsUpdate = true;
    this.nextL = (this.nextL + 1) % LUMPS;
    Object.assign(q, {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      sx,
      sy,
      sz,
      life,
      rx: R() * 6,
      ry: R() * 6,
      rz: R() * 6,
      wx: (R() - 0.5) * 22,
      wz: (R() - 0.5) * 22,
      lie: false,
    });
  }
  ring(x, y, z, size = 1, color = 0.5) {
    const o = this.o[this.nextR];
    this.nextR = (this.nextR + 1) % RINGS;
    Object.assign(o, { x, y, z, size, life: 1, c: color });
  }

  /** A hoof coming down at x, y, z, the horse going vx, vz; n: how hard. */
  dust(x, y, z, vx, vz, n, surface) {
    const v = Math.hypot(vx, vz);
    const [fx, fz] = v > 0.5 ? [vx / v, vz / v] : [0, 0];
    if (surface === 'water') {
      this.ring(x, y, z, 0.7 + R() * 0.5, 0.35);
      for (let i = 0; i < n * 4; i++) {
        const a = R() * 6.28;
        const s = 0.6 + R() * 2.2;
        this.emit(
          x,
          y + 0.03,
          z,
          vx * 0.35 + Math.cos(a) * s,
          1.4 + R() * 3.4,
          vz * 0.35 + Math.sin(a) * s,
          0.75,
          0.025 + R() * 0.045,
          0,
          SPRAY,
          0.85,
          9.8,
          0.4,
          3,
        );
      }
      for (let i = 0; i < n; i++)
        this.emit(
          x,
          y + 0.1,
          z,
          vx * 0.3 + (R() - 0.5) * 1.5,
          1.2 + R() * 1.6,
          vz * 0.3 + (R() - 0.5) * 1.5,
          0.5,
          0.25,
          1.4,
          SPRAY,
          0.3,
          5,
          2,
        );
      return;
    }
    if (surface === 'mud') {
      for (let i = 0; i < n * 3; i++)
        this.emit(
          x,
          y + 0.05,
          z,
          -fx * R() * 2 + vx * 0.2 + (R() - 0.5) * 2.4,
          1.2 + R() * 2.6,
          -fz * R() * 2 + vz * 0.2 + (R() - 0.5) * 2.4,
          0.7,
          0.03 + R() * 0.05,
          0,
          MUD,
          0.95,
          9.8,
          0.4,
          3,
        );
      for (let i = 0; i < n; i++) {
        const s = 0.025 + R() * 0.05;
        this.lump(
          x,
          y + 0.05,
          z,
          vx * 0.15 - fx * R() * 2.5 + (R() - 0.5) * 2,
          1.5 + R() * 2.6,
          vz * 0.15 - fz * R() * 2.5 + (R() - 0.5) * 2,
          s,
          s * 0.7,
          s,
          MUD,
        );
      }
      return;
    }
    const turf = surface === 'rough';
    const c = turf ? CHAFF : EARTH;
    for (let i = 0; i < n; i++)
      this.emit(
        x + (R() - 0.5) * 0.3,
        y + 0.08,
        z + (R() - 0.5) * 0.3,
        vx * 0.12 + (R() - 0.5) * 0.9,
        0.25 + R() * 0.6,
        vz * 0.12 + (R() - 0.5) * 0.9,
        1.3 + R() * 1.1,
        0.35 + R() * 0.2,
        1.1 + v * 0.05,
        c,
        (turf ? 0.07 : 0.2) + R() * 0.08,
        -0.1,
        1.6,
      );
    // a galloping hoof digs in and throws what it tears loose out behind
    if (v > 9)
      for (let i = 0; i < (LOW ? 1 : n); i++) {
        if (R() < 0.35) continue;
        const s = 0.018 + R() ** 2 * 0.06;
        this.lump(
          x,
          y + 0.04,
          z,
          vx * 0.22 - fx * R() * 3 + (R() - 0.5) * 2.2,
          1.6 + R() * 3,
          vz * 0.22 - fz * R() * 3 + (R() - 0.5) * 2.2,
          s,
          s * 0.7,
          s * 1.1,
          turf && R() < 0.55 ? [0.1, 0.15, 0.035] : [0.15, 0.098, 0.06],
        );
      }
  }

  /** A blow landing: dust knocked out of cloth. */
  burst(x, y, z, n = 14, speed = 2.4) {
    for (let i = 0; i < n; i++) {
      const a = R() * PI * 2;
      const b = (R() - 0.35) * PI * 0.8;
      const s = speed * (0.4 + R());
      this.emit(
        x,
        y,
        z,
        Math.cos(a) * Math.cos(b) * s,
        Math.sin(b) * s + 0.4,
        Math.sin(a) * Math.cos(b) * s,
        0.5 + R() * 0.5,
        0.12 + R() * 0.1,
        0.9,
        [0.6, 0.52, 0.42],
        0.34,
        0.6,
        3.4,
      );
    }
  }

  /** Bits of a fence: kind 'hay', 'hedge', 'log' or 'poles'; w along it (its left), at a height up to h. */
  bits(kind, x, y, z, vx, vz, h) {
    const n = LOW ? 12 : 34;
    if (kind === 'poles') return this.dust(x, y, z, vx, vz, 3, 'dirt');
    for (let i = 0; i < n; i++) {
      const long = 0.05 + R() * 0.2;
      const c =
        kind === 'hay'
          ? [0.52, 0.4, 0.16]
          : kind === 'hedge'
            ? R() < 0.35
              ? [0.05, 0.09, 0.03]
              : [0.2, 0.12, 0.07]
            : [0.16, 0.11, 0.075];
      this.lump(
        x + (R() - 0.5) * 1.2,
        y + h * (0.4 + R() * 0.7),
        z + (R() - 0.5) * 1.2,
        vx * (0.15 + R() * 0.45) + (R() - 0.5) * 2.4,
        0.8 + R() * 2.8,
        vz * (0.15 + R() * 0.45) + (R() - 0.5) * 2.4,
        0.007,
        0.007,
        long,
        c,
        2.6,
      );
    }
    for (let i = 0; i < 5; i++)
      this.emit(
        x + (R() - 0.5),
        y + h * 0.8,
        z + (R() - 0.5),
        vx * 0.2,
        0.5,
        vz * 0.2,
        1,
        0.4,
        1.2,
        kind === 'hay' ? [0.6, 0.5, 0.3] : EARTH,
        0.2,
        0,
        2,
      );
  }

  splash(x, y, z, n = 26) {
    this.ring(x, y, z, 2.2, 0.6);
    this.ring(x, y, z, 1.4, 0.6);
    for (let i = 0; i < n * 2; i++) {
      const a = R() * PI * 2;
      const s = 0.6 + R() * 3;
      this.emit(
        x,
        y,
        z,
        Math.cos(a) * s,
        2.4 + R() * 3.6,
        Math.sin(a) * s,
        1,
        0.03 + R() * 0.06,
        0,
        SPRAY,
        0.9,
        9.8,
        0.35,
        3,
      );
    }
    for (let i = 0; i < 8; i++)
      this.emit(
        x,
        y + 0.2,
        z,
        (R() - 0.5) * 3,
        1 + R() * 2,
        (R() - 0.5) * 3,
        0.7,
        0.4,
        1.8,
        SPRAY,
        0.35,
        4,
        2,
      );
  }

  clear() {
    for (const p of this.p) p.life = 0;
    for (const q of this.q) q.life = 0;
    for (const o of this.o) o.life = 0;
  }

  update(dt) {
    let n = 0;
    for (let i = 0; i < MAX; i++) {
      const p = this.p[i];
      if (p.life <= 0) {
        this.col[i * 4 + 3] = 0;
        continue;
      }
      n++;
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.size += p.grow * dt;
      p.turn += p.spin * dt;
      const f = Math.max(0, p.life / p.max);
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.col[i * 4] = p.r;
      this.col[i * 4 + 1] = p.g;
      this.col[i * 4 + 2] = p.b;
      this.col[i * 4 + 3] =
        p.a * (p.kind === 3 ? Math.min(1, f * 4) : f * Math.sqrt(f)) * Math.min(1, (p.max - p.life) * 14);
      this.look[i * 3] = p.size;
      this.look[i * 3 + 1] = p.turn;
      this.look[i * 3 + 2] = p.kind;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.aCol.needsUpdate = a.aLook.needsUpdate = true;
    this.points.visible = n > 0;

    let any = false;
    for (let i = 0; i < LUMPS; i++) {
      const q = this.q[i];
      if (q.life > -1) {
        any = true;
        q.life -= dt;
        if (!q.lie) {
          q.vy -= 9.8 * dt;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.z += q.vz * dt;
          q.rx += q.wx * dt;
          q.rz += q.wz * dt;
          const fl = this.ground(q.x, q.z) + 0.045;
          if (q.y < fl && q.vy < 0) {
            q.y = fl;
            if (q.vy < -1.6) {
              q.vy *= -0.3;
              q.vx *= 0.45;
              q.vz *= 0.45;
              q.wx *= 0.4;
              q.wz *= 0.4;
            } else q.lie = true;
          }
        }
        // sinks away at the end
        const s = q.life > 0 ? 1 : Math.max(0, 1 + q.life);
        this.M.compose(
          this.V.set(q.x, q.y, q.z),
          this.Q.setFromEuler(this.E.set(q.rx, q.ry, q.rz)),
          this.W.set(q.sx * s, q.sy * s, q.sz * s),
        );
        if (q.life <= -1) this.M.makeScale(0, 0, 0);
        this.lumps.setMatrixAt(i, this.M);
      } else if (dt === 0) this.lumps.setMatrixAt(i, this.M.makeScale(0, 0, 0));
    }
    if (any || dt === 0) this.lumps.instanceMatrix.needsUpdate = true;
    this.lumps.visible = any;

    any = false;
    for (let i = 0; i < RINGS; i++) {
      const o = this.o[i];
      if (o.life > 0) {
        any = true;
        o.life -= dt * 0.9;
        const f = 1 - Math.max(0, o.life);
        const s = o.size * (0.12 + f * 1.1);
        this.rings.setMatrixAt(
          i,
          this.M.compose(this.V.set(o.x, o.y + 0.02, o.z), this.Q.identity(), this.W.set(s, 1, s)),
        );
        const c = o.c * (1 - f) ** 1.5;
        this.rings.setColorAt(i, this.K.setRGB(c, c, c));
      } else this.rings.setMatrixAt(i, this.M.makeScale(0, 0, 0));
    }
    this.rings.visible = any;
    this.rings.instanceMatrix.needsUpdate = this.rings.instanceColor.needsUpdate = true;
    return n;
  }
}
