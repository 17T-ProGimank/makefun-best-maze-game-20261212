// TOPIARY — The Sunlit Hedge Maze. Game state, input and the main loop.
// All maze truth (solvability, routes, compass) comes from maze.js, the same
// module the Node self-test proves things about; this file only plays it.

import { GARDENS, growGarden, bfsPath, bfsDistances, shutGateSet, exitCompass, rankFor, cellKey, DIRS } from './maze.js';
import { draw, VIEW, titleButtons } from './art.js';
import { GardenAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') ?? '20261213', 10) || 20261213;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new GardenAudio();

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(`topiary:${key}`); return v === null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(`topiary:${key}`, JSON.stringify(value)); } catch { /* private mode */ } },
};

const state = {
  mode: 'title', // title | playing | help | paused | complete | sunset
  garden: null,
  px: 0, py: 0, facing: 1, moving: false,
  elapsed: 0, steps: 0, score: 0, campaignScore: 0,
  bloomsGot: 0, keysHeld: 0, stings: 0, stamina: 1,
  charted: new Set(), chartedPct: 0, chalk: new Set(),
  wasps: [], popups: [], autoPath: null,
  beePath: null, beeUntil: -1, beeReadyAt: 0, flareUntil: -1, flareReadyAt: 0,
  invulnUntil: -1, checkpoint: null, compass: { distance: 0, arrow: '·' },
  toast: '', toastUntil: -1, result: null, geo: null, chartRect: null,
  unlocked: Math.min(5, store.get('unlocked', 0)),
  bestTotal: store.get('bestTotal', 0),
  helpReturn: 'title',
};

function toast(msg, seconds = 2.6) {
  state.toast = msg;
  state.toastUntil = state.elapsed + seconds;
}
function popup(x, y, text, color = '#b45309') {
  state.popups.push({ x, y, text, color, born: state.elapsed });
  if (state.popups.length > 14) state.popups.shift();
}

function chartAround(x, y, radius = 2) {
  const g = state.garden;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > radius + 1) continue;
      const cx = x + dx;
      const cy = y + dy;
      if (cx >= 0 && cy >= 0 && cx < g.cols && cy < g.rows) state.charted.add(cellKey(cx, cy));
    }
  }
  state.chartedPct = Math.round((state.charted.size / (g.cols * g.rows)) * 100);
}

function refreshCompass() {
  state.compass = exitCompass(state.garden, state.px, state.py, shutGateSet(state.garden));
}

function loadGarden(index, { keepCampaign = false } = {}) {
  const garden = growGarden(seed, index);
  state.garden = garden;
  state.px = garden.start.x;
  state.py = garden.start.y;
  state.facing = 1;
  state.moving = false;
  state.elapsed = 0;
  state.steps = 0;
  if (!keepCampaign) state.campaignScore = 0;
  state.score = state.campaignScore;
  state.bloomsGot = 0;
  state.keysHeld = 0;
  state.stings = 0;
  state.stamina = 1;
  state.charted = new Set();
  state.chalk = new Set();
  state.popups = [];
  state.autoPath = null;
  state.beePath = null;
  state.beeUntil = -1;
  state.beeReadyAt = 0;
  state.flareUntil = -1;
  state.flareReadyAt = 0;
  state.invulnUntil = -1;
  state.checkpoint = { ...garden.start };
  state.result = null;
  state.wasps = garden.waspSpawns.map((w, i) => ({
    x: w.x, y: w.y, px: w.x, py: w.y, phase: i * 1.93, scaredUntil: -1, moveAt: 0,
  }));
  chartAround(state.px, state.py, 2);
  refreshCompass();
}

function startGarden(index) {
  loadGarden(index, { keepCampaign: index > 0 && state.mode === 'complete' });
  state.mode = 'playing';
  toast(`Garden ${index + 1}: ${state.garden.spec.name} — reach the SUN GATE!`, 3.4);
}

/* ------------------------------- movement -------------------------------- */

const held = new Set();
let moveCooldown = 0;

function tryStep(dx, dy) {
  const g = state.garden;
  const dir = DIRS.findIndex((d) => d.dx === dx && d.dy === dy);
  if (dir === -1) return false;
  if (dx !== 0) state.facing = dx;
  const nx = state.px + dx;
  const ny = state.py + dy;
  if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) return false;
  const gate = g.gates.find((gt) => gt.x === nx && gt.y === ny && !gt.open);
  if (g.walls[state.py * g.cols + state.px] & (1 << dir)) {
    audio.bump();
    return false;
  }
  if (gate) {
    if (state.keysHeld > 0) {
      state.keysHeld--;
      gate.open = true;
      state.score += 150;
      popup(nx, ny, 'rose gate open +150', '#a4133c');
      toast('Rose gate opened with a brass key!');
      audio.gate();
      refreshCompass();
    } else {
      toast('Rose gate — needs a brass key');
      audio.locked();
      return false;
    }
  }
  state.px = nx;
  state.py = ny;
  state.steps++;
  state.moving = true;
  audio.step(held.has('shift') && state.stamina > 0.05);
  chartAround(nx, ny, 2);
  onEnterCell(nx, ny);
  refreshCompass();
  return true;
}

function onEnterCell(x, y) {
  const g = state.garden;
  for (const b of g.blooms) {
    if (!b.taken && b.x === x && b.y === y) {
      b.taken = true;
      state.bloomsGot++;
      state.score += 100;
      popup(x, y, 'bloom +100', '#c2417a');
      audio.bloom(b.kind);
    }
  }
  for (const k of g.keys) {
    if (!k.taken && k.x === x && k.y === y) {
      k.taken = true;
      state.keysHeld++;
      state.score += 50;
      popup(x, y, 'brass key +50', '#b45309');
      toast('Brass key! Walk into a rose gate to open it.');
      audio.key();
    }
  }
  for (const f of g.fountains) {
    if (f.x === x && f.y === y) {
      state.checkpoint = { x, y };
      state.stamina = 1;
      if (!f.lit) {
        f.lit = true;
        state.score += 75;
        popup(x, y, 'checkpoint +75', '#0369a1');
        toast('Fountain checkpoint lit — wasps send you back here.');
        audio.fountain();
      }
    }
  }
  if (x === g.exit.x && y === g.exit.y) finishGarden();
}

function finishGarden() {
  const g = state.garden;
  const timeBonus = Math.max(0, Math.round((g.parSeconds - state.elapsed) * 12));
  const stepBonus = Math.max(0, (g.parSteps * 2 - state.steps) * 6);
  const chartBonus = state.chartedPct * 4;
  const gardenScore = state.score - state.campaignScore + 500 + timeBonus + stepBonus + chartBonus;
  state.score += 500 + timeBonus + stepBonus + chartBonus;
  state.campaignScore = state.score;
  const rank = rankFor({
    seconds: state.elapsed, steps: state.steps,
    parSeconds: g.parSeconds, parSteps: g.parSteps,
    bloomsGot: state.bloomsGot, bloomsTotal: g.spec.blooms, stings: state.stings,
  });
  const campaign = g.index === GARDENS.length - 1;
  state.result = {
    rank, campaign, sunset: false,
    seconds: state.elapsed, steps: state.steps,
    bloomsGot: state.bloomsGot, stings: state.stings,
    gardenScore, campaignTotal: state.campaignScore,
  };
  state.mode = 'complete';
  state.unlocked = Math.max(state.unlocked, Math.min(5, g.index + 1));
  store.set('unlocked', state.unlocked);
  if (state.campaignScore > state.bestTotal) {
    state.bestTotal = state.campaignScore;
    store.set('bestTotal', state.bestTotal);
  }
  audio.win();
}

/* --------------------------------- wasps --------------------------------- */

function updateWasps(dt) {
  const g = state.garden;
  for (const w of state.wasps) {
    // Smooth glide toward the wasp's logical cell.
    const speed = 5.5 * dt;
    w.px += Math.max(-speed, Math.min(speed, w.x - w.px));
    w.py += Math.max(-speed, Math.min(speed, w.y - w.py));
    if (state.mode !== 'playing') continue;
    w.moveAt -= dt;
    if (w.moveAt > 0) continue;
    w.moveAt = 0.62; // wasps step at a steady, dodgeable pace
    const blocked = shutGateSet(g);
    const scared = state.elapsed < w.scaredUntil;
    const field = bfsDistances(g, state.px, state.py, blocked);
    const here = field[w.y * g.cols + w.x];
    if (here === -1) continue;
    if (!scared && here > 14) continue; // too far to scent you: it naps
    // Step downhill toward the gardener (uphill when scared by a flare).
    let best = null;
    for (const d of DIRS) {
      if (g.walls[w.y * g.cols + w.x] & (1 << DIRS.indexOf(d))) continue;
      const nx = w.x + d.dx;
      const ny = w.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= g.cols || ny >= g.rows) continue;
      if (blocked.has(cellKey(nx, ny))) continue;
      const dist = field[ny * g.cols + nx];
      if (dist === -1) continue;
      if (scared ? (best === null || dist > best.dist) : dist === here - 1) {
        best = { x: nx, y: ny, dist };
        if (!scared) break;
      }
    }
    if (best && (scared || best.dist < here)) { w.x = best.x; w.y = best.y; }
    if (here <= 3 && !scared) audio.buzz();
    if (w.x === state.px && w.y === state.py && state.elapsed >= state.invulnUntil) sting(w);
  }
}

function sting(wasp) {
  state.stings++;
  const lost = Math.min(3, state.bloomsGot);
  state.bloomsGot -= lost;
  state.score = Math.max(state.campaignScore, state.score - 250 - lost * 100);
  popup(state.px, state.py, `STUNG! −${250 + lost * 100}`, '#b91c1c');
  toast(lost ? `Stung! Dropped ${lost} bloom${lost > 1 ? 's' : ''} — back to your checkpoint.` : 'Stung! Back to your checkpoint.');
  audio.sting();
  state.px = state.checkpoint.x;
  state.py = state.checkpoint.y;
  state.autoPath = null;
  state.invulnUntil = state.elapsed + 2.5;
  // The wasp, satisfied, drifts back to its corner.
  const spawn = state.garden.waspSpawns[state.wasps.indexOf(wasp)] ?? wasp;
  wasp.x = spawn.x; wasp.y = spawn.y; wasp.px = spawn.x; wasp.py = spawn.y;
  chartAround(state.px, state.py, 2);
  refreshCompass();
}

/* --------------------------------- tools --------------------------------- */

function useBee() {
  if (state.elapsed < state.beeReadyAt) { toast(`Bee resting… ${Math.ceil(state.beeReadyAt - state.elapsed)}s`); return; }
  const path = bfsPath(state.garden, state.px, state.py, state.garden.exit.x, state.garden.exit.y, shutGateSet(state.garden));
  if (!path) { toast('The bee is confused?! (no route)'); return; }
  state.beePath = path;
  state.beeUntil = state.elapsed + 4;
  state.beeReadyAt = state.elapsed + 12;
  state.score = Math.max(state.campaignScore, state.score - 150);
  popup(state.px, state.py, 'route lit −150', '#b45309');
  audio.bee();
}

function useFlare() {
  if (state.elapsed < state.flareReadyAt) { toast(`Flare recharging… ${Math.ceil(state.flareReadyAt - state.elapsed)}s`); return; }
  state.flareReadyAt = state.elapsed + 20;
  state.flareUntil = state.elapsed + 6;
  // Chart a wide ring around every lit fountain (and yourself).
  const sources = [{ x: state.px, y: state.py }, ...state.garden.fountains.filter((f) => f.lit)];
  for (const s of sources) chartAround(s.x, s.y, 6);
  for (const w of state.wasps) w.scaredUntil = state.elapsed + 6;
  toast('Fountain flare! Chart revealed, wasps scattered.');
  audio.flare();
}

function useChalk() {
  const key = cellKey(state.px, state.py);
  if (state.chalk.has(key)) state.chalk.delete(key);
  else state.chalk.add(key);
  audio.chalk();
}

function useRecall() {
  state.px = state.garden.start.x;
  state.py = state.garden.start.y;
  state.autoPath = null;
  state.score = Math.max(state.campaignScore, state.score - 100);
  popup(state.px, state.py, '↩ recalled −100', '#0369a1');
  toast('Back at START. The chart remembers the way.');
  chartAround(state.px, state.py, 2);
  refreshCompass();
}

/* --------------------------------- input --------------------------------- */

const KEY_DIRS = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
};

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  audio.ensure();
  if (key === 'shift') held.add('shift');
  if (KEY_DIRS[key]) held.add(key);

  if (state.mode === 'title') {
    if (key === 'enter' || key === ' ') startGarden(state.garden.index <= state.unlocked ? state.garden.index : 0);
    else if (key === 'h') { state.helpReturn = 'title'; state.mode = 'help'; }
    else if (/^[1-6]$/.test(key) && Number(key) - 1 <= state.unlocked) startGarden(Number(key) - 1);
    return;
  }
  if (state.mode === 'help') {
    if (key === 'h' || key === 'escape') state.mode = state.helpReturn;
    return;
  }
  if (state.mode === 'paused') {
    if (key === 'p' || key === 'escape') state.mode = key === 'p' ? 'playing' : 'title';
    if (key === 'escape') loadGarden(state.garden.index);
    return;
  }
  if (state.mode === 'complete') {
    if (key === 'enter') {
      if (state.result.campaign) { loadGarden(0); state.mode = 'title'; }
      else startGarden(state.garden.index + 1);
    } else if (key === 'escape') { loadGarden(state.garden.index); state.mode = 'title'; }
    return;
  }
  if (state.mode === 'sunset') {
    if (key === 'enter') startGarden(state.garden.index);
    else if (key === 'escape') { loadGarden(state.garden.index); state.mode = 'title'; }
    return;
  }
  // playing
  if (key === 'p') state.mode = 'paused';
  else if (key === 'h') { state.helpReturn = 'playing'; state.mode = 'help'; }
  else if (key === 'm') toast(audio.toggleMute() ? 'Sound off' : 'Sound on');
  else if (key === 'b') useBee();
  else if (key === 'f') useFlare();
  else if (key === 'c') useChalk();
  else if (key === 'r') useRecall();
  else if (key === 'escape') { loadGarden(state.garden.index); state.mode = 'title'; }
  else if (/^[1-6]$/.test(key) && Number(key) - 1 <= state.unlocked) startGarden(Number(key) - 1);
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  held.delete(key);
  if (key === 'shift') held.delete('shift');
});

canvas.addEventListener('pointerdown', (event) => {
  audio.ensure();
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * VIEW.w;
  const y = ((event.clientY - rect.top) / rect.height) * VIEW.h;
  if (state.mode === 'title') {
    for (const b of titleButtons()) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && b.garden <= state.unlocked) {
        startGarden(b.garden);
        return;
      }
    }
    return;
  }
  if (state.mode !== 'playing') return;
  // Click a maze cell (or the chart) to auto-walk there along a real route.
  let cell = null;
  if (state.geo && x >= state.geo.x && y >= state.geo.y
      && x < state.geo.x + state.geo.w && y < state.geo.y + state.geo.h) {
    cell = {
      x: Math.floor((x - state.geo.x) / state.geo.cell),
      y: Math.floor((y - state.geo.y) / state.geo.cell),
    };
  } else if (state.chartRect) {
    const c = state.chartRect;
    const cx = Math.floor((x - c.x) / c.cell);
    const cy = Math.floor((y - c.y) / c.cell);
    if (cx >= 0 && cy >= 0 && cx < state.garden.cols && cy < state.garden.rows) cell = { x: cx, y: cy };
  }
  if (!cell) return;
  if (!state.charted.has(cellKey(cell.x, cell.y))) {
    toast('That path is not charted yet — explore first!');
    return;
  }
  const path = bfsPath(state.garden, state.px, state.py, cell.x, cell.y, shutGateSet(state.garden));
  if (path && path.length > 1) {
    state.autoPath = path.slice(1);
    toast(`Auto-walking ${path.length - 1} steps (any key stops)`);
  } else if (!path) toast('No route there while gates are shut.');
});

/* ------------------------------ staged shots ------------------------------ */
// ?shot=cover|play|deep|end&seed=N stages a deterministic, real game state
// for screenshots. It is the game's own code rendering its own state — the
// same pattern the kit's starter uses — just with the gardener walked part
// way into a garden first.

function stageShot(name) {
  state.unlocked = 5;
  if (name === 'cover') {
    loadGarden(2);
    walkAlongRoute(0.8);
    gatherNearby(7);
    state.elapsed = 42;
    state.steps = Math.round(state.garden.parSteps * 0.8);
    state.score = 950;
    state.mode = 'title';
  } else if (name === 'play') {
    loadGarden(2);
    state.mode = 'playing';
    walkAlongRoute(0.45);
    gatherNearby(6);
    takeKeyIfNear();
    state.elapsed = 68;
    state.steps = Math.round(state.garden.parSteps * 0.62);
    state.score = 1450;
    useBeeStaged();
    toast('Bee-compass: the true route to the SUN GATE');
  } else if (name === 'deep') {
    loadGarden(5);
    state.mode = 'playing';
    walkAlongRoute(0.52);
    gatherNearby(9);
    takeKeyIfNear();
    openNearestGate();
    state.elapsed = 121;
    state.steps = Math.round(state.garden.parSteps * 0.71);
    state.score = 3900;
    state.campaignScore = 2600;
    useBeeStaged();
    toast('The Grand Topiary — wasps, gates and fountains');
  } else if (name === 'end') {
    loadGarden(5);
    walkAlongRoute(1);
    gatherNearby(15);
    state.elapsed = Math.round(state.garden.parSeconds * 0.82);
    state.steps = Math.round(state.garden.parSteps * 1.18);
    state.bloomsGot = 15;
    state.score = 12400;
    state.campaignScore = 9800;
    finishGarden();
  }
  refreshCompass();
}

function walkAlongRoute(fraction) {
  const g = state.garden;
  const path = bfsPath(g, g.start.x, g.start.y, g.exit.x, g.exit.y, shutGateSet(g));
  if (!path) return;
  const stop = Math.min(path.length - 1, Math.floor(path.length * fraction));
  for (let i = 0; i <= stop; i++) {
    chartAround(path[i].x, path[i].y, 2);
    // Chart a little extra around junctions so the map looks explored.
    if (i % 3 === 0) chartAround(path[i].x, path[i].y, 3);
  }
  const here = path[stop];
  state.px = here.x;
  state.py = here.y;
  state.facing = stop > 0 && path[stop].x < path[stop - 1].x ? -1 : 1;
  state.checkpoint = { ...here };
  for (const f of g.fountains) if (state.charted.has(cellKey(f.x, f.y))) f.lit = true;
}

function gatherNearby(count) {
  let got = 0;
  for (const b of state.garden.blooms) {
    if (got >= count) break;
    if (state.charted.has(cellKey(b.x, b.y))) { b.taken = true; got++; }
  }
  state.bloomsGot = got;
}

function takeKeyIfNear() {
  const k = state.garden.keys.find((key) => !key.taken && state.charted.has(cellKey(key.x, key.y)));
  if (k) { k.taken = true; state.keysHeld = 1; }
}

function openNearestGate() {
  const gate = state.garden.gates[0];
  if (gate) { gate.open = true; state.keysHeld = Math.max(1, state.keysHeld); }
}

function useBeeStaged() {
  const path = bfsPath(state.garden, state.px, state.py, state.garden.exit.x, state.garden.exit.y, shutGateSet(state.garden));
  state.beePath = path;
  state.beeUntil = state.elapsed + 999;
}

/* -------------------------------- main loop ------------------------------- */

let last = performance.now();
let displayPx = 0;
let displayPy = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = shot ? 12.34 : now / 1000; // staged shots freeze the animation clock

  if (state.mode === 'playing' && !shot) {
    state.elapsed += dt;
    audio.ambience(dt);
    if (state.elapsed >= state.garden.sunSeconds) {
      state.result = { sunset: true };
      state.mode = 'sunset';
      audio.sunset();
    }
    // Movement: held keys first (they cancel auto-walk), else auto-walk.
    moveCooldown -= dt;
    const sprinting = held.has('shift') && state.stamina > 0.04;
    const interval = sprinting ? 0.085 : 0.145;
    state.moving = false;
    if (moveCooldown <= 0) {
      let stepped = false;
      for (const key of held) {
        if (KEY_DIRS[key]) {
          state.autoPath = null;
          stepped = tryStep(KEY_DIRS[key][0], KEY_DIRS[key][1]);
          break;
        }
      }
      if (!stepped && state.autoPath && state.autoPath.length) {
        const next = state.autoPath[0];
        if (tryStep(next.x - state.px, next.y - state.py)) state.autoPath.shift();
        else state.autoPath = null;
        stepped = true;
      }
      if (stepped) {
        moveCooldown = interval;
        if (sprinting) state.stamina = Math.max(0, state.stamina - 0.055);
      }
    }
    if (!sprinting) state.stamina = Math.min(1, state.stamina + dt * 0.16);
    updateWasps(dt);
  } else if (!shot) {
    updateWasps(dt * 0.4); // gentle idle drift behind overlays
  }

  // Smooth gardener glide between cells.
  const glide = shot ? 1 : Math.min(1, dt * 14);
  displayPx += (state.px - displayPx) * glide;
  displayPy += (state.py - displayPy) * glide;
  const realPx = state.px;
  const realPy = state.py;
  state.px = displayPx;
  state.py = displayPy;
  draw(ctx, state, t);
  state.px = realPx;
  state.py = realPy;

  requestAnimationFrame(frame);
}

loadGarden(0);
displayPx = state.px;
displayPy = state.py;
if (shot) {
  stageShot(shot);
  displayPx = state.px;
  displayPy = state.py;
}
requestAnimationFrame(frame);
