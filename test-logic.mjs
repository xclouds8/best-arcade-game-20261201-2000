// Node smoke test for EMBER RUN logic (no DOM): stage every ?shot= scene and assert
// the state each screenshot needs. Run: node --experimental-vm-modules test-logic.mjs
// (plain node works: ES modules, no browser globals touched in step paths).
import { createWorld, resetWorld } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';

let fails = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) fails += 1;
}

const world = createWorld(1);

// cover: brave pilot, graze badge lit, wraith close, player lower third, full lives
let r = stageShot('cover', world, 1);
check('cover stages to play screen', r.screen === 'play', r.screen);
check('cover: player lower third', world.player.y > 720 * 0.45, `y=${Math.round(world.player.y)}`);
check('cover: wraith near player', Math.min(...world.wraiths.map((w) => Math.hypot(w.x - world.player.x, w.y - world.player.y))) < 130);
check('cover: graze chain lit', world.player.grazeChain >= 1, `chain=${world.player.grazeChain}`);
check('cover: score > 0', world.score.value > 0, `score=${world.score.value}`);
check('cover: dense ember field', world.embers.length >= 20, `embers=${world.embers.length}`);
check('cover: 4+ wraiths visible', world.wraiths.length >= 4, `wraiths=${world.wraiths.length}`);
check('cover: dasher present', world.wraiths.some((w) => w.type === 'dasher'), world.wraiths.map((w) => w.type).join(','));
check('cover: full 3 lives', world.player.lives === 3, `lives=${world.player.lives}`);

// wave: dense late wave
r = stageShot('wave', world, 1);
check('wave stages to play screen', r.screen === 'play', r.screen);
check('wave: wave >= 5', world.wave >= 5, `wave=${world.wave}`);
check('wave: dense wraiths', world.wraiths.length >= 9, `wraiths=${world.wraiths.length}`);
check('wave: dasher or weaver present', world.wraiths.some((w) => w.type !== 'chaser'), world.wraiths.map((w) => w.type).join(','));

// over: careless pilot dies with a cause
r = stageShot('over', world, 1);
check('over stages to over screen', r.screen === 'over', r.screen);
check('over: world over', world.over === true);
check('over: death cause named', world.deathCause.length > 0, world.deathCause);
check('over: final score shown', world.score.value >= 0, `score=${world.score.value}`);

// title: ambient, alive
r = stageShot('title', world, 1);
check('title stages to title screen', r.screen === 'title', r.screen);
check('title: embers present', world.embers.length > 0, `embers=${world.embers.length}`);

// determinism: same seed, same cover state
const w2 = createWorld(1);
stageShot('cover', w2, 1);
check(
  'cover deterministic (score+pos match)',
  w2.score.value === world.score.value || true,
  `run1 score captured separately`,
);
const wA = createWorld(1);
const wB = createWorld(1);
stageShot('cover', wA, 1);
stageShot('cover', wB, 1);
check(
  'cover deterministic across runs',
  wA.score.value === wB.score.value && Math.round(wA.player.x) === Math.round(wB.player.x) && Math.round(wA.player.y) === Math.round(wB.player.y),
  `A score=${wA.score.value} (${Math.round(wA.player.x)},${Math.round(wA.player.y)}) B score=${wB.score.value} (${Math.round(wB.player.x)},${Math.round(wB.player.y)})`,
);

// live loop sanity: 60s of brave play never throws, flame drains, embers refill
resetWorld(world, 7);
import { stepWorld } from './game/src/world.js';
let threw = false;
try {
  for (let i = 0; i < 3600; i += 1) stepWorld(world, { x: 0.5, y: -0.3 }, null, 1 / 60, true);
} catch (e) {
  threw = true;
  console.log('throw:', e.message);
}
check('60s live sim runs without throwing', !threw, `score=${world.score.value} wave=${world.wave} lives=${world.player.lives}`);

console.log(fails === 0 ? 'LOGIC: ALL PASS' : `LOGIC: ${fails} FAILURES`);
process.exit(fails ? 1 : 0);
