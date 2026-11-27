// Merapi Run — the wiring: screens, the frame loop, and the glue between input,
// world, render, HUD and sound. The game plays offline from these static files.
import { createWorld, resetWorld, stepWorld } from './world.js';
import { renderScene } from './render.js';
import { drawHud, drawTitle, drawEnd } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const world = createWorld();
const audio = createAudio();
const BEST_KEY = 'merapi-run-best';
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY) ?? 0) || 0;
} catch {
  best = 0;
}

let screen = 'title'; // title | play | paused | over
let camera = 'chase';
let muted = false;
let last = performance.now();
let titleBackdrop = null;
let warnedGround = false;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function saveBest() {
  if (world.score > best) {
    best = world.score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      /* private mode: the score just lives for this visit */
    }
  }
}

function startGame() {
  audio.ensure();
  if (screen === 'title' || screen === 'over') {
    resetWorld(world);
    screen = 'play';
    statusLine.textContent = 'Flying. Fly the rings, then land at Kuntul Field.';
  }
}

function togglePause() {
  if (screen === 'play') screen = 'paused';
  else if (screen === 'paused') screen = 'play';
}

const input = createInput(canvas, (action) => {
  if (action === 'start') startGame();
  if (action === 'restart') {
    resetWorld(world);
    screen = 'play';
  }
  if (action === 'camera') camera = camera === 'chase' ? 'cockpit' : 'chase';
  if (action === 'pause') togglePause();
  if (action === 'mute') {
    muted = !muted;
    audio.setMuted(muted);
  }
});

function drainEvents() {
  for (const e of world.events) {
    if (e === 'ring') audio.ring();
    if (e === 'takeoff') audio.takeoff();
    if (e === 'land' || e === 'refuel') audio.land();
    if (e === 'win') audio.win();
    if (e === 'crash') audio.crash();
    if (e === 'fuel-low' || e === 'fuel-empty') audio.warn();
  }
  world.events.length = 0;
}

function draw(now) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const t = now / 1000;
  if (screen === 'title') {
    if (!titleBackdrop) {
      titleBackdrop = createWorld();
      stageShot('chase', titleBackdrop);
    }
    renderScene(ctx, w, h, titleBackdrop, 'chase', t);
    drawTitle(ctx, w, h, best);
    return;
  }
  renderScene(ctx, w, h, world, camera, t);
  drawHud(ctx, w, h, world, camera);
  if (screen === 'paused') {
    ctx.fillStyle = 'rgba(8,14,20,0.6)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart', w / 2, h / 2 + 34);
  }
  if (screen === 'over') drawEnd(ctx, w, h, world, best);
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (screen === 'play') {
    const ctl = input.poll(dt);
    stepWorld(world, ctl, dt);
    drainEvents();
    audio.setFlight(world.throttle, world.speed, world.groundWarning);
    // Announce the ground warning once when it first appears, for screen readers.
    if (world.groundWarning && !warnedGround) {
      warnedGround = true;
      statusLine.textContent = 'Warning: terrain close below. Pull up.';
    } else if (!world.groundWarning) {
      warnedGround = false;
    }
    if (world.status === 'won' || world.status === 'crashed') {
      saveBest();
      screen = 'over';
      statusLine.textContent =
        world.status === 'won'
          ? `Mail delivered. Score ${world.score}.`
          : `Wrecked. ${world.crashReason} Score ${world.score}.`;
    }
  }
  draw(now);
  requestAnimationFrame(frame);
}

// A ?shot= URL stages one real scene and draws a single frame: the screenshots.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const staged = stageShot(shot, world);
  resize();
  renderScene(ctx, window.innerWidth, window.innerHeight, world, staged.camera, 20);
  drawHud(ctx, window.innerWidth, window.innerHeight, world, staged.camera);
} else {
  requestAnimationFrame(frame);
}
