// Emberfall Isle — render.js
// Every pixel the game shows: the island, its trees/rocks/bushes, the campfire's
// glow, the wolves, the castaway, the day/night tint, the HUD and the menus.
// All art is drawn in code — no image, font or sound files are loaded.

import { CONFIG } from './config.js';
import { isNight, nightFactor } from './world.js';

const CYCLE_LEN = CONFIG.dayLength + CONFIG.nightLength;

const SAND = '#e8cf8f';
const SAND_DARK = '#d9b96e';
const GRASS = '#69a84f';
const GRASS_DARK = '#4e8a3c';
const WATER = '#2b6cb0';

// Reused offscreen canvas for the night tint (sized to the current view).
let tintCanvas = null;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 1.3 + t.x * 0.05) * 2;
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(t.x - 4, t.y - 6, 8, 22);
  ctx.fillStyle = t.hits > 0 ? '#2f7d32' : '#8a6d4b';
  ctx.beginPath();
  ctx.arc(t.x + sway, t.y - 18, t.size, 0, Math.PI * 2);
  ctx.arc(t.x - t.size * 0.5 + sway, t.y - 4, t.size * 0.62, 0, Math.PI * 2);
  ctx.arc(t.x + t.size * 0.5 + sway, t.y - 4, t.size * 0.62, 0, Math.PI * 2);
  ctx.fill();
  if (t.hits > 0 && t.hits < t.maxHits) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${t.hits}/${t.maxHits}`, t.x, t.y - t.size - 12);
  }
}

function drawRock(ctx, r) {
  ctx.fillStyle = '#8d99ae';
  ctx.beginPath();
  ctx.moveTo(r.x - r.size, r.y + r.size * 0.5);
  ctx.lineTo(r.x - r.size * 0.4, r.y - r.size * 0.8);
  ctx.lineTo(r.x + r.size * 0.6, r.y - r.size * 0.7);
  ctx.lineTo(r.x + r.size, r.y + r.size * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6c7a8d';
  ctx.beginPath();
  ctx.moveTo(r.x - r.size * 0.4, r.y - r.size * 0.8);
  ctx.lineTo(r.x + r.size * 0.6, r.y - r.size * 0.7);
  ctx.lineTo(r.x + r.size * 0.2, r.y + r.size * 0.1);
  ctx.closePath();
  ctx.fill();
  if (r.hits > 0 && r.hits < r.maxHits) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${r.hits}/${r.maxHits}`, r.x, r.y - r.size - 10);
  }
}

function drawBush(ctx, b, time) {
  ctx.fillStyle = b.ready ? '#3e8e41' : '#7a9a5a';
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
  ctx.arc(b.x - b.size * 0.6, b.y + 4, b.size * 0.6, 0, Math.PI * 2);
  ctx.arc(b.x + b.size * 0.6, b.y + 4, b.size * 0.6, 0, Math.PI * 2);
  ctx.fill();
  if (b.ready) {
    ctx.fillStyle = '#e53935';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + time * 0.2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * b.size * 0.55, b.y + Math.sin(a) * b.size * 0.45, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFire(ctx, f, time) {
  // Stone ring.
  ctx.fillStyle = '#8d99ae';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 22, f.y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#6d4c41';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(f.x - 12, f.y + 4);
  ctx.lineTo(f.x + 12, f.y - 4);
  ctx.moveTo(f.x - 12, f.y - 4);
  ctx.lineTo(f.x + 12, f.y + 4);
  ctx.stroke();
  // Flame, flickering.
  const flick = 1 + Math.sin(time * 9 + f.x) * 0.15 + Math.sin(time * 17) * 0.08;
  ctx.fillStyle = '#ff7043';
  ctx.beginPath();
  ctx.moveTo(f.x - 12, f.y);
  ctx.quadraticCurveTo(f.x - 8, f.y - 30 * flick, f.x, f.y - 38 * flick);
  ctx.quadraticCurveTo(f.x + 8, f.y - 30 * flick, f.x + 12, f.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffca28';
  ctx.beginPath();
  ctx.moveTo(f.x - 7, f.y);
  ctx.quadraticCurveTo(f.x - 4, f.y - 18 * flick, f.x, f.y - 24 * flick);
  ctx.quadraticCurveTo(f.x + 4, f.y - 18 * flick, f.x + 7, f.y);
  ctx.closePath();
  ctx.fill();
}

function drawShelter(ctx, s) {
  ctx.fillStyle = '#8d6e63';
  ctx.beginPath();
  ctx.moveTo(s.x - 34, s.y + 16);
  ctx.lineTo(s.x, s.y - 30);
  ctx.lineTo(s.x + 34, s.y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d4037';
  ctx.beginPath();
  ctx.moveTo(s.x - 12, s.y + 16);
  ctx.lineTo(s.x, s.y - 8);
  ctx.lineTo(s.x + 12, s.y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4e342e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 30);
  ctx.lineTo(s.x, s.y + 16);
  ctx.stroke();
}

function drawWolf(ctx, w, time) {
  const bob = Math.sin(time * 8 + w.phase) * 2;
  ctx.fillStyle = '#37474f';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + bob, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w.x + 18, w.y - 8 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.moveTo(w.x + 12, w.y - 14 + bob);
  ctx.lineTo(w.x + 16, w.y - 24 + bob);
  ctx.lineTo(w.x + 20, w.y - 14 + bob);
  ctx.closePath();
  ctx.fill();
  // Tail.
  ctx.strokeStyle = '#37474f';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(w.x - 20, w.y + bob);
  ctx.quadraticCurveTo(w.x - 30, w.y - 8 + bob, w.x - 26, w.y - 16 + bob);
  ctx.stroke();
  // Glowing eyes — the threat you spot first at night.
  ctx.fillStyle = '#ffeb3b';
  ctx.beginPath();
  ctx.arc(w.x + 20, w.y - 10 + bob, 2.2, 0, Math.PI * 2);
  ctx.arc(w.x + 14, w.y - 10 + bob, 2.2, 0, Math.PI * 2);
  ctx.fill();
  if (w.health < 2) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${w.health} HP`, w.x, w.y - 30);
  }
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 16, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body — a castaway in a sun-faded orange shirt.
  ctx.fillStyle = '#ef6c00';
  roundRect(ctx, p.x - 11, p.y - 6 + bob, 22, 24, 8);
  ctx.fill();
  // Head.
  ctx.fillStyle = '#ffcc9e';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 14 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  // Hair.
  ctx.fillStyle = '#4e342e';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 17 + bob, 10, Math.PI, Math.PI * 2);
  ctx.fill();
  // Direction tick.
  ctx.fillStyle = '#fff';
  ctx.fillRect(p.x + (p.facing > 0 ? 6 : -9), p.y - 16 + bob, 3, 3);
}

function drawIsland(ctx, world, cam, time) {
  const { islandCX, islandCY, islandRX, islandRY } = CONFIG;
  // Water with slow moving wave rings.
  ctx.fillStyle = WATER;
  ctx.fillRect(cam.x - 40, cam.y - 40, CONFIG.viewWidth + 80, CONFIG.viewHeight + 80);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const r = 1 + ((time * 0.03 + i * 0.2) % 1) * 0.35;
    ctx.beginPath();
    ctx.ellipse(islandCX, islandCY, islandRX * r, islandRY * r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Sand, then grass.
  ctx.fillStyle = SAND;
  ctx.beginPath();
  ctx.ellipse(islandCX, islandCY, islandRX, islandRY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GRASS;
  ctx.beginPath();
  ctx.ellipse(islandCX, islandCY, islandRX - 34, islandRY - 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // Grass tufts and pebbles for texture.
  ctx.fillStyle = GRASS_DARK;
  for (let i = 0; i < 40; i++) {
    const a = (i * 2.399) % (Math.PI * 2);
    const rr = 0.25 + ((i * 37) % 70) / 100;
    const x = islandCX + Math.cos(a) * (islandRX - 60) * rr;
    const y = islandCY + Math.sin(a) * (islandRY - 55) * rr;
    ctx.fillRect(x, y, 5, 2);
  }
  ctx.fillStyle = SAND_DARK;
  for (let i = 0; i < 24; i++) {
    const a = (i * 1.71 + 0.6) % (Math.PI * 2);
    const rr = 0.8 + ((i * 13) % 18) / 100;
    const x = islandCX + Math.cos(a) * (islandRX - 18) * rr;
    const y = islandCY + Math.sin(a) * (islandRY - 16) * rr;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// HUD button rects, recomputed each frame so clicks can be hit-tested.
export function hudButtons() {
  return [
    { id: 'eat', x: 1030, y: 706, w: 110, h: 44, label: 'Eat [F]' },
    { id: 'fire', x: 1150, y: 706, w: 120, h: 44, label: 'Fire [B]' },
  ];
}

function drawHUD(ctx, world) {
  const p = world.player;
  const W = CONFIG.viewWidth;
  // Top-left: health + hunger.
  bar(ctx, 16, 16, 220, 20, p.health / CONFIG.maxHealth, p.health > 30 ? '#43a047' : '#e53935', `❤ ${Math.ceil(p.health)}`);
  bar(ctx, 16, 44, 220, 20, p.hunger / CONFIG.maxHunger, '#fb8c00', `🍖 ${Math.ceil(p.hunger)}`);
  // Top-center: day + time-of-day bar with a sun/moon marker.
  const cx = W / 2 - 160;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, cx - 4, 12, 328, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = isNight(world) ? `🌙 Night ${world.day}` : `☀️ Day ${world.day}`;
  ctx.fillText(label, W / 2, 28);
  ctx.fillStyle = '#37474f';
  ctx.fillRect(cx + 8, 46, 304, 8);
  const frac = world.cycleT / CYCLE_LEN;
  const grad = ctx.createLinearGradient(cx + 8, 0, cx + 312, 0);
  grad.addColorStop(0, '#ffca28');
  grad.addColorStop(CONFIG.dayLength / CYCLE_LEN, '#ff9800');
  grad.addColorStop(1, '#1a237e');
  ctx.fillStyle = grad;
  ctx.fillRect(cx + 8, 46, 304 * frac, 8);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx + 8 + 304 * frac, 50, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isNight(world) ? '#ffeb3b' : '#ff9800';
  ctx.beginPath();
  ctx.arc(cx + 8 + 304 * frac, 50, 4, 0, Math.PI * 2);
  ctx.fill();
  // Top-right: inventory.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, W - 268, 12, 252, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`🪵 ${p.wood}   🪨 ${p.stone}   🫐 ${p.berries}`, W - 256, 40);
  // Objective line under the day bar.
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  const goal = world.fires.length === 0
    ? 'Gather wood + stone, then press B to build a campfire before dark.'
    : world.shelters.length === 0
      ? `Survive ${CONFIG.winNights} nights — shelter [N] heals you. Night ${world.day} of ${CONFIG.winNights}.`
      : `Survive the nights — ${CONFIG.winNights - world.stats.nightsSurvived} night(s) left.`;
  ctx.fillText(goal, W / 2, 84);
  // Message toast.
  if (world.messageT > 0 && world.message) {
    ctx.font = 'bold 16px sans-serif';
    const tw = ctx.measureText(world.message).width;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, W / 2 - tw / 2 - 12, 104, tw + 24, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(world.message, W / 2, 120);
  }
  // Bottom-left: controls hint.
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('WASD move · E gather · F eat · B campfire · N shelter · X attack wolf · P pause', 16, 782);
  // Bottom-right: clickable buttons.
  for (const b of hudButtons()) {
    const enabled = b.id === 'eat' ? p.berries > 0 : (p.wood >= CONFIG.campfireCost.wood && p.stone >= CONFIG.campfireCost.stone);
    ctx.fillStyle = enabled ? 'rgba(255,152,0,0.9)' : 'rgba(0,0,0,0.5)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  // Gather progress ring over the target.
  if (world.gather) {
    const t = world.gather.target;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(t.x, t.y - 8, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * world.gather.progress);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('…', t.x, t.y - 40);
  }
  // "Press E" prompt when standing by a resource.
  if (!world.gather) {
    const p2 = world.player;
    const near = [...world.trees, ...world.rocks, ...world.bushes].find(
      (r) => r.hits > 0 && (r.kind !== 'bush' || r.ready) && Math.hypot(r.x - p2.x, r.y - p2.y) < CONFIG.gatherRange,
    );
    if (near) {
      const verb = near.kind === 'tree' ? 'Chop tree' : near.kind === 'rock' ? 'Mine rock' : 'Pick berries';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      const label = `${verb} — hold E`;
      const tw = ctx.measureText(label).width;
      roundRect(ctx, p2.x - tw / 2 - 8, p2.y - 58, tw + 16, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, p2.x, p2.y - 46);
    }
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10, 25, 47, 0.72)';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffca28';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBERFALL ISLE', CONFIG.viewWidth / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = '26px sans-serif';
  ctx.fillText('Shipwrecked. One island. Three nights. Keep the fire alive.', CONFIG.viewWidth / 2, 240);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#ffe082';
  const lines = [
    'Gather wood, stone and berries by day. Hunger drains — eat berries (F).',
    'Build a campfire (B) before dark: its light holds the wolves back.',
    'Build a shelter (N) to rest and heal. Survive 3 nights to be rescued.',
    '',
    'WASD / arrows — move    E — gather    F — eat    B — campfire    N — shelter',
    'X or click — drive off a wolf    P — pause    R — restart',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CONFIG.viewWidth / 2, 320 + i * 32));
  ctx.fillStyle = '#ff9800';
  roundRect(ctx, CONFIG.viewWidth / 2 - 170, 540, 340, 56, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('▶  Press Enter or click to start', CONFIG.viewWidth / 2, 576);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '14px sans-serif';
  ctx.fillText('An original survival game — no network, no downloads, just the island.', CONFIG.viewWidth / 2, 660);
}

function drawEnd(ctx, world) {
  const won = world.result === 'won';
  ctx.fillStyle = won ? 'rgba(27, 94, 32, 0.78)' : 'rgba(60, 10, 10, 0.78)';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText(won ? '🏝️  RESCUED!' : '💀  THE ISLE CLAIMS YOU', CONFIG.viewWidth / 2, 220);
  ctx.font = '22px sans-serif';
  ctx.fillText(world.resultReason, CONFIG.viewWidth / 2, 280);
  ctx.font = '18px sans-serif';
  const s = world.stats;
  ctx.fillText(
    `Nights survived: ${s.nightsSurvived}   •   Resources gathered: ${s.gathered}   •   Built: ${s.built}   •   Wolves driven off: ${s.wolvesDrivenOff}`,
    CONFIG.viewWidth / 2, 340,
  );
  ctx.fillStyle = '#ff9800';
  roundRect(ctx, CONFIG.viewWidth / 2 - 150, 400, 300, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Press R to play again', CONFIG.viewWidth / 2, 433);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⏸  PAUSED', CONFIG.viewWidth / 2, 380);
  ctx.font = '20px sans-serif';
  ctx.fillText('P to resume · R to restart', CONFIG.viewWidth / 2, 430);
}

// Renders one frame. `mode` is 'title' | 'playing' | 'paused' | 'over'.
// `zoom` lets a screenshot preset frame the HUD up close.
export function render(ctx, world, mode, time, zoom = 1) {
  const W = CONFIG.viewWidth;
  const H = CONFIG.viewHeight;
  const p = world.player;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // Camera follows the player, clamped to the world.
  const vw = W / zoom;
  const vh = H / zoom;
  const camX = Math.max(0, Math.min(CONFIG.worldWidth - vw, p.x - vw / 2));
  const camY = Math.max(0, Math.min(CONFIG.worldHeight - vh, p.y - vh / 2));
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX - vw / 2, -camY - vh / 2);
  const cam = { x: camX, y: camY };
  drawIsland(ctx, world, cam, time);
  // Draw order: shelters, fires, resources, wolves, player (painter's algorithm by y).
  const drawables = [];
  for (const s of world.shelters) drawables.push({ y: s.y, fn: () => drawShelter(ctx, s) });
  for (const f of world.fires) drawables.push({ y: f.y, fn: () => drawFire(ctx, f, time) });
  for (const t of world.trees) drawables.push({ y: t.y, fn: () => drawTree(ctx, t, time) });
  for (const r of world.rocks) drawables.push({ y: r.y, fn: () => drawRock(ctx, r) });
  for (const b of world.bushes) drawables.push({ y: b.y, fn: () => drawBush(ctx, b, time) });
  for (const w of world.wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, w, time) });
  drawables.push({ y: p.y, fn: () => drawPlayer(ctx, p, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // Campfire glow, drawn over the world but under the night tint's edge.
  for (const f of world.fires) {
    const glow = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, CONFIG.campfireLightRadius);
    glow.addColorStop(0, 'rgba(255, 180, 60, 0.28)');
    glow.addColorStop(1, 'rgba(255, 140, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(f.x, f.y, CONFIG.campfireLightRadius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Night tint: dark blue over everything, cut out around each campfire.
  // The tint is composed on an offscreen canvas first: punching the holes
  // with destination-out on the main canvas would erase the world beneath.
  const night = nightFactor(world);
  if (night > 0.01) {
    if (!tintCanvas || tintCanvas.width !== Math.ceil(vw) || tintCanvas.height !== Math.ceil(vh)) {
      tintCanvas = document.createElement('canvas');
      tintCanvas.width = Math.ceil(vw);
      tintCanvas.height = Math.ceil(vh);
    }
    const tctx = tintCanvas.getContext('2d');
    tctx.globalCompositeOperation = 'source-over';
    tctx.clearRect(0, 0, vw, vh);
    tctx.fillStyle = `rgba(8, 16, 54, ${0.55 * night})`;
    tctx.fillRect(0, 0, vw, vh);
    tctx.globalCompositeOperation = 'destination-out';
    for (const f of world.fires) {
      const hole = tctx.createRadialGradient(f.x - camX, f.y - camY, 20, f.x - camX, f.y - camY, CONFIG.campfireLightRadius);
      hole.addColorStop(0, 'rgba(0,0,0,1)');
      hole.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      hole.addColorStop(1, 'rgba(0,0,0,0)');
      tctx.fillStyle = hole;
      tctx.beginPath();
      tctx.arc(f.x - camX, f.y - camY, CONFIG.campfireLightRadius, 0, Math.PI * 2);
      tctx.fill();
    }
    ctx.drawImage(tintCanvas, camX, camY, vw, vh);
    // Re-glow the fires on top of the tint so the flame stays bright.
    for (const f of world.fires) {
      const glow = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, CONFIG.campfireLightRadius * 0.8);
      glow.addColorStop(0, 'rgba(255, 190, 80, 0.30)');
      glow.addColorStop(1, 'rgba(255, 140, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(f.x, f.y, CONFIG.campfireLightRadius * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  // HUD and overlays are screen-space, never tinted.
  if (mode !== 'title') drawHUD(ctx, world);
  if (mode === 'title') drawTitle(ctx, world);
  if (mode === 'paused') drawPaused(ctx);
  if (mode === 'over') drawEnd(ctx, world);
}
