/* The three creatures: their sculpted shapes (assets/beasts, made in sculpt/) put on bones, with eyes that blink.
   BEAST.ready is done once all of them are here; BEAST.rig(id) gives one that can move. */

const BEAST = (() => {
  const shapes = {};
  const { C, LOW } = REAL;
  const pictures = [];
  const picture = (name, srgb) => {
    let done;
    pictures.push(new Promise((ok) => (done = ok)));
    const t = new THREE.TextureLoader().load(`assets/beasts/${name}.jpg`, done, undefined, done);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.flipY = false;
    t.anisotropy = LOW ? 2 : 6;
    return t;
  };
  let shellMat;
  /** The stone shell's own material. */
  const stone = () =>
    (shellMat ||= REAL.patch(
      new THREE.MeshStandardMaterial({
        map: picture('shell_color', true),
        normalMap: picture('shell_nor'),
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.9,
        vertexColors: true,
      }),
    ));

  /** A creature on its bones. The game calls the side at -x left, and so do the bones. */
  function rig(id) {
    const D = shapes[id];
    const { root, by, mesh, mat } = FLESH.body(D);
    const e = D.eye;
    const h = D.spec.head.p;
    const at = (s) => [e.at[0] * s, e.at[1] - h[1], e.at[2] - h[2]];
    const eyes = FLESH.eyes(at(1), e.r, e, e.turn);
    by.head.add(eyes);
    // upper lids that come down over the eyes now and then
    const lidGeo = new THREE.SphereGeometry(e.r * 1.07, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const lidMat = REAL.patch(new THREE.MeshStandardMaterial({ roughness: 0.6 }));
    lidMat.color.copy(C(D.lid));
    const lids = [1, -1].map((s) => {
      const l = new THREE.Mesh(lidGeo, lidMat);
      l.position.set(...at(s));
      l.rotation.set(-0.75, e.turn * s, 0, 'YXZ');
      by.head.add(l);
      return l;
    });
    const limb = (n, mid, end) => Object.assign(by[n], { elbow: by[mid], knee: by[mid], end: by[end] });
    if (D.extra[0]) {
      const m = new THREE.Mesh(D.extra[0], stone());
      m.castShadow = m.receiveShadow = true;
      by.shell.add(m);
    }
    return {
      id,
      root,
      by,
      body: by.body,
      chest: by.chest || null,
      head: by.head,
      neck: by.neck || null,
      jaw: by.jaw,
      armL: limb('armL', 'elbowL', 'handL'),
      armR: limb('armR', 'elbowR', 'handR'),
      legL: limb('legL', 'kneeL', 'footL'),
      legR: limb('legR', 'kneeR', 'footR'),
      tailSegs: D.tail.map((n) => by[n]),
      shell: by.shell || null,
      lids,
      mesh,
      mat,
      hip: D.spec.body.p[1],
      spec: D.spec,
    };
  }
  stone();
  const ready = Promise.all([
    ...pictures,
    ...['magmaw', 'zippit', 'boulderback'].map(async (id) => {
      shapes[id] = await FLESH.load(`assets/beasts/${id}${LOW ? '-low' : ''}.bin`);
    }),
  ]);
  return { ready, rig, shapes };
})();
