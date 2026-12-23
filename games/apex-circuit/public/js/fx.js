// What cars leave behind: black marks, smoke, dust, gravel, spray, sparks and flames from the pipes.
import { ROAD, KERB, GRASS, GRAVEL, APRON, clamp } from './track.js';
/* global REAL */
const V3 = THREE.Vector3;
const rnd = Math.random;

export function makeFx(scene, { low = false } = {}) {
  /* ---------------- black marks on the road ---------------- */
  const MARKS = low ? 700 : 2600;
  const mg = new THREE.BufferGeometry();
  const mPos = new Float32Array(MARKS * 4 * 3);
  const mA = new Float32Array(MARKS * 4 * 2);
  const mIdx = new Uint32Array(MARKS * 6);
  for (let i = 0; i < MARKS; i++)
    mIdx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
  mg.setAttribute('position', new THREE.BufferAttribute(mPos, 3).setUsage(THREE.DynamicDrawUsage));
  mg.setAttribute('a', new THREE.BufferAttribute(mA, 2).setUsage(THREE.DynamicDrawUsage));
  mg.setIndex(new THREE.BufferAttribute(mIdx, 1));
  const marks = new THREE.Mesh(
    mg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
      vertexShader: `attribute vec2 a; varying vec2 vA;
#include <fog_pars_vertex>
void main() { vA = a; vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `varying vec2 vA;
#include <fog_pars_fragment>
void main() { float e = smoothstep( 0.0, 0.22, vA.y ) * smoothstep( 1.0, 0.78, vA.y );
  float rib = 0.72 + 0.28 * smoothstep( 0.1, 0.3, abs( fract( vA.y * 4.0 ) - 0.5 ) );
  gl_FragColor = vec4( vec3( 0.012 ), vA.x * e * rib );
#include <fog_fragment>
}`,
    }),
  );
  marks.frustumCulled = false;
  marks.renderOrder = 1;
  scene.add(marks);
  let mark = 0;
  const trails = new Map(); // one for each wheel of each car
  const side = new V3();
  function skid(key, p, dir, force, w = 0.27) {
    let t = trails.get(key);
    if (!t) trails.set(key, (t = { p: new V3(), l: new V3(), r: new V3(), on: false, a: 0 }));
    if (force <= 0.04) {
      t.on = false;
      return;
    }
    const d = t.on ? t.p.distanceTo(p) : 0;
    if (t.on && d < 0.35) return;
    if (t.on && d > 5) t.on = false;
    side
      .set(dir.z, 0, -dir.x)
      .normalize()
      .multiplyScalar(w / 2);
    const [l, r] = [p.clone().add(side), p.clone().sub(side)];
    l.y += 0.014;
    r.y += 0.014;
    if (t.on) {
      const i = mark++ % MARKS;
      t.l.toArray(mPos, i * 12);
      t.r.toArray(mPos, i * 12 + 3);
      l.toArray(mPos, i * 12 + 6);
      r.toArray(mPos, i * 12 + 9);
      mA.set([t.a, 0, t.a, 1, force, 0, force, 1], i * 8);
      dirty = true;
    }
    Object.assign(t, { on: true, a: force });
    t.p.copy(p);
    t.l.copy(l);
    t.r.copy(r);
  }
  let dirty = false;

  /* ---------------- puffs: smoke, dust, spray, crumbs of earth ---------------- */
  const MAX = low ? 170 : 620;
  const puff = [];
  for (let i = 0; i < MAX; i++)
    puff.push({
      on: false,
      p: new V3(),
      v: new V3(),
      t: 0,
      life: 1,
      s0: 1,
      s1: 2,
      a: 1,
      r: 0,
      w: 0,
      c: new THREE.Color(),
      kind: 0,
      g: 0,
      drag: 1,
    });
  const pg = new THREE.InstancedBufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  pg.setIndex([0, 1, 2, 0, 2, 3]);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  const iCol = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  const iMore = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  pg.setAttribute('iPos', iPos);
  pg.setAttribute('iCol', iCol);
  pg.setAttribute('iMore', iMore);
  const noise = REAL.canvas(
    256,
    256,
    (g, w) => {
      // a billow: many soft balls, thick in the middle
      const r = REAL.rng(8);
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, w);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 150; i++) {
        const a = r() * 6.283;
        const d = Math.sqrt(r()) * w * 0.29;
        const [x, y] = [w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d];
        const R = w * (0.05 + r() * 0.13);
        const q = g.createRadialGradient(x, y, 0, x, y, R);
        const v = 0.05 + r() * 0.13;
        q.addColorStop(0, `rgba(255,255,255,${v})`);
        q.addColorStop(0.5, `rgba(255,255,255,${v * 0.55})`);
        q.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = q;
        g.fillRect(x - R, y - R, R * 2, R * 2);
      }
    },
    { srgb: false },
  );
  const U = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      map: { value: null },
      sunD: { value: new V3(0, 1, 0) },
      sunC: { value: new THREE.Color(1, 1, 1) },
      skyC: { value: new THREE.Color(0.5, 0.5, 0.5) },
    },
  ]);
  U.map.value = noise;
  const puffs = new THREE.Mesh(
    pg,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: U,
      vertexShader: `attribute vec4 iPos, iCol; attribute vec3 iMore; varying vec2 vU; varying vec4 vC; varying vec3 vR, vUp, vF; varying float vK, vNear;
#include <fog_pars_vertex>
void main() {
  float c = cos( iMore.x ), s = sin( iMore.x );
  vec2 q = vec2( position.x * c - position.y * s, position.x * s + position.y * c );
  vU = position.xy * 0.5 + 0.5; vC = iCol; vK = iMore.y;
  vR = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ); vUp = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ); vF = cross( vR, vUp );
  vec3 r2 = vR * c + vUp * s, u2 = vUp * c - vR * s;
  vec3 w = iPos.xyz + ( vR * q.x + vUp * q.y ) * iPos.w; w.y = max( w.y, iMore.z + 0.01 );
  vR = r2; vUp = u2;
  vec4 mvPosition = viewMatrix * vec4( w, 1.0 ); vNear = smoothstep( 0.6, 2.6, - mvPosition.z ); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `uniform sampler2D map; uniform vec3 sunD, sunC, skyC; varying vec2 vU; varying vec4 vC; varying vec3 vR, vUp, vF; varying float vK, vNear;
#include <fog_pars_fragment>
void main() {
  if ( vK > 0.5 ) { // a crumb: a small hard bit
    vec2 d = vU - 0.5; float w = atan( d.y, d.x ); float e = 0.3 + 0.1 * sin( w * 2.0 + vC.r * 90.0 ) + 0.07 * sin( w * 3.0 + vC.g * 70.0 );
    if ( length( d ) > e || vNear < 0.98 ) discard;
    gl_FragColor = vec4( vC.rgb * ( skyC + sunC * ( 0.2 + 0.6 * smoothstep( -0.25, 0.25, d.y + d.x * 0.6 ) ) ), vC.a );
  } else {
    float a = texture2D( map, vU ).r; vec2 e = vec2( 0.03, 0.0 );
    vec2 g = vec2( texture2D( map, vU + e.xy ).r - texture2D( map, vU - e.xy ).r, texture2D( map, vU + e.yx ).r - texture2D( map, vU - e.yx ).r );
    vec2 d = ( vU - 0.5 ) * 2.0; float rim = 1.0 - smoothstep( 0.35, 0.95, length( d ) );
    vec3 n = normalize( vR * ( d.x * 0.7 - g.x * 2.2 ) + vUp * ( d.y * 0.7 - g.y * 2.2 ) + vF * 0.75 );
    float s = dot( n, sunD );
    vec3 l = skyC * ( 0.75 + 0.25 * n.y ) + sunC * ( max( 0.0, s * 0.65 + 0.35 ) * 0.62 + pow( max( 0.0, dot( - vF, sunD ) ), 4.0 ) * 0.5 * ( 1.0 - a ) );
    gl_FragColor = vec4( vC.rgb * l, clamp( a * 1.35, 0.0, 1.0 ) * rim * vC.a * vNear );
  }
  if ( gl_FragColor.a < 0.004 ) discard;
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}`,
    }),
  );
  puffs.frustumCulled = false;
  puffs.renderOrder = 5;
  scene.add(puffs);
  let next = 0;
  function emit(o) {
    // the oldest makes way
    const q = puff[next++ % MAX];
    q.on = true;
    q.p.copy(o.p);
    q.v.copy(o.v);
    q.t = 0;
    q.floor = o.p.y - 0.08;
    q.r = rnd() * 6.28;
    q.w = (rnd() - 0.5) * 1.4;
    q.c.copy(o.c);
    q.kind = 0;
    q.g = 0;
    q.drag = 1.4;
    Object.assign(q, o.o);
  }
  const col = {
    smoke: REAL.C('#d9dbe0'),
    dust: REAL.C('#a58f66'),
    gravel: REAL.C('#cbb48a'),
    spray: REAL.C('#c6ccd2'),
    earth: REAL.C('#4b3a26'),
    stone: REAL.C('#b9a27a'),
    grass: REAL.C('#4d5f2a'),
  };

  /* ---------------- sparks ---------------- */
  const SP = low ? 40 : 130;
  const sparks = [];
  for (let i = 0; i < SP; i++) sparks.push({ t: 9, life: 1, p: new V3(), v: new V3() });
  const sPos = new Float32Array(SP * 6);
  const sCol = new Float32Array(SP * 6);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
  sg.setAttribute('color', new THREE.BufferAttribute(sCol, 3).setUsage(THREE.DynamicDrawUsage));
  const sparkM = new THREE.LineSegments(
    sg,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  sparkM.frustumCulled = false;
  sparkM.renderOrder = 6;
  scene.add(sparkM);
  let nextS = 0;
  let live = 0;
  const v = new V3();
  const w = new V3();

  /* ---------------- flames from the pipes ---------------- */
  const FL = 20;
  const flameG = new THREE.PlaneGeometry(1, 1);
  flameG.translate(0, -0.5, 0);
  const cross = REAL.shape('flame', () => {
    const b = new THREE.BufferGeometry();
    const pos = [];
    const uv = [];
    const idx = [];
    for (const a of [0, Math.PI / 2]) {
      const i = pos.length / 3;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // it points backwards (-z)
      for (const [x, z] of [
        [-0.5, 0],
        [0.5, 0],
        [0.5, -1],
        [-0.5, -1],
      ]) {
        pos.push(x * c, x * s, z);
        uv.push(x + 0.5, -z);
      }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    b.setIndex(idx);
    return b;
  });
  flameG.dispose();
  const flameT = REAL.canvas(64, 128, (g, W, H) => {
    const q = g.createLinearGradient(0, H, 0, 0);
    q.addColorStop(0, 'rgba(120,150,255,1)');
    q.addColorStop(0.18, 'rgba(255,236,190,1)');
    q.addColorStop(0.5, 'rgba(255,150,40,.8)');
    q.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(W * 0.34, H);
    g.quadraticCurveTo(0, H * 0.5, W * 0.5, 0);
    g.quadraticCurveTo(W, H * 0.5, W * 0.66, H);
    g.filter = 'blur(5px)';
    g.fill();
  });
  const flameM = new THREE.MeshBasicMaterial({
    map: flameT,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  flameM.color.setScalar(4);
  const flames = new THREE.InstancedMesh(cross, flameM, FL);
  flames.frustumCulled = false;
  flames.renderOrder = 6;
  flames.count = 0;
  scene.add(flames);
  const fire = new Map();
  const M = new THREE.Matrix4();
  const S = new V3();
  const O = new V3();
  const Q = new THREE.Quaternion();

  const owe = new Map();
  const due = (key, n) => {
    const x = (owe.get(key) || 0) + n;
    const k = Math.floor(x);
    owe.set(key, x - k);
    return Math.min(k, 6);
  };
  const dir = new V3();
  return {
    light(look, sunDir) {
      U.sunD.value.copy(sunDir);
      U.sunC.value.copy(REAL.C(look.sun.color)).multiplyScalar(look.sun.power * 0.42);
      U.skyC.value.copy(REAL.C(look.hemi[0])).multiplyScalar(0.62 * Math.max(0.8, look.hemi[2]));
    },
    /** One car, as it stands (see rig.js). near 0..1: how much of it is worth drawing. */
    car(i, st, vx, vz, dt, near, wet) {
      const sp = st.speed;
      dir.set(Math.sin(st.yaw), 0, Math.cos(st.yaw));
      const go = sp > 1 ? v.set(vx, 0, vz).normalize() : dir;
      for (let k = 0; k < 4; k++) {
        const surf = st.surf[k];
        const hard = surf === ROAD || surf === APRON || surf === KERB;
        const sl = st.slide[k];
        const p = st.spot[k];
        skid(
          i * 4 + k,
          p,
          go,
          hard && !wet
            ? clamp((sl - 0.22) * 0.75, 0, 0.72)
            : surf === GRASS && sp > 4
              ? 0.3
              : surf === GRAVEL && sp > 3
                ? 0.25
                : 0,
          0.27,
        );
        if (near <= 0) continue;
        if (hard && !wet && sl > 0.42 && sp > 4) {
          for (let n = due(`s${i}${k}`, dt * 34 * near * Math.min(1.5, sl)); n > 0; n--)
            emit({
              p: w.copy(p).setY(p.y + 0.1),
              v: S.set(vx * 0.24 + (rnd() - 0.5) * 1.3, 0.6 + rnd() * 0.8, vz * 0.24 + (rnd() - 0.5) * 1.3),
              c: col.smoke,
              o: { life: 1.1 + rnd() * 1.1, s0: 0.28, s1: 1.7 + rnd() * 1.6, a: clamp(sl * 0.3, 0.08, 0.34) },
            });
        }
        if ((surf === GRAVEL || surf === GRASS) && sp > 5) {
          const g = surf === GRAVEL;
          for (
            let n = due(`d${i}${k}`, dt * (g ? 30 : 13) * near * Math.min(1, sp / 20) * (wet ? 0.35 : 1));
            n > 0;
            n--
          )
            emit({
              p: w.copy(p).setY(p.y + 0.12),
              v: S.set(vx * 0.3 + (rnd() - 0.5) * 2, 0.8 + rnd() * 1.6, vz * 0.3 + (rnd() - 0.5) * 2),
              c: g ? col.gravel : col.dust,
              o: { life: 0.9 + rnd() * 1.4, s0: 0.3, s1: 1.6 + rnd() * 2, a: g ? 0.38 : 0.2 },
            });
          for (let n = due(`c${i}${k}`, dt * (g ? 46 : 20) * near * Math.min(1, sp / 18)); n > 0; n--)
            emit({
              p: w.copy(p).setY(p.y + 0.05),
              v: S.set(
                vx * 0.55 + (rnd() - 0.5) * 4 - dir.x * 3,
                1.5 + rnd() * 3.6,
                vz * 0.55 + (rnd() - 0.5) * 4 - dir.z * 3,
              ),
              c: g ? col.stone : rnd() < 0.5 ? col.earth : col.grass,
              o: {
                life: 0.7 + rnd() * 0.5,
                s0: 0.018 + rnd() * 0.03,
                s1: 0.03,
                a: 1,
                kind: 1,
                g: 9.8,
                drag: 0.3,
              },
            });
        }
        // rooster tails in the wet
        if (wet && hard && sp > 9 && k > 1) {
          for (let n = due(`w${i}${k}`, dt * 26 * near * Math.min(1.3, sp / 45)); n > 0; n--)
            emit({
              p: w
                .copy(p)
                .addScaledVector(dir, -0.5)
                .setY(p.y + 0.25),
              v: S.set(vx * 0.62 + (rnd() - 0.5) * 2.4, 1.2 + rnd() * 2.2, vz * 0.62 + (rnd() - 0.5) * 2.4),
              c: col.spray,
              o: {
                life: 0.5 + rnd() * 0.75,
                s0: 0.35,
                s1: 1.7 + rnd() * 2.1,
                a: 0.17 + Math.min(0.12, sp * 0.0016),
                drag: 1.1,
              },
            });
        }
      }
    },
    /** Sparks at p, thrown along v. */
    spark(p, vx, vz, n) {
      for (let k = 0; k < Math.min(n, 40); k++) {
        const q = sparks[nextS++ % SP];
        q.t = 0;
        q.life = 0.25 + rnd() * 0.5;
        q.p.copy(p);
        q.v.set(
          vx * (0.3 + rnd() * 0.5) + (rnd() - 0.5) * 5,
          0.6 + rnd() * 3.4,
          vz * (0.3 + rnd() * 0.5) + (rnd() - 0.5) * 5,
        );
      }
      live = SP;
    },
    /** Bits of dirt and dust where something was hit. */
    burst(p, vx, vz, force) {
      for (let k = 0; k < Math.min(12, 3 + force); k++)
        emit({
          p: w.copy(p).add(S.set((rnd() - 0.5) * 0.6, rnd() * 0.5, (rnd() - 0.5) * 0.6)),
          v: S.set(vx * 0.2 + (rnd() - 0.5) * 3, 0.5 + rnd() * 2, vz * 0.2 + (rnd() - 0.5) * 3),
          c: col.dust,
          o: { life: 0.7 + rnd() * 0.8, s0: 0.3, s1: 1.3 + rnd(), a: 0.3 },
        });
    },
    /** Spray and smoke are left out of the mirror. */
    clearView(on) {
      puffs.material.visible = !on;
    },
    /** A flash from the pipes of car i. */
    backfire(i, power = 1) {
      fire.set(i, { t: 0, p: power });
    },
    update(dt, stances) {
      if (dirty) {
        mg.attributes.position.needsUpdate = mg.attributes.a.needsUpdate = true;
        dirty = false;
      }
      let n = 0;
      for (const q of puff) {
        if (!q.on) continue;
        q.t += dt;
        const u = q.t / q.life;
        if (u >= 1) {
          q.on = false;
          continue;
        }
        q.v.multiplyScalar(Math.max(0, 1 - q.drag * dt));
        q.v.y -= q.g * dt;
        q.p.addScaledVector(q.v, dt);
        if (q.kind && q.p.y < q.floor + 0.03 && q.v.y < 0) {
          q.p.y = q.floor + 0.03;
          q.v.set(q.v.x * 0.4, -q.v.y * 0.3, q.v.z * 0.4);
        }
        q.r += q.w * dt;
        const s = q.kind ? q.s0 : q.s0 + (q.s1 - q.s0) * Math.sqrt(u);
        iPos.setXYZW(n, q.p.x, q.p.y, q.p.z, s);
        const a = q.kind ? 1 : q.a * Math.min(1, u * 9) * (1 - u) ** 1.4;
        iCol.setXYZW(n, q.c.r, q.c.g, q.c.b, a);
        iMore.setXYZ(n, q.r, q.kind, q.floor);
        n++;
      }
      pg.instanceCount = n;
      puffs.visible = n > 0;
      if (n) iPos.needsUpdate = iCol.needsUpdate = iMore.needsUpdate = true;
      /* sparks */
      if (live > 0) {
        live = 0;
        sparks.forEach((q, i) => {
          q.t += dt;
          const u = q.t / q.life;
          if (u >= 1) {
            sPos.fill(0, i * 6, i * 6 + 6);
            sCol.fill(0, i * 6, i * 6 + 6);
            return;
          }
          live++;
          q.v.y -= 9.8 * dt;
          q.p.addScaledVector(q.v, dt);
          q.p.toArray(sPos, i * 6);
          sPos[i * 6 + 3] = q.p.x - q.v.x * 0.022;
          sPos[i * 6 + 4] = q.p.y - q.v.y * 0.022;
          sPos[i * 6 + 5] = q.p.z - q.v.z * 0.022;
          const k = (1 - u) * 5;
          for (const o of [0, 3]) sCol.set([k, k * 0.55 * (1 - u * 0.5), k * 0.16 * (1 - u)], i * 6 + o);
        });
        sg.attributes.position.needsUpdate = sg.attributes.color.needsUpdate = true;
      }
      sparkM.visible = live > 0;
      /* flames */
      let f = 0;
      for (const [i, q] of fire) {
        q.t += dt;
        const st = stances[i];
        if (q.t > 0.13 || !st || st.gone) {
          fire.delete(i);
          continue;
        }
        const k = q.p * (1 - q.t / 0.13) * (0.7 + rnd() * 0.6);
        for (const x of [0.2, -0.2]) {
          if (f >= FL) break;
          O.set(x, 0.42, -2.32).applyMatrix4(st.m);
          Q.setFromRotationMatrix(st.m);
          flames.setMatrixAt(f++, M.compose(O, Q, S.set(0.16 * k + 0.04, 0.16 * k + 0.04, 0.62 * k)));
        }
      }
      flames.count = f;
      flames.visible = f > 0;
      if (f) flames.instanceMatrix.needsUpdate = true;
    },
    clear() {
      for (const q of puff) q.on = false;
      for (const q of sparks) q.t = 9;
      trails.clear();
      fire.clear();
      mA.fill(0);
      dirty = true;
      live = 1;
    },
  };
}
