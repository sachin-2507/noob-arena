// Plays a whole mission headless: bot heroes against the real sim on the real city (tests, balancing).
import { createLayout } from '../public/js/city-layout.js';
import { createSim, decodeSnap } from '../public/js/sim.js';
import { createBotBrain } from '../public/js/bots.js';
import { createHero, stepHero, damageHero, applyAlly, creditKill } from '../public/js/hero.js';

const layout = createLayout(1);
const assert = {
  ok: (v, m) => {
    if (!v) throw new Error(m);
  },
};

export function runMission(
  missionId,
  { seed = 7, heroIds = ['volt', 'bulwark', 'gravia', 'morph'], maxTime = 600, dt = 1 / 30 } = {},
) {
  const sim = createSim({ missionId, seed, layout, heroCount: heroIds.length });
  const area = sim.state.area;
  const heroes = heroIds.map((h, i) => {
    const sp = area.heroSpawns[i % area.heroSpawns.length];
    const hero = createHero({
      id: 'p' + i,
      heroId: h,
      bot: true,
      pos: { x: sp.x, y: layout.groundAt(sp.x, sp.z), z: sp.z },
    });
    hero.yaw = sp.yaw || 0;
    return hero;
  });
  const brains = heroes.map((h, i) => createBotBrain(h, { seed: seed + i }));
  const byId = new Map(heroes.map((h) => [h.id, h]));
  const counts = {};
  let t = 0;
  let downs = 0;
  let outcome = null;
  while (t < maxTime && !outcome) {
    const views = sim.views();
    const st = sim.state;
    const snap = decodeSnap(sim.snapshot());
    for (let i = 0; i < heroes.length; i++) {
      const h = heroes[i];
      const input = brains[i].think({
        dt,
        heroes,
        enemies: views,
        layout,
        objective: snap.objective,
        boss: snap.boss,
      });
      const wasDown = h.down;
      stepHero(h, input, dt, {
        layout,
        enemies: views,
        heroes,
        time: t,
        respawn: area.heroSpawns[i % area.heroSpawns.length],
        emit: (ev) => {
          counts[ev.type + ':' + (ev.kind || ev.power || '')] =
            (counts[ev.type + ':' + (ev.kind || ev.power || '')] || 0) + 1;
          if (ev.type === 'ally') {
            const target = byId.get(ev.heroId);
            if (target) applyAlly(target, ev);
          } else if (ev.type !== 'fx') sim.applyEvent(ev);
        },
      });
      if (!wasDown && h.down) downs++;
    }
    for (const ev of sim.step(dt, heroes)) {
      counts[ev.type] = (counts[ev.type] || 0) + 1;
      if (ev.type === 'dmgHero') {
        counts['dmgFrom:' + ev.from] = (counts['dmgFrom:' + ev.from] || 0) + ev.dmg;
        const h = byId.get(ev.heroId);
        if (h) {
          const was = h.down;
          damageHero(h, ev.dmg, { knock: ev.knock, from: ev.pos });
          if (!was && h.down) downs++;
        }
      } else if (ev.type === 'death' && ev.by && byId.get(ev.by)) creditKill(byId.get(ev.by));
      else if (ev.type === 'won' || ev.type === 'lost') outcome = ev;
    }
    for (const h of heroes) {
      assert.ok(
        Number.isFinite(h.pos.x) && Number.isFinite(h.pos.y) && Number.isFinite(h.pos.z),
        'hero position stays finite',
      );
    }
    t += dt;
    void st;
  }
  return { outcome, time: t, downs, kills: sim.state.kills, counts, heroes, sim };
}
