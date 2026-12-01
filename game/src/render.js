// Emberfall Isle — render.js (v2)
// Every pixel the game shows: the island, its palms/trees/rocks/bushes, the
// campfire's glow and embers, the wolves (and the alpha), the castaway with
// his axe and torch, the drifting clouds, the stars and moon, the day/night
// tint, the HUD and the menus. All art is drawn in code — no image, font or
// sound files are loaded.

import { CONFIG } from './config.js';
import { isNight, nightFactor, daylight } from './world.js';

const CYCLE_LEN = CONFIG.dayLength + CONFIG.nightLength;

const SAND = '#e8cf8f';
const SAND_DARK = '#d9b96e';
const GRASS = '#69a84f';
const GRASS_DARK = '#4e8a3c';
const WATER_DEEP = '#1d5c9e';
const WATER_SHALLOW = '#3f8fd2';

// Reused offscreen canvas for the night tint (sized to the current view).
let tintCanvas = null;

// Fixed star positions across the world (seeded once, so the night sky is stable).
const STARS = [];
for (let i = 0; i < 90; i++) {
  const a = (i * 2.39996) % (Math.PI * 2);
  const rr = 0.15 + ((i * 37) % 85) / 100;
  STARS.push({
    x: CONFIG.islandCX + Math.cos(a) * CONFIG.islandRX * rr * 1.25,
    y: CONFIG.islandCY + Math.sin(a) * CONFIG.islandRY * rr * 1.35,
    r: 0.8 + ((i * 13) % 10) / 10,
    tw: (i * 0.7) % (Math.PI * 2),
  });
}
// Fixed cloud anchors; they drift slowly with time. Kept inside the band the
// camera actually shows (world y 300..950) so they are visible in play.
const CLOUDS = [
  { x: 300, y: 320, s: 1.1 },
  { x: 900, y: 420, s: 0.8 },
  { x: 1350, y: 560, s: 1.3 },
  { x: 600, y: 760, s: 0.9 },
  { x: 1200, y: 880, s: 1.0 },
];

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
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(t.x, t.y + 14, t.size * 0.9, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trunk with a bark stripe.
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(t.x - 4, t.y - 6, 8, 22);
  ctx.fillStyle = '#5d3d22';
  ctx.fillRect(t.x - 1, t.y - 6, 2, 22);
  // Layered canopy: dark base, mid green, sunlit top.
  const cx = t.x + sway;
  const cy = t.y - 18;
  ctx.fillStyle = t.hits > 0 ? '#1e5c24' : '#8a6d4b';
  ctx.beginPath();
  ctx.arc(cx, cy + 6, t.size, 0, Math.PI * 2);
  ctx.arc(cx - t.size * 0.5, cy + 14, t.size * 0.62, 0, Math.PI * 2);
  ctx.arc(cx + t.size * 0.5, cy + 14, t.size * 0.62, 0, Math.PI * 2);
  ctx.fill();
  if (t.hits > 0) {
    ctx.fillStyle = '#2f7d32';
    ctx.beginPath();
    ctx.arc(cx - 4, cy, t.size * 0.82, 0, Math.PI * 2);
    ctx.arc(cx + t.size * 0.4, cy + 8, t.size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#43a047';
    ctx.beginPath();
    ctx.arc(cx - 8, cy - 8, t.size * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  if (t.hits > 0 && t.hits < t.maxHits) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${t.hits}/${t.maxHits}`, t.x, t.y - t.size - 16);
  }
}

function drawPalm(ctx, p, time) {
  const sway = Math.sin(time * 1.1 + p.x * 0.04) * 3;
  const topX = p.x + p.lean * 30 + sway;
  const topY = p.y - 52;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 12, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Curved trunk (segments).
  ctx.strokeStyle = '#8a6d3b';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + 10);
  ctx.quadraticCurveTo(p.x + p.lean * 14, p.y - 22, topX, topY);
  ctx.stroke();
  ctx.strokeStyle = '#6d4c2a';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const tt = i / 4;
    const qx = (1 - tt) * (1 - tt) * p.x + 2 * (1 - tt) * tt * (p.x + p.lean * 14) + tt * tt * topX;
    const qy = (1 - tt) * (1 - tt) * (p.y + 10) + 2 * (1 - tt) * tt * (p.y - 22) + tt * tt * topY;
    ctx.beginPath();
    ctx.moveTo(qx - 4, qy);
    ctx.lineTo(qx + 4, qy);
    ctx.stroke();
  }
  // Fronds — six arcs fanning out, drooping.
  ctx.strokeStyle = p.hits > 0 ? '#2e7d32' : '#8a6d4b';
  ctx.lineWidth = 5;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * 0.15 - (i / 5) * Math.PI * 0.7 + sway * 0.01;
    const ex = topX + Math.cos(a) * 34;
    const ey = topY + Math.sin(a) * 20 + 14;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(topX + Math.cos(a) * 22, topY + Math.sin(a) * 8, ex, ey);
    ctx.stroke();
  }
  // Coconuts while the palm still stands.
  if (p.hits > 0) {
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath();
    ctx.arc(topX - 6, topY + 6, 5, 0, Math.PI * 2);
    ctx.arc(topX + 6, topY + 7, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.hits > 0 && p.hits < p.maxHits) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${p.hits}/${p.maxHits}`, p.x, p.y - 62);
  }
}

function drawRock(ctx, r) {
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(r.x, r.y + r.size * 0.55, r.size * 1.05, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // A rounded boulder: grey body, sunlit top-left, shaded base.
  ctx.fillStyle = '#9aa5b1';
  ctx.beginPath();
  ctx.ellipse(r.x, r.y, r.size, r.size * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c3ccd4';
  ctx.beginPath();
  ctx.ellipse(r.x - r.size * 0.25, r.y - r.size * 0.3, r.size * 0.55, r.size * 0.38, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6c7a8d';
  ctx.beginPath();
  ctx.ellipse(r.x + r.size * 0.2, r.y + r.size * 0.35, r.size * 0.5, r.size * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  // A crack across the face.
  ctx.strokeStyle = '#5f6b7a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r.x - r.size * 0.3, r.y - r.size * 0.4);
  ctx.lineTo(r.x, r.y - r.size * 0.05);
  ctx.lineTo(r.x + r.size * 0.35, r.y + r.size * 0.25);
  ctx.stroke();
  if (r.hits > 0 && r.hits < r.maxHits) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${r.hits}/${r.maxHits}`, r.x, r.y - r.size - 10);
  }
}

function drawBush(ctx, b, time) {
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + b.size * 0.6, b.size, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = b.ready ? '#2e7d32' : '#7a9a5a';
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
  ctx.arc(b.x - b.size * 0.6, b.y + 4, b.size * 0.6, 0, Math.PI * 2);
  ctx.arc(b.x + b.size * 0.6, b.y + 4, b.size * 0.6, 0, Math.PI * 2);
  ctx.fill();
  if (b.ready) {
    ctx.fillStyle = '#43a047';
    ctx.beginPath();
    ctx.arc(b.x - 5, b.y - 5, b.size * 0.55, 0, Math.PI * 2);
    ctx.fill();
    // Berries that glint.
    const glint = 0.7 + Math.sin(time * 3 + b.x) * 0.3;
    ctx.fillStyle = `rgba(229, 57, 53, ${glint})`;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + time * 0.2;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * b.size * 0.55, b.y + Math.sin(a) * b.size * 0.45, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFire(ctx, f, time) {
  const big = !!f.big;
  const scale = big ? 1.5 : 1;
  // Stone ring.
  ctx.fillStyle = '#8d99ae';
  const ringN = big ? 9 : 7;
  for (let i = 0; i < ringN; i++) {
    const a = (i / ringN) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 22 * scale, f.y + Math.sin(a) * 12 * scale, 5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#6d4c41';
  ctx.lineWidth = 5 * scale;
  ctx.beginPath();
  ctx.moveTo(f.x - 12 * scale, f.y + 4);
  ctx.lineTo(f.x + 12 * scale, f.y - 4);
  ctx.moveTo(f.x - 12 * scale, f.y - 4);
  ctx.lineTo(f.x + 12 * scale, f.y + 4);
  ctx.stroke();
  if (!f.lit) {
    // Cold fire: a thin wisp of smoke and nothing else.
    ctx.strokeStyle = 'rgba(200,200,200,0.5)';
    ctx.lineWidth = 3;
    const wob = Math.sin(time * 2 + f.x) * 6;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y - 6);
    ctx.quadraticCurveTo(f.x + wob, f.y - 26, f.x - wob, f.y - 44);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OUT — press G near it with wood', f.x, f.y + 34);
    return;
  }
  // Flame, flickering, three layers.
  const flick = 1 + Math.sin(time * 9 + f.x) * 0.15 + Math.sin(time * 17) * 0.08;
  ctx.fillStyle = '#ff5722';
  ctx.beginPath();
  ctx.moveTo(f.x - 14 * scale, f.y);
  ctx.quadraticCurveTo(f.x - 10 * scale, f.y - 34 * flick * scale, f.x, f.y - 44 * flick * scale);
  ctx.quadraticCurveTo(f.x + 10 * scale, f.y - 34 * flick * scale, f.x + 14 * scale, f.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff7043';
  ctx.beginPath();
  ctx.moveTo(f.x - 11 * scale, f.y);
  ctx.quadraticCurveTo(f.x - 7 * scale, f.y - 26 * flick * scale, f.x, f.y - 34 * flick * scale);
  ctx.quadraticCurveTo(f.x + 7 * scale, f.y - 26 * flick * scale, f.x + 11 * scale, f.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffca28';
  ctx.beginPath();
  ctx.moveTo(f.x - 6 * scale, f.y);
  ctx.quadraticCurveTo(f.x - 3 * scale, f.y - 15 * flick * scale, f.x, f.y - 21 * flick * scale);
  ctx.quadraticCurveTo(f.x + 3 * scale, f.y - 15 * flick * scale, f.x + 6 * scale, f.y);
  ctx.closePath();
  ctx.fill();
  // Fuel gauge above the fire.
  const maxFuel = big ? CONFIG.bonfireMaxFuel : CONFIG.campfireMaxFuel;
  const frac = Math.max(0, f.fuel / maxFuel);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, f.x - 26, f.y - 58 * scale - 8, 52, 7, 3);
  ctx.fill();
  ctx.fillStyle = frac > 0.3 ? '#ff9800' : '#e53935';
  ctx.fillRect(f.x - 25, f.y - 58 * scale - 7, 50 * frac, 5);
}

function drawShelter(ctx, s, time, night) {
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + 18, 36, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Thatch roof with ridge lines.
  ctx.fillStyle = '#a1887f';
  ctx.beginPath();
  ctx.moveTo(s.x - 34, s.y + 16);
  ctx.lineTo(s.x, s.y - 30);
  ctx.lineTo(s.x + 34, s.y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    const y = s.y - 30 + i * 12;
    const half = 34 * (1 - i / 4);
    ctx.beginPath();
    ctx.moveTo(s.x - half, y);
    ctx.lineTo(s.x + half, y);
    ctx.stroke();
  }
  // Doorway — warm lamplight spills out at night.
  ctx.fillStyle = night > 0.4 ? '#ffca28' : '#5d4037';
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
  const alpha = !!w.alpha;
  const s = alpha ? 1.45 : 1; // the alpha is visibly bigger
  const runPhase = time * 10 + w.phase;
  const bob = Math.sin(runPhase) * 2;
  const legSwing = Math.sin(runPhase) * 5;
  const fur = alpha ? '#4a2c2c' : '#37474f';
  const furDark = alpha ? '#331d1d' : '#263238';
  // Legs — a simple two-frame run cycle.
  ctx.strokeStyle = furDark;
  ctx.lineWidth = 5 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w.x - 10 * s, w.y + 6 * s);
  ctx.lineTo(w.x - 12 * s + legSwing, w.y + 13 * s);
  ctx.moveTo(w.x + 10 * s, w.y + 6 * s);
  ctx.lineTo(w.x + 12 * s - legSwing, w.y + 13 * s);
  ctx.stroke();
  // Body.
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + bob, 22 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head + snout.
  ctx.beginPath();
  ctx.arc(w.x + 18 * s, w.y - 8 * s + bob, 10 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = furDark;
  ctx.beginPath();
  ctx.moveTo(w.x + 24 * s, w.y - 10 * s + bob);
  ctx.lineTo(w.x + 34 * s, w.y - 6 * s + bob);
  ctx.lineTo(w.x + 24 * s, w.y - 3 * s + bob);
  ctx.closePath();
  ctx.fill();
  // Ears (the alpha's are spikier).
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.moveTo(w.x + 12 * s, w.y - 14 * s + bob);
  ctx.lineTo(w.x + 16 * s, w.y - (alpha ? 28 : 24) * s + bob);
  ctx.lineTo(w.x + 20 * s, w.y - 14 * s + bob);
  ctx.closePath();
  ctx.fill();
  // Tail, raised when it chases.
  ctx.strokeStyle = fur;
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(w.x - 20 * s, w.y + bob);
  ctx.quadraticCurveTo(w.x - 30 * s, w.y - 8 * s + bob, w.x - 26 * s, w.y - 18 * s + bob);
  ctx.stroke();
  // Glowing eyes — red for the alpha, yellow for the pack.
  ctx.fillStyle = alpha ? '#ff1744' : '#ffeb3b';
  ctx.beginPath();
  ctx.arc(w.x + 20 * s, w.y - 10 * s + bob, 2.4 * s, 0, Math.PI * 2);
  ctx.arc(w.x + 14 * s, w.y - 10 * s + bob, 2.4 * s, 0, Math.PI * 2);
  ctx.fill();
  if (alpha) {
    ctx.fillStyle = '#ff8a80';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALPHA', w.x, w.y - 34 * s + bob);
  }
  const maxHp = alpha ? CONFIG.alphaHealth : CONFIG.wolfHealth;
  if (w.health < maxHp) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${w.health} HP`, w.x, w.y - (alpha ? 44 : 30) * s);
  }
}

function drawPlayer(ctx, p, time) {
  const moving = p.moving;
  const bob = moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1;
  const legSwing = moving ? Math.sin(time * 12) * 5 : 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 16, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x - 4, p.y + 12);
  ctx.lineTo(p.x - 4 + legSwing, p.y + 18);
  ctx.moveTo(p.x + 4, p.y + 12);
  ctx.lineTo(p.x + 4 - legSwing, p.y + 18);
  ctx.stroke();
  // Body — a castaway in a sun-faded orange shirt.
  ctx.fillStyle = '#ef6c00';
  roundRect(ctx, p.x - 11, p.y - 8 + bob, 22, 22, 8);
  ctx.fill();
  // Belt.
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(p.x - 11, p.y + 8 + bob, 22, 3);
  // Head.
  ctx.fillStyle = '#ffcc9e';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 16 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  // Straw hat — the castaway look.
  ctx.fillStyle = '#d9b96e';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 20 + bob, 14, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c19a4b';
  ctx.beginPath();
  ctx.arc(p.x, p.y - 21 + bob, 7, Math.PI, 0);
  ctx.fill();
  // Eyes look the way the player faces.
  ctx.fillStyle = '#222';
  ctx.fillRect(p.x + (p.facing > 0 ? 3 : -6), p.y - 18 + bob, 3, 3);
  // Axe in hand — it swings while gathering.
  const armX = p.x + 11 * p.facing;
  const armY = p.y - 2 + bob;
  const swing = p.swingT > 0 ? Math.sin((0.3 - p.swingT) / 0.3 * Math.PI) * -0.9 * p.facing : 0;
  ctx.save();
  ctx.translate(armX, armY);
  ctx.rotate(swing);
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(10 * p.facing, -14);
  ctx.stroke();
  ctx.fillStyle = '#b0bec5';
  ctx.beginPath();
  ctx.moveTo(10 * p.facing, -14);
  ctx.lineTo(10 * p.facing + 8 * p.facing, -10);
  ctx.lineTo(10 * p.facing, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Torch flame in the other hand at night.
  if (p.torch) {
    const tx = p.x - 11 * p.facing;
    const ty = p.y - 4 + bob;
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty + 6);
    ctx.lineTo(tx, ty - 6);
    ctx.stroke();
    const fl = 1 + Math.sin(time * 11 + p.x) * 0.2;
    ctx.fillStyle = '#ff9800';
    ctx.beginPath();
    ctx.arc(tx, ty - 10, 5 * fl, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffeb3b';
    ctx.beginPath();
    ctx.arc(tx, ty - 10, 2.5 * fl, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    const a = 1 - pt.life / pt.maxLife;
    if (pt.kind === 'ember') ctx.fillStyle = `rgba(255, ${140 + Math.floor(60 * a)}, 40, ${a})`;
    else if (pt.kind === 'leaf') ctx.fillStyle = `rgba(67, 160, 71, ${a})`;
    else if (pt.kind === 'chip') ctx.fillStyle = `rgba(150, 160, 170, ${a})`;
    else ctx.fillStyle = `rgba(255, 235, 120, ${a})`; // spark
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'ember' ? a + 0.3 : 1), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSky(ctx, world, cam, time, vw, vh) {
  const night = nightFactor(world);
  // Drifting clouds by day.
  if (night < 0.7) {
    ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - night)})`;
    for (const c of CLOUDS) {
      const cx = ((c.x + time * 6) % (CONFIG.worldWidth + 300)) - 150;
      const cy = c.y;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 26 * c.s, cy + 4, 30 * c.s, 11 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 28 * c.s, cy + 5, 26 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Stars and moon at night.
  if (night > 0.15) {
    for (const st of STARS) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.5 + st.tw));
      ctx.fillStyle = `rgba(255,255,255,${night * tw})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Moon, high over the island.
    const mx = CONFIG.islandCX + 420;
    const my = CONFIG.islandCY - 380;
    ctx.fillStyle = `rgba(255, 248, 220, ${night})`;
    ctx.beginPath();
    ctx.arc(mx, my, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(220, 210, 180, ${night * 0.8})`;
    ctx.beginPath();
    ctx.arc(mx - 8, my - 5, 6, 0, Math.PI * 2);
    ctx.arc(mx + 9, my + 8, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawIsland(ctx, world, cam, time) {
  const { islandCX, islandCY, islandRX, islandRY } = CONFIG;
  // Water: deep blue with a lighter shallows gradient near the shore.
  const water = ctx.createRadialGradient(islandCX, islandCY, islandRX * 0.7, islandCX, islandCY, islandRX * 2.1);
  water.addColorStop(0, WATER_SHALLOW);
  water.addColorStop(0.55, '#2b6cb0');
  water.addColorStop(1, WATER_DEEP);
  ctx.fillStyle = water;
  ctx.fillRect(cam.x - 40, cam.y - 40, CONFIG.viewWidth + 80, CONFIG.viewHeight + 80);
  // Sun glints on the water by day.
  if (nightFactor(world) < 0.5) {
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 12; i++) {
      const a = (i * 1.93) % (Math.PI * 2);
      const rr = 1.15 + ((i * 29) % 60) / 100;
      const x = islandCX + Math.cos(a) * islandRX * rr;
      const y = islandCY + Math.sin(a) * islandRY * rr;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7);
      ctx.fillRect(x, y, 14 * tw, 2);
    }
  }
  // Animated foam ring where the waves meet the sand.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const ph = (time * 0.25 + i / 3) % 1;
    const r = 1 + ph * 0.045;
    ctx.globalAlpha = 0.55 * (1 - ph);
    ctx.beginPath();
    ctx.ellipse(islandCX, islandCY, islandRX * r, islandRY * r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Sand, then grass.
  ctx.fillStyle = SAND;
  ctx.beginPath();
  ctx.ellipse(islandCX, islandCY, islandRX, islandRY, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shells and a starfish on the sand.
  ctx.fillStyle = '#fff8e1';
  for (let i = 0; i < 10; i++) {
    const a = (i * 2.11 + 0.4) % (Math.PI * 2);
    const rr = 0.88 + ((i * 17) % 10) / 100;
    const x = islandCX + Math.cos(a) * islandRX * rr;
    const y = islandCY + Math.sin(a) * islandRY * rr;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff8a65';
  const sx = islandCX + Math.cos(0.9) * islandRX * 0.93;
  const sy = islandCY + Math.sin(0.9) * islandRY * 0.93;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(sx + Math.cos(a) * 6, sy + Math.sin(a) * 6, 5, 2, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grass with two-tone patches.
  ctx.fillStyle = GRASS;
  ctx.beginPath();
  ctx.ellipse(islandCX, islandCY, islandRX - 34, islandRY - 30, 0, 0, Math.PI * 2);
  ctx.fill();
  // Soft two-tone patches (subtle, so they read as shading, not stains).
  ctx.fillStyle = 'rgba(77, 140, 60, 0.35)';
  for (let i = 0; i < 8; i++) {
    const a = (i * 1.37 + 0.3) % (Math.PI * 2);
    const rr = 0.3 + ((i * 23) % 55) / 100;
    ctx.beginPath();
    ctx.ellipse(
      islandCX + Math.cos(a) * (islandRX - 60) * rr,
      islandCY + Math.sin(a) * (islandRY - 55) * rr,
      90 + (i % 3) * 30, 50 + (i % 2) * 20, a, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  // Grass tufts, pebbles and wildflowers for texture.
  ctx.fillStyle = GRASS_DARK;
  for (let i = 0; i < 60; i++) {
    const a = (i * 2.399) % (Math.PI * 2);
    const rr = 0.25 + ((i * 37) % 70) / 100;
    const x = islandCX + Math.cos(a) * (islandRX - 60) * rr;
    const y = islandCY + Math.sin(a) * (islandRY - 55) * rr;
    ctx.fillRect(x, y, 5, 2);
  }
  const FLOWERS = ['#ff8a80', '#fff176', '#ce93d8', '#ffffff'];
  for (let i = 0; i < 16; i++) {
    const a = (i * 2.71 + 1.1) % (Math.PI * 2);
    const rr = 0.2 + ((i * 41) % 65) / 100;
    const x = islandCX + Math.cos(a) * (islandRX - 70) * rr;
    const y = islandCY + Math.sin(a) * (islandRY - 65) * rr;
    ctx.fillStyle = FLOWERS[i % FLOWERS.length];
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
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
  // Top-right: inventory (torch shows when carried).
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, W - 268, 12, 252, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`🪵 ${p.wood}   🪨 ${p.stone}   🫐 ${p.berries}${p.torch ? '   🔦' : ''}`, W - 256, 40);
  // Campfire fuel bar under the inventory while a fire exists.
  if (world.fires.length > 0) {
    const f = world.fires[0];
    const maxFuel = f.big ? CONFIG.bonfireMaxFuel : CONFIG.campfireMaxFuel;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, W - 268, 70, 252, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#37474f';
    ctx.fillRect(W - 258, 79, 160, 8);
    ctx.fillStyle = f.lit ? '#ff9800' : '#e53935';
    ctx.fillRect(W - 258, 79, 160 * Math.max(0, f.fuel / maxFuel), 8);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(f.lit ? (f.big ? '🔥 Bonfire' : '🔥 Fire') : '🔥 Fire OUT — G to relight', W - 92, 83);
  }
  // Objective line under the day bar.
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  let goal;
  if (world.fires.length === 0) {
    goal = 'Gather wood + stone, then press B to build a campfire before dark.';
  } else if (isNight(world) && world.fires.some((f) => !f.lit)) {
    goal = 'Your fire went out! Stand near it and press G with wood to relight it.';
  } else if (isNight(world)) {
    goal = `Night ${world.day} of ${CONFIG.winNights} — feed the fire (G), drive off wolves (X).`;
  } else if (world.shelters.length === 0) {
    goal = `Survive ${CONFIG.winNights} nights — shelter [N] heals you. Night ${world.day} of ${CONFIG.winNights}.`;
  } else {
    goal = `Survive the nights — ${CONFIG.winNights - world.stats.nightsSurvived} night(s) left.`;
  }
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
  ctx.fillText('WASD move · E gather · F eat · B campfire · N shelter · G feed fire · T torch · U bonfire · X attack · P pause', 16, 782);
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
}

// Gather cues live in WORLD space (drawn under the camera transform, before
// the HUD): the progress ring over the resource being worked, and the
// "hold E" prompt above the player when one is in reach.
function drawGatherCues(ctx, world) {
  const p = world.player;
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
    return;
  }
  const near = [...world.trees, ...world.palms, ...world.rocks, ...world.bushes].find(
    (r) => r.hits > 0 && (r.kind !== 'bush' || r.ready) && Math.hypot(r.x - p.x, r.y - p.y) < CONFIG.gatherRange,
  );
  if (near) {
    const verb = near.kind === 'tree' ? 'Chop tree' : near.kind === 'palm' ? 'Chop palm (+coconut)' : near.kind === 'rock' ? 'Mine rock' : 'Pick berries';
    const label = `${verb} — hold E`;
    ctx.font = 'bold 13px sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    roundRect(ctx, p.x - tw / 2 - 8, p.y - 58, tw + 16, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(label, p.x, p.y - 46);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10, 25, 47, 0.62)';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffca28';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBERFALL ISLE', CONFIG.viewWidth / 2, 170);
  ctx.fillStyle = '#fff';
  ctx.font = '26px sans-serif';
  ctx.fillText('Shipwrecked. One island. Three nights. Keep the fire alive.', CONFIG.viewWidth / 2, 220);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#ffe082';
  const lines = [
    'Gather wood, stone and berries by day. Hunger drains — eat berries (F).',
    'Build a campfire (B) before dark: its light holds the wolves back.',
    'Feed the fire with wood (G) or it dies — upgrade it to a bonfire (U).',
    'Craft a torch (T) to light your steps. Build a shelter (N) to rest and heal.',
    'On the third night the ALPHA leads the pack. Survive 3 nights to be rescued.',
    '',
    'WASD / arrows — move    E — gather    F — eat    B — campfire    N — shelter',
    'G — feed fire    T — torch    U — bonfire    X or click — drive off a wolf    P — pause',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CONFIG.viewWidth / 2, 292 + i * 30));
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
  // Sky after the island: clouds drift over the island, stars and moon over
  // the whole scene (the night tint dims them later).
  drawSky(ctx, world, cam, time, vw, vh);
  // Draw order: shelters, fires, resources, wolves, player (painter's algorithm by y).
  const drawables = [];
  const night = nightFactor(world);
  for (const s of world.shelters) drawables.push({ y: s.y, fn: () => drawShelter(ctx, s, time, night) });
  for (const f of world.fires) drawables.push({ y: f.y, fn: () => drawFire(ctx, f, time) });
  for (const t of world.trees) drawables.push({ y: t.y, fn: () => drawTree(ctx, t, time) });
  for (const pa of world.palms) drawables.push({ y: pa.y, fn: () => drawPalm(ctx, pa, time) });
  for (const r of world.rocks) drawables.push({ y: r.y, fn: () => drawRock(ctx, r) });
  for (const b of world.bushes) drawables.push({ y: b.y, fn: () => drawBush(ctx, b, time) });
  for (const w of world.wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, w, time) });
  drawables.push({ y: p.y, fn: () => drawPlayer(ctx, p, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  drawParticles(ctx, world);
  drawGatherCues(ctx, world);
  // Campfire glow, drawn over the world but under the night tint's edge.
  for (const f of world.fires) {
    if (!f.lit) continue;
    const radius = f.big ? CONFIG.bonfireLightRadius : CONFIG.campfireLightRadius;
    const glow = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, radius);
    glow.addColorStop(0, 'rgba(255, 180, 60, 0.28)');
    glow.addColorStop(1, 'rgba(255, 140, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(f.x, f.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Night tint: dark blue over everything, cut out around each campfire and
  // the torch. The tint is composed on an offscreen canvas first: punching
  // the holes with destination-out on the main canvas would erase the world.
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
    // Warm dusk glow at the day/night edges.
    const d = daylight(world);
    if (!isNight(world) && d > 0.85) {
      tctx.fillStyle = `rgba(255, 120, 40, ${0.14 * ((d - 0.85) / 0.15)})`;
      tctx.fillRect(0, 0, vw, vh);
    }
    tctx.globalCompositeOperation = 'destination-out';
    const punchHole = (x, y, radius) => {
      const hole = tctx.createRadialGradient(x - camX, y - camY, 20, x - camX, y - camY, radius);
      hole.addColorStop(0, 'rgba(0,0,0,1)');
      hole.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      hole.addColorStop(1, 'rgba(0,0,0,0)');
      tctx.fillStyle = hole;
      tctx.beginPath();
      tctx.arc(x - camX, y - camY, radius, 0, Math.PI * 2);
      tctx.fill();
    };
    for (const f of world.fires) {
      if (!f.lit) continue;
      punchHole(f.x, f.y, f.big ? CONFIG.bonfireLightRadius : CONFIG.campfireLightRadius);
    }
    if (p.torch) punchHole(p.x, p.y, CONFIG.torchLightRadius);
    ctx.drawImage(tintCanvas, camX, camY, vw, vh);
    // Re-glow the fires on top of the tint so the flame stays bright.
    for (const f of world.fires) {
      if (!f.lit) continue;
      const radius = f.big ? CONFIG.bonfireLightRadius : CONFIG.campfireLightRadius;
      const glow = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, radius * 0.8);
      glow.addColorStop(0, 'rgba(255, 190, 80, 0.30)');
      glow.addColorStop(1, 'rgba(255, 140, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(f.x, f.y, radius * 0.8, 0, Math.PI * 2);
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
