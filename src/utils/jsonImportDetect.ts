import type { EditorMode } from '../types/vfx';

/**
 * Detects which Blockstorm Studio editor mode matches an imported JSON payload.
 * Returns null if the JSON does not match any supported particle/VFX schema.
 */
export function detectImportEditorMode(
  raw: string | Record<string, unknown>,
  filename?: string
): EditorMode | null {
  let obj: Record<string, unknown>;
  try {
    obj =
      typeof raw === 'string'
        ? (JSON.parse(raw) as Record<string, unknown>)
        : raw;
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object') return null;

  const lowerName = (filename || '').toLowerCase();

  // Sandstorm format (either explicit type discriminator or .sandstorm.json schema shape)
  if (obj.type === 'blockstorm:sandstorm_particle') {
    return 'sandstorm';
  }
  if (
    lowerName.endsWith('.sandstorm.json') &&
    ((Boolean(obj.emitter) && typeof obj.emitter === 'object') ||
      (Boolean(obj.fluid) && typeof obj.fluid === 'object'))
  ) {
    return 'sandstorm';
  }

  // Blockstorm Shader VFX format
  const hasVfx = Boolean(obj.blockstorm_vfx && typeof obj.blockstorm_vfx === 'object');
  const hasParticle = Boolean(obj.particle_effect && typeof obj.particle_effect === 'object');

  if (hasVfx && !hasParticle) {
    return 'blockstorm_vfx';
  }
  if (hasVfx && lowerName.endsWith('.vfx.json')) {
    return 'blockstorm_vfx';
  }

  // Vanilla / Bedrock Snowstorm particle format
  if (hasParticle) {
    return 'vanilla';
  }

  // Fallback for Sandstorm-shaped JSON without explicit type
  if (
    Boolean(obj.emitter) &&
    typeof obj.emitter === 'object' &&
    Boolean(obj.fluid) &&
    typeof obj.fluid === 'object'
  ) {
    return 'sandstorm';
  }

  return null;
}

export function getEditorModeDisplayName(mode: EditorMode): string {
  switch (mode) {
    case 'blockstorm_vfx':
      return 'Blockstorm VFX Editor';
    case 'sandstorm':
      return 'Sandstorm Editor';
    default:
      return 'Vanilla Particle Editor';
  }
}
