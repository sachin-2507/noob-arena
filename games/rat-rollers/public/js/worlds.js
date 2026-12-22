// The worlds the courses are in. Pure data, so the levels, the menus and the tests can read it too: what it all looks
// like is in sky.js (light), land.js (ground and water), flora.js, life.js and skins.js.
export const WORLDS = [
  {
    id: 'sky',
    name: 'Cloud Sky',
    skies: ['morning', 'gold', 'dusk'],
    line: 'Wooden decks above a sea of clouds',
  },
  {
    id: 'jungle',
    name: 'Lost Jungle',
    skies: ['jungle', 'monsoon'],
    line: 'Mossy ruins, swinging logs, a tiger’s paw',
  },
  {
    id: 'snow',
    name: 'Snow Peaks',
    skies: ['snow', 'alpenglow'],
    line: 'Ice that slides and wind that shoves',
  },
  { id: 'sea', name: 'Coral Bay', skies: ['sea', 'sunset'], line: 'Piers, crab claws and water spouts' },
  {
    id: 'desert',
    name: 'Red Canyon',
    skies: ['desert', 'evening'],
    line: 'Rolling boulders and deep, slow sand',
  },
  { id: 'lava', name: 'Fire Mountain', skies: ['lava', 'embers'], line: 'Black rock over a lake of lava' },
];
/** How far the sea lies below the lowest deck. */
export const SEA = -3.4;
const BY = {};
for (const w of WORLDS) for (const s of w.skies) BY[s] = w;
/** Which world a kind of light belongs to. */
export const worldOf = (sky) => BY[sky] || WORLDS[0];
