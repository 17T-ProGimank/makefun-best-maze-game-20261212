// Staged, deterministic screenshot states (?shot=cover|play|deep|end).
// Each shot walks a believable route into the maze so the chart is partly
// filled, the amber trail is visible, shards are partly gathered, the flood
// has begun to rise, and a wraith is in frame — exactly what real play
// looks like. The play shot fires a real Echo Ping so its glowing route
// to the EXIT snakes across the board, as it does in game.

import { createRun, revealAround, floodTick, finishDepth, burst, useEcho } from './state.js';
import { bfsPath, keyOf } from './maze.js';
import { TUNING } from './config.js';

const STAGES = {
  cover: { depth: 2, progress: 0.58, time: 96, steps: 121, shards: 6, flood: 0.34, oil: 68 },
  play: { depth: 1, progress: 0.38, time: 63, steps: 74, shards: 4, flood: 0.18, oil: 79 },
  deep: { depth: 4, progress: 0.5, time: 148, steps: 176, shards: 8, flood: 0.42, oil: 57 },
  end: { depth: 1, progress: 1, time: 88, steps: 96, shards: 7, flood: 0.3, oil: 64 },
};

export function stageShot(kind, seed) {
  const stage = STAGES[kind] || STAGES.cover;
  const run = createRun(stage.depth, seed, kind === 'cover' ? 4200 : kind === 'deep' ? 9800 : 1500);
  const { maze } = run;
  run.status = 'playing';
  run.time = stage.time;
  run.steps = stage.steps;
  run.oil = stage.oil;
  run.stamina = 72;

  // Walk the true solution part-way, detouring in spirit: reveal along it.
  const solution = bfsPath(maze, maze.start.x, maze.start.y, maze.exit.x, maze.exit.y) || [];
  const stopAt = Math.max(2, Math.floor(solution.length * stage.progress));
  const walked = solution.slice(0, stopAt + 1);
  for (const cell of walked) revealAround(run, cell.x, cell.y, TUNING.revealRadius);
  // A couple of explored side branches make the chart look honestly earned.
  for (const frac of [0.25, 0.7]) {
    const cell = walked[Math.floor(walked.length * frac)];
    if (cell) revealAround(run, cell.x + 2, cell.y - 2, 3.2);
  }
  const here = walked[walked.length - 1] || maze.start;
  run.player.x = here.x; run.player.y = here.y;
  run.player.px = here.x; run.player.py = here.y;
  run.player.fx = here.x; run.player.fy = here.y;
  run.player.face = 1;
  run.trail = walked.slice(-90);

  // Shards gathered along the way; the rest still glint in dead ends.
  let taken = 0;
  const shardOrder = [...maze.shards].sort((a, b) =>
    (run.explored.has(keyOf(b.x, b.y)) ? 1 : 0) - (run.explored.has(keyOf(a.x, a.y)) ? 1 : 0));
  for (const shard of shardOrder) {
    if (taken >= stage.shards) break;
    shard.taken = true;
    taken++;
  }
  run.shardsTaken = taken;
  run.bonusScore = taken * TUNING.shardScore + 100;
  // A key found, one gate already opened with it.
  if (maze.keys.length) {
    maze.keys[0].taken = true;
    run.keysTaken = 1;
    run.keysHeld = maze.keys.length > 1 ? 1 : 0;
    if (maze.keys.length > 1) maze.keys[1].taken = true;
  }
  if (maze.gates.length) maze.gates[0].open = true;
  // Tools partly spent, chalk marking two dead ends behind us.
  run.tools = { flare: 2, chalk: 5, rope: 1 };
  run.toolsUsed = 5;
  const chalkCells = [walked[Math.floor(walked.length * 0.3)], walked[Math.floor(walked.length * 0.62)]];
  for (const c of chalkCells) if (c) run.chalk.add(keyOf(c.x, c.y));
  // One brazier already used.
  if (maze.braziers.length) maze.braziers[0].lit = false;

  // Flood risen to the staged level (drive the real flood clock).
  run.time = run.depth.floodDelay + stage.flood * run.depth.floodSpan;
  floodTick(run, 0);
  run.time = stage.time; // display time stays the staged run time
  run.floodProgress = stage.flood;

  // A wraith closing in a few tiles ahead on the solution route, but never
  // parked on the exit beacon — fall back to stalking from behind.
  let ahead = solution[Math.min(solution.length - 2, stopAt + 5)];
  if (ahead && Math.abs(ahead.x - maze.exit.x) + Math.abs(ahead.y - maze.exit.y) < 5) {
    ahead = solution[Math.max(1, stopAt - 7)];
  }
  if (run.wraiths.length && ahead) {
    const w = run.wraiths[0];
    w.x = ahead.x; w.y = ahead.y; w.px = ahead.x; w.py = ahead.y; w.fx = ahead.x; w.fy = ahead.y;
    revealAround(run, ahead.x, ahead.y, 2.6);
  }
  // Remaining wraiths stalk the walked route behind you — never the exit.
  run.wraiths.slice(1).forEach((w, i) => {
    const cell = walked[Math.floor(walked.length * (0.18 + i * 0.22))] || maze.start;
    w.x = cell.x; w.y = cell.y; w.px = cell.x; w.py = cell.y; w.fx = cell.x; w.fy = cell.y;
  });
  // Auto-walk route dotted toward the next stretch, as if just clicked.
  run.autoPath = solution.slice(stopAt + 1, stopAt + 9);
  run.message = 'Wraith ahead on the route — Q echo ping, or take the brass shortcut. The flood is at '
    + Math.round(stage.flood * 100) + '%.';
  burst(run, here.x, here.y, '#ffd98a', 10, 1.6);

  if (kind === 'play') {
    // Fire a genuine Echo Ping: glowing route to EXIT, wraith startled.
    // Pre-pay its oil/score so the staged HUD numbers stay coherent.
    run.autoPath = [];
    run.oil = stage.oil + TUNING.echoOilCost;
    run.bonusScore += TUNING.echoScoreCost;
    run.echoReadyAt = 0;
    useEcho(run);
    // Freeze mid-ring: route lit, cooldown counting, floaters settled.
    run.floaters = [];
  }

  if (kind === 'end') {
    run.player.x = maze.exit.x; run.player.y = maze.exit.y;
    run.player.px = maze.exit.x; run.player.py = maze.exit.y;
    run.autoPath = [];
    run.message = 'Depth cleared — the gate sighs shut behind you.';
    finishDepth(run);
  }
  run.events = [];
  return run;
}
