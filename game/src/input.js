// Merapi Run — controls: keyboard, mouse and touch, all feeding one control object.
// The game reads `ctl` every frame; this file only translates hands into numbers.
export function createInput(canvas, onAction) {
  const keys = new Set();
  const ctl = { pitch: 0, bank: 0, throttle: 0, steering: false, steerX: 0, steerY: 0 };

  function keyName(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === 'Enter' || k === ' ') onAction('start');
    if (k === 'r') onAction('restart');
    if (k === 'c') onAction('camera');
    if (k === 'p') onAction('pause');
    if (k === 'm') onAction('mute');
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    ctl.steering = true;
    ctl.steerX = (e.clientX / window.innerWidth) * 2 - 1;
    ctl.steerY = (e.clientY / window.innerHeight) * 2 - 1;
    canvas.setPointerCapture(e.pointerId);
    onAction('start');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ctl.steering) return;
    ctl.steerX = (e.clientX / window.innerWidth) * 2 - 1;
    ctl.steerY = (e.clientY / window.innerHeight) * 2 - 1;
  });
  canvas.addEventListener('pointerup', () => {
    ctl.steering = false;
    ctl.steerX = 0;
    ctl.steerY = 0;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    ctl.throttle = Math.min(1, Math.max(0, ctl.throttle - Math.sign(e.deltaY) * 0.08));
  }, { passive: false });

  /** Recompute pitch/bank/throttle from whatever the hands are doing now. */
  function poll(dt) {
    let pitch = 0;
    let bank = 0;
    if (keys.has('ArrowUp') || keys.has('w')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('s')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('a')) bank -= 1;
    if (keys.has('ArrowRight') || keys.has('d')) bank += 1;
    if (keys.has('Shift')) ctl.throttle = Math.min(1, ctl.throttle + 0.55 * dt);
    if (keys.has('Control')) ctl.throttle = Math.max(0, ctl.throttle - 0.55 * dt);
    if (keys.has('+') || keys.has('=')) ctl.throttle = Math.min(1, ctl.throttle + 0.55 * dt);
    if (keys.has('-') || keys.has('_')) ctl.throttle = Math.max(0, ctl.throttle - 0.55 * dt);
    // Throttle presets for tired thumbs: 1 idle, 2 cruise, 3 full.
    if (keys.has('1')) ctl.throttle = 0;
    if (keys.has('2')) ctl.throttle = 0.6;
    if (keys.has('3')) ctl.throttle = 1;
    if (ctl.steering) {
      bank = Math.max(-1, Math.min(1, ctl.steerX * 1.4));
      pitch = Math.max(-1, Math.min(1, -ctl.steerY * 0.9));
    }
    ctl.pitch = pitch;
    ctl.bank = bank;
    return ctl;
  }

  return { ctl, poll };
}
