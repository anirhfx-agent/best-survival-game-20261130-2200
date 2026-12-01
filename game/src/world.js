// Emberfall Isle — world.js
// The island, its resources, the wolves, and every rule of survival:
// gather, eat, build, day/night, hunger, health, win and lose.

import { CONFIG, wolvesForNight } from './config.js';
import { mulberry32, range } from './random.js';

export const CYCLE_LEN = CONFIG.dayLength + CONFIG.nightLength;

// A point inside the island ellipse (with a margin so nothing spawns on the beach).
function islandPoint(rng, margin = 60) {
  for (let tries = 0; tries < 200; tries++) {
    const angle = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    const x = CONFIG.islandCX + Math.cos(angle) * (CONFIG.islandRX - margin) * r;
    const y = CONFIG.islandCY + Math.sin(angle) * (CONFIG.islandRY - margin) * r;
    if (Math.hypot(x - CONFIG.islandCX, y - CONFIG.islandCY) < 90) continue; // keep the landing clear
    return { x, y };
  }
  return { x: CONFIG.islandCX + 140, y: CONFIG.islandCY };
}

function farEnough(p, others, minDist) {
  return others.every((o) => Math.hypot(p.x - o.x, p.y - o.y) >= minDist);
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const trees = [];
  const palms = [];
  const rocks = [];
  const bushes = [];
  for (let i = 0; i < CONFIG.treeCount; i++) {
    const p = islandPoint(rng);
    if (!farEnough(p, trees, 70)) continue;
    trees.push({ x: p.x, y: p.y, hits: CONFIG.treeHits, maxHits: CONFIG.treeHits, kind: 'tree', size: range(rng, 26, 38) });
  }
  // Coconut palms grow near the beach: chop one for wood and a coconut to eat.
  for (let i = 0; i < CONFIG.palmCount; i++) {
    const p = islandPoint(rng);
    if (!farEnough(p, palms, 90) || !farEnough(p, trees, 60)) continue;
    palms.push({ x: p.x, y: p.y, hits: CONFIG.treeHits, maxHits: CONFIG.treeHits, kind: 'palm', size: range(rng, 24, 30), lean: range(rng, -0.3, 0.3) });
  }
  for (let i = 0; i < CONFIG.rockCount; i++) {
    const p = islandPoint(rng);
    if (!farEnough(p, rocks, 80) || !farEnough(p, trees, 60)) continue;
    rocks.push({ x: p.x, y: p.y, hits: CONFIG.rockHits, maxHits: CONFIG.rockHits, kind: 'rock', size: range(rng, 20, 30) });
  }
  for (let i = 0; i < CONFIG.bushCount; i++) {
    const p = islandPoint(rng);
    if (!farEnough(p, bushes, 70) || !farEnough(p, trees, 50)) continue;
    bushes.push({ x: p.x, y: p.y, hits: 1, maxHits: 1, kind: 'bush', size: range(rng, 18, 24), regrowT: 0, ready: true });
  }
  return {
    seed,
    day: 1,
    cycleT: 0, // seconds into the current day (0..CYCLE_LEN)
    nightSpawned: false,
    player: {
      x: CONFIG.islandCX,
      y: CONFIG.islandCY,
      health: CONFIG.maxHealth,
      hunger: CONFIG.maxHunger,
      wood: 0,
      stone: 0,
      berries: 0,
      torch: false,
      facing: 1,
      moving: false,
      attackCooldown: 0,
      swingT: 0, // axe-swing animation timer while gathering
    },
    trees,
    palms,
    rocks,
    bushes,
    wolves: [],
    fires: [],
    shelters: [],
    particles: [], // visual only: {x,y,vx,vy,life,maxLife,kind,size}
    gather: null, // { target, progress } while the player works a resource
    result: null, // 'won' | 'lost' | null
    resultReason: '',
    message: '',
    messageT: 0,
    stats: { gathered: 0, built: 0, wolvesDrivenOff: 0, nightsSurvived: 0 },
    time: 0,
  };
}

export function isNight(world) {
  return world.cycleT >= CONFIG.dayLength;
}

// 0 at dawn, 1 at dusk, then back through the night (used for the sky tint).
export function daylight(world) {
  if (!isNight(world)) return world.cycleT / CONFIG.dayLength;
  return 1 - (world.cycleT - CONFIG.dayLength) / CONFIG.nightLength;
}

export function nightFactor(world) {
  // 0 in full daylight, 1 in deep night, eased at the edges.
  if (!isNight(world)) {
    const d = daylight(world);
    return d > 0.92 ? (d - 0.92) / 0.08 : 0;
  }
  const n = (world.cycleT - CONFIG.dayLength) / CONFIG.nightLength;
  if (n < 0.08) return n / 0.08;
  if (n > 0.9) return 1 - (n - 0.9) / 0.1;
  return 1;
}

function say(world, text) {
  world.message = text;
  world.messageT = 3;
}

function nearestResource(world) {
  const p = world.player;
  let best = null;
  let bestD = CONFIG.gatherRange;
  const consider = (list) => {
    for (const r of list) {
      if (r.kind === 'bush' && !r.ready) continue;
      if (r.hits <= 0) continue;
      const d = Math.hypot(r.x - p.x, r.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
  };
  consider(world.trees);
  consider(world.palms);
  consider(world.rocks);
  consider(world.bushes);
  return best;
}

function nearestWolf(world, maxDist) {
  const p = world.player;
  let best = null;
  let bestD = maxDist;
  for (const w of world.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = w;
    }
  }
  return best;
}

function nearShelter(world) {
  const p = world.player;
  return world.shelters.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < CONFIG.shelterRadius);
}

function fireRadius(f) {
  return f.big ? CONFIG.bonfireLightRadius : CONFIG.campfireLightRadius;
}

function fireNear(world, x, y) {
  return world.fires.some((f) => f.lit && Math.hypot(f.x - x, f.y - y) < fireRadius(f));
}

function nearestFire(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const f of world.fires) {
    if (!f.lit) continue;
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

// Visual-only burst: leaves, stone chips, berry sparkles, embers.
export function burst(world, x, y, kind, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 20 + Math.random() * 55;
    world.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (kind === 'ember' ? 40 : 10),
      life: 0,
      maxLife: 0.5 + Math.random() * 0.6,
      kind,
      size: 2 + Math.random() * 3,
    });
  }
  if (world.particles.length > 220) world.particles.splice(0, world.particles.length - 220);
}

function spawnWolves(world) {
  const count = wolvesForNight(world.day);
  const rng = mulberry32(world.seed * 1000 + world.day * 77 + 13);
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const x = CONFIG.islandCX + Math.cos(angle) * (CONFIG.islandRX - 40);
    const y = CONFIG.islandCY + Math.sin(angle) * (CONFIG.islandRY - 40);
    world.wolves.push({
      x, y,
      health: CONFIG.wolfHealth,
      attackT: 0,
      fleeT: 0,
      phase: rng() * Math.PI * 2,
      alpha: false,
    });
  }
  // On the last night the pack brings its alpha: bigger, faster, tougher.
  if (world.day >= CONFIG.winNights) {
    const angle = rng() * Math.PI * 2;
    world.wolves.push({
      x: CONFIG.islandCX + Math.cos(angle) * (CONFIG.islandRX - 60),
      y: CONFIG.islandCY + Math.sin(angle) * (CONFIG.islandRY - 60),
      health: CONFIG.alphaHealth,
      attackT: 0,
      fleeT: 0,
      phase: rng() * Math.PI * 2,
      alpha: true,
    });
    say(world, `Night ${world.day} — the ALPHA leads the pack. Keep the fire fed!`);
  } else {
    say(world, `Night ${world.day} — wolves prowl the dark. Stay near the fire!`);
  }
}

function finishGather(world, target) {
  const p = world.player;
  if (target.kind === 'tree') {
    p.wood += CONFIG.treeWood;
    target.hits -= 1;
    world.stats.gathered += CONFIG.treeWood;
    burst(world, target.x, target.y - 10, 'leaf', 10);
    say(world, `Chopped wood +${CONFIG.treeWood}`);
    if (target.hits <= 0) say(world, 'The tree is down. It will regrow by dawn.');
  } else if (target.kind === 'palm') {
    p.wood += CONFIG.treeWood;
    p.berries += 1; // a coconut drops with the fronds — food from the same chop
    target.hits -= 1;
    world.stats.gathered += CONFIG.treeWood;
    burst(world, target.x, target.y - 20, 'leaf', 10);
    burst(world, target.x, target.y, 'spark', 5);
    say(world, `Chopped wood +${CONFIG.treeWood} and a coconut! (+1 food)`);
    if (target.hits <= 0) say(world, 'The palm is down. It will regrow by dawn.');
  } else if (target.kind === 'rock') {
    p.stone += CONFIG.rockStone;
    target.hits -= 1;
    world.stats.gathered += CONFIG.rockStone;
    burst(world, target.x, target.y - 6, 'chip', 10);
    say(world, `Mined stone +${CONFIG.rockStone}`);
  } else if (target.kind === 'bush') {
    p.berries += CONFIG.bushBerries;
    target.ready = false;
    target.regrowT = CONFIG.bushRegrowSec;
    world.stats.gathered += CONFIG.bushBerries;
    burst(world, target.x, target.y, 'spark', 8);
    say(world, `Picked berries +${CONFIG.bushBerries} — press F to eat`);
  }
}

export function tryEat(world) {
  const p = world.player;
  if (p.berries <= 0) {
    say(world, 'No berries — pick a berry bush first.');
    return false;
  }
  if (p.hunger >= CONFIG.maxHunger) {
    say(world, 'Already full.');
    return false;
  }
  p.berries -= 1;
  p.hunger = Math.min(CONFIG.maxHunger, p.hunger + CONFIG.eatRestore);
  say(world, `Ate a berry (+${CONFIG.eatRestore} hunger)`);
  return true;
}

export function tryBuildCampfire(world) {
  const p = world.player;
  const c = CONFIG.campfireCost;
  if (p.wood < c.wood || p.stone < c.stone) {
    say(world, `Campfire needs ${c.wood} wood + ${c.stone} stone (you have ${p.wood} / ${p.stone}).`);
    return false;
  }
  if (world.fires.some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 110)) {
    say(world, 'Too close to another campfire.');
    return false;
  }
  p.wood -= c.wood;
  p.stone -= c.stone;
  world.fires.push({ x: p.x + 44 * p.facing, y: p.y + 26, lit: true, fuel: CONFIG.campfireMaxFuel, big: false });
  world.stats.built += 1;
  say(world, 'Campfire built! Its light keeps wolves away. Feed it with wood (G).');
  return true;
}

export function tryFeedFire(world) {
  const p = world.player;
  const f = nearestFire(world, p.x, p.y) || world.fires.find((ff) => Math.hypot(ff.x - p.x, ff.y - p.y) < 120);
  if (!f) {
    say(world, 'No campfire nearby — build one first (B).');
    return false;
  }
  if (p.wood <= 0) {
    say(world, 'No wood to feed the fire — chop a tree first.');
    return false;
  }
  const maxFuel = f.big ? CONFIG.bonfireMaxFuel : CONFIG.campfireMaxFuel;
  if (f.fuel >= maxFuel) {
    say(world, 'The fire is already burning bright.');
    return false;
  }
  p.wood -= 1;
  f.fuel = Math.min(maxFuel, f.fuel + CONFIG.feedFuelPerWood);
  if (!f.lit) {
    f.lit = true;
    say(world, 'You rekindle the campfire — the light pushes the dark back!');
  } else {
    say(world, `Fed the fire (+${CONFIG.feedFuelPerWood} fuel)`);
  }
  burst(world, f.x, f.y - 10, 'ember', 6);
  return true;
}

export function tryUpgradeFire(world) {
  const p = world.player;
  const c = CONFIG.bonfireCost;
  const f = world.fires.find((ff) => Math.hypot(ff.x - p.x, ff.y - p.y) < 120);
  if (!f) {
    say(world, 'Stand near a campfire to upgrade it (U).');
    return false;
  }
  if (f.big) {
    say(world, 'This is already a bonfire.');
    return false;
  }
  if (p.wood < c.wood || p.stone < c.stone) {
    say(world, `Bonfire needs ${c.wood} wood + ${c.stone} stone (you have ${p.wood} / ${p.stone}).`);
    return false;
  }
  p.wood -= c.wood;
  p.stone -= c.stone;
  f.big = true;
  f.fuel = CONFIG.bonfireMaxFuel;
  f.lit = true;
  world.stats.built += 1;
  burst(world, f.x, f.y - 10, 'ember', 14);
  say(world, 'Bonfire! A bigger blaze, a wider ring of light.');
  return true;
}

export function tryCraftTorch(world) {
  const p = world.player;
  if (p.torch) {
    say(world, 'You already carry a torch.');
    return false;
  }
  if (p.wood < CONFIG.torchCost.wood) {
    say(world, `A torch needs ${CONFIG.torchCost.wood} wood (you have ${p.wood}).`);
    return false;
  }
  p.wood -= CONFIG.torchCost.wood;
  p.torch = true;
  say(world, 'Torch lit! It lights your steps at night.');
  return true;
}

export function tryBuildShelter(world) {
  const p = world.player;
  const c = CONFIG.shelterCost;
  if (p.wood < c.wood || p.stone < c.stone) {
    say(world, `Shelter needs ${c.wood} wood + ${c.stone} stone (you have ${p.wood} / ${p.stone}).`);
    return false;
  }
  if (world.shelters.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 130)) {
    say(world, 'Too close to another shelter.');
    return false;
  }
  p.wood -= c.wood;
  p.stone -= c.stone;
  world.shelters.push({ x: p.x - 52 * p.facing, y: p.y + 30 });
  world.stats.built += 1;
  say(world, 'Shelter built! Rest near it to recover health.');
  return true;
}

export function playerAttack(world) {
  const p = world.player;
  if (p.attackCooldown > 0) return;
  const wolf = nearestWolf(world, CONFIG.playerAttackRange);
  if (!wolf) return;
  p.attackCooldown = 0.45;
  wolf.health -= 1;
  wolf.fleeT = CONFIG.wolfFleeSec;
  if (wolf.health <= 0) {
    world.wolves = world.wolves.filter((w) => w !== wolf);
    world.stats.wolvesDrivenOff += 1;
    say(world, 'The wolf yelps and flees into the dark!');
  } else {
    say(world, 'You drive the wolf back!');
  }
}

// One fixed step of the simulation. `input` is {mx, my, interact, attack, eat, buildFire, buildShelter}.
export function updateWorld(world, dt, input) {
  if (world.result) return;
  world.time += dt;
  const p = world.player;
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (world.messageT > 0) world.messageT -= dt;

  // --- clock: day rolls into night, night rolls into a new dawn ---
  const wasNight = isNight(world);
  world.cycleT += dt;
  if (world.cycleT >= CYCLE_LEN) {
    world.cycleT -= CYCLE_LEN;
    world.day += 1;
    world.nightSpawned = false;
    world.stats.nightsSurvived = world.day - 1;
    for (const t of world.trees) t.hits = t.maxHits; // the island regrows at dawn
    for (const t of world.palms) t.hits = t.maxHits;
    world.wolves = []; // dawn breaks — the pack melts back into the forest
    if (world.day > CONFIG.winNights) {
      world.result = 'won';
      world.resultReason = `You survived ${CONFIG.winNights} nights on Emberfall Isle. A rescue sail appears on the horizon!`;
      return;
    }
    say(world, `Day ${world.day} — gather wood and stone before dark.`);
  }
  if (isNight(world) && !wasNight && !world.nightSpawned) {
    world.nightSpawned = true;
    spawnWolves(world);
  }

  // --- campfire fuel: a fire burns down through the night ---
  for (const f of world.fires) {
    if (f.lit && isNight(world)) {
      f.fuel -= CONFIG.campfireFuelDrainPerSec * dt;
      if (f.fuel <= 0) {
        f.fuel = 0;
        f.lit = false;
        say(world, 'The campfire has gone out! Feed it wood (G) to relight it.');
      }
    }
    // Embers drift up from every lit fire.
    if (f.lit && Math.random() < dt * 14) {
      world.particles.push({
        x: f.x + (Math.random() - 0.5) * 14,
        y: f.y - 8,
        vx: (Math.random() - 0.5) * 12,
        vy: -30 - Math.random() * 30,
        life: 0,
        maxLife: 0.8 + Math.random() * 0.7,
        kind: 'ember',
        size: 2 + Math.random() * 2.5,
      });
    }
  }

  // --- particles drift and fade (visual only) ---
  for (const pt of world.particles) {
    pt.life += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'leaf') pt.vy += 30 * dt;
    if (pt.kind === 'ember') pt.vx += Math.sin(world.time * 6 + pt.x) * 6 * dt;
  }
  world.particles = world.particles.filter((pt) => pt.life < pt.maxLife);

  // --- hunger and health ---
  const drain = CONFIG.hungerDrainPerSec * (nearShelter(world) ? 0.5 : 1);
  p.hunger = Math.max(0, p.hunger - drain * dt);
  if (p.hunger <= 0) {
    p.health -= CONFIG.starveDamagePerSec * dt;
  } else if (nearShelter(world) && p.health < CONFIG.maxHealth) {
    p.health = Math.min(CONFIG.maxHealth, p.health + CONFIG.shelterHealPerSec * dt);
  }

  // --- movement (clamped to the island) ---
  let dx = input.mx;
  let dy = input.my;
  const len = Math.hypot(dx, dy);
  p.moving = len > 0.01;
  if (len > 0.01) {
    dx /= len;
    dy /= len;
    if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
    const nx = p.x + dx * CONFIG.playerSpeed * dt;
    const ny = p.y + dy * CONFIG.playerSpeed * dt;
    const ex = (nx - CONFIG.islandCX) / (CONFIG.islandRX - 24);
    const ey = (ny - CONFIG.islandCY) / (CONFIG.islandRY - 24);
    if (ex * ex + ey * ey <= 1) {
      p.x = nx;
      p.y = ny;
    }
  }

  // --- one-shot actions ---
  if (input.eat) tryEat(world);
  if (input.buildFire) tryBuildCampfire(world);
  if (input.buildShelter) tryBuildShelter(world);
  if (input.feedFire) tryFeedFire(world);
  if (input.craftTorch) tryCraftTorch(world);
  if (input.upgradeFire) tryUpgradeFire(world);
  if (input.attack) playerAttack(world);
  if (p.swingT > 0) p.swingT -= dt;

  // --- gathering: hold interact near a resource ---
  const target = nearestResource(world);
  if (input.interact && target) {
    if (!world.gather || world.gather.target !== target) {
      world.gather = { target, progress: 0 };
    }
    world.gather.progress += dt / CONFIG.gatherTimeSec;
    p.swingT = 0.3; // the axe keeps swinging while the player works
    if (world.gather.progress >= 1) {
      finishGather(world, target);
      world.gather = null;
    }
  } else {
    world.gather = null;
  }

  // --- berry bushes regrow ---
  for (const b of world.bushes) {
    if (!b.ready) {
      b.regrowT -= dt;
      if (b.regrowT <= 0) {
        b.ready = true;
        b.hits = 1;
      }
    }
  }

  // --- wolves: chase, fear the firelight, attack, flee ---
  for (const w of world.wolves) {
    if (w.attackT > 0) w.attackT -= dt;
    if (w.fleeT > 0) w.fleeT -= dt;
    const dxp = p.x - w.x;
    const dyp = p.y - w.y;
    const dist = Math.hypot(dxp, dyp) || 1;
    let dirX = dxp / dist;
    let dirY = dyp / dist;
    const speed = w.alpha ? CONFIG.alphaSpeed : CONFIG.wolfSpeed;
    if (w.fleeT > 0) {
      dirX = -dirX;
      dirY = -dirY;
    } else if (fireNear(world, w.x, w.y)) {
      // Circle the firelight instead of stepping into it.
      const f = nearestFire(world, w.x, w.y);
      const fx = w.x - f.x;
      const fy = w.y - f.y;
      const fl = Math.hypot(fx, fy) || 1;
      dirX = -fy / fl;
      dirY = fx / fl;
      const radius = fireRadius(f);
      if (fl < radius + 30) {
        dirX += (fx / fl) * 0.6;
        dirY += (fy / fl) * 0.6;
      }
    }
    const moveSpeed = w.fleeT > 0 ? speed * 1.35 : speed;
    w.x += dirX * moveSpeed * dt;
    w.y += dirY * moveSpeed * dt;
    // Wolves stay on the island.
    const ex = (w.x - CONFIG.islandCX) / (CONFIG.islandRX - 20);
    const ey = (w.y - CONFIG.islandCY) / (CONFIG.islandRY - 20);
    if (ex * ex + ey * ey > 1) {
      w.x -= dirX * moveSpeed * dt;
      w.y -= dirY * moveSpeed * dt;
    }
    if (dist < CONFIG.wolfAttackRange && w.attackT <= 0 && w.fleeT <= 0) {
      w.attackT = CONFIG.wolfAttackCooldownSec;
      const dmg = w.alpha ? CONFIG.alphaDamage : CONFIG.wolfDamage;
      p.health -= dmg;
      p.x += (dxp / dist) * 26;
      p.y += (dyp / dist) * 26;
      say(world, w.alpha ? `The ALPHA bites you! (-${dmg} health)` : `A wolf bites you! (-${dmg} health)`);
    }
  }

  // --- lose ---
  if (p.health <= 0) {
    p.health = 0;
    world.result = 'lost';
    world.resultReason = `You fell on night ${world.day}, ${world.stats.nightsSurvived} night(s) survived. The island keeps its ember.`;
  }
}
