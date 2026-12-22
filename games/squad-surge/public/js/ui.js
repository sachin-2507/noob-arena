// Everything drawn over the 3D view: title, hero + mission select, online lobby, loading, the HUD
// (objective, boss bar, team, health, ult, powers, crosshair, hit markers, damage direction, floating
// enemy bars, revive prompts, banners), pause, settings and results. Plain DOM, no framework.
//
//   const ui = createUI(root, { store, audio })
//   ui.on(name, fn) for: solo, online, create, join, startSolo, pick, ready, mission, startOnline, leave,
//                        resume, again, menu, chat, settings, copy
//   ui.show(screen, data)  screens: title | solo | online | lobby | loading | hud | pause | results
//   ui.hud(frame)          every frame while playing (cheap: only touches what changed)

import { HEROES, HERO_IDS, MISSIONS, PAR_TIME } from './data.js';
import { levelFromXp, heroLevelPerks, fmtTime, fmtPing, cleanName, cleanCode, validCode } from './logic.js';
import { CHAT_PINGS } from './protocol.js';

const $ = (root, sel) => root.querySelector(sel);
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const ROLE = {
  volt: 'Speed · Lightning',
  bulwark: 'Tank · Hard-light',
  gravia: 'Control · Gravity',
  morph: 'Brawler · Shapeshift',
};
const KEYS = { attack: 'LMB', p1: 'Q', p2: 'E', ult: 'R' };
const POWER_ICON = {
  volt: { attack: '⚡', p1: '➤', p2: '⌁', ult: '✺' },
  bulwark: { attack: '⬢', p1: '▭', p2: '⬇', ult: '◠' },
  gravia: { attack: '●', p1: '⇡', p2: '☄', ult: '◉' },
  morph: { attack: '⟋', p1: '⬟', p2: '⋀', ult: '⦿' },
};
const DESC = {
  volt: {
    attack: 'Three-hit electric combo.',
    p1: 'Blink forward in a bolt of lightning.',
    p2: 'Lightning jumps between up to five enemies.',
    ult: 'Overload: faster, and everything near you gets shocked.',
  },
  bulwark: {
    attack: 'Shield bash that blocks shots from the front.',
    p1: 'Raise a hard-light wall that stops enemy fire.',
    p2: 'Leap and slam the ground: a shockwave stuns enemies.',
    ult: 'Aegis dome: allies inside take less damage and heal.',
  },
  gravia: {
    attack: 'Rapid graviton bolts at range.',
    p1: 'Lift enemies and cars into the air, helpless.',
    p2: 'Hurl a car, or the lifted enemies, where you aim.',
    ult: 'Singularity: a black hole that drags in and crushes.',
  },
  morph: {
    attack: 'Claw swipes; brutal in beast form.',
    p1: 'Become an armoured beast: tougher, stronger.',
    p2: 'Take flight as a raptor; attack to dive-bomb.',
    ult: 'A roar that stuns enemies and rallies the squad.',
  },
};
const MISSION_ART = {
  nightfall: 'Downtown plaza',
  blackout: 'Power grid',
  lastline: 'Evac zone',
  titanfall: 'Financial district',
};

// Back to the Noob Arena lobby: the lobby's own page when the game runs inside it (/play/...).
const LOBBY_URL = location.pathname.startsWith('/play/') ? '/' : 'https://lobby.noob-arena.workers.dev/';

export function createUI(root, { store, audio }) {
  const portraits = {};
  const handlers = new Map();
  const emit = (n, ...a) => (handlers.get(n) || []).forEach((f) => f(...a));
  const click = () => audio && audio.play('ui', null, { min: 0 });
  root.innerHTML = `
    <div class="layer" id="screen"></div>
    <div class="layer hud" id="hud" hidden></div>
    <div class="layer" id="overlay"></div>
    <div class="toast" id="toast"></div>`;
  const screenEl = $(root, '#screen');
  const hudEl = $(root, '#hud');
  const overlayEl = $(root, '#overlay');
  const toastEl = $(root, '#toast');
  let current = null;
  let soloPick = { heroId: store.get().heroId, missionId: MISSIONS[0].id };

  function on(name, fn) {
    if (!handlers.has(name)) handlers.set(name, []);
    handlers.get(name).push(fn);
  }

  function toast(text, ms = 2200) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  function bind(el) {
    for (const b of el.querySelectorAll('[data-act]'))
      b.addEventListener('click', (e) => {
        e.preventDefault();
        click();
        emit(b.dataset.act, b.dataset.arg, b);
      });
  }

  // ------------------------------------------------------------------------------------------- screens
  function heroCard(id, { selected, taken, small } = {}) {
    const h = HEROES[id];
    const lv = levelFromXp(store.get().xp[id] || 0);
    const perks = heroLevelPerks(lv.level);
    return `<button class="hero-card ${selected ? 'sel' : ''} ${taken ? 'taken' : ''} ${small ? 'small' : ''}" data-act="pickHero" data-arg="${id}" style="--hc:${h.color}">
      <div class="hc-glow"></div>
      ${portraits[id] ? `<img class="hc-art" alt="" src="${portraits[id]}">` : ''}
      <div class="hc-sigil">${POWER_ICON[id].ult}</div>
      <div class="hc-name">${esc(h.name)}</div>
      <div class="hc-role">${ROLE[id]}</div>
      <div class="hc-lv"><span>LV ${lv.level}</span> ${esc(perks.rank)}<i style="width:${Math.round(lv.frac * 100)}%"></i></div>
      ${taken ? `<div class="hc-taken">${esc(taken)}</div>` : ''}
    </button>`;
  }
  function heroDetail(id) {
    const h = HEROES[id];
    const p = h.powers;
    return `<div class="hero-detail" style="--hc:${h.color}">
      <h3>${esc(h.name)}</h3><p class="tag">${esc(h.tagline || ROLE[id])}</p>
      <ul class="powers">${['attack', 'p1', 'p2', 'ult']
        .map(
          (k) =>
            `<li><b class="key">${KEYS[k]}</b><span class="pi">${POWER_ICON[id][k]}</span><div><strong>${esc(p[k].name)}</strong><small>${esc(DESC[id][k])}</small></div></li>`,
        )
        .join('')}</ul>
      ${h.passive ? `<p class="passive">${esc(h.passive)}</p>` : ''}
      <div class="stats"><span>HEALTH <i style="width:${Math.round((h.hp / 380) * 100)}%"></i></span><span>SPEED <i style="width:${Math.round((h.speed / 9) * 100)}%"></i></span></div>
    </div>`;
  }
  function missionList(selected, canPick = true) {
    const stars = store.get().stars;
    return MISSIONS.map(
      (
        m,
        i,
      ) => `<button class="mission ${m.id === selected ? 'sel' : ''}" ${canPick ? `data-act="pickMission" data-arg="${m.id}"` : 'disabled'}>
        <span class="mn">0${i + 1}</span>
        <span class="mt"><strong>${esc(m.name)}</strong><small>${esc(MISSION_ART[m.id] || '')} · par ${fmtTime(PAR_TIME[m.id])}</small></span>
        <span class="ms">${'★'.repeat(stars[m.id] || 0)}<em>${'★'.repeat(3 - (stars[m.id] || 0))}</em></span>
      </button>`,
    ).join('');
  }

  const SCREENS = {
    title(d = {}) {
      const p = store.get();
      // opened from an invite link without a callsign yet: name yourself, then join
      const invite = d.invite
        ? `<button class="btn primary" data-act="inviteJoin" data-arg="${esc(d.invite)}">Join room ${esc(d.invite)} <small>a friend invited you</small></button>`
        : '';
      return `<div class="title-screen">
        <div class="brand"><div class="brand-k">A NOOB ARENA ORIGINAL</div><h1>SQUAD<span>SURGE</span></h1><div class="brand-sub">Four heroes. One city. No backup coming.</div></div>
        <div class="menu">
          <label class="name-field"><span>Callsign</span><input id="nameIn" maxlength="16" value="${esc(p.name)}" placeholder="Enter a name" autocomplete="off" spellcheck="false"></label>
          ${invite}
          <button class="btn ${invite ? '' : 'primary'}" data-act="solo">Play solo <small>with 3 bot heroes</small></button>
          <button class="btn" data-act="online">Play online <small>up to 4 players</small></button>
          <button class="btn ghost" data-act="settings">Settings</button>
          <a class="btn ghost" href="${LOBBY_URL}">‹ All games</a>
        </div>
        <div class="foot">WASD move · Mouse aim · LMB attack · Q / E powers · R ultimate · Space jump · Shift sprint · G revive</div>
      </div>`;
    },
    solo() {
      return `<div class="select-screen">
        <header><button class="back" data-act="menu">‹ Back</button><h2>Choose your hero</h2></header>
        <div class="select-grid">
          <div class="heroes">${HERO_IDS.map((id) => heroCard(id, { selected: id === soloPick.heroId })).join('')}</div>
          <div class="detail">${heroDetail(soloPick.heroId)}</div>
          <div class="missions"><h4>Mission</h4>${missionList(soloPick.missionId)}
            <p class="brief">${esc(MISSIONS.find((m) => m.id === soloPick.missionId).brief)}</p>
            <button class="btn primary big" data-act="startSolo">Deploy</button></div>
        </div>
      </div>`;
    },
    online(d = {}) {
      return `<div class="online-screen">
        <header><button class="back" data-act="menu">‹ Back</button><h2>Play online</h2></header>
        <div class="online-grid">
          <div class="panel"><h4>Start a room</h4><p>Get a code and send it to your friends. Empty seats are filled by bot heroes.</p><button class="btn primary" data-act="create">Create room</button></div>
          <div class="panel"><h4>Join a room</h4><p>Type the code a friend sent you.</p>
            <div class="code-row"><input id="codeIn" maxlength="8" placeholder="CODE" value="${esc(d.code || '')}" autocomplete="off" spellcheck="false"><button class="btn" data-act="join">Join</button></div></div>
        </div>
      </div>`;
    },
    lobby(d) {
      const me = d.players.find((p) => p.id === d.me);
      const taken = Object.fromEntries(
        d.players.filter((p) => p.id !== d.me && p.heroId).map((p) => [p.heroId, p.name]),
      );
      const seats = [...d.players, ...Array.from({ length: Math.max(0, 4 - d.players.length) }, () => null)];
      const allReady = d.players.every((p) => p.ready || p.id === d.host);
      return `<div class="lobby-screen">
        <header><button class="back" data-act="leave">‹ Leave</button><h2>Room <span class="code">${esc(d.code)}</span></h2>
          <button class="btn small" data-act="copy">Copy invite link</button><span class="ping">${esc(fmtPing(d.rtt))}</span></header>
        <div class="lobby-grid">
          <div class="seats">${seats
            .map((p, i) =>
              p
                ? `<div class="seat ${p.ready || p.id === d.host ? 'ready' : ''}" style="--hc:${p.heroId ? HEROES[p.heroId].color : '#556'}"><b>${esc(p.name)}${p.id === d.me ? ' (you)' : ''}</b><span>${p.heroId ? esc(HEROES[p.heroId].name) : 'choosing…'}</span><em>${p.id === d.host ? 'HOST' : p.ready ? 'READY' : 'NOT READY'}</em></div>`
                : `<div class="seat bot"><b>Bot</b><span>joins as a free hero</span><em>SEAT ${i + 1}</em></div>`,
            )
            .join('')}</div>
          <div class="heroes">${HERO_IDS.map((id) => heroCard(id, { selected: me && me.heroId === id, taken: taken[id], small: true })).join('')}</div>
          <div class="missions"><h4>Mission ${d.isHost ? '' : '<small>(host picks)</small>'}</h4>${missionList(d.missionId, d.isHost)}
            ${d.isHost ? `<button class="btn primary big" data-act="startOnline" ${allReady ? '' : 'disabled'}>${allReady ? 'Deploy squad' : 'Waiting for players…'}</button>` : `<button class="btn primary big" data-act="ready">${me && me.ready ? 'Not ready' : 'Ready'}</button>`}
          </div>
        </div>
      </div>`;
    },
    loading(d = {}) {
      const m = MISSIONS.find((x) => x.id === d.missionId) || MISSIONS[0];
      return `<div class="loading-screen"><div class="ld-k">MISSION</div><h2>${esc(m.name)}</h2><p>${esc(m.brief)}</p>
        <div class="bar"><i id="ldBar"></i></div><div class="ld-t" id="ldText">${esc(d.text || 'Loading')}</div></div>`;
    },
    pause(d = {}) {
      return `<div class="pause-screen"><div class="panel">
        <h2>Paused</h2>${d.online ? '<p class="note">The mission keeps running for your squad.</p>' : ''}
        <button class="btn primary" data-act="resume">Resume</button>
        <button class="btn" data-act="settings">Settings</button>
        ${d.online ? `<div class="pings">${CHAT_PINGS.map((p) => `<button class="chip" data-act="chat" data-arg="${esc(p)}">${esc(p)}</button>`).join('')}</div>` : ''}
        <button class="btn ghost" data-act="leave">Leave mission</button></div></div>`;
    },
    results(d) {
      const m = MISSIONS.find((x) => x.id === d.missionId);
      return `<div class="results-screen ${d.won ? 'won' : 'lost'}">
        <div class="res-k">${esc(m ? m.name : '')}</div>
        <h1>${d.won ? 'Mission complete' : 'Mission failed'}</h1>
        ${d.reason && !d.won ? `<p class="reason">${esc(d.reason)}</p>` : ''}
        <div class="stars">${[0, 1, 2].map((i) => `<span class="${i < d.stars ? 'on' : ''}" style="animation-delay:${0.3 + i * 0.25}s">★</span>`).join('')}</div>
        <div class="res-time">${fmtTime(d.time)} <small>par ${fmtTime(PAR_TIME[d.missionId] || 300)}</small></div>
        <table class="res-table"><thead><tr><th>Hero</th><th>Damage</th><th>Takedowns</th><th>Revives</th><th>Downs</th></tr></thead><tbody>
          ${d.team
            .map(
              (t) =>
                `<tr class="${t.me ? 'mine' : ''}" style="--hc:${HEROES[t.heroId].color}"><td><i></i>${esc(t.name)}${t.name !== HEROES[t.heroId].name ? `<small>${esc(HEROES[t.heroId].name)}</small>` : '<small>bot</small>'}</td><td>${Math.round(t.stats.dmg).toLocaleString()}</td><td>${t.stats.kills}</td><td>${t.stats.revives}</td><td>${t.stats.downs}</td></tr>`,
            )
            .join('')}
        </tbody></table>
        <div class="xp">+${d.xp} XP <span>${esc(HEROES[d.heroId].name)} · LV ${d.level}${d.levelUp ? ' <b>LEVEL UP</b>' : ''}</span><div class="bar"><i style="width:${Math.round(d.frac * 100)}%"></i></div></div>
        <div class="res-btns">${d.canAgain ? '<button class="btn primary" data-act="again">Play again</button>' : ''}<button class="btn" data-act="menu">Main menu</button></div>
      </div>`;
    },
  };

  let shownAt = 0;
  function show(name, data) {
    shownAt = performance.now();
    // (under a menu the HUD's prompts and the touch buttons are away, so no finger meant for the menu fires a power)
    root.classList.toggle('in-menu', name !== 'hud' && name !== 'resume');
    if (name === 'resume') {
      // back to the running HUD (keeps its DOM)
      current = 'hud';
      screenEl.innerHTML = '';
      hudEl.hidden = false;
      return;
    }
    current = name;
    if (name === 'hud') {
      screenEl.innerHTML = '';
      hudEl.hidden = false;
      buildHud(data);
      return;
    }
    hudEl.hidden = name !== 'pause';
    screenEl.className = 'layer screen-' + name;
    screenEl.innerHTML = SCREENS[name] ? SCREENS[name](data) : '';
    bind(screenEl);
    // (the hero behind the menu)
    emit(
      'shown',
      name,
      name === 'solo'
        ? soloPick.heroId
        : name === 'lobby'
          ? data.players.find((p) => p.id === data.me)?.heroId
          : null,
    );
    if (name === 'title') {
      const n = $(screenEl, '#nameIn');
      n.addEventListener('change', () => store.update((p) => (p.name = cleanName(n.value))));
    }
    if (name === 'online') {
      const c = $(screenEl, '#codeIn');
      c.addEventListener('input', () => (c.value = cleanCode(c.value)));
      c.addEventListener('keydown', (e) => e.key === 'Enter' && $(screenEl, '[data-act=join]').click());
    }
  }

  // local wiring for the select screens
  on('pickHero', (id) => {
    if (current === 'solo') {
      soloPick.heroId = id;
      show('solo');
    } else if (current === 'lobby') emit('pick', id);
  });
  on('pickMission', (id) => {
    if (current === 'solo') {
      soloPick.missionId = id;
      show('solo');
    } else if (current === 'lobby') emit('mission', id);
  });
  on('startSolo', () => {
    store.update((p) => (p.heroId = soloPick.heroId));
    emit('startSoloGo', { ...soloPick });
  });
  on('join', () => {
    const v = cleanCode($(screenEl, '#codeIn')?.value || '');
    if (!validCode(v)) return toast('Codes are 4 to 8 letters or numbers');
    emit('joinGo', v);
  });
  on('title', () => show('title'));

  // ------------------------------------------------------------------------------------------- settings
  function settingsPanel() {
    shownAt = performance.now();
    const s = store.get().settings;
    overlayEl.innerHTML = `<div class="settings"><div class="panel">
      <h2>Settings</h2>
      <label>Graphics<select id="sQ">${['auto', 'low', 'medium', 'high'].map((q) => `<option ${s.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
      <label>Look sensitivity<input id="sSens" type="range" min="0.2" max="3" step="0.05" value="${s.sens}"><output>${s.sens.toFixed(2)}</output></label>
      <label class="chk"><input id="sInv" type="checkbox" ${s.invertY ? 'checked' : ''}>Invert look up/down</label>
      <label class="chk"><input id="sAim" type="checkbox" ${s.aimAssist ? 'checked' : ''}>Aim assist</label>
      <label>Master volume<input id="sMaster" type="range" min="0" max="1" step="0.05" value="${s.master}"></label>
      <label>Music<input id="sMusic" type="range" min="0" max="1" step="0.05" value="${s.music}"></label>
      <label>Effects<input id="sSfx" type="range" min="0" max="1" step="0.05" value="${s.sfx}"></label>
      <label class="chk"><input id="sFps" type="checkbox" ${s.showFps ? 'checked' : ''}>Show frame rate</label>
      <button class="btn primary" id="sDone">Done</button></div></div>`;
    const read = () =>
      store.update((p) => {
        const S = p.settings;
        S.quality = $(overlayEl, '#sQ').value;
        S.sens = Number($(overlayEl, '#sSens').value);
        S.invertY = $(overlayEl, '#sInv').checked;
        S.aimAssist = $(overlayEl, '#sAim').checked;
        S.master = Number($(overlayEl, '#sMaster').value);
        S.music = Number($(overlayEl, '#sMusic').value);
        S.sfx = Number($(overlayEl, '#sSfx').value);
        S.showFps = $(overlayEl, '#sFps').checked;
        $(overlayEl, 'output').textContent = S.sens.toFixed(2);
      });
    for (const el of overlayEl.querySelectorAll('input,select'))
      el.addEventListener('input', () => (read(), emit('settingsChanged')));
    $(overlayEl, '#sDone').addEventListener('click', () => {
      click();
      overlayEl.innerHTML = '';
    });
  }
  on('settings', settingsPanel);

  // ------------------------------------------------------------------------------------------- HUD
  let H = null;
  function buildHud({ heroId, team, missionId }) {
    const h = HEROES[heroId];
    const m = MISSIONS.find((x) => x.id === missionId);
    hudEl.style.setProperty('--hc', h.color);
    hudEl.innerHTML = `
      <div class="obj"><div class="obj-k">${esc(m.name)}</div><div class="obj-t" id="hObj"></div><div class="obj-bar"><i id="hObjBar"></i></div></div>
      <div class="boss" id="hBoss" hidden><div class="boss-n">WARDEN-9 <small id="hBossPh"></small></div><div class="boss-bar"><i class="lag" id="hBossLag"></i><i id="hBossBar"></i></div></div>
      <div class="team" id="hTeam">${team
        .map(
          (t) =>
            `<div class="tm" data-id="${esc(t.id)}" style="--hc:${HEROES[t.heroId].color}"><span class="tm-i">${POWER_ICON[t.heroId].ult}</span><div><b>${esc(t.name)}</b><div class="tm-bar"><i></i></div></div><em></em></div>`,
        )
        .join('')}</div>
      <div class="xhair" id="hX"><i></i><i></i><i></i><i></i><b></b></div>
      <div class="hitm" id="hHit"></div>
      <div class="dmg-dir" id="hDmg"></div>
      <div class="vign" id="hVig"></div>
      <div class="bars" id="hBars"></div>
      <div class="banner" id="hBan"><div class="bn-k"></div><div class="bn-t"></div></div>
      <div class="prompt" id="hPrompt"></div>
      <div class="downed" id="hDown" hidden><h3>You are down</h3><p id="hDownT"></p><div class="bar"><i id="hRev"></i></div></div>
      <div class="me">
        <div class="me-name">${esc(h.name)} <small id="hForm"></small></div>
        <div class="hp"><i class="lag" id="hHpLag"></i><i id="hHp"></i><span id="hHpT"></span></div>
      </div>
      <div class="pwbar">${['attack', 'p1', 'p2']
        .map(
          (k) =>
            `<div class="pw" id="hP_${k}"><span class="pw-i">${POWER_ICON[heroId][k]}</span><b>${KEYS[k]}</b><i class="cd"></i><em></em></div>`,
        )
        .join('')}
        <div class="pw ult" id="hP_ult"><span class="pw-i">${POWER_ICON[heroId].ult}</span><b>${KEYS.ult}</b><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" class="ring-bg"/><circle cx="32" cy="32" r="29" class="ring" id="hUltRing"/></svg><em id="hUltT"></em></div>
      </div>
      <div class="feed" id="hFeed"></div>
      <div class="fps" id="hFps"></div>
      <div class="score" id="hScore" hidden></div>`;
    H = {
      obj: $(hudEl, '#hObj'),
      objBar: $(hudEl, '#hObjBar'),
      boss: $(hudEl, '#hBoss'),
      bossBar: $(hudEl, '#hBossBar'),
      bossLag: $(hudEl, '#hBossLag'),
      bossPh: $(hudEl, '#hBossPh'),
      team: new Map(
        [...hudEl.querySelectorAll('.tm')].map((el) => [
          el.dataset.id,
          { el, bar: el.querySelector('.tm-bar i'), st: el.querySelector('em') },
        ]),
      ),
      x: $(hudEl, '#hX'),
      hit: $(hudEl, '#hHit'),
      dmg: $(hudEl, '#hDmg'),
      vig: $(hudEl, '#hVig'),
      bars: $(hudEl, '#hBars'),
      ban: $(hudEl, '#hBan'),
      prompt: $(hudEl, '#hPrompt'),
      down: $(hudEl, '#hDown'),
      downT: $(hudEl, '#hDownT'),
      rev: $(hudEl, '#hRev'),
      hp: $(hudEl, '#hHp'),
      hpLag: $(hudEl, '#hHpLag'),
      hpT: $(hudEl, '#hHpT'),
      form: $(hudEl, '#hForm'),
      pw: Object.fromEntries(['attack', 'p1', 'p2', 'ult'].map((k) => [k, $(hudEl, '#hP_' + k)])),
      ultRing: $(hudEl, '#hUltRing'),
      ultT: $(hudEl, '#hUltT'),
      feed: $(hudEl, '#hFeed'),
      fps: $(hudEl, '#hFps'),
      score: $(hudEl, '#hScore'),
      barPool: [],
      cache: {},
      hpLagV: 1,
      bossLagV: 1,
    };
  }
  const set = (key, el, fn, v) => {
    if (H.cache[key] === v) return;
    H.cache[key] = v;
    fn(el, v);
  };
  const txt = (el, v) => (el.textContent = v);
  const width = (el, v) => (el.style.width = (v * 100).toFixed(1) + '%');

  function hud(f) {
    if (!H) return;
    const dt = f.dt || 0.016;
    set('obj', H.obj, txt, f.objective?.text || '');
    set('objBar', H.objBar, width, Math.round((f.objective?.progress || 0) * 200) / 200);
    // boss
    const b = f.boss;
    set('bossOn', H.boss, (el, v) => (el.hidden = !v), !!b);
    if (b) {
      set('bossBar', H.bossBar, width, Math.round(b.frac * 400) / 400);
      H.bossLagV = Math.max(b.frac, H.bossLagV - dt * 0.15);
      H.bossLag.style.width = (H.bossLagV * 100).toFixed(1) + '%';
      set(
        'bossPh',
        H.bossPh,
        txt,
        b.enraged ? 'OVERHEATING' : b.staggered ? 'CORE EXPOSED' : `PHASE ${b.phase + 1}`,
      );
      H.boss.classList.toggle('stag', !!b.staggered);
    }
    // me
    const me = f.me;
    const frac = Math.max(0, me.hp / me.maxHp);
    set('hp', H.hp, width, Math.round(frac * 300) / 300);
    H.hpLagV = Math.max(frac, H.hpLagV - dt * 0.4);
    H.hpLag.style.width = (H.hpLagV * 100).toFixed(1) + '%';
    set('hpT', H.hpT, txt, `${Math.max(0, Math.ceil(me.hp))} / ${me.maxHp}`);
    set('low', hudEl, (el, v) => el.classList.toggle('low', v), frac < 0.3 && !me.down);
    set('form', H.form, txt, me.form && me.form !== 'human' ? me.form.toUpperCase() + ' FORM' : '');
    for (const k of ['attack', 'p1', 'p2']) {
      const cd = me.cd[k] || 0;
      const max = me.cdMax[k] || 1;
      const el = H.pw[k];
      set(
        'cd' + k,
        el,
        (e, v) => {
          e.classList.toggle('cooling', v > 0);
          e.querySelector('.cd').style.transform = `scaleY(${v})`;
          e.querySelector('em').textContent = v > 0 && cd > 0.3 ? Math.ceil(cd) : '';
        },
        k === 'attack' ? 0 : Math.round((cd / max) * 60) / 60,
      );
    }
    const ult = Math.min(1, me.ult / 100);
    set(
      'ult',
      H.ultRing,
      (e, v) => (e.style.strokeDashoffset = String(182.2 * (1 - v))),
      Math.round(ult * 200) / 200,
    );
    set('ultReady', H.pw.ult, (e, v) => e.classList.toggle('ready', v), ult >= 1);
    set('ultT', H.ultT, txt, ult >= 1 ? 'READY' : Math.floor(ult * 100) + '%');
    // team
    for (const t of f.team) {
      const r = H.team.get(t.id);
      if (!r) continue;
      set('tm' + t.id, r.bar, width, Math.round(Math.max(0, t.hp / t.maxHp) * 100) / 100);
      set('tms' + t.id, r.st, txt, t.down ? `DOWN ${Math.ceil(t.deadT)}` : t.bot ? 'BOT' : '');
      set('tmd' + t.id, r.el, (e, v) => e.classList.toggle('isdown', v), !!t.down);
    }
    // crosshair: spreads with movement, turns red over an enemy
    set('xh', H.x, (e, v) => e.classList.toggle('on-enemy', v), !!f.aimEnemy);
    set('xs', H.x, (e, v) => e.style.setProperty('--sp', v + 'px'), Math.round(f.spread || 0));
    // downed overlay
    set('down', H.down, (e, v) => (e.hidden = !v), !!me.down);
    if (me.down) {
      set(
        'downT',
        H.downT,
        txt,
        me.revivedBy
          ? `${me.revivedBy} is reviving you…`
          : `Respawning in ${Math.ceil(me.deadT)} s · hold on for a revive`,
      );
      H.rev.style.width = Math.min(100, (me.reviveT / 3) * 100) + '%';
    }
    set(
      'prompt',
      H.prompt,
      (e, v) => {
        e.innerHTML = v;
        e.classList.toggle('show', !!v);
      },
      f.prompt || '',
    );
    // floating enemy bars
    const bars = f.bars || [];
    while (H.barPool.length < bars.length) {
      const el = document.createElement('div');
      el.className = 'ebar';
      el.innerHTML = '<i></i>';
      H.bars.appendChild(el);
      H.barPool.push(el);
    }
    H.barPool.forEach((el, i) => {
      const b2 = bars[i];
      if (!b2 || !b2.screen) {
        el.style.display = 'none';
        return;
      }
      el.style.display = '';
      el.style.transform = `translate(${b2.screen.x.toFixed(0)}px, ${b2.screen.y.toFixed(0)}px) scale(${b2.screen.scale.toFixed(2)})`;
      el.firstChild.style.width = (b2.frac * 100).toFixed(0) + '%';
      el.className = 'ebar' + (b2.type === 'brute' ? ' big' : '');
    });
    // damage vignette
    H.vig.style.opacity = String(
      Math.min(
        1,
        (f.hurt || 0) + (frac < 0.3 && !me.down ? 0.35 + 0.15 * Math.sin(performance.now() / 180) : 0),
      ),
    );
    if (f.fps != null) set('fps', H.fps, txt, f.fps ? `${f.fps} FPS` : '');
    // scoreboard
    set('scoreOn', H.score, (e, v) => (e.hidden = !v), !!f.scoreboard);
    if (f.scoreboard)
      set(
        'scoreT',
        H.score,
        (e, v) => (e.innerHTML = v),
        `<table><tr><th></th><th>DMG</th><th>KO</th><th>REV</th><th>DOWN</th><th>PING</th></tr>${f.team
          .map(
            (t) =>
              `<tr style="--hc:${HEROES[t.heroId].color}"><td><i></i>${esc(t.name)}</td><td>${Math.round(t.stats.dmg)}</td><td>${t.stats.kills}</td><td>${t.stats.revives}</td><td>${t.stats.downs}</td><td>${t.bot ? 'BOT' : esc(fmtPing(t.rtt))}</td></tr>`,
          )
          .join('')}</table>`,
      );
  }

  function hitmarker(kind = 'hit') {
    if (!H) return;
    H.hit.className = 'hitm';
    void H.hit.offsetWidth;
    H.hit.className = 'hitm show ' + kind;
  }
  function damageFrom(angle) {
    if (!H) return;
    const el = document.createElement('i');
    el.style.transform = `rotate(${angle}rad)`;
    H.dmg.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
  function banner(kicker, text, ms = 2600) {
    if (!H) return;
    H.ban.querySelector('.bn-k').textContent = kicker;
    H.ban.querySelector('.bn-t').textContent = text;
    H.ban.className = 'banner';
    void H.ban.offsetWidth;
    H.ban.className = 'banner show';
    clearTimeout(banner.t);
    banner.t = setTimeout(() => H && H.ban.classList.remove('show'), ms);
  }
  function feed(html, cls = '') {
    if (!H) return;
    const el = document.createElement('div');
    el.className = 'fd ' + cls;
    el.innerHTML = html;
    H.feed.prepend(el);
    while (H.feed.children.length > 5) H.feed.lastChild.remove();
    setTimeout(() => el.classList.add('out'), 4200);
    setTimeout(() => el.remove(), 5000);
  }
  function loading(frac, text) {
    window.__ssBeat?.(); // still loading: the boot watchdog in index.html waits
    const b = $(screenEl, '#ldBar');
    if (b) b.style.width = Math.round(frac * 100) + '%';
    const t = $(screenEl, '#ldText');
    if (t && text) t.textContent = text;
  }
  function closeOverlay() {
    overlayEl.innerHTML = '';
  }

  /** Hero portraits arrive after the menus are up: remember them and drop them into any visible card. */
  function setPortraits(map) {
    Object.assign(portraits, map);
    for (const card of root.querySelectorAll('.hero-card[data-arg]')) {
      const url = portraits[card.dataset.arg];
      if (!url || card.querySelector('.hc-art')) continue;
      const img = document.createElement('img');
      img.className = 'hc-art';
      img.alt = '';
      img.src = url;
      card.querySelector('.hc-glow').after(img);
    }
  }

  // ------------------------------------------------------------------------------------------- controller in menus
  // D-pad / left stick moves between buttons, A presses, B goes back, Start resumes from pause.
  // Gameplay reads the pad in input.js; this only acts while a menu, pause or settings panel is up.
  {
    const prev = [];
    let seen = false,
      used = false,
      repeatAt = 0,
      heldDir = '',
      lastKey = '';
    const keyOf = (el) => (el ? (el.dataset.act || el.id || '') + '|' + (el.dataset.arg || '') : '');
    const activeRoot = () =>
      overlayEl.firstElementChild
        ? overlayEl
        : current && current !== 'hud' && current !== 'loading'
          ? screenEl
          : null;
    const items = (r) =>
      [...r.querySelectorAll('button, a[href], input, select')].filter(
        (el) => el.offsetParent !== null && !el.disabled,
      );
    const setFocus = (el) => {
      for (const x of root.querySelectorAll('.padFocus')) x.classList.remove('padFocus');
      el.classList.add('padFocus');
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest' });
      lastKey = keyOf(el);
    };
    const move = (r, dir) => {
      const list = items(r);
      if (!list.length) return;
      const cur = document.activeElement;
      if (!list.includes(cur)) return setFocus(r.querySelector('.btn.primary:not([disabled])') || list[0]);
      if (dir === 'left' || dir === 'right') {
        // sliders and drop-downs change with left / right
        const d = dir === 'right' ? 1 : -1;
        if (cur.type === 'range') {
          const st = Number(cur.step) || 0.05;
          cur.value = Math.min(Number(cur.max), Math.max(Number(cur.min), Number(cur.value) + d * st));
          cur.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        if (cur.tagName === 'SELECT') {
          cur.selectedIndex = Math.min(cur.options.length - 1, Math.max(0, cur.selectedIndex + d));
          cur.dispatchEvent(new Event('input', { bubbles: true }));
          cur.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
      }
      const a = cur.getBoundingClientRect();
      const ax = a.left + a.width / 2,
        ay = a.top + a.height / 2;
      let best = null,
        bestD = Infinity;
      for (const el of list) {
        if (el === cur) continue;
        const b = el.getBoundingClientRect();
        const dx = b.left + b.width / 2 - ax,
          dy = b.top + b.height / 2 - ay;
        const along = { up: -dy, down: dy, left: -dx, right: dx }[dir];
        const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
        if (along <= 2) continue;
        const dd = along + across * 2.2;
        if (dd < bestD) ((bestD = dd), (best = el));
      }
      if (best) setFocus(best);
    };
    const back = (r) => {
      if (r === overlayEl) return $(overlayEl, '#sDone')?.click();
      const b = $(r, '[data-act=resume]') || $(r, '.back[data-act=menu]');
      if (b) b.click();
    };
    const poll = (now) => {
      requestAnimationFrame(poll);
      const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
      const pad =
        pads.find((p) => p && p.connected && p.mapping === 'standard') || pads.find((p) => p && p.connected);
      if (!pad) return;
      const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      // a button already held when the pad is first seen (or when a menu opens) is not a press
      const hit = (i) => seen && b(i) && !prev[i];
      const ax = pad.axes[0] || 0,
        ay = pad.axes[1] || 0;
      const dir =
        b(12) || ay < -0.55
          ? 'up'
          : b(13) || ay > 0.55
            ? 'down'
            : b(14) || ax < -0.55
              ? 'left'
              : b(15) || ax > 0.55
                ? 'right'
                : '';
      const r = activeRoot();
      if (r && now - shownAt > 150) {
        // a re-drawn screen (picking a hero redraws it) keeps the controller's place
        if (used && !r.contains(document.activeElement)) {
          const list = items(r);
          const el =
            list.find((x) => keyOf(x) === lastKey) ||
            r.querySelector('.btn.primary:not([disabled])') ||
            list.find((x) => x.tagName !== 'INPUT');
          if (el) setFocus(el);
        }
        if (dir && (dir !== heldDir || now >= repeatAt)) {
          repeatAt = now + (dir !== heldDir ? 320 : 110);
          move(r, dir);
        }
        const cur = document.activeElement;
        if (hit(0) && r.contains(cur) && cur !== document.body) {
          if (cur.tagName === 'SELECT' || cur.type === 'range') move(r, 'right');
          else cur.click();
        } else if (hit(1)) back(r);
        else if (hit(9) && current === 'pause' && r === screenEl) back(r);
      }
      if (dir || pad.buttons.some((x) => x.pressed)) used = true;
      heldDir = dir;
      pad.buttons.forEach((x, i) => (prev[i] = x.pressed));
      seen = true;
    };
    requestAnimationFrame(poll);
    addEventListener('pointerdown', () => {
      used = false;
      for (const x of root.querySelectorAll('.padFocus')) x.classList.remove('padFocus');
    });
  }

  return {
    on,
    show,
    setPortraits,
    hud,
    hitmarker,
    damageFrom,
    banner,
    feed,
    toast,
    loading,
    closeOverlay,
    get screen() {
      return current;
    },
    get nameValue() {
      const n = $(screenEl, '#nameIn');
      return n ? cleanName(n.value) : store.get().name;
    },
    hideHud() {
      hudEl.hidden = true;
      H = null;
      hudEl.innerHTML = '';
    },
  };
}
