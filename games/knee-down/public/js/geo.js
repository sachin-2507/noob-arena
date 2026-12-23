// Geometry helpers.

/**
 * Joins geometries (already moved into place) into one, so a model costs one draw call per material.
 * Vertex colours are kept when any input has them (inputs without get white); see tint().
 */
export function mergeGeos(list) {
  const gs = list.map((g) => {
    const h = g.index ? g.toNonIndexed() : g;
    if (!h.attributes.normal) h.computeVertexNormals();
    return h;
  });
  const hasCol = gs.some((g) => g.attributes.color);
  let n = 0;
  for (const g of gs) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    uv = new Float32Array(n * 2),
    colr = hasCol ? new Float32Array(n * 3).fill(1) : null;
  let o = 0;
  for (const g of gs) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    const c = g.attributes.color;
    if (colr && c) {
      if (c.itemSize === 3) colr.set(c.array, o * 3);
      else for (let k = 0; k < c.count; k++) colr.set([c.getX(k), c.getY(k), c.getZ(k)], (o + k) * 3);
    }
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (colr) out.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  out.computeBoundingSphere();
  return out;
}

/** Gives every vertex of a geometry one colour (for merged, vertex-coloured models). Returns it. */
export function tint(g, color) {
  const c = color.isColor ? color : new THREE.Color(color);
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) a.set([c.r, c.g, c.b], k * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/**
 * A geometry that shares another's GPU buffers but has its own bounding sphere, so several
 * InstancedMeshes (one per patch of ground) can use one model and still be frustum-culled.
 */
export function shareGeo(g, radius) {
  const s = new THREE.BufferGeometry();
  s.index = g.index;
  s.attributes = g.attributes;
  s.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
  return s;
}

/** A Shape from [[x, y], ...]. */
export function shape(points) {
  const s = new THREE.Shape();
  points.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
  return s;
}

/** Mirror [[x, y], ...] across x = 0 and join, for symmetric wing outlines (right side given, root first). */
export const mirrored = (half) => [...half, ...half.map(([x, y]) => [-x, y]).reverse()];

/** Frees the GPU memory of everything in an object tree. */
export function disposeTree(root) {
  const seen = new Set();
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.userData.also) for (const g of o.userData.also) g.dispose(); // (plainer shapes for far away)
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const k of Object.keys(m)) {
        const v = m[k];
        if (v && v.isTexture && !seen.has(v)) {
          seen.add(v);
          v.dispose();
        }
      }
      if (m.uniforms)
        for (const u of Object.values(m.uniforms)) if (u.value && u.value.isTexture) u.value.dispose();
      m.dispose();
    }
  });
}
