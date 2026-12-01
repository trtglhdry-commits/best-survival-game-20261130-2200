// Emberwood Survival — boot + fixed-timestep loop + game state machine.
// The loop runs at a fixed 60 Hz simulation step so the game plays identically
// on any machine; rendering interpolates nothing, it just draws the latest state.
import { CONFIG, RECIPES, makeRng } from './config.js';
import { createWorld, advanceTime, isNight, clockLabel, darknessAt } from './world.js';
import { createPlayer, updatePlayer, craft, eatBerry, canAfford } from './player.js';
import { createWolves, updateWolves, updateSpawns, applySwing } from './creatures.js';
import { createRenderer, drawGame } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { shotNumber, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const hud = {
  health: document.getElementById('health-fill'), healthText: document.getElementById('health-text'),
  hunger: document.getElementById('hunger-fill'), hungerText: document.getElementById('hunger-text'),
  day: document.getElementById('day-label'), clock: document.getElementById('clock-label'),
  phase: document.getElementById('phase-label'), wolves: document.getElementById('wolves-label'),
  toast: document.getElementById('toast'), buildMenu: document.getElementById('build-menu'),
  banner: document.getElementById('banner'), bannerTitle: document.getElementById('banner-title'),
  bannerText: document.getElementById('banner-text'), bannerBtn: document.getElementById('banner-btn'),
  muteBtn: document.getElementById('mute-btn'),
  inv: { wood: document.getElementById('inv-wood'), stone: document.getElementById('inv-stone'), berry: document.getElementById('inv-berry'), torch: document.getElementById('inv-torch') },
};
const statusEl = document.getElementById('status');

const seed = 20261201;
const rng = makeRng(seed);
const world = createWorld(seed);
const player = createPlayer(world);
const wolves = createWolves();
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);
renderer.canvasW = 0; renderer.canvasH = 0;

const game = {
  world, player, wolves, rng,
  popups: [],
  toast(text) { showToast(text); },
  state: 'title', // title | playing | dead
};
window.__emberwood = game; // playtest hook: move/gather/craft can be driven from the console

let toastTimer = 0;
function showToast(text) {
  hud.toast.textContent = text;
  hud.toast.classList.add('show');
  toastTimer = 4;
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  renderer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderer.canvasW = w; renderer.canvasH = h;
}
window.addEventListener('resize', resize);
resize();

// Build menu (B) — rendered from RECIPES so costs always match config.
function renderBuildMenu() {
  hud.buildMenu.innerHTML = '<h2>Build &amp; Craft <span>(B to close)</span></h2>' + RECIPES.map((r) => {
    const afford = canAfford(player, r.cost);
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    return `<button data-recipe="${r.id}" class="${afford ? '' : 'cant'}" ${afford ? '' : 'disabled'}>
      <b>[${r.key}] ${r.name}</b><span>${r.desc}</span><i>${cost}</i></button>`;
  }).join('') + '<p>Click a recipe or press 1–4. Campfire &amp; wall appear beside you.</p>';
  hud.buildMenu.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => doCraft(b.dataset.recipe)));
}
function doCraft(id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return;
  const msg = craft(player, world, recipe);
  if (msg) { showToast(msg); if (/crafted|built|lit|raised/.test(msg)) audio.play('craft'); }
  renderBuildMenu();
}

hud.muteBtn.addEventListener('click', () => {
  audio.ensure(); audio.setMuted(!audio.muted);
  hud.muteBtn.textContent = audio.muted ? '🔇 Muted' : '🔊 Sound';
});
hud.bannerBtn.addEventListener('click', startGame);
canvas.addEventListener('pointerdown', () => audio.ensure(), { once: true });

function startGame() {
  if (game.state === 'playing') return;
  if (player.dead) resetRun();
  game.state = 'playing';
  hud.banner.classList.add('hidden');
  audio.ensure(); audio.play('sting');
  showToast('Survive! Chop trees, pick berries, build a fire before dark.');
}

function resetRun() {
  const fresh = createWorld(seed);
  Object.assign(world, fresh);
  const p = createPlayer(world);
  Object.assign(player, p);
  wolves.length = 0;
  game.popups.length = 0;
}

function updateHud() {
  hud.health.style.width = `${player.health}%`;
  hud.healthText.textContent = `${Math.ceil(player.health)} / 100`;
  hud.hunger.style.width = `${player.hunger}%`;
  hud.hungerText.textContent = `${Math.ceil(player.hunger)} / 100`;
  hud.day.textContent = `Day ${world.day}`;
  hud.clock.textContent = clockLabel(world);
  const dark = darknessAt(world);
  hud.phase.textContent = dark > 0.45 ? '🌙 Night' : dark > 0.02 ? '🌆 Dusk' : '☀️ Day';
  hud.phase.classList.toggle('night', dark > 0.45);
  hud.wolves.textContent = wolves.length > 0 ? `🐺 Wolves: ${wolves.length}` : '';
  for (const [item, el] of Object.entries(hud.inv)) el.textContent = player.inv[item] || 0;
  document.getElementById('spear-tag').style.display = player.hasSpear ? 'inline-block' : 'none';
  document.getElementById('torch-tag').style.display = player.torchLit ? 'inline-block' : 'none';
  statusEl.textContent = `Day ${world.day}, ${clockLabel(world)}. Health ${Math.ceil(player.health)}, hunger ${Math.ceil(player.hunger)}. Wood ${player.inv.wood}, stone ${player.inv.stone}, berries ${player.inv.berry}.`;
}

// --- fixed-timestep loop ---
const STEP = 1 / 60;
let last = performance.now();
let acc = 0;
let elapsed = 0;
let spawnTimer = { t: 8, total: 0 };
let wasNight = false;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  while (acc >= STEP) {
    step(STEP);
    acc -= STEP;
  }
  // Aim angle follows the mouse in world space.
  const aimX = input.mouseX + renderer.cam.x - player.x;
  const aimY = input.mouseY + renderer.cam.y - player.y;
  input.aimAngle = Math.atan2(aimY, aimX);
  drawGame(renderer, world, player, wolves, game.popups, null, elapsed);
  updateHud();
}

function step(dt) {
  elapsed += dt;
  // Popups age out.
  for (let i = game.popups.length - 1; i >= 0; i--) {
    game.popups[i].life -= dt;
    if (game.popups[i].life <= 0) game.popups.splice(i, 1);
  }
  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) hud.toast.classList.remove('show');
  }
  if (game.state !== 'playing') return;
  if (input.mutePressed) { input.mutePressed = false; audio.setMuted(!audio.muted); hud.muteBtn.textContent = audio.muted ? '🔇 Muted' : '🔊 Sound'; }
  if (input.eatPressed) { input.eatPressed = false; const m = eatBerry(player); if (m) { showToast(m); audio.play('eat'); } }
  if (input.craftKey) { const k = input.craftKey; input.craftKey = null; const r = RECIPES.find((x) => x.key === k); if (r) doCraft(r.id); }
  if (input.buildMenu !== hud.buildMenu.classList.contains('open')) {
    hud.buildMenu.classList.toggle('open', input.buildMenu);
    if (input.buildMenu) renderBuildMenu();
  }

  advanceTime(world, dt);
  const night = isNight(world);
  if (night && !wasNight) { showToast('Night falls — wolves hunt in the dark. Stay by the fire!'); audio.play('sting'); }
  wasNight = night;

  const fx = [];
  updatePlayer(player, world, input, dt, fx);
  spawnTimer = updateSpawns(world, wolves, player, dt, rng, spawnTimer);
  updateWolves(world, wolves, player, dt, fx);
  for (const f of world.campfires) f.flame += dt;
  audio.updateCrackle(dt, world.campfires.some((f) => f.lit));

  for (const e of fx) {
    if (e.type === 'popup') game.popups.push({ x: e.x, y: e.y, text: e.text, color: e.color, life: 1.2 });
    else if (e.type === 'sound') audio.play(e.name);
    else if (e.type === 'toast') showToast(e.text);
    else if (e.type === 'swing') applySwing(player, wolves, e.angle, e.reach, fx);
  }
  if (player.dead && game.state === 'playing') {
    game.state = 'dead';
    audio.play('gameover');
    hud.bannerTitle.textContent = `You survived ${world.day - 1} day${world.day - 1 === 1 ? '' : 's'}...`;
    hud.bannerText.textContent = 'The emberwood claims another wanderer. Chop, build, and keep the fire lit — try again?';
    hud.bannerBtn.textContent = '↻ Try again';
    hud.banner.classList.remove('hidden');
  }
}

// --- staged screenshots: freeze the sim so the shot is stable ---
const shot = shotNumber();
if (shot > 0) {
  const caption = stageShot(shot, game);
  game.state = 'playing';
  hud.banner.classList.add('hidden');
  // Let the world render a few frames, then hold the sim still for the shot.
  setTimeout(() => { game.state = 'frozen'; }, 900);
  document.title = `Emberwood Survival — ${caption}`;
  // Keep the toast visible for the shot caption.
  if (shot === 3 || shot === 4) showToast(caption);
}

renderBuildMenu();
requestAnimationFrame(frame);
