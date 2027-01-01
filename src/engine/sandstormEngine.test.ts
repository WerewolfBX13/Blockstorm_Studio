import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIREBREATH_X_PRESETS,
  SANDSTORM_CORE_PRESETS,
  SandstormEmitterShape,
} from '../types/sandstorm';
import {
  BUILTIN_FLIPBOOK_TEXTURES,
  BUILTIN_STATIC_TEXTURES,
} from '../types/builtinTextures';
import {
  SANDSTORM_PRESET_DEFINITIONS,
  applySandstormPreset,
  clampSandstormNumber,
  collectSandstormTreeNodeNames,
  countSandstormTreeNodes,
  createDefaultCustomMesh,
  createEmptySandstormEvents,
  createInitialSandstormState,
  deleteCustomMeshSegment,
  getSegmentDimensions,
  renameSandstormIdentifier,
  updateCustomMeshHandleFree3D,
  updateCustomMeshRoot3D,
} from './sandstormPresets';
import { parseFlipbookDimensions } from '../utils/flipbookParser';
import { saveImportedTextureToDevice } from '../utils/fileSave';
import {
  addOrUpdateCustomTextureEntry,
  removeCustomTextureEntry,
} from '../utils/customTextureLibrary';
import {
  SandstormSimulationEngine,
  resolveChainedSandstormConfig,
} from './sandstormKinematics';
import {
  generateSandstormModJson,
  generateSandstormSnowstormJson,
  parseSandstormModJson,
} from './sandstormExport';
import {
  DEFAULT_BLOCK_COLLIDERS,
  DEFAULT_ENTITY_COLLIDERS,
} from './particleKinematics';
import { detectImportEditorMode } from '../utils/jsonImportDetect';
import { sampleVariedParticleColor } from '../utils/colorRamp';

test('all 21 core presets and all 12 Firebreath X presets exist with valid finite parameters', () => {
  assert.equal(SANDSTORM_CORE_PRESETS.length, 21);
  assert.equal(FIREBREATH_X_PRESETS.length, 12);

  for (const name of SANDSTORM_CORE_PRESETS) {
    const def = SANDSTORM_PRESET_DEFINITIONS.find((p) => p.name === name);
    assert.ok(def, `Missing core preset: ${name}`);
    assert.equal(def.group, 'core');
    assert.ok(Number.isFinite(def.emitter.lifetime), `${name} lifetime must be finite`);
    assert.ok(Number.isFinite(def.fluid.viscosity), `${name} viscosity must be finite`);
  }

  for (const name of FIREBREATH_X_PRESETS) {
    const def = SANDSTORM_PRESET_DEFINITIONS.find((p) => p.name === name);
    assert.ok(def, `Missing Firebreath X preset: ${name}`);
    assert.equal(def.group, 'firebreath_x');
    assert.ok(Number.isFinite(def.emitter.particleAmount), `${name} particleAmount must be finite`);
    assert.ok(Number.isFinite(def.fluid.surfaceTension), `${name} surfaceTension must be finite`);
  }
});

test('registered built-in texture asset counts match pagination design', () => {
  assert.equal(BUILTIN_STATIC_TEXTURES.length, 15);
  assert.equal(BUILTIN_FLIPBOOK_TEXTURES.length, 18);
});

test('Nuke Star Chain preset is removed and initial state defaults to Beam', () => {
  assert.ok(
    !SANDSTORM_PRESET_DEFINITIONS.some((p) => (p.name as string) === 'Nuke Star Chain'),
    'Nuke Star Chain must be removed from SANDSTORM_PRESET_DEFINITIONS'
  );
  const state = createInitialSandstormState();
  assert.equal(state.preset, 'Beam');
  assert.equal(state.identifier, 'sandstorm:beam');
  assert.equal(countSandstormTreeNodes(state.events), 0);
  assert.deepEqual(collectSandstormTreeNodeNames(state.events), []);
});

test('SandstormSimulationEngine spawns across all 12 emitter shapes and interpolates size/rotation', () => {
  const shapes: SandstormEmitterShape[] = [
    'box',
    'sphere',
    'cone',
    'ring',
    'mesh',
    'cylinder',
    'hemisphere',
    'octahedron',
    'hexagon_cylinder',
    'hexagram',
    'spiral',
    'star',
  ];
  for (const shape of shapes) {
    const engine = new SandstormSimulationEngine();
    engine.reset(1234);
    const state = createInitialSandstormState();
    state.events = createEmptySandstormEvents();
    state.emitter = {
      ...state.emitter,
      shape,
      emissionRate: 120,
      burstEnabled: false,
      burstCount: 0,
      initialSize: 0.2,
      endSize: 1.0,
      initialRotation: 0,
      endRotation: 180,
      disableParticleRotation: false,
      lifetime: 1.0,
    };

    engine.step(0.05, state, true, 'loop');
    assert.ok(engine.particles.length > 0, `Expected particles for shape ${shape}`);
    const p0 = engine.particles[0];
    assert.ok(Number.isFinite(p0.x) && Number.isFinite(p0.y) && Number.isFinite(p0.z));
    const initialSize = p0.size;

    for (let i = 0; i < 10; i++) {
      engine.step(0.04, state, true, 'loop');
    }
    assert.ok(p0.size > initialSize, `Size should grow toward endSize for shape ${shape}`);
    assert.ok(p0.rotation > 0, `Rotation should progress toward endRotation for shape ${shape}`);
  }
});

test('boundToCage clamps particles inside emitter bounding box and respects cageRotation', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(99);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  state.origin = [0, 2, 0];
  state.emitter = {
    ...state.emitter,
    shape: 'box',
    dimensions: [1.0, 1.0, 1.0],
    boundToCage: true,
    cageRotation: [0, 45, 0],
    flowVelocity: [12, 10, 12],
    gravity: -20,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 20,
    emissionRate: 0,
    lifetime: 2.0,
  };
  state.collision = { ...state.collision, collideWith: 'none', stopOnCollision: false };

  for (let i = 0; i < 20; i++) {
    engine.step(0.04, state, true, 'once');
  }
  assert.ok(engine.particles.length > 0);
  // Half diagonal of 1x1x1 cube is sqrt(0.75) ~= 0.866; allow tiny slack
  for (const p of engine.particles) {
    const dx = p.x - state.origin[0];
    const dy = p.y - state.origin[1];
    const dz = p.z - state.origin[2];
    const dist = Math.hypot(dx, dy, dz);
    assert.ok(dist <= 0.92, `Particle escaped rotated cage bounding box (dist=${dist})`);
  }
});

test('flowType switches direction between root_to_tail and tail_to_root', () => {
  const runFlow = (flowType: 'root_to_tail' | 'tail_to_root') => {
    const engine = new SandstormSimulationEngine();
    engine.reset(42);
    const state = createInitialSandstormState();
    state.events = createEmptySandstormEvents();
    state.origin = [0, 2, 0];
    state.emitter = {
      ...state.emitter,
      shape: 'cylinder',
      dimensions: [1.0, 2.0, 1.0],
      flowType,
      flowVelocity: [0, 4, 0],
      radialVelocity: 0,
      spread: 0,
      swirl: 0,
      turbulence: 0,
      gravity: 0,
      emissionRate: 100,
      burstEnabled: false,
      burstCount: 0,
    };
    engine.step(0.05, state, true, 'loop');
    const avgVy =
      engine.particles.reduce((sum, p) => sum + p.vy, 0) / Math.max(1, engine.particles.length);
    return avgVy;
  };

  assert.ok(runFlow('root_to_tail') > 0, 'root_to_tail should move upward (+Y)');
  assert.ok(runFlow('tail_to_root') < 0, 'tail_to_root should move downward (-Y)');
});

test('collideWith none prevents collisions even below ground level', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(10);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  state.origin = [0, 0.4, 0];
  state.emitter = {
    ...state.emitter,
    gravity: -25,
    flowVelocity: [0, -8, 0],
    emissionRate: 0,
    burstEnabled: true,
    burstCount: 10,
    burstLoop: 1,
    lifetime: 2.0,
  };
  state.collision = {
    ...state.collision,
    collideWith: 'none',
    stopOnCollision: false,
    collideWithBlocks: false,
    collideWithEntities: false,
    hitboxBehavior: 'splat_pool',
  };

  const sceneColliders = {
    blocks: DEFAULT_BLOCK_COLLIDERS,
    entities: DEFAULT_ENTITY_COLLIDERS,
    showBlocks: true,
    showEntities: true,
  };
  let collisionEvents = 0;
  for (let i = 0; i < 15; i++) {
    engine.step(
      0.04,
      state,
      true,
      'once',
      {
        onTrigger: (kind) => {
          if (kind === 'atCollision') collisionEvents++;
        },
      },
      sceneColliders
    );
  }

  assert.equal(collisionEvents, 0, 'No collisions should fire when collideWith is none');
  assert.ok(
    engine.particles.some((p) => p.y < 0),
    'Particles must pass freely below y=0 when collideWith is none'
  );
  assert.ok(
    engine.particles.every((p) => !p.pooled && p.bounces === 0),
    'Particles must not pool or bounce when collideWith is none'
  );
});

test('SandstormSimulationEngine re-arms events across loop cycles', () => {
  // Loop mode must re-fire atSpawn and atDeath across multiple lifetime cycles
  const loopEngine = new SandstormSimulationEngine();
  loopEngine.reset(555);
  const loopState = createInitialSandstormState();
  loopState.emitter = { ...loopState.emitter, lifetime: 0.6, burstEnabled: true, burstCount: 8, burstLoop: 1, emissionRate: 15 };
  loopState.events = {
    atSpawn: [
      {
        id: 'sp',
        name: 'Loop_Spawn',
        action: 'spawnParticle',
        preset: 'Sparkle',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 4,
      },
    ],
    atLifetime: [],
    atCollision: [],
    atDeath: [
      {
        id: 'dt',
        name: 'Loop_Death',
        action: 'spawnParticle',
        preset: 'Dust',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 4,
      },
    ],
    advanced: { expireOnContact: false, triggerOnBounceCount: 0 },
  };
  let spawnCount = 0;
  let deathCount = 0;
  for (let i = 0; i < 65; i++) {
    loopEngine.step(0.04, loopState, true, 'loop', {
      onTrigger: (kind) => {
        if (kind === 'atSpawn') spawnCount++;
        if (kind === 'atDeath') deathCount++;
      },
    });
  }
  assert.ok(spawnCount >= 2, `Loop mode should fire atSpawn multiple times (got ${spawnCount})`);
  assert.ok(deathCount >= 2, `Loop mode should fire atDeath multiple times (got ${deathCount})`);
});

test('expireOnContact and triggerOnBounceCount control collision events accurately', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(12);
  const state = createInitialSandstormState();
  state.origin = [0, 0.35, 0];
  state.emitter = {
    ...state.emitter,
    gravity: -35,
    flowVelocity: [0, -5, 0],
    emissionRate: 0,
    burstEnabled: true,
    burstCount: 8,
    burstLoop: 1,
    lifetime: 2.0,
  };
  state.collision = {
    ...state.collision,
    collideWith: 'both',
    collideWithBlocks: true,
    collideWithEntities: true,
    stopOnCollision: true,
    hitboxBehavior: 'bounce',
    bounceFactor: 0.7,
  };
  state.events = {
    atSpawn: [],
    atLifetime: [],
    atCollision: [
      {
        id: 'col',
        name: 'Impact_Sfx',
        action: 'playSfx',
        preset: 'Splat',
        sfxPreset: 'pop',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 1,
      },
    ],
    atDeath: [],
    advanced: { expireOnContact: true, triggerOnBounceCount: 0 },
  };
  const sceneColliders = {
    blocks: DEFAULT_BLOCK_COLLIDERS,
    entities: DEFAULT_ENTITY_COLLIDERS,
    showBlocks: true,
    showEntities: false,
  };
  let colFired = 0;
  for (let i = 0; i < 12; i++) {
    engine.step(
      0.03,
      state,
      true,
      'once',
      {
        onTrigger: (kind) => {
          if (kind === 'atCollision') colFired++;
        },
      },
      sceneColliders
    );
  }
  assert.ok(colFired > 0, 'atCollision should fire before expireOnContact kills the leader');
  assert.equal(engine.particles.length, 0, 'expireOnContact must kill particles after contact');
});

test('dual export round-trips v1.1 Mod JSON, migrates legacy v1.0 events, and emits Snowstorm 1.10.0', () => {
  let state = createInitialSandstormState();
  state = renameSandstormIdentifier(state, 'custom_nuke');
  state.particleMesh = 'sprite';
  state.emitter.shape = 'hexagram';
  state.emitter.flowType = 'tail_to_root';
  state.emitter.boundToCage = true;
  state.emitter.disableParticleRotation = false;
  state.events = {
    ...createEmptySandstormEvents(),
    atSpawn: [
      {
        id: 'rt-1',
        name: 'Stage_1',
        action: 'spawnParticle',
        preset: 'Sparkle',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 12,
        children: {
          ...createEmptySandstormEvents(),
          atDeath: [
            {
              id: 'rt-2',
              name: 'Stage_2',
              action: 'spawnParticle',
              preset: 'Dust',
              enabled: true,
              delaySec: 0,
              offsetPos: [0, 0.2, 0],
              inheritedVelocity: 0.1,
              scaleMultiplier: 0.8,
              particleCount: 8,
            },
          ],
        },
      },
    ],
  };
  assert.equal(state.identifier, 'sandstorm:custom_nuke');
  assert.equal(clampSandstormNumber(2000, 10, 1200, false), 1200);
  assert.equal(clampSandstormNumber(2000, 10, 1200, true), 2000);
  assert.equal(clampSandstormNumber(25000, 10, 1200, true), 10000);

  const modJson = generateSandstormModJson(state);
  assert.equal(modJson.format_version, '1.1.0');
  assert.equal(modJson.type, 'blockstorm:sandstorm_particle');
  assert.ok(modJson.texture, 'Sprite mesh export should include texture settings');
  const parsed = parseSandstormModJson(JSON.stringify(modJson));
  assert.equal(parsed.identifier, state.identifier);
  assert.equal(parsed.particleMesh, 'sprite');
  assert.equal(parsed.emitter.shape, 'hexagram');
  assert.equal(parsed.emitter.flowType, 'tail_to_root');
  assert.equal(parsed.emitter.boundToCage, true);
  assert.equal(countSandstormTreeNodes(parsed.events), 2);

  // Legacy migration test
  const legacy = {
    format_version: '1.0.0',
    type: 'blockstorm:sandstorm_particle',
    identifier: 'sandstorm:legacy_fx',
    preset: 'Sparkle',
    events: {
      atSpawn: [],
      atLifetimeSpawn: [
        { id: 'l1', name: 'Old_Spawn', preset: 'Dust', enabled: true, delaySec: 0.4, offsetPos: [0, 0, 0], inheritedVelocity: 0, scaleMultiplier: 1, particleCount: 5 },
      ],
      atLifetimeEvolve: [
        { id: 'l2', name: 'Old_Evolve', preset: 'Explosion', enabled: true, delaySec: 0.8, offsetPos: [0, 0, 0], inheritedVelocity: 0, scaleMultiplier: 1, particleCount: 8 },
      ],
    },
  };
  const migrated = parseSandstormModJson(JSON.stringify(legacy));
  assert.equal(migrated.events.atLifetime.length, 2, 'Legacy lifetime nodes must migrate to atLifetime');

  const snow = generateSandstormSnowstormJson(state);
  assert.equal(snow.format_version, '1.10.0');
  assert.equal(snow.particle_effect.description.identifier, 'sandstorm:custom_nuke');
  const billboard = snow.particle_effect.components['minecraft:particle_appearance_billboard'] as { size: unknown[] };
  assert.ok(typeof billboard.size[0] === 'string' && billboard.size[0].includes('math.lerp('));
  const rotCurve = snow.particle_effect.components['minecraft:particle_custom_rotation_curve'];
  assert.ok(typeof rotCurve === 'string' && rotCurve.includes('math.lerp('));
  assert.ok(snow.particle_effect.events, 'Snowstorm export should include root trigger events');
});

test('disableParticleRotation defaults true and locks spin to 0 degrees', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(101);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  assert.equal(state.emitter.disableParticleRotation, true);

  state.emitter = {
    ...state.emitter,
    initialRotation: 45,
    endRotation: 270,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 10,
    emissionRate: 0,
    lifetime: 1.5,
  };
  for (let i = 0; i < 10; i++) {
    engine.step(0.05, state, true, 'once');
  }
  assert.ok(engine.particles.length > 0);
  assert.ok(
    engine.particles.every((p) => p.rotation === 0),
    'All particles must stay at 0 deg when disableParticleRotation is true'
  );

  // When unlocked (false), rotation interpolates toward endRotation
  const freeEngine = new SandstormSimulationEngine();
  freeEngine.reset(101);
  const freeState = createInitialSandstormState();
  freeState.events = createEmptySandstormEvents();
  freeState.emitter = {
    ...freeState.emitter,
    disableParticleRotation: false,
    initialRotation: 0,
    endRotation: 180,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 10,
    emissionRate: 0,
    lifetime: 1.0,
  };
  for (let i = 0; i < 10; i++) {
    freeEngine.step(0.05, freeState, true, 'once');
  }
  assert.ok(
    freeEngine.particles.every((p) => p.rotation > 0),
    'Rotation should progress when disableParticleRotation is false'
  );
});

test('disableAllMotion keeps particle positions static and zeroes velocities', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(202);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  state.emitter = {
    ...state.emitter,
    disableAllMotion: true,
    flowVelocity: [10, 10, 10],
    radialVelocity: 8,
    spread: 5,
    gravity: -20,
    swirl: 10,
    turbulence: 4,
    jitter: 3,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 12,
    emissionRate: 0,
    lifetime: 2.0,
  };
  engine.step(0.04, state, true, 'once');
  const startPositions = engine.particles.map((p) => [p.x, p.y, p.z]);
  for (let i = 0; i < 15; i++) {
    engine.step(0.04, state, true, 'once');
  }
  assert.equal(engine.particles.length, startPositions.length);
  for (let i = 0; i < engine.particles.length; i++) {
    const p = engine.particles[i];
    assert.equal(p.vx, 0);
    assert.equal(p.vy, 0);
    assert.equal(p.vz, 0);
    assert.equal(p.x, startPositions[i][0]);
    assert.equal(p.y, startPositions[i][1]);
    assert.equal(p.z, startPositions[i][2]);
  }
});

test('Hurricane Breath preset matches Root To Tail Spiral Y=3 Cage Rot X=90', () => {
  const base = createInitialSandstormState();
  const hurricane = applySandstormPreset(base, 'Hurricane Breath');
  assert.equal(hurricane.emitter.shape, 'spiral');
  assert.equal(hurricane.emitter.flowType, 'root_to_tail');
  assert.equal(hurricane.emitter.dimensions[1], 3.0);
  assert.equal(hurricane.emitter.cageRotation[0], 90);
});

test('root_to_tail spawns bottom-to-top and tail_to_root spawns top-to-bottom', () => {
  const sampleFirstY = (flowType: 'root_to_tail' | 'tail_to_root') => {
    const engine = new SandstormSimulationEngine();
    engine.reset(7);
    const state = createInitialSandstormState();
    state.events = createEmptySandstormEvents();
    state.origin = [0, 2, 0];
    state.emitter = {
      ...state.emitter,
      shape: 'cylinder',
      dimensions: [1.0, 2.0, 1.0],
      flowType,
      disableAllMotion: true,
      emissionRate: 100,
      burstEnabled: false,
      burstCount: 0,
      lifetime: 2.0,
    };
    engine.step(0.02, state, true, 'loop');
    return engine.particles[0].y;
  };
  const r2tFirst = sampleFirstY('root_to_tail');
  const t2rFirst = sampleFirstY('tail_to_root');
  assert.ok(r2tFirst < stateOriginMid(), `root_to_tail should start at bottom (got ${r2tFirst})`);
  assert.ok(t2rFirst > stateOriginMid(), `tail_to_root should start at top (got ${t2rFirst})`);
  function stateOriginMid() {
    return 2.0;
  }
});

test('truncateEnabled splits flows into alternating active and empty segments', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(88);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  state.origin = [0, 2, 0];
  state.emitter = {
    ...state.emitter,
    shape: 'cylinder',
    dimensions: [0.5, 4.0, 0.5],
    flowType: 'root_to_tail',
    disableAllMotion: true,
    truncateEnabled: true,
    truncateSegments: 4,
    emissionRate: 200,
    burstEnabled: false,
    burstCount: 0,
    particleAmount: 200,
    lifetime: 4.0,
  };
  for (let i = 0; i < 40; i++) {
    engine.step(0.05, state, true, 'loop');
  }
  assert.ok(engine.particles.length > 20);
  // Check that there are gaps (at least one vertical band inside [0, 4] has zero particles)
  const bands = [0, 0, 0, 0];
  for (const p of engine.particles) {
    const t = Math.max(0, Math.min(0.999, p.y / 4.0));
    bands[Math.floor(t * 4)]++;
  }
  assert.ok(
    bands.some((c) => c === 0),
    `Expected alternating empty band in truncated flow (bands=${JSON.stringify(bands)})`
  );
});

test('customMesh segmented cylinder honors direction lock and radius', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(303);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  state.origin = [0, 1.5, 0];
  state.emitter = {
    ...state.emitter,
    shape: 'mesh',
    disableAllMotion: true,
    cageRotation: [0, 0, 0],
    customMesh: {
      direction: 'front',
      radius: 0.25,
      segments: [{ start: [0, 0, 0], end: [0, 0, 3.0], radius: 0.25 }],
    },
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 30,
    emissionRate: 0,
    lifetime: 2.0,
  };
  engine.step(0.04, state, true, 'once');
  assert.ok(engine.particles.length > 0);
  for (const p of engine.particles) {
    assert.ok(p.z >= -0.3 && p.z <= 3.3, `Particle z out of front cylinder bounds: ${p.z}`);
    const radialDist = Math.hypot(p.x - state.origin[0], p.y - state.origin[1]);
    assert.ok(radialDist <= 0.3, `Particle outside cylinder radius: ${radialDist}`);
  }
});

test('rainbowSprites varies sprite colors and round-trips new fields through export/import', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(404);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  state.particleMesh = 'sprite';
  state.fluid = { ...state.fluid, rainbowSprites: true };
  state.emitter = {
    ...state.emitter,
    shape: 'mesh',
    disableAllMotion: false,
    disableParticleRotation: false,
    truncateEnabled: true,
    truncateSegments: 6,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 24,
    emissionRate: 0,
    lifetime: 2.0,
  };
  engine.step(0.04, state, true, 'once');
  const uniqueColors = new Set(engine.particles.map((p) => p.color));
  assert.ok(uniqueColors.size >= 4, `Expected varied rainbow sprite colors, got ${uniqueColors.size}`);

  const modJson = generateSandstormModJson(state);
  const parsed = parseSandstormModJson(JSON.stringify(modJson));
  assert.equal(parsed.emitter.disableParticleRotation, false);
  assert.equal(parsed.emitter.truncateEnabled, true);
  assert.equal(parsed.emitter.truncateSegments, 6);
  assert.equal(parsed.fluid.rainbowSprites, true);
  assert.ok(parsed.emitter.customMesh && parsed.emitter.customMesh.segments.length >= 1);

  const snow = generateSandstormSnowstormJson({
    ...state,
    emitter: { ...state.emitter, disableAllMotion: true, disableParticleRotation: true },
  });
  assert.equal(snow.particle_effect.components['minecraft:particle_custom_rotation_curve'], undefined);
  assert.equal(snow.particle_effect.components['minecraft:particle_motion_dynamic'], undefined);
});

test('Custom Mesh dragging does not auto-add segments, allows moving blue root, and deletes selected segment cleanly', () => {
  const cm = createDefaultCustomMesh('right', 0.25);
  assert.equal(cm.directionLocked, false);
  assert.equal(cm.segments.length, 2);

  // Pull tail far past 0.5 blocks in 3D: segment count MUST stay 2 (no auto-add)
  const target: [number, number, number] = [2.4, 1.1, 0.75];
  const pulled = updateCustomMeshHandleFree3D(cm, 1, target);
  assert.equal(pulled.segments.length, 2, 'Dragging tail must NOT auto-create segments');
  assert.deepEqual(pulled.segments[1].end, target);

  // Moving the blue root sphere updates segments[0].start while keeping segments[0].end anchored
  const movedRoot = updateCustomMeshRoot3D(pulled, [-0.5, 0.25, -0.3]);
  assert.deepEqual(movedRoot.segments[0].start, [-0.5, 0.25, -0.3]);
  assert.deepEqual(movedRoot.segments[0].end, pulled.segments[0].end);

  // Deleting an intermediate segment stitches its neighbor cleanly
  const withThree = {
    ...movedRoot,
    segments: [
      { ...movedRoot.segments[0], end: [0.5, 0, 0] as [number, number, number] },
      {
        start: [0.5, 0, 0] as [number, number, number],
        end: [1.0, 0.5, 0] as [number, number, number],
        radius: 0.25,
        pinned: true,
      },
      {
        start: [1.0, 0.5, 0] as [number, number, number],
        end: [1.8, 0.2, 0] as [number, number, number],
        radius: 0.25,
        pinned: true,
      },
    ],
  };
  const deletedMid = deleteCustomMeshSegment(withThree, 1);
  assert.equal(deletedMid.segments.length, 2);
  assert.deepEqual(deletedMid.segments[1].start, deletedMid.segments[0].end);

  // Deleting the last remaining segment is a safe no-op
  const oneLeft = deleteCustomMeshSegment(deletedMid, 0);
  assert.equal(oneLeft.segments.length, 1);
  const stillOne = deleteCustomMeshSegment(oneLeft, 0);
  assert.equal(stillOne.segments.length, 1);
});

test('parseFlipbookDimensions auto-detects 16x?? vertical and horizontal strips', () => {
  assert.deepEqual(parseFlipbookDimensions(16, 48), {
    columns: 1,
    rows: 3,
    frames: 3,
    frameWidth: 16,
    frameHeight: 16,
    autoDetected: true,
  });
  assert.deepEqual(parseFlipbookDimensions(16, 128), {
    columns: 1,
    rows: 8,
    frames: 8,
    frameWidth: 16,
    frameHeight: 16,
    autoDetected: true,
  });
  assert.deepEqual(parseFlipbookDimensions(16, 480), {
    columns: 1,
    rows: 30,
    frames: 30,
    frameWidth: 16,
    frameHeight: 16,
    autoDetected: true,
  });
  assert.deepEqual(parseFlipbookDimensions(64, 16), {
    columns: 4,
    rows: 1,
    frames: 4,
    frameWidth: 16,
    frameHeight: 16,
    autoDetected: true,
  });
  assert.deepEqual(parseFlipbookDimensions(32, 128), {
    columns: 1,
    rows: 4,
    frames: 4,
    frameWidth: 32,
    frameHeight: 32,
    autoDetected: true,
  });
  assert.equal(parseFlipbookDimensions(16, 16)?.autoDetected, false);
});

test('saveImportedTextureToDevice routes to PC assets folder or mobile app data', async () => {
  const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  const origWindow = (globalThis as { window?: unknown }).window;
  try {
    // PC Electron bridge
    let pcCall: { filename: string; dataUrl: string } | null = null;
    (globalThis as { window?: unknown }).window = {
      blockstormDesktop: {
        saveTextureAsset: async (filename: string, dataUrl: string) => {
          pcCall = { filename, dataUrl };
          return { savedPath: `assets/${filename}` };
        },
      },
    };
    const pcRes = await saveImportedTextureToDevice('../evil/spark_strip.png', samplePng);
    assert.equal(pcRes.target, 'pc_assets');
    assert.equal(pcRes.savedPath, 'assets/spark_strip.png');
    assert.equal((pcCall as { filename: string } | null)?.filename, 'spark_strip.png');

    // Mobile Capacitor app data directory
    let capWrite: { path: string; directory: string; data: string } | null = null;
    (globalThis as { window?: unknown }).window = {
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: {
          Filesystem: {
            mkdir: async () => undefined,
            writeFile: async (opts: { path: string; directory: string; data: string }) => {
              capWrite = opts;
            },
          },
        },
      },
    };
    const mobRes = await saveImportedTextureToDevice('fire_flip.png', samplePng);
    assert.equal(mobRes.target, 'mobile_app_data');
    assert.equal((capWrite as { directory: string } | null)?.directory, 'DATA');
    assert.equal((capWrite as { path: string } | null)?.path, 'textures/fire_flip.png');
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});

test('customTextureLibrary saves, updates, and removes imported textures for Built-in Particle Textures inventory', () => {
  const pngA = 'data:image/png;base64,AAA=';
  const pngB = 'data:image/png;base64,BBB=';
  let list = addOrUpdateCustomTextureEntry([], {
    mode: 'flipbook',
    name: 'my_fire_strip.png',
    dataUrl: pngA,
    columns: 1,
    rows: 8,
    fps: 12,
    now: 100,
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].label, 'my fire strip');
  assert.equal(list[0].rows, 8);

  // Re-importing same mode + name updates in place instead of duplicating
  list = addOrUpdateCustomTextureEntry(list, {
    mode: 'flipbook',
    name: 'my_fire_strip.png',
    dataUrl: pngB,
    columns: 1,
    rows: 10,
    fps: 15,
    now: 200,
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].dataUrl, pngB);
  assert.equal(list[0].rows, 10);

  // Removing clears it cleanly
  list = removeCustomTextureEntry(list, list[0].id);
  assert.equal(list.length, 0);
});

test('per-segment Bounding Dimensions and chained trigger metadata round-trip cleanly', () => {
  const state = createInitialSandstormState();
  state.emitter.shape = 'mesh';
  const cm = createDefaultCustomMesh('right', 0.28);
  cm.segments[0] = { ...cm.segments[0], dimensions: [0.4, 0.6, 0.8], pinned: true };
  cm.segments[1] = { ...cm.segments[1], dimensions: [1.2, 0.5, 0.3], pinned: true };
  state.emitter.customMesh = cm;
  state.events = {
    ...createEmptySandstormEvents(),
    atSpawn: [
      {
        id: 'ss-slot-atSpawn-vfx',
        name: 'Spawn_VFX',
        action: 'spawnParticle',
        preset: 'Sparkle',
        sourceType: 'vfx',
        importedIdentifier: 'blockstorm:firebreath_test',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 12,
      },
    ],
  };

  const exported = generateSandstormModJson(state);
  const imported = parseSandstormModJson(JSON.stringify(exported));
  const seg0Dims = getSegmentDimensions(imported.emitter.customMesh!.segments[0], 0.28);
  const seg1Dims = getSegmentDimensions(imported.emitter.customMesh!.segments[1], 0.28);
  assert.deepEqual(seg0Dims, [0.4, 0.6, 0.8]);
  assert.deepEqual(seg1Dims, [1.2, 0.5, 0.3]);
  assert.equal(imported.events.atSpawn[0].sourceType, 'vfx');
  assert.equal(imported.events.atSpawn[0].importedIdentifier, 'blockstorm:firebreath_test');
});

test('Sandstorm bursts do not spawn 3D pixel debris', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(505);
  const state = createInitialSandstormState();
  state.events = createEmptySandstormEvents();
  state.collision = { ...state.collision, debrisEnabled: true, debrisCount: 40 };
  state.emitter = {
    ...state.emitter,
    burstEnabled: true,
    burstCount: 30,
    burstLoop: 2,
    emissionRate: 0,
  };
  for (let i = 0; i < 12; i++) {
    engine.step(0.05, state, true, 'loop');
  }
  assert.equal(engine.debris.length, 0, 'Sandstorm should not auto-spawn debris');
});

test('chained Vanilla particle and Blockstorm VFX nodes invoke onTrigger with worldPos without spawning goo blobs', () => {
  const engine = new SandstormSimulationEngine();
  engine.reset(909);
  const state = createInitialSandstormState();
  state.origin = [1, 2, 3];
  state.emitter = {
    ...state.emitter,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 1,
    emissionRate: 0,
    lifetime: 2.0,
  };
  state.events = {
    atSpawn: [
      {
        id: 'pt-1',
        name: 'Sparkle',
        action: 'spawnParticle',
        preset: 'Sparkle',
        sourceType: 'particle',
        enabled: true,
        delaySec: 0,
        offsetPos: [0.5, 1.0, -0.5],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 12,
      },
      {
        id: 'vfx-1',
        name: 'Explosion',
        action: 'spawnParticle',
        preset: 'Explosion',
        sourceType: 'vfx',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0.25, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 1,
      },
    ],
    atLifetime: [],
    atCollision: [],
    atDeath: [],
    advanced: { expireOnContact: false, triggerOnBounceCount: 0 },
  };

  const triggered: { id: string; sourceType?: string; worldPos?: [number, number, number] }[] = [];
  engine.step(0.05, state, true, 'once', {
    onTrigger: (_kind, node, worldPos) => {
      triggered.push({ id: node.id, sourceType: node.sourceType, worldPos });
    },
  });

  // Only the single leader goo particle should exist — zero child metaball blobs!
  assert.equal(engine.particles.length, 1, 'Chained particle/vfx nodes must not spawn Sandstorm goo blobs');
  assert.equal(triggered.length, 2, 'Both chained particle and vfx nodes must invoke onTrigger');
  assert.equal(triggered[0].id, 'pt-1');
  assert.equal(triggered[0].sourceType, 'particle');
  assert.ok(triggered[0].worldPos && triggered[0].worldPos.length === 3);
  assert.equal(triggered[1].id, 'vfx-1');
  assert.equal(triggered[1].sourceType, 'vfx');
  assert.ok(triggered[1].worldPos && triggered[1].worldPos.length === 3);

  // Verify multiple Spawn VFX rows round-trip through Mod JSON export/import
  const exported = generateSandstormModJson(state);
  const parsed = parseSandstormModJson(JSON.stringify(exported));
  assert.equal(parsed.events.atSpawn.length, 2);
  assert.equal(parsed.events.atSpawn[0].sourceType, 'particle');
  assert.equal(parsed.events.atSpawn[1].sourceType, 'vfx');
});

test('boundToCage applies strictly to main Sandstorm or chained Sandstorms bound to their own cages', () => {
  // 1. Main boundToCage = true must NOT bind an unbound built-in chained Sandstorm
  const engine = new SandstormSimulationEngine();
  engine.reset(77);
  const state = createInitialSandstormState();
  state.origin = [0, 2, 0];
  state.emitter = {
    ...state.emitter,
    shape: 'box',
    dimensions: [0.8, 0.8, 0.8],
    boundToCage: true,
    cageRotation: [0, 35, 0],
    disableAllMotion: false,
    truncateEnabled: false,
    flowVelocity: [0, 0, 0],
    radialVelocity: 0,
    gravity: 0,
    spread: 0,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 2,
    emissionRate: 0,
    lifetime: 2.5,
  };
  state.collision = { ...state.collision, collideWith: 'none', stopOnCollision: false };
  state.events = {
    ...createEmptySandstormEvents(),
    atSpawn: [
      {
        id: 'chain-free',
        name: 'Free_Chain',
        action: 'spawnParticle',
        preset: 'Explosion',
        sourceType: 'builtin',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 16,
      },
    ],
  };

  // Verify resolved config does not inherit main boundToCage or cageRotation
  const resolvedFree = resolveChainedSandstormConfig(state.events.atSpawn[0], state);
  assert.equal(resolvedFree.emitter.boundToCage, false);
  assert.deepEqual(resolvedFree.emitter.cageRotation, [0, 0, 0]);

  for (let i = 0; i < 25; i++) {
    engine.step(0.04, state, true, 'once');
  }

  const mainParticles = engine.particles.filter((p) => p.depth === 0 && p.chainId === null);
  const chainParticles = engine.particles.filter((p) => p.depth > 0 && p.chainId?.includes('chain-free'));
  assert.ok(mainParticles.length > 0, 'Expected main particles');
  assert.ok(chainParticles.length > 0, 'Expected chained Sandstorm particles');
  assert.ok(mainParticles.every((p) => p.boundToCage === true));
  assert.ok(chainParticles.every((p) => p.boundToCage === false));
  // Chained Explosion particles must escape far beyond the 0.8x0.8x0.8 main cage diagonal (~0.69)
  assert.ok(
    chainParticles.some((p) => Math.hypot(p.x - state.origin[0], p.y - state.origin[1], p.z - state.origin[2]) > 1.2),
    'Unbound chained Sandstorm particles must escape main Sandstorm cage'
  );

  // 2. Imported Sandstorm chain with its own boundToCage = true must stay clamped inside ITS OWN cage
  //    even while main Sandstorm has boundToCage = false.
  const importedChain = createInitialSandstormState();
  importedChain.events = createEmptySandstormEvents();
  importedChain.emitter = {
    ...importedChain.emitter,
    shape: 'box',
    dimensions: [1.0, 1.0, 1.0],
    boundToCage: true,
    cageRotation: [0, 0, 0],
    flowVelocity: [14, 12, 14],
    radialVelocity: 8,
    gravity: -10,
  };

  const impEngine = new SandstormSimulationEngine();
  impEngine.reset(123);
  const mainFree = createInitialSandstormState();
  mainFree.origin = [0, 2, 0];
  mainFree.emitter = {
    ...mainFree.emitter,
    dimensions: [0.6, 0.6, 0.6],
    boundToCage: false,
    flowVelocity: [10, 0, 0],
    gravity: 0,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 1,
    emissionRate: 0,
    lifetime: 2.5,
  };
  mainFree.collision = { ...mainFree.collision, collideWith: 'none', stopOnCollision: false };
  mainFree.events = {
    ...createEmptySandstormEvents(),
    atSpawn: [
      {
        id: 'chain-bound-imp',
        name: 'Bound_Imported',
        action: 'spawnParticle',
        preset: 'Sparkle',
        sourceType: 'imported',
        importedIdentifier: 'sandstorm:bound_child',
        importedConfig: importedChain,
        enabled: true,
        delaySec: 0,
        offsetPos: [3, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 12,
      },
    ],
  };

  for (let i = 0; i < 20; i++) {
    impEngine.step(0.04, mainFree, true, 'once');
  }

  const impMain = impEngine.particles.filter((p) => p.depth === 0 && p.chainId === null);
  const impChildren = impEngine.particles.filter((p) => p.chainId?.includes('sandstorm:bound_child'));
  assert.ok(impMain.length > 0 && impChildren.length > 0);
  assert.ok(impMain.every((p) => p.boundToCage === false));
  assert.ok(impChildren.every((p) => p.boundToCage === true));
  for (const p of impChildren) {
    assert.ok(Math.abs(p.x - p.centerX) <= 0.52, `Imported chained particle escaped its own X cage: ${p.x - p.centerX}`);
    assert.ok(Math.abs(p.y - p.centerY) <= 0.52, `Imported chained particle escaped its own Y cage: ${p.y - p.centerY}`);
    assert.ok(Math.abs(p.z - p.centerZ) <= 0.52, `Imported chained particle escaped its own Z cage: ${p.z - p.centerZ}`);
  }
  // Toggling main boundToCage live must update ONLY main particles, never chained particles
  mainFree.emitter = { ...mainFree.emitter, boundToCage: true };
  impEngine.step(0.02, mainFree, true, 'once');
  assert.equal(impMain[0].boundToCage, true);
  assert.equal(impChildren[0].boundToCage, true);
  mainFree.emitter = { ...mainFree.emitter, boundToCage: false };
  impEngine.step(0.02, mainFree, true, 'once');
  assert.equal(impMain[0].boundToCage, false);
  assert.equal(impChildren[0].boundToCage, true, 'Main toggle must not release cage-bound chained Sandstorm');

  // 3. Stale node.boundToCage override is stripped on import; the chain uses its own emitter.boundToCage
  mainFree.events.atSpawn[0].boundToCage = false;
  const exported = generateSandstormModJson(mainFree);
  const parsed = parseSandstormModJson(JSON.stringify(exported));
  assert.equal(parsed.events.atSpawn[0].boundToCage, undefined);
  const impCfg = parsed.events.atSpawn[0].importedConfig as { emitter?: { boundToCage?: boolean } };
  assert.equal(impCfg?.emitter?.boundToCage, true);
});

test('Sandstorm spawnSource From Emitter streams chained beams from origin instead of bursting from particles', () => {
  // 1. From Emitter: chained Beam registers in activeChains, seeds 1 particle (not a burst of 18), and stays at root origin
  const emEngine = new SandstormSimulationEngine();
  emEngine.reset(42);
  const emState = createInitialSandstormState();
  emState.origin = [2, 3, -1];
  emState.emitter = {
    ...emState.emitter,
    flowVelocity: [15, 0, 0],
    gravity: 0,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 1,
    emissionRate: 0,
    lifetime: 2.0,
  };
  emState.collision = { ...emState.collision, collideWith: 'none', stopOnCollision: false };
  emState.events = {
    ...createEmptySandstormEvents(),
    atLifetime: [
      {
        id: 'beam-chain',
        name: 'Beam_Chain',
        action: 'spawnParticle',
        preset: 'Beam',
        sourceType: 'builtin',
        enabled: true,
        delaySec: 0,
        triggerPoint: 0.15,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 1.0,
        scaleMultiplier: 1,
        particleCount: 18,
      },
    ],
    advanced: { expireOnContact: false, triggerOnBounceCount: 0, spawnSource: 'emitter' },
  };

  let triggerPos: [number, number, number] | undefined;
  let beamCountAtTrigger: number | undefined;
  for (let i = 0; i < 12; i++) {
    emEngine.step(0.04, emState, true, 'once', {
      onTrigger: (_k, _n, wp) => {
        triggerPos = wp;
      },
    });
    if (triggerPos && beamCountAtTrigger === undefined) {
      beamCountAtTrigger = emEngine.particles.filter((p) => p.chainId?.includes('beam-chain')).length;
    }
  }
  assert.ok(triggerPos, 'Chained Beam should fire onTrigger');
  assert.deepEqual(triggerPos, [2, 3, -1], 'From Emitter must anchor chained Beam at root origin');
  assert.ok(emEngine.activeChains.length >= 1, 'Continuous chained Beam must stream via activeChains');
  assert.equal(beamCountAtTrigger, 1, `Trigger frame must seed 1 streamed particle, not a burst (got ${beamCountAtTrigger})`);
  const beamParticles = emEngine.particles.filter((p) => p.chainId?.includes('beam-chain'));
  assert.ok(
    beamParticles.length > (beamCountAtTrigger ?? 0),
    `Expected continuous stream to emit more particles after trigger (got ${beamParticles.length})`
  );
  assert.ok(
    beamParticles.every((p) => Math.abs(p.centerX - 2) < 0.01 && Math.abs(p.centerY - 3) < 0.01 && Math.abs(p.centerZ + 1) < 0.01),
    'From Emitter chained beam center must stay locked to emitter origin'
  );

  // 2. From Particles: triggerPos follows the moving parent particle instead of root origin
  const ptEngine = new SandstormSimulationEngine();
  ptEngine.reset(42);
  const ptState = {
    ...emState,
    events: {
      ...emState.events,
      advanced: { expireOnContact: false, triggerOnBounceCount: 0, spawnSource: 'particles' as const },
    },
  };
  let ptTriggerPos: [number, number, number] | undefined;
  for (let i = 0; i < 12; i++) {
    ptEngine.step(0.04, ptState, true, 'once', {
      onTrigger: (_k, _n, wp) => {
        ptTriggerPos = wp;
      },
    });
  }
  assert.ok(ptTriggerPos && ptTriggerPos[0] > 3.0, `From Particles must spawn at moved particle position (got ${JSON.stringify(ptTriggerPos)})`);

  // 3. Round-trip spawnSource through Mod JSON
  const exported = generateSandstormModJson(ptState);
  const parsed = parseSandstormModJson(JSON.stringify(exported));
  assert.equal(parsed.events.advanced.spawnSource, 'particles');
});

test('Pixel Beam example executes all 5 chained stages past 1200 particles and honors per-stage spawnSource', async () => {
  const fs = await import('node:fs');
  const raw = fs.readFileSync('examples/pixel_beam_1.sandstorm.json', 'utf8');
  const state = parseSandstormModJson(raw);
  const sim = new SandstormSimulationEngine();
  sim.reset(42);
  const triggers: { id: string; pos?: [number, number, number] }[] = [];
  let maxParticles = 0;
  let maxDepth = 0;

  for (let i = 0; i < 120; i++) {
    sim.step(0.05, state, true, 'loop', {
      onTrigger: (_k, node, pos) => {
        triggers.push({ id: node.importedIdentifier || node.name, pos });
      },
    });
    if (sim.particles.length > maxParticles) maxParticles = sim.particles.length;
    for (const p of sim.particles) {
      if (p.depth > maxDepth) maxDepth = p.depth;
    }
  }

  assert.ok(triggers.some((t) => t.id === 'sandstorm:pixel_beam_2'), 'Stage 2 should trigger');
  assert.ok(triggers.some((t) => t.id === 'sandstorm:pixel_beam_3'), 'Stage 3 should trigger');
  assert.ok(triggers.some((t) => t.id === 'sandstorm:pixel_beam_4'), 'Stage 4 should trigger');
  const stage5 = triggers.filter((t) => t.id === 'sandstorm:pixel_beam_5');
  assert.ok(stage5.length > 0, 'Stage 5 should trigger on Stage 4 collision');
  // Stage 4 has spawnSource: 'particles', so Stage 5 must spawn near entity collider (z >= 1.65), not origin [0,1.5,0]
  assert.ok(
    stage5[0].pos && stage5[0].pos[2] >= 1.65,
    `Expected Stage 5 at colliding Stage 4 particle near z>=1.65, got ${JSON.stringify(stage5[0].pos)}`
  );
  assert.equal(maxDepth, 4, 'All 5 stages (depths 0..4) should emit particles');
  assert.ok(maxParticles > 1200, `Expected uncapped total particles > 1200, got ${maxParticles}`);
});

test('Sandstorm Skip Through hides inside box, keeps moving, and fires At Collision cleanly', () => {
  const box = { minX: -1, minY: 0, minZ: 1.5, maxX: 1, maxY: 3, maxZ: 2.5, kind: 'block' as const };
  const colliders = { blocks: [box], entities: [], showBlocks: true, showEntities: false };

  const base = createInitialSandstormState();
  base.origin = [0, 1.5, 0];
  base.events = {
    ...createEmptySandstormEvents(),
    atCollision: [
      {
        id: 'skip-col-node',
        name: 'Impact Spark',
        action: 'spawnParticle',
        preset: 'Sparkle',
        enabled: true,
        delaySec: 0,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0.2,
        scaleMultiplier: 1,
        particleCount: 4,
      },
    ],
  };
  base.emitter = {
    ...base.emitter,
    shape: 'box',
    dimensions: [0.1, 0.1, 0.1],
    flowVelocity: [0, 0, 5],
    spread: 0,
    radialVelocity: 0,
    gravity: 0,
    drag: 0,
    turbulence: 0,
    swirl: 0,
    fadeIn: 0,
    fadeOut: 0,
    burstEnabled: true,
    burstCount: 1,
    emissionRate: 0,
    lifetime: 4,
  };

  // Normal pass-through: Hitbox Interaction + Skip Through hides inside [1.5, 2.5], reveals past z=2.5, fires At Collision once
  const skipState = {
    ...base,
    collision: { ...base.collision, stopOnCollision: true, collideWith: 'blocks' as const, hitboxBehavior: 'skip' as const },
  };
  const skipSim = new SandstormSimulationEngine();
  skipSim.reset(7);
  let sawHiddenInside = false;
  let sawVisiblePast = false;
  let collisionCount = 0;
  for (let i = 0; i < 20; i++) {
    skipSim.step(
      0.05,
      skipState,
      true,
      'once',
      {
        onTrigger: (kind) => {
          if (kind === 'atCollision') collisionCount++;
        },
      },
      colliders
    );
    const p = skipSim.particles[0];
    if (!p) continue;
    if (p.z > 1.6 && p.z < 2.4 && p.alpha === 0) sawHiddenInside = true;
    if (p.z > 2.7 && p.alpha > 0.5) sawVisiblePast = true;
  }
  assert.ok(sawHiddenInside, 'Skip Through must hide particle while inside collider box');
  assert.ok(sawVisiblePast, 'Skip Through must keep moving and reveal particle past collider box');
  assert.equal(collisionCount, 1, 'Skip Through must fire At Collision once per collider crossing');

  // High-speed tunneling over a thin box in a single frame still triggers At Collision
  const thinBox = { minX: -1, minY: 0, minZ: 1.5, maxX: 1, maxY: 3, maxZ: 1.7, kind: 'block' as const };
  const fastState = {
    ...skipState,
    emitter: { ...skipState.emitter, flowVelocity: [0, 0, 50] as [number, number, number] },
  };
  const fastSim = new SandstormSimulationEngine();
  fastSim.reset(7);
  let fastColCount = 0;
  for (let i = 0; i < 4; i++) {
    fastSim.step(
      0.05,
      fastState,
      true,
      'once',
      {
        onTrigger: (kind) => {
          if (kind === 'atCollision') fastColCount++;
        },
      },
      { blocks: [thinBox], entities: [], showBlocks: true, showEntities: false }
    );
  }
  assert.equal(fastColCount, 1, 'Fast Skip Through particle crossing a thin box must still fire At Collision');

  // Snowstorm export preserves particle_motion_collision and collision events for Skip Through
  const snowstorm = generateSandstormSnowstormJson(skipState) as {
    particle_effect: { components: Record<string, Record<string, unknown>> };
  };
  const colComp = snowstorm.particle_effect.components['minecraft:particle_motion_collision'];
  assert.ok(colComp, 'Exported Snowstorm JSON should include particle_motion_collision for Skip Through');
  assert.equal(colComp.collision_drag, 0);
  assert.ok(Array.isArray(colComp.events) && colComp.events.length === 1);

  // Legacy 'hollow' in imported JSON sanitizes cleanly to 'pass'
  const imported = parseSandstormModJson(
    JSON.stringify({
      identifier: 'sandstorm:legacy_hollow',
      collision: { hitboxBehavior: 'hollow' },
    })
  );
  assert.equal(imported.collision.hitboxBehavior, 'pass');
});

test('parseSandstormModJson preserves zero origin [0, 0, 0] instead of resetting Y to 1.5', () => {
  const zeroOrigin = parseSandstormModJson(
    JSON.stringify({
      type: 'blockstorm:sandstorm_particle',
      identifier: 'sandstorm:default_aura',
      origin: [0, 0, 0],
    })
  );
  assert.deepEqual(zeroOrigin.origin, [0, 0, 0]);

  const offsetOrigin = parseSandstormModJson(
    JSON.stringify({
      type: 'blockstorm:sandstorm_particle',
      identifier: 'sandstorm:default_aura_transform',
      origin: [0, 0.25, 0],
    })
  );
  assert.deepEqual(offsetOrigin.origin, [0, 0.25, 0]);

  const missingOrigin = parseSandstormModJson(
    JSON.stringify({
      type: 'blockstorm:sandstorm_particle',
      identifier: 'sandstorm:no_origin',
    })
  );
  assert.deepEqual(missingOrigin.origin, [0, 1.5, 0]);
});

test('resolveChainedSandstormConfig uses target own boundToCage, fluid colors, particleMesh, and texture', () => {
  const target = createInitialSandstormState();
  target.identifier = 'sandstorm:fire_smoke';
  target.particleMesh = 'sprite';
  target.emitter.boundToCage = true;
  target.fluid.primaryColor = '#9ca3af';
  target.fluid.secondaryColor = '#4b5563';
  target.fluid.accentColor = '#e5e7eb';
  target.texture = {
    ...target.texture,
    presetId: 'dust_puff',
    blendMode: 'alpha',
  };

  const root = createInitialSandstormState();
  root.fluid.primaryColor = '#f97316';
  root.emitter.boundToCage = false;

  const resolved = resolveChainedSandstormConfig(
    {
      id: 'ev-1',
      name: 'fire_smoke',
      action: 'evolve',
      preset: 'Sparkle',
      sourceType: 'imported',
      enabled: true,
      delaySec: 0,
      offsetPos: [0, 0, 0],
      inheritedVelocity: 0,
      scaleMultiplier: 1,
      particleCount: 12,
      boundToCage: false, // stale override must be ignored
      primaryColor: '#f97316', // stale parent color must be ignored
      secondaryColor: '#dc2626',
      accentColor: '#fef08a',
      importedIdentifier: 'sandstorm:fire_smoke',
      importedConfig: target,
    },
    root
  );

  assert.equal(resolved.emitter.boundToCage, true);
  assert.equal(resolved.fluid.primaryColor, '#9ca3af');
  assert.equal(resolved.fluid.secondaryColor, '#4b5563');
  assert.equal(resolved.fluid.accentColor, '#e5e7eb');
  assert.equal(resolved.particleMesh, 'sprite');
  assert.equal(resolved.texture?.presetId, 'dust_puff');
});

test('Sandstorm atLifetime honors distinct per-item triggerPoints and evolves all particles when spawnSource is particles', () => {
  const sim = new SandstormSimulationEngine();
  sim.reset(123);

  const smoke = createInitialSandstormState();
  smoke.identifier = 'sandstorm:smoke_target';
  smoke.particleMesh = 'sprite';
  smoke.fluid.primaryColor = '#6b7280';
  smoke.fluid.secondaryColor = '#4b5563';
  smoke.fluid.accentColor = '#9ca3af';
  smoke.emitter.lifetime = 1.0;

  const fire = createInitialSandstormState();
  fire.identifier = 'sandstorm:fire_parent';
  fire.particleMesh = 'metaball';
  fire.fluid.primaryColor = '#f97316';
  fire.emitter = {
    ...fire.emitter,
    burstEnabled: true,
    burstLoop: 1,
    burstCount: 8,
    emissionRate: 0,
    lifetime: 1.0,
  };
  fire.events = {
    ...createEmptySandstormEvents(),
    advanced: { expireOnContact: false, triggerOnBounceCount: 0, spawnSource: 'particles' },
    atLifetime: [
      {
        id: 'spawn-early',
        name: 'EarlySpark',
        action: 'spawnParticle',
        preset: 'Sparkle',
        sourceType: 'builtin',
        enabled: true,
        delaySec: 0,
        triggerPoint: 0.2,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 1,
      },
      {
        id: 'evolve-late',
        name: 'fire_smoke',
        action: 'evolve',
        preset: 'Dust',
        sourceType: 'imported',
        enabled: true,
        delaySec: 0,
        triggerPoint: 0.7,
        offsetPos: [0, 0, 0],
        inheritedVelocity: 0,
        scaleMultiplier: 1,
        particleCount: 1,
        importedIdentifier: smoke.identifier,
        importedConfig: smoke,
      },
    ],
  };

  const fired: { id: string; t: number }[] = [];
  let elapsed = 0;
  for (let i = 0; i < 16; i++) {
    elapsed += 0.05;
    sim.step(0.05, fire, true, 'once', {
      onTrigger: (kind, node) => {
        if (kind === 'atLifetime') fired.push({ id: node.id, t: elapsed });
      },
    });
  }

  const earlyTimes = fired.filter((f) => f.id === 'spawn-early').map((f) => f.t);
  const lateTimes = fired.filter((f) => f.id === 'evolve-late').map((f) => f.t);
  assert.ok(earlyTimes.length >= 8, `Expected all 8 parent particles to fire early spawn, got ${earlyTimes.length}`);
  assert.ok(lateTimes.length >= 8, `Expected all 8 parent particles to fire late evolve, got ${lateTimes.length}`);
  assert.ok(
    Math.min(...earlyTimes) < Math.min(...lateTimes) - 0.25,
    `Expected early triggerPoint (20%) to fire well before late triggerPoint (70%)`
  );
  assert.ok(
    sim.particles.some((p) => {
      const expected = sampleVariedParticleColor(
        smoke.fluid.secondaryColor,
        smoke.fluid.primaryColor,
        smoke.fluid.accentColor,
        Boolean(smoke.fluid.rainbowSprites),
        p.id * 0.713
      );
      return (
        p.particleMesh === 'sprite' &&
        p.secondaryColor === smoke.fluid.secondaryColor &&
        p.accentColor === smoke.fluid.accentColor &&
        p.color === expected &&
        p.color !== '#f97316'
      );
    }),
    'Evolved particles must switch to target particleMesh and fluid color palette'
  );
});

test('detectImportEditorMode accurately detects Sandstorm, Blockstorm VFX, Vanilla, and invalid JSON', () => {
  assert.equal(
    detectImportEditorMode(JSON.stringify({ type: 'blockstorm:sandstorm_particle', identifier: 'sandstorm:a' }), 'a.sandstorm.json'),
    'sandstorm'
  );
  assert.equal(
    detectImportEditorMode(JSON.stringify({ blockstorm_vfx: { preset: 'Beam' } }), 'beam.vfx.json'),
    'blockstorm_vfx'
  );
  assert.equal(
    detectImportEditorMode(JSON.stringify({ format_version: '1.10.0', particle_effect: {} }), 'fire.particle.json'),
    'vanilla'
  );
  assert.equal(detectImportEditorMode('{invalid json', 'bad.json'), null);
  assert.equal(detectImportEditorMode(JSON.stringify({ hello: 'world' }), 'unknown.json'), null);
});

test('spawnExternalSandstorm steps hybrid particles without emitting root particles when emitRoot is false', () => {
  const sim = new SandstormSimulationEngine();
  sim.reset(55);
  const root = createInitialSandstormState();
  root.emitter.emissionRate = 60;

  const hybrid = createInitialSandstormState();
  hybrid.identifier = 'sandstorm:hybrid_burst';
  hybrid.particleMesh = 'sprite';
  hybrid.fluid.primaryColor = '#22d3ee';
  hybrid.fluid.secondaryColor = '#0891b2';
  hybrid.fluid.accentColor = '#cffafe';
  hybrid.emitter.burstEnabled = true;
  hybrid.emitter.burstCount = 6;
  hybrid.emitter.emissionRate = 0;

  sim.spawnExternalSandstorm(hybrid, [1, 2, 3], 'test:hybrid', { isBurst: true, count: 6 });
  sim.step(0.05, root, true, 'loop', undefined, undefined, { emitRoot: false });
  assert.equal(sim.particles.length, 6);
  assert.ok(
    sim.particles.every((p) => {
      const expected = sampleVariedParticleColor(
        hybrid.fluid.secondaryColor,
        hybrid.fluid.primaryColor,
        hybrid.fluid.accentColor,
        Boolean(hybrid.fluid.rainbowSprites),
        p.id * 0.713
      );
      return (
        p.particleMesh === 'sprite' &&
        p.secondaryColor === hybrid.fluid.secondaryColor &&
        p.accentColor === hybrid.fluid.accentColor &&
        p.color === expected
      );
    })
  );
});
test('stageDesktopAssets materializes all built-in sprites and examples into desktop-assets/ for Electron install folder', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const os = await import('node:os');
  const { stageDesktopAssets } = await import('../../scripts/stage-desktop-assets.mjs');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-desktop-assets-'));
  try {
    fs.cpSync(path.resolve('src/assets'), path.join(tmpRoot, 'src/assets'), { recursive: true });
    if (fs.existsSync('examples')) {
      fs.cpSync(path.resolve('examples'), path.join(tmpRoot, 'examples'), { recursive: true });
    }

    const res = stageDesktopAssets(tmpRoot);
    assert.ok(res.count >= 35, `Expected all built-in sprites and examples, got ${res.count}`);

    const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    for (const st of BUILTIN_STATIC_TEXTURES) {
      const f = path.join(res.singleDir, `${st.id}.png`);
      assert.ok(fs.existsSync(f), `Missing staged single sprite: ${st.id}.png`);
      assert.ok(fs.readFileSync(f).subarray(0, 8).equals(pngSig), `Invalid PNG header for single/${st.id}.png`);
    }
    for (const fb of BUILTIN_FLIPBOOK_TEXTURES) {
      const f = path.join(res.flipbookDir, `${fb.id}.png`);
      assert.ok(fs.existsSync(f), `Missing staged flipbook sprite: ${fb.id}.png`);
      assert.ok(fs.readFileSync(f).subarray(0, 8).equals(pngSig), `Invalid PNG header for flipbook/${fb.id}.png`);
    }

    const ebConfig = fs.readFileSync(path.resolve('electron-builder.yml'), 'utf8');
    assert.ok(ebConfig.includes('extraFiles:'));
    assert.ok(ebConfig.includes('from: desktop-assets'));
    assert.ok(ebConfig.includes('to: assets'));

    const mainCjs = fs.readFileSync(path.resolve('electron/main.cjs'), 'utf8');
    assert.ok(mainCjs.includes('ensureDesktopAssetsFolder'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
