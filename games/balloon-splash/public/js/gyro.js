/* Gyroscope aiming on phones and tablets (with the iOS permission flow). */

/* ================= gyro aiming ================= */
// How it works: the browser reports the device's orientation (alpha/beta/gamma, the same on iPhone and
// Android). Each reading becomes a quaternion in screen space, and the change since the last reading
// gives the turn (around the real-world vertical, so it still works with the phone tilted back) and the
// tilt (around the screen's left-right axis). We avoid devicemotion.rotationRate on purpose: browsers
// name its axes differently, which mixed up up/down and left/right on real phones.
const GY = { on: false, ax: 0, ay: 0, seen: false, need: false, dx: 0, dy: 0, q: null, ang: -1, t: 0 };
const HAS_MOTION = typeof DeviceOrientationEvent !== 'undefined';
const needsPerm = () => HAS_MOTION && typeof DeviceOrientationEvent.requestPermission === 'function';
function scrAngle() {
  // window.orientation first: it is the long-standing value on iOS; screen.orientation is the fallback.
  let a = 0;
  if (typeof window.orientation === 'number') a = window.orientation;
  else if (screen.orientation && typeof screen.orientation.angle === 'number') a = screen.orientation.angle;
  return ((a % 360) + 360) % 360;
}
const D2R = Math.PI / 180;
const gdz = (rate) => (Math.abs(rate) < 0.7 ? 0 : rate - Math.sign(rate) * 0.7); // deg/s dead zone
const _ge = new THREE.Euler(),
  _gq = new THREE.Quaternion(),
  _gs = new THREE.Quaternion(),
  _gd = new THREE.Quaternion(),
  _gz = new THREE.Vector3(0, 0, 1);
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  GY.seen = true;
  const t = performance.now(),
    ang = scrAngle();
  // Device -> Earth rotation: Rz(alpha) * Rx(beta) * Ry(gamma), Earth frame has Z pointing up.
  _ge.set(e.beta * D2R, e.gamma * D2R, (e.alpha || 0) * D2R, 'ZXY');
  _gq.setFromEuler(_ge);
  // Screen frame: undo the screen rotation so x = screen right, y = screen up, z = out of the screen.
  _gq.multiply(_gs.setFromAxisAngle(_gz, -ang * D2R));
  const prev = GY.q,
    dt = (t - GY.t) / 1000;
  const fresh = !prev || ang !== GY.ang || dt <= 0 || dt > 0.25;
  if (!prev) GY.q = new THREE.Quaternion();
  if (!fresh) {
    // Turn: change measured in the Earth frame, around the vertical axis.
    _gd.copy(prev).invert().premultiply(_gq);
    if (_gd.w < 0) _gd.set(-_gd.x, -_gd.y, -_gd.z, -_gd.w);
    const yaw = 2 * _gd.z;
    // Tilt: change measured in the screen frame, around the screen's left-right axis.
    _gd.copy(prev).invert().multiply(_gq);
    if (_gd.w < 0) _gd.set(-_gd.x, -_gd.y, -_gd.z, -_gd.w);
    const pitch = 2 * _gd.x;
    if (Math.abs(yaw) < 0.6 && Math.abs(pitch) < 0.6) {
      // skip sensor glitches (a jump of more than ~35 degrees in one reading)
      const k = D2R * dt,
        r2d = 1 / D2R / dt;
      GY.ax += gdz(pitch * r2d) * k * (SET.gyroInvY ? -1 : 1);
      GY.ay += gdz(yaw * r2d) * k * (SET.gyroInvX ? -1 : 1);
    }
  }
  GY.q.copy(_gq);
  GY.ang = ang;
  GY.t = t;
}
function gyroListen(on) {
  if (on && !GY.on) {
    addEventListener('deviceorientation', onOrient);
    GY.on = true;
    GY.q = null;
  } else if (!on && GY.on) {
    removeEventListener('deviceorientation', onOrient);
    GY.on = false;
  }
}
function gyroMsg(t, ok) {
  const m = $('gyroMsg');
  if (!m) return;
  m.textContent = t || '';
  m.hidden = !t;
  m.classList.toggle('ok', !!ok);
}
async function gyroEnable(fromSettings) {
  if (!HAS_MOTION) {
    gyroMsg('This browser has no motion sensor support.');
    return false;
  }
  if (needsPerm()) {
    let r = 'denied';
    try {
      r = await DeviceOrientationEvent.requestPermission();
    } catch (e) {
      r = 'error';
    }
    if (r !== 'granted') {
      gyroMsg(
        r === 'error'
          ? 'Tap the button again to allow motion access.'
          : IOS
            ? 'Motion access is blocked. Close this tab, open the game again and tap Allow. If no popup appears: iPhone/iPad Settings → Apps → Safari → Motion & Orientation Access, turn it on, then reload.'
            : 'Motion sensors are blocked for this site. Allow "Motion sensors" in your browser\'s site settings (tap the icon next to the address), then reload.',
      );
      return false;
    }
  }
  gyroListen(true);
  GY.seen = false;
  if (fromSettings) {
    gyroMsg('');
    setTimeout(() => {
      if (SET.gyro === 'off') return;
      if (!GY.seen) gyroMsg('No gyroscope found on this device, so gyro aiming will not do anything here.');
      else gyroMsg('Gyro is working. Turn the device to move the dot.', true);
    }, 1200);
  }
  return true;
}
async function setGyro(mode) {
  const prev = SET.gyro;
  SET.gyro = mode;
  renderGyro();
  if (mode === 'off') {
    gyroListen(false);
    gyroMsg('');
    saveSet();
    return;
  }
  const ok = await gyroEnable(true);
  if (!ok) {
    SET.gyro = prev === 'off' ? 'off' : prev;
    if (!GY.on) SET.gyro = 'off';
    renderGyro();
  }
  saveSet();
}
function renderGyro() {
  const seg = $('gyroSeg');
  if (!seg) return;
  seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.g === SET.gyro));
  $('gyroOpts').hidden = SET.gyro === 'off';
  $('sGyroS').value = SET.gyroSens;
  $('sGyroX').checked = SET.gyroInvX;
  $('sGyroY').checked = SET.gyroInvY;
}
function gyroTick(rdt) {
  const a = GY.ax,
    b = GY.ay;
  GY.ax = GY.ay = 0;
  if (!$('settings').hidden && SET.gyro !== 'off') {
    GY.dx = clamp(GY.dx - b * SET.gyroSens * 70, -52, 52) * Math.pow(0.25, rdt);
    GY.dy = clamp(GY.dy - a * SET.gyroSens * 70, -28, 28) * Math.pow(0.25, rdt);
    $('gyroDot').style.transform = `translate(${GY.dx.toFixed(1)}px,${GY.dy.toFixed(1)}px)`;
  }
  if (SET.gyro === 'off' || !isTouch() || state !== 'play' || !player || player.state !== 'alive') return;
  if (SET.gyro === 'aim' && !mouseL && !mouseR) return;
  const k = SET.gyroSens * (1 - aimBlend * 0.35);
  camYaw += b * k;
  camPitch = clamp(camPitch + a * k * IY(), -1.2, 1.3);
}
// Android: start right away. iPhone/iPad: Safari needs a tap before motion access, so ask on the next tap.
if (SET.gyro !== 'off') {
  if (needsPerm()) GY.need = true;
  else gyroListen(true);
}
const gyroGesture = () => {
  if (!GY.need) return;
  GY.need = false;
  gyroEnable(false).then((ok) => {
    if (!ok) {
      SET.gyro = 'off';
      saveSet();
      renderGyro();
      if (state === 'play') padNote('Gyro aiming is off: motion access was not allowed.');
    }
  });
};
document.addEventListener('touchend', gyroGesture, true);
document.addEventListener('click', gyroGesture, true);
