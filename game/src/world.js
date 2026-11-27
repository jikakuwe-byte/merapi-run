// Merapi Run — the island and the flight model: terrain height, the courier course,
// take-off, turning, stalling, rings, fuel, landings and crashes. No drawing here.
import { WORLD, RUNWAY, RINGS, PLANE, SCORING } from './config.js';

const TAU = Math.PI * 2;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function dist2(ax, az, bx, bz) {
  const dx = ax - bx;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dz * dz);
}

/** Height of the island at (x, z) in metres; below 0 is sea. Pure sines, fully deterministic. */
export function heightAt(x, z) {
  const rolling =
    14 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.008 - 0.5) +
    9 * Math.sin(x * 0.027) * Math.sin(z * 0.019 + 2.1) +
    6 * Math.sin((x + z) * 0.005 + 0.7);
  const dv = dist2(x, z, WORLD.volcano.x, WORLD.volcano.z);
  let volcano = WORLD.volcano.height * Math.pow(Math.max(0, 1 - dv / WORLD.volcano.radius), 1.6);
  if (dv < 75) volcano -= 55 * (1 - dv / 75); // the crater bowl
  const ridge = 42 * Math.exp(-Math.pow((x + 650) / 170, 2)) * (0.6 + 0.4 * Math.sin(z * 0.01));
  const dc = dist2(x, z, WORLD.islandCentre.x, WORLD.islandCentre.z);
  const mask = smoothstep(WORLD.islandRadius, WORLD.islandEdge, dc);
  let h = (rolling + volcano + ridge) * mask + WORLD.seaFloor * (1 - mask);
  // Lift dry land clear of the sea: without it the rolling hills hover around
  // sea level near the shore and the island dissolves into a patchwork of pools.
  if (h > 0) h += 4;
  // Flatten the airstrip so the runway sits on level ground.
  const ex = (x - RUNWAY.x) / 150;
  const ez = (z - (RUNWAY.zStart + RUNWAY.zEnd) / 2) / 320;
  const e = ex * ex + ez * ez;
  if (e < 1) {
    const w = smoothstep(1, 0.2, e);
    h = h * (1 - w) + RUNWAY.height * w;
  }
  return h;
}

/** True while (x, z) is over the runway strip. */
export function overRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 4 && z >= RUNWAY.zStart - 10 && z <= RUNWAY.zEnd + 10;
}

export function createWorld() {
  return {
    x: PLANE.startX,
    y: PLANE.startY,
    z: PLANE.startZ,
    heading: PLANE.startHeading,
    pitch: 0,
    bank: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    hull: PLANE.hull,
    score: 0,
    ringsPassed: 0,
    time: 0,
    vs: 0,
    onGround: true,
    airborne: false,
    timeSinceTakeoff: 99, // seconds airborne; the runway cannot catch a fresh take-off
    status: 'flying',
    crashReason: '',
    landingDir: null, // 'south' or 'north': chosen once the course is done, never flipped
    message: '',
    messageTime: 0,
    groundWarning: false,
    events: [],
  };
}

export function resetWorld(state) {
  const fresh = createWorld();
  Object.assign(state, fresh);
}

export function nextRing(state) {
  return state.ringsPassed < RINGS.length ? RINGS[state.ringsPassed] : null;
}

/** How a winning score is built: rings, landing, time under par, fuel left. */
export function scoreBreakdown(state) {
  const rings = state.ringsPassed * SCORING.ring;
  const landing = state.status === 'won' ? SCORING.landing : 0;
  const time = state.status === 'won' ? Math.round(Math.max(0, SCORING.parTimeSeconds - state.time) * SCORING.timeBonusPerSecond) : 0;
  const fuel = state.status === 'won' ? Math.round(state.fuel) * SCORING.fuelBonusPerUnit : 0;
  return { rings, landing, time, fuel, total: rings + landing + time + fuel };
}

function say(state, text) {
  state.message = text;
  state.messageTime = 2.6;
}

/**
 * Advance the flight model by dt seconds. `ctl` carries pitch (-1..1, up positive),
 * bank (-1..1, right positive) and throttle (0..1). Events are pushed to state.events
 * for the sound layer: 'ring', 'land', 'refuel', 'win', 'crash', 'stall', 'fuel-low'.
 */
export function stepWorld(state, ctl, dt) {
  if (state.status !== 'flying') return;
  state.events.length = 0;
  state.time += dt;
  if (state.messageTime > 0) state.messageTime -= dt;

  // Throttle: the engine answers at once; the airframe takes its time.
  if (state.fuel <= 0) {
    state.throttle = 0;
  } else {
    state.throttle = clamp(ctl.throttle, 0, 1);
  }
  const targetSpeed = 25 + 80 * state.throttle;
  const accel = PLANE.throttleAccel * dt;
  state.speed += clamp(targetSpeed - state.speed, -accel, accel);

  // Bank and pitch ease toward the stick, never snap.
  const bankTarget = ctl.bank * (PLANE.maxBankDeg * Math.PI / 180);
  const bankRate = 1.7 * dt;
  state.bank += clamp(bankTarget - state.bank, -bankRate, bankRate);
  let pitchTarget = ctl.pitch * (PLANE.maxPitchDeg * Math.PI / 180);
  const stalled = state.speed < PLANE.stallSpeed && !state.onGround;
  if (stalled) pitchTarget = Math.min(pitchTarget, 0);
  const pitchRate = 1.1 * dt;
  state.pitch += clamp(pitchTarget - state.pitch, -pitchRate, pitchRate);

  // Arcade turn: the bank turns the nose, tighter than a real jet so the ring
  // course (rings a few hundred metres apart) stays flyable at cruise speed.
  const authority = clamp(state.speed / 50, 0.4, 1);
  const turnRate = state.bank * 0.8 * authority;
  state.heading += turnRate * dt * (state.onGround ? 0.35 : 1);
  state.heading = (state.heading + TAU) % TAU;
  if (!state.onGround) state.timeSinceTakeoff += dt;

  // Climb from pitch; a stalled wing sinks instead.
  let vs = state.speed * Math.sin(state.pitch);
  if (stalled) vs -= (PLANE.stallSpeed - state.speed) * 0.9;
  if (state.fuel <= 0 && !state.onGround) vs -= 3.5; // dead-stick glide
  state.vs = vs;

  const forwardX = Math.sin(state.heading);
  const forwardZ = Math.cos(state.heading);
  const levelSpeed = state.speed * Math.cos(state.pitch);
  state.x += forwardX * levelSpeed * dt;
  state.z += forwardZ * levelSpeed * dt;
  if (state.onGround) {
    state.y = heightAt(state.x, state.z) + 1.2;
    if (state.speed >= PLANE.takeOffSpeed && state.pitch > 0.08) {
      state.onGround = false;
      state.airborne = true;
      state.timeSinceTakeoff = 0;
      say(state, 'AIRBORNE — GEAR UP, FLY THE RINGS');
      state.events.push('takeoff');
    }
  } else {
    state.y += vs * dt;
  }

  // Fuel: throttle is thirsty, and an empty tank is a glider.
  const before = state.fuel;
  state.fuel = Math.max(0, state.fuel - (PLANE.fuelBurnBase + PLANE.fuelBurnThrottle * state.throttle) * dt);
  if (before > 20 && state.fuel <= 20) {
    say(state, 'FUEL LOW — LAND AND REFUEL');
    state.events.push('fuel-low');
  }
  if (before > 0 && state.fuel <= 0) {
    say(state, 'FUEL EMPTY — DEAD-STICK GLIDE, FIND THE RUNWAY');
    state.events.push('fuel-empty');
  }

  const ground = heightAt(state.x, state.z);
  // No pull-up call over the runway: a landing approach is low on purpose.
  state.groundWarning = !state.onGround && state.y - ground < 30 && !overRunway(state.x, state.z);

  // Rings: fly through the glowing hoop, in order.
  const ring = nextRing(state);
  if (ring && !state.onGround) {
    const dx = state.x - ring.x;
    const dy = state.y - ring.y;
    const dz = state.z - ring.z;
    if (dx * dx + dy * dy + dz * dz < (ring.r + 4) * (ring.r + 4)) {
      state.ringsPassed += 1;
      state.score += SCORING.ring;
      state.events.push('ring');
      // The landing direction is chosen once, from where the course ends: flipping
      // it mid-final would turn the plane around over the runway.
      if (state.ringsPassed >= RINGS.length && !state.landingDir) {
        state.landingDir = state.z > (RUNWAY.zStart + RUNWAY.zEnd) / 2 ? 'south' : 'north';
      }
      say(
        state,
        state.ringsPassed >= RINGS.length
          ? 'COURSE COMPLETE — LAND AT KUNTUL FIELD'
          : `RING ${state.ringsPassed}/${RINGS.length} — ${SCORING.ring} PTS`,
      );
    }
  }

  // World edge: the sea goes on, but the mail does not.
  if (state.x < WORLD.minX || state.x > WORLD.maxX || state.z < WORLD.minZ || state.z > WORLD.maxZ) {
    state.status = 'crashed';
    state.crashReason = 'You flew off the chart — the island is behind you.';
    state.events.push('crash');
    return;
  }

  // Touchdown or impact. A fresh take-off cannot touch down again: the wheels
  // need a second of air first, and only a descending plane can land at all.
  if (!state.onGround && state.y <= ground + 1.2 && state.timeSinceTakeoff > 1 && state.vs < 0) {
    const north = Math.min(state.heading, TAU - state.heading) < 0.22;
    const south = Math.abs(state.heading - Math.PI) < 0.22;
    const aligned = north || south; // the runway works in both directions
    const gentle = state.vs > -7 && Math.abs(state.bank) < 0.21;
    const speedOk = state.speed >= 26 && state.speed <= 64;
    if (overRunway(state.x, state.z) && aligned && gentle && speedOk) {
      state.onGround = true;
      state.y = ground + 1.2;
      state.pitch = 0;
      state.bank = 0;
      if (state.ringsPassed >= RINGS.length) {
        state.status = 'won';
        state.timeSinceTakeoff = 99;
        const timeBonus = Math.max(0, SCORING.parTimeSeconds - state.time) * SCORING.timeBonusPerSecond;
        const fuelBonus = Math.round(state.fuel) * SCORING.fuelBonusPerUnit;
        state.score += SCORING.landing + Math.round(timeBonus) + fuelBonus;
        state.events.push('win');
        say(state, 'MAIL DELIVERED — WELCOME HOME, COURIER');
      } else {
        state.fuel = PLANE.fuelCapacity;
        state.timeSinceTakeoff = 99;
        state.events.push('refuel');
        say(state, `REFUELLED — ${RINGS.length - state.ringsPassed} RINGS TO GO`);
      }
    } else {
      state.status = 'crashed';
      state.crashReason =
        ground < 0
          ? 'Ditched in the sea — the mail got wet.'
          : state.vs < -12
            ? 'You came down far too hard on the island.'
            : 'Terrain. The island always wins that argument.';
      state.events.push('crash');
    }
  }
}
