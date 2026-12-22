/* Palmora cheats: a phone app that hands out weapons, vehicles, cash and more. Using one is noted on the Stats
   page (S.cheat); being invincible and the super jump last until you turn them off or quit. */
'use strict';

const CHT = { god: false, jump: false };
const CHT_LIST = [
  [
    'Player',
    [
      ['heal', 'Full health and armour'],
      ['god', 'Invincible', () => CHT.god],
      ['jump', 'Super jump', () => CHT.jump],
      ['cash', 'Get $100,000'],
      ['guns', 'All weapons, full ammo'],
    ],
  ],
  [
    'Police',
    [
      ['calm', 'Lose the cops'],
      ['star', 'Add a wanted star'],
    ],
  ],
  [
    'Vehicles',
    [
      ['v:vortex', 'Supercar'],
      ['v:razor', 'Sports bike'],
      ['v:tank', 'Tank'],
      ['v:dragonfly', 'Helicopter'],
      ['v:armyjet', 'Fighter jet, at the airport'],
      ['v:speedboat', 'Speedboat, at the marina'],
    ],
  ],
  [
    'World',
    [
      ['time', 'Skip 6 hours'],
      ['rain', 'Change the weather'],
    ],
  ],
];
function CHT_html() {
  return (
    '<p class="sub">Story and saves keep working with cheats on.</p>' +
    CHT_LIST.map(
      ([t, L]) =>
        `<h4>${t}</h4><div class="chts">${L.map(
          ([id, name, on]) =>
            `<button data-cht="${id}"${on ? ` class="${on() ? 'on' : ''}" aria-pressed="${on()}"` : ''}>${name}${on ? `<small>${on() ? 'On' : 'Off'}</small>` : ''}</button>`,
        ).join('')}</div>`,
    ).join('')
  );
}
// a clear piece of ground for a vehicle this big, near you; or on the nearest road
function CHT_spot(d) {
  const r = Math.max(d.len, d.wid) / 2,
    q = { x: 0, z: 0 };
  for (let k = 0; k < 40; k++) {
    const a = PL.h + (k % 2 ? 1 : -1) * Math.ceil((k % 12) / 2) * 0.5,
      l = r + 3 + Math.floor(k / 12) * 5;
    q.x = PL.x + Math.sin(a) * l;
    q.z = PL.z + Math.cos(a) * l;
    const x = q.x,
      z = q.z,
      g = groundAt(x, z);
    if (isWater(x, z) || Math.abs(g - PL.y) > 1.5 || collideCircle(q, r + 0.3, g, 3)) continue;
    if (VEHICLES.some((v) => d2(v.pos.x, v.pos.z, x, z) < (r + v.def.len / 2 + 0.5) ** 2)) continue;
    return { x, z, h: PL.h + Math.PI / 2 };
  }
  return null;
}
function CHT_vehicle(id) {
  const d = VDEFS[id];
  if (PL.indoor) return toast('Step outside first.');
  if (PL.veh || MET.ride) return toast('Get out first.');
  let s,
    far = '';
  if (d.kind === 'boat') {
    s = PLACE.boats.dock.find((k) => !VEHICLES.some((v) => d2(v.pos.x, v.pos.z, k.x, k.z) < 25));
    far = 'the marina';
  } else if (d.kind === 'plane') {
    s = PLACE.planes.runway;
    far = 'the runway';
  } else s = CHT_spot(d) || (d.kind === 'heli' ? null : nearestRoadSpot(PL.x, PL.z));
  if (!s) return toast(far ? 'The dock is full.' : 'No room here. Try somewhere more open.');
  for (const v of VEHICLES.slice())
    if (!v.owned && !v.mission && v.driver === null && d2(v.pos.x, v.pos.z, s.x, s.z) < 16) v.remove();
  const v = new Vehicle(id, s.x, s.z, s.h || 0, {});
  if (s.y) v.pos.y = s.y;
  v.root.position.copy(v.pos);
  if (far) {
    WAYPOINT = { x: s.x, z: s.z };
    gpsT = 0;
  }
  toast(`${d.name} ${far ? 'waiting at ' + far + '. Follow the line.' : 'delivered.'}`, 2600);
  return true;
}
function CHT_run(id) {
  S.cheat = true;
  if (id.startsWith('v:')) {
    if (CHT_vehicle(id.slice(2))) closePhone();
    return;
  }
  if (id === 'heal') {
    S.health = 100;
    S.armour = 100;
    toast('Health and armour full.');
  } else if (id === 'god') toast((CHT.god = !CHT.god) ? 'Nothing can hurt you.' : 'You can be hurt again.');
  else if (id === 'jump') toast((CHT.jump = !CHT.jump) ? 'Jump! No fall can hurt you.' : 'Super jump off.');
  else if (id === 'cash') earn(100000, 'Cheat');
  else if (id === 'guns') {
    if (FRZ.on) return toast('Not during a frenzy.');
    for (const g of WPN_LIST) WPN_give(g, WPN_DEFS[g].max || 0);
    toast('Every weapon is yours. Hold Q (or the weapon button) to choose.', 3600);
  } else if (id === 'calm') {
    clearWanted();
    toast('The cops have forgotten you.');
  } else if (id === 'star') setWanted(WANTED.level + 1);
  else if (id === 'time') {
    S.time += 6;
    if (S.time >= 24) {
      S.time -= 24;
      S.day++;
    }
    refreshEnv(true);
    toast('Six hours later.');
  } else if (id === 'rain') {
    const to = { clear: 'cloudy', cloudy: 'rain', rain: 'clear' }[WEATHER.target] || 'clear';
    WEATHER.target = to;
    WEATHER.next = 10;
    WEATHER.cloud = { clear: 0.25, cloudy: 0.75, rain: 1 }[to];
    WEATHER.wet = to === 'rain' ? 0.6 : 0;
    toast({ clear: 'Clear skies.', cloudy: 'Clouds rolling in.', rain: 'Here comes the rain.' }[to]);
  }
  renderPhone();
}
