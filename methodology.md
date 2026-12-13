# LANTERNDEEP — methodology

## Concept

A lantern-keeper descends five flooded stone depths. Each depth is a seeded
procedural maze; reach the coral exit gate before the flood fills the halls,
collect tide-shards and brass keys, open locked shortcut gates, refill oil at
braziers, and avoid wraiths that move when you move. The chart (minimap)
fills only where lantern light has fallen. Round 2 adds two navigation
systems — the Echo Ping and the exit compass — and a high-contrast visual
overhaul so the board reads instantly at thumbnail size.

## Mapping to the judging criteria

1. **Complete maze game in screenshots** — whole maze always in frame
   (tile size scales per depth, no camera scroll); corridors are bright
   (pale cream/sand explored, clear mid-teal in fog, vivid blue flooded)
   against near-black navy walls with a pale top rim, so wall vs corridor
   never blends; the player is large (0.42-cell radius) with white outline,
   warm glow, pulsing ring and a YOU tag; exit is a coral gate with light
   beam, pulsing ring and EXIT label, visible from anywhere; the sidebar
   CHART is labelled "fills as you explore" with a live % charted and
   visibly part-filled in every shot; TIMER/STEPS/SCORE are large with par
   targets; a legend row identifies YOU / EXIT / flooded / echo route.
2. **Fun/depth** — five growing depths (15×11 → 29×19, 1→3 wraiths, 1→2
   gates); flood rises tile-by-tile from the low corners after a grace
   period and drains oil/slows you; wrong turns cost oil (lantern always
   burns) and steps; four tools change routes: **Echo Ping (Q)** burns 6
   oil (−25 score, 5s cooldown) to light the true BFS shortest route to
   the EXIT for 4s (locked gates respected) and startles wraiths within
   3 cells of that route back 2 cells — always available but never free,
   so it trades lantern life for certainty; flare (reveal + scare
   wraiths), chalk (mark dead ends), recall rope (return to entrance,
   −250 score), all clickable as HUD cards; the **exit compass** shows a
   live bearing arrow and true BFS walking distance ("EXIT 23 cells NE");
   wraiths step on player steps so planning is free but wandering is
   punished; keys open shortcut gates.
3. **Feel/polish** — smooth tile-to-tile animated movement with sprint and
   stamina, bump feedback, click-to-path auto-walk with dotted route,
   bold amber breadcrumb trail along the visited route, echo rings
   expanding from the keeper with a travelling pulse along the lit route,
   particles (shard sparkle, splash, flare burst), floating score text
   with dark outline, screen shake + stun on wraith catch, lantern glow
   with flicker (shade kept feather-light so corridors stay bright),
   title / pause / help / depth-clear / game-over / campaign-complete
   overlays that keep maze and HUD visible, synthesized WebAudio (no
   files), including the echo bell and its fainter return.
4. **Look/originality** — cream-and-teal corridors, near-black stone,
   amber lantern and trail, coral exit, cyan shards, brass keys, violet
   wraiths, yellow echo route; original name, keeper/wraith characters
   drawn in canvas shapes with white outlines; every actor and pickup is
   sized and outlined to survive screenshot downscaling.
5. **Structure** — single-job modules: `config.js` (depths/palette/tuning
   incl. echo costs), `random.js` (seeded RNG), `maze.js` (generation +
   BFS + placement), `state.js` (rules/scoring/echo/compass), `input.js`,
   `render.js` (maze/HUD/chart/compass/legend/overlays), `sound.js`,
   `shots.js` (staged screenshots), `main.js` (boot/loop/tool routing).
   `maze.js`/`state.js` are DOM-free and Node-testable.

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
- Echo Ping and compass reuse the same BFS with the closed-gate set as
  blocked cells, so both always describe a route the player can walk.

## Scoring

Per depth: 1000 clear bonus + pickups (shard 150, key 100, gate 75) +
time bonus 12/sec under par + step bonus 6/step under par + oil bonus
4/oil left + tool frugality (flare/rope 60, chalk 10) + 500 for a full
shard set. Echo pings cost 6 oil and 25 score each, so navigation help is
paid for twice (oil bonus and score). Rank S/A/B/C from total vs a
par-derived benchmark (S also requires nearly all shards). Campaign score
accumulates across depths; best campaign is kept in guarded `localStorage`.

## Self-test results (Node, pure-logic modules)

| Check | Result |
|---|---|
| Mazes generated (seeds 1–200 × 5 depths) | 1,000 |
| Solvable (exit reachable gates-shut, keys before gates, features on floor) | 1,000/1,000 |
| Deterministic regeneration (identical maze hash) | 1,000/1,000 |
| Gates / keys placed | 1,600 / 1,600 |
| Solution length | min 20, avg 82.0, max 210 |
| Echo Ping routes reach EXIT (seeds 1–40 × 5, from entrance) | 200/200 |
| Echo routes respect locked gates | 200/200 |
| Echo cooldown blocks re-ping; ping after 5s succeeds | 200/200 |
| Compass distance exact vs BFS | 200/200 |
| Simulated full runs cleared (seeds 1–40 × 5, BFS route) | 200/200 |
| Tools exercised (echo+flare+chalk each run, recall spot-check) | 200/200, recall OK |
| Flood tiles claimed at 50% progress (depth 3, seed 7) | 71/156 |

## Screenshots

Staged deterministic states (`game/src/shots.js`, frozen clock): cover =
depth 3 mid-run (bright board, YOU tag, chart part-filled, flood risen,
wraiths in frame, exit beacon, full HUD); play = depth 2 with a real Echo
Ping fired, its yellow route snaking to the EXIT and the ECHO card lit;
deep = depth 5 (29×19); end = depth-clear panel with rank and score
breakdown over the maze. Each shot walks the true BFS solution part-way so
trail, explored chart, collected shards and flood are exactly what real
play produces.
