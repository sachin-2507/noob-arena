// Shop items and how they look: goti (token) styles, board themes, dice and trails.
// Everything is drawn in code, so it stays sharp on every screen.

export const SHOP = {
  token: [
    { id: 'classic', name: 'Classic Goti', price: 0 },
    { id: 'gem', name: 'Gem', price: 300 },
    { id: 'slime', name: 'Slime Buddy', price: 450 },
    { id: 'otter', name: 'Otter Pal', price: 600 },
    { id: 'rocket', name: 'Rocket', price: 800 },
    { id: 'crown', name: 'Royal Crown', price: 1200 },
  ],
  board: [
    { id: 'classic', name: 'Classic', price: 0 },
    { id: 'candy', name: 'Candy Pop', price: 400 },
    { id: 'ocean', name: 'Deep Ocean', price: 500 },
    { id: 'neon', name: 'Neon Night', price: 700 },
    { id: 'royal', name: 'Royal Gold', price: 1000 },
  ],
  dice: [
    { id: 'white', name: 'Classic Dice', price: 0 },
    { id: 'wood', name: 'Wooden', price: 250 },
    { id: 'gold', name: 'Gold', price: 350 },
    { id: 'neon', name: 'Neon', price: 450 },
    { id: 'galaxy', name: 'Galaxy', price: 800 },
  ],
  trail: [
    { id: 'none', name: 'No Trail', price: 0 },
    { id: 'sparkle', name: 'Sparkles', price: 300 },
    { id: 'bubbles', name: 'Bubbles', price: 400 },
    { id: 'hearts', name: 'Hearts', price: 500 },
    { id: 'fire', name: 'Fire', price: 700 },
  ],
};
export const KINDS = { token: 'Gotis', board: 'Boards', dice: 'Dice', trail: 'Trails' };
export const item = (kind, id) => SHOP[kind].find((x) => x.id === id) || SHOP[kind][0];

// Board themes. `colors` are red, green, yellow, blue in this theme's style.
export const THEMES = {
  classic: {
    page: ['#0b3b66', '#062a4a'],
    board: '#fffaf0',
    cell: '#ffffff',
    line: '#d8cfbd',
    edge: '#e9dfca',
    star: '#b8b0a0',
    colors: ['#e8434a', '#2fb36b', '#f5bd1f', '#2f86e8'],
  },
  candy: {
    page: ['#7b3fa0', '#3d1f63'],
    board: '#fff0f7',
    cell: '#ffffff',
    line: '#f2c4da',
    edge: '#ffd6e8',
    star: '#f59cc3',
    colors: ['#ff5d8f', '#36cf98', '#ffc23d', '#7a8cff'],
  },
  ocean: {
    page: ['#065a6e', '#032f45'],
    board: '#dff5fa',
    cell: '#f6fdff',
    line: '#9fd6e4',
    edge: '#bfe8f2',
    star: '#5fb6cc',
    colors: ['#ff6f61', '#14b39a', '#f2c14e', '#2470d6'],
  },
  neon: {
    page: ['#1a0f33', '#07060f'],
    board: '#0f1126',
    cell: '#171a38',
    line: '#2c3170',
    edge: '#262a5e',
    star: '#6c74d6',
    colors: ['#ff3b6b', '#1ff59a', '#ffe14d', '#3bc7ff'],
    glow: true,
  },
  royal: {
    page: ['#173b2d', '#0a1f17'],
    board: '#174734',
    cell: '#f6eedb',
    line: '#c9a54a',
    edge: '#d8b75c',
    star: '#c9a54a',
    colors: ['#c8323c', '#2e8b57', '#e3b53b', '#2f5fb3'],
    gold: true,
  },
};
export const theme = (id) => THEMES[id] || THEMES.classic;

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(Math.min(255, Math.max(0, amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const r = f(n >> 16),
    g = f((n >> 8) & 255),
    b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Draw one token. t = time in seconds (for wobble and flames), r = radius in pixels. */
export function drawToken(ctx, skin, color, x, y, r, t = 0) {
  const dark = shade(color, -0.35),
    light = shade(color, 0.45);
  ctx.save();
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.78, r * 0.82, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  if (skin === 'gem') {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      pts.push([x + Math.cos(a) * r, y - r * 0.1 + Math.sin(a) * r]);
    }
    const cx = x,
      cy = y - r * 0.1;
    for (let i = 0; i < 6; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % 6]];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.closePath();
      ctx.fillStyle = [light, color, dark, shade(color, -0.2), color, shade(color, 0.25)][i];
      ctx.fill();
    }
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.stroke();
    circle(ctx, cx, cy, r * 0.32, shade(color, 0.3));
    circle(ctx, cx - r * 0.35, cy - r * 0.45, r * 0.13, 'rgba(255,255,255,.9)');
  } else if (skin === 'slime') {
    const w = 1 + Math.sin(t * 6) * 0.06;
    ctx.beginPath();
    ctx.ellipse(x, y, r * w, (r * 0.92) / w, 0, Math.PI, 0);
    ctx.quadraticCurveTo(x + r * 1.05, y + r * 0.55, x + r * 0.6, y + r * 0.62);
    ctx.quadraticCurveTo(x, y + r * 0.78, x - r * 0.6, y + r * 0.62);
    ctx.quadraticCurveTo(x - r * 1.05, y + r * 0.55, x - r * w, y);
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, light);
    g.addColorStop(1, color);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.stroke();
    for (const s of [-1, 1]) {
      circle(ctx, x + s * r * 0.32, y - r * 0.05, r * 0.22, '#fff');
      circle(ctx, x + s * r * 0.3, y - r * 0.02, r * 0.11, '#1b1b2a');
    }
    ctx.beginPath();
    ctx.arc(x, y + r * 0.22, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = '#1b1b2a';
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.stroke();
    circle(ctx, x - r * 0.45, y - r * 0.5, r * 0.12, 'rgba(255,255,255,.85)');
  } else if (skin === 'otter') {
    circle(ctx, x, y, r, color);
    ctx.stroke();
    const fur = '#9a6a45',
      muzzle = '#e9cfae';
    for (const s of [-1, 1]) circle(ctx, x + s * r * 0.55, y - r * 0.55, r * 0.22, fur);
    circle(ctx, x, y + r * 0.02, r * 0.72, fur);
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.25, r * 0.42, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = muzzle;
    ctx.fill();
    for (const s of [-1, 1]) {
      circle(ctx, x + s * r * 0.28, y - r * 0.15, r * 0.11, '#16121a');
      circle(ctx, x + s * r * 0.25, y - r * 0.19, r * 0.04, '#fff');
    }
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.12, r * 0.13, r * 0.09, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2b1d17';
    ctx.fill();
    for (const s of [-1, 1]) circle(ctx, x + s * r * 0.5, y + r * 0.2, r * 0.1, 'rgba(255,120,140,.55)');
  } else if (skin === 'rocket') {
    const f = 0.75 + Math.sin(t * 30) * 0.15;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.25, y + r * 0.62);
    ctx.quadraticCurveTo(x, y + r * (0.62 + 0.55 * f), x + r * 0.25, y + r * 0.62);
    ctx.fillStyle = '#ffb02e';
    ctx.fill();
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + s * r * 0.3, y + r * 0.1);
      ctx.lineTo(x + s * r * 0.78, y + r * 0.72);
      ctx.lineTo(x + s * r * 0.3, y + r * 0.6);
      ctx.fillStyle = dark;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.05);
    ctx.bezierCurveTo(x + r * 0.62, y - r * 0.55, x + r * 0.5, y + r * 0.45, x + r * 0.3, y + r * 0.66);
    ctx.lineTo(x - r * 0.3, y + r * 0.66);
    ctx.bezierCurveTo(x - r * 0.5, y + r * 0.45, x - r * 0.62, y - r * 0.55, x, y - r * 1.05);
    const g = ctx.createLinearGradient(x - r * 0.5, 0, x + r * 0.5, 0);
    g.addColorStop(0, light);
    g.addColorStop(0.5, color);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.stroke();
    circle(ctx, x, y - r * 0.2, r * 0.24, '#cfefff');
    ctx.beginPath();
    ctx.arc(x, y - r * 0.2, r * 0.24, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  } else if (skin === 'crown') {
    circle(ctx, x, y + r * 0.1, r * 0.92, dark);
    ctx.beginPath();
    const b = y + r * 0.5,
      top = y - r * 0.75;
    ctx.moveTo(x - r * 0.75, b);
    ctx.lineTo(x - r * 0.8, y - r * 0.35);
    ctx.lineTo(x - r * 0.4, y);
    ctx.lineTo(x, top);
    ctx.lineTo(x + r * 0.4, y);
    ctx.lineTo(x + r * 0.8, y - r * 0.35);
    ctx.lineTo(x + r * 0.75, b);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, top, 0, b);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(1, '#e0a51e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#8a5a00';
    ctx.stroke();
    for (const [px, py] of [
      [x - r * 0.8, y - r * 0.38],
      [x, top],
      [x + r * 0.8, y - r * 0.38],
    ])
      circle(ctx, px, py, r * 0.12, '#fff7d6');
    circle(ctx, x, y + r * 0.18, r * 0.2, color);
    circle(ctx, x - r * 0.42, y + r * 0.24, r * 0.12, light);
    circle(ctx, x + r * 0.42, y + r * 0.24, r * 0.12, light);
  } else {
    // classic goti
    circle(ctx, x, y, r, dark);
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r);
    g.addColorStop(0, light);
    g.addColorStop(1, color);
    circle(ctx, x, y - r * 0.08, r * 0.9, g);
    ctx.beginPath();
    ctx.arc(x, y - r * 0.08, r * 0.52, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = Math.max(1.5, r * 0.14);
    ctx.stroke();
    circle(ctx, x, y - r * 0.08, r * 0.3, dark);
    circle(ctx, x - r * 0.38, y - r * 0.5, r * 0.14, 'rgba(255,255,255,.8)');
  }
  ctx.restore();
}

/** Trail particles left behind by a moving token. */
export function spawnTrail(list, kind, x, y, r) {
  if (kind === 'none') return;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const n = kind === 'fire' ? 3 : 2;
  for (let i = 0; i < n; i++)
    list.push({
      kind,
      x: x + rnd(-r, r) * 0.6,
      y: y + rnd(-r, r) * 0.4,
      vx: rnd(-20, 20),
      vy: kind === 'sparkle' ? rnd(-30, 30) : rnd(-60, -20),
      life: 0,
      max: rnd(0.5, 0.9),
      s: rnd(0.25, 0.45) * r,
      rot: rnd(0, 6),
    });
}

function star(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (Math.PI / 4) * i,
      rr = i % 2 ? r * 0.35 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

function heart(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.7);
  ctx.bezierCurveTo(x - r * 1.2, y - r * 0.1, x - r * 0.5, y - r, x, y - r * 0.35);
  ctx.bezierCurveTo(x + r * 0.5, y - r, x + r * 1.2, y - r * 0.1, x, y + r * 0.7);
  ctx.fill();
}

export function drawTrail(ctx, list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life += dt;
    if (p.life > p.max) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const k = 1 - p.life / p.max;
    ctx.globalAlpha = k;
    if (p.kind === 'sparkle') {
      ctx.fillStyle = k > 0.5 ? '#fffbe0' : '#ffd84d';
      star(ctx, p.x, p.y, p.s * (0.6 + k * 0.6), p.rot + p.life * 4);
    } else if (p.kind === 'bubbles') {
      ctx.strokeStyle = 'rgba(160,225,255,.95)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.s * (1.2 - k * 0.4), 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'hearts') {
      ctx.fillStyle = '#ff5c9a';
      heart(ctx, p.x, p.y, p.s * 0.9);
    } else if (p.kind === 'fire') {
      ctx.fillStyle = k > 0.6 ? '#fff1a8' : k > 0.3 ? '#ff9a1f' : '#e0401f';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.s * (0.5 + k * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
