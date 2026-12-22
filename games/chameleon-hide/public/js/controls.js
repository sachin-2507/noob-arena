// Keyboard, mouse, touch and controller. They all end in the same few calls on the game and the screens (ui).
import { clamp } from './logic.js';
import { sfx } from './audio.js';
import { save } from './store.js';

const $ = (id) => document.getElementById(id);
const TYPING = /^(INPUT|TEXTAREA|SELECT)$/;

/** The key's name; number keys stay numbers when Shift is down or the keyboard is French. */
const keyOf = (e) => (/^Digit\d$/.test(e.code) ? e.code[5] : e.key.toLowerCase());

export class Controls {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.held = new Set();
    this.locked = false;
    this.lockFails = 0;
    this.fingers = new Map();
    this.last = null; // where the brush touched the body last
    this.pointer = { x: 0.5, y: 0.5 };
    this.keyboard();
    this.mouse();
    this.touch();
    this.pad();
  }

  get free() {
    return this.game.playing && !this.ui.busy;
  }
  get inputSpeed() {
    return 0.0023 * save.settings.sens;
  }
  turn(dx, dy) {
    this.game.turn(dx, save.settings.invert ? -dy : dy);
  }

  /** Nothing stays pressed when a menu opens or the window loses focus. */
  letGo() {
    this.held.clear();
    this.stickAt = null;
    this.firing = false;
    this.ui.dropper(false);
    this.last = null;
    this.moves();
    Object.assign(this.game.input, { up: false, down: false, run: false, hold: false, turn: 0 });
  }

  moves() {
    const h = this.held;
    const i = this.game.input;
    if (this.stickAt) {
      i.x = this.stickAt.x;
      i.z = -this.stickAt.y;
      return;
    }
    const x = (h.has('d') || h.has('arrowright') ? 1 : 0) - (h.has('a') || h.has('arrowleft') ? 1 : 0);
    const z = (h.has('w') || h.has('arrowup') ? 1 : 0) - (h.has('s') || h.has('arrowdown') ? 1 : 0);
    const l = Math.hypot(x, z) || 1;
    i.x = x / l;
    i.z = z / l;
  }

  /* ---------- what buttons do, whatever they are on ---------- */

  jump(on) {
    const i = this.game.input;
    if (on && !i.up) i.jump = true;
    i.up = on;
  }
  down(on) {
    this.game.input.down = on;
  }
  detach() {
    if (this.game.mine?.walker.on) this.game.input.off = true;
  }
  paint() {
    if (this.game.setPaint(!this.game.paintMode)) this.unlock();
    else this.lock();
    this.last = null;
    this.ui.refresh();
  }
  rotationLock() {
    const { game } = this;
    if (game.role() === 'hunter' && game.s.phase === 'search') game.third = !game.third;
    else game.locked = !game.locked;
    sfx.click();
    this.ui.refresh();
  }
  toggle(what) {
    const { game } = this;
    game[what] = !game[what];
    sfx.click();
    this.ui.refresh();
  }

  /* ---------- keyboard ---------- */

  keyboard() {
    const { game, ui, held } = this;
    addEventListener('keydown', (e) => {
      if (TYPING.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox') {
        if (e.key === 'Escape') e.target.blur();
        return;
      }
      const k = keyOf(e);
      if (k === 'escape') {
        ui.back();
        return;
      }
      if (!this.free) return;
      if (e.ctrlKey && e.shiftKey && k === 'h') {
        e.preventDefault();
        ui.hideAll();
        return;
      }
      if (e.metaKey || (e.ctrlKey && !'wasd xfqr12345'.includes(k) && k !== 'control')) return;
      if ([' ', 'arrowup', 'arrowdown', 'tab', 'control', 'alt'].includes(k) || (e.ctrlKey && k.length === 1))
        e.preventDefault();
      if (e.repeat || held.has(k)) return;
      held.add(k);
      this.moves();
      ui.device('kb');
      const paint = game.paintMode;
      switch (k) {
        case ' ':
          if (paint) ui.dropper(true);
          else this.jump(true);
          break;
        case 'control':
        case 'c':
          this.down(true);
          break;
        case 'shift':
          game.input.run = true;
          this.detach();
          break;
        case 'f':
          this.paint();
          break;
        case 'r':
          ui.poses(true);
          break;
        case 'q':
          if (ui.watching) game.watchNext(-1);
          else game.clone();
          break;
        case 'x':
          game.clearClones();
          break;
        case 'e':
          if (ui.watching) game.watchNext(1);
          else ui.interact();
          break;
        case 'v':
          if (paint) ui.toast(game.flat() ? 'Shadow off' : 'Shadow on');
          break;
        case 'b':
          ui.openBody();
          break;
        case '1':
          game.taunt();
          break;
        case '2':
          this.toggle('names2');
          break;
        case '3':
          this.toggle('xray');
          break;
        case '4':
        case '5':
          game.freeCam();
          break;
        case '6':
          ui.toggleRanking();
          break;
        case 'g':
          game.like();
          break;
        case 'n':
          ui.skip();
          break;
        case 't':
        case 'enter':
          e.preventDefault();
          ui.chat();
          break;
      }
    });
    addEventListener('keyup', (e) => {
      const k = keyOf(e);
      held.delete(k);
      if (k === 'shift') game.input.run = false;
      this.moves();
      if (k === ' ') {
        if (game.paintMode) ui.dropper(false);
        this.jump(false);
      }
      if (k === 'control' || k === 'c') this.down(false);
      if (k === 'r') ui.poses(false);
    });
    addEventListener('blur', () => this.letGo());
    // Ctrl is for crouching here, and Ctrl+W would close the page
    addEventListener('beforeunload', (e) => {
      if (this.game.playing && held.has('control')) e.preventDefault();
    });
  }

  /* ---------- mouse ---------- */

  lock() {
    if (this.touching || !this.free || this.game.paintMode || document.pointerLockElement) return;
    try {
      const p = this.game.canvas.requestPointerLock();
      p?.catch?.(() => this.lockFails++);
    } catch {
      this.lockFails++;
    }
  }
  unlock() {
    this.meant = true;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  mouse() {
    const { game, ui } = this;
    const c = game.canvas;
    document.addEventListener('pointerlockchange', () => {
      const on = document.pointerLockElement === c;
      if (this.locked && !on && !this.meant && this.free && !ui.wheel.open) ui.back();
      this.locked = on;
      this.meant = false;
      if (!on) this.firing = false;
    });
    document.addEventListener('pointerlockerror', () => this.lockFails++);
    addEventListener('contextmenu', (e) => {
      if (!TYPING.test(e.target.tagName)) e.preventDefault();
    });
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      ui.device('kb');
      document.activeElement?.blur?.();
      if (!this.free) return;
      if (game.paintMode) return this.brushDown(e);
      if (!this.locked && this.lockFails < 2) {
        this.lock();
        return;
      }
      this.mouseDown(e.button);
    });
    addEventListener('mousedown', (e) => {
      if (ui.wheel.open && this.locked) {
        ui.wheel.turn(e.button === 2 ? 1 : -1);
        return;
      }
      // with a locked mouse further buttons only arrive here
      if (
        this.locked &&
        this.free &&
        !game.paintMode &&
        e.target === c &&
        e.buttons !== 1 << [0, 2, 1][e.button]
      )
        this.mouseDown(e.button);
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        game.input.hold = false;
        this.firing = false;
      }
      this.brush = null;
      this.last = null;
    });
    addEventListener('mousemove', (e) => {
      if (ui.wheel.open) {
        if (this.locked) ui.wheel.aim(e.movementX, e.movementY);
        return;
      }
      if (!this.free) return;
      if (game.paintMode) return this.brushMove(e);
      if (!this.locked && (this.lockFails < 2 || e.target !== c)) return;
      const k = this.inputSpeed;
      this.turn(clamp(e.movementX, -300, 300) * k, clamp(e.movementY, -300, 300) * k);
    });
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!this.free) return;
        const k = Math.exp(clamp(e.deltaY, -120, 120) * 0.0014);
        if (game.paintMode || game.view === 'watch') game.orbit.dist = clamp(game.orbit.dist * k, 0.35, 5);
        else game.zoom = clamp(game.zoom * k, 1.2, 4.5);
      },
      { passive: false },
    );
  }
  /** A click shorter than a frame still fires. */
  fire(on) {
    this.firing = on;
    if (on) this.game.fire();
  }
  mouseDown(button) {
    const { game } = this;
    if (game.view === 'watch') {
      if (button !== 1) game.watchNext(button === 2 ? -1 : 1);
      return;
    }
    if (game.view === 'free') return;
    const hunter = game.role() === 'hunter' && game.s.phase === 'search';
    if (button === 0) {
      if (hunter) this.fire(true);
      else game.input.hold = true;
    } else if (button === 2) this.rotationLock();
  }

  /* ---------- the brush ---------- */

  at(e) {
    this.pointer = { x: e.clientX / innerWidth, y: e.clientY / innerHeight };
    this.ui.ring(e.clientX, e.clientY);
    return this.pointer;
  }
  brushDown(e) {
    const { x, y } = this.at(e);
    if (e.button === 0 && this.ui.picking) return this.ui.pick(x, y);
    this.brush =
      e.button === 1 || (e.button === 0 && e.altKey)
        ? 'orbit'
        : e.button === 2
          ? e.altKey
            ? 'zoom'
            : 'size'
          : 'paint';
    if (e.button === 1) e.preventDefault();
    if (this.brush === 'paint') {
      this.ui.panel.used();
      this.dab(x, y);
    }
  }
  brushMove(e) {
    if (this.brush === 'size') {
      this.ui.panel.resize(e.movementX * 0.012);
      this.ui.ring();
      return;
    }
    if (this.brush === 'zoom') {
      this.game.orbit.dist = clamp(this.game.orbit.dist * Math.exp(e.movementY * 0.006), 0.35, 5);
      return;
    }
    if (this.brush === 'orbit') {
      this.game.turn(e.movementX * 0.006, e.movementY * 0.006);
      return;
    }
    const { x, y } = this.at(e);
    if (this.ui.picking) return this.ui.peek(x, y);
    if (this.brush === 'paint') this.dab(x, y);
  }
  /** One touch of the brush at a place on the screen. True when it met the body. */
  dab(x, y) {
    const { game } = this;
    const a = game.mine;
    const { o, d } = game.ray(x, y);
    const q = a.avatar.touch(o, d);
    if (!q) {
      this.last = null;
      return false;
    }
    const b = this.ui.panel.brush;
    // a line from the last place, unless the brush jumped to another part of the body
    const near = this.last && Math.hypot(...q.rest.map((v, i) => v - this.last[i])) < 0.14 + b.radius;
    game.paint(a, { ...b, a: near ? this.last : q.rest, b: q.rest, n: q.normal });
    this.last = q.rest;
    sfx.brush();
    return true;
  }

  /* ---------- fingers ---------- */

  touch() {
    const { game, ui, fingers } = this;
    const c = game.canvas;
    const stick = $('stick');
    const knob = stick.firstElementChild;
    const move = (e) => {
      const r = stick.getBoundingClientRect();
      const R = r.width / 2;
      let x = (e.clientX - r.left - R) / (R * 0.8);
      let y = (e.clientY - r.top - R) / (R * 0.8);
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
      this.stickAt = l < 0.12 ? { x: 0, y: 0 } : { x, y };
      game.input.run = l > 1.15;
      knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
      this.moves();
    };
    stick.addEventListener('pointerdown', (e) => {
      stick.setPointerCapture(e.pointerId);
      this.touching = true;
      move(e);
      stick.onpointermove = move;
    });
    stick.onpointerup = stick.onpointercancel = () => {
      stick.onpointermove = null;
      this.stickAt = null;
      game.input.run = false;
      knob.style.transform = '';
      this.moves();
    };
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.touching = true;
      ui.device('touch');
      if (!this.free) return;
      const f = { x: e.clientX, y: e.clientY, t: performance.now(), far: 0 };
      fingers.set(e.pointerId, f);
      c.setPointerCapture(e.pointerId);
      if (!game.paintMode || fingers.size > 1) {
        this.last = null;
        return;
      }
      const { x, y } = this.at(e);
      if (ui.picking) {
        ui.peek(x, y);
        f.pick = true;
      } else if (this.dab(x, y)) {
        f.paint = true;
        ui.panel.used();
      }
    });
    c.addEventListener('pointermove', (e) => {
      const f = fingers.get(e.pointerId);
      if (!f || !this.free) return;
      const [dx, dy] = [e.clientX - f.x, e.clientY - f.y];
      const others = [...fingers.values()].filter((o) => o !== f);
      const pinch = (k) => (others[0] ? Math.hypot(k.x - others[0].x, k.y - others[0].y) : 0);
      const before = pinch(f);
      f.x = e.clientX;
      f.y = e.clientY;
      if (game.paintMode || game.view === 'watch') {
        if (others.length) {
          const now = pinch(f);
          if (before > 20 && now > 20) game.orbit.dist = clamp((game.orbit.dist * before) / now, 0.35, 5);
          game.turn(dx * 0.003, dy * 0.003);
          return;
        }
        const { x, y } = this.at(e);
        if (f.pick) ui.peek(x, y);
        else if (f.paint) this.dab(x, y);
        else game.turn(dx * 0.007, dy * 0.007);
        return;
      }
      const k = 0.0052 * save.settings.sens;
      this.turn(dx * k, dy * k);
    });
    const end = (e) => {
      const f = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      this.last = null;
      if (f?.pick) ui.pick(f.x / innerWidth, f.y / innerHeight);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  /** The round buttons for thumbs. list: [{ id, icon, text, on(down), lit }] */
  buttons(list) {
    const key = list.map((b) => b.id + (b.lit ? 1 : 0) + b.text).join();
    if (key === this.padKey) return;
    this.padKey = key;
    $('pads').replaceChildren(
      ...list.map((b) => {
        const el = document.createElement('button');
        el.className = `pad ${b.id}`;
        el.classList.toggle('lit', !!b.lit);
        el.innerHTML = `<svg><use href="#i-${b.icon}"/></svg><span>${b.text}</span>`;
        el.onpointerdown = (e) => {
          e.preventDefault();
          this.touching = true;
          el.setPointerCapture(e.pointerId);
          el.classList.add('down');
          b.on(true);
        };
        el.onpointerup = el.onpointercancel = () => {
          el.classList.remove('down');
          b.on(false);
        };
        return el;
      }),
    );
  }

  /* ---------- controller ---------- */

  pad() {
    const { game, ui } = this;
    let prev = null;
    let running = false;
    let next = 0;
    let last = 0;
    const cut = (v, d = 0.18) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
    const poll = (now) => {
      const g = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.buttons.length >= 10);
      if (!g) {
        running = false;
        prev = null;
        return;
      }
      requestAnimationFrame(poll);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const cur = g.buttons.map((b) => b.pressed || b.value > 0.4);
      prev ||= cur;
      const was = prev;
      prev = cur;
      const hit = (i) => cur[i] && !was[i];
      const up = (i) => !cur[i] && was[i];
      const [lx, ly, rx, ry] = [0, 1, 2, 3].map((i) => cut(g.axes[i] || 0, i < 2 ? 0.18 : 0.12));
      if (lx || ly || rx || ry || cur.some((v, i) => v && !was[i])) ui.device('pad');
      if (ui.wheel.open) {
        if (Math.hypot(lx, ly) > 0.4) ui.wheel.stick(lx, ly);
        else if (Math.hypot(rx, ry) > 0.4) ui.wheel.stick(rx, ry);
        if (hit(4)) ui.wheel.turn(-1);
        if (hit(5)) ui.wheel.turn(1);
        if (hit(1)) ui.wheel.hide();
        if (hit(0) || up(3)) ui.wheel.release();
        return;
      }
      if (!this.free) {
        if (hit(1)) ui.back();
        else if (hit(9)) ui.back();
        else if (hit(0)) document.activeElement?.click?.();
        else {
          const dx = cur[15] || lx > 0.5 ? 1 : cur[14] || lx < -0.5 ? -1 : 0;
          const dy = cur[13] || ly > 0.5 ? 1 : cur[12] || ly < -0.5 ? -1 : 0;
          if (!dx && !dy) next = 0;
          else if (now > next) {
            ui.focus(dx, dy);
            next = now + (next ? 140 : 320);
          }
        }
        return;
      }
      const fine = (v) => v * Math.abs(v);
      if (game.paintMode) {
        this.stickAt = null;
        this.pointer.x = clamp(this.pointer.x + fine(lx) * 0.5 * dt, 0, 1);
        this.pointer.y = clamp(this.pointer.y + (fine(ly) * 0.5 * dt * innerWidth) / innerHeight, 0, 1);
        if (rx || ry) game.turn(-fine(rx) * 2.6 * dt, -fine(ry) * 2 * dt);
        if (lx || ly || cur[7] || cur[6]) ui.ring(this.pointer.x * innerWidth, this.pointer.y * innerHeight);
        if (hit(6)) ui.dropper(true);
        if (cur[6]) ui.peek(this.pointer.x, this.pointer.y);
        if (up(6)) {
          ui.pick(this.pointer.x, this.pointer.y);
          ui.dropper(false);
        }
        if (cur[7] && !cur[6]) this.dab(this.pointer.x, this.pointer.y);
        if (up(7)) this.last = null;
        if (cur[4]) ui.panel.resize(-1.4 * dt);
        if (cur[5]) ui.panel.resize(1.4 * dt);
        if (cur[12]) game.orbit.dist = clamp(game.orbit.dist * (1 - dt), 0.35, 5);
        if (cur[13]) game.orbit.dist = clamp(game.orbit.dist * (1 + dt), 0.35, 5);
        if (hit(0)) ui.toast(game.flat() ? 'Shadow off' : 'Shadow on');
        if (hit(2) || hit(1)) this.paint();
        if (hit(3)) ui.poses(true);
        return;
      }
      const moving = lx || ly;
      if (moving || this.padMoved) {
        this.stickAt = moving ? { x: lx, y: ly } : null;
        this.moves();
      }
      this.padMoved = !!moving;
      if (rx || ry)
        this.turn(fine(rx) * 3.4 * dt * save.settings.sens, fine(ry) * 2.4 * dt * save.settings.sens);
      const hunter = game.role() === 'hunter' && game.s.phase === 'search';
      if (hit(0)) this.jump(true);
      if (up(0)) this.jump(false);
      if (hit(1)) {
        this.detach();
        this.down(true);
      }
      if (up(1)) this.down(false);
      if (hit(10)) game.input.run = !game.input.run;
      if (!moving && !cur[10]) game.input.run = false;
      if (hit(2)) this.paint();
      if (hit(3)) ui.poses(true);
      if (hit(4)) {
        if (ui.watching) game.watchNext(-1);
        else game.clone();
      }
      if (hit(5)) {
        if (ui.watching) game.watchNext(1);
        else game.taunt();
      }
      if (hit(6)) this.rotationLock();
      if (hunter) this.firing = cur[7];
      else game.input.hold = cur[7];
      if (hit(11)) game.clearClones();
      if (hit(12)) this.toggle('names2');
      if (hit(13)) this.toggle('xray');
      if (hit(14)) game.like();
      if (hit(15)) ui.skip();
      if (hit(8)) game.freeCam();
      if (hit(9)) ui.back(true);
      if (hit(0) && game.stand) ui.interact();
    };
    const start = () => {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(poll);
    };
    addEventListener('gamepadconnected', start);
    start();
  }

  /** Every frame. */
  step() {
    if (this.firing && this.free) this.game.fire();
    if (!this.free && (this.held.size || this.game.input.up)) this.letGo();
  }
}
