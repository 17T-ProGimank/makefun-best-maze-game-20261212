// LANTERNDEEP tuning: five flooded depths, high-contrast palette, scoring.
// Round 2 palette rule: corridors are ALWAYS bright (pale sand where the
// lantern has been, clear mid-teal where it has not) and walls are near-
// black navy with a pale rim, so wall vs corridor reads at a glance even
// when the screenshot is shrunk to a thumbnail.

export const VIEW = { width: 1280, height: 800 };

export const DEPTHS = [
  { name: 'The Shallows',      w: 15, h: 11, shards: 6,  gates: 1, wraiths: 1, braziers: 2, braid: 0.35, parTime: 75,  parSteps: 70,  floodDelay: 28, floodSpan: 150 },
  { name: 'Tidebound Halls',   w: 19, h: 13, shards: 8,  gates: 1, wraiths: 2, braziers: 2, braid: 0.30, parTime: 105, parSteps: 105, floodDelay: 30, floodSpan: 170 },
  { name: 'The Drowned Choir', w: 23, h: 15, shards: 10, gates: 2, wraiths: 2, braziers: 3, braid: 0.28, parTime: 140, parSteps: 145, floodDelay: 32, floodSpan: 190 },
  { name: 'Brassdeep Vaults',  w: 25, h: 17, shards: 12, gates: 2, wraiths: 3, braziers: 3, braid: 0.25, parTime: 175, parSteps: 185, floodDelay: 34, floodSpan: 210 },
  { name: 'The Lantern Abyss', w: 29, h: 19, shards: 14, gates: 2, wraiths: 3, braziers: 4, braid: 0.22, parTime: 220, parSteps: 240, floodDelay: 36, floodSpan: 240 },
];

export const TUNING = {
  startOil: 100,
  oilDrainPerSec: 0.32,      // a lit lantern always burns down
  floodOilPerSec: 4.5,       // standing in risen water is far worse
  wraithOilHit: 18,
  brazierOil: 45,
  stepSeconds: 0.155,
  sprintSeconds: 0.085,
  floodStepSlowdown: 1.7,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 22,
  revealRadius: 3.6,
  flareRadius: 6.5,
  flareCharges: 3,
  chalkCharges: 8,
  ropeCharges: 2,
  recallScoreCost: 250,
  // Echo Ping (Q): burn oil to hear the way out. Reveals the shortest
  // route to the EXIT for a few seconds and startles nearby wraiths back.
  echoOilCost: 6,
  echoScoreCost: 25,
  echoDuration: 4,           // seconds the glowing route stays lit
  echoCooldown: 5,           // seconds before the next ping
  echoStartleRadius: 3,      // wraiths this close to the route recoil
  echoStartleSteps: 2,       // cells a startled wraith is pushed back
  shardScore: 150,
  keyScore: 100,
  gateScore: 75,
  depthClearScore: 1000,
};

export const PALETTE = {
  ink: '#050e16',
  deep: '#0a2230',
  panel: '#0d2b3a',
  panelEdge: '#2a6a86',
  // Walls: near-black navy, pale top rim.
  wallFace: '#0b1c2c',
  wallDim: '#081625',
  wallRim: '#7fb6c9',
  wallRimDim: '#4d8296',
  // Corridors: pale cream/sand explored, clear mid-teal unexplored.
  floorSeenA: '#f2e3ba',
  floorSeenB: '#e9d5a3',
  floorFogA: '#2e8a96',
  floorFogB: '#277a88',
  // Flooded corridors: vivid saturated blue, unmistakable.
  water: '#0f6fe8',
  waterFog: '#1a5fc0',
  waterBright: '#7fd4ff',
  trail: '#ff9d1c',
  echo: '#ffe45e',
  amber: '#ffb84d',
  amberBright: '#ffd98a',
  coral: '#ff4b33',
  cyan: '#19e3d8',
  brass: '#f2b83c',
  text: '#f4fbfc',
  muted: '#a9cdd6',
  good: '#7fe8a8',
  bad: '#ff7a66',
};
