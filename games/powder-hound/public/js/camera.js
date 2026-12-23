// The eye behind the rider: it hangs back, swings into the turns, looks where the ride goes and never goes under snow.
import { clamp, damp, lerp, sm } from './noise.js';

export function makeCamera(cam, M) {
  const p = new THREE.Vector3(); // where it is
  const look = new THREE.Vector3();
  const s = { way: 0, dist: 6.5, up: 2.1, fov: 50, roll: 0, shake: 0, y: 0, kick: 0 };
  const to = new THREE.Vector3();
  let set = false;
  return {
    s,
    cut: () => (set = false),
    shake: (k) => (s.shake = Math.min(1, Math.max(s.shake, k))),
    /** r: the rider's state, body: where the hips are now. */
    follow(r, body, dt, t, { back = 1 } = {}) {
      const tall = cam.aspect < 1;
      const v = r.speed;
      const way = v > 1.5 ? Math.atan2(r.vx, -r.vz) : r.yaw + (r.side < 0 ? Math.PI : 0);
      if (!set) s.way = way * 0.7;
      let d = way * 0.86 - s.way;
      d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
      s.way += d * (1 - Math.exp(-dt * (r.air ? 1.6 : 3.4)));
      const high = r.air ? clamp((body.y - 1 - M.ground(r.x, r.z)) / 6) : 0;
      s.dist = damp(s.dist, (tall ? 5.6 : 4.3) * back + v * 0.012 + high * 1.6 + r.boost * 0.7, 2.6, dt);
      s.up = damp(s.up, (tall ? 1.75 : 1.32) + high * 0.8 + Math.max(0, 8 - v) * 0.02, 2.4, dt);
      s.fov = damp(s.fov, (tall ? 62 : 48) + sm(8, 38, v) * 9 + r.boost * 6, 2.6, dt);
      const [sx, sz] = [Math.sin(s.way), -Math.cos(s.way)];
      to.set(body.x - sx * s.dist, 0, body.z - sz * s.dist);
      // down the hill the eye stands higher than the rider: it follows the slope behind them, softly
      const g = M.ground(to.x, to.z);
      const want = Math.max(g + 0.75, lerp(body.y + s.up, g + s.up + 0.95, r.air ? 0.12 : 0.36));
      if (!set) {
        p.set(to.x, want, to.z);
        look.set(body.x, body.y, body.z);
      }
      p.x = damp(p.x, to.x, 16, dt);
      p.z = damp(p.z, to.z, 16, dt);
      p.y = Math.max(g + 0.6, damp(p.y, want, r.air ? 5 : 9, dt));
      to.set(body.x + sx * 1.5, body.y + (tall ? 0.5 : 0.62), body.z + sz * 1.5);
      if (set) {
        look.x = damp(look.x, to.x, 13, dt);
        look.y = damp(look.y, to.y, 9, dt);
        look.z = damp(look.z, to.z, 13, dt);
        // (never left behind by a fast rider)
        look.x += clamp(to.x - look.x - 1.6, 0, 9) + clamp(to.x - look.x + 1.6, -9, 0);
        look.z += clamp(to.z - look.z - 1.6, 0, 9) + clamp(to.z - look.z + 1.6, -9, 0);
      } else look.copy(to);
      set = true;
      s.shake = damp(s.shake, 0, 3.4, dt);
      const q = s.shake * 0.16 + sm(18, 40, v) * 0.0075 * (r.air ? 0.2 : 1) + r.boost * 0.008;
      cam.position.copy(p);
      cam.position.x += q * Math.sin(t * 43) * 0.7;
      cam.position.y += q * Math.sin(t * 57 + 1);
      cam.lookAt(look);
      s.roll = damp(s.roll, r.air ? 0 : -r.edge * 0.05 * sm(5, 20, v), 3.2, dt);
      cam.rotateZ(s.roll);
      if (Math.abs(cam.fov - s.fov) > 0.01) {
        cam.fov = s.fov;
        cam.updateProjectionMatrix();
      }
      return cam;
    },
  };
}
