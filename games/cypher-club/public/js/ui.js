// Everything that is not the 3D picture: the door, the buttons, the sheets, names over heads.
import { save, persist, SLOTS } from './store.js';
import { MOVE, PAGES } from './moves.js';
import { SONGS } from './songs.js';
import { EMOTES, FLIRTS, WORDS, ROUTINE, PLAYABLE, cleanName, cleanRoutine, routineName } from './logic.js';
import { PARTS, KEYS, COLOURS, pack, unpack, stranger } from './wardrobe.js';
import { newCode, cleanCode } from './net.js';
import { input } from './input.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const icon = (id) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', `#i-${id}`);
  s.append(u);
  return s;
};
const set = (e, text) => {
  if (e.textContent !== text) e.textContent = text;
};
const num = (n) => Math.round(n).toLocaleString('en-US');
const LABEL = {
  keys: { photo: 'P', cam: 'C', menu: 'Esc', use: 'X', routine: 'R', battle: 'B', hype: 'T', mirror: 'M', prev: 'Q', next: 'E' },
  pad: { photo: 'View', cam: '▶', menu: 'Menu', use: '▼', routine: 'LT', battle: '◀', hype: 'RS', mirror: 'LS', prev: 'LB', next: 'RB' },
  touch: {},
}; // prettier-ignore
const PADS = ['A', 'B', 'X', 'Y', 'RT A', 'RT B', 'RT X', 'RT Y'];
const CONTROLS = {
  keys: [
    ['W A S D', 'Walk (Shift to hurry)'],
    ['1 to 8', 'The moves on the page'],
    ['Q and E', 'Turn the page'],
    ['Space', 'Backflip'],
    ['R', 'Your own routine'],
    ['M', 'Do it on the other side'],
    ['F', 'Hands up'],
    ['T, then 1 to 6', 'Emotes: a flying kiss, a wink, a dance for two'],
    ['B', 'Call somebody out'],
    ['X', 'Drink, sit, stand up'],
    ['Drag, wheel', 'Look round, closer or further'],
    ['C and P', 'Film camera, photo'],
    ['Esc', 'Menu'],
  ],
  pad: [
    ['Left stick', 'Walk'],
    ['A B X Y', 'Moves 1 to 4, with RT held 5 to 8'],
    ['LB and RB', 'Turn the page'],
    ['LT', 'Your own routine'],
    ['Cross up', 'Shout'],
    ['Press right stick', 'Emotes: a flying kiss, a wink, a dance for two'],
    ['Cross left', 'Call somebody out'],
    ['Cross down', 'Drink, sit, stand up'],
    ['Cross right, View', 'Film camera, photo'],
    ['Right stick', 'Look round'],
    ['Menu', 'Menu'],
  ],
  touch: [
    ['Left thumb', 'Drag anywhere on the left to walk'],
    ['Right thumb', 'Drag the picture to look round, tap a move to dance'],
    ['Tabs', 'Four pages of moves'],
    ['Emotes', 'A flying kiss, a wink, a dance for two'],
    ['Two fingers', 'Closer or further'],
  ],
};
const GRADE = { perfect: 'Perfect', good: 'Good', off: 'Off beat', next: 'Next up' };

export class UI {
  constructor() {
    this.game = null;
    this.sheet = null;
    this.tags = new Map();
    this.tab = 'You';
    this.slot = 0;
    this.stepI = 0;
    this.pageShown = -1;
    if (location.pathname.startsWith('/play/')) $('lobbyLink').href = '/';
    this.build();
    document.body.dataset.kind = input.kind;
  }
  /* ================================ start ================================ */
  loading(k, word) {
    $('loadBar').style.transform = `scaleX(${k})`;
    set($('loadWord'), word);
  }
  failed(text) {
    const l = $('loading');
    l.hidden = false;
    l.classList.remove('gone');
    set($('loadWord'), text);
    if (!l.querySelector('button')) {
      const b = el('button', 'btn main', 'Try again');
      b.onclick = () => location.reload();
      l.append(b);
    }
  }
  lost() {
    this.failed('The picture went dark: the graphics driver restarted.');
  }
  ready() {
    $('loading').classList.add('gone');
    setTimeout(() => ($('loading').hidden = true), 700);
    $('name').value = save.name;
    this.home(true);
    const code = cleanCode(new URLSearchParams(location.search).get('room'));
    if (code.length >= 4) {
      this.invited = code;
      $('goPublic').firstElementChild.textContent = 'Join the room';
      set($('floorNote'), `You are invited to room ${code}`);
    } else this.countFloor();
    this.kind(input.kind);
  }
  async countFloor() {
    if (this.invited) return;
    const f = await this.game.net.floor();
    this.floor = f;
    if (this.invited || !$('home').isConnected) return;
    set(
      $('floorNote'),
      !f
        ? 'Offline: the regulars are in'
        : f.n
          ? `${f.n} dancing right now`
          : 'Be the first real one in tonight',
    );
  }
  home(on) {
    $('home').hidden = !on;
    clearInterval(this.poll);
    if (on) this.poll = setInterval(() => !document.hidden && this.countFloor(), 15000);
  }

  /* ================================ building the buttons ================================ */
  build() {
    const click = (id, fn) => $(id).addEventListener('click', fn);
    $('name').addEventListener('input', () => {
      save.name = cleanName($('name').value);
      persist();
    });
    $('name').addEventListener('keydown', (e) => e.key === 'Enter' && $('name').blur());
    click('goPublic', () => this.walkIn(this.invited || 'public'));
    click('goSolo', () => this.walkIn(null));
    click('goFriends', () => this.open('friends'));
    click('goLook', () => this.open('look'));
    click('goMoves', () => this.open('moves'));
    click('goHow', () => this.open('how'));
    click('goSettings', () => this.open('settings'));
    click('mkRoom', () => {
      this.close();
      this.walkIn(newCode(), true);
    });
    $('joinForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const c = cleanCode($('joinCode').value);
      if (c.length < 4) return this.toast('A code has at least 4 letters');
      this.close();
      this.walkIn(c);
    });
    for (const b of document.querySelectorAll('[data-close]'))
      b.addEventListener('click', () => this.close());
    click('bPhoto', () => this.act('photo'));
    click('bCam', () => this.act('camera'));
    click('bMenu', () => this.act('menu'));
    click('roomTag', () => this.act('menu'));
    // the dance buttons answer to the press, not the release: it is all about timing
    const press = (id, fn) => {
      $(id).addEventListener('pointerdown', (e) => {
        e.preventDefault();
        fn();
      });
      $(id).addEventListener('click', (e) => e.detail === 0 && fn());
    };
    press('use', () => this.act('use'));
    press('aRoutine', () => this.act('routine'));
    press('aBattle', () => this.act('battle'));
    press('aHype', () => this.act('emotes'));
    press('aMirror', () => this.act('mirror'));
    PAGES.forEach((name, i) => {
      const b = el('button', 'tab', name);
      b.setAttribute('role', 'tab');
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.page(i);
      });
      $('tabs').append(b);
    });
    const pick = (b, fn) => {
      const go = (ev) => {
        ev.preventDefault();
        fn();
        this.emotes(false);
      };
      b.addEventListener('pointerdown', go);
      b.addEventListener('click', (ev) => ev.detail === 0 && go(ev)); // (from the keyboard or a screen reader)
      return b;
    };
    const shouts = el('div', 'shouts');
    EMOTES.forEach((e, i) => shouts.append(pick(el('button', '', e), () => this.game.emote(i))));
    const flirts = el('div', 'flirts');
    FLIRTS.forEach((f, i) => {
      const b = el('button');
      b.append(el('i', '', f.icon), el('span', '', f.name), el('kbd'));
      flirts.append(pick(b, () => this.game.flirt(i)));
    });
    $('emotes').append(el('p', 'who'), flirts, shouts);
    const reply = (yes) => () => (this.game.courts ? this.game.answerDance(yes) : this.game.answer(yes));
    $('ask').querySelector('[data-yes]').onclick = reply(true);
    $('ask').querySelector('[data-no]').onclick = reply(false);
    click('lookRandom', () => {
      save.look = pack({ ...stranger((Math.random() * 1e5) | 0) });
      this.dressed();
      this.wardrobe();
    });
    click('invBtn', () => this.share());
    click('mMoves', () => this.open('moves'));
    click('mHow', () => this.open('how'));
    click('mSettings', () => this.open('settings'));
    click('mLeave', () => {
      this.close();
      this.game.leave();
    });
    click('shotSave', () => this.saveShot());
    click('shotShare', () => this.shareShot());
    this.buildRoutine();
    this.buildSettings();
  }
  async walkIn(code, mine) {
    if (this.game.place !== 'street' || this.going) return;
    this.going = true;
    save.name = cleanName($('name').value);
    persist();
    if (code === 'public') {
      const f = await Promise.race([this.game.net.floor(), new Promise((ok) => setTimeout(ok, 2500, null))]);
      code = f ? f.code : null;
      if (!f) this.toast('No connection: the regulars are in');
    }
    this.going = false;
    this.mine = !!mine;
    const priv = code && !/^FLOOR\d$/.test(code);
    history.replaceState(null, '', priv ? `${location.pathname}?room=${code}` : location.pathname);
    this.home(false);
    this.game.enter({ code });
  }
  /* ================================ sheets ================================ */
  open(name) {
    const { game } = this;
    this.under = this.sheet && this.sheet !== name ? this.sheet : null;
    if (this.sheet) $(`sh-${this.sheet}`).hidden = true;
    const onStreet = game.place === 'street' || game.place === 'mirror';
    if (onStreet) {
      $('home').hidden = true;
      if (name === 'look' || name === 'moves') {
        game.part2 = 0;
        game.toMirror(true);
      }
    }
    this.sheet = name;
    input.active = false;
    this.emotes(false);
    if (name === 'look') this.wardrobe();
    if (name === 'moves') this.routine();
    if (name === 'menu') this.menu();
    if (name === 'how') this.controls();
    if (name === 'settings') this.settings();
    const s = $(`sh-${name}`);
    s.hidden = false;
    s.querySelector('.body')?.scrollTo(0, 0);
    document.body.classList.add('sheeted');
    if (input.kind !== 'touch')
      (s.querySelector('footer .main') || s.querySelector('.btn') || s.querySelector('button')).focus({
        preventScroll: true,
      });
  }
  close() {
    const { game, sheet } = this;
    if (!sheet) return;
    $(`sh-${sheet}`).hidden = true;
    this.sheet = null;
    document.body.classList.remove('sheeted');
    if (this.under) return this.open(this.under);
    if (game.place === 'mirror') {
      game.toMirror(false);
      if (sheet === 'look' && this.changed) this.newPics();
    }
    if (game.place === 'street') {
      this.home(true);
      if (input.kind !== 'touch') $('goPublic').focus({ preventScroll: true });
    }
    if (game.place === 'club') {
      input.active = true;
      document.activeElement?.blur?.();
      this.deck();
    }
  }
  async newPics() {
    this.changed = false;
    this.game.pics = await this.game.thumbs();
    this.pageShown = -1;
    this.deck();
  }

  /* ---------- the wardrobe ---------- */
  dressed() {
    save.dressed = true;
    this.changed = true;
    persist();
    this.game.relook();
  }
  wardrobe() {
    const tabs = [...new Set(KEYS.map((k) => PARTS[k].tab))];
    const T = $('lookTabs');
    T.textContent = '';
    tabs.forEach((t, i) => {
      const b = el('button', 'tab', t);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', t === this.tab);
      b.onclick = () => {
        this.tab = t;
        this.game.part2 = i;
        this.wardrobe();
        $('lookBody').scrollTo(0, 0);
        T.children[i].focus({ preventScroll: true });
      };
      T.append(b);
    });
    this.game.part2 = tabs.indexOf(this.tab);
    const B = $('lookBody');
    const at = B.scrollTop;
    B.textContent = '';
    const look = unpack(save.look);
    for (const k of KEYS) {
      const p = PARTS[k];
      if (p.tab !== this.tab) continue;
      const row = el('div', 'row');
      const now = p.list[look[k]];
      const h = el('h3', '', p.name);
      if (p.colour) h.append(el('small', '', now.name));
      const list = el('div', p.colour || p.swatch ? 'dots' : 'chips');
      p.list.forEach((o, i) => {
        const b = el('button', p.colour || p.swatch ? 'dot' : 'chip');
        if (p.colour || p.swatch) {
          b.style.background = p.colour ? COLOURS[i].css : p.swatch[i];
          b.setAttribute('aria-label', o.name);
          b.title = o.name;
        } else b.textContent = o.name;
        b.setAttribute('aria-pressed', look[k] === i);
        b.onclick = () => {
          const l = unpack(save.look);
          l[k] = i;
          save.look = pack(l);
          this.dressed();
          for (const c of list.children) c.setAttribute('aria-pressed', c === b);
          const s = h.querySelector('small');
          if (s) s.textContent = o.name;
        };
        list.append(b);
      });
      row.append(h, list);
      B.append(row);
    }
    B.scrollTop = at;
  }

  /* ---------- your own moves ---------- */
  buildRoutine() {
    const edit = (fn) => {
      const r = save.routines[this.slot] || {
        a: (Math.random() * 12) | 0,
        b: (Math.random() * 12) | 0,
        q: [],
      };
      fn(r);
      save.routines[this.slot] = cleanRoutine(r);
      if (!r.q.length) this.blank = r;
      persist();
      this.routine();
    };
    this.edit = edit;
    $('wordA').onclick = () => edit((r) => (r.a = (r.a + 1) % WORDS[0].length));
    $('wordB').onclick = () => edit((r) => (r.b = (r.b + 1) % WORDS[1].length));
    $('stepFlip').onclick = () => {
      edit((r) => r.q[this.stepI] && (r.q[this.stepI][1] ^= 1));
      this.show();
    };
    $('stepOut').onclick = () => {
      edit((r) => r.q.splice(this.stepI, 1));
      this.stepI = Math.max(0, Math.min(this.stepI, save.routines[this.slot]?.q.length || 0));
      this.routine();
    };
    $('routineShow').onclick = () => this.show(true);
  }
  show(all) {
    const r = save.routines[this.slot];
    if (this.game.place === 'club') return all && this.toast('Close this and throw it down on the floor');
    if (r) this.game.try(all ? r : r.q[this.stepI]?.[0]);
  }
  routine() {
    const S = $('slots');
    S.textContent = '';
    for (let i = 0; i < SLOTS; i++) {
      const r = save.routines[i];
      const b = el('button', 'tab', r ? routineName(r) : `Empty ${i + 1}`);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', i === this.slot);
      b.onclick = () => {
        this.slot = i;
        if (save.routines[i]) this.game.slot = i;
        this.stepI = 0;
        this.routine();
        this.show(true);
      };
      S.append(b);
    }
    if (save.routines[this.slot]) this.game.slot = this.slot;
    const r = save.routines[this.slot] || { a: 0, b: 0, q: [] };
    set($('wordA'), WORDS[0][r.a]);
    set($('wordB'), WORDS[1][r.b]);
    const L = $('steps');
    L.textContent = '';
    for (let i = 0; i < ROUTINE; i++) {
      const q = r.q[i];
      const b = el('button', 'card');
      if (q) {
        const im = el('img');
        im.src = this.game.pics?.[q[0]] || '';
        im.alt = '';
        if (q[1]) im.style.transform = 'scaleX(-1)';
        b.append(im, el('span', '', MOVE[q[0]].name));
      } else b.append(el('em', '', String(i + 1)), el('span', '', i === r.q.length ? 'Pick a move' : ''));
      b.disabled = i > r.q.length;
      b.setAttribute('aria-pressed', i === this.stepI);
      b.onclick = () => {
        this.stepI = i;
        this.routine();
        this.show();
      };
      L.append(b);
    }
    $('stepFlip').disabled = $('stepOut').disabled = !r.q[this.stepI];
    $('stepFlip').setAttribute('aria-pressed', !!r.q[this.stepI]?.[1]);
    $('routineShow').disabled = !r.q.length;
    const P = $('pickMoves');
    if (!P.childElementCount || this.picked !== this.game.pics) {
      this.picked = this.game.pics;
      P.textContent = '';
      PAGES.forEach((name, page) => {
        P.append(el('h3', '', name));
        const g = el('div', 'cards');
        for (const m of PLAYABLE) {
          if (m.page !== page || m.fire) continue;
          const b = el('button', 'card');
          const im = el('img');
          im.src = this.game.pics?.[m.id] || '';
          im.alt = '';
          b.append(im, el('span', '', m.name));
          b.dataset.id = m.id;
          b.onclick = () => {
            const i = this.stepI;
            this.edit((x) => (x.q[Math.min(i, x.q.length)] = [m.id, x.q[i]?.[1] || 0]));
            this.game.try(m.id);
            // on to the next empty place
            const n = save.routines[this.slot].q.length;
            if (i === n - 1 && n < ROUTINE) this.stepI = n;
            this.routine();
          };
          g.append(b);
        }
        P.append(g);
      });
    }
    for (const b of P.querySelectorAll('.card'))
      b.setAttribute('aria-pressed', r.q[this.stepI]?.[0] === b.dataset.id);
  }

  /* ---------- settings ---------- */
  buildSettings() {
    const B = $('setBody');
    const o = save.settings;
    this.setters = [];
    const slider = (key, name, lo, hi, fn) => {
      const l = el('label', 'slide');
      const i = el('input');
      Object.assign(i, { type: 'range', min: lo, max: hi, step: 0.05 });
      const show = () => {
        i.value = o[key];
        l.style.setProperty('--v', (o[key] - lo) / (hi - lo));
      };
      i.oninput = () => {
        o[key] = Number(i.value);
        show();
        fn?.();
        persist();
      };
      l.append(el('span', '', name), i);
      this.setters.push(show);
      B.append(l);
    };
    const toggle = (key, name, note, fn) => {
      const b = el('button', 'switch');
      const t = el('span', '', name);
      if (note) t.append(el('small', '', note));
      b.append(t, el('i'));
      b.setAttribute('role', 'switch');
      const show = () => b.setAttribute('aria-checked', o[key]);
      b.onclick = () => {
        o[key] = !o[key];
        show();
        fn?.();
        persist();
      };
      this.setters.push(show);
      B.append(b);
    };
    const vol = () => {
      Object.assign(this.game.player.vol, { music: o.music, fx: o.fx });
      this.game.player.apply();
    };
    slider('music', 'Music', 0, 1, vol);
    slider('fx', 'Crowd and sounds', 0, 1, vol);
    slider('sens', 'Looking speed', 0.3, 2.5);
    toggle('soft', 'Soft lights', 'No flashes, slower and dimmer', () => (this.game.lights.soft = o.soft));
    toggle('guide', 'Beat ring', 'The ring that closes on the beat');
    toggle('flirt', 'Flirting', 'Others may blow you kisses and ask you to dance');
    toggle('invert', 'Look upside down', 'Drag down to look up');
    const q = el('div', 'row');
    q.append(el('h3', '', 'Picture'));
    const c = el('div', 'chips');
    for (const [v, name] of [['auto', 'Automatic'], ['high', 'Best'], ['low', 'Light']]) {
      const b = el('button', 'chip', name);
      b.onclick = () => {
        o.quality = v;
        persist();
        this.settings();
        this.toast('The picture changes the next time you open the club');
      };
      this.setters.push(() => b.setAttribute('aria-pressed', o.quality === v));
      c.append(b);
    } // prettier-ignore
    q.append(c);
    B.append(q);
  }
  settings() {
    for (const f of this.setters) f();
  }
  controls() {
    const D = $('keys');
    D.textContent = '';
    for (const [k, v] of CONTROLS[input.kind]) D.append(el('dt', '', k), el('dd', '', v));
  }

  /* ---------- the menu inside ---------- */
  menu() {
    const { game } = this;
    const priv = game.mode === 'private' && game.net.connected;
    $('invite').hidden = !priv;
    set($('invCode'), game.net.code);
    set(
      $('menuTitle'),
      game.mode === 'public' ? 'Public floor' : priv ? `Room ${game.net.code}` : 'Cypher Club',
    );
    set(
      $('recNote'),
      game.mode === 'public' ? 'On the public floor DJ Meera picks the records.' : priv ? 'What you pick, everybody in the room hears.' : 'Ask DJ Meera to put one on.',
    ); // prettier-ignore
    const R = $('records');
    R.textContent = '';
    SONGS.forEach((s, i) => {
      const b = el('button', 'record');
      const d = el('i');
      d.style.setProperty('--c', s.colors[0]);
      b.append(d, el('b', '', s.name), el('span', '', s.style));
      b.setAttribute('aria-current', i === game.songI);
      b.disabled = game.mode === 'public';
      b.onclick = () => {
        if (!game.pick(i)) return;
        for (const c of R.children) c.setAttribute('aria-current', c === b);
      };
      R.append(b);
    });
    game.finish();
    const t = save.stats;
    const D = $('stats');
    D.textContent = '';
    for (const [k, v] of [
      ['Best night', num(t.best)],
      ['Longest run on the beat', num(t.combo)],
      ['Moves thrown', num(t.moves)],
      ['Right on the beat', num(t.perfect)],
      ['Battles won', `${num(t.wins)} of ${num(t.battles)}`],
      ['Flips landed', num(t.flips)],
    ])
      D.append(el('dt', '', k), el('dd', '', v));
  }
  async share() {
    const url = `${location.origin}${location.pathname}?room=${this.game.net.code}`;
    try {
      if (navigator.share && input.kind === 'touch')
        await navigator.share({ title: 'Cypher Club', text: 'Come dance with me', url });
      else {
        await navigator.clipboard.writeText(url);
        this.toast('Link copied');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') this.toast(`The code is ${this.game.net.code}`);
    }
  }
  photo(c) {
    this.shot = c;
    $('shot').src = c.toDataURL('image/jpeg', 0.92);
    $('shotShare').hidden = !navigator.canShare;
    this.open('photo');
  }
  blob() {
    return new Promise((ok) => this.shot.toBlob(ok, 'image/png'));
  }
  async saveShot() {
    const a = el('a');
    a.href = URL.createObjectURL(await this.blob());
    a.download = 'cypher-club.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async shareShot() {
    const f = new File([await this.blob()], 'cypher-club.png', { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: 'Cypher Club' });
      else this.saveShot();
    } catch (e) {
      if (e?.name !== 'AbortError') this.saveShot();
    }
  }

  /* ================================ inside ================================ */
  inside(mode) {
    $('hud').hidden = false;
    document.body.classList.add('in');
    this.pageShown = -1;
    this.deck();
    this.room(this.game.net);
    this.lesson = save.seen ? null : { i: 0, x: this.game.me.x, z: this.game.me.z, on: 0 };
    this.say('Welcome in', 'name');
    if (mode === 'private' && this.mine)
      setTimeout(() => this.game.place === 'club' && this.toast('The invite link is in the menu'), 2600);
  }
  outside() {
    $('hud').hidden = true;
    document.body.classList.remove('in', 'cine', 'fire');
    this.emotes(false);
    $('hint').hidden = true;
    this.ask(null);
    this.battle(null);
    for (const p of [...this.tags.keys()]) this.untag(p);
    history.replaceState(null, '', location.pathname);
    this.invited = null;
    $('goPublic').firstElementChild.textContent = 'Walk in';
    this.home(true);
    this.countFloor();
  }
  kind(k) {
    document.body.dataset.kind = k;
    const L = LABEL[k];
    const put = (id, t) => set($(id).querySelector('kbd'), t || '');
    put('bPhoto', L.photo);
    put('bCam', L.cam);
    put('bMenu', L.menu);
    put('use', L.use);
    put('aRoutine', L.routine);
    put('aBattle', L.battle);
    put('aHype', L.hype);
    put('aMirror', L.mirror);
    $('tabs').dataset.prev = L.prev || '';
    $('tabs').dataset.next = L.next || '';
    this.pageShown = -1;
    if (this.game?.place === 'club') this.deck();
    if (this.sheet === 'how') this.controls();
  }
  page(i) {
    const n = PAGES.length;
    this.game.page = ((i % n) + n) % n;
    this.deck();
  }
  /** The eight buttons of this page. */
  deck() {
    const { game } = this;
    if (!game?.pics) return;
    if (this.pageShown !== game.page) {
      this.pageShown = game.page;
      const D = $('moves');
      D.textContent = '';
      this.cards = game.list.map((m, i) => {
        const b = el('button', 'card');
        const im = el('img');
        im.src = game.pics[m.id];
        im.alt = '';
        im.draggable = false;
        b.append(im, el('span', '', m.name));
        const key = input.kind === 'keys' ? String(i + 1) : input.kind === 'pad' ? PADS[i] : '';
        if (key) b.append(el('kbd', '', key));
        if (m.fire) b.append(icon('lock'));
        b.append(el('i'));
        b.dataset.id = m.id;
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          game.dance(m.id);
        });
        b.addEventListener('click', (e) => e.detail === 0 && game.dance(m.id));
        D.append(b);
        return b;
      });
      [...$('tabs').children].forEach((t, i) => t.setAttribute('aria-selected', i === game.page));
    }
    const r = save.routines[game.slot];
    set($('aRoutine').querySelector('span'), r ? routineName(r) : 'My routine');
    $('aMirror').setAttribute('aria-pressed', !!game.mirror);
  }
  /** What a key, a finger or a pad asks for. */
  act(a, v) {
    const { game } = this;
    if (!game) return;
    if (a === 'kind') return this.kind(v);
    if (a === 'stick') return this.stick(v);
    if (a === 'nav') return this.nav(v);
    if (a === 'press') return document.activeElement?.click?.();
    if (a === 'tab') return this.turn(v);
    if (a === 'menu') {
      if (this.sheet) return this.close();
      if (!$('emotes').hidden) return this.emotes(false);
      if (game.place === 'club') this.open('menu');
      return;
    }
    if (game.place !== 'club' || this.sheet) return;
    if (a === 'move' && !$('emotes').hidden) {
      if (v < FLIRTS.length) game.flirt(v);
      this.emotes(false);
    } else if (a === 'move') game.dance(v);
    else if (a === 'quick') game.dance('backflip');
    else if (a === 'page') this.page(game.page + v);
    else if (a === 'routine') game.routine();
    else if (a === 'battle') game.callOut();
    else if (a === 'use') game.use();
    else if (a === 'hype') game.emote(input.kind === 'pad' ? (Math.random() * EMOTES.length) | 0 : 2);
    else if (a === 'emotes') this.emotes();
    else if (a === 'mirror') {
      game.mirror ^= 1;
      this.deck();
    } else if (a === 'camera') {
      game.cam.cine ^= 1;
      $('bCam').setAttribute('aria-pressed', !!game.cam.cine);
      document.body.classList.toggle('cine', !!game.cam.cine);
      this.toast(game.cam.cine ? 'Film camera on' : 'Film camera off');
    } else if (a === 'photo') game.photo();
    else if (a === 'shift') $('moves').classList.toggle('shift', v);
    else if (a === 'who') this.act('menu');
  }
  /** A controller walks through the buttons of whatever is open. */
  buttons() {
    const box = !$('ask').hidden ? $('ask') : this.sheet ? $(`sh-${this.sheet}`) : $('home');
    return [...box.querySelectorAll('button:not(:disabled), input, a')].filter((b) => b.offsetParent);
  }
  nav([dx, dy]) {
    const all = this.buttons();
    const now = document.activeElement;
    if (!all.includes(now)) return all[0]?.focus();
    if (now.type === 'range' && dx) {
      now.value = Number(now.value) + dx * 0.05;
      return now.oninput();
    }
    const a = now.getBoundingClientRect();
    const [ax, ay] = [a.x + a.width / 2, a.y + a.height / 2];
    let best = null;
    for (const b of all) {
      if (b === now) continue;
      const r = b.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2 - ax, r.y + r.height / 2 - ay];
      const along = x * dx + y * dy;
      if (along < 6) continue;
      const d = along + Math.abs(x * dy + y * dx) * 2.2;
      if (!best || d < best.d) best = { b, d };
    }
    best?.b.focus();
  }
  turn(v) {
    const T = this.sheet === 'look' ? $('lookTabs') : this.sheet === 'moves' ? $('slots') : null;
    if (!T) return;
    const l = [...T.children];
    const i = l.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    l[(i + v + l.length) % l.length].click();
  }
  stick(s) {
    const e = $('stick');
    if (!s || s.id === null) return (e.hidden = true);
    e.hidden = false;
    e.style.transform = `translate(${s.x0}px, ${s.y0}px)`;
    e.firstElementChild.style.transform = `translate(${s.x * 34}px, ${s.y * 34}px)`;
  }

  /* ================================ messages ================================ */
  toast(text) {
    const t = $('toast');
    set(t, text);
    t.classList.add('on');
    $('hint').hidden = true;
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => t.classList.remove('on'), 2600 + text.length * 22);
  }
  say(text, kind) {
    const s = $('say');
    s.textContent = '';
    const e = el('span', kind, text);
    s.append(e);
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => e.remove(), 1700);
  }
  press(id, grade, res) {
    const g = $('grade');
    g.textContent = '';
    const e = el('b', grade, GRADE[grade] || '');
    if (res?.points) e.append(el('small', '', `+${num(res.points)}${res.stale ? ' again' : ''}`));
    g.append(e);
    const c = this.cards?.find((b) => b.dataset.id === id);
    if (c) {
      c.classList.remove('hit');
      void c.offsetWidth;
      c.classList.add('hit');
    }
    if (this.lesson && res?.points) this.lesson.done = (this.lesson.done || 0) + (grade === 'off' ? 0 : 1);
  }
  plus(p) {
    const g = $('grade');
    g.textContent = '';
    g.append(el('b', 'plus', `+${num(p)}`));
  }
  float(emoji, p) {
    for (let i = 0; i < 4; i++) {
      const at = this.game.spot(p.x + (Math.random() - 0.5) * 0.7, p.top() + 0.1, p.z);
      if (!at) return;
      const e = el('span', 'float', emoji);
      e.style.left = `${at[0]}px`;
      e.style.top = `${at[1]}px`;
      e.style.animationDelay = `${i * 0.12}s`;
      e.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`);
      e.addEventListener('animationend', () => e.remove());
      $('tags').append(e);
    }
  }
  tag(p) {
    let t = this.tags.get(p);
    if (!t) {
      t = el('div', 'tag');
      t.append(el('em'), el('span'));
      $('tags').append(t);
      this.tags.set(p, t);
    }
    return t;
  }
  untag(p) {
    this.tags.get(p)?.remove();
    this.tags.delete(p);
  }
  bubble(p, text) {
    const t = this.tag(p);
    const e = t.firstElementChild;
    set(e, text);
    e.classList.remove('on');
    void e.offsetWidth;
    e.classList.add('on');
    p.bubbleT = performance.now() + 2600;
  }
  /** Somebody wants something of you: a battle, or a dance. */
  ask(p, kind = 'battle') {
    const a = $('ask');
    a.hidden = !p;
    if (!p) return;
    const dance = kind === 'dance';
    a.classList.toggle('sweet', dance);
    set(a.querySelector('b'), p.name);
    set(a.querySelector('p span'), dance ? 'asks you for a dance' : 'calls you out. Battle?');
    const yes = a.querySelector('[data-yes]');
    yes.textContent = dance ? 'Dance' : 'Battle';
    if (LABEL[input.kind].battle) yes.append(el('kbd', '', LABEL[input.kind].battle));
    $('toast').classList.remove('on');
  }
  /** The box with emotes, and who they would be for. */
  emotes(on = $('emotes').hidden) {
    const E = $('emotes');
    E.hidden = !on;
    $('aHype').setAttribute('aria-pressed', on);
    if (!on) return;
    [...E.querySelectorAll('kbd')].forEach((k, i) =>
      set(k, input.kind === 'keys' ? `${i + 1}` : input.kind === 'pad' ? PADS[i] : ''),
    );
    this.meant();
  }
  meant() {
    const p = (this.aimed = this.game.aim());
    const w = $('emotes').querySelector('.who');
    const name = p ? p.name || (p.bar ? 'the bartender' : 'a guest') : '';
    if (w.dataset.name === name && w.firstChild) return;
    w.dataset.name = name;
    w.textContent = '';
    if (name) w.append(document.createTextNode('To '), el('b', '', name));
    else w.append(document.createTextNode('To the whole room'));
  }
  room(net) {
    const { game } = this;
    const t = $('roomTag');
    const others = game ? game.others.size : 0;
    t.hidden = game?.mode === 'solo' || !net.code;
    t.textContent = '';
    if (!t.hidden) {
      t.append(
        icon('people'),
        document.createTextNode(net.connected ? `${others + 1} here` : 'Finding the floor'),
      );
      if (game.mode === 'private') t.append(el('b', '', net.code));
    }
    this.boardT = 0;
  }
  board() {
    const { game } = this;
    const B = $('board');
    B.hidden = !game.others.size;
    if (B.hidden) return;
    const list = [
      { name: save.name || 'You', score: game.score.total, me: 1 },
      ...[...game.others.values()].map((p) => ({ name: p.name, score: p.score })),
    ];
    list.sort((a, b) => b.score - a.score);
    B.textContent = '';
    for (const p of list.slice(0, innerHeight < 480 ? 3 : 6)) {
      const li = el('li', p.me ? 'me' : '');
      li.append(el('span', '', p.name), el('b', '', num(p.score)));
      B.append(li);
    }
  }
  song(s, inside) {
    set($('songName'), s.name);
    set($('songNote'), `${s.style}, ${s.bpm} bpm`);
    set($('homeSong'), `Playing now: ${s.name}`);
    if (inside) {
      const e = $('song');
      e.classList.remove('new');
      void e.offsetWidth;
      e.classList.add('new');
    }
    if (this.sheet === 'menu')
      [...$('records').children].forEach((c, i) => c.setAttribute('aria-current', SONGS[i] === s));
  }
  part() {}
  battle(b, n) {
    const e = $('battle');
    e.hidden = !b;
    $('score').hidden = !!b;
    if (!b) return;
    const [a, m, c] = e.children;
    set(a.querySelector('b'), num(b.pts[0]));
    set(a.querySelector('span'), b.names[0]);
    set(c.querySelector('b'), num(b.pts[1]));
    set(c.querySelector('span'), b.names[1]);
    const who = n.phase === 'turn' ? n.who : -1;
    a.classList.toggle('on', who === 0);
    c.classList.toggle('on', who === 1);
    set(
      m.querySelector('span'),
      n.phase === 'ready'
        ? `Starts in ${Math.ceil(n.left)}`
        : n.phase === 'over'
          ? 'Over'
          : `Round ${n.round + 1}, ${Math.ceil(n.left)} left`,
    );
    m.firstElementChild.style.transform = `scaleX(${n.phase === 'turn' ? n.left / 16 : 1})`;
  }
  result(r) {
    const e = $('result');
    e.textContent = '';
    e.append(
      el(
        'b',
        r.won ? 'won' : '',
        r.tie ? 'A draw' : r.won ? 'You took it' : `${r.names[1 - r.mine]} took it`,
      ),
      el('p', '', `${r.names[0]} ${num(r.pts[0])}, ${r.names[1]} ${num(r.pts[1])}`),
      el('p', 'note', r.won ? '+500 for the win' : 'More tricks, on the beat, never the same one twice'),
    );
    e.hidden = false;
    clearTimeout(this.resT);
    this.resT = setTimeout(() => (e.hidden = true), 5200);
  }

  /* ================================ every frame ================================ */
  frame(game, k) {
    if (game.place !== 'club') return;
    const w = innerWidth;
    /* how the last move was timed, beside you */
    const at0 = game.spot(game.me.x, 1.25, game.me.z);
    if (at0)
      $('grade').style.transform =
        `translate(${Math.min(w - 120, at0[0] + 58).toFixed(0)}px, ${at0[1].toFixed(0)}px)`;
    /* score and hype */
    const s = game.score;
    this.shown = (this.shown || 0) + (s.total - (this.shown || 0)) * 0.2;
    if (s.total - this.shown < 1) this.shown = s.total;
    set($('points'), num(this.shown));
    set($('combo'), s.combo > 1 ? `${s.combo} on the beat` : '');
    const fire = s.onFire(k.count);
    const h = $('hype');
    h.firstElementChild.style.transform = `scaleX(${(s.hype / 100).toFixed(3)})`;
    if (fire !== this.fireWas) {
      this.fireWas = fire;
      document.body.classList.toggle('fire', fire);
      set(h.lastElementChild, fire ? 'On fire' : 'Hype');
    }
    /* which move is on */
    const a = game.me.act;
    for (const c of this.cards || []) {
      const on = a && a.id === c.dataset.id;
      if (on !== c.on) {
        c.on = on;
        c.classList.toggle('on', on);
      }
      const bar = c.lastElementChild;
      const n = on ? MOVE[a.id].n : 0;
      if (on)
        bar.style.transform = `scaleX(${n ? Math.max(0, Math.min(1, 1 - (k.count - a.start) / n)).toFixed(3) : 1})`;
    }
    /* what can be done here */
    const u = game.battle ? null : game.near();
    const U = $('use');
    if ((u?.label || '') !== this.useWas) {
      this.useWas = u?.label || '';
      U.hidden = !u;
      if (u) set(U.lastElementChild, u.label);
    }
    /* a few times a second */
    const now = performance.now();
    if (now > (this.boardT || 0)) {
      this.boardT = now + 700;
      this.board();
      const d = (p) => Math.hypot(p.x - game.me.x, p.z - game.me.z);
      const near = [...game.others.values()].filter((p) => d(p) < 3.4).sort((x, y) => d(x) - d(y))[0] || game.crowd.bodies.filter((p) => d(p) < 3.2).sort((x, y) => d(x) - d(y))[0]; // prettier-ignore
      set(
        $('aBattle').lastElementChild.previousElementSibling,
        near && !game.battle ? `Battle ${near.name}` : 'Battle',
      );
      $('aBattle').disabled = !near || !!game.battle;
      $('aRoutine').disabled = !save.routines[game.slot];
      this.teach();
    }
    if (!$('emotes').hidden) this.meant();
    else this.aimed = null;
    /* names over heads */
    if (this.aimed?.name) this.tag(this.aimed);
    for (const p of game.others.values()) this.tag(p);
    if (game.battle?.bot) this.tag(game.battle.bot);
    for (const [p, t] of this.tags) {
      const real = p !== game.me && (!p.bot || p === game.battle?.bot || p === this.aimed);
      const talk = now < (p.bubbleT || 0);
      if ((!real && !talk) || !p.root.parent) {
        this.untag(p);
        continue;
      }
      const at = p.root.visible || p === game.me ? game.spot(p.x, p.top(), p.z) : null;
      const show = at && at[0] > -80 && at[0] < w + 80;
      t.style.visibility = show ? 'visible' : 'hidden';
      if (show) t.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`;
      set(t.lastElementChild, real ? p.name : '');
      if (!talk) t.firstElementChild.classList.remove('on');
      t.classList.toggle('hot', !!p.fire);
    }
    /* the sound wave in the corner */
    const bars = document.querySelectorAll('#song .eq b');
    bars.forEach((b, i) => {
      const v = [
        k.kick,
        0.25 + 0.5 * Math.abs(Math.sin(k.count * 1.7 + 1)),
        k.snare,
        0.2 + 0.6 * Math.abs(Math.sin(k.count * 2.9)),
      ][i];
      b.style.transform = `scaleY(${Math.max(0.12, Math.min(1, v)).toFixed(2)})`;
    });
  }
  /** The first night: one small tip after another, each until it is done. */
  teach() {
    const L = this.lesson;
    const H = $('hint');
    if (!L || this.game.walkIn > 0) return;
    const { game } = this;
    const k = input.kind;
    const tips = [
      [
        k === 'touch' ? 'Drag on the left to walk about' : k === 'pad' ? 'Walk with the left stick' : 'Walk with W A S D',
        () => Math.hypot(game.me.x - L.x, game.me.z - L.z) > 1.6,
      ],
      [
        k === 'touch' ? 'Tap a move just as the ring closes' : k === 'pad' ? 'Press A, B, X or Y just as the ring closes' : 'Press 1 to 8 just as the ring closes',
        () => (L.done || 0) >= 3,
      ],
      ['Step into the circle in the middle of the floor', () => game.inRing(game.me)],
      [
        k === 'touch' ? 'Open the Power page and throw a Backflip' : k === 'pad' ? 'RB turns the page. Find the Backflip' : 'Press Space for a backflip',
        () => game.me.act?.id === 'backflip',
      ],
      [
        k === 'touch' ? 'The star does your own routine. Change it in the menu, under My moves' : `${LABEL[k].routine} does your own routine. Change it in the menu, under My moves`,
        () => !!game.me.parts,
      ],
    ]; // prettier-ignore
    if (tips[L.i]?.[1]()) {
      L.i++;
      L.since = performance.now();
    }
    // nobody has to: a tip goes away by itself in the end
    if (performance.now() - (L.since ||= performance.now()) > 40000) {
      L.i++;
      L.since = performance.now();
    }
    if (L.i >= tips.length) {
      this.lesson = null;
      save.seen = true;
      persist();
      H.hidden = true;
      return;
    }
    H.hidden = !!game.battle || !$('result').hidden || $('toast').classList.contains('on');
    set(H, tips[L.i][0]);
  }
}
