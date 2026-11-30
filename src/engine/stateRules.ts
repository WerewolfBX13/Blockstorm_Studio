import {
  AdvancedFlowMode,
  CustomDirectionFlag,
  EmissionSettings,
  FlowPresetName,
  ParticleProjectState,
  PhysicsSettings,
} from '../types/particle';
import { PRESET_DEFINITIONS } from './presets';

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals = 3): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function renameParticleIdentifier(
  state: ParticleProjectState,
  rawIdentifier: string
): ParticleProjectState {
  const cleaned = rawIdentifier.trim().replace(/\s+/g, '_');
  if (!cleaned) {
    const slug = state.flowPreset.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    return {
      ...state,
      identifier: `blockstorm:${slug}`,
      isIdentifierCustom: false,
    };
  }
  const normalized = cleaned.includes(':') ? cleaned : `blockstorm:${cleaned}`;
  return {
    ...state,
    identifier: normalized,
    isIdentifierCustom: true,
  };
}

export function applyPreset(
  state: ParticleProjectState,
  presetName: FlowPresetName
): ParticleProjectState {
  const def = PRESET_DEFINITIONS[presetName];
  const slug = presetName.toLowerCase().replace(/[^a-z0-9]+/g, '_');

  if (presetName === 'Custom') {
    return {
      ...state,
      flowPreset: 'Custom',
    };
  }

  return {
    ...state,
    identifier: state.isIdentifierCustom ? state.identifier : `blockstorm:${slug}`,
    flowPreset: presetName,
    emitterShape: def.emitterShape,
    emitterRadius: def.emitterRadius,
    motionPattern: def.motionPattern,
    useCustomDirections: false,
    customDirections: [],
    emission: {
      ...state.emission,
      spawnSpeed: def.spawnSpeed,
      spawnDelay: def.spawnDelay,
      particleLifetime: def.particleLifetime,
      particleAmount: def.particleAmount,
      particleSize: def.particleSize,
      fadeIn: def.fadeIn,
      fadeOut: def.fadeOut,
    },
    speed: {
      ...state.speed,
      initialSpeed: def.initialSpeed,
      gravity: def.gravity,
      swirlSpeed: def.swirlSpeed,
      drag: def.drag,
    },
    texture: {
      ...state.texture,
      presetId: state.texture.customDataUrl ? state.texture.presetId : def.recommendedTextureId,
      textureName: state.texture.customDataUrl
        ? state.texture.textureName
        : `${def.recommendedTextureId
            .split('_')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ')} (Built-in)`,
      tintColor: def.tintColor,
      blendMode: def.blendMode,
    },
  };
}

export function applyAdvancedFlow(
  state: ParticleProjectState,
  mode: AdvancedFlowMode
): ParticleProjectState {
  let motionPattern = state.motionPattern;
  let emitterShape = state.emitterShape;

  switch (mode) {
    case 'All Directions (XYZ)':
      motionPattern = 'scatter';
      emitterShape = 'sphere';
      break;
    case '4-Axis (XYZ)':
    case 'Reverse 4-Axis (XYZ)':
    case 'Up & Down (Z)':
    case 'Left & Right (X)':
    case 'Forwards & Backwards':
    case 'Forwards':
    case 'Backwards':
    case 'Dynamic Default (XYZ)':
      motionPattern = 'dynamic_default';
      emitterShape = 'point';
      break;
    case 'Dynamic Absolute (26 Directions)':
      motionPattern = 'dynamic_absolute';
      emitterShape = 'point';
      break;
    case 'Dynamic Cardinal (12 Directions)':
      motionPattern = 'dynamic_cardinal';
      emitterShape = 'point';
      break;
    case 'Scatter':
      motionPattern = 'scatter';
      emitterShape = 'box';
      break;
  }

  // Selecting an Advanced Particle Flow option overrides the chosen preset -> Custom
  // and clears any checked Custom Directions so faded checkboxes aren't left behind.
  return {
    ...state,
    flowPreset: 'Custom',
    advancedFlowMode: mode,
    useCustomDirections: false,
    customDirections: [],
    motionPattern,
    emitterShape,
  };
}

export function setUseCustomDirections(
  state: ParticleProjectState,
  enabled: boolean
): ParticleProjectState {
  return {
    ...state,
    flowPreset: enabled ? 'Custom' : state.flowPreset,
    useCustomDirections: enabled,
    customDirections: enabled ? state.customDirections : [],
  };
}

export function toggleCustomDirection(
  state: ParticleProjectState,
  flag: CustomDirectionFlag
): ParticleProjectState {
  const exists = state.customDirections.includes(flag);
  const next = exists
    ? state.customDirections.filter((d) => d !== flag)
    : [...state.customDirections, flag];

  return {
    ...state,
    flowPreset: 'Custom',
    useCustomDirections: true,
    customDirections: next,
  };
}

export function toggleCustomNoRepeat(state: ParticleProjectState): ParticleProjectState {
  return {
    ...state,
    customNoRepeat: !state.customNoRepeat,
  };
}

export function toggleNoTint(state: ParticleProjectState): ParticleProjectState {
  return {
    ...state,
    texture: {
      ...state.texture,
      noTint: !state.texture.noTint,
    },
  };
}

export function updateEmissionSetting<K extends keyof EmissionSettings>(
  state: ParticleProjectState,
  key: K,
  rawValue: number
): ParticleProjectState {
  const ranges: Record<keyof EmissionSettings, [number, number]> = {
    spawnSpeed: [0.1, 60],
    spawnDelay: [0, 60],
    particleLifetime: [0.1, 1000],
    particleAmount: [1, 1000],
    particleSize: [0.1, 1],
    fadeIn: [0.05, 1000],
    fadeOut: [0.05, 1000],
  };

  const [min, max] = ranges[key];
  const value = key === 'particleAmount' ? Math.round(clamp(rawValue, min, max)) : roundTo(clamp(rawValue, min, max), 2);

  return {
    ...state,
    emission: {
      ...state.emission,
      [key]: value,
    },
  };
}

export function updatePhysicsRule(
  state: ParticleProjectState,
  key: 'particlesCollide' | 'boundingBox' | 'ghostParticles' | 'entityBased',
  enabled: boolean
): ParticleProjectState {
  const next: PhysicsSettings = { ...state.physics };

  if (key === 'ghostParticles') {
    next.ghostParticles = enabled;
    if (enabled) {
      // Auto disables Particles Collide and Bounding Box (and Entity Based)
      next.particlesCollide = false;
      next.boundingBox = false;
      next.entityBased = false;
    }
  } else if (key === 'boundingBox') {
    next.boundingBox = enabled;
    if (enabled) {
      // Auto checks Particles Collide Yes & disables Ghost Particles
      next.particlesCollide = true;
      next.ghostParticles = false;
    }
  } else if (key === 'entityBased') {
    next.entityBased = enabled;
    if (enabled) {
      // Auto enables Particle Collide / Disables Ghost Particles
      next.particlesCollide = true;
      next.ghostParticles = false;
    }
  } else if (key === 'particlesCollide') {
    next.particlesCollide = enabled;
    if (enabled) {
      next.ghostParticles = false;
    } else {
      next.boundingBox = false;
      next.entityBased = false;
    }
  }

  return {
    ...state,
    physics: next,
    showEntityCollider: next.entityBased ? true : state.showEntityCollider,
  };
}

export type FourAxisDirection = 'Left' | 'Right' | 'Up' | 'Down';
export type SixAxisDirection = 'Left' | 'Right' | 'Up' | 'Down' | 'Forward' | 'Backward';
export type CornerAxisDirection = 'Left Up' | 'Left Down' | 'Right Up' | 'Right Down';

export function moveLocator6Axis(
  state: ParticleProjectState,
  direction: SixAxisDirection,
  stepOverride?: number
): ParticleProjectState {
  const step = clamp(stepOverride ?? state.location.step4Axis, 0.1, 100);
  let { x, y, z } = state.location;

  switch (direction) {
    case 'Left':
      x -= step;
      break;
    case 'Right':
      x += step;
      break;
    case 'Up':
      y += step;
      break;
    case 'Down':
      y -= step;
      break;
    case 'Forward':
      z += step;
      break;
    case 'Backward':
      z -= step;
      break;
  }

  return {
    ...state,
    location: {
      ...state.location,
      x: roundTo(x, 3),
      y: roundTo(y, 3),
      z: roundTo(z, 3),
    },
  };
}

export function moveLocator4Axis(
  state: ParticleProjectState,
  direction: FourAxisDirection,
  stepOverride?: number
): ParticleProjectState {
  return moveLocator6Axis(state, direction, stepOverride);
}

export function moveLocatorCornerAxis(
  state: ParticleProjectState,
  direction: CornerAxisDirection,
  stepOverride?: number
): ParticleProjectState {
  const step = clamp(stepOverride ?? state.location.stepCornerAxis, 0.1, 100);
  let { x, y } = state.location;

  switch (direction) {
    case 'Left Up':
      x -= step;
      y += step;
      break;
    case 'Left Down':
      x -= step;
      y -= step;
      break;
    case 'Right Up':
      x += step;
      y += step;
      break;
    case 'Right Down':
      x += step;
      y -= step;
      break;
  }

  return {
    ...state,
    location: {
      ...state.location,
      x: roundTo(x, 3),
      y: roundTo(y, 3),
    },
  };
}
