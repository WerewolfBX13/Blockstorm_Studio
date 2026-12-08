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

export interface BurrowStepResult {
  collided: boolean;
  headDist: number;
  moundsVisible: boolean;
  emitAllowed: boolean;
}

/**
 * Computes burrow dust travel & collision cutoff so rock mounds despawn upon obstacle impact
 * and puff/debris emission stops instead of continuing past the collider.
 */
export function computeBurrowStep(
  progress: number,
  localLen: number,
  localHitLen: number,
  hasHit: boolean,
  stopOnCollision: boolean,
  hitBehavior: string
): BurrowStepResult {
  const span = Math.max(1.5, localLen);
  const rawDist = Math.min(1.0, Math.max(0, progress) * 1.2) * span;
  const blocksPath = stopOnCollision && hitBehavior === 'stop' && hasHit;
  if (blocksPath && rawDist >= Math.max(0.15, localHitLen)) {
    return {
      collided: true,
      headDist: Math.max(0.15, localHitLen),
      moundsVisible: false,
      emitAllowed: false,
    };
  }
  if (blocksPath) {
    return {
      collided: false,
      headDist: Math.min(localHitLen, rawDist),
      moundsVisible: true,
      emitAllowed: true,
    };
  }
  return {
    collided: false,
    headDist: rawDist,
    moundsVisible: true,
    emitAllowed: true,
  };
}

export interface RainColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * Finds the highest collider surface top directly beneath a droplet's (wx, wz) column.
 */
export function computeDropletColumnFloorY(
  wx: number,
  wz: number,
  topY: number,
  blocks: readonly RainColliderBox[],
  entities: readonly RainColliderBox[],
  collideWith: string,
  defaultGroundY = 0.04
): number {
  let surfaceY = defaultGroundY;
  if (collideWith === 'none') return surfaceY;

  const checkList = (list: readonly RainColliderBox[]) => {
    for (const box of list) {
      if (
        wx >= box.minX - 0.08 &&
        wx <= box.maxX + 0.08 &&
        wz >= box.minZ - 0.08 &&
        wz <= box.maxZ + 0.08 &&
        box.maxY <= topY + 0.25 &&
        box.maxY > surfaceY
      ) {
        surfaceY = box.maxY;
      }
    }
  };

  if (collideWith === 'both' || collideWith === 'blocks') {
    checkList(blocks);
  }
  if (collideWith === 'both' || collideWith === 'entities') {
    checkList(entities);
  }
  return surfaceY;
}

export interface RainDropletStepResult {
  y: number;
  impactedNow: boolean;
  bouncing: boolean;
  bouncePhase: number;
  scaleX: number;
  scaleY: number;
}

/**
 * Computes per-droplet fall, collider impact, and conditional bounce strictly honoring
 * stopOnCollision, hitBehavior, collideWith, and debrisBounce.
 */
export function computeRainDropletStep(
  phase: number,
  startY: number,
  floorY: number,
  stopOnCollision: boolean,
  hitBehavior: string,
  collideWith: string,
  debrisBounce: number
): RainDropletStepResult {
  const p = Math.min(1, Math.max(0, phase));
  const canCollide = stopOnCollision && collideWith !== 'none' && hitBehavior !== 'pass';

  if (!canCollide) {
    const dropSpan = Math.max(0.5, startY - floorY + 0.8);
    return {
      y: startY - p * dropSpan,
      impactedNow: false,
      bouncing: false,
      bouncePhase: 0,
      scaleX: 0.92,
      scaleY: 1.12,
    };
  }

  const fallWindow = 0.6;
  if (p < fallWindow) {
    const f = p / fallWindow;
    return {
      y: startY + (floorY - startY) * f,
      impactedNow: false,
      bouncing: false,
      bouncePhase: 0,
      scaleX: 1.0 - f * 0.14,
      scaleY: 0.92 + f * 0.28,
    };
  }

  const postT = (p - fallWindow) / (1 - fallWindow);
  const shouldBounce = hitBehavior === 'bounce' && debrisBounce > 0.02;
  if (shouldBounce) {
    const hop = Math.sin(postT * Math.PI) * 0.85 * debrisBounce;
    return {
      y: floorY + hop,
      impactedNow: true,
      bouncing: true,
      bouncePhase: postT,
      scaleX: postT < 0.2 ? 1.24 : 0.92,
      scaleY: Math.max(0.32, 1.0 - postT * 0.55),
    };
  }

  // Stop / splat on surface without upward bounce
  const splatStretch = postT < 0.25 ? 1.25 : Math.max(0.08, 1.25 * (1 - (postT - 0.25) / 0.75));
  const splatFlatten = Math.max(0.06, (1 - postT) * 0.55);
  return {
    y: floorY,
    impactedNow: true,
    bouncing: false,
    bouncePhase: postT,
    scaleX: splatStretch,
    scaleY: splatFlatten,
  };
}

export interface DirectionalShardStepResult {
  dist: number;
  impacted: boolean;
  bounced: boolean;
  bounceT: number;
  fadeScale: number;
}

/**
 * Computes per-shard forward flight distance, hit stop, and optional bounce timing along aim ray.
 */
export function computeDirectionalShardStep(
  localPhase: number,
  maxDist: number,
  hitDist: number,
  hasHit: boolean,
  stopOnCollision: boolean,
  hitBehavior: string,
  debrisBounce: number
): DirectionalShardStepResult {
  const p = Math.min(1, Math.max(0, localPhase));
  const span = Math.max(0.5, maxDist);
  const blocks = stopOnCollision && hitBehavior !== 'pass' && collideAllowsHit(hitBehavior);
  if (!blocks || !hasHit || hitDist >= span - 0.02) {
    const fadeScale = p > 0.85 ? Math.max(0.05, 1.0 - (p - 0.85) / 0.15) : Math.min(1.0, p * 8.0);
    return {
      dist: p * span,
      impacted: false,
      bounced: false,
      bounceT: 0,
      fadeScale,
    };
  }

  const clampedHit = Math.max(0.15, hitDist);
  const hitFrac = Math.min(0.92, Math.max(0.08, clampedHit / span));
  if (p < hitFrac) {
    return {
      dist: (p / hitFrac) * clampedHit,
      impacted: false,
      bounced: false,
      bounceT: 0,
      fadeScale: Math.min(1.0, p * 8.0),
    };
  }

  const postT = (p - hitFrac) / Math.max(0.08, 1.0 - hitFrac);
  if (hitBehavior === 'bounce' && debrisBounce > 0.02) {
    return {
      dist: clampedHit,
      impacted: true,
      bounced: true,
      bounceT: postT,
      fadeScale: postT > 0.78 ? Math.max(0.05, 1.0 - (postT - 0.78) / 0.22) : 1.0,
    };
  }

  return {
    dist: clampedHit,
    impacted: true,
    bounced: false,
    bounceT: postT,
    fadeScale: Math.max(0.04, 1.0 - postT),
  };
}

function collideAllowsHit(hitBehavior: string): boolean {
  return hitBehavior === 'stop' || hitBehavior === 'bounce';
}

