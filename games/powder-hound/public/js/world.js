// Everything you see, put together: one renderer, one mountain at a time, the riders on it, and the picture finished.
import { buildFast } from './build.js';
import { load } from './files.js';
import { layLand, makeLand } from './land.js';
import { LOOKS, U, setLook } from './light.js';
import { makePainter } from './paint.js';
import { makePost } from './post.js';
import { makeRiders } from './rider.js';
import { makeRocks } from './rocks.js';
import { makeShadow } from './shadow.js';
import { makeSky } from './sky.js';
import { makeSpray } from './spray.js';
import { makeTrees } from './trees.js';

/** From a small phone to a big screen. px: dots of the picture at most (millions). */
export const LEVELS = [
  { px: 0.5, msaa: 0, shadow: 1024, reach: 20, spray: 0.45, near: 20, mid: 70, cells: 64 },
  { px: 0.75, msaa: 2, shadow: 1024, reach: 22, spray: 0.65, near: 26, mid: 84, cells: 64 },
  { px: 1.1, msaa: 4, shadow: 1536, reach: 24, spray: 0.85, near: 27, mid: 94, cells: 96 },
  { px: 1.9, msaa: 4, shadow: 2048, reach: 26, spray: 1, near: 32, mid: 108, cells: 96 },
  { px: 3.7, msaa: 4, shadow: 3072, reach: 30, spray: 1, near: 46, mid: 130, cells: 96 },
];

export async function makeWorld(canvas, { tell = () => {}, level = 3 } = {}) {
  const R = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
  });
  R.autoClear = false;
  R.debug.checkShaderErrors = location.hostname === 'localhost';
  R.setPixelRatio(1);
  let Q = LEVELS[level];
  const pic = (n) =>
    new Promise((ok, bad) =>
      new THREE.TextureLoader().load(`assets/${n}`, ok, undefined, () => bad(new Error(n))),
    );
  let got = 0;
  const step = (p) => p.then((v) => (tell((++got / 7) * 0.5), v));
  const [range, edge, far, clouds, needle, rockFiles, riderFiles] = await Promise.all(
    [
      pic('range.webp'),
      pic('range-edge.webp'),
      pic('range-far.webp'),
      pic('clouds.webp'),
      pic('needles.webp'),
      load('assets/rocks.bin'),
      load('assets/rider.bin'),
    ].map(step),
  );
  const P = makePainter(R);
  U.uSnowT.value = P.surface('snow', 1024, 24);
  U.uRockT.value = P.surface('rock', 1024, 11);
  U.uNoiseT.value = P.noise(512);
  const iceT = P.surface('ice', 1024, 4);
  const sky = makeSky({ range, edge, far, clouds });
  const post = makePost(R);
  post.main.samples = Q.msaa;
  const shadow = makeShadow(R, { size: Q.shadow, reach: Q.reach });
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = true;
  scene.add(sky.mesh);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.14, 9000);
  const W = {
    R,
    P,
    sky,
    post,
    shadow,
    scene,
    cam,
    U,
    M: null,
    lay: null,
    land: null,
    trees: null,
    rocks: null,
    spray: null,
    riders: null,
    look: null,
    level,
  };

  const clearStage = () => {
    if (!W.M) return;
    for (const r of [...cast]) W.drop(r);
    for (const k of ['land', 'trees', 'rocks', 'spray']) {
      scene.remove(...(W[k].meshes || [W[k].mesh]));
      if (W[k].casts) shadow.scene.remove(...W[k].casts);
      W[k].dispose();
    }
    W.riders.dispose();
    W.lay.dispose();
    W.M = null;
  };
  const cast = [];
  /** Builds a run and its light. */
  W.stage = async (run, say = () => {}) => {
    clearStage();
    const look = LOOKS[run.look];
    W.look = look;
    setLook(look);
    sky.look(look);
    post.F.exposure.value = look.exposure;
    const M = await buildFast(run, (k) => say(k * 0.6));
    const breathe = () => new Promise((ok) => setTimeout(ok));
    W.M = M;
    W.lay = layLand(P, M);
    say(0.7);
    await breathe();
    plant();
    say(0.85);
    await breathe();
    W.rocks = makeRocks(M, W.lay, rockFiles);
    W.riders = makeRiders(W.lay, riderFiles);
    W.spray = makeSpray(P, W.lay, M);
    W.spray.share = Q.spray;
    W.spray.flakes = look.flakes;
    scene.add(...W.rocks.meshes, ...W.spray.meshes);
    shadow.scene.add(...W.rocks.casts);
    say(0.95);
    await breathe();
    return M;
  };
  const plant = () => {
    W.land = makeLand(P, W.lay, { cells: Q.cells, step: Q.cells < 90 ? 0.3 : 0.22 });
    W.land.own.uIceT.value = iceT;
    W.trees = makeTrees(P, R, W.M, W.lay, needle, { near: Q.near, mid: Q.mid });
    scene.add(W.land.mesh, ...W.trees.meshes);
    shadow.scene.add(...W.trees.casts);
  };
  W.join = (kit, o) => {
    const r = W.riders.make(kit, o);
    cast.push(r);
    scene.add(...r.meshes);
    shadow.scene.add(r.cast);
    return r;
  };
  W.drop = (r) => {
    cast.splice(cast.indexOf(r), 1);
    scene.remove(...r.meshes);
    shadow.scene.remove(r.cast);
    r.dispose();
  };
  /** Another level of quality, while riding: only what costs much is changed. */
  W.quality = (l) => {
    W.level = level = Math.max(0, Math.min(LEVELS.length - 1, l));
    Q = LEVELS[level];
    post.setSamples(Q.msaa);
    shadow.make(Q.shadow, Q.reach);
    if (W.spray) W.spray.share = Q.spray;
    if (W.trees) W.trees.reach(Q.near, Q.mid);
    size = '';
    W.size();
  };
  let size = '';
  W.size = () => {
    const [w, h] = [canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight];
    const k = Math.min(devicePixelRatio || 1, Math.sqrt((Q.px * 1e6) / (w * h)));
    const now = [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))];
    if (size === now.join()) return;
    size = now.join();
    R.setSize(...now, false);
    post.size(...now);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const f = new THREE.Vector3();
  const view = { x: 0, z: 0, w: 0 }; // which way the eye looks over the ground, and how wide
  const at = new THREE.Vector3();
  /** One picture. focus: where the rider is; o: { time, dt, speed, rays, fade, down } */
  W.draw = (focus, o = {}) => {
    W.size();
    cam.updateMatrixWorld();
    U.uTime.value = o.time || 0;
    U.uCam.value.copy(cam.position);
    cam.getWorldDirection(f);
    // the sharp shadows lie round the rider and a good way ahead
    at.set(focus.x + f.x * Q.reach * 0.55, 0, focus.z + f.z * Q.reach * 0.55);
    at.y = W.M.ground(at.x, at.z);
    const box = shadow.aim(at);
    const flat = Math.hypot(f.x, f.z) || 1;
    view.x = f.x / flat;
    view.z = f.z / flat;
    view.w = (Math.tan((cam.fov * Math.PI) / 360) * Math.max(cam.aspect, 1) * 1.12) / Math.max(0.5, flat);
    W.trees.update(cam.position, view, box);
    W.rocks.update(cam.position, view, box);
    shadow.draw();
    W.spray.look(focus);
    W.land.update(cam, focus.x + f.x * 5, focus.z + f.z * 5);
    sky.update(cam, Math.max(0, Math.min(1, -cam.position.z / W.M.L)));
    R.setRenderTarget(post.main);
    R.setClearColor(0, 0);
    R.clear();
    R.render(scene, cam);
    post.F.time.value = o.time || 0;
    post.finish(cam, U.uSunDir.value, {
      rays: W.look.rays * (o.rays ?? 1),
      speed: o.speed || 0,
      fade: o.fade || 0,
    });
    R.setRenderTarget(null);
  };
  W.size();
  tell(0.5);
  return W;
}
