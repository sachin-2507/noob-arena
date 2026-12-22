/* What stands in the streets: cars and trees, taken from the shapes the other Noob Arena games share, put into one
   mesh each (its paint, trim, wheels and lamps are told apart by numbers at its points) and their small pictures.
   Per point: aF = [roughness, metal, how much of it is the car's own colour, light it gives], aS = [has a picture, 0, 0, 1]. */
/* global THREE, REAL, CARS */
(() => {
  'use strict';
  /** Several plain geometries as one, points that are the same joined. parts: [geometry, {color, rough, metal, own, glow, pic, at}]. */
  function join(parts) {
    const P = [];
    const [N, C, U, F, S, I] = [[], [], [], [], [], []];
    const seen = new Map();
    const c = new THREE.Color();
    for (const [g0, o] of parts) {
      if (!g0) continue;
      const g = g0.index ? g0.toNonIndexed() : g0;
      const A = g.attributes;
      const m = o.at || new THREE.Matrix4();
      const nm = new THREE.Matrix3().getNormalMatrix(m);
      const [p, n] = [new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < A.position.count; i++) {
        p.fromBufferAttribute(A.position, i).applyMatrix4(m);
        n.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize();
        c.copy(REAL.C(o.color || '#ffffff'));
        if (A.color) c.multiply(new THREE.Color(A.color.getX(i), A.color.getY(i), A.color.getZ(i)));
        const uv = A.uv && o.pic ? [A.uv.getX(i) * (o.uv || 1), A.uv.getY(i) * (o.uv || 1)] : [0, 0];
        const row = [
          p.x,
          p.y,
          p.z,
          n.x,
          n.y,
          n.z,
          c.r,
          c.g,
          c.b,
          ...uv,
          o.rough ?? 0.6,
          o.metal ?? 0,
          o.own ?? 0,
          o.glow ?? 0,
          o.pic ? 1 : 0,
        ];
        const key = row.map((x) => Math.round(x * 2000)).join();
        let k = seen.get(key);
        if (k === undefined) {
          seen.set(key, (k = P.length / 3));
          P.push(p.x, p.y, p.z);
          N.push(n.x, n.y, n.z);
          C.push(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b));
          U.push(...uv);
          F.push(...row.slice(11, 15));
          S.push(row[15], 0, 0, 1);
        }
        I.push(k);
      }
    }
    const g = new THREE.BufferGeometry();
    const put = (name, a, w) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, w));
    put('position', P, 3);
    put('normal', N, 3);
    put('color', C, 3);
    put('uv', U, 2);
    put('aF', F, 4);
    put('aS', S, 4);
    g.setIndex(I);
    return g;
  }
  const turned = new THREE.Matrix4().makeRotationY(Math.PI); // (the game's things look towards -z)

  /** Every kind of car, each one mesh. */
  function cars() {
    const kinds = ['sedan', 'hatch', 'suv', 'muscle', 'taxi', 'police', 'van'];
    const list = [];
    for (const k of kinds) {
      const p = CARS.parts(k);
      const d = p.spec;
      const at = turned;
      const wheel = CARS.wheelSpots(d).map(([x, y, z]) => [
        p.wheel,
        {
          pic: 1,
          rough: 0.6,
          metal: 0.15,
          at: turned
            .clone()
            .multiply(
              new THREE.Matrix4()
                .makeTranslation(x, y, z)
                .multiply(new THREE.Matrix4().makeRotationX(x * 7 + z * 3)),
            ),
        },
      ]);
      const box = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
      const top = [];
      if (k === 'taxi')
        top.push([
          box(0.7, 0.2, 0.28, 0, p.roof + 0.11, -d.len * 0.04),
          { color: '#ffd98a', rough: 0.3, glow: 0.7, at },
        ]);
      if (k === 'police') {
        top.push([box(1.3, 0.06, 0.3, 0, p.roof + 0.04, -d.len * 0.04), { color: '#17191b', at }]);
        top.push([
          box(0.5, 0.11, 0.26, 0.38, p.roof + 0.11, -d.len * 0.04),
          { color: '#ff1a10', rough: 0.2, glow: 0.9, at },
        ]);
        top.push([
          box(0.5, 0.11, 0.26, -0.38, p.roof + 0.11, -d.len * 0.04),
          { color: '#1040ff', rough: 0.2, glow: 0.9, at },
        ]);
      }
      list.push(
        join([
          [p.paint, { rough: 0.34, metal: 0.45, own: 1, at }],
          [p.cabin, { color: '#2a2a2d', rough: 0.95, at }],
          [p.trim, { pic: 1, rough: 0.52, metal: 0.2, at }],
          [p.decal, { pic: 1, rough: 0.35, metal: 0.1, at }],
          [p.head, { color: '#e8e6dc', rough: 0.14, metal: 0.2, glow: 0.35, at }],
          [p.tail, { color: '#c01210', rough: 0.14, metal: 0.2, glow: 0.45, at }],
          ...wheel,
          ...top,
          [p.side, { color: '#4a5a68', rough: 0.04, metal: 0.5, at }],
          [p.shield, { color: '#39444e', rough: 0.04, metal: 0.7, at }],
        ]),
      );
    }
    return {
      S: { geo: list[0], names: [], spec: {}, look: {}, more: { kinds } },
      extra: list.slice(1),
      pics: { cars: CARS.M.trim.map.image },
    };
  }

  /** Street trees: for each its wood and its leaves. */
  function trees() {
    const list = [];
    let [wood, leaf] = [];
    const grow = [
      ['oak', 5, { h: 7.4, r: 2.5 }],
      ['oak', 21, { h: 6.6, r: 2.2 }],
      ['birch', 8, { h: 7.8, r: 1.9, bark: '#a49884' }],
    ];
    for (const [kind, seed, o] of grow) {
      const b = new REAL.Batch();
      REAL.TREES[kind](b, REAL.rng(seed), o);
      const parts = b.build().children;
      const L = parts.find(
        (m) => m.material.alphaTest || m.material.alphaToCoverage || m.material.map.image.width < 300,
      );
      const W = parts.find((m) => m !== L);
      wood = W.material.map.image;
      leaf = L.material.map.image;
      list.push(
        join([[W.geometry, { pic: 1, uv: 0.1, rough: 0.9 }]]),
        join([[L.geometry, { pic: 1, rough: 0.8 }]]),
      );
    }
    return {
      S: { geo: list[0], names: [], spec: {}, look: {}, more: { count: grow.length } },
      extra: list.slice(1),
      pics: { bark: wood, leaf },
    };
  }

  /** [name, Blob] of every file. */
  window.STREET = async () => {
    const out = [];
    for (const [name, make] of [
      ['cars', cars],
      ['trees', trees],
    ]) {
      const { S, extra, pics } = make();
      out.push([`${name}.bin`, await SCULPT.file(SCULPT.pack(S, extra))]);
      for (const [n, im] of Object.entries(pics)) {
        const c = document.createElement('canvas');
        const [w, h] = ([c.width, c.height] = [im.width, im.height]);
        const g = c.getContext('2d');
        const save = async (as, kind) => out.push([as, await new Promise((r) => c.toBlob(r, kind, 0.9))]);
        if (!im.data) {
          g.drawImage(im, 0, 0);
          await save(`${n}.png`, 'image/png');
          continue;
        }
        // told as numbers, bottom row first: the colours in one picture, what is there and what is not in another
        for (const part of n === 'leaf' ? ['', '-a'] : ['']) {
          const px = g.createImageData(w, h);
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const [i, o] = [((h - 1 - y) * w + x) * 4, (y * w + x) * 4];
              for (let k = 0; k < 3; k++) px.data[o + k] = im.data[i + (part ? 3 : k)];
              px.data[o + 3] = 255;
            }
          g.putImageData(px, 0, 0);
          await save(`${n}${part}.jpg`, 'image/jpeg');
        }
      }
    }
    return out;
  };
})();
