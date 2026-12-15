/* Palmora places: walk-in interiors for shops and homes, and the menus for buying clothes, haircuts,
   jewellery, food, vehicles and property. Interiors are built far from the city the first time you enter. */
'use strict';

const ROOM_LIGHT = new THREE.PointLight(0xfff1dc, 0, 40, 1.4);
scene.add(ROOM_LIGHT);
const ROOMS = {};
let roomN = 0;
const ENTERABLE = {
  clothes: 1,
  barber: 1,
  mart: 1,
  diner: 1,
  pizza: 1,
  jewel: 1,
  cars: 1,
  boats: 1,
  planes: 1,
  home: 1,
};
const ROOM_STYLE = {
  clothes: { floor: 0xe9e2d6, wall: 0xf6c9cf, w: 18, d: 14 },
  barber: { floor: 0x2d2d2d, wall: 0xbfdcf2, w: 12, d: 12 },
  mart: { floor: 0xdedede, wall: 0xf9e8b0, w: 16, d: 14 },
  diner: { floor: 0xc9433a, wall: 0xf8d2b4, w: 16, d: 12 },
  pizza: { floor: 0xd9c9a8, wall: 0xffe0c0, w: 12, d: 10 },
  jewel: { floor: 0x1f1b2e, wall: 0xe2d4f2, w: 12, d: 10 },
  cars: { floor: 0xeeeeee, wall: 0xffffff, w: 26, d: 20 },
  boats: { floor: 0xbcd7e6, wall: 0xbfdcf2, w: 14, d: 12 },
  planes: { floor: 0xcfd6dc, wall: 0xdfe7ee, w: 18, d: 14 },
  home: { floor: 0x9b7653, wall: 0xf3efe6, w: 16, d: 14 },
};
function buildRoom(p) {
  if (ROOMS[p.type + (p.type === 'home' ? p.id : '')]) return ROOMS[p.type + (p.type === 'home' ? p.id : '')];
  const st = ROOM_STYLE[p.type];
  const ox = 5000 + roomN * 80,
    oz = 5000;
  roomN++;
  const g = new THREE.Group();
  const W = st.w,
    D = st.d,
    H = 4.2;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), mat(st.floor, { roughness: 0.5 }));
  floor.position.set(0, -0.1, 0);
  floor.receiveShadow = true;
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), mat(0xfafafa));
  ceil.position.set(0, H + 0.1, 0);
  g.add(floor, ceil);
  const wm = mat(st.wall, { roughness: 0.9 });
  const walls = [
    [0, -D / 2, W, 0.3],
    [0, D / 2, W, 0.3],
    [-W / 2, 0, 0.3, D],
    [W / 2, 0, 0.3, D],
  ];
  for (const [x, z, w, d] of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wm);
    m.position.set(x, H / 2, z);
    m.receiveShadow = true;
    g.add(m);
    addCol({
      x0: ox + x - w / 2,
      x1: ox + x + w / 2,
      z0: oz + z - d / 2,
      z1: oz + z + d / 2,
      y0: -1,
      y1: H + 0.5,
    });
  }
  addCol({ x0: ox - W / 2, x1: ox + W / 2, z0: oz - D / 2, z1: oz + D / 2, y0: H, y1: H + 0.4, noTop: true });
  // ceiling lights
  for (let x = -W / 2 + 4; x < W / 2 - 2; x += 6) {
    const l = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.06, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    l.position.set(x, H - 0.05, 0);
    g.add(l);
  }
  // the door you came in by (on the -z wall)
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 0.1), mat(0x2b3d4a));
  door.position.set(0, 1.3, -D / 2 + 0.2);
  g.add(door);
  const R = {
    g,
    ox,
    oz,
    W,
    D,
    H,
    exit: { x: ox, z: oz - D / 2 + 1.6 },
    counter: { x: ox, z: oz + D / 2 - 2.6 },
    spots: {},
  };
  const counter = (x, z, w, c) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.05, 0.8), mat(c || 0x6b4f3a, { roughness: 0.5 }));
    m.position.set(x, 0.52, z);
    m.castShadow = true;
    g.add(m);
    addCol({ x0: ox + x - w / 2, x1: ox + x + w / 2, z0: oz + z - 0.4, z1: oz + z + 0.4, y1: 1.05 });
  };
  const box = (x, y, z, w, h, d, c, solid) => {
    const m = new THREE.Mesh(BOX, mat(c, { roughness: 0.6 }));
    m.scale.set(w, h, d);
    m.position.set(x, y + h / 2, z);
    m.castShadow = true;
    g.add(m);
    if (solid)
      addCol({ x0: ox + x - w / 2, x1: ox + x + w / 2, z0: oz + z - d / 2, z1: oz + z + d / 2, y1: y + h });
    return m;
  };
  const clerk = (x, z, look) => {
    const P = makePerson(look || randomLook());
    P.root.position.set(x, 0, z);
    P.root.rotation.y = Math.PI;
    g.add(P.root);
    R.clerk = P;
  };
  const t = p.type;
  if (t !== 'home') {
    counter(0, D / 2 - 3.4, 4, t === 'jewel' ? 0x2a2440 : undefined);
    clerk(0, D / 2 - 2.2);
    R.counter = { x: ox, z: oz + D / 2 - 4.4 };
  }
  if (t === 'clothes') {
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const z = -D / 2 + 3 + k * 3;
        box(sx * (W / 2 - 2.5), 0, z, 0.08, 1.5, 2.6, 0x999999);
        for (let c = 0; c < 6; c++)
          box(sx * (W / 2 - 2.5), 0.6, z - 1.1 + c * 0.44, 0.45, 0.9, 0.08, pick(CLOTH_COLS));
        addCol({
          x0: ox + sx * (W / 2 - 2.5) - 0.4,
          x1: ox + sx * (W / 2 - 2.5) + 0.4,
          z0: oz + z - 1.4,
          z1: oz + z + 1.4,
          y1: 1.6,
        });
      }
    for (const x of [-2.5, 2.5]) {
      const m = makePerson(randomLook());
      m.root.position.set(x, 0, 0.5);
      g.add(m.root);
      box(x, 0, 0.5, 0.9, 0.05, 0.9, 0xffffff, true);
    }
    box(W / 2 - 0.2, 0.2, 2, 0.05, 2.4, 1.6, 0xcfe8ff);
  } else if (t === 'barber') {
    for (const x of [-3.5, 0, 3.5]) {
      box(x, 0, -0.5, 0.8, 0.5, 0.8, 0x222222);
      box(x, 0.5, -0.5, 0.7, 0.15, 0.7, 0xc0392b);
      box(x, 0.65, -0.85, 0.7, 0.8, 0.1, 0xc0392b);
      box(x, 1.2, -D / 2 + 0.3, 1.2, 1.4, 0.05, 0xcfe8ff);
    }
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 1.4, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff3344, emissiveIntensity: 0.3 }),
    );
    pole.position.set(-W / 2 + 0.5, 1.6, -D / 2 + 1);
    g.add(pole);
  } else if (t === 'mart' || t === 'pizza' || t === 'diner') {
    if (t === 'mart')
      for (const x of [-4, 0, 4]) {
        box(x, 0, -0.5, 1, 1.9, 5, 0xd0d0d0, true);
        for (let y = 0; y < 3; y++)
          for (let z = -2; z <= 2; z++)
            box(
              x + (Math.random() < 0.5 ? -0.3 : 0.3),
              0.3 + y * 0.55,
              -0.5 + z * 0.9,
              0.35,
              0.4,
              0.6,
              pick([0xd62f3f, 0x2fa84f, 0xffd23f, 0x2d6cdf, 0xf28b1d, 0xffffff]),
            );
      }
    else
      for (const x of [-W / 2 + 2.5, W / 2 - 2.5])
        for (const z of [-2.5, 1]) {
          box(x, 0, z, 1.6, 0.75, 1.2, 0xf5f5f5, true);
          box(x - 1.2, 0, z, 0.5, 0.95, 1.2, t === 'diner' ? 0xc9433a : 0x2fa84f);
          box(x + 1.2, 0, z, 0.5, 0.95, 1.2, t === 'diner' ? 0xc9433a : 0x2fa84f);
        }
    const fridge = box(W / 2 - 0.6, 0, D / 2 - 3, 0.8, 2.2, 2.4, 0xffffff, true);
    fridge.material = new THREE.MeshStandardMaterial({
      color: 0xe8f4ff,
      emissive: 0x8fc8ff,
      emissiveIntensity: 0.4,
    });
  } else if (t === 'jewel') {
    for (const x of [-3, 3]) {
      box(x, 0, 0, 2.2, 0.9, 0.9, 0x2a2440, true);
      const glass = box(x, 0.9, 0, 2.2, 0.4, 0.9, 0xffffff);
      glass.material = CLEAR;
      for (let k = 0; k < 4; k++) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12), GOLD);
        r.position.set(ox * 0 + x - 0.75 + k * 0.5, 1.0, 0);
        g.add(r);
      }
    }
  } else if (t === 'cars' || t === 'boats' || t === 'planes') {
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(t === 'planes' ? 7 : 4, t === 'planes' ? 7 : 4, 0.2, 40),
      mat(0xdddddd, { metalness: 0.5, roughness: 0.3 }),
    );
    stand.position.set(0, 0.1, 0.5);
    g.add(stand);
    R.stand = stand;
    R.counter = { x: ox + W / 2 - 3, z: oz - D / 2 + 3 };
    if (R.clerk) {
      R.clerk.root.position.set(W / 2 - 3, 0, -D / 2 + 4.5);
      R.clerk.root.rotation.y = -Math.PI * 0.75;
    }
    addCol({ cx: ox, cz: oz + 0.5, r: t === 'planes' ? 6.5 : 3.6, y1: 0.3 });
  } else if (t === 'home') {
    box(-W / 2 + 2, 0, D / 2 - 2.5, 2.4, 0.6, 3.2, 0xffffff, true); // bed
    box(-W / 2 + 2, 0.6, D / 2 - 1.2, 2.2, 0.3, 0.6, 0x2d6cdf);
    box(W / 2 - 1.5, 0, D / 2 - 1, 2.4, 2.4, 0.8, 0x6b4f3a, true); // wardrobe
    box(0, 0, 0.5, 3, 0.8, 1, 0x556b2f, true); // sofa
    box(0, 0, 3, 2, 0.5, 0.8, 0x3a3a3a, true);
    const tv = box(0, 0.5, D / 2 - 0.3, 2.4, 1.4, 0.1, 0x111111);
    tv.material = new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: 0x2a6cff,
      emissiveIntensity: 0.3,
    });
    box(W / 2 - 3, 0, -D / 2 + 1, 4, 0.95, 0.7, 0xdddddd, true); // kitchen
    R.bed = { x: ox - W / 2 + 2, z: oz + D / 2 - 4.6 };
    R.wardrobe = { x: ox + W / 2 - 1.5, z: oz + D / 2 - 2.2 };
    R.counter = null;
  }
  g.position.set(ox, 0, oz);
  g.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true;
  });
  scene.add(g);
  const key = p.type + (p.type === 'home' ? p.id : '');
  ROOMS[key] = R;
  return R;
}

/* ---------------- going in and out ---------------- */
function enterPlace(p) {
  const R = buildRoom(p);
  fadeThen(() => {
    PL.indoor = { place: p, room: R };
    placePlayer(R.exit.x, R.exit.z + 1, 0, 0);
    CAM.yaw = 0;
    CAM.pitch = 0.2;
    ROOM_LIGHT.position.set(R.ox, R.H - 0.6, R.oz);
    ROOM_LIGHT.intensity = 2.2;
    sfx('door');
    setTouchMode('foot');
  });
}
function leavePlace() {
  const p = PL.indoor.place;
  fadeThen(() => {
    PL.indoor = null;
    ROOM_LIGHT.intensity = 0;
    const back = p.face === undefined ? 0 : p.face;
    placePlayer(p.door.x + Math.sin(back) * 1.8, p.door.z + Math.cos(back) * 1.8, back);
    sfx('door');
  });
}
function fadeThen(fn) {
  const f = $('fade');
  f.classList.add('on');
  setTimeout(() => {
    fn();
    setTimeout(() => f.classList.remove('on'), 80);
  }, 280);
}

/* ---------------- what you can do here: prompts for the E / Use button ---------------- */
function placeActions(list) {
  if (PL.state === 'dead') return;
  if (PL.indoor) {
    const { place: p, room: R } = PL.indoor;
    if (d2(PL.x, PL.z, R.exit.x, R.exit.z) < 1.6 * 1.6)
      list.push({ label: 'Leave', run: leavePlace, pri: 2 });
    if (R.counter && d2(PL.x, PL.z, R.counter.x, R.counter.z) < 2.2 * 2.2)
      list.push({ label: shopVerb(p.type), run: () => openShop(p), pri: 3 });
    if (R.bed && d2(PL.x, PL.z, R.bed.x, R.bed.z) < 2.2 * 2.2)
      list.push({ label: 'Sleep and save', run: sleepHere, pri: 3 });
    if (R.wardrobe && d2(PL.x, PL.z, R.wardrobe.x, R.wardrobe.z) < 2.2 * 2.2)
      list.push({ label: 'Wardrobe', run: () => openShop({ type: 'wardrobe', name: 'Wardrobe' }), pri: 3 });
    return;
  }
  for (const p of PLACES) {
    if (!p.door) continue;
    if (p.type === 'spray') {
      if ((PL.veh && PL.veh.kind === 'car') || (PL.veh && PL.veh.kind === 'bike')) {
        if (d2(PL.veh.pos.x, PL.veh.pos.z, p.door.x, p.door.z) < 7 * 7)
          list.push({ label: 'Repair and respray', run: () => openShop(p), pri: 3 });
      }
      continue;
    }
    if (PL.state !== 'foot') continue;
    if (d2(PL.x, PL.z, p.door.x, p.door.z) > 2.4 * 2.4) continue;
    if (p.type === 'home' && !S.homes.includes(p.id))
      list.push({ label: `Buy ${p.name} · ${money(p.price)}`, run: () => buyHome(p), pri: 3 });
    else if (ENTERABLE[p.type]) list.push({ label: 'Enter ' + p.name, run: () => enterPlace(p), pri: 3 });
    else if (p.type === 'hospital')
      list.push({ label: 'Get patched up · $100', run: () => heal(100, 100), pri: 3 });
  }
}
function shopVerb(t) {
  return (
    {
      clothes: 'Shop clothes',
      barber: 'Get a haircut',
      mart: 'Buy something',
      diner: 'Order food',
      pizza: 'Order pizza',
      jewel: 'Browse jewellery',
      cars: 'Browse vehicles',
      boats: 'Browse boats',
      planes: 'Browse aircraft',
    }[t] || 'Shop'
  );
}
function heal(cost, to) {
  if (S.health >= to) return toast('You are already feeling fine.');
  if (!spend(cost)) return toast('Not enough money.');
  S.health = to;
  sfx('cash');
  toast('All patched up.');
}
function buyHome(p) {
  if (!spend(p.price)) return toast(`You need ${money(p.price)} for ${p.name}.`);
  S.homes.push(p.id);
  S.home = p.id;
  sfx('pass');
  bigMessage('PROPERTY BOUGHT', p.name + ' is yours. Sleep there to save.');
  writeSave();
}
function sleepHere() {
  fadeThen(() => {
    const h = S.time % 24;
    S.time += h < 8 ? 8 - h : h < 20 ? 20 - h : 32 - h;
    if (S.time >= 24) {
      S.time -= 24;
      S.day++;
    }
    S.health = 100;
    S.home = PL.indoor ? PL.indoor.place.id : S.home;
    writeSave();
    toast('You slept well. Game saved.');
  });
}

/* ---------------- shop menus ---------------- */
const SHOP = { open: false, p: null, tab: 0, sel: null, col: null, before: null, preview: null };
const MART_ITEMS = [
  { name: 'Bottle of water', price: 2, hp: 10 },
  { name: 'Snack bar', price: 5, hp: 25 },
  { name: 'Sandwich', price: 9, hp: 50 },
  { name: 'Energy drink', price: 6, hp: 15, stamina: true },
  { name: 'Lottery scratch card', price: 10, lottery: true },
  { name: 'Bunch of flowers', price: 25, flowers: true },
  { name: 'Fishing magazine', price: 8, flowers: true },
];
const FOOD = {
  diner: [
    { name: 'Coffee', price: 4, hp: 10 },
    { name: 'Milkshake', price: 6, hp: 20 },
    { name: 'Beach Burger meal', price: 12, hp: 60 },
    { name: 'Triple stack', price: 18, hp: 100 },
  ],
  pizza: [
    { name: 'Slice of pizza', price: 4, hp: 25 },
    { name: 'Garlic bread', price: 5, hp: 20 },
    { name: 'Whole pizza', price: 15, hp: 100 },
  ],
};
function tabsFor(t) {
  if (t === 'clothes')
    return [
      ['top', 'Tops & dresses'],
      ['bottom', 'Bottoms'],
      ['shoes', 'Shoes'],
      ['hat', 'Hats'],
      ['glasses', 'Glasses'],
    ];
  if (t === 'barber')
    return [
      ['hair', 'Hairstyle'],
      ['hairCol', 'Hair colour'],
      ['beard', 'Beard'],
    ];
  if (t === 'jewel') return [['jewel', 'Jewellery']];
  if (t === 'wardrobe')
    return [
      ['top', 'Tops'],
      ['bottom', 'Bottoms'],
      ['shoes', 'Shoes'],
      ['hat', 'Hats'],
      ['glasses', 'Glasses'],
      ['jewel', 'Jewellery'],
    ];
  if (t === 'cars')
    return [
      ['cars', 'Cars'],
      ['bikes', 'Motorbikes'],
    ];
  if (t === 'boats') return [['boats', 'Boats']];
  if (t === 'planes') return [['air', 'Aircraft']];
  if (t === 'spray') return [['spray', 'Paint colour']];
  return [['food', 'Menu']];
}
const COL_KEY = { top: 'topCol', bottom: 'botCol', shoes: 'shoeCol', hat: 'hatCol' };
function openShop(p) {
  SHOP.open = true;
  SHOP.p = p;
  SHOP.tab = 0;
  SHOP.sel = null;
  SHOP.col = null;
  SHOP.before = Object.assign({}, S.look);
  blockInput(true);
  sfx('click');
  $('shop').hidden = false;
  if (['clothes', 'barber', 'jewel', 'wardrobe'].includes(p.type)) {
    // face the camera for a fitting-room preview
    PL.h = Math.PI;
    PL.P.root.rotation.y = Math.PI;
    animPerson(PL.P, 1, 'idle', 0);
    // screen-right is -x here; push the player into the free part of the screen beside the menu
    const port = innerHeight > innerWidth,
      head = p.type === 'barber' || p.type === 'jewel';
    const dist = head ? 1.7 : port ? 4.2 : 3.3,
      side = port ? 0 : head ? -0.42 : -0.8,
      ly = head ? 1.55 : 0.95;
    SHOP.camera = {
      x: PL.x + side,
      y: PL.y + ly + 0.2,
      z: PL.z - dist,
      lx: PL.x + side,
      ly: PL.y + ly - (port ? (head ? 0.35 : 0.9) : 0),
      lz: PL.z,
    };
  } else if (['cars', 'boats', 'planes'].includes(p.type)) {
    const R = PL.indoor.room;
    const far = p.type === 'planes' ? 15 : 8.5;
    SHOP.camera = {
      x: R.ox + far * 0.6,
      y: p.type === 'planes' ? 5 : 2.6,
      z: R.oz - far * 0.75,
      lx: R.ox,
      ly: 1,
      lz: R.oz + 0.5,
    };
  } else SHOP.camera = null;
  renderShop();
}
function closeShop(bought) {
  if (!bought && SHOP.before) applyLook(SHOP.before);
  if (SHOP.preview) {
    SHOP.preview.root.parent && SHOP.preview.root.parent.remove(SHOP.preview.root);
    SHOP.preview = null;
  }
  SHOP.open = false;
  SHOP.camera = null;
  $('shop').hidden = true;
  blockInput(false);
}
function applyLook(L) {
  S.look = Object.assign({}, L);
  setLook(PL.P, S.look);
}
function ownedKey(cat, id) {
  return cat + ':' + id;
}
function isOwned(cat, id) {
  return S.wardrobe.includes(ownedKey(cat, id)) || id === 'none';
}
function shopItems(t, tabKey) {
  if (['top', 'bottom', 'shoes', 'hat', 'glasses', 'hair', 'beard', 'jewel'].includes(tabKey)) {
    let items = CAT[tabKey];
    if (t === 'wardrobe') items = items.filter((it) => isOwned(tabKey, it.id) || S.look[tabKey] === it.id);
    return items.map((it) => ({
      key: it.id,
      name: it.name,
      price: t === 'wardrobe' ? 0 : it.price,
      cat: tabKey,
    }));
  }
  if (tabKey === 'hairCol')
    return HAIR_COLS.map((c, i) => ({
      key: i,
      name: [
        'Black',
        'Dark brown',
        'Brown',
        'Auburn',
        'Blonde',
        'Silver',
        'Red',
        'Pink',
        'Blue',
        'Green',
        'Purple',
        'Orange',
      ][i],
      price: 20,
      swatch: c,
      cat: 'hairCol',
    }));
  if (tabKey === 'cars' || tabKey === 'bikes')
    return SHOP_CARS.filter((id) => (VDEFS[id].kind === 'bike') === (tabKey === 'bikes')).map((id) => ({
      key: id,
      name: VDEFS[id].name,
      price: VDEFS[id].price,
      veh: true,
    }));
  if (tabKey === 'boats')
    return SHOP_BOATS.map((id) => ({ key: id, name: VDEFS[id].name, price: VDEFS[id].price, veh: true }));
  if (tabKey === 'air')
    return SHOP_AIR.map((id) => ({ key: id, name: VDEFS[id].name, price: VDEFS[id].price, veh: true }));
  if (tabKey === 'spray')
    return PAINTS.map((c, i) => ({ key: c, name: 'Colour ' + (i + 1), price: 0, swatch: c }));
  const list = t === 'mart' ? MART_ITEMS : FOOD[t] || [];
  return list.map((it, i) => ({ key: i, name: it.name, price: it.price, item: it }));
}
function vehStats(id) {
  const d = VDEFS[id];
  if (d.kind === 'plane' || d.kind === 'heli')
    return `Top speed ${Math.round(d.top * 3.6)} km/h · ${d.kind === 'plane' ? 'needs a runway' : 'lands anywhere flat'}`;
  return `Top speed ${Math.round(d.top * 3.6)} km/h · acceleration ${'●'.repeat(Math.round(d.accel / 3.5))}`;
}
function renderShop() {
  const p = SHOP.p,
    tabs = tabsFor(p.type);
  const tabKey = tabs[SHOP.tab][0];
  const items = shopItems(p.type, tabKey);
  const L = S.look;
  let h = `<div class="shopHead"><h2>${esc(p.name)}</h2><span class="cash">${money(S.money)}</span></div>`;
  if (p.type === 'spray') {
    const v = PL.veh;
    const cost = 80 + Math.round((100 - v.health) * 3) + (WANTED.level ? 150 : 0);
    h += `<p class="sub">Fix every dent and pick a new colour. ${WANTED.level ? 'A fresh coat also makes the police lose your description.' : ''}</p>`;
    SHOP.sprayCost = cost;
  }
  if (tabs.length > 1)
    h += `<div class="tabs">${tabs.map((tb, i) => `<button class="tab${i === SHOP.tab ? ' on' : ''}" data-tab="${i}">${esc(tb[1])}</button>`).join('')}</div>`;
  h += '<div class="items">';
  for (const it of items) {
    const cur =
      (it.cat && it.cat !== 'hairCol' && L[it.cat] === it.key) ||
      (it.cat === 'hairCol' && L.hairCol === it.key) ||
      (p.type === 'spray' && PL.veh && PL.veh.color === it.key);
    const sel = SHOP.sel !== null && SHOP.sel.key === it.key;
    const owned = it.cat && it.cat !== 'hairCol' && isOwned(it.cat, it.key);
    const tag = cur
      ? 'Wearing'
      : it.veh && S.garage.some((g) => g.id === it.key)
        ? 'Owned'
        : owned && p.type !== 'barber'
          ? 'Owned'
          : it.price
            ? money(it.price)
            : '';
    h += `<button class="item${sel ? ' on' : ''}" data-k="${esc(it.key)}">${it.swatch !== undefined ? `<i class="sw" style="background:#${it.swatch.toString(16).padStart(6, '0')}"></i>` : ''}<span>${esc(it.name)}${it.veh ? `<small>${esc(vehStats(it.key))}</small>` : ''}</span><b>${esc(tag)}</b></button>`;
  }
  h += '</div>';
  const ck = COL_KEY[tabKey];
  if (ck || (tabKey !== 'spray' && SHOP.sel && SHOP.sel.veh)) {
    h += `<div class="cols">${(ck ? CLOTH_COLS : PAINTS).map((c) => `<button class="sw${(ck ? L[ck] : SHOP.col) === c ? ' on' : ''}" data-c="${c}" style="background:#${c.toString(16).padStart(6, '0')}" aria-label="colour"></button>`).join('')}</div>`;
  }
  const total = shopTotal();
  h += `<div class="shopFoot"><button id="shopBuy" class="big"${total === null ? ' disabled' : ''}>${total === null ? 'Pick something' : total > 0 ? 'Buy · ' + money(total) : 'Use this'}</button><button id="shopDone" class="ghost">Done</button></div>`;
  $('shop').innerHTML = h;
  $('shop')
    .querySelectorAll('.tab')
    .forEach((b) =>
      b.addEventListener('click', () => {
        SHOP.tab = +b.dataset.tab;
        SHOP.sel = null;
        sfx('click');
        renderShop();
      }),
    );
  $('shop')
    .querySelectorAll('.item')
    .forEach((b) =>
      b.addEventListener('click', () => {
        const it = items.find((x) => String(x.key) === b.dataset.k);
        SHOP.sel = it;
        sfx('click');
        previewSel(tabKey, it);
        renderShop();
      }),
    );
  $('shop')
    .querySelectorAll('.cols .sw')
    .forEach((b) =>
      b.addEventListener('click', () => {
        const c = +b.dataset.c;
        if (ck) {
          S.look[ck] = c;
          setLook(PL.P, S.look);
        } else {
          SHOP.col = c;
          if (SHOP.preview && SHOP.preview.paint) SHOP.preview.paint.color.setHex(c);
        }
        sfx('click');
        renderShop();
      }),
    );
  $('shopBuy').addEventListener('click', buySel);
  $('shopDone').addEventListener('click', () => closeShop(false));
}
function previewSel(tabKey, it) {
  const p = SHOP.p;
  if (it.cat === 'hairCol') {
    S.look.hairCol = it.key;
    setLook(PL.P, S.look);
  } else if (it.cat) {
    S.look[it.cat] = it.key;
    if (it.cat === 'top' && it.key === 'suit' && S.look.bottom === 'swim') S.look.bottom = 'trousers';
    setLook(PL.P, S.look);
  } else if (it.veh) {
    const R = PL.indoor.room;
    if (SHOP.preview) SHOP.preview.root.parent && SHOP.preview.root.parent.remove(SHOP.preview.root);
    SHOP.col = SHOP.col === null ? pick(PAINTS) : SHOP.col;
    const v = new Vehicle(it.key, R.ox, R.oz + 0.5, -0.6, { color: SHOP.col });
    v.remove();
    VEH_GROUP.add(v.root);
    v.root.position.set(R.ox, 0.2, R.oz + 0.5);
    SHOP.preview = v;
    SHOP.spin = v.root;
  } else if (p.type === 'spray' && PL.veh) PL.veh.paint.color.setHex(it.key);
}
function shopTotal() {
  const p = SHOP.p;
  if (p.type === 'spray') return SHOP.sprayCost;
  if (p.type === 'wardrobe') return 0;
  const B = SHOP.before,
    L = S.look;
  if (['clothes', 'barber', 'jewel'].includes(p.type)) {
    let n = 0,
      any = false;
    for (const cat of ['top', 'bottom', 'shoes', 'hat', 'glasses', 'hair', 'beard', 'jewel']) {
      if (L[cat] !== B[cat]) {
        any = true;
        if (p.type === 'barber' || !isOwned(cat, L[cat])) n += CAT[cat].find((x) => x.id === L[cat]).price;
      }
    }
    for (const ck of ['topCol', 'botCol', 'shoeCol', 'hatCol'])
      if (L[ck] !== B[ck]) {
        any = true;
        n += 5;
      }
    if (L.hairCol !== B.hairCol) {
      any = true;
      n += 20;
    }
    return any ? n : null;
  }
  if (!SHOP.sel) return null;
  return SHOP.sel.price;
}
function buySel() {
  const p = SHOP.p,
    total = shopTotal();
  if (total === null) return;
  if (total > S.money) {
    toast('Not enough money.');
    sfx('fail');
    return;
  }
  if (p.type === 'spray') {
    spend(total);
    const v = PL.veh;
    v.health = 100;
    v.color = v.paint.color.getHex();
    const g = S.garage.find((x) => x.uid === v.garageUid);
    if (g) g.color = v.color;
    if (WANTED.level) {
      clearWanted();
      if (typeof onWanted === 'function') onWanted(0);
    }
    sfx('cash');
    closeShop(true);
    toast('Good as new.');
    return;
  }
  if (['clothes', 'barber', 'jewel', 'wardrobe'].includes(p.type)) {
    spend(total);
    for (const cat of ['top', 'bottom', 'shoes', 'hat', 'glasses', 'jewel'])
      if (!isOwned(cat, S.look[cat])) S.wardrobe.push(ownedKey(cat, S.look[cat]));
    SHOP.before = Object.assign({}, S.look);
    if (total) sfx('cash');
    toast(total ? 'Looking good. ' + money(total) + ' spent.' : 'Outfit changed.');
    if (typeof onBought === 'function') onBought(p.type);
    renderShop();
    return;
  }
  const it = SHOP.sel;
  if (it.veh) {
    spend(total);
    const col = SHOP.col !== null ? SHOP.col : pick(PAINTS);
    const g = { id: it.key, color: col, uid: Date.now() % 1e9 };
    S.garage.push(g);
    sfx('pass');
    closeShop(true);
    deliverVehicle(g, p);
    bigMessage(
      'NEW ' +
        (VDEFS[it.key].kind === 'plane' || VDEFS[it.key].kind === 'heli'
          ? 'AIRCRAFT'
          : VDEFS[it.key].kind === 'boat'
            ? 'BOAT'
            : 'RIDE'),
      `${VDEFS[it.key].name} is waiting for you outside.`,
    );
    writeSave();
    if (typeof onBought === 'function') onBought(p.type);
    return;
  }
  // food and shop items
  const item = it.item;
  spend(total);
  sfx('cash');
  if (item.hp) S.health = Math.min(100, S.health + item.hp);
  if (item.stamina) PL.stamina = 1;
  if (item.lottery) {
    const r = Math.random();
    if (r < 0.02) {
      earn(5000, 'Lottery');
      bigMessage('JACKPOT!', 'You won $5,000 on a scratch card.');
    } else if (r < 0.15) {
      earn(50, 'Lottery');
      toast('Small win: $50.');
    } else toast('No luck this time.');
  } else if (item.flowers) toast('Nice. ' + item.name + ' bought.');
  else toast(item.name + ' · health ' + Math.round(S.health));
  if (typeof onBought === 'function') onBought(p.type);
  renderShop();
}
/* bring an owned vehicle to the right kind of place */
function deliverVehicle(g, place) {
  const d = VDEFS[g.id];
  let spot;
  if (d.kind === 'boat') {
    const docks = PLACE.boats.dock.concat(S.homes.includes('villa') ? PLACE.villa.dock : []);
    spot = docks.find((s) => !VEHICLES.some((v) => d2(v.pos.x, v.pos.z, s.x, s.z) < 16)) || docks[0];
  } else if (d.kind === 'plane') spot = PLACE.planes.runway;
  else if (d.kind === 'heli') {
    const pads = [PLACE.planes.pad].concat(
      S.homes.includes('penthouse') ? [PLACE.penthouse.pad] : [],
      S.homes.includes('villa') ? [PLACE.villa.pad] : [],
    );
    spot = place && place.pad ? place.pad : pads[0];
  } else {
    const r = (place && place.road) || nearestRoadSpot(PL.x, PL.z);
    spot = { x: r.x, z: r.z, h: r.h !== undefined ? r.h : Math.PI / 2 };
  }
  for (const v of VEHICLES) if (v.garageUid === g.uid) v.remove();
  const v = new Vehicle(g.id, spot.x, spot.z, spot.h || 0, { owned: true, color: g.color });
  v.garageUid = g.uid;
  if (spot.y) v.pos.y = spot.y;
  v.root.position.copy(v.pos);
  return v;
}
function nearestRoadSpot(x, z) {
  const n = nearestNode(x, z);
  const to = NODES[n.nb[0]];
  const e = laneEnds(n, to, 5.2);
  return { x: lerp(e.sx, e.ex, 0.3), z: lerp(e.sz, e.ez, 0.3), h: Math.atan2(e.dx, e.dz) };
}
