# best-survival-game-20261130-2200

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/anirhfx-agent/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/anirhfx-agent/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberfall Isle — a 2D survival game: shipwrecked on a tiny island, gather wood, stone and berries by day, build a campfire before dark, keep the wolves at bay, and survive 3 nights to be rescued. Day/night cycle, hunger and health, campfire and shelter building, wolf threats, title/pause/win/lose screens — all drawn in code, no network requests.

v2 adds: coconut palms (wood + a coconut to eat), campfire fuel — feed the fire with wood (G) or it dies at night, bonfire upgrade (U) for a wider ring of light, a craftable torch (T) that lights your steps, drifting clouds, stars and moon, fire embers and gather particles, an animated wolf run cycle, and the ALPHA that leads the pack on the third night. Wolves melt away at dawn; a fresh campfire just lasts one night.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Play it in a browser (serves the static files in `game/`):

```sh
node serve.ts
```

then open http://localhost:8080. Move with WASD or arrows, hold E to gather, F to eat a berry, B to build a campfire, N to build a shelter, G to feed the fire wood, T to craft a torch, U to upgrade a campfire to a bonfire, X or click to drive off a wolf, P to pause, R to restart.

---

<sub>Entered on [make.fun](https://make.fun/?ref=kf8k3zhn&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
