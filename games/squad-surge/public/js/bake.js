// Draw-call reduction for procedural rigs: under every joint, merge the static parts that share a
// material into one mesh (keeping their local transforms). Joints stay separate, so animation works.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ATTRS = ['position', 'normal', 'uv'];

function clean(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) if (!ATTRS.includes(name)) g.deleteAttribute(name);
  if (!g.attributes.uv)
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/** Merge mesh leaves per (parent joint, material). `keep` = meshes that must stay separate. */
export function bakeRig(root, keep = new Set()) {
  const parents = new Set();
  root.traverse((o) => {
    if (o.isMesh && o.children.length === 0 && !keep.has(o) && o.parent) parents.add(o.parent);
  });
  let before = 0;
  let after = 0;
  for (const parent of parents) {
    const groups = new Map();
    for (const c of parent.children) {
      if (!c.isMesh || c.children.length || keep.has(c) || Array.isArray(c.material)) continue;
      const key = c.material.uuid + (c.castShadow ? 's' : 'n');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    }
    for (const list of groups.values()) {
      before += list.length;
      if (list.length < 2) {
        after += list.length;
        continue;
      }
      const geos = list.map((m) => {
        m.updateMatrix();
        const g = clean(m.geometry);
        g.applyMatrix4(m.matrix);
        return g;
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) {
        after += list.length;
        continue;
      }
      const m = new THREE.Mesh(merged, list[0].material);
      m.castShadow = list[0].castShadow;
      m.receiveShadow = true;
      for (const x of list) {
        parent.remove(x);
        x.geometry.dispose();
      }
      geos.forEach((g) => g.dispose());
      parent.add(m);
      after++;
    }
  }
  return { before, after };
}

/**
 * Rigid skinning: turn every static part of a rig into one SkinnedMesh per material, each vertex bound
 * (weight 1) to the joint the part hung from. The joints become the skeleton's bones and keep
 * animating as before, but a whole character costs a handful of draw calls. `keep` stays as is.
 */
export function skinRig(root, keep = new Set()) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const leaves = [];
  root.traverse((o) => {
    if (o.isMesh && !o.isSkinnedMesh && o.children.length === 0 && !keep.has(o) && !Array.isArray(o.material))
      leaves.push(o);
  });
  if (!leaves.length) return { meshes: 0, bones: 0 };
  const bones = [];
  const boneIdx = new Map();
  const groups = new Map();
  for (const m of leaves) {
    const b = m.parent;
    if (!boneIdx.has(b)) {
      boneIdx.set(b, bones.length);
      bones.push(b);
    }
    const key = m.material.uuid + (m.castShadow ? 's' : 'n');
    if (!groups.has(key)) groups.set(key, { mat: m.material, cast: m.castShadow, list: [] });
    groups.get(key).list.push(m);
  }
  const skeleton = new THREE.Skeleton(bones);
  const M = new THREE.Matrix4();
  let meshes = 0;
  for (const g of groups.values()) {
    const geos = g.list.map((m) => {
      const geo = clean(m.geometry);
      geo.applyMatrix4(M.multiplyMatrices(inv, m.matrixWorld));
      const n = geo.attributes.position.count;
      const si = new Uint16Array(n * 4);
      const sw = new Float32Array(n * 4);
      const bi = boneIdx.get(m.parent);
      for (let i = 0; i < n; i++) {
        si[i * 4] = bi;
        sw[i * 4] = 1;
      }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      return geo;
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((x) => x.dispose());
    if (!merged) continue;
    const sm = new THREE.SkinnedMesh(merged, g.mat);
    sm.castShadow = g.cast;
    sm.receiveShadow = true;
    root.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(skeleton, sm.matrixWorld);
    // generous bounds: limbs swing outside the bind pose
    merged.computeBoundingSphere();
    sm.boundingSphere = merged.boundingSphere.clone();
    sm.boundingSphere.radius *= 1.6;
    meshes++;
  }
  for (const m of leaves) {
    m.parent.remove(m);
    m.geometry.dispose();
  }
  return { meshes, bones: bones.length };
}
