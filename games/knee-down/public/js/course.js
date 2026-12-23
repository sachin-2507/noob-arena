// The circuit itself: road with its rubber and paint, kerbs, asphalt run-off, grass and gravel, barriers, air
// fences and boards. What stands round it (stands, pits, gantry, marshals) is in venue.js.
//
// Everything between the barriers is drawn out along the lap from cross-sections (Ribbons), whose widths change
// from metre to metre with the room the path leaves (track.js).
import { HW } from './data.js';
import { KERB } from './track.js';
import { sm, clamp } from './land.js';
import { crowd, flags } from './crowd.js';
import { buildVenue } from './venue.js';
import * as TX from './tex.js';
/* global REAL */

const PI = Math.PI;

/** Shapes drawn out along the lap, joined into one mesh per material and stretch of road. */
export class Ribbons {
  constructor(path, parts = 12) {
    this.path = path;
    this.parts = parts;
    this.sets = new Map();
  }
  /**
   * pts: the cross-section [[lateral m, height m], ...] seen along the way (its left side is the outside); each
   * a number or a function of the sample.
   * o: keep(i), ul / vl: metres one picture covers across / along, along: the picture runs along the road
   * (1 or -1), flat: the picture lies on the ground as seen from above, color(i, k), round: smooth across,
   * step: use every n-th sample, extra(i, lat): four more numbers per corner (attribute aWay).
   */
  add(mat, pts, o = {}) {
    const { path, parts } = this;
    const { M, X, Y, Z, SX, SZ, ds } = path;
    const st = o.step || 2;
    const { ul = 1, vl = 1 } = o;
    const n = pts.length;
    const num = (v, i) => (typeof v === 'function' ? v(i) : v);
    const one = [1, 1, 1];
    // the cross-section at a sample, with its normals and how far along it each point is
    const cut = (i) => {
      const P = pts.map(([a, h]) => [num(a, i), num(h, i)]);
      const len = [0];
      const nor = [];
      for (let k = 1; k < n; k++) {
        const [dl, dh] = [P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]];
        const l = Math.hypot(dl, dh);
        len.push(len[k - 1] + l);
        nor.push(l > 1e-5 ? [-dh / l, dl / l] : [0, 1]);
      }
      const nAt = (k, e) => {
        if (!o.round) return nor[k];
        const a = nor[Math.max(0, k + e - 1)];
        const b = nor[Math.min(n - 2, k + e)];
        const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
        return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
      };
      return { P, len, nAt };
    };
    for (let part = 0; part < parts; part++) {
      const i0 = Math.round((part * M) / parts / st) * st;
      const i1 = part === parts - 1 ? M : Math.round(((part + 1) * M) / parts / st) * st;
      const key = `${mat.uuid}|${part}`;
      let s = this.sets.get(key);
      if (!s) this.sets.set(key, (s = { mat, o, pos: [], nor: [], uv: [], col: [], way: [], idx: [] }));
      const rows = [];
      for (let i = i0; i < i1; i += st) rows.push([i, null]);
      rows.push([i1, null]);
      for (const r of rows) if (!o.keep || o.keep(r[0] % M)) r[1] = cut(r[0] % M);
      for (let k = 0; k < n - 1; k++) {
        let prev = -1;
        for (const [i, c] of rows) {
          if (!c) {
            prev = -1;
            continue;
          }
          const base = s.pos.length / 3;
          const j = i % M;
          for (const e of [0, 1]) {
            const [lat, h] = c.P[k + e];
            const [x, z] = [X[j] + SX[j] * lat, Z[j] + SZ[j] * lat];
            s.pos.push(x, Y[j] + h, z);
            const [a, b] = c.nAt(k, e);
            s.nor.push(SX[j] * a, b, SZ[j] * a);
            const u = c.len[k + e] / ul;
            const v = (i * ds) / vl;
            if (o.flat) s.uv.push(x / ul, z / ul);
            else if (o.along) s.uv.push(v * o.along, u);
            else s.uv.push(u, v);
            const q = o.color ? o.color(j, k, e, i) : one;
            if (typeof q === 'number') s.col.push(q, q, q);
            else s.col.push(q[0], q[1], q[2]);
            if (o.extra) s.way.push(...o.extra(i, lat));
          }
          if (prev >= 0) s.idx.push(prev, prev + 1, base, prev + 1, base + 1, base);
          prev = base;
        }
      }
    }
    return this;
  }
  build(scene) {
    for (const { mat, o, pos, nor, uv, col, way, idx } of this.sets.values()) {
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      if (way.length) g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 4));
      g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : idx);
      const m = new THREE.Mesh(g, mat);
      m.castShadow = o.cast !== false && !mat.transparent;
      m.receiveShadow = o.receive !== false;
      m.matrixAutoUpdate = false;
      if (o.order) m.renderOrder = o.order;
      if (o.name) m.name = o.name;
      scene.add(m);
    }
    this.sets.clear();
  }
}
/** A cross-section given outwards from the road, put on side f (its points in the order Ribbons wants). */
export const beside = (f, pts) => {
  const p = pts.map(([a, h]) => [typeof a === 'function' ? (i) => a(i) * f : a * f, h]);
  return f > 0 ? p : p.reverse();
};

/* ================================ the road ================================ */
const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f * 2 });
/** What has happened to 60 m of road: green its joints and sealed cracks, blue drips and scrapes, red new asphalt. */
function marksTex(low) {
  const [w, h] = low ? [512, 1024] : [1024, 2048];
  const rnd = REAL.rng(5);
  return REAL.canvas(
    w,
    h,
    (g) => {
      const kx = w / 14;
      const ky = h / 60;
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      // a length where the surface was laid again
      for (const [x, y, a, b] of [
        [0, 9, 14, 11],
        [7.1, 38, 6.9, 7],
      ]) {
        g.fillStyle = 'rgb(120,0,0)';
        g.fillRect(x * kx, y * ky, a * kx, b * ky);
        g.strokeStyle = 'rgb(0,110,0)';
        g.lineWidth = 0.04 * kx;
        g.strokeRect(x * kx, y * ky, a * kx, b * ky);
      }
      // the seam between two lanes of laying
      g.strokeStyle = 'rgb(0,120,0)';
      g.lineWidth = 0.035 * kx;
      g.beginPath();
      for (let y = 0; y <= 60; y += 0.5) g.lineTo((7 + Math.sin(y * 0.8) * 0.02) * kx, y * ky);
      g.stroke();
      for (let i = 0; i < 6; i++) {
        let x = rnd() * 14;
        let y = rnd() * 54 + 1;
        let a = rnd() * 6.3;
        g.lineWidth = (0.02 + rnd() * 0.03) * kx;
        g.beginPath();
        g.moveTo(x * kx, y * ky);
        for (let k = 0; k < 22; k++) {
          a += (rnd() - 0.5) * 0.9;
          x += Math.cos(a) * 0.2;
          y += Math.sin(a) * 0.2;
          g.lineTo(x * kx, y * ky);
        }
        g.stroke();
      }
      // drips, scrapes where somebody slid, the odd black stripe of a locked wheel
      for (let i = 0; i < 46; i++) {
        const r = 0.03 + rnd() ** 3 * 0.35;
        g.fillStyle = `rgba(0,0,${120 + Math.floor(rnd() * 120)},${0.25 + rnd() * 0.4})`;
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, r * kx, r * ky * (1 + rnd() * 3), 0, 0, 7);
        g.fill();
      }
      g.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const x = (1.5 + rnd() * 11) * kx;
        const y = rnd() * 46 * ky;
        const l = (5 + rnd() * 9) * ky;
        const q = g.createLinearGradient(0, y, 0, y + l);
        const v = 90 + Math.floor(rnd() * 120);
        q.addColorStop(0, 'rgba(0,0,0,0)');
        q.addColorStop(0.2, `rgb(0,0,${v})`);
        q.addColorStop(1, 'rgba(0,0,0,0)');
        g.strokeStyle = q;
        g.lineWidth = (0.06 + rnd() * 0.09) * kx;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + (rnd() - 0.5) * kx, y + l / 2, x + (rnd() - 0.5) * 2.2 * kx, y + l);
        g.stroke();
      }
    },
    { srgb: false, repeat: true },
  );
}
/** How black with rubber the line is, 0-1: most where everyone brakes, leans and opens the throttle. */
function rubber(path) {
  const { M, VP, K, ds } = path;
  const out = new Float32Array(M + 1);
  const n = Math.round(25 / ds);
  for (let i = 0; i < M; i++) {
    const a = (VP[(i + n) % M] - VP[(i - n + M) % M]) / 50; // change of speed per metre
    out[i] = clamp(0.25 + (a < 0 ? -a * 2.4 : a * 1.5) + Math.abs(K[i]) * 14, 0, 1);
  }
  out[M] = out[0];
  return out;
}
const asphalt = (look, o = {}) => {
  const base = REAL.mat('track', { local: true });
  return new THREE.MeshStandardMaterial({
    map: base.map,
    normalMap: base.normalMap,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: look.sheen || 0.8,
    ...o,
  });
};
const WAY_V = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aWay; varying vec4 vWay;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = aWay;');
};
function roadMaterial({ low, look }) {
  const m = asphalt(look, po(-2));
  const u = {
    rdMk: { value: marksTex(low) },
    rdTone: { value: REAL.C(look.asphalt || '#ffffff') },
    rdDust: { value: new THREE.Vector4(...REAL.C(look.dust || '#8a8272').toArray(), look.dustAmount ?? 0.3) },
  };
  m.userData.marks = u.rdMk.value;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    WAY_V(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vWay; uniform sampler2D rdMk; uniform vec3 rdTone; uniform vec4 rdDust; float rdP, rdS, rdR;',
      )
      .replace(
        '#include <map_fragment>',
        `
  vec3 rdA = texture2D( map, vUv ).rgb, rdB = texture2D( map, vUv.yx * 0.231 + 0.4 ).rgb;
  diffuseColor.rgb = mix( rdA, rdB, 0.35 ) * rdTone;
  vec4 rdM = texture2D( rdMk, vec2( vWay.x / 14.0 + 0.5, vWay.y / 60.0 ) );
  float rdN = rlNoise( vec2( vWay.x * 0.9, vWay.y * 0.05 ) ), rdN2 = rlNoise( vWay.xy * 0.045 );
  diffuseColor.rgb *= 0.86 + 0.28 * rdN2;
  diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.8, 0.8, 0.82 ), rdM.r * 2.0 );
  // rubber laid down by thousands of laps: a broad dark band on the line, blacker in its middle, drawn out in streaks
  float rdL = vWay.x - vWay.z;
  float rdW = exp( - pow( rdL / 2.0, 2.0 ) ), rdC = exp( - pow( rdL / 0.75, 2.0 ) );
  float rdT = rlNoise( vec2( vWay.x * 6.0, vWay.y * 0.012 ) ), rdT2 = rlNoise( vec2( vWay.x * 15.0 + 7.0, vWay.y * 0.028 ) );
  rdR = ( rdW * 0.55 + rdC * 0.4 ) * ( 0.3 + 0.7 * vWay.w ) * ( 0.55 + 0.6 * rdT ) + vWay.w * exp( - pow( rdL / 3.4, 2.0 ) ) * smoothstep( 0.6, 0.86, rdT2 ) * 0.34;
  rdR = clamp( rdR + rdM.b * 0.4 * ( 0.3 + vWay.w ), 0.0, 1.0 );
  diffuseColor.rgb *= 1.0 - 0.66 * rdR;
  diffuseColor.rgb *= 1.0 - 0.6 * rdM.g;
  // the white line along each edge, worn and marked by tyres
  float rdX = abs( vWay.x ), rdE = fwidth( vWay.x ) * 0.8 + 0.004;
  rdP = smoothstep( 6.66 - rdE, 6.66 + rdE, rdX ) * smoothstep( 6.85 + rdE, 6.85 - rdE, rdX );
  rdP *= 0.94 - 0.5 * smoothstep( 0.55, 0.85, rlNoise( vWay.xy * vec2( 2.1, 0.5 ) ) ) - 0.35 * rdR;
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.72, 0.70 ) * ( 0.8 + 0.7 * rdA.g ), clamp( rdP, 0.0, 1.0 ) );
  // dust and sand that has blown in from the sides
  rdS = smoothstep( 4.4, 7.4, rdX + ( rlNoise( vWay.xy * vec2( 0.4, 0.09 ) ) - 0.5 ) * 4.0 ) * rdDust.a * ( 0.35 + 0.65 * rdN ) * ( 1.0 - rdW * 0.9 );
  diffuseColor.rgb = mix( diffuseColor.rgb, rdDust.rgb * ( 0.8 + 0.5 * rdA.g ), clamp( rdS, 0.0, 1.0 ) );
`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  roughnessFactor = clamp( roughnessFactor - rdP * 0.25 - rdM.g * 0.25 - rdR * ${look.night ? '0.3' : '0.2'} + rdS * 0.3, 0.04, 1.0 );`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
  { float k = 0.36 + 0.3 * rdR - 0.2 * clamp( rdS, 0.0, 1.0 ); material.specularColor *= k; material.specularF90 *= k; }`,
      );
  };
  m.customProgramCacheKey = () => `road${!!look.night}`;
  if (look.night) m.userData.shiny = true;
  return REAL.patch(m, { macro: 0.001 });
}
/** Asphalt beyond the kerbs, painted in bands of the country's colours where riders run wide. */
function apronMaterial({ look }) {
  const m = asphalt(look, po(-1));
  const c = (look.apron || ['#1f7a3c', '#e8e6e0', '#b8281f']).map((h) => REAL.C(h));
  const u = {
    rdTone: { value: REAL.C(look.asphalt || '#ffffff').multiplyScalar(1.12) },
    apA: { value: c[0] },
    apB: { value: c[1] },
    apC: { value: c[2] },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    WAY_V(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vWay; uniform vec3 rdTone, apA, apB, apC; float rdP;',
      )
      .replace(
        '#include <map_fragment>',
        `
  vec3 rdA = texture2D( map, vUv ).rgb, rdB = texture2D( map, vUv.yx * 0.231 + 0.4 ).rgb;
  diffuseColor.rgb = mix( rdA, rdB, 0.35 ) * rdTone * ( 0.86 + 0.28 * rlNoise( vWay.xy * 0.06 ) );
  // vWay: metres from the edge of the road, metres along, how painted, metres of asphalt
  float b = ( vWay.x - 1.55 ) / 1.05, e = fwidth( b ) + 0.01;
  vec3 pc = mix( apA, apB, smoothstep( 1.0 - e, 1.0 + e, b ) ); pc = mix( pc, apC, smoothstep( 2.0 - e, 2.0 + e, b ) );
  rdP = smoothstep( - e, e, b ) * smoothstep( 3.0 + e, 3.0 - e, b ) * smoothstep( 0.4, 0.6, vWay.z );
  float wear = smoothstep( 0.42, 0.8, rlNoise( vWay.xy * vec2( 1.7, 0.16 ) ) ) * 0.42 + smoothstep( 0.6, 0.9, rlNoise( vec2( vWay.x * 9.0, vWay.y * 0.05 ) ) ) * 0.4;
  rdP *= 0.95 - wear;
  diffuseColor.rgb = mix( diffuseColor.rgb, pc * ( 0.72 + 0.8 * rdA.g ), clamp( rdP, 0.0, 1.0 ) );
  // black marks of those who came through here
  diffuseColor.rgb *= 1.0 - 0.5 * smoothstep( 0.66, 0.9, rlNoise( vec2( vWay.x * 5.0 - vWay.y * 0.09, vWay.y * 0.03 ) ) ) * vWay.z;
`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n  roughnessFactor = clamp( roughnessFactor - rdP * 0.22, 0.04, 1.0 );',
      )
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\n  material.specularColor *= 0.45; material.specularF90 *= 0.45;',
      );
  };
  m.customProgramCacheKey = () => 'apron';
  return REAL.patch(m, { macro: 0.001 });
}
/** Gravel, raked in furrows along the road. */
function gravelMaterial(tone) {
  const base = REAL.mat('ballast', { local: true });
  const m = new THREE.MeshStandardMaterial({
    map: base.map,
    normalMap: base.normalMap,
    roughness: 0.97,
    ...po(-2),
  });
  m.normalScale.set(0.8, 0.8);
  const u = { grTone: { value: REAL.C(tone) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    WAY_V(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vWay; uniform vec3 grTone;')
      .replace(
        '#include <map_fragment>',
        `
  vec3 gA = texture2D( map, vUv ).rgb, gB = texture2D( map, vUv.yx * 0.27 + 0.3 ).rgb;
  float gL = dot( mix( gA, gB, 0.4 ), vec3( 0.333 ) );
  float gW = fwidth( vWay.x );
  float rake = sin( ( vWay.x + ( rlNoise( vWay.xy * vec2( 0.3, 0.05 ) ) - 0.5 ) * 0.7 ) * 6.2831853 / 0.46 ) * smoothstep( 0.4, 0.06, gW );
  diffuseColor.rgb = grTone * ( 0.6 + 1.35 * gL ) * ( 1.0 + 0.15 * rake ) * ( 0.88 + 0.24 * rlNoise( vWay.xy * 0.08 ) );
  // furrows ploughed by wheels that ended up in here
  float gT = smoothstep( 0.77, 0.86, rlNoise( vec2( vWay.x * 0.55 - vWay.y * 0.055, vWay.y * 0.012 + 3.0 ) ) );
  diffuseColor.rgb *= 1.0 - 0.26 * gT;
`,
      );
  };
  m.customProgramCacheKey = () => 'gravel';
  return REAL.patch(m, { matte: true });
}

/** A picture for a kerb: blocks of two colours, 1.5 m each, scuffed and rubbed. */
const kerbTex = (a, b) =>
  REAL.canvas(
    128,
    512,
    (g, w, h) => {
      const rnd = REAL.rng(8);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = k % 2 ? a : b;
        g.fillRect(0, (k * h) / 4, w, h / 4);
        g.fillStyle = 'rgba(0,0,0,.5)';
        g.fillRect(0, (k * h) / 4, w, 3);
      }
      // chips and scrapes, and dust that has settled along the foot
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = `rgba(${rnd() < 0.75 ? '52,49,46' : '168,164,156'},${0.06 + rnd() * 0.22})`;
        const s = rnd() ** 5 * 3;
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, 0.5 + s * 0.5, 0.5 + s, rnd() * 3, 0, 7);
        g.fill();
      }
      // black where tyres have run over it, along the way
      for (let i = 0; i < 70; i++) {
        g.fillStyle = `rgba(24,23,23,${0.05 + rnd() * 0.16})`;
        g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 30 + rnd() * 190);
      }
      const q = g.createLinearGradient(0, 0, w, 0);
      q.addColorStop(0, 'rgba(70,66,60,.42)');
      q.addColorStop(0.2, 'rgba(70,66,60,.08)');
      q.addColorStop(0.75, 'rgba(70,66,60,.05)');
      q.addColorStop(1, 'rgba(70,66,60,.5)');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
    },
    { repeat: true },
  );
const std = (p, o = {}) => REAL.patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...p }), o);

/** Three-beam steel guard rail: 4 m of it, with its posts, and the bumps to go with it. */
function railTex() {
  const [w, h] = [512, 256];
  const top = (y) => {
    // the three beams, each a W pressed out of sheet
    for (const c of [0.2, 0.5, 0.8]) {
      const t = (y / h - c) / 0.125;
      if (Math.abs(t) < 1) return 0.5 + 0.5 * Math.cos(t * PI * 2) * (1 - t * t * 0.3);
    }
    return -1;
  };
  const map = REAL.canvas(
    w,
    h,
    (g) => {
      const d = g.createImageData(w, h);
      const N = REAL.noise;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const t = top(y);
          const post = Math.abs(((x + 128) % 256) - 128) < 9;
          if (t < 0 && !post) continue;
          const n = N.at(N.cloud(), x, y) - 0.5;
          const s = N.at(N.streak(), x, y >> 1);
          let v = t < 0 ? 92 : 168 + t * 30 + n * 46 - s * 26;
          // a joint with its bolts every 4 m
          if (t >= 0 && x < 3) v *= 0.45;
          if (t >= 0 && x % 256 > 10 && x % 256 < 16 && t > 0.75) v *= 0.55;
          const rust = Math.max(0, n * 1.6 - 0.35 + s * 0.2);
          d.data[i] = v + rust * 40;
          d.data[i + 1] = v - rust * 30;
          d.data[i + 2] = v * 1.02 - rust * 70;
          d.data[i + 3] = 255;
        }
      g.putImageData(d, 0, 0);
    },
    { repeat: true },
  );
  const nrm = REAL.canvas(
    8,
    h,
    (g) => {
      for (let y = 0; y < h; y++) {
        const a = Math.max(0, top(y - 1));
        const b = Math.max(0, top(y + 1));
        const k = (b - a) * 9;
        const l = Math.hypot(k, 1);
        g.fillStyle = `rgb(128,${Math.round((k / l) * 0.5 * 255 + 128)},${Math.round((1 / l) * 127 + 128)})`;
        g.fillRect(0, y, 8, 1);
      }
    },
    { srgb: false, repeat: true },
  );
  return { map, normalMap: nrm };
}
/** Catch fence: posts, cables and mesh, 5 m of it. */
const fenceTex = () =>
  REAL.canvas(
    512,
    512,
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = 'rgba(150,154,158,.62)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let k = -h; k < w + h; k += 16) {
        g.moveTo(k, 0);
        g.lineTo(k + h, h);
        g.moveTo(k, h);
        g.lineTo(k + h, 0);
      }
      g.stroke();
      g.strokeStyle = 'rgba(190,194,198,.95)';
      g.lineWidth = 4;
      for (const y of [10, h * 0.25, h * 0.5, h * 0.75, h - 6]) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      const q = g.createLinearGradient(0, 0, 16, 0);
      q.addColorStop(0, '#54585c');
      q.addColorStop(0.4, '#b4b8bb');
      q.addColorStop(1, '#4a4e52');
      g.fillStyle = q;
      g.fillRect(0, 0, 16, h);
    },
    { repeat: true },
  );
const softTex = () =>
  REAL.canvas(
    256,
    128,
    (g, w, h) => {
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, 'rgba(255,255,255,.2)');
      q.addColorStop(1, 'rgba(0,0,0,.35)');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(0,0,0,.6)';
      for (const x of [0, 126]) g.fillRect(x, 0, 3, h);
      g.fillStyle = 'rgba(20,20,22,.8)';
      for (const y of [30, 92]) g.fillRect(0, y, w, 7);
      const rnd = REAL.rng(4);
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `rgba(20,18,16,${rnd() * 0.25})`;
        g.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 60, 1 + rnd() * 5);
      }
    },
    { repeat: true },
  );

/* ================================ the course ================================ */
/** ctx: see world.js. Fills ctx.lamps, ctx.flagList, ctx.circles; returns what world.js needs to run it. */
export function buildCourse(ctx) {
  const { path, land, look, low, night, city, group } = ctx;
  const { M, ds, L, SX, SZ, X, Y, Z, TX: TXa, TZ: TZa, K, corners } = path;
  const { PL, PR, GL, GRV, VL, VR, KL, KR, line } = path;
  const ribbons = new Ribbons(path, low ? 10 : 14);
  const mats = {
    steel: REAL.vm('steel', { rough: 0.5 }),
    plain: REAL.vm('plain', { rough: 0.6 }),
    conc: REAL.vm('concrete', { macro: 0.14 }),
  };
  const { plain } = mats;
  const concL = REAL.vm('concrete', { local: true, macro: 0.16 });
  const wall = (f) => (i) => path.wall(i, f);
  const ramp = (A) => {
    // kerbs rise out of the road over a couple of metres
    const n = Math.round(2.5 / ds);
    return Float32Array.from({ length: M }, (_, i) => {
      let s = 0;
      for (let q = -n; q <= n; q++) s += A[(i + q + M) % M];
      return s / (2 * n + 1);
    });
  };

  /* ---------- road and kerbs ---------- */
  const road = roadMaterial({ low, look });
  ctx.own.push(road.userData.marks);
  const rub = rubber(path);
  ribbons.add(
    road,
    (low ? [-HW, 0, HW] : [-HW, -HW / 2, 0, HW / 2, HW]).map((x) => [x, 0.05]),
    {
      ul: 1.1,
      vl: 1.1,
      cast: false,
      name: 'road',
      extra: (i, lat) => [lat, i * ds, line[i % M], rub[i % M]],
    },
  );
  const kerb = std({ map: kerbTex(...look.kerb), roughness: 0.55, ...po(-3) });
  const apron = apronMaterial({ look });
  const gravel = gravelMaterial(look.gravel || '#b9a582');
  const [vName, vTone, vOpt, vTile] = look.verge;
  const verge = REAL.vm(vName, { local: true, matte: true, macro: 0.22, ...vOpt });
  for (const f of [-1, 1]) {
    const [P, G, V, Kb] = f > 0 ? [PR, GRV, VR, KR] : [PL, GL, VL, KL];
    const up = ramp(Kb);
    const W = wall(f);
    // it climbs from the track to a rounded crest and falls back to the run-off
    ribbons.add(
      kerb,
      beside(f, [
        [HW - 0.02, 0.052],
        [HW + 0.3, (i) => 0.055 + 0.04 * up[i]],
        [HW + 1, (i) => 0.055 + 0.075 * up[i]],
        [HW + KERB, (i) => 0.052 + 0.02 * up[i]],
      ]),
      { ul: 1.6, vl: 6, cast: false, round: true, keep: (i) => up[i] > 0.02 },
    );
    const painted = (i) => clamp(up[i] * 1.4, 0, 1);
    ribbons.add(
      apron,
      beside(f, [
        [HW - 0.02, 0.046],
        [(i) => HW + P[i], 0.036],
      ]),
      {
        ul: 1.1,
        vl: 1.1,
        cast: false,
        keep: (i) => P[i] > 0.15,
        extra: (i, lat) => [Math.abs(lat) - HW, i * ds, painted(i % M), P[i % M]],
      },
    );
    // the verge, mown in strips; past the barrier it goes on for a few metres and dips under the land
    const mown = (i, k, e, n) => {
      const s = Math.floor((n * ds) / 11) % 2 ? 0.93 : 1.05;
      const q = 0.94 + 0.12 * REAL.hash(Math.floor((n * ds) / 23), f + 5);
      return vTone.map((c) => c * (look.mown === false ? q : s * q));
    };
    ribbons.add(
      verge,
      beside(f, [
        [(i) => HW + Math.max(0, P[i] - 0.05), 0.034],
        [(i) => HW + P[i] + (W(i) - HW - P[i]) * 0.4, 0.024],
        [W, 0.015],
        [(i) => W(i) + V[i] - 0.6, -0.03],
        [(i) => W(i) + V[i] + 0.5, -0.9],
      ]),
      { ul: vTile, flat: true, cast: false, color: mown },
    );
    // the gravel bed: deep in the middle, a lip of grass left before the barrier
    const a0 = (i) => HW + Math.max(P[i], up[i] * KERB) + 0.7;
    const a1 = (i) => a0(i) + Math.max(0, W(i) - 2.6 - a0(i)) * sm(0.05, 0.9, G[i]);
    if (!city)
      ribbons.add(
        gravel,
        beside(f, [
          [a0, 0.045],
          [(i) => a0(i) + (a1(i) - a0(i)) * 0.12, 0.052],
          [(i) => a0(i) + (a1(i) - a0(i)) * 0.9, 0.052],
          [a1, 0.03],
        ]),
        {
          ul: 0.75,
          flat: true,
          cast: false,
          keep: (i) => G[i] > 0.06 && W(i) - a0(i) > 5,
          extra: (i, lat) => [Math.abs(lat), i * ds, 0, 0],
        },
      );
  }

  /* ---------- barriers ---------- */
  const ads = TX.adAtlas();
  const adMat = std({
    map: ads.tex,
    roughness: 0.42,
    metalness: 0.05,
    emissive: night ? 0xffffff : 0x000000,
    emissiveMap: night ? ads.tex : null,
    emissiveIntensity: night ? 0.55 : 0,
    side: THREE.DoubleSide,
  });
  const isSoft = (f) => (i) => path.soft(i, f);
  const { wall: wk } = look;
  const pitWall = (i) => path.inPit(i * ds);
  const hard = (f) => (i) => wk.kind !== 'rail' || (f > 0 && pitWall(i));
  if (wk.kind === 'rail') {
    const t = railTex();
    const rail = std({
      ...t,
      metalness: 0.75,
      roughness: 0.48,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      normalScale: new THREE.Vector2(0.8, 0.8),
    });
    for (const f of [-1, 1])
      ribbons.add(
        rail,
        [
          [(i) => path.wall(i, f) * f, 0.08],
          [(i) => path.wall(i, f) * f, 1.2],
        ],
        { ul: 1.12, vl: 4, along: 1, keep: (i) => !hard(f)(i) },
      );
  }
  for (const f of [-1, 1]) {
    const W = (a) => (i) => path.wall(i, f) + a;
    ribbons.add(
      concL,
      beside(f, [
        [W(0.02), 0],
        [W(0.05), 1.08],
        [W(0.33), 1.08],
        [W(0.36), 0],
      ]),
      {
        ul: 3,
        vl: 3,
        keep: hard(f),
        color: (i, k, e, n) => {
          // each piece is 5 m long with an open joint, some of them newer than others
          const q = (n * ds) / 5;
          const c = wk.color || [0.86, 0.84, 0.8];
          const a = 0.84 + 0.2 * REAL.hash(Math.floor(q), f + 3);
          return c.map((v) => v * a);
        },
      },
    );
    // cushions of air in a tough skin, strapped together, a stack of tyres behind them
    const bulge = 1.35;
    ribbons.add(
      std({ map: softTex(), roughness: 0.46 }),
      beside(f, [
        [W(-bulge + 0.16), 0.03],
        [W(-bulge), 0.34],
        [W(-bulge + 0.02), 0.95],
        [W(-bulge + 0.2), 1.24],
        [W(-0.3), 1.27],
        [W(-0.06), 1.1],
        [W(-0.02), 0.1],
      ]),
      {
        ul: 1.25,
        vl: 3,
        along: 1,
        round: true,
        keep: isSoft(f),
        color: (i, k, e, n) => (Math.floor((n * ds) / 6) % 2 ? look.soft[0] : look.soft[1]),
      },
    );
    if (wk.stripe)
      ribbons.add(
        plain,
        beside(f, [
          [W(-0.01), 0.78],
          [W(-0.004), 1.0],
        ]),
        { keep: hard(f), cast: false, color: () => wk.stripe },
      );
  }
  /* boards on the barriers: down the start straight and where a corner opens */
  {
    const b = new REAL.Batch();
    const o = {};
    const put = (s, row, f) => {
      const [u0, v0, u1, v1] = ads.rect(row);
      const n = 4;
      const s2 = isSoft(f)(path.idx(s + 6));
      if (isSoft(f)(path.idx(s + 1)) !== s2 || isSoft(f)(path.idx(s + 11)) !== s2) return;
      for (let q = 0; q < n; q++) {
        const c = [];
        for (const [t, y] of [
          [q / n, 0],
          [(q + 1) / n, 0],
          [(q + 1) / n, 1],
          [q / n, 1],
        ]) {
          path.at(s + 0.4 + t * 11.2, o);
          const lat = f * ((f > 0 ? o.wr : o.wl) - (s2 ? 1.39 : 0.04));
          c.push([o.x + o.sx * lat, o.y + 0.16 + y * (s2 ? 0.84 : 0.94), o.z + o.sz * lat]);
        }
        const [a, e] = [u0 + ((u1 - u0) * q) / n, u0 + ((u1 - u0) * (q + 1)) / n];
        const [v2, v3] = [v0 + (v1 - v0) * 0.1, v1 - (v1 - v0) * 0.1];
        // (read from the road: along the way on the left, against it on the right)
        if (f < 0) b.quad(adMat, c[0], c[1], c[2], c[3], null, [a, v2, e, v3]);
        else b.quad(adMat, c[1], c[0], c[3], c[2], null, [u0 + u1 - e, v2, u0 + u1 - a, v3]);
      }
    };
    for (let s = 12, k = 0; s < L - 14; s += 12, k++) {
      for (const f of [-1, 1]) {
        const i = path.idx(s + 6);
        const start = s < 230 || s > L - 260;
        const run = start || path.soft(i, f) ? 1 : Math.floor(s / 84 + (f > 0 ? 1 : 0)) % 3 === 0;
        if (!run || (city && Math.floor(s / 60) % 4 === 0)) continue;
        // the same name three times over, then the next one: the way sponsors buy their boards
        put(s, (Math.floor(k / 3) * 3 + (f > 0 ? 4 : 1)) % ads.rows, f);
      }
    }
    const g = b.build({ cast: false });
    g.traverse((m) => (m.matrixAutoUpdate = false));
    group.add(g);
  }
  /* catch fences: before every stand, along the start, and all the way round a circuit in a town */
  const fence = std({
    map: fenceTex(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    metalness: 0.5,
    roughness: 0.5,
  });
  const guard = [new Uint8Array(M), new Uint8Array(M)];
  for (const p of path.stands)
    for (let q = -p.len / 2 - 10; q <= p.len / 2 + 10; q += ds) guard[p.f > 0 ? 1 : 0][path.idx(p.s + q)] = 1;
  for (let q = -150; q <= 150; q += ds) guard[0][path.idx(q)] = 1;
  for (const f of [-1, 1])
    ribbons.add(
      fence,
      [
        [(i) => (path.wall(i, f) + 0.45) * f, 1.0],
        [(i) => (path.wall(i, f) + 0.45) * f, 3.7],
        [(i) => (path.wall(i, f) - 0.25) * f, 4.4],
      ],
      {
        ul: 3.6,
        vl: 5,
        along: 1,
        cast: false,
        order: 1,
        name: 'fence',
        keep: (i) => guard[f > 0 ? 1 : 0][i] || (city && !(f > 0 && pitWall(i))),
      },
    );

  /* ---------- the way round for ambulances and vans, behind the barriers ---------- */
  if (!city)
    for (const f of [-1, 1]) {
      const V = f > 0 ? VR : VL;
      ribbons.add(
        REAL.vm('track', { local: true, macro: 0.2 }),
        beside(f, [
          [(i) => path.wall(i, f) + 1.7, 0.03],
          [(i) => path.wall(i, f) + 4.3, 0.02],
        ]),
        {
          ul: 1.1,
          vl: 1.1,
          cast: false,
          keep: (i) => V[i] > 5.2 && !(f > 0 && path.inPit(i * ds)),
          color: () => look.service || [1.7, 1.62, 1.5],
        },
      );
    }
  const venue = buildVenue(ctx, { ...mats, ads, adMat, ribbons, fence, std, po });
  ribbons.build(group);
  const flagTime = flags(ctx);
  void [land, SX, SZ, X, Y, Z, TXa, TZa, K, PI, crowd];
  return { ...venue, flagTime, fence, road };
}
export { sm, std, po };
