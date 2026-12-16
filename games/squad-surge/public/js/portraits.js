// Hero portraits for the menus: each hero's real 3D model rendered once in a small studio (key, fill
// and a rim light in the hero's colour) to a transparent PNG. Uses its own short-lived WebGL context so
// the game's renderer, post chain and city are untouched.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HEROES } from './data.js';
import { createHero } from './hero.js';
import { createHeroModel } from './hero-models.js';

let cache = null;

/** Resolves to { heroId: dataURL }. Safe to call more than once; renders only the first time. */
export function makePortraits(engine, ids = ['volt', 'bulwark', 'gravia', 'morph']) {
  if (cache) return cache;
  cache = new Promise((resolve) => {
    // give the menu a frame to appear before the one-off shader compile
    setTimeout(() => {
      const out = {};
      let r;
      try {
        const W = 360;
        const H = 440;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
        r.setPixelRatio(1);
        r.setSize(W, H, false);
        r.toneMapping = THREE.AgXToneMapping;
        r.toneMappingExposure = 1.25;
        r.setClearColor(0x000000, 0);
        const pm = new THREE.PMREMGenerator(r);
        const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
        const scene = new THREE.Scene();
        scene.environment = env;
        scene.environmentIntensity = 0.55;
        const key = new THREE.DirectionalLight(0xfff1e0, 2.6);
        key.position.set(-2, 3, -3);
        const fill = new THREE.DirectionalLight(0x9fb8ff, 0.6);
        fill.position.set(3, 1, -2);
        const rim = new THREE.DirectionalLight(0xffffff, 4);
        rim.position.set(1.5, 2.5, 3);
        scene.add(key, fill, rim);
        const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 50);
        for (const id of ids) {
          const h = createHero({ id: 'portrait-' + id, heroId: id, pos: { x: 0, y: 0, z: 0 } });
          h.yaw = 0.35;
          h.anim = 'idle';
          const m = createHeroModel(engine, id);
          for (let i = 0; i < 30; i++) {
            h.animT = (h.animT || 0) + 1 / 30;
            m.update(h, 1 / 30);
          }
          rim.color.set(HEROES[id].color);
          scene.add(m.root);
          const tall = id === 'bulwark' ? 1.06 : 1;
          cam.position.set(-0.6, 1.62 * tall, -3.9);
          cam.lookAt(0, 1.22 * tall, 0);
          r.render(scene, cam);
          out[id] = canvas.toDataURL('image/png');
          scene.remove(m.root);
          m.dispose();
        }
        env.dispose();
        pm.dispose();
      } catch (e) {
        console.warn('portraits failed', e);
      }
      if (r) {
        r.dispose();
        r.forceContextLoss();
      }
      resolve(out);
    }, 60);
  });
  return cache;
}
