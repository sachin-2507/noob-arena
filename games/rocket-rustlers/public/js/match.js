// The rules of a match, kept in one place: who has how much health, who took whom down, what lies where, who wins.
// Offline it runs on your device, online in the room's server; both are this same file, so they can never disagree.
import { GUNS, GUN, HP, VEST, TNT, MODES, CANTEEN, TINVEST, BUNDLE, TANK, RESPAWN_MS, ITEM_MS, SAFE_MS, lootAt } from './rules.js'; // prettier-ignore
import { mapAt } from './maps.js';

const { min, max, hypot, round } = Math;
export const WAVE_SEATS = 7; // how many bandits are about at once in Holdout
const ok = (v) => typeof v === 'number' && Number.isFinite(v);

export class Match {
  /**
   * o: { mode, map, seats: [{ seat, name, who, bot, team }] }, say(message) is told everything that happens.
   * Time is in milliseconds since the match began: tick(now) must be called often enough (10 times a second is plenty).
   */
  constructor(o, say, random = Math.random) {
    this.mode = MODES.find((m) => m.id === o.mode) || MODES[0];
    this.map = o.map | 0;
    this.M = mapAt(this.map);
    this.say = say;
    this.random = random;
    this.now = 0;
    this.over = false;
    this.left = this.mode.secs * 1000;
    this.wave = 0;
    this.waveAt = 0;
    this.toCome = 0;
    this.downed = 0;
    this.lives = 3; // Holdout: how often the posse can still come back, shared by all of it
    this.points = [0, 0];
    this.S = o.seats.map((s) => ({
      ...s, hp: HP, vest: 0, dead: true, back: 0, safe: 0, x: 0, y: 0, kills: 0, deaths: 0, pts: 0, streak: 0, best: 0, hurtBy: null, hurtAt: 0, healAt: 0, top: HP, banks: 0,
    })); // prettier-ignore
    this.items = this.M.items.map((p, i) => ({ i, what: p.gun ? this.loot() : p.what, at: 0 }));
    this.gold = this.mode.id === 'gold' ? { x: this.M.gold.x, y: this.M.gold.y, by: -1, home: true, lostAt: 0 } : null; // prettier-ignore
    if (this.mode.id === 'holdout') for (const s of this.S) s.out = s.team === 1;
  }
  loot() {
    return lootAt(this.random());
  }
  seat(i) {
    return Number.isInteger(i) ? this.S[i] : undefined;
  }
  friends(a, b) {
    return this.mode.teams && this.S[a] && this.S[b] && this.S[a].team === this.S[b].team;
  }
  /** The whole state, for someone who has just come in. */
  sofar() {
    return {
      now: this.now, left: this.left, points: this.points, wave: this.wave, lives: this.lives, waveAt: this.waveAt, gold: this.gold,
      items: this.items.map((p) => p.what),
      seats: this.S.map((s) => [s.hp, s.vest, s.dead ? 1 : 0, round(s.x * 100) / 100, round(s.y * 100) / 100, s.kills, s.deaths, s.pts, s.out ? 1 : 0]),
    }; // prettier-ignore
  }
  start() {
    for (const s of this.S) if (!s.out) this.spawn(s);
    if (this.mode.id === 'holdout') this.waveAt = 3500;
  }

  /** The best place to come back: far from everyone who would shoot at you. */
  place(s) {
    const team = this.mode.teams;
    let best = null;
    let bs = -1e9;
    for (const p of this.M.spawn) {
      if (this.mode.id === 'gold' || this.mode.id === 'posse')
        if (p.team !== 2 && p.team !== s.team) continue;
      let near = 60;
      let crowd = 0;
      for (const o of this.S) {
        if (o === s || o.dead || o.out) continue;
        const d = hypot(o.x - p.x, o.y - p.y);
        if (team && o.team === s.team) crowd += d < 2.5 ? 6 : 0;
        else near = min(near, d);
      }
      const k = min(near, 34) - crowd + this.random() * 7 - (p.last && this.now - p.last < 1500 ? 9 : 0);
      if (k > bs) {
        bs = k;
        best = p;
      }
    }
    best.last = this.now;
    return best;
  }
  spawn(s) {
    const p = this.place(s);
    Object.assign(s, { x: p.x, y: p.y, hp: s.top, vest: 0, dead: false, out: false, called: false, safe: this.now + SAFE_MS, hurtBy: null }); // prettier-ignore
    this.say({ t: 'spawn', s: s.seat, x: p.x, y: p.y, hp: s.hp });
  }

  /** a hurts b. d: damage, g: with what (a gun's number, 98 dynamite, 99 a fall), kx ky: which way it throws them. */
  hit(a, b, d, g, head, kx = 0, ky = 0) {
    const v = this.seat(b);
    if (this.over || !v || v.dead || v.out || !ok(d) || d <= 0) return;
    if (this.now < v.safe && a !== b) return;
    const s = this.seat(a);
    if (s && s !== v && this.friends(a, b)) return;
    d = min(d, 160);
    // no more than the gun can do
    if (GUNS[g] && GUNS[g].kind !== 'rocket') d = min(d, GUNS[g].dmg * (GUNS[g].pellets || 1) * 1.7);
    if (this.mode.id === 'holdout' && s && s.team === 1) d *= min(0.9, 0.34 + this.wave * 0.05);
    let soak = 0;
    if (v.vest > 0) {
      soak = min(v.vest, d * 0.65);
      v.vest -= soak;
    }
    v.hp = max(0, v.hp - (d - soak));
    v.healAt = this.now + 6000;
    if (s && s !== v) {
      v.hurtBy = a;
      v.hurtAt = this.now;
    }
    const r = (n) => round(n * 10) / 10;
    this.say({ t: 'hp', s: b, hp: r(v.hp), v: r(v.vest), by: a, d: r(d), g, h: head ? 1 : 0, kx: r(kx || 0), ky: r(ky || 0) }); // prettier-ignore
    if (v.hp <= 0) this.down(v, s, g, head);
  }
  down(v, s, g, head) {
    v.dead = true;
    v.deaths++;
    v.streak = 0;
    v.back = this.now + RESPAWN_MS;
    // whoever hurt you last gets it, also when you finish yourself off
    if ((!s || s === v) && v.hurtBy !== null && this.now - v.hurtAt < 5000) s = this.S[v.hurtBy];
    const own = !s || s === v;
    if (own) {
      if (this.mode.id === 'shootout') v.kills = max(0, v.kills - 1);
    } else {
      s.kills++;
      s.streak++;
      s.best = max(s.best, s.streak);
      s.pts += 100 + (head ? 25 : 0) + (s.streak > 2 ? 25 : 0);
      if (this.mode.id === 'posse') this.points[s.team]++;
    }
    if (this.gold && this.gold.by === v.seat) this.dropGold(v.x, v.y);
    if (this.mode.id === 'holdout' && v.team === 1) {
      v.out = true;
      this.downed++;
    }
    this.say({ t: 'die', s: v.seat, by: own ? -1 : s.seat, g, h: head ? 1 : 0, n: own ? 0 : s.streak, k: own ? v.kills : s.kills, p: own ? v.pts : s.pts, points: this.points }); // prettier-ignore
    if (this.mode.id === 'shootout' && !own && s.kills >= this.mode.goal) this.end();
    if (this.mode.id === 'posse' && !own && this.points[s.team] >= this.mode.goal) this.end();
    if (this.mode.id === 'holdout' && v.team === 0) {
      if (this.lives > 0) {
        this.lives--;
        v.called = true;
        this.say({ t: 'lives', n: this.lives });
      } else if (this.S.every((x) => x.team === 1 || (x.dead && !x.called))) this.end();
    }
  }

  /** Someone walks over a thing on the ground. */
  take(i, n) {
    const s = this.seat(i);
    const p = Number.isInteger(n) && this.items[n];
    if (this.over || !s || s.dead || s.out || !p || p.what === null) return;
    const at = this.M.items[n];
    if (hypot(s.x - at.x, s.y - at.y) > 5) return;
    const what = p.what;
    if (what === CANTEEN) {
      if (s.hp >= s.top) return;
      s.hp = min(s.top, s.hp + 50);
    } else if (what === TINVEST) {
      if (s.vest >= VEST) return;
      s.vest = VEST;
    }
    p.what = null;
    p.at = this.now + ITEM_MS * (what >= CANTEEN && what !== CANTEEN ? 1.5 : 1);
    this.say({ t: 'item', i: n, what: null, by: i, got: what, hp: s.hp, v: s.vest });
  }

  dropGold(x, y) {
    const g = this.gold;
    g.by = -1;
    g.x = x;
    g.y = this.M.floor(x, y + 0.6);
    g.home = false;
    g.lostAt = this.now;
    this.say({ t: 'gold', x: g.x, y: g.y, by: -1 });
  }
  /** what: grab, bank. */
  doGold(i, what) {
    const g = this.gold;
    const s = this.seat(i);
    if (this.over || !g || !s || s.dead) return;
    if (
      what === 'grab' &&
      g.by < 0 &&
      hypot(s.x - g.x, s.y - g.y) < 4.5 &&
      !(this.now - (s.lost || -9e9) < 700)
    ) {
      g.by = i;
      g.home = false;
      this.say({ t: 'gold', by: i, x: g.x, y: g.y });
    } else if (what === 'drop' && g.by === i) {
      s.lost = this.now;
      this.dropGold(s.x, s.y);
    } else if (what === 'bank' && g.by === i) {
      const h = this.M.home[s.team];
      if (hypot(s.x - h.x, s.y - h.y) > 5) return;
      this.points[s.team]++;
      s.pts += 300;
      s.banks++;
      Object.assign(g, { by: -1, x: this.M.gold.x, y: this.M.gold.y, home: true });
      this.say({ t: 'gold', by: -1, x: g.x, y: g.y, home: 1, bank: i, points: this.points, p: s.pts });
      if (this.points[s.team] >= this.mode.goal) this.end();
    }
  }

  tick(now) {
    if (this.over) return;
    const dt = now - this.now;
    this.now = now;
    if (this.mode.secs) {
      this.left -= dt;
      if (this.left <= 0) return this.end();
    }
    for (const p of this.items)
      if (p.what === null && now >= p.at) {
        const at = this.M.items[p.i];
        p.what = at.gun ? this.loot() : at.what;
        this.say({ t: 'item', i: p.i, what: p.what });
      }
    for (const s of this.S) {
      if (s.out) continue;
      if (s.dead) {
        if (now >= s.back && (this.mode.id !== 'holdout' || s.called)) this.spawn(s);
      } else if (s.hp < s.top && now >= s.healAt && s.team !== 9) {
        // left alone for a while, you catch your breath
        s.hp = min(s.top, s.hp + 9);
        s.healAt = now + 700;
        this.say({ t: 'hp', s: s.seat, hp: s.hp, v: s.vest, by: -1, d: 0 });
      }
    }
    const g = this.gold;
    if (g && g.by < 0 && !g.home && now - g.lostAt > 14000) {
      Object.assign(g, { x: this.M.gold.x, y: this.M.gold.y, home: true });
      this.say({ t: 'gold', by: -1, x: g.x, y: g.y, home: 1 });
    }
    if (this.mode.id === 'holdout') this.waves(now);
  }
  waves(now) {
    const bad = this.S.filter((s) => s.team === 1);
    if (this.waveAt) {
      if (now < this.waveAt) return;
      this.waveAt = 0;
      this.wave++;
      this.toCome = 3 + this.wave * 2 + (this.S.length - bad.length - 1) * 2;
      this.nextAt = now;
      this.say({ t: 'wave', n: this.wave, count: this.toCome });
      // whoever fell comes back for the next one
      for (const s of this.S) if (s.team === 0 && s.dead) this.spawn(s);
    }
    const up = bad.filter((s) => !s.out);
    if (this.toCome > 0 && now >= this.nextAt) {
      const s = bad.find((x) => x.out);
      if (s && up.length < min(WAVE_SEATS, 2 + this.wave)) {
        this.toCome--;
        s.top = min(140, 48 + this.wave * 7);
        this.spawn(s);
        this.nextAt = now + max(350, 1300 - this.wave * 90);
      }
    } else if (!this.toCome && !up.length) {
      for (const s of this.S) if (s.team === 0) s.pts += 150 * this.wave;
      this.waveAt = now + 6000;
      this.lives = min(6, this.lives + 1);
      this.say({ t: 'clear', n: this.wave, ms: 6000, lives: this.lives });
    }
  }

  end() {
    if (this.over) return;
    this.over = true;
    const L = this.S.filter((s) => this.mode.id !== 'holdout' || s.team === 0).map((s) => ({ seat: s.seat, name: s.name, who: s.who, team: s.team, kills: s.kills, deaths: s.deaths, pts: s.pts, best: s.best, banks: s.banks })); // prettier-ignore
    const solo = this.mode.id === 'shootout';
    const win = solo || this.mode.id === 'holdout' ? -1 : this.points[0] === this.points[1] ? -1 : this.points[0] > this.points[1] ? 0 : 1; // prettier-ignore
    L.sort((a, b) =>
      solo ? b.kills - a.kills || a.deaths - b.deaths || b.pts - a.pts : (win >= 0 ? (b.team === win) - (a.team === win) : 0) || b.pts - a.pts || b.kills - a.kills,
    ); // prettier-ignore
    this.say({
      t: 'end',
      mode: this.mode.id,
      table: L,
      points: this.points,
      win,
      wave: this.wave,
      downed: this.downed,
    });
  }
}
export { GUN, TNT };
