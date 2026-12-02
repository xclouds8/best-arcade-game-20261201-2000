// The player: a living flame. Its flame meter IS its life — it drains over time, embers
// feed it, hits burn it. Dash gives a burst of speed and a blink of invulnerability.
import { FIELD, FLAME, GRAZE, MULT_STEPS, PALETTE, PLAYER, clockNow, renderClock } from './config.js';
import { clamp } from './random.js';

export function createPlayer() {
  return {
    x: FIELD.width / 2,
    y: FIELD.height * 0.72,
    vx: 0,
    vy: 0,
    radius: PLAYER.radius,
    flame: FLAME.max,
    lives: FLAME.lives,
    facing: -Math.PI / 2,
    dashTime: 0,
    dashCooldown: 0,
    invuln: 0,
    dead: false,
    // Graze chain: consecutive near-misses without a hit.
    grazeChain: 0,
    grazeTimer: 0,
    trail: [],
  };
}

export function playerMult(p) {
  return MULT_STEPS[Math.min(p.grazeChain, MULT_STEPS.length - 1)];
}

// Start a dash in direction (dx, dy) — normalised. Returns true when the dash fired.
export function tryDash(p, dx, dy) {
  if (p.dead || p.dashCooldown > 0 || p.dashTime > 0) return false;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return false;
  p.dashTime = PLAYER.dashTime;
  p.dashCooldown = PLAYER.dashCooldown;
  p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
  p.vx = (dx / len) * PLAYER.dashSpeed;
  p.vy = (dy / len) * PLAYER.dashSpeed;
  p.facing = Math.atan2(dy, dx);
  return true;
}

export function updatePlayer(p, move, dt) {
  if (p.dead) return;
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.grazeTimer -= dt;
  if (p.grazeTimer <= 0) p.grazeChain = 0;

  if (p.dashTime > 0) {
    p.dashTime -= dt;
  } else if (move.x !== 0 || move.y !== 0) {
    p.vx += move.x * PLAYER.accel * dt;
    p.vy += move.y * PLAYER.accel * dt;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > PLAYER.speed) {
      p.vx = (p.vx / speed) * PLAYER.speed;
      p.vy = (p.vy / speed) * PLAYER.speed;
    }
    p.facing = Math.atan2(move.y, move.x);
  } else {
    const speed = Math.hypot(p.vx, p.vy);
    const dec = PLAYER.friction * dt;
    if (speed <= dec) {
      p.vx = 0;
      p.vy = 0;
    } else {
      p.vx -= (p.vx / speed) * dec;
      p.vy -= (p.vy / speed) * dec;
    }
  }
  p.x = clamp(p.x + p.vx * dt, p.radius, FIELD.width - p.radius);
  p.y = clamp(p.y + p.vy * dt, p.radius, FIELD.height - p.radius);

  // Ember trail while dashing — a frozen motion cue for stills and play alike.
  if (p.dashTime > 0) {
    p.trail.push({ x: p.x, y: p.y, life: 0.35 });
  }
  for (let i = p.trail.length - 1; i >= 0; i -= 1) {
    p.trail[i].life -= dt;
    if (p.trail[i].life <= 0) p.trail.splice(i, 1);
  }
}

// Draw the flame: a teardrop with a white-hot core, cyan body, and an aura that shrinks
// with the flame meter so the life bar is readable on the character itself.
export function drawPlayer(ctx, p, variant) {
  const flicker = renderClock.staged ? 1 : 1 + Math.sin(clockNow() / 90) * 0.04;
  const fuel = p.flame / FLAME.max;
  const auraR = p.radius * (1.5 + fuel * 0.9) * flicker;
  const blink = !renderClock.staged && p.invuln > 0 && Math.floor(clockNow() / 90) % 2 === 0;

  for (const t of p.trail) {
    ctx.globalAlpha = Math.max(0, t.life / 0.35) * 0.45;
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(t.x, t.y, p.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Aura: radial glow scaled by remaining flame.
  const glow = ctx.createRadialGradient(p.x, p.y, p.radius * 0.4, p.x, p.y, auraR);
  const auraColor = fuel < 0.3 ? '255,85,51' : '0,240,255';
  glow.addColorStop(0, `rgba(${auraColor},0.34)`);
  glow.addColorStop(1, `rgba(${auraColor},0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, auraR, 0, Math.PI * 2);
  ctx.fill();

  if (blink) return; // invulnerability blink: aura + trail stay, body hides.

  // Flame body: teardrop pointing along facing, drawn as two arcs + tip.
  const r = p.radius * flicker;
  const fx = Math.cos(p.facing);
  const fy = Math.sin(p.facing);
  const px = -fy;
  const py = fx;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.facing + Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.25);
  ctx.bezierCurveTo(r * 0.85, -r * 0.35, r * 0.8, r * 0.55, 0, r * 0.95);
  ctx.bezierCurveTo(-r * 0.8, r * 0.55, -r * 0.85, -r * 0.35, 0, -r * 1.25);
  ctx.closePath();
  ctx.fillStyle = PALETTE.player;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.fill();
  // White-hot core.
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.bezierCurveTo(r * 0.45, -r * 0.1, r * 0.42, r * 0.4, 0, r * 0.6);
  ctx.bezierCurveTo(-r * 0.42, r * 0.4, -r * 0.45, -r * 0.1, 0, -r * 0.55);
  ctx.closePath();
  ctx.fillStyle = PALETTE.playerCore;
  ctx.fill();
  ctx.restore();

  // Hitbox ring: a small white ring at the core marks the true hitbox, so a
  // graze reads as a graze — the flame body is bigger than the part that dies.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
  ctx.fill();

  // Low-flame warning ring.
  if (fuel < 0.3) {
    ctx.strokeStyle = PALETTE.flameLow;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  void px;
  void py;
  void variant;
}
