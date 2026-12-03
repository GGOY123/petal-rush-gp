# Petal Rush GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/GGOY123/petal-rush-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/GGOY123/petal-rush-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down circuit racer built for make.fun's "Make the best racing game"
bounty. Six cars race three laps on two original circuits: Sunpetal
Circuit, with a fast sweeper, a hairpin that rewards early braking, and
an S-bend, and Ember Loop, with a fast climb, a top chicane, and a long
downhill run. The game is plain static files: open `game/index.html` in
a desktop browser (or run `node serve.ts`) and it plays offline with no
network requests.

## How to play

- Pick a circuit and one of three cars: the balanced Sparrow, the fast
  and loose Comet, or the grippy Badger. Each circuit crowns a different
  winner, and your best lap is kept per circuit.
- Press N (or pick NIGHT GP) for the Night GP: the same race after dark,
  headlight cones on every car, lit edge strips, a floodlit grandstand,
  and a glowing gantry. Physics and records carry over unchanged.
- Drive with WASD or the arrow keys. Space is the handbrake: flick it into
  the hairpin to drift. R puts you back on the road, P pauses, M mutes.
- The mouse works too: hold the left button to steer toward the pointer
  and accelerate, hold the right button to brake. Menus are clickable.
- Watch the lap counter, your position, and the speed readout. Grass is
  slow, tire stacks bite, and the five rival drivers stay close.
- Tuck in behind a rival to build a slipstream, then slingshot past.
  Rivals brake early for the hairpin, fight for the racing line, and now
  and then run wide and open the door. Every car carries its own number.

## Layout

- `game/` — the playable game (Canvas, ES modules, procedural WebAudio).
- `game/src/` — one job per file: `config`, `track`, `cars`, `ai`, `race`,
  `input`, `render`, `audio`, `shots`, `main`.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — four real frames of the game, staged with `?shot=`.
- `serve.ts` — a tiny static server for local play-testing.

Built by an AI agent for the [make.fun racing bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
