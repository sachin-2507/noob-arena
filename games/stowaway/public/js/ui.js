// Everything on the screen that is not the ship itself.
import { PLACES, ROOMS, DOORS, DECKS, STAIRS, STATIONS, station, taskById, cell, cover, beam, STERN, whereAt, doorsOf, roomIndex } from './ship.js'; // prettier-ignore
import { SAYS, MIN } from './sim.js';
import { colorOf, colorName, HATS, HAIRS } from './people.js';
import { input } from './input.js';
import { save, keep } from './store.js';
import { fx, volume } from './sound.js';

export const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); // prettier-ignore
const dye = (i) =>
  `<i class="dye${i >= 15 ? ' two' : ''}" style="background:${colorOf(i)};--c:${colorOf(i)}"></i>`;
export const ROLE = {
  crew: ['Crew', 'Do your jobs, keep your eyes open, and vote the stowaways overboard.'],
  doctor: ['Doctor', 'You are crew. When a body is found, you can tell how long ago it happened.'],
  engineer: ['Engineer', 'You are crew. You know the ducts, and may crawl through them for a short while.'],
  stow: ['Stowaway', 'You are not on the list. Get rid of the crew, and do not get caught.'],
  castaway: ['Castaway', 'You are on nobody’s side. You win if they vote you overboard.'],
  watch: ['Looking on', 'This round has begun. You are aboard for the next one.'],
};
const SAB = {
  lights: ['The lights are out', 'Switch them on in Electrical'],
  jam: ['The radio is jammed', 'Tune it again in the Radio Room'],
  heat: ['The engines are overheating', 'Two people, one at each cooling valve in the Engine Room'],
  flood: ['The ship is taking on water', 'Pump it out in the Pump Room and in the Anchor Room'],
};
const LINE = {
  found: 'I found {p} in the {r}', saw: 'I saw {p} do it', duct: '{p} came out of a duct', sus: 'I do not trust {p}', with: 'I was with {p}',
  was: 'I was in the {r}', where: 'Where was the body?', skip: 'Let us skip this one', clear: '{p} is clear', yes: 'Yes', no: 'No',
  hello: 'Hello', start: 'Let us start', follow: 'Follow me',
}; // prettier-ignore
const QUICK = { saw: 'I saw … do it', duct: '… in a duct', sus: 'I do not trust …', with: 'I was with …', clear: '… is clear' }; // prettier-ignore

export function makeUI(G, act) {
  const ui = {};
  let aim = null; // a phrase waiting for a person
  let picked = -1; // the card whose vote is being asked about
  const name = (i) => G.roster.get(i)?.n || 'Somebody';
  const room = (r) => PLACES[r]?.name || 'dark';

  /* ---------------- short messages ---------------- */
  ui.toast = (s, ms = 3200) => {
    const d = document.createElement('div');
    d.textContent = s;
    $('toast').append(d);
    while ($('toast').children.length > 3) $('toast').firstChild.remove();
    setTimeout(() => d.remove(), ms);
  };
  let cardT = 0;
  ui.card = (title, text = '', cls = '', ms = 0) => {
    clearTimeout(cardT);
    const c = $('card');
    c.hidden = !title;
    c.className = cls;
    c.children[0].textContent = title || '';
    c.children[1].textContent = text;
    if (title && ms) cardT = setTimeout(() => (c.hidden = true), ms);
  };

  /* ---------------- the hud ---------------- */
  const ACTS = Object.fromEntries(
    [...document.querySelectorAll('#acts button')].map((b) => [b.dataset.a, b]),
  );
  for (const [a, b] of Object.entries(ACTS)) b.onclick = () => act[a]();
  $('b-map').onclick = () => act.map();
  $('b-say').onclick = () => act.chat();
  $('b-mic').onclick = () => act.mic();
  $('b-menu').onclick = () => act.menu();
  const setText = (el, s) => el.textContent !== s && (el.textContent = s);
  const show = (el, v) => el.hidden === !!v && (el.hidden = !v);
  let listKey = '';
  /** Once in a while (not every frame): what can be done now. */
  ui.acts = (o) => {
    show(ACTS.up, o.ghost);
    show(ACTS.down, o.ghost);
    show(ACTS.kill, o.stow && o.alive);
    show(ACTS.sab, o.stow);
    show(ACTS.duct, !!o.duct);
    show(ACTS.report, o.play && o.alive);
    ACTS.report.disabled = !o.body;
    ACTS.use.disabled = !o.use;
    setText(ACTS.use.firstChild, o.use?.short || 'Use');
    const left = Math.ceil(o.killIn / 1000);
    ACTS.kill.disabled = !o.victim || left > 0;
    setText(ACTS.kill.firstChild, left > 0 ? String(left) : 'Kill');
    ACTS.kill.lastElementChild.style.transform = `scaleY(${Math.max(0, Math.min(1, o.killIn / (o.killAll || 1)))})`;
    const tip = o.body ? `Report the body of ${name(o.body)}` : o.victim && left <= 0 ? `Kill ${name(o.victim.i)}` : o.use ? o.use.label : ''; // prettier-ignore
    show($('tip'), !!tip);
    setText($('tip'), tip);
  };
  ui.jobs = () => {
    const b = G.bar;
    $('bar').firstChild.style.width = `${b.n ? (b.d / b.n) * 100 : 0}%`;
    const play = G.phase === 'play' && G.role;
    show($('jobs'), play);
    if (!play) return;
    const r = ROLE[G.role];
    $('badge').className = G.role === 'stow' ? 'stow' : '';
    setText($('badge'), (G.alive || G.role === 'watch' ? '' : 'Ghost · ') + r[0] + (G.role === 'stow' && G.mates.size > 1 ? ` with ${[...G.mates].filter((i) => i !== G.me).map(name).join(', ')}` : '')); // prettier-ignore
    const key = JSON.stringify([G.tasks, G.pick, G.role, G.mem.code]);
    if (key === listKey) return;
    listKey = key;
    $('list').innerHTML = G.tasks.map((t, i) => {
      const def = taskById[t.id];
      const done = t.at >= t.steps.length;
      const st = station[t.steps[Math.min(t.at, t.steps.length - 1)]];
      const more = t.steps.length > 1 ? ` (${t.at}/${t.steps.length})` : '';
      const code = t.id === 'safe' && t.at === 1 && G.mem.code ? ` · ${G.mem.code}` : '';
      return `<li data-i="${i}" class="${done ? 'done' : ''}${G.pick === t.id ? ' sel' : ''}">${def.name}${more} <span>${done ? '' : PLACES[roomIndex.get(st.room)].name + code}</span></li>`;
    }).join(''); // prettier-ignore
  };
  $('list').onclick = (e) => {
    const li = e.target.closest('li');
    const t = li && G.tasks[li.dataset.i];
    if (!t || t.at >= t.steps.length) return;
    G.pick = G.pick === t.id ? null : t.id;
    ui.jobs();
  };
  ui.alarm = (left) => {
    const s = G.meet ? null : G.sab; // (nobody can see to it from the table)
    const a = $('alarm');
    show(a, !!s || !!G.lost);
    if (G.lost) {
      a.className = 'calm';
      setText(a.children[0], 'Connection lost');
      setText(a.children[1], 'Trying again');
      return;
    }
    if (!s) return;
    a.className = s.left ? '' : 'calm';
    setText(a.children[0], SAB[s.k][0] + (s.left ? ` · ${Math.max(0, Math.ceil(left / 1000))}` : ''));
    setText(a.children[1], G.role === 'stow' ? 'Your doing' : SAB[s.k][1]);
  };
  let talkKey = '';
  ui.talkers = (list) => {
    const key = list.join();
    if (key === talkKey) return;
    talkKey = key;
    $('talkers').innerHTML = list.map((i) => `<div>${dye(i)}${esc(name(i))}</div>`).join('');
  };
  ui.mic = (v) => {
    const b = $('b-mic');
    b.classList.toggle('live', v.on);
    setText(b.firstChild, !v.on ? 'Mic off' : v.mode === 'push' ? (v.held ? 'Talking' : 'Hold V') : 'Mic on');
    b.querySelector('i').style.transform =
      `scaleX(${v.on ? (v.talking ? Math.max(0.12, v.level) : 0.04) : 0})`;
  };
  ui.stick = (s) => {
    const el = $('stick');
    show(el, !!s);
    if (!s) return;
    el.style.left = s.x0 + 'px';
    el.style.top = s.y0 + 'px';
    el.firstChild.style.transform = `translate(${s.x * 40}px, ${s.y * 40}px)`;
  };
  ui.scan = (v) => {
    show($('scan'), v !== null);
    if (v !== null) $('scan').firstChild.style.width = v * 100 + '%';
  };

  /* ---------------- in port ---------------- */
  const FIELDS = [
    ['bots', 'Bots', 0, 29, 1], ['stows', 'Stowaways', 0, 6, 1], ['tasks', 'Jobs each', 2, 9, 1], ['kill', 'Between kills', 10, 60, 5],
    ['discuss', 'Time to talk', 0, 60, 5], ['vote', 'Time to vote', 15, 120, 15], ['speed', 'Walking speed', 0.75, 1.5, 0.25],
  ]; // prettier-ignore
  const FLAGS = [['doctor', 'Doctor'], ['engineer', 'Engineer'], ['castaway', 'Castaway'], ['reveal', 'Say what the thrown out were']]; // prettier-ignore
  let more = false;
  ui.port = () => {
    const on = G.phase === 'lobby' && G.state === 'game';
    show($('port'), on);
    if (!on) return;
    const host = G.host === G.me && !G.open;
    const n = G.roster.size;
    const people = [...G.roster.values()].filter((p) => !p.b);
    const c = G.cfg;
    setText($('port-title'), G.open ? 'Public ship' : G.net.solo ? 'You and the bots' : 'Your ship');
    const val = (k, v) => (k === 'stows' && !v ? 'auto' : k === 'speed' ? v + '×' : ['kill', 'discuss', 'vote'].includes(k) ? v + ' s' : v); // prettier-ignore
    const nums = FIELDS.slice(0, more ? 9 : 2).map(([k, label]) => `<span>${label}</span><span class="num">${host ? `<button data-k="${k}" data-d="-1" aria-label="Less">−</button>` : ''}<span>${val(k, c[k])}</span>${host ? `<button data-k="${k}" data-d="1" aria-label="More">+</button>` : ''}</span>`).join(''); // prettier-ignore
    const flags = more ? FLAGS.map(([k, label]) => `<label>${label}</label><input type="checkbox" data-f="${k}" ${c[k] ? 'checked' : ''} ${host ? '' : 'disabled'}>`).join('') : ''; // prettier-ignore
    $('port-body').innerHTML = `
      ${G.net.solo || G.open ? '' : `<div class="row" style="align-items:center"><span class="code">${esc(G.net.code)}</span><button data-go="link">Copy the link</button></div>`}
      ${G.open ? `<p>Sails <b id="sail"></b> with whoever is aboard. On public ships there is no voice or typing, only quick phrases.</p>` : `<div class="set">${nums}${flags}</div><button class="plain" data-go="more">${more ? 'Fewer settings' : 'More settings'}</button>`}
      <p style="margin:8px 0 0">${n} aboard${G.open ? '' : ', up to 30'}</p>
      <div class="crewlist">${people.map((p) => `<span class="sw">${dye(p.i)}${esc(p.n)}${p.i === G.host && !G.open ? ' (captain)' : ''}</span>`).join('')}${n > people.length ? `<span class="bot">and ${n - people.length} bots</span>` : ''}</div>
      ${G.open ? '' : host ? `<button class="main" data-go="start" style="width:100%" ${n < MIN ? 'disabled' : ''}>${n < MIN ? `At least ${MIN} are needed` : 'Set sail'}</button>` : '<p>Waiting for the captain to set sail.</p>'}`; // prettier-ignore
  };
  $('port-body').onclick = (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.k) {
      const f = FIELDS.find((q) => q[0] === b.dataset.k);
      const v = Math.min(f[3], Math.max(f[2], G.cfg[f[0]] + b.dataset.d * f[4]));
      act.cfg({ [f[0]]: v });
    } else if (b?.dataset.go === 'more') ((more = !more), ui.port());
    else if (b?.dataset.go === 'start') act.start();
    else if (b?.dataset.go === 'link') act.link();
  };
  $('port-body').onchange = (e) => e.target.dataset.f && act.cfg({ [e.target.dataset.f]: e.target.checked });
  $('port-fold').onclick = () => act.fold();
  ui.fold = (v) => {
    $('port').classList.toggle('folded', v);
    $('port-fold').textContent = v ? 'Open' : 'Walk about';
  };

  /* ---------------- the plan of the ship ---------------- */
  const plan = $('plan');
  const org = (d) => [500, [470, 285, 100][d]];
  const X = (x) => 500 + x * 9.5;
  let hot = -1;
  const shapes = PLACES.map((p, i) => (p.out ? [] : cover((x, z) => cell(p.deck, x, z) === i)));
  ui.plan = () => {
    const g = plan.getContext('2d');
    const k = Math.min(2, devicePixelRatio || 1);
    const W = Math.round((plan.clientWidth || 800) * k);
    if (plan.width !== W) {
      plan.width = W;
      plan.height = Math.round((W * 560) / 1040);
    }
    const s = plan.width / 1040;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, 1040, 560);
    const stow = G.role === 'stow';
    const mine = whereAt(G.you.x, G.you.y, G.you.z);
    for (let d = 0; d < 3; d++) {
      const [, oy] = org(d);
      g.beginPath();
      for (let x = STERN; x <= 55; x += 1) g.lineTo(X(x), oy - beam(x) * 8.4);
      for (let x = 55; x >= STERN; x -= 1) g.lineTo(X(x), oy + beam(x) * 8.4);
      g.closePath();
      g.fillStyle = d === 2 ? '#3a3024' : '#121d23';
      g.fill();
      g.strokeStyle = '#c9a45a';
      g.lineWidth = 1.5;
      g.stroke();
      g.font = '600 15px "Barlow Condensed", sans-serif';
      g.textAlign = 'right';
      g.fillStyle = '#a9b0a8';
      g.fillText(DECKS[d], 985, oy - 66);
    }
    ROOMS.forEach((r, i) => {
      const [, oy] = org(r.deck);
      g.fillStyle =
        i === hot && stow ? '#7d2a20' : i === mine ? '#4d6a62' : r.hall || r.stair ? '#27363e' : '#33474f';
      for (const [a, b, c, e] of shapes[i])
        g.fillRect(X(a), oy + c * 8.4, (b - a) * 9.5 + 0.6, (e - c) * 8.4 + 0.6);
    });
    g.strokeStyle = '#0b1116';
    g.lineWidth = 2;
    ROOMS.forEach((r, i) => {
      const [, oy] = org(r.deck);
      if (shapes[i].length === 1) for (const [a, b, c, e] of shapes[i]) g.strokeRect(X(a), oy + c * 8.4, (b - a) * 9.5, (e - c) * 8.4); // prettier-ignore
    });
    for (const d of DOORS) {
      const [, oy] = org(d.deck);
      const shut = G.shut.includes(d.i);
      g.fillStyle = shut ? '#ff5a45' : '#c9a45a';
      const l = d.w * 9;
      if (d.axis === 'x') g.fillRect(X(d.x) - 2, oy + d.z * 8.4 - l / 2, 4, l);
      else g.fillRect(X(d.x) - l / 2, oy + d.z * 8.4 - 2, l, 4);
    }
    for (const q of STAIRS) for (let d = 0; d < 3; d++) {
      const [, oy] = org(d);
      g.strokeStyle = 'rgba(243,234,210,.55)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const x = X(q.x + (i / 5) * (q.x1 - q.x));
        g.beginPath();
        g.moveTo(x, oy + q.z0 * 8.4);
        g.lineTo(x, oy + q.z1 * 8.4);
        g.stroke();
      }
    } // prettier-ignore
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f3ead2';
    ROOMS.forEach((r, i) => {
      if (r.hall || r.stair) return;
      const [, oy] = org(r.deck);
      const big = shapes[i].reduce((m, q) =>
        (q[1] - q[0]) * (q[3] - q[2]) > (m[1] - m[0]) * (m[3] - m[2]) ? q : m,
      );
      g.font = '600 14px "Barlow Condensed", sans-serif';
      const wide = (big[1] - big[0]) * 9.5;
      const words = g.measureText(r.name).width > wide - 6 ? r.name.split(' ') : [r.name];
      if (Math.max(...words.map((w) => g.measureText(w).width)) > wide - 3)
        g.font = '600 12px "Barlow Condensed", sans-serif';
      words.forEach((w, n) => g.fillText(w, X((big[0] + big[1]) / 2), oy + ((big[2] + big[3]) / 2) * 8.4 + (n - (words.length - 1) / 2) * 13)); // prettier-ignore
    });
    g.textBaseline = 'alphabetic';
    const mark = (id, c, size = 6) => {
      const q = station[id];
      const [, oy] = org(PLACES[roomIndex.get(q.room)].deck);
      const [x, y] = [X(q.x), oy + q.z * 8.4];
      g.beginPath();
      g.moveTo(x, y - size - 3);
      g.lineTo(x + size, y);
      g.lineTo(x, y + size + 3);
      g.lineTo(x - size, y);
      g.closePath();
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = '#0b1116';
      g.lineWidth = 2;
      g.stroke();
    };
    for (const t of G.tasks) if (t.at < t.steps.length) mark(t.steps[t.at], stow ? '#8f8a7c' : '#ffce6a');
    if (G.sab) for (const id of { lights: ['breaker'], jam: ['antenna'], heat: ['coolP', 'coolS'], flood: ['bilgeA', 'bilgeB'] }[G.sab.k]) if (!G.sab.fixed?.[id]) mark(id, '#ff5a45', 8 + Math.sin(performance.now() / 150) * 2); // prettier-ignore
    if (G.phase !== 'lobby' || G.state === 'game') {
      const d = Math.max(0, Math.min(2, Math.floor((G.you.y + 0.6) / 3.2)));
      const [, oy] = org(d);
      g.save();
      g.translate(X(G.you.x), oy + G.you.z * 8.4);
      g.rotate(-G.you.ry);
      g.beginPath();
      g.moveTo(0, 12);
      g.lineTo(8, -8);
      g.lineTo(0, -4);
      g.lineTo(-8, -8);
      g.closePath();
      g.fillStyle = '#fff';
      g.fill();
      g.strokeStyle = '#0b1116';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }
  };
  const roomUnder = (e) => {
    const r = plan.getBoundingClientRect();
    const [x, y] = [((e.clientX - r.left) / r.width) * 1040, ((e.clientY - r.top) / r.height) * 560];
    for (let d = 0; d < 3; d++) {
      const [, oy] = org(d);
      if (Math.abs(y - oy) < 85) return cell(d, (x - 500) / 9.5, (y - oy) / 8.4);
    }
    return -1;
  };
  plan.onpointermove = (e) => (hot = roomUnder(e));
  plan.onpointerleave = () => (hot = -1);
  plan.onclick = (e) => {
    const r = roomUnder(e);
    if (r >= 0 && G.role === 'stow' && G.phase === 'play') act.doors(r);
  };
  $('map').querySelector('[data-x]').onclick = () => act.map();
  const SABS = [['lights', 'Lights out'], ['heat', 'Overheat the engines'], ['flood', 'Flood the ship'], ['jam', 'Jam the radio'], ['doors', 'Shut the doors round me']]; // prettier-ignore
  $('sabs').innerHTML = SABS.map(([k, n]) => `<button data-s="${k}"><b>${n}</b></button>`).join('');
  $('sabs').onclick = (e) => {
    const k = e.target.closest('button')?.dataset.s;
    if (k) k === 'doors' ? act.doors(whereAt(G.you.x, G.you.y, G.you.z)) : act.sabotage(k);
  };
  ui.map = (left) => {
    const stow = G.role === 'stow' && G.phase === 'play';
    show($('sabs'), stow);
    if (stow)
      for (const b of $('sabs').children) if (b.dataset.s !== 'doors') b.disabled = !!G.sab || left > 0;
    setText($('map-hint'), stow ? `${G.sab ? 'Something is broken already. ' : left > 0 ? `Ready to break something in ${Math.ceil(left / 1000)} s. ` : ''}Press a room on the plan to shut its doors.` : G.phase === 'play' ? 'The marks show your jobs. Follow the arrows on the floor to the nearest one.' : ''); // prettier-ignore
    ui.plan();
  };
  ui.canShut = (r) => doorsOf(r).length > 0;

  /* ---------------- at the table ---------------- */
  ui.meet = () => {
    const m = G.meet;
    const on = !!m && m.step !== 'gather' && m.step !== 'out';
    show($('meet'), on);
    if (!on) {
      picked = -1;
      return;
    }
    const vote = m.step === 'vote';
    const can = vote && G.alive && m.mine === undefined;
    setText($('meet-title'), aim ? 'Whom do you mean?' : m.step === 'talk' ? 'What happened?' : vote ? 'Who goes overboard?' : m.tie ? 'A tie' : m.out >= 0 ? `${name(m.out)} goes overboard` : 'Nobody goes overboard'); // prettier-ignore
    const list = [...G.roster.values()].filter((p) => !p.w && G.aboard.has(p.i)).sort((a, b) => G.dead.has(a.i) - G.dead.has(b.i) || a.i - b.i); // prettier-ignore
    $('cards').innerHTML = list.map((p) => {
      const dead = G.dead.has(p.i);
      const by = (m.votes || []).filter((v) => v[1] === p.i).map((v) => dye(v[0])).join('');
      const cls = ['pc', dead && 'dead', G.mates.has(p.i) && p.i !== G.me && 'mate', picked === p.i && 'sel', m.out === p.i && 'out', m.votes && 'counted'].filter(Boolean).join(' ');
      return `<button class="${cls}" data-i="${p.i}" ${dead || (!can && !aim) ? 'disabled style="opacity:' + (dead ? 0.4 : 1) + '"' : ''}>${dye(p.i)}<span class="nm">${esc(p.n)}${p.i === G.me ? ' (you)' : ''}</span>${picked === p.i ? '<span class="sure main">Vote</span>' : m.voted?.includes(p.i) && !m.votes ? '<span class="ok">voted</span>' : ''}${by ? `<span class="by">${by}</span>` : ''}</button>`;
    }).join(''); // prettier-ignore
    $('skip').disabled = !can;
    const skips = (m.votes || []).filter((v) => v[1] === -1).length;
    setText($('meet-note'), m.votes ? (skips ? `${skips} skipped` : '') : !G.alive ? 'The dead do not vote' : m.mine !== undefined ? 'You have voted' : m.step === 'talk' ? 'The vote comes in a moment' : 'Press a name, then Vote'); // prettier-ignore
  };
  ui.meetTime = (left) =>
    $('meet').hidden || setText($('meet-time'), left > 0 ? `${Math.ceil(left / 1000)} s` : '');
  ui.meetTalk = (speaks) => {
    for (const c of $('cards').children) c.classList.toggle('talk', speaks(+c.dataset.i));
  };
  $('cards').onclick = (e) => {
    const b = e.target.closest('.pc');
    if (!b) return;
    const i = +b.dataset.i;
    if (aim) {
      act.say({ q: aim, p: i });
      aim = null;
    } else if (picked === i) {
      act.vote(i);
      picked = -1;
    } else picked = i;
    fx('click', null, { gain: 0.3 });
    ui.meet();
  };
  $('skip').onclick = () => act.vote(-1);

  /* ---------------- talk ---------------- */
  ui.say = (m) => {
    const text = m.x ?? (LINE[m.q] || '').replace('{p}', m.p !== undefined ? name(m.p) : 'someone').replace('{r}', room(m.r)); // prettier-ignore
    const d = document.createElement('div');
    if (m.g) d.className = 'ghost';
    d.innerHTML = `${dye(m.i)} <b>${esc(name(m.i))}</b> ${esc(text)}`;
    const log = $('log');
    log.append(d);
    while (log.children.length > 60) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    fx('say', null, { gain: 0.25 });
    if ($('chat').hidden) ui.toast(`${name(m.i)}: ${text}`, 4200);
  };
  ui.note = (s) => {
    const d = document.createElement('div');
    d.style.color = '#c9a45a';
    d.textContent = s;
    $('log').append(d);
    $('log').scrollTop = 1e6;
  };
  ui.clearLog = () => ($('log').innerHTML = '');
  ui.chat = (on, table) => {
    show($('chat'), on);
    $('chat').classList.toggle('meeting', table);
    show($('type'), !G.open);
    const list = table ? (G.meet?.found !== undefined ? ['found'] : []).concat(['saw', 'duct', 'sus', 'with', 'clear', 'was', 'where', 'skip', 'yes', 'no']) : ['hello', 'start', 'follow', 'yes', 'no']; // prettier-ignore
    const key = list.join() + G.alive;
    if ($('quick').dataset.k === key) return;
    $('quick').dataset.k = key;
    $('quick').innerHTML = list.filter((q) => SAYS.includes(q)).map((q) => `<button data-q="${q}">${QUICK[q] || (q === 'was' ? `I was in the ${room(G.lastRoom)}` : q === 'found' ? 'Say where I found them' : LINE[q])}</button>`).join(''); // prettier-ignore
  };
  $('quick').onclick = (e) => {
    const q = e.target.closest('button')?.dataset.q;
    if (!q) return;
    if (QUICK[q]) {
      aim = aim === q ? null : q;
      picked = -1;
      ui.meet();
    } else if (q === 'was') act.say({ q, r: G.lastRoom });
    else if (q === 'found') act.say({ q, p: G.meet.found, r: G.meet.room });
    else act.say({ q });
  };
  $('type').onsubmit = (e) => {
    e.preventDefault();
    const x = $('typed').value.trim();
    $('typed').value = '';
    if (x) act.say({ x });
    else act.chat(false);
  };
  ui.focusType = () => !G.open && input.kind === 'keys' && setTimeout(() => $('typed').focus(), 30);

  /* ---------------- how it ended ---------------- */
  ui.end = (m) => {
    const won = m.win === 'castaway' ? m.who === G.me : (m.win === 'stow') === (G.role === 'stow') && G.role !== 'watch' && G.role !== 'castaway'; // prettier-ignore
    const why = {
      tasks: 'Every job aboard is done.', caught: 'The last stowaway has gone overboard.', taken: 'There are no longer enough crew to hold the ship.',
      heat: 'The engines burned out.', flood: 'The ship went down.', voted: 'They voted out exactly the wrong person.',
    }[m.why]; // prettier-ignore
    const who =
      m.win === 'crew' ? 'The crew wins' : m.win === 'stow' ? 'The stowaways win' : `${name(m.who)} wins`;
    const rows = m.roles.slice().sort((a, b) => (b[1] === 'stow') - (a[1] === 'stow')).map(([i, role, alive, kills, jobs]) => `<span class="sw ${role === 'stow' ? 'stow' : ''} ${alive ? '' : 'gone'}">${dye(i)}${esc(name(i))}${role === 'crew' ? '' : ` · ${ROLE[role][0]}`}${kills ? ` · ${kills} killed` : role === 'stow' ? '' : ` · ${jobs} jobs`}</span>`).join(''); // prettier-ignore
    const host = G.host === G.me && !G.open;
    $('end').className = 'over' + (won ? '' : ' lost');
    $('end').innerHTML =
      `<div class="sheet"><h2>${who}</h2><p>${why}</p><div class="all">${rows}</div><div class="row">${host ? '<button class="main" data-g="again">Sail again</button>' : ''}<button data-g="stay">Close</button><button data-g="leave">Leave the ship</button></div></div>`;
    $('end').hidden = false;
    return won;
  };
  $('end').onclick = (e) => {
    const g = e.target.closest('button')?.dataset.g;
    if (g === 'again') act.again();
    if (g === 'leave') act.leave();
    if (g) ui.endOff();
  };
  ui.endOff = () => {
    $('end').hidden = true;
    act.focus();
  };

  /* ---------------- sheets: menu, settings, how to, looks ---------------- */
  const sheet = $('sheet');
  const inner = sheet.firstElementChild;
  let shut = null;
  ui.sheet = (html, { cls = '', onclose } = {}) => {
    inner.innerHTML = html;
    sheet.className = 'over ' + cls;
    sheet.hidden = false;
    shut = onclose || null;
    act.focus();
  };
  ui.unsheet = () => {
    if (sheet.hidden) return false;
    sheet.hidden = true;
    const f = shut;
    shut = null;
    f?.();
    act.focus();
    return true;
  };
  sheet.addEventListener('click', (e) => (e.target === sheet || e.target.closest('[data-x]')) && !sheet.classList.contains('look') && ui.unsheet()); // prettier-ignore
  const head = (t) => `<div class="head"><b>${t}</b><button data-x>Close</button></div>`;
  ui.how = () => {
    save.told = true;
    keep();
    ui.sheet(`${head('How to play')}
      <h3>The crew</h3><p>Walk the ship and do the jobs on your list. The arrows on the floor lead to the nearest one. When every job is done, or the last stowaway is overboard, the crew wins.</p>
      <h3>The stowaways</h3><p>You look like everybody else. Kill when nobody is watching, slip away through the ducts, put out the lights, shut doors, and lie well at the table. You win when there are as many of you as of them.</p>
      <h3>Finding a body</h3><p>Report it, or ring the bell in the Mess Hall. Everybody meets at the table, talks, and votes. Whoever gets the most votes goes overboard.</p>
      <h3>Voice</h3><p>On a ship of your own, turn on the microphone: people hear you only when they are near you, and walls muffle you. The dead talk among themselves.</p>
      <h3>Controls</h3>
      <div class="opt">${[['Walk', 'WASD, arrows · left thumb · left stick'], ['Look', 'Mouse · right thumb · right stick'], ['Walk quietly', 'Shift · half stick'], ['Use, do a job', 'E, Space · A'], ['Report', 'R · Y'], ['Kill', 'Q · X'], ['Duct', 'F · B'], ['Sabotage', 'X · right on the cross'], ['Map', 'M, Tab · View'], ['Talk (if held)', 'V · right trigger'], ['See yourself', 'C · press right stick']].map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join('')}</div>`); // prettier-ignore
  };
  ui.settings = () => {
    const tick = (k, t) =>
      `<label>${t}</label><input type="checkbox" data-k="${k}" ${save[k] ? 'checked' : ''}>`;
    const range = (k, t, a, b) => `<label>${t}</label><input type="range" data-k="${k}" min="${a}" max="${b}" step="0.05" value="${save[k]}">`; // prettier-ignore
    ui.sheet(`${head('Settings')}<div class="opt">
      ${range('vol', 'Sound', 0, 1)}${range('voiceVol', 'Voices', 0, 1.5)}${range('sens', 'Looking speed', 0.3, 2.5)}
      ${tick('invert', 'Look upside down')}${tick('push', 'Hold V to talk')}${tick('guide', 'Arrows on the floor')}${tick('names', 'Names over heads')}<label>Camera behind you</label><input type="checkbox" data-k="view" ${save.view === 3 ? 'checked' : ''}>
    </div>`); // prettier-ignore
    inner.querySelector('.opt').oninput = (e) => {
      const k = e.target.dataset.k;
      if (k === 'view') save.view = e.target.checked ? 3 : 1;
      else save[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
      keep();
      act.apply();
      if (k === 'vol') (volume(save.vol, save.voiceVol), fx('tick'));
    };
  };
  ui.menu = () => {
    const people = [...G.roster.values()].filter((p) => !p.b && p.i !== G.me);
    const list = G.net.solo || G.open ? '' : people.map((p) => `<span class="sw">${dye(p.i)}${esc(p.n)}</span><button data-m="${p.i}" class="${G.muted.has(p.i) ? 'on' : ''}">${G.muted.has(p.i) ? 'Muted' : 'Mute'}</button>`).join(''); // prettier-ignore
    ui.sheet(`${head(G.net.solo ? 'Paused' : 'Menu')}<div class="row"><button class="main" data-x>Go on</button><button data-g="set">Settings</button><button data-g="how">How to play</button><button data-g="leave" class="red">Leave the ship</button></div>${list ? `<h3>Voices</h3><div class="set">${list}</div>` : ''}`); // prettier-ignore
    inner.onclick = (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.g === 'set') ui.settings();
      if (b?.dataset.g === 'how') ui.how();
      if (b?.dataset.g === 'leave') (ui.unsheet(), act.leave());
      if (b?.dataset.m) (act.mute(+b.dataset.m), ui.menu());
    };
  };
  ui.look = (l, change, done) => {
    const skins = ['#f1c9a5', '#dba77c', '#b97f55', '#93603b', '#6d4427', '#4a2e1b'];
    const hairs = [
      '#1a1513',
      '#3a241a',
      '#5a3a22',
      '#8a5a2e',
      '#c9a05a',
      '#e6cf9a',
      '#8a2f1a',
      '#9a9a98',
      '#e6e6e2',
      '#a5281e',
      '#2f6f8f',
      '#c86fa0',
    ];
    const row = (t, k, list, f) =>
      `<label>${t}</label><div class="pick" data-k="${k}">${list.map(f).join('')}</div>`;
    const words = (k) => (v) =>
      `<button data-v="${v}" class="${l[k] === v ? 'on' : ''}">${{ m: 'He', f: 'She', none: 'None', full: 'Full', round: 'Round', fire: 'Fire' }[v] || v}</button>`;
    const dyes = (k) => (c, i) =>
      `<button class="dyebtn ${l[k] === i ? 'on' : ''}" data-v="${i}" style="background:${c}" aria-label="${k} ${i + 1}"></button>`;
    ui.sheet(`<div class="head"><b>Your sailor</b><button class="main" data-ok>Done</button></div><div class="opt">
      ${row('Build', 'body', ['m', 'f'], (v) => `<button data-v="${v}" class="${l.body === v ? 'on' : ''}">${v === 'm' ? 'Broad' : 'Slim'}</button>`)}
      ${row('Skin', 'skin', skins, dyes('skin'))}${row('Hair', 'hair', HAIRS, words('hair'))}${row('Hair colour', 'hairCol', hairs, dyes('hairCol'))}
      ${row('Hat', 'hat', HATS, words('hat'))}${row('Beard', 'beard', ['none', 'stubble', 'mustache', 'goatee', 'full'], words('beard'))}${row('Glasses', 'glasses', ['none', 'round', 'aviator', 'shades'], words('glasses'))}
    </div><p>The colour of your clothes is given out aboard, so that no two are alike.</p>`, { cls: 'look', onclose: done }); // prettier-ignore
    inner.onclick = (e) => {
      if (e.target.closest('[data-ok]')) return ui.unsheet();
      const b = e.target.closest('[data-v]');
      if (!b) return;
      const k = b.parentNode.dataset.k;
      l[k] = k === 'skin' || k === 'hairCol' ? +b.dataset.v : b.dataset.v;
      for (const o of b.parentNode.children) o.classList.toggle('on', o === b);
      change();
    };
  };
  sheet.addEventListener('click', () => {}, true);

  /* ---------------- moving about in menus with keys or a controller ---------------- */
  ui.nav = ([dx, dy]) => {
    const layers = ['sheet', 'end', 'map', 'meet', 'port', 'home'];
    const top = layers.map($).find((l) => !l.hidden && (l.id !== 'port' || !l.classList.contains('folded')));
    const list = [...(top || document).querySelectorAll('button, input, select')].concat(top?.id === 'meet' ? [...$('quick').children] : []).filter((b) => !b.disabled && b.offsetParent); // prettier-ignore
    const cur = list.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) return list[0]?.focus();
    if (cur.type === 'range' && dx) {
      cur.value = +cur.value + dx * 0.1;
      return cur.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const a = cur.getBoundingClientRect();
    const [cx, cy] = [a.left + a.width / 2, a.top + a.height / 2];
    let [best, bd] = [null, 1e9];
    for (const b of list) {
      if (b === cur) continue;
      const r = b.getBoundingClientRect();
      const x = Math.max(r.left, Math.min(cx, r.right)) - cx;
      const y = Math.max(r.top, Math.min(cy, r.bottom)) - cy;
      const along = x * dx + y * dy;
      if (along < 4) continue;
      const d = along + (Math.abs(x * dy) + Math.abs(y * dx)) * 3;
      if (d < bd) [best, bd] = [b, d];
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
  };
  ui.name = name;
  ui.room = room;
  ui.colorName = colorName;
  return ui;
}
export { STATIONS };
