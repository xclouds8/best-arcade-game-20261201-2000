// Sweep cover seeds 10-30: pick a real-graze stop with the player central-lower.
import { createWorld } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';

for (let seed = 10; seed <= 30; seed += 1) {
  const w = createWorld(seed);
  stageShot('cover', w, seed);
  const p = w.player;
  let nd = Infinity;
  for (const wr of w.wraiths) nd = Math.min(nd, Math.hypot(wr.x - p.x, wr.y - p.y));
  const dashers = w.wraiths.filter((x) => x.type === 'dasher').length;
  console.log(`seed=${seed} x=${Math.round(p.x)} y=${Math.round(p.y)} lives=${p.lives} chain=${p.grazeChain} score=${w.score.value} nearest=${Math.round(nd)} dashers=${dashers} time=${w.time.toFixed(1)} floaters=${w.score.floaters.length}`);
}
