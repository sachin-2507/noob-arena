// Fewer draw calls: meshes that never move apart are joined into one mesh per material.

/**
 * Join the meshes under `parent` that share a material (and shadow settings) into one mesh each.
 * `skip`: objects (with everything inside them) that move, blink or change on their own.
 * The originals leave the scene but keep their world position, so bullet checks can still use them.
 * Returns the new geometries, for the caller to dispose of with the rest.
 */
export function bake(parent, skip = new Set()) {
  parent.updateMatrixWorld(true);
  const inv = parent.matrixWorld.clone().invert();
  const sets = new Map();
  const walk = (o) => {
    for (const c of o.children) {
      if (skip.has(c) || !c.visible) continue;
      if (c.isMesh && !c.isInstancedMesh && !Array.isArray(c.material) && !c.children.length) {
        const key = `${c.material.uuid}|${c.castShadow}|${c.receiveShadow}|${c.renderOrder}`;
        if (!sets.has(key)) sets.set(key, []);
        sets.get(key).push(c);
      } else if (c.type === 'Group') walk(c);
    }
  };
  walk(parent);
  const made = [];
  const nm = new THREE.Matrix3();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    let nv = 0;
    let ni = 0;
    for (const o of list) {
      const g = o.geometry;
      nv += g.attributes.position.count;
      ni += g.index ? g.index.count : g.attributes.position.count;
    }
    const pos = new Float32Array(nv * 3);
    const nor = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v0 = 0;
    let i0 = 0;
    for (const o of list) {
      const { position, normal, uv: u } = o.geometry.attributes;
      m.multiplyMatrices(inv, o.matrixWorld);
      nm.getNormalMatrix(m);
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i)
          .applyMatrix4(m)
          .toArray(pos, (v0 + i) * 3);
        v.fromBufferAttribute(normal, i)
          .applyMatrix3(nm)
          .normalize()
          .toArray(nor, (v0 + i) * 3);
        if (u) {
          uv[(v0 + i) * 2] = u.getX(i);
          uv[(v0 + i) * 2 + 1] = u.getY(i);
        }
      }
      const index = o.geometry.index;
      const n = index ? index.count : position.count;
      for (let i = 0; i < n; i++) idx[i0 + i] = v0 + (index ? index.getX(i) : i);
      v0 += position.count;
      i0 += n;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mesh = new THREE.Mesh(geo, list[0].material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    mesh.renderOrder = list[0].renderOrder;
    for (const o of list) o.parent.remove(o);
    parent.add(mesh);
    made.push(geo);
  }
  return made;
}
