// Emberwood Survival — wolves. They wander the treeline by day and hunt in
// packs at night. Firelight repels them and burns them; a wounded wolf flees.
import { CONFIG } from './config.js';
import { isNight } from './world.js';
import { hitsWall, nearFire } from './player.js';

export function createWolves() { return []; }

export function spawnWolf(world, wolves, rng) {
  const a = rng() * Math.PI * 2;
  const r = 420 + rng() * 260;
  const cx = world.width / 2 + Math.cos(a) * r;
  const cy = world.height / 2 + Math.sin(a) * r;
  wolves.push({
    x: Math.max(30, Math.min(world.width - 30, cx)),
    y: Math.max(30, Math.min(world.height - 30, cy)),
    vx: 0, vy: 0, health: CONFIG.wolf.maxHealth, state: 'wander',
    attackCd: 0, hurtFlash: 0, wanderAngle: rng() * Math.PI * 2, wanderT: 0,
  });
}

// Night spawner: keeps pressure up without flooding the clearing.
export function updateSpawns(world, wolves, player, dt, rng, spawnTimer) {
  if (!isNight(world)) return spawnTimer;
  spawnTimer.t -= dt;
  if (spawnTimer.t <= 0 && wolves.length < CONFIG.wolf.maxWolves) {
    spawnTimer.t = CONFIG.wolf.spawnIntervalSec;
    spawnWolf(world, wolves, rng);
    spawnTimer.total += 1;
  }
  return spawnTimer;
}

export function updateWolves(world, wolves, player, dt, fx) {
  const night = isNight(world);
  const speed = night ? CONFIG.wolf.speedNight : CONFIG.wolf.speedDay;
  for (const w of wolves) {
    w.attackCd -= dt; w.hurtFlash -= dt; w.wanderT -= dt;
    const dPlayer = Math.hypot(player.x - w.x, player.y - w.y);
    const dFire = nearestFireDist(world, w.x, w.y);
    const fleeing = w.health <= CONFIG.wolf.fleeHealth || dFire < CONFIG.fire.wolfRepelRadius * 0.6;
    let tx, ty, sp = speed;
    if (fleeing) {
      // Run away from the player / fire.
      tx = w.x - player.x; ty = w.y - player.y; sp = speed * 1.25;
      w.state = 'flee';
    } else if (night && dPlayer < 620 && !player.dead) {
      tx = player.x - w.x; ty = player.y - w.y; w.state = 'hunt';
    } else {
      if (w.wanderT <= 0) { w.wanderAngle = Math.random() * Math.PI * 2; w.wanderT = 2 + Math.random() * 3; }
      tx = Math.cos(w.wanderAngle); ty = Math.sin(w.wanderAngle); sp = speed * 0.4;
      w.state = 'wander';
    }
    const len = Math.hypot(tx, ty) || 1;
    const nx = w.x + (tx / len) * sp * dt;
    const ny = w.y + (ty / len) * sp * dt;
    if (!hitsWall(world, nx, w.y, CONFIG.wolf.radius)) w.x = nx;
    if (!hitsWall(world, w.x, ny, CONFIG.wolf.radius)) w.y = ny;
    w.x = Math.max(24, Math.min(world.width - 24, w.x));
    w.y = Math.max(24, Math.min(world.height - 24, w.y));

    // Campfire burns wolves that get too close.
    if (dFire < CONFIG.fire.lightRadius * 0.55) {
      w.health -= CONFIG.fire.wolfBurnDps * dt;
      w.hurtFlash = 0.1;
    }
    // Attack the player on contact.
    if (!player.dead && dPlayer < CONFIG.wolf.attackRange + CONFIG.player.radius && w.attackCd <= 0) {
      w.attackCd = CONFIG.wolf.attackCooldown;
      player.health -= CONFIG.wolf.attackDamage;
      player.hurtFlash = 0.35;
      fx.push({ type: 'sound', name: 'bite' });
      fx.push({ type: 'popup', x: player.x, y: player.y - 34, text: `-${CONFIG.wolf.attackDamage} HP`, color: '#f87171' });
      if (player.health <= 0) { player.health = 0; player.dead = true; }
    }
  }
  // Remove the dead (with a little fade handled by render via health<=0 filter).
  for (let i = wolves.length - 1; i >= 0; i--) {
    if (wolves[i].health <= 0) {
      fx.push({ type: 'popup', x: wolves[i].x, y: wolves[i].y - 26, text: 'Wolf driven off!', color: '#a7f3d0' });
      fx.push({ type: 'sound', name: 'wolfdown' });
      wolves.splice(i, 1);
    }
  }
}

// Player's swing hits every wolf inside range and arc.
export function applySwing(player, wolves, angle, reach, fx) {
  const dmg = player.hasSpear ? CONFIG.player.attackDamage + 16 : CONFIG.player.attackDamage;
  let hits = 0;
  for (const w of wolves) {
    const d = Math.hypot(w.x - player.x, w.y - player.y);
    if (d > reach + CONFIG.wolf.radius) continue;
    const a = Math.atan2(w.y - player.y, w.x - player.x);
    let diff = Math.abs(a - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > CONFIG.player.attackArc / 2 + 0.35) continue;
    w.health -= dmg; w.hurtFlash = 0.25; hits += 1;
    fx.push({ type: 'popup', x: w.x, y: w.y - 28, text: `-${dmg}`, color: '#fde68a' });
  }
  if (hits > 0) fx.push({ type: 'sound', name: 'hit' });
  return hits;
}

function nearestFireDist(world, x, y) {
  let best = Infinity;
  for (const f of world.campfires) if (f.lit) best = Math.min(best, Math.hypot(f.x - x, f.y - y));
  return best;
}
