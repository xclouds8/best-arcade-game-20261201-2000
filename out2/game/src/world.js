// World: everything that exists in the arena and how it changes — embers, wraiths,
// particles, waves, collisions, graze detection, and the death that ends a run.
// Fixed-step only: main.js and shots.js both drive it with STEP so a seed replays.
import { BOSS, BULLET, CHARGE, EMBER, FIELD, FLAME, GRAZE, PALETTE, STEP, WAVE, WRAITH } from './config.js';
import { makeRng, clamp, dist, range } from './random.js';
import { createPlayer, playerMult, tryDash, updatePlayer } from './player.js';
import { drawWraith, spawnWraith, updateWraith, wraithLabel } from './enemy.js';
import { bossPhase, drawBoss, drawBullets, fireRing, spawnBoss, updateBoss, updateBullets } from './boss.js';
import { spawnEmberPattern } from './patterns.js';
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
    boss: null,
    bullets: [],
    charge: 0,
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
    bossBanner: 0,
    cashFlash: 0,
    stars: [],
  };
  for (let i = 0; i < 90; i += 1) {
    world.stars.push({ x: rng() * FIELD.width, y: rng() * FIELD.height, r: range(rng, 0.6, 1.8), a: range(rng, 0.15, 0.6) });
  }
  return world;
}

// Embers arrive in patterns (ring / line / arc / cross), never scattered.
function topUpEmbers(world) {
  let guard = 0;
  while (world.embers.length < EMBER.targetCount && guard < 6) {
    guard += 1;
    if (spawnEmberPattern(world) === 0) break;
  }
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
  void lowerBias; // patterns place embers now; the bias flag stays for callers
  const fresh = createWorld(seed);
  Object.assign(world, fresh);
  topUpEmbers(world);
  for (let i = 0; i < wraithsForWave(1); i += 1) {
    world.wraiths.push(spawnWraith(world.rng, 'chaser', 1, world.player));
  }
  world.waveBanner = 2;
}

function applyHit(world, source, causeLabel, killerOverride) {
  const p = world.player;
  if (p.invuln > 0 || p.dead) return EVENT_NONE;
  p.lives -= 1;
  p.flame = Math.max(0, p.flame - FLAME.hitFuelCost);
  p.grazeChain = 0;
  p.invuln = 1.5;
  world.killer = killerOverride || source;
  world.killerType = source ? source.type : '';
  burst(world, p.x, p.y, '#FF2E63', 26, 320);
  sfx.hit();
  if (p.lives <= 0 || p.flame <= 0) {
    return killPlayer(world, causeLabel || 'FLAME BURNED OUT');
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

// Hurt the boss. At 0 HP it pays out: score, a ring of embers, and the wave
// is yours again. Returns true when the boss died.
export function damageBoss(world, amount) {
  const boss = world.boss;
  if (!boss) return false;
  boss.hp -= amount;
  burst(world, boss.x, boss.y, '#FF5C8A', 14, 240);
  if (boss.hp > 0) return false;
  world.score.value += BOSS.killBonus;
  addFloater(world.score, FIELD.width / 2, FIELD.height * 0.3, `BOSS DOWN  +${BOSS.killBonus}`, '#FFE600', 34);
  burst(world, boss.x, boss.y, '#FF2E63', 40, 420);
  burst(world, boss.x, boss.y, '#FFE600', 26, 300);
  // The boss drops a ring of embers where it fell.
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const x = boss.x + Math.cos(a) * 105;
    const y = boss.y + Math.sin(a) * 105;
    if (x > 40 && x < FIELD.width - 40 && y > 70 && y < FIELD.height - 40) {
      world.embers.push({ x, y, r: EMBER.radius, pulse: world.rng() * Math.PI * 2, born: world.time });
    }
  }
  world.boss = null;
  world.bullets.length = 0;
  sfx.bossDown();
  return true;
}

// Cash in a full charge meter: a shockwave that clears every bullet, wounds
// the boss, and pays 250 x the graze multiplier. The reason to graze.
export function tryCashIn(world) {
  const p = world.player;
  if (p.dead || world.over || world.charge < CHARGE.max) return false;
  world.charge = 0;
  const mult = playerMult(p);
  const pts = CHARGE.cashInBase * mult;
  world.score.value += pts;
  for (const b of world.bullets) burst(world, b.x, b.y, '#FFE600', 4, 120);
  world.bullets.length = 0;
  if (world.boss) damageBoss(world, BOSS.cashInDamage);
  p.invuln = Math.max(p.invuln, 0.6);
  world.cashFlash = 1;
  addFloater(world.score, p.x, p.y - 60, `CASH IN +${pts}`, '#FFE600', 34);
  burst(world, p.x, p.y, '#FFE600', 30, 380);
  sfx.cashin();
  return true;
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
  // Every 3rd wave is a boss wave.
  world.waveT += dt;
  if (world.waveT >= WAVE.seconds) {
    world.waveT = 0;
    world.wave += 1;
    world.waveBanner = 2;
    const bonus = WAVE.clearBonus;
    world.score.value += bonus;
    const isBossWave = world.wave % WAVE.bossEvery === 0;
    if (isBossWave) world.bossBanner = 2.5;
    addFloater(
      world.score,
      FIELD.width / 2,
      FIELD.height * 0.3,
      isBossWave ? `BOSS WAVE ${world.wave}  +${bonus}` : `WAVE ${world.wave}  +${bonus}`,
      '#FFE600',
      30,
    );
    if (!quiet) sfx.wave();
    events |= EVENT_WAVE;
  }

  // The boss arrives on any boss wave that has none alive yet — staging sets
  // the wave directly, so this runs every step, not only on wave increments.
  if (world.wave % WAVE.bossEvery === 0 && !world.boss) {
    world.boss = spawnBoss(world.rng);
    if (!quiet) sfx.boss();
  }

  // Keep the ember count topped up, in patterns.
  topUpEmbers(world);

  // Keep the wraith count at the wave's level, mixing in new types as waves
  // rise — few of them while the boss holds the field.
  const want = world.boss ? Math.min(wraithsForWave(world.wave), WAVE.bossWraithCap) : wraithsForWave(world.wave);
  const types = typesForWave(world.wave);
  while (world.wraiths.length < want) {
    const type = types[Math.floor(world.rng() * types.length)];
    world.wraiths.push(spawnWraith(world.rng, type, world.wave, p));
  }

  for (const w of world.wraiths) updateWraith(w, p, dt, world.time);

  // The boss fights its phases; a phase change is announced.
  if (world.boss) {
    const change = updateBoss(world, world.boss, p, dt);
    if (change === 'phase') {
      addFloater(world.score, world.boss.x, world.boss.y - world.boss.radius - 60, `BOSS PHASE ${bossPhase(world.boss)}`, '#FF5C8A', 30);
      burst(world, world.boss.x, world.boss.y, '#FF5C8A', 20, 300);
    }
  }
  updateBullets(world, dt);

  // Ember pickups.
  for (let i = world.embers.length - 1; i >= 0; i -= 1) {
    const e = world.embers[i];
    e.pulse += dt * 4;
    if (dist(e.x, e.y, p.x, p.y) < p.radius + e.r + 4) {
      const risky = isRisky(e, world.wraiths);
      const mult = playerMult(p);
      const pts = emberPoints(mult, risky);
      world.score.value += pts;
      world.charge = clamp(world.charge + (risky ? CHARGE.perRiskyEmber : CHARGE.perEmber), 0, CHARGE.max);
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
      events |= applyHit(world, w, `STRUCK BY ${wraithLabel(w.type)}`);
      if (world.over) return events;
      break;
    }
    if (d < GRAZE.dist && d >= p.radius + w.radius * 0.82 && world.time - w.grazedAt > 1.2) {
      w.grazedAt = world.time;
      p.grazeChain = Math.min(p.grazeChain + 1, 3);
      p.grazeTimer = GRAZE.chainWindowSec;
      world.charge = clamp(world.charge + CHARGE.perGraze, 0, CHARGE.max);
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

  // Boss contact: dashing into the boss wounds it (the way to fight back);
  // touching it otherwise costs a life like any wraith.
  if (world.boss && !world.over) {
    const b = world.boss;
    const d = dist(b.x, b.y, p.x, p.y);
    if (d < p.radius + b.radius * 0.82) {
      if (p.dashTime > 0 && world.time - b.dashHitAt > 0.8) {
        b.dashHitAt = world.time;
        p.invuln = Math.max(p.invuln, 0.5);
        p.vx = -p.vx * 0.4;
        p.vy = -p.vy * 0.4;
        addFloater(world.score, b.x, b.y - b.radius - 12, `-${BOSS.dashHitDamage}`, '#FFE600', 26);
        burst(world, (p.x + b.x) / 2, (p.y + b.y) / 2, '#FFE600', 12, 200);
        if (!quiet) sfx.graze(2);
        damageBoss(world, BOSS.dashHitDamage);
      } else if (p.invuln <= 0 && p.dashTime <= 0) {
        events |= applyHit(world, b, 'STRUCK BY THE BOSS');
        if (world.over) return events;
      }
    }
  }

  // Boss bullets: a hit costs a life, a near-miss is a graze that charges.
  for (const bl of world.bullets) {
    const d = dist(bl.x, bl.y, p.x, p.y);
    if (d < BULLET.hitDist && p.invuln <= 0) {
      events |= applyHit(world, bl, 'STRUCK BY BOSS BULLET', world.boss);
      if (world.over) return events;
      break;
    }
    if (d < BULLET.grazeDist && d >= BULLET.hitDist && world.time - bl.grazedAt > 1.2) {
      bl.grazedAt = world.time;
      p.grazeChain = Math.min(p.grazeChain + 1, 3);
      p.grazeTimer = GRAZE.chainWindowSec;
      world.charge = clamp(world.charge + CHARGE.perBulletGraze, 0, CHARGE.max);
      const mult = playerMult(p);
      const pts = 10 * mult;
      world.score.value += pts;
      world.lastGrazeAt = world.time;
      world.grazeFlash = 0.9;
      addFloater(world.score, p.x, p.y - 24, `+${pts}`, '#FFE600', 22);
      burst(world, (p.x + bl.x) / 2, (p.y + bl.y) / 2, '#FF5C8A', 6, 120);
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
  world.bossBanner = Math.max(0, world.bossBanner - dt);
  world.cashFlash = Math.max(0, world.cashFlash - dt * 1.4);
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
    // White outline: blue alone sat low-contrast on the dark field — the
    // outline is what makes the diamond read at a glance (same treatment as
    // the boss bullets, so pickups and bullets share one readable language).
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.64);
    ctx.restore();
  }

  for (const w of world.wraiths) {
    drawWraith(ctx, w, w === world.nearest, variant, world.time);
  }

  // Boss and its bullets sit above the wraiths: the fight is the focus.
  if (world.boss) drawBoss(ctx, world.boss, world.time);
  drawBullets(ctx, world.bullets);

  // Cash-in shockwave: a gold ring expanding from the player.
  if (world.cashFlash > 0) {
    ctx.strokeStyle = `rgba(255,230,0,${Math.min(1, world.cashFlash)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(world.player.x, world.player.y, 60 + (1 - world.cashFlash) * 420, 0, Math.PI * 2);
    ctx.stroke();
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
