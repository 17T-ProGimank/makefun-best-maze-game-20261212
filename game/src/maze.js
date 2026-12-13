// TOPIARY garden logic — pure, DOM-free, and shared verbatim between the
// browser game and the Node self-test (tools/selftest.mjs). If it is proven
// here, it is true in the game, because it is literally the same code.
//
// A garden is a grid of cells. Between neighbouring cells there may be a
// hedge wall. Movement, wasps, the bee-compass and the exit compass all walk
// the same cell graph, so every hint the game gives is a real walking route.

import { makeRng, mixSeed, fnv1a } from './rng.js';

export const DIRS = [
  { dx: 0, dy: -1, name: 'north', arrow: '↑' },
  { dx: 1, dy: 0, name: 'east', arrow: '→' },
  { dx: 0, dy: 1, name: 'south', arrow: '↓' },
  { dx: -1, dy: 0, name: 'west', arrow: '←' },
];

/** The six sunlit gardens, smallest to grandest. Counts are real: the game
 *  places exactly these many blooms / keys / gates / fountains / wasps. */
export const GARDENS = [
  { name: 'Rose Walk',     cols: 13, rows: 10, blooms: 8,  keys: 1, fountains: 1, wasps: 1, braid: 0.10 },
  { name: 'Herb Spiral',  cols: 15, rows: 11, blooms: 10, keys: 1, fountains: 1, wasps: 2, braid: 0.11 },
  { name: 'Fountain Court', cols: 17, rows: 12, blooms: 12, keys: 2, fountains: 2, wasps: 2, braid: 0.12 },
  { name: 'Orchard Rows', cols: 19, rows: 13, blooms: 14, keys: 2, fountains: 2, wasps: 3, braid: 0.12 },
  { name: 'Wasp Hollow',  cols: 21, rows: 14, blooms: 16, keys: 3, fountains: 3, wasps: 4, braid: 0.13 },
  { name: 'The Grand Topiary', cols: 23, rows: 15, blooms: 18, keys: 3, fountains: 3, wasps: 5, braid: 0.14 },
];

export const TOTALS = GARDENS.reduce(
  (t, g) => ({
    gardens: t.gardens + 1,
    blooms: t.blooms + g.blooms,
    keys: t.keys + g.keys,
    gates: t.gates + g.keys,
    fountains: t.fountains + g.fountains,
    wasps: t.wasps + g.wasps,
  }),
  { gardens: 0, blooms: 0, keys: 0, gates: 0, fountains: 0, wasps: 0 },
);

const idx = (g, x, y) => y * g.cols + x;
export const cellKey = (x, y) => `${x},${y}`;

/** Neighbours of a cell that are not separated by a hedge. `blocked` is an
 *  optional Set of "x,y" keys (shut rose gates) treated as solid. */
export function openNeighbours(garden, x, y, blocked = null) {
  const out = [];
  const walls = garden.walls[idx(garden, x, y)];
  for (let d = 0; d < 4; d++) {
    if (walls & (1 << d)) continue;
    const nx = x + DIRS[d].dx;
    const ny = y + DIRS[d].dy;
    if (nx < 0 || ny < 0 || nx >= garden.cols || ny >= garden.rows) continue;
    if (blocked && blocked.has(cellKey(nx, ny))) continue;
    out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

/** Breadth-first distances from (sx,sy). Returns Int32Array, -1 = unreachable. */
export function bfsDistances(garden, sx, sy, blocked = null) {
  const dist = new Int32Array(garden.cols * garden.rows).fill(-1);
  const queue = [sx, sy];
  dist[idx(garden, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head];
    const y = queue[head + 1];
    const d0 = dist[idx(garden, x, y)];
    for (const n of openNeighbours(garden, x, y, blocked)) {
      const i = idx(garden, n.x, n.y);
      if (dist[i] === -1) {
        dist[i] = d0 + 1;
        queue.push(n.x, n.y);
      }
    }
  }
  return dist;
}

/** Shortest walking path from a to b (inclusive), or null if none exists.
 *  This one function powers the bee-compass, the exit compass, click-to-walk
 *  and the wasps — so none of them can ever lie about the route. */
export function bfsPath(garden, ax, ay, bx, by, blocked = null) {
  if (ax === bx && ay === by) return [{ x: ax, y: ay }];
  const prev = new Int32Array(garden.cols * garden.rows).fill(-2);
  const queue = [ax, ay];
  prev[idx(garden, ax, ay)] = -1;
  for (let head = 0; head < queue.length; head += 2) {
    const x = queue[head];
    const y = queue[head + 1];
    for (const n of openNeighbours(garden, x, y, blocked)) {
      const i = idx(garden, n.x, n.y);
      if (prev[i] !== -2) continue;
      prev[i] = idx(garden, x, y);
      if (n.x === bx && n.y === by) {
        const path = [];
        let cur = i;
        while (cur !== -1) {
          path.push({ x: cur % garden.cols, y: Math.floor(cur / garden.cols) });
          cur = prev[cur];
        }
        return path.reverse();
      }
      queue.push(n.x, n.y);
    }
  }
  return null;
}

/** Grow one garden. Deterministic in (seed, gardenIndex). */
export function growGarden(seed, gardenIndex) {
  const spec = GARDENS[gardenIndex];
  const { cols, rows } = spec;
  const rng = makeRng(mixSeed(seed, gardenIndex * 7919 + 17));
  // walls[i] is a 4-bit mask, bit d set = hedge on side d. Start fully hedged.
  const walls = new Uint8Array(cols * rows).fill(0b1111);
  const garden = { spec, index: gardenIndex, cols, rows, walls, seed };

  // 1) Recursive backtracker (iterative) — a perfect maze first.
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[idx(garden, 0, rows - 1)] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = cur.x + DIRS[d].dx;
      const ny = cur.y + DIRS[d].dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[idx(garden, nx, ny)]) options.push({ nx, ny, d });
    }
    if (!options.length) { stack.pop(); continue; }
    const { nx, ny, d } = rng.pick(options);
    walls[idx(garden, cur.x, cur.y)] &= ~(1 << d);
    walls[idx(garden, nx, ny)] &= ~(1 << ((d + 2) % 4));
    visited[idx(garden, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }

  // 2) Braiding — knock through some hedges so the garden has loops and
  //    shortcuts instead of one forced corridor. Loops are what make the
  //    bee-compass, wasp-dodging and rose gates interesting.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const d of [1, 2]) { // east + south only: each hedge once
        const nx = x + DIRS[d].dx;
        const ny = y + DIRS[d].dy;
        if (nx >= cols || ny >= rows) continue;
        if ((walls[idx(garden, x, y)] & (1 << d)) && rng.chance(spec.braid)) {
          walls[idx(garden, x, y)] &= ~(1 << d);
          walls[idx(garden, nx, ny)] &= ~(1 << ((d + 2) % 4));
        }
      }
    }
  }

  // 3) Entrance bottom-left; the Sun Gate is the cell farthest (by walking)
  //    from it, so the way out is always a real journey.
  garden.start = { x: 0, y: rows - 1 };
  const fromStart = bfsDistances(garden, garden.start.x, garden.start.y);
  let exit = garden.start;
  let exitDist = -1;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = fromStart[idx(garden, x, y)];
      if (d > exitDist) { exitDist = d; exit = { x, y }; }
    }
  }
  garden.exit = exit;
  garden.parSteps = exitDist;
  // Par time: a brisk walk along the true route, with room to gather blooms.
  garden.parSeconds = Math.round(exitDist * 0.62 + spec.blooms * 2.2 + 18);
  garden.sunSeconds = Math.round(garden.parSeconds * 1.9);

  const mainPath = bfsPath(garden, garden.start.x, garden.start.y, exit.x, exit.y);
  const onMain = new Set(mainPath.map((c) => cellKey(c.x, c.y)));
  const degree = (x, y) => openNeighbours(garden, x, y).length;
  const taken = new Set([cellKey(garden.start.x, garden.start.y), cellKey(exit.x, exit.y)]);
  const freeCells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!taken.has(cellKey(x, y))) freeCells.push({ x, y, d: fromStart[idx(garden, x, y)] });
    }
  }

  // 4) Rose gates: cells OFF the shortest route, so a shut gate can never
  //    seal the Sun Gate — it only guards a shortcut or a bloom-rich branch.
  //    Each candidate is verified: with all gates shut, exit stays reachable.
  garden.gates = [];
  const gateBlocked = new Set();
  const gateCandidates = rng.shuffle(
    freeCells.filter((c) => !onMain.has(cellKey(c.x, c.y)) && degree(c.x, c.y) >= 2 && c.d > 4),
  );
  for (const c of gateCandidates) {
    if (garden.gates.length >= spec.keys) break;
    const trial = new Set(gateBlocked);
    trial.add(cellKey(c.x, c.y));
    const dist = bfsDistances(garden, garden.start.x, garden.start.y, trial);
    if (dist[idx(garden, exit.x, exit.y)] === -1) continue;
    garden.gates.push({ x: c.x, y: c.y, open: false });
    gateBlocked.add(cellKey(c.x, c.y));
    taken.add(cellKey(c.x, c.y));
  }

  // 5) Brass keys — always reachable with every gate still shut, so a key
  //    can never be locked behind the gate it opens. Placed away from start.
  garden.keys = [];
  const keyCandidates = rng.shuffle(
    freeCells.filter((c) => !taken.has(cellKey(c.x, c.y)) && c.d >= Math.max(5, exitDist * 0.25)),
  );
  const reachShut = bfsDistances(garden, garden.start.x, garden.start.y, gateBlocked);
  for (const c of keyCandidates) {
    if (garden.keys.length >= spec.keys) break;
    if (reachShut[idx(garden, c.x, c.y)] === -1) continue;
    if (garden.keys.some((k) => Math.abs(k.x - c.x) + Math.abs(k.y - c.y) < 4)) continue;
    garden.keys.push({ x: c.x, y: c.y, taken: false });
    taken.add(cellKey(c.x, c.y));
  }
  // Extremely defensive fallback (never seen in testing): relax spacing.
  for (const c of keyCandidates) {
    if (garden.keys.length >= spec.keys) break;
    if (taken.has(cellKey(c.x, c.y)) || reachShut[idx(garden, c.x, c.y)] === -1) continue;
    garden.keys.push({ x: c.x, y: c.y, taken: false });
    taken.add(cellKey(c.x, c.y));
  }

  // 6) Fountains — checkpoints spread along the journey's middle distances.
  garden.fountains = [];
  const fountainCandidates = rng.shuffle(
    freeCells.filter((c) => !taken.has(cellKey(c.x, c.y)) && c.d > exitDist * 0.3 && c.d < exitDist * 0.9
      && reachShut[idx(garden, c.x, c.y)] !== -1),
  );
  for (const c of fountainCandidates) {
    if (garden.fountains.length >= spec.fountains) break;
    if (garden.fountains.some((f) => Math.abs(f.x - c.x) + Math.abs(f.y - c.y) < 6)) continue;
    garden.fountains.push({ x: c.x, y: c.y, lit: false });
    taken.add(cellKey(c.x, c.y));
  }
  for (const c of fountainCandidates) {
    if (garden.fountains.length >= spec.fountains) break;
    if (taken.has(cellKey(c.x, c.y))) continue;
    garden.fountains.push({ x: c.x, y: c.y, lit: false });
    taken.add(cellKey(c.x, c.y));
  }

  // 7) Blooms — prefer dead ends and quiet corners, so exploring pays.
  garden.blooms = [];
  const bloomPool = rng.shuffle(freeCells.filter((c) => !taken.has(cellKey(c.x, c.y))));
  bloomPool.sort((a, b) => (degree(a.x, a.y) - degree(b.x, b.y)) || (b.d - a.d));
  const bloomKinds = ['rose', 'sun', 'violet'];
  for (const c of bloomPool) {
    if (garden.blooms.length >= spec.blooms) break;
    garden.blooms.push({ x: c.x, y: c.y, kind: bloomKinds[garden.blooms.length % 3], taken: false });
    taken.add(cellKey(c.x, c.y));
  }

  // 8) Wasps wake far from the entrance, spread apart.
  garden.waspSpawns = [];
  const waspPool = rng.shuffle(
    freeCells.filter((c) => c.d > exitDist * 0.45 && !taken.has(cellKey(c.x, c.y))),
  );
  for (const c of waspPool) {
    if (garden.waspSpawns.length >= spec.wasps) break;
    if (garden.waspSpawns.some((w) => Math.abs(w.x - c.x) + Math.abs(w.y - c.y) < 5)) continue;
    garden.waspSpawns.push({ x: c.x, y: c.y });
  }
  for (const c of waspPool) {
    if (garden.waspSpawns.length >= spec.wasps) break;
    if (garden.waspSpawns.some((w) => w.x === c.x && w.y === c.y)) continue;
    garden.waspSpawns.push({ x: c.x, y: c.y });
  }

  garden.hash = gardenHash(garden);
  return garden;
}

/** Stable fingerprint of a grown garden (walls + placements). */
export function gardenHash(garden) {
  const parts = [garden.cols, garden.rows, garden.seed, garden.index];
  parts.push(Array.from(garden.walls).join(''));
  const list = (arr) => arr.map((c) => `${c.x},${c.y}`).join(';');
  parts.push(list([garden.start, garden.exit]), list(garden.gates), list(garden.keys));
  parts.push(list(garden.fountains), list(garden.blooms), list(garden.waspSpawns));
  return fnv1a(parts.join('|'));
}

/** Blocked set for pathfinding: every rose gate that is still shut. */
export function shutGateSet(garden) {
  const blocked = new Set();
  for (const g of garden.gates) if (!g.open) blocked.add(cellKey(g.x, g.y));
  return blocked;
}

/** The exit compass: true walking distance + the direction of the next step
 *  on a shortest route. Exact by construction (it reads the BFS path). */
export function exitCompass(garden, x, y, blocked = null) {
  const path = bfsPath(garden, x, y, garden.exit.x, garden.exit.y, blocked);
  if (!path) return { distance: -1, dir: -1, arrow: '·', path: null };
  if (path.length === 1) return { distance: 0, dir: -1, arrow: '☀', path };
  const dx = path[1].x - x;
  const dy = path[1].y - y;
  const dir = DIRS.findIndex((d) => d.dx === dx && d.dy === dy);
  return { distance: path.length - 1, dir, arrow: DIRS[dir].arrow, path };
}

/** Letter rank for a finished garden. */
export function rankFor({ seconds, steps, parSeconds, parSteps, bloomsGot, bloomsTotal, stings }) {
  const timeRatio = parSeconds / Math.max(1, seconds);
  const stepRatio = parSteps / Math.max(1, steps);
  const bloomRatio = bloomsTotal ? bloomsGot / bloomsTotal : 1;
  const score = timeRatio * 0.45 + stepRatio * 0.3 + bloomRatio * 0.25 - stings * 0.04;
  if (score >= 1.02) return 'S';
  if (score >= 0.86) return 'A';
  if (score >= 0.68) return 'B';
  return 'C';
}
