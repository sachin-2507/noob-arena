/* Lobby page: a console-style home screen. Pick a game in the tile row (tap, arrow keys or controller),
   the selected game fills the background, (i) opens its description. Also: sharing, install prompts,
   "played X ago" badges and offline support. */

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

let last = store.get('lobby-last', {});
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
const isNew = (g) => g.added && Date.now() - new Date(g.added + 'T00:00:00').getTime() < 21 * 864e5;
const href = (g) => g.path || g.url;
const players = (g) => (g.tags.find((t) => t.startsWith('players:')) || '').split(':')[1];
const devices = (g) => g.tags.filter((t) => DEVICE[t]);
function played(id) {
  last[id] = Date.now();
  store.set('lobby-last', last);
}

/* ---- tiles ---- */
let cur = Math.max(
  0,
  GAMES.findIndex((g) => g.id === store.get('lobby-sel', '')),
);
$('row').innerHTML =
  GAMES.map(
    (g, i) =>
      `<button class="tile" type="button" data-i="${i}" aria-label="${esc(g.name)}"><img src="${esc(g.img)}" alt="" loading="${i < 4 ? 'eager' : 'lazy'}" width="1280" height="720">${isNew(g) ? '<span class="dot">NEW</span>' : ''}<span class="nm">${esc(g.name)}</span></button>`,
  ).join('') + '<div class="tile soon" aria-hidden="true">More games soon</div>';
$('row').addEventListener(
  'error',
  (e) => e.target.tagName === 'IMG' && e.target.closest('.tile').classList.add('noimg'),
  true,
);
$('row')
  .querySelectorAll('.tile img')
  .forEach((im) => {
    if (im.complete && !im.naturalWidth) im.closest('.tile').classList.add('noimg');
  });
$('count').textContent = GAMES.length === 1 ? '1 game · more coming' : GAMES.length + ' games · more coming';
const tiles = () => [...document.querySelectorAll('.tile[data-i]')];

/* ---- the selected game ---- */
let layer = 0,
  bgToken = 0;
function setBackground(g) {
  const tok = ++bgToken;
  const im = new Image();
  im.onload = () => {
    if (tok !== bgToken) return;
    const next = $('bg' + (layer ^ 1)),
      prev = $('bg' + layer);
    next.style.backgroundImage = `url("${g.img}")`;
    next.classList.add('on');
    prev.classList.remove('on');
    layer ^= 1;
  };
  im.onerror = () => {
    if (tok !== bgToken) return;
    $('bg0').classList.remove('on');
    $('bg1').classList.remove('on');
  };
  im.src = g.img;
}
function centerTile(t, smooth) {
  // scroll only the tile row (scrollIntoView could also scroll the page)
  const row = $('row');
  const left = t.offsetLeft - (row.clientWidth - t.offsetWidth) / 2;
  row.scrollTo({ left: Math.max(0, left), behavior: smooth ? 'smooth' : 'auto' });
}
function select(i, { focus = false, scroll = true, smooth = true } = {}) {
  if (!GAMES.length) return;
  i = Math.max(0, Math.min(GAMES.length - 1, i));
  const changed = i !== cur || !$('title').dataset.id;
  cur = i;
  const g = GAMES[i];
  store.set('lobby-sel', g.id);
  tiles().forEach((t) => {
    const on = +t.dataset.i === i;
    t.classList.toggle('sel', on);
    t.setAttribute('aria-current', on ? 'true' : 'false');
    if (on && focus) t.focus({ preventScroll: true });
    if (on && scroll) centerTile(t, smooth);
  });
  if (!changed) return;
  setBackground(g);

  const kick = [];
  if (isNew(g)) kick.push('<span class="new">New</span>');
  if (g.genre) kick.push(`<span>${esc(g.genre)}</span>`);
  if (g.tags.includes('online')) kick.push('<span>Online</span>');
  if (last[g.id]) kick.push(`<span class="last">Played ${esc(ago(last[g.id]))}</span>`);
  $('kick').innerHTML = kick.join('');
  $('title').textContent = g.name;
  $('title').dataset.id = g.id;
  $('pitch').textContent = g.pitch;
  const meta = [];
  if (players(g)) meta.push(`<span>${ICON.players}<b>${esc(players(g))}</b> players</span>`);
  if (devices(g).length)
    meta.push(
      `<span>${devices(g)
        .map((d) => `<span title="${DEVICE[d]}">${ICON[d]}</span>`)
        .join('')}</span>`,
    );
  $('meta').innerHTML = meta.join('');
  $('play').href = href(g);
  $('play').dataset.id = g.id;
  $('play').innerHTML = `${PLAY}Play`;
  $('share').dataset.id = g.id;
  $('share').innerHTML = `${SHARE}<span>Invite friends</span>`;
  $('share').setAttribute('aria-label', `Invite friends to ${g.name}`);
  $('infoBtn').setAttribute('aria-label', `About ${g.name}`);
  const f = $('feat');
  f.classList.remove('swap');
  void f.offsetWidth;
  f.classList.add('swap');
}
select(cur, { smooth: false });

$('row').addEventListener('click', (e) => {
  const t = e.target.closest('.tile[data-i]');
  if (!t) return;
  const i = +t.dataset.i;
  if (i === cur) {
    // tapping the game that is already picked starts it
    played(GAMES[i].id);
    location.href = href(GAMES[i]);
  } else select(i);
});

/* ---- description sheet ---- */
const sheet = $('sheet');
function openSheet() {
  const g = GAMES[cur];
  if (!g) return;
  const a = g.about || {};
  $('sArt').style.backgroundImage = `url("${g.img}"), linear-gradient(135deg, #1d9bf0, #241a4d)`;
  const chips = [
    g.genre,
    players(g) && players(g) + ' players',
    g.tags.includes('online') && 'Online with friends',
  ]
    .filter(Boolean)
    .map((c) => `<span>${esc(c)}</span>`)
    .join('');
  const ctl = Object.entries(a.controls || {})
    .filter(([k]) => DEVICE[k])
    .map(([k, v]) => `<div>${ICON[k]}<span><b>${DEVICE[k]}</b>${esc(v)}</span></div>`)
    .join('');
  $('sBody').innerHTML = `<h2 id="sTitle">${esc(g.name)}</h2><div class="sh-chips">${chips}</div>
    <h3>The goal</h3><p>${esc(a.goal || g.pitch)}</p>
    ${a.how && a.how.length ? `<h3>How to play</h3><ol>${a.how.map((l) => `<li>${esc(l)}</li>`).join('')}</ol>` : ''}
    ${ctl ? `<h3>Controls</h3><div class="ctl">${ctl}</div>` : ''}
    <div class="sh-acts"><a class="play" href="${esc(href(g))}" data-id="${esc(g.id)}">${PLAY}Play</a><button class="share" type="button" data-id="${esc(g.id)}" aria-label="Invite friends to ${esc(g.name)}">${SHARE}</button></div>`;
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
$('infoBtn').addEventListener('click', openSheet);
$('sClose').addEventListener('click', closeSheet);
sheet.addEventListener('click', (e) => {
  // a click on the dimmed area outside the sheet closes it
  if (e.target !== sheet) return;
  const r = sheet.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet();
});
sheet.addEventListener('close', () => $('infoBtn').focus({ preventScroll: true }));

/* ---- play and share ---- */
document.addEventListener('click', async (e) => {
  const p = e.target.closest('.play[data-id]');
  if (p) return played(p.dataset.id);
  const s = e.target.closest('.share[data-id]');
  if (s) share(GAMES.find((x) => x.id === s.dataset.id));
});
async function share(g) {
  if (!g) return;
  const data = { title: g.name, text: `Come play ${g.name} with me!`, url: g.url };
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
function tick() {
  $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  setTimeout(tick, 60000 - (Date.now() % 60000) + 50);
}
tick();
function net() {
  $('net').classList.toggle('off', !navigator.onLine);
  $('net').lastElementChild.textContent = navigator.onLine ? 'Online' : 'Offline';
}
net();
addEventListener('online', net);
addEventListener('offline', net);

/* ---- input hints: what the bottom bar shows depends on what you are using ---- */
const HINTS = {
  pad: '<span><kbd>A</kbd>Play</span><span><kbd>X</kbd>About</span><span><kbd>Y</kbd>Invite</span><span><kbd>◀▶</kbd>Browse</span>',
  kbd: '<span><kbd>Enter</kbd>Play</span><span><kbd>I</kbd>About</span><span><kbd>←→</kbd>Browse</span>',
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
document.querySelector('.hint-touch').textContent = fine
  ? 'Click a game, or use ← →'
  : 'Tap a game to pick it';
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
  if (k === 'ArrowRight' || k === 'ArrowLeft') {
    e.preventDefault();
    setMode('kbd');
    select(cur + (k === 'ArrowRight' ? 1 : -1), { focus: true });
  } else if (k === 'i' || k === 'I') {
    setMode('kbd');
    openSheet();
  } else if (k === 'Enter' && (document.activeElement === document.body || !document.activeElement)) {
    $('play').click();
  }
});

/* ---- controller: ◀▶ browse, A play, X about, Y invite, B close ---- */
{
  let prev = [],
    next = 0;
  function poll(now) {
    requestAnimationFrame(poll);
    const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((x) => x && x.connected);
    if (!g) return;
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
      if (dx && now > next) {
        select(cur + dx, { focus: true });
        next = now + (next && now - next < 60 ? 140 : 280);
      }
      if (!dx) next = 0;
      if (hit(0)) $('play').click();
      else if (hit(2)) openSheet();
      else if (hit(3)) share(GAMES[cur]);
    }
    prev = g.buttons.map((x) => x.pressed);
  }
  addEventListener('gamepadconnected', () => setMode('pad'));
  requestAnimationFrame(poll);
}

/* ---- home-screen app ---- */
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IPAD = IOS && !/iPhone|iPod/.test(navigator.userAgent);
document.body.classList.toggle('app', STANDALONE);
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
