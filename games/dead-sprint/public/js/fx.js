// What flies about in a fight: hot sparks and droplets, soft puffs (dust, smoke, blood mist, fire, frost), and what
// stays on the ground (blood, scorch marks). Each kind is one draw call, however much of it there is.
const LOW = REAL.LOW;

/** Small hard bits thrown out of a point: sparks, chips of stone, drops of blood. */
export class Sparks {
  constructor(scene) {
    this.max = LOW ? 160 : 360;
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial(),
      this.max,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.list = [];
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.p = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.d = new THREE.Vector3();
    this.z = new THREE.Vector3(0, 0, 1);
    this.c = new THREE.Color();
    this.mesh.setColorAt(0, this.c); // makes the colour buffer before the first burst
    scene.add(this.mesh);
  }
  /** o: speed, size, hot (how many times brighter than the colour), life. */
  add(pos, color, count, { speed = 1, size = 0.03, hot = 1, life = 0.5 } = {}) {
    for (let i = 0; i < count; i++) {
      if (this.list.length >= this.max) this.list.shift();
      this.list.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: (Math.random() - 0.5) * 8.5 * speed,
        vy: (0.6 + Math.random() * 4.8) * speed,
        vz: (Math.random() - 0.5) * 8.5 * speed,
        life: life * (0.6 + Math.random() * 0.7),
        size: size * (0.5 + Math.random()),
        hot,
        color,
      });
    }
  }
  update(dt) {
    if (!this.list.length && !this.mesh.count) return;
    this.list = this.list.filter((s) => (s.life -= dt) > 0);
    this.list.forEach((s, i) => {
      s.vy -= 16 * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.03, s.y + s.vy * dt);
      s.z += s.vz * dt;
      const k = Math.min(1, s.life / 0.25) * s.size;
      const v = this.d.set(s.vx, s.vy, s.vz).length();
      this.q.setFromUnitVectors(this.z, this.d.divideScalar(v || 1));
      this.m.compose(this.p.set(s.x, s.y, s.z), this.q, this.s.set(k, k, k * (1 + v * 0.55)));
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.c.set(s.color).multiplyScalar(s.hot));
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
  clear() {
    this.list.length = 0;
    this.mesh.count = 0;
  }
}

/** Soft billows that swell and fade. */
export class Puffs {
  constructor(scene) {
    const n = (this.max = LOW ? 70 : 160);
    this.list = [];
    const g = (this.geo = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
    this.k = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    g.setAttribute('position', this.pos);
    g.setAttribute('tint', this.col);
    g.setAttribute('k', this.k);
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // one pass for smoke and fire: the colour is already multiplied, alpha only hides what is behind
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { h: { value: 900 } },
      vertexShader: `attribute vec4 tint; attribute vec2 k; varying vec4 c; varying float r; uniform float h;
void main() { c = tint; r = k.y; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mv;
  gl_PointSize = min( 700.0, k.x * h * projectionMatrix[1][1] / gl_Position.w ); c *= smoothstep( 0.3, 1.4, - mv.z ); }`,
      fragmentShader: `varying vec4 c; varying float r;
float h2( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  vec2 p = gl_PointCoord - 0.5; float s = sin( r ), q = cos( r ); p = mat2( q, - s, s, q ) * p;
  float n = n2( p * 5.0 + r * 7.0 ) * 0.6 + n2( p * 12.0 + r * 3.0 ) * 0.4;
  float a = smoothstep( 0.5, 0.08, length( p ) + ( n - 0.5 ) * 0.34 );
  vec3 col = c.rgb * ( 0.72 + n * 0.56 );
  float fire = step( c.a, 0.2 );
  col = mix( col, c.rgb * ( 0.1 + 2.4 * n * n ), fire );
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor = vec4( gl_FragColor.rgb * a * min( 1.0, c.a + dot( c.rgb, vec3( 0.12 ) ) * step( c.a, 0.3 ) ), a * c.a );
}`,
    });
    this.mesh = new THREE.Points(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.onBeforeRender = (r) => {
      this.mat.uniforms.h.value = r.domElement.height;
    };
    scene.add(this.mesh);
  }
  /** o: n, size, grow, life, alpha, speed, rise, spread, hot */
  add(pos, color, o = {}) {
    const {
      n = 4,
      size = 0.4,
      grow = 2,
      life = 0.8,
      alpha = 0.5,
      speed = 1,
      rise = 0.5,
      spread = 0.1,
      hot = 1,
    } = o;
    const c = REAL.C(color, hot);
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const L = life * (0.7 + Math.random() * 0.6);
      this.list.push({
        x: pos.x + (Math.random() - 0.5) * spread,
        y: pos.y + (Math.random() - 0.5) * spread,
        z: pos.z + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * 2 * speed,
        vy: rise * (0.5 + Math.random()),
        vz: (Math.random() - 0.5) * 2 * speed,
        life: L,
        max: L,
        size: size * (0.7 + Math.random() * 0.6),
        grow,
        alpha,
        c,
        r: Math.random() * 6.28,
        w: (Math.random() - 0.5) * 1.2,
        wait: (o.delay || 0) * Math.random(),
      });
    }
  }
  update(dt) {
    if (!this.list.length && !this.geo.drawRange.count) return;
    this.list = this.list.filter((s) => (s.wait > 0 ? (s.wait -= dt) || true : (s.life -= dt) > 0));
    let i = 0;
    for (const s of this.list) {
      if (s.wait > 0) continue;
      const drag = Math.exp(-2.6 * dt);
      s.vx *= drag;
      s.vz *= drag;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.r += s.w * dt;
      const t = 1 - s.life / s.max;
      const a = Math.min(1, t * 10) * (1 - t) ** 1.4;
      this.pos.setXYZ(i, s.x, s.y, s.z);
      const k = s.alpha < 0.3 ? a : 1; // fire dims, smoke only thins
      const e = s.alpha < 0.3 ? 1 - t : 1; // and reddens as it cools
      this.col.setXYZW(i, s.c.r * k, s.c.g * k * (0.35 + 0.65 * e), s.c.b * k * e, s.alpha * a);
      this.k.setXY(i, s.size * (1 + (s.grow - 1) * Math.sqrt(t)), s.r);
      i++;
    }
    this.geo.setDrawRange(0, i);
    this.pos.needsUpdate = this.col.needsUpdate = this.k.needsUpdate = true;
  }
  clear() {
    this.list.length = 0;
    this.geo.setDrawRange(0, 0);
  }
}

/** Blood and scorch marks on the ground: the oldest make room for new ones. */
export class Marks {
  constructor(scene) {
    const draw = (seed, scorch) => (g, W) => {
      const r = REAL.rng(seed);
      g.translate(W / 2, W / 2);
      if (scorch) {
        for (let i = 0; i < 240; i++) {
          const a = r() * 6.283;
          const d = r() * r() * W * 0.42;
          const s = 6 + r() * 26 * (1 - (d / W) * 2);
          g.fillStyle = `rgba(16,13,11,${0.05 + r() * 0.12})`;
          g.beginPath();
          g.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * 1.5, s * 0.7, a, 0, 7);
          g.fill();
        }
        return;
      }
      g.fillStyle = 'rgba(58,6,4,.9)';
      const blob = (x, y, s) => {
        g.beginPath();
        for (let i = 0; i <= 26; i++) {
          const a = (i / 26) * 6.283;
          const q = s * (0.72 + 0.42 * Math.sin(a * 3 + seed) * 0.5 + r() * 0.24);
          g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
        }
        g.fill();
      };
      blob(0, 0, W * 0.2);
      blob(W * 0.09, W * 0.05, W * 0.13);
      blob(-W * 0.08, W * 0.07, W * 0.1);
      for (let i = 0; i < 70; i++) {
        const a = r() * 6.283;
        const d = W * (0.16 + r() * r() * 0.3);
        const s = 1 + r() * 5;
        g.beginPath();
        g.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * (1 + r() * 2.4), s, a, 0, 7);
        g.fill();
      }
    };
    this.kinds = ['blood', 'scorch'].map((k, i) => {
      const t = REAL.cutout(256, 256, draw(i + 3, k === 'scorch'), i ? [16, 13, 11] : [58, 6, 4]);
      const m = new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        roughness: i ? 0.95 : 0.24,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      REAL.patch(m);
      const n = i ? 10 : LOW ? 24 : 60;
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, n);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.renderOrder = -2;
      scene.add(mesh);
      return { mesh, n, next: 0 };
    });
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.up = new THREE.Vector3(0, 1, 0);
  }
  add(kind, x, y, z, size) {
    const k = this.kinds[kind === 'scorch' ? 1 : 0];
    this.q.setFromAxisAngle(this.up, Math.random() * 6.283);
    this.m.compose(
      new THREE.Vector3(x, y + 0.03 + Math.random() * 0.012, z),
      this.q,
      new THREE.Vector3(size, 1, size),
    );
    k.mesh.setMatrixAt(k.next, this.m);
    k.mesh.instanceMatrix.needsUpdate = true;
    k.next = (k.next + 1) % k.n;
    k.mesh.count = Math.max(k.mesh.count, k.next || k.n);
  }
  clear() {
    for (const k of this.kinds) k.mesh.count = k.next = 0;
  }
}
