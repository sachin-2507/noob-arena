// Everything flat that lies over the game: health, steam, guns, names, who got whom, the little map, the crosshair.
// Written only when it changes; whatever follows the picture is moved with transforms.
import { GUNS, GUN, MODES, WHO, VEST, TNT } from './rules.js';
import { TEAM } from './looks.js';

export const $ = (id) => document.getElementById(id);
export function h(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}
export const face = (who) => `img/who/${who >= 100 ? 'bandit' : WHO[who % WHO.length].id}.webp`;
export const gunPic = (i) => `img/guns/${GUNS[i].id}.webp`;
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
  else if (key === 'src') e.src = v;
  else if (key[0] === '.') e.classList.toggle(key.slice(1), v);
  else e.style.setProperty(key, v);
}

export class Hud {
  constructor(input) {
    this.input = input;
    this.tags = [];
    this.nums = Array.from({ length: 10 }, () => $('nums').appendChild(h('b')));
    this.numI = 0;
    this.arcs = Array.from({ length: 4 }, () => $('arcs').appendChild(h('i')));
    this.arcI = 0;
    this.ptr = Array.from({ length: 8 }, () => {
      const e = $('ptrs').appendChild(h('div', 'ptr', h('i'), h('span')));
      e.hidden = true;
      return e;
    });
    this.o = { x: 0, y: 0 };
    this.mctx = $('mini').getContext('2d');
    this.spread = 0;
    this.miniT = 0;
  }
  start(game) {
    this.g = game;
    $('tags').replaceChildren();
    $('feed').replaceChildren();
    this.tags = game.P.map((p) => {
      const e = h('div', 'tag', h('span', '', p.name), h('i', 'bar', h('u')));
      e.style.setProperty('--c', p.color);
      e.hidden = true;
      $('tags').append(e);
      return e;
    });
    const id = game.mode.id;
    document.body.dataset.mode = id;
    const team = game.mode.teams && id !== 'holdout';
    $('sTeams').hidden = !team;
    $('sSolo').hidden = team;
    $('sWave').hidden = id !== 'holdout';
    $('sRank').hidden = id !== 'shootout';
    for (const [i, k] of ['sA', 'sB'].entries()) $(k).style.setProperty('--c', TEAM[i]);
    $('hud').hidden = false;
    $('big').className = $('note').className = '';
    $('take').hidden = true;
    $('board').hidden = true;
    const m = $('mini');
    m.width = game.mini.width;
    m.height = game.mini.height;
    this.scores();
    this.seats();
  }
  stop() {
    $('hud').hidden = true;
    this.g = null;
  }
  seats() {
    this.g?.P.forEach((p, i) => {
      this.tags[i].firstChild.textContent = p.name;
      this.tags[i].style.setProperty('--c', p.color);
    });
  }
  big(text, small = '', cls = '') {
    const e = $('big');
    e.replaceChildren(h('b', '', text), small && h('small', '', small));
    e.className = '';
    void e.offsetWidth;
    e.className = 'on ' + cls;
  }
  note(text, ms = 2200) {
    const e = $('note');
    e.textContent = text;
    e.classList.add('on');
    clearTimeout(this.noteT);
    this.noteT = setTimeout(() => e.classList.remove('on'), ms);
  }
  feed(by, g, head, p, me) {
    const F = $('feed');
    const name = (q) => {
      const s = h('span', q === me ? 'me' : '', q.name);
      s.style.setProperty('--c', q.color);
      return s;
    };
    const tool = g === 98 || g >= 11 ? h('em', '', 'dynamite') : pic(gunPic(g), 'gun', GUNS[g].name);
    const e = h(
      'li',
      by === me || p === me ? 'mine' : '',
      by && name(by),
      tool,
      head ? h('em', 'hd', 'head') : null,
      name(p),
    );
    F.prepend(e);
    while (F.children.length > 5) F.lastChild.remove();
    setTimeout(() => e.classList.add('off'), 4600);
    setTimeout(() => e.remove(), 5100);
  }
  /** A number jumping off somebody who was hit. */
  number(d, head, p) {
    const now = performance.now();
    // hits close together on the same one add up
    if (this.num && this.num.p === p && now - this.num.t < 380) {
      this.num.d += d;
      this.num.t = now;
      this.num.e.textContent = Math.round(this.num.d);
      this.num.e.classList.toggle('hd', !!head);
      return this.hitMark(head);
    }
    const e = this.nums[(this.numI = (this.numI + 1) % this.nums.length)];
    const o = this.g.screen(p.v.x, p.v.y + 2.1, this.o);
    e.textContent = Math.round(d);
    e.style.left = `${o.x + (Math.random() - 0.5) * 24}px`;
    e.style.top = `${o.y}px`;
    e.className = '';
    void e.offsetWidth;
    e.className = head ? 'on hd' : 'on';
    this.num = { p, t: now, d, e };
    this.hitMark(head);
  }
  hitMark(head) {
    const m = $('cross');
    m.classList.remove('hit', 'head');
    void m.offsetWidth;
    m.classList.add('hit');
    if (head) m.classList.add('head');
  }
  hurt(d, a) {
    const v = $('red');
    v.style.setProperty('--k', Math.min(1, 0.35 + d / 60));
    v.classList.remove('on');
    void v.offsetWidth;
    v.classList.add('on');
    if (a === null) return;
    const e = this.arcs[(this.arcI = (this.arcI + 1) % 4)];
    e.style.transform = `rotate(${90 - (a * 180) / Math.PI}deg)`;
    e.className = '';
    void e.offsetWidth;
    e.className = 'on';
  }
  shot(G) {
    this.spread = Math.min(1, this.spread + 0.2 + G.kick * 0.16);
  }
  scores() {
    const g = this.g;
    if (!g) return;
    const id = g.mode.id;
    if (id === 'shootout') {
      const L = [...g.P].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      const me = g.me;
      put($('sMain'), 'text', `${me ? me.kills : L[0].kills} / ${g.mode.goal}`);
      put($('sRank'), 'text', me ? nth(L.indexOf(me) + 1) : L[0].name);
    } else if (id === 'holdout') {
      const up = g.P.filter((p) => p.team === 1 && !p.dead && !p.out).length;
      put($('sMain'), 'text', g.wave ? `Wave ${g.wave}` : 'Get ready');
      put(
        $('sWave'),
        'text',
        `${g.lives} ${g.lives === 1 ? 'life' : 'lives'} left${up ? `, ${up} near` : ''}`,
      );
    } else {
      put($('sA'), 'text', g.points[0]);
      put($('sB'), 'text', g.points[1]);
      const t = g.me?.team;
      put($('sA'), '.us', t === 0);
      put($('sB'), '.us', t === 1);
    }
    if (!$('board').hidden) this.board();
  }
  board(on) {
    const g = this.g;
    if (on !== undefined) $('board').hidden = !on;
    if (!g || $('board').hidden) return;
    $('board').replaceChildren(...table(g.P.filter((p) => g.mode.id !== 'holdout' || p.team === 0), g.mode, g.points, g.meSeat)); // prettier-ignore
  }
  /** Once a frame. */
  frame(dt) {
    const g = this.g;
    if (!g) return;
    const me = g.me;
    const o = this.o;
    /* mine */
    if (me) {
      const k = me.k;
      const gun = k.guns[k.cur];
      const G = GUNS[gun.g];
      put($('hp'), '--v', (Math.round((me.dead ? 0 : me.hp / 100) * 100) / 100).toString());
      put($('hpN'), 'text', String(me.dead ? 0 : Math.ceil(me.hp)));
      put($('hp'), '.low', me.hp < 34);
      put($('red'), '.low', !me.dead && me.hp < 34);
      put($('vest'), '--v', (Math.round((me.vest / VEST) * 100) / 100).toString());
      put($('fuel'), '--v', (Math.round(me.b.fuel) / 100).toString());
      put($('fuel'), '.dry', !!me.b.dry);
      put($('fuel'), '.big', me.b.tank > 0);
      const six = gun.g === GUN.sixgun;
      put($('mag'), 'text', String(gun.mag));
      put($('spare'), 'text', six ? '∞' : String(gun.spare));
      put($('ammo'), '.low', gun.mag <= G.mag * 0.25);
      put($('gunName'), 'text', G.name);
      put($('load'), '--v', (k.load >= 0 ? Math.round(k.load * 50) / 50 : 0).toString());
      put($('ammo'), '.loading', k.load >= 0);
      for (const id of ['gunNow', 'tSwapPic']) {
        const i = id === 'gunNow' ? k.cur : k.guns.length > 1 ? 1 - k.cur : k.cur;
        put($(id), 'src', gunPic(k.guns[i].g));
      }
      put($('gunAlt'), 'hidden', k.guns.length < 2);
      if (k.guns.length > 1) put($('gunAlt'), 'src', gunPic(k.guns[1 - k.cur].g));
      put($('tSwap'), '.none', k.guns.length < 2);
      for (const e of [$('tntN'), $('tTntN')]) put(e, 'text', String(k.tnt));
      put($('tTnt'), '.none', !k.tnt);
      const it = g.offer >= 0 && !me.dead ? g.items[g.offer] : null;
      const show = !!(it && it.what !== null && it.what < 100);
      put($('take'), 'hidden', !show);
      if (show) {
        put($('takeT'), 'text', GUNS[it.what].name);
        put($('takeP'), 'src', gunPic(it.what));
      }
      /* the crosshair */
      this.spread = Math.max(0, this.spread - dt * 3.4);
      const c = $('cross');
      const on = g.state === 'play' && !me.dead;
      put(c, 'hidden', !on);
      if (on) {
        if (this.input.kind === 'keys') {
          o.x = (this.input.mouse.x * 0.5 + 0.5) * innerWidth;
          o.y = (-this.input.mouse.y * 0.5 + 0.5) * innerHeight;
        } else
          g.screen(
            me.v.x + Math.cos(me.b.a) * 6.5,
            me.v.y + 1.22 - 0.5 * me.b.duck + Math.sin(me.b.a) * 6.5,
            o,
          );
        c.style.transform = `translate(${o.x}px, ${o.y}px)`;
        put(c, '--s', `${Math.round(6 + this.spread * 13 + G.spread * 40)}px`);
      }
    }
    put($('clock'), 'text', g.mode.secs ? clock(g.left) : clock(g.clock));
    put($('clock'), '.hurry', !!g.hurry);
    if (g.mode.id === 'holdout') this.scores();
    /* names and small bars over the others */
    let far = 0;
    const W = innerWidth;
    const H = innerHeight;
    const point = (x, y, color, text) => {
      if (far >= this.ptr.length) return;
      g.screen(x, y, o);
      const m = 30;
      if (o.x > m && o.x < W - m && o.y > m && o.y < H - m) return;
      const e = this.ptr[far++];
      const cx = W / 2;
      const cy = H / 2;
      const dx = o.x - cx;
      const dy = o.y - cy;
      const pad = 26 + (W < 500 ? 0 : 10);
      const k = Math.min((cx - pad) / Math.abs(dx || 1), (cy - pad - 44) / Math.abs(dy || 1));
      put(e, 'hidden', false);
      e.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px)`;
      put(e.firstChild, 'transform', `rotate(${Math.round((Math.atan2(dy, dx) * 180) / Math.PI)}deg)`);
      put(e, '--c', color);
      put(e.lastChild, 'text', text);
    };
    const few =
      g.mode.id === 'holdout' ? g.P.filter((p) => p.team === 1 && !p.dead && !p.out).length <= 3 : false;
    g.P.forEach((p, i) => {
      const e = this.tags[i];
      const mate = me && p !== me && g.friendly(me.seat, p.seat);
      const vis = !p.dead && !p.out && p !== me && p.act.wrap.visible;
      if (vis) {
        g.screen(p.v.x, p.v.y + 2.15 - 0.6 * p.b.duck, o);
        const here = o.x > -40 && o.x < W + 40 && o.y > -10 && o.y < H + 30;
        put(e, 'hidden', !here);
        if (here) {
          e.style.transform = `translate(${Math.round(o.x * 2) / 2}px, ${Math.round(o.y * 2) / 2}px)`;
          put(e.lastChild, 'hidden', !(mate || g.t - p.hurtT < 4) || g.t < 1);
          put(e.lastChild.firstChild, '--v', (Math.round((p.hp / (p.top || 100)) * 25) / 25).toString());
        } else if (few && p.team === 1) point(p.v.x, p.v.y + 1, p.color, '');
      } else put(e, 'hidden', true);
    });
    if (g.gold) {
      const c = g.P[g.gold.by];
      if (c !== me || !me) point(c ? c.v.x : g.gold.x, (c ? c.v.y : g.gold.y) + 1, '#f2b234', 'gold');
      else point(g.M.home[me.team].x, g.M.home[me.team].y + 1.5, TEAM[me.team], 'home');
    }
    for (let i = far; i < this.ptr.length; i++) put(this.ptr[i], 'hidden', true);
    this.miniT -= dt;
    if (this.miniT < 0) {
      this.miniT = 0.09;
      this.small();
    }
  }
  small() {
    const g = this.g;
    const c = this.mctx;
    const m = $('mini');
    const S = g.miniS;
    c.clearRect(0, 0, m.width, m.height);
    c.drawImage(g.mini, 0, 0);
    const dot = (x, y, r, col, ring) => {
      c.beginPath();
      c.arc(x * S, m.height - (y + 0.9) * S, r, 0, 7);
      c.fillStyle = col;
      c.fill();
      if (ring) {
        c.lineWidth = 2.5;
        c.strokeStyle = ring;
        c.stroke();
      }
    };
    const me = g.me;
    if (g.gold) {
      g.M.home.forEach((q, i) => (c.fillStyle = TEAM[i], c.fillRect(q.x * S - 6, m.height - q.y * S - 10, 12, 10))); // prettier-ignore
      const b = g.P[g.gold.by];
      dot(b ? b.v.x : g.gold.x, (b ? b.v.y : g.gold.y) + 1, 6, '#ffc53d', '#3a1d0c');
    }
    for (const p of g.P) {
      if (p.dead || p.out || p === me) continue;
      // foes show up when they are near or have just fired
      const mate = me && g.friendly(me.seat, p.seat);
      if (
        !mate &&
        me &&
        !me.dead &&
        Math.hypot(p.v.x - me.v.x, p.v.y - me.v.y) > 24 &&
        g.mode.id !== 'holdout'
      )
        continue;
      dot(p.v.x, p.v.y, 4.5, mate || g.mode.teams ? p.color : '#ff5a3c', '#2a130a');
    }
    if (me && !me.dead) dot(me.v.x, me.v.y, 6, '#fff', '#2a130a');
  }
}
/** The table of a match: rows for the board and the results. */
export function table(L, mode, points, meSeat) {
  const S = [...L].sort((a, b) => (mode.id === 'shootout' ? b.kills - a.kills || a.deaths - b.deaths : b.pts - a.pts || b.kills - a.kills)); // prettier-ignore
  const row = (p, i) => {
    const e = h(
      'li',
      p.seat === meSeat ? 'me' : '',
      h('span', 'n', String(i + 1)),
      pic(face(p.who), 'face'),
      h('b', '', p.name),
      h('span', 'k', String(p.kills)),
      h('span', 'd', String(p.deaths)),
      h('span', 'p', String(p.pts)),
    );
    if (mode.teams && mode.id !== 'holdout') e.style.setProperty('--c', TEAM[p.team]);
    return e;
  };
  const head = h('li', 'head', h('span', 'n'), h('span'), h('b', '', ''), h('span', 'k', 'Downs'), h('span', 'd', 'Falls'), h('span', 'p', 'Points')); // prettier-ignore
  if (!mode.teams || mode.id === 'holdout') return [head, ...S.map(row)];
  const out = [head];
  for (const t of points[1] > points[0] ? [1, 0] : [0, 1]) {
    const e = h('li', 'team', h('b', '', t ? 'Blue posse' : 'Red posse'), h('span', 'p', String(points[t])));
    e.style.setProperty('--c', TEAM[t]);
    out.push(e, ...S.filter((p) => p.team === t).map(row));
  }
  return out;
}
export { MODES, TNT };
