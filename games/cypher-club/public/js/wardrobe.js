// Who people are and what they can wear: only names, colours and choices (looks.js makes the clothes).
const seeded = (n) => () => {
  n = (n + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), 1 | n);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// (the same as in human.js, to show them as swatches)
const SKINS = [0xf7dcc8, 0xedc3a3, 0xd9a47d, 0xb97c55, 0x8f5b3c, 0x5f3b27];
const HAIRS = [0x15100e, 0x3b2416, 0x6b4425, 0xa8743c, 0xd9b66f, 0xe9e2d3, 0x9a2b1f, 0xd94f8a, 0x3a6ff7, 0x35c18d, 0x8e5cf2, 0xff8a3d]; // prettier-ignore

/* ================================ the wardrobe ================================ */
const INK = [
  ['Black', 0x17181a],
  ['Charcoal', 0x3a3c40],
  ['Grey', 0x8a8d91],
  ['White', 0xf4f2ec],
  ['Cream', 0xe0d2b4],
  ['Red', 0xc4241d],
  ['Wine', 0x6d1620],
  ['Coral', 0xf0593a],
  ['Orange', 0xe67a1e],
  ['Tan', 0xb98a55],
  ['Brown', 0x5a3a26],
  ['Olive', 0x59603a],
  ['Forest', 0x1f4d3a],
  ['Teal', 0x1f8f80],
  ['Mint', 0x9fd8c0],
  ['Denim', 0x35496b],
  ['Pink', 0xe39aa6],
  ['Gold', 0xc99a35],
];
export const COLOURS = INK.map(([name, hex]) => ({
  name,
  hex,
  css: `#${hex.toString(16).padStart(6, '0')}`,
}));
const S = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const opt = (list) => list.map(([name, v]) => ({ name, v }));
/** What can be chosen, tab by tab. colour: 1 picks from COLOURS, or a list of its own. */
export const PARTS = {
  body: { tab: 'You', name: 'Body', list: opt([['Man', 'm'], ['Woman', 'f']]) },
  skin: { tab: 'You', name: 'Skin', swatch: SKINS.map(S), list: SKINS.map((h, i) => ({ name: `Tone ${i + 1}`, v: i })) },
  hair: { tab: 'You', name: 'Hair', list: opt([['Short', 'short'], ['Buzz', 'buzz'], ['Bald', 'bald'], ['Curly', 'curly'], ['Afro', 'afro'], ['Quiff', 'quiff'], ['Spiky', 'spiky'], ['Braids', 'braids'], ['Long', 'long'], ['Ponytail', 'ponytail'], ['Bun', 'bun'], ['Bob', 'bob']]) },
  hairCol: { tab: 'You', name: 'Hair colour', swatch: HAIRS.map(S), list: HAIRS.map((h, i) => ({ name: `Colour ${i + 1}`, v: i })) },
  beard: { tab: 'You', name: 'Beard', list: opt([['None', 'none'], ['Stubble', 'stubble'], ['Full', 'full'], ['Goatee', 'goatee'], ['Moustache', 'mustache']]) },
  top: { tab: 'Top', name: 'Top', list: opt([['Tee', 'tee'], ['Hoodie', 'hoodie'], ['Track top', 'track'], ['Varsity', 'varsity'], ['Bomber', 'jacket'], ['Tank', 'tank'], ['Football shirt', 'jersey'], ['Polo', 'polo']]) },
  topCol: { tab: 'Top', name: 'Top colour', colour: 1 },
  trim: { tab: 'Top', name: 'Print and trim colour', colour: 1 },
  print: { tab: 'Top', name: 'Print', list: opt([['None', ''], ['Cypher', 'CYPHER'], ['Breaker', 'BREAKER'], ['808', '808'], ['Boom Bap', 'BOOM BAP'], ['One Love', 'ONE LOVE'], ['Desi Boyz', 'DESI BEAT'], ['Number 23', '23'], ['Number 07', '07'], ['Boombox', '#box'], ['Star', '#star'], ['Vinyl', '#disc'], ['Crown', '#crown']]) },
  bottom: { tab: 'Legs', name: 'Bottoms', list: opt([['Jeans', 'jeans'], ['Cargos', 'cargo'], ['Track pants', 'trackpants'], ['Shorts', 'shorts'], ['Chinos', 'trousers']]) },
  botCol: { tab: 'Legs', name: 'Bottoms colour', colour: 1 },
  shoes: { tab: 'Legs', name: 'Shoes', list: opt([['Sneakers', 'sneakers'], ['High tops', 'high'], ['Boots', 'boots']]) },
  shoeCol: { tab: 'Legs', name: 'Shoe colour', colour: 1 },
  hat: { tab: 'Extras', name: 'Hat', list: opt([['None', 'none'], ['Snapback', 'snap'], ['Backwards cap', 'back'], ['Bucket hat', 'bucket'], ['Beanie', 'knit'], ['Bandana', 'band'], ['Headphones', 'cans']]) },
  hatCol: { tab: 'Extras', name: 'Hat colour', colour: 1 },
  glasses: { tab: 'Extras', name: 'Glasses', list: opt([['None', 'none'], ['Shades', 'shades'], ['Aviators', 'aviator'], ['Round', 'round']]) },
  chain: { tab: 'Extras', name: 'Chain', list: opt([['None', 'none'], ['Gold rope', 'rope'], ['Silver links', 'silver'], ['Gold mic', 'mic'], ['Ice star', 'star'], ['Big C', 'c']]) },
  ears: { tab: 'Extras', name: 'Earrings', list: opt([['None', 'none'], ['Gold hoops', 'hoops'], ['Silver hoops', 'silver'], ['Studs', 'studs']]) },
  extra: { tab: 'Extras', name: 'Wrists and knees', list: opt([['None', 'none'], ['Sweatbands', 'bands'], ['Gold watch', 'watch'], ['Knee pads', 'pads'], ['The lot', 'all']]) },
}; // prettier-ignore
for (const p of Object.values(PARTS)) if (p.colour) p.list = COLOURS.map((c, i) => ({ name: c.name, v: i }));
export const KEYS = Object.keys(PARTS);

/** A look is a short text, one letter for each choice; whatever arrives is made to fit. */
const ABC = 'abcdefghijklmnopqrstuvwxyz';
export const pack = (l) => KEYS.map((k) => ABC[l[k] || 0]).join('');
export function unpack(s) {
  const l = {};
  KEYS.forEach((k, i) => {
    const n = typeof s === 'string' ? ABC.indexOf(s[i] || 'a') : 0;
    l[k] = n < 0 || n >= PARTS[k].list.length ? 0 : n;
  });
  return l;
}
const at = (k, v) =>
  Math.max(
    0,
    PARTS[k].list.findIndex((o) => o.v === v),
  );
const col = (name) => INK.findIndex((c) => c[0] === name);
/** A look from names, for the people the club comes with. */
export function look(o) {
  const l = unpack('');
  for (const [k, v] of Object.entries(o))
    l[k] = PARTS[k].colour ? col(v) : typeof v === 'number' ? v : at(k, v);
  return l;
}
/** Somebody made up, always the same for the same number. They dress in two or three colours that go together. */
export function stranger(n) {
  const r = seeded(Math.floor(Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453)) + n * 31 + 7);
  for (let i = 0; i < 6; i++) r();
  const pick = (...a) => a[Math.floor(r() * a.length)];
  const f = n % 2 === 0; // as many women as men, however many are in
  const skin = Math.floor(r() * 6);
  const schemes = [
    ['Black', 'Red', 'Black', 'White', 'Red'],
    ['White', 'Red', 'Denim', 'White', 'Red'],
    ['Cream', 'Brown', 'Olive', 'Tan', 'Brown'],
    ['Charcoal', 'Coral', 'Black', 'Coral', 'Black'],
    ['Forest', 'Cream', 'Tan', 'White', 'Forest'],
    ['Wine', 'Cream', 'Black', 'White', 'Cream'],
    ['Grey', 'Black', 'Charcoal', 'White', 'Black'],
    ['Teal', 'White', 'Black', 'White', 'White'],
    ['Orange', 'White', 'Denim', 'White', 'Orange'],
    ['Olive', 'Orange', 'Black', 'Tan', 'Orange'],
    ['Mint', 'White', 'Denim', 'White', 'Mint'],
    ['Black', 'Gold', 'Black', 'Black', 'Gold'],
  ];
  const scheme = schemes[(n * 5 + 1) % schemes.length]; // next to each other, never the same colours
  return look({
    body: f ? 'f' : 'm',
    skin,
    hair: f ? pick('long', 'ponytail', 'long', 'bob', 'curly', 'ponytail', 'braids', 'bun') : pick('short', 'buzz', 'curly', 'afro', 'braids', 'quiff', 'bald'),
    hairCol: skin > 3 ? pick(0, 0, 1) : pick(0, 1, 1, 2, 3, r() < 0.3 ? 6 : 1, r() < 0.3 ? 4 : 0),
    beard: f ? 'none' : pick('none', 'none', 'stubble', 'goatee', 'full'),
    top: f ? pick('tee', 'hoodie', 'tank', 'track', 'varsity', 'jersey', 'tank') : pick('tee', 'hoodie', 'track', 'varsity', 'jersey', 'jacket', 'tee'),
    topCol: scheme[0],
    trim: scheme[1],
    print: pick('', 'CYPHER', 'BREAKER', '808', 'BOOM BAP', 'ONE LOVE', '23', '07', '#box', '#star', '#disc', '#crown'),
    bottom: pick('jeans', 'cargo', 'trackpants', 'jeans', f ? 'shorts' : 'cargo'),
    botCol: scheme[2],
    shoes: pick('sneakers', 'high', 'high', 'sneakers', 'boots'),
    shoeCol: scheme[3],
    hat: f ? pick('none', 'none', 'none', 'snap', 'bucket', 'band', 'cans', 'none') : pick('none', 'none', 'snap', 'back', 'bucket', 'knit', 'band', 'cans'),
    hatCol: scheme[4],
    glasses: pick('none', 'none', 'none', 'none', 'shades', 'round'),
    chain: pick('none', 'rope', 'silver', 'none', 'mic', 'none'),
    ears: f ? pick('hoops', 'hoops', 'silver', 'studs') : pick('none', 'none', 'none', 'studs'),
    extra: pick('none', 'bands', 'none', 'watch', 'none'),
  }); // prettier-ignore
}
export const STAFF = {
  dj: look({ body: 'f', skin: 4, hair: 'braids', hairCol: 0, top: 'varsity', topCol: 'Black', trim: 'Cream', print: 'CYPHER', bottom: 'cargo', botCol: 'Olive', shoes: 'high', shoeCol: 'White', hat: 'cans', hatCol: 'Red', chain: 'rope', ears: 'hoops', extra: 'watch' }), // prettier-ignore
  bar: look({ body: 'm', skin: 2, hair: 'quiff', hairCol: 0, beard: 'full', top: 'polo', topCol: 'Black', trim: 'Cream', bottom: 'trousers', botCol: 'Charcoal', shoes: 'boots', shoeCol: 'Brown', chain: 'silver', extra: 'watch' }), // prettier-ignore
  door: look({ body: 'm', skin: 5, hair: 'bald', beard: 'goatee', top: 'jacket', topCol: 'Black', trim: 'Black', bottom: 'trousers', botCol: 'Black', shoes: 'boots', shoeCol: 'Black', glasses: 'shades', chain: 'rope' }), // prettier-ignore
};
export const DEFAULT = look({ body: 'm', skin: 2, hair: 'short', hairCol: 0, beard: 'stubble', top: 'hoodie', topCol: 'Red', trim: 'White', print: 'CYPHER', bottom: 'cargo', botCol: 'Black', shoes: 'high', shoeCol: 'White', hat: 'back', hatCol: 'Black', chain: 'rope' }); // prettier-ignore
