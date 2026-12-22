/* Looking at what is being sculpted: STUDIO.show(geometry), STUDIO.pic(name, [angle, height, distance]...). */
/* global THREE */
window.STUDIO = (() => {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(1280, 720);
  r.outputEncoding = THREE.sRGBEncoding;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.shadowMap.enabled = true;
  document.body.prepend(r.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x23262a);
  const key = new THREE.DirectionalLight(0xfff0dd, 2.4);
  key.position.set(-1.5, 3.2, -2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 0.1, far: 9 });
  key.shadow.normalBias = 0.01;
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.6);
  rim.position.set(2, 2, 3);
  scene.add(key, rim, new THREE.HemisphereLight(0xbcc8d8, 0x4a4038, 0.6));
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(4, 40).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 }),
  );
  floor.receiveShadow = true;
  scene.add(floor);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const U = { uB: { value: new THREE.Color(0x12161d) }, uG: { value: new THREE.Color(0x4fd0ff) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aF, aS; varying vec4 vF, vS;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF; vS = aS;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vF, vS; uniform vec3 uB, uG;
float on(float v){ float d = (v - 0.5) * 0.04; float w = max(fwidth(d) * 0.7, 0.0003); return smoothstep(-w, w, d); }
float line(float v, float h){ float d = abs((v - 0.5) * 0.04); float w = max(fwidth(d), 0.0003); return 1.0 - smoothstep(h, h + w, d); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  diffuseColor.rgb = mix(diffuseColor.rgb, uB * vS.w, on(vS.x)) * (1.0 - 0.75 * line(vS.y, 0.0011));`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vF.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vF.w * 0.6;')
      .replace(
        '#include <emissivemap_fragment>',
        `{ float d = (vF.z - 0.5) * 0.04; float run = smoothstep(-0.0165, -0.0135, d); totalEmissiveRadiance += uG * max(on(vF.z), run * line(vF.y, 0.0022)) * 1.6; }`,
      );
  };
  // robots: plainer than in the game, enough to judge the shapes
  const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  iron.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 aF, aS; varying vec4 vF, vS; varying vec3 vP;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF; vS = aS; vP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vF, vS; varying vec3 vP;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3), vF.z > 0.8 ? 0.6 : 0.0);
  if (vS.y > 0.01) diffuseColor.rgb = fract(dot(vP, vec3(1.0)) * vS.y * 20.0) < 0.5 ? vec3(0.6, 0.28, 0.02) : vec3(0.015);
  if (vS.x > 0.5) diffuseColor.rgb = vec3(0.02);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vF.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vF.y * 0.5;')
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += vec3(1.0, 0.06, 0.02) * max(0.0, vF.w * 2.0 - 1.0) * 1.6;',
      );
  };
  const cam = new THREE.PerspectiveCamera(30, 1280 / 720, 0.05, 50);
  let now = [];
  return {
    scene,
    U,
    show(...gs) {
      now.forEach((m) => scene.remove(m));
      now = gs.map((g) => {
        const m = new THREE.Mesh(g, g.attributes.uv ? iron : mat);
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
        return m;
      });
      return gs.map((g) => [g.attributes.position.count, g.index.count / 3]);
    },
    /** Several views side by side in one picture. */
    async pic(name, ...views) {
      const W = 1280 / views.length;
      r.setScissorTest(true);
      views.forEach(([a, h, d, y = h], i) => {
        cam.aspect = W / 720;
        cam.position.set(Math.sin(a) * d, h, -Math.cos(a) * d);
        cam.lookAt(0, y, 0);
        cam.updateProjectionMatrix();
        r.setViewport(i * W, 0, W, 720);
        r.setScissor(i * W, 0, W, 720);
        r.render(scene, cam);
      });
      const b = await new Promise((q) => r.domElement.toBlob(q, 'image/jpeg', 0.92));
      await fetch('http://bench.localhost:8870/shot/' + name, { method: 'POST', body: b, mode: 'no-cors' });
      return name;
    },
  };
})();
