// The wheel of poses with a small white figure for each, and the pictures of the body types.
import { BODY_TYPES, POSES, POSE_PAGE } from './logic.js';
import { Avatar } from './avatar.js';
import { uni } from './scene.js';

const $ = (id) => document.getElementById(id);
const PAGES = Math.ceil((POSES.length - 1) / POSE_PAGE);
const SLOTS = POSE_PAGE + 1; // the lowest one is the X: stand up again

/** Small pictures of the white body, taken with the game's own renderer. */
export function figures(game, list, side = 132) {
  const { renderer } = game;
  const scene = new THREE.Scene();
  scene.environment = game.scene.environment;
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  const stage = game.stage('start');
  stage.use();
  const dim = uni.uDim.value;
  const ratio = renderer.getPixelRatio();
  const size = renderer.getSize(new THREE.Vector2());
  const auto = renderer.autoClear;
  renderer.setPixelRatio(1);
  renderer.setSize(side, side, false);
  renderer.autoClear = true;
  const at = [10.4, 0, 9.4];
  const out = list.map(({ type = 'standard', pose = 0 }) => {
    const a = new Avatar({ type });
    a.pose = pose;
    a.pos = at;
    a.yaw = 0.45;
    a.update(1);
    scene.add(a.root);
    const pts = a.points(4).map((q) => q.p);
    const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i])));
    const hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i])));
    const mid = lo.map((v, i) => (v + hi[i]) / 2);
    const big = Math.max(...hi.map((v, i) => v - lo[i]), 1.05);
    cam.position.set(mid[0], mid[1] + big * 0.5, mid[2] + big * 2.55);
    cam.lookAt(...mid);
    renderer.render(scene, cam);
    const c = document.createElement('canvas');
    c.width = c.height = side;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(renderer.domElement, 0, 0, side, side);
    // black around the figure becomes see-through
    const img = g.getImageData(0, 0, side, side);
    for (let i = 0; i < img.data.length; i += 4)
      img.data[i + 3] = Math.min(255, Math.max(img.data[i], img.data[i + 1], img.data[i + 2]) * 6);
    g.putImageData(img, 0, 0);
    a.dispose();
    return c;
  });
  renderer.setPixelRatio(ratio);
  renderer.setSize(size.x, size.y);
  renderer.autoClear = auto;
  uni.uDim.value = dim;
  game.drawn?.use();
  return out;
}

export class PoseWheel {
  /** done(index) is called with the pose that was picked. */
  constructor(game, done) {
    this.game = game;
    this.done = done;
    this.page = 0;
    this.open = false;
    this.at = -1;
    this.pics = null;
    $('posePrev').onclick = () => this.turn(-1);
    $('poseNext').onclick = () => this.turn(1);
    $('poses').addEventListener('pointerdown', (e) => {
      if (e.target === $('poses')) this.hide();
    });
  }

  show() {
    if (this.open) return;
    this.pics ||= figures(
      this.game,
      POSES.map((_, i) => ({ pose: i })),
    );
    this.open = true;
    this.at = -1;
    this.x = 0;
    this.y = 0;
    $('poses').hidden = false;
    this.fill();
  }
  hide() {
    this.open = false;
    $('poses').hidden = true;
  }
  /** Let go of the key: what is lit up is taken. */
  release() {
    if (!this.open) return;
    const i = this.index(this.at);
    this.hide();
    if (i >= 0) this.done(i);
  }
  /** Which pose sits in a slot: -1 none. */
  index(slot) {
    if (slot < 0) return -1;
    if (slot === 0) return 0;
    const i = this.page * POSE_PAGE + slot;
    return i < POSES.length ? i : -1;
  }
  turn(step) {
    this.page = (this.page + step + PAGES) % PAGES;
    this.fill();
  }

  fill() {
    const box = $('poseSlots');
    box.replaceChildren(
      ...Array.from({ length: SLOTS }, (_, k) => {
        const i = this.index(k);
        const b = document.createElement('button');
        const a = Math.PI / 2 + (k / SLOTS) * Math.PI * 2;
        b.style.left = `${50 + Math.cos(a) * 38.5}%`;
        b.style.top = `${50 + Math.sin(a) * 38.5}%`;
        b.setAttribute('aria-label', i > 0 ? POSES[i].name : 'Stand up');
        if (k === 0) b.textContent = '✕';
        else if (i > 0) b.append(this.pics[i]);
        else b.hidden = true;
        b.onpointerenter = (e) => e.pointerType === 'mouse' && this.point(k);
        b.onclick = () => {
          this.point(k);
          this.release();
        };
        return b;
      }),
    );
    $('posePage').textContent = `${this.page + 1} / ${PAGES}`;
    this.point(this.at);
  }
  point(k) {
    this.at = k;
    [...$('poseSlots').children].forEach((b, i) => b.classList.toggle('on', i === k));
    const i = this.index(k);
    $('poseName').textContent = i > 0 ? POSES[i].name : i === 0 ? 'Stand up' : 'Choose a pose';
  }
  /** The locked mouse (or a stick) moves a point; its direction picks. */
  aim(dx, dy) {
    this.x += dx;
    this.y += dy;
    const l = Math.hypot(this.x, this.y);
    if (l > 90) {
      this.x *= 90 / l;
      this.y *= 90 / l;
    }
    if (l < 26) return this.point(-1);
    this.stick(this.x, this.y);
  }
  stick(x, y) {
    const a = (Math.atan2(y, x) - Math.PI / 2 + Math.PI * 4) % (Math.PI * 2);
    const k = Math.round((a / (Math.PI * 2)) * SLOTS) % SLOTS;
    if (k !== this.at) this.point(k);
  }
}

export const bodyPictures = (game) =>
  figures(
    game,
    BODY_TYPES.map((t) => ({ type: t.id })),
    160,
  );
