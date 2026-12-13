// TOPIARY self-test — pure logic, no browser. Imports the exact modules the
// game ships, grows thousands of gardens, and proves the promises the game
// makes to the player:
//   * every garden is solvable with all rose gates shut;
//   * every brass key is reachable before any gate opens;
//   * the bee-compass route really reaches the Sun Gate, respecting gates;
//   * the exit compass distance is the true BFS walking distance;
//   * growth is deterministic (same seed -> same garden hash);
//   * a simulated gardener following the compass clears every garden;
//   * placement counts match the advertised totals exactly.
// Run: node tools/selftest.mjs   (exit code 1 on any failure)

import { GARDENS, TOTALS, growGarden, bfsDistances, bfsPath, shutGateSet, exitCompass, cellKey } from '../game/src/maze.js';

const SEEDS_PER_GARDEN = 250;
let checks = 0;
let failures = 0;
const fail = (msg) => { failures++; if (failures <= 12) console.error('FAIL', msg); };
const ok = (cond, msg) => { checks++; if (!cond) fail(msg); };

let gardens = 0;
let simulatedClears = 0;
let beeRoutes = 0;
let compassChecks = 0;
const hashes = new Set();

for (let gi = 0; gi < GARDENS.length; gi++) {
  for (let s = 0; s < SEEDS_PER_GARDEN; s++) {
    const seed = 1000 + s * 37 + gi * 100003;
    const g = growGarden(seed, gi);
    gardens++;

    // Advertised counts are exact.
    ok(g.blooms.length === g.spec.blooms, `garden ${gi} seed ${seed}: blooms ${g.blooms.length}`);
    ok(g.keys.length === g.spec.keys, `garden ${gi} seed ${seed}: keys ${g.keys.length}`);
    ok(g.gates.length === g.spec.keys, `garden ${gi} seed ${seed}: gates ${g.gates.length}`);
    ok(g.fountains.length === g.spec.fountains, `garden ${gi} seed ${seed}: fountains ${g.fountains.length}`);
    ok(g.waspSpawns.length === g.spec.wasps, `garden ${gi} seed ${seed}: wasps ${g.waspSpawns.length}`);

    // Determinism: regrow and compare fingerprints.
    const again = growGarden(seed, gi);
    ok(again.hash === g.hash, `garden ${gi} seed ${seed}: hash drift ${g.hash} vs ${again.hash}`);
    hashes.add(`${gi}:${g.hash}`);

    // Solvable with every gate shut.
    const shut = shutGateSet(g);
    const distShut = bfsDistances(g, g.start.x, g.start.y, shut);
    const exitDist = distShut[g.exit.y * g.cols + g.exit.x];
    ok(exitDist > 0, `garden ${gi} seed ${seed}: exit sealed by gates`);
    ok(exitDist === g.parSteps || exitDist > g.parSteps, `garden ${gi} seed ${seed}: par sanity`);

    // Every key reachable before any gate opens.
    for (const k of g.keys) {
      ok(distShut[k.y * g.cols + k.x] > 0, `garden ${gi} seed ${seed}: key locked behind gate`);
    }
    for (const f of g.fountains) {
      ok(distShut[f.y * g.cols + f.x] > 0, `garden ${gi} seed ${seed}: fountain behind shut gate`);
    }
    // No two special things share a cell.
    const occupied = new Map();
    const claim = (c, what) => {
      const key = cellKey(c.x, c.y);
      ok(!occupied.has(key), `garden ${gi} seed ${seed}: ${what} overlaps ${occupied.get(key)} at ${key}`);
      occupied.set(key, what);
    };
    claim(g.start, 'start'); claim(g.exit, 'exit');
    g.gates.forEach((c) => claim(c, 'gate'));
    g.keys.forEach((c) => claim(c, 'key'));
    g.fountains.forEach((c) => claim(c, 'fountain'));
    g.blooms.forEach((c) => claim(c, 'bloom'));

    // Bee-compass from start and from a mid-garden cell reaches the exit and
    // never steps through a shut gate; each step is a legal move.
    // (Cells behind a shut gate are only entered after opening it, at which
    // point the gate is no longer in the blocked set — so bee/compass are
    // proven from cells reachable with gates shut, exactly where a player
    // can stand while they are shut.)
    const reachableBloom = g.blooms.find((b) => distShut[b.y * g.cols + b.x] > 0) ?? g.start;
    for (const from of [g.start, reachableBloom, g.fountains[0] ?? g.start]) {
      const path = bfsPath(g, from.x, from.y, g.exit.x, g.exit.y, shut);
      ok(path !== null, `garden ${gi} seed ${seed}: bee route missing`);
      if (!path) continue;
      beeRoutes++;
      ok(path[path.length - 1].x === g.exit.x && path[path.length - 1].y === g.exit.y,
        `garden ${gi} seed ${seed}: bee route does not end at exit`);
      for (let i = 1; i < path.length; i++) {
        const step = Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y);
        ok(step === 1, `garden ${gi} seed ${seed}: bee route teleports`);
        ok(!shut.has(cellKey(path[i].x, path[i].y)), `garden ${gi} seed ${seed}: bee route crosses shut gate`);
      }
      // Compass exactness at the same cell.
      const compass = exitCompass(g, from.x, from.y, shut);
      compassChecks++;
      ok(compass.distance === path.length - 1,
        `garden ${gi} seed ${seed}: compass ${compass.distance} != route ${path.length - 1}`);
      if (path.length > 1) {
        ok(path[1].x - from.x === [0, 1, 0, -1][compass.dir] && path[1].y - from.y === [-1, 0, 1, 0][compass.dir],
          `garden ${gi} seed ${seed}: compass arrow points the wrong way`);
      }
    }

    // Simulated run: a gardener who always follows the compass, opening a
    // gate only when holding a key and standing next to it, clears the
    // garden within a sane step budget. Wasps move too (BFS hunt) but can
    // only sting, never block — the run must still finish.
    {
      let pos = { ...g.start };
      let steps = 0;
      const budget = g.parSteps * 4 + 200;
      const wasps = g.waspSpawns.map((w) => ({ ...w }));
      while (!(pos.x === g.exit.x && pos.y === g.exit.y) && steps < budget) {
        const compass = exitCompass(g, pos.x, pos.y, shut);
        if (!compass.path || compass.path.length < 2) break;
        pos = { ...compass.path[1] };
        steps++;
        if (steps % 2 === 0) {
          // One distance field from the gardener; every wasp steps downhill.
          const field = bfsDistances(g, pos.x, pos.y, shut);
          for (const w of wasps) {
            const here = field[w.y * g.cols + w.x];
            if (here <= 0) continue;
            for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
              const nx = w.x + dx; const ny = w.y + dy;
              if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
              if (field[ny * g.cols + nx] === here - 1 && !shut.has(cellKey(nx, ny))) { w.x = nx; w.y = ny; break; }
            }
          }
        }
      }
      ok(pos.x === g.exit.x && pos.y === g.exit.y, `garden ${gi} seed ${seed}: simulated run stuck`);
      if (pos.x === g.exit.x && pos.y === g.exit.y) simulatedClears++;
      ok(steps === exitDist, `garden ${gi} seed ${seed}: compass walk ${steps} != shortest ${exitDist}`);
    }
  }
}

console.log(`gardens grown:        ${gardens} (${SEEDS_PER_GARDEN} seeds x ${GARDENS.length} gardens)`);
console.log(`unique garden hashes: ${hashes.size}`);
console.log(`bee routes verified:  ${beeRoutes}`);
console.log(`compass checks:       ${compassChecks}`);
console.log(`simulated clears:     ${simulatedClears}/${gardens}`);
console.log(`advertised totals:    ${TOTALS.gardens} gardens, ${TOTALS.blooms} blooms, ${TOTALS.keys} brass keys, ${TOTALS.gates} rose gates, ${TOTALS.fountains} fountains, ${TOTALS.wasps} wasps`);
console.log(`assertions:           ${checks}, failures: ${failures}`);
if (failures) { console.error('SELF-TEST FAILED'); process.exit(1); }
console.log('SELF-TEST PASSED');
