// The close-up: a round looking-glass at the side of the screen that shows a rat's face from nearby. It is drawn into
// a corner of the screen before the real picture, kept as a texture, and laid over the picture in its brass ring.
// (That way it uses the same shaders as everything else, so nothing has to be compiled in the middle of a race.)
import * as THREE from 'three';
import { near } from './near.js';

export const LAYER = 1; // what the close-up shows: rats, wheels, sky and light, but no decks in the way
const H = new THREE.Vector3(),
  WAS = new THREE.Vector2();

export class Peep {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(33, 1, 0.05, 3200);
    this.cam.layers.set(LAYER);
    this.flat = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    this.scene = new THREE.Scene();
    this.m = new THREE.ShaderMaterial({
      uniforms: { map: { value: null } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader:
        'varying vec2 vQ; void main() { vQ = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; varying vec2 vQ;
void main() {
  vec2 q = vQ * 1.12;
  float r = length(q), e = fwidth(r);
  vec3 c = texture2D(map, q / 0.92 * 0.5 + 0.5).rgb;
  c *= 1.0 - 0.45 * smoothstep(0.62, 0.92, r);
  // the ring: brass, round in section, lit from the top left
  float t = clamp((r - 0.95) / 0.05, -1.0, 1.0);
  vec2 n = q / max(r, 1e-4) * t;
  float l = dot(normalize(vec3(n, sqrt(max(0.0, 1.0 - t * t)) + 0.25)), normalize(vec3(-0.5, 0.7, 0.6)));
  vec3 brass = mix(vec3(0.35, 0.17, 0.05), vec3(0.93, 0.70, 0.33), smoothstep(-0.2, 0.75, l)) + vec3(1.0, 0.9, 0.65) * pow(max(l, 0.0), 22.0) * 0.65;
  brass *= 1.0 - 0.6 * smoothstep(0.72, 1.0, abs(t));
  c = mix(c, brass, smoothstep(0.9 - e, 0.9 + e, r));
  float a = 1.0 - smoothstep(1.0 - e, 1.0 + e, r);
  float shade = 0.4 * (1.0 - smoothstep(0.96, 1.12, length(q + vec2(0.0, 0.03))));
  gl_FragColor = vec4(c * a, a + shade * (1.0 - a));
}`,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.m);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.on = null;
    this.off = new THREE.Vector3();
    this.show = null; // { x, y, r, size, flip, turn } on the screen, in CSS pixels
  }
  /** Points the camera at a rat's face, wherever it leans; it follows a little late, so you see the head wag. */
  aim(actor, yaw, side, dt) {
    const head = actor.rat.b.head;
    head.updateWorldMatrix(true, false);
    H.set(0, 0.13, 0).applyMatrix4(head.matrixWorld).sub(actor.root.position);
    if (this.on !== actor) this.off.copy(H);
    this.on = actor;
    H.copy(this.off.lerp(H, 1 - Math.exp(-dt * 7))).add(actor.root.position);
    const a = yaw + side * 0.42;
    this.cam.position.set(H.x + Math.sin(a) * 1.2, H.y + 0.1, H.z + Math.cos(a) * 1.2);
    this.cam.lookAt(H.x, H.y, H.z);
    this.cam.updateMatrixWorld();
  }
  /** Before the picture itself. */
  take(renderer, scene) {
    const s = this.show;
    if (!s) return;
    const pr = renderer.getPixelRatio();
    const px = Math.min(
      renderer.domElement.width,
      renderer.domElement.height,
      Math.max(64, Math.round(s.r * 2 * pr)),
    );
    if (this.px !== px) {
      this.px = px;
      this.m.uniforms.map.value?.dispose();
      const t = new THREE.FramebufferTexture(px, px);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      this.m.uniforms.map.value = t;
    }
    WAS.copy(near.value);
    near.value.set(0.25, 0.5);
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setViewport(0, 0, px / pr, px / pr);
    renderer.setScissor(0, 0, px / pr, px / pr);
    renderer.setScissorTest(true);
    renderer.render(scene, this.cam);
    renderer.copyFramebufferToTexture(this.m.uniforms.map.value);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, renderer.domElement.width / pr, renderer.domElement.height / pr);
    renderer.shadowMap.autoUpdate = auto;
    near.value.copy(WAS);
  }
  /** On top of the picture. */
  lay(renderer, w, h) {
    const s = this.show;
    if (!s) return;
    const f = this.flat;
    f.right = w;
    f.top = h;
    f.updateProjectionMatrix();
    const d = s.r * 2 * 1.12;
    this.quad.position.set(s.x, h - s.y, 0);
    this.quad.scale.set(d * s.size * s.flip, d * s.size, 1);
    this.quad.rotation.z = s.turn;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, f);
    renderer.autoClear = auto;
  }
}
