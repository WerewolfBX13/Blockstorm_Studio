import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProjectState, PRESET_DEFINITIONS } from './presets';
import {
  applyAdvancedFlow,
  applyPreset,
  moveLocator4Axis,
  moveLocator6Axis,
  moveLocatorCornerAxis,
  renameParticleIdentifier,
  setUseCustomDirections,
  toggleCustomDirection,
  toggleCustomNoRepeat,
  toggleNoTint,
  updateEmissionSetting,
  updatePhysicsRule,
  updateSpeedSetting,
} from './stateRules';
import { generateSnowstormJson, MINECRAFT_TARGETS } from './snowstormExport';
import { parseSnowstormJson } from './snowstormImport';
import {
  DYNAMIC_ABSOLUTE_26_DIRECTIONS,
  DYNAMIC_CARDINAL_12_DIRECTIONS,
  createHollowCubeColliders,
  getCollidersForState,
  ParticleSimulationEngine,
} from './particleKinematics';
import { FLOW_PRESETS } from '../types/particle';
import { BUILTIN_FLIPBOOK_TEXTURES, BUILTIN_STATIC_TEXTURES } from '../types/builtinTextures';

test('all 43 flow presets are defined and apply cleanly', () => {
  assert.equal(FLOW_PRESETS.length, 43);
  let state = createInitialProjectState();
  for (const preset of FLOW_PRESETS) {
    assert.ok(PRESET_DEFINITIONS[preset], `Missing preset ${preset}`);
    state = applyPreset(state, preset);
    assert.equal(state.flowPreset, preset);
  }
});

test('Fire Columns spawns 5 upward columns and Suckle pulls particles inward to core', () => {
  const fcState = applyPreset(createInitialProjectState(), 'Fire Columns');
  assert.equal(fcState.motionPattern, 'fire_columns');
  const fcEngine = new ParticleSimulationEngine();
  fcEngine.step(0.5, fcState, {});
  assert.ok(fcEngine.particles.length > 0, 'Fire Columns should spawn particles');
  assert.ok(fcEngine.particles.every((p) => p.vy > 0), 'Fire Columns particles should rise upward');

  const suckState = applyPreset(createInitialProjectState(), 'Suckle');
  assert.equal(suckState.motionPattern, 'suckle');
  const suckEngine = new ParticleSimulationEngine();
  suckEngine.step(0.05, suckState, {});
  assert.ok(suckEngine.particles.length > 0, 'Suckle should spawn perimeter particles');
  const initialAvgR =
    suckEngine.particles.reduce((acc, p) => acc + Math.hypot(p.x, p.y, p.z), 0) /
    suckEngine.particles.length;
  for (let s = 0; s < 10; s++) {
    suckEngine.step(0.03, { ...suckState, emission: { ...suckState.emission, particleAmount: suckEngine.particles.length } }, {});
  }
  const afterAvgR =
    suckEngine.particles.reduce((acc, p) => acc + Math.hypot(p.x, p.y, p.z), 0) /
    Math.max(1, suckEngine.particles.length);
  assert.ok(afterAvgR < initialAvgR, `Suckle should draw particles inward (${afterAvgR} < ${initialAvgR})`);
});

test('Dynamic Absolute (26 Directions) and Dynamic Cardinal (12 Directions) sets are complete', () => {
  assert.equal(DYNAMIC_ABSOLUTE_26_DIRECTIONS.length, 26);
  assert.equal(DYNAMIC_CARDINAL_12_DIRECTIONS.length, 12);

  // Each vector should have unit or near-unit length
  for (const [x, y, z] of DYNAMIC_ABSOLUTE_26_DIRECTIONS) {
    const len = Math.hypot(x, y, z);
    assert.ok(Math.abs(len - 1.0) < 0.05, `Vector [${x},${y},${z}] length ${len} not unit`);
  }
});

test('selecting Advanced Particle Flow overrides chosen preset to Custom', () => {
  let state = createInitialProjectState();
  state = applyPreset(state, 'Sphere');
  assert.equal(state.flowPreset, 'Sphere');

  state = applyAdvancedFlow(state, 'Dynamic Absolute (26 Directions)');
  assert.equal(state.flowPreset, 'Custom');
  assert.equal(state.advancedFlowMode, 'Dynamic Absolute (26 Directions)');
  assert.equal(state.useCustomDirections, false);

  state = applyAdvancedFlow(state, 'Dynamic Cardinal (12 Directions)');
  assert.equal(state.advancedFlowMode, 'Dynamic Cardinal (12 Directions)');
});

test('toggling Custom Directions includes Front and Back and sets Custom', () => {
  let state = createInitialProjectState();
  state = applyAdvancedFlow(state, '4-Axis (XYZ)');
  assert.equal(state.useCustomDirections, false);

  state = toggleCustomDirection(state, 'Front');
  assert.equal(state.useCustomDirections, true);
  assert.equal(state.flowPreset, 'Custom');
  assert.ok(state.customDirections.includes('Front'));

  state = toggleCustomDirection(state, 'Back');
  assert.ok(state.customDirections.includes('Back'));

  state = toggleCustomNoRepeat(state);
  assert.equal(state.customNoRepeat, true);
});

test('physics coupling rules enforce Bounding Box, Ghost Particles, and Entity Based constraints', () => {
  let state = createInitialProjectState();

  // Bounding Box auto-checks Particles Collide
  state = updatePhysicsRule(state, 'boundingBox', true);
  assert.equal(state.physics.boundingBox, true);
  assert.equal(state.physics.particlesCollide, true);
  assert.equal(state.physics.ghostParticles, false);

  // Ghost Particles auto-disables Particles Collide and Bounding Box
  state = updatePhysicsRule(state, 'ghostParticles', true);
  assert.equal(state.physics.ghostParticles, true);
  assert.equal(state.physics.particlesCollide, false);
  assert.equal(state.physics.boundingBox, false);
  assert.equal(state.physics.entityBased, false);

  // Entity Based auto-enables Particles Collide and disables Ghost Particles
  state = updatePhysicsRule(state, 'entityBased', true);
  assert.equal(state.physics.entityBased, true);
  assert.equal(state.physics.particlesCollide, true);
  assert.equal(state.physics.ghostParticles, false);
});

test('location 6-axis and corner-axis moves update locator coordinates accurately', () => {
  let state = createInitialProjectState();
  state = { ...state, location: { ...state.location, x: 0, y: 1, z: 0, step4Axis: 0.5, stepCornerAxis: 2 } };

  state = moveLocator6Axis(state, 'Right');
  state = moveLocator6Axis(state, 'Up');
  assert.equal(state.location.x, 0.5);
  assert.equal(state.location.y, 1.5);

  state = moveLocator6Axis(state, 'Forward');
  assert.equal(state.location.z, 0.5);

  state = moveLocator6Axis(state, 'Backward');
  assert.equal(state.location.z, 0);

  state = moveLocatorCornerAxis(state, 'Left Down');
  assert.equal(state.location.x, -1.5);
  assert.equal(state.location.y, -0.5);
});

test('emission settings clamp strictly within specification bounds', () => {
  let state = createInitialProjectState();
  state = updateEmissionSetting(state, 'spawnSpeed', 999);
  assert.equal(state.emission.spawnSpeed, 60);
  state = updateEmissionSetting(state, 'particleSize', 5);
  assert.equal(state.emission.particleSize, 1);
  state = updateEmissionSetting(state, 'particleAmount', 1500);
  assert.equal(state.emission.particleAmount, 1000);
  state = updateEmissionSetting(state, 'particleLifetime', 0.01);
  assert.equal(state.emission.particleLifetime, 0.1);
});

test('Dynamic Absolute never repeats consecutive direction vectors', () => {
  let state = createInitialProjectState();
  state = applyAdvancedFlow(state, 'Dynamic Absolute (26 Directions)');
  state = { ...state, speed: { ...state.speed, initialSpeed: 4, speedVariance: 0 } };

  const engine = new ParticleSimulationEngine();
  engine.reset(42);

  let prevDir = '';
  for (let i = 0; i < 30; i++) {
    const p = engine.spawnOne(state);
    assert.ok(p);
    const len = Math.hypot(p.vx, p.vy, p.vz) || 1;
    const key = `${(p.vx / len).toFixed(2)},${(p.vy / len).toFixed(2)},${(p.vz / len).toFixed(2)}`;
    assert.notEqual(key, prevDir, `Repeated consecutive direction at index ${i}: ${key}`);
    prevDir = key;
  }
});

test('hollow 4x4x4 cube colliders create 6 enclosing slabs for internal bouncing', () => {
  const colliders4 = createHollowCubeColliders(4);
  assert.equal(colliders4.length, 6);

  let state = createInitialProjectState();
  state = { ...state, blockEnvironment: 'hollow_4x4', mobEntity: 'warden' };
  const { blocks, entities } = getCollidersForState(state);
  assert.equal(blocks.length, 6);
  assert.equal(entities.length, 1);
  assert.equal(entities[0].maxY, 3.5); // Warden height 3.5
});

test('No Tint toggle preserves natural texture colors in export and simulation', () => {
  let state = createInitialProjectState();
  assert.equal(state.texture.noTint, false);

  state = toggleNoTint(state);
  assert.equal(state.texture.noTint, true);

  const json = generateSnowstormJson(state) as Record<string, any>;
  const tintComponent = json.particle_effect.components['minecraft:particle_appearance_tinting'];
  assert.ok(tintComponent, 'Appearance tinting still provides alpha gradient');
  // Gradient RGB should be pure white [1, 1, 1] so natural texture colors pass through unaltered
  const grad = tintComponent.color.gradient;
  assert.deepEqual(grad['1.0'].slice(0, 3), [1, 1, 1]);
  assert.equal(json['x-blockstorm-meta'].no_tint, true);
});

test('Snowstorm JSON export produces valid 1.10.0 structure and compatibility info', () => {
  let state = createInitialProjectState();
  state = updatePhysicsRule(state, 'boundingBox', true);
  state = {
    ...state,
    events: {
      ...state.events,
      atDeath: {
        ...state.events.atDeath,
        playSfx: { ...state.events.atDeath.playSfx, enabled: true },
      },
    },
  };

  const json = generateSnowstormJson(state) as Record<string, any>;
  assert.equal(json.format_version, '1.10.0');
  assert.ok(json.particle_effect.description.identifier);
  assert.ok(json.particle_effect.components['minecraft:particle_motion_collision']);
  assert.ok(json.particle_effect.events.on_death);
  assert.equal(MINECRAFT_TARGETS.bedrock.requiresLibraryMod, false);
  assert.equal(MINECRAFT_TARGETS.neoforge_1_21_1.requiresLibraryMod, true);
});

test('Events preview: atDeath spawnParticle spawns 3D child particles at death point', () => {
  let state = createInitialProjectState();
  state = {
    ...state,
    emission: { ...state.emission, particleAmount: 1, particleLifetime: 0.2 },
    events: {
      ...state.events,
      atDeath: {
        ...state.events.atDeath,
        spawnParticle: { enabled: true, name: 'Sparkle Burst', sourceType: 'builtin', presetRef: 'Sparkle Burst' },
      },
    },
  };

  const engine = new ParticleSimulationEngine();
  engine.reset(1);
  const p = engine.spawnOne(state);
  assert.ok(p);
  assert.equal(engine.particles.length, 1);

  let deathFired = false;
  // Step multiple frames past lifetime (0.2s, clampedDt is max 0.05s)
  for (let i = 0; i < 10; i++) {
    engine.step(0.04, state, {
      onDeath: () => {
        deathFired = true;
      },
    });
  }

  assert.ok(deathFired, 'onDeath callback fired');
  // Child particles should have spawned at death!
  assert.ok(engine.particles.length > 0, 'Child particles spawned into simulation at death');
  assert.ok(engine.particles.some((child) => child.isChild), 'Child particles marked with isChild: true');
});

test('Events preview: atCollision spawnParticle spawns 3D child burst on impact', () => {
  let state = createInitialProjectState();
  state = {
    ...state,
    physics: { ...state.physics, particlesCollide: true, boundingBox: false },
    events: {
      ...state.events,
      atCollision: {
        ...state.events.atCollision,
        spawnParticle: { enabled: true, name: 'Grind Sparkle', sourceType: 'builtin', presetRef: 'Grind Sparkle' },
      },
    },
    location: { ...state.location, x: 0, y: 0.2, z: 0 },
    speed: { ...state.speed, initialSpeed: 5, gravity: -15 },
  };

  const engine = new ParticleSimulationEngine();
  engine.reset(2);
  const p = engine.spawnOne(state);
  assert.ok(p);

  let collisionFired = false;
  for (let i = 0; i < 20; i++) {
    engine.step(0.02, state, {
      onCollision: () => {
        collisionFired = true;
      },
    });
  }

  assert.ok(collisionFired, 'Collision callback triggered');
  assert.ok(engine.particles.some((child) => child.isChild), 'Collision child burst particles spawned into 3D view');
});

test('renameParticleIdentifier sets custom identifier and survives preset switches', () => {
  let state = createInitialProjectState();
  state = renameParticleIdentifier(state, 'my_fire_geyser');
  assert.equal(state.identifier, 'blockstorm:my_fire_geyser');
  assert.equal(state.isIdentifierCustom, true);

  state = applyPreset(state, 'Geyser');
  assert.equal(state.flowPreset, 'Geyser');
  assert.equal(state.identifier, 'blockstorm:my_fire_geyser');

  // Explicit namespace is preserved
  state = renameParticleIdentifier(state, 'custommod:laser_beam');
  assert.equal(state.identifier, 'custommod:laser_beam');
});

test('unchecking Custom Directions, choosing Advanced Flow, or applying preset resets customDirections', () => {
  let state = createInitialProjectState();
  state = toggleCustomDirection(state, 'Front');
  state = toggleCustomDirection(state, 'Left Up');
  assert.equal(state.useCustomDirections, true);
  assert.ok(state.customDirections.length >= 2);

  // Unchecking Custom Directions clears array
  state = setUseCustomDirections(state, false);
  assert.equal(state.useCustomDirections, false);
  assert.deepEqual(state.customDirections, []);

  // Re-check then override via Advanced Flow -> clears array
  state = toggleCustomDirection(state, 'Back');
  assert.equal(state.customDirections.length, 1);
  state = applyAdvancedFlow(state, 'Forwards & Backwards');
  assert.equal(state.useCustomDirections, false);
  assert.deepEqual(state.customDirections, []);

  // Re-check then apply Preset -> clears array
  state = toggleCustomDirection(state, 'Up');
  state = applyPreset(state, 'Railgun');
  assert.equal(state.useCustomDirections, false);
  assert.deepEqual(state.customDirections, []);
});

test('new Advanced Particle Flow modes (Forwards, Backwards, Forwards & Backwards, Reverse 4-Axis) emit expected vectors', () => {
  const engine = new ParticleSimulationEngine();

  let state = createInitialProjectState();
  state = { ...state, speed: { ...state.speed, initialSpeed: 5, speedVariance: 0 } };

  state = applyAdvancedFlow(state, 'Forwards');
  engine.reset(10);
  const fwd = engine.spawnOne(state)!;
  assert.ok(fwd.vz > 4.9 && Math.abs(fwd.vx) < 0.01 && Math.abs(fwd.vy) < 0.01);

  state = applyAdvancedFlow(state, 'Backwards');
  engine.reset(10);
  const bwd = engine.spawnOne(state)!;
  assert.ok(bwd.vz < -4.9 && Math.abs(bwd.vx) < 0.01 && Math.abs(bwd.vy) < 0.01);

  state = applyAdvancedFlow(state, 'Forwards & Backwards');
  engine.reset(10);
  for (let i = 0; i < 12; i++) {
    const p = engine.spawnOne(state)!;
    assert.ok(Math.abs(Math.abs(p.vz) - 5) < 0.01);
    assert.ok(Math.abs(p.vx) < 0.01 && Math.abs(p.vy) < 0.01);
  }

  state = applyAdvancedFlow(state, 'Reverse 4-Axis (XYZ)');
  engine.reset(10);
  for (let i = 0; i < 12; i++) {
    const p = engine.spawnOne(state)!;
    assert.ok(Math.abs(Math.abs(p.vx) - 5 * 0.7071) < 0.05);
    assert.ok(Math.abs(Math.abs(p.vy) - 5 * 0.7071) < 0.05);
  }
});

test('Snowstorm save and import round-trip preserves custom params, textures, and standard JSON values', () => {
  // 1. Standard external Snowstorm JSON without x-blockstorm-meta
  const externalJson = {
    format_version: '1.10.0',
    particle_effect: {
      description: {
        identifier: 'external:plasma_ring',
        basic_render_parameters: {
          material: 'particles_alpha',
          texture: 'textures/particle/flame',
        },
      },
      components: {
        'minecraft:emitter_rate_steady': { spawn_rate: 48, max_particles: 75 },
        'minecraft:emitter_lifetime_once': { active_time: 1.5 },
        'minecraft:emitter_shape_sphere': { offset: [1, 3, -2], radius: 2.2 },
        'minecraft:particle_lifetime_expression': { max_lifetime: 4.5 },
        'minecraft:particle_initial_speed': 9.2,
        'minecraft:particle_motion_dynamic': {
          linear_acceleration: [0, -6.5, 0],
          linear_drag_coefficient: 1.2,
          rotation_acceleration: 3.4,
        },
        'minecraft:particle_motion_collision': {
          enabled: true,
          coefficient_of_restitution: 0.8,
          collision_drag: 1.5,
          expire_on_contact: true,
        },
      },
    },
  };

  const importedExternal = parseSnowstormJson(externalJson);
  assert.equal(importedExternal.identifier, 'external:plasma_ring');
  assert.equal(importedExternal.flowPreset, 'Custom'); // Never auto-labeled to a preset!
  assert.equal(importedExternal.emission.particleAmount, 75);
  assert.equal(importedExternal.emission.particleLifetime, 4.5);
  assert.equal(importedExternal.speed.initialSpeed, 9.2);
  assert.equal(importedExternal.speed.gravity, -6.5);
  assert.equal(importedExternal.physics.particlesCollide, true);
  assert.equal(importedExternal.physics.boundingBox, true);
  assert.equal(importedExternal.events.advanced.killOnCollision, true);
  assert.equal(importedExternal.texture.blendMode, 'alpha');

  // 2. Round-trip with custom texture & renamed identifier
  let customState = createInitialProjectState();
  customState = renameParticleIdentifier(customState, 'custom:my_spark');
  customState = {
    ...customState,
    texture: {
      ...customState.texture,
      customDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      textureName: 'custom_spark.png',
      noTint: true,
    },
  };
  const exported = generateSnowstormJson(customState);
  const reimported = parseSnowstormJson(exported);
  assert.equal(reimported.identifier, 'custom:my_spark');
  assert.equal(reimported.texture.customDataUrl, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(reimported.texture.noTint, true);
});

test('Events preview: At Lifetime supports Spawn Particle & Evolve and exports to on_lifetime', () => {
  let state = createInitialProjectState();
  state = {
    ...state,
    emission: { ...state.emission, particleAmount: 1, particleLifetime: 0.4 },
    events: {
      ...state.events,
      atLifetime: {
        ...state.events.atLifetime,
        triggerProgress: 0.5,
        spawnParticle: { enabled: true, name: 'Sparkles', sourceType: 'builtin', presetRef: 'Sparkles' },
        evolve: { enabled: true, name: 'Smoke', sourceType: 'builtin', presetRef: 'Smoke' },
      },
    },
  };

  const json = generateSnowstormJson(state) as Record<string, any>;
  assert.ok(json.particle_effect.events.on_lifetime.particle_effect);
  assert.ok(json.particle_effect.components['minecraft:particle_lifetime_events'].timeline);

  const engine = new ParticleSimulationEngine();
  engine.reset(5);
  const p = engine.spawnOne(state)!;
  assert.equal(p.depth, 0);

  let lifetimeFired = false;
  for (let i = 0; i < 8; i++) {
    engine.step(0.03, state, {
      onLifetime: () => {
        lifetimeFired = true;
      },
    });
  }

  assert.ok(lifetimeFired);
  assert.ok(engine.particles.length > 1, 'At Lifetime spawned child particles');
  assert.equal(p.depth, 1, 'Root particle evolved to depth 1');
});

test('Multi-depth recursive .particle.json stacking executes real parameters and isolates custom textures', () => {
  // Particle B (depth 2) - yellow sparks, built-in pixel_spark texture
  const particleB = parseSnowstormJson({
    format_version: '1.10.0',
    particle_effect: {
      description: {
        identifier: 'chain:stage_b_sparks',
        basic_render_parameters: { material: 'particles_add', texture: 'textures/particle/pixel_spark' },
      },
      components: {
        'minecraft:particle_lifetime_expression': { max_lifetime: 1.5 },
        'minecraft:particle_initial_speed': 3.5,
        'minecraft:particle_appearance_tinting': { color: [1, 0.9, 0.1, 1] },
      },
    },
  });

  // Particle A (depth 1) - collides and spawns Particle B, uses its own custom texture
  let particleA = applyPreset(createInitialProjectState(), 'Bounce Beam');
  particleA = renameParticleIdentifier(particleA, 'chain:stage_a_drop');
  particleA = {
    ...particleA,
    location: { ...particleA.location, x: 0, y: 0.15, z: 0 },
    speed: { ...particleA.speed, initialSpeed: 4, gravity: -18 },
    physics: { ...particleA.physics, particlesCollide: true, boundingBox: false },
    texture: {
      ...particleA.texture,
      customDataUrl: 'data:image/png;base64,STAGE_A_CUSTOM',
      tintColor: '#22d3ee',
    },
    events: {
      ...particleA.events,
      advanced: { ...particleA.events.advanced, killOnCollision: true },
      atCollision: {
        ...particleA.events.atCollision,
        spawnParticle: {
          enabled: true,
          name: particleB.identifier,
          sourceType: 'imported',
          importedIdentifier: particleB.identifier,
          importedConfig: particleB,
        },
      },
    },
  };

  // Root Particle (depth 0) - custom texture ROOT_CUSTOM, spawns Particle A on collision
  let root = applyPreset(createInitialProjectState(), 'Geyser');
  root = {
    ...root,
    location: { ...root.location, x: 0, y: 0.15, z: 0 },
    speed: { ...root.speed, initialSpeed: 5, gravity: -20 },
    physics: { ...root.physics, particlesCollide: true, boundingBox: false },
    texture: {
      ...root.texture,
      customDataUrl: 'data:image/png;base64,ROOT_CUSTOM',
    },
    events: {
      ...root.events,
      advanced: { ...root.events.advanced, killOnCollision: true },
      atCollision: {
        ...root.events.atCollision,
        spawnParticle: {
          enabled: true,
          name: particleA.identifier,
          sourceType: 'imported',
          importedIdentifier: particleA.identifier,
          importedConfig: particleA,
        },
      },
    },
  };

  const engine = new ParticleSimulationEngine();
  engine.reset(9);
  const rootP = engine.spawnOne(root)!;
  // Force downward velocity for deterministic collision with ground slab y <= 0
  rootP.vy = -6;

  const seenDepths = new Set<number>();
  let stageASampleTexture: string | null | undefined;
  let stageBSampleTexture: string | null | undefined;
  let stageBPresetId: string | undefined;

  for (let i = 0; i < 25; i++) {
    engine.step(0.03, root);
    for (const pt of engine.particles) {
      seenDepths.add(pt.depth);
      if (pt.depth === 1 && !stageASampleTexture) {
        stageASampleTexture = pt.config.texture.customDataUrl;
      }
      if (pt.depth === 2 && !stageBPresetId) {
        stageBSampleTexture = pt.config.texture.customDataUrl;
        stageBPresetId = pt.config.texture.presetId;
      }
    }
  }

  assert.ok(seenDepths.has(1), 'Depth 1 (Particle A) spawned from root collision');
  assert.ok(seenDepths.has(2), 'Depth 2 (Particle B) spawned from Particle A collision');

  // Verify root custom texture was NOT overwritten or lost on root or children
  assert.equal(root.texture.customDataUrl, 'data:image/png;base64,ROOT_CUSTOM');
  assert.equal(stageASampleTexture, 'data:image/png;base64,STAGE_A_CUSTOM');
  assert.equal(stageBSampleTexture, null);
  assert.equal(stageBPresetId, 'pixel_spark');
});

test('Built-in 16x16 static and vertical flipbook PNG assets catalog, export, and import cleanly', () => {
  const staticPngs = BUILTIN_STATIC_TEXTURES.filter((t) => t.hasAssetPng);
  const flipbookPngs = BUILTIN_FLIPBOOK_TEXTURES.filter((t) => t.hasAssetPng);
  assert.equal(staticPngs.length, 8);
  assert.equal(flipbookPngs.length, 17);

  let state = createInitialProjectState();
  state = {
    ...state,
    texture: {
      ...state.texture,
      mode: 'flipbook',
      flipbook: {
        ...state.texture.flipbook,
        presetId: 'bubble_pop',
        name: 'Bubble Pop (Built-in)',
        dataUrl: null,
        columns: 1,
        rows: 6,
        fps: 12,
      },
    },
  };

  const exported = generateSnowstormJson(state) as any;
  assert.equal(
    exported.particle_effect.description.basic_render_parameters.texture,
    'textures/particle/bubble_pop'
  );
  const uv = exported.particle_effect.components['minecraft:particle_appearance_billboard'].uv;
  assert.equal(uv.texture_width, 16);
  assert.equal(uv.texture_height, 96);
  assert.deepEqual(uv.flipbook.size_UV, [16, 16]);
  assert.deepEqual(uv.flipbook.step_UV, [0, 16]);
  assert.equal(uv.flipbook.max_frame, 6);

  // External JSON without x-blockstorm-meta referencing built-in light_glow 8-frame vertical flipbook
  const externalJson = {
    format_version: '1.10.0',
    particle_effect: {
      description: {
        identifier: 'test:light_glow_fx',
        basic_render_parameters: {
          material: 'particles_add',
          texture: 'textures/particle/light_glow',
        },
      },
      components: {
        'minecraft:particle_appearance_billboard': {
          size: [0.2, 0.2],
          uv: {
            texture_width: 16,
            texture_height: 128,
            flipbook: {
              base_UV: [0, 0],
              size_UV: [16, 16],
              step_UV: [0, 16],
              frames_per_second: 14,
              max_frame: 8,
              stretch_to_lifetime: true,
              loop: true,
            },
          },
        },
      },
    },
  };

  const parsed = parseSnowstormJson(externalJson);
  assert.equal(parsed.texture.mode, 'flipbook');
  assert.equal(parsed.texture.flipbook.presetId, 'light_glow');
  assert.equal(parsed.texture.flipbook.columns, 1);
  assert.equal(parsed.texture.flipbook.rows, 8);
  assert.equal(parsed.texture.flipbook.fps, 14);
});

test('Orbit Around Origin revolves emitter origin and preserves parameters in Snowstorm JSON round-trip', () => {
  let state = createInitialProjectState();
  state = {
    ...state,
    location: {
      ...state.location,
      x: 0,
      y: 1.5,
      z: 0,
      orbitAroundOrigin: true,
      orbitRadius: 3.0,
      orbitSpeed: Math.PI, // half turn per second
    },
    emission: { ...state.emission, particleAmount: 200, spawnSpeed: 20 },
  };

  const engine = new ParticleSimulationEngine();
  engine.reset(11);
  const startOrigin = engine.getEffectiveOrigin(state);
  assert.ok(Math.abs(startOrigin.x - 3.0) < 1e-4);
  assert.ok(Math.abs(startOrigin.z) < 1e-4);

  // Step 0.5 seconds (quarter turn -> ~90 deg -> x ~ 0, z ~ 3.0)
  for (let i = 0; i < 10; i++) {
    engine.step(0.05, state);
  }
  const quarterOrigin = engine.getEffectiveOrigin(state);
  assert.ok(Math.abs(quarterOrigin.x) < 0.25, `Expected x near 0, got ${quarterOrigin.x}`);
  assert.ok(quarterOrigin.z > 2.75, `Expected z near 3.0, got ${quarterOrigin.z}`);
  assert.equal(quarterOrigin.y, 1.5);

  const spawned = engine.spawnOne(state);
  assert.ok(spawned, 'Expected spawned particle');
  const distFromCenter = Math.hypot(spawned.originX, spawned.originZ);
  assert.ok(Math.abs(distFromCenter - 3.0) < 0.05);

  const exported = generateSnowstormJson(state);
  const reimported = parseSnowstormJson(exported);
  assert.equal(reimported.location.orbitAroundOrigin, true);
  assert.equal(reimported.location.orbitRadius, 3.0);
  assert.ok(Math.abs(reimported.location.orbitSpeed - Math.PI) < 0.01);
  assert.equal(reimported.location.orbitStyle, 'circular_horizontal');
  assert.equal(reimported.location.orbitWave, false);
});

test('Orbit Directions (X Orbit, Cross, Square, Triangular Prism, Vertical, Wave Orbit) compute expected paths and persist in JSON', () => {
  let state = createInitialProjectState();
  state = {
    ...state,
    location: {
      ...state.location,
      x: 0,
      y: 1.5,
      z: 0,
      orbitAroundOrigin: true,
      orbitRadius: 2.0,
      orbitSpeed: 4.0,
      orbitStyle: 'triangular_prism',
      orbitWave: true,
    },
  };

  const engine = new ParticleSimulationEngine();
  engine.reset(21);

  const visitedY = new Set<number>();
  for (const style of [
    'circular_horizontal',
    'circular_vertical',
    'x_orbit',
    'cross_orbit',
    'square_orbit',
    'triangular_prism',
  ] as const) {
    const s = { ...state, location: { ...state.location, orbitStyle: style, orbitWave: false } };
    engine.reset(5);
    let maxSpanY = 0;
    let maxSpanX = 0;
    for (let i = 0; i < 20; i++) {
      engine.step(0.08, s);
      const o = engine.getEffectiveOrigin(s);
      maxSpanY = Math.max(maxSpanY, Math.abs(o.y - 1.5));
      maxSpanX = Math.max(maxSpanX, Math.abs(o.x));
      if (style === 'triangular_prism') visitedY.add(Math.round(o.y * 10));
    }
    assert.ok(maxSpanX > 0.5, `Expected horizontal span for ${style}`);
    if (style === 'circular_vertical' || style === 'triangular_prism') {
      assert.ok(maxSpanY > 0.5, `Expected vertical 3D span for ${style}`);
    } else {
      assert.ok(maxSpanY < 1e-4, `Expected flat horizontal plane for ${style}`);
    }
  }
  assert.ok(visitedY.size >= 4, 'Triangular prism should traverse 3D height across base & apex');

  // Wave Orbit adds subtle Y waving even to horizontal circular orbit
  const waveState = {
    ...state,
    location: { ...state.location, orbitStyle: 'circular_horizontal' as const, orbitWave: true },
  };
  engine.reset(7);
  let waveMaxY = 0;
  for (let i = 0; i < 20; i++) {
    engine.step(0.08, waveState);
    waveMaxY = Math.max(waveMaxY, Math.abs(engine.getEffectiveOrigin(waveState).y - 1.5));
  }
  assert.ok(waveMaxY > 0.05, 'Wave Orbit should introduce vertical waving motion');

  // Snowstorm JSON round-trip preserves orbitStyle & orbitWave
  const exported = generateSnowstormJson(state);
  const reimported = parseSnowstormJson(exported);
  assert.equal(reimported.location.orbitStyle, 'triangular_prism');
  assert.equal(reimported.location.orbitWave, true);
});

test('Vanilla Jitter, Scatter, Burst (+Count) simulation behavior, Unlock Parameters clamping, and JSON round-trip', () => {
  const base = createInitialProjectState();

  // 1. Unlock Parameters enforces normal bounds when false, unlocks up to 999 / -999 when true
  const clampedBurst = updateEmissionSetting(base, 'burstCount', 350, false);
  assert.equal(clampedBurst.emission.burstCount, 200);
  const unlockedBurst = updateEmissionSetting(base, 'burstCount', 350, true);
  assert.equal(unlockedBurst.emission.burstCount, 350);

  const clampedScatter = updateEmissionSetting(base, 'scatter', 45, false);
  assert.equal(clampedScatter.emission.scatter, 10);
  const unlockedScatter = updateEmissionSetting(base, 'scatter', 45, true);
  assert.equal(unlockedScatter.emission.scatter, 45);

  const clampedJitter = updateSpeedSetting(base, 'jitter', 50, false);
  assert.equal(clampedJitter.speed.jitter, 10);
  const unlockedJitter = updateSpeedSetting(base, 'jitter', 50, true);
  assert.equal(unlockedJitter.speed.jitter, 50);

  const clampedNegGravity = updateSpeedSetting(base, 'gravity', -250, false);
  assert.equal(clampedNegGravity.speed.gravity, -20);
  const unlockedNegGravity = updateSpeedSetting(base, 'gravity', -250, true);
  assert.equal(unlockedNegGravity.speed.gravity, -250);

  // 2. Scatter disperses spawn positions outward around emitter origin
  const scatterState = {
    ...applyPreset(base, 'Static'),
    emitterShape: 'point' as const,
    emitterRadius: 0,
    emission: { ...base.emission, scatter: 4.5, particleAmount: 200 },
  };
  const scatterEngine = new ParticleSimulationEngine();
  scatterEngine.reset(42);
  let maxOffset = 0;
  for (let i = 0; i < 20; i++) {
    const p = scatterEngine.spawnOne(scatterState)!;
    const dist = Math.hypot(p.x - p.originX, p.y - p.originY, p.z - p.originZ);
    maxOffset = Math.max(maxOffset, dist);
  }
  assert.ok(maxOffset > 1.5, `Expected scatter radius dispersion > 1.5, got ${maxOffset}`);

  // 3. Jitter perturbs velocities chaotically across steps
  const calmState = {
    ...applyPreset(base, 'Static'),
    speed: { ...base.speed, initialSpeed: 0, speedVariance: 0, gravity: 0, drag: 0, swirlSpeed: 0, jitter: 0 },
  };
  const jitterState = {
    ...calmState,
    speed: { ...calmState.speed, jitter: 5 },
  };
  const calmEngine = new ParticleSimulationEngine();
  const jitterEngine = new ParticleSimulationEngine();
  calmEngine.reset(77);
  jitterEngine.reset(77);
  const calmP = calmEngine.spawnOne(calmState)!;
  const jitterP = jitterEngine.spawnOne(jitterState)!;
  calmP.vx = calmP.vy = calmP.vz = 0;
  jitterP.vx = jitterP.vy = jitterP.vz = 0;
  for (let i = 0; i < 6; i++) {
    calmEngine.step(0.03, calmState);
    jitterEngine.step(0.03, jitterState);
  }
  const calmSpeed = Math.hypot(calmP.vx, calmP.vy, calmP.vz);
  const jitterSpeed = Math.hypot(jitterP.vx, jitterP.vy, jitterP.vz);
  assert.ok(calmSpeed < 0.01);
  assert.ok(jitterSpeed > 0.5, `Expected jitter velocity perturbation > 0.5, got ${jitterSpeed}`);

  // 4. Burst (+Count) spawns burstCount particles simultaneously and fires once in once mode
  const burstState = {
    ...applyPreset(base, 'Sparkle Burst'),
    playbackMode: 'once' as const,
    emission: {
      ...base.emission,
      burst: true,
      burstCount: 24,
      particleAmount: 100,
      particleLifetime: 3,
      spawnDelay: 1.0,
    },
  };
  const burstEngine = new ParticleSimulationEngine();
  burstEngine.reset(99);
  burstEngine.step(0.02, burstState);
  assert.equal(burstEngine.particles.length, 24, 'Expected simultaneous burst of 24 particles');
  for (let i = 0; i < 10; i++) {
    burstEngine.step(0.05, burstState);
  }
  assert.equal(burstEngine.particles.length, 24, 'Once mode should not emit additional bursts');

  // 5. Snowstorm JSON round-trip & external emitter_rate_instant parsing
  const exported = generateSnowstormJson({
    ...burstState,
    emission: { ...burstState.emission, scatter: 2.5 },
    speed: { ...burstState.speed, jitter: 3.25 },
  }) as Record<string, any>;
  assert.ok(exported.particle_effect.components['minecraft:emitter_rate_instant']);
  assert.equal(exported.particle_effect.components['minecraft:emitter_rate_instant'].num_particles, 24);

  const reimported = parseSnowstormJson(exported);
  assert.equal(reimported.emission.burst, true);
  assert.equal(reimported.emission.burstCount, 24);
  assert.equal(reimported.emission.scatter, 2.5);
  assert.equal(reimported.speed.jitter, 3.25);

  const externalInstant = parseSnowstormJson({
    format_version: '1.10.0',
    particle_effect: {
      description: {
        identifier: 'test:instant_burst',
        basic_render_parameters: { material: 'particles_add', texture: 'textures/particle/sparkle' },
      },
      components: {
        'minecraft:emitter_rate_instant': { num_particles: 48 },
        'minecraft:emitter_lifetime_once': { active_time: 1.0 },
      },
    },
  });
  assert.equal(externalInstant.emission.burst, true);
  assert.equal(externalInstant.emission.burstCount, 48);
});

test('Particle Amount unlocks up to 10000 and Initial/End Size interpolates across particle lifetime', () => {
  const base = createInitialProjectState();

  // 1. Particle Amount clamps at 1000 when locked, unlocks up to 10000 when unlocked
  const lockedAmt = updateEmissionSetting(base, 'particleAmount', 3500, false);
  assert.equal(lockedAmt.emission.particleAmount, 1000);
  const unlockedAmt = updateEmissionSetting(base, 'particleAmount', 3500, true);
  assert.equal(unlockedAmt.emission.particleAmount, 3500);
  const cappedUnlockedAmt = updateEmissionSetting(base, 'particleAmount', 25000, true);
  assert.equal(cappedUnlockedAmt.emission.particleAmount, 10000);

  // 2. Initial Size and End Size clamp cleanly and unlock up to 999
  assert.equal(updateEmissionSetting(base, 'initialSize', 5, false).emission.initialSize, 3);
  assert.equal(updateEmissionSetting(base, 'initialSize', 5, true).emission.initialSize, 5);
  assert.equal(updateEmissionSetting(base, 'endSize', -1, false).emission.endSize, 0);
  assert.equal(updateEmissionSetting(base, 'endSize', 12, true).emission.endSize, 12);

  // 3. Simulation interpolates particle size linearly from particleSize * initialSize to particleSize * endSize
  const sizeState = {
    ...applyPreset(base, 'Static'),
    emission: {
      ...base.emission,
      particleAmount: 20,
      particleLifetime: 1.0,
      particleSize: 0.5,
      initialSize: 0.4,
      endSize: 2.0,
    },
  };
  const engine = new ParticleSimulationEngine();
  engine.reset(55);
  const p = engine.spawnOne(sizeState)!;
  p.lifetime = 1.0; // Fix lifetime deterministically
  assert.ok(Math.abs(p.size - 0.2) < 1e-4, `Expected initial size 0.2, got ${p.size}`);

  // Step halfway (0.5s across 0.05s clamped steps)
  for (let i = 0; i < 10; i++) {
    engine.step(0.05, sizeState);
  }
  // At progress ~0.5: multiplier ~ (0.4 + 2.0) / 2 = 1.2 -> size ~ 0.6
  assert.ok(Math.abs(p.size - 0.6) < 0.05, `Expected mid-life size ~0.6, got ${p.size}`);

  // Step near end (0.95s)
  for (let i = 0; i < 9; i++) {
    engine.step(0.05, sizeState);
  }
  assert.ok(p.size > 0.9, `Expected near-end size > 0.9, got ${p.size}`);

  // 4. Snowstorm JSON export & import round-trip + external math.lerp size curve parsing
  const unlockedExport = generateSnowstormJson({
    ...sizeState,
    emission: { ...sizeState.emission, particleAmount: 4200, burst: false },
  }) as Record<string, any>;
  assert.equal(
    unlockedExport.particle_effect.components['minecraft:emitter_rate_steady'].max_particles,
    4200
  );
  const sizeExpr =
    unlockedExport.particle_effect.components['minecraft:particle_appearance_billboard'].size[0];
  assert.equal(typeof sizeExpr, 'string');
  assert.ok(sizeExpr.includes('math.lerp('), `Expected math.lerp in billboard size, got ${sizeExpr}`);

  const reimported = parseSnowstormJson(unlockedExport);
  assert.equal(reimported.emission.particleAmount, 4200);
  assert.equal(reimported.emission.initialSize, 0.4);
  assert.equal(reimported.emission.endSize, 2.0);

  const externalLerp = parseSnowstormJson({
    format_version: '1.10.0',
    particle_effect: {
      description: {
        identifier: 'test:lerp_size',
        basic_render_parameters: { material: 'particles_add', texture: 'textures/particle/soft_glow' },
      },
      components: {
        'minecraft:emitter_rate_steady': { spawn_rate: 30, max_particles: 3000 },
        'minecraft:particle_appearance_billboard': {
          size: ['math.lerp(0.1, 0.5, v.particle_age / v.particle_lifetime)', 'math.lerp(0.1, 0.5, v.particle_age / v.particle_lifetime)'],
        },
      },
    },
  });
  assert.equal(externalLerp.emission.particleAmount, 3000);
  assert.equal(externalLerp.emission.particleSize, 1);
  assert.equal(externalLerp.emission.initialSize, 0.2);
  assert.equal(externalLerp.emission.endSize, 1);
});

test('Chained Vanilla continuous orbiting beam streams smoothly and preserves orbit location', () => {
  const engine = new ParticleSimulationEngine();
  engine.reset(55);
  const env = createInitialProjectState();
  const beamCfg = applyPreset(createInitialProjectState(), 'Beam');
  beamCfg.emission.burst = false;
  beamCfg.location = {
    ...beamCfg.location,
    orbitAroundOrigin: true,
    orbitRadius: 2.0,
    orbitSpeed: 3.5,
  };

  engine.spawnVfxBurstAt(0, 2, 0, env, 'Beam', beamCfg, 20, undefined, undefined, {
    mode: 'auto',
    key: 'ss:atSpawn:beam-test',
    useConfigLocation: true,
  });

  // Immediately after trigger, only 1 streamed particle (not a 20-particle burst)
  assert.equal(engine.particles.length, 1, 'Continuous chained Beam must seed 1 streamed particle instead of bursting');
  assert.equal(engine.activeChainedEmitters.length, 1, 'Continuous chained Beam must register in activeChainedEmitters');

  const firstOriginX = engine.particles[0].originX;
  for (let i = 0; i < 12; i++) {
    engine.step(0.05, env, undefined, undefined, undefined, { emitRoot: false });
  }

  assert.ok(engine.particles.length > 3, `Expected streamed Beam particles over time, got ${engine.particles.length}`);
  const movedOrbit = engine.particles.some((p) => Math.abs(p.originX - firstOriginX) > 0.25);
  assert.ok(movedOrbit, 'Chained orbiting Vanilla Beam must advance its orbit origin across frames');
});

test('Vanilla Spawn Another extraSpawns fire alongside primary spawnParticle', () => {
  const engine = new ParticleSimulationEngine();
  engine.reset(12);
  let state = createInitialProjectState();
  state.emission = { ...state.emission, burst: true, burstCount: 1, particleLifetime: 0.4 };
  state.events.atDeath.spawnParticle = {
    enabled: true,
    name: 'Sparkle Burst',
    presetRef: 'Sparkle Burst',
    sourceType: 'builtin',
  };
  state.events.atDeath.extraSpawns = [
    {
      enabled: true,
      name: 'Smoke',
      presetRef: 'Smoke',
      sourceType: 'builtin',
    },
    {
      enabled: false,
      name: 'Explosion',
      presetRef: 'Explosion',
      sourceType: 'builtin',
    },
  ];
  const spawnedIds = new Set<string>();
  const p = engine.spawnOne(state)!;
  p.lifetime = 0.2;
  for (let i = 0; i < 8; i++) {
    engine.step(0.05, state, {
      onSpawn: (_x, _y, _z, cfg) => {
        if (cfg) spawnedIds.add(cfg.flowPreset);
      },
    }, undefined, undefined, { emitRoot: false });
  }
  assert.ok(spawnedIds.has('Sparkle Burst'), 'Primary spawnParticle should fire atDeath');
  assert.ok(spawnedIds.has('Smoke'), 'Enabled extraSpawn should fire atDeath');
  assert.ok(!spawnedIds.has('Explosion'), 'Disabled extraSpawn must not fire');
});

test('Vanilla Skip Through hides inside collider, keeps moving, and fires At Collision cleanly', () => {
  let state = createInitialProjectState();
  state = updatePhysicsRule(state, 'skipThrough', true);
  assert.equal(state.physics.particlesCollide, true);
  assert.equal(state.physics.ghostParticles, false);
  assert.equal(state.physics.boundingBox, false);

  state.blockEnvironment = 'obstacles';
  state.mobEntity = 'steve';
  state.showEntityCollider = true;
  state.location = { ...state.location, x: 0, y: 1.0, z: 0, orbitAroundOrigin: false };
  state.speed = { ...state.speed, initialSpeed: 0, gravity: 0, drag: 0, jitter: 0 };
  state.emission = { ...state.emission, fadeIn: 0, fadeOut: 0, particleLifetime: 4 };
  state.flowPreset = 'Custom';
  state.events.atCollision.spawnParticle = {
    enabled: true,
    name: 'Sparkle Burst',
    sourceType: 'builtin',
    presetRef: 'Sparkle Burst',
  };

  // Skip Through: Steve entity hitbox is z in [1.75, 2.65]
  const skipEngine = new ParticleSimulationEngine();
  skipEngine.reset(1);
  const sp = skipEngine.spawnOne(state)!;
  sp.x = 0;
  sp.y = 1.0;
  sp.z = 1.0;
  sp.originX = 0;
  sp.originY = 1.0;
  sp.originZ = 0;
  sp.vx = 0;
  sp.vy = 0;
  sp.vz = 5;
  let sawHidden = false;
  let sawVisiblePast = false;
  let colCalls = 0;
  for (let i = 0; i < 16; i++) {
    skipEngine.step(
      0.05,
      state,
      {
        onCollision: () => {
          colCalls++;
        },
      },
      undefined,
      undefined,
      { emitRoot: false }
    );
    if (sp.z > 1.85 && sp.z < 2.55 && sp.alpha === 0) sawHidden = true;
    if (sp.z > 2.8 && sp.alpha > 0.5) sawVisiblePast = true;
  }
  assert.ok(sawHidden, 'Skip Through must hide particle inside collider');
  assert.ok(sawVisiblePast, 'Skip Through must reveal particle once past collider');
  assert.equal(colCalls, 1, 'Skip Through must fire At Collision once per collider crossing');

  // High-speed segment crossing over Steve hitbox in a single frame still triggers At Collision
  const fastEngine = new ParticleSimulationEngine();
  fastEngine.reset(1);
  const fp = fastEngine.spawnOne(state)!;
  fp.x = 0;
  fp.y = 1.0;
  fp.z = 1.0;
  fp.originX = 0;
  fp.originY = 1.0;
  fp.originZ = 0;
  fp.vx = 0;
  fp.vy = 0;
  fp.vz = 60;
  let fastColCalls = 0;
  fastEngine.step(
    0.05,
    state,
    {
      onCollision: () => {
        fastColCalls++;
      },
    },
    undefined,
    undefined,
    { emitRoot: false }
  );
  assert.equal(fastColCalls, 1, 'Fast Skip Through particle crossing a collider must still fire At Collision');
});


