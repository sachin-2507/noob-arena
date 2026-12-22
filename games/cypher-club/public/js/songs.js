// The club's playlist and its clock. No sound in here: just the notes and the time, so it can be tested in Node.
// Everyone hears the same song at the same moment, because the place in the playlist is worked out from the server's
// clock. Dancers count in "counts": one count is one beat (two beats in the half-time songs, which feel half as fast).

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#3' or 'Bb3' to a MIDI number. */
export function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}
/** 'step:note:length[:loudness]', notes joined with + for a chord, a>b for a slide from a to b. */
export function notes(text) {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((q) => {
      const [s, n, l = '1', v = '1'] = q.split(':');
      const [from, to] = n.split('>');
      return {
        s: Number(s),
        n: from.split('+').map(midi),
        to: to ? midi(to) : 0,
        l: Number(l),
        v: Number(v),
      };
    });
}
const LOUD = { x: 1, o: 0.68, '-': 0.34, r: 0.8, t: 0.72 };
/** 'x..o' to hits. x loud, o softer, - a ghost, r two quick ones, t three. */
export function hits(text) {
  const out = [];
  [...text.replace(/[\s|]/g, '')].forEach((c, s) => {
    if (c === '.') return;
    if (!(c in LOUD)) throw new Error(`bad hit ${c}`);
    const n = c === 'r' ? 2 : c === 't' ? 3 : 1;
    for (let i = 0; i < n; i++) out.push({ s: s + i / n, v: LOUD[c] * (n > 1 ? 0.72 + 0.14 * i : 1) });
  });
  return out;
}
const lanes = (o) => {
  const out = {};
  let len = 0;
  for (const [k, t] of Object.entries(o)) {
    const n = t.replace(/[\s|]/g, '').length;
    len = Math.max(len, n);
    out[k] = { len: n, hits: hits(t) };
  }
  return { len, lanes: out };
};
const part = (voice, len, text, o = {}) => ({ voice, len, notes: notes(text), gain: 1, ...o });

/* Sections: [name, bars, what plays]. power 0..1 drives the lights and the crowd. */
const S = (name, bars, power, o) => ({ name, bars, power, ...o });

export const SONGS = [
  {
    id: 'corner-store',
    name: 'Corner Store',
    style: 'Boom bap',
    bpm: 90,
    swing: 0.6,
    vinyl: 0.5,
    colors: ['#ff7a2e', '#ff2f3f', '#ffd2a0', '#2fd6b0'],
    drums: {
      main: lanes({
        kick: 'x......x..x..... x.....-x..x..x..',
        snare: '....x..-.-..x... ....x..-.-..x..-',
        hat: 'x.o.x.o.x.o.x.o. x.o.x.o.x.o.x...',
        open: '................ ..............o.',
      }),
      soft: lanes({ rim: '....x.......x...', hat: 'o.-.o.-.o.-.o.-.' }),
      fill: lanes({
        kick: 'x......x..x.x...',
        snare: '....x..-.xo.xoxx',
        hat: 'x.o.x.o.x.......',
      }),
    },
    parts: {
      keys: part(
        'rhodes',
        64,
        `0:F3+A3+C4+E4:7 10:F3+A3+C4+E4:3:.6 16:F3+A3+Bb3+D4:7 26:F3+Bb3+D4+G4:3:.6
         32:F3+A3+C4+D4:7 42:F3+A3+D4+F4:3:.6 48:G3+C#4+F4:7 56:G3+C#4+E4:6:.8`,
        { gain: 0.8 },
      ),
      bass: part(
        'upright',
        64,
        `0:D2:5 6:D2:2:.7 8:F2:2 10:A2:3 14:C3:2:.8 16:G2:5 22:G2:2:.7 24:Bb2:2 26:D3:3 30:F2:2:.8
         32:Bb1:5 38:Bb1:2:.7 40:D2:2 42:F2:3 46:A2:2:.8 48:A1:5 54:A1:2:.7 56:C#2:2 58:E2:3 62:G2:2:.8`,
      ),
      flute: part(
        'flute',
        128,
        `2:A4:2 4:C5:2 6:D5:6 14:F5:2 16:D5:3 19:C5:3 22:Bb4:2 24:A4:7 34:A4:2 36:C5:2 38:D5:4 42:E5:2 44:F5:4
         48:E5:3 51:C#5:3 54:A4:8 66:A4:2 68:C5:2 70:D5:6 78:A5:2 80:G5:3 83:F5:3 86:D5:2 88:Bb4:6
         96:D5:3 99:C5:3 102:A4:4 108:F4:2 110:G4:2 112:A4:6 120:C#5:2 122:E5:5`,
        { gain: 0.62 },
      ),
      horns: part('horns', 32, '0:D4+F4+A4:2 6:C4+E4+G4:1:.7 7:D4+F4+A4:3 30:A3+C#4+E4:2:.8', { gain: 0.5 }),
    },
    sections: [
      S('intro', 4, 0.25, { drums: 'soft', on: ['keys'], filter: 1 }),
      S('verse', 8, 0.5, { drums: 'main', on: ['keys', 'bass'], scratch: [30] }),
      S('hook', 8, 0.85, { drums: 'main', on: ['keys', 'bass', 'flute'], vox: 'hey', crash: 1 }),
      S('verse', 8, 0.6, { drums: 'main', on: ['keys', 'bass', 'horns'], scratch: [12, 28] }),
      S('break', 4, 0.35, { drums: 'soft', on: ['bass', 'flute'], rise: 1 }),
      S('hook', 8, 1, {
        drums: 'main',
        on: ['keys', 'bass', 'flute', 'horns'],
        vox: 'ho',
        crash: 1,
        drop: 1,
      }),
      S('outro', 4, 0.4, { drums: 'main', on: ['keys'], filter: -1 }),
    ],
  },
  {
    id: 'sunday-lowrider',
    name: 'Sunday Lowrider',
    style: 'G-funk',
    bpm: 96,
    swing: 0.55,
    colors: ['#ff5a2a', '#ff9d3c', '#e8265a', '#34c7a4'],
    drums: {
      main: lanes({
        kick: 'x.....x.x.x..... x.....x.x..x..x.',
        snare: '....x.......x... ....x.......x...',
        clap: '....x.......x... ....x.......x..-',
        hat: 'x.o.x.o.x.o.x.o. x.o.x.o.x.o.xoo.',
        shaker: '-o-x-o-x-o-x-o-x -o-x-o-x-o-x-o-x',
      }),
      soft: lanes({ clap: '....o.......o...', shaker: '-o-x-o-x-o-x-o-x' }),
      fill: lanes({ kick: 'x.....x.x...x.x.', snare: '....x..x..x.xoxx', shaker: '-o-x-o-x-o-x-o-x' }),
    },
    parts: {
      bass: part(
        'moog',
        32,
        `0:E2:3 3:E3:1:.7 6:D3:2:.8 8:E3:1:.7 10:E2:2 12:G2:2 14:A2:2 16:A2:3 19:A3:1:.7 22:G3:2:.8 24:A3:1:.7
         26:A2:2 28:B2:2 30:D3:2`,
        { gain: 0.95 },
      ),
      keys: part(
        'rhodes',
        64,
        `0:G3+B3+D4+F#4:10 14:G3+B3+D4+F#4:2:.6 16:G3+C#4+E4:10 30:G3+C#4+E4:2:.6 32:G3+B3+D4+F#4:10
         46:G3+B3+E4:2:.6 48:F#3+A3+C4+E4:7 56:D#4+A3+B3+F#4:7:.8`,
        { gain: 0.6 },
      ),
      chank: part(
        'guitar',
        16,
        '4:D4+G4+B4:1 7:D4+G4+B4:1:.5 12:D4+G4+B4:1 14:E4+G4+B4:1:.5 15:E4+G4+B4:1:.7',
        { gain: 0.5 },
      ),
      whine: part(
        'whine',
        64,
        `0:B5:6 6:A5:2 8:G5:4 12:A5:4 16:E5:10 28:G5:2 30:A5:2 32:B5:6 38:D6:4 42:B5:2 44:A5:4 48:G5:3 51:A5:3
         54:E5:9`,
        { gain: 0.3 },
      ),
    },
    sections: [
      S('intro', 4, 0.25, { drums: 'soft', on: ['bass'], filter: 1 }),
      S('verse', 8, 0.55, { drums: 'main', on: ['bass', 'chank'] }),
      S('hook', 8, 0.9, { drums: 'main', on: ['bass', 'keys', 'whine', 'chank'], crash: 1, vox: 'hey' }),
      S('verse', 8, 0.6, { drums: 'main', on: ['bass', 'keys', 'chank'], scratch: [28] }),
      S('break', 4, 0.35, { drums: 'soft', on: ['keys', 'whine'], rise: 1 }),
      S('hook', 8, 1, {
        drums: 'main',
        on: ['bass', 'keys', 'whine', 'chank'],
        crash: 1,
        vox: 'ho',
        drop: 1,
      }),
      S('outro', 4, 0.4, { drums: 'main', on: ['bass', 'keys'], filter: -1 }),
    ],
  },
  {
    id: 'midnight-808',
    name: 'Midnight 808',
    style: 'Trap',
    bpm: 144,
    half: true,
    swing: 0.5,
    colors: ['#ff1f3d', '#ff5a36', '#f2f0ea', '#19c3b1'],
    drums: {
      main: lanes({
        kick808: 'x......x..x..... x.........x..x..',
        clap: '........x....... ........x.......',
        snare: '........o....... ........o....-.-',
        hat: 'x.x.x.x.x.xrx.x. x.x.xtx.x.x.rrx.',
        open: '..............o. ................',
      }),
      soft: lanes({ rim: '........x.......', hat: 'o...o...o...o.r.' }),
      fill: lanes({ kick808: 'x......x..x.....', clap: '........x...x.xx', hat: 'x.x.trtrx.......' }),
    },
    parts: {
      bass: part(
        'sub808',
        64,
        `0:F#1:6 7:F#1:2:.8 10:F#1:5 16:F#1:7 26:A1:3 29:G#1>F#1:3 32:D2:6 39:D2:2:.8 42:D2:5 48:C#2:7 58:C#2:3
         61:E2>C#2:3`,
        { gain: 1 },
      ),
      bells: part(
        'bell',
        64,
        `0:F#5:3 3:C#5:3 6:A4:2 8:G#4:3 11:A4:3 14:C#5:2 16:F#5:3 19:C#5:3 22:A4:2 24:B4:3 27:A4:3 30:G#4:2
         32:F#5:3 35:D5:3 38:A4:2 40:G#4:3 43:A4:3 46:B4:2 48:F5:3 51:C#5:3 54:G#4:2 56:B4:3 59:G#4:3 62:C#5:2`,
        { gain: 0.5 },
      ),
      pad: part('strings', 64, '0:F#3+A3+C#4:31 32:F#3+A3+D4:15 48:F3+G#3+C#4:15', { gain: 0.42 }),
      hook: part(
        'piano',
        64,
        `0:F#3+C#4:6 8:A3+E4:4 14:G#3:2 16:F#3+C#4:10 32:D3+A3:6 40:F#3+D4:6 48:C#3+G#3:6 56:F3+C#4:7`,
        { gain: 0.55 },
      ),
    },
    sections: [
      S('intro', 8, 0.25, { drums: 'soft', on: ['bells'], filter: 1 }),
      S('verse', 8, 0.55, { drums: 'main', on: ['bass', 'bells'] }),
      S('hook', 16, 0.95, {
        drums: 'main',
        on: ['bass', 'bells', 'pad', 'hook'],
        crash: 1,
        vox: 'hey',
        drop: 1,
      }),
      S('verse', 8, 0.6, { drums: 'main', on: ['bass', 'hook'] }),
      S('break', 8, 0.3, { drums: 'soft', on: ['pad', 'bells'], rise: 1 }),
      S('hook', 16, 1, {
        drums: 'main',
        on: ['bass', 'bells', 'pad', 'hook'],
        crash: 1,
        vox: 'ho',
        drop: 1,
      }),
      S('outro', 4, 0.35, { drums: 'main', on: ['bells'], filter: -1 }),
    ],
  },
  {
    id: 'cardboard-kings',
    name: 'Cardboard Kings',
    style: 'Breakbeat',
    bpm: 110,
    swing: 0.54,
    vinyl: 0.35,
    colors: ['#ff8a1f', '#ff3b30', '#fff1d6', '#12b886'],
    drums: {
      main: lanes({
        kick: 'x.x.......x..x.. x.x.......xx....',
        snare: '....x..-.-..x..- ....x..-.-..x.oo',
        hat: 'x.x.x.x.x.x.x.x. x.x.x.x.x.x.x...',
        open: '................ ..............x.',
        conga: '..-..o-o..-..oo. ..-..o-o..o.oo-o',
      }),
      soft: lanes({ conga: 'o.-..o-o..-..oo.', hat: 'x.x.x.x.x.x.x.x.', rim: '....x.......x...' }),
      fill: lanes({ kick: 'x.x...x...x.x...', snare: '....x..x.xx.xxxx', open: 'x...............' }),
    },
    parts: {
      bass: part(
        'moog',
        32,
        `0:A1:2 3:A1:1:.7 6:G2:1:.8 7:A2:2 10:C2:2 12:D2:1 13:D#2:1 14:E2:2 16:A1:2 19:A1:1:.7 22:G2:1:.8 23:A2:2
         26:E2:2 28:G2:1 29:G#2:1 30:A2:1`,
      ),
      clav: part(
        'clav',
        32,
        `0:A3+C4:1 2:G3:1:.6 3:A3+C4:1 5:D4:1:.7 6:C4:1 8:A3:1:.6 9:G3:1:.6 10:A3+C4:1 13:E4:1:.8 14:D4:1
         16:A3+C4:1 18:G3:1:.6 19:A3+C4:1 21:D4:1:.7 22:D#4:1 23:E4:1:.7 26:G4:1 27:E4:1:.6 28:D4:1 30:C4:1`,
        { gain: 0.55 },
      ),
      horns: part(
        'horns',
        64,
        `0:A3+C4+E4+G4:2 3:A3+C4+E4+G4:3 28:G3+B3+D4+F4:1:.8 30:G#3+C4+D#4+F#4:2 32:A3+C4+E4+G4:2
         35:A3+C4+E4+G4:3 48:D4+F#4+A4+C5:4 56:E4+G#4+B4+D5:6`,
        { gain: 0.62 },
      ),
      organ: part('strings', 64, '0:A3+C4+E4:30 32:A3+C4+E4:15 48:D4+F#4+A4:8 56:E4+G#4+B4:7', {
        gain: 0.3,
      }),
    },
    sections: [
      S('intro', 4, 0.35, { drums: 'soft', on: ['clav'], filter: 1 }),
      S('verse', 8, 0.65, { drums: 'main', on: ['bass', 'clav'], scratch: [28] }),
      S('hook', 8, 0.95, {
        drums: 'main',
        on: ['bass', 'clav', 'horns', 'organ'],
        crash: 1,
        vox: 'hey',
        drop: 1,
      }),
      S('break', 8, 0.75, { drums: 'main', on: [], scratch: [4, 14, 20, 30] }),
      S('verse', 8, 0.7, { drums: 'main', on: ['bass', 'clav'], scratch: [12, 28] }),
      S('hook', 8, 1, {
        drums: 'main',
        on: ['bass', 'clav', 'horns', 'organ'],
        crash: 1,
        vox: 'ho',
        drop: 1,
      }),
      S('outro', 4, 0.45, { drums: 'soft', on: ['bass'], filter: -1 }),
    ],
  },
  {
    id: 'gully-sunrise',
    name: 'Gully Sunrise',
    style: 'Desi hip hop',
    bpm: 98,
    swing: 0.53,
    colors: ['#ff6a1f', '#ff2d55', '#ffc27a', '#1fbf8f'],
    drums: {
      main: lanes({
        kick: 'x......x..x..... x.....x...x..x..',
        clap: '....x.......x... ....x.......x...',
        dhol: 'x..x..x.x..x..x. x..x..x.x..x.xx.',
        dholt: '..o-.o-o..o-.o-o ..o-.o-o..o-.ooo',
        tabla: '-.o.-oo.-.o.-oot -.o.-oo.-.o.trtr',
        hat: 'x.o.x.o.x.o.x.o. x.o.x.o.x.o.x.o.',
      }),
      soft: lanes({
        tabla: 'x.o.-oo.x.o.-oot',
        bayan: 'x..o..x...o.x...',
        shaker: '-o-x-o-x-o-x-o-x',
      }),
      fill: lanes({ dhol: 'x..x..x.x.x.xxxx', dholt: '..o-.o-oooooxxxx', clap: '....x.......x.x.' }),
    },
    parts: {
      bass: part('sub808', 32, '0:D2:4 6:D2:2:.8 10:D2:4 16:D2:4 22:D#2:3 26:D2:2 28:C2>D2:4', {
        gain: 0.95,
      }),
      tumbi: part(
        'tumbi',
        32,
        `0:D5:1 2:D5:1:.7 3:D5:1 5:F#5:1 6:D5:1:.8 8:D5:1 10:G5:1 11:F#5:1:.8 13:D#5:1 14:D5:1 16:D5:1 18:D5:1:.7
         19:D5:1 21:F#5:1 22:D5:1:.8 24:A5:1 26:G5:1 27:F#5:1:.8 29:D#5:1 30:D5:1`,
        { gain: 0.62 },
      ),
      drone: part('sitar', 32, '0:D3+A3:16 16:D3+A3+D4:16:.8', { gain: 0.5 }),
      shehnai: part(
        'reed',
        64,
        `0:A4:3 3:Bb4:1 4:A4:4 8:F#4:3 11:G4:1 12:F#4:4 16:D#4:3 19:F#4:1 20:D#4:4 24:D4:7 32:A4:3 35:Bb4:1
         36:C5:4 40:Bb4:3 43:A4:1 44:G4:4 48:F#4:3 51:G4:1 52:F#4:2 54:D#4:2 56:D4:7`,
        { gain: 0.42 },
      ),
    },
    sections: [
      S('intro', 4, 0.3, { drums: 'soft', on: ['drone', 'tumbi'], filter: 1 }),
      S('verse', 8, 0.6, { drums: 'main', on: ['bass', 'tumbi'] }),
      S('hook', 8, 0.95, {
        drums: 'main',
        on: ['bass', 'tumbi', 'shehnai', 'drone'],
        crash: 1,
        vox: 'hoi',
        drop: 1,
      }),
      S('verse', 8, 0.65, { drums: 'main', on: ['bass', 'drone', 'tumbi'], scratch: [28] }),
      S('break', 4, 0.4, { drums: 'soft', on: ['drone', 'shehnai'], rise: 1 }),
      S('hook', 8, 1, {
        drums: 'main',
        on: ['bass', 'tumbi', 'shehnai', 'drone'],
        crash: 1,
        vox: 'hoi',
        drop: 1,
      }),
      S('outro', 4, 0.45, { drums: 'main', on: ['tumbi'], filter: -1 }),
    ],
  },
  {
    id: 'last-train-south',
    name: 'Last Train South',
    style: 'Drill',
    bpm: 142,
    half: true,
    swing: 0.5,
    colors: ['#ff2a2a', '#f4efe6', '#ff7a45', '#11b5a4'],
    drums: {
      main: lanes({
        kick808: 'x.....x.....x... ..x...x...x.....',
        snare: '........x....... ............x...',
        clap: '........o....... ............o..-',
        hat: 'x..x..x.x..x..x. x..x..x.x..rt.x.',
        open: '................ ......o.........',
      }),
      soft: lanes({ rim: '........x....... ............x...', hat: 'o..o..o.o..o..o. o..o..o.o..o..r.' }),
      fill: lanes({ kick808: 'x.....x.........', snare: '........x..x..xx', hat: 'x..x..x.trtr....' }),
    },
    parts: {
      bass: part(
        'sub808',
        64,
        `0:G1:6 6:G1>D2:5 12:Bb1:4 18:G1:4 22:G1>F1:4 26:F1>G1:6 32:D#2:6 38:D#2>Bb1:5 44:D#2:4 50:D2:4
         54:D2>A1:5 60:D2>F2:4`,
        { gain: 1 },
      ),
      keys: part(
        'piano',
        64,
        `0:G4+Bb3:3 3:Bb4:3 6:D5:2 8:C#5:3 11:D5:3 14:Bb4:2 16:G4+Bb3:3 19:Bb4:3 22:D5:2 24:F5:3 27:D5:3 30:Bb4:2
         32:G4+D#4:3 35:Bb4:3 38:D#5:2 40:D5:3 43:D#5:3 46:Bb4:2 48:F#4+D4:3 51:A4:3 54:D5:2 56:C5:3 59:A4:3
         62:F#4:2`,
        { gain: 0.55 },
      ),
      pad: part('strings', 64, '0:G3+Bb3+D4:31 32:G3+Bb3+D#4:15 48:F#3+A3+D4:15', { gain: 0.42 }),
      flute: part(
        'flute',
        64,
        '0:D5:10 12:C#5:2 14:D5:10 26:F5:4 32:G5:8 42:F5:4 46:D#5:2 48:D5:8 58:C5:2 60:A4:4',
        { gain: 0.45 },
      ),
    },
    sections: [
      S('intro', 8, 0.25, { drums: 'soft', on: ['keys'], filter: 1 }),
      S('verse', 8, 0.6, { drums: 'main', on: ['bass', 'keys'] }),
      S('hook', 16, 0.95, {
        drums: 'main',
        on: ['bass', 'keys', 'pad', 'flute'],
        crash: 1,
        vox: 'hey',
        drop: 1,
      }),
      S('verse', 8, 0.65, { drums: 'main', on: ['bass', 'pad'] }),
      S('break', 8, 0.3, { drums: 'soft', on: ['keys', 'pad'], rise: 1 }),
      S('hook', 16, 1, {
        drums: 'main',
        on: ['bass', 'keys', 'pad', 'flute'],
        crash: 1,
        vox: 'ho',
        drop: 1,
      }),
      S('outro', 4, 0.35, { drums: 'main', on: ['keys'], filter: -1 }),
    ],
  },
];

/* ---------------- the clock ---------------- */
let ms = 0;
let counts = 0;
for (const s of SONGS) {
  s.bars = s.sections.reduce((n, q) => n + q.bars, 0);
  s.perBar = s.half ? 2 : 4; // counts in a bar
  s.barMs = 240000 / s.bpm;
  s.ms = s.bars * s.barMs;
  s.counts = s.bars * s.perBar;
  s.startMs = ms;
  s.startCount = counts;
  ms += s.ms;
  counts += s.counts;
  let bar = 0;
  for (const q of s.sections) {
    q.start = bar;
    bar += q.bars;
  }
}
export const LOOP_MS = ms;
export const LOOP_COUNTS = counts;
export const EPOCH = 1766000000000;

const mod = (a, n) => ((a % n) + n) % n;
/** Where the playlist is at a moment (server time in ms). epoch: when it started from the top. */
export function at(time, epoch = EPOCH) {
  const loop = Math.floor((time - epoch) / LOOP_MS);
  const m = mod(time - epoch, LOOP_MS);
  let i = SONGS.length - 1;
  while (i > 0 && SONGS[i].startMs > m) i--;
  const song = SONGS[i];
  const barF = Math.min((m - song.startMs) / song.barMs, song.bars - 1e-9);
  const bar = Math.floor(barF);
  let k = song.sections.length - 1;
  while (k > 0 && song.sections[k].start > bar) k--;
  const section = song.sections[k];
  return {
    i,
    song,
    bar,
    barF,
    step: (barF - bar) * 16, // sixteenths into the bar
    beat: barF * 4,
    section,
    sectionBar: bar - section.start,
    left: song.ms - (m - song.startMs),
    count: loop * LOOP_COUNTS + song.startCount + barF * song.perBar, // never goes back, whatever the song
  };
}
/** The moment a count falls on: the other way round. */
export function timeOf(count, epoch = EPOCH) {
  const loop = Math.floor(count / LOOP_COUNTS);
  const c = mod(count, LOOP_COUNTS);
  let i = SONGS.length - 1;
  while (i > 0 && SONGS[i].startCount > c) i--;
  const s = SONGS[i];
  return epoch + loop * LOOP_MS + s.startMs + ((c - s.startCount) / s.perBar) * s.barMs;
}
/** The epoch that makes song i start at a moment. */
export const epochFor = (i, time) => time - SONGS[i].startMs - LOOP_MS; // (a whole round back, so that no count is below zero)
/** Seconds in one count of a song. */
export const countSec = (song) => song.barMs / song.perBar / 1000;
/** When a sixteenth sounds, in sixteenths: the off ones come late in a swung song. */
export function swung(step, swing) {
  const b = Math.floor(step / 2) * 2;
  const f = step - b;
  return b + (f < 1 ? f * swing * 2 : swing * 2 + (f - 1) * (2 - swing * 2));
}
