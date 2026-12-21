// Official-style MECCHA CHAMELEON avatars with 3 body types (Standard, Cube, Chubby),
// 512×512 non-overlapping UV atlas, per-stroke Glow/Emissive Paint canvas, Eraser,
// See-Through Tracing (3), Red/Blue Answer Time glow, Clone snapshots, and Paint Shotgun Hunter.
import { POSES, clamp, lerp, rgbToHex } from './logic.js';

export const ATLAS_SIZE = 512;
const EXPORT_SIZE = 256;

// Non-overlapping pixel rectangles [x0, y0, x1, y1] in top-down canvas coordinates.
export const PART_RECTS = {
  head: [0, 0, 170, 170],
  torso: [170, 0, 512, 256],
  lArm: [0, 170, 170, 340],
  rArm: [0, 340, 170, 512],
  lLeg: [170, 256, 341, 512],
  rLeg: [341, 256, 512, 512],
};

function remapUVs(geo, rect) {
  const [x0, y0, x1, y1] = rect;
  const pad = 0.004;
  const u0 = x0 / ATLAS_SIZE + pad;
  const u1 = x1 / ATLAS_SIZE - pad;
  const vTop = 1 - y0 / ATLAS_SIZE - pad;
  const vBot = 1 - y1 / ATLAS_SIZE + pad;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = clamp(uv.getX(i), 0, 1);
    const v = clamp(uv.getY(i), 0, 1);
    uv.setXY(i, lerp(u0, u1, u), lerp(vBot, vTop, v));
  }
  uv.needsUpdate = true;
  return geo;
}

function drawPatternDab(ctx, cx, cy, r, { color, pattern = 'solid', opacity = 1, spray = false }) {
  ctx.save();
  ctx.globalAlpha = clamp(opacity, 0.05, 1);

  if (spray) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(0.5, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = clamp(opacity * 0.35, 0.04, 0.65);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = clamp(opacity * 0.65, 0.08, 0.9);
    ctx.fillStyle = color;
    const n = Math.max(18, Math.round(r * 1.4));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.pow(Math.random(), 0.7) * r;
      const sr = 0.8 + Math.random() * Math.max(1.5, r * 0.07);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (pattern === 'soft') {
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  } else if (pattern === 'stripes') {
    ctx.fillStyle = color;
    const step = Math.max(6, Math.round(r * 0.28));
    for (let y = Math.floor(cy - r); y < cy + r; y += step * 2) {
      ctx.fillRect(cx - r, y, r * 2, step);
    }
  } else if (pattern === 'dots') {
    ctx.fillStyle = color;
    const step = Math.max(10, Math.round(r * 0.42));
    for (let y = Math.floor((cy - r) / step) * step; y <= cy + r; y += step) {
      for (let x = Math.floor((cx - r) / step) * step; x <= cx + r; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, step * 0.26, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'check') {
    ctx.fillStyle = color;
    const step = Math.max(8, Math.round(r * 0.34));
    for (let y = Math.floor((cy - r) / step) * step; y <= cy + r; y += step) {
      for (let x = Math.floor((cx - r) / step) * step; x <= cx + r; x += step) {
        if ((Math.round(x / step) + Math.round(y / step)) % 2 === 0) {
          ctx.fillRect(x, y, step, step);
        }
      }
    }
  } else if (pattern === 'speckle') {
    ctx.fillStyle = color;
    const n = Math.max(14, Math.round(r * 1.4));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r;
      const sr = 1.2 + Math.random() * Math.max(2.5, r * 0.14);
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ctx.restore();
}

function makeNameTag(text, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(10, 14, 26, 0.72)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 40, 20);
  ctx.fill();
  ctx.font = '800 24px "Exo 2", sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || '').slice(0, 14), 128, 29);
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.8, 0.4, 1);
  return sp;
}

const exportCanvas = document.createElement('canvas');
exportCanvas.width = EXPORT_SIZE;
exportCanvas.height = EXPORT_SIZE;
const exportCtx = exportCanvas.getContext('2d');

/** A small picture of a paint canvas that always fits: the room drops any message over 64 KB. */
function exportImage(source, maxLen) {
  exportCtx.drawImage(source, 0, 0, EXPORT_SIZE, EXPORT_SIZE);
  let url = '';
  for (const q of [0.68, 0.5, 0.32, 0.18, 0.08]) {
    for (const type of ['image/webp', 'image/jpeg']) {
      const u = exportCanvas.toDataURL(type, q);
      // (Safari cannot write WebP and hands back a PNG)
      if (!u.startsWith(`data:${type}`)) continue;
      if (u.length <= maxLen) return u;
      url = u;
    }
  }
  return url;
}

function makeCapsuleLathe(rTop, rBot, bodyLen, capRTop, capRBot, radialSegs = 22) {
  const pts = [];
  const half = bodyLen * 0.5;
  const capSteps = 7;
  for (let i = 0; i <= capSteps; i++) {
    const a = -Math.PI / 2 + (i / capSteps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.004, Math.cos(a) * rBot), -half + Math.sin(a) * capRBot));
  }
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    pts.push(new THREE.Vector2(lerp(rBot, rTop, t), lerp(-half, half, t)));
  }
  for (let i = 0; i <= capSteps; i++) {
    const a = (i / capSteps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.004, Math.cos(a) * rTop), half + Math.sin(a) * capRTop));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs, Math.PI, Math.PI * 2);
  geo.computeVertexNormals();
  return geo;
}

export function createChameleonAvatar({
  name = 'Camo',
  isLocal = false,
  bodyType = 'standard',
  isClone = false,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#f5f5f5';
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  // Per-stroke Glow / Emissive Paint canvas (black = unlit matte/gloss, colored = glows in dark!)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = ATLAS_SIZE;
  glowCanvas.height = ATLAS_SIZE;
  const glowCtx = glowCanvas.getContext('2d', { willReadFrequently: true });
  glowCtx.fillStyle = '#000000';
  glowCtx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  const tex = new THREE.CanvasTexture(canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.flipY = true;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;

  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.encoding = THREE.sRGBEncoding;
  glowTex.flipY = true;
  glowTex.wrapS = THREE.ClampToEdgeWrapping;
  glowTex.wrapT = THREE.ClampToEdgeWrapping;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: glowTex,
    emissiveIntensity: 0.0,
    roughness: 1.0,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });

  let hasGlowPaint = false;
  let revealState = null; // null | 'survived' | 'caught'
  let xrayOn = false;
  let seeThroughOn = false;
  const syncMaterialState = () => {
    mat.depthTest = !xrayOn;
    mat.depthWrite = !(xrayOn || seeThroughOn);
    mat.transparent = !!(xrayOn || seeThroughOn);
    mat.opacity = seeThroughOn ? 0.36 : xrayOn ? 0.92 : 1.0;
    if (revealState === 'survived') {
      mat.emissiveMap = null;
      mat.emissive.set('#ff1744');
      mat.emissiveIntensity = 1.05;
    } else if (revealState === 'caught') {
      mat.emissiveMap = null;
      mat.emissive.set('#00b0ff');
      mat.emissiveIntensity = 1.0;
    } else if (xrayOn) {
      mat.emissiveMap = null;
      mat.emissive.set('#22d3ee');
      mat.emissiveIntensity = 0.6;
    } else {
      mat.emissiveMap = glowTex;
      mat.emissive.set('#ffffff');
      mat.emissiveIntensity = hasGlowPaint ? 0.95 : 0.0;
    }
    mat.needsUpdate = true;
    for (const m of meshes) m.renderOrder = xrayOn ? 999 : 0;
  };

  const group = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.order = 'YXZ';
  body.position.y = 0.9;
  group.add(body);

  const meshes = [];
  const addPartMesh = (parent, rawGeo, partId, pos, scale) => {
    const geo = remapUVs(rawGeo, PART_RECTS[partId]);
    const mesh = new THREE.Mesh(geo, mat);
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { partId, owner: group, isClone };
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  syncMaterialState();

  const torsoPivot = new THREE.Group();
  body.add(torsoPivot);
  const headPivot = new THREE.Group();
  torsoPivot.add(headPivot);
  let lArm;
  let rArm;
  let lLeg;
  let rLeg;

  if (bodyType === 'cube') {
    // Boxy silhouette perfect for crates, lockers, bookshelves, walls & office desks
    addPartMesh(torsoPivot, new THREE.BoxGeometry(0.56, 0.72, 0.44), 'torso', [0, 0.36, 0]);
    headPivot.position.y = 0.74;
    addPartMesh(headPivot, new THREE.BoxGeometry(0.42, 0.42, 0.4), 'head', [0, 0.21, 0]);
    const mkArm = (side, partId) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.36, 0.62, 0);
      torsoPivot.add(pivot);
      addPartMesh(pivot, new THREE.BoxGeometry(0.16, 0.64, 0.18), partId, [0, -0.3, 0]);
      return { pivot };
    };
    const mkLeg = (side, partId) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.15, 0.02, 0);
      body.add(pivot);
      addPartMesh(pivot, new THREE.BoxGeometry(0.22, 0.88, 0.24), partId, [0, -0.45, 0]);
      return { pivot };
    };
    lArm = mkArm(-1, 'lArm');
    rArm = mkArm(1, 'rArm');
    lLeg = mkLeg(-1, 'lLeg');
    rLeg = mkLeg(1, 'rLeg');
  } else if (bodyType === 'chubby') {
    // Plump rounded body great for cushions, beanbags, barrels & bushes
    addPartMesh(
      torsoPivot,
      makeCapsuleLathe(0.32, 0.34, 0.52, 0.18, 0.2, 24),
      'torso',
      [0, 0.36, 0],
      [1.06, 1, 0.96],
    );
    headPivot.position.y = 0.76;
    addPartMesh(headPivot, new THREE.SphereGeometry(0.25, 24, 18), 'head', [0, 0.22, 0], [1.05, 1.0, 1.02]);
    const mkArm = (side, partId) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.37, 0.56, 0);
      torsoPivot.add(pivot);
      addPartMesh(pivot, makeCapsuleLathe(0.12, 0.095, 0.48, 0.1, 0.095, 18), partId, [0, -0.25, 0]);
      return { pivot };
    };
    const mkLeg = (side, partId) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.16, 0.02, 0);
      body.add(pivot);
      addPartMesh(
        pivot,
        makeCapsuleLathe(0.14, 0.11, 0.72, 0.11, 0.1, 18),
        partId,
        [0, -0.44, 0],
        [1, 1, 1.08],
      );
      return { pivot };
    };
    lArm = mkArm(-1, 'lArm');
    rArm = mkArm(1, 'rArm');
    lLeg = mkLeg(-1, 'lLeg');
    rLeg = mkLeg(1, 'rLeg');
  } else {
    // Unified smooth chubby clay-doll figure (Standard) matching MECCHA CHAMELEON silhouette
    addPartMesh(
      torsoPivot,
      makeCapsuleLathe(0.28, 0.27, 0.56, 0.19, 0.19, 26),
      'torso',
      [0, 0.36, 0],
      [1.02, 1.0, 0.84],
    );
    // Soft rounded neck bridge merged smoothly under the head so there is no gap
    addPartMesh(torsoPivot, makeCapsuleLathe(0.14, 0.18, 0.16, 0.08, 0.08, 20), 'torso', [0, 0.72, 0]);
    headPivot.position.y = 0.78;
    addPartMesh(headPivot, new THREE.SphereGeometry(0.24, 24, 18), 'head', [0, 0.21, 0], [0.98, 1.02, 0.98]);
    const mkArm = (side, partId) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.285, 0.58, 0);
      torsoPivot.add(pivot);
      addPartMesh(pivot, makeCapsuleLathe(0.115, 0.098, 0.5, 0.115, 0.1, 20), partId, [0, -0.25, 0]);
      return { pivot };
    };
    const mkLeg = (side, partId) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.135, 0.06, 0);
      body.add(pivot);
      addPartMesh(
        pivot,
        makeCapsuleLathe(0.132, 0.112, 0.68, 0.125, 0.115, 20),
        partId,
        [0, -0.4, 0],
        [1.0, 1.0, 1.04],
      );
      return { pivot };
    };
    lArm = mkArm(-1, 'lArm');
    rArm = mkArm(1, 'rArm');
    lLeg = mkLeg(-1, 'lLeg');
    rLeg = mkLeg(1, 'rLeg');
  }

  const undoStack = [];
  const pushUndo = (overrideRough, overrideMetal) => {
    try {
      undoStack.push({
        img: ctx.getImageData(0, 0, ATLAS_SIZE, ATLAS_SIZE),
        glowImg: glowCtx.getImageData(0, 0, ATLAS_SIZE, ATLAS_SIZE),
        rough: typeof overrideRough === 'number' ? overrideRough : mat.roughness,
        metal: typeof overrideMetal === 'number' ? overrideMetal : mat.metalness,
        hasGlow: hasGlowPaint,
      });
      if (undoStack.length > 10) undoStack.shift();
    } catch {}
  };

  let curPose = POSES[0];
  let cachedAvg = [245, 245, 245];
  let avgDirty = true;
  let hasCustomSkin = false;
  let importSeq = 0; // pictures decode out of order: only the latest skin may land

  const tag = isLocal || isClone ? null : makeNameTag(name, '#e2e8f0');
  if (tag) {
    tag.position.y = 2.25;
    group.add(tag);
  }

  const applyDab = (cx, cy, size, opts = {}) => {
    const rect = opts.partId ? PART_RECTS[opts.partId] : null;
    const isErase = !!opts.erase;
    const isGlow = !isErase && !!opts.glow;
    const clipDraw = (targetCtx, drawFn) => {
      if (rect) {
        targetCtx.save();
        targetCtx.beginPath();
        targetCtx.rect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]);
        targetCtx.clip();
        drawFn();
        targetCtx.restore();
      } else {
        drawFn();
      }
    };
    if (isErase) {
      clipDraw(ctx, () =>
        drawPatternDab(ctx, cx, cy, size, { ...opts, color: '#f5f5f5', opacity: opts.opacity ?? 1 }),
      );
      clipDraw(glowCtx, () =>
        drawPatternDab(glowCtx, cx, cy, size, { ...opts, color: '#000000', opacity: 1 }),
      );
      glowTex.needsUpdate = true;
    } else {
      clipDraw(ctx, () => drawPatternDab(ctx, cx, cy, size, opts));
      if (isGlow) {
        clipDraw(glowCtx, () => drawPatternDab(glowCtx, cx, cy, size, opts));
        hasGlowPaint = true;
        glowTex.needsUpdate = true;
        syncMaterialState();
      } else {
        clipDraw(glowCtx, () =>
          drawPatternDab(glowCtx, cx, cy, size, { ...opts, color: '#000000', opacity: opts.opacity ?? 1 }),
        );
        glowTex.needsUpdate = true;
      }
      hasCustomSkin = true;
    }
    tex.needsUpdate = true;
    avgDirty = true;
  };

  const api = {
    group,
    body,
    meshes,
    material: mat,
    canvas,
    ctx,
    glowCanvas,
    glowCtx,
    tex,
    glowTex,
    tag,
    bodyType,
    isClone,
    get hasCustomSkin() {
      return hasCustomSkin;
    },
    get hasGlowPaint() {
      return hasGlowPaint;
    },
    saveUndo: pushUndo,
    get finish() {
      return { rough: mat.roughness, metal: mat.metalness };
    },
    setFinish(rough, metal) {
      mat.roughness = clamp(rough, 0.05, 1);
      mat.metalness = clamp(metal, 0, 1);
    },
    setSeeThrough(on) {
      seeThroughOn = !!on;
      syncMaterialState();
    },
    setCastShadow(on) {
      for (const m of meshes) m.castShadow = !!on;
    },
    setXRay(on) {
      xrayOn = !!on;
      syncMaterialState();
    },
    setRevealGlow(state) {
      revealState = state || null;
      syncMaterialState();
    },
    paintAtUV(uv, opts = {}) {
      if (!uv) return;
      const cx = clamp(uv.x, 0, 1) * ATLAS_SIZE;
      const cy = clamp(1 - uv.y, 0, 1) * ATLAS_SIZE;
      applyDab(cx, cy, clamp(opts.size || 18, 4, 84), opts);
    },
    paintStrokeUV(uv0, uv1, opts = {}) {
      if (!uv1) return;
      if (!uv0) return api.paintAtUV(uv1, opts);
      const x0 = clamp(uv0.x, 0, 1) * ATLAS_SIZE;
      const y0 = clamp(1 - uv0.y, 0, 1) * ATLAS_SIZE;
      const x1 = clamp(uv1.x, 0, 1) * ATLAS_SIZE;
      const y1 = clamp(1 - uv1.y, 0, 1) * ATLAS_SIZE;
      const size = clamp(opts.size || 18, 4, 84);
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const step = Math.max(3, size * 0.3);
      const n = Math.min(20, Math.max(1, Math.ceil(dist / step)));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        applyDab(lerp(x0, x1, t), lerp(y0, y1, t), size, opts);
      }
    },
    fillPart(partId, { color = '#f5f5f5', pattern = 'solid', opacity = 1, glow = false, undoFinish } = {}) {
      const rect = PART_RECTS[partId];
      if (!rect) return;
      pushUndo(undoFinish?.rough, undoFinish?.metal);
      const [x0, y0, x1, y1] = rect;
      const drawRect = (c, col) => {
        c.save();
        c.beginPath();
        c.rect(x0, y0, x1 - x0, y1 - y0);
        c.clip();
        if (pattern === 'solid' && opacity >= 0.99) {
          c.fillStyle = col;
          c.fillRect(x0, y0, x1 - x0, y1 - y0);
        } else {
          drawPatternDab(c, (x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0), {
            color: col,
            pattern,
            opacity,
          });
        }
        c.restore();
      };
      drawRect(ctx, color);
      drawRect(glowCtx, glow ? color : '#000000');
      if (glow) hasGlowPaint = true;
      glowTex.needsUpdate = true;
      hasCustomSkin = true;
      tex.needsUpdate = true;
      avgDirty = true;
      syncMaterialState();
    },
    fillAll({ color = '#f5f5f5', pattern = 'solid', opacity = 1, glow = false, undoFinish } = {}) {
      pushUndo(undoFinish?.rough, undoFinish?.metal);
      const drawAll = (c, col) => {
        if (pattern === 'solid') {
          c.fillStyle = col;
          c.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
        } else {
          drawPatternDab(c, ATLAS_SIZE / 2, ATLAS_SIZE / 2, ATLAS_SIZE, {
            color: col,
            pattern,
            opacity,
          });
        }
      };
      drawAll(ctx, color);
      drawAll(glowCtx, glow ? color : '#000000');
      hasGlowPaint = !!glow;
      glowTex.needsUpdate = true;
      hasCustomSkin = true;
      tex.needsUpdate = true;
      avgDirty = true;
      syncMaterialState();
    },
    undo() {
      const snap = undoStack.pop();
      if (!snap) return null;
      ctx.putImageData(snap.img, 0, 0);
      glowCtx.putImageData(snap.glowImg, 0, 0);
      mat.roughness = snap.rough;
      mat.metalness = snap.metal;
      hasGlowPaint = snap.hasGlow;
      glowTex.needsUpdate = true;
      tex.needsUpdate = true;
      avgDirty = true;
      syncMaterialState();
      return { rough: snap.rough, metal: snap.metal };
    },
    resetWhite(undoFinish) {
      pushUndo(undoFinish?.rough, undoFinish?.metal);
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
      glowCtx.fillStyle = '#000000';
      glowCtx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
      mat.roughness = 1.0;
      mat.metalness = 0.0;
      hasGlowPaint = false;
      hasCustomSkin = false;
      glowTex.needsUpdate = true;
      tex.needsUpdate = true;
      avgDirty = true;
      syncMaterialState();
    },
    averageRgb() {
      if (!avgDirty) return cachedAvg;
      avgDirty = false;
      try {
        const d = ctx.getImageData(0, 0, ATLAS_SIZE, ATLAS_SIZE).data;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let y = 8; y < ATLAS_SIZE; y += 32) {
          for (let x = 8; x < ATLAS_SIZE; x += 32) {
            const i = (y * ATLAS_SIZE + x) * 4;
            r += d[i];
            g += d[i + 1];
            b += d[i + 2];
            count++;
          }
        }
        if (count > 0) cachedAvg = [Math.round(r / count), Math.round(g / count), Math.round(b / count)];
      } catch {}
      return cachedAvg;
    },
    autoCamoPaint(bgSample, quality = 0.78) {
      const q = clamp(quality, 0.45, 0.96);
      const jitter = (1 - q) * 58;
      const [br, bg, bb] = bgSample.rgb || [140, 140, 140];
      const baseHex = rgbToHex(
        br + (Math.random() - 0.5) * jitter,
        bg + (Math.random() - 0.5) * jitter,
        bb + (Math.random() - 0.5) * jitter,
      );
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
      glowCtx.fillStyle = '#000000';
      glowCtx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
      const dabs = 18 + Math.floor(Math.random() * 14);
      const patterns = ['solid', 'soft', 'speckle', 'stripes'];
      for (let i = 0; i < dabs; i++) {
        const dr = Math.round((Math.random() - 0.5) * jitter * 1.15);
        const dg = Math.round((Math.random() - 0.5) * jitter * 1.15);
        const db = Math.round((Math.random() - 0.5) * jitter * 1.15);
        drawPatternDab(ctx, Math.random() * ATLAS_SIZE, Math.random() * ATLAS_SIZE, 28 + Math.random() * 68, {
          color: rgbToHex(br + dr, bg + dg, bb + db),
          pattern: patterns[Math.floor(Math.random() * patterns.length)],
          opacity: 0.45 + Math.random() * 0.4,
          spray: Math.random() < 0.35,
        });
      }
      if (q < 0.85) {
        ctx.fillStyle = '#f5f5f5';
        ctx.globalAlpha = (1 - q) * 0.65;
        ctx.fillRect(Math.random() * 340, Math.random() * 340, 22 + (1 - q) * 34, 16 + (1 - q) * 26);
        ctx.globalAlpha = 1;
      }
      mat.roughness = clamp((bgSample.rough ?? 0.75) + (Math.random() - 0.5) * (1 - q) * 0.45, 0.05, 1);
      mat.metalness = clamp((bgSample.metal ?? 0) + (Math.random() - 0.5) * (1 - q) * 0.3, 0, 1);
      hasGlowPaint = false;
      hasCustomSkin = true;
      glowTex.needsUpdate = true;
      tex.needsUpdate = true;
      avgDirty = true;
      syncMaterialState();
    },
    exportSkin() {
      return exportImage(canvas, 34000);
    },
    exportGlow() {
      if (!hasGlowPaint) return null;
      return exportImage(glowCanvas, 24000);
    },
    importSkin(dataUrl, rough, metal, glowUrl = null) {
      const seq = ++importSeq;
      if (typeof rough === 'number') mat.roughness = clamp(rough, 0.05, 1);
      if (typeof metal === 'number') mat.metalness = clamp(metal, 0, 1);
      if (dataUrl && typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        const img = new Image();
        img.onload = () => {
          if (seq !== importSeq) return;
          ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
          ctx.drawImage(img, 0, 0, ATLAS_SIZE, ATLAS_SIZE);
          hasCustomSkin = true;
          tex.needsUpdate = true;
          avgDirty = true;
        };
        img.src = dataUrl;
      }
      if (glowUrl && typeof glowUrl === 'string' && glowUrl.startsWith('data:image/')) {
        const gImg = new Image();
        gImg.onload = () => {
          if (seq !== importSeq) return;
          glowCtx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
          glowCtx.drawImage(gImg, 0, 0, ATLAS_SIZE, ATLAS_SIZE);
          hasGlowPaint = true;
          glowTex.needsUpdate = true;
          syncMaterialState();
        };
        gImg.src = glowUrl;
      } else {
        glowCtx.fillStyle = '#000000';
        glowCtx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
        hasGlowPaint = false;
        glowTex.needsUpdate = true;
        syncMaterialState();
      }
    },
    cloneSnapshot() {
      return {
        bodyType,
        skin: api.exportSkin(),
        glow: api.exportGlow(),
        rough: mat.roughness,
        metal: mat.metalness,
        pose: curPose.id,
      };
    },
    setPose(poseId, dt = 0.016, walkPhase = 0, moving = false) {
      const p = POSES.find((x) => x.id === poseId) || POSES[0];
      curPose = p;
      const k = dt >= 1 ? 1 : 1 - Math.exp(-dt * 12);
      const swing = moving && p.id === 'stand' ? Math.sin(walkPhase) * 0.65 : 0;

      body.position.y = lerp(
        body.position.y,
        p.hipY + (moving && p.id === 'stand' ? Math.abs(Math.sin(walkPhase)) * 0.06 : 0),
        k,
      );
      const apply = (obj, target, addX = 0) => {
        obj.rotation.x = lerp(obj.rotation.x, target[0] + addX, k);
        obj.rotation.y = lerp(obj.rotation.y, target[1], k);
        obj.rotation.z = lerp(obj.rotation.z, target[2], k);
      };
      apply(torsoPivot, p.torsoRot);
      apply(headPivot, p.headRot);
      apply(lArm.pivot, p.lArm, -swing);
      apply(rArm.pivot, p.rArm, swing);
      apply(lLeg.pivot, p.lLeg, swing);
      apply(rLeg.pivot, p.rLeg, -swing);
    },
    setBodyTilt(rotX = 0, rotZ = 0, wallFlat = false, dt = 0.016) {
      const k = dt >= 1 ? 1 : 1 - Math.exp(-dt * 12);
      body.rotation.x = lerp(body.rotation.x, rotX, k);
      body.rotation.z = lerp(body.rotation.z, rotZ, k);
      body.scale.z = lerp(body.scale.z, wallFlat ? 0.78 : 1.0, k);
    },
    getPose() {
      return curPose;
    },
    dispose() {
      tex.dispose();
      glowTex.dispose();
      mat.dispose();
      for (const m of meshes) m.geometry.dispose();
      if (tag) {
        tag.material.map.dispose();
        tag.material.dispose();
      }
    },
  };

  return api;
}

function makeShotgunCamoTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, 256, 256);
  const cols = ['#14b8a6', '#84cc16', '#f97316', '#1e293b', '#fef3c7', '#0284c7'];
  let seed = 47;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath();
    const x = rnd() * 256;
    const y = rnd() * 256;
    const rx = 18 + rnd() * 34;
    const ry = 12 + rnd() * 26;
    ctx.ellipse(x, y, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.encoding = THREE.sRGBEncoding;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * First-person colorful camo-painted Pump Shotgun attached to Hunter camera with recoil kick.
 */
export function createFirstPersonShotgun() {
  const g = new THREE.Group();
  const camoTex = makeShotgunCamoTex();
  const camoMat = new THREE.MeshStandardMaterial({
    map: camoTex,
    roughness: 0.45,
    metalness: 0.25,
  });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.25 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.85 });
  const beadMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.115, 0.42), camoMat);
  body.position.set(0, 0, -0.08);
  const barrel1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.027, 0.58, 12).rotateX(Math.PI / 2),
    camoMat,
  );
  barrel1.position.set(-0.022, 0.036, -0.44);
  const barrel2 = barrel1.clone();
  barrel2.position.x = 0.022;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 10).rotateX(Math.PI / 2), gripMat);
  tube.position.set(0, -0.015, -0.38);
  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.068, 0.2), gripMat);
  pump.position.set(0, -0.032, -0.36);
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.09), brassMat);
  port.position.set(0.05, 0.02, -0.08);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), beadMat);
  bead.position.set(0, 0.068, -0.7);
  g.add(body, barrel1, barrel2, tube, pump, port, bead);
  g.position.set(0.3, -0.25, -0.46);
  return {
    group: g,
    dispose() {
      camoTex.dispose();
      g.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    },
  };
}

/**
 * Sleek tactical Seeker avatar carrying a double-barrel Paint Shotgun.
 */
export function createHunterAvatar({ name = 'Hunter' } = {}) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.92;
  group.add(body);

  const dark = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.35, metalness: 0.65 });
  const accent = new THREE.MeshStandardMaterial({
    color: '#ff4f79',
    emissive: '#e11d48',
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.72, 18), dark);
  torso.scale.set(1, 1, 0.76);
  torso.position.y = 0.36;
  torso.castShadow = true;
  body.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 14), dark);
  head.position.y = 0.96;
  head.castShadow = true;
  body.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.12), accent);
  visor.position.set(0, 0.96, 0.2);
  body.add(visor);

  const mkArm = (side) => {
    const p = new THREE.Group();
    p.position.set(side * 0.32, 0.62, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.6, 12), dark);
    m.position.y = -0.26;
    m.castShadow = true;
    p.add(m);
    body.add(p);
    return p;
  };
  const lArm = mkArm(-1);
  const rArm = mkArm(1);

  const shotgunMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.25, metalness: 0.82 });
  const gunStock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.48), shotgunMat);
  gunStock.position.set(0, -0.45, 0.22);
  const b1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.56, 10).rotateX(Math.PI / 2),
    shotgunMat,
  );
  b1.position.set(-0.035, -0.4, 0.44);
  const b2 = b1.clone();
  b2.position.x = 0.035;
  rArm.add(gunStock, b1, b2);
  rArm.rotation.x = -0.7;

  const mkLeg = (side) => {
    const p = new THREE.Group();
    p.position.set(side * 0.15, 0.02, 0);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.86, 12), dark);
    m.position.y = -0.44;
    m.castShadow = true;
    p.add(m);
    body.add(p);
    return p;
  };
  const lLeg = mkLeg(-1);
  const rLeg = mkLeg(1);

  const alertCanvas = document.createElement('canvas');
  alertCanvas.width = 64;
  alertCanvas.height = 64;
  const alertCtx = alertCanvas.getContext('2d');
  const alertTex = new THREE.CanvasTexture(alertCanvas);
  const alertSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: alertTex, transparent: true, depthTest: false }),
  );
  alertSprite.position.y = 2.6;
  alertSprite.scale.set(0.65, 0.65, 1);
  alertSprite.visible = false;
  group.add(alertSprite);
  let lastAlert = '';

  const tag = makeNameTag(name, '#fda4af');
  tag.position.y = 2.25;
  group.add(tag);

  return {
    group,
    body,
    tag,
    setAlert(sym) {
      if (sym === lastAlert) return;
      lastAlert = sym;
      if (!sym) {
        alertSprite.visible = false;
        return;
      }
      alertSprite.visible = true;
      alertCtx.clearRect(0, 0, 64, 64);
      alertCtx.fillStyle = sym === '!' ? '#ef4444' : '#facc15';
      alertCtx.beginPath();
      alertCtx.arc(32, 32, 26, 0, Math.PI * 2);
      alertCtx.fill();
      alertCtx.fillStyle = '#0f172a';
      alertCtx.font = '900 40px "Exo 2", sans-serif';
      alertCtx.textAlign = 'center';
      alertCtx.textBaseline = 'middle';
      alertCtx.fillText(sym, 32, 35);
      alertTex.needsUpdate = true;
    },
    setWalk(phase, moving) {
      const s = moving ? Math.sin(phase) * 0.6 : 0;
      lLeg.rotation.x = s;
      rLeg.rotation.x = -s;
      lArm.rotation.x = -s * 0.7;
    },
    dispose() {
      group.traverse((o) => {
        if (o.isMesh) o.geometry.dispose();
      });
      dark.dispose();
      accent.dispose();
      shotgunMat.dispose();
      alertTex.dispose();
      alertSprite.material.dispose();
      tag.material.map.dispose();
      tag.material.dispose();
    },
  };
}
