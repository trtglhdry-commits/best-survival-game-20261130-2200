// Emberwood Survival — all canvas drawing: terrain, trees, the survivor,
// wolves, campfire light, the day/night overlay and floating popups.
// One consistent palette: moss green ground, warm amber fire, cold blue night.
import { CONFIG } from './config.js';
import { darknessAt, clockLabel } from './world.js';

const PAL = {
  grass: '#5d8a4a', grassDark: '#4a7038', grassLight: '#6f9c57',
  dirt: '#8a6b48', trunk: '#6b4a2f', leaf: '#2f6b33', leafDark: '#245426', leafLight: '#3f8542',
  rock: '#8d8d94', rockDark: '#6e6e75', berry: '#c0392b',
  wood: '#a67c52', fire: '#ff9f2e', fireCore: '#ffd166', ember: '#ff6b35',
  wolf: '#5b6470', wolfDark: '#434b56', wolfEye: '#ffcf3f',
  skin: '#f2c89b', shirt: '#3e6b8e', pants: '#4a3b2c', hair: '#5b3a1e',
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0 };
  // The night overlay is painted on its own canvas first: punching light holes
  // with destination-out must erase only the darkness, never the world art
  // underneath (painting it straight on the main canvas would erase the
  // player and the fire itself).
  const nightCanvas = document.createElement('canvas');
  const nightCtx = nightCanvas.getContext('2d');
  return { ctx, cam, nightCanvas, nightCtx };
}

export function drawGame(r, world, player, wolves, popups, swingFx, time) {
  const { ctx, cam } = r;
  const W = r.canvasW, H = r.canvasH;
  // Camera follows the player, clamped to the world edge.
  cam.x = Math.max(0, Math.min(world.width - W, player.x - W / 2));
  cam.y = Math.max(0, Math.min(world.height - H, player.y - H / 2));
  const dark = darknessAt(world);

  // --- sky-tinted ground ---
  const skyMix = dark;
  ctx.fillStyle = mixColor(PAL.grass, '#1d2f45', skyMix * 0.85);
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawGroundPatches(ctx, world, cam, W, H, dark);
  drawTufts(ctx, world, cam, W, H);
  drawFlowers(ctx, world, cam, W, H);
  drawBushes(ctx, world);
  drawRocks(ctx, world);
  drawWalls(ctx, world);
  drawCampfires(ctx, world, time);
  drawTrees(ctx, world, time);
  drawWolves(ctx, wolves, time);
  drawPlayer(ctx, player, time, swingFx);
  drawPopups(ctx, popups);
  ctx.restore();

  // --- drifting cloud shadows (day only) ---
  if (dark < 0.5) {
    ctx.save();
    ctx.fillStyle = `rgba(255,255,255,${0.05 * (1 - dark)})`;
    for (const c of world.clouds) {
      ctx.beginPath(); ctx.ellipse(c.x - cam.x, c.y - cam.y, c.s, c.s * 0.36, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // --- night lighting: darkness with warm holes cut around lights ---
  // Painted on the overlay canvas, then composited over the world.
  if (dark > 0.02) {
    const lights = [];
    lights.push({ x: player.x - cam.x, y: player.y - cam.y, r: player.torchLit ? CONFIG.torch.lightRadius : 70 });
    for (const f of world.campfires) if (f.lit) lights.push({ x: f.x - cam.x, y: f.y - cam.y, r: CONFIG.fire.lightRadius });
    const nc = r.nightCanvas, nctx = r.nightCtx;
    if (nc.width !== W || nc.height !== H) { nc.width = W; nc.height = H; }
    nctx.clearRect(0, 0, W, H);
    nctx.globalCompositeOperation = 'source-over';
    nctx.fillStyle = `rgba(8,12,34,${0.74 * dark})`;
    nctx.fillRect(0, 0, W, H);
    nctx.globalCompositeOperation = 'destination-out';
    for (const l of lights) {
      const g = nctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = g;
      nctx.beginPath(); nctx.arc(l.x, l.y, l.r, 0, Math.PI * 2); nctx.fill();
    }
    ctx.drawImage(nc, 0, 0);
    // Warm tint inside the firelight.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of world.campfires) {
      if (!f.lit) continue;
      const fx = f.x - cam.x, fy = f.y - cam.y;
      const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, CONFIG.fire.lightRadius * 0.8);
      g.addColorStop(0, `rgba(255,150,40,${0.20 * dark})`);
      g.addColorStop(1, 'rgba(255,150,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(fx, fy, CONFIG.fire.lightRadius * 0.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Stars and fireflies at night.
    drawStars(ctx, world, W, H, dark, time);
    drawFireflies(ctx, world, cam, W, H, dark, time);
  }

  // Vignette for mood.
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  return dark;
}

function inView(cam, W, H, x, y, pad) {
  return x > cam.x - pad && x < cam.x + W + pad && y > cam.y - pad && y < cam.y + H + pad;
}

function drawGroundPatches(ctx, world, cam, W, H, dark) {
  // Soft mottled patches so the grass is not one flat colour.
  const step = 130;
  const x0 = Math.floor(cam.x / step) * step, y0 = Math.floor(cam.y / step) * step;
  for (let x = x0; x < cam.x + W + step; x += step) {
    for (let y = y0; y < cam.y + H + step; y += step) {
      const h = hash2(x, y);
      if (h < 0.5) continue;
      ctx.fillStyle = h < 0.75 ? mixColor(PAL.grassLight, '#1d2f45', dark * 0.85) : mixColor(PAL.grassDark, '#1d2f45', dark * 0.85);
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.ellipse(x + step / 2, y + step / 2, step * 0.55, step * 0.38, h, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // World edge: darker treeline border.
  ctx.strokeStyle = 'rgba(20,40,20,0.6)'; ctx.lineWidth = 26;
  ctx.strokeRect(13, 13, world.width - 26, world.height - 26);
}

function drawTufts(ctx, world, cam, W, H) {
  ctx.strokeStyle = '#3d6b2f'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const t of world.tufts) {
    if (!inView(cam, W, H, t.x, t.y, 20)) continue;
    ctx.beginPath();
    ctx.moveTo(t.x - 5 * t.size, t.y); ctx.lineTo(t.x - 6 * t.size, t.y - 9 * t.size);
    ctx.moveTo(t.x, t.y); ctx.lineTo(t.x, t.y - 11 * t.size);
    ctx.moveTo(t.x + 5 * t.size, t.y); ctx.lineTo(t.x + 6 * t.size, t.y - 9 * t.size);
    ctx.stroke();
  }
}

function drawFlowers(ctx, world, cam, W, H) {
  for (const f of world.flowers) {
    if (!inView(cam, W, H, f.x, f.y, 20)) continue;
    ctx.fillStyle = ['#e8e06a', '#e87ab0', '#f5f5f5'][Math.floor(f.hue * 3) % 3];
    ctx.beginPath(); ctx.arc(f.x, f.y - 4, 3.4 * f.size, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f6b33';
    ctx.fillRect(f.x - 0.8, f.y - 4, 1.6, 5);
  }
}

function drawBushes(ctx, world) {
  for (const b of world.bushes) {
    if (b.hits <= 0) continue;
    const s = b.size;
    ctx.fillStyle = PAL.leafDark;
    ctx.beginPath(); ctx.arc(b.x, b.y - 6 * s, 20 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.leaf;
    ctx.beginPath(); ctx.arc(b.x - 8 * s, b.y - 2 * s, 14 * s, 0, Math.PI * 2); ctx.arc(b.x + 9 * s, b.y - 2 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    // Berries — fewer as the bush is picked.
    ctx.fillStyle = PAL.berry;
    const berries = Math.ceil((b.hits / b.maxHits) * 6);
    for (let i = 0; i < berries; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 12 * s, b.y - 6 * s + Math.sin(a) * 7 * s, 3.2 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawRocks(ctx, world) {
  for (const rk of world.rocks) {
    if (rk.hits <= 0) continue;
    const s = rk.size * (0.55 + 0.45 * (rk.hits / rk.maxHits));
    ctx.fillStyle = PAL.rockDark;
    ctx.beginPath(); ctx.ellipse(rk.x, rk.y + 4, 22 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.rock;
    ctx.beginPath(); ctx.ellipse(rk.x - 3, rk.y, 19 * s, 13 * s, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.ellipse(rk.x - 8, rk.y - 5, 7 * s, 4 * s, -0.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWalls(ctx, world) {
  for (const w of world.walls) {
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(w.x - w.w / 2, w.y - w.h / 2 - 14, w.w, w.h + 14);
    ctx.fillStyle = PAL.wood;
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(w.x - w.w / 2 + 3 + i * 15, w.y - w.h / 2 - 12, 11, w.h + 10);
    }
    ctx.fillStyle = '#5d4226';
    ctx.fillRect(w.x - w.w / 2, w.y - w.h / 2 - 16, w.w, 4);
  }
}

function drawCampfires(ctx, world, time) {
  for (const f of world.campfires) {
    // Stone ring.
    ctx.fillStyle = PAL.rockDark;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 12, 6, 0, Math.PI * 2); ctx.fill();
    }
    // Logs.
    ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(f.x - 12, f.y + 6); ctx.lineTo(f.x + 12, f.y - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f.x + 12, f.y + 6); ctx.lineTo(f.x - 12, f.y - 4); ctx.stroke();
    if (!f.lit) continue;
    const fl = 1 + Math.sin(time * 9 + f.x) * 0.16 + Math.sin(time * 23 + f.y) * 0.1;
    // Glow.
    const g = ctx.createRadialGradient(f.x, f.y - 8, 2, f.x, f.y - 8, 46 * fl);
    g.addColorStop(0, 'rgba(255,209,102,0.85)'); g.addColorStop(0.5, 'rgba(255,159,46,0.4)'); g.addColorStop(1, 'rgba(255,159,46,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(f.x, f.y - 8, 46 * fl, 0, Math.PI * 2); ctx.fill();
    // Flame tongues.
    ctx.fillStyle = PAL.ember;
    ctx.beginPath(); ctx.moveTo(f.x - 11, f.y + 4); ctx.quadraticCurveTo(f.x - 13, f.y - 18 * fl, f.x, f.y - 26 * fl); ctx.quadraticCurveTo(f.x + 13, f.y - 18 * fl, f.x + 11, f.y + 4); ctx.fill();
    ctx.fillStyle = PAL.fireCore;
    ctx.beginPath(); ctx.moveTo(f.x - 6, f.y + 4); ctx.quadraticCurveTo(f.x - 7, f.y - 10 * fl, f.x, f.y - 16 * fl); ctx.quadraticCurveTo(f.x + 7, f.y - 10 * fl, f.x + 6, f.y + 4); ctx.fill();
    // Rising embers.
    ctx.fillStyle = 'rgba(255,180,80,0.9)';
    for (let i = 0; i < 3; i++) {
      const p = ((time * 0.5 + i * 0.33 + f.x * 0.01) % 1);
      ctx.beginPath(); ctx.arc(f.x + Math.sin(time * 3 + i * 2) * 6, f.y - 10 - p * 34, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTrees(ctx, world, time) {
  for (const t of world.trees) {
    if (t.hits <= 0) {
      // Stump of a felled tree.
      ctx.fillStyle = PAL.trunk;
      ctx.beginPath(); ctx.ellipse(t.x, t.y, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath(); ctx.ellipse(t.x, t.y, 8, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    const s = t.size;
    const sway = Math.sin(time * 0.9 + t.sway) * 2.5;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(t.x + 6, t.y + 6, 26 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Trunk.
    ctx.fillStyle = PAL.trunk;
    ctx.fillRect(t.x - 5 * s, t.y - 22 * s, 10 * s, 26 * s);
    // Three-tier pine canopy.
    const tiers = [[0, -62, 34], [0, -44, 42], [0, -24, 48]];
    for (let i = 0; i < 3; i++) {
      const [dx, dy, r] = tiers[i];
      ctx.fillStyle = i === 0 ? PAL.leafLight : i === 1 ? PAL.leaf : PAL.leafDark;
      ctx.beginPath();
      ctx.moveTo(t.x + dx + sway * (i + 1) * 0.4 - r * s, t.y + dy * s + 14 * s);
      ctx.lineTo(t.x + dx + sway * (i + 1) * 0.4, t.y + (dy - 26) * s);
      ctx.lineTo(t.x + dx + sway * (i + 1) * 0.4 + r * s, t.y + dy * s + 14 * s);
      ctx.closePath(); ctx.fill();
    }
    // Chop marks as the tree is worked.
    if (t.hits < t.maxHits) {
      ctx.fillStyle = '#e8c88a';
      ctx.fillRect(t.x - 5 * s, t.y - 8 * s, 10 * s, 4 * s);
    }
  }
}

function drawWolves(ctx, wolves, time) {
  for (const w of wolves) {
    const bob = Math.sin(time * 10 + w.x) * 1.5;
    const flash = w.hurtFlash > 0;
    ctx.save();
    ctx.translate(w.x, w.y + bob);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 8 - bob, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    // Tail, body, head.
    ctx.fillStyle = flash ? '#ff8a8a' : PAL.wolfDark;
    ctx.beginPath(); ctx.moveTo(-18, -2); ctx.lineTo(-30, -8); ctx.lineTo(-28, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = flash ? '#ff8a8a' : PAL.wolf;
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
    const dir = w.state === 'hunt' || w.state === 'flee' ? Math.sign(w.vx || 1) : 1;
    ctx.beginPath(); ctx.arc(18 * dir, -6, 10, 0, Math.PI * 2); ctx.fill();
    // Ears.
    ctx.beginPath(); ctx.moveTo(12 * dir, -13); ctx.lineTo(15 * dir, -22); ctx.lineTo(19 * dir, -12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(20 * dir, -14); ctx.lineTo(24 * dir, -22); ctx.lineTo(27 * dir, -12); ctx.closePath(); ctx.fill();
    // Snout + glowing eyes.
    ctx.fillStyle = PAL.wolfDark;
    ctx.beginPath(); ctx.ellipse(26 * dir, -4, 7, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.wolfEye;
    ctx.beginPath(); ctx.arc(16 * dir, -8, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(22 * dir, -8, 2.2, 0, Math.PI * 2); ctx.fill();
    // Health bar when hurt.
    if (w.health < CONFIG.wolf.maxHealth) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(-18, -30, 36, 5);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(-17, -29, 34 * (w.health / CONFIG.wolf.maxHealth), 3);
    }
    ctx.restore();
  }
}

function drawPlayer(ctx, player, time, swingFx) {
  const bob = player.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 0.8;
  ctx.save();
  ctx.translate(player.x, player.y + bob * 0.4);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 14 - bob * 0.4, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Spear / stick in hand — swing arc.
  const armA = player.swing > 0 ? player.swingAngle : (player.facing > 0 ? 0.5 : Math.PI - 0.5);
  const reach = player.hasSpear ? 44 : 30;
  const hx = Math.cos(armA) * 14, hy = Math.sin(armA) * 10 - 2;
  if (player.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -4, reach + 12, armA - 0.9, armA + 0.9); ctx.stroke();
  }
  ctx.strokeStyle = player.hasSpear ? '#8a6b48' : '#a67c52'; ctx.lineWidth = player.hasSpear ? 4 : 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(armA) * reach, hy + Math.sin(armA) * reach); ctx.stroke();
  if (player.hasSpear) {
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath(); ctx.moveTo(hx + Math.cos(armA) * (reach + 10), hy + Math.sin(armA) * (reach + 10));
    ctx.lineTo(hx + Math.cos(armA + 0.35) * reach, hy + Math.sin(armA + 0.35) * reach);
    ctx.lineTo(hx + Math.cos(armA - 0.35) * reach, hy + Math.sin(armA - 0.35) * reach);
    ctx.closePath(); ctx.fill();
  }
  // Torch glow in the off hand.
  if (player.torchLit) {
    const tx = -player.facing * 16, ty = -2;
    const g = ctx.createRadialGradient(tx, ty, 2, tx, ty, 26);
    g.addColorStop(0, 'rgba(255,190,90,0.8)'); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.fireCore; ctx.beginPath(); ctx.arc(tx, ty - 4, 4 + Math.sin(time * 11) * 1, 0, Math.PI * 2); ctx.fill();
  }
  // Legs, body, head — a woodcutter in a blue shirt and green cap.
  const flash = player.hurtFlash > 0;
  ctx.fillStyle = flash ? '#ff6b6b' : PAL.pants;
  ctx.fillRect(-8, 6, 6, 10); ctx.fillRect(2, 6, 6, 10);
  ctx.fillStyle = flash ? '#ff6b6b' : PAL.shirt;
  ctx.beginPath(); ctx.roundRect(-11, -8, 22, 16, 6); ctx.fill();
  ctx.fillStyle = '#2c4a63';
  ctx.fillRect(-11, -2, 22, 4);
  ctx.fillStyle = flash ? '#ff9a9a' : PAL.skin;
  ctx.beginPath(); ctx.arc(0, -16, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f6b33';
  ctx.beginPath(); ctx.arc(0, -19, 10, Math.PI, 0); ctx.fill();
  ctx.fillRect(-10, -20, 20, 4);
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(-3.5, -16, 1.4, 0, Math.PI * 2); ctx.arc(3.5, -16, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPopups(ctx, popups) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.5));
    ctx.fillStyle = p.color || '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3;
    ctx.strokeText(p.text, p.x, p.y - (1 - p.life) * 0 + (1.2 - p.life) * 18);
    ctx.fillText(p.text, p.x, p.y + (1.2 - p.life) * 18);
  }
  ctx.globalAlpha = 1;
}

function drawStars(ctx, world, W, H, dark, time) {
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 7) * W, y = hash2(i, 13) * H * 0.7;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.5 + i));
    ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.55 * tw) * dark})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

function drawFireflies(ctx, world, cam, W, H, dark, time) {
  ctx.save();
  for (const f of world.fireflies) {
    const x = f.x + Math.sin(f.p) * 14 - cam.x, y = f.y + Math.cos(f.p * 0.8) * 10 - cam.y;
    if (x < 0 || x > W || y < 0 || y > H) continue;
    const a = (0.35 + 0.55 * Math.abs(Math.sin(f.p * 2))) * dark;
    ctx.fillStyle = `rgba(190,255,120,${a})`;
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function mixColor(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}
