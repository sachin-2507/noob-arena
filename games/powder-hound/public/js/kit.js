// What riders wear, and the pictures on their boards. Colours as you would pick them on a screen.
const c = (hex) => new THREE.Color(hex); // (three turns them into linear light)

/** jacket, shoulders and hood, trousers, pack, helmet, lens, straps and trim, gloves, boots, board, board base, line on it */
export const KITS = {
  hound: {
    name: 'Red Hound',
    in: [
      '#a3160d',
      '#cf4d10',
      '#232d3b',
      '#101214',
      '#d6d8da',
      '#ff8a3a',
      '#e0a84a',
      '#17181a',
      '#1c1d20',
      '#22272b',
      '#c5281c',
      '#f2ead8',
    ],
  },
  glacier: {
    name: 'Glacier',
    in: [
      '#1d6f86',
      '#e6ecee',
      '#2b2e33',
      '#3a4046',
      '#15181b',
      '#5fd2ff',
      '#ff6a3c',
      '#202326',
      '#2d3034',
      '#e8eef0',
      '#13495c',
      '#ffffff',
    ],
  },
  moss: {
    name: 'Timberline',
    in: [
      '#4a5a34',
      '#c98a3c',
      '#5b4636',
      '#2a261f',
      '#b85c2c',
      '#ffc46a',
      '#d9c9a4',
      '#33291f',
      '#3b2d21',
      '#6a4a30',
      '#263d2c',
      '#e6d7b0',
    ],
  },
  night: {
    name: 'Night Shift',
    in: [
      '#1b1d22',
      '#c42a22',
      '#111316',
      '#0d0e10',
      '#1a1b1e',
      '#ff4a36',
      '#c42a22',
      '#0e0f11',
      '#121316',
      '#0f1012',
      '#c42a22',
      '#f4f4f4',
    ],
  },
  ivory: {
    name: 'Whiteout',
    in: [
      '#d9d6cd',
      '#b9b2a4',
      '#6d6a63',
      '#2e2e2e',
      '#efeee9',
      '#c8d4da',
      '#c4412c',
      '#2a2a2a',
      '#d0ccc2',
      '#d8d4c8',
      '#1f1f21',
      '#c4412c',
    ],
  },
  coral: {
    name: 'Coral Reef',
    in: [
      '#e0563f',
      '#1e8c8a',
      '#e3ddcf',
      '#1f4a52',
      '#1e8c8a',
      '#ffd0a8',
      '#f6efe2',
      '#1e3a40',
      '#e9e2d4',
      '#f0e8d8',
      '#e0563f',
      '#103c42',
    ],
  },
  camo: {
    name: 'Backcountry',
    in: [
      '#6b6248',
      '#3a3f2c',
      '#2f3327',
      '#1c1d17',
      '#474a38',
      '#e09a4a',
      '#e07a2c',
      '#1f1f1a',
      '#2c2a22',
      '#3d3f30',
      '#e07a2c',
      '#1c1d17',
    ],
  },
  gold: {
    name: 'Summit Gold',
    in: [
      '#c7912e',
      '#1a1a1c',
      '#1f2024',
      '#1a1a1c',
      '#c7912e',
      '#ffd27a',
      '#f1e6c8',
      '#141416',
      '#1a1a1c',
      '#141416',
      '#c7912e',
      '#f8f0dc',
    ],
  },
};
export const palette = (id) =>
  (KITS[id] || KITS.hound).in.map((h) => c(h)).map((q) => new THREE.Vector3(q.r, q.g, q.b));

/** One picture for a board: the top on the left half, the base on the right. White where the trim colour goes. */
export function boardPicture() {
  const [W, H] = [512, 1024];
  const v = document.createElement('canvas');
  v.width = W;
  v.height = H;
  const x = v.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, W, H);
  const hound = (cx, cy, s, turn) => {
    // a hound's head in profile, running
    x.save();
    x.translate(cx, cy);
    x.rotate(turn);
    x.scale(s, s);
    x.beginPath();
    x.moveTo(-46, 34);
    x.quadraticCurveTo(-34, 2, -16, -14);
    x.lineTo(-40, -40);
    x.quadraticCurveTo(-14, -44, 4, -26);
    x.quadraticCurveTo(20, -24, 30, -10);
    x.lineTo(62, 2);
    x.quadraticCurveTo(66, 10, 58, 15);
    x.lineTo(34, 18);
    x.quadraticCurveTo(26, 24, 40, 27);
    x.lineTo(22, 34);
    x.quadraticCurveTo(4, 30, -4, 44);
    x.lineTo(-20, 36);
    x.lineTo(-28, 48);
    x.closePath();
    x.fill();
    x.globalCompositeOperation = 'destination-out';
    x.beginPath();
    x.ellipse(16, -7, 5, 3, 0.3, 0, 7);
    x.fill();
    x.restore();
  };
  // top: a ridge line, a stripe, a small head at each end
  x.fillStyle = x.strokeStyle = '#fff';
  x.save();
  x.beginPath();
  x.rect(0, 0, W / 2, H);
  x.clip();
  x.lineWidth = 5;
  for (let k = 0; k < 7; k++) {
    x.globalAlpha = 0.9 - k * 0.12;
    x.beginPath();
    for (let y = 0; y <= H; y += 8) {
      const t = y / H;
      const r = Math.abs(((t * 9 + k * 0.13) % 1) - 0.5) * 60 + Math.abs(((t * 23 + 0.3) % 1) - 0.5) * 22;
      x.lineTo(40 + k * 17 + r, y);
    }
    x.stroke();
  }
  x.globalAlpha = 1;
  hound(128, 92, 0.95, -Math.PI / 2);
  hound(128, H - 92, 0.95, -Math.PI / 2);
  x.restore();
  // base: big letters along it, and the head in the middle
  x.save();
  x.translate(W * 0.75, H / 2);
  x.rotate(-Math.PI / 2);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '900 italic 150px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
  x.fillText('POWDER', -270, 4, 400);
  x.fillText('HOUND', 285, 4, 360);
  x.restore();
  x.fillStyle = '#fff';
  hound(W * 0.75, H / 2 + 5, 1.15, -Math.PI / 2);
  const t = new THREE.CanvasTexture(v);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.flipY = false;
  return t;
}
