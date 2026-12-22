// What stands behind the menus: the four heroes on the square at dusk, breathing, looking about, the city behind them.
// On the title they stand together; while a hero is being chosen the camera goes to that one.
import * as THREE from 'three';
import { createHero } from './hero.js';
import { createHeroModel } from './hero-models.js';
import { Glow } from './light.js';

// (metres from the middle of the group, the way each one faces; the camera looks towards +z, so +x is on its left)
const PLACES = {
  volt: [0.84, -0.1, 0.22],
  bulwark: [0.34, 0.75, 0.06],
  gravia: [-0.26, -0.35, -0.08],
  morph: [-0.84, 0.35, -0.24],
};
const SPOT = [-14.6, 30];

export function createStage(engine, layout) {
  const y = layout.groundAt(SPOT[0], SPOT[1]);
  const all = Object.entries(PLACES).map(([id, [x, z, yaw]], i) => {
    const h = createHero({ id: `stage-${id}`, heroId: id, pos: { x: SPOT[0] + x, y, z: SPOT[1] + z } });
    h.yaw = yaw;
    h.anim = 'idle';
    h.animT = i * 1.7; // (they do not all breathe at once)
    return { id, h, m: createHeroModel(engine, id), yaw, turn: i * 2.3 };
  });
  // light for a picture: a warm one before them, a cool one behind their shoulders
  const lamps = [
    [0xffe0bd, 26, 9, 2.4, 3.2, -3.2],
    [0x9fc4ff, 22, 8, -2.6, 3.4, 2.6],
  ].map(([color, power, reach, x, up, z]) => {
    const l = new Glow(new THREE.Color(color), power, reach);
    l.position.set(SPOT[0] + x, y + up, SPOT[1] + z);
    return l;
  });
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const [toEye, toLook] = [new THREE.Vector3(), new THREE.Vector3()];
  // where the title's words and its buttons leave room: the middle of it, across and up the picture (-1..1)
  const gap = { x: 0, y: 0, t: 0 };
  const measure = () => {
    const word = document.querySelector('.brand h1 span');
    const menu = document.querySelector('.menu')?.getBoundingClientRect();
    gap.x = gap.y = 0;
    if (!word || !menu) return;
    const r = document.createRange();
    r.selectNodeContents(word);
    const w = r.getBoundingClientRect();
    if (menu.left > w.right) gap.x = (w.right + menu.left) / innerWidth - 1;
    else gap.y = 1 - (word.closest('.brand').getBoundingClientRect().bottom + menu.top) / innerHeight;
  };
  let shown = false;
  let chosen = null;
  let t = 0;
  let fresh = true;

  return {
    heroes: all,
    show(on) {
      if (on === shown) return;
      shown = on;
      fresh = true;
      for (const l of lamps) {
        if (on) engine.scene.add(l);
        else l.removeFromParent();
      }
      for (const { m } of all) {
        if (on) engine.scene.add(m.root);
        else engine.scene.remove(m.root);
        m.lit(on);
      }
    },
    /** The hero to go up to; null: all four. */
    choose(id) {
      chosen = PLACES[id] ? id : null;
    },
    update(dt) {
      if (!shown) return;
      t += dt;
      if ((gap.t -= dt) < 0 || fresh) {
        gap.t = 0.4;
        measure();
      }
      for (const s of all) {
        s.h.animT += dt;
        // now and then one of them shifts and looks the other way
        s.h.yaw = s.yaw + 0.1 * Math.sin(t * 0.23 + s.turn) + 0.05 * Math.sin(t * 0.61 + s.turn * 2);
        s.m.update(s.h, dt);
      }
      const { camera } = engine;
      const wide = camera.aspect > 1.2;
      const who = all.find((s) => s.id === chosen);
      const drift = Math.sin(t * 0.16);
      const fov = wide ? 34 : 46;
      if (camera.fov !== fov) {
        camera.fov = fov; // (the mission's camera sets its own again)
        camera.updateProjectionMatrix();
      }
      if (who) {
        const p = who.h.pos;
        const tall = who.id === 'bulwark' ? 1.1 : 1;
        toEye.set(p.x + 0.9 + drift * 0.3, y + 1.35 * tall, p.z - (wide ? 4.6 : 6));
        toLook.set(p.x, y + (wide ? 1.0 : 0.5) * tall, p.z);
      } else if (wide) {
        toEye.set(SPOT[0] + 0.3 + drift * 0.5, y + 1.05, SPOT[1] - 5.6);
        // (moved aside, so they stand between the two)
        const off = gap.x * Math.tan((fov * Math.PI) / 360) * camera.aspect * 5.6;
        toEye.x += off;
        toLook.set(SPOT[0] - 0.02 + off + drift * 0.08, y + 1.22, SPOT[1]);
      } else {
        // a phone held upright: between the name above and the buttons below
        const up = y + 0.95 - gap.y * Math.tan((fov * Math.PI) / 360) * 8.2;
        toEye.set(SPOT[0] + drift * 0.4, up + 0.5, SPOT[1] - 8.2);
        toLook.set(SPOT[0], up, SPOT[1]);
      }
      const k = fresh ? 1 : 1 - Math.exp(-dt * 3.2);
      fresh = false;
      eye.lerp(toEye, k);
      look.lerp(toLook, k);
      camera.position.copy(eye);
      camera.lookAt(look);
      engine.shadowFocus({ x: SPOT[0], y, z: SPOT[1] });
    },
    dispose() {
      for (const { m } of all) m.dispose();
    },
  };
}
