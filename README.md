# best-turn-based-tactics-game-20261213-1600
[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/lpy214/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/lpy214/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# 🏮 Ashen Lanterns — turn-based tactics on the drowned causeway

Lead six lantern-keepers — **Warden, Lancer, Archer, Spark, Mender and Scout** — across a flooded causeway held by the drowned toll-keepers. A complete 4-mission tactics campaign in plain static files: no build step, no network requests, no external assets. Every sprite is drawn in canvas code and every sound is synthesised with WebAudio.

## The campaign

1. **The Toll Causeway** — rout the toll-keepers among floodwater and lantern pines.
2. **Forest of Bells** — seize the lantern shrine before the drowned close in.
3. **The Flooded Archive** — cross plank bridges and destroy the Archive Warden (reinforcements rise on turn 3).
4. **Court of the Drowned Regent** — kill the Regent on his shrine steps.

Heroes gain XP and levels, keep half-healed HP between missions, and earn score for damage, kills, speed and keeping everyone alive (1–3 stars per mission).

## Tactics that matter

- **Combat forecast before you commit** — hover any target to see damage, hit %, crit chance, counterattack, and *why* (pine cover −20%, high step +10%, flanking, terrain DEF, shieldwall).
- **Terrain** — lantern pines give cover, high steps sharpen attacks, broken pillars block arrows and movement, marsh costs 3 to cross, floodwater is impassable, shrines mend and can be seized.
- **Flanking** — each ally beside your target adds +10% hit and +1 damage.
- **Six distinct abilities (Q)** — Shieldwall (guard aura), Piercing thrust (ignores DEF/cover), Long volley (range 4), Ember nova (area blast, cooldown), Lantern mend (big heal), Slip away (act, then move again).
- **Utility enemy AI** — the drowned evaluate every reachable tile × target: expected damage, kills, terrain, flanking, objective pressure, and the danger of standing there next phase. They hunt your fragile units and finish the wounded.
- Move-range and path previews, target rings, turn-order roster, battle log, damage floaters, projectiles, phase banners, undo-move, and a help overlay.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `index.html`. Desktop Chrome, keyboard + mouse.

Useful URL parameters: `?seed=42` replays a battle deterministically; `?auto=1` lets the AI play both sides through the whole campaign (self-play proof); `?shot=cover|title|enemy|victory` stages the screenshot moments.

## Controls

| Input | Action |
|---|---|
| Click hero / `1`–`6` / `Tab` | Select hero |
| Click blue tile | Move (path previews on hover) |
| Click red-ringed enemy | Attack (forecast shows on hover first) |
| Click green-ringed ally | Mend (Mender) |
| `Q` | Ability |
| `E` | End turn — enemy phase runs |
| `U` | Undo move |
| Arrows / `WASD` + `Enter` | Keyboard cursor + confirm |
| `Esc` | Cancel / deselect |
| `?` | Help overlay |
| `M` | Mute |

## Layout

```
game/index.html        page shell (canvas + status line)
game/src/config.js    board, terrain, unit classes, 4 missions
game/src/state.js     campaign/battle state, XP and carry-over
game/src/rules.js     movement ranges, line of sight, forecast, combat, win/lose
game/src/ai.js        utility AI (enemy phase + self-play)
game/src/render.js    all canvas drawing: terrain, silhouettes, overlays, screens
game/src/main.js      game flow, input wiring, enemy phase, ?auto=1 proof
game/src/input.js     pointer/keyboard translation
game/src/audio.js     WebAudio-synthesised sound effects
game/src/random.js    deterministic seeded PRNG
game/src/shots.js     deterministic screenshot staging
main.ts / serve.ts     dossier builder entry / local static server
screenshots/           4 real browser renders (cover first)
```

<sub>Entered on [make.fun](https://make.fun/?ref=g0cnq9c3&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
