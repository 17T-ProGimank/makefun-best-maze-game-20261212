// Synthesized sound only — no audio files. A low drone for the flooded
// stone, plus small cues for steps, shards, gates, wraiths, the echo
// ping's returning bell, and the exit.

let ctx = null;
let master = null;
let muted = false;
let droneNodes = null;

export function isMuted() { return muted; }

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startDrone();
  return ctx;
}

function startDrone() {
  if (!ctx || droneNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 220;
  const oscA = ctx.createOscillator();
  oscA.type = 'sine'; oscA.frequency.value = 55;
  const oscB = ctx.createOscillator();
  oscB.type = 'triangle'; oscB.frequency.value = 82.5;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 60;
  lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
  oscA.connect(filter); oscB.connect(filter);
  filter.connect(gain); gain.connect(master);
  oscA.start(); oscB.start(); lfo.start();
  droneNodes = { oscA, oscB, lfo, gain };
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol = 0.12, freq = 900, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start(t0);
}

const CUES = {
  step: () => noiseBurst(0.05, 0.05, 420),
  splash: () => noiseBurst(0.16, 0.14, 1100),
  bump: () => tone(90, 0.09, 'square', 0.06, 60),
  locked: () => { tone(160, 0.12, 'square', 0.08); tone(120, 0.16, 'square', 0.08, null, 0.09); },
  shard: () => { tone(1320, 0.18, 'sine', 0.14); tone(1980, 0.24, 'sine', 0.1, null, 0.06); },
  key: () => { tone(880, 0.14, 'triangle', 0.16); tone(1174, 0.2, 'triangle', 0.16, null, 0.08); },
  gate: () => { noiseBurst(0.4, 0.16, 300); tone(98, 0.45, 'sawtooth', 0.07, 65); },
  brazier: () => { noiseBurst(0.3, 0.1, 700); tone(520, 0.3, 'sine', 0.08, 780); },
  sting: () => { tone(740, 0.4, 'sawtooth', 0.14, 180); noiseBurst(0.25, 0.1, 2400); },
  flare: () => { noiseBurst(0.5, 0.18, 1600); tone(300, 0.5, 'sine', 0.1, 1500); },
  chalk: () => noiseBurst(0.08, 0.08, 2600),
  recall: () => tone(900, 0.35, 'sine', 0.12, 240),
  // Echo Ping: a struck bell, then its fainter return off the far gate.
  echo: () => {
    tone(1568, 0.7, 'sine', 0.18);
    tone(2093, 0.5, 'sine', 0.08, null, 0.02);
    tone(1568, 0.6, 'sine', 0.07, null, 0.34);
    tone(1046, 0.8, 'sine', 0.05, null, 0.62);
  },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.16, null, i * 0.11)),
  over: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, 'sine', 0.14, null, i * 0.16)),
};

export function playCue(name) {
  if (!ctx || muted) return;
  const cue = CUES[name];
  if (cue) cue();
}
