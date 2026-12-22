// Dev preview of the city: preset views (window.view(n)) and a render-on-demand hook for screenshots.
import { createEngine } from '../js/engine.js';
import { createLayout } from '../js/city-layout.js';
import { buildCity } from '../js/city.js';
import { loadStreet } from '../js/street.js';

const q = new URLSearchParams(location.search);
const engine = await createEngine(document.getElementById('c'), { quality: q.get('q') || 'high' });
const layout = createLayout(1);
engine.groundAt = layout.groundAt;
engine.street = await loadStreet({ low: engine.quality === 'low', time: engine.clock });
const city = buildCity(engine, layout);
await engine.mats.ready;
engine.surroundings(0, 9, 24);
const views = [
  [
    [-20, 1.8, 62],
    [-36, 3, 36],
  ],
  [
    [10, 2, 90],
    [0, 6, 40],
  ],
  [
    [-60, 60, 120],
    [0, 20, 0],
  ],
  [
    [100, 1.7, 80],
    [105, 4, 105],
  ],
  [
    [0, 160, 260],
    [0, 0, 0],
  ],
];
let cur = Number(q.get('v') || 0);
window.view = (n) => {
  cur = n;
  const [p, t] = views[n];
  engine.camera.position.set(...p);
  engine.camera.lookAt(...t);
  engine.shadowFocus({ x: p[0], y: 0, z: p[2] });
  window.renderOnce();
};
window.renderOnce = (n = 3) => {
  for (let i = 0; i < n; i++) {
    city.update(0.4, engine.camera.position);
    engine.render(1 / 60);
  }
  const s = engine.stats();
  document.getElementById('s').textContent =
    `calls ${s.calls}  tris ${(s.tris / 1e6).toFixed(2)}M  ${engine.quality}`;
};
window.engine = engine;
window.city = city;
window.view(cur);
setTimeout(() => window.renderOnce(5), 500);
