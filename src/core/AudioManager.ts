/**
 * Procedural Web Audio SFX (no audio assets in the bundle).
 * The AudioContext is created on the first user gesture to satisfy autoplay
 * policies, and it is muted while an ad is playing.
 */
import { Music, makeImpulse, type SongSpec } from './Music';

/** Driving neon-synth battle track (A minor, 124 bpm). */
const SONG_BATTLE: SongSpec = {
  bpm: 124,
  chords: [
    [57, 60, 64, 69],
    [53, 57, 60, 65],
    [48, 55, 60, 64],
    [55, 59, 62, 67],
  ],
  kick: 'x---x---x---x---',
  snare: '----x-------x---',
  hat: '--x---x---x---x-',
  bass: '0.0.0.0.0.0.0.2.',
  arp: '0123012301230123',
  arpOctave: 12,
  padType: 'sawtooth',
  arpType: 'square',
  bassType: 'sawtooth',
  padCutoff: 1600,
};
const SONG_BOSS: SongSpec = {
  ...SONG_BATTLE,
  bpm: 132,
  chords: [
    [52, 55, 59, 64],
    [53, 56, 60, 65],
    [52, 55, 59, 64],
    [50, 53, 57, 62],
  ],
  kick: 'x-x-x---x-x-x---',
  hat: 'xxxxxxxxxxxxxxxx',
  bass: '0000000000000022',
  arp: '0.2.1.3.0.2.1.3.',
};
const SONG_MENU: SongSpec = {
  ...SONG_BATTLE,
  bpm: 92,
  arp: '0...1...2...3...',
};

export type SfxName =
  | 'shoot'
  | 'tesla'
  | 'missile'
  | 'frost'
  | 'hit'
  | 'kill'
  | 'xp'
  | 'dash'
  | 'levelUp'
  | 'boss'
  | 'ui'
  | 'chest'
  | 'evolve'
  | 'hurt'
  | 'coreHit'
  | 'victory'
  | 'defeat';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private final: GainNode | null = null;
  private music: Music | null = null;
  private musicMode = '';
  private wantMode: 'menu' | 'battle' | 'boss' = 'menu';
  private noise: AudioBuffer | null = null;
  private muted = false;
  private adMuted = false;
  private lastShotAt = 0;
  private xpStreak = 0;
  private xpLastAt = 0;

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(v: boolean): void {
    this.muted = v;
    this.applyMaster();
  }

  setAdMute(v: boolean): void {
    this.adMuted = v;
    this.applyMaster();
  }

  private applyMaster(): void {
    if (!this.master || !this.ctx) return;
    const target = this.muted || this.adMuted ? 0 : 0.9;
    const node = this.final ?? this.master;
    try {
      node.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    } catch {
      node.gain.value = target;
    }
  }

  /** Must be called from a user gesture (click / keydown / touch). */
  resume(): void {
    if (!this.ctx) {
      try {
        const Ctor: typeof AudioContext =
          window.AudioContext ?? (window as any).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        const ctx = this.ctx;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.ratio.value = 4;
        comp.connect(ctx.destination);
        this.final = ctx.createGain();
        this.final.gain.value = this.muted || this.adMuted ? 0 : 0.9;
        this.final.connect(comp);
        const verb = ctx.createConvolver();
        verb.buffer = makeImpulse(ctx, 2.2, 2.8);
        const verbIn = ctx.createGain();
        verbIn.connect(verb);
        const verbOut = ctx.createGain();
        verbOut.gain.value = 0.35;
        verb.connect(verbOut);
        verbOut.connect(this.final);
        this.master = ctx.createGain();
        this.master.gain.value = 0.6;
        this.master.connect(this.final);
        const send = ctx.createGain();
        send.gain.value = 0.18;
        this.master.connect(send);
        send.connect(verbIn);
        const len = Math.floor(ctx.sampleRate * 0.6);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = buf;
        this.music = new Music(ctx, this.final, verbIn, buf);
        this.music.setVolume(0.42);
        this.applyMusic();
      } catch (e) {
        console.warn('[AegisCore] WebAudio unavailable', e);
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /** cheap to call every frame: only acts when the mode changes */
  syncMusic(mode: 'menu' | 'battle' | 'boss', danger = 0): void {
    this.wantMode = mode;
    if (this.musicMode !== mode) this.applyMusic();
    this.music?.setDanger(danger);
  }

  private applyMusic(): void {
    if (!this.music) return;
    this.musicMode = this.wantMode;
    if (this.wantMode === 'boss') {
      this.music.play(SONG_BOSS);
      this.music.setIntensity(1);
    } else if (this.wantMode === 'battle') {
      this.music.play(SONG_BATTLE);
      this.music.setIntensity(1);
    } else {
      this.music.play(SONG_MENU);
      this.music.setIntensity(0.3);
    }
  }

  private tone(
    type: OscillatorType,
    freq: number,
    endFreq: number,
    dur: number,
    vol: number,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noiseBurst(dur: number, vol: number, filterType: BiquadFilterType, freq: number, delay = 0): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noise) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filt = ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(freq, t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  play(name: SfxName, opts?: { pitch?: number }): void {
    if (!this.ctx || this.muted || this.adMuted) return;
    const now = this.ctx.currentTime;
    switch (name) {
      case 'shoot':
        // Rate-limit so a full auto build does not turn into noise soup.
        if (now - this.lastShotAt < 0.035) return;
        this.lastShotAt = now;
        this.tone('square', 680 * (opts?.pitch ?? 1), 260, 0.07, 0.05);
        break;
      case 'tesla':
        this.noiseBurst(0.11, 0.09, 'highpass', 1800);
        this.tone('sawtooth', 1400, 600, 0.07, 0.03);
        break;
      case 'missile':
        this.tone('triangle', 320, 140, 0.16, 0.05);
        this.noiseBurst(0.12, 0.04, 'bandpass', 900);
        break;
      case 'frost':
        this.tone('sine', 900, 180, 0.35, 0.06);
        this.noiseBurst(0.3, 0.05, 'highpass', 2600);
        break;
      case 'hit':
        this.tone('triangle', 880, 620, 0.045, 0.035);
        break;
      case 'kill':
        this.tone('sine', 180, 60, 0.14, 0.09);
        this.noiseBurst(0.12, 0.06, 'highpass', 3200);
        break;
      case 'xp': {
        const nowMs = performance.now();
        this.xpStreak = nowMs - this.xpLastAt < 900 ? Math.min(12, this.xpStreak + 1) : 0;
        this.xpLastAt = nowMs;
        const semi = this.xpStreak;
        const f = 880 * Math.pow(2, semi / 12);
        this.tone('triangle', f, f, 0.075, 0.035);
        break;
      }
      case 'dash':
        this.noiseBurst(0.24, 0.07, 'bandpass', 1500);
        this.tone('sine', 420, 160, 0.2, 0.03);
        break;
      case 'levelUp':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone('triangle', f, f, 0.16, 0.06, i * 0.075),
        );
        break;
      case 'boss':
        this.tone('sawtooth', 70, 150, 0.9, 0.08);
        this.tone('sawtooth', 150, 70, 0.9, 0.06, 0.9);
        break;
      case 'ui':
        this.tone('square', 1250, 1250, 0.03, 0.025);
        break;
      case 'chest':
        [659.25, 880, 1174.66].forEach((f, i) => this.tone('sine', f, f, 0.2, 0.06, i * 0.08));
        break;
      case 'evolve':
        [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) =>
          this.tone('sawtooth', f, f, 0.2, 0.045, i * 0.06),
        );
        break;
      case 'hurt':
        this.tone('sawtooth', 260, 80, 0.24, 0.14);
        this.tone('square', 90, 45, 0.18, 0.1);
        this.noiseBurst(0.18, 0.1, 'lowpass', 900);
        break;
      case 'coreHit':
        this.tone('sine', 120, 55, 0.3, 0.1);
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          this.tone('triangle', f, f, 0.34, 0.07, i * 0.12),
        );
        break;
      case 'defeat':
        [392, 329.63, 261.63, 196].forEach((f, i) =>
          this.tone('sawtooth', f, f * 0.98, 0.34, 0.06, i * 0.14),
        );
        break;
      default:
        break;
    }
  }
}
