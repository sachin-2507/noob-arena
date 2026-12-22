/* What flies about in a fight: hot sparks, flame and dust, splintered wood and torn steel, lightning, shock rings,
   cracks in the paving, damage numbers and camera shake. */

const FX = { shake: 0, hitstop: 0, slow: 0, slowScale: 1, fov: 0 };

/* ---------------- sparks: small hot bits that streak along the way they fly ---------------- */
const sparkBits = (() => {
  const max = HQ ? 420 : 170;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), max);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const list = [];
  const [m, q, p, s, d, z, c] = [
    new THREE.Matrix4(),
    new THREE.Quaternion(),
    new V3(),
    new V3(),
    new V3(),
    new V3(0, 0, 1),
    new THREE.Color(),
  ];
  mesh.setColorAt(0, c);
  scene.add(mesh);
  return {
    list,
    add(o) {
      if (list.length >= max) list.shift();
      list.push(o);
    },
    update(dt) {
      if (!list.length && !mesh.count) return;
      let n = 0;
      for (const o of list) {
        o.life -= dt;
        if (o.life <= 0) continue;
        list[n++] = o;
      }
      list.length = n;
      list.forEach((o, i) => {
        const k = Math.exp(-1.4 * dt);
        o.vx *= k;
        o.vz *= k;
        o.vy = o.vy * k - 17 * dt;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.z += o.vz * dt;
        if (o.y < 0.02) {
          o.y = 0.02;
          o.vy *= -0.35;
        }
        const v = d.set(o.vx, o.vy, o.vz).length();
        const w = o.size * Math.min(1, o.life / (o.max * 0.5));
        q.setFromUnitVectors(z, d.divideScalar(v || 1));
        m.compose(p.set(o.x, o.y, o.z), q, s.set(w * 0.42, w * 0.42, w * (0.6 + v * 0.62)));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.copy(o.c).multiplyScalar(0.35 + 0.65 * (o.life / o.max)));
      });
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    },
  };
})();
const HOT = {};
const hot = (color, k = 4) => (HOT[color + k] ||= REAL.C(color, k));
/** A burst of sparks at p. */
function sparks(p, color, n = 12, speed = 7, size = 0.12, life = 0.45) {
  n = HQ ? n : Math.ceil(n * 0.55);
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const u = rand(-0.3, 1);
    const s = speed * rand(0.35, 1.15);
    const r = Math.sqrt(1 - u * u);
    const L = life * rand(0.5, 1.3);
    sparkBits.add({
      x: p.x,
      y: p.y,
      z: p.z,
      vx: Math.cos(a) * s * r,
      vy: u * s + 2,
      vz: Math.sin(a) * s * r,
      size: size * rand(0.12, 0.32),
      life: L,
      max: L,
      c: hot(Array.isArray(color) ? pick(color) : color),
    });
  }
}

/* ---------------- soft billows: dust, smoke, flame ---------------- */
const puffs = (() => {
  const max = HQ ? 260 : 100;
  const list = [];
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(max * 4), 4);
  const kk = new THREE.BufferAttribute(new Float32Array(max * 2), 2);
  g.setAttribute('position', pos);
  g.setAttribute('tint', col);
  g.setAttribute('k', kk);
  g.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // smoke and fire in one go: the colour is multiplied already, alpha only hides what is behind
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { h: { value: 900 } },
    vertexShader: `attribute vec4 tint; attribute vec2 k; varying vec4 c; varying vec3 lift; varying float r; uniform float h;
void main() { c = tint; r = k.y; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mv;
  lift = vec3( position.y, k.x * 2.0 * viewMatrix[1][1], k.x ); // so that it thins out where it meets the ground
  gl_PointSize = min( 700.0, k.x * h * projectionMatrix[1][1] / gl_Position.w ); c *= smoothstep( 0.4, 2.2, - mv.z );
  vec4 near = projectionMatrix * vec4( mv.xyz * max( 0.3, 1.0 - k.x / length( mv.xyz ) ), 1.0 ); gl_Position.z = near.z / near.w * gl_Position.w; }`,
    fragmentShader: `varying vec4 c; varying vec3 lift; varying float r;
float h2( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  vec2 p = gl_PointCoord - 0.5; float s = sin( r ), q = cos( r ); p = mat2( q, - s, s, q ) * p;
  float n = n2( p * 5.0 + r * 7.0 ) * 0.6 + n2( p * 12.0 + r * 3.0 ) * 0.4;
  float a = smoothstep( 0.5, 0.08, length( p ) + ( n - 0.5 ) * 0.34 );
  a *= smoothstep( - 0.35 * lift.z, 0.45 * lift.z, lift.x + ( 0.5 - gl_PointCoord.y ) * lift.y );
  float fire = step( c.a, 0.2 );
  vec3 col = mix( c.rgb * ( 0.7 + n * 0.45 - gl_PointCoord.y * 0.35 + 0.15 ), c.rgb * ( 0.1 + 2.4 * n * n ), fire );
  gl_FragColor = vec4( col, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor = vec4( gl_FragColor.rgb * a * min( 1.0, c.a + dot( c.rgb, vec3( 0.12 ) ) * fire ), a * c.a );
}`,
  });
  const mesh = new THREE.Points(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  const size = new THREE.Vector2();
  mesh.onBeforeRender = (r) => {
    const t = r.getRenderTarget();
    mat.uniforms.h.value = t ? t.height : r.getDrawingBufferSize(size).y;
  };
  scene.add(mesh);
  return {
    list,
    /** o: n, size, grow, life, alpha (under 0.2: it burns), speed, rise, spread, hot, delay, vx, vz */
    add(p, color, o = {}) {
      const {
        n = 4,
        size: S = 0.4,
        grow = 2,
        life = 0.8,
        alpha = 0.5,
        speed = 1,
        rise = 0.5,
        spread = 0.1,
      } = o;
      const c = hot(color, o.hot ?? 1);
      for (let i = 0; i < (HQ ? n : Math.ceil(n * 0.5)); i++) {
        if (list.length >= max) list.shift();
        const L = life * rand(0.7, 1.3);
        list.push({
          x: p.x + rand(-0.5, 0.5) * spread,
          y: p.y + rand(-0.5, 0.5) * spread,
          z: p.z + rand(-0.5, 0.5) * spread,
          vx: (o.vx || 0) + rand(-1, 1) * speed,
          vy: rise * rand(0.5, 1.5),
          vz: (o.vz || 0) + rand(-1, 1) * speed,
          life: L,
          max: L,
          size: S * rand(0.7, 1.3),
          grow,
          alpha,
          c,
          r: rand(0, 6.28),
          w: rand(-0.6, 0.6),
          wait: (o.delay || 0) * Math.random(),
        });
      }
    },
    update(dt) {
      if (!list.length && !g.drawRange.count) return;
      let n = 0;
      for (const s of list) {
        if (s.wait > 0) s.wait -= dt;
        else s.life -= dt;
        if (s.life > 0) list[n++] = s;
      }
      list.length = n;
      let i = 0;
      const drag = Math.exp(-2.6 * dt);
      for (const s of list) {
        if (s.wait > 0) continue;
        s.vx *= drag;
        s.vz *= drag;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.r += s.w * dt;
        const t = 1 - s.life / s.max;
        const a = Math.min(1, t * 10) * (1 - t) ** 1.4;
        const fire = s.alpha < 0.2;
        const k = fire ? a : 1; // fire dims, smoke only thins
        const e = fire ? 1 - t : 1; // and reddens as it cools
        pos.setXYZ(i, s.x, s.y, s.z);
        col.setXYZW(i, s.c.r * k, s.c.g * k * (0.35 + 0.65 * e), s.c.b * k * e, s.alpha * a);
        kk.setXY(i, s.size * (1 + (s.grow - 1) * Math.sqrt(t)), s.r);
        i++;
      }
      g.setDrawRange(0, i);
      pos.needsUpdate = col.needsUpdate = kk.needsUpdate = true;
    },
    clear() {
      list.length = 0;
      g.setDrawRange(0, 0);
    },
  };
})();
/** A ring of dust off the ground at p: landings, dodges, falls. */
function dust(p, n = 6, size = 1) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
    const v = rand(1.6, 3.8) * size;
    puffs.add(
      { x: p.x + Math.cos(a) * 0.35 * size, y: 0.16 * size, z: p.z + Math.sin(a) * 0.35 * size },
      '#a3937f',
      {
        n: 1,
        size: 0.55 * size,
        grow: 3,
        life: 0.95,
        alpha: 0.3,
        speed: 0.3,
        rise: 0.5,
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
      },
    );
  }
}
/** Flame that billows up and goes out in smoke. */
function fire(p, size = 1, n = 6) {
  puffs.add(p, '#ff7a1e', {
    n,
    size: 0.5 * size,
    grow: 2.4,
    life: 0.42,
    alpha: 0.1,
    speed: 1.6 * size,
    rise: 2.4 * size,
    spread: 0.5 * size,
    hot: 5,
  });
  puffs.add(p, '#3a332e', {
    n: Math.ceil(n / 2),
    size: 0.6 * size,
    grow: 3.2,
    life: 1.3,
    alpha: 0.42,
    speed: 0.8 * size,
    rise: 1.6 * size,
    spread: 0.5 * size,
    delay: 0.25,
  });
}

/** Something blows up: light, fire, smoke, sparks and a mark on the ground. */
function blast(p, size = 1) {
  flash(p, '#ffb469', 2.4 * size, 0.28);
  fire(p, 1.5 * size, 9);
  sparks(p, ['#ffb04a', '#ff6a1e', '#fff0c8'], 26, 11 * Math.sqrt(size), 0.15, 0.6);
  dust(p, 9, 1.2 * size);
  scorch(p, 1.8 * size, 0.7);
}

/* ---------------- broken pieces: torn plate, bolts and springs, splintered boards ---------------- */
const pieces = (kind, n, geo, mat) => {
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.castShadow = HQ;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.setColorAt(0, new THREE.Color());
  scene.add(mesh);
  return { kind, mesh, max: n, list: [] };
};
const shard = (() => {
  // a bent, torn plate
  const g = new THREE.BoxGeometry(1, 0.1, 0.7, 3, 1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(
      i,
      x + Math.sin(z * 9) * 0.08,
      y + x * x * 0.7 + Math.sin(z * 5 + x * 3) * 0.06,
      z + Math.sin(x * 11) * 0.1,
    );
  }
  const q = g.toNonIndexed();
  q.computeVertexNormals();
  return q;
})();
const bolt = new THREE.CylinderGeometry(0.28, 0.28, 1, 6).rotateZ(Math.PI / 2);
const BITS = [
  pieces('plate', HQ ? 90 : 40, shard, REAL.vm('steel', { rough: 0.55, metal: 0.55, tile: 0.4 })),
  pieces('bolt', HQ ? 90 : 36, bolt, REAL.vm('steel', { rough: 0.4, metal: 0.9, tile: 0.4 })),
  pieces(
    'board',
    HQ ? 60 : 30,
    new THREE.BoxGeometry(1, 0.12, 0.2),
    REAL.vm('wood', { tile: 0.8, macro: 0.2 }),
  ),
];
// (these surfaces take their colour from the pieces, not from corners the shapes do not have)
for (const b of BITS) {
  const n = b.mesh.geometry.attributes.position.count;
  b.mesh.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
}
function throwBit(b, p, v, size, color, life) {
  if (b.list.length >= b.max) b.list.shift();
  b.list.push({
    p: new V3(p.x, p.y, p.z),
    v,
    s: size,
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), 0)),
    w: new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
    a: rand(6, 20),
    life,
    c: REAL.C(color),
  });
}
/** Bits of a robot flying apart. */
function scrap(p, colors, n = 10) {
  n = HQ ? n : Math.ceil(n * 0.5);
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(2, 8.5);
    const v = new V3(Math.cos(a) * s, rand(3.5, 10), Math.sin(a) * s);
    if (i % 5 < 2)
      throwBit(
        BITS[1],
        p,
        v,
        new V3(rand(0.05, 0.1), rand(0.05, 0.08), rand(0.05, 0.08)),
        '#a8a49c',
        rand(2.4, 4.5),
      );
    else {
      const k = rand(0.09, 0.26);
      throwBit(BITS[0], p, v, new V3(k, k, k * rand(0.6, 1.2)), pick(colors), rand(2.4, 4.5));
    }
  }
}
/** A crate coming to pieces. */
function boards(p, n = 14, dir = 0) {
  for (let i = 0; i < n; i++) {
    const a = dir + rand(-1.5, 1.5);
    const s = rand(1.5, 6);
    throwBit(
      BITS[2],
      { x: p.x + rand(-0.5, 0.5), y: rand(0.2, 1.2), z: p.z + rand(-0.5, 0.5) },
      new V3(Math.sin(a) * s, rand(2, 7), Math.cos(a) * s),
      new V3(rand(0.3, 1.1), rand(0.35, 0.5), rand(0.5, 0.9)),
      pick(['#a07d50', '#8a6a42', '#b08c5c']),
      rand(3, 5),
    );
  }
}
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new V3(),
  _v = new V3();
function updateBits(b, dt) {
  const L = b.list;
  if (!L.length && !b.mesh.count) return;
  let n = 0;
  for (const o of L) if ((o.life -= dt) > 0) L[n++] = o;
  L.length = n;
  L.forEach((o, i) => {
    const lie = Math.min(o.s.y, 0.1) * 0.5 + 0.01;
    if (!o.still) {
      o.v.y -= 24 * dt;
      o.p.addScaledVector(o.v, dt);
      o.q.premultiply(_q.setFromAxisAngle(o.w, o.a * dt));
      if (o.p.y < lie) {
        o.p.y = lie;
        if (o.v.y < -2) {
          o.v.y *= -0.34;
          o.v.x *= 0.6;
          o.v.z *= 0.6;
          o.a *= 0.5;
        } else {
          // comes to rest flat on the ground
          o.still = true;
          _v.set(0, 1, 0).applyQuaternion(o.q);
          o.q.premultiply(_q.setFromUnitVectors(_v, _s.set(0, _v.y < 0 ? -1 : 1, 0)));
        }
      }
    }
    const k = Math.min(1, o.life * 2);
    _m.compose(o.p, o.q, _s.copy(o.s).multiplyScalar(k));
    b.mesh.setMatrixAt(i, _m);
    b.mesh.setColorAt(i, o.c);
  });
  b.mesh.count = n;
  b.mesh.instanceMatrix.needsUpdate = true;
  if (b.mesh.instanceColor) b.mesh.instanceColor.needsUpdate = true;
}

/* ---------------- light: flashes, shock rings, lightning ---------------- */
const softTex = REAL.canvas(128, 128, (g, W) => {
  const l = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
  for (const [t, a] of [
    [0, 1],
    [0.16, 0.62],
    [0.4, 0.2],
    [0.7, 0.05],
    [1, 0],
  ])
    l.addColorStop(t, `rgba(255,255,255,${a})`);
  g.fillStyle = l;
  g.fillRect(0, 0, W, W);
});
// one lamp that jumps to wherever something bright happens
const blaze = new THREE.PointLight(0xffffff, 0, 16, 1.6);
scene.add(blaze);
let blazeK = 0;
const shapes = [];
const POOL = { ring: [], flash: [], beam: [] };
const NOISE = `float h2( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }`;
const flatQuad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
function shapeOf(kind, make) {
  const m = POOL[kind].pop() || make();
  m.visible = true;
  scene.add(m);
  return m;
}
const glowing = (o) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    ...o,
  });
const ringMesh = () => {
  const q = new THREE.Mesh(
    flatQuad,
    glowing({
      uniforms: {
        c: { value: new THREE.Color() },
        k: { value: 0 },
        w: { value: 0.1 },
        s: { value: 0 },
        R: { value: 1 },
      },
      vertexShader:
        'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec2 p; uniform vec3 c; uniform float k, w, s, R; ${NOISE}
void main() {
  float r = length( p ); if ( r > 1.0 ) discard;
  float a = atan( p.y, p.x );
  float n = n2( vec2( a * 5.0 + s, r * R * 1.4 - k * 6.0 ) ) * 0.6 + n2( p * R * 2.6 + s ) * 0.4;
  float e = 0.965 - ( n - 0.3 ) * 0.07;
  float front = smoothstep( e, e - 0.018, r ) * smoothstep( e - w, e, r );
  float wake = smoothstep( e - w * 4.0, e, r ) * smoothstep( e, e - 0.02, r ) * n * n * 0.4;
  gl_FragColor = vec4( c * ( front * front * ( 0.45 + n ) * 2.0 + wake ) * ( 1.0 - k ) * ( 1.0 - k * 0.4 ), 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
    }),
  );
  q.renderOrder = 6;
  q.frustumCulled = false;
  return q;
};
function ringAt(p, color, r, y, thick) {
  const m = shapeOf('ring', ringMesh);
  const u = m.material.uniforms;
  u.c.value.copy(REAL.C(color, 2.2));
  u.w.value = thick ? 0.11 : 0.06;
  u.s.value = rand(0, 50);
  u.R.value = r;
  u.k.value = 0;
  m.position.set(p.x, y, p.z);
  m.scale.set(0.4, 1, 0.4);
  return m;
}
/** A shock ring that runs out over the ground, torn at the edges. */
function ring(p, color, r1, dur = 0.5, y = 0.06, thick = false) {
  shapes.push({ m: ringAt(p, color, r1, y, thick), t: 0, dur, kind: 'ring', r0: 0.4, r1 });
}
/** The wave a Titan's foot sends through the paving. at(r): how far it has got; end(): gone. */
function shockwave(p, max) {
  const m = ringAt(p, '#ff9a4a', max, 0.09, false);
  let done = 1.5;
  return {
    at(r) {
      m.scale.set(r, 1, r);
      m.material.uniforms.k.value = (r / max) * 0.55;
      m.material.uniforms.w.value = Math.min(0.3, 1.1 / r);
      // slabs heave and dust jumps along its front
      while (done < r) {
        done += HQ ? 0.32 : 0.7;
        for (let i = 0; i < (HQ ? 3 : 2); i++) {
          const a = rand(0, 6.283);
          const q = { x: p.x + Math.cos(a) * done, y: 0.15, z: p.z + Math.sin(a) * done };
          if (Math.abs(q.x) > 41 || Math.abs(q.z) > 41) continue;
          puffs.add(q, '#a3937f', {
            n: 1,
            size: 0.9,
            grow: 2.3,
            life: 0.8,
            alpha: 0.32,
            speed: 0.4,
            rise: 1.8,
          });
          if (Math.random() < 0.6)
            throwBit(
              BITS[0],
              q,
              new V3(Math.cos(a) * 2, rand(3, 6.5), Math.sin(a) * 2),
              new V3(rand(0.12, 0.4), 0.4, rand(0.15, 0.4)),
              '#8f8678',
              1.4,
            );
        }
      }
    },
    end() {
      scene.remove(m);
      POOL.ring.push(m);
    },
  };
}
/** A burst of light, and what it throws on everything near. */
function flash(p, color, r = 2, dur = 0.25) {
  const m = shapeOf('flash', () => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    s.renderOrder = 9;
    return s;
  });
  m.material.color.copy(REAL.C(color, 2.6));
  m.material.rotation = rand(0, 6);
  m.position.copy(p);
  shapes.push({ m, t: 0, dur, kind: 'flash', r0: r * 0.9, r1: r * 2.5 });
  if (r * 2 > blazeK || blazeK < 0.4) {
    blaze.color.copy(REAL.C(color));
    blaze.position.set(p.x, Math.max(1, p.y) + 0.6, p.z);
    blaze.distance = 4 + r * 2.4;
    blazeK = Math.min(16, r * 3);
  }
}
/** Lightning from a to b: a jagged bolt with side branches, struck anew several times while it lasts. */
function beam(a, b, color, w = 0.5, dur = 0.35) {
  const N = 26;
  const m = shapeOf('beam', () => {
    const g = new THREE.BufferGeometry();
    const arms = HQ ? 5 : 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3 * arms), 3));
    const uv = [];
    const idx = [];
    for (let k = 0; k < arms; k++)
      for (let i = 0; i < N; i++) {
        uv.push(i / (N - 1), 0, i / (N - 1), 1);
        const o = (k * N + i) * 2;
        if (i < N - 1) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const q = new THREE.Mesh(
      g,
      glowing({
        uniforms: { c: { value: new THREE.Color() }, k: { value: 1 } },
        vertexShader:
          'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `varying vec2 q; uniform vec3 c; uniform float k;
void main() { float d = abs( q.y * 2.0 - 1.0 ); float core = smoothstep( 0.2, 0.06, d ), g = pow( 1.0 - d, 2.4 );
  gl_FragColor = vec4( ( vec3( 1.6 ) * core + c * g ) * k, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
      }),
    );
    q.frustumCulled = false;
    q.renderOrder = 9;
    q.arms = arms;
    return q;
  });
  m.material.uniforms.c.value.copy(REAL.C(color, 2.4));
  const s = { m, t: 0, dur, kind: 'beam', w, a: a.clone(), b: b.clone(), next: 0 };
  strikeBolt(s);
  shapes.push(s);
}
const [_d, _side, _eye, _c1, _c2] = [new V3(), new V3(), new V3(), new V3(), new V3()];
function strikeBolt(s) {
  const P = s.m.geometry.attributes.position;
  const N = 26;
  _d.copy(s.b).sub(s.a);
  const L = _d.length() || 1;
  for (let k = 0; k < s.m.arms; k++) {
    // the first runs the whole way, the others leave it and die away
    const [t0, t1] = k ? [rand(0, 0.7), 0] : [0, 1];
    const len = k ? rand(0.12, 0.3) : 1;
    const off = new V3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).multiplyScalar(
      k ? Math.min(2.2, L * 0.16) : 0,
    );
    const j = [rand(0, 99), rand(0, 99)];
    let [ox, oy, oz] = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      const t = k ? t0 + len * u : t1 * u;
      const env = Math.min(1, u * 6) * (k ? 1 : Math.min(1, (1 - u) * 6));
      const amp = Math.min(0.55, L * 0.05) * env;
      ox = Math.sin(u * 23 + j[0]) * 0.4 + rand(-1, 1) * 0.75;
      oy = Math.sin(u * 17 + j[1]) * 0.4 + rand(-1, 1) * 0.75;
      oz = Math.cos(u * 21 + j[0]) * 0.4 + rand(-1, 1) * 0.75;
      _c1.copy(s.a).addScaledVector(_d, Math.min(1, t)).addScaledVector(off, u);
      _c1.x += ox * amp;
      _c1.y = Math.max(0.05, _c1.y + oy * amp);
      _c1.z += oz * amp;
      _eye.copy(camera.position).sub(_c1);
      _side
        .crossVectors(_d, _eye)
        .normalize()
        .multiplyScalar(s.w * (k ? 0.5 * (1 - u) : 1) * 0.6);
      const o = (k * N + i) * 2;
      P.setXYZ(o, _c1.x - _side.x, _c1.y - _side.y, _c1.z - _side.z);
      P.setXYZ(o + 1, _c1.x + _side.x, _c1.y + _side.y, _c1.z + _side.z);
    }
  }
  P.needsUpdate = true;
}
function updateShapes(dt) {
  blazeK *= Math.exp(-11 * dt);
  blaze.intensity = blazeK < 0.05 ? 0 : blazeK;
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i];
    s.t += dt;
    const k = s.t / s.dur;
    if (k >= 1) {
      scene.remove(s.m);
      POOL[s.kind].push(s.m);
      shapes.splice(i, 1);
    } else if (s.kind === 'ring') {
      const r = lerp(s.r0, s.r1, 1 - (1 - k) * (1 - k));
      s.m.scale.set(r, 1, r);
      s.m.material.uniforms.k.value = k;
    } else if (s.kind === 'flash') {
      s.m.scale.setScalar(lerp(s.r0, s.r1, Math.sqrt(k)));
      s.m.material.opacity = (1 - k) * (1 - k);
    } else {
      if ((s.next -= dt) < 0) {
        s.next = 0.045;
        strikeBolt(s);
      }
      s.m.material.uniforms.k.value = (1 - k) * (0.55 + Math.random() * 0.6);
    }
  }
}

/* ---------------- marks on the ground: soot, and cracks with the heat still in them ---------------- */
const cracks = (() => {
  const S = 512;
  // red: how deep a crack is, green: soot
  const tex = REAL.canvas(
    S,
    S,
    (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, S, S);
      const r = REAL.rng(21);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 260; i++) {
        const a = r() * 6.283;
        const d = r() * r() * S * 0.4;
        const q = 12 + r() * 44 * (1 - (d / S) * 2);
        g.fillStyle = `rgba(0,255,0,${0.03 + r() * 0.07})`;
        g.beginPath();
        g.ellipse(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, q * 1.5, q * 0.7, a, 0, 7);
        g.fill();
      }
      g.lineCap = 'round';
      const crack = (x, y, a, l, w, deep) => {
        while (l > 0 && w > 0.5) {
          const q = 6 + r() * 16;
          a += (r() - 0.5) * 0.9;
          const [nx, ny] = [x + Math.cos(a) * q, y + Math.sin(a) * q];
          if (Math.hypot(nx - S / 2, ny - S / 2) > S * 0.47) return;
          for (const [k, al] of [
            [2.6, 0.2],
            [1, 0.85],
          ]) {
            g.strokeStyle = `rgba(255,0,0,${al})`;
            g.lineWidth = w * k;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(nx, ny);
            g.stroke();
          }
          if (deep && r() < 0.3)
            crack(nx, ny, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), l * 0.55, w * 0.6, deep - 1);
          [x, y] = [nx, ny];
          l -= q;
          w *= 0.955;
        }
      };
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * 6.283 + r() * 0.4;
        crack(S / 2 + Math.cos(a) * 14, S / 2 + Math.sin(a) * 14, a, S * (0.3 + r() * 0.2), 3.9, 2);
      }
    },
    { srgb: false },
  );
  const n = HQ ? 14 : 7;
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const all = Array.from({ length: n }, () => {
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: {
          map: { value: tex },
          heat: { value: 0 },
          fade: { value: 1 },
          c: { value: new THREE.Color() },
        },
        vertexShader:
          'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `varying vec2 q; uniform sampler2D map; uniform float heat, fade; uniform vec3 c;
void main() { vec2 t = texture2D( map, q ).rg; float d = smoothstep( 0.12, 0.8, t.r );
  float a = max( t.g * 0.72, d * 0.92 ) * fade;
  float h = max( 0.0, heat - ( 1.0 - d ) * 0.9 ) * t.r;
  gl_FragColor = vec4( vec3( 0.012, 0.01, 0.009 ) * a + c * ( h * 1.7 + max( 0.0, heat - 0.25 ) * t.g * 0.12 ) + vec3( 1.0, 0.42, 0.1 ) * h * h * h * 1.6, 1.0 );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  gl_FragColor.a = max( a, min( 1.0, h * 2.0 ) );
}`,
      }),
    );
    m.visible = false;
    m.renderOrder = 1;
    scene.add(m);
    return { m, t: 99 };
  });
  let next = 0;
  return {
    add(p, r, color, heat) {
      const o = all[next++ % n];
      o.t = 0;
      o.heat = heat;
      o.m.visible = true;
      o.m.position.set(p.x, 0.014 + (next % n) * 0.0007, p.z);
      o.m.rotation.y = rand(0, 6);
      o.m.scale.set(r, 1, r);
      o.m.material.uniforms.c.value.copy(REAL.C(color));
    },
    update(dt) {
      for (const o of all) {
        if (!o.m.visible) continue;
        o.t += dt;
        const u = o.m.material.uniforms;
        u.heat.value = o.heat * Math.exp(-o.t * 0.95);
        u.fade.value = clamp((13 - o.t) / 4, 0, 1);
        if (o.t > 13) o.m.visible = false;
      }
    },
    clear() {
      for (const o of all) o.m.visible = false;
    },
  };
})();
/** A burnt, broken place in the paving. heat: how long it glows (0: not at all). */
const scorch = (p, r = 3, heat = 0, color = '#ff4a0c') => cracks.add(p, r, color, heat);

/* ---------------- damage numbers and words ---------------- */
const popLayer = $('pops');
const pops = [];
function pop(p, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.textContent = text;
  popLayer.appendChild(el);
  pops.push({
    el,
    p: p.clone().add(new V3(rand(-0.4, 0.4), 0, rand(-0.4, 0.4))),
    t: 0,
    dur: cls.includes('big') ? 1.0 : 0.75,
  });
  if (pops.length > 24) pops.shift().el.remove();
}
function updatePops(dt) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const q = pops[i];
    q.t += dt;
    if (q.t >= q.dur) {
      q.el.remove();
      pops.splice(i, 1);
      continue;
    }
    _v.copy(q.p);
    _v.y += q.t * 1.5;
    _v.project(camera);
    if (_v.z > 1) {
      q.el.style.opacity = 0;
      continue;
    }
    const x = (_v.x * 0.5 + 0.5) * innerWidth;
    const y = (-_v.y * 0.5 + 0.5) * innerHeight;
    const s = q.t < 0.1 ? 0.7 + (q.t / 0.1) * 0.45 : 1.15 - Math.min(0.15, (q.t - 0.1) * 1.2);
    q.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s})`;
    q.el.style.opacity = q.t > q.dur - 0.25 ? (q.dur - q.t) / 0.25 : 1;
  }
}

function clearFx() {
  FX.slow = FX.fov = FX.shake = FX.hitstop = 0;
  blazeK = 0;
  puffs.clear();
  cracks.clear();
  sparkBits.list.length = 0;
  for (const b of BITS) b.list.length = 0;
  for (const s of shapes) {
    scene.remove(s.m);
    POOL[s.kind].push(s.m);
  }
  shapes.length = 0;
  for (const q of pops) q.el.remove();
  pops.length = 0;
}
function shake(a) {
  FX.shake = Math.max(FX.shake, a * SETTINGS.shake);
}
// Widen (a > 0) or narrow (a < 0) the camera's field of view for a moment, to sell big impacts.
function fovPunch(a) {
  if (Math.abs(a) > Math.abs(FX.fov)) FX.fov = a * Math.min(1, SETTINGS.shake + 0.3);
}
// A short vibration on phones, if the player allows it.
function buzz(ms) {
  const act = navigator.userActivation;
  if (SETTINGS.haptics && navigator.vibrate && inputMode === 'touch' && (!act || act.hasBeenActive))
    navigator.vibrate(ms);
}
// Slow motion for a short real-time moment (perfect dodges, final blows).
function slowMo(sec, scale = 0.3) {
  FX.slow = Math.max(FX.slow, sec);
  FX.slowScale = scale;
}
function hitstop(t) {
  FX.hitstop = Math.max(FX.hitstop, t);
}
function updateFx(dt) {
  sparkBits.update(dt);
  puffs.update(dt);
  for (const b of BITS) updateBits(b, dt);
  updateShapes(dt);
  updatePops(dt);
  cracks.update(dt);
  FX.shake = Math.max(0, FX.shake - dt * 2.5);
  FX.fov *= Math.exp(-dt * 7);
}
