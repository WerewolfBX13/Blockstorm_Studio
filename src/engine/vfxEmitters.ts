export interface EmitterSamplePoint {
  x: number;
  y: number;
  z: number;
  activeFrac: number;
}

/**
 * Computes a world-space spawn position along a directional multi-spot row (e.g. Ice Spikes Directional,
 * Fire Columns Directional, Earth Bending, Bullet Row Directional) synchronized with cycle progress.
 */
export function computeDirectionalRowPoint(
  origin: [number, number, number],
  aimDir: [number, number, number],
  length: number,
  spotCount: number,
  sampleIndex: number,
  progress: number,
  startOffset = 0.35
): EmitterSamplePoint {
  const count = Math.max(1, spotCount);
  // Advance wave front across spots during first 65% of cycle so later particles still emit along full row
  const waveFront = Math.min(1.0, progress / 0.65);
  const maxUnlockedIdx = Math.max(0, Math.min(count - 1, Math.floor(waveFront * count)));
  const slot = Math.abs(sampleIndex) % (maxUnlockedIdx + 1);
  const frac = count === 1 ? 0.5 : slot / (count - 1);
  const dist = startOffset + frac * Math.max(0.2, length - startOffset);

  return {
    x: origin[0] + aimDir[0] * dist,
    y: origin[1] + aimDir[1] * dist,
    z: origin[2] + aimDir[2] * dist,
    activeFrac: frac,
  };
}

/**
 * Computes a world-space perimeter point on a radial circle ring (e.g. Ice Spikes Circle, Multi Geyser).
 */
export function computeCirclePerimeterPoint(
  origin: [number, number, number],
  radius: number,
  spotCount: number,
  sampleIndex: number,
  jitter = 0
): EmitterSamplePoint {
  const count = Math.max(1, spotCount);
  const slot = Math.abs(sampleIndex) % count;
  const ang = (slot / count) * Math.PI * 2 + jitter;
  return {
    x: origin[0] + Math.cos(ang) * radius,
    y: origin[1],
    z: origin[2] + Math.sin(ang) * radius,
    activeFrac: slot / count,
  };
}

/**
 * Computes delayed forward travel fraction [0..1] and active visibility for staggered trailed projectiles
 * (used by Burst and Bullet Row Sequential explosions).
 */
export function computeDelayedProjectileState(
  progress: number,
  index: number,
  totalCount: number,
  staggerSpan = 0.42,
  flightWindow = 0.52
): { active: boolean; travel: number; fade: number } {
  const count = Math.max(1, totalCount);
  const delay = count === 1 ? 0 : (index / (count - 1)) * staggerSpan;
  const local = (progress - delay) / Math.max(0.08, flightWindow);
  if (local <= 0 || local >= 1.15) {
    return { active: false, travel: 0, fade: 0 };
  }
  const travel = Math.min(1.0, Math.max(0, local));
  const fade = local > 0.82 ? Math.max(0, 1 - (local - 0.82) / 0.33) : Math.min(1, local * 6);
  return { active: true, travel, fade };
}
