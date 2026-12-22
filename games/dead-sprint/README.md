# Dead Sprint — Open-World 3D Zombie Escape

A fast-paced 3D open-world multiplayer **Zombie Escape** game built with Three.js (r149) and Cloudflare Durable Objects for Noob Arena.

## Features

- **3 Open-World 160m × 160m Districts**:
  - **Quarantine City** — dusk over six dead blocks: barricades, burning cars, shuttered shops, ramps up to the roofs.
  - **Harbor Lockdown** — rain on a cargo port: stacked containers, cranes, a freighter at the quay, a lighthouse.
  - **Pinewood Outbreak** — a golden evening in the pines: ranger cabins, a fire tower, trails and a camp.
- **Non-Linear Evac Loop**: Power **3 Evac Beacons** in any order (searchlights + live minimap + compass bearing), hold off 360° ambush hordes, and sprint to the **helipad** as the Rescue Chopper descends.
- **Arsenal**:
  - `1` **Pulse SMG** (rapid auto fire)
  - `2` **Breacher Shotgun** (7-pellet heavy knockback)
  - `3` **Marksman Rifle** (long-range high-damage precision carbine)
  - `G` **Cryo Grenade** (freezes & blasts back surging zombies)
  - `F` **Flashlight** (dynamic spotlight beam)
- **Open-World Loot**: Scattered Medkits (`+45 HP`), Ammo & Cryo refills, and Speed Adrenaline (`+35%` speed & unlimited stamina for 10s) across streets and rooftops.
- **Playable Zombie Role**: Slash survivors (`LMB`), trigger **Rage Surge (`Q`)**, and **High Leap (`Space`)**.
- **Online Rooms (1–8 players)** + Solo AI Squad & Horde mode.
- **Dev Debug Bridge**: On `localhost`, `*.localhost` and `127.0.0.1`, `window.__GAME_DEBUG__` and `?debug` / `F9` expose live state & error logs.

## How it is drawn

Everything is built in code when the game starts, from four small libraries in `public/js`:

- `human.js` — people with real proportions, faces, clothes and hair, one skinned mesh each.
- `real.js` — surfaces, buildings, trees, props, sky, weather, fire and light; `cars.js` — vehicles and the helicopter.
- `fx.js` — sparks, dust, smoke, blood and scorch marks, one draw call a kind.
- `models.js` (survivors, the infected, the guns) and `maps.js` (the districts) put them together.

The photographed surfaces in `public/assets/tex` are CC0 from [Poly Haven](https://polyhaven.com).

## Development

```bash
npm test
```
