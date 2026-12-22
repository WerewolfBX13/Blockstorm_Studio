import { MinecraftTarget, ParticleProjectState } from '../types/particle';

export interface CompatibilityInfo {
  target: MinecraftTarget;
  label: string;
  requiresLibraryMod: boolean;
  summary: string;
  recommendedMods: string[];
  exportFormatNotes: string;
}

export const MINECRAFT_TARGETS: Record<MinecraftTarget, CompatibilityInfo> = {
  bedrock: {
    target: 'bedrock',
    label: 'Minecraft Bedrock (Native)',
    requiresLibraryMod: false,
    summary:
      'No library mod required. Minecraft Bedrock Edition natively reads Snowstorm .particle.json files inside a standard Resource Pack.',
    recommendedMods: ['Vanilla Resource Pack (particles/*.json + textures/particle/*.png)'],
    exportFormatNotes: 'Exports standard format_version 1.10.0 Snowstorm JSON ready for Blockbench and Bedrock.',
  },
  neoforge_1_21_1: {
    target: 'neoforge_1_21_1',
    label: 'NeoForge 1.21.1',
    requiresLibraryMod: true,
    summary:
      'Vanilla Java Edition does not natively parse Bedrock .particle.json files. You need a Bedrock/Snowstorm particle library mod or custom JSON loader.',
    recommendedMods: ['Photon (Snowstorm/Bedrock Particle Studio)', 'GeckoLib / AzureLib (entity-bound)', 'Snowstorm / Bedrock Particle Engine'],
    exportFormatNotes: 'Exports Snowstorm 1.10.0 JSON with metadata hints for Java NeoForge particle loaders.',
  },
  neoforge_1_20_1: {
    target: 'neoforge_1_20_1',
    label: 'NeoForge 1.20.1',
    requiresLibraryMod: true,
    summary:
      'Requires a Java particle library mod (or custom mod code) that interprets Snowstorm .particle.json definitions at runtime.',
    recommendedMods: ['Photon', 'GeckoLib', 'Custom ParticleLoader via ResourceManager'],
    exportFormatNotes: 'Exports Snowstorm 1.10.0 JSON compatible with Blockbench and Java Bedrock-particle ports.',
  },
  fabric_1_21_1: {
    target: 'fabric_1_21_1',
    label: 'Fabric 1.21.1',
    requiresLibraryMod: true,
    summary:
      'Fabric requires a particle library mod to render Snowstorm .particle.json files directly, or a custom ParticleFactory reading the exported parameters.',
    recommendedMods: ['Photon (Fabric)', 'Particler / Snowstorm-Fabric', 'GeckoLib (Fabric)'],
    exportFormatNotes: 'Exports Snowstorm 1.10.0 JSON with Blockbench-compatible Molang curves and event hooks.',
  },
  fabric_1_20_1: {
    target: 'fabric_1_20_1',
    label: 'Fabric 1.20.1',
    requiresLibraryMod: true,
    summary:
      'Needs a particle library mod on Fabric 1.20.1 because vanilla Java uses code-registered ParticleType classes rather than Bedrock JSON.',
    recommendedMods: ['Photon (Fabric)', 'GeckoLib', 'Effekseer / Custom JSON Particle Engine'],
    exportFormatNotes: 'Exports Snowstorm 1.10.0 JSON ready for import into Blockbench or Fabric particle engines.',
  },
  forge_1_21_1: {
    target: 'forge_1_21_1',
    label: 'Forge 1.21.1',
    requiresLibraryMod: true,
    summary:
      'Forge 1.21.1 requires a Bedrock-particle library mod (such as Photon or a custom mod parser) to load .particle.json in-game.',
    recommendedMods: ['Photon', 'GeckoLib', 'Blockbuster / Snowstorm port'],
    exportFormatNotes: 'Exports Snowstorm 1.10.0 JSON with collision, events, and flipbook blocks intact.',
  },
  forge_1_20_1: {
    target: 'forge_1_20_1',
    label: 'Forge 1.20.1',
    requiresLibraryMod: true,
    summary:
      'Forge 1.20.1 needs a library mod to interpret Snowstorm JSON at runtime, or you can read these JSON fields inside your own mod ParticleProvider.',
    recommendedMods: ['Photon', 'Blockbuster / McHorse Particle Engine', 'GeckoLib'],
    exportFormatNotes: 'Exports Snowstorm 1.10.0 JSON with standardized components.',
  },
  forge_1_19_2: {
    target: 'forge_1_19_2',
    label: 'Forge 1.19.2',
    requiresLibraryMod: true,
    summary:
      'Forge 1.19.2 requires a particle library mod to play Snowstorm .particle.json directly, otherwise particles must be coded as Java Particle classes.',
    recommendedMods: ['Photon (1.19.2)', 'GeckoLib', 'Custom ParticleFactory'],
    exportFormatNotes: 'Exports Snowstorm 1.10.0 JSON with compatible curves and material keys.',
  },
};

function hexToRgbaArray(hex: string, alpha = 1): [number, number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [1, 1, 1, alpha];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Math.round(r * 1000) / 1000,
    Math.round(g * 1000) / 1000,
    Math.round(b * 1000) / 1000,
    alpha,
  ];
}

function buildDirectionVector(state: ParticleProjectState): [string, string, string] {
  if (state.useCustomDirections && state.customDirections.length > 0) {
    let dx = 0;
    let dy = 0;
    let dz = 0;
    for (const dir of state.customDirections) {
      switch (dir) {
        case 'Left':
          dx -= 1;
          break;
        case 'Right':
          dx += 1;
          break;
        case 'Up':
          dy += 1;
          break;
        case 'Down':
          dy -= 1;
          break;
        case 'Front':
          dz += 1;
          break;
        case 'Back':
          dz -= 1;
          break;
        case 'Right Up':
          dx += 0.7;
          dy += 0.7;
          break;
        case 'Left Up':
          dx -= 0.7;
          dy += 0.7;
          break;
        case 'Right Down':
          dx += 0.7;
          dy -= 0.7;
          break;
        case 'Left Down':
          dx -= 0.7;
          dy -= 0.7;
          break;
        case 'Front Up':
          dz += 0.7;
          dy += 0.7;
          break;
        case 'Front Down':
          dz += 0.7;
          dy -= 0.7;
          break;
        case 'Back Up':
          dz -= 0.7;
          dy += 0.7;
          break;
        case 'Back Down':
          dz -= 0.7;
          dy -= 0.7;
          break;
        case 'Front Right':
          dz += 0.7;
          dx += 0.7;
          break;
        case 'Front Left':
          dz += 0.7;
          dx -= 0.7;
          break;
        case 'Back Right':
          dz -= 0.7;
          dx += 0.7;
          break;
        case 'Back Left':
          dz -= 0.7;
          dx -= 0.7;
          break;
        case 'Facing Direction':
          dz += 1;
          break;
        case 'Opposite Direction':
          dy += 0.5;
          break;
      }
    }
    return [
      `${dx.toFixed(2)} + math.random(-0.25, 0.25)`,
      `${dy.toFixed(2)} + math.random(-0.25, 0.25)`,
      `${dz.toFixed(2)} + math.random(-0.25, 0.25)`,
    ];
  }

  if (state.flowPreset === 'Custom') {
    switch (state.advancedFlowMode) {
      case 'Up & Down (Z)':
        return ['0', 'math.random(-1, 1)', '0'];
      case 'Left & Right (X)':
        return ['math.random(-1, 1)', '0', '0'];
      case 'Forwards':
        return ['0', '0', '1'];
      case 'Backwards':
        return ['0', '0', '-1'];
      case 'Forwards & Backwards':
        return ['0', '0', 'math.random(-1, 1)'];
      case '4-Axis (XYZ)':
        return ['math.random(-1, 1)', 'math.random(-1, 1)', '0'];
      case 'Reverse 4-Axis (XYZ)':
        return ['math.random(-1, 1) * 0.7071', 'math.random(-1, 1) * 0.7071', '0'];
      case 'Dynamic Absolute (26 Directions)':
      case 'Dynamic Cardinal (12 Directions)':
      case 'Dynamic Default (XYZ)':
      case 'All Directions (XYZ)':
      case 'Scatter':
        return ['math.random(-1, 1)', 'math.random(-1, 1)', 'math.random(-1, 1)'];
    }
  }

  switch (state.motionPattern) {
    case 'beam':
    case 'bounce_beam':
    case 'railgun':
    case 'bullet':
      return ['0', '1', '0'];
    case 'smoke':
    case 'fireplace_smoke':
    case 'gas':
    case 'fire_columns':
      return ['math.random(-0.2, 0.2)', '1', 'math.random(-0.2, 0.2)'];
    case 'outside_inside':
    case 'gravity_pull':
    case 'kamehameha_charge':
    case 'suckle':
      return ['inwards', 'inwards', 'inwards'];
    default:
      return ['outwards', 'outwards', 'outwards'];
  }
}

export function generateSnowstormJson(state: ParticleProjectState): Record<string, unknown> {
  const safeId = state.identifier.trim() || 'blockstorm:custom_particle';
  const activeTexLeaf =
    state.texture.mode === 'flipbook' &&
    !state.texture.flipbook.dataUrl &&
    state.texture.flipbook.presetId
      ? state.texture.flipbook.presetId
      : state.texture.presetId || 'particle';
  const texturePath = `textures/particle/${activeTexLeaf}`;

  const material = state.texture.blendMode === 'add' ? 'particles_add' : 'particles_alpha';

  const fbCols = Math.max(1, state.texture.flipbook.columns);
  const fbRows = Math.max(1, state.texture.flipbook.rows);
  const isVerticalStrip = fbCols === 1 && fbRows > 1;
  const fbTexW = isVerticalStrip ? 16 : 128;
  const fbTexH = isVerticalStrip ? 16 * fbRows : 128;
  const fbCellW = Math.round(fbTexW / fbCols);
  const fbCellH = Math.round(fbTexH / fbRows);
  const fbStepUv: [number, number] = isVerticalStrip ? [0, fbCellH] : [fbCellW, 0];

  const uvBlock: Record<string, unknown> =
    state.texture.mode === 'flipbook'
      ? {
          texture_width: fbTexW,
          texture_height: fbTexH,
          flipbook: {
            base_UV: [0, 0],
            size_UV: [fbCellW, fbCellH],
            step_UV: fbStepUv,
            frames_per_second: state.texture.flipbook.fps,
            max_frame: fbCols * fbRows,
            stretch_to_lifetime: state.texture.flipbook.stretchToLifetime,
            loop: state.texture.flipbook.loop,
          },
        }
      : state.texture.mode === 'spritesheet'
        ? {
            texture_width: 128,
            texture_height: 128,
            uv: [
              (state.texture.spritesheet.frameIndex % Math.max(1, state.texture.spritesheet.columns)) *
                Math.round(128 / Math.max(1, state.texture.spritesheet.columns)),
              Math.floor(
                state.texture.spritesheet.frameIndex / Math.max(1, state.texture.spritesheet.columns)
              ) * Math.round(128 / Math.max(1, state.texture.spritesheet.rows)),
            ],
            uv_size: [
              Math.round(128 / Math.max(1, state.texture.spritesheet.columns)),
              Math.round(128 / Math.max(1, state.texture.spritesheet.rows)),
            ],
          }
        : {
            texture_width: 16,
            texture_height: 16,
            uv: [0, 0],
            uv_size: [16, 16],
          };

  const emitterShapeComponent: Record<string, unknown> = (() => {
    const dir = buildDirectionVector(state);
    const directionValue =
      dir[0] === 'outwards' || dir[0] === 'inwards' ? dir[0] : dir;

    if (state.emitterShape === 'sphere') {
      return {
        'minecraft:emitter_shape_sphere': {
          offset: [state.location.x, state.location.y, state.location.z],
          radius: state.emitterRadius,
          surface_only: state.flowPreset === 'Outside Inside',
          direction: directionValue,
        },
      };
    }
    if (state.emitterShape === 'torus' || state.emitterShape === 'ring') {
      return {
        'minecraft:emitter_shape_disc': {
          offset: [state.location.x, state.location.y, state.location.z],
          radius: state.emitterRadius,
          plane_normal: 'y',
          surface_only: true,
          direction: directionValue,
        },
      };
    }
    if (state.emitterShape === 'box') {
      return {
        'minecraft:emitter_shape_box': {
          offset: [state.location.x, state.location.y, state.location.z],
          half_dimensions: [state.emitterRadius, state.emitterRadius * 0.5, state.emitterRadius],
          direction: directionValue,
        },
      };
    }
    return {
      'minecraft:emitter_shape_point': {
        offset: [state.location.x, state.location.y, state.location.z],
        direction: directionValue,
      },
    };
  })();

  const ratePerSecond =
    state.emission.spawnDelay > 0
      ? Number((1 / Math.max(0.05, state.emission.spawnDelay)).toFixed(2))
      : Number((state.emission.spawnSpeed * 12).toFixed(2));

  const emitterLifetimeComponent =
    state.playbackMode === 'loop'
      ? {
          'minecraft:emitter_lifetime_looping': {
            active_time: Math.max(1, state.emission.particleLifetime),
            sleep_time: state.emission.spawnDelay,
          },
        }
      : {
          'minecraft:emitter_lifetime_once': {
            active_time: Math.max(0.2, state.emission.particleLifetime),
          },
        };

  const resolveEventEffectId = (item: {
    name: string;
    sourceType: 'builtin' | 'imported';
    importedIdentifier?: string;
    importedConfig?: ParticleProjectState;
  }) => {
    if (item.sourceType === 'imported') {
      const id = item.importedIdentifier || item.importedConfig?.identifier;
      if (id && id.trim()) return id.trim();
    }
    return `blockstorm:${item.name.toLowerCase().replace(/\s+/g, '_')}`;
  };

  const eventsBlock: Record<string, unknown> = {};
  const lifetimeEvents: Record<string, unknown> = {};

  if (state.events.atSpawn.playSfx.enabled || state.events.atSpawn.spawnParticle.enabled) {
    eventsBlock['on_spawn'] = {
      ...(state.events.atSpawn.playSfx.enabled
        ? { sound_effect: { event_name: `blockstorm.${state.events.atSpawn.playSfx.name.toLowerCase().replace(/\s+/g, '_')}` } }
        : {}),
      ...(state.events.atSpawn.spawnParticle.enabled
        ? { particle_effect: { effect: resolveEventEffectId(state.events.atSpawn.spawnParticle), type: 'emitter' } }
        : {}),
    };
  }

  if (
    state.events.atLifetime.playSfx.enabled ||
    state.events.atLifetime.spawnParticle.enabled ||
    state.events.atLifetime.evolve.enabled
  ) {
    const ltParticleRef = state.events.atLifetime.evolve.enabled
      ? state.events.atLifetime.evolve
      : state.events.atLifetime.spawnParticle;
    eventsBlock['on_lifetime'] = {
      ...(state.events.atLifetime.playSfx.enabled
        ? {
            sound_effect: {
              event_name: `blockstorm.${state.events.atLifetime.playSfx.name.toLowerCase().replace(/\s+/g, '_')}`,
            },
          }
        : {}),
      ...(state.events.atLifetime.spawnParticle.enabled || state.events.atLifetime.evolve.enabled
        ? {
            particle_effect: {
              effect: resolveEventEffectId(ltParticleRef),
              type: state.events.atLifetime.evolve.enabled ? 'particle_with_velocity' : 'emitter',
            },
          }
        : {}),
    };
    const triggerTime = Number(
      (state.emission.particleLifetime * state.events.atLifetime.triggerProgress).toFixed(2)
    );
    lifetimeEvents['timeline'] = {
      [String(triggerTime)]: 'on_lifetime',
    };
  }

  if (
    state.events.atDeath.playSfx.enabled ||
    state.events.atDeath.spawnParticle.enabled ||
    state.events.atDeath.evolve.enabled
  ) {
    const deathParticleRef = state.events.atDeath.evolve.enabled
      ? state.events.atDeath.evolve
      : state.events.atDeath.spawnParticle;
    eventsBlock['on_death'] = {
      ...(state.events.atDeath.playSfx.enabled
        ? { sound_effect: { event_name: `blockstorm.${state.events.atDeath.playSfx.name.toLowerCase().replace(/\s+/g, '_')}` } }
        : {}),
      ...(state.events.atDeath.spawnParticle.enabled || state.events.atDeath.evolve.enabled
        ? {
            particle_effect: {
              effect: resolveEventEffectId(deathParticleRef),
              type: state.events.atDeath.evolve.enabled ? 'particle_with_velocity' : 'emitter',
            },
          }
        : {}),
    };
    lifetimeEvents['expiration_event'] = 'on_death';
  }

  if (
    state.events.atCollision.playSfx.enabled ||
    state.events.atCollision.spawnParticle.enabled ||
    state.events.atCollision.evolve.enabled ||
    state.sound.collisionSound.enabled
  ) {
    const colParticleRef = state.events.atCollision.evolve.enabled
      ? state.events.atCollision.evolve
      : state.events.atCollision.spawnParticle;
    eventsBlock['on_collision'] = {
      ...(state.events.atCollision.playSfx.enabled || state.sound.collisionSound.enabled
        ? {
            sound_effect: {
              event_name: `blockstorm.${(
                state.events.atCollision.playSfx.enabled
                  ? state.events.atCollision.playSfx.name
                  : state.sound.collisionSound.name
              )
                .toLowerCase()
                .replace(/\s+/g, '_')}`,
            },
          }
        : {}),
      ...(state.events.atCollision.spawnParticle.enabled || state.events.atCollision.evolve.enabled
        ? {
            particle_effect: {
              effect: resolveEventEffectId(colParticleRef),
              type: state.events.atCollision.evolve.enabled ? 'particle_with_velocity' : 'emitter',
            },
          }
        : {}),
    };
  }

  const fadeInNorm = Math.min(
    0.45,
    state.emission.fadeIn / Math.max(0.1, state.emission.particleLifetime)
  );
  const fadeOutNorm = Math.max(
    0.55,
    1 - state.emission.fadeOut / Math.max(0.1, state.emission.particleLifetime)
  );

  const initialSizeMul = state.emission.initialSize ?? 1;
  const endSizeMul = state.emission.endSize ?? 1;
  const startHalfSize = Number((state.emission.particleSize * 0.5 * initialSizeMul).toFixed(4));
  const endHalfSize = Number((state.emission.particleSize * 0.5 * endSizeMul).toFixed(4));
  const billboardSize: [number | string, number | string] =
    Math.abs(startHalfSize - endHalfSize) < 0.0001
      ? [startHalfSize, startHalfSize]
      : [
          `math.lerp(${startHalfSize}, ${endHalfSize}, v.particle_age / v.particle_lifetime)`,
          `math.lerp(${startHalfSize}, ${endHalfSize}, v.particle_age / v.particle_lifetime)`,
        ];

  const components: Record<string, unknown> = {
    ...(state.emission.burst
      ? {
          'minecraft:emitter_rate_instant': {
            num_particles: state.emission.burstCount,
          },
        }
      : {
          'minecraft:emitter_rate_steady': {
            spawn_rate: ratePerSecond,
            max_particles: state.emission.particleAmount,
          },
        }),
    ...emitterLifetimeComponent,
    ...emitterShapeComponent,
    'minecraft:particle_lifetime_expression': {
      max_lifetime: state.emission.particleLifetime,
    },
    'minecraft:particle_initial_speed': state.speed.initialSpeed,
    'minecraft:particle_motion_dynamic': {
      linear_acceleration: [0, state.speed.gravity, 0],
      linear_drag_coefficient: state.speed.drag,
      rotation_acceleration: state.speed.swirlSpeed,
    },
    'minecraft:particle_appearance_billboard': {
      size: billboardSize,
      facing_camera_mode: 'rotate_xyz',
      uv: uvBlock,
    },
    ...(state.texture.noTint
      ? {
          'minecraft:particle_appearance_tinting': {
            color: {
              interpolant: 'v.particle_age / v.particle_lifetime',
              gradient: {
                '0.0': [1, 1, 1, fadeInNorm > 0.02 ? 0.0 : 1.0],
                [fadeInNorm.toFixed(2)]: [1, 1, 1, 1.0],
                [fadeOutNorm.toFixed(2)]: [1, 1, 1, 1.0],
                '1.0': [1, 1, 1, 0.0],
              },
            },
          },
        }
      : {
          'minecraft:particle_appearance_tinting': {
            color: {
              interpolant: 'v.particle_age / v.particle_lifetime',
              gradient: {
                '0.0': hexToRgbaArray(state.texture.tintColor, fadeInNorm > 0.02 ? 0.0 : 1.0),
                [fadeInNorm.toFixed(2)]: hexToRgbaArray(state.texture.tintColor, 1.0),
                [fadeOutNorm.toFixed(2)]: hexToRgbaArray(state.texture.tintColor, 1.0),
                '1.0': hexToRgbaArray(state.texture.tintColor, 0.0),
              },
            },
          },
        }),
  };

  if (state.physics.particlesCollide && !state.physics.ghostParticles) {
    components['minecraft:particle_motion_collision'] = {
      enabled: true,
      collision_radius: Math.max(0.05, state.emission.particleSize * 0.35),
      coefficient_of_restitution: state.physics.boundingBox ? state.physics.bounciness : 0.0,
      collision_drag: state.physics.friction * 5,
      expire_on_contact: state.events.advanced.killOnCollision,
      ...(eventsBlock['on_collision'] ? { events: [{ event: 'on_collision' }] } : {}),
    };
  }

  if (Object.keys(lifetimeEvents).length > 0) {
    components['minecraft:particle_lifetime_events'] = lifetimeEvents;
  }

  if (eventsBlock['on_spawn']) {
    components['minecraft:emitter_lifetime_events'] = {
      creation_event: 'on_spawn',
    };
  }

  return {
    format_version: '1.10.0',
    particle_effect: {
      description: {
        identifier: safeId,
        basic_render_parameters: {
          material,
          texture: texturePath,
        },
      },
      ...(Object.keys(eventsBlock).length > 0 ? { events: eventsBlock } : {}),
      components,
    },
    // Non-destructive Blockstorm metadata for intuitive re-import & Java loader target hints
    'x-blockstorm-meta': {
      target_loader: state.minecraftTarget,
      preset: state.flowPreset,
      is_identifier_custom: Boolean(state.isIdentifierCustom),
      entity_based_collision: state.physics.entityBased,
      emitter_rotation_deg: [state.location.rotX, state.location.rotY, state.location.rotZ],
      orbit_around_origin: state.location.orbitAroundOrigin,
      orbit_radius: state.location.orbitRadius,
      orbit_speed: state.location.orbitSpeed,
      orbit_style: state.location.orbitStyle,
      orbit_wave: state.location.orbitWave,
      advanced_flow: state.advancedFlowMode,
      use_custom_directions: state.useCustomDirections,
      custom_directions: state.useCustomDirections ? state.customDirections : [],
      custom_no_repeat: state.customNoRepeat,
      no_tint: state.texture.noTint,
      view_mode: state.viewMode,
      block_environment: state.blockEnvironment,
      mob_entity: state.mobEntity,
      emission_state: state.emission,
      speed_state: state.speed,
      physics_state: state.physics,
      texture_state: state.texture,
      sound_state: state.sound,
      events_state: state.events,
    },
  };
}
