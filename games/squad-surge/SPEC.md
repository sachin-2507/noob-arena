# Squad Surge: build spec

The contract every module is built against. Six people (agents) build modules at the same time, so the
**interfaces below are fixed**: implement them exactly, add more if you need, never rename or remove. If a
contract is truly wrong, keep it working and say so in your report.

## The game

An original 3D superhero co-op action game for Noob Arena (the user's site of browser games for friends).
**Four heroes** with different powers (data in `public/js/data.js`) fight robot armies and a giant mech in a
realistic city at night. Online rooms of 1 to 4 friends; bots take every empty hero slot, so solo play
is a full squad. Third-person, over-the-shoulder camera.

**The quality bar is "AAA studio".** The user asked for "everything looks real, like expert top tech game
developers built it, not a kids' game." That means: physically based materials on everything, photo-scanned
textures (already downloaded, `public/assets/`), HDR image lighting, real shadows, ambient occlusion,
bloom on energy and lights only, filmic tone mapping, a dark, grounded, cinematic palette (wet asphalt,
sodium and LED street light, neon, haze). Heroes wear realistic armoured suits with full helmets (no
cartoon faces): layered plates, panel lines, emissive accent strips, clearcoat. Weighty animation: anticipation,
impact frames, hit-stop, camera shake, debris. No bright flat colours, no toy proportions, no bouncy UI.
Everything must still run at 60 fps on a recent laptop and at 30+ fps on a recent phone (quality tiers).

Not allowed: anything from an existing franchise (no Marvel/DC/other names, logos, costumes or power sets
copied as a set). Everything here is original.

## Tech

- Folder: `games/squad-surge/` in the noob-arena monorepo. Static game in `public/`, Cloudflare Worker +
  Durable Object relay in `src/worker.js`. No build step.
- ES modules only (`<script type="module" src="js/main.js"></script>`). Three.js **r170** from jsDelivr
  through an import map in `index.html` (copy this exactly into any dev page):

  ```html
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
      }
    }
  </script>
  ```

  Import as `import * as THREE from 'three'` and `import { X } from 'three/addons/...'`.

- **Relative URLs only** (`assets/tex/...`, never `/assets/...`): the game also runs inside the lobby at
  `/play/squad-surge/`.
- **Pure modules** (`vec.js`, `data.js`, `city-layout.js`, `hero.js`, `sim.js`, `bots.js`, `logic.js`,
  `protocol.js`) must not import `three` or touch `window`/`document`: they run in Node for the tests.
- Code style: Prettier (printWidth 110, singleQuote, trailingComma all). Short comments that say why.
  Plain English in comments and UI text.
- Tests: `games/squad-surge/test/*.test.mjs` with `node:test`, run from the repo root with `npm test`.

## Coordinates and conventions

Y up, metres, radians. Yaw 0 faces -Z; yaw grows turning left (helpers in `vec.js`: `yawDir`, `yawTo`,
`aimDir`). Ground is y = 0. City roughly spans x, z in [-240, 240]. Hero capsule: radius 0.45, height 1.85.
All shared state is plain JSON-able objects (`{x, y, z}` vectors), never Three.js objects.

## File ownership

| File(s) in `public/js/` (+ others)                                                                                                                   | Owner                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `vec.js`, `data.js`, `SPEC.md`                                                                                                                       | lead (done; you may tune numbers in data.js only if you own the system) |
| `engine.js`, `mats.js`, `fx.js`, `camera.js`                                                                                                         | ENGINE                                                                  |
| `city-layout.js` (pure), `city.js`                                                                                                                   | CITY                                                                    |
| `hero.js` (pure), `hero-models.js`                                                                                                                   | HEROES                                                                  |
| `sim.js` (pure), `bots.js` (pure), `enemy-models.js`                                                                                                 | ENEMIES                                                                 |
| `protocol.js`, `logic.js`, `net.js`, `store.js`, `audio.js`, `src/worker.js`, `package.json`, `wrangler.jsonc`, `public/manifest.webmanifest`, icons | NET                                                                     |
| `index.html`, `css/style.css`, `ui.js`, `input.js`                                                                                                   | UI                                                                      |
| `main.js`, `test/game.test.mjs` (integration test)                                                                                                   | INTEGRATOR (after the others)                                           |

Each builder also writes its own `test/<owner>.test.mjs` for its pure code, and may make a preview page
`public/dev/<owner>.html` (+ `public/dev/<owner>.js`) to look at its work in a browser. Do not edit files
you do not own; put requests for other owners in your report.

---

## vec.js (done)

`v3, copy, set, add, sub, scale, addScaled, dot, len, len2D, dist, dist2D, norm, lerp, lerpV, clamp,
damp, wrapAngle, dampAngle, yawDir, yawTo, aimDir, rng(seed) (.range .int .pick .chance), hashStr, q`.

## data.js (done)

`HEROES, HERO_IDS, ENEMIES, SHOTS, MISSIONS, missionById, scaledCount, bossHp, missionStars, PAR_TIME`
and constants `MAX_PLAYERS, GRAVITY, HERO_TICK, SNAP_TICK, REVIVE_TIME, DOWN_TIME, ULT_MAX,
COMBO_LIFTED_MULT`. Read it: it defines every hero power and enemy.

---

## ENGINE: engine.js, mats.js, fx.js, camera.js

### engine.js

```js
export async function createEngine(canvas, { quality = 'auto', onProgress } = {}) → engine
engine = {
  THREE,                     // the three module, for convenience
  renderer, scene, camera,   // PerspectiveCamera, fov 62, near 0.1, far 1500
  mats,                      // material library (mats.js), textures loaded
  fx,                        // effects system (fx.js)
  quality,                   // 'low' | 'medium' | 'high' (resolved from 'auto')
  setQuality(q),             // switch live
  setTimeOfDay?(...)         // optional
  render(dt),                // updates fx, renders through post-processing
  resize(),                  // called on window resize (engine also listens itself)
  worldToScreen(v3) → {x, y, visible}   // CSS pixels, for HUD damage numbers / markers
  shadowFocus(v3),           // centre of the shadow camera (follows the local hero)
  stats() → {fps, calls, tris}
  dispose()
}
```

- Renderer: WebGL2, `outputColorSpace = SRGBColorSpace`, `toneMapping = AgXToneMapping` (or ACES if it
  looks better: decide by eye), physically correct lights, `shadowMap` PCFSoft.
- **Environment**: load `assets/hdr/rooftop_night_2k.hdr` with `RGBELoader`, PMREM it, set
  `scene.environment` (intensity tuned for night) and use it as `scene.background` with slight
  `backgroundBlurriness` and `backgroundIntensity` so a real night skyline sits behind the city
  (on 'low' use `modern_buildings_night_1k.hdr`). Moonlight `DirectionalLight` with shadows that follow
  `shadowFocus`. `FogExp2`, blue-grey, plus a cheap height fog/haze if possible.
- **Post-processing** (`EffectComposer`): RenderPass → GTAOPass (high/medium) → UnrealBloomPass (threshold
  so only emissive/lights bloom) → custom grade pass (vignette, subtle chromatic aberration at edges,
  film grain, slight teal-orange grade, impact flash/desaturate hook `engine.pulse(kind)`) → OutputPass →
  SMAAPass (or FXAA on low). 'low' = no GTAO, half-res bloom, pixelRatio ≤ 1.25, shadows 1024. 'high' =
  pixelRatio ≤ 2, shadows 4096, GTAO. 'auto' picks by device (touch + small screen → low/medium) and
  steps down if average fps < 45 over 5 s (and back up isn't needed).
- `engine.pulse('hit'|'down'|'ult'|'boss')`: short full-screen grade change (hit = red edge flash,
  ult = brief bloom spike, down = desaturate).

### mats.js

```js
export function createMaterials(renderer, { quality, onProgress }) → mats   (mats.ready: Promise)
mats.get(name, { repeat: [u, v] } = {}) → THREE.Material   // cached per name+repeat
mats.suit(heroId, part) → MeshPhysicalMaterial  // part: 'base'|'trim'|'accent'|'visor'|'under'
mats.emissive(color, intensity) → material
mats.glass(tint) → reflective glass (MeshPhysicalMaterial, metalness 0, roughness 0.05, envMapIntensity high)
mats.robot(part) → part: 'armor'|'dark'|'joint'|'eye'|'warning'   (enemy materials, using metal textures)
```

PBR names (files in `public/assets/tex/<file>_{diff,nor,arm}.jpg`, 1k; `arm` = AO in R, roughness in G,
metalness in B; normal maps are OpenGL convention):

| name          | file                    | use                                       |
| ------------- | ----------------------- | ----------------------------------------- |
| asphalt       | asphalt_02              | roads (wet: lower roughness, puddle mask) |
| pavement      | pavement_02             | sidewalks                                 |
| concrete      | concrete_wall_008       | facades, barriers                         |
| brick         | red_brick_03            | older buildings                           |
| shutter       | painted_metal_shutter   | shop fronts                               |
| metalPlate    | metal_plate             | floors, robots                            |
| blueMetal     | blue_metal_plate        | robots, containers                        |
| rust          | rusty_metal_02          | debris, dumpsters                         |
| metalSheet    | box_profile_metal_sheet | roofs, warehouses                         |
| concreteFloor | concrete_floor_worn_001 | plazas, rooftops                          |
| leather       | fabric_leather_02       | hero undersuit                            |
| grate         | metal_grate_rusty       | vents, catwalks                           |

Diffuse maps are sRGB, the others linear; anisotropy max; mipmaps on. Wet asphalt: modify via
`onBeforeCompile` to add a world-space puddle mask (low roughness + darker albedo in puddles) so the
city lights reflect off the road through the environment map. Any material may be requested before
textures finish loading (it just updates when they arrive).

### fx.js (effects other modules call)

```js
engine.fx.burst(kind, pos, opts); // kinds: 'sparks','explosion','bigExplosion','debris','smoke','dust',
// 'electric','plasmaHit','gravity','shards','oil','heal'
// opts: {color, scale=1, dir (v3, for directional sprays), count}
engine.fx.beam(kind, from, to, opts); // kinds: 'lightning' (jagged, branching, flickers),'laser','gravity',
// 'tether'. opts: {color, width, life=0.15}. Returns handle with
// .update(from, to) and .kill() for beams that persist.
engine.fx.ring(pos, opts); // ground shockwave ring: {radius, color, life=0.5, thickness}
engine.fx.trail(object3D, opts); // ribbon trail following an object: {color, width, life}; returns handle .kill()
engine.fx.light(pos, opts); // transient light: {color, intensity, distance, life} (pooled, max 8)
engine.fx.shake(strength, time); // camera shake (0.1 small hit … 1 huge explosion)
engine.fx.hitStop(seconds); // freeze-frame feel: engine.timeScale dips for a few frames
engine.fx.decal(pos, normal, kind); // 'scorch','crack' on ground/walls, fades after 20 s
engine.fx.update(dt); // engine.render calls it
```

GPU-friendly: pooled InstancedMesh / Points with custom shaders, additive blending for energy,
soft particles. Sparks with velocity-stretched streaks, smoke with lit soft billboards,
explosions with fireball + shockwave + debris + light flash. Cap particle counts per quality.

### camera.js (third-person rig)

```js
export function createCameraRig(engine, layout) → rig
rig.update(dt, { target: v3 /* hero position, feet */, yaw, pitch, aiming: bool, sprinting: bool,
                 flying: bool, heroHeight = 1.85 })
rig.yaw, rig.pitch   // what the camera actually used this frame
rig.forward()        // unit aim vector the crosshair points along
rig.aimPoint(maxDist) → v3   // what the crosshair hits (layout.raycast), for aiming powers
```

Over-the-shoulder (right), distance ~4.2 m (3 when aiming, 5.5 sprinting/flying), smooth follow, FOV
kick on sprint, collision with buildings via `layout.raycast` (pull in, never clip). Pitch clamp
[-1.1, 1.2]. Applies `fx.shake` offsets.

---

## CITY: city-layout.js (pure) and city.js

### city-layout.js

```js
export function createLayout(seed = 1) → layout   // deterministic: same seed → identical city on every device
layout = {
  seed, size: 480,               // square, centred at the origin
  roads: [{x, z, w, d, dir: 'x'|'z', lanes}],      // road rectangles (centre + size)
  blocks: [{x, z, w, d}],                           // city blocks between roads
  buildings: [{id, x, z, w, d, h, yaw: 0, style, roofY, tiers?: [...]}],
       // style: 'glass' | 'office' | 'brick' | 'concrete' | 'warehouse'; h up to ~140 in the centre
  props: [{id, type, x, y, z, yaw, solid: bool, movable: bool, hp}],
       // type: 'car','van','bus','lamp','trafficLight','barrier','dumpster','bench','tree','hydrant',
       //       'billboard','busStop','container'. movable = Gravia can lift/throw it (cars, vans,
       //       dumpsters, containers, barriers). hp: destructible (0 = indestructible).
  areas: {
    start:  {x, z},                                  // where heroes spawn for free roam
    plaza:  {center, radius, heroSpawns: [v3 x4], spawns: [v3 ...]},
    grid:   {center, radius, heroSpawns, spawns, targets: [v3 x4]},     // relay pylons
    evac:   {center, radius, heroSpawns, spawns, defend: v3},            // evac transport position
    arena:  {center, radius, heroSpawns, spawns},                        // wide open boss area (radius ≥ 45)
  },
  groundAt(x, z) → y,              // top surface under (x, z): 0 on streets, roofY on a rooftop
  collide(pos, radius, height, vel?) → {grounded, groundY, hitWall}
       // moves pos (in place) out of buildings and solid props; slides along walls; zeroes vel into walls
  raycast(from, dir, maxDist, { props = true } = {}) → {dist, point, normal, buildingId?, propId?} | null
  overlapSphere(center, radius) → [{kind: 'building'|'prop', id}]
  lineOfSight(a, b) → bool         // nothing solid between two points
  navNext(from, to) → v3           // next waypoint toward `to` along streets (grid A* or flow field over
                                   // road cells), for ground enemies and bots; cheap enough to call 30×/s
}
```

Spatial hash for fast queries. Collision against axis-aligned boxes (buildings are AABBs; rotated props
use their bounding box). Heroes can stand on rooftops (groundAt returns roofY inside a footprint, and
collide lets you land on it), so Gravia and Volt have vertical play. Leave every area open (no buildings
inside `radius`), with cover props (cars, barriers) placed for fun fights.

### city.js

```js
export function buildCity(engine, layout) → city
city.group                      // add to scene (city.js adds it itself)
city.update(dt, cameraPos)      // LOD, nearest street lights → real point lights (pool of ~8), flicker
city.propObject(propId) → Object3D | null      // so moved/thrown props can be animated
city.setPropState(propId, {pos, yaw, roll?, pitch?, broken})   // from the sim (movable / destroyed props)
city.markers                    // Group for objective markers (pylons, evac ship) — see below
city.addObjective(kind, pos) → {object, setHp(frac), destroy()}  // kind: 'pylon' | 'evac'
```

Look: a dense night downtown. Glass towers in the centre, mixed offices/brick/concrete around, low
warehouses at the edge. Roads with lane markings, curbs, sidewalks, crosswalks, manholes; street lamps
(sodium orange) and white LED lamps; traffic lights; parked cars (detailed: body, glass, wheels, head/tail
lights emissive); bus stops; billboards and neon signage with original made-up brands; rooftop details
(AC units, water tanks, antennas with blinking red lights). Building windows: a facade shader with a
window grid where a random subset is lit warm/cool, interior-mapping or parallax look if affordable, glass
reflecting the environment. Merge static geometry by material and use InstancedMesh for repeats; target
< 250 draw calls and < 1.2 M triangles at 'high', less at 'low'. Distant buildings: cheaper LOD.
Pylons: tall sci-fi relay towers with glowing cores; evac: a large VTOL transport, landing lights.

---

## HEROES: hero.js (pure) and hero-models.js

### hero.js — the hero controller and powers (runs on the client that owns the hero; the host owns bots)

```js
export function createHero({ id, heroId, name, bot = false, pos }) → hero (plain object)
hero = {
  id, heroId, name, bot,
  pos: v3, vel: v3, yaw, pitch, grounded,
  hp, maxHp, ult: 0..ULT_MAX, down: false, downT, reviveT, deadT,
  cd: { attack, p1, p2, ult },          // seconds left
  anim: 'idle'|'run'|'sprint'|'jump'|'fall'|'land'|'glide'|'fly'|'attack1'|'attack2'|'attack3'|
        'p1'|'p2'|'ult'|'hit'|'down'|'revive'|'dash',
  animT,                                 // seconds in the current anim
  form: 'human'|'beast'|'raptor',        // Morph only
  state: {...}                           // power state (overload timer, barrier, lifted ids, dome, etc.)
  buffs: { dome: secs, roar: secs },     // applied by allies
  stats: { dmg, kills, downs, revives }
}
export function stepHero(hero, input, dt, ctx)
// input = { mx, my, yaw, pitch, jump, jumpPressed, sprint, attack, attackPressed,
//           p1Pressed, p2Pressed, ultPressed, interact, aimPoint?: v3 }
//   mx/my in [-1,1] relative to yaw (my = +1 is forward). *Pressed = true for one step only.
// ctx = { layout, enemies: [{id, type, pos, hp, radius, height, lifted, stunned}],  // enemies as this client sees them
//         heroes: [hero...], props: [{id, pos, movable}], emit(event), time }
export function damageHero(hero, dmg, { knock, from } = {}) → actual damage   // armour, dome, down state
export function healHero(hero, amount)
export function applyBuff(hero, kind, secs)
export function findTarget(hero, enemies, range, coneRad) → enemy | null      // soft lock-on
export function heroSnapshot(hero) → compact array (for the network)  /  applyHeroSnapshot(hero, arr)
```

Movement: acceleration/deceleration, turn toward move direction when not aiming (face aim yaw while
attacking/using powers), jump with coyote time and buffering, gravity `GRAVITY`, `layout.collide`, landing
from height plays 'land'. Gravia glides (hold jump: fall speed capped at 2 m/s, can hover in place for
up to 4 s). Morph raptor flies freely (input pitch controls altitude). Volt's dash moves through enemies.

Powers (numbers in `data.js`) emit events with `ctx.emit`:

```js
{ type: 'hit', enemyId, dmg, knock: v3, stun?: secs, lift?: secs, by: heroId, power: powerId }
{ type: 'fx', kind, by: heroId, pos?, to?, targets?: [ids], dir?, power }   // cosmetic; everyone plays it
{ type: 'prop', propId, action: 'lift'|'throw', vel?: v3, by }              // Gravia & props
{ type: 'ally', heroId, kind: 'heal'|'dome'|'roar'|'revive', amount?, secs?, by }
{ type: 'barrier', id, pos, yaw, width, height, hp, dur, by }               // Bulwark wall: the sim blocks shots with it
{ type: 'zone', kind: 'overload'|'singularity'|'dome', pos, radius, dur, by } // persistent areas the sim applies
```

Rules: lifted or stunned enemies take `COMBO_LIFTED_MULT` damage (emit fx kind 'combo' for the popup).
Dealing damage fills ult (1 per 4 dmg) and +1/s passively. A hero at 0 hp goes `down` (crawls slowly);
an ally holding interact within 2.5 m for `REVIVE_TIME` revives them at 40% hp; after `DOWN_TIME` they
respawn at the area's hero spawn with 60% hp.

### hero-models.js — what the heroes look like

```js
export function createHeroModel(engine, heroId) → model
model.root                      // Object3D, add to scene; origin at the feet
model.update(hero, dt)          // pose from hero state (anim, animT, form, vel, yaw) — call every frame
model.playFx(event)             // plays a hero 'fx' event (from this or a remote hero): lightning,
                                // dome, singularity, etc., using engine.fx and own meshes
model.setHighlight(bool)        // outline/rim for the local player's teammates when occluded (optional)
model.dispose()
```

Visuals (the core of the "real" look): procedural, detailed armoured suits built from many parts
(helmets with visors, layered chest/shoulder/forearm plates with bevels, under-suit with leather texture,
belts, gloves, boots), each hero a distinct silhouette: Volt sleek and aerodynamic with lightning-blue
light strips; Bulwark heavy armour with a forearm shield emitter; Gravia slim with floating orbital
gravity rings at her back; Morph organic armour plates that re-arrange. Morph's beast form is a large
armoured predator (quadruped-capable), raptor form a big armoured bird of prey. Skeleton of bones
(THREE.Bone/SkinnedMesh or a rigid-part hierarchy) animated procedurally: run cycles with proper foot
plant feel, weight shift, arm swing, attack anticipation/impact/follow-through, landing squash in the
knees, idle breathing, hit reactions, crawl when down. Power VFX must look spectacular: Volt's branching
lightning with lights flickering on the ground, Bulwark's translucent hex hard-light shield and dome
(fresnel shader), Gravia's space-warping singularity (distortion-like shader + particles sucked in) and
purple lift fields, Morph's shift (particles + scale morph) and roar shockwave.

---

## ENEMIES: sim.js (pure), bots.js (pure), enemy-models.js

### sim.js — the world simulation (runs on the host only; everyone else draws its snapshots)

```js
export function createSim({ missionId, seed, layout, heroCount }) → sim
sim.step(dt, heroes) → events[]   // heroes: array of hero objects (positions, hp, down) — read only
sim.applyHit(hit)                 // a 'hit' event from any hero (local or via network)
sim.applyEvent(ev)                // 'prop', 'barrier', 'zone' events from heroes
sim.snapshot() → snap             // compact, JSON-able, < 6 KB with 40 enemies
sim.load(snap)                    // a new host takes over from the last snapshot (host migration)
sim.state → { time, phase: 'intro'|'fight'|'won'|'lost', wave, waves, objective: {...}, boss?: {...} }
```

Events sim.step returns:

```js
{ type: 'dmgHero', heroId, dmg, knock: v3, from: enemyType }     // owner applies with damageHero
{ type: 'shot', kind, pos, vel }  /  { type: 'explode', pos, radius, kind }
{ type: 'spawn', id, enemyType } / { type: 'death', id, enemyType, pos, by } / { type: 'propBroken', propId }
{ type: 'objective', text, progress: 0..1 } / { type: 'wave', n, of }
{ type: 'boss', id, phase, attack }   // attack telegraphs: 'stomp','rockets','beam','summon','charge'
{ type: 'won' } / { type: 'lost', reason }
```

Snapshot (decode helpers exported: `decodeSnap(snap) → {time, enemies: [{id, type, pos, yaw, hp, maxHp,
state, lifted, stunned, t}], shots: [{id, kind, pos, vel}], props: [{id, pos, yaw, roll, broken}],
objective, wave, boss, barriers, zones}`). Enemy `state`: 'spawn','idle','move','aim','fire','melee',
'charge','stagger','lifted','stunned','dead'.

Mission flow: 'intro' (3 s) → 'fight' → 'won' / 'lost' (all heroes down at once for 6 s, or defend
target destroyed). AI: ground enemies path with `layout.navNext`, keep spacing (separation), take cover
behind props when hurt, flank; troopers strafe and burst-fire with telegraph (aim laser for 0.6 s before
firing); drones circle and dive; brutes charge with wind-up; bombers sprint and blink before exploding;
projectiles are simulated (dodgeable) and hit heroes by capsule test, blocked by buildings and Bulwark
barriers. Lifted enemies float helpless for the duration, then fall (fall damage). Titan: 11 m bipedal
mech with telegraphed attacks per phase, weak-point bonus damage (glowing core) and staggers after
heavy damage; summons adds. Difficulty fair but intense: 4 bots must be able to clear every mission.

### bots.js — hero bots (pure)

```js
export function createBotBrain(hero, { skill = 0.7 } = {}) → brain
brain.think(hero, ctx, dt) → input     // same shape as player input; ctx like stepHero's ctx + sim state
```

Bots move as a squad near the objective, pick targets, use each hero's powers sensibly (Gravia lifts
groups then Volt chains them; Bulwark walls between squad and troopers and domes when allies are low;
Morph goes beast in melee, raptor dives on groups), revive downed allies (top priority when safe),
dodge telegraphed attacks, stay out of the boss's stomp radius. They should look human: aim with
reaction delay and slight error, don't stack on one spot, use jump occasionally.

### enemy-models.js

```js
export function createEnemyView(engine) → view
view.sync(decodedSnap, dt)   // create/update/remove enemy and projectile meshes; interpolate between snapshots
                             // (call every frame with the latest decoded snapshot + its arrival time)
view.playEvent(ev)           // sim events: 'shot','explode','death','spawn','boss' telegraphs, ...
view.dispose()
```

Visuals: military robots, menacing, realistic hard-surface: hunter drone (quad-rotor, armoured, red sensor
eye, searchlight cone), Sentinel trooper (tall humanoid robot, armoured, rifle, visor slit), Ravager brute
(hulking, hydraulic pistons, glowing furnace chest), seeker mine (crawling spider-like bomb, blinking),
WARDEN-9 titan (11 m mech, heavy plating, rocket pods, beam cannon, glowing core weak point, footstep
dust and shake). Procedural animation (gait, recoil, stagger, death: sparks + fall apart into pieces that
bounce). Telegraphs clearly readable (red aim lasers, ground warning circles for stomp/rockets).

---

## NET: protocol.js, logic.js, net.js, store.js, audio.js, src/worker.js, package.json, wrangler.jsonc

### src/worker.js

Same design as `games/jet-rush/src/worker.js` (read it): a Durable Object `Room` per room code that
relays JSON messages; `GET /ws/<CODE>?name=…`; max 4 players; the oldest player is host; it sends
`{t:'welcome', id, host, peers}`, `{t:'join', id, name, host}`, `{t:'leave', id, host}`; relayed messages
arrive as `{f: fromId, m: msg}`; a message with `to` goes to one player only. Everything else →
`env.ASSETS.fetch`. wrangler name `squad-surge`, DO binding `ROOMS`, class `Room`.

### net.js

```js
export function createNet() → net           // online
export function createLocalNet() → net      // solo: same interface, no socket, this client is host
net.connect(code, name)  /  net.close()
net.id, net.host (id), net.isHost (bool), net.peers (Map id → name), net.status ('offline'|'connecting'|'online'|'retrying')
net.send(msg, to?)                           // msg is a protocol object
net.on(type, fn)                             // 'welcome','join','leave','host','status', and every message t
```

Auto-reconnect with backoff, keepalive ping, host migration announcement (`'host'` event when the host
changes). Base URL from `location.pathname` like jet-rush (works inside the lobby).

### protocol.js (pure) — message shapes, with encoders/decoders kept small

```
lobby   host → all   {t:'lobby', players:[{id, name, heroId, ready}], missionId, inMission}
pick    → host       {t:'pick', heroId}            ready → host {t:'ready', on}
start   host → all   {t:'start', missionId, seed, slots:[{id|null(bot), heroId, name, botId?}], time}
h       → all        {t:'h', s: heroSnapshot}      20 Hz, each client its own hero (host also its bots)
snap    host → all   {t:'snap', s: simSnapshot}    15 Hz
hit     → host       {t:'hit', ...hit}             sim events from heroes: also 'prop','barrier','zone'
ev      host → all   {t:'ev', e: [events]}         sim events everyone needs right away (deaths, explosions, dmgHero)
fx      → all        {t:'fx', e: fxEvent}          cosmetic power fx
ally    → owner      {t:'ally', e}                 buffs/heals/revives for a hero someone else owns
end     host → all   {t:'end', won, stars, time, stats}
chat    → all        {t:'chat', text}  (quick pings: 'Go!', 'Help!', 'Nice!')
```

### logic.js (pure)

`newCode()` (5 chars, no ambiguous letters), `cleanCode`, `cleanName`, `fmtTime`, `xpForMission`,
`levelFromXp`, `heroLevelPerks(level)`.

### store.js

localStorage profile under key `squad-surge/v1`: `{name, heroId, xp: {volt…}, stars: {missionId: 0..3},
settings: {quality:'auto', sens: 1, invertY: false, master: 0.8, music: 0.5, sfx: 0.9, aimAssist: true,
showFps: false}}`. `load()`, `save()`, `update(fn)`.

### audio.js

```js
export function createAudio() → audio
audio.unlock()                        // on first user gesture
audio.play(name, { pos?, vol = 1, rate = 1 })   // spatialised if pos given
audio.listener(pos, yaw)              // each frame
audio.music(mode)                     // 'menu' | 'tense' | 'action' | 'boss' | 'win' | 'lose' | null
audio.intensity(0..1)                 // music layers up with the fight
audio.setVolumes({master, music, sfx})
```

All sound synthesised with WebAudio (no files): punches with sub thump, electric crackle and zaps, hard
light hum, gravity warp (pitch-bent sub), beast roar (formant noise), bird screech, lasers, plasma,
rockets, explosions (layered noise + low boom + debris ticks), robot servo steps, titan stomps, UI ticks,
objective stings. Music: dark cinematic synth (pulsing bass ostinato, taiko-like hits, tension strings
pads), procedurally sequenced, layered by intensity. Names: `punch, punchHeavy, zap, chain, dash,
overload, bash, wall, slam, dome, pulse, lift, hurl, singularity, claw, shift, screech, dive, roar,
jump, land, step, hurt, down, revive, laser, plasma, rocket, explode, bigExplode, servo, stomp, alarm,
ui, uiBack, objective, wave, win, lose, combo`.

---

## UI: index.html, css/style.css, ui.js, input.js

### input.js

```js
export function createInput(canvas, store) → input
input.poll(dt) → { mx, my, lookX, lookY (radians this frame, sensitivity applied), jump, jumpPressed,
                   sprint, attack, attackPressed, p1Pressed, p2Pressed, ultPressed, interact,
                   pausePressed, aiming }
input.mode            // 'kbm' | 'touch' | 'pad' (last used)
input.lock() / unlock()   // pointer lock for mouse look
input.setTouchUI(bool)
```

Keyboard + mouse: WASD, mouse look (pointer lock), LMB attack, RMB aim (tighter camera) , Q / Shift? →
Q = power 1, E = power 2, R = ultimate, Space jump (hold to glide), Shift sprint, F interact/revive,
Esc pause. Gamepad (standard mapping): sticks, RT attack, LB p1, RB p2, LT+RT or Y ultimate, A jump, L3
sprint, X interact, Start pause; deadzones and response curves. Touch: left half floating joystick
(sprint when pushed to the edge), right half drag to look, buttons cluster bottom-right (attack big,
p1, p2, ult with charge ring, jump), interact button appears when relevant. Multi-touch safe.

### ui.js

```js
export function createUI(root, handlers) → ui
handlers: { onSolo(), onCreateRoom(), onJoinRoom(code), onPickHero(heroId), onReady(on),
            onStartMission(missionId), onLeave(), onSettings(settings), onResume(), onQuit(),
            onName(name), onChat(text) }
ui.show(screen, data)   // 'title' | 'heroes' | 'lobby' | 'loading' | 'hud' | 'pause' | 'results' | 'settings'
ui.lobby(data)          // {code, players, missionId, isHost, canStart, missions (with stars)}
ui.loading(frac, text)
ui.hud(state)           // every frame: { hero (local hero object), heroes: [{name, heroId, hp, maxHp, down, bot}],
                        //   objective: {text, progress}, wave, boss: {name, hp, maxHp, phase} | null,
                        //   cds: {p1, p2, ult (charge 0..1)}, powers: hero powers (names, max cds),
                        //   interact: text | null, fps?, ping? }
ui.toast(text, kind)    // 'info' | 'warn' | 'objective' | 'combo'
ui.damageNumber(x, y, value, kind)   // screen coords; kinds 'normal' | 'crit' | 'combo' | 'heal'
ui.marker(id, x, y, kind, visible)   // objective/ally markers on screen edges
ui.hitMarker(kill)      // crosshair hit tick
ui.damageDir(angle)     // red arc showing where damage came from
ui.results(data)        // {won, stars, time, stats per hero, xpGained, level}
ui.settings(settings)
ui.setTouch(bool)
```

Style: cinematic AAA (think modern superhero console game): dark translucent panels with fine 1px
borders, condensed uppercase display type (system font stack like "Barlow Condensed", "Arial Narrow",
sans-serif with letter-spacing), hero accent colours, subtle scanline/grain, sharp diagonal cuts,
animated transitions (slide/fade 150–250 ms, no bounce). Hero select: four large hero cards with role,
health/mobility/damage bars, power list with descriptions (from data.js), the hero's accent colour; a
live 3D hero turntable is a bonus (the integrator can mount `createHeroModel` into a slot you provide:
`ui.heroSlot` element). Lobby: room code big + copy/share link (`?room=CODE` in the URL),
players with picked heroes and ready state, mission select with stars (host), Start. HUD: health and
shield bar bottom-left with hero portrait-glyph, powers bottom-right (cooldown sweep, keybind label per
input mode), ult meter, teammates top-left, objective top-centre with progress, boss bar top, crosshair
with hit markers, damage direction indicators, combo popups, revive prompt. Safe areas
(`env(safe-area-inset-*)`), works from 360 px wide phones in landscape (ask to rotate in portrait) to 4K.
Name entry on first play. Accessible contrast; no layout shift. index.html also: `<canvas id="game">`,
`<div id="ui">`, meta viewport `viewport-fit=cover, user-scalable=no`, theme colour, manifest, apple
touch icon, description; the import map; `<script type="module" src="js/main.js"></script>`.

---

## INTEGRATOR: main.js (after everyone else)

Boot: loading screen → `createEngine` → `createLayout(seed)` → `buildCity` → title. Solo: local net, host,
4 slots (player + 3 bots with the other heroes). Online: lobby via protocol messages; host starts with a
seed; everyone builds the same layout from the seed. Frame loop: input → own hero `stepHero` (+ bots on
host via `brain.think`) → host `sim.step` → route events (hits → host sim, dmgHero → owner, ally → owner,
fx → everyone's models) → network sends at their ticks → views (`hero-models`, `enemy-models`,
`city.setPropState`) → camera rig → audio listener → `engine.render` → `ui.hud`. Remote heroes interpolate
100 ms behind. Results → XP/stars into store → back to lobby. `?room=CODE` auto-joins.
