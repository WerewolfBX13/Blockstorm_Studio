import {
  VFX_PRESETS,
  VfxEventTrigger,
  VfxFadeStyle,
  VfxHitBehavior,
  VfxPresetName,
  VfxProjectState,
  VfxSpawnTarget,
} from '../types/vfx';
import {
  applyVfxPreset,
  computeAutoPuffLifetime,
  computeMaxPuffPlayCount,
  createInitialVfxState,
  VFX_PRESET_DEFINITIONS,
} from './vfxPresets';
import { ORBIT_DIRECTION_STYLES, OrbitDirectionStyle } from './orbitMath';

const LEGACY_PRESET_ALIASES: Record<string, VfxPresetName> = {
  'Hexagon Shield (Sphere)': 'Hexagon Shield',
  'Hexagon Shield (Panel)': 'Panel Shield',
  'Laster Blast': 'Laser Blast',
  'Dust (Directional)': 'Side Dust',
  'Straigth Nuke': 'Straight Nuke',
  'Kamehameha Charge And Blast': 'Charge Blast',
  'Kamehameha Charge': 'Charge Blast',
  'Fireplace Smoke (Upwards)': 'Smoke Trail',
  'Fireplace Smoke': 'Smoke Trail',
  'Aura Shadow': 'Liquid Aura',
  'Earth Bending': 'Earth Columns',
  'Multi Geyse': 'Geyser (Directional)',
  'Multi Geyser': 'Geyser (Directional)',
  'Geyser (Multi)': 'Geyser (Directional)',
  'Rain (Ice Shard)': 'Ice Shards (Multi)',
  'Rain (Ice Shards)': 'Ice Shards (Multi)',
  'Water Bending': 'Water Splash',
};

const LEGACY_ARCHETYPE_ALIASES: Record<string, string> = {
  kamehameha_charge_and_blast: 'charge_blast',
  fireplace_smoke_upwards: 'smoke_trail',
  aura_shadow: 'liquid_aura',
  earth_bending: 'earth_columns',
  water_bending: 'water_splash',
};

const MAX_CHAIN_DEPTH = 4;

export interface ParseVfxOptions {
  library?: Record<string, VfxProjectState>;
  fallbackFilename?: string;
}

function resolvePresetCandidate(rawName: unknown): VfxPresetName | undefined {
  if (typeof rawName !== 'string') return undefined;
  const mapped = (LEGACY_PRESET_ALIASES[rawName] || rawName) as VfxPresetName;
  return VFX_PRESETS.includes(mapped) ? mapped : undefined;
}

function deriveIdentifierFromFilename(filename?: string): string | undefined {
  if (!filename) return undefined;
  const slug = filename
    .replace(/\.(vfx\.json|particle\.json|json)$/i, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_:-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) return undefined;
  return slug.includes(':') ? slug : `blockstorm:${slug}`;
}

function normalizeSpawnVfx(
  baseTarget: VfxSpawnTarget | undefined,
  rawEvent: Record<string, any> | undefined,
  embeddedTrigger: Partial<VfxEventTrigger> | undefined,
  options: ParseVfxOptions | undefined,
  depth: number
): VfxSpawnTarget {
  const fallback: VfxSpawnTarget = baseTarget
    ? { ...baseTarget }
    : { enabled: false, presetName: 'Water Splash', sourceType: 'builtin' };

  // Prefer embedded x-blockstorm-vfx-state event trigger if present
  if (embeddedTrigger?.spawnVfx && typeof embeddedTrigger.spawnVfx === 'object') {
    const embSpawn = embeddedTrigger.spawnVfx;
    let importedConfig = embSpawn.importedConfig;
    if (importedConfig && depth < MAX_CHAIN_DEPTH) {
      importedConfig = normalizeVfxStateEvents(importedConfig, options, depth + 1);
    } else if (!importedConfig && rawEvent?.vfx_definition && depth < MAX_CHAIN_DEPTH) {
      importedConfig = parseVfxJsonInternal(rawEvent.vfx_definition, options, depth + 1);
    } else if (
      !importedConfig &&
      embSpawn.importedIdentifier &&
      options?.library?.[embSpawn.importedIdentifier]
    ) {
      importedConfig = options.library[embSpawn.importedIdentifier];
    }

    return {
      ...fallback,
      ...embSpawn,
      presetName: resolvePresetCandidate(embSpawn.presetName) || fallback.presetName,
      ...(importedConfig ? { importedConfig } : {}),
    };
  }

  // Fallback to schema events.{at_start|at_impact|at_peak|at_end}.vfx
  const rawVfxId = rawEvent?.vfx;
  const rawVfxDef = rawEvent?.vfx_definition;
  if (rawVfxDef && typeof rawVfxDef === 'object' && depth < MAX_CHAIN_DEPTH) {
    const parsedChild = parseVfxJsonInternal(rawVfxDef, options, depth + 1);
    return {
      enabled: true,
      presetName: parsedChild.preset,
      sourceType: 'imported',
      importedIdentifier: typeof rawVfxId === 'string' && rawVfxId ? rawVfxId : parsedChild.identifier,
      importedConfig: parsedChild,
    };
  }

  if (typeof rawVfxId === 'string' && rawVfxId.trim().length > 0) {
    const trimmed = rawVfxId.trim();
    const libMatch = options?.library?.[trimmed];
    if (libMatch) {
      return {
        enabled: true,
        presetName: libMatch.preset,
        sourceType: 'imported',
        importedIdentifier: libMatch.identifier,
        importedConfig: libMatch,
      };
    }
    const builtinMatch = resolvePresetCandidate(trimmed);
    if (builtinMatch) {
      return {
        enabled: true,
        presetName: builtinMatch,
        sourceType: 'builtin',
      };
    }
    return {
      enabled: true,
      presetName: fallback.presetName,
      sourceType: 'imported',
      importedIdentifier: trimmed,
    };
  }

  return fallback;
}

function normalizeVfxStateEvents(
  state: VfxProjectState,
  options: ParseVfxOptions | undefined,
  depth: number
): VfxProjectState {
  const base = createInitialVfxState();
  const keys = ['atStart', 'atImpact', 'atPeak', 'atEnd'] as const;
  const nextEvents = { ...state.events };

  for (const key of keys) {
    const curEvt = state.events?.[key];
    const baseEvt = base.events[key];
    const mergedSpawnVfx = normalizeSpawnVfx(
      baseEvt.spawnVfx,
      undefined,
      curEvt,
      options,
      depth
    );
    if (key === 'atPeak') {
      nextEvents.atPeak = {
        ...base.events.atPeak,
        ...(curEvt || {}),
        playSfx: { ...base.events.atPeak.playSfx, ...(curEvt?.playSfx || {}) },
        spawnParticle: { ...base.events.atPeak.spawnParticle, ...(curEvt?.spawnParticle || {}) },
        spawnVfx: mergedSpawnVfx,
      };
    } else {
      nextEvents[key] = {
        ...baseEvt,
        ...(curEvt || {}),
        playSfx: { ...baseEvt.playSfx, ...(curEvt?.playSfx || {}) },
        spawnParticle: { ...baseEvt.spawnParticle, ...(curEvt?.spawnParticle || {}) },
        spawnVfx: mergedSpawnVfx,
      };
    }
  }

  return {
    ...state,
    events: nextEvents,
  };
}

function parseEventSlotFromRaw(
  baseEvt: VfxEventTrigger,
  rawEvt: Record<string, any> | undefined,
  options: ParseVfxOptions | undefined,
  depth: number
): VfxEventTrigger {
  const sfxId = typeof rawEvt?.sfx === 'string' && rawEvt.sfx.trim() ? rawEvt.sfx.trim() : null;
  const particleId =
    typeof rawEvt?.particle === 'string' && rawEvt.particle.trim() ? rawEvt.particle.trim() : null;

  return {
    playSfx: sfxId
      ? {
          ...baseEvt.playSfx,
          enabled: true,
          presetId: sfxId,
          name: sfxId,
        }
      : { ...baseEvt.playSfx },
    spawnParticle: particleId
      ? {
          ...baseEvt.spawnParticle,
          enabled: true,
          presetName: particleId,
          ...(particleId.includes(':')
            ? { sourceType: 'imported' as const, importedIdentifier: particleId }
            : { sourceType: 'builtin' as const }),
        }
      : { ...baseEvt.spawnParticle },
    spawnVfx: normalizeSpawnVfx(baseEvt.spawnVfx, rawEvt, undefined, options, depth),
  };
}

function parseVfxJsonInternal(
  raw: string | Record<string, unknown>,
  options: ParseVfxOptions | undefined,
  depth: number
): VfxProjectState {
  const obj =
    typeof raw === 'string'
      ? (JSON.parse(raw) as Record<string, any>)
      : (raw as Record<string, any>);
  const vfx = obj?.blockstorm_vfx;
  if (!vfx || typeof vfx !== 'object') {
    throw new Error('Invalid Blockstorm VFX JSON: missing "blockstorm_vfx" root.');
  }

  const embedded = vfx['x-blockstorm-vfx-state'] as Partial<VfxProjectState> | undefined;
  let base = createInitialVfxState();

  const presetCandidate = resolvePresetCandidate(vfx.preset);
  if (presetCandidate) {
    base = applyVfxPreset(base, presetCandidate);
  } else if (vfx.archetype) {
    const normalizedArch =
      LEGACY_ARCHETYPE_ALIASES[String(vfx.archetype)] || vfx.archetype;
    const matched = Object.values(VFX_PRESET_DEFINITIONS).find(
      (d) => d.archetype === normalizedArch
    );
    if (matched) {
      base = applyVfxPreset(base, matched.name);
    }
  }

  const fallbackId = deriveIdentifierFromFilename(options?.fallbackFilename);
  const rawEvents = (vfx.events || {}) as Record<string, any>;

  if (embedded && typeof embedded === 'object') {
    const resolvedPreset = resolvePresetCandidate(embedded.preset) || base.preset;
    const resolvedArchetype =
      embedded.preset && LEGACY_PRESET_ALIASES[embedded.preset]
        ? VFX_PRESET_DEFINITIONS[resolvedPreset]?.archetype || base.archetype
        : (LEGACY_ARCHETYPE_ALIASES[String(embedded.archetype || '')] as VfxProjectState['archetype']) ||
          embedded.archetype ||
          base.archetype;
    const embShape = { ...base.shape, ...(embedded.shape || {}) };
    if (embedded.shape?.puffLifetime === undefined) {
      embShape.puffLifetime = computeAutoPuffLifetime(embShape.duration);
      embShape.isPuffLifetimeCustom = false;
    } else if (embedded.shape?.isPuffLifetimeCustom === undefined) {
      embShape.isPuffLifetimeCustom = false;
    }
    const maxEmbPlays = computeMaxPuffPlayCount(embShape.duration, embShape.puffLifetime);
    embShape.playCount = Math.max(
      1,
      Math.min(maxEmbPlays, Math.round(Number(embShape.playCount ?? 1) || 1))
    );
    const rawEmbeddedPeak = embedded.events?.atPeak;
    const merged: VfxProjectState = {
      ...base,
      ...embedded,
      identifier:
        typeof embedded.identifier === 'string' && embedded.identifier.trim()
          ? embedded.identifier
          : typeof vfx.identifier === 'string' && vfx.identifier.trim()
            ? vfx.identifier
            : fallbackId || base.identifier,
      preset: resolvedPreset,
      archetype: resolvedArchetype,
      shape: embShape,
      shader: { ...base.shader, ...(embedded.shader || {}) },
      directional: { ...base.directional, ...(embedded.directional || {}) },
      collision: { ...base.collision, ...(embedded.collision || {}) },
      events: {
        atStart: {
          ...base.events.atStart,
          ...(embedded.events?.atStart || {}),
          playSfx: { ...base.events.atStart.playSfx, ...(embedded.events?.atStart?.playSfx || {}) },
          spawnParticle: {
            ...base.events.atStart.spawnParticle,
            ...(embedded.events?.atStart?.spawnParticle || {}),
          },
          spawnVfx: normalizeSpawnVfx(
            base.events.atStart.spawnVfx,
            rawEvents.at_start,
            embedded.events?.atStart,
            options,
            depth
          ),
        },
        atImpact: {
          ...base.events.atImpact,
          ...(embedded.events?.atImpact || {}),
          playSfx: { ...base.events.atImpact.playSfx, ...(embedded.events?.atImpact?.playSfx || {}) },
          spawnParticle: {
            ...base.events.atImpact.spawnParticle,
            ...(embedded.events?.atImpact?.spawnParticle || {}),
          },
          spawnVfx: normalizeSpawnVfx(
            base.events.atImpact.spawnVfx,
            rawEvents.at_impact,
            embedded.events?.atImpact,
            options,
            depth
          ),
        },
        atPeak: {
          ...base.events.atPeak,
          ...(rawEmbeddedPeak || {}),
          playSfx: { ...base.events.atPeak.playSfx, ...(rawEmbeddedPeak?.playSfx || {}) },
          spawnParticle: {
            ...base.events.atPeak.spawnParticle,
            ...(rawEmbeddedPeak?.spawnParticle || {}),
          },
          spawnVfx: normalizeSpawnVfx(
            base.events.atPeak.spawnVfx,
            rawEvents.at_peak,
            rawEmbeddedPeak,
            options,
            depth
          ),
        },
        atEnd: {
          ...base.events.atEnd,
          ...(embedded.events?.atEnd || {}),
          playSfx: { ...base.events.atEnd.playSfx, ...(embedded.events?.atEnd?.playSfx || {}) },
          spawnParticle: {
            ...base.events.atEnd.spawnParticle,
            ...(embedded.events?.atEnd?.spawnParticle || {}),
          },
          spawnVfx: normalizeSpawnVfx(
            base.events.atEnd.spawnVfx,
            rawEvents.at_end,
            embedded.events?.atEnd,
            options,
            depth
          ),
        },
      },
    };
    return merged;
  }

  const shape = vfx.shape || {};
  const shader = vfx.shader || {};
  const dir = vfx.directional || {};
  const col = vfx.collision_and_physics || {};
  const offset = Array.isArray(dir.offset) ? dir.offset : [0, 1.5, 0];

  const validBehaviors: VfxHitBehavior[] = ['pass', 'stop', 'hollow', 'skip', 'bounce'];
  const parsedBehavior: VfxHitBehavior = validBehaviors.includes(col.hit_behavior)
    ? col.hit_behavior
    : col.stop_on_collision === false
      ? 'pass'
      : base.collision.hitBehavior;

  const peakRaw = rawEvents.at_peak || {};
  const peakBase = parseEventSlotFromRaw(base.events.atPeak, peakRaw, options, depth);

  const parsedDuration = Number(shape.duration ?? base.shape.duration);
  const parsedPuffLifetime =
    shape.puff_lifetime !== undefined
      ? Math.max(0.05, Math.min(999, Number(shape.puff_lifetime)))
      : computeAutoPuffLifetime(parsedDuration);
  const maxRawPlays = computeMaxPuffPlayCount(parsedDuration, parsedPuffLifetime);

  return {
    ...base,
    identifier:
      typeof vfx.identifier === 'string' && vfx.identifier.trim()
        ? vfx.identifier
        : fallbackId || base.identifier,
    isIdentifierCustom: true,
    shape: {
      scale: Number(shape.scale ?? base.shape.scale),
      length: Number(shape.length ?? base.shape.length),
      height: Number(
        shape.height ??
          (vfx.archetype === 'geyser' || vfx.archetype === 'geyser_flames'
            ? shape.length ?? base.shape.height
            : base.shape.height)
      ),
      thickness: Number(shape.thickness ?? base.shape.thickness),
      duration: parsedDuration,
      playCount: Math.max(
        1,
        Math.min(maxRawPlays, Math.round(Number(shape.play_count ?? base.shape.playCount ?? 1) || 1))
      ),
      fadeInTime: Number(shape.fade_in_time ?? base.shape.fadeInTime),
      fadeOutTime: Number(shape.fade_out_time ?? base.shape.fadeOutTime),
      fadeStyle: ['default', 'tail_root', 'root_tail', 'inside_out', 'none'].includes(
        shape.fade_style
      )
        ? (shape.fade_style as VfxFadeStyle)
        : base.shape.fadeStyle,
      animSpeed: Number(shape.animation_speed ?? base.shape.animSpeed),
      swirl: Number(shape.swirl ?? base.shape.swirl),
      turbulence: Number(shape.turbulence ?? base.shape.turbulence),
      debrisCount: Number(shape.debris_count ?? base.shape.debrisCount),
      debrisStyle: ['pixel_cubes', 'shard_crystals', 'ember_motes', 'stone_chunks'].includes(
        shape.debris_style
      )
        ? shape.debris_style
        : base.shape.debrisStyle,
      puffDensity: Number(shape.puff_density ?? base.shape.puffDensity),
      puffLifetime: parsedPuffLifetime,
      isPuffLifetimeCustom:
        typeof shape.is_puff_lifetime_custom === 'boolean'
          ? shape.is_puff_lifetime_custom
          : shape.puff_lifetime !== undefined,
      puffStyle: ['cel_billow', 'voxel_blocks', 'wispy_rings', 'soft_clouds'].includes(
        shape.puff_style
      )
        ? shape.puff_style
        : base.shape.puffStyle,
      billowAmount: Number(shape.billow_amount ?? base.shape.billowAmount),
    },
    shader: {
      ...base.shader,
      pixelMode: shader.pixel_mode || base.shader.pixelMode,
      pixelResolution: Number(shader.pixel_resolution ?? base.shader.pixelResolution),
      colorSteps: Number(shader.color_steps ?? base.shader.colorSteps),
      primaryColor: shader.primary_color || base.shader.primaryColor,
      secondaryColor: shader.secondary_color || base.shader.secondaryColor,
      accentColor: shader.accent_color || base.shader.accentColor,
      blendMode: shader.blend_mode || base.shader.blendMode,
      fresnelPower: Number(shader.fresnel_power ?? base.shader.fresnelPower),
      scrollSpeed: Number(shader.scroll_speed ?? base.shader.scrollSpeed),
      alphaCutout: Number(shader.alpha_cutout ?? base.shader.alphaCutout),
      distortion: Number(shader.distortion ?? base.shader.distortion),
      emissiveBoost: Number(shader.emissive_boost ?? base.shader.emissiveBoost),
      doubleSided: shader.double_sided ?? base.shader.doubleSided,
      noGlow: shader.no_glow ?? base.shader.noGlow,
      glowRange: Number(shader.glow_range ?? base.shader.glowRange),
      dissolveEdge: Number(shader.dissolve_edge ?? base.shader.dissolveEdge),
      bloomEnabled: shader.bloom_enabled ?? base.shader.bloomEnabled,
      bloomStrength: Number(shader.bloom_strength ?? base.shader.bloomStrength),
    },
    directional: {
      ...base.directional,
      aimMode: dir.aim_mode || base.directional.aimMode,
      yaw: Number(dir.yaw ?? base.directional.yaw),
      pitch: Number(dir.pitch ?? base.directional.pitch),
      roll: Number(dir.roll ?? base.directional.roll),
      spreadAngle: Number(dir.spread_angle ?? base.directional.spreadAngle),
      orbitRadius: Number(dir.orbit_radius ?? base.directional.orbitRadius),
      orbitSpeed: Number(dir.orbit_speed ?? base.directional.orbitSpeed),
      orbitStyle:
        typeof dir.orbit_style === 'string' &&
        (ORBIT_DIRECTION_STYLES as readonly string[]).includes(dir.orbit_style)
          ? (dir.orbit_style as OrbitDirectionStyle)
          : base.directional.orbitStyle,
      orbitWave: Boolean(dir.orbit_wave ?? base.directional.orbitWave),
      followGizmo: dir.follow_gizmo ?? base.directional.followGizmo,
      offsetX: Number(offset[0] ?? 0),
      offsetY: Number(offset[1] ?? 1.5),
      offsetZ: Number(offset[2] ?? 0),
    },
    collision: {
      ...base.collision,
      stopOnCollision: col.stop_on_collision ?? base.collision.stopOnCollision,
      hitBehavior: parsedBehavior,
      collideWith: col.collide_with || base.collision.collideWith,
      snapToGround: col.snap_to_ground ?? base.collision.snapToGround,
      shieldImpactRipple: col.shield_impact_ripple ?? base.collision.shieldImpactRipple,
      debrisGravity: Number(col.debris_gravity ?? base.collision.debrisGravity),
      debrisBounce: Number(col.debris_bounce ?? base.collision.debrisBounce),
      debrisDrag: Number(col.debris_drag ?? base.collision.debrisDrag),
      spawnImpactFlare: col.spawn_impact_flare ?? base.collision.spawnImpactFlare,
    },
    events: {
      atStart: parseEventSlotFromRaw(base.events.atStart, rawEvents.at_start, options, depth),
      atImpact: parseEventSlotFromRaw(base.events.atImpact, rawEvents.at_impact, options, depth),
      atPeak: {
        ...peakBase,
        peakProgress: Number(peakRaw.progress ?? base.events.atPeak.peakProgress),
        cameraShake: Number(peakRaw.camera_shake ?? base.events.atPeak.cameraShake),
      },
      atEnd: parseEventSlotFromRaw(base.events.atEnd, rawEvents.at_end, options, depth),
    },
  };
}

export function parseVfxJson(
  raw: string | Record<string, unknown>,
  options?: ParseVfxOptions
): VfxProjectState {
  return parseVfxJsonInternal(raw, options, 0);
}

/**
 * Resolves a VfxSpawnTarget to a runnable VfxProjectState from embedded config,
 * registered vfxLibrary, or built-in preset fallback.
 */
export function resolveChainedVfxState(
  target: VfxSpawnTarget | undefined,
  vfxLibrary?: Record<string, VfxProjectState>
): VfxProjectState | null {
  if (!target || !target.enabled) return null;

  if (target.importedConfig) {
    return target.importedConfig;
  }

  if (target.importedIdentifier && vfxLibrary?.[target.importedIdentifier]) {
    return vfxLibrary[target.importedIdentifier];
  }

  const preset = resolvePresetCandidate(target.presetName);
  if (preset) {
    return applyVfxPreset(createInitialVfxState(), preset);
  }

  return null;
}
