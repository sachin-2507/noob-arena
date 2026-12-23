/* global THREE, REAL */
// The sack of flour in the practice yard: stitched, stencilled, and it takes everything without a word. It has the few
// functions of an Actor that the game uses.
const { min, max, sin, cos, exp, PI } = Math;

function label() {
  return REAL.canvas(256, 256, (g, W) => {
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(120, 52, 34, 0.86)';
    g.textAlign = 'center';
    g.font = '700 58px Georgia, serif';
    g.fillText('FLOUR', 128, 176);
    g.font = '700 30px Georgia, serif';
    g.fillText('50 lb', 128, 218);
    // somebody has drawn a face on it
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(40, 28, 24, 0.9)';
    for (const x of [92, 164]) {
      g.beginPath();
      g.moveTo(x - 12, 58);
      g.lineTo(x + 12, 82);
      g.moveTo(x + 12, 58);
      g.lineTo(x - 12, 82);
      g.stroke();
    }
    g.beginPath();
    g.arc(128, 134, 26, PI * 1.15, PI * 1.85);
    g.stroke();
  });
}
let parts = null;
function make() {
  if (parts) return parts;
  const p = [[0.001, 0], [0.3, 0.01], [0.42, 0.1], [0.46, 0.34], [0.44, 0.72], [0.38, 1.04], [0.24, 1.24], [0.1, 1.33], [0.13, 1.4], [0.24, 1.52], [0.2, 1.54], [0.001, 1.42]].map(([x, y]) => new THREE.Vector2(x, y)); // prettier-ignore
  const curve = new THREE.SplineCurve(p.slice(1, 9)).getPoints(26);
  const g = new THREE.LatheGeometry([p[0], ...curve, ...p.slice(9)], 40);
  // lumps and folds
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const [x, y, z] = [a.getX(i), a.getY(i), a.getZ(i)];
    const t = Math.atan2(z, x);
    const k =
      1 +
      0.035 * sin(t * 3 + y * 5) +
      0.02 * sin(t * 7 - y * 9) +
      (y > 1.15 ? 0.1 * sin(t * 11) : 0) +
      0.12 * max(0, cos(t - PI / 4 - PI / 2)) * 0;
    a.setXYZ(i, x * k, y, z * k * 0.86);
  }
  g.computeVertexNormals();
  parts = { g, tie: new THREE.TorusGeometry(0.115, 0.028, 8, 24).rotateX(PI / 2) };
  return parts;
}
export class Sack {
  constructor() {
    const { g, tie } = make();
    this.wrap = new THREE.Group();
    this.root = new THREE.Group();
    this.wrap.add(this.root);
    const m = REAL.mat('fabric', { macro: 0.12, tile: 0.5, color: '#e6d6b4' });
    this.mat = m.clone();
    this.mat.onBeforeCompile = m.onBeforeCompile;
    this.mat.customProgramCacheKey = m.customProgramCacheKey;
    const body = new THREE.Mesh(g, this.mat);
    body.castShadow = body.receiveShadow = true;
    const t = new THREE.Mesh(tie, new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.9 }));
    t.position.y = 1.35;
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.475, 0.66, 20, 1, true, -0.72, 1.44), new THREE.MeshStandardMaterial({ map: label(), transparent: true, roughness: 0.9, depthWrite: false })); // prettier-ignore
    f.position.y = 0.66;
    f.scale.set(1.045, 1, 0.92);
    this.root.add(body, t, f);
    this.own = [f.geometry, f.material.map, f.material, t.material, this.mat];
    this.wob = this.wv = this.sq = this.sv = this.roll = this.flash = this.trail = this.land = 0;
    this.up = 0;
    this.face = 1;
  }
  hit(v) {
    this.wv += 5 + v * 0.5;
    this.sv -= 4 + v * 0.16;
    this.flash = 1;
  }
  jumped() {}
  tick(dt, b) {
    if (b.stop > 0) dt *= 0.1;
    this.face = b.vx > 0.5 ? -1 : b.vx < -0.5 ? 1 : this.face;
    if (b.ground && this.up < -7) this.sv += this.up * 0.35;
    this.up = b.ground ? 0 : b.vy;
    // it wobbles and squashes like a spring
    this.wv += (-150 * this.wob - 7 * this.wv) * dt;
    this.wob += this.wv * dt;
    this.sv += (-210 * this.sq - 11 * this.sv) * dt;
    this.sq = max(-0.4, min(0.4, this.sq + this.sv * dt));
    if (b.stun > 0 && b.tumble) this.roll += (b.vx > 0 ? -1 : 1) * dt * 12;
    else this.roll += (Math.round(this.roll / (2 * PI)) * 2 * PI - this.roll) * min(1, dt * 12);
    const a = this.roll + this.wob * 0.05 * -this.face;
    this.wrap.rotation.z = a;
    this.wrap.position.set(b.x + sin(a) * 0.7, b.y + (1 - cos(a)) * 0.7, 0);
    this.root.rotation.y = 0.3;
    this.root.scale.set(1 - this.sq * 0.5, 1 + this.sq, 1 - this.sq * 0.5);
    this.flash *= exp(-dt * 9);
    this.mat.emissive.setRGB(1, 0.86, 0.7).multiplyScalar(this.flash * 0.5 + (this.safe ? 0.15 : 0));
  }
  dispose() {
    for (const x of this.own) x.dispose?.();
    this.wrap.parent?.remove(this.wrap);
  }
}
