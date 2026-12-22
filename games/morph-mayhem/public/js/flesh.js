/* Animals and creatures with one unbroken skin, shared by the Noob Arena games. Their shapes are sculpted beforehand
   (sculpt/ in the game's folder) and come as small files; this puts them on bones, covers them with scales, cracked
   stone or fur that stays sharp up close, and gives them eyes.
   Needs real.js first. Everything hangs off the global FLESH. */
/* global THREE, REAL */
(function () {
  'use strict';
  const LOW = REAL.LOW;
  const PI = Math.PI;
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const step = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  /* ================================ what it is covered with ================================ */
  /* A pattern is one picture that tiles: bumps (red, green), height (blue), each scale's own shade (alpha). */
  const patterns = {};
  function pattern(name) {
    if (patterns[name]) return patterns[name];
    const S = LOW ? 256 : 512;
    const h = new Float32Array(S * S);
    const id = new Float32Array(S * S);
    const { at, cloud, grain, streak } = REAL.noise;
    const k512 = 512 / S;
    const cells = (n, seed, jitter, fn) => {
      const r = REAL.rng(seed);
      const pt = new Float32Array(n * n * 3);
      for (let i = 0; i < n * n; i++) {
        pt[i * 3] = 0.5 + (r() - 0.5) * jitter;
        pt[i * 3 + 1] = 0.5 + (r() - 0.5) * jitter;
        pt[i * 3 + 2] = r();
      }
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const [u, v] = [(x / S) * n, (y / S) * n];
          const [cx, cy] = [Math.floor(u), Math.floor(v)];
          let [a, b, who] = [9, 9, 0];
          let [ax, ay] = [0, 0];
          for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
              const q = (((cy + j + n) % n) * n + ((cx + i + n) % n)) * 3;
              const [dx, dy] = [cx + i + pt[q] - u, cy + j + pt[q + 1] - v];
              const d = dx * dx + dy * dy;
              if (d < a) {
                b = a;
                a = d;
                who = pt[q + 2];
                [ax, ay] = [dx, dy];
              } else if (d < b) b = d;
            }
          fn(y * S + x, Math.sqrt(b) - Math.sqrt(a), who, Math.sqrt(a), ax, ay, x * k512, y * k512);
        }
    };
    if (name === 'scales')
      cells(14, 5, 0.75, (i, e, w, d, dx, dy, x, y) => {
        // a pavement of low domes with folds between them, each a little scarred
        const dome = step(0.02, 0.5, e);
        h[i] = dome * 0.85 + (at(grain(), x, y) - 0.5) * 0.12 + 0.1 * at(cloud(), x, y);
        id[i] = w;
      });
    else if (name === 'plates')
      cells(7, 9, 0.9, (i, e, w, d, dx, dy, x, y) => {
        // cooled stone: flat-topped slabs, chipped, with open joints
        const slab = step(0.015, 0.16, e);
        const rough = at(cloud(), x * 2, y * 2) * 0.35 + at(grain(), x, y) * 0.22;
        h[i] = slab * (0.62 + w * 0.2) + rough * slab;
        id[i] = w;
      });
    else if (name === 'beads')
      cells(26, 3, 0.55, (i, e, w, d, dx, dy, x, y) => {
        // tiny round grains, now and then a bigger one
        h[i] = Math.sqrt(Math.max(0, 1 - (d / 0.62) ** 2)) * (0.8 + w * 0.2) + at(cloud(), x, y) * 0.06;
        id[i] = w;
      });
    else if (name === 'fur')
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const i = y * S + x;
          const [X, Y] = [x * k512, y * k512];
          const bend = (at(cloud(), X, Y) - 0.5) * 46;
          h[i] = at(streak(), X + bend, Y) * 0.7 + at(streak(), X * 2 + bend + 77, Y + 40) * 0.3;
          id[i] = at(streak(), X * 0 + X + bend + 31, Y * 1);
        }
    const px = new Uint8Array(S * S * 4);
    const bump = { scales: 5, plates: 9, beads: 3.4, fur: 5 }[name] * (S / 512);
    const m = S - 1;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const dx = (h[y * S + ((x - 1) & m)] - h[y * S + ((x + 1) & m)]) * bump;
        const dy = (h[((y - 1) & m) * S + x] - h[((y + 1) & m) * S + x]) * bump;
        const l = 1 / Math.hypot(dx, dy, 1);
        px[i * 4] = (dx * l * 0.5 + 0.5) * 255;
        px[i * 4 + 1] = (dy * l * 0.5 + 0.5) * 255;
        px[i * 4 + 2] = clamp(h[i]) * 255;
        px[i * 4 + 3] = clamp(id[i]) * 255;
      }
    const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = LOW ? 2 : 6;
    t.needsUpdate = true;
    return (patterns[name] = t);
  }
  /** The material of a skin. o: big, small (patterns), tile [big, small] in metres, glow (light in the cracks),
   *  flow: how the light runs ('heat' wells up, 'bolt' races from head to tail), fur (hair lies along the body).
   *  In .uniforms: glow (a colour), power, flash (0..1: all white for a blow). */
  function material(o = {}) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
    const U = {
      flBig: { value: pattern(o.big || 'scales') },
      flSmall: { value: pattern(o.small || o.big || 'scales') },
      flTile: { value: new THREE.Vector2(1 / (o.tile?.[0] ?? 1), 1 / (o.tile?.[1] ?? 0.4)) },
      flBump: { value: o.bump ?? 1 },
      flGroove: { value: o.groove ?? 0.5 },
      glow: { value: REAL.C(o.glow || '#000000').clone() },
      power: { value: o.power ?? 1 },
      flash: { value: 0 },
      flTime: REAL.U.time,
    };
    m.uniforms = U;
    m.envMapIntensity = o.env ?? 1;
    const defs = `${o.flow === 'heat' ? '#define FL_HEAT\n' : ''}${o.flow === 'bolt' ? '#define FL_BOLT\n' : ''}${LOW ? '#define FL_LOW\n' : ''}${o.fur ? '#define FL_FUR\n' : ''}`;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = (defs + sh.vertexShader)
        .replace(
          '#include <common>',
          `#include <common>
attribute vec4 aF; varying vec4 vFl; varying vec3 vFp, vFn, vFa, vFb, vFc;`,
        )
        .replace(
          '#include <skinnormal_vertex>',
          `#include <skinnormal_vertex>
  vFl = aF; vFp = position; vFn = normal;
  { mat3 flM = normalMatrix;
  #ifdef USE_SKINNING
    flM = flM * mat3( skinMatrix );
  #endif
  vFa = flM[0]; vFb = flM[1]; vFc = flM[2]; }`,
        );
      sh.fragmentShader = (defs + sh.fragmentShader)
        .replace(
          '#include <common>',
          `#include <common>
varying vec4 vFl; varying vec3 vFp, vFn, vFa, vFb, vFc;
uniform sampler2D flBig, flSmall; uniform vec2 flTile; uniform float flBump, flGroove, power, flash, flTime; uniform vec3 glow;
vec3 flG; vec2 flH; // the lie of the scales here; their height and shade
void flLook( sampler2D t, vec3 p, vec3 w, float k ) {
  #ifdef FL_FUR
    vec4 a = texture2D( t, p.yz * vec2( 1.0, 0.34 ) ), b = texture2D( t, p.xz * vec2( 1.0, 0.34 ) ), c = texture2D( t, p.xy * vec2( 1.0, 0.34 ) );
    flG += k * ( vec3( 0.0, a.x * 2.0 - 1.0, a.y * 2.0 - 1.0 ) * w.x + vec3( b.x * 2.0 - 1.0, 0.0, b.y * 2.0 - 1.0 ) * w.y + vec3( c.xy * 2.0 - 1.0, 0.0 ) * w.z );
  #else
    vec4 a = texture2D( t, p.zy ), b = texture2D( t, p.xz ), c = texture2D( t, p.xy );
    flG += k * ( vec3( 0.0, a.y * 2.0 - 1.0, a.x * 2.0 - 1.0 ) * w.x + vec3( b.x * 2.0 - 1.0, 0.0, b.y * 2.0 - 1.0 ) * w.y + vec3( c.xy * 2.0 - 1.0, 0.0 ) * w.z );
  #endif
  flH += k * ( a.zw * w.x + b.zw * w.y + c.zw * w.z );
}
float flN( vec3 p ) { return sin( p.x + sin( p.y * 1.3 + p.z ) ) * sin( p.y * 1.1 + sin( p.z * 0.9 + p.x * 1.7 ) ) * 0.5 + 0.5; }`,
        )
        .replace(
          '#include <map_fragment>',
          `flG = vec3( 0.0 ); flH = vec2( 0.0 );
{
  vec3 w = pow( abs( normalize( vFn ) ), vec3( 5.0 ) ); w /= w.x + w.y + w.z;
  float s = vFl.w;
  #ifdef FL_LOW
    if ( s < 0.5 ) flLook( flBig, vFp * flTile.x, w, 1.0 ); else flLook( flSmall, vFp * flTile.y, w, 1.0 );
  #else
    if ( s < 0.98 ) flLook( flBig, vFp * flTile.x, w, 1.0 - s );
    if ( s > 0.02 ) flLook( flSmall, vFp * flTile.y, w, s );
  #endif
}`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  float g = 1.0 - smoothstep( 0.0, 0.62, flH.x );
  diffuseColor.rgb *= 1.0 - vFl.y * g * flGroove;
  diffuseColor.rgb *= 1.0 + ( flH.y - 0.5 ) * 0.3 * vFl.y;
}`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = clamp( vFl.x + ( 0.5 - flH.x ) * 0.3 * vFl.y, 0.05, 1.0 );',
        )
        .replace(
          '#include <normal_fragment_maps>',
          'normal = normalize( mat3( vFa, vFb, vFc ) * normalize( normalize( vFn ) + flG * vFl.y * flBump ) ) * faceDirection;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
{
  float g = vFl.z;
  #ifdef FL_HEAT
    // molten between the slabs: hottest deep down, welling up and dying away in slow waves
    float deep = 1.0 - smoothstep( 0.05, 0.42, flH.x );    float wave = flN( vFp * 3.1 + vec3( 0.0, - flTime * 0.55, flTime * 0.2 ) ) * 0.6 + flN( vFp * 7.3 + vec3( flTime * 0.3, 0.0, 4.0 ) ) * 0.4;
    float hot = g * smoothstep( 0.12, 0.8, wave );
    totalEmissiveRadiance += power * hot * ( glow * ( deep * deep * 1.1 + 0.012 ) + vec3( 1.0, 0.36, 0.06 ) * pow( deep, 5.0 ) * 0.9 * hot );
  #else
    #ifdef FL_BOLT
      float run = pow( 0.5 + 0.5 * sin( vFp.z * 7.0 + vFp.y * 3.0 + flTime * 7.0 ), 6.0 );
      totalEmissiveRadiance += glow * g * power * ( 0.35 + run * 1.8 );
    #else
      totalEmissiveRadiance += glow * g * power;
    #endif
  #endif
  totalEmissiveRadiance += vec3( 1.0, 0.95, 0.88 ) * flash * 0.7;
}`,
        );
    };
    m.customProgramCacheKey = () => `flesh${defs}`;
    return REAL.patch(m);
  }

  /* ================================ the sculpted shape ================================ */
  /** Unpacks a deflate stream (for browsers that cannot do it themselves). */
  function inflate(src, size) {
    const out = new Uint8Array(size);
    let [at, bits, have, o] = [0, 0, 0, 0];
    const take = (n) => {
      while (have < n) {
        bits |= src[at++] << have;
        have += 8;
      }
      const v = bits & ((1 << n) - 1);
      bits >>>= n;
      have -= n;
      return v;
    };
    const tree = (len) => {
      const count = new Uint16Array(16);
      const first = new Uint16Array(16);
      for (const l of len) count[l]++;
      count[0] = 0;
      for (let i = 1; i < 16; i++) first[i] = first[i - 1] + count[i - 1];
      const sym = new Uint16Array(len.length);
      const next = first.slice();
      len.forEach((l, i) => l && (sym[next[l]++] = i));
      return { count, sym };
    };
    const read = (t) => {
      let [code, first, index] = [0, 0, 0];
      for (let l = 1; l < 16; l++) {
        code |= take(1);
        const c = t.count[l];
        if (code - c < first) return t.sym[index + code - first];
        index += c;
        first = (first + c) << 1;
        code <<= 1;
      }
      throw new Error('bad shape file');
    };
    const LEN = [
      3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
    ];
    LEN.push(163, 195, 227, 258);
    const DIST = [1, 2, 3, 4];
    for (let i = 4; i < 30; i++) DIST.push(DIST[i - 1] + (1 << ((i - 2) >> 1)) - 0);
    for (let i = 4; i < 30; i++) DIST[i] = 1 + ((2 + (i & 1)) << ((i >> 1) - 1));
    const lx = (i) => (i < 8 || i === 28 ? 0 : (i >> 2) - 1);
    const dx = (i) => (i < 4 ? 0 : (i >> 1) - 1);
    for (let last = 0; !last;) {
      last = take(1);
      const kind = take(2);
      if (!kind) {
        have = bits = 0;
        const n = src[at] | (src[at + 1] << 8);
        out.set(src.subarray(at + 4, at + 4 + n), o);
        at += 4 + n;
        o += n;
        continue;
      }
      let [lit, dist] = [];
      if (kind === 1) {
        lit = tree(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
        dist = tree(new Array(30).fill(5));
      } else {
        const [a, b, c] = [take(5) + 257, take(5) + 1, take(4) + 4];
        const l = new Array(19).fill(0);
        for (let i = 0; i < c; i++)
          l[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = take(3);
        const t = tree(l);
        const all = [];
        while (all.length < a + b) {
          const s = read(t);
          if (s < 16) all.push(s);
          else {
            const v = s === 16 ? all[all.length - 1] : 0;
            for (let n = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7); n; n--) all.push(v);
          }
        }
        lit = tree(all.slice(0, a));
        dist = tree(all.slice(a));
      }
      for (let s = read(lit); s !== 256; s = read(lit)) {
        if (s < 256) out[o++] = s;
        else {
          const n = LEN[s - 257] + take(lx(s - 257));
          const d = read(dist);
          const back = DIST[d] + take(dx(d));
          for (let i = 0; i < n; i++, o++) out[o] = out[o - back];
        }
      }
    }
    return out;
  }
  /** What sculpt/ packed: a line of JSON, then numbers one kind after another, each as the step from the last. */
  function unpack(buf) {
    const n = new DataView(buf.buffer, buf.byteOffset).getUint32(0, true);
    const H = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + n)));
    let at = 4 + n;
    const get = ([count, wide, bytes, signed]) => {
      // count rows of `wide` numbers, stored column by column, low bytes first
      const T = { 1: signed ? Int8Array : Uint8Array, 2: signed ? Int16Array : Uint16Array, 4: Uint32Array }[
        bytes
      ];
      const out = new T(count * wide);
      for (let c = 0; c < wide; c++) {
        let v = 0;
        for (let i = 0; i < count; i++) {
          let d = 0;
          for (let b = 0; b < bytes; b++) d |= buf[at + b * count + i] << (8 * b);
          out[i * wide + c] = v = (v + d) | 0;
        }
        at += count * bytes;
      }
      return out;
    };
    const mesh = (m) => {
      const g = new THREE.BufferGeometry();
      for (const [name, spec, norm] of m.attributes) {
        let a = get(spec);
        if (name === 'position') a = Float32Array.from(a, (v) => v * m.scale);
        g.setAttribute(name, new THREE.BufferAttribute(a, spec[1], !!norm));
      }
      g.setIndex(new THREE.BufferAttribute(get(m.index), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...m.ball), m.ball[3]);
      return g;
    };
    return { ...H, geo: mesh(H.skin), extra: H.extra.map(mesh) };
  }
  async function load(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const b = new Uint8Array(await r.arrayBuffer());
    const size = new DataView(b.buffer).getUint32(0, true);
    const body = b.subarray(4);
    if (window.DecompressionStream)
      try {
        const s = new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return unpack(new Uint8Array(await new Response(s).arrayBuffer()));
      } catch {
        // (an older browser that knows the name but not this kind)
      }
    return unpack(inflate(body, size));
  }

  /** Bones for a list of {up, p}: a group that holds them, and the bones by name. */
  function bones(names, spec) {
    const root = new THREE.Group();
    const by = {};
    for (const n of names) by[n] = new THREE.Bone();
    for (const n of names) {
      const { up, p } = spec[n];
      const q = up ? spec[up].p : [0, 0, 0];
      by[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      (up ? by[up] : root).add(by[n]);
    }
    root.updateMatrixWorld(true);
    return { root, by, list: names.map((n) => by[n]) };
  }
  /** A creature that can move: {root, by (bones), mesh, mat}. */
  function body(S, mat = material(S.look)) {
    const B = bones(S.names, S.spec);
    const mesh = new THREE.SkinnedMesh(S.geo, mat);
    mesh.bind(new THREE.Skeleton(B.list), new THREE.Matrix4());
    mesh.castShadow = mesh.receiveShadow = true;
    B.root.add(mesh);
    return { ...B, mesh, mat };
  }

  /** Eyes as a mesh for the head bone. at [x, y, z] of the right one, r, look {iris, slit (0 round..1), white, glow}. */
  function eyes(at, r, look, turn = 0.5) {
    const S = 256;
    const tex = REAL.canvas(S, S, (g) => {
      const n = REAL.rng(7);
      g.fillStyle = look.white || '#d9cdb4';
      g.fillRect(0, 0, S, S);
      const [c, R] = [S / 2, S * (look.size ?? 0.3)];
      const base = new THREE.Color(look.iris);
      const css = (k, a = 1) =>
        `rgba(${[base.r, base.g, base.b].map((v) => Math.round(clamp(v * k) * 255))},${a})`;
      const lg = g.createRadialGradient(c, c, R * 0.1, c, c, R);
      lg.addColorStop(0, css(0.55));
      lg.addColorStop(0.45, css(1.25));
      lg.addColorStop(0.85, css(0.8));
      lg.addColorStop(1, css(0.18));
      g.fillStyle = lg;
      g.beginPath();
      g.arc(c, c, R, 0, 7);
      g.fill();
      for (let i = 0; i < 150; i++) {
        const a = n() * 6.283;
        const [q, e] = [R * (0.22 + n() * 0.3), R * (0.7 + n() * 0.28)];
        g.strokeStyle = n() < 0.55 ? css(1.7, 0.4) : css(0.3, 0.45);
        g.lineWidth = 0.8 + n() * 1.6;
        g.beginPath();
        g.moveTo(c + Math.cos(a) * q, c + Math.sin(a) * q);
        g.lineTo(c + Math.cos(a + 0.1 * (n() - 0.5)) * e, c + Math.sin(a + 0.1 * (n() - 0.5)) * e);
        g.stroke();
      }
      g.fillStyle = '#050404';
      g.beginPath();
      const slit = look.slit ?? 1;
      g.ellipse(c, c, R * mix(0.42, 0.13, slit), R * mix(0.42, 0.84, slit), 0, 0, 7);
      g.fill();
    });
    const b = new REAL.Batch();
    const m = new THREE.MeshPhysicalMaterial({
      map: tex,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.3,
      vertexColors: true,
    });
    if (look.glow) {
      m.emissiveMap = tex;
      m.emissive.setScalar(look.glow);
    }
    // a ball whose picture is centred on +z
    const ball = new THREE.SphereGeometry(1, LOW ? 14 : 26, LOW ? 10 : 18);
    const [P, uv] = [ball.attributes.position, ball.attributes.uv];
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)];
      const a = Math.acos(clamp(z, -1, 1)) / PI;
      const l = Math.hypot(x, y) || 1;
      uv.setXY(i, 0.5 + (x / l) * a * 0.8, 0.5 + (y / l) * a * 0.8);
    }
    for (const s of [1, -1])
      b.geo(m, ball, '#ffffff', at[0] * s, at[1], at[2], turn * s, look.up ?? -0.1, 0, r);
    const g = b.build({ cast: false });
    return g.children[0];
  }

  window.FLESH = { load, unpack, inflate, body, bones, material, pattern, eyes };
})();
