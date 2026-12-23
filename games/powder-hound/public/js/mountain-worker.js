// Works out some rows of a mountain on another processor core (see buildFast in build.js).
import { FAR, NEAR, makeMountain } from './mountain.js';

let M = null;
let id = '';
onmessage = ({ data: { def, near, far, job } }) => {
  if (id !== def.id) M = makeMountain(def);
  id = def.id;
  if (near) {
    M.fill(...near);
    const [a, b] = near;
    const h = M.H.slice(a * NEAR.NX, b * NEAR.NX);
    const ice = M.ICE.slice(a * NEAR.NX, b * NEAR.NX);
    postMessage({ job, near, h, ice }, [h.buffer, ice.buffer]);
  } else {
    M.fillFar(...far);
    const h = M.FH.slice(far[0] * FAR.NX, far[1] * FAR.NX);
    postMessage({ job, far, h }, [h.buffer]);
  }
};
