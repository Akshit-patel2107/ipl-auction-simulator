import { musicEngine } from './musicEngine';

export type SpeechPriority = 'normal' | 'high';

interface QueuedAnnouncement {
  text: string;
  priority: SpeechPriority;
  lang: 'en-IN' | 'en-GB' | 'hi-IN';
  rateMultiplier?: number;
  pitchOffset?: number;
  onComplete?: () => void;
}

export interface RankedVoiceOption {
  voice: SpeechSynthesisVoice;
  label: string;
  isNatural: boolean;
  score: number;
}

/**
 * Formats auction currency in natural spoken words so TTS sounds like a real human
 * IPL auctioneer instead of reading "₹4.4 Cr" robotically.
 */
export function formatMoneyForSpeech(
  lakhs: number,
  lang: 'en-IN' | 'en-GB' | 'hi-IN'
): string {
  const cr = Math.floor(lakhs / 100);
  const remLakhs = lakhs % 100;

  if (lang === 'hi-IN') {
    if (cr > 0 && remLakhs > 0) return `${cr} करोड़ ${remLakhs} लाख रुपये`;
    if (cr > 0) return `${cr} करोड़ रुपये`;
    return `${lakhs} लाख रुपये`;
  }

  if (cr > 0 && remLakhs > 0) {
    return `${cr} crore ${remLakhs} lakh rupees`;
  }
  if (cr > 0) {
    return `${cr} crore rupees`;
  }
  return `${lakhs} lakh rupees`;
}

function scoreVoiceQuality(v: SpeechSynthesisVoice, targetLang: 'en-IN' | 'en-GB' | 'hi-IN'): number {
  const name = v.name.toLowerCase();
  const vLang = v.lang.toLowerCase();
  const target = targetLang.toLowerCase();
  let score = 0;

  if (name.includes('natural') || name.includes('neural')) score += 120;
  if (name.includes('online')) score += 60;
  if (name.includes('google')) score += 75;
  if (
    name.includes('neerja') ||
    name.includes('prabhat') ||
    name.includes('swara') ||
    name.includes('madhur') ||
    name.includes('ryan') ||
    name.includes('libby') ||
    name.includes('sonia') ||
    name.includes('aria') ||
    name.includes('guy')
  ) {
    score += 45;
  }

  if (name.includes('espeak') || name.includes('ravi') || name.includes('heera')) score -= 40;
  if ((name.includes('david') || name.includes('zira') || name.includes('mark')) && !name.includes('natural')) {
    score -= 25;
  }

  if (vLang === target) score += 90;
  else if (vLang.startsWith(target.slice(0, 2))) score += 40;
  else score -= 100;

  return score;
}

class AuctioneerVoiceQueue {
  private queue: QueuedAnnouncement[] = [];
  private speaking = false;
  private voicesListenerAttached = false;
  private voicesSubscribers = new Set<() => void>();
  private lastUtteredKey = '';
  private lastUtteredAt = 0;

  public enabled = true;
  public volume = 0.85;
  public muted = false;
  public lang: 'en-IN' | 'en-GB' | 'hi-IN' = 'en-IN';
  public selectedVoiceUri: string | null = null;
  public speechRate = 1.0;
  public speechPitch = 1.0;
  private onCaptionChange: ((caption: string | null) => void) | null = null;

  constructor() {
    this.ensureVoicesListener();
  }

  private ensureVoicesListener(): void {
    if (this.voicesListenerAttached || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    this.voicesListenerAttached = true;
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      this.voicesSubscribers.forEach((cb) => cb());
    });
  }

  subscribeVoices(cb: () => void): () => void {
    this.ensureVoicesListener();
    this.voicesSubscribers.add(cb);
    return () => this.voicesSubscribers.delete(cb);
  }

  setCaptionListener(cb: (caption: string | null) => void): void {
    this.onCaptionChange = cb;
  }

  getRankedVoices(targetLang: 'en-IN' | 'en-GB' | 'hi-IN' = this.lang): RankedVoiceOption[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const raw = window.speechSynthesis.getVoices();
    const mapped = raw.map((voice) => {
      const nameLower = voice.name.toLowerCase();
      const isNatural =
        nameLower.includes('natural') ||
        nameLower.includes('neural') ||
        nameLower.includes('online') ||
        nameLower.includes('google');
      const score = scoreVoiceQuality(voice, targetLang);
      const cleanName = voice.name
        .replace('Microsoft ', '')
        .replace(' Online (Natural)', ' (Natural HD)');
      return {
        voice,
        label: `${cleanName} • ${voice.lang}`,
        isNatural,
        score,
      };
    });

    return mapped.sort((a, b) => b.score - a.score);
  }

  getBestVoice(targetLang: 'en-IN' | 'en-GB' | 'hi-IN'): SpeechSynthesisVoice | null {
    const ranked = this.getRankedVoices(targetLang);
    if (this.selectedVoiceUri) {
      const exact = ranked.find((r) => r.voice.voiceURI === this.selectedVoiceUri);
      if (exact) return exact.voice;
    }
    return ranked[0]?.voice ?? null;
  }

  previewVoice(voiceUri: string | null, lang: 'en-IN' | 'en-GB' | 'hi-IN'): void {
    const prevUri = this.selectedVoiceUri;
    const prevLang = this.lang;
    this.selectedVoiceUri = voiceUri;
    this.lang = lang;

    const sample =
      lang === 'hi-IN'
        ? 'देवियो और सज्जनो, दस करोड़ पच्चीस लाख रुपये की बोली चेन्नई सुपर किंग्स के साथ। क्या कोई और फ्रेंचाइज़ी आगे आएगी?'
        : 'Ladies and gentlemen, we have four crore forty lakh rupees with Chennai Super Kings. Do we have four crore sixty? Going once...';

    this.announce(sample, 'high', { rateMultiplier: 0.98, pitchOffset: 0.02 });
    if (voiceUri === null) {
      this.selectedVoiceUri = prevUri;
      this.lang = prevLang;
    }
  }

  announce(
    text: string,
    priority: SpeechPriority = 'normal',
    opts?: { rateMultiplier?: number; pitchOffset?: number; onComplete?: () => void }
  ): void {
    const trimmed = text.trim();
    if (!trimmed) return;

    // Prevent duplicate announcements within 1.2s
    const now = Date.now();
    if (trimmed === this.lastUtteredKey && now - this.lastUtteredAt < 1200) {
      return;
    }
    this.lastUtteredKey = trimmed;
    this.lastUtteredAt = now;

    this.onCaptionChange?.(trimmed);

    if (!this.enabled || this.muted || this.volume <= 0) {
      opts?.onComplete?.();
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      opts?.onComplete?.();
      return;
    }

    if (priority === 'high') {
      this.queue = [];
      window.speechSynthesis.cancel();
      this.speaking = false;
      musicEngine.setDucked(false);
    } else if (this.queue.length >= 2) {
      this.queue.shift();
    }

    this.queue.push({
      text: trimmed,
      priority,
      lang: this.lang,
      rateMultiplier: opts?.rateMultiplier,
      pitchOffset: opts?.pitchOffset,
      onComplete: opts?.onComplete,
    });
    this.drain();
  }

  stopAll(): void {
    this.queue = [];
    this.speaking = false;
    musicEngine.setDucked(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.onCaptionChange?.(null);
  }

  private drain(): void {
    if (this.speaking || this.queue.length === 0) {
      if (!this.speaking && this.queue.length === 0) {
        musicEngine.setDucked(false);
      }
      return;
    }

    const item = this.queue.shift()!;
    const synth = window.speechSynthesis;
    const utter = new SpeechSynthesisUtterance(item.text);

    const best = this.getBestVoice(item.lang);
    if (best) {
      utter.voice = best;
      utter.lang = best.lang;
    } else {
      utter.lang = item.lang;
    }

    utter.volume = Math.max(0, Math.min(1, this.volume));
    const baseRate = item.priority === 'high' ? 0.97 : 1.03;
    utter.rate = Math.max(0.75, Math.min(1.4, baseRate * this.speechRate * (item.rateMultiplier ?? 1)));
    utter.pitch = Math.max(0.75, Math.min(1.3, this.speechPitch + (item.pitchOffset ?? 0)));

    this.speaking = true;
    musicEngine.setDucked(true);

    utter.onend = () => {
      this.speaking = false;
      item.onComplete?.();
      this.drain();
    };
    utter.onerror = () => {
      this.speaking = false;
      item.onComplete?.();
      this.drain();
    };
    synth.speak(utter);
  }
}

export const auctioneerVoice = new AuctioneerVoiceQueue();
