# Dead Sprint — Open-World 3D Zombie Escape

A fast-paced 3D open-world multiplayer **Zombie Escape** game built with Three.js (r149) and Cloudflare Durable Objects for Noob Arena.

## Features

- **3 Open-World 160m × 160m Districts**:
  - **Quarantine City** — Moonlit blocks, neon rooftop signs, climbable rooftop ramps, wrecked cars, streetlamps, burning barrels.
  - **Harbor Lockdown** — Night cargo port, stacked shipping containers, crane decks, gantry frame, waterfront glow.
  - **Pinewood Outbreak** — Foggy pine forest, camp cabins, watchtower ramps, dirt trails.
- **Non-Linear Evac Loop**: Power **3 Evac Beacons** in any order (towering sky-beams + live 2D Minimap + compass bearing), hold off 360° ambush hordes, and sprint to the emerald **Evac Helipad LZ** as the Rescue Chopper descends.
- **Depth-Cleared FPS Arsenal**:
  - `1` **Pulse SMG** (rapid auto fire)
  - `2` **Breacher Shotgun** (7-pellet heavy knockback)
  - `3` **Marksman Rifle** (long-range high-damage precision carbine)
  - `G` **Cryo Grenade** (freezes & blasts back surging zombies)
  - `F` **Flashlight** (dynamic spotlight beam)
- **Open-World Loot**: Scattered Medkits (`+45 HP`), Ammo & Cryo refills, and Speed Adrenaline (`+35%` speed & unlimited stamina for 10s) across streets and rooftops.
- **Playable Zombie Role**: Slash survivors (`LMB`), trigger **Rage Surge (`Q`)**, and **High Leap (`Space`)**.
- **Online Rooms (1–8 players)** + Solo AI Squad & Horde mode.
- **Dev Debug Bridge**: On `localhost`/`127.0.0.1`, `window.__GAME_DEBUG__` and `?debug` / `F9` expose live state & error logs.

## Development

```bash
npm test
```
