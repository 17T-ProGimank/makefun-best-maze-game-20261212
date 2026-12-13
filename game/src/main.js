// Boot and game loop: wires input, state, rendering and sound together,
// runs the five-depth campaign, and freezes time deterministically in
// screenshot mode (?shot=cover|play|deep|end&seed=N).
// Round 2: Q (or clicking the ECHO card) fires the Echo Ping; all four
// sidebar tool cards are clickable.

import { DEPTHS, TUNING } from './config.js';
import { createRun, stepPlayer, floodTick, oilTick, useEcho, useFlare, useChalk, useRecall, closedGateSet, liveScore, exitCompass } from './state.js';
import { bfsPath, keyOf } from './maze.js';
import { drawGame, tileAt, toolAt } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, playCue, toggleMute, isMuted } from './sound.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotKind = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);

let best = 0;
try { best = Number(localStorage.getItem('lanterndeep-best') || 0) || 0; } catch (e) { best = 0; }
function saveBest(value) {
  if (value > best) {
    best = value;
    try { localStorage.setItem('lanterndeep-best', String(best)); } catch (e) { /* private mode */ }
  }
}

let campaignScore = 0;
let runSeed = Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 90000) + 1000;
let run = shotKind ? stageShot(shotKind, runSeed) : createRun(0, runSeed, 0);
let stepCooldown = 0;

function announce() {
  if (statusEl) {
    const comp = exitCompass(run);
    statusEl.textContent = 'Depth ' + (run.depthIndex + 1) + ' of 5, ' + run.depth.name
      + '. EXIT ' + comp.cells + ' cells ' + comp.bearing + '. ' + run.message
      + ' Score ' + liveScore(run) + '.';
  }
}

function startDepth(depthIndex, keepCampaign) {
  if (!keepCampaign) campaignScore = 0;
  run = createRun(depthIndex, runSeed + depthIndex * 7919, campaignScore);
  run.status = 'playing';
  stepCooldown = 0;
  announce();
}

function drainEvents() {
  for (const name of run.events) playCue(name);
  run.events = [];
}

function useTool(name) {
  if (name === 'echo') useEcho(run);
  else if (name === 'flare') useFlare(run);
  else if (name === 'chalk') useChalk(run);
  else if (name === 'rope') useRecall(run);
  drainEvents();
  announce();
}

function onKey(code) {
  ensureAudio();
  if (shotKind) return;
  if (code === 'KeyM') { toggleMute(); return; }
  if (run.status === 'title') {
    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= DEPTHS.length) {
        const keepSeed = runSeed;
        run = createRun(n - 1, keepSeed + (n - 1) * 7919, 0);
        return;
      }
    }
    if (code === 'Enter' || code === 'Space') startDepth(run.depthIndex, false);
    return;
  }
  if (run.status === 'clear') {
    if (code === 'Enter' || code === 'Space') {
      campaignScore += run.finalScore.total;
      saveBest(campaignScore);
      startDepth(run.depthIndex + 1, true);
    }
    return;
  }
  if (run.status === 'complete') {
    if (code === 'Enter' || code === 'Space') {
      saveBest(campaignScore + run.finalScore.total);
      runSeed = Math.floor(Math.random() * 90000) + 1000;
      run = createRun(0, runSeed, 0);
    }
    return;
  }
  if (run.status === 'over') {
    if (code === 'Enter' || code === 'Space') startDepth(run.depthIndex, true);
    return;
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (run.status === 'playing') run.status = 'paused';
    else if (run.status === 'paused' || run.status === 'help') run.status = 'playing';
    return;
  }
  if (code === 'KeyH') {
    run.status = run.status === 'help' ? 'playing' : 'help';
    return;
  }
  if (run.status !== 'playing') return;
  // Any manual key cancels an auto-walk route.
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    run.autoPath = [];
  }
  if (code === 'KeyQ') useTool('echo');
  else if (code === 'KeyF') useTool('flare');
  else if (code === 'KeyC') useTool('chalk');
  else if (code === 'KeyR') useTool('rope');
  else { drainEvents(); announce(); }
}

function onClick(px, py) {
  ensureAudio();
  if (shotKind) return;
  if (run.status === 'title') { startDepth(run.depthIndex, false); return; }
  if (run.status === 'clear' || run.status === 'complete' || run.status === 'over') { onKey('Enter'); return; }
  if (run.status !== 'playing') return;
  // Sidebar tool cards first: Q ECHO / F FLARE / C CHALK / R ROPE.
  const tool = toolAt(px, py);
  if (tool) { useTool(tool); return; }
  const tile = tileAt(run, px, py);
  if (!tile) return;
  if (tile.x === run.player.x && tile.y === run.player.y) { run.autoPath = []; return; }
  const path = bfsPath(run.maze, run.player.x, run.player.y, tile.x, tile.y, closedGateSet(run));
  if (path && path.length > 1) {
    run.autoPath = path.slice(1);
    run.message = 'Route charted: ' + run.autoPath.length + ' steps. Any key cancels.';
  } else {
    run.message = 'No charted route there — a wall or locked gate blocks the way. Q echo routes to EXIT.';
  }
  announce();
}

const input = createInput(canvas, { onKey, onClick });

function updateMovement(dt) {
  const p = run.player;
  // Animate logical tile steps smoothly.
  for (const actor of [p, ...run.wraiths]) {
    if (actor.anim < 1) {
      actor.anim = Math.min(1, actor.anim + dt / TUNING.stepSeconds);
      const e = actor.anim * actor.anim * (3 - 2 * actor.anim);
      actor.px = actor.fx + (actor.x - actor.fx) * e;
      actor.py = actor.fy + (actor.y - actor.fy) * e;
      if (actor.anim >= 1 && actor === p) p.moving = false;
    }
  }
  if (run.status !== 'playing') return;
  stepCooldown -= dt;
  if (p.anim < 1 || stepCooldown > 0) return;

  let dir = input.direction();
  let fromAuto = false;
  if (!dir && run.autoPath.length) {
    const next = run.autoPath[0];
    dir = [Math.sign(next.x - p.x), Math.sign(next.y - p.y)];
    fromAuto = true;
  }
  if (!dir) {
    run.stamina = Math.min(TUNING.staminaMax, run.stamina + TUNING.staminaRegen * dt);
    return;
  }
  const sprinting = input.sprint && run.stamina > 1 && !fromAuto;
  if (sprinting) run.stamina = Math.max(0, run.stamina - TUNING.staminaDrain * TUNING.stepSeconds);
  else run.stamina = Math.min(TUNING.staminaMax, run.stamina + TUNING.staminaRegen * TUNING.stepSeconds * 0.6);

  const inFlood = run.flooded.has(keyOf(p.x, p.y));
  const moved = stepPlayer(run, dir[0], dir[1]);
  if (fromAuto) {
    if (moved) run.autoPath.shift();
    else run.autoPath = [];
  }
  let pace = sprinting ? TUNING.sprintSeconds : TUNING.stepSeconds;
  if (inFlood) pace *= TUNING.floodStepSlowdown;
  stepCooldown = moved ? pace - TUNING.stepSeconds : 0.12;
  if (moved) announce();
}

let last = performance.now();
let clock = shotKind ? 12.35 : 0; // frozen, photogenic moment for screenshots
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotKind) {
    clock += dt;
    if (run.status === 'playing') {
      run.time += dt;
      floodTick(run, dt);
      oilTick(run, dt); // also fades the echo route after 4s
    } else if (run.status === 'clear' || run.status === 'complete' || run.status === 'over') {
      run.time += dt * 0.25; // particles settle behind the panel
    }
    // Prune spent particles and floaters.
    run.particles = run.particles.filter((part) => run.time - part.born < part.life + 0.1);
    run.floaters = run.floaters.filter((f) => run.time - f.born < 1.5);
    updateMovement(dt);
    drainEvents();
  }
  drawGame(ctx, run, clock, { muted: isMuted(), best });
  requestAnimationFrame(frame);
}
announce();
requestAnimationFrame(frame);
