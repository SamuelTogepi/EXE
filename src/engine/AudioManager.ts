import { GameSettings } from '../types/game';

export type MusicId = 'title' | 'explore' | 'corvus' | 'vex' | 'veil' | 'siege' | 'season1' | 'zx' | 'none';
type SfxId =
  | 'ui_click' | 'ui_hover' | 'victory' | 'defeat' | 'teleport' | 'synergy' | 'jump' | 'cape_lash' | 'chain'
  | 'pyro' | 'arctic' | 'absorb' | 'chrono' | 'blackhole' | 'charge_beam' | 'blast' | 'beam_fire'
  | 'scan' | 'melee' | 'melee_heavy' | 'dodge' | 'land' | 'land_heavy' | 'pickup' | 'shard' | 'cape_parry' | 'hit' | 'hurt'
  | 'step' | 'breach_open' | 'breach_seal' | 'rescue' | 'ring_pass' | 'ring_finish' | 'boss_roar' | 'stagger' | 'phase'
  | 'pylon_zap' | 'pylon_online' | 'sigil_break' | 'pool_freeze' | 'lan_ping' | 'low_hp' | 'combo_up' | 'firework';

// Scales per theme (Hz). Each theme also gets a bass root progression + drum feel.
const SCALES: Record<Exclude<MusicId, 'none'>, number[]> = {
  title: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46],
  explore: [220.0, 246.94, 277.18, 329.63, 369.99, 415.3, 493.88, 554.37],
  corvus: [196.0, 207.65, 233.08, 261.63, 311.13, 349.23, 392.0, 466.16],
  vex: [196.0, 207.65, 233.08, 261.63, 311.13, 349.23, 392.0, 440.0],
  veil: [174.61, 207.65, 233.08, 261.63, 311.13, 349.23, 415.3, 466.16],
  siege: [164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0],
  // New Year's Update 2027 — bright, processional, uneasy underneath
  season1: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
  // Model ZX — warm stadium baritone curdling minor; perfect fourths, held arrogance
  zx: [233.08, 261.63, 293.66, 349.23, 392.0, 466.16, 523.25, 587.33],
};
const BPM: Record<Exclude<MusicId, 'none'>, number> = {
  title: 84, explore: 104, corvus: 132, vex: 98, veil: 76, siege: 118, season1: 112, zx: 96,
};
const BASS_ROOTS: Record<Exclude<MusicId, 'none'>, number[]> = {
  title: [130.81, 116.54, 98.0, 146.83],
  explore: [110.0, 98.0, 123.47, 87.31],
  corvus: [98.0, 103.83, 116.54, 130.81],
  vex: [98.0, 92.5, 116.54, 103.83],
  veil: [87.31, 103.83, 116.54, 130.81],
  siege: [82.41, 98.0, 110.0, 123.47],
  season1: [130.81, 164.81, 196.0, 146.83],
  zx: [116.54, 123.47, 130.81, 98.0],
};
const PATTERNS: Record<Exclude<MusicId, 'none'>, number[]> = {
  title: [0, 2, 4, 5, 4, 2, 0, 4, 5, 4, 2, 0, 4, 7, 5, 4],
  explore: [0, 2, 3, 2, 4, 3, 2, 0, 5, 4, 2, 0, 3, 2, 4, 5],
  corvus: [0, 0, 2, 0, 4, 2, 0, 3, 0, 0, 5, 4, 2, 3, 2, 1],
  vex: [0, 2, 4, 2, 5, 4, 2, 0, 3, 5, 7, 5, 4, 2, 0, 2],
  veil: [0, 3, 5, 3, 7, 5, 3, 0, 4, 2, 5, 7, 5, 3, 2, 0],
  siege: [0, 2, 0, 4, 0, 3, 2, 1, 0, 2, 4, 5, 4, 2, 3, 2],
  season1: [0, 2, 4, 5, 4, 2, 0, 5, 7, 5, 4, 2, 5, 4, 2, 0],
  zx: [0, 0, 3, 0, 4, 3, 2, 0, 5, 4, 3, 2, 0, 3, 4, 3],
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private verb: ConvolverNode | null = null;
  private verbGain: GainNode | null = null;
  private music: MusicId = 'none';
  private nextMusic: MusicId = 'none';
  private fade = 1;
  private intensity = 0.3;
  private targetIntensity = 0.3;
  private muted = false;
  private masterVol = 1;
  private musicVol = 0.58;
  private sfxVol = 0.72;
  private ambVol = 0.6;
  private voiceVol = 0.85;
  private ambGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private unlocked = false;
  private step = 0;
  private bar = 0;
  private lastPulse = 0;
  private running = false;
  private noiseBuf: AudioBuffer | null = null;
  private rainGain: GainNode | null = null;

  unlock() {
    if (this.unlocked && this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambGain = this.ctx.createGain();
      this.voiceGain = this.ctx.createGain();
      this.ambGain.connect(this.master);
      this.voiceGain.connect(this.master);
      // Cheap generated-impulse reverb for space — music + select SFX feed it lightly
      this.verb = this.ctx.createConvolver();
      this.verb.buffer = this.makeImpulse(1.6, 2.2);
      this.verbGain = this.ctx.createGain();
      this.verbGain.gain.value = 0.18;
      this.musicGain.connect(this.master);
      this.sfxGain.connect(this.master);
      this.verb.connect(this.verbGain).connect(this.master);
      this.master.connect(this.ctx.destination);
      // Shared white-noise buffer so SFX never allocate per hit
      const len = Math.floor(this.ctx.sampleRate * 1);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyGains();
      this.unlocked = true;
      void this.ctx.resume();
      if (!this.running) {
        this.running = true;
        this.loop();
      }
    } catch {
      /* no audio */
    }
  }

  private makeImpulse(dur: number, decay: number): AudioBuffer | null {
    try {
      const ctx = this.ctx!;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    } catch {
      return null;
    }
  }

  applySettings(s: GameSettings) {
    this.muted = s.muted;
    this.masterVol = s.masterVolume;
    this.musicVol = s.musicVolume;
    this.sfxVol = s.sfxVolume;
    this.ambVol = s.ambienceVolume;
    this.voiceVol = s.dialogueVolume;
    this.applyGains();
  }

  /** Dialogue tones: a short phrase per line, pitched and shaped per character. Not recorded speech. */
  voice(speaker: string) {
    const ctx = this.ctx;
    if (!ctx || !this.voiceGain) return;
    const [base, type, gap, steps] = (({
      exe: [185, 'triangle', 0.07, [0, 3, 0, -2]], lan: [310, 'square', 0.055, [0, 4, 7, 4, 5]], kira: [350, 'sine', 0.065, [0, 2, 5]],
      pike: [150, 'square', 0.075, [0, 5, -1, 4]], zx: [128, 'sawtooth', 0.1, [0, 7, 12]], vex: [230, 'sawtooth', 0.09, [0, 6, 1]],
    }) as Record<string, [number, OscillatorType, number, number[]]>)[speaker] ?? [255, 'sine', 0.07, [0, 2, 0]];
    steps.forEach((st, i) => {
      const at = ctx.currentTime + i * gap;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = base * 2 ** (st / 12);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(type === 'sine' ? 0.5 : 0.25, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + gap * 1.2);
      o.connect(g).connect(this.voiceGain!);
      o.start(at);
      o.stop(at + gap * 1.3);
    });
  }

  private applyGains() {
    if (!this.master || !this.musicGain || !this.sfxGain) return;
    this.master.gain.value = this.muted ? 0 : this.masterVol;
    if (this.ambGain) this.ambGain.gain.value = this.ambVol * 0.7;
    if (this.voiceGain) this.voiceGain.gain.value = this.voiceVol * 0.3;
    this.musicGain.gain.value = this.musicVol * 0.34;
    this.sfxGain.gain.value = this.sfxVol * 0.55;
  }

  suspend() {
    void this.ctx?.suspend();
  }

  resume() {
    void this.ctx?.resume();
  }

  setMusic(id: MusicId) {
    if (id === this.music && id === this.nextMusic) return;
    // Crossfade: ramp out, then switch at silence
    if (this.music !== 'none' && id !== 'none' && id !== this.music) {
      this.nextMusic = id;
      this.fade = 0; // loop() ramps back up after switching
    } else {
      this.music = id;
      this.nextMusic = id;
      this.fade = id === 'none' ? 0 : 1;
    }
    if (id !== 'none') this.unlock();
  }

  setIntensity(n: number) {
    this.targetIntensity = Math.max(0, Math.min(1, n));
  }

  /** Steady rain bed, faded with the weather. */
  setRain(level: number) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain || !this.noiseBuf) return;
    if (!this.rainGain) {
      if (level < 0.02) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      src.connect(lp).connect(hp).connect(this.rainGain).connect(this.ambGain ?? this.sfxGain);
      src.start();
    }
    this.rainGain.gain.setTargetAtTime(level * 0.12, ctx.currentTime, 0.6);
  }

  /** One-shot stinger (boss phase change, victory swell). */
  stinger(kind: 'phase' | 'victory' | 'defeat' | 'discover') {
    if (!this.unlocked) this.unlock();
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const seq = kind === 'phase'
      ? [[98, 0], [103.83, 0.12], [155.56, 0.24]]
      : kind === 'victory'
        ? [[261.63, 0], [329.63, 0.14], [392.0, 0.28], [523.25, 0.42]]
        : kind === 'defeat'
          ? [[220.0, 0], [174.61, 0.25], [130.81, 0.5]]
          : [[523.25, 0], [783.99, 0.12]];
    for (const [f, at] of seq) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(0.22, now + at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.9);
      o.connect(g).connect(out);
      if (this.verb) { const send = ctx.createGain(); send.gain.value = 0.5; g.connect(send).connect(this.verb); }
      o.start(now + at);
      o.stop(now + at + 1);
    }
  }

  playSfx(id: SfxId) {
    if (!this.unlocked) this.unlock();
    const ctx = this.ctx;
    const out = this.sfxGain;
    if (!ctx || !out || this.muted) return;
    const now = ctx.currentTime;
    const beep = (freq: number, dur: number, type: OscillatorType = 'square', gain = 0.18, slide?: number, at = 0) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, now + at);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), now + at + dur);
      g.gain.setValueAtTime(gain, now + at);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      o.connect(g).connect(out);
      o.start(now + at);
      o.stop(now + at + dur + 0.02);
    };
    const noise = (dur: number, gain = 0.12, type: BiquadFilterType = 'highpass', freq = 800, at = 0, q = 0.8) => {
      if (!this.noiseBuf) return;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      n.loop = true;
      n.playbackRate.value = 0.7 + Math.random() * 0.6;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, now + at);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      n.connect(f).connect(g).connect(out);
      n.start(now + at);
      n.stop(now + at + dur + 0.02);
    };
    const thump = (freq: number, dur: number, gain: number, at = 0) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, now + at);
      o.frequency.exponentialRampToValueAtTime(Math.max(25, freq * 0.4), now + at + dur);
      g.gain.setValueAtTime(gain, now + at);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      o.connect(g).connect(out);
      o.start(now + at);
      o.stop(now + at + dur + 0.02);
    };
    switch (id) {
      case 'ui_click': beep(880, 0.06, 'square', 0.09); beep(1320, 0.05, 'triangle', 0.06); break;
      case 'ui_hover': beep(660, 0.04, 'sine', 0.05); break;
      case 'victory': this.stinger('victory'); break;
      case 'defeat': this.stinger('defeat'); thump(70, 0.8, 0.25); break;
      case 'teleport': beep(240, 0.18, 'sawtooth', 0.13, 1400); noise(0.14, 0.08, 'highpass', 1200); beep(1400, 0.1, 'sine', 0.06, 700, 0.1); break;
      case 'synergy': beep(392, 0.2, 'triangle', 0.13); beep(588, 0.28, 'triangle', 0.11); beep(784, 0.4, 'sine', 0.09); noise(0.25, 0.05, 'highpass', 3000); break;
      case 'jump': beep(280, 0.12, 'square', 0.09, 520); break;
      case 'cape_lash': noise(0.12, 0.15, 'bandpass', 900, 0, 1.4); beep(180, 0.12, 'sawtooth', 0.09, 90); break;
      case 'chain': beep(220, 0.1, 'square', 0.1, 110); beep(440, 0.08, 'square', 0.07, 220, 0.05); noise(0.08, 0.08, 'highpass', 2000, 0.02); break;
      case 'pyro': beep(140, 0.22, 'sawtooth', 0.15, 70); noise(0.22, 0.16, 'lowpass', 900); thump(90, 0.2, 0.12); break;
      case 'firework': beep(500, 0.35, 'sine', 0.04, 1500); thump(75, 0.4, 0.16, 0.35); noise(0.6, 0.07, 'bandpass', 2400, 0.36); break;
      case 'arctic': beep(980, 0.2, 'sine', 0.11, 420); beep(1400, 0.16, 'triangle', 0.07); noise(0.16, 0.08, 'highpass', 4000); break;
      case 'absorb': beep(180, 0.28, 'sine', 0.11, 520); beep(520, 0.2, 'sine', 0.07, 900, 0.18); break;
      case 'chrono': beep(660, 0.4, 'sine', 0.09, 220); beep(330, 0.4, 'triangle', 0.07); beep(165, 0.5, 'sine', 0.08, 110, 0.05); break;
      case 'blackhole': beep(90, 0.5, 'sawtooth', 0.15, 40); noise(0.4, 0.1, 'lowpass', 400); thump(55, 0.6, 0.2); break;
      case 'charge_beam': beep(200, 0.35, 'sawtooth', 0.12, 900); noise(0.3, 0.05, 'highpass', 2500); break;
      case 'beam_fire': thump(120, 0.3, 0.2); beep(800, 0.25, 'sawtooth', 0.1, 200); noise(0.25, 0.12, 'bandpass', 1800); break;
      case 'blast': beep(420, 0.1, 'square', 0.13, 180); noise(0.08, 0.09, 'highpass', 900); break;
      case 'scan': beep(740, 0.22, 'sine', 0.07, 1480); beep(1100, 0.18, 'triangle', 0.05); break;
      case 'melee': beep(160, 0.08, 'square', 0.15, 90); noise(0.06, 0.1, 'bandpass', 1400); break;
      case 'melee_heavy': thump(110, 0.25, 0.22); noise(0.14, 0.14, 'lowpass', 1200); beep(90, 0.2, 'square', 0.1, 50); break;
      case 'dodge': beep(520, 0.08, 'triangle', 0.09, 240); noise(0.07, 0.06, 'highpass', 2500); break;
      case 'land': noise(0.08, 0.09, 'lowpass', 600); thump(85, 0.1, 0.1); break;
      case 'land_heavy': thump(70, 0.3, 0.24); noise(0.2, 0.14, 'lowpass', 500); break;
      case 'pickup': beep(660, 0.08, 'triangle', 0.09); beep(990, 0.12, 'triangle', 0.09); break;
      case 'shard': beep(1174, 0.09, 'sine', 0.08); beep(1568, 0.14, 'sine', 0.07, undefined, 0.06); break;
      case 'cape_parry': beep(300, 0.08, 'square', 0.13); beep(900, 0.12, 'triangle', 0.09); noise(0.06, 0.1, 'highpass', 3500); break;
      case 'hit': beep(140, 0.08, 'square', 0.13, 70); noise(0.05, 0.07, 'bandpass', 1600); break;
      case 'hurt': beep(180, 0.18, 'sawtooth', 0.15, 80); thump(90, 0.22, 0.12); break;
      case 'step': beep(90 + Math.random() * 20, 0.05, 'sine', 0.045); break;
      case 'breach_open': beep(80, 0.6, 'sawtooth', 0.14, 320); noise(0.5, 0.1, 'lowpass', 700); break;
      case 'breach_seal': beep(520, 0.3, 'triangle', 0.11, 130); noise(0.3, 0.1, 'highpass', 1500); this.stinger('discover'); break;
      case 'rescue': beep(523, 0.15, 'triangle', 0.1); beep(784, 0.2, 'triangle', 0.09, undefined, 0.1); break;
      case 'ring_pass': beep(880, 0.1, 'sine', 0.1); beep(1174, 0.12, 'sine', 0.08, undefined, 0.05); break;
      case 'ring_finish': this.stinger('victory'); noise(0.4, 0.08, 'highpass', 2000); break;
      case 'boss_roar': thump(60, 0.9, 0.26); beep(110, 0.7, 'sawtooth', 0.12, 55); noise(0.7, 0.1, 'lowpass', 500); break;
      case 'stagger': beep(200, 0.3, 'square', 0.12, 800); thump(100, 0.3, 0.18); break;
      case 'phase': this.stinger('phase'); thump(75, 0.5, 0.2); break;
      case 'pylon_zap': noise(0.2, 0.14, 'highpass', 1800); beep(1800, 0.12, 'square', 0.07, 300); thump(130, 0.15, 0.12); break;
      case 'pylon_online': beep(440, 0.15, 'triangle', 0.1); beep(660, 0.15, 'triangle', 0.1, undefined, 0.1); beep(880, 0.3, 'sine', 0.09, undefined, 0.2); break;
      case 'sigil_break': thump(95, 0.4, 0.22); noise(0.35, 0.14, 'lowpass', 900); beep(300, 0.25, 'sawtooth', 0.08, 60); break;
      case 'pool_freeze': noise(0.3, 0.1, 'highpass', 3500); beep(1200, 0.25, 'sine', 0.08, 300); break;
      case 'lan_ping': beep(1046, 0.08, 'sine', 0.08); beep(1318, 0.1, 'sine', 0.07, undefined, 0.07); break;
      case 'low_hp': thump(65, 0.18, 0.16); beep(220, 0.12, 'sine', 0.06, 180, 0.02); break;
      case 'combo_up': beep(700 + Math.random() * 100, 0.07, 'square', 0.06, 1200); break;
    }
  }

  private loop = () => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const ctx = this.ctx;
    const out = this.musicGain;
    if (!ctx || !out || this.muted) return;
    if (ctx.state !== 'running') return;
    // Smooth crossfade + intensity glide
    this.intensity += (this.targetIntensity - this.intensity) * 0.06;
    if (this.nextMusic !== this.music) {
      this.fade = Math.max(0, this.fade - 0.06);
      if (this.fade <= 0) {
        this.music = this.nextMusic;
        this.step = 0;
        this.bar = 0;
      }
    } else if (this.music !== 'none') {
      this.fade = Math.min(1, this.fade + 0.04);
    }
    if (this.music === 'none' || this.fade <= 0.01) return;
    const now = ctx.currentTime;
    const bpm = BPM[this.music];
    const stepDur = 60 / bpm / 2;
    if (now - this.lastPulse < stepDur) return;
    this.lastPulse = now;
    this.step = (this.step + 1) & 31;
    if (this.step === 0) this.bar++;
    const scale = SCALES[this.music];
    const roots = BASS_ROOTS[this.music];
    const pat = PATTERNS[this.music];
    const i = this.intensity;
    const g = this.fade;

    const tone = (freq: number, dur: number, type: OscillatorType, gain: number, at = 0, lp = 900 + i * 2400, verbSend = 0) => {
      const o = ctx.createOscillator();
      const gn = ctx.createGain();
      const f = ctx.createBiquadFilter();
      o.type = type;
      o.frequency.value = freq;
      f.type = 'lowpass';
      f.frequency.value = lp;
      gn.gain.setValueAtTime(0.0001, now + at);
      gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * g), now + at + 0.02);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      o.connect(f).connect(gn).connect(out);
      if (verbSend > 0 && this.verb) { const s = ctx.createGain(); s.gain.value = verbSend; gn.connect(s).connect(this.verb); }
      o.start(now + at);
      o.stop(now + at + dur + 0.05);
    };
    const drum = (kind: 'kick' | 'snare' | 'hat' | 'tom', at = 0, gain = 1) => {
      if (kind === 'kick') {
        const o = ctx.createOscillator();
        const gn = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(this.music === 'title' ? 120 : 150, now + at);
        o.frequency.exponentialRampToValueAtTime(42, now + at + 0.12);
        gn.gain.setValueAtTime((0.5 + i * 0.3) * gain * g, now + at);
        gn.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.22);
        o.connect(gn).connect(out);
        o.start(now + at);
        o.stop(now + at + 0.25);
      } else if (this.noiseBuf) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuf;
        n.loop = true;
        const f = ctx.createBiquadFilter();
        const gn = ctx.createGain();
        if (kind === 'snare') { f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.9; }
        else if (kind === 'hat') { f.type = 'highpass'; f.frequency.value = 7500; }
        else { f.type = 'lowpass'; f.frequency.value = 500; }
        const dur = kind === 'hat' ? 0.05 : 0.14;
        gn.gain.setValueAtTime((kind === 'hat' ? 0.1 : 0.28) * gain * g * (0.5 + i * 0.7), now + at);
        gn.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
        n.connect(f).connect(gn).connect(out);
        n.start(now + at);
        n.stop(now + at + dur + 0.02);
      }
    };

    const boss = this.music === 'corvus' || this.music === 'vex' || this.music === 'siege';
    // --- Drums: four-on-floor kicks, backbeat snare, driving hats at intensity ---
    if (this.step % 4 === 0) drum('kick');
    if (this.music !== 'title' && this.step % 8 === 4) drum('snare');
    if (i > 0.35 && this.step % 2 === 0) drum('hat', 0, 0.5 + i * 0.5);
    if (boss && i > 0.55 && this.step % 16 === 14) drum('tom');
    if (this.music === 'corvus' && this.step % 2 === 0) drum('kick', 0, 0.35);
    // --- Bass: root movement per bar with octave pops ---
    if (this.step % 8 === 0 || (i > 0.5 && this.step % 8 === 5)) {
      const root = roots[this.bar % roots.length];
      tone(root, 0.5, 'triangle', 0.16, 0, 600);
      if (i > 0.6 && this.step % 16 === 8) tone(root * 2, 0.25, 'square', 0.05, 0, 1200);
    }
    // --- Lead arp ---
    const note = pat[this.step % pat.length];
    if (this.step % 2 === 0 || this.music === 'title' || this.music === 'veil') {
      const oct = this.step % 32 < 16 ? 1 : 2;
      const veil = this.music === 'veil';
      tone(scale[note % scale.length] * oct * 0.5, veil ? 0.5 : 0.22 + (this.music === 'title' ? 0.18 : 0),
        this.music === 'vex' || veil ? 'triangle' : 'square', 0.042 + i * 0.038, 0, 900 + i * 2400, veil || this.music === 'title' ? 0.6 : 0.15);
    }
    // --- Harmony pads (bar change) ---
    if (this.step % 16 === 0) {
      const root = roots[this.bar % roots.length];
      tone(root, 2.2, 'sine', 0.055, 0, 800, 0.5);
      tone(root * 1.5, 2.2, 'sine', 0.04, 0, 800, 0.5);
      tone(root * 2, 2.0, 'triangle', 0.025, 0, 1200, 0.4);
    }
    // --- Sparkle counter-melody at high intensity ---
    if (i > 0.6 && this.step % 4 === 2) tone(scale[4] * 2, 0.09, 'square', 0.028, 0, 4000, 0.3);
    // --- Boss choir-ish swell ---
    if (boss && this.step % 32 === 24) {
      tone(scale[0] * 0.5, 1.4, 'sawtooth', 0.03, 0, 700, 0.7);
      tone(scale[3] * 0.5, 1.4, 'sawtooth', 0.03, 0.05, 700, 0.7);
    }
  };
}

export const audioManager = new AudioManager();
