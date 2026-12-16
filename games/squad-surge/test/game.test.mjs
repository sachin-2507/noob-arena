// Whole missions, headless: four bot heroes against the real sim on the real city. Each must be won.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayout } from '../public/js/city-layout.js';
import { createSim, decodeSnap } from '../public/js/sim.js';
import { createHero } from '../public/js/hero.js';
import { MISSIONS } from '../public/js/data.js';
import { runMission } from './run-mission.mjs';

const layout = createLayout(1);

for (const m of MISSIONS) {
  test(`four bots win "${m.name}"`, { timeout: 120000 }, () => {
    const r = runMission(m.id);
    const info = `${m.id}: ${r.outcome ? r.outcome.type : 'timeout'} in ${r.time.toFixed(0)} s, kills ${r.kills}, downs ${r.downs}, phase ${r.sim.state.phase}, obj "${r.sim.state.objective.text}"`;
    console.log(info);
    assert.equal(r.outcome && r.outcome.type, 'won', info);
  });
}

test('snapshot round-trips through decode and load', () => {
  const sim = createSim({ missionId: 'nightfall', seed: 3, layout, heroCount: 2 });
  const h = createHero({ id: 'a', heroId: 'volt', pos: { ...sim.state.area.heroSpawns[0] } });
  for (let i = 0; i < 200; i++) sim.step(1 / 20, [h]);
  const snap = sim.snapshot();
  const json = JSON.parse(JSON.stringify(snap));
  const d = decodeSnap(json);
  assert.ok(d.enemies.length > 0);
  const sim2 = createSim({ missionId: 'nightfall', seed: 3, layout, heroCount: 2 });
  sim2.load(json);
  assert.equal(sim2.views().length, d.enemies.length);
  assert.equal(sim2.state.phase, d.phase);
});
