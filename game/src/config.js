// LANTERNDEEP tuning: five flooded depths, palette, and scoring constants.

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
  shardScore: 150,
  keyScore: 100,
  gateScore: 75,
  depthClearScore: 1000,
};

export const PALETTE = {
  ink: '#06141c',
  deep: '#0a2230',
  panel: '#0d2b3a',
  panelEdge: '#1d4a5e',
  wallTop: '#3a7086',
  wallFace: '#183646',
  wallDark: '#122c3a',
  floorA: '#21506a',
  floorB: '#1c445c',
  floorDim: '#122f42',
  wallDim: '#16303f',
  amber: '#ffb84d',
  amberBright: '#ffd98a',
  coral: '#ff5d47',
  cyan: '#4de8e0',
  brass: '#e8b64c',
  water: '#1e7fa8',
  waterBright: '#3fc3e8',
  text: '#eaf6f8',
  muted: '#93b8c4',
  good: '#7fe8a8',
  bad: '#ff7a66',
};
