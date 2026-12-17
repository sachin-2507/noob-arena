/* Palmora: street food carts. A hot dog cart and an ice cream cart or two in the park and on the beach front, each
   with a vendor behind it. Built to a real cart's proportions: a stainless body about 1.6 m long and 0.8 m deep at
   counter height on two spoked wheels at one end and a stand at the other, a push handle, steam-table lids or the
   freezer's round hatches on top, a printed panel on the customer's side, and a striped octagonal umbrella on a
   pole. People walking by stop for one now and then; you can buy one too, and it does you good. All the carts are
   one merged mesh for the metal, one for the fabric and one for the printing: three draws for the lot */
'use strict';

const VEND = { carts: [], built: false, next: 1 };
const VEND_KIND = {
  hotdog: {
    name: 'hot dog',
    price: 5,
    heal: 25,
    umb: [0xd8262a, 0xf4c21f],
    body: 0xc9ced3,
    band: 0xd8262a,
    v: 0,
  },
  icecream: {
    name: 'ice cream',
    price: 4,
    heal: 15,
    umb: [0x2f86d6, 0xf4f4f0],
    body: 0xf2f3f0,
    band: 0x6fb7e8,
    v: 0.5,
  },
};
// where they stand: x, z, which way the serving side faces, what they sell
const VEND_SPOTS = [
  { x: 77.5, z: -185.2, h: 0, k: 'hotdog' }, // the park's east gate, on the grass by the path in
  { x: 5.6, z: -103, h: -Math.PI / 2, k: 'icecream' }, // the park's north gate, by the path
  { x: 645, z: 45, h: -Math.PI / 2, k: 'icecream' }, // the top of the beach, facing the promenade
  { x: 645, z: -315, h: -Math.PI / 2, k: 'hotdog' },
];

function VEND_tex() {
  return canvasTex(512, 256, (g, w) => {
    const panel = (y, bg, fg, text, draw) => {
      g.fillStyle = bg;
      g.fillRect(0, y, w, 128);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(0, y, w, 10);
      g.fillStyle = fg;
      g.font = '900 58px "Trebuchet MS", "Segoe UI", sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(text, 150, y + 58);
      g.font = '700 22px "Trebuchet MS", "Segoe UI", sans-serif';
      draw(y);
    };
    panel(0, '#c81f24', '#ffd23a', 'HOT DOGS', (y) => {
      g.fillText('ALL BEEF  ·  SODAS  ·  $5', 152, y + 104);
      // a hot dog in a bun, with mustard
      g.fillStyle = '#e8b66a';
      g.beginPath();
      g.ellipse(72, y + 66, 56, 22, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#a8442a';
      g.beginPath();
      g.ellipse(72, y + 58, 60, 11, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#ffd23a';
      g.lineWidth = 4;
      g.beginPath();
      for (let i = 0; i <= 10; i++) g.lineTo(22 + i * 10, y + 57 + (i % 2 ? -4 : 4));
      g.stroke();
    });
    panel(128, '#7cc4ef', '#ffffff', 'ICE CREAM', (y) => {
      g.fillText('CONES  ·  LOLLIES  ·  $4', 152, y + 104);
      // a cone with two scoops
      g.fillStyle = '#d99b55';
      g.beginPath();
      g.moveTo(48, y + 62);
      g.lineTo(96, y + 62);
      g.lineTo(72, y + 118);
      g.fill();
      for (const [x, yy, c] of [
        [60, 52, '#f6c3d4'],
        [84, 52, '#fff6e0'],
        [72, 34, '#8a5a3b'],
      ]) {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, y + yy, 18, 0, Math.PI * 2);
        g.fill();
      }
    });
  });
}

// one cart, in its own frame: long along x, the serving side +z, the vendor's side -z
function VEND_cart(K, M, F) {
  const metal = K.body,
    DARK = 0x1d1d1d,
    STEEL = 0xb9bfc5;
  // the body, the counter shelf on the vendor's side, and a band of the cart's colour round it
  VH_box(M, metal, 1.6, 0.62, 0.8, 0, 0.64, 0);
  VH_box(M, K.band, 1.62, 0.1, 0.82, 0, 0.5, 0);
  VH_box(M, STEEL, 1.66, 0.03, 0.86, 0, 0.96, 0);
  VH_box(M, STEEL, 1.2, 0.025, 0.22, 0, 0.9, -0.52);
  if (K === VEND_KIND.hotdog) {
    // the steam table: two hinged lids and the bun drawer, and the bottles of ketchup and mustard
    for (const x of [-0.38, 0.32]) {
      VH_cyl(M, STEEL, 0.17, 0.17, 0.5, x, 0.98, 0.02, 0, 0, Math.PI / 2, 12);
      VH_box(M, DARK, 0.06, 0.03, 0.03, x, 1.16, 0.02);
    }
    VH_cyl(F, 0xd8262a, 0.03, 0.03, 0.17, 0.68, 1.06, 0.2, 0, 0, 0, 8);
    VH_cyl(F, 0xf4c21f, 0.03, 0.03, 0.17, 0.68, 1.06, 0.1, 0, 0, 0, 8);
    VH_box(F, 0xf4f4f4, 0.1, 0.12, 0.08, 0.68, 1.03, -0.08);
  } else {
    // the freezer: two round hatches with chrome rims, and a stack of cones under a dome
    for (const x of [-0.38, 0.32]) {
      VH_cyl(M, STEEL, 0.2, 0.2, 0.04, x, 0.99, 0.02, 0, 0, 0, 16);
      VH_cyl(M, 0xe9edf0, 0.18, 0.18, 0.05, x, 1.02, 0.02, 0, 0, 0, 16);
      VH_box(M, DARK, 0.09, 0.025, 0.03, x, 1.055, 0.15);
    }
    VH_cyl(F, 0xd99b55, 0.04, 0.012, 0.16, 0.7, 1.06, 0.05, Math.PI, 0, 0, 8);
    VH_cyl(F, 0xd99b55, 0.04, 0.012, 0.16, 0.7, 1.1, 0.05, Math.PI, 0, 0, 8);
  }
  // two spoked wheels at one end, and the stand at the other, and the push handle
  for (const s of [-1, 1]) {
    const z = s * 0.45;
    VH_cyl(M, DARK, 0.29, 0.29, 0.05, 0.52, 0.29, z, Math.PI / 2, 0, 0, 18);
    VH_cyl(M, STEEL, 0.25, 0.25, 0.055, 0.52, 0.29, z, Math.PI / 2, 0, 0, 18);
    VH_cyl(M, 0x7d8388, 0.22, 0.22, 0.06, 0.52, 0.29, z, Math.PI / 2, 0, 0, 18);
    for (let k = 0; k < 6; k++)
      VH_box(M, STEEL, 0.012, 0.44, 0.012, 0.52, 0.29, z + s * 0.01, 0, 0, (k * Math.PI) / 6);
    VH_cyl(M, STEEL, 0.04, 0.04, 0.07, 0.52, 0.29, z, Math.PI / 2, 0, 0, 10);
    VH_box(M, STEEL, 0.035, 0.34, 0.035, -0.68, 0.17, s * 0.32);
    VH_box(M, DARK, 0.08, 0.025, 0.08, -0.68, 0.012, s * 0.32);
    VH_box(M, STEEL, 0.24, 0.025, 0.025, -0.9, 0.86, s * 0.3, 0, 0, -0.3);
  }
  VH_cyl(M, DARK, 0.022, 0.022, 0.68, -1.01, 0.9, 0, Math.PI / 2, 0, 0, 8);
  // the umbrella: a pole up through the middle, eight panels in the cart's two colours, a ferrule at the top
  VH_cyl(M, STEEL, 0.02, 0.02, 1.55, 0, 1.72, 0, 0, 0, 0, 8);
  const R = 1.05,
    yr = 2.25,
    ya = 2.62;
  for (let k = 0; k < 8; k++) {
    const a0 = ((k - 0.5) * Math.PI) / 4,
      a1 = ((k + 0.5) * Math.PI) / 4,
      am = (k * Math.PI) / 4;
    // each panel a shallow dome: apex, the rim at the ribs, and the hem dipping between them
    const P = [
      0,
      ya,
      0,
      Math.sin(a0) * R,
      yr,
      Math.cos(a0) * R,
      Math.sin(am) * R * 0.97,
      yr - 0.04,
      Math.cos(am) * R * 0.97,
      0,
      ya,
      0,
      Math.sin(am) * R * 0.97,
      yr - 0.04,
      Math.cos(am) * R * 0.97,
      Math.sin(a1) * R,
      yr,
      Math.cos(a1) * R,
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    VH_add(F, g, K.umb[k % 2]);
    g.dispose();
    // the rib under the seam, from the top of the pole down to the rim, just inside the fabric
    VH_tube(
      M,
      0x8d9297,
      0.007,
      [0, ya - 0.035, 0],
      [Math.sin(a0) * R * 0.99, yr - 0.018, Math.cos(a0) * R * 0.99],
    );
  }
  VH_cyl(M, STEEL, 0.03, 0.01, 0.1, 0, ya + 0.04, 0, 0, 0, 0, 8);
  // a cooler box on the ground at the vendor's end, and a little paper bin
  VH_box(F, K === VEND_KIND.hotdog ? 0x2f6fd0 : 0xf0f0ea, 0.5, 0.34, 0.34, -0.55, 0.17, -0.75);
  VH_box(F, 0xf0f0ea, 0.52, 0.05, 0.36, -0.55, 0.36, -0.75);
}

function VEND_build() {
  VEND.built = true;
  const metal = [],
    fabric = [],
    print = [];
  const quad = (w, h, v0, v1) => {
    const q = new THREE.PlaneGeometry(w, h),
      uv = q.attributes.uv;
    uv.setXY(0, 0, v1);
    uv.setXY(1, 1, v1);
    uv.setXY(2, 0, v0);
    uv.setXY(3, 1, v0);
    return q;
  };
  for (const s of VEND_SPOTS) {
    const K = VEND_KIND[s.k],
      M = VH_geo(),
      F = VH_geo();
    VEND_cart(K, M, F);
    const y = groundAt(s.x, s.z),
      m4 = new THREE.Matrix4().makeRotationY(s.h).setPosition(s.x, y, s.z);
    metal.push(VH_build(M).applyMatrix4(m4));
    fabric.push(VH_build(F).applyMatrix4(m4));
    // the printed panel on the customer's side
    print.push(
      quad(1.34, 0.42, 0.5 - K.v, 1 - K.v)
        .translate(0, 0.66, 0.405)
        .applyMatrix4(m4),
    );
    const c = { ...s, K, y, vendor: null, away: 0 };
    VEND.carts.push(c);
    // you bump into the cart, not through it
    const ch = Math.cos(s.h),
      sh = Math.sin(s.h);
    for (const lx of [-0.45, 0.4])
      addCol({ cx: s.x + lx * ch, cz: s.z - lx * sh, r: 0.5, y0: y - 0.2, y1: y + 1.0 });
    addCol({ cx: s.x, cz: s.z, r: 0.08, y0: y - 0.2, y1: y + 2.6 }, true);
  }
  const mk = (list, mat) => {
    const m = new THREE.Mesh(mergeGeos(list), mat);
    m.castShadow = m.receiveShadow = Q().shadows;
    WORLD.add(m);
    for (const g of list) g.dispose();
    return m;
  };
  mk(
    metal,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: Q().env ? 0.55 : 0.2 }),
  );
  mk(fabric, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  mk(print, new THREE.MeshStandardMaterial({ map: VEND_tex(), roughness: 0.6 }));
}
// a point by the cart in its frame: lx along it, lz out to the serving side
function VEND_at(c, lx, lz) {
  const ch = Math.cos(c.h),
    sh = Math.sin(c.h);
  return { x: c.x + lx * ch + lz * sh, z: c.z - lx * sh + lz * ch };
}

function VEND_update(dt) {
  if (STATE !== 'play') return;
  if (!VEND.built && !LAZY_run(VEND_build)) return;
  const me = playerXYZ(),
    day = S.time > 8 && S.time < 21;
  if ((VEND.next -= dt) > 0) return;
  VEND.next = 0.5;
  for (const c of VEND.carts) {
    const d = Math.hypot(c.x - me.x, c.z - me.z);
    const v = c.vendor;
    if (v && (v.gone || v.vend !== c)) c.vendor = null;
    // the vendor: at work by day when you're about, set out where you won't see them appear
    if (!c.vendor && day && d < 90 && !PL.indoor && (d > 55 || !TR_inView(c.x, c.z, 0.2))) {
      const b = VEND_block(c);
      if (!b) continue;
      const at = VEND_at(c, -0.15, -0.85),
        p = TR_newPed(makePerson(randomLook()), at.x, at.z, b, {});
      Object.assign(p, { state: 'vend', vend: c, vrole: 'staff', vx0: at.x, vz0: at.z });
      p.h = c.h;
      c.vendor = p;
    }
    // closing time: the vendor goes home
    if (c.vendor && !day && c.vendor.state === 'vend') {
      c.vendor.state = 'walk';
      c.vendor.vend = null;
      c.vendor = null;
    }
    // a customer at the counter now and then: someone already there when you look over (none of the carts is on a
    // pavement people walk round, so they don't come from the crowd)
    if (
      c.vendor &&
      c.vendor.state === 'vend' &&
      d > 25 &&
      d < 90 &&
      !PEDS.some((q) => q.vend === c && q.vrole === 'cust') &&
      PEDS.length < Q().peds + 2 && // (one or two over the crowd's size: the crowd is about the streets, not here)
      Math.random() < 0.08 &&
      (d > 60 || !TR_inView(c.x, c.z, 0.2))
    ) {
      const at = VEND_at(c, rand(-0.45, 0.45), 1.0),
        p = TR_newPed(makePerson(randomLook()), at.x, at.z, VEND_block(c), {});
      Object.assign(p, { state: 'vend', vend: c, vrole: 'cust', vx0: at.x, vz0: at.z, vT: rand(8, 14) });
      p.h = c.h + Math.PI;
    }
    // a passer-by stopping for one now and then
    if (c.vendor && c.vendor.state === 'vend' && d < 80 && Math.random() < 0.12) {
      for (const p of PEDS) {
        if (
          p.state !== 'walk' ||
          p.vend ||
          p.busq ||
          p.cop ||
          p.gang ||
          p.mug ||
          p.vig ||
          p.dog ||
          p.buddy ||
          p.lead
        )
          continue;
        if (d2(p.x, p.z, c.x, c.z) > 9 * 9 || PEDS.some((q) => q.vend === c && q.vrole === 'cust')) continue;
        const at = VEND_at(c, rand(-0.45, 0.45), 1.0);
        Object.assign(p, { state: 'vend', vend: c, vrole: 'cust', vx0: at.x, vz0: at.z, vT: rand(5, 8) });
        break;
      }
    }
  }
}
function VEND_block(c) {
  let best = null,
    bd = Infinity;
  for (const b of PED_BLOCKS) {
    const cx = (b.x0 + b.x1) / 2,
      cz = (b.z0 + b.z1) / 2,
      d = d2(cx, cz, c.x, c.z);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}
const VEND_O = { tx: 0, tz: 0, spd: 0, mode: 'idle', faceH: null, pose: null };
function VEND_think(p, dt) {
  const o = VEND_O,
    c = p.vend;
  o.tx = o.tz = undefined;
  o.spd = 0;
  o.mode = 'idle';
  o.pose = null;
  // to their place (behind the cart, or at the counter), then facing the cart's other side
  if (Math.hypot(p.vx0 - p.x, p.vz0 - p.z) > 0.3) {
    o.tx = p.vx0;
    o.tz = p.vz0;
    o.spd = 1.2;
    o.mode = 'walk';
    o.faceH = null;
  } else if (p.vrole === 'staff') {
    // serving: facing the counter, and you when you come up to it
    const me = playerXYZ();
    o.faceH = Math.hypot(me.x - c.x, me.z - c.z) < 4 ? Math.atan2(me.x - p.x, me.z - p.z) : c.h;
  } else {
    o.faceH = c.h + Math.PI;
    o.pose = 'wait';
    if ((p.vT -= dt) <= 0) {
      p.state = 'walk';
      p.vend = null;
    }
  }
  return o;
}

function VEND_actions(list) {
  if (PL.state !== 'foot' || PL.indoor || !VEND.built) return;
  const me = playerXYZ();
  for (const c of VEND.carts) {
    const f = VEND_at(c, 0, 1.0);
    if (d2(me.x, me.z, f.x, f.z) > 2.2 * 2.2) continue;
    const v = c.vendor;
    if (!v || v.state !== 'vend' || v.vend !== c || Math.hypot(v.x - v.vx0, v.z - v.vz0) > 0.6) continue;
    list.push({ label: `Buy a ${c.K.name} · ${money(c.K.price)}`, run: () => VEND_buy(c), pri: 3 });
  }
}
function VEND_buy(c) {
  const K = c.K;
  if (!spend(K.price)) return toast('Not enough money.');
  sfx('cash');
  const was = S.health;
  S.health = Math.min(100, S.health + K.heal);
  toast(
    S.health > was
      ? `${K === VEND_KIND.hotdog ? 'A hot dog with mustard' : 'A double scoop'}. +${Math.round(S.health - was)} health`
      : K === VEND_KIND.hotdog
        ? 'A hot dog with mustard. Just what you needed.'
        : 'A double scoop. Lovely in the sun.',
    2200,
  );
}
