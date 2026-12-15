/* Lobby page: renders the game cards, sharing, install prompts, controller navigation. */

const ICON = {
  online:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.6"/><path d="M3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M15 14.4c2.6-.3 4.8 1.1 5.6 4.1"/></svg>',
  players:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="8" r="3.4"/><path d="M5 20c1-4 3.8-6 7-6s6 2 7 6"/></svg>',
  phone:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  pad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M7 8h10a5 5 0 0 1 4.6 7l-.8 2a2.6 2.6 0 0 1-4.3.8L14.6 16H9.4l-1.9 1.8a2.6 2.6 0 0 1-4.3-.8l-.8-2A5 5 0 0 1 7 8z"/><path d="M8 11v3M6.5 12.5h3"/><circle cx="16" cy="12" r=".6" fill="currentColor"/></svg>',
  kb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7.5 14h9"/></svg>',
};
const TAGTXT = {
  online: 'Online with friends',
  phone: 'Phone & tablet',
  pad: 'Controller',
  kb: 'Keyboard & mouse',
};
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

let last = {};
try {
  last = JSON.parse(localStorage.getItem('lobby-last')) || {};
} catch (e) {}
function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'just now';
  const m = s / 60;
  if (m < 60) return Math.round(m) + ' min ago';
  const h = m / 60;
  if (h < 24) return Math.round(h) + ' h ago';
  const d = h / 24;
  return Math.round(d) + (Math.round(d) === 1 ? ' day ago' : ' days ago');
}
const isNew = (g) => g.added && Date.now() - new Date(g.added + 'T00:00:00').getTime() < 21 * 864e5;

function tagHtml(t) {
  const [k, v] = t.split(':');
  const txt = v || TAGTXT[k] || k;
  return `<span class="tag">${ICON[k] || ''}${esc(txt)}</span>`;
}
function cardHtml(g, i, big) {
  const pills = [];
  if (isNew(g)) pills.push('<span class="pill">NEW</span>');
  if (last[g.id]) pills.push(`<span class="pill last">Played ${esc(ago(last[g.id]))}</span>`);
  return `<article class="card${big ? ' big' : ''}" data-id="${esc(g.id)}">
  <a class="shot" href="${esc(g.path || g.url)}" tabindex="-1" aria-hidden="true">${pills.length ? `<div class="ribbon">${pills.join('')}</div>` : ''}<img src="${esc(g.img)}" alt="" loading="${i < 2 ? 'eager' : 'lazy'}" width="1280" height="720"></a>
  <div class="body"><h3>${esc(g.name)}</h3><p>${esc(g.pitch)}</p><div class="tags">${g.tags.map(tagHtml).join('')}</div>
   <div class="acts"><a class="play" href="${esc(g.path || g.url)}" data-id="${esc(g.id)}">${PLAY}Play</a><button class="share" type="button" data-id="${esc(g.id)}" aria-label="Share ${esc(g.name)} with friends" title="Share">${SHARE}</button></div></div></article>`;
}
const SOON = `<article class="card soon" aria-label="More games coming"><div class="ic">?</div><h3>Next game loading<span class="dots"><span>.</span><span>.</span><span>.</span></span></h3><p>New games drop here as soon as they're ready. Check back soon.</p></article>`;

function render() {
  const q = ($('q').value || '').trim().toLowerCase();
  const list = GAMES.filter(
    (g) => !q || (g.name + ' ' + g.pitch + ' ' + g.tags.join(' ')).toLowerCase().includes(q),
  );
  const big = GAMES.length <= 3 && !q;
  $('grid').innerHTML = list.map((g, i) => cardHtml(g, i, big && i === 0)).join('') + (q ? '' : SOON);
  $('empty').style.display = list.length ? 'none' : 'block';
  $('count').textContent = GAMES.length === 1 ? '1 game · more coming' : GAMES.length + ' games';
  $('q').hidden = GAMES.length < 6;
}
render();
$('q').addEventListener('input', render);

document.addEventListener('click', async (e) => {
  const p = e.target.closest('.play,.shot');
  if (p) {
    const id = p.closest('.card').dataset.id;
    last[id] = Date.now();
    try {
      localStorage.setItem('lobby-last', JSON.stringify(last));
    } catch (x) {}
    return;
  }
  const s = e.target.closest('.share');
  if (!s) return;
  const g = GAMES.find((x) => x.id === s.dataset.id);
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
});
let tt = 0;
function toast(t) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(tt);
  tt = setTimeout(() => el.classList.remove('on'), 2200);
}

/* home-screen app */
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IPAD = IOS && !/iPhone|iPod/.test(navigator.userAgent);
document.body.classList.toggle('app', STANDALONE);
const SHARE_I =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/></svg>';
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
      `<div><b>Get Noob Arena on your ${IPAD ? 'iPad' : 'iPhone'}</b>Tap ${SHARE_I}<b style="display:inline;font:inherit">Share</b> (on newer iOS: tap <b style="display:inline;font:inherit">⋯</b> first), then <b style="display:inline;font:inherit">Add to Home Screen</b>. It opens full screen like an app.</div>`,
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

/* floating balloons */
{
  const cols = ['#ffd23f', '#ff4f8b', '#1d9bf0', '#2fd1b8', '#b45cff', '#7be33a'];
  const sky = $('sky');
  for (let i = 0; i < 14; i++) {
    const b = document.createElement('i');
    b.className = 'bl';
    const s = 30 + Math.random() * 50;
    b.style.cssText = `left:${Math.random() * 100}%;--s:${s}px;--c:${cols[i % cols.length]};--d:${18 + Math.random() * 22}s;--dl:${-Math.random() * 40}s;--x:${(Math.random() - 0.5) * 200}px;--r:${(Math.random() - 0.5) * 40}deg`;
    sky.append(b);
  }
}

/* controller: D-pad / stick to move between games, A to play */
{
  let prev = [],
    t = 0;
  const btns = () => [...document.querySelectorAll('.play,.share')];
  function move(d) {
    const all = btns();
    if (!all.length) return;
    const cur = all.indexOf(document.activeElement);
    let n = cur < 0 ? 0 : cur + d;
    n = Math.max(0, Math.min(all.length - 1, n));
    all[n].focus();
    all[n].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function poll(now) {
    requestAnimationFrame(poll);
    const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((x) => x && x.connected);
    if (!g) return;
    const b = (i) => !!(g.buttons[i] && g.buttons[i].pressed),
      ax = g.axes[0] || 0,
      ay = g.axes[1] || 0;
    const dir =
      b(15) || ax > 0.6 || b(13) || ay > 0.6 ? 1 : b(14) || ax < -0.6 || b(12) || ay < -0.6 ? -1 : 0;
    if (dir && now > t) {
      if (!document.body.classList.contains('pad')) {
        document.body.classList.add('pad');
        t = now + 250;
        if (!btns().includes(document.activeElement)) {
          move(0);
          prev = g.buttons.map((x) => x.pressed);
          return;
        }
      }
      move(dir);
      t = now + (t && now - t < 60 ? 120 : 240);
    }
    if (!dir) t = 0;
    if (b(0) && !prev[0]) {
      document.body.classList.add('pad');
      const a = document.activeElement;
      if (a && (a.classList.contains('play') || a.classList.contains('share'))) a.click();
      else move(0);
    }
    prev = g.buttons.map((x) => x.pressed);
  }
  addEventListener('gamepadconnected', () => {
    document.body.classList.add('pad');
    if (!btns().includes(document.activeElement)) move(0);
  });
  addEventListener('mousemove', () => document.body.classList.remove('pad'));
  requestAnimationFrame(poll);
}
