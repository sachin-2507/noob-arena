// What a ride leaves behind: black lines on the road, smoke off the wheels, dust from the verge, sparks.
import { mulberry } from './road.js';
/* global REAL */

let blobM = null;
/** A soft dark patch under something, for the light that cannot get there. */
export function blob(w, l, k = 0.6) {
  if (!blobM) {
    const map = REAL.canvas(64, 64, (g, n) => {
      const s = g.createRadialGradient(n / 2, n / 2, 2, n / 2, n / 2, n / 2);
      s.addColorStop(0, 'rgba(0,0,0,1)');
      s.addColorStop(0.45, 'rgba(0,0,0,0.72)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, n, n);
    });
    blobM = (o) =>
      new THREE.MeshBasicMaterial({
        map,
        color: 0,
        transparent: true,
        opacity: o,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
  }
  const m = new THREE.Mesh(blobG, blobM(k));
  m.scale.set(w, 1, l);
  m.renderOrder = 2;
  return m;
}
const blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/* ---------- lines the wheels draw ---------- */
const SEGS = 700;
function makeMarks(scene) {
  const pos = new Float32Array(SEGS * 4 * 3);
  const col = new Float32Array(SEGS * 4 * 4);
  const idx = [];
  for (let i = 0; i < SEGS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -6,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  let n = 0;
  const last = new Map();
  const side = new THREE.Vector3();
  return {
    mesh,
    /** key: which wheel; p: where it touches; k: how black (0 lifts it). */
    draw(key, p, k, w = 0.026) {
      const L = last.get(key);
      if (k < 0.04) return void last.delete(key);
      if (!L) return void last.set(key, { p: p.clone(), a: null, b: null, k: 0 });
      side.subVectors(p, L.p);
      const len = side.length();
      if (len < 0.16) return;
      if (len > 6) return void last.delete(key);
      side.set(-side.z, 0, side.x).normalize().multiplyScalar(w);
      const a = [p.x + side.x, p.y + 0.008, p.z + side.z];
      const b = [p.x - side.x, p.y + 0.008, p.z - side.z];
      const a0 = L.a || [L.p.x + side.x, L.p.y + 0.008, L.p.z + side.z];
      const b0 = L.b || [L.p.x - side.x, L.p.y + 0.008, L.p.z - side.z];
      const i = (n++ % SEGS) * 4;
      pos.set([...a0, ...b0, ...a, ...b], i * 3);
      for (let q = 0; q < 4; q++) col.set([0.012, 0.011, 0.01, (q < 2 ? L.k : k) * 0.7], (i + q) * 4);
      g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
      last.set(key, { p: p.clone(), a, b, k });
    },
    lift: () => last.clear(),
    dispose() {
      g.dispose();
      m.dispose();
      mesh.removeFromParent();
    },
  };
}

/* ---------- smoke, dust and sparks: soft dots that grow and fade ---------- */
const DOTS = 260;
let puffM = null; // (one for every road, so its shader is made once)
function makePuffs(scene) {
  const pos = new Float32Array(DOTS * 3);
  const dat = new Float32Array(DOTS * 4); // size, strength, turn, hot
  const tint = new Float32Array(DOTS * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('dat', new THREE.BufferAttribute(dat, 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 3).setUsage(THREE.DynamicDrawUsage));
  const m = (puffM ||= new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { hi: { value: 720 } },
    vertexShader: `attribute vec4 dat; attribute vec3 tint; varying vec4 vD; varying vec3 vT; uniform float hi;
void main() { vD = dat; vT = tint; vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p;
  gl_PointSize = min( 420.0, dat.x * projectionMatrix[1][1] * hi * 0.5 / max( 0.3, - p.z ) ); if ( dat.y <= 0.0 ) gl_Position = vec4( 0.0, 0.0, 9.0, 1.0 ); vD.y *= smoothstep( 0.5, 1.6, - p.z ); }`,
    fragmentShader: `varying vec4 vD; varying vec3 vT;
float h( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 43758.5 ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + 1.0 ), f.x ), f.y ); }
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length( q );
  float c = cos( vD.z ), s = sin( vD.z ); vec2 u = mat2( c, - s, s, c ) * q;
  float a = smoothstep( 1.0, 0.1, r + ( n2( u * 2.3 + vD.z * 3.0 ) - 0.5 ) * 0.9 * ( 1.0 - vD.w ) ) * vD.y;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( vT * ( 1.0 + vD.w * 5.0 - 0.18 * q.y ), a );
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  }));
  const mesh = new THREE.Points(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  scene.add(mesh);
  const list = Array.from({ length: DOTS }, () => ({
    t: 1,
    life: 1,
    v: new THREE.Vector3(),
    size: 0,
    grow: 0,
    k: 0,
    turn: 0,
    hot: 0,
    drop: 0,
  }));
  let n = 0;
  return {
    mesh,
    m,
    add(
      p,
      v,
      { size = 0.3, grow = 1.4, life = 0.9, k = 0.3, color = [0.6, 0.57, 0.52], hot = 0, drop = -0.3 } = {},
    ) {
      const i = n++ % DOTS;
      const o = list[i];
      Object.assign(o, { t: 0, life, size, grow, k, turn: n * 1.7, hot, drop });
      o.v.copy(v);
      pos.set([p.x, p.y, p.z], i * 3);
      tint.set(color, i * 3);
    },
    step(dt) {
      let any = false;
      for (let i = 0; i < DOTS; i++) {
        const o = list[i];
        if (o.t >= 1) {
          dat[i * 4 + 1] = 0;
          continue;
        }
        any = true;
        o.t = Math.min(1, o.t + dt / o.life);
        o.v.y -= o.drop * dt;
        if (!o.hot) o.v.multiplyScalar(Math.exp(-2.2 * dt));
        pos[i * 3] += o.v.x * dt;
        pos[i * 3 + 1] += o.v.y * dt;
        pos[i * 3 + 2] += o.v.z * dt;
        dat[i * 4] = o.size + o.grow * (1 - (1 - o.t) ** 2);
        dat[i * 4 + 1] = o.t >= 1 ? 0 : o.k * (1 - o.t) * Math.min(1, o.t * 9 + (o.hot ? 1 : 0.15));
        dat[i * 4 + 2] = o.turn + o.t * 0.7;
        dat[i * 4 + 3] = o.hot;
      }
      mesh.visible = any;
      if (any) for (const a of ['position', 'dat', 'tint']) g.attributes[a].needsUpdate = true;
    },
    clear() {
      for (const o of list) o.t = 1;
    },
    dispose() {
      g.dispose();
      mesh.removeFromParent();
    },
  };
}

/* ---------- all of it, per rider ---------- */
export function makeFx(scene, look) {
  const marks = makeMarks(scene);
  const puffs = makePuffs(scene);
  const rnd = mulberry(77);
  const j = (k) => (rnd() - 0.5) * 2 * k;
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  const back = new THREE.Vector3();
  const dust = look.dust || [0.5, 0.42, 0.3];
  const due = new Map();
  return {
    puffs,
    marks,
    /** A rider's wheels: o = { key, root (its group), board (its board group), slide, v, off (metres into the verge) }. */
    wheels(dt, o) {
      const k = o.slide > 0.55 && o.v > 5 ? (o.slide - 0.45) * Math.min(1, o.v / 12) * 1.6 : 0;
      o.root.updateMatrixWorld();
      for (const [i, z] of [0.315, -0.315].entries()) {
        p.set(0, 0, z).applyMatrix4(o.board.matrixWorld);
        marks.draw(`${o.key}${i}`, p, o.off > 0 ? 0 : Math.min(1, k));
        const off = o.off > 0 && o.v > 3;
        if (!k && !off) continue;
        const rate = off ? 26 : o.light ? 12 : 30;
        const q = (due.get(o.key + i) || 0) + dt * rate;
        due.set(o.key + i, q % 1);
        for (let n = Math.floor(q); n > 0; n--) {
          back.set(0, 0, 1).transformDirection(o.root.matrixWorld);
          v.copy(back)
            .multiplyScalar(o.v * 0.32)
            .add(back.set(j(0.5), 0.35 + rnd() * 0.5, j(0.5)));
          p.y += 0.04;
          if (off) puffs.add(p, v, { size: 0.25, grow: 1.9, life: 1.1, k: 0.34, color: dust });
          else
            puffs.add(p, v, {
              size: 0.12,
              grow: 1.1 + o.v * 0.035,
              life: 0.65 + rnd() * 0.5,
              k: 0.2 * Math.min(1, k),
              color: [0.62, 0.59, 0.55],
            });
        }
      }
    },
    /** Metal and gloves on tarmac. */
    sparks(at, dir, n = 6) {
      for (let i = 0; i < n; i++) {
        v.copy(dir)
          .multiplyScalar(0.55 + rnd() * 0.4)
          .add(back.set(j(1.2), 0.8 + rnd() * 1.8, j(1.2)));
        puffs.add(at, v, {
          size: 0.035,
          grow: -0.02,
          life: 0.25 + rnd() * 0.3,
          k: 1,
          color: [1, 0.55, 0.18],
          hot: 1,
          drop: 9,
        });
      }
    },
    cloud(at, n = 10) {
      for (let i = 0; i < n; i++)
        puffs.add(at, v.set(j(2), 0.5 + rnd() * 1.2, j(2)), {
          size: 0.4,
          grow: 2.2,
          life: 0.9 + rnd() * 0.6,
          k: 0.3,
          color: dust,
        });
    },
    step(dt, hi) {
      puffs.m.uniforms.hi.value = hi;
      puffs.step(dt);
    },
    clear() {
      marks.lift();
      puffs.clear();
    },
    dispose() {
      marks.dispose();
      puffs.dispose();
    },
  };
}
