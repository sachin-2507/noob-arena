// Prop-dense 3D maps for Chameleon Hide (official MECCHA CHAMELEON inspired environments):
// 1. Grand Manor (wood paneling, bookshelves, sofas, dining table, crates, portraits, low ceiling)
// 2. Yellow Office (liminal yellow wallpaper, cubicles, desks, monitors, boxes, glowing panels)
// 3. Metro Drain (concrete channels, metallic pipes, barrels, pallets, hazard strips, low ceiling)
// 4. Toy & Candy Loft (stacked ABC blocks, stepped shelves, cushions, rainbow rug, bright posters)
import { hexToRgb, rgbToHex, clamp, mulberry } from './logic.js';

function makeCanvasTex(w, h, draw, { repeatX = 1, repeatY = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.userData = { canvas: c, ctx };
  return tex;
}

/* ---------- Procedural textures ---------- */
function woodPanelTex(base = '#5b3a29', stripe = '#472c1e', rx = 4, ry = 1) {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = stripe;
        ctx.fillRect(x, 0, 3, h);
        ctx.fillStyle = 'rgba(255,220,180,0.06)';
        ctx.fillRect(x + 4, 0, 12, h);
      }
      ctx.fillStyle = '#3a2216';
      ctx.fillRect(0, h - 38, w, 38);
      ctx.fillStyle = '#7c5138';
      ctx.fillRect(0, h - 44, w, 6);
    },
    { repeatX: rx, repeatY: ry },
  );
}

function bookshelfTex(seed = 1) {
  const rnd = mulberry(seed * 73 + 5);
  const spines = [
    '#991b1b',
    '#1e40af',
    '#166534',
    '#a16207',
    '#6b21a8',
    '#0f766e',
    '#b45309',
    '#334155',
    '#be123c',
  ];
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2d1c12';
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 4; row++) {
      const sy = row * 64;
      ctx.fillStyle = '#4a2e1d';
      ctx.fillRect(0, sy + 56, w, 8);
      let x = 6;
      while (x < w - 12) {
        const bw = 10 + Math.floor(rnd() * 14);
        const bh = 38 + Math.floor(rnd() * 16);
        ctx.fillStyle = spines[Math.floor(rnd() * spines.length)];
        ctx.fillRect(x, sy + 56 - bh, bw, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x + 2, sy + 56 - bh + 8, bw - 4, 3);
        x += bw + 2;
      }
    }
  });
}

function yellowWallpaperTex(rx = 6, ry = 1) {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#cfc27a';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = 'rgba(130, 115, 50, 0.22)';
        ctx.fillRect(x, 0, 10, h);
      }
      ctx.fillStyle = 'rgba(145, 130, 62, 0.28)';
      for (let y = 16; y < h; y += 48) {
        for (let x = 16; x < w; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, y - 10);
          ctx.lineTo(x + 10, y);
          ctx.lineTo(x, y + 10);
          ctx.lineTo(x - 10, y);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = '#6f643e';
      ctx.fillRect(0, h - 18, w, 18);
    },
    { repeatX: rx, repeatY: ry },
  );
}

function carpetTex(base = '#9d9058', speck = '#887b48', rx = 8, ry = 8) {
  const rnd = mulberry(91);
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 2 ? speck : 'rgba(255,255,255,0.08)';
        ctx.fillRect(rnd() * w, rnd() * h, 4, 4);
      }
    },
    { repeatX: rx, repeatY: ry },
  );
}

function concreteTex(base = '#475569', dark = '#334155', rx = 4, ry = 2) {
  const rnd = mulberry(211);
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = i % 3 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.06)';
        ctx.fillRect(rnd() * w, rnd() * h, 8 + rnd() * 18, 6 + rnd() * 14);
      }
      ctx.strokeStyle = dark;
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, w, h / 2);
      ctx.strokeRect(0, h / 2, w / 2, h / 2);
      ctx.strokeRect(w / 2, h / 2, w / 2, h / 2);
    },
    { repeatX: rx, repeatY: ry },
  );
}

function crateTex(bg = '#a16207', trim = '#713f12') {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 3);
    ctx.strokeStyle = trim;
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, w - 22, h - 22);
    ctx.beginPath();
    ctx.moveTo(18, 18);
    ctx.lineTo(w - 18, h - 18);
    ctx.stroke();
  });
}

function hazardTex(rx = 4, ry = 1) {
  return makeCanvasTex(
    128,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      for (let x = -64; x < w + 64; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 16, h);
        ctx.lineTo(x + 48, 0);
        ctx.lineTo(x + 32, 0);
        ctx.closePath();
        ctx.fill();
      }
    },
    { repeatX: rx, repeatY: ry },
  );
}

function checkerTex(c1, c2, cells = 8, rx = 1, ry = 1) {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      const s = w / cells;
      for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? c1 : c2;
          ctx.fillRect(x * s, y * s, s + 0.5, s + 0.5);
        }
      }
    },
    { repeatX: rx, repeatY: ry },
  );
}

function stripesTex(c1, c2, vertical = true, count = 8, rx = 1, ry = 1) {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      for (let i = 0; i < count; i++) {
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        if (vertical) ctx.fillRect((i * w) / count, 0, w / count + 1, h);
        else ctx.fillRect(0, (i * h) / count, w, h / count + 1);
      }
    },
    { repeatX: rx, repeatY: ry },
  );
}

function mondrianTex(seed = 1) {
  const rnd = mulberry(seed * 97 + 11);
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const palette = ['#f4f1e6', '#e63946', '#1d4ed8', '#facc15', '#10b981', '#ec4899'];
    ctx.fillStyle = '#f4f1e6';
    ctx.fillRect(0, 0, w, h);
    const xs = [0, 68, 146, 202, 256];
    const ys = [0, 60, 140, 200, 256];
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < ys.length - 1; j++) {
        ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
        ctx.fillRect(xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]);
      }
    }
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 8;
    for (const x of xs) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (const y of ys) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });
}

function manorPaintingTex(seed = 1) {
  const rnd = mulberry(seed * 131 + 19);
  const palettes = [
    ['#1e293b', '#334155', '#7c2d12', '#d97706', '#fde68a'], // warm dusk hills
    ['#14241e', '#1e3a2f', '#3f6212', '#92400e', '#fef3c7'], // deep forest oil
    ['#2b1218', '#581c28', '#7f1d1d', '#b45309', '#f5d0a9'], // burgundy portrait tapestry
    ['#172554', '#1e3a5f', '#475569', '#a16207', '#e2e8f0'], // moody seascape
  ];
  const pal = palettes[Math.abs(seed) % palettes.length];
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.55, pal[1]);
    grad.addColorStop(1, pal[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Painterly hills / horizon / warm highlight
    ctx.fillStyle = pal[3];
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(w * (0.25 + rnd() * 0.5), h * (0.28 + rnd() * 0.16), 28 + rnd() * 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = pal[2];
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * (0.58 + rnd() * 0.1));
    for (let x = 0; x <= w; x += 42) {
      ctx.lineTo(x, h * (0.52 + rnd() * 0.18));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    // Subtle aged oil brush strokes & gold vignette
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 2 ? pal[4] : '#0f0a07';
      ctx.fillRect(rnd() * w, rnd() * h, 18 + rnd() * 34, 4 + rnd() * 8);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(180, 140, 70, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
  });
}

function sunsetStripesTex(colors) {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    const n = colors.length;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = colors[i];
      ctx.fillRect(0, (i * h) / n, w, h / n + 1);
    }
  });
}

function toyBlockTex(bg, border, letter) {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 22;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.font = '900 104px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, w / 2, h / 2 + 6);
  });
}

function polkaTex(bg, fg, cols = 6) {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    const step = w / cols;
    for (let y = 0; y < cols; y++) {
      for (let x = 0; x < cols; x++) {
        const ox = y % 2 ? step * 0.5 : 0;
        ctx.beginPath();
        ctx.arc(
          (x + 0.5) * step + ox - (ox && x === cols - 1 ? w : 0),
          (y + 0.5) * step,
          step * 0.24,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  });
}

function ceilingTileTex(bg = '#d8d2b8', grid = '#9f987b', rx = 8, ry = 8) {
  return makeCanvasTex(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = grid;
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, w / 2, h / 2);
      ctx.strokeRect(w / 2, 0, w / 2, h / 2);
      ctx.strokeRect(0, h / 2, w / 2, h / 2);
      ctx.strokeRect(w / 2, h / 2, w / 2, h / 2);
    },
    { repeatX: rx, repeatY: ry },
  );
}

/**
 * Samples the exact color, roughness, and metalness from a raycast hit on a map mesh.
 */
export function sampleSurfaceAtHit(hit) {
  const fallback = { hex: '#d4d4d8', rgb: [212, 212, 216], rough: 0.75, metal: 0 };
  if (!hit || !hit.object) return fallback;
  const obj = hit.object;
  const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  const ud = obj.userData || {};
  const rough =
    typeof ud.rough === 'number' ? ud.rough : mat && typeof mat.roughness === 'number' ? mat.roughness : 0.75;
  const metal =
    typeof ud.metal === 'number' ? ud.metal : mat && typeof mat.metalness === 'number' ? mat.metalness : 0;

  if (mat && mat.map && mat.map.userData && mat.map.userData.ctx && hit.uv) {
    const tex = mat.map;
    const { canvas, ctx } = tex.userData;
    const uRaw = hit.uv.x * (tex.repeat ? tex.repeat.x : 1) + (tex.offset ? tex.offset.x : 0);
    const vRaw = hit.uv.y * (tex.repeat ? tex.repeat.y : 1) + (tex.offset ? tex.offset.y : 0);
    const u = ((uRaw % 1) + 1) % 1;
    const v = ((vRaw % 1) + 1) % 1;
    const px = clamp(Math.floor(u * (canvas.width - 1)), 0, canvas.width - 1);
    const py = clamp(Math.floor((tex.flipY ? 1 - v : v) * (canvas.height - 1)), 0, canvas.height - 1);
    try {
      const data = ctx.getImageData(px, py, 1, 1).data;
      let r = data[0];
      let g = data[1];
      let b = data[2];
      if (mat.color) {
        const sc = mat.color.clone().convertLinearToSRGB();
        r = Math.round(r * clamp(sc.r, 0, 1));
        g = Math.round(g * clamp(sc.g, 0, 1));
        b = Math.round(b * clamp(sc.b, 0, 1));
      }
      return { hex: rgbToHex(r, g, b), rgb: [r, g, b], rough, metal };
    } catch {}
  }

  if (mat && mat.color) {
    const sc = mat.color.clone().convertLinearToSRGB();
    const r = Math.round(clamp(sc.r, 0, 1) * 255);
    const g = Math.round(clamp(sc.g, 0, 1) * 255);
    const b = Math.round(clamp(sc.b, 0, 1) * 255);
    return { hex: rgbToHex(r, g, b), rgb: [r, g, b], rough, metal };
  }
  const baseHex = ud.baseColor || fallback.hex;
  return { hex: baseHex, rgb: hexToRgb(baseHex), rough, metal };
}

export function buildMap(scene, mapId = 'manor') {
  const group = new THREE.Group();
  const colliders = [];
  const paintables = [];
  const hideSpots = [];
  const disposables = [];
  const lights = [];

  const track = (x) => {
    disposables.push(x);
    return x;
  };
  const mat = (opts) => track(new THREE.MeshStandardMaterial(opts));
  const geo = (g) => track(g);

  function addBox(
    w,
    h,
    d,
    x,
    y,
    z,
    material,
    { collide = true, paint = true, cast = true, recv = true, rough, metal, baseColor, topY } = {},
  ) {
    const m = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), material);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = recv;
    m.userData = {
      paintable: paint,
      rough: rough !== undefined ? rough : material.roughness,
      metal: metal !== undefined ? metal : material.metalness,
      baseColor,
    };
    group.add(m);
    if (paint) paintables.push(m);
    if (collide) {
      const boxTop = typeof topY === 'number' ? topY : y + h / 2 <= 2.5 ? y + h / 2 : 99;
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        topY: boxTop,
      });
    }
    return m;
  }

  function addMural(w, h, x, y, z, rotY, texture, { frameColor = '#271c15', rough = 0.72, metal = 0 } = {}) {
    const frame = new THREE.Mesh(
      geo(new THREE.BoxGeometry(w + 0.28, h + 0.28, 0.14)),
      mat({ color: frameColor, roughness: 0.45, metalness: 0.2 }),
    );
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    frame.userData = { paintable: true, rough: 0.45, metal: 0.2, baseColor: frameColor };
    group.add(frame);
    paintables.push(frame);

    const art = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(w, h)),
      mat({ map: texture, roughness: rough, metalness: metal }),
    );
    art.position.set(x + Math.sin(rotY) * 0.08, y, z + Math.cos(rotY) * 0.08);
    art.rotation.y = rotY;
    art.receiveShadow = true;
    art.userData = { paintable: true, rough, metal };
    group.add(art);
    paintables.push(art);
    return art;
  }

  function addShell(wallH, wallMat, ceilMat) {
    const half = 18;
    addBox(36, wallH, 0.8, 0, wallH / 2, -half, wallMat, { collide: false, cast: false });
    addBox(36, wallH, 0.8, 0, wallH / 2, half, wallMat, { collide: false, cast: false });
    addBox(0.8, wallH, 36, -half, wallH / 2, 0, wallMat, { collide: false, cast: false });
    addBox(0.8, wallH, 36, half, wallH / 2, 0, wallMat, { collide: false, cast: false });
    const ceil = new THREE.Mesh(geo(new THREE.PlaneGeometry(36, 36)), ceilMat);
    ceil.position.y = wallH;
    ceil.rotation.x = Math.PI / 2;
    ceil.userData = { paintable: true, rough: ceilMat.roughness ?? 0.85, metal: ceilMat.metalness ?? 0 };
    group.add(ceil);
    paintables.push(ceil);
  }

  function addPlushFigurine(x, z, rotY = 0, color = '#3b82f6', scale = 1.0) {
    const plushMat = mat({ color, roughness: 0.96, metalness: 0.0 });
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = rotY;
    root.scale.setScalar(scale);
    const addBlob = (g, px, py, pz, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo(g), plushMat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData = { paintable: true, rough: 0.96, metal: 0.0, baseColor: color };
      root.add(m);
      paintables.push(m);
      return m;
    };
    addBlob(new THREE.SphereGeometry(0.36, 16, 12), 0, 0.48, 0, 1.02, 1.25, 0.92);
    addBlob(new THREE.SphereGeometry(0.24, 16, 12), 0, 1.06, 0, 1.04, 0.98, 1.0);
    addBlob(new THREE.SphereGeometry(0.11, 10, 8), -0.34, 0.62, 0.04, 0.9, 1.7, 0.85);
    addBlob(new THREE.SphereGeometry(0.11, 10, 8), 0.34, 0.62, 0.04, 0.9, 1.7, 0.85);
    addBlob(new THREE.SphereGeometry(0.13, 10, 8), -0.16, 0.16, 0.06, 1.0, 1.1, 1.3);
    addBlob(new THREE.SphereGeometry(0.13, 10, 8), 0.16, 0.16, 0.06, 1.0, 1.1, 1.3);
    addBlob(new THREE.SphereGeometry(0.08, 8, 8), -0.16, 1.28, 0, 0.9, 1.15, 0.8);
    addBlob(new THREE.SphereGeometry(0.08, 8, 8), 0.16, 1.28, 0, 0.9, 1.15, 0.8);
    group.add(root);
    colliders.push({
      minX: x - 0.32 * scale,
      maxX: x + 0.32 * scale,
      minZ: z - 0.3 * scale,
      maxZ: z + 0.3 * scale,
      topY: 1.25 * scale,
    });
    return root;
  }

  function addRoundTable(x, z, radius = 1.65, height = 1.12, color = '#6b442b') {
    const tMat = mat({ color, roughness: 0.72, metalness: 0.04 });
    const top = new THREE.Mesh(geo(new THREE.CylinderGeometry(radius, radius, 0.14, 24)), tMat);
    top.position.set(x, height, z);
    top.castShadow = true;
    top.receiveShadow = true;
    top.userData = { paintable: true, rough: 0.72, metal: 0.04, baseColor: color };
    group.add(top);
    paintables.push(top);

    const leg = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.16, 0.24, height, 14)), tMat);
    leg.position.set(x, height / 2, z);
    leg.castShadow = true;
    leg.receiveShadow = true;
    leg.userData = { paintable: true, rough: 0.72, metal: 0.04, baseColor: color };
    group.add(leg);
    paintables.push(leg);

    // Collider only around central pedestal so players can crouch underneath inside its shadow!
    colliders.push({ minX: x - 0.24, maxX: x + 0.24, minZ: z - 0.24, maxZ: z + 0.24, topY: height });
    return { top, leg };
  }

  let boothDoor = null;
  const hunterSpawn = { x: 13.5, z: 13.5, rotY: 0.15 };
  function addHunterBooth(wallCol, trimCol, wallH) {
    const boothMat = mat({ color: wallCol, roughness: 0.55, metalness: 0.15 });
    addBox(0.35, wallH, 5.2, 10.6, wallH / 2, 15.0, boothMat, { collide: true, cast: true });
    const doorMat = track(
      new THREE.MeshStandardMaterial({
        color: trimCol,
        transparent: true,
        opacity: 0.55,
        roughness: 0.12,
        metalness: 0.25,
      }),
    );
    boothDoor = new THREE.Mesh(geo(new THREE.BoxGeometry(6.8, Math.min(3.8, wallH), 0.22)), doorMat);
    boothDoor.position.set(14.1, Math.min(1.9, wallH / 2), 10.6);
    boothDoor.userData = { paintable: false };
    group.add(boothDoor);
    const boothDoorCol = { minX: 10.6, maxX: 17.8, minZ: 10.45, maxZ: 10.75, topY: 99, active: true };
    colliders.push(boothDoorCol);
    boothDoor.userData.collider = boothDoorCol;
  }

  const spawns = [
    { x: -12, z: -12 },
    { x: -4, z: -13 },
    { x: 5, z: -12 },
    { x: 12, z: -10 },
    { x: -13, z: 0 },
    { x: -12, z: 11 },
    { x: -2, z: 12 },
    { x: 2, z: 0 },
  ];

  let ceilingY = 4.8;

  if (mapId === 'manor' || mapId === 'gallery') {
    ceilingY = 4.8;
    scene.background = new THREE.Color('#241a15');
    scene.fog = new THREE.Fog('#241a15', 24, 62);

    const amb = new THREE.AmbientLight('#fff4e6', 0.72);
    const hemi = new THREE.HemisphereLight('#fff0d6', '#c7b09d', 0.55);
    const sun = track(new THREE.DirectionalLight('#ffe8cc', 0.42)); // (frees its shadow map)
    sun.position.set(4, 18, 4);
    sun.castShadow = true;
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.03;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 2, far: 40 });
    group.add(amb, hemi, sun);
    lights.push(amb, hemi, sun);

    const floor = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(36, 36)),
      mat({ map: track(checkerTex('#6b442b', '#4d301e', 8, 6, 6)), roughness: 0.45, metalness: 0.04 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData = { paintable: true, rough: 0.45, metal: 0.04 };
    group.add(floor);
    paintables.push(floor);

    const wallMat = mat({ map: track(woodPanelTex('#6d4632', '#4f3021', 5, 1)), roughness: 0.78 });
    const ceilMat = mat({ color: '#3b281e', roughness: 0.9 });
    addShell(ceilingY, wallMat, ceilMat);

    // Tall packed bookshelves creating cluttered niches & sightline breaks
    const book1 = mat({ map: track(bookshelfTex(1)), roughness: 0.76 });
    const book2 = mat({ map: track(bookshelfTex(2)), roughness: 0.76 });
    const book3 = mat({ map: track(bookshelfTex(3)), roughness: 0.76 });
    addBox(6.2, 3.6, 1.0, -9.5, 1.8, -5.2, book1, { baseColor: '#4a2e1d' });
    addBox(6.2, 3.6, 1.0, 5.5, 1.8, -5.2, book2, { baseColor: '#4a2e1d' });
    addBox(1.0, 3.6, 6.4, -7.8, 1.8, 5.2, book3, { baseColor: '#4a2e1d' });
    addBox(1.0, 3.6, 6.0, 10.6, 1.8, -10.5, book1, { baseColor: '#4a2e1d' });
    addBox(5.4, 3.6, 1.0, 4.5, 1.8, 4.2, book2, { baseColor: '#4a2e1d' });

    // Classic framed oil paintings matching Grand Manor palette
    addMural(4.6, 2.8, -11.5, 2.3, -17.5, 0, track(manorPaintingTex(0)), { frameColor: '#3b2416' });
    addMural(4.6, 2.8, 0, 2.3, -17.5, 0, track(manorPaintingTex(2)), { frameColor: '#3b2416' });
    addMural(4.6, 2.8, 11.5, 2.3, -17.5, 0, track(manorPaintingTex(1)), { frameColor: '#3b2416' });
    addMural(4.6, 2.8, -17.5, 2.3, -8, Math.PI / 2, track(manorPaintingTex(3)), { frameColor: '#3b2416' });
    addMural(4.6, 2.8, -17.5, 2.3, 6, Math.PI / 2, track(stripesTex('#4a2c1c', '#8c6239', true, 10)), {
      frameColor: '#3b2416',
    });

    // Cozy dining table, chairs, velvet sofas & patterned rugs
    const mahogany = mat({ color: '#451a03', roughness: 0.42, metalness: 0.08 });
    addBox(6.8, 0.95, 2.4, -1.5, 0.475, 0.8, mahogany, { baseColor: '#451a03', topY: 0.95 });
    for (const cx of [-3.6, -1.5, 0.6]) {
      addBox(0.9, 0.62, 0.9, cx, 0.31, -1.05, mat({ color: '#7f1d1d', roughness: 0.88 }), {
        baseColor: '#7f1d1d',
        topY: 0.62,
      });
      addBox(0.9, 0.62, 0.9, cx, 0.31, 2.65, mat({ color: '#7f1d1d', roughness: 0.88 }), {
        baseColor: '#7f1d1d',
        topY: 0.62,
      });
    }
    const velvet = mat({ color: '#9f1239', roughness: 0.92 });
    addBox(4.2, 0.78, 1.4, -12.8, 0.39, -12.8, velvet, { baseColor: '#9f1239', topY: 0.78 });
    addBox(4.2, 0.78, 1.4, 2.2, 0.39, 12.2, mat({ color: '#14532d', roughness: 0.92 }), {
      baseColor: '#14532d',
      topY: 0.78,
    });

    // Stacked wooden storage crates (stepped vertical hiding!)
    const crate = mat({ map: track(crateTex('#a16207', '#713f12')), roughness: 0.82 });
    addBox(1.6, 0.95, 1.6, -14.2, 0.475, 1.2, crate, { topY: 0.95, baseColor: '#a16207' });
    addBox(1.6, 1.85, 1.6, -15.9, 0.925, 1.2, crate, { topY: 1.85, baseColor: '#a16207' });
    addBox(1.7, 1.0, 1.7, 14.5, 0.5, -4.5, crate, { topY: 1.0, baseColor: '#a16207' });
    addBox(1.5, 1.85, 1.5, 15.8, 0.925, -6.2, crate, { topY: 1.85, baseColor: '#a16207' });
    addBox(1.5, 0.9, 1.5, 14.2, 0.45, -13.2, crate, { topY: 0.9, baseColor: '#a16207' });

    // Round side tables (crouch underneath in real shadow!) + plush ottomans + terracotta vases + corner boxes
    addRoundTable(-13.2, -5.8, 1.55, 1.16, '#5c3317');
    addRoundTable(8.8, 8.6, 1.6, 1.16, '#4a2915');
    [
      [-12.5, -7.2, '#6b2121'],
      [-10.8, -10.8, '#1e3a5f'],
      [7.4, 9.6, '#78521b'],
      [1.8, 6.8, '#14532d'],
    ].forEach(([ox, oz, col]) => {
      const ott = new THREE.Mesh(
        geo(new THREE.CylinderGeometry(0.68, 0.72, 0.56, 16)),
        mat({ color: col, roughness: 0.95 }),
      );
      ott.position.set(ox, 0.28, oz);
      ott.castShadow = true;
      ott.receiveShadow = true;
      ott.userData = { paintable: true, rough: 0.95, metal: 0, baseColor: col };
      group.add(ott);
      paintables.push(ott);
      colliders.push({ minX: ox - 0.65, maxX: ox + 0.65, minZ: oz - 0.65, maxZ: oz + 0.65, topY: 0.56 });
    });
    [
      [-16.2, -16.2, '#b45309'],
      [15.8, -16.2, '#9a3412'],
      [-16.1, 13.8, '#a16207'],
    ].forEach(([vx, vz, col]) => {
      const vase = new THREE.Mesh(
        geo(new THREE.CylinderGeometry(0.28, 0.38, 1.45, 14)),
        mat({ color: col, roughness: 0.82 }),
      );
      vase.position.set(vx, 0.725, vz);
      vase.castShadow = true;
      vase.receiveShadow = true;
      vase.userData = { paintable: true, rough: 0.82, metal: 0, baseColor: col };
      group.add(vase);
      paintables.push(vase);
      colliders.push({ minX: vx - 0.35, maxX: vx + 0.35, minZ: vz - 0.35, maxZ: vz + 0.35, topY: 1.45 });
    });
    addBox(1.2, 0.85, 1.2, -15.4, 0.425, 15.2, crate, { topY: 0.85, baseColor: '#a16207' });
    addBox(1.0, 0.75, 1.0, -15.4, 1.22, 15.2, crate, { topY: 1.6, baseColor: '#a16207' });

    // Overhead warm chandeliers / beams (cling targets!)
    const beamMat = mat({ color: '#29170f', roughness: 0.88 });
    for (const bx of [-10, 0, 10]) {
      addBox(0.6, 0.45, 35, bx, ceilingY - 0.22, 0, beamMat, { collide: false, cast: false });
    }
    for (const [lx, lz, col] of [
      [-9, -10, '#ffd8a8'],
      [8, -9, '#ffd8a8'],
      [-2, 1, '#ffedd5'],
      [4, 11, '#fde68a'],
    ]) {
      const lamp = new THREE.Mesh(
        geo(new THREE.BoxGeometry(0.9, 0.22, 0.9)),
        track(new THREE.MeshBasicMaterial({ color: '#fef3c7' })),
      );
      lamp.position.set(lx, ceilingY - 0.14, lz);
      group.add(lamp);
      const pl = new THREE.PointLight(col, 0.45, 16);
      pl.position.set(lx, ceilingY - 0.5, lz);
      group.add(pl);
      lights.push(pl);
    }

    addHunterBooth('#2b1d16', '#f59e0b', ceilingY);
    hideSpots.push(
      { x: -9.5, z: -4.25, rotY: 0, pose: 'lean' },
      { x: 5.5, z: -4.25, rotY: 0, pose: 'stand' },
      { x: -7.0, z: 5.2, rotY: Math.PI / 2, pose: 'lean' },
      { x: 4.5, z: 5.15, rotY: 0, pose: 'tuck' },
      { x: -11.5, z: -16.9, rotY: 0, pose: 'tpose' },
      { x: 0, z: -16.9, rotY: 0, pose: 'stand' },
      { x: -16.9, z: -8, rotY: Math.PI / 2, pose: 'tpose' },
      { x: -12.8, z: -11.7, rotY: 0, pose: 'sit' },
      { x: 2.2, z: 11.1, rotY: Math.PI, pose: 'sit' },
      { x: -1.5, z: 0.8, rotY: 0, pose: 'sprawl' },
      { x: 14.5, z: -4.5, rotY: -Math.PI / 2, pose: 'crouch' },
      { x: -14.2, z: 1.2, rotY: Math.PI / 2, pose: 'tuck' },
    );
  } else if (mapId === 'office') {
    ceilingY = 4.4;
    scene.background = new THREE.Color('#2c2818');
    scene.fog = new THREE.Fog('#2c2818', 22, 58);

    const amb = new THREE.AmbientLight('#fff9db', 0.75);
    const hemi = new THREE.HemisphereLight('#fff7cc', '#cfc493', 0.52);
    const sun = track(new THREE.DirectionalLight('#fff2b2', 0.36)); // (frees its shadow map)
    sun.position.set(2, 18, 2);
    sun.castShadow = true;
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.03;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 2, far: 40 });
    group.add(amb, hemi, sun);
    lights.push(amb, hemi, sun);

    const floor = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(36, 36)),
      mat({ map: track(carpetTex('#9f925b', '#877a46', 8, 8)), roughness: 0.94, metalness: 0 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData = { paintable: true, rough: 0.94, metal: 0 };
    group.add(floor);
    paintables.push(floor);

    const wallMat = mat({ map: track(yellowWallpaperTex(5, 1)), roughness: 0.88 });
    const ceilMat = mat({ map: track(ceilingTileTex('#dfd7ae', '#a3996d', 8, 8)), roughness: 0.9 });
    addShell(ceilingY, wallMat, ceilMat);

    // Maze-like office partitions + pillars (Backrooms vibe!)
    const partMat = mat({ map: track(yellowWallpaperTex(2, 1)), roughness: 0.88 });
    addBox(8.5, ceilingY, 0.7, -8.5, ceilingY / 2, -6.5, partMat, { baseColor: '#cfc27a' });
    addBox(0.7, ceilingY, 8.5, 4.5, ceilingY / 2, -8.0, partMat, { baseColor: '#cfc27a' });
    addBox(9.0, ceilingY, 0.7, 5.5, ceilingY / 2, 2.5, partMat, { baseColor: '#cfc27a' });
    addBox(0.7, ceilingY, 8.2, -9.5, ceilingY / 2, 6.2, partMat, { baseColor: '#cfc27a' });

    // Desks, cubicles, monitors & filing cabinets
    const deskMat = mat({ color: '#a8a29e', roughness: 0.6 });
    const cabMat = mat({ color: '#64748b', roughness: 0.35, metalness: 0.55 });
    const boxMat = mat({ map: track(crateTex('#c2955b', '#8d6636')), roughness: 0.88 });
    const deskSpots = [
      [-11.5, -12.5],
      [-5.5, -12.5],
      [-2.5, 1.5],
      [-13.5, 4.5],
      [9.5, -6.5],
      [12.5, -12.5],
    ];
    for (const [dx, dz] of deskSpots) {
      addBox(2.8, 0.86, 1.5, dx, 0.43, dz, deskMat, { topY: 0.86, baseColor: '#a8a29e' });
      addBox(0.9, 0.65, 0.16, dx, 1.2, dz - 0.45, mat({ color: '#1e293b', roughness: 0.2, metalness: 0.5 }), {
        baseColor: '#1e293b',
      });
    }
    // Filing cabinets & cardboard stacks
    addBox(1.2, 1.9, 1.2, -15.6, 0.95, -8.5, cabMat, { rough: 0.35, metal: 0.55, topY: 1.9 });
    addBox(1.2, 1.9, 1.2, -15.6, 0.95, -7.1, cabMat, { rough: 0.35, metal: 0.55, topY: 1.9 });
    addBox(1.5, 0.9, 1.5, -3.5, 0.45, 7.8, boxMat, { topY: 0.9 });
    addBox(1.4, 1.75, 1.4, -1.9, 0.875, 7.8, boxMat, { topY: 1.75 });
    addBox(1.6, 1.0, 1.6, 11.2, 0.5, -1.2, boxMat, { topY: 1.0 });

    // Swivel office chairs, round bins, water-cooler stacks & potted plants
    const chairMat = mat({ color: '#334155', roughness: 0.82 });
    [
      [-11.5, -10.8],
      [-5.5, -10.8],
      [-2.5, 3.2],
      [9.5, -4.9],
    ].forEach(([cx, cz]) => {
      addBox(0.75, 0.14, 0.72, cx, 0.52, cz, chairMat, { topY: 0.59, baseColor: '#334155' });
      addBox(0.72, 0.65, 0.12, cx, 0.9, cz + 0.3, chairMat, { collide: false, baseColor: '#334155' });
    });
    const binMat = mat({ color: '#475569', roughness: 0.5, metalness: 0.35 });
    [
      [-9.2, -12.8],
      [13.8, -11.5],
      [-15.2, 4.2],
    ].forEach(([bx, bz]) => {
      const bin = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.32, 0.25, 0.72, 12)), binMat);
      bin.position.set(bx, 0.36, bz);
      bin.castShadow = true;
      bin.receiveShadow = true;
      bin.userData = { paintable: true, rough: 0.5, metal: 0.35, baseColor: '#475569' };
      group.add(bin);
      paintables.push(bin);
      colliders.push({ minX: bx - 0.3, maxX: bx + 0.3, minZ: bz - 0.3, maxZ: bz + 0.3, topY: 0.72 });
    });
    addBox(1.1, 1.5, 1.1, 15.4, 0.75, -1.8, mat({ color: '#e2e8f0', roughness: 0.45 }), {
      topY: 1.5,
      baseColor: '#e2e8f0',
    });
    addBox(1.0, 1.4, 1.0, 0.8, 0.7, -15.6, mat({ color: '#dbeafe', roughness: 0.35 }), {
      topY: 1.4,
      baseColor: '#dbeafe',
    });
    [
      [-16.0, -15.8],
      [7.5, -15.8],
      [-16.0, 11.8],
    ].forEach(([px, pz]) => {
      const pot = new THREE.Mesh(
        geo(new THREE.CylinderGeometry(0.36, 0.26, 0.62, 12)),
        mat({ color: '#9a3412', roughness: 0.85 }),
      );
      pot.position.set(px, 0.31, pz);
      pot.castShadow = true;
      pot.receiveShadow = true;
      pot.userData = { paintable: true, rough: 0.85, metal: 0, baseColor: '#9a3412' };
      const leaf = new THREE.Mesh(
        geo(new THREE.SphereGeometry(0.55, 12, 10)),
        mat({ color: '#15803d', roughness: 0.92 }),
      );
      leaf.position.set(px, 1.1, pz);
      leaf.scale.set(0.9, 1.25, 0.9);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      leaf.userData = { paintable: true, rough: 0.92, metal: 0, baseColor: '#15803d' };
      group.add(pot, leaf);
      paintables.push(pot, leaf);
      colliders.push({ minX: px - 0.38, maxX: px + 0.38, minZ: pz - 0.38, maxZ: pz + 0.38, topY: 1.55 });
    });

    // Glowing fluorescent ceiling panels (awesome for Glow Paint!)
    for (const lx of [-10, 0, 10]) {
      for (const lz of [-10, 0, 10]) {
        const panel = new THREE.Mesh(
          geo(new THREE.BoxGeometry(2.6, 0.08, 1.2)),
          track(new THREE.MeshBasicMaterial({ color: '#fffde0' })),
        );
        panel.position.set(lx, ceilingY - 0.05, lz);
        panel.userData = { paintable: true, rough: 0.1, metal: 0, baseColor: '#fffde0' };
        group.add(panel);
        paintables.push(panel);
      }
    }

    addHunterBooth('#736a42', '#facc15', ceilingY);
    hideSpots.push(
      { x: -8.5, z: -5.75, rotY: 0, pose: 'tpose' },
      { x: 3.75, z: -8.0, rotY: -Math.PI / 2, pose: 'lean' },
      { x: 5.5, z: 3.25, rotY: 0, pose: 'stand' },
      { x: -8.75, z: 6.2, rotY: Math.PI / 2, pose: 'tuck' },
      { x: -11.5, z: -11.4, rotY: 0, pose: 'crouch' },
      { x: -5.5, z: -11.4, rotY: 0, pose: 'bend' },
      { x: -3.5, z: 7.8, rotY: 0, pose: 'crouch' },
      { x: -15.6, z: -5.9, rotY: Math.PI / 2, pose: 'stand' },
      { x: 11.2, z: -1.2, rotY: -Math.PI / 2, pose: 'tuck' },
      { x: -2.5, z: 2.6, rotY: 0, pose: 'sit' },
      { x: 12.5, z: -11.4, rotY: 0, pose: 'lean' },
      { x: 0, z: -17.0, rotY: 0, pose: 'handsup' },
    );
  } else if (mapId === 'drain' || mapId === 'neon') {
    ceilingY = 4.6;
    scene.background = new THREE.Color('#0c1220');
    scene.fog = new THREE.Fog('#0c1220', 22, 60);

    const amb = new THREE.AmbientLight('#cbd5e1', 0.62);
    const hemi = new THREE.HemisphereLight('#93c5fd', '#475569', 0.52);
    const sun = track(new THREE.DirectionalLight('#bae6fd', 0.44)); // (frees its shadow map)
    sun.position.set(4, 18, -4);
    sun.castShadow = true;
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.03;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 2, far: 40 });
    group.add(amb, hemi, sun);
    lights.push(amb, hemi, sun);

    const floor = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(36, 36)),
      mat({ map: track(concreteTex('#3b4659', '#1e293b', 6, 6)), roughness: 0.48, metalness: 0.18 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData = { paintable: true, rough: 0.48, metal: 0.18 };
    group.add(floor);
    paintables.push(floor);

    const wallMat = mat({ map: track(concreteTex('#475569', '#1f2937', 5, 2)), roughness: 0.78 });
    const ceilMat = mat({ color: '#1e293b', roughness: 0.9 });
    addShell(ceilingY, wallMat, ceilMat);

    // Hazard strip along lower walls
    const hazMat = mat({ map: track(hazardTex(12, 1)), roughness: 0.5 });
    addBox(35.2, 0.35, 0.1, 0, 0.45, -17.55, hazMat, { collide: false, cast: false });
    addBox(35.2, 0.35, 0.1, 0, 0.45, 17.55, hazMat, { collide: false, cast: false });
    addBox(0.1, 0.35, 35.2, -17.55, 0.45, 0, hazMat, { collide: false, cast: false });
    addBox(0.1, 0.35, 35.2, 17.55, 0.45, 0, hazMat, { collide: false, cast: false });

    // Glossy metallic pipes & industrial pillars (great for Metallic/Roughness matching!)
    const pipeCols = ['#06b6d4', '#f97316', '#22c55e', '#e11d48', '#3b82f6', '#eab308'];
    [
      [-8, -7],
      [0, -7],
      [8, -7],
      [-8, 4],
      [0, 4],
      [8, 4],
    ].forEach(([px, pz], i) => {
      const col = pipeCols[i % pipeCols.length];
      addBox(
        1.8,
        ceilingY,
        1.8,
        px,
        ceilingY / 2,
        pz,
        mat({ color: col, roughness: 0.16, metalness: 0.84 }),
        {
          rough: 0.16,
          metal: 0.84,
          baseColor: col,
        },
      );
    });

    // Overhead horizontal metal pipes for clinging & visual density
    const steelMat = mat({ color: '#64748b', roughness: 0.24, metalness: 0.78 });
    for (const pz of [-11, -2, 8]) {
      addBox(34, 0.55, 0.55, 0, ceilingY - 0.55, pz, steelMat, { collide: false, rough: 0.24, metal: 0.78 });
    }

    // Oil barrels & wooden pallets (stepped heights!)
    const barrelCols = ['#dc2626', '#0284c7', '#16a34a', '#ca8a04'];
    [
      [-13.2, -12.5],
      [-11.8, -12.5],
      [13.4, -12.2],
      [14.8, -12.2],
      [-12.5, 9.5],
      [-3.2, 9.5],
    ].forEach(([bx, bz], i) => {
      const col = barrelCols[i % barrelCols.length];
      const cyl = new THREE.Mesh(
        geo(new THREE.CylinderGeometry(0.55, 0.55, 1.25, 16)),
        mat({ color: col, roughness: 0.28, metalness: 0.6 }),
      );
      cyl.position.set(bx, 0.625, bz);
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      cyl.userData = { paintable: true, rough: 0.28, metal: 0.6, baseColor: col };
      group.add(cyl);
      paintables.push(cyl);
      colliders.push({ minX: bx - 0.55, maxX: bx + 0.55, minZ: bz - 0.55, maxZ: bz + 0.55, topY: 1.25 });
    });
    const palletMat = mat({ map: track(crateTex('#854d0e', '#451a03')), roughness: 0.85 });
    addBox(3.4, 0.85, 2.2, -4.5, 0.425, -1.5, palletMat, { topY: 0.85 });
    addBox(2.2, 1.75, 2.0, 15.2, 0.875, -6.5, steelMat, { topY: 1.75, rough: 0.24, metal: 0.78 });

    // Traffic cones, extra clustered barrels & stacked industrial crates
    [
      [-5.8, 3.2],
      [3.8, -4.8],
      [-1.6, 7.6],
      [11.2, 0.6],
    ].forEach(([cx, cz]) => {
      const cone = new THREE.Mesh(
        geo(new THREE.ConeGeometry(0.32, 0.92, 12)),
        mat({ color: '#f97316', roughness: 0.65 }),
      );
      cone.position.set(cx, 0.46, cz);
      cone.castShadow = true;
      cone.receiveShadow = true;
      cone.userData = { paintable: true, rough: 0.65, metal: 0, baseColor: '#f97316' };
      group.add(cone);
      paintables.push(cone);
      colliders.push({ minX: cx - 0.3, maxX: cx + 0.3, minZ: cz - 0.3, maxZ: cz + 0.3, topY: 0.92 });
    });
    addBox(1.3, 1.1, 1.3, 13.6, 0.55, -2.2, palletMat, { topY: 1.1 });
    addBox(1.1, 0.95, 1.1, 13.6, 1.58, -2.2, palletMat, { topY: 2.05 });
    addBox(1.4, 1.0, 1.4, -14.8, 0.5, -4.4, steelMat, { topY: 1.0, rough: 0.24, metal: 0.78 });
    [
      [-15.8, -11.5, '#0ea5e9'],
      [-14.4, -11.2, '#f97316'],
    ].forEach(([bx, bz, col]) => {
      const cyl = new THREE.Mesh(
        geo(new THREE.CylinderGeometry(0.52, 0.52, 1.2, 14)),
        mat({ color: col, roughness: 0.28, metalness: 0.55 }),
      );
      cyl.position.set(bx, 0.6, bz);
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      cyl.userData = { paintable: true, rough: 0.28, metal: 0.55, baseColor: col };
      group.add(cyl);
      paintables.push(cyl);
      colliders.push({ minX: bx - 0.52, maxX: bx + 0.52, minZ: bz - 0.52, maxZ: bz + 0.52, topY: 1.2 });
    });

    // Glowing cyan/amber tunnel strips (great for Glow Paint!)
    for (const [lx, lz, col] of [
      [-10, -10, '#22d3ee'],
      [10, -10, '#f97316'],
      [-8, 6, '#34d399'],
      [6, 8, '#facc15'],
    ]) {
      const strip = new THREE.Mesh(
        geo(new THREE.BoxGeometry(2.2, 0.14, 0.3)),
        track(new THREE.MeshBasicMaterial({ color: col })),
      );
      strip.position.set(lx, ceilingY - 0.12, lz);
      group.add(strip);
      const pl = new THREE.PointLight(col, 0.72, 16);
      pl.position.set(lx, 3.6, lz);
      group.add(pl);
      lights.push(pl);
    }

    addHunterBooth('#0f172a', '#22d3ee', ceilingY);
    hideSpots.push(
      { x: -8, z: -5.8, rotY: 0, pose: 'stand' },
      { x: 0, z: -5.8, rotY: 0, pose: 'lean' },
      { x: 8, z: -5.8, rotY: 0, pose: 'stand' },
      { x: -8, z: 5.2, rotY: 0, pose: 'crouch' },
      { x: 0, z: 5.2, rotY: 0, pose: 'tuck' },
      { x: 8, z: 5.2, rotY: 0, pose: 'handsup' },
      { x: -12.5, z: -11.3, rotY: 0, pose: 'crouch' },
      { x: -4.5, z: -1.5, rotY: 0, pose: 'sprawl' },
      { x: 14.1, z: -10.8, rotY: 0, pose: 'tuck' },
      { x: -17.0, z: -3, rotY: Math.PI / 2, pose: 'tpose' },
      { x: -17.0, z: 9, rotY: Math.PI / 2, pose: 'lean' },
      { x: 15.2, z: -6.5, rotY: -Math.PI / 2, pose: 'statue' },
    );
  } else {
    // Toy & Candy Loft
    ceilingY = 5.0;
    scene.background = new THREE.Color('#2d3e5f');
    scene.fog = new THREE.Fog('#2d3e5f', 26, 66);

    const amb = new THREE.AmbientLight('#fff8eb', 0.72);
    const hemi = new THREE.HemisphereLight('#fff6d6', '#d6c6b8', 0.55);
    const sun = track(new THREE.DirectionalLight('#fff4d8', 0.38)); // (frees its shadow map)
    sun.position.set(-4, 20, 4);
    sun.castShadow = true;
    sun.shadow.bias = -0.0015;
    sun.shadow.normalBias = 0.03;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 2, far: 42 });
    group.add(amb, hemi, sun);
    lights.push(amb, hemi, sun);

    const floor = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(36, 36)),
      mat({ map: track(checkerTex('#f0ece1', '#d8d1c2', 8, 6, 6)), roughness: 0.55, metalness: 0.02 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.userData = { paintable: true, rough: 0.55, metal: 0.02 };
    group.add(floor);
    paintables.push(floor);

    const rug = new THREE.Mesh(
      geo(new THREE.PlaneGeometry(14, 10)),
      mat({
        map: track(sunsetStripesTex(['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'])),
        roughness: 0.96,
      }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-1, 0.02, 0);
    rug.receiveShadow = true;
    rug.userData = { paintable: true, rough: 0.96, metal: 0 };
    group.add(rug);
    paintables.push(rug);

    const wallMat = mat({ map: track(stripesTex('#fef3c7', '#bfdbfe', true, 12, 3, 1)), roughness: 0.85 });
    const ceilMat = mat({ color: '#e0f2fe', roughness: 0.9 });
    addShell(ceilingY, wallMat, ceilMat);

    // Oversized ABC toy blocks & stepped climbs
    const blocks = [
      [-9, -8, 3.0, '#ef4444', '#991b1b', 'A'],
      [-5.6, -8.5, 2.2, '#3b82f6', '#1e40af', 'B'],
      [-8.5, -4.6, 2.2, '#facc15', '#a16207', 'C'],
      [7, -9, 3.0, '#22c55e', '#166534', 'X'],
      [10.8, -8.2, 2.4, '#ec4899', '#9d174d', 'Y'],
      [-10.5, 7.5, 3.0, '#a855f7', '#6b21a8', 'Z'],
      [2.5, 6.5, 2.6, '#f97316', '#9a3412', '7'],
      [5.6, 6.5, 2.6, '#14b8a6', '#115e59', '4'],
      [0.5, -11.5, 2.4, '#f43f5e', '#881337', '9'],
    ];
    for (const [bx, bz, s, bg, bd, ch] of blocks) {
      addBox(s, s, s, bx, s / 2, bz, mat({ map: track(toyBlockTex(bg, bd, ch)), roughness: 0.55 }), {
        rough: 0.55,
        metal: 0,
        baseColor: bg,
        topY: s,
      });
    }
    // Stepped helper crates
    addBox(1.6, 1.0, 1.6, -3.4, 0.5, -8.5, mat({ color: '#facc15', roughness: 0.55 }), { topY: 1.0 });
    addBox(1.5, 1.75, 1.5, -5.6, 0.875, -6.5, mat({ color: '#10b981', roughness: 0.55 }), { topY: 1.75 });
    addBox(1.8, 0.95, 1.8, -14.7, 0.475, 7.6, mat({ color: '#f97316', roughness: 0.6 }), { topY: 0.95 });
    addBox(1.8, 1.85, 2.2, -14.7, 0.925, 9.7, mat({ color: '#38bdf8', roughness: 0.6 }), { topY: 1.85 });

    // Plush cushions
    [
      [-1.5, 0.5, '#ef4444'],
      [-13.2, -1.5, '#3b82f6'],
      [-4.2, 12.2, '#22c55e'],
      [11.5, 1.5, '#facc15'],
    ].forEach(([cx, cz, col]) => {
      const m = new THREE.Mesh(
        geo(new THREE.SphereGeometry(1.45, 18, 12)),
        mat({ color: col, roughness: 0.92 }),
      );
      m.scale.set(1, 0.52, 1);
      m.position.set(cx, 0.6, cz);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData = { paintable: true, rough: 0.92, metal: 0, baseColor: col };
      group.add(m);
      paintables.push(m);
      colliders.push({ minX: cx - 1.1, maxX: cx + 1.1, minZ: cz - 1.1, maxZ: cz + 1.1, topY: 1.05 });
    });

    // 2 Round play tables (hide underneath in real shadow!) + 6 same-scale plush dolls!
    addRoundTable(-3.2, -3.4, 1.85, 1.18, '#60a5fa');
    addRoundTable(8.6, 2.2, 1.85, 1.18, '#fb7185');
    [
      [-4.6, -2.5, 0.5, '#3b82f6', 1.24],
      [-2.1, -4.6, -0.4, '#ec4899', 1.18],
      [-1.4, -2.1, 1.1, '#facc15', 1.22],
      [7.4, 1.4, 0.3, '#34d399', 1.24],
      [9.7, 3.2, -0.9, '#a78bfa', 1.18],
      [10.2, 1.0, 1.4, '#fb923c', 1.28],
    ].forEach(([px, pz, ry, col, sc]) => {
      addPlushFigurine(px, pz, ry, col, sc);
    });

    addMural(6, 3.2, -10, 2.6, -17.5, 0, track(polkaTex('#fb7185', '#fef08a', 6)), { frameColor: '#f59e0b' });
    addMural(6, 3.2, 9, 2.6, -17.5, 0, track(mondrianTex(6)), { frameColor: '#ef4444' });
    addMural(6, 3.2, -17.5, 2.6, 0, Math.PI / 2, track(checkerTex('#22c55e', '#ffffff', 6)), {
      frameColor: '#2563eb',
    });

    addHunterBooth('#3b82f6', '#fde047', ceilingY);
    hideSpots.push(
      { x: -9, z: -6.1, rotY: 0, pose: 'crouch' },
      { x: -5.6, z: -7.0, rotY: 0, pose: 'stand' },
      { x: 7, z: -7.0, rotY: 0, pose: 'tuck' },
      { x: 10.8, z: -6.6, rotY: 0, pose: 'sit' },
      { x: -10.5, z: 9.4, rotY: 0, pose: 'stand' },
      { x: 2.5, z: 8.2, rotY: 0, pose: 'crouch' },
      { x: 5.6, z: 8.2, rotY: 0, pose: 'sit' },
      { x: -10, z: -16.9, rotY: 0, pose: 'tpose' },
      { x: 9, z: -16.9, rotY: 0, pose: 'handsup' },
      { x: -16.9, z: 0, rotY: Math.PI / 2, pose: 'tpose' },
      { x: -1, z: 2.2, rotY: 0, pose: 'sprawl' },
      { x: -3.4, z: -8.5, rotY: 0, pose: 'bend' },
    );
  }

  scene.add(group);

  return {
    id: mapId,
    ceilingY,
    group,
    colliders,
    paintables,
    spawns,
    hunterSpawn,
    hideSpots,
    setBoothOpen(open) {
      if (!boothDoor) return;
      boothDoor.visible = !open;
      if (boothDoor.userData.collider) boothDoor.userData.collider.active = !open;
    },
    dispose() {
      scene.remove(group);
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {}
      }
    },
  };
}
