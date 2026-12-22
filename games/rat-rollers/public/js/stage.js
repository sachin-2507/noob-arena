// The renderer, the sky, the light and the small flying things: everything that stays from round to round.
import * as THREE from 'three';
import { bakeAll } from './bake.js';
import { Sky } from './sky.js';
import { Fx } from './fx.js';
import { Peep, LAYER } from './peep.js';

export class Stage {
  constructor(canvas, gfx) {
    const phone = matchMedia('(pointer: coarse)').matches;
    this.hi = gfx === 'high' || (gfx === 'auto' && !phone && (navigator.hardwareConcurrency || 4) > 4);
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = this.hi ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(58, 1, 0.12, 3200);
    this.tex = bakeAll(r, this.hi);
    this.sky = new Sky(this.scene, r, this.tex, this.hi);
    this.fx = new Fx(this.scene, this.hi);
    this.peep = new Peep();
    for (const o of [this.sky.quad, this.sky.sunLight, this.sky.hemi, this.fx.bits.m, this.fx.puffs.m])
      o.layers.enable(LAYER);
    r.compile(this.peep.scene, this.peep.flat);
    this.top = Math.min(devicePixelRatio || 1, this.hi ? 2 : 1.5);
    this.scale = this.hi ? 1 : 0.9;
    this.avg = 14;
    this.hold = 4;
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.onLost?.();
    });
    addEventListener('resize', () => this.resize());
    this.resize();
  }
  resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(this.top * this.scale);
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  /** A new scene stutters while it is built: that says nothing about how fast this device is. */
  settle() {
    this.hold = 3;
    this.avg = 15;
  }
  /**
   * Keeps it smooth: fewer pixels when frames take too long, more again when there is time to spare. If fewer pixels
   * don't make it any faster (a 30 Hz screen, a busy computer, battery saving) the picture gets its sharpness back.
   */
  pace(ms) {
    if (ms > 90) return; // a hitch, not the normal speed
    if (this.hold < 1.2) this.avg += (ms - this.avg) * 0.05;
    this.hold -= ms / 1000;
    if (this.hold > 0) return;
    this.hold = 1;
    const now = performance.now(),
      d = this.drop;
    if (now < (this.until || 0)) return;
    if (this.avg > 21) {
      if (d && d.n >= 3 && this.avg > d.avg * 0.86) {
        this.drop = null;
        this.until = now + 60000;
        return this.sharp(d.scale);
      }
      if (!d) this.drop = { avg: this.avg, scale: this.scale, n: 0 };
      if (this.scale <= 0.5) return;
      this.drop.n++;
      if (this.grew) this.until = now + 30000; // more was too much: leave it a while
      this.grew = false;
      return this.sharp(Math.max(0.5, this.scale * 0.86));
    }
    this.drop = null;
    if (this.avg < 17.6 && this.scale < 1) {
      this.grew = true;
      this.sharp(Math.min(1, this.scale * (this.avg < 13 ? 1.25 : 1.12)));
    }
  }
  sharp(s) {
    this.scale = s;
    this.resize();
    this.avg = 18;
    this.hold = 2;
  }
  render(t, focus, low) {
    if (this.lost) return;
    this.sky.update(t, focus, low, this.cam);
    this.fx.size(this.renderer.domElement.height, this.cam.fov);
    this.sky.paint(this.renderer.domElement.width, this.renderer.domElement.height);
    this.peep.take(this.renderer, this.scene);
    this.renderer.render(this.scene, this.cam);
    this.peep.lay(this.renderer, this.w, this.h);
  }
}
