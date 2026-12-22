// Keyboard, touch and controller, all turned into the same few things: a direction, jump, dash, looking around.
export class Input {
  constructor(el, save) {
    this.el = el;
    this.save = save;
    this.keys = new Set();
    this.on = false; // is a round being played?
    this.jumpQ = false;
    this.dashQ = false;
    this.blehQ = false; // stick your tongue out
    this.look = { x: 0, y: 0 }; // since the last frame
    this.touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
    this.mode = this.touch ? 'phone' : 'kb';
    this.stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
    this.jumpHeld = { t: null };
    this.pad = { x: 0, y: 0, jump: false, was: null };
    this.cb = {}; // pause, respawn, mode, menu(dir | 'ok' | 'back')
    this.bind();
  }
  setMode(m) {
    if (this.mode === m) return;
    this.mode = m;
    this.cb.mode?.(m);
  }
  release() {
    this.keys.clear();
    this.jumpQ = this.dashQ = this.blehQ = false;
    this.jumpHeld.t = null;
    this.dropStick();
    this.lookId = null;
    this.mouse = false;
  }
  dropStick() {
    this.stick.id = null;
    this.stick.x = this.stick.y = 0;
    this.knob?.();
  }
  bind() {
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    addEventListener('keydown', (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const c = e.code;
      this.setMode('kb');
      if (c === 'Escape' || c === 'KeyP') {
        if (!e.repeat) this.cb.pause?.();
        return;
      }
      if (!this.on) return;
      if (/^(Arrow|Space)/.test(c)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(c);
      if (c === 'Space' || c === 'KeyK') this.jumpQ = true;
      if (c === 'ShiftLeft' || c === 'ShiftRight' || c === 'KeyJ') this.dashQ = true;
      if (c === 'KeyE') this.blehQ = true;
      if (c === 'KeyR') this.cb.respawn?.();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => document.hidden && this.release());

    // drag to look round: any finger or mouse button that isn't on a control
    const el = this.el;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (!this.on) return;
      if (e.pointerType === 'touch') {
        this.setMode('phone');
        // the left part of the screen is the stick, wherever you put your thumb
        if (e.clientX < innerWidth * 0.46 && this.stick.id === null) {
          Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
          this.knob?.();
          el.setPointerCapture(e.pointerId);
          return;
        }
      } else this.setMode('kb');
      if (this.lookId == null) {
        this.lookId = e.pointerId;
        this.lx = e.clientX;
        this.ly = e.clientY;
        el.setPointerCapture(e.pointerId);
      }
    });
    el.addEventListener('pointermove', (e) => {
      const s = this.stick;
      if (e.pointerId === s.id) {
        const max = this.reach();
        let dx = e.clientX - s.ox,
          dy = e.clientY - s.oy;
        const l = Math.hypot(dx, dy);
        if (l > max) {
          // the base follows a thumb that wanders off
          s.ox += dx * (1 - max / l);
          s.oy += dy * (1 - max / l);
          dx *= max / l;
          dy *= max / l;
        }
        s.x = dx / max;
        s.y = dy / max;
        this.knob?.();
      } else if (e.pointerId === this.lookId) {
        this.look.x += e.clientX - this.lx;
        this.look.y += e.clientY - this.ly;
        this.lx = e.clientX;
        this.ly = e.clientY;
      }
    });
    const up = (e) => {
      if (e.pointerId === this.stick.id) this.dropStick();
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  reach() {
    return Math.max(38, Math.min(62, Math.min(innerWidth, innerHeight) * 0.13));
  }
  /** The round buttons on phones. */
  button(el, kind) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      el.classList.add('down');
      if (kind === 'jump') {
        this.jumpQ = true;
        this.jumpHeld.t = e.pointerId;
      } else this[kind === 'bleh' ? 'blehQ' : 'dashQ'] = true;
    });
    const up = () => {
      el.classList.remove('down');
      if (kind === 'jump') this.jumpHeld.t = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  buzz(ms) {
    if (!this.save.set.buzz) return;
    if (this.mode === 'phone') navigator.vibrate?.(ms);
    else if (this.mode === 'pad') {
      const g = this.gp;
      g?.vibrationActuator
        ?.playEffect?.('dual-rumble', {
          duration: Math.min(300, ms * 3),
          strongMagnitude: Math.min(1, ms / 40),
          weakMagnitude: 0.4,
        })
        .catch?.(() => {});
    }
  }
  pollPad(dt) {
    let g = null;
    for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') g = p;
    this.gp = g;
    const pad = this.pad;
    if (!g) {
      pad.was = null;
      pad.x = pad.y = 0;
      pad.jump = false;
      return;
    }
    const b = g.buttons.map((q) => q.pressed || q.value > 0.5);
    const dead = (x, y) => {
      const l = Math.hypot(x, y);
      if (l < 0.16) return [0, 0];
      const k = Math.min(1, (l - 0.16) / 0.78) / l;
      return [x * k, y * k];
    };
    [pad.x, pad.y] = dead(g.axes[0] || 0, g.axes[1] || 0);
    const [rx, ry] = dead(g.axes[2] || 0, g.axes[3] || 0);
    // a button still held from the menu (or when the controller connects) doesn't count as a press
    const was = pad.was || b;
    const hit = (i) => b[i] && !was[i];
    if (b.some((v, i) => v && !was[i]) || pad.x || pad.y || rx || ry) this.setMode('pad');
    if (this.mode === 'pad') {
      if (hit(9)) this.cb.pause?.();
      else if (this.on) {
        if (hit(0)) this.jumpQ = true;
        if (hit(2) || hit(7) || hit(5)) this.dashQ = true;
        if (hit(1)) this.blehQ = true;
        if (hit(8) || hit(3)) this.cb.respawn?.();
        this.look.x += rx * 520 * dt;
        this.look.y += ry * 340 * dt;
        if (b[12] || b[13] || b[14] || b[15]) {
          pad.x = (b[15] ? 1 : 0) - (b[14] ? 1 : 0);
          pad.y = (b[13] ? 1 : 0) - (b[12] ? 1 : 0);
        }
      } else {
        const dir =
          b[12] || pad.y < -0.6
            ? 'up'
            : b[13] || pad.y > 0.6
              ? 'down'
              : b[14] || pad.x < -0.6
                ? 'left'
                : b[15] || pad.x > 0.6
                  ? 'right'
                  : null;
        const now = performance.now();
        if (dir && (dir !== pad.dir || now > pad.next)) {
          this.cb.menu?.(dir);
          pad.next = now + (dir === pad.dir ? 130 : 380);
        }
        pad.dir = dir;
        if (hit(0)) this.cb.menu?.('ok');
        if (hit(1)) this.cb.menu?.('back');
      }
    }
    pad.jump = b[0];
    pad.was = b;
  }
  /** Where the player steers, on the screen: x to the right, y towards the far end. */
  steer() {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (!x && !y && this.stick.id !== null) {
      const l = Math.hypot(this.stick.x, this.stick.y);
      if (l > 0.14) {
        const f = Math.min(1, (l - 0.14) / 0.6) / l;
        x = this.stick.x * f;
        y = -this.stick.y * f;
      }
    }
    if (!x && !y) {
      x = this.pad.x;
      y = -this.pad.y;
    }
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }
  get hold() {
    return this.keys.has('Space') || this.keys.has('KeyK') || this.jumpHeld.t !== null || this.pad.jump;
  }
  takeLook() {
    const s = this.save.set;
    const o = { x: this.look.x * s.look * (s.flipX ? -1 : 1), y: this.look.y * s.look * (s.flipY ? -1 : 1) };
    this.look.x = this.look.y = 0;
    return o;
  }
}
