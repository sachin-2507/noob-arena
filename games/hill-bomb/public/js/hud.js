// The numbers over the picture and the little map: where the road goes next, how sharp it gets, who is on it.
import { MPH } from './data.js';
import { clamp, damp, sm } from './road.js';

const $ = (id) => document.getElementById(id);
const el = Object.fromEntries(
  ['time', 'best', 'speed', 'unit', 'slide', 'mult', 'score', 'pops', 'count', 'hint', 'map'].map((k) => [
    k,
    $(k),
  ]),
);
const said = {};
const put = (k, t) => {
  if (said[k] === t) return;
  said[k] = t;
  el[k].textContent = t;
};
export const clock = (t) => {
  const m = Math.floor(t / 60);
  const s = (t - m * 60).toFixed(1);
  return m ? `${m}:${s.padStart(4, '0')}` : s;
};
export const num = (n) => Math.round(n).toLocaleString('en-US');

const g = el.map.getContext('2d');
const AHEAD = 250;
let ox = 0;
const dot = { x: 0, y: 0, z: 0 };
function mix(k) {
  // white, amber, red as the bend tightens
  const a = sm(0.008, 0.016, k);
  const b = sm(0.0185, 0.027, k);
  const c = [255, 255 - 85 * a - 95 * b, 255 - 195 * a - 5 * b];
  return `rgb(${c.map(Math.round).join(',')})`;
}
function drawMap(sim, dt) {
  const { road, me } = sim;
  const W = el.map.width;
  const H = el.map.height;
  const k = (H - 74) / AHEAD;
  const o = road.pos(me.s, me.d);
  const at = { x: o.x, z: o.z };
  const th = road.th(me.s);
  const c = Math.cos(th);
  const s = Math.sin(th);
  const spot = (p) => {
    const x = p.x - at.x;
    const z = p.z - at.z;
    return [(x * c - z * s) * k, (x * s + z * c) * k];
  };
  const pts = [];
  let lo = 0;
  let hi = 0;
  for (let q = 0; q <= AHEAD; q += 5) {
    const w = Math.min(road.len, me.s + q);
    const [x, y] = spot(road.pos(w, 0, dot));
    pts.push([x, y, Math.abs(road.k(w)), w]);
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  // slid sideways so that the whole of it fits
  const want = clamp(W * 0.62, 22 - lo, W - 22 - hi);
  ox = dt ? damp(ox, hi - lo > W - 44 ? W / 2 - (lo + hi) / 2 : want, 3, dt) : want;
  const oy = H - 40;
  g.clearRect(0, 0, W, H);
  g.save();
  g.translate(ox, oy);
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineWidth = 15;
  g.strokeStyle = 'rgba(20,18,16,0.72)';
  g.stroke();
  g.lineWidth = 8.5;
  for (let i = 1; i < pts.length; i++) {
    g.beginPath();
    g.moveTo(pts[i - 1][0], pts[i - 1][1]);
    g.lineTo(pts[i][0], pts[i][1]);
    g.strokeStyle = mix(Math.max(pts[i][2], pts[i - 1][2]));
    g.stroke();
  }
  if (me.s + AHEAD > road.finish && me.s < road.finish) {
    const [x, y] = spot(road.pos(road.finish, 0, dot));
    g.fillStyle = '#141210';
    g.fillRect(x - 13, y - 6, 26, 12);
    g.fillStyle = '#fff';
    for (let i = 0; i < 6; i++)
      g.fillRect(x - 12 + (i % 3) * 8 + (i > 2 ? 4 : 0), y - 5 + (i > 2 ? 5 : 0), 4, 5);
  }
  const mark = (o2, color, r) => {
    if (o2.s < me.s - 14 || o2.s > me.s + AHEAD) return;
    const [x, y] = spot(road.pos(o2.s, o2.d, dot));
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fillStyle = color;
    g.strokeStyle = 'rgba(20,18,16,0.7)';
    g.lineWidth = 3;
    g.stroke();
    g.fill();
  };
  for (const o2 of sim.cars) mark(o2, '#ff4a38', 7.5);
  for (const o2 of sim.rivals) mark(o2, '#5fd08a', 7.5);
  g.rotate(-me.a);
  g.beginPath();
  for (const [x, y] of [
    [0, -20],
    [13, 17],
    [0, 8],
    [-13, 17],
  ])
    g.lineTo(x, y);
  g.closePath();
  g.fillStyle = '#fff';
  g.strokeStyle = 'rgba(20,18,16,0.8)';
  g.lineWidth = 5;
  g.stroke();
  g.fill();
  g.restore();
}

let popT = 0;
export const hud = {
  reset(best, metric) {
    for (const k in said) delete said[k];
    put('best', best ? `best ${clock(best)}` : '');
    put('unit', metric ? 'km/h' : 'mph');
    el.pops.textContent = '';
    this.count('');
    this.hint('');
    popT = 0;
  },
  /** Every frame. */
  show(sim, metric, dt) {
    const { me } = sim;
    put('time', clock(sim.time));
    put('speed', String(Math.round(me.v * (metric ? 3.6 : MPH))));
    put('score', num(sim.score));
    put('mult', sim.mult > 1 ? `x${sim.mult}` : '');
    const ft = sim.slideFt;
    const len = metric ? `${Math.round(ft * 0.3048)} m` : `${Math.round(ft)} ft`;
    put('slide', sim.slideT > 0 && ft > 3 ? `${len}${sim.slidePts > 5 ? ` +${num(sim.slidePts)}` : ''}` : '');
    drawMap(sim, dt);
    popT -= dt;
  },
  pop(big, small, bad) {
    const d = document.createElement('div');
    const b = document.createElement('b');
    const s = document.createElement('span');
    b.textContent = big;
    s.textContent = small;
    d.append(b, s);
    if (bad) d.className = 'bad';
    d.addEventListener('animationend', () => d.remove());
    el.pops.replaceChildren(d);
    popT = 1.4;
  },
  get busy() {
    return popT > 0;
  },
  up() {
    el.mult.classList.remove('up');
    void el.mult.offsetWidth;
    el.mult.classList.add('up');
  },
  count(t) {
    if (said.count === t) return;
    put('count', t);
    el.count.classList.remove('tick');
    void el.count.offsetWidth;
    if (t) el.count.classList.add('tick');
  },
  hint(html) {
    if (said.hint === html) return;
    said.hint = html;
    if (html) el.hint.innerHTML = html;
    el.hint.classList.toggle('on', !!html);
  },
};
