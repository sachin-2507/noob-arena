// Builds a mountain quickly: its rows are shared out over the processor's cores.
import { FAR, NEAR, makeMountain } from './mountain.js';

const team = [];
export async function buildFast(def, tell = () => {}) {
  const M = makeMountain(def);
  const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
  const jobs = [];
  for (let j = 0; j < NEAR.NS; j += 160) jobs.push({ near: [j, Math.min(NEAR.NS, j + 160)] });
  for (let j = 0; j < FAR.NS; j += 125) jobs.push({ far: [j, Math.min(FAR.NS, j + 125)] });
  const all = jobs.length;
  let done = 0;
  try {
    while (team.length < n)
      team.push(new Worker(new URL('./mountain-worker.js', import.meta.url), { type: 'module' }));
    await Promise.all(
      team.map(
        (w) =>
          new Promise((ok, bad) => {
            const next = () => {
              const job = jobs.shift();
              if (!job) return ok();
              w.postMessage({ def, ...job });
            };
            w.onerror = (e) => bad(e);
            w.onmessage = ({ data }) => {
              if (data.near) {
                M.H.set(data.h, data.near[0] * NEAR.NX);
                M.ICE.set(data.ice, data.near[0] * NEAR.NX);
              } else M.FH.set(data.h, data.far[0] * FAR.NX);
              tell(++done / (all + 1));
              next();
            };
            next();
          }),
      ),
    );
    M.plant();
    M.done = 1e9;
  } catch (e) {
    // (a browser without module workers: here, in slices, so that the page stays alive)
    team.length = 0;
    const N = makeMountain(def);
    for (let k = 0; (k = N.step(14)) < 1;) {
      tell(k);
      await new Promise((r) => setTimeout(r));
    }
    return N;
  }
  return M;
}
