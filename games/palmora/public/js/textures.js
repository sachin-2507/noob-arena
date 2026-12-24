/* Palmora textures: every surface is drawn on a canvas at load time, so the game ships no image files. */
'use strict';

const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function canvasTex(w, h, draw, opts) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO;
  if (!opts || opts.srgb !== false) t.encoding = THREE.sRGBEncoding;
  return t;
}
function noise(g, w, h, n, a, light) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

/* ---- building facades: each texture tile is 12 m wide and 10.5 m tall (3 windows x 3 floors) ----
   Layout is worked out in a 256 x 224 frame; the colour map is drawn at 2x for crisp window frames and
   the night (emissive) map at half size. Base colours are light so the per-building tint shows. */
const W_GLASS_TONES = [
  ['#a9cbe0', '#557a92', '#2b3d4b'],
  ['#8fb2c9', '#40606f', '#22323c'],
  ['#b8cfd8', '#5f7179', '#3b3a36'],
  ['#9dbdd0', '#4b6a7e', '#2f3a44'],
];
function W_pane(g, x, y, w, h) {
  // glass: sky reflection at the top, a darker room behind, and sometimes blinds or curtains
  const t = W_GLASS_TONES[Math.floor(Math.random() * W_GLASS_TONES.length)];
  const gr = g.createLinearGradient(x, y, x + w * 0.3, y + h);
  gr.addColorStop(0, t[0]);
  gr.addColorStop(0.45, t[1]);
  gr.addColorStop(1, t[2]);
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  const r = Math.random();
  if (r < 0.28) {
    // venetian blinds part-way down
    const bh = h * (0.25 + Math.random() * 0.6);
    g.fillStyle = Math.random() < 0.6 ? '#e8e0cc' : '#cfd3d4';
    g.fillRect(x, y, w, bh);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = y + 1.5; k < y + bh; k += 2.5) g.fillRect(x, k, w, 0.6);
  } else if (r < 0.45) {
    // curtains drawn to the sides
    g.fillStyle = ['#e9d8c0', '#c9d6e0', '#e7c9c2', '#f2ede2'][Math.floor(Math.random() * 4)];
    const cw = w * (0.18 + Math.random() * 0.15);
    g.fillRect(x, y, cw, h);
    g.fillRect(x + w - cw, y, cw, h);
  }
  // a soft diagonal glint
  g.fillStyle = 'rgba(255,255,255,0.10)';
  g.beginPath();
  g.moveTo(x + w * 0.15, y);
  g.lineTo(x + w * 0.45, y);
  g.lineTo(x + w * 0.05, y + h);
  g.lineTo(x, y + h);
  g.lineTo(x, y + h * 0.6);
  g.closePath();
  g.fill();
}
function W_grime(g, W, H, a) {
  // rain streaks and a darker base: no wall is perfectly clean
  for (let k = 0; k < 40; k++) {
    g.fillStyle = `rgba(60,55,50,${Math.random() * a})`;
    g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 2, 10 + Math.random() * 40);
  }
}
function W_facadeLayout(kind) {
  // window rectangles in the 256 x 224 frame, shared by the colour and the night maps
  const W = 256,
    H = 224,
    cw = W / 3,
    ch = H / 3,
    out = [];
  if (kind === 'glass') {
    for (let fy = 0; fy < 3; fy++)
      for (let fx = 0; fx < 6; fx++)
        out.push({ x: fx * (W / 6) + 2, y: fy * ch + 3, w: W / 6 - 4, h: ch - 14 });
  } else if (kind === 'glass2') {
    for (let fy = 0; fy < 3; fy++)
      for (let fx = 0; fx < 4; fx++)
        out.push({ x: fx * (W / 4) + 3, y: fy * ch + 8, w: W / 4 - 6, h: ch - 26 });
  } else if (kind === 'warehouse') {
    for (let fx = 0; fx < 6; fx++) out.push({ x: fx * (W / 6) + 6, y: 12, w: W / 6 - 12, h: 12 });
  } else
    for (let fy = 0; fy < 3; fy++)
      for (let fx = 0; fx < 3; fx++) {
        const x = fx * cw,
          y = fy * ch;
        if (kind === 'office') out.push({ x: x + 6, y: y + 16, w: cw - 12, h: ch - 32 });
        else if (kind === 'brick') out.push({ x: x + 22, y: y + 16, w: cw - 44, h: ch - 30 });
        else if (kind === 'stucco') out.push({ x: x + 16, y: y + 14, w: cw - 32, h: ch - 32 });
        else if (kind === 'house') {
          if (fx !== 1 || fy === 1) out.push({ x: x + 24, y: y + 18, w: cw - 48, h: ch - 38 });
        } else if (kind === 'apart')
          out.push(
            fx === 1
              ? { x: x + 22, y: y + 10, w: cw - 44, h: ch - 22 }
              : { x: x + 18, y: y + 18, w: cw - 36, h: ch - 38 },
          );
        else if (kind === 'deco') out.push({ x: x + 20, y: y + 12, w: cw - 40, h: ch - 26 });
      }
  return out;
}
/* a shop's display window, painted as the lit room behind it (after street photos of small shops): a warm
   back wall under ceiling downlights, a floor running back in perspective, and either wall shelves of real-
   looking goods (boxes, bottles and jars of different sizes, with labels) behind a display table, or a rail
   of hanging clothes with a dressed mannequin in front. Painted into its own small canvas so the same room
   can light the window at night without the glass's reflections */
function W_shopRoom(w, h, style) {
  const S = 2,
    c = document.createElement('canvas');
  c.width = Math.ceil(w * S);
  c.height = Math.ceil(h * S);
  const g = c.getContext('2d');
  g.scale(S, S);
  const R = Math.random,
    pick = (a) => a[Math.floor(R() * a.length)];
  const ceil = h * 0.08,
    floor = h * 0.8;
  let gr = g.createLinearGradient(0, ceil, 0, floor); // back wall
  gr.addColorStop(0, '#f3e8d6');
  gr.addColorStop(1, '#cdb89a');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ddd6cb'; // ceiling, with its downlights
  g.fillRect(0, 0, w, ceil);
  for (let i = 0; i < 3; i++) {
    const lx = w * (0.2 + i * 0.3),
      lg = g.createRadialGradient(lx, ceil, 0, lx, ceil, h * 0.22);
    lg.addColorStop(0, 'rgba(255,250,235,0.9)');
    lg.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = lg;
    g.fillRect(lx - h * 0.22, 0, h * 0.44, h * 0.3);
    g.fillStyle = '#fffaf0';
    g.fillRect(lx - 2, ceil - 1.5, 4, 1.5);
  }
  gr = g.createLinearGradient(0, floor, 0, h); // floor, its boards running back to the middle
  gr.addColorStop(0, '#9a8670');
  gr.addColorStop(1, '#6a5a48');
  g.fillStyle = gr;
  g.fillRect(0, floor, w, h - floor);
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 0.5;
  for (let i = -4; i <= 4; i++) {
    g.beginPath();
    g.moveTo(w / 2 + i * w * 0.06, floor);
    g.lineTo(w / 2 + i * w * 0.3, h);
    g.stroke();
  }
  const GOODS = [
    '#d23a3a',
    '#f0c419',
    '#2f7fc1',
    '#3a9d5d',
    '#f28c28',
    '#8e5bb5',
    '#ffffff',
    '#20262b',
    '#e86a92',
  ];
  if (style === 'goods') {
    // wall shelving: four boards, each filled left to right with something different
    for (let r = 0; r < 4; r++) {
      const by = ceil + (floor - ceil) * (0.24 + r * 0.24);
      let x = 3;
      while (x < w - 5) {
        const kind = R(),
          col = pick(GOODS);
        let iw;
        if (kind < 0.45) {
          // a box: front face, a lighter top edge and a label band
          iw = 3 + R() * 6;
          const ih = 4 + R() * 7;
          g.fillStyle = col;
          g.fillRect(x, by - ih, iw, ih);
          g.fillStyle = 'rgba(255,255,255,0.35)';
          g.fillRect(x, by - ih, iw, 0.8);
          g.fillStyle = 'rgba(255,255,255,0.75)';
          g.fillRect(x + iw * 0.15, by - ih * 0.62, iw * 0.7, ih * 0.22);
        } else if (kind < 0.8) {
          // a row of bottles: body, shoulder, neck and cap, a label
          const n = 2 + Math.floor(R() * 3),
            bh = 7 + R() * 4;
          iw = n * 2.4;
          for (let k = 0; k < n; k++) {
            const bx = x + k * 2.4;
            g.fillStyle = col;
            g.fillRect(bx, by - bh * 0.7, 2, bh * 0.7);
            g.fillRect(bx + 0.5, by - bh, 1, bh * 0.32);
            g.fillStyle = '#c8c8c8';
            g.fillRect(bx + 0.45, by - bh - 0.8, 1.1, 0.9);
            g.fillStyle = 'rgba(255,255,255,0.7)';
            g.fillRect(bx, by - bh * 0.48, 2, bh * 0.2);
          }
        } else {
          // jars: short and round-shouldered
          const n = 2 + Math.floor(R() * 2);
          iw = n * 3.4;
          for (let k = 0; k < n; k++) {
            const jx = x + k * 3.4;
            g.fillStyle = col;
            g.beginPath();
            g.ellipse(jx + 1.5, by - 2.4, 1.5, 2.4, 0, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#e8e2d6';
            g.fillRect(jx + 0.4, by - 5.4, 2.2, 1);
          }
        }
        x += iw + 0.8 + R() * 1.5;
      }
      g.fillStyle = '#6b5640'; // the board and the shadow under it
      g.fillRect(0, by, w, 1.3);
      g.fillStyle = 'rgba(0,0,0,0.16)';
      g.fillRect(0, by + 1.3, w, 2);
    }
    // a display table at the front with a pyramid of boxes and a sign
    const ty = floor + (h - floor) * 0.45;
    g.fillStyle = '#c9a57a';
    g.fillRect(w * 0.12, ty, w * 0.76, 3);
    g.fillStyle = '#9c7c58';
    g.fillRect(w * 0.15, ty + 3, 2, h - ty - 3);
    g.fillRect(w * 0.83, ty + 3, 2, h - ty - 3);
    const col = pick(GOODS);
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 4 - r; k++) {
        g.fillStyle = col;
        g.fillRect(w * 0.3 + r * 3.5 + k * 7, ty - (r + 1) * 6, 6.4, 5.6);
        g.fillStyle = 'rgba(255,255,255,0.6)';
        g.fillRect(w * 0.3 + r * 3.5 + k * 7 + 1, ty - (r + 1) * 6 + 2, 4.4, 1.4);
      }
    g.fillStyle = '#fff';
    g.fillRect(w * 0.66, ty - 9, 9, 9);
    g.fillStyle = '#d23a3a';
    g.font = '900 5px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('2 FOR', w * 0.66 + 4.5, ty - 5);
    g.fillText('$5', w * 0.66 + 4.5, ty - 1);
  } else {
    // a clothes rail: shirts on hangers, overlapping, in muted colours
    const ry = ceil + (floor - ceil) * 0.18,
      CL = [
        '#2d3e50',
        '#c0392b',
        '#ecf0f1',
        '#7f8c8d',
        '#d4a373',
        '#264653',
        '#e9c46a',
        '#6d597a',
        '#1d3557',
      ];
    g.fillStyle = '#9aa0a6';
    g.fillRect(w * 0.05, ry, w * 0.9, 1);
    for (let x = w * 0.08; x < w * 0.9; x += 3.4 + R() * 1.6) {
      const len = 16 + R() * 10,
        cw = 7 + R() * 2;
      g.strokeStyle = '#555';
      g.lineWidth = 0.4;
      g.beginPath();
      g.moveTo(x, ry + 1);
      g.lineTo(x, ry - 1.5);
      g.stroke();
      g.fillStyle = pick(CL);
      g.beginPath();
      g.moveTo(x - cw * 0.35, ry + 2);
      g.lineTo(x + cw * 0.35, ry + 2);
      g.lineTo(x + cw * 0.5, ry + 2 + len);
      g.lineTo(x - cw * 0.5, ry + 2 + len);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x + cw * 0.3, ry + 2, 0.8, len);
    }
    // a mannequin in front: head, neck, a dress or a top and trousers, on a stand
    const mx = w * (0.3 + R() * 0.4),
      my = floor - (floor - ceil) * 0.62,
      top = pick(CL);
    g.fillStyle = '#ece6dc';
    g.beginPath();
    g.ellipse(mx, my, 3.2, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(mx - 1.2, my + 3.5, 2.4, 3);
    g.fillStyle = top;
    g.beginPath();
    g.moveTo(mx - 7, my + 7);
    g.lineTo(mx + 7, my + 7);
    g.lineTo(mx + 5, my + 22);
    g.lineTo(mx + 9, my + 44);
    g.lineTo(mx - 9, my + 44);
    g.lineTo(mx - 5, my + 22);
    g.closePath();
    g.fill();
    g.fillStyle = '#ece6dc';
    g.fillRect(mx - 9.5, my + 8, 2.4, 16);
    g.fillRect(mx + 7.1, my + 8, 2.4, 16);
    g.fillStyle = '#555b60';
    g.fillRect(mx - 0.6, my + 44, 1.2, h - my - 46);
    g.fillRect(mx - 7, h - 3, 14, 2);
    // a low table of folded clothes
    const ty = floor + (h - floor) * 0.5;
    g.fillStyle = '#e9e2d6';
    g.fillRect(w * 0.06, ty, w * 0.3, 2.5);
    for (let k = 0; k < 4; k++)
      for (let r = 0; r < 3; r++) {
        g.fillStyle = pick(CL);
        g.fillRect(w * 0.08 + k * 5.6, ty - (r + 1) * 2.2, 5, 2);
      }
  }
  // the room darkens away from the lights, toward the window's frame
  gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, 'rgba(40,30,20,0.25)');
  gr.addColorStop(0.15, 'rgba(40,30,20,0)');
  gr.addColorStop(0.85, 'rgba(40,30,20,0)');
  gr.addColorStop(1, 'rgba(40,30,20,0.25)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  return c;
}
// the glass over a shop room: sky reflected at the top, a glint, and now and then a decal
function W_shopGlass(g, x, y, w, h, decal) {
  let gr = g.createLinearGradient(0, y, 0, y + h * 0.45);
  gr.addColorStop(0, 'rgba(225,238,248,0.42)');
  gr.addColorStop(1, 'rgba(225,238,248,0)');
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.beginPath();
  g.moveTo(x + w * 0.55, y);
  g.lineTo(x + w * 0.75, y);
  g.lineTo(x + w * 0.35, y + h);
  g.lineTo(x + w * 0.15, y + h);
  g.fill();
  if (decal) {
    g.fillStyle = 'rgba(214,40,52,0.92)';
    g.font = '900 13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(decal, x + w * 0.5, y + h * 0.42);
  }
}

function facadePair(kind) {
  const W = 256,
    H = 224;
  const rects = W_facadeLayout(kind);
  const lit = rects.map(() => Math.random() < 0.5);
  let shopRooms = null; // a shop's lit rooms, painted once for the day map and the night glow
  const map = canvasTex(W * 2, H * 2, (g) => {
    g.scale(2, 2);
    const base = (c, n, a) => {
      g.fillStyle = c;
      g.fillRect(0, 0, W, H);
      noise(g, W, H, n, a);
    };
    if (kind === 'glass' || kind === 'glass2') {
      // curtain wall: mullions and spandrel bands between floors
      g.fillStyle = kind === 'glass' ? '#dfe6ea' : '#c9d2d6';
      g.fillRect(0, 0, W, H);
      for (const r of rects) {
        const gr = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
        const t = kind === 'glass' ? ['#a7c7dc', '#5f8aa8', '#8fb2c8'] : ['#7fa3a6', '#3e6268', '#6f9295'];
        const v = Math.random() * 0.12 - 0.06;
        gr.addColorStop(0, t[0]);
        gr.addColorStop(0.5 + v, t[1]);
        gr.addColorStop(1, t[2]);
        g.fillStyle = gr;
        g.fillRect(r.x, r.y, r.w, r.h);
        if (Math.random() < 0.25) {
          g.fillStyle = 'rgba(230,226,214,0.35)';
          g.fillRect(r.x, r.y, r.w, r.h * (0.2 + Math.random() * 0.4));
        }
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(r.x, r.y, r.w * 0.35, r.h);
      }
      if (kind === 'glass2') {
        g.fillStyle = '#b9c3c7';
        for (let fy = 0; fy < 3; fy++) g.fillRect(0, fy * (H / 3) + H / 3 - 16, W, 12);
      }
    } else if (kind === 'office') {
      base('#ece8df', 900, 0.07);
      for (let fy = 0; fy < 3; fy++) {
        g.fillStyle = 'rgba(0,0,0,0.07)';
        g.fillRect(0, fy * (H / 3) + H / 3 - 6, W, 3);
      }
      for (const r of rects) {
        g.fillStyle = '#596670';
        g.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
        W_pane(g, r.x, r.y, r.w, r.h);
        g.fillStyle = '#596670';
        g.fillRect(r.x + r.w / 2 - 1.5, r.y, 3, r.h);
        g.fillRect(r.x, r.y + r.h * 0.7, r.w, 2);
      }
      W_grime(g, W, H, 0.05);
    } else if (kind === 'brick') {
      base('#a55a43', 0, 0);
      for (let y = 0; y < H; y += 7)
        for (let x = (y / 7) % 2 ? -8 : 0; x < W; x += 16) {
          const v = Math.random() * 30 - 15;
          g.fillStyle = `rgb(${165 + v},${88 + v * 0.6},${66 + v * 0.5})`;
          g.fillRect(x + 1, y + 1, 14, 5);
        }
      g.fillStyle = 'rgba(70,40,30,0.25)';
      noise(g, W, H, 1600, 0.12);
      for (const r of rects) {
        g.fillStyle = '#e6dccb';
        g.fillRect(r.x - 5, r.y - 7, r.w + 10, 6); // lintel
        g.fillRect(r.x - 4, r.y + r.h, r.w + 8, 5); // sill
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(r.x - 4, r.y + r.h + 5, r.w + 8, 2);
        g.fillStyle = '#efe8da';
        g.fillRect(r.x - 2, r.y - 1, r.w + 4, r.h + 1);
        W_pane(g, r.x, r.y, r.w, r.h);
        g.fillStyle = '#efe8da';
        g.fillRect(r.x + r.w / 2 - 1.5, r.y, 3, r.h);
        g.fillRect(r.x, r.y + r.h * 0.45, r.w, 2.5);
      }
      W_grime(g, W, H, 0.08);
    } else if (kind === 'stucco' || kind === 'deco' || kind === 'apart') {
      base('#f6f1e8', 1400, 0.05);
      if (kind === 'deco') {
        // pilasters and horizontal grooves, a coastal art-deco look
        g.fillStyle = 'rgba(255,255,255,0.55)';
        for (let x = 0; x < W; x += W / 3) g.fillRect(x - 5, 0, 10, H);
        g.fillStyle = 'rgba(0,0,0,0.08)';
        for (let x = 0; x < W; x += W / 3) g.fillRect(x + 5, 0, 2, H);
        for (let fy = 0; fy < 3; fy++) {
          const y = fy * (H / 3) + H / 3 - 10;
          g.fillStyle = 'rgba(0,0,0,0.09)';
          g.fillRect(0, y, W, 2);
          g.fillRect(0, y + 5, W, 2);
        }
      }
      for (let fy = 0; fy < 3; fy++) {
        g.fillStyle = 'rgba(0,0,0,0.05)';
        g.fillRect(0, fy * (H / 3) + H / 3 - 3, W, 3);
      }
      for (const r of rects) {
        const door = kind === 'apart' && r.h > 50;
        // render surround, then frame, glass, mullions and a sill
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
        g.fillStyle = 'rgba(0,0,0,0.10)';
        g.fillRect(r.x - 4, r.y + r.h + 4, r.w + 8, 3);
        g.fillStyle = '#e9e6df';
        g.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
        W_pane(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        g.fillStyle = '#e9e6df';
        g.fillRect(r.x + r.w / 2 - 1, r.y, 2, r.h);
        if (!door) g.fillRect(r.x, r.y + r.h * 0.35, r.w, 2);
        if (kind === 'stucco' && Math.random() < 0.35) {
          // louvred shutters
          const sc = ['#4f8a8b', '#2f6f9f', '#c8743a', '#6c8e4e'][Math.floor(Math.random() * 4)];
          for (const sx of [r.x - 12, r.x + r.w + 4]) {
            g.fillStyle = sc;
            g.fillRect(sx, r.y - 2, 8, r.h + 4);
            g.fillStyle = 'rgba(0,0,0,0.2)';
            for (let k = r.y; k < r.y + r.h; k += 3) g.fillRect(sx, k, 8, 1);
          }
        }
        if (kind === 'apart' && !door && Math.random() < 0.35) {
          // a little air-conditioner box under the window
          g.fillStyle = '#d8d8d4';
          g.fillRect(r.x + 4, r.y + r.h + 9, 18, 10);
          g.fillStyle = 'rgba(0,0,0,0.3)';
          g.fillRect(r.x + 6, r.y + r.h + 11, 8, 6);
        }
      }
      W_grime(g, W, H, 0.04);
    } else if (kind === 'house') {
      base('#f4efe5', 300, 0.04);
      g.fillStyle = 'rgba(0,0,0,0.08)';
      for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 1.5); // lap siding
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let y = 2; y < H; y += 8) g.fillRect(0, y, W, 1);
      for (const r of rects) {
        g.fillStyle = '#ffffff';
        g.fillRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8);
        W_pane(g, r.x, r.y, r.w, r.h);
        g.fillStyle = '#ffffff';
        g.fillRect(r.x + r.w / 2 - 1, r.y, 2, r.h);
        g.fillRect(r.x, r.y + r.h / 2 - 1, r.w, 2);
        g.fillStyle = ['#3d5a6c', '#6b4f3a', '#4c6b4a', '#7a3b3b'][Math.floor(Math.random() * 4)];
        g.fillRect(r.x - 13, r.y - 3, 8, r.h + 6);
        g.fillRect(r.x + r.w + 5, r.y - 3, 8, r.h + 6);
      }
    } else if (kind === 'warehouse') {
      base('#cfd3d6', 0, 0);
      for (let x = 0; x < W; x += 8) {
        const gr = g.createLinearGradient(x, 0, x + 8, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0.18)');
        gr.addColorStop(0.5, 'rgba(0,0,0,0.05)');
        gr.addColorStop(1, 'rgba(0,0,0,0.16)');
        g.fillStyle = gr;
        g.fillRect(x, 0, 8, H);
      }
      noise(g, W, H, 900, 0.1);
      for (const r of rects) {
        g.fillStyle = '#8a969e';
        g.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
        g.fillStyle = '#5c7484';
        g.fillRect(r.x, r.y, r.w, r.h);
      }
      for (let k = 0; k < 30; k++) {
        g.fillStyle = `rgba(120,80,50,${Math.random() * 0.12})`; // rust runs
        g.fillRect(Math.random() * W, 30 + Math.random() * 40, 2, 20 + Math.random() * 60);
      }
    } else if (kind === 'shop') {
      // ground-floor storefront, 12 m x 4.5 m: fascia for a sign, display windows, a door, a base
      base('#efe9df', 400, 0.05);
      g.fillStyle = '#3a3f44';
      g.fillRect(0, 14, W, 40); // fascia
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(0, 14, W, 3);
      g.fillStyle = '#2a2f33';
      g.fillRect(6, 62, W - 12, H - 72);
      for (let k = 0; k < 3; k++) {
        const x = 10 + k * ((W - 20) / 3),
          w = (W - 20) / 3 - 4;
        if (k === 1) {
          // recessed glass door
          g.fillStyle = '#1d2328';
          g.fillRect(x + w / 2 - 22, 70, 44, H - 80);
          W_pane(g, x + w / 2 - 18, 76, 36, H - 92);
          g.fillStyle = '#c9ccd0';
          g.fillRect(x + w / 2 + 10, 130, 3, 26);
          continue;
        }
        const room = W_shopRoom(w, H - 100, k === 0 ? 'goods' : 'clothes');
        (shopRooms || (shopRooms = [])).push([room, x, w]);
        g.drawImage(room, x, 66, w, H - 100);
        W_shopGlass(g, x, 66, w, H - 100, k === 2 && Math.random() < 0.7 ? 'SALE' : '');
      }
      g.fillStyle = '#8d8a84';
      g.fillRect(0, H - 12, W, 12); // stone base
      noise(g, W, H, 300, 0.08);
    }
  });
  const emis = canvasTex(W / 2, H / 2, (g) => {
    g.scale(0.5, 0.5);
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    if (kind === 'shop') {
      // lit display windows and door glass only; frames, fascia and base stay dark. The windows glow with
      // the room behind them, the door with a warm gradient
      const x = 10 + (W - 20) / 3,
        w = (W - 20) / 3 - 4,
        gr = g.createLinearGradient(0, 66, 0, H - 34);
      gr.addColorStop(0, '#c99a5c');
      gr.addColorStop(1, '#6e5130');
      g.fillStyle = gr;
      g.fillRect(x + w / 2 - 18, 76, 36, H - 92);
      for (const [room, rx, rw] of shopRooms) g.drawImage(room, rx, 66, rw, H - 100);
      return;
    }
    rects.forEach((r, i) => {
      if (!lit[i]) return;
      const v = Math.random();
      g.fillStyle = v < 0.6 ? '#ffd598' : v < 0.85 ? '#ffe9c4' : '#b9d4ff';
      g.fillRect(r.x, r.y, r.w, r.h);
      if (Math.random() < 0.4) {
        g.fillStyle = 'rgba(0,0,0,0.55)'; // half-drawn blind
        g.fillRect(r.x, r.y, r.w, r.h * Math.random() * 0.6);
      }
    });
  });
  return { map, emis };
}

/* ---- ground ---- */
const TX = {};
TX.asphalt = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#4a4a4b';
  g.fillRect(0, 0, w, h);
  // large soft patches: older and newer tarmac (drawn wrapped so the tile has no seams)
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * w,
      y = Math.random() * h,
      r = 30 + Math.random() * 90;
    const d = Math.random() < 0.5;
    for (let ox = -w; ox <= w; ox += w)
      for (let oy = -h; oy <= h; oy += h) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, d ? 'rgba(20,20,22,0.14)' : 'rgba(120,120,118,0.09)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
  }
  noise(g, w, h, 16000, 0.3);
  noise(g, w, h, 6000, 0.12, true);
  // a few cracks (no hard-edged patches: the tile repeats and they would show as a grid)
  g.strokeStyle = 'rgba(18,18,20,0.35)';
  for (let i = 0; i < 6; i++) {
    g.lineWidth = 1 + Math.random();
    g.beginPath();
    let x = Math.random() * w,
      y = Math.random() * h;
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) g.lineTo((x += rand(-24, 24)), (y += rand(-24, 24)));
    g.stroke();
  }
});
TX.sidewalk = canvasTex(256, 256, (g, w, h) => {
  // concrete slabs, 2 m square, each a slightly different shade
  g.fillStyle = '#8f8b83';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 64)
    for (let x = 0; x < w; x += 64) {
      const v = Math.random() * 18 - 9;
      g.fillStyle = `rgb(${132 + v},${128 + v},${121 + v})`;
      g.fillRect(x + 1, y + 1, 62, 62);
    }
  noise(g, w, h, 5000, 0.1);
  noise(g, w, h, 1500, 0.08, true);
  g.fillStyle = 'rgba(40,36,30,0.35)';
  for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 1.5, h);
  for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 1.5);
  for (let i = 0; i < 6; i++) {
    // stains (gum, drips)
    const x = Math.random() * w,
      y = Math.random() * h,
      r = 3 + Math.random() * 10;
    g.fillStyle = `rgba(60,55,45,${0.05 + Math.random() * 0.1})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
});
TX.plaza = canvasTex(256, 256, (g, w, h) => {
  // running-bond pavers
  g.fillStyle = '#8c806e';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16)
    for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) {
      const v = Math.random() * 24 - 12;
      g.fillStyle = `rgb(${156 + v},${144 + v},${126 + v})`;
      g.fillRect(x + 1, y + 1, 30, 14);
    }
  noise(g, w, h, 3000, 0.08);
});
// poured concrete, two bays by two to the 8 m tile, black sealant in the joints (close up: ground.js)
TX.pour = canvasTex(256, 256, (g, w, h) => {
  for (let k = 0; k < 4; k++) {
    const v = [0, 7, 4, -5][k];
    g.fillStyle = `rgb(${172 + v},${168 + v},${158 + v})`;
    g.fillRect((k % 2) * 128, (k >> 1) * 128, 128, 128);
  }
  noise(g, w, h, 3000, 0.06);
  g.fillStyle = '#3a3835';
  for (const k of [0, 128]) {
    g.fillRect(k, 0, 1, h);
    g.fillRect(0, k, w, 1);
  }
});
TX.grass = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4f7a30';
  g.fillRect(0, 0, w, h);
  // soft clumps, drawn wrapped and faint so the 8 m tile does not show as a grid
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * w,
      y = Math.random() * h,
      r = 12 + Math.random() * 26,
      c = Math.random() < 0.5 ? 'rgba(110,130,40,0.12)' : 'rgba(30,70,25,0.12)';
    for (let ox = -w; ox <= w; ox += w)
      for (let oy = -h; oy <= h; oy += h) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        gr.addColorStop(0, c);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
  }
  for (let i = 0; i < 12000; i++) {
    const v = Math.random();
    g.fillStyle =
      v < 0.45 ? 'rgba(30,62,18,0.4)' : v < 0.8 ? 'rgba(120,165,70,0.32)' : 'rgba(140,130,60,0.25)';
    g.fillRect(Math.random() * w, Math.random() * h, 1, 2 + Math.random() * 3);
  }
});
TX.sand = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#dcc18c';
  g.fillRect(0, 0, w, h);
  // wind ripples
  g.strokeStyle = 'rgba(150,115,60,0.12)';
  g.lineWidth = 2;
  for (let y = 0; y < h; y += 9) {
    g.beginPath();
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 3);
    g.stroke();
  }
  noise(g, w, h, 9000, 0.14);
  noise(g, w, h, 4000, 0.22, true);
});
TX.roof = canvasTex(256, 256, (g, w, h) => {
  // membrane roof: sheets with seams and a little dirt
  g.fillStyle = '#8c8e8f';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.06})`;
    g.fillRect(0, y, w, 32);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, y, w, 1.5);
  }
  noise(g, w, h, 6000, 0.2);
  noise(g, w, h, 2000, 0.12, true);
});
TX.tiles = canvasTex(128, 128, (g, w, h) => {
  // curved clay tiles
  g.fillStyle = '#a94f36';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16)
    for (let x = (y / 16) % 2 ? -8 : 0; x < w; x += 16) {
      const v = Math.random() * 26 - 13;
      const gr = g.createLinearGradient(x, 0, x + 16, 0);
      gr.addColorStop(0, `rgb(${150 + v},${64 + v},${44 + v})`);
      gr.addColorStop(0.5, `rgb(${196 + v},${96 + v},${66 + v})`);
      gr.addColorStop(1, `rgb(${140 + v},${58 + v},${40 + v})`);
      g.fillStyle = gr;
      g.fillRect(x, y, 16, 15);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(x, y + 13, 16, 3);
    }
  noise(g, w, h, 1500, 0.12);
});
TX.wood = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#8a6440';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) {
    const v = Math.random() * 24 - 12;
    g.fillStyle = `rgb(${138 + v},${100 + v},${64 + v * 0.6})`;
    g.fillRect(0, y + 1, w, 14);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, y, w, 1.5);
    g.fillRect(Math.random() * w, y, 1.5, 16); // plank ends
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(60,35,15,${Math.random() * 0.3})`;
    g.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 30, 1);
  }
});
// the stunt ramps' atlas (one material, one draw call). Top half: eight weathered deck planks, one per 16 px strip,
// with grain, knots, nail heads where each crosses a stringer, and the rubber of every car that went up it laid in
// two wheel tracks. Bottom left: diamond-pattern steel for the lip and toe plates. Bottom right: pressure-treated
// framing timber (that greenish brown) for the frame
TX.ramp = canvasTex(256, 256, (g, w) => {
  for (let k = 0; k < 8; k++) {
    const y0 = k * 16,
      v = Math.random() * 26 - 13;
    g.fillStyle = `rgb(${170 + v},${142 + v},${108 + v * 0.8})`;
    g.fillRect(0, y0, w, 16);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(92,62,32,${0.08 + Math.random() * 0.2})`;
      g.fillRect(
        Math.random() * w * 0.7,
        y0 + 1 + Math.random() * 14,
        30 + Math.random() * 150,
        0.6 + Math.random(),
      );
    }
    for (let i = 0; i < 3; i++) {
      // sun-bleached grey where the varnish has gone
      g.fillStyle = `rgba(200,196,186,${Math.random() * 0.22})`;
      g.fillRect(Math.random() * w, y0 + 1, 20 + Math.random() * 60, 15);
    }
    if (Math.random() < 0.75) {
      const kx = Math.random() * w,
        ky = y0 + 5 + Math.random() * 6;
      g.fillStyle = 'rgba(96,58,26,0.6)';
      g.beginPath();
      g.ellipse(kx, ky, 4, 2.2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(58,32,12,0.7)';
      g.beginPath();
      g.ellipse(kx, ky, 1.6, 1, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(34,40,44,0.85)'; // nail heads over the four stringers
    for (const nx of [0.04, 0.35, 0.65, 0.96]) {
      g.fillRect(nx * w - 1, y0 + 4, 2, 2);
      g.fillRect(nx * w - 1, y0 + 11, 2, 2);
    }
    for (const tx of [0.385, 0.615]) {
      const grd = g.createLinearGradient((tx - 0.055) * w, 0, (tx + 0.055) * w, 0),
        a = 0.22 + Math.random() * 0.22;
      grd.addColorStop(0, 'rgba(26,22,20,0)');
      grd.addColorStop(0.5, `rgba(26,22,20,${a})`);
      grd.addColorStop(1, 'rgba(26,22,20,0)');
      g.fillStyle = grd;
      g.fillRect((tx - 0.055) * w, y0, 0.11 * w, 16);
    }
    g.fillStyle = 'rgba(28,18,10,0.8)'; // the gap to the next plank, and the arris catching the light
    g.fillRect(0, y0, w, 1);
    g.fillStyle = 'rgba(255,240,214,0.18)';
    g.fillRect(0, y0 + 1, w, 1);
  }
  g.fillStyle = '#8e9297';
  g.fillRect(0, 128, 128, 128);
  for (let j = 0; j < 16; j++)
    for (let i = 0; i < 16; i++) {
      g.save();
      g.translate(4 + i * 8, 132 + j * 8);
      g.rotate((i + j) % 2 ? Math.PI / 4 : -Math.PI / 4);
      g.fillStyle = 'rgba(30,32,36,0.45)';
      g.fillRect(-3, 0, 6, 1.3);
      g.fillStyle = 'rgba(235,238,242,0.5)';
      g.fillRect(-3, -1.3, 6, 1.3);
      g.restore();
    }
  for (let i = 0; i < 18; i++) {
    g.fillStyle = `rgba(${120 + Math.random() * 40},70,30,${Math.random() * 0.18})`; // rust blooms
    g.fillRect(
      Math.random() * 128,
      128 + Math.random() * 128,
      4 + Math.random() * 14,
      3 + Math.random() * 10,
    );
  }
  g.fillStyle = 'rgba(24,22,20,0.35)'; // rubber off the tyres at the lip
  g.fillRect(36, 128, 18, 128);
  g.fillRect(74, 128, 18, 128);
  g.fillStyle = '#7d7458';
  g.fillRect(128, 128, 128, 128);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '64,58,36' : '150,146,112'},${0.1 + Math.random() * 0.25})`;
    g.fillRect(
      128 + Math.random() * 90,
      128 + Math.random() * 128,
      20 + Math.random() * 80,
      0.8 + Math.random() * 1.2,
    );
  }
});
// the pedestrian signal's faces, as the LED matrix of a real one shows them: the raised orange hand, the white
// walking figure, and the dark lens with both patterns faint in it. One 64 px cell each (the 4th is spare); the
// shapes are drawn as a mask, then sampled on a grid of round LEDs with a little glow
TX.pedsig = canvasTex(256, 64, (g) => {
  const mk = (draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const m = c.getContext('2d');
    m.fillStyle = m.strokeStyle = '#fff';
    m.lineCap = m.lineJoin = 'round';
    draw(m);
    return m.getImageData(0, 0, 64, 64).data;
  };
  const rr = (m, x, y, w, h, r) => {
    m.beginPath();
    m.roundRect ? m.roundRect(x, y, w, h, r) : m.rect(x, y, w, h);
    m.fill();
  };
  const hand = mk((m) => {
    rr(m, 17, 27, 27, 25, 7); // the palm
    [
      [17.5, 12],
      [24.2, 8],
      [30.9, 9],
      [37.6, 13],
    ].forEach(([x, y]) => rr(m, x, y, 5.6, 30 - y, 2.8));
    m.lineWidth = 6;
    m.beginPath();
    m.moveTo(42, 42);
    m.lineTo(51, 28);
    m.stroke();
  });
  const walker = mk((m) => {
    m.beginPath();
    m.arc(35, 11, 5, 0, Math.PI * 2);
    m.fill();
    m.lineWidth = 6;
    const seg = (...pts) => {
      m.beginPath();
      m.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) m.lineTo(pts[i], pts[i + 1]);
      m.stroke();
    };
    seg(33, 19, 29, 36); // the body
    seg(29, 36, 37, 45, 40, 56); // the leading leg
    seg(29, 36, 23, 46, 14, 53); // the trailing leg
    m.lineWidth = 4.5;
    seg(32, 22, 39, 29, 44, 35);
    seg(32, 22, 25, 29, 20, 36);
  });
  g.fillStyle = '#0b0b0c';
  g.fillRect(0, 0, 256, 64);
  const led = (cx, mask, lit, dimOther, glow) => {
    g.save();
    if (glow) {
      g.shadowColor = lit;
      g.shadowBlur = 3;
    }
    for (let y = 2; y < 63; y += 2.7)
      for (let x = 2; x < 63; x += 2.7) {
        const i = (Math.floor(y) * 64 + Math.floor(x)) * 4;
        const on = mask && mask[i + 3] > 120,
          faint = dimOther && dimOther[i + 3] > 120;
        g.fillStyle = on ? lit : faint ? '#2a2724' : '#151515';
        g.beginPath();
        g.arc(cx + x, y, on ? 1.05 : 0.9, 0, Math.PI * 2);
        g.fill();
      }
    g.restore();
  };
  led(0, hand, '#ff8f1f', null, true);
  led(64, walker, '#eef5ff', null, true);
  led(128, null, '', hand, false);
  led(128, walker, '#2a2724', null, false);
});
TX.runway = canvasTex(64, 512, (g, w, h) => {
  g.fillStyle = '#34373a';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 3000, 0.25);
  g.fillStyle = '#f2f2f2';
  for (let y = 0; y < h; y += 64) g.fillRect(w / 2 - 2, y, 4, 34);
  g.fillRect(2, 0, 3, h);
  g.fillRect(w - 5, 0, 3, h);
});
TX.waterN = canvasTex(
  256,
  256,
  (g, w, h) => {
    // a soft bumpy normal map built from overlapping blobs
    const img = g.createImageData(w, h);
    const hgt = new Float32Array(w * h);
    for (let k = 0; k < 140; k++) {
      const cx = Math.random() * w,
        cy = Math.random() * h,
        r = 6 + Math.random() * 22,
        a = Math.random() < 0.5 ? 1 : -1;
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) {
          const d = Math.hypot(x, y) / r;
          if (d > 1) continue;
          const px = (Math.floor(cx + x) + w) % w,
            py = (Math.floor(cy + y) + h) % h;
          hgt[py * w + px] += a * Math.cos(d * Math.PI * 0.5);
        }
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const hx = hgt[y * w + ((x + 1) % w)] - hgt[y * w + ((x - 1 + w) % w)];
        const hy = hgt[((y + 1) % h) * w + x] - hgt[((y - 1 + h) % h) * w + x];
        const i = (y * w + x) * 4;
        img.data[i] = clamp(128 - hx * 40, 0, 255);
        img.data[i + 1] = clamp(128 - hy * 40, 0, 255);
        img.data[i + 2] = 255;
        img.data[i + 3] = 255;
      }
    g.putImageData(img, 0, 0);
  },
  { srgb: false },
);
TX.glow = canvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
});
/* street lamp light on the ground: a wide, gentle falloff (TX.glow's core is too tight for light thrown from
   7 m up, so the lamps lit only a small spot at their feet) */
TX.pool = canvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.38)');
  gr.addColorStop(0.8, 'rgba(255,255,255,0.1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
});
// a coconut palm frond's outline along its length t (0 at the crown, 1 at the tip): a bare stalk, then
// leaflets lengthening to their longest a third of the way out and shortening again to the tip. The
// texture paints leaflets to this outline, and world.js shapes each frond to it
function FROND_W(t) {
  return (
    (0.12 + 0.88 * Math.min(1, Math.max(0, t - 0.1) / 0.28)) *
    (1 - 0.72 * Math.max(0, (t - 0.42) / 0.58) ** 1.2)
  );
}
// two fronds side by side: a living one (left half) and a dead, dried one (right half). The top of the
// image is the frond's tip. As on the real thing, every leaflet is long and narrow, tapers to a point and
// runs forward from the midrib toward the tip; a few are torn off or short, more on the dead frond
TX.frond = canvasTex(256, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const half = w / 2;
  for (const dead of [0, 1]) {
    const cx = dead * half + half / 2,
      reach = half / 2 - 3,
      cols = dead
        ? ['#8a6a3c', '#7d5d33', '#9b7b4a', '#6e5230', '#a88a58']
        : ['#46702a', '#527c30', '#5f8a36', '#4b752c', '#6c943c', '#7a9c44'];
    for (let y = h - 4; y > 1; y -= 5) {
      const t = 1 - y / h;
      if (t < 0.1) continue; // the bare stalk
      for (const s of [-1, 1]) {
        if (Math.random() < (dead ? 0.2 : 0.04)) continue;
        const len =
            reach *
            FROND_W(t) *
            (Math.random() < (dead ? 0.3 : 0.08) ? 0.45 + Math.random() * 0.4 : 0.9 + Math.random() * 0.1),
          rise = len * (0.5 + 0.15 * t),
          th = 2 * Math.min(1, len / 20);
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.beginPath();
        g.moveTo(cx, y + th);
        g.quadraticCurveTo(cx + s * len * 0.45, y - rise * 0.3 + th, cx + s * len, y - rise);
        g.quadraticCurveTo(cx + s * len * 0.45, y - rise * 0.3 - th, cx, y - th);
        g.fill();
      }
    }
    // the midrib: yellow-green (or straw) and thick at the stalk, thin at the tip
    g.fillStyle = dead ? '#6b5230' : '#9a9a42';
    g.beginPath();
    g.moveTo(cx - 3.6, h);
    g.lineTo(cx - 0.7, 0);
    g.lineTo(cx + 0.7, 0);
    g.lineTo(cx + 3.6, h);
    g.fill();
  }
});
TX.frond.wrapS = TX.frond.wrapT = THREE.ClampToEdgeWrapping;

/* billboards: made-up brands only */
function adTex(i) {
  const ads = [
    ['SUNNY COLA', 'Taste the sunshine', '#ff4f5e', '#ffd23f'],
    ['PALMORA FM', '104.2 · all hits, all day', '#3a2aa8', '#36e0ff'],
    ['BEACH BURGER', 'Double stack. Double happy.', '#f28b1d', '#fff3d6'],
    ['VORTEX', 'Built for speed', '#111418', '#ff3d6e'],
    ['SKYLARK AIR', 'Fly the coast today', '#0a6fb8', '#ffffff'],
    ['FRESH THREADS', 'New season drop', '#e9e4da', '#d6336c'],
  ];
  const a = ads[i % ads.length];
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = a[2];
    g.fillRect(0, 0, w, h);
    g.fillStyle = a[3];
    g.font = '900 72px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(a[0], w / 2, h / 2 + 4);
    g.font = '700 30px system-ui, sans-serif';
    g.globalAlpha = 0.85;
    g.fillText(a[1], w / 2, h / 2 + 56);
  });
}
/* the bus shelter's print, one atlas for every printed face so they share one draw: a portrait advert for the
   lightbox (left, 336x512), the round bus-stop flag (top right), the route plate under it and the timetable
   in its case (as real shelters carry them, after a street photo) */
const SHELTER_UV = {
  ad: [0, 0, 336, 512],
  flag: [352, 0, 512, 160],
  route: [352, 172, 512, 222],
  times: [352, 236, 512, 500],
};
function shelterTex() {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = '#2a2f33';
    g.fillRect(0, 0, 512, 512);
    // the advert: a cold drink on a sunny poster
    const [ax, ay, aw, ah] = [0, 0, 336, 512];
    const bg = g.createLinearGradient(0, ay, 0, ah);
    bg.addColorStop(0, '#ffcf3a');
    bg.addColorStop(0.55, '#ff8a2a');
    bg.addColorStop(1, '#e8344a');
    g.fillStyle = bg;
    g.fillRect(ax, ay, aw, ah);
    g.fillStyle = 'rgba(255,255,255,0.35)'; // the sun behind it, with rays
    g.beginPath();
    g.arc(168, 190, 118, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(168, 190);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 16; i++) {
      g.rotate(Math.PI / 8);
      g.beginPath();
      g.moveTo(-10, 120);
      g.lineTo(10, 120);
      g.lineTo(0, 300);
      g.fill();
    }
    g.restore();
    // the bottle: a glass contour bottle, dark cola inside, a red label, a cap and a highlight down one side
    const bottle = () => {
      g.beginPath();
      g.moveTo(152, 78);
      g.lineTo(184, 78);
      g.bezierCurveTo(186, 120, 214, 150, 214, 200);
      g.bezierCurveTo(214, 236, 200, 252, 204, 282);
      g.bezierCurveTo(208, 314, 222, 330, 222, 372);
      g.lineTo(222, 404);
      g.quadraticCurveTo(222, 416, 210, 416);
      g.lineTo(126, 416);
      g.quadraticCurveTo(114, 416, 114, 404);
      g.lineTo(114, 372);
      g.bezierCurveTo(114, 330, 128, 314, 132, 282);
      g.bezierCurveTo(136, 252, 122, 236, 122, 200);
      g.bezierCurveTo(122, 150, 150, 120, 152, 78);
      g.closePath();
    };
    g.save();
    g.shadowColor = 'rgba(80,10,10,0.45)';
    g.shadowBlur = 18;
    g.shadowOffsetX = 8;
    bottle();
    g.fillStyle = '#3a1a10';
    g.fill();
    g.restore();
    g.save();
    bottle();
    g.clip();
    const cola = g.createLinearGradient(114, 0, 222, 0);
    cola.addColorStop(0, '#2b0f08');
    cola.addColorStop(0.3, '#6b2a12');
    cola.addColorStop(0.55, '#3a160b');
    cola.addColorStop(1, '#1d0a05');
    g.fillStyle = cola;
    g.fillRect(110, 120, 120, 300);
    g.fillStyle = 'rgba(220,240,255,0.35)'; // empty neck
    g.fillRect(110, 70, 120, 60);
    g.fillStyle = '#e3263c'; // label
    g.fillRect(110, 262, 120, 52);
    g.fillStyle = '#fff';
    g.font = 'italic 900 22px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('Sunny', 168, 296);
    g.fillStyle = 'rgba(255,255,255,0.55)'; // highlight
    g.fillRect(132, 84, 7, 324);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(196, 150, 5, 250);
    for (let i = 0; i < 70; i++) {
      // condensation
      g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.4})`;
      g.beginPath();
      g.arc(116 + Math.random() * 104, 130 + Math.random() * 280, 1 + Math.random() * 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    g.fillStyle = '#c8ccd0'; // cap
    g.fillRect(148, 66, 40, 14);
    g.fillStyle = '#9aa0a6';
    for (let x = 150; x < 188; x += 5) g.fillRect(x, 66, 2, 14);
    // headline and brand bar
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = '900 46px system-ui, sans-serif';
    g.fillText('SUNNY COLA', 168, 50);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 440, aw, 72);
    g.fillStyle = '#fff';
    g.font = '800 26px system-ui, sans-serif';
    g.fillText('Taste the sunshine', 168, 474);
    g.font = '600 15px system-ui, sans-serif';
    g.fillText('Ice cold at Corner Mart', 168, 498);
    // the bus-stop flag: a white disc in a green ring, a bus pictogram and BUS STOP
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(432, 80, 74, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 12;
    g.strokeStyle = '#1f8a4c';
    g.stroke();
    g.fillStyle = '#1f8a4c';
    g.beginPath(); // the bus's body (rounded by hand: older phones have no roundRect)
    g.moveTo(402, 44);
    g.arcTo(472, 44, 472, 98, 10);
    g.arcTo(472, 98, 392, 98, 10);
    g.arcTo(392, 98, 392, 44, 10);
    g.arcTo(392, 44, 472, 44, 10);
    g.closePath();
    g.fill();
    g.fillStyle = '#fff';
    g.fillRect(400, 52, 28, 20);
    g.fillRect(436, 52, 28, 20);
    g.fillStyle = '#1f8a4c';
    g.beginPath();
    g.arc(406, 100, 8, 0, Math.PI * 2);
    g.arc(458, 100, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#123';
    g.font = '900 21px system-ui, sans-serif';
    g.fillText('BUS STOP', 432, 132);
    // the route plate
    g.fillStyle = '#123a5c';
    g.fillRect(352, 172, 160, 50);
    g.fillStyle = '#fff';
    g.font = '900 28px system-ui, sans-serif';
    g.fillText('7  12  24', 432, 207);
    // the timetable: a header and rows of times behind glass
    g.fillStyle = '#f4f4f0';
    g.fillRect(352, 236, 160, 264);
    g.fillStyle = '#1f8a4c';
    g.fillRect(352, 236, 160, 34);
    g.fillStyle = '#fff';
    g.font = '800 17px system-ui, sans-serif';
    g.fillText('TIMETABLE', 432, 259);
    g.fillStyle = '#6b7075';
    for (let r = 0; r < 14; r++) {
      const y = 282 + r * 15;
      g.fillRect(360, y, 26, 6);
      for (let c = 0; c < 4; c++) g.fillRect(396 + c * 28, y, 20, 6);
    }
  });
}
function signTex(text, bg, fg) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = '900 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4, w - 30);
  });
}

/* ---- street details ---- */
TX.curb = canvasTex(128, 64, (g, w, h) => {
  // granite-grey curb stones, 1 m long
  g.fillStyle = '#9d9a94';
  g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 32) {
    const v = Math.random() * 20 - 10;
    g.fillStyle = `rgb(${168 + v},${165 + v},${158 + v})`;
    g.fillRect(x + 1, 0, 31, h);
  }
  noise(g, w, h, 1500, 0.15);
  noise(g, w, h, 500, 0.12, true);
});
TX.manhole = canvasTex(64, 64, (g, w) => {
  g.clearRect(0, 0, w, w);
  g.fillStyle = '#2d2e30';
  g.beginPath();
  g.arc(w / 2, w / 2, w / 2 - 1, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#55575a';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(w / 2, w / 2, w / 2 - 4, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 2;
  for (let k = -3; k <= 3; k++) {
    g.beginPath();
    g.moveTo(10, w / 2 + k * 6);
    g.lineTo(w - 10, w / 2 + k * 6);
    g.stroke();
  }
});
/* tactile warning paving (0.4 m square): a weathered safety-yellow tile of truncated domes */
TX.tactile = canvasTex(128, 128, (g, w) => {
  g.fillStyle = '#c4951f';
  g.fillRect(0, 0, w, w);
  noise(g, w, w, 700, 0.12);
  noise(g, w, w, 300, 0.1, true);
  // 7 x 7 domes: 57 mm apart, 34 mm across at the foot, the same yellow as the tile with the light on one
  // shoulder and a soft shadow off the other (no rings: a real one is a smooth bump)
  const s = w / 7;
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 7; j++) {
      const x = (i + 0.5) * s,
        y = (j + 0.5) * s;
      let gr = g.createRadialGradient(x + 1.4, y + 1.4, 2, x + 1.4, y + 1.4, 7.5);
      gr.addColorStop(0, 'rgba(80,52,0,0.32)');
      gr.addColorStop(1, 'rgba(80,52,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - 9, y - 9, 18, 18);
      gr = g.createRadialGradient(x - 1.6, y - 1.6, 0.5, x, y, 5.5);
      gr.addColorStop(0, '#f0c95a');
      gr.addColorStop(0.45, '#deae36');
      gr.addColorStop(1, '#c4951f');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, 5.5, 0, Math.PI * 2);
      g.fill();
    }
  // tyre and shoe grime worn into it (drawn wrapped, so the tile stays seamless)
  for (let k = 0; k < 5; k++) {
    const x = Math.random() * w,
      y = Math.random() * w;
    for (const ox of [-w, 0, w])
      for (const oy of [-w, 0, w]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, 30);
        gr.addColorStop(0, 'rgba(40,32,20,0.16)');
        gr.addColorStop(1, 'rgba(40,32,20,0)');
        g.fillStyle = gr;
        g.fillRect(x + ox - 30, y + oy - 30, 60, 60);
      }
  }
});
TX.foam = canvasTex(128, 64, (g, w, h) => {
  // shoreline foam: bright at the water edge, broken towards the sea
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.7, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.7})`;
    g.beginPath();
    g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 0, Math.PI * 2);
    g.fill();
  }
});
TX.rock = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#7d7a73';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    const v = Math.random() * 50 - 25;
    g.fillStyle = `rgb(${125 + v},${121 + v},${112 + v})`;
    g.beginPath();
    const x = Math.random() * w,
      y = Math.random() * h,
      r = 6 + Math.random() * 14;
    g.moveTo(x + r, y);
    for (let a = 1; a < 7; a++)
      g.lineTo(x + Math.cos(a) * r * rand(0.6, 1), y + Math.sin(a) * r * rand(0.6, 1));
    g.fill();
  }
  noise(g, w, h, 3000, 0.2);
  noise(g, w, h, 1000, 0.15, true);
});
TX.awning = canvasTex(64, 64, (g, w, h) => {
  // canvas awning: wide stripes and a darker scalloped edge at the bottom (tinted by vertex colour)
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 8, h);
  noise(g, w, h, 300, 0.08);
});
// a clipped hedge a few steps off: small leaves by the thousand, each lit on its own, dark between. Greyish, so
// that each hedge's own green shows (garden.js)
TX.hedge = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#3c4430';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    const v = i / 5200,
      x = Math.random() * w,
      y = Math.random() * h,
      a = Math.random() * 6.283,
      L = 3 + Math.random() * 3.4,
      k = 0.45 + 0.75 * v + (Math.random() - 0.5) * 0.3;
    g.fillStyle = `rgb(${Math.min(255, 150 * k) | 0},${Math.min(255, 168 * k) | 0},${Math.min(255, 108 * k) | 0})`;
    for (const dx of x < 8 ? [0, w] : x > w - 8 ? [0, -w] : [0])
      for (const dy of y < 8 ? [0, h] : y > h - 8 ? [0, -h] : [0]) {
        g.beginPath();
        g.ellipse(x + dx, y + dy, L, L * 0.48, a, 0, Math.PI * 2);
        g.fill();
      }
  }
});
// brickwork in running bond, four bricks by twelve courses to the tile (0.813 m each way): every brick its own shade,
// some burnt darker, pale mortar joints
const W_BRK = 0.813;
TX.bricks = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#b3aa9b';
  g.fillRect(0, 0, w, h);
  noise(g, w, h, 5000, 0.12);
  let sd = 5150;
  const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
    ch = h / 12,
    bw = w / 4;
  for (let r = 0; r < 12; r++)
    for (let c = 0; c < 4; c++) {
      const k = R() < 0.12 ? 0.62 + 0.12 * R() : 0.84 + 0.3 * R(),
        x = c * bw + (r % 2 ? bw / 2 : 0) + 3,
        y = r * ch + 3;
      for (const dx of x + bw > w ? [0, -w] : [0]) {
        g.fillStyle = `rgb(${(158 * k) | 0},${((82 + 10 * R()) * k) | 0},${(62 * k) | 0})`;
        g.fillRect(x + dx, y, bw - 6, ch - 6);
        g.fillStyle = 'rgba(255,225,200,0.13)';
        g.fillRect(x + dx, y, bw - 6, 2);
        g.fillStyle = 'rgba(20,5,0,0.25)';
        g.fillRect(x + dx, y + ch - 8.5, bw - 6, 2.5);
      }
    }
  noise(g, w, h, 9000, 0.13);
  noise(g, w, h, 5000, 0.1, true);
});
/* ---- shop signs: one atlas of made-up shop names, 2 columns x 8 rows of 8:1 boards ---- */
const W_SIGN_NAMES = [
  ['CAFE LUNA', '#2b2d42', '#ffd166'],
  ['SEASIDE BAKERY', '#f4e1c1', '#7a3e1d'],
  ['PHARMACY', '#ffffff', '#1b9e5a'],
  ['SURF SHACK', '#0a7ea4', '#ffffff'],
  ['PAGE TURNER BOOKS', '#3d2c5e', '#f2e9e4'],
  ['BLOOM FLOWERS', '#f7d6e0', '#b5179e'],
  ['NOODLE BAR', '#c1121f', '#fff3b0'],
  ['GELATO', '#a2d2ff', '#1d3557'],
  ['CLEAR VIEW OPTICS', '#1d3557', '#a8dadc'],
  ['SUDS LAUNDRY', '#90e0ef', '#03045e'],
  ['BOLT HARDWARE', '#ffb703', '#222222'],
  ['TACO CORNER', '#2a9d8f', '#ffffff'],
  ['SALON SOL', '#111111', '#e9c46a'],
  ['FRESH MARKET', '#386641', '#f2e8cf'],
  ['HARBOR DELI', '#e76f51', '#ffffff'],
  ['TOY CHEST', '#ffbe0b', '#3a0ca3'],
];
/* street names, original to Palmora, laid out like a real grid city's: avenues run north-south (west to east,
   Palm Ave through downtown) and numbered streets east-west (north to south) */
const W_AVENUES = [
  'Seagrape Ave',
  'Banyan Ave',
  'Cypress Ave',
  'Mango Ave',
  'Hibiscus Ave',
  'Pelican Ave',
  'Coral Ave',
  'Sunset Ave',
  'Palm Ave',
  'Citrus Ave',
  'Lagoon Ave',
  'Marlin Ave',
  'Dolphin Ave',
  'Harbor Ave',
  'Bayview Ave',
  'Seafront Dr',
];
const W_STREETS = Array.from({ length: 17 }, (_, k) => {
  const n = k + 1,
    t = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return n + t + ' St';
});
// the atlas cell of street name k (avenues first, then streets): 256 x 48 in the sign atlas's lower half
const W_streetUV = (k) => {
  const x = (k % 4) * 256,
    y = 512 + Math.floor(k / 4) * 48;
  return [(x + 2) / 1024, 1 - (y + 46) / 1024, (x + 254) / 1024, 1 - (y + 2) / 1024];
};
const W_SIGN_BACK_UV = [0.1, 1 - 1010 / 1024, 0.9, 1 - 970 / 1024]; // plain aluminium, for the signs' backs
const W_SIGN_TEX = canvasTex(1024, 1024, (g) => {
  W_SIGN_NAMES.forEach((s, i) => {
    const x = (i % 2) * 512,
      y = Math.floor(i / 2) * 64;
    g.fillStyle = s[1];
    g.fillRect(x, y, 512, 64);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x, y + 58, 512, 6);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(x, y, 512, 4);
    g.fillStyle = s[2];
    g.font = '800 40px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(s[0], x + 256, y + 33, 470);
  });
  // street name signs as hung on signal mast arms: white mixed-case letters and a white border on green
  W_AVENUES.concat(W_STREETS).forEach((name, k) => {
    const x = (k % 4) * 256,
      y = 512 + Math.floor(k / 4) * 48;
    g.fillStyle = '#0b6b3d';
    g.fillRect(x, y, 256, 48);
    g.strokeStyle = '#f4f6f2';
    g.lineWidth = 2.5;
    g.strokeRect(x + 5, y + 5, 246, 38);
    g.fillStyle = '#f4f6f2';
    g.font = '700 29px "Arial Narrow", "Roboto Condensed", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, x + 128, y + 25.5, 226);
  });
  g.fillStyle = '#8f979c';
  g.fillRect(0, 960, 1024, 64);
});
W_SIGN_TEX.wrapS = W_SIGN_TEX.wrapT = THREE.ClampToEdgeWrapping;
W_SIGN_TEX.generateMipmaps = true;

/* ---- balcony railing: top rail, bottom rail and balusters; transparent between (alpha-tested) ---- */
TX.rail = canvasTex(64, 32, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, 4);
  g.fillRect(0, h - 3, w, 3);
  for (let x = 2; x < w; x += 6) g.fillRect(x, 0, 2, h);
});
/* chain-link fabric, 0.48 m square: galvanised wire woven into 6 cm diamonds. A data texture, so the clear
   texels can keep the wire's colour: the mipmaps a distant fence is drawn with then fade it to a light grey
   haze, as a real one looks, instead of averaging in black */
TX.chain = (() => {
  const S = 128,
    d = 16,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const wires = (w, col) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    for (let k = -8; k <= 16; k++) {
      g.moveTo(k * d, 0);
      g.lineTo(k * d + S, S);
      g.moveTo(k * d, 0);
      g.lineTo(k * d - S, S);
    }
    g.stroke();
  };
  wires(2.4, '#6f777c');
  wires(1.2, '#d0d5d8');
  const px = new Uint8Array(g.getImageData(0, 0, S, S).data.buffer);
  for (let i = 0; i < px.length; i += 4)
    if (px[i + 3] === 0) ((px[i] = 160), (px[i + 1] = 167), (px[i + 2] = 171));
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISO;
  t.encoding = THREE.sRGBEncoding;
  t.needsUpdate = true;
  return t;
})();
/* ---- tree bark ---- */
// tree bark: grey-brown with long furrows running up the trunk and paler ridges between them, a few
// patches of grey lichen
// live oak bark: ragged grey-brown ridges that run up the trunk and lock into one another, narrow uneven furrows
// between them, the face of each ridge flaking. (Cells drawn out along the grain, their edges pushed about by noise;
// the furrows are where two cells meet.) It repeats both ways
TX.bark = canvasTex(256, 256, (g, w, h) => {
  const hash = (x, y, k) => {
      const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
      return s - Math.floor(s);
    },
    // smooth noise, nx by ny patches across the picture, wrapping round at its edges
    ns = (u, v, nx, ny, k) => {
      const x = u * nx,
        y = v * ny,
        i = Math.floor(x),
        j = Math.floor(y),
        a = (x - i) ** 2 * (3 - 2 * (x - i)),
        b = (y - j) ** 2 * (3 - 2 * (y - j)),
        q = (p, r) => hash((((i + p) % nx) + nx) % nx, (((j + r) % ny) + ny) % ny, k);
      return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b;
    },
    CX = 9,
    CY = 4,
    im = g.createImageData(w, h),
    d = im.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h,
        px = u * CX + (ns(u, v, 6, 5, 1) - 0.5) * 1.1 + (ns(u, v, 26, 22, 2) - 0.5) * 0.42,
        py = v * CY + (ns(u, v, 7, 5, 3) - 0.5) * 0.7 + (ns(u, v, 24, 20, 4) - 0.5) * 0.22,
        ci = Math.floor(px),
        cj = Math.floor(py);
      let f1 = 9,
        f2 = 9,
        id = 0;
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const X = (((ci + a) % CX) + CX) % CX,
            Y = (((cj + b) % CY) + CY) % CY,
            e = Math.hypot(ci + a + 0.15 + 0.7 * hash(X, Y, 5) - px, (cj + b + hash(X, Y, 6) - py) * 0.8);
          if (e < f1) {
            f2 = f1;
            f1 = e;
            id = hash(X, Y, 7);
          } else if (e < f2) f2 = e;
        }
      const e = Math.min(1, Math.max(0, (f2 - f1 - 0.03) / 0.36)),
        ridge = e * e * (3 - 2 * e),
        flake = ns(u, v, 44, 15, 8),
        grit = ns(u, v, 110, 70, 9),
        crack = Math.max(0, 1 - Math.abs(ns(u, v, 34, 9, 10) - 0.5) * 11) * ridge,
        lichen = Math.max(0, ns(u, v, 6, 5, 11) - 0.66) * 2.2 * ridge * (0.5 + grit * 0.5),
        s =
          (0.42 + 0.4 * ridge + 0.17 * (id - 0.5)) * (0.72 + 0.34 * flake + 0.24 * grit) * (1 - 0.32 * crack),
        k = (y * w + x) * 4;
      // the furrows are redder and darker, the worn faces grey
      d[k] = 255 * (s * (0.6 - 0.02 * ridge) * (1 - lichen) + 0.6 * lichen);
      d[k + 1] = 255 * (s * (0.5 + 0.03 * ridge) * (1 - lichen) + 0.63 * lichen);
      d[k + 2] = 255 * (s * (0.4 + 0.075 * ridge) * (1 - lichen) + 0.54 * lichen);
      d[k + 3] = 255;
    }
  g.putImageData(im, 0, 0);
});
/* ---- palm trunk: stacked rings of old frond bases ---- */
TX.palmBark = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#8a7558';
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 8) {
    g.fillStyle = 'rgba(50,38,25,0.45)';
    g.fillRect(0, y, w, 2);
    g.fillStyle = 'rgba(200,180,140,0.25)';
    g.fillRect(0, y + 2, w, 2);
  }
  noise(g, w, h, 600, 0.2);
});
/* ---- shipping container side: corrugated ribs with top and bottom rails (white, tinted per box) ---- */
TX.container = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#e6e6e6';
  g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) {
    const gr = g.createLinearGradient(x, 0, x + 8, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0.0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = gr;
    g.fillRect(x, 4, 8, h - 8);
  }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, 0, w, 4);
  g.fillRect(0, h - 4, w, 4);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(110,70,40,${Math.random() * 0.15})`; // rust and dirt
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 2 + Math.random() * 10);
  }
});
