/* Online play: rooms over WebSocket, host/owner sync and host migration. */

/* ================= networking ================= */
function stateOf(c) {
  const f =
    (c.shield > 0 ? 1 : 0) |
    (c.frozen > 0 ? 2 : 0) |
    (c.slow > 0 ? 4 : 0) |
    (c.ko ? 8 : 0) |
    (c.spawnProt > 0 ? 16 : 0) |
    (c.onGround ? 32 : 0);
  const rag = c.state === 'ragdoll';
  const s = {
    a: c.active ? 1 : 0,
    p: v3(c.pos),
    v: v3(c.vel),
    y: r2(c.yaw),
    st: rag ? 1 : 0,
    ch: c.charging ? r2(c.charge) : 0,
    sel: TYPES.indexOf(c.sel),
    hp: Math.round(c.hp),
    g: c.isPlayer ? r2(camPitch) : 0,
    f,
  };
  if (rag) {
    const J = [];
    for (let i = 0; i < 15; i++) J.push(r2(c.J[i].x), r2(c.J[i].y), r2(c.J[i].z));
    s.J = J;
  }
  return s;
}
function netState(c, s) {
  const was = c.active;
  c.active = !!s.a;
  c.here = c.root.visible = c.active;
  if (!c.active) {
    c.held.visible = c.bub.visible = false;
    return;
  }
  c.np.fromArray(s.p);
  c.vel.fromArray(s.v);
  c.nyaw = s.y;
  c.charging = s.ch > 0;
  c.charge = s.ch;
  c.sel = TYPES[s.sel] || 'water';
  c.hp = s.hp;
  c.gaze = +s.g || 0;
  const f = s.f | 0;
  if (c.shield > 0 && !(f & 1) && !(f & 8)) popBubble(c);
  c.shield = f & 1 ? 1 : 0;
  c.frozen = f & 2 ? 1 : 0;
  c.slow = f & 4 ? 1 : 0;
  c.ko = !!(f & 8);
  c.spawnProt = f & 16 ? 1 : 0;
  c.onGround = !!(f & 32);
  if (s.st === 1 && Array.isArray(s.J) && s.J.length === 45) {
    c.nJ = s.J;
    if (c.state !== 'ragdoll') {
      c.state = 'ragdoll';
      c.ragT = 0;
    }
  } else {
    c.nJ = null;
    if (c.state === 'ragdoll') {
      for (let i = 0; i < 15; i++) c.S[i].copy(c.J[i]);
      c.state = 'getup';
      c.gT = 0;
    }
  }
  if (!was || !c.seen || c.pos.distanceTo(c.np) > 6) {
    c.seen = true;
    c.pos.copy(c.np);
    c.yaw = c.nyaw;
    if (c.state !== 'ragdoll') {
      c.state = 'alive';
      c.pose(0);
      for (let i = 0; i < 15; i++) c.J[i].copy(c.T[i]);
    }
  }
}
const _nv = new V3();
function remoteUpdate(c, dt) {
  if (!c.seen) return;
  c.throwAnim -= dt;
  c.squint -= dt;
  c.blink -= dt;
  if (c.blink < 0) c.blink = 2 + Math.random() * 3;
  c.stun -= dt;
  if (c.state === 'ragdoll') {
    if (c.nJ) {
      const k = 1 - Math.exp(-dt * 16);
      for (let i = 0; i < 15; i++) {
        _nv.set(c.nJ[i * 3], c.nJ[i * 3 + 1], c.nJ[i * 3 + 2]);
        if (c.J[i].distanceTo(_nv) > 3) c.J[i].copy(_nv);
        else c.J[i].lerp(_nv, k);
      }
    }
    c.pos.set(c.J[PEL].x, groundAt(c.J[PEL].x, c.J[PEL].z, c.J[PEL].y), c.J[PEL].z);
    c.ragT = (c.ragT || 0) + dt;
  } else {
    c.np.x += c.vel.x * dt;
    c.np.z += c.vel.z * dt;
    c.pos.lerp(c.np, 1 - Math.exp(-dt * 12));
    let dy = c.nyaw - c.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c.yaw += dy * Math.min(1, dt * 14);
    springs(c, dt);
    if (!c.frozen) c.pose(dt);
    if (c.state === 'getup') {
      c.gT += dt;
      const e = ease(Math.min(c.gT / 0.5, 1));
      for (let i = 0; i < 15; i++) c.J[i].lerpVectors(c.S[i], c.T[i], e);
      if (c.gT >= 0.5) c.state = 'alive';
    } else if (!c.frozen) for (let i = 0; i < 15; i++) c.J[i].copy(c.T[i]);
  }
}
function addRemote(id, name) {
  let c = charById.get(id);
  if (c) return c;
  c = new Char(id, 'remote', name || 'Otter', {
    fur: 0,
    acc: 0,
    col: chars.filter((x) => x.kind === 'remote').length + 1,
  });
  return c;
}
function removeRemote(id) {
  const c = charById.get(id);
  if (!c || c.kind !== 'remote') return;
  feed(null, `${c.name} left the room`, false, true);
  c.destroy();
  if (isHost() && (state === 'play' || state === 'paused')) syncBots();
  updateLobby();
}
function setHost(h) {
  const was = isHost();
  NET.host = h;
  if (!was && isHost()) {
    for (const b of bots) {
      for (let i = 0; i < 15; i++) b.P[i].copy(b.J[i]);
      b.aiT = 0;
      b.acc = 0;
      b.target = null;
      b.goal = null;
      if (b.ko) b.respawnT = 2;
      if (b.seen) b.pos.copy(b.np);
      b.vel.set(0, 0, 0);
    }
    if (NET.on) feed(null, 'You are now hosting the bots', false, true);
  }
  if (state === 'over' && was !== isHost()) {
    overButtons();
    padFocus(isHost() ? 'again' : 'tomenu');
  }
  updateLobby();
}
function sayHi(to) {
  send({ t: 'hi', to, n: myName(), lk: player.look });
}
function myName() {
  return (
    $('nm')
      .value.trim()
      .replace(/[^\p{L}\p{N} _.-]/gu, '') || 'Otter'
  ).slice(0, 14);
}
function onPeer(from, m) {
  if (!m || typeof m.t !== 'string') return;
  const fc = charById.get(from);
  switch (m.t) {
    case 'hi': {
      const c = addRemote(from, m.n);
      c.setName(String(m.n || 'Otter').slice(0, 14));
      if (m.lk) c.setLook(m.lk);
      updateLobby();
      break;
    }
    case 's':
      if (fc && fc.kind === 'remote') netState(fc, m);
      break;
    case 'w':
      if (from !== NET.host) break;
      if ((state === 'play' || state === 'paused') && typeof m.T === 'number') matchT = m.T;
      if (Array.isArray(m.b))
        m.b.forEach((s, i) => {
          const b = bots[i];
          if (b && !owned(b)) netState(b, s);
        });
      if (Array.isArray(m.ba))
        m.ba.forEach((a, i) => {
          const b = balls[i];
          if (b && a) {
            b.np = b.np || new V3();
            b.np.set(a[0], a[1], a[2]);
            b.vel.set(a[3], a[4], a[5]);
          }
        });
      if (supply && m.sd) {
        supply.nb = m.sd[1];
        if (supply.falling) supply.pos.y = lerp(supply.pos.y, m.sd[0], 0.5);
      }
      break;
    case 'th': {
      const c = charById.get(m.c);
      if (c && Array.isArray(m.o)) {
        launch(c, m.ty, V(m.o), V(m.v));
        c.throwAnim = 0.3;
        c.charging = false;
        sfx('throw', c.pos, 0.8);
      }
      break;
    }
    case 'dm': {
      const c = charById.get(m.v),
        s = m.s ? charById.get(m.s) : null;
      if (!c || owned(c)) break;
      c.jigT = time;
      if (s && s !== c && (m.h || m.a > 15)) s.happyT = time;
      const d = V(m.d || [0, 0, 1]);
      if (c.state !== 'ragdoll') {
        if (m.h) {
          c.hVel.addScaledVector(d, 9);
          c.hVel.y += 2.5;
          c.squint = 0.7;
        } else c.tVel.addScaledVector(d, 3);
      }
      if (m.h && s) s.faces++;
      hitFeedback(c, m.a, !!m.h, s);
      break;
    }
    case 'ko': {
      const v = charById.get(m.v),
        s = m.s ? charById.get(m.s) : null;
      if (!v) break;
      v.deaths++;
      v.ko = true;
      if (s && s !== v) {
        s.kos++;
        s.happyT = time;
        s.waveT = time + 0.15;
        if (s.isPlayer) {
          s.score += 100;
          banner('SOAKED!', v.name);
        }
      }
      feed(s && s !== v ? s.name : null, v.name, s && s.isPlayer);
      sfx('ko', v.J[CH], 1);
      checkWin();
      break;
    }
    case 'ab': {
      const c = charById.get(m.c);
      if (c && AB[m.a]) abilityFx(c, m.a, V(m.aim), V(m.p), m.y);
      break;
    }
    case 'op':
      if (isHost()) {
        const cr = crateById(m.i);
        if (cr && !cr.open) openCrate(cr);
      }
      break;
    case 'cr': {
      const cr = crateById(m.i);
      if (cr) crateFx(cr);
      if (Array.isArray(m.it)) m.it.forEach(addItem);
      break;
    }
    case 'crb': {
      const cr = crateById(m.i);
      if (cr) crateBack(cr);
      break;
    }
    case 'it':
      if (Array.isArray(m.it)) m.it.forEach(addItem);
      break;
    case 'pk':
      if (isHost()) grantPick(m.id, m.c);
      break;
    case 'pd': {
      const it = items.find((x) => x.id === m.id);
      if (it) removeItem(it);
      if (m.c === player.id && validItem(m.d)) applyItem(player, m.d);
      break;
    }
    case 'sp':
      if (Array.isArray(m.p)) {
        supplyN = m.n;
        spawnSupply(V(m.p), m.n);
      }
      break;
    case 'go':
      if (DIFFS[m.d]) {
        diffKey = m.d;
        DIFF = DIFFS[m.d];
      }
      startMatch();
      break;
    case 'end':
      if (state === 'play' || state === 'paused') endMatch(charById.get(m.w));
      break;
    case 'sy':
      applySync(m);
      break;
  }
}
function sendSync(to) {
  send({
    t: 'sy',
    to,
    on: state === 'play' || state === 'paused',
    T: matchT,
    d: diffKey,
    k: chars.map((c) => [c.id, c.kos, c.deaths, c.faces]),
    op: crates.filter((c) => c.open && !c.drop).map((c) => c.id),
    it: items.map((o) => ({ id: o.id, d: o.d, p: v3(o.pos), v: [0, 0, 0] })),
    sd: supply && supply.falling ? { p: v3(supply.pos), n: supply.n, nb: supply.nb } : null,
  });
}
function applySync(m) {
  if (DIFFS[m.d]) {
    diffKey = m.d;
    DIFF = DIFFS[m.d];
  }
  if (!m.on) return;
  startMatch();
  matchT = m.T;
  for (const [id, k, d, f] of m.k || []) {
    const c = charById.get(id);
    if (c) {
      c.kos = k;
      c.deaths = d;
      c.faces = f;
    }
  }
  for (const i of m.op || []) {
    const cr = crateById(i);
    if (cr) crateFx(cr, true);
  }
  for (const o of m.it || []) addItem(o);
  if (m.sd) {
    supplyN = m.sd.n;
    spawnSupply(V(m.sd.p), m.sd.n);
    supply.pos.y = m.sd.p[1];
    supply.nb = m.sd.nb;
  }
}
function netConnect(code, retry = false) {
  if (NET.ws) netClose();
  if (!retry) {
    NET.rejoin = null;
    NET.tries = 0;
  }
  code = code
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  if (code.length < 4) {
    note('Room codes are 4 to 8 letters.', true);
    return;
  }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  let ws;
  try {
    ws = new WebSocket(
      `${proto}//${location.host}${location.pathname.replace(/[^/]*$/, '')}ws/${code}?name=${encodeURIComponent(myName())}`,
    );
  } catch (e) {
    note("Online rooms work on the game's Cloudflare link, not here.", true);
    return;
  }
  NET.ws = ws;
  NET.room = code;
  note('Connecting to room ' + code + '…');
  const to = setTimeout(() => {
    if (ws.readyState !== 1) {
      try {
        ws.close();
      } catch (e) {}
      note('Could not reach the room. Online play works on the Cloudflare link.', true);
    }
  }, 7000);
  // keepalive: the room drops players that go quiet, and a connection that died without closing
  // (a phone that lost its signal) is noticed here and reconnected
  let lastRx = Date.now();
  const keep = setInterval(() => {
    if (ws.readyState > 1) return clearInterval(keep);
    if (ws.readyState !== 1) return;
    if (Date.now() - lastRx > 25000) {
      clearInterval(keep);
      const h = ws.onclose;
      ws.onclose = null;
      try {
        ws.close();
      } catch (e) {}
      if (h) h();
      return;
    }
    try {
      ws.send('{"t":"ping"}');
    } catch (e) {}
  }, 10000);
  ws.onopen = () => {
    clearTimeout(to);
    lastRx = Date.now();
  };
  ws.onmessage = (e) => {
    lastRx = Date.now();
    let m;
    try {
      m = JSON.parse(e.data);
    } catch (x) {
      return;
    }
    if (m.f) onPeer(m.f, m.m);
    else onServer(m);
  };
  ws.onclose = () => {
    clearTimeout(to);
    if (NET.ws !== ws) return;
    const was = NET.on;
    netReset();
    // the connection dropped (phone switched apps, network changed): try to get back into the room
    if ((was || NET.rejoin) && (NET.tries || 0) < 4) {
      NET.rejoin = code;
      NET.tries = (NET.tries || 0) + 1;
      if (state === 'play' || state === 'paused') feed(null, 'Connection lost. Reconnecting…', false, true);
      note('Connection lost. Reconnecting…');
      const again = () => NET.rejoin === code && !NET.ws && netConnect(code, true);
      if (document.hidden) {
        const onShow = () => {
          if (document.hidden) return;
          removeEventListener('visibilitychange', onShow);
          setTimeout(again, 300);
        };
        addEventListener('visibilitychange', onShow);
      } else setTimeout(again, 700 * NET.tries);
      return;
    }
    if (was || NET.rejoin) {
      NET.rejoin = null;
      NET.tries = 0;
      toMenu();
      note('Disconnected from the room.', true);
    } else
      note(
        'Could not join. The room may be full (6 max), or this copy of the game is not running on your Cloudflare link.',
        true,
      );
  };
}
function onServer(m) {
  if (m.t === 'welcome') {
    NET.on = true;
    NET.rejoin = null;
    NET.tries = 0;
    NET.id = m.id;
    charById.delete(player.id);
    player.id = m.id;
    charById.set(m.id, player);
    NET.host = m.host;
    if (state === 'over') overButtons();
    for (const p of m.peers) if (p.id !== m.id) addRemote(p.id, p.name);
    sayHi();
    note('');
    if (!isHost()) for (const b of bots) b.seen = false;
    try {
      history.replaceState(null, '', '?room=' + NET.room);
    } catch (e) {}
    if (isHost()) {
      for (const b of bots) if (!b.active) spawnFar(b);
    }
    showLobby();
    initAudio();
  } else if (m.t === 'join') {
    const c = addRemote(m.id, m.name);
    setHost(m.host);
    sayHi(m.id);
    if (isHost()) {
      sendSync(m.id);
      if (state === 'play' || state === 'paused') syncBots();
    }
    feed(null, `${c.name} joined the room`, false, true);
    updateLobby();
  } else if (m.t === 'leave') {
    if (m.host) setHost(m.host);
    removeRemote(m.id);
  }
}
function netReset() {
  NET.on = false;
  NET.ws = null;
  NET.host = null;
  for (const b of bots) {
    for (let i = 0; i < 15; i++) b.P[i].copy(b.J[i]);
    b.seen = true;
    b.aiT = 0;
    if (b.ko) b.respawnT = 2;
  }
  for (const c of [...chars]) if (c.kind === 'remote') c.destroy();
  charById.delete(player.id);
  player.id = 'me';
  charById.set('me', player);
  NET.id = null;
  try {
    history.replaceState(null, '', location.pathname);
  } catch (e) {}
  showLobby();
}
function netClose() {
  NET.rejoin = null; // leaving on purpose: no reconnecting
  NET.tries = 0;
  const ws = NET.ws;
  NET.ws = null;
  netReset();
  if (ws)
    try {
      ws.close();
    } catch (e) {}
}
function netTick(rdt) {
  if (!NET.on) return;
  NET.sendT -= rdt;
  if (NET.sendT <= 0) {
    NET.sendT = 0.05;
    const s = stateOf(player);
    s.t = 's';
    send(s);
  }
  if (isHost()) {
    NET.snapT -= rdt;
    if (NET.snapT <= 0) {
      NET.snapT = 0.08;
      send({
        t: 'w',
        T: Math.round(matchT * 10) / 10,
        b: bots.map(stateOf),
        ba: balls.map((b) => [...v3(b.pos), ...v3(b.vel)]),
        sd: supply && supply.falling ? [r2(supply.pos.y), supply.nb] : null,
      });
    }
  }
}
