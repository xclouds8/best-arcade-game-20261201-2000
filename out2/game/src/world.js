// World: everything that exists in the arena and how it changes — embers, wraiths,
// particles, waves, collisions, graze detection, and the death that ends a run.
// Fixed-step only: main.js and shots.js both drive it with STEP so a seed replays.
import { EMBER, FIELD, FLAME, GRAZE, PALETTE, STEP, WAVE, WRAITH } from './config.js';
import { makeRng, clamp, dist, range } from './random.js';
import { createPlayer, playerMult, tryDash, updatePlayer } from './player.js';
import { drawWraith, spawnWraith, updateWraith, wraithLabel } from './enemy.js';
import { addFloater, createScore, emberPoints, isRisky, updateFloaters } from './score.js';
import { sfx } from './audio.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_GRAZE = 2;
export const EVENT_PICKUP = 4;
export const EVENT_WAVE = 8;
export const EVENT_OVER = 16;

export function createWorld(seed = 1) {
  const rng = makeRng(seed);
  const world = {
    seed,
    rng,
    time: 0,
    player: createPlayer(),
    score: createScore(),
    embers: [],
    wraiths: [],
    particles: [],
    wave: 1,
    waveT: 0,
    over: false,
    deathCause: '',
    killer: null,
    killerType: '',
    freezeT: 0,
    lastGrazeAt: -99,
    grazeFlash: 0,
    waveBanner: 0,
    stars: [],
  };
  for (let i = 0; i < 90; i += 1) {
    world.stars.push({ x: rng() * FIELD.width, y: rng() * FIELD.height, r: range(rng, 0.6, 1.8), a: range(rng, 0.15, 0.6) });
  }
  return world;
}

function spawnEmber(world, lowerBias = false) {
  const { rng } = world;
  let x;
  let y;
  for (let tries = 0; tries < 10; tries += 1) {
    x = range(rng, 50, FIELD.width - 50);
    y = lowerBias ? range(rng, FIELD.height * 0.45, FIELD.height - 60) : range(rng, 90, FIELD.height - 60);
    if (dist(x, y, world.player.x, world.player.y) > 90) break;
  }
  world.embers.push({ x, y, r: EMBER.radius, pulse: rng() * Math.PI * 2, born: world.time });
}

function wraithsForWave(wave) {
  return Math.min(WAVE.baseWraiths + wave, WAVE.maxWraiths);
}

function typesForWave(wave) {
  const types = ['chaser'];
  if (wave >= 3) types.push('dasher');
  if (wave >= 5) types.push('weaver');
  return types;
}

function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const s = range(world.rng, speed * 0.3, speed);
    world.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: range(world.rng, 0.3, 0.7), color, r: range(world.rng, 2, 4.5) });
  }
}

export function resetWorld(world, seed = 1, lowerBias = false) {
  const fresh = createWorld(seed);
  Object.assign(world, fresh);
  for (let i = 0; i < EMBER.targetCount; i += 1) spawnEmber(world, lowerBias);
  for (let i = 0; i < wraithsForWave(1); i += 1) {
    world.wraiths.push(spawnWraith(world.rng, 'chaser', 1, world.player));
  }
  world.waveBanner = 2;
}

function applyHit(world, wraith) {
  const p = world.player;
  if (p.invuln > 0 || p.dead) return EVENT_NONE;
  p.lives -= 1;
  p.flame = Math.max(0, p.flame - FLAME.hitFuelCost);
  p.grazeChain = 0;
  p.invuln = 1.5;
  world.killer = wraith;
  world.killerType = wraith ? wraith.type : '';
  burst(world, p.x, p.y, '#FF2E63', 26, 320);
  sfx.hit();
  if (p.lives <= 0 || p.flame <= 0) {
    return killPlayer(world, wraith ? `STRUCK BY ${wraithLabel(wraith.type)}` : 'FLAME BURNED OUT');
  }
  addFloater(world.score, p.x, p.y - 44, '-1 FLAME', '#FF5533', 24);
  return EVENT_HIT;
}

function killPlayer(world, cause) {
  const p = world.player;
  p.dead = true;
  world.over = true;
  world.deathCause = cause;
  world.freezeT = 0.2;
  burst(world, p.x, p.y, '#00F0FF', 40, 420);
  burst(world, p.x, p.y, '#FFE600', 20, 260);
  sfx.death();
  return EVENT_OVER;
}

// One fixed step. `move` is a normalised {x,y}; `dash` is a normalised direction or null.
// Returns an event bitmask. When frozen (death freeze-frame) the world holds still.
export function stepWorld(world, move, dash, dt = STEP, quiet = false) {
  if (world.freezeT > 0) {
    world.freezeT -= dt;
    return EVENT_NONE;
  }
  if (world.over) {
    updateFloaters(world.score, dt);
    return EVENT_NONE;
  }
  let events = EVENT_NONE;
  const p = world.player;
  world.time += dt;

  if (dash) {
    if (tryDash(p, dash.x, dash.y) && !quiet) sfx.dash();
  }
  updatePlayer(p, move, dt);

  // Flame drains; embers are the only refill.
  p.flame -= FLAME.drainPerSec * dt;
  if (p.flame <= 0) {
    p.flame = 0;
    p.lives -= 1;
    if (p.lives <= 0) {
      events |= killPlayer(world, 'FLAME BURNED OUT');
      return events;
    }
    p.flame = FLAME.emptyRefill;
    p.invuln = Math.max(p.invuln, 1.5);
    addFloater(world.score, p.x, p.y - 44, 'FLAME OUT! -1 LIFE', '#FF5533', 24);
    if (!quiet) sfx.hit();
  }

  // Wave clock: a new wave every WAVE.seconds, with a banner and a clear bonus.
  world.waveT += dt;
  if (world.waveT >= WAVE.seconds) {
    world.waveT = 0;
    world.wave += 1;
    world.waveBanner = 2;
    const bonus = WAVE.clearBonus;
    world.score.value += bonus;
    addFloater(world.score, FIELD.width / 2, FIELD.height * 0.3, `WAVE ${world.wave}  +${bonus}`, '#FFE600', 30);
    if (!quiet) sfx.wave();
    events |= EVENT_WAVE;
  }

  // Keep the ember count topped up.
  while (world.embers.length < EMBER.targetCount) spawnEmber(world);

  // Keep the wraith count at the wave's level, mixing in new types as waves rise.
  const want = wraithsForWave(world.wave);
  const types = typesForWave(world.wave);
  while (world.wraiths.length < want) {
    const type = types[Math.floor(world.rng() * types.length)];
    world.wraiths.push(spawnWraith(world.rng, type, world.wave, p));
  }

  for (const w of world.wraiths) updateWraith(w, p, dt, world.time);

  // Ember pickups.
  for (let i = world.embers.length - 1; i >= 0; i -= 1) {
    const e = world.embers[i];
    e.pulse += dt * 4;
    if (dist(e.x, e.y, p.x, p.y) < p.radius + e.r + 4) {
      const risky = isRisky(e, world.wraiths);
      const mult = playerMult(p);
      const pts = emberPoints(mult, risky);
      world.score.value += pts;
      p.flame = clamp(p.flame + FLAME.emberFuel, 0, FLAME.max);
      addFloater(world.score, e.x, e.y - 18, `+${pts}`, risky ? '#FFE600' : '#BFE0FF', risky ? 26 : 20);
      burst(world, e.x, e.y, '#3D7BFF', 10, 180);
      world.embers.splice(i, 1);
      if (!quiet) sfx.pickup(risky);
      events |= EVENT_PICKUP;
    }
  }

  // Wraith hits and grazes. Nearest wraith is the only lethal-coloured one.
  let nearest = null;
  let nearestD = Infinity;
  for (const w of world.wraiths) {
    const d = dist(w.x, w.y, p.x, p.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = w;
    }
  }
  world.nearest = nearest;
  for (const w of world.wraiths) {
    const d = dist(w.x, w.y, p.x, p.y);
    if (d < p.radius + w.radius * 0.82 && p.invuln <= 0) {
      events |= applyHit(world, w);
      if (world.over) return events;
      break;
    }
    if (d < GRAZE.dist && d >= p.radius + w.radius * 0.82 && world.time - w.grazedAt > 1.2) {
      w.grazedAt = world.time;
      p.grazeChain = Math.min(p.grazeChain + 1, 3);
      p.grazeTimer = GRAZE.chainWindowSec;
      const mult = playerMult(p);
      const pts = GRAZE.award * mult;
      world.score.value += pts;
      world.lastGrazeAt = world.time;
      world.grazeFlash = 0.9;
      addFloater(world.score, p.x, p.y - 24, `+${pts}`, '#FFE600', 22);
      burst(world, (p.x + w.x) / 2, (p.y + w.y) / 2, '#FFE600', 8, 140);
      if (!quiet) sfx.graze(mult);
      events |= EVENT_GRAZE;
    }
  }

  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const pt = world.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 1 - 2.5 * dt;
    pt.vy *= 1 - 2.5 * dt;
    pt.life -= dt;
    if (pt.life <= 0) world.particles.splice(i, 1);
  }
  updateFloaters(world.score, dt);
  world.grazeFlash = Math.max(0, world.grazeFlash - dt);
  world.waveBanner = Math.max(0, world.waveBanner - dt);
  return events;
}

export function drawWorld(ctx, world, variant) {
  const { width, height } = FIELD;
  // Background: flat deep space + dim stars (seeded, so every seed has its own sky).
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, width, height);
  if (variant === 'b') {
    // Dusk-forward: a burnt-orange horizon band across the upper third.
    const band = ctx.createLinearGradient(0, 0, 0, height * 0.42);
    band.addColorStop(0, 'rgba(255,110,30,0.34)');
    band.addColorStop(0.7, 'rgba(255,80,20,0.12)');
    band.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, width, height * 0.42);
    ctx.fillStyle = 'rgba(255,140,50,0.25)';
    ctx.fillRect(0, height * 0.3, width, 2);
  }
  for (const s of world.stars) {
    ctx.globalAlpha = s.a;
    ctx.fillStyle = '#C9C9E8';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
  // Arena edge.
  ctx.strokeStyle = PALETTE.wall;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, width - 12, height - 12);

  // Embers: blue diamonds with a pulsing core; risky ones wear a gold ring.
  for (const e of world.embers) {
    const pulse = 1 + Math.sin(e.pulse) * 0.15;
    const risky = isRisky(e, world.wraiths);
    if (risky) {
      ctx.strokeStyle = PALETTE.risky;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(e.x, e.y, 1, e.x, e.y, e.r * 2.2);
    glow.addColorStop(0, 'rgba(61,123,255,0.55)');
    glow.addColorStop(1, 'rgba(61,123,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(Math.PI / 4);
    const s = e.r * pulse;
    ctx.fillStyle = '#3D7BFF';
    ctx.fillRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
    ctx.fillStyle = '#BFE0FF';
    ctx.fillRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.64);
    ctx.restore();
  }

  for (const w of world.wraiths) {
    drawWraith(ctx, w, w === world.nearest, variant, world.time);
  }

  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life * 1.6);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
