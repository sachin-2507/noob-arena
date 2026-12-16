/* Balloon types and abilities: names, damage, cooldowns, colours. */

/* ================= balloon + ability defs ================= */
const BT = {
  water: { n: 'Water', c: 0x2ea7ff, r: 0.17, dmg: 24, spl: 8, rad: 1.9, push: 3.5, drops: 42 },
  jelly: { n: 'Jelly', c: 0x7be33a, r: 0.19, dmg: 20, spl: 7, rad: 2.3, push: 4, drops: 46, bounce: 3 },
  frost: { n: 'Frost', c: 0xa9f0ff, r: 0.17, dmg: 16, spl: 6, rad: 2.5, push: 2, drops: 40 },
  cluster: { n: 'Cluster', c: 0xff4fa3, r: 0.21, dmg: 16, spl: 8, rad: 2.2, push: 4, drops: 34 },
  mega: { n: 'Mega', c: 0xffc21a, r: 0.42, dmg: 60, spl: 40, rad: 5.2, push: 13, drops: 170 },
  mini: { n: 'Mini', c: 0xff86c6, r: 0.11, dmg: 12, spl: 5, rad: 1.6, push: 3, drops: 18 },
};
const TYPES = ['water', 'jelly', 'frost', 'cluster', 'mega'],
  MAXA = { jelly: 24, frost: 20, cluster: 16, mega: 4 };
const DECALC = {
  water: 0x16324a,
  jelly: 0x6fe03a,
  frost: 0xe8fbff,
  cluster: 0xff5fae,
  mega: 0xffcc33,
  mini: 0xff7fc0,
};
const bMats = {};
for (const k in BT)
  bMats[k] = new THREE.MeshPhysicalMaterial({
    color: BT[k].c,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: k === 'jelly' ? 0.93 : 0.86,
    emissive: k === 'frost' ? 0x2a7a90 : k === 'mega' ? 0x553300 : 0x000000,
    envMapIntensity: 1.3,
  });
const bGeo = new THREE.SphereGeometry(1, 22, 16);
/* Merge indexed geometries (position, normal, uv) into one. */
function mergeIdx(parts) {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  let base = 0;
  for (const q of parts) {
    const P = q.attributes.position,
      N = q.attributes.normal,
      U = q.attributes.uv;
    for (let k = 0; k < P.count; k++) {
      pos.push(P.getX(k), P.getY(k), P.getZ(k));
      nor.push(N.getX(k), N.getY(k), N.getZ(k));
      uv.push(U.getX(k), U.getY(k));
    }
    for (let k = 0; k < q.index.count; k++) idx.push(q.index.getX(k) + base);
    base += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}
/* A water balloon as it really looks: a full round body drawing in to a narrow neck, the rolled ring of the
   tied knot and a little tail of latex below it, all one mesh (the knot used to be a second mesh per balloon). */
const balloonGeo = (() => {
  const body = new THREE.SphereGeometry(1, 22, 16);
  const P = body.attributes.position;
  for (let k = 0; k < P.count; k++) {
    const y = P.getY(k);
    if (y >= 0) continue;
    const t = -y,
      r = 1 - 0.8 * t ** 5; // the neck draws in only near the bottom, the body stays round
    P.setXYZ(k, P.getX(k) * r, y * (1 + 0.1 * t * t), P.getZ(k) * r);
  }
  body.computeVertexNormals();
  return mergeIdx([
    body,
    new THREE.TorusGeometry(0.1, 0.05, 6, 12).rotateX(Math.PI / 2).translate(0, -1.1, 0),
    new THREE.ConeGeometry(0.085, 0.2, 8).rotateX(Math.PI).translate(0, -1.24, 0),
  ]);
})();
const AB = {
  geyser: { n: 'Geyser Jump', cd: 6, c: '#3ad1ff', d: 'Blast yourself sky-high' },
  shield: { n: 'Bubble Shield', cd: 13, c: '#d4f4ff', d: 'Blocks every splash for 5s' },
  tidal: { n: 'Tidal Wave', cd: 11, c: '#3b8bff', d: 'Wash away everyone ahead' },
  whirl: { n: 'Whirlpool', cd: 13, c: '#2fd1b8', d: 'Drop a vortex at your aim' },
  rain: { n: 'Storm Cloud', cd: 14, c: '#9aa8c8', d: 'Rain on the spot you aim at' },
  slowmo: { n: 'Hydro Time', cd: 20, c: '#ffb700', d: 'Slow the world for 4.5s' },
};
const RAR = ['#dfe3e8', '#3aa0ff', '#b45cff', '#ffb700'];
