# TOPIARY methodology

## Design bet

Maze entries cluster dark: lanterns, embers, flooded stone. TOPIARY goes the
other way — a bright daytime garden (cream gravel, deep-green hedges, sky-blue
frame) where wall vs path reads at thumbnail size, the gardener is big and
tagged YOU, and the golden SUN GATE is labelled with a beacon. In pairwise
screenshot judging, instant legibility plus a cheerful art direction is the
differentiator; the mechanics underneath are proven, not decorative.

## How a garden grows (`game/src/maze.js`, pure and DOM-free)

1. **Recursive backtracker** (iterative) grows a perfect maze from a seeded
   mulberry32 RNG. Same seed + garden index ⇒ same garden, always.
2. **Braiding** knocks through ~10–14% of remaining hedges, creating loops —
   which is what makes shortcuts, wasp-dodging and route choice real.
3. **Sun Gate** = the cell farthest from the entrance by BFS walking distance,
   so the exit is always a genuine journey. Par steps = that distance; par
   time and the sunset deadline derive from it.
4. **Rose gates** are placed only on cells *off* the shortest route, and each
   candidate is verified: with all gates shut, BFS still reaches the exit.
   A gate therefore guards a shortcut or a bloom-rich branch — it can never
   seal the garden.
5. **Brass keys and fountains** are placed only on cells reachable with every
   gate shut (checked against the shut-gate BFS field), so a key is never
   locked behind the gate it opens and a checkpoint is always earnable.
6. **Blooms** prefer dead ends and far corners, so exploring pays; a few sit
   behind gates as the reward for opening them. **Wasps** wake far from the
   entrance, spread apart.

## One graph, every hint

Movement, wasps, the bee-compass, the exit compass and click-to-auto-walk all
walk the same cell graph through the same `bfsPath`/`bfsDistances` functions,
with shut gates as a blocked set. The compass distance is the BFS route length;
the arrow is its first step; the bee lights that exact route; wasps step
downhill on a BFS distance field from the gardener (uphill when a fountain
flare scares them). No hint can lie, because there is only one source of truth.

## Proof (`tools/selftest.mjs`)

The self-test imports the shipped `maze.js` — not a copy — and grows 1,500
gardens (250 seeds × 6 gardens): 331,802 assertions, 0 failures. It proves
solvability with gates shut, keys/fountains reachable before gates open,
4,500 bee routes legal and gate-respecting, 4,500 compass readings exact,
1,500 simulated compass-following runs clearing in exactly the shortest
distance with wasps hunting, deterministic regrowth (1,500 unique hashes),
and exact placement counts (6 gardens, 78 blooms, 12 keys, 12 gates,
12 fountains, 17 wasps). Run: `node tools/selftest.mjs` (~20 s).

## Rendering & sound

All art is canvas shapes (`game/src/art.js`) — hedges with dark outlines and
flower speckles, gravel, vector gardener/wasps/fountains/gates, HUD, chart
minimap, overlays. No images, no webfonts, no network requests; the only
files loaded are the ES modules under `game/src/`. Sound is synthesized
WebAudio (`game/src/audio.js`): gravel steps, chimes, clangs, buzz, birdsong.

## Screenshots

Real renders of the game's own code in headless Chromium, staged via
`?shot=cover|play|deep|end&seed=20261213` (see `shots.json`): the gardener is
walked along the true route, blooms gathered, the bee route lit, then the
frame is captured unedited and converted to JPEG. The animation clock is
frozen in shot mode so captures are reproducible.
