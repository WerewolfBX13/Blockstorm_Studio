export interface BuiltinSoundDef {
  id: string;
  label: string;
}

export const BUILTIN_SOUNDS: BuiltinSoundDef[] = [
  { id: 'crystal', label: 'Crystal Spark' },
  { id: 'pop', label: 'Soft Pop' },
  { id: 'thud', label: 'Stone Bounce' },
  { id: 'whoosh', label: 'Wind Whoosh' },
  { id: 'chime', label: 'Magic Chime' },
];

class SoundSynthesizer {
  private ctx: AudioContext | null = null;
  private lastPlayedAt: Record<string, number> = {};

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playBuiltin(id: string, throttleMs = 90) {
    const nowMs = performance.now();
    if (nowMs - (this.lastPlayedAt[id] ?? 0) < throttleMs) return;
    this.lastPlayedAt[id] = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (id) {
      case 'crystal':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(980, now);
        osc.frequency.exponentialRampToValueAtTime(1640, now + 0.11);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
      case 'chime':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(740, now);
        osc.frequency.exponentialRampToValueAtTime(1120, now + 0.18);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.23);
        break;
      case 'thud':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(175, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.09);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      case 'whoosh':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
        break;
      case 'pop':
      default:
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.07);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.09);
        break;
    }
  }

  playDataUrl(dataUrl: string, throttleMs = 120) {
    const nowMs = performance.now();
    const key = dataUrl.slice(0, 48);
    if (nowMs - (this.lastPlayedAt[key] ?? 0) < throttleMs) return;
    this.lastPlayedAt[key] = nowMs;

    try {
      const audio = new Audio(dataUrl);
      audio.volume = 0.45;
      audio.play().catch(() => {});
    } catch {
      // Ignore audio decode errors on invalid files
    }
  }
}

export const soundSynth = new SoundSynthesizer();
