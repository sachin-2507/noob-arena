// Effects: GPU-instanced glow segments (sparks stretched along their velocity, lightning, lasers,
// fireballs), soft smoke, bouncing debris, ground shockwave rings, scorch decals, pooled flash lights,
// camera shake and hit-stop. One draw call per system, no allocations per particle.

import * as THREE from 'three';
import { Glow } from './light.js';

const ADD_CAP = { low: 1400, medium: 2600, high: 4000 };
const SMOKE_CAP = { low: 220, medium: 420, high: 640 };

export function createFx(engine) {
  const { scene, camera, quality } = engine;
  const fx = {};

  // ------------------------------------------------------------------------------------------ particles
  function makeSystem(cap, blending, smoke) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('corner', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const a0 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    const a1 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    const ac = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(
      THREE.DynamicDrawUsage,
    );
    const aw = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(
      THREE.DynamicDrawUsage,
    );
    g.setAttribute('aP0', a0);
    g.setAttribute('aP1', a1);
    g.setAttribute('aCol', ac);
    g.setAttribute('aW', aw);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending,
      defines: smoke ? { SMOKE: 1 } : {},
      vertexShader: /* glsl */ `
        attribute vec2 corner; attribute vec3 aP0; attribute vec3 aP1; attribute vec4 aCol; attribute vec2 aW;
        varying vec4 vCol; varying vec2 vQ; varying float vLen; varying float vSeed;
        void main(){
          vec4 v0 = viewMatrix * vec4(aP0, 1.0);
          vec4 v1 = viewMatrix * vec4(aP1, 1.0);
          float w = aW.x;
          vec2 d = v1.xy - v0.xy; float l = length(d);
          vec2 dir = l > 1e-4 ? d / l : vec2(1.0, 0.0);
          vec2 perp = vec2(-dir.y, dir.x);
          vec4 v = mix(v0, v1, corner.y);
          v.xy += perp * corner.x * w + dir * (corner.y * 2.0 - 1.0) * w;
          vLen = l / max(w, 1e-4);
          vQ = vec2(corner.x, corner.y * (vLen + 2.0) - 1.0);
          vCol = aCol; vSeed = aW.y;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vCol; varying vec2 vQ; varying float vLen; varying float vSeed;
        float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
        void main(){
          float s = vQ.y - clamp(vQ.y, 0.0, vLen);
          float d = length(vec2(vQ.x, s));
          if (d > 1.0) discard;
          #ifdef SMOKE
            float n = noise(vQ * 2.3 + vSeed * 17.0) * 0.6 + noise(vQ * 5.1 - vSeed * 9.0) * 0.4;
            float a = smoothstep(1.0, 0.25, d + (n - 0.5) * 0.7) * vCol.a;
            gl_FragColor = vec4(vCol.rgb * (0.75 + n * 0.5), a);
          #else
            float a = pow(1.0 - d, 1.6) + smoothstep(0.35, 0.0, d) * 0.8;
            gl_FragColor = vec4(vCol.rgb, a * vCol.a);
          #endif
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = smoke ? 5 : 6;
    scene.add(mesh);
    // CPU-side state, struct-of-arrays
    const n = cap;
    const S = {
      cap,
      count: 0,
      mesh,
      a0,
      a1,
      ac,
      aw,
      p: new Float32Array(n * 3),
      v: new Float32Array(n * 3),
      e: new Float32Array(n * 3), // segment end (fixed segments)
      life: new Float32Array(n),
      max: new Float32Array(n),
      size: new Float32Array(n * 2), // start, end
      col: new Float32Array(n * 4), // rgb (HDR), alpha
      col2: new Float32Array(n * 3), // end colour
      drag: new Float32Array(n),
      grav: new Float32Array(n),
      mode: new Uint8Array(n), // 0 point, 1 streak (velocity), 2 fixed segment
      stretch: new Float32Array(n),
      seed: new Float32Array(n),
    };
    return S;
  }

  const add = makeSystem(ADD_CAP[quality] || 2600, THREE.AdditiveBlending, false);
  const smoke = makeSystem(SMOKE_CAP[quality] || 420, THREE.NormalBlending, true);

  function spawn(S, o) {
    if (S.count >= S.cap) return -1;
    const i = S.count++;
    const i3 = i * 3;
    S.p[i3] = o.x;
    S.p[i3 + 1] = o.y;
    S.p[i3 + 2] = o.z;
    S.v[i3] = o.vx || 0;
    S.v[i3 + 1] = o.vy || 0;
    S.v[i3 + 2] = o.vz || 0;
    if (o.ex !== undefined) {
      S.e[i3] = o.ex;
      S.e[i3 + 1] = o.ey;
      S.e[i3 + 2] = o.ez;
    }
    S.life[i] = 0;
    S.max[i] = o.life;
    S.size[i * 2] = o.s0;
    S.size[i * 2 + 1] = o.s1 ?? o.s0;
    const c = o.c;
    const c2 = o.c2 || c;
    S.col[i * 4] = c[0];
    S.col[i * 4 + 1] = c[1];
    S.col[i * 4 + 2] = c[2];
    S.col[i * 4 + 3] = o.a ?? 1;
    S.col2[i3] = c2[0];
    S.col2[i3 + 1] = c2[1];
    S.col2[i3 + 2] = c2[2];
    S.drag[i] = o.drag || 0;
    S.grav[i] = o.grav || 0;
    S.mode[i] = o.mode || 0;
    S.stretch[i] = o.stretch || 0.04;
    S.seed[i] = Math.random();
    return i;
  }

  function kill(S, i) {
    const j = --S.count;
    if (i === j) return;
    const i3 = i * 3;
    const j3 = j * 3;
    for (const arr of [S.p, S.v, S.e, S.col2]) {
      arr[i3] = arr[j3];
      arr[i3 + 1] = arr[j3 + 1];
      arr[i3 + 2] = arr[j3 + 2];
    }
    for (const k of [0, 1, 2, 3]) S.col[i * 4 + k] = S.col[j * 4 + k];
    S.size[i * 2] = S.size[j * 2];
    S.size[i * 2 + 1] = S.size[j * 2 + 1];
    S.life[i] = S.life[j];
    S.max[i] = S.max[j];
    S.drag[i] = S.drag[j];
    S.grav[i] = S.grav[j];
    S.mode[i] = S.mode[j];
    S.stretch[i] = S.stretch[j];
    S.seed[i] = S.seed[j];
  }

  function stepSystem(S, dt, isSmoke) {
    const ground = engine.groundAt;
    for (let i = S.count - 1; i >= 0; i--) {
      S.life[i] += dt;
      if (S.life[i] >= S.max[i]) {
        kill(S, i);
        continue;
      }
      const i3 = i * 3;
      const dr = Math.exp(-S.drag[i] * dt);
      S.v[i3] *= dr;
      S.v[i3 + 1] = S.v[i3 + 1] * dr - S.grav[i] * dt;
      S.v[i3 + 2] *= dr;
      S.p[i3] += S.v[i3] * dt;
      S.p[i3 + 1] += S.v[i3 + 1] * dt;
      S.p[i3 + 2] += S.v[i3 + 2] * dt;
      if (S.grav[i] > 0 && S.mode[i] !== 2) {
        const gy = ground ? ground(S.p[i3], S.p[i3 + 2]) : 0;
        if (S.p[i3 + 1] < gy + 0.02) {
          S.p[i3 + 1] = gy + 0.02;
          S.v[i3 + 1] *= -0.3;
          S.v[i3] *= 0.6;
          S.v[i3 + 2] *= 0.6;
        }
      }
    }
    const t = S.count;
    const P0 = S.a0.array;
    const P1 = S.a1.array;
    const C = S.ac.array;
    const W = S.aw.array;
    for (let i = 0; i < t; i++) {
      const i3 = i * 3;
      const k = S.life[i] / S.max[i];
      const px = S.p[i3];
      const py = S.p[i3 + 1];
      const pz = S.p[i3 + 2];
      P0[i3] = px;
      P0[i3 + 1] = py;
      P0[i3 + 2] = pz;
      if (S.mode[i] === 1) {
        const st = S.stretch[i];
        P1[i3] = px - S.v[i3] * st;
        P1[i3 + 1] = py - S.v[i3 + 1] * st;
        P1[i3 + 2] = pz - S.v[i3 + 2] * st;
      } else if (S.mode[i] === 2) {
        P1[i3] = S.e[i3];
        P1[i3 + 1] = S.e[i3 + 1];
        P1[i3 + 2] = S.e[i3 + 2];
      } else {
        P1[i3] = px;
        P1[i3 + 1] = py;
        P1[i3 + 2] = pz;
      }
      // alpha curve: quick fade in, ease out
      const fade = isSmoke
        ? Math.min(1, k * 6) * (1 - k) * (1 - k * 0.3)
        : (1 - k) * (1 - k * 0.5) * Math.min(1, k * 20 + 0.3);
      C[i * 4] = S.col[i * 4] + (S.col2[i3] - S.col[i * 4]) * k;
      C[i * 4 + 1] = S.col[i * 4 + 1] + (S.col2[i3 + 1] - S.col[i * 4 + 1]) * k;
      C[i * 4 + 2] = S.col[i * 4 + 2] + (S.col2[i3 + 2] - S.col[i * 4 + 2]) * k;
      C[i * 4 + 3] = S.col[i * 4 + 3] * fade;
      W[i * 2] = S.size[i * 2] + (S.size[i * 2 + 1] - S.size[i * 2]) * k;
      W[i * 2 + 1] = S.seed[i];
    }
    S.mesh.geometry.instanceCount = t;
    if (t) {
      for (const a of [S.a0, S.a1, S.ac, S.aw]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, t * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }

  // ------------------------------------------------------------------------------------------ lights
  const lights = [];
  const LIGHTS = quality === 'low' ? 4 : 8;
  for (let i = 0; i < LIGHTS; i++) {
    const l = new Glow(0xffffff, 0, 10);
    l.userData = { life: 0, max: 1, base: 0 };
    scene.add(l);
    lights.push(l);
  }
  fx.light = (pos, { color = 0xffaa55, intensity = 60, distance = 14, life = 0.25 } = {}) => {
    let l = lights.find((x) => x.userData.life >= x.userData.max);
    if (!l)
      l = lights.reduce((a, b) =>
        a.userData.life / a.userData.max > b.userData.life / b.userData.max ? a : b,
      );
    l.position.set(pos.x, pos.y, pos.z);
    l.color.set(color);
    l.distance = distance;
    l.userData.life = 0;
    l.userData.max = life;
    l.userData.base = intensity;
    l.intensity = intensity;
    return l;
  };

  // ------------------------------------------------------------------------------------------ rings
  const ringGeo = new THREE.RingGeometry(0.82, 1, 72, 1).rotateX(-Math.PI / 2);
  const rings = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uCol: { value: new THREE.Color() }, uA: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uA; varying vec2 vUv;
        void main(){ float r = length(vUv - 0.5) * 2.0; float a = smoothstep(0.8, 0.93, r) * smoothstep(1.0, 0.93, r); gl_FragColor = vec4(uCol, a * uA); }`,
    });
    const mesh = new THREE.Mesh(ringGeo, m);
    mesh.visible = false;
    mesh.userData = { life: 1, max: 1, r: 1 };
    mesh.renderOrder = 7;
    scene.add(mesh);
    rings.push(mesh);
  }
  fx.ring = (pos, { radius = 6, color = 0xffffff, life = 0.5, intensity = 3, y = 0.15 } = {}) => {
    const r = rings.find((x) => x.userData.life >= x.userData.max) || rings[0];
    r.position.set(pos.x, (pos.y ?? 0) + y, pos.z);
    r.material.uniforms.uCol.value.set(color).multiplyScalar(intensity);
    r.userData = { life: 0, max: life, r: radius };
    r.visible = true;
  };

  // ------------------------------------------------------------------------------------------ decals
  const decalGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const decals = [];
  const decalMat = (kind) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      uniforms: { uA: { value: 1 }, uSeed: { value: Math.random() }, uGlow: { value: 0 } },
      defines: kind === 'crack' ? { CRACK: 1 } : {},
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `uniform float uA, uSeed, uGlow; varying vec2 vUv;
        float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
        void main(){
          vec2 c = vUv - 0.5; float r = length(c) * 2.0;
          float n = noise(c * 7.0 + uSeed * 40.0) * 0.5 + noise(c * 17.0 - uSeed * 13.0) * 0.5;
          #ifdef CRACK
            float ang = atan(c.y, c.x);
            float rays = pow(abs(sin(ang * 5.0 + uSeed * 20.0 + n * 3.0)), 30.0) * smoothstep(1.0, 0.2, r);
            float a = clamp(rays + smoothstep(0.35, 0.0, r) * 0.8, 0.0, 1.0) * uA;
            gl_FragColor = vec4(vec3(0.015), a * 0.9);
          #else
            float a = smoothstep(1.0, 0.3, r + (n - 0.5) * 0.6) * uA * 0.85;
            vec3 col = mix(vec3(0.012, 0.01, 0.009), vec3(1.6, 0.45, 0.08), uGlow * smoothstep(0.5, 0.0, r + n * 0.3));
            gl_FragColor = vec4(col, a);
          #endif
        }`,
    });
  for (let i = 0; i < 36; i++) {
    const m = new THREE.Mesh(decalGeo, decalMat(i % 3 === 0 ? 'crack' : 'scorch'));
    m.visible = false;
    m.userData = { life: 99, kind: i % 3 === 0 ? 'crack' : 'scorch' };
    m.renderOrder = 1;
    scene.add(m);
    decals.push(m);
  }
  fx.decal = (pos, normal, kind = 'scorch', size = 3) => {
    const list = decals.filter((d) => d.userData.kind === kind);
    const d = list.reduce((a, b) => (a.userData.life > b.userData.life ? a : b));
    d.position.set(pos.x, (engine.groundAt ? engine.groundAt(pos.x, pos.z) : pos.y) + 0.03, pos.z);
    d.rotation.y = Math.random() * 6.28;
    d.scale.setScalar(size);
    d.userData.life = 0;
    d.material.uniforms.uA.value = 1;
    d.material.uniforms.uSeed.value = Math.random();
    d.material.uniforms.uGlow.value = 1;
    d.visible = true;
  };

  // ------------------------------------------------------------------------------------------ debris
  const DEB = quality === 'low' ? 80 : 220;
  // torn plates and lumps: no two corners alike; bare metal, paint, soot or concrete, by its own colour
  const debGeo = (() => {
    const g = new THREE.IcosahedronGeometry(0.5, 1);
    const p = g.attributes.position;
    const h = (x, y, z) => {
      const s = Math.sin(x * 91.7 + y * 37.3 + z * 57.1) * 43758.5;
      return s - Math.floor(s);
    };
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4) / 1e4);
      const k = 0.62 + 0.75 * h(x, y, z);
      p.setXYZ(i, x * k, y * k * 0.8, z * k);
    }
    g.computeVertexNormals();
    return g;
  })();
  const debris = new THREE.InstancedMesh(
    debGeo,
    new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.35 }),
    DEB,
  );
  debris.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DEB * 3), 3);
  debris.instanceColor.setUsage(THREE.DynamicDrawUsage);
  const METAL = [0x7d8083, 0x54585c, 0x33363a, 0x8d4a22, 0xa4a6a4].map((c) => new THREE.Color(c));
  const STONE = [0x8b867c, 0x716d66, 0x9c978b, 0x5b5852].map((c) => new THREE.Color(c));
  debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  debris.castShadow = quality === 'high';
  debris.frustumCulled = false;
  debris.count = 0;
  scene.add(debris);
  const deb = Array.from({ length: DEB }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    w: new THREE.Vector3(),
    s: new THREE.Vector3(),
    c: METAL[0],
    life: 0,
    max: 0,
  }));
  let debN = 0;
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  function addDebris(pos, n, speed, size, kinds = METAL) {
    for (let k = 0; k < n; k++) {
      if (debN >= DEB) return;
      const d = deb[debN++];
      d.p.set(pos.x, pos.y, pos.z);
      d.v.set(
        (Math.random() - 0.5) * speed * 2,
        Math.random() * speed + speed * 0.4,
        (Math.random() - 0.5) * speed * 2,
      );
      d.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6);
      d.q.setFromEuler(_e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      d.c = kinds[Math.floor(Math.random() * kinds.length)];
      // many small bits, few big ones; metal tears into thin plates
      const s = size * (0.22 + Math.random() ** 2.5 * 1.1);
      d.s.set(
        s * (0.6 + Math.random()),
        s * (kinds === METAL ? 0.12 + Math.random() * 0.4 : 0.4 + Math.random() * 0.5),
        s * (0.6 + Math.random()),
      );
      d.life = 0;
      d.max = 3 + Math.random() * 2;
    }
  }
  function stepDebris(dt) {
    const ground = engine.groundAt;
    for (let i = debN - 1; i >= 0; i--) {
      const d = deb[i];
      d.life += dt;
      if (d.life > d.max) {
        deb[i] = deb[--debN];
        deb[debN] = d;
        continue;
      }
      d.v.y -= 22 * dt;
      d.p.addScaledVector(d.v, dt);
      const gy = (ground ? ground(d.p.x, d.p.z) : 0) + d.s.y * 0.4;
      if (d.p.y < gy) {
        d.p.y = gy;
        if (d.v.y < -1.5) {
          d.v.y *= -0.32;
          d.v.x *= 0.55;
          d.v.z *= 0.55;
          d.w.multiplyScalar(0.6);
        } else {
          d.v.set(d.v.x * 0.9, 0, d.v.z * 0.9);
          d.w.multiplyScalar(0.9);
        }
      }
      _q.setFromEuler(_e.set(d.w.x * dt, d.w.y * dt, d.w.z * dt));
      d.q.multiply(_q);
      const shrink = d.life > d.max - 0.5 ? (d.max - d.life) / 0.5 : 1;
      _m.compose(d.p, d.q, _v.copy(d.s).multiplyScalar(shrink));
      debris.setMatrixAt(i, _m);
      d.c.toArray(debris.instanceColor.array, i * 3);
    }
    debris.count = debN;
    debris.instanceMatrix.needsUpdate = debris.instanceColor.needsUpdate = true;
  }
  const _v = new THREE.Vector3();

  // ------------------------------------------------------------------------------------------ helpers
  const R = Math.random;
  const C = (hex, k = 1) => {
    const c = new THREE.Color(hex);
    return [c.r * k, c.g * k, c.b * k];
  };
  const sph = (speed) => {
    const u = R() * 2 - 1;
    const a = R() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    return [Math.cos(a) * s * speed, u * speed, Math.sin(a) * s * speed];
  };

  function sparks(
    pos,
    n,
    { color = 0xffb060, speed = 12, life = 0.5, size = 0.035, dir, spread = 1, k = 6, grav = 14 } = {},
  ) {
    for (let i = 0; i < n; i++) {
      let [vx, vy, vz] = sph(speed * (0.35 + R() * 0.65));
      if (dir) {
        vx = vx * spread + dir.x * speed;
        vy = vy * spread + dir.y * speed + speed * 0.2;
        vz = vz * spread + dir.z * speed;
      }
      spawn(add, {
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx,
        vy,
        vz,
        life: life * (0.5 + R() * 0.7),
        s0: size,
        s1: size * 0.6,
        c: C(color, k),
        c2: C(0xff3010, k * 0.4),
        drag: 1.2,
        grav,
        mode: 1,
        stretch: 0.035,
      });
    }
  }
  function glow(
    pos,
    n,
    { color = 0xffaa55, k = 4, size = 0.8, size1, life = 0.35, speed = 1, rise = 0, color2 } = {},
  ) {
    for (let i = 0; i < n; i++) {
      const [vx, vy, vz] = sph(speed * R());
      spawn(add, {
        x: pos.x + vx * 0.05,
        y: pos.y + vy * 0.05,
        z: pos.z + vz * 0.05,
        vx,
        vy: vy + rise,
        vz,
        life: life * (0.6 + R() * 0.6),
        s0: size * (0.6 + R() * 0.6),
        s1: size1 ?? size * 1.6,
        c: C(color, k),
        c2: C(color2 || color, k * 0.3),
        drag: 2.5,
      });
    }
  }
  function puffs(
    pos,
    n,
    { color = 0x2a2724, size = 1.2, grow = 3, life = 2.2, speed = 2, rise = 1.2, alpha = 0.55, color2 } = {},
  ) {
    for (let i = 0; i < n; i++) {
      const [vx, vy, vz] = sph(speed * (0.3 + R() * 0.7));
      spawn(smoke, {
        x: pos.x + vx * 0.2,
        y: pos.y + Math.abs(vy) * 0.1,
        z: pos.z + vz * 0.2,
        vx,
        vy: Math.abs(vy) * 0.5 + rise,
        vz,
        life: life * (0.6 + R() * 0.6),
        s0: size * (0.6 + R() * 0.5),
        s1: size * grow,
        c: C(color, 1),
        c2: C(color2 || color, 0.6),
        a: alpha,
        drag: 1.4,
      });
    }
  }

  // ------------------------------------------------------------------------------------------ bursts
  fx.burst = (kind, pos, o = {}) => {
    const s = o.scale || 1;
    switch (kind) {
      case 'sparks':
        sparks(pos, o.count || 16, { dir: o.dir, color: o.color || 0xffb060, spread: 0.7 });
        glow(pos, 2, { color: o.color || 0xffaa66, k: 3, size: 0.35 * s, life: 0.12 });
        break;
      case 'explosion':
      case 'bigExplosion': {
        const big = kind === 'bigExplosion' ? 2.3 : 1;
        const S2 = s * big;
        glow(pos, 14, {
          color: 0xffa040,
          color2: 0xff3008,
          k: 7,
          size: 1.4 * S2,
          size1: 3.2 * S2,
          life: 0.55,
          speed: 5 * S2,
          rise: 1.5,
        });
        glow(pos, 4, { color: 0xfff0d0, k: 12, size: 1.6 * S2, size1: 2.2 * S2, life: 0.14, speed: 1 });
        sparks(pos, Math.round(26 * big), {
          speed: 18 * S2,
          life: 0.9,
          size: 0.05,
          color: 0xffc070,
          grav: 18,
        });
        puffs(pos, Math.round(10 * big), {
          color: 0x34302c,
          color2: 0x151413,
          size: 1.6 * S2,
          grow: 3.2,
          life: 3.2,
          speed: 4 * S2,
          rise: 2.2,
          alpha: 0.7,
        });
        puffs(pos, 4, {
          color: 0x6a3a1c,
          size: 1.2 * S2,
          grow: 2.5,
          life: 0.9,
          speed: 3,
          rise: 2,
          alpha: 0.5,
        });
        addDebris(pos, Math.round(12 * big), 9 * Math.sqrt(S2), 0.35 * S2);
        fx.ring(pos, { radius: 7 * S2, color: 0xffa060, life: 0.45, intensity: 2.5 });
        fx.light(
          { x: pos.x, y: pos.y + 1.5, z: pos.z },
          { color: 0xff8a3a, intensity: 400 * S2, distance: 22 * S2, life: 0.45 },
        );
        fx.decal(pos, null, 'scorch', 3.5 * S2);
        fx.shake(Math.min(1, 0.45 * S2 * proximity(pos)), 0.45);
        break;
      }
      case 'debris':
        addDebris(pos, (o.count || 8) * 2, 7 * s, 0.3 * s, STONE);
        puffs(pos, 5, { color: 0x4a4640, size: 1 * s, grow: 3, life: 1.6, speed: 3, rise: 0.6, alpha: 0.5 });
        break;
      case 'smoke':
        puffs(pos, o.count || 6, { size: 1.2 * s, life: 2.5, alpha: 0.5, color: o.color || 0x2a2724 });
        break;
      case 'dust':
        for (let i = 0; i < (o.count || 14); i++) {
          const a = (i / (o.count || 14)) * Math.PI * 2;
          const sp = (4 + R() * 3) * s;
          spawn(smoke, {
            x: pos.x,
            y: pos.y + 0.2,
            z: pos.z,
            vx: Math.cos(a) * sp,
            vy: 0.4 + R(),
            vz: Math.sin(a) * sp,
            life: 1.4 + R(),
            s0: 0.7 * s,
            s1: 2.6 * s,
            c: C(0x6b6258),
            c2: C(0x3b3631),
            a: 0.45,
            drag: 2.4,
          });
        }
        break;
      case 'electric':
        sparks(pos, o.count || 14, {
          color: o.color || 0x9fd8ff,
          speed: 9,
          life: 0.22,
          size: 0.025,
          k: 9,
          grav: 2,
        });
        glow(pos, 3, { color: o.color || 0x6fc4ff, k: 6, size: 0.6 * s, life: 0.15 });
        fx.light(pos, { color: o.color || 0x7fd0ff, intensity: 80, distance: 10, life: 0.12 });
        break;
      case 'plasmaHit':
        glow(pos, 6, {
          color: o.color || 0xff5030,
          k: 6,
          size: 0.45 * s,
          size1: 1.2 * s,
          life: 0.25,
          speed: 2,
        });
        sparks(pos, 10, { color: o.color || 0xff7a40, speed: 8, life: 0.35, dir: o.dir, spread: 0.8 });
        fx.light(pos, { color: o.color || 0xff5030, intensity: 50, distance: 8, life: 0.15 });
        break;
      case 'gravity':
        for (let i = 0; i < (o.count || 24); i++) {
          const [x, y, z] = sph(3 * s);
          spawn(add, {
            x: pos.x + x,
            y: pos.y + y,
            z: pos.z + z,
            vx: -x * 2.2,
            vy: -y * 2.2,
            vz: -z * 2.2,
            life: 0.45,
            s0: 0.05,
            s1: 0.02,
            c: C(o.color || 0xb46bff, 7),
            c2: C(0xffffff, 3),
            mode: 1,
            stretch: 0.06,
          });
        }
        break;
      case 'shards':
        sparks(pos, o.count || 18, {
          color: o.color || 0xbfe8ff,
          speed: 10,
          life: 0.6,
          size: 0.04,
          k: 3,
          dir: o.dir,
          spread: 0.9,
        });
        break;
      case 'oil':
        for (let i = 0; i < 10; i++) {
          const [vx, vy, vz] = sph(5);
          spawn(smoke, {
            x: pos.x,
            y: pos.y,
            z: pos.z,
            vx,
            vy: Math.abs(vy) + 2,
            vz,
            life: 0.8,
            s0: 0.12,
            s1: 0.05,
            c: C(0x050505),
            a: 0.9,
            grav: 16,
          });
        }
        break;
      case 'heal':
        for (let i = 0; i < (o.count || 12); i++) {
          spawn(add, {
            x: pos.x + (R() - 0.5) * 1.2,
            y: pos.y + R() * 1.6,
            z: pos.z + (R() - 0.5) * 1.2,
            vy: 1.2 + R(),
            life: 0.9,
            s0: 0.07,
            s1: 0.02,
            c: C(o.color || 0x5dff9a, 5),
            mode: 1,
            stretch: 0.12,
          });
        }
        break;
      case 'muzzle':
        glow(pos, 3, { color: o.color || 0xff6a3a, k: 8, size: 0.25 * s, size1: 0.5 * s, life: 0.07 });
        fx.light(pos, { color: o.color || 0xff6a3a, intensity: 25, distance: 6, life: 0.06 });
        break;
      default:
        glow(pos, 6, { color: o.color || 0xffffff, k: 4, size: 0.5 * s, life: 0.3 });
    }
  };

  // ------------------------------------------------------------------------------------------ beams
  /** One-frame glow segment (for beams redrawn every frame). */
  fx.segment = (a, b, width, color, k = 5, life = 0.02, color2) =>
    spawn(add, {
      x: a.x,
      y: a.y,
      z: a.z,
      ex: b.x,
      ey: b.y,
      ez: b.z,
      life,
      s0: width,
      c: Array.isArray(color) ? color : C(color, k),
      c2: color2 ? C(color2, k) : undefined,
      mode: 2,
    });

  function boltPath(a, b, jag, depth, out) {
    const pts = [a];
    const n = Math.max(4, Math.min(18, Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.9)));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const off = jag * Math.sin(t * Math.PI);
      pts.push({
        x: a.x + (b.x - a.x) * t + (R() - 0.5) * off,
        y: a.y + (b.y - a.y) * t + (R() - 0.5) * off,
        z: a.z + (b.z - a.z) * t + (R() - 0.5) * off,
      });
    }
    pts.push(b);
    out.push(pts);
    if (depth > 0) {
      for (let i = 2; i < pts.length - 2; i++) {
        if (R() < 0.18) {
          const p = pts[i];
          const len = 0.8 + R() * 2.2;
          const e = {
            x: p.x + (R() - 0.5) * len * 2,
            y: p.y + (R() - 0.6) * len,
            z: p.z + (R() - 0.5) * len * 2,
          };
          boltPath(p, e, jag * 0.5, depth - 1, out);
        }
      }
    }
    return out;
  }
  function drawBolt(paths, color, width, life) {
    paths.forEach((pts, pi) => {
      const w = pi === 0 ? width : width * 0.5;
      for (let i = 0; i < pts.length - 1; i++) {
        fx.segment(pts[i], pts[i + 1], w * 3.5, color, 1.6, life);
        fx.segment(pts[i], pts[i + 1], w, 0xffffff, 6, life, color);
      }
    });
  }

  const beams = new Set();
  fx.beam = (kind, from, to, o = {}) => {
    const h = {
      kind,
      from: { ...from },
      to: { ...to },
      o,
      life: 0,
      max: o.life ?? 0.15,
      path: null,
      flick: 0,
      dead: false,
    };
    h.update = (f, t) => {
      if (f) Object.assign(h.from, f);
      if (t) Object.assign(h.to, t);
    };
    h.kill = () => (h.dead = true);
    beams.add(h);
    if (kind === 'lightning') {
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 };
      fx.light(mid, {
        color: o.color || 0x8fd0ff,
        intensity: 140,
        distance: 16,
        life: Math.max(0.12, h.max),
      });
    }
    return h;
  };
  function stepBeams(dt) {
    for (const h of beams) {
      h.life += dt;
      if (h.dead || (h.max > 0 && h.life > h.max)) {
        beams.delete(h);
        continue;
      }
      const { from, to, o } = h;
      const fade = h.max > 0 ? 1 - h.life / h.max : 1;
      const col = o.color || 0x8fd0ff;
      if (h.kind === 'lightning') {
        h.flick -= dt;
        if (h.flick <= 0 || !h.path) {
          h.flick = 0.045;
          const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
          h.path = boltPath(from, to, Math.min(2.4, 0.25 + d * 0.12), 2, []);
        }
        drawBolt(h.path, col, (o.width || 0.06) * (0.6 + fade * 0.6), 0.02);
      } else if (h.kind === 'laser') {
        fx.segment(from, to, (o.width || 0.05) * 5, col, 1.5 * fade);
        fx.segment(from, to, o.width || 0.05, 0xffffff, 5 * fade, 0.02, col);
      } else if (h.kind === 'gravity' || h.kind === 'tether') {
        const n = 10;
        const tw = engine.time * 8;
        for (let i = 0; i < n; i++) {
          const t0 = i / n;
          const t1 = (i + 1) / n;
          const wob = (t) => Math.sin(t * 12 + tw) * 0.25 * Math.sin(t * Math.PI);
          const pa = {
            x: from.x + (to.x - from.x) * t0 + wob(t0),
            y: from.y + (to.y - from.y) * t0 + wob(t0 + 1),
            z: from.z + (to.z - from.z) * t0,
          };
          const pb = {
            x: from.x + (to.x - from.x) * t1 + wob(t1),
            y: from.y + (to.y - from.y) * t1 + wob(t1 + 1),
            z: from.z + (to.z - from.z) * t1,
          };
          fx.segment(pa, pb, (o.width || 0.1) * 2.5, col, 1.5 * fade);
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------ trails
  const trails = new Set();
  fx.trail = (obj, { color = 0x8fd0ff, width = 0.12, life = 0.25, offset } = {}) => {
    const h = { obj, color, width, life, offset, last: null, dead: false, kill: () => (h.dead = true) };
    trails.add(h);
    return h;
  };
  const _wp = new THREE.Vector3();
  function stepTrails() {
    for (const h of trails) {
      if (h.dead || !h.obj.parent) {
        trails.delete(h);
        continue;
      }
      h.obj.getWorldPosition(_wp);
      if (h.offset) _wp.add(h.offset);
      const p = { x: _wp.x, y: _wp.y, z: _wp.z };
      if (h.last && Math.hypot(p.x - h.last.x, p.y - h.last.y, p.z - h.last.z) > 0.02) {
        spawn(add, {
          x: h.last.x,
          y: h.last.y,
          z: h.last.z,
          ex: p.x,
          ey: p.y,
          ez: p.z,
          life: h.life,
          s0: h.width,
          s1: h.width * 0.2,
          c: C(h.color, 4),
          mode: 2,
        });
      }
      h.last = p;
    }
  }

  // ------------------------------------------------------------------------------------------ shake, hit-stop
  let trauma = 0;
  let stopLeft = 0;
  const shakeOff = { x: 0, y: 0, z: 0, roll: 0 };
  fx.shake = (strength = 0.3) => {
    trauma = Math.min(1.2, trauma + strength);
  };
  fx.hitStop = (s = 0.05) => {
    stopLeft = Math.max(stopLeft, s);
  };
  fx.shakeOffset = () => shakeOff;
  function proximity(p) {
    const d = camera.position.distanceTo(_v.set(p.x, p.y, p.z));
    return Math.max(0.15, 1 - d / 60);
  }
  fx.proximity = proximity;

  // ------------------------------------------------------------------------------------------ update
  fx.update = (dt, realDt) => {
    stepSystem(add, dt, false);
    stepSystem(smoke, dt, true);
    stepBeams(dt);
    stepTrails();
    stepDebris(dt);
    for (const l of lights) {
      const u = l.userData;
      if (u.life >= u.max) {
        l.intensity = 0;
        continue;
      }
      u.life += dt;
      const k = Math.max(0, 1 - u.life / u.max);
      l.intensity = u.base * k * k;
    }
    for (const r of rings) {
      const u = r.userData;
      if (u.life >= u.max) {
        r.visible = false;
        continue;
      }
      u.life += dt;
      const k = Math.min(1, u.life / u.max);
      const e = 1 - Math.pow(1 - k, 3);
      r.scale.setScalar(Math.max(0.01, u.r * e));
      r.material.uniforms.uA.value = 1 - k;
    }
    for (const d of decals) {
      if (!d.visible) continue;
      const u = d.userData;
      u.life += dt;
      d.material.uniforms.uGlow.value = Math.max(0, 1 - u.life / 1.2);
      if (u.life > 20) d.material.uniforms.uA.value = Math.max(0, 1 - (u.life - 20) / 4);
      if (u.life > 24) d.visible = false;
    }
    // shake: trauma² with smooth noise
    trauma = Math.max(0, trauma - realDt * 1.6);
    const t = engine.time * 30;
    const k = trauma * trauma;
    shakeOff.x = k * 0.35 * (Math.sin(t * 1.1) + Math.sin(t * 2.3 + 1) * 0.5);
    shakeOff.y = k * 0.3 * (Math.sin(t * 1.7 + 2) + Math.sin(t * 2.9) * 0.5);
    shakeOff.z = 0;
    shakeOff.roll = k * 0.04 * Math.sin(t * 1.3 + 4);
    // hit-stop runs on real time
    if (stopLeft > 0) {
      stopLeft -= realDt;
      engine.timeScale = stopLeft > 0 ? 0.06 : 1;
    }
  };
  fx.counts = () => ({ glow: add.count, smoke: smoke.count, debris: debN, beams: beams.size });
  fx.spawn = (system, o) => spawn(system === 'smoke' ? smoke : add, o);
  fx.color = C;
  return fx;
}
