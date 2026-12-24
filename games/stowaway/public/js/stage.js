/* global THREE, REAL */
// The picture: renderer, sky, rain, the ship, the torch in your hand, and the camera's film.
import { ShipView } from './shipview.js';
import { Film } from './post.js';
import { loadLight, lightUp, U as LIT } from './light.js';
const { C, LOW } = REAL;

export class Stage {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    }));
    r.debug.checkShaderErrors = /[?&]debug/.test(location.search);
    r.shadowMap.enabled = false;
    r.info.autoReset = false;
    this.film = new Film(r, { samples: LOW ? 0 : 4, levels: LOW ? 4 : 5 });
    this.film.exposure = 1;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x000000, 0.012);
    this.scene.fog.color.copy(C('#0c1520'));
    this.cam = new THREE.PerspectiveCamera(72, 1, 0.06, 1400);
    this.cam.rotation.order = 'YXZ';
    this.scene.add(this.cam);
    this.gov = REAL.governor({ max: LOW ? 1.4 : 2, min: 0.6, set: () => this.size() });
    this.bolt = 0;
    this.nextBolt = 14;
    addEventListener('resize', () => this.size());
    this.size();
  }
  async build(step) {
    const s = this.scene;
    const lit = loadLight().catch(() => false);
    this.sky = REAL.sky({ top: '#0b1626', mid: '#16263b', low: '#2b3c50', ground: '#0a121b', clouds: 0.72, cloudSize: 0.8, stars: 0.9, drift: 0.012, cloud: '#3b4b61', shade: '#101a28', moon: true, sun: { dir: [-0.45, 0.62, -0.5], color: '#cfdcff', power: 1.1, size: 0.035, halo: 0.45 } }); // prettier-ignore
    s.add(this.sky);
    // what shiny things show: the night, and rows of lamps overhead
    const panels = [];
    for (let i = -2; i <= 2; i++)
      for (const z of [-3, 3]) panels.push([i * 5, 5, z * 1.6, 2.4, 0.7, '#ffe6c0', 7]);
    for (const [x, z] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) panels.push([x, 1.4, z, 7, 1.6, '#8a7a62', 0.8]); // prettier-ignore
    s.environment = REAL.env(this.r, this.sky, { gain: 1.4, panels });
    step(0.05);
    this.ship = new ShipView(s);
    await this.ship.build(step, REAL.breathe);
    this.rain = REAL.weather('rain', { n: LOW ? 500 : 1500, box: 24, color: '#8fa3b5', power: 0.5 });
    s.add(this.rain);
    // the torch: always there, so that lighting it never makes new shaders
    // (a gentle fall-off: things close by must not turn white)
    this.torch = new THREE.SpotLight(0xffffff, 0, 26, 0.52, 0.6, 0.45);
    this.torch.color.copy(C('#fff1d6'));
    this.torch.position.set(0.18, -0.16, 0);
    this.torch.target.position.set(0.02, -0.05, -6);
    this.cam.add(this.torch, this.torch.target);
    this.lit = await lit;
    step(0.95);
  }
  /** Orders every shader while the loading picture still stands. */
  async warm(step) {
    this.ship.showAll();
    this.r.setRenderTarget(this.film.ok ? this.film.main : null);
    REAL.order(this.r, this.scene, this.cam);
    this.r.setRenderTarget(null);
    await REAL.linked(this.r, step);
    // everything is drawn once, also what lies behind the camera: the first drawing of a thing is the slow one
    const all = [];
    this.scene.traverse((o) => o.frustumCulled && all.push(o));
    for (const o of all) o.frustumCulled = false;
    this.film.draw(this.scene, this.cam);
    for (const o of all) o.frustumCulled = true;
    this.ship.at = -9;
  }
  size() {
    const [w, h] = [Math.max(1, innerWidth), Math.max(1, innerHeight)];
    this.film.size(w, h, this.gov.ratio);
    this.cam.aspect = w / h;
    // tall, narrow screens see a little less to the sides, and wide ones not too much
    this.fov = w > h ? 70 : 82;
    this.cam.fov = this.fov;
    this.cam.updateProjectionMatrix();
  }
  draw(dt, gap = dt) {
    REAL.tick(dt);
    this.gov.tick(gap);
    this.ship.tick(dt);
    const open = this.ship.open;
    this.sky.visible = open;
    this.rain.visible = open && this.outside;
    // lightning far off, now and then
    this.nextBolt -= dt;
    if (this.nextBolt < 0) {
      this.nextBolt = 12 + Math.random() * 26;
      this.bolt = 1;
      this.onBolt?.();
    }
    this.bolt = Math.max(0, this.bolt - dt * 1.6);
    const f =
      this.bolt > 0 ? (this.bolt > 0.82 || (this.bolt < 0.66 && this.bolt > 0.5) ? 1 : this.bolt * 0.35) : 0;
    LIT.volFlash.value = f * 0.8;
    this.sky.material.uniforms.gain.value = 1 + f * 5;
    this.r.info.reset();
    this.film.draw(this.scene, this.cam, dt);
  }
}
export { lightUp };
