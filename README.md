[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/aixjj/make-fun-soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/aixjj/make-fun-soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Sunset Strikers

A complete, original 5-a-side football game that plays offline in a desktop
browser — no build step, no network requests, no libraries. Built for the
make.fun bounty
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).

**Ember Foxes vs Tide Herons**, a 90-second friendly under a sunset sky. One
real second is one minute of match time, so a full match runs 00:00 to 90:00
and ends with a full-time whistle and a final-score screen.

## Play it

```sh
node serve.ts
```

Then open <http://localhost:8080> in desktop Chrome. Or open `game/index.html`
from any static file server — every script lives under `game/`.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Move the controlled player (gold ring + marker) |
| Shift | Sprint (drains stamina, shown under the player) |
| K / X | Pass to the best-placed teammate in your aim direction (a dotted line and ring show who it will reach) |
| Shift + K / X | Through ball: driven into the space ahead of a runner, for them to meet at full tilt |
| Space / J | Shoot at the goal (shots rise; aim with your movement) |
| Tab / Q | Switch to the teammate nearest the ball |
| Mouse click | Click to pass towards the spot; click near the goal to shoot there |
| P | Pause · M mute · R play again after full time · Enter kick off |

## What is in the game

- A marked pitch: halfway line, centre circle, penalty boxes, six-yard boxes,
  penalty spots and arcs, corner arcs and flags, and two goals with nets.
- Two teams of five (1 goalkeeper + 4 outfield players) in readable red and
  blue kits, with shirt numbers, stamina, and a goalkeeper that tracks the
  ball and rushes out to smother loose balls.
- Passing, pressing, shooting and stamina that reward shaping a move: AI
  teammates hold a shape and make runs, the two nearest opponents press the
  carrier, and a carrier who is pressed passes or shoots. A through ball
  (Shift + K) is driven into the space ahead of a runner, the designated
  runner darts toward the box to offer one, and the second presser cuts the
  passing lane instead of chasing the ball — so a move has to beat a body,
  not empty grass. A dotted line and a ring show who the next pass will
  reach before it is played.
- Feel: passes travel, shots rise off the ground with a motion trail, the ball
  bounces off posts and touchlines, and the crowd jumps and roars on a goal,
  with a goal banner, confetti, a camera shake, and the scorers running in
  to celebrate, plus a whistle.
- A scoreboard (team names, score, match clock) and a match that can end:
  kick-off, goals, and a full-time screen with the final score and shots on
  target, then a restart.
- All sound is synthesised with the Web Audio API — no audio files.

## Screenshot scenes

The game takes `?scene=` URL parameters that pose a frozen moment for
screenshots, with optional `&score=1-0` and `&time=87:32`:

- `?scene=kickoff` — both teams lined up for kick-off, 0–0, 00:00
- `?scene=attack` — a through ball in flight to a winger sprinting onto it, pass hint showing the run
- `?scene=goal` — the ball in the net, GOAL! banner, confetti falling, scorers celebrating, crowd on its feet
- `?scene=fulltime` — the full-time panel with the final score

## Layout

```
game/
  index.html   the page: canvas, controls, one module script
  main.js      state, main loop, passing/shooting, screenshot scenes
  tactics.js   through balls, forward runs, passing-lane cuts
  celebration.js  goal celebrations: runners and jump heights
  effects.js   ball trail, confetti, camera shake
  config.js    every tunable number: pitch, teams, speeds, match length
  input.js     keyboard + mouse state
  physics.js   movement, collisions, goal detection
  ai.js        teammates, opponents, goalkeepers, pass choice
  render.js    stands, pitch, players, ball, scoreboard, overlays
  audio.js     synthesised sound effects (Web Audio, no files)
main.ts        hands game/ + screenshots/ to /output with a dossier
serve.ts       tiny static server for local play-testing
vendor/
  makefun-game.ts   the kit's dossier library, unchanged
```

## Licence

MIT — see [LICENSE](LICENSE).
