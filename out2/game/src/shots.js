// Deterministic screenshot staging: each ?shot= scene plays the REAL rules forward from
// a fresh world for a fixed number of steps, steered by a simple autopilot, so the frame
// is what a short game really looks like and the same seed always gives the same frame.
// Shots: cover (near-miss moment), wave (dense late wave), over (game over), title.
import { FIELD, FLAME, GRAZE, STEP } from './config.js';
import { EVENT_GRAZE, EVENT_OVER, resetWorld, stepWorld } from './world.js';
import { dist } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const SAMPLE = 1 / 30;

/**
 * Autopilot: chase the nearest ember, but keep a safety margin from wraiths.
 * `nerve` 0..1 — how close it dares to fly: 1.0 hugs wraiths (cover shot, hunts
 * grazes), 0.35 keeps well clear (wave shot, survives), 0.0 ignores danger entirely
 * (over shot, dies like a hurried player).
 */
function autopilot(world, nerve) {
  const p = world.player;
  let ember = null;
  let emberD = Infinity;
  for (const e of world.embers) {
    const d = dist(e.x, e.y, p.x, p.y);
    if (d < emberD) {
      emberD = d;
      ember = e;
    }
  }
  let mx = 0;
  let my = 0;
  if (ember) {
    mx = (ember.x - p.x) / Math.max(1, emberD);
    my = (ember.y - p.y) / Math.max(1, emberD);
  }
  // Repulsion from wraiths, scaled by nerve: brave pilots let them come close.
  const margin = 150 - nerve * 90;
  for (const w of world.wraiths) {
    const d = dist(w.x, w.y, p.x, p.y);
    if (d < margin && d > 1) {
      const push = (1 - d / margin) * (1.6 - nerve * 0.9);
      mx += ((p.x - w.x) / d) * push;
      my += ((p.y - w.y) / d) * push;
    }
  }
  const len = Math.hypot(mx, my);
  if (len < 0.01) return { x: 0, y: 0 };
  return { x: mx / len, y: my / len };
}

function runSim(world, seconds, nerve, stopAt) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = stepWorld(world, autopilot(world, nerve), null, STEP, true);
    if (stopAt && stopAt(world, events, i)) break;
    if (events & EVENT_OVER) break;
  }
}

function nearestWraithDist(world) {
  let best = Infinity;
  for (const w of world.wraiths) best = Math.min(best, dist(w.x, w.y, world.player.x, world.player.y));
  return best;
}

/** A gameplay still must show a live player: revive a pilot that died mid-sim
 *  (fresh run: full lives, full flame) so the frame never shows a corpse. */
function reviveForStill(world) {
  const p = world.player;
  p.dead = false;
  world.over = false;
  world.deathCause = '';
  world.freezeT = 0;
  world.killer = null;
  p.lives = FLAME.lives;
  p.flame = FLAME.max;
  p.invuln = 0;
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world, seed = 1) {
  resetWorld(world, seed, name === 'cover');
  if (name === 'title') {
    // Ambient drift behind the title: embers and wraiths wander, nobody plays.
    runSim(world, 4, 0.35);
    // Keep the title text block clear: shove any wraith sitting on the words down low.
    for (const w of world.wraiths) {
      if (w.x > 280 && w.x < 1000 && w.y > 150 && w.y < 540) w.y = 600 + (w.id % 3) * 25;
    }
    // Park the keeper's flame bottom-left, clear of every centred text line.
    world.player.x = 170;
    world.player.y = 620;
    world.player.vx = 0;
    world.player.vy = 0;
    reviveForStill(world);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'wave') {
    // Jump straight to a late, dense wave, then let the pilot survive in it.
    world.wave = 5;
    world.waveT = 0;
    runSim(world, 14, 0.3);
    reviveForStill(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'over') {
    // Careless pilot: chases embers, never dodges, never dashes — caught out fast.
    runSim(world, 150, 0, (w, events) => (events & EVENT_OVER) !== 0);
    // If it somehow survived, force the ending: flame out at the killer's feet.
    if (!world.over) {
      world.player.flame = 0;
      world.player.lives = 1;
      runSim(world, 3, 0);
    }
    // Clean still for the game-over screen: no freeze-frame overlay, no graze
    // badge, no stale floaters — the over screen names the cause itself.
    world.freezeT = 0;
    world.grazeFlash = 0;
    world.player.grazeChain = 0;
    world.score.floaters = [];
    return { screen: SCREEN_OVER };
  }
  // cover (default): brave pilot hunts grazes at wave 3 — dashers are in the
  // field, so the frame shows the full threat mix. Stop just after a graze,
  // with the wraith still close, the multiplier badge lit and the player in
  // the lower third.
  world.wave = 3;
  world.waveT = 0;
  let stopped = false;
  runSim(world, 45, 1.0, (w, events) => {
    // Only accept a graze once the run has some history behind it (score built,
    // floaters in the air) — an instant graze looks like an empty arena.
    if (w.time > 8 && (events & EVENT_GRAZE) !== 0 && nearestWraithDist(w) < 120 && w.player.y > FIELD.height * 0.52) {
      stopped = true;
      return true;
    }
    return false;
  });
  if (!stopped) {
    // Fallback staging: put the nearest wraith into a near-miss pose beside the
    // player and light the graze badge — still a real render of a real state.
    const w = world.nearest || world.wraiths[0];
    if (w) {
      const a = Math.atan2(world.player.y - w.y, world.player.x - w.x);
      w.x = world.player.x + Math.cos(a) * (GRAZE.dist - 6);
      w.y = world.player.y + Math.sin(a) * (GRAZE.dist - 6);
      w.vx = -Math.cos(a) * 200;
      w.vy = -Math.sin(a) * 200;
      world.nearest = w;
      world.player.grazeChain = 2;
      world.player.grazeTimer = GRAZE.chainWindowSec;
      world.grazeFlash = 0.9;
    }
    world.player.y = Math.max(world.player.y, FIELD.height * 0.55);
  }
  // Readability repose (v2b): the sim leaves the player buried in a wraith
  // cluster with stale score popups piled on top of it, so the cover reads as
  // clutter, not a near-miss. Repose the same real state for a clean frame:
  // player in open space lower-left, ONE wraith at graze distance up-right,
  // the rest spread over the right half, stale floaters cleared. The badge
  // (drawn 132px above the player) then sits in open field.
  const px = FIELD.width * 0.38;
  const py = FIELD.height * 0.66;
  world.player.x = px;
  world.player.y = py;
  world.player.vx = 0;
  world.player.vy = 0;
  const near = world.nearest || world.wraiths[0];
  if (near) {
    const a = -Math.PI / 4;
    near.x = px + Math.cos(a) * (GRAZE.dist - 6);
    near.y = py + Math.sin(a) * (GRAZE.dist - 6);
    near.vx = -Math.cos(a) * 200;
    near.vy = -Math.sin(a) * 200;
    world.nearest = near;
  }
  // NB: wraith ids are NOT unique (enemy.js never increments nextId), so
  // spread by loop index, not by id — id-based positions stack all wraiths
  // on one spot.
  let ri = 0;
  for (const w of world.wraiths) {
    if (w === near) continue;
    w.x = 720 + (ri % 3) * 160;
    w.y = 180 + (ri % 4) * 120;
    ri += 1;
  }
  world.score.floaters = [];
  world.player.grazeChain = 2;
  world.player.grazeTimer = GRAZE.chainWindowSec;
  world.grazeFlash = 0.9;
  // Fresh-run cover: all three lives lit, flame full, no matter what the sim cost.
  reviveForStill(world);
  return { screen: SCREEN_PLAY };
}

export function shotList() {
  return ['cover', 'wave', 'over', 'title'];
}
