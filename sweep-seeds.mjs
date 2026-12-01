// Sweep cover seeds: print the staged cover state per seed so we can pick the
// best-composed one (player central-lower, lives left, graze lit).
import { createWorld } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';

for (let seed = 1; seed <= 10; seed += 1) {
  const w = createWorld(seed);
  const r = stageShot('cover', w, seed);
  const p = w.player;
  let nd = Infinity;
  for (const wr of w.wraiths) nd = Math.min(nd, Math.hypot(wr.x - p.x, wr.y - p.y));
  console.log(
    `seed=${seed} screen=${r.screen} x=${Math.round(p.x)} y=${Math.round(p.y)} lives=${p.lives} chain=${p.grazeChain} score=${w.score.value} wave=${w.wave} nearest=${Math.round(nd)} time=${w.time.toFixed(1)}`,
  );
}
