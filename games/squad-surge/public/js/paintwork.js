// The sides of shipping containers: painted steel that has crossed a few oceans. Four colours in one picture, a strip
// each: the long side with its line's name and numbers, then the end with its doors.
import * as THREE from 'three';

const LINES = [
  ['MARIS LINE', '#7a2a1e', '#efe3cf', 'MRLU 482116 0'],
  ['NORDHAV', '#1f4468', '#e8eef2', 'NHVU 730255 4'],
  ['GREENWAY', '#3f5c30', '#f0ead2', 'GWYU 118940 7'],
  ['TERRA BOX', '#a2752a', '#2a1c10', 'TRBU 905531 2'],
];
export const STRIPS = LINES.length;
export const SIDE = 0.7; // the long side's share of a strip; the rest is the end with the doors

export function containerPicture(size = 1) {
  const c = document.createElement('canvas');
  const [W, H] = [1024, 256];
  c.width = W * size;
  c.height = H * STRIPS * size;
  const g = c.getContext('2d');
  g.scale(size, size);
  let seed = 4711;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const streak = (x, y, l, w, col, a) => {
    const s = g.createLinearGradient(0, y, 0, y + l);
    s.addColorStop(0, `rgba(${col},${a})`);
    s.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = s;
    g.fillRect(x, y, w, l);
  };
  LINES.forEach(([name, paint, ink, code], i) => {
    g.save();
    g.translate(0, i * H);
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.fillStyle = paint;
    g.fillRect(0, 0, W, H);
    // the sun has bleached it unevenly
    for (let k = 0; k < 70; k++) {
      const [x, y, r] = [R() * W, R() * H, 30 + R() * 90];
      const s = g.createRadialGradient(x, y, 0, x, y, r);
      const col = R() < 0.5 ? '255,235,210' : '10,8,6';
      s.addColorStop(0, `rgba(${col},0.09)`);
      s.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = s;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const L = W * SIDE;
    g.fillStyle = ink;
    g.globalAlpha = 0.88;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = '800 104px Arial, sans-serif';
    g.fillText(name, L * 0.5, H * 0.52, L * 0.8);
    g.font = '700 21px Arial, sans-serif';
    g.textAlign = 'right';
    g.fillText(code, L - 26, 32);
    g.fillText('22G1', L - 26, 56);
    g.textAlign = 'left';
    g.fillText(code, L + 170, 40, 122);
    g.font = '600 10px Arial, sans-serif';
    ['MAX GROSS  30480 KG', 'TARE        2230 KG', 'NET        28250 KG', 'CU. CAP.   33.2 CU.M'].forEach(
      (t, k) => g.fillText(t, L + 172, 74 + k * 14, 118),
    );
    g.globalAlpha = 1;
    // the doors: a seam down the middle, seals round the edge, a plate and a warning
    g.fillStyle = 'rgba(8,8,8,0.8)';
    g.fillRect(L + (W - L) / 2 - 2, 0, 4, H);
    g.fillRect(L, 0, 5, H);
    g.fillRect(W - 5, 0, 5, H);
    g.fillStyle = '#c9b64a';
    g.fillRect(L + 24, 150, 34, 26);
    g.fillStyle = '#22201c';
    g.fillRect(L + 28, 155, 26, 3);
    g.fillRect(L + 28, 162, 20, 3);
    g.fillStyle = '#b9bcbd';
    g.fillRect(L + 88, 152, 30, 20);
    // rust: from the top rail, from scratches, along the foot
    for (let k = 0; k < 90; k++)
      streak(R() * W, 0, 20 + R() * 130, 1 + R() * 4, '70,34,16', 0.25 + R() * 0.4);
    for (let k = 0; k < 46; k++) {
      const [x, y] = [R() * W, R() * H];
      g.fillStyle = `rgba(74,36,18,${0.5 + R() * 0.4})`;
      g.beginPath();
      g.ellipse(x, y, 2 + R() * 8, 1.5 + R() * 5, R() * 3, 0, 7);
      g.fill();
      streak(x - 2, y, 20 + R() * 70, 3 + R() * 3, '78,38,18', 0.5);
    }
    for (let k = 0; k < 30; k++) {
      g.strokeStyle = `rgba(${R() < 0.5 ? '210,205,196' : '30,22,18'},${0.15 + R() * 0.3})`;
      g.lineWidth = 0.6 + R() * 1.4;
      g.beginPath();
      const [x, y] = [R() * W, R() * H];
      g.moveTo(x, y);
      g.lineTo(x + (R() - 0.5) * 150, y + (R() - 0.5) * 24);
      g.stroke();
    }
    for (let k = 0; k < 160; k++) {
      const l = 8 + R() * 46;
      const s = g.createLinearGradient(0, H, 0, H - l);
      s.addColorStop(0, 'rgba(38,28,20,0.6)');
      s.addColorStop(1, 'rgba(38,28,20,0)');
      g.fillStyle = s;
      g.fillRect(R() * W, H - l, 6 + R() * 20, l);
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function picture(w, h, draw) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** One window of a city bus at night, from the street: what is inside, dimmed by tinted glass. */
export const busInside = () =>
  picture(256, 256, (g) => {
    const s = g.createLinearGradient(0, 0, 0, 256);
    s.addColorStop(0, '#7d7a72');
    s.addColorStop(0.3, '#5a5852');
    s.addColorStop(1, '#1b1c1d');
    g.fillStyle = s;
    g.fillRect(0, 0, 256, 256);
    // the far side's windows: the night outside
    for (const x of [6, 134]) {
      g.fillStyle = '#12161c';
      g.beginPath();
      g.roundRect(x, 62, 116, 84, 8);
      g.fill();
      g.fillStyle = 'rgba(255,190,110,0.35)';
      g.fillRect(x + 20, 118, 8, 8);
      g.fillRect(x + 72, 104, 5, 10);
      g.fillStyle = 'rgba(200,225,255,0.12)';
      g.fillRect(x + 8, 66, 34, 76);
    }
    // ceiling, its strip of light, an advert rail
    g.fillStyle = '#8f8d86';
    g.fillRect(0, 0, 256, 34);
    g.fillStyle = '#fffaf0';
    g.fillRect(0, 14, 256, 8);
    g.fillStyle = 'rgba(255,250,235,0.35)';
    g.fillRect(0, 8, 256, 22);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#7a3a30', '#33506a', '#9a8a5a', '#3f5a46'][i];
      g.fillRect(8 + i * 63, 38, 54, 16);
    }
    // handrail with loops, a pole
    g.fillStyle = '#c9a224';
    g.fillRect(0, 60, 256, 4);
    g.fillRect(125, 34, 5, 222);
    for (const x of [40, 82, 170, 214]) {
      g.strokeStyle = '#2a2a2a';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, 64);
      g.lineTo(x, 80);
      g.stroke();
      g.beginPath();
      g.arc(x, 87, 7, 0, 7);
      g.stroke();
    }
    // seats, somebody on one of them
    const head = (x, y, skin, hair, coat) => {
      g.fillStyle = coat;
      g.beginPath();
      g.roundRect(x - 25, y + 17, 50, 80, 16);
      g.fill();
      g.fillStyle = skin;
      g.beginPath();
      g.ellipse(x, y, 12.5, 16, 0, 0, 7);
      g.fill();
      g.fillStyle = hair;
      g.beginPath();
      g.ellipse(x + 2, y - 5, 14.5, 14, 0, Math.PI * 0.86, Math.PI * 2.16);
      g.fill();
    };
    head(66, 142, '#8a5f45', '#15100d', '#2d3a46');
    for (const x of [12, 76, 140, 204]) {
      const c = g.createLinearGradient(x, 0, x + 48, 0);
      c.addColorStop(0, '#22344f');
      c.addColorStop(0.3, '#33507a');
      c.addColorStop(1, '#182538');
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(x, 172, 46, 90, 10);
      g.fill();
      g.fillStyle = 'rgba(220,180,90,0.25)';
      for (let k = 0; k < 9; k++) g.fillRect(x + 5 + ((k * 17) % 36), 182 + k * 8, 5, 3);
      g.fillStyle = '#b8bcc0';
      g.fillRect(x + 6, 168, 34, 4);
    }
    const d = g.createLinearGradient(0, 130, 0, 256);
    d.addColorStop(0, 'rgba(0,0,0,0)');
    d.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = d;
    g.fillRect(0, 130, 256, 126);
  });

/** The face of a truck's or bus's wheel in a circle, and its tread along the foot of the picture. */
export const wheelPicture = () =>
  picture(256, 288, (g) => {
    g.fillStyle = '#141516';
    g.fillRect(0, 0, 256, 288);
    const ring = (r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(128, 128, r, 0, 7);
      g.fill();
    };
    ring(126, '#1a1b1c');
    ring(112, '#222324');
    ring(106, '#191a1b');
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    for (const r of [118, 100, 92]) {
      g.beginPath();
      g.arc(128, 128, r, 0, 7);
      g.stroke();
    }
    const s = g.createLinearGradient(40, 40, 216, 216);
    s.addColorStop(0, '#d5d8da');
    s.addColorStop(0.5, '#8f9497');
    s.addColorStop(1, '#4d5154');
    ring(78, '#0c0d0e');
    ring(75, s);
    ring(66, '#5e6366');
    ring(62, s);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.fillStyle = '#0d0e0f';
      g.beginPath();
      g.ellipse(128 + Math.cos(a) * 50, 128 + Math.sin(a) * 50, 8.5, 6.5, a, 0, 7);
      g.fill();
    }
    ring(36, '#3b3f42');
    ring(34, s);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      g.fillStyle = '#e2e5e7';
      g.beginPath();
      g.arc(128 + Math.cos(a) * 27, 128 + Math.sin(a) * 27, 3.4, 0, 7);
      g.fill();
    }
    ring(15, '#26292b');
    ring(13, '#a4a9ac');
    // brake dust and road dirt
    for (let i = 0; i < 260; i++) {
      const [a, r] = [i * 2.4, 20 + ((i * 37) % 90)];
      g.fillStyle = 'rgba(48,38,28,0.12)';
      g.beginPath();
      g.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 5, 0, 7);
      g.fill();
    }
    for (let x = 0; x < 256; x += 8) {
      g.fillStyle = x % 16 ? '#1d1e1f' : '#0b0c0c';
      g.fillRect(x, 258, 6, 30);
    }
    g.fillStyle = '#060606';
    g.fillRect(0, 266, 256, 2);
    g.fillRect(0, 277, 256, 2);
  });

/** Two axles of wheels, for the picture above. ax: half the track, zs: the axles, r: radius, w: how wide. */
export function truckWheels(ax, zs, r, w) {
  const [pos, nor, uv] = [[], [], []];
  const N = 26;
  for (const z of zs)
    for (const s of [-1, 1]) {
      const face = s * (ax + w / 2);
      // the disc sits a little deeper than the tyre: rings from the rim of the tyre inwards
      const R = [
        [1, 0.05],
        [0.95, 0],
        [0.64, 0],
        [0.58, 0.05],
        [0.28, 0.07],
        [0.26, 0.0],
        [0, 0],
      ];
      for (let i = 0; i < N; i++) {
        const [a, b] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2];
        for (let k = 0; k < R.length - 1; k++) {
          const p = (q, t) => [face - s * q[1], r + Math.sin(t) * r * q[0], z + Math.cos(t) * r * q[0]];
          const m = (q, t) => [
            0.5 + Math.cos(t) * q[0] * 0.49,
            1 - (0.5 + Math.sin(t) * q[0] * 0.49) * (256 / 288),
          ];
          const quad = [
            [R[k], a],
            [R[k], b],
            [R[k + 1], b],
            [R[k], a],
            [R[k + 1], b],
            [R[k + 1], a],
          ];
          if (s > 0) quad.reverse();
          for (const [q, t] of quad) {
            pos.push(...p(q, t));
            nor.push(s, 0, 0);
            uv.push(...m(q, t));
          }
        }
        const strip = [
          [face - s * 0.05, a, 0],
          [face - s * 0.05, b, 0],
          [face - s * w, b, 1],
          [face - s * 0.05, a, 0],
          [face - s * w, b, 1],
          [face - s * w, a, 1],
        ];
        if (s < 0) strip.reverse();
        for (const [x, t, v] of strip) {
          pos.push(x, r + Math.sin(t) * r, z + Math.cos(t) * r);
          nor.push(0, Math.sin(t), Math.cos(t));
          uv.push((t / 6.2832) * 1.0, 0.01 + v * 0.085);
        }
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** The lit poster in a bus stop. */
export const adPicture = () =>
  picture(256, 512, (g) => {
    const s = g.createLinearGradient(0, 0, 0, 512);
    s.addColorStop(0, '#1c2c44');
    s.addColorStop(0.45, '#c8683a');
    s.addColorStop(0.62, '#f0b060');
    s.addColorStop(0.63, '#1a2a38');
    s.addColorStop(1, '#0c141c');
    g.fillStyle = s;
    g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#ffe2a8';
    g.beginPath();
    g.arc(170, 268, 34, 0, 7);
    g.fill();
    g.fillStyle = '#241a22';
    g.beginPath();
    g.moveTo(0, 322);
    for (const [x, y] of [
      [36, 262],
      [62, 290],
      [104, 226],
      [142, 284],
      [178, 256],
      [222, 300],
      [256, 280],
      [256, 322],
    ])
      g.lineTo(x, y);
    g.fill();
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(255,210,140,${0.5 - i * 0.028})`;
      g.fillRect(170 - 24 - (i % 3) * 8, 330 + i * 9, 48 + (i % 4) * 12, 2.4);
    }
    g.fillStyle = '#fff6e6';
    g.textAlign = 'center';
    g.font = '800 40px Arial, sans-serif';
    g.fillText('LEAVE', 128, 70);
    g.fillText('THE CITY', 128, 112);
    g.font = '500 17px Arial, sans-serif';
    g.fillText('Night trains to the lakes', 128, 142);
    g.font = '700 22px Arial, sans-serif';
    g.fillText('BLUE ORBIT', 128, 478);
  });
