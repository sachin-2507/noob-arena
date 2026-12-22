/* The heroes' heads: faces and hair from the people of our other games (human.js), cut off at the neck. */
/* global THREE, HUMAN */
window.HEAD = (look, { tall = 0.247, at = [0, 1.578, 0], cut = -0.12 } = {}) => {
  const P = HUMAN.make({ ...HUMAN.look(look.body === 'f'), ...look });
  P.root.updateMatrixWorld(true);
  const bones = P.skeleton.bones;
  const g = P.mesh.geometry;
  const { position: p, normal: n, color: c, aK, skinIndex: si, skinWeight: sw } = g.attributes;
  const inv = P.headC.matrixWorld.clone().invert().multiply(P.root.matrixWorld);
  const own = (v) => {
    let [b, w] = [0, -1];
    for (let i = 0; i < 4; i++)
      if (sw.array[v * 4 + i] > w) [b, w] = [si.array[v * 4 + i], sw.array[v * 4 + i]];
    return bones[b];
  };
  const v = new THREE.Vector3();
  const spot = (i) => v.fromBufferAttribute(p, i).applyMatrix4(inv);
  const mine = [];
  for (let i = 0; i < p.count; i++) {
    const b = own(i);
    mine.push(
      b === P.headC || b === P.eyes || (spot(i).y > cut && Math.hypot(v.x, v.z) < 0.09 && v.y < 0.02),
    );
  }
  const [lo, hi] = [new THREE.Vector3(9, 9, 9), new THREE.Vector3(-9, -9, -9)];
  const out = { pos: [], nor: [], col: [], k: [], idx: [] };
  const to = new Map();
  const I = g.index.array;
  for (let i = 0; i < I.length; i += 3) {
    if (!(mine[I[i]] && mine[I[i + 1]] && mine[I[i + 2]])) continue;
    for (let j = 0; j < 3; j++) {
      const q = I[i + j];
      if (!to.has(q)) {
        to.set(q, out.pos.length / 3);
        spot(q);
        lo.min(v);
        hi.max(v);
        out.pos.push(v.x, v.y, v.z);
        out.nor.push(n.getX(q), n.getY(q), n.getZ(q));
        out.col.push(c.getX(q), c.getY(q), c.getZ(q));
        out.k.push(Math.round(aK.getX(q)));
      }
      out.idx.push(to.get(q));
    }
  }
  return { ...out, lo, hi, tall, at };
};
