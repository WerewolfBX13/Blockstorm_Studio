import test from 'node:test';
import assert from 'node:assert/strict';
import { VFX_PRESETS } from '../types/vfx';
import {
  VFX_PRESET_DEFINITIONS,
  applyVfxPreset,
  clampVfxShape,
  createInitialVfxState,
  renameVfxIdentifier,
} from './vfxPresets';
import {
  computeAimDirection,
  getGroundSnapY,
  intersectRayAabb,
  raycastVfxBeam,
  raycastVfxSegments,
} from './vfxRaycaster';
import { generateVfxJson } from './vfxExport';
import { parseVfxJson } from './vfxImport';
import { createInitialProjectState } from './presets';
import { ParticleSimulationEngine } from './particleKinematics';

test('all 50 Blockstorm VFX presets exist in A-Z order and apply cleanly with default disabled events', () => {
  assert.equal(VFX_PRESETS.length, 50);
  const sorted = [...VFX_PRESETS].sort((a, b) => a.localeCompare(b));
  assert.deepEqual([...VFX_PRESETS], sorted, 'VFX_PRESETS must be strictly A-Z sorted');

  for (const name of [
    'Black Hole (Cosmic)',
    'Black Hole (Sphere)',
    'Cloud',
    'Cloud Blast',
    'Electric Circuit',
    'Electricity (Isolated)',
    'Firebreath',
    'Flames (Geyser)',
    'Flames (Ground)',
    'Fleen',
    'Gas',
    'Gatling Gun (Laser)',
    'Gatling Gun (Projectile)',
    'Ground Smash',
    'Hexagon Shield',
    'Kamehameha Charge And Blast',
    'Lighting Strike',
    'Lighting Strike (Multi)',
    'Magic Circle',
    'Meteor',
    'Meteorites',
    'Multi Geyse',
    'Nuke',
    'Panel Shield',
    'Radiation',
    'Signal Wave',
    'Spiral Tornado',
    'Static Magic Circle',
    'Toxic Area',
    'Vulcan Eruption',
    'Water Ripple',
    'Water Splash',
    'Zig-Zag Wave',
  ] as const) {
    assert.ok(VFX_PRESETS.includes(name), `Missing VFX preset: ${name}`);
  }

  let state = createInitialVfxState();
  assert.equal(state.shader.doubleSided, true);
  assert.equal(state.shader.noGlow, false);
  assert.equal(state.shader.glowRange, 2.0);
  assert.equal(state.collision.spawnImpactFlare, false);
  assert.equal(state.events.atStart.playSfx.enabled, false);
  assert.equal(state.events.atStart.spawnParticle.enabled, false);
  assert.equal(state.events.atImpact.playSfx.enabled, false);
  assert.equal(state.events.atImpact.spawnParticle.enabled, false);
  assert.equal(state.events.atPeak.playSfx.enabled, false);
  assert.equal(state.events.atPeak.spawnParticle.enabled, false);
  assert.equal(state.events.atEnd.playSfx.enabled, false);
  assert.equal(state.events.atEnd.spawnParticle.enabled, false);

  for (const preset of VFX_PRESETS) {
    const def = VFX_PRESET_DEFINITIONS[preset];
    assert.ok(def, `Missing definition for VFX preset: ${preset}`);
    state = applyVfxPreset(state, preset);
    assert.equal(state.preset, preset);
    assert.equal(state.archetype, def.archetype);
    assert.equal(state.shader.primaryColor, def.primaryColor);
  }
});

test('renameVfxIdentifier sets custom identifier and preserves it across presets', () => {
  let state = createInitialVfxState();
  assert.equal(state.isIdentifierCustom, false);

  state = renameVfxIdentifier(state, 'mymod:hyper_laser');
  assert.equal(state.identifier, 'mymod:hyper_laser');
  assert.equal(state.isIdentifierCustom, true);

  state = applyVfxPreset(state, 'Laser Beam');
  assert.equal(state.identifier, 'mymod:hyper_laser');
  assert.equal(state.preset, 'Laser Beam');

  // Auto-add blockstorm: prefix when namespace omitted
  state = renameVfxIdentifier(state, 'arcane_nova');
  assert.equal(state.identifier, 'blockstorm:arcane_nova');
});

test('clampVfxShape enforces valid artist bounds', () => {
  let state = createInitialVfxState();
  state = clampVfxShape(state, 'scale', 99);
  state = clampVfxShape(state, 'length', -5);
  state = clampVfxShape(state, 'thickness', 0);
  state = clampVfxShape(state, 'duration', 0.01);
  state = clampVfxShape(state, 'animSpeed', 50);
  state = clampVfxShape(state, 'debrisCount', 999);

  assert.equal(state.shape.scale, 6.0);
  assert.equal(state.shape.length, 0.5);
  assert.equal(state.shape.thickness, 0.05);
  assert.equal(state.shape.duration, 0.3);
  assert.equal(state.shape.animSpeed, 5.0);
  assert.equal(state.shape.debrisCount, 120);
});

test('computeAimDirection and intersectRayAabb handle cardinal and diagonal rays', () => {
  const [dx, dy, dz] = computeAimDirection(0, 0);
  assert.ok(Math.abs(dx) < 1e-6);
  assert.ok(Math.abs(dy) < 1e-6);
  assert.ok(Math.abs(dz - 1) < 1e-6);

  const hit = intersectRayAabb(
    [0, 1, 0],
    [0, 0, 1],
    { minX: -0.5, minY: 0, minZ: 2.0, maxX: 0.5, maxY: 2.0, maxZ: 3.0, kind: 'entity' },
    10
  );
  assert.ok(hit);
  assert.ok(Math.abs(hit.t - 2.0) < 1e-5);
  assert.deepEqual(hit.normal, [0, 0, -1]);
});

test('raycastVfxBeam stops on entity hitboxes and respects collideWith / stopOnCollision', () => {
  const env = createInitialProjectState();
  env.showEntityCollider = true;
  env.mobEntity = 'steve';
  env.blockEnvironment = 'obstacles';

  let vfx = createInitialVfxState();
  vfx = applyVfxPreset(vfx, 'Laser Beam');
  vfx.collision.stopOnCollision = true;
  vfx.collision.collideWith = 'both';

  // Ray toward Steve at z = 2.2 (box minZ = 1.75)
  const hitEntity = raycastVfxBeam([0, 1.2, 0], [0, 0, 1], 12, vfx, env);
  assert.equal(hitEntity.hit, true);
  assert.equal(hitEntity.kind, 'entity');
  assert.ok(Math.abs(hitEntity.distance - 1.75) < 0.01);

  // When collideWith is blocks only, beam passes through Steve to full length
  vfx.collision.collideWith = 'blocks';
  const passThrough = raycastVfxBeam([0, 1.2, 0], [0, 0, 1], 12, vfx, env);
  assert.equal(passThrough.hit, false);
  assert.equal(passThrough.distance, 12);

  // When stopOnCollision is false, beam reaches full length
  vfx.collision.collideWith = 'both';
  vfx.collision.stopOnCollision = false;
  const fullBeam = raycastVfxBeam([0, 1.2, 0], [0, 0, 1], 12, vfx, env);
  assert.equal(fullBeam.hit, false);
  assert.equal(fullBeam.distance, 12);
});

test('getGroundSnapY snaps to block obstacle tops and ground slab', () => {
  const env = createInitialProjectState();
  env.blockEnvironment = 'obstacles';

  // Obstacle at x in [-2.5, -1.5], z in [-1.5, -0.5], top at y=1
  const onLowBlock = getGroundSnapY(-2.0, 1.5, -1.0, env);
  assert.equal(onLowBlock, 1);

  // Obstacle at x in [1.5, 2.5], z in [-1.5, -0.5], top at y=2
  const onTallBlock = getGroundSnapY(2.0, 2.5, -1.0, env);
  assert.equal(onTallBlock, 2);

  // Open ground slab
  const onFloor = getGroundSnapY(0, 1.0, 0, env);
  assert.equal(onFloor, 0);
});

test('VFX JSON export and import round-trip preserves shader, directional, collision, and events', () => {
  let original = createInitialVfxState();
  original = applyVfxPreset(original, 'Magic Circle');
  original = renameVfxIdentifier(original, 'blockstorm:arcane_sigil');
  original.shader.pixelMode = 'dithered';
  original.shader.pixelResolution = 24;
  original.shader.colorSteps = 5;
  original.directional.yaw = 45;
  original.collision.snapToGround = true;
  original.events.atPeak.peakProgress = 0.72;
  original.events.atImpact.spawnParticle.enabled = true;
  original.events.atImpact.spawnParticle.presetName = 'Sparkle Burst';

  const jsonObj = generateVfxJson(original);
  assert.equal(jsonObj.format_version, '1.0.0');
  const root = jsonObj.blockstorm_vfx as Record<string, unknown>;
  assert.equal(root.target_mod_loader, 'neoforge_1_21_1');

  const parsedWithSnapshot = parseVfxJson(JSON.stringify(jsonObj));
  assert.equal(parsedWithSnapshot.identifier, 'blockstorm:arcane_sigil');
  assert.equal(parsedWithSnapshot.preset, 'Magic Circle');
  assert.equal(parsedWithSnapshot.shader.pixelMode, 'dithered');
  assert.equal(parsedWithSnapshot.shader.pixelResolution, 24);
  assert.equal(parsedWithSnapshot.directional.yaw, 45);
  assert.equal(parsedWithSnapshot.collision.snapToGround, true);
  assert.equal(parsedWithSnapshot.events.atPeak.peakProgress, 0.72);

  // Strip x-blockstorm-vfx-state to test pure JSON schema fallback parsing
  delete root['x-blockstorm-vfx-state'];
  const parsedRaw = parseVfxJson(jsonObj);
  assert.equal(parsedRaw.identifier, 'blockstorm:arcane_sigil');
  assert.equal(parsedRaw.preset, 'Magic Circle');
  assert.equal(parsedRaw.shader.pixelMode, 'dithered');
  assert.equal(parsedRaw.shader.pixelResolution, 24);
  assert.equal(parsedRaw.shader.colorSteps, 5);
  assert.equal(parsedRaw.directional.yaw, 45);
  assert.equal(parsedRaw.collision.snapToGround, true);
});

test('ParticleSimulationEngine spawnVfxBurstAt spawns burst particles while emitRoot=false suppresses vanilla root', () => {
  const engine = new ParticleSimulationEngine();
  engine.reset(42);
  const env = createInitialProjectState();

  // Step with emitRoot: false on an empty engine -> should remain 0
  engine.step(0.03, env, undefined, undefined, undefined, { emitRoot: false });
  assert.equal(engine.particles.length, 0);

  // Trigger a VFX event particle burst
  engine.spawnVfxBurstAt(0, 1.5, 2.0, env, 'Sparkle Burst', undefined, 10);
  assert.equal(engine.particles.length, 10);

  // Advance simulation with emitRoot: false -> particles age & move without root emitter spawning more
  engine.step(0.03, env, undefined, undefined, undefined, { emitRoot: false });
  assert.ok(engine.particles.length > 0 && engine.particles.length <= 10);
  assert.ok(engine.particles[0].age > 0);
});

test('parseVfxJson maps legacy preset aliases cleanly', () => {
  const legacySphere = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_shield',
      preset: 'Hexagon Shield (Sphere)',
      archetype: 'hex_shield_sphere',
    },
  });
  assert.equal(legacySphere.preset, 'Hexagon Shield');

  const legacyPanel = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_panel',
      preset: 'Hexagon Shield (Panel)',
      archetype: 'hex_shield_panel',
    },
  });
  assert.equal(legacyPanel.preset, 'Panel Shield');

  const legacyLaster = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_laster',
      preset: 'Laster Blast',
      archetype: 'laser_blast',
    },
  });
  assert.equal(legacyLaster.preset, 'Laser Blast');
});

test('raycastVfxSegments handles stop, hollow, skip, bounce, and pass hitbox modes', () => {
  const env = createInitialProjectState();
  env.showEntityCollider = true;
  env.mobEntity = 'steve'; // minZ=1.75, maxZ=2.65 at x=0
  env.blockEnvironment = 'obstacles'; // tall block at x in [1.5, 2.5], z in [-1.5, -0.5]

  let vfx = createInitialVfxState();
  vfx = applyVfxPreset(vfx, 'Firebreath');
  vfx.collision.stopOnCollision = true;
  vfx.collision.collideWith = 'both';

  // Stop mode terminates segment at hitbox entry (z=1.75)
  vfx.collision.hitBehavior = 'stop';
  const stopRes = raycastVfxSegments([0, 1.0, 0], [0, 0, 1], 10, vfx, env);
  assert.equal(stopRes.segments.length, 1);
  assert.ok(Math.abs(stopRes.segments[0].length - 1.75) < 0.02);
  assert.equal(stopRes.occluder, null);

  // Hollow mode keeps full length cone/beam while exposing occluder volume for shadow-carving
  vfx.collision.hitBehavior = 'hollow';
  const hollowRes = raycastVfxSegments([0, 1.0, 0], [0, 0, 1], 10, vfx, env);
  assert.equal(hollowRes.segments.length, 1);
  assert.equal(hollowRes.segments[0].length, 10);
  assert.ok(hollowRes.occluder);
  assert.ok(Math.abs(hollowRes.occluder.hitDist - 1.75) < 0.02);

  // Skip mode splits ray into pre-hitbox and post-hitbox segments
  vfx.collision.hitBehavior = 'skip';
  const skipRes = raycastVfxSegments([0, 1.0, 0], [0, 0, 1], 10, vfx, env);
  assert.equal(skipRes.segments.length, 2);
  assert.ok(Math.abs(skipRes.segments[0].length - 1.75) < 0.02);
  assert.ok(skipRes.segments[1].start[2] > 2.65);

  // Bounce mode reflects back off angled/front hitbox
  vfx.collision.hitBehavior = 'bounce';
  const bounceRes = raycastVfxSegments([0, 1.0, 0], [0, 0, 1], 10, vfx, env);
  assert.equal(bounceRes.segments.length, 2);
  assert.ok(bounceRes.segments[1].dir[2] < -0.9, 'Reflected segment should travel back along -Z');
  assert.equal(bounceRes.segments[1].bounceDepth, 1);

  // Pass mode ignores obstacles completely
  vfx.collision.hitBehavior = 'pass';
  const passRes = raycastVfxSegments([0, 1.0, 0], [0, 0, 1], 10, vfx, env);
  assert.equal(passRes.segments.length, 1);
  assert.equal(passRes.segments[0].length, 10);
  assert.equal(passRes.impacts.length, 0);
});

test('Stylized explosion layers, cel dissolve, HDR bloom, and Orbit Directions clamp and round-trip in VFX JSON', () => {
  let state = createInitialVfxState();
  state = applyVfxPreset(state, 'Nuke');
  assert.ok(state.shape.puffDensity >= 30);
  assert.ok(state.shape.billowAmount >= 0.9);
  assert.ok(state.shader.dissolveEdge >= 0.35);
  assert.equal(state.shader.bloomEnabled, true);

  state = clampVfxShape(state, 'puffDensity', 999);
  state = clampVfxShape(state, 'billowAmount', 9.9);
  assert.equal(state.shape.puffDensity, 48);
  assert.equal(state.shape.billowAmount, 1.5);

  state.shader.dissolveEdge = 0.62;
  state.shader.bloomEnabled = false;
  state.shader.bloomStrength = 1.85;
  state.directional.aimMode = 'orbit';
  state.directional.orbitStyle = 'x_orbit';
  state.directional.orbitWave = true;

  const jsonObj = generateVfxJson(state);
  const root = jsonObj.blockstorm_vfx as Record<string, unknown>;
  delete root['x-blockstorm-vfx-state'];

  const parsedRaw = parseVfxJson(jsonObj);
  assert.equal(parsedRaw.shape.puffDensity, 48);
  assert.equal(parsedRaw.shape.billowAmount, 1.5);
  assert.equal(parsedRaw.shader.dissolveEdge, 0.62);
  assert.equal(parsedRaw.shader.bloomEnabled, false);
  assert.equal(parsedRaw.shader.bloomStrength, 1.85);
  assert.equal(parsedRaw.directional.orbitStyle, 'x_orbit');
  assert.equal(parsedRaw.directional.orbitWave, true);
});


