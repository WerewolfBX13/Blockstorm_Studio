import { TextureSettings } from '../types/particle';
import {
  SandstormEventsConfig,
  SandstormProjectState,
  SandstormTriggerAction,
  SandstormTriggerNode,
} from '../types/sandstorm';
import {
  DEFAULT_SANDSTORM_ADVANCED_EVENTS,
  DEFAULT_SANDSTORM_COLLISION,
  DEFAULT_SANDSTORM_EMITTER,
  DEFAULT_SANDSTORM_FLUID,
  createDefaultSandstormTexture,
  createEmptySandstormEvents,
  findSandstormPreset,
} from './sandstormPresets';

export interface SandstormModJson {
  format_version: '1.1.0';
  type: 'blockstorm:sandstorm_particle';
  identifier: string;
  preset: string;
  particleMesh: SandstormProjectState['particleMesh'];
  origin: [number, number, number];
  emitter: SandstormProjectState['emitter'];
  fluid: SandstormProjectState['fluid'];
  collision: SandstormProjectState['collision'];
  events: SandstormEventsConfig;
  texture?: TextureSettings;
}

export function generateSandstormModJson(state: SandstormProjectState): SandstormModJson {
  return {
    format_version: '1.1.0',
    type: 'blockstorm:sandstorm_particle',
    identifier: state.identifier,
    preset: state.preset,
    particleMesh: state.particleMesh,
    origin: [...state.origin] as [number, number, number],
    emitter: {
      ...state.emitter,
      dimensions: [...state.emitter.dimensions] as [number, number, number],
      cageRotation: [...state.emitter.cageRotation] as [number, number, number],
      flowVelocity: [...state.emitter.flowVelocity] as [number, number, number],
      customMesh: state.emitter.customMesh
        ? {
            ...state.emitter.customMesh,
            directionLocked: Boolean(state.emitter.customMesh.directionLocked),
            activeSegmentIndex: state.emitter.customMesh.activeSegmentIndex,
            segments: state.emitter.customMesh.segments.map((s) => ({
              start: [...s.start] as [number, number, number],
              end: [...s.end] as [number, number, number],
              radius: s.radius,
              dimensions: s.dimensions
                ? ([...s.dimensions] as [number, number, number])
                : undefined,
              pinned: s.pinned !== false,
            })),
          }
        : undefined,
    },
    fluid: { ...state.fluid },
    collision: { ...state.collision },
    events: state.events,
    texture: state.particleMesh === 'sprite' ? state.texture : undefined,
  };
}

export function generateSandstormSnowstormJson(state: SandstormProjectState) {
  const e = state.emitter;
  const f = state.fluid;
  const startHalf = Number((e.initialSize * 0.5).toFixed(3));
  const endHalf = Number((e.endSize * 0.5).toFixed(3));
  const sizeExpr =
    Math.abs(startHalf - endHalf) < 0.001
      ? [startHalf, startHalf]
      : [
          `math.lerp(${startHalf}, ${endHalf}, v.particle_age / v.particle_lifetime)`,
          `math.lerp(${startHalf}, ${endHalf}, v.particle_age / v.particle_lifetime)`,
        ];

  const disableRot = e.disableParticleRotation !== false;
  const rotExpr = disableRot
    ? undefined
    : Math.abs(e.initialRotation - e.endRotation) < 0.5
      ? e.initialRotation
      : `math.lerp(${e.initialRotation}, ${e.endRotation}, v.particle_age / v.particle_lifetime)`;

  const isBurstOnly = e.burstEnabled && e.emissionRate <= 0;
  const collisionEnabled =
    state.collision.stopOnCollision &&
    state.collision.hitboxBehavior !== 'pass' &&
    state.collision.collideWith !== 'none';

  const components: Record<string, unknown> = {
    'minecraft:emitter_rate_steady': !isBurstOnly && e.emissionRate > 0
      ? {
          spawn_rate: e.emissionRate,
          max_particles: e.particleAmount,
        }
      : undefined,
    'minecraft:emitter_rate_instant': e.burstEnabled || e.emissionRate <= 0
      ? {
          num_particles: e.burstCount,
        }
      : undefined,
    'minecraft:emitter_lifetime_looping': {
      active_time: Math.max(0.5, e.lifetime),
    },
    'minecraft:particle_lifetime_expression': {
      max_lifetime: e.lifetime,
    },
    'minecraft:particle_initial_speed': e.disableAllMotion
      ? 0
      : Math.max(
          0.1,
          Number(Math.hypot(e.flowVelocity[0], e.flowVelocity[1], e.flowVelocity[2]).toFixed(2))
        ),
    'minecraft:particle_motion_dynamic': e.disableAllMotion
      ? undefined
      : {
          linear_acceleration: [e.turbulence * 0.4 + e.jitter * 0.5, e.gravity, e.swirl * 0.3],
          linear_drag_coefficient: e.drag,
        },
    'minecraft:particle_appearance_billboard': {
      size: sizeExpr,
      facing_camera_mode: 'rotate_xyz',
      uv: {
        texture_width: 16,
        texture_height: 16,
        uv: [0, 0],
        uv_size: [16, 16],
      },
    },
    'minecraft:particle_initial_spin': {
      rotation: disableRot ? 0 : e.initialRotation,
      rotation_rate: disableRot
        ? 0
        : Number(((e.endRotation - e.initialRotation) / Math.max(0.1, e.lifetime)).toFixed(2)),
    },
    'minecraft:particle_appearance_tinting': {
      color: {
        interpolant: 'v.particle_age / v.particle_lifetime',
        gradient: {
          '0.0': f.accentColor,
          '0.45': f.primaryColor,
          '1.0': f.secondaryColor,
        },
      },
    },
    'minecraft:particle_motion_collision': !collisionEnabled
      ? undefined
      : {
          collision_drag:
            state.collision.hitboxBehavior === 'splat_pool'
              ? 4.5
              : state.collision.hitboxBehavior === 'skip'
                ? 0.0
                : 0.8,
          coefficient_of_restitution:
            state.collision.hitboxBehavior === 'bounce' ? state.collision.bounceFactor : 0.0,
          collision_radius: Number((e.initialSize * 0.4).toFixed(2)),
          expire_on_contact: Boolean(state.events.advanced?.expireOnContact),
          ...(state.events.atCollision.some((n) => n.enabled)
            ? {
                events: state.events.atCollision
                  .map((n, idx) => ({ n, idx }))
                  .filter(({ n }) => n.enabled)
                  .map(({ n, idx }) => ({
                    event: `collision_${idx}_${n.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`,
                    min_speed: 0.01,
                  })),
              }
            : {}),
        },
    'minecraft:particle_custom_rotation_curve': rotExpr,
  };

  if (e.shape === 'box') {
    components['minecraft:emitter_shape_box'] = {
      half_dimensions: [
        Number((e.dimensions[0] * 0.5).toFixed(2)),
        Number((e.dimensions[1] * 0.5).toFixed(2)),
        Number((e.dimensions[2] * 0.5).toFixed(2)),
      ],
      direction: e.flowVelocity,
    };
  } else if (e.shape === 'ring' || e.shape === 'hexagram' || e.shape === 'star') {
    components['minecraft:emitter_shape_disc'] = {
      radius: Number((e.dimensions[0] * 0.5).toFixed(2)),
      plane_normal: [0, 1, 0],
      surface_only: true,
      direction: 'outwards',
    };
  } else {
    components['minecraft:emitter_shape_sphere'] = {
      radius: Number((Math.max(e.dimensions[0], e.dimensions[2]) * 0.5).toFixed(2)),
      direction: e.radialVelocity < 0 ? 'inwards' : 'outwards',
    };
  }

  const cleanComponents: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(components)) {
    if (v !== undefined) cleanComponents[k] = v;
  }

  const eventsObj: Record<string, unknown> = {};
  const collect = (list: SandstormTriggerNode[], prefix: string) => {
    list.forEach((n, idx) => {
      if (!n.enabled) return;
      const slug = n.name.toLowerCase().replace(/[^a-z0-9_]/g, '_');
      if (n.action === 'playSfx') {
        eventsObj[`${prefix}_${idx}_${slug}`] = {
          sound_effect: {
            event_name: `blockstorm.${n.sfxPreset || 'pop'}`,
          },
        };
      } else {
        eventsObj[`${prefix}_${idx}_${slug}`] = {
          particle_effect: {
            effect: `sandstorm:${slug}`,
            type: 'emitter_bound',
          },
        };
      }
    });
  };
  collect(state.events.atSpawn, 'spawn');
  collect(state.events.atLifetime, 'lifetime');
  collect(state.events.atCollision, 'collision');
  collect(state.events.atDeath, 'death');

  return {
    format_version: '1.10.0',
    particle_effect: {
      description: {
        identifier: state.identifier,
        basic_render_parameters: {
          material: state.particleMesh === 'sprite' && state.texture.blendMode === 'add'
            ? 'particles_add'
            : 'particles_blend',
          texture:
            state.particleMesh === 'sprite'
              ? `textures/particle/${state.texture.mode === 'flipbook' ? state.texture.flipbook.presetId || 'flame' : state.texture.presetId}`
              : 'textures/particle/particles',
        },
      },
      events: Object.keys(eventsObj).length > 0 ? eventsObj : undefined,
      components: cleanComponents,
    },
  };
}

function sanitizeTriggerNode(
  raw: unknown,
  fallbackIdx: number,
  defaultAction: SandstormTriggerAction = 'spawnParticle'
): SandstormTriggerNode | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : `Node_${fallbackIdx}`;
  const preset = typeof obj.preset === 'string' && obj.preset.trim() ? obj.preset : 'Sparkle';
  const action: SandstormTriggerAction =
    obj.action === 'playSfx' || obj.action === 'spawnParticle' || obj.action === 'evolve'
      ? obj.action
      : defaultAction;
  const offset = Array.isArray(obj.offsetPos) && obj.offsetPos.length === 3
    ? ([Number(obj.offsetPos[0]) || 0, Number(obj.offsetPos[1]) || 0, Number(obj.offsetPos[2]) || 0] as [number, number, number])
    : ([0, 0, 0] as [number, number, number]);

  const rawTrigger = obj.triggerPoint ?? obj.triggerFraction;

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : `ss-${name.toLowerCase()}-${fallbackIdx}`,
    name,
    action,
    preset,
    sfxPreset: typeof obj.sfxPreset === 'string' ? obj.sfxPreset : undefined,
    audioDataUrl: typeof obj.audioDataUrl === 'string' ? obj.audioDataUrl : undefined,
    sourceType:
      obj.sourceType === 'builtin' ||
      obj.sourceType === 'imported' ||
      obj.sourceType === 'particle' ||
      obj.sourceType === 'vfx'
        ? obj.sourceType
        : undefined,
    importedIdentifier:
      typeof obj.importedIdentifier === 'string' ? obj.importedIdentifier : undefined,
    importedConfig: obj.importedConfig,
    enabled: obj.enabled !== false,
    delaySec: typeof obj.delaySec === 'number' && Number.isFinite(obj.delaySec) ? obj.delaySec : 0,
    triggerPoint:
      typeof rawTrigger === 'number' && Number.isFinite(rawTrigger)
        ? Math.max(0, Math.min(1, rawTrigger))
        : undefined,
    offsetPos: offset,
    inheritedVelocity:
      typeof obj.inheritedVelocity === 'number' && Number.isFinite(obj.inheritedVelocity)
        ? obj.inheritedVelocity
        : 0.2,
    scaleMultiplier:
      typeof obj.scaleMultiplier === 'number' && Number.isFinite(obj.scaleMultiplier)
        ? obj.scaleMultiplier
        : 1,
    particleCount:
      typeof obj.particleCount === 'number' && Number.isFinite(obj.particleCount)
        ? Math.max(1, Math.round(obj.particleCount))
        : 20,
    primaryColor: typeof obj.primaryColor === 'string' ? obj.primaryColor : undefined,
    secondaryColor: typeof obj.secondaryColor === 'string' ? obj.secondaryColor : undefined,
    accentColor: typeof obj.accentColor === 'string' ? obj.accentColor : undefined,
    radialVelocity: typeof obj.radialVelocity === 'number' ? obj.radialVelocity : undefined,
    snapToGround: typeof obj.snapToGround === 'boolean' ? obj.snapToGround : undefined,
    children: obj.children ? sanitizeEvents(obj.children) : undefined,
  };
}

function sanitizeEvents(raw: unknown): SandstormEventsConfig {
  if (!raw || typeof raw !== 'object') return createEmptySandstormEvents();
  const obj = raw as Record<string, unknown>;
  const mapList = (v: unknown, defAction: SandstormTriggerAction = 'spawnParticle') =>
    Array.isArray(v)
      ? v
          .map((item, idx) => sanitizeTriggerNode(item, idx, defAction))
          .filter((x): x is SandstormTriggerNode => x !== null)
      : [];

  // Backward-compatible migration from legacy atLifetimeSpawn / atLifetimeEvolve
  const lifetimeCombined = [
    ...mapList(obj.atLifetime, 'spawnParticle'),
    ...mapList(obj.atLifetimeSpawn, 'spawnParticle'),
    ...mapList(obj.atLifetimeEvolve, 'evolve'),
  ];

  const rawAdv = obj.advanced && typeof obj.advanced === 'object'
    ? (obj.advanced as Record<string, unknown>)
    : {};

  return {
    atSpawn: mapList(obj.atSpawn, 'spawnParticle'),
    atLifetime: lifetimeCombined,
    atCollision: mapList(obj.atCollision, 'spawnParticle'),
    atDeath: mapList(obj.atDeath, 'spawnParticle'),
    advanced: {
      expireOnContact: Boolean(rawAdv.expireOnContact),
      triggerOnBounceCount:
        typeof rawAdv.triggerOnBounceCount === 'number' && Number.isFinite(rawAdv.triggerOnBounceCount)
          ? Math.max(0, Math.min(999, Math.round(rawAdv.triggerOnBounceCount)))
          : DEFAULT_SANDSTORM_ADVANCED_EVENTS.triggerOnBounceCount,
      spawnSource: rawAdv.spawnSource === 'particles' ? 'particles' : 'emitter',
    },
  };
}

function parseFiniteAxis(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const num = Number(value);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

export function parseSandstormModJson(rawText: string): SandstormProjectState {
  const parsed = JSON.parse(rawText) as Partial<SandstormModJson>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid Sandstorm JSON file.');
  }
  const presetDef = findSandstormPreset(typeof parsed.preset === 'string' ? parsed.preset : 'Beam');
  const identifier =
    typeof parsed.identifier === 'string' && parsed.identifier.trim()
      ? parsed.identifier.trim()
      : 'sandstorm:imported';

  return {
    identifier,
    isIdentifierCustom: true,
    activeTab: 'emitter',
    particleMesh: parsed.particleMesh === 'sprite' ? 'sprite' : 'metaball',
    texture: parsed.texture ? { ...createDefaultSandstormTexture(), ...parsed.texture } : createDefaultSandstormTexture(),
    preset: presetDef.name,
    category: 'All',
    emitter: {
      ...DEFAULT_SANDSTORM_EMITTER,
      ...(presetDef.emitter || {}),
      ...(parsed.emitter || {}),
    },
    fluid: {
      ...DEFAULT_SANDSTORM_FLUID,
      ...(presetDef.fluid || {}),
      ...(parsed.fluid || {}),
    },
    collision: {
      ...DEFAULT_SANDSTORM_COLLISION,
      ...(presetDef.collision || {}),
      ...(parsed.collision || {}),
      hitboxBehavior:
        (parsed.collision?.hitboxBehavior as string | undefined) === 'hollow'
          ? 'pass'
          : (parsed.collision?.hitboxBehavior ??
              presetDef.collision?.hitboxBehavior ??
              DEFAULT_SANDSTORM_COLLISION.hitboxBehavior),
    },
    events: parsed.events ? sanitizeEvents(parsed.events) : createEmptySandstormEvents(),
    origin:
      Array.isArray(parsed.origin) && parsed.origin.length === 3
        ? ([
            parseFiniteAxis(parsed.origin[0], 0),
            parseFiniteAxis(parsed.origin[1], 1.5),
            parseFiniteAxis(parsed.origin[2], 0),
          ] as [number, number, number])
        : [0, 1.5, 0],
    exportFormat: 'mod_json',
    showEmitterWireframe: true,
  };
}
