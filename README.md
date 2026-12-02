# best-arcade-game-20261201-2000

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/xclouds8/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/xclouds8/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

EMBER RUN — a top-down dodge-and-collect arcade game in vanilla JS on canvas: steer a small ember, grab fuel to keep your flame alive, dodge wraiths, and chain near-misses into a graze multiplier. Every 3rd wave a three-phase boss arrives firing readable bullet rings and spirals — graze to fill your charge meter, then cash it in (C) for a score bomb. Score on top, lives in the corner, wave number climbing, game over with final score, instant restart.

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

- Move: WASD / arrow keys · Dash: SPACE / click · Start & restart: SPACE · Pause: P · Cash in a full charge: C
- Waves escalate every 22s; dashers (telegraphed lunge) join from wave 3, weavers
  from wave 5. Death freezes 200ms with the killer outlined and the cause named
  ("STRUCK BY DASHER"), then SPACE restarts instantly.
- **BOSS every 3rd wave:** a crowned wraith with a health bar and three phases —
  ring bursts (phase 1), spiral streams (phase 2), aimed bursts + rings (phase 3).
  Dash into it to wound it; a full charge cashed in (C) wounds it more and clears
  every bullet. Boss down pays +500 and drops a ring of embers.
- **CHARGE meter:** grazes and embers fill it; at 100% press C to cash in for
  250 × your graze multiplier, a shockwave that clears all bullets.
- **Patterned embers:** embers arrive in rings, lines, arcs and crosses — routes
  to fly, not scattered dots. A small white ring at the flame's core marks the
  true hitbox, so grazes read as grazes.
- HUD on every frame: SCORE (top-left), WAVE (top-center) with a progress bar to
  the next wave, BOSS health bar under it on boss waves, LIVES as flame icons (top-right), flame meter, a STREAK counter
  for the live graze chain, a CHARGE meter, dash readiness, CREDIT counter, C — CASH IN · P — PAUSE footer.
  Best score persists in localStorage and shows on the title and game-over screens.

## Screenshots (deterministic staging)

`game/src/shots.js` plays the real rules forward from a seed:
`?shot=cover|wave|over|title&seed=1` (+ `&variant=b` for the high-contrast
dusk-forward cover pass). The cover is seed 10 at wave 3 — a boss wave, the
crowned boss at phase 2 with a bullet ring and a full charge meter. The wave
shot is wave 6, also a boss wave. See `shots.json`.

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
    world.js    arena state, waves, collisions, graze, death, cash-in
    player.js   flame keeper: move, dash, flame-as-life, hitbox ring
    enemy.js    wraith types (chaser / dasher / weaver) + telegraphs
    boss.js     three-phase boss + bullet rings, spirals, aimed fans
    patterns.js ember patterns: ring / line / arc / cross
    score.js    points, risk bonus, floaters
    hud.js      HUD, charge + boss bars, title, game-over, pause overlay
    audio.js    WebAudio synth SFX
    input.js    keyboard + pointer, incl. P pause and C cash-in
    shots.js    deterministic ?shot= staging
    main.js     screen state machine + fixed-step loop + persistent best
```
