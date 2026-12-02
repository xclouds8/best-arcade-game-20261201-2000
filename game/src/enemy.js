// Wraiths — the red threat. Three types, each telegraphed so a death always feels fair:
// chaser (steady hunt), dasher (flash, then a fast lunge), weaver (sine drift toward you).
// #FF0055 is reserved for the NEAREST wraith only — the one that can kill you next.
import { FIELD, PALETTE, WRAITH } from './config.js';
import { clamp, dist, range } from './random.js';

let nextId = 1;

export function spawnWraith(rng, type, wave, player) {
  // Spawn at an edge, never on top of the player.
  let x;
  let y;
  for (let tries = 0; tries < 12; tries += 1) {
    const edge = Math.floor(rng() * 4);
    if (edge === 0) {
      x = range(rng, 40, FIELD.width - 40);
      y = 40;
    } else if (edge === 1) {
      x = range(rng, 40, FIELD.width - 40);
      y = FIELD.height - 40;
    } else if (edge === 2) {
      x = 40;
      y = range(rng, 40, FIELD.height - 40);
    } else {
      x = FIELD.width - 40;
      y = range(rng, 40, FIELD.height - 40);
    }
    if (dist(x, y, player.x, player.y) > 280) break;
  }
  const spec = WRAITH[type];
  const id = nextId;
  nextId += 1;
  return {
    id,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: spec.radius,
    speed: spec.speed + (spec.speedPerWave || 0) * wave,
    state: 'hunt', // dasher: hunt -> telegraph -> lunge -> recover
    stateT: range(rng, 0.4, WRAITH.dasher.stalkSec),
    wobblePhase: rng() * Math.PI * 2,
    grazedAt: -99,
    angle: 0,
  };
}

export function updateWraith(w, player, dt, time) {
  const dx = player.x - w.x;
  const dy = player.y - w.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  const nx = dx / d;
  const ny = dy / d;

  if (w.type === 'chaser') {
    w.vx += nx * 420 * dt;
    w.vy += ny * 420 * dt;
    const s = Math.hypot(w.vx, w.vy);
    if (s > w.speed) {
      w.vx = (w.vx / s) * w.speed;
      w.vy = (w.vy / s) * w.speed;
    }
  } else if (w.type === 'weaver') {
    const wob = Math.sin(time * WRAITH.weaver.wobbleHz + w.wobblePhase) * WRAITH.weaver.wobbleAmp;
    w.vx = nx * w.speed + -ny * wob * 0.9;
    w.vy = ny * w.speed + nx * wob * 0.9;
  } else {
    // dasher state machine
    w.stateT -= dt;
    if (w.state === 'hunt') {
      w.vx = nx * w.speed;
      w.vy = ny * w.speed;
      if (w.stateT <= 0 && d < 420) {
        w.state = 'telegraph';
        w.stateT = WRAITH.dasher.telegraphSec;
        w.vx = 0;
        w.vy = 0;
      } else if (w.stateT <= 0) {
        w.stateT = WRAITH.dasher.stalkSec; // too far to lunge: keep stalking
      }
    } else if (w.state === 'telegraph') {
      w.vx = 0;
      w.vy = 0;
      if (w.stateT <= 0) {
        w.state = 'lunge';
        w.stateT = WRAITH.dasher.lungeSec;
        w.vx = nx * WRAITH.dasher.lungeSpeed;
        w.vy = ny * WRAITH.dasher.lungeSpeed;
      }
    } else if (w.state === 'lunge') {
      if (w.stateT <= 0) {
        w.state = 'recover';
        w.stateT = WRAITH.dasher.recoverSec;
        w.vx *= 0.1;
        w.vy *= 0.1;
      }
    } else {
      w.vx *= 1 - 3 * dt;
      w.vy *= 1 - 3 * dt;
      if (w.stateT <= 0) {
        w.state = 'hunt';
        w.stateT = WRAITH.dasher.stalkSec;
      }
    }
  }
  w.x = clamp(w.x + w.vx * dt, w.radius, FIELD.width - w.radius);
  w.y = clamp(w.y + w.vy * dt, w.radius, FIELD.height - w.radius);
  w.angle = Math.atan2(w.vy, w.vx);
}

// Draw a wraith: an angular specter — hooded kite body, jagged hem, horns, slanted
// angry eyes. Nothing round, so it never reads as a Pac-Man ghost. `nearest` gets
// the reserved lethal colour, a white outline and a glow; other wraiths stay a
// duller red so the threat pops.
export function drawWraith(ctx, w, nearest, variant, time) {
  const scale = variant === 'b' && nearest ? 1.6 : 1;
  const r = w.radius * scale;
  const flashing = w.type === 'dasher' && w.state === 'telegraph' && Math.floor(time * 14) % 2 === 0;

  if (nearest) {
    const glow = ctx.createRadialGradient(w.x, w.y, r * 0.3, w.x, w.y, r * 2.4);
    glow.addColorStop(0, 'rgba(255,0,85,0.4)');
    glow.addColorStop(1, 'rgba(255,0,85,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(w.x, w.y, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(w.x, w.y);
  // Hooded kite with a jagged hem and a top spike.
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.2);
  ctx.lineTo(r * 0.72, -r * 0.4);
  ctx.lineTo(r * 0.95, r * 0.2);
  ctx.lineTo(r * 0.55, r * 0.85);
  ctx.lineTo(r * 0.18, r * 0.55);
  ctx.lineTo(0, r * 1.05);
  ctx.lineTo(-r * 0.18, r * 0.55);
  ctx.lineTo(-r * 0.55, r * 0.85);
  ctx.lineTo(-r * 0.95, r * 0.2);
  ctx.lineTo(-r * 0.72, -r * 0.4);
  ctx.closePath();
  ctx.fillStyle = flashing ? '#FFFFFF' : nearest ? PALETTE.lethal : PALETTE.wraith;
  ctx.lineWidth = nearest ? 3 : 2;
  ctx.strokeStyle = nearest ? '#FFFFFF' : '#5E0A24';
  ctx.stroke();
  ctx.fill();
  // Horns.
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, -r * 0.55);
  ctx.lineTo(-r * 0.85, -r * 1.15);
  ctx.lineTo(-r * 0.15, -r * 0.8);
  ctx.closePath();
  ctx.moveTo(r * 0.52, -r * 0.55);
  ctx.lineTo(r * 0.85, -r * 1.15);
  ctx.lineTo(r * 0.15, -r * 0.8);
  ctx.closePath();
  ctx.fillStyle = flashing ? '#FFFFFF' : nearest ? PALETTE.lethal : PALETTE.wraithDark;
  ctx.fill();

  // Eyes: slanted angry slits that track the player.
  const ex = Math.cos(w.angle) * r * 0.15;
  const ey = Math.sin(w.angle) * r * 0.15;
  ctx.fillStyle = '#FFFFFF';
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * r * 0.34 + ex, -r * 0.18 + ey);
    ctx.rotate(side * 0.5);
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.07);
    ctx.lineTo(r * 0.2, -r * 0.07);
    ctx.lineTo(r * 0.14, r * 0.12);
    ctx.lineTo(-r * 0.14, r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#12060C';
    ctx.beginPath();
    ctx.arc(0, r * 0.03, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.restore();
  }

  // Dasher telegraph: white flash ring + exclamation.
  if (w.type === 'dasher' && w.state === 'telegraph') {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10 + Math.sin(time * 30) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.round(r * 0.9)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, -r - 18);
  }
  ctx.restore();
}

export function wraithLabel(type) {
  if (type === 'dasher') return 'DASHER';
  if (type === 'weaver') return 'WEAVER';
  return 'WRAITH';
}
