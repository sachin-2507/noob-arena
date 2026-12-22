/* Vexx's robots, put together as machines are: chamfered steel plates, turned joints, hoses, bolts and hydraulic rams
   that really push, under paint that has chipped at the edges, rusted and run. Every robot is one mesh with one
   material (each piece rides on one bone). MECH.get(type) gives one, MECH.free(rig) puts it back for the next.
   Shapes are in metres, standing, facing +z; `both` also makes the mirror image on the other side. */

const MECH = (() => {
  const { C, LOW } = REAL;
  const PI = Math.PI;

  /* ---------------- what the paint has been through ---------------- */
  /** red: where it chips first (even spread 0..1), green: grime, blue: rust, alpha: fine brushing and dents. */
  let wearTex;
  function wear() {
    if (wearTex) return wearTex;
    const S = 512;
    const { cloud, grain, streak, blob, at } = REAL.noise;
    const [c, g, s, b] = [cloud(), grain(), streak(), blob()];
    const n = S * S;
    const raw = new Float32Array(n);
    const px = new Uint8Array(n * 4);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        raw[i] = at(c, x * 2, y * 2) * 0.55 + at(b, x * 3, y * 3) * 0.35 + at(g, x, y) * 0.2;
        px[i * 4 + 1] = 255 * clamp(at(c, x + 77, y + 31) * 0.75 + at(s, x, y + 90) * 0.5 - 0.15, 0, 1);
        px[i * 4 + 2] = 255 * clamp(at(b, x + 200, y + 11) * 0.8 + at(g, x + 9, y) * 0.25, 0, 1);
        px[i * 4 + 3] = 255 * clamp(at(c, x + 300, y + 200) * 0.7 + at(s, x * 2, y) * 0.3, 0, 1);
      }
    // (spread evenly, so a wear of 0.2 bares just a fifth of the surface)
    const bins = new Uint32Array(4096);
    const bin = (v) => Math.min(4095, Math.max(0, Math.floor((v / 1.15) * 4096)));
    for (let i = 0; i < n; i++) bins[bin(raw[i])]++;
    for (let i = 1; i < 4096; i++) bins[i] += bins[i - 1];
    for (let i = 0; i < n; i++) px[i * 4] = (bins[bin(raw[i])] / n) * 255;
    const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = LOW ? 1 : 4;
    t.needsUpdate = true;
    return (wearTex = t);
  }
  /** Stencils and labels: name to its place in one picture. */
  const SIGNS = {
    vx: [0, 0, 512, 128],
    vexx: [0, 128, 512, 128],
    n3: [512, 0, 128, 256],
    n7: [640, 0, 128, 256],
    n9: [768, 0, 128, 256],
    tri: [896, 0, 128, 128],
    bolt: [896, 128, 128, 128],
    text: [0, 256, 384, 128],
    arrow: [384, 256, 128, 128],
    gauge: [512, 256, 128, 128],
    crush: [640, 256, 384, 128],
    skull: [0, 384, 128, 128],
    bars: [128, 384, 256, 128],
    volt: [384, 384, 384, 128],
  };
  let signTex;
  function signs() {
    if (signTex) return signTex;
    signTex = REAL.canvas(1024, 512, (g) => {
      const box = (n, fn) => {
        const [x, y, w, h] = SIGNS[n];
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.translate(x, y);
        fn(w, h);
        g.restore();
      };
      const say = (t, w, h, size, color, font = '900') => {
        g.fillStyle = color;
        g.font = `${font} ${size}px "Arial Narrow", Impact, Arial, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(t, w / 2, h / 2 + size * 0.04, w * 0.94);
      };
      const cuts = (w, h, n = 2) => {
        // the bridges a stencil leaves
        for (let i = 1; i <= n; i++) g.clearRect((w / (n + 1)) * i - 3, 0, 5, h);
      };
      box('vx', (w, h) => {
        say('VX-07', w, h, 118, '#efe9da');
        cuts(w, h, 4);
      });
      box('vexx', (w, h) => {
        say('VEXX', w, h * 0.8, 92, '#1b1a19');
        say('INDUSTRIES', w, h * 1.72, 26, '#1b1a19');
        cuts(w, h, 3);
      });
      for (const [n, t] of [
        ['n3', '3'],
        ['n7', '7'],
        ['n9', '9'],
      ])
        box(n, (w, h) => {
          say(t, w, h, 230, '#efe9da');
          g.clearRect(0, h / 2 - 3, w, 6);
        });
      box('tri', (w, h) => {
        g.fillStyle = '#d99a16';
        g.strokeStyle = '#141313';
        g.lineWidth = 10;
        g.lineJoin = 'round';
        g.beginPath();
        g.moveTo(w / 2, 14);
        g.lineTo(w - 12, h - 16);
        g.lineTo(12, h - 16);
        g.closePath();
        g.fill();
        g.stroke();
        say('!', w, h * 1.2, 74, '#141313');
      });
      box('bolt', (w, h) => {
        g.fillStyle = '#d99a16';
        g.fillRect(6, 6, w - 12, h - 12);
        g.fillStyle = '#141313';
        g.beginPath();
        for (const [x, y] of [
          [74, 14],
          [34, 70],
          [60, 70],
          [48, 114],
          [94, 54],
          [68, 54],
        ])
          g.lineTo(x, y);
        g.fill();
      });
      box('text', (w, h) => {
        g.fillStyle = '#d8d2c2';
        g.fillRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#1c1b1a';
        g.fillRect(4, 4, w - 8, 30);
        g.textAlign = 'left';
        g.font = '700 22px Arial, sans-serif';
        g.fillStyle = '#d8d2c2';
        g.fillText('CAUTION', 16, 26);
        g.fillStyle = '#1c1b1a';
        g.font = '15px Arial, sans-serif';
        [
          'HIGH PRESSURE HYDRAULIC FLUID',
          'KEEP HANDS CLEAR OF JOINTS',
          'SERVICE EVERY 200 H   ID 4471-B',
        ].forEach((t, i) => g.fillText(t, 16, 58 + i * 24));
      });
      box('arrow', (w, h) => {
        g.fillStyle = '#c33422';
        g.beginPath();
        for (const [x, y] of [
          [14, 48],
          [70, 48],
          [70, 20],
          [116, 64],
          [70, 108],
          [70, 80],
          [14, 80],
        ])
          g.lineTo(x, y);
        g.fill();
      });
      box('gauge', (w, h) => {
        g.fillStyle = '#15161a';
        g.beginPath();
        g.arc(w / 2, h / 2, 62, 0, 7);
        g.fill();
        g.fillStyle = '#e6e1d2';
        g.beginPath();
        g.arc(w / 2, h / 2, 52, 0, 7);
        g.fill();
        g.lineWidth = 9;
        g.strokeStyle = '#b3291c';
        g.beginPath();
        g.arc(w / 2, h / 2, 40, -0.6, 0.6);
        g.stroke();
        g.strokeStyle = '#1b1b1b';
        g.lineWidth = 2.5;
        for (let a = 2.4; a < 7; a += 0.38) {
          g.beginPath();
          g.moveTo(w / 2 + Math.cos(a) * 36, h / 2 + Math.sin(a) * 36);
          g.lineTo(w / 2 + Math.cos(a) * 47, h / 2 + Math.sin(a) * 47);
          g.stroke();
        }
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(w / 2, h / 2);
        g.lineTo(w / 2 + 34, h / 2 - 22);
        g.stroke();
      });
      box('crush', (w, h) => {
        say('CRUSHER', w, h, 88, '#efe9da');
        cuts(w, h, 5);
      });
      box('skull', (w, h) => {
        g.fillStyle = '#efe9da';
        g.beginPath();
        g.ellipse(w / 2, 52, 44, 42, 0, 0, 7);
        g.fill();
        g.fillRect(40, 76, 48, 34);
        g.globalCompositeOperation = 'destination-out';
        g.beginPath();
        g.ellipse(46, 56, 13, 15, 0.2, 0, 7);
        g.ellipse(82, 56, 13, 15, -0.2, 0, 7);
        g.fill();
        g.fillRect(60, 72, 8, 12);
        for (let i = 0; i < 4; i++) g.fillRect(47 + i * 11, 92, 3, 20);
        g.globalCompositeOperation = 'source-over';
      });
      box('bars', (w, h) => {
        g.fillStyle = '#d8d2c2';
        g.fillRect(4, 14, w - 8, h - 28);
        g.fillStyle = '#141313';
        const r = REAL.rng(4);
        for (let x = 16; x < w - 20;) {
          const q = 2 + Math.floor(r() * 7);
          g.fillRect(x, 24, q, h - 64);
          x += q + 2 + Math.floor(r() * 6);
        }
        g.font = '17px monospace';
        g.textAlign = 'center';
        g.fillText('0 47310 82265 9', w / 2, h - 24);
      });
      box('volt', (w, h) => {
        g.fillStyle = '#b3291c';
        g.fillRect(4, 14, w - 8, h - 28);
        say('DANGER 40 000 V', w, h, 44, '#efe9da');
      });
    });
    signTex.generateMipmaps = true;
    signTex.minFilter = THREE.LinearMipmapLinearFilter;
    return signTex;
  }

  /* ---------------- the one material ---------------- */
  function material() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
    const U = {
      mWear: { value: wear() },
      mSign: { value: signs() },
      eye: { value: new THREE.Color(1, 0.03, 0.01) },
      eyeK: { value: 1.5 },
      core: { value: new THREE.Color(0.1, 0.8, 1) },
      coreK: { value: 1 },
      flash: { value: 0 },
      char: { value: 0 },
      mScale: { value: 1 },
    };
    m.uniforms = U;
    m.envMapIntensity = 1.1;
    const low = LOW ? '#define M_LOW\n' : '';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aM; attribute vec3 aT; varying vec4 vM; varying vec3 vT, vMp, vMn;`,
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  vM = aM; vT = aT; vMp = position; vMn = normal;',
        );
      sh.fragmentShader = (low + sh.fragmentShader)
        .replace(
          '#include <common>',
          `#include <common>
varying vec4 vM; varying vec3 vT, vMp, vMn;
uniform sampler2D mWear, mSign; uniform vec3 eye, core; uniform float eyeK, coreK, flash, char, mScale;
float mBare, mRust, mH;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  vec3 w = pow( abs( vMn ), vec3( 6.0 ) ); w /= w.x + w.y + w.z;
  vec3 q = vMp * mScale;
  vec4 g = texture2D( mWear, q.zy ) * w.x + texture2D( mWear, q.xz ) * w.y + texture2D( mWear, q.xy ) * w.z;
  #ifndef M_LOW
    vec3 q2 = q * 3.7 + 0.31;
    vec4 g2 = texture2D( mWear, q2.zy ) * w.x + texture2D( mWear, q2.xz ) * w.y + texture2D( mWear, q2.xy ) * w.z;
    g = mix( g, g2, vec4( 0.38, 0.3, 0.35, 0.4 ) );
  #endif
  vec3 paint = diffuseColor.rgb;
  float metal = vM.y;
  if ( vT.z > 0.5 ) { // warning stripes
    float s = fract( dot( vMp, vec3( 1.0, 1.0, 1.0 ) ) * vT.z * mScale );
    float a = fwidth( dot( vMp, vec3( 1.0 ) ) ) * vT.z * mScale;
    paint = mix( vec3( 0.012 ), vec3( 0.62, 0.28, 0.015 ), smoothstep( 0.0, a, s ) - smoothstep( 0.5, 0.5 + a, s ) ) * ( 0.6 + 0.4 * diffuseColor.r );
  }
  if ( vT.x >= 0.0 && vT.z < 0.5 ) { vec4 s = texture2D( mSign, vT.xy ); paint = mix( paint, s.rgb, s.a * 0.92 ); }
  // paint fades and dirt gathers and runs
  paint *= 0.72 + g.a * 0.5;
  float dirt = smoothstep( 0.35, 0.95, g.g );
  paint = mix( paint, vec3( 0.035, 0.028, 0.02 ), dirt * 0.62 );
  // the edges first: down to the steel, a brown rim round every chip
  float t = 1.0 - vM.z;
  mBare = vM.z > 0.001 ? smoothstep( t - 0.03, t + 0.03, g.r ) : 0.0;
  float rim = vM.z > 0.001 ? smoothstep( t - 0.2, t - 0.02, g.r ) * ( 1.0 - mBare ) : 0.0;
  mRust = clamp( rim * smoothstep( 0.3, 0.7, g.b ) + mBare * smoothstep( 0.55, 0.78, g.b ) + metal * smoothstep( 0.62, 0.85, g.b ) * 0.8, 0.0, 1.0 );
  vec3 steel = vec3( 0.36, 0.34, 0.32 ) * ( 0.65 + g.a * 0.6 );
  vec3 c = mix( paint, steel, mBare );
  c = mix( c, mix( vec3( 0.085, 0.028, 0.012 ), vec3( 0.2, 0.072, 0.022 ), g.a ), mRust );
  mH = ( 1.0 - mBare ) * 0.0011 + mRust * g.r * 0.0014 + g.a * 0.0035;
  diffuseColor.rgb = mix( c, vec3( 0.012 ), char );
  mBare = max( mBare, metal );
}`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = mix( vM.x, 0.36, mBare * ( 1.0 - vM.y ) );
  roughnessFactor = clamp( mix( roughnessFactor + ( diffuseColor.r < 0.05 ? 0.05 : 0.0 ), 0.92, max( mRust, char ) ), 0.04, 1.0 );`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          'float metalnessFactor = mBare * ( 1.0 - mRust ) * ( 1.0 - char );',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#ifndef M_LOW
{
  float h = mH / mScale;
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
  vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
  float det = dot( sx, r1 );
  normal = normalize( abs( det ) * normal - sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ) );
}
#endif`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
  if ( vM.w > 0.0 ) totalEmissiveRadiance += eye * eyeK * vM.w; else if ( vM.w < 0.0 ) totalEmissiveRadiance -= core * coreK * vM.w;
  totalEmissiveRadiance += vec3( 1.0, 0.78, 0.55 ) * flash * ( 0.03 + 0.34 * pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 2.0 ) );`,
        );
    };
    m.customProgramCacheKey = () => `mech${low}`;
    return REAL.patch(m);
  }

  /* ---------------- shapes: loose triangles with, at each corner, how worn it is ---------------- */
  const V = (x, y, z) => new V3(x, y, z);
  const soup = () => ({ p: [], n: [], e: [], t: [] });
  const _a = V(),
    _b = V(),
    _c = V();
  function tri(S, a, b, c, e, n) {
    if (!n) {
      _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      _b.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
      _c.crossVectors(_a, _b).normalize();
      n = [_c, _c, _c].map((v) => [v.x, v.y, v.z]);
    }
    [a, b, c].forEach((v, i) => {
      S.p.push(...v);
      S.n.push(...n[i]);
      S.e.push(Array.isArray(e) ? e[i] : e);
    });
  }
  const quad = (S, a, b, c, d, e = [0, 0, 0, 0], n) => {
    tri(S, a, b, c, [e[0], e[1], e[2]], n && [n[0], n[1], n[2]]);
    tri(S, a, c, d, [e[0], e[2], e[3]], n && [n[0], n[2], n[3]]);
  };
  /** A plate: its outline [x, y] going left round, d thick along z, edges cut back by ch. */
  function plate(pts, d, ch = 0.012, rim = 0.035) {
    const S = soup();
    const n = pts.length;
    const shrink = (k) =>
      pts.map(([x, y], i) => {
        const [a, b] = [pts[(i + n - 1) % n], pts[(i + 1) % n]];
        const u = [y - a[1], a[0] - x];
        const v = [b[1] - y, x - b[0]];
        const [lu, lv] = [Math.hypot(...u) || 1, Math.hypot(...v) || 1];
        const m = [u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv];
        const q = 1 + (u[0] * v[0] + u[1] * v[1]) / (lu * lv);
        return [x - (m[0] / Math.max(0.35, q)) * k, y - (m[1] / Math.max(0.35, q)) * k];
      });
    const z = d / 2;
    const at = (r, zz) => r.map(([x, y]) => [x, y, zz]);
    const [cut, inner] = [shrink(ch), shrink(ch + rim)];
    const F = [at(cut, z), at(pts, z - ch), at(pts, ch - z), at(cut, -z)];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad(S, F[1][i], F[1][j], F[0][j], F[0][i], [0.8, 0.8, 1, 1]);
      quad(S, F[2][i], F[2][j], F[1][j], F[1][i], [0.55, 0.55, 0.55, 0.55]);
      quad(S, F[3][i], F[3][j], F[2][j], F[2][i], [1, 1, 0.8, 0.8]);
      for (const s of [1, -1]) {
        const [o, k] = [at(cut, z * s), at(inner, z * s)];
        if (s > 0) quad(S, o[i], o[j], k[j], k[i], [0.75, 0.75, 0.12, 0.12]);
        else quad(S, o[j], o[i], k[i], k[j], [0.75, 0.75, 0.12, 0.12]);
        if (i > 1) tri(S, k[0], s > 0 ? k[i - 1] : k[i], s > 0 ? k[i] : k[i - 1], 0.12);
      }
    }
    return S;
  }
  const rect = (w, h, c = 0) => {
    const [x, y] = [w / 2, h / 2];
    if (!c)
      return [
        [-x, -y],
        [x, -y],
        [x, y],
        [-x, y],
      ];
    return [
      [-x + c, -y],
      [x - c, -y],
      [x, -y + c],
      [x, y - c],
      [x - c, y],
      [-x + c, y],
      [-x, y - c],
      [-x, -y + c],
    ];
  };
  /** Something turned on a lathe: [radius, height] from the bottom up; sharp at its corners. */
  function turn(prof, seg, plain) {
    const S = soup();
    // a point a little in from each corner keeps the wear at the corner
    const P = [];
    prof.forEach((q, i) => {
      const prev = prof[i - 1];
      if (prev) {
        const l = Math.hypot(q[0] - prev[0], q[1] - prev[1]);
        const k = Math.min(0.3, 0.03 / (l || 1));
        const on = (t) => [prev[0] + (q[0] - prev[0]) * t, prev[1] + (q[1] - prev[1]) * t];
        if (l > 0.03 && !plain && !LOW)
          P.push([prev, 0.85, on(k), 0.12], [on(k), 0.12, on(1 - k), 0.12], [on(1 - k), 0.12, q, 0.85]);
        else P.push([prev, l > 0.03 ? 0.4 : 0.8, q, l > 0.03 ? 0.4 : 0.8]);
      }
    });
    for (const [a, ea, b, eb] of P) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nr, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      for (let i = 0; i < seg; i++) {
        const [u, v] = [(i / seg) * PI * 2, ((i + 1) / seg) * PI * 2];
        const [cu, su, cv, sv] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)];
        const [nu, nv] = [
          [cu * nr, ny, -su * nr],
          [cv * nr, ny, -sv * nr],
        ];
        const [p0, p1, p2, p3] = [
          [cu * a[0], a[1], -su * a[0]],
          [cv * a[0], a[1], -sv * a[0]],
          [cv * b[0], b[1], -sv * b[0]],
          [cu * b[0], b[1], -su * b[0]],
        ];
        if (a[0] > 1e-5) tri(S, p0, p1, p2, [ea, ea, eb], [nu, nv, nv]);
        if (b[0] > 1e-5) tri(S, p0, p2, p3, [ea, eb, eb], [nu, nv, nu]);
      }
    }
    return S;
  }
  /** Any geometry as loose triangles. */
  function loose(g, e = 0.1) {
    const S = soup();
    const [P, N, I] = [g.attributes.position, g.attributes.normal, g.index];
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i++) {
      const k = I ? I.getX(i) : i;
      S.p.push(P.getX(k), P.getY(k), P.getZ(k));
      S.n.push(N.getX(k), N.getY(k), N.getZ(k));
      S.e.push(e);
    }
    return S;
  }

  /* ---------------- putting one together ---------------- */
  const STEEL = { c: '#8d8b87', rough: 0.36, metal: 1, k: 0 };
  const DARK = { c: '#3c3b3c', rough: 0.52, metal: 0.85, k: 0.4 };
  const IRON = { c: '#565250', rough: 0.6, metal: 1, k: 0 };
  const CHROME = { c: '#c9c9cb', rough: 0.14, metal: 1, k: 0 };
  const RUBBER = { c: '#17171a', rough: 0.82, metal: 0, k: 0 };
  const COPPER = { c: '#b8713d', rough: 0.3, metal: 1, k: 0 };
  const BLACK = { c: '#0b0b0c', rough: 0.9, metal: 0, k: 0 };
  const paint = (c, k = 1, rough = 0.42) => ({ c, rough, metal: 0, k });
  class Kit {
    constructor(bones, fine = 1) {
      this.fine = fine; // how big a metre of it looks beside a robot of a man's size
      this.names = [];
      this.spec = {};
      this.rams = [];
      this.A = { p: [], n: [], c: [], m: [], t: [], b: [] };
      for (const [n, [up, p]] of Object.entries(bones)) this.bone(n, up, p);
    }
    bone(n, up, p) {
      this.names.push(n);
      this.spec[n] = { up, p };
      if (!n.endsWith('R')) return;
      const l = n.slice(0, -1) + 'L';
      this.names.push(l);
      this.spec[l] = { up: up && (up.endsWith('R') ? up.slice(0, -1) + 'L' : up), p: [-p[0], p[1], p[2]] };
    }
    on(name) {
      this.cur = name;
      return this;
    }
    /** Lays loose triangles down. M: where; m: made of; o: {both, glow, ao, stripe, sign}. */
    add(S, M, m, o = {}) {
      const c = C(o.c || m.c);
      const N = new THREE.Matrix3().getNormalMatrix(M);
      const n = S.p.length / 3;
      const v = V();
      const ao = o.ao ?? 1;
      for (const side of o.both ? [1, -1] : [1]) {
        let name = o.on || this.cur;
        if (side < 0 && name.endsWith('R')) name = name.slice(0, -1) + 'L';
        const b = this.names.indexOf(name);
        for (let i = 0; i < n; i++) {
          // (the mirror image goes round the other way)
          const k = side < 0 ? i - (i % 3) + [0, 2, 1][i % 3] : i;
          v.fromArray(S.p, k * 3).applyMatrix4(M);
          this.A.p.push(v.x * side, v.y, v.z);
          v.fromArray(S.n, k * 3)
            .applyMatrix3(N)
            .normalize();
          this.A.n.push(v.x * side, v.y, v.z);
          this.A.c.push(c.r * ao, c.g * ao, c.b * ao);
          this.A.m.push(m.rough, m.metal, Math.min(1, S.e[k] * (m.k ?? 1)), o.glow || 0);
          if (S.t.length) this.A.t.push(side < 0 ? S.turn - S.t[k * 2] : S.t[k * 2], S.t[k * 2 + 1], 0);
          else this.A.t.push(-1, -1, o.stripe || 0);
          this.A.b.push(b);
        }
      }
      return this;
    }
    /** A block, its corners cut: middle, size, material, {r: [rx, ry, rz], ch, cut: corners seen from the front}. */
    box([x, y, z], [w, h, d], m, o = {}) {
      const s = Math.min(w, h, d);
      return this.add(
        plate(rect(w, h, o.cut || 0), d, Math.min(o.ch ?? 0.012, s * 0.3), Math.min(0.035, s * 0.25)),
        this.place([x, y, z], o.r),
        m,
        o,
      );
    }
    /** A plate with an outline of its own, facing +z before it is turned. */
    plate(pts, d, at, m, o = {}) {
      return this.add(plate(pts, d, o.ch ?? 0.01, o.rim ?? 0.03), this.place(at, o.r), m, o);
    }
    place([x, y, z], r = [0, 0, 0]) {
      return new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(r[0], r[1], r[2], 'YXZ'))
        .setPosition(x, y, z);
    }
    /** A turned part standing on `a`, pointing to `b`: prof as [radius, how far along 0..1 or metres (o.abs)]. */
    turn(a, b, prof, m, o = {}) {
      const A = V(...a);
      const d = V(...b).sub(A);
      const L = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize());
      const M = new THREE.Matrix4().compose(A, q, V(1, 1, 1));
      const P = o.abs ? prof : prof.map(([r, y]) => [r, y * L]);
      const wide = Math.max(...P.map((p) => p[0])) * this.fine;
      const seg = o.seg || (wide < 0.02 ? 6 : wide < 0.04 ? 8 : wide < 0.07 ? 12 : 18);
      return this.add(turn(P, LOW ? Math.max(5, Math.round(seg * 0.6)) : seg, wide < 0.045), M, m, o);
    }
    /** A plain rod or drum from a to b. */
    rod(a, b, r, m, o = {}) {
      const e = o.edge ?? Math.min(0.012, r * 0.25);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      return this.turn(
        a,
        b,
        [
          [0, 0],
          [r - e, 0],
          [r, e],
          [o.r1 ?? r, L - e],
          [(o.r1 ?? r) - e, L],
          [0, L],
        ],
        m,
        { ...o, abs: true },
      );
    }
    ball([x, y, z], r, m, o = {}) {
      const n = (Array.isArray(r) ? r[0] : r) * this.fine < 0.05 ? 8 : 16;
      const g = new THREE.SphereGeometry(1, LOW ? 8 : n, LOW ? 6 : Math.round(n * 0.7));
      const s = Array.isArray(r) ? r : [r, r, r];
      return this.add(loose(g, 0.2), this.place([x, y, z], o.r).scale(V(...s)), m, o);
    }
    /** A hose or cable through some points. */
    hose(pts, r, m = RUBBER, o = {}) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
      const g = new THREE.TubeGeometry(c, LOW ? 6 : 12, r, LOW ? 4 : 7);
      return this.add(loose(g, 0), new THREE.Matrix4(), m, o);
    }
    /** Hex bolts at some points, their heads towards n. */
    bolts(pts, n, r = 0.012, o = {}) {
      for (const p of pts)
        this.rod(p, [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], r, STEEL, {
          seg: 6,
          edge: r * 0.2,
          ...o,
        });
      return this;
    }
    /** Bolts round a circle about `at`, facing n (along x or z). */
    ring(at, R, n, count, r = 0.01, o = {}) {
      const pts = [];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * PI * 2;
        const [s, c] = [Math.sin(a) * R, Math.cos(a) * R];
        pts.push(Math.abs(n[0]) > 0.5 ? [at[0], at[1] + c, at[2] + s] : [at[0] + s, at[1] + c, at[2]]);
      }
      return this.bolts(pts, n, r, o);
    }
    /** A label: name from SIGNS, middle, width (its height follows), turned r; m: the paint under it. */
    sign(name, at, w, m, o = {}) {
      const [x, y, sw, sh] = SIGNS[name];
      const h = (w * sh) / sw;
      const S = soup();
      quad(
        S,
        [-w / 2, -h / 2, 0],
        [w / 2, -h / 2, 0],
        [w / 2, h / 2, 0],
        [-w / 2, h / 2, 0],
        [0.16, 0.16, 0.16, 0.16],
      );
      const [u0, u1, v0, v1] = [x / 1024, (x + sw) / 1024, 1 - (y + sh) / 512, 1 - y / 512];
      S.t.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      S.turn = u0 + u1; // (writing reads the right way round in the mirror image too)
      return this.add(S, this.place(at, o.r), m, o);
    }
    /** A hydraulic ram between two bones: from point a on bone A (its barrel) to point b on bone B (its rod). */
    ram(A, a, B, b, r, o = {}) {
      const n = `ram${this.rams.length}`;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const at = (t) => a.map((v, i) => v + (b[i] - v) * t);
      const sides = o.both ? ['R', 'L'] : [''];
      this.bone(`${n}a${o.both ? 'R' : ''}`, A, a);
      this.bone(`${n}b${o.both ? 'R' : ''}`, B, b);
      for (const s of sides) this.rams.push([`${n}a${s}`, `${n}b${s}`]);
      const side = o.both ? 'R' : '';
      const both = o.both;
      this.rod(a, at(0.58), r, o.m || DARK, { on: `${n}a${side}`, both });
      this.turn(
        at(0.5),
        at(0.6),
        [
          [0, 0],
          [r * 1.25, 0.05],
          [r * 1.25, 0.95],
          [0, 1],
        ],
        STEEL,
        { on: `${n}a${side}`, both },
      );
      this.rod(at(0.32), b, r * 0.55, CHROME, { on: `${n}b${side}`, both });
      for (const [p, q] of [
        [a, 'a'],
        [b, 'b'],
      ])
        this.rod([p[0] - r * 1.1, p[1], p[2]], [p[0] + r * 1.1, p[1], p[2]], r * 0.95, STEEL, {
          on: `${n}${q}${side}`,
          both,
          seg: LOW ? 8 : 12,
        });
      return L;
    }
    finish(more) {
      const A = this.A;
      const n = A.p.length / 3;
      const seen = new Map();
      const keep = [];
      const idx = new Uint32Array(n);
      for (let i = 0; i < n; i++) {
        let key = A.b[i] + ',';
        for (const [a, w, s] of [
          [A.p, 3, 4000],
          [A.n, 3, 50],
          [A.m, 4, 60],
          [A.c, 3, 400],
          [A.t, 3, 2000],
        ])
          for (let c = 0; c < w; c++) key += Math.round(a[i * w + c] * s) + ',';
        let k = seen.get(key);
        if (k === undefined) {
          seen.set(key, (k = keep.length));
          keep.push(i);
        }
        idx[i] = k;
      }
      const g = new THREE.BufferGeometry();
      const put = (name, a, w) => {
        const out = new Float32Array(keep.length * w);
        keep.forEach((i, k) => {
          for (let c = 0; c < w; c++) out[k * w + c] = a[i * w + c];
        });
        g.setAttribute(name, new THREE.BufferAttribute(out, w));
      };
      put('position', A.p, 3);
      put('normal', A.n, 3);
      put('color', A.c, 3);
      put('aM', A.m, 4);
      put('aT', A.t, 3);
      const [si, sw] = [new Uint8Array(keep.length * 4), new Uint8Array(keep.length * 4)];
      keep.forEach((i, k) => {
        si[k * 4] = A.b[i];
        sw[k * 4] = 255;
      });
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      this.A = null;
      return { geo: g, names: this.names, spec: this.spec, rams: this.rams, ...more };
    }
  }

  /* ---------------- Scrapbot ---------------- */
  function grunt() {
    const k = new Kit({
      body: [null, [0, 0.86, 0]],
      chest: ['body', [0, 1.06, -0.01]],
      head: ['chest', [0, 1.55, 0.1]],
      armR: ['chest', [0.37, 1.43, -0.01]],
      elbowR: ['armR', [0.44, 1.09, -0.04]],
      handR: ['elbowR', [0.45, 0.76, 0.05]],
      legR: [null, [0.16, 0.85, 0]],
      kneeR: ['legR', [0.19, 0.48, 0.07]],
      footR: ['kneeR', [0.19, 0.1, -0.02]],
    });
    const P = paint('#963f19');
    const P2 = paint('#6d2f14');
    const both = true;
    // hips: a cast block, the joints, the bellows of the waist
    k.on('body');
    k.plate(
      [
        [-0.13, -0.1],
        [0.13, -0.1],
        [0.19, 0.0],
        [0.16, 0.08],
        [-0.16, 0.08],
        [-0.19, 0.0],
      ],
      0.23,
      [0, 0.88, 0],
      DARK,
      { ch: 0.02 },
    );
    k.rod([0.07, 0.85, 0], [0.265, 0.85, 0], 0.072, STEEL, { both });
    k.ring([0.265, 0.85, 0], 0.048, [1, 0, 0], 6, 0.01, { both });
    k.plate(
      [
        [-0.075, -0.13],
        [0.075, -0.13],
        [0.1, 0.05],
        [-0.1, 0.05],
      ],
      0.02,
      [0, 0.86, 0.135],
      P,
      { r: [-0.1, 0, 0] },
    );
    k.sign('tri', [0, 0.835, 0.1485], 0.075, P, { r: [-0.1, 0, 0] });
    k.turn(
      [0, 0.93, -0.01],
      [0, 1.1, -0.01],
      [
        [0.13, 0],
        [0.13, 0.08],
        [0.105, 0.16],
        [0.13, 0.28],
        [0.105, 0.4],
        [0.13, 0.52],
        [0.105, 0.64],
        [0.13, 0.76],
        [0.12, 1],
      ],
      RUBBER,
    );
    // the hull: a bent sheet over a frame, a hatch, slots, the number of the line that made it
    k.on('chest');
    k.plate(
      [
        [-0.19, -0.22],
        [0.19, -0.22],
        [0.285, -0.04],
        [0.3, 0.13],
        [0.23, 0.22],
        [-0.23, 0.22],
        [-0.3, 0.13],
        [-0.285, -0.04],
      ],
      0.32,
      [0, 1.3, -0.01],
      P,
      { ch: 0.035, rim: 0.05 },
    );
    k.plate(
      [
        [-0.15, -0.13],
        [0.15, -0.13],
        [0.21, 0.02],
        [0.19, 0.12],
        [-0.19, 0.12],
        [-0.21, 0.02],
      ],
      0.028,
      [0, 1.33, 0.163],
      P2,
      { r: [-0.08, 0, 0], ch: 0.009 },
    );
    k.sign('vx', [0.075, 1.405, 0.1845], 0.17, P2, { r: [-0.08, 0, 0] });
    k.bolts(
      [
        [-0.165, 1.43, 0.186],
        [0.175, 1.43, 0.186],
        [-0.185, 1.35, 0.18],
        [0.185, 1.35, 0.18],
        [-0.13, 1.215, 0.168],
        [0.13, 1.215, 0.168],
      ],
      [0, 0, 1],
      0.011,
    );
    k.turn(
      [-0.09, 1.31, 0.165],
      [-0.09, 1.31, 0.215],
      [
        [0.075, 0],
        [0.075, 0.5],
        [0.062, 0.75],
        [0.05, 0.75],
        [0.05, 0.4],
        [0, 0.4],
      ],
      STEEL,
    );
    k.turn(
      [-0.09, 1.31, 0.186],
      [-0.09, 1.31, 0.2],
      [
        [0.048, 0],
        [0.046, 0.6],
        [0.03, 1],
        [0, 1.1],
      ],
      { c: '#1a0604', rough: 0.08, metal: 0, k: 0 },
      { glow: 0.12 },
    );
    for (let i = 0; i < 4; i++)
      k.box([0.085, 1.33 - i * 0.032, 0.178 - i * 0.003], [0.13, 0.014, 0.02], BLACK, { r: [-0.08, 0, 0] });
    k.box([0, 1.13, 0.15], [0.3, 0.045, 0.05], DARK, { stripe: 9, c: '#ffffff' });
    k.box([0.235, 1.47, -0.02], [0.14, 0.03, 0.26], P2, { r: [0, 0, -0.55], both });
    // collar and the neck's ram
    k.turn(
      [0, 1.5, 0.04],
      [0, 1.56, 0.07],
      [
        [0.11, 0],
        [0.115, 0.3],
        [0.09, 1],
        [0, 1],
      ],
      DARK,
    );
    // the engine on its back: cooling fins, a tank, two pipes that have run hot
    k.box([0, 1.33, -0.235], [0.3, 0.26, 0.14], DARK, { ch: 0.015 });
    for (let i = 0; i < 6; i++)
      k.box([0, 1.235 + i * 0.037, -0.262], [0.33, 0.013, 0.16], IRON, { ch: 0.003, ao: 0.8 });
    k.rod([-0.14, 1.15, -0.24], [0.14, 1.15, -0.24], 0.062, paint('#3d4a44'), {});
    k.sign('bars', [0, 1.16, -0.3035], 0.13, paint('#3d4a44'), { r: [0, PI, 0] });
    k.hose(
      [
        [0.13, 1.42, -0.27],
        [0.15, 1.52, -0.3],
        [0.15, 1.62, -0.29],
        [0.16, 1.7, -0.32],
      ],
      0.03,
      { c: '#5a3b2a', rough: 0.75, metal: 0.7, k: 0 },
      { both },
    );
    k.turn(
      [0.16, 1.69, -0.316],
      [0.163, 1.74, -0.336],
      [
        [0.036, 0],
        [0.038, 1],
        [0.028, 1],
        [0.028, 0.3],
        [0, 0.3],
      ],
      IRON,
      { both, ao: 0.7 },
    );
    k.hose(
      [
        [-0.16, 1.18, -0.2],
        [-0.22, 1.05, -0.17],
        [-0.13, 0.93, -0.12],
      ],
      0.018,
    );
    k.hose(
      [
        [0.12, 1.19, -0.2],
        [0.2, 1.06, -0.18],
        [0.12, 0.92, -0.12],
      ],
      0.018,
      { c: '#7a2015', rough: 0.6, metal: 0, k: 0 },
    );
    // the head: a camera in a steel housing, a brow over it, an aerial
    k.on('head');
    k.plate(
      [
        [-0.085, -0.075],
        [0.085, -0.075],
        [0.115, 0.01],
        [0.085, 0.085],
        [-0.085, 0.085],
        [-0.115, 0.01],
      ],
      0.19,
      [0, 1.655, 0.105],
      P,
      { ch: 0.02 },
    );
    k.turn(
      [0, 1.645, 0.185],
      [0, 1.645, 0.262],
      [
        [0.082, 0],
        [0.082, 0.45],
        [0.07, 0.6],
        [0.07, 1],
        [0.056, 1],
        [0.056, 0.55],
        [0, 0.55],
      ],
      DARK,
    );
    k.turn(
      [0, 1.645, 0.225],
      [0, 1.645, 0.25],
      [
        [0.056, 0],
        [0.05, 0.5],
        [0.03, 0.9],
        [0, 1],
      ],
      { c: '#200302', rough: 0.05, metal: 0, k: 0 },
      { glow: 1 },
    );
    k.plate(
      [
        [-0.1, -0.02],
        [0.1, -0.02],
        [0.085, 0.02],
        [-0.085, 0.02],
      ],
      0.12,
      [0, 1.738, 0.19],
      P2,
      { r: [0.12, 0, 0], ch: 0.006 },
    );
    k.rod([0.1, 1.655, 0.09], [0.14, 1.655, 0.09], 0.038, STEEL, { both });
    k.box([0, 1.565, 0.14], [0.13, 0.035, 0.12], DARK, {});
    k.hose(
      [
        [-0.128, 1.67, 0.05],
        [-0.15, 1.8, 0.02],
        [-0.155, 1.93, 0.0],
      ],
      0.0055,
      STEEL,
    );
    k.ball([-0.155, 1.935, 0], 0.014, { c: '#8a1410', rough: 0.4, metal: 0, k: 0 }, { glow: 0.3 });
    // arms: a ball at the shoulder under a bent plate, struts, a drum of a forearm, a clamp of three fingers
    k.on('armR');
    k.ball([0.36, 1.43, -0.01], 0.088, STEEL, { both });
    k.plate(
      [
        [-0.1, -0.1],
        [0.085, -0.13],
        [0.12, 0.0],
        [0.08, 0.1],
        [-0.08, 0.1],
        [-0.12, 0],
      ],
      0.03,
      [0.455, 1.455, -0.01],
      P,
      { r: [0, PI / 2, 0.22], ch: 0.009, both },
    );
    k.bolts(
      [
        [0.468, 1.51, 0.05],
        [0.468, 1.51, -0.07],
        [0.482, 1.4, 0.055],
        [0.482, 1.4, -0.07],
      ],
      [1, 0, 0],
      0.011,
      { both },
    );
    k.sign('n7', [0.4785, 1.45, -0.01], 0.06, P, { r: [0, PI / 2, 0.22], both });
    k.rod([0.4, 1.38, 0.02], [0.435, 1.11, 0.0], 0.034, IRON, { both });
    k.rod([0.385, 1.36, -0.07], [0.43, 1.1, -0.08], 0.028, IRON, { both });
    k.rod([0.375, 1.09, -0.04], [0.505, 1.09, -0.04], 0.062, STEEL, { both });
    k.ring([0.505, 1.09, -0.04], 0.038, [1, 0, 0], 5, 0.009, { both });
    k.on('elbowR');
    k.turn(
      [0.44, 1.07, -0.035],
      [0.45, 0.81, 0.035],
      [
        [0.05, 0],
        [0.085, 0.12],
        [0.098, 0.3],
        [0.098, 0.72],
        [0.08, 0.92],
        [0.055, 1],
      ],
      P,
      { both },
    );
    k.turn(
      [0.4425, 0.97, -0.008],
      [0.4455, 0.93, 0.003],
      [
        [0.09, 0],
        [0.105, 0.1],
        [0.105, 0.9],
        [0.09, 1],
      ],
      STEEL,
      { both },
    );
    k.hose(
      [
        [0.4, 1.12, -0.11],
        [0.36, 0.98, -0.1],
        [0.4, 0.85, -0.03],
      ],
      0.014,
      RUBBER,
      { both },
    );
    k.on('handR');
    k.rod([0.45, 0.815, 0.035], [0.452, 0.745, 0.054], 0.07, DARK, { both });
    for (const a of [0, 2.1, 4.2]) {
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const f = (r, y) => [0.452 + s * r, y, 0.058 + c * r];
      k.rod(f(0.055, 0.755), f(0.09, 0.69), 0.026, STEEL, { both, seg: 8 });
      k.box(f(0.082, 0.645), [0.045, 0.1, 0.03], P2, { r: [0.25, a, 0], both, ch: 0.006 });
      k.box(f(0.052, 0.58), [0.036, 0.075, 0.024], IRON, { r: [0.75, a, 0], both, ch: 0.006 });
    }
    // legs: two plates and a strut for a thigh, a guard on the shin, a foot with two toes and a heel
    k.on('legR');
    k.plate(
      [
        [-0.06, 0.02],
        [0.045, 0.02],
        [0.115, -0.35],
        [0.03, -0.36],
      ],
      0.03,
      [0.235, 0.85, 0],
      P,
      { r: [0, -PI / 2, 0], both, ch: 0.008 },
    );
    k.rod([0.17, 0.83, 0.01], [0.185, 0.5, 0.07], 0.046, IRON, { both });
    k.rod([0.115, 0.48, 0.07], [0.27, 0.48, 0.07], 0.058, STEEL, { both });
    k.ring([0.27, 0.48, 0.07], 0.036, [1, 0, 0], 5, 0.009, { both });
    k.on('kneeR');
    k.rod([0.19, 0.46, 0.06], [0.19, 0.13, -0.01], 0.04, IRON, { both });
    k.plate(
      [
        [-0.05, -0.15],
        [0.05, -0.15],
        [0.078, 0.08],
        [0.055, 0.17],
        [-0.055, 0.17],
        [-0.078, 0.08],
      ],
      0.035,
      [0.19, 0.35, 0.115],
      P,
      { r: [0.16, 0, 0], both, ch: 0.01 },
    );
    k.box([0.19, 0.24, 0.115], [0.07, 0.018, 0.03], BLACK, { r: [0.16, 0, 0], both });
    k.ram('legR', [0.18, 0.74, -0.05], 'kneeR', [0.19, 0.25, -0.045], 0.026, { both });
    k.on('footR');
    k.rod([0.125, 0.1, -0.02], [0.255, 0.1, -0.02], 0.045, STEEL, { both });
    k.box([0.19, 0.055, 0.04], [0.13, 0.05, 0.2], DARK, { both, cut: 0.012 });
    k.box([0.145, 0.04, 0.18], [0.07, 0.05, 0.14], P2, { both, r: [0.05, -0.1, 0] });
    k.box([0.24, 0.04, 0.18], [0.07, 0.05, 0.14], P2, { both, r: [0.05, 0.1, 0] });
    k.box([0.19, 0.035, -0.11], [0.09, 0.05, 0.1], P2, { both });
    k.box([0.19, 0.009, 0.05], [0.16, 0.018, 0.36], RUBBER, { both });
    // rams at the shoulders
    k.ram('chest', [0.27, 1.27, -0.12], 'armR', [0.42, 1.2, -0.1], 0.02, { both });
    return k.finish({ scale: 1.1, eyeAt: [0, 1.645, 0.25] });
  }

  /* ---------------- Zapper ---------------- */
  function zapper() {
    const k = new Kit({
      body: [null, [0, 0.95, 0]],
      chest: ['body', [0, 1.12, -0.01]],
      head: ['chest', [0, 1.6, 0.06]],
      armR: ['chest', [0.3, 1.48, 0]],
      elbowR: ['armR', [0.35, 1.18, -0.05]],
      handR: ['elbowR', [0.35, 0.87, 0.04]],
      legR: [null, [0.12, 0.93, 0]],
      kneeR: ['legR', [0.14, 0.53, 0.07]],
      footR: ['kneeR', [0.14, 0.09, -0.03]],
    });
    const P = paint('#54706c');
    const P2 = paint('#c7c0ad');
    const both = true;
    const GLASS = { c: '#9fb8b8', rough: 0.12, metal: 0, k: 0 };
    k.on('body');
    k.box([0, 0.95, 0], [0.24, 0.13, 0.18], DARK, { cut: 0.03, ch: 0.018 });
    k.rod([0.05, 0.93, 0], [0.2, 0.93, 0], 0.06, STEEL, { both });
    k.rod([0, 1.0, -0.01], [0, 1.15, -0.01], 0.05, STEEL, {});
    for (const a of [0.7, 2.4, 3.9, 5.5])
      k.hose(
        [
          [Math.sin(a) * 0.07, 0.98, Math.cos(a) * 0.06],
          [Math.sin(a) * 0.1, 1.07, Math.cos(a) * 0.09],
          [Math.sin(a) * 0.07, 1.16, Math.cos(a) * 0.07],
        ],
        0.013,
        a < 1 ? { c: '#7a2015', rough: 0.6, metal: 0, k: 0 } : RUBBER,
      );
    // a narrow chest of white enamel and teal, a glass tube of light in the breastbone
    k.on('chest');
    k.plate(
      [
        [-0.12, -0.21],
        [0.12, -0.21],
        [0.215, 0.05],
        [0.2, 0.18],
        [0.13, 0.22],
        [-0.13, 0.22],
        [-0.2, 0.18],
        [-0.215, 0.05],
      ],
      0.22,
      [0, 1.36, 0],
      P,
      { ch: 0.028, rim: 0.04 },
    );
    k.plate(
      [
        [-0.065, -0.17],
        [-0.02, -0.17],
        [-0.02, 0.15],
        [-0.15, 0.15],
        [-0.165, 0.05],
      ],
      0.024,
      [0, 1.38, 0.115],
      P2,
      { ch: 0.008, both },
    );
    k.rod([0, 1.23, 0.128], [0, 1.52, 0.128], 0.017, GLASS, { glow: -0.8, seg: 10 });
    k.box([0, 1.215, 0.125], [0.05, 0.03, 0.05], DARK);
    k.box([0, 1.535, 0.125], [0.05, 0.03, 0.05], DARK);
    k.sign('bolt', [0.095, 1.45, 0.129], 0.06, P2, { both });
    k.sign('volt', [0, 1.185, 0.112], 0.15, P, {});
    k.box([0.17, 1.57, -0.01], [0.12, 0.025, 0.2], P2, { r: [0, 0, -0.35], both });
    // the bank of cells on its back, wired up
    k.box([0, 1.4, -0.2], [0.3, 0.38, 0.13], DARK, { ch: 0.014 });
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.095;
      k.rod([x, 1.22, -0.27], [x, 1.55, -0.27], 0.04, paint(i === 1 ? '#a8571c' : '#23262a', 0.7));
      k.turn(
        [x, 1.55, -0.27],
        [x, 1.62, -0.27],
        [
          [0.03, 0],
          [0.03, 0.3],
          [0.014, 0.4],
          [0.014, 0.9],
          [0, 1],
        ],
        COPPER,
      );
    }
    k.hose(
      [
        [-0.095, 1.61, -0.27],
        [-0.05, 1.68, -0.27],
        [0, 1.61, -0.27],
      ],
      0.011,
      COPPER,
    );
    k.hose(
      [
        [0, 1.61, -0.27],
        [0.05, 1.68, -0.27],
        [0.095, 1.61, -0.27],
      ],
      0.011,
      COPPER,
    );
    k.sign('bars', [0, 1.38, -0.3115], 0.15, paint('#a8571c'), { r: [0, PI, 0] });
    // cables from the cells to the gun arm
    k.hose(
      [
        [-0.14, 1.55, -0.24],
        [-0.27, 1.62, -0.18],
        [-0.34, 1.52, -0.08],
        [-0.33, 1.42, -0.05],
      ],
      0.022,
    );
    k.hose(
      [
        [-0.14, 1.48, -0.24],
        [-0.25, 1.52, -0.22],
        [-0.33, 1.44, -0.12],
        [-0.34, 1.36, -0.07],
      ],
      0.016,
      { c: '#a8571c', rough: 0.55, metal: 0, k: 0 },
    );
    // the head: long and low with a slot of an eye, a coil at the back
    k.on('head');
    k.rod([0, 1.57, 0.02], [0, 1.65, 0.05], 0.045, DARK);
    k.plate(
      [
        [-0.075, -0.06],
        [0.075, -0.06],
        [0.1, 0.02],
        [0.07, 0.075],
        [-0.07, 0.075],
        [-0.1, 0.02],
      ],
      0.24,
      [0, 1.72, 0.08],
      P2,
      { ch: 0.022 },
    );
    k.box([0, 1.727, 0.2], [0.16, 0.042, 0.02], BLACK);
    k.box(
      [0, 1.727, 0.209],
      [0.135, 0.02, 0.012],
      { c: '#200302', rough: 0.08, metal: 0, k: 0 },
      { glow: 1 },
    );
    k.box([0, 1.772, 0.15], [0.17, 0.02, 0.15], P, { r: [0.12, 0, 0] });
    k.box([0, 1.672, 0.17], [0.09, 0.035, 0.09], DARK);
    for (const s of [1, -1]) {
      k.turn(
        [s * 0.055, 1.78, -0.01],
        [s * 0.095, 1.98, -0.05],
        [
          [0.022, 0],
          [0.022, 0.12],
          [0.03, 0.16],
          [0.018, 0.22],
          [0.028, 0.3],
          [0.016, 0.36],
          [0.024, 0.44],
          [0.012, 0.5],
          [0.008, 0.9],
          [0, 0.9],
        ],
        { c: '#8c5b40', rough: 0.3, metal: 0, k: 0 },
        { seg: 12 },
      );
      k.ball([s * 0.095, 1.985, -0.05], 0.022, COPPER, { glow: -0.5 });
    }
    // left hand side (x > 0): an ordinary arm; the other carries the coil gun
    const arm = (side) => {
      const S = side > 0 ? 'R' : 'L';
      const at = (x, y, z) => [x * side, y, z];
      k.on('arm' + S);
      k.ball(at(0.3, 1.48, 0), 0.066, STEEL);
      k.plate(
        [
          [-0.07, -0.09],
          [0.07, -0.09],
          [0.085, 0.02],
          [0.05, 0.08],
          [-0.05, 0.08],
          [-0.085, 0.02],
        ],
        0.024,
        at(0.365, 1.49, 0),
        P,
        { r: [0, (side * PI) / 2, side * 0.2] },
      );
      k.rod(at(0.315, 1.45, 0), at(0.345, 1.2, -0.045), 0.032, IRON);
      k.rod(at(0.3, 1.18, -0.05), at(0.4, 1.18, -0.05), 0.047, STEEL);
      k.on('elbow' + S);
    };
    arm(1);
    k.turn(
      [0.35, 1.17, -0.05],
      [0.35, 0.9, 0.03],
      [
        [0.035, 0],
        [0.055, 0.1],
        [0.06, 0.5],
        [0.042, 0.95],
        [0.03, 1],
      ],
      P2,
    );
    k.on('handR');
    k.box([0.35, 0.845, 0.045], [0.055, 0.08, 0.08], DARK);
    for (let i = 0; i < 3; i++)
      k.hose(
        [
          [0.35, 0.82, 0.02 + i * 0.027],
          [0.362, 0.77, 0.022 + i * 0.03],
          [0.335, 0.72, 0.022 + i * 0.03],
        ],
        0.0115,
        STEEL,
      );
    k.hose(
      [
        [0.325, 0.84, 0.08],
        [0.31, 0.79, 0.1],
        [0.315, 0.75, 0.09],
      ],
      0.012,
      STEEL,
    );
    arm(-1);
    // the coil gun: a barrel wound with copper between two rings of insulators, prongs and a ball of light
    k.turn(
      [-0.35, 1.19, -0.055],
      [-0.35, 0.8, 0.065],
      [
        [0.04, 0],
        [0.085, 0.08],
        [0.085, 0.3],
        [0.06, 0.34],
        [0.06, 0.62],
        [0.09, 0.66],
        [0.09, 0.76],
        [0.05, 0.8],
        [0.05, 1],
        [0, 1],
      ],
      DARK,
    );
    for (let i = 0; i < 7; i++) {
      const t = 0.355 + i * 0.041;
      k.turn(
        [-0.35, 1.19 - 0.39 * t, -0.055 + 0.12 * t],
        [-0.35, 1.19 - 0.39 * (t + 0.036), -0.055 + 0.12 * (t + 0.036)],
        [
          [0.06, 0],
          [0.073, 0.5],
          [0.06, 1],
        ],
        COPPER,
      );
    }
    k.on('handL');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2 + 0.5;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      k.hose(
        [
          [-0.35 + s * 0.05, 0.81, 0.06 + c * 0.05],
          [-0.35 + s * 0.085, 0.75, 0.08 + c * 0.085],
          [-0.35 + s * 0.06, 0.67, 0.105 + c * 0.06],
          [-0.35 + s * 0.03, 0.645, 0.112 + c * 0.03],
        ],
        0.011,
        STEEL,
      );
    }
    k.ball([-0.35, 0.735, 0.085], 0.034, { c: '#dff6ff', rough: 0.1, metal: 0, k: 0 }, { glow: -1 });
    // long thin legs, a spring at the shin
    k.on('legR');
    k.plate(
      [
        [-0.045, 0.02],
        [0.04, 0.02],
        [0.095, -0.38],
        [0.04, -0.39],
      ],
      0.05,
      [0.165, 0.93, 0],
      P,
      { r: [0, -PI / 2, 0], both, ch: 0.012 },
    );
    k.rod([0.09, 0.53, 0.07], [0.2, 0.53, 0.07], 0.047, STEEL, { both });
    k.on('kneeR');
    k.turn(
      [0.14, 0.53, 0.065],
      [0.14, 0.11, -0.025],
      [
        [0.03, 0],
        [0.034, 0.3],
        [0.024, 0.9],
        [0.02, 1],
      ],
      IRON,
      { both },
    );
    k.plate(
      [
        [-0.035, -0.17],
        [0.035, -0.17],
        [0.055, 0.1],
        [0.035, 0.17],
        [-0.035, 0.17],
        [-0.055, 0.1],
      ],
      0.025,
      [0.14, 0.38, 0.085],
      P2,
      { r: [0.2, 0, 0], both },
    );
    k.ram('legR', [0.135, 0.8, -0.035], 'kneeR', [0.14, 0.3, -0.03], 0.02, { both });
    k.on('footR');
    k.rod([0.095, 0.09, -0.03], [0.185, 0.09, -0.03], 0.034, STEEL, { both });
    k.box([0.14, 0.045, 0.06], [0.09, 0.045, 0.26], P, { both, ch: 0.014 });
    k.box([0.14, 0.03, -0.1], [0.05, 0.035, 0.09], DARK, { both });
    k.box([0.14, 0.009, 0.05], [0.1, 0.018, 0.3], RUBBER, { both });
    return k.finish({ scale: 1.2, eyeAt: [0, 1.727, 0.21], muzzle: [-0.35, 0.68, 0.1], muzzleOn: 'handL' });
  }

  /* ---------------- Shieldbot ---------------- */
  function shieldbot() {
    const k = new Kit({
      body: [null, [0, 0.92, 0]],
      chest: ['body', [0, 1.14, -0.02]],
      head: ['chest', [0, 1.66, 0.1]],
      armR: ['chest', [0.5, 1.56, -0.02]],
      elbowR: ['armR', [0.58, 1.18, -0.06]],
      handR: ['elbowR', [0.58, 0.82, 0.08]],
      legR: [null, [0.21, 0.9, 0]],
      kneeR: ['legR', [0.25, 0.52, 0.08]],
      footR: ['kneeR', [0.25, 0.12, -0.02]],
      shield: ['elbowL', [-0.58, 1.02, 0.2]],
    });
    const P = paint('#3f4a37');
    const P2 = paint('#2c352a');
    const both = true;
    k.on('body');
    k.plate(
      [
        [-0.2, -0.12],
        [0.2, -0.12],
        [0.27, 0.02],
        [0.22, 0.12],
        [-0.22, 0.12],
        [-0.27, 0.02],
      ],
      0.32,
      [0, 0.94, 0],
      DARK,
      { ch: 0.03 },
    );
    k.rod([0.12, 0.9, 0], [0.36, 0.9, 0], 0.095, STEEL, { both });
    k.ring([0.36, 0.9, 0], 0.062, [1, 0, 0], 8, 0.012, { both });
    k.box([0, 0.9, 0.18], [0.2, 0.2, 0.03], P, { r: [-0.08, 0, 0], cut: 0.03 });
    k.turn(
      [0, 1.02, -0.02],
      [0, 1.2, -0.02],
      [
        [0.22, 0],
        [0.23, 0.15],
        [0.19, 0.3],
        [0.23, 0.45],
        [0.19, 0.6],
        [0.23, 0.75],
        [0.2, 1],
      ],
      RUBBER,
    );
    // a hull like a safe: thick plate, welded ribs, a round door with a wheel
    k.on('chest');
    k.plate(
      [
        [-0.27, -0.25],
        [0.27, -0.25],
        [0.43, -0.04],
        [0.44, 0.17],
        [0.34, 0.27],
        [-0.34, 0.27],
        [-0.44, 0.17],
        [-0.43, -0.04],
      ],
      0.46,
      [0, 1.42, -0.02],
      P,
      { ch: 0.05, rim: 0.06 },
    );
    k.turn(
      [0, 1.41, 0.2],
      [0, 1.41, 0.262],
      [
        [0.19, 0],
        [0.19, 0.55],
        [0.17, 0.85],
        [0.13, 0.85],
        [0.12, 0.6],
        [0, 0.6],
      ],
      P2,
    );
    k.ring([0, 1.41, 0.25], 0.152, [0, 0, 1], 10, 0.013);
    k.turn(
      [0, 1.41, 0.24],
      [0, 1.41, 0.29],
      [
        [0.03, 0],
        [0.03, 0.8],
        [0.02, 1],
        [0, 1],
      ],
      STEEL,
    );
    for (const a of [0.4, 1.97, 3.54, 5.11])
      k.rod([0, 1.41, 0.272], [Math.sin(a) * 0.1, 1.41 + Math.cos(a) * 0.1, 0.272], 0.0095, STEEL, {
        seg: 8,
      });
    k.add(
      loose(new THREE.TorusGeometry(0.1, 0.011, LOW ? 6 : 10, LOW ? 16 : 30), 0.4),
      k.place([0, 1.41, 0.272]),
      STEEL,
    );
    k.box([0, 1.2, 0.205], [0.5, 0.05, 0.05], DARK, { stripe: 7, c: '#ffffff' });
    k.sign('n9', [0.285, 1.5, 0.2125], 0.085, P, {});
    k.sign('text', [-0.28, 1.53, 0.2125], 0.16, P, {});
    k.box([0.36, 1.71, -0.02], [0.22, 0.05, 0.42], P2, { r: [0, 0, -0.42], both, ch: 0.016 });
    k.bolts(
      [
        [0.3, 1.768, 0.13],
        [0.3, 1.768, -0.17],
        [0.43, 1.706, 0.13],
        [0.43, 1.706, -0.17],
      ],
      [0.4, 0.9, 0],
      0.014,
      { both },
    );
    // a boiler of an engine behind, pipes, a grille
    k.rod([-0.26, 1.42, -0.32], [0.26, 1.42, -0.32], 0.16, DARK);
    for (const x of [-0.2, -0.07, 0.07, 0.2])
      k.turn(
        [x - 0.015, 1.42, -0.32],
        [x + 0.015, 1.42, -0.32],
        [
          [0.16, 0],
          [0.172, 0.1],
          [0.172, 0.9],
          [0.16, 1],
        ],
        IRON,
      );
    k.hose(
      [
        [0.2, 1.55, -0.38],
        [0.22, 1.7, -0.38],
        [0.22, 1.85, -0.36],
      ],
      0.045,
      { c: '#5a3b2a', rough: 0.75, metal: 0.7, k: 0 },
      { both },
    );
    k.turn(
      [0.22, 1.84, -0.36],
      [0.225, 1.93, -0.38],
      [
        [0.055, 0],
        [0.058, 1],
        [0.043, 1],
        [0.043, 0.3],
        [0, 0.3],
      ],
      IRON,
      { both, ao: 0.7 },
    );
    k.hose(
      [
        [-0.3, 1.25, -0.24],
        [-0.34, 1.08, -0.2],
        [-0.18, 0.96, -0.16],
      ],
      0.026,
      RUBBER,
      { both },
    );
    // a head sunk between the shoulders: a drum with a slit, two lamps
    k.on('head');
    k.turn(
      [0, 1.62, 0.08],
      [0, 1.88, 0.08],
      [
        [0.16, 0],
        [0.165, 0.15],
        [0.165, 0.7],
        [0.12, 0.95],
        [0.05, 1],
        [0, 1],
      ],
      P,
    );
    k.box([0, 1.765, 0.235], [0.22, 0.05, 0.04], BLACK, { cut: 0.01 });
    k.rod(
      [0.05, 1.765, 0.235],
      [0.05, 1.765, 0.262],
      0.021,
      { c: '#200302', rough: 0.05, metal: 0, k: 0 },
      { glow: 1, both, seg: 12 },
    );
    k.box([0, 1.815, 0.215], [0.27, 0.035, 0.1], P2, { r: [0.15, 0, 0] });
    k.box([0, 1.69, 0.225], [0.17, 0.06, 0.05], DARK, { cut: 0.015 });
    for (let i = -2; i <= 2; i++) k.box([i * 0.028, 1.69, 0.252], [0.01, 0.042, 0.008], BLACK);
    // arms of pipe and plate
    k.on('armR');
    k.ball([0.5, 1.56, -0.02], 0.13, STEEL, { both });
    k.turn(
      [0.51, 1.52, -0.025],
      [0.575, 1.22, -0.058],
      [
        [0.08, 0],
        [0.095, 0.2],
        [0.095, 0.8],
        [0.075, 1],
      ],
      P,
      { both },
    );
    k.plate(
      [
        [-0.14, -0.14],
        [0.14, -0.14],
        [0.17, 0.03],
        [0.11, 0.13],
        [-0.11, 0.13],
        [-0.17, 0.03],
      ],
      0.04,
      [0.635, 1.58, -0.02],
      P2,
      { r: [0, PI / 2, 0.2], both, ch: 0.014 },
    );
    k.rod([0.49, 1.18, -0.06], [0.67, 1.18, -0.06], 0.088, STEEL, { both });
    k.ring([0.67, 1.18, -0.06], 0.055, [1, 0, 0], 6, 0.012, { both });
    k.on('elbowR');
    k.turn(
      [0.58, 1.17, -0.05],
      [0.58, 0.86, 0.065],
      [
        [0.07, 0],
        [0.12, 0.12],
        [0.135, 0.35],
        [0.135, 0.75],
        [0.1, 0.95],
        [0.08, 1],
      ],
      P,
      { both },
    );
    k.on('handR');
    // the free hand is a pile driver
    k.rod([0.58, 0.88, 0.06], [0.58, 0.78, 0.095], 0.1, DARK);
    k.turn(
      [0.58, 0.8, 0.088],
      [0.58, 0.6, 0.158],
      [
        [0.13, 0],
        [0.14, 0.08],
        [0.14, 0.62],
        [0.12, 0.72],
        [0.1, 0.72],
        [0.085, 1],
        [0, 1],
      ],
      IRON,
    );
    k.turn(
      [0.58, 0.77, 0.099],
      [0.58, 0.72, 0.117],
      [
        [0.14, 0],
        [0.147, 0.1],
        [0.147, 0.9],
        [0.14, 1],
      ],
      DARK,
      { stripe: 9, c: '#ffffff' },
    );
    k.on('handL');
    k.rod([-0.58, 0.88, 0.06], [-0.58, 0.8, 0.09], 0.085, DARK);
    k.box([-0.58, 0.78, 0.11], [0.12, 0.12, 0.13], IRON, { r: [0.35, 0, 0] });
    // the shield: a slab of blast door, bent at the sides, its window barred
    k.on('shield');
    const Z = 0.33;
    const X = -0.5;
    k.plate(
      [
        [-0.3, -0.7],
        [0.3, -0.7],
        [0.36, -0.55],
        [0.36, 0.58],
        [0.26, 0.7],
        [-0.26, 0.7],
        [-0.36, 0.58],
        [-0.36, -0.55],
      ],
      0.055,
      [X, 1.05, Z],
      P2,
      { ch: 0.016, rim: 0.05 },
    );
    for (const s of [1, -1])
      k.plate(
        [
          [-0.07, -0.55],
          [0.07, -0.5],
          [0.07, 0.5],
          [-0.07, 0.57],
        ],
        0.045,
        [X + s * 0.405, 1.05, Z - 0.035],
        P2,
        { r: [0, s * 0.62, 0], ch: 0.013 },
      );
    k.box([X, 1.05, Z + 0.04], [0.62, 0.07, 0.03], IRON);
    k.box([X, 0.55, Z + 0.036], [0.6, 0.1, 0.02], DARK, { stripe: 6, c: '#ffffff' });
    k.box([X, 1.47, Z + 0.03], [0.4, 0.13, 0.025], IRON);
    k.box([X, 1.47, Z + 0.036], [0.33, 0.075, 0.025], { c: '#0d1416', rough: 0.07, metal: 0, k: 0 });
    for (let i = -2; i <= 2; i++)
      k.rod([X + i * 0.062, 1.42, Z + 0.054], [X + i * 0.062, 1.52, Z + 0.054], 0.007, STEEL, { seg: 6 });
    k.sign('vexx', [X, 1.25, Z + 0.0285], 0.46, paint('#b9b19c', 0.9), {});
    k.sign('skull', [X, 0.83, Z + 0.0285], 0.2, P2, {});
    const B = [];
    for (const y of [0.44, 0.7, 0.95, 1.2, 1.38, 1.62])
      B.push([X - 0.3, y, Z + 0.028], [X + 0.3, y, Z + 0.028]);
    k.bolts(B, [0, 0, 1], 0.015);
    k.rod([-0.58, 0.95, 0.12], [-0.55, 0.98, 0.31], 0.035, IRON);
    k.rod([-0.58, 1.1, 0.06], [-0.55, 1.14, 0.31], 0.035, IRON);
    // pillars for legs
    k.on('legR');
    k.turn(
      [0.23, 0.9, 0],
      [0.25, 0.54, 0.075],
      [
        [0.1, 0],
        [0.125, 0.15],
        [0.125, 0.8],
        [0.09, 1],
      ],
      P,
      { both },
    );
    k.rod([0.15, 0.52, 0.08], [0.355, 0.52, 0.08], 0.085, STEEL, { both });
    k.ring([0.355, 0.52, 0.08], 0.055, [1, 0, 0], 6, 0.012, { both });
    k.on('kneeR');
    k.turn(
      [0.25, 0.5, 0.07],
      [0.25, 0.14, -0.01],
      [
        [0.07, 0],
        [0.11, 0.2],
        [0.13, 0.75],
        [0.1, 1],
      ],
      P2,
      { both },
    );
    k.plate(
      [
        [-0.08, -0.15],
        [0.08, -0.15],
        [0.11, 0.06],
        [0.07, 0.17],
        [-0.07, 0.17],
        [-0.11, 0.06],
      ],
      0.04,
      [0.25, 0.4, 0.165],
      P,
      { r: [0.1, 0, 0], both, ch: 0.013 },
    );
    k.ram('legR', [0.25, 0.8, -0.12], 'kneeR', [0.25, 0.26, -0.15], 0.034, { both });
    k.on('footR');
    k.rod([0.16, 0.12, -0.02], [0.34, 0.12, -0.02], 0.06, STEEL, { both });
    k.box([0.25, 0.07, 0.06], [0.24, 0.08, 0.34], P, { both, ch: 0.022, cut: 0.02 });
    k.box([0.25, 0.05, 0.25], [0.2, 0.06, 0.08], IRON, { both, r: [0.2, 0, 0] });
    k.box([0.25, 0.012, 0.05], [0.26, 0.024, 0.42], RUBBER, { both });
    k.ram('chest', [0.38, 1.28, -0.16], 'armR', [0.555, 1.3, -0.13], 0.03, { both });
    return k.finish({ scale: 0.95, eyeAt: [0, 1.765, 0.26] });
  }

  /* ---------------- the Junk Titan: seven metres of scrapyard ---------------- */
  function titan() {
    const k = new Kit(
      {
        body: [null, [0, 3.5, 0]],
        chest: ['body', [0, 4.15, -0.05]],
        head: ['chest', [0, 6.15, 0.55]],
        armR: ['chest', [1.85, 5.65, -0.05]],
        elbowR: ['armR', [2.2, 4.0, -0.25]],
        handR: ['elbowR', [2.2, 2.45, 0.25]],
        legR: [null, [0.85, 3.4, 0]],
        kneeR: ['legR', [1.02, 1.95, 0.32]],
        footR: ['kneeR', [1.02, 0.42, -0.08]],
      },
      0.33,
    );
    const both = true;
    const RED = paint('#7c2a1a');
    const CREAM = paint('#a89c82');
    const TEAL = paint('#2f4a4c');
    const YEL = paint('#8f5c17');
    // hips: the axle and chassis of a lorry
    k.on('body');
    k.box([0, 3.45, 0], [1.3, 0.5, 0.85], DARK, { cut: 0.12, ch: 0.06 });
    k.rod([0.55, 3.4, 0], [1.4, 3.4, 0], 0.36, IRON, { both, edge: 0.05 });
    k.turn(
      [1.4, 3.4, 0],
      [1.52, 3.4, 0],
      [
        [0.3, 0],
        [0.32, 0.5],
        [0.22, 0.6],
        [0.22, 1],
        [0, 1],
      ],
      STEEL,
      { both },
    );
    k.ring([1.47, 3.4, 0], 0.26, [1, 0, 0], 8, 0.04, { both });
    k.box([0, 3.35, 0.5], [0.8, 0.6, 0.12], YEL, { r: [-0.1, 0, 0], cut: 0.1, ch: 0.03 });
    k.sign('tri', [0, 3.35, 0.567], 0.36, YEL, { r: [-0.1, 0, 0] });
    k.turn(
      [0, 3.65, -0.05],
      [0, 4.35, -0.05],
      [
        [0.55, 0],
        [0.62, 0.1],
        [0.5, 0.2],
        [0.62, 0.32],
        [0.5, 0.44],
        [0.62, 0.56],
        [0.5, 0.68],
        [0.62, 0.8],
        [0.55, 1],
      ],
      RUBBER,
    );
    k.hose(
      [
        [0.55, 3.6, -0.4],
        [0.8, 3.95, -0.6],
        [0.6, 4.4, -0.6],
      ],
      0.07,
      RUBBER,
      { both },
    );
    k.hose(
      [
        [0.4, 3.6, -0.45],
        [0.55, 3.95, -0.72],
        [0.4, 4.4, -0.66],
      ],
      0.05,
      { c: '#7a2015', rough: 0.6, metal: 0, k: 0 },
      { both },
    );
    // the hull: container sides, a lorry's bonnet, and in the middle the turbine that keeps it going
    k.on('chest');
    k.plate(
      [
        [-0.85, -0.95],
        [0.85, -0.95],
        [1.5, -0.15],
        [1.55, 0.6],
        [1.15, 1.0],
        [-1.15, 1.0],
        [-1.55, 0.6],
        [-1.5, -0.15],
      ],
      1.5,
      [0, 5.05, -0.1],
      RED,
      { ch: 0.13, rim: 0.12 },
    );
    // corrugated sides
    for (let i = 0; i < 6; i++)
      k.box(
        [1.05 + i * 0.075, 4.45 + i * 0.09, -0.1 - (i % 2) * 0.02],
        [0.07, 0.75, 1.38],
        i % 2 ? RED : paint('#5f2014'),
        { both, r: [0, 0, 0.0], ch: 0.02 },
      );
    k.turn(
      [0, 5.05, 0.6],
      [0, 5.05, 0.95],
      [
        [0.74, 0],
        [0.76, 0.5],
        [0.7, 0.85],
        [0.58, 1],
        [0.52, 0.95],
        [0.5, 0.2],
        [0, 0.2],
      ],
      IRON,
    );
    k.ring([0, 5.05, 0.9], 0.66, [0, 0, 1], 12, 0.045);
    k.on('chest');
    k.ball([0, 5.05, 0.68], [0.36, 0.36, 0.16], { c: '#bfeaf2', rough: 0.12, metal: 0, k: 0 }, { glow: -1 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2;
      k.box([Math.sin(a) * 0.4, 5.05 + Math.cos(a) * 0.4, 0.78], [0.05, 0.28, 0.1], STEEL, {
        r: [0, 0.5, -a],
        ch: 0.01,
      });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + PI / 4;
      k.rod(
        [Math.sin(a) * 0.16, 5.05 + Math.cos(a) * 0.16, 0.92],
        [Math.sin(a) * 0.56, 5.05 + Math.cos(a) * 0.56, 0.93],
        0.035,
        DARK,
      );
    }
    k.turn(
      [0, 5.05, 0.88],
      [0, 5.05, 1.0],
      [
        [0.17, 0],
        [0.17, 0.5],
        [0.1, 1],
        [0, 1],
      ],
      DARK,
    );
    // plates bolted on wherever there was room: a car door, a road sign's back, tread plate
    k.plate(
      [
        [-0.45, -0.3],
        [0.42, -0.3],
        [0.5, 0.05],
        [0.3, 0.36],
        [-0.3, 0.38],
        [-0.5, 0.05],
      ],
      0.07,
      [-0.98, 5.5, 0.72],
      CREAM,
      { r: [-0.12, 0.35, 0.12], ch: 0.02 },
    );
    k.box(
      [-0.98, 5.62, 0.76],
      [0.52, 0.2, 0.04],
      { c: '#10181c', rough: 0.07, metal: 0, k: 0 },
      { r: [-0.12, 0.35, 0.12] },
    );
    k.plate(
      [
        [-0.4, -0.35],
        [0.4, -0.35],
        [0.4, 0.35],
        [-0.4, 0.35],
      ],
      0.05,
      [0.98, 5.5, 0.72],
      TEAL,
      { r: [-0.12, -0.35, -0.08], ch: 0.018 },
    );
    k.sign('crush', [0.985, 5.52, 0.752], 0.66, TEAL, { r: [-0.12, -0.35, -0.08] });
    k.bolts(
      [
        [-0.62, 5.24, 0.72],
        [-0.62, 5.76, 0.66],
        [0.68, 5.22, 0.78],
        [0.72, 5.8, 0.72],
        [1.3, 5.25, 0.55],
        [1.32, 5.78, 0.5],
      ],
      [0, 0, 1],
      0.045,
    );
    k.box([0, 4.22, 0.66], [1.35, 0.24, 0.14], DARK, { stripe: 1.6, c: '#ffffff', ch: 0.03 });
    k.sign('gauge', [0.62, 4.55, 0.655], 0.3, RED, {});
    k.sign('gauge', [-0.62, 4.55, 0.655], 0.3, RED, {});
    // the back: a radiator, stacks, a coil of hose
    k.box([0, 5.1, -1.0], [1.7, 1.3, 0.35], DARK, { ch: 0.05 });
    for (let i = 0; i < 9; i++)
      k.box([0, 4.55 + i * 0.135, -1.18], [1.55, 0.05, 0.08], IRON, { ch: 0.01, ao: 0.8 });
    k.hose(
      [
        [0.62, 5.6, -1.05],
        [0.66, 6.2, -1.1],
        [0.68, 6.7, -1.08],
        [0.72, 7.05, -1.12],
      ],
      0.15,
      { c: '#5a3b2a', rough: 0.75, metal: 0.7, k: 0 },
      { both },
    );
    k.turn(
      [0.72, 6.95, -1.11],
      [0.74, 7.3, -1.17],
      [
        [0.17, 0],
        [0.18, 0.9],
        [0.17, 1],
        [0.13, 1],
        [0.13, 0.3],
        [0, 0.3],
      ],
      IRON,
      { both, ao: 0.7 },
    );
    // missile racks on the shoulders
    for (const s of [1, -1]) {
      k.box([s * 1.22, 6.28, -0.15], [0.86, 0.56, 1.05], s > 0 ? TEAL : CREAM, {
        r: [-0.35, 0, 0],
        ch: 0.04,
      });
      for (let i = 0; i < 6; i++) {
        const [x, y] = [s * 1.22 + ((i % 3) - 1) * 0.25, 6.28 + (i < 3 ? 0.13 : -0.12)];
        const [dy, dz] = [0.343, 0.939];
        const at = (t) => [x, y + dy * t + 0.0, -0.15 + dz * t - (y - 6.28) * 0.34];
        k.turn(
          at(0.5),
          at(0.6),
          [
            [0.1, 0],
            [0.108, 0.4],
            [0.1, 1],
            [0.08, 1],
            [0.08, 0.2],
            [0, 0.2],
          ],
          DARK,
        );
        k.turn(
          at(0.42),
          at(0.585),
          [
            [0.07, 0],
            [0.07, 0.4],
            [0.03, 0.95],
            [0, 1],
          ],
          paint('#8a1f14', 0.4),
        );
      }
    }
    // the head: the cab of a lorry
    k.on('head');
    k.rod([0, 5.95, 0.4], [0, 6.3, 0.55], 0.26, IRON);
    k.plate(
      [
        [-0.42, -0.34],
        [0.42, -0.34],
        [0.5, 0.0],
        [0.38, 0.34],
        [-0.38, 0.34],
        [-0.5, 0.0],
      ],
      0.75,
      [0, 6.62, 0.62],
      RED,
      { ch: 0.07 },
    );
    k.box([0, 6.72, 1.0], [0.78, 0.2, 0.05], BLACK, { cut: 0.04 });
    k.box(
      [0, 6.72, 1.02],
      [0.68, 0.1, 0.05],
      { c: '#200302', rough: 0.06, metal: 0, k: 0 },
      { glow: 1, cut: 0.02 },
    );
    k.box([0, 6.91, 0.86], [0.92, 0.08, 0.5], CREAM, { r: [0.12, 0, 0], ch: 0.02 });
    for (let i = 0; i < 5; i++) k.box([0, 6.52 - i * 0.055, 1.005], [0.56, 0.028, 0.05], STEEL);
    k.box([0, 6.24, 0.95], [0.95, 0.13, 0.16], IRON, { ch: 0.03 });
    k.turn(
      [0.4, 6.48, 0.97],
      [0.4, 6.48, 1.05],
      [
        [0.095, 0],
        [0.095, 0.6],
        [0.075, 1],
        [0, 0.85],
      ],
      CHROME,
      { both },
    );
    k.turn(
      [0.4, 6.48, 1.0],
      [0.4, 6.48, 1.04],
      [
        [0.07, 0],
        [0.06, 0.8],
        [0, 1],
      ],
      { c: '#fff4d6', rough: 0.1, metal: 0, k: 0 },
      { glow: 0.35, both },
    );
    k.rod([0.3, 6.95, 0.4], [0.32, 7.25, 0.36], 0.018, STEEL, { both });
    k.ball(
      [0.3, 7.02, 0.7],
      [0.09, 0.1, 0.09],
      { c: '#7a3206', rough: 0.15, metal: 0, k: 0 },
      { both, glow: 0.4 },
    );
    // arms: tyres at the shoulder, a boom from a digger, drums for forearms
    k.on('armR');
    k.rod([1.4, 5.65, -0.05], [1.95, 5.65, -0.05], 0.4, IRON, { both, edge: 0.05 });
    k.turn(
      [1.62, 5.65, -0.05],
      [2.0, 5.65, -0.05],
      [
        [0.36, 0],
        [0.58, 0.08],
        [0.62, 0.25],
        [0.62, 0.75],
        [0.58, 0.92],
        [0.36, 1],
      ],
      RUBBER,
      { both },
    );
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2;
      k.box([1.81, 5.65 + Math.cos(a) * 0.62, -0.05 + Math.sin(a) * 0.62], [0.34, 0.035, 0.1], RUBBER, {
        r: [a, 0, 0],
        both,
        ch: 0.01,
      });
    }
    k.turn(
      [1.95, 5.65, -0.05],
      [2.06, 5.65, -0.05],
      [
        [0.34, 0],
        [0.34, 0.4],
        [0.2, 0.55],
        [0.12, 1],
        [0, 1],
      ],
      STEEL,
      { both },
    );
    k.ring([2.0, 5.65, -0.05], 0.27, [1, 0, 0], 6, 0.035, { both });
    k.plate(
      [
        [-0.22, 0.1],
        [-0.25, -0.5],
        [-0.17, -1.7],
        [0.13, -1.7],
        [0.28, -0.6],
        [0.24, 0.1],
      ],
      0.4,
      [2.02, 5.65, -0.08],
      YEL,
      { r: [0.12, PI / 2, 0], ch: 0.05, both },
    );
    k.rod([1.85, 4.0, -0.25], [2.55, 4.0, -0.25], 0.27, STEEL, { both, edge: 0.03 });
    k.ring([2.55, 4.0, -0.25], 0.18, [1, 0, 0], 6, 0.035, { both });
    k.on('elbowR');
    k.turn(
      [2.2, 3.95, -0.22],
      [2.2, 2.65, 0.19],
      [
        [0.22, 0],
        [0.4, 0.1],
        [0.44, 0.13],
        [0.42, 0.18],
        [0.42, 0.45],
        [0.45, 0.48],
        [0.42, 0.52],
        [0.42, 0.8],
        [0.45, 0.84],
        [0.42, 0.9],
        [0.3, 1],
      ],
      TEAL,
      { both },
    );
    k.sign('skull', [2.2, 3.32, 0.401], 0.4, TEAL, { r: [-0.305, 0, 0], both });
    k.hose(
      [
        [2.0, 4.1, -0.55],
        [1.72, 3.5, -0.4],
        [1.9, 2.9, 0.0],
      ],
      0.055,
      RUBBER,
      { both },
    );
    // the right fist is a wrecker's grab, the left (x < 0) a hammer of a solid block
    k.on('handR');
    k.rod([2.2, 2.7, 0.17], [2.2, 2.35, 0.28], 0.34, DARK, { edge: 0.04 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + PI / 4;
      const f = (r, t) => [
        2.2 + Math.sin(a) * r,
        2.4 - t * 0.95 + Math.cos(a) * r * 0.3,
        0.27 + t * 0.3 + Math.cos(a) * r * 0.95,
      ];
      k.rod(f(0.24, 0), f(0.46, 0.25), 0.11, STEEL, {});
      k.rod(f(0.46, 0.25), f(0.42, 0.75), 0.12, YEL, { r1: 0.09 });
      k.rod(f(0.42, 0.75), f(0.16, 1.12), 0.088, IRON, { r1: 0.02 });
    }
    k.on('handL');
    k.rod([-2.2, 2.7, 0.17], [-2.2, 2.3, 0.3], 0.3, DARK, { edge: 0.04 });
    k.box([-2.2, 1.95, 0.4], [0.85, 0.75, 0.95], IRON, { r: [0.3, 0, 0], ch: 0.09, cut: 0.08 });
    k.box([-2.2, 1.95, 0.4], [0.88, 0.2, 0.98], DARK, { r: [0.3, 0, 0], stripe: 1.8, c: '#ffffff' });
    // legs: girders in plates, tank tracks' worth of foot
    k.on('legR');
    k.plate(
      [
        [-0.3, 0.25],
        [-0.34, -0.35],
        [-0.1, -1.5],
        [0.42, -1.5],
        [0.42, -0.4],
        [0.3, 0.25],
      ],
      0.55,
      [1.0, 3.4, 0],
      RED,
      { r: [0, -PI / 2, 0], ch: 0.07, both },
    );
    k.sign('n3', [1.2765, 2.75, 0.02], 0.34, RED, { r: [0, PI / 2, 0], both });
    k.rod([0.6, 1.95, 0.32], [1.44, 1.95, 0.32], 0.33, STEEL, { both, edge: 0.04 });
    k.ring([1.44, 1.95, 0.32], 0.22, [1, 0, 0], 8, 0.04, { both });
    k.on('kneeR');
    k.plate(
      [
        [-0.32, 0.05],
        [-0.36, -0.7],
        [-0.2, -1.45],
        [0.12, -1.45],
        [0.36, -0.6],
        [0.3, 0.05],
      ],
      0.6,
      [1.02, 1.92, 0.26],
      TEAL,
      { r: [0.0, -PI / 2, 0.0], ch: 0.07, both },
    );
    k.plate(
      [
        [-0.3, -0.6],
        [0.3, -0.6],
        [0.42, 0.25],
        [0.25, 0.62],
        [-0.25, 0.62],
        [-0.42, 0.25],
      ],
      0.12,
      [1.02, 1.45, 0.68],
      CREAM,
      { r: [0.16, 0, 0], ch: 0.035, both },
    );
    k.bolts(
      [
        [0.78, 1.0, 0.69],
        [1.26, 1.0, 0.69],
        [0.7, 1.7, 0.8],
        [1.34, 1.7, 0.8],
      ],
      [0, -0.15, 1],
      0.045,
      { both },
    );
    k.ram('legR', [1.02, 3.05, -0.42], 'kneeR', [1.02, 0.95, -0.4], 0.11, { both });
    k.on('footR');
    k.rod([0.6, 0.42, -0.08], [1.44, 0.42, -0.08], 0.24, STEEL, { both, edge: 0.03 });
    k.box([1.02, 0.26, 0.15], [0.95, 0.3, 1.25], DARK, { both, ch: 0.07, cut: 0.06 });
    for (const x of [-0.31, 0, 0.31])
      k.box([1.02 + x, 0.2, 0.95], [0.27, 0.3, 0.5], YEL, { both, r: [0.12, x * 0.4, 0], ch: 0.05 });
    k.box([1.02, 0.18, -0.66], [0.6, 0.26, 0.4], YEL, { both, ch: 0.05 });
    k.box([1.02, 0.045, 0.2], [1.05, 0.09, 1.75], RUBBER, { both, ch: 0.02 });
    k.ram('chest', [1.15, 4.6, -0.75], 'armR', [2.0, 4.75, -0.42], 0.09, { both });
    k.ram('armR', [2.2, 5.2, 0.25], 'elbowR', [2.2, 3.35, 0.25], 0.085, { both });
    return k.finish({
      scale: 0.42,
      eyeAt: [0, 6.72, 1.05],
      coreAt: [0, 5.05, 0.9],
      pods: [
        [1.22, 6.5, 0.4],
        [-1.22, 6.5, 0.4],
      ],
    });
  }

  /* ---------------- rigs ---------------- */
  const MAKE = { grunt, zapper, shield: shieldbot, titan };
  const shapes = {};
  const spare = {};
  const shape = (type) => (shapes[type] ||= MAKE[type]());
  const limb = (by, n, mid, end) => Object.assign(by[n], { elbow: by[mid], knee: by[mid], end: by[end] });
  function build(type) {
    const D = shape(type);
    const { root, by, list } = FLESH.bones(D.names, D.spec);
    const mat = material();
    mat.uniforms.mScale.value = D.scale;
    const mesh = new THREE.SkinnedMesh(D.geo, mat);
    mesh.bind(new THREE.Skeleton(list), new THREE.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    const rest = list.map((b) => [b, b.parent, b.position.clone()]);
    const rams = D.rams.map(([a, b]) => {
      const [A, B] = [D.spec[a].p, D.spec[b].p];
      const d = V(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize();
      return { a: by[a], b: by[b], d };
    });
    const r = {
      type,
      root,
      by,
      mesh,
      mat,
      u: mat.uniforms,
      rest,
      rams,
      body: by.body,
      chest: by.chest,
      head: by.head,
      neck: null,
      jaw: null,
      tailSegs: null,
      armL: limb(by, 'armL', 'elbowL', 'handL'),
      armR: limb(by, 'armR', 'elbowR', 'handR'),
      legL: limb(by, 'legL', 'kneeL', 'footL'),
      legR: limb(by, 'legR', 'kneeR', 'footR'),
      shield: by.shield || null,
      hip: D.spec.body.p[1],
      spec: D.spec,
      D,
    };
    return r;
  }
  const _q = new THREE.Quaternion(),
    _q2 = new THREE.Quaternion(),
    _p1 = V(),
    _p2 = V();
  /** Points every ram at its other end. Call once the pose is set. */
  function rams(r) {
    if (!r.rams.length) return;
    r.root.updateMatrixWorld(true);
    for (const m of r.rams) {
      _p1.setFromMatrixPosition(m.a.matrixWorld);
      _p2.setFromMatrixPosition(m.b.matrixWorld).sub(_p1).normalize();
      for (const x of [m.a, m.b]) {
        x.parent.getWorldQuaternion(_q).invert();
        _p1.copy(_p2).applyQuaternion(_q);
        x.quaternion.copy(_q2.setFromUnitVectors(m.d, _p1));
      }
    }
  }
  function get(type) {
    const r = spare[type]?.pop() || build(type);
    for (const [b, up, p] of r.rest) {
      if (b.parent !== up) up.add(b);
      b.position.copy(p);
      b.rotation.set(0, 0, 0);
      b.scale.setScalar(1);
      b.visible = true;
    }
    const u = r.u;
    u.eye.value.setRGB(1, 0.03, 0.01);
    u.eyeK.value = 1.5;
    u.flash.value = u.char.value = 0;
    r.root.visible = true;
    r.root.scale.setScalar(1);
    r.wreck = null;
    return r;
  }
  function free(r) {
    if (r.root.parent) r.root.parent.remove(r.root);
    if (r.wreck) r.wreck.length = 0;
    (spare[r.type] ||= []).push(r);
  }

  /* ---------------- coming apart ---------------- */
  // parts that fly off, and roughly how big each is (so it lies on the ground, not in it)
  const LOOSE = [
    ['head', 0.12],
    ['armL', 0.09],
    ['armR', 0.09],
    ['elbowL', 0.1],
    ['elbowR', 0.1],
    ['legL', 0.09],
    ['legR', 0.09],
    ['kneeL', 0.08],
    ['kneeR', 0.08],
    ['chest', 0.2],
    ['body', 0.13],
    ['shield', 0.06],
  ];
  const hold = new THREE.Object3D();
  /** Breaks a robot up where it stands: every part gets a way of its own to fly. from: where the blow came from. */
  function wreck(r, dir, power = 1) {
    r.root.updateMatrixWorld(true);
    const size = r.type === 'titan' ? 4 : r.type === 'shield' ? 1.4 : 1;
    r.wreck = [];
    // (the body itself is stood upright first, so that down is down for every part)
    const parts = LOOSE.filter(([n]) => r.by[n] && r.by[n].visible);
    for (const [n] of parts) hold.attach(r.by[n]);
    r.root.rotation.set(0, 0, 0);
    r.root.position.y = 0;
    r.root.updateMatrixWorld(true);
    for (const [n, rad] of parts) {
      const b = r.by[n];
      r.root.attach(b);
      const [vx, vz] = [Math.sin(dir), Math.cos(dir)];
      const s = power * rand(0.6, 1.2) * Math.sqrt(size);
      r.wreck.push({
        b,
        r: rad * size,
        v: V(vx * 5 * s + rand(-2.6, 2.6) * s, rand(3, 7.5) * s, vz * 5 * s + rand(-2.6, 2.6) * s),
        w: V(rand(-9, 9), rand(-7, 7), rand(-9, 9)).multiplyScalar(1 / Math.sqrt(size)),
        rest: 0,
      });
    }
    r.u.eyeK.value = 0;
    r.u.coreK.value = 0;
    return r.wreck;
  }
  const _w = V();
  /** Moves loose parts on: they fall, bounce, roll out and at the end sink away. hit(p, speed) for the sound. */
  function fall(r, dt, t, hit) {
    for (const o of r.wreck) {
      const p = o.b.position;
      if (o.rest < 0.4) {
        o.v.y -= 24 * dt;
        p.addScaledVector(o.v, dt);
        _w.copy(o.w);
        const a = _w.length() * dt;
        if (a > 1e-5) o.b.quaternion.premultiply(_q.setFromAxisAngle(_w.normalize(), a));
        if (p.y < o.r) {
          p.y = o.r;
          if (o.v.y < -2.5) {
            if (hit) hit(p, -o.v.y);
            o.v.y *= -0.34;
          } else o.v.y = 0;
          const k = Math.exp(-7 * dt);
          o.v.x *= o.v.y ? 0.72 : k;
          o.v.z *= o.v.y ? 0.72 : k;
          o.w.multiplyScalar(o.v.y ? 0.6 : k);
          if (o.v.lengthSq() < 0.08) o.rest += dt;
        }
      }
      if (t > 3.2) p.y -= dt * 0.35;
    }
    r.u.char.value = Math.min(0.55, t * 0.5);
  }
  return { get, free, rams, wreck, fall, shape, material };
})();
