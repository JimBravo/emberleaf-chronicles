// Tiny procedural sound engine: no audio files. Music and effects use WebAudio oscillators.

const TRACKS = {
  title: {
    step: 260, wave: 'triangle', bassWave: 'sine',
    melody: [64, 67, 71, 74, 71, 67, 64, 62, 64, 67, 72, 71, 67, 64, 62, null, 64, 67, 71, 76, 74, 71, 67, 64, 62, 64, 67, 71, 69, 67, 64, null, 62, 64, 67, 71, 74, 71, 69, 67, 64, null, 62, null, 60, null, null, null],
    bass: [40, null, null, null, 45, null, null, null, 40, null, null, null, 43, null, null, null, 40, null, null, null, 45, null, null, null, 48, null, null, null, 43, null, null, null, 40, null, null, null, 45, null, null, null, 40, null, null, null, 43, null, null, null],
  },
  overworld: {
    step: 190, wave: 'square', bassWave: 'triangle',
    melody: [69, null, 72, 74, 76, null, 74, 72, 69, null, 67, 69, 72, null, 69, null, 67, null, 69, 72, 76, null, 74, 72, 69, null, 67, 64, 67, null, 69, null, 72, null, 74, 76, 79, null, 76, 74, 72, null, 69, 72, 74, null, 72, null, 69, null, 67, 69, 64, null, 62, 64, 67, null, 69, null, 67, null, 64, null],
    bass: [45, null, null, 45, null, null, 52, null, 45, null, null, 45, null, null, 52, null, 43, null, null, 43, null, null, 50, null, 43, null, null, 43, null, null, 50, null, 48, null, null, 48, null, null, 55, null, 48, null, null, 48, null, null, 55, null, 41, null, null, 41, null, null, 48, null, 41, null, null, 41, null, null, 48, null],
  },
  town: {
    step: 205, wave: 'triangle', bassWave: 'sine',
    melody: [72, null, 76, null, 79, 76, 72, null, 74, null, 76, null, 72, null, 69, null, 72, null, 76, null, 79, 81, 79, null, 76, null, 74, 72, 74, null, 76, null, 69, null, 72, null, 74, null, 76, null, 79, null, 76, 74, 72, null, 69, null, 67, null, 69, null, 72, null, 74, null, 72, null, 69, null, null, null],
    bass: [48, null, null, null, 55, null, null, null, 45, null, null, null, 52, null, null, null, 48, null, null, null, 55, null, null, null, 53, null, null, null, 48, null, null, null, 45, null, null, null, 52, null, null, null, 48, null, null, null, 55, null, null, null, 41, null, null, null, 48, null, null, null, 45, null, null, null],
  },
  dungeon: {
    step: 220, wave: 'sawtooth', bassWave: 'triangle',
    melody: [57, null, 60, null, 64, null, 63, null, 57, null, 60, null, 65, null, 64, null, 57, null, 60, null, 64, 67, 65, null, 64, null, 60, null, 57, null, null, null, 55, null, 58, null, 62, null, 61, null, 55, null, 58, null, 63, null, 62, null, 57, null, 60, 63, 62, null, 60, null, 57, null, 52, null, null, null],
    bass: [33, null, null, null, 33, null, null, null, 36, null, null, null, 33, null, null, null, 31, null, null, null, 31, null, null, null, 34, null, null, null, 31, null, null, null, 33, null, null, null, 33, null, null, null, 36, null, null, null, 33, null, null, null, 29, null, null, null, 29, null, null, null, 32, null, null, null],
  },
  boss: {
    step: 125, wave: 'square', bassWave: 'sawtooth',
    melody: [64, 67, 70, 67, 64, 67, 70, 72, 71, 67, 64, 67, 71, 74, 71, 67, 64, 67, 70, 67, 64, 67, 70, 75, 74, 71, 67, 71, 74, 71, 67, 63, 64, 67, 70, 67, 64, 67, 70, 72, 75, 74, 71, 67, 64, null, 62, null],
    bass: [40, 40, null, 40, 40, null, 40, 40, 43, 43, null, 43, 43, null, 43, 43, 40, 40, null, 40, 40, null, 40, 40, 45, 45, null, 45, 45, null, 45, 45, 40, 40, null, 40, 40, null, 40, 40, 38, 38, null, 38, 40, 40, 40, 40],
  },
  victory: {
    step: 150, wave: 'square', bassWave: 'triangle',
    melody: [72, 76, 79, 84, 79, 84, 88, null, 86, 84, 79, 84, 88, null, null, null],
    bass: [48, null, 55, null, 48, null, 55, null, 41, null, 48, null, 53, null, null, null],
  },
};

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxOn = true;
    this.musicOn = true;
    this.track = null;
    this.timer = null;
    this.step = 0;
    this.volume = 0.7;
    this.unlocked = false;
  }
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.55;
      this.musicGain.connect(this.master);
      this.unlocked = true;
      if (this.track) this._startTimer();
    } catch {
      this.ctx = null;
    }
  }
  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }
  setMusicEnabled(on) {
    this.musicOn = on;
    if (!on) this.stopMusic();
    else if (this.track) this._startTimer();
  }
  setSfxEnabled(on) {
    this.sfxOn = on;
  }
  setTrack(name) {
    if (this.track === name) return;
    this.stopMusic();
    this.track = name;
    if (name && this.musicOn) this._startTimer();
  }
  stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.step = 0;
  }
  _startTimer() {
    if (!this.ctx || !this.track || !this.musicOn || this.timer) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const cfg = TRACKS[this.track];
    if (!cfg) return;
    const tick = () => {
      if (!this.ctx || !this.musicOn) return;
      const i = this.step % cfg.melody.length;
      const m = cfg.melody[i];
      const b = cfg.bass[i % cfg.bass.length];
      if (m != null) this._tone(NOTE(m), cfg.step / 1000 * 0.9, cfg.wave, 0.032, this.musicGain, NOTE(m) * 0.996);
      if (b != null) this._tone(NOTE(b), cfg.step / 1000 * 1.7, cfg.bassWave, 0.055, this.musicGain, null);
      if (cfg.wave === 'square' || cfg.wave === 'sawtooth') {
        // Keep the square leads softer with a quiet echo an octave below.
        if (m != null) this._tone(NOTE(m - 12), cfg.step / 1000 * 0.6, 'triangle', 0.018, this.musicGain, null);
      }
      this.step++;
    };
    tick();
    this.timer = setInterval(tick, cfg.step);
  }
  _tone(freq, dur, wave, vol, dest = null, slideTo = null) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(Math.max(20, freq), t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g);
      g.connect(dest || this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      /* audio is optional */
    }
  }
  _noise(dur, vol, highpass = 800) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = highpass;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(filt);
      filt.connect(g);
      g.connect(this.master);
      src.start(t);
    } catch {
      /* ignore */
    }
  }
  sfx(name) {
    if (!this.ctx || !this.sfxOn) return;
    const T = (f, d, w = 'square', v = 0.08, s = null) => this._tone(f, d, w, v, this.master, s);
    switch (name) {
      case 'select': T(660, 0.06, 'square', 0.05); break;
      case 'confirm': T(520, 0.06, 'square', 0.06); T(780, 0.09, 'square', 0.05); break;
      case 'no': T(180, 0.14, 'sawtooth', 0.06, 120); break;
      case 'talk': T(440, 0.05, 'triangle', 0.06); T(560, 0.07, 'triangle', 0.05); break;
      case 'slash': this._noise(0.11, 0.1, 1200); T(340, 0.1, 'sawtooth', 0.045, 170); break;
      case 'shoot': T(880, 0.12, 'triangle', 0.07, 440); break;
      case 'boomerang': T(420, 0.2, 'triangle', 0.06, 700); break;
      case 'hit': this._noise(0.07, 0.12, 500); T(190, 0.08, 'square', 0.07, 120); break;
      case 'hurt': T(240, 0.22, 'sawtooth', 0.11, 90); this._noise(0.12, 0.08, 300); break;
      case 'die': T(300, 0.35, 'sawtooth', 0.09, 70); break;
      case 'coin': T(1180, 0.05, 'square', 0.045); T(1560, 0.09, 'square', 0.04); break;
      case 'pickup': T(760, 0.06, 'triangle', 0.07); T(1040, 0.1, 'triangle', 0.06); break;
      case 'chest': T(420, 0.1, 'square', 0.05); T(560, 0.1, 'square', 0.05); T(840, 0.16, 'triangle', 0.07); break;
      case 'open': T(380, 0.12, 'square', 0.05, 520); break;
      case 'portal': T(220, 0.35, 'sine', 0.09, 880); T(440, 0.3, 'triangle', 0.05, 1100); break;
      case 'heal': T(520, 0.12, 'sine', 0.07); T(660, 0.12, 'sine', 0.07); T(880, 0.22, 'sine', 0.07); break;
      case 'quest': T(523, 0.11, 'square', 0.06); T(659, 0.11, 'square', 0.06); T(784, 0.11, 'square', 0.06); T(1047, 0.28, 'triangle', 0.08); break;
      case 'level': T(392, 0.1, 'square', 0.06); T(523, 0.1, 'square', 0.06); T(659, 0.1, 'square', 0.06); T(784, 0.1, 'square', 0.06); T(1047, 0.35, 'square', 0.07); break;
      case 'fish': T(330, 0.08, 'sine', 0.07, 220); break;
      case 'reel': T(600, 0.06, 'triangle', 0.06); T(900, 0.1, 'triangle', 0.06); break;
      case 'splash': this._noise(0.2, 0.08, 900); T(260, 0.16, 'sine', 0.05, 520); break;
      case 'boat': T(140, 0.25, 'triangle', 0.08, 90); this._noise(0.18, 0.05, 400); break;
      case 'sleep': T(330, 0.25, 'sine', 0.06); T(262, 0.35, 'sine', 0.05); break;
      case 'upgrade': this._noise(0.08, 0.1, 1500); T(660, 0.08, 'square', 0.06); T(990, 0.2, 'square', 0.06); break;
      default: break;
    }
  }
}
