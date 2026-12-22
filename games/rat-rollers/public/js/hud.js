// What you see over the game while rolling, and small helpers for the page.
import { RATS } from './looks.js';
import { DASH_CD } from './sim.js';
import { TEASE_CD } from './tease.js';

export const $ = (id) => document.getElementById(id);
export const face = (i) => `img/rats/${RATS[i]?.id || 'pip'}.webp`;
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter((x) => x !== null && x !== undefined));
  return e;
}
export const clock = (s, d = 2) => {
  if (!Number.isFinite(s)) return '';
  const p = 10 ** d;
  const n = Math.max(0, Math.floor(s * p + 1e-6)),
    m = Math.floor(n / (60 * p));
  return `${m}:${((n - m * 60 * p) / p).toFixed(d).padStart(d ? 3 + d : 2, '0')}`;
};
export const nth = (n) =>
  n % 10 === 1 && n % 100 !== 11
    ? 'st'
    : n % 10 === 2 && n % 100 !== 12
      ? 'nd'
      : n % 10 === 3 && n % 100 !== 13
        ? 'rd'
        : 'th';

const text = (e, v) => {
  if (e.textContent !== v) e.textContent = v;
};

let toastT;
export function toast(msg, ms = 2600) {
  const e = $('toast');
  e.textContent = msg;
  e.classList.add('in');
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove('in'), ms);
}

export class Hud {
  constructor(input) {
    this.input = input;
    const st = $('stick');
    input.knob = () => {
      const s = input.stick,
        on = s.id !== null;
      st.classList.toggle('on', on);
      const r = input.reach();
      if (on) st.style.transform = `translate(${s.ox}px, ${s.oy}px)`;
      else this.restStick();
      st.firstElementChild.style.transform = on ? `translate(${s.x * r}px, ${s.y * r}px)` : '';
    };
    input.button($('tJump'), 'jump');
    input.button($('tDash'), 'dash');
    input.button($('tBleh'), 'bleh');
    addEventListener('resize', () => input.stick.id === null && this.restStick());
    this.restStick();
  }
  restStick() {
    $('stick').style.transform = `translate(${Math.max(92, innerWidth * 0.12)}px, ${innerHeight - 100}px)`;
  }

  start(round, o = {}) {
    this.round = round;
    this.o = o;
    const k = round.kind;
    $('hud').hidden = false;
    $('clock').hidden = k === 'drop';
    $('track').hidden = k === 'drop' || k === 'endless';
    $('cheese').hidden = k !== 'level';
    $('place').hidden = !(k === 'race' || k === 'drop' || k === 'endless');
    $('watch').hidden = true;
    text($('best'), o.best || '');
    text($('cheeseN'), '0');
    text($('cheeseOf'), `/${round.course.cheese.length}`);
    $('note').classList.remove('in');
    $('big').className = '';
    text($('big'), '');
    this.end = round.course.end?.s || round.course.len;
    $('flags').replaceChildren(
      ...(k === 'drop'
        ? []
        : round.course.cps.slice(1).map((c) => h('i', { style: `left:${(c.s / this.end) * 100}%` }))),
    );
    this.runners = [];
    if (k === 'race' || k === 'level')
      this.runners = round.racers.map((c) => {
        const e = h('img', { src: face(c.rat), alt: '' });
        if (c.me) e.classList.add('me');
        return e;
      });
    $('runners').replaceChildren(...this.runners);
    this.tags = round.racers.map((c) => {
      const e = h('div', {}, c.me ? '' : c.name);
      e.style.visibility = 'hidden';
      if (c.me) e.style.background = 'none';
      return e;
    });
    $('tags').replaceChildren(...this.tags);
    this.slow = 0;
    this.home = null;
  }
  stop() {
    $('hud').hidden = true;
    $('fade').style.opacity = 0;
    this.round = null;
    clearTimeout(this.noteT);
  }
  big(s) {
    const e = $('big');
    e.className = '';
    text(e, s);
    void e.offsetWidth;
    e.className = 'in';
  }
  /** parts: text, or [class, text] */
  note(ms, ...parts) {
    const e = $('note');
    e.replaceChildren(...parts.map((p) => (Array.isArray(p) ? h('span', { class: p[0] }, p[1]) : p)));
    e.classList.add('in');
    clearTimeout(this.noteT);
    this.noteT = setTimeout(() => e.classList.remove('in'), ms);
  }
  tip(show) {
    const e = $('tip');
    if (!show) {
      e.hidden = true;
      return;
    }
    const K = (s) => h('kbd', {}, s);
    const m = this.input.mode;
    e.replaceChildren(
      ...(m === 'phone'
        ? ['Roll with your left thumb. Jump, dash and stick your tongue out with your right.']
        : m === 'pad'
          ? [K('Left stick'), ' roll  ', K('A'), ' jump  ', K('X'), ' dash  ', K('B'), ' blehh!']
          : [
              K('W A S D'),
              ' roll  ',
              K('Space'),
              ' jump  ',
              K('Shift'),
              ' dash  ',
              K('E'),
              ' blehh!  ',
              K('R'),
              ' last checkpoint',
            ]),
    );
    e.hidden = false;
  }
  cheese(n) {
    text($('cheeseN'), String(n));
    const c = $('cheese');
    c.classList.remove('hit');
    void c.offsetWidth;
    c.classList.add('hit');
  }
  emote(seat, e) {
    const i = this.round?.racers.findIndex((c) => c.seat === seat) ?? -1;
    const tag = this.tags?.[i];
    if (!tag) return;
    tag.querySelector('em')?.remove();
    const q = h('em', {}, e);
    tag.append(q);
    setTimeout(() => q.remove(), 2000);
  }

  frame(dt) {
    const R = this.round;
    if (!R) return;
    const me = R.me?.r;
    $('fade').style.opacity = R.fade.toFixed(2);
    const p = R.stage.peep.show;
    R.racers.forEach((c, i) => {
      const e = this.tags[i],
        t = R.tag(c);
      // (no names over the close-up)
      if (!t || (p && Math.hypot(t.x - p.x, t.y - 10 - p.y) < p.r + 26)) {
        if (e.style.visibility !== 'hidden') e.style.visibility = 'hidden';
        return;
      }
      e.style.visibility = 'visible';
      if (c.bleh && !c.me && e.bleh !== c.bleh) this.emote(c.seat, '\u{1F61D}');
      e.bleh = c.bleh;
      const s = Math.max(0.62, Math.min(1.1, 7 / t.d));
      e.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px) translate(-50%, -100%) scale(${s.toFixed(2)})`;
    });
    const cd = me ? Math.max(0, me.dashCd / DASH_CD) : 0;
    $('tDash').lastElementChild.style.transform = `scaleY(${cd.toFixed(2)})`;
    if (me) $('tBleh').lastElementChild.style.transform = `scaleY(${(R.me.blehCd / TEASE_CD).toFixed(2)})`;
    const word = $('blehh');
    word.hidden = !p;
    if (p) {
      text(word, p.cross ? 'Grrr!' : 'Blehh!');
      word.style.transform = `translate(${p.x}px, ${p.y + p.r}px) translate(-50%, -62%) rotate(${(p.cross ? 5 : -7) + p.turn * 60}deg) scale(${(p.size * Math.max(0.2, p.flip)).toFixed(3)})`;
      word.style.fontSize = `${(p.r * 0.42).toFixed(1)}px`;
    }
    const bar = $('dashBar');
    bar.classList.toggle('on', cd > 0 && this.input.mode !== 'phone');
    bar.firstElementChild.style.transform = `scaleX(${(1 - cd).toFixed(2)})`;
    this.runners.forEach((e, i) => {
      e.style.left = `${Math.max(0, Math.min(1, R.racers[i].r.s / this.end)) * 100}%`;
    });
    if (R.kind === 'endless') text($('time'), `${Math.max(0, Math.floor(me.s))} m`);
    else text($('time'), clock(me?.done ? me.time : Math.max(0, R.T), 1));
    const home = !!me && (me.done || me.st === 'out');
    if (home !== this.home) document.body.toggleAttribute('data-home', (this.home = home));
    if ((this.slow -= dt) > 0) return;
    this.slow = 0.15;
    if (R.kind === 'race') {
      const n = R.order().indexOf(R.me) + 1;
      text($('placeN'), String(n));
      text($('placeTh'), nth(n));
    } else if (R.kind === 'drop') {
      const n = R.racers.filter((c) => c.r.st !== 'out').length;
      text($('placeN'), String(n));
      text($('placeTh'), n === 1 ? 'rat left' : 'rats left');
    } else if (R.kind === 'endless') {
      text($('placeN'), String(R.lives));
      text($('placeTh'), R.lives === 1 ? 'life' : 'lives');
    }
    if (me && R.kind !== 'drop')
      [...$('flags').children].forEach((e, i) => e.classList.toggle('on', me.cp > i));
  }
}
