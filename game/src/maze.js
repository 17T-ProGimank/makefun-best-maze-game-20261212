// Maze generation and pathfinding. Pure logic, no DOM: node can test this.
//
// Grid convention: odd width/height, 1 = stone wall, 0 = floor. Rooms live
// on odd coordinates; the recursive backtracker carves corridors between
// them, then "braiding" knocks through some dead-end walls so the maze has
// loops — a locked gate can then block a shortcut without sealing the exit.
// The same BFS powers the solution proof, auto-walk, wraith hunting, and
// the Echo Ping route reveal.

import { DEPTHS } from './config.js';
import { makeRng } from './random.js';

export const keyOf = (x, y) => x + ',' + y;
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.w && y < maze.h;
}

export function isFloor(maze, x, y) {
  return inBounds(maze, x, y) && maze.grid[y][x] === 0;
}

// Breadth-first distances over floor tiles. `blocked` is an optional Set of
// "x,y" keys treated as walls (closed gates, for solvability proofs).
export function bfsDistances(maze, sx, sy, blocked = null) {
  const dist = new Map();
  if (!isFloor(maze, sx, sy)) return dist;
  const queue = [[sx, sy]];
  dist.set(keyOf(sx, sy), 0);
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d = dist.get(keyOf(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, k = keyOf(nx, ny);
      if (!isFloor(maze, nx, ny) || dist.has(k)) continue;
      if (blocked && blocked.has(k)) continue;
      dist.set(k, d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

// Shortest floor path from (sx,sy) to (tx,ty), inclusive, or null. Blocked
// cells (closed gates) are never entered, except the target itself.
export function bfsPath(maze, sx, sy, tx, ty, blocked = null) {
  if (!isFloor(maze, sx, sy) || !isFloor(maze, tx, ty)) return null;
  const prev = new Map([[keyOf(sx, sy), null]]);
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, k = keyOf(nx, ny);
      if (!isFloor(maze, nx, ny) || prev.has(k)) continue;
      if (blocked && blocked.has(k) && !(nx === tx && ny === ty)) continue;
      prev.set(k, [x, y]);
      queue.push([nx, ny]);
    }
  }
  if (!prev.has(keyOf(tx, ty))) return null;
  const path = [];
  let cur = [tx, ty];
  while (cur) {
    path.push({ x: cur[0], y: cur[1] });
    cur = prev.get(keyOf(cur[0], cur[1]));
  }
  return path.reverse();
}

function carveBacktracker(w, h, rng) {
  const grid = Array.from({ length: h }, () => new Array(w).fill(1));
  const stack = [[1, h - 2]];
  grid[h - 2][1] = 0;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx * 2, ny = y + dy * 2;
      if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && grid[ny][nx] === 1) {
        options.push([nx, ny, x + dx, y + dy]);
      }
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = rng.pick(options);
    grid[wy][wx] = 0;
    grid[ny][nx] = 0;
    stack.push([nx, ny]);
  }
  return grid;
}

function floorNeighbours(grid, w, h, x, y) {
  let n = 0;
  for (const [dx, dy] of DIRS) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < w && ny < h && grid[ny][nx] === 0) n++;
  }
  return n;
}

// Knock through a share of dead-end walls, creating loops (shortcuts).
function braidMaze(grid, w, h, rng, braidChance) {
  const deadEnds = [];
  for (let y = 1; y < h - 1; y += 2) {
    for (let x = 1; x < w - 1; x += 2) {
      if (grid[y][x] === 0 && floorNeighbours(grid, w, h, x, y) === 1) deadEnds.push([x, y]);
    }
  }
  rng.shuffle(deadEnds);
  for (const [x, y] of deadEnds) {
    if (!rng.chance(braidChance)) continue;
    if (floorNeighbours(grid, w, h, x, y) !== 1) continue;
    const walls = DIRS
      .map(([dx, dy]) => [x + dx, y + dy, x + dx * 2, y + dy * 2])
      .filter(([wx, wy, bx, by]) => bx > 0 && by > 0 && bx < w - 1 && by < h - 1 && grid[wy][wx] === 1 && grid[by][bx] === 0);
    if (walls.length) {
      const [wx, wy] = rng.pick(walls);
      grid[wy][wx] = 0;
    }
  }
}

function allFloor(maze) {
  const cells = [];
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) if (maze.grid[y][x] === 0) cells.push({ x, y });
  }
  return cells;
}

// Choose gates on corridor cells whose closure still leaves a start->exit
// route (they guard shortcuts, never the only way), then keys that are
// reachable with every gate shut, shards in dead ends, braziers spread out,
// and wraiths far from the entrance.
export function placeFeatures(maze, depth, rng) {
  const { start, exit } = maze;
  const dist = bfsDistances(maze, start.x, start.y);
  const reserved = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  const far = (c, min) => (dist.get(keyOf(c.x, c.y)) ?? 0) >= min;

  // --- locked gates on useful corridors ---
  const gateCandidates = allFloor(maze)
    .filter((c) => !reserved.has(keyOf(c.x, c.y)) && far(c, 6))
    .filter((c) => floorNeighbours(maze.grid, maze.w, maze.h, c.x, c.y) === 2)
    .map((c) => ({ ...c, score: (dist.get(keyOf(c.x, c.y)) || 0) + rng.range(0, 14) }))
    .sort((a, b) => b.score - a.score);
  maze.gates = [];
  for (const cand of gateCandidates) {
    if (maze.gates.length >= depth.gates) break;
    if (maze.gates.some((g) => Math.abs(g.x - cand.x) + Math.abs(g.y - cand.y) < 7)) continue;
    const blocked = new Set(maze.gates.map((g) => keyOf(g.x, g.y)));
    blocked.add(keyOf(cand.x, cand.y));
    // The long way round must survive, and be meaningfully longer.
    const detour = bfsPath(maze, start.x, start.y, exit.x, exit.y, blocked);
    if (!detour) continue;
    maze.gates.push({ x: cand.x, y: cand.y, id: maze.gates.length, open: false });
    reserved.add(keyOf(cand.x, cand.y));
  }

  // --- brass keys, reachable with all gates shut ---
  const shutGates = new Set(maze.gates.map((g) => keyOf(g.x, g.y)));
  const reachableShut = bfsDistances(maze, start.x, start.y, shutGates);
  const deadEnds = allFloor(maze)
    .filter((c) => floorNeighbours(maze.grid, maze.w, maze.h, c.x, c.y) === 1 && !reserved.has(keyOf(c.x, c.y)));
  const keyPool = rng.shuffle(deadEnds.filter((c) => reachableShut.has(keyOf(c.x, c.y)) && far(c, 5)).slice());
  maze.keys = [];
  for (const c of keyPool) {
    if (maze.keys.length >= maze.gates.length) break;
    maze.keys.push({ x: c.x, y: c.y, id: maze.keys.length, taken: false });
    reserved.add(keyOf(c.x, c.y));
  }
  // Fallback: any reachable floor if dead ends ran dry.
  if (maze.keys.length < maze.gates.length) {
    const pool = rng.shuffle(allFloor(maze).filter((c) => !reserved.has(keyOf(c.x, c.y)) && reachableShut.has(keyOf(c.x, c.y)) && far(c, 4)));
    for (const c of pool) {
      if (maze.keys.length >= maze.gates.length) break;
      maze.keys.push({ x: c.x, y: c.y, id: maze.keys.length, taken: false });
      reserved.add(keyOf(c.x, c.y));
    }
  }

  // --- tide-shards, mostly rewarding dead ends and far corners ---
  const shardPool = allFloor(maze)
    .filter((c) => !reserved.has(keyOf(c.x, c.y)) && far(c, 3))
    .map((c) => ({
      ...c,
      score: (floorNeighbours(maze.grid, maze.w, maze.h, c.x, c.y) === 1 ? 30 : 0)
        + (dist.get(keyOf(c.x, c.y)) || 0) * 0.6 + rng.range(0, 18),
    }))
    .sort((a, b) => b.score - a.score);
  maze.shards = [];
  for (const c of shardPool) {
    if (maze.shards.length >= depth.shards) break;
    if (maze.shards.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) < 3)) continue;
    maze.shards.push({ x: c.x, y: c.y, taken: false });
    reserved.add(keyOf(c.x, c.y));
  }

  // --- braziers: oil refills, spread across the depth ---
  const brazierPool = rng.shuffle(allFloor(maze).filter((c) => !reserved.has(keyOf(c.x, c.y)) && far(c, 6)));
  maze.braziers = [];
  for (const c of brazierPool) {
    if (maze.braziers.length >= depth.braziers) break;
    if (maze.braziers.some((b) => Math.abs(b.x - c.x) + Math.abs(b.y - c.y) < 8)) continue;
    maze.braziers.push({ x: c.x, y: c.y, lit: true });
    reserved.add(keyOf(c.x, c.y));
  }

  // --- wraiths wake far from the entrance ---
  const wraithPool = allFloor(maze)
    .filter((c) => !reserved.has(keyOf(c.x, c.y)))
    .map((c) => ({ ...c, d: dist.get(keyOf(c.x, c.y)) || 0 }))
    .filter((c) => c.d >= Math.max(10, (dist.get(keyOf(exit.x, exit.y)) || 20) * 0.45))
    .sort((a, b) => b.d - a.d);
  maze.wraithSpawns = [];
  for (const c of wraithPool) {
    if (maze.wraithSpawns.length >= depth.wraiths) break;
    if (maze.wraithSpawns.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) < 8)) continue;
    maze.wraithSpawns.push({ x: c.x, y: c.y });
  }
  return maze;
}

// Flood order: water seeps in from the two low corners and spreads tile by
// tile through the corridors, so the entrance drowns first and high ground
// near the exit stays dry longest.
export function floodOrder(maze) {
  const sources = [];
  for (const c of allFloor(maze)) {
    if (c.y >= maze.h - 3 && (c.x <= 3 || c.x >= maze.w - 4)) sources.push(c);
  }
  const dist = new Map();
  const queue = [];
  for (const s of sources) {
    if (!dist.has(keyOf(s.x, s.y))) { dist.set(keyOf(s.x, s.y), 0); queue.push(s); }
  }
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    const d = dist.get(keyOf(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, k = keyOf(nx, ny);
      if (!isFloor(maze, nx, ny) || dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return allFloor(maze)
    .map((c) => ({ ...c, d: dist.get(keyOf(c.x, c.y)) ?? 9999 }))
    .sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
}

export function generateMaze(depthIndex, seed) {
  const depth = DEPTHS[depthIndex];
  const rng = makeRng('lanterndeep:' + depthIndex + ':' + seed);
  const grid = carveBacktracker(depth.w, depth.h, rng);
  braidMaze(grid, depth.w, depth.h, rng, depth.braid);
  const maze = {
    w: depth.w, h: depth.h, grid,
    start: { x: 1, y: depth.h - 2 },
    exit: null, gates: [], keys: [], shards: [], braziers: [], wraithSpawns: [],
  };
  // Exit: the far shore — greatest walking distance, biased up and right.
  const dist = bfsDistances(maze, maze.start.x, maze.start.y);
  let best = null, bestScore = -1;
  for (const c of allFloor(maze)) {
    const d = dist.get(keyOf(c.x, c.y)) || 0;
    const score = d + c.x * 0.35 - c.y * 0.35;
    if (score > bestScore && d >= 12) { bestScore = score; best = c; }
  }
  maze.exit = best || { x: depth.w - 2, y: 1 };
  maze.solutionLength = (bfsPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y) || []).length - 1;
  placeFeatures(maze, depth, rng);
  maze.floodTiles = floodOrder(maze);
  maze.floorCount = allFloor(maze).length;
  return maze;
}

// Proof obligations the self-test checks for every seed and depth:
// exit reachable with gates shut, every key reachable before its gate,
// every feature standing on floor.
export function checkSolvable(maze) {
  const shut = new Set(maze.gates.map((g) => keyOf(g.x, g.y)));
  const reachShut = bfsDistances(maze, maze.start.x, maze.start.y, shut);
  const problems = [];
  if (!reachShut.has(keyOf(maze.exit.x, maze.exit.y))) problems.push('exit unreachable with gates shut');
  if (maze.keys.length < maze.gates.length) problems.push('fewer keys than gates');
  for (const k of maze.keys) if (!reachShut.has(keyOf(k.x, k.y))) problems.push('key behind a gate');
  const features = [...maze.shards, ...maze.braziers, ...maze.wraithSpawns, ...maze.gates, ...maze.keys];
  for (const f of features) if (!isFloor(maze, f.x, f.y)) problems.push('feature inside a wall');
  if (!bfsPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y)) problems.push('no solution path');
  return problems;
}

export function mazeHash(maze) {
  let h = 2166136261 >>> 0;
  const mix = (n) => { h ^= n + 0x9e37; h = Math.imul(h, 16777619); };
  for (const row of maze.grid) for (const cell of row) mix(cell + 1);
  for (const f of [maze.exit, ...maze.keys, ...maze.gates, ...maze.shards]) { mix(f.x * 131 + f.y); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
