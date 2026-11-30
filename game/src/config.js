// Emberfall Isle — config.js
// All tuning numbers for the game live here, so balance can change in one place.

export const CONFIG = {
  // World
  worldWidth: 1600,
  worldHeight: 1200,
  islandCX: 800,
  islandCY: 600,
  islandRX: 640,
  islandRY: 430,

  // Canvas the game renders at (CSS scales it to the window).
  viewWidth: 1280,
  viewHeight: 800,

  // Time: one full day is DAY_LEN seconds of daylight + NIGHT_LEN of night.
  dayLength: 90,
  nightLength: 45,
  winNights: 3,

  // Player
  playerSpeed: 185,
  playerRadius: 16,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains from full to empty in about 300 seconds; shelter halves the drain.
  hungerDrainPerSec: 100 / 300,
  starveDamagePerSec: 3,
  shelterHealPerSec: 2,
  gatherRange: 62,
  gatherTimeSec: 0.6,
  eatRestore: 30,

  // Gathering yields
  treeWood: 2,
  treeHits: 3,
  rockStone: 2,
  rockHits: 3,
  bushBerries: 3,
  bushRegrowSec: 30,

  // Building costs
  campfireCost: { wood: 5, stone: 3 },
  shelterCost: { wood: 8, stone: 4 },
  campfireLightRadius: 185,
  shelterRadius: 90,

  // Wolves
  wolfSpeed: 128,
  wolfRadius: 15,
  wolfDamage: 12,
  wolfAttackCooldownSec: 1.2,
  wolfHealth: 2,
  wolfFleeSec: 2.5,
  wolfAttackRange: 30,
  playerAttackRange: 64,

  // Counts placed on the island at the start of a run.
  treeCount: 14,
  rockCount: 9,
  bushCount: 11,
};

// How many wolves prowl on a given night (night 1 is gentle, later nights harder).
export function wolvesForNight(night) {
  return Math.min(1 + night, 4);
}
