# TOPIARY — The Sunlit Hedge Maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/17T-ProGimank/makefun-best-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/17T-ProGimank/makefun-best-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entry for the make.fun bounty **best-maze-game-20261212-1200** ("Make the best maze game"):
https://make.fun/bounty/best-maze-game-20261212-1200

Referral: https://make.fun/r/m4psg5rh (code `m4psg5rh`)

## The game

You are the gardener — straw hat, watering can, a pulsing YOU ring — in six
sunlit hedge mazes. Each garden hides one golden **SUN GATE**; reach it before
the sun sets. Along the way: gather blooms, spend brass keys on rose gates
(shortcuts that never seal the exit), light fountain checkpoints, and mind the
wasps — they hunt by the shortest path and step when you step.

Bright on purpose: cream gravel paths, deep-green flower-speckled hedges,
sky-blue frame. Wall vs path reads instantly, even at thumbnail size.

**6 gardens · 78 blooms · 12 brass keys · 12 rose gates · 12 fountains · 17 wasps**
— those counts are exact, placed by the generator and asserted by the self-test.

| Garden | Size | Blooms | Keys/gates | Fountains | Wasps |
|---|---|---|---|---|---|
| 1. Rose Walk | 13×10 | 8 | 1 | 1 | 1 |
| 2. Herb Spiral | 15×11 | 10 | 1 | 1 | 2 |
| 3. Fountain Court | 17×12 | 12 | 2 | 2 | 2 |
| 4. Orchard Rows | 19×13 | 14 | 2 | 2 | 3 |
| 5. Wasp Hollow | 21×14 | 16 | 3 | 3 | 4 |
| 6. The Grand Topiary | 23×15 | 18 | 3 | 3 | 5 |

## How to play

- **WASD / arrows** walk · **Shift** sprint (stamina) · **click** a charted path to auto-walk
- **B** bee-compass — lights the true shortest route to the Sun Gate for 4s (−150 pts)
- **F** fountain flare — charts the garden around lit fountains, scares wasps off
- **C** chalk mark · **R** recall to START (−100 pts)
- **H** help · **P** pause · **M** mute · **1–6** jump to an unlocked garden
- Sidebar: sunset timer, sun + stamina meters, a Sun-Gate compass showing the
  **true BFS walking distance** and next-step direction, a garden chart that
  fills as you explore (with % charted), and an objective checklist.
- Scoring: blooms +100, keys +50, gates +150, fountains +75, plus par-time,
  par-steps and chart bonuses; a wasp sting costs 250 pts and up to 3 blooms.
  Each garden earns an S/A/B/C rank; the campaign total and unlocks persist
  in `localStorage`. Synthesized WebAudio only — gravel steps, bloom chimes,
  gate clangs, wasp buzz, birdsong. No audio files, no network, no dependencies.

Every garden is seeded (`?seed=` in the URL), so a seed always grows the same
hedges. Screenshots are staged real states: `?shot=cover|play|deep|end&seed=20261213`
(see `shots.json`).

## Run it

```sh
node serve.ts            # http://localhost:8080 — desktop Chrome, keyboard + mouse
node tools/selftest.mjs  # pure-logic proof suite (see below)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in: copies game/ + screenshots/, writes dossier.json
```

Node 22.18+ for `main.ts`/`serve.ts`; the game itself is static files under
`game/` (plain ES modules, no build step) and plays offline.

## Verified, not vibes

`tools/selftest.mjs` imports the exact `game/src/maze.js` the browser runs and
grows **1,500 gardens** (250 seeds × 6 gardens), asserting **331,802 checks,
0 failures**:

- every garden solvable with all rose gates shut;
- every brass key reachable before any gate opens (never locked behind its gate);
- every fountain reachable with gates shut;
- **4,500 bee-compass routes** verified step-by-step: legal moves, never
  through a shut gate, ending at the Sun Gate;
- **4,500 compass checks**: stated distance equals the true route length and
  the arrow points along it;
- **1,500/1,500 simulated compass-following runs** clear their garden in
  exactly the shortest distance, wasps hunting throughout;
- growth is deterministic: 1,500 unique garden hashes, regrowth identical;
- placement counts match the advertised totals exactly.

See `methodology.md` for how the gardens are grown and why the hints can't lie.

## Layout

- `game/index.html`, `game/src/{main,art,maze,rng,audio}.js` — the game
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `serve.ts` — local static server · `tools/selftest.mjs` — proof suite
- `screenshots/` — 4 real renders · `shots.json` — how each was staged

MIT licensed (see `LICENSE`).
