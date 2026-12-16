/* Keyboard, mouse and touch controls. */

/* ================= input ================= */
const cv = renderer.domElement;
let noLock = false,
  everLocked = false;
function lockPointer() {
  if (noLock || locked || inputMode !== 'kb') return;
  const g = !navigator.userActivation || navigator.userActivation.isActive;
  if (!g) return;
  try {
    const r = cv.requestPointerLock();
    if (r && r.catch)
      r.catch(() => {
        if (everLocked) return;
        noLock = true;
        note('Mouse lock is blocked here. Use the arrow keys or move the mouse to look.');
      });
  } catch (e) {
    if (!everLocked) noLock = true;
  }
}
document.addEventListener('pointerlockchange', () => {
  const was = locked;
  locked = document.pointerLockElement === cv;
  if (locked) everLocked = true;
  if (was && !locked && state === 'play') pause();
});
document.addEventListener('pointerlockerror', () => {
  if (!everLocked) noLock = true;
});
function pause() {
  if (state !== 'play') return;
  state = 'paused';
  $('pause').hidden = false;
  padFocus('resume');
  padRelease();
  $('ptxt').textContent = NET.on
    ? 'The match keeps going online, so your otter is standing still.'
    : "Take a breather, you're still dry.";
  mouseL = mouseR = false;
  release = false;
  player.charging = false;
  for (const k in keys) keys[k] = false;
  tState.mx = tState.my = 0;
}
function resume() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  state = 'play';
  $('pause').hidden = true;
  lockPointer();
}
let tpHeld = 0,
  tpMovedHeld = false,
  tpFree = 0,
  tpShown = false;
const moveKeyDown = () => {
  const K = SET.kb;
  return keys[K.fwd] || keys[K.back] || keys[K.left] || keys[K.right] || keys[K.jump];
};
function touchpadTick(dt) {
  if (tpShown || state !== 'play' || inputMode !== 'kb' || !(locked || noLock)) return;
  if (moveKeyDown()) tpHeld += dt;
  if (tpHeld > 5 && !tpMovedHeld && tpFree > 40) {
    tpShown = true;
    const n = $('padnote');
    n.innerHTML = `Laptop touchpad? It switches off while you hold keys. Throw with <kbd>${esc(keyLabel(SET.kb.throw))}</kbd> and look with the arrow keys (change keys in Controls).`;
    n.hidden = false;
    n.style.zIndex = 11;
    n.style.bottom = 'calc(118px + var(--sb))';
    clearTimeout(padNoteT);
    padNoteT = setTimeout(() => {
      n.hidden = true;
      n.style.bottom = '';
    }, 9000);
  }
}
addEventListener('mousemove', (e) => {
  if (state === 'play' && inputMode === 'kb' && (e.movementX || e.movementY)) {
    if (moveKeyDown()) tpMovedHeld = true;
    else tpFree++;
  }
  if (state !== 'play' || isTouch()) return;
  if (!locked && !noLock) return;
  const s = 0.0022 * sens * (1 - aimBlend * 0.45);
  camYaw -= e.movementX * s;
  camPitch = clamp(camPitch - e.movementY * s * IY(), -1.2, 1.3);
});
cv.addEventListener('mousedown', (e) => {
  if (inputMode !== 'kb') setMode('kb');
  if (state !== 'play') return;
  if (!locked && !noLock) {
    lockPointer();
    return;
  }
  if (e.button === 0) mouseL = true;
  if (e.button === 2) mouseR = true;
});
addEventListener('mouseup', (e) => {
  if (isTouch()) return;
  if (e.button === 0) {
    if (mouseL) release = true;
    mouseL = false;
  }
  if (e.button === 2) mouseR = false;
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener(
  'wheel',
  (e) => {
    if (state !== 'play') return;
    cycleType(e.deltaY > 0 ? 1 : -1);
  },
  { passive: true },
);
addEventListener('keydown', (e) => {
  if (bindWait) {
    e.preventDefault();
    if (bindWait.kind === 'kb') {
      if (e.code !== 'Escape') assignBind('kb', bindWait.act, e.code);
      else stopBind();
    }
    return;
  }
  if (e.target.tagName === 'INPUT' && e.target.type === 'text') return;
  if (inputMode !== 'kb' && !e.repeat) setMode('kb');
  keys[e.code] = true;
  const K = SET.kb;
  if (e.code === K.board || e.code === 'Tab') {
    e.preventDefault();
    if (state === 'play') $('board').hidden = false;
  }
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'Escape' && !$('settings').hidden) {
    closeSettings();
    return;
  }
  if (e.code === 'Escape' && editing) {
    closeEditor();
    return;
  }
  if (state === 'paused' && (e.code === 'Escape' || e.code === K.pause)) {
    resume();
    return;
  }
  if (state !== 'play') return;
  const p = player;
  if (e.code === 'Escape' || e.code === K.pause) pause();
  if (e.code.startsWith('Digit')) {
    const t = TYPES[+e.code.slice(5) - 1];
    if (t && (t === 'water' || p.ammo[t] > 0)) {
      p.sel = t;
      renderBar();
    }
  }
  if (e.repeat) return;
  if (e.code === K.ability) pressAbility();
  if (e.code === K.use) pressUse();
  if (e.code === K.swap) cycleType(1);
  if (e.code === K.throw) {
    keyThrow = true;
    mouseL = true;
  }
});
let keyThrow = false;
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === SET.kb.board || e.code === 'Tab') $('board').hidden = true;
  if (e.code === SET.kb.throw && keyThrow) {
    keyThrow = false;
    if (mouseL) release = true;
    mouseL = false;
  }
});
addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
  mouseL = mouseR = false;
  if (state === 'play' && inputMode === 'kb' && !locked) pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'play') pause();
});
addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      if (inputMode !== 'touch') setMode('touch');
    } else if (e.pointerType === 'mouse' && inputMode === 'touch') setMode('kb');
    if (AC && AC.state !== 'running') initAudio();
  },
  true,
);
addEventListener(
  'pointermove',
  (e) => {
    if (
      e.pointerType === 'mouse' &&
      inputMode === 'touch' &&
      Math.abs(e.movementX) + Math.abs(e.movementY) > 2
    )
      setMode('kb');
  },
  true,
);
cv.addEventListener(
  'webglcontextlost',
  (e) => {
    e.preventDefault();
    if (state === 'play') pause();
    $('lost').hidden = false;
  },
  false,
);
$('reload').addEventListener('click', () => location.reload());
/* touch */
{
  document.body.classList.toggle('touch', isTouch());
  const tz = $('touch'),
    st = $('stick'),
    kn = $('knob');
  let sid = null,
    sx = 0,
    sy = 0,
    lid = null,
    lx = 0,
    ly = 0;
  tz.addEventListener(
    'touchstart',
    (e) => {
      if (editing || e.target.closest('.tb')) return;
      e.preventDefault();
      // a finger whose touchend never came (the app was switched mid-touch) must not keep the stick
      const on = (id) => [...e.touches].some((t) => t.identifier === id);
      if (sid !== null && !on(sid)) end({ changedTouches: [{ identifier: sid }] });
      if (lid !== null && !on(lid)) lid = null;
      for (const t of e.changedTouches) {
        let fx = false;
        if (SET.stick) {
          const r = st.getBoundingClientRect();
          fx =
            Math.hypot(t.clientX - (r.left + r.width / 2), t.clientY - (r.top + r.height / 2)) <
            r.width * 0.9;
        }
        if (sid === null && (SET.stick ? fx : t.clientX < innerWidth * 0.42)) {
          sid = t.identifier;
          if (SET.stick) {
            const r = st.getBoundingClientRect();
            sx = r.left + r.width / 2;
            sy = r.top + r.height / 2;
          } else {
            sx = t.clientX;
            sy = t.clientY;
            st.style.display = 'block';
            st.style.left = sx + 'px';
            st.style.top = sy + 'px';
          }
          kn.style.transform = '';
        } else if (lid === null) {
          lid = t.identifier;
          lx = t.clientX;
          ly = t.clientY;
        }
      }
    },
    { passive: false },
  );
  tz.addEventListener(
    'touchmove',
    (e) => {
      e.preventDefault();
      if (editing) return;
      for (const t of e.changedTouches) {
        if (t.identifier === sid) {
          let dx = t.clientX - sx,
            dy = t.clientY - sy;
          const l = Math.hypot(dx, dy),
            R = st.getBoundingClientRect().width * 0.46 || 55;
          if (l > R) {
            dx *= R / l;
            dy *= R / l;
          }
          tState.mx = dx / R;
          tState.my = dy / R;
          kn.style.transform = `translate(${dx}px,${dy}px)`;
        } else if (t.identifier === lid) {
          const k = sens * aimAssist() * (innerWidth < 900 ? 1.15 : 1);
          camYaw -= (t.clientX - lx) * 0.0062 * k;
          camPitch = clamp(camPitch - (t.clientY - ly) * 0.0048 * k * IY(), -1.2, 1.3);
          lx = t.clientX;
          ly = t.clientY;
        }
      }
    },
    { passive: false },
  );
  function end(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === sid) {
        sid = null;
        tState.mx = tState.my = 0;
        kn.style.transform = '';
        if (!SET.stick) st.style.display = 'none';
      }
      if (t.identifier === lid) lid = null;
    }
  }
  tz.addEventListener('touchend', end);
  tz.addEventListener('touchcancel', end);
  const hold = (id, down, up) => {
    const b = $(id);
    b.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        if (editing) return;
        e.stopPropagation();
        initAudio();
        down();
      },
      { passive: false },
    );
    b.addEventListener(
      'touchend',
      (e) => {
        e.preventDefault();
        if (editing) return;
        e.stopPropagation();
        if (up) up();
      },
      { passive: false },
    );
    b.addEventListener('touchcancel', () => up && up());
  };
  hold(
    'tThrow',
    () => {
      mouseL = true;
    },
    () => {
      if (mouseL) release = true;
      mouseL = false;
    },
  );
  hold(
    'tJump',
    () => {
      tState.jump = true;
    },
    () => {
      tState.jump = false;
    },
  );
  hold('tAb', pressAbility);
  hold('tUse', pressUse);
  hold('tSwap', () => cycleType(1));
  hold('tMenu', pause);
  $('bar').style.pointerEvents = 'auto';
  $('bar').addEventListener(
    'touchstart',
    (e) => {
      const s = e.target.closest('.slot');
      if (!s) return;
      const t = s.dataset.t;
      if (t === 'water' || player.ammo[t] > 0) {
        player.sel = t;
        renderBar();
      }
    },
    { passive: true },
  );
}
