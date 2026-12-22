// Loaded before anything that makes a surface: where the photographs are, and how leaves are drawn.
REAL.init({
  dir: 'assets/tex/',
  msaa: !REAL.LOW,
  // (only ever seen in small pieces or from far off: painted at half the size, which loads faster)
  coarse: [
    'paint',
    'planks',
    'roof',
    'fabric',
    'plaster',
    'wood',
    'steel',
    'gravel',
    'birch',
    'bark',
    'forest',
  ],
});
