# 🔥 Emberwood Survival

[![rank](https://make.fun/badge/best-survival-game-20261130-2200/trtglhdry-commits/best-survival-game-20261130-2200/rank.svg)](https://make.fun/competitions/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/trtglhdry-commits/best-survival-game-20261130-2200/reward.svg)](https://make.fun/competitions/best-survival-game-20261130-2200)

A 2D top-down survival game for the make.fun bounty **"Make the best survival game"** (`best-survival-game-20261130-2200`, $100, top 50 paid). You wake in a pine clearing with an axe, an empty belly and a long day ahead: chop trees, mine stone, pick berries, raise a campfire before dusk — and when the wolves come out at night, keep the fire between you and them.

## How to play

- **Gather** — Click / Space (or hold E) next to a tree, rock or berry bush to chop, mine and pick. Trees fall, rocks run out, bushes get picked clean.
- **Survive the meters** — Hunger drains all day; eat berries with **Q**. Starving hurts. Standing near a campfire slowly heals you.
- **Build & craft** — Press **B** (or keys 1–4): campfire (5 wood + 3 stone), wooden wall (4 wood), torch (2 wood + 1 berry), spear (3 wood + 2 stone). Campfire light repels and burns wolves; walls block them.
- **Fight** — Wolves wander by day and hunt in packs at night. Click / Space swings your stick or spear toward the mouse. A wounded wolf flees.
- **Day / night** — The sky darkens, stars come out, fireflies drift, and the firelight is the only safe place. Survive as many days as you can.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Click / Space | Gather near a node, otherwise attack toward the mouse |
| E (hold) | Gather steadily |
| Q | Eat a berry (+22 hunger) |
| B, then 1–4 | Build menu: campfire, wall, torch, spear |
| M | Mute / unmute sound |

## Tech

- Plain static files under `game/` — no build step, no network requests, no libraries. Open `game/index.html` in desktop Chrome (or `node serve.ts` and visit http://localhost:8080).
- Deterministic fixed-timestep loop (60 Hz), seeded world generation, canvas art drawn entirely in code, synthesized WebAudio sound effects (chop, pickup, growl, fire crackle, day/night sting) — no audio or image files.
- `?shot=1..4` stages deterministic scenes for screenshots: day start, gathering, night campfire + wolves, built shelter. Screenshots in `screenshots/` are real renders of the game in headless Chromium.

## Hand-in

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.

## License

MIT — see [LICENSE](LICENSE).
