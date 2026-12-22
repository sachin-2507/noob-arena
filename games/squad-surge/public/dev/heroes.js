// Dev preview: the four heroes (and Morph's forms) lined up on the plaza, with animation presets.
import { createEngine } from '../js/engine.js';
import { createLayout } from '../js/city-layout.js';
import { buildCity } from '../js/city.js';
import { loadStreet } from '../js/street.js';
import { createHeroModel, createPowerFx } from '../js/hero-models.js';
import { createHero } from '../js/hero.js';
import { loadBodies } from '../js/bodies.js';

const q = new URLSearchParams(location.search);
const engine = await createEngine(document.getElementById('c'), { quality: q.get('q') || 'high' });
const layout = createLayout(1);
engine.groundAt = layout.groundAt;
engine.street = await loadStreet({ low: engine.quality === 'low', time: engine.clock });
const city = buildCity(engine, layout);
const pfx = createPowerFx(engine);
await Promise.all([engine.mats.ready, loadBodies({ low: engine.quality === 'low' })]);
engine.surroundings(0, 9, 24);
const c = layout.areas.plaza.center;
const ids = ['volt', 'bulwark', 'gravia', 'morph', 'morph', 'morph'];
const forms = ['human', 'human', 'human', 'human', 'beast', 'raptor'];
const heroes = ids.map((id, i) => {
  const h = createHero({ id: 'h' + i, heroId: id, pos: { x: c.x - 6 + i * 2.4, y: c.y, z: c.z } });
  h.form = forms[i];
  h.yaw = 0;
  const m = createHeroModel(engine, id);
  engine.scene.add(m.root);
  return { h, m };
});
let anim = q.get('a') || 'idle';
window.anim = (a, speed = 0) => {
  anim = a;
  for (const { h } of heroes) {
    h.anim = a;
    h.animT = 0;
    h.state.speed = speed;
  }
};
window.anim(anim, Number(q.get('s') || 0));
window.cam = (x, y, z, tx, ty, tz) => {
  engine.camera.position.set(x, y, z);
  engine.camera.lookAt(tx, ty, tz);
};
window.cam(c.x + 1, c.y + 1.7, c.z - 7.5, c.x + 0.5, c.y + 1.1, c.z);
engine.shadowFocus(c);
window.layout = layout;
window.city = city;
window.renderOnce = (n = 3, dt = 1 / 60) => {
  for (let i = 0; i < n; i++) {
    for (const { h, m } of heroes) {
      h.animT += dt;
      m.update(h, dt);
    }
    pfx.update(dt);
    city.update(dt, c);
    engine.render(dt);
  }
};
window.fx = (ev) => pfx.play(ev);
window.heroes = heroes;
window.engine = engine;
setTimeout(() => window.renderOnce(20), 300);
