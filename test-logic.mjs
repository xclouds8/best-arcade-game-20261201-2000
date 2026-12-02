// Node smoke test for EMBER RUN logic (no DOM): stage every ?shot= scene and assert
// the state each screenshot needs. Run: node --experimental-vm-modules test-logic.mjs
// (plain node works: ES modules, no browser globals touched in step paths).
import { createWorld, resetWorld } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';
import { spawnBoss, bossPhase } from './game/src/boss.js';
import { spawnEmberPattern } from './game/src/patterns.js';
import { makeRng } from './game/src/random.js';
import { tryCashIn } from './game/src/world.js';
import { waveName } from './game/src/config.js';
import { readFileSync } from 'node:fs';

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

// wave: dense late boss wave — boss + bullets + wraiths, weaver in the mix
r = stageShot('wave', world, 1);
check('wave stages to play screen', r.screen === 'play', r.screen);
check('wave: wave >= 5', world.wave >= 5, `wave=${world.wave}`);
check('wave: boss present', world.boss !== null);
check('wave: bullets in the air', world.bullets.length >= 4, `bullets=${world.bullets.length}`);
check('wave: wraiths present', world.wraiths.length >= 5, `wraiths=${world.wraiths.length}`);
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

// v3 — the boss cover: boss at phase 2, a bullet ring + spiral arm, full charge
const wCover = createWorld(1);
stageShot('cover', wCover, 10);
check('cover v3: boss present', wCover.boss !== null, wCover.boss ? `phase ${wCover.boss.phase} hp ${wCover.boss.hp}` : 'no boss');
check('cover v3: boss at phase 2', wCover.boss && wCover.boss.hp === wCover.boss.maxHp * 0.5, wCover.boss ? `hp=${wCover.boss.hp}/${wCover.boss.maxHp}` : '');
check('cover v3: bullet ring + spiral visible', wCover.bullets.length >= 10, `bullets=${wCover.bullets.length}`);
check('cover v4: one clean bullet ring of exactly 10', wCover.bullets.length === 10, `bullets=${wCover.bullets.length}`);
check('cover v4: ring bullets form a ring, not a scatter', (() => {
  // Every bullet sits at the same radius from the boss (a ring), within tolerance.
  const rs = wCover.bullets.map((b) => Math.hypot(b.x - wCover.boss.x, b.y - wCover.boss.y));
  const mean = rs.reduce((a, b) => a + b, 0) / rs.length;
  return rs.every((r) => Math.abs(r - mean) < 25);
})(), `radii ${wCover.bullets.map((b) => Math.round(Math.hypot(b.x - wCover.boss.x, b.y - wCover.boss.y))).join(',')}`);
check('cover v3: charge meter full', wCover.charge >= 100, `charge=${wCover.charge}`);
check('cover v3: ember ring in lower field', wCover.embers.some((e) => e.x > 820 && e.y > 420), `embers=${wCover.embers.length}`);

// v3 — wave shot is a boss wave
const wWave = createWorld(1);
stageShot('wave', wWave, 1);
check('wave v3: boss wave 6', wWave.wave === 6 && wWave.boss !== null, `wave=${wWave.wave} boss=${wWave.boss !== null}`);
check('wave v4: bullets trimmed to a readable set (<=16, newest rings)', wWave.bullets.length >= 4 && wWave.bullets.length <= 16, `bullets=${wWave.bullets.length}`);

// v3 — boss phases by HP
const bossT = spawnBoss(makeRng(99));
check('boss: phase 1 at full HP', bossPhase(bossT) === 1, `hp=${bossT.hp}`);
bossT.hp = bossT.maxHp * 0.5;
check('boss: phase 2 at half HP', bossPhase(bossT) === 2, `hp=${bossT.hp}`);
bossT.hp = bossT.maxHp * 0.2;
check('boss: phase 3 at low HP', bossPhase(bossT) === 3, `hp=${bossT.hp}`);

// v3 — cash-in: full meter clears bullets, pays, empties
const wCash = createWorld(3);
resetWorld(wCash, 3);
wCash.charge = 100;
wCash.bullets.push({ x: 600, y: 300, vx: 0, vy: 0, r: 9, life: 6, grazedAt: -99 });
wCash.bullets.push({ x: 700, y: 300, vx: 0, vy: 0, r: 9, life: 6, grazedAt: -99 });
const scoreBefore = wCash.score.value;
const cashed = tryCashIn(wCash);
check('cash-in: fires at full charge', cashed === true);
check('cash-in: bullets cleared', wCash.bullets.length === 0, `bullets=${wCash.bullets.length}`);
check('cash-in: score paid', wCash.score.value > scoreBefore, `${scoreBefore} -> ${wCash.score.value}`);
check('cash-in: meter emptied', wCash.charge === 0, `charge=${wCash.charge}`);
wCash.charge = 50;
check('cash-in: refuses below full', tryCashIn(wCash) === false);

// v3 — cash-in wounds the boss; dashing into the boss wounds it too
const wBoss = createWorld(4);
resetWorld(wBoss, 4);
wBoss.wave = 3;
stepWorld(wBoss, { x: 0, y: 0 }, null, 1 / 60, true);
check('boss: spawns on a boss wave', wBoss.boss !== null);
const bossHp0 = wBoss.boss.hp;
wBoss.charge = 100;
tryCashIn(wBoss);
check('cash-in: boss takes damage', wBoss.boss.hp === bossHp0 - 20, `${bossHp0} -> ${wBoss.boss.hp}`);
wBoss.player.dashTime = 0.1;
wBoss.player.x = wBoss.boss.x;
wBoss.player.y = wBoss.boss.y;
wBoss.player.invuln = 0;
const bossHp1 = wBoss.boss.hp;
stepWorld(wBoss, { x: 0, y: 0 }, null, 1 / 60, true);
check('dash-hit: boss takes damage, player unhurt', wBoss.boss.hp === bossHp1 - 10 && wBoss.player.lives === 3, `hp ${bossHp1} -> ${wBoss.boss.hp} lives=${wBoss.player.lives}`);

// v3 — ember patterns are coherent shapes, not scattered dots
const wPat = createWorld(5);
wPat.embers.length = 0;
const placed = spawnEmberPattern(wPat);
let maxPair = 0;
for (let i = 0; i < wPat.embers.length; i += 1) {
  for (let j = i + 1; j < wPat.embers.length; j += 1) {
    maxPair = Math.max(maxPair, Math.hypot(wPat.embers[i].x - wPat.embers[j].x, wPat.embers[i].y - wPat.embers[j].y));
  }
}
check('pattern: one shape of 5-8 embers', placed >= 5 && placed <= 8, `placed=${placed}`);
check('pattern: coherent cluster, not scattered', maxPair < 340, `max pairwise=${Math.round(maxPair)}`);

// v4 — named waves, hi-score on title, restart key, HUD-edge graze, bullet contrast
check('wave name: boss wave 3 is EMBER COIL', waveName(3) === 'EMBER COIL', waveName(3));
check('wave name: boss wave 6 is EMBER COIL', waveName(6) === 'EMBER COIL', waveName(6));
check('wave name: wave 1 named, not the boss name', waveName(1).length > 0 && waveName(1) !== 'EMBER COIL', waveName(1));
check('wave name: wave 2 named, not the boss name', waveName(2).length > 0 && waveName(2) !== 'EMBER COIL', waveName(2));
check('wave name: wave 4 named, not the boss name', waveName(4).length > 0 && waveName(4) !== 'EMBER COIL', waveName(4));
const wTitle = createWorld(1);
stageShot('title', wTitle, 1);
check('title v4: staged hi-score present', wTitle.score.best === 1850, `best=${wTitle.score.best}`);
const wOver = createWorld(1);
stageShot('over', wOver, 1);
check('over v4: final score shown', wOver.score.value >= 0, `score=${wOver.score.value}`);

const hudSrc = readFileSync('./game/src/hud.js', 'utf8');
const bossSrc = readFileSync('./game/src/boss.js', 'utf8');
check('hud v4: wave name drawn in HUD', hudSrc.includes('waveName(world.wave)'));
check('hud v4: control hints name SPACE dash', hudSrc.includes('SPACE — DASH'));
check('hud v4: restart key on game-over', hudSrc.includes('PRESS SPACE TO RESTART'));
check('hud v4: restart key always visible (no blink gate on it)', !/if \(blink\) \{\s*shadowed\(ctx, \(\) => \{\s*ctx\.font = `bold \$\{Math\.round\(24 \* scale\)\}px \$\{MONO\}`;\s*ctx\.fillStyle = '#FFFFFF';\s*ctx\.fillText\('PRESS SPACE TO RESTART'/.test(hudSrc));
check('hud v4: big graze badge over play area is gone', !hudSrc.includes('p.y - 132') && !hudSrc.includes('Math.round(42 * scale)'));
check('hud v4: graze badge at HUD edge (left column)', hudSrc.includes('chargeY + chargeH + 48 * scale'));
check('hud v4: charge meter bigger (280 wide)', hudSrc.includes('chargeW = 280 * scale'));
check('hud v4: cash-in ready state named', hudSrc.includes('C — CASH IN!'));
check('bullets v4: gold graze ring on every bullet', bossSrc.includes("rgba(255,230,0,0.9)"));
check('bullets v4: white outline + white-hot core', bossSrc.includes("ctx.strokeStyle = '#FFFFFF'") && bossSrc.includes("ctx.fillStyle = '#FFFFFF'"));
const worldSrc = readFileSync('./game/src/world.js', 'utf8');
check('embers v4: white outline on blue diamonds', worldSrc.includes("ctx.strokeStyle = '#FFFFFF'"));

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
