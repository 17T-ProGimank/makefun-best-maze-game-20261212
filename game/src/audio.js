// Synthesized garden sounds — WebAudio only, no files, no network.
// Everything is a few oscillators and filtered noise: gravel steps, a bloom
// chime, a brass gate clang, an annoyed wasp, fountain sparkle, birdsong
// chirps in the background, and a small win arpeggio. M mutes.

export class GardenAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.birdTimer = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.1, freq = 900, q = 0.8, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  step(sprinting) { this.noise(0.07, { gain: sprinting ? 0.07 : 0.045, freq: sprinting ? 1400 : 1000 }); }
  bump() { this.tone(140, 0.09, { type: 'triangle', gain: 0.08, slideTo: 90 }); }
  bloom(kind) {
    const base = kind === 'sun' ? 880 : kind === 'violet' ? 740 : 990;
    this.tone(base, 0.22, { gain: 0.14 });
    this.tone(base * 1.5, 0.3, { gain: 0.1, delay: 0.07 });
  }
  key() { this.tone(1320, 0.12, { type: 'triangle', gain: 0.14 }); this.tone(1760, 0.2, { type: 'triangle', gain: 0.12, delay: 0.09 }); }
  gate() {
    this.tone(220, 0.35, { type: 'square', gain: 0.05, slideTo: 180 });
    this.noise(0.25, { gain: 0.08, freq: 2600, q: 4 });
    this.tone(660, 0.3, { type: 'triangle', gain: 0.1, delay: 0.12 });
  }
  locked() { this.tone(300, 0.12, { type: 'square', gain: 0.05 }); this.tone(260, 0.16, { type: 'square', gain: 0.05, delay: 0.11 }); }
  fountain() { [1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.35, { gain: 0.07, delay: i * 0.08 })); }
  bee() { this.tone(320, 0.5, { type: 'sawtooth', gain: 0.025, slideTo: 420 }); }
  flare() { this.noise(0.4, { gain: 0.06, freq: 3200, q: 1.5 }); this.tone(1568, 0.4, { gain: 0.06 }); }
  chalk() { this.noise(0.09, { gain: 0.06, freq: 2200, q: 2 }); }
  sting() {
    this.tone(180, 0.4, { type: 'sawtooth', gain: 0.12, slideTo: 90 });
    this.noise(0.3, { gain: 0.1, freq: 700 });
  }
  buzz() { this.tone(240, 0.18, { type: 'sawtooth', gain: 0.02, slideTo: 280 }); }
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', gain: 0.14, delay: i * 0.11 })); }
  sunset() { [784, 659, 523, 392].forEach((f, i) => this.tone(f, 0.55, { type: 'triangle', gain: 0.11, delay: i * 0.16 })); }

  /** Occasional distant birdsong while playing. Called with dt seconds. */
  ambience(dt) {
    if (!this.ctx || this.muted) return;
    this.birdTimer -= dt;
    if (this.birdTimer > 0) return;
    this.birdTimer = 2.5 + Math.random() * 5;
    const base = 2400 + Math.random() * 1200;
    const chirps = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < chirps; i++) {
      this.tone(base, 0.09, { gain: 0.018, slideTo: base * 1.25, delay: i * 0.14 });
    }
  }
}
