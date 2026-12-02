// Ember patterns: embers arrive in readable shapes — a ring, a line, an arc,
// a cross — never as scattered dots. A pattern is a route to fly, so the
// field always reads as a set of choices, not noise.
import { EMBER, FIELD } from './config.js';
import { dist, range } from './random.js';

function patternPoints(kind, cx, cy, rng) {
  if (kind === 0) {
    // Ring of 8.
    const pts = [];
    const off = rng() * Math.PI;
    for (let i = 0; i < 8; i += 1) {
      const a = off + (i / 8) * Math.PI * 2;
      pts.push([cx + Math.cos(a) * 105, cy + Math.sin(a) * 105]);
    }
    return pts;
  }
  if (kind === 1) {
    // Line of 6, horizontal or vertical.
    const pts = [];
    const horiz = rng() < 0.5;
    for (let i = 0; i < 6; i += 1) {
      const d = (i - 2.5) * 52;
      pts.push(horiz ? [cx + d, cy] : [cx, cy + d]);
    }
    return pts;
  }
  if (kind === 2) {
    // Arc of 7.
    const pts = [];
    const a0 = rng() * Math.PI * 2;
    for (let i = 0; i < 7; i += 1) {
      const a = a0 + (i / 6 - 0.5) * Math.PI * 1.1;
      pts.push([cx + Math.cos(a) * 130, cy + Math.sin(a) * 130]);
    }
    return pts;
  }
  // Cross of 5.
  const g = 56;
  return [[cx, cy], [cx - g, cy], [cx + g, cy], [cx, cy - g], [cx, cy + g]];
}

// Drop one whole pattern into the world, centred clear of the player.
// Returns how many embers it placed (0 if the spot did not fit).
export function spawnEmberPattern(world) {
  const { rng } = world;
  const kind = Math.floor(rng() * 4);
  let cx = FIELD.width / 2;
  let cy = FIELD.height / 2;
  for (let tries = 0; tries < 8; tries += 1) {
    cx = range(rng, 150, FIELD.width - 150);
    cy = range(rng, 150, FIELD.height - 150);
    if (dist(cx, cy, world.player.x, world.player.y) > 170) break;
  }
  let placed = 0;
  for (const [x, y] of patternPoints(kind, cx, cy, rng)) {
    if (x < 40 || x > FIELD.width - 40 || y < 70 || y > FIELD.height - 40) continue;
    world.embers.push({ x, y, r: EMBER.radius, pulse: rng() * Math.PI * 2, born: world.time });
    placed += 1;
  }
  return placed;
}

// One ring pattern at a fixed spot — staging only, for the cover frame.
export function spawnEmberRingAt(world, cx, cy) {
  let placed = 0;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * 105;
    const y = cy + Math.sin(a) * 105;
    if (x < 40 || x > FIELD.width - 40 || y < 70 || y > FIELD.height - 40) continue;
    world.embers.push({ x, y, r: EMBER.radius, pulse: world.rng() * Math.PI * 2, born: world.time });
    placed += 1;
  }
  return placed;
}
