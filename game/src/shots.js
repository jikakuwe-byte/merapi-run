// Merapi Run — screenshot scenes behind ?shot=chase|pilot|runway. Each one flies the
// real rules forward from a fresh world, steered by a simple autopilot that chases the
// next ring (or the runway), so the frame is what a real sortie looks like and the
// same seed always gives the same frame. No scene is staged by hand.
import { RINGS, RUNWAY, AUTOPILOT } from './config.js';
import { resetWorld, stepWorld, nextRing } from './world.js';

const STEP = 1 / 30;
const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Steer toward the next ring, or down the runway centreline once the course is done. */
export function autopilot(state) {
  const ring = nextRing(state);
  let wantHeading;
  let ty;
  let throttle;
  if (ring) {
    // Aim at the hoop itself, dead centre: leading past it bends the path and the
    // plane threads the air beside the ring instead of through it. The turn into
    // the next leg starts after the ring, where the legs leave room for it.
    wantHeading = Math.atan2(ring.x - state.x, ring.z - state.z);
    ty = ring.y;
    throttle = AUTOPILOT.cruiseThrottle;
  } else {
    // Final approach follows a LINE, not a point: aiming at the far threshold
    // makes the plane orbit it, so the heading is the runway's own, corrected
    // gently back to the centreline when the plane drifts off it.
    const south = (state.landingDir ?? (state.z > (RUNWAY.zStart + RUNWAY.zEnd) / 2 ? 'south' : 'north')) === 'south';
    const runwayHeading = south ? Math.PI : 0;
    const lateral = state.x - RUNWAY.x;
    const correction = clamp(lateral / 300, -0.5, 0.5) * (south ? 1 : -1);
    wantHeading = runwayHeading + correction;
    // Hold altitude until close and lined up, then descend to the numbers — a
    // straight dive at the runway would meet the island's hills on the way in,
    // and a banked turn at nine metres is a crash.
    const dist = south ? state.z - RUNWAY.zStart : RUNWAY.zEnd - state.z;
    let herr = runwayHeading - state.heading;
    while (herr > Math.PI) herr -= TAU;
    while (herr < -Math.PI) herr += TAU;
    const linedUp = Math.abs(herr) < 0.25 && Math.abs(lateral) < 100;
    // Aim BELOW the runway's surface: a target at the touchdown line makes the
    // descent asymptote above it, and the plane sails off the far end still
    // airborne while the ground falls away into the sea.
    ty = dist > AUTOPILOT.approachDistance || !linedUp ? AUTOPILOT.approachAltitude : RUNWAY.height - 2;
    throttle = AUTOPILOT.approachThrottle;
  }
  let err = wantHeading - state.heading;
  while (err > Math.PI) err -= TAU;
  while (err < -Math.PI) err += TAU;
  const bank = clamp(err * AUTOPILOT.bankGain, -1, 1);
  const wantPitch = clamp((ty - state.y) / AUTOPILOT.climbGain, -1, 1);
  return { pitch: wantPitch, bank, throttle };
}

function flyFor(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(state, autopilot(state), STEP);
    if (state.status !== 'flying') break;
  }
}

/** Put `world` in the named scene and say which camera and screen to draw over it. */
export function stageShot(name, world) {
  resetWorld(world);
  if (name === 'takeoff') {
    // Rotation speed on the numbers: full throttle, nose up, island ahead.
    world.x = RUNWAY.x;
    world.y = 7.2;
    world.z = 140;
    world.heading = 0;
    world.speed = 46;
    world.throttle = 1;
    world.onGround = true;
    world.airborne = false;
    flyFor(world, 3.2);
    return { screen: 'play', camera: 'chase', best: 0 };
  }
  if (name === 'runway') {
    // Final approach after a completed course: southbound from the north, runway
    // lights ahead, low over the island's green shoulder. (The runway works in
    // both directions, so the approach comes in heading south, straight at it.)
    world.ringsPassed = RINGS.length;
    world.x = RUNWAY.x;
    world.y = 75;
    world.z = 950;
    world.heading = Math.PI;
    world.speed = 55;
    world.throttle = 0.5;
    world.onGround = false;
    world.airborne = true;
    world.fuel = 42;
    world.landingDir = 'south';
    flyFor(world, 11);
    return { screen: 'play', camera: 'chase', best: 0 };
  }
  if (name === 'pilot') {
    // Mid-course from the cockpit: instruments lit, a ring dead ahead.
    world.x = -260;
    world.y = 80;
    world.z = 200;
    world.heading = 0;
    world.speed = 70;
    world.throttle = 0.78;
    world.onGround = false;
    world.airborne = true;
    flyFor(world, 10);
    return { screen: 'play', camera: 'cockpit', best: 0 };
  }
  // 'chase' (and anything else): twenty seconds up the course — the plane
  // threading the gold ring over the crater, volcano slope below, sea beyond.
  world.x = -260;
  world.y = 80;
  world.z = 200;
  world.heading = 0;
  world.speed = 70;
  world.throttle = 0.78;
  world.onGround = false;
  world.airborne = true;
  flyFor(world, 20);
  return { screen: 'play', camera: 'chase', best: 0 };
}
