// The bots: crew who do their jobs, remember who they saw where and vote on it, and stowaways who wait until nobody looks.
import { PLACES, STATIONS, station, DUCTS, DOORS, doorsOf, whereAt } from './ship.js';
import { SPEED, isStow, KILL_REACH } from './sim.js';

const NAMES = ['Anchor', 'Barnacle', 'Biscuit', 'Bosun', 'Captain Kelp', 'Cookie', 'Dinghy', 'Driftwood', 'Fathom', 'Foghorn', 'Galley', 'Gull', 'Halyard', 'Haddock', 'Jib', 'Kipper', 'Knots', 'Lantern', 'Marlin', 'Mast', 'Pebble', 'Pickles', 'Porthole', 'Ripple', 'Rudder', 'Salty', 'Scupper', 'Shanty', 'Skipper', 'Starboard', 'Tide', 'Topsail', 'Tugboat', 'Walnut', 'Whistle', 'Yardarm']; // prettier-ignore
const PUZZLES = STATIONS.filter((s) => !['bell', 'cams', 'breaker', 'antenna'].includes(s.id));

export class Bots {
  constructor(sim) {
    this.s = sim;
    this.turn = 0;
  }
  make(i) {
    const s = this.s;
    const used = new Set(s.list.map((p) => p.name));
    const name = s.pick(NAMES.filter((n) => !used.has(n)));
    return { id: 'bot' + i, bot: true, name, look: { seed: Math.floor(s.rnd() * 1e6) }, b: this.mind() };
  }
  mind() {
    return { goal: -1, busy: 0, job: null, sus: new Float32Array(30), saw: -1, clear: new Set(), seen: new Map(), sick: 0, still: 0, next: this.s.now + this.s.rnd() * 400 }; // prettier-ignore
  }
  get list() {
    return this.s.players.filter((p) => p && p.bot);
  }
  newRound() {
    for (const p of this.list) p.b = this.mind();
  }
  wake() {
    for (const p of this.list) {
      p.b.goal = -1;
      p.b.job = null;
      p.b.seen.clear();
      p.b.busy = this.s.now + 200 + this.s.rnd() * 2600;
      p.b.calm = this.s.now + this.s.cfg.kill * 1000 + this.s.rnd() * 18000;
    }
  }

  /* ---------------- every step ---------------- */
  tick(dt) {
    const s = this.s;
    if (s.phase === 'meeting') return this.meetTick();
    if (s.phase !== 'play' && s.phase !== 'lobby') return;
    for (const p of this.list) {
      if (!p.alive && p.done >= p.tasks.length && s.phase === 'play') continue;
      if (s.now >= p.b.next) {
        p.b.next = s.now + 230 + s.rnd() * 60;
        if (s.phase === 'lobby') this.stroll(p);
        else if (!p.alive) this.work(p);
        else if (isStow(p)) this.prowl(p);
        else this.crew(p);
        if (s.phase !== 'play' && s.phase !== 'lobby') return; // that ended it, or called a meeting
      }
      this.move(p, dt);
    }
  }
  move(p, dt) {
    const s = this.s;
    const b = p.b;
    if (b.goal < 0 || p.duct >= 0) {
      if (p.mode === 1 || p.mode === 2) p.mode = 0;
      return;
    }
    const g = s.nav.nodes[b.goal];
    const d = Math.hypot(g.x - p.x, g.z - p.z);
    if (d < 0.35 && Math.abs(g.y - p.y) < 1) {
      b.goal = -1;
      p.mode = 0;
      if (b.face !== undefined) p.ry = b.face;
      return;
    }
    const to = s.nav.next(p.x, p.y, p.z, b.goal, 3) || g;
    let [dx, dz] = [to.x - p.x, to.z - p.z];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    // give way to people in front
    for (const q of s.players) {
      if (!q || q === p || !q.alive || q.duct >= 0 || Math.abs(q.y - p.y) > 1) continue;
      const [ex, ez] = [p.x - q.x, p.z - q.z];
      const e = ex * ex + ez * ez;
      if (e < 0.5 && e > 1e-6) {
        const k = (0.71 - Math.sqrt(e)) * 0.9;
        dx += (ex / Math.sqrt(e)) * k + dz * k * 0.6;
        dz += (ez / Math.sqrt(e)) * k - dx * k * 0.6;
      }
    }
    const v = (s.phase === 'lobby' ? 1.6 : SPEED * s.cfg.speed) * Math.min(1, l / (dt * SPEED + 0.01));
    const [ox, oz] = [p.x, p.z];
    s.world.walk(p, dx * v, dz * v, dt);
    const gone = Math.hypot(p.x - ox, p.z - oz);
    if (gone > 0.01) p.ry = turn(p.ry, Math.atan2(p.x - ox, p.z - oz), dt * 11);
    p.mode = gone < 0.004 ? 0 : s.phase === 'lobby' ? 1 : 2;
    b.still = gone < v * dt * 0.25 ? b.still + dt : 0;
    if (b.still > 1.4) {
      // held up: by a shut door, wait; otherwise step aside and try again
      b.still = 0;
      const shut = DOORS.some((q) => s.world.shut[q.i] && Math.abs(q.y - p.y) < 1 && Math.hypot(q.x - p.x, q.z - p.z) < 2.2); // prettier-ignore
      if (!shut) {
        const n = s.nav.at(p.x, p.y, p.z);
        if (n >= 0) {
          const q = s.nav.nodes[s.pick(s.nav.links[n].length ? s.nav.links[n] : [n])];
          Object.assign(p, { x: q.x, y: q.y, z: q.z });
        }
        if (++b.sick > 6) {
          b.sick = 0;
          b.goal = -1;
          b.job = null;
        }
      }
    }
  }
  go(p, x, y, z, face) {
    const n = this.s.nav.at(x, y, z);
    if (n < 0) return false;
    p.b.goal = n;
    p.b.face = face;
    return true;
  }
  /** Towards someone who is moving; right beside them, straight on. */
  chase(p, v) {
    const n = this.s.nav.at(v.x, v.y, v.z);
    p.b.goal = Math.hypot(v.x - p.x, v.z - p.z) < 2.6 ? n : this.s.nav.coarse(n);
    p.b.face = undefined;
  }
  goStation(p, id) {
    const q = station[id];
    return this.go(p, q.sx, q.y, q.sz, q.face + Math.PI);
  }
  at(p, id, r = 1.6) {
    return this.s.near(p, station[id], r);
  }
  stroll(p) {
    const s = this.s;
    if (p.b.goal >= 0 || s.now < p.b.busy) return;
    p.b.busy = s.now + 2000 + s.rnd() * 9000;
    const a = s.rnd() * Math.PI * 2;
    const r = 2.4 + s.rnd() * 4.5;
    this.go(p, -4 + Math.sin(a) * r, 3.2, Math.cos(a) * r);
  }

  /* ---------------- eyes ---------------- */
  look(p) {
    const s = this.s;
    const b = p.b;
    b.lastRoom = whereAt(p.x, p.y, p.z); // (at the table it is where they were just before)
    b.who = [];
    for (const q of s.players) {
      if (!q || q === p || !q.alive || q.duct >= 0 || !s.close(p, q, 13, 4)) continue;
      if (!s.sees(p, q, 13)) continue;
      b.who.push(q);
      b.seen.set(q.i, { t: s.now, room: whereAt(q.x, q.y, q.z), me: whereAt(p.x, p.y, p.z) });
      if (q.mode === 5) b.clear.add(q.i); // the scanner only works on real crew
    }
    return s.bodies.find((q) => s.sees(p, q, 10, 0.5));
  }
  killed(by, v) {
    const s = this.s;
    for (const p of this.list) {
      if (!p.alive || isStow(p) || p === v || !s.sees(p, by, 13)) continue;
      const front = Math.cos(p.ry - Math.atan2(by.x - p.x, by.z - p.z));
      if (front > -0.35 || Math.hypot(by.x - p.x, by.z - p.z) < 3) p.b.saw = by.i;
    }
    if (by.bot) {
      by.b.job = null;
      by.b.goal = -1;
      by.b.flee = s.now;
      by.b.calm = s.now + s.cfg.kill * 1000 + 5000 + s.rnd() * 22000;
    }
  }
  duct(who, d) {
    if (who.role === 'engineer') return;
    for (const p of this.list)
      if (p.alive && !isStow(p) && p !== who && this.s.sees(p, d, 11, 0.8)) p.b.saw = who.i;
  }

  /* ---------------- crew ---------------- */
  crew(p) {
    const s = this.s;
    const b = p.b;
    const body = this.look(p);
    if (body) {
      b.found ||= s.now + 250 + s.rnd() * 900;
      if (s.now < b.found) return;
      if (Math.hypot(body.x - p.x, body.z - p.z) < 3.6 && s.report(p, body)) return;
      b.job = null;
      this.go(p, body.x, body.y, body.z);
      return;
    }
    b.found = 0;
    // saw it happen: to the bell, unless a body is nearer
    if (b.saw >= 0 && s.players[b.saw]?.alive && p.bells > 0 && !s.sab && s.now > s.bellReady) {
      if (Math.hypot(p.x + 4, p.z) < 3 && Math.abs(p.y - 3.2) < 1) return s.on_bell(p);
      b.job = null;
      if (b.goal < 0 || b.bell !== b.goal) {
        this.goStation(p, 'bell');
        b.bell = b.goal;
      }
      return;
    }
    if (s.sab && this.repair(p)) return;
    this.work(p);
  }
  work(p) {
    const s = this.s;
    const b = p.b;
    if (b.job) {
      const q = b.job;
      if (!this.at(p, q.at)) {
        if (b.goal < 0) {
          if (++q.tries > 4) b.job = null;
          else this.goStation(p, q.at);
        }
        return;
      }
      if (!q.until) {
        q.until = s.now + 5000 + s.rnd() * 7500 + (q.at === 'scan' ? 4000 : 0);
        p.mode = q.at === 'scan' ? 5 : 3;
      }
      if (b.goal < 0) p.mode = q.at === 'scan' ? 5 : 3;
      if (s.now < q.until) return;
      p.mode = 0;
      b.job = null;
      if (q.t && q.t.at < q.t.steps.length && q.t.steps[q.t.at] === q.at && s.counts(p)) s.taskStep(p, q.t);
      b.busy = s.now + s.rnd() * 1500;
      return;
    }
    if (b.goal >= 0 || s.now < b.busy) return;
    // the nearest unfinished job, now and then another; a look round once in a while
    const open = p.tasks.filter((t) => t.at < t.steps.length && s.counts(p));
    if (!open.length || s.rnd() < 0.14) {
      const q = s.pick(PUZZLES);
      b.busy = s.now + 2500 + s.rnd() * 5000;
      this.goStation(p, q.id);
      return;
    }
    const far = (t) => s.nav.far(p.x, p.y, p.z, s.nav.at(station[t.steps[t.at]].sx, station[t.steps[t.at]].y, station[t.steps[t.at]].sz)); // prettier-ignore
    const t = s.rnd() < 0.55 ? open.reduce((a, c) => (far(c) < far(a) ? c : a)) : s.pick(open);
    b.job = { t, at: t.steps[t.at], tries: 0, until: 0 };
    this.goStation(p, b.job.at);
  }
  /** Chooses who runs to what is broken: the three nearest to each spot. */
  trouble() {
    const s = this.s;
    const spots = {
      lights: ['breaker'],
      jam: ['antenna'],
      heat: ['coolP', 'coolS'],
      flood: ['bilgeA', 'bilgeB'],
    }[s.sab.k];
    for (const p of this.list) p.b.fix = null;
    for (const at of spots) {
      const q = station[at];
      const node = s.nav.at(q.sx, q.y, q.sz);
      const near = this.list
        .filter((p) => p.alive && !p.b.fix && p.duct < 0 && !(isStow(p) && s.rnd() < 0.6))
        .map((p) => [s.nav.far(p.x, p.y, p.z, node), p])
        .sort((a, c) => a[0] - c[0])
        .slice(0, s.sab.until ? 4 : 2);
      for (const [d, p] of near)
        p.b.fix = { at, wait: s.now + 500 + s.rnd() * 2500 + d * 20, go: false, until: 0 };
    }
  }
  calm() {
    for (const p of this.list) {
      if (p.b.fix) p.b.goal = -1;
      p.b.fix = null;
    }
  }
  repair(p) {
    const s = this.s;
    const f = p.b.fix;
    if (!f || !s.sab || s.now < f.wait) return false;
    if (s.sab.fixed?.[f.at]) {
      p.b.fix = null;
      return false;
    }
    if (!f.go) {
      f.go = true;
      p.b.job = null;
      p.b.goal = -1;
    }
    if (!this.at(p, f.at)) {
      if (p.b.goal < 0) this.goStation(p, f.at);
      return true;
    }
    p.mode = 3;
    if (isStow(p)) return true; // stands there and does nothing
    if (s.sab.k === 'heat') s.fix(p, f.at, { on: true });
    else if (s.sab.k === 'lights') {
      const i = s.sab.sw.findIndex((v) => !v);
      if (s.now > f.until) {
        f.until = s.now + 500 + s.rnd() * 600;
        s.fix(p, f.at, { s: i });
      }
    } else if (!f.until) f.until = s.now + 4500 + s.rnd() * 2500;
    else if (s.now > f.until) s.fix(p, f.at, { ok: true });
    return true;
  }

  /* ---------------- stowaways ---------------- */
  prowl(p) {
    const s = this.s;
    const b = p.b;
    const body = this.look(p);
    // in a duct: move on, and come out when nobody is there to see
    if (p.duct >= 0) {
      if (s.now < b.crawl) return;
      const d = DUCTS[p.duct];
      const seen = s.players.some((q) => q && q.alive && !isStow(q) && q.duct < 0 && s.sees(q, d, 14, 0.8));
      if (b.hops > 0 || seen) {
        b.hops--;
        b.crawl = s.now + 900 + s.rnd() * 900;
        s.ductGo(p, 1);
      } else s.ductOut(p);
      return;
    }
    if (b.flee) {
      const d = DUCTS.find((q) => Math.abs(q.y - p.y) < 1 && Math.hypot(q.x - p.x, q.z - p.z) < 1.6);
      const watched = b.who.some((q) => !isStow(q));
      if (d && !watched && s.now - b.flee < 9000 && s.rnd() < 0.8) {
        b.flee = 0;
        b.goal = -1;
        b.hops = 1 + Math.floor(s.rnd() * 2);
        b.crawl = s.now + 1200;
        s.ductIn(p, d.i);
        return;
      }
      if (b.goal < 0) {
        if (s.now - b.flee > 1500) b.flee = 0;
        else {
          const near = DUCTS.filter(
            (q) => Math.abs(q.y - p.y) < 1 && Math.hypot(q.x - p.x, q.z - p.z) < 9,
          )[0];
          if (near && s.rnd() < 0.55) this.go(p, near.x, near.y, near.z);
          else this.goStation(p, s.pick(PUZZLES).id);
          const room = whereAt(p.x, p.y, p.z);
          if (s.rnd() < 0.25 && doorsOf(room).length) s.sabotage(p, 'doors', room);
        }
      }
      return;
    }
    // now and then the one who did it is the one who finds it
    if (body && body.by !== p.i && s.rnd() < 0.012 && s.report(p, body)) return;
    if (body && b.who.some((q) => !isStow(q)) && s.rnd() < 0.05 && s.report(p, body)) return;

    const ready = s.now >= p.killAt;
    if (ready && !(s.now < b.calm)) {
      const crew = b.who.filter((q) => !isStow(q));
      // who would see it: anyone but the one it happens to
      const alone = (v) => !s.players.some((q) => q && q !== v && q !== p && q.alive && !isStow(q) && q.duct < 0 && (s.sees(q, v, 14) || s.sees(q, p, 14))); // prettier-ignore
      const mark = crew.map((q) => [Math.hypot(q.x - p.x, q.z - p.z), q]).sort((a, c) => a[0] - c[0]);
      for (const [d, v] of mark.slice(0, 3)) {
        const bold = s.sab?.k === 'lights' ? 0.05 : 0.006;
        if (!alone(v) && s.rnd() > bold) continue;
        b.job = null;
        if (d < KILL_REACH) {
          if (s.kill(p, v)) return;
        }
        this.chase(p, v);
        return;
      }
      // nobody about: go where people are
      if (!crew.length && b.goal < 0 && s.rnd() < 0.3) {
        const v = s.pick(s.living().filter((q) => !isStow(q) && q.duct < 0));
        const r = v && s.nav.coarse(s.nav.at(v.x, v.y, v.z));
        if (v && s.nav.far(p.x, p.y, p.z, r) < 45) {
          b.job = null;
          this.chase(p, v);
          return;
        }
      }
    }
    if (!s.sab && s.now >= s.sabReady && s.rnd() < 0.012) {
      s.sabotage(p, s.pick(['lights', 'lights', 'heat', 'flood', 'jam']));
      return;
    }
    if (s.sab && b.fix && this.repair(p)) return;
    // otherwise look busy
    if (b.job) {
      const q = b.job;
      if (this.at(p, q.at)) {
        q.until ||= s.now + 3000 + s.rnd() * 5000;
        if (b.goal < 0) p.mode = 3;
        if (s.now > q.until) {
          p.mode = 0;
          b.job = null;
        }
      } else if (b.goal < 0) {
        if (++q.tries > 4) b.job = null;
        else this.goStation(p, q.at);
      }
      return;
    }
    if (b.goal >= 0 || s.now < b.busy) return;
    b.busy = s.now + 300 + s.rnd() * 1500;
    const pool = PUZZLES.filter((q) => q.id !== 'scan');
    b.job = { at: s.pick(pool).id, tries: 0, until: 0 };
    this.goStation(p, b.job.at);
  }

  /* ---------------- at the table ---------------- */
  meet(bodies, body, by) {
    const s = this.s;
    const rooms = bodies.map((q) => [whereAt(q.x, q.y, q.z), q.at]);
    const start = s.now + 4200;
    const talk = s.cfg.discuss * 1000;
    for (const p of this.list) {
      const b = p.b;
      Object.assign(b, { goal: -1, job: null, fix: null, flee: 0, found: 0, lines: [], calm: 0 });
      p.mode = 0;
      if (!p.alive) continue;
      const line = (at, o) => b.lines.push({ at: start + at, ...o });
      if (isStow(p)) {
        const crew = s.living().filter((q) => !isStow(q) && q !== p);
        b.blame = s.pick(crew)?.i ?? -1;
        if (p === by && body) line(600, { q: 'found', p: body.i, r: rooms[bodies.indexOf(body)][0] });
        else if (s.rnd() < 0.3) line(3000 + s.rnd() * (talk + 8000), { q: 'sus', p: b.blame });
        else if (s.rnd() < 0.3) line(2500 + s.rnd() * talk, { q: 'was', r: whereAt(...at(s.pick(PUZZLES))) });
      } else {
        // suspicion: seen near a body shortly before; nobody saw them for long
        for (const q of s.living()) {
          if (q === p) continue;
          const m = b.seen.get(q.i);
          b.sus[q.i] = b.sus[q.i] * 0.7 + s.rnd() * 8;
          for (const [r, t] of rooms)
            if (m && m.room === r && m.t > t - 14000 && m.t < t + 9000) b.sus[q.i] += 34;
          if (b.clear.has(q.i)) b.sus[q.i] = -90;
        }
        if (b.saw >= 0) {
          b.sus[b.saw] = 200;
          line(500 + s.rnd() * 2500, { q: 'saw', p: b.saw });
        } else if (p === by && body) line(600, { q: 'found', p: body.i, r: rooms[bodies.indexOf(body)][0] });
        else {
          const top = this.top(p);
          const pals = [...b.seen].filter(([i, m]) => m.t > s.now - 9000 && s.players[i]?.alive);
          const r = s.rnd();
          if (top.v > 24 && r < 0.55) line(2500 + s.rnd() * (talk + 5000), { q: 'sus', p: top.i });
          else if (pals.length && r < 0.6)
            line(1500 + s.rnd() * (talk + 4000), { q: 'with', p: s.pick(pals)[0] });
          else if (r < 0.75) line(1500 + s.rnd() * (talk + 4000), { q: 'was', r: b.lastRoom ?? 11 });
          else if (r < 0.8) line(1200 + s.rnd() * 4000, { q: 'where' });
        }
      }
      b.voteAt = start + talk + 3500 + s.rnd() * Math.min(26000, s.cfg.vote * 550);
    }
  }
  top(p) {
    let [i, v] = [-1, -1e9];
    for (const q of this.s.living()) if (q !== p && p.b.sus[q.i] > v) [i, v] = [q.i, p.b.sus[q.i]];
    return { i, v };
  }
  /** Someone said something at the table. */
  heard(m) {
    const s = this.s;
    if (s.phase !== 'meeting') return;
    let { q, p: about } = m;
    if (m.x) {
      // typed words: a name with an accusing word next to it counts too
      const x = m.x.toLowerCase();
      const hit = s
        .living()
        .find((o) => o.i !== m.i && o.name.length > 2 && x.includes(o.name.toLowerCase()));
      if (!hit) return;
      about = hit.i;
      q = /\b(saw|kill|killed|vent|duct|dekha|maara|mara)\b/.test(x) ? 'saw' : /\b(sus|him|her|vote|liar|shak)\b/.test(x) ? 'sus' : /\b(safe|clear|not|nahi)\b/.test(x) ? 'with' : ''; // prettier-ignore
    }
    const from = s.players[m.i];
    if (!from?.alive) return;
    for (const p of this.list) {
      if (!p.alive || p.i === m.i) continue;
      const b = p.b;
      if (isStow(p)) {
        if ((q === 'saw' || q === 'duct' || q === 'sus') && s.players[about] && !isStow(s.players[about]) && s.rnd() < 0.7) b.blame = about; // prettier-ignore
        continue;
      }
      if (about === undefined) continue;
      const trust = b.sus[m.i] > 60 ? 0.15 : b.clear.has(m.i) ? 1.4 : 1;
      if (about === p.i) {
        // that is me, and I know I did nothing
        if (q === 'saw' || q === 'duct') {
          b.sus[m.i] += 80;
          if (b.saw < 0) b.lines?.push({ at: s.now + 900 + s.rnd() * 1500, q: 'sus', p: m.i });
        } else if (q === 'sus') b.sus[m.i] += 14;
        continue;
      }
      if (q === 'saw' || q === 'duct') b.sus[about] += (38 + s.rnd() * 22) * trust;
      else if (q === 'sus') b.sus[about] += (7 + s.rnd() * 9) * trust;
      else if (q === 'with' || q === 'clear') b.sus[about] -= 14 * trust;
    }
  }
  meetTick() {
    const s = this.s;
    const m = s.meeting;
    if (m.step !== 'talk' && m.step !== 'vote') return;
    for (const p of this.list) {
      const b = p.b;
      if (!p.alive || !b.lines) continue;
      const i = b.lines.findIndex((l) => s.now >= l.at);
      if (i >= 0) {
        const { at: _, ...l } = b.lines.splice(i, 1)[0];
        s.say({ t: 'say', i: p.i, g: 0, ...l });
      }
      if (m.step === 'vote' && p.vote === null && s.now >= b.voteAt) {
        const alive = (v) => (s.players[v]?.alive ? v : -1);
        if (isStow(p)) s.vote(p, s.rnd() < 0.7 ? alive(b.blame) : -1);
        else {
          // with few left there is no time to wait for proof
          const top = this.top(p);
          const n = s.living().length;
          const late = n <= s.living('stow').length * 2 + 2;
          s.vote(p, top.v > (late ? 7 : n < 8 ? 22 : 29) ? top.i : -1);
        }
        if (s.phase !== 'meeting') return;
      }
    }
  }
  /** After the count: whoever voted for one of the crew looks worse, once that is known. */
  counted(votes, out) {
    const s = this.s;
    if (out < 0 || !s.cfg.reveal || !s.players[out]) return;
    const guilty = isStow(s.players[out]);
    for (const p of this.list)
      if (!isStow(p)) for (const [who, v] of votes) if (v === out) p.b.sus[who] += guilty ? -14 : 9;
  }
}
const at = (q) => [q.x, q.y, q.z];
export function turn(a, b, max) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-max, Math.min(max, d));
}
export { PLACES };
