// frontend/src/utils/soundscape.js
// Zero-dependency Web Audio API soundscape:
//   1. Warm felt-piano / Rhodes chill study chord loop (Fmaj7 - Em7 - Dm9 - Cmaj9)
//   2. Cozy pink-noise rain on window glass + subtle soft droplet pips

const CHORDS = [
  { root: 174.61, tones: [261.63, 329.63, 392.0, 440.0], melody: [523.25, 659.25, 587.33] }, // Fmaj7
  { root: 164.81, tones: [246.94, 293.66, 392.0, 493.88], melody: [587.33, 493.88, 392.0] }, // Em7
  { root: 146.83, tones: [220.0, 261.63, 329.63, 392.0], melody: [523.25, 440.0, 392.0] }, // Dm9
  { root: 130.81, tones: [246.94, 293.66, 329.63, 392.0], melody: [493.88, 523.25, 392.0] }, // Cmaj9
];

const CHORD_INTERVAL_MS = 2600;
const DROPLET_INTERVAL_MS = 220;

function createPinkNoiseBuffer(ctx, seconds = 4) {
  const length = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    // Gentle edge crossfade to keep the loop seamless
    const fade = Math.min(2048, Math.floor(length * 0.05));
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      const tail = length - fade + i;
      out[i] = out[i] * w + out[tail] * (1 - w);
    }
  }
  return buffer;
}

class SoundscapeController {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.delayNode = null;
    this.rainGain = null;
    this.rainSource = null;
    this.dropletNoiseBuffer = null;

    this.unlocked = false;
    this.musicEnabled = true;
    this.rainActive = false;

    this.chordIdx = 0;
    this.chordTimer = null;
    this.dropletTimer = null;
  }

  _ensureGraph() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master output
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.9;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // --- Chill study music bus ---
    const musicGain = ctx.createGain();
    musicGain.gain.value = 0;
    musicGain.connect(masterGain);
    this.musicGain = musicGain;

    const musicFilter = ctx.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 1450;
    musicFilter.Q.value = 0.65;
    musicFilter.connect(musicGain);
    this.musicFilter = musicFilter;

    // Gentle feedback delay for warm room ambience
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.36;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1200;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.28;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.24;

    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);
    delayFilter.connect(wetGain);
    wetGain.connect(musicGain);
    this.delayNode = delay;

    // --- Cozy pink-noise rain bus ---
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainGain.connect(masterGain);
    this.rainGain = rainGain;

    const pinkBuffer = createPinkNoiseBuffer(ctx, 4);
    this.dropletNoiseBuffer = pinkBuffer;

    const rainSource = ctx.createBufferSource();
    rainSource.buffer = pinkBuffer;
    rainSource.loop = true;

    const rainLowpass = ctx.createBiquadFilter();
    rainLowpass.type = 'lowpass';
    rainLowpass.frequency.value = 1150;
    rainLowpass.Q.value = 0.4;

    const rainWarmth = ctx.createBiquadFilter();
    rainWarmth.type = 'bandpass';
    rainWarmth.frequency.value = 420;
    rainWarmth.Q.value = 0.35;

    const rainWarmthGain = ctx.createGain();
    rainWarmthGain.gain.value = 0.55;

    rainSource.connect(rainLowpass);
    rainLowpass.connect(rainGain);

    rainSource.connect(rainWarmth);
    rainWarmth.connect(rainWarmthGain);
    rainWarmthGain.connect(rainGain);

    rainSource.start();
    this.rainSource = rainSource;
  }

  _playNote(freq, startTime, duration, velocity = 0.08) {
    if (!this.ctx || !this.musicFilter || !this.delayNode) return;
    const ctx = this.ctx;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(velocity, startTime + 0.05);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, velocity * 0.35), startTime + 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration + 1.6);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.0018, startTime);
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.18;

    osc1.connect(env);
    osc2.connect(osc2Gain);
    osc2Gain.connect(env);

    env.connect(this.musicFilter);
    env.connect(this.delayNode);

    const stopAt = startTime + duration + 1.75;
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  _triggerChord() {
    if (!this.ctx || !this.unlocked || !this.musicEnabled) return;
    if (this.ctx.state !== 'running') return;

    const chord = CHORDS[this.chordIdx % CHORDS.length];
    this.chordIdx += 1;
    const t0 = this.ctx.currentTime + 0.03;

    // Warm root bass
    this._playNote(chord.root, t0, 2.2, 0.11);

    // Rolled Rhodes / felt-piano voicing
    chord.tones.forEach((freq, i) => {
      this._playNote(freq, t0 + 0.06 + i * 0.09, 1.9, 0.055);
    });

    // Sparse delicate upper melody
    if (Math.random() > 0.25) {
      const m1 = chord.melody[Math.floor(Math.random() * chord.melody.length)];
      this._playNote(m1, t0 + 0.72 + Math.random() * 0.25, 1.15, 0.042);
    }
    if (Math.random() > 0.52) {
      const m2 = chord.melody[Math.floor(Math.random() * chord.melody.length)];
      this._playNote(m2, t0 + 1.55 + Math.random() * 0.3, 0.95, 0.036);
    }
  }

  _triggerDroplet() {
    if (!this.ctx || !this.rainGain || !this.dropletNoiseBuffer) return;
    if (!this.unlocked || !this.rainActive || this.ctx.state !== 'running') return;
    if (Math.random() > 0.68) return;

    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.dropletNoiseBuffer;
    const startOffset = Math.random() * Math.max(0.5, this.dropletNoiseBuffer.duration - 0.1);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + Math.random() * 1300;
    bp.Q.value = 3.2;

    const env = ctx.createGain();
    const now = ctx.currentTime;
    const peak = 0.03 + Math.random() * 0.04;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.rainGain);

    src.start(now, startOffset, 0.045);
  }

  _syncSchedulers() {
    const canRun = this.unlocked && this.ctx;
    // Music chord loop
    if (canRun && this.musicEnabled) {
      if (!this.chordTimer) {
        this._triggerChord();
        this.chordTimer = setInterval(() => this._triggerChord(), CHORD_INTERVAL_MS);
      }
    } else if (this.chordTimer) {
      clearInterval(this.chordTimer);
      this.chordTimer = null;
    }

    // Rain droplet pips
    if (canRun && this.rainActive) {
      if (!this.dropletTimer) {
        this.dropletTimer = setInterval(() => this._triggerDroplet(), DROPLET_INTERVAL_MS);
      }
    } else if (this.dropletTimer) {
      clearInterval(this.dropletTimer);
      this.dropletTimer = null;
    }
  }

  _syncGains() {
    if (!this.ctx || !this.musicGain || !this.rainGain) return;
    const now = this.ctx.currentTime;
    const musicTarget = this.unlocked && this.musicEnabled ? 0.22 : 0;
    const rainTarget = this.unlocked && this.rainActive ? 0.28 : 0;
    this.musicGain.gain.setTargetAtTime(musicTarget, now, 0.35);
    this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.45);
  }

  unlock() {
    try {
      this._ensureGraph();
      if (!this.ctx) return false;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      this._syncGains();
      this._syncSchedulers();
      return true;
    } catch {
      return false;
    }
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    this._syncGains();
    this._syncSchedulers();
  }

  setRainActive(active) {
    this.rainActive = Boolean(active);
    this._syncGains();
    this._syncSchedulers();
  }

  dispose() {
    if (this.chordTimer) {
      clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.dropletTimer) {
      clearInterval(this.dropletTimer);
      this.dropletTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

export const soundscape = new SoundscapeController();
