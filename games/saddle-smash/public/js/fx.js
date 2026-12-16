// Particles: dust kicked up by hooves, mud, splashes in the stream, and the "pow" of a hit.

const MAX = 1400;

export class Particles {
  constructor(scene) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.alpha = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying float vA; varying vec3 vC;
        uniform float scale;
        void main(){ vA = alpha; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying vec3 vC;
        void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard;
          gl_FragColor = vec4(vC, vA * (1.0 - r) * (1.0 - r)); }`,
      transparent: true,
      depthWrite: false,
    });
    this.mat = m;
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.p = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.next = 0;
  }

  setScale(h) {
    this.mat.uniforms.scale.value = h * 0.9;
  }

  emit(x, y, z, vx, vy, vz, life, size, grow, color, alpha = 0.6, grav = 0, drag = 1.5) {
    const p = this.p[this.next];
    this.next = (this.next + 1) % MAX;
    Object.assign(p, {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      life,
      max: life,
      size,
      grow,
      r: color[0],
      g: color[1],
      b: color[2],
      a: alpha,
      grav,
      drag,
    });
  }

  dust(x, y, z, vx, vz, n, surface) {
    for (let i = 0; i < n; i++) {
      const R = Math.random;
      if (surface === 'water') {
        this.emit(
          x + (R() - 0.5) * 0.3,
          y + 0.1,
          z + (R() - 0.5) * 0.3,
          vx * 0.3 + (R() - 0.5) * 2,
          2 + R() * 2.5,
          vz * 0.3 + (R() - 0.5) * 2,
          0.7,
          0.18,
          0.15,
          [0.85, 0.93, 1],
          0.75,
          9,
          0.6,
        );
      } else if (surface === 'mud') {
        this.emit(
          x,
          y + 0.1,
          z,
          vx * 0.2 + (R() - 0.5) * 2,
          1.5 + R() * 2,
          vz * 0.2 + (R() - 0.5) * 2,
          0.6,
          0.12,
          0,
          [0.3, 0.22, 0.15],
          0.95,
          9,
          0.5,
        );
      } else {
        const c = surface === 'rough' ? [0.62, 0.6, 0.45] : [0.72, 0.6, 0.45];
        this.emit(
          x + (R() - 0.5) * 0.4,
          y + 0.1,
          z + (R() - 0.5) * 0.4,
          vx * 0.15 + (R() - 0.5) * 1.2,
          0.4 + R() * 0.8,
          vz * 0.15 + (R() - 0.5) * 1.2,
          1.1 + R() * 0.8,
          0.45,
          1.3,
          c,
          surface === 'rough' ? 0.18 : 0.32,
          -0.2,
          1.8,
        );
      }
    }
  }

  burst(x, y, z, color, n = 14, speed = 4) {
    for (let i = 0; i < n; i++) {
      const R = Math.random;
      const a = R() * Math.PI * 2,
        b = (R() - 0.3) * Math.PI;
      this.emit(
        x,
        y,
        z,
        Math.cos(a) * Math.cos(b) * speed,
        Math.sin(b) * speed + 1,
        Math.sin(a) * Math.cos(b) * speed,
        0.45 + R() * 0.25,
        0.16,
        0.1,
        color,
        1,
        6,
        2.5,
      );
    }
  }

  splash(x, y, z, n = 26) {
    for (let i = 0; i < n; i++) {
      const R = Math.random;
      const a = R() * Math.PI * 2,
        s = 1 + R() * 3;
      this.emit(
        x,
        y,
        z,
        Math.cos(a) * s,
        3 + R() * 3.5,
        Math.sin(a) * s,
        0.9,
        0.2,
        0.2,
        [0.86, 0.94, 1],
        0.8,
        9,
        0.4,
      );
    }
  }

  update(dt) {
    let n = 0;
    for (let i = 0; i < MAX; i++) {
      const p = this.p[i];
      if (p.life <= 0) {
        this.alpha[i] = 0;
        this.size[i] = 0;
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
      const f = Math.max(0, p.life / p.max);
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.col[i * 3] = p.r;
      this.col[i * 3 + 1] = p.g;
      this.col[i * 3 + 2] = p.b;
      this.size[i] = p.size;
      this.alpha[i] = p.a * Math.min(1, f * 2) * Math.min(1, (p.max - p.life) * 12);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
    return n;
  }
}
