/* Lobby page: the picked game is a big banner with PLAY on top; under it Continue playing, the filters and
   every game in a grid. Pick with a tap, the arrow keys or a controller; pick the same game again to start
   it. "How to play" opens its description. Also: sharing, install prompts, "played X ago" and offline support. */

const ICON = {
  players:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.6"/><path d="M3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M15 14.4c2.6-.3 4.8 1.1 5.6 4.1"/></svg>',
  online:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></svg>',
  phone:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  pad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M7 8h10a5 5 0 0 1 4.6 7l-.8 2a2.6 2.6 0 0 1-4.3.8L14.6 16H9.4l-1.9 1.8a2.6 2.6 0 0 1-4.3-.8l-.8-2A5 5 0 0 1 7 8z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="16" cy="12" r=".6" fill="currentColor"/></svg>',
  kb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/></svg>',
};
const DEVICE = { phone: 'Phone & tablet', pad: 'Controller', kb: 'Keyboard & mouse' };
const PLAY =
  '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10.2-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z"/></svg>';
const SHARE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/></svg>';
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  },
};

/** When each game was last opened ({ id: time }); anything damaged in the save is skipped. */
function loadLast() {
  const j = store.get('lobby-last', {});
  const out = {};
  if (j && typeof j === 'object' && !Array.isArray(j))
    for (const g of GAMES) if (Number.isFinite(j[g.id]) && j[g.id] > 0) out[g.id] = j[g.id];
  return out;
}
let last = loadLast();
/* The player's own record in the games that keep one, read from that game's save on this device and shown on
   the picked game's art. Every field is checked, so a missing, old or damaged save just shows nothing. */
const pos = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
const RECORD = {
  'apex-circuit': [
    'apex-circuit-save',
    (j) => pos(j.races) && `${plural(pos(j.races), 'race')} · ${plural(pos(j.wins), 'win')}`,
  ],
  'knee-down': [
    'knee-down-save',
    (j) =>
      pos(j.stats?.races) && `${plural(pos(j.stats.races), 'race')} · ${plural(pos(j.stats.wins), 'win')}`,
  ],
  'hill-bomb': [
    'hill-bomb-save',
    (j) => pos(j.runs) && `${plural(pos(j.runs), 'run')} · ${plural(pos(j.points), 'pt')}`,
  ],
  'trade-blows': [
    'trade-blows-save',
    (j) =>
      j.stats &&
      pos(j.stats.games) &&
      `${plural(pos(j.stats.wins), 'win')} · ${plural(pos(j.stats.kos), 'knock-off')}`,
  ],
  'rocket-rustlers': [
    'rocket-rustlers-save',
    (j) =>
      j.stats &&
      pos(j.stats.games) &&
      `${plural(pos(j.stats.wins), 'win')} · ${plural(pos(j.stats.kills), 'takedown')}`,
  ],
  'dead-sprint': [
    'dead-sprint-save',
    (j) =>
      j.stats &&
      pos(j.stats.runs) &&
      `${plural(pos(j.stats.escapes), 'escape')} · ${plural(pos(j.stats.kills), 'kill')}`,
  ],
  'cypher-club': [
    'cypher-club-save',
    (j) =>
      j.stats &&
      pos(j.stats.nights) &&
      `${plural(pos(j.stats.nights), 'night')} · best ${plural(pos(j.stats.best), 'pt')}`,
  ],
  'rat-rollers': [
    'rat-rollers-save',
    (j) => {
      let n = 0;
      if (j.levels && typeof j.levels === 'object')
        for (const l of Object.values(j.levels)) {
          const v = pos(l && l.stars); // one bit for each star
          n += (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1);
        }
      return n && `${n} ★ earned`;
    },
  ],
  'chameleon-hide': [
    'chameleon-hide-save',
    (j) =>
      j.stats && pos(j.stats.rounds) && `${plural(pos(j.stats.wins), 'win')} · ${pos(j.stats.catches)} found`,
  ],
  'rail-rush': [
    'rail-rush-save-v1',
    (j) => pos(j.bestScore) && `Best ${plural(pos(j.bestScore), 'pt')} · ${pos(j.bestDist)} m`,
  ],
  'jet-rush': [
    'jet-rush-save',
    (j) =>
      j.stats &&
      pos(j.stats.races) &&
      `${plural(pos(j.stats.races), 'race')} · ${plural(pos(j.stats.wins), 'win')}`,
  ],
  'saddle-smash': [
    'saddle-smash',
    (j) => pos(j.races) && `${plural(pos(j.races), 'race')} · ${plural(pos(j.wins), 'win')}`,
  ],
  'squad-surge': [
    'squad-surge/v1',
    (j) => {
      let n = 0;
      if (j.stars && typeof j.stars === 'object')
        for (const v of Object.values(j.stars)) n += Math.min(3, pos(v));
      return n && `${n} ★ earned`;
    },
  ],
  sudoku: [
    'sudoku-save',
    (j) => {
      let n = 0;
      if (j.stats && typeof j.stats === 'object')
        for (const st of Object.values(j.stats)) n += pos(st && st.won);
      return n && `${plural(n, 'puzzle')} solved`;
    },
  ],
  pool: [
    'pool-save',
    (j) => {
      let w = 0;
      if (j.stats && typeof j.stats === 'object')
        for (const st of Object.values(j.stats)) w += pos(st && st.w);
      return w && `${plural(w, 'win')}`;
    },
  ],
  carrom: [
    'carrom-save',
    (j) => {
      let w = 0;
      if (j.stats && typeof j.stats === 'object')
        for (const st of Object.values(j.stats)) w += pos(st && st.w);
      return w && `${plural(w, 'win')}`;
    },
  ],
  chess: [
    'chess-save',
    (j) => {
      let w = 0;
      if (j.stats && typeof j.stats === 'object')
        for (const st of Object.values(j.stats)) w += pos(st && st.w);
      return w && `${plural(w, 'win')}`;
    },
  ],
  ludo: [
    'ludo-save',
    (j) =>
      j.stats &&
      pos(j.stats.games) &&
      `${plural(pos(j.stats.wins), 'win')} · ${plural(pos(j.stats.games), 'game')}`,
  ],
};
function record(id) {
  const r = RECORD[id];
  if (!r) return '';
  const j = store.get(r[0], null);
  try {
    return (j && typeof j === 'object' && !Array.isArray(j) && r[1](j)) || '';
  } catch (e) {
    return '';
  }
}
function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'just now';
  const m = s / 60;
  if (m < 60) return Math.round(m) + ' min ago';
  const h = m / 60;
  if (h < 24) return Math.round(h) + ' h ago';
  const d = Math.round(h / 24);
  return d + (d === 1 ? ' day ago' : ' days ago');
}
/* NEW badge: only the three latest games, if they went live in the last 21 days (with a badge on nearly every
   game it said nothing). Each is new to a player for 3 days after they first see it here, and stops being new
   as soon as they have played it. */
const LATEST = [...GAMES]
  .filter((g) => g.added)
  .sort((a, b) => (a.added < b.added ? 1 : a.added > b.added ? -1 : 0))
  .slice(0, 3);
const fresh = (g) =>
  LATEST.includes(g) && Date.now() - new Date(g.added + 'T00:00:00').getTime() < 21 * 864e5;
const seen = (() => {
  const j = store.get('lobby-seen', {});
  const out = j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  let changed = false;
  for (const g of GAMES)
    if (fresh(g) && !(Number.isFinite(out[g.id]) && out[g.id] > 0)) {
      out[g.id] = Date.now();
      changed = true;
    }
  if (changed) store.set('lobby-seen', out);
  return out;
})();
// games this player has a save for were played, even if never started from here (a friend's invite link)
// (checked on every render: the list is redrawn when the player comes back with the Back button)
function hasSave(g) {
  try {
    return !!g.save && Object.keys(localStorage).some((k) => k.startsWith(g.save));
  } catch (e) {
    return false;
  }
}
const isNew = (g) => fresh(g) && !last[g.id] && Date.now() - seen[g.id] < 3 * 864e5 && !hasSave(g);
const href = (g) => g.path || g.url;
const players = (g) => (g.tags.find((t) => t.startsWith('players:')) || '').split(':')[1];
const pl = (g) => (players(g) === '1' ? ' player' : ' players');
const devices = (g) => g.tags.filter((t) => DEVICE[t]);
function played(id) {
  last[id] = Date.now();
  store.set('lobby-last', last);
}
// back from a game through its "All games" link: that game stays picked, and if it was opened some other
// way (its own link, a bookmark) it counts as played too
let back = -1;
try {
  // (only on arriving: after a reload the browser still names that game, but the player may have picked another)
  const nav = performance.getEntriesByType('navigation')[0];
  const r = (!nav || nav.type === 'navigate') && document.referrer && new URL(document.referrer);
  const m = r && r.origin === location.origin && r.pathname.match(/^\/play\/([\w-]+)\//);
  back = m ? GAMES.findIndex((g) => g.id === m[1]) : -1;
  if (back >= 0 && !last[GAMES[back].id]) played(GAMES[back].id);
} catch (e) {}

/* ---- the games: Continue playing, the filters, then the grid ---- */
const CATS = ['action', 'racing', 'board'];
const FILTERS = [
  ['all', 'All', () => true],
  ['friends', 'With friends', (g) => g.tags.includes('online')],
  ['action', 'Action', (g) => g.cat === 'action'],
  ['racing', 'Racing', (g) => g.cat === 'racing'],
  ['board', 'Board & puzzle', (g) => g.cat === 'board'],
].filter((f) => GAMES.some(f[2]));
/** Every game once, in the order the grid shows them: action, racing, board, then any with another cat. */
const catAt = (i) => (CATS.indexOf(GAMES[i].cat) + CATS.length + 1) % (CATS.length + 1);
const ORD = GAMES.map((g, i) => i).sort((a, b) => catAt(a) - catAt(b) || a - b);
let filter = 'all';
/** The games the picked filter shows: what the grid lists and ‹ › and a swipe step through. */
const shownIds = () => {
  const f = FILTERS.find((x) => x[0] === filter);
  return ORD.filter((i) => !f || f[2](GAMES[i]));
};
let cur = Math.max(
  0,
  GAMES.findIndex((g) => g.id === store.get('lobby-sel', '')),
);
const thumb = (img) => img.replace('/img/', '/img/t/');
// "Played 2 h ago", kept fresh by the clock's tick
const agoTag = (t, tag) => `<${tag} class="ago" data-t="${t}">Played ${esc(ago(t))}</${tag}>`;
const card = (i, eager, recent) => {
  const g = GAMES[i];
  // Continue playing says when each was last played (the same game in the grid has its genre and players)
  const sub = recent && last[g.id] ? agoTag(last[g.id], 'small') : `<small>${esc(g.genre || '')}</small>`;
  const who =
    players(g) && !recent
      ? `<span class="who">${ICON.players}${esc(players(g))}<span class="vh">${pl(g)}</span></span>`
      : '';
  // cards use the 480×270 copy in img/t/ (a quarter of the pixels to download and decode, still sharp at card
  // size on a 3× phone screen); the banner for the picked game has the full picture
  return `<button class="gc" type="button" data-i="${i}"><span class="im"><img src="${esc(thumb(g.img))}" alt="" loading="${eager ? 'eager' : 'lazy'}" width="480" height="270">${who}</span><span class="tx"><b>${esc(g.name)}</b>${sub}</span>${isNew(g) && !recent ? '<span class="nw">NEW</span>' : ''}</button>`;
};
/** What the cards and the banner say about every game: they are drawn again only when this changes. */
const facts = () => JSON.stringify(GAMES.map((g) => [last[g.id], isNew(g), record(g.id)]));
let drawn = '';
function renderChips() {
  $('chips').innerHTML = FILTERS.map(
    ([id, name, has]) =>
      `<button type="button" data-f="${id}" aria-pressed="${id === filter}">${esc(name)}<small>${GAMES.filter(has).length}<span class="vh"> games</span></small></button>`,
  ).join('');
}
function renderList() {
  drawn = facts();
  const recent = GAMES.map((g, i) => i)
    .filter((i) => last[GAMES[i].id])
    .sort((a, b) => last[GAMES[b].id] - last[GAMES[a].id])
    .slice(0, 6);
  $('recent').hidden = !recent.length;
  $('recent').innerHTML = recent.length
    ? `<h2>Continue playing</h2><div class="lane">${recent.map((i) => card(i, true, true)).join('')}</div>`
    : '';
  $('list').innerHTML = shownIds()
    .map((i, k) => card(i, k < 7))
    .join('');
  $('games')
    .querySelectorAll('.gc img')
    .forEach((im) => {
      if (im.complete && !im.naturalWidth) im.closest('.gc').classList.add('noimg');
    });
  select(cur);
}
$('games').addEventListener(
  'error',
  (e) => e.target.tagName === 'IMG' && e.target.closest?.('.gc')?.classList.add('noimg'),
  true,
);
$('count').textContent = GAMES.length === 1 ? '1 free game' : GAMES.length + ' free games';
const cards = () => [...document.querySelectorAll('.gc[data-i]')];
const gridCard = (i) => $('list').querySelector(`.gc[data-i="${i}"]`);
/** Show one filter's games. The picked game stays picked if it is one of them, else the first one is. */
function setFilter(id, { focusChip = false, focusCard = false } = {}) {
  filter = id;
  renderChips();
  if (focusChip) $('chips').querySelector(`[data-f="${id}"]`).focus();
  const ids = shownIds();
  if (!ids.includes(cur)) cur = ids[0];
  renderList();
  if (focusCard) select(cur, { focus: true });
}
/** The filter d places along (past the end goes back to the start): the controller's LB and RB. */
function nextFilter(d, opts) {
  const k = FILTERS.findIndex((f) => f[0] === filter);
  setFilter(FILTERS[(k + d + FILTERS.length) % FILTERS.length][0], opts);
}
/** ‹ › and a swipe on the banner: the next or previous game, round and round. */
function flip(d) {
  const ids = shownIds(),
    k = ids.indexOf(cur);
  select(ids[k < 0 ? 0 : (k + d + ids.length) % ids.length]);
}
/** The card the arrow keys and the D-pad move from: the focused one if it is the picked game's. */
function fromCard() {
  const f = document.activeElement;
  return f?.matches?.('.gc[data-i]') && +f.dataset.i === cur ? f : gridCard(cur);
}
/** Left / Right: the card next to this one. */
function hstep(d) {
  const from = fromCard();
  const c = from
    ? d > 0
      ? from.nextElementSibling
      : from.previousElementSibling
    : $('list').firstElementChild;
  if (c) select(+c.dataset.i, { focus: true, card: c });
}
/** Up / Down: the nearest card in the row above or below, on screen. */
function vstep(d) {
  const from = fromCard();
  if (!from) return hstep(d);
  const a = from.getBoundingClientRect(),
    ax = a.left + a.width / 2,
    ay = a.top + a.height / 2;
  let best = null,
    bs = Infinity;
  for (const c of cards()) {
    if (c === from) continue;
    const r = c.getBoundingClientRect(),
      dy = (r.top + r.height / 2 - ay) * d;
    if (dy < Math.min(a.height, r.height) * 0.5) continue; // not in a row below (or above)
    const sc = dy * 3 + Math.abs(r.left + r.width / 2 - ax);
    if (sc < bs) {
      bs = sc;
      best = c;
    }
  }
  if (best) select(+best.dataset.i, { focus: true, card: best });
  else if (d < 0) scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); // the top row: back up to the banner
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- the picked game ---- */
let shown = '';
/** What the banner shows now: nothing is drawn again while it stays the same. */
let banner = '';
function select(i, { focus = false, card: tapped = null } = {}) {
  if (!GAMES.length) return;
  i = Math.max(0, Math.min(GAMES.length - 1, i));
  cur = i;
  const g = GAMES[i];
  store.set('lobby-sel', g.id);
  // a game can be listed twice (Continue playing and the grid): both light up, and the one picked (or else
  // the one in the grid) gets the focus
  cards().forEach((c) => {
    const on = +c.dataset.i === i;
    c.classList.toggle('sel', on);
    c.setAttribute('aria-current', on ? 'true' : 'false');
  });
  const home = tapped || gridCard(i);
  if (home && focus) {
    home.focus({ preventScroll: true });
    // keys and controllers: keep the card on screen (its scroll margins leave room for the bars), with the
    // whole banner too when both fit
    const behavior = calm ? 'auto' : 'smooth';
    const room = innerHeight - parseFloat(getComputedStyle(home).scrollMarginBottom);
    home.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior });
    if (scrollY > 0 && home.getBoundingClientRect().bottom + scrollY <= room) scrollTo({ top: 0, behavior });
  }

  const kick = [];
  if (isNew(g)) kick.push('<span class="new">NEW</span>');
  if (g.genre) kick.push(`<span class="gn">${esc(g.genre)}</span>`);
  if (last[g.id]) kick.push(agoTag(last[g.id], 'span'));
  const rec = record(g.id);
  if (rec) kick.push(`<span class="rec">${esc(rec)}</span>`);
  const meta = [];
  if (players(g)) meta.push(`<span><b>${esc(players(g))}</b>${pl(g)}</span>`);
  if (g.tags.includes('online')) meta.push('<span>Online<span class="wf"> with friends</span></span>');
  if (devices(g).length)
    meta.push(
      `<span class="dev">${devices(g)
        .map((d) => `<span title="${DEVICE[d]}">${ICON[d]}</span>`)
        .join('')}</span>`,
    );
  const now = [g.id, isNew(g), last[g.id], rec].join();
  if (banner === now) return;
  banner = now;
  const arrows =
    GAMES.length > 1
      ? '<span class="arw"><button type="button" data-d="-1" aria-label="Previous game">‹</button><button type="button" data-d="1" aria-label="Next game">›</button></span>'
      : '';
  const mc = $('mc');
  // (‹ or › had the focus: the new one gets it)
  const d = document.activeElement?.closest?.('.arw [data-d]')?.dataset.d;
  // the card's small picture stands in until the big one has loaded
  mc.innerHTML = `<div class="art" style="background-image:url('${esc(g.img)}'),url('${esc(thumb(g.img))}')"></div>
    <div class="info"><div class="kick">${kick.join('')}</div><h1>${esc(g.name)}</h1><p class="pitch">${esc(g.pitch)}</p><div class="meta">${meta.join('')}</div></div>${arrows}`;
  if (d) mc.querySelector(`[data-d="${d}"]`)?.focus({ preventScroll: true });
  mc.classList.remove('swap');
  if (shown && shown !== g.id) {
    void mc.offsetWidth;
    mc.classList.add('swap');
  }
  shown = g.id;
  $('play').href = href(g);
  $('play').dataset.id = g.id;
  $('play').setAttribute('aria-label', `Play ${g.name}`);
  $('play').innerHTML = `${PLAY}<span class="pl"><span>PLAY</span><small>${esc(g.name)}</small></span>`;
  const solo = players(g) === '1';
  $('share').dataset.id = g.id;
  $('share').innerHTML = `${SHARE}${solo ? 'Share' : 'Invite'}`;
  $('share').setAttribute('aria-label', solo ? `Share ${g.name}` : `Invite friends to ${g.name}`);
  $('howBtn').setAttribute('aria-label', `How to play ${g.name}`);
}
if (back >= 0) cur = back;
renderChips();
renderList();
// back from a game through the back/forward cache: refresh "Played … ago", Continue playing and NEW badges
// (and the clock: its timer was frozen while the page was away, so it showed the time the game was opened)
addEventListener('pageshow', (e) => e.persisted && refresh());

$('chips').addEventListener('click', (e) => {
  const f = e.target.closest('[data-f]');
  if (f && f.dataset.f !== filter) setFilter(f.dataset.f, { focusChip: true });
});
$('games').addEventListener('click', (e) => {
  const c = e.target.closest('.gc[data-i]');
  if (!c) return;
  const i = +c.dataset.i;
  if (i === cur) {
    // tapping the game that is already picked starts it
    played(GAMES[i].id);
    location.href = href(GAMES[i]);
  } else select(i, { card: c });
});
$('mc').addEventListener('click', (e) => {
  const d = e.target.closest('[data-d]');
  if (d) flip(+d.dataset.d);
});
// on a phone, a swipe across the picked game's card goes to the next or previous game, as the arrows do
{
  let sx = 0,
    sy = 0,
    st = 0,
    id = null;
  const mc = $('mc');
  mc.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    id = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    st = performance.now();
  });
  mc.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    id = null;
    const dx = e.clientX - sx,
      dy = e.clientY - sy;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6 && performance.now() - st < 700)
      flip(dx < 0 ? 1 : -1);
  });
  mc.addEventListener('pointercancel', () => (id = null));
}

/* ---- description sheet ---- */
const sheet = $('sheet');
let sheetTrigger = null;
function openSheet(trigger = null) {
  const g = GAMES[cur];
  if (!g) return;
  sheetTrigger = trigger || document.activeElement;
  const a = g.about || {};
  $('sArt').style.backgroundImage = `url("${esc(g.img)}")`;
  const chips = [
    g.genre,
    players(g) && players(g) + pl(g),
    g.tags.includes('online') && 'Online with friends',
  ]
    .filter(Boolean)
    .map((c) => `<span>${esc(c)}</span>`)
    .join('');
  const ctl = Object.entries(a.controls || {})
    .filter(([k]) => DEVICE[k])
    .map(([k, v]) => `<div>${ICON[k]}<span><b>${DEVICE[k]}</b>${esc(v)}</span></div>`)
    .join('');
  const solo = players(g) === '1';
  $('sBody').innerHTML = `<h2 id="sTitle">${esc(g.name)}</h2><div class="sh-chips">${chips}</div>
    <h3>The goal</h3><p>${esc(a.goal || g.pitch)}</p>
    ${a.how && a.how.length ? `<h3>How to play</h3><ol>${a.how.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>` : ''}
    ${ctl ? `<h3>Controls</h3><div class="ctl">${ctl}</div>` : ''}
    <div class="sh-acts"><a class="play" href="${esc(href(g))}" data-id="${esc(g.id)}">${PLAY}Play</a><button class="share" type="button" data-id="${esc(g.id)}" aria-label="${solo ? `Share ${esc(g.name)}` : `Invite friends to ${esc(g.name)}`}">${SHARE}</button></div>`;
  sheet.scrollTop = 0;
  if (sheet.showModal) {
    if (!sheet.open) sheet.showModal();
  } else sheet.setAttribute('open', '');
  sheet.querySelector('.sh-acts .play').focus({ preventScroll: true });
}
function closeSheet() {
  if (sheet.close) sheet.close();
  else sheet.removeAttribute('open');
}
$('howBtn').addEventListener('click', () => openSheet($('howBtn')));
$('sClose').addEventListener('click', closeSheet);
sheet.addEventListener('click', (e) => {
  // a click on the dimmed area outside the sheet closes it
  if (e.target !== sheet) return;
  const r = sheet.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet();
});
sheet.addEventListener('close', () => {
  const target = sheetTrigger && document.contains(sheetTrigger) ? sheetTrigger : $('howBtn');
  target.focus({ preventScroll: true });
  sheetTrigger = null;
});

/* ---- play and share ---- */
document.addEventListener('click', async (e) => {
  const p = e.target.closest('.play[data-id]');
  if (p) return played(p.dataset.id);
  const s = e.target.closest('.share[data-id]');
  if (s) share(GAMES.find((x) => x.id === s.dataset.id));
});
async function share(g) {
  if (!g) return;
  // a single-player game can't be played "with me": invite a friend to try it instead
  const solo = players(g) === '1';
  const text = solo ? `Try ${g.name} on Noob Arena. It's free!` : `Come play ${g.name} with me!`;
  const data = { title: g.name, text, url: g.url };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return;
    } catch (x) {
      if (x && x.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(g.url);
    toast('Link copied. Send it to your friends!');
  } catch (x) {
    prompt('Copy this link:', g.url);
  }
}
let tt = 0;
function toast(t) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => el.classList.remove('on'), 2200);
}

/* ---- header: frosted background once the page is scrolled ---- */
function onScroll() {
  document.body.classList.toggle('scrolled', scrollY > 4);
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---- clock and connection ---- */
let clockT = 0;
function tick() {
  clearTimeout(clockT);
  $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  // every "Played … ago" ages with the clock (the picked game's said "just now" for as long as the lobby was open)
  for (const a of document.querySelectorAll('.ago')) a.textContent = `Played ${ago(+a.dataset.t)}`;
  clockT = setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
}
function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function')
    crypto.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function showVisits(d) {
  if (!d || typeof d.visitors !== 'number') return;
  $('visitsN').textContent = d.visitors.toLocaleString();
  $('uniqN').textContent = (d.unique || 0).toLocaleString();
  $('visits').hidden = false;
}
function syncVisits() {
  fetch('/api/visits', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then(showVisits)
    .catch(() => {});
}
/** Bring the lobby up to date after time away: the clock (timers are slowed or frozen meanwhile), and
    Continue playing, records and NEW badges if a game was played meanwhile. The list keeps its place and
    the focus; when nothing changed it is left alone. */
function refresh() {
  last = loadLast();
  if (facts() !== drawn) {
    const x = $('recent').querySelector('.lane')?.scrollLeft || 0;
    const f = document.activeElement?.closest?.('.gc[data-i]'),
      box = f && f.closest('#recent, #list').id;
    renderList();
    const lane = $('recent').querySelector('.lane');
    if (lane) lane.scrollLeft = x;
    if (f) $(box).querySelector(`.gc[data-i="${f.dataset.i}"]`)?.focus({ preventScroll: true });
  }
  tick();
}
tick();
addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  refresh();
  syncVisits();
});
addEventListener('storage', (e) => {
  // (a game open in another tab saves every few seconds)
  if (!e.key || e.key === 'lobby-last' || GAMES.some((g) => g.save && e.key.startsWith(g.save))) refresh();
});
/* ---- visitors: each visit counts once (not again when you come back from a game);
   unique visitors: each device counts once, ever (a random id kept on the device) ---- */
(function visitors() {
  let visit = true,
    id = null;
  try {
    visit = !sessionStorage.getItem('na-visited');
    sessionStorage.setItem('na-visited', '1');
  } catch (e) {}
  try {
    id = localStorage.getItem('na-visitor');
    // a damaged or missing id would never be counted (the server only takes UUIDs), so make a fresh one
    if (!/^[a-f0-9-]{36}$/.test(id || '')) localStorage.setItem('na-visitor', (id = makeUuid()));
  } catch (e) {}
  fetch('/api/visit', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id, visit }),
  })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then(showVisits)
    .catch(() => {});
})();
addEventListener('offline', () => toast("You're offline. Games need the internet."));
addEventListener('online', () => toast('Back online!'));

/* ---- input hints: what the bottom bar shows depends on what you are using ---- */
const HINTS = {
  pad: '<span><kbd>A</kbd>Play</span><span><kbd>X</kbd>How to play</span><span><kbd>Y</kbd>Invite</span><span><kbd>✚</kbd>Pick game</span><span><kbd>LB</kbd><kbd>RB</kbd>Filter</span>',
  kbd: '<span><kbd>Enter</kbd>Play</span><span><kbd>I</kbd>How to play</span><span><kbd>←↑↓→</kbd>Pick game</span>',
};
let mode = '';
function setMode(m) {
  if (m === mode) return;
  mode = m;
  document.body.classList.toggle('pad', m === 'pad');
  document.body.classList.toggle('kbd', m === 'kbd');
  if (HINTS[m]) $('hints').innerHTML = HINTS[m];
}
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
if (fine) setMode('kbd');
addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse') setMode('');
  else if (mode === 'pad') setMode('kbd');
});

/* ---- keyboard ---- */
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (sheet.open) {
    if (e.key === 'i' || e.key === 'I') closeSheet();
    return;
  }
  const k = e.key;
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[k];
  if (d) {
    e.preventDefault();
    setMode('kbd');
    // on the filters, Left and Right change the filter; Down goes into the games
    const chip = document.activeElement?.closest?.('#chips');
    if (k === 'ArrowDown' || k === 'ArrowUp') chip && d > 0 ? select(cur, { focus: true }) : vstep(d);
    else if (chip) nextFilter(d, { focusChip: true });
    else hstep(d);
  } else if (k === 'i' || k === 'I') {
    setMode('kbd');
    openSheet();
  } else if (k === 'Enter' && (document.activeElement === document.body || !document.activeElement)) {
    $('play').click();
  }
});

/* ---- controller: D-pad picks a game, A play, X about, Y invite, B close ---- */
{
  let prev = null,
    next = 0;
  // polled only while a controller is connected (it ran every frame for good, on every phone, waking the
  // page sixty times a second for a controller that was never there); the browser tells us when one comes
  let running = false;
  const start = () => {
    if (running) return;
    running = true;
    requestAnimationFrame(poll);
  };
  // coming back from a game (also from the back/forward cache): a button still held is not a new press
  addEventListener('pageshow', () => {
    prev = null;
    start();
  });
  function poll(now) {
    const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((x) => x && x.connected);
    if (!g) {
      running = false;
      return;
    }
    requestAnimationFrame(poll);
    if (!prev) prev = g.buttons.map((x) => x.pressed);
    const b = (i) => !!(g.buttons[i] && g.buttons[i].pressed);
    const hit = (i) => b(i) && !prev[i];
    const ax = g.axes[0] || 0,
      ay = g.axes[1] || 0;
    const dx = b(15) || ax > 0.6 ? 1 : b(14) || ax < -0.6 ? -1 : 0;
    const dy = b(13) || ay > 0.6 ? 1 : b(12) || ay < -0.6 ? -1 : 0;
    if ((dx || dy || g.buttons.some((x) => x.pressed)) && mode !== 'pad') setMode('pad');
    if (sheet.open) {
      if (dy) sheet.scrollBy({ top: dy * 18 });
      if (hit(1) || hit(2)) closeSheet();
      else if (hit(0)) sheet.querySelector('.sh-acts .play').click();
      else if (hit(3)) share(GAMES[cur]);
    } else {
      const d = dx || dy;
      if (d && now > next) {
        if (dy && !dx) vstep(dy);
        else hstep(d);
        next = now + (next && now - next < 60 ? 140 : 280);
      }
      if (!d) next = 0;
      if (hit(4) || hit(5)) nextFilter(hit(5) ? 1 : -1, { focusCard: true });
      if (hit(0)) $('play').click();
      else if (hit(2)) openSheet();
      else if (hit(3)) share(GAMES[cur]);
    }
    prev = g.buttons.map((x) => x.pressed);
  }
  addEventListener('gamepadconnected', () => {
    setMode('pad');
    start();
  });
  start();
}

/* ---- home-screen app ---- */
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IPAD = IOS && !/iPhone|iPod/.test(navigator.userAgent);
document.body.classList.toggle('standalone', STANDALONE);
function instDismissed() {
  try {
    return Date.now() - (+localStorage.getItem('lobby-inst-x') || 0) < 14 * 864e5;
  } catch (e) {
    return false;
  }
}
function showInst(html) {
  const el = $('inst');
  el.innerHTML = `<img src="/icons/icon-180.png" alt="">${html}<button class="x" type="button" aria-label="Hide">×</button>`;
  el.hidden = false;
  el.querySelector('.x').onclick = () => {
    el.hidden = true;
    try {
      localStorage.setItem('lobby-inst-x', Date.now());
    } catch (e) {}
  };
}
if (!STANDALONE && !instDismissed()) {
  if (IOS)
    showInst(
      `<div><b>Get Noob Arena on your ${IPAD ? 'iPad' : 'iPhone'}</b>Tap ${SHARE}Share (on newer iOS: tap ⋯ first), then Add to Home Screen. It opens full screen like an app.</div>`,
    );
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    const ev = e;
    showInst(
      `<div><b>Install Noob Arena</b>Add it to your home screen and play full screen, like an app.</div><button class="go" type="button">Install</button>`,
    );
    $('inst').querySelector('.go').onclick = async () => {
      ev.prompt();
      try {
        await ev.userChoice;
      } catch (x) {}
      $('inst').hidden = true;
    };
  });
}
addEventListener('appinstalled', () => {
  $('inst').hidden = true;
  toast('Installed! Open Noob Arena from your home screen.');
});
if ('serviceWorker' in navigator && location.protocol === 'https:')
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
