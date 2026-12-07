import { VfxFadeStyle } from '../types/vfx';

export const VFX_FADE_STYLE_INDEX: Record<VfxFadeStyle, number> = {
  default: 0,
  tail_root: 1,
  root_tail: 2,
  inside_out: 3,
  none: 4,
};

export interface VfxFadeComputed {
  progress: number;
  inLevel: number;
  outLevel: number;
  envelope: number;
  styleIndex: number;
  completed: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Computes normalized cycle progress, fade-in level (0->1), fade-out level (1->0),
 * and overall scalar opacity envelope for Blockstorm VFX effects.
 */
export function computeVfxFadeParams(
  cycleTime: number,
  duration: number,
  fadeInTime: number,
  fadeOutTime: number,
  fadeStyle: VfxFadeStyle,
  playbackMode: 'loop' | 'once'
): VfxFadeComputed {
  const safeDur = Math.max(0.3, Number.isFinite(duration) ? duration : 0.3);
  const safeTime = Math.max(0, Number.isFinite(cycleTime) ? cycleTime : 0);
  const progress = clamp01(safeTime / safeDur);
  const completed = playbackMode === 'once' && safeTime >= safeDur;
  const styleIndex = VFX_FADE_STYLE_INDEX[fadeStyle] ?? 0;

  if (completed) {
    return {
      progress: 1,
      inLevel: 1,
      outLevel: 0,
      envelope: 0,
      styleIndex,
      completed: true,
    };
  }

  if (fadeStyle === 'none') {
    return {
      progress,
      inLevel: 1,
      outLevel: 1,
      envelope: 1,
      styleIndex,
      completed: false,
    };
  }

  const rawIn = Math.max(0, Number.isFinite(fadeInTime) ? fadeInTime : 0);
  const rawOut = Math.max(0, Number.isFinite(fadeOutTime) ? fadeOutTime : 0);
  const totalFade = rawIn + rawOut;
  const scale = totalFade > safeDur && totalFade > 0 ? safeDur / totalFade : 1;
  const effInFrac = (rawIn * scale) / safeDur;
  const effOutFrac = (rawOut * scale) / safeDur;

  const inLevel = effInFrac > 0.0001 ? clamp01(progress / effInFrac) : 1;
  const outLevel = effOutFrac > 0.0001 ? clamp01((1 - progress) / effOutFrac) : 1;
  const envelope = clamp01(inLevel * outLevel);

  return {
    progress,
    inLevel,
    outLevel,
    envelope,
    styleIndex,
    completed: false,
  };
}
