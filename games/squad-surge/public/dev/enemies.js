// Dev preview: one of each enemy on the arena, with state presets.
import { createEngine } from '../js/engine.js';
import { createLayout } from '../js/city-layout.js';
import { buildCity } from '../js/city.js';
import { loadStreet } from '../js/street.js';
import { createEnemyView } from '../js/enemy-models.js';
import { loadBodies } from '../js/bodies.js';

const q = new URLSearchParams(location.search);
const engine = await createEngine(document.getElementById('c'), { quality: q.get('q') || 'high' });
const layout = createLayout(1);
engine.groundAt = layout.groundAt;
engine.raycast = layout.raycast;
engine.street = await loadStreet({ low: engine.quality === 'low', time: engine.clock });
const city = buildCity(engine, layout);
await Promise.all([engine.mats.ready, loadBodies({ low: engine.quality === 'low' })]);
engine.surroundings(0, 9, 24);
const ev = createEnemyView(engine);
const c = layout.areas.arena.center;
const types = ['drone', 'trooper', 'brute', 'bomber', 'titan'];
const list = types.map((type, i) => ({
  id: i + 1,
  type,
  pos: {
    x: c.x - 8 + i * 4 + (type === 'titan' ? 6 : 0),
    y: type === 'drone' ? 3 : 0,
    z: c.z + (type === 'titan' ? -8 : 0),
  },
  yaw: 0,
  hp: 100,
  maxHp: 100,
  state: 'move',
  lifted: false,
  stunned: false,
  aim: null,
}));
window.state = (s, aim) =>
  list.forEach((e) => {
    e.state = s;
    e.aim = aim ? { x: e.pos.x, y: 1, z: e.pos.z - 15 } : null;
  });
let boss = null;
window.boss = (b) => (window.bossNow = boss = b);
window.cam = (x, y, z, tx, ty, tz) => {
  engine.camera.position.set(x, y, z);
  engine.camera.lookAt(tx, ty, tz);
};
window.cam(c.x + 2, 3, c.z - 14, c.x, 2.5, c.z - 2);
engine.shadowFocus(c);
window.renderOnce = (n = 3, dt = 1 / 60) => {
  for (let i = 0; i < n; i++) {
    ev.sync(list);
    ev.update(dt, { boss });
    city.update(dt, c);
    engine.render(dt);
  }
};
window.list = list;
window.ev = ev;
window.engine = engine;
setTimeout(() => window.renderOnce(30), 300);
