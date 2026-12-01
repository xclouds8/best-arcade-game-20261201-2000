// Score: points, best, floaters (the "+50" that proves a graze paid off), and the
// risk rule — embers near a wraith pay double, so the score always pays for courage.
import { EMBER, MULT_STEPS } from './config.js';
import { dist } from './random.js';

export function createScore() {
  return {
    value: 0,
    best: 0,
    floaters: [], // {x, y, text, life, color, size}
  };
}

export function addFloater(score, x, y, text, color, size = 22) {
  score.floaters.push({ x, y, text, life: 1, color, size });
  if (score.floaters.length > 24) score.floaters.shift();
}

export function updateFloaters(score, dt) {
  for (let i = score.floaters.length - 1; i >= 0; i -= 1) {
    const f = score.floaters[i];
    f.y -= 42 * dt;
    f.life -= dt * 0.9;
    if (f.life <= 0) score.floaters.splice(i, 1);
  }
}

// Ember payout: base value x graze multiplier, x2 when a wraith is close (risky ember).
export function emberPoints(mult, risky) {
  return EMBER.value * mult * (risky ? EMBER.riskMult : 1);
}

export function isRisky(ember, wraiths) {
  for (const w of wraiths) {
    if (dist(ember.x, ember.y, w.x, w.y) < EMBER.riskDist) return true;
  }
  return false;
}

export function drawFloaters(ctx, score) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of score.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.4));
    ctx.font = `bold ${f.size}px 'Courier New', monospace`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

export function multLabel(chain) {
  return `x${MULT_STEPS[Math.min(chain, MULT_STEPS.length - 1)]}`;
}
