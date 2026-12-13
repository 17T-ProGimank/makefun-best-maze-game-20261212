// Run state and rules: movement, flood, wraiths, tools, scoring.
// Pure logic (no DOM) so node can simulate whole runs in the self-test.
// Round 2 adds the Echo Ping (Q) and the exit compass: burn 6 oil to
// reveal the shortest route to the EXIT for 4s (respecting locked gates)
// and startle wraiths near that route back 2 cells; 5s cooldown, -25 score.

import { DEPTHS, TUNING } from './config.js';
import { generateMaze, bfsPath, bfsDistances, isFloor, keyOf, DIRS } from './maze.js';
import { makeRng } from './random.js';

export function createRun(depthIndex, seed, campaignScore = 0) {
  const depth = DEPTHS[depthIndex];
  const maze = generateMaze(depthIndex, seed);
  const run = {
    depthIndex, depth, seed, maze,
    status: 'title', // title | playing | paused | help | clear | over | complete
    time: 0, steps: 0,
    player: { x: maze.start.x, y: maze.start.y, px: maze.start.x, py: maze.start.y, fx: maze.start.x, fy: maze.start.y, anim: 1, face: 1, moving: false },
    wraiths: maze.wraithSpawns.map((s) => ({ x: s.x, y: s.y, px: s.x, py: s.y, fx: s.x, fy: s.y, anim: 1, scared: 0 })),
    explored: new Set(),
    chalk: new Set(),
    trail: [{ x: maze.start.x, y: maze.start.y }],
    oil: TUNING.startOil,
    stamina: TUNING.staminaMax,
    keysHeld: 0, keysTaken: 0,
    shardsTaken: 0,
    floodProgress: 0, flooded: new Set(),
    tools: { flare: TUNING.flareCharges, chalk: TUNING.chalkCharges, rope: TUNING.ropeCharges },
    toolsUsed: 0,
    // Echo Ping state: glowing route + expiry/cooldown clocks (run.time).
    echoPath: [], echoUntil: -1, echoReadyAt: 0, echoPings: 0,
    campaignScore,
    bonusScore: 0,
    autoPath: [],
    invuln: 0, stun: 0, shake: 0, flareGlow: 0,
    message: 'Find the coral EXIT before the flood. Lost? Press Q — Echo Ping hears the way out.',
    messageTime: 0,
    particles: [], floaters: [],
    events: [], // sound cues drained by main.js
    rng: makeRng('run:' + depthIndex + ':' + seed),
    finalScore: null, rank: null, overReason: '',
    bump: 0, bumpDir: [0, 0],
  };
  revealAround(run, run.player.x, run.player.y, TUNING.revealRadius);
  return run;
}

// The chart only fills where lantern light has actually fallen.
export function revealAround(run, cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= run.maze.w || y >= run.maze.h) continue;
      if (Math.hypot(x - cx, y - cy) <= radius) run.explored.add(keyOf(x, y));
    }
  }
}

export function exploredFraction(run) {
  let floorSeen = 0;
  for (const k of run.explored) {
    const [x, y] = k.split(',').map(Number);
    if (run.maze.grid[y] && run.maze.grid[y][x] === 0) floorSeen++;
  }
  return run.maze.floorCount ? floorSeen / run.maze.floorCount : 0;
}

export function closedGateSet(run) {
  return new Set(run.maze.gates.filter((g) => !g.open).map((g) => keyOf(g.x, g.y)));
}

export function gateAt(run, x, y) {
  return run.maze.gates.find((g) => g.x === x && g.y === y && !g.open) || null;
}

function say(run, text) {
  run.message = text;
  run.messageTime = run.time;
}

function floatText(run, x, y, text, color) {
  run.floaters.push({ x, y, text, color, born: run.time });
}

export function burst(run, x, y, color, count = 14, speed = 2.2) {
  for (let i = 0; i < count; i++) {
    const a = run.rng.range(0, Math.PI * 2);
    const v = run.rng.range(0.4, 1) * speed;
    run.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      born: run.time, life: run.rng.range(0.35, 0.8), color, size: run.rng.range(0.05, 0.13),
    });
  }
}

// --- Compass: bearing + walking distance to the EXIT, always live ---
// Distance is the true BFS route length (locked gates respected), so the
// compass never lies about a shortcut you cannot actually take.
export function exitCompass(run) {
  const p = run.player;
  const exit = run.maze.exit;
  const dx = exit.x - p.x;
  const dy = exit.y - p.y;
  const path = bfsPath(run.maze, p.x, p.y, exit.x, exit.y, closedGateSet(run));
  const cells = path ? path.length - 1 : Math.abs(dx) + Math.abs(dy);
  const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const angle = Math.atan2(dy, dx); // screen coords: +y is south
  const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return { dx, dy, cells, bearing: cells === 0 ? 'HERE' : dirs[idx], angle };
}

// One logical step. Returns true when the player actually moved.
export function stepPlayer(run, dx, dy) {
  if (run.status !== 'playing' || run.stun > 0) return false;
  const p = run.player;
  const nx = p.x + dx, ny = p.y + dy;
  if (dx) p.face = dx;
  if (!isFloor(run.maze, nx, ny)) {
    run.bump = 1; run.bumpDir = [dx, dy];
    run.events.push('bump');
    return false;
  }
  const gate = gateAt(run, nx, ny);
  if (gate) {
    if (run.keysHeld <= 0) {
      run.bump = 1; run.bumpDir = [dx, dy];
      say(run, 'Locked brass gate. A key glints somewhere behind you — Q echo will route you around it.');
      run.events.push('locked');
      return false;
    }
    run.keysHeld--;
    gate.open = true;
    run.bonusScore += TUNING.gateScore;
    say(run, 'The brass gate grinds open. Shortcut claimed +' + TUNING.gateScore);
    burst(run, nx, ny, '#f2b83c', 18, 2.6);
    run.events.push('gate');
  }
  p.fx = p.x; p.fy = p.y;
  p.x = nx; p.y = ny; p.anim = 0; p.moving = true;
  run.steps++;
  run.trail.push({ x: nx, y: ny });
  if (run.trail.length > 400) run.trail.shift();
  revealAround(run, nx, ny, TUNING.revealRadius);
  run.events.push(run.flooded.has(keyOf(nx, ny)) ? 'splash' : 'step');
  if (run.flooded.has(keyOf(nx, ny))) burst(run, nx, ny, '#7fd4ff', 8, 1.6);

  // Pickups on the tile just entered.
  for (const shard of run.maze.shards) {
    if (!shard.taken && shard.x === nx && shard.y === ny) {
      shard.taken = true;
      run.shardsTaken++;
      run.bonusScore += TUNING.shardScore;
      floatText(run, nx, ny, '+' + TUNING.shardScore + ' shard', '#19e3d8');
      burst(run, nx, ny, '#19e3d8', 16, 2.4);
      run.events.push('shard');
    }
  }
  for (const key of run.maze.keys) {
    if (!key.taken && key.x === nx && key.y === ny) {
      key.taken = true;
      run.keysHeld++; run.keysTaken++;
      run.bonusScore += TUNING.keyScore;
      say(run, 'Brass key taken. It will open one locked gate.');
      floatText(run, nx, ny, 'KEY +' + TUNING.keyScore, '#f2b83c');
      burst(run, nx, ny, '#f2b83c', 16, 2.4);
      run.events.push('key');
    }
  }
  for (const brazier of run.maze.braziers) {
    if (brazier.lit && Math.abs(brazier.x - nx) + Math.abs(brazier.y - ny) <= 1) {
      brazier.lit = false;
      run.oil = Math.min(TUNING.startOil, run.oil + TUNING.brazierOil);
      say(run, 'Brazier oil poured into the lantern. +' + TUNING.brazierOil + ' oil.');
      floatText(run, brazier.x, brazier.y, '+' + TUNING.brazierOil + ' OIL', '#ffb84d');
      burst(run, brazier.x, brazier.y, '#ffb84d', 20, 2.2);
      run.events.push('brazier');
    }
  }

  if (nx === run.maze.exit.x && ny === run.maze.exit.y) {
    finishDepth(run);
    return true;
  }
  // Wraiths move on your steps: thinking is safe, wandering is not.
  if (run.steps % 2 === 0) wraithTick(run);
  checkWraithCatch(run);
  return true;
}

export function wraithTick(run) {
  const p = run.player;
  const blocked = closedGateSet(run);
  for (const wraith of run.wraiths) {
    wraith.fx = wraith.x; wraith.fy = wraith.y; wraith.anim = 0;
    let next = null;
    if (wraith.scared > 0) {
      wraith.scared--;
      const dist = bfsDistances(run.maze, p.x, p.y, blocked);
      let bestD = dist.get(keyOf(wraith.x, wraith.y)) ?? 0;
      for (const [dx, dy] of DIRS) {
        const nx = wraith.x + dx, ny = wraith.y + dy;
        if (!isFloor(run.maze, nx, ny) || blocked.has(keyOf(nx, ny))) continue;
        const d = dist.get(keyOf(nx, ny)) ?? 0;
        if (d > bestD) { bestD = d; next = { x: nx, y: ny }; }
      }
    } else {
      const path = bfsPath(run.maze, wraith.x, wraith.y, p.x, p.y, blocked);
      if (path && path.length > 1) next = path[1];
    }
    if (!next) {
      const options = DIRS
        .map(([dx, dy]) => ({ x: wraith.x + dx, y: wraith.y + dy }))
        .filter((c) => isFloor(run.maze, c.x, c.y) && !blocked.has(keyOf(c.x, c.y)));
      if (options.length) next = run.rng.pick(options);
    }
    if (next) { wraith.x = next.x; wraith.y = next.y; }
  }
}

export function checkWraithCatch(run) {
  if (run.invuln > 0 || run.status !== 'playing') return false;
  const p = run.player;
  const hit = run.wraiths.some((w) => w.x === p.x && w.y === p.y);
  if (!hit) return false;
  run.oil -= TUNING.wraithOilHit;
  run.shake = 1;
  run.stun = 0.55;
  run.invuln = 2.2;
  run.autoPath = [];
  // The sting shakes loose up to two shards' worth of score.
  const dropped = Math.min(run.bonusScore, TUNING.shardScore * 2);
  run.bonusScore -= dropped;
  say(run, 'A wraith snuffs at your lantern! -' + TUNING.wraithOilHit + ' oil, shards scattered.');
  floatText(run, p.x, p.y, '-' + TUNING.wraithOilHit + ' OIL', '#ff7a66');
  burst(run, p.x, p.y, '#c9a8ff', 22, 3);
  run.events.push('sting');
  if (run.oil <= 0) gameOver(run, 'The wraiths drank the last of your oil.');
  return true;
}

// Flood clock: grace period, then water claims tiles in seep order.
export function floodTick(run, dt) {
  if (run.status !== 'playing') return;
  const elapsed = run.time - run.depth.floodDelay;
  run.floodProgress = elapsed <= 0 ? 0 : Math.min(1, elapsed / run.depth.floodSpan);
  const target = Math.floor(run.floodProgress * run.maze.floodTiles.length * 0.92);
  while (run.flooded.size < target) {
    const tile = run.maze.floodTiles[run.flooded.size];
    if (!tile) break;
    run.flooded.add(keyOf(tile.x, tile.y));
  }
  const p = run.player;
  if (run.flooded.has(keyOf(p.x, p.y))) {
    run.oil -= TUNING.floodOilPerSec * dt;
    if (run.rng.chance(dt * 6)) burst(run, p.x, p.y, '#7fd4ff', 3, 1.2);
  }
  if (run.floodProgress >= 1) gameOver(run, 'The flood filled the depth. The chart goes down with the ship.');
}

export function oilTick(run, dt) {
  if (run.status !== 'playing') return;
  run.oil -= TUNING.oilDrainPerSec * dt;
  run.invuln = Math.max(0, run.invuln - dt);
  run.stun = Math.max(0, run.stun - dt);
  run.shake = Math.max(0, run.shake - dt * 2.4);
  run.bump = Math.max(0, run.bump - dt * 6);
  run.flareGlow = Math.max(0, run.flareGlow - dt * 0.7);
  // Echo route fades once its 4 seconds are spent.
  if (run.echoPath.length && run.time > run.echoUntil) run.echoPath = [];
  if (run.oil <= 0) {
    run.oil = 0;
    gameOver(run, 'Your lantern guttered out in the dark.');
  }
}

// --- Tools: limited charges that change your route ---

// Echo Ping: the keeper strikes the lantern bell and listens. Costs oil
// (not a charge), so it is always available but never free: -6 oil,
// -25 score, 5s cooldown. Reveals the true shortest route to the EXIT
// (BFS, locked gates respected) as a glowing dotted trail for 4s, and
// wraiths lurking within 3 cells of that route are startled back 2 cells.
export function useEcho(run) {
  if (run.status !== 'playing') return false;
  if (run.time < run.echoReadyAt) {
    say(run, 'Echo still ringing… ' + Math.ceil(run.echoReadyAt - run.time) + 's until the next ping.');
    run.events.push('locked');
    return false;
  }
  if (run.oil <= TUNING.echoOilCost) {
    say(run, 'Not enough oil to ping — the lantern would die. Find a brazier.');
    run.events.push('locked');
    return false;
  }
  const p = run.player;
  const blocked = closedGateSet(run);
  const path = bfsPath(run.maze, p.x, p.y, run.maze.exit.x, run.maze.exit.y, blocked);
  if (!path || path.length < 2) {
    say(run, 'The echo comes back flat — no open route to the EXIT from here.');
    run.events.push('locked');
    return false;
  }
  run.oil -= TUNING.echoOilCost;
  run.bonusScore = Math.max(0, run.bonusScore - TUNING.echoScoreCost);
  run.toolsUsed++;
  run.echoPings++;
  run.echoPath = path;
  run.echoUntil = run.time + TUNING.echoDuration;
  run.echoReadyAt = run.time + TUNING.echoCooldown;
  // Startle wraiths near the revealed route: push each 2 cells away from
  // the nearest route cell (greedy BFS-distance climb, gates respected).
  let startled = 0;
  for (const w of run.wraiths) {
    let near = Infinity;
    for (const c of path) near = Math.min(near, Math.abs(c.x - w.x) + Math.abs(c.y - w.y));
    if (near > TUNING.echoStartleRadius) continue;
    const dist = bfsDistances(run.maze, p.x, p.y, blocked);
    for (let step = 0; step < TUNING.echoStartleSteps; step++) {
      let best = null;
      let bestD = dist.get(keyOf(w.x, w.y)) ?? 0;
      for (const [dx, dy] of DIRS) {
        const nx = w.x + dx, ny = w.y + dy;
        if (!isFloor(run.maze, nx, ny) || blocked.has(keyOf(nx, ny))) continue;
        const d = dist.get(keyOf(nx, ny)) ?? 0;
        if (d > bestD) { bestD = d; best = { x: nx, y: ny }; }
      }
      if (!best) break;
      w.fx = w.x; w.fy = w.y; w.anim = 0;
      w.x = best.x; w.y = best.y;
    }
    w.scared = Math.max(w.scared, 3);
    startled++;
    burst(run, w.x, w.y, '#ffe45e', 12, 2);
  }
  say(run, 'Echo ping! Route to EXIT lit for ' + TUNING.echoDuration + 's (' + (path.length - 1)
    + ' cells, -' + TUNING.echoOilCost + ' oil)' + (startled ? ' — ' + startled + ' wraith' + (startled > 1 ? 's' : '') + ' startled back!' : '.'));
  floatText(run, p.x, p.y, 'ECHO -' + TUNING.echoOilCost + ' OIL', '#ffe45e');
  burst(run, p.x, p.y, '#ffe45e', 26, 3.2);
  run.events.push('echo');
  return true;
}

export function echoActive(run) {
  return run.echoPath.length > 1 && run.time <= run.echoUntil;
}

export function useFlare(run) {
  if (run.status !== 'playing' || run.tools.flare <= 0) return false;
  run.tools.flare--; run.toolsUsed++;
  run.flareGlow = 1;
  revealAround(run, run.player.x, run.player.y, TUNING.flareRadius);
  for (const w of run.wraiths) {
    if (Math.hypot(w.x - run.player.x, w.y - run.player.y) <= TUNING.flareRadius) w.scared = 6;
  }
  say(run, 'Flare! The chart blooms open and the wraiths recoil.');
  burst(run, run.player.x, run.player.y, '#ffd98a', 34, 4);
  run.events.push('flare');
  return true;
}

export function useChalk(run) {
  if (run.status !== 'playing' || run.tools.chalk <= 0) return false;
  const k = keyOf(run.player.x, run.player.y);
  if (run.chalk.has(k)) { run.chalk.delete(k); say(run, 'Chalk mark rubbed away.'); return true; }
  run.tools.chalk--; run.toolsUsed++;
  run.chalk.add(k);
  say(run, 'Chalk cross marked — this dead end is charted and done.');
  run.events.push('chalk');
  return true;
}

export function useRecall(run) {
  if (run.status !== 'playing' || run.tools.rope <= 0) return false;
  run.tools.rope--; run.toolsUsed++;
  run.bonusScore = Math.max(0, run.bonusScore - TUNING.recallScoreCost);
  const p = run.player;
  burst(run, p.x, p.y, '#ffb84d', 24, 3);
  p.x = run.maze.start.x; p.y = run.maze.start.y;
  p.px = p.x; p.py = p.y; p.fx = p.x; p.fy = p.y; p.anim = 1; p.moving = false;
  run.autoPath = [];
  run.echoPath = [];
  run.trail.push({ x: p.x, y: p.y });
  revealAround(run, p.x, p.y, TUNING.revealRadius);
  say(run, 'Recall rope hauls you to the entrance. -' + TUNING.recallScoreCost + ' score.');
  run.events.push('recall');
  return true;
}

// --- Scoring ---

export function liveScore(run) {
  return Math.max(0, run.campaignScore + run.bonusScore);
}

export function scoreRun(run) {
  const timeBonus = Math.max(0, Math.round((run.depth.parTime - run.time) * 12));
  const stepBonus = Math.max(0, (run.depth.parSteps - run.steps) * 6);
  const oilBonus = Math.round(Math.max(0, run.oil) * 4);
  const toolBonus = (run.tools.flare + run.tools.rope) * 60 + run.tools.chalk * 10;
  const shardBonus = run.shardsTaken === run.maze.shards.length ? 500 : 0;
  const total = TUNING.depthClearScore + run.bonusScore + timeBonus + stepBonus + oilBonus + toolBonus + shardBonus;
  return { clear: TUNING.depthClearScore, pickups: run.bonusScore, timeBonus, stepBonus, oilBonus, toolBonus, shardBonus, total };
}

export function rankFor(run, breakdown) {
  const par = TUNING.depthClearScore + run.maze.shards.length * TUNING.shardScore + 700;
  const ratio = breakdown.total / par;
  if (ratio >= 1.05 && run.shardsTaken >= run.maze.shards.length - 1) return 'S';
  if (ratio >= 0.85) return 'A';
  if (ratio >= 0.62) return 'B';
  return 'C';
}

export function finishDepth(run) {
  run.finalScore = scoreRun(run);
  run.rank = rankFor(run, run.finalScore);
  run.status = run.depthIndex >= DEPTHS.length - 1 ? 'complete' : 'clear';
  burst(run, run.maze.exit.x, run.maze.exit.y, '#ff4b33', 40, 4);
  burst(run, run.player.x, run.player.y, '#ffd98a', 30, 3);
  run.events.push('win');
}

export function gameOver(run, reason) {
  if (run.status === 'over' || run.status === 'clear' || run.status === 'complete') return;
  run.status = 'over';
  run.overReason = reason;
  run.events.push('over');
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
