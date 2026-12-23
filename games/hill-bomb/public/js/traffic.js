// The cars on the road: long-roofed station wagons with racks, boards on top, plates and a driver. A handful of
// finished cars is built once per road and handed out to whatever the simulation has driving near the player.
import { sm } from './road.js';
import { blob } from './fx.js';
/* global REAL, CARS */

const PI = Math.PI;
CARS.SIZES.wagon = { body: 'suv', len: 4.86, wid: 1.82, hgt: 1.46, wr: 0.325 };

/* The shared car builder has no estate: this is its tallest body with the cabin's front moved back over a long bonnet.
   (Below the windows nothing moves, so the wheels stay in their arches.) */
{
  const { len, hgt } = CARS.SIZES.wagon;
  const parts = CARS.parts('wagon');
  for (const k of ['paint', 'cabin', 'side', 'shield', 'trim']) {
    const p = parts[k].attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getZ(i) / len;
      const up = sm(0.57, 0.64, p.getY(i) / hgt);
      if (up) p.setZ(i, (u - 0.115 * up * sm(-0.12, 0.16, u) * sm(0.45, 0.3, u)) * len);
    }
    p.needsUpdate = true;
  }
}

const KINDS = [
  { paint: '#6d3323', load: 'boards', plate: '4VTL701' },
  { paint: '#83878a', load: 'rack', plate: '2KRN918' },
  { paint: '#b9ae93', load: 'boards', plate: '7DSK032' },
  { paint: '#39505c', load: 'bags', plate: '1HBM214' },
  { paint: '#3f4a35', load: 'rack', plate: '5LNG660' },
];

let plates = null;
function plateMat() {
  if (plates) return plates;
  const map = REAL.canvas(256, 640, (g, w, h) => {
    const row = h / 5;
    KINDS.forEach((k, i) => {
      const y = i * row;
      g.fillStyle = '#efeee8';
      g.fillRect(0, y, w, row);
      g.strokeStyle = '#8c8f94';
      g.lineWidth = 5;
      g.strokeRect(5, y + 5, w - 10, row - 10);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#b3322a';
      g.font = 'italic 700 22px Georgia, serif';
      g.fillText('West Coast', w / 2, y + 25);
      g.fillStyle = '#22315c';
      g.font = '700 58px "Arial Narrow", Arial, sans-serif';
      g.fillText(k.plate, w / 2, y + 76, w - 34);
    });
  });
  plates = REAL.patch(new THREE.MeshStandardMaterial({ map, roughness: 0.5, vertexColors: true }), {});
  return plates;
}
const plateGeo = (i) => {
  const g = new THREE.PlaneGeometry(0.31, 0.155);
  const uv = g.attributes.uv;
  for (let n = 0; n < uv.count; n++) uv.setY(n, 1 - (i + 1 - uv.getY(n)) / 5);
  return g;
};
let board = null;
function surfboard() {
  if (board) return board;
  // a long outline, thin, its nose lifted, a dark stringer down the middle
  const g = new THREE.SphereGeometry(1, 20, 24);
  g.rotateX(PI / 2);
  const p = g.attributes.position;
  const c = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const wide =
      Math.pow(Math.max(0, 1 - Math.abs(z) ** 2.6), 0.62) /
      Math.max(0.05, Math.sqrt(1 - Math.min(0.9999, z * z)));
    p.setXYZ(i, x * 0.27 * wide, y * 0.04 + Math.max(0, z) ** 3 * 0.12, z * 1.32);
    const s = Math.abs(x * wide) < 0.03 ? 0.25 : Math.abs(z - 0.42) < 0.05 ? 0.55 : 1;
    c.push(s, s, s);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return (board = g);
}

function build(k, i) {
  const { M } = CARS;
  const d = CARS.SIZES.wagon;
  const b = new REAL.Batch();
  const { roof } = CARS.add(b, 'wagon', 0, 0, 0, 0, { color: k.paint, lights: true, wheels: false });
  const W = d.wid / 2;
  const top = roof + 0.02;
  // rails along the roof and bars across
  for (const s of [-1, 1]) {
    b.box(M.trim, s * (W - 0.3), top + 0.05, -0.72, 0.035, 0.03, 2.3, '#b9bcc0');
    for (const z of [-1.75, -0.72, 0.3])
      b.box(M.trim, s * (W - 0.3), top + 0.015, z, 0.03, 0.07, 0.07, '#8b8f93');
  }
  for (const z of [-1.5, -0.75, 0.1]) b.box(M.trim, 0, top + 0.075, z, d.wid - 0.52, 0.022, 0.045, '#9da1a5');
  if (k.load === 'boards') {
    b.geo(M.trim, surfboard(), i ? '#d8dcd6' : '#e8dcbd', -0.27, top + 0.13, -0.62, 0.03);
    b.geo(M.trim, surfboard(), i ? '#c8573a' : '#6f9fa6', 0.27, top + 0.13, -0.8, -0.04, 0, 0, 0.92);
    for (const z of [-1.4, 0]) b.box(M.trim, 0, top + 0.18, z, 1.12, 0.012, 0.045, '#23262a');
  } else if (k.load === 'bags') {
    for (const [x, z, w, h, l, c] of [
      [-0.25, -0.2, 0.6, 0.28, 0.8, '#5a4a34'],
      [0.32, -0.3, 0.44, 0.22, 0.7, '#3b4a55'],
      [0.02, -1.2, 0.98, 0.26, 0.72, '#6d6a60'],
    ])
      b.box(M.trim, x, top + 0.09 + h / 2, z, w, h, l, c);
  }
  const pl = plateGeo(i);
  b.geo(plateMat(), pl, '#ffffff', 0, 0.47, d.len / 2 + 0.1);
  b.geo(plateMat(), pl, '#ffffff', 0, 0.62, -d.len / 2 - 0.075, PI);
  // somebody at the wheel
  b.ball(M.trim, 0.36, 1.13, 0.22, 0.105, '#a9785a', 12);
  b.geo(
    M.trim,
    new THREE.SphereGeometry(1, 12, 8).scale(0.115, 0.1, 0.12),
    ['#2a1c14', '#8a8580', '#c39a57', '#4a2a18', '#15130f'][i],
    0.36,
    1.175,
    0.2,
  );
  b.geo(
    M.trim,
    new THREE.SphereGeometry(1, 12, 8).scale(0.21, 0.26, 0.13),
    ['#7a8a6a', '#a4433a', '#41566b', '#b9a06a', '#d9d5c9'][i],
    0.36,
    0.85,
    0.17,
  );
  const body = b.build({ cast: true });
  const w = new REAL.Batch();
  w.geo(M.trim, CARS.parts('wagon').wheel, '#ffffff');
  return { body, wheel: w.build({ cast: true }), d };
}

/** Yields while it builds. Returns { sync(cars, road, dt), get(id), dispose() }. */
export function* makeTraffic(scene) {
  const kits = [];
  for (let i = 0; i < KINDS.length; i++) {
    kits.push(build(KINDS[i], i));
    yield i / KINDS.length;
  }
  const free = KINDS.map(() => []);
  const live = new Map();
  const all = [];
  const make = (i) => {
    const { body, wheel, d } = kits[i];
    const root = new THREE.Group();
    root.add(body.clone());
    const wheels = CARS.wheelSpots(d).map(([x, y, z], n) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.rotation.order = 'YXZ';
      g.add(wheel.clone());
      g.userData.front = n < 2;
      root.add(g);
      return g;
    });
    const under = blob(2.3, 5.4, 0.62);
    under.position.y = 0.02;
    root.add(under);
    scene.add(root);
    const c = { root, wheels, i, roll: 0 };
    all.push(c);
    return c;
  };
  // (two of each ready, so nothing has to be made while riding)
  for (let i = 0; i < KINDS.length; i++)
    for (let n = 0; n < 2; n++) {
      const c = make(i);
      c.root.visible = false;
      free[i].push(c);
    }
  const m = new THREE.Matrix4();
  return {
    live,
    all,
    sync(cars, road, dt) {
      for (const [id, c] of live)
        if (!cars.some((o) => o.id === id)) {
          c.root.visible = false;
          free[c.i].push(c);
          live.delete(id);
        }
      for (const o of cars) {
        let c = live.get(o.id);
        if (!c) {
          const i = o.look % KINDS.length;
          c = free[i].pop() || make(i);
          live.set(o.id, c);
          c.root.visible = true;
        }
        frame(road, o.s, o.d, m, o.dir < 0);
        c.root.matrixAutoUpdate = false;
        c.root.matrix.copy(m);
        c.root.matrixWorldNeedsUpdate = true;
        c.roll = (c.roll + (o.v * dt) / kits[c.i].d.wr) % (PI * 2);
        const turn = road.k(o.s + 2 * o.dir) * 2.9 * o.dir;
        for (const w of c.wheels) w.rotation.set(c.roll, w.userData.front ? turn : 0, 0);
      }
    },
    root: (id) => live.get(id)?.root,
    dispose() {
      for (const c of all) c.root.removeFromParent();
      for (const k of kits)
        for (const g of [k.body, k.wheel]) g.traverse((o) => o.geometry && o.geometry.dispose());
    },
  };
}

const a = new THREE.Vector3();
const b0 = new THREE.Vector3();
const f = new THREE.Vector3();
const r0 = new THREE.Vector3();
const u = new THREE.Vector3();
/** Stands something on the road at (s, d), its +z along it (or back up it). */
export function frame(road, s, d, out, back = false) {
  road.pos(s + 0.5, d, a);
  road.pos(s - 0.5, d, b0);
  f.subVectors(a, b0).normalize();
  road.pos(s, d - 0.5, a);
  road.pos(s, d + 0.5, b0);
  r0.subVectors(a, b0).normalize(); // to the left: +x for somebody looking along +z
  if (back) {
    f.negate();
    r0.negate();
  }
  u.crossVectors(f, r0).normalize();
  r0.crossVectors(u, f);
  out.makeBasis(r0, u, f);
  road.pos(s, d, a);
  out.setPosition(a);
  return out;
}
