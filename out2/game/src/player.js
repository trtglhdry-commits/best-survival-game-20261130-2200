// Emberwood Survival — the player: movement, gathering, inventory, eating,
// crafting and building. The player owns the survival numbers the HUD shows.
import { CONFIG } from './config.js';
import { nearestNode, nodeYield } from './world.js';

export function createPlayer(world) {
  return {
    x: world.width / 2, y: world.height / 2,
    vx: 0, vy: 0, facing: 1, moving: false,
    health: CONFIG.player.maxHealth, hunger: CONFIG.player.maxHunger,
    inv: { ...CONFIG.startInventory },
    hasSpear: false, torchLit: false,
    attackCd: 0, swing: 0, swingAngle: 0, gatherCd: 0, gatherTarget: null,
    hurtFlash: 0, dead: false,
  };
}

export function canAfford(player, cost) {
  return Object.entries(cost).every(([item, n]) => (player.inv[item] || 0) >= n);
}

export function payCost(player, cost) {
  for (const [item, n] of Object.entries(cost)) player.inv[item] -= n;
}

export function addItem(player, item, n) {
  player.inv[item] = (player.inv[item] || 0) + n;
}

// Crafting / building. Returns a message for the HUD toast, or null.
export function craft(player, world, recipe) {
  if (!canAfford(player, recipe.cost)) return `Need ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ')}`;
  if (recipe.id === 'spear') {
    if (player.hasSpear) return 'Already carrying a spear';
    payCost(player, recipe.cost);
    player.hasSpear = true;
    return 'Spear crafted — longer reach, harder hits!';
  }
  if (recipe.id === 'torch') {
    payCost(player, recipe.cost);
    addItem(player, 'torch', 1);
    player.torchLit = true;
    return 'Torch lit — the dark pulls back';
  }
  if (recipe.id === 'campfire') {
    payCost(player, recipe.cost);
    world.campfires.push({ x: player.x + player.facing * 70, y: player.y + 46, lit: true, flame: 0 });
    return 'Campfire built — warmth and light, wolves keep their distance';
  }
  if (recipe.id === 'wall') {
    payCost(player, recipe.cost);
    world.walls.push({ x: player.x + player.facing * 64, y: player.y, w: 64, h: 20, hp: 60 });
    return 'Wooden wall raised';
  }
  return null;
}

export function eatBerry(player) {
  if ((player.inv.berry || 0) <= 0) return 'No berries — pick a bush first';
  player.inv.berry -= 1;
  player.hunger = Math.min(CONFIG.player.maxHunger, player.hunger + CONFIG.berryFood);
  return `Ate a berry (+${CONFIG.berryFood} hunger)`;
}

// One fixed-step update. `input` is the shared input state, `fx` collects
// popups/sounds for the frame, `wolves` is used for campfire damage checks.
export function updatePlayer(player, world, input, dt, fx) {
  if (player.dead) return;
  const p = CONFIG.player;
  // --- movement (WASD / arrows), clamped to the world, blocked by walls ---
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my);
  player.moving = len > 0;
  if (len > 0) {
    mx /= len; my /= len;
    if (mx !== 0) player.facing = mx > 0 ? 1 : -1;
    const nx = player.x + mx * p.speed * dt;
    const ny = player.y + my * p.speed * dt;
    if (!hitsWall(world, nx, player.y, p.radius)) player.x = nx;
    if (!hitsWall(world, player.x, ny, p.radius)) player.y = ny;
  }
  player.x = Math.max(24, Math.min(world.width - 24, player.x));
  player.y = Math.max(24, Math.min(world.height - 24, player.y));

  // --- hunger drains; starving hurts; firelight slowly heals ---
  player.hunger = Math.max(0, player.hunger - p.hungerDrainPerSec * dt);
  if (player.hunger <= 0) player.health -= p.starveDps * dt; // starving drains health
  if (nearFire(world, player.x, player.y)) {
    player.health = Math.min(p.maxHealth, player.health + p.regenNearFirePerSec * dt);
  }
  if (player.health <= 0) { player.health = 0; player.dead = true; fx.push({ type: 'toast', text: 'You did not survive the night...' }); }

  // --- attack / gather on Space or click ---
  player.attackCd -= dt; player.gatherCd -= dt; player.swing -= dt; player.hurtFlash -= dt;
  if (input.attackPressed) {
    const node = nearestNode(world, player.x, player.y, p.gatherRange);
    if (node) {
      gatherNode(player, node, fx);
    } else {
      swingWeapon(player, input, fx);
    }
    input.attackPressed = false;
  }
  // Holding E near a node gathers steadily.
  if (input.interact) {
    const node = nearestNode(world, player.x, player.y, p.gatherRange);
    if (node && player.gatherCd <= 0) { gatherNode(player, node, fx); player.gatherCd = p.gatherTime; }
  }
}

export function hitsWall(world, x, y, r) {
  for (const w of world.walls) {
    if (x + r > w.x - w.w / 2 && x - r < w.x + w.w / 2 && y + r > w.y - w.h / 2 && y - r < w.y + w.h / 2) return true;
  }
  return false;
}

export function nearFire(world, x, y) {
  return world.campfires.some((f) => f.lit && Math.hypot(f.x - x, f.y - y) < CONFIG.fire.warmRadius);
}

function gatherNode(player, node, fx) {
  node.hits -= 1;
  const got = nodeYield(node);
  addItem(player, got.item, node.hits === 0 ? got.amount : 1);
  fx.push({ type: 'popup', x: node.x, y: node.y - 30, text: node.hits === 0 ? got.label : `+1 ${got.item}`, color: '#ffd166' });
  fx.push({ type: 'sound', name: node.kind === 'rock' ? 'mine' : node.kind === 'bush' ? 'pick' : 'chop' });
  if (node.hits === 0) fx.push({ type: 'popup', x: node.x, y: node.y - 52, text: node.kind === 'tree' ? 'Tree felled!' : node.kind === 'rock' ? 'Rock mined out!' : 'Bush picked clean!', color: '#a7f3d0' });
}

function swingWeapon(player, input, fx) {
  if (player.attackCd > 0) return;
  player.attackCd = CONFIG.player.attackCooldown;
  player.swing = 0.22;
  player.swingAngle = input.aimAngle ?? (player.facing > 0 ? 0 : Math.PI);
  fx.push({ type: 'sound', name: player.hasSpear ? 'spear' : 'swing' });
  fx.push({ type: 'swing', angle: player.swingAngle, reach: player.hasSpear ? 86 : CONFIG.player.attackRange });
}
