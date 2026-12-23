// Everything flat that lies over the fight: how hurt everybody is, falls left, the clock, names, who is outside the
// picture, combos. Written only when it changes; whatever follows the picture is moved with transforms.
import { FIGHTERS, modeOf } from './rules.js';
import { TEAM } from './looks.js';

export const $ = (id) => document.getElementById(id);
export function h(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}
export const face = (who, sack) => `img/who/${sack ? 'sack' : FIGHTERS[who % FIGHTERS.length].id}.webp`;
export const pic = (src, cls, alt = '') => Object.assign(h('img', cls), { src, alt, draggable: false });
export const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`;
};
export const nth = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); // prettier-ignore
let toastT = 0;
export function toast(text, ms = 2600) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => $('toast').classList.remove('on'), ms);
}
/** Writes text or a style only when it is new. */
const last = new WeakMap();
function put(e, key, v) {
  let m = last.get(e);
  if (!m) last.set(e, (m = {}));
  if (m[key] === v) return;
  m[key] = v;
  if (key === 'text') e.textContent = v;
  else if (key === 'hidden') e.hidden = v;
  else if (key[0] === '.') e.classList.toggle(key.slice(1), v);
  else e.style.setProperty(key, v);
}
function again(e, cls) {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}
/** From cream over orange to deep red, the more it hurts. */
const heat = (d) => {
  const k = Math.min(1, d / 170);
  return k < 0.5 ? `hsl(${44 - 22 * (k * 2)} ${50 + 45 * k * 2}% ${90 - 28 * k * 2}%)` : `hsl(${22 - 18 * (k * 2 - 1)} 92% ${62 - 10 * (k * 2 - 1)}%)`; // prettier-ignore
};

export class Hud {
  constructor(input) {
    this.input = input;
    this.o = { x: 0, y: 0 };
    this.M = [];
    this.tags = [];
    this.out = [];
  }
  start(game) {
    this.g = game;
    const id = game.mode.id;
    document.body.dataset.mode = id;
    this.M = game.P.map((p) => {
      const n = h('b', 'n', '0');
      const pips = h('span', 'pips');
      const e = h(
        'div',
        'meter',
        pic(face(p.who, p.sack), 'face'),
        h('span', 'who', p.name),
        n,
        pips,
        h('i', 'seal'),
      );
      e.style.setProperty('--c', p.color);
      return { e, n, pips, who: e.children[1], img: e.firstChild };
    });
    // the clock stands between them
    const L = this.M.map((m) => m.e);
    L.splice(Math.ceil(L.length / 2), 0, $('clock'));
    $('meters').replaceChildren(...L);
    put($('clock'), 'hidden', !game.mode.secs);
    put($('clock'), '.hurry', false);
    this.tags = game.P.map((p) => {
      const e = h('div', 'tag', h('span', '', p.name), h('i'));
      e.style.setProperty('--c', p.color);
      e.hidden = true;
      return e;
    });
    $('tags').replaceChildren(...this.tags);
    this.out = game.P.map((p) => {
      const e = h('div', 'bubble', h('i'), pic(face(p.who, p.sack), ''));
      e.style.setProperty('--c', p.color);
      e.hidden = true;
      return e;
    });
    $('bubbles').replaceChildren(...this.out);
    $('hud').hidden = false;
    $('big').className = $('note').className = '';
    $('combo').className = '';
    put($('gone'), 'hidden', true);
    $('yard').hidden = id !== 'yard';
    this.seats();
  }
  stop() {
    $('hud').hidden = true;
    this.g = null;
  }
  /** Names, faces, falls left. */
  seats() {
    const g = this.g;
    if (!g) return;
    const rush = !g.mode.falls;
    g.P.forEach((p, i) => {
      const m = this.M[i];
      if (!m) return;
      put(m.who, 'text', p === g.me ? 'You' : p.name);
      const f = face(p.who, p.sack);
      if (!m.img.src.endsWith(f)) {
        m.img.src = f;
        this.out[i].lastChild.src = f;
      }
      this.tags[i].firstChild.textContent = p === g.me ? 'You' : p.name;
      put(m.e, '.me', p === g.me);
      put(m.e, '.gone', p.out);
      const n = rush ? `${p.kos - p.fell}` : `f${p.falls}`;
      if (m.f === n) return;
      m.f = n;
      if (g.mode.id === 'yard') m.pips.replaceChildren();
      else if (rush) m.pips.replaceChildren(h('b', '', String(p.kos - p.fell)));
      else m.pips.replaceChildren(...Array.from({ length: Math.max(p.falls, 0) }, () => h('i')));
    });
  }
  big(text, small = '', cls = '') {
    const e = $('big');
    e.replaceChildren(h('b', '', text), small && h('small', '', small));
    e.className = cls;
    again(e, 'on');
  }
  note(text, ms = 2200) {
    const e = $('note');
    e.textContent = text;
    e.classList.add('on');
    clearTimeout(this.noteT);
    this.noteT = setTimeout(() => e.classList.remove('on'), ms);
  }
  hurt(p) {
    const m = this.M[p.seat];
    if (!m) return;
    again(m.n, 'hit');
  }
  combo(n, d) {
    const e = $('combo');
    e.replaceChildren(h('b', '', String(n)), h('span', '', `hits, ${Math.round(d)} hurt`));
    again(e, 'on');
  }
  /** Once a frame. */
  frame() {
    const g = this.g;
    if (!g) return;
    const o = this.o;
    const W = innerWidth;
    const H = innerHeight;
    if (g.mode.secs) {
      put($('clock'), 'text', clock(g.left));
      put($('clock'), '.hurry', g.hurry);
    }
    g.P.forEach((p, i) => {
      const m = this.M[i];
      const d = Math.round(p.d);
      put(m.n, 'text', p.out ? 'out' : String(d));
      put(m.n, 'color', p.out ? '' : heat(d));
      put(m.e, '.seal', !!p.stamp);
      put(m.e, '.back', p.dead && !p.out);
      const t = this.tags[i];
      const b = this.out[i];
      const here = !p.dead && !p.out;
      if (!here) {
        put(t, 'hidden', true);
        put(b, 'hidden', true);
        return;
      }
      g.screen(p.v.x, p.v.y + 0.9, o);
      const r = 6;
      const off = o.x < -r || o.x > W + r || o.y < -r || o.y > H + r;
      put(b, 'hidden', !off);
      put(t, 'hidden', off || g.state === 'end');
      if (off) {
        const q = W < 600 ? 30 : 38;
        const x = Math.max(q, Math.min(W - q, o.x));
        const y = Math.max(q + 74, Math.min(H - q, o.y));
        b.style.transform = `translate(${x}px, ${y}px)`;
        put(b.firstChild, 'rotate', `${Math.round((Math.atan2(o.y - y, o.x - x) * 180) / Math.PI)}deg`);
      } else {
        g.screen(p.v.x, p.v.y + 2.05, o);
        t.style.transform = `translate(${Math.round(o.x * 2) / 2}px, ${Math.round(o.y * 2) / 2}px)`;
      }
    });
  }
}
/** The table of a match for the results. */
export function table(L, modeId, meSeat, sacks) {
  const mode = modeOf(modeId);
  const row = (p, i) => {
    const e = h('li', p.seat === meSeat ? 'me' : '', h('span', 'n', String(i + 1)), pic(face(p.who, sacks?.has(p.seat)), 'face'), h('b', '', p.name), h('span', 'k', String(p.kos)), h('span', 'd', String(p.fell)), h('span', 'p', String(p.dealt))); // prettier-ignore
    if (mode.teams) e.style.setProperty('--c', TEAM[p.team]);
    return e;
  };
  const head = h('li', 'head', h('span', 'n'), h('span'), h('b'), h('span', 'k', 'Sent off'), h('span', 'd', 'Falls'), h('span', 'p', 'Hurt done')); // prettier-ignore
  return [head, ...L.map(row)];
}
