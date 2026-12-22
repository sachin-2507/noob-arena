// Third-person camera: over the right shoulder, smooth follow, tighter when aiming, wider when
// sprinting or flying, pulls in instead of clipping through buildings, plus FOV kick and shake.

import * as THREE from 'three';
import { clamp, damp, aimDir } from './vec.js';
import { PROP_TYPES } from './city-layout.js';

// props big enough to block the view (a lamp post or a hydrant should not yank the camera in)
const blocksView = (type) => {
  const t = PROP_TYPES[type];
  return !!t && t.h >= 1.4 && t.w * t.d >= 4;
};

export function createCameraRig(engine, layout) {
  const cam = engine.camera;
  const pivot = new THREE.Vector3();
  const look = new THREE.Vector3();
  let distNow = 4.2;
  let sideNow = 0.75;
  let fovNow = 62;
  let pull = 99; // collision-limited distance, eases back out
  let inited = false;

  const rig = {
    yaw: 0,
    pitch: 0,
    layout,
    update(
      dt,
      {
        target,
        yaw,
        pitch,
        aiming = false,
        sprinting = false,
        flying = false,
        heroHeight = 1.85,
        big = false,
        down = false,
      },
    ) {
      rig.yaw = yaw;
      rig.pitch = clamp(pitch, -1.1, 1.2);
      const wantDist = (aiming ? 2.9 : sprinting || flying ? 5.6 : 4.3) * (big ? 1.35 : 1) + (down ? 0.6 : 0);
      const wantSide = aiming ? 0.85 : 0.7;
      distNow = damp(distNow, wantDist, 6, dt);
      sideNow = damp(sideNow, wantSide, 6, dt);
      fovNow = damp(fovNow, aiming ? 54 : sprinting ? 70 : flying ? 72 : 62, 5, dt);
      if (Math.abs(cam.fov - fovNow) > 0.01) {
        cam.fov = fovNow;
        cam.updateProjectionMatrix();
      }
      // the pivot lags the hero a little for weight, but never more than a step
      const ty = target.y + heroHeight * (down ? 0.35 : 0.88) * (big ? 1.3 : 1);
      if (!inited) {
        pivot.set(target.x, ty, target.z);
        inited = true;
      }
      pivot.x = damp(pivot.x, target.x, 18, dt);
      pivot.y = damp(pivot.y, ty, 10, dt);
      pivot.z = damp(pivot.z, target.z, 18, dt);

      // orbit: behind (opposite of aim) and to the right
      const d = aimDir(yaw, rig.pitch);
      const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
      const shoulder = { x: pivot.x + right.x * sideNow, y: pivot.y, z: pivot.z + right.z * sideNow };
      // collision: raycast from the shoulder back to the wanted spot
      const back = { x: -d.x, y: -d.y, z: -d.z };
      let allowed = distNow;
      const layout = rig.layout;
      if (layout) {
        let hit = layout.raycast(shoulder, back, distNow + 0.4, { props: false, solids: true });
        const ph = layout.raycast(shoulder, back, distNow + 0.4, { props: true });
        if (ph && ph.propId != null && (!hit || ph.dist < hit.dist)) {
          const p = layout.props.find((x) => x.id === ph.propId);
          if (p && blocksView(p.type)) hit = ph;
        }
        if (hit) allowed = Math.max(0.6, hit.dist - 0.35);
        // also keep the shoulder itself out of walls
      }
      pull = allowed < pull ? allowed : damp(pull, allowed, 3, dt);
      const dist = Math.min(distNow, pull);
      let cx = shoulder.x + back.x * dist;
      let cy = shoulder.y + back.y * dist;
      let cz = shoulder.z + back.z * dist;
      if (rig.layout) cy = Math.max(cy, rig.layout.groundAt(cx, cz) + 0.35);
      const sh = engine.fx.shakeOffset();
      cam.position.set(cx + right.x * sh.x, cy + sh.y, cz + right.z * sh.x);
      look.set(shoulder.x + d.x * 30, shoulder.y + d.y * 30, shoulder.z + d.z * 30);
      cam.lookAt(look);
      if (sh.roll) cam.rotateZ(sh.roll);
    },
    forward() {
      return aimDir(rig.yaw, rig.pitch);
    },
    /** World point under the crosshair (what aimed powers should hit). */
    aimPoint(maxDist = 80) {
      const o = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
      const v = new THREE.Vector3();
      cam.getWorldDirection(v);
      const d = { x: v.x, y: v.y, z: v.z };
      const hit = rig.layout && rig.layout.raycast(o, d, maxDist, { props: true });
      const t = hit ? hit.dist : maxDist;
      return { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t };
    },
    snap() {
      inited = false;
      pull = 99;
    },
  };
  return rig;
}
