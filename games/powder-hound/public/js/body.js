// Between the riding (game.js) and the drawing (rider.js): how the body goes with what the board does, the track it
// leaves and the snow it throws.
import { clamp, damp, lerp, sm } from './noise.js';
import { POSES, POSE_KEYS, STAND, ease, mix } from './pose.js';
import { wrap } from './game.js';

const MIRROR = { hz: -1, yaw: -1, roll: -1, sYaw: -1, sRoll: -1, nYaw: -1, nRoll: -1, bone: -1 };
/** The same pose with the other foot in front. */
function mirror(out, a) {
  for (const k of POSE_KEYS) out[k] = a[k] * (MIRROR[k] || 1);
  out.lx = a.rx;
  out.ly = a.ry;
  out.lz = -a.rz;
  out.rx = a.lx;
  out.ry = a.ly;
  out.rz = -a.lz;
  out.lg = a.rg;
  out.rg = a.lg;
  out.lgx = a.rgx;
  out.lgz = -a.rgz;
  out.rgx = a.lgx;
  out.rgz = -a.lgz;
  out.kneeL = a.kneeR;
  out.kneeR = a.kneeL;
  return out;
}

export function makeBody(W, r, fig, who = 0) {
  const now = { ...STAND };
  const goal = { ...STAND };
  const flip = { ...STAND };
  const tmp = { ...STAND };
  let side = r.side;
  let lean = 0;
  let sway = 0;
  let bob = 0;
  let press = 0; // knees taking up the bumps
  let dust = 0.35;
  let wasY = 0;
  let rise = 0;
  const N = new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  const q = new THREE.Quaternion();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  const Z = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  const hips = new THREE.Vector3();
  const g = { dx: 0, dz: 0, ice: 0 };
  const mid = new THREE.Vector3();
  const axis = new THREE.Vector3();
  return {
    pos,
    rot,
    hips,
    fig,
    now,
    get lean() {
      return lean;
    },
    /** t: seconds; quiet: no spray and no track (menus). */
    update(dt, t, { quiet = false, cheer = false, still = false } = {}) {
      const v = r.speed;
      // the same stance, or the other foot first: swap at once, both look alike from the board's side
      if (side !== r.side) {
        mirror(flip, now);
        Object.assign(now, flip);
        side = r.side;
      }
      // ---- which pose
      const toe = r.edge * r.side; // + over the toes, - over the heels
      const k = Math.abs(toe);
      let rate = 9;
      if (still) Object.assign(goal, cheer ? POSES.cheer : POSES.stand);
      else if (r.down > 0) {
        const up = sm(0.55, 0.1, r.down);
        mix(goal, r.downT < 0.55 || v > 4 ? POSES.flail : POSES.sit, POSES.load, up);
        rate = 8;
      } else if (r.air) {
        if (r.grab) Object.assign(goal, POSES[r.grab]);
        else if (Math.abs(r.flipV) > 1.6 || Math.abs(r.spinV) > 5) Object.assign(goal, POSES.ball);
        else {
          mix(goal, POSES.pop, POSES.air, sm(0.06, 0.4, r.airT));
          // reaching for the snow
          mix(goal, goal, POSES.ride, 0.55 * sm(0.4, 0.05, r.left || 0));
        }
        if (Math.abs(r.spinV) > 1 && !r.grab) goal.sYaw += clamp(r.spinV * r.side * -0.07, -0.5, 0.5);
        rate = r.grab ? 11 : 8;
      } else {
        const fast = sm(9, 27, v);
        mix(goal, POSES.stand, POSES.ride, sm(1, 9, v));
        if (r.tucking) mix(goal, goal, POSES.tuck, 1 - 0.8 * k);
        mix(goal, goal, toe > 0 ? POSES.toe : POSES.heel, k * (0.45 + 0.55 * fast));
        if (r.braking && v > 2) mix(goal, goal, POSES.brake, 0.9);
        if (r.load > 0) mix(goal, goal, POSES.load, sm(0, 0.35, r.load));
        if (r.squash > 0.05) mix(goal, goal, POSES.land, clamp(r.squash * 1.5));
        rate = r.squash > 0.3 ? 22 : 9;
        // alive: small corrections all the time
        goal.ly += 0.05 * Math.sin(t * 2.3 + who) + 0.03 * Math.sin(t * 5.1);
        goal.ry += 0.05 * Math.sin(t * 2.7 + 2 + who) + 0.03 * Math.sin(t * 4.3);
        goal.sRoll += 0.04 * Math.sin(t * 1.9 + who);
      }
      if (r.side < 0) mirror(tmp, goal);
      ease(now, r.side < 0 ? tmp : goal, rate, dt);
      // ---- the ground's bumps go into the knees, not into the head
      const y = r.y;
      const want = (y - wasY) / Math.max(dt, 1e-3);
      if (Math.abs(want) < 60) rise = damp(rise, want, 7, dt);
      wasY = y;
      press = damp(press, r.air ? 0 : clamp((want - rise) * 0.02, -0.12, 0.14), 14, dt);
      bob = damp(
        bob,
        r.air ? 0 : 0.014 * sm(6, 24, v) * Math.sin(t * 21) + 0.02 * Math.sin(t * 6.3) * sm(4, 16, v),
        20,
        dt,
      );

      // ---- the board: on the slope, or free in the air
      if (r.air || (r.down > 0 && v > 4)) {
        N.lerp(n.set(0, 1, 0), 1 - Math.exp(-2.2 * dt)).normalize();
        if (r.air && r.left < 0.4) {
          W.M.ground(r.x + r.vx * r.left, r.z + r.vz * r.left, g);
          N.lerp(n.set(-g.dx, 1, -g.dz).normalize(), 1 - Math.exp(-9 * dt)).normalize();
        }
      } else N.lerp(n.set(-r.tiltX, 1, -r.tiltZ).normalize(), 1 - Math.exp(-18 * dt)).normalize();
      const f = r.yaw + (r.air ? r.spin : 0);
      Z.set(-Math.sin(f), 0, Math.cos(f)); // the tail
      Z.addScaledVector(N, -Z.dot(N)).normalize();
      X.crossVectors(N, Z);
      rot.setFromRotationMatrix(mat.makeBasis(X, N, Z));
      pos.set(r.x, r.y, r.z);
      // ---- leaning: the whole rider tips over the edge that cuts
      const lim = r.air ? 0 : clamp(r.edge * (0.32 + 0.72 * sm(6, 26, v)), -0.98, 0.98);
      lean = damp(lean, r.down > 0 ? 0 : lim, 11, dt);
      const a = lean * r.side;
      if (Math.abs(a) > 0.001) {
        const e = Math.sign(a) * 0.128;
        q.setFromAxisAngle(axis.set(0, 0, 1), -a);
        // (turning about the edge, not about the middle)
        n.set(e, 0, 0)
          .sub(axis.set(e, 0, 0).applyQuaternion(q))
          .applyQuaternion(rot);
        pos.add(n);
        rot.multiply(q);
      }
      // ---- turning over in the air, about the hips
      const over = r.air ? r.flip : 0;
      const roll = r.down > 0 ? r.roll : 0;
      if (Math.abs(over) + Math.abs(roll) > 0.001) {
        mid.set(0, 0.75, 0).applyQuaternion(rot).add(pos);
        // forward over the way it flies, whichever way the board points by now
        const way = Math.atan2(r.vx, -r.vz);
        axis.set(Math.cos(way), 0, Math.sin(way));
        q.setFromAxisAngle(axis, -(over + roll));
        pos.sub(mid).applyQuaternion(q).add(mid);
        rot.premultiply(q);
        if (roll) pos.y += 0.25 * Math.abs(Math.sin(r.roll * 0.5)) * sm(0, 0.4, r.down);
      }
      // deep snow: the board runs a little under the surface
      if (!r.air && r.down <= 0) pos.addScaledVector(N, (r.ice > 0.4 ? 0.004 : -0.035) * sm(0, 5, v));
      Object.assign(tmp, now);
      tmp.hy = clamp(now.hy - press + bob - r.squash * 0.1, 0.2, 0.92);
      sway = damp(sway, clamp(r.slip * 0.02, -0.14, 0.14), 6, dt);
      tmp.hx += sway * r.side;
      fig.pose(tmp, pos, rot);
      hips.copy(fig.B.pos[0]);
      // ---- cloth in the wind, snow on the trousers
      fig.u.uFlap.value = still ? 0.05 : clamp(v / 26) * 1.1 + 0.06;
      const dirty = r.down > 0 ? 1.15 : 0.42 + 0.35 * sm(0.3, 1, k) * sm(8, 20, v);
      dust = damp(dust, dirty, dirty > dust ? 1.4 : 0.12, dt);
      fig.u.uDust.value = dust;
      fig.u.uGone.value = r.ghost > 0 && who ? 0.35 : 0;

      if (quiet || dt <= 0) return;
      // ---- the track, and the snow that flies from the edge
      const [vx, vz] = [r.vx, r.vz];
      const bite = clamp(0.3 * k + Math.abs(r.slip) * 0.1 + (r.braking ? 0.7 : 0));
      const soft = 1 - r.ice;
      if (W.land) {
        const deep = r.down > 0 ? 0.13 : lerp(0.075, 0.2, clamp(k * 0.8 + r.squash)) * lerp(1, 0.09, r.ice);
        const wide =
          r.down > 0
            ? 0.34
            : lerp(
                0.17,
                0.15 + Math.abs(Math.sin(wrap(r.yaw - Math.atan2(vx, -vz)))) * 0.5,
                clamp(bite * 1.4),
              ) * lerp(1, 0.35, r.ice);
        W.land.mark(
          who,
          r.x,
          r.z,
          vx,
          vz,
          deep,
          wide,
          -Math.sign(r.edge) * k,
          !r.air || r.y - W.M.ground(r.x, r.z) < 0.08,
        );
      }
      if (r.air || r.down > 0) {
        if (r.down > 0 && v > 2) W.spray.carve(r.x, r.y, r.z, vx, 0, vz, 0, 0, clamp(v / 14) * 0.9, dt);
        return;
      }
      const amt = clamp((v - 3) / 17) * (0.14 + 1.5 * sm(0.12, 0.72, bite + k * 0.35)) * lerp(1, 0.28, r.ice);
      if (amt > 0.02 && v > 2.5) {
        // thrown to the outside of the turn, from the back of the edge
        const o = r.edge !== 0 ? -Math.sign(r.edge) : 1;
        const way = Math.atan2(vx, -vz);
        const [ox, oz] = [Math.cos(way) * o, Math.sin(way) * o];
        const e = 0.14 * -o;
        const b = 0.35;
        W.spray.carve(
          r.x + Math.cos(way) * e - Math.sin(way) * b,
          r.y,
          r.z + Math.sin(way) * e + Math.cos(way) * b,
          vx,
          r.vy,
          vz,
          ox * (0.25 + k),
          oz * (0.25 + k),
          amt * (who ? 0.6 : 1),
          dt,
        );
      }
      void soft;
    },
    /** Things that happened, in snow. */
    react(e) {
      if (e.type === 'land')
        W.spray.burst(r.x, r.y, r.z, r.vx, r.vy, r.vz, clamp(e.into / 9) * (r.ice > 0.5 ? 0.3 : 1));
      else if (e.type === 'bail') W.spray.burst(r.x, r.y, r.z, r.vx, 0, r.vz, 1.2);
      else if (e.type === 'thud') W.spray.burst(r.x, r.y, r.z, r.vx, 0, r.vz, 0.8);
      else if (e.type === 'off' && e.popped) W.spray.burst(r.x, r.y, r.z, r.vx, r.vy, r.vz, 0.12);
      else if (e.type === 'brush') W.spray.shed(e.x, e.y, e.z, e.h, 1);
      else if (e.type === 'knock' && e.tree) W.spray.shed(e.tree.x, e.tree.y, e.tree.z, e.tree.h, 2.4);
    },
  };
}
