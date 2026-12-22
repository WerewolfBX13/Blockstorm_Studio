import {
  ADVANCED_FLOW_MODES,
  AdvancedFlowMode,
  BlockEnvironment,
  CUSTOM_DIRECTION_FLAGS,
  CustomDirectionFlag,
  EventImportRef,
  FlowPresetName,
  MinecraftTarget,
  MobEntity,
  ParticleEventsConfig,
  ParticleProjectState,
  ViewMode,
} from '../types/particle';
import { findBuiltinFlipbookMeta, findBuiltinStaticMeta } from '../types/builtinTextures';
import { createInitialProjectState, PRESET_DEFINITIONS } from './presets';
import { ORBIT_DIRECTION_STYLES, OrbitDirectionStyle } from './orbitMath';
import { clamp } from './stateRules';

function parseNumericExpr(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const num = parseFloat(val);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

function rgbaArrayToHex(arr: unknown, fallback = '#38bdf8'): string {
  if (!Array.isArray(arr) || arr.length < 3) return fallback;
  const toByte = (v: unknown) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    if (!Number.isFinite(n)) return 255;
    const scaled = n <= 1 ? Math.round(n * 255) : Math.round(n);
    return Math.max(0, Math.min(255, scaled));
  };
  const r = toByte(arr[0]).toString(16).padStart(2, '0');
  const g = toByte(arr[1]).toString(16).padStart(2, '0');
  const b = toByte(arr[2]).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

function parseColorFromTintComponent(tint: any): {
  tintColor: string;
  noTint: boolean;
  fadeIn?: number;
  fadeOut?: number;
} {
  if (!tint || typeof tint !== 'object') {
    return { tintColor: '#ffffff', noTint: false };
  }

  const color = tint.color;
  if (Array.isArray(color)) {
    const hex = rgbaArrayToHex(color, '#ffffff');
    return { tintColor: hex, noTint: hex.toLowerCase() === '#ffffff' };
  }

  if (color && typeof color === 'object' && color.gradient && typeof color.gradient === 'object') {
    const grad = color.gradient as Record<string, unknown>;
    const keys = Object.keys(grad).sort((a, b) => parseFloat(a) - parseFloat(b));
    if (keys.length > 0) {
      const midKey = keys[Math.floor(keys.length / 2)];
      const hex = rgbaArrayToHex(grad[midKey], '#ffffff');
      const isPureWhite = keys.every((k) => {
        const entry = grad[k];
        return (
          Array.isArray(entry) &&
          Number(entry[0]) >= 0.99 &&
          Number(entry[1]) >= 0.99 &&
          Number(entry[2]) >= 0.99
        );
      });
      return { tintColor: hex, noTint: isPureWhite };
    }
  }

  if (typeof color === 'string' && color.startsWith('#')) {
    return { tintColor: color.slice(0, 7), noTint: color.toLowerCase() === '#ffffff' };
  }

  return { tintColor: '#ffffff', noTint: false };
}

function normalizeEventRef(
  ref: Partial<EventImportRef> | undefined,
  fallback: EventImportRef
): EventImportRef {
  if (!ref || typeof ref !== 'object') return { ...fallback };
  return {
    ...fallback,
    ...ref,
    enabled: Boolean(ref.enabled),
    name: typeof ref.name === 'string' && ref.name.trim() ? ref.name : fallback.name,
    sourceType: ref.sourceType === 'imported' ? 'imported' : 'builtin',
    ...(ref.importedConfig
      ? { importedConfig: normalizeProjectState(ref.importedConfig) }
      : {}),
  };
}

export function normalizeEventsConfig(
  raw: Partial<ParticleEventsConfig> | undefined,
  base: ParticleEventsConfig
): ParticleEventsConfig {
  if (!raw || typeof raw !== 'object') return base;
  return {
    atDeath: {
      playSfx: normalizeEventRef(raw.atDeath?.playSfx, base.atDeath.playSfx),
      spawnParticle: normalizeEventRef(raw.atDeath?.spawnParticle, base.atDeath.spawnParticle),
      evolve: normalizeEventRef(raw.atDeath?.evolve, base.atDeath.evolve),
    },
    atSpawn: {
      playSfx: normalizeEventRef(raw.atSpawn?.playSfx, base.atSpawn.playSfx),
      spawnParticle: normalizeEventRef(raw.atSpawn?.spawnParticle, base.atSpawn.spawnParticle),
    },
    atLifetime: {
      playSfx: normalizeEventRef(raw.atLifetime?.playSfx, base.atLifetime.playSfx),
      spawnParticle: normalizeEventRef(raw.atLifetime?.spawnParticle, base.atLifetime.spawnParticle),
      evolve: normalizeEventRef(raw.atLifetime?.evolve, base.atLifetime.evolve),
      triggerProgress: clamp(
        typeof raw.atLifetime?.triggerProgress === 'number'
          ? raw.atLifetime.triggerProgress
          : base.atLifetime.triggerProgress,
        0.1,
        0.95
      ),
    },
    atCollision: {
      playSfx: normalizeEventRef(raw.atCollision?.playSfx, base.atCollision.playSfx),
      spawnParticle: normalizeEventRef(raw.atCollision?.spawnParticle, base.atCollision.spawnParticle),
      evolve: normalizeEventRef(raw.atCollision?.evolve, base.atCollision.evolve),
    },
    advanced: {
      ...base.advanced,
      ...(raw.advanced ?? {}),
    },
  };
}

export function normalizeProjectState(raw: Partial<ParticleProjectState>): ParticleProjectState {
  const base = createInitialProjectState();
  return {
    ...base,
    ...raw,
    emission: { ...base.emission, ...(raw.emission ?? {}) },
    speed: { ...base.speed, ...(raw.speed ?? {}) },
    physics: { ...base.physics, ...(raw.physics ?? {}) },
    location: {
      ...base.location,
      ...(raw.location ?? {}),
      orbitStyle:
        raw.location?.orbitStyle && (ORBIT_DIRECTION_STYLES as readonly string[]).includes(raw.location.orbitStyle)
          ? raw.location.orbitStyle
          : base.location.orbitStyle,
      orbitWave: Boolean(raw.location?.orbitWave),
    },
    texture: {
      ...base.texture,
      ...(raw.texture ?? {}),
      flipbook: { ...base.texture.flipbook, ...(raw.texture?.flipbook ?? {}) },
      spritesheet: { ...base.texture.spritesheet, ...(raw.texture?.spritesheet ?? {}) },
    },
    sound: {
      ...base.sound,
      ...(raw.sound ?? {}),
      spawnSound: { ...base.sound.spawnSound, ...(raw.sound?.spawnSound ?? {}) },
      collisionSound: { ...base.sound.collisionSound, ...(raw.sound?.collisionSound ?? {}) },
    },
    events: normalizeEventsConfig(raw.events, base.events),
  };
}

/**
 * Parses a Snowstorm 1.10.0 `.particle.json` string or object into a full ParticleProjectState.
 * Uses real JSON parameters directly rather than forcing built-in preset defaults, while cleanly
 * restoring `x-blockstorm-meta` snapshots (including custom textures, SFX, and stacked event chains).
 */
export function parseSnowstormJson(
  input: string | Record<string, unknown>,
  options?: {
    fallbackFilename?: string;
    library?: Record<string, ParticleProjectState>;
  }
): ParticleProjectState {
  const parsed: Record<string, any> =
    typeof input === 'string' ? JSON.parse(input) : input;

  if (!parsed || typeof parsed !== 'object' || !parsed.particle_effect) {
    throw new Error('Invalid Snowstorm .particle.json: missing particle_effect root object.');
  }

  const base = createInitialProjectState();
  const effect = parsed.particle_effect ?? {};
  const desc = effect.description ?? {};
  const basicRender = desc.basic_render_parameters ?? {};
  const comp = effect.components ?? {};
  const ev = effect.events ?? {};
  const meta = parsed['x-blockstorm-meta'] ?? {};

  const fallbackSlug = (options?.fallbackFilename || 'imported_particle')
    .replace(/\.particle\.json$|\.json$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9_:-]+/g, '_');

  const identifier =
    typeof desc.identifier === 'string' && desc.identifier.trim()
      ? desc.identifier.trim()
      : `blockstorm:${fallbackSlug}`;

  // Preset & Flow (only use preset label if explicitly saved in meta, otherwise Custom so real JSON params take effect)
  let flowPreset: FlowPresetName = 'Custom';
  if (typeof meta.preset === 'string' && meta.preset in PRESET_DEFINITIONS) {
    flowPreset = meta.preset as FlowPresetName;
  }

  const presetDef = flowPreset !== 'Custom' ? PRESET_DEFINITIONS[flowPreset] : null;

  // Shape, radius, offset
  let emitterShape = presetDef ? presetDef.emitterShape : ('point' as ParticleProjectState['emitterShape']);
  let emitterRadius = presetDef ? presetDef.emitterRadius : 0.6;
  let motionPattern = presetDef ? presetDef.motionPattern : ('random' as ParticleProjectState['motionPattern']);
  let locX = 0;
  let locY = 1.5;
  let locZ = 0;

  if (comp['minecraft:emitter_shape_sphere']) {
    const s = comp['minecraft:emitter_shape_sphere'];
    emitterShape = 'sphere';
    emitterRadius = clamp(parseNumericExpr(s.radius, emitterRadius), 0.05, 25);
    if (Array.isArray(s.offset) && s.offset.length >= 3) {
      locX = parseNumericExpr(s.offset[0], 0);
      locY = parseNumericExpr(s.offset[1], 1.5);
      locZ = parseNumericExpr(s.offset[2], 0);
    }
    if (s.direction === 'inwards' && !presetDef) {
      motionPattern = 'outside_inside';
    } else if (s.direction === 'outwards' && !presetDef) {
      motionPattern = 'radial_out';
    }
  } else if (comp['minecraft:emitter_shape_disc']) {
    const d = comp['minecraft:emitter_shape_disc'];
    emitterShape = 'torus';
    emitterRadius = clamp(parseNumericExpr(d.radius, emitterRadius), 0.05, 25);
    if (Array.isArray(d.offset) && d.offset.length >= 3) {
      locX = parseNumericExpr(d.offset[0], 0);
      locY = parseNumericExpr(d.offset[1], 1.5);
      locZ = parseNumericExpr(d.offset[2], 0);
    }
  } else if (comp['minecraft:emitter_shape_box']) {
    const b = comp['minecraft:emitter_shape_box'];
    emitterShape = 'box';
    if (Array.isArray(b.half_dimensions) && b.half_dimensions.length >= 1) {
      emitterRadius = clamp(parseNumericExpr(b.half_dimensions[0], 1), 0.1, 25);
    }
    if (Array.isArray(b.offset) && b.offset.length >= 3) {
      locX = parseNumericExpr(b.offset[0], 0);
      locY = parseNumericExpr(b.offset[1], 1.5);
      locZ = parseNumericExpr(b.offset[2], 0);
    }
    if (!presetDef) motionPattern = 'scatter';
  } else if (comp['minecraft:emitter_shape_point']) {
    const pt = comp['minecraft:emitter_shape_point'];
    emitterShape = 'point';
    if (Array.isArray(pt.offset) && pt.offset.length >= 3) {
      locX = parseNumericExpr(pt.offset[0], 0);
      locY = parseNumericExpr(pt.offset[1], 1.5);
      locZ = parseNumericExpr(pt.offset[2], 0);
    }
    if (!presetDef && Array.isArray(pt.direction)) {
      const dx = parseNumericExpr(pt.direction[0], 0);
      const dy = parseNumericExpr(pt.direction[1], 1);
      const dz = parseNumericExpr(pt.direction[2], 0);
      if (Math.abs(dy) > 0.7 && Math.abs(dx) < 0.3 && Math.abs(dz) < 0.3) {
        motionPattern = 'beam';
      }
    }
  }

  // Emission
  const rateComp = comp['minecraft:emitter_rate_steady'] ?? {};
  const instantComp = comp['minecraft:emitter_rate_instant'] ?? {};
  const lifeComp = comp['minecraft:particle_lifetime_expression'] ?? {};
  const billboardComp = comp['minecraft:particle_appearance_billboard'] ?? {};

  const maxParticles = clamp(
    Math.round(parseNumericExpr(rateComp.max_particles ?? instantComp.num_particles, presetDef?.particleAmount ?? 100)),
    1,
    10000
  );
  const spawnRate = parseNumericExpr(rateComp.spawn_rate, 24);
  const particleLifetime = clamp(
    parseNumericExpr(lifeComp.max_lifetime, presetDef?.particleLifetime ?? 1.8),
    0.1,
    10000
  );

  let particleSize = presetDef?.particleSize ?? 0.25;
  let initialSize = 1;
  let endSize = 1;
  if (Array.isArray(billboardComp.size) && billboardComp.size.length >= 1) {
    const firstSize = billboardComp.size[0];
    if (typeof firstSize === 'string') {
      const lerpMatch = firstSize.match(/math\.lerp\(\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)\s*,/i);
      if (lerpMatch) {
        const s0 = Math.max(0, parseFloat(lerpMatch[1]) * 2);
        const s1 = Math.max(0, parseFloat(lerpMatch[2]) * 2);
        const refSize = Math.max(s0, s1, 0.1);
        particleSize = clamp(refSize, 0.1, 999);
        initialSize = Number((s0 / particleSize).toFixed(2));
        endSize = Number((s1 / particleSize).toFixed(2));
      } else {
        particleSize = clamp(parseNumericExpr(firstSize, 0.125) * 2, 0.1, 999);
      }
    } else {
      particleSize = clamp(parseNumericExpr(firstSize, 0.125) * 2, 0.1, 999);
    }
  }

  const loopComp = comp['minecraft:emitter_lifetime_looping'];
  const onceComp = comp['minecraft:emitter_lifetime_once'];
  const playbackMode = onceComp && !loopComp ? 'once' : 'loop';

  const spawnDelayFromLoop = loopComp ? parseNumericExpr(loopComp.sleep_time, 0) : 0;
  const computedSpawnSpeed = clamp(spawnRate / 12, 0.1, 60);

  // Speed & Motion
  const initSpeedRaw = comp['minecraft:particle_initial_speed'];
  const initialSpeed = clamp(
    Array.isArray(initSpeedRaw)
      ? Math.hypot(
          parseNumericExpr(initSpeedRaw[0], 0),
          parseNumericExpr(initSpeedRaw[1], 2),
          parseNumericExpr(initSpeedRaw[2], 0)
        )
      : parseNumericExpr(initSpeedRaw, presetDef?.initialSpeed ?? 2.5),
    0,
    25
  );

  const dynComp = comp['minecraft:particle_motion_dynamic'] ?? {};
  const gravity = Array.isArray(dynComp.linear_acceleration)
    ? clamp(parseNumericExpr(dynComp.linear_acceleration[1], presetDef?.gravity ?? 0), -20, 20)
    : presetDef?.gravity ?? 0;
  const drag = clamp(parseNumericExpr(dynComp.linear_drag_coefficient, presetDef?.drag ?? 0.4), 0, 10);
  const swirlSpeed = clamp(parseNumericExpr(dynComp.rotation_acceleration, presetDef?.swirlSpeed ?? 0), 0, 15);

  // Physics
  const colComp = comp['minecraft:particle_motion_collision'];
  const particlesCollide = Boolean(colComp && colComp.enabled !== false);
  const restitution = colComp ? clamp(parseNumericExpr(colComp.coefficient_of_restitution, 0), 0, 1) : 0.65;
  const boundingBox = particlesCollide && restitution > 0.01;
  const friction = colComp ? clamp(parseNumericExpr(colComp.collision_drag, 0.75) / 5, 0, 1) : 0.15;
  const killOnCollision = Boolean(colComp?.expire_on_contact);

  // Texture
  const blendMode: 'alpha' | 'add' = basicRender.material === 'particles_alpha' ? 'alpha' : 'add';
  const texPath = typeof basicRender.texture === 'string' ? basicRender.texture : '';
  const texLeaf = texPath.split('/').pop() || '';
  const tintParsed = parseColorFromTintComponent(comp['minecraft:particle_appearance_tinting']);
  const noTint = typeof meta.no_tint === 'boolean' ? meta.no_tint : tintParsed.noTint;

  const uv = billboardComp.uv ?? {};
  const texMode: ParticleProjectState['texture']['mode'] = uv.flipbook
    ? 'flipbook'
    : uv.uv_size && (uv.uv_size[0] !== 16 || uv.uv_size[1] !== 16) && uv.texture_width === 128
      ? 'spritesheet'
      : 'single';

  const builtinStatic = findBuiltinStaticMeta(texLeaf);
  const builtinFlipbook = findBuiltinFlipbookMeta(texLeaf);

  let importedFlipbook = { ...base.texture.flipbook };
  if (uv.flipbook && typeof uv.flipbook === 'object') {
    const fb = uv.flipbook;
    const tw = Math.max(1, parseNumericExpr(uv.texture_width, builtinFlipbook ? 16 : 128));
    const th = Math.max(1, parseNumericExpr(uv.texture_height, builtinFlipbook ? 16 * builtinFlipbook.rows : 128));
    const sw = Math.max(1, parseNumericExpr(Array.isArray(fb.size_UV) ? fb.size_UV[0] : 16, 16));
    const sh = Math.max(1, parseNumericExpr(Array.isArray(fb.size_UV) ? fb.size_UV[1] : 16, 16));
    const parsedCols = clamp(Math.round(tw / sw), 1, 16);
    const parsedRows = clamp(Math.round(th / sh), 1, 16);
    importedFlipbook = {
      presetId: builtinFlipbook ? builtinFlipbook.id : undefined,
      name: builtinFlipbook
        ? `${builtinFlipbook.label} (Built-in)`
        : texLeaf
          ? `${texLeaf} (Flipbook)`
          : base.texture.flipbook.name,
      dataUrl: null,
      columns: parsedCols,
      rows: parsedRows,
      fps: clamp(parseNumericExpr(fb.frames_per_second, builtinFlipbook?.defaultFps ?? 12), 1, 60),
      stretchToLifetime: typeof fb.stretch_to_lifetime === 'boolean' ? fb.stretch_to_lifetime : true,
      loop: typeof fb.loop === 'boolean' ? fb.loop : true,
    };
  }

  const hasInstantRate = Boolean(comp['minecraft:emitter_rate_instant']);
  const parsedBurstCount = clamp(
    Math.round(parseNumericExpr(instantComp.num_particles, base.emission.burstCount)),
    1,
    999
  );

  const emission = meta.emission_state
    ? { ...base.emission, ...meta.emission_state }
    : {
        spawnSpeed: computedSpawnSpeed,
        spawnDelay: clamp(spawnDelayFromLoop, 0, 60),
        particleLifetime,
        particleAmount: maxParticles,
        particleSize,
        initialSize,
        endSize,
        fadeIn: base.emission.fadeIn,
        fadeOut: base.emission.fadeOut,
        burst: hasInstantRate,
        burstCount: hasInstantRate ? parsedBurstCount : base.emission.burstCount,
        scatter: base.emission.scatter,
      };

  const speed = meta.speed_state
    ? { ...base.speed, ...meta.speed_state }
    : {
        ...base.speed,
        initialSpeed,
        drag,
        gravity,
        swirlSpeed,
      };

  const physics = meta.physics_state
    ? { ...base.physics, ...meta.physics_state }
    : {
        particlesCollide,
        boundingBox,
        ghostParticles: !particlesCollide && colComp ? false : base.physics.ghostParticles,
        entityBased: Boolean(meta.entity_based_collision),
        bounciness: restitution,
        friction,
      };

  const texture = meta.texture_state
    ? {
        ...base.texture,
        ...meta.texture_state,
        flipbook: { ...base.texture.flipbook, ...(meta.texture_state.flipbook ?? {}) },
        spritesheet: { ...base.texture.spritesheet, ...(meta.texture_state.spritesheet ?? {}) },
      }
    : {
        ...base.texture,
        mode: texMode,
        presetId: texLeaf || presetDef?.recommendedTextureId || 'soft_glow',
        textureName: builtinStatic
          ? `${builtinStatic.label} (Built-in)`
          : texLeaf
            ? `${texLeaf} (Imported)`
            : 'Imported Texture',
        customDataUrl: null,
        tintColor: tintParsed.tintColor,
        noTint,
        blendMode,
        flipbook: importedFlipbook,
      };

  const sound = meta.sound_state
    ? {
        ...base.sound,
        ...meta.sound_state,
        spawnSound: { ...base.sound.spawnSound, ...(meta.sound_state.spawnSound ?? {}) },
        collisionSound: { ...base.sound.collisionSound, ...(meta.sound_state.collisionSound ?? {}) },
      }
    : base.sound;

  // Events (prefer rich snapshot in meta.events_state if available, else inspect standard Snowstorm events)
  const resolveExternalParticleRef = (effectName: unknown, fallbackRef: EventImportRef): EventImportRef => {
    if (typeof effectName !== 'string' || !effectName.trim()) return { ...fallbackRef };
    const cleanId = effectName.trim();
    const matchedConfig = options?.library?.[cleanId];
    if (matchedConfig) {
      return {
        enabled: true,
        name: cleanId,
        sourceType: 'imported',
        importedIdentifier: cleanId,
        importedConfig: matchedConfig,
      };
    }
    const maybePreset = Object.values(PRESET_DEFINITIONS).find(
      (p) => `blockstorm:${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}` === cleanId
    );
    if (maybePreset) {
      return {
        enabled: true,
        name: maybePreset.name,
        sourceType: 'builtin',
        presetRef: maybePreset.name as FlowPresetName,
      };
    }
    return {
      enabled: true,
      name: cleanId,
      sourceType: 'imported',
      importedIdentifier: cleanId,
    };
  };

  let events: ParticleEventsConfig = base.events;
  if (meta.events_state) {
    events = normalizeEventsConfig(meta.events_state, base.events);
  } else {
    const ltEventsComp = comp['minecraft:particle_lifetime_events'] ?? {};
    let triggerProgress = base.events.atLifetime.triggerProgress;
    if (ltEventsComp.timeline && typeof ltEventsComp.timeline === 'object') {
      const firstTimeStr = Object.keys(ltEventsComp.timeline)[0];
      const firstTime = parseFloat(firstTimeStr);
      if (Number.isFinite(firstTime) && particleLifetime > 0) {
        triggerProgress = clamp(firstTime / particleLifetime, 0.1, 0.95);
      }
    }

    const onSpawn = ev.on_spawn ?? {};
    const onLifetime = ev.on_lifetime ?? {};
    const onDeath = ev.on_death ?? {};
    const onCollision = ev.on_collision ?? {};

    events = {
      atSpawn: {
        playSfx: onSpawn.sound_effect
          ? { enabled: true, name: String(onSpawn.sound_effect.event_name || 'Spawn SFX'), sourceType: 'builtin' }
          : { ...base.events.atSpawn.playSfx },
        spawnParticle: onSpawn.particle_effect
          ? resolveExternalParticleRef(onSpawn.particle_effect.effect, base.events.atSpawn.spawnParticle)
          : { ...base.events.atSpawn.spawnParticle },
      },
      atLifetime: {
        playSfx: onLifetime.sound_effect
          ? { enabled: true, name: String(onLifetime.sound_effect.event_name || 'Lifetime SFX'), sourceType: 'builtin' }
          : { ...base.events.atLifetime.playSfx },
        spawnParticle:
          onLifetime.particle_effect && onLifetime.particle_effect.type !== 'particle_with_velocity'
            ? resolveExternalParticleRef(onLifetime.particle_effect.effect, base.events.atLifetime.spawnParticle)
            : { ...base.events.atLifetime.spawnParticle },
        evolve:
          onLifetime.particle_effect && onLifetime.particle_effect.type === 'particle_with_velocity'
            ? resolveExternalParticleRef(onLifetime.particle_effect.effect, base.events.atLifetime.evolve)
            : { ...base.events.atLifetime.evolve },
        triggerProgress,
      },
      atDeath: {
        playSfx: onDeath.sound_effect
          ? { enabled: true, name: String(onDeath.sound_effect.event_name || 'Death SFX'), sourceType: 'builtin' }
          : { ...base.events.atDeath.playSfx },
        spawnParticle:
          onDeath.particle_effect && onDeath.particle_effect.type !== 'particle_with_velocity'
            ? resolveExternalParticleRef(onDeath.particle_effect.effect, base.events.atDeath.spawnParticle)
            : { ...base.events.atDeath.spawnParticle },
        evolve:
          onDeath.particle_effect && onDeath.particle_effect.type === 'particle_with_velocity'
            ? resolveExternalParticleRef(onDeath.particle_effect.effect, base.events.atDeath.evolve)
            : { ...base.events.atDeath.evolve },
      },
      atCollision: {
        playSfx: onCollision.sound_effect
          ? { enabled: true, name: String(onCollision.sound_effect.event_name || 'Collision SFX'), sourceType: 'builtin' }
          : { ...base.events.atCollision.playSfx },
        spawnParticle:
          onCollision.particle_effect && onCollision.particle_effect.type !== 'particle_with_velocity'
            ? resolveExternalParticleRef(onCollision.particle_effect.effect, base.events.atCollision.spawnParticle)
            : { ...base.events.atCollision.spawnParticle },
        evolve:
          onCollision.particle_effect && onCollision.particle_effect.type === 'particle_with_velocity'
            ? resolveExternalParticleRef(onCollision.particle_effect.effect, base.events.atCollision.evolve)
            : { ...base.events.atCollision.evolve },
      },
      advanced: {
        ...base.events.advanced,
        killOnCollision,
      },
    };
  }

  const advFlow: AdvancedFlowMode =
    typeof meta.advanced_flow === 'string' &&
    (ADVANCED_FLOW_MODES as readonly string[]).includes(meta.advanced_flow)
      ? (meta.advanced_flow as AdvancedFlowMode)
      : base.advancedFlowMode;

  const customDirs: CustomDirectionFlag[] = Array.isArray(meta.custom_directions)
    ? meta.custom_directions.filter((d: unknown) =>
        (CUSTOM_DIRECTION_FLAGS as readonly string[]).includes(String(d))
      )
    : [];

  const rotArr = Array.isArray(meta.emitter_rotation_deg) ? meta.emitter_rotation_deg : [0, 0, 0];

  const isIdentifierCustom =
    typeof meta.is_identifier_custom === 'boolean'
      ? meta.is_identifier_custom
      : flowPreset === 'Custom' ||
        identifier !== `blockstorm:${flowPreset.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

  return {
    ...base,
    identifier,
    isIdentifierCustom,
    flowPreset,
    emitterShape,
    emitterRadius,
    motionPattern,
    advancedFlowMode: advFlow,
    useCustomDirections:
      typeof meta.use_custom_directions === 'boolean'
        ? meta.use_custom_directions
        : customDirs.length > 0,
    customDirections: customDirs,
    customNoRepeat: Boolean(meta.custom_no_repeat),
    emission,
    speed,
    physics,
    events,
    location: {
      ...base.location,
      x: locX,
      y: locY,
      z: locZ,
      rotX: parseNumericExpr(rotArr[0], 0),
      rotY: parseNumericExpr(rotArr[1], 0),
      rotZ: parseNumericExpr(rotArr[2], 0),
      orbitAroundOrigin: Boolean(meta.orbit_around_origin),
      orbitRadius: clamp(parseNumericExpr(meta.orbit_radius, base.location.orbitRadius), 0.2, 12),
      orbitSpeed: clamp(parseNumericExpr(meta.orbit_speed, base.location.orbitSpeed), -15, 15),
      orbitStyle:
        typeof meta.orbit_style === 'string' &&
        (ORBIT_DIRECTION_STYLES as readonly string[]).includes(meta.orbit_style)
          ? (meta.orbit_style as OrbitDirectionStyle)
          : base.location.orbitStyle,
      orbitWave: Boolean(meta.orbit_wave),
    },
    playbackMode,
    viewMode: (meta.view_mode as ViewMode) || base.viewMode,
    blockEnvironment: (meta.block_environment as BlockEnvironment) || base.blockEnvironment,
    mobEntity: (meta.mob_entity as MobEntity) || base.mobEntity,
    texture,
    sound,
    minecraftTarget: (meta.target_loader as MinecraftTarget) || base.minecraftTarget,
  };
}
