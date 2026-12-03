import { musicEngine } from './musicEngine';

/**
 * Broadcast-grade Web Audio mixer & physical SFX synthesizer.
 * Features:
 * - Procedural impulse-response indoor auditorium reverb
 * - Physical wooden auction gavel strike (ONLY on confirmed PLAYER_SOLD)
 * - Soft mic click / table cue on bid placement (no arcade beeps)
 * - Low-level indoor auction hall room ambience + polite SOLD room applause
 * - Smooth master compressor & audio ducking coordination with musicEngine
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private hallReverb: ConvolverNode | null = null;
  private ambienceStarted = false;
  private onUnlockChange: ((unlocked: boolean) => void) | null = null;

  public masterVolume = 0.8;
  public sfxVolume = 0.85;
  public ambienceVolume = 0.25;
  public musicVolume = 0.35;
  public sfxEnabled = true;
  public ambienceEnabled = true;
  public musicEnabled = true;
  public muted = false;

  setUnlockListener(cb: (unlocked: boolean) => void): void {
    this.onUnlockChange = cb;
  }

  isAudioRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  private createHallImpulse(ctx: AudioContext): AudioBuffer {
    const duration = 0.9;
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 3.2);
        data[i] = (Math.random() * 2 - 1) * decay * 0.35;
      }
    }
    return impulse;
  }

  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.ratio.value = 3.5;

      const master = ctx.createGain();
      const sfx = ctx.createGain();
      const amb = ctx.createGain();

      const reverb = ctx.createConvolver();
      reverb.buffer = this.createHallImpulse(ctx);
      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.28;

      sfx.connect(master);
      sfx.connect(reverb);
      reverb.connect(reverbReturn);
      reverbReturn.connect(master);
      amb.connect(master);
      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.masterGain = master;
      this.sfxGain = sfx;
      this.ambienceGain = amb;
      this.hallReverb = reverb;

      musicEngine.attach(ctx, master);
      this.syncVolumes();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          this.onUnlockChange?.(this.ctx?.state === 'running');
        })
        .catch(() => {});
    } else {
      this.onUnlockChange?.(true);
    }

    return this.ctx;
  }

  public unlockAndStartAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        this.onUnlockChange?.(true);
        this.startAmbience();
      });
    } else {
      this.onUnlockChange?.(true);
      this.startAmbience();
    }
  }

  public startAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceGain || this.ambienceStarted) return;
    this.ambienceStarted = true;

    // Warm indoor convention ballroom room tone (subtle low murmur, never stadium roar)
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0,
        b1 = 0,
        b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.025;
        b1 = 0.985 * b1 + white * 0.03;
        b2 = 0.95 * b2 + white * 0.04;
        data[i] = (b0 + b1 + b2) * 0.065;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;

    src.connect(lp);
    lp.connect(this.ambienceGain);
    src.start();
    this.syncVolumes();
  }

  public syncVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const effectiveMaster = this.muted ? 0 : Math.max(0, Math.min(1, this.masterVolume));
    this.masterGain.gain.setTargetAtTime(effectiveMaster, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.06);
    this.ambienceGain.gain.setTargetAtTime(
      this.ambienceEnabled ? this.ambienceVolume * 0.35 : 0,
      now,
      0.12
    );

    musicEngine.masterVolume = this.masterVolume;
    musicEngine.volume = this.musicVolume;
    musicEngine.enabled = this.musicEnabled;
    musicEngine.muted = this.muted;
    musicEngine.syncGain();
  }

  public playUiClick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.sfxEnabled || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.028);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  /**
   * Subtle physical microphone-on / paddle-raise cue when a franchise places a bid.
   * Deliberately understated so continuous bidding never feels electronic or noisy.
   */
  public playBidAccepted(isMyBid: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.sfxEnabled || this.muted) return;

    const now = ctx.currentTime;
    // Soft low-end mic desk tap
    const thump = ctx.createOscillator();
    const thumpG = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(isMyBid ? 165 : 135, now);
    thump.frequency.exponentialRampToValueAtTime(65, now + 0.055);
    thumpG.gain.setValueAtTime(isMyBid ? 0.14 : 0.09, now);
    thumpG.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    thump.connect(thumpG);
    thumpG.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.07);

    // Subtle warm wooden/brass chime acknowledgement for own bid
    if (isMyBid) {
      const chime = ctx.createOscillator();
      const chG = ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(587.33, now + 0.015);
      chG.gain.setValueAtTime(0.06, now + 0.015);
      chG.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      chime.connect(chG);
      chG.connect(this.sfxGain);
      chime.start(now + 0.015);
      chime.stop(now + 0.18);
    }
  }

  public playBidRejected(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.sfxEnabled || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.linearRampToValueAtTime(118, now + 0.14);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /**
   * Iconic physical wooden auction gavel strike on a mahogany sound block,
   * followed by natural room applause. ONLY triggered on confirmed PLAYER_SOLD.
   */
  public playGavelSold(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.sfxEnabled || this.muted) return;

    const now = ctx.currentTime;

    // 1. Sharp hardwood crack transient (filtered impulse noise)
    const crackLen = Math.floor(ctx.sampleRate * 0.06);
    const crackBuf = ctx.createBuffer(1, crackLen, ctx.sampleRate);
    const crackData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackLen; i++) {
      crackData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.009));
    }
    const crackSrc = ctx.createBufferSource();
    crackSrc.buffer = crackBuf;

    const woodFilter = ctx.createBiquadFilter();
    woodFilter.type = 'bandpass';
    woodFilter.frequency.value = 1450;
    woodFilter.Q.value = 2.2;

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.75, now);

    crackSrc.connect(woodFilter);
    woodFilter.connect(crackGain);
    crackGain.connect(this.sfxGain);
    crackSrc.start(now);

    // 2. Wood block modal resonances (mahogany block partials)
    [340, 690, 1180].forEach((freq, idx) => {
      const modal = ctx.createOscillator();
      const mg = ctx.createGain();
      modal.type = 'triangle';
      modal.frequency.setValueAtTime(freq, now);
      mg.gain.setValueAtTime(0.26 / (idx + 1), now);
      mg.gain.exponentialRampToValueAtTime(0.001, now + 0.16 - idx * 0.03);
      modal.connect(mg);
      mg.connect(this.sfxGain!);
      modal.start(now);
      modal.stop(now + 0.18);
    });

    // 3. Deep physical desk thump
    const body = ctx.createOscillator();
    const bodyG = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(145, now);
    body.frequency.exponentialRampToValueAtTime(46, now + 0.085);
    bodyG.gain.setValueAtTime(0.55, now);
    bodyG.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    body.connect(bodyG);
    bodyG.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.15);

    // 4. Subtle polite ballroom applause swell (filtered noise envelope)
    const appLen = Math.floor(ctx.sampleRate * 1.9);
    const appBuf = ctx.createBuffer(2, appLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = appBuf.getChannelData(ch);
      for (let i = 0; i < appLen; i++) {
        // Modulated bursty clap texture
        const mod = 0.5 + 0.5 * Math.sin(i * 0.012 + ch);
        d[i] = (Math.random() * 2 - 1) * mod;
      }
    }
    const appSrc = ctx.createBufferSource();
    appSrc.buffer = appBuf;
    const appBp = ctx.createBiquadFilter();
    appBp.type = 'bandpass';
    appBp.frequency.value = 1150;
    appBp.Q.value = 0.8;
    const appG = ctx.createGain();
    appG.gain.setValueAtTime(0.001, now + 0.18);
    appG.gain.linearRampToValueAtTime(0.11, now + 0.55);
    appG.gain.exponentialRampToValueAtTime(0.001, now + 2.0);
    appSrc.connect(appBp);
    appBp.connect(appG);
    appG.connect(this.sfxGain);
    appSrc.start(now + 0.18);
  }

  /**
   * Dignified quiet resolution cue for UNSOLD (no gavel strike).
   */
  public playUnsold(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.sfxEnabled || this.muted) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(146.83, now + 0.35);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }
}

export const soundEngine = new SoundEngine();
