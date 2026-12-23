// The sharp shadows round the rider: everything near is drawn once more, as the sun sees it.
import { U } from './light.js';

export function makeShadow(renderer, { size = 2048, reach = 26 } = {}) {
  let t = null;
  const scene = new THREE.Scene();
  const cam = new THREE.Camera(); // (never used: the casting materials carry their own matrix)
  const [X, Y, Z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const c = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const DEEP = 260;
  let tall = 0;
  const make = (s, r) => {
    if (t) {
      t.depthTexture.dispose();
      t.dispose();
    }
    size = s;
    reach = r;
    tall = 0.58;
    const h = Math.round(size * tall);
    t = new THREE.WebGLRenderTarget(size, h, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    t.depthTexture = new THREE.DepthTexture(size, h, THREE.UnsignedIntType);
    t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
    U.uShMap.value = t.depthTexture;
  };
  make(size, reach);
  return {
    scene,
    make,
    /** Aims at a point; returns a test for what could throw a shadow into the square. */
    aim(at) {
      Z.copy(U.uSunDir.value);
      X.crossVectors(UP, Z).normalize();
      Y.crossVectors(Z, X);
      const px = (reach * 2) / size;
      c.copy(at);
      const [a, b] = [Math.round(c.dot(X) / px) * px, Math.round(c.dot(Y) / px) * px];
      const d = c.dot(Z);
      const H = reach * tall;
      U.uShM.value.set(
        X.x / reach,
        X.y / reach,
        X.z / reach,
        -a / reach,
        Y.x / H,
        Y.y / H,
        Y.z / H,
        -b / H,
        -Z.x / DEEP,
        -Z.y / DEEP,
        -Z.z / DEEP,
        d / DEEP,
        0,
        0,
        0,
        1,
      );
      U.uShK.value.set(1 / size, at.x, at.z, reach);
      return (x, y, z, r) =>
        Math.abs(x * X.x + y * X.y + z * X.z - a) < reach + r &&
        Math.abs(x * Y.x + y * Y.y + z * Y.z - b) < H + r &&
        Math.abs(x * Z.x + y * Z.y + z * Z.z - d) < DEEP;
    },
    draw() {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(t);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      renderer.autoClear = auto;
    },
    dispose() {
      t.depthTexture.dispose();
      t.dispose();
    },
  };
}
