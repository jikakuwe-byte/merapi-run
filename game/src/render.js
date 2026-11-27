// Merapi Run — the picture: sky, sea and a heightfield island projected in 3D onto a
// 2D canvas, then the runway, the glowing rings, the volcano and the aircraft.
// No game rules here; world.js owns those.
import { WORLD, RUNWAY, RINGS, PALETTE, VIEW } from './config.js';
import { heightAt, overRunway } from './world.js';
import { valueNoise, mulberry32 } from './random.js';

const TAU = Math.PI * 2;
const GRID = 50; // terrain cell size, metres
const SUN = { x: -0.45, y: 0.72, z: -0.52 }; // fixed sun direction, normalised below

function norm3(x, y, z) {
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}
const SUN_N = norm3(SUN.x, SUN.y, SUN.z);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function toHex(c) {
  return `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
}
function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return toHex([lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)]);
}
function shadeHex(hex, f) {
  const c = hexRgb(hex);
  return toHex([c[0] * f, c[1] * f, c[2] * f]);
}

/** Camera for a view mode: chase follows the plane, cockpit sits in it. */
export function cameraFor(state, mode) {
  const h = state.heading;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  if (mode === 'cockpit') {
    return {
      x: state.x,
      y: state.y + VIEW.cockpitHeight,
      z: state.z,
      heading: h,
      // Half the pitch: a climbing nose would otherwise hide the island.
      pitch: state.pitch * 0.5,
      bank: 0,
    };
  }
  return {
    x: state.x - fx * VIEW.chaseDistance,
    y: state.y + VIEW.chaseHeight,
    z: state.z - fz * VIEW.chaseDistance,
    heading: h,
    pitch: state.pitch * 0.55,
    bank: 0,
  };
}

/** A projector: world point -> screen point (or null behind the camera). */
export function makeProjector(cam, w, h) {
  const f = (h / 2) / Math.tan(((VIEW.fovDeg / 2) * Math.PI) / 180);
  const sh = Math.sin(cam.heading);
  const ch = Math.cos(cam.heading);
  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);
  const cx0 = w / 2;
  const cy0 = h / 2;
  return function project(px, py, pz) {
    const dx = px - cam.x;
    const dy = py - cam.y;
    const dz = pz - cam.z;
    // Camera space: forward, right, up — then tilt by camera pitch.
    const cz0 = dx * sh + dz * ch;
    const cx = dx * ch - dz * sh;
    const cy = dy;
    const depth = cz0 * cp + cy * sp;
    const up = cy * cp - cz0 * sp;
    if (depth < 2) return null;
    return { x: cx0 + (f * cx) / depth, y: cy0 - (f * up) / depth, depth, s: f / depth };
  };
}

// --- terrain colour -------------------------------------------------------
function terrainColour(x, z, h, slope) {
  // Two flat sea tones: a gradient per cell drew the grid on the water.
  if (h < 0.4) return h < -8 ? PALETTE.seaDeep : PALETTE.seaShallow;
  const dv = Math.sqrt((x - WORLD.volcano.x) ** 2 + (z - WORLD.volcano.z) ** 2);
  if (dv < WORLD.volcano.radius * 0.55) {
    return h > 240 ? PALETTE.snow : PALETTE.volcanoRock;
  }
  if (h < 6) return PALETTE.sand;
  const forest = valueNoise(x * 0.02, z * 0.02, 11);
  const grass = mixHex(PALETTE.grassLow, PALETTE.grassHigh, clamp(valueNoise(x * 0.05, z * 0.05, 3), 0, 1));
  if (h < 130) {
    // Forest fades in over a band of noise instead of cutting in at one value,
    // so the treeline reads as a treeline and not a fence.
    const f = clamp((forest - 0.55) / 0.2, 0, 1);
    return mixHex(grass, PALETTE.forest, f);
  }
  if (h > 210) return PALETTE.snow;
  if (h > 130 || slope > 0.55) return PALETTE.rock;
  return grass;
}

const CLOUDS = (() => {
  const rnd = mulberry32(20261127);
  const list = [];
  for (let i = 0; i < 10; i += 1) {
    list.push({
      x: -1500 + rnd() * 3000,
      y: 260 + rnd() * 120,
      z: 100 + rnd() * 2400,
      s: 42 + rnd() * 55,
      drift: 2 + rnd() * 3,
    });
  }
  return list;
})();

function drawSky(ctx, w, h, cam, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyHorizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h * 0.75);
  // Sun, low over the sea to the west, with a soft glow.
  const sunX = w * 0.2;
  const sunY = h * 0.3;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
  glow.addColorStop(0, 'rgba(255,217,138,0.95)');
  glow.addColorStop(0.25, 'rgba(255,190,110,0.55)');
  glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, TAU);
  ctx.fill();
  // Clouds drift slowly with time; they are world-anchored, so they parallax.
  void time;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const c of CLOUDS) {
    const px = w * (0.5 + (c.x - cam.x) / 3000);
    const py = h * 0.16 + ((c.y - cam.y) / 500) * h * 0.3 + ((c.z - cam.z) / 2600) * h * 0.12;
    if (px < -160 || px > w + 160 || py < -40 || py > h * 0.55) continue;
    ctx.beginPath();
    ctx.ellipse(px, py, c.s, c.s * 0.32, 0, 0, TAU);
    ctx.ellipse(px - c.s * 0.5, py + 6, c.s * 0.6, c.s * 0.24, 0, 0, TAU);
    ctx.ellipse(px + c.s * 0.55, py + 5, c.s * 0.55, c.s * 0.22, 0, 0, TAU);
    ctx.fill();
  }
}

function drawDistantSea(ctx, project, w, h, cam) {
  // One wide quad at sea level, drawn before the terrain so the island covers it.
  // It starts well ahead of the camera (anything behind the lens cannot project)
  // and runs past the terrain grid, so the horizon is sea in every direction.
  const nearZ = cam.z + 600;
  const corners = [
    project(-3200, 0.4, nearZ),
    project(3200, 0.4, nearZ),
    project(3200, 0.4, 4600),
    project(-3200, 0.4, 4600),
  ];
  if (corners.some((c) => c === null)) return;
  const top = Math.min(...corners.map((c) => c.y));
  const bottom = Math.max(...corners.map((c) => c.y));
  const g = ctx.createLinearGradient(0, top, 0, Math.max(bottom, top + 1));
  g.addColorStop(0, PALETTE.skyHorizon);
  g.addColorStop(0.35, PALETTE.seaShallow);
  g.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fill();
}

function drawTerrain(ctx, project, cam, time) {
  void time;
  const tris = [];
  const x0 = WORLD.minX;
  const x1 = WORLD.maxX;
  const z0 = WORLD.minZ;
  const z1 = WORLD.maxZ;
  // Cache heights for this frame's grid.
  const cols = Math.round((x1 - x0) / GRID) + 1;
  const rows = Math.round((z1 - z0) / GRID) + 1;
  const H = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      H[j * cols + i] = heightAt(x0 + i * GRID, z0 + j * GRID);
    }
  }
  for (let j = 0; j < rows - 1; j += 1) {
    for (let i = 0; i < cols - 1; i += 1) {
      const x = x0 + i * GRID;
      const z = z0 + j * GRID;
      const cx = x + GRID / 2;
      const cz = z + GRID / 2;
      const dcx = cx - cam.x;
      const dcz = cz - cam.z;
      if (dcx * dcx + dcz * dcz > 1500 * 1500) continue;
      const h00 = H[j * cols + i];
      const h10 = H[j * cols + i + 1];
      const h01 = H[(j + 1) * cols + i];
      const h11 = H[(j + 1) * cols + i + 1];
      const mid = (h00 + h10 + h01 + h11) / 4;
      const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / GRID;
      const base = terrainColour(cx, cz, mid, slope);
      // Fake sun: shade from the height gradient. Water stays flat — shading
      // the sea floor's bumps is what drew the wireframe grid on the water.
      const gx = (h10 + h11 - h00 - h01) / (2 * GRID);
      const gz = (h01 + h11 - h00 - h10) / (2 * GRID);
      const n = norm3(-gx, 1, -gz);
      const lambert = mid < 0.4 ? 1 : 0.78 + 0.22 * Math.max(0, n.x * SUN_N.x + n.y * SUN_N.y + n.z * SUN_N.z);
      const avgDepth = Math.sqrt(dcx * dcx + dcz * dcz);
      const fog = clamp((avgDepth - 550) / 1700, 0, 0.62);
      const colour = mixHex(shadeHex(base, lambert), PALETTE.skyHorizon, fog);
      tris.push({
        depth: avgDepth,
        colour,
        pts: [
          [x, h00, z],
          [x + GRID, h10, z],
          [x, h01, z + GRID],
        ],
      });
      tris.push({
        depth: avgDepth,
        colour,
        pts: [
          [x + GRID, h10, z],
          [x + GRID, h11, z + GRID],
          [x, h01, z + GRID],
        ],
      });
    }
  }
  tris.sort((a, b) => b.depth - a.depth);
  for (const t of tris) {
    const p0 = project(t.pts[0][0], t.pts[0][1], t.pts[0][2]);
    const p1 = project(t.pts[1][0], t.pts[1][1], t.pts[1][2]);
    const p2 = project(t.pts[2][0], t.pts[2][1], t.pts[2][2]);
    if (!p0 || !p1 || !p2) continue;
    ctx.fillStyle = t.colour;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.closePath();
    ctx.fill();
  }
}

function quad(ctx, project, corners, fill) {
  const ps = corners.map((c) => project(c[0], c[1], c[2]));
  if (ps.some((p) => p === null)) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(ps[0].x, ps[0].y);
  for (let i = 1; i < ps.length; i += 1) ctx.lineTo(ps[i].x, ps[i].y);
  ctx.closePath();
  ctx.fill();
}

function drawRunway(ctx, project, state) {
  const y = RUNWAY.height + 0.25;
  const hw = RUNWAY.width / 2;
  quad(
    ctx,
    project,
    [
      [RUNWAY.x - hw, y, RUNWAY.zStart],
      [RUNWAY.x + hw, y, RUNWAY.zStart],
      [RUNWAY.x + hw, y, RUNWAY.zEnd],
      [RUNWAY.x - hw, y, RUNWAY.zEnd],
    ],
    PALETTE.runway,
  );
  // Centreline dashes and threshold bars.
  for (let z = RUNWAY.zStart + 30; z < RUNWAY.zEnd - 20; z += 60) {
    quad(
      ctx,
      project,
      [
        [RUNWAY.x - 1.6, y + 0.05, z],
        [RUNWAY.x + 1.6, y + 0.05, z],
        [RUNWAY.x + 1.6, y + 0.05, z + 26],
        [RUNWAY.x - 1.6, y + 0.05, z + 26],
      ],
      PALETTE.runwayMark,
    );
  }
  for (const zz of [RUNWAY.zStart + 8, RUNWAY.zEnd - 14]) {
    quad(
      ctx,
      project,
      [
        [RUNWAY.x - hw + 4, y + 0.05, zz],
        [RUNWAY.x + hw - 4, y + 0.05, zz],
        [RUNWAY.x + hw - 4, y + 0.05, zz + 6],
        [RUNWAY.x - hw + 4, y + 0.05, zz + 6],
      ],
      PALETTE.runwayMark,
    );
  }
  // Edge lights, warm dots down both sides.
  ctx.fillStyle = '#ffb347';
  for (let z = RUNWAY.zStart + 15; z <= RUNWAY.zEnd - 10; z += 45) {
    for (const sx of [-hw, hw]) {
      const p = project(RUNWAY.x + sx, y + 0.6, z);
      if (p) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.5, p.s * 0.5), 0, TAU);
        ctx.fill();
      }
    }
  }
  // Once the course is done, a green beacon column marks the runway to come home to.
  if (state.ringsPassed >= RINGS.length) {
    const beamBase = project(RUNWAY.x, RUNWAY.height + 2, (RUNWAY.zStart + RUNWAY.zEnd) / 2);
    const beamTop = project(RUNWAY.x, RUNWAY.height + 190, (RUNWAY.zStart + RUNWAY.zEnd) / 2);
    if (beamBase && beamTop) {
      const g = ctx.createLinearGradient(beamBase.x, beamBase.y, beamTop.x, beamTop.y);
      g.addColorStop(0, 'rgba(55,214,122,0.65)');
      g.addColorStop(1, 'rgba(55,214,122,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = Math.max(3, beamBase.s * 3);
      ctx.beginPath();
      ctx.moveTo(beamBase.x, beamBase.y);
      ctx.lineTo(beamTop.x, beamTop.y);
      ctx.stroke();
    }
  }
  // A windsock and two hangars beside the threshold.
  const sock = project(RUNWAY.x + hw + 14, RUNWAY.height + 12, RUNWAY.zStart + 24);
  const sockBase = project(RUNWAY.x + hw + 14, RUNWAY.height, RUNWAY.zStart + 24);
  if (sock && sockBase) {
    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sock.x, sock.y);
    ctx.stroke();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y);
    ctx.lineTo(sock.x + 14, sock.y + 3);
    ctx.lineTo(sock.x, sock.y + 6);
    ctx.closePath();
    ctx.fill();
  }
  void state;
}

function drawRings(ctx, project, state, time) {
  for (let i = 0; i < RINGS.length; i += 1) {
    const ring = RINGS[i];
    const done = i < state.ringsPassed;
    const next = i === state.ringsPassed;
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) continue;
    // A hoop right beside the lens would fill the frame with one giant circle;
    // it has already been flown through, so let it go.
    if (centre.depth < 40) continue;
    const radius = centre.s * ring.r;
    if (radius < 2 || radius > 900) continue;
    const colour = done ? PALETTE.ringDone : next ? PALETTE.ringNext : PALETTE.ringTodo;
    // Face the camera: squash by the angle between the ring's normal and the view.
    const nx = Math.sin(state.heading);
    const nz = Math.cos(state.heading);
    const vx = ring.x - (state.x - Math.sin(state.heading) * VIEW.chaseDistance);
    const vz = ring.z - (state.z - Math.cos(state.heading) * VIEW.chaseDistance);
    const vl = Math.sqrt(vx * vx + vz * vz) || 1;
    const facing = clamp(Math.abs((nx * vx + nz * vz) / vl), 0.25, 1);
    ctx.save();
    ctx.globalAlpha = done ? 0.45 : next ? 0.95 : 0.7;
    ctx.strokeStyle = colour;
    ctx.lineWidth = next ? 5 : 3.5;
    if (next) {
      ctx.shadowColor = colour;
      ctx.shadowBlur = 18 + 8 * Math.sin(time * 4);
    }
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, radius, radius * facing, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    if (next) {
      // A light beam so the next ring can be found from anywhere.
      const top = project(ring.x, ring.y + 160, ring.z);
      if (top) {
        const g = ctx.createLinearGradient(centre.x, centre.y, top.x, top.y);
        g.addColorStop(0, 'rgba(255,197,61,0.5)');
        g.addColorStop(1, 'rgba(255,197,61,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(2, radius * 0.12);
        ctx.beginPath();
        ctx.moveTo(centre.x, centre.y);
        ctx.lineTo(top.x, top.y);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.ringNext;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`RING ${i + 1} — ${Math.round(centre.depth)}m`, centre.x, centre.y - radius - 12);
    }
  }
}

function drawVolcano(ctx, project, state, time) {
  // Smoke puffs rising off the crater, and a lava glow on its rim. The heights
  // come from the terrain itself, so the smoke and lava sit on the mountain
  // instead of floating above it.
  const craterY = heightAt(WORLD.volcano.x, WORLD.volcano.z) + 6;
  for (let i = 0; i < 5; i += 1) {
    const t = ((time * 6 + i * 34) % 170) / 170;
    const px = WORLD.volcano.x + Math.sin(i * 2.4) * 22 + t * 40;
    const py = craterY + t * 130;
    const pz = WORLD.volcano.z + Math.cos(i * 1.9) * 18 - t * 25;
    const p = project(px, py, pz);
    if (!p) continue;
    // Capped: a puff beside the lens once filled the whole frame with grey.
    const r = Math.min(p.s * (10 + t * 18), 60);
    if (r < 1) continue;
    ctx.fillStyle = `rgba(120,116,112,${0.35 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.lava;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * TAU + 0.4;
    const lx = WORLD.volcano.x + Math.cos(a) * 62;
    const lz = WORLD.volcano.z + Math.sin(a) * 62;
    const p = project(lx, heightAt(lx, lz) + 2, lz);
    if (!p) continue;
    ctx.save();
    ctx.shadowColor = PALETTE.lava;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, p.s * 1.6), 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  void state;
}

/** The courier plane in chase view, banking with the turn. */
function drawPlane(ctx, w, h, state) {
  const cx = w / 2;
  const cy = h * 0.56;
  const s = Math.min(w, h) / 780;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank);
  ctx.scale(s, s);
  // Shadow of the plane on nothing — the plane is the hero: fuselage, swept wings, tail.
  ctx.fillStyle = '#dfe9f2';
  ctx.beginPath(); // fuselage
  ctx.moveTo(0, -78);
  ctx.quadraticCurveTo(14, -40, 12, 30);
  ctx.quadraticCurveTo(10, 62, 0, 70);
  ctx.quadraticCurveTo(-10, 62, -12, 30);
  ctx.quadraticCurveTo(-14, -40, 0, -78);
  ctx.fill();
  ctx.fillStyle = '#f4a259'; // orange cheatline
  ctx.fillRect(-11, -18, 22, 7);
  ctx.fillStyle = '#2b4a6b'; // wings
  ctx.beginPath();
  ctx.moveTo(-10, -6);
  ctx.lineTo(-92, 34);
  ctx.lineTo(-88, 48);
  ctx.lineTo(-8, 26);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(10, -6);
  ctx.lineTo(92, 34);
  ctx.lineTo(88, 48);
  ctx.lineTo(8, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b4a6b'; // tailplane + fin
  ctx.beginPath();
  ctx.moveTo(-8, 46);
  ctx.lineTo(-40, 66);
  ctx.lineTo(-38, 74);
  ctx.lineTo(-6, 60);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, 46);
  ctx.lineTo(40, 66);
  ctx.lineTo(38, 74);
  ctx.lineTo(6, 60);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 52);
  ctx.lineTo(-7, 78);
  ctx.lineTo(7, 78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7ec8e3'; // canopy
  ctx.beginPath();
  ctx.ellipse(0, -42, 7, 16, 0, 0, TAU);
  ctx.fill();
  // Nav lights: red port, green starboard, white tail blinking.
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.arc(-90, 41, 4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#34d17b';
  ctx.beginPath();
  ctx.arc(90, 41, 4, 0, TAU);
  ctx.fill();
  if (Math.floor(performance.now() / 500) % 2 === 0) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 76, 4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Draw the whole scene for one frame. `mode` is 'chase' or 'cockpit'. */
export function renderScene(ctx, w, h, state, mode, time) {
  ctx.clearRect(0, 0, w, h);
  const cam = cameraFor(state, mode);
  const project = makeProjector(cam, w, h);
  drawSky(ctx, w, h, cam, time);
  drawDistantSea(ctx, project, w, h, cam);
  drawTerrain(ctx, project, cam, time);
  drawRunway(ctx, project, state);
  drawVolcano(ctx, project, state, time);
  drawRings(ctx, project, state, time);
  if (mode === 'chase') drawPlane(ctx, w, h, state);
}
