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
never free, it burns oil and time. Lost? Strike the lantern bell: the
**Echo Ping** hears the way out.

## How it plays

- **A maze that reads at a glance** — corridors are always bright: pale
  cream/sand where you've explored, clear mid-teal in the fog, vivid blue
  where flooded. Walls are near-black navy with a pale rim, so wall vs
  corridor is instant even shrunk. Your visited route is a bold amber
  breadcrumb trail, and the keeper is big, white-outlined, glowing, with a
  pulsing ring and a **YOU** tag. The exit's coral beacon beam and EXIT
  label are always findable.
- **Echo Ping (Q)** — burn 6 lantern oil (−25 score, 5s cooldown) to light
  the true shortest route to the EXIT as a glowing yellow dotted trail for
  4 seconds. It respects locked gates, and wraiths lurking within 3 cells
  of the route are startled back 2 cells. Always available, never free:
  pinging your way home starves the lantern.
- **Exit compass** — the sidebar always shows an arrow and the true walking
  distance ("EXIT 23 cells NE"), computed by BFS around locked gates, so it
  never promises a shortcut you can't take. A legend row (YOU / EXIT /
  flooded / echo route) keeps every marker honest.
- **A map that fills as you go** — the sidebar CHART starts blank and is
  drawn tile by tile as you explore, with player/exit/key/shard markers,
  the echo route, and a live "% charted".
- **A run timed and counted** — big TIMER and STEPS with par targets, live
  SCORE, shards/keys, lantern-oil, flood and stamina meters.
- **Harder for a reason** — mazes grow, wraiths multiply, gates guard
  shortcuts (never the only way), and the flood seeps in from the low
  corners tile by tile. Standing in risen water drains oil fast.
- **Tools that change your route** — **Q** echo ping, **F** flare reveals
  the chart and scares wraiths back, **C** chalk marks dead ends, **R**
  recall rope hauls you to the entrance for 250 score. All four tool cards
  are clickable; limited charges (echo costs oil instead), frugality pays.
- **Wraiths step when you step** — thinking is safe, wandering is not. A
  catch costs oil and scatters shards.
- **Scoring** — shards, keys and gates, plus bonuses for beating par time
  and steps, oil left, tools kept, and a full shard set. Rank S/A/B/C per
  depth, campaign total across all five, best score saved locally.
- Synthesized WebAudio only (steps, splashes, shard chimes, gate clang,
  wraith sting, echo bell and its return, exit arpeggio, low stone drone).
  **M** mutes.

## Controls

| Input | Action |
|---|---|
| WASD / arrows | Move (hold to keep going) |
| Shift | Sprint (stamina) |
| Click a floor tile | Auto-walk the charted route (any key cancels) |
| Q / click ECHO card | Echo Ping: route to EXIT lit 4s, −6 oil |
| F / C / R (or click card) | Flare / chalk / recall rope |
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
with all gates shut and every key is reachable before its gate. The same
BFS powers auto-walk, wraith hunting, the compass, and the Echo Ping.

## Run it

```sh
node serve.ts
# open http://localhost:8137/
```

No build step, no dependencies, no network requests: `game/index.html` plus
plain ES modules under `game/src/`. Staged screenshot states live at
`?shot=cover|play|deep|end&seed=N` (play fires a real Echo Ping).

## Verified

Self-test in Node against the pure-logic modules (`maze.js`, `state.js`):

- 1,000 mazes (seeds 1–200 × 5 depths): **1,000/1,000 solvable** — exit
  reachable with gates shut, every key reachable before its gate, every
  feature on floor; 1,600 gates and 1,600 keys placed.
- Determinism: **1,000/1,000** identical maze hashes on regeneration.
- Solution lengths: min 20, average 82.0, max 210 steps.
- Echo Ping from the entrance (seeds 1–40 × 5 depths): **200/200** routes
  reach the EXIT, **200/200** respect locked gates, cooldown blocks an
  immediate re-ping and a ping after 5s succeeds; compass distance exact
  vs BFS in **200/200**.
- 200 simulated full runs (seeds 1–40 × 5 depths) following BFS routes:
  **200/200 cleared**; echo/flare/chalk tools exercised in every run,
  recall spot-check OK.

See `methodology.md` for the design and scoring details.

<sub>Entered on [make.fun](https://make.fun/?ref=m4psg5rh&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
