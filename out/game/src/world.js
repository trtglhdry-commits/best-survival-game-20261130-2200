// Emberwood Survival — world generation, the day/night cycle and weather.
// The world is a fixed clearing in an endless pine forest: trees, rocks and berry
// bushes placed by a seeded RNG, plus drifting clouds and night fireflies.
import { CONFIG, makeRng } from './config.js';

export function createWorld(seed) {
  const rng = makeRng(seed);
  const w = CONFIG.world;
  const world = {
    seed, width: w.width, height: w.height,
    time: 0.08,                 // fraction of the day cycle; 0.08 = fresh morning
    day: 1,
    trees: [], rocks: [], bushes: [], tufts: [], flowers: [],
    clouds: [], fireflies: [],
    campfires: [], walls: [],
  };
  const margin = 90;
  const place = (list, count, make) => {
    let tries = 0;
    while (list.length < count && tries++ < count * 30) {
      const x = margin + rng() * (w.width - margin * 2);
      const y = margin + rng() * (w.height - margin * 2);
      // Keep the spawn clearing open so the player starts with room to move.
      if (Math.hypot(x - w.width / 2, y - w.height / 2) < 200) continue;
      list.push(make(x, y));
    }
  };
  place(world.trees, w.trees, (x, y) => ({ x, y, kind: 'tree', hits: CONFIG.gather.treeHits, maxHits: CONFIG.gather.treeHits, sway: rng() * Math.PI * 2, size: 0.85 + rng() * 0.4 }));
  place(world.rocks, w.rocks, (x, y) => ({ x, y, kind: 'rock', hits: CONFIG.gather.rockHits, maxHits: CONFIG.gather.rockHits, size: 0.7 + rng() * 0.6 }));
  place(world.bushes, w.bushes, (x, y) => ({ x, y, kind: 'bush', hits: CONFIG.gather.bushHits, maxHits: CONFIG.gather.bushHits, size: 0.9 + rng() * 0.35 }));
  place(world.tufts, w.tufts, (x, y) => ({ x, y, kind: 'tuft', size: 0.6 + rng() * 0.8 }));
  place(world.flowers, w.flowers, (x, y) => ({ x, y, kind: 'flower', hue: rng(), size: 0.7 + rng() * 0.6 }));
  for (let i = 0; i < 7; i++) world.clouds.push({ x: rng() * w.width, y: rng() * w.height * 0.6, s: 90 + rng() * 130, v: 6 + rng() * 10 });
  for (let i = 0; i < 46; i++) world.fireflies.push({ x: rng() * w.width, y: rng() * w.height, p: rng() * Math.PI * 2, s: 0.6 + rng() * 1.4 });
  return world;
}

// 0 = noon brightness, 1 = deepest night. Smooth dusk/dawn ramps.
export function darknessAt(world) {
  const t = world.time;
  const { nightStart, nightEnd } = CONFIG;
  if (t < nightStart) return 0;
  if (t < nightStart + 0.1) return (t - nightStart) / 0.1;
  if (t < nightEnd - 0.08) return 1;
  if (t < nightEnd) return 1 - (t - (nightEnd - 0.08)) / 0.08;
  return 0;
}

export function isNight(world) { return darknessAt(world) > 0.45; }

export function clockLabel(world) {
  // Day starts at 06:00; the cycle maps 0..1 onto 06:00..06:00 next day.
  const minutes = Math.floor(world.time * 24 * 60) + 6 * 60;
  const hh = Math.floor(minutes / 60) % 24;
  const mm = minutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function advanceTime(world, dt) {
  world.time += dt / CONFIG.dayLengthSec;
  if (world.time >= 1) { world.time -= 1; world.day += 1; }
  for (const c of world.clouds) {
    c.x += c.v * dt;
    if (c.x - c.s > world.width) c.x = -c.s;
  }
  for (const f of world.fireflies) f.p += dt * f.s;
}

// Nearest gatherable node of any kind within range of a point.
export function nearestNode(world, x, y, range) {
  let best = null; let bestD = range;
  for (const list of [world.trees, world.rocks, world.bushes]) {
    for (const n of list) {
      if (n.hits <= 0) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestD) { bestD = d; best = n; }
    }
  }
  return best;
}

export function nodeYield(node) {
  if (node.kind === 'tree') return { item: 'wood', amount: CONFIG.gather.woodPerTree, label: '+3 Wood' };
  if (node.kind === 'rock') return { item: 'stone', amount: CONFIG.gather.stonePerRock, label: '+2 Stone' };
  return { item: 'berry', amount: CONFIG.gather.berryPerBush, label: '+3 Berries' };
}
