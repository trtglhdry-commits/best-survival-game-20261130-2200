// Emberwood Survival — tuning constants. Every rate, cost and spawn rule lives
// here so balancing is one file, not scattered magic numbers.
export const CONFIG = {
  world: { width: 2600, height: 1900, trees: 90, rocks: 42, bushes: 34, tufts: 320, flowers: 90 },
  dayLengthSec: 100,          // one full day+night cycle
  nightStart: 0.55,           // fraction of the cycle where dusk begins
  nightEnd: 0.95,             // fraction where dawn begins
  player: {
    speed: 230, radius: 16, maxHealth: 100, maxHunger: 100,
    hungerDrainPerSec: 0.55, starveDps: 2.5, regenNearFirePerSec: 3.5,
    attackRange: 62, attackArc: 1.9, attackDamage: 34, attackCooldown: 0.38,
    gatherRange: 78, gatherTime: 0.5,
  },
  gather: { woodPerTree: 3, stonePerRock: 2, berryPerBush: 3, treeHits: 3, rockHits: 3, bushHits: 2 },
  costs: {
    campfire: { wood: 5, stone: 3 },
    wall: { wood: 4 },
    torch: { wood: 2, berry: 1 },
    spear: { wood: 3, stone: 2 },
  },
  fire: { lightRadius: 240, wolfRepelRadius: 200, wolfBurnDps: 12, warmRadius: 170 },
  torch: { lightRadius: 150 },
  wolf: {
    speedDay: 55, speedNight: 150, radius: 15, maxHealth: 50,
    attackDamage: 9, attackRange: 30, attackCooldown: 1.1,
    spawnAtNight: 3, spawnIntervalSec: 12, maxWolves: 6, fleeHealth: 14,
  },
  berryFood: 22,           // hunger restored per berry eaten
  startInventory: { wood: 0, stone: 0, berry: 2, torch: 0 },
};

export const RECIPES = [
  { key: '1', id: 'campfire', name: 'Campfire', cost: CONFIG.costs.campfire, desc: 'Light, warmth, wolves keep away' },
  { key: '2', id: 'wall', name: 'Wooden Wall', cost: CONFIG.costs.wall, desc: 'Blocks wolves — build a shelter' },
  { key: '3', id: 'torch', name: 'Torch', cost: CONFIG.costs.torch, desc: 'Carry light into the dark' },
  { key: '4', id: 'spear', name: 'Spear', cost: CONFIG.costs.spear, desc: 'Longer reach, harder hits' },
];

// Deterministic RNG (mulberry32) so the world layout is identical every load.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
