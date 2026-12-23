// Makes every file in public/assets. `node bake/all.mjs rocks rider` makes only those; CORES=6 uses fewer cores.
const want = process.argv.slice(2);
const all = {
  rocks: async () => (await import('./rocks.mjs')).bakeRocks(),
  range: async () => (await import('./range.mjs')).bakeRange(),
  clouds: async () => (await import('./range.mjs')).bakeClouds(),
  rider: async () => (await import('./rider.mjs')).bakeRider(),
  needles: async () => (await import('./needles.mjs')).bakeNeedles(),
};
for (const [k, f] of Object.entries(all))
  if (!want.length || want.includes(k)) {
    console.time(k);
    await f();
    console.timeEnd(k);
  }
