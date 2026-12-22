// The scene behind the menus: your rat on its wheel at the start of the first course, rocking to keep its balance.
import { CourseView, letGo } from './scene.js';
import { Actor } from './actor.js';
import { buildLevel } from './levels.js';
import { makeWorld } from './sim.js';
import { dropRatCache } from './rat.js';
import { lerp } from './course.js';
import { near } from './near.js';
import { Teasing } from './tease.js';

export class Showcase {
  constructor(stage, input, sound, level = 0) {
    this.stage = stage;
    this.input = input;
    this.sound = sound;
    // tap the rat, or leave it alone for a while, and it sticks its tongue out at you
    this.c = { r: { st: 'roll', x: 0, y: 0, z: 0 }, look: {}, s: { x: 0, z: 0, yaw: 0 } };
    this.teasing = new Teasing([this.c], (e, c) => this.teased(e, c));
    this.bored = 9;
    // the menu stands in the world you played last
    this.course = buildLevel(level);
    // no cheese floating right behind its ears
    const g = this.course.grid0;
    this.course.cheese = this.course.cheese.filter((c) => Math.hypot(c.x - g.x, c.z - g.z) > 40);
    this.w = makeWorld(this.course);
    stage.sky.set(this.course.sky);
    near.value.set(0.3, 0.6);
    letGo(); // (the last round's course)
    this.view = new CourseView(stage.scene, this.course, stage.tex, stage.renderer, stage.hi, stage.sky);
    this.t = 0;
    this.mode = 0; // 0 home, 1 choosing a rat, 2 behind a menu card
    this.k = 0;
    this.spin = 0;
    this.hop = 0;
    this.at = this.course.grid0;
  }
  set(rat, wheel) {
    if (this.rat === rat && this.wheel === wheel) return;
    const first = this.actor === undefined;
    this.actor?.dispose();
    this.rat = rat;
    this.wheel = wheel;
    dropRatCache(new Set([rat]));
    this.actor = new Actor(
      this.stage.scene,
      { rat, wheel, lod: 0, shells: this.stage.hi ? 12 : 7 },
      this.stage.tex,
      this.stage.renderer,
    );
    if (!first) this.hop = 0.55;
  }
  tease(loud = 1) {
    this.loud = loud;
    this.bored = 14 + Math.random() * 12;
    this.teasing.start(this.c, null);
  }
  teased(e, c) {
    if (e === 'bleh') return this.sound.play('bleh', this.loud);
    const v = this.v || (this.v = this.stage.cam.position.clone());
    this.actor.on('k3', 0, 0, 0.04, v);
    const y = c.s.yaw + (c.look.blehYaw || 0);
    this.stage.fx.spit(v.x, v.y, v.z, Math.sin(y) * 1.3, 0, Math.cos(y) * 1.3);
  }
  frame(dt) {
    this.t += dt;
    if ((this.bored -= dt) < 0 && this.mode < 2) this.tease(0.35);
    const t = this.t,
      g = this.at,
      cam = this.stage.cam;
    if (this.mode === 1 && !this.dragging) this.spin += dt * 0.35;
    else if (this.mode !== 1) this.spin *= Math.exp(-dt * 3);
    this.k += ((this.mode === 1 ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 4));
    const k = this.k;
    // it rolls a little to and fro, as you do on a ball
    const off = Math.sin(t * 0.9) * 0.24 + Math.sin(t * 0.37) * 0.16,
      v = Math.cos(t * 0.9) * 0.9 * 0.24 + Math.cos(t * 0.37) * 0.37 * 0.16;
    const fx = Math.sin(g.yaw),
      fz = Math.cos(g.yaw);
    if (this.hop > 0) this.hop = Math.max(0, this.hop - dt);
    const h = this.hop > 0 ? Math.sin((1 - this.hop / 0.55) * Math.PI) : 0;
    const landed = this.was && this.hop === 0;
    this.was = this.hop > 0;
    const s = this.c.s;
    s.x = g.x - fx * off;
    s.z = g.z - fz * off;
    s.yaw = g.yaw + Math.PI + Math.sin(t * 0.43) * 0.14 + this.spin;
    this.teasing.update(dt, false);
    this.actor.update(
      dt,
      {
        x: s.x,
        y: g.y + h * 0.7,
        z: s.z,
        yaw: s.yaw,
        roll: off / 0.55,
        v: v * 1.2,
        turn: Math.sin(t * 0.8) * 0.15,
        acc: 0,
        tilt: Math.sin(t * 1.27) * 0.075 + Math.sin(t * 0.53) * 0.05,
        air: this.hop > 0,
        vy: this.hop > 0 ? 3 * Math.cos((1 - this.hop / 0.55) * Math.PI) : 0,
        st: 'roll',
        tT: 0,
        side: 1,
        slope: 0,
      },
      {
        noFace: true,
        land: landed ? 6 : 0,
        face: this.teasing.pose(this.c, (c) => c.s, this.stage.cam.position, dt, this.c.look),
      },
    );
    if (landed) this.stage.fx.dust(g.x, g.y, g.z, 7, 1);
    this.stage.fx.update(dt);
    // the camera looks along the course, past the rat
    const { w, h: H } = this.stage,
      tall = w < H;
    const back = lerp(tall ? 6.4 : 4.9, tall ? 5.2 : 4.1, k),
      up = lerp(1.75, 1.6, k);
    const a = g.yaw + Math.sin(t * 0.11) * 0.06;
    cam.position.set(g.x - Math.sin(a) * back, g.y + up, g.z - Math.cos(a) * back);
    cam.lookAt(g.x, g.y + 1.12, g.z);
    cam.fov = tall ? 46 : 42;
    const sx = tall ? 0 : lerp(-0.2, 0.17, k),
      sy = lerp(tall ? 0.11 : 0.0, tall ? 0.2 : 0, k);
    cam.setViewOffset(w, H, sx * w, sy * H, w, H);
    cam.updateMatrixWorld();
    this.view.update(t, this.w, cam, H);
    this.stage.render(t, this.p || (this.p = cam.position.clone().set(g.x, g.y, g.z)), this.course.low);
  }
  dispose() {
    this.view.dispose();
    this.actor?.dispose();
    this.stage.cam.clearViewOffset();
  }
}
