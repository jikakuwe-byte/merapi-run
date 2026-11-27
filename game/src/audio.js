// Merapi Run — sound, all synthesised: an engine hum that follows the throttle, wind
// that follows the speed, and chimes for rings, landings and wrecks. No audio files.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;
  let started = false;
  let lastWarnBeep = 0;

  function ensure() {
    if (started) {
      if (ctx && ctx.state === 'suspended') void ctx.resume();
      return;
    }
    started = true;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      // Engine: a sawtooth through a low pass, pitched by the throttle.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      // Wind: looped noise through a band pass, louder the faster you fly.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 700;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      noise.start();
    } catch {
      ctx = null;
    }
  }

  function tone(freq, dur, type, gain, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    ensure,
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** Called every frame while flying: engine and wind follow the plane. */
    setFlight(throttle, speed, warning) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.075, t, 0.1);
      engineOsc.frequency.setTargetAtTime(52 + throttle * 68 + speed * 0.25, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.12, Math.max(0, (speed - 25) * 0.0016)), t, 0.15);
      // A ground-proximity beeper: one short blip, at most once a second.
      if (warning && t - lastWarnBeep > 0.9) {
        lastWarnBeep = t;
        tone(660, 0.12, 'square', 0.05);
      }
    },
    ring() {
      tone(880, 0.35, 'sine', 0.16);
      tone(1318, 0.5, 'sine', 0.14, 0.09);
    },
    takeoff() {
      tone(392, 0.3, 'triangle', 0.12);
      tone(523, 0.4, 'triangle', 0.12, 0.1);
    },
    land() {
      tone(220, 0.25, 'triangle', 0.16);
      tone(330, 0.4, 'triangle', 0.14, 0.08);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, i * 0.13));
    },
    crash() {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const len = ctx.sampleRate * 0.5;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = 0.4;
      src.connect(g);
      g.connect(ctx.destination);
      src.start(t);
      tone(70, 0.6, 'sine', 0.3);
    },
    warn() {
      tone(660, 0.12, 'square', 0.05);
    },
  };
}
