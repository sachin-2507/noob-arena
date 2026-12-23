// The rules of a match in one place: how hurt everybody is, how far a blow throws, who fell, who wins. Offline it runs on
// your device, online in the room's server, from this same file.
import { FIGHTERS, SHOTS, modeOf, launch, RESPAWN_MS, SAFE_MS, STAMP_MS, STAMP, DMAX } from './rules.js';
import { stageAt } from './stages.js';

const { min, max, round, cos, sin } = Math;
const ok = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => round(v * 100) / 100;

export class Match {
  /** o: { mode, stage, falls, seats: [{ seat, name, who, bot, team }] }; say(message) hears everything. Time in ms. */
  constructor(o, say, random = Math.random) {
    this.mode = modeOf(o.mode);
    this.stage = o.stage | 0;
    this.S0 = stageAt(this.stage);
    this.say = say;
    this.random = random;
    this.now = 0;
    this.over = false;
    this.left = this.mode.secs * 1000;
    this.falls = this.mode.falls;
    this.S = o.seats.map((s) => ({ ...s, d: 0, falls: s.lives || this.falls, dead: true, out: false, back: 0, safe: 0, kos: 0, fell: 0, dealt: 0, by: -1, byAt: 0, stamp: false, x: 0, y: 0, dodge: 0 })); // prettier-ignore
    this.token = null;
    this.tokenAt = STAMP_MS * 0.7;
  }
  seat(i) {
    return Number.isInteger(i) ? this.S[i] : undefined;
  }
  friends(a, b) {
    return this.mode.teams && this.S[a] && this.S[b] && this.S[a].team === this.S[b].team;
  }
  sofar() {
    return { left: this.left, token: this.token, seats: this.S.map((s) => [s.d, s.falls, s.dead ? 1 : 0, s.out ? 1 : 0, r2(s.x), r2(s.y), s.kos, s.fell, s.stamp ? 1 : 0]) }; // prettier-ignore
  }
  start() {
    this.S.forEach((s, i) => this.spawn(s, this.S0.spawn[i % 4], true));
  }
  spawn(s, x, first) {
    if (x === undefined) {
      // over the middle of a solid piece, away from the others
      const all = this.S0.spawn;
      x = all.map((p) => [p, min(...this.S.filter((o) => o !== s && !o.dead).map((o) => Math.abs(o.x - p)), 30) + this.random() * 3]).sort((a, b) => b[1] - a[1])[0][0]; // prettier-ignore
    }
    Object.assign(s, {
      d: 0,
      dead: false,
      x,
      y: first ? 0 : 8.5,
      safe: this.now + (first ? 0 : SAFE_MS),
      by: -1,
      stamp: false,
    });
    this.say({ t: 'spawn', s: s.seat, x, y: s.y, first: first ? 1 : 0 });
  }
  /**
   * a hits b. key: which of a's moves, or a shot's name with a '*' before it. k: charge, dir: the angle it goes,
   * stamp: a master's stamp was on it.
   */
  hit(a, b, key, k, dir, stamp) {
    const s = this.seat(a);
    const v = this.seat(b);
    if (this.over || !s || !v || s === v || v.dead || v.out || s.out || this.friends(a, b)) return;
    if (typeof key !== 'string' || !ok(k) || !ok(dir)) return;
    if (this.now < v.safe || this.now < v.dodge) return;
    const M = key[0] === '*' ? SHOTS[key.slice(1)] : FIGHTERS[s.who].m[key];
    if (!M) return;
    k = max(0, min(1, k));
    const more = stamp && this.now - (s.stampAt ?? -9e9) < 60000 ? STAMP : 1;
    const dmg = M.dmg * (1 + 0.4 * k) * (more > 1 ? 1.25 : 1);
    v.d = min(DMAX, v.d + dmg);
    s.dealt += dmg;
    v.by = a;
    v.byAt = this.now;
    const { v: speed, stun } = launch(M.kb, v.d, FIGHTERS[v.who].mass, k, more);
    this.say({
      t: 'hurt',
      s: b,
      by: a,
      d: r2(v.d),
      n: r2(dmg),
      m: key,
      v: r2(speed),
      a: r2(dir),
      st: r2(stun),
      k: r2(k),
    });
  }
  /** Somebody left the picture. */
  fall(i) {
    const s = this.seat(i);
    if (this.over || !s || s.dead || s.out) return;
    s.dead = true;
    s.fell++;
    const by = s.by >= 0 && this.now - s.byAt < 7000 ? this.S[s.by] : null;
    if (by) by.kos++;
    if (this.falls) s.falls--;
    s.out = this.falls > 0 && s.falls <= 0;
    s.back = this.now + RESPAWN_MS;
    s.stamp = false;
    this.say({
      t: 'fall',
      s: i,
      by: by ? by.seat : -1,
      falls: s.falls,
      k: by ? by.kos : 0,
      n: s.fell,
      out: s.out ? 1 : 0,
    });
    if (s.out) {
      s.at = this.now;
      const up = this.S.filter((x) => !x.out);
      if (new Set(up.map((x) => (this.mode.teams ? x.team : x.seat))).size <= 1) this.end();
    }
  }
  /** The master's stamp: whoever walks over it has it on their next big move. */
  take(i) {
    const s = this.seat(i);
    const p = this.token;
    if (this.over || !s || s.dead || !p || Math.hypot(s.x - p.x, s.y - p.y) > 5) return;
    this.token = null;
    this.tokenAt = this.now + STAMP_MS;
    s.stamp = true;
    s.stampAt = this.now;
    this.say({ t: 'token', by: i });
  }
  tick(now) {
    if (this.over) return;
    const dt = now - this.now;
    this.now = now;
    if (this.mode.secs) {
      this.left -= dt;
      if (this.left <= 0) return this.end();
    }
    for (const s of this.S) if (s.dead && !s.out && now >= s.back) this.spawn(s);
    if (!this.token && now >= this.tokenAt && this.mode.id !== 'yard') {
      const f = this.S0.solid[Math.floor(this.random() * this.S0.solid.length)];
      this.token = { x: r2(f[0] + 1.5 + this.random() * (f[1] - f[0] - 3)), y: f[2] };
      this.say({ t: 'token', x: this.token.x, y: this.token.y });
    }
  }
  score(s) {
    return this.falls
      ? s.falls * 1000 + (s.out ? s.at / 1e6 : 100 - s.d / 10) + s.kos / 100
      : (s.kos - s.fell) * 100 + s.dealt / 1000;
  }
  end() {
    if (this.over) return;
    this.over = true;
    const L = this.S.map((s) => ({ seat: s.seat, name: s.name, who: s.who, team: s.team, kos: s.kos, fell: s.fell, dealt: round(s.dealt), falls: s.falls, sc: this.score(s) })); // prettier-ignore
    const pair = (t) => L.filter((x) => x.team === t).reduce((n, x) => n + x.sc, 0);
    let win = -1;
    if (this.mode.teams) win = pair(0) >= pair(1) ? 0 : 1;
    L.sort((a, b) => (this.mode.teams ? (b.team === win) - (a.team === win) : 0) || b.sc - a.sc);
    this.say({ t: 'end', mode: this.mode.id, win, table: L });
  }
}
export { cos, sin };
