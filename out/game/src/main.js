// EMBER RUN — entry point. Owns the screen state machine (title -> play -> over),
// the fixed-step loop, URL staging (?shot=cover|wave|over|title&seed=N&variant=a|b),
// and the window.EMBER handle the playtest drives.
import { FIELD, STEP, renderClock } from './config.js';
import { createWorld, drawWorld, resetWorld, stepWorld, tryCashIn } from './world.js';
import { drawPlayer, tryDash } from './player.js';
import { drawGameOver, drawHud, drawPaused, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { sfx, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

// Persistent best: the best score survives across sessions in localStorage.
// Guarded — a context without storage (or with it blocked) just plays session-only.
const BEST_KEY = 'ember-run-best';
function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const n = raw === null ? 0 : parseInt(raw, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // No storage available: the run still counts, it just is not remembered.
  }
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = FIELD.width;
canvas.height = FIELD.height;

const params = new URLSearchParams(window.location.search);
const variant = params.get('variant') === 'b' ? 'b' : 'a';
const shotName = params.get('shot') || '';
const seed = Number(params.get('seed') || '1') || 1;
const staged = shotName !== '';

const world = createWorld(seed);
resetWorld(world, seed, shotName === 'cover');

const game = {
  screen: 'title',
  variant,
  world,
  best: loadBest(),
  staged,
};
world.score.best = game.best;

let stagedScreen = 'title';
if (staged) {
  renderClock.staged = true;
  const stagedResult = stageShot(shotName, world, seed);
  stagedScreen = stagedResult.screen;
  game.screen = stagedScreen;
  if (stagedScreen === 'over') game.best = world.score.value;
  // Keep the larger of the stored best and the staged one (the title still
  // stages BEST 1850, so the hi-score line shows even on a fresh profile).
  world.score.best = Math.max(game.best, world.score.best);
}

function startGame() {
  unlockAudio();
  resetWorld(world, (Math.random() * 1e9) | 0);
  world.score.best = game.best;
  game.screen = 'play';
  sfx.start();
}

function backToTitle() {
  game.screen = 'title';
}

function onConfirm() {
  unlockAudio();
  if (game.staged) return; // staged frames are stills; they never change screen
  if (game.screen === 'title') startGame();
  else if (game.screen === 'over') startGame();
}

function onDash(point) {
  unlockAudio();
  if (game.staged) return;
  if (game.screen !== 'play') return;
  const p = world.player;
  const dx = point.x - p.x;
  const dy = point.y - p.y;
  const len = Math.hypot(dx, dy);
  if (len > 12) {
    if (tryDash(p, dx / len, dy / len)) sfx.dash();
  }
}

function onPause() {
  if (game.staged) return; // staged frames are stills; they never pause
  if (game.screen === 'play') game.screen = 'paused';
  else if (game.screen === 'paused') game.screen = 'play';
}

const input = createInput(canvas, onConfirm, onDash, onPause);

function render() {
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  drawWorld(ctx, world, variant);
  if (!world.player.dead || world.freezeT > 0) drawPlayer(ctx, world.player, variant);
  if (game.screen === 'play' || game.screen === 'over' || game.screen === 'paused') drawHud(ctx, world, variant);
  if (game.screen === 'title') drawTitle(ctx, world, variant);
  if (game.screen === 'over') drawGameOver(ctx, world, variant);
  if (game.screen === 'paused') drawPaused(ctx, world, variant);
}

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (staged) {
    render();
    return;
  }
  input.pump();
  if (game.screen === 'play') {
    if (input.takeCashIn()) tryCashIn(world);
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const move = input.moveVector();
      const dash = input.takeDash();
      let dashDir = null;
      if (dash) {
        const p = world.player;
        const dx = dash.x - p.x;
        const dy = dash.y - p.y;
        const len = Math.hypot(dx, dy);
        dashDir = len > 12 ? { x: dx / len, y: dy / len } : move;
        if (move.x === 0 && move.y === 0 && len <= 12) dashDir = { x: 0, y: -1 };
      }
      stepWorld(world, move, dashDir, STEP, false);
    }
    if (world.over && world.freezeT <= 0) {
      game.best = Math.max(game.best, world.score.value);
      world.score.best = game.best;
      saveBest(game.best);
      world.grazeFlash = 0;
      world.player.grazeChain = 0;
      game.screen = 'over';
    }
  } else if (game.screen === 'paused') {
    // Frozen: the world does not step, the overlay holds the frame.
  } else if (game.screen === 'title') {
    // Title ambience: embers drift, wraiths wander, nobody plays. The flame never
    // burns out on the title screen — the idle keeper is not playing.
    world.player.flame = 100;
    world.player.lives = 3;
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      stepWorld(world, { x: 0, y: 0 }, null, STEP, true);
    }
  }
  render();
}

requestAnimationFrame(frame);

// Playtest / debug handle. Everything a driver needs, nothing it shouldn't touch.
window.EMBER = {
  game,
  get screen() {
    return game.screen;
  },
  get world() {
    return world;
  },
  get player() {
    return world.player;
  },
  debugState() {
    const p = world.player;
    return {
      screen: game.screen,
      variant,
      x: Math.round(p.x),
      y: Math.round(p.y),
      flame: Math.round(p.flame),
      lives: p.lives,
      dead: p.dead,
      score: world.score.value,
      wave: world.wave,
      mult: world.player.grazeChain,
      wraiths: world.wraiths.length,
      embers: world.embers.length,
      dashCooldown: Math.round(p.dashCooldown * 100) / 100,
      over: world.over,
      cause: world.deathCause,
      best: game.best,
      charge: Math.round(world.charge),
      boss: world.boss ? { phase: world.boss.phase, hp: world.boss.hp } : null,
      bullets: world.bullets.length,
      time: Math.round(world.time * 10) / 10,
    };
  },
};

const status = document.getElementById('status');
if (status) status.textContent = 'Ember Run loaded. Press Space to start.';
