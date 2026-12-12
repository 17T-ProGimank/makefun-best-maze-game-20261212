# makefun-best-maze-game-20261212

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/17T-ProGimank/makefun-best-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/17T-ProGimank/makefun-best-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# LANTERNDEEP — Chart the Flooding Maze

You are the lantern-keeper of five flooded stone depths. Each depth is a
freshly generated maze: reach the coral **EXIT** gate before the flood rises,
gather **tide-shards**, spend **brass keys** on locked shortcut gates, and
keep your lantern lit while **wraiths** hunt your footsteps. Your **chart**
fills in only where your lantern light has actually fallen — a wrong turn is
never free, it burns oil and time.

## How it plays

- **The maze you can see** — the whole depth fits the viewport: beveled
  stone, braziers, chalk marks, your dotted trail, and the exit's coral
  beacon beam, always findable.
- **A map that fills as you go** — the sidebar CHART starts blank and is
  drawn tile by tile as you explore, with player/exit/key/shard markers and
  a live "% charted".
- **A run timed and counted** — big TIMER and STEPS with par targets, live
  SCORE, shards/keys, lantern-oil, flood and stamina meters.
- **Harder for a reason** — mazes grow, wraiths multiply, gates guard
  shortcuts (never the only way), and the flood seeps in from the low
  corners tile by tile. Standing in risen water drains oil fast.
- **Tools that change your route** — **F** flare reveals the chart and
  scares wraiths back, **C** chalk marks dead ends, **R** recall rope hauls
  you to the entrance for 250 score. Limited charges, frugality pays.
- **Wraiths step when you step** — thinking is safe, wandering is not. A
  catch costs oil and scatters shards.
- **Scoring** — shards, keys and gates, plus bonuses for beating par time
  and steps, oil left, tools kept, and a full shard set. Rank S/A/B/C per
  depth, campaign total across all five, best score saved locally.
- Synthesized WebAudio only (steps, splashes, shard chimes, gate clang,
  wraith sting, exit arpeggio, low stone drone). **M** mutes.

## Controls

| Input | Action |
|---|---|
| WASD / arrows | Move (hold to keep going) |
| Shift | Sprint (stamina) |
| Click a floor tile | Auto-walk the charted route (any key cancels) |
| F / C / R | Flare / chalk / recall rope |
| P or Esc | Pause |
| H | Keeper's handbook |
| M | Mute |
| 1–5 on title | Pick a starting depth |
| Enter | Descend / next depth / retry |

## The five depths

| # | Depth | Maze | Shards | Gates | Wraiths | Par |
|---|---|---|---|---|---|---|
| 1 | The Shallows | 15×11 | 6 | 1 | 1 | 1:15 · 70 steps |
| 2 | Tidebound Halls | 19×13 | 8 | 1 | 2 | 1:45 · 105 steps |
| 3 | The Drowned Choir | 23×15 | 10 | 2 | 2 | 2:20 · 145 steps |
| 4 | Brassdeep Vaults | 25×17 | 12 | 2 | 3 | 2:55 · 185 steps |
| 5 | The Lantern Abyss | 29×19 | 14 | 2 | 3 | 3:40 · 240 steps |

Mazes are generated with a seeded recursive backtracker plus braiding
(loops, so locked gates block shortcuts rather than sealing the exit), and
every placement is verified by breadth-first search: the exit is reachable
with all gates shut and every key is reachable before its gate.

## Run it

```sh
node serve.ts
# open http://localhost:8137/
```

No build step, no dependencies, no network requests: `game/index.html` plus
plain ES modules under `game/src/`. Staged screenshot states live at
`?shot=cover|play|deep|end&seed=N`.

## Verified

Self-test in Node against the pure-logic modules (`maze.js`, `state.js`):

- 1,000 mazes (seeds 1–200 × 5 depths): **1,000/1,000 solvable** — exit
  reachable with gates shut, every key reachable before its gate, every
  feature on floor; 1,600 gates and 1,600 keys placed.
- Determinism: **1,000/1,000** identical maze hashes on regeneration.
- Solution lengths: min 20, average 82.0, max 210 steps.
- 200 simulated full runs (seeds 1–40 × 5 depths) following BFS routes:
  **200/200 cleared**; flare/chalk/recall tools exercised in every run.

See `methodology.md` for the design and scoring details.

<sub>Entered on [make.fun](https://make.fun/?ref=m4psg5rh&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
