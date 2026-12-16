// Confetti on a full-screen canvas that only runs while there is something to draw.
const cv = document.getElementById('fx');
const c = cv.getContext('2d');
const parts = [];
let running = false;
const COLORS = ['#ffd23f', '#5bd17a', '#4aa3ff', '#ff6b6b', '#c08bff', '#ffffff'];

function size() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * dpr;
  cv.height = innerHeight * dpr;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', size);
size();

export function confetti(n = 140) {
  for (let i = 0; i < n; i++)
    parts.push({
      x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.3,
      y: innerHeight * 0.45,
      vx: (Math.random() - 0.5) * 900,
      vy: -300 - Math.random() * 700,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 12,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 4,
      col: COLORS[i % COLORS.length],
      life: 2.4 + Math.random() * 1.2,
    });
  if (!running) {
    running = true;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      c.clearRect(0, 0, innerWidth, innerHeight);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 900 * dt;
        p.vx *= 1 - 1.6 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.r += p.vr * dt;
        p.life -= dt;
        if (p.life <= 0 || p.y > innerHeight + 40) {
          parts.splice(i, 1);
          continue;
        }
        c.save();
        c.globalAlpha = Math.min(1, p.life);
        c.translate(p.x, p.y);
        c.rotate(p.r);
        c.fillStyle = p.col;
        c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.7)));
        c.restore();
      }
      if (parts.length) requestAnimationFrame(step);
      else {
        running = false;
        c.clearRect(0, 0, innerWidth, innerHeight);
      }
    };
    requestAnimationFrame(step);
  }
}
