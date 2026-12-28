import { TextureSettings } from '../types/particle';
import {
  SandstormAdvancedEventsConfig,
  SandstormAnyPresetName,
  SandstormCollisionConfig,
  SandstormCustomMeshConfig,
  SandstormCustomMeshDirection,
  SandstormEmitterConfig,
  SandstormEventsConfig,
  SandstormFluidConfig,
  SandstormPalette,
  SandstormPresetDefinition,
  SandstormProjectState,
  SandstormTriggerNode,
} from '../types/sandstorm';
import { clamp } from './stateRules';

export function getCustomMeshDirectionVector(
  direction: SandstormCustomMeshDirection
): [number, number, number] {
  switch (direction) {
    case 'right':
      return [1, 0, 0];
    case 'left':
      return [-1, 0, 0];
    case 'front':
      return [0, 0, 1];
    case 'back':
      return [0, 0, -1];
  }
}

export const CUSTOM_MESH_AUTO_SEGMENT_LEN = 0.5;

export function getSegmentDimensions(
  seg: { radius: number; dimensions?: [number, number, number] },
  fallbackRadius = 0.28
): [number, number, number] {
  if (
    Array.isArray(seg.dimensions) &&
    seg.dimensions.length === 3 &&
    seg.dimensions.every((n) => typeof n === 'number' && Number.isFinite(n))
  ) {
    return [
      Math.max(0.1, seg.dimensions[0]),
      Math.max(0.1, seg.dimensions[1]),
      Math.max(0.1, seg.dimensions[2]),
    ];
  }
  const d = Number(Math.max(0.1, (seg.radius || fallbackRadius) * 2).toFixed(2));
  return [d, d, d];
}

export function createDefaultCustomMesh(
  direction: SandstormCustomMeshDirection = 'right',
  radius = 0.28
): SandstormCustomMeshConfig {
  const [dx, dy, dz] = getCustomMeshDirectionVector(direction);
  const dim = Number(Math.max(0.1, radius * 2).toFixed(2));
  return {
    direction,
    radius,
    directionLocked: false,
    activeSegmentIndex: 1,
    segments: [
      {
        start: [0, 0, 0],
        end: [dx * 0.5, dy * 0.5, dz * 0.5],
        radius,
        dimensions: [dim, dim, dim],
        pinned: true,
      },
      {
        start: [dx * 0.5, dy * 0.5, dz * 0.5],
        end: [dx * 1.0, dy * 1.0, dz * 1.0],
        radius,
        dimensions: [dim, dim, dim],
        pinned: true,
      },
    ],
  };
}

export function cloneCustomMesh(cfg?: SandstormCustomMeshConfig): SandstormCustomMeshConfig {
  if (!cfg || !Array.isArray(cfg.segments) || cfg.segments.length === 0) {
    return createDefaultCustomMesh();
  }
  const segments = cfg.segments.map((s) => ({
    start: [...s.start] as [number, number, number],
    end: [...s.end] as [number, number, number],
    radius: s.radius,
    dimensions: getSegmentDimensions(s, cfg.radius),
    pinned: s.pinned !== false,
  }));
  return {
    direction: cfg.direction,
    radius: cfg.radius,
    directionLocked: Boolean(cfg.directionLocked),
    activeSegmentIndex: Math.max(
      0,
      Math.min(segments.length - 1, cfg.activeSegmentIndex ?? segments.length - 1)
    ),
    segments,
  };
}

/**
 * Updates a dragged red sphere handle in full 3D local cage space.
 * - For the tail (last) segment: automatically creates and pins a new segment every 0.5 blocks pulled.
 * - For any pinned intermediate segment: moves only that red joint sphere, keeping neighbors connected.
 */
export function updateCustomMeshHandleFree3D(
  cfg: SandstormCustomMeshConfig,
  segmentIndex: number,
  targetEndLocal: [number, number, number],
  autoSegmentStep = CUSTOM_MESH_AUTO_SEGMENT_LEN
): SandstormCustomMeshConfig {
  const cloned = cloneCustomMesh(cfg);
  const segs = cloned.segments;
  const idx = Math.max(0, Math.min(segs.length - 1, segmentIndex));
  const round3 = (n: number) => Number(n.toFixed(3));
  const target: [number, number, number] = [
    round3(targetEndLocal[0]),
    round3(targetEndLocal[1]),
    round3(targetEndLocal[2]),
  ];

  // If dragging an earlier pinned joint, keep adjacent segment starts glued to it
  if (idx < segs.length - 1) {
    segs[idx] = { ...segs[idx], end: target, pinned: true };
    segs[idx + 1] = { ...segs[idx + 1], start: [...target] };
    return {
      ...cloned,
      activeSegmentIndex: idx,
      segments: segs,
    };
  }

  // Dragging the tail red sphere: auto-create pinned segments every 0.5 blocks
  let curIdx = idx;
  const maxSegments = 48;
  while (segs.length < maxSegments) {
    const cur = segs[curIdx];
    const dx = target[0] - cur.start[0];
    const dy = target[1] - cur.start[1];
    const dz = target[2] - cur.start[2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist <= autoSegmentStep + 0.001) {
      segs[curIdx] = {
        ...cur,
        end: [
          round3(cur.start[0] + (dist < 0.12 ? (dx / (dist || 1)) * 0.12 : dx)),
          round3(cur.start[1] + (dist < 0.12 ? (dy / (dist || 1)) * 0.12 : dy)),
          round3(cur.start[2] + (dist < 0.12 ? (dz / (dist || 1)) * 0.12 : dz)),
        ],
        pinned: true,
      };
      break;
    }

    const ux = dx / dist;
    const uy = dy / dist;
    const uz = dz / dist;
    const pinnedEnd: [number, number, number] = [
      round3(cur.start[0] + ux * autoSegmentStep),
      round3(cur.start[1] + uy * autoSegmentStep),
      round3(cur.start[2] + uz * autoSegmentStep),
    ];
    const segDims = getSegmentDimensions(cur, cloned.radius);
    segs[curIdx] = {
      ...cur,
      end: pinnedEnd,
      pinned: true,
    };
    segs.push({
      start: [...pinnedEnd],
      end: [...target],
      radius: cur.radius,
      dimensions: [...segDims],
      pinned: true,
    });
    curIdx = segs.length - 1;
  }

  return {
    ...cloned,
    activeSegmentIndex: segs.length - 1,
    segments: segs,
  };
}

export const DEFAULT_SANDSTORM_EMITTER: SandstormEmitterConfig = {
  shape: 'sphere',
  dimensions: [1.0, 1.0, 1.0],
  boundToCage: false,
  cageRotation: [0, 0, 0],
  disableAllMotion: false,
  flowType: 'default',
  flowVelocity: [0, 1.2, 0],
  disableParticleRotation: true,
  spread: 1.4,
  radialVelocity: 1.8,
  gravity: -2.0,
  drag: 0.45,
  truncateEnabled: false,
  truncateSegments: 4,
  turbulence: 1.0,
  swirl: 1.2,
  jitter: 0,
  fadeIn: 0.12,
  fadeOut: 0.22,
  particleAmount: 180,
  emissionRate: 75,
  burstEnabled: false,
  burstLoop: 1,
  burstCount: 24,
  pulseInterval: 0,
  lifetime: 1.8,
  initialSize: 0.42,
  endSize: 0.16,
  initialRotation: 0,
  endRotation: 180,
  customMesh: createDefaultCustomMesh('right', 0.28),
};

export const DEFAULT_SANDSTORM_FLUID: SandstormFluidConfig = {
  viscosity: 1.8,
  surfaceTension: 0.55,
  metaballRadius: 0.85,
  gooOpacity: 0.9,
  rimGlow: 1.1,
  emissive: 0.65,
  glitchAmount: 0,
  pixelate: 0,
  primaryColor: '#f59e0b',
  secondaryColor: '#92400e',
  accentColor: '#fef3c7',
  rainbowSprites: true,
};

export const DEFAULT_SANDSTORM_COLLISION: SandstormCollisionConfig = {
  stopOnCollision: true,
  snapToGround: false,
  hitboxBehavior: 'splat_pool',
  collideWith: 'both',
  bounceFactor: 0.45,
  poolSpread: 1.85,
  collideWithBlocks: true,
  collideWithEntities: true,
  debrisEnabled: false,
  debrisCount: 16,
  debrisGravity: -12,
  debrisBounce: 0.45,
  debrisDrag: 0.8,
};

export function createDefaultSandstormTexture(): TextureSettings {
  return {
    mode: 'single',
    presetId: 'soft_sparkle',
    textureName: 'Soft Sparkle (Built-in)',
    customDataUrl: null,
    tintColor: '#f59e0b',
    noTint: false,
    blendMode: 'add',
    flipbook: {
      presetId: 'flame',
      name: 'Flame (Built-in)',
      dataUrl: null,
      columns: 1,
      rows: 3,
      fps: 10,
      stretchToLifetime: true,
      loop: true,
    },
    spritesheet: {
      name: 'Built-in Atlas 4x4',
      dataUrl: null,
      columns: 4,
      rows: 4,
      frameIndex: 0,
      animateFrames: false,
    },
  };
}

export const DEFAULT_SANDSTORM_ADVANCED_EVENTS: SandstormAdvancedEventsConfig = {
  expireOnContact: false,
  triggerOnBounceCount: 0,
  spawnSource: 'emitter',
};

export function createEmptySandstormEvents(): SandstormEventsConfig {
  return {
    atSpawn: [],
    atLifetime: [],
    atCollision: [],
    atDeath: [],
    advanced: { ...DEFAULT_SANDSTORM_ADVANCED_EVENTS },
  };
}

export function createNukeStarChainEvents(): SandstormEventsConfig {
  return {
    atSpawn: [
      {
        id: 'nuke-star-sparkle',
        name: 'Nuke_Star_Sparkle',
        action: 'spawnParticle',
        preset: 'Sparkle',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0.15,
        scaleMultiplier: 0.65,
        particleCount: 26,
        primaryColor: '#fde68a',
        secondaryColor: '#f59e0b',
        accentColor: '#ffffff',
        radialVelocity: -5.5, // sparkle suckle in
      },
    ],
    atLifetime: [
      {
        id: 'nuke-star-sphere-2',
        name: 'Nuke_Star_Sphere_2',
        action: 'spawnParticle',
        preset: 'Cluster',
        enabled: true,
        delaySec: 0.35,
        triggerPoint: 0.35,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0.2,
        scaleMultiplier: 1.25,
        particleCount: 28,
        primaryColor: '#fb923c',
        secondaryColor: '#7c2d12',
        accentColor: '#fef08a',
        radialVelocity: 2.2,
      },
      {
        id: 'nuke-star-sphere-3',
        name: 'Nuke_Star_Sphere_3',
        action: 'evolve',
        preset: 'Explosion',
        enabled: true,
        delaySec: 0.85,
        triggerPoint: 0.65,
        offsetPos: [0, -0.6, 0],
        inheritedVelocity: 0.1,
        scaleMultiplier: 1.15,
        particleCount: 24,
        primaryColor: '#f97316',
        secondaryColor: '#431407',
        accentColor: '#fef9c3',
        snapToGround: true,
        children: {
          atSpawn: [
            {
              id: 'nuke-star-sparkle-2',
              name: 'Nuke_Star_Sparkle_2',
              action: 'spawnParticle',
              preset: 'Sparkle',
              enabled: true,
              delaySec: 0,
              offsetPos: [0, 0.2, 0],
              inheritedVelocity: 0.1,
              scaleMultiplier: 0.55,
              particleCount: 22,
              primaryColor: '#fef08a',
              secondaryColor: '#ea580c',
              accentColor: '#ffffff',
              radialVelocity: -6.2, // sparkle suckle in
            },
          ],
          atLifetime: [
            {
              id: 'nuke-star-lighting',
              name: 'Nuke_Star_Lighting',
              action: 'spawnParticle',
              preset: 'Aura',
              enabled: true,
              delaySec: 0.25,
              triggerPoint: 0.3,
              offsetPos: [0, 0.2, 0],
              inheritedVelocity: 0.05,
              scaleMultiplier: 1.2,
              particleCount: 26,
              primaryColor: '#fef08a',
              secondaryColor: '#b45309',
              accentColor: '#ffffff',
              children: {
                atSpawn: [],
                atLifetime: [
                  {
                    id: 'nuke-star-column',
                    name: 'Nuke_Star_Column',
                    action: 'evolve',
                    preset: 'Geyser',
                    enabled: true,
                    delaySec: 0.35,
                    triggerPoint: 0.55,
                    offsetPos: [0, 0, 0],
                    inheritedVelocity: 0.1,
                    scaleMultiplier: 1.35,
                    particleCount: 38,
                    primaryColor: '#f59e0b',
                    secondaryColor: '#7c2d12',
                    accentColor: '#fffbeb',
                    children: {
                      atSpawn: [
                        {
                          id: 'nuke-star-sparkle-3',
                          name: 'Nuke_Star_Sparkle_3',
                          action: 'spawnParticle',
                          preset: 'Sparkle',
                          enabled: true,
                          delaySec: 0,
                          offsetPos: [0, 1.2, 0],
                          inheritedVelocity: 0.35,
                          scaleMultiplier: 0.6,
                          particleCount: 24,
                          primaryColor: '#fef3c7',
                          secondaryColor: '#d97706',
                          accentColor: '#ffffff',
                          radialVelocity: 3.4,
                        },
                      ],
                      atLifetime: [
                        {
                          id: 'nuke-star-rings',
                          name: 'Nuke_Star_Rings',
                          action: 'spawnParticle',
                          preset: 'Circle',
                          enabled: true,
                          delaySec: 0.2,
                          triggerPoint: 0.35,
                          offsetPos: [0, 0.35, 0],
                          inheritedVelocity: 0,
                          scaleMultiplier: 1.75,
                          particleCount: 32,
                          primaryColor: '#fbbf24',
                          secondaryColor: '#78350f',
                          accentColor: '#fef9c3',
                          radialVelocity: 6.0,
                        },
                      ],
                      atCollision: [],
                      atDeath: [],
                      advanced: { ...DEFAULT_SANDSTORM_ADVANCED_EVENTS },
                    },
                  },
                ],
                atCollision: [],
                atDeath: [],
                advanced: { ...DEFAULT_SANDSTORM_ADVANCED_EVENTS },
              },
            },
          ],
          atCollision: [],
          atDeath: [],
          advanced: { ...DEFAULT_SANDSTORM_ADVANCED_EVENTS },
        },
      },
    ],
    atCollision: [],
    atDeath: [],
    advanced: { ...DEFAULT_SANDSTORM_ADVANCED_EVENTS },
  };
}

export const SANDSTORM_COLOR_PALETTES: SandstormPalette[] = [
  { id: 'solar_gold', label: 'Solar Gold', primaryColor: '#f59e0b', secondaryColor: '#92400e', accentColor: '#fef3c7' },
  { id: 'magma_goo', label: 'Magma Goo', primaryColor: '#f97316', secondaryColor: '#7f1d1d', accentColor: '#fde047' },
  { id: 'toxic_acid', label: 'Toxic Acid', primaryColor: '#84cc16', secondaryColor: '#14532d', accentColor: '#ecfccb' },
  { id: 'cryo_gel', label: 'Cryo Gel', primaryColor: '#38bdf8', secondaryColor: '#0c4a6e', accentColor: '#e0f2fe' },
  { id: 'cyber_glitch', label: 'Cyber Glitch', primaryColor: '#22d3ee', secondaryColor: '#be185d', accentColor: '#f0f9ff' },
  { id: 'abyssal_void', label: 'Abyssal Void', primaryColor: '#a855f7', secondaryColor: '#1e1b4b', accentColor: '#f3e8ff' },
  { id: 'ash_smoke', label: 'Ash Smoke', primaryColor: '#64748b', secondaryColor: '#1e293b', accentColor: '#cbd5e1' },
  { id: 'holy_plasma', label: 'Holy Plasma', primaryColor: '#fde047', secondaryColor: '#b45309', accentColor: '#ffffff' },
];

export const SANDSTORM_PRESET_DEFINITIONS: SandstormPresetDefinition[] = [
  // ─── 21 CORE PRESETS ───────────────────────────────────────────────────────
  {
    name: 'Beam',
    group: 'core',
    category: 'Energy',
    description: 'Coherent liquid energy beam projecting forward along Z.',
    emitter: {
      shape: 'cone',
      dimensions: [0.35, 0.35, 0.6],
      flowVelocity: [0, 0, 12.0],
      spread: 0.35,
      radialVelocity: 0.2,
      gravity: 0,
      drag: 0.15,
      turbulence: 0.4,
      swirl: 2.0,
      particleAmount: 220,
      emissionRate: 130,
      lifetime: 0.75,
      initialSize: 0.36,
      endSize: 0.28,
    },
    fluid: { viscosity: 2.4, surfaceTension: 0.45, metaballRadius: 0.9, rimGlow: 1.5, emissive: 1.35, primaryColor: '#38bdf8', secondaryColor: '#1d4ed8', accentColor: '#e0f2fe' },
  },
  {
    name: 'Smoke',
    group: 'core',
    category: 'Atmospheric',
    description: 'Billowing viscous smoke plumes rising with heavy curl turbulence.',
    emitter: {
      shape: 'sphere',
      dimensions: [0.8, 0.6, 0.8],
      flowVelocity: [0, 2.2, 0],
      spread: 1.2,
      radialVelocity: 0.6,
      gravity: 1.2,
      drag: 1.2,
      turbulence: 2.4,
      swirl: 1.4,
      particleAmount: 160,
      emissionRate: 52,
      lifetime: 2.6,
      initialSize: 0.42,
      endSize: 0.95,
    },
    fluid: { viscosity: 2.6, surfaceTension: 0.35, metaballRadius: 1.15, gooOpacity: 0.78, rimGlow: 0.35, emissive: 0.08, primaryColor: '#64748b', secondaryColor: '#1e293b', accentColor: '#cbd5e1' },
  },
  {
    name: 'Dust',
    group: 'core',
    category: 'Atmospheric',
    description: 'Low-lying sand & dust motes drifting across a wide emitter box.',
    emitter: {
      shape: 'box',
      dimensions: [3.2, 0.5, 3.2],
      flowVelocity: [1.4, 0.35, 0.8],
      spread: 0.85,
      radialVelocity: 0.3,
      gravity: -0.4,
      drag: 0.9,
      turbulence: 1.8,
      swirl: 0.6,
      particleAmount: 150,
      emissionRate: 55,
      lifetime: 2.4,
      initialSize: 0.22,
      endSize: 0.42,
    },
    fluid: { viscosity: 0.8, surfaceTension: 0.4, metaballRadius: 0.65, gooOpacity: 0.68, rimGlow: 0.4, emissive: 0.1, primaryColor: '#d97706', secondaryColor: '#78350f', accentColor: '#fde68a' },
  },
  {
    name: 'Cluster',
    group: 'core',
    category: 'Impact',
    description: 'Dense liquid cluster of pulsing goo orbs clinging together.',
    emitter: {
      shape: 'sphere',
      dimensions: [1.4, 1.4, 1.4],
      flowVelocity: [0, 0.4, 0],
      spread: 1.1,
      radialVelocity: 0.8,
      gravity: -0.5,
      drag: 1.8,
      turbulence: 1.6,
      swirl: 1.8,
      particleAmount: 140,
      emissionRate: 60,
      lifetime: 1.9,
      initialSize: 0.54,
      endSize: 0.22,
    },
    fluid: { viscosity: 3.4, surfaceTension: 0.42, metaballRadius: 1.05, rimGlow: 1.25, emissive: 0.75, primaryColor: '#f59e0b', secondaryColor: '#78350f', accentColor: '#fef3c7' },
  },
  {
    name: 'Explosion',
    group: 'core',
    category: 'Impact',
    description: 'Radial liquid detonation with molten shock droplets and ground splats.',
    emitter: {
      shape: 'sphere',
      dimensions: [0.55, 0.55, 0.55],
      flowVelocity: [0, 1.6, 0],
      spread: 3.2,
      radialVelocity: 7.4,
      gravity: -8.5,
      drag: 1.4,
      turbulence: 2.2,
      swirl: 0.5,
      particleAmount: 220,
      emissionRate: 0,
      burstCount: 85,
      pulseInterval: 1.6,
      lifetime: 1.35,
      initialSize: 0.58,
      endSize: 0.14,
    },
    fluid: { viscosity: 2.0, surfaceTension: 0.46, metaballRadius: 1.0, rimGlow: 1.6, emissive: 1.25, primaryColor: '#f97316', secondaryColor: '#7f1d1d', accentColor: '#fef08a' },
    collision: { hitboxBehavior: 'splat_pool', bounceFactor: 0.35, poolSpread: 2.1 },
  },
  {
    name: 'Sparkle',
    group: 'core',
    category: 'Energy',
    description: 'Crisp twinkling starlight beads orbiting and pulling inward.',
    emitter: {
      shape: 'sphere',
      dimensions: [2.2, 2.2, 2.2],
      flowVelocity: [0, 0.3, 0],
      spread: 0.65,
      radialVelocity: -2.6,
      gravity: 0.2,
      drag: 0.6,
      turbulence: 0.9,
      swirl: 3.0,
      particleAmount: 160,
      emissionRate: 70,
      lifetime: 1.2,
      initialSize: 0.16,
      endSize: 0.32,
      endRotation: 360,
    },
    fluid: { viscosity: 0.6, surfaceTension: 0.72, metaballRadius: 0.55, rimGlow: 2.2, emissive: 1.85, primaryColor: '#fde047', secondaryColor: '#b45309', accentColor: '#ffffff' },
  },
  {
    name: 'Rain',
    group: 'core',
    category: 'Fluid',
    description: 'Cascading liquid droplets falling from a broad box and pooling on impact.',
    emitter: {
      shape: 'box',
      dimensions: [4.8, 0.25, 4.8],
      flowVelocity: [0.3, -8.5, 0],
      spread: 0.5,
      radialVelocity: 0,
      gravity: -14.0,
      drag: 0.1,
      turbulence: 0.3,
      swirl: 0,
      particleAmount: 260,
      emissionRate: 130,
      lifetime: 1.1,
      initialSize: 0.26,
      endSize: 0.22,
    },
    fluid: { viscosity: 1.2, surfaceTension: 0.58, metaballRadius: 0.75, gooOpacity: 0.82, rimGlow: 1.7, emissive: 0.2, primaryColor: '#38bdf8', secondaryColor: '#0c4a6e', accentColor: '#e0f2fe' },
    collision: { hitboxBehavior: 'splat_pool', poolSpread: 2.3 },
  },
  {
    name: 'Fire',
    group: 'core',
    category: 'Energy',
    description: 'Roiling liquid flame tongues rising out of an ember core.',
    emitter: {
      shape: 'cone',
      dimensions: [0.9, 0.6, 0.9],
      flowVelocity: [0, 3.8, 0],
      spread: 1.0,
      radialVelocity: 0.5,
      gravity: 3.4,
      drag: 0.8,
      turbulence: 2.6,
      swirl: 1.6,
      particleAmount: 190,
      emissionRate: 95,
      lifetime: 1.15,
      initialSize: 0.52,
      endSize: 0.12,
    },
    fluid: { viscosity: 1.9, surfaceTension: 0.44, metaballRadius: 0.98, rimGlow: 1.5, emissive: 1.45, primaryColor: '#f97316', secondaryColor: '#991b1b', accentColor: '#fef08a' },
  },
  {
    name: 'Blow',
    group: 'core',
    category: 'Atmospheric',
    description: 'Concussive outward gust pushing a liquid shock cone forward.',
    emitter: {
      shape: 'cone',
      dimensions: [0.7, 0.7, 0.8],
      flowVelocity: [0, 0.3, 8.2],
      spread: 2.6,
      radialVelocity: 2.2,
      gravity: -0.6,
      drag: 1.6,
      turbulence: 1.6,
      swirl: 2.4,
      particleAmount: 170,
      emissionRate: 0,
      burstCount: 65,
      pulseInterval: 1.2,
      lifetime: 1.0,
      initialSize: 0.46,
      endSize: 0.68,
    },
    fluid: { viscosity: 1.3, surfaceTension: 0.5, metaballRadius: 0.88, gooOpacity: 0.76, rimGlow: 1.2, emissive: 0.55, primaryColor: '#cbd5e1', secondaryColor: '#475569', accentColor: '#f8fafc' },
  },
  {
    name: 'Blowing',
    group: 'core',
    category: 'Atmospheric',
    description: 'Sustained billowing stream of dense pressurized vapor.',
    emitter: {
      shape: 'cone',
      dimensions: [0.6, 0.6, 1.0],
      flowVelocity: [0, 0.2, 6.8],
      spread: 1.8,
      radialVelocity: 0.9,
      gravity: -0.2,
      drag: 0.9,
      turbulence: 2.1,
      swirl: 1.8,
      particleAmount: 200,
      emissionRate: 85,
      lifetime: 1.5,
      initialSize: 0.36,
      endSize: 0.72,
    },
    fluid: { viscosity: 1.5, surfaceTension: 0.46, metaballRadius: 0.96, gooOpacity: 0.72, rimGlow: 0.9, emissive: 0.3, primaryColor: '#e2e8f0', secondaryColor: '#64748b', accentColor: '#ffffff' },
  },
  {
    name: 'Wind',
    group: 'core',
    category: 'Atmospheric',
    description: 'Sweeping horizontal ribbons of silky aero streams.',
    emitter: {
      shape: 'box',
      dimensions: [0.6, 2.0, 2.4],
      flowVelocity: [7.2, 0.3, 0.8],
      spread: 0.9,
      radialVelocity: 0.2,
      gravity: 0.2,
      drag: 0.4,
      turbulence: 2.0,
      swirl: 2.8,
      particleAmount: 180,
      emissionRate: 78,
      lifetime: 1.5,
      initialSize: 0.26,
      endSize: 0.44,
    },
    fluid: { viscosity: 0.9, surfaceTension: 0.56, metaballRadius: 0.82, gooOpacity: 0.65, rimGlow: 1.35, emissive: 0.4, primaryColor: '#a5f3fc', secondaryColor: '#0e7490', accentColor: '#ffffff' },
  },
  {
    name: 'Mist',
    group: 'core',
    category: 'Atmospheric',
    description: 'Soft rolling ground fog pooling smoothly around obstacles.',
    emitter: {
      shape: 'box',
      dimensions: [4.2, 0.6, 4.2],
      flowVelocity: [0.6, 0.15, 0.4],
      spread: 0.6,
      radialVelocity: 0.25,
      gravity: -0.3,
      drag: 1.5,
      turbulence: 1.2,
      swirl: 0.8,
      particleAmount: 180,
      emissionRate: 54,
      lifetime: 3.1,
      initialSize: 0.55,
      endSize: 1.15,
    },
    fluid: { viscosity: 2.8, surfaceTension: 0.34, metaballRadius: 1.35, gooOpacity: 0.58, rimGlow: 0.6, emissive: 0.2, primaryColor: '#cbd5e1', secondaryColor: '#334155', accentColor: '#f1f5f9' },
  },
  {
    name: 'Hurricane',
    group: 'core',
    category: 'Fluid',
    description: 'Tall roaring funnel with violent swirling liquid walls.',
    emitter: {
      shape: 'ring',
      dimensions: [2.4, 3.6, 2.4],
      flowVelocity: [0, 3.4, 0],
      spread: 1.1,
      radialVelocity: -1.4,
      gravity: 1.0,
      drag: 0.5,
      turbulence: 2.2,
      swirl: 9.2,
      particleAmount: 260,
      emissionRate: 120,
      lifetime: 2.1,
      initialSize: 0.46,
      endSize: 0.32,
    },
    fluid: { viscosity: 2.2, surfaceTension: 0.45, metaballRadius: 0.96, gooOpacity: 0.86, rimGlow: 1.2, emissive: 0.4, primaryColor: '#38bdf8', secondaryColor: '#1e3a8a', accentColor: '#e0f2fe' },
  },
  {
    name: 'Whirlwind',
    group: 'core',
    category: 'Fluid',
    description: 'Compact spinning air column lifting droplets skyward.',
    emitter: {
      shape: 'ring',
      dimensions: [1.5, 2.4, 1.5],
      flowVelocity: [0, 4.2, 0],
      spread: 0.9,
      radialVelocity: -0.9,
      gravity: 0.6,
      drag: 0.6,
      turbulence: 1.6,
      swirl: 7.2,
      particleAmount: 200,
      emissionRate: 92,
      lifetime: 1.8,
      initialSize: 0.38,
      endSize: 0.28,
    },
    fluid: { viscosity: 1.6, surfaceTension: 0.5, metaballRadius: 0.88, gooOpacity: 0.78, rimGlow: 1.1, emissive: 0.35, primaryColor: '#94a3b8', secondaryColor: '#334155', accentColor: '#f1f5f9' },
  },
  {
    name: 'Vortex',
    group: 'core',
    category: 'Energy',
    description: 'Gravitational well pulling viscous plasma tightly toward its core.',
    emitter: {
      shape: 'ring',
      dimensions: [2.8, 0.8, 2.8],
      flowVelocity: [0, 0.5, 0],
      spread: 0.7,
      radialVelocity: -3.8,
      gravity: 0,
      drag: 0.65,
      turbulence: 1.3,
      swirl: 8.5,
      particleAmount: 220,
      emissionRate: 100,
      lifetime: 1.6,
      initialSize: 0.4,
      endSize: 0.22,
    },
    fluid: { viscosity: 2.8, surfaceTension: 0.44, metaballRadius: 0.95, rimGlow: 1.6, emissive: 1.15, primaryColor: '#a855f7', secondaryColor: '#1e1b4b', accentColor: '#f3e8ff' },
  },
  {
    name: 'Spiral',
    group: 'core',
    category: 'Energy',
    description: 'Double-helix liquid arc coiling upward through a mesh emitter.',
    emitter: {
      shape: 'mesh',
      dimensions: [1.6, 2.8, 1.6],
      flowVelocity: [0, 3.0, 0],
      spread: 0.45,
      radialVelocity: 0.8,
      gravity: 0.4,
      drag: 0.35,
      turbulence: 0.8,
      swirl: 6.5,
      particleAmount: 190,
      emissionRate: 88,
      lifetime: 1.7,
      initialSize: 0.34,
      endSize: 0.16,
    },
    fluid: { viscosity: 2.1, surfaceTension: 0.48, metaballRadius: 0.86, rimGlow: 1.5, emissive: 1.1, primaryColor: '#fbbf24', secondaryColor: '#92400e', accentColor: '#fffbeb' },
  },
  {
    name: 'Circle',
    group: 'core',
    category: 'Energy',
    description: 'Expanding concentric ring shockwave of glossy liquid energy.',
    emitter: {
      shape: 'ring',
      dimensions: [1.8, 0.2, 1.8],
      flowVelocity: [0, 0, 0],
      spread: 0.25,
      radialVelocity: 4.6,
      gravity: 0,
      drag: 1.1,
      turbulence: 0.45,
      swirl: 2.8,
      particleAmount: 180,
      emissionRate: 0,
      burstCount: 72,
      pulseInterval: 1.35,
      lifetime: 1.15,
      initialSize: 0.42,
      endSize: 0.18,
    },
    fluid: { viscosity: 2.5, surfaceTension: 0.46, metaballRadius: 0.92, rimGlow: 1.65, emissive: 1.2, primaryColor: '#f59e0b', secondaryColor: '#78350f', accentColor: '#fef9c3' },
  },
  {
    name: 'Slash',
    group: 'core',
    category: 'Impact',
    description: 'Sweeping crescent blade wave trailing viscous liquid arcs.',
    emitter: {
      shape: 'ring',
      dimensions: [2.6, 0.3, 0.8],
      flowVelocity: [2.8, 0.4, 5.5],
      spread: 0.8,
      radialVelocity: 1.5,
      gravity: -0.5,
      drag: 1.2,
      turbulence: 0.7,
      swirl: 4.8,
      particleAmount: 160,
      emissionRate: 0,
      burstCount: 64,
      pulseInterval: 0.95,
      lifetime: 0.65,
      initialSize: 0.48,
      endSize: 0.12,
    },
    fluid: { viscosity: 2.2, surfaceTension: 0.48, metaballRadius: 0.92, rimGlow: 1.9, emissive: 1.4, primaryColor: '#f43f5e', secondaryColor: '#881337', accentColor: '#ffe4e6' },
  },
  {
    name: 'Splat',
    group: 'core',
    category: 'Fluid',
    description: 'Thick viscous goo splatter flattening into persistent surface pools.',
    emitter: {
      shape: 'sphere',
      dimensions: [0.55, 0.55, 0.55],
      flowVelocity: [0, 3.4, 2.2],
      spread: 3.4,
      radialVelocity: 4.2,
      gravity: -14.5,
      drag: 0.6,
      turbulence: 0.9,
      swirl: 0.2,
      particleAmount: 180,
      emissionRate: 0,
      burstCount: 68,
      pulseInterval: 1.75,
      lifetime: 2.2,
      initialSize: 0.52,
      endSize: 0.36,
    },
    fluid: { viscosity: 4.2, surfaceTension: 0.4, metaballRadius: 1.05, gooOpacity: 0.96, rimGlow: 1.6, emissive: 0.35, primaryColor: '#84cc16', secondaryColor: '#14532d', accentColor: '#ecfccb' },
    collision: { hitboxBehavior: 'splat_pool', bounceFactor: 0.18, poolSpread: 2.6 },
  },
  {
    name: 'Geyser',
    group: 'core',
    category: 'Fluid',
    description: 'Pressurized vertical column erupting into heavy cascading blobs.',
    emitter: {
      shape: 'cone',
      dimensions: [0.85, 0.5, 0.85],
      flowVelocity: [0, 10.2, 0],
      spread: 1.35,
      radialVelocity: 1.1,
      gravity: -12.0,
      drag: 0.35,
      turbulence: 1.5,
      swirl: 1.4,
      particleAmount: 240,
      emissionRate: 110,
      lifetime: 1.8,
      initialSize: 0.48,
      endSize: 0.34,
    },
    fluid: { viscosity: 2.6, surfaceTension: 0.46, metaballRadius: 0.98, gooOpacity: 0.92, rimGlow: 1.55, emissive: 0.45, primaryColor: '#0ea5e9', secondaryColor: '#0c4a6e', accentColor: '#e0f2fe' },
    collision: { hitboxBehavior: 'splat_pool', bounceFactor: 0.3, poolSpread: 2.1 },
  },
  {
    name: 'Aura',
    group: 'core',
    category: 'Energy',
    description: 'Radiant upward-rising power cloak wrapping an entity hitbox.',
    emitter: {
      shape: 'mesh',
      dimensions: [1.3, 2.2, 1.3],
      flowVelocity: [0, 3.2, 0],
      spread: 0.65,
      radialVelocity: 0.35,
      gravity: 1.2,
      drag: 0.6,
      turbulence: 1.8,
      swirl: 2.5,
      particleAmount: 200,
      emissionRate: 92,
      lifetime: 1.25,
      initialSize: 0.38,
      endSize: 0.14,
    },
    fluid: { viscosity: 2.0, surfaceTension: 0.5, metaballRadius: 0.88, rimGlow: 1.85, emissive: 1.35, primaryColor: '#fbbf24', secondaryColor: '#92400e', accentColor: '#ffffff' },
  },

  // ─── 12 FIREBREATH X CHALLENGE PRESETS ─────────────────────────────────────
  {
    name: 'Corrosive Breath',
    group: 'firebreath_x',
    category: 'Fluid',
    description: 'Firebreath X: Heavy acidic goo stream that pools and eats surfaces.',
    emitter: {
      shape: 'cone',
      dimensions: [0.45, 0.45, 0.9],
      flowVelocity: [0, -0.3, 7.6],
      spread: 1.6,
      radialVelocity: 0.9,
      gravity: -4.2,
      drag: 0.55,
      turbulence: 1.8,
      swirl: 0,
      particleAmount: 230,
      emissionRate: 115,
      lifetime: 1.45,
      initialSize: 0.42,
      endSize: 0.56,
    },
    fluid: { viscosity: 3.6, surfaceTension: 0.42, metaballRadius: 1.0, gooOpacity: 0.94, rimGlow: 1.5, emissive: 0.85, primaryColor: '#84cc16', secondaryColor: '#365314', accentColor: '#d9f99d' },
    collision: { hitboxBehavior: 'splat_pool', poolSpread: 2.4 },
  },
  {
    name: 'Glitch Breath',
    group: 'firebreath_x',
    category: 'Energy',
    description: 'Firebreath X: Digital dithered breath with erratic chromatic flicker.',
    emitter: {
      shape: 'box',
      dimensions: [0.55, 0.55, 0.8],
      flowVelocity: [0, 0.2, 9.4],
      spread: 2.1,
      radialVelocity: 1.4,
      gravity: 0,
      drag: 0.4,
      turbulence: 4.2,
      swirl: 0,
      particleAmount: 210,
      emissionRate: 105,
      lifetime: 1.0,
      initialSize: 0.34,
      endSize: 0.24,
      endRotation: 270,
    },
    fluid: { viscosity: 1.1, surfaceTension: 0.52, metaballRadius: 0.86, gooOpacity: 0.9, rimGlow: 2.0, emissive: 1.6, glitchAmount: 0.85, pixelate: 2, primaryColor: '#22d3ee', secondaryColor: '#be185d', accentColor: '#f8fafc' },
  },
  {
    name: 'Fireball Breath',
    group: 'firebreath_x',
    category: 'Impact',
    description: 'Firebreath X: High-mass flaming sphere head leaving viscous magma wakes.',
    emitter: {
      shape: 'sphere',
      dimensions: [0.65, 0.65, 0.65],
      flowVelocity: [0, 0.3, 8.8],
      spread: 0.9,
      radialVelocity: 2.4,
      gravity: -2.0,
      drag: 0.35,
      turbulence: 2.0,
      swirl: 0,
      particleAmount: 220,
      emissionRate: 95,
      burstCount: 38,
      pulseInterval: 0.85,
      lifetime: 1.15,
      initialSize: 0.62,
      endSize: 0.24,
    },
    fluid: { viscosity: 2.7, surfaceTension: 0.44, metaballRadius: 1.05, rimGlow: 1.75, emissive: 1.5, primaryColor: '#f97316', secondaryColor: '#7f1d1d', accentColor: '#fef08a' },
    collision: { hitboxBehavior: 'splat_pool', poolSpread: 2.0 },
  },
  {
    name: 'Firebreath',
    group: 'firebreath_x',
    category: 'Energy',
    description: 'Firebreath X: Classic roaring dragon stream with hot inner core.',
    emitter: {
      shape: 'cone',
      dimensions: [0.4, 0.4, 0.8],
      flowVelocity: [0, 0.4, 8.4],
      spread: 1.45,
      radialVelocity: 0.8,
      gravity: 1.1,
      drag: 0.55,
      turbulence: 2.2,
      swirl: 0,
      particleAmount: 240,
      emissionRate: 120,
      lifetime: 1.1,
      initialSize: 0.38,
      endSize: 0.62,
    },
    fluid: { viscosity: 2.1, surfaceTension: 0.44, metaballRadius: 0.98, rimGlow: 1.6, emissive: 1.45, primaryColor: '#f97316', secondaryColor: '#991b1b', accentColor: '#fef08a' },
  },
  {
    name: 'Smoke Breath',
    group: 'firebreath_x',
    category: 'Atmospheric',
    description: 'Firebreath X: Thick choking soot billowing forward in slow clouds.',
    emitter: {
      shape: 'cone',
      dimensions: [0.55, 0.55, 0.9],
      flowVelocity: [0, 1.1, 5.2],
      spread: 1.6,
      radialVelocity: 0.9,
      gravity: 1.0,
      drag: 1.2,
      turbulence: 2.6,
      swirl: 0,
      particleAmount: 200,
      emissionRate: 78,
      lifetime: 2.1,
      initialSize: 0.42,
      endSize: 1.05,
    },
    fluid: { viscosity: 2.9, surfaceTension: 0.36, metaballRadius: 1.18, gooOpacity: 0.82, rimGlow: 0.35, emissive: 0.12, primaryColor: '#475569', secondaryColor: '#0f172a', accentColor: '#94a3b8' },
  },
  {
    name: 'Railgun Breath',
    group: 'firebreath_x',
    category: 'Energy',
    description: 'Firebreath X: Hypersonic coherent plasma lance with sharp rim glow.',
    emitter: {
      shape: 'cone',
      dimensions: [0.22, 0.22, 0.45],
      flowVelocity: [0, 0, 18.0],
      spread: 0.2,
      radialVelocity: 0.35,
      gravity: 0,
      drag: 0.05,
      turbulence: 0.25,
      swirl: 0,
      particleAmount: 260,
      emissionRate: 150,
      lifetime: 0.48,
      initialSize: 0.32,
      endSize: 0.2,
    },
    fluid: { viscosity: 2.2, surfaceTension: 0.48, metaballRadius: 0.88, rimGlow: 2.5, emissive: 1.9, primaryColor: '#38bdf8', secondaryColor: '#312e81', accentColor: '#ffffff' },
  },
  {
    name: 'Hurricane Breath',
    group: 'firebreath_x',
    category: 'Fluid',
    description: 'Firebreath X: Forward-drilling vortex spiral (Root To Tail, Depth/Y 3, Cage Rot X 90).',
    emitter: {
      shape: 'spiral',
      flowType: 'root_to_tail',
      dimensions: [1.1, 3.0, 1.1],
      cageRotation: [90, 0, 0],
      flowVelocity: [0, 0.25, 7.2],
      spread: 1.1,
      radialVelocity: 1.2,
      gravity: 0,
      drag: 0.45,
      turbulence: 2.0,
      swirl: 4.0,
      particleAmount: 240,
      emissionRate: 115,
      lifetime: 1.35,
      initialSize: 0.36,
      endSize: 0.48,
    },
    fluid: { viscosity: 1.9, surfaceTension: 0.45, metaballRadius: 0.94, gooOpacity: 0.84, rimGlow: 1.45, emissive: 0.6, primaryColor: '#06b6d4', secondaryColor: '#164e63', accentColor: '#cffafe' },
  },
  {
    name: 'Acid Breath',
    group: 'firebreath_x',
    category: 'Fluid',
    description: 'Firebreath X: Heavy arcing liquid acid droplets forming glowing puddles.',
    emitter: {
      shape: 'cone',
      dimensions: [0.4, 0.4, 0.7],
      flowVelocity: [0, 2.2, 6.2],
      spread: 1.8,
      radialVelocity: 1.2,
      gravity: -11.5,
      drag: 0.35,
      turbulence: 1.2,
      swirl: 0,
      particleAmount: 220,
      emissionRate: 108,
      lifetime: 1.7,
      initialSize: 0.36,
      endSize: 0.32,
    },
    fluid: { viscosity: 3.9, surfaceTension: 0.42, metaballRadius: 0.95, gooOpacity: 0.95, rimGlow: 1.65, emissive: 0.75, primaryColor: '#a3e635', secondaryColor: '#14532d', accentColor: '#f7fee7' },
    collision: { hitboxBehavior: 'splat_pool', bounceFactor: 0.2, poolSpread: 2.5 },
  },
  {
    name: 'Fireball Cough',
    group: 'firebreath_x',
    category: 'Impact',
    description: 'Firebreath X: Rhythmic pulsed bursts of choking molten ember globs.',
    emitter: {
      shape: 'sphere',
      dimensions: [0.48, 0.48, 0.48],
      flowVelocity: [0, 1.2, 7.2],
      spread: 2.8,
      radialVelocity: 3.2,
      gravity: -6.5,
      drag: 0.85,
      turbulence: 2.2,
      swirl: 0,
      particleAmount: 200,
      emissionRate: 0,
      burstCount: 44,
      pulseInterval: 0.65,
      lifetime: 1.0,
      initialSize: 0.56,
      endSize: 0.16,
    },
    fluid: { viscosity: 2.4, surfaceTension: 0.44, metaballRadius: 1.02, rimGlow: 1.65, emissive: 1.4, primaryColor: '#fb923c', secondaryColor: '#7c2d12', accentColor: '#fef08a' },
    collision: { hitboxBehavior: 'bounce', bounceFactor: 0.55 },
  },
  {
    name: 'Mist Breath',
    group: 'firebreath_x',
    category: 'Atmospheric',
    description: 'Firebreath X: Wide diffused vapor exhale gliding gently across the floor.',
    emitter: {
      shape: 'cone',
      dimensions: [0.85, 0.65, 1.1],
      flowVelocity: [0, -0.25, 4.4],
      spread: 2.1,
      radialVelocity: 1.1,
      gravity: -1.1,
      drag: 1.6,
      turbulence: 1.6,
      swirl: 0,
      particleAmount: 210,
      emissionRate: 82,
      lifetime: 2.35,
      initialSize: 0.46,
      endSize: 1.12,
    },
    fluid: { viscosity: 2.5, surfaceTension: 0.36, metaballRadius: 1.28, gooOpacity: 0.62, rimGlow: 0.85, emissive: 0.3, primaryColor: '#bae6fd', secondaryColor: '#0369a1', accentColor: '#f0f9ff' },
  },
  {
    name: 'Flamethrower',
    group: 'firebreath_x',
    category: 'Fluid',
    description: 'Firebreath X: Continuous pressurized liquid napalm stream clinging on hit.',
    emitter: {
      shape: 'cone',
      dimensions: [0.3, 0.3, 0.6],
      flowVelocity: [0, 0.15, 10.6],
      spread: 0.85,
      radialVelocity: 0.45,
      gravity: -2.6,
      drag: 0.32,
      turbulence: 1.9,
      swirl: 0,
      particleAmount: 260,
      emissionRate: 140,
      lifetime: 1.05,
      initialSize: 0.36,
      endSize: 0.64,
    },
    fluid: { viscosity: 3.1, surfaceTension: 0.42, metaballRadius: 1.02, gooOpacity: 0.94, rimGlow: 1.6, emissive: 1.5, primaryColor: '#f59e0b', secondaryColor: '#991b1b', accentColor: '#fef9c3' },
    collision: { hitboxBehavior: 'splat_pool', poolSpread: 2.1 },
  },
  {
    name: 'Fireblow',
    group: 'firebreath_x',
    category: 'Impact',
    description: 'Firebreath X: Rapid high-pressure directional blast of liquid embers.',
    emitter: {
      shape: 'cone',
      dimensions: [0.5, 0.5, 0.7],
      flowVelocity: [0, 0.8, 12.2],
      spread: 2.4,
      radialVelocity: 2.8,
      gravity: -1.4,
      drag: 1.15,
      turbulence: 2.5,
      swirl: 0,
      particleAmount: 220,
      emissionRate: 0,
      burstCount: 80,
      pulseInterval: 0.95,
      lifetime: 0.85,
      initialSize: 0.5,
      endSize: 0.18,
    },
    fluid: { viscosity: 2.0, surfaceTension: 0.46, metaballRadius: 0.96, rimGlow: 1.85, emissive: 1.55, primaryColor: '#ea580c', secondaryColor: '#7f1d1d', accentColor: '#fef08a' },
  },

  // ─── FEATURED MULTI-STAGE TRIGGER CHAIN ────────────────────────────────────
  {
    name: 'Nuke Star Chain',
    group: 'chain',
    category: 'Impact',
    description: 'Full 4-stage cascading chain: Sphere -> Sparkle Suckle -> Snap -> Lightning -> Column -> Shock Rings.',
    emitter: {
      shape: 'sphere',
      dimensions: [1.1, 1.1, 1.1],
      flowVelocity: [0, 0.25, 0],
      spread: 0.8,
      radialVelocity: 1.1,
      gravity: -1.2,
      drag: 0.7,
      turbulence: 1.4,
      swirl: 3.2,
      particleAmount: 420,
      emissionRate: 0,
      burstCount: 28,
      pulseInterval: 3.2,
      lifetime: 1.45,
      initialSize: 0.68,
      endSize: 0.34,
      endRotation: 360,
    },
    fluid: { viscosity: 2.8, surfaceTension: 0.42, metaballRadius: 1.05, gooOpacity: 0.95, rimGlow: 2.1, emissive: 1.65, primaryColor: '#f59e0b', secondaryColor: '#7c2d12', accentColor: '#fffbeb' },
    collision: { hitboxBehavior: 'splat_pool', bounceFactor: 0.25, poolSpread: 2.2 },
    events: createNukeStarChainEvents(),
  },
];

export function findSandstormPreset(name: string): SandstormPresetDefinition {
  return (
    SANDSTORM_PRESET_DEFINITIONS.find((p) => p.name === name) ||
    SANDSTORM_PRESET_DEFINITIONS[0]
  );
}

export function slugifySandstormIdentifier(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `sandstorm:${slug || 'effect'}`;
}

export function cloneSandstormEvents(events: SandstormEventsConfig): SandstormEventsConfig {
  const cloneNode = (n: SandstormTriggerNode): SandstormTriggerNode => ({
    ...n,
    offsetPos: [...n.offsetPos] as [number, number, number],
    children: n.children ? cloneSandstormEvents(n.children) : undefined,
  });
  return {
    atSpawn: events.atSpawn.map(cloneNode),
    atLifetime: events.atLifetime.map(cloneNode),
    atCollision: events.atCollision.map(cloneNode),
    atDeath: events.atDeath.map(cloneNode),
    advanced: { ...(events.advanced || DEFAULT_SANDSTORM_ADVANCED_EVENTS) },
  };
}

export function createInitialSandstormState(): SandstormProjectState {
  const base = findSandstormPreset('Nuke Star Chain');
  return {
    identifier: slugifySandstormIdentifier(base.name),
    isIdentifierCustom: false,
    activeTab: 'emitter',
    particleMesh: 'metaball',
    texture: createDefaultSandstormTexture(),
    preset: base.name,
    category: 'All',
    emitter: {
      ...DEFAULT_SANDSTORM_EMITTER,
      ...base.emitter,
      customMesh: cloneCustomMesh(base.emitter.customMesh),
      burstEnabled: base.emitter.emissionRate === 0 || Boolean(base.emitter.burstEnabled),
    },
    fluid: { ...DEFAULT_SANDSTORM_FLUID, ...base.fluid },
    collision: { ...DEFAULT_SANDSTORM_COLLISION, ...base.collision },
    events: base.events ? cloneSandstormEvents(base.events) : createEmptySandstormEvents(),
    origin: [0, 1.5, 0],
    exportFormat: 'mod_json',
    showEmitterWireframe: true,
  };
}

export function applySandstormPreset(
  prev: SandstormProjectState,
  presetName: SandstormAnyPresetName
): SandstormProjectState {
  const def = findSandstormPreset(presetName);
  const nextEmitter: SandstormEmitterConfig = {
    ...DEFAULT_SANDSTORM_EMITTER,
    ...def.emitter,
    burstEnabled: def.emitter.emissionRate === 0 || Boolean(def.emitter.burstEnabled),
    cageRotation: def.emitter.cageRotation
      ? ([...def.emitter.cageRotation] as [number, number, number])
      : [0, 0, 0],
    dimensions: def.emitter.dimensions
      ? ([...def.emitter.dimensions] as [number, number, number])
      : ([...DEFAULT_SANDSTORM_EMITTER.dimensions] as [number, number, number]),
    flowVelocity: def.emitter.flowVelocity
      ? ([...def.emitter.flowVelocity] as [number, number, number])
      : ([...DEFAULT_SANDSTORM_EMITTER.flowVelocity] as [number, number, number]),
    customMesh: def.emitter.customMesh
      ? cloneCustomMesh(def.emitter.customMesh)
      : cloneCustomMesh(prev.emitter.customMesh),
  };
  return {
    ...prev,
    preset: def.name,
    identifier: prev.isIdentifierCustom ? prev.identifier : slugifySandstormIdentifier(def.name),
    emitter: nextEmitter,
    fluid: { ...DEFAULT_SANDSTORM_FLUID, ...def.fluid },
    collision: { ...DEFAULT_SANDSTORM_COLLISION, ...(def.collision || {}) },
    events: def.events ? cloneSandstormEvents(def.events) : createEmptySandstormEvents(),
  };
}

export function renameSandstormIdentifier(
  prev: SandstormProjectState,
  rawName: string
): SandstormProjectState {
  const clean = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:_-]/g, '_');
  if (!clean) return prev;
  const full = clean.includes(':') ? clean : `sandstorm:${clean}`;
  return { ...prev, identifier: full, isIdentifierCustom: true };
}

export function clampSandstormNumber(
  value: number,
  defaultMin: number,
  defaultMax: number,
  unlock = false
): number {
  const min = unlock && defaultMin < 0 ? -999 : defaultMin;
  const max = unlock ? (defaultMax >= 999 ? 10000 : 999) : defaultMax;
  return clamp(Number.isFinite(value) ? value : defaultMin, min, max);
}

export function countSandstormTreeNodes(events: SandstormEventsConfig): number {
  let total = 0;
  const walk = (ev: SandstormEventsConfig) => {
    for (const list of [ev.atSpawn, ev.atLifetime, ev.atCollision, ev.atDeath]) {
      for (const n of list) {
        total += 1;
        if (n.children) walk(n.children);
      }
    }
  };
  walk(events);
  return total;
}

export function collectSandstormTreeNodeNames(events: SandstormEventsConfig): string[] {
  const names: string[] = [];
  const walk = (ev: SandstormEventsConfig) => {
    for (const list of [ev.atSpawn, ev.atLifetime, ev.atCollision, ev.atDeath]) {
      for (const n of list) {
        names.push(n.name);
        if (n.children) walk(n.children);
      }
    }
  };
  walk(events);
  return names;
}
