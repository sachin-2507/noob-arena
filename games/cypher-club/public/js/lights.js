/* global THREE, REAL */
// Everything that lights the club and moves: the heads on the truss with their beams, the LED wall, the mirror ball,
// lasers, smoke jets, confetti, and the light all that throws on the floor and on people.
// What it does is worked out from the song's clock alone, so everyone in the room sees the same show.
import {
  PI,
  V,
  C,
  Batch,
  LOW,
  canvas,
  mats as M,
  glow,
  round,
  turned,
  ring,
  FACE,
  clamp,
  lerp,
} from './kit.js';
import { STAGE, TRUSS, ROOM } from './club.js';

const TAU = PI * 2;
const o = new THREE.Object3D();
const c1 = new THREE.Color();
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/* ================================ light on the ground ================================ */
/** The lamp picture every surface reads (see real.js), with the moving lights drawn into it every frame. */
class Pools {
  constructor() {
    const t = REAL.U.lampMap.value;
    this.t = t;
    this.data = t.image.data;
    this.n = t.image.width;
    this.box = REAL.U.lampBox.value;
    this.base = new Float32Array(this.n * this.n * 3);
    for (let i = 0; i < this.n * this.n; i++)
      for (let k = 0; k < 3; k++) this.base[i * 3 + k] = (this.data[i * 4 + k] / 255) ** 2 * this.box.w;
    this.f = new Float32Array(this.base);
    this.dirty = [];
  }
  begin(ambient = 1) {
    // put back only what the last frame touched
    const { n, f, base } = this;
    for (const [i0, j0, i1, j1] of this.dirty)
      for (let j = j0; j < j1; j++)
        for (let k = (j * n + i0) * 3, e = (j * n + i1) * 3; k < e; k++) f[k] = base[k];
    this.old = this.dirty;
    this.dirty = [];
    this.ambient = ambient;
  }
  /** A round pool; soft 0 is a hard edge, 1 fades from the middle. */
  add(x, z, r, col, power, soft = 0.5) {
    if (power < 0.01) return;
    const { n, f, box } = this;
    const s = box.z * n;
    const cx = (x - box.x) * s + n / 2;
    const cy = (z - box.y) * s + n / 2;
    const R = r * s;
    const [i0, i1] = [Math.max(0, Math.floor(cx - R)), Math.min(n, Math.ceil(cx + R))];
    const [j0, j1] = [Math.max(0, Math.floor(cy - R)), Math.min(n, Math.ceil(cy + R))];
    if (i1 <= i0 || j1 <= j0) return;
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / R;
        if (d >= 1) continue;
        const k = power * smooth(1, 1 - soft, d);
        const q = (j * n + i) * 3;
        f[q] += col.r * k;
        f[q + 1] += col.g * k;
        f[q + 2] += col.b * k;
      }
    this.dirty.push([i0, j0, i1, j1]);
  }
  end() {
    const { n, f, data } = this;
    const k = 1 / this.box.w;
    for (const list of [this.old, this.dirty])
      for (const [i0, j0, i1, j1] of list)
        for (let j = j0; j < j1; j++)
          for (let i = i0; i < i1; i++) {
            const [q, p] = [(j * n + i) * 3, (j * n + i) * 4];
            data[p] = Math.sqrt(Math.min(1, f[q] * k)) * 255;
            data[p + 1] = Math.sqrt(Math.min(1, f[q + 1] * k)) * 255;
            data[p + 2] = Math.sqrt(Math.min(1, f[q + 2] * k)) * 255;
          }
    this.t.needsUpdate = true;
  }
}

/* ================================ beams ================================ */
const NOISE = `
float hsh( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float noise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( hsh( i ), hsh( i + vec3( 1, 0, 0 ) ), f.x ), mix( hsh( i + vec3( 0, 1, 0 ) ), hsh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( hsh( i + vec3( 0, 0, 1 ) ), hsh( i + vec3( 1, 0, 1 ) ), f.x ), mix( hsh( i + vec3( 0, 1, 1 ) ), hsh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;
function beams(count) {
  // a cone from the lens (y 0) down to y -1, its width at the far end one
  const g = new THREE.CylinderGeometry(0.075, 1, 1, LOW ? 20 : 36, 6, true).translate(0, -0.5, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, haze: { value: 1 } },
    vertexShader: `
varying vec3 vW, vN, vC; varying float vD;
void main() {
  mat4 im = modelMatrix * instanceMatrix;
  vec4 w = im * vec4( position, 1.0 );
  // the cone's sides, squeezed by the scale it was given
  vec3 s = vec3( length( im[0].xyz ), length( im[1].xyz ), length( im[2].xyz ) );
  vN = normalize( mat3( im ) * ( vec3( normal.x, 0.0, normal.z ) / ( s * s ) ) );
  vW = w.xyz; vD = -position.y; vC = instanceColor;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `
varying vec3 vW, vN, vC; varying float vD; uniform float time, haze;${NOISE}
void main() {
  vec3 v = normalize( cameraPosition - vW );
  float edge = pow( abs( dot( normalize( vN ), v ) ), 1.7 );
  float n = 0.45 + 0.95 * noise( vW * vec3( 1.9, 2.6, 1.9 ) + vec3( time * 0.16, -time * 0.05, time * 0.11 ) );
  float fall = 1.15 / ( 1.0 + 7.0 * vD * vD ) + 0.55 * exp( -vD * 26.0 );
  float a = edge * n * fall * smoothstep( 1.0, 0.86, vD ) * haze * smoothstep( 0.2, 1.4, length( cameraPosition - vW ) );
  gl_FragColor = vec4( vC * a, 1.0 );
}`,
  });
  const im = new THREE.InstancedMesh(g, m, count);
  im.setColorAt(0, new THREE.Color(0));
  im.frustumCulled = false;
  im.renderOrder = 6;
  return im;
}

/* ================================ the LED wall ================================ */
export const WALL = { w: 7.6, h: 2.9, y: 2.72, z: ROOM.z0 + 0.16 };
function ledWall() {
  const px = [304, 116]; // lights across and up: 25 mm apart
  const m = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      count: { value: 0 },
      kick: { value: 0 },
      power: { value: 0.5 },
      a: { value: new THREE.Color() },
      b: { value: new THREE.Color() },
      c: { value: new THREE.Color() },
      mode: { value: 0 },
      next: { value: 0 },
      mixer: { value: 0 },
      bars: { value: new Float32Array(16) },
      title: { value: null },
      px: { value: new THREE.Vector2(...px) },
      gain: { value: 1 },
    },
    vertexShader: `varying vec2 vUv; varying float vZ; void main() { vUv = uv; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vZ = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `
varying vec2 vUv; varying float vZ;
uniform float time, count, kick, power, mode, next, mixer, gain; uniform float bars[16];
uniform vec3 a, b, c; uniform sampler2D title; uniform vec2 px;
${NOISE}
const float R = 2.62;
mat2 rot( float t ) { float s = sin( t ), k = cos( t ); return mat2( k, s, -s, k ); }
vec3 show( float m, vec2 uv ) {
  vec2 p = ( uv - 0.5 ) * vec2( R, 1.0 ) * 2.0; // -2.62..2.62 by -1..1
  float beat = fract( count ), bar = floor( count );
  vec3 col = vec3( 0.0 );
  if ( m < 0.5 ) { // the levels, mirrored about the middle
    float x = abs( p.x ) / R * 16.0; float i = floor( x ); float v = 0.0;
    for ( int k = 0; k < 16; k++ ) if ( float( k ) == i ) v = bars[ k ];
    float cell = floor( abs( p.y ) * 14.0 ) / 14.0;
    float on = step( cell, v * 0.95 ) * step( 0.12, fract( x ) ) * step( 0.18, fract( abs( p.y ) * 14.0 ) );
    col = mix( a, b, smoothstep( 0.0, 0.85, cell ) ) * on * ( 0.55 + 0.6 * v );
    col += c * 0.25 * step( abs( cell - floor( v * 0.95 * 14.0 ) / 14.0 ), 0.01 ) * step( 0.12, fract( x ) );
  } else if ( m < 1.5 ) { // rings going out on every beat
    float d = length( p );
    float w = d * 2.6 - count * 1.0;
    float r = smoothstep( 0.52, 0.47, abs( fract( w ) - 0.5 ) * 2.0 * 0.9 );
    vec3 k = mod( floor( w ), 2.0 ) < 1.0 ? a : b;
    col = k * r * ( 0.35 + 0.85 * exp( -d * 0.7 ) ) + c * smoothstep( 0.32 + 0.1 * kick, 0.29 + 0.1 * kick, d ) * 0.9;
  } else if ( m < 2.5 ) { // a record turning, its label with the song's name round it
    float d = length( p ), t = atan( p.y, p.x );
    float an = t + time * 3.49;
    float groove = 0.5 + 0.5 * sin( d * 190.0 );
    float sheen = pow( abs( cos( t * 1.0 - 0.7 ) ), 14.0 );
    col = ( vec3( 0.05 ) + a * 0.3 * groove * sheen + b * 0.35 * pow( abs( cos( t + 0.9 ) ), 18.0 ) * groove ) * step( d, 0.93 ) * step( 0.33, d );
    col += a * step( d, 0.33 ) * ( 0.65 + 0.35 * step( 0.0, sin( an * 3.0 ) ) ) * step( 0.035, d );
    float ray = abs( fract( ( t / 6.2832 ) * 24.0 + 0.03 * sin( time ) ) - 0.5 ) * 2.0;
    col += mix( b, a, ray ) * step( 0.98, d ) * step( ray, 0.42 + 0.35 * kick ) * 0.55 * exp( -( d - 0.98 ) * 0.9 );
  } else if ( m < 3.5 ) { // slanting bands with the name of the song running through
    vec2 q = rot( 0.42 ) * p;
    float s = fract( q.x * 1.25 - count * 0.25 );
    col = mix( a * 0.75, b * 0.16, step( 0.5, s ) ) * ( 0.6 + 0.5 * kick );
    vec2 u = vec2( fract( uv.x * 0.62 + count * 0.05 ), ( uv.y - 0.27 ) / 0.46 );
    float txt = ( u.y > 0.0 && u.y < 1.0 ) ? texture2D( title, u ).r : 0.0;
    float band = step( 0.27, uv.y ) * step( uv.y, 0.73 );
    col = mix( col, vec3( 0.012 ), band );
    col += mix( c, vec3( 1.0 ), 0.35 ) * txt * 1.1;
  } else if ( m < 4.5 ) { // a skyline of windows switching on and off, a low sun behind
    float d = length( p - vec2( 0.0, -0.1 ) );
    float sun = smoothstep( 0.72, 0.7, d ) * step( 0.12 + 0.3 * clamp( -p.y + 0.2, 0.0, 1.0 ), fract( p.y * 9.0 + 0.3 ) );
    col = mix( b, a, clamp( p.y + 0.6, 0.0, 1.0 ) ) * sun * 0.95 + a * 0.12 * exp( -d );
    float bx = floor( p.x * 3.4 ); float h = -0.75 + 1.05 * hsh( vec3( bx, 3.0, 1.0 ) );
    if ( p.y < h ) {
      vec2 w = vec2( fract( p.x * 3.4 ) * 4.0, p.y * 13.0 ); vec2 id = floor( w ); vec2 f = fract( w );
      float on = step( 0.62, hsh( vec3( id + bx * 7.0, floor( count * 0.5 ) * 0.37 ) ) );
      col = c * on * step( 0.25, f.x ) * step( 0.3, f.y ) * 0.8 + vec3( 0.008 );
    }
  } else if ( m < 5.5 ) { // squares lighting in a pattern: hard, on the count
    vec2 g = floor( ( p + vec2( R, 1.0 ) ) * vec2( 2.29, 2.0 ) ); vec2 f = fract( ( p + vec2( R, 1.0 ) ) * vec2( 2.29, 2.0 ) );
    float on = step( 0.55, hsh( vec3( g, bar ) ) );
    float in1 = step( 0.05, min( min( f.x, 1.0 - f.x ), min( f.y, 1.0 - f.y ) ) );
    vec3 k = hsh( vec3( g, bar + 9.0 ) ) > 0.5 ? a : ( hsh( vec3( g, bar + 4.0 ) ) > 0.4 ? b : c );
    col = k * on * in1 * exp( -beat * 2.2 ) * 1.25 + a * 0.03 * in1;
  } else { // slow smoke in two colours, for quiet parts
    float n = noise( vec3( p * 1.3 + vec2( time * 0.12, 0.0 ), time * 0.16 ) ) * 0.65 + noise( vec3( p * 3.1, time * 0.23 + 4.0 ) ) * 0.35;
    float n2 = noise( vec3( p * 1.1 - vec2( time * 0.09, 3.0 ), time * 0.13 + 9.0 ) );
    col = a * smoothstep( 0.42, 0.85, n ) * 0.8 + b * smoothstep( 0.5, 0.92, n2 ) * 0.65;
  }
  return col;
}
void main() {
  vec2 id = floor( vUv * px ), f = fract( vUv * px ) - 0.5;
  vec2 uv = ( id + 0.5 ) / px;
  vec3 col = show( mode, uv );
  if ( mixer > 0.0 ) {
    // the next picture comes in through a wipe of falling lights
    float w = step( uv.y + 0.25 * hsh( vec3( id.x, 1.0, 2.0 ) ), mixer * 1.3 );
    col = mix( col, show( next, uv ), w );
  }
  // each light is a dot on black: seen only from near by
  float near1 = smoothstep( 7.5, 2.5, vZ );
  float dot1 = smoothstep( 0.46, 0.3, length( f ) ) * 1.7;
  col *= mix( 1.0, dot1, near1 );
  // the joints between the panels
  vec2 g = abs( fract( vUv * vec2( 15.2, 5.8 ) + 0.5 ) - 0.5 );
  col *= 0.75 + 0.25 * smoothstep( 0.004, 0.012, min( g.x, g.y ) );
  gl_FragColor = vec4( ( col * gain + vec3( 0.0035 ) ), 1.0 );
}`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, WALL.h), m);
  mesh.position.set(0, WALL.y, WALL.z);
  return mesh;
}
/** The song's name, white on black, for the wall to run. */
const titles = new Map();
function titleOf(song) {
  if (!titles.has(song.name))
    titles.set(
      song.name,
      canvas(
        1024,
        128,
        (g) => {
          g.fillStyle = '#000';
          g.fillRect(0, 0, 1024, 128);
          g.fillStyle = '#fff';
          g.textBaseline = 'middle';
          g.textAlign = 'center';
          let s = 112;
          const t = song.name.toUpperCase();
          do g.font = `${s}px ${FACE.block}`;
          while (g.measureText(t).width > 860 && --s > 20);
          g.fillText(t, 480, 68);
          g.beginPath();
          g.arc(985, 64, 20, 0, 7);
          g.fill();
        },
        { repeat: true },
      ),
    );
  return titles.get(song.name);
}

/* ================================ the show ================================ */
const HEADS = [
  [-3.0, TRUSS.z0],
  [-1.0, TRUSS.z0],
  [1.0, TRUSS.z0],
  [3.0, TRUSS.z0],
  [-TRUSS.x, -1.6],
  [TRUSS.x, -1.6],
  [-TRUSS.x, 1.7],
  [TRUSS.x, 1.7],
];
const BALL = V(0, 3.72, 0);

export class Lights {
  constructor(club) {
    this.club = club;
    this.group = new THREE.Group();
    this.pools = new Pools();
    this.soft = false; // "easy on the eyes": no flashes, slower and dimmer
    this.haze = 1;
    this.you = null; // {x, z} of the player, who always has a little light
    this.star = null; // {x, z} of whoever has the circle
    this.starK = 0;
    this.confettiT = -9;
    this.jetT = -9;

    // ambient, the key light with its shadow, and two coloured lights from behind
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    const spot = (x, y, z, tx, tz, angle, soft) => {
      const l = new THREE.SpotLight(0xffffff, 1, 0, angle, soft, 0);
      l.position.set(x, y, z);
      l.target.position.set(tx, 0.4, tz);
      this.group.add(l, l.target);
      return l;
    };
    this.key = spot(1.6, 4.75, 6.6, 0, -0.6, 0.8, 0.7);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(LOW ? 1024 : 2048);
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 16;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.02;
    this.key.shadow.radius = 3;
    this.rims = [spot(-3.9, 4.5, -5.6, 0.6, 0.6, 0.75, 0.8)];
    if (!LOW) this.rims.push(spot(3.9, 4.5, -5.6, -0.6, 0.6, 0.75, 0.8));
    this.group.add(this.hemi);

    this.wall = ledWall();
    this.group.add(this.wall);
    this.frame();
    this.heads();
    this.ball();
    this.lasers();
    this.jets();
    this.confetti();
    this.outside(false);
    this.modeNow = -1;
    this.bars = new Float32Array(16);
  }
  frame() {
    // the wall's housing: a steel lip and what holds it
    const b = new Batch();
    const { w, h, y, z } = WALL;
    for (const s of [-1, 1]) {
      b.box(M.blackMetal, s * (w / 2 + 0.03), y, z - 0.03, 0.06, h + 0.12, 0.12, '#161617');
      b.box(M.blackMetal, 0, y + s * (h / 2 + 0.03), z - 0.03, w + 0.12, 0.06, 0.12, '#161617');
      b.bar(M.steel, [s * 2.4, y + h / 2, z], [s * 2.4, ROOM.h, z], 0.02, '#4d4f53');
    }
    this.group.add(b.build({ cast: false }));
  }
  heads() {
    const n = HEADS.length;
    // base stays, yoke pans, head tilts
    const build = (fn) => {
      const b = new Batch();
      fn(b);
      return b.build({ cast: false }).children.map((c) => {
        const im = new THREE.InstancedMesh(c.geometry, c.material, n);
        im.frustumCulled = false;
        this.group.add(im);
        return im;
      });
    };
    this.base = build((b) => {
      b.geo(M.blackMetal, round(0.3, 0.09, 0.26, 0.02), '#19191a', 0, -0.045, 0);
      b.box(M.steel, 0, 0.03, 0, 0.05, 0.07, 0.09, '#6d7074');
      b.geo(M.steel, ring(0.036, 0.01, 14), '#8b8e92', 0, 0.1, 0, PI / 2);
      b.box(glow('#35ff8a', 2), 0.1, -0.045, 0.1305, 0.05, 0.02, 0.001, null);
    });
    this.yoke = build((b) => {
      b.cyl(M.blackMetal, 0, -0.105, 0, 0.09, 0.09, 0.035, '#222224', 20);
      b.geo(M.blackMetal, round(0.34, 0.04, 0.1, 0.014), '#1b1b1c', 0, -0.135, 0);
      for (const s of [-1, 1])
        b.geo(M.blackMetal, round(0.045, 0.26, 0.11, 0.018), '#1b1b1c', s * 0.16, -0.25, 0);
    });
    this.lens = glow('#ffffff', 1);
    this.headParts = build((b) => {
      // drawn pointing down, about the tilt axis
      b.geo(M.blackMetal, turned([[0, 0.17], [0.07, 0.165], [0.1, 0.13], [0.115, 0.02], [0.112, -0.1], [0.1, -0.15], [0.092, -0.15], [0.09, -0.125]], 24), '#1d1d1f'); // prettier-ignore
      for (let i = 0; i < 5; i++)
        b.geo(M.blackMetal, ring(0.112 - i * 0.002, 0.004, 24), '#0c0c0d', 0, 0.02 + i * 0.022, 0, 0, PI / 2);
      b.cyl(M.chrome, 0, -0.1, 0, 0.09, 0.06, 0.05, '#8b8e92', 24);
      b.cyl(this.lens, 0, -0.128, 0, 0.084, 0.084, 0.004, null, 24);
    });
    this.beam = beams(n + 1); // the last is the follow spot
    this.group.add(this.beam);
    this.at = HEADS.map(([x, z]) => ({
      x,
      y: TRUSS.y - 0.17,
      z,
      tx: x * 0.6,
      tz: 0,
      k: 0,
      col: new THREE.Color(),
    }));
    this.at.forEach((h, i) => {
      o.position.set(h.x, h.y, h.z);
      o.rotation.set(0, Math.abs(h.x) > 4 ? PI / 2 : 0, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      for (const im of this.base) im.setMatrixAt(i, o.matrix);
    });
    // each lens in its own colour
    this.lensMesh = this.headParts.find((m) => m.material === this.lens);
    this.lensMesh.setColorAt(0, c1.set(1));
    // the follow spot's lamp, over the door
    const b = new Batch();
    b.at(-1.6, 4.45, 6.2, 0.25, -0.65);
    b.geo(
      M.blackMetal,
      turned(
        [
          [0, 0.36],
          [0.1, 0.36],
          [0.12, 0.3],
          [0.12, 0],
          [0.1, -0.02],
          [0.1, -0.24],
          [0.115, -0.26],
          [0.105, -0.26],
        ],
        24,
      ),
      '#1b1b1c',
    );
    b.pop();
    b.bar(M.steel, [-1.6, 4.5, 6.2], [-1.6, ROOM.h, 6.2], 0.02, '#6d7074');
    this.group.add(b.build({ cast: false }));
    this.starAt = V(0, 0, 0);
  }
  ball() {
    // a mirror ball of flat tiles
    const rows = LOW ? 14 : 22;
    const R = 0.34;
    const pos = [];
    const nor = [];
    for (let i = 0; i < rows; i++) {
      const [a0, a1] = [(i / rows) * PI, ((i + 1) / rows) * PI];
      const am = (a0 + a1) / 2;
      const n = Math.max(3, Math.round(Math.sin(am) * rows * 2));
      for (let j = 0; j < n; j++) {
        const g = 0.05;
        const [b0, b1] = [((j + g) / n) * TAU, ((j + 1 - g) / n) * TAU];
        const P = (a, b) => [Math.sin(a) * Math.cos(b) * R, Math.cos(a) * R, Math.sin(a) * Math.sin(b) * R];
        const e = ((a1 - a0) * g) / 2;
        const q = [P(a0 + e, b0), P(a0 + e, b1), P(a1 - e, b1), P(a1 - e, b0)];
        const bm = (b0 + b1) / 2 + (hash(i * 31 + j) - 0.5) * 0.06;
        const am2 = am + (hash(i * 17 + j * 3) - 0.5) * 0.06;
        const N = [Math.sin(am2) * Math.cos(bm), Math.cos(am2), Math.sin(am2) * Math.sin(bm)];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          pos.push(...q[k]);
          nor.push(...N);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 1,
      roughness: 0.05,
      envMapIntensity: 2.6,
    });
    this.mirror = new THREE.Mesh(g, m);
    this.mirror.position.copy(BALL);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.985, 24, 16),
      new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.6 }),
    );
    this.mirror.add(core);
    this.group.add(this.mirror);
    const b = new Batch();
    b.bar(M.steel, [0, BALL.y + R, 0], [0, ROOM.h, 0], 0.008, '#8b8e92');
    b.cyl(M.steel, 0, BALL.y + R + 0.02, 0, 0.05, 0.05, 0.05, '#6d7074', 16);
    b.cyl(M.blackMetal, 0, ROOM.h - 0.07, 0, 0.09, 0.09, 0.14, '#19191a', 18);
    this.group.add(b.build({ cast: false }));
    // its dots
    const n = LOW ? 90 : 190;
    this.rays = Array.from({ length: n }, (_, i) => {
      const y = lerp(-0.98, 0.75, (i + 0.5) / n);
      const a = i * 2.39996 + hash(i) * 0.5;
      const r = Math.sqrt(1 - y * y);
      return [Math.cos(a) * r, y, Math.sin(a) * r, 0.7 + hash(i * 3) * 0.6];
    });
    const dm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: { col: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }`,
      fragmentShader: `varying vec2 vUv; uniform vec3 col; void main() { vec2 p = abs( vUv - 0.5 ) * 2.0; float d = pow( pow( p.x, 3.0 ) + pow( p.y, 3.0 ), 0.333 ); gl_FragColor = vec4( col * smoothstep( 1.0, 0.45, d ), 1.0 ); }`,
    });
    this.dots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), dm, n);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 2;
    this.dots.visible = false;
    this.group.add(this.dots);
  }
  spin(t) {
    // where each tile's glint lands on the box of the room
    const a = t * 0.32;
    this.mirror.rotation.y = -a;
    if (!this.dots.visible) return;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    this.rays.forEach(([x0, y, z0, k], i) => {
      const [x, z] = [x0 * c - z0 * s, x0 * s + z0 * c];
      const tx = (x > 0 ? ROOM.x1 - 0.06 : ROOM.x0 + 0.06) / x;
      const tz = (z > 0 ? ROOM.z1 - 0.06 - BALL.z : ROOM.z0 + 0.06 - BALL.z) / z;
      const ty = (y > 0 ? ROOM.h - 0.34 - BALL.y : 0.012 - BALL.y) / y;
      const d = Math.min(tx, tz, ty);
      o.position.set(x * d, BALL.y + y * d, z * d);
      if (d === ty) o.rotation.set(y > 0 ? PI / 2 : -PI / 2, 0, a);
      else if (d === tx) o.rotation.set(0, x > 0 ? -PI / 2 : PI / 2, 0);
      else o.rotation.set(0, z > 0 ? PI : 0, 0);
      const size = (0.05 + d * 0.022) * k;
      o.scale.set(size, size * (d === ty ? Math.min(2.4, 1 / Math.abs(y)) : 1.15), 1);
      o.updateMatrix();
      this.dots.setMatrixAt(i, o.matrix);
    });
    this.dots.instanceMatrix.needsUpdate = true;
  }
  lasers() {
    this.laserN = 9;
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { col: { value: new THREE.Color(1, 0, 0) }, time: { value: 0 } },
      // a flat strip turned to face the camera about its own length
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv;
  mat4 im = modelMatrix * instanceMatrix; vec3 a = im[3].xyz, d = im[1].xyz; vec3 p = a + d * position.y;
  vec3 s = normalize( cross( normalize( d ), cameraPosition - p ) );
  p += s * position.x * ( 0.012 + 0.0016 * length( cameraPosition - p ) ); vW = p;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform vec3 col; uniform float time;${NOISE}
void main() { float x = abs( vUv.x - 0.5 ) * 2.0; float n = 0.35 + 0.9 * noise( vW * 3.0 + vec3( time * 0.4, 0.0, time * 0.2 ) );
  gl_FragColor = vec4( col * ( exp( -x * x * 5.0 ) * 0.5 + smoothstep( 0.35, 0.0, x ) ) * n * ( 1.0 - x ), 1.0 ); }`,
    });
    this.laser = new THREE.InstancedMesh(g, m, this.laserN * 2);
    this.laser.frustumCulled = false;
    this.laser.renderOrder = 6;
    this.laser.visible = false;
    this.group.add(this.laser);
    const b = new Batch();
    for (const s of [-1, 1]) {
      b.geo(M.blackMetal, round(0.2, 0.12, 0.26, 0.012), '#1a1a1b', s * 3.7, STAGE.y + 0.06, -6.3);
      b.box(M.gloss, s * 3.7, STAGE.y + 0.07, -6.168, 0.08, 0.05, 0.004, '#050505');
    }
    this.group.add(b.build({ cast: false }));
  }
  /* cold smoke from four nozzles along the stage */
  jets() {
    const t = canvas(128, 128, (g) => {
      for (let i = 0; i < 26; i++) {
        const [a, r] = [hash(i) * 7, hash(i + 40) * 30];
        const f = g.createRadialGradient(
          64 + Math.cos(a) * r,
          64 + Math.sin(a) * r,
          0,
          64 + Math.cos(a) * r,
          64 + Math.sin(a) * r,
          16 + hash(i + 9) * 20,
        );
        f.addColorStop(0, 'rgba(255,255,255,.17)');
        f.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = f;
        g.fillRect(0, 0, 128, 128);
      }
    });
    const n = LOW ? 60 : 128;
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    g.instanceCount = n;
    g.setAttribute(
      'seed',
      new THREE.InstancedBufferAttribute(
        Float32Array.from({ length: n * 4 }, (_, i) => hash(i * 1.37 + 2)),
        4,
      ),
    );
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: t }, age: { value: 9 }, col: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 seed; uniform float age; varying vec2 vUv; varying float vA;
void main() {
  float born = seed.x * 1.15; float t = age - born; float life = 1.5 + seed.y * 1.1;
  float k = t / life; vUv = uv;
  float n = floor( seed.z * 4.0 ); // which nozzle
  vec3 p = vec3( ( n < 2.0 ? -1.0 : 1.0 ) * ( mod( n, 2.0 ) < 1.0 ? 1.9 : 3.3 ), ${(STAGE.y + 0.05).toFixed(2)}, ${(STAGE.z - 0.12).toFixed(2)} );
  float q = 1.0 - exp( -t * 3.2 );
  p.y += q * ( 2.6 + seed.w * 1.1 ) - 0.12 * t * t;
  p.x += ( fract( seed.w * 7.3 ) - 0.5 ) * ( 0.18 + 1.5 * k ); p.z += ( fract( seed.y * 9.1 ) - 0.5 ) * ( 0.15 + 1.4 * k ) + 0.5 * k;
  float s = 0.16 + 1.55 * sqrt( max( k, 0.0 ) );
  vA = t > 0.0 && k < 1.0 ? ( 1.0 - k ) * smoothstep( 0.0, 0.08, t ) : 0.0;
  vec4 mv = viewMatrix * vec4( p, 1.0 );
  float r = seed.z * 40.0 + t * ( seed.y - 0.5 ) * 2.0; vec2 c = mat2( cos( r ), sin( r ), -sin( r ), cos( r ) ) * position.xy;
  mv.xy += c * s; gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 );
}`,
      fragmentShader: `uniform sampler2D map; uniform vec3 col; varying vec2 vUv; varying float vA;
void main() { gl_FragColor = vec4( col, texture2D( map, vUv ).a * vA * 0.75 ); }`,
    });
    this.jet = new THREE.Mesh(g, m);
    this.jet.frustumCulled = false;
    this.jet.renderOrder = 7;
    this.jet.visible = false;
    this.group.add(this.jet);
    const b = new Batch();
    for (const x of [-3.3, -1.9, 1.9, 3.3]) {
      b.cyl(M.steel, x, STAGE.y + 0.04, STAGE.z - 0.12, 0.05, 0.06, 0.08, '#6d7074', 16);
      b.cyl(M.matte, x, STAGE.y + 0.082, STAGE.z - 0.12, 0.03, 0.03, 0.004, '#050505', 14);
    }
    this.group.add(b.build({ cast: false }));
  }
  confetti() {
    const n = LOW ? 160 : 420;
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(0.034, 0.055));
    g.instanceCount = n;
    g.setAttribute(
      'seed',
      new THREE.InstancedBufferAttribute(
        Float32Array.from({ length: n * 4 }, (_, i) => hash(i * 2.11 + 5)),
        4,
      ),
    );
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { age: { value: 99 }, at: { value: V(0, 0, 0) }, light: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 seed; uniform float age; uniform vec3 at; varying vec3 vC; varying float vL;
mat3 rot( vec3 a, float t ) { float s = sin( t ), c = cos( t ), o = 1.0 - c; return mat3( o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c ); }
void main() {
  float t = max( 0.0, age - seed.x * 0.5 );
  float ang = seed.y * 6.2832, out1 = sqrt( seed.z ) * 2.9;
  float fall = 0.55 + 0.5 * seed.w;
  vec3 p = at + vec3( cos( ang ) * out1, 4.3 - seed.x * 0.3, sin( ang ) * out1 );
  p += vec3( sin( t * 2.1 + seed.y * 30.0 ), 0.0, cos( t * 1.7 + seed.z * 30.0 ) ) * 0.16;
  float y = p.y - fall * t * 1.45; float down = step( y, 0.012 ); p.y = max( y, 0.012 );
  mat3 r = rot( normalize( seed.xyz - 0.5 ), t * ( 3.0 + 6.0 * seed.w ) + seed.x * 20.0 );
  vec3 q = down > 0.5 ? vec3( position.x * cos( ang ) - position.y * sin( ang ), 0.0, position.x * sin( ang ) + position.y * cos( ang ) ) : r * position;
  vL = down > 0.5 ? 0.5 : 0.35 + 0.65 * abs( ( r * vec3( 0.0, 0.0, 1.0 ) ).y );
  float gone = step( 7.0 + seed.w * 2.0, age ) + step( age, seed.x * 0.5 );
  int k = int( seed.w * 4.99 );
  vC = k == 0 ? vec3( 0.86, 0.1, 0.05 ) : k == 1 ? vec3( 0.9, 0.83, 0.7 ) : k == 2 ? vec3( 0.06, 0.55, 0.42 ) : k == 3 ? vec3( 0.95, 0.42, 0.06 ) : vec3( 0.75, 0.62, 0.36 );
  gl_Position = gone > 0.0 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( p + q, 1.0 );
}`,
      fragmentShader: `varying vec3 vC; varying float vL; uniform vec3 light; void main() { gl_FragColor = vec4( vC * vL * light, 1.0 ); }`,
    });
    this.paper = new THREE.Mesh(g, m);
    this.paper.frustumCulled = false;
    this.paper.visible = false;
    this.group.add(this.paper);
  }
  /** Smoke jets now; paper from the ceiling over a place. */
  blast(t) {
    this.jetT = t;
  }
  party(t, x = 0, z = 0) {
    this.confettiT = t;
    this.paper.material.uniforms.at.value.set(x, 0, z);
  }

  still(pal, pw, kick, flash2, bar) {
    this.hemi.intensity = 0.85 + 0.35 * (1 - pw) + flash2 * 1.4;
    this.key.intensity = 0.95 + 0.25 * (1 - pw) + flash2;
    this.key.color.setRGB(1, 0.8, 0.63);
    this.rims.forEach((r, i) => {
      r.color.copy(pal[(i + (bar >> 2)) % 3]).lerp(c1.setRGB(1, 1, 1), 0.12);
      r.intensity = (0.75 + 0.7 * pw) * (0.8 + 0.35 * kick) * (LOW ? 1.3 : 1);
    });
  }
  /** The same lamps light the street while you are out there (a new light would mean a stutter). */
  outside(on) {
    this.out = on;
    const set = (l, x, y, z, tx, ty, tz, angle, soft) => {
      l.position.set(x, y, z);
      l.target.position.set(tx, ty, tz);
      l.angle = angle;
      l.penumbra = soft;
    };
    const Z = ROOM.z1 + 0.42;
    if (on) {
      set(this.key, -3.4, 6.2, Z + 7.4, 0.3, 0.6, Z + 1.6, 0.85, 0.8);
      set(this.rims[0], 0.6, 4.7, Z + 1.0, 0, 0.2, Z + 4.4, 1.2, 0.9);
      if (this.rims[1]) set(this.rims[1], 7.5, 3.4, Z + 1.0, 0.5, 0.8, Z + 3.4, 0.7, 0.9);
      this.key.color.copy(C('#ffd9b0'));
      this.rims[0].color.copy(C('#ff4a30'));
      if (this.rims[1]) this.rims[1].color.copy(C('#ffb27a'));
      this.hemi.color.copy(C('#8f9ea6', 0.5));
      this.hemi.groundColor.copy(C('#4a3a30', 0.35));
      this.key.intensity = 1.5;
      this.rims[0].intensity = 1.5;
      if (this.rims[1]) this.rims[1].intensity = 0.7;
      this.hemi.intensity = 1;
    } else {
      set(this.key, 1.6, 4.75, 6.6, 0, 0.4, -0.6, 0.8, 0.7);
      set(this.rims[0], -3.9, 4.5, -5.6, 0.6, 0.4, 0.6, 0.75, 0.8);
      if (this.rims[1]) set(this.rims[1], 3.9, 4.5, -5.6, -0.6, 0.4, 0.6, 0.75, 0.8);
      this.hemi.color.copy(C('#d0ab96', 0.62));
      this.hemi.groundColor.copy(C('#6b3826', 0.5));
    }
  }

  /**
   * One frame. t: seconds that only go up; dt; k: what songs.at() said (song, section, bar, step, count);
   * p: what Player heard (kick, snare 0..1) or null to work it out.
   */
  update(t, dt, k) {
    const { song, section } = k;
    const easy = this.soft;
    const pw = section.power;
    const count = k.count;
    const beat = count - Math.floor(count);
    const cols = (this.cols ||= {});
    const pal = (cols[song.name] ||= song.colors.map((c) => C(c)));
    const bar = Math.floor(count / 4);
    const kick = easy ? 0.35 * Math.exp(-beat * 3) : (k.kick ?? Math.exp(-beat * 5.5) * (0.35 + 0.65 * pw));
    const flash = easy ? 0 : (k.snare ?? 0) * pw;
    this.kick = kick;

    /* the wall */
    const u = this.wall.material.uniforms;
    const want = pw < 0.3 ? [6, 4][bar >> 2 & 1] : section.crash || pw > 0.85 ? [5, 1, 0, 2][(bar >> 1) & 3] : [0, 3, 2, 4, 1][(bar >> 2) % 5]; // prettier-ignore
    if (this.modeNow < 0) this.modeNow = u.mode.value = want;
    if (want !== this.modeNow && u.mixer.value === 0) {
      u.next.value = this.modeNow = want;
      u.mixer.value = 0.001;
    }
    if (u.mixer.value > 0) {
      u.mixer.value += dt * 1.9;
      if (u.mixer.value >= 1) {
        u.mode.value = u.next.value;
        u.mixer.value = 0;
      }
    }
    u.time.value = t;
    u.count.value = easy ? count * 0.5 : count % 4096;
    u.kick.value = kick;
    u.power.value = pw;
    u.a.value.copy(pal[0]);
    u.b.value.copy(pal[1]);
    u.c.value.copy(pal[2]);
    u.title.value = titleOf(song);
    u.gain.value = (easy ? 0.5 : 0.62) * (0.75 + 0.5 * pw + 0.25 * kick);
    for (let i = 0; i < 16; i++) {
      const low = i < 5 ? kick * (1 - i * 0.13) : 0;
      const mid = (0.25 + 0.6 * hash(Math.floor(count * 2) * 13 + i * 7)) * (0.35 + 0.65 * pw);
      const top = i > 9 ? flash * 0.5 : 0;
      const v = Math.max(low, mid * (1 - 0.35 * ((count * 2) % 1)), top);
      this.bars[i] = Math.max(v, this.bars[i] - dt * 2.2);
    }
    u.bars.value = this.bars;

    /* the light on everything */
    const P = this.pools;
    P.begin();
    c1.copy(pal[0]).lerp(pal[1], 0.5 + 0.5 * Math.sin(count * 0.4));
    const wall = (0.5 + 0.8 * pw) * (0.7 + 0.5 * kick) * (easy ? 0.8 : 1);
    P.add(0, -7.4, 4.6, c1, wall * 0.9, 1);
    P.add(0, -4.6, 5.2, c1, wall * 0.32, 1);

    /* the heads */
    const quiet = pw < 0.35;
    const pat = quiet ? 0 : 1 + ((Math.floor(bar / 2) + k.i) % 5);
    const half = Math.floor(count / 2);
    this.at.forEach((h, i) => {
      const side = i < 4 ? (i < 2 ? -1 : 1) : i % 2 ? 1 : -1;
      let [tx, tz, on] = [0, 0, 1];
      if (pat === 0) {
        // lit for the mirror ball, the others sleep
        on = i < 4 ? 0.16 : 0.55;
        [tx, tz] = i < 4 ? [h.x * 1.1, 1.5 + Math.sin(count * 0.1 + i) * 1.2] : [BALL.x, BALL.z];
      } else if (pat === 1) {
        const a = count * (easy ? 0.12 : 0.26) + (i * TAU) / 8;
        [tx, tz] = [Math.cos(a) * 3.1, Math.sin(a) * 2.9];
      } else if (pat === 2) {
        // crossing over and back
        const s = half % 2 ? 1 : -1;
        [tx, tz] = [h.x * (s > 0 ? -0.75 : 1), (i % 4) * 1.7 - 2.4];
      } else if (pat === 3) {
        [tx, tz] = [Math.sin(count * 0.39 + i * 0.7) * 3.8, i < 4 ? 2.6 : -2.2];
        on = (Math.floor(count) + i) % 2 ? 1 : 0.12;
      } else if (pat === 4) {
        // all on the circle
        const a = (i / 8) * TAU + bar * 0.4;
        [tx, tz] = [Math.cos(a) * 1.2, Math.sin(a) * 1.2];
      } else {
        // a fan that opens and shuts
        const w = 0.5 + 0.5 * Math.sin(count * 0.39);
        [tx, tz] = i < 4 ? [(i - 1.5) * (0.5 + 2.6 * w), 3.3] : [side * (4 - 3.4 * w), h.z];
        on = i % 2 === Math.floor(count) % 2 ? 1 : 0.45;
      }
      if (easy && pat === 3) on = 0.6;
      const s = 1 - Math.exp(-dt * (easy ? 1.6 : pat === 2 ? 5 : 3.2));
      h.tx += (tx - h.tx) * s;
      h.tz += (tz - h.tz) * s;
      const want2 = on * (0.45 + 0.75 * pw) * (0.72 + 0.4 * kick);
      h.k += (want2 - h.k) * (1 - Math.exp(-dt * (want2 > h.k ? 22 : 7)));
      h.col.lerp(pal[(i + (pat === 0 ? 0 : bar >> 1)) % 3], 1 - Math.exp(-dt * 6));
      const up = pat === 0 && i > 3;
      h.up = (h.up || 0) + ((up ? 1 : 0) - (h.up || 0)) * (1 - Math.exp(-dt * 3));
      // where it points
      const py = h.y - 0.27;
      const [dx, dy, dz] = [h.tx - h.x, lerp(-py, BALL.y - py, h.up), h.tz - h.z];
      const L = Math.hypot(dx, dy, dz);
      const pan = Math.atan2(dx, dz);
      const tilt = Math.acos(clamp(-dy / L, -1, 1));
      o.scale.setScalar(1);
      o.position.set(h.x, h.y, h.z);
      o.rotation.set(0, pan, 0, 'YXZ');
      o.updateMatrix();
      for (const im of this.yoke) im.setMatrixAt(i, o.matrix);
      o.position.y = py;
      o.rotation.set(-tilt, pan, 0, 'YXZ');
      o.updateMatrix();
      for (const im of this.headParts) im.setMatrixAt(i, o.matrix);
      this.lensMesh.setColorAt(i, c1.copy(h.col).multiplyScalar(1.5 + h.k * 9));
      // its beam, from the lens to where it lands
      o.translateY(-0.13);
      const len = Math.max(0.2, L - 0.13 - h.up * 0.3);
      const wide = lerp(0.115, 0.075, h.up) * len + 0.05;
      o.scale.set(wide, len, wide);
      o.updateMatrix();
      this.beam.setMatrixAt(i, o.matrix);
      this.beam.setColorAt(i, c1.copy(h.col).multiplyScalar(h.k * this.haze * 0.62));
      if (h.up < 0.5) P.add(h.tx, h.tz, wide * 1.5 + 0.15, h.col, h.k * 2.1 * (1 - h.up * 2), 0.6);
    });
    for (const im of [...this.yoke, ...this.headParts, this.beam]) im.instanceMatrix.needsUpdate = true;
    this.lensMesh.instanceColor.needsUpdate = true;

    /* the follow spot */
    this.starK += ((this.star ? 1 : 0) - this.starK) * (1 - Math.exp(-dt * 5));
    if (this.star) {
      this.starAt.x += (this.star.x - this.starAt.x) * (1 - Math.exp(-dt * 7));
      this.starAt.z += (this.star.z - this.starAt.z) * (1 - Math.exp(-dt * 7));
    }
    {
      const [x, y, z] = [-1.6, 4.4, 6.1];
      const [dx, dy, dz] = [this.starAt.x - x, -y, this.starAt.z - z];
      const L = Math.hypot(dx, dy, dz);
      o.position.set(x, y, z);
      o.rotation.set(-Math.acos(clamp(-dy / L, -1, 1)), Math.atan2(dx, dz), 0, 'YXZ');
      const w = 0.17 * L;
      o.scale.set(w, L, w);
      o.updateMatrix();
      this.beam.setMatrixAt(8, o.matrix);
      this.beam.setColorAt(8, c1.setRGB(1, 0.86, 0.68).multiplyScalar(this.starK * 0.5 * this.haze));
      if (this.starK > 0.02)
        P.add(this.starAt.x, this.starAt.z, 1.35, c1.setRGB(1, 0.88, 0.72), this.starK * 2.6, 0.3);
    }
    this.beam.instanceColor.needsUpdate = true;
    this.beam.material.uniforms.time.value = t;
    if (this.you) P.add(this.you.x, this.you.z, 1.5, c1.setRGB(1, 0.86, 0.74), 0.6, 1);

    /* mirror ball */
    const dots = clamp((0.42 - pw) * 5) * (pat === 0 ? 1 : 0);
    this.dotK = (this.dotK || 0) + (dots - (this.dotK || 0)) * (1 - Math.exp(-dt * 2));
    this.dots.visible = this.dotK > 0.02;
    this.dots.material.uniforms.col.value
      .copy(pal[1])
      .lerp(c1.setRGB(1, 0.9, 0.78), 0.6)
      .multiplyScalar(this.dotK * 0.55);
    this.spin(t);

    /* lasers: only when it is going off */
    const las = !easy && pw > 0.8 && (bar & 3) !== 3;
    this.laserK = (this.laserK || 0) + ((las ? 1 : 0) - (this.laserK || 0)) * (1 - Math.exp(-dt * 8));
    this.laser.visible = this.laserK > 0.03;
    if (this.laser.visible) {
      const spread = 0.35 + 0.4 * Math.sin(count * 0.39);
      const lift = 0.42 + 0.2 * Math.sin(count * 0.2 + 1);
      for (const s of [0, 1])
        for (let i = 0; i < this.laserN; i++) {
          const a = ((i / (this.laserN - 1)) * 2 - 1) * spread + (s ? 0.28 : -0.28);
          o.position.set(s ? 3.7 : -3.7, STAGE.y + 0.07, -6.16);
          const d = V(Math.sin(a) * -1, lift, Math.cos(a)).normalize();
          const far = Math.min((ROOM.h - 0.3 - o.position.y) / d.y, (ROOM.z1 - o.position.z) / d.z);
          o.quaternion.setFromUnitVectors(V(0, 1, 0), d);
          o.scale.set(1, far, 1);
          o.updateMatrix();
          this.laser.setMatrixAt(s * this.laserN + i, o.matrix);
        }
      this.laser.instanceMatrix.needsUpdate = true;
      this.laser.material.uniforms.time.value = t;
      this.laser.material.uniforms.col.value
        .copy(pal[(bar >> 1) % 2 ? 1 : 0])
        .multiplyScalar(this.laserK * 1.1 * (beat < 0.5 ? 1 : 0.55));
    }

    /* smoke and paper */
    const j = t - this.jetT;
    this.jet.visible = j > 0 && j < 4;
    if (this.jet.visible) {
      this.jet.material.uniforms.age.value = j;
      this.jet.material.uniforms.col.value
        .setRGB(0.4, 0.36, 0.34)
        .add(c1.copy(pal[0]).multiplyScalar(0.35 * (0.4 + kick)));
    }
    const cf = t - this.confettiT;
    this.paper.visible = cf >= 0 && cf < 9.5;
    if (this.paper.visible) this.paper.material.uniforms.age.value = cf;

    /* the still lamps: ambient, key and rims breathe with the song */
    if (!this.out) this.still(pal, pw, kick, flash * 0.28, bar);
    P.end();

    /* what glows in the room */
    const G = this.club.G;
    const L2 = 0.75 + 0.5 * kick;
    G.led.color.copy(pal[0]).multiplyScalar(2.3 * L2);
    G.par.color.copy(pal[0]).multiplyScalar(2.4 * L2);
    G.par2.color.copy(pal[1]).multiplyScalar(2.4 * L2);
    // neon has its own small nerves
    const n = Math.floor(t * 14);
    G.neonRed.dim(easy ? 1 : hash(n) > 0.985 ? 0.5 : 0.94 + 0.06 * Math.sin(t * 50));
    G.neonTeal.dim(easy ? 1 : 0.95 + 0.05 * Math.sin(t * 43));
    G.candle.dim(0.8 + 0.2 * Math.sin(t * 9 + Math.sin(t * 5.3) * 2));
    this.club.thump(kick);
    for (const r of this.club.records) r.rotation.y = -t * 3.49;
    P.t.needsUpdate = true;
  }
}
