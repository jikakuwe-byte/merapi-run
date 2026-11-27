// Merapi Run — the glass: HUD tapes and gauges, the cockpit panel, and the title,
// crash and delivery screens. Everything here is drawn, never simulated.
import { RINGS, PALETTE, SCORING } from './config.js';
import { nextRing, scoreBreakdown } from './world.js';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function fmt(n, digits = 0) {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits });
}

/** A round gauge: dial, ticks, a needle and a label. */
function dial(ctx, x, y, r, value, min, max, label, unit, accent) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#10161d';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#3d4a57';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0a0e12';
  ctx.beginPath();
  ctx.arc(0, 0, r - 5, 0, TAU);
  ctx.fill();
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? '#cfe3f2' : '#5b6b7a';
    ctx.lineWidth = major ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
    ctx.lineTo(Math.cos(a) * (r - (major ? 16 : 12)), Math.sin(a) * (r - (major ? 16 : 12)));
    ctx.stroke();
  }
  const frac = clamp((value - min) / (max - min), 0, 1);
  const na = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(na) * (r - 14), Math.sin(na) * (r - 14));
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `bold ${Math.max(11, r * 0.32)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(fmt(value), 0, r * 0.42);
  ctx.fillStyle = '#9db8cc';
  ctx.font = `${Math.max(9, r * 0.2)}px system-ui, sans-serif`;
  ctx.fillText(label, 0, -r * 0.52);
  ctx.fillText(unit, 0, r * 0.68);
  ctx.restore();
}

/** The attitude ball: sky and earth rolling with the bank, pitched with the nose. */
function attitude(ctx, x, y, r, bank, pitch) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  ctx.rotate(-bank);
  const py = clamp(pitch, -0.6, 0.6) * r * 1.6;
  ctx.fillStyle = '#3f7fc4';
  ctx.fillRect(-r, -r + py - r, r * 2, r * 2);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-r, py, r * 2, r * 2);
  ctx.strokeStyle = '#eaf6ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, py);
  ctx.lineTo(r, py);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-r * 0.55, py - 14, r * 0.28, 2);
  ctx.fillRect(r * 0.27, py - 14, r * 0.28, 2);
  ctx.restore();
  ctx.strokeStyle = '#3d4a57';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  // Fixed wings: the aircraft symbol never rolls.
  ctx.strokeStyle = '#ffc53d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r - 4, y);
  ctx.lineTo(x - r * 0.35, y);
  ctx.moveTo(x + r * 0.35, y);
  ctx.lineTo(x + r + 4, y);
  ctx.stroke();
  ctx.fillStyle = '#ffc53d';
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, TAU);
  ctx.fill();
}

function bar(ctx, x, y, w, h, frac, colour, label) {
  ctx.fillStyle = 'rgba(10,16,22,0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4);
  ctx.strokeStyle = 'rgba(234,246,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
}

/** The flight data: speed, altitude, vertical speed, heading tape, score, fuel, hull. */
export function drawHud(ctx, w, h, state, mode) {
  const pad = 16;
  ctx.textBaseline = 'alphabetic';
  // The cockpit panel first, so the canopy struts never cover the glass HUD.
  if (mode === 'cockpit') drawCockpitPanel(ctx, w, h, state);
  // Top-left: the numbers that matter.
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(pad - 6, pad - 6, 218, 92);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${fmt(state.speed * 1.944)}`, pad, pad + 26);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('KT', pad + 62, pad + 26);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`${fmt(state.y * 3.281)}`, pad, pad + 58);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('FT  ALT', pad + 72, pad + 58);
  ctx.fillStyle = state.vs >= 0 ? '#7be3a8' : '#ffb347';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${state.vs >= 0 ? '+' : ''}${fmt(state.vs * 196.85)} FPM`, pad, pad + 84);

  // Top-centre: the compass tape.
  const headingDeg = ((state.heading * 180) / Math.PI + 360) % 360;
  const tapeW = 300;
  const tapeX = w / 2 - tapeW / 2;
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(tapeX, pad - 6, tapeW, 44);
  ctx.save();
  ctx.beginPath();
  ctx.rect(tapeX, pad - 6, tapeW, 44);
  ctx.clip();
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let d = -75; d <= 75; d += 15) {
    const deg = Math.round((headingDeg + d + 360) % 360);
    const x = w / 2 + d * 2;
    const major = deg % 90 === 0;
    ctx.strokeStyle = major ? PALETTE.hud : PALETTE.hudDim;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, pad + 26);
    ctx.lineTo(x, pad + (major ? 14 : 20));
    ctx.stroke();
    if (deg % 30 === 0) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg).padStart(3, '0');
      ctx.fillText(label, x, pad + 12);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.ringNext;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 7, pad - 6);
  ctx.lineTo(w / 2 + 7, pad - 6);
  ctx.lineTo(w / 2, pad + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, w / 2, pad + 36);

  // Top-right: score, time, rings, fuel, hull.
  const rx = w - pad - 218;
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(rx - 6, pad - 6, 230, 104);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${fmt(state.score)}`, w - pad, pad + 24);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  const mins = Math.floor(state.time / 60);
  const secs = Math.floor(state.time % 60);
  ctx.fillText(`${mins}:${String(secs).padStart(2, '0')}   THR ${Math.round(state.throttle * 100)}%`, w - pad, pad + 46);
  for (let i = 0; i < RINGS.length; i += 1) {
    const dx = w - pad - 14 - i * 22;
    ctx.fillStyle = i < state.ringsPassed ? PALETTE.ringDone : i === state.ringsPassed ? PALETTE.ringNext : 'rgba(234,246,255,0.3)';
    ctx.beginPath();
    ctx.arc(dx, pad + 66, 7, 0, TAU);
    ctx.fill();
  }
  bar(ctx, rx, pad + 84, 104, 10, state.fuel / 100, state.fuel < 20 ? PALETTE.warning : '#37d67a', 'FUEL');
  bar(ctx, rx + 112, pad + 84, 104, 10, state.hull / 100, '#7fd4ff', 'HULL');

  // Bottom-centre: where to go next. In the cockpit it rides above the panel
  // so it never covers the attitude ball.
  const gy = mode === 'cockpit' ? h - 196 : h - 56;
  const ring = nextRing(state);
  ctx.textAlign = 'center';
  if (ring) {
    const dx = ring.x - state.x;
    const dz = ring.z - state.z;
    const bearing = Math.atan2(dx, dz);
    let rel = bearing - state.heading;
    while (rel > Math.PI) rel -= TAU;
    while (rel < -Math.PI) rel += TAU;
    const dist = Math.round(Math.sqrt(dx * dx + dz * dz + (ring.y - state.y) ** 2));
    const arrow = rel > 0.5 ? '⤴' : rel < -0.5 ? '⤵' : rel > 0.12 ? '→' : rel < -0.12 ? '←' : '↑';
    ctx.fillStyle = 'rgba(8,14,20,0.55)';
    ctx.fillRect(w / 2 - 150, gy, 300, 36);
    ctx.fillStyle = PALETTE.ringNext;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(`${arrow}  RING ${state.ringsPassed + 1}/${RINGS.length}   ${fmt(dist)}m  ${ring.y > state.y + 12 ? '▲ CLIMB' : ring.y < state.y - 12 ? '▼ DESCEND' : ''}`, w / 2, gy + 24);
  } else {
    ctx.fillStyle = 'rgba(8,14,20,0.55)';
    ctx.fillRect(w / 2 - 170, gy, 340, 36);
    ctx.fillStyle = PALETTE.ringDone;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('COURSE COMPLETE — LAND AT KUNTUL FIELD', w / 2, gy + 24);
  }

  // Centre message, fading out.
  if (state.message && state.messageTime > 0) {
    ctx.globalAlpha = clamp(state.messageTime, 0, 1);
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(state.message, w / 2, h * 0.3);
    ctx.globalAlpha = 1;
  }
  if (state.groundWarning && state.status === 'flying') {
    const blink = Math.floor(performance.now() / 300) % 2 === 0;
    if (blink) {
      ctx.fillStyle = PALETTE.warning;
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ PULL UP ⚠', w / 2, h * 0.42);
    }
  }
}

/** The lit dashboard across the bottom of the cockpit view. */
export function drawCockpitPanel(ctx, w, h, state) {
  const panelH = 168;
  const g = ctx.createLinearGradient(0, h - panelH, 0, h);
  g.addColorStop(0, '#1a222b');
  g.addColorStop(1, '#0a0e12');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h - panelH + 26);
  ctx.quadraticCurveTo(w / 2, h - panelH - 8, w, h - panelH + 26);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3d4a57';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h - panelH + 26);
  ctx.quadraticCurveTo(w / 2, h - panelH - 8, w, h - panelH + 26);
  ctx.stroke();
  // Canopy struts.
  ctx.fillStyle = 'rgba(10,14,18,0.9)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.1, 0);
  ctx.lineTo(w * 0.04, h * 0.5);
  ctx.lineTo(0, h * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0);
  ctx.lineTo(w * 0.9, 0);
  ctx.lineTo(w * 0.96, h * 0.5);
  ctx.lineTo(w, h * 0.5);
  ctx.closePath();
  ctx.fill();
  const cy = h - panelH / 2 + 8;
  attitude(ctx, w * 0.5, cy, 52, state.bank, state.pitch);
  dial(ctx, w * 0.5 - 150, cy, 46, state.speed * 1.944, 0, 220, 'AIRSPEED', 'KT', '#7fd4ff');
  dial(ctx, w * 0.5 + 150, cy, 46, state.y * 3.281, 0, 12000, 'ALTITUDE', 'FT', '#ffc53d');
  bar(ctx, w * 0.5 - 265, cy - 30, 90, 12, state.fuel / 100, state.fuel < 20 ? PALETTE.warning : '#37d67a', 'FUEL');
  bar(ctx, w * 0.5 - 265, cy + 8, 90, 12, state.throttle, '#ffb347', 'THROTTLE');
  ctx.fillStyle = '#9db8cc';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KUNTUL-9 · MERAPI RUN', w * 0.5 + 265, cy - 24);
  ctx.fillText(`RINGS ${state.ringsPassed}/${RINGS.length}`, w * 0.5 + 265, cy + 2);
  ctx.fillText(`SCORE ${fmt(state.score)}`, w * 0.5 + 265, cy + 24);
}

function overlay(ctx, w, h, top, bottom) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawTitle(ctx, w, h, best) {
  overlay(ctx, w, h, 'rgba(10,20,36,0.82)', 'rgba(20,12,8,0.88)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('A TINY COURIER PLANE · ONE ISLAND · EIGHT RINGS', w / 2, h * 0.2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('MERAPI RUN', w / 2, h * 0.2 + 84);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Fly the rings. Mind the volcano. Bring the mail home.', w / 2, h * 0.2 + 122);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '17px system-ui, sans-serif';
  const lines = [
    '↑ / ↓  or  W / S — pitch up and down',
    '← / →  or  A / D — bank and turn',
    'SHIFT / CTRL  or  wheel — throttle up and down',
    'C — chase / cockpit camera      P — pause      R — restart      M — sound',
    'Land on the runway to refuel. Land after all eight rings to deliver the mail.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.52 + i * 28));
  const blink = Math.floor(performance.now() / 600) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffc53d';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO FLY', w / 2, h * 0.52 + lines.length * 28 + 30);
  }
  if (best > 0) {
    ctx.fillStyle = '#9db8cc';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Best delivery so far: ${fmt(best)} pts`, w / 2, h * 0.52 + lines.length * 28 + 62);
  }
}

export function drawEnd(ctx, w, h, state, best) {
  const won = state.status === 'won';
  overlay(ctx, w, h, won ? 'rgba(40,32,6,0.78)' : 'rgba(36,8,6,0.8)', 'rgba(8,10,16,0.88)');
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffc53d' : '#ff5a3c';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(won ? 'MAIL DELIVERED' : 'WRECKED', w / 2, h * 0.34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(
    won ? 'All eight rings, one soft landing. The island applauds.' : state.crashReason || 'The island always wins that argument.',
    w / 2,
    h * 0.34 + 40,
  );
  ctx.fillStyle = '#eaf6ff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`SCORE ${fmt(state.score)}   ·   RINGS ${state.ringsPassed}/${RINGS.length}   ·   TIME ${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`, w / 2, h * 0.34 + 92);
  if (won) {
    const bd = scoreBreakdown(state);
    ctx.fillStyle = '#9db8cc';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(
      `Rings ${fmt(bd.rings)}  +  Landing ${fmt(bd.landing)}  +  Time ${fmt(bd.time)}  +  Fuel ${fmt(bd.fuel)}`,
      w / 2,
      h * 0.34 + 122,
    );
  }
  if (won && state.time < SCORING.parTimeSeconds) {
    ctx.fillStyle = '#7be3a8';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(`Under the ${SCORING.parTimeSeconds}s par time — time bonus banked.`, w / 2, h * 0.34 + 150);
  }
  if (state.score > best) {
    ctx.fillStyle = '#ffc53d';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('★ New best delivery! ★', w / 2, h * 0.34 + 156);
  }
  const blink = Math.floor(performance.now() / 600) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('PRESS R TO FLY AGAIN', w / 2, h * 0.34 + 196);
  }
}
