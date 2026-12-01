// Emberwood Survival — deterministic staged states for screenshots.
// ?shot=1 day start · ?shot=2 gathering · ?shot=3 night campfire + wolf ·
// ?shot=4 built shelter, stocked inventory. The game runs live after staging,
// so each shot is a real render of the game's own code, not a mockup.
import { CONFIG } from './config.js';

export function shotNumber() {
  const n = Number(new URLSearchParams(location.search).get('shot'));
  return n >= 1 && n <= 4 ? n : 0;
}

export function stageShot(shot, game) {
  const { world, player, wolves, rng } = game;
  if (shot === 1) {
    // Fresh morning: full HUD, trees all around, player in the clearing.
    world.time = 0.1; world.day = 1;
    player.x = world.width / 2; player.y = world.height / 2;
    player.health = 100; player.hunger = 92;
    player.inv = { wood: 2, stone: 1, berry: 2, torch: 0 };
    return 'Day 1 — morning in Emberwood';
  }
  if (shot === 2) {
    // Mid-gather: player beside a tree with a fresh chop popup, wood in hand.
    world.time = 0.22; world.day = 1;
    const tree = world.trees.find((t) => t.hits > 0 && Math.hypot(t.x - world.width / 2, t.y - world.height / 2) < 500) || world.trees[0];
    tree.hits = tree.maxHits - 1;
    player.x = tree.x - 52; player.y = tree.y + 30; player.facing = 1;
    player.health = 96; player.hunger = 84;
    player.inv = { wood: 6, stone: 2, berry: 4, torch: 0 };
    game.popups.push({ x: tree.x, y: tree.y - 40, text: '+1 wood', color: '#ffd166', life: 5 });
    game.popups.push({ x: tree.x, y: tree.y - 62, text: 'Tree felled soon!', color: '#a7f3d0', life: 5 });
    return 'Gathering wood from the pines';
  }
  if (shot === 3) {
    // Deep night: campfire blazing, torch lit, a wolf closing in.
    world.time = 0.72; world.day = 1;
    player.x = world.width / 2; player.y = world.height / 2;
    player.health = 78; player.hunger = 61;
    player.inv = { wood: 8, stone: 5, berry: 3, torch: 1 };
    player.torchLit = true; player.hasSpear = true;
    world.campfires.push({ x: player.x + 70, y: player.y + 46, lit: true, flame: 0 });
    wolves.push({ x: player.x + 195, y: player.y - 75, vx: 0, vy: 0, health: CONFIG.wolf.maxHealth, state: 'hunt', attackCd: 0, hurtFlash: 0, wanderAngle: 0, wanderT: 0 });
    wolves.push({ x: player.x - 210, y: player.y + 115, vx: 0, vy: 0, health: CONFIG.wolf.maxHealth, state: 'hunt', attackCd: 0, hurtFlash: 0, wanderAngle: 0, wanderT: 0 });
    game.toast('Night falls — wolves hunt in the dark. Stay by the fire!');
    return 'Night 1 — wolves at the firelight';
  }
  if (shot === 4) {
    // A built camp at golden hour: campfire, walls, stocked hotbar, spear.
    world.time = 0.5; world.day = 2;
    player.x = world.width / 2; player.y = world.height / 2;
    player.health = 100; player.hunger = 88;
    player.inv = { wood: 14, stone: 9, berry: 8, torch: 2 };
    player.hasSpear = true; player.torchLit = false;
    world.campfires.push({ x: player.x + 60, y: player.y + 40, lit: true, flame: 0 });
    world.walls.push({ x: player.x - 90, y: player.y - 60, w: 64, h: 20, hp: 60 });
    world.walls.push({ x: player.x - 90, y: player.y + 60, w: 64, h: 20, hp: 60 });
    world.walls.push({ x: player.x - 150, y: player.y, w: 20, h: 64, hp: 60 });
    world.walls.push({ x: player.x + 170, y: player.y - 60, w: 64, h: 20, hp: 60 });
    world.walls.push({ x: player.x + 170, y: player.y + 60, w: 64, h: 20, hp: 60 });
    game.toast('Day 2 — shelter built, stores stocked. Survive!');
    return 'Day 2 — a shelter that holds';
  }
  return '';
}
