# best-arcade-game-20261201-2000

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/xclouds8/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/xclouds8/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

EMBER RUN — a top-down dodge-and-collect arcade game in vanilla JS on canvas: steer a small ember, grab fuel to keep your flame alive, dodge wraiths, and chain near-misses into a graze multiplier. Score on top, lives in the corner, wave number climbing, game over with final score, instant restart.

## Run it

```sh
node serve.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>

## The game

Top-down dodge-and-collect arcade game. Vanilla JS, 2D canvas, zero network,
WebAudio synth SFX, all art drawn in canvas.

**One rule:** your flame IS your life. Collect **blue embers** to feed it, dodge
**red wraiths**. Your flame shrinks over time and on hits — flame out and you die.
Graze a wraith (near-miss) to build a x2 / x4 / x8 multiplier. SPACE or click to
dash. Embers near a wraith pay double.

- Move: WASD / arrow keys · Dash: SPACE / click · Start & restart: SPACE · Pause: P
- Waves escalate every 22s; dashers (telegraphed lunge) join from wave 3, weavers
  from wave 5. Death freezes 200ms with the killer outlined and the cause named
  ("STRUCK BY DASHER"), then SPACE restarts instantly.
- HUD on every frame: SCORE (top-left), WAVE (top-center) with a progress bar to
  the next wave, LIVES as flame icons (top-right), flame meter, a STREAK counter
  for the live graze chain, dash readiness, CREDIT counter, P — PAUSE footer.
  Best score persists in localStorage and shows on the title and game-over screens.

## Screenshots (deterministic staging)

`game/src/shots.js` plays the real rules forward from a seed:
`?shot=cover|wave|over|title&seed=1` (+ `&variant=b` for the high-contrast
dusk-forward cover pass). The cover is seed 10 at wave 3 (dashers in the field,
full 3 lives). See `shots.json`.

## Build the entry dossier

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Structure

```
game/
  index.html
  src/
    config.js   tuning + palette + render clock
    random.js   seeded RNG (mulberry32)
    world.js    arena state, waves, collisions, graze, death
    player.js   flame keeper: move, dash, flame-as-life
    enemy.js    wraith types (chaser / dasher / weaver) + telegraphs
    score.js    points, risk bonus, floaters
    hud.js      HUD, title screen, game-over screen, pause overlay
    audio.js    WebAudio synth SFX
    input.js    keyboard + pointer, incl. P pause
    shots.js    deterministic ?shot= staging
    main.js     screen state machine + fixed-step loop + persistent best
```
