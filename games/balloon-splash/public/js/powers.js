/* How the abilities look: the tidal wave with its curling lip, the whirlpool with a waterspout standing in it, the
   geyser and the storm cloud. What they do is in combat.js. */

const POWERS = (() => {
  /** Moving water with froth on it. vert: moves `p` (and sets the normal `n`); foam: sets `f` 0..1 from vG and vP. */
  const surface = (vert, foam, tint, murk) =>
    new THREE.ShaderMaterial({
      uniforms: {
        ...WATER_U,
        uT: { value: 0 },
        uW: { value: 1 },
        uH: { value: 1 },
        uFade: { value: 1 },
        uTint: { value: REAL.C(tint) },
      },
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      vertexShader: `uniform float uT, uW, uH; varying vec3 vW, vN, vP; varying vec2 vG;
void main() {
  vec3 p = position, n = normal;
  vG = uv;
  ${vert}
  vP = p;
  vec4 w = modelMatrix * vec4( p, 1.0 );
  vW = w.xyz;
  vN = mat3( modelMatrix ) * n;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
      fragmentShader: `uniform float uT, uFade; uniform vec3 uTint; varying vec3 vW, vN, vP; varying vec2 vG;
${NOISY}${WATERY}
void main() {
  vec3 V = normalize( cameraPosition - vW );
  float f = 0.0, edge = 1.0;
  vec2 r = vec2( 0.0 );
  ${foam}
  vec3 N = normalize( normalize( vN ) + vec3( r.x, 0.0, r.y ) );
  if ( dot( N, V ) < 0.0 ) N = -N;
  float a;
  vec3 c = waterAt( N, V, uTint, ${murk.toFixed(2)}, a );
  // green light through the thin top of it
  vec3 white = vec3( 0.86, 0.9, 0.92 ) * ( uSunC * ( max( dot( N, uSun ), 0.0 ) * 0.3 + 0.1 ) + vec3( 0.3, 0.36, 0.42 ) );
  c = mix( c, white, f );
  a = max( clamp( a + 0.42, 0.0, 0.97 ), f ) * edge * uFade;
  if ( a < 0.03 ) discard;
  gl_FragColor = vec4( c, a );${OUT_GLSL}
}`,
    });

  /* ---------------- the wave: seen from the side it runs up its back, over the lip and down its hollow front ---------------- */
  const waveGeo = (() => {
    const line = new THREE.CatmullRomCurve3(
      [
        [-2.7, -0.12],
        [-1.7, 0.14],
        [-1.0, 0.45],
        [-0.45, 0.8],
        [0, 0.97],
        [0.32, 1.0],
        [0.58, 0.91],
        [0.71, 0.77],
        [0.63, 0.66],
        [0.42, 0.6],
        [0.24, 0.48],
        [0.19, 0.3],
        [0.29, 0.1],
        [0.55, -0.12],
      ].map(([z, y]) => new V3(0, y, z)),
    );
    const [NX, NS] = LOWGFX ? [22, 20] : [56, 40];
    const [pos, nor, uv, idx] = [[], [], [], []];
    const [p, t] = [new V3(), new V3()];
    for (let s = 0; s <= NS; s++) {
      line.getPoint(s / NS, p);
      line.getTangent(s / NS, t);
      for (let i = 0; i <= NX; i++) {
        pos.push((i / NX) * 2 - 1, p.y, p.z);
        nor.push(0, t.z, -t.y);
        uv.push(i / NX, s / NS);
      }
    }
    for (let s = 0; s < NS; s++)
      for (let i = 0; i < NX; i++) {
        const k = s * (NX + 1) + i;
        idx.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  /* Used again and again: a shape and its program are made once, kept in the scene, and hidden between turns. */
  const idle = { wave: [], whirl: [] };
  const take = (kind, make) => {
    const m = idle[kind].pop() || make();
    m.visible = true;
    return m;
  };
  function rest(m) {
    m.visible = false;
    idle[m.userData.kind].push(m);
  }
  const wave = () => take('wave', makeWave);
  function makeWave() {
    const m = surface(
      `float x = p.x, e = x * x;
  float h = uH * ( 1.0 - e * e * 0.85 ) * ( 0.9 + 0.13 * sin( x * 9.0 + uT * 7.0 ) + 0.07 * sin( x * 21.0 - uT * 9.0 ) );
  p = vec3( x * uW, p.y * h, p.z * h * 1.05 - e * uW * 0.42 );
  p.z += sin( x * 13.0 + uT * 8.0 ) * 0.09 * h * position.y;
  n = normalize( vec3( x * 0.7 * n.z, n.y, n.z ) );`,
      `float s = vG.y;
  float st = vn( vec2( vP.x * 3.2, s * 9.0 - uT * 7.0 + 400.0 ), 9999.0 ) * 0.6 + vn( vec2( vP.x * 9.0 + 90.0, s * 21.0 - uT * 11.0 + 700.0 ), 9999.0 ) * 0.4;
  float lip = smoothstep( 0.4, 0.52, s ) * smoothstep( 0.72, 0.6, s ), foot = smoothstep( 0.86, 0.97, s );
  f = smoothstep( 0.7 - lip * 0.8 - foot * 0.75, 0.98 - lip * 0.62 - foot * 0.5, st );
  f = max( f, smoothstep( 0.5, 0.72, st ) * 0.75 * smoothstep( 0.46, 0.2, s ) );
  r = ( vec2( vn( vP.xy * vec2( 4.0, 7.0 ) + uT * 3.0 + 50.0, 9999.0 ), vn( vP.yx * vec2( 6.0, 3.0 ) - uT * 2.0 + 80.0, 9999.0 ) ) - 0.5 ) * 0.7;
  edge = smoothstep( 0.0, 0.07, vG.x ) * smoothstep( 1.0, 0.93, vG.x ) * smoothstep( 0.0, 0.1, s );`,
      '#4f7f86',
      0.42,
    );
    const mesh = new THREE.Mesh(waveGeo, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.userData.kind = 'wave';
    scene.add(mesh);
    return mesh;
  }

  /* ---------------- the whirlpool ---------------- */
  const ring = [
    [6.2, 0.05],
    [5.1, 0.1],
    [3.8, 0.17],
    [2.5, 0.3],
    [1.5, 0.52],
    [0.86, 0.9],
    [0.6, 1.4],
    [0.6, 2.0],
    [0.82, 2.6],
    [1.25, 3.15],
    [1.95, 3.6],
  ];
  function whirl(at) {
    const mesh = take('whirl', makeWhirl);
    mesh.position.copy(at);
    // the pool lies on the ground as it is there
    const P = mesh.geometry.attributes.position;
    const Y = mesh.userData.y;
    for (let i = 0; i < P.count; i++) {
      const [x, z] = [P.getX(i), P.getZ(i)];
      const r = Math.hypot(x, z);
      const h = clamp(groundAt(at.x + x, at.z + z, at.y + 0.6) - at.y, -1, 0.8);
      P.setY(i, Y[i] + h * sstep(1, 2.6, r));
    }
    P.needsUpdate = true;
    return mesh;
  }
  function makeWhirl() {
    const g = new THREE.LatheGeometry(
      new THREE.SplineCurve(ring.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(LOWGFX ? 16 : 34),
      LOWGFX ? 28 : 64,
    );
    const m = surface(
      `float k = smoothstep( 0.7, 3.4, p.y );
  p.x += sin( uT * 3.1 + p.y * 1.3 ) * 0.22 * k;
  p.z += cos( uT * 2.6 + p.y * 1.1 ) * 0.22 * k;
  p.xz *= 1.0 + 0.05 * sin( uT * 9.0 + p.y * 4.0 + atan( p.z, p.x ) * 2.0 );
  p.xz *= uW; p.y *= mix( uW, 1.0, 0.2 );`,
      `float R = length( vP.xz ), an = atan( vP.z, vP.x ) / 6.2832;
  float up = vG.y;
  // threads of froth wound into the middle and up the spout
  float tw = an * 12.0 + ( 1.0 - up ) * 0.0 + up * 34.0 + uT * 9.0;
  float st = vn( vec2( mod( tw, 12.0 ), up * 24.0 - uT * 2.4 + 300.0 ), 12.0 ) * 0.55 + vn( vec2( mod( tw * 3.0, 36.0 ), up * 60.0 - uT * 5.0 + 500.0 ), 36.0 ) * 0.45;
  f = smoothstep( 0.56, 0.86, st + 0.12 * smoothstep( 0.35, 0.5, up ) );
  r = ( vec2( st, vn( vec2( mod( tw * 2.0, 24.0 ), up * 30.0 + 200.0 ), 24.0 ) ) - 0.5 ) * 0.9;
  float tear = vn( vec2( mod( tw, 12.0 ), up * 11.0 - uT * 1.5 + 100.0 ), 12.0 );
  edge = smoothstep( 6.2, 4.6, R + tear * 1.3 ) * smoothstep( 1.0, 0.86, up + tear * 0.12 );
  edge *= mix( 1.0, smoothstep( 0.16, 0.4, tear + 0.1 ), smoothstep( 0.4, 0.6, up ) );`,
      '#5e9296',
      0.3,
    );
    m.depthWrite = false;
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.userData.kind = 'whirl';
    mesh.userData.y = Array.from({ length: g.attributes.position.count }, (_, i) =>
      g.attributes.position.getY(i),
    );
    scene.add(mesh);
    return mesh;
  }

  /** A storm cloud that gathers above p, stays, and thins out. */
  function cloud(p, life) {
    const n = LOWGFX ? 16 : 40;
    for (let i = 0; i < n; i++) {
      // a flat dark floor, and heads of cloud piled on it, higher in the middle and brighter towards the light
      const a = i * 2.39996;
      const r = Math.sqrt((i + 0.5) / n) * 4.3;
      const h = i % 3 === 0 ? 0 : Math.random();
      const v = lerp(0.5, 0.86, h);
      const c = new THREE.Color(v * 0.95, v * 0.98, v * 1.04);
      puff(p.x + Math.cos(a) * r, p.y + 10.2 + h * 2.3 * (1 - r / 6), p.z + Math.sin(a) * r, {
        vx: Math.cos(a) * -0.1,
        vz: Math.sin(a) * -0.1,
        size: (LOWGFX ? 2.6 : 2.1) + Math.random() * 1.1,
        grow: 0.1,
        life: life * (0.88 + Math.random() * 0.12),
        a: 0.5,
        color: c.getHex(),
        drag: 0,
        spin: 0.2,
        slow: true,
      });
    }
  }
  function geyser(p) {
    sheet(p, UP, 2.3, 2.6, BT.water.w, 0.6);
    sheet(p, UP, 1.0, 5.2, BT.water.w, 0.75);
    if (!LOWFX) sheet(p, UP, 0.6, 7, BT.water.w, 0.9);
    for (let i = 0; i < (LOWFX ? 60 : 130); i++)
      drop(
        p.x + rand(-0.45, 0.45),
        p.y + 0.1,
        p.z + rand(-0.45, 0.45),
        rand(-2.5, 2.5),
        rand(6, 19),
        rand(-2.5, 2.5),
        rand(0.03, 0.12),
        BT.water.w,
        rand(1, 2),
      );
    for (let i = 0; i < (LOWFX ? 6 : 14); i++)
      puff(p.x, p.y + 0.4, p.z, {
        vx: rand(-1.4, 1.4),
        vy: rand(2, 13),
        vz: rand(-1.4, 1.4),
        size: rand(0.4, 0.8),
        grow: 1.3,
        life: rand(0.7, 1.3),
        a: 0.42,
      });
  }
  // one of each, ready before the first is needed
  rest(makeWave());
  rest(makeWhirl());
  return { wave, whirl, rest, cloud, geyser };
})();
