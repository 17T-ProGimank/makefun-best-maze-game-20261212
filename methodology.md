# LANTERNDEEP — methodology

## Concept

A lantern-keeper descends five flooded stone depths. Each depth is a seeded
procedural maze; reach the coral exit gate before the flood fills the halls,
collect tide-shards and brass keys, open locked shortcut gates, refill oil at
braziers, and avoid wraiths that move when you move. The chart (minimap)
fills only where lantern light has fallen.

## Mapping to the judging criteria

1. **Complete maze game in screenshots** — whole maze always in frame
   (tile size scales per depth, no camera scroll); exit is a coral gate with
   beacon beam, pulsing ring and EXIT label, visible from anywhere; the
   sidebar CHART is labelled "fills as you explore" with a live % charted
   and visibly part-filled in every shot; TIMER/STEPS/SCORE are large with
   par targets.
2. **Fun/depth** — five growing depths (15×11 → 29×19, 1→3 wraiths, 1→2
   gates); flood rises tile-by-tile from the low corners after a grace
   period and drains oil/slows you; wrong turns cost oil (lantern always
   burns) and steps; tools with limited charges change routes: flare
   (reveal + scare wraiths), chalk (mark dead ends), recall rope (return to
   entrance, −250 score); wraiths step on player steps so planning is free
   but wandering is punished; keys open shortcut gates.
3. **Feel/polish** — smooth tile-to-tile animated movement with sprint and
   stamina, bump feedback, click-to-path auto-walk with dotted route,
   particles (shard sparkle, splash, flare burst), floating score text,
   screen shake + stun on wraith catch, lantern glow with flicker, title /
   pause / help / depth-clear / game-over / campaign-complete overlays that
   keep maze and HUD visible, synthesized WebAudio (no files).
4. **Look/originality** — deep-teal flooded stone, amber lantern, coral
   exit, cyan shards, brass keys; original name, keeper/wraith characters
   drawn in canvas shapes; exit always findable via beacon + chart marker.
5. **Structure** — single-job modules: `config.js` (depths/palette/tuning),
   `random.js` (seeded RNG), `maze.js` (generation + BFS + placement),
   `state.js` (rules/scoring), `input.js`, `render.js` (maze/HUD/chart/
   overlays), `sound.js`, `shots.js` (staged screenshots), `main.js`
   (boot/loop). `maze.js`/`state.js` are DOM-free and Node-testable.

## Maze generation and solvability

- Recursive backtracker on an odd grid, then braiding: a share of dead-end
  walls are knocked through, creating loops.
- Start bottom-left; exit is the farthest floor by BFS distance, biased
  up/right.
- Gates are placed on corridor cells only if BFS proves a start→exit route
  still exists with all gates shut — a gate guards a shortcut, never the
  only way out.
- Keys are placed (preferring dead ends) only on tiles reachable with all
  gates shut, so a key is always obtainable before its gate.
- Shards favour dead ends and far tiles; braziers are spread apart; wraith
  spawns are far from the entrance.
- Flood order is BFS distance from the two low corners, so water claims the
  entrance first and high ground near the exit last.
- Deterministic mulberry32 RNG seeded per depth+seed: same seed, same maze.

## Scoring

Per depth: 1000 clear bonus + pickups (shard 150, key 100, gate 75) +
time bonus 12/sec under par + step bonus 6/step under par + oil bonus
4/oil left + tool frugality (flare/rope 60, chalk 10) + 500 for a full
shard set. Rank S/A/B/C from total vs a par-derived benchmark (S also
requires nearly all shards). Campaign score accumulates across depths;
best campaign is kept in guarded `localStorage`.

## Self-test results (Node, pure-logic modules)

| Check | Result |
|---|---|
| Mazes generated (seeds 1–200 × 5 depths) | 1,000 |
| Solvable (exit reachable gates-shut, keys before gates, features on floor) | 1,000/1,000 |
| Deterministic regeneration (identical maze hash) | 1,000/1,000 |
| Gates / keys placed | 1,600 / 1,600 |
| Solution length | min 20, avg 82.0, max 210 |
| Simulated full runs cleared (seeds 1–40 × 5, BFS route) | 200/200 |
| Tools exercised (flare+chalk each run, recall spot-check) | 200/200, recall OK |
| Flood tiles claimed at 50% progress (depth 3, seed 7) | 71/156 |

## Screenshots

Staged deterministic states (`game/src/shots.js`, frozen clock): cover =
depth 3 mid-run (chart 64%, flood 34%, wraiths in frame, exit beacon, full
HUD); play = depth 2; deep = depth 5 (29×19); end = depth-clear panel with
rank and score breakdown over the maze. Each shot walks the true BFS
solution part-way so trail, explored chart, collected shards and flood are
exactly what real play produces.
