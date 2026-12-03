/**
 * Real-time procedural sports-broadcast orchestral music & tension synthesizer.
 * Zero external copyrighted audio; runs cleanly in Web Audio API with smooth gain ducking.
 */
export type MusicIntensity =
  | 'IDLE'
  | 'OPENING'
  | 'INTRO'
  | 'STAR_INTRO'
  | 'BIDDING_CALM'
  | 'BIDDING_COMPETITIVE'
  | 'SUSPENSE'
  | 'SOLD_ACCENT';

class BroadcastMusicEngine {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private stepTimer: number | null = null;
  private stepIndex = 0;
  private intensity: MusicIntensity = 'IDLE';

  public enabled = true;
  public volume = 0.35;
  public masterVolume = 0.8;
  public muted = false;
  private ducked = false;

  attach(ctx: AudioContext, masterBus: AudioNode): void {
    if (this.ctx === ctx && this.musicBus) return;
    this.ctx = ctx;

    const bus = ctx.createGain();
    const duck = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;

    duck.gain.value = 1.0;
    bus.gain.value = this.computeTargetGain();

    filter.connect(duck);
    duck.connect(bus);
    bus.connect(masterBus);

    this.filter = filter;
    this.duckGain = duck;
    this.musicBus = bus;

    if (this.stepTimer === null && typeof window !== 'undefined') {
      this.stepTimer = window.setInterval(() => this.tickBar(), 650);
    }
  }

  private computeTargetGain(): number {
    if (!this.enabled || this.muted) return 0;
    const base = Math.max(0, Math.min(1, this.masterVolume * this.volume));
    const intensityScale: Record<MusicIntensity, number> = {
      IDLE: 0.22,
      OPENING: 0.52,
      INTRO: 0.42,
      STAR_INTRO: 0.56,
      BIDDING_CALM: 0.34,
      BIDDING_COMPETITIVE: 0.48,
      SUSPENSE: 0.26,
      SOLD_ACCENT: 0.55,
    };
    return base * intensityScale[this.intensity] * 0.42;
  }

  syncGain(): void {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(this.computeTargetGain(), now, 0.25);
    if (this.filter) {
      const cutoff =
        this.intensity === 'BIDDING_COMPETITIVE' || this.intensity === 'STAR_INTRO'
          ? 2100
          : this.intensity === 'SUSPENSE'
            ? 850
            : 1450;
      this.filter.frequency.setTargetAtTime(cutoff, now, 0.3);
    }
  }

  setIntensity(next: MusicIntensity): void {
    if (this.intensity === next) return;
    this.intensity = next;
    this.syncGain();
    if (next === 'SOLD_ACCENT') {
      this.playCelebratorySwell();
    }
  }

  /**
   * Smoothly lowers background music whenever the auctioneer speaks (Audio Ducking).
   */
  setDucked(isSpeaking: boolean): void {
    this.ducked = isSpeaking;
    if (!this.ctx || !this.duckGain) return;
    const target = this.ducked ? 0.26 : 1.0;
    this.duckGain.gain.setTargetAtTime(target, this.ctx.currentTime, isSpeaking ? 0.08 : 0.35);
  }

  private tickBar(): void {
    if (!this.ctx || !this.filter || !this.enabled || this.muted || this.masterVolume <= 0) return;
    if (this.ctx.state !== 'running') return;
    if (this.intensity === 'IDLE') return;

    const now = this.ctx.currentTime;
    const step = this.stepIndex % 8;
    this.stepIndex += 1;

    // Warm D-minor / F-major broadcast chord progression (no harsh synth tones)
    const bassFreqs = [73.42, 73.42, 87.31, 87.31, 65.41, 65.41, 82.41, 73.42]; // D2 -> F2 -> C2 -> E2
    const padChords = [
      [146.83, 220.0, 261.63], // Dm7
      [146.83, 220.0, 293.66], // Dm
      [174.61, 220.0, 261.63], // F
      [174.61, 261.63, 329.63], // Fmaj7
      [130.81, 196.0, 261.63], // C
      [130.81, 196.0, 246.94], // Cmaj7
      [164.81, 220.0, 293.66], // A/E sus
      [146.83, 220.0, 261.63], // Dm7
    ];

    // Warm string pad every 2 steps (1.3s)
    if (step % 2 === 0) {
      const chord = padChords[step];
      chord.forEach((freq) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.08, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.45);
        osc.connect(g);
        g.connect(this.filter!);
        osc.start(now);
        osc.stop(now + 1.5);
      });

      // Sub-bass anchor
      const sub = this.ctx.createOscillator();
      const subG = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(bassFreqs[step], now);
      subG.gain.setValueAtTime(0.001, now);
      subG.gain.linearRampToValueAtTime(0.16, now + 0.12);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      sub.connect(subG);
      subG.connect(this.filter);
      sub.start(now);
      sub.stop(now + 1.4);
    }

    // Subtle cinematic pulse percussion during competitive bidding / star intro
    if (
      this.intensity === 'BIDDING_COMPETITIVE' ||
      this.intensity === 'STAR_INTRO' ||
      this.intensity === 'OPENING'
    ) {
      const pulse = this.ctx.createOscillator();
      const pGain = this.ctx.createGain();
      pulse.type = 'sine';
      pulse.frequency.setValueAtTime(step % 2 === 0 ? 96 : 112, now);
      pulse.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      pGain.gain.setValueAtTime(step % 2 === 0 ? 0.14 : 0.08, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      pulse.connect(pGain);
      pGain.connect(this.filter);
      pulse.start(now);
      pulse.stop(now + 0.2);
    } else if (this.intensity === 'SUSPENSE' && step % 2 === 0) {
      // Quiet low heartbeat during Going Once / Going Twice
      const heart = this.ctx.createOscillator();
      const hGain = this.ctx.createGain();
      heart.type = 'sine';
      heart.frequency.setValueAtTime(64, now);
      heart.frequency.exponentialRampToValueAtTime(38, now + 0.22);
      hGain.gain.setValueAtTime(0.18, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      heart.connect(hGain);
      hGain.connect(this.filter);
      heart.start(now);
      heart.stop(now + 0.3);
    }
  }

  private playCelebratorySwell(): void {
    if (!this.ctx || !this.filter || !this.enabled || this.muted) return;
    const now = this.ctx.currentTime;
    // Warm D major broadcast resolution chord after gavel strike
    [293.66, 369.99, 440.0, 587.33].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + 0.18 + i * 0.03);
      g.gain.setValueAtTime(0.001, now + 0.18 + i * 0.03);
      g.gain.linearRampToValueAtTime(0.11, now + 0.32 + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
      osc.connect(g);
      g.connect(this.filter!);
      osc.start(now + 0.18 + i * 0.03);
      osc.stop(now + 1.9);
    });
  }
}

export const musicEngine = new BroadcastMusicEngine();
