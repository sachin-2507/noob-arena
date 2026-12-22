// The courses. Every level is a short script of decks, gaps and things in the way (see course.js for the words).
// test/rat.test.mjs sends a bot through all of them, so a level nobody could finish never goes live.
import { WORLDS } from './worlds.js';
import { Course, rngFrom } from './course.js';

const L = [];
const level = (id, name, sky, hint, gold, build) => L.push({ id, name, sky, hint, gold, build });

level('first-roll', 'First Roll', 'morning', 'Roll over the gaps: jump just before the edge.', 26, (c) => {
  c.start(15, 12).bits(3, 0, 8, 0, 12);
  c.sign('arrow', 4.4, 11.5);
  c.arc(4, 2.6).gap(2.6).deck(9, 9).bits(3);
  c.arc(4, 3, 0.4).gap(3, 0.4).deck(8, 8, { rails: 3 }).bits(3, -2, 1.5, 2, 6.5);
  c.arc(4, 3, 0.4).gap(3, 0.4).deck(8, 7).bits(3);
  c.gap(2.6, 0.3).deck(16, 14, { rails: 3 }).cp(3).bits(5, 0, 6, -3, 13);
  c.sign('cheese', 5.6, 10);
  c.side(3).ramp(9, 6, 2.2).bits(3).deck(8, 7, { rails: 3 });
  c.arc(5, 3.4).gap(3.4).deck(9, 7).bits(4, 2, 2, -2, 7);
  c.corner(9, 90, { rails: 1 | 8 }).cp(4.5);
  c.gap(2.6).deck(7, 6).bits(3).gap(2.8).side(2.4).deck(7, 6).bits(3).gap(2.8).side(-2.4).deck(7, 6).bits(3);
  c.gap(2.6, 0.4).deck(12, 9, { rails: 3 }).cp(3).trap(-1.8, 7).trap(1.8, 7).bits(4, 0, 5, 0, 10.5);
  c.arc(4, 3).gap(3, 0.4).deck(8, 7).bits(2).deck(8, 3.4).bits(3).deck(7, 7);
  c.gap(3, 0.5).finish();
});

level(
  'sky-steps',
  'Sky Steps',
  'morning',
  'Steps go up: jump each one. Rails keep you on, corners do not.',
  32,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.4, 0.9).deck(5, 8).bits(2);
    c.gap(2.2, 0.9).deck(5, 7).bits(2);
    c.gap(2.2, 0.9).deck(5, 6).bits(2);
    c.corner(9, 90, { rails: 1 | 8 }).cp(5);
    c.side(0).arc(4, 3).gap(3).side(2.2).deck(7, 5).bits(3);
    c.gap(2.8, 0.5).side(-4).deck(7, 5).bits(3);
    c.gap(2.8, 0.5).side(4).deck(7, 5).bits(3);
    c.gap(2.6)
      .side(-2.2)
      .corner(11, -90, { rails: 2 | 8 })
      .cp(5);
    c.ramp(10, 6, 3).bits(4);
    c.deck(6, 6, { rails: 3 });
    c.boost(0, 3.4).arc(6, 7, -0.8).gap(7.4, -1.2).deck(11, 9).bits(3, 0, 5, 0, 10);
    c.corner(9, -90, { rails: 2 | 8 }).cp(4.5);
    c.gap(2.2, 0.9).deck(4.6, 5).bits(1).gap(2.2, 0.9).side(-2).deck(4.6, 5).bits(1);
    c.gap(2.2, 0.9)
      .side(3)
      .deck(4.6, 5)
      .bits(1)
      .gap(2.2, 0.9)
      .side(-1)
      .deck(8, 7, { rails: 3 })
      .cp(2.4)
      .bits(3, 0, 4, 0, 7);
    c.gap(2.6, -1.6).deck(6, 6).bits(2).gap(3, -1.6).deck(6, 6).bits(2).gap(3, -1.6).deck(9, 7).bits(3);
    c.corner(9, 45, { round: 1 });
    c.ramp(9, 5, 2.6).bits(3).deck(6, 7);
    c.gap(3, 0.4).finish();
  },
);

level(
  'narrow-planks',
  'Narrow Planks',
  'gold',
  'Straight and steady. Small corrections, no wild turns.',
  32,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.deck(10, 1.7, { k: 'beam' }).bits(5);
    c.deck(8, 9, { rails: 3 }).bits(2, -2, 2, 2, 6);
    c.side(-2.6).deck(9, 1.5, { k: 'beam' }).bits(4);
    c.gap(2.2).deck(8, 1.5, { k: 'beam' }).bits(3);
    c.corner(9, 90, { rails: 1 }).cp(4.5);
    c.deck(7, 1.7, { k: 'beam' }).bits(3);
    c.gap(2.4, 0.4).deck(5, 5).bits(1);
    c.gap(2.4, 0.4).deck(9, 1.6, { k: 'beam' }).bits(4);
    c.corner(9, -60, { round: 1 }).cp(4.5);
    c.ramp(10, 1.9, 1.8, { k: 'beam' }).bits(4);
    c.deck(7, 7, { rails: 3 });
    c.arc(5, 3.6).gap(3.6, -0.5).deck(8, 1.8, { k: 'beam' }).bits(3);
    c.corner(9, -60, { round: 1 }).cp(4.5);
    c.deck(8, 1.5, { k: 'beam' }).bits(3).deck(5, 5).gap(2.2).side(1.6).deck(6, 1.6, { k: 'beam' }).bits(2);
    c.gap(2.2)
      .side(-3.2)
      .deck(6, 1.6, { k: 'beam' })
      .bits(2)
      .gap(2.2)
      .side(1.6)
      .deck(7, 7, { rails: 3 })
      .cp(2.4);
    c.ramp(10, 1.9, -2.2, { k: 'beam' }).bits(4).deck(12, 1.5, { k: 'beam' }).bits(5).deck(6, 7);
    c.gap(2.6, 0.2).finish();
  },
);

level(
  'mallet-lane',
  'Mallet Lane',
  'morning',
  'Watch the swing, then go. Mallets hit the middle hardest.',
  28,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.6).deck(14, 8, { rails: 3 }).mallet(5, 3.2).mallet(10.5, 3.2, 0.5).bits(4);
    c.arc(4, 3, 0.4).gap(3, 0.4).deck(8, 7).bits(3, -2, 2, 2, 6);
    c.gap(2.8, 0.4)
      .corner(10, -90, { rails: 2 | 8 })
      .cp(5);
    c.deck(15, 6.4).mallet(4, 2.8).mallet(8, 2.8, 0.33).mallet(12, 2.8, 0.66).bits(5);
    c.arc(4, 3.4).gap(3.4).deck(9, 8, { rails: 3 }).cp(2.5).bits(2, 0, 5, 0, 8);
    c.corner(9, 45, { round: 1 });
    c.gap(2.6, 0.3).deck(16, 6).mallet(5, 2.6).mallet(11, 2.6, 0.5).bits(5, -1.5, 2, 1.5, 14);
    c.corner(9, 45, { round: 1 }).cp(4.5);
    c.gap(2.4)
      .deck(6, 7)
      .gap(2.6, 0.4)
      .deck(18, 5.4)
      .mallet(4, 2.5)
      .mallet(7.5, 2.5, 0.25)
      .mallet(11, 2.5, 0.5);
    c.mallet(14.5, 2.5, 0.75).bits(6);
    c.gap(2.6).deck(8, 8, { rails: 3 }).cp(2.4).bits(2, 0, 4, 0, 7);
    c.ramp(12, 6, 2.6).mallet(6, 3).bits(3).deck(8, 7);
    c.gap(3, 0.5).finish();
  },
);

level(
  'cracker-crossing',
  'Cracker Crossing',
  'gold',
  'Crackers crumble half a second after you touch them. Keep rolling.',
  36,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(1.2).crackers(4, 3).gap(1.2);
    c.deck(7, 8, { rails: 3 }).bits(3);
    c.gap(1).crackers(6, 2).gap(1);
    c.corner(9, 90, { rails: 1 | 8 }).cp(4.5);
    c.gap(1.4).crackers(2, 3).gap(2.6, 0.5).crackers(2, 3).gap(2.6, 0.5).crackers(2, 3).gap(1.6);
    c.deck(8, 8, { rails: 3 }).cp(2.5).bits(3, 0, 4, 0, 7);
    c.arc(4, 3).gap(3).crackers(3, 2).gap(3, 0.3).crackers(3, 2).gap(2);
    c.corner(9, -45, { round: 1 });
    c.gap(1).crackers(7, 1, 2.6).gap(1);
    c.deck(8, 8, { rails: 3 }).cp(2.5).bits(3, 0, 4, 0, 7);
    c.gap(1.2)
      .crackers(3, 3)
      .gap(1)
      .deck(4, 5)
      .gap(1)
      .crackers(2, 2)
      .gap(2.6, 0.4)
      .crackers(2, 2)
      .gap(2.6, 0.4);
    c.corner(10, -45, { round: 1 }).cp(5);
    c.gap(2.4).deck(11, 7).mallet(5.5, 3).bits(3).gap(1.2).crackers(5, 2).gap(1.2);
    c.finish();
  },
);

level(
  'moving-day',
  'Moving Day',
  'morning',
  'Decks on the move carry you with them. Wait for one to come close.',
  38,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.2).mover(7, 6, 'x', 3.4, 5.4).bits(2);
    c.gap(2.2).deck(7, 8, { rails: 3 }).bits(3);
    c.gap(2.4).mover(6, 6, 'y', 1.5, 4.8).bits(1);
    c.gap(2.4, 0.6).mover(6, 6, 'y', 1.5, 4.8, 0.5).bits(1);
    c.gap(2.4, 0.6)
      .corner(10, 90, { rails: 1 | 8 })
      .cp(5);
    c.gap(4.6).mover(6, 5, 'z', 2.6, 5).gap(4.6);
    c.deck(7, 7, { rails: 3 }).bits(3).cp(2.5);
    c.gap(2.2).mover(6, 5, 'x', 3.6, 5).bits(1);
    c.gap(2.2).mover(6, 5, 'x', 3.6, 5, 0.5).bits(1);
    c.gap(2.2)
      .corner(10, -90, { rails: 2 | 8 })
      .cp(5);
    c.deck(4, 5).gap(4.8, 1).mover(6, 6, 'z', 2.4, 4.6, 0.25).gap(4.8, 1).deck(7, 7).bits(2);
    c.cp(2.4).gap(2.2).mover(5.4, 5, 'x', 3, 4.8).gap(2.2).mover(5.4, 5, 'x', 3, 4.8, 0.33).gap(2.2);
    c.mover(5.4, 5, 'x', 3, 4.8, 0.66).gap(2.2).deck(8, 8, { rails: 3 }).cp(2.4).bits(3, 0, 4, 0, 7);
    c.gap(2.4, 1).mover(6, 6, 'y', 1.6, 5).bits(1).gap(2.4, 1).deck(8, 7).bits(2);
    c.gap(2.8).finish();
  },
);

level(
  'cat-alley',
  'Cat Alley',
  'dusk',
  'The paw peeks out just before it swipes. Never stop in front of it.',
  34,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.sign('paw', 4, 11);
    c.gap(2.6).deck(15, 7).paw(4.5, 1, 3.4).paw(10.5, -1, 3.4, 0.5).bits(5);
    c.gap(2.8, 0.4).deck(7, 7, { rails: 3 }).bits(2);
    c.corner(9, -90, { rails: 2 | 8 }).cp(4.5);
    c.gap(2.6)
      .deck(17, 6)
      .paw(3.5, 1, 3, 0)
      .paw(8.5, 1, 3, 0.33)
      .paw(13.5, 1, 3, 0.66)
      .bits(6, 1.2, 2, 1.2, 15);
    c.gap(2.6, 0.3).deck(7, 7, { rails: 3 }).trap(-1.6, 4).trap(1.6, 4).bits(2, 0, 2, 0, 6).cp(1.4);
    c.corner(9, 90, { rails: 1 | 8 });
    c.gap(3).deck(16, 6).paw(4, -1, 2.8).paw(8, 1, 2.8, 0.5).paw(12, -1, 2.8, 0.1).bits(5);
    c.gap(2.8, 0.4).deck(8, 8, { rails: 3 }).cp(2.4).bits(3, 0, 4, 0, 7);
    c.corner(9, 45, { round: 1 });
    c.deck(9, 2, { k: 'beam' }).paw(4.5, 1, 3.6).bits(4).deck(7, 7);
    c.gap(2.6, 0.3).deck(20, 6.6).paw(4, 1, 2.8).paw(4, -1, 2.8, 0.5).trap(0, 8.6).paw(13, 1, 2.8, 0.2);
    c.paw(17, -1, 2.8, 0.7).bits(6, -1.8, 2, 1.8, 18);
    c.gap(3, 0.4).finish();
  },
);

level(
  'rolling-pins',
  'Rolling Pins',
  'gold',
  'Jump over the pin as it comes round, or follow it.',
  31,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.6).deck(11, 9, { rails: 3 }).pin(5.5, 3.6, 3.8, 1).bits(4, -2.6, 2, -2.6, 9);
    c.gap(2.8, 0.4).deck(6, 6).bits(2);
    c.gap(2.6).corner(12, 60, { round: 1 });
    c.last.spin = 0.55;
    c.pin(6, 4.4, 4.6, -1);
    c.gap(2.6).deck(8, 8, { rails: 3 }).cp(2.4).bits(2, 0, 4, 0, 7);
    c.gap(2.8, 0.4)
      .deck(18, 7.4)
      .pin(5, 3.2, 3.2, 1, { r: 1.2 })
      .pin(12.5, 3.2, 3.2, -1, { r: -1.2 })
      .bits(5, -2, 2, 2, 16);
    c.corner(10, -60, { round: 1 }).cp(5);
    c.gap(2.4).mover(7, 7, 'x', 2.6, 5.6).gap(2.4, 0.3);
    c.deck(12, 9).pin(6, 4, 3, 1).bits(4, 3.2, 2, 3.2, 10);
    c.corner(9, 45, { round: 1 }).cp(4.5);
    c.gap(2.6, 0.4)
      .deck(9, 5)
      .bits(3)
      .gap(2.6, 0.4)
      .deck(9, 9, { rails: 3 })
      .pin(4.5, 3.8, 3, -1)
      .bits(3, 3, 1, 3, 8);
    c.gap(2.6).deck(7, 7, { rails: 3 }).cp(2.4).gap(2.4).corner(12, -45, { round: 1 });
    c.last.spin = -0.6;
    c.pin(6, 4.4, 4.2, 1);
    c.gap(2.6).deck(10, 7).mallet(5, 2.8).bits(3);
    c.gap(3).finish();
  },
);

level(
  'citrus-hill',
  'Citrus Hill',
  'morning',
  'Oranges roll down the hill. Swerve round them or hop over.',
  34,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.2, 0.2).ramp(18, 8, 4.2, { rails: 3 }).oranges(2, 5.4).bits(5, -2.6, 2, 2.6, 15);
    c.deck(8, 9, { rails: 3 }).cp(3).bits(2, 0, 5, 0, 7);
    c.boost(0, 6.4).arc(6, 7, -0.6).gap(7.4, -1).deck(9, 9).bits(2, 0, 4, 0, 8);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.gap(2, 0.2).ramp(20, 7.4, 4.8).oranges(3, 5.6, [-2, 2, 0]).bits(5, 2.4, 2, -2.4, 17);
    c.deck(7, 8, { rails: 3 }).cp(2.6);
    c.corner(9, -90, { rails: 2 | 8 });
    c.gap(2.6).deck(6, 6).sponge(0, 4.4).gap(3.4, 3).deck(9, 8).cp(3).bits(3);
    c.gap(2, 0.2).ramp(16, 7, 3.8).oranges(2, 4.6, [-1.7, 1.7]).bits(4);
    c.deck(6, 7, { rails: 3 }).cp(2.4);
    c.gap(2.8, -1).deck(8, 7).bits(3).corner(9, 45, { round: 1 });
    c.gap(2, 0.2).ramp(14, 7, 3.4).oranges(2, 4.4, [-1.7, 1.7]).bits(4).deck(5, 7);
    c.deck(5, 6).sponge(0, 3.6).gap(3.4, 3).deck(10, 8).bits(3);
    c.gap(2.8).finish();
  },
);

level(
  'big-cheese',
  'The Big Cheese',
  'dusk',
  'Everything at once. The giant cheese is waiting at the top.',
  46,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.8, 0.4).deck(13, 7).mallet(4, 2.8).paw(9.5, 1, 3).bits(4);
    c.gap(1.2).crackers(5, 2).gap(1.2, 0.2);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.gap(2.4).mover(6, 6, 'x', 3.2, 5).gap(2.4, 0.4);
    c.deck(11, 8).pin(5.5, 3.5, 3.2, -1).bits(3, 2.6, 2, 2.6, 9);
    c.gap(2, 0.2).ramp(16, 7, 3.8, { rails: 3 }).oranges(2, 5).bits(4);
    c.corner(9, -90, { rails: 2 | 8 }).cp(4.5);
    c.deck(9, 1.8, { k: 'beam' }).bits(4);
    c.deck(6, 6).sponge(0, 4.4).gap(3.4, 3).deck(8, 8, { rails: 3 }).cp(2.4).bits(2, 0, 4, 0, 7);
    c.gap(2.6).deck(15, 6).paw(3.5, -1, 2.8).mallet(8, 2.6, 0.3).paw(12, 1, 2.8, 0.5).bits(5);
    c.corner(10, 60, { round: 1 }).cp(5);
    c.gap(1.4).crackers(2, 2).gap(2.8, 0.4).crackers(2, 2).gap(2.8, 0.4).crackers(2, 2).gap(1.4);
    c.deck(8, 7, { rails: 3 }).cp(2.4);
    c.boost(0, 6.4).arc(6, 7).gap(7.4, -0.8).deck(12, 9).pin(7, 3.8, 3, 1).bits(3, 3, 2, 3, 10);
    c.corner(10, -90, { rails: 2 | 8 }).cp(5);
    c.gap(2.2, 0.8)
      .side(1.6)
      .deck(4.8, 5)
      .bits(1)
      .gap(2.2, 0.8)
      .side(-3.2)
      .deck(4.8, 5)
      .bits(1)
      .gap(2.2, 0.8)
      .side(1.6)
      .deck(7, 7)
      .trap(-1.7, 4)
      .trap(1.7, 4);
    c.deck(10, 1.7, { k: 'beam' }).bits(4).deck(6, 7, { rails: 3 }).cp(2.4);
    c.gap(2.2)
      .mover(6, 6, 'x', 3, 5)
      .gap(2.2)
      .mover(6, 6, 'x', 3, 5, 0.5)
      .gap(2.2)
      .deck(14, 6.6)
      .mallet(4, 2.7)
      .mallet(8, 2.7, 0.5)
      .paw(11.5, -1, 3)
      .bits(5);
    c.corner(9, 45, { round: 1 }).cp(4.5);
    c.gap(2, 0.2).ramp(20, 7.4, 5, { rails: 3 }).oranges(3, 5.4, [-2, 2, 0]).bits(5, 2.4, 2, -2.4, 17);
    c.deck(6, 7);
    c.gap(3, 0.5).finish(20, 13);
  },
);

// ================================================================ the Lost Jungle: logs, toadstools, tigers
level(
  'into-the-jungle',
  'Into the Jungle',
  'jungle',
  'Logs swing slowly. Roll past right behind them.',
  30,
  (c) => {
    c.start(14, 11).bits(3, 0, 7, 0, 12);
    c.sign('paw', 4.4, 11.5);
    c.arc(4, 2.8, 0.3).gap(2.8, 0.3).deck(9, 8, { rails: 3 }).bits(3, -2, 2, 2, 7);
    c.gap(2.6).deck(11, 1.9, { k: 'beam' }).bits(5);
    c.deck(7, 8).bits(2, 2, 2, -2, 5.5);
    c.gap(2.8, 0.4).deck(13, 7, { rails: 3 }).mallet(6.5, 3.6).bits(4);
    c.corner(10, 60, { round: 1 }).cp(5);
    c.gap(2.6)
      .side(2)
      .deck(6, 6)
      .bits(2)
      .gap(2.6, 0.4)
      .side(-3.6)
      .deck(6, 6)
      .bits(2)
      .gap(2.6, 0.4)
      .side(1.6)
      .deck(7, 7)
      .bits(2);
    c.gap(1.4).crackers(3, 3).gap(1.4);
    c.deck(8, 8, { rails: 3 }).cp(2.4).bits(3, 0, 4, 0, 7);
    c.corner(10, 60, { round: 1 });
    c.deck(6, 6).sponge(0, 4.4).gap(3.4, 3).deck(10, 8).bits(3);
    c.gap(2.6).deck(14, 6.6).mallet(4.5, 3.2).mallet(10, 3.2, 0.5).bits(4);
    c.arc(4, 3).gap(3, -0.6).deck(8, 7).bits(2);
    c.gap(2.8, 0.4).finish();
  },
);

level(
  'toadstool-trail',
  'Toadstool Trail',
  'jungle',
  'Toadstools throw you high. Steer in the air.',
  33,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.6).deck(7, 7).sponge(0, 5).arc(4, 3.6, 3).gap(3.6, 3).deck(9, 8, { rails: 3 }).bits(3);
    c.gap(2.4).deck(9, 1.8, { k: 'beam' }).bits(4).deck(6, 6).sponge(0, 4.4).gap(3.4, 3).deck(8, 8).bits(2);
    c.corner(10, -90, { rails: 2 | 8 }).cp(5);
    c.gap(3, -1.6)
      .deck(6, 6)
      .bits(2)
      .gap(3.2, -1.6)
      .side(1.8)
      .deck(6, 6)
      .bits(2)
      .gap(3.2, -1.6)
      .side(-1.8)
      .deck(9, 7, { rails: 3 })
      .bits(3);
    c.gap(2.6).deck(14, 7).mallet(5, 3).mallet(10, 3, 0.35).bits(4);
    c.gap(2.6, 0.3).corner(11, 45, { round: 1 }).cp(5);
    c.gap(2.4)
      .deck(5.4, 5)
      .sponge(0, 3.8)
      .gap(3.6, 2.6)
      .deck(5.4, 6)
      .sponge(0, 3.8)
      .gap(3.6, 2.6)
      .deck(10, 8, { rails: 3 })
      .bits(3);
    c.deck(9, 8).cp(2.4).trap(-1.7, 5.4).trap(1.7, 5.4).bits(2, 0, 4, 0, 8);
    c.boost(0, 7.2).arc(6, 7, -0.8).gap(7.4, -1.4).deck(11, 9).bits(3);
    c.corner(9, 45, { round: 1 });
    c.gap(1.4).crackers(5, 2).gap(1.4);
    c.deck(8, 8, { rails: 3 }).cp(2.4);
    c.gap(2.8).deck(12, 1.8, { k: 'beam' }).bits(5).deck(6, 6).gap(2.8, 0.4).finish();
  },
);

level(
  'temple-steps',
  'Temple Steps',
  'jungle',
  'The old floor crumbles under you. Do not stop on it.',
  36,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.2, 0.8)
      .deck(5, 8)
      .bits(1)
      .gap(2.2, 0.8)
      .deck(5, 8)
      .bits(1)
      .gap(2.2, 0.8)
      .deck(8, 8, { rails: 3 })
      .trap(0, 4.6)
      .bits(2, 2, 2, 2, 7);
    c.gap(1.2).crackers(4, 3).gap(1.2);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.gap(2.4, 0.6).deck(12, 8.4).pin(6, 3.6, 3.8, 1).bits(4, -2.7, 2, -2.7, 10);
    c.gap(1.2).crackers(2, 2).gap(2.6, 0.7).crackers(2, 2).gap(2.6, 0.7).crackers(2, 2).gap(1.4, 0.2);
    c.deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.corner(10, -90, { rails: 2 | 8 });
    c.ramp(12, 6.4, 3.2, { rails: 3 }).bits(4).deck(7, 7).trap(-1.6, 3.4).trap(1.6, 3.4);
    c.gap(2.6)
      .mover(6.4, 6, 'y', 1.4, 4.8)
      .bits(1)
      .gap(2.6, 0.6)
      .mover(6.4, 6, 'y', 1.4, 4.8, 0.5)
      .bits(1)
      .gap(2.6, 0.6);
    c.corner(11, 60, { round: 1 }).cp(5.5);
    c.gap(2.6).deck(16, 6.8).mallet(4, 2.9).trap(0, 8).mallet(12, 2.9, 0.5).bits(5, 1.8, 2, -1.8, 14);
    c.gap(1.3).crackers(6, 1, 2.6).gap(1.3);
    c.deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.gap(2.2, 0.8).deck(5, 7).gap(2.2, 0.8).deck(5, 6).gap(2.2, 0.8).finish(17, 12);
  },
);

level(
  'tiger-gate',
  'Tiger Gate',
  'monsoon',
  'When the flap trembles, the tiger is about to strike.',
  36,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.sign('paw', 4, 11);
    c.gap(2.6).deck(12, 7).paw(6, 1, 3.4).bits(4);
    c.gap(2.6, 0.4).deck(8, 1.9, { k: 'beam' }).bits(3).deck(7, 7, { rails: 3 }).bits(2);
    c.corner(10, 60, { round: 1 }).cp(5);
    c.gap(2.6)
      .deck(18, 6.6)
      .paw(4, 1, 3, 0)
      .mallet(9, 2.8, 0.2)
      .paw(14, -1, 3, 0.4)
      .bits(6, -1.5, 2, 1.5, 16);
    c.gap(2.8, 0.4).deck(7, 7).sponge(0, 5).gap(3.5, 3).deck(9, 8, { rails: 3 }).cp(2.4).bits(3, 0, 4, 0, 8);
    c.corner(10, -60, { round: 1 });
    c.gap(2.6)
      .deck(20, 6)
      .paw(3.6, -1, 2.8)
      .paw(8, 1, 2.8, 0.25)
      .paw(12.4, -1, 2.8, 0.5)
      .paw(16.8, 1, 2.8, 0.75)
      .bits(6);
    c.gap(1.3).crackers(3, 2).gap(1.3);
    c.corner(10, -60, { round: 1 }).cp(5);
    c.gap(2.4)
      .mover(6.4, 6, 'x', 3.2, 5)
      .gap(2.4)
      .deck(12, 7)
      .paw(4, 1, 2.8)
      .trap(-1.4, 8)
      .trap(1.4, 8)
      .bits(3, 0, 2, 0, 10);
    c.gap(2.8, 0.3).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.corner(10, 60, { round: 1 });
    c.deck(10, 1.8, { k: 'beam' })
      .bits(4)
      .deck(6, 6)
      .gap(2.8)
      .deck(14, 6.6)
      .mallet(4, 2.7)
      .mallet(8, 2.7, 0.5)
      .paw(12, 1, 2.8, 0.3)
      .bits(4);
    c.gap(3, 0.4).finish();
  },
);

level(
  'coconut-run',
  'Coconut Run',
  'monsoon',
  'Coconuts bounce down the ramps. They look surprised, too.',
  38,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.2, 0.2).ramp(17, 8, 4, { rails: 3 }).oranges(2, 5.2).bits(5, 2.4, 2, -2.4, 14);
    c.deck(8, 9, { rails: 3 }).cp(3).bits(2, 0, 5, 0, 7);
    c.gap(3, -1.4)
      .deck(7, 6)
      .bits(2)
      .gap(3, -1.4)
      .side(2)
      .deck(12, 8.6)
      .pin(6, 3.8, 3.6, -1)
      .bits(3, 2.8, 2, 2.8, 10);
    c.corner(11, 90, { rails: 1 | 8 }).cp(5.5);
    c.gap(2.4)
      .mover(6.6, 6, 'x', 3.4, 5.2)
      .bits(1)
      .gap(2.4, 0.3)
      .mover(6.6, 6, 'x', 3.4, 5.2, 0.4)
      .bits(1)
      .gap(2.4, 0.3);
    c.deck(7, 7, { rails: 3 }).cp(2.4);
    c.gap(2, 0.2).ramp(20, 7.4, 5).oranges(3, 5.4, [-2, 2, 0]).bits(5, 2.4, 2, -2.4, 17);
    c.deck(7, 8, { rails: 3 }).bits(2);
    c.corner(10, -90, { rails: 2 | 8 }).cp(5);
    c.boost(0, 5).deck(3, 7).boost(0, 1.4).arc(6, 7, -0.8).gap(7.4, -1.2).deck(12, 9).bits(3);
    c.gap(2.6).corner(12, 45, { round: 1 });
    c.last.spin = 0.5;
    c.gap(2.6).deck(9, 7).trap(0, 5).bits(2, 2, 2, 2, 8).cp(1.6);
    c.gap(2, 0.2).ramp(15, 7, 3.6).oranges(2, 4.6, [-1.7, 1.7]).bits(4).deck(6, 7);
    c.gap(2.8).deck(12, 6.4).mallet(4, 2.8).mallet(8.5, 2.8, 0.5).bits(3);
    c.gap(3, 0.4).finish();
  },
);

// ================================================================ the Snow Peaks: ice, wind, snowballs
level('fresh-snow', 'Fresh Snow', 'snow', 'Blue ice is slippery: turn early and gently.', 31, (c) => {
  c.start(14, 11).bits(3, 0, 7, 0, 12);
  c.sign('ice', 4.4, 11.5);
  c.gap(2.6).ice(11, 8, { rails: 3 }).bits(4, -1.8, 2, 1.8, 9);
  c.gap(2.6, 0.4).deck(8, 7).bits(2);
  c.gap(2.6).corner(12, 45, { surf: 'ice', round: 1 });
  c.gap(2.4).deck(9, 8, { rails: 3 }).cp(2.5).bits(3, 0, 4, 0, 8);
  c.ramp(10, 7, -2, { rails: 3 }).bits(3).ice(10, 7).bits(3);
  c.arc(4, 3.2).gap(3.2).deck(9, 8).bits(2);
  c.corner(10, 90, { rails: 1 | 8 }).cp(5);
  c.gap(2.4, 0.4)
    .side(1.6)
    .ice(6, 6)
    .bits(1)
    .gap(2.4, 0.4)
    .side(-3.2)
    .ice(6, 6)
    .bits(1)
    .gap(2.4, 0.4)
    .side(1.6)
    .ice(6, 6)
    .bits(1);
  c.gap(2.6).deck(12, 7.4, { rails: 3 }).mallet(6, 3.2).bits(3).cp(2);
  c.gap(1.4).crackers(4, 3).gap(1.4);
  c.corner(10, -45, { round: 1 });
  c.ice(14, 7, { rails: 3 }).bits(5, 2, 2, -2, 12);
  c.gap(3, 0.3).finish();
});

level(
  'slippery-slope',
  'Slippery Slope',
  'snow',
  'Downhill on ice you pick up speed. Brake before the bends.',
  33,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.4, 0.3).ramp(12, 7, -2.6, { surf: 'ice', rails: 3 }).bits(4);
    c.corner(12, 60, { round: 1, surf: 'ice' }).bits(1, 0, 6, 0, 6);
    c.gap(2.4).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.ramp(14, 6.4, -3, { surf: 'ice', rails: 1 }).bits(4, -1.2, 2, 1.2, 12);
    c.corner(12, -90, { surf: 'ice', rails: 2 | 8 }).cp(6);
    c.gap(2.6).ice(16, 6).trap(-1.4, 5).trap(1.4, 10.5).bits(5, 1.4, 3, -1.4, 13);
    c.arc(4, 3.4, -0.6).gap(3.4, -0.6).deck(8, 8).bits(2);
    c.corner(10, 45, { round: 1 }).cp(5);
    c.boost(0, 6).arc(6, 7, -1).gap(7.4, -1.4).ice(15, 9, { rails: 3 }).bits(4);
    c.deck(6, 7).gap(2.4, 0.4).ice(9, 1.9, { k: 'beam' }).bits(4).deck(7, 7, { rails: 3 }).cp(2.4);
    c.corner(12, 60, { round: 1, surf: 'ice' });
    c.gap(2.4).ramp(12, 6.4, 3).bits(4).deck(6, 7);
    c.gap(2.6).ice(12, 7).pin(6, 3.2, 3.8, 1).bits(3, -2.6, 2, -2.6, 10);
    c.gap(3, 0.3).finish();
  },
);

level(
  'howling-pass',
  'Howling Pass',
  'snow',
  'Watch the windsocks: when they stand out, lean into the wind.',
  34,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.sign('wind', 4, 11);
    c.gap(2.6).deck(14, 8, { rails: 2 }).gust(7, 9, 1, 5.4).bits(4);
    c.gap(2.6, 0.4).deck(8, 7).bits(2);
    c.gap(2.6).deck(14, 6.6).gust(7, 9, -1, 5, 0.3).bits(5, -1.6, 2, 1.6, 12);
    c.corner(10, -60, { round: 1 }).cp(5);
    c.gap(2.4)
      .deck(6, 6)
      .gust(7.4, 8, 1, 4.8, 0.2)
      .gap(2.8)
      .deck(6, 6)
      .bits(2)
      .gap(2.8, 0.4)
      .deck(7, 7, { rails: 3 })
      .bits(2);
    c.deck(9, 2.2, { k: 'beam' }).gust(4.5, 5, -1, 5.2, 0.5, 12).bits(4).deck(7, 7, { rails: 3 }).cp(2.4);
    c.corner(10, 60, { round: 1 });
    c.gap(2.6, 0.4).ice(13, 7.4).gust(6.5, 8, 1, 5, 0.1).bits(4, 1.8, 2, 1.8, 11);
    c.gap(2.6).deck(12, 7).mallet(6, 3).bits(3).cp(1.6);
    c.gap(1.4).crackers(4, 2).gap(1.4);
    c.corner(10, 60, { round: 1 }).cp(5);
    c.gap(2.6).deck(18, 6).gust(4.5, 6, 1, 4.6).gust(13, 6, -1, 4.6, 0.5).bits(6);
    c.ramp(10, 6, 2.4).bits(3).deck(6, 7);
    c.gap(2.8, 0.3).finish();
  },
);

level(
  'snowball-alley',
  'Snowball Alley',
  'alpenglow',
  'Snowballs on the ramps, a frozen fish on a chain.',
  36,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.2, 0.2).ramp(17, 8, 4, { rails: 3 }).oranges(2, 5).bits(5, -2.4, 2, 2.4, 14);
    c.deck(8, 8, { rails: 3 }).cp(2.6).bits(2);
    c.gap(2.6).deck(15, 6.8).mallet(4.5, 3).mallet(10.5, 3, 0.5).bits(5);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.gap(2.6).ice(10, 7).bits(3, -1.6, 2, 1.6, 8).gap(2.8, 0.4).ice(10, 7).bits(3, 1.6, 2, -1.6, 8);
    c.gap(2.2, 0.2).ramp(18, 7.4, 4.4).oranges(3, 5.2, [-2, 2, 0]).bits(5, 2.2, 2, -2.2, 15);
    c.deck(7, 8, { rails: 3 }).cp(2.4);
    c.corner(10, -90, { rails: 2 | 8 });
    c.gap(3, -1.6)
      .deck(6, 6)
      .bits(2)
      .gap(3.2, -1.6)
      .deck(6, 6)
      .bits(2)
      .gap(3.2, -1.6)
      .deck(9, 8)
      .cp(3)
      .bits(2);
    c.deck(6, 6).sponge(0, 4.4).gap(3.4, 3).deck(8, 8, { rails: 3 }).bits(2);
    c.gap(2.6).ice(16, 7).mallet(5, 2.9).mallet(11, 2.9, 0.4).bits(4);
    c.corner(10, 45, { round: 1 }).cp(5);
    c.gap(2, 0.2).ramp(15, 7, 3.6).oranges(2, 4.5, [-1.7, 1.7]).bits(4).deck(6, 7);
    c.gap(2.8).finish();
  },
);

level(
  'frozen-falls',
  'Frozen Falls',
  'alpenglow',
  'Thin ice cracks. A leopard is fishing beside it.',
  39,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(1.3).crackers(5, 2).gap(1.3);
    c.deck(12, 7).paw(6, 1, 3.2).bits(4);
    c.gap(2.6, 0.4).corner(12, 60, { round: 1, surf: 'ice' });
    c.last.spin = -0.45;
    c.gap(2.6).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.gap(2.6).ice(12, 8.4).pin(6, 3.6, 3.6, 1).bits(3, 2.8, 2, 2.8, 10);
    c.gap(2.4).mover(6.4, 6, 'x', 3.2, 5.2).gap(2.4, 0.4).mover(6.4, 6, 'y', 1.5, 4.8).gap(2.4, 0.5);
    c.corner(10, 60, { round: 1 }).cp(5);
    c.gap(1.3).crackers(2, 2).gap(2.6).crackers(2, 2).gap(2.6).crackers(2, 2).gap(1.4);
    c.ice(16, 6.4).paw(4.5, -1, 3).paw(11, 1, 3, 0.5).bits(5);
    c.deck(7, 7, { rails: 3 }).cp(2.4);
    c.corner(10, -90, { rails: 2 | 8 });
    c.deck(10, 2, { k: 'beam', surf: 'ice' }).bits(4).deck(7, 7).gust(3.5, 6, 1, 5).bits(2);
    c.gap(2.8, 0.4).deck(15, 6.6).mallet(4, 2.8).paw(9, 1, 2.9, 0.3).mallet(12.5, 2.8, 0.6).bits(4);
    c.corner(10, -60, { round: 1 }).cp(5);
    c.ramp(12, 7, -2.8, { surf: 'ice', rails: 3 })
      .bits(3)
      .boost(0, 10.6)
      .arc(6, 7, -0.6)
      .gap(7.2, -1)
      .deck(12, 9)
      .bits(3);
    c.gap(1.3).crackers(4, 3).gap(1.3).finish();
  },
);

// ================================================================ Coral Bay: piers, crabs, anchors, spouts
level('sunny-pier', 'Sunny Pier', 'sea', 'A quiet harbour. Mind the gaps between the piers.', 30, (c) => {
  c.start(14, 11).bits(3, 0, 7, 0, 12);
  c.sign('arrow', 4.4, 11.5);
  c.arc(4, 2.8).gap(2.8).deck(10, 7, { rails: 1 }).bits(3, -2, 2, 2, 8);
  c.gap(2.6).mover(7, 6, 'x', 2.6, 6).bits(2).gap(2.6);
  c.deck(9, 7, { rails: 2 }).bits(3);
  c.deck(11, 2, { k: 'beam' }).bits(5);
  c.corner(10, 90, { rails: 1 | 8 }).cp(5);
  c.gap(2.8, 0.4)
    .deck(8, 6)
    .bits(2)
    .gap(2.8, 0.4)
    .side(2.4)
    .deck(8, 6)
    .bits(2)
    .gap(2.8, -0.4)
    .side(-2.4)
    .deck(8, 7)
    .bits(2);
  c.gap(2.4).deck(8, 8, { rails: 3 }).cp(2.4).bits(3, 0, 4, 0, 7);
  c.gap(2.2, 0.2).ramp(15, 7.6, 3.2, { rails: 3 }).oranges(2, 5.6).bits(4, -2.2, 2, 2.2, 13);
  c.deck(8, 8).bits(2);
  c.boost(0, 6.2).arc(6, 7, -1.2).gap(7.4, -1.8).deck(12, 9, { rails: 3 }).bits(3).cp(6);
  c.corner(10, 45, { round: 1 });
  c.gap(2.6).mover(6.6, 6, 'y', 1.1, 5).bits(1).gap(2.6).deck(9, 7).bits(3);
  c.gap(2.8).finish();
});

level('crab-walk', 'Crab Walk', 'sea', 'Crabs pinch sideways. Snip, snip!', 34, (c) => {
  c.start(13, 10).bits(3, 0, 7, 0, 11);
  c.sign('crab', 4, 11);
  c.gap(2.6).deck(14, 7).paw(5, 1, 3.4).paw(10, -1, 3.4, 0.5).bits(5);
  c.gap(2.8).deck(7, 6).bits(2);
  c.gap(2.4).corner(10, -60, { round: 1 }).cp(5);
  c.deck(10, 2, { k: 'beam' }).bits(4).deck(7, 7, { rails: 3 }).bits(2);
  c.gap(2.6)
    .deck(17, 6)
    .paw(3.5, -1, 3, 0)
    .paw(8.5, -1, 3, 0.33)
    .paw(13.5, -1, 3, 0.66)
    .bits(6, -1.2, 2, -1.2, 15);
  c.gap(2.6, 0.3).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
  c.deck(6, 6).sponge(0, 4.4).gap(3.4, 2.8).deck(8, 7).bits(2).gap(3.2, -1.6).deck(8, 7).bits(2);
  c.corner(10, -60, { round: 1 }).cp(5);
  c.gap(2.4).mover(6.4, 6, 'x', 3.2, 5.2).gap(2.4).deck(12, 6.6).paw(4, 1, 2.9).paw(9, -1, 2.9, 0.4).bits(4);
  c.gap(1.3).crackers(4, 2).gap(1.3);
  c.deck(8, 8, { rails: 3 }).cp(2.4).trap(0, 5.4).bits(2, -2.2, 4, -2.2, 7);
  c.gap(2.8).deck(12, 6.4).paw(3.4, 1, 2.7).paw(3.4, -1, 2.7, 0.5).paw(8.6, 1, 2.7, 0.25).bits(4);
  c.gap(2.8).finish();
});

level('anchors-away', 'Anchors Away', 'sea', 'Anchors swing over the rafts. Time both at once.', 36, (c) => {
  c.start(13, 10).bits(3, 0, 7, 0, 11);
  c.gap(2.6).deck(14, 7, { rails: 3 }).mallet(5, 3.2).mallet(10, 3.2, 0.5).bits(4);
  c.gap(2.4).mover(7, 6.4, 'x', 3.2, 5.4).bits(2).gap(2.4).mover(7, 6.4, 'x', 3.2, 5.4, 0.5).bits(2).gap(2.4);
  c.corner(10, 90, { rails: 1 | 8 }).cp(5);
  c.deck(16, 6).mallet(4, 2.8).mallet(8, 2.8, 0.33).mallet(12, 2.8, 0.66).bits(5);
  c.gap(4.6).mover(6, 6, 'z', 2.5, 5).gap(4.6);
  c.deck(8, 7, { rails: 3 }).cp(2.4).bits(2);
  c.gap(2.6).deck(12, 8.6).pin(6, 3.8, 3.6, 1).bits(3, 2.8, 2, 2.8, 10);
  c.corner(10, -90, { rails: 2 | 8 }).cp(5);
  c.gap(2.4, 0.2).mover(6, 6, 'y', 1.2, 4.6).gap(2.4).deck(10, 1.9, { k: 'beam' }).bits(4);
  c.deck(7, 7).gap(2.6).deck(11, 6.4).mallet(5.5, 2.7).bits(3);
  c.gap(2.6).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
  c.corner(10, 45, { round: 1 });
  c.gap(2.4)
    .mover(5.6, 5.4, 'x', 3, 4.8)
    .gap(2.2)
    .mover(5.6, 5.4, 'x', 3, 4.8, 0.33)
    .gap(2.2)
    .deck(12, 7)
    .mallet(4, 2.8)
    .mallet(8, 2.8, 0.5)
    .bits(3);
  c.gap(2.8).finish();
});

level('spout-bay', 'Spout Bay', 'sunset', 'It bubbles, then it blows. Go round, or wait.', 35, (c) => {
  c.start(13, 10).bits(3, 0, 7, 0, 11);
  c.sign('jet', 4, 11);
  c.gap(2.6).deck(13, 8).jet(-1.6, 4.5).jet(1.6, 9, 3.4, 0.5).bits(4, 0, 2, 0, 11);
  c.gap(2.8).deck(8, 7, { rails: 3 }).bits(2);
  c.gap(2.6).deck(14, 5.4).jet(0, 4, 3.2).jet(0, 10, 3.2, 0.4).bits(4, 1.6, 2, -1.6, 12);
  c.corner(10, 60, { round: 1 }).cp(5);
  c.deck(6, 6).sponge(0, 4.4).gap(3.4, 2.8).deck(9, 8).jet(0, 5.5, 3).bits(2, 2.4, 3, 2.4, 7.5);
  c.gap(3.2, -1.5).deck(7, 6).bits(2).gap(3.2, -1.5).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
  c.gap(2.4).mover(7, 6.4, 'x', 3, 5.4).bits(1).gap(2.4);
  c.deck(16, 7)
    .jet(-2, 3.5, 3)
    .jet(0, 6.5, 3, 0.33)
    .jet(2, 9.5, 3, 0.66)
    .jet(0, 12.8, 3, 0)
    .bits(5, 2.2, 2, -2.2, 14);
  c.corner(10, 60, { round: 1 }).cp(5);
  c.gap(2.6).deck(10, 2, { k: 'beam' }).bits(4).deck(7, 7);
  c.gap(2.8).deck(13, 6.6).paw(4, 1, 3).jet(-1.2, 9, 3, 0.5).bits(3);
  c.gap(2.8).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
  c.boost(0, 6.4).arc(6, 7).gap(7.4, -0.6).deck(12, 9).jet(0, 8.4, 3.2).bits(2, -2.6, 6, -2.6, 10);
  c.gap(2.8).finish();
});

level(
  'sunset-regatta',
  'Sunset Regatta',
  'sunset',
  'Wind in the sails: everything the bay has, in one race.',
  42,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.6).deck(13, 7.4).gust(6.5, 8, 1, 5).bits(4);
    c.gap(2.4).mover(7, 6.4, 'x', 3.2, 5.2).gap(2.4).deck(13, 6.8).paw(4, 1, 3).mallet(9, 2.9).bits(4);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.gap(2.6).deck(13, 7).jet(-1.4, 4, 3.1).jet(1.4, 8.6, 3.1, 0.5).bits(4, 0, 2, 0, 11);
    c.gap(2.2, 0.2).ramp(16, 7.4, 3.6).oranges(2, 5).bits(4, 2, 2, -2, 14);
    c.deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.boost(0, 6.4).arc(6, 7, -1).gap(7.4, -1.6).deck(12, 9).pin(7, 3.8, 3.4, -1).bits(3, 3, 2, 3, 10);
    c.corner(10, -90, { rails: 2 | 8 }).cp(5);
    c.gap(4.7).mover(6.4, 6, 'z', 2.5, 5).gap(4.7).deck(8, 7).bits(2);
    c.deck(10, 2.2, { k: 'beam' }).gust(5, 5, -1, 5, 0, 12).bits(4).deck(7, 7, { rails: 3 }).cp(2.4);
    c.gap(1.3).crackers(5, 2).gap(1.3);
    c.corner(10, 60, { round: 1 });
    c.gap(2.6)
      .deck(17, 6.4)
      .paw(3.6, -1, 2.9)
      .jet(0, 8, 3, 0.2)
      .paw(12.6, 1, 2.9, 0.5)
      .bits(5, 1.6, 2, -1.6, 15);
    c.deck(6, 6).cp(1.6).sponge(0, 4.4).gap(3.4, 3).deck(9, 8).bits(2);
    c.gap(2.6).deck(14, 6.6).mallet(4, 2.7).mallet(9, 2.7, 0.5).bits(4);
    c.gap(2.8).finish(18, 12);
  },
);

// ================================================================ the Red Canyon: sand, boulders, storms
level(
  'canyon-trail',
  'Canyon Trail',
  'desert',
  'Deep sand slows you down. Take a run-up before a jump.',
  34,
  (c) => {
    c.start(14, 11).bits(3, 0, 7, 0, 12);
    c.gap(2.6).sand(9, 8, { rails: 3 }).bits(3).deck(6, 7).bits(1);
    c.gap(2.8, 0.4).deck(9, 7).bits(3, -2, 2, 2, 7);
    c.gap(2.6).deck(10, 1.8, { k: 'beam' }).bits(4).deck(7, 8);
    c.corner(10, -90, { rails: 2 | 8 }).cp(5);
    c.gap(2.4, 0.5)
      .deck(6, 6)
      .bits(1)
      .gap(2.4, 0.5)
      .side(2.2)
      .deck(6, 6)
      .bits(1)
      .gap(2.4, 0.5)
      .side(-2.2)
      .deck(8, 7)
      .bits(2);
    c.sand(10, 7.4).mallet(5, 3.4).bits(4).deck(7, 7, { rails: 3 }).cp(2.4);
    c.gap(1.3).crackers(4, 3).gap(1.3);
    c.corner(11, 60, { round: 1 });
    c.gap(2.2, 0.2).ramp(15, 7.6, 3.4, { rails: 3 }).oranges(2, 5.6).bits(4, 2.2, 2, -2.2, 13);
    c.deck(8, 8).cp(2.6).bits(2);
    c.boost(0, 6.4).arc(6, 7, -0.8).gap(7.4, -1.4).sand(8, 9).bits(2).deck(6, 7);
    c.gap(2.8).finish();
  },
);

level(
  'boulder-run',
  'Boulder Run',
  'desert',
  'Boulders come down in a rhythm. Find the free lane.',
  37,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.2, 0.2).ramp(20, 8, 4.8).oranges(3, 5.6, [-2.2, 2.2, 0]).bits(5, 2.4, 2, -2.4, 17);
    c.deck(8, 8, { rails: 3 }).cp(2.6).bits(2);
    c.gap(2.6).deck(14, 6.8).mallet(4.5, 3).mallet(9.5, 3, 0.5).bits(4);
    c.corner(11, 90, { rails: 1 | 8 }).cp(5.5);
    c.gap(3, -1.6).deck(6, 6).bits(2).gap(3.2, -1.6).deck(6, 6).bits(2).gap(3, -1.2).deck(8, 7).bits(2);
    c.gap(2, 0.2).ramp(18, 7, 4.6).oranges(3, 5, [1.8, -1.8, 0]).bits(5, -2, 2, 2, 15);
    c.deck(7, 8, { rails: 3 }).cp(2.4);
    c.gap(2.6).sand(9, 7).bits(2).deck(5, 6);
    c.corner(10, -90, { rails: 2 | 8 });
    c.gap(2.6).deck(12, 8.6).cp(1.4).pin(6.6, 3.8, 3.4, 1).bits(3, -2.8, 2, -2.8, 10);
    c.gap(2, 0.2)
      .ramp(18, 6.6, 4.4)
      .oranges(4, 6.4, [-1.7, 1.7, 0, 1.2])
      .bits(4)
      .deck(7, 8, { rails: 3 })
      .cp(2.4);
    c.boost(0, 5.4).arc(6, 7, -1).gap(7.4, -1.6).deck(12, 9).bits(3);
    c.gap(2.8).finish();
  },
);

level(
  'dust-storm',
  'Dust Storm',
  'desert',
  'The storm shoves you on the narrow walls. Wait it out.',
  37,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.sign('wind', 4, 11);
    c.gap(2.6).deck(13, 7).gust(6.5, 8, -1, 5).bits(4);
    c.deck(10, 2.2, { k: 'beam' }).gust(5, 5, 1, 5.4, 0.4, 12).bits(4).deck(7, 7, { rails: 3 }).bits(1);
    c.corner(10, 60, { round: 1 }).cp(5);
    c.gap(2.6).sand(12, 7.4).gust(6, 8, 1, 4.8, 0.2).bits(4, 1.6, 2, 1.6, 10).deck(5, 6);
    c.gap(2.8, 0.4)
      .deck(7, 6)
      .bits(2)
      .gap(2.8, 0.4)
      .deck(13, 6.6)
      .mallet(6.5, 3)
      .gust(9, 5, -1, 5, 0.6)
      .bits(3);
    c.gap(2.6).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.corner(10, 60, { round: 1 });
    c.gap(1.3).crackers(6, 2).gap(1.3);
    c.deck(6, 6).gap(2.4).mover(6.4, 6, 'x', 3, 5.2).gap(2.4).deck(9, 7).bits(2).cp(2);
    c.corner(10, -90, { rails: 2 | 8 });
    c.gap(2.6).deck(11, 2.2, { k: 'beam' }).gust(5.5, 6, -1, 5.4, 0, 12).bits(4).deck(6, 6).bits(1);
    c.gap(2.8, 0.4)
      .deck(18, 6.4)
      .gust(4.5, 6, 1, 4.6)
      .trap(0, 9)
      .gust(13.5, 6, -1, 4.6, 0.5)
      .bits(5, 1.8, 2, -1.8, 16);
    c.gap(2.8).finish();
  },
);

level(
  'drum-ruins',
  'Drum Ruins',
  'evening',
  'From drum to drum: each one throws you a floor higher.',
  36,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.6)
      .deck(6, 6)
      .sponge(0, 4.4)
      .gap(3.5, 3)
      .deck(6, 6)
      .sponge(0, 4.4)
      .gap(3.5, 3)
      .deck(9, 8, { rails: 3 })
      .bits(3);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.gap(3.2, -1.6).crackers(2, 3).gap(3, -1.2).crackers(2, 3).gap(2.6, -0.6).deck(8, 7).bits(2);
    c.gap(2.6).deck(16, 6.6).paw(4, 1, 3).mallet(8.6, 3, 0.3).paw(13, -1, 3, 0.5).bits(5);
    c.gap(2.6).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
    c.corner(11, -60, { round: 1 });
    c.last.spin = 0.5;
    c.gap(2.6).deck(5.6, 6).sponge(0, 4).gap(3.4, 2.8).sand(8, 8).bits(2).deck(5, 6);
    c.gap(2.6).deck(12, 8.6).pin(6, 3.7, 3.4, -1).bits(3, 2.8, 2, 2.8, 10);
    c.corner(10, -60, { round: 1 }).cp(5);
    c.gap(1.3).crackers(3, 2).gap(1.3).deck(5, 5).gap(1.3).crackers(3, 2).gap(1.3);
    c.deck(8, 8, { rails: 3 }).cp(2.4).trap(-1.7, 5.4).trap(1.7, 5.4).bits(2, 0, 4, 0, 7);
    c.gap(2.4)
      .mover(6.4, 6, 'y', 1.5, 5)
      .gap(2.4, 0.7)
      .deck(6, 6)
      .sponge(0, 4.4)
      .gap(3.4, 3)
      .deck(9, 8)
      .bits(2);
    c.gap(2.8).finish();
  },
);

level('high-noon', 'High Noon', 'evening', 'The whole canyon, no shade.', 44, (c) => {
  c.start(13, 10).bits(3, 0, 7, 0, 11);
  c.gap(2.6).sand(10, 7).mallet(5, 3.2).bits(3).deck(5, 6);
  c.gap(2.8, 0.4).deck(13, 6.8).paw(4, 1, 3).paw(9, -1, 3, 0.4).bits(4);
  c.corner(10, 60, { round: 1 }).cp(5);
  c.gap(2.2, 0.2).ramp(18, 7.4, 4.4).oranges(3, 5.2, [-2, 2, 0]).bits(5, 2.2, 2, -2.2, 15);
  c.deck(8, 8, { rails: 3 }).cp(2.4).bits(1);
  c.deck(10, 2.2, { k: 'beam' }).gust(5, 5, 1, 5.2, 0, 12).bits(4).deck(6, 7);
  c.boost(0, 4.6).arc(6, 7, -1).gap(7.4, -1.6).deck(12, 9).pin(7.4, 3.7, 3.2, 1).bits(3, -3, 2, -3, 10);
  c.corner(10, -60, { round: 1 }).cp(5);
  c.gap(1.3).crackers(2, 2).gap(2.7, 0.4).crackers(2, 2).gap(2.7, 0.4).crackers(2, 2).gap(1.4);
  c.deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
  c.gap(2.6)
    .deck(16, 6.6)
    .gust(4.5, 6, -1, 4.8)
    .mallet(9.4, 2.8)
    .trap(1.4, 12.6)
    .trap(-1.4, 12.6)
    .bits(4, 0, 2, 0, 14);
  c.corner(10, -60, { round: 1 }).cp(5);
  c.gap(2.4)
    .mover(6.2, 6, 'x', 3.2, 5)
    .gap(2.4)
    .mover(6.2, 6, 'x', 3.2, 5, 0.5)
    .gap(2.4)
    .deck(6, 6)
    .sponge(0, 4.4)
    .gap(3.4, 3)
    .deck(8, 8, { rails: 3 })
    .cp(2.4);
  c.gap(2, 0.2).ramp(18, 7, 4.6, { rails: 3 }).oranges(3, 5, [1.8, -1.8, 0]).bits(4).deck(6, 7);
  c.gap(2.8, 0.3).finish(20, 13);
});

// ================================================================ the Fire Mountain
level('hot-rocks', 'Hot Rocks', 'lava', 'The crust breaks and the lava waits. Keep moving.', 33, (c) => {
  c.start(14, 11).bits(3, 0, 7, 0, 12);
  c.gap(1.4).crackers(3, 3).gap(1.4);
  c.deck(9, 8, { rails: 3 }).bits(3);
  c.gap(2.8, 0.4).deck(8, 6).bits(2).gap(2.8, 0.4).deck(12, 7).mallet(6, 3.2).bits(3);
  c.corner(10, 60, { round: 1 }).cp(5);
  c.gap(1.3).crackers(6, 2).gap(1.3);
  c.deck(7, 7).bits(2).gap(2.6).deck(10, 1.9, { k: 'beam' }).bits(4);
  c.deck(8, 8, { rails: 3 }).cp(2.4).bits(1);
  c.gap(1.4).crackers(2, 3).gap(2.6, 0.5).crackers(2, 3).gap(2.6, 0.5).crackers(2, 3).gap(1.4);
  c.corner(10, -60, { round: 1 }).cp(5);
  c.gap(2.6).deck(13, 7).jet(0, 5, 3.4).jet(0, 10, 3.4, 0.5).bits(4, 2.2, 2, 2.2, 11);
  c.boost(0, 11.6).arc(6, 7, -0.6).gap(7.2, -1).deck(12, 9).bits(3).cp(6);
  c.gap(1.3).crackers(5, 2).gap(1.3);
  c.finish();
});

level('fire-fountain', 'Fire Fountain', 'lava', 'A flicker, then a wall of fire. Count with it.', 35, (c) => {
  c.start(13, 10).bits(3, 0, 7, 0, 11);
  c.sign('jet', 4, 11);
  c.gap(2.6)
    .deck(15, 7.6)
    .jet(-1.8, 4, 3.2)
    .jet(1.8, 4, 3.2, 0.5)
    .jet(0, 9.5, 3.2, 0.25)
    .bits(4, 0, 2, 0, 13);
  c.gap(2.8).deck(8, 7, { rails: 3 }).bits(2);
  c.corner(10, -90, { rails: 2 | 8 }).cp(5);
  c.deck(16, 5).jet(0, 3.5, 3).jet(0, 8, 3, 0.35).jet(0, 12.5, 3, 0.7).bits(4, 1.5, 2, -1.5, 14);
  c.gap(2.8, 0.4).deck(7, 6).bits(2).gap(2.8, 0.4).deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
  c.gap(2.4).mover(6.6, 6.4, 'x', 3.2, 5.2).gap(2.4).mover(6.6, 6.4, 'x', 3.2, 5.2, 0.5).gap(2.4);
  c.corner(11, 90, { rails: 1 | 8 }).cp(5.5);
  c.gap(2.6).deck(13, 8.6).pin(6.5, 3.6, 3.6, 1).jet(-2.8, 11, 3).bits(3, 2.8, 2, 2.8, 11);
  c.gap(1.3).crackers(4, 2).gap(1.3);
  c.deck(8, 8, { rails: 3 }).cp(2.4).bits(1);
  c.deck(6, 6)
    .sponge(0, 4.4)
    .gap(3.4, 3)
    .deck(17, 7)
    .jet(-1.8, 5.5, 2.9)
    .jet(1.8, 5.5, 2.9, 0.5)
    .jet(-1.8, 11, 2.9, 0.5)
    .jet(1.8, 11, 2.9)
    .bits(4, 0, 3, 0, 15);
  c.gap(2.8).finish();
});

level('the-forge', 'The Forge', 'lava', 'Iron everywhere, and all of it moves.', 38, (c) => {
  c.start(13, 10).bits(3, 0, 7, 0, 11);
  c.gap(2.6).deck(16, 7).mallet(4, 3).mallet(8, 3, 0.33).mallet(12, 3, 0.66).bits(5);
  c.gap(2.8).deck(12, 8.8).pin(6, 3.8, 3.3, 1).bits(3, -2.9, 2, -2.9, 10);
  c.corner(10, 60, { round: 1 }).cp(5);
  c.gap(2.4).mover(6.4, 6, 'y', 1.5, 4.8).gap(2.4, 0.5).mover(6.4, 6, 'y', 1.5, 4.8, 0.5).gap(2.4, 0.5);
  c.deck(8, 8, { rails: 3 }).cp(2.4).bits(2);
  c.gap(2.6)
    .deck(19, 7.6)
    .pin(5, 3.2, 3.1, 1, { r: 1.2 })
    .pin(13, 3.2, 3.1, -1, { r: -1.2 })
    .bits(5, -2.2, 2, 2.2, 17);
  c.corner(11, 60, { round: 1 });
  c.last.spin = -0.6;
  c.gap(2.6).deck(8, 8, { rails: 3 }).cp(2.4).bits(1);
  c.deck(15, 5.6).mallet(4, 2.5).mallet(7.6, 2.5, 0.5).mallet(11.2, 2.5).bits(5);
  c.gap(1.3).crackers(3, 2).gap(1.3);
  c.corner(10, -90, { rails: 2 | 8 }).cp(5);
  c.gap(2.6).deck(14, 7.4).jet(0, 3.6, 3).pin(9, 3.3, 3.2, -1).bits(3, 2.6, 5, 2.6, 12);
  c.gap(2.6).deck(12, 6.4).mallet(4, 2.6).mallet(8, 2.6, 0.5).bits(3);
  c.gap(2.8, 0.3).finish();
});

level(
  'magma-rush',
  'Magma Rush',
  'embers',
  'Glowing rocks roll down. Fast pads carry you over the lake.',
  38,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.2, 0.2).ramp(18, 8, 4.4, { rails: 3 }).oranges(3, 5.6, [-2.2, 2.2, 0]).bits(5, 2.4, 2, -2.4, 15);
    c.deck(8, 9, { rails: 3 }).cp(2.6).bits(1);
    c.boost(0, 6.4)
      .arc(6, 7, -0.8)
      .gap(7.4, -1.4)
      .deck(11, 9)
      .bits(2)
      .boost(0, 9.6)
      .arc(6, 7, -0.8)
      .gap(7.2, -1.4)
      .deck(12, 9)
      .bits(2);
    c.corner(11, -90, { rails: 2 | 8 }).cp(5.5);
    c.gap(1.3).crackers(5, 2).gap(1.3).deck(8, 7).jet(0, 4.6, 3.1).bits(2, 2.2, 2, 2.2, 7);
    c.gap(2, 0.2).ramp(20, 7.4, 5).oranges(3, 5.2, [-2, 2, 0]).bits(5, -2.2, 2, 2.2, 17);
    c.deck(7, 8, { rails: 3 }).cp(2.4);
    c.gap(2.6).mover(6.6, 6, 'x', 3.2, 5).gap(2.4).deck(10, 1.9, { k: 'beam' }).bits(4).deck(7, 7);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.deck(6, 7).boost(0, 4.4).arc(6, 7, -0.6).gap(7.4, -1).deck(13, 9).mallet(8, 3).bits(3);
    c.gap(2, 0.2).ramp(16, 7, 3.8).oranges(2, 4.5, [-1.7, 1.7]).bits(4).deck(6, 7).cp(1.6);
    c.gap(2.8).finish();
  },
);

level(
  'dragons-breath',
  'Dragon’s Breath',
  'embers',
  'The last one. Fire, iron, claws, and a long way down.',
  52,
  (c) => {
    c.start(13, 10).bits(3, 0, 7, 0, 11);
    c.gap(2.6).deck(15, 7).jet(-1.6, 4, 3).paw(8.5, 1, 3).jet(1.6, 12.4, 3, 0.5).bits(4, 0, 2, 0, 13);
    c.gap(1.3).crackers(6, 2).gap(1.3);
    c.corner(10, 90, { rails: 1 | 8 }).cp(5);
    c.gap(2.4)
      .mover(6.2, 6, 'x', 3.2, 5)
      .gap(2.4, 0.3)
      .deck(14, 6.6)
      .mallet(4, 2.7)
      .jet(0, 7.4, 3, 0.3)
      .mallet(10.6, 2.7, 0.5)
      .bits(4);
    c.gap(2, 0.2).ramp(18, 7.2, 4.6, { rails: 3 }).oranges(3, 5.1, [-2, 2, 0]).bits(4);
    c.deck(8, 8, { rails: 3 }).cp(2.4).bits(1);
    c.corner(10, -90, { rails: 2 | 8 });
    c.deck(10, 2.1, { k: 'beam' })
      .gust(5, 5, 1, 5.2, 0, 12)
      .bits(4)
      .deck(6, 6)
      .sponge(0, 4.4)
      .gap(3.4, 3)
      .deck(8, 8, { rails: 3 })
      .cp(2.4);
    c.gap(2.6)
      .deck(20, 7.4)
      .pin(5, 3.2, 3.1, 1, { r: 1.1 })
      .jet(1.9, 10, 3)
      .jet(-1.9, 10, 3, 0.5)
      .pin(15, 3.2, 3.1, -1, { r: -1.1 })
      .bits(5, -2.2, 2, 2.2, 18);
    c.corner(11, -60, { round: 1 }).cp(5.5);
    c.boost(0, 7.6)
      .arc(6, 7, -1)
      .gap(7.4, -1.4)
      .deck(12, 9)
      .bits(2)
      .gap(1.3)
      .crackers(2, 2)
      .gap(2.6, 0.4)
      .crackers(2, 2)
      .gap(2.6, 0.4)
      .crackers(2, 2)
      .gap(1.3);
    c.deck(8, 8, { rails: 3 }).cp(2.4).bits(1);
    c.gap(2.6)
      .deck(18, 6.4)
      .paw(3.6, 1, 2.8)
      .paw(3.6, -1, 2.8, 0.5)
      .mallet(8.6, 2.6)
      .paw(13.4, 1, 2.8, 0.25)
      .bits(5);
    c.corner(10, 60, { round: 1 }).cp(5);
    c.gap(2.4)
      .mover(6, 6, 'y', 1.5, 4.6)
      .gap(2.4, 0.6)
      .mover(6, 6, 'x', 3, 4.8)
      .gap(2.4)
      .deck(8, 8, { rails: 3 })
      .cp(2.4);
    c.gap(2, 0.2).ramp(20, 7.4, 5.2, { rails: 3 }).oranges(3, 5.2, [2, -2, 0]).bits(5, 2.4, 2, -2.4, 17);
    c.deck(7, 7).jet(0, 4, 3.2).gap(3, 0.4).finish(20, 13);
  },
);

export const LEVELS = L;

export function buildLevel(i) {
  const l = L[i];
  const c = new Course({ id: l.id, name: l.name, sky: l.sky });
  l.build(c);
  return c;
}

/** Endless Roll: a world and pieces drawn from a seed, slowly getting meaner. Nobody is meant to reach the end. */
export function buildEndless(seed, chunks = 64) {
  const r = rngFrom(seed);
  const world = WORLDS[seed % WORLDS.length];
  const c = new Course({
    id: 'endless',
    name: 'Endless Roll',
    sky: world.skies[Math.floor(seed / WORLDS.length) % world.skies.length],
    seed,
  });
  const rr = (a, b) => a + (b - a) * r();
  const flip = () => (r() < 0.5 ? 1 : -1);
  c.start(13, 10).bits(3, 0, 7, 0, 11);
  let bend = 0, // stay within a quarter turn of straight on, so the course never crosses itself
    last = -1;
  const turn = (d) => {
    if (Math.abs(bend + d) > 60) d = -d;
    bend += d;
    return d;
  };
  const kinds = [
    // [from chunk, build(hard 0..1)]
    [
      0,
      (h) =>
        c
          .gap(rr(2.2, 3 + h * 0.8), rr(-0.4, 0.7))
          .deck(rr(6, 10), 8.5 - h * 3)
          .bits(3, flip() * 1.5, 1.5, 0, 5),
    ],
    [
      0,
      (h) =>
        c
          .gap(2.4)
          .corner(9, turn(flip() * 30), { round: 1 })
          .deck(6, 7 - h * 2)
          .bits(2),
    ],
    [
      0,
      (h) =>
        c
          .gap(2.2, 0.8)
          .deck(4.6, 7 - h * 2)
          .gap(2.2, 0.8)
          .deck(4.6, 7 - h * 2)
          .bits(2, 0, 1, 0, 3.6),
    ],
    [
      2,
      (h) =>
        c
          .gap(2.6)
          .deck(5, 7)
          .deck(rr(6, 10), 1.9 - h * 0.4, { k: 'beam' })
          .bits(4)
          .deck(5, 7),
    ],
    [
      3,
      (h) =>
        c
          .gap(1.2)
          .crackers(3 + Math.round(h * 4), h > 0.5 ? 2 : 3)
          .gap(1.2)
          .deck(6, 7),
    ],
    [
      4,
      (h) =>
        c
          .gap(2.6)
          .deck(13, 7)
          .mallet(4, 3.2 - h * 0.7, r())
          .mallet(9, 3.2 - h * 0.7, r())
          .bits(4),
    ],
    [
      5,
      (h) =>
        c
          .gap(2.2)
          .mover(6.5, 6, 'x', 2 + h * 1.6, 5.4 - h, r())
          .gap(2.2)
          .deck(6, 7)
          .bits(2),
    ],
    [
      6,
      (h) =>
        c
          .gap(2.6)
          .deck(11, 8.4)
          .pin(5.5, 3.5, 3.8 - h, flip())
          .bits(3, flip() * 2.6, 2, 0, 9),
    ],
    [
      7,
      (h) =>
        c
          .gap(2.6)
          .deck(14, 6.6)
          .paw(4, flip(), 3.4 - h * 0.6, r())
          .paw(10, flip(), 3.4 - h * 0.6, r())
          .bits(4),
    ],
    [8, () => c.gap(2, 0.2).ramp(15, 7.4, 3.4, { rails: 3 }).oranges(2, 5.2).bits(4).deck(6, 8)],
    [8, () => c.gap(2.4).deck(8, 7).boost(0, 5.6).arc(5, 7).gap(7.4, -1).deck(10, 9)],
    [9, (h) => c.gap(2.6).deck(9, 6.4).trap(rr(-2, 2), 3).trap(rr(-2, 2), 6.4).bits(2, 0, 1, 0, 8)],
    [10, () => c.gap(2.4).deck(6, 6).sponge(0, 4.4).gap(3.4, 3).deck(9, 8).bits(2)],
  ];
  // and what only this world has
  const ice = (h) =>
    c
      .gap(2.4)
      .ice(rr(9, 14), 7.6 - h * 1.8)
      .bits(4, flip() * 1.4, 2, 0, 8);
  const sand = (h) =>
    c
      .gap(2.4)
      .sand(rr(7, 10), 7.6 - h * 1.6)
      .bits(3)
      .deck(5, 7);
  const jets = (h) =>
    c
      .gap(2.6)
      .deck(13, 7.4 - h)
      .jet(flip() * 1.6, 4, 3.5 - h * 0.5, r())
      .jet(flip() * 1.6, 9, 3.5 - h * 0.5, r())
      .bits(3, 0, 2, 0, 11);
  const wind = (h) =>
    c
      .gap(2.6)
      .deck(13, 7.4 - h * 1.2)
      .gust(6.5, 8, flip(), 5.2 - h * 0.6, r())
      .bits(4);
  const own = {
    jungle: [
      [1, kinds[12][1]],
      [4, kinds[8][1]],
    ],
    snow: [
      [1, ice],
      [3, ice],
      [4, wind],
    ],
    sea: [
      [1, kinds[6][1]],
      [3, jets],
      [6, kinds[8][1]],
    ],
    desert: [
      [1, sand],
      [3, wind],
      [5, kinds[9][1]],
    ],
    lava: [
      [1, jets],
      [2, kinds[4][1]],
      [5, jets],
    ],
  }[world.id];
  if (own) kinds.push(...own);
  for (let i = 0; i < chunks; i++) {
    const hard = Math.min(1, i / 34);
    const open = kinds.map((k, n) => n).filter((n) => kinds[n][0] <= i && n !== last);
    last = open[Math.floor(r() * open.length)];
    kinds[last][1](hard);
    if (i % 5 === 4) c.gap(2.4).deck(7, 8, { rails: 3 }).cp(3).bits(2, 0, 4.5, 0, 6);
  }
  c.gap(2.6);
  return c.finish();
}

/** Cracker Drop: four round boards of crackers, one below the other. The last rat up wins. */
export function buildDrop(sky = 'gold') {
  const c = new Course({ id: 'drop', name: 'Cracker Drop', sky, mode: 'drop' });
  const S = 2.4,
    N = 8;
  for (let layer = 0; layer < 4; layer++) {
    const y = -layer * 6;
    for (let i = -N; i <= N; i++)
      for (let j = -N; j <= N; j++) {
        if (i * i + j * j > (N + 0.4 - layer) * (N + 0.4 - layer)) continue;
        // the lower boards have a few holes already
        if (layer && (i * 7 + j * 13 + layer * 5) % 11 === 0 && i * i + j * j > 1) continue;
        c.x = i * S;
        c.z = j * S;
        c.y = y;
        c.piece({ k: 'cracker', hw: S / 2 - 0.05, hd: S / 2 - 0.05, th: 0.16, layer });
      }
  }
  c.x = c.y = 0;
  c.z = -N * S;
  c.mark();
  c.z = N * S;
  c.mark();
  c.end = { x: 0, y: -1e9, z: 0, yaw: 0 };
  const sp = 6;
  c.grid = (n) => {
    const a = (n / 8) * Math.PI * 2;
    // the middle of a cracker, on a ring, facing in
    const x = Math.round((Math.sin(a) * sp * 2) / S) * S,
      z = Math.round((Math.cos(a) * sp * 2) / S) * S;
    return { x, y: 0, z, yaw: Math.atan2(-x, -z) };
  };
  c.cps.push({ x: 0, y: 0, z: 0, yaw: 0, i: 0 });
  c.done();
  c.end.s = 1e9;
  c.low = -18;
  return c;
}
