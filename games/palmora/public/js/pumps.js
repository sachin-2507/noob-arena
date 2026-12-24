/* the forecourt at Palm Petrol, close to: the dispensers (a painted front with the sale display, the card terminal and
   the grade buttons, lit at night; nozzles hung in black boots, hoses looping down from the top), the kerbed islands
   with their steel hoops, the canopy's columns on brick bases with the pump's number, the stains on the concrete.
   What they do when shot at, rammed or burnt is in weapons.js (GAS_*) */
'use strict';

const PUMP = { W: 1.2, H: 2.1, mat: null, map: null, can: { value: 0 }, lit: { value: 0 } }, // can: the canopy's light on them; lit: its own band and numbers
  PUMP_AT = {
    face: [0, 0, 576, 1008],
    end: [580, 0, 260, 1008],
    white: [900, 20, 60, 60],
    num: [848, 100, 84, 84],
  };
/* the lamps of places lit up at night (the canopy here, the fire station's front): each { x, z the middle, hx, hz how
   far from it the lamp may hang, y, i, dist, decay, far: from how far off it is lit }. One real light does for them all,
   the rooms' (places.js), which is out of use out of doors: it goes to the place nearest whoever is playing and hangs
   over them there, more or less, so that what they see is lit from their side */
const OUT_LAMPS = [];
let OUT_on = false;
function OUT_lamp(me, lit) {
  let L = null,
    best = 1e9;
  if (!PL.indoor && lit > 0)
    for (const l of OUT_LAMPS) {
      const d = Math.hypot(me.x - l.x, me.z - l.z);
      if (d < l.far && d < best) {
        best = d;
        L = l;
      }
    }
  if (L) {
    ROOM_LIGHT.position.set(L.x + clamp(me.x - L.x, -L.hx, L.hx), L.y, L.z + clamp(me.z - L.z, -L.hz, L.hz));
    ROOM_LIGHT.intensity = L.i * lit * clamp((L.far - best) / 25, 0, 1);
    ROOM_LIGHT.distance = L.dist;
    ROOM_LIGHT.decay = L.decay;
  } else if (OUT_on && !PL.indoor) ROOM_LIGHT.intensity = 0; // (indoors it is the room's by now: enterPlace)
  OUT_on = !!L;
}
/* the sheet: a pump's front (480 pixels to the metre, valance to plinth), its end, and the numbers 1 to 8.
   lit: only what glows at night, on black */
function PUMP_tex(lit) {
  return canvasTex(1024, 1024, (g) => {
    let sd = 5150;
    const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646,
      box = (c, x, y, w, h) => ((g.fillStyle = c), g.fillRect(x, y, w, h)),
      text = (s, x, y, size, c, font, al) => {
        g.font = `${font || '900'} ${size}px "Arial Narrow", Arial, sans-serif`;
        g.textAlign = al || 'center';
        g.textBaseline = 'middle';
        g.fillStyle = c;
        g.fillText(s, x, y);
      },
      steel = (x, y, w, h) => {
        const s = g.createLinearGradient(x, 0, x + w, 0);
        s.addColorStop(0, '#a4a9ad');
        s.addColorStop(0.3, '#d3d6d8');
        s.addColorStop(0.62, '#b4b9bc');
        s.addColorStop(1, '#c9cdcf');
        g.fillStyle = s;
        g.fillRect(x, y, w, h);
        for (let k = 0; k < h; k += 2)
          box(`rgba(${R() < 0.5 ? '255,255,255' : '40,46,52'},${0.03 + R() * 0.06})`, x, y + k, w, 1);
      };
    box(lit ? '#000000' : '#ffffff', 0, 0, 1024, 1024);
    // the valance
    if (!lit) box('#0f6b3a', 0, 0, 840, 144);
    else box('#0a4a28', 0, 0, 576, 130);
    box(lit ? '#a88410' : '#f2c21b', 0, 130, lit ? 576 : 840, 14);
    text('PALM PETROL', 288, 68, 66, lit ? '#e9efe9' : '#ffffff');
    // the head: a pale moulded panel
    if (!lit) {
      box('#e6e9e8', 0, 144, 576, 307);
      box('#cfd4d3', 0, 144, 576, 4);
      box('#aeb4b4', 0, 445, 576, 6);
      box('#15181b', 34, 166, 270, 146);
      box('#2d3236', 34, 166, 270, 3);
      box('#15181b', 326, 166, 218, 146);
      box('#2d3236', 326, 166, 218, 3);
      text('THIS SALE', 84, 206, 19, '#dfe4e2', '700');
      text('GALLONS', 84, 268, 19, '#dfe4e2', '700');
    }
    for (const [y, s] of [
      [180, '$ 48.20'],
      [242, '13.811'],
    ]) {
      box(lit ? '#8fa07a' : '#b7c4a2', 136, y, 156, 52);
      text(s, 284, y + 28, 44, '#12180f', '700', 'right');
    }
    // the card terminal: its screen, the slot with a green light, the keys, the receipt
    const sg = g.createLinearGradient(0, 178, 0, 262);
    sg.addColorStop(0, '#2f7fd0');
    sg.addColorStop(1, '#123f86');
    g.fillStyle = sg;
    g.fillRect(338, 178, 122, 84);
    text('WELCOME', 399, 199, 21, '#ffffff');
    text('INSERT CARD', 399, 224, 16, '#ffe36a', '700');
    text('OR PAY INSIDE', 399, 244, 16, '#ffffff', '700');
    box('#39e06a', 474, 200, 8, 8);
    if (!lit) {
      box('#050607', 472, 182, 62, 12);
      box('#3a4046', 472, 180, 62, 2);
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 3; k++)
          box(r === 3 && k === 2 ? '#2f9a4a' : '#c4c9cb', 474 + k * 21, 218 + r * 22, 17, 17);
      box('#050607', 344, 282, 108, 9);
      text('RECEIPT', 398, 301, 13, '#dfe4e2', '700');
    }
    // the grades: a price, the octane on its yellow sticker, the button; diesel in green at the other end
    [
      [40, '87', 'REGULAR', '3.49'],
      [128, '89', 'PLUS', '3.89'],
      [216, '93', 'SUPREME', '4.19'],
      [424, 'D', 'DIESEL', '4.19'],
    ].forEach(([x, n, s, c]) => {
      const dz = n === 'D';
      box(lit ? '#7d8c6a' : '#b7c4a2', x, 326, 80, 26);
      text(c, x + 34, 340, 23, '#12180f', '700');
      text('9', x + 64, 335, 12, '#12180f', '700');
      if (lit) return;
      box(dz ? '#138a43' : '#ffd21f', x, 356, 80, 64);
      text(n, x + 40, 384, dz ? 46 : 44, dz ? '#ffffff' : '#111111');
      text(s, x + 40, 410, 15, dz ? '#ffffff' : '#111111', '700');
      box('#23272b', x + 26, 425, 28, 14);
      box('#e8ebea', x + 28, 426, 24, 10);
    });
    if (lit) return;
    // the bay the nozzles hang in
    const bg = g.createLinearGradient(0, 451, 0, 624);
    bg.addColorStop(0, '#08090a');
    bg.addColorStop(1, '#26292c');
    g.fillStyle = bg;
    g.fillRect(0, 451, 576, 173);
    text('LIFT NOZZLE', 314, 590, 17, '#b4babd', '700');
    text('THEN SELECT GRADE', 314, 609, 14, '#9aa1a5', '700');
    // the cabinet below: brushed steel, a sweep of the brand's green with a palm on it, seams, a lock, the notices
    steel(0, 624, 576, 326);
    g.fillStyle = '#0f6b3a';
    g.beginPath();
    g.moveTo(0, 800);
    g.bezierCurveTo(180, 690, 340, 860, 576, 740);
    g.lineTo(576, 830);
    g.bezierCurveTo(340, 940, 180, 780, 0, 890);
    g.fill();
    g.strokeStyle = '#f2c21b';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(0, 797);
    g.bezierCurveTo(180, 687, 340, 857, 576, 737);
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(430, 862);
    g.quadraticCurveTo(444, 825, 436, 796);
    g.stroke();
    g.lineWidth = 5.5;
    for (const [ex, ey] of [
      [398, 806],
      [408, 780],
      [436, 768],
      [464, 780],
      [474, 806],
    ]) {
      g.beginPath();
      g.moveTo(436, 796);
      g.quadraticCurveTo((436 + ex) / 2, ey - 14, ex, ey);
      g.stroke();
    }
    box('#5d6367', 287, 624, 2, 326);
    box('#ffffff', 289, 624, 1, 326);
    box('#3b4044', 270, 700, 9, 15);
    box('#ffffff', 34, 644, 118, 92);
    box('#d3231d', 34, 644, 118, 22);
    text('WARNING', 93, 656, 18, '#ffffff');
    ['NO SMOKING', 'STOP ENGINE', 'NO PHONES'].forEach((s, k) =>
      text(s, 93, 681 + k * 20, 15, '#1a1a1a', '700'),
    );
    box('#f08a1d', 480, 644, 64, 64);
    text('E10', 512, 666, 26, '#111111');
    text('UP TO 10%', 512, 688, 11, '#111111', '700');
    text('ETHANOL', 512, 699, 11, '#111111', '700');
    // road dirt, thrown up from below, and drips under the nozzles
    const dg = g.createLinearGradient(0, 850, 0, 950);
    dg.addColorStop(0, 'rgba(70,62,50,0)');
    dg.addColorStop(1, 'rgba(70,62,50,0.5)');
    g.fillStyle = dg;
    g.fillRect(0, 850, 576, 100);
    for (let k = 0; k < 9; k++)
      box(
        `rgba(40,36,30,${0.05 + R() * 0.12})`,
        (k % 2 ? 452 : 144) + R() * 40,
        624,
        1.5 + R() * 3,
        30 + R() * 150,
      );
    box('#2f3236', 0, 950, 576, 58);
    // the end: steel, a vent low down, a notice
    steel(580, 144, 260, 806);
    box('#6b7276', 586, 148, 2, 798);
    box('#6b7276', 832, 148, 2, 798);
    for (let k = 0; k < 9; k++) box('#3c4246', 640, 800 + k * 13, 140, 6);
    box('#ffffff', 640, 330, 140, 96);
    box('#d3231d', 640, 330, 140, 26);
    text('EMERGENCY', 710, 344, 20, '#ffffff');
    text('SHUT-OFF', 710, 376, 22, '#1a1a1a');
    text('BY THE DOOR', 710, 404, 18, '#1a1a1a', '700');
    box('#2f3236', 580, 950, 260, 58);
    // the numbers
    for (let k = 0; k < 8; k++) {
      const x = 848 + (k % 2) * 86,
        y = 100 + (k >> 1) * 86;
      box('#ffffff', x, y, 84, 84);
      box('#0f6b3a', x + 4, y + 4, 76, 76);
      text(String(k + 1), x + 42, y + 45, 66, '#ffffff');
    }
  });
}
const PUMP_uv = (r) => [r[0] / 1024, 1 - (r[1] + r[3]) / 1024, (r[0] + r[2]) / 1024, 1 - r[1] / 1024];
/* one dispenser, its foot at the origin, its two fronts facing +x and -x (GAS_build stands eight of them) */
function PUMP_geo() {
  const B = VH_geo(),
    lo = SET.quality === 'low',
    [wx, wy, ww, wh] = PUMP_AT.white,
    W = PUMP_uv([wx + ww / 2, wy + wh / 2, 0, 0]),
    add = (geo, hex, rect) => (VH_add(B, geo, hex, rect || W), geo.dispose()),
    box = (hex, sx, sy, sz, x, y, z) => add(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), hex),
    // a strip of the front, from height y0 to y1, standing x out from the middle
    front = (s, x, y0, y1) => {
      const f = PUMP_AT.face,
        k = f[3] / PUMP.H;
      add(
        new THREE.PlaneGeometry(PUMP.W, y1 - y0)
          .rotateY((s * Math.PI) / 2)
          .translate(s * x, (y0 + y1) / 2, 0),
        0xffffff,
        PUMP_uv([f[0], f[1] + (PUMP.H - y1) * k, f[2], (y1 - y0) * k]),
      );
    },
    BLK = 0x121416,
    STEEL = 0xb9bec1;
  box(0x2f3236, 0.6, 0.12, 1.26, 0, 0.06, 0); // the plinth
  box(STEEL, 0.54, 0.68, 1.2, 0, 0.46, 0); // the cabinet, the bay, the head, the valance
  box(BLK, 0.3, 0.38, 1.2, 0, 0.98, 0);
  box(0xdfe2e1, 0.54, 0.64, 1.2, 0, 1.48, 0);
  box(0x0f6b3a, 0.62, 0.3, 1.3, 0, 1.95, 0);
  box(0xe9ecea, 0.56, 0.02, 1.24, 0, 2.11, 0);
  for (const s of [-1, 1]) {
    front(s, 0.273, 0.12, 0.8);
    front(s, 0.153, 0.8, 1.16);
    front(s, 0.273, 1.16, 1.8);
    front(s, 0.313, 1.8, 2.1);
    box(STEEL, 0.57, 1.68, 0.035, 0, 0.96, s * 0.612); // the ends
    const e = PUMP_AT.end;
    add(
      new THREE.PlaneGeometry(0.56, 1.98).rotateY(s > 0 ? 0 : Math.PI).translate(0, 1.11, s * 0.6305),
      0xffffff,
      PUMP_uv([e[0], e[1] + 58, e[2], e[3] - 58]),
    );
    box(0x0f6b3a, 0.622, 0.3, 0.012, 0, 1.95, s * 0.652);
    // a hood over the display and the terminal, to keep the sun off them
    box(0x2a2e32, 0.05, 0.016, 1.06, s * 0.292, 1.768, 0);
    // the nozzles: petrol under its three grades, diesel at the other end. m: metres from the front's left edge
    for (const [m, mh, grip] of [
      [0.34, 0.05, 0x17191b],
      [0.97, 1.15, 0x12853f],
    ]) {
      const Z = (q) => s * (0.6 - q),
        z = Z(m),
        d = Math.sign(mh - m);
      box(0x1d2023, 0.1, 0.3, 0.15, s * 0.2, 0.985, z); // the boot
      box(0x34393d, 0.02, 0.32, 0.018, s * 0.255, 0.985, z - 0.075);
      box(0x34393d, 0.02, 0.32, 0.018, s * 0.255, 0.985, z + 0.075);
      const sg = lo ? 6 : 9,
        lean = (geo, a, x, y) => geo.rotateZ(-s * a).translate(s * x, y, z);
      add(lean(new THREE.CylinderGeometry(0.026, 0.034, 0.17, sg), 0.1, 0.292, 1.0), grip); // the body in its cover
      add(lean(new THREE.SphereGeometry(0.044, sg, 5).scale(0.8, 1.05, 1), 0, 0.284, 1.085), grip);
      add(lean(new THREE.CylinderGeometry(0.056, 0.05, 0.018, sg), 0.1, 0.281, 1.122), 0x2a2d30); // the splash guard
      if (!lo) {
        add(lean(new THREE.TorusGeometry(0.052, 0.006, 4, 9, Math.PI), -Math.PI / 2, 0.318, 0.99), 0xaeb4b8); // the guard
        add(lean(new THREE.BoxGeometry(0.008, 0.085, 0.014), 0.25, 0.336, 0.99), 0xc9ced1); // the lever in it
      }
      add(lean(new THREE.CylinderGeometry(0.017, 0.02, 0.06, 6), 0.15, 0.302, 0.888), 0xc3c8cb); // the swivel
      // the hose: down in a loop, up the edge of the front, in at the top through a breakaway
      const mm = (t) => m + (mh - m) * t,
        P = [
          [0.306, 0.862, mm(0)],
          [0.33, 0.66, mm(0.02)],
          [0.375, 0.43, mm(0.3)],
          [0.4, 0.4, mm(0.55)],
          [0.4, 0.56, mm(0.9)],
          [0.375, 1.1, mm(1)],
          [0.35, 1.6, mm(1)],
          [0.355, 1.95, mm(1)],
          [0.33, 2.09, mm(1) - d * 0.02],
          [0.24, 2.12, mm(1) - d * 0.05],
        ].map(([x, y, q]) => new V3(s * x, y, Z(q)));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), lo ? 12 : 26, 0.0145, lo ? 4 : 6), 0x131415);
      add(new THREE.CylinderGeometry(0.021, 0.021, 0.075, 6).translate(s * 0.355, 1.5, Z(mm(1))), 0xb4babd);
    }
  }
  return VH_build(B);
}
/* the dispensers' material: what is lit on them glows after dark, except on a burnt-out one (its instance's colour) */
function PUMP_mat() {
  if (PUMP.mat) return PUMP.mat;
  PUMP.map = PUMP_tex(false);
  const m = new THREE.MeshStandardMaterial({
    map: PUMP.map,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.15,
  });
  if (SET.quality !== 'low') {
    m.emissiveMap = PUMP_tex(true);
    m.emissive.setHex(0xffffff);
    m.emissiveIntensity = 0.06;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uCan = PUMP.can;
      sh.fragmentShader =
        'uniform float uCan;\n' +
        sh.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance *= smoothstep(0.1, 0.5, vColor.r);
          totalEmissiveRadiance += diffuseColor.rgb * uCan *
            (0.45 + 0.5 * clamp(dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.0, 1.0));`,
        );
    };
    NIGHT.signs.push(m);
  }
  return (PUMP.mat = m);
}

/* a bent steel hoop: an inverted U across x, its feet at y 0 */
function PUMP_hoop(w, h, r, seg, rad) {
  const c = 0.2, // the bends
    P = [];
  P.push([-w / 2, 0], [-w / 2, (h - c) / 2]);
  for (const [sx, a0] of [
    [-1, Math.PI],
    [1, Math.PI / 2],
  ])
    for (let k = 0; k <= 3; k++) {
      const a = a0 - (k * Math.PI) / 6;
      P.push([sx * (w / 2 - c) + Math.cos(a) * c, h - c + Math.sin(a) * c]);
    }
  P.push([w / 2, (h - c) / 2], [w / 2, 0]);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(([x, y]) => new V3(x, y, 0))), seg, r, rad);
}
/* the islands and the canopy's columns. at: the pumps; rows: their two z; cv: the canopy {x0, x1, z0, z1} */
function PUMP_forecourt(at, rows, cv, G, tr) {
  const lo = SET.quality === 'low',
    M = new THREE.Matrix4(),
    yel = col3(0xf0bd17),
    con = col3(0xc4beb2),
    white = col3(0xf1f2f0),
    blk = col3(0x1b1d1f),
    grn = col3(0x174a2e),
    slab = (hw, hl) => {
      // a long slab with round ends
      const s = new THREE.Shape();
      s.moveTo(-hw, -(hl - hw));
      s.absarc(0, -(hl - hw), hw, Math.PI, Math.PI * 2);
      s.absarc(0, hl - hw, hw, 0, Math.PI);
      s.closePath();
      return s;
    },
    kerb = new THREE.ExtrudeGeometry(slab(0.7, 2.75), {
      depth: 0.17,
      bevelEnabled: false,
      curveSegments: lo ? 4 : 7,
    });
  kerb.rotateX(-Math.PI / 2);
  const top = new THREE.ShapeGeometry(slab(0.58, 2.63), lo ? 4 : 7).rotateX(-Math.PI / 2),
    hoop = PUMP_hoop(0.92, 1.02, 0.045, lo ? 12 : 24, lo ? 4 : 7),
    foot = new THREE.CylinderGeometry(0.085, 0.085, 0.02, lo ? 5 : 9),
    put = (geo, x, y, z, c) => W_bake(geo, 'trim', x, z, M.makeTranslation(x, y, z), c),
    EX = new GB(),
    [wx, wy, ww] = PUMP_AT.white,
    // two spots of the sheet's white: what is painted with the first glows of itself after dark, with the second it is
    // only lit by the lamps (told apart by height in the shader below)
    U = PUMP_uv([wx + ww / 2, wy + 50, 0, 0]),
    UC = PUMP_uv([wx + ww / 2, wy + 6, 0, 0]),
    ebox = (x0, y0, z0, x1, y1, z1, c) => {
      const w = x1 - x0,
        h = y1 - y0,
        d = z1 - z0;
      for (const [o, a, b] of [
        [
          [x0, y0, z1],
          [w, 0, 0],
          [0, h, 0],
        ],
        [
          [x1, y0, z0],
          [-w, 0, 0],
          [0, h, 0],
        ],
        [
          [x1, y0, z1],
          [0, 0, -d],
          [0, h, 0],
        ],
        [
          [x0, y0, z0],
          [0, 0, d],
          [0, h, 0],
        ],
        [
          [x0, y1, z1],
          [w, 0, 0],
          [0, 0, -d],
        ],
      ])
        EX.face(o, a, b, UC[0], UC[1], UC[2], UC[3], col3(c));
    },
    bk = lo ? tr : gbAt('bricks', (cv.x0 + cv.x1) / 2, (cv.z0 + cv.z1) / 2),
    bc = col3(lo ? 0x9a4936 : 0xffffff);
  at.forEach((p, i) => {
    const x = p.x,
      z = p.z,
      o = z === rows[0] ? -1 : 1, // the column stands at the outer end, the bin at the inner
      cz = z + o * 1.62;
    put(kerb, x, G + 0.03, z, yel);
    put(top, x, G + 0.207, z, con);
    for (const e of [-1, 1]) {
      put(hoop, x, G + 0.19, z + e * 2.36, yel);
      for (const sx of [-0.46, 0.46]) put(foot, x + sx, G + 0.215, z + e * 2.36, yel);
      addCol({
        x0: x - 0.52,
        x1: x + 0.52,
        // (as far in as the column or the bin behind it: no gap to be squeezed into)
        z0: z + (e < 0 ? -2.43 : 1.6),
        z1: z + (e < 0 ? -1.6 : 2.43),
        y1: G + 1.2,
        noCam: true,
      });
    }
    // the column: steel, square, on a brick base with a stone cap; a downpipe; the pump's number, seen from both lanes
    bk.box(x - 0.31, G + 0.2, cz - 0.31, x + 0.31, G + 1.16, cz + 0.31, bc, W_BRK, W_BRK);
    ebox(x - 0.36, G + 1.16, cz - 0.36, x + 0.36, G + 1.25, cz + 0.36, 0xd9d2c4);
    ebox(x - 0.2, G + 1.25, cz - 0.2, x + 0.2, G + 4.86, cz + 0.2, 0xf1f2f0);
    ebox(x - 0.23, G + 4.86, cz - 0.23, x + 0.23, G + 5.0, cz + 0.23, 0xf1f2f0);
    ebox(x - 0.202, G + 3.1, cz - 0.202, x + 0.202, G + 3.115, cz + 0.202, 0x9ca1a4);
    ebox(x - 0.045, G + 1.25, cz + o * 0.245 - 0.045, x + 0.045, G + 5.0, cz + o * 0.245 + 0.045, 0xd5d8d8);
    addCol({ cx: x, cz, r: 0.36, y1: G + 5.0, noCam: true });
    const [nx, ny, nw, nh] = PUMP_AT.num,
      uv = PUMP_uv([nx + (i % 2) * 86, ny + (i >> 1) * 86, nw, nh]);
    tr.box(x - 0.24, G + 2.18, cz - 0.24, x + 0.24, G + 2.62, cz + 0.24, col3(0x0f6b3a), 4, 4, {
      bottom: true,
    });
    for (const s of [-1, 1])
      EX.face(
        [x + s * 0.244, G + 2.2, cz + s * 0.2],
        [0, 0, -s * 0.4],
        [0, 0.4, 0],
        uv[0],
        uv[1],
        uv[2],
        uv[3],
        WHITE,
      );
    // the bin with its hooded lid, and by it the bucket for the windscreens, a squeegee standing in it
    const bz = z - o * 1.55;
    tr.box(x - 0.22, G + 0.2, bz - 0.22, x + 0.22, G + 0.98, bz + 0.22, grn);
    tr.box(x - 0.235, G + 0.98, bz - 0.235, x + 0.235, G + 1.04, bz + 0.235, blk);
    tr.box(x - 0.2, G + 1.04, bz - 0.2, x + 0.2, G + 1.3, bz + 0.2, blk);
    for (const s of [-1, 1])
      tr.box(
        x + s * 0.202 - 0.004,
        G + 1.08,
        bz - 0.13,
        x + s * 0.202 + 0.004,
        G + 1.22,
        bz + 0.13,
        col3(0x4a4f52),
      );
    // (the bin and the bucket as one: you could stand in the bucket)
    addCol({
      x0: x - 0.24,
      x1: x + 0.24,
      z0: z - o * 1.32 - 0.47,
      z1: z - o * 1.32 + 0.47,
      y1: G + 1.3,
      noCam: true,
    });
    const uz = z - o * 0.98;
    tr.box(x - 0.12, G + 0.2, uz - 0.1, x + 0.12, G + 0.78, uz + 0.1, col3(0x2456a8));
    tr.box(x - 0.13, G + 0.78, uz - 0.11, x + 0.13, G + 0.8, uz + 0.11, blk);
    tr.box(x - 0.055, G + 0.8, uz - 0.012, x - 0.031, G + 1.22, uz + 0.012, col3(0xe0862a));
    tr.box(x - 0.043 - 0.011, G + 1.2, uz - 0.11, x - 0.043 + 0.011, G + 1.24, uz + 0.11, blk);
  });
  // round the canopy, the brand's band: lit from within after dark, as the numbers are
  const e = 0.015,
    w = cv.x1 - cv.x0 + e * 2,
    d = cv.z1 - cv.z0 + e * 2;
  for (const [y, h, c] of [
    [5.32, 0.38, 0x0f6b3a],
    [5.2, 0.08, 0xf2c21b],
  ])
    for (const [o, v] of [
      [
        [cv.x0 - e, G + y, cv.z1 + e],
        [w, 0, 0],
      ],
      [
        [cv.x1 + e, G + y, cv.z0 - e],
        [-w, 0, 0],
      ],
      [
        [cv.x1 + e, G + y, cv.z1 + e],
        [0, 0, -d],
      ],
      [
        [cv.x0 - e, G + y, cv.z0 - e],
        [0, 0, d],
      ],
    ])
      EX.face(o, v, [0, h, 0], U[0], U[1], U[2], U[3], col3(c));
  const bm = new THREE.MeshStandardMaterial({ map: PUMP.map, vertexColors: true, roughness: 0.5 });
  bm.onBeforeCompile = (sh) => {
    sh.uniforms.uLit = PUMP.lit;
    sh.fragmentShader =
      'uniform float uLit;\n' +
      sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uLit * (vUv.y > 0.955 ? 0.3 : 1.0);',
      );
  };
  const em = new THREE.Mesh(EX.geometry(), bm);
  em.receiveShadow = true;
  WORLD.add(em);
  // the lids of the tanks under the concrete, in the colours of what is in them
  const ring = new THREE.CylinderGeometry(0.42, 0.42, 0.012, lo ? 10 : 20),
    lid = new THREE.CylinderGeometry(0.3, 0.3, 0.02, lo ? 10 : 20);
  [0xf4f4f0, 0xc42a22, 0xe9b91c].forEach((c, k) => {
    const x = cv.x0 - 1.4,
      z = (cv.z0 + cv.z1) / 2 - 1.6 + k * 1.6;
    put(ring, x, G + 0.04, z, col3(0x77787a));
    put(lid, x, G + 0.04, z, col3(c));
  });
  OUT_LAMPS.push({
    x: (cv.x0 + cv.x1) / 2,
    z: (cv.z0 + cv.z1) / 2,
    hx: 13,
    hz: 9.5,
    y: G + 4.6,
    i: 1.3,
    dist: 30,
    decay: 1,
    far: 75,
  });
  if (lo) return;
  // what a forecourt gets on it: oil where engines stand, spilt fuel by the nozzles, tyre marks through the lanes
  const st = canvasTex(256, 256, (g) => {
    let sd = 77;
    const R = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646;
    g.clearRect(0, 0, 256, 256);
    for (let k = 0; k < 46; k++) {
      const a = R() * 6.28,
        d = R() * R() * 74,
        r = 7 + R() * 26,
        x = 128 + Math.cos(a) * d,
        y = 128 + Math.sin(a) * d,
        s = g.createRadialGradient(x, y, 0, x, y, r);
      s.addColorStop(0, `rgba(22,19,16,${0.1 + R() * 0.2})`);
      s.addColorStop(1, 'rgba(22,19,16,0)');
      g.fillStyle = s;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.fillStyle = 'rgba(18,15,12,0.5)';
    for (let k = 0; k < 40; k++) {
      const a = R() * 6.28,
        d = R() * 96;
      g.beginPath();
      g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 0.6 + R() * 2.2, 0, 7);
      g.fill();
    }
  });
  const S = new GB();
  let n = 0;
  for (const p of at)
    for (const s of [-1, 1])
      for (const [dz, w, l] of [
        [1.3, 1.5, 1.7],
        [-0.3, 0.8, 1.2],
      ]) {
        const a = W_hash(p.x + s * 3 + dz, p.z),
          x = p.x + s * (dz > 0 ? 2.1 : 1.15) + (a - 0.5) * 0.6,
          z = p.z + dz * (a < 0.5 ? 1 : -1) + a * 0.5,
          k = 0.7 + a * 0.6;
        if (a > 0.86) continue;
        const y = G + 0.043 + (n++ % 5) * 0.0012;
        S.face([x - (w * k) / 2, y, z + (l * k) / 2], [w * k, 0, 0], [0, 0, -l * k], 0, 0, 1, 1, WHITE);
      }
  const sm = new THREE.Mesh(
    S.geometry(),
    new THREE.MeshStandardMaterial({ map: st, transparent: true, depthWrite: false, roughness: 0.5 }),
  );
  sm.receiveShadow = true;
  sm.renderOrder = 1;
  WORLD.add(sm);
}
/* the canopy's underside: white steel pans, a dark line where they meet */
function PUMP_soffit() {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#eceef0';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#8f9498';
    g.fillRect(0, 0, 3, 64);
    g.fillStyle = '#ffffff';
    g.fillRect(3, 0, 2, 64);
    g.fillStyle = '#d8dbde';
    g.fillRect(58, 0, 6, 64);
  });
}
