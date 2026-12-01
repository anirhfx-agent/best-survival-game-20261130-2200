// Emberfall Isle — main.js
// The game loop and state machine (title → playing ⇄ paused → won/lost),
// plus deterministic screenshot presets (?shot=start|gather|fire|night|hud)
// that stage a real game state so the maker's screenshots are true renders
// of this code. Everything else is driven by the world simulation.

import { CONFIG } from './config.js';
import { createWorld, updateWorld, isNight } from './world.js';
import { createInput } from './input.js';
import { render, hudButtons } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.viewWidth;
canvas.height = CONFIG.viewHeight;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const input = createInput(canvas);

let world = createWorld(seed);
let mode = shot ? 'playing' : 'title';
let zoom = 1;
let lastT = performance.now();

// --- Screenshot presets: stage a genuine game state, then let it render. ---
function nearestOf(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const r of list) {
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

function applyShot(name) {
  const p = world.player;
  if (name === 'start') {
    // Mid-morning, day 1: the castaway chops the nearest palm.
    world.cycleT = 20;
    const palm = nearestOf(world.palms, p.x, p.y);
    p.x = palm.x - 40;
    p.y = palm.y + 34;
    world.gather = { target: palm, progress: 0.55 };
    p.wood = 2;
  } else if (name === 'gather') {
    // Pockets full, standing at the campfire spot, ready to build.
    world.cycleT = 45;
    p.wood = 9;
    p.stone = 6;
    p.berries = 4;
    p.hunger = 82;
    const tree = nearestOf(world.trees, p.x + 120, p.y);
    p.x = tree.x - 50;
    p.y = tree.y + 34;
    world.message = 'Gathered enough — press B to build a campfire!';
    world.messageT = 99;
  } else if (name === 'fire') {
    // Night 2: the bonfire burns, embers rising, a wolf circles its light.
    world.day = 2;
    world.cycleT = CONFIG.dayLength + 12;
    world.nightSpawned = true;
    p.wood = 4;
    p.stone = 2;
    p.berries = 5;
    p.torch = true;
    p.health = 86;
    p.hunger = 64;
    world.fires.push({ x: p.x + 60, y: p.y + 40, lit: true, fuel: CONFIG.bonfireMaxFuel, big: true });
    p.x += 10;
    p.y += 30;
    world.wolves.push({ x: p.x + 250, y: p.y - 60, health: 2, attackT: 0, fleeT: 0, phase: 1.2, alpha: false });
    world.message = 'Night 2 — the bonfire keeps the wolves at bay.';
    world.messageT = 99;
  } else if (name === 'night') {
    // Deep night, day 3: bonfire lit, the ALPHA closes in with the pack.
    world.day = 3;
    world.cycleT = CONFIG.dayLength + 26;
    world.nightSpawned = true;
    p.wood = 3;
    p.stone = 1;
    p.berries = 2;
    p.torch = true;
    p.health = 62;
    p.hunger = 38;
    world.fires.push({ x: p.x + 56, y: p.y + 36, lit: true, fuel: 90, big: true });
    world.shelters.push({ x: p.x - 150, y: p.y + 70 });
    world.wolves.push({ x: p.x + 210, y: p.y - 90, health: 3, attackT: 0, fleeT: 0, phase: 0.4, alpha: true });
    world.wolves.push({ x: p.x - 190, y: p.y - 130, health: 1, attackT: 0, fleeT: 0, phase: 2.1, alpha: false });
    world.message = 'Night 3 — the ALPHA leads the pack. Hold the line until dawn.';
    world.messageT = 99;
    zoom = 1.45;
  }
  // The preset is a staged state, not a scripted scene: from here the
  // simulation runs live (wolves move, the fire flickers, hunger drains).
}

if (shot) applyShot(shot);

// HUD button clicks (Eat / Fire) — checked in screen coordinates.
function handleHudClick(x, y) {
  for (const b of hudButtons()) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      if (b.id === 'eat') updateWorld(world, 0, { mx: 0, my: 0, interact: false, attack: false, eat: true, buildFire: false, buildShelter: false });
      if (b.id === 'fire') updateWorld(world, 0, { mx: 0, my: 0, interact: false, attack: false, eat: false, buildFire: true, buildShelter: false });
      return true;
    }
  }
  return false;
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const pressed = input.poll();

  if (mode === 'title') {
    if (pressed.start) mode = 'playing';
  } else if (mode === 'playing') {
    if (pressed.pause) {
      mode = 'paused';
    } else {
      if (pressed.clicked || pressed.attack) {
        // A click on a HUD button acts; anywhere else it is an attack/gather click.
        if (!handleHudClick(input.mouseX, input.mouseY)) {
          // Clicking near a resource walks the gather action through `interact`.
        }
      }
      updateWorld(world, dt, {
        mx: pressed.mx,
        my: pressed.my,
        interact: pressed.interact,
        attack: pressed.attack,
        eat: pressed.eat,
        buildFire: pressed.buildFire,
        buildShelter: pressed.buildShelter,
        feedFire: pressed.feedFire,
        craftTorch: pressed.craftTorch,
        upgradeFire: pressed.upgradeFire,
      });
      if (pressed.restart) {
        world = createWorld(seed);
        if (shot) applyShot(shot);
      }
      if (world.result) mode = 'over';
    }
  } else if (mode === 'paused') {
    if (pressed.pause) mode = 'playing';
    if (pressed.restart) {
      world = createWorld(seed);
      if (shot) applyShot(shot);
      mode = 'playing';
    }
  } else if (mode === 'over') {
    if (pressed.restart || pressed.start) {
      world = createWorld(seed);
      if (shot) applyShot(shot);
      mode = 'playing';
    }
  }

  render(ctx, world, mode, world.time, zoom);
  requestAnimationFrame(frame);
}

// Exposed for debugging and for the maker's play-tests, not used by the game.
window.__emberfall = {
  world: () => world,
  mode: () => mode,
  isNight: () => isNight(world),
};

requestAnimationFrame(frame);
