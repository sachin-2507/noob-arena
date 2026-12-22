// The panel of paint mode: colour wheel, bars, sliders, recent colours, shine, and the brush itself.
import { clamp, hexToRgb, hsvToRgb, rgbToHex, rgbToHsv } from './logic.js';
import { save, persist } from './store.js';

const $ = (id) => document.getElementById(id);
const css = (rgb) => rgbToHex(...rgb);

export class PaintPanel {
  constructor() {
    this.hsv = [120, 0.55, 0.55];
    this.rgb = hsvToRgb(...this.hsv);
    this.before = this.rgb;
    this.rough = 0.6;
    this.metal = 0;
    this.alpha = 1;
    this.size = 0.05; // brush radius on a body one unit tall
    this.glow = false;
    this.sliders = {};
    for (const [id, names] of [
      ['rgb', ['R', 'G', 'B']],
      ['hsv', ['H', 'S', 'V']],
    ])
      names.forEach((n, i) => this.slider($(id), n, id + i, (v) => this.byNumber(id, i, v)));
    this.slider($('finish'), 'Metallic', 'metal', (v) => (this.metal = v));
    this.slider($('finish'), 'Roughness', 'rough', (v) => (this.rough = v));
    this.slider($('finish'), 'Opacity', 'alpha', (v) => (this.alpha = Math.max(0.05, v)));
    this.slider($('finish'), 'Brush size', 'size', (v) => (this.size = 0.006 + v * v * 0.2));
    this.drag($('wheel'), (x, y) => {
      const [dx, dy] = [x * 2 - 1, y * 2 - 1];
      this.hsv = [
        ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360,
        Math.min(1, Math.hypot(dx, dy)),
        this.hsv[2],
      ];
      if (this.hsv[2] < 0.03) this.hsv[2] = 0.6;
      this.fromHsv();
    });
    this.drag($('barS'), (x, y) => {
      this.hsv[1] = 1 - y;
      this.fromHsv();
    });
    this.drag($('barV'), (x, y) => {
      this.hsv[2] = 1 - y;
      this.fromHsv();
    });
    $('hex').onchange = () => {
      const c = hexToRgb($('hex').value);
      if (c) this.setRgb(c);
      else this.draw();
    };
    $('glow').onchange = () => (this.glow = $('glow').checked);
    $('oldColor').onclick = () => this.setRgb(this.before);
    this.wheelPic = null;
    this.recents();
    this.draw();
  }

  slider(box, name, key, set) {
    const l = document.createElement('label');
    l.className = 'num';
    l.innerHTML = `<span>${name}</span><input type="range" min="0" max="1" step="0.001"><output></output>`;
    const input = l.children[1];
    input.oninput = () => {
      set(Number(input.value));
      this.draw();
    };
    box.append(l);
    this.sliders[key] = { input, out: l.children[2] };
  }

  drag(el, to) {
    const at = (e) => {
      const r = el.getBoundingClientRect();
      to(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1));
    };
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      at(e);
      el.onpointermove = at;
    };
    el.onpointerup = el.onpointercancel = () => (el.onpointermove = null);
  }

  byNumber(id, i, v) {
    if (id === 'rgb') {
      const c = [...this.rgb];
      c[i] = v;
      this.setRgb(c);
    } else {
      this.hsv[i] = i ? v : v * 360;
      this.fromHsv();
    }
  }
  fromHsv() {
    this.rgb = hsvToRgb(...this.hsv);
    this.draw();
  }
  setRgb(rgb) {
    this.rgb = rgb.map((v) => clamp(v, 0, 1));
    this.hsv = rgbToHsv(...this.rgb, this.hsv[0]);
    this.draw();
  }

  /** The eyedropper found something. */
  take(q, keep = $('keepPick').checked) {
    if (!q) return;
    if (keep) {
      this.before = this.rgb;
      this.rough = q.rough;
      this.metal = q.metal > 0.5 ? q.metal : 0;
      this.setRgb(q.rgb);
    }
    this.used(q.rgb);
  }
  /** Keeps a colour in the row of recent ones. */
  used(rgb = this.rgb) {
    const c = css(rgb);
    if (save.recent[0] === c) return;
    save.recent = [c, ...save.recent.filter((x) => x !== c)].slice(0, 12);
    persist();
    this.recents();
  }
  recents() {
    const box = $('recent');
    box.replaceChildren(
      ...save.recent.map((c) => {
        const b = document.createElement('button');
        b.style.background = c;
        b.setAttribute('aria-label', `Color ${c}`);
        b.onclick = () => this.setRgb(hexToRgb(c));
        return b;
      }),
    );
  }

  resize(by) {
    this.size = clamp(this.size * Math.exp(by), 0.006, 0.2);
    this.draw();
  }

  /** What a stroke is made with. */
  get brush() {
    const { rgb, alpha, rough, metal, glow, size } = this;
    return { rgb: [...rgb], alpha, rough, metal, glow, radius: size };
  }

  draw() {
    const [h, s, v] = this.hsv;
    const W = $('wheel');
    const g = W.getContext('2d');
    const R = W.width / 2;
    if (!this.wheelPic) {
      const img = g.createImageData(W.width, W.width);
      for (let y = 0; y < W.width; y++)
        for (let x = 0; x < W.width; x++) {
          const [dx, dy] = [(x - R) / R, (y - R) / R];
          const l = Math.hypot(dx, dy);
          const c = hsvToRgb(((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360, Math.min(1, l), 1);
          const o = (y * W.width + x) * 4;
          for (let k = 0; k < 3; k++) img.data[o + k] = c[k] * 255;
          img.data[o + 3] = clamp((1 - l) * R, 0, 1) * 255;
        }
      this.wheelPic = document.createElement('canvas');
      this.wheelPic.width = this.wheelPic.height = W.width;
      this.wheelPic.getContext('2d').putImageData(img, 0, 0);
    }
    g.clearRect(0, 0, W.width, W.width);
    g.drawImage(this.wheelPic, 0, 0);
    g.globalAlpha = 1 - v * 0.9 - 0.1;
    g.beginPath();
    g.arc(R, R, R, 0, 7);
    g.fillStyle = '#000';
    g.fill();
    g.globalAlpha = 1;
    const a = (h * Math.PI) / 180;
    dot(g, R + Math.cos(a) * s * (R - 6), R + Math.sin(a) * s * (R - 6));
    this.bar($('barS'), css(hsvToRgb(h, 1, Math.max(0.2, v))), css(hsvToRgb(h, 0, Math.max(0.2, v))), 1 - s);
    this.bar($('barV'), css(hsvToRgb(h, s, 1)), '#000000', 1 - v);
    $('newColor').style.background = css(this.rgb);
    $('oldColor').style.background = css(this.before);
    if (document.activeElement !== $('hex')) $('hex').value = css(this.rgb).slice(1).toUpperCase();
    const put = (key, val, text = val.toFixed(3)) => {
      const q = this.sliders[key];
      q.input.value = val;
      q.out.textContent = text;
    };
    const line = (key, l) =>
      this.sliders[key].input.style.setProperty('--line', `linear-gradient(90deg, ${l.join()})`);
    this.rgb.forEach((c, i) => {
      put(`rgb${i}`, c);
      line(
        `rgb${i}`,
        [0, 1].map((x) => css(this.rgb.map((o, k) => (k === i ? x : o)))),
      );
    });
    put('hsv0', h / 360, String(Math.round(h)));
    put('hsv1', s);
    put('hsv2', v);
    line(
      'hsv0',
      [0, 60, 120, 180, 240, 300, 360].map((x) => css(hsvToRgb(x % 360, 1, 1))),
    );
    line(
      'hsv1',
      [0, 1].map((x) => css(hsvToRgb(h, x, v))),
    );
    line(
      'hsv2',
      [0, 1].map((x) => css(hsvToRgb(h, s, x))),
    );
    put('metal', this.metal, this.metal.toFixed(2));
    put('rough', this.rough, this.rough.toFixed(2));
    put('alpha', this.alpha, this.alpha.toFixed(2));
    put('size', Math.sqrt((this.size - 0.006) / 0.2), String(Math.round(this.size * 500)));
  }
  bar(c, top, bottom, at) {
    const g = c.getContext('2d');
    const l = g.createLinearGradient(0, 0, 0, c.height);
    l.addColorStop(0, top);
    l.addColorStop(1, bottom);
    g.fillStyle = l;
    g.fillRect(0, 0, c.width, c.height);
    const y = 5 + at * (c.height - 10);
    g.lineWidth = 3;
    g.strokeStyle = '#000';
    g.strokeRect(1.5, y - 6, c.width - 3, 12);
    g.strokeStyle = '#fff';
    g.strokeRect(3.5, y - 4, c.width - 7, 8);
  }
}

function dot(g, x, y) {
  g.lineWidth = 6;
  g.strokeStyle = '#000';
  g.beginPath();
  g.arc(x, y, 9, 0, 7);
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#fff';
  g.stroke();
}
